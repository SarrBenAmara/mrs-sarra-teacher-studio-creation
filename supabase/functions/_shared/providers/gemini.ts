import { AIError, type AIModelInfo, type AIProvider, type AIRequest, type AIResponse } from './types.ts';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

function key(): string | undefined {
  return Deno.env.get('GEMINI_API_KEY') || undefined;
}

/** A lighter model to try when the chosen one is overloaded (null if none). */
export function fallbackModel(model: string): string | null {
  if (/lite/i.test(model)) return null;
  if (/flash/i.test(model)) return model.replace(/flash/i, 'flash-lite');
  if (/pro/i.test(model)) return model.replace(/pro/i, 'flash');
  return null;
}

function mapError(status: number, body: string): AIError {
  let message = body;
  try {
    const parsed = JSON.parse(body);
    message = parsed?.error?.message ?? body;
  } catch { /* keep raw */ }
  const short = String(message).slice(0, 300);
  if (status === 400 && /API key/i.test(short)) return new AIError('invalid_credentials', 'The Gemini API key was rejected.', 401);
  if (status === 401 || status === 403) return new AIError('invalid_credentials', 'The Gemini API key was rejected or lacks permission.', 401);
  if (status === 429) return new AIError('quota_exceeded', 'Gemini quota exceeded. Wait a little or check your Google AI Studio limits.', 429);
  if (status === 404) return new AIError('bad_request', `Gemini model not found: ${short}`, 400);
  if (status >= 500) return new AIError('unavailable', `Gemini is temporarily unavailable or overloaded (${status}${short ? `: ${short.slice(0, 160)}` : ''}). Please retry in a minute, or choose another model in AI Engine Settings.`, 503);
  return new AIError('bad_request', `Gemini rejected the request: ${short}`, 400);
}

export const gemini: AIProvider = {
  id: 'gemini',
  isConfigured: () => !!key(),
  keyHint: () => {
    const k = key();
    return k ? `…${k.slice(-4)}` : null;
  },

  async generate(req: AIRequest): Promise<AIResponse> {
    const apiKey = key();
    if (!apiKey) throw new AIError('not_configured', 'GEMINI_API_KEY is not set in Supabase secrets.', 500);

    const parts = req.parts.map((p) =>
      p.kind === 'image'
        ? { inline_data: { mime_type: p.mimeType, data: p.data } }
        : { text: p.text ?? '' }
    );

    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: req.temperature,
        maxOutputTokens: req.maxOutputTokens ?? 16384,
        ...(req.json ? { responseMimeType: 'application/json' } : {})
      }
    });
    const attempt = async (timeoutMs: number, model = req.model): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST', signal: controller.signal,
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: payload
        });
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw new AIError('timeout', 'Gemini took too long to answer (over 2 minutes). Try a shorter request, a lower level of detail, or a faster "flash-lite" model in AI Engine Settings.', 504);
        throw new AIError('unavailable', 'Could not reach Gemini.', 503);
      } finally {
        clearTimeout(timer);
      }
    };

    // Gemini sometimes answers 500/503 ("overloaded") within seconds: wait briefly and try once more.
    // Slow answers are given up to ~135 s (Supabase stops a function at 150 s), and are never retried.
    const t0 = Date.now();
    let res: Response;
    try {
      res = await attempt(135_000);
    } catch (e) {
      if (!(e instanceof AIError) || e.code !== 'unavailable' || Date.now() - t0 > 20_000) throw e;
      await new Promise((r) => setTimeout(r, 2500));
      res = await attempt(120_000);
    }
    if (res.status >= 500 && Date.now() - t0 < 20_000) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 2500));
      res = await attempt(120_000);
    }

    // Still overloaded: switch once to a lighter model of the same family (e.g. flash → flash-lite),
    // if there is enough time left before Supabase's 150 s limit.
    const fallback = fallbackModel(req.model);
    if (res.status >= 500 && fallback && Date.now() - t0 < 60_000) {
      await res.body?.cancel();
      res = await attempt(140_000 - (Date.now() - t0), fallback);
      if (res.status === 404) throw new AIError('unavailable', `Gemini (${req.model}) is overloaded right now. Please retry in a minute, or choose another model in AI Engine Settings.`, 503);
    }

    const body = await res.text();
    if (!res.ok) throw mapError(res.status, body);

    let data: any;
    try {
      data = JSON.parse(body);
    } catch {
      throw new AIError('invalid_response', 'Gemini returned a non-JSON envelope.');
    }
    if (data?.promptFeedback?.blockReason) {
      throw new AIError('blocked', `Gemini blocked the request (${data.promptFeedback.blockReason}).`, 422);
    }
    const cand = data?.candidates?.[0];
    const text: string = (cand?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
    if (!text) {
      const reason = cand?.finishReason ?? 'unknown';
      throw new AIError('invalid_response', `Gemini returned no content (finish reason: ${reason}).`);
    }
    if (cand?.finishReason === 'MAX_TOKENS') {
      throw new AIError('invalid_response', 'Gemini stopped before finishing (output too long). Try a shorter request or less detail.');
    }
    return {
      text,
      inputTokens: data?.usageMetadata?.promptTokenCount ?? null,
      outputTokens: data?.usageMetadata?.candidatesTokenCount ?? null,
      model: data?.modelVersion ?? req.model
    };
  },

  async listModels(): Promise<AIModelInfo[]> {
    const apiKey = key();
    if (!apiKey) throw new AIError('not_configured', 'GEMINI_API_KEY is not set in Supabase secrets.', 500);
    const res = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } });
    const body = await res.text();
    if (!res.ok) throw mapError(res.status, body);
    const data = JSON.parse(body);
    return (data.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .filter((m: any) => /gemini/i.test(m.name))
      .map((m: any) => ({ id: String(m.name).replace(/^models\//, ''), label: m.displayName ?? m.name }));
  }
};
