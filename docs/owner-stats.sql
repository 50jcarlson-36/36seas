-- Provision a dedicated login separately. Grant it only this role.
begin;
create role dashboard_counts_reader nologin;
create schema owner_metrics;
revoke all on schema owner_metrics from public;
create view owner_metrics.firstmate_users as
select count(*) as total,
       count(*) filter (where (created_at at time zone 'America/Phoenix')::date = (now() at time zone 'America/Phoenix')::date) as today,
       (now() at time zone 'America/Phoenix')::date as local_day
from auth.users where deleted_at is null and not is_anonymous;
revoke all on owner_metrics.firstmate_users from public, anon, authenticated;
grant usage on schema owner_metrics to dashboard_counts_reader;
grant select on owner_metrics.firstmate_users to dashboard_counts_reader;
commit;
