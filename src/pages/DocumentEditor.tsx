import {
  ArrowDown, ArrowLeft, ArrowUp, Award, Brain, Copy, Download, FileClock, Loader2, Pencil, Plus, Printer, RefreshCw, Save, Star, Trash2
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DocumentPreview } from '@/components/DocumentPreview';
import { MemoryReview } from '@/components/MemoryReview';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, Field, Input, Modal, Select, Textarea, formatDateTime } from '@/components/ui';
import { downloadPdf, printPdf } from '@/doc/exporter';
import { checkLesson, LessonDocumentSchema, SECTION_KINDS, type LessonDocument, type LessonMeta, type Section, type SectionKind } from '@/doc/lessonSchema';
import { blocksToMarkup, markupToBlocks } from '@/doc/markup';
import { resolveTemplate, type TemplateConfig } from '@/doc/template';
import { ai, type GenerateResult, type MemoryProposal } from '@/lib/ai';
import { corrections, documents, examples, templates, type DocRow } from '@/lib/db';
import { clearDraft, loadDraft, saveDraft } from '@/lib/drafts';
import { toAppError } from '@/lib/errors';
import { kindLabel } from './LessonPlanner';

type CorrectionScope = 'document' | 'document_type' | 'subject' | 'year_group' | 'global';

export default function DocumentEditor() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const loc = useLocation();
  const justGenerated = (loc.state as { justGenerated?: Pick<GenerateResult, 'warnings' | 'applied' | 'model'> } | null)?.justGenerated;

  const [row, setRow] = useState<DocRow | null>(null);
  const [doc, setDoc] = useState<LessonDocument | null>(null);
  const [tpl, setTpl] = useState<TemplateConfig>(resolveTemplate(null));
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'print' | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [regen, setRegen] = useState<Section | null>(null);
  const [correction, setCorrection] = useState<{ section: Section; before: string; after: string } | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [restorable, setRestorable] = useState<LessonDocument | null>(null);

  // ------------------------------------------------------------ load
  useEffect(() => {
    (async () => {
      try {
        const r = await documents.get(id);
        if (!r) return setLoadError('This document does not exist or you do not have access to it.');
        if (r.doc_type === 'exam') { nav(`/exams/${id}`, { replace: true }); return; }
        setRow(r);
        setDoc(r.content);
        const t = r.template_id ? await templates.get(r.template_id) : null;
        setTpl(resolveTemplate(t?.config ?? null));
        const local = loadDraft<LessonDocument>(`doc.${id}`);
        if (local && local.savedAt > Date.parse(r.updated_at) + 1000) {
          const parsed = LessonDocumentSchema.safeParse(local.value);
          if (parsed.success) setRestorable(parsed.data);
        }
      } catch (e) {
        // Offline fallback: open the local copy if there is one.
        const local = loadDraft<LessonDocument>(`doc.${id}`);
        if (local) { setDoc(local.value); setNotice({ tone: 'info', text: 'You are offline — showing the copy saved on this device. Save when you are back online.' }); }
        else setLoadError(toAppError(e, 'database').message);
      }
    })();
  }, [id]);

  const change = useCallback((next: LessonDocument) => {
    setDoc(next);
    setDirty(true);
    saveDraft(`doc.${id}`, next);
  }, [id]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const report = useMemo(() => (doc ? checkLesson(doc) : null), [doc]);

  if (loadError) return <Alert tone="error" title="Could not open document">{loadError}</Alert>;
  if (!doc) return <PersonaLoader label="Opening your document…" />;

  // ------------------------------------------------------------ actions
  const save = async (note = 'Edited') => {
    if (!row) return;
    setSaving(true);
    try {
      await documents.save(row.id, doc, note);
      setDirty(false);
      clearDraft(`doc.${id}`);
      setRow({ ...row, title: doc.meta.title, updated_at: new Date().toISOString() });
      setNotice({ tone: 'success', text: 'Saved.' });
    } catch (e) {
      setNotice({ tone: 'error', text: toAppError(e, 'save_failed').message });
    } finally {
      setSaving(false);
    }
  };

  const exportPdf = async (kind: 'pdf' | 'print') => {
    setExporting(kind);
    try {
      if (kind === 'pdf') await downloadPdf(doc, tpl);
      else await printPdf(doc, tpl);
    } catch (e) {
      setNotice({ tone: 'error', text: toAppError(e, 'pdf_failed').message });
    } finally {
      setExporting(null);
    }
  };

  const updSection = (sid: string, patch: Partial<Section>) => change({ ...doc, sections: doc.sections.map((s) => (s.id === sid ? { ...s, ...patch } : s)) });
  const moveSection = (i: number, d: -1 | 1) => {
    const a = [...doc.sections]; const j = i + d; if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; change({ ...doc, sections: a });
  };
  const removeSection = (sid: string) => {
    if (!confirm('Remove this section?')) return;
    change({ ...doc, sections: doc.sections.filter((s) => s.id !== sid) });
  };
  const addSection = () => {
    const sid = `sec-${Date.now().toString(36)}`;
    change({ ...doc, sections: [...doc.sections, { id: sid, kind: 'custom', title: 'New section', durationMinutes: null, blocks: [{ type: 'paragraph', text: 'Write here…' }] }] });
    setEditing(sid); setEditText('Write here…'); setFocus(sid);
  };
  const startEdit = (s: Section) => { setEditing(s.id); setEditText(blocksToMarkup(s.blocks)); setFocus(s.id); };
  const finishEdit = (s: Section) => {
    const before = blocksToMarkup(s.blocks);
    const blocks = markupToBlocks(editText, s.kind);
    if (!blocks.length) { setNotice({ tone: 'error', text: 'A section needs some content. Delete it instead if it is not needed.' }); return; }
    updSection(s.id, { blocks });
    setEditing(null);
    if (row?.ai_provider && before.trim() !== editText.trim()) setCorrection({ section: s, before, after: editText });
  };
  const setMeta = (patch: Partial<LessonMeta>) => change({ ...doc, meta: { ...doc.meta, ...patch } });

  const timed = doc.sections.reduce((a, s) => a + (s.durationMinutes ?? 0), 0);

  return (
    <div className="fade-in">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/documents" className="rounded-lg p-2 text-plum-600 hover:bg-plum-50 dark:text-plum-200 dark:hover:bg-plum-800" aria-label="Back to library"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold text-plum-900 dark:text-plum-50 sm:text-2xl">{doc.meta.title}</h1>
        {row && <Badge tone={row.status === 'final' ? 'green' : 'grey'}>{row.status}</Badge>}
        {dirty && <Badge tone="amber">Unsaved changes</Badge>}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <Button onClick={() => save()} loading={saving} disabled={!dirty || !row} icon={<Save className="h-4 w-4" />}>Save</Button>
        <Button variant="secondary" onClick={() => exportPdf('pdf')} loading={exporting === 'pdf'} icon={<Download className="h-4 w-4" />}>Download PDF</Button>
        <Button variant="secondary" onClick={() => exportPdf('print')} loading={exporting === 'print'} icon={<Printer className="h-4 w-4" />}>Print</Button>
        {row && <>
          <Button variant="ghost" onClick={async () => { try { const nid = await documents.duplicate(row.id); nav(`/documents/${nid}`); } catch (e) { setNotice({ tone: 'error', text: toAppError(e).message }); } }} icon={<Copy className="h-4 w-4" />}>Duplicate</Button>
          <Button variant="ghost" onClick={async () => { await documents.update(row.id, { is_favourite: !row.is_favourite }); setRow({ ...row, is_favourite: !row.is_favourite }); }} icon={<Star className={`h-4 w-4 ${row.is_favourite ? 'fill-current' : ''}`} />}>{row.is_favourite ? 'Favourite' : 'Add to favourites'}</Button>
          <Select className="!w-auto" value={row.status} onChange={async (e) => { const status = e.target.value as DocRow['status']; await documents.update(row.id, { status }); setRow({ ...row, status }); }} aria-label="Status">
            <option value="draft">Draft</option><option value="final">Final</option><option value="archived">Archived</option>
          </Select>
          <Button variant="ghost" onClick={async () => {
            if (dirty) return setNotice({ tone: 'info', text: 'Save your changes first, so the example matches what you see.' });
            const notes = prompt('Optional: why is this an excellent example?') ?? undefined;
            try { await examples.fromDocument({ ...row, content: doc }, notes); setNotice({ tone: 'success', text: 'Marked as an approved example. The AI will use it as a style guide for similar documents.' }); }
            catch (e) { setNotice({ tone: 'error', text: toAppError(e).message }); }
          }} icon={<Award className="h-4 w-4" />}>Mark as excellent example</Button>
          <Button variant="ghost" onClick={() => setShowVersions(true)} icon={<FileClock className="h-4 w-4" />}>Versions</Button>
          <Button variant="ghost" onClick={async () => {
            if (!confirm('Delete this document permanently? Its versions are deleted too.')) return;
            try { await documents.remove(row.id); clearDraft(`doc.${id}`); setDirty(false); nav('/documents'); } catch (e) { setNotice({ tone: 'error', text: toAppError(e).message }); }
          }} icon={<Trash2 className="h-4 w-4" />}>Delete</Button>
        </>}
      </div>

      <div className="mb-4 space-y-2">
        {notice && <Alert tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        {restorable && (
          <Alert tone="info" title="Unsaved changes found on this device" action={<div className="flex gap-2"><Button size="sm" onClick={() => { change(restorable); setRestorable(null); }}>Restore them</Button><Button size="sm" variant="ghost" onClick={() => { clearDraft(`doc.${id}`); setRestorable(null); }}>Discard</Button></div>}>
            A newer local copy exists (for example from a failed save or while offline).
          </Alert>
        )}
        {justGenerated && (
          <Alert tone="success" title={`Generated with ${justGenerated.model}`}>
            {justGenerated.applied.memories.length
              ? `Applied ${justGenerated.applied.memories.length} saved rule(s): ${justGenerated.applied.memories.slice(0, 4).map((m) => `“${m.instruction}”`).join(', ')}${justGenerated.applied.memories.length > 4 ? '…' : ''}`
              : 'No saved rules matched this lesson yet. Teach the AI in the Training Centre.'}
            {justGenerated.applied.examples.length > 0 && `\nStyle guided by: ${justGenerated.applied.examples.map((e) => e.title).join(', ')}`}
          </Alert>
        )}
        {report?.warnings.map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
        {doc.verificationNotes.length > 0 && (
          <Alert tone="warning" title="Please verify before teaching">{doc.verificationNotes.map((n) => `• ${n}`).join('\n')}</Alert>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <Card title="Lesson details" actions={<Button size="sm" variant="ghost" onClick={() => setShowMeta(!showMeta)}>{showMeta ? 'Hide' : 'Edit'}</Button>}>
            {!showMeta ? (
              <p className="text-sm text-plum-600 dark:text-plum-300">{[doc.meta.subject, doc.meta.yearGroup, doc.meta.date, doc.meta.durationMinutes ? `${doc.meta.durationMinutes} min (timed: ${timed})` : null].filter(Boolean).join(' · ') || 'No details yet.'}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title"><Input value={doc.meta.title} onChange={(e) => setMeta({ title: e.target.value })} /></Field>
                <Field label="Subject"><Input value={doc.meta.subject} onChange={(e) => setMeta({ subject: e.target.value })} /></Field>
                <Field label="Year group / section"><Input value={doc.meta.yearGroup} onChange={(e) => setMeta({ yearGroup: e.target.value })} /></Field>
                <Field label="Date"><Input value={doc.meta.date} onChange={(e) => setMeta({ date: e.target.value })} /></Field>
                <Field label="Topic" className="sm:col-span-2"><Input value={doc.meta.topic} onChange={(e) => setMeta({ topic: e.target.value })} /></Field>
                <Field label="Teacher"><Input value={doc.meta.teacher} onChange={(e) => setMeta({ teacher: e.target.value })} /></Field>
                <Field label="Curriculum"><Input value={doc.meta.curriculum} onChange={(e) => setMeta({ curriculum: e.target.value })} /></Field>
                <Field label="Duration (minutes)"><Input type="number" value={doc.meta.durationMinutes ?? ''} onChange={(e) => setMeta({ durationMinutes: e.target.value ? Number(e.target.value) : null })} /></Field>
                <Field label="Sessions"><Input type="number" value={doc.meta.sessions ?? ''} onChange={(e) => setMeta({ sessions: e.target.value ? Number(e.target.value) : null })} /></Field>
              </div>
            )}
          </Card>

          {doc.sections.map((s, i) => (
            <div key={s.id} className={`card p-4 transition ${focus === s.id ? 'ring-2 ring-plum-300' : ''}`} onClick={() => setFocus(s.id)}>
              <div className="flex flex-wrap items-center gap-2">
                <Input value={s.title} onChange={(e) => updSection(s.id, { title: e.target.value })} className="min-w-0 flex-1 font-bold" aria-label="Section heading" />
                <Select className="!w-40" value={s.kind} onChange={(e) => updSection(s.id, { kind: e.target.value as SectionKind })} aria-label="Section type">
                  {SECTION_KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                </Select>
                <Input className="!w-20" type="number" min={1} placeholder="min" value={s.durationMinutes ?? ''} onChange={(e) => updSection(s.id, { durationMinutes: e.target.value ? Number(e.target.value) : null })} aria-label="Minutes" title="Minutes (timed phases only)" />
              </div>
              {editing === s.id ? (
                <div className="mt-3 space-y-2">
                  <Textarea autoFocus rows={Math.min(18, Math.max(5, editText.split('\n').length + 2))} value={editText} onChange={(e) => setEditText(e.target.value)} className="font-mono text-xs" />
                  <p className="text-[11px] text-plum-500">“- ” bullets · “1. ” numbered · “**Key:** value” · “| a | b |” tables · **bold** · blank line = new block</p>
                  <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button size="sm" onClick={() => finishEdit(s)}>Apply</Button></div>
                </div>
              ) : (
                <button className="mt-2 line-clamp-3 w-full whitespace-pre-line text-left text-sm text-plum-700 dark:text-plum-200" onClick={() => startEdit(s)}>{blocksToMarkup(s.blocks).replace(/\*\*/g, '')}</button>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {editing !== s.id && <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => startEdit(s)}>Edit</Button>}
                <Button size="sm" variant="ghost" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => setRegen(s)}>Regenerate</Button>
                <Button size="sm" variant="ghost" onClick={() => moveSection(i, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="ghost" onClick={() => moveSection(i, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="ghost" onClick={() => removeSection(s.id)} aria-label="Remove section"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={addSection} icon={<Plus className="h-4 w-4" />} className="w-full">Add section</Button>
        </div>

        <div className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
          <DocumentPreview doc={doc} tpl={tpl} focusSectionId={focus} />
        </div>
      </div>

      <RegenerateModal section={regen} doc={doc} documentId={row?.id ?? null} onClose={() => setRegen(null)}
        onDone={(sec) => { updSection(sec.id, sec); setRegen(null); setNotice({ tone: 'success', text: 'Section regenerated. Review it, then save.' }); }} />
      <CorrectionModal data={correction} doc={doc} documentId={row?.id ?? null} onClose={() => setCorrection(null)} />
      <VersionsModal open={showVersions} documentId={row?.id ?? null} onClose={() => setShowVersions(false)} onRestore={(c) => { change(c); setShowVersions(false); setNotice({ tone: 'info', text: 'Version restored into the editor. Save to keep it.' }); }} />
      <Modal open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} title="Unsaved changes">
        <p className="mb-4 text-sm">You have unsaved changes. They are kept on this device, but are not yet saved to your account.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => blocker.proceed?.()}>Leave anyway</Button>
          <Button onClick={async () => { await save(); blocker.proceed?.(); }}>Save and leave</Button>
        </div>
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ regenerate
function RegenerateModal({ section, doc, documentId, onClose, onDone }: { section: Section | null; doc: LessonDocument; documentId: string | null; onClose: () => void; onDone: (s: Section) => void }) {
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setInstruction(''); setError(null); }, [section?.id]);
  if (!section) return null;
  const run = async () => {
    setBusy(true); setError(null);
    try {
      const res = await ai.regenerateSection({ documentId, content: doc, sectionId: section.id, instruction: instruction.trim() || undefined });
      onDone(res.section);
    } catch (e) { setError(toAppError(e).message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Regenerate “${section.title}”`}>
      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="What should change? (optional)"><Textarea rows={3} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="e.g. Add a pair-work activity and make the instructions more detailed for a substitute teacher." /></Field>
        <p className="text-xs text-plum-500">Your saved rules are applied. The current text stays until you accept the new version.</p>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={run} loading={busy} icon={<RefreshCw className="h-4 w-4" />}>Regenerate</Button></div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ teach from correction
function CorrectionModal({ data, doc, documentId, onClose }: { data: { section: Section; before: string; after: string } | null; doc: LessonDocument; documentId: string | null; onClose: () => void }) {
  const [scope, setScope] = useState<CorrectionScope>('global');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<{ list: MemoryProposal[]; conflicts: { existing: string; proposal_index: number; explanation: string }[] } | null>(null);
  const [manual, setManual] = useState('');
  useEffect(() => { setScope('global'); setProposals(null); setError(null); setManual(''); }, [data]);
  if (!data) return null;

  const scopeValue = scope === 'subject' ? doc.meta.subject : scope === 'year_group' ? doc.meta.yearGroup : scope === 'document_type' ? 'lesson_plan' : null;
  const record = (memoryId: string | null) => corrections.create({
    document_id: documentId, section_kind: data.section.kind, original_text: data.before.slice(0, 20000), corrected_text: data.after.slice(0, 20000),
    apply_scope: scope, memory_id: memoryId
  });

  const go = async () => {
    setBusy(true); setError(null);
    try {
      if (scope === 'document') { await record(null); onClose(); return; }
      if ((scope === 'subject' || scope === 'year_group') && !scopeValue) throw new Error(`This document has no ${scope === 'subject' ? 'subject' : 'year group'} set. Add it in Lesson details first.`);
      const res = await ai.proposeMemory({ kind: 'correction', original: data.before, corrected: data.after, sectionTitle: data.section.title, scope, scopeValue });
      setProposals({ list: res.proposals, conflicts: res.conflicts });
    } catch (e) {
      setError(e instanceof Error && !('code' in e) ? e.message : `${toAppError(e).message}\nYou can still write the rule yourself below.`);
    } finally { setBusy(false); }
  };

  const options: { value: CorrectionScope; label: string }[] = [
    { value: 'document', label: 'Apply only to this document' },
    { value: 'document_type', label: 'Remember for lesson plans' },
    { value: 'subject', label: `Remember for this subject${doc.meta.subject ? ` (${doc.meta.subject})` : ''}` },
    { value: 'year_group', label: `Remember for this year group${doc.meta.yearGroup ? ` (${doc.meta.yearGroup})` : ''}` },
    { value: 'global', label: 'Remember globally' }
  ];

  return (
    <Modal open onClose={onClose} title="Teach the AI from your edit?" wide>
      {proposals ? (
        <MemoryReview proposals={proposals.list} conflicts={proposals.conflicts} source="correction"
          onSaved={async (saved) => { await record(saved[0]?.id ?? null); onClose(); }} onCancel={onClose} />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-plum-600 dark:text-plum-300">You changed “{data.section.title}”. Should the AI learn from this?</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <label key={o.value} className={`flex cursor-pointer items-center gap-2 rounded-xl p-3 text-sm ring-1 ${scope === o.value ? 'bg-lavender-50 font-bold ring-plum-400 dark:bg-plum-800' : 'ring-plum-100 dark:ring-plum-700'}`}>
                <input type="radio" name="scope" checked={scope === o.value} onChange={() => setScope(o.value)} className="accent-plum-700" />{o.label}
              </label>
            ))}
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          {error && scope !== 'document' && (
            <div className="flex gap-2">
              <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Write the rule, e.g. Always include a pair-work activity." />
              <Button disabled={manual.trim().length < 3} onClick={() => setProposals({ list: [{ instruction: manual.trim(), category: 'instruction', scope: scope as MemoryProposal['scope'], scope_value: scopeValue, priority: 60, rationale: '' }], conflicts: [] })}>Review</Button>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Not now</Button>
            <Button onClick={go} loading={busy} icon={busy ? <Loader2 className="h-4 w-4" /> : <Brain className="h-4 w-4" />}>{scope === 'document' ? 'Record correction' : 'Propose a rule'}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ versions
function VersionsModal({ open, documentId, onClose, onRestore }: { open: boolean; documentId: string | null; onClose: () => void; onRestore: (c: LessonDocument) => void }) {
  const [list, setList] = useState<{ id: string; version: number; note: string | null; created_at: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open && documentId) documents.versions(documentId).then(setList).catch((e) => setError(toAppError(e).message)); }, [open, documentId]);
  return (
    <Modal open={open} onClose={onClose} title="Version history">
      {error && <Alert tone="error">{error}</Alert>}
      {!list ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-plum-500" /> : (
        <ul className="divide-y divide-plum-100 dark:divide-plum-800">
          {list.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span><b>v{v.version}</b> · {v.note ?? 'Saved'} · <span className="text-plum-500">{formatDateTime(v.created_at)}</span></span>
              <Button size="sm" variant="secondary" onClick={async () => onRestore(await documents.version(v.id))}>Restore</Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
