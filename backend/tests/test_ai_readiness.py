"""All HTTP, database and provider calls mocked. SQL checks are static only."""
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
import httpx

from app.core.errors import AppError
from app.services import ai_readiness as readiness, generation


def deployment(monkeypatch):
    functions, paths = {}, {}
    for name, (names, types, defaults, result) in readiness.CONTRACTS.items():
        functions[name] = [dict(names=names.split(), types=types.split(), defaults=defaults, returns=result, safe=True)]
        props = {}
        for arg, typ in zip(names.split(), types.split()):
            props[arg] = {'type': {'integer': 'integer', 'boolean': 'boolean', 'jsonb': 'object'}.get(typ, 'string')}
            if typ == 'uuid': props[arg]['format'] = 'uuid'
        required = names.split()[:len(names.split()) - (defaults.count(',') + 1)]
        paths['/rpc/' + name] = {'post': {'parameters': [{'in': 'body', 'schema': {'properties': props, 'required': required}}]}}
    report = {'version': 1, 'functions': functions}
    call = Mock(return_value=SimpleNamespace(execute=lambda: SimpleNamespace(data=report)))
    monkeypatch.setattr(readiness.db, 'rpc', call)
    monkeypatch.setattr(readiness, 'api_schema', lambda: {'paths': paths})
    return report, paths, call


def test_current_deployment_is_non_mutating_and_not_cached(monkeypatch):
    report, paths, call = deployment(monkeypatch)
    readiness.ensure_database_ready()
    readiness.ensure_database_ready()
    assert call.call_args_list == [(('ai_generation_capabilities', {}),)] * 2
    report['functions'].pop('finish_ai_job')
    with pytest.raises(AppError, match='finish_ai_job'):
        readiness.ensure_database_ready()


def test_openapi_uses_same_service_role_project_without_provider(monkeypatch):
    get = Mock(return_value=SimpleNamespace(raise_for_status=lambda: None, json=lambda: {'paths': {}}))
    monkeypatch.setattr(readiness.httpx, 'get', get)
    assert readiness.api_schema() == {'paths': {}}
    assert get.call_args.args[0] == readiness.settings.SUPABASE_URL.rstrip('/') + '/rest/v1/'
    headers = get.call_args.kwargs['headers']
    assert headers['apikey'] == readiness.settings.SUPABASE_SERVICE_ROLE_KEY
    assert headers['Accept-Profile'] == 'public'


@pytest.mark.parametrize('defect', ['missing', 'types', 'names', 'defaults', 'returns', 'safe', 'overload', 'cache', 'cache_type'])
@pytest.mark.parametrize('name', readiness.CONTRACTS)
def test_deployed_contract_defects_block_before_reservation_or_dispatch(monkeypatch, defect, name):
    report, paths, call = deployment(monkeypatch)
    entry = report['functions'][name][0]
    if defect == 'missing': report['functions'].pop(name)
    elif defect == 'overload': report['functions'][name].append(deepcopy(entry))
    elif defect == 'cache': paths.pop('/rpc/' + name)
    elif defect == 'cache_type': paths['/rpc/' + name]['post']['parameters'][0]['schema']['properties'][entry['names'][0]] = {'type': 'integer'}
    elif defect in ('names', 'types'): entry[defect][0] = 'incompatible'
    elif defect == 'safe': entry['safe'] = False
    else: entry[defect] = 'incompatible'
    monkeypatch.setattr(generation, 'ensure_enabled', lambda: None)
    reserve = Mock()
    monkeypatch.setattr(generation, 'rpc', reserve)
    image, text = Mock(), Mock()
    monkeypatch.setattr(generation.provider, 'image', image)
    monkeypatch.setattr(generation.provider, 'text', text)
    with pytest.raises(AppError) as error:
        generation.start('comic', SimpleNamespace(id='owner'), 'key')
    assert error.value.code == 'ai_database_not_ready'
    reserve.assert_not_called(); image.assert_not_called(); text.assert_not_called()


def test_capability_api_failure_is_safe_and_actionable(monkeypatch, caplog):
    def fail(*args): raise RuntimeError('private key and URL secret')
    monkeypatch.setattr(readiness.db, 'rpc', fail)
    with pytest.raises(AppError) as error:
        readiness.ensure_database_ready()
    assert 'schema cache' in error.value.message
    assert 'secret' not in caplog.text and 'private key' not in error.value.message


def test_worker_revalidation_failure_releases_prior_reservation_without_provider(monkeypatch):
    job = {'id': 'job', 'status': 'queued', 'target_panel_id': 'panel', 'estimated_credits': 2}
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    monkeypatch.setattr(generation, 'progress', lambda *args, **kwargs: True)
    def fail(): raise AppError('ai_database_not_ready', 'Database deployment unavailable', 503)
    monkeypatch.setattr(generation, 'ensure_database_ready', fail)
    finish, image, text = Mock(), Mock(), Mock()
    monkeypatch.setattr(generation, 'finish', finish)
    monkeypatch.setattr(generation.provider, 'image', image)
    monkeypatch.setattr(generation.provider, 'text', text)
    generation.run_job('job', SimpleNamespace(id='owner'))
    assert finish.call_args.args[2:4] == (False, 0)
    image.assert_not_called(); text.assert_not_called()
    assert 'job' not in generation.RUNNING


def test_manual_recovery_has_fail_closed_guards_and_no_settlement():
    sql = (Path(__file__).parents[1] / 'maintenance-examples/existing-artwork-recovery.sql.example').read_text()
    assert all(not line.strip() or line.startswith('--') for line in sql.splitlines())
    for guard in ['owner_provenance_confirmation_required', 'already_recovered_no_changes', 'active_or_newer_conflicting_job',
                  'previous_panel_pointer_changed', 'replacement_storage_unverified', 'original_credit_settlement_mismatch',
                  'expected_recorded_balance_mismatch', 'unrelated_panel_content_changed', 'historical_state']:
        assert guard in sql
    assert sql.index('already_recovered_no_changes') < sql.index('update public.comic_panels')
    assert sql.count('update public.') == 2
    assert 'finish_ai_job(' not in sql and 'complete_ai_panel_regeneration(' not in sql
    assert 'delete from' not in sql.lower() and 'update public.credit' not in sql.lower()
    assert sql.index('begin;') < sql.index('do $$') < sql.index('commit;')


def test_readiness_migration_is_catalog_only_and_service_role_only():
    sql = (Path(__file__).parents[1] / 'migrations/20261128_ai_generation_readiness.sql').read_text()
    for name in readiness.CONTRACTS:
        assert "'" + name + "'" in sql
    for guard in ['pg_get_expr', 'proargnames', 'proargtypes', 'prorettype', 'has_function_privilege',
                  'aclexplode', 'security definer set search_path=public,pg_temp',
                  'from public,anon,authenticated', 'to service_role', "notify pgrst, 'reload schema'"]:
        assert guard in sql
    assert 'update public.' not in sql and 'insert into' not in sql


@pytest.mark.parametrize('code,category,retry', [
    ('42883', 'missing_function', False), ('PGRST202', 'rpc_not_exposed_or_signature', False),
    ('PGRST203', 'incompatible_signature', False), ('42501', 'permission_denied', False),
    ('08006', 'connectivity_unavailable', True), ('PGRST002', 'connectivity_unavailable', True),
    ('503', 'connectivity_unavailable', True), ('57014', 'timeout', True),
])
def test_classified_capability_errors_are_bounded_and_sanitized(monkeypatch, caplog, code, category, retry):
    class Failure(Exception): pass
    exc = Failure('Authorization: Bearer secret https://private.invalid/?key=secret')
    exc.code = code
    call = Mock(side_effect=exc)
    pause = Mock()
    monkeypatch.setattr(readiness.db, 'rpc', call)
    monkeypatch.setattr(readiness.time, 'sleep', pause)
    with pytest.raises(AppError) as error:
        readiness.ensure_database_ready()
    assert category in error.value.message
    assert call.call_count == (3 if retry else 1)
    assert pause.call_count == (2 if retry else 0)
    assert f'code={code}' in caplog.text and f'category={category}' in caplog.text
    assert 'secret' not in caplog.text and 'private.invalid' not in error.value.message
    assert 'Apply migrations only if verified missing' in error.value.message if not retry else 'temporary database' in error.value.message


@pytest.mark.parametrize('phase', ['capability', 'openapi'])
@pytest.mark.parametrize('failure', [httpx.ConnectError('secret'), httpx.ReadTimeout('secret'),
    httpx.HTTPStatusError('secret', request=httpx.Request('GET', 'https://example.invalid'), response=httpx.Response(503))])
def test_transient_readonly_probe_recovers_without_success_cache(monkeypatch, phase, failure):
    report, paths, call = deployment(monkeypatch)
    monkeypatch.setattr(readiness.time, 'sleep', Mock())
    if phase == 'capability':
        call.side_effect = [failure, SimpleNamespace(execute=lambda: SimpleNamespace(data=report))]
    else:
        monkeypatch.setattr(readiness, 'api_schema', Mock(side_effect=[failure, {'paths': paths}]))
    readiness.ensure_database_ready()
    assert call.call_count == 2


@pytest.mark.parametrize('value', [None, [], {'version': 1}, {'version': 1, 'functions': []}])
def test_malformed_capabilities_never_retry(monkeypatch, value):
    call = Mock(return_value=SimpleNamespace(execute=lambda: SimpleNamespace(data=value)))
    monkeypatch.setattr(readiness.db, 'rpc', call)
    with pytest.raises(AppError, match='malformed_capability_response'):
        readiness.ensure_database_ready()
    call.assert_called_once()


def test_readiness_client_has_own_timeout_and_no_hidden_retries(monkeypatch):
    from importlib import import_module
    module = import_module('app.db.supabase')
    client = Mock()
    factory = Mock(return_value=client)
    monkeypatch.setattr(module, 'create_client', factory)
    service = module.SupabaseService()
    service.rpc('ai_generation_capabilities', {})
    options = factory.call_args.kwargs['options']
    assert options.postgrest_client_timeout == 10 and options.postgrest_client_retry is False
    client.rpc.assert_called_once_with('ai_generation_capabilities', {})
