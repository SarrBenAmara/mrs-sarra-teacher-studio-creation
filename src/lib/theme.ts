export type Theme = 'light' | 'dark' | 'system';
const KEY = 'ts.theme';

export function applyTheme(t: Theme) {
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
}

export function storedTheme(): Theme {
  try { return (localStorage.getItem(KEY) as Theme) || 'light'; } catch { return 'light'; }
}
