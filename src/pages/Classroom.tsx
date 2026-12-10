/**
 * Classroom Screen: a board for the projector with class points and classroom tools
 * (timer, name picker, groups, noise meter, traffic light, work symbols, instructions, dice).
 * Classes and points are saved in her private database; the board layout is remembered on this device.
 */
import {
  AlarmClock, Clock3, Dices, Maximize2, Minimize2, MonitorPlay, Palette, Settings2, Shuffle, Timer, TrafficCone,
  Type, Users, Volume2, X, Hand, Plus, Minus, Star
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ClassManager } from '@/components/classroom/ClassManager';
import { PointsBoard } from '@/components/classroom/PointsBoard';
import {
  ClockWidget, DiceWidget, GroupMakerWidget, NamePickerWidget, NoiseWidget, StopwatchWidget, TextWidget, TimerWidget,
  TrafficLightWidget, WorkSymbolsWidget
} from '@/components/classroom/Widgets';
import { Alert, Button, Field, Input, PageHeader, Textarea } from '@/components/ui';
import { classroom, parseNames, type ClassRow } from '@/lib/classroom';
import { toAppError } from '@/lib/errors';

type Kind = 'timer' | 'stopwatch' | 'clock' | 'picker' | 'groups' | 'noise' | 'traffic' | 'symbols' | 'text' | 'dice';
interface Placed { id: string; kind: Kind; x: number; y: number; size: 0 | 1 | 2; text?: string }

const TOOLS: { kind: Kind; label: string; icon: ReactNode }[] = [
  { kind: 'timer', label: 'Timer', icon: <Timer className="h-5 w-5" /> },
  { kind: 'stopwatch', label: 'Stopwatch', icon: <AlarmClock className="h-5 w-5" /> },
  { kind: 'clock', label: 'Clock', icon: <Clock3 className="h-5 w-5" /> },
  { kind: 'picker', label: 'Name picker', icon: <Shuffle className="h-5 w-5" /> },
  { kind: 'groups', label: 'Groups', icon: <Users className="h-5 w-5" /> },
  { kind: 'noise', label: 'Noise meter', icon: <Volume2 className="h-5 w-5" /> },
  { kind: 'traffic', label: 'Traffic light', icon: <TrafficCone className="h-5 w-5" /> },
  { kind: 'symbols', label: 'Work symbols', icon: <Hand className="h-5 w-5" /> },
  { kind: 'text', label: 'Instructions', icon: <Type className="h-5 w-5" /> },
  { kind: 'dice', label: 'Dice', icon: <Dices className="h-5 w-5" /> }
];
const TITLES = Object.fromEntries(TOOLS.map((t) => [t.kind, t.label])) as Record<Kind, string>;
const BACKGROUNDS = [
  'linear-gradient(135deg,#FDE68A,#FBCFE8,#C7D2FE)', 'linear-gradient(135deg,#A7F3D0,#BAE6FD)', 'linear-gradient(135deg,#FBCFE8,#DDD6FE)',
  'linear-gradient(135deg,#FED7AA,#FECACA)', 'linear-gradient(135deg,#1E3A8A,#6D28D9)', 'linear-gradient(135deg,#064E3B,#0F766E)',
  'radial-gradient(circle at 20% 20%,#FEF3C7,#FDE68A 40%,#F59E0B)', '#F8FAFC', '#1F2937'
];
const FONT = [14, 18, 24];

// small per-device convenience storage (layout, background, last class)
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

export default function Classroom() {
  const [classes, setClasses] = useState<ClassRow[] | null>(null);
  const [cid, setCid] = useState<string | null>(() => load('cr.class', null));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [manage, setManage] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNames, setNewNames] = useState('');
  const [widgets, setWidgets] = useState<Placed[]>(() => load('cr.widgets', []));
  const [bg, setBg] = useState<string>(() => load('cr.bg', BACKGROUNDS[0]));
  const [showPoints, setShowPoints] = useState<boolean>(() => load('cr.points', true));
  const [bgOpen, setBgOpen] = useState(false);
  const [full, setFull] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();

  useEffect(() => {
    classroom.list().then((c) => {
      setClasses(c);
      if (!c.find((x) => x.id === cid)) setCid(c[0]?.id ?? null);
      if (!c.length) setCreating(true);
    }).catch((e) => { setError(toAppError(e).message); setClasses([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => keep('cr.class', cid), [cid]);
  useEffect(() => keep('cr.widgets', widgets), [widgets]);
  useEffect(() => keep('cr.bg', bg), [bg]);
  useEffect(() => keep('cr.points', showPoints), [showPoints]);
  useEffect(() => {
    const h = () => setFull(document.fullscreenElement === board.current);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  const cls = classes?.find((c) => c.id === cid) ?? null;

  const update = useCallback((c: ClassRow) => {
    setClasses((all) => (all ?? []).map((x) => (x.id === c.id ? c : x)));
    setSaving('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      classroom.save(c).then(() => setSaving('saved')).catch((e) => { setSaving('idle'); setError(toAppError(e).message); });
    }, 700);
  }, []);

  const create = async () => {
    setError(null);
    try {
      const c = await classroom.create(newName.trim() || 'My class', parseNames(newNames));
      setClasses((all) => [...(all ?? []), c]);
      setCid(c.id); setCreating(false); setNewName(''); setNewNames('');
    } catch (e) { setError(toAppError(e).message); }
  };

  const add = (kind: Kind) => {
    const r = board.current?.getBoundingClientRect();
    const n = widgets.length;
    const W = r?.width ?? 1000, H = r?.height ?? 700;
    setWidgets((w) => [...w, { id: Math.random().toString(36).slice(2), kind, x: Math.max(8, Math.min(W - 340, W / 2 - 160 + (n % 5) * 36)), y: Math.max(60, Math.min(H - 380, 90 + (n % 5) * 36)), size: 1 }]);
  };
  const move = (id: string, patch: Partial<Placed>) => setWidgets((w) => w.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void board.current?.requestFullscreen?.();
  };

  const dark = bg === '#1F2937' || bg.includes('#1E3A8A') || bg.includes('#064E3B');

  return (
    <div>
      {!full && (
        <PageHeader icon={<MonitorPlay className="h-6 w-6" />} title="Classroom Screen"
          subtitle="Points, timers, name picker, groups, noise meter and more — click Present to show it on the board."
          actions={<>
            {classes && classes.length > 0 && (
              <select className="input w-48" value={cid ?? ''} onChange={(e) => setCid(e.target.value)} aria-label="Class">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New class</Button>
            {cls && <Button variant="secondary" icon={<Settings2 className="h-4 w-4" />} onClick={() => setManage(true)}>Class settings</Button>}
            <Button icon={<Maximize2 className="h-4 w-4" />} onClick={toggleFull}>Present</Button>
          </>} />
      )}

      {error && <div className="mb-3"><Alert tone="error" onClose={() => setError(null)}>{error}</Alert></div>}

      {creating && !full && (
        <div className="card mb-4 space-y-3 p-4">
          <h2 className="font-display text-lg font-semibold text-plum-900 dark:text-plum-50">New class</h2>
          <Field label="Class name"><Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Year 9 ICT" maxLength={80} /></Field>
          <Field label="Students" hint="Paste the names, one per line. First names are enough. You can add more later.">
            <Textarea rows={5} value={newNames} onChange={(e) => setNewNames(e.target.value)} placeholder={'Adam\nSalma\nYoussef'} />
          </Field>
          <div className="flex gap-2">
            <Button onClick={create}>Create class{parseNames(newNames).length ? ` (${parseNames(newNames).length} students)` : ''}</Button>
            {!!classes?.length && <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>}
          </div>
        </div>
      )}

      {/* the board */}
      <div ref={board} className={`relative overflow-hidden ${full ? 'h-screen w-screen p-5' : 'min-h-[80vh] rounded-3xl p-4 shadow-inner'}`} style={{ background: bg }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className={`font-display text-2xl font-semibold ${dark ? 'text-white' : 'text-slate-800'}`}>{cls ? cls.name : 'Classroom'}</h2>
          <span className={`text-xs ${dark ? 'text-white/70' : 'text-slate-500'}`}>{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved ✓' : ''}</span>
        </div>

        {showPoints && cls && <div className="pb-28"><PointsBoard cls={cls} onChange={update} big={full} /></div>}
        {!cls && !creating && classes && <p className="text-lg text-slate-600">Create a class to start.</p>}

        {widgets.map((w) => (
          <WidgetFrame key={w.id} w={w} onMove={(p) => move(w.id, p)} onClose={() => setWidgets((x) => x.filter((y) => y.id !== w.id))} boardRef={board}
            onFront={() => setWidgets((x) => (x[x.length - 1]?.id === w.id ? x : [...x.filter((y) => y.id !== w.id), w]))}>
            {w.kind === 'timer' && <TimerWidget sounds={cls?.settings.sounds ?? true} />}
            {w.kind === 'stopwatch' && <StopwatchWidget />}
            {w.kind === 'clock' && <ClockWidget />}
            {w.kind === 'picker' && <NamePickerWidget students={cls?.students ?? []} sounds={cls?.settings.sounds ?? true} />}
            {w.kind === 'groups' && <GroupMakerWidget students={cls?.students ?? []} />}
            {w.kind === 'noise' && <NoiseWidget sounds={cls?.settings.sounds ?? true} />}
            {w.kind === 'traffic' && <TrafficLightWidget />}
            {w.kind === 'symbols' && <WorkSymbolsWidget />}
            {w.kind === 'text' && <TextWidget value={w.text ?? ''} onChange={(t) => move(w.id, { text: t })} />}
            {w.kind === 'dice' && <DiceWidget sounds={cls?.settings.sounds ?? true} />}
          </WidgetFrame>
        ))}

        {/* dock */}
        <div className="absolute inset-x-0 bottom-3 z-30 flex justify-center px-2">
          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl bg-white/90 p-1.5 shadow-xl ring-1 ring-black/5 backdrop-blur">
            <button onClick={() => setShowPoints((s) => !s)} title="Class points"
              className={`flex flex-col items-center rounded-xl px-2.5 py-1 text-[11px] font-bold ${showPoints ? 'bg-emerald-100 text-emerald-800' : 'text-slate-600 hover:bg-slate-100'}`}>
              <Star className="h-5 w-5" />Points
            </button>
            {TOOLS.map((t) => (
              <button key={t.kind} onClick={() => add(t.kind)} title={`Add ${t.label}`} className="flex flex-col items-center rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100">
                {t.icon}{t.label}
              </button>
            ))}
            <div className="relative">
              <button onClick={() => setBgOpen((o) => !o)} title="Background" className="flex flex-col items-center rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"><Palette className="h-5 w-5" />Background</button>
              {bgOpen && (
                <div className="absolute bottom-14 right-0 grid w-56 grid-cols-3 gap-2 rounded-2xl bg-white p-2 shadow-xl">
                  {BACKGROUNDS.map((b) => <button key={b} onClick={() => { setBg(b); setBgOpen(false); }} className="h-12 rounded-xl ring-1 ring-black/10" style={{ background: b }} aria-label="Background" />)}
                </div>
              )}
            </div>
            <button onClick={toggleFull} title={full ? 'Exit full screen' : 'Present'} className="flex flex-col items-center rounded-xl px-2.5 py-1 text-[11px] font-bold text-plum-700 hover:bg-plum-50">
              {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}{full ? 'Exit' : 'Present'}
            </button>
          </div>
        </div>
      </div>

      {manage && cls && (
        <ClassManager cls={cls} onChange={update} onClose={() => setManage(false)}
          onDelete={async () => {
            try {
              await classroom.remove(cls.id);
              const rest = (classes ?? []).filter((c) => c.id !== cls.id);
              setClasses(rest); setCid(rest[0]?.id ?? null); setManage(false);
              if (!rest.length) setCreating(true);
            } catch (e) { setError(toAppError(e).message); }
          }} />
      )}
    </div>
  );
}

/** A movable tool card: drag by its title bar, change size, close. */
function WidgetFrame({ w, onMove, onClose, onFront, boardRef, children }: {
  w: Placed; onMove: (p: Partial<Placed>) => void; onClose: () => void; onFront: () => void; boardRef: React.RefObject<HTMLDivElement>; children: ReactNode;
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const r = boardRef.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left - w.x, dy: e.clientY - r.top - w.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const moveP = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const r = boardRef.current!.getBoundingClientRect();
    onMove({ x: Math.max(0, Math.min(r.width - 120, e.clientX - r.left - drag.current.dx)), y: Math.max(0, Math.min(r.height - 60, e.clientY - r.top - drag.current.dy)) });
  };
  return (
    <div className="absolute z-20 rounded-3xl bg-white shadow-2xl ring-1 ring-black/5" style={{ left: w.x, top: w.y, fontSize: FONT[w.size] }} onPointerDownCapture={onFront}>
      <div className="flex cursor-move touch-none select-none items-center justify-between gap-2 rounded-t-3xl bg-slate-100/80 px-3 py-1"
        onPointerDown={down} onPointerMove={moveP} onPointerUp={() => (drag.current = null)}>
        <span className="text-[12px] font-bold text-slate-600">{TITLES[w.kind]}</span>
        <span className="flex items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
          <button className="rounded p-0.5 text-slate-500 hover:bg-white" aria-label="Smaller" onClick={() => onMove({ size: Math.max(0, w.size - 1) as Placed['size'] })}><Minus className="h-3.5 w-3.5" /></button>
          <button className="rounded p-0.5 text-slate-500 hover:bg-white" aria-label="Bigger" onClick={() => onMove({ size: Math.min(2, w.size + 1) as Placed['size'] })}><Plus className="h-3.5 w-3.5" /></button>
          <button className="rounded p-0.5 text-slate-500 hover:bg-white" aria-label="Close" onClick={onClose}><X className="h-3.5 w-3.5" /></button>
        </span>
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}
