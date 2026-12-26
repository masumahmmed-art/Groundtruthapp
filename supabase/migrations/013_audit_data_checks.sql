-- 013: data checks from the December 2026 software audit (DB-01, DB-02,
-- DB-03, INV-01).
--
-- NOT YET APPLIED to production. Before running: take a backup (Supabase
-- dashboard → Database → Backups), then run this whole file in the SQL
-- Editor. Every constraint was checked against production data on
-- 26 Dec 2026 and nothing existing breaks it.
--
-- Deliberately NOT constrained, because negative figures are legitimate in
-- civil estimating and invoicing:
--   * line_items.qty / flat_rate (deductions and credits: two live items
--     already use a negative flat rate)
--   * supplier invoice amounts and actual_costs.amount (credit notes)
--   * categories planned_start <= planned_end — the Programme tab's
--     predecessor cascade can briefly push a start past an end; a database
--     check would make that save fail silently. The tab flags it instead.

begin;

-- DB-01: percentages and ranges that can't be meaningful outside their bounds.
alter table public.line_items
  add constraint line_items_percent_complete_range
  check (percent_complete is null or (percent_complete >= 0 and percent_complete <= 100));

alter table public.risk_items
  add constraint risk_items_impact_range_order
  check (impact_min is null or impact_max is null or impact_min <= impact_max);

-- DB-01 / DB-02: a measured quantity can't be negative, and pages start at 1.
alter table public.takeoff_measurements
  add constraint takeoff_measurements_value_nonneg check (value >= 0),
  add constraint takeoff_measurements_page_positive check (page_number >= 1);

-- DB-03: client settings must be a JSON object (or empty), never a bare
-- string, number or array that the app would misread.
alter table public.projects
  add constraint projects_client_settings_is_object
  check (client_settings is null or jsonb_typeof(client_settings) = 'object');

-- INV-01: before an invoice can be submitted or approved, its lines must add
-- up to the header (ex-GST subtotal and GST), and subtotal + GST must equal
-- the total. Tolerance: 1 cent per line, minimum 5 cents, for rounding on
-- the supplier's side. Everything else is unchanged from migration 008.
create or replace function public._invoice_validate(p_inv supplier_invoices)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_lines integer;
  v_ex numeric;
  v_gst numeric;
  v_tol numeric;
begin
  if p_inv.supplier_id is null then
    raise exception 'link the invoice to a supplier first';
  end if;
  if not exists (select 1 from supplier_invoice_lines where invoice_id = p_inv.id) then
    raise exception 'the invoice has no lines';
  end if;
  if exists (
    select 1 from supplier_invoice_lines l
    left join projects p on p.id = l.project_id
    where l.invoice_id = p_inv.id and (l.project_id is null or p.org_id is distinct from p_inv.org_id)
  ) then
    raise exception 'every line needs a project from this workspace';
  end if;

  select count(*), coalesce(sum(amount_ex_gst), 0), coalesce(sum(gst), 0)
    into v_lines, v_ex, v_gst
    from supplier_invoice_lines where invoice_id = p_inv.id;
  v_tol := greatest(0.05, 0.01 * v_lines);

  if abs(v_ex - coalesce(p_inv.subtotal_ex_gst, 0)) > v_tol then
    raise exception 'the lines add up to % ex GST but the invoice subtotal is % — fix the lines or the subtotal',
      round(v_ex, 2), round(coalesce(p_inv.subtotal_ex_gst, 0), 2);
  end if;
  if abs(v_gst - coalesce(p_inv.gst, 0)) > v_tol then
    raise exception 'the lines'' GST adds up to % but the invoice GST is %',
      round(v_gst, 2), round(coalesce(p_inv.gst, 0), 2);
  end if;
  if abs(coalesce(p_inv.subtotal_ex_gst, 0) + coalesce(p_inv.gst, 0) - coalesce(p_inv.total, 0)) > 0.05 then
    raise exception 'subtotal % plus GST % doesn''t equal the total %',
      round(coalesce(p_inv.subtotal_ex_gst, 0), 2), round(coalesce(p_inv.gst, 0), 2), round(coalesce(p_inv.total, 0), 2);
  end if;
end;
$$;

revoke execute on function public._invoice_validate(supplier_invoices) from public, anon, authenticated;

commit;
