from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AuthenticatedUser(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: UUID
    email: str | None = None
    display_name: str | None = None
    role: str | None = None
    audience: str | None = None
    expires_at: datetime | None = None
