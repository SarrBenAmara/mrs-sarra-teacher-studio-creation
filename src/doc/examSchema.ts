/**
 * Structured examination content. One exam produces two documents:
 * the student paper and the answer key (marking scheme).
 * IMPORTANT: supabase/functions/_shared/examSchema.ts is a generated Deno copy (scripts/sync-schema.mjs).
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);

/** An uploaded picture, stored inside the exam as a compressed data URL. */
export const ExamImageSchema = z.object({
  dataUrl: z.string().max(3_000_000).regex(/^data:image\/(png|jpeg);base64,/),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  /** Printed width as a % of the page's writing width. */
  size: z.number().min(15).max(100).default(70),
  align: z.enum(['left', 'center', 'right']).default('left'),
  /** Optional line under the picture, e.g. "Figure 1". */
  caption: text(300).default('')
});
export type ExamImage = z.infer<typeof ExamImageSchema>;

export const QUESTION_KINDS = ['mcq', 'trueFalse', 'shortAnswer', 'matching', 'gapFill', 'diagram', 'passage', 'writing'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const KIND_LABELS: Record<QuestionKind, string> = {
  mcq: 'Multiple choice',
  trueFalse: 'True or false',
  shortAnswer: 'Short answer / definitions / calculations',
  matching: 'Matching',
  gapFill: 'Fill in the blanks',
  diagram: 'Diagram labelling',
  passage: 'Reading passage (no marks)',
  writing: 'Extended writing'
};

const base = {
  id: text(60).min(1),
  /** Heading after "Question n —", e.g. "Multiple choice". */
  title: text(160).default(''),
  /** Instruction shown after the heading, e.g. "Circle ONE answer for each question." */
  instructions: text(1000).default(''),
  marks: z.number().min(0).max(1000).default(0),
  /** Optional picture shown under the instructions (any question type). */
  image: ExamImageSchema.nullable().default(null)
};

const SubItem = z.object({
  id: text(60).min(1),
  /** "a)", "1." … leave empty for automatic lettering. */
  label: text(10).default(''),
  prompt: text(3000).min(1),
  marks: z.number().min(0).max(500).nullable().default(null),
  /** Answer lines to print under the prompt. */
  lines: z.number().int().min(0).max(40).default(2),
  /** Leave a box for working (calculations). */
  working: z.boolean().default(false),
  answer: text(3000).default('')
});

export const QuestionSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base, kind: z.literal('mcq'),
    items: z.array(z.object({
      id: text(60).min(1), stem: text(2000).min(1),
      options: z.array(text(500).min(1)).min(2).max(8),
      answer: z.number().int().min(0).max(7)
    })).min(1).max(40)
  }),
  z.object({
    ...base, kind: z.literal('trueFalse'),
    justify: z.boolean().default(false),
    items: z.array(z.object({ id: text(60).min(1), statement: text(1000).min(1), answer: z.boolean(), explanation: text(1000).default('') })).min(1).max(40)
  }),
  z.object({ ...base, kind: z.literal('shortAnswer'), items: z.array(SubItem).min(1).max(30) }),
  z.object({
    ...base, kind: z.literal('matching'),
    left: z.array(text(500).min(1)).min(2).max(12),
    right: z.array(text(800).min(1)).min(2).max(12),
    /** For each left item, the index of the matching right item. */
    answers: z.array(z.number().int().min(0).max(11)),
    /** Letters A, B, C… on the right column and an answer line (off = students only draw lines). */
    showLetters: z.boolean().default(true)
  }),
  z.object({
    ...base, kind: z.literal('gapFill'),
    /** Text with gaps written as [[answer]]. */
    text: text(6000).min(1),
    wordBank: z.boolean().default(true),
    extraWords: z.array(text(80)).max(20).default([])
  }),
  z.object({
    ...base, kind: z.literal('diagram'),
    /** Label points as fractions (0–1) of the image width/height, one per answer. */
    points: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).max(20).default([]),
    answers: z.array(text(200)).max(20).default([]),
    /** Labels students choose from (optional word box). */
    showWordBox: z.boolean().default(false)
  }),
  z.object({ ...base, kind: z.literal('passage'), text: text(15000).min(1), source: text(300).default('') }),
  z.object({ ...base, kind: z.literal('writing'), prompt: text(3000).min(1), lines: z.number().int().min(1).max(60).default(12), guidance: text(4000).default('') })
]);
export type Question = z.infer<typeof QuestionSchema>;

export const ExamPartSchema = z.object({
  id: text(60).min(1),
  /** e.g. "BIOLOGY" or "READING". Leave empty for exams without parts. */
  title: text(160).default(''),
  questions: z.array(QuestionSchema).max(60)
});
export type ExamPart = z.infer<typeof ExamPartSchema>;

export const ExamMetaSchema = z.object({
  title: text(200).min(1),
  subject: text(120).default(''),
  yearGroup: text(120).default(''),
  examType: text(120).default('Mid-Term Examination'),
  teacher: text(160).default(''),
  date: text(60).default(''),
  durationMinutes: z.number().int().min(1).max(600).nullable().default(null),
  totalMarks: z.number().min(1).max(1000).default(100),
  materials: text(500).default('No additional materials are needed.'),
  instructions: z.array(text(500)).max(20).default([]),
  information: z.array(text(500)).max(20).default([]),
  /** How marks are written next to questions. */
  markStyle: z.enum(['brackets', 'parentheses']).default('brackets'),
  /** Show part totals in part headings, e.g. "(35 MARKS)". */
  showPartMarks: z.boolean().default(true),
  /** SEN version of an exam (shown as "(SEN)" in the library, never on the paper). */
  sen: z.boolean().default(false),
  /** Bigger text and more space (SEN papers). */
  largePrint: z.boolean().default(false)
});
export type ExamMeta = z.infer<typeof ExamMetaSchema>;

export const ExamDocumentSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  docType: z.literal('exam').default('exam'),
  meta: ExamMetaSchema,
  parts: z.array(ExamPartSchema).min(1).max(12),
  verificationNotes: z.array(text(600)).max(30).default([])
});
export type ExamDocument = z.infer<typeof ExamDocumentSchema>;

// ------------------------------------------------------------------ helpers

export const LETTERS = 'ABCDEFGHIJKL';

export function gapAnswers(textWithGaps: string): string[] {
  return [...textWithGaps.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].trim());
}

export function partMarks(p: ExamPart): number {
  return p.questions.reduce((s, q) => s + (q.marks || 0), 0);
}

export function examMarks(doc: ExamDocument): number {
  return doc.parts.reduce((s, p) => s + partMarks(p), 0);
}

export interface ExamReport { errors: string[]; warnings: string[] }

/** Marks and consistency checks shown in the editor and enforced on AI output. */
export function checkExam(doc: ExamDocument): ExamReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const total = examMarks(doc);
  if (Math.abs(total - doc.meta.totalMarks) > 1e-9) {
    warnings.push(`Questions add up to ${total} marks, but the paper is out of ${doc.meta.totalMarks}.`);
  }
  let n = 0;
  for (const p of doc.parts) {
    for (const q of p.questions) {
      if (q.kind === 'passage') continue;
      n++;
      const label = `Question ${n}`;
      if (q.kind === 'shortAnswer') {
        const withMarks = q.items.filter((i) => i.marks != null);
        if (withMarks.length === q.items.length) {
          const sum = withMarks.reduce((s, i) => s + (i.marks ?? 0), 0);
          if (Math.abs(sum - q.marks) > 1e-9) warnings.push(`${label}: sub-questions add up to ${sum}, but the question is worth ${q.marks}.`);
        }
      }
      if (q.kind === 'mcq') q.items.forEach((it, i) => { if (it.answer >= it.options.length) errors.push(`${label}.${i + 1}: the correct answer is not one of the options.`); });
      if (q.kind === 'matching') {
        if (q.answers.length !== q.left.length) warnings.push(`${label}: give a matching answer for every item.`);
        if (q.answers.some((a) => a >= q.right.length)) errors.push(`${label}: an answer points to an option that does not exist.`);
      }
      if (q.kind === 'gapFill' && gapAnswers(q.text).length === 0) warnings.push(`${label}: write gaps as [[answer]] in the text.`);
      if (q.kind === 'diagram') {
        if (!q.image) warnings.push(`${label}: upload the diagram picture.`);
        if (q.points.length !== q.answers.length) warnings.push(`${label}: each label point needs an answer.`);
      }
      if (q.marks <= 0) warnings.push(`${label}: no marks set.`);
    }
  }
  return { errors, warnings };
}

export function defaultInstructions(subject: string): string[] {
  const science = /science|physics|chemistry|biology|math/i.test(subject);
  return [
    'Answer all questions.',
    'Write your answer to each question in the space provided.',
    ...(science ? ['You should show all your working on the question paper.', 'Show your working in calculations and include units.'] : []),
    'Write clearly.',
    ...(science ? ['A calculator may be used.'] : [])
  ];
}

export function defaultInformation(total: number, markStyle: 'brackets' | 'parentheses' = 'brackets'): string[] {
  return [
    `The total mark for this paper is ${total}.`,
    `The number of marks for each question or part question is shown in ${markStyle === 'brackets' ? 'brackets [ ]' : 'parentheses ( )'}.`
  ];
}
