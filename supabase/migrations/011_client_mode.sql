-- Client (owner) estimating mode.
--
-- Each project is either a contractor's bid ("contractor", the default and
-- everything that existed before) or a client/owner estimate ("client"): a
-- base estimate plus P50/P90 contingency, escalated to outturn cost, with an
-- estimate stage and a tender comparison. The workspace sets the default
-- mode for new projects.

alter table public.projects
  add column if not exists estimate_mode text not null default 'contractor',
  add column if not exists estimate_stage text,
  add column if not exists client_settings jsonb not null default '{}'::jsonb;

alter table public.projects drop constraint if exists projects_estimate_mode_check;
alter table public.projects add constraint projects_estimate_mode_check
  check (estimate_mode in ('contractor', 'client'));

alter table public.projects drop constraint if exists projects_estimate_stage_check;
alter table public.projects add constraint projects_estimate_stage_check
  check (estimate_stage is null or estimate_stage in ('strategic', 'concept', 'detailed', 'pre_tender'));

alter table public.organizations
  add column if not exists default_estimate_mode text not null default 'contractor';

alter table public.organizations drop constraint if exists organizations_default_estimate_mode_check;
alter table public.organizations add constraint organizations_default_estimate_mode_check
  check (default_estimate_mode in ('contractor', 'client'));
