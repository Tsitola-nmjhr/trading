-- Statut des trades : en attente, en cours, effectué, annulé.
-- À exécuter dans Supabase > SQL Editor.
-- L'application fonctionne aussi sans ce script : elle conserve alors le statut
-- dans le champ setup_name. Ce script ajoute une colonne dédiée.

alter table public.trades
  add column if not exists trade_status text not null default 'completed';

alter table public.trades
  drop constraint if exists trades_trade_status_check;

alter table public.trades
  add constraint trades_trade_status_check
  check (trade_status in ('pending', 'in_progress', 'completed', 'cancelled'));

update public.trades
set
  trade_status = substring(setup_name from '\[\[trade-status:(pending|in_progress|cancelled|completed)\]\]'),
  setup_name = nullif(trim(regexp_replace(setup_name, '\s*\[\[trade-status:(pending|in_progress|cancelled|completed)\]\]', '', 'i')), '')
where setup_name ~* '\[\[trade-status:(pending|in_progress|cancelled|completed)\]\]';

create index if not exists idx_trades_team_status
  on public.trades(team_id, trade_status);

-- Le classement ne compte que les trades effectués.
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
 and t.trade_status = 'completed'
group by tm.team_id, tm.user_id, p.display_name, p.handle, p.accent_color;

grant select on public.team_r_leaderboard to authenticated;

notify pgrst, 'reload schema';
