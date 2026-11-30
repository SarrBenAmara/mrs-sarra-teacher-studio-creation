import { useState, type FormEvent } from 'react';
import { Persona } from '@/components/Persona';
import { Alert, Button, Field, Input } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function ResetPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 10) return setErr('Use at least 10 characters.');
    if (pw !== pw2) return setErr('The passwords do not match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setErr(error.message);
    else onDone();
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-warm-50 p-6 dark:bg-plum-950">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <div className="flex justify-center"><Persona size={96} /></div>
        <h1 className="text-center font-display text-2xl font-semibold text-plum-900 dark:text-plum-50">Choose a new password</h1>
        {err && <Alert tone="error">{err}</Alert>}
        <Field label="New password"><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label="Confirm password"><Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        <Button type="submit" loading={busy} className="w-full">Save password</Button>
      </form>
    </div>
  );
}
