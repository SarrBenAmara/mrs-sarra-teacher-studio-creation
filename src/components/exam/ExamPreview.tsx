import { useEffect, useMemo, useState } from 'react';
import { getBrowserFontSet, fontFaceCss, type FontSet } from '@/doc/fonts';
import { examImageSources, layoutExam, type ExamTemplate } from '@/doc/examLayout';
import type { ExamDocument } from '@/doc/examSchema';
import { examTemplate } from '@/doc/examExporter';
import { PageSvg } from '../DocumentPreview';
import { Alert } from '../ui';

let injected = false;

/** Live preview of the student paper or the answer key — same layout as the PDF. */
export function ExamPreview({ doc, mode }: { doc: ExamDocument; mode: 'student' | 'answers' }) {
  const [fonts, setFonts] = useState<FontSet | null>(null);
  const [tpl, setTpl] = useState<ExamTemplate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [debounced, setDebounced] = useState(doc);

  useEffect(() => {
    if (!injected) {
      const s = document.createElement('style');
      s.textContent = fontFaceCss(import.meta.env.BASE_URL);
      document.head.appendChild(s);
      injected = true;
    }
    Promise.all([getBrowserFontSet(), examTemplate()]).then(([f, t]) => { setFonts(f); setTpl(t); }).catch(() => setError('The preview could not load its fonts. Check your connection and reload.'));
  }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(doc), 250); return () => clearTimeout(t); }, [doc]);

  const layout = useMemo(() => {
    if (!fonts || !tpl) return null;
    try { return layoutExam(debounced, tpl, fonts, { mode }); } catch (e) { console.error(e); return null; }
  }, [fonts, tpl, debounced, mode]);
  const images = useMemo(() => examImageSources(debounced), [debounced]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!layout) return <div className="aspect-[1/1.414] w-full animate-pulse rounded-md bg-warm-100 dark:bg-plum-900" />;
  return (
    <div className="space-y-4">
      <p className="text-xs text-plum-500">{layout.pages.length} page{layout.pages.length === 1 ? '' : 's'} · A4 · identical to the PDF</p>
      {layout.pages.map((p) => <PageSvg key={p.index} page={p} images={images} />)}
    </div>
  );
}
