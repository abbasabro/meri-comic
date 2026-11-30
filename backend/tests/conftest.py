"""Offline regression suite: explicit mock transports only."""
import urllib.request

import httpx
import pytest


@pytest.fixture(autouse=True)
def prohibit_live_http(monkeypatch):
    def blocked(*args, **kwargs):
        raise AssertionError('Live HTTP is forbidden in automated tests; use an isolated mock transport.')
    monkeypatch.setattr(httpx.HTTPTransport, 'handle_request', blocked)
    monkeypatch.setattr(urllib.request, 'urlopen', blocked)
