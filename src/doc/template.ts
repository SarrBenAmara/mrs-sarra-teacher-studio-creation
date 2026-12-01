/**
 * Template configuration. A template controls presentation only; content comes from the AI/editor.
 * "classic-lesson-plan" recreates the visual language of Mrs Sarra's Canva lesson-plan design:
 * a navy frame, a large rounded "LESSON PLAN" title, a label/value information grid repeated on
 * every page, navy rounded section bars with white capitals, and light-grey rounded content panels.
 */
export interface TemplateConfig {
  engineKey: 'classic-lesson-plan';
  name: string;
  page: { size: 'A4'; orientation: 'portrait' | 'landscape' };
  /** Outer coloured frame thickness (pt). 0 disables the frame. */
  frame: number;
  /** Inner margins inside the frame (pt). */
  margins: { top: number; right: number; bottom: number; left: number };
  colors: {
    frame: string; page: string; primary: string; onPrimary: string; panel: string; text: string;
    muted: string; accent: string; valueBox: string;
  };
  typography: {
    titleSize: number; headingSize: number; bodySize: number; lineHeight: number;
    labelSize: number; valueSize: number; footerSize: number;
  };
  header: {
    title: string;
    /** Info grid pairs, two per row. Keys refer to LessonMeta fields. */
    fields: { label: string; key: 'subject' | 'date' | 'topic' | 'yearGroup' | 'teacher' | 'curriculum' | 'unit' | 'school' | 'lessonType' | 'duration' }[];
    repeat: 'full' | 'compact';
    leftImage: 'persona' | 'none' | 'logo';
    rightImage: 'persona' | 'none' | 'logo';
    /** Width ÷ height of the school logo image (public/brand/school-logo.png). */
    logoAspect: number;
  };
  sections: { gap: number; panelPadding: number; radius: number; barHeight: number; uppercaseHeadings: boolean };
  footer: { show: boolean; text: 'topic' | 'title' | 'none' };
  objectiveBullet: 'target' | 'dot';
}

export const CLASSIC_TEMPLATE: TemplateConfig = {
  engineKey: 'classic-lesson-plan',
  name: 'Classic Lesson Plan (Canva original)',
  page: { size: 'A4', orientation: 'portrait' },
  frame: 16,
  margins: { top: 18, right: 22, bottom: 30, left: 22 },
  colors: {
    frame: '#1F3A6E',
    page: '#FFFFFF',
    primary: '#1F3A6E',
    onPrimary: '#FFFFFF',
    panel: '#E6E6E9',
    text: '#1E1E24',
    muted: '#5B5B66',
    accent: '#E2483D',
    valueBox: '#E6E6E9'
  },
  typography: { titleSize: 34, headingSize: 10.5, bodySize: 10, lineHeight: 1.45, labelSize: 9, valueSize: 9, footerSize: 7.5 },
  header: {
    title: 'LESSON PLAN',
    fields: [
      { label: 'SUBJECT', key: 'subject' },
      { label: 'DATE', key: 'date' },
      { label: 'TOPIC', key: 'topic' },
      { label: 'SECTION', key: 'yearGroup' }
    ],
    repeat: 'full',
    leftImage: 'logo',
    rightImage: 'persona',
    logoAspect: 2.466
  },
  sections: { gap: 10, panelPadding: 10, radius: 8, barHeight: 20, uppercaseHeadings: true },
  footer: { show: true, text: 'topic' },
  objectiveBullet: 'target'
};

/** Merge stored (possibly partial / older) config over the defaults. */
export function resolveTemplate(stored?: Partial<TemplateConfig> | null): TemplateConfig {
  if (!stored) return CLASSIC_TEMPLATE;
  const d = CLASSIC_TEMPLATE;
  return {
    ...d,
    ...stored,
    engineKey: 'classic-lesson-plan',
    page: { ...d.page, ...(stored.page ?? {}) },
    margins: { ...d.margins, ...(stored.margins ?? {}) },
    colors: { ...d.colors, ...(stored.colors ?? {}) },
    typography: {
      ...d.typography,
      ...(stored.typography ?? {}),
      // Never allow body text below 9pt: content flows to new pages instead of shrinking.
      bodySize: Math.max(9, stored.typography?.bodySize ?? d.typography.bodySize)
    },
    header: { ...d.header, ...(stored.header ?? {}) },
    sections: { ...d.sections, ...(stored.sections ?? {}) },
    footer: { ...d.footer, ...(stored.footer ?? {}) }
  };
}
