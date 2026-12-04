import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadFontSet, type FontSet } from './fonts';
import type { DrawItem, LayoutResult } from './layout';
import { EXAM_TEMPLATE, layoutExam } from './examLayout';
import { ExamDocumentSchema, checkExam, examMarks, gapAnswers, type ExamDocument } from './examSchema';
import { newQuestion } from './examFactory';
import { sampleExam } from './fixtures/sampleExam';

let fonts: FontSet;
const IMG = { dataUrl: 'data:image/png;base64,iVBORw0KGgo=', width: 420, height: 560 };
beforeAll(async () => {
  fonts = await loadFontSet(async (f) => new Uint8Array(readFileSync(`public/fonts/${f}`)));
});

function check(l: LayoutResult) {
  for (const p of l.pages) {
    const texts = p.items.filter((i): i is Extract<DrawItem, { t: 'text' }> => i.t === 'text');
    const boxes = texts.map((t) => ({ t, x0: t.x, x1: t.x + fonts.width(t.font, t.text, t.size), y0: t.y - fonts.ascent(t.font, t.size), y1: t.y + fonts.descent(t.font, t.size) }));
    for (const b of boxes) {
      expect(b.x0).toBeGreaterThanOrEqual(31.5);
      expect(b.x1).toBeLessThanOrEqual(p.width - 31.5);
      expect(b.y0).toBeGreaterThanOrEqual(30);
      expect(b.y1).toBeLessThanOrEqual(p.height - 10);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1.5) {
        throw new Error(`Overlap p${p.index + 1}: "${a.t.text}" / "${b.t.text}"`);
      }
    }
    for (const it of p.items) {
      if (it.t === 'image' || (it.t === 'rect' && it.w < p.width)) {
        expect(it.y + it.h).toBeLessThanOrEqual(p.height - 30);
      }
    }
  }
}

describe('exam schema', () => {
  it('parses the sample and its marks add up', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(IMG));
    expect(examMarks(doc)).toBe(100);
    expect(checkExam(doc)).toEqual({ errors: [], warnings: [] });
  });
  it('flags wrong totals, sub-mark mismatches and missing diagrams', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(null));
    doc.meta.totalMarks = 80;
    const sa = doc.parts[0].questions[1];
    if (sa.kind === 'shortAnswer') sa.marks = 5;
    const r = checkExam(doc);
    expect(r.warnings.join(' ')).toMatch(/out of 80/);
    expect(r.warnings.join(' ')).toMatch(/sub-questions add up to 3/);
    expect(r.warnings.join(' ')).toMatch(/upload the diagram/);
  });
  it('reads gap answers and builds valid new questions of every type', () => {
    expect(gapAnswers('A [[nucleus]] and [[ protons ]].')).toEqual(['nucleus', 'protons']);
    for (const k of ['mcq', 'trueFalse', 'shortAnswer', 'matching', 'gapFill', 'diagram', 'passage', 'writing'] as const) {
      const doc: ExamDocument = ExamDocumentSchema.parse({ meta: { title: 'T' }, parts: [{ id: 'p', questions: [newQuestion(k)] }] });
      expect(doc.parts[0].questions[0].kind).toBe(k);
    }
  });
});

describe('exam layout', () => {
  it('lays out the student paper with a cover page and no overlap or clipping', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(IMG));
    const l = layoutExam(doc, EXAM_TEMPLATE, fonts, { mode: 'student' });
    expect(l.pages.length).toBeGreaterThanOrEqual(3);
    const cover = l.pages[0].items.filter((i) => i.t === 'text').map((i) => (i as { text: string }).text);
    expect(cover).toContain('Name:');
    // like the Canva original, the Score box is empty unless "/ total" is switched on
    expect(cover).not.toContain('/ 100');
    const withTotal = layoutExam(doc, { ...EXAM_TEMPLATE, showScoreTotal: true }, fonts, { mode: 'student' });
    expect(withTotal.pages[0].items.map((i) => (i as { text?: string }).text)).toContain('/ 100');
    // exam papers are set in Carlito (Calibri metrics)
    expect(l.pages[0].items.some((i) => i.t === 'text' && i.font === 'examBold')).toBe(true);
    expect(cover.join(' ')).toMatch(/total mark for this paper is 100/);
    // the cover page holds no questions
    expect(cover.join(' ')).not.toMatch(/Question 1/);
    check(l);
  });
  it('never puts answers on the student paper, and the key has them', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(IMG));
    const all = (mode: 'student' | 'answers') => layoutExam(doc, EXAM_TEMPLATE, fonts, { mode }).pages.flatMap((p) => p.items.filter((i) => i.t === 'text').map((i) => (i as { text: string }).text)).join(' ');
    const student = all('student');
    const key = all('answers');
    expect(student).not.toMatch(/Stomata/);
    expect(key).toMatch(/Stomata/);
    expect(key).toMatch(/ANSWER KEY/);
    expect(key).toMatch(/1\. B/);
  });
  it('paginates a very long exam cleanly', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(IMG));
    for (let i = 0; i < 4; i++) doc.parts.push(JSON.parse(JSON.stringify({ ...doc.parts[0], id: `x${i}` })));
    const l = layoutExam(doc, EXAM_TEMPLATE, fonts, { mode: 'student' });
    expect(l.pages.length).toBeGreaterThan(8);
    check(l);
    check(layoutExam(doc, EXAM_TEMPLATE, fonts, { mode: 'answers' }));
  });
  it('prints science symbols', () => {
    const doc = ExamDocumentSchema.parse(sampleExam(IMG));
    const key = layoutExam(doc, EXAM_TEMPLATE, fonts, { mode: 'answers' });
    const text = key.pages.flatMap((p) => p.items).filter((i) => i.t === 'text').map((s) => (s as { text: string }).text).join(' ');
    expect(text).toContain('ρ');
    expect(fonts.split('examBody', 'ρ → x').map((r) => r.text).join('')).toBe('ρ → x');
  });
  it('does not add an empty question page when there are no questions yet', () => {
    const doc = { ...ExamDocumentSchema.parse(sampleExam(IMG)), parts: [] };
    expect(layoutExam(doc, EXAM_TEMPLATE, fonts, { mode: 'student' }).pages.length).toBe(1);
  });
});
