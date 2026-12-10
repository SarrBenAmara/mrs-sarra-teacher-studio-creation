/**
 * Classroom Screen tools: timer, stopwatch, clock, name picker, group maker, noise meter,
 * traffic light, work symbols, instructions note and dice.
 */
import { Dices, Mic, MicOff, Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { makeGroups, shuffle, type Student } from '@/lib/classroom';
import { confetti, sfx } from '@/lib/sfx';

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`);
const btn = 'inline-flex items-center justify-center gap-1 rounded-xl bg-white/80 px-3 py-1.5 text-[0.8em] font-bold text-slate-800 shadow-sm ring-1 ring-black/5 hover:bg-white';

// ------------------------------------------------------------------ timer
export function TimerWidget({ sounds }: { sounds: boolean }) {
  const [total, setTotal] = useState(300);
  const [left, setLeft] = useState(300);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const end = useRef(0);
  useEffect(() => {
    if (!running) return;
    end.current = Date.now() + left * 1000;
    const t = setInterval(() => {
      const l = Math.max(0, Math.round((end.current - Date.now()) / 1000));
      setLeft(l);
      if (l <= 5 && l > 0 && sounds) sfx.tick();
      if (l === 0) { setRunning(false); setDone(true); if (sounds) sfx.alarm(); confetti({ count: 60 }); }
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  const set = (s: number) => { setTotal(s); setLeft(s); setRunning(false); setDone(false); };
  const frac = total ? left / total : 0;
  const col = frac > 0.5 ? '#10B981' : frac > 0.2 ? '#F59E0B' : '#EF4444';
  return (
    <div className={`flex flex-col items-center gap-2 ${done ? 'animate-pulse' : ''}`}>
      <div className="relative grid place-items-center" style={{ width: '9em', height: '9em' }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r="44" fill="none" stroke="#E5E7EB" strokeWidth="8" />
          <circle cx="50" cy="50" r="44" fill="none" stroke={col} strokeWidth="8" strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 44}`} strokeDashoffset={`${2 * Math.PI * 44 * (1 - frac)}`} style={{ transition: 'stroke-dashoffset .3s linear, stroke .3s' }} />
        </svg>
        <span className="font-mono font-bold tabular-nums text-slate-800" style={{ fontSize: '2.2em' }}>{done ? '⏰' : fmt(left)}</span>
      </div>
      {!running && left === total && (
        <div className="flex flex-wrap justify-center gap-1">
          {[1, 2, 3, 5, 10, 15, 20, 30].map((m) => <button key={m} className={btn} onClick={() => set(m * 60)}>{m}m</button>)}
          <button className={btn} onClick={() => { const v = Number(prompt('Minutes?', '7')); if (v > 0 && v <= 600) set(Math.round(v * 60)); }}>…</button>
        </div>
      )}
      <div className="flex gap-1">
        <button className={btn} onClick={() => { if (left === 0) set(total); setDone(false); setRunning((r) => !r); }}>{running ? <Pause className="h-[1em] w-[1em]" /> : <Play className="h-[1em] w-[1em]" />}{running ? 'Pause' : 'Start'}</button>
        <button className={btn} onClick={() => set(total)}><RotateCcw className="h-[1em] w-[1em]" />Reset</button>
        {running && <button className={btn} onClick={() => { end.current += 60000; setLeft((l) => l + 60); setTotal((t) => t + 60); }}>+1m</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ stopwatch
export function StopwatchWidget() {
  const [ms, setMs] = useState(0);
  const [running, setRunning] = useState(false);
  const start = useRef(0);
  useEffect(() => {
    if (!running) return;
    start.current = Date.now() - ms;
    const t = setInterval(() => setMs(Date.now() - start.current), 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  const s = Math.floor(ms / 1000);
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="font-mono font-bold tabular-nums text-slate-800" style={{ fontSize: '2.6em' }}>{fmt(s)}<span className="text-[0.5em] text-slate-500">.{Math.floor((ms % 1000) / 100)}</span></span>
      <div className="flex gap-1">
        <button className={btn} onClick={() => setRunning((r) => !r)}>{running ? <Pause className="h-[1em] w-[1em]" /> : <Play className="h-[1em] w-[1em]" />}{running ? 'Pause' : 'Start'}</button>
        <button className={btn} onClick={() => { setRunning(false); setMs(0); }}><RotateCcw className="h-[1em] w-[1em]" />Reset</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ clock
export function ClockWidget() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <div className="text-center">
      <div className="font-mono font-bold tabular-nums text-slate-800" style={{ fontSize: '2.8em' }}>{pad(now.getHours())}:{pad(now.getMinutes())}</div>
      <div className="text-[0.95em] font-semibold text-slate-600">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    </div>
  );
}

// ------------------------------------------------------------------ name picker
export function NamePickerWidget({ students, sounds }: { students: Student[]; sounds: boolean }) {
  const [pool, setPool] = useState<string[]>([]);
  const [shown, setShown] = useState<Student | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [removePicked, setRemovePicked] = useState(true);
  const available = students.filter((s) => !pool.includes(s.id));
  const pick = () => {
    const list = available.length ? available : students;
    if (!list.length) return;
    if (!available.length) setPool([]);
    setSpinning(true);
    if (sounds) sfx.drum();
    let i = 0;
    const order = shuffle(list);
    const t = setInterval(() => {
      setShown(order[i % order.length]); i++;
      if (i > 14) {
        clearInterval(t);
        const chosen = order[(i - 1) % order.length];
        setShown(chosen); setSpinning(false);
        if (sounds) sfx.plus();
        if (removePicked) setPool((p) => [...p, chosen.id]);
      }
    }, 80);
  };
  if (!students.length) return <p className="text-center text-[0.9em] text-slate-600">Choose a class with students first.</p>;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`grid min-h-[3.5em] min-w-[10em] place-items-center rounded-2xl bg-amber-50 px-4 py-2 text-center ${spinning ? '' : shown ? 'animate-[pop_.4s_ease]' : ''}`}>
        {shown ? <span className="font-bold text-slate-800" style={{ fontSize: '1.9em' }}>{shown.emoji} {shown.name}</span> : <span className="text-slate-500">Who's next?</span>}
      </div>
      <button className={`${btn} bg-amber-300 hover:bg-amber-200`} onClick={pick} disabled={spinning}><Shuffle className="h-[1em] w-[1em]" />Pick a name</button>
      <label className="flex items-center gap-1 text-[0.75em] text-slate-600">
        <input type="checkbox" checked={removePicked} onChange={(e) => setRemovePicked(e.target.checked)} />Don't pick the same person twice ({available.length} left)
      </label>
    </div>
  );
}

// ------------------------------------------------------------------ group maker
export function GroupMakerWidget({ students }: { students: Student[] }) {
  const [by, setBy] = useState<'count' | 'size'>('count');
  const [n, setN] = useState(4);
  const [groups, setGroups] = useState<Student[][]>([]);
  if (!students.length) return <p className="text-center text-[0.9em] text-slate-600">Choose a class with students first.</p>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-center gap-1 text-[0.8em]">
        <select className="rounded-lg border px-1 py-1" value={by} onChange={(e) => setBy(e.target.value as 'count' | 'size')}>
          <option value="count">Number of groups</option><option value="size">Students per group</option>
        </select>
        <input type="number" min={1} max={30} value={n} onChange={(e) => setN(Math.max(1, Number(e.target.value)))} className="w-14 rounded-lg border px-1 py-1" />
        <button className={btn} onClick={() => setGroups(makeGroups(students, by, n))}><Shuffle className="h-[1em] w-[1em]" />Make groups</button>
      </div>
      {groups.length > 0 && (
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(groups.length, 4)}, minmax(0,1fr))` }}>
          {groups.map((g, i) => (
            <div key={i} className="rounded-xl bg-sky-50 p-2">
              <p className="mb-1 text-[0.8em] font-bold text-sky-800">Group {i + 1}</p>
              {g.map((s) => <p key={s.id} className="text-[0.85em] text-slate-800">{s.emoji} {s.name}</p>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ noise meter
export function NoiseWidget({ sounds }: { sounds: boolean }) {
  const [on, setOn] = useState(false);
  const [level, setLevel] = useState(0);
  const [limit, setLimit] = useState(60);
  const [err, setErr] = useState<string | null>(null);
  const [loud, setLoud] = useState(false);
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => () => stop.current(), []);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const a = new AudioContext();
      const an = a.createAnalyser(); an.fftSize = 1024;
      a.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.fftSize);
      let raf = 0, smooth = 0, lastWarn = 0;
      const loop = () => {
        an.getByteTimeDomainData(data);
        let sum = 0; for (const v of data) sum += (v - 128) ** 2;
        const rms = Math.sqrt(sum / data.length);
        smooth = smooth * 0.85 + Math.min(100, rms * 3.2) * 0.15;
        setLevel(Math.round(smooth));
        raf = requestAnimationFrame(loop);
        const tooLoud = smooth > limitRef.current;
        setLoud(tooLoud);
        if (tooLoud && sounds && Date.now() - lastWarn > 4000) { lastWarn = Date.now(); sfx.minus(); }
      };
      loop();
      stop.current = () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); void a.close(); setOn(false); setLevel(0); };
      setOn(true); setErr(null);
    } catch {
      setErr('Allow the microphone in Safari to use the noise meter.');
    }
  };
  const limitRef = useRef(limit);
  limitRef.current = limit;
  const face = level < limit * 0.5 ? '😊' : level < limit ? '🙂' : '🙉';
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`text-center transition ${loud ? 'scale-110' : ''}`} style={{ fontSize: '3em' }}>{on ? face : '🎤'}</div>
      <div className="relative h-[1.2em] w-[14em] overflow-hidden rounded-full bg-slate-200">
        <div className="absolute inset-y-0 left-0 rounded-full transition-[width]" style={{ width: `${level}%`, background: level < limit * 0.5 ? '#10B981' : level < limit ? '#F59E0B' : '#EF4444' }} />
        <div className="absolute inset-y-0 w-[3px] bg-slate-700" style={{ left: `${limit}%` }} title="Limit" />
      </div>
      {loud && <p className="font-bold text-red-600" style={{ fontSize: '1.1em' }}>Too loud — let's bring it down! 🤫</p>}
      <label className="flex items-center gap-2 text-[0.75em] text-slate-600">Limit <input type="range" min={15} max={95} value={limit} onChange={(e) => setLimit(Number(e.target.value))} /></label>
      <button className={btn} onClick={() => (on ? stop.current() : void start())}>{on ? <MicOff className="h-[1em] w-[1em]" /> : <Mic className="h-[1em] w-[1em]" />}{on ? 'Stop' : 'Start listening'}</button>
      {err && <p className="text-[0.75em] text-red-600">{err}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ traffic light
export function TrafficLightWidget() {
  const [on, setOn] = useState<'red' | 'amber' | 'green'>('green');
  const L = { red: ['#EF4444', 'Stop & listen'], amber: ['#F59E0B', 'Quiet voices'], green: ['#10B981', 'Go! Work time'] } as const;
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col gap-2 rounded-2xl bg-slate-800 p-2">
        {(['red', 'amber', 'green'] as const).map((c) => (
          <button key={c} onClick={() => setOn(c)} aria-label={c} className="rounded-full transition"
            style={{ width: '2.6em', height: '2.6em', background: on === c ? L[c][0] : '#374151', boxShadow: on === c ? `0 0 18px ${L[c][0]}` : 'none' }} />
        ))}
      </div>
      <p className="font-bold text-slate-800" style={{ fontSize: '1.3em' }}>{L[on][1]}</p>
    </div>
  );
}

// ------------------------------------------------------------------ work symbols
const SYMBOLS = [
  { e: '🤫', t: 'Silence' }, { e: '🗣️', t: 'Whisper' }, { e: '👥', t: 'Ask a partner' }, { e: '🧑‍🤝‍🧑', t: 'Work together' },
  { e: '✋', t: 'Hands up' }, { e: '👀', t: 'Eyes on me' }, { e: '✏️', t: 'Write it down' }, { e: '📖', t: 'Read' }
];
export function WorkSymbolsWidget() {
  const [i, setI] = useState(0);
  return (
    <div className="flex flex-col items-center gap-2">
      <div style={{ fontSize: '4em' }}>{SYMBOLS[i].e}</div>
      <p className="font-bold text-slate-800" style={{ fontSize: '1.4em' }}>{SYMBOLS[i].t}</p>
      <div className="flex flex-wrap justify-center gap-1">
        {SYMBOLS.map((s, k) => <button key={s.t} title={s.t} onClick={() => setI(k)} className={`rounded-lg px-1.5 py-0.5 ${k === i ? 'bg-plum-200' : 'bg-white/70'}`}>{s.e}</button>)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ text / instructions
export function TextWidget({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder="Type instructions for the class…"
      className="h-[8em] w-full min-w-[14em] resize rounded-xl border-0 bg-yellow-50 p-2 font-semibold text-slate-800 focus:ring-2 focus:ring-plum-300" style={{ fontSize: '1.2em' }} />
  );
}

// ------------------------------------------------------------------ dice
const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
export function DiceWidget({ sounds }: { sounds: boolean }) {
  const [count, setCount] = useState(1);
  const [vals, setVals] = useState<number[]>([6]);
  const [rolling, setRolling] = useState(false);
  const roll = () => {
    setRolling(true);
    if (sounds) sfx.drum();
    let k = 0;
    const t = setInterval(() => {
      setVals(Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6)));
      if (++k > 10) { clearInterval(t); setRolling(false); }
    }, 70);
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex gap-2 text-slate-800" style={{ fontSize: '4em', lineHeight: 1 }}>{vals.map((v, i) => <span key={i} className={rolling ? 'animate-spin' : ''}>{FACES[v - 1]}</span>)}</div>
      {count > 1 && !rolling && <p className="font-bold text-slate-700">Total: {vals.reduce((a, b) => a + b, 0)}</p>}
      <div className="flex gap-1">
        <button className={btn} onClick={roll} disabled={rolling}><Dices className="h-[1em] w-[1em]" />Roll</button>
        {[1, 2, 3].map((n) => <button key={n} className={`${btn} ${n === count ? 'ring-2 ring-plum-400' : ''}`} onClick={() => { setCount(n); setVals(Array(n).fill(6)); }}>{n}</button>)}
      </div>
    </div>
  );
}
