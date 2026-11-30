/** Maps backend/provider error codes to clear, teacher-facing messages. */
export class AppError extends Error {
  constructor(public code: string, message: string, public retryable = true) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  network: 'You appear to be offline or the server could not be reached. Your work is kept; please retry.',
  unauthenticated: 'Your session has expired. Please sign in again.',
  forbidden: 'This account is not authorised to use Teacher Studio.',
  not_configured: 'The AI provider has no API key yet. Add GEMINI_API_KEY to your Supabase secrets (see the setup guide).',
  invalid_credentials: 'The AI provider rejected the API key. Check the key in your Supabase secrets.',
  quota_exceeded: 'The AI provider quota has been exceeded. Please wait a little and try again.',
  rate_limited: 'You have reached your hourly AI request limit. You can raise it in AI Engine Settings.',
  unavailable: 'The AI provider is temporarily unavailable. Please try again shortly.',
  timeout: 'The AI took too long to respond. Try again, or ask for a shorter lesson.',
  invalid_response: 'The AI returned content that did not match the lesson structure. Nothing was saved; please retry.',
  blocked: 'The AI provider declined this request. Try rephrasing it.',
  save_failed: 'The document could not be saved. Your changes are kept on this device; please retry.',
  database: 'The database could not be reached. Your changes are kept on this device; please retry.',
  pdf_failed: 'The PDF could not be created. Please retry; if it persists, check the troubleshooting guide.',
  file_failed: 'This file could not be processed.'
};

export function friendly(code: string, fallback?: string): string {
  return MESSAGES[code] ?? fallback ?? 'Something went wrong. Please try again.';
}

export function toAppError(e: unknown, code = 'unknown'): AppError {
  if (e instanceof AppError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return new AppError('network', friendly('network'));
  return new AppError(code, friendly(code, msg));
}
