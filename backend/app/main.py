from fastapi import FastAPI
from app.db.supabase import supabase

app = FastAPI(
    title="Meri Comic API",
    description="Backend API for the Meri Comic application",
    version="1.0.0"
)


@app.get("/")
def root():
    return {
        "message": "Meri Comic API is running"
    }


@app.get("/health")
def health_check():
    try:
        response = supabase.table("profiles").select("id").limit(1).execute()

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception as error:
        return {
            "status": "unhealthy",
            "database": "disconnected",
            "error": str(error)
        }