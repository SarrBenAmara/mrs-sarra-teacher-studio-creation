/**
 * Structured lesson-plan content. The AI produces this; the document engine renders it.
 * IMPORTANT: supabase/functions/_shared/lessonSchema.ts is a Deno copy of this file.
 * Keep the two in sync (scripts/check-schema-sync.mjs verifies they match).
 */
import { z } from 'zod';

export const SECTION_KINDS = [
  'general_information', 'lesson_details', 'lesson_title', 'learning_objectives', 'success_criteria',
  'materials', 'references', 'overview', 'introduction', 'starter', 'development', 'timed_activity',
  'teacher_instructions', 'student_activities', 'engagement', 'guided_practice', 'independent_practice',
  'assimilation', 'differentiation', 'assessment', 'plenary', 'homework', 'teacher_notes', 'custom'
] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

const text = (max: number) => z.string().trim().max(max);

export const BlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: text(6000).min(1) }),
  z.object({ type: z.literal('bullets'), style: z.enum(['dot', 'target']).default('dot'), items: z.array(text(1500).min(1)).min(1).max(40) }),
  z.object({ type: z.literal('numbered'), items: z.array(text(1500).min(1)).min(1).max(40) }),
  z.object({
    type: z.literal('table'),
    columns: z.array(text(200)).min(1).max(6),
    rows: z.array(z.array(text(1500))).min(1).max(60)
  }),
  z.object({ type: z.literal('keyValue'), pairs: z.array(z.object({ key: text(120).min(1), value: text(1500) })).min(1).max(30) })
]);
export type Block = z.infer<typeof BlockSchema>;

export const SectionSchema = z.object({
  id: text(60).min(1),
  kind: z.enum(SECTION_KINDS).catch('custom'),
  title: text(160).min(1),
  /** Only set on timed teaching phases. Timed phases must not overlap. */
  durationMinutes: z.number().int().min(1).max(600).nullable().default(null),
  blocks: z.array(BlockSchema).min(1).max(40)
});
export type Section = z.infer<typeof SectionSchema>;

export const MetaSchema = z.object({
  title: text(300).min(1),
  subject: text(120).default(''),
  yearGroup: text(120).default(''),
  date: text(60).default(''),
  teacher: text(160).default(''),
  school: text(200).default(''),
  curriculum: text(200).default(''),
  unit: text(300).default(''),
  topic: text(300).default(''),
  durationMinutes: z.number().int().min(1).max(1200).nullable().default(null),
  sessions: z.number().int().min(1).max(20).nullable().default(null),
  lessonType: text(200).default('')
});
export type LessonMeta = z.infer<typeof MetaSchema>;

export const LessonDocumentSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  docType: z.literal('lesson_plan').default('lesson_plan'),
  meta: MetaSchema,
  sections: z.array(SectionSchema).min(1).max(60),
  /** Things the AI could not verify against supplied material (page numbers, curriculum codes…). */
  verificationNotes: z.array(text(600)).max(30).default([])
});
export type LessonDocument = z.infer<typeof LessonDocumentSchema>;

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Semantic checks beyond the schema: duration totals, duplicate ids, empty sections. */
export function checkLesson(doc: LessonDocument): ValidationReport {
  const warnings: string[] = [];
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const s of doc.sections) {
    if (ids.has(s.id)) errors.push(`Duplicate section id "${s.id}".`);
    ids.add(s.id);
  }
  const timed = doc.sections.filter((s) => s.durationMinutes != null);
  const total = timed.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);
  if (doc.meta.durationMinutes && timed.length > 0 && total !== doc.meta.durationMinutes) {
    warnings.push(
      `Timed activities add up to ${total} minutes, but the lesson is ${doc.meta.durationMinutes} minutes.`
    );
  }
  if (doc.meta.durationMinutes && timed.length === 0) {
    warnings.push('No section has a duration, so the lesson timing cannot be checked.');
  }
  if (!doc.sections.some((s) => s.kind === 'learning_objectives')) {
    warnings.push('The lesson has no learning objectives section.');
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function timedTotal(doc: LessonDocument): number {
  return doc.sections.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);
}
