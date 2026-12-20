-- Client-mode sample project: a council road upgrade, estimated the owner's
-- way (base estimate + P50/P90 contingency, outturn cost across the cash
-- flow, pre-tender stage, three tenders to compare). Used by "Load client
-- example" and by the guest try page with ?mode=client. Uses the workspace's
-- standard (Australian) starter rates by name, like seed_example_project.

create or replace function public.seed_example_project_client(p_org_id uuid, p_created_by uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  proj_id uuid;
  cat_earth uuid;
  cat_pave uuid;
  cat_drain uuid;
  r record;
  rate_map jsonb := '{}'::jsonb;
  fy integer;
  fy_label text[];
  ref text;
begin
  if not is_org_member(p_org_id) then
    raise exception 'not a member of this organization';
  end if;

  for r in select id, name from rate_items where org_id = p_org_id loop
    rate_map := rate_map || jsonb_build_object(r.name, r.id::text);
  end loop;

  -- Australian financial years from today: e.g. 2026-27, 2027-28, 2028-29.
  fy := extract(year from current_date)::int - case when extract(month from current_date) >= 7 then 0 else 1 end;
  fy_label := array[
    format('%s–%s', fy, lpad(((fy + 1) % 100)::text, 2, '0')),
    format('%s–%s', fy + 1, lpad(((fy + 2) % 100)::text, 2, '0')),
    format('%s–%s', fy + 2, lpad(((fy + 3) % 100)::text, 2, '0'))
  ];

  insert into projects (org_id, name, client, location, prepared_by, notes, created_by, estimate_mode, estimate_stage, markups, client_settings)
  values (
    p_org_id,
    'Bellbird Road Upgrade — Stage 1',
    'Sample Regional Council',
    'Dubbo, NSW',
    '',
    'Sample client-side estimate: widening and rehabilitation of 2.4 km of rural road, with drainage upgrades. Pre-tender estimate with P50/P90 contingency and outturn cost; three tenders received for comparison. All names and figures are illustrative.',
    p_created_by,
    'client',
    'pre_tender',
    jsonb_build_object(
      'gst', 10, 'margin', 8, 'overhead', 6, 'contingency', 5, 'preliminaries', 8,
      'principalCost', 25, 'principalCostMode', 'buildup', 'clientCostDurationWeeks', 78,
      'principalCostItems', jsonb_build_array(
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'project_management', 'description', 'Council project manager & project controls', 'type', 'time_related', 'rate', 2000),
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'design_investigation', 'description', 'Detailed design (consultant)', 'type', 'fixed', 'rate', 180000),
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'design_investigation', 'description', 'Geotechnical investigation', 'type', 'fixed', 'rate', 45000),
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'environmental_approvals', 'description', 'Environmental assessment & approvals', 'type', 'fixed', 'rate', 60000),
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'property_acquisition', 'description', 'Land for road widening (2 parcels)', 'type', 'fixed', 'rate', 120000),
        jsonb_build_object('id', gen_random_uuid()::text, 'category', 'contract_administration', 'description', 'Superintendent & surveillance during construction', 'type', 'fixed', 'rate', 120000)
      )
    ),
    jsonb_build_object(
      'escalationRatePct', 4,
      'cashflow', jsonb_build_array(
        jsonb_build_object('label', fy_label[1], 'share', 15),
        jsonb_build_object('label', fy_label[2], 'share', 55),
        jsonb_build_object('label', fy_label[3], 'share', 30)
      ),
      'tenders', jsonb_build_array(
        jsonb_build_object('id', gen_random_uuid()::text, 'name', 'Tenderer A', 'price', 2064000, 'notes', ''),
        jsonb_build_object('id', gen_random_uuid()::text, 'name', 'Tenderer B', 'price', 2213000, 'notes', ''),
        jsonb_build_object('id', gen_random_uuid()::text, 'name', 'Tenderer C', 'price', 2468000, 'notes', 'Higher traffic management and pavement rates')
      )
    )
  ) returning id into proj_id;

  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Earthworks & Site Works', 'var(--cat-earth)', 1) returning id into cat_earth;
  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Roads & Pavements', 'var(--cat-pave)', 2) returning id into cat_pave;
  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Drainage & Pipelines', 'var(--cat-drain)', 3) returning id into cat_drain;

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_earth, 'Clearing & grubbing', 'm2', 24000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.003)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.002), jsonb_build_object('ref', rate_map->>'Tipper Truck 6WD', 'perUnit', 0.002)),
      '[]', 1),
    (cat_earth, 'Excavation in cut, to spoil', 'm3', 9000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Plant Operator', 'perUnit', 0.02)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 30t', 'perUnit', 0.02), jsonb_build_object('ref', rate_map->>'Tipper Truck 6WD', 'perUnit', 0.05)),
      '[]', 2),
    (cat_earth, 'Fill: place & compact', 'm3', 6000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Plant Operator', 'perUnit', 0.012)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Dozer D6', 'perUnit', 0.01), jsonb_build_object('ref', rate_map->>'Padfoot Roller', 'perUnit', 0.008), jsonb_build_object('ref', rate_map->>'Water Cart 10kL', 'perUnit', 0.004)),
      '[]', 3),
    (cat_earth, 'Topsoil respread to verges', 'm2', 9600,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.01)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.004)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Topsoil', 'perUnit', 0.1)), 4);

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_pave, 'Subgrade preparation & proof roll', 'm2', 19200,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Plant Operator', 'perUnit', 0.004)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Grader 140M', 'perUnit', 0.004), jsonb_build_object('ref', rate_map->>'Smooth Drum Roller', 'perUnit', 0.004)),
      '[]', 1),
    (cat_pave, 'Crushed rock base course, 250mm compacted', 'm2', 19200,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 0.006)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Grader 140M', 'perUnit', 0.004), jsonb_build_object('ref', rate_map->>'Padfoot Roller', 'perUnit', 0.004), jsonb_build_object('ref', rate_map->>'Water Cart 10kL', 'perUnit', 0.002)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Crushed Rock Base (Type 2.2)', 'perUnit', 0.55)), 2),
    (cat_pave, 'Asphalt wearing course, 50mm', 'm2', 19200,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 0.004)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Asphalt Paver', 'perUnit', 0.004), jsonb_build_object('ref', rate_map->>'Smooth Drum Roller', 'perUnit', 0.004)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Asphalt AC14', 'perUnit', 0.12)), 3),
    (cat_pave, 'Traffic management under live traffic', 'week', 26,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Traffic Controller', 'perUnit', 100), jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 10)),
      '[]', '[]', 4);

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_drain, 'Trench excavation, bedding & backfill', 'm', 900,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Plant Operator', 'perUnit', 0.05), jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.05)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.05)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Sand / Aggregate Bedding', 'perUnit', 0.3)), 1),
    (cat_drain, 'Supply & lay RC pipe, 375mm', 'm', 600,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 0.04), jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.04)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.02)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'RC Pipe 375mm', 'perUnit', 1)), 2),
    (cat_drain, 'Supply & lay RC pipe, 600mm', 'm', 300,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 0.06), jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.06)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.03)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'RC Pipe 600mm', 'perUnit', 1)), 3),
    (cat_drain, 'Extend precast box culvert, 1200x600', 'm', 24,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 0.3), jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 0.3)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Mobile Crane 25t', 'perUnit', 0.25), jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 0.2)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Precast Box Culvert 1200x600', 'perUnit', 1)), 4),
    (cat_drain, 'Reinforced concrete headwalls', 'each', 8,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Leading Hand', 'perUnit', 6), jsonb_build_object('ref', rate_map->>'Trades Assistant', 'perUnit', 6)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20t', 'perUnit', 2), jsonb_build_object('ref', rate_map->>'Concrete Pump (Line)', 'perUnit', 1)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Concrete 32MPa', 'perUnit', 3), jsonb_build_object('ref', rate_map->>'Reinforcement (supply, cut & bend)', 'perUnit', 0.25), jsonb_build_object('ref', rate_map->>'Formwork (supply & erect, general)', 'perUnit', 12)), 5);

  insert into risk_items (project_id, category, description, probability, impact, impact_min, impact_max, notes, sort_order) values
    (proj_id, 'latent_conditions', 'Unsuitable subgrade in cut areas needing extra excavation and replacement', 35, 180000, 90000, 320000, 'Geotech found soft clays at two test pits; extent unknown.', 1),
    (proj_id, 'utilities', 'Water main and telco relocations beyond what the design allows for', 40, 150000, 80000, 260000, '', 2),
    (proj_id, 'weather', 'Wet weather delays to earthworks and sealing', 45, 120000, null, null, 'Check the seasonal rainfall on the Risk & Location tab.', 3),
    (proj_id, 'programme', 'Approvals take longer than planned, pushing construction into a wetter season', 25, 90000, null, null, '', 4),
    (proj_id, 'other', 'Scope growth from community consultation (extra bus bay, driveway works)', 30, 140000, 60000, 240000, '', 5),
    (proj_id, 'market', 'Bitumen and fuel prices rise before award', 35, 110000, null, null, '', 6);

  return proj_id;
end;
$function$;

revoke execute on function public.seed_example_project_client(uuid, uuid) from public, anon;
grant execute on function public.seed_example_project_client(uuid, uuid) to authenticated;
