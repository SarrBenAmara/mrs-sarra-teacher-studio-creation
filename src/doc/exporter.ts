import { getBrowserFontSet } from './fonts';
import { layoutLesson } from './layout';
import type { LessonDocument } from './lessonSchema';
import { renderPdf } from './pdf';
import type { TemplateConfig } from './template';
import { AppError, friendly } from '@/lib/errors';

const imageCache = new Map<string, Promise<Uint8Array>>();
function brandImage(file: string): Promise<Uint8Array> {
  if (!imageCache.has(file)) {
    imageCache.set(file, fetch(`${import.meta.env.BASE_URL}brand/${file}`).then(async (r) => {
      if (!r.ok) throw new Error(`${file} missing`);
      return new Uint8Array(await r.arrayBuffer());
    }));
  }
  return imageCache.get(file)!;
}

export async function buildPdf(doc: LessonDocument, tpl: TemplateConfig): Promise<Blob> {
  try {
    const fonts = await getBrowserFontSet();
    const layout = layoutLesson(doc, tpl, fonts);
    const bytes = await renderPdf(layout, fonts, { persona: await brandImage('persona-512.png'), logo: await brandImage('school-logo.png') }, { title: doc.meta.title, author: doc.meta.teacher, subject: doc.meta.subject });
    return new Blob([bytes], { type: 'application/pdf' });
  } catch (e) {
    console.error(e);
    throw new AppError('pdf_failed', friendly('pdf_failed'));
  }
}

export function safeFilename(s: string) {
  return (s || 'lesson-plan').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'lesson-plan';
}

export async function downloadPdf(doc: LessonDocument, tpl: TemplateConfig) {
  const blob = await buildPdf(doc, tpl);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFilename(doc.meta.title)}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Prints the real PDF (same output as the download) through a hidden frame. */
export async function printPdf(doc: LessonDocument, tpl: TemplateConfig) {
  const blob = await buildPdf(doc, tpl);
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, '_blank');
    }
  };
  document.body.appendChild(frame);
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 120_000);
}
