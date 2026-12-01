"""Deployment guard only: never initialize a replacement AI accounting ledger."""
import os
from pathlib import Path

from app.core.config import settings

if settings.AI_GENERATION_ENABLED and not (Path(__file__).parent / "runtime" / "ai-usage.sqlite3").is_file():
    raise SystemExit("AI enabled but existing accounting ledger is absent. Stop and obtain the owner's accounting handover; never reset usage.")

os.execvp("python", ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"])
