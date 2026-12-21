  -- TradingMGPro : schéma Supabase
  -- À exécuter dans Supabase > SQL Editor.
  -- Le script peut être relancé : les tables existantes sont conservées.

  -- Extensions utiles
  create extension if not exists "pgcrypto";

  -- ==========================================
  -- 1. PROFILS UTILISATEURS (lié à auth.users)
  -- ==========================================
  create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null,
    handle text unique not null,
    avatar_url text,
    accent_color text not null default '#38bdf8',
    role_label text not null default 'Trader',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  -- ==========================================
  -- 2. ÉQUIPES (3 à 5 traders) & MEMBRES
  -- ==========================================
  create table if not exists public.teams (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    invite_code text unique not null,
    created_by uuid not null references public.profiles(id) on delete restrict,
    created_at timestamptz not null default now()
  );

  create table if not exists public.team_members (
    team_id uuid not null references public.teams(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    member_role text not null default 'member' check (member_role in ('owner', 'admin', 'member')),
    joined_at timestamptz not null default now(),
    primary key (team_id, user_id)
  );

  -- ==========================================
  -- 3. TRADES (100% R-MULTIPLE, SANS MONTANTS $)
  -- ==========================================
  create table if not exists public.trades (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null references public.teams(id) on delete cascade,
    author_id uuid not null references public.profiles(id) on delete cascade,

    instrument text not null,                     -- ex: EURUSD, NQ1!, XAUUSD
    market_type text not null check (market_type in ('forex', 'cfd', 'futures', 'crypto', 'indices')),
    direction text not null check (direction in ('long', 'short')),
    session_tag text not null default 'london' check (session_tag in ('asian', 'london', 'ny', 'overlap', 'other')),
    setup_name text,                              -- ex: Liquidity Sweep, Breakout, OB

    planned_rr numeric(6,2) not null check (planned_rr > 0),
    r_result numeric(6,2) not null,               -- ex: -1.00, 0.00, 2.00, 3.50
    outcome text generated always as (
      case
        when r_result > 0 then 'win'
        when r_result < 0 then 'loss'
        else 'be'
      end
    ) stored,

    plan_status text not null default 'a_plus' check (plan_status in ('a_plus', 'b_setup', 'off_plan')),
    emotion_tag text not null default 'calm' check (emotion_tag in ('calm', 'fomo', 'revenge', 'tired', 'confident')),

    notes text,
    chart_image_url text,                         -- chemin Supabase Storage (bucket: trade-charts)
    traded_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create index if not exists idx_trades_team_traded_at on public.trades(team_id, traded_at desc);
  create index if not exists idx_trades_author on public.trades(author_id);

  -- ==========================================
  -- 4. COMMENTAIRES (REVUE PAR LES PAIRS)
  -- ==========================================
  create table if not exists public.trade_comments (
    id uuid primary key default gen_random_uuid(),
    trade_id uuid not null references public.trades(id) on delete cascade,
    author_id uuid not null references public.profiles(id) on delete cascade,
    body text not null check (char_length(trim(body)) > 0),
    created_at timestamptz not null default now()
  );

  create index if not exists idx_trade_comments_trade on public.trade_comments(trade_id, created_at asc);

  -- ==========================================
  -- 5. RÉACTIONS RAPIDES SUR LES TRADES
  -- ==========================================
  create table if not exists public.trade_reactions (
    trade_id uuid not null references public.trades(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    reaction_type text not null check (reaction_type in ('validated', 'top_execution', 'fomo', 'revenge')),
    created_at timestamptz not null default now(),
    primary key (trade_id, user_id, reaction_type)
  );

  -- ==========================================
  -- 6. WATCHLIST / IDÉES AVANT TRADE
  -- ==========================================
  create table if not exists public.watchlist_ideas (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null references public.teams(id) on delete cascade,
    author_id uuid not null references public.profiles(id) on delete cascade,
    instrument text not null,
    bias text not null check (bias in ('bullish', 'bearish', 'range')),
    target_rr numeric(6,2),
    thesis text not null,
    chart_image_url text,
    status text not null default 'open' check (status in ('open', 'triggered', 'invalidated', 'expired')),
    created_at timestamptz not null default now()
  );

  -- ==========================================
  -- 7. PARAMÈTRES PRIVÉS (CALCULATEUR DE LOTS)
  -- ==========================================
  create table if not exists public.private_risk_settings (
    user_id uuid primary key references public.profiles(id) on delete cascade,
    account_balance numeric(14,2) not null default 10000,
    account_currency text not null default 'USD',
    risk_percent numeric(5,2) not null default 1.00 check (risk_percent > 0 and risk_percent <= 20),
    default_market text not null default 'cfd' check (default_market in ('cfd', 'futures')),
    updated_at timestamptz not null default now()
  );

  -- ==========================================
  -- 8. RESSOURCES DU SUPPORT (PDF ET LIENS)
  -- ==========================================
  create table if not exists public.team_resources (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null references public.teams(id) on delete cascade,
    author_id uuid not null references public.profiles(id) on delete cascade,
    title text not null check (char_length(trim(title)) > 0),
    category text not null default 'course'
      check (category in ('course', 'tutorial', 'playbook', 'psychology', 'risk', 'other')),
    resource_type text not null check (resource_type in ('pdf', 'video_link')),
    file_path text,
    file_name text,
    file_size_bytes bigint,
    mime_type text,
    external_url text,
    created_at timestamptz not null default now(),
    check (
      (resource_type = 'pdf' and file_path is not null)
      or (resource_type = 'video_link' and external_url is not null)
    )
  );

  create index if not exists idx_team_resources_team on public.team_resources(team_id, created_at desc);

  -- ==========================================
  -- 9. DATES DE MODIFICATION
  -- ==========================================
  create or replace function public.set_updated_at()
  returns trigger
  language plpgsql
  set search_path = public
  as $$
  begin
    new.updated_at = now();
    return new;
  end;
  $$;

  drop trigger if exists profiles_set_updated_at on public.profiles;
  create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

  drop trigger if exists trades_set_updated_at on public.trades;
  create trigger trades_set_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

  drop trigger if exists private_risk_settings_set_updated_at on public.private_risk_settings;
  create trigger private_risk_settings_set_updated_at
  before update on public.private_risk_settings
  for each row execute function public.set_updated_at();

  -- ==========================================
  -- 10. CRÉATION AUTOMATIQUE DU PROFIL À L'INSCRIPTION
  -- ==========================================
  create or replace function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
  as $$
  declare
    base_name text;
    base_handle text;
  begin
    base_name := coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Trader'
    );

    base_handle := lower(regexp_replace(base_name, '[^a-zA-Z0-9_]+', '_', 'g'));
    if base_handle = '' or base_handle = '_' then
      base_handle := 'trader';
    end if;

    if exists (select 1 from public.profiles where handle = base_handle and id <> new.id) then
      base_handle := base_handle || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
    end if;

    insert into public.profiles (id, display_name, handle)
    values (new.id, base_name, base_handle)
    on conflict (id) do nothing;

    insert into public.private_risk_settings (user_id)
    values (new.id)
    on conflict (user_id) do nothing;

    return new;
  end;
  $$;

  drop trigger if exists on_auth_user_created on auth.users;
  create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

  -- Profils des comptes déjà créés avant ce trigger
  insert into public.profiles (id, display_name, handle)
  select
    u.id,
    coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Trader'
    ),
    lower(
      regexp_replace(
        coalesce(
          nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
          nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
          'trader'
        ),
        '[^a-zA-Z0-9_]+', '_', 'g'
      )
    ) || '_' || substr(replace(u.id::text, '-', ''), 1, 6)
  from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id)
  on conflict do nothing;

  insert into public.private_risk_settings (user_id)
  select p.id
  from public.profiles p
  where not exists (
    select 1 from public.private_risk_settings s where s.user_id = p.id
  )
  on conflict do nothing;

  -- ==========================================
  -- 11. FONCTIONS D'APPARTENANCE
  -- security definer : évite la récursion des règles RLS sur team_members
  -- ==========================================
  create or replace function public.is_team_member(p_team_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select exists (
      select 1
      from public.team_members
      where team_id = p_team_id
        and user_id = auth.uid()
    );
  $$;

  create or replace function public.shares_team_with(p_user_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select p_user_id = auth.uid()
      or exists (
        select 1
        from public.team_members mine
        join public.team_members theirs on theirs.team_id = mine.team_id
        where mine.user_id = auth.uid()
          and theirs.user_id = p_user_id
      );
  $$;

  create or replace function public.trade_team_id(p_trade_id uuid)
  returns uuid
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select team_id from public.trades where id = p_trade_id;
  $$;

  create or replace function public.is_team_admin(p_team_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
  as $$
    select exists (
      select 1
      from public.team_members
      where team_id = p_team_id
        and user_id = auth.uid()
        and member_role in ('owner', 'admin')
    );
  $$;

  -- Limite chaque équipe à 5 membres
  create or replace function public.enforce_team_size()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
  as $$
  begin
    if (
      select count(*)
      from public.team_members
      where team_id = new.team_id
    ) >= 5 then
      raise exception 'Une équipe ne peut pas dépasser 5 traders.';
    end if;
    return new;
  end;
  $$;

  drop trigger if exists team_members_limit on public.team_members;
  create trigger team_members_limit
  before insert on public.team_members
  for each row execute function public.enforce_team_size();

-- La création des équipes et l'affectation des membres sont réservées
-- à l'administrateur, depuis le tableau de bord Supabase.
drop function if exists public.create_team(text);
drop function if exists public.join_team(text);

  -- ==========================================
  -- 12. CLASSEMENT EN R
  -- security_invoker : la vue respecte les règles RLS de l'utilisateur
  -- ==========================================
  drop view if exists public.team_r_leaderboard;

  create view public.team_r_leaderboard
  with (security_invoker = true)
  as
  select
    tm.team_id,
    tm.user_id,
    p.display_name,
    p.handle,
    p.accent_color,
    count(t.id)::integer as total_trades,
    round(coalesce(sum(t.r_result), 0), 2) as cumulative_r,
    round(coalesce(avg(t.r_result), 0), 2) as expectancy_r,
    round(
      coalesce(
        100.0 * count(t.id) filter (where t.outcome = 'win')
          / nullif(count(t.id) filter (where t.outcome in ('win', 'loss')), 0),
        0
      ),
      1
    ) as winrate_pct,
    round(
      coalesce(
        100.0 * count(t.id) filter (where t.plan_status = 'a_plus')
          / nullif(count(t.id), 0),
        0
      ),
      1
    ) as a_plus_pct
  from public.team_members tm
  join public.profiles p on p.id = tm.user_id
  left join public.trades t
    on t.team_id = tm.team_id
  and t.author_id = tm.user_id
  group by tm.team_id, tm.user_id, p.display_name, p.handle, p.accent_color;

  -- ==========================================
  -- 13. DROITS D'ACCÈS
  -- Les utilisateurs connectés utilisent le rôle authenticated.
  -- ==========================================
  grant usage on schema public to authenticated;

  grant select, insert, update on public.profiles to authenticated;
revoke insert, update, delete on public.teams from authenticated;
revoke insert, update, delete on public.team_members from authenticated;
grant select on public.teams to authenticated;
grant select on public.team_members to authenticated;
  grant select, insert, update, delete on public.trades to authenticated;
  grant select, insert, update, delete on public.trade_comments to authenticated;
  grant select, insert, delete on public.trade_reactions to authenticated;
  grant select, insert, update, delete on public.watchlist_ideas to authenticated;
  grant select, insert, update, delete on public.private_risk_settings to authenticated;
  grant select, insert, update, delete on public.team_resources to authenticated;
  grant select on public.team_r_leaderboard to authenticated;

  grant execute on function public.is_team_member(uuid) to authenticated;
  grant execute on function public.shares_team_with(uuid) to authenticated;
  grant execute on function public.trade_team_id(uuid) to authenticated;
  grant execute on function public.is_team_admin(uuid) to authenticated;
  -- ==========================================
  -- 14. SÉCURITÉ AU NIVEAU DES LIGNES (RLS)
  -- ==========================================
  alter table public.profiles enable row level security;
  alter table public.teams enable row level security;
  alter table public.team_members enable row level security;
  alter table public.trades enable row level security;
  alter table public.trade_comments enable row level security;
  alter table public.trade_reactions enable row level security;
  alter table public.watchlist_ideas enable row level security;
  alter table public.private_risk_settings enable row level security;
  alter table public.team_resources enable row level security;

  -- Profils
  drop policy if exists "profiles_select" on public.profiles;
  create policy "profiles_select" on public.profiles
  for select to authenticated
  using (public.shares_team_with(id));

  drop policy if exists "profiles_insert" on public.profiles;
  create policy "profiles_insert" on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

  drop policy if exists "profiles_update" on public.profiles;
  create policy "profiles_update" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

  -- Équipes
  drop policy if exists "teams_select" on public.teams;
  create policy "teams_select" on public.teams
  for select to authenticated
  using (public.is_team_member(id) or created_by = auth.uid());

-- Aucune règle d'écriture : seuls l'administrateur Supabase et la clé de service
-- peuvent créer, modifier ou supprimer une équipe.
drop policy if exists "teams_insert" on public.teams;
drop policy if exists "teams_update" on public.teams;
drop policy if exists "teams_delete" on public.teams;

  -- Membres
  drop policy if exists "team_members_select" on public.team_members;
  create policy "team_members_select" on public.team_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_team_member(team_id));

-- Aucune règle d'écriture : l'affectation des membres est réservée à l'administrateur.
drop policy if exists "team_members_insert" on public.team_members;
drop policy if exists "team_members_update" on public.team_members;
drop policy if exists "team_members_delete" on public.team_members;

  -- Trades
  drop policy if exists "trades_select" on public.trades;
  create policy "trades_select" on public.trades
  for select to authenticated
  using (public.is_team_member(team_id));

  drop policy if exists "trades_insert" on public.trades;
  create policy "trades_insert" on public.trades
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "trades_update" on public.trades;
  create policy "trades_update" on public.trades
  for update to authenticated
  using (author_id = auth.uid() and public.is_team_member(team_id))
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "trades_delete" on public.trades;
  create policy "trades_delete" on public.trades
  for delete to authenticated
  using (author_id = auth.uid() and public.is_team_member(team_id));

  -- Commentaires
  drop policy if exists "trade_comments_select" on public.trade_comments;
  create policy "trade_comments_select" on public.trade_comments
  for select to authenticated
  using (public.is_team_member(public.trade_team_id(trade_id)));

  drop policy if exists "trade_comments_insert" on public.trade_comments;
  create policy "trade_comments_insert" on public.trade_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_team_member(public.trade_team_id(trade_id))
  );

  drop policy if exists "trade_comments_update" on public.trade_comments;
  create policy "trade_comments_update" on public.trade_comments
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

  drop policy if exists "trade_comments_delete" on public.trade_comments;
  create policy "trade_comments_delete" on public.trade_comments
  for delete to authenticated
  using (author_id = auth.uid());

  -- Réactions
  drop policy if exists "trade_reactions_select" on public.trade_reactions;
  create policy "trade_reactions_select" on public.trade_reactions
  for select to authenticated
  using (public.is_team_member(public.trade_team_id(trade_id)));

  drop policy if exists "trade_reactions_insert" on public.trade_reactions;
  create policy "trade_reactions_insert" on public.trade_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_team_member(public.trade_team_id(trade_id))
  );

  drop policy if exists "trade_reactions_delete" on public.trade_reactions;
  create policy "trade_reactions_delete" on public.trade_reactions
  for delete to authenticated
  using (user_id = auth.uid());

  -- Watchlist
  drop policy if exists "watchlist_select" on public.watchlist_ideas;
  create policy "watchlist_select" on public.watchlist_ideas
  for select to authenticated
  using (public.is_team_member(team_id));

  drop policy if exists "watchlist_insert" on public.watchlist_ideas;
  create policy "watchlist_insert" on public.watchlist_ideas
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "watchlist_update" on public.watchlist_ideas;
  create policy "watchlist_update" on public.watchlist_ideas
  for update to authenticated
  using (author_id = auth.uid() and public.is_team_member(team_id))
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "watchlist_delete" on public.watchlist_ideas;
  create policy "watchlist_delete" on public.watchlist_ideas
  for delete to authenticated
  using (author_id = auth.uid() and public.is_team_member(team_id));

  -- Paramètres privés : visibles uniquement par leur propriétaire
  drop policy if exists "private_risk_select" on public.private_risk_settings;
  create policy "private_risk_select" on public.private_risk_settings
  for select to authenticated
  using (user_id = auth.uid());

  drop policy if exists "private_risk_insert" on public.private_risk_settings;
  create policy "private_risk_insert" on public.private_risk_settings
  for insert to authenticated
  with check (user_id = auth.uid());

  drop policy if exists "private_risk_update" on public.private_risk_settings;
  create policy "private_risk_update" on public.private_risk_settings
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

  drop policy if exists "private_risk_delete" on public.private_risk_settings;
  create policy "private_risk_delete" on public.private_risk_settings
  for delete to authenticated
  using (user_id = auth.uid());

  -- Ressources du support
  drop policy if exists "team_resources_select" on public.team_resources;
  create policy "team_resources_select" on public.team_resources
  for select to authenticated
  using (public.is_team_member(team_id));

  drop policy if exists "team_resources_insert" on public.team_resources;
  create policy "team_resources_insert" on public.team_resources
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "team_resources_update" on public.team_resources;
  create policy "team_resources_update" on public.team_resources
  for update to authenticated
  using (author_id = auth.uid() and public.is_team_member(team_id))
  with check (author_id = auth.uid() and public.is_team_member(team_id));

  drop policy if exists "team_resources_delete" on public.team_resources;
  create policy "team_resources_delete" on public.team_resources
  for delete to authenticated
  using (
    public.is_team_member(team_id)
    and (author_id = auth.uid() or public.is_team_admin(team_id))
  );

  -- ==========================================
  -- 15. STOCKAGE DES FICHIERS
  -- Chemins utilisés par l'application : <team_id>/<user_id>/<fichier>
  -- ==========================================
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('trade-charts', 'trade-charts', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
    ('team-resources', 'team-resources', false, 20971520, array['application/pdf'])
  on conflict (id) do update
  set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

  create or replace function public.storage_team_id(object_name text)
  returns uuid
  language plpgsql
  stable
  set search_path = public
  as $$
  begin
    return split_part(object_name, '/', 1)::uuid;
  exception when others then
    return null;
  end;
  $$;

  grant execute on function public.storage_team_id(text) to authenticated;

  drop policy if exists "team_files_select" on storage.objects;
  create policy "team_files_select" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('trade-charts', 'team-resources')
    and public.is_team_member(public.storage_team_id(name))
  );

  drop policy if exists "team_files_insert" on storage.objects;
  create policy "team_files_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('trade-charts', 'team-resources')
    and public.is_team_member(public.storage_team_id(name))
    and split_part(name, '/', 2) = auth.uid()::text
  );

  drop policy if exists "team_files_update" on storage.objects;
  create policy "team_files_update" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('trade-charts', 'team-resources')
    and public.is_team_member(public.storage_team_id(name))
    and split_part(name, '/', 2) = auth.uid()::text
  )
  with check (
    bucket_id in ('trade-charts', 'team-resources')
    and public.is_team_member(public.storage_team_id(name))
    and split_part(name, '/', 2) = auth.uid()::text
  );

  drop policy if exists "team_files_delete" on storage.objects;
  create policy "team_files_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('trade-charts', 'team-resources')
    and public.is_team_member(public.storage_team_id(name))
    and (
      split_part(name, '/', 2) = auth.uid()::text
      or public.is_team_admin(public.storage_team_id(name))
    )
  );

  -- ==========================================
-- 16. GESTION DES ÉQUIPES PAR L'ADMINISTRATEUR
-- Les équipes et les membres sont gérés manuellement dans Supabase.
-- Voir supabase/gestion-equipes.sql pour les commandes à utiliser.
-- ==========================================

  -- Couleurs distinctes pour les membres de l'équipe
  with ranked as (
    select
      user_id,
      row_number() over (partition by team_id order by joined_at, user_id) as position
    from public.team_members
  )
  update public.profiles p
  set accent_color = case ranked.position
    when 1 then '#34d399'
    when 2 then '#38bdf8'
    when 3 then '#fbbf24'
    when 4 then '#f472b6'
    else '#a78bfa'
  end
  from ranked
  where ranked.user_id = p.id
    and p.accent_color = '#38bdf8'
    and ranked.position <> 2;
