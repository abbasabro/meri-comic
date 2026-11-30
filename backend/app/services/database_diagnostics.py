"""Allowlisted DB diagnostics. Never format exception messages, bodies or headers."""
from contextvars import ContextVar
import re

import httpx

CONTEXT = ContextVar('ai_database_context', default=None)


def classify(exc):
    code = str(getattr(exc, 'code', '') or '')
    code = code if re.fullmatch(r'(?:[0-9A-Z]{5}|PGRST[0-9]{3}|[1-5][0-9]{2})', code) else 'unknown'
    response = getattr(exc, 'response', None)
    status = getattr(response, 'status_code', None)
    status = status if isinstance(status, int) and 100 <= status <= 599 else None
    if status is None and re.fullmatch(r'[1-5][0-9]{2}', code):
        status = int(code)  # SDK proxy/non-JSON errors preserve status as code.
    if isinstance(exc, httpx.TimeoutException) or code in {'57014', 'PGRST003'} or status == 504:
        category, transient = 'timeout', True
    elif isinstance(exc, httpx.TransportError) or code.startswith('08') or code in {'53300', '57P01', '57P02', '57P03', 'PGRST000', 'PGRST001', 'PGRST002'} or status in {429, 502, 503}:
        category, transient = 'connectivity_unavailable', True
    elif code == '42883':
        category, transient = 'missing_function', False
    elif code in {'PGRST203', '42P13'}:
        category, transient = 'incompatible_signature', False
    elif code == 'PGRST202':
        # PostgREST cannot distinguish absent function, wrong arguments and stale cache.
        category, transient = 'rpc_not_exposed_or_signature', False
    elif code in {'42501', 'PGRST301', 'PGRST302', 'PGRST303'} or status in {401, 403}:
        category, transient = 'permission_denied', False
    elif code.startswith('23'):
        category, transient = 'constraint_rejected', False
    else:
        category, transient = 'database_operation_failed', False
    return code, status, category, transient


def context_id(key):
    from uuid import UUID
    try:
        return str(UUID(str((CONTEXT.get() or {}).get(key))))
    except (ValueError, TypeError):
        return None
