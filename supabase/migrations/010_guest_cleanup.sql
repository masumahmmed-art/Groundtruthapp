-- Nightly clean-up of abandoned guest ("Try it") workspaces.
--
-- A guest is an anonymous Supabase user. Once a guest has been idle for
-- p_idle_days (no sign-in, no session refresh, no project edits), their
-- workspace and account are deleted. Workspaces deleted here cascade to their
-- projects, rates, risks and everything else hanging off organizations.
--
-- Safe by construction:
--   * only anonymous users are considered — a guest who chose "Save my
--     workspace" is no longer anonymous and is never touched;
--   * an organization is only deleted if EVERY member is an idle guest.

create or replace function public.cleanup_guest_workspaces(p_idle_days integer default 30)
returns table (orgs_deleted integer, guests_deleted integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_orgs integer := 0;
  v_users integer := 0;
begin
  create temporary table _idle_guests on commit drop as
  select u.id
  from auth.users u
  where u.is_anonymous
    and greatest(
          coalesce(u.last_sign_in_at, u.created_at),
          coalesce((select max(coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at)) from auth.sessions s where s.user_id = u.id), u.created_at),
          coalesce((select max(p.updated_at) from org_members m join projects p on p.org_id = m.org_id where m.user_id = u.id), u.created_at)
        ) < now() - make_interval(days => p_idle_days);

  delete from organizations o
  where exists (select 1 from org_members m where m.org_id = o.id and m.user_id in (select id from _idle_guests))
    and not exists (select 1 from org_members m where m.org_id = o.id and m.user_id not in (select id from _idle_guests));
  get diagnostics v_orgs = row_count;

  delete from auth.users u where u.id in (select id from _idle_guests);
  get diagnostics v_users = row_count;

  return query select v_orgs, v_users;
end;
$function$;

revoke execute on function public.cleanup_guest_workspaces(integer) from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule('cleanup-guest-workspaces')
where exists (select 1 from cron.job where jobname = 'cleanup-guest-workspaces');

-- 17:20 UTC = 3:20am Brisbane, a quiet hour.
select cron.schedule('cleanup-guest-workspaces', '20 17 * * *', $$select public.cleanup_guest_workspaces(30)$$);
