import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigError = !supabaseUrl || !supabaseAnonKey
  ? 'Supabase authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  : null;

export const supabase = createClient(
  supabaseUrl || 'https://missing-supabase-project.invalid',
  supabaseAnonKey || 'missing-anon-key',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);

export function getSupabaseClient() {
  if (supabaseConfigError) throw new Error(supabaseConfigError);
  return supabase;
}
