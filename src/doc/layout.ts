/**
 * Document layout engine.
 * Produces an explicit list of positioned draw items per page. Both the on-screen preview (SVG)
 * and the PDF exporter consume exactly this output, so they can never disagree.
 *
 * Guarantees:
 *  - Sections flow vertically, one above another.
 *  - Text wraps inside the panel; nothing is drawn outside the page margins.
 *  - Font size is never reduced to fit; content continues on a new page instead.
 *  - A section heading is never left alone at the bottom of a page (needs ≥2 lines after it).
 *  - Table rows are kept whole; the header row repeats on continuation pages.
 *    A single row taller than a page is split into labelled parts (explicitly supported case).
 *  - No empty trailing pages: a page is only created when content needs it.
 */
import type { FontKey, FontSet } from './fonts';
import type { Block, LessonDocument, LessonMeta, Section } from './lessonSchema';
import type { TemplateConfig } from './template';

export type DrawItem =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r: number; fill?: string; stroke?: string; sw?: number }
  | { t: 'text'; x: number; y: number; text: string; font: FontKey; size: number; color: string }
  /** key: 'persona', 'logo', 'logo2' (second logo) or 'img:<id>' for pictures stored in the document. */
  | { t: 'image'; key: string; x: number; y: number; w: number; h: number }
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; w: number; dash?: number[] };

export interface PageLayout {
  index: number;
  width: number;
  height: number;
  items: DrawItem[];
}

export interface LayoutResult {
  pages: PageLayout[];
  /** sectionId -> page indexes where it appears */
  sectionPages: Record<string, number[]>;
}

const A4 = { w: 595.28, h: 841.89 };

interface Seg { text: string; font: FontKey; x: number }
interface Line { segs: Seg[]; width: number }
interface Run { text: string; font: FontKey }

interface Unit {
  kind: 'line' | 'row' | 'gap';
  h: number;
  draw: (y: number, out: DrawItem[]) => void;
  /** For table rows: the header unit to repeat at the start of a continuation fragment. */
  header?: Unit;
  isHeader?: boolean;
}

/** Parses **bold** and *italic* markers into runs. */
export function parseInline(text: string, base: FontKey = 'body'): Run[] {
  const runs: Run[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index), font: base });
    const tok = m[0];
    if (tok.startsWith('**')) runs.push({ text: tok.slice(2, -2), font: 'bold' });
    else runs.push({ text: tok.slice(1, -1), font: base === 'bold' ? 'bold' : 'italic' });
    last = m.index + tok.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), font: base });
  return runs;
}

export function wrapRuns(fonts: FontSet, runs: Run[], maxWidth: number, size: number): Line[] {
  const lines: Line[] = [];
  let cur: Seg[] = [];
  let x = 0;
  const push = () => {
    // trim trailing spaces
    while (cur.length && /^\s+$/.test(cur[cur.length - 1].text)) cur.pop();
    const width = cur.length ? cur[cur.length - 1].x + fonts.width(cur[cur.length - 1].font, cur[cur.length - 1].text, size) : 0;
    lines.push({ segs: mergeSegs(cur), width });
    cur = [];
    x = 0;
  };
  const pieces = runs.flatMap((r) => fonts.split(r.font, r.text.replace(/\r/g, '')));
  for (const run of pieces) {
    const clean = run.text;
    const parts = clean.split('\n');
    parts.forEach((part, pi) => {
      if (pi > 0) push();
      const tokens = part.match(/\s+|[^\s]+/g) ?? [];
      for (const tok of tokens) {
        const isSpace = /^\s+$/.test(tok);
        if (isSpace) {
          if (cur.length === 0) continue; // no leading spaces on a line
          const w = fonts.width(run.font, ' ', size);
          cur.push({ text: ' ', font: run.font, x });
          x += w;
          continue;
        }
        let w = fonts.width(run.font, tok, size);
        if (x + w <= maxWidth || cur.length === 0) {
          if (w > maxWidth) {
            // A single word longer than the line: break it by characters.
            let chunk = '';
            for (const ch of tok) {
              const cw = fonts.width(run.font, chunk + ch, size);
              if (x + cw > maxWidth && chunk) {
                cur.push({ text: chunk, font: run.font, x });
                push();
                chunk = ch;
              } else chunk += ch;
            }
            w = fonts.width(run.font, chunk, size);
            cur.push({ text: chunk, font: run.font, x });
            x += w;
          } else {
            cur.push({ text: tok, font: run.font, x });
            x += w;
          }
        } else {
          push();
          if (w > maxWidth) {
            let chunk = '';
            for (const ch of tok) {
              const cw = fonts.width(run.font, chunk + ch, size);
              if (cw > maxWidth && chunk) {
                cur.push({ text: chunk, font: run.font, x: 0 });
                push();
                chunk = ch;
              } else chunk += ch;
            }
            cur.push({ text: chunk, font: run.font, x: 0 });
            x = fonts.width(run.font, chunk, size);
          } else {
            cur.push({ text: tok, font: run.font, x: 0 });
            x = w;
          }
        }
      }
    });
  }
  push();
  return lines;
}

function mergeSegs(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev && prev.font === s.font) prev.text += s.text;
    else out.push({ ...s });
  }
  return out;
}

function metaValue(meta: LessonMeta, key: TemplateConfig['header']['fields'][number]['key']): string {
  if (key === 'duration') {
    if (!meta.durationMinutes) return '';
    return meta.sessions && meta.sessions > 1
      ? `${meta.durationMinutes} minutes (${meta.sessions} sessions)`
      : `${meta.durationMinutes} minutes`;
  }
  return String(meta[key] ?? '');
}

export function layoutLesson(doc: LessonDocument, tpl: TemplateConfig, fonts: FontSet): LayoutResult {
  const landscape = tpl.page.orientation === 'landscape';
  const W = landscape ? A4.h : A4.w;
  const H = landscape ? A4.w : A4.h;
  const ty = tpl.typography;
  const C = tpl.colors;
  const left = tpl.frame + tpl.margins.left;
  const right = W - tpl.frame - tpl.margins.right;
  const contentW = right - left;
  const top = tpl.frame + tpl.margins.top;
  const bottom = H - tpl.frame - tpl.margins.bottom;
  const pad = tpl.sections.panelPadding;
  const innerW = contentW - pad * 2;
  const size = ty.bodySize;
  const lh = size * ty.lineHeight;

  /** Baseline that vertically centres a font's ascent+descent box inside a line of height lineH. */
  const baselineIn = (y: number, lineH: number, sz: number, font: FontKey = 'body') => {
    const a = fonts.ascent(font, sz);
    const d = fonts.descent(font, sz);
    return y + (lineH - (a + d)) / 2 + a;
  };

  const pages: PageLayout[] = [];
  const sectionPages: Record<string, number[]> = {};
  let page!: PageLayout;
  let y = 0;
  let contentTop = 0;

  // ------------------------------------------------------------------ page chrome
  const text = (out: DrawItem[], s: string, x: number, yy: number, font: FontKey, sz: number, color: string) => {
    if (s) out.push({ t: 'text', x, y: yy, text: s, font, size: sz, color });
  };

  const drawHeader = (p: PageLayout, compact: boolean): number => {
    const out = p.items;
    let yy = top;
    const imgSize = compact ? 34 : 54;
    const titleSize = compact ? ty.titleSize * 0.62 : ty.titleSize;
    const blockH = Math.max(imgSize, titleSize * 1.2);
    // Header images. The school logo keeps its own proportions (wide), the persona is square.
    const slot = (kind: 'persona' | 'logo' | 'none') => {
      if (kind === 'none') return null;
      if (kind === 'persona') return { key: 'persona' as const, w: imgSize, h: imgSize };
      const aspect = tpl.header.logoAspect || 1;
      const w = Math.min(imgSize * aspect, contentW * 0.3);
      return { key: 'logo' as const, w, h: w / aspect };
    };
    const L = slot(tpl.header.leftImage);
    const R = slot(tpl.header.rightImage);
    if (L) out.push({ t: 'image', key: L.key, x: left, y: yy + (imgSize - L.h) / 2, w: L.w, h: L.h });
    if (R) out.push({ t: 'image', key: R.key, x: right - R.w, y: yy + (imgSize - R.h) / 2, w: R.w, h: R.h });
    // Centre the title in the free space between the two images (never overlapping them).
    const gapL = left + (L ? L.w + 8 : 0);
    const gapR = right - (R ? R.w + 8 : 0);
    const title = fonts.sanitize('title', tpl.header.title);
    let tSize = titleSize;
    while (fonts.width('title', title, tSize) > gapR - gapL && tSize > 16) tSize -= 1;
    const tw = fonts.width('title', title, tSize);
    text(out, title, gapL + (gapR - gapL - tw) / 2, baselineIn(yy, blockH, tSize, 'title'), 'title', tSize, C.primary);
    yy += blockH + (compact ? 6 : 10);

    // info grid: two label/value pairs per row
    const labelW = 64;
    const gapIn = 6;
    const gapPair = 10;
    const valueW = (contentW - 2 * labelW - 2 * gapIn - gapPair) / 2;
    const vSize = ty.valueSize;
    const vlh = vSize * 1.3;
    const fields = tpl.header.fields;
    for (let i = 0; i < fields.length; i += 2) {
      const pair = fields.slice(i, i + 2);
      const wrapped = pair.map((f) => wrapRuns(fonts, [{ text: metaValue(doc.meta, f.key) || '—', font: 'body' }], valueW - 12, vSize));
      const rowH = Math.max(18, Math.max(...wrapped.map((l) => l.length)) * vlh + 6);
      pair.forEach((f, j) => {
        const x0 = left + j * (labelW + gapIn + valueW + gapPair);
        out.push({ t: 'rect', x: x0, y: yy, w: labelW, h: rowH, r: 4, fill: C.primary });
        const lab = fonts.sanitize('heading', f.label);
        const lw = fonts.width('heading', lab, ty.labelSize);
        text(out, lab, x0 + (labelW - lw) / 2, baselineIn(yy, rowH, ty.labelSize, 'heading'), 'heading', ty.labelSize, C.onPrimary);
        const vx = x0 + labelW + gapIn;
        out.push({ t: 'rect', x: vx, y: yy, w: valueW, h: rowH, r: 4, fill: C.valueBox });
        const lines = wrapped[j];
        const startY = yy + (rowH - lines.length * vlh) / 2;
        lines.forEach((ln, k) => {
          for (const s of ln.segs) text(out, s.text, vx + 6 + s.x, baselineIn(startY + k * vlh, vlh, vSize), s.font, vSize, C.text);
        });
      });
      yy += rowH + 5;
    }
    return yy + (compact ? 4 : 7);
  };

  const newPage = () => {
    page = { index: pages.length, width: W, height: H, items: [] };
    pages.push(page);
    if (tpl.frame > 0) {
      page.items.push({ t: 'rect', x: 0, y: 0, w: W, h: H, r: 0, fill: C.frame });
      page.items.push({ t: 'rect', x: tpl.frame, y: tpl.frame, w: W - 2 * tpl.frame, h: H - 2 * tpl.frame, r: 14, fill: C.page });
    } else {
      page.items.push({ t: 'rect', x: 0, y: 0, w: W, h: H, r: 0, fill: C.page });
    }
    const compact = pages.length > 1 && tpl.header.repeat === 'compact';
    y = drawHeader(page, compact);
    contentTop = y;
  };

  // ------------------------------------------------------------------ section heading bar
  const barFor = (title: string) => {
    const t = tpl.sections.uppercaseHeadings ? title.toLocaleUpperCase('en-GB') : title;
    const lines = wrapRuns(fonts, [{ text: t, font: 'heading' }], contentW - 24, ty.headingSize);
    const hlh = ty.headingSize * 1.25;
    const h = Math.max(tpl.sections.barHeight, lines.length * hlh + 8);
    return {
      h,
      draw: (yy: number, out: DrawItem[]) => {
        out.push({ t: 'rect', x: left, y: yy, w: contentW, h, r: 6, fill: C.primary });
        const startY = yy + (h - lines.length * hlh) / 2;
        lines.forEach((ln, k) => {
          const x0 = left + (contentW - ln.width) / 2;
          for (const s of ln.segs) text(out, s.text, x0 + s.x, baselineIn(startY + k * hlh, hlh, ty.headingSize, 'heading'), 'heading', ty.headingSize, C.onPrimary);
        });
      }
    };
  };

  // ------------------------------------------------------------------ block → units
  const lineUnits = (lines: Line[], x0: number, marker?: (y: number, out: DrawItem[]) => void): Unit[] =>
    lines.map((ln, i) => ({
      kind: 'line' as const,
      h: lh,
      draw: (yy: number, out: DrawItem[]) => {
        if (i === 0 && marker) marker(yy, out);
        for (const s of ln.segs) text(out, s.text, x0 + s.x, baselineIn(yy, lh, size), s.font, size, C.text);
      }
    }));

  const gap = (h: number): Unit => ({ kind: 'gap', h, draw: () => {} });

  const tableUnits = (b: Extract<Block, { type: 'table' }>): Unit[] => {
    const cols = b.columns.length;
    const cellPad = 4;
    const tSize = Math.max(9, size - 0.5);
    const tlh = tSize * 1.35;
    const weights = b.columns.map((c, ci) => {
      const lens = [c.length, ...b.rows.map((r) => (r[ci] ?? '').length)];
      const avg = lens.reduce((a, n) => a + n, 0) / lens.length;
      return Math.min(60, Math.max(8, avg));
    });
    const totalW = weights.reduce((a, n) => a + n, 0);
    let widths = weights.map((w) => (w / totalW) * innerW);
    const minW = Math.min(50, innerW / cols);
    const deficit = widths.reduce((a, w) => a + Math.max(0, minW - w), 0);
    if (deficit > 0) {
      const flex = widths.reduce((a, w) => a + (w > minW ? w - minW : 0), 0);
      widths = widths.map((w) => (w < minW ? minW : w - ((w - minW) / flex) * deficit));
    }
    const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, n) => a + n, 0));
    const capacity = bottom - (top + 140) - 60; // conservative usable height for one row on a page

    const rowUnits = (cells: string[], header: boolean): Unit[] => {
      const wrapped = Array.from({ length: cols }, (_, ci) =>
        wrapRuns(fonts, parseInline(cells[ci] ?? '', header ? 'bold' : 'body'), widths[ci] - cellPad * 2, tSize)
      );
      const maxLines = Math.max(1, ...wrapped.map((l) => l.length));
      const linesPerChunk = Math.max(1, Math.floor((capacity - cellPad * 2) / tlh));
      const chunks = Math.ceil(maxLines / linesPerChunk);
      const out: Unit[] = [];
      for (let c = 0; c < chunks; c++) {
        const slice = wrapped.map((l) => l.slice(c * linesPerChunk, (c + 1) * linesPerChunk));
        const n = Math.max(1, ...slice.map((l) => l.length));
        const h = n * tlh + cellPad * 2;
        out.push({
          kind: 'row',
          h,
          isHeader: header,
          draw: (yy: number, o: DrawItem[]) => {
            for (let ci = 0; ci < cols; ci++) {
              const x0 = left + pad + xs[ci];
              o.push({ t: 'rect', x: x0, y: yy, w: widths[ci], h, r: 0, fill: header ? C.primary : '#FFFFFF', stroke: '#C4C4CE', sw: 0.6 });
              slice[ci].forEach((ln, k) => {
                for (const s of ln.segs) text(o, s.text, x0 + cellPad + s.x, baselineIn(yy + cellPad + k * tlh, tlh, tSize), s.font, tSize, header ? C.onPrimary : C.text);
              });
            }
          }
        });
      }
      return out;
    };
    const headerUnits = rowUnits(b.columns, true);
    const header = headerUnits[0];
    const units: Unit[] = [...headerUnits];
    for (const r of b.rows) for (const u of rowUnits(r, false)) units.push({ ...u, header });
    return units;
  };

  const blockUnits = (b: Block, section: Section): Unit[] => {
    switch (b.type) {
      case 'paragraph':
        return lineUnits(wrapRuns(fonts, parseInline(b.text), innerW, size), left + pad);
      case 'bullets': {
        const style = section.kind === 'learning_objectives' || section.kind === 'success_criteria'
          ? (b.style === 'dot' ? tpl.objectiveBullet : b.style)
          : b.style;
        const indent = 16;
        const units: Unit[] = [];
        b.items.forEach((item, i) => {
          if (i > 0) units.push(gap(2));
          const lines = wrapRuns(fonts, parseInline(item), innerW - indent, size);
          units.push(
            ...lineUnits(lines, left + pad + indent, (yy, out) => {
              const cx = left + pad + 6;
              const cy = yy + lh / 2;
              if (style === 'target') {
                out.push({ t: 'circle', cx, cy, r: 4.6, fill: C.accent });
                out.push({ t: 'circle', cx, cy, r: 3.1, fill: '#FFFFFF' });
                out.push({ t: 'circle', cx, cy, r: 1.7, fill: C.accent });
              } else {
                out.push({ t: 'circle', cx, cy, r: 1.9, fill: C.primary });
              }
            })
          );
        });
        return units;
      }
      case 'numbered': {
        const units: Unit[] = [];
        const indent = 18;
        b.items.forEach((item, i) => {
          if (i > 0) units.push(gap(2));
          const lines = wrapRuns(fonts, parseInline(item), innerW - indent, size);
          const num = `${i + 1}.`;
          units.push(...lineUnits(lines, left + pad + indent, (yy, out) => text(out, num, left + pad, baselineIn(yy, lh, size), 'bold', size, C.primary)));
        });
        return units;
      }
      case 'keyValue':
        return b.pairs.flatMap((p) => lineUnits(wrapRuns(fonts, [{ text: `${p.key}: `, font: 'bold' }, ...parseInline(p.value)], innerW, size), left + pad));
      case 'table':
        return tableUnits(b);
    }
  };

  // ------------------------------------------------------------------ flow
  newPage();
  for (const section of doc.sections) {
    const units: Unit[] = [];
    section.blocks.forEach((b, i) => {
      if (i > 0) units.push(gap(6));
      units.push(...blockUnits(b, section));
    });
    const bar = barFor(section.title);
    const contBar = barFor(`${section.title} (continued)`);
    const record = () => {
      const arr = (sectionPages[section.id] ??= []);
      if (!arr.includes(page.index)) arr.push(page.index);
    };

    // keep-with-next: heading + at least the first two content units must fit
    const firstReal = units.filter((u) => u.kind !== 'gap').slice(0, 2);
    const startNeed = bar.h + 4 + pad * 2 + firstReal.reduce((a, u) => a + u.h, 0);
    if (y + startNeed > bottom && y > contentTop) newPage();

    bar.draw(y, page.items);
    record();
    y += bar.h + 4;
    let fragTop = y;
    let frag: DrawItem[] = [];
    y += pad;
    let atFragStart = true;

    const closeFrag = () => {
      page.items.push({ t: 'rect', x: left, y: fragTop, w: contentW, h: y + pad - fragTop, r: tpl.sections.radius, fill: C.panel });
      page.items.push(...frag);
      frag = [];
    };

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.kind === 'gap') {
        if (!atFragStart) y += u.h;
        continue;
      }
      // A table header row must stay with at least its first data row.
      let need = u.h;
      if (u.isHeader) {
        const next = units.slice(i + 1).find((n) => n.kind !== 'gap');
        if (next?.kind === 'row') need += next.h;
      }
      if (y + need + pad > bottom && !atFragStart) {
        closeFrag();
        newPage();
        contBar.draw(y, page.items);
        record();
        y += contBar.h + 4;
        fragTop = y;
        y += pad;
        atFragStart = true;
        if (u.kind === 'row' && u.header && !u.isHeader) {
          u.header.draw(y, frag);
          y += u.header.h;
        }
      }
      u.draw(y, frag);
      y += u.h;
      atFragStart = false;
    }
    closeFrag();
    y += pad + tpl.sections.gap;
  }

  // ------------------------------------------------------------------ footers (page count is now known)
  if (tpl.footer.show) {
    const label = tpl.footer.text === 'topic' ? doc.meta.topic || doc.meta.title : tpl.footer.text === 'title' ? doc.meta.title : '';
    pages.forEach((p, i) => {
      const s = fonts.sanitize('body', `${label ? label + '  •  ' : ''}Page ${i + 1} of ${pages.length}`);
      const fs = ty.footerSize;
      // shorten an over-long footer label rather than overflowing
      let txt = s;
      while (fonts.width('body', txt, fs) > contentW && txt.length > 10) txt = txt.slice(0, -12) + '…' + txt.slice(-11);
      const w = fonts.width('body', txt, fs);
      p.items.push({ t: 'text', x: left + (contentW - w) / 2, y: H - tpl.frame - tpl.margins.bottom / 2 + fs / 3, text: txt, font: 'body', size: fs, color: C.muted });
    });
  }

  return { pages, sectionPages };
}
