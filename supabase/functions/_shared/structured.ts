import type { z } from 'npm:zod@3.23.8';
import { AIError, type AIInputPart, type AIProvider, type AIResponse } from './providers/types.ts';
import { REPAIR_PROMPT } from './prompts.ts';

export function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('not json');
  }
}

/**
 * Calls the provider, validates the JSON against a zod schema, and performs at most one
 * repair round-trip. Never fabricates a result: if validation still fails, it throws.
 */
export async function generateStructured<T>(opts: {
  provider: AIProvider; model: string; system: string; parts: AIInputPart[]; temperature: number;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>; extraCheck?: (v: T) => string[];
}): Promise<{ value: T; usage: { input: number; output: number }; model: string; repaired: boolean }> {
  let usage = { input: 0, output: 0 };
  let parts = opts.parts;
  let lastErrors = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res: AIResponse = await opts.provider.generate({
      model: opts.model, system: opts.system, parts, temperature: opts.temperature, json: true
    });
    usage = { input: usage.input + (res.inputTokens ?? 0), output: usage.output + (res.outputTokens ?? 0) };
    let raw: unknown;
    try {
      raw = extractJson(res.text);
    } catch {
      lastErrors = '- Output was not valid JSON.';
      parts = [...opts.parts, { kind: 'text', text: `Previous output:\n${res.text.slice(0, 20000)}` }, { kind: 'text', text: REPAIR_PROMPT(lastErrors) }];
      continue;
    }
    const parsed = opts.schema.safeParse(raw);
    if (parsed.success) {
      const extra = opts.extraCheck?.(parsed.data) ?? [];
      if (extra.length === 0 || attempt === 1) {
        return { value: parsed.data, usage, model: res.model, repaired: attempt > 0 };
      }
      lastErrors = extra.map((e) => `- ${e}`).join('\n');
    } else {
      lastErrors = parsed.error.issues.slice(0, 20).map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    }
    parts = [...opts.parts, { kind: 'text', text: `Previous output:\n${JSON.stringify(raw).slice(0, 30000)}` }, { kind: 'text', text: REPAIR_PROMPT(lastErrors) }];
  }
  throw new AIError('invalid_response', `The AI response did not match the required structure:\n${lastErrors}`, 502);
}
