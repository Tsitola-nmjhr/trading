-- TradingMG Pro : certifications prop firm de l'équipe
-- À exécuter une fois dans Supabase > SQL Editor.
-- Le script peut être relancé.

create table if not exists public.team_certifications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  firm_name text not null check (char_length(trim(firm_name)) > 0 and char_length(firm_name) <= 80),
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 160),
  notes text check (notes is null or char_length(notes) <= 500),
  file_path text not null,
  file_name text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 20971520),
  mime_type text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_team_certifications_team_created
  on public.team_certifications (team_id, created_at desc);

alter table public.team_certifications enable row level security;

revoke all on public.team_certifications from anon, authenticated;
grant select, insert, delete on public.team_certifications to authenticated;
grant all privileges on public.team_certifications to service_role;

drop policy if exists "team_certifications_select" on public.team_certifications;
create policy "team_certifications_select" on public.team_certifications
for select to authenticated
using (public.is_team_member(team_id));

drop policy if exists "team_certifications_insert" on public.team_certifications;
create policy "team_certifications_insert" on public.team_certifications
for insert to authenticated
with check (author_id = auth.uid() and public.is_team_member(team_id));

drop policy if exists "team_certifications_delete" on public.team_certifications;
create policy "team_certifications_delete" on public.team_certifications
for delete to authenticated
using (
  public.is_team_member(team_id)
  and (author_id = auth.uid() or public.is_team_admin(team_id))
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'team-certifications',
  'team-certifications',
  false,
  20971520,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.team_certifications replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'team_certifications'
  ) then
    alter publication supabase_realtime add table public.team_certifications;
  end if;
end;
$$;

notify pgrst, 'reload schema';
