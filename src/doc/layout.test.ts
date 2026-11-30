import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadFontSet, type FontSet } from './fonts';
import { layoutLesson, wrapRuns, type DrawItem, type LayoutResult } from './layout';
import { CLASSIC_TEMPLATE } from './template';
import { checkLesson, LessonDocumentSchema } from './lessonSchema';
import { SAMPLE_LESSON, SHORT_LESSON, longLesson } from './fixtures/sampleLesson';

let fonts: FontSet;
beforeAll(async () => {
  fonts = await loadFontSet(async (f) => new Uint8Array(readFileSync(`public/fonts/${f}`)));
});

const T = CLASSIC_TEMPLATE;

function textBox(it: Extract<DrawItem, { t: 'text' }>) {
  const w = fonts.width(it.font, it.text, it.size);
  return { x0: it.x, x1: it.x + w, y0: it.y - fonts.ascent(it.font, it.size), y1: it.y + fonts.descent(it.font, it.size) };
}

function assertInvariants(layout: LayoutResult) {
  for (const p of layout.pages) {
    const inner = { x0: T.frame, x1: p.width - T.frame, y0: T.frame, y1: p.height - T.frame };
    const texts = p.items.filter((i): i is Extract<DrawItem, { t: 'text' }> => i.t === 'text');
    // 1. nothing outside the page margins
    for (const t of texts) {
      const b = textBox(t);
      expect(b.x0).toBeGreaterThanOrEqual(inner.x0 + T.margins.left - 0.01);
      expect(b.x1).toBeLessThanOrEqual(inner.x1 - T.margins.right + 0.01);
      expect(b.y0).toBeGreaterThanOrEqual(inner.y0);
      expect(b.y1).toBeLessThanOrEqual(inner.y1);
      // 2. never below the minimum font size
      expect(t.size).toBeGreaterThanOrEqual(7.5);
    }
    // 3. no overlapping text
    for (let i = 0; i < texts.length; i++) {
      const a = textBox(texts[i]);
      for (let j = i + 1; j < texts.length; j++) {
        const b = textBox(texts[j]);
        const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (overlapX > 0.5 && overlapY > 1.5) {
          throw new Error(`Overlap on page ${p.index + 1}: "${texts[i].text}" / "${texts[j].text}"`);
        }
      }
    }
    // 4. no blank pages: every page has body content beyond the header & footer
    const bars = p.items.filter((i) => i.t === 'rect' && i.fill === T.colors.primary && i.w > 400 && i.r === 6);
    expect(bars.length).toBeGreaterThan(0);
  }
}

describe('lesson schema', () => {
  it('accepts the fixture and validates timing', () => {
    expect(LessonDocumentSchema.safeParse(SAMPLE_LESSON).success).toBe(true);
    expect(checkLesson(SAMPLE_LESSON).warnings).toEqual([]);
    const bad = { ...SAMPLE_LESSON, meta: { ...SAMPLE_LESSON.meta, durationMinutes: 60 } };
    expect(checkLesson(bad).warnings[0]).toMatch(/90 minutes.*60 minutes/);
  });
  it('fills defaults for missing optional fields', () => {
    const parsed = LessonDocumentSchema.parse({
      meta: { title: 'Minimal' },
      sections: [{ id: 'a', kind: 'not-a-kind', title: 'A', blocks: [{ type: 'paragraph', text: 'x' }] }]
    });
    expect(parsed.meta.subject).toBe('');
    expect(parsed.sections[0].kind).toBe('custom');
    expect(parsed.verificationNotes).toEqual([]);
  });
  it('rejects invalid AI output', () => {
    expect(LessonDocumentSchema.safeParse({ meta: {}, sections: [] }).success).toBe(false);
    expect(LessonDocumentSchema.safeParse({ meta: { title: 'x' }, sections: [{ id: 'a', title: 'A', blocks: [{ type: 'video' }] }] }).success).toBe(false);
  });
});

describe('layout engine', () => {
  it('lays out the standard lesson cleanly', () => {
    const l = layoutLesson(SAMPLE_LESSON, T, fonts);
    expect(l.pages.length).toBeGreaterThanOrEqual(1);
    assertInvariants(l);
  });
  it('handles a short single-section document on one page', () => {
    const l = layoutLesson(SHORT_LESSON, T, fonts);
    expect(l.pages.length).toBe(1);
    assertInvariants(l);
  });
  it('paginates long documents without overlap, clipping or blank pages', () => {
    const l = layoutLesson(longLesson(), T, fonts);
    expect(l.pages.length).toBeGreaterThan(4);
    assertInvariants(l);
  });
  it('never leaves a section heading alone at the bottom of a page', () => {
    const l = layoutLesson(longLesson(), T, fonts);
    for (const p of l.pages) {
      const bars = p.items.filter((i): i is Extract<DrawItem, { t: 'rect' }> => i.t === 'rect' && i.fill === T.colors.primary && i.w > 400 && i.r === 6);
      const last = bars[bars.length - 1];
      const panelsBelow = p.items.filter((i) => i.t === 'rect' && i.fill === T.colors.panel && i.y >= last.y + last.h);
      expect(panelsBelow.length).toBeGreaterThan(0);
    }
  });
  it('repaginates when a section is edited', () => {
    const before = layoutLesson(SAMPLE_LESSON, T, fonts).pages.length;
    const edited = structuredClone(SAMPLE_LESSON);
    edited.sections[3].blocks = [{ type: 'paragraph', text: 'Much longer introduction. '.repeat(400) }];
    const after = layoutLesson(edited, T, fonts);
    expect(after.pages.length).toBeGreaterThan(before);
    assertInvariants(after);
  });
  it('wraps text within the width and keeps every word', () => {
    const text = 'The quick brown fox jumps over the lazy dog. '.repeat(20);
    const lines = wrapRuns(fonts, [{ text, font: 'body' }], 200, 10);
    for (const ln of lines) expect(ln.width).toBeLessThanOrEqual(200.01);
    expect(lines.map((l) => l.segs.map((s) => s.text).join('')).join(' ').replace(/\s+/g, ' ').trim()).toBe(text.trim());
  });
});
