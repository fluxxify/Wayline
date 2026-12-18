import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    supabaseAnonKey.length > 20
);

let clientInstance: SupabaseClient | null = null;

/**
 * Returns the browser Supabase client using only the public anon key.
 * Never embeds or accepts a Supabase service_role credential on the client.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export interface AuthState {
  configured: boolean;
  session: Session | null;
  user: User | null;
}

export async function getCurrentAuthState(): Promise<AuthState> {
  const client = getSupabaseClient();
  if (!client) {
    return { configured: false, session: null, user: null };
  }
  const { data } = await client.auth.getSession();
  return {
    configured: true,
    session: data.session,
    user: data.session?.user ?? null,
  };
}

export async function signInWithEmail(email: string, password: string) {
  const client = getSupabaseClient();
  if (!client) {
    return {
      user: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
    };
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  return {
    user: data.user ?? null,
    error: error?.message ?? null,
  };
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  const client = getSupabaseClient();
  if (!client) {
    return {
      user: null,
      error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
    };
  }
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName.trim() || email.split('@')[0],
      },
    },
  });
  return {
    user: data.user ?? null,
    error: error?.message ?? null,
  };
}

export async function signOutAccount(): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: null };
  const { error } = await client.auth.signOut();
  return { error: error?.message ?? null };
}
