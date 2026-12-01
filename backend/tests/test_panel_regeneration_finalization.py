"""Mocked orchestration/RPC contracts and static SQL guards; no live DB execution."""
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4
import logging

import pytest

from app.core.errors import AppError
from app.services import generation


@pytest.fixture(autouse=True)
def deployed_database_ready(monkeypatch):
    monkeypatch.setattr(generation, 'ensure_database_ready', lambda: None)


def regeneration(monkeypatch, fail=False):
    owner, comic_id, job_id, panel_id = [str(uuid4()) for _ in range(4)]
    user = SimpleNamespace(id=owner)
    job = {'id': job_id, 'comic_id': comic_id, 'status': 'queued', 'job_type': 'panel_regeneration', 'target_panel_id': panel_id,
           'estimated_credits': 2, 'provider_metadata': {'scene_override': None}}
    panel = {'id': panel_id, 'image_asset_id': 'original', 'scene_description': 'Existing scene', 'generation_status': 'completed'}
    other = {'id': 'untouched', 'image_asset_id': 'unchanged', 'text': ['Existing dialogue']}
    calls = []
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    monkeypatch.setattr(generation, '_get_owned', lambda *args: {'id': comic_id, 'art_style': 'cartoon', 'genre': 'fantasy'})
    monkeypatch.setattr(generation, 'rows', lambda *args, **kwargs: [])
    monkeypatch.setattr(generation, 'panels', lambda *args: [panel, other])
    monkeypatch.setattr(generation, 'prepare_references', lambda *args: {})
    def progress(id, stage, value, user, **kwargs):
        calls.append(('progress', stage, value)); job.update(status='processing'); return True
    monkeypatch.setattr(generation, 'progress', progress)
    image = Mock(return_value=(b'mocked-validated-image', {}))
    monkeypatch.setattr(generation.provider, 'image', image)
    monkeypatch.setattr(generation, 'store_image', lambda *args: 'replacement')
    def rpc(name, params):
        calls.append((name, params))
        if name == 'complete_ai_panel_regeneration':
            assert params['p_panel'] == panel_id and params['p_asset'] == 'replacement'
            assert params['p_worker'] == generation.INSTANCE
            if fail: raise AppError('ai_database_operation_failed', 'Atomic settlement rejected', 503)
            # Controlled fixture models the atomic RPC contract, not PostgreSQL execution.
            panel.update(image_asset_id='replacement', generation_status='completed')
            job.update(status='completed', stage='completed', progress=100, actual_credits=2, error_message=None)
    monkeypatch.setattr(generation, 'rpc', rpc)
    def settle_failed(job, user, success, charge, error):
        assert not success
        job.update(status='failed', actual_credits=0, error_message=error)
    finish = Mock(side_effect=settle_failed)
    monkeypatch.setattr(generation, 'finish', finish)
    generation.run_job(job_id, user)
    generation.run_job(job_id, user)  # Terminal replay never re-dispatches or settles twice.
    return job, panel, other, calls, image, finish


def test_regeneration_finalizes_once_without_page_assembly_or_late_progress(monkeypatch):
    job, panel, other, calls, image, finish = regeneration(monkeypatch)
    assert job['status'] == job['stage'] == 'completed' and job['progress'] == 100 and job['actual_credits'] == 2
    assert job['error_message'] is None and panel['image_asset_id'] == 'replacement'
    assert other == {'id': 'untouched', 'image_asset_id': 'unchanged', 'text': ['Existing dialogue']}
    assert calls[-1][0] == 'complete_ai_panel_regeneration'
    assert not any(call[0] == 'progress' and call[1] == 'page_assembly' for call in calls)
    image.assert_called_once(); finish.assert_not_called()
    assert job['id'] not in generation.RUNNING and generation.RPC_CONTEXT.get() is None


def test_atomic_finalization_error_preserves_original_and_never_retries_provider(monkeypatch):
    job, panel, other, calls, image, finish = regeneration(monkeypatch, fail=True)
    assert panel['image_asset_id'] == 'original' and job['status'] == 'failed'
    assert job['actual_credits'] == 0  # Fixture rolls back attachment/settlement together.
    image.assert_called_once(); finish.assert_called_once()
    assert other['image_asset_id'] == 'unchanged'


@pytest.mark.parametrize('code,expected', [('23514', 'ai_database_operation_failed'), ('PGRST202', 'ai_rpc_missing')])
def test_rpc_diagnostics_include_safe_context_without_raw_error_details(monkeypatch, caplog, code, expected):
    class Failure(Exception): pass
    error = Failure('constraint "generation_jobs_stage_check": signed URL https://private.invalid/?token=secret JWT private')
    error.code = code
    class RPC:
        def execute(self): raise error
    monkeypatch.setattr(generation.db, 'rpc', lambda *args: RPC())
    job, panel = str(uuid4()), str(uuid4())
    with caplog.at_level(logging.ERROR):
        with pytest.raises(AppError) as captured:
            generation.rpc('advance_ai_job', {'p_job': job, 'p_panel': panel, 'p_stage': 'page_assembly'})
    assert captured.value.code == expected
    assert job in caplog.text and panel in caplog.text and code in caplog.text and 'page_assembly' in caplog.text
    assert 'secret' not in caplog.text and 'private.invalid' not in caplog.text and 'JWT' not in caplog.text
    if code == '23514': assert 'Apply the Phase' not in str(captured.value)


def test_void_rpc_without_response_wrapper_is_not_a_post_commit_failure(monkeypatch):
    monkeypatch.setattr(generation.db, 'rpc', lambda *args: SimpleNamespace(execute=lambda: None))
    assert generation.rpc('finish_ai_job', {}) is None


def test_incremental_sql_has_atomic_guards_idempotency_and_service_role_grants():
    sql = (Path(__file__).parents[1] / 'migrations/20261128_panel_regeneration_finalization.sql').read_text()
    assert sql.index('perform public.save_ai_panel') < sql.index('perform public.finish_ai_job')
    for invariant in ['stale_worker', 'invalid_panel_asset', 'storage.objects', "j.status='processing'", 'regeneration_settlement_incomplete', "gj.progress=100", "gj.actual_credits=2", "transaction_type='reservation'", "transaction_type='refund'", "transaction_type='usage'"]:
        assert invariant in sql
    assert 'from public,anon,authenticated' in sql and 'to service_role' in sql


def test_one_job_reconciliation_has_no_financial_or_asset_writes():
    sql = (Path(__file__).parents[1] / 'maintenance-examples/job-reconciliation.sql.example').read_text().lower()
    assert all(not line.strip() or line.startswith('--') for line in sql.splitlines())
    for invariant in ['expected_job_id constant uuid', 'phase_4_2_4_reconciliation', 'original_state', 'conflicting_active_job',
                      'reconciliation_credit_mismatch', 'storage_object_or_metadata_unverified', 'parent_comic_not_complete', 'already reconciled']:
        assert invariant in sql
    assert sql.count('update public.') == 1 and 'update public.generation_jobs' in sql
    assert 'insert into' not in sql and 'delete from' not in sql
    assert 'complete_ai_panel_regeneration(' not in sql  # Never calls settlement again.
