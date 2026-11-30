"""Non-mutating deployed catalog + service-role PostgREST contract verification.

No success cache: check before reservation and immediately before each paid call.
Deployments must still drain workers; a remote DDL change can race any preflight.
"""
import logging

import httpx

from app.core.config import settings
from app.core.errors import AppError
from app.db.supabase import db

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


def ensure_database_ready():
    operation = 'ai_generation_capabilities'
    reason = 'capability_rpc_unavailable'
    try:
        report = db.rpc(operation, {}).execute().data
        reason = 'capability_version_mismatch'
        if not isinstance(report, dict) or report.get('version') != 1:
            raise ValueError()
        reason = 'postgrest_openapi_unavailable'
        schema = api_schema()
        for operation, (names, types, defaults, result) in CONTRACTS.items():
            reason = 'catalog_contract_or_permissions'
            entries = report.get('functions', {}).get(operation, [])
            if len(entries) != 1:
                raise ValueError()
            entry = entries[0]
            if (entry.get('names') != names.split() or entry.get('types') != types.split()
                    or entry.get('defaults') != defaults or entry.get('returns') != result
                    or entry.get('safe') is not True):
                raise ValueError()
            reason = 'postgrest_schema_contract'
            post = schema['paths']['/rpc/' + operation]['post']
            body = next(p['schema'] for p in post['parameters'] if p.get('in') == 'body')
            if '$ref' in body:
                body = schema['definitions'][body['$ref'].split('/')[-1]]
            props = body['properties']
            if set(props) != set(names.split()):
                raise ValueError()
            required = names.split()[:len(names.split()) - (defaults.count(',') + 1)]
            if set(body.get('required', [])) != set(required):
                raise ValueError()
            for name, sql_type in zip(names.split(), types.split()):
                prop = props[name]
                expected = {'integer': 'integer', 'boolean': 'boolean', 'jsonb': None}.get(sql_type, 'string')
                if expected and prop.get('type') != expected:
                    raise ValueError()
                if sql_type == 'uuid' and prop.get('format') != 'uuid':
                    raise ValueError()
    except Exception:
        logger.error('AI database readiness blocked operation=%s reason=%s', operation, reason)
        raise AppError('ai_database_not_ready',
            f'AI generation is blocked: database deployment is not ready ({operation}: {reason}). '
            'Apply the Phase 4.2.4 finalization and Phase 4.2.5 readiness migrations, refresh the PostgREST schema cache, '
            'and verify service-role RPC contracts. Saved comics remain available.', 503) from None


if __name__ == '__main__':
    ensure_database_ready()
    print('AI database contracts ready; no provider request or credit reservation performed.')
