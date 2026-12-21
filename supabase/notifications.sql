-- TradingMG Pro : notifications de l'application
-- À exécuter une fois dans Supabase > SQL Editor.
-- Le script peut être relancé : les notifications existantes sont conservées.
--
-- Une notification est créée pour chaque autre membre de l'équipe lorsqu'un
-- membre ajoute un trade, ajoute une ressource, commente un trade ou répond
-- à un commentaire. L'état lu / non lu est enregistré pour chaque destinataire.

-- ==========================================
-- 1. TABLE
-- ==========================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  team_id uuid not null references public.teams(id) on delete cascade,
  notification_type text not null
    check (notification_type in ('trade', 'resource', 'comment', 'reply')),
  source_key text not null,
  trade_id uuid references public.trades(id) on delete cascade,
  resource_id uuid references public.team_resources(id) on delete cascade,
  comment_id uuid references public.trade_comments(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (recipient_id, source_key)
);

create index if not exists idx_notifications_recipient
  on public.notifications (recipient_id, created_at desc);

create index if not exists idx_notifications_unread
  on public.notifications (recipient_id)
  where read_at is null;

-- ==========================================
-- 2. CRÉATION AUTOMATIQUE PAR DÉCLENCHEURS
-- ==========================================
create or replace function public.notify_team_members(
  p_team_id uuid,
  p_actor_id uuid,
  p_type text,
  p_source_key text,
  p_trade_id uuid,
  p_resource_id uuid,
  p_comment_id uuid,
  p_created_at timestamptz,
  p_read boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (
    recipient_id, actor_id, team_id, notification_type, source_key,
    trade_id, resource_id, comment_id, created_at, read_at
  )
  select
    tm.user_id,
    p_actor_id,
    p_team_id,
    p_type,
    p_source_key,
    p_trade_id,
    p_resource_id,
    p_comment_id,
    coalesce(p_created_at, now()),
    case when p_read then now() else null end
  from public.team_members tm
  where tm.team_id = p_team_id
    and tm.user_id <> p_actor_id
  on conflict (recipient_id, source_key) do nothing;
end;
$$;

revoke all on function public.notify_team_members(uuid, uuid, text, text, uuid, uuid, uuid, timestamptz, boolean) from public, anon, authenticated;

create or replace function public.notify_new_trade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_team_members(
    new.team_id, new.author_id, 'trade', 'trade:' || new.id,
    new.id, null, null, new.created_at, false
  );
  return new;
end;
$$;

create or replace function public.notify_new_resource()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_team_members(
    new.team_id, new.author_id, 'resource', 'resource:' || new.id,
    null, new.id, null, new.created_at, false
  );
  return new;
end;
$$;

create or replace function public.notify_new_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team_id uuid;
  v_type text;
begin
  select team_id into v_team_id from public.trades where id = new.trade_id;
  if v_team_id is null then
    return new;
  end if;

  if new.body ~* '^\[\[reply:[0-9a-f-]{36}\]\]' then
    v_type := 'reply';
  else
    v_type := 'comment';
  end if;

  perform public.notify_team_members(
    v_team_id, new.author_id, v_type, 'comment:' || new.id,
    new.trade_id, null, new.id, new.created_at, false
  );
  return new;
end;
$$;

drop trigger if exists trades_notify on public.trades;
create trigger trades_notify
after insert on public.trades
for each row execute function public.notify_new_trade();

drop trigger if exists team_resources_notify on public.team_resources;
create trigger team_resources_notify
after insert on public.team_resources
for each row execute function public.notify_new_resource();

drop trigger if exists trade_comments_notify on public.trade_comments;
create trigger trade_comments_notify
after insert on public.trade_comments
for each row execute function public.notify_new_comment();

-- ==========================================
-- 3. DROITS ET SÉCURITÉ
-- Chaque utilisateur voit et modifie uniquement ses propres notifications.
-- Les notifications sont créées uniquement par les déclencheurs.
-- ==========================================
alter table public.notifications enable row level security;

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications
for select to authenticated
using (
  recipient_id = auth.uid()
  and public.is_team_member(team_id)
);

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications
for update to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid());

drop policy if exists "notifications_delete" on public.notifications;
create policy "notifications_delete" on public.notifications
for delete to authenticated
using (recipient_id = auth.uid());

-- ==========================================
-- 4. REPRISE DE L'ACTIVITÉ EXISTANTE
-- L'activité de plus de 7 jours est enregistrée comme déjà lue.
-- ==========================================
do $$
declare
  r record;
begin
  for r in select id, team_id, author_id, created_at from public.trades loop
    perform public.notify_team_members(
      r.team_id, r.author_id, 'trade', 'trade:' || r.id,
      r.id, null, null, r.created_at, r.created_at < now() - interval '7 days'
    );
  end loop;

  for r in select id, team_id, author_id, created_at from public.team_resources loop
    perform public.notify_team_members(
      r.team_id, r.author_id, 'resource', 'resource:' || r.id,
      null, r.id, null, r.created_at, r.created_at < now() - interval '7 days'
    );
  end loop;

  for r in
    select c.id, c.trade_id, c.author_id, c.body, c.created_at, t.team_id
    from public.trade_comments c
    join public.trades t on t.id = c.trade_id
  loop
    perform public.notify_team_members(
      r.team_id,
      r.author_id,
      case when r.body ~* '^\[\[reply:[0-9a-f-]{36}\]\]' then 'reply' else 'comment' end,
      'comment:' || r.id,
      r.trade_id, null, r.id, r.created_at, r.created_at < now() - interval '7 days'
    );
  end loop;
end;
$$;

-- Vérification
select notification_type, count(*) as total, count(*) filter (where read_at is null) as non_lues
from public.notifications
group by notification_type
order by notification_type;
