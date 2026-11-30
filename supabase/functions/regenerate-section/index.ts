// POST /functions/v1/regenerate-section
// Regenerates a single section of a lesson, applying saved memories and the teacher's note.
import { authenticate, enforceRateLimit, handle, HttpError, json, loadSettings, logGeneration, readJson } from '../_shared/http.ts';
import { retrieveMemories } from '../_shared/context.ts';
import { buildLessonSystem, formatMemories, neutralise } from '../_shared/prompts.ts';
import { getProvider, AIError } from '../_shared/providers/index.ts';
import { generateStructured } from '../_shared/structured.ts';
import { LessonDocumentSchema, SectionSchema } from '../_shared/lessonSchema.ts';

interface Body { documentId?: string | null; content: unknown; sectionId: string; instruction?: string }

Deno.serve(handle(async (req) => {
  const started = Date.now();
  const ctx = await authenticate(req);
  const body = await readJson<Body>(req, 2_000_000);
  const parsedDoc = LessonDocumentSchema.safeParse(body.content);
  if (!parsedDoc.success) throw new HttpError(400, 'bad_document', 'The document content is invalid.');
  const doc = parsedDoc.data;
  const section = doc.sections.find((s) => s.id === body.sectionId);
  if (!section) throw new HttpError(404, 'no_section', 'Section not found.');

  const settings = await loadSettings(ctx);
  await enforceRateLimit(ctx, settings.hourly_request_limit);
  const provider = getProvider(settings.ai_provider);
  const memories = await retrieveMemories(ctx, {
    docType: 'lesson_plan', subject: doc.meta.subject, yearGroup: doc.meta.yearGroup,
    documentId: body.documentId ?? null, query: `${section.title} ${body.instruction ?? ''}`
  });

  const outline = doc.sections.map((s) => `- ${s.id}: ${s.title}${s.durationMinutes ? ` (${s.durationMinutes} min)` : ''}`).join('\n');
  const system = buildLessonSystem(settings.language_variant) +
    `\n\nTASK OVERRIDE: Return ONLY one section object (not the whole document) with the same "id" ("${section.id}") and "kind". Keep "durationMinutes" unchanged (${section.durationMinutes ?? 'null'}) unless the teacher explicitly asks to change it.`;

  try {
    const result = await generateStructured({
      provider, model: settings.ai_model, system, temperature: settings.temperature, schema: SectionSchema,
      parts: [
        { kind: 'text', text: formatMemories(memories) },
        { kind: 'text', text: `Lesson: ${neutralise(doc.meta.title, 300)} | ${neutralise(doc.meta.subject, 120)} | ${neutralise(doc.meta.yearGroup, 120)} | ${doc.meta.durationMinutes ?? '?'} minutes\nOutline:\n${neutralise(outline, 6000)}` },
        { kind: 'text', text: `Current section:\n${neutralise(JSON.stringify(section), 20000)}` },
        { kind: 'text', text: `<current_request>\nRewrite this section. ${neutralise(body.instruction ?? 'Improve it while keeping its purpose.', 4000)}\n</current_request>` }
      ],
      extraCheck: (s) => (s.id !== section.id ? [`id must be "${section.id}"`] : [])
    });
    await logGeneration(ctx, {
      kind: 'regenerate_section', provider: provider.id, model: result.model, status: 'success',
      document_id: body.documentId ?? null, memory_ids: memories.map((m) => m.id), duration_ms: Date.now() - started,
      input_tokens: result.usage.input, output_tokens: result.usage.output
    });
    return json(req, { section: { ...result.value, id: section.id }, appliedMemories: memories.length });
  } catch (e) {
    await logGeneration(ctx, {
      kind: 'regenerate_section', provider: provider.id, model: settings.ai_model, status: 'error',
      error_code: e instanceof AIError ? e.code : 'unknown', duration_ms: Date.now() - started
    });
    throw e;
  }
}));
