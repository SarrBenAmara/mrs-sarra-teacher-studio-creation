import type { LessonDocument, Section } from '@/doc/lessonSchema';
import type { ExamPart, Question, QuestionKind } from '@/doc/examSchema';
import { AppError, friendly } from './errors';
import { supabase, SUPABASE_ANON, SUPABASE_URL } from './supabase';

/** All AI calls go through protected Supabase Edge Functions. No AI key exists in the browser. */
async function call<T>(fn: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AppError('unauthenticated', friendly('unauthenticated'), false);
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, apikey: SUPABASE_ANON },
      body: JSON.stringify(body)
    });
  } catch {
    throw new AppError('network', friendly('network'));
  }
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); } catch { /* non-JSON */ }
  if (!res.ok) {
    const code = parsed?.error?.code ?? (res.status === 401 ? 'unauthenticated' : 'unknown');
    const detail = parsed?.error?.message as string | undefined;
    const message = code === 'invalid_response' || code === 'unavailable' || code === 'timeout' || code === 'bad_request' || code === 'unknown' || code === 'missing_prompt' || code === 'bad_resource'
      ? detail ?? friendly(code)
      : friendly(code, detail);
    throw new AppError(code, message, !['forbidden', 'not_configured', 'invalid_credentials'].includes(code));
  }
  return parsed as T;
}

export interface LessonFields {
  subject?: string; yearGroup?: string; date?: string; teacher?: string; school?: string; curriculum?: string;
  unit?: string; topic?: string; title?: string; durationMinutes?: number | null; sessions?: number | null;
  lessonType?: string; academicLevel?: string; detailLevel?: string; differentiation?: string; sen?: string;
  resourcesAvailable?: string; homework?: string; additional?: string;
}

export interface ResourcePayload {
  name: string;
  kind: 'text' | 'image';
  pages?: { page: number | null; text: string }[];
  mimeType?: string;
  data?: string;
}

export interface GenerateResult {
  documentId: string | null;
  content: LessonDocument;
  warnings: string[];
  applied: {
    memories: { id: string; instruction: string; scope: string; scope_value: string | null }[];
    examples: { id: string; title: string }[];
    knowledge: { title: string; page: number | null }[];
  };
  provider: string;
  model: string;
  usage: { input: number; output: number };
}

export const ai = {
  generateLesson: (body: { mode: 'generate' | 'resources'; prompt: string; fields: LessonFields; templateId?: string | null; resources?: ResourcePayload[] }) =>
    call<GenerateResult>('generate-lesson', body),
  regenerateSection: (body: { documentId?: string | null; content: LessonDocument; sectionId: string; instruction?: string }) =>
    call<{ section: Section; appliedMemories: number }>('regenerate-section', body),
  proposeMemory: (body: {
    kind: 'instruction' | 'correction'; text?: string; original?: string; corrected?: string; sectionTitle?: string;
    scope?: 'document_type' | 'subject' | 'year_group' | 'global' | 'document'; scopeValue?: string | null;
  }) => call<{ proposals: MemoryProposal[]; conflicts: { existing: string; proposal_index: number; explanation: string }[]; similar: SimilarMemory[] }>('propose-memory', body),
  generateExam: (body: {
    mode: 'exam'; prompt: string;
    meta: { subject?: string; yearGroup?: string; examType?: string; totalMarks: number; durationMinutes?: number | null; title?: string; markStyle?: string };
    blueprint?: { title: string; marks?: number; questions?: { kind: QuestionKind; marks?: number; topic?: string }[] }[];
    resources?: ResourcePayload[];
  }) => call<{ parts: ExamPart[]; verificationNotes: string[]; appliedMemories: number; model: string }>('generate-exam', body),
  generateQuestion: (body: {
    mode: 'question'; prompt?: string;
    meta: { subject?: string; yearGroup?: string; examType?: string; totalMarks: number; title?: string };
    question: { kind: QuestionKind; marks: number; topic?: string; partTitle?: string; count?: number };
  }) => call<{ question: Question; verificationNotes: string[]; appliedMemories: number }>('generate-exam', body),
  adaptForSen: (body: {
    mode: 'sen';
    meta: { subject?: string; yearGroup?: string; examType?: string; totalMarks: number; title?: string };
    sen: { kinds: string[]; threeChoices: boolean; questions: Question[] };
  }) => call<{ questions: Question[]; verificationNotes: string[]; model: string }>('generate-exam', body),
  engine: <T>(action: 'status' | 'models' | 'test', provider?: string) => call<T>('ai-engine', { action, provider })
};

export interface MemoryProposal {
  instruction: string;
  category: string;
  scope: 'global' | 'document_type' | 'subject' | 'year_group' | 'document';
  scope_value: string | null;
  priority: number;
  rationale: string;
}

export interface SimilarMemory { id: string; instruction: string; scope: string; scope_value: string | null; is_active: boolean; similarity: number }
