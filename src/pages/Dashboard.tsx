import { Brain, CalendarCheck, CalendarClock, FileText, FolderOpen, History, LayoutTemplate, Library, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/components/AppShell';
import { NAV } from '@/components/nav';
import { Persona, PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Card, EmptyState, formatDate } from '@/components/ui';
import { corrections, documents, stats, templates, type Correction, type DashboardStats, type DocSummary, type TemplateRow } from '@/lib/db';
import { toAppError } from '@/lib/errors';

export default function Dashboard() {
  const { profile } = useApp();
  const [data, setData] = useState<{ stats: DashboardStats; recent: DocSummary[]; corr: Correction[]; tpls: TemplateRow[]; upcoming: { id: string; title: string; date: Date }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [s, recent, corr, tpls, dates] = await Promise.all([
          stats.dashboard(), documents.list({ limit: 6 }), corrections.list(5), templates.ensureDefaults(), documents.lessonDates()
        ]);
        // Upcoming lessons: lesson plans whose stated date is today or later.
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const withDates = dates.map((d) => {
          const parsed = d.lesson_date ? new Date(d.lesson_date) : null;
          return parsed && !isNaN(+parsed) && parsed >= today ? { id: d.id, title: d.title, date: parsed } : null;
        });
        setData({ stats: s, recent, corr, tpls, upcoming: withDates.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => +a.date - +b.date).slice(0, 5) });
      } catch (e) {
        setError(toAppError(e, 'database').message);
      }
    })();
  }, []);

  const name = profile?.display_name || 'Mrs Sarra';
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const quick = [
    { to: '/lesson-planner', label: 'Lesson Plan', icon: CalendarCheck, ready: true },
    { to: '/training', label: 'Teach the AI', icon: Brain, ready: true },
    ...NAV.filter((n) => ['/worksheets', '/exams', '/presentations', '/games'].includes(n.to)).map((n) => ({ to: n.to, label: n.label.replace(' Creator', 's'), icon: n.icon, ready: n.ready }))
  ];
  const max = Math.max(1, ...(data?.stats.week_activity.map((d) => d.count) ?? [1]));

  return (
    <div className="fade-in space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-lavender-100 via-blush-50 to-white p-6 ring-1 ring-plum-900/5 dark:from-plum-900 dark:via-plum-900 dark:to-plum-950 dark:ring-white/10 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <Persona size={140} />
          <div className="text-center sm:text-left">
            <p className="text-sm font-bold text-plum-500 dark:text-plum-300">{today}</p>
            <h1 className="font-display text-3xl font-semibold text-plum-900 dark:text-plum-50 sm:text-4xl">Welcome back, {name}! <span className="text-blush-400">♥</span></h1>
            <p className="mt-1 text-plum-600 dark:text-plum-300">Plan · Create · Manage · Teach · Inspire</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {quick.map((q) => (
          <Link key={q.to} to={q.to} className="card group flex flex-col items-center gap-2 p-4 text-center transition hover:-translate-y-0.5 hover:shadow-lg">
            <q.icon className="h-7 w-7 text-plum-600 transition group-hover:scale-110 dark:text-plum-200" />
            <span className="text-xs font-bold text-plum-800 dark:text-plum-100">{q.label}</span>
            {!q.ready && <Badge tone="grey">Soon</Badge>}
          </Link>
        ))}
      </div>

      {error && <Alert tone="error" title="Could not load your dashboard">{error}</Alert>}
      {!data && !error && <PersonaLoader label="Gathering your teaching overview…" />}

      {data && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Recent documents" icon={<FileText className="h-5 w-5" />} className="lg:col-span-2" actions={<Link to="/documents" className="text-sm font-bold text-plum-600 hover:underline dark:text-plum-300">View all</Link>}>
            {data.recent.length === 0 ? (
              <EmptyState title="No documents yet" action={<Link to="/lesson-planner" className="font-bold text-plum-700 underline dark:text-plum-200">Create your first lesson plan</Link>}>
                Your generated and formatted lesson plans will appear here.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-plum-100 dark:divide-plum-800">
                {data.recent.map((d) => (
                  <li key={d.id}>
                    <Link to={d.doc_type === 'exam' ? `/exams/${d.id}` : `/documents/${d.id}`} className="flex items-center gap-3 py-2.5 hover:text-plum-600">
                      <FileText className="h-5 w-5 shrink-0 text-plum-400" />
                      <span className="min-w-0 flex-1 truncate font-bold text-plum-900 dark:text-plum-50">{d.title}</span>
                      <span className="hidden text-xs text-plum-500 sm:inline">{[d.subject, d.year_group].filter(Boolean).join(' · ')}</span>
                      <Badge tone={d.status === 'final' ? 'green' : 'grey'}>{d.status}</Badge>
                      <span className="w-24 text-right text-xs text-plum-500">{formatDate(d.updated_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="AI memory" icon={<Brain className="h-5 w-5" />} actions={<Link to="/training" className="text-sm font-bold text-plum-600 hover:underline dark:text-plum-300">Manage</Link>}>
            <dl className="grid grid-cols-2 gap-3 text-center">
              <Stat label="Active rules" value={data.stats.memories_active} />
              <Stat label="Awaiting approval" value={data.stats.memories_proposed} />
              <Stat label="Corrections" value={data.stats.corrections} />
              <Stat label="Approved examples" value={data.stats.examples} />
            </dl>
            {data.stats.memories_proposed > 0 && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{data.stats.memories_proposed} proposed rule(s) need your approval.</p>}
          </Card>

          <Card title="This week" icon={<Sparkles className="h-5 w-5" />}>
            <div className="flex h-28 items-end gap-2" role="img" aria-label="Documents worked on per day this week">
              {data.stats.week_activity.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-plum-600 dark:text-plum-300">{d.count || ''}</span>
                  <div className="w-full rounded-t-md bg-gradient-to-t from-plum-600 to-plum-400" style={{ height: `${Math.max(4, (d.count / max) * 80)}px`, opacity: d.count ? 1 : 0.25 }} />
                  <span className="text-[10px] text-plum-500">{new Date(d.day).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-plum-500">{data.stats.lesson_plans} lesson plan(s) · {data.stats.documents} document(s) in total</p>
          </Card>

          <Card title="Upcoming lessons" icon={<CalendarClock className="h-5 w-5" />}>
            {data.upcoming.length === 0 ? (
              <p className="text-sm text-plum-500">No lesson plans dated from today onwards.</p>
            ) : (
              <ul className="space-y-2">
                {data.upcoming.map((u) => (
                  <li key={u.id}><Link to={`/documents/${u.id}`} className="flex justify-between gap-2 text-sm hover:underline"><span className="truncate font-bold">{u.title}</span><span className="shrink-0 text-plum-500">{u.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></Link></li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Recent AI corrections" icon={<History className="h-5 w-5" />}>
            {data.corr.length === 0 ? (
              <p className="text-sm text-plum-500">When you edit AI content and teach from it, corrections appear here.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.corr.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2"><span className="truncate">{c.section_kind?.replace(/_/g, ' ') ?? 'Section'}</span><Badge>{c.apply_scope.replace('_', ' ')}</Badge></li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Templates" icon={<LayoutTemplate className="h-5 w-5" />}>
            <ul className="space-y-2 text-sm">
              {data.tpls.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2"><span className="truncate font-bold">{t.name}</span>{t.is_default && <Badge tone="green">Default</Badge>}</li>
              ))}
            </ul>
          </Card>

          <Card title="Knowledge library" icon={<Library className="h-5 w-5" />}>
            <p className="font-display text-3xl text-plum-800 dark:text-plum-100">{data.stats.knowledge_documents}</p>
            <p className="text-sm text-plum-500">indexed resources. Uploading and indexing arrive in Phase 2; you can already ground a lesson in files from the Lesson Planner.</p>
            <Link to="/lesson-planner?mode=resources" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-plum-600 hover:underline dark:text-plum-300"><FolderOpen className="h-4 w-4" /> Plan from resources</Link>
          </Card>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-lavender-50 p-3 dark:bg-plum-800/60">
      <dd className="font-display text-2xl font-semibold text-plum-800 dark:text-plum-50">{value}</dd>
      <dt className="text-[11px] font-bold text-plum-500 dark:text-plum-300">{label}</dt>
    </div>
  );
}
