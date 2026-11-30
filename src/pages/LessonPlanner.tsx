import { ArrowDown, ArrowUp, CalendarCheck, ChevronDown, FileUp, Merge, Sparkles, Trash2, Upload, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '@/components/AppShell';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, Combo, Field, Input, PageHeader, Select, Textarea } from '@/components/ui';
import { SECTION_KINDS, type LessonDocument, type SectionKind } from '@/doc/lessonSchema';
import { markupToBlocks, splitIntoSections, type DraftSection } from '@/doc/markup';
import { ai, type LessonFields } from '@/lib/ai';
import { documents, templates } from '@/lib/db';
import { clearDraft, loadDraft, saveDraft } from '@/lib/drafts';
import { AppError, toAppError } from '@/lib/errors';
import { ACCEPTED, extractResource, type ExtractedResource } from '@/lib/extract';

type Mode = 'generate' | 'format' | 'resources';

const SUBJECTS = ['English', 'Science', 'Mathematics', 'ICT', 'Robotics and AI', 'French', 'Arabic', 'History', 'Geography', 'Art'];
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13', 'Grade 7', 'Grade 8', 'Grade 9'];
const CURRICULA = ['Cambridge Lower Secondary', 'Cambridge IGCSE', 'Cambridge Global English', 'Tunisian curriculum', 'National Curriculum (England)'];
const LESSON_TYPES = ['Introduction of new content', 'Vocabulary consolidation', 'Reading comprehension', 'Writing workshop', 'Grammar practice', 'Revision', 'Practical / investigation', 'Assessment'];
const LEVELS = ['Mixed ability', 'Foundation', 'Core', 'Extended / advanced'];
const DETAIL = ['Concise', 'Standard', 'Detailed', 'Very detailed (substitute-ready)'];

export const kindLabel = (k: string) => k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

interface FormState extends LessonFields { prompt: string }
const EMPTY: FormState = { prompt: '', durationMinutes: null, sessions: null };

export default function LessonPlanner() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) || 'generate');
  const { profile } = useApp();
  const [form, setForm] = useState<FormState>(() => loadDraft<FormState>('planner')?.value ?? EMPTY);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => { saveDraft('planner', form); }, [form]);
  useEffect(() => { templates.ensureDefaults().then((t) => setTemplateId(t.find((x) => x.is_default)?.id ?? t[0]?.id ?? null)).catch(() => {}); }, []);
  useEffect(() => {
    if (profile && !form.teacher) setForm((f) => ({ ...f, teacher: profile.full_name || profile.display_name, school: f.school || profile.school || '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const fields = (): LessonFields => { const { prompt: _p, ...rest } = form; void _p; return rest; };

  // ------------------------------------------------------------ resources
  const [files, setFiles] = useState<ExtractedResource[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    setExtracting(true);
    const errs: string[] = [];
    for (const f of Array.from(list).slice(0, 10 - files.length)) {
      try {
        const r = await extractResource(f);
        setFiles((prev) => [...prev, r]);
      } catch (e) {
        errs.push(toAppError(e, 'file_failed').message);
      }
    }
    setFileErrors(errs);
    setExtracting(false);
  };

  const generate = async () => {
    setError(null);
    if (mode === 'generate' && form.prompt.trim().length < 10) return setError(new AppError('missing_prompt', 'Please describe the lesson you need (at least a sentence).', false));
    if (mode === 'resources' && files.length === 0) return setError(new AppError('missing_prompt', 'Please attach at least one teaching resource.', false));
    setBusy(true);
    try {
      const res = await ai.generateLesson({
        mode: mode === 'resources' ? 'resources' : 'generate',
        prompt: form.prompt.trim() || 'Create a complete lesson plan from the attached resources.',
        fields: fields(),
        templateId,
        resources: mode === 'resources' ? files.map(({ size: _s, summary: _m, ...r }) => r) : undefined
      });
      if (!res.documentId) throw new AppError('save_failed', 'The lesson was generated but not saved.');
      clearDraft('planner');
      nav(`/documents/${res.documentId}`, { state: { justGenerated: { warnings: res.warnings, applied: res.applied, model: res.model } } });
    } catch (e) {
      setError(toAppError(e));
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Mode; label: string; icon: typeof Sparkles; hint: string }[] = [
    { id: 'generate', label: 'AI Generate', icon: Sparkles, hint: 'Describe the lesson in your own words.' },
    { id: 'format', label: 'Format My Content', icon: Wand2, hint: 'Paste a finished plan — no AI used, nothing rewritten.' },
    { id: 'resources', label: 'From Resources', icon: FileUp, hint: 'Ground the plan in textbooks, notes or screenshots.' }
  ];

  return (
    <div className="fade-in">
      <PageHeader icon={<CalendarCheck className="h-6 w-6" />} title="Lesson Planner" subtitle="Create professional, ready-to-print lesson plans." />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={mode === t.id} onClick={() => { setMode(t.id); setError(null); }}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${mode === t.id ? 'bg-plum-700 text-white shadow' : 'bg-white text-plum-700 ring-1 ring-plum-200 hover:bg-plum-50 dark:bg-plum-900 dark:text-plum-100 dark:ring-plum-700'}`}>
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>
      <p className="-mt-3 mb-5 text-sm text-plum-500 dark:text-plum-300">{tabs.find((t) => t.id === mode)!.hint}</p>

      {mode === 'format' ? (
        <FormatExisting form={form} set={set} templateId={templateId} />
      ) : busy ? (
        <Card><PersonaLoader label={mode === 'resources' ? 'Reading your resources and planning…' : 'Planning your lesson with your saved preferences…'} /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {error && <Alert tone="error" title="Generation failed" onClose={() => setError(null)} action={error.retryable ? <Button size="sm" variant="secondary" onClick={generate}>Retry</Button> : undefined}>{error.message}{'\n'}Your request has been kept.</Alert>}
            {mode === 'resources' && (
              <Card title="Teaching resources" icon={<Upload className="h-5 w-5" />}>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                  onClick={() => fileInput.current?.click()}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-plum-200 p-6 text-center hover:bg-plum-50 dark:border-plum-700 dark:hover:bg-plum-900"
                >
                  <FileUp className="mx-auto mb-2 h-8 w-8 text-plum-400" />
                  <p className="font-bold text-plum-800 dark:text-plum-100">Drop files or click to upload</p>
                  <p className="text-xs text-plum-500">PDF textbooks, Word documents, text notes, screenshots (PNG/JPG, max 4 MB). Up to 10 files.</p>
                  <input ref={fileInput} type="file" multiple accept={ACCEPTED} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                </div>
                {extracting && <p className="mt-3 text-sm text-plum-500">Extracting text…</p>}
                {fileErrors.map((m) => <div key={m} className="mt-2"><Alert tone="warning">{m}</Alert></div>)}
                {files.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {files.map((f, i) => (
                      <li key={i} className="flex items-center gap-2 rounded-xl bg-lavender-50 px-3 py-2 text-sm dark:bg-plum-800">
                        <FileUp className="h-4 w-4 text-plum-500" /><span className="min-w-0 flex-1 truncate font-bold">{f.name}</span><Badge tone="grey">{f.summary}</Badge>
                        <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}><X className="h-4 w-4" /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-plum-500">Files are processed for this request only and treated strictly as reference material. Page numbers come from the files; anything the AI cannot verify is flagged.</p>
              </Card>
            )}
            <Card>
              <Field label={mode === 'resources' ? 'What should the lesson focus on? (optional)' : 'Lesson request'}>
                <Textarea rows={6} value={form.prompt} onChange={(e) => set('prompt', e.target.value)}
                  placeholder="e.g. Prepare a detailed 90-minute Year 9 English lesson about tourism vocabulary and reading comprehension. Students will complete Workbook pages 40–41 and Learner's Book pages 58–59. Include differentiation, learning objectives, timed activities and homework." />
              </Field>
              <p className="mt-2 text-xs text-plum-500">The prompt alone is enough — the fields are optional and take priority over saved preferences.</p>
            </Card>
            <Card>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Subject"><Combo listId="subjects" options={SUBJECTS} value={form.subject ?? ''} onChange={(e) => set('subject', e.target.value)} /></Field>
                <Field label="Class / year group"><Combo listId="years" options={YEARS} value={form.yearGroup ?? ''} onChange={(e) => set('yearGroup', e.target.value)} /></Field>
                <Field label="Duration (minutes)"><Combo listId="durations" options={['40', '45', '50', '55', '60', '90', '120']} inputMode="numeric" value={form.durationMinutes ?? ''} onChange={(e) => set('durationMinutes', e.target.value ? Math.max(1, Math.min(1200, parseInt(e.target.value) || 0)) || null : null)} /></Field>
                <Field label="Level of detail"><Select value={form.detailLevel ?? ''} onChange={(e) => set('detailLevel', e.target.value)}><option value="">Default</option>{DETAIL.map((d) => <option key={d}>{d}</option>)}</Select></Field>
              </div>
              <button onClick={() => setMore(!more)} className="mt-4 flex items-center gap-1 text-sm font-bold text-plum-600 dark:text-plum-300">
                <ChevronDown className={`h-4 w-4 transition ${more ? 'rotate-180' : ''}`} /> {more ? 'Fewer details' : 'More details'}
              </button>
              {more && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Date"><Input value={form.date ?? ''} onChange={(e) => set('date', e.target.value)} placeholder="e.g. 4 November 2026" /></Field>
                  <Field label="Teacher"><Input value={form.teacher ?? ''} onChange={(e) => set('teacher', e.target.value)} /></Field>
                  <Field label="School (optional)"><Input value={form.school ?? ''} onChange={(e) => set('school', e.target.value)} /></Field>
                  <Field label="Curriculum"><Combo listId="curricula" options={CURRICULA} value={form.curriculum ?? ''} onChange={(e) => set('curriculum', e.target.value)} /></Field>
                  <Field label="Unit"><Input value={form.unit ?? ''} onChange={(e) => set('unit', e.target.value)} /></Field>
                  <Field label="Topic"><Input value={form.topic ?? ''} onChange={(e) => set('topic', e.target.value)} /></Field>
                  <Field label="Lesson title"><Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} /></Field>
                  <Field label="Number of sessions"><Input type="number" min={1} max={20} value={form.sessions ?? ''} onChange={(e) => set('sessions', e.target.value ? Number(e.target.value) : null)} /></Field>
                  <Field label="Lesson type"><Combo listId="types" options={LESSON_TYPES} value={form.lessonType ?? ''} onChange={(e) => set('lessonType', e.target.value)} /></Field>
                  <Field label="Student academic level"><Combo listId="levels" options={LEVELS} value={form.academicLevel ?? ''} onChange={(e) => set('academicLevel', e.target.value)} /></Field>
                  <Field label="Differentiation requirements" className="sm:col-span-2"><Input value={form.differentiation ?? ''} onChange={(e) => set('differentiation', e.target.value)} /></Field>
                  <Field label="Special educational needs" hint="Describe needs generally — never include student names." className="sm:col-span-2 lg:col-span-1"><Input value={form.sen ?? ''} onChange={(e) => set('sen', e.target.value)} /></Field>
                  <Field label="Available classroom resources" className="sm:col-span-2"><Input value={form.resourcesAvailable ?? ''} onChange={(e) => set('resourcesAvailable', e.target.value)} /></Field>
                  <Field label="Homework requirements"><Input value={form.homework ?? ''} onChange={(e) => set('homework', e.target.value)} /></Field>
                  <Field label="Additional instructions" className="sm:col-span-2 lg:col-span-3"><Textarea rows={2} value={form.additional ?? ''} onChange={(e) => set('additional', e.target.value)} /></Field>
                </div>
              )}
            </Card>
          </div>
          <aside className="space-y-4">
            <Card>
              <Button onClick={generate} className="w-full py-3" icon={<Sparkles className="h-4 w-4" />}>Generate lesson plan</Button>
              <ul className="mt-4 space-y-2 text-xs text-plum-600 dark:text-plum-300">
                <li>✓ Applies your saved AI Training Centre rules automatically</li>
                <li>✓ Uses your approved examples as a style guide</li>
                <li>✓ Checks timings add up to the lesson duration</li>
                <li>✓ Never invents page numbers — unverified items are flagged</li>
                <li>✓ Saved to your Document Library as a draft</li>
              </ul>
            </Card>
            <Button variant="ghost" size="sm" onClick={() => { setForm(EMPTY); clearDraft('planner'); setFiles([]); }}>Clear form</Button>
          </aside>
        </div>
      )}
    </div>
  );
}

// ================================================================== Mode B
function FormatExisting({ form, set, templateId }: { form: FormState; set: <K extends keyof FormState>(k: K, v: FormState[K]) => void; templateId: string | null }) {
  const [raw, setRaw] = useState(() => loadDraft<string>('format.raw')?.value ?? '');
  const [sections, setSections] = useState<DraftSection[] | null>(() => loadDraft<DraftSection[]>('format.sections')?.value ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => { saveDraft('format.raw', raw); }, [raw]);
  useEffect(() => { if (sections) saveDraft('format.sections', sections); }, [sections]);

  const total = useMemo(() => (sections ?? []).reduce((a, s) => a + (s.durationMinutes ?? 0), 0), [sections]);
  const upd = (i: number, patch: Partial<DraftSection>) => setSections((s) => s!.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setSections((s) => {
    const a = [...s!]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a;
  });
  const mergeUp = (i: number) => setSections((s) => {
    const a = [...s!]; a[i - 1] = { ...a[i - 1], body: `${a[i - 1].body}\n\n${a[i].title}\n${a[i].body}`.trim() }; a.splice(i, 1); return a;
  });

  const create = async () => {
    if (!sections?.length) return;
    setSaving(true);
    setError(null);
    try {
      const doc: LessonDocument = {
        schemaVersion: 1, docType: 'lesson_plan',
        meta: {
          title: form.title || sections.find((s) => s.kind === 'lesson_title')?.body.split('\n')[0] || form.topic || 'Lesson plan',
          subject: form.subject ?? '', yearGroup: form.yearGroup ?? '', date: form.date ?? '', teacher: form.teacher ?? '',
          school: form.school ?? '', curriculum: form.curriculum ?? '', unit: form.unit ?? '', topic: form.topic ?? '',
          durationMinutes: form.durationMinutes ?? null, sessions: form.sessions ?? null, lessonType: form.lessonType ?? ''
        },
        sections: sections.map((s, i) => {
          const blocks = markupToBlocks(s.body, s.kind);
          return { id: `sec-${i + 1}`, kind: s.kind, title: s.title, durationMinutes: s.durationMinutes, blocks: blocks.length ? blocks : [{ type: 'paragraph' as const, text: '—' }] };
        }),
        verificationNotes: []
      };
      const id = await documents.create(doc, { template_id: templateId });
      clearDraft('format.raw'); clearDraft('format.sections');
      nav(`/documents/${id}`);
    } catch (e) {
      setError(toAppError(e, 'save_failed').message);
    } finally {
      setSaving(false);
    }
  };

  if (!sections) {
    return (
      <div className="space-y-5">
        <Card>
          <Field label="Paste your complete lesson plan" hint="Headings such as “Learning objectives”, “Homework”, “# Introduction” or lines in CAPITALS start new sections. Bullets, numbered lists and | tables | are recognised. Nothing is summarised or removed.">
            <Textarea rows={16} value={raw} onChange={(e) => setRaw(e.target.value)} className="font-mono text-xs" />
          </Field>
          <div className="mt-4 flex justify-end"><Button disabled={raw.trim().length < 20} onClick={() => setSections(splitIntoSections(raw))} icon={<Wand2 className="h-4 w-4" />}>Detect sections</Button></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      <Card title="Document details">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Lesson title"><Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} /></Field>
          <Field label="Subject"><Combo listId="subjects-b" options={SUBJECTS} value={form.subject ?? ''} onChange={(e) => set('subject', e.target.value)} /></Field>
          <Field label="Class / year group"><Combo listId="years-b" options={YEARS} value={form.yearGroup ?? ''} onChange={(e) => set('yearGroup', e.target.value)} /></Field>
          <Field label="Date"><Input value={form.date ?? ''} onChange={(e) => set('date', e.target.value)} /></Field>
          <Field label="Topic" className="sm:col-span-2"><Input value={form.topic ?? ''} onChange={(e) => set('topic', e.target.value)} /></Field>
          <Field label="Teacher"><Input value={form.teacher ?? ''} onChange={(e) => set('teacher', e.target.value)} /></Field>
          <Field label="Duration (minutes)"><Input type="number" value={form.durationMinutes ?? ''} onChange={(e) => set('durationMinutes', e.target.value ? Number(e.target.value) : null)} /></Field>
        </div>
        {form.durationMinutes && total > 0 && total !== form.durationMinutes && <div className="mt-3"><Alert tone="warning">Timed sections add up to {total} minutes, but the lesson is {form.durationMinutes} minutes.</Alert></div>}
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-plum-600 dark:text-plum-300">{sections.length} sections detected. Check each one is assigned correctly.</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setSections(null)}>Back to text</Button>
          <Button variant="secondary" onClick={() => setSections([...sections, { id: `n${Date.now()}`, title: 'New section', kind: 'custom', durationMinutes: null, body: '' }])}>Add section</Button>
          <Button onClick={create} loading={saving}>Create document</Button>
        </div>
      </div>
      {sections.map((s, i) => (
        <Card key={s.id}>
          <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_200px_110px_auto]">
            <Input value={s.title} onChange={(e) => upd(i, { title: e.target.value })} aria-label="Section title" className="font-bold" />
            <Select value={s.kind} onChange={(e) => upd(i, { kind: e.target.value as SectionKind })} aria-label="Section type">
              {SECTION_KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
            </Select>
            <Input type="number" placeholder="Minutes" value={s.durationMinutes ?? ''} onChange={(e) => upd(i, { durationMinutes: e.target.value ? Number(e.target.value) : null })} aria-label="Duration in minutes" />
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
              {i > 0 && <Button size="sm" variant="ghost" onClick={() => mergeUp(i)} title="Merge into previous section" aria-label="Merge into previous"><Merge className="h-4 w-4" /></Button>}
              <Button size="sm" variant="ghost" onClick={() => setSections(sections.filter((_, j) => j !== i))} aria-label="Delete section"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
          <Textarea rows={Math.min(14, Math.max(3, s.body.split('\n').length + 1))} value={s.body} onChange={(e) => upd(i, { body: e.target.value })} className="font-mono text-xs" />
        </Card>
      ))}
    </div>
  );
}
