-- Classroom Screen: classes, students and their points.
-- Student names stay in this private database (owner-only RLS) and are never sent to the AI.
create table if not exists public.classroom_classes (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- [{ id, name, emoji, plus, minus, team }]
  students jsonb not null default '[]'::jsonb check (jsonb_typeof(students) = 'array' and jsonb_array_length(students) <= 60),
  -- [{ id, name, emoji }]
  teams jsonb not null default '[]'::jsonb check (jsonb_typeof(teams) = 'array' and jsonb_array_length(teams) <= 12),
  -- reasons, milestone size, display options
  settings jsonb not null default '{}'::jsonb,
  -- last point changes, newest first: [{ at, studentId, delta, reason }]
  history jsonb not null default '[]'::jsonb check (jsonb_typeof(history) = 'array' and jsonb_array_length(history) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists classroom_classes_owner_idx on public.classroom_classes(owner_id);

drop trigger if exists classroom_classes_updated_at on public.classroom_classes;
create trigger classroom_classes_updated_at before update on public.classroom_classes
  for each row execute function public.set_updated_at();

alter table public.classroom_classes enable row level security;
drop policy if exists "owner select" on public.classroom_classes;
drop policy if exists "owner insert" on public.classroom_classes;
drop policy if exists "owner update" on public.classroom_classes;
drop policy if exists "owner delete" on public.classroom_classes;
create policy "owner select" on public.classroom_classes for select using (owner_id = auth.uid());
create policy "owner insert" on public.classroom_classes for insert with check (owner_id = auth.uid());
create policy "owner update" on public.classroom_classes for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner delete" on public.classroom_classes for delete using (owner_id = auth.uid());
