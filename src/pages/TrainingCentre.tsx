import { Archive, Award, Brain, Download, Edit3, History, ListChecks, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, MemoryReview, SCOPES, DOC_TYPES, scopeText } from '@/components/MemoryReview';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea, formatDate, formatDateTime } from '@/components/ui';
import { ai, type MemoryProposal } from '@/lib/ai';
import { backup, corrections, downloadJson, examples, memories, type Correction, type Example, type Memory, type MemoryScope } from '@/lib/db';
import { toAppError } from '@/lib/errors';

type Tab = 'teach' | 'memories' | 'examples' | 'corrections' | 'backup';

const PRESETS: Record<string, string[]> = {
  instruction: ['Always use measurable learning objectives.', 'Use British English unless otherwise specified.', 'Never place lesson sections next to each other.'],
  methodology: ['Begin every lesson with a short retrieval starter.', 'Include at least one pair or group activity.', 'End with a plenary that checks every objective.'],
  formatting: ['Do not reduce the font size excessively when a document contains too much information.', 'Always create separate answer keys for examinations.', 'Keep each timed activity in its own section.']
};

export default function TrainingCentre() {
  const [tab, setTab] = useState<Tab>('teach');
  const [list, setList] = useState<Memory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = async () => {
    try { setList(await memories.list()); } catch (e) { setError(toAppError(e, 'database').message); setList([]); }
  };
  useEffect(() => { reload(); }, []);

  const pending = (list ?? []).filter((m) => m.approval_status === 'proposed');
  const tabs: { id: Tab; label: string; icon: typeof Brain; count?: number }[] = [
    { id: 'teach', label: 'Teach', icon: Sparkles },
    { id: 'memories', label: 'Saved memory', icon: ListChecks, count: (list ?? []).filter((m) => m.approval_status === 'approved').length },
    { id: 'examples', label: 'Approved examples', icon: Award },
    { id: 'corrections', label: 'Corrections', icon: History },
    { id: 'backup', label: 'Import · Export · Backup', icon: Archive }
  ];

  return (
    <div className="fade-in">
      <PageHeader icon={<Brain className="h-6 w-6" />} title="AI Training Centre" subtitle="Teach your AI your way. Rules are stored in your database and survive logouts, devices and provider changes." />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${tab === t.id ? 'bg-plum-700 text-white' : 'bg-white text-plum-700 ring-1 ring-plum-200 dark:bg-plum-900 dark:text-plum-100 dark:ring-plum-700'}`}>
            <t.icon className="h-4 w-4" />{t.label}{t.count != null && <span className="rounded-full bg-white/20 px-1.5 text-xs">{t.count}</span>}
          </button>
        ))}
      </div>
      {error && <div className="mb-4"><Alert tone="error" onClose={() => setError(null)}>{error}</Alert></div>}
      {pending.length > 0 && tab !== 'memories' && (
        <div className="mb-4"><Alert tone="warning" action={<Button size="sm" variant="secondary" onClick={() => setTab('memories')}>Review</Button>}>{pending.length} rule(s) are waiting for your approval.</Alert></div>
      )}
      {tab === 'teach' && <Teach onSaved={reload} existing={list ?? []} />}
      {tab === 'memories' && (list ? <MemoryManager list={list} reload={reload} /> : <PersonaLoader />)}
      {tab === 'examples' && <Examples />}
      {tab === 'corrections' && <Corrections />}
      {tab === 'backup' && <Backup reload={reload} />}
    </div>
  );
}

// ------------------------------------------------------------------ teach
function Teach({ onSaved, existing }: { onSaved: () => void; existing: Memory[] }) {
  const [category, setCategory] = useState<'instruction' | 'methodology' | 'formatting'>('instruction');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [review, setReview] = useState<{ proposals: MemoryProposal[]; conflicts: { existing: string; proposal_index: number; explanation: string }[] } | null>(null);
  const [similar, setSimilar] = useState<{ instruction: string; similarity: number }[] | null>(null);

  const propose = async () => {
    setBusy(true); setError(null); setSuccess(null);
    try {
      const res = await ai.proposeMemory({ kind: 'instruction', text });
      setReview({ proposals: res.proposals.map((p) => ({ ...p, category: p.category === 'other' ? category : p.category })), conflicts: res.conflicts });
    } catch (e) {
      setError(`${toAppError(e).message}\nYou can still save the rule exactly as written.`);
    } finally { setBusy(false); }
  };

  const saveExact = async (force = false) => {
    setBusy(true); setError(null); setSuccess(null);
    try {
      if (!force) {
        const sim = await memories.similar(text.trim(), 0.45);
        if (sim.length) { setSimilar(sim); setBusy(false); return; }
      }
      await memories.create({ instruction: text.trim(), category, scope: 'global', scope_value: null, priority: /\b(always|never|must)\b/i.test(text) ? 75 : 55, source: 'manual' });
      setText(''); setSimilar(null); setSuccess('Saved permanently.'); onSaved();
    } catch (e) { setError(toAppError(e, 'database').message); } finally { setBusy(false); }
  };

  const counts = useMemo(() => Object.fromEntries(['instruction', 'methodology', 'formatting'].map((c) => [c, existing.filter((m) => m.category === c && m.approval_status === 'approved').length])), [existing]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card title="Teach a new rule" icon={<Sparkles className="h-5 w-5" />}>
        <div className="mb-3 flex flex-wrap gap-2">
          {(['instruction', 'methodology', 'formatting'] as const).map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={`rounded-full px-3 py-1 text-xs font-bold ${category === c ? 'bg-plum-100 text-plum-800 ring-1 ring-plum-300 dark:bg-plum-700 dark:text-white' : 'text-plum-600 dark:text-plum-300'}`}>
              {c === 'instruction' ? 'Permanent instructions' : c === 'methodology' ? 'Teaching methodology' : 'Formatting preferences'} ({counts[c]})
            </button>
          ))}
        </div>
        <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write naturally, e.g. “For Year 9 English, always include a vocabulary starter, and never give homework on Fridays.”" />
        <div className="mt-2 flex flex-wrap gap-1">
          {PRESETS[category].map((p) => <button key={p} onClick={() => setText(p)} className="rounded-full bg-lavender-50 px-2.5 py-1 text-xs text-plum-700 hover:bg-lavender-100 dark:bg-plum-800 dark:text-plum-200">{p}</button>)}
        </div>
        {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
        {success && <div className="mt-3"><Alert tone="success" onClose={() => setSuccess(null)}>{success}</Alert></div>}
        {similar && (
          <div className="mt-3"><Alert tone="warning" title="Similar rules already exist" action={<div className="flex gap-2"><Button size="sm" onClick={() => saveExact(true)}>Save anyway</Button><Button size="sm" variant="ghost" onClick={() => setSimilar(null)}>Cancel</Button></div>}>
            {similar.map((s) => `• ${s.instruction} (${Math.round(s.similarity * 100)}% similar)`).join('\n')}
          </Alert></div>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={text.trim().length < 3} loading={busy && !review} onClick={() => saveExact()}>Save exactly as written</Button>
          <Button disabled={text.trim().length < 3} loading={busy} onClick={propose} icon={<Sparkles className="h-4 w-4" />}>Extract rules with AI</Button>
        </div>
        <p className="mt-3 text-xs text-plum-500">“Extract rules with AI” turns your words into clear, scoped rules and checks them against what you have already taught. Nothing is stored until you approve it.</p>
      </Card>
      <Card title="How memory is used">
        <ol className="list-decimal space-y-2 pl-4 text-sm text-plum-700 dark:text-plum-200">
          <li>Every generation retrieves only the rules that match its document type, subject and year group.</li>
          <li>More specific rules and higher priorities win.</li>
          <li>Instructions you type in the Lesson Planner override saved rules for that lesson.</li>
          <li>Uploaded files are never treated as instructions.</li>
        </ol>
      </Card>
      <Modal open={!!review} onClose={() => setReview(null)} title="Approve proposed rules" wide>
        {review && <MemoryReview proposals={review.proposals} conflicts={review.conflicts} source="ai_proposed" onCancel={() => setReview(null)} onSaved={(s) => { setReview(null); setText(''); setSuccess(`${s.length} rule(s) saved permanently.`); onSaved(); }} />}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ manage
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
function jaccard(a: string, b: string) {
  const A = words(a), B = words(b);
  const inter = [...A].filter((w) => B.has(w)).length;
  return inter / Math.max(1, A.size + B.size - inter);
}
const NEG = /\b(never|don't|do not|avoid|no)\b/i;
const POS = /\b(always|must|should)\b/i;

function MemoryManager({ list, reload }: { list: Memory[]; reload: () => Promise<void> }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [scope, setScope] = useState('');
  const [status, setStatus] = useState<'approved' | 'proposed' | 'inactive' | ''>('');
  const [edit, setEdit] = useState<Memory | null>(null);
  const [error, setError] = useState<string | null>(null);

  const issues = useMemo(() => {
    const out = new Map<string, string[]>();
    const active = list.filter((m) => m.is_active && m.approval_status === 'approved');
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const a = active[i], b = active[j];
      const sameScope = a.scope === b.scope && (a.scope_value ?? '') === (b.scope_value ?? '');
      const sim = jaccard(a.instruction, b.instruction);
      let msg: string | null = null;
      if (sim >= 0.6 && sameScope) msg = 'Possible duplicate of';
      else if (sim >= 0.35 && ((NEG.test(a.instruction) && POS.test(b.instruction) && !NEG.test(b.instruction)) || (NEG.test(b.instruction) && POS.test(a.instruction) && !NEG.test(a.instruction)))) msg = 'May conflict with';
      if (msg) {
        out.set(a.id, [...(out.get(a.id) ?? []), `${msg} “${b.instruction}”`]);
        out.set(b.id, [...(out.get(b.id) ?? []), `${msg} “${a.instruction}”`]);
      }
    }
    return out;
  }, [list]);

  const filtered = list.filter((m) =>
    (!q || m.instruction.toLowerCase().includes(q.toLowerCase())) && (!cat || m.category === cat) && (!scope || m.scope === scope) &&
    (!status || (status === 'inactive' ? !m.is_active : m.approval_status === status && m.is_active))
  );

  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await reload(); } catch (e) { setError(toAppError(e, 'database').message); } };

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_160px_170px_160px]">
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-plum-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search memories…" className="pl-9" aria-label="Search memories" /></div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Scope"><option value="">All scopes</option>{SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status"><option value="">Any status</option><option value="approved">Active</option><option value="proposed">Awaiting approval</option><option value="inactive">Disabled</option></Select>
      </div>
      {error && <Alert tone="error" onClose={() => setError(null)}>{error}</Alert>}
      {issues.size > 0 && <Alert tone="warning">{issues.size} rule(s) look duplicated or conflicting — they are marked below.</Alert>}
      {filtered.length === 0 ? <EmptyState title={list.length ? 'No memories match' : 'No memories yet'}>Teach your first rule in the Teach tab.</EmptyState> : (
        <ul className="space-y-2">
          {filtered.map((m) => (
            <li key={m.id} className={`card p-4 ${!m.is_active ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-plum-900 dark:text-plum-50">{m.instruction}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge>{m.category}</Badge><Badge tone="pink">{scopeText(m)}</Badge><Badge tone="grey">priority {m.priority}</Badge><Badge tone="grey">{m.source.replace('_', ' ')}</Badge>
                    {m.approval_status === 'proposed' && <Badge tone="amber">awaiting approval</Badge>}
                    {!m.is_active && <Badge tone="grey">disabled</Badge>}
                    <span className="text-[11px] text-plum-400">created {formatDate(m.created_at)} · updated {formatDate(m.updated_at)}</span>
                  </div>
                  {issues.get(m.id)?.map((i) => <p key={i} className="mt-1 text-xs text-amber-700 dark:text-amber-300">⚠ {i}</p>)}
                </div>
                <div className="flex items-center gap-1">
                  {m.approval_status === 'proposed' ? (
                    <>
                      <Button size="sm" onClick={() => run(() => memories.update(m.id, { approval_status: 'approved' }))}>Approve</Button>
                      <Button size="sm" variant="ghost" onClick={() => run(() => memories.update(m.id, { approval_status: 'rejected', is_active: false }))}>Reject</Button>
                    </>
                  ) : (
                    <label className="flex items-center gap-1 text-xs font-bold text-plum-600 dark:text-plum-300" title="Enable or disable">
                      <input type="checkbox" checked={m.is_active} onChange={(e) => run(() => memories.update(m.id, { is_active: e.target.checked }))} className="h-4 w-4 accent-plum-700" />On
                    </label>
                  )}
                  <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEdit(m)}><Edit3 className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => { if (confirm('Delete this memory permanently?')) run(() => memories.remove(m.id)); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <EditMemory memory={edit} onClose={() => setEdit(null)} onSaved={async () => { setEdit(null); await reload(); }} />
    </div>
  );
}

function EditMemory({ memory, onClose, onSaved }: { memory: Memory | null; onClose: () => void; onSaved: () => void }) {
  const [m, setM] = useState<Memory | null>(memory);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setM(memory), [memory]);
  if (!m) return null;
  const save = async () => {
    if (m.scope !== 'global' && !m.scope_value?.trim()) return setError('Choose a value for this scope.');
    try {
      await memories.update(m.id, { instruction: m.instruction.trim(), category: m.category, scope: m.scope, scope_value: m.scope === 'global' ? null : m.scope_value, priority: m.priority });
      onSaved();
    } catch (e) { setError(toAppError(e, 'database').message); }
  };
  return (
    <Modal open onClose={onClose} title="Edit memory">
      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Instruction"><Textarea rows={3} value={m.instruction} onChange={(e) => setM({ ...m, instruction: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category"><Select value={m.category} onChange={(e) => setM({ ...m, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Scope"><Select value={m.scope} onChange={(e) => setM({ ...m, scope: e.target.value as MemoryScope })}>{SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select></Field>
          {m.scope !== 'global' && (
            <Field label="Applies to">{m.scope === 'document_type'
              ? <Select value={m.scope_value ?? ''} onChange={(e) => setM({ ...m, scope_value: e.target.value })}><option value="">Choose…</option>{DOC_TYPES.map((d) => <option key={d} value={d}>{d.replace('_', ' ')}</option>)}</Select>
              : <Input value={m.scope_value ?? ''} onChange={(e) => setM({ ...m, scope_value: e.target.value })} />}</Field>
          )}
          <Field label={`Priority (${m.priority})`}><input type="range" min={0} max={100} value={m.priority} onChange={(e) => setM({ ...m, priority: Number(e.target.value) })} className="w-full accent-plum-700" /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ examples & corrections
function Examples() {
  const [list, setList] = useState<Example[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => examples.list().then(setList).catch((e) => { setError(toAppError(e).message); setList([]); });
  useEffect(() => { load(); }, []);
  if (!list) return <PersonaLoader />;
  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Alert tone="info">Open any document and choose <b>Mark as excellent example</b>. The AI then uses the closest examples (same type, preferably same subject) as a style guide. A snapshot is kept even if the original document is later deleted.</Alert>
      {list.length === 0 ? <EmptyState title="No approved examples yet" action={<Link to="/documents" className="font-bold text-plum-700 underline dark:text-plum-200">Open the Document Library</Link>} /> : list.map((e) => (
        <div key={e.id} className="card flex items-center gap-3 p-4">
          <Award className="h-5 w-5 text-amber-500" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{e.document_id ? <Link to={`/documents/${e.document_id}`} className="hover:underline">{e.title}</Link> : e.title}</p>
            <p className="text-xs text-plum-500">{[e.doc_type.replace('_', ' '), e.subject, e.year_group, formatDate(e.created_at)].filter(Boolean).join(' · ')}{e.notes ? ` — ${e.notes}` : ''}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={async () => { if (confirm('Remove this approved example?')) { await examples.remove(e.id); load(); } }} aria-label="Remove example"><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
    </div>
  );
}

function Corrections() {
  const [list, setList] = useState<Correction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { corrections.list(100).then(setList).catch((e) => { setError(toAppError(e).message); setList([]); }); }, []);
  if (!list) return <PersonaLoader />;
  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      {list.length === 0 ? <EmptyState title="No corrections yet">When you edit an AI-generated section, you will be asked whether the AI should learn from it.</EmptyState> : list.map((c) => (
        <details key={c.id} className="card p-4">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <b className="flex-1">{c.section_kind?.replace(/_/g, ' ') ?? 'Section'}</b>
            <Badge tone="pink">{c.apply_scope.replace('_', ' ')}</Badge>{c.memory_id && <Badge tone="green">rule saved</Badge>}
            <span className="text-xs text-plum-500">{formatDateTime(c.created_at)}</span>
          </summary>
          <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
            <div><p className="label">Before</p><pre className="whitespace-pre-wrap rounded-lg bg-red-50 p-2 dark:bg-red-950/30">{c.original_text}</pre></div>
            <div><p className="label">After</p><pre className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/30">{c.corrected_text}</pre></div>
          </div>
        </details>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ backup
function Backup({ reload }: { reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const stamp = new Date().toISOString().slice(0, 10);
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ tone: 'error', text: toAppError(e).message }); } finally { setBusy(null); }
  };
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {msg && <div className="md:col-span-3"><Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert></div>}
      <Card title="Export memories" icon={<Download className="h-5 w-5" />}>
        <p className="mb-4 text-sm text-plum-600 dark:text-plum-300">A portable JSON file of every rule, with scope and priority. Use it to move your AI’s knowledge anywhere.</p>
        <Button loading={busy === 'mem'} onClick={() => run('mem', async () => downloadJson(await backup.exportMemories(), `teacher-studio-memories-${stamp}.json`))}>Export memories</Button>
      </Card>
      <Card title="Import memories" icon={<Upload className="h-5 w-5" />}>
        <p className="mb-4 text-sm text-plum-600 dark:text-plum-300">Adds rules from an export. Exact duplicates are skipped; nothing is overwritten.</p>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (f) run('imp', async () => { const r = await backup.importMemories(JSON.parse(await f.text())); await reload(); setMsg({ tone: 'success', text: `Imported ${r.added} rule(s); skipped ${r.skipped}.` }); });
        }} />
        <Button variant="secondary" loading={busy === 'imp'} onClick={() => file.current?.click()}>Choose file…</Button>
      </Card>
      <Card title="Full backup" icon={<Archive className="h-5 w-5" />}>
        <p className="mb-4 text-sm text-plum-600 dark:text-plum-300">Everything you own: profile, settings, memories, corrections, examples, templates, documents and their versions.</p>
        <Button variant="secondary" loading={busy === 'all'} onClick={() => run('all', async () => downloadJson(await backup.exportAll(), `teacher-studio-backup-${stamp}.json`))}>Download backup</Button>
      </Card>
    </div>
  );
}
