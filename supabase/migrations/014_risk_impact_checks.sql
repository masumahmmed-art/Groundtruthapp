-- 014: risk register figures must be storable numbers (audit round 2, §2).
--
-- NOT YET APPLIED to production. Before running: take a backup (Supabase
-- dashboard → Database → Backups), then run this file in the SQL Editor.
-- Checked against production on 27 Dec 2026: no existing risk breaks it.
--
-- What this enforces (the same field-level rules the Risk tab applies before
-- saving): a cost impact, Min and Max must each be a real number of 0 or
-- more. Probability 0–100 is already enforced by risk_items_probability_check.
--
-- What it deliberately does NOT enforce: Min ≤ likely ≤ Max, or "both Min
-- and Max or neither". Those span several fields that are edited one at a
-- time, so a row passes through them mid-edit; the Risk tab saves those
-- in-between states, flags them, and the calculations leave such a risk out
-- of the totals until it is fixed. (Two existing risks in one project
-- currently have a likely impact outside Min–Max.)
--
-- Negative impacts are rejected because the app models cost-increasing
-- risks only; there is no opportunity (cost-saving) type.

begin;

alter table public.risk_items
  add constraint risk_items_impact_nonneg
    check (impact >= 0 and impact < 'Infinity'::numeric),
  add constraint risk_items_impact_min_nonneg
    check (impact_min is null or (impact_min >= 0 and impact_min < 'Infinity'::numeric)),
  add constraint risk_items_impact_max_nonneg
    check (impact_max is null or (impact_max >= 0 and impact_max < 'Infinity'::numeric));

commit;
