import { AlertTriangle, Check } from 'lucide-react';
import { useState } from 'react';
import type { MemoryProposal } from '@/lib/ai';
import { memories, type Memory, type MemoryScope } from '@/lib/db';
import { toAppError } from '@/lib/errors';
import { Alert, Badge, Button, Input, Select, Textarea } from './ui';

export const CATEGORIES = ['instruction', 'methodology', 'formatting', 'terminology', 'assessment', 'homework', 'differentiation', 'other'];
export const SCOPES: { value: MemoryScope; label: string }[] = [
  { value: 'global', label: 'Everywhere (global)' },
  { value: 'document_type', label: 'This document type' },
  { value: 'subject', label: 'This subject' },
  { value: 'year_group', label: 'This year group' },
  { value: 'document', label: 'One document only' }
];
export const DOC_TYPES = ['lesson_plan', 'worksheet', 'exam', 'presentation'];

export function scopeText(m: { scope: string; scope_value: string | null }) {
  if (m.scope === 'global') return 'Global';
  if (m.scope === 'document') return 'One document';
  return `${m.scope.replace('_', ' ')}: ${m.scope_value?.replace('_', ' ')}`;
}

interface Editable extends MemoryProposal { selected: boolean }

/**
 * Shows AI-proposed rules for the teacher to edit and approve.
 * Nothing becomes a permanent instruction until she presses Approve.
 */
export function MemoryReview({
  proposals, conflicts = [], source, onSaved, onCancel
}: {
  proposals: MemoryProposal[];
  conflicts?: { existing: string; proposal_index: number; explanation: string }[];
  source: Memory['source'];
  onSaved: (saved: Memory[]) => void;
  onCancel: () => void;
}) {
  const [items, setItems] = useState<Editable[]>(proposals.map((p) => ({ ...p, selected: true })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upd = (i: number, patch: Partial<Editable>) => setItems((a) => a.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const approve = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved: Memory[] = [];
      for (const p of items.filter((x) => x.selected)) {
        if (p.scope !== 'global' && !p.scope_value?.trim()) throw new Error(`Please give a value for the scope of: “${p.instruction}”`);
        saved.push(await memories.create({
          instruction: p.instruction.trim(), category: p.category, scope: p.scope,
          scope_value: p.scope === 'global' ? null : p.scope_value!.trim(), priority: p.priority, source
        }));
      }
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error && !('code' in e) ? e.message : toAppError(e, 'database').message);
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="space-y-3">
        <Alert tone="info">No new reusable rule was found — it may already be saved, or it only applies to this document.</Alert>
        <div className="flex justify-end"><Button variant="secondary" onClick={onCancel}>Close</Button></div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-plum-600 dark:text-plum-300">Review each proposed rule. Edit anything, untick what you don’t want, then approve.</p>
      {error && <Alert tone="error">{error}</Alert>}
      {items.map((p, i) => {
        const conflict = conflicts.filter((c) => c.proposal_index === i);
        return (
          <div key={i} className={`rounded-xl p-3 ring-1 ${p.selected ? 'bg-lavender-50 ring-plum-200 dark:bg-plum-800/50 dark:ring-plum-700' : 'opacity-60 ring-plum-100 dark:ring-plum-800'}`}>
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={p.selected} onChange={(e) => upd(i, { selected: e.target.checked })} className="mt-2 h-4 w-4 accent-plum-700" />
              <Textarea rows={2} value={p.instruction} onChange={(e) => upd(i, { instruction: e.target.value })} aria-label="Rule" />
            </label>
            <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-4">
              <Select value={p.category} onChange={(e) => upd(i, { category: e.target.value })} aria-label="Category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
              <Select value={p.scope} onChange={(e) => upd(i, { scope: e.target.value as MemoryScope })} aria-label="Scope">{SCOPES.filter((s) => s.value !== 'document').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
              {p.scope === 'document_type'
                ? <Select value={p.scope_value ?? ''} onChange={(e) => upd(i, { scope_value: e.target.value })} aria-label="Document type"><option value="">Choose…</option>{DOC_TYPES.map((d) => <option key={d} value={d}>{d.replace('_', ' ')}</option>)}</Select>
                : <Input disabled={p.scope === 'global'} placeholder={p.scope === 'subject' ? 'e.g. English' : p.scope === 'year_group' ? 'e.g. Year 9' : '—'} value={p.scope_value ?? ''} onChange={(e) => upd(i, { scope_value: e.target.value })} aria-label="Scope value" />}
              <label className="flex items-center gap-2 text-xs text-plum-600 dark:text-plum-300">Priority
                <input type="range" min={0} max={100} value={p.priority} onChange={(e) => upd(i, { priority: Number(e.target.value) })} className="flex-1 accent-plum-700" />
                <Badge>{p.priority}</Badge>
              </label>
            </div>
            {p.rationale && <p className="mt-1 pl-6 text-xs text-plum-500">{p.rationale}</p>}
            {conflict.map((c, k) => (
              <p key={k} className="mt-2 flex gap-1 pl-6 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5 shrink-0" />Conflicts with “{c.existing}”: {c.explanation}</p>
            ))}
          </div>
        );
      })}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={approve} loading={busy} disabled={!items.some((x) => x.selected)} icon={<Check className="h-4 w-4" />}>Approve {items.filter((x) => x.selected).length} rule(s)</Button>
      </div>
    </div>
  );
}
