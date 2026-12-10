/**
 * Classroom Screen data: classes, students and points (owner-only, never sent to the AI).
 */
import { AppError, friendly } from './errors';
import { supabase } from './supabase';

export interface Student { id: string; name: string; emoji: string; plus: number; minus: number; team: string | null }
export interface Team { id: string; name: string; emoji: string }
export interface Reason { label: string; emoji: string; points: number }
export interface PointEvent { at: string; studentId: string; delta: number; reason: string }
export interface ClassSettings {
  plusReasons: Reason[];
  minusReasons: Reason[];
  /** Celebrate every N points a student earns. */
  milestone: number;
  /** Minuses are recorded for the teacher but never shown on the board. */
  hideMinuses: boolean;
  /** Show a "top 3" podium. Off by default so nobody feels left behind. */
  showLeaders: boolean;
  sounds: boolean;
}
export interface ClassRow {
  id: string; name: string; students: Student[]; teams: Team[]; settings: ClassSettings; history: PointEvent[];
  created_at: string; updated_at: string;
}

export const DEFAULT_SETTINGS: ClassSettings = {
  plusReasons: [
    { label: 'Great answer', emoji: '💡', points: 1 },
    { label: 'Hard work', emoji: '💪', points: 1 },
    { label: 'Helping others', emoji: '🤝', points: 1 },
    { label: 'Teamwork', emoji: '🧩', points: 1 },
    { label: 'Participation', emoji: '🙋', points: 1 },
    { label: 'Excellent work', emoji: '🌟', points: 2 }
  ],
  minusReasons: [
    { label: 'Off task', emoji: '🎯', points: -1 },
    { label: 'Talking out of turn', emoji: '🤫', points: -1 },
    { label: 'Not prepared', emoji: '🎒', points: -1 }
  ],
  milestone: 10,
  hideMinuses: false,
  showLeaders: false,
  sounds: true
};

export const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐵', '🐨', '🐙', '🦄', '🐬', '🦉', '🐝', '🐢', '🦋', '🐧', '🐳', '🦖', '🐞', '🦜', '🐰', '🐶', '🐱', '🐻', '🐮', '🐷', '🐹', '🦒', '🦓', '🦔', '🦩'];
export const TEAM_EMOJIS = ['🚀', '⚡', '🔥', '🌈', '🌊', '🍀', '🎯', '👑', '💎', '🌙', '☀️', '🎨'];

export const uid = () => Math.random().toString(36).slice(2, 10);
export const score = (s: Student) => s.plus + s.minus;

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    if (res.error.code === '42P01' || /classroom_classes/.test(res.error.message) && /does not exist|schema cache/.test(res.error.message)) {
      throw new AppError('database', 'The Classroom tables are not installed yet. Run the SQL file "20261207000001_classroom.sql" in Supabase → SQL Editor (see the install steps).');
    }
    const offline = /fetch|network/i.test(res.error.message);
    throw new AppError(offline ? 'network' : 'database', offline ? friendly('network') : `${friendly('database')} (${res.error.message})`);
  }
  return res.data;
}

const normalise = (r: ClassRow): ClassRow => ({
  ...r,
  students: (r.students ?? []).map((s) => ({ ...s, plus: s.plus ?? 0, minus: s.minus ?? 0, team: s.team ?? null, emoji: s.emoji || '🙂' })),
  teams: r.teams ?? [],
  history: r.history ?? [],
  settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) }
});

export const classroom = {
  async list(): Promise<ClassRow[]> {
    const rows = check(await supabase.from('classroom_classes').select('*').order('name')) as ClassRow[];
    return rows.map(normalise);
  },
  async create(name: string, names: string[]): Promise<ClassRow> {
    const students: Student[] = names.map((n, i) => ({ id: uid(), name: n, emoji: AVATARS[i % AVATARS.length], plus: 0, minus: 0, team: null }));
    const row = check(await supabase.from('classroom_classes').insert({ name, students, settings: DEFAULT_SETTINGS }).select('*').single()) as ClassRow;
    return normalise(row);
  },
  async save(c: ClassRow): Promise<void> {
    check(await supabase.from('classroom_classes').update({
      name: c.name, students: c.students, teams: c.teams, settings: c.settings, history: c.history.slice(0, 500)
    }).eq('id', c.id));
  },
  async remove(id: string): Promise<void> {
    check(await supabase.from('classroom_classes').delete().eq('id', id));
  }
};

/** Turns pasted text (one name per line, or comma-separated) into a clean list of names. */
export function parseNames(text: string): string[] {
  const parts = text.includes('\n') ? text.split('\n') : text.split(',');
  return [...new Set(parts.map((p) => p.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean))].slice(0, 60).map((n) => n.slice(0, 40));
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Splits students into groups: either `count` groups, or groups of `size`. */
export function makeGroups<T>(items: T[], by: 'count' | 'size', n: number): T[][] {
  const list = shuffle(items);
  const groups = Math.max(1, by === 'count' ? Math.min(n, list.length || 1) : Math.ceil(list.length / Math.max(1, n)));
  const out: T[][] = Array.from({ length: groups }, () => []);
  list.forEach((it, i) => out[i % groups].push(it));
  return out;
}
