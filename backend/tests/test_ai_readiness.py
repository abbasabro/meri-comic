"""All HTTP, database and provider calls mocked. SQL checks are static only."""
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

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
def test_deployed_contract_defects_block_before_reservation_or_dispatch(monkeypatch, defect):
    report, paths, call = deployment(monkeypatch)
    name = 'complete_ai_panel_regeneration'
    entry = report['functions'][name][0]
    if defect == 'missing': report['functions'].pop(name)
    elif defect == 'overload': report['functions'][name].append(deepcopy(entry))
    elif defect == 'cache': paths.pop('/rpc/' + name)
    elif defect == 'cache_type': paths['/rpc/' + name]['post']['parameters'][0]['schema']['properties']['p_asset'] = {'type': 'integer'}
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
    sql = (Path(__file__).parents[1] / 'migrations/recover_6da64c5b_existing_artwork.sql').read_text()
    for guard in ['owner_provenance_confirmation_required', 'already_recovered_no_changes', 'active_or_newer_conflicting_job',
                  'previous_panel_pointer_changed', 'replacement_storage_unverified', 'original_credit_settlement_mismatch',
                  'expected_balance_92_mismatch', 'unrelated_panel_content_changed', 'historical_state']:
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
