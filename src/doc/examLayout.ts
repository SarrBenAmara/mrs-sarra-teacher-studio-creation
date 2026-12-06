/**
 * Exam layout engine (student paper + answer key), modelled on Mrs Sarra's IFBS mid-term design:
 * logos at the top of the cover, "Year / Teacher" lines, a blue rounded panel with the title and
 * white Name / Date / Score boxes, then duration, materials, INSTRUCTIONS and INFORMATION.
 * Question pages carry a footer ("Year 9 Science • Mid-Term Examination • Teacher") and page numbers.
 *
 * Same guarantees as the lesson engine: shared by preview and PDF, no overlap, no clipping,
 * no shrinking text, headings kept with their content, nothing split mid-item except answer lines.
 */
import type { FontKey, FontSet } from './fonts';
import { parseInline, wrapRuns, type DrawItem, type LayoutResult, type PageLayout } from './layout';
import { LETTERS, gapAnswers, partMarks, type ExamDocument, type Question } from './examSchema';

export interface ExamTemplate {
  colors: { panel: string; box: string; text: string; muted: string; line: string; accent: string; answer: string };
  bodySize: number;
  showSecondLogo: boolean;
  /** Width ÷ height of the logos (public/brand/school-logo.png and second-logo.png). */
  logoAspect: number;
  secondLogoAspect: number;
  /** Print "/ total" in the Score box (the Canva original leaves it empty). */
  showScoreTotal: boolean;
}

export const EXAM_TEMPLATE: ExamTemplate = {
  colors: { panel: '#A3B9D6', box: '#FFFFFF', text: '#111827', muted: '#4B5563', line: '#B9BEC7', accent: '#1F3A6E', answer: '#B42318' },
  bodySize: 11.25,
  showSecondLogo: false,
  logoAspect: 2.466,
  secondLogoAspect: 6.09,
  showScoreTotal: false
};

const A4 = { w: 595.28, h: 841.89 };
const M = { left: 38, right: 38, top: 40, bottom: 52 };
/** Body size: SEN large print is 14 pt (instead of 11.25). */
const meta_size = (doc: ExamDocument, tpl: ExamTemplate) => (doc.meta.largePrint ? 14 : tpl.bodySize);
const EXAM_FONTS = { body: 'examBody', bold: 'examBold', italic: 'examItalic' } as const;

interface Unit {
  h: number;
  /** Extra space before the unit (dropped at the top of a page). */
  gap: number;
  /** Keep this unit on the same page as the next one. */
  keep: boolean;
  draw: (y: number, out: DrawItem[]) => void;
}

export interface ExamLayoutOptions { mode: 'student' | 'answers' }

export function layoutExam(doc: ExamDocument, tpl: ExamTemplate, baseFonts: FontSet, opts: ExamLayoutOptions = { mode: 'student' }): LayoutResult {
  // Exam papers are set in Carlito (Calibri metrics), like the Canva original.
  const fonts = baseFonts.alias(EXAM_FONTS);
  const W = A4.w, H = A4.h;
  const left = M.left, right = W - M.right, contentW = right - left;
  const top = M.top, bottom = H - M.bottom;
  const C = tpl.colors;
  const size = meta_size(doc, tpl);
  const lh = size * 1.45;
  const meta = doc.meta;
  const mk = (n: number, long = true) =>
    meta.markStyle === 'brackets' ? `[${fmt(n)}${long ? (n === 1 ? ' mark' : ' marks') : ''}]` : `(${fmt(n)}${long ? (n === 1 ? ' mark' : ' marks') : ''})`;

  const baseline = (y: number, lineH: number, sz: number, font: FontKey = 'body') => {
    const a = fonts.ascent(font, sz), d = fonts.descent(font, sz);
    return y + (lineH - (a + d)) / 2 + a;
  };
  const txt = (out: DrawItem[], s: string, x: number, y: number, font: FontKey, sz: number, color = C.text) => {
    if (s) out.push({ t: 'text', x, y, text: s, font, size: sz, color });
  };

  /** Paragraph → one unit per wrapped line (so long text can split across pages). */
  const paraUnits = (runs: { text: string; font: FontKey }[], x0: number, width: number, opt: { gap?: number; keepAll?: boolean; color?: string; sz?: number } = {}): Unit[] => {
    const sz = opt.sz ?? size;
    const l = sz * 1.45;
    const lines = wrapRuns(fonts, runs, width, sz);
    return lines.map((ln, i) => ({
      h: l, gap: i === 0 ? opt.gap ?? 0 : 0, keep: opt.keepAll ?? false,
      draw: (y, out) => { for (const s of ln.segs) txt(out, s.text, x0 + s.x, baseline(y, l, sz, s.font), s.font, sz, opt.color ?? C.text); }
    }));
  };

  /** A block that must stay together (built from lines). */
  const blockUnit = (h: number, draw: Unit['draw'], gap = 0, keep = false): Unit => ({ h, gap, keep, draw });

  const answerLines = (n: number, x0 = left, gap = 6): Unit[] =>
    Array.from({ length: n }, (_, i) => ({
      h: 22, gap: i === 0 ? gap : 0, keep: false,
      draw: (y, out) => out.push({ t: 'line', x1: x0, y1: y + 18, x2: right, y2: y + 18, color: C.line, w: 0.6 })
    }));

  /** A picture at the teacher's chosen width (% of the writing width) and alignment, with an optional caption. */
  const pictureUnits = (key: string, img: { width: number; height: number; size?: number; align?: string; caption?: string }, x0: number, availW: number, gap = 8): Unit[] => {
    const wantW = (availW * (img.size ?? 70)) / 100;
    const s = Math.min(wantW / img.width, 620 / img.height, 4);
    const w = img.width * s, h = img.height * s;
    const x = img.align === 'center' ? x0 + (availW - w) / 2 : img.align === 'right' ? x0 + availW - w : x0;
    const u: Unit[] = [blockUnit(h, (y, out) => out.push({ t: 'image', key, x, y, w, h }), gap, !!img.caption)];
    if (img.caption) {
      const lines = wrapRuns(fonts, [{ text: img.caption, font: 'italic' }], Math.max(w, 160), size * 0.9);
      const l = size * 0.9 * 1.4;
      u.push(blockUnit(lines.length * l, (y, out) => lines.forEach((ln, k) => {
        const lx = img.align === 'center' ? x + (w - ln.width) / 2 : img.align === 'right' ? x + w - ln.width : x;
        for (const sg of ln.segs) txt(out, sg.text, lx + sg.x, baseline(y + k * l, l, size * 0.9, sg.font), sg.font, size * 0.9, C.muted);
      }), 3));
    }
    return u;
  };

  // ------------------------------------------------------------------ pages
  const pages: PageLayout[] = [];
  let page!: PageLayout;
  let y = 0;
  let contentTop = 0;
  const newPage = () => {
    page = { index: pages.length, width: W, height: H, items: [{ t: 'rect', x: 0, y: 0, w: W, h: H, r: 0, fill: '#FFFFFF' }] };
    pages.push(page);
    y = top;
    contentTop = top;
  };

  // ------------------------------------------------------------------ cover page (student paper)
  // Positions measured from Mrs Sarra's Canva exam (A4, points). Only the text varies.
  const drawCover = () => {
    newPage();
    const out = page.items;
    const S = 12; // body size on the cover
    const cap = (_f: FontKey, sz: number) => sz * 0.6416; // Carlito cap height
    const at = (s: string, x: number, capTop: number, f: FontKey = 'body', sz = S) =>
      txt(out, fonts.sanitize(f, s), x, capTop + cap(f, sz), f, sz);

    // logos
    const logoH = 44;
    out.push({ t: 'image', key: 'logo', x: 47, y: 33, w: logoH * tpl.logoAspect, h: logoH });
    if (tpl.showSecondLogo) {
      const h2 = 31.5, w2 = h2 * tpl.secondLogoAspect;
      out.push({ t: 'image', key: 'logo2', x: 536 - w2, y: 38, w: w2, h: h2 });
    }

    // Year / Teacher
    let yy = 125;
    if (meta.yearGroup) { at(meta.yearGroup, 38, yy, 'bold', 13); yy += 17.4; }
    if (meta.teacher) { at(`Teacher : ${meta.teacher}`, 38, yy, 'bold', 13); yy += 17.4; }

    // blue panel: title, Name, Date, Score
    const px = 20.6, pw = 552.6, pTop = Math.max(172.6, yy + 13);
    const tSize = 38, tLH = 44;
    const titleLines = wrapRuns(fonts, [{ text: meta.title, font: 'bold' }], pw - 40, tSize);
    const extra = Math.max(0, titleLines.length - 1) * tLH;
    const nameTop = pTop + 98.4 + extra, rowTop = nameTop + 72, boxH = 63.4;
    const pBottom = rowTop + boxH + 17;
    out.push({ t: 'rect', x: px, y: pTop, w: pw, h: pBottom - pTop, r: 18, fill: C.panel });
    titleLines.forEach((ln, i) => {
      const x0 = px + (pw - ln.width) / 2;
      for (const sg of ln.segs) txt(out, sg.text, x0 + sg.x, pTop + 57.6 + i * tLH, sg.font, tSize);
    });
    const box = (x: number, w: number, top: number, label: string) => {
      out.push({ t: 'rect', x, y: top, w, h: boxH, r: 11, fill: C.box });
      at(label, x + 12.6, top + 23, 'body', 14);
    };
    box(31.7, 527.3, nameTop, 'Name:');
    box(31.7, 234.3, rowTop, 'Date:');
    box(315, 244, rowTop, 'Score');
    if (tpl.showScoreTotal) {
      const t = `/ ${fmt(meta.totalMarks)}`;
      txt(out, t, 559 - 16 - fonts.width('bold', t, 12), rowTop + 25 + cap('bold', 12), 'bold', 12);
    }

    // duration, materials, INSTRUCTIONS, INFORMATION
    yy = pBottom + 46.2;
    const wrapAt = (s: string, x: number, f: FontKey, step: number) => {
      for (const ln of wrapRuns(fonts, [{ text: s, font: f }], 560 - x, S)) {
        for (const sg of ln.segs) txt(out, sg.text, x + sg.x, yy + cap(sg.font, S), sg.font, S);
        yy += step;
      }
    };
    if (meta.durationMinutes) { at(`${meta.durationMinutes} minutes`, 36, yy, 'body', 14); yy += 31.7; }
    if (meta.materials) { wrapAt(meta.materials, 47.5, 'body', 16.6); yy += 39.6 - 16.6; }
    if (meta.instructions.length) {
      at('INSTRUCTIONS', 38, yy, 'bold'); yy += 33.2;
      meta.instructions.forEach((s) => wrapAt(`• ${s}`, 31.7, 'body', 16.6));
      yy += 38 - 16.6;
    }
    if (meta.information.length) {
      at('INFORMATION', 44, yy, 'bold'); yy += 23.8;
      meta.information.forEach((s) => wrapAt(`• ${s}`, 31.7, 'body', 15.8));
    }
  };

  // ------------------------------------------------------------------ question units
  let qn = 0;
  const units: Unit[] = [];
  const keyOf = (q: Question) => `img:${q.id}`;

  const headingUnits = (q: Question, number: number): Unit[] => {
    const runs: { text: string; font: FontKey }[] = [
      { text: `Question ${number}${q.title ? ` — ${q.title}` : ''}${q.marks ? ` ${mk(q.marks)}` : ''}`, font: 'bold' }
    ];
    if (q.instructions && opts.mode === 'student') runs.push({ text: `  ${q.instructions}`, font: 'body' });
    return paraUnits(runs, left, contentW, { gap: 18, keepAll: true });
  };

  const optionalImage = (q: Question): Unit[] =>
    q.kind !== 'diagram' && q.image && opts.mode === 'student'
      ? pictureUnits(keyOf(q), q.image, left + 12, contentW - 12)
      : [];

  const subLabel = (i: number, label: string) => label || `${'abcdefghijklmnopqrstuvwxyz'[i] ?? i + 1})`;

  const studentQuestion = (q: Question, number: number): Unit[] => {
    const u: Unit[] = q.kind === 'passage' ? [] : [...headingUnits(q, number)];
    u.push(...optionalImage(q));
    switch (q.kind) {
      case 'mcq':
        q.items.forEach((it, i) => {
          const stem = paraUnits(parseInline(`${i + 1}. ${it.stem}`), left + 10, contentW - 10, { gap: 10, keepAll: true });
          const opts2 = it.options.flatMap((o, k) =>
            paraUnits(parseInline(`${LETTERS[k]}. ${o}`), left + 34, contentW - 34, { gap: k === 0 ? 4 : 0, keepAll: k < it.options.length - 1 })
          );
          u.push(...stem, ...opts2);
        });
        break;
      case 'trueFalse':
        q.items.forEach((it, i) => {
          const tfW = fonts.width('bold', 'True  /  False', size);
          const lines = wrapRuns(fonts, parseInline(`${i + 1}. ${it.statement}`), contentW - tfW - 30, size);
          u.push(blockUnit(lines.length * lh, (yy, out) => {
            lines.forEach((ln, k) => { for (const s of ln.segs) txt(out, s.text, left + 10 + s.x, baseline(yy + k * lh, lh, size, s.font), s.font, size); });
            txt(out, 'True  /  False', right - tfW, baseline(yy, lh, size, 'bold'), 'bold', size);
          }, 8, q.justify));
          if (q.justify) u.push(...answerLines(1, left + 22, 0));
        });
        break;
      case 'shortAnswer':
        q.items.forEach((it, i) => {
          const label = q.items.length > 1 || it.label ? `${subLabel(i, it.label)} ` : '';
          const runs = [...parseInline(`${label}${it.prompt}`), ...(it.marks != null && q.items.length > 1 ? [{ text: ` ${mk(it.marks, false)}`, font: 'body' as FontKey }] : [])];
          const p = paraUnits(runs, left + 10, contentW - 10, { gap: 10, keepAll: true });
          u.push(...p);
          if (it.working) {
            u.push(blockUnit(Math.max(70, it.lines * 22), (yy, out) => {
              out.push({ t: 'rect', x: left + 10, y: yy + 4, w: contentW - 10, h: Math.max(70, it.lines * 22) - 8, r: 4, stroke: C.line, sw: 0.7 });
              txt(out, 'Working:', left + 16, baseline(yy + 6, 14, 8.5), 'italic', 8.5, C.muted);
            }, 2));
            u.push(...paraUnits([{ text: 'Answer: ', font: 'bold' }, { text: '…………………………………… units: ……………', font: 'body' }], left + 10, contentW - 10, { gap: 6 }));
          } else if (it.lines > 0) {
            u[u.length - 1].keep = true;
            u.push(...answerLines(it.lines, left + 10, 2));
          }
        });
        break;
      case 'matching': {
        // Two boxed columns with dots to join (draw a line), then a grid to write the letters.
        const gapW = 64, x1 = left + 10, colW = (contentW - 10 - gapW) / 2, x2 = x1 + colW + gapW;
        const pad = 7, tag = size * 1.9;
        const rows = Math.max(q.left.length, q.right.length);
        for (let r = 0; r < rows; r++) {
          const lLines = q.left[r] ? wrapRuns(fonts, parseInline(q.left[r]), colW - tag - pad * 2, size) : [];
          const rLines = q.right[r] ? wrapRuns(fonts, parseInline(q.right[r]), colW - tag - pad * 2, size) : [];
          const h = Math.max(lLines.length, rLines.length, 1) * lh + pad * 2;
          const box = (out: DrawItem[], x: number, y: number, label: string, lines: typeof lLines, dotX: number) => {
            out.push({ t: 'rect', x, y, w: colW, h, r: 6, stroke: C.line, sw: 0.8 });
            out.push({ t: 'rect', x, y, w: tag, h, r: 6, fill: '#EEF2F8' });
            txt(out, label, x + (tag - fonts.width('bold', label, size)) / 2, baseline(y + (h - lh) / 2, lh, size, 'bold'), 'bold', size, C.accent);
            const ty = y + (h - lines.length * lh) / 2;
            lines.forEach((ln, k) => { for (const sg of ln.segs) txt(out, sg.text, x + tag + pad + sg.x, baseline(ty + k * lh, lh, size, sg.font), sg.font, size); });
            out.push({ t: 'circle', cx: dotX, cy: y + h / 2, r: 2.6, fill: '#111827' });
          };
          u.push(blockUnit(h, (yy, out) => {
            if (lLines.length) box(out, x1, yy, String(r + 1), lLines, x1 + colW + 9);
            if (rLines.length) box(out, x2, yy, LETTERS[r], rLines, x2 - 9);
          }, r === 0 ? 10 : 6, r < rows - 1));
        }
        // answer grid: numbers on top, empty boxes for the letters
        const n = q.left.length, labelW = 110;
        const cw = Math.min(44, (contentW - 10 - labelW) / Math.max(n, 1));
        u.push(blockUnit(48, (yy, out) => {
          txt(out, 'Write the letter:', x1, baseline(yy + 22, 26, size, 'bold'), 'bold', size);
          for (let i = 0; i < n; i++) {
            const cx = x1 + labelW + i * cw;
            out.push({ t: 'rect', x: cx, y: yy, w: cw, h: 20, r: 0, fill: '#EEF2F8', stroke: C.line, sw: 0.8 });
            const t = String(i + 1);
            txt(out, t, cx + (cw - fonts.width('bold', t, size)) / 2, baseline(yy, 20, size, 'bold'), 'bold', size, C.accent);
            out.push({ t: 'rect', x: cx, y: yy + 20, w: cw, h: 26, r: 0, stroke: C.line, sw: 0.8 });
          }
        }, 12));
        break;
      }
      case 'gapFill': {
        const answers = gapAnswers(q.text);
        if (q.wordBank) {
          const words = [...answers, ...q.extraWords].sort((a, b) => a.localeCompare(b));
          const lines = wrapRuns(fonts, [{ text: words.join('     '), font: 'bold' }], contentW - 40, size);
          const h = lines.length * lh + 16;
          u.push(blockUnit(h, (yy, out) => {
            out.push({ t: 'rect', x: left + 10, y: yy, w: contentW - 10, h, r: 6, stroke: C.accent, sw: 0.8 });
            lines.forEach((ln, k) => {
              const x0 = left + 10 + (contentW - 10 - ln.width) / 2;
              for (const s of ln.segs) txt(out, s.text, x0 + s.x, baseline(yy + 8 + k * lh, lh, size, s.font), s.font, size);
            });
          }, 8, true));
        }
        let n = 0;
        const textWithBlanks = q.text.replace(/\[\[([^\]]+)\]\]/g, () => `(${++n}) ______________`);
        u.push(...paraUnits(parseInline(textWithBlanks), left + 10, contentW - 10, { gap: 8 }).map((x) => ({ ...x, h: x.h * 1.25 })));
        break;
      }
      case 'diagram': {
        if (q.image && q.points.length === 0) {
          // No label points: the picture already contains its blanks (e.g. a flowchart with a word bank),
          // so it can use the whole page width.
          u.push(...pictureUnits(keyOf(q), q.image, left + 10, contentW - 10, 10));
          if (q.showWordBox && q.answers.length) {
            const words = [...q.answers].sort((a, b) => a.localeCompare(b)).join('     ');
            u.push(...paraUnits([{ text: 'Choose from:  ', font: 'bold' }, { text: words, font: 'body' }], left + 10, contentW - 10, { gap: 10 }));
          }
        } else if (q.image) {
          const boxW = 150;
          const maxW = contentW - boxW - 70;
          const wantW = Math.min(maxW, ((contentW - 10) * (q.image.size ?? 70)) / 100);
          const s = Math.min(wantW / q.image.width, 600 / q.image.height, 4);
          const iw = q.image.width * s, ih = q.image.height * s;
          const ix = q.image.align === 'center' ? left + 10 + (maxW - iw) / 2 : q.image.align === 'right' ? left + 10 + maxW - iw : left + 10;
          const pts = q.points.map((p, i) => ({ ...p, i })).sort((a, b) => a.y - b.y);
          const bh = 20, minStep = 26;
          // box positions follow the points vertically, spaced so they never overlap
          const ys: number[] = [];
          pts.forEach((p, k) => {
            let by = p.y * ih - bh / 2;
            if (k > 0) by = Math.max(by, ys[k - 1] + minStep);
            ys.push(by);
          });
          const overflow = ys.length ? ys[ys.length - 1] + bh - Math.max(ih, bh) : 0;
          if (overflow > 0) for (let k = ys.length - 1; k >= 0; k--) ys[k] = Math.max(k * minStep, ys[k] - overflow);
          const totalH = Math.max(ih, ys.length ? ys[ys.length - 1] + bh : 0) + 4;
          const bx = right - boxW;
          u.push(blockUnit(totalH, (yy, out) => {
            out.push({ t: 'image', key: keyOf(q), x: ix, y: yy, w: iw, h: ih });
            pts.forEach((p, k) => {
              const px = ix + p.x * iw, py = yy + p.y * ih;
              const boxY = yy + ys[k];
              out.push({ t: 'line', x1: px, y1: py, x2: bx, y2: boxY + bh / 2, color: '#111827', w: 0.7 });
              out.push({ t: 'circle', cx: px, cy: py, r: 1.6, fill: '#111827' });
              out.push({ t: 'rect', x: bx, y: boxY, w: boxW, h: bh, r: 2, stroke: '#111827', sw: 0.6 });
              txt(out, `${k + 1}`, bx - 12, baseline(boxY, bh, 7.5), 'body', 7.5, C.muted);
            });
          }, 10));
          if (q.showWordBox && q.answers.length) {
            const words = [...q.answers].sort((a, b) => a.localeCompare(b)).join('     ');
            u.push(...paraUnits([{ text: 'Choose from:  ', font: 'bold' }, { text: words, font: 'body' }], left + 10, contentW - 10, { gap: 10 }));
          }
        } else {
          u.push(...paraUnits([{ text: '[Diagram picture not uploaded yet]', font: 'italic' }], left + 10, contentW - 10, { gap: 8, color: C.answer }));
        }
        break;
      }
      case 'passage': {
        const lines = wrapRuns(fonts, parseInline(q.text), contentW - 30, size);
        lines.forEach((ln, k) => u.push({
          h: lh, gap: k === 0 ? 8 : 0, keep: false,
          draw: (yy, out) => {
            out.push({ t: 'rect', x: left + 6, y: yy, w: 2.5, h: lh, r: 0, fill: C.panel });
            for (const s of ln.segs) txt(out, s.text, left + 18 + s.x, baseline(yy, lh, size, s.font), s.font, size);
          }
        }));
        if (q.source) u.push(...paraUnits([{ text: q.source, font: 'italic' }], left + 18, contentW - 18, { gap: 4, color: C.muted, sz: 9 }));
        break;
      }
      case 'writing':
        u.push(...paraUnits(parseInline(q.prompt), left + 10, contentW - 10, { gap: 8, keepAll: true }));
        u.push(...answerLines(q.lines, left + 10, 4));
        break;
    }
    return u;
  };

  // ------------------------------------------------------------------ answer key units
  const answerQuestion = (q: Question, number: number): Unit[] => {
    const u: Unit[] = [...headingUnits(q, number)];
    const red = (runs: { text: string; font: FontKey }[], indent = 14, gap = 4) => paraUnits(runs, left + indent, contentW - indent, { gap, color: C.answer });
    switch (q.kind) {
      case 'mcq':
        q.items.forEach((it, i) => u.push(...red([{ text: `${i + 1}. ${LETTERS[it.answer]}`, font: 'bold' }, { text: ` — ${it.options[it.answer] ?? ''}`, font: 'body' }])));
        break;
      case 'trueFalse':
        q.items.forEach((it, i) => u.push(...red([{ text: `${i + 1}. ${it.answer ? 'True' : 'False'}`, font: 'bold' }, ...(it.explanation ? [{ text: ` — ${it.explanation}`, font: 'body' as FontKey }] : [])])));
        break;
      case 'shortAnswer':
        q.items.forEach((it, i) => {
          const label = q.items.length > 1 || it.label ? `${subLabel(i, it.label)} ` : '';
          const m = it.marks != null && q.items.length > 1 ? `  ${mk(it.marks, false)}` : '';
          u.push(...red([{ text: `${label}`, font: 'bold' }, ...parseInline(it.answer || '(no answer written yet)'), { text: m, font: 'body' }]));
        });
        break;
      case 'matching':
        q.left.forEach((l, i) => {
          const a = q.answers[i];
          u.push(...red([{ text: `${i + 1} → ${LETTERS[a ?? 0] ?? '?'}`, font: 'bold' }, { text: `   ${l}  —  ${q.right[a ?? -1] ?? '?'}`, font: 'body' }]));
        });
        break;
      case 'gapFill':
        u.push(...red([{ text: gapAnswers(q.text).map((a, i) => `(${i + 1}) ${a}`).join('     '), font: 'bold' }]));
        break;
      case 'diagram': {
        const order = q.points.map((p, i) => ({ y: p.y, i })).sort((a, b) => a.y - b.y);
        u.push(...red([{ text: order.map((o, k) => `${k + 1}. ${q.answers[o.i] ?? '?'}`).join('     '), font: 'bold' }]));
        break;
      }
      case 'writing':
        u.push(...red(parseInline(q.guidance || '(add marking guidance)')));
        break;
      case 'passage':
        break;
    }
    return u;
  };

  // ------------------------------------------------------------------ assemble
  if (opts.mode === 'student') {
    drawCover();
  } else {
    newPage();
    const h1 = 'ANSWER KEY';
    units.push(blockUnit(30, (yy, out) => txt(out, h1, left, baseline(yy, 30, 20, 'bold'), 'bold', 20, C.answer)));
    units.push(...paraUnits([{ text: meta.title, font: 'bold' }, { text: `   ${[meta.yearGroup, meta.subject, `Total ${fmt(meta.totalMarks)} marks`].filter(Boolean).join(' • ')}`, font: 'body' }], left, contentW, { gap: 2 }));
    units.push(blockUnit(10, (yy, out) => out.push({ t: 'line', x1: left, y1: yy + 6, x2: right, y2: yy + 6, color: C.answer, w: 0.8 })));
  }

  doc.parts.forEach((p, pi) => {
    if (p.title || doc.parts.length > 1) {
      const t = `PART ${LETTERS[pi]}${p.title ? ` — ${p.title.toUpperCase()}` : ''}${meta.showPartMarks ? ` (${fmt(partMarks(p))} MARKS)` : ''}`;
      units.push(...paraUnits([{ text: t, font: 'bold' }], left, contentW, { gap: pi === 0 ? 0 : 22, keepAll: true, color: C.accent }));
    }
    for (const q of p.questions) {
      const number = q.kind === 'passage' ? 0 : ++qn;
      if (q.kind === 'passage') {
        if (opts.mode === 'student') units.push(...(q.title ? paraUnits([{ text: q.title, font: 'bold' }], left, contentW, { gap: 16, keepAll: true }) : []), ...studentQuestion(q, 0));
        continue;
      }
      units.push(...(opts.mode === 'student' ? studentQuestion(q, number) : answerQuestion(q, number)));
    }
  });

  if (opts.mode === 'answers') {
    units.push(...paraUnits([{ text: `Total: ${fmt(doc.parts.reduce((s, p) => s + partMarks(p), 0))} / ${fmt(meta.totalMarks)} marks`, font: 'bold' }], left, contentW, { gap: 20 }));
  }

  if (opts.mode === 'student' && units.length) newPage();
  flowUnits(units);

  // ------------------------------------------------------------------ footers
  const footer = [meta.yearGroup && meta.subject ? `${meta.yearGroup} ${meta.subject}` : meta.yearGroup || meta.subject, meta.examType, meta.teacher]
    .filter(Boolean).join(' • ') + (opts.mode === 'answers' ? ' • Answer key' : '');
  pages.forEach((p, i) => {
    const fy = H - M.bottom / 2 + 3;
    if (!(opts.mode === 'student' && i === 0)) {
      let f = fonts.sanitize('body', footer);
      while (fonts.width('body', f, 7.5) > contentW - 40 && f.length > 10) f = f.slice(0, -2) + '…';
      p.items.push({ t: 'text', x: left, y: fy, text: f, font: 'body', size: 7.5, color: C.muted });
    }
    const n = String(i + 1);
    p.items.push({ t: 'text', x: right - fonts.width('body', n, 10), y: fy, text: n, font: 'body', size: 10, color: C.text });
  });

  for (const p of pages) for (const it of p.items) if (it.t === 'text' && it.font in EXAM_FONTS) it.font = EXAM_FONTS[it.font as keyof typeof EXAM_FONTS];
  return { pages, sectionPages: {} };

  // Pagination with keep-together chains.
  function flowUnits(list: Unit[]) {
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      const atTop = y <= contentTop + 0.01;
      let chainH = u.h;
      for (let j = i; j < list.length - 1 && list[j].keep; j++) chainH += list[j + 1].gap + list[j + 1].h;
      const capacity = bottom - contentTop;
      const gap = atTop ? 0 : u.gap;
      if (!atTop && y + gap + Math.min(chainH, capacity) > bottom) {
        newPage();
      } else {
        y += gap;
      }
      u.draw(y, page.items);
      y += u.h;
    }
  }
}

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Image sources for an exam (data URLs), by draw key. */
export function examImageSources(doc: ExamDocument): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of doc.parts) for (const q of p.questions) if (q.image) out[`img:${q.id}`] = q.image.dataUrl;
  return out;
}

export function dataUrlBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
