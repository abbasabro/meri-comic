"""Focused production tests: only mock HTTP/DB and temporary accounting paths."""
import base64
from copy import deepcopy
import json
import struct
from types import SimpleNamespace
from uuid import uuid4
import zlib

import httpx
import pytest
from pydantic import ValidationError

from app.core.config import settings, Settings
from app.core.errors import AppError
from app.schemas.ai import Refinement, Storyboard
from app.schemas.auth import AuthenticatedUser
from app.services import ai_budget, generation
from app.services.ai_provider import OpenAIProvider, validate_png


@pytest.fixture(autouse=True)
def deployed_database_ready(monkeypatch):
    # Existing orchestration fixtures model an already verified deployment.
    # Real readiness failure/contract checks live in test_ai_readiness.py.
    monkeypatch.setattr(generation, 'ensure_database_ready', lambda: None)


def png(width=1024, height=1024):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\0' + b'\x7f' * width * 3) * height)) + chunk(b'IEND', b'')


@pytest.fixture
def enabled(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, 'AI_DEVELOPMENT_BUDGET_USD', 5)
    monkeypatch.setattr(settings, 'AI_GENERATION_ENABLED', True)
    monkeypatch.setattr(settings, 'OPENAI_API_KEY', 'unit-test-only')
    monkeypatch.setattr(ai_budget, 'LEDGER', tmp_path / 'ledger.sqlite3')
    monkeypatch.setattr(ai_budget, 'EVALUATION_LEDGER', tmp_path / 'evaluation.jsonl')


def plan():
    panel = {'panel_number': 1, 'scene_description': 'A different test story', 'composition': 'Wide eye-level view',
             'character_names': ['Sam'], 'text_elements': [{'element_type': 'speech_bubble', 'character_name': 'Sam', 'content': 'Hello',
             'reading_order': 1, 'position_config': {'x': 25, 'y': 20, 'position': 'top-left', 'tailDirection': None}, 'style_config': {'subtype': 'speech'}}]}
    return {'title': 'Dynamic story', 'characters': [{'name': 'Sam', 'role': 'protagonist', 'appearance': 'Red coat', 'hair': 'Black', 'eyes': 'Brown',
            'clothing': 'Coat', 'distinctive_features': 'Scar', 'personality': 'Brave', 'abilities': ''}],
            'pages': [{'page_number': i + 1, 'panels': [{**deepcopy(panel), 'panel_number': n + 1} for n in range(count)]} for i, count in enumerate([2, 4])]}


def test_production_schema_dynamic_counts_and_closed_text_presentation():
    value = plan()
    Storyboard.model_validate(value).validate_for({'page_count': 2, 'panels_per_page': [2, 4]}, [{'name': 'Sam'}])
    value['pages'][1]['panels'].pop()
    with pytest.raises(ValueError):
        Storyboard.model_validate(value).validate_for({'page_count': 2, 'panels_per_page': [2, 4]}, [{'name': 'Sam'}])
    value = plan()
    value['pages'][0]['panels'][0]['text_elements'][0]['style_config']['camera_angle'] = 'wide'
    with pytest.raises(ValidationError):
        Storyboard.model_validate(value)
    def visit(node):
        if isinstance(node, dict):
            if node.get('type') == 'object':
                assert node['additionalProperties'] is False
                assert set(node['required']) == set(node['properties'])
            for item in node.values(): visit(item)
        elif isinstance(node, list):
            for item in node: visit(item)
    visit(Storyboard.model_json_schema())


@pytest.mark.parametrize('change', ['unknown_character', 'reordered', 'replaced_identity'])
def test_storyboard_rejects_semantic_mismatch(change):
    value = plan()
    if change == 'unknown_character': value['pages'][0]['panels'][0]['character_names'] = ['Invented']
    if change == 'reordered': value['pages'][0]['panels'].reverse()
    if change == 'replaced_identity': value['characters'][0]['name'] = 'Replacement'
    with pytest.raises(ValueError):
        Storyboard.model_validate(value).validate_for({'page_count': 2, 'panels_per_page': [2, 4]}, [{'name': 'Sam'}])


def test_png_checks_pixels_crc_truncation_and_dimensions():
    image = png()
    assert validate_png(image) == (1024, 1024)
    for invalid in (image[:8], image[:-1], image[:-8] + b'corrupt!', png(2049, 1)):
        with pytest.raises((ValueError, zlib.error)):
            validate_png(invalid)


def test_usage_is_unknown_for_missing_or_inconsistent_billable_fields():
    assert ai_budget.usage_cost(None, image=False) is None
    assert ai_budget.usage_cost({'input_tokens': 1, 'output_tokens': 1, 'total_tokens': 2}, image=True) is None
    assert ai_budget.usage_cost({'input_tokens': 2, 'output_tokens': 1, 'total_tokens': 2, 'input_tokens_details': {}}, image=False) is None
    assert ai_budget.usage_cost({'input_tokens': -1, 'output_tokens': 1, 'total_tokens': 0, 'input_tokens_details': {}}, image=False) is None
    assert ai_budget.usage_cost({'input_tokens': 100, 'output_tokens': 20, 'total_tokens': 120, 'input_tokens_details': {'cached_tokens': 10}}, image=False) == pytest.approx(.0000191)


def test_budget_cumulative_evaluation_unknown_and_overrun(enabled):
    ai_budget.EVALUATION_LEDGER.write_text(json.dumps({'request_id': 'old', 'event': 'reserved', 'estimated_cost_usd': 4.9}) + '\n')
    with pytest.raises(AppError, match='insufficient'):
        ai_budget.reserve(.11, 'image', 'test')
    request_id = ai_budget.reserve(.05, 'text', 'test')
    ai_budget.reconcile(request_id, None, 'failed', None, None)
    with pytest.raises(AppError, match='unknown billing'):
        ai_budget.reserve(.01, 'next', 'test')


def test_text_provider_strict_request_and_usage(enabled):
    calls = []
    def handle(request):
        calls.append(json.loads(request.content))
        return httpx.Response(200, headers={'x-request-id': 'req-safe'}, json={'status': 'completed',
            'output': [{'content': [{'type': 'output_text', 'text': '{"refined_story":"A coherent story"}'}]}],
            'usage': {'input_tokens': 100, 'output_tokens': 20, 'total_tokens': 120, 'input_tokens_details': {'cached_tokens': 0}, 'output_tokens_details': {'reasoning_tokens': 5}}})
    result, metadata = OpenAIProvider(httpx.Client(transport=httpx.MockTransport(handle))).text('Dynamic story', Refinement, purpose='refine')
    assert result.refined_story == 'A coherent story'
    assert calls[0]['store'] is False and calls[0]['text']['format']['strict'] is True
    assert metadata['usage']['output_tokens_details']['reasoning_tokens'] == 5
    assert metadata['request_id'] == 'req-safe'
    assert metadata['usage_derived_cost_usd'] is not None


@pytest.mark.parametrize('mode', ['error', 'timeout', 'refusal', 'incomplete', 'malformed'])
def test_text_failure_never_retries_or_leaks_error_body(enabled, mode):
    attempts = []
    def handle(request):
        attempts.append(request)
        if mode == 'timeout': raise httpx.ReadTimeout('private credential echoed by provider', request=request)
        if mode == 'error': return httpx.Response(429, json={'error': {'message': 'private credential echoed by provider'}})
        return httpx.Response(200, json={'status': 'incomplete' if mode == 'incomplete' else 'completed',
            'output': [{'content': [{'type': 'refusal' if mode == 'refusal' else 'output_text', 'text': 'invalid'}]}]})
    with pytest.raises(AppError) as error:
        OpenAIProvider(httpx.Client(transport=httpx.MockTransport(handle))).text('Test', Refinement, purpose='test')
    assert len(attempts) == 1
    assert 'private credential' not in str(error.value)
    with pytest.raises(AppError): ai_budget.reserve(.01, 'next', 'test')


def test_image_generation_then_multiple_reference_edit_inputs(enabled):
    calls = []
    image = png()
    def handle(request):
        calls.append(request)
        refs = 10 if request.url.path.endswith('/edits') else 0
        return httpx.Response(200, json={'data': [{'b64_json': base64.b64encode(image).decode()}],
            'usage': {'input_tokens': 5 + refs, 'output_tokens': 823, 'total_tokens': 828 + refs,
                      'input_tokens_details': {'text_tokens': 5, 'image_tokens': refs}}})
    transport = OpenAIProvider(httpx.Client(transport=httpx.MockTransport(handle)))
    assert transport.image('No lettering', [], purpose='reference')[0] == image
    assert transport.image('Two characters, no lettering', [image, image], purpose='panel')[0] == image
    assert calls[0].url.path.endswith('/images/generations')
    assert calls[1].url.path.endswith('/images/edits')
    assert calls[1].content.count(b'name="image[]"') == 2


def test_disabled_and_missing_key_do_not_dispatch(enabled, monkeypatch):
    calls = []
    transport = OpenAIProvider(httpx.Client(transport=httpx.MockTransport(lambda request: calls.append(request))))
    monkeypatch.setattr(settings, 'AI_GENERATION_ENABLED', False)
    with pytest.raises(AppError): transport.text('story', Refinement, purpose='test')
    monkeypatch.setattr(settings, 'AI_GENERATION_ENABLED', True)
    monkeypatch.setattr(settings, 'OPENAI_API_KEY', None)
    with pytest.raises(AppError): transport.text('story', Refinement, purpose='test')
    assert calls == []
    assert not ai_budget.LEDGER.exists()


def test_private_asset_saved_before_panel_pointer_replacement(monkeypatch):
    image = png()
    events = []
    monkeypatch.setattr(generation, 'rows', lambda *args, **kwargs: [])
    monkeypatch.setattr(generation, 'rpc', lambda name, params: events.append(('guarded', params)))
    monkeypatch.setattr(generation.provider, 'image', lambda *args, **kwargs: (image, {}))
    monkeypatch.setattr(generation, 'store_image', lambda *args: events.append(('stored', None)) or 'new-asset')
    generation.render_panel(SimpleNamespace(id='owner'), {'id': 'comic', 'art_style': 'cartoon', 'genre': 'fantasy'}, {'id': 'panel', 'scene_description': 'Original'}, [], {}, job={'id': 'job'})
    assert events[0][1]['p_state'] == 'processing'
    assert events[1][0] == 'stored'
    assert events[2][1]['p_asset'] == 'new-asset' and events[2][1]['p_state'] == 'completed'


def test_panel_failure_keeps_previous_artwork_and_text(monkeypatch):
    changes = []
    monkeypatch.setattr(generation, 'rows', lambda *args, **kwargs: [])
    monkeypatch.setattr(generation, 'rpc', lambda name, params: changes.append(params))
    def fail(*args, **kwargs): raise AppError('failed', 'safe failure', 502)
    monkeypatch.setattr(generation.provider, 'image', fail)
    with pytest.raises(AppError):
        generation.render_panel(SimpleNamespace(id='owner'), {'id': 'comic', 'art_style': 'cartoon', 'genre': 'fantasy'}, {'id': 'panel', 'image_asset_id': 'old-asset'}, [], {}, 'New scene', job={'id': 'job'})
    assert changes[-1]['p_state'] == 'failed'
    assert all('p_asset' not in values and 'p_scene' not in values for values in changes)


def test_production_configuration_never_falls_back_to_evaluation_key():
    configured = Settings(_env_file=None, SUPABASE_URL='https://example.invalid', SUPABASE_SERVICE_ROLE_KEY='test-service',
                          OPENAI_API_KEY=None, MERI_EVAL_OPENAI_API_KEY='evaluation-only')
    assert configured.OPENAI_API_KEY is None
    assert 'evaluation-only' not in repr(configured)
    assert 'test-service' not in repr(configured)


def test_full_job_persists_dynamic_plan_and_sequential_panels(monkeypatch):
    owner, comic_id, job_id = uuid4(), str(uuid4()), str(uuid4())
    user = AuthenticatedUser(id=owner, email='test@example.invalid', role='authenticated')
    comic = {'id': comic_id, 'original_story': 'User original remains unchanged.', 'refined_story': 'Accepted story.',
             'genre': 'fantasy', 'art_style': 'cartoon', 'input_language': 'roman_urdu', 'dialogue_language': 'urdu_script',
             'reading_direction': 'rtl', 'page_count': 2, 'panels_per_page': [2, 4]}
    job = {'id': job_id, 'comic_id': comic_id, 'status': 'queued', 'job_type': 'full_comic', 'target_panel_id': None, 'estimated_credits': 14}
    character = {'id': str(uuid4()), **plan()['characters'][0]}
    calls = []
    class Claim:
        def update(self, values): return self
        def eq(self, *args): return self
        def execute(self): return SimpleNamespace(data=[job])
    monkeypatch.setattr(generation.db, 'table', lambda *args: Claim())
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    monkeypatch.setattr(generation, '_get_owned', lambda *args: comic)
    monkeypatch.setattr(generation, 'rows', lambda table, **kwargs: [character] if table == 'characters' else [{'character_id': character['id']}])
    monkeypatch.setattr(generation, 'update', lambda *args: None)
    def text(prompt, schema, **kwargs):
        assert 'Accepted story.' in prompt and 'urdu_script' in prompt
        return Storyboard.model_validate(plan()), {}
    monkeypatch.setattr(generation.provider, 'text', text)
    monkeypatch.setattr(generation, 'rpc', lambda name, params: calls.append(('persist', name, params)) or True)
    monkeypatch.setattr(generation, 'prepare_references', lambda *args: {character['id']: png()})
    monkeypatch.setattr(generation, 'panels', lambda *args: [{'id': str(i), 'scene_description': 'Scene'} for i in range(6)])
    monkeypatch.setattr(generation, 'render_panel', lambda user, comic, panel, *args, **kwargs: calls.append(('panel', panel['id'])))
    monkeypatch.setattr(generation, 'finish', lambda job, user, success, charge, *args: calls.append(('finish', success, charge)))
    generation.run_job(job_id, user)
    assert any(c[0] == 'persist' and c[1] == 'save_ai_storyboard' and c[2]['p_worker'] == generation.INSTANCE for c in calls)
    assert [c[1] for c in calls if c[0] == 'panel'] == ['0', '1', '2', '3', '4', '5']
    assert calls[-1] == ('finish', True, 14)
    assert comic['original_story'] == 'User original remains unchanged.'


def test_ai_routes_require_authentication():
    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.security import get_current_user
    app.dependency_overrides.pop(get_current_user, None)
    with TestClient(app) as client:
        id = str(uuid4())
        assert client.post('/api/v1/ai/refine-story', json={'original_story': 'A synthetic story with enough characters.', 'input_language': 'english', 'genre': 'fantasy'}).status_code == 401
        assert client.post(f'/api/v1/comics/{id}/generate', json={'idempotency_key': id}).status_code == 401
        assert client.post(f'/api/v1/panels/{id}/regenerate', json={'idempotency_key': id}).status_code == 401
        assert client.get(f'/api/v1/generation-jobs/{id}').status_code == 401
        assert client.get(f'/api/v1/assets/{id}/signed-url').status_code == 401


def test_refinement_endpoint_returns_exact_original_separately(monkeypatch):
    from app.api.ai import refine_story
    from app.schemas.ai import RefineRequest
    original = '  A young child finds a kite.\nThe wind returns it home.  '
    monkeypatch.setattr(generation.provider, 'text', lambda *args, **kwargs: (Refinement(refined_story='Refined but editable.'), {'usage_derived_cost_usd': .001}))
    result = refine_story(RefineRequest(original_story=original, input_language='roman_urdu', genre='fantasy'),
                         AuthenticatedUser(id=uuid4(), email='test@example.invalid', role='authenticated'))
    assert result['original_story'] == original
    assert result['refined_story'] != original


@pytest.mark.parametrize('worker', ['old-worker', generation.INSTANCE])
def test_interrupted_or_abandoned_job_settles_without_replaying_paid_calls(monkeypatch, worker):
    job = {'id': str(uuid4()), 'comic_id': str(uuid4()), 'status': 'processing', 'stage': 'image_generation',
           'progress': 50, 'job_type': 'full_comic', 'estimated_credits': 6, 'created_at': '2026-11-27T00:00:00+00:00',
           'provider_metadata': {'worker_instance': worker, 'storyboard_saved': True}}
    values = [{'id': str(i), 'page_number': 1, 'panel_number': i + 1, 'generation_status': 'completed' if i == 0 else 'processing',
               'image_asset_id': 'saved' if i == 0 else None} for i in range(2)]
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    monkeypatch.setattr(generation, 'panels', lambda *args: values)
    def finish(job, user, success, charge, error, **kwargs):
        assert kwargs['recovery'] is True
        assert success is False and charge == 4
        values[1]['generation_status'] = 'failed'
        job.update(status='failed', stage='failed', error_message=error)
    monkeypatch.setattr(generation, 'finish', finish)
    monkeypatch.setattr(generation, 'update', lambda table, id, changed: values[int(id)].update(changed))
    def no_provider(*args, **kwargs): raise AssertionError('Recovery must never replay paid requests')
    monkeypatch.setattr(generation.provider, 'image', no_provider)
    monkeypatch.setattr(generation.provider, 'text', no_provider)
    result = generation.status(job['id'], None)
    assert result['status'] == 'failed' and result['completed_panels'] == 1 and result['failed_panels'] == 1
    assert values[0]['image_asset_id'] == 'saved'


def test_terminal_panel_guard_rejects_before_paid_request(monkeypatch):
    def rejected(name, params):
        assert name == 'save_ai_panel' and params['p_worker'] == generation.INSTANCE
        raise AppError('job_not_active', 'Job is already terminal', 409)
    def no_provider(*args, **kwargs):
        raise AssertionError('A terminal job must not dispatch artwork requests')
    monkeypatch.setattr(generation, 'rows', lambda *args, **kwargs: [])
    monkeypatch.setattr(generation, 'rpc', rejected)
    monkeypatch.setattr(generation.provider, 'image', no_provider)
    with pytest.raises(AppError, match='terminal'):
        generation.render_panel(SimpleNamespace(id='owner'), {'id': 'comic', 'art_style': 'cartoon', 'genre': 'fantasy'},
                                {'id': 'panel'}, [], {}, job={'id': 'old-job'})


def test_stale_claim_does_not_start_provider_or_leave_running_marker(monkeypatch):
    job = {'id': 'old-job', 'status': 'queued'}
    monkeypatch.setattr(generation, 'job_owned', lambda *args: job)
    def stale(name, params):
        assert name == 'advance_ai_job' and params['p_claim'] is True
        raise AppError('stale_worker', 'Stale worker', 409)
    monkeypatch.setattr(generation, 'rpc', stale)
    with pytest.raises(AppError, match='Stale worker'):
        generation.run_job('old-job', SimpleNamespace(id='owner'))
    assert 'old-job' not in generation.RUNNING


def test_finish_passes_worker_and_explicit_recovery_context(monkeypatch):
    calls = []
    monkeypatch.setattr(generation, 'rpc', lambda name, params: calls.append((name, params)))
    generation.finish({'id': 'job', 'estimated_credits': 6}, SimpleNamespace(id='owner'), False, 4,
                      'Interrupted', recovery=True)
    name, params = calls[0]
    assert name == 'finish_ai_job'
    assert params['p_worker'] == generation.INSTANCE and params['p_recovery'] is True
    assert params['p_success'] is False


def test_published_comic_mutation_checks_active_job_not_only_comic_status(monkeypatch):
    from app.api.comics import _assert_mutable
    class Active:
        def select(self, *args): return self
        def eq(self, *args): return self
        def in_(self, *args): return self
        def limit(self, *args): return self
        def execute(self): return SimpleNamespace(data=[{'id': 'regeneration-job'}])
    monkeypatch.setattr(generation.db, 'table', lambda name: Active())
    with pytest.raises(AppError, match='active generation'):
        _assert_mutable({'id': 'comic', 'visibility': 'public', 'status': 'completed'})
