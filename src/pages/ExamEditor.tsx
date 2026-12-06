import { ArrowDown, ArrowLeft, ArrowUp, Award, Copy, Download, FileClock, HeartHandshake, KeyRound, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { ExamPreview } from '@/components/exam/ExamPreview';
import { QuestionEditor } from '@/components/exam/QuestionEditor';
import { SenDialog } from '@/components/exam/SenDialog';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, Field, Input, Modal, Select, Textarea, formatDateTime } from '@/components/ui';
import { downloadExamPdf, printExamPdf } from '@/doc/examExporter';
import { newQuestion, uid } from '@/doc/examFactory';
import {
  ExamDocumentSchema, KIND_LABELS, QUESTION_KINDS, checkExam, defaultInformation, examMarks, partMarks,
  type ExamDocument, type ExamMeta, type Question, type QuestionKind
} from '@/doc/examSchema';
import { documents, examples } from '@/lib/db';
import { clearDraft, loadDraft, saveDraft } from '@/lib/drafts';
import { toAppError } from '@/lib/errors';

type Row = NonNullable<Awaited<ReturnType<typeof documents.getExam>>>;

export default function ExamEditor() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [row, setRow] = useState<Row | null>(null);
  const [doc, setDoc] = useState<ExamDocument | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<'student' | 'answers'>('student');
  const [showCover, setShowCover] = useState(false);
  const [senOpen, setSenOpen] = useState(false);
  const [restorable, setRestorable] = useState<ExamDocument | null>(null);
  const [versions, setVersions] = useState<{ id: string; version: number; note: string | null; created_at: string }[] | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await documents.getExam(id);
        if (!r) return setLoadError('This exam does not exist or you do not have access to it.');
        setRow(r); setDoc(r.content);
        if (!r.content.parts.some((p) => p.questions.length)) setShowCover(true);
        const local = loadDraft<ExamDocument>(`exam.${id}`);
        if (local && local.savedAt > Date.parse(r.updated_at) + 1000) {
          const p = ExamDocumentSchema.safeParse(local.value);
          if (p.success) setRestorable(p.data);
        }
      } catch (e) {
        const local = loadDraft<ExamDocument>(`exam.${id}`);
        if (local) { setDoc(local.value); setNotice({ tone: 'info', text: 'You are offline — showing the copy saved on this device.' }); }
        else setLoadError(toAppError(e, 'database').message);
      }
    })();
  }, [id]);

  const change = useCallback((next: ExamDocument) => { setDoc(next); setDirty(true); saveDraft(`exam.${id}`, next); }, [id]);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  const report = useMemo(() => (doc ? checkExam(doc) : null), [doc]);

  if (loadError) return <Alert tone="error" title="Could not open exam">{loadError}</Alert>;
  if (!doc) return <PersonaLoader label="Opening your exam…" />;

  const total = examMarks(doc);
  const setMeta = (patch: Partial<ExamMeta>) => {
    const meta = { ...doc.meta, ...patch };
    // keep the INFORMATION lines in step with the total marks / mark style when they are still the defaults
    const oldDefault = defaultInformation(doc.meta.totalMarks, doc.meta.markStyle).join('|');
    if (('totalMarks' in patch || 'markStyle' in patch) && doc.meta.information.join('|') === oldDefault) meta.information = defaultInformation(meta.totalMarks, meta.markStyle);
    change({ ...doc, meta });
  };
  const setPart = (pid: string, fn: (p: ExamDocument['parts'][number]) => ExamDocument['parts'][number]) => change({ ...doc, parts: doc.parts.map((p) => (p.id === pid ? fn(p) : p)) });
  const moveQ = (pid: string, i: number, d: -1 | 1) => setPart(pid, (p) => {
    const qs = [...p.questions]; const j = i + d; if (j < 0 || j >= qs.length) return p; [qs[i], qs[j]] = [qs[j], qs[i]]; return { ...p, questions: qs };
  });
  const moveP = (i: number, d: -1 | 1) => { const ps = [...doc.parts]; const j = i + d; if (j < 0 || j >= ps.length) return; [ps[i], ps[j]] = [ps[j], ps[i]]; change({ ...doc, parts: ps }); };

  const save = async () => {
    if (!row) return;
    setBusy('save');
    try {
      await documents.saveExam(row.id, doc, 'Edited');
      setDirty(false); clearDraft(`exam.${id}`);
      setRow({ ...row, updated_at: new Date().toISOString() });
      setNotice({ tone: 'success', text: 'Saved.' });
    } catch (e) { setNotice({ tone: 'error', text: toAppError(e, 'save_failed').message }); } finally { setBusy(null); }
  };
  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e) { setNotice({ tone: 'error', text: toAppError(e).message }); } finally { setBusy(null); } };

  let qCounter = 0;
  return (
    <div className="fade-in">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/exams" className="rounded-lg p-2 text-plum-600 hover:bg-plum-50 dark:text-plum-200 dark:hover:bg-plum-800" aria-label="Back to exams"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold text-plum-900 dark:text-plum-50 sm:text-2xl">{doc.meta.title} <span className="text-base font-normal text-plum-500">· {doc.meta.yearGroup}</span></h1>
        {doc.meta.sen && <Badge tone="plum">SEN version</Badge>}
        {dirty && <Badge tone="amber">Unsaved changes</Badge>}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={save} loading={busy === 'save'} disabled={!dirty || !row} icon={<Save className="h-4 w-4" />}>Save</Button>
        <Button variant="secondary" loading={busy === 'pdf'} onClick={() => run('pdf', () => downloadExamPdf(doc, 'student'))} icon={<Download className="h-4 w-4" />}>Student paper (PDF)</Button>
        <Button variant="secondary" loading={busy === 'key'} onClick={() => run('key', () => downloadExamPdf(doc, 'answers'))} icon={<KeyRound className="h-4 w-4" />}>Answer key (PDF)</Button>
        <Button variant="ghost" loading={busy === 'print'} onClick={() => run('print', () => printExamPdf(doc, 'student'))} icon={<Printer className="h-4 w-4" />}>Print</Button>
        {row && <>
          <Button variant="secondary" onClick={() => setSenOpen(true)} icon={<HeartHandshake className="h-4 w-4" />}>Make SEN version</Button>
          <Button variant="ghost" onClick={() => run('dup', async () => nav(`/exams/${await documents.duplicate(row.id)}`))} icon={<Copy className="h-4 w-4" />}>Duplicate</Button>
          <Button variant="ghost" onClick={() => run('ex', async () => {
            if (dirty) { setNotice({ tone: 'info', text: 'Save first, so the example matches what you see.' }); return; }
            await examples.fromDocument({ ...row, content: doc } as unknown as Parameters<typeof examples.fromDocument>[0], prompt('Optional: why is this a good example?') ?? undefined);
            setNotice({ tone: 'success', text: 'Marked as an excellent example. The AI will imitate its style for similar exams.' });
          })} icon={<Award className="h-4 w-4" />}>Mark as excellent example</Button>
          <Button variant="ghost" onClick={() => run('ver', async () => setVersions(await documents.versions(row.id)))} icon={<FileClock className="h-4 w-4" />}>Versions</Button>
          <Button variant="ghost" onClick={() => run('del', async () => { if (!confirm('Delete this exam permanently?')) return; await documents.remove(row.id); clearDraft(`exam.${id}`); setDirty(false); nav('/exams'); })} icon={<Trash2 className="h-4 w-4" />}>Delete</Button>
        </>}
      </div>

      <div className="mb-4 space-y-2">
        {notice && <Alert tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        {restorable && <Alert tone="info" title="Unsaved changes found on this device" action={<div className="flex gap-2"><Button size="sm" onClick={() => { change(restorable); setRestorable(null); }}>Restore</Button><Button size="sm" variant="ghost" onClick={() => { clearDraft(`exam.${id}`); setRestorable(null); }}>Discard</Button></div>} />}
        {doc.verificationNotes.length > 0 && <Alert tone="warning" title="To do before printing" onClose={() => change({ ...doc, verificationNotes: [] })}>{doc.verificationNotes.map((n) => `• ${n}`).join('\n')}</Alert>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className={`sticky top-16 z-10 flex flex-wrap items-center gap-3 rounded-xl px-4 py-2 text-sm font-bold shadow-sm ${total === doc.meta.totalMarks ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}>
            <span>Marks: {total} / {doc.meta.totalMarks}</span>
            {doc.parts.length > 1 && <span className="font-normal">{doc.parts.map((p, i) => `Part ${'ABCDEFGHIJKL'[i]}: ${partMarks(p)}`).join(' · ')}</span>}
            {report && (report.errors.length + report.warnings.length > 0) && <span className="font-normal">· {report.errors.length + report.warnings.length} thing(s) to check below</span>}
          </div>
          {report && (report.errors.length > 0 || report.warnings.length > 0) && (
            <Alert tone={report.errors.length ? 'error' : 'warning'}>{[...report.errors, ...report.warnings].map((w) => `• ${w}`).join('\n')}</Alert>
          )}

          <Card title="Cover page" actions={<Button size="sm" variant="ghost" onClick={() => setShowCover(!showCover)}>{showCover ? 'Hide' : 'Edit'}</Button>}>
            {!showCover ? (
              <p className="text-sm text-plum-600 dark:text-plum-300">{[doc.meta.title, doc.meta.yearGroup, doc.meta.durationMinutes ? `${doc.meta.durationMinutes} minutes` : '', `out of ${doc.meta.totalMarks}`].filter(Boolean).join(' · ')}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title"><Input value={doc.meta.title} onChange={(e) => setMeta({ title: e.target.value })} /></Field>
                <Field label="Year group"><Input value={doc.meta.yearGroup} onChange={(e) => setMeta({ yearGroup: e.target.value })} /></Field>
                <Field label="Subject (footer)"><Input value={doc.meta.subject} onChange={(e) => setMeta({ subject: e.target.value })} /></Field>
                <Field label="Exam type (footer)"><Input value={doc.meta.examType} onChange={(e) => setMeta({ examType: e.target.value })} /></Field>
                <Field label="Teacher"><Input value={doc.meta.teacher} onChange={(e) => setMeta({ teacher: e.target.value })} /></Field>
                <Field label="Duration (minutes)"><Input type="number" value={doc.meta.durationMinutes ?? ''} onChange={(e) => setMeta({ durationMinutes: e.target.value ? Number(e.target.value) : null })} /></Field>
                <Field label="Total marks"><Input type="number" min={1} value={doc.meta.totalMarks} onChange={(e) => setMeta({ totalMarks: Math.max(1, Number(e.target.value) || 1) })} /></Field>
                <Field label="Marks shown as"><Select value={doc.meta.markStyle} onChange={(e) => setMeta({ markStyle: e.target.value as ExamMeta['markStyle'] })}><option value="brackets">[4 marks]</option><option value="parentheses">(4 marks)</option></Select></Field>
                <Field label="Materials line" className="sm:col-span-2"><Input value={doc.meta.materials} onChange={(e) => setMeta({ materials: e.target.value })} /></Field>
                <Field label="Instructions (one per line)" className="sm:col-span-2"><Textarea rows={5} value={doc.meta.instructions.join('\n')} onChange={(e) => setMeta({ instructions: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} /></Field>
                <Field label="Information (one per line)" className="sm:col-span-2" hint="Updates automatically when you change the total marks, unless you edit it.">
                  <Textarea rows={3} value={doc.meta.information.join('\n')} onChange={(e) => setMeta({ information: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
                </Field>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-plum-700" checked={doc.meta.largePrint} onChange={(e) => setMeta({ largePrint: e.target.checked })} />Large print (bigger text — for SEN papers)</label>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-plum-700" checked={doc.meta.showPartMarks} onChange={(e) => setMeta({ showPartMarks: e.target.checked })} />Show marks in part headings, e.g. “PART A — BIOLOGY (35 MARKS)”</label>
              </div>
            )}
          </Card>

          {doc.parts.map((p, pi) => (
            <div key={p.id} className="space-y-3 rounded-2xl border border-plum-100 p-3 dark:border-plum-800">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="pink">Part {'ABCDEFGHIJKL'[pi]}</Badge>
                <Input className="min-w-[10rem] flex-1" placeholder={doc.parts.length > 1 ? 'Part title, e.g. Biology' : 'Part title (optional)'} value={p.title} onChange={(e) => setPart(p.id, (x) => ({ ...x, title: e.target.value }))} />
                <Badge>{partMarks(p)} marks</Badge>
                <Button size="sm" variant="ghost" onClick={() => moveP(pi, -1)} aria-label="Move part up"><ArrowUp className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => moveP(pi, 1)} aria-label="Move part down"><ArrowDown className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" disabled={doc.parts.length === 1} onClick={() => { if (confirm('Delete this part and its questions?')) change({ ...doc, parts: doc.parts.filter((x) => x.id !== p.id) }); }} aria-label="Delete part"><Trash2 className="h-4 w-4" /></Button>
              </div>
              {p.questions.map((q, qi) => {
                const number = q.kind === 'passage' ? 0 : ++qCounter;
                return (
                  <QuestionEditor key={q.id} q={q} number={number} meta={doc.meta} partTitle={p.title}
                    onChange={(nq: Question) => setPart(p.id, (x) => ({ ...x, questions: x.questions.map((y) => (y.id === q.id ? nq : y)) }))}
                    onDelete={() => setPart(p.id, (x) => ({ ...x, questions: x.questions.filter((y) => y.id !== q.id) }))}
                    onMove={(d) => moveQ(p.id, qi, d)} />
                );
              })}
              <AddQuestion onAdd={(k) => setPart(p.id, (x) => ({ ...x, questions: [...x.questions, newQuestion(k, k === 'passage' ? 0 : 4)] }))} />
            </div>
          ))}
          <Button variant="secondary" className="w-full" icon={<Plus className="h-4 w-4" />} onClick={() => change({ ...doc, parts: [...doc.parts, { id: uid(), title: '', questions: [] }] })}>Add part</Button>
        </div>

        <div className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
          <div className="mb-3 flex gap-2">
            {(['student', 'answers'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${tab === t ? 'bg-plum-700 text-white' : 'bg-white ring-1 ring-plum-200 dark:bg-plum-900 dark:ring-plum-700'}`}>{t === 'student' ? 'Student paper' : 'Answer key'}</button>
            ))}
          </div>
          <ExamPreview doc={doc} mode={tab} />
        </div>
      </div>

      {senOpen && <SenDialog open={senOpen} onClose={() => setSenOpen(false)} doc={doc} folder={row?.folder ?? null}
        onCreated={(newId) => { setSenOpen(false); nav(`/exams/${newId}`); }} />}
      <Modal open={!!versions} onClose={() => setVersions(null)} title="Version history">
        <ul className="divide-y divide-plum-100 dark:divide-plum-800">
          {(versions ?? []).map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span><b>v{v.version}</b> · {v.note ?? 'Saved'} · <span className="text-plum-500">{formatDateTime(v.created_at)}</span></span>
              <Button size="sm" variant="secondary" onClick={async () => { const raw = await restoreExamVersion(v.id); if (raw) { change(raw); setVersions(null); setNotice({ tone: 'info', text: 'Version restored. Save to keep it.' }); } else setNotice({ tone: 'error', text: 'This version could not be read.' }); }}>Restore</Button>
            </li>
          ))}
        </ul>
      </Modal>
      <Modal open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} title="Unsaved changes">
        <p className="mb-4 text-sm">Your changes are kept on this device but not yet saved to your account.</p>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => blocker.proceed?.()}>Leave anyway</Button><Button onClick={async () => { await save(); blocker.proceed?.(); }}>Save and leave</Button></div>
      </Modal>
    </div>
  );
}

async function restoreExamVersion(versionId: string): Promise<ExamDocument | null> {
  const { supabase } = await import('@/lib/supabase');
  const { data } = await supabase.from('document_versions').select('content').eq('id', versionId).single();
  const p = ExamDocumentSchema.safeParse(data?.content);
  return p.success ? p.data : null;
}

function AddQuestion({ onAdd }: { onAdd: (k: QuestionKind) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {!open ? (
        <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Add question</Button>
      ) : (
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-lavender-50 p-2 dark:bg-plum-800/60">
          {QUESTION_KINDS.map((k) => (
            <button key={k} onClick={() => { onAdd(k); setOpen(false); }} className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-plum-800 ring-1 ring-plum-200 hover:bg-plum-50 dark:bg-plum-900 dark:text-plum-100 dark:ring-plum-700">{KIND_LABELS[k]}</button>
          ))}
          <button onClick={() => setOpen(false)} className="px-2 text-xs text-plum-500">Cancel</button>
        </div>
      )}
    </div>
  );
}
