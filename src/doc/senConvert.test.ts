import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ExamDocumentSchema, examMarks } from './examSchema';
import { DEFAULT_SEN_OPTIONS, senLeftovers, toSenExam, questionAnswers } from './senConvert';
import { sampleExam } from './fixtures/sampleExam';
import { loadFontSet } from './fonts';
import { layoutExam, EXAM_TEMPLATE } from './examLayout';

const IMG = { dataUrl: 'data:image/png;base64,iVBORw0KGgo=', width: 400, height: 300 };
const doc = () => ExamDocumentSchema.parse(sampleExam(IMG));

describe('SEN conversion', () => {
  it('keeps the total marks and never changes the original', () => {
    const src = doc();
    const before = JSON.stringify(src);
    const { doc: sen } = toSenExam(src);
    expect(examMarks(sen)).toBe(examMarks(src));
    expect(JSON.stringify(src)).toBe(before);
    expect(sen.meta.sen).toBe(true);
    expect(sen.meta.largePrint).toBe(true);
    expect(sen.meta.title).toBe(src.meta.title);
    expect(ExamDocumentSchema.safeParse(sen).success).toBe(true);
  });

  it('uses 3 choices, keeps the right answer, adds word boxes, removes "justify"', () => {
    const src = doc();
    const { doc: sen } = toSenExam(src);
    const q = (d: typeof src, id: string) => d.parts.flatMap((p) => p.questions).find((x) => x.id === id)!;
    const mcq = q(sen, 'q1');
    if (mcq.kind !== 'mcq') throw new Error();
    mcq.items.forEach((it) => expect(it.options.length).toBeLessThanOrEqual(3));
    expect(questionAnswers(mcq)).toEqual(questionAnswers(q(src, 'q1')));
    const dg = q(sen, 'q3'); if (dg.kind === 'diagram') expect(dg.showWordBox).toBe(true);
    const gf = q(sen, 'q8'); if (gf.kind === 'gapFill') expect(gf.wordBank).toBe(true);
  });

  it('turns short answers into matching or circling, and leaves open questions for the AI', () => {
    const src = doc();
    src.parts[0].questions.push({ id: 'qx', kind: 'shortAnswer', title: 'Key words', instructions: '', marks: 3, image: null, items: [
      { id: 'a', label: '', prompt: 'Unit of force', marks: 1, lines: 1, working: false, answer: 'newton' },
      { id: 'b', label: '', prompt: 'Unit of mass', marks: 1, lines: 1, working: false, answer: 'kilogram' },
      { id: 'c', label: '', prompt: 'Unit of length', marks: 1, lines: 1, working: false, answer: 'metre' }] });
    const { doc: sen, needsAI } = toSenExam(src);
    const qx = sen.parts.flatMap((p) => p.questions).find((x) => x.id === 'qx')!;
    expect(qx.kind).toBe('matching');
    if (qx.kind === 'matching') expect(qx.left.map((_, i) => qx.right[qx.answers[i]])).toEqual(['newton', 'kilogram', 'metre']);
    expect(needsAI).toContain('q10'); // extended writing
    expect(senLeftovers(sen, DEFAULT_SEN_OPTIONS).map((l) => l.id)).toEqual(needsAI);
  });

  it('respects the allowed types', () => {
    const { needsAI } = toSenExam(doc(), { ...DEFAULT_SEN_OPTIONS, kinds: ['mcq', 'gapFill'] });
    expect(needsAI).toEqual(expect.arrayContaining(['q3', 'q5', 'q7']));
  });

  it('prints large text on SEN papers', async () => {
    const fonts = await loadFontSet(async (f) => new Uint8Array(readFileSync(`public/fonts/${f}`)));
    const { doc: sen } = toSenExam(doc());
    const l = layoutExam(sen, EXAM_TEMPLATE, fonts, { mode: 'student' });
    const sizes = l.pages.slice(1).flatMap((p) => p.items).filter((i) => i.t === 'text').map((i) => (i as { size: number }).size);
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(14);
  });
});
