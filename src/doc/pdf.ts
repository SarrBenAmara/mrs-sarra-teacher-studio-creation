/**
 * PDF exporter: draws the exact LayoutResult produced by layout.ts.
 * Text is real, selectable text with embedded TrueType fonts (no screenshots).
 */
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { FONT_FEATURES, type FontKey, type FontSet } from './fonts';
import type { DrawItem, LayoutResult } from './layout';

/** Image bytes by draw key ('persona', 'logo', 'logo2', 'img:<id>'). */
export type PdfAssets = Record<string, Uint8Array | null | undefined>;

function hex(c: string) {
  const v = c.replace('#', '');
  const n = parseInt(v.length === 3 ? v.split('').map((x) => x + x).join('') : v, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  if (rr === 0) return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  return [
    `M ${x + rr} ${y}`, `H ${x + w - rr}`, `Q ${x + w} ${y} ${x + w} ${y + rr}`, `V ${y + h - rr}`,
    `Q ${x + w} ${y + h} ${x + w - rr} ${y + h}`, `H ${x + rr}`, `Q ${x} ${y + h} ${x} ${y + h - rr}`,
    `V ${y + rr}`, `Q ${x} ${y} ${x + rr} ${y}`, 'Z'
  ].join(' ');
}

async function embedImage(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage> {
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
  return isPng ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);
}

export async function renderPdf(
  layout: LayoutResult,
  fonts: FontSet,
  assets: PdfAssets,
  info: { title: string; author?: string; subject?: string }
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(info.title);
  if (info.author) pdf.setAuthor(info.author);
  if (info.subject) pdf.setSubject(info.subject);
  pdf.setCreator('Mrs Sarra — Teacher Studio');
  pdf.setProducer('Teacher Studio document engine');

  const embedded = {} as Record<FontKey, PDFFont>;
  const usedFonts = new Set(layout.pages.flatMap((p) => p.items.filter((i) => i.t === 'text').map((i) => (i as { font: FontKey }).font)));
  for (const key of usedFonts) {
    embedded[key] = await pdf.embedFont(fonts.fonts[key].bytes, {
      subset: false,
      features: FONT_FEATURES as unknown as Record<string, boolean>
    });
  }
  const images: Record<string, PDFImage> = {};
  const used = new Set(layout.pages.flatMap((p) => p.items.filter((i) => i.t === 'image').map((i) => (i as { key: string }).key)));
  for (const key of used) {
    const bytes = assets[key];
    if (bytes) images[key] = await embedImage(pdf, bytes);
  }

  for (const p of layout.pages) {
    const page = pdf.addPage([p.width, p.height]);
    for (const it of p.items) drawItem(page, it, p.height, embedded, images);
  }
  return pdf.save();
}

function drawItem(
  page: PDFPage, it: DrawItem, H: number, fonts: Record<FontKey, PDFFont>, images: Record<string, PDFImage>
) {
  switch (it.t) {
    case 'rect':
      page.drawSvgPath(roundedRectPath(it.x, it.y, it.w, it.h, it.r), {
        x: 0, y: H,
        color: it.fill ? hex(it.fill) : undefined,
        borderColor: it.stroke ? hex(it.stroke) : undefined,
        borderWidth: it.stroke ? it.sw ?? 0.5 : 0
      });
      break;
    case 'circle':
      page.drawCircle({
        x: it.cx, y: H - it.cy, size: it.r,
        color: it.fill ? hex(it.fill) : undefined,
        borderColor: it.stroke ? hex(it.stroke) : undefined,
        borderWidth: it.stroke ? it.sw ?? 0.5 : 0
      });
      break;
    case 'text':
      page.drawText(it.text, { x: it.x, y: H - it.y, size: it.size, font: fonts[it.font], color: hex(it.color) });
      break;
    case 'line':
      page.drawLine({
        start: { x: it.x1, y: H - it.y1 }, end: { x: it.x2, y: H - it.y2 },
        thickness: it.w, color: hex(it.color), dashArray: it.dash
      });
      break;
    case 'image': {
      const img = images[it.key];
      if (img) page.drawImage(img, { x: it.x, y: H - it.y - it.h, width: it.w, height: it.h });
      break;
    }
  }
}
