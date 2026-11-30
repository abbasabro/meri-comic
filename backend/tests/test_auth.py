from datetime import datetime, timedelta, timezone
import base64
from types import SimpleNamespace
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from jwt import PyJWK
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import token_verifier
from app.main import app
from app.db.supabase import db


TEST_SECRET = "test-only-secret-0123456789abcdef0123456789abcdef0123456789abcdef"


@pytest.fixture
def client(monkeypatch):
    # auth/me also hydrates display_name; do not fall through to live Supabase.
    class ProfileQuery:
        def select(self, *args): return self
        def eq(self, *args): return self
        def maybe_single(self): return self
        def execute(self): return SimpleNamespace(data={'display_name': 'Test creator'})
    monkeypatch.setattr(db, 'table', lambda name: ProfileQuery())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", TEST_SECRET)
    monkeypatch.setattr(settings, "SUPABASE_JWT_AUDIENCE", "authenticated")
    with TestClient(app) as test_client:
        yield test_client


def make_token(algorithm="HS256", key=TEST_SECRET, omit_sub=False, **overrides) -> str:
    claims = {
        "sub": str(uuid4()),
        "aud": "authenticated",
        "iss": settings.jwt_issuer,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        "email": "test@example.com",
        "role": "authenticated",
    }
    if omit_sub:
        claims.pop("sub")
    claims.update(overrides)
    headers = {"kid": "test-key"} if algorithm.startswith(("RS", "ES")) else None
    return jwt.encode(claims, key, algorithm=algorithm, headers=headers)


def make_es256_jwk(private_key, kid="test-key", curve="P-256", alg="ES256", key_type="EC", use="sig"):
    numbers = private_key.public_key().public_numbers()
    encode = lambda value: base64.urlsafe_b64encode(value.to_bytes(32, "big")).rstrip(b"=").decode()
    return PyJWK.from_dict({"kty": key_type, "crv": curve, "x": encode(numbers.x), "y": encode(numbers.y), "kid": kid, "alg": alg, "use": use})


def make_es256_token(private_key, **overrides):
    return make_token(algorithm="ES256", key=private_key, **overrides)


def test_auth_me_returns_identity_from_verified_token(client):
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {make_token()}"})

    assert response.status_code == 200
    assert response.json()["email"] == "test@example.com"
    assert response.json()["role"] == "authenticated"


def test_auth_rejects_missing_token(client):
    response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["message"] == "Authentication required"


@pytest.mark.parametrize("claims", [{"exp": datetime.now(timezone.utc) - timedelta(seconds=60)}, {"aud": "wrong"}])
def test_auth_rejects_invalid_or_expired_token(client, claims):
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {make_token(**claims)}"})

    assert response.status_code == 401
    assert response.json()["error"]["message"] == "Invalid or expired access token"


@pytest.mark.parametrize("token", ["not-a-jwt", make_token(algorithm="HS384"), make_token(omit_sub=True), make_token(sub="not-a-uuid")])
def test_auth_rejects_malformed_invalid_subject_and_unsupported_algorithm(client, token):
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_auth_rejects_wrong_issuer(client):
    token = make_token(iss="https://wrong.example/auth/v1")

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_auth_rejects_hs256_without_legacy_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    token = make_token()

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_auth_accepts_valid_jwks_signature(client, monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: SimpleNamespace(key=private_key.public_key()))
    token = make_token(algorithm="RS256", key=private_key)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200


def test_auth_rejects_invalid_jwks_signature(client, monkeypatch):
    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    wrong_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: SimpleNamespace(key=wrong_key.public_key()))
    token = make_token(algorithm="RS256", key=signing_key)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_es256_valid_p256_jwk(client, monkeypatch):
    private_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    jwk = make_es256_jwk(private_key)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: jwk)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {make_es256_token(private_key)}"})

    assert response.status_code == 200


def test_es256_invalid_signature_is_classified(client, monkeypatch, caplog):
    signing_key = ec.generate_private_key(ec.SECP256R1())
    wrong_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: make_es256_jwk(wrong_key))

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {make_es256_token(signing_key)}"})

    assert response.status_code == 401
    assert "stage=signature_verification" in caplog.text
    assert "exception=InvalidSignatureError" in caplog.text


@pytest.mark.parametrize(
    "overrides,category,exception_name",
    [
        ({"iss": "https://wrong.example/auth/v1"}, "issuer_validation", "InvalidIssuerError"),
        ({"aud": "wrong"}, "audience_validation", "InvalidAudienceError"),
        ({"exp": datetime.now(timezone.utc) - timedelta(seconds=60)}, "required_claim_validation", "ExpiredSignatureError"),
        ({"nbf": datetime.now(timezone.utc) + timedelta(seconds=60)}, "required_claim_validation", "ImmatureSignatureError"),
        ({"iat": datetime.now(timezone.utc).timestamp() + 60}, "required_claim_validation", "ImmatureSignatureError"),
        ({}, "required_claim_validation", "MissingRequiredClaimError"),
    ],
)
def test_es256_claim_failures_are_classified(client, monkeypatch, caplog, overrides, category, exception_name):
    private_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: make_es256_jwk(private_key))
    if exception_name == "MissingRequiredClaimError":
        token = make_token(algorithm="ES256", key=private_key, omit_sub=True)
    else:
        token = make_es256_token(private_key, **overrides)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert f"stage={category}" in caplog.text
    assert f"exception={exception_name}" in caplog.text


def test_es256_invalid_ec_metadata_is_rejected(client, monkeypatch, caplog):
    private_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    invalid_jwk = SimpleNamespace(
        key=private_key.public_key(),
        _jwk_data={"kty": "EC", "crv": "P-384", "kid": "test-key", "alg": "ES256", "use": "sig"},
    )
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: invalid_jwk)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {make_es256_token(private_key)}"})

    assert response.status_code == 401
    assert "stage=signing_key_validation" in caplog.text
    assert "category=curve_mismatch" in caplog.text


def test_es256_token_within_clock_skew_tolerance_is_accepted(client, monkeypatch):
    private_key = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", None)
    monkeypatch.setattr(token_verifier._jwks_client, "get_signing_key_from_jwt", lambda _: make_es256_jwk(private_key))
    token = make_es256_token(private_key, nbf=datetime.now(timezone.utc).timestamp() + 10, iat=datetime.now(timezone.utc).timestamp() + 10)

    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
