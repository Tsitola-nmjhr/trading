-- TradeJ ournal Pro : gestion des comptes et des équipes par l'administrateur
-- À exécuter dans Supabase > SQL Editor.
--
-- Les utilisateurs de l'application ne peuvent ni créer de compte,
-- ni créer d'équipe, ni rejoindre une équipe par eux-mêmes.

-- ==========================================
-- 1. RETIRER AUX UTILISATEURS LA GESTION DES ÉQUIPES
-- ==========================================
drop function if exists public.create_team(text);
drop function if exists public.join_team(text);

revoke insert, update, delete on public.teams from authenticated;
revoke insert, update, delete on public.team_members from authenticated;
grant select on public.teams to authenticated;
grant select on public.team_members to authenticated;

drop policy if exists "teams_insert" on public.teams;
drop policy if exists "teams_update" on public.teams;
drop policy if exists "teams_delete" on public.teams;

drop policy if exists "team_members_insert" on public.team_members;
drop policy if exists "team_members_update" on public.team_members;
drop policy if exists "team_members_delete" on public.team_members;

-- ==========================================
-- 2. PROFILS DES COMPTES CRÉÉS PAR L'ADMINISTRATEUR
-- Utile si un compte a été créé avant l'installation du déclencheur
-- qui crée automatiquement le profil.
-- ==========================================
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

-- ==========================================
-- 3. CONSULTER LES COMPTES, LES ÉQUIPES ET LES MEMBRES
-- ==========================================
select
  u.id,
  u.email,
  u.email_confirmed_at,
  p.display_name,
  p.handle
from auth.users u
left join public.profiles p on p.id = u.id
order by u.created_at;

select id, name, invite_code, created_by, created_at
from public.teams
order by created_at;

select
  t.name as equipe,
  p.display_name,
  u.email,
  tm.member_role,
  tm.joined_at
from public.team_members tm
join public.teams t on t.id = tm.team_id
join public.profiles p on p.id = tm.user_id
join auth.users u on u.id = tm.user_id
order by t.name, tm.joined_at;

-- ==========================================
-- 4. CRÉER UNE ÉQUIPE
-- Remplacez le nom et l'adresse e-mail du responsable.
-- ==========================================
-- insert into public.teams (name, invite_code, created_by)
-- select
--   'Équipe',
--   upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
--   u.id
-- from auth.users u
-- where u.email = 'responsable@exemple.com';

-- ==========================================
-- 5. AJOUTER UN UTILISATEUR À UNE ÉQUIPE
-- Rôles possibles : owner, admin, member. Une équipe accepte 5 membres au maximum.
-- ==========================================
-- insert into public.team_members (team_id, user_id, member_role)
-- select t.id, u.id, 'member'
-- from public.teams t
-- cross join auth.users u
-- where t.name = 'Équipe'
--   and u.email = 'trader@exemple.com'
-- on conflict (team_id, user_id) do update
-- set member_role = excluded.member_role;

-- ==========================================
-- 6. RETIRER UN UTILISATEUR D'UNE ÉQUIPE
-- ==========================================
-- delete from public.team_members tm
-- using public.teams t, auth.users u
-- where tm.team_id = t.id
--   and tm.user_id = u.id
--   and t.name = 'Équipe'
--   and u.email = 'trader@exemple.com';

-- ==========================================
-- 7. MODIFIER LE NOM AFFICHÉ D'UN UTILISATEUR
-- ==========================================
-- update public.profiles p
-- set display_name = 'Fina'
-- from auth.users u
-- where p.id = u.id
--   and u.email = 'trader@exemple.com';
