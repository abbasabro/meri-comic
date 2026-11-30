"""Offline readiness regressions. No network, live database or real ledger access."""
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.schemas.ai import Storyboard
from app.schemas.comics import ComicCreate
from app.services import generation
from tests.test_production_ai import plan


COUNTS = [[2], [2, 3], [2, 4, 3], [6, 6, 6, 6, 6]]


def storyboard(counts):
    value = plan()
    template = value['pages'][0]['panels'][0]
    value['pages'] = [{'page_number': page + 1, 'panels': [
        {**deepcopy(template), 'panel_number': n + 1} for n in range(count)]} for page, count in enumerate(counts)]
    return value


@pytest.mark.parametrize('counts,credits', list(zip(COUNTS, [6, 12, 20, 62])))
@pytest.mark.parametrize('fail_at', [None, 1])
def test_exact_dynamic_plan_and_sequential_orchestration(monkeypatch, counts, credits, fail_at):
    comic = {**ComicCreate(original_story='A complete synthetic story.', page_count=len(counts), panels_per_page=counts).model_dump(mode='json'), 'id': str(uuid4())}
    job = {'id': 'job', 'comic_id': comic['id'], 'status': 'queued', 'job_type': 'full_comic', 'target_panel_id': None, 'estimated_credits': credits}
    character = {'id': 'sam', **plan()['characters'][0]}
    targets = [{'id': f'{pg + 1}-{pn + 1}', 'page_number': pg + 1, 'panel_number': pn + 1, 'scene_description': f'Scene {pg}-{pn}'}
               for pg, count in enumerate(counts) for pn in range(count)]
    monkeypatch.setattr(generation, 'ensure_database_ready', lambda: None)
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    monkeypatch.setattr(generation, '_get_owned', lambda *args: comic)
    monkeypatch.setattr(generation, 'rows', lambda table, **kw: [character] if table == 'characters' else [{'character_id': 'sam'}])
    monkeypatch.setattr(generation, 'panels', lambda *args: targets)
    monkeypatch.setattr(generation, 'rpc', Mock(return_value=True))
    text = Mock(return_value=(Storyboard.model_validate(storyboard(counts)), {}))
    prepare = Mock(return_value={'sam': b'canonical-reference'})
    render, finish = Mock(), Mock()
    if fail_at is not None:
        from app.core.errors import AppError
        render.side_effect = [None, AppError('mock_failure', 'Offline failure', 502)]
    monkeypatch.setattr(generation.provider, 'text', text)
    monkeypatch.setattr(generation, 'prepare_references', prepare)
    monkeypatch.setattr(generation, 'render_panel', render)
    monkeypatch.setattr(generation, 'finish', finish)
    generation.run_job('job', SimpleNamespace(id='owner'))
    text.assert_called_once(); prepare.assert_called_once()
    expected_targets = targets if fail_at is None else targets[:fail_at + 1]
    assert [c.args[2]['id'] for c in render.call_args_list] == [p['id'] for p in expected_targets]
    assert all(c.args[4] == {'sam': b'canonical-reference'} for c in render.call_args_list)
    assert render.call_args_list[-1].kwargs['narrative']['storyboard'][0]['page'] == 1
    if fail_at is None:
        assert render.call_args_list[-1].kwargs['narrative']['current_page'] == len(counts)
        assert finish.call_args.args[2:] == (True, credits)
        assert any(c.args[1].get('p_stage') == 'saving' for c in generation.rpc.call_args_list)
    else:
        assert finish.call_args.args[2:4] == (False, 2 + 2 * fail_at)
        assert not any(c.args[1].get('p_stage') == 'saving' for c in generation.rpc.call_args_list)


@pytest.mark.parametrize('defect', ['missing_page', 'duplicate_page', 'unexpected_page', 'missing_panel', 'duplicate_panel', 'unexpected_panel', 'short_settings'])
def test_malformed_storyboards_fail_closed(defect):
    value = storyboard([2, 3])
    comic = {'page_count': 2, 'panels_per_page': [2, 3]}
    if defect == 'missing_page': value['pages'].pop()
    if defect == 'duplicate_page': value['pages'][1]['page_number'] = 1
    if defect == 'unexpected_page': value['pages'][1]['page_number'] = 3
    if defect == 'missing_panel': value['pages'][1]['panels'].pop()
    if defect == 'duplicate_panel': value['pages'][1]['panels'][1]['panel_number'] = 1
    if defect == 'unexpected_panel': value['pages'][1]['panels'][1]['panel_number'] = 6
    if defect == 'short_settings': comic['panels_per_page'] = [2]
    with pytest.raises(ValueError):
        Storyboard.model_validate(value).validate_for(comic, [])


@pytest.mark.parametrize('source', ['english', 'roman_urdu', 'urdu_script'])
@pytest.mark.parametrize('output', ['english', 'roman_urdu', 'urdu_script'])
def test_independent_languages_and_refinement_instructions(monkeypatch, source, output):
    from app.api.ai import refine_story
    from app.schemas.ai import RefineRequest, Refinement
    comic = ComicCreate(original_story='A synthetic story long enough.', input_language=source, dialogue_language=output)
    assert comic.input_language.value == source and comic.dialogue_language.value == output
    text = Mock(return_value=(Refinement(refined_story='Mocked response; not a linguistic assessment.'), {}))
    monkeypatch.setattr(generation.provider, 'text', text)
    result = refine_story(RefineRequest(original_story=comic.original_story, input_language=source, genre='fantasy'), SimpleNamespace(id='owner'))
    prompt = text.call_args.args[0]
    assert f'"input_language":"{source}"' in prompt
    assert 'natural Urdu' in prompt and 'readable Urdu in Latin letters' in prompt
    assert result['original_story'] == comic.original_story


def test_existing_references_are_prepared_once_without_generating(monkeypatch):
    existing = Mock(return_value=b'uploaded-png')
    image = Mock(side_effect=AssertionError('No additional images allowed'))
    monkeypatch.setattr(generation, 'reference_for', existing)
    monkeypatch.setattr(generation.provider, 'image', image)
    assert generation.prepare_references(SimpleNamespace(id='owner'), {'id': 'comic'}, [{'id': 'sam'}], {'id': 'job'}) == {'sam': b'uploaded-png'}
    existing.assert_called_once(); image.assert_not_called()


def test_latest_uploaded_reference_supersedes_older_canonical_link(monkeypatch):
    monkeypatch.setattr(generation, 'rows', lambda *a, **kw: [
        {'id': 'old', 'created_at': '2026-11-27', 'asset_id': str(uuid4())},
        {'id': 'new', 'created_at': '2026-11-30', 'asset_id': str(uuid4())}])
    authorized = Mock(return_value={'comic_id': 'comic', 'storage_path': 'new-upload.png'})
    monkeypatch.setattr(generation.storage_service, '_get_authorized_asset', authorized)
    download = Mock(return_value=b'uploaded')
    monkeypatch.setattr(generation.db, 'storage_bucket', lambda *a: SimpleNamespace(download=download))
    monkeypatch.setattr(generation, 'validate_png', lambda *a: (1024, 1024))
    assert generation.reference_for(SimpleNamespace(id='owner'), 'comic', {'id': 'sam'}) == b'uploaded'
    download.assert_called_once_with('new-upload.png')
    authorized.assert_called_once()


def test_panel_supplies_only_ordered_participants_and_continuity(monkeypatch):
    monkeypatch.setattr(generation, 'rows', lambda *a, **kw: [{'character_id': 'sam'}])
    monkeypatch.setattr(generation, 'rpc', Mock())
    monkeypatch.setattr(generation, 'ensure_database_ready', lambda: None)
    monkeypatch.setattr(generation, 'store_image', lambda *args: 'asset')
    image = Mock(return_value=(b'mock', {}))
    monkeypatch.setattr(generation.provider, 'image', image)
    generation.render_panel(SimpleNamespace(id='owner'), {'id': 'comic', 'art_style': 'cartoon', 'genre': 'fantasy'},
        {'id': 'panel', 'scene_description': 'At the same bridge'}, [{'id': 'sam', 'name': 'Sam'}, {'id': 'other', 'name': 'Other'}],
        {'sam': b'sam', 'other': b'other'}, job={'id': 'job'}, narrative={'current_page': 2, 'storyboard': ['bridge']})
    assert image.call_args.args[1] == [b'sam']
    assert 'bridge' in image.call_args.args[0] and 'NO text' in image.call_args.args[0]


def test_sql_completion_preserves_exact_shape_and_usage_derived_settlement():
    # Static contract check only; PostgreSQL behavior still requires owner verification.
    sql = (Path(__file__).parents[1] / 'migrations/20261127_ai_generation.sql').read_text()
    for guard in ['count(distinct page_number)', 'count(distinct panel_number)', 'c.panels_per_page[pg.page_number]',
                  "generation_status is distinct from 'completed'", 'a.owner_id is distinct from p_user',
                  'a.comic_id is distinct from c.id', 'coalesce(complete,false)', '2 + 2*sum(x)', 'jsonb_each_text']:
        assert guard in sql
