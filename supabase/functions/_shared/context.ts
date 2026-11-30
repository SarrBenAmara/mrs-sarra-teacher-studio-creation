import type { Ctx } from './http.ts';

export interface RetrievedMemory {
  id: string;
  instruction: string;
  category: string;
  scope: string;
  scope_value: string | null;
  priority: number;
}

export interface RetrievedExample {
  id: string;
  title: string;
  notes: string | null;
  content: unknown;
}

export interface RetrievedKnowledge {
  documentTitle: string;
  page: number | null;
  content: string;
}

export interface RetrievalInput {
  docType: string;
  subject?: string;
  yearGroup?: string;
  documentId?: string | null;
  query: string;
}

/** Step 4–5: applicable permanent instructions and teaching preferences (RLS-scoped). */
export async function retrieveMemories(ctx: Ctx, input: RetrievalInput): Promise<RetrievedMemory[]> {
  const { data, error } = await ctx.db.rpc('retrieve_memories', {
    p_doc_type: input.docType,
    p_subject: input.subject ?? null,
    p_year_group: input.yearGroup ?? null,
    p_document_id: input.documentId ?? null,
    p_query: input.query.slice(0, 500),
    p_limit: 40
  });
  if (error) throw error;
  return (data ?? []) as RetrievedMemory[];
}

/** Step 6: up to two approved examples, preferring the same subject. */
export async function retrieveExamples(ctx: Ctx, input: RetrievalInput): Promise<RetrievedExample[]> {
  const base = () => ctx.db.from('approved_examples').select('id,title,notes,content,subject').eq('doc_type', input.docType);
  let rows: any[] = [];
  if (input.subject) {
    const { data } = await base().ilike('subject', input.subject).order('created_at', { ascending: false }).limit(2);
    rows = data ?? [];
  }
  if (rows.length < 2) {
    const { data } = await base().order('created_at', { ascending: false }).limit(4);
    for (const r of data ?? []) if (!rows.find((x) => x.id === r.id) && rows.length < 2) rows.push(r);
  }
  return rows.map((r) => ({ id: r.id, title: r.title, notes: r.notes, content: r.content }));
}

/** Step 7: keyword retrieval over the knowledge library (empty until Phase 2 indexing). */
export async function retrieveKnowledge(ctx: Ctx, input: RetrievalInput): Promise<RetrievedKnowledge[]> {
  const q = input.query.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().slice(0, 300);
  if (!q) return [];
  const { data, error } = await ctx.db
    .from('knowledge_chunks')
    .select('content,page_number,knowledge_documents(title)')
    .textSearch('search', q, { type: 'websearch', config: 'english' })
    .limit(6);
  if (error) return [];
  return (data ?? []).map((r: any) => ({
    documentTitle: r.knowledge_documents?.title ?? 'Library document',
    page: r.page_number,
    content: String(r.content).slice(0, 2500)
  }));
}

/** Compact an example so we never send whole documents. */
export function compactExample(content: unknown, maxChars = 4000): string {
  const s = JSON.stringify(content);
  return s.length > maxChars ? s.slice(0, maxChars) + '…(truncated)' : s;
}
