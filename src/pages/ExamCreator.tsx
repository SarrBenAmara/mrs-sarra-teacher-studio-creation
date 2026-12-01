import { ClipboardCheck, Copy, FilePlus2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '@/components/AppShell';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, Combo, EmptyState, Field, Input, PageHeader, Select, Textarea, formatDate } from '@/components/ui';
import { blankExam, uid } from '@/doc/examFactory';
import { KIND_LABELS, QUESTION_KINDS, defaultInformation, type QuestionKind } from '@/doc/examSchema';
import { ai } from '@/lib/ai';
import { documents, type DocSummary } from '@/lib/db';
import { clearDraft, loadDraft, saveDraft } from '@/lib/drafts';
import { AppError, toAppError } from '@/lib/errors';

const TYPES = ['Mid-Term Examination', 'End-of-Term Examination', 'Final Examination', 'Test', 'Quiz'];
const SHORT: Record<string, string> = { 'Mid-Term Examination': 'MidTerm', 'End-of-Term Examination': 'End of Term', 'Final Examination': 'Final Exam', Test: 'Test', Quiz: 'Quiz' };
const SUBJECTS = ['Science', 'English', 'Mathematics', 'ICT', 'Biology', 'Chemistry', 'Physics', 'French', 'Arabic'];
const YEARS = ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11'];

interface BlueprintPart { id: string; title: string; marks: number; kinds: QuestionKind[] }
interface Form {
  subject: string; yearGroup: string; examType: string; title: string; titleTouched: boolean; durationMinutes: number | null;
  totalMarks: number; teacher: string; date: string; markStyle: 'brackets' | 'parentheses';
  start: 'blank' | 'ai'; prompt: string; parts: BlueprintPart[];
}

export default function ExamCreator() {
  const { profile } = useApp();
  const nav = useNavigate();
  const [exams, setExams] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Form>(() => loadDraft<Form>('exam.new')?.value ?? {
    subject: 'Science', yearGroup: 'Year 9', examType: 'Mid-Term Examination', title: 'Science -MidTerm-', titleTouched: false,
    durationMinutes: 90, totalMarks: 100, teacher: '', date: '', markStyle: 'brackets', start: 'blank', prompt: '',
    parts: [{ id: uid(), title: '', marks: 100, kinds: ['mcq', 'shortAnswer'] }]
  });
  useEffect(() => { saveDraft('exam.new', f); }, [f]);
  useEffect(() => { if (profile && !f.teacher) setF((x) => ({ ...x, teacher: profile.full_name || profile.display_name })); }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = () => documents.list({ type: 'exam' }).then(setExams).catch((e) => { setError(toAppError(e, 'database')); setExams([]); });
  useEffect(() => { load(); }, []);

  const set = (patch: Partial<Form>) => setF((x) => {
    const n = { ...x, ...patch };
    if (!n.titleTouched && ('subject' in patch || 'examType' in patch)) n.title = `${n.subject} -${SHORT[n.examType] ?? n.examType}-`;
    return n;
  });
  const bpTotal = f.parts.reduce((s, p) => s + (p.marks || 0), 0);

  const create = async () => {
    setError(null);
    if (!f.title.trim()) return setError(new AppError('bad', 'Please give the exam a title.', false));
    setBusy(true);
    try {
      const doc = blankExam({
        title: f.title.trim(), subject: f.subject, yearGroup: f.yearGroup, examType: f.examType, teacher: f.teacher, date: f.date,
        durationMinutes: f.durationMinutes, totalMarks: f.totalMarks, markStyle: f.markStyle,
        information: defaultInformation(f.totalMarks, f.markStyle)
      });
      if (f.start === 'ai') {
        if (!f.prompt.trim()) throw new AppError('missing_prompt', 'Describe what the exam should cover (units, topics).', false);
        const useBp = f.parts.some((p) => p.title.trim() || p.kinds.length);
        if (useBp && bpTotal !== f.totalMarks) throw new AppError('bad', `The parts add up to ${bpTotal} marks but the paper is out of ${f.totalMarks}. Adjust the part marks.`, false);
        const res = await ai.generateExam({
          mode: 'exam', prompt: f.prompt,
          meta: { subject: f.subject, yearGroup: f.yearGroup, examType: f.examType, totalMarks: f.totalMarks, durationMinutes: f.durationMinutes, title: f.title, markStyle: f.markStyle },
          blueprint: useBp ? f.parts.map((p) => ({ title: p.title, marks: p.marks, questions: p.kinds.map((k) => ({ kind: k })) })) : undefined
        });
        doc.parts = res.parts.map((p) => ({ ...p, questions: p.questions.map((q) => ({ ...q, image: null })) }));
        doc.verificationNotes = res.verificationNotes;
      }
      const id = await documents.createExam(doc, f.start === 'ai' ? { ai_provider: 'gemini' } : {});
      clearDraft('exam.new');
      nav(`/exams/${id}`);
    } catch (e) {
      setError(toAppError(e));
    } finally { setBusy(false); }
  };

  return (
    <div className="fade-in space-y-6">
      <PageHeader icon={<ClipboardCheck className="h-6 w-6" />} title="Exam Creator" subtitle="Same IFBS cover page every time — choose the exercises, the marks, and get the answer key automatically." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card title="New exam" icon={<FilePlus2 className="h-5 w-5" />}>
          {busy && f.start === 'ai' ? <PersonaLoader label="Writing your exam and its answer key…" /> : (
            <div className="space-y-5">
              {error && <Alert tone="error" onClose={() => setError(null)}>{error.message}</Alert>}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Subject"><Combo listId="ex-sub" options={SUBJECTS} value={f.subject} onChange={(e) => set({ subject: e.target.value })} /></Field>
                <Field label="Year group"><Combo listId="ex-year" options={YEARS} value={f.yearGroup} onChange={(e) => set({ yearGroup: e.target.value })} /></Field>
                <Field label="Exam type"><Combo listId="ex-type" options={TYPES} value={f.examType} onChange={(e) => set({ examType: e.target.value })} /></Field>
                <Field label="Title on the cover" className="sm:col-span-2"><Input value={f.title} onChange={(e) => set({ title: e.target.value, titleTouched: true })} /></Field>
                <Field label="Duration (minutes)"><Input type="number" min={1} value={f.durationMinutes ?? ''} onChange={(e) => set({ durationMinutes: e.target.value ? Number(e.target.value) : null })} /></Field>
                <Field label="Total marks (grading)"><Combo listId="ex-total" options={['20', '25', '30', '40', '50', '60', '80', '100']} inputMode="numeric" value={String(f.totalMarks)} onChange={(e) => set({ totalMarks: Math.max(1, Number(e.target.value) || 1) })} /></Field>
                <Field label="Marks shown as"><Select value={f.markStyle} onChange={(e) => set({ markStyle: e.target.value as Form['markStyle'] })}><option value="brackets">[4 marks]</option><option value="parentheses">(4 marks)</option></Select></Field>
                <Field label="Teacher"><Input value={f.teacher} onChange={(e) => set({ teacher: e.target.value })} /></Field>
              </div>

              <div className="flex flex-wrap gap-2">
                {(['blank', 'ai'] as const).map((s) => (
                  <button key={s} onClick={() => set({ start: s })} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${f.start === s ? 'bg-plum-700 text-white' : 'bg-white ring-1 ring-plum-200 dark:bg-plum-900 dark:ring-plum-700'}`}>
                    {s === 'blank' ? <FilePlus2 className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}{s === 'blank' ? 'Build it myself' : 'Let the AI write it'}
                  </button>
                ))}
              </div>

              {f.start === 'ai' && (
                <div className="space-y-4 rounded-2xl bg-lavender-50 p-4 dark:bg-plum-800/40">
                  <Field label="What should the exam cover?" hint="Units, topics, skills — the more precise, the better. Diagrams: the AI tells you which pictures to upload.">
                    <Textarea rows={4} value={f.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="e.g. Unit 1 Plants and photosynthesis, Unit 2 Atomic structure, Unit 3 Density. Cambridge Lower Secondary Stage 9 level." />
                  </Field>
                  <div className="space-y-2">
                    <p className="label">Structure (optional) — parts, marks and exercise types</p>
                    {f.parts.map((p, i) => (
                      <div key={p.id} className="space-y-2 rounded-xl bg-white p-3 dark:bg-plum-900">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge>Part {'ABCDEFGHIJ'[i]}</Badge>
                          <Input className="min-w-[10rem] flex-1" placeholder="Title, e.g. Biology" value={p.title} onChange={(e) => set({ parts: f.parts.map((x) => (x.id === p.id ? { ...x, title: e.target.value } : x)) })} />
                          <Input className="!w-24" type="number" min={0} value={p.marks} onChange={(e) => set({ parts: f.parts.map((x) => (x.id === p.id ? { ...x, marks: Number(e.target.value) || 0 } : x)) })} aria-label="Marks" />
                          <span className="text-xs text-plum-500">marks</span>
                          <Button size="sm" variant="ghost" disabled={f.parts.length === 1} onClick={() => set({ parts: f.parts.filter((x) => x.id !== p.id) })} aria-label="Remove part"><X className="h-4 w-4" /></Button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {QUESTION_KINDS.filter((k) => k !== 'passage').map((k) => {
                            const on = p.kinds.includes(k);
                            return <button key={k} onClick={() => set({ parts: f.parts.map((x) => (x.id === p.id ? { ...x, kinds: on ? x.kinds.filter((y) => y !== k) : [...x.kinds, k] } : x)) })}
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${on ? 'bg-plum-700 text-white' : 'bg-warm-100 text-plum-700 dark:bg-plum-800 dark:text-plum-200'}`}>{KIND_LABELS[k].split(' /')[0]}</button>;
                          })}
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between">
                      <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => set({ parts: [...f.parts, { id: uid(), title: '', marks: 0, kinds: [] }] })}>Add part</Button>
                      <span className={`text-sm font-bold ${bpTotal === f.totalMarks ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>Parts: {bpTotal} / {f.totalMarks} marks</span>
                    </div>
                  </div>
                </div>
              )}
              <div className="flex justify-end"><Button onClick={create} loading={busy} icon={f.start === 'ai' ? <Sparkles className="h-4 w-4" /> : <FilePlus2 className="h-4 w-4" />}>{f.start === 'ai' ? 'Generate exam + answer key' : 'Create exam'}</Button></div>
            </div>
          )}
        </Card>

        <Card title="Your exams">
          {!exams ? <PersonaLoader /> : exams.length === 0 ? <EmptyState title="No exams yet">Create your first exam on the left.</EmptyState> : (
            <ul className="divide-y divide-plum-100 dark:divide-plum-800">
              {exams.map((e) => (
                <li key={e.id} className="flex items-center gap-2 py-2.5">
                  <Link to={`/exams/${e.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-bold text-plum-900 hover:underline dark:text-plum-50">{e.title}</p>
                    <p className="text-xs text-plum-500">{[e.year_group, e.subject, formatDate(e.updated_at)].filter(Boolean).join(' · ')}</p>
                  </Link>
                  <Button size="sm" variant="ghost" title="Duplicate (reuse the same structure)" aria-label="Duplicate" onClick={async () => { try { nav(`/exams/${await documents.duplicate(e.id)}`); } catch (x) { setError(toAppError(x)); } }}><Copy className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Delete" onClick={async () => { if (confirm(`Delete “${e.title}”?`)) { await documents.remove(e.id); load(); } }}><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-plum-500">Tip: use <b>Duplicate</b> to start the next mid-term from the same structure, then change the questions.</p>
        </Card>
      </div>
    </div>
  );
}
