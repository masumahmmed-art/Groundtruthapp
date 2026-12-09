-- US sample project for the guest "Try it" flow (/try?region=us, or US visitors).
--
-- A brand-new guest workspace gets the Australian starter rates from
-- handle_new_user(). For US visitors this swaps them for US starter rates
-- (US dollars, imperial units), switches the workspace to USD + imperial,
-- and loads a US site-work sample project in Wilmington, NC.
--
-- Because it replaces the rate library, it refuses to run on a workspace
-- that already has any projects, so it can never touch real data.

create or replace function public.seed_example_project_us(p_org_id uuid, p_created_by uuid)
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
  cat_struct uuid;
  r record;
  rate_map jsonb := '{}'::jsonb;
begin
  if not is_org_member(p_org_id) then
    raise exception 'not a member of this organization';
  end if;
  if exists (select 1 from projects where org_id = p_org_id) then
    raise exception 'the US sample can only be loaded into an empty workspace';
  end if;

  update organizations set currency = 'USD', unit_system = 'imperial' where id = p_org_id;

  delete from rate_items where org_id = p_org_id;
  insert into rate_items (org_id, kind, name, unit, rate, sort_order) values
    (p_org_id, 'labour', 'Laborer', 'hour', 48, 1),
    (p_org_id, 'labour', 'Pipe Layer', 'hour', 55, 2),
    (p_org_id, 'labour', 'Equipment Operator', 'hour', 62, 3),
    (p_org_id, 'labour', 'Foreman', 'hour', 78, 4),
    (p_org_id, 'labour', 'Survey Crew (2-person)', 'hour', 165, 5),
    (p_org_id, 'labour', 'Flagger', 'hour', 42, 6),
    (p_org_id, 'plant', 'Excavator 20-ton', 'hour', 135, 1),
    (p_org_id, 'plant', 'Excavator 35-ton', 'hour', 185, 2),
    (p_org_id, 'plant', 'Dozer D6', 'hour', 170, 3),
    (p_org_id, 'plant', 'Motor Grader', 'hour', 160, 4),
    (p_org_id, 'plant', 'Smooth Drum Roller', 'hour', 95, 5),
    (p_org_id, 'plant', 'Padfoot Roller', 'hour', 100, 6),
    (p_org_id, 'plant', 'Water Truck 3,000 gal', 'hour', 85, 7),
    (p_org_id, 'plant', 'Tandem Dump Truck', 'hour', 105, 8),
    (p_org_id, 'plant', 'Asphalt Paver', 'hour', 230, 9),
    (p_org_id, 'plant', 'Concrete Pump', 'hour', 175, 10),
    (p_org_id, 'plant', 'Crane 30-ton', 'hour', 210, 11),
    (p_org_id, 'material', 'Concrete 4,000 psi', 'cu yd', 185, 1),
    (p_org_id, 'material', 'Rebar Grade 60 (fabricated)', 'ton', 1450, 2),
    (p_org_id, 'material', 'Formwork (furnish & set)', 'sq ft', 14, 3),
    (p_org_id, 'material', 'Aggregate Base Course (ABC)', 'ton', 38, 4),
    (p_org_id, 'material', 'Hot Mix Asphalt, Surface', 'ton', 105, 5),
    (p_org_id, 'material', '#57 Stone Bedding', 'ton', 42, 6),
    (p_org_id, 'material', 'RCP 15 in', 'lf', 48, 7),
    (p_org_id, 'material', 'RCP 24 in', 'lf', 82, 8),
    (p_org_id, 'material', 'Precast Box Culvert 4x2 ft', 'lf', 620, 9),
    (p_org_id, 'material', 'Riprap, Class II', 'ton', 55, 10),
    (p_org_id, 'material', 'Geotextile Fabric', 'sq yd', 1.1, 11),
    (p_org_id, 'material', 'Topsoil', 'cu yd', 32, 12);

  for r in select id, name from rate_items where org_id = p_org_id loop
    rate_map := rate_map || jsonb_build_object(r.name, r.id::text);
  end loop;

  insert into projects (org_id, name, client, location, prepared_by, notes, created_by, markups)
  values (
    p_org_id,
    'Cypress Landing — Phase 2 Site Work',
    'Cypress Landing Development LLC',
    'Wilmington, NC',
    '',
    'Sample bid estimate for a residential subdivision phase. Quantities from preliminary civil plans; unit prices to be firmed up against supplier and subcontractor quotes before bid day.',
    p_created_by,
    '{"gst": 0, "margin": 8, "overhead": 6, "contingency": 5, "preliminaries": 8, "principalCost": 5}'::jsonb
  ) returning id into proj_id;

  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Earthwork & Site Prep', 'var(--cat-earth)', 1) returning id into cat_earth;
  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Roadway & Paving', 'var(--cat-pave)', 2) returning id into cat_pave;
  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Storm Drainage', 'var(--cat-drain)', 3) returning id into cat_drain;
  insert into categories (project_id, name, color, sort_order) values (proj_id, 'Culverts & Structures', 'var(--cat-struct)', 4) returning id into cat_struct;

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_earth, 'Clearing & grubbing', 'acre', 18,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 10), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 6)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Dozer D6', 'perUnit', 6), jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 4), jsonb_build_object('ref', rate_map->>'Tandem Dump Truck', 'perUnit', 6)),
      '[]', 1),
    (cat_earth, 'Unclassified excavation, haul off site', 'cu yd', 6500,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.014)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 35-ton', 'perUnit', 0.014), jsonb_build_object('ref', rate_map->>'Tandem Dump Truck', 'perUnit', 0.04)),
      '[]', 2),
    (cat_earth, 'Cut to fill', 'cu yd', 15000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.008)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Dozer D6', 'perUnit', 0.009), jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.006)),
      '[]', 3),
    (cat_earth, 'Compaction of structural fill', 'cu yd', 15000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.005)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Padfoot Roller', 'perUnit', 0.005), jsonb_build_object('ref', rate_map->>'Water Truck 3,000 gal', 'perUnit', 0.0025)),
      '[]', 4),
    (cat_earth, 'Topsoil respread, 4 in', 'sq yd', 9500,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.008)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.003)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Topsoil', 'perUnit', 0.111)), 5);

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_pave, 'Fine grade & proof roll subgrade', 'sq yd', 18000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.0035)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Motor Grader', 'perUnit', 0.0035), jsonb_build_object('ref', rate_map->>'Smooth Drum Roller', 'perUnit', 0.0035)),
      '[]', 1),
    (cat_pave, 'Aggregate base course, 8 in compacted', 'sq yd', 18000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Foreman', 'perUnit', 0.002), jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.005)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Motor Grader', 'perUnit', 0.0025), jsonb_build_object('ref', rate_map->>'Padfoot Roller', 'perUnit', 0.0025), jsonb_build_object('ref', rate_map->>'Water Truck 3,000 gal', 'perUnit', 0.0015)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Aggregate Base Course (ABC)', 'perUnit', 0.44)), 2),
    (cat_pave, 'Hot mix asphalt surface course, 2 in', 'sq yd', 18000,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Foreman', 'perUnit', 0.0025), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.005)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Asphalt Paver', 'perUnit', 0.0025), jsonb_build_object('ref', rate_map->>'Smooth Drum Roller', 'perUnit', 0.0025)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Hot Mix Asphalt, Surface', 'perUnit', 0.11)), 3);

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_drain, 'Trench excavation, bedding & backfill', 'lf', 3900,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.015), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.015)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.015)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'#57 Stone Bedding', 'perUnit', 0.09)), 1),
    (cat_drain, 'Furnish & lay 15 in RCP', 'lf', 2600,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Pipe Layer', 'perUnit', 0.012), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.012)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.006)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'RCP 15 in', 'perUnit', 1)), 2),
    (cat_drain, 'Furnish & lay 24 in RCP', 'lf', 900,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Pipe Layer', 'perUnit', 0.016), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.016)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.008)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'RCP 24 in', 'perUnit', 1)), 3),
    (cat_drain, 'Curb inlet / storm structure', 'each', 25,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Pipe Layer', 'perUnit', 4), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 4)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 2), jsonb_build_object('ref', rate_map->>'Concrete Pump', 'perUnit', 1)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Concrete 4,000 psi', 'perUnit', 1.6), jsonb_build_object('ref', rate_map->>'Rebar Grade 60 (fabricated)', 'perUnit', 0.09)), 4);

  insert into line_items (category_id, description, unit, qty, labour, plant, material, sort_order) values
    (cat_struct, 'Furnish & install 4x2 ft precast box culvert', 'lf', 200,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Pipe Layer', 'perUnit', 0.09), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.09)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Crane 30-ton', 'perUnit', 0.075), jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.06)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Precast Box Culvert 4x2 ft', 'perUnit', 1)), 1),
    (cat_struct, 'Structure excavation', 'cu yd', 520,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.023)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.023)),
      '[]', 2),
    (cat_struct, 'Reinforced concrete headwalls & wingwalls', 'cu yd', 235,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Foreman', 'perUnit', 0.9), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 1.8)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Concrete Pump', 'perUnit', 0.23), jsonb_build_object('ref', rate_map->>'Crane 30-ton', 'perUnit', 0.08)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Concrete 4,000 psi', 'perUnit', 1.05), jsonb_build_object('ref', rate_map->>'Rebar Grade 60 (fabricated)', 'perUnit', 0.13), jsonb_build_object('ref', rate_map->>'Formwork (furnish & set)', 'perUnit', 27)), 3),
    (cat_struct, 'Riprap outlet protection, Class II, on geotextile', 'ton', 300,
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Equipment Operator', 'perUnit', 0.05), jsonb_build_object('ref', rate_map->>'Laborer', 'perUnit', 0.05)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Excavator 20-ton', 'perUnit', 0.05)),
      jsonb_build_array(jsonb_build_object('ref', rate_map->>'Riprap, Class II', 'perUnit', 1), jsonb_build_object('ref', rate_map->>'Geotextile Fabric', 'perUnit', 0.6)), 4);

  insert into risk_items (project_id, category, description, probability, impact, notes, sort_order) values
    (proj_id, 'weather', 'Hurricane-season rain delays to earthwork and paving', 40, 60000, 'Use the Risk & Location tab to check seasonal rainfall for the site before firming this up.', 1),
    (proj_id, 'flood', 'Work in or next to a FEMA flood zone (pump-out, rework, erosion control repairs)', 20, 45000, 'Run the FEMA flood check on the Risk & Location tab for the exact site.', 2),
    (proj_id, 'geotechnical', 'Unsuitable soils or high groundwater in cut areas (undercut, dewatering)', 25, 75000, 'Allowance based on similar sites; refine once the geotechnical report is in.', 3),
    (proj_id, 'market', 'Fuel, asphalt and steel price escalation before bid prices are locked in', 30, 25000, '', 4);

  return proj_id;
end;
$function$;

revoke execute on function public.seed_example_project_us(uuid, uuid) from public, anon;
grant execute on function public.seed_example_project_us(uuid, uuid) to authenticated;
