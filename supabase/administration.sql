-- TradingMG Pro : accès à la page d'administration de l'application
-- À exécuter une fois dans Supabase > SQL Editor.

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;

-- Chaque utilisateur peut seulement savoir s'il figure lui-même dans la liste.
drop policy if exists "app_admins_select_self" on public.app_admins;
create policy "app_admins_select_self" on public.app_admins
for select to authenticated
using (user_id = auth.uid());

-- Désignez votre compte comme administrateur.
-- Remplacez l'adresse par celle de votre compte, retirez les deux tirets
-- au début de chaque ligne, puis exécutez cette commande.
--
-- insert into public.app_admins (user_id)
-- select id from auth.users
-- where lower(email) = lower('votre-adresse@exemple.com')
-- on conflict (user_id) do nothing;

-- Vérification
select a.user_id, u.email, a.created_at
from public.app_admins a
join auth.users u on u.id = a.user_id;
