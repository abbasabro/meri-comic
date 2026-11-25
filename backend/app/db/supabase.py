from supabase import create_client, Client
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

    def table(self, table_name: str):
        return supabase.table(table_name)

    def storage_bucket(self, bucket_name: str):
        return supabase.storage.from_(bucket_name)

    def rpc(self, function_name: str, params: dict):
        return supabase.rpc(function_name, params)

    def health_check(self) -> None:
        supabase.table("profiles").select("id").limit(1).execute()


db = SupabaseService()
