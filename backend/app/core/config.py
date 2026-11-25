from functools import cached_property
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str
    APP_ENV: str = "development"
    SUPABASE_JWKS_URL: str | None = None
    SUPABASE_JWT_ISSUER: str | None = None
    SUPABASE_JWT_AUDIENCE: str = "authenticated"
    SUPABASE_JWT_SECRET: str | None = Field(default=None, repr=False)
    JWT_LEEWAY_SECONDS: int = 30
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("SUPABASE_URL")
    @classmethod
    def validate_supabase_url(cls, value: str) -> str:
        value = value.rstrip("/")
        if not value.startswith(("https://", "http://")):
            raise ValueError("SUPABASE_URL must be an HTTP(S) URL")
        return value

    @field_validator("SUPABASE_SERVICE_ROLE_KEY")
    @classmethod
    def validate_service_role_key(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("SUPABASE_SERVICE_ROLE_KEY must not be empty")
        return value

    @model_validator(mode="after")
    def validate_environment(self) -> "Settings":
        origins = self.cors_origin_list
        if not origins:
            raise ValueError("CORS_ORIGINS must contain at least one origin")
        for origin in origins:
            parsed = urlparse(origin)
            if origin == "*" or parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
                raise ValueError("CORS_ORIGINS must contain explicit HTTP(S) origins")

        if not 0 <= self.JWT_LEEWAY_SECONDS <= 60:
            raise ValueError("JWT_LEEWAY_SECONDS must be between 0 and 60 seconds")

        if self.APP_ENV.lower() in {"production", "prod"}:
            if not self.SUPABASE_URL.startswith("https://"):
                raise ValueError("Production Supabase configuration must use HTTPS")
            if any(not origin.startswith("https://") for origin in origins):
                raise ValueError("Production CORS origins must use HTTPS")
            if self.SUPABASE_JWKS_URL and not self.SUPABASE_JWKS_URL.startswith("https://"):
                raise ValueError("Production JWKS configuration must use HTTPS")
            if self.SUPABASE_JWT_ISSUER and not self.SUPABASE_JWT_ISSUER.startswith("https://"):
                raise ValueError("Production JWT issuer must use HTTPS")
        return self

    @cached_property
    def jwt_issuer(self) -> str:
        return self.SUPABASE_JWT_ISSUER or f"{self.SUPABASE_URL}/auth/v1"

    @cached_property
    def jwks_url(self) -> str:
        return self.SUPABASE_JWKS_URL or f"{self.jwt_issuer}/.well-known/jwks.json"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="forbid"
    )


settings = Settings()
