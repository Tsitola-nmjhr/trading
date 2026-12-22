-- TradingMG Pro : droits de la clé secrète sur les tables
-- À exécuter une fois dans Supabase > SQL Editor.
--
-- La clé secrète utilisée par la page Administration agit avec le rôle
-- service_role. Ce rôle n'a actuellement aucun droit sur les tables,
-- ce qui provoque l'erreur « permission denied for table teams ».
-- La clé secrète reste utilisée uniquement côté serveur.
-- Les droits des utilisateurs connectés (authenticated) ne changent pas.

grant usage on schema public to service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Les tables créées plus tard recevront aussi ces droits.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- Vérification : service_role doit pouvoir lire et modifier les tables.
select
  table_name,
  string_agg(privilege_type, ', ' order by privilege_type) as droits
from information_schema.role_table_grants
where grantee = 'service_role'
  and table_schema = 'public'
group by table_name
order by table_name;
