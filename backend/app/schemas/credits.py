from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class CreditAccountResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    balance: int
    updated_at: datetime | None = None


class CreditTransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    generation_job_id: UUID | None = None
    transaction_type: str
    amount: int
    description: str | None = None
    created_at: datetime


class CreditHistoryResponse(BaseModel):
    items: list[CreditTransactionResponse]
