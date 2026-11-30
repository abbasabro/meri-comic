from supabase import create_client, Client, ClientOptions
from app.core.config import settings


supabase: Client = create_client(
    settings.SUPABASE_URL,
    settings.SUPABASE_SERVICE_ROLE_KEY
)


class SupabaseService:
    """Application boundary around the service-role Supabase client.

    The service-role key bypasses RLS, so callers must authorize access before
    invoking mutating methods. The key is never returned to clients.
    """

    def __init__(self):
        self._readiness_client = None

    def table(self, table_name: str):
        return supabase.table(table_name)

    def storage_bucket(self, bucket_name: str):
        return supabase.storage.from_(bucket_name)

    def rpc(self, function_name: str, params: dict):
        if function_name == 'ai_generation_capabilities':
            # Dedicated read-only timeout; no shared mutation timeout changes.
            if self._readiness_client is None:
                self._readiness_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY,
                    options=ClientOptions(postgrest_client_timeout=10, postgrest_client_retry=False))
            return self._readiness_client.rpc(function_name, params)
        return supabase.rpc(function_name, params)

    def health_check(self) -> None:
        supabase.table("profiles").select("id").limit(1).execute()


db = SupabaseService()
