/** Class settings: students (names + avatars), teams, point reasons, display options and history. */
import { Plus, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, Input, Modal, Textarea } from '@/components/ui';
import { AVATARS, TEAM_EMOJIS, parseNames, shuffle, uid, type ClassRow, type Reason } from '@/lib/classroom';

type Tab = 'students' | 'teams' | 'points' | 'history';

export function ClassManager({ cls, onChange, onDelete, onClose }: {
  cls: ClassRow; onChange: (c: ClassRow) => void; onDelete: () => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('students');
  const [paste, setPaste] = useState('');
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const [teamCount, setTeamCount] = useState(4);
  const set = (patch: Partial<ClassRow>) => onChange({ ...cls, ...patch });
  const setSt = (patch: Partial<ClassRow['settings']>) => set({ settings: { ...cls.settings, ...patch } });

  const reasons = (key: 'plusReasons' | 'minusReasons', sign: 1 | -1) => (
    <div className="space-y-1">
      {cls.settings[key].map((r, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input className="w-14 text-center" value={r.emoji} maxLength={4} onChange={(e) => setSt({ [key]: cls.settings[key].map((x, j) => (j === i ? { ...x, emoji: e.target.value } : x)) })} />
          <Input className="flex-1" value={r.label} maxLength={30} onChange={(e) => setSt({ [key]: cls.settings[key].map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
          <Input className="w-16" type="number" min={1} max={5} value={Math.abs(r.points)} onChange={(e) => setSt({ [key]: cls.settings[key].map((x, j) => (j === i ? { ...x, points: sign * Math.min(5, Math.max(1, Number(e.target.value) || 1)) } : x)) })} />
          <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => setSt({ [key]: cls.settings[key].filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
      {cls.settings[key].length < 10 && (
        <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setSt({ [key]: [...cls.settings[key], { label: sign > 0 ? 'New reason' : 'Needs work', emoji: sign > 0 ? '⭐' : '🔔', points: sign } as Reason] })}>Add reason</Button>
      )}
    </div>
  );

  return (
    <Modal open onClose={onClose} title={`Class settings — ${cls.name}`} wide>
      <div className="mb-4 flex flex-wrap gap-1">
        {(['students', 'teams', 'points', 'history'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 text-sm font-bold ${tab === t ? 'bg-plum-700 text-white' : 'bg-plum-50 text-plum-700 dark:bg-plum-800 dark:text-plum-100'}`}>
            {t === 'students' ? `Students (${cls.students.length})` : t === 'teams' ? 'Teams' : t === 'points' ? 'Points & display' : 'History'}
          </button>
        ))}
      </div>

      {tab === 'students' && (
        <div className="space-y-3">
          <Field label="Class name"><Input value={cls.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} /></Field>
          <div className="grid max-h-[45vh] gap-1 overflow-y-auto sm:grid-cols-2">
            {cls.students.map((s) => (
              <div key={s.id} className="relative flex items-center gap-1">
                <button className="rounded-lg bg-plum-50 px-2 py-1 text-xl dark:bg-plum-800" onClick={() => setEmojiFor(emojiFor === s.id ? null : s.id)} title="Change avatar">{s.emoji}</button>
                <Input className="flex-1" value={s.name} maxLength={40} onChange={(e) => set({ students: cls.students.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) })} />
                <Button size="sm" variant="ghost" aria-label="Remove student" onClick={() => confirm(`Remove ${s.name}?`) && set({ students: cls.students.filter((x) => x.id !== s.id) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                {emojiFor === s.id && (
                  <div className="absolute left-0 top-10 z-10 grid w-64 grid-cols-6 gap-1 rounded-xl bg-white p-2 shadow-xl ring-1 ring-black/10">
                    {AVATARS.map((a) => <button key={a} className="rounded p-1 text-xl hover:bg-plum-50" onClick={() => { set({ students: cls.students.map((x) => (x.id === s.id ? { ...x, emoji: a } : x)) }); setEmojiFor(null); }}>{a}</button>)}
                  </div>
                )}
              </div>
            ))}
          </div>
          <Field label="Add students" hint="Paste names, one per line (or separated by commas). First names are enough.">
            <Textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Adam\nSalma\nYoussef'} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Plus className="h-4 w-4" />} disabled={!parseNames(paste).length || cls.students.length >= 60}
              onClick={() => {
                const names = parseNames(paste).slice(0, 60 - cls.students.length);
                set({ students: [...cls.students, ...names.map((n, i) => ({ id: uid(), name: n, emoji: AVATARS[(cls.students.length + i) % AVATARS.length], plus: 0, minus: 0, team: null }))] });
                setPaste('');
              }}>Add {parseNames(paste).length || ''} student(s)</Button>
            <Button size="sm" variant="secondary" onClick={() => set({ students: cls.students.map((s) => ({ ...s, emoji: AVATARS[Math.floor(Math.random() * AVATARS.length)] })) })}>🎲 Random avatars</Button>
          </div>
        </div>
      )}

      {tab === 'teams' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Number of teams"><Input type="number" min={2} max={12} value={teamCount} onChange={(e) => setTeamCount(Math.min(12, Math.max(2, Number(e.target.value) || 2)))} className="w-24" /></Field>
            <Button icon={<Shuffle className="h-4 w-4" />} onClick={() => {
              const teams = Array.from({ length: teamCount }, (_, i) => ({ id: uid(), name: `Team ${i + 1}`, emoji: TEAM_EMOJIS[i % TEAM_EMOJIS.length] }));
              const order = shuffle(cls.students);
              set({ teams, students: cls.students.map((s) => ({ ...s, team: teams[order.indexOf(s) % teamCount].id })) });
            }}>Make random teams</Button>
            {cls.teams.length > 0 && <Button variant="ghost" onClick={() => set({ teams: [], students: cls.students.map((s) => ({ ...s, team: null })) })}>Remove teams</Button>}
          </div>
          {cls.teams.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {cls.teams.map((t) => (
                <div key={t.id} className="rounded-2xl bg-plum-50 p-3 dark:bg-plum-900">
                  <div className="mb-2 flex gap-1">
                    <Input className="w-14 text-center" value={t.emoji} maxLength={4} onChange={(e) => set({ teams: cls.teams.map((x) => (x.id === t.id ? { ...x, emoji: e.target.value } : x)) })} />
                    <Input value={t.name} maxLength={30} onChange={(e) => set({ teams: cls.teams.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)) })} />
                  </div>
                  {cls.students.filter((s) => s.team === t.id).map((s) => (
                    <div key={s.id} className="flex items-center justify-between text-sm">
                      <span>{s.emoji} {s.name}</span>
                      <select className="rounded border px-1 text-xs" value={s.team ?? ''} onChange={(e) => set({ students: cls.students.map((x) => (x.id === s.id ? { ...x, team: e.target.value || null } : x)) })}>
                        {cls.teams.map((o) => <option key={o.id} value={o.id}>{o.emoji} {o.name}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'points' && (
        <div className="space-y-4">
          <div><p className="mb-1 font-bold text-emerald-700">Plus points ✨</p>{reasons('plusReasons', 1)}</div>
          <div><p className="mb-1 font-bold text-amber-700">Needs work</p>{reasons('minusReasons', -1)}</div>
          <div className="space-y-2 rounded-2xl bg-plum-50 p-3 text-sm dark:bg-plum-900">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={cls.settings.hideMinuses} onChange={(e) => setSt({ hideMinuses: e.target.checked })} /><span><b>Hide minuses from the class</b> — they're recorded for you only; the board shows plus points.</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={cls.settings.showLeaders} onChange={(e) => setSt({ showLeaders: e.target.checked })} /><span>Show a top-3 podium</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-plum-700" checked={cls.settings.sounds} onChange={(e) => setSt({ sounds: e.target.checked })} /><span>Sounds</span></label>
            <label className="flex items-center gap-2">Big celebration every <Input type="number" min={0} max={100} className="w-20" value={cls.settings.milestone} onChange={(e) => setSt({ milestone: Math.max(0, Number(e.target.value) || 0) })} /> points (0 = off)</label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => confirm('Start a new week? Everyone goes back to 0. (History is kept.)') && set({ students: cls.students.map((s) => ({ ...s, plus: 0, minus: 0 })) })}>Reset all points to 0</Button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="max-h-[55vh] space-y-1 overflow-y-auto text-sm">
          {!cls.history.length && <p className="text-plum-500">No points given yet.</p>}
          {cls.history.slice(0, 200).map((h, i) => {
            const s = cls.students.find((x) => x.id === h.studentId);
            return (
              <div key={i} className="flex items-center justify-between rounded-lg px-2 py-1 odd:bg-plum-50/60 dark:odd:bg-plum-900/60">
                <span>{s ? `${s.emoji} ${s.name}` : '(removed student)'} — {h.reason}</span>
                <span className={`font-bold ${h.delta > 0 ? 'text-emerald-600' : 'text-amber-600'}`}>{h.delta > 0 ? '+' : ''}{h.delta}</span>
                <span className="text-xs text-plum-400">{new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-5 flex justify-between">
        <Button variant="danger" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => confirm(`Delete the class "${cls.name}" and all its points? This cannot be undone.`) && onDelete()}>Delete class</Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
