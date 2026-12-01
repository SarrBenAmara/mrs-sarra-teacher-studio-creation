import { Copy, Download, FileText, FolderOpen, Search, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PersonaLoader } from '@/components/Persona';
import { Alert, Badge, Button, EmptyState, Input, PageHeader, Select, formatDate } from '@/components/ui';
import { downloadPdf } from '@/doc/exporter';
import { downloadExamPdf } from '@/doc/examExporter';
import { resolveTemplate } from '@/doc/template';
import { documents, templates, type DocSummary } from '@/lib/db';
import { listDrafts } from '@/lib/drafts';
import { toAppError } from '@/lib/errors';

export default function DocumentLibrary() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState('');
  const [favourite, setFavourite] = useState(false);
  const [folder, setFolder] = useState('');
  const [sort, setSort] = useState<'updated' | 'created' | 'title'>('updated');
  const [list, setList] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const nav = useNavigate();
  const localDrafts = listDrafts().filter((d) => d.key.startsWith('doc.')).map((d) => d.key.slice(4));

  const load = async () => {
    setError(null);
    try { setList(await documents.list({ search: q, status: status || undefined, favourite, sort })); }
    catch (e) { setError(toAppError(e, 'database').message); setList([]); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, status, favourite, sort]);
  useEffect(() => { setParams(q ? { q } : {}, { replace: true }); }, [q, setParams]);

  const folders = Array.from(new Set((list ?? []).map((d) => d.folder).filter(Boolean))) as string[];
  const shown = (list ?? []).filter((d) => !folder || d.folder === folder);

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    try { await fn(); await load(); } catch (e) { setError(toAppError(e).message); } finally { setBusyId(null); }
  };

  return (
    <div className="fade-in">
      <PageHeader icon={<FolderOpen className="h-6 w-6" />} title="Document Library" subtitle="Every document stays editable — structured content is stored separately from PDFs." actions={<Link to="/lesson-planner"><Button>New lesson plan</Button></Link>} />
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_150px_150px_150px_auto]">
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-plum-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, subject, year…" className="pl-9" aria-label="Search" /></div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option><option value="draft">Draft</option><option value="final">Final</option><option value="archived">Archived</option></Select>
        <Select value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Folder"><option value="">All folders</option>{folders.map((f) => <option key={f}>{f}</option>)}</Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort"><option value="updated">Last modified</option><option value="created">Created</option><option value="title">Title</option></Select>
        <label className="flex items-center gap-2 text-sm font-bold text-plum-700 dark:text-plum-200"><input type="checkbox" checked={favourite} onChange={(e) => setFavourite(e.target.checked)} className="accent-plum-700" />Favourites</label>
      </div>
      {error && <div className="mb-4"><Alert tone="error" action={<Button size="sm" variant="secondary" onClick={load}>Retry</Button>}>{error}</Alert></div>}
      {!list ? <PersonaLoader label="Loading your documents…" /> : shown.length === 0 ? (
        <EmptyState title={q || status || favourite || folder ? 'No documents match' : 'Your library is empty'}>Lesson plans you generate or format are saved here automatically.</EmptyState>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-lavender-50 text-left text-xs uppercase tracking-wide text-plum-600 dark:bg-plum-800 dark:text-plum-200">
              <tr><th className="p-3">Title</th><th className="hidden p-3 md:table-cell">Subject · Year</th><th className="hidden p-3 sm:table-cell">Status</th><th className="hidden p-3 lg:table-cell">Folder</th><th className="hidden p-3 sm:table-cell">Modified</th><th className="p-3 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-plum-100 dark:divide-plum-800">
              {shown.map((d) => (
                <tr key={d.id} className="hover:bg-warm-50 dark:hover:bg-plum-900/60">
                  <td className="p-3">
                    <Link to={d.doc_type === 'exam' ? `/exams/${d.id}` : `/documents/${d.id}`} className="flex items-center gap-2 font-bold text-plum-900 hover:underline dark:text-plum-50">
                      <FileText className="h-4 w-4 shrink-0 text-plum-400" /><span className="line-clamp-2">{d.title}</span>
                      {d.doc_type === 'exam' && <Badge tone="pink">exam</Badge>}
                      {d.is_favourite && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                    </Link>
                    {localDrafts.includes(d.id) && <span className="ml-6 text-[11px] text-amber-600">Unsaved changes on this device</span>}
                  </td>
                  <td className="hidden p-3 text-plum-600 md:table-cell dark:text-plum-300">{[d.subject, d.year_group].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="hidden p-3 sm:table-cell"><Badge tone={d.status === 'final' ? 'green' : d.status === 'archived' ? 'grey' : 'plum'}>{d.status}</Badge></td>
                  <td className="hidden p-3 lg:table-cell">
                    <button className="text-xs text-plum-500 hover:underline" onClick={() => { const f = prompt('Folder name (leave empty to remove):', d.folder ?? ''); if (f !== null) act(d.id, () => documents.update(d.id, { folder: f.trim() || null })); }}>{d.folder || 'Add to folder'}</button>
                  </td>
                  <td className="hidden p-3 text-plum-500 sm:table-cell">{formatDate(d.updated_at)}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" aria-label="Favourite" onClick={() => act(d.id, () => documents.update(d.id, { is_favourite: !d.is_favourite }))}><Star className={`h-4 w-4 ${d.is_favourite ? 'fill-current' : ''}`} /></Button>
                      <Button size="sm" variant="ghost" aria-label="Download PDF" loading={busyId === d.id} onClick={() => act(d.id, async () => {
                        if (d.doc_type === 'exam') { const ex = await documents.getExam(d.id); if (ex) await downloadExamPdf(ex.content, 'student'); return; }
                        const full = await documents.get(d.id);
                        if (!full) return;
                        const t = full.template_id ? await templates.get(full.template_id) : null;
                        await downloadPdf(full.content, resolveTemplate(t?.config ?? null));
                      })}><Download className="h-4 w-4" /></Button>
                      <Button size="sm" variant="ghost" aria-label="Duplicate" onClick={() => act(d.id, async () => nav(`/documents/${await documents.duplicate(d.id)}`))}><Copy className="h-4 w-4" /></Button>
                      <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => { if (confirm(`Delete “${d.title}” permanently?`)) act(d.id, () => documents.remove(d.id)); }}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
