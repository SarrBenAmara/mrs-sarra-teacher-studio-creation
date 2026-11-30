/**
 * Client-side extraction of teaching resources for "Generate from Teaching Resources".
 * PDF → text per page (page numbers preserved for citations), Word → text, images → sent to the
 * multimodal model as images. Extracted text is treated as untrusted reference data server-side.
 */
import type { ResourcePayload } from './ai';
import { AppError } from './errors';

export const ACCEPTED = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp';
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface ExtractedResource extends ResourcePayload {
  size: number;
  summary: string;
}

async function pdfPages(file: File): Promise<{ page: number; text: string }[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: { page: number; text: string }[] = [];
  const max = Math.min(doc.numPages, 120);
  for (let i = 1; i <= max; i++) {
    const p = await doc.getPage(i);
    const tc = await p.getTextContent();
    const text = tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').trim();
    if (text) pages.push({ page: i, text });
  }
  return pages;
}

function toBase64(buf: ArrayBuffer): string {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function extractResource(file: File): Promise<ExtractedResource> {
  if (file.size > MAX_BYTES) throw new AppError('file_failed', `${file.name} is larger than 20 MB.`, false);
  const name = file.name.slice(0, 200);
  const lower = name.toLowerCase();
  try {
    if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
      const pages = await pdfPages(file);
      if (!pages.length) throw new AppError('file_failed', `${name} has no selectable text (it may be a scan). Upload page screenshots instead.`, false);
      return { name, kind: 'text', pages, size: file.size, summary: `${pages.length} pages of text` };
    }
    if (lower.endsWith('.docx')) {
      const mammoth = await import('mammoth');
      const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      if (!value.trim()) throw new AppError('file_failed', `${name} contains no text.`, false);
      return { name, kind: 'text', pages: [{ page: null, text: value }], size: file.size, summary: `${value.length.toLocaleString()} characters` };
    }
    if (lower.endsWith('.txt') || lower.endsWith('.md')) {
      const text = await file.text();
      return { name, kind: 'text', pages: [{ page: null, text }], size: file.size, summary: `${text.length.toLocaleString()} characters` };
    }
    if (/\.(png|jpe?g|webp)$/.test(lower)) {
      if (file.size > MAX_IMAGE_BYTES) throw new AppError('file_failed', `${name} is larger than 4 MB. Please crop or compress it.`, false);
      const mimeType = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return { name, kind: 'image', mimeType, data: toBase64(await file.arrayBuffer()), size: file.size, summary: 'image' };
    }
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError('file_failed', `${name} could not be read (${(e as Error).message}).`, false);
  }
  throw new AppError('file_failed', `${name}: unsupported file type.`, false);
}
