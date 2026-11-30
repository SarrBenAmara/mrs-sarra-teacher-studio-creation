-- =====================================================================
-- Mrs Sarra — Teacher Studio : initial schema (Phase 1)
-- Every user-owned table carries owner_id and is protected by Row Level
-- Security so that the anon key can only ever reach the caller's rows.
-- =====================================================================

create extension if not exists pg_trgm;
create extension if not exists "uuid-ossp";

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- profiles / settings
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Mrs Sarra' check (char_length(display_name) <= 120),
  full_name text check (char_length(full_name) <= 200),
  school text check (char_length(school) <= 200),
  default_subject text check (char_length(default_subject) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark', 'system')),
  language_variant text not null default 'en-GB' check (char_length(language_variant) <= 20),
  ai_provider text not null default 'gemini' check (ai_provider in ('gemini', 'claude', 'openai', 'groq', 'openrouter', 'ollama')),
  ai_model text not null default 'gemini-3.5-flash' check (char_length(ai_model) <= 120),
  temperature numeric(3,2) not null default 0.4 check (temperature between 0 and 2),
  hourly_request_limit int not null default 40 check (hourly_request_limit between 1 and 1000),
  default_template_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create profile + settings automatically when an auth user is created.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', null))
  on conflict do nothing;
  insert into public.user_settings (owner_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Subjects & class profiles (lightweight in Phase 1)
-- ---------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  curriculum text check (char_length(curriculum) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table public.class_profiles (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),       -- e.g. "Year 9"
  section text check (char_length(section) <= 120),
  academic_level text check (char_length(academic_level) <= 120),
  notes text check (char_length(notes) <= 4000),                        -- never auto-sent to AI
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- AI memory
-- ---------------------------------------------------------------------
create table public.memory_categories (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9_-]{1,60}$'),
  label text not null check (char_length(label) <= 120),
  created_at timestamptz not null default now(),
  unique (owner_id, slug)
);

create table public.ai_memories (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  instruction text not null check (char_length(instruction) between 3 and 2000),
  -- instruction | methodology | formatting | terminology | assessment | homework | other
  category text not null default 'instruction' check (char_length(category) <= 60),
  -- global | document_type | subject | year_group | document
  scope text not null default 'global' check (scope in ('global', 'document_type', 'subject', 'year_group', 'document')),
  scope_value text check (char_length(scope_value) <= 200),          -- e.g. 'lesson_plan', 'English', 'Year 9', document id
  source text not null default 'manual' check (source in ('manual', 'correction', 'import', 'ai_proposed')),
  priority int not null default 50 check (priority between 0 and 100),
  is_active boolean not null default true,
  approval_status text not null default 'approved' check (approval_status in ('proposed', 'approved', 'rejected')),
  search tsvector generated always as (to_tsvector('english', instruction)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scope = 'global' or scope_value is not null)
);
create index ai_memories_owner_idx on public.ai_memories (owner_id, is_active, approval_status);
create index ai_memories_scope_idx on public.ai_memories (owner_id, scope, scope_value);
create index ai_memories_search_idx on public.ai_memories using gin (search);
create index ai_memories_trgm_idx on public.ai_memories using gin (instruction gin_trgm_ops);

create table public.ai_corrections (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid,
  section_kind text check (char_length(section_kind) <= 60),
  original_text text check (char_length(original_text) <= 20000),
  corrected_text text check (char_length(corrected_text) <= 20000),
  apply_scope text not null check (apply_scope in ('document', 'document_type', 'subject', 'year_group', 'global')),
  memory_id uuid references public.ai_memories(id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_corrections_owner_idx on public.ai_corrections (owner_id, created_at desc);

-- ---------------------------------------------------------------------
-- Templates
-- ---------------------------------------------------------------------
create table public.templates (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  category text not null default 'lesson_plan' check (category in ('lesson_plan', 'lesson_notes', 'worksheet', 'exam', 'answer_key', 'report', 'presentation', 'other')),
  engine_key text not null default 'classic-lesson-plan' check (char_length(engine_key) <= 80),
  config jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  is_favourite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index templates_owner_idx on public.templates (owner_id, category);

create table public.template_versions (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id uuid not null references public.templates(id) on delete cascade,
  version int not null,
  config jsonb not null,
  created_at timestamptz not null default now(),
  unique (template_id, version)
);

alter table public.user_settings
  add constraint user_settings_default_template_fk
  foreign key (default_template_id) references public.templates(id) on delete set null;

-- ---------------------------------------------------------------------
-- Generated documents
-- ---------------------------------------------------------------------
create table public.generated_documents (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  doc_type text not null default 'lesson_plan' check (char_length(doc_type) <= 60),
  subject text check (char_length(subject) <= 120),
  year_group text check (char_length(year_group) <= 120),
  curriculum text check (char_length(curriculum) <= 200),
  template_id uuid references public.templates(id) on delete set null,
  ai_provider text check (char_length(ai_provider) <= 60),
  ai_model text check (char_length(ai_model) <= 120),
  status text not null default 'draft' check (status in ('draft', 'final', 'archived')),
  is_favourite boolean not null default false,
  folder text check (char_length(folder) <= 200),
  content jsonb not null,                                  -- structured content, independent of PDF
  export_path text,                                        -- optional stored PDF in private bucket
  search tsvector generated always as (
    to_tsvector('english', coalesce(title,'') || ' ' || coalesce(subject,'') || ' ' || coalesce(year_group,''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index generated_documents_owner_idx on public.generated_documents (owner_id, updated_at desc);
create index generated_documents_search_idx on public.generated_documents using gin (search);

create table public.document_versions (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null references public.generated_documents(id) on delete cascade,
  version int not null,
  content jsonb not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

alter table public.ai_corrections
  add constraint ai_corrections_document_fk
  foreign key (document_id) references public.generated_documents(id) on delete set null;

create table public.approved_examples (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid references public.generated_documents(id) on delete set null,
  doc_type text not null default 'lesson_plan' check (char_length(doc_type) <= 60),
  subject text check (char_length(subject) <= 120),
  year_group text check (char_length(year_group) <= 120),
  title text not null check (char_length(title) <= 300),
  notes text check (char_length(notes) <= 2000),
  content jsonb not null,                                  -- snapshot, survives document deletion
  created_at timestamptz not null default now()
);
create index approved_examples_owner_idx on public.approved_examples (owner_id, doc_type, subject);

-- ---------------------------------------------------------------------
-- Knowledge library (schema now; full processing pipeline in Phase 2)
-- ---------------------------------------------------------------------
create table public.knowledge_documents (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 300),
  category text check (char_length(category) <= 120),
  storage_path text not null,
  mime_type text not null check (char_length(mime_type) <= 120),
  size_bytes bigint not null check (size_bytes >= 0 and size_bytes <= 52428800),
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'indexed', 'ready', 'failed')),
  error text,
  page_count int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.knowledge_chunks (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  page_number int,
  chunk_index int not null,
  content text not null check (char_length(content) <= 8000),
  search tsvector generated always as (to_tsvector('english', content)) stored,
  -- embedding vector(768)  -- added in Phase 2 together with the pgvector extension
  created_at timestamptz not null default now()
);
create index knowledge_chunks_search_idx on public.knowledge_chunks using gin (search);
create index knowledge_chunks_doc_idx on public.knowledge_chunks (owner_id, document_id);

-- ---------------------------------------------------------------------
-- Generation history & usage
-- ---------------------------------------------------------------------
create table public.generation_history (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.generated_documents(id) on delete set null,
  kind text not null check (char_length(kind) <= 60),         -- generate_lesson | regenerate_section | propose_memory | test
  provider text not null,
  model text not null,
  status text not null check (status in ('success', 'error')),
  error_code text,
  memory_ids uuid[] not null default '{}',                    -- which memories were applied
  example_ids uuid[] not null default '{}',
  duration_ms int,
  created_at timestamptz not null default now()
);
create index generation_history_owner_idx on public.generation_history (owner_id, created_at desc);

create table public.ai_usage (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  model text not null,
  kind text not null,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index ai_usage_owner_idx on public.ai_usage (owner_id, created_at desc);

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','subjects','class_profiles','ai_memories','templates','generated_documents','knowledge_documents']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select using (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

alter table public.user_settings enable row level security;
create policy "own settings read" on public.user_settings for select using (owner_id = auth.uid());
create policy "own settings update" on public.user_settings for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Generic owner-only policies for user tables.
do $$
declare t text;
begin
  foreach t in array array['subjects','class_profiles','memory_categories','ai_memories','ai_corrections','templates','template_versions','generated_documents','document_versions','approved_examples','knowledge_documents','knowledge_chunks']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner select" on public.%I for select using (owner_id = auth.uid())', t);
    execute format('create policy "owner insert" on public.%I for insert with check (owner_id = auth.uid())', t);
    execute format('create policy "owner update" on public.%I for update using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('create policy "owner delete" on public.%I for delete using (owner_id = auth.uid())', t);
  end loop;
end $$;

-- History & usage: readable by owner, written only by Edge Functions (service role bypasses RLS).
alter table public.generation_history enable row level security;
create policy "owner read history" on public.generation_history for select using (owner_id = auth.uid());
alter table public.ai_usage enable row level security;
create policy "owner read usage" on public.ai_usage for select using (owner_id = auth.uid());

-- ---------------------------------------------------------------------
-- Memory helpers (SECURITY INVOKER: they run under the caller's RLS)
-- ---------------------------------------------------------------------

-- Find existing memories similar to a candidate instruction (duplicate / conflict detection).
create or replace function public.find_similar_memories(candidate text, min_similarity real default 0.35)
returns table (id uuid, instruction text, scope text, scope_value text, is_active boolean, similarity real)
language sql stable security invoker set search_path = public as $$
  select m.id, m.instruction, m.scope, m.scope_value, m.is_active, similarity(m.instruction, candidate) as similarity
  from public.ai_memories m
  where m.owner_id = auth.uid()
    and m.approval_status <> 'rejected'
    and similarity(m.instruction, candidate) >= min_similarity
  order by similarity desc
  limit 10;
$$;

-- Retrieve the memories that apply to a generation request.
-- Scoped memories match exactly (case-insensitive); global ones always apply.
-- Ranked by scope specificity, priority, then keyword relevance to the request.
create or replace function public.retrieve_memories(
  p_doc_type text, p_subject text, p_year_group text, p_document_id uuid, p_query text, p_limit int default 40
)
returns table (id uuid, instruction text, category text, scope text, scope_value text, priority int, rank real)
language sql stable security invoker set search_path = public as $$
  select m.id, m.instruction, m.category, m.scope, m.scope_value, m.priority,
         (case m.scope when 'document' then 4 when 'year_group' then 3 when 'subject' then 3 when 'document_type' then 2 else 1 end)::real
         + m.priority / 100.0
         + coalesce(ts_rank(m.search, websearch_to_tsquery('english', coalesce(p_query, ''))), 0) as rank
  from public.ai_memories m
  where m.owner_id = auth.uid()
    and m.is_active
    and m.approval_status = 'approved'
    and (
      m.scope = 'global'
      or (m.scope = 'document_type' and lower(m.scope_value) = lower(coalesce(p_doc_type, '')))
      or (m.scope = 'subject' and lower(m.scope_value) = lower(coalesce(p_subject, '')))
      or (m.scope = 'year_group' and lower(m.scope_value) = lower(coalesce(p_year_group, '')))
      or (m.scope = 'document' and p_document_id is not null and m.scope_value = p_document_id::text)
    )
  order by rank desc, m.updated_at desc
  limit greatest(1, least(p_limit, 80));
$$;

-- Dashboard statistics from real data only.
create or replace function public.dashboard_stats()
returns json language sql stable security invoker set search_path = public as $$
  select json_build_object(
    'documents', (select count(*) from public.generated_documents where owner_id = auth.uid()),
    'lesson_plans', (select count(*) from public.generated_documents where owner_id = auth.uid() and doc_type = 'lesson_plan'),
    'memories_active', (select count(*) from public.ai_memories where owner_id = auth.uid() and is_active and approval_status = 'approved'),
    'memories_proposed', (select count(*) from public.ai_memories where owner_id = auth.uid() and approval_status = 'proposed'),
    'corrections', (select count(*) from public.ai_corrections where owner_id = auth.uid()),
    'examples', (select count(*) from public.approved_examples where owner_id = auth.uid()),
    'knowledge_documents', (select count(*) from public.knowledge_documents where owner_id = auth.uid()),
    'week_activity', (
      select coalesce(json_agg(json_build_object('day', d::date, 'count', c) order by d), '[]'::json)
      from (
        select gs as d, (select count(*) from public.generated_documents g
                         where g.owner_id = auth.uid() and g.updated_at::date = gs::date) as c
        from generate_series(current_date - 6, current_date, interval '1 day') gs
      ) x
    )
  );
$$;

-- ---------------------------------------------------------------------
-- Private storage buckets
-- Files are stored under "<owner uuid>/..." and only that owner may access them.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('knowledge', 'knowledge', false, 52428800),
       ('exports', 'exports', false, 26214400),
       ('branding', 'branding', false, 5242880)
on conflict (id) do nothing;

create policy "owner reads own files" on storage.objects for select
  using (bucket_id in ('knowledge','exports','branding') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner uploads own files" on storage.objects for insert
  with check (bucket_id in ('knowledge','exports','branding') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner updates own files" on storage.objects for update
  using (bucket_id in ('knowledge','exports','branding') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner deletes own files" on storage.objects for delete
  using (bucket_id in ('knowledge','exports','branding') and (storage.foldername(name))[1] = auth.uid()::text);
