"""Non-mutating deployed catalog + service-role PostgREST contract verification.

No success cache: check before reservation and immediately before each paid call.
Deployments must still drain workers; a remote DDL change can race any preflight.
"""
import logging
import time

import httpx

from app.core.config import settings
from app.core.errors import AppError
from app.db.supabase import db
from app.services.database_diagnostics import CONTEXT, classify, context_id

logger = logging.getLogger(__name__)
# name: (argument names, PostgreSQL types, default expressions, return type)
CONTRACTS = {
    'start_ai_job': ('p_comic p_user p_key p_panel p_scene p_worker', 'uuid uuid text uuid text text', 'NULL::uuid, NULL::text, NULL::text', 'uuid'),
    'save_ai_storyboard': ('p_job p_user p_plan p_worker', 'uuid uuid jsonb text', 'NULL::text', 'void'),
    'advance_ai_job': ('p_job p_user p_worker p_stage p_progress p_claim', 'uuid uuid text generation_stage integer boolean', 'false', 'boolean'),
    'save_ai_panel': ('p_job p_user p_worker p_panel p_state p_asset p_scene', 'uuid uuid text uuid text uuid text', 'NULL::uuid, NULL::text', 'void'),
    'finish_ai_job': ('p_job p_user p_success p_charge p_error p_worker p_recovery', 'uuid uuid boolean integer text text boolean', 'NULL::text, NULL::text, false', 'void'),
    'complete_ai_panel_regeneration': ('p_job p_user p_worker p_panel p_asset p_scene', 'uuid uuid text uuid uuid text', 'NULL::text', 'void'),
}


def api_schema():
    # Same project, public schema and service-role credentials as db.rpc.
    # Never log request/response bodies or headers.
    response = httpx.get(settings.SUPABASE_URL.rstrip('/') + '/rest/v1/', headers={
        'apikey': settings.SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': 'Bearer ' + settings.SUPABASE_SERVICE_ROLE_KEY,
        'Accept': 'application/openapi+json', 'Accept-Profile': 'public',
    }, timeout=10)
    response.raise_for_status()
    return response.json()


class InvalidReadiness(ValueError):
    def __init__(self, category):
        self.category = category


def _verify_database_ready():
    operation = 'ai_generation_capabilities'
    reason = 'capability_rpc_unavailable'
    try:
        report = db.rpc(operation, {}).execute().data
        reason = 'capability_version_mismatch'
        if not isinstance(report, dict) or not isinstance(report.get('functions'), dict):
            raise InvalidReadiness('malformed_capability_response')
        if type(report.get('version')) is not int or report.get('version') != 1:
            raise InvalidReadiness('capability_version_mismatch')
        reason = 'postgrest_openapi_unavailable'
        schema = api_schema()
        for operation, (names, types, defaults, result) in CONTRACTS.items():
            reason = 'catalog_contract_or_permissions'
            entries = report.get('functions', {}).get(operation, [])
            if not isinstance(entries, list) or any(not isinstance(e, dict) for e in entries):
                raise InvalidReadiness('malformed_capability_response')
            if not entries:
                raise InvalidReadiness('missing_function')
            if len(entries) != 1:
                raise InvalidReadiness('incompatible_signature')
            entry = entries[0]
            if entry.get('safe') is not True:
                # Includes execute grants, SECURITY DEFINER and safe search_path.
                raise InvalidReadiness('catalog_permissions_or_security')
            if (entry.get('names') != names.split() or entry.get('types') != types.split()
                    or entry.get('defaults') != defaults or entry.get('returns') != result):
                raise InvalidReadiness('incompatible_signature')
            reason = 'postgrest_schema_contract'
            post = schema['paths']['/rpc/' + operation]['post']
            body = next(p['schema'] for p in post['parameters'] if p.get('in') == 'body')
            if '$ref' in body:
                body = schema['definitions'][body['$ref'].split('/')[-1]]
            props = body['properties']
            if set(props) != set(names.split()):
                raise InvalidReadiness('schema_cache_mismatch')
            required = names.split()[:len(names.split()) - (defaults.count(',') + 1)]
            if set(body.get('required', [])) != set(required):
                raise InvalidReadiness('schema_cache_mismatch')
            for name, sql_type in zip(names.split(), types.split()):
                prop = props[name]
                expected = {'integer': 'integer', 'boolean': 'boolean', 'jsonb': None}.get(sql_type, 'string')
                if expected and prop.get('type') != expected:
                    raise InvalidReadiness('schema_cache_mismatch')
                if sql_type == 'uuid' and prop.get('format') != 'uuid':
                    raise InvalidReadiness('schema_cache_mismatch')
    except Exception as exc:
        # Attach only controlled diagnostic context; never retain raw messages in logs.
        code, status, category, transient = classify(exc)
        if isinstance(exc, InvalidReadiness):
            category = exc.category
        elif isinstance(exc, (KeyError, TypeError, ValueError, StopIteration, AttributeError)):
            category = 'schema_cache_mismatch' if reason == 'postgrest_schema_contract' else 'malformed_capability_response'
        raise ReadinessFailure(operation, reason, code, status, category, transient) from None


class ReadinessFailure(Exception):
    def __init__(self, operation, reason, code, status, category, transient):
        self.operation, self.reason, self.code = operation, reason, code
        self.status, self.category, self.transient = status, category, transient


def ensure_database_ready():
    # Retry ONLY this read-only capability/OpenAPI verification. No success cache.
    # Three attempts, 0.25/0.5s backoff; each HTTP read has a 10s timeout.
    for attempt in range(1, 4):
        try:
            _verify_database_ready()
            return
        except ReadinessFailure as exc:
            retry = exc.transient and attempt < 3
            stage = (CONTEXT.get() or {}).get('stage', 'preflight')
            logger.log(logging.WARNING if retry else logging.ERROR,
                'AI database readiness operation=%s reason=%s code=%s http_status=%s category=%s attempt=%s retry=%s job_id=%s target_panel_id=%s stage=%s',
                exc.operation, exc.reason, exc.code, exc.status, exc.category, attempt, retry,
                context_id('p_job'), context_id('p_panel'), stage)
            if retry:
                time.sleep(.25 * 2 ** (attempt - 1))
                continue
            guidance = ('A temporary database connection or timeout prevented verification; retry deliberately after checking service health.'
                        if exc.transient else
                        'Check backend diagnostics, deployed RPC signatures/permissions and the PostgREST schema cache. Apply migrations only if verified missing.')
            raise AppError('ai_database_not_ready',
                f'AI generation is blocked: database readiness could not be verified ({exc.operation}: {exc.category}). '
                + guidance + ' Saved comics remain available.', 503) from None


if __name__ == '__main__':
    ensure_database_ready()
    print('AI database contracts ready; no provider request or credit reservation performed.')
