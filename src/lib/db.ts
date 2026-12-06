/**
 * Data access layer. Every query runs as the signed-in user, so Row Level Security
 * guarantees only her own rows are ever read or written.
 */
import { LessonDocumentSchema, type LessonDocument } from '@/doc/lessonSchema';
import { ExamDocumentSchema, type ExamDocument } from '@/doc/examSchema';
import { CLASSIC_TEMPLATE, type TemplateConfig } from '@/doc/template';
import { AppError, friendly } from './errors';
import { supabase } from './supabase';

function check<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    const offline = /fetch|network/i.test(res.error.message);
    throw new AppError(offline ? 'network' : 'database', offline ? friendly('network') : `${friendly('database')} (${res.error.message})`);
  }
  return res.data;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new AppError('unauthenticated', friendly('unauthenticated'), false);
  return data.user.id;
}

// ----------------------------------------------------------------- types
export type MemoryScope = 'global' | 'document_type' | 'subject' | 'year_group' | 'document';
export interface Memory {
  id: string; owner_id: string; instruction: string; category: string; scope: MemoryScope; scope_value: string | null;
  source: 'manual' | 'correction' | 'import' | 'ai_proposed'; priority: number; is_active: boolean;
  approval_status: 'proposed' | 'approved' | 'rejected'; created_at: string; updated_at: string;
}
export interface DocRow {
  id: string; title: string; doc_type: string; subject: string | null; year_group: string | null; curriculum: string | null;
  template_id: string | null; ai_provider: string | null; ai_model: string | null; status: 'draft' | 'final' | 'archived';
  is_favourite: boolean; folder: string | null; content: LessonDocument; created_at: string; updated_at: string;
}
export type DocSummary = Omit<DocRow, 'content'>;
export interface Profile { id: string; display_name: string; full_name: string | null; school: string | null; default_subject: string | null }
export interface Settings {
  owner_id: string; theme: 'light' | 'dark' | 'system'; language_variant: string; ai_provider: string; ai_model: string;
  temperature: number; hourly_request_limit: number; default_template_id: string | null;
}
export interface TemplateRow { id: string; name: string; category: string; engine_key: string; config: Partial<TemplateConfig>; is_default: boolean; is_favourite: boolean; updated_at: string }
export interface Correction { id: string; document_id: string | null; section_kind: string | null; original_text: string | null; corrected_text: string | null; apply_scope: string; memory_id: string | null; created_at: string }
export interface Example { id: string; document_id: string | null; doc_type: string; subject: string | null; year_group: string | null; title: string; notes: string | null; created_at: string }

const DOC_SUMMARY = 'id,title,doc_type,subject,year_group,curriculum,template_id,ai_provider,ai_model,status,is_favourite,folder,created_at,updated_at';

// ----------------------------------------------------------------- profile & settings
export const profiles = {
  get: async () => check(await supabase.from('profiles').select('*').eq('id', await uid()).maybeSingle()) as Profile | null,
  update: async (p: Partial<Profile>) => check(await supabase.from('profiles').update(p).eq('id', await uid()))
};

export const settings = {
  get: async () => check(await supabase.from('user_settings').select('*').eq('owner_id', await uid()).maybeSingle()) as Settings | null,
  update: async (s: Partial<Settings>) => check(await supabase.from('user_settings').update(s).eq('owner_id', await uid()))
};

// ----------------------------------------------------------------- memories
export const memories = {
  list: async () =>
    check(await supabase.from('ai_memories').select('*').order('approval_status').order('priority', { ascending: false }).order('updated_at', { ascending: false })) as Memory[],
  create: async (m: Pick<Memory, 'instruction' | 'category' | 'scope' | 'scope_value' | 'priority' | 'source'> & { approval_status?: Memory['approval_status'] }) =>
    check(await supabase.from('ai_memories').insert({ ...m, owner_id: await uid(), approval_status: m.approval_status ?? 'approved' }).select().single()) as Memory,
  update: async (id: string, patch: Partial<Memory>) => check(await supabase.from('ai_memories').update(patch).eq('id', id).select().single()) as Memory,
  remove: async (id: string) => check(await supabase.from('ai_memories').delete().eq('id', id)),
  similar: async (candidate: string, min = 0.4) =>
    (check(await supabase.rpc('find_similar_memories', { candidate, min_similarity: min })) ?? []) as { id: string; instruction: string; scope: string; scope_value: string | null; is_active: boolean; similarity: number }[]
};

export const corrections = {
  list: async (limit = 50) => check(await supabase.from('ai_corrections').select('*').order('created_at', { ascending: false }).limit(limit)) as Correction[],
  create: async (c: Omit<Correction, 'id' | 'created_at'>) => check(await supabase.from('ai_corrections').insert({ ...c, owner_id: await uid() }))
};

export const examples = {
  list: async () => check(await supabase.from('approved_examples').select('id,document_id,doc_type,subject,year_group,title,notes,created_at').order('created_at', { ascending: false })) as Example[],
  fromDocument: async (doc: DocRow, notes?: string) =>
    check(await supabase.from('approved_examples').insert({
      owner_id: await uid(), document_id: doc.id, doc_type: doc.doc_type, subject: doc.subject, year_group: doc.year_group,
      title: doc.title, notes: notes || null, content: doc.content
    })),
  remove: async (id: string) => check(await supabase.from('approved_examples').delete().eq('id', id))
};

// ----------------------------------------------------------------- documents
/** Library title: SEN copies are marked "(SEN)" in the app only — the printed cover stays the same. */
const examTitle = (c: ExamDocument) => (c.meta.sen && !/\(SEN\)/.test(c.meta.title) ? `${c.meta.title} (SEN)` : c.meta.title);

export const documents = {
  list: async (opts: { search?: string; type?: string; favourite?: boolean; status?: string; sort?: 'updated' | 'created' | 'title'; limit?: number } = {}) => {
    let q = supabase.from('generated_documents').select(DOC_SUMMARY);
    if (opts.search?.trim()) q = q.textSearch('search', opts.search.trim(), { type: 'websearch', config: 'english' });
    if (opts.type) q = q.eq('doc_type', opts.type);
    if (opts.favourite) q = q.eq('is_favourite', true);
    if (opts.status) q = q.eq('status', opts.status);
    const sort = opts.sort ?? 'updated';
    q = sort === 'title' ? q.order('title') : q.order(sort === 'created' ? 'created_at' : 'updated_at', { ascending: false });
    return check(await q.limit(opts.limit ?? 200)) as DocSummary[];
  },
  /** Lesson plans only (exams use getExam). Returns the row with doc_type so callers can redirect. */
  get: async (id: string) => {
    const row = check(await supabase.from('generated_documents').select('*').eq('id', id).maybeSingle()) as DocRow | null;
    if (row && row.doc_type === 'lesson_plan') row.content = LessonDocumentSchema.parse(row.content);
    return row;
  },
  getExam: async (id: string) => {
    const row = check(await supabase.from('generated_documents').select('*').eq('id', id).maybeSingle()) as (Omit<DocRow, 'content'> & { content: unknown }) | null;
    if (!row) return null;
    return { ...row, content: ExamDocumentSchema.parse(row.content) } as Omit<DocRow, 'content'> & { content: ExamDocument };
  },
  createExam: async (content: ExamDocument, extra: Partial<DocRow> = {}) => {
    const owner = await uid();
    const row = check(await supabase.from('generated_documents').insert({
      owner_id: owner, title: examTitle(content), doc_type: 'exam', subject: content.meta.subject || null,
      year_group: content.meta.yearGroup || null, content, ...extra
    }).select('id').single()) as { id: string };
    await supabase.from('document_versions').insert({ owner_id: owner, document_id: row.id, version: 1, content, note: 'Created' });
    return row.id;
  },
  saveExam: async (id: string, content: ExamDocument, note = 'Saved') => {
    const owner = await uid();
    check(await supabase.from('generated_documents').update({
      content, title: examTitle(content), subject: content.meta.subject || null, year_group: content.meta.yearGroup || null
    }).eq('id', id));
    const last = check(await supabase.from('document_versions').select('version').eq('document_id', id).order('version', { ascending: false }).limit(1)) as { version: number }[];
    check(await supabase.from('document_versions').insert({ owner_id: owner, document_id: id, version: (last[0]?.version ?? 0) + 1, content, note }));
  },
  create: async (content: LessonDocument, extra: Partial<DocRow> = {}) => {
    const owner = await uid();
    const row = check(await supabase.from('generated_documents').insert({
      owner_id: owner, title: content.meta.title, doc_type: 'lesson_plan', subject: content.meta.subject || null,
      year_group: content.meta.yearGroup || null, curriculum: content.meta.curriculum || null, content, ...extra
    }).select('id').single()) as { id: string };
    await supabase.from('document_versions').insert({ owner_id: owner, document_id: row.id, version: 1, content, note: extra.ai_provider ? 'AI generated' : 'Created' });
    return row.id;
  },
  /** Saves content and records a new version for history. */
  save: async (id: string, content: LessonDocument, note = 'Saved') => {
    const owner = await uid();
    check(await supabase.from('generated_documents').update({
      content, title: content.meta.title, subject: content.meta.subject || null, year_group: content.meta.yearGroup || null,
      curriculum: content.meta.curriculum || null
    }).eq('id', id));
    const last = check(await supabase.from('document_versions').select('version').eq('document_id', id).order('version', { ascending: false }).limit(1)) as { version: number }[];
    check(await supabase.from('document_versions').insert({ owner_id: owner, document_id: id, version: (last[0]?.version ?? 0) + 1, content, note }));
  },
  update: async (id: string, patch: Partial<Pick<DocRow, 'status' | 'is_favourite' | 'folder' | 'title' | 'template_id'>>) =>
    check(await supabase.from('generated_documents').update(patch).eq('id', id)),
  duplicate: async (id: string) => {
    const d = await documents.get(id);
    if (!d) throw new AppError('database', 'Document not found.');
    if (d.doc_type === 'exam') {
      const e = ExamDocumentSchema.parse(d.content);
      return documents.createExam({ ...e, meta: { ...e.meta, title: `${e.meta.title} (copy)` } }, { folder: d.folder });
    }
    const content = { ...d.content, meta: { ...d.content.meta, title: `${d.content.meta.title} (copy)` } };
    return documents.create(content, { template_id: d.template_id, folder: d.folder });
  },
  remove: async (id: string) => check(await supabase.from('generated_documents').delete().eq('id', id)),
  /** Lesson dates straight from the structured content (single query). */
  lessonDates: async () =>
    check(await supabase.from('generated_documents').select('id,title,lesson_date:content->meta->>date').eq('doc_type', 'lesson_plan').order('updated_at', { ascending: false }).limit(300)) as
      { id: string; title: string; lesson_date: string | null }[],
  versions: async (id: string) =>
    check(await supabase.from('document_versions').select('id,version,note,created_at').eq('document_id', id).order('version', { ascending: false })) as { id: string; version: number; note: string | null; created_at: string }[],
  version: async (versionId: string) =>
    LessonDocumentSchema.parse((check(await supabase.from('document_versions').select('content').eq('id', versionId).single()) as { content: unknown }).content)
};

// ----------------------------------------------------------------- templates
export const templates = {
  /** Ensures the built-in Canva-derived template exists for this account and returns all lesson templates. */
  ensureDefaults: async (): Promise<TemplateRow[]> => {
    const rows = check(await supabase.from('templates').select('*').eq('category', 'lesson_plan').order('created_at')) as TemplateRow[];
    if (rows.length) return rows;
    const created = check(await supabase.from('templates').insert({
      owner_id: await uid(), name: CLASSIC_TEMPLATE.name, category: 'lesson_plan', engine_key: CLASSIC_TEMPLATE.engineKey,
      config: CLASSIC_TEMPLATE, is_default: true, is_favourite: true
    }).select().single()) as TemplateRow;
    await supabase.from('template_versions').insert({ owner_id: await uid(), template_id: created.id, version: 1, config: CLASSIC_TEMPLATE });
    return [created];
  },
  get: async (id: string) => check(await supabase.from('templates').select('*').eq('id', id).maybeSingle()) as TemplateRow | null
};

// ----------------------------------------------------------------- dashboard & usage
export interface DashboardStats {
  documents: number; lesson_plans: number; memories_active: number; memories_proposed: number; corrections: number;
  examples: number; knowledge_documents: number; week_activity: { day: string; count: number }[];
}
export const stats = {
  dashboard: async () => check(await supabase.rpc('dashboard_stats')) as DashboardStats,
  usage: async (days = 30) => {
    const since = new Date(Date.now() - days * 86400_000).toISOString();
    return check(await supabase.from('ai_usage').select('provider,model,kind,input_tokens,output_tokens,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(2000)) as
      { provider: string; model: string; kind: string; input_tokens: number | null; output_tokens: number | null; created_at: string }[];
  },
  history: async (limit = 30) =>
    check(await supabase.from('generation_history').select('kind,provider,model,status,error_code,duration_ms,created_at,memory_ids').order('created_at', { ascending: false }).limit(limit)) as
      { kind: string; provider: string; model: string; status: string; error_code: string | null; duration_ms: number | null; created_at: string; memory_ids: string[] }[]
};

// ----------------------------------------------------------------- backup
const BACKUP_TABLES = ['profiles', 'user_settings', 'ai_memories', 'memory_categories', 'ai_corrections', 'approved_examples', 'templates', 'template_versions', 'generated_documents', 'document_versions', 'subjects', 'class_profiles', 'knowledge_documents'] as const;

export const backup = {
  /** Complete, portable export of everything she owns (files in storage are listed by path). */
  exportAll: async () => {
    const out: Record<string, unknown> = { app: 'mrs-sarra-teacher-studio', format: 1, exported_at: new Date().toISOString() };
    for (const t of BACKUP_TABLES) out[t] = check(await supabase.from(t).select('*'));
    return out;
  },
  exportMemories: async () => ({ app: 'mrs-sarra-teacher-studio', kind: 'memories', format: 1, exported_at: new Date().toISOString(), memories: await memories.list() }),
  /** Imports memories from a previous export, skipping exact duplicates. Returns counts. */
  importMemories: async (payload: unknown) => {
    const list = (payload as { memories?: unknown[] })?.memories;
    if (!Array.isArray(list)) throw new AppError('file_failed', 'This file is not a Teacher Studio memory export.');
    const existing = new Set((await memories.list()).map((m) => m.instruction.trim().toLowerCase()));
    let added = 0, skipped = 0;
    for (const raw of list.slice(0, 2000)) {
      const m = raw as Partial<Memory>;
      if (!m.instruction || typeof m.instruction !== 'string') { skipped++; continue; }
      if (existing.has(m.instruction.trim().toLowerCase())) { skipped++; continue; }
      const scope = (['global', 'document_type', 'subject', 'year_group', 'document'] as const).includes(m.scope as MemoryScope) ? (m.scope as MemoryScope) : 'global';
      await memories.create({
        instruction: m.instruction.slice(0, 2000), category: String(m.category ?? 'instruction').slice(0, 60),
        scope: scope === 'document' ? 'global' : scope, scope_value: scope === 'global' || scope === 'document' ? null : m.scope_value ?? null,
        priority: Math.min(100, Math.max(0, Number(m.priority ?? 50))), source: 'import',
        approval_status: m.approval_status === 'proposed' ? 'proposed' : 'approved'
      });
      existing.add(m.instruction.trim().toLowerCase());
      added++;
    }
    return { added, skipped };
  }
};

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
