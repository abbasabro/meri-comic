"""Local durable development-dollar ledger. No stories, images or credentials stored."""
import json
from pathlib import Path
import sqlite3
import math
from uuid import uuid4
from datetime import datetime, timezone
from contextlib import contextmanager
import os
import threading

from app.core.config import settings
from app.core.errors import AppError

BACKEND = Path(__file__).resolve().parents[2]
LEDGER = BACKEND / "runtime" / "ai-usage.sqlite3"
EVALUATION_LEDGER = BACKEND / "evaluation" / "results" / "cost-ledger.jsonl"
_handles = {}
_mutex = threading.RLock()


def _acquire():
    """OS-owned lock: survives threads/processes, releases automatically on crash."""
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    handle = LEDGER.with_suffix('.lock').open('a+b')
    try:
        handle.seek(0)
        if os.name == 'nt':
            import msvcrt
            if handle.read(1) == b'':
                handle.write(b'0')
                handle.flush()
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return handle
    except OSError:
        handle.close()
        raise AppError('ai_request_active', 'An AI request is currently running. Wait for it to finish.', 409) from None


def _release(handle):
    if os.name == 'nt':
        import msvcrt
        handle.seek(0)
        msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
    handle.close()


def evaluation_commitment() -> float:
    states = {}
    if EVALUATION_LEDGER.exists():
        for line in EVALUATION_LEDGER.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            event = json.loads(line)
            state = states.setdefault(event["request_id"], {"estimate": 0, "actual": None})
            if event["event"] == "reserved":
                state["estimate"] = event["estimated_cost_usd"]
            elif event["event"] == "reconciled":
                state["actual"] = event.get("actual_cost_usd")
    return sum(float(s["actual"] if s["actual"] is not None else s["estimate"]) for s in states.values())


@contextmanager
def connection():
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(LEDGER, timeout=10)
    conn.execute("create table if not exists requests (id text primary key, created_at text, purpose text, model text, estimate real, cost real, outcome text, provider_request_id text, usage text)")
    conn.execute("create table if not exists accounting_events (sequence integer primary key, request_id text, created_at text, event text, details text)")
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def _event(conn, request_id, event, details):
    conn.execute('insert into accounting_events(request_id,created_at,event,details) values (?,?,?,?)',
                 (request_id, datetime.now(timezone.utc).isoformat(), event, json.dumps(details)))


def reserve(estimate: float, purpose: str, model: str) -> str:
    with _mutex:
        handle = _acquire()
        try:
            request_id = _reserve(estimate, purpose, model)
            _handles[request_id] = handle
            return request_id
        except BaseException:
            _release(handle)
            raise


def _reserve(estimate: float, purpose: str, model: str) -> str:
    if not math.isfinite(estimate) or not 0 < estimate <= 30:
        raise AppError("ai_budget_invalid", "AI request estimate is invalid", 503)
    with connection() as conn:
        conn.execute("begin immediate")
        if conn.execute("select count(*) from requests where outcome in ('reserved','unknown')").fetchone()[0]:
            raise AppError("ai_usage_unresolved", "A previous AI request has unknown billing. Review and reconcile the local usage ledger before continuing; no new request was sent.", 409)
        committed = conn.execute("select coalesce(sum(coalesce(cost,estimate)),0) from requests").fetchone()[0]
        if committed + evaluation_commitment() + estimate > settings.AI_DEVELOPMENT_BUDGET_USD:
            raise AppError("ai_budget_exceeded", "The remaining development API budget is insufficient. No request was sent.", 402)
        request_id = str(uuid4())
        conn.execute("insert into requests values (?,?,?,?,?,null,'reserved',null,null)",
                     (request_id, datetime.now(timezone.utc).isoformat(), purpose, model, estimate))
        _event(conn, request_id, 'reserved', {'estimate_usd': estimate})
        return request_id


def reconcile(request_id: str, cost: float | None, outcome: str, provider_id: str | None, usage: dict | None, *, http_status=None):
    # Missing usage stays committed and blocks later dispatch until manually reconciled.
    if cost is not None and (not math.isfinite(cost) or cost < 0):
        raise ValueError('Invalid reconciled cost')
    with _mutex:
        try:
            with connection() as conn:
                conn.execute('begin immediate')
                row = conn.execute('select cost,outcome from requests where id=?', (request_id,)).fetchone()
                if row is None:
                    raise ValueError('Unknown reservation')
                target = outcome if cost is not None else 'unknown'
                if row[1] != 'reserved':
                    if row[0] == cost and row[1] == target:
                        return
                    raise ValueError('Reservation already reconciled; use reviewed manual resolution')
                conn.execute("update requests set cost=?,outcome=?,provider_request_id=?,usage=? where id=?",
                             (cost, target, provider_id, json.dumps(usage), request_id))
                _event(conn, request_id, 'reconciled', {'cost_usd': cost, 'outcome': target, 'http_status': http_status})
        finally:
            handle = _handles.pop(request_id, None)
            if handle:
                _release(handle)


def note_outcome(request_id: str, outcome: str):
    with connection() as conn:
        conn.execute('begin immediate')
        conn.execute("update requests set outcome=case when cost is null then 'unknown' else ? end where id=? and outcome in ('responded','unknown')", (outcome, request_id))
        _event(conn, request_id, 'content_validation', {'outcome': outcome})


def main():
    """Offline accounting command only. Never dispatches provider/DB requests."""
    import argparse
    parser = argparse.ArgumentParser(description="Inspect or manually reconcile local development API accounting; no API requests.")
    parser.add_argument("--resolve-request")
    parser.add_argument("--confirmed-cost-usd", type=float)
    parser.add_argument("--confirm-billing-reviewed", action="store_true")
    args = parser.parse_args()
    if args.resolve_request:
        if not args.confirm_billing_reviewed or args.confirmed_cost_usd is None or not math.isfinite(args.confirmed_cost_usd) or args.confirmed_cost_usd < 0:
            parser.error("resolution requires a nonnegative confirmed cost and --confirm-billing-reviewed")
        handle = _acquire()  # Never resolve while a provider dispatch owns the lock.
        try:
            # SQLite backup is consistent even when a reader has the database open.
            backup = LEDGER.with_name('ai-usage.reviewed-' + str(uuid4()) + '.sqlite3')
            with sqlite3.connect(LEDGER) as source, sqlite3.connect(backup) as destination:
                source.backup(destination)
            with connection() as conn:
                conn.execute('begin immediate')
                old = conn.execute('select estimate,cost,outcome from requests where id=?', (args.resolve_request,)).fetchone()
                if old and old[2] == 'manually_reconciled' and old[1] == args.confirmed_cost_usd:
                    pass  # Idempotent reviewed resolution.
                elif old and old[2] in ('unknown', 'reserved'):
                    conn.execute("update requests set cost=?,outcome='manually_reconciled' where id=?", (args.confirmed_cost_usd, args.resolve_request))
                    _event(conn, args.resolve_request, 'manual_reconciliation', {'previous': old, 'confirmed_cost_usd': args.confirmed_cost_usd, 'billing_reviewed': True})
                else:
                    parser.error('request was not found or is already settled')
        finally:
            _release(handle)
    with connection() as conn:
        found = conn.execute("select id,created_at,purpose,model,estimate,cost,outcome,provider_request_id from requests order by created_at").fetchall()
    production = sum(row[5] if row[5] is not None else row[4] for row in found)
    print(json.dumps({"production_requests": found, "production_committed_usd": production,
                      "evaluation_committed_usd": evaluation_commitment(), "approved_budget_usd": settings.AI_DEVELOPMENT_BUDGET_USD}, indent=2))


def usage_cost(raw: dict | None, *, image: bool) -> float | None:
    def count(value):
        return value if type(value) is int and value >= 0 else None
    if not isinstance(raw, dict):
        return None
    inp, out, total = (count(raw.get(k)) for k in ("input_tokens", "output_tokens", "total_tokens"))
    if inp is None or out is None or total is None or total != inp + out:
        return None
    details = raw.get("input_tokens_details")
    if not isinstance(details, dict):
        return None
    if image:
        text, refs = count(details.get("text_tokens")), count(details.get("image_tokens"))
        output_details = raw.get("output_tokens_details")
        # GPT Image output_tokens is billable image output if details are omitted.
        output = count(output_details.get("image_tokens")) if isinstance(output_details, dict) else out
        if text is None or refs is None or output is None or text + refs != inp or output != out:
            return None
        return (text * 5 + refs * 8 + output * 30) / 1_000_000
    cached = count(details.get("cached_tokens", 0))
    if cached is None or cached > inp:
        return None
    return ((inp - cached) * .10 + cached * .01 + out * .50) / 1_000_000


if __name__ == "__main__":
    main()
