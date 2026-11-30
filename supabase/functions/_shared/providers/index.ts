import { gemini } from './gemini.ts';
import { AIError, type AIProvider, type ProviderId } from './types.ts';

/**
 * Provider registry. Only Gemini is implemented in Phase 1.
 * To add a provider: create `<name>.ts` implementing AIProvider and register it here.
 * Memory, templates and documents are stored independently of the provider,
 * so switching never alters them.
 */
const registry: Partial<Record<ProviderId, AIProvider>> = { gemini };

export const KNOWN_PROVIDERS: { id: ProviderId; label: string; implemented: boolean }[] = [
  { id: 'gemini', label: 'Google Gemini', implemented: true },
  { id: 'claude', label: 'Anthropic Claude', implemented: false },
  { id: 'openai', label: 'OpenAI', implemented: false },
  { id: 'groq', label: 'Groq', implemented: false },
  { id: 'openrouter', label: 'OpenRouter', implemented: false },
  { id: 'ollama', label: 'Ollama (local)', implemented: false }
];

export function getProvider(id: string): AIProvider {
  const p = registry[id as ProviderId];
  if (!p) throw new AIError('unsupported_provider', `The provider "${id}" is not available yet.`, 400);
  return p;
}

export function providerStatus() {
  return KNOWN_PROVIDERS.map((p) => {
    const impl = registry[p.id];
    return { ...p, configured: impl ? impl.isConfigured() : false, keyHint: impl?.keyHint() ?? null };
  });
}

export * from './types.ts';
