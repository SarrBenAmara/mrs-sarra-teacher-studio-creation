import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.45.4';
import { AIError } from './providers/types.ts';

const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '*').split(',').map((s) => s.trim()).filter(Boolean);

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0] ?? '';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin'
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'content-type': 'application/json' }
  });
}

export function errorResponse(req: Request, e: unknown): Response {
  if (e instanceof AIError) return json(req, { error: { code: e.code, message: e.message } }, e.status);
  if (e instanceof HttpError) return json(req, { error: { code: e.code, message: e.message } }, e.status);
  console.error(e);
  return json(req, { error: { code: 'unknown', message: 'Unexpected server error.' } }, 500);
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export interface Ctx {
  user: User;
  /** Runs as the caller — every query is subject to Row Level Security. */
  db: SupabaseClient;
  /** Service role — only used for append-only logs (history/usage). */
  admin: SupabaseClient;
}

/** Verifies the caller's JWT server-side. Optionally restricts to a single owner email. */
export async function authenticate(req: Request): Promise<Ctx> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) throw new HttpError(401, 'unauthenticated', 'Please sign in.');
  const url = Deno.env.get('SUPABASE_URL')!;
  const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false }
  });
  const { data, error } = await db.auth.getUser(authHeader.slice(7));
  if (error || !data.user) throw new HttpError(401, 'unauthenticated', 'Your session has expired. Please sign in again.');

  const ownerEmail = Deno.env.get('OWNER_EMAIL')?.toLowerCase();
  if (ownerEmail && data.user.email?.toLowerCase() !== ownerEmail) {
    throw new HttpError(403, 'forbidden', 'This account is not authorised to use Teacher Studio.');
  }
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  return { user: data.user, db, admin };
}

export async function readJson<T>(req: Request, maxBytes = 12_000_000): Promise<T> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > maxBytes) throw new HttpError(413, 'too_large', 'The request is too large.');
  const raw = await req.text();
  if (raw.length > maxBytes) throw new HttpError(413, 'too_large', 'The request is too large.');
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpError(400, 'bad_json', 'Malformed request body.');
  }
}

export interface UserSettings {
  ai_provider: string;
  ai_model: string;
  temperature: number;
  hourly_request_limit: number;
  language_variant: string;
}

export async function loadSettings(ctx: Ctx): Promise<UserSettings> {
  const { data } = await ctx.db.from('user_settings').select('*').eq('owner_id', ctx.user.id).maybeSingle();
  return {
    ai_provider: data?.ai_provider ?? 'gemini',
    ai_model: data?.ai_model ?? (Deno.env.get('GEMINI_DEFAULT_MODEL') ?? 'gemini-3.5-flash'),
    temperature: Number(data?.temperature ?? 0.4),
    hourly_request_limit: data?.hourly_request_limit ?? 40,
    language_variant: data?.language_variant ?? 'en-GB'
  };
}

/** Per-user hourly limit, enforced server-side from the usage log. */
export async function enforceRateLimit(ctx: Ctx, limit: number): Promise<void> {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await ctx.admin
    .from('generation_history')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ctx.user.id)
    .gte('created_at', since);
  if ((count ?? 0) >= limit) {
    throw new HttpError(429, 'rate_limited', `Hourly limit of ${limit} AI requests reached. You can change it in AI Engine Settings.`);
  }
}

export async function logGeneration(
  ctx: Ctx,
  row: {
    kind: string; provider: string; model: string; status: 'success' | 'error'; error_code?: string | null;
    document_id?: string | null; memory_ids?: string[]; example_ids?: string[]; duration_ms?: number;
    input_tokens?: number | null; output_tokens?: number | null;
  }
): Promise<void> {
  const { input_tokens, output_tokens, ...hist } = row;
  await ctx.admin.from('generation_history').insert({ owner_id: ctx.user.id, ...hist });
  if (row.status === 'success') {
    await ctx.admin.from('ai_usage').insert({
      owner_id: ctx.user.id, provider: row.provider, model: row.model, kind: row.kind,
      input_tokens: input_tokens ?? null, output_tokens: output_tokens ?? null
    });
  }
}

export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
    if (req.method !== 'POST') return json(req, { error: { code: 'method', message: 'POST only' } }, 405);
    try {
      return await fn(req);
    } catch (e) {
      return errorResponse(req, e);
    }
  };
}
