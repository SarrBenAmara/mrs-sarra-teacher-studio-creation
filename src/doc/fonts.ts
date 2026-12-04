import fontkit from '@pdf-lib/fontkit';

/** Logical font roles used by templates. */
export type FontKey = 'body' | 'bold' | 'italic' | 'heading' | 'title' | 'symbol' | 'symbolBold' | 'examBody' | 'examBold' | 'examItalic';

export const FONT_FILES: Record<FontKey, { file: string; family: string; weight: number; style: 'normal' | 'italic' }> = {
  body: { file: 'Nunito-Regular.ttf', family: 'TS Nunito', weight: 400, style: 'normal' },
  bold: { file: 'Nunito-Bold.ttf', family: 'TS Nunito', weight: 700, style: 'normal' },
  italic: { file: 'Nunito-Italic.ttf', family: 'TS Nunito', weight: 400, style: 'italic' },
  heading: { file: 'Fredoka-SemiBold.ttf', family: 'TS Fredoka', weight: 600, style: 'normal' },
  title: { file: 'Fredoka-Bold.ttf', family: 'TS Fredoka', weight: 700, style: 'normal' },
  // Fallback for science/maths symbols the main fonts lack (Greek, arrows, operators, sub/superscripts).
  symbol: { file: 'DejaVuSans-Symbols.ttf', family: 'TS Symbols', weight: 400, style: 'normal' },
  symbolBold: { file: 'DejaVuSans-Bold-Symbols.ttf', family: 'TS Symbols', weight: 700, style: 'normal' },
  // Exam papers use Carlito (metric-compatible with Calibri, as in Mrs Sarra's Canva exam).
  examBody: { file: 'Carlito-Regular.ttf', family: 'TS Carlito', weight: 400, style: 'normal' },
  examBold: { file: 'Carlito-Bold.ttf', family: 'TS Carlito', weight: 700, style: 'normal' },
  examItalic: { file: 'Carlito-Italic.ttf', family: 'TS Carlito', weight: 400, style: 'italic' }
};

/**
 * OpenType features are disabled identically for measurement, PDF embedding and the SVG preview,
 * so that all three produce exactly the same advance widths (no kerning, no ligatures).
 */
export const FONT_FEATURES = { liga: false, clig: false, dlig: false, calt: false, kern: false, rlig: false } as const;

interface FKFont {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  layout(text: string, features?: Record<string, boolean>): { glyphs: { advanceWidth: number; id: number }[] };
  hasGlyphForCodePoint(cp: number): boolean;
}

export interface LoadedFont {
  key: FontKey;
  bytes: Uint8Array;
  fk: FKFont;
}

export class FontSet {
  private cache = new Map<string, number>();
  constructor(public fonts: Record<FontKey, LoadedFont>) {}

  /** A view of this set where some roles use other fonts (e.g. body → examBody), for measuring. */
  alias(map: Partial<Record<FontKey, FontKey>>): FontSet {
    const f = { ...this.fonts };
    for (const [k, v] of Object.entries(map) as [FontKey, FontKey][]) f[k] = this.fonts[v];
    return new FontSet(f);
  }

  /** Width of `text` in points at `size`. */
  width(key: FontKey, text: string, size: number): number {
    const ck = key + '\u0000' + text;
    let units = this.cache.get(ck);
    if (units === undefined) {
      const f = this.fonts[key].fk;
      const run = f.layout(text, FONT_FEATURES as unknown as Record<string, boolean>);
      units = run.glyphs.reduce((s, g) => s + g.advanceWidth, 0) / f.unitsPerEm;
      if (this.cache.size > 20000) this.cache.clear();
      this.cache.set(ck, units);
    }
    return units * size;
  }

  ascent(key: FontKey, size: number): number {
    const f = this.fonts[key].fk;
    return (f.ascent / f.unitsPerEm) * size;
  }

  /** Positive descent below the baseline, in points. */
  descent(key: FontKey, size: number): number {
    const f = this.fonts[key].fk;
    return (Math.abs(f.descent) / f.unitsPerEm) * size;
  }

  /**
   * Splits text into runs, sending characters the main font lacks (ρ, Δ, →, ≤ …) to the symbol font.
   * Characters no font can draw become "?" so preview and PDF never disagree.
   */
  split(key: FontKey, text: string): { text: string; font: FontKey }[] {
    const main = this.fonts[key].fk;
    const fbKey: FontKey = key === 'bold' || key === 'heading' || key === 'title' ? 'symbolBold' : 'symbol';
    const fb = this.fonts[fbKey].fk;
    const out: { text: string; font: FontKey }[] = [];
    const push = (t: string, f: FontKey) => {
      const last = out[out.length - 1];
      if (last && last.font === f) last.text += t;
      else out.push({ text: t, font: f });
    };
    for (const ch of text.normalize('NFC')) {
      const cp = ch.codePointAt(0)!;
      if (cp === 0x09) push('    ', key);
      else if (cp === 0x0a) push('\n', key);
      else if (cp < 0x20) continue;
      else if (main.hasGlyphForCodePoint(cp)) push(ch, key);
      else if (fb.hasGlyphForCodePoint(cp)) push(ch, fbKey);
      else push(FALLBACKS[ch] ?? '?', key);
    }
    return out;
  }

  /** Replace characters the font cannot draw, so preview and PDF never disagree. */
  sanitize(key: FontKey, text: string): string {
    const f = this.fonts[key].fk;
    let out = '';
    for (const ch of text.normalize('NFC')) {
      const cp = ch.codePointAt(0)!;
      if (cp === 0x09) out += '    ';
      else if (cp < 0x20) continue;
      else if (f.hasGlyphForCodePoint(cp)) out += ch;
      else out += FALLBACKS[ch] ?? '?';
    }
    return out;
  }
}

const FALLBACKS: Record<string, string> = {
  '−': '-', '‐': '-', '‑': '-', ' ': ' ', ' ': ' ', ' ': ' ',
  '→': '->', '←': '<-', '•': '-', '✓': 'v', '✔': 'v', '≤': '<=', '≥': '>='
};

export type ByteLoader = (file: string) => Promise<Uint8Array>;

export async function loadFontSet(load: ByteLoader): Promise<FontSet> {
  const entries = await Promise.all(
    (Object.keys(FONT_FILES) as FontKey[]).map(async (key) => {
      const bytes = await load(FONT_FILES[key].file);
      const fk = fontkit.create(bytes) as unknown as FKFont;
      return [key, { key, bytes, fk }] as const;
    })
  );
  return new FontSet(Object.fromEntries(entries) as Record<FontKey, LoadedFont>);
}

let browserFonts: Promise<FontSet> | null = null;
/** Browser loader: fonts are served from /public/fonts under the app base path. */
export function getBrowserFontSet(): Promise<FontSet> {
  if (!browserFonts) {
    const base = import.meta.env.BASE_URL;
    browserFonts = loadFontSet(async (file) => {
      const res = await fetch(`${base}fonts/${file}`);
      if (!res.ok) throw new Error(`Font ${file} failed to load`);
      return new Uint8Array(await res.arrayBuffer());
    }).catch((e) => {
      browserFonts = null;
      throw e;
    });
  }
  return browserFonts;
}

/** CSS @font-face rules for the SVG preview, using the same TTF files. */
export function fontFaceCss(base: string): string {
  return (Object.keys(FONT_FILES) as FontKey[])
    .map((k) => {
      const f = FONT_FILES[k];
      return `@font-face{font-family:'${f.family}';src:url('${base}fonts/${f.file}') format('truetype');font-weight:${f.weight};font-style:${f.style};font-display:block;}`;
    })
    .join('\n');
}
