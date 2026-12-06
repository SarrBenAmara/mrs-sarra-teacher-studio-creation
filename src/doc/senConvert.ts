/**
 * Turns a regular exam into an SEN version (a new exam; the original is never changed).
 *
 * SEN papers only use question types students can answer by choosing, circling, matching,
 * filling gaps from a word box or labelling — no open writing. Each question keeps its marks,
 * so the paper total stays the same.
 *
 * This file does the conversion that needs no AI. Questions it cannot convert safely
 * (essays, explanations with long answers) are returned in `needsAI` so the AI can rewrite them;
 * if the AI is off or fails they stay as they are and the teacher is told which ones to change.
 */
import { gapAnswers, type ExamDocument, type Question, type QuestionKind } from './examSchema';

/** Question types an SEN paper may contain. */
export const SEN_KINDS = ['mcq', 'trueFalse', 'matching', 'gapFill', 'diagram'] as const;
export type SenKind = (typeof SEN_KINDS)[number];

export const SEN_KIND_LABELS: Record<SenKind, string> = {
  mcq: 'Circle the correct answer (multiple choice)',
  trueFalse: 'Circle True or False',
  matching: 'Matching',
  gapFill: 'Fill in the blanks (with a word box)',
  diagram: 'Labelling (with a word box)'
};

export interface SenOptions {
  /** Question types allowed on the SEN paper. */
  kinds: SenKind[];
  /** Keep 3 choices per multiple-choice question (the correct one + 2). */
  threeChoices: boolean;
  /** Bigger text and more space on every page. */
  largePrint: boolean;
}

export const DEFAULT_SEN_OPTIONS: SenOptions = { kinds: [...SEN_KINDS], threeChoices: true, largePrint: true };

export interface SenResult {
  doc: ExamDocument;
  /** Questions (by id) that still need rewriting into an allowed type. */
  needsAI: string[];
  /** One line per change, shown to the teacher. */
  changes: string[];
}

const SHORT = 60; // characters: an answer short enough to be a choice, a word-box word or a match

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const shortAnswer = (s: string) => {
  const a = clean(s);
  return a.length > 0 && a.length <= SHORT && !/\n|;|\.\s+\S/.test(a) ? a : null;
};

/** Stable shuffle so the same exam always gives the same SEN paper. */
function shuffled<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A matching order where (if possible) no item sits opposite its own answer. */
function matchingOrder(n: number, seed: string): number[] {
  let order = shuffled([...Array(n).keys()], seed);
  for (let t = 0; t < 8 && n > 1 && order.some((v, i) => v === i); t++) order = shuffled(order, seed + t);
  return order;
}

const allowed = (o: SenOptions, k: QuestionKind) => (o.kinds as string[]).includes(k);

function adaptQuestion(q: Question, o: SenOptions, changes: string[], label: string): Question | null {
  switch (q.kind) {
    case 'mcq': {
      if (!allowed(o, 'mcq')) return null;
      const items = q.items.map((it) => {
        if (!o.threeChoices || it.options.length <= 3) return it;
        const wrong = it.options.map((t, i) => ({ t, i })).filter((x) => x.i !== it.answer).slice(0, 2);
        const opts = shuffled([{ t: it.options[it.answer], i: it.answer }, ...wrong], it.id);
        return { ...it, options: opts.map((x) => x.t), answer: opts.findIndex((x) => x.i === it.answer) };
      });
      if (o.threeChoices && q.items.some((it) => it.options.length > 3)) changes.push(`${label}: 3 choices per question instead of ${Math.max(...q.items.map((i) => i.options.length))}.`);
      return { ...q, items, instructions: 'Circle the correct answer.' };
    }
    case 'trueFalse':
      if (!allowed(o, 'trueFalse')) return null;
      if (q.justify) changes.push(`${label}: no written correction needed — students only circle True or False.`);
      return { ...q, justify: false, instructions: 'Circle True or False.' };
    case 'matching':
      if (!allowed(o, 'matching')) return null;
      return { ...q, instructions: 'Draw a line to match each item to the correct answer, or write the letter in the box.' };
    case 'gapFill':
      if (!allowed(o, 'gapFill')) return null;
      if (!q.wordBank) changes.push(`${label}: word box added.`);
      return { ...q, wordBank: true, extraWords: q.extraWords.slice(0, 1), instructions: 'Use the words in the box to fill in the blanks.' };
    case 'diagram':
      if (!allowed(o, 'diagram')) return null;
      if (!q.showWordBox) changes.push(`${label}: word box added.`);
      return { ...q, showWordBox: true, instructions: 'Use the words in the box to label the diagram.' };
    case 'passage':
      return q; // reading texts stay (no marks)
    case 'shortAnswer': {
      const answers = q.items.map((it) => shortAnswer(it.answer));
      const allShort = !q.items.some((it) => it.working) && answers.every((a): a is string => !!a) && new Set(answers.map((a) => a!.toLowerCase())).size === answers.length;
      // several short answers → matching (definitions, key words…)
      if (allShort && q.items.length >= 3 && q.items.length <= 10 && allowed(o, 'matching')) {
        const order = matchingOrder(q.items.length, q.id);
        changes.push(`${label}: short answers turned into a matching question.`);
        return {
          id: q.id, kind: 'matching', title: 'Matching', marks: q.marks, image: q.image,
          instructions: 'Draw a line to match each question to the correct answer.',
          left: q.items.map((it) => clean(it.prompt)),
          right: order.map((i) => answers[i]!),
          answers: q.items.map((_, i) => order.indexOf(i)), showLetters: true
        };
      }
      // three or more short answers → circle the answer, using the other answers as choices
      if (allShort && q.items.length >= 3 && allowed(o, 'mcq')) {
        changes.push(`${label}: short answers turned into "circle the correct answer".`);
        return {
          id: q.id, kind: 'mcq', title: 'Circle the correct answer', marks: q.marks, image: q.image,
          instructions: 'Circle the correct answer.',
          items: q.items.map((it, i) => {
            const others = answers.filter((_, j) => j !== i).slice(0, o.threeChoices ? 2 : 3) as string[];
            const opts = shuffled([answers[i]!, ...others], it.id);
            return { id: it.id, stem: clean(it.prompt), options: opts, answer: opts.indexOf(answers[i]!) };
          })
        };
      }
      return null;
    }
    case 'writing':
      return null;
  }
}

export function toSenExam(src: ExamDocument, o: SenOptions = DEFAULT_SEN_OPTIONS): SenResult {
  const doc: ExamDocument = structuredClone(src);
  const needsAI: string[] = [];
  const changes: string[] = [];
  let n = 0;
  doc.parts = doc.parts.map((p) => ({
    ...p,
    questions: p.questions.map((q) => {
      if (q.kind !== 'passage') n++;
      const label = `Question ${n}`;
      const out = adaptQuestion(q, o, changes, label);
      if (!out) { needsAI.push(q.id); return q; }
      return out;
    })
  }));
  doc.meta = {
    ...doc.meta,
    sen: true,
    largePrint: o.largePrint,
    instructions: [
      'Answer all questions.',
      'Read each question carefully.',
      ...(allowed(o, 'mcq') || allowed(o, 'trueFalse') ? ['Circle the correct answer when you see choices.'] : []),
      ...(allowed(o, 'gapFill') || allowed(o, 'diagram') ? ['Use the words in the box when there is a word box.'] : []),
      'Write clearly.'
    ]
  };
  doc.verificationNotes = [];
  return { doc, needsAI, changes };
}

/** Questions that are still not an allowed SEN type (after the AI step, or if it was skipped). */
export function senLeftovers(doc: ExamDocument, o: SenOptions): { id: string; label: string; kind: QuestionKind }[] {
  const out: { id: string; label: string; kind: QuestionKind }[] = [];
  let n = 0;
  for (const p of doc.parts) for (const q of p.questions) {
    if (q.kind === 'passage') continue;
    n++;
    if (!allowed(o, q.kind)) out.push({ id: q.id, label: `Question ${n}`, kind: q.kind });
  }
  return out;
}

/** Answers used by a question, for checking the AI kept the same content (used in tests). */
export function questionAnswers(q: Question): string[] {
  switch (q.kind) {
    case 'mcq': return q.items.map((i) => i.options[i.answer]);
    case 'trueFalse': return q.items.map((i) => String(i.answer));
    case 'matching': return q.left.map((_, i) => q.right[q.answers[i]] ?? '');
    case 'gapFill': return gapAnswers(q.text);
    case 'diagram': return q.answers;
    case 'shortAnswer': return q.items.map((i) => i.answer);
    default: return [];
  }
}

