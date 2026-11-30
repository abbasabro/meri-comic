"""Isolated state fixtures and mocked transports; SQL assertions are static only."""
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest

from app.core.errors import AppError
from app.schemas.ai import Storyboard
from app.schemas.comics import ComicCreate
from app.services import ai_readiness as readiness, generation
from tests.test_ai_readiness import deployment
from tests.test_generation_readiness import storyboard


@pytest.mark.parametrize('failures', [1, 3])
def test_readiness_outage_after_three_saved_panels(monkeypatch, failures, caplog):
    report, paths, capability = deployment(monkeypatch)
    monkeypatch.setattr(readiness.time, 'sleep', Mock())
    monkeypatch.setattr(generation, 'ensure_database_ready', readiness.ensure_database_ready)
    comic = {**ComicCreate(original_story='A synthetic complete story.', page_count=2, panels_per_page=[2, 3],
                          dialogue_language='urdu_script', reading_direction='rtl').model_dump(mode='json'), 'id': str(uuid4())}
    job = dict(id=str(uuid4()), comic_id=comic['id'], status='queued', job_type='full_comic', target_panel_id=None,
               estimated_credits=12, provider_metadata={'generated_assets': {}})
    targets = [dict(id=str(uuid4()), page_number=pg + 1, panel_number=pn + 1, generation_status='pending',
                    image_asset_id=None, scene_description='باغ میں سرگوشی', text=['یہ آواز کیسی ہے؟'])
               for pg, count in enumerate([2, 3]) for pn in range(count)]
    originals = deepcopy(targets)
    user = SimpleNamespace(id=str(uuid4()))
    image = Mock(return_value=(b'mock', {}))
    remaining = failures
    def probe(*args):
        nonlocal remaining
        if image.call_count == 3 and remaining:
            remaining -= 1
            raise httpx.ConnectError('Authorization secret')
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=report))
    capability.side_effect = probe
    monkeypatch.setattr(generation, 'job_owned', lambda *a: job)
    monkeypatch.setattr(generation, '_get_owned', lambda *a: comic)
    monkeypatch.setattr(generation, 'rows', lambda *a, **kw: [])
    monkeypatch.setattr(generation, 'panels', lambda *a: targets)
    monkeypatch.setattr(generation, 'prepare_references', lambda *a: {})
    monkeypatch.setattr(generation.provider, 'text', Mock(return_value=(Storyboard.model_validate(storyboard([2, 3])), {})))
    monkeypatch.setattr(generation.provider, 'image', image)
    monkeypatch.setattr(generation, 'store_image', lambda *a: f'asset-{image.call_count}')
    def rpc(name, params):
        if name == 'advance_ai_job':
            job.update(status='processing'); return True
        if name == 'save_ai_storyboard':
            job['provider_metadata']['storyboard_saved'] = True
        if name == 'save_ai_panel':
            panel = next(p for p in targets if p['id'] == params['p_panel'])
            panel['generation_status'] = params['p_state']
            if params.get('p_asset'):
                panel['image_asset_id'] = params['p_asset']
                job['provider_metadata']['generated_assets'][panel['id']] = params['p_asset']
    monkeypatch.setattr(generation, 'rpc', rpc)
    finish = Mock()
    monkeypatch.setattr(generation, 'finish', finish)
    generation.run_job(job['id'], user)
    if failures == 1:
        assert image.call_count == 5
        assert all(p['generation_status'] == 'completed' for p in targets)
        assert finish.call_args.args[2:4] == (True, 12)
    else:
        assert image.call_count == 3  # No fourth paid dispatch and no paid retry.
        assert [p['generation_status'] for p in targets] == ['completed'] * 3 + ['failed', 'pending']
        assert [p['image_asset_id'] for p in targets] == ['asset-1', 'asset-2', 'asset-3', None, None]
        assert finish.call_args.args[2:4] == (False, 8)
        assert targets[3]['id'] in caplog.text and job['id'] in caplog.text
    assert [p['text'] for p in targets] == [p['text'] for p in originals]
    assert comic['reading_direction'] == 'rtl'
    assert 'secret' not in caplog.text
    assert generation.RPC_CONTEXT.get() is None and job['id'] not in generation.RUNNING


@pytest.mark.parametrize('initial', ['pending', 'failed'])
def test_atomic_recovery_accepts_panel_without_original_artwork(monkeypatch, initial):
    user = SimpleNamespace(id=str(uuid4()))
    comic = dict(id=str(uuid4()), status='failed', visibility='private', art_style='cartoon', genre='fantasy', reading_direction='rtl')
    panel = dict(id=str(uuid4()), page_number=2, panel_number=3, image_asset_id=None, generation_status=initial,
                 scene_description='باغ میں سرگوشی', text=['یہ آواز کیسی ہے؟'])
    others = [dict(id=str(uuid4()), image_asset_id=f'existing-{n}', generation_status='completed', text=['محفوظ']) for n in range(4)]
    before = deepcopy(others)
    job = dict(id=str(uuid4()), comic_id=comic['id'], status='queued', job_type='panel_regeneration', target_panel_id=panel['id'],
               estimated_credits=2, provider_metadata={'original_asset_id': None})
    monkeypatch.setattr(generation, 'ensure_database_ready', lambda: None)
    monkeypatch.setattr(generation, 'job_owned', lambda *a: job)
    monkeypatch.setattr(generation, '_get_owned', lambda *a: comic)
    monkeypatch.setattr(generation, 'rows', lambda *a, **kw: [])
    monkeypatch.setattr(generation, 'panels', lambda *a: [*others, panel])
    monkeypatch.setattr(generation, 'prepare_references', lambda *a: {})
    monkeypatch.setattr(generation, 'store_image', lambda *a: 'new-artwork')
    image = Mock(return_value=(b'mock', {}))
    monkeypatch.setattr(generation.provider, 'image', image)
    calls = []
    def rpc(name, params):
        calls.append((name, params))
        if name == 'advance_ai_job': job.update(status='processing'); return True
        if name == 'save_ai_panel': panel['generation_status'] = params['p_state']
        if name == 'complete_ai_panel_regeneration':
            assert params['p_scene'] is None  # Persisted scene preserved.
            panel.update(image_asset_id=params['p_asset'], generation_status='completed')
            job.update(status='completed', actual_credits=2)
            comic.update(status='completed')  # Fixture models existing finish_ai_job contract.
    monkeypatch.setattr(generation, 'rpc', rpc)
    finish = Mock(side_effect=AssertionError('No duplicate settlement'))
    monkeypatch.setattr(generation, 'finish', finish)
    generation.run_job(job['id'], user)
    generation.run_job(job['id'], user)
    assert comic['status'] == 'completed' and job['actual_credits'] == 2
    assert panel['image_asset_id'] == 'new-artwork' and others == before
    assert panel['text'] == ['یہ آواز کیسی ہے؟'] and comic['reading_direction'] == 'rtl'
    assert 'باغ میں سرگوشی' in image.call_args.args[0]
    image.assert_called_once(); finish.assert_not_called()
    assert sum(name == 'complete_ai_panel_regeneration' for name, _ in calls) == 1


def test_existing_sql_terminal_cleanup_and_atomic_recovery_contracts():
    sql = (Path(__file__).parents[1] / 'migrations/20261127_ai_generation.sql').read_text()
    finish = sql.split('create or replace function public.finish_ai_job')[1].split('create or replace function')[0]
    assert finish.index('for update') < finish.index("if j.status in ('completed','failed')") < finish.index('jsonb_each_text')
    assert "j.provider_metadata->>'worker_instance' is distinct from p_worker" in finish
    assert "where generation_status='processing'" in finish
    assert "set generation_status='failed' where generation_status='pending'" not in finish
    assert 'set image_asset_id' not in finish and 'panel_text_elements' not in finish
    assert "visibility=case when complete then visibility else 'private'" in finish
    assert 'refund := j.estimated_credits-charge' in finish
    assert "'ai-release:'||p_job" in finish and "'ai-usage:'||p_job" in finish
    start = sql.split('create or replace function public.start_ai_job')[1].split('create or replace function')[0]
    assert start.index('for update') < start.index("raise exception 'generation_active'") < start.index('insert into public.generation_jobs')
    assert "select image_asset_id into original_asset" in start and "image_asset_id is not null" not in start.split('if p_panel is not null then')[1].split('else')[0]
