import { Activity, CheckCircle2, Cpu, KeyRound, PlugZap, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/AppShell';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, Card, Field, Input, PageHeader, formatDateTime } from '@/components/ui';
import { ai } from '@/lib/ai';
import { settings as settingsApi, stats } from '@/lib/db';
import { toAppError } from '@/lib/errors';

interface ProviderStatus { id: string; label: string; implemented: boolean; configured: boolean; keyHint: string | null }

export default function AIEngineSettings() {
  const { settings, refresh } = useApp();
  const [status, setStatus] = useState<ProviderStatus[] | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [models, setModels] = useState<{ id: string; label: string }[]>([]);
  const [form, setForm] = useState({ provider: 'gemini', model: '', temperature: 0.4, limit: 40 });
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof stats.usage>> | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof stats.history>> | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (settings) setForm({ provider: settings.ai_provider, model: settings.ai_model, temperature: Number(settings.temperature), limit: settings.hourly_request_limit });
  }, [settings]);
  useEffect(() => {
    ai.engine<{ providers: ProviderStatus[] }>('status').then((r) => setStatus(r.providers)).catch((e) => setStatusError(toAppError(e).message));
    ai.engine<{ models: { id: string; label: string }[] }>('models').then((r) => setModels(r.models)).catch(() => {});
    stats.usage(30).then(setUsage).catch(() => setUsage([]));
    stats.history(25).then(setHistory).catch(() => setHistory([]));
  }, []);

  const totals = useMemo(() => {
    const u = usage ?? [];
    return { requests: u.length, input: u.reduce((a, r) => a + (r.input_tokens ?? 0), 0), output: u.reduce((a, r) => a + (r.output_tokens ?? 0), 0) };
  }, [usage]);

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await settingsApi.update({ ai_provider: form.provider, ai_model: form.model.trim(), temperature: form.temperature, hourly_request_limit: form.limit });
      await refresh();
      setMsg({ tone: 'success', text: 'Saved. Your memory, templates and documents are unaffected by provider changes.' });
    } catch (e) { setMsg({ tone: 'error', text: toAppError(e, 'database').message }); } finally { setSaving(false); }
  };
  const runTest = async () => {
    setTesting(true); setTest(null);
    try {
      const r = await ai.engine<{ ok: boolean; model: string; latencyMs: number }>('test');
      setTest({ ok: true, text: `Connected to ${r.model} in ${r.latencyMs} ms.` });
    } catch (e) { setTest({ ok: false, text: toAppError(e).message }); } finally { setTesting(false); }
  };

  return (
    <div className="fade-in space-y-6">
      <PageHeader icon={<Cpu className="h-6 w-6" />} title="AI Engine Settings" subtitle="Choose and configure your AI provider. Keys live only in Supabase secrets — never in the browser." />
      {msg && <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Provider" icon={<PlugZap className="h-5 w-5" />}>
          {statusError && <Alert tone="error">{statusError}</Alert>}
          {!status && !statusError ? <PersonaLoader label="Checking providers…" /> : (
            <ul className="space-y-2">
              {(status ?? []).map((p) => (
                <li key={p.id}>
                  <label className={`flex items-center gap-3 rounded-xl p-3 ring-1 ${form.provider === p.id ? 'bg-lavender-50 ring-plum-400 dark:bg-plum-800' : 'ring-plum-100 dark:ring-plum-700'} ${p.implemented ? 'cursor-pointer' : 'opacity-60'}`}>
                    <input type="radio" name="provider" disabled={!p.implemented} checked={form.provider === p.id} onChange={() => setForm({ ...form, provider: p.id })} className="accent-plum-700" />
                    <span className="flex-1 font-bold">{p.label}</span>
                    {!p.implemented ? <Badge tone="grey">Planned</Badge> : p.configured ? <Badge tone="green"><KeyRound className="h-3 w-3" />Key {p.keyHint}</Badge> : <Badge tone="amber">No key set</Badge>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-plum-500">To add or change the Gemini key, run <code className="rounded bg-plum-50 px-1 dark:bg-plum-800">supabase secrets set GEMINI_API_KEY=…</code> (see docs/GEMINI.md).</p>
        </Card>

        <Card title="Generation settings" icon={<Activity className="h-5 w-5" />}>
          <div className="space-y-4">
            <Field label="Model" hint={models.length ? `${models.length} models available to your key.` : 'Type a model id, e.g. gemini-3.5-flash.'}>
              <Input list="models" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
              <datalist id="models">{models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</datalist>
            </Field>
            <Field label={`Creativity (temperature ${form.temperature.toFixed(2)})`} hint="Lower is more consistent; 0.3–0.5 suits lesson planning.">
              <input type="range" min={0} max={1} step={0.05} value={form.temperature} onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })} className="w-full accent-plum-700" />
            </Field>
            <Field label="Hourly request limit" hint="Server-enforced protection against runaway usage and costs.">
              <Input type="number" min={1} max={1000} value={form.limit} onChange={(e) => setForm({ ...form, limit: Math.max(1, Math.min(1000, Number(e.target.value) || 1)) })} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} loading={saving} disabled={!form.model.trim()}>Save settings</Button>
              <Button variant="secondary" onClick={runTest} loading={testing}>Test connection</Button>
            </div>
            {test && <div className={`flex items-center gap-2 text-sm ${test.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{test.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{test.text}</div>}
          </div>
        </Card>
      </div>

      <Card title="Usage (last 30 days)" icon={<Activity className="h-5 w-5" />}>
        <dl className="mb-4 grid grid-cols-3 gap-3 text-center">
          {[['Successful requests', totals.requests], ['Input tokens', totals.input], ['Output tokens', totals.output]].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-lavender-50 p-3 dark:bg-plum-800/60"><dd className="font-display text-2xl text-plum-800 dark:text-plum-50">{Number(v).toLocaleString('en-GB')}</dd><dt className="text-xs font-bold text-plum-500">{l}</dt></div>
          ))}
        </dl>
        <p className="mb-3 text-xs text-plum-500">Token counts are reported by the provider. Cost estimates are not shown because provider pricing changes; check your Google AI Studio billing page.</p>
        {history && history.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-plum-500"><tr><th className="py-1">When</th><th>Action</th><th>Model</th><th>Result</th><th>Rules applied</th><th>Time</th></tr></thead>
              <tbody className="divide-y divide-plum-100 dark:divide-plum-800">
                {history.map((h, i) => (
                  <tr key={i}><td className="py-1.5">{formatDateTime(h.created_at)}</td><td>{h.kind.replace(/_/g, ' ')}</td><td>{h.model}</td>
                    <td>{h.status === 'success' ? <Badge tone="green">ok</Badge> : <Badge tone="amber">{h.error_code ?? 'error'}</Badge>}</td>
                    <td>{h.memory_ids?.length ?? 0}</td><td>{h.duration_ms ? `${(h.duration_ms / 1000).toFixed(1)} s` : '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
