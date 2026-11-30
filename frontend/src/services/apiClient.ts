import { getSupabaseClient } from '../lib/supabase';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined || 'http://127.0.0.1:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly details?: unknown[]) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data: { session } } = await getSupabaseClient().auth.getSession();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers,
      signal: init.signal || ((init.method || 'GET').toUpperCase() === 'GET' ? AbortSignal.timeout(15000) : undefined),
    });
  } catch (error) {
    throw new ApiError(0, `Unable to reach the Meri Comic API at ${API_BASE_URL}. Check that FastAPI is running and CORS is configured for this frontend origin.`);
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let details: unknown[] | undefined;
    try {
      const body = await response.json() as { error?: { message?: string; details?: unknown[] } };
      if (body.error?.message) message = body.error.message;
      details = body.error?.details;
      if (details?.length) {
        const summary = details.map((detail: any) => `${Array.isArray(detail.loc) ? detail.loc.slice(1).join('.') : 'request'}: ${detail.msg || 'invalid value'}`).join('; ');
        message = `${message} (${summary})`;
      }
    } catch {
      // Keep errors generic when the server does not return JSON.
    }
    throw new ApiError(response.status, message, details);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
