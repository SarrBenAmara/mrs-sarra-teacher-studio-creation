/**
 * Lightweight, teacher-friendly text markup used by the section editor and by
 * "Format Existing Content". It maps losslessly to structured blocks:
 *
 *   Plain lines            → paragraph (line breaks kept)
 *   - item / • item        → bullet list
 *   1. item / 1) item      → numbered list
 *   **Key:** value lines   → key/value list
 *   | a | b |  rows        → table (first row = header)
 *   blank line             → new block
 */
import type { Block, SectionKind } from './lessonSchema';

const BULLET = /^\s*(?:[-•*▪●◦○]|o(?=\s))\s+(.*)$/;
const NUMBER = /^\s*\d{1,3}[.)]\s+(.*)$/;
const KEYVAL = /^\s*\*\*(.+?):\*\*\s*(.*)$/;
const TABLE = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

export function markupToBlocks(text: string, kind?: SectionKind): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'paragraph', text: para.join('\n').trim() });
    para = [];
  };
  const targetStyle = kind === 'learning_objectives' || kind === 'success_criteria' ? 'target' : 'dot';

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { flushPara(); i++; continue; }

    if (TABLE.test(line)) {
      flushPara();
      const rows: string[][] = [];
      while (i < lines.length && (TABLE.test(lines[i]) || TABLE_SEP.test(lines[i])) && lines[i].trim()) {
        if (!TABLE_SEP.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        i++;
      }
      const cols = Math.min(6, Math.max(...rows.map((r) => r.length)));
      const norm = rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? ''));
      if (norm.length >= 2) blocks.push({ type: 'table', columns: norm[0], rows: norm.slice(1) });
      else blocks.push({ type: 'paragraph', text: rows.map((r) => r.join(' | ')).join('\n') });
      continue;
    }
    if (BULLET.test(line)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const m = lines[i].match(BULLET);
        if (m) items.push(m[1].trim());
        else if (items.length && /^\s{2,}\S/.test(lines[i])) items[items.length - 1] += ' ' + lines[i].trim();
        else break;
        i++;
      }
      blocks.push({ type: 'bullets', style: targetStyle, items: items.filter(Boolean) });
      continue;
    }
    if (NUMBER.test(line)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const m = lines[i].match(NUMBER);
        if (m) items.push(m[1].trim());
        else if (items.length && /^\s{2,}\S/.test(lines[i])) items[items.length - 1] += ' ' + lines[i].trim();
        else break;
        i++;
      }
      blocks.push({ type: 'numbered', items: items.filter(Boolean) });
      continue;
    }
    if (KEYVAL.test(line) && para.length === 0) {
      const pairs: { key: string; value: string }[] = [];
      while (i < lines.length && KEYVAL.test(lines[i])) {
        const m = lines[i].match(KEYVAL)!;
        pairs.push({ key: m[1].trim(), value: m[2].trim() });
        i++;
      }
      blocks.push({ type: 'keyValue', pairs });
      continue;
    }
    para.push(line);
    i++;
  }
  flushPara();
  return blocks.filter((b) => (b.type === 'paragraph' ? b.text.length > 0 : true));
}

export function blocksToMarkup(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'paragraph': return b.text;
        case 'bullets': return b.items.map((x) => `- ${x}`).join('\n');
        case 'numbered': return b.items.map((x, i) => `${i + 1}. ${x}`).join('\n');
        case 'keyValue': return b.pairs.map((p) => `**${p.key}:** ${p.value}`).join('\n');
        case 'table': {
          const esc = (s: string) => s.replace(/\|/g, '/');
          return [b.columns, ...b.rows].map((r) => `| ${r.map(esc).join(' | ')} |`).join('\n');
        }
      }
    })
    .join('\n\n');
}

// ---------------------------------------------------------------- Format Existing Content

const KNOWN: { re: RegExp; kind: SectionKind }[] = [
  { re: /^general information/i, kind: 'general_information' },
  { re: /^lesson details/i, kind: 'lesson_details' },
  { re: /^lesson title/i, kind: 'lesson_title' },
  { re: /^(learning )?objectives|^learning intentions|^aims/i, kind: 'learning_objectives' },
  { re: /^success criteria/i, kind: 'success_criteria' },
  { re: /^materials|^resources/i, kind: 'materials' },
  { re: /^references/i, kind: 'references' },
  { re: /^(lesson )?overview/i, kind: 'overview' },
  { re: /^introduction|^warm[- ]?up/i, kind: 'introduction' },
  { re: /^starter/i, kind: 'starter' },
  { re: /^(lesson )?development|^main activit|^part [a-z0-9]\b/i, kind: 'development' },
  { re: /^teacher instructions/i, kind: 'teacher_instructions' },
  { re: /^student activit/i, kind: 'student_activities' },
  { re: /^engagement/i, kind: 'engagement' },
  { re: /^guided practice/i, kind: 'guided_practice' },
  { re: /^independent practice/i, kind: 'independent_practice' },
  { re: /^assimilation|^consolidation/i, kind: 'assimilation' },
  { re: /^differentiation/i, kind: 'differentiation' },
  { re: /^(summative |formative )?assessment|^evaluation/i, kind: 'assessment' },
  { re: /^plenary|^closure|^conclusion/i, kind: 'plenary' },
  { re: /^homework/i, kind: 'homework' },
  { re: /^teacher(?:'s)? notes|^notes/i, kind: 'teacher_notes' }
];

export function guessKind(title: string): SectionKind {
  const t = title.replace(/^[#\s*]+/, '').trim();
  return KNOWN.find((k) => k.re.test(t))?.kind ?? 'custom';
}

function parseMinutes(title: string): number | null {
  const m = title.match(/(\d{1,3})\s*(?:min|minutes|mins)\b/i);
  return m ? Number(m[1]) : null;
}

function isHeading(line: string, next: string | undefined): string | null {
  const t = line.trim();
  if (!t || t.length > 110) return null;
  const md = t.match(/^#{1,4}\s+(.+)$/);
  if (md) return md[1].replace(/\*\*/g, '').trim();
  const boldOnly = t.match(/^\*\*([^*]+)\*\*:?$/);
  if (boldOnly) return boldOnly[1].trim();
  if (BULLET.test(t) || NUMBER.test(t) || TABLE.test(t)) return null;
  const stripped = t.replace(/:$/, '');
  if (KNOWN.some((k) => k.re.test(stripped)) && stripped.split(/\s+/).length <= 9 && (t.endsWith(':') || !/[.!?]$/.test(t))) return stripped;
  const letters = stripped.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length >= 4 && letters === letters.toUpperCase() && stripped.split(/\s+/).length <= 10) return stripped;
  if (t.endsWith(':') && stripped.split(/\s+/).length <= 6 && next !== undefined && next.trim() !== '') return stripped;
  return null;
}

export interface DraftSection { id: string; title: string; kind: SectionKind; durationMinutes: number | null; body: string }

/** Splits pasted text into sections WITHOUT rewriting any content. */
export function splitIntoSections(text: string): DraftSection[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: DraftSection[] = [];
  let cur: DraftSection | null = null;
  let n = 0;
  const start = (title: string) => {
    cur = { id: `s${++n}`, title, kind: guessKind(title), durationMinutes: parseMinutes(title), body: '' };
    out.push(cur);
  };
  lines.forEach((line, idx) => {
    const h = isHeading(line, lines[idx + 1]);
    if (h) { start(h); return; }
    if (!cur) start('Lesson overview');
    cur!.body += (cur!.body ? '\n' : '') + line;
  });
  return out
    .map((s) => ({ ...s, body: s.body.replace(/^\n+|\n+$/g, '') }))
    .filter((s) => s.body.trim() || out.length === 1);
}
