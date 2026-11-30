// POST /functions/v1/ai-engine   { action: 'status' | 'models' | 'test' }
// Provider status, model list and connection test. Keys are never returned, only a masked hint.
import { authenticate, handle, HttpError, json, loadSettings, logGeneration, readJson } from '../_shared/http.ts';
import { getProvider, providerStatus, AIError } from '../_shared/providers/index.ts';

Deno.serve(handle(async (req) => {
  const ctx = await authenticate(req);
  const { action, provider: providerId } = await readJson<{ action: string; provider?: string }>(req, 10_000);
  const settings = await loadSettings(ctx);

  if (action === 'status') {
    return json(req, { providers: providerStatus(), current: { provider: settings.ai_provider, model: settings.ai_model } });
  }
  const provider = getProvider(providerId ?? settings.ai_provider);
  if (action === 'models') {
    return json(req, { models: await provider.listModels() });
  }
  if (action === 'test') {
    const started = Date.now();
    try {
      const res = await provider.generate({
        model: settings.ai_model, system: 'Reply with the single word OK.', temperature: 0, json: false,
        parts: [{ kind: 'text', text: 'Connection test.' }], maxOutputTokens: 256
      });
      await logGeneration(ctx, { kind: 'test', provider: provider.id, model: res.model, status: 'success', duration_ms: Date.now() - started, input_tokens: res.inputTokens, output_tokens: res.outputTokens });
      return json(req, { ok: true, model: res.model, latencyMs: Date.now() - started, reply: res.text.slice(0, 40) });
    } catch (e) {
      await logGeneration(ctx, { kind: 'test', provider: provider.id, model: settings.ai_model, status: 'error', error_code: e instanceof AIError ? e.code : 'unknown' });
      throw e;
    }
  }
  throw new HttpError(400, 'bad_action', 'Unknown action.');
}));
