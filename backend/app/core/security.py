from datetime import datetime, timezone
import logging
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import (
    DecodeError,
    ExpiredSignatureError,
    ImmatureSignatureError,
    InvalidAudienceError,
    InvalidKeyError,
    InvalidIssuerError,
    InvalidSignatureError,
    MissingRequiredClaimError,
    PyJWKClientError,
)

from app.core.config import settings
from app.schemas.auth import AuthenticatedUser


bearer_scheme = HTTPBearer(auto_error=False)
logger = logging.getLogger(__name__)
SUPPORTED_PUBLIC_KEY_ALGORITHMS = {"RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "EdDSA"}


class TokenVerificationError(ValueError):
    pass


class TokenVerifier:
    def __init__(self) -> None:
        # Disable per-kid key caching so a rotated key is re-resolved. PyJWT
        # refreshes the JWKS set when a kid is not found; the short set cache
        # avoids fetching on every request while allowing rotation to settle.
        self._jwks_client = PyJWKClient(settings.jwks_url, cache_keys=False, cache_jwk_set=True, lifespan=300)

    def verify(self, token: str) -> AuthenticatedUser:
        algorithm: str | None = None
        kid: str | None = None
        key_matched: bool | None = None
        try:
            header = jwt.get_unverified_header(token)
        except DecodeError as exc:
            self._reject("token_parsing", "decode_error", algorithm, kid, key_matched, exc)

        try:
            algorithm = header.get("alg")
            kid = header.get("kid")
            if algorithm in SUPPORTED_PUBLIC_KEY_ALGORITHMS:
                if not kid:
                    self._reject("header_algorithm_validation", "jwks_kid_missing", algorithm, kid, False, InvalidKeyError("kid required"))
                signing_key = self._jwks_client.get_signing_key_from_jwt(token)
                key_matched = True
                self._validate_selected_jwk(signing_key, algorithm, kid)
                verification_key = signing_key.key
            elif algorithm == "HS256" and settings.SUPABASE_JWT_SECRET:
                verification_key = settings.SUPABASE_JWT_SECRET
            else:
                self._reject("header_algorithm_validation", "unsupported_algorithm", algorithm, kid, False, jwt.InvalidAlgorithmError("unsupported algorithm"))
        except PyJWKClientError as exc:
            self._reject("jwks_retrieval_or_selection", "jwks_key_unavailable", algorithm, kid, False, exc)
        except InvalidKeyError as exc:
            self._reject("signing_key_validation", "invalid_key", algorithm, kid, key_matched, exc)

        try:
            # Signature verification is intentionally separate from claim checks.
            payload = jwt.decode(
                token,
                verification_key,
                algorithms=[algorithm],
                options={
                    "verify_exp": False,
                    "verify_nbf": False,
                    "verify_iat": False,
                    "verify_iss": False,
                    "verify_aud": False,
                    "require": [],
                },
                leeway=settings.JWT_LEEWAY_SECONDS,
            )
        except InvalidSignatureError as exc:
            self._reject("signature_verification", "invalid_signature", algorithm, kid, key_matched, exc)
        except InvalidKeyError as exc:
            self._reject("signature_verification", "invalid_key", algorithm, kid, key_matched, exc)
        except DecodeError as exc:
            self._reject("signature_verification", "decode_error", algorithm, kid, key_matched, exc)
        except jwt.PyJWTError as exc:
            self._reject("signature_verification", "other_pyjwt_error", algorithm, kid, key_matched, exc)

        try:
            payload = jwt.decode(
                token,
                verification_key,
                algorithms=[algorithm],
                options={
                    "verify_signature": False,
                    "verify_exp": False,
                    "verify_nbf": False,
                    "verify_iat": False,
                    "verify_iss": False,
                    "verify_aud": False,
                    "require": ["exp", "sub"],
                },
                leeway=settings.JWT_LEEWAY_SECONDS,
            )
        except MissingRequiredClaimError as exc:
            self._reject("required_claim_validation", "required_claim_missing", algorithm, kid, key_matched, exc)
        except DecodeError as exc:
            self._reject("required_claim_validation", "decode_error", algorithm, kid, key_matched, exc)

        for claim, options, category in (
            ("nbf", {"verify_nbf": True}, "future_nbf"),
            ("iat", {"verify_iat": True}, "future_iat"),
            ("exp", {"verify_exp": True}, "expired"),
        ):
            try:
                jwt.decode(
                    token,
                    verification_key,
                    algorithms=[algorithm],
                    options={
                        "verify_signature": False,
                        "verify_exp": options.get("verify_exp", False),
                        "verify_nbf": options.get("verify_nbf", False),
                        "verify_iat": options.get("verify_iat", False),
                        "verify_iss": False,
                        "verify_aud": False,
                    },
                    leeway=settings.JWT_LEEWAY_SECONDS,
                )
            except ImmatureSignatureError as exc:
                self._reject("required_claim_validation", category, algorithm, kid, key_matched, exc)
            except ExpiredSignatureError as exc:
                self._reject("required_claim_validation", "expired", algorithm, kid, key_matched, exc)
            except MissingRequiredClaimError as exc:
                self._reject("required_claim_validation", f"missing_{claim}", algorithm, kid, key_matched, exc)

        try:
            jwt.decode(token, verification_key, algorithms=[algorithm], options={"verify_signature": False, "verify_exp": False, "verify_nbf": False, "verify_iat": False, "verify_iss": True, "verify_aud": False}, issuer=settings.jwt_issuer)
        except InvalidIssuerError as exc:
            self._reject("issuer_validation", "invalid_issuer", algorithm, kid, key_matched, exc)
        except jwt.PyJWTError as exc:
            self._reject("issuer_validation", "other_pyjwt_error", algorithm, kid, key_matched, exc)

        try:
            jwt.decode(token, verification_key, algorithms=[algorithm], options={"verify_signature": False, "verify_exp": False, "verify_nbf": False, "verify_iat": False, "verify_iss": False, "verify_aud": True}, audience=settings.SUPABASE_JWT_AUDIENCE)
        except InvalidAudienceError as exc:
            self._reject("audience_validation", "invalid_audience", algorithm, kid, key_matched, exc)
        except jwt.PyJWTError as exc:
            self._reject("audience_validation", "other_pyjwt_error", algorithm, kid, key_matched, exc)

        try:
            user_id = UUID(str(payload["sub"]))
            expires_at = datetime.fromtimestamp(int(payload["exp"]), tz=timezone.utc)
        except (KeyError, TypeError, ValueError) as exc:
            self._reject("required_claim_validation", "invalid_required_claim", algorithm, kid, key_matched, exc)

        try:
            return AuthenticatedUser(id=user_id, email=payload.get("email"), role=payload.get("role"), audience=payload.get("aud"), expires_at=expires_at)
        except ValueError as exc:
            self._reject("required_claim_validation", "invalid_user_subject", algorithm, kid, key_matched, exc)

    def _validate_selected_jwk(self, signing_key: object, algorithm: str, kid: str) -> None:
        jwk_data = getattr(signing_key, "_jwk_data", None)
        if not isinstance(jwk_data, dict):
            return
        if jwk_data.get("kid") != kid:
            self._reject("signing_key_validation", "kid_mismatch", algorithm, kid, False, InvalidKeyError("kid mismatch"))
        if jwk_data.get("use") not in (None, "sig"):
            self._reject("signing_key_validation", "key_not_for_signing", algorithm, kid, False, InvalidKeyError("key use mismatch"))
        expected_key_type = "EC" if algorithm.startswith("ES") else "RSA" if algorithm.startswith("RS") else None
        if expected_key_type and jwk_data.get("kty") != expected_key_type:
            self._reject("signing_key_validation", "key_type_mismatch", algorithm, kid, False, InvalidKeyError("key type mismatch"))
        expected_curve = {"ES256": "P-256", "ES384": "P-384", "ES512": "P-521"}.get(algorithm)
        if expected_curve and jwk_data.get("crv") != expected_curve:
            self._reject("signing_key_validation", "curve_mismatch", algorithm, kid, False, InvalidKeyError("curve mismatch"))
        if jwk_data.get("alg") not in (None, algorithm):
            self._reject("signing_key_validation", "key_algorithm_mismatch", algorithm, kid, False, InvalidKeyError("key algorithm mismatch"))

    @staticmethod
    def _reject(stage: str, category: str, algorithm: str | None, kid: str | None, key_matched: bool | None, cause: Exception | None = None) -> None:
        logger.warning(
            "jwt_verification_failed stage=%s category=%s exception=%s actual_alg=%s expected_public_algorithms=%s kid_present=%s kid_match=%s",
            stage,
            category,
            type(cause).__name__ if cause else "none",
            algorithm or "missing",
            ",".join(sorted(SUPPORTED_PUBLIC_KEY_ALGORITHMS)) + (",HS256" if settings.SUPABASE_JWT_SECRET else ""),
            bool(kid),
            key_matched,
        )
        raise TokenVerificationError(category) from cause


token_verifier = TokenVerifier()


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required", headers={"WWW-Authenticate": "Bearer"})
    try:
        return token_verifier.verify(credentials.credentials)
    except ValueError as exc:
        logger.warning("jwt_authentication_rejected status=401 category=%s", str(exc))
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token", headers={"WWW-Authenticate": "Bearer"}) from exc
