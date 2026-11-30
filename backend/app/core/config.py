from functools import cached_property
from pathlib import Path
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str = Field(repr=False)
    OPENAI_API_KEY: str | None = Field(default=None, repr=False)
    MERI_EVAL_OPENAI_API_KEY: str | None = Field(default=None, repr=False)
    OPENAI_TEXT_MODEL: str = "gpt-6-luna"
    OPENAI_IMAGE_MODEL: str = "gpt-image-2.6-sunburst"
    OPENAI_IMAGE_SIZE: str = "1024x1024"
    OPENAI_IMAGE_QUALITY: str = "low"
    AI_GENERATION_ENABLED: bool = False
    AI_MAX_OUTPUT_TOKENS: int = Field(default=16000, ge=4000, le=32000)
    AI_REQUEST_TIMEOUT_SECONDS: int = Field(default=180, ge=30, le=600)
    AI_DEVELOPMENT_BUDGET_USD: float = Field(default=30, gt=0, le=30)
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
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="forbid"
    )


settings = Settings()
