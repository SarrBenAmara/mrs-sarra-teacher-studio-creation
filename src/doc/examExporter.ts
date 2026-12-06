import { getBrowserFontSet } from './fonts';
import { EXAM_TEMPLATE, dataUrlBytes, examImageSources, layoutExam, type ExamTemplate } from './examLayout';
import type { ExamDocument, ExamImage } from './examSchema';
import { renderPdf, type PdfAssets } from './pdf';
import { safeFilename } from './exporter';
import { AppError, friendly } from '@/lib/errors';

const cache = new Map<string, Promise<Uint8Array | null>>();
function brand(file: string): Promise<Uint8Array | null> {
  if (!cache.has(file)) {
    cache.set(file, fetch(`${import.meta.env.BASE_URL}brand/${file}`)
      .then(async (r) => (r.ok && (r.headers.get('content-type') ?? '').startsWith('image') ? new Uint8Array(await r.arrayBuffer()) : null))
      .catch(() => null));
  }
  return cache.get(file)!;
}

/** The exam template, with the second (right-hand) logo switched on when public/brand/second-logo.png exists. */
export async function examTemplate(): Promise<ExamTemplate> {
  const second = await brand('second-logo.png');
  return { ...EXAM_TEMPLATE, showSecondLogo: !!second };
}

export async function buildExamPdf(doc: ExamDocument, mode: 'student' | 'answers'): Promise<Blob> {
  try {
    const [fonts, tpl, logo, logo2] = await Promise.all([getBrowserFontSet(), examTemplate(), brand('school-logo.png'), brand('second-logo.png')]);
    const layout = layoutExam(doc, tpl, fonts, { mode });
    const assets: PdfAssets = { logo, logo2 };
    for (const [k, v] of Object.entries(examImageSources(doc))) assets[k] = dataUrlBytes(v);
    const bytes = await renderPdf(layout, fonts, assets, { title: `${doc.meta.title}${mode === 'answers' ? ' — Answer key' : ''}`, author: doc.meta.teacher, subject: doc.meta.subject });
    return new Blob([bytes], { type: 'application/pdf' });
  } catch (e) {
    console.error(e);
    throw new AppError('pdf_failed', friendly('pdf_failed'));
  }
}

export async function downloadExamPdf(doc: ExamDocument, mode: 'student' | 'answers') {
  const blob = await buildExamPdf(doc, mode);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFilename(`${doc.meta.yearGroup} ${doc.meta.title}`)}${mode === 'answers' ? ' - ANSWER KEY' : ''}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function printExamPdf(doc: ExamDocument, mode: 'student' | 'answers') {
  const blob = await buildExamPdf(doc, mode);
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.src = url;
  frame.onload = () => { try { frame.contentWindow?.focus(); frame.contentWindow?.print(); } catch { window.open(url, '_blank'); } };
  document.body.appendChild(frame);
  setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 120_000);
}

/** Compresses an uploaded picture to a data URL (max 1800 px) for storing inside the exam.
 *  Screenshots (PNG) stay PNG so text in them (code, tables) stays sharp. */
export async function compressImage(file: File): Promise<ExamImage> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new AppError('file_failed', 'Please choose a PNG, JPG or WebP picture.', false);
  if (file.size > 15 * 1024 * 1024) throw new AppError('file_failed', 'This picture is larger than 15 MB.', false);
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  let dataUrl = file.type === 'image/png' ? canvas.toDataURL('image/png') : '';
  if (!dataUrl || dataUrl.length > 2_500_000) dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  if (dataUrl.length > 2_800_000) dataUrl = canvas.toDataURL('image/jpeg', 0.7);
  return { dataUrl, width: w, height: h, size: 70, align: 'left', caption: '' };
}
