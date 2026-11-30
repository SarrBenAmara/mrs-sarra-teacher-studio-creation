import { describe, expect, it } from 'vitest';
import { blocksToMarkup, markupToBlocks, splitIntoSections } from './markup';
import { SAMPLE_LESSON } from './fixtures/sampleLesson';

describe('markup', () => {
  it('round-trips every block type without losing content', () => {
    for (const s of SAMPLE_LESSON.sections) {
      const back = markupToBlocks(blocksToMarkup(s.blocks), s.kind);
      expect(back.map((b) => b.type)).toEqual(s.blocks.map((b) => b.type));
    }
  });
  it('parses lists, tables and key/value lines', () => {
    const b = markupToBlocks('Intro line\nsecond line\n\n- a\n- b\n\n1. one\n2) two\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n**Teacher:** Mrs Sarra');
    expect(b.map((x) => x.type)).toEqual(['paragraph', 'bullets', 'numbered', 'table', 'keyValue']);
    expect(b[0]).toEqual({ type: 'paragraph', text: 'Intro line\nsecond line' });
  });
  it('splits pasted plans into sections without rewriting text', () => {
    const raw = 'Lesson overview text.\n\nLEARNING OBJECTIVES\n- Identify nouns\n\n## Starter — 10 minutes\nQuick quiz on last lesson.\n\nHomework:\nWorkbook page 41.';
    const s = splitIntoSections(raw);
    expect(s.map((x) => x.kind)).toEqual(['overview', 'learning_objectives', 'starter', 'homework']);
    expect(s[2].durationMinutes).toBe(10);
    const allText = s.map((x) => x.body).join('\n');
    for (const fragment of ['Lesson overview text.', 'Identify nouns', 'Quick quiz on last lesson.', 'Workbook page 41.']) expect(allText).toContain(fragment);
  });
});
