/**
 * Local draft persistence: preserves user-entered content when the network or AI fails,
 * and provides offline access to drafts on this device (PWA). Never contains secrets.
 */
const PREFIX = 'ts.draft.';

export function saveDraft<T>(key: string, value: T) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value })); } catch { /* quota */ }
}

export function loadDraft<T>(key: string): { savedAt: number; value: T } | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function clearDraft(key: string) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

export function listDrafts(): { key: string; savedAt: number }[] {
  const out: { key: string; savedAt: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(PREFIX)) out.push({ key: k.slice(PREFIX.length), savedAt: JSON.parse(localStorage.getItem(k)!).savedAt });
    }
  } catch { /* ignore */ }
  return out;
}
