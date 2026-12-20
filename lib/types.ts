// Hand-written types matching supabase/schema.sql.
// (If you prefer generated types: `npx supabase gen types typescript --project-id <ref> > lib/types.ts`
// — just re-add the domain types below the generated Database type if you do.)

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type RateKind = "labour" | "plant" | "material" | "subcontract";

export interface RateItemRow {
  id: string;
  org_id: string;
  kind: RateKind;
  name: string;
  unit: string;
  rate: number;
  sort_order: number;
}

export type PreliminaryCategory =
  | "site_management"
  | "site_facilities"
  | "temporary_services"
  | "security"
  | "temporary_works"
  | "quality_safety_environmental"
  | "cleaning_waste"
  | "insurances"
  | "bonds_guarantees"
  | "permits_approvals"
  | "mobilisation"
  | "other";

/**
 * One line item in an itemised preliminaries / indirect-cost build-up
 * (called "General Conditions" in the US). Follows the standard QS
 * distinction (RICS NRM2, NZES) between a "fixed" one-off cost and a
 * "time_related" cost that scales with however long the job runs —
 * e.g. a site supervisor's $/week rate times the estimated project
 * duration, rather than a single lump sum.
 */
export interface PreliminaryItem {
  id: string;
  category: PreliminaryCategory;
  description: string;
  type: "fixed" | "time_related";
  /** Dollar amount: a one-off total if type is "fixed", or a $/week rate if type is "time_related". */
  rate: number;
  notes?: string;
}

/**
 * Client-side ("Principal's") cost categories — the client's own
 * administration of the job, as distinct from the contractor's preliminaries
 * above. Modelled on a typical government/agency client cost estimate: staff
 * time running the project, plus one-off studies/investigations/approvals.
 */
export type ClientCostCategory =
  | "project_management"
  | "design_investigation"
  | "environmental_approvals"
  | "property_acquisition"
  | "contract_administration"
  | "other";

/**
 * One line item in an itemised client-cost build-up — same fixed/time-related
 * shape as PreliminaryItem, just scoped to the client's own admin categories
 * instead of the contractor's site preliminaries.
 */
export interface ClientCostItem {
  id: string;
  category: ClientCostCategory;
  description: string;
  type: "fixed" | "time_related";
  /** Dollar amount: a one-off total if type is "fixed", or a $/week rate if type is "time_related". */
  rate: number;
  notes?: string;
}

export interface Markups {
  /** Legacy/default path: preliminaries as a flat % of direct cost. Still used when preliminariesMode is "percent" or unset. */
  preliminaries: number;
  /** "percent" (default, backward compatible) or "buildup" (itemised, see preliminariesItems). */
  preliminariesMode?: "percent" | "buildup";
  /** Itemised preliminaries lines, used only when preliminariesMode is "buildup". */
  preliminariesItems?: PreliminaryItem[];
  /** Estimated project duration in weeks — multiplies every "time_related" preliminaries item. Used only in buildup mode. */
  projectDurationWeeks?: number;
  contingency: number;
  overhead: number;
  margin: number;
  /** Client-side administrative cost, shown as a separate line after the contractor's GST-inclusive price — not part of the tender price itself. */
  principalCost: number;
  /** "percent" (default, backward compatible, flat % of contract price) or "buildup" (itemised, see principalCostItems). */
  principalCostMode?: "percent" | "buildup";
  /** Itemised client-cost lines, used only when principalCostMode is "buildup". */
  principalCostItems?: ClientCostItem[];
  /** Duration in weeks used by "time_related" client-cost items. Kept separate from projectDurationWeeks because the client's own administration typically spans more than just the construction period (concept, design, delivery, finalisation). Defaults to projectDurationWeeks if unset. */
  clientCostDurationWeeks?: number;
  gst: number;
  /** Number of months the total project cost is spread over in the Cash Flow section, starting from the project date. */
  cashFlowMonths?: number;
}

export type RiskCategory =
  | "weather"
  | "geotechnical"
  | "flood"
  | "seismic"
  | "programme"
  | "market"
  | "safety"
  | "utilities"
  | "latent_conditions"
  | "other";

/** Greenfield = undeveloped site. Brownfield = previously developed — drives the utility-strike risk suggestion. */
export type SiteNature = "greenfield" | "brownfield";

/** How much ground investigation has actually been done — drives the latent-conditions risk suggestion. */
export type InvestigationLevel = "minimal" | "some" | "detailed";

export interface RiskItemRow {
  id: string;
  project_id: string;
  category: RiskCategory;
  description: string;
  probability: number; // 0-100 (%)
  impact: number; // $ cost if the risk occurs — the "most likely" figure when a min/max range is also set
  /** Optional 3-point estimate: minimum plausible cost impact, if this risk occurs. Null = no range set, `impact` is used as a single fixed figure. */
  impact_min?: number | null;
  /** Optional 3-point estimate: maximum plausible cost impact, if this risk occurs. Null = no range set, `impact` is used as a single fixed figure. */
  impact_max?: number | null;
  notes: string;
  sort_order: number;
}

export interface BuildupComponent {
  ref: string; // rate_items.id
  perUnit: number;
}

export interface ProjectRow {
  id: string;
  org_id: string;
  name: string;
  client: string;
  location: string;
  prepared_by: string;
  project_date: string;
  notes: string;
  markups: Markups;
  /** Greenfield or brownfield — null until set on the Risk tab. Brownfield unlocks the utility-count field. */
  site_nature: SiteNature | null;
  /** Number of separate services identified in a Dial Before You Dig referral — only meaningful when site_nature is "brownfield". */
  utility_count: number | null;
  /** How much ground investigation has been done so far — feeds the suggested latent-conditions risk. */
  investigation_level: InvestigationLevel | null;
  /** Person who does the project check on this project's supplier invoices (two-step approval). */
  manager_user_id?: string | null;
  /** "contractor" (a bid, the default) or "client" (an owner's estimate: base + P50/P90 contingency, outturn cost). */
  estimate_mode?: EstimateMode;
  /** Client mode only: how mature the estimate is, which sets its typical accuracy range. */
  estimate_stage?: EstimateStage | null;
  /** Client mode only: escalation, cash flow by year and tenders received. */
  client_settings?: ClientSettings | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type EstimateMode = "contractor" | "client";

export type EstimateStage = "strategic" | "concept" | "detailed" | "pre_tender";

/** One year of the client estimate's cash flow: its label (e.g. "2026–27") and share of spend in %. */
export interface CashflowYear {
  label: string;
  share: number;
}

/** A tender (bid) received, compared against the pre-tender estimate. Price excludes tax. */
export interface TenderEntry {
  id: string;
  name: string;
  price: number;
  notes?: string;
}

export interface ClientSettings {
  /** Annual escalation rate in %, applied to each year's spend from the estimate date. */
  escalationRatePct?: number;
  cashflow?: CashflowYear[];
  tenders?: TenderEntry[];
}

export interface CategoryRow {
  id: string;
  project_id: string;
  name: string;
  color: string;
  sort_order: number;
  /** Rolls this category up under a higher-level group (e.g. "Earthworks", "Drainage") on the Dashboard tab. Free text, set once per project via the Dashboard's mapping panel — null/blank shows up there as "Unmapped" until set. */
  major_category?: string | null;
  /** Planned start date ("YYYY-MM-DD") for this category's work, set on the Programme tab. Drives the time-phased Planned Value baseline used for Earned Value — null if this category hasn't been scheduled yet. */
  planned_start?: string | null;
  /** Planned end date ("YYYY-MM-DD") for this category's work — see planned_start. */
  planned_end?: string | null;
  /** Finish-to-Start scheduling link: this category can't start until the referenced category's planned_end (plus predecessor_lag_days) has passed. Null = no dependency, planned_start is set directly. A simplified subset of Microsoft Project's Predecessor field (Finish-to-Start only). */
  predecessor_category_id?: string | null;
  /** Extra days to wait after the predecessor's planned_end before this category can start (0 = starts the next day). Only meaningful when predecessor_category_id is set — can be negative to allow overlap with the predecessor. */
  predecessor_lag_days?: number;
}

export interface LineItemRow {
  id: string;
  category_id: string;
  description: string;
  unit: string;
  qty: number;
  labour: BuildupComponent[];
  plant: BuildupComponent[];
  material: BuildupComponent[];
  subcontract: BuildupComponent[];
  /** "buildup" (default, backward compatible — rate comes from labour/plant/material/subcontract) or "flat" (rate comes from flat_rate directly). */
  rate_mode?: "buildup" | "flat";
  /** Used only when rate_mode is "flat" — the unit rate, typed directly or set by the spreadsheet importer. */
  flat_rate?: number;
  sort_order: number;
  /** 0-100 — how much of this line item's scope is actually done, typed in on the Actuals tab. Drives Earned Value (EV = this item's budgeted total × percent_complete / 100). Defaults to 0 for older rows created before this field existed. */
  percent_complete?: number;
}

export type CostType = "labour" | "plant" | "material" | "subcontract";

/**
 * One dated entry in the actual Direct Job Cost (DJC) ledger — a real
 * invoice or timesheet cost, logged against a category and cost type, on
 * the Actuals tab. The ledger is summed (by category, by cost type, or
 * overall) rather than being a single running total, so there's a full,
 * auditable history of what was actually spent and when.
 *
 * For Labour/Plant/Material, the amount is meant to come from the same
 * Rate Library used in the first-principles estimate rather than a typed
 * guess: rate_item_id + quantity record which rate was used and how much
 * of it, and `amount` is calculated from those (quantity × that rate
 * item's rate) at the moment the entry is added or edited — frozen from
 * then on, like a recorded invoice, so later correcting the Rate Library
 * doesn't silently rewrite past actual cost history. rate_item_id is null
 * and `amount` is typed directly for Subcontract (and for any entry
 * deliberately entered as a manual amount instead of quantity × rate).
 */
export interface ActualCostRow {
  id: string;
  project_id: string;
  category_id: string | null;
  entry_date: string;
  cost_type: CostType;
  /** The Rate Library item this entry's amount was calculated from, or null for a manually-typed amount (always null for Subcontract). */
  rate_item_id: string | null;
  /** Quantity against rate_item_id's rate (e.g. hours, tonnes) — 0 when rate_item_id is null. */
  quantity: number;
  amount: number;
  /** Free text — used as an invoice number for Subcontract entries, or a general note otherwise. */
  description: string;
  /** The supplier or subcontractor this cost was paid to, from the workspace's supplier register. */
  supplier_id: string | null;
  /** GST paid on this cost (amount is always ex GST). Filled when posted from a supplier invoice. */
  gst_amount: number;
  created_at: string;
}

export type SupplierInvoiceStatus =
  | "uploaded"
  | "reading"
  | "needs_review"
  | "awaiting_check"
  | "awaiting_approval"
  | "approved"
  | "rejected";

export interface SupplierInvoiceRow {
  id: string;
  org_id: string;
  supplier_id: string | null;
  status: SupplierInvoiceStatus;
  /** <org_id>/<invoice_id>.<ext> in the private "invoices" storage bucket. */
  file_path: string;
  file_name: string;
  file_size: number | null;
  supplier_name_on_invoice: string;
  abn_on_invoice: string;
  invoice_number: string;
  invoice_date: string | null;
  due_date: string | null;
  subtotal_ex_gst: number;
  gst: number;
  total: number;
  extracted: unknown;
  /** Set when automatic reading failed or flagged something to check. */
  extraction_error: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  approved_by: string | null;
  approved_at: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  checked_by: string | null;
  checked_at: string | null;
}

export interface SupplierInvoiceLineRow {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount_ex_gst: number;
  gst: number;
  project_id: string | null;
  category_id: string | null;
  cost_type: CostType;
  rate_item_id: string | null;
  /** The actual_costs row this line became when the invoice was approved. */
  actual_cost_id: string | null;
  sort_order: number;
}

export interface InvoiceReadAllowance {
  used: number;
  free_allowance: number;
  billing_status: "none" | "active" | "past_due" | "cancelled";
  can_read: boolean;
}

export type SupplierType = "plant_hire" | "materials" | "subcontractor" | "consultant" | "other";

export interface SupplierRow {
  id: string;
  org_id: string;
  /** 11 digits, no spaces. The database rejects ABNs that fail the ATO checksum. */
  abn: string;
  legal_name: string;
  trading_name: string;
  supplier_type: SupplierType;
  gst_registered: boolean | null;
  /** "Active" / "Cancelled" from the Australian Business Register, or null if never looked up. */
  abn_status: string | null;
  abn_checked_at: string | null;
  email: string;
  phone: string;
  address: string;
  payment_terms_days: number;
  insurance_expiry: string | null;
  licence_number: string;
  licence_expiry: string | null;
  notes: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One dated entry in the actual Indirect Job Cost (IJC) ledger — hours
 * worked by a Position, logged on the Actuals tab. The actual $ cost isn't
 * stored here; it's always calculated on the fly as hours × that position's
 * fully-loaded rate (see fullyLoadedRate/hourlyEquivalentRate in lib/calc),
 * so it stays correct if the position's rate is later corrected.
 */
export interface ActualHoursRow {
  id: string;
  project_id: string;
  position_id: string | null;
  entry_date: string;
  hours: number;
  description: string;
  created_at: string;
}

/**
 * One Primavera P6 (.xer) import for a project — a dated snapshot of every
 * category's planned dates at the moment of that import, so schedule
 * changes between imports (e.g. this month's re-baseline vs last month's)
 * can be compared later. See programme_snapshot_categories for the actual
 * per-category dates each snapshot captured.
 */
export interface ProgrammeSnapshotRow {
  id: string;
  project_id: string;
  imported_at: string;
  source_filename: string;
  label: string;
}

/** One category's planned dates as captured by a specific ProgrammeSnapshotRow — see that type for context. category_name is a frozen copy so history reads correctly even if the category is later renamed or deleted (category_id then goes null). */
export interface ProgrammeSnapshotCategoryRow {
  id: string;
  snapshot_id: string;
  category_id: string | null;
  category_name: string;
  planned_start: string | null;
  planned_end: string | null;
}

export type EmploymentType = "wage" | "salaried";
export type RateBasis = "hour" | "week" | "annum";

/**
 * One indirect-cost role captured against a project (e.g. Site Engineer,
 * Safety Officer, Foreman) - the Positions register used for Indirect Job
 * Cost (IJC) tracking and, later, the payment claim and Earned Value
 * calculations.
 *
 * "wage" positions are paid a rate that already IS the true cost - rcm is
 * locked at 1 and not editable in the UI. "salaried" positions are paid a
 * fixed salary that needs loading up into a fully-recovered rate via an
 * editable Reimbursable Cost Multiplier (rcm), to capture on-costs (leave,
 * super, insurance, IT, site facilities, etc.) that aren't in the raw salary.
 */
export interface PositionRow {
  id: string;
  project_id: string;
  name: string;
  employment_type: EmploymentType;
  rate_basis: RateBasis;
  base_rate: number;
  rcm: number;
  notes: string;
  sort_order: number;
}

export type InvoiceApprovalMode = "simple" | "two_step";

export interface OrganizationRow {
  id: string;
  name: string;
  currency: string;
  unit_system: string;
  /** Mode new projects start in: "contractor" (bids) or "client" (owner estimates). */
  default_estimate_mode?: EstimateMode;
  created_at: string;
  /** "simple": anyone approves in one click. "two_step": submit, project check, approve within limit. */
  invoice_approval_mode?: InvoiceApprovalMode;
}

/** One person in the workspace, from the org_member_list() function. */
export interface TeamMember {
  user_id: string;
  email: string;
  role: "owner" | "member";
  /** Largest invoice total (incl. GST) this person may approve; null = can't give final approval. Owners have no limit. */
  approval_limit: number | null;
  joined_at: string;
}

export interface OrgInvitationRow {
  id: string;
  org_id: string;
  email: string;
  approval_limit: number | null;
  token: string;
  invited_by: string | null;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
}

export interface InvoiceEventRow {
  id: number;
  invoice_id: string;
  org_id: string;
  action: "submitted" | "checked" | "approved" | "sent_back" | "rejected";
  actor: string | null;
  actor_email: string;
  note: string;
  created_at: string;
}

// ----------------------------------------------------------------------------
// 2D drawing takeoff (supabase/migrations/002_takeoff.sql)
// ----------------------------------------------------------------------------

export type TakeoffKind = "length" | "area" | "count";

export interface TakeoffPoint {
  x: number;
  y: number;
}

/** One page's calibration (supabase/migrations/003_page_scales.sql). */
export interface PageScale {
  px_per_unit: number;
  unit: string;
}

export interface DrawingRow {
  id: string;
  project_id: string;
  name: string;
  /** Path in the "drawings" Storage bucket, for drawings uploaded before migration 004. Null = the PDF is kept on users' PCs. */
  storage_path: string | null;
  /** SHA-256 (hex) of the PDF's bytes, used to check a file opened later is the same one. Null for older uploaded drawings. */
  file_hash?: string | null;
  /** PDF size in bytes. */
  file_size?: number | null;
  page_count: number;
  /** Legacy single scale; superseded by page_scales. */
  scale_px_per_unit: number | null;
  scale_unit: string;
  scale_page: number;
  /** Keyed by page number as a string. Missing if migration 003 hasn't been run. */
  page_scales?: Record<string, PageScale>;
  created_by: string | null;
  created_at: string;
}

export interface TakeoffMeasurementRow {
  id: string;
  drawing_id: string;
  page_number: number;
  kind: TakeoffKind;
  label: string;
  geometry: TakeoffPoint[];
  value: number;
  line_item_id: string | null;
  sort_order: number;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: OrganizationRow;
        Insert: Partial<OrganizationRow> & { name?: string };
        Update: Partial<OrganizationRow>;
      };
      org_members: {
        Row: { org_id: string; user_id: string; role: string; created_at: string };
        Insert: { org_id: string; user_id: string; role?: string };
        Update: { role?: string };
      };
      rate_items: {
        Row: RateItemRow;
        Insert: Partial<RateItemRow> & { org_id: string; kind: RateKind; name: string; unit: string; rate: number };
        Update: Partial<RateItemRow>;
      };
      projects: {
        Row: ProjectRow;
        Insert: Partial<ProjectRow> & { org_id: string };
        Update: Partial<ProjectRow>;
      };
      categories: {
        Row: CategoryRow;
        Insert: Partial<CategoryRow> & { project_id: string; name: string };
        Update: Partial<CategoryRow>;
      };
      line_items: {
        Row: LineItemRow;
        Insert: Partial<LineItemRow> & { category_id: string };
        Update: Partial<LineItemRow>;
      };
      risk_items: {
        Row: RiskItemRow;
        Insert: Partial<RiskItemRow> & { project_id: string };
        Update: Partial<RiskItemRow>;
      };
      programme_snapshots: {
        Row: ProgrammeSnapshotRow;
        Insert: Partial<ProgrammeSnapshotRow> & { project_id: string };
        Update: Partial<ProgrammeSnapshotRow>;
      };
      programme_snapshot_categories: {
        Row: ProgrammeSnapshotCategoryRow;
        Insert: Partial<ProgrammeSnapshotCategoryRow> & { snapshot_id: string };
        Update: Partial<ProgrammeSnapshotCategoryRow>;
      };
      positions: {
        Row: PositionRow;
        Insert: Partial<PositionRow> & { project_id: string };
        Update: Partial<PositionRow>;
      };
      actual_costs: {
        Row: ActualCostRow;
        Insert: Partial<ActualCostRow> & { project_id: string };
        Update: Partial<ActualCostRow>;
      };
      suppliers: {
        Row: SupplierRow;
        Insert: Partial<SupplierRow> & { org_id: string; abn: string };
        Update: Partial<SupplierRow>;
      };
      supplier_invoices: {
        Row: SupplierInvoiceRow;
        Insert: Partial<SupplierInvoiceRow> & { org_id: string; file_path: string };
        Update: Partial<SupplierInvoiceRow>;
      };
      supplier_invoice_lines: {
        Row: SupplierInvoiceLineRow;
        Insert: Partial<SupplierInvoiceLineRow> & { invoice_id: string };
        Update: Partial<SupplierInvoiceLineRow>;
      };
      actual_hours: {
        Row: ActualHoursRow;
        Insert: Partial<ActualHoursRow> & { project_id: string };
        Update: Partial<ActualHoursRow>;
      };
      drawings: {
        Row: DrawingRow;
        Insert: Partial<DrawingRow> & { project_id: string };
        Update: Partial<DrawingRow>;
      };
      takeoff_measurements: {
        Row: TakeoffMeasurementRow;
        Insert: Partial<TakeoffMeasurementRow> & { drawing_id: string; kind: TakeoffKind; geometry: TakeoffPoint[] };
        Update: Partial<TakeoffMeasurementRow>;
      };
    };
  };
}
