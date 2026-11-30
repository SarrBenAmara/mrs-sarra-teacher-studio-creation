import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anon);

/**
 * Public client. The anon key is designed to be public: every table is protected by
 * Row Level Security, and AI keys never reach the browser (they live in Edge Function secrets).
 */
export const supabase = createClient(url ?? 'http://localhost:54321', anon ?? 'missing-anon-key', {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export const SUPABASE_URL = url ?? '';
export const SUPABASE_ANON = anon ?? '';
