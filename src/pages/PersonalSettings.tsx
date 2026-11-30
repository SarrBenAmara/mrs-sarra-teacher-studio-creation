import { Archive, LogOut, Monitor, Moon, Sun, UserCog } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '@/components/AppShell';
import { Persona } from '@/components/Persona';
import { Alert, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import { backup, downloadJson, profiles, settings as settingsApi } from '@/lib/db';
import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Theme } from '@/lib/theme';

export default function PersonalSettings() {
  const { profile, settings, refresh, theme, setTheme } = useApp();
  const [p, setP] = useState({ display_name: '', full_name: '', school: '', default_subject: '' });
  const [lang, setLang] = useState('en-GB');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (profile) setP({ display_name: profile.display_name ?? '', full_name: profile.full_name ?? '', school: profile.school ?? '', default_subject: profile.default_subject ?? '' });
    if (settings) setLang(settings.language_variant);
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
  }, [profile, settings]);

  const run = async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy(key); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: ok }); } catch (e) { setMsg({ tone: 'error', text: e instanceof Error && !('code' in e) ? e.message : toAppError(e).message }); } finally { setBusy(null); }
  };

  const saveProfile = (e: FormEvent) => {
    e.preventDefault();
    run('profile', async () => {
      await profiles.update({ display_name: p.display_name.trim() || 'Mrs Sarra', full_name: p.full_name.trim() || null, school: p.school.trim() || null, default_subject: p.default_subject.trim() || null });
      await settingsApi.update({ language_variant: lang });
      await refresh();
    }, 'Profile saved.');
  };

  return (
    <div className="fade-in space-y-6">
      <PageHeader icon={<UserCog className="h-6 w-6" />} title="Personal Settings" subtitle={email ? `Signed in as ${email}` : undefined} />
      {msg && <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card className="flex flex-col items-center gap-3 text-center">
          <Persona size={160} />
          <p className="font-display text-xl font-semibold">{p.display_name || 'Mrs Sarra'}</p>
          <p className="text-xs text-plum-500">The official Mrs Sarra persona is your application identity.</p>
        </Card>
        <Card title="Profile">
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name"><Input value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></Field>
            <Field label="Full name (used as teacher on documents)"><Input value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></Field>
            <Field label="School (optional)"><Input value={p.school} onChange={(e) => setP({ ...p, school: e.target.value })} /></Field>
            <Field label="Default subject"><Input value={p.default_subject} onChange={(e) => setP({ ...p, default_subject: e.target.value })} /></Field>
            <Field label="Language"><Select value={lang} onChange={(e) => setLang(e.target.value)}><option value="en-GB">British English</option><option value="en-US">American English</option></Select></Field>
            <div className="flex items-end"><Button type="submit" loading={busy === 'profile'}>Save profile</Button></div>
          </form>
        </Card>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <Card title="Appearance">
          <div className="flex gap-2">
            {([['light', Sun], ['dark', Moon], ['system', Monitor]] as [Theme, typeof Sun][]).map(([t, I]) => (
              <button key={t} onClick={() => setTheme(t)} className={`flex flex-1 flex-col items-center gap-1 rounded-xl p-3 text-xs font-bold capitalize ring-1 ${theme === t ? 'bg-lavender-50 ring-plum-400 dark:bg-plum-800' : 'ring-plum-100 dark:ring-plum-700'}`}><I className="h-5 w-5" />{t}</button>
            ))}
          </div>
        </Card>
        <Card title="Password">
          <div className="space-y-3">
            <Input type="password" autoComplete="new-password" placeholder="New password (min. 10 characters)" value={pw} onChange={(e) => setPw(e.target.value)} />
            <Button variant="secondary" loading={busy === 'pw'} disabled={pw.length < 10} onClick={() => run('pw', async () => { const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw new Error(error.message); setPw(''); }, 'Password changed.')}>Change password</Button>
          </div>
        </Card>
        <Card title="Your data">
          <p className="mb-3 text-sm text-plum-600 dark:text-plum-300">You own everything here. Download a complete backup at any time.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Archive className="h-4 w-4" />} loading={busy === 'bk'} onClick={() => run('bk', async () => downloadJson(await backup.exportAll(), `teacher-studio-backup-${new Date().toISOString().slice(0, 10)}.json`), 'Backup downloaded.')}>Full backup</Button>
            <Button variant="ghost" icon={<LogOut className="h-4 w-4" />} onClick={() => supabase.auth.signOut()}>Sign out</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
