/**
 * "Make SEN version": creates a NEW exam from the current one, using only the question types
 * chosen here. The original exam is not changed.
 * Step 1 (no AI): convert what can be converted safely.
 * Step 2 (optional AI): rewrite the remaining open questions (explanations, essays) into allowed types.
 */
import { HeartHandshake } from 'lucide-react';
import { useState } from 'react';
import { Alert, Button, Modal } from '@/components/ui';
import type { ExamDocument, Question } from '@/doc/examSchema';
import { DEFAULT_SEN_OPTIONS, SEN_KINDS, SEN_KIND_LABELS, senLeftovers, toSenExam, type SenKind, type SenOptions } from '@/doc/senConvert';
import { ai } from '@/lib/ai';
import { documents } from '@/lib/db';
import { toAppError } from '@/lib/errors';

export function SenDialog({ open, onClose, doc, folder, onCreated }: {
  open: boolean; onClose: () => void; doc: ExamDocument; folder?: string | null; onCreated: (id: string) => void;
}) {
  const [o, setO] = useState<SenOptions>(DEFAULT_SEN_OPTIONS);
  const [useAI, setUseAI] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = toSenExam(doc, o);
  const toggle = (k: SenKind) => setO({ ...o, kinds: o.kinds.includes(k) ? o.kinds.filter((x) => x !== k) : [...o.kinds, k] });

  const create = async () => {
    setError(null);
    const { doc: sen, needsAI, changes } = toSenExam(doc, o);
    const notes: string[] = [];
    const aiKinds = o.kinds.filter((k) => k !== 'diagram');
    if (needsAI.length && useAI && aiKinds.length) {
      setBusy(`The AI is adapting ${needsAI.length} question${needsAI.length > 1 ? 's' : ''}… (up to 2 minutes)`);
      try {
        const qs = sen.parts.flatMap((p) => p.questions).filter((q) => needsAI.includes(q.id)).map((q) => ({ ...q, image: null }));
        const res = await ai.adaptForSen({
          mode: 'sen',
          meta: { subject: doc.meta.subject, yearGroup: doc.meta.yearGroup, examType: doc.meta.examType, totalMarks: doc.meta.totalMarks, title: doc.meta.title },
          sen: { kinds: aiKinds, threeChoices: o.threeChoices, questions: qs }
        });
        const byId = new Map(res.questions.map((q) => [q.id, q]));
        sen.parts = sen.parts.map((p) => ({
          ...p,
          questions: p.questions.map((q) => {
            const a = byId.get(q.id);
            return a ? ({ ...a, id: q.id, marks: q.marks, image: q.image } as Question) : q;
          })
        }));
        notes.push(...res.verificationNotes);
      } catch (e) {
        notes.push(`The AI could not adapt the open questions (${toAppError(e).message}). Change them yourself or use "Write with AI" on each one.`);
      }
    }
    const left = senLeftovers(sen, o);
    for (const l of left) notes.push(`${l.label} is still a "${l.kind === 'writing' ? 'writing' : l.kind === 'shortAnswer' ? 'short answer' : l.kind}" question — change it to an SEN type (or delete it and add a new one).`);
    if (sen.parts.some((p) => p.questions.some((q) => q.kind === 'diagram' && !q.image))) notes.push('Upload the diagram picture(s) before printing.');
    notes.push('Check the SEN paper with the student support plans before printing.');
    sen.verificationNotes = notes.slice(0, 30).map((n) => n.slice(0, 600));
    setBusy('Saving the SEN copy…');
    try {
      const id = await documents.createExam(sen, { folder: folder ?? null });
      setBusy(null);
      onCreated(id);
      if (changes.length) console.info('SEN changes:', changes);
    } catch (e) {
      setBusy(null);
      setError(toAppError(e).message);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Make an SEN version">
      <div className="space-y-4 text-sm">
        <p className="text-plum-700 dark:text-plum-200">
          Creates a <b>new exam</b> for your SEN students with the same content and the same total marks. Your original exam is not changed.
          The cover page stays identical; the copy is marked “(SEN)” only in your library.
        </p>

        <div>
          <p className="mb-2 font-bold text-plum-900 dark:text-plum-50">Question types allowed</p>
          <div className="space-y-1.5">
            {SEN_KINDS.map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" className="accent-plum-700" checked={o.kinds.includes(k)} onChange={() => toggle(k)} />
                {SEN_KIND_LABELS[k]}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="font-bold text-plum-900 dark:text-plum-50">Layout</p>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={o.largePrint} onChange={(e) => setO({ ...o, largePrint: e.target.checked })} />Large print (bigger text and more space)</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={o.threeChoices} onChange={(e) => setO({ ...o, threeChoices: e.target.checked })} />Only 3 choices in multiple-choice questions</label>
        </div>

        <div className="rounded-xl bg-plum-50 p-3 dark:bg-plum-900">
          <p><b>{preview.changes.length}</b> change(s) can be made automatically.</p>
          {preview.needsAI.length > 0 && (
            <>
              <p className="mt-1"><b>{preview.needsAI.length}</b> question(s) need rewriting (open answers, explanations or essays).</p>
              <label className="mt-2 flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} />Let the AI rewrite them (same knowledge, same marks)</label>
            </>
          )}
        </div>

        {o.kinds.length === 0 && <Alert tone="warning">Choose at least one question type.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {busy && <Alert tone="info">{busy}</Alert>}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={!!busy}>Cancel</Button>
          <Button onClick={create} loading={!!busy} disabled={o.kinds.length === 0} icon={<HeartHandshake className="h-4 w-4" />}>Create SEN copy</Button>
        </div>
      </div>
    </Modal>
  );
}
