"""Local accounting and mocked transport only; never sends provider requests."""
import json
import subprocess
import sys

import httpx
import pytest

from app.core.config import settings
from app.core.errors import AppError
from app.schemas.ai import Refinement
from app.services import ai_budget
from app.services.ai_provider import OpenAIProvider


@pytest.fixture
def ledger(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, 'AI_DEVELOPMENT_BUDGET_USD', 5)
    monkeypatch.setattr(ai_budget, 'LEDGER', tmp_path / 'usage.sqlite3')
    monkeypatch.setattr(ai_budget, 'EVALUATION_LEDGER', tmp_path / 'evaluation.jsonl')
    monkeypatch.setattr(settings, 'OPENAI_API_KEY', 'synthetic-key')
    monkeypatch.setattr(settings, 'AI_GENERATION_ENABLED', True)
    yield
    for key, handle in list(ai_budget._handles.items()):
        ai_budget._release(handle)
        ai_budget._handles.pop(key)


def test_401_releases_and_allows_next_request_with_audit(ledger):
    calls = []
    def reject(request):
        calls.append(request)
        return httpx.Response(401, headers={'x-request-id': 'req-synthetic'}, json={'error': {'message': 'never expose this secret'}})
    provider = OpenAIProvider(httpx.Client(transport=httpx.MockTransport(reject)))
    for _ in range(2):
        with pytest.raises(AppError, match='authentication') as error:
            provider.text('Synthetic', Refinement, purpose='test')
        assert 'never expose' not in str(error.value)
    assert len(calls) == 2  # One dispatch per explicit invocation, no retries.
    with ai_budget.connection() as conn:
        assert conn.execute('select cost,outcome from requests').fetchall() == [(0., 'authentication_rejected')] * 2
        events = conn.execute("select details from accounting_events where event='reconciled'").fetchall()
        assert all(json.loads(e[0])['http_status'] == 401 for e in events)


@pytest.mark.parametrize('mode', ['timeout', 'missing_usage', 'server_error'])
def test_ambiguous_failures_release_lock_but_preserve_commitment(ledger, mode):
    def respond(request):
        if mode == 'timeout':
            raise httpx.ReadTimeout('private', request=request)
        return httpx.Response(500 if mode == 'server_error' else 200, json={'status': 'completed', 'output': []})
    with pytest.raises(AppError):
        OpenAIProvider(httpx.Client(transport=httpx.MockTransport(respond))).text('Synthetic', Refinement, purpose='test')
    assert not ai_budget._handles
    with pytest.raises(AppError, match='unknown billing'):
        ai_budget.reserve(.001, 'next', 'test')


def test_active_lock_and_idempotent_settlement(ledger):
    request = ai_budget.reserve(.01, 'test', 'model')
    with pytest.raises(AppError, match='currently running'):
        ai_budget.reserve(.01, 'concurrent', 'model')
    code = '''
import sys
from pathlib import Path
from app.services import ai_budget
from app.core.errors import AppError
ai_budget.LEDGER=Path(sys.argv[1])
try:
    ai_budget.reserve(.01,'concurrent','model')
except AppError as error:
    sys.exit(0 if error.code == 'ai_request_active' else 2)
sys.exit(3)
'''
    result = subprocess.run([sys.executable, '-c', code, str(ai_budget.LEDGER)], capture_output=True)
    assert result.returncode == 0
    ai_budget.reconcile(request, .003, 'responded', 'req', {})
    ai_budget.reconcile(request, .003, 'responded', 'req', {})
    with pytest.raises(ValueError):
        ai_budget.reconcile(request, 0., 'responded', 'req', {})
    with ai_budget.connection() as conn:
        assert conn.execute('select sum(cost) from requests').fetchone()[0] == .003
        assert conn.execute("select count(*) from accounting_events where event='reconciled'").fetchone()[0] == 1
    next_request = ai_budget.reserve(.001, 'next', 'model')
    ai_budget.reconcile(next_request, 0, 'authentication_rejected', None, None)


def test_crashed_process_does_not_hold_active_lock(ledger):
    code = '''
import os,sys
from pathlib import Path
from app.services import ai_budget
ai_budget.LEDGER=Path(sys.argv[1])
ai_budget.EVALUATION_LEDGER=Path(sys.argv[2])
ai_budget.reserve(.01,'synthetic','model')
os._exit(0)
'''
    result = subprocess.run([sys.executable, '-c', code, str(ai_budget.LEDGER), str(ai_budget.EVALUATION_LEDGER)], capture_output=True)
    assert result.returncode == 0
    with pytest.raises(AppError, match='unknown billing'):
        ai_budget.reserve(.01, 'after_restart', 'model')


def test_budget_never_exceeds_current_five_dollar_allocation(ledger):
    request = ai_budget.reserve(4.99, 'test', 'model')
    ai_budget.reconcile(request, 4.99, 'responded', None, {})
    with pytest.raises(AppError, match='insufficient'):
        ai_budget.reserve(.02, 'next', 'model')


def test_manual_reconciliation_backup_history_and_repeat(ledger, monkeypatch):
    request = ai_budget.reserve(.01, 'test', 'model')
    monkeypatch.setattr(sys, 'argv', ['budget', '--resolve-request', request, '--confirmed-cost-usd', '0', '--confirm-billing-reviewed'])
    with pytest.raises(AppError, match='currently running'):
        ai_budget.main()
    ai_budget.reconcile(request, None, 'failed', 'req', None)
    ai_budget.main()
    ai_budget.main()
    with ai_budget.connection() as conn:
        assert conn.execute('select cost,outcome from requests').fetchone() == (0., 'manually_reconciled')
        assert conn.execute("select count(*) from accounting_events where event='manual_reconciliation'").fetchone()[0] == 1
    assert list(ai_budget.LEDGER.parent.glob('ai-usage.reviewed-*.sqlite3'))
