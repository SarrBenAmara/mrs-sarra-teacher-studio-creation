import { Lock, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Persona } from '@/components/Persona';
import { Alert, Button, Field, Input } from '@/components/ui';
import { isConfigured, supabase } from '@/lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setMsg({ tone: 'error', text: error.message === 'Invalid login credentials' ? 'Incorrect email or password.' : error.message });
      } else {
        const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        setMsg(error ? { tone: 'error', text: error.message } : { tone: 'success', text: 'If this address belongs to the owner account, a reset link has been sent.' });
      }
    } catch {
      setMsg({ tone: 'error', text: 'Could not reach the server. Check your connection.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-2">
      <div className="relative hidden flex-col items-center justify-center gap-6 overflow-hidden bg-gradient-to-br from-plum-800 via-plum-700 to-plum-900 p-10 text-center lg:flex">
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-blush-300/20 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-lavender-300/20 blur-3xl" />
        <Persona size={300} />
        <div>
          <h1 className="font-display text-5xl font-bold text-white">Mrs Sarra</h1>
          <p className="font-display text-3xl text-plum-100">Teacher Studio</p>
        </div>
        <p className="rounded-full bg-white/10 px-5 py-2 font-display text-lg text-white">Your AI teaching companion</p>
      </div>
      <div className="flex items-center justify-center bg-warm-50 p-6 dark:bg-plum-950">
        <form onSubmit={submit} className="card fade-in w-full max-w-sm space-y-4 p-7">
          <div className="flex flex-col items-center gap-2 text-center lg:hidden">
            <Persona size={120} />
            <p className="font-display text-2xl font-semibold text-plum-900 dark:text-plum-50">Mrs Sarra — Teacher Studio</p>
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold text-plum-900 dark:text-plum-50">{mode === 'login' ? 'Welcome back' : 'Reset password'}</h2>
            <p className="text-sm text-plum-600 dark:text-plum-300">{mode === 'login' ? 'Private workspace — owner sign-in only.' : 'We will email you a secure link.'}</p>
          </div>
          {!isConfigured && <Alert tone="warning" title="Not configured">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).</Alert>}
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <Field label="Email">
            <div className="relative"><Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-plum-400" /><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" /></div>
          </Field>
          {mode === 'login' && (
            <Field label="Password">
              <div className="relative"><Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-plum-400" /><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" /></div>
            </Field>
          )}
          <Button type="submit" loading={busy} className="w-full">{mode === 'login' ? 'Sign in' : 'Send reset link'}</Button>
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'forgot' : 'login'); setMsg(null); }} className="w-full text-center text-sm font-bold text-plum-600 hover:underline dark:text-plum-300">
            {mode === 'login' ? 'Forgot your password?' : 'Back to sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
