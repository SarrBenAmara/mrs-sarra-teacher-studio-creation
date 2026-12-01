import { ZoomIn, ZoomOut } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { fontFaceCss, FONT_FILES, getBrowserFontSet, type FontSet } from '@/doc/fonts';
import { layoutLesson, type DrawItem, type LayoutResult, type PageLayout } from '@/doc/layout';
import type { LessonDocument } from '@/doc/lessonSchema';
import type { TemplateConfig } from '@/doc/template';
import { Alert } from './ui';

const IMG: Record<string, string> = {
  persona: `${import.meta.env.BASE_URL}brand/persona-256.png`,
  logo: `${import.meta.env.BASE_URL}brand/school-logo.png`,
  logo2: `${import.meta.env.BASE_URL}brand/second-logo.png`
};

/** Pictures stored inside a document (exam diagrams), by draw key. */
export type ImageSources = Record<string, string>;

let styleInjected = false;
function injectFontFaces() {
  if (styleInjected) return;
  const s = document.createElement('style');
  s.textContent = fontFaceCss(import.meta.env.BASE_URL);
  document.head.appendChild(s);
  styleInjected = true;
}

/** Renders one page from the shared layout — identical coordinates to the PDF exporter. */
export const PageSvg = memo(function PageSvg({ page, id, images }: { page: PageLayout; id?: string; images?: ImageSources }) {
  return (
    <svg id={id} viewBox={`0 0 ${page.width} ${page.height}`} className="doc-svg h-auto w-full rounded-md bg-white shadow-card" role="img" aria-label={`Page ${page.index + 1}`}>
      {page.items.map((it, i) => <Item key={i} it={it} images={images} />)}
    </svg>
  );
});

function rectPath(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M ${x + rr} ${y} H ${x + w - rr} Q ${x + w} ${y} ${x + w} ${y + rr} V ${y + h - rr} Q ${x + w} ${y + h} ${x + w - rr} ${y + h} H ${x + rr} Q ${x} ${y + h} ${x} ${y + h - rr} V ${y + rr} Q ${x} ${y} ${x + rr} ${y} Z`;
}

function Item({ it, images }: { it: DrawItem; images?: ImageSources }) {
  switch (it.t) {
    case 'rect':
      return <path d={rectPath(it.x, it.y, it.w, it.h, it.r)} fill={it.fill ?? 'none'} stroke={it.stroke} strokeWidth={it.stroke ? it.sw ?? 0.5 : 0} />;
    case 'circle':
      return <circle cx={it.cx} cy={it.cy} r={it.r} fill={it.fill ?? 'none'} stroke={it.stroke} strokeWidth={it.stroke ? it.sw ?? 0.5 : 0} />;
    case 'image': {
      const href = images?.[it.key] ?? IMG[it.key];
      return href ? <image href={href} x={it.x} y={it.y} width={it.w} height={it.h} preserveAspectRatio="none" /> : null;
    }
    case 'line':
      return <line x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} stroke={it.color} strokeWidth={it.w} strokeDasharray={it.dash?.join(' ')} />;
    case 'text': {
      const f = FONT_FILES[it.font];
      return (
        <text x={it.x} y={it.y} fontFamily={`'${f.family}'`} fontWeight={f.weight} fontStyle={f.style} fontSize={it.size} fill={it.color} xmlSpace="preserve">
          {it.text}
        </text>
      );
    }
  }
}

export function useLayout(doc: LessonDocument | null, tpl: TemplateConfig) {
  const [fonts, setFonts] = useState<FontSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [debounced, setDebounced] = useState(doc);

  useEffect(() => {
    injectFontFaces();
    getBrowserFontSet().then(setFonts).catch(() => setError('Document fonts could not be loaded. Check your connection and reload.'));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(doc), 200);
    return () => clearTimeout(t);
  }, [doc]);

  const layout = useMemo<LayoutResult | null>(() => {
    if (!fonts || !debounced) return null;
    try {
      return layoutLesson(debounced, tpl, fonts);
    } catch (e) {
      console.error(e);
      return null;
    }
  }, [fonts, debounced, tpl]);
  return { layout, error, ready: !!fonts };
}

export function DocumentPreview({ doc, tpl, focusSectionId }: { doc: LessonDocument; tpl: TemplateConfig; focusSectionId?: string | null }) {
  const { layout, error } = useLayout(doc, tpl);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!focusSectionId || !layout) return;
    const p = layout.sectionPages[focusSectionId]?.[0];
    if (p != null) document.getElementById(`page-${p}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [focusSectionId, layout]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!layout) return <div className="aspect-[1/1.414] w-full animate-pulse rounded-md bg-warm-100 dark:bg-plum-900" />;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs text-plum-600 shadow-sm dark:bg-plum-900 dark:text-plum-200">
        <span>{layout.pages.length} page{layout.pages.length === 1 ? '' : 's'} · A4 · preview matches the PDF exactly</span>
        <span className="flex items-center gap-1">
          <button onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))} aria-label="Zoom out" className="rounded p-1 hover:bg-plum-50 dark:hover:bg-plum-800"><ZoomOut className="h-4 w-4" /></button>
          <span className="w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(2, z + 0.2))} aria-label="Zoom in" className="rounded p-1 hover:bg-plum-50 dark:hover:bg-plum-800"><ZoomIn className="h-4 w-4" /></button>
        </span>
      </div>
      <div className="overflow-x-auto">
        <div className="mx-auto space-y-4" style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 100}%` : undefined }}>
          {layout.pages.map((p) => (
            <div key={p.index} id={`page-${p.index}`} className="scroll-mt-28">
              <PageSvg page={p} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
