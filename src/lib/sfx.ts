/**
 * Classroom sounds (made in the browser, no audio files) and a confetti burst.
 * Plus sounds are bright and happy; the minus sound is deliberately soft and short.
 */
let ctx: AudioContext | null = null;
const ac = () => {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
};

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18) {
  const a = ac();
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, a.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.05);
}

export const sfx = {
  /** Bright rising chime. */
  plus() { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.07, 0.35, 'triangle')); },
  /** Big fanfare for milestones and the whole class. */
  fanfare() { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, i === 5 ? 0.7 : 0.25, 'triangle', 0.2)); },
  /** Gentle, low "boop" — not a buzzer. */
  minus() { tone(330, 0, 0.18, 'sine', 0.1); tone(262, 0.12, 0.25, 'sine', 0.08); },
  /** Timer finished. */
  alarm() { for (let r = 0; r < 3; r++) [880, 1174.66].forEach((f, i) => tone(f, r * 0.6 + i * 0.18, 0.3, 'square', 0.08)); },
  tick() { tone(1500, 0, 0.04, 'square', 0.04); },
  drum() { for (let i = 0; i < 14; i++) tone(180 + (i % 2) * 40, i * 0.08, 0.06, 'triangle', 0.08); }
};

const COLOURS = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#EC4899', '#FACC15'];

/** Confetti from a point on the screen (or the top of the screen). */
export function confetti(opts: { x?: number; y?: number; count?: number; spread?: number } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999';
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  (document.fullscreenElement ?? document.body).appendChild(canvas);
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  const x0 = opts.x ?? innerWidth / 2, y0 = opts.y ?? innerHeight / 3;
  const n = opts.count ?? 90, spread = opts.spread ?? 1;
  const parts = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread;
    const v = 6 + Math.random() * 9;
    return { x: x0, y: y0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, col: COLOURS[(Math.random() * COLOURS.length) | 0] };
  });
  const t0 = performance.now();
  const frame = (t: number) => {
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
    }
    if (t - t0 < 2600) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}
