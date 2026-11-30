from fastapi import Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.errors import AppError, app_error_handler, http_error_handler, unexpected_error_handler, validation_error_handler
from app.core.security import get_current_user
from app.db.supabase import db
from app.schemas.auth import AuthenticatedUser
from app.schemas.credits import CreditAccountResponse, CreditHistoryResponse, CreditTransactionResponse
from app.api.comics import router as comics_router
from app.api.content import router as content_router
from app.api.public import router as public_router
from app.api.ai import router as ai_router

app = FastAPI(
    title="Meri Comic API",
    description="Backend API for the Meri Comic application",
    version="1.0.0"
)

app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])
app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(StarletteHTTPException, http_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)
app.add_exception_handler(Exception, unexpected_error_handler)
app.include_router(comics_router)
app.include_router(content_router)
app.include_router(public_router)
app.include_router(ai_router)


@app.get("/")
def root():
    return {
        "message": "Meri Comic API is running"
    }


@app.get("/health")
def health_check():
    try:
        db.health_check()

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        return {
            "status": "unhealthy",
            "database": "disconnected"
        }


@app.get("/api/v1/auth/me", response_model=AuthenticatedUser)
def current_user(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    try:
        response = db.table("profiles").select("display_name").eq("id", str(user.id)).maybe_single().execute()
        profile = getattr(response, "data", None) or {}
    except Exception:
        profile = {}
    return user.model_copy(update={"display_name": profile.get("display_name")})


@app.get("/api/v1/credits", response_model=CreditAccountResponse)
def current_credit_account(user: AuthenticatedUser = Depends(get_current_user)) -> CreditAccountResponse:
    try:
        response = db.table("credit_accounts").select("user_id,balance,updated_at").eq("user_id", str(user.id)).maybe_single().execute()
    except Exception:
        raise AppError("credit_account_unavailable", "Credit balance is temporarily unavailable", status_code=503) from None
    if not getattr(response, "data", None):
        raise AppError("credit_account_not_found", "Credit account not found", status_code=404)
    return CreditAccountResponse.model_validate(response.data)


@app.get("/api/v1/credits/transactions", response_model=CreditHistoryResponse)
def current_credit_history(user: AuthenticatedUser = Depends(get_current_user)) -> CreditHistoryResponse:
    response = (
        db.table("credit_transactions")
        .select("id,generation_job_id,transaction_type,amount,description,created_at")
        .eq("user_id", str(user.id))
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    items = [CreditTransactionResponse.model_validate(row) for row in (response.data or [])]
    return CreditHistoryResponse(items=items)
