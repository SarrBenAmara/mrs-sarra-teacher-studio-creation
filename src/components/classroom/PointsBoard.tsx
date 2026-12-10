/**
 * Class points. Plus points are celebrated (sound, confetti, "+1" bubble, milestone banners).
 * Minus points are gentle: a soft sound, a calm amber "−1" and "You can win it back!" —
 * or, with "Hide minuses", they are only recorded for the teacher and never shown.
 */
import { CheckSquare, Undo2, Users } from 'lucide-react';
import { useState } from 'react';
import { score, type ClassRow, type PointEvent, type Reason, type Student } from '@/lib/classroom';
import { confetti, sfx } from '@/lib/sfx';

interface Floater { id: number; x: number; y: number; text: string; good: boolean }
interface Banner { text: string; sub?: string; good: boolean }

export function PointsBoard({ cls, onChange, big }: { cls: ClassRow; onChange: (c: ClassRow) => void; big: boolean }) {
  const [target, setTarget] = useState<{ ids: string[]; x: number; y: number } | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [bump, setBump] = useState<Record<string, 'up' | 'down'>>({});
  const [view, setView] = useState<'students' | 'teams'>('students');
  const st = cls.settings;
  const shown = (s: Student) => (st.hideMinuses ? s.plus : score(s));

  const award = (ids: string[], r: Reason, at: { x: number; y: number }) => {
    const good = r.points > 0;
    const events: PointEvent[] = ids.map((id) => ({ at: new Date().toISOString(), studentId: id, delta: r.points, reason: r.label }));
    let milestone: Student | null = null;
    const students = cls.students.map((s) => {
      if (!ids.includes(s.id)) return s;
      const next = good ? { ...s, plus: s.plus + r.points } : { ...s, minus: s.minus + r.points };
      if (good && st.milestone > 0 && Math.floor(shown(next) / st.milestone) > Math.floor(shown(s) / st.milestone)) milestone = next;
      return next;
    });
    onChange({ ...cls, students, history: [...events.reverse(), ...cls.history].slice(0, 500) });

    // feedback
    const fid = Date.now();
    const text = `${good ? '+' : '−'}${Math.abs(r.points)} ${r.emoji}`;
    if (good || !st.hideMinuses) {
      setFloaters((f) => [...f, { id: fid, x: at.x, y: at.y, text, good }]);
      setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== fid)), 1400);
      setBump(Object.fromEntries(ids.map((id) => [id, good ? 'up' : 'down'])));
      setTimeout(() => setBump({}), 700);
    }
    if (good) {
      if (st.sounds) (ids.length > 3 ? sfx.fanfare() : sfx.plus());
      confetti({ x: at.x, y: at.y, count: ids.length > 3 ? 160 : 50, spread: ids.length > 3 ? 1.6 : 0.8 });
      const names = ids.length === cls.students.length ? 'Everyone' : ids.length > 3 ? `${ids.length} students` : cls.students.filter((s) => ids.includes(s.id)).map((s) => s.name).join(' & ');
      setBanner({ text: `${names}: ${r.emoji} ${r.label}!`, good: true });
    } else if (!st.hideMinuses) {
      if (st.sounds) sfx.minus();
      setBanner({ text: `${r.emoji} ${r.label}`, sub: 'You can win it back! 💪', good: false });
    } else {
      setBanner({ text: 'Noted ✓', sub: 'Only you can see this.', good: false });
    }
    if (milestone) {
      const m = milestone as Student;
      setTimeout(() => {
        if (st.sounds) sfx.fanfare();
        confetti({ count: 220, spread: 2 });
        setBanner({ text: `🏆 ${m.emoji} ${m.name} reached ${shown(m)} points!`, sub: 'Amazing work!', good: true });
      }, 600);
    }
    setTimeout(() => setBanner(null), milestone ? 3600 : 2000);
    setTarget(null);
    setSelected([]); setSelectMode(false);
  };

  const undo = () => {
    const last = cls.history[0];
    if (!last) return;
    const batch = cls.history.filter((h) => h.at === last.at && h.reason === last.reason);
    const students = cls.students.map((s) => {
      const ev = batch.find((b) => b.studentId === s.id);
      if (!ev) return s;
      return ev.delta > 0 ? { ...s, plus: s.plus - ev.delta } : { ...s, minus: s.minus - ev.delta };
    });
    onChange({ ...cls, students, history: cls.history.slice(batch.length) });
  };

  const open = (ids: string[], e: React.MouseEvent) => setTarget({ ids, x: e.clientX, y: e.clientY });
  const leaders = [...cls.students].sort((a, b) => shown(b) - shown(a)).filter((s) => shown(s) > 0).slice(0, 3);
  const teamTotal = (tid: string) => cls.students.filter((s) => s.team === tid).reduce((a, s) => a + shown(s), 0);
  const cell = big ? 'min-w-[7.5rem]' : 'min-w-[6rem]';

  if (!cls.students.length) return <p className="p-6 text-center text-lg text-slate-600">Add students to this class (⚙️ Class settings) to start giving points.</p>;

  return (
    <div className="relative">
      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={(e) => open(cls.students.map((s) => s.id), e)} className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-600">🎉 Whole class</button>
        <button onClick={() => { setSelectMode((m) => !m); setSelected([]); }} className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold shadow ${selectMode ? 'bg-plum-700 text-white' : 'bg-white text-slate-700'}`}>
          <CheckSquare className="h-4 w-4" />{selectMode ? 'Cancel selecting' : 'Select several'}
        </button>
        {selectMode && selected.length > 0 && (
          <button onClick={(e) => open(selected, e)} className="rounded-full bg-plum-700 px-4 py-2 text-sm font-bold text-white shadow">Give points to {selected.length}</button>
        )}
        {cls.teams.length > 0 && (
          <button onClick={() => setView((v) => (v === 'students' ? 'teams' : 'students'))} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-700 shadow">
            <Users className="h-4 w-4" />{view === 'students' ? 'Show teams' : 'Show students'}
          </button>
        )}
        <button onClick={undo} disabled={!cls.history.length} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-700 shadow disabled:opacity-40"><Undo2 className="h-4 w-4" />Undo</button>
      </div>

      {st.showLeaders && leaders.length > 0 && (
        <div className="mb-3 flex items-end justify-center gap-3">
          {[leaders[1], leaders[0], leaders[2]].map((s, i) => s && (
            <div key={s.id} className="rounded-t-2xl bg-white/80 px-4 pt-2 text-center shadow" style={{ paddingBottom: i === 1 ? 24 : i === 0 ? 14 : 6 }}>
              <div className="text-3xl">{['🥈', '🥇', '🥉'][i]}</div>
              <div className="font-bold text-slate-800">{s.emoji} {s.name}</div>
              <div className="text-sm font-bold text-emerald-700">{shown(s)}</div>
            </div>
          ))}
        </div>
      )}

      {view === 'teams' && cls.teams.length > 0 ? (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${big ? 220 : 180}px, 1fr))` }}>
          {cls.teams.map((t) => {
            const ids = cls.students.filter((s) => s.team === t.id).map((s) => s.id);
            return (
              <button key={t.id} onClick={(e) => ids.length && open(ids, e)} className="rounded-3xl bg-white p-4 text-center shadow-md transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="text-5xl">{t.emoji}</div>
                <div className="mt-1 text-xl font-bold text-slate-800">{t.name}</div>
                <div className="text-4xl font-black text-emerald-600">{teamTotal(t.id)}</div>
                <div className="mt-1 text-xs text-slate-500">{ids.length} students</div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${big ? 150 : 120}px, 1fr))` }}>
          {cls.students.map((s) => {
            const v = shown(s);
            const sel = selected.includes(s.id);
            const team = cls.teams.find((t) => t.id === s.team);
            return (
              <button key={s.id}
                onClick={(e) => selectMode ? setSelected((x) => (x.includes(s.id) ? x.filter((i) => i !== s.id) : [...x, s.id])) : open([s.id], e)}
                className={`relative ${cell} rounded-3xl bg-white p-3 text-center shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${sel ? 'ring-4 ring-plum-500' : ''} ${bump[s.id] === 'up' ? 'animate-[pop_.5s_ease]' : bump[s.id] === 'down' ? 'animate-[wobble_.5s_ease]' : ''}`}>
                {team && <span className="absolute left-2 top-2 text-sm" title={team.name}>{team.emoji}</span>}
                {sel && <span className="absolute right-2 top-2 text-sm">✅</span>}
                <div className={big ? 'text-6xl' : 'text-5xl'}>{s.emoji}</div>
                <div className="mt-1 truncate font-bold text-slate-800">{s.name}</div>
                <div className={`mx-auto mt-1 inline-block min-w-[2.5rem] rounded-full px-3 py-0.5 text-2xl font-black ${v > 0 ? 'bg-emerald-100 text-emerald-700' : v < 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>{v}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* reason picker */}
      {target && (
        <div className="fixed inset-0 z-40" onMouseDown={() => setTarget(null)}>
          <div onMouseDown={(e) => e.stopPropagation()} className="absolute w-[300px] rounded-3xl bg-white p-3 shadow-2xl ring-1 ring-black/10"
            style={{ left: Math.min(target.x, innerWidth - 316), top: Math.min(target.y, innerHeight - 380) }}>
            <p className="mb-2 px-1 text-sm font-bold text-slate-700">
              {target.ids.length === 1 ? `${cls.students.find((s) => s.id === target.ids[0])?.emoji} ${cls.students.find((s) => s.id === target.ids[0])?.name}` : target.ids.length === cls.students.length ? 'Whole class' : `${target.ids.length} students`}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {st.plusReasons.map((r) => (
                <button key={r.label} onClick={() => award(target.ids, r, target)} className="rounded-2xl bg-emerald-50 p-2 text-left font-bold text-emerald-800 hover:bg-emerald-100">
                  <span className="text-xl">{r.emoji}</span> <span className="text-sm">{r.label}</span> <span className="float-right text-xs text-emerald-600">+{r.points}</span>
                </button>
              ))}
            </div>
            {st.minusReasons.length > 0 && (
              <>
                <p className="mb-1 mt-3 px-1 text-xs font-semibold text-slate-400">Needs work {st.hideMinuses && '(only you see this)'}</p>
                <div className="flex flex-wrap gap-1">
                  {st.minusReasons.map((r) => (
                    <button key={r.label} onClick={() => award(target.ids, r, target)} className="rounded-xl bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-amber-50">
                      {r.emoji} {r.label} <span className="text-amber-600">{r.points}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* +1 bubbles */}
      {floaters.map((f) => (
        <div key={f.id} className={`pointer-events-none fixed z-50 animate-[floatup_1.4s_ease-out_forwards] text-3xl font-black drop-shadow ${f.good ? 'text-emerald-500' : 'text-amber-500'}`} style={{ left: f.x - 20, top: f.y - 30 }}>{f.text}</div>
      ))}

      {/* banner */}
      {banner && (
        <div className="pointer-events-none fixed inset-x-0 top-8 z-50 flex justify-center">
          <div className={`animate-[pop_.4s_ease] rounded-3xl px-8 py-4 text-center shadow-2xl ${banner.good ? 'bg-emerald-500 text-white' : 'bg-amber-100 text-amber-900'}`}>
            <p className="text-2xl font-black">{banner.text}</p>
            {banner.sub && <p className="text-base font-semibold">{banner.sub}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
