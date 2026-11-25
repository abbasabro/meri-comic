# Meri Comic Backend

## Setup

From the `backend` directory:

```powershell
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
```

Copy `.env.example` to `.env` and provide the Supabase URL and service-role key. Configure `SUPABASE_JWKS_URL`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE`, and `CORS_ORIGINS` for the deployment. Keep service-role keys and JWT secrets out of frontend configuration.

For local development, keep `CORS_ORIGINS=http://localhost:3000`, matching the frontend Vite script. For production, set `APP_ENV=production`, use an HTTPS Supabase URL, and set `CORS_ORIGINS` to the exact HTTPS origin of the deployed frontend, for example `https://comic.example` only when that is the real deployment origin. Wildcard origins are rejected.

JWT verification uses the Supabase JWKS endpoint for public-key algorithms and validates the signature, issuer, audience, expiry, and subject. A legacy HS256 path is available only when `SUPABASE_JWT_SECRET` is explicitly configured.

## Run

```powershell
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

OpenAPI documentation is available at `http://localhost:8000/docs`.

## Test

```powershell
python -m pytest -q
```

Tests use isolated signing keys and mocked database/storage calls. They do not access production users, credits, storage, or database mutations.
