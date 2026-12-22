-- TradingMG Pro : chat global de l'équipe et mises à jour en temps réel
-- À exécuter une fois dans Supabase > SQL Editor.
-- Le script peut être relancé.

-- ==========================================
-- 1. MESSAGES DU CHAT D'ÉQUIPE
-- ==========================================
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists idx_team_messages_team_created
  on public.team_messages (team_id, created_at desc);

alter table public.team_messages enable row level security;

revoke all on public.team_messages from anon, authenticated;
grant select, insert, delete on public.team_messages to authenticated;
grant all privileges on public.team_messages to service_role;

drop policy if exists "team_messages_select" on public.team_messages;
create policy "team_messages_select" on public.team_messages
for select to authenticated
using (public.is_team_member(team_id));

drop policy if exists "team_messages_insert" on public.team_messages;
create policy "team_messages_insert" on public.team_messages
for insert to authenticated
with check (author_id = auth.uid() and public.is_team_member(team_id));

drop policy if exists "team_messages_delete" on public.team_messages;
create policy "team_messages_delete" on public.team_messages
for delete to authenticated
using (
  public.is_team_member(team_id)
  and (author_id = auth.uid() or public.is_team_admin(team_id))
);

-- ==========================================
-- RÉACTIONS SUR LES MESSAGES
-- Chaque membre peut ajouter une réaction par message.
-- ==========================================
create table if not exists public.team_message_reactions (
  message_id uuid not null references public.team_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '😡')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists idx_team_message_reactions_team
  on public.team_message_reactions (team_id);

alter table public.team_message_reactions enable row level security;

revoke all on public.team_message_reactions from anon, authenticated;
grant select, insert, update, delete on public.team_message_reactions to authenticated;
grant all privileges on public.team_message_reactions to service_role;

drop policy if exists "team_message_reactions_select" on public.team_message_reactions;
create policy "team_message_reactions_select" on public.team_message_reactions
for select to authenticated
using (public.is_team_member(team_id));

drop policy if exists "team_message_reactions_insert" on public.team_message_reactions;
create policy "team_message_reactions_insert" on public.team_message_reactions
for insert to authenticated
with check (
  user_id = auth.uid()
  and public.is_team_member(team_id)
  and exists (
    select 1 from public.team_messages m
    where m.id = message_id and m.team_id = team_message_reactions.team_id
  )
);

drop policy if exists "team_message_reactions_update" on public.team_message_reactions;
create policy "team_message_reactions_update" on public.team_message_reactions
for update to authenticated
using (user_id = auth.uid() and public.is_team_member(team_id))
with check (user_id = auth.uid() and public.is_team_member(team_id));

drop policy if exists "team_message_reactions_delete" on public.team_message_reactions;
create policy "team_message_reactions_delete" on public.team_message_reactions
for delete to authenticated
using (user_id = auth.uid());

-- ==========================================
-- FICHIERS DU CHAT
-- Espace privé limité à 20 Mo par fichier. Les fichiers passent par
-- l'application, qui vérifie l'appartenance à l'équipe.
-- Les informations du fichier sont enregistrées dans le message.
-- ==========================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('team-chat', 'team-chat', false, 20971520)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit;

-- ==========================================
-- 2. TEMPS RÉEL (WEBSOCKET SUPABASE)
-- Les changements de ces tables sont diffusés aux membres autorisés.
-- Les règles RLS continuent de s'appliquer.
-- ==========================================
alter table public.team_messages replica identity full;
alter table public.team_message_reactions replica identity full;
alter table public.notifications replica identity full;
alter table public.trades replica identity full;
alter table public.trade_comments replica identity full;
alter table public.team_resources replica identity full;

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach t in array array[
    'team_messages',
    'team_message_reactions',
    'notifications',
    'trades',
    'trade_comments',
    'team_resources'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';

-- Vérification
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
order by tablename;
