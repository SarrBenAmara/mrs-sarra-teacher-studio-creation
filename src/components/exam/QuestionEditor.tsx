import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { KIND_LABELS, LETTERS, gapAnswers, type ExamImage, type ExamMeta, type Question } from '@/doc/examSchema';
import { uid } from '@/doc/examFactory';
import { compressImage } from '@/doc/examExporter';
import { ai } from '@/lib/ai';
import { toAppError } from '@/lib/errors';
import { Alert, Badge, Button, Input, Textarea } from '../ui';

type Upd = (q: Question) => void;

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-2">{children}</div>;
}
function Small({ children }: { children: ReactNode }) {
  return <span className="text-[11px] font-bold uppercase tracking-wide text-plum-500">{children}</span>;
}
const num = (v: string, min = 0) => Math.max(min, Number(v.replace(',', '.')) || 0);

export function ImagePicker({ image, onChange, label = 'Add picture' }: { image: ExamImage | null; onChange: (img: ExamImage | null) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        setBusy(true); setErr(null);
        try { onChange(await compressImage(f)); } catch (x) { setErr(toAppError(x, 'file_failed').message); } finally { setBusy(false); }
      }} />
      {image ? (
        <div className="space-y-2 rounded-xl bg-plum-50/60 p-2 dark:bg-plum-900/60">
          <div className="flex flex-wrap items-center gap-2">
            <img src={image.dataUrl} alt="" className="h-16 rounded border border-plum-100 bg-white object-contain dark:border-plum-700" />
            <Button size="sm" variant="ghost" onClick={() => ref.current?.click()}>Replace</Button>
            <Button size="sm" variant="ghost" onClick={() => onChange(null)} icon={<X className="h-3.5 w-3.5" />}>Remove</Button>
          </div>
          <label className="flex items-center gap-3 text-xs font-bold text-plum-700 dark:text-plum-200">
            <span className="w-14">Size</span>
            <input type="range" min={15} max={100} step={5} value={image.size ?? 70} className="flex-1 accent-plum-700"
              onChange={(e) => onChange({ ...image, size: Number(e.target.value) })} />
            <span className="w-10 text-right">{image.size ?? 70}%</span>
          </label>
          <div className="flex items-center gap-3 text-xs font-bold text-plum-700 dark:text-plum-200">
            <span className="w-14">Position</span>
            {(['left', 'center', 'right'] as const).map((a) => (
              <button key={a} type="button" onClick={() => onChange({ ...image, align: a })}
                className={`rounded-full px-3 py-1 ${ (image.align ?? 'left') === a ? 'bg-plum-700 text-white' : 'bg-white ring-1 ring-plum-200 dark:bg-plum-900 dark:ring-plum-700'}`}>
                {a === 'left' ? 'Left' : a === 'center' ? 'Centre' : 'Right'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-xs font-bold text-plum-700 dark:text-plum-200">
            <span className="w-14">Caption</span>
            <input value={image.caption ?? ''} maxLength={300} placeholder="Optional, e.g. Figure 1 — a plant cell"
              onChange={(e) => onChange({ ...image, caption: e.target.value })}
              className="flex-1 rounded-lg border border-plum-200 bg-white px-2 py-1 text-sm font-normal dark:border-plum-700 dark:bg-plum-950" />
          </label>
          <p className="text-[11px] text-plum-500">The preview on the right updates as you change these.</p>
        </div>
      ) : (
        <Button size="sm" variant="secondary" loading={busy} onClick={() => ref.current?.click()} icon={<ImagePlus className="h-4 w-4" />}>{label}</Button>
      )}
      {err && <Alert tone="error">{err}</Alert>}
    </div>
  );
}

/** Click on the picture to place label points; each point gets an answer. */
function DiagramEditor({ q, set }: { q: Extract<Question, { kind: 'diagram' }>; set: Upd }) {
  const order = q.points.map((p, i) => ({ ...p, i })).sort((a, b) => a.y - b.y);
  const rank = new Map(order.map((o, k) => [o.i, k + 1]));
  return (
    <div className="space-y-3">
      <ImagePicker image={q.image} label="Upload the diagram" onChange={(image) => set({ ...q, image, points: image ? q.points : [], answers: image ? q.answers : q.answers })} />
      {q.image && (
        <>
          <p className="text-xs text-plum-600 dark:text-plum-300">Click on the picture where each label line should point. Click a number to remove it.
            {q.points.length === 0 && <> If your picture already has its own blanks (e.g. a flowchart with a word bank), add no points: it can then fill the whole page width — set <b>Size</b> to 100%.</>}</p>
          <div className="relative inline-block max-w-full cursor-crosshair select-none" onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
            if (q.points.length >= 20) return;
            set({ ...q, points: [...q.points, { x, y }], answers: [...q.answers, ''] });
          }}>
            <img src={q.image.dataUrl} alt="Diagram" className="max-h-80 max-w-full rounded border border-plum-100" draggable={false} />
            {q.points.map((p, i) => (
              <button key={i} type="button" title="Remove this point"
                onClick={(e) => { e.stopPropagation(); set({ ...q, points: q.points.filter((_, j) => j !== i), answers: q.answers.filter((_, j) => j !== i) }); }}
                className="absolute grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white"
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>{rank.get(i)}</button>
            ))}
          </div>
        </>
      )}
      {q.points.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {order.map((o, k) => (
            <label key={o.i} className="flex items-center gap-2 text-sm">
              <Badge tone="pink">{k + 1}</Badge>
              <Input placeholder="Correct label" value={q.answers[o.i] ?? ''} onChange={(e) => { const a = [...q.answers]; a[o.i] = e.target.value; set({ ...q, answers: a }); }} />
            </label>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-plum-700" checked={q.showWordBox} onChange={(e) => set({ ...q, showWordBox: e.target.checked })} />Show the labels in a word box for students</label>
    </div>
  );
}

function KindEditor({ q, set }: { q: Question; set: Upd }) {
  switch (q.kind) {
    case 'mcq':
      return (
        <div className="space-y-4">
          {q.items.map((it, i) => (
            <div key={it.id} className="space-y-2 rounded-xl bg-warm-50 p-3 dark:bg-plum-950/60">
              <Row>
                <span className="pt-2 text-sm font-bold">{i + 1}.</span>
                <Textarea rows={2} className="flex-1" value={it.stem} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, stem: e.target.value } : x)) })} />
                <Button size="sm" variant="ghost" aria-label="Remove question" onClick={() => set({ ...q, items: q.items.filter((x) => x.id !== it.id) })} disabled={q.items.length === 1}><Trash2 className="h-4 w-4" /></Button>
              </Row>
              {it.options.map((o, k) => (
                <Row key={k}>
                  <label className="flex items-center gap-1 pt-2 text-xs" title="Correct answer">
                    <input type="radio" name={`c-${it.id}`} checked={it.answer === k} className="accent-green-600" onChange={() => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, answer: k } : x)) })} />
                    <b>{LETTERS[k]}.</b>
                  </label>
                  <Input className="flex-1" value={o} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, options: x.options.map((y, j) => (j === k ? e.target.value : y)) } : x)) })} />
                  <Button size="sm" variant="ghost" aria-label="Remove option" disabled={it.options.length <= 2}
                    onClick={() => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, options: x.options.filter((_, j) => j !== k), answer: x.answer >= k && x.answer > 0 ? x.answer - (x.answer === k ? 0 : 1) : x.answer } : x)) })}><X className="h-3.5 w-3.5" /></Button>
                </Row>
              ))}
              {it.options.length < 8 && <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, options: [...x.options, ''] } : x)) })}>Option</Button>}
              <p className="text-[11px] text-green-700 dark:text-green-300">Tick the correct answer (green). It goes in the answer key only.</p>
            </div>
          ))}
          <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => set({ ...q, items: [...q.items, { id: uid(), stem: '', options: ['', '', '', ''], answer: 0 }] })}>Add question</Button>
        </div>
      );
    case 'trueFalse':
      return (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-plum-700" checked={q.justify} onChange={(e) => set({ ...q, justify: e.target.checked })} />Students must justify their answer (adds a line)</label>
          {q.items.map((it, i) => (
            <div key={it.id} className="space-y-2 rounded-xl bg-warm-50 p-3 dark:bg-plum-950/60">
              <Row>
                <span className="pt-2 text-sm font-bold">{i + 1}.</span>
                <Input className="flex-1" value={it.statement} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, statement: e.target.value } : x)) })} />
                <select className="input !w-28" value={it.answer ? 'T' : 'F'} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, answer: e.target.value === 'T' } : x)) })}><option value="T">True</option><option value="F">False</option></select>
                <Button size="sm" variant="ghost" disabled={q.items.length === 1} onClick={() => set({ ...q, items: q.items.filter((x) => x.id !== it.id) })} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
              </Row>
              <Input placeholder="Explanation for the answer key (optional)" value={it.explanation} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, explanation: e.target.value } : x)) })} />
            </div>
          ))}
          <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => set({ ...q, items: [...q.items, { id: uid(), statement: '', answer: true, explanation: '' }] })}>Add statement</Button>
        </div>
      );
    case 'shortAnswer':
      return (
        <div className="space-y-3">
          {q.items.map((it, i) => (
            <div key={it.id} className="space-y-2 rounded-xl bg-warm-50 p-3 dark:bg-plum-950/60">
              <Row>
                <Input className="!w-16" placeholder={q.items.length > 1 ? `${'abcdefghij'[i]})` : ''} value={it.label} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, label: e.target.value } : x)) })} aria-label="Label" />
                <Textarea rows={2} className="flex-1" value={it.prompt} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, prompt: e.target.value } : x)) })} />
                <Button size="sm" variant="ghost" disabled={q.items.length === 1} onClick={() => set({ ...q, items: q.items.filter((x) => x.id !== it.id) })} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
              </Row>
              <Row>
                <label className="flex items-center gap-1 text-xs"><Small>Marks</Small><Input className="!w-16" inputMode="decimal" value={it.marks ?? ''} placeholder="—" onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, marks: e.target.value === '' ? null : num(e.target.value) } : x)) })} /></label>
                <label className="flex items-center gap-1 text-xs"><Small>Lines</Small><Input className="!w-16" type="number" min={0} max={40} value={it.lines} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, lines: Math.min(40, num(e.target.value)) } : x)) })} /></label>
                <label className="flex items-center gap-1 pt-1 text-xs"><input type="checkbox" className="accent-plum-700" checked={it.working} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, working: e.target.checked } : x)) })} />Working box (calculation)</label>
              </Row>
              <Textarea rows={2} placeholder="Answer / marking points (answer key only)" className="border-green-200 dark:border-green-900" value={it.answer} onChange={(e) => set({ ...q, items: q.items.map((x) => (x.id === it.id ? { ...x, answer: e.target.value } : x)) })} />
            </div>
          ))}
          <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => set({ ...q, items: [...q.items, { id: uid(), label: '', prompt: '', marks: null, lines: 2, working: false, answer: '' }] })}>Add part (a, b, c…)</Button>
        </div>
      );
    case 'matching': {
      const rows = Math.max(q.left.length, q.right.length);
      return (
        <div className="space-y-2">
          <p className="text-xs text-plum-500">Write each item and its correct answer <b>on the same row</b>, then click <b>Mix up the answers</b>. The paper shows two boxed columns with dots to join, and a grid to write the letters.</p>
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} className="grid grid-cols-[1.25rem_minmax(0,1fr)_1.25rem_minmax(0,1fr)_4.5rem_2rem] items-start gap-2">
              <span className="pt-2 text-sm font-bold">{r + 1}</span>
              <Textarea rows={1} className="min-h-[2.5rem]" value={q.left[r] ?? ''} onChange={(e) => { const l = [...q.left]; l[r] = e.target.value; set({ ...q, left: l }); }} />
              <span className="pt-2 text-sm font-bold">{LETTERS[r]}</span>
              <Textarea rows={1} className="min-h-[2.5rem]" value={q.right[r] ?? ''} onChange={(e) => { const rr = [...q.right]; rr[r] = e.target.value; set({ ...q, right: rr }); }} />
              {r < q.left.length ? (
                <select className="input" title={`Correct letter for ${r + 1}`} value={q.answers[r] ?? 0} onChange={(e) => { const a = [...q.answers]; a[r] = Number(e.target.value); set({ ...q, answers: a }); }}>
                  {q.right.map((_, k) => <option key={k} value={k}>{LETTERS[k]}</option>)}
                </select>
              ) : <span />}
              <Button size="sm" variant="ghost" disabled={rows <= 2} aria-label="Remove row"
                onClick={() => set({ ...q, left: q.left.filter((_, j) => j !== r), right: q.right.filter((_, j) => j !== r), answers: q.answers.filter((_, j) => j !== r).map((a) => (a > r ? a - 1 : a === r ? 0 : a)) })}><X className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => {
              // keep each pair together, then shuffle the right column
              const pairs = q.left.map((_, i) => q.right[q.answers[i] ?? i] ?? '');
              const extra = q.right.filter((_, k) => !q.answers.includes(k));
              const all = [...pairs, ...extra];
              let order = all.map((_, k) => k);
              for (let t = 0; t < 10; t++) {
                order = [...order].sort(() => Math.random() - 0.5);
                if (order.every((v, i) => v !== i) || order.length < 2) break;
              }
              const right = order.map((k) => all[k]);
              set({ ...q, right, answers: q.left.map((_, i) => order.indexOf(i)) });
            }}>Mix up the answers</Button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-plum-700" checked={q.showLetters !== false}
              onChange={(e) => set({ ...q, showLetters: e.target.checked })} />Show letters A, B, C… and an answer line (untick: students only draw lines)</label>
          {rows < 12 && <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => set({ ...q, left: [...q.left, ''], right: [...q.right, ''], answers: [...q.answers, q.right.length] })}>Add row</Button>}
          </div>
        </div>
      );
    }
    case 'gapFill': {
      const ans = gapAnswers(q.text);
      return (
        <div className="space-y-2">
          <Textarea rows={5} value={q.text} onChange={(e) => set({ ...q, text: e.target.value })} />
          <p className="text-xs text-plum-500">Put each missing word in double square brackets, e.g. <code>The [[nucleus]] controls the cell.</code> · {ans.length} gap(s): <b>{ans.join(', ') || '—'}</b></p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-plum-700" checked={q.wordBank} onChange={(e) => set({ ...q, wordBank: e.target.checked })} />Show a word box</label>
          {q.wordBank && <Input placeholder="Extra distractor words, separated by commas" value={q.extraWords.join(', ')} onChange={(e) => set({ ...q, extraWords: e.target.value.split(',').map((w) => w.trim()).filter(Boolean) })} />}
        </div>
      );
    }
    case 'diagram':
      return <DiagramEditor q={q} set={set} />;
    case 'passage':
      return (
        <div className="space-y-2">
          <Textarea rows={8} value={q.text} onChange={(e) => set({ ...q, text: e.target.value })} />
          <Input placeholder="Source (optional)" value={q.source} onChange={(e) => set({ ...q, source: e.target.value })} />
        </div>
      );
    case 'writing':
      return (
        <div className="space-y-2">
          <Textarea rows={3} value={q.prompt} onChange={(e) => set({ ...q, prompt: e.target.value })} />
          <label className="flex items-center gap-2 text-xs"><Small>Answer lines</Small><Input className="!w-20" type="number" min={1} max={60} value={q.lines} onChange={(e) => set({ ...q, lines: Math.max(1, Math.min(60, num(e.target.value, 1))) })} /></label>
          <Textarea rows={3} placeholder="Marking guidance (answer key only)" value={q.guidance} onChange={(e) => set({ ...q, guidance: e.target.value })} />
        </div>
      );
  }
}

export function QuestionEditor({ q, number, meta, partTitle, onChange, onDelete, onMove }: {
  q: Question; number: number; meta: ExamMeta; partTitle: string;
  onChange: Upd; onDelete: () => void; onMove: (d: -1 | 1) => void;
}) {
  const [aiOpen, setAiOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(q.kind === 'mcq' || q.kind === 'trueFalse' ? 4 : 3);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runAI = async () => {
    setBusy(true); setErr(null);
    try {
      const res = await ai.generateQuestion({
        mode: 'question', meta: { subject: meta.subject, yearGroup: meta.yearGroup, examType: meta.examType, totalMarks: meta.totalMarks, title: meta.title },
        question: { kind: q.kind, marks: q.marks || 4, topic, partTitle, count }
      });
      const g = res.question;
      if (q.kind === 'diagram' && g.kind === 'diagram') {
        // keep the teacher's picture and points; take the AI's labels/instructions
        onChange({ ...q, instructions: g.instructions || q.instructions, answers: q.points.length ? g.answers.slice(0, q.points.length).concat(Array(Math.max(0, q.points.length - g.answers.length)).fill('')) : g.answers });
      } else {
        onChange({ ...g, id: q.id, image: q.image } as Question);
      }
      setAiOpen(false);
      if (res.verificationNotes.length) setErr(`Note: ${res.verificationNotes.join(' ')}`);
    } catch (e) { setErr(toAppError(e).message); } finally { setBusy(false); }
  };

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{q.kind === 'passage' ? 'Text' : `Question ${number}`}</Badge>
        <Badge tone="grey">{KIND_LABELS[q.kind]}</Badge>
        <div className="ml-auto flex items-center gap-1">
          {q.kind !== 'passage' && <Button size="sm" variant="ghost" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => setAiOpen(!aiOpen)}>Write with AI</Button>}
          <Button size="sm" variant="ghost" onClick={() => onMove(-1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => onMove(1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => { if (confirm('Delete this question?')) onDelete(); }} aria-label="Delete question"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {aiOpen && (
        <div className="space-y-2 rounded-xl bg-lavender-50 p-3 dark:bg-plum-800/60">
          <Textarea rows={2} placeholder="Topic / what to test, e.g. “photosynthesis and the role of chlorophyll”" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            {['mcq', 'trueFalse', 'shortAnswer', 'matching'].includes(q.kind) && (
              <label className="flex items-center gap-1 text-xs"><Small>Items</Small><Input className="!w-16" type="number" min={1} max={20} value={count} onChange={(e) => setCount(Math.max(1, Math.min(20, num(e.target.value, 1))))} /></label>
            )}
            <span className="text-xs text-plum-500">Worth {q.marks || 4} marks · includes the answer key · replaces this question's content</span>
            <Button size="sm" className="ml-auto" onClick={runAI} loading={busy} disabled={!topic.trim()} icon={busy ? <Loader2 className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}>Generate</Button>
          </div>
        </div>
      )}
      {err && <Alert tone={err.startsWith('Note:') ? 'info' : 'error'} onClose={() => setErr(null)}>{err}</Alert>}
      {q.kind !== 'passage' && (
        <div className="grid gap-2 sm:grid-cols-[1fr_90px]">
          <Input value={q.title} placeholder="Heading, e.g. Multiple choice" onChange={(e) => onChange({ ...q, title: e.target.value })} aria-label="Heading" />
          <label className="flex items-center gap-1"><Small>Marks</Small><Input inputMode="decimal" value={q.marks} onChange={(e) => onChange({ ...q, marks: num(e.target.value) })} aria-label="Marks" /></label>
        </div>
      )}
      {q.kind === 'passage' && <Input value={q.title} placeholder="Heading (optional), e.g. Read the text below." onChange={(e) => onChange({ ...q, title: e.target.value })} />}
      {q.kind !== 'passage' && <Input value={q.instructions} placeholder="Instruction, e.g. Circle ONE answer for each question." onChange={(e) => onChange({ ...q, instructions: e.target.value })} aria-label="Instruction" />}
      {q.kind !== 'diagram' && <ImagePicker image={q.image} onChange={(image) => onChange({ ...q, image } as Question)} />}
      <KindEditor q={q} set={onChange} />
    </div>
  );
}
