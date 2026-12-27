import type {
  ActualCostRow,
  ActualHoursRow,
  BuildupComponent,
  CashflowYear,
  CategoryRow,
  ClientSettings,
  ClientCostCategory,
  ClientCostItem,
  CostType,
  EstimateStage,
  LineItemRow,
  Markups,
  PositionRow,
  PreliminaryCategory,
  PreliminaryItem,
  RateItemRow,
  RiskItemRow,
} from "@/lib/types";

/**
 * Parses a date for calculation. A plain "YYYY-MM-DD" (how every date
 * column is stored) is read as that calendar day in LOCAL time. `new
 * Date("2027-03-01")` would read it as midnight UTC instead, which in the
 * Americas is still 28 February — enough to shift a month or a year.
 * Anything else falls back to the browser's parser. Returns null for
 * missing or invalid dates, including impossible days like 2027-02-30.
 */
export function parseLocalDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const out = new Date(y, mo, d);
    if (out.getFullYear() !== y || out.getMonth() !== mo || out.getDate() !== d) return null;
    return out;
  }
  const out = new Date(s);
  return isNaN(out.getTime()) ? null : out;
}

/** A finite number, or `fallback` for NaN, Infinity, null or undefined. */
function finiteOr(n: unknown, fallback: number): number {
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

// ---------------------------------------------------------------------------
// Risk register validation
//
// Every risk in the register is a cost-increasing threat: probability 0–100%
// and a cost impact of 0 or more. The app does not model cost-saving
// opportunities (negative impacts) — there is no opportunity type in the
// register, the user guide doesn't describe one, and no saved risk has ever
// had a negative impact. A negative figure is therefore treated as an input
// error, not an opportunity.
//
// Invalid risks are NOT clamped or zeroed. They are left out of every total
// (allowance, simulation, contingency) and validateRisk() says why, so the
// Risk tab can show the problem against the row and the Summary can say how
// many risks are excluded.
// ---------------------------------------------------------------------------

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/**
 * Problems with one risk, as messages fit to show the user. An empty list
 * means the risk is valid and counts in the totals.
 *   - probability must be a number from 0 to 100
 *   - likely impact must be a number of 0 or more
 *   - min and max are optional, but must be both blank or both filled
 *   - min and max must be numbers of 0 or more, with min ≤ likely ≤ max
 */
export function validateRisk(risk: RiskItemRow): string[] {
  const out: string[] = [];
  const p = risk.probability as unknown;
  if (!isNum(p)) out.push("Enter a probability from 0 to 100%.");
  else if (p < 0 || p > 100) out.push("Probability must be between 0 and 100%.");

  const likely = risk.impact as unknown;
  if (!isNum(likely)) out.push("Enter the likely cost impact.");
  else if (likely < 0) out.push("Impact can't be negative. Risks here are cost increases; savings aren't modelled.");

  const hasMin = risk.impact_min !== null && risk.impact_min !== undefined;
  const hasMax = risk.impact_max !== null && risk.impact_max !== undefined;
  if (hasMin !== hasMax) out.push("Fill in both Min and Max, or leave both blank.");
  if (hasMin) {
    const mn = risk.impact_min as unknown;
    if (!isNum(mn)) out.push("Min must be a number.");
    else if (mn < 0) out.push("Min can't be negative.");
  }
  if (hasMax) {
    const mx = risk.impact_max as unknown;
    if (!isNum(mx)) out.push("Max must be a number.");
    else if (mx < 0) out.push("Max can't be negative.");
  }
  if (hasMin && hasMax && isNum(risk.impact_min) && isNum(risk.impact_max) && isNum(likely)) {
    const mn = risk.impact_min as number;
    const mx = risk.impact_max as number;
    if (mn > mx) out.push("Min must not be more than Max.");
    else if (likely < mn || likely > mx) out.push("The likely impact must be between Min and Max.");
  }
  return out;
}

/** True when a risk passes validateRisk() and so counts in the totals. */
export function isValidRisk(risk: RiskItemRow): boolean {
  return validateRisk(risk).length === 0;
}

/** Every invalid risk in a register, with its problems. */
export function riskIssues(risks: RiskItemRow[]): { risk: RiskItemRow; problems: string[] }[] {
  return risks.map((risk) => ({ risk, problems: validateRisk(risk) })).filter((x) => x.problems.length > 0);
}

/** True when a (valid) risk has a min/max range wider than a single point. */
function hasImpactRange(risk: RiskItemRow): boolean {
  return isNum(risk.impact_min) && isNum(risk.impact_max) && (risk.impact_max as number) > (risk.impact_min as number);
}

/** The likely (or single fixed) impact of a valid risk. */
function fixedImpact(risk: RiskItemRow): number {
  return risk.impact;
}

/** Mean of a triangular(min, likely, max) distribution — used for the deterministic expected value. */
function meanImpact(risk: RiskItemRow): number {
  if (!hasImpactRange(risk)) return fixedImpact(risk);
  return ((risk.impact_min as number) + risk.impact + (risk.impact_max as number)) / 3;
}

/**
 * Small seeded random number generator (mulberry32). The risk simulation
 * uses a fixed seed so the same register always gives the same P10/P50/P90:
 * figures don't jitter between page loads, and server and browser renders
 * agree.
 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draws one random sample from a triangular(min, likely, max) distribution. */
function sampleTriangular(min: number, likely: number, max: number, rand: () => number = Math.random): number {
  if (max <= min) return likely;
  const u = rand();
  const c = (likely - min) / (max - min);
  if (u < c) return min + Math.sqrt(u * (max - min) * (likely - min));
  return max - Math.sqrt((1 - u) * (max - min) * (max - likely));
}

/** One simulated cost impact for a risk, if it occurs — a random draw from its range, or its fixed impact figure if no range is set. */
function sampleImpact(risk: RiskItemRow, rand: () => number = Math.random): number {
  if (!hasImpactRange(risk)) return fixedImpact(risk);
  return sampleTriangular(risk.impact_min as number, risk.impact, risk.impact_max as number, rand);
}

/**
 * Expected cost of one risk: probability × mean impact (the triangular mean
 * when a range is set). Returns null for an invalid risk (see validateRisk)
 * — it has no allowance until it's fixed, and is left out of the totals.
 */
export function riskAllowance(risk: RiskItemRow): number | null {
  if (!isValidRisk(risk)) return null;
  return (risk.probability / 100) * meanImpact(risk);
}

/** Sum of riskAllowance() over the valid risks. Invalid risks are excluded (list them with riskIssues()). */
export function totalRiskAllowance(risks: RiskItemRow[]): number {
  return risks.reduce((sum, r) => sum + (riskAllowance(r) ?? 0), 0);
}

export function rateById(rates: RateItemRow[], id: string): RateItemRow | undefined {
  return rates.find((r) => r.id === id);
}

/**
 * Unit cost of one build-up list (labour, plant, material or subcontract).
 * A component whose rate has since been deleted from the Rate Library
 * counts as 0 — use missingRateRefs() to find and flag those, so a gap in
 * the estimate is never silent.
 */
export function compUnitCost(rates: RateItemRow[], list: BuildupComponent[] | undefined | null): number {
  if (!list) return 0;
  return list.reduce((sum, c) => {
    const r = rateById(rates, c.ref);
    return sum + (r ? finiteOr(c.perUnit, 0) * finiteOr(r.rate, 0) : 0);
  }, 0);
}

/**
 * Line items (build-up mode only) with a component that points at a rate no
 * longer in the Rate Library. Those components are costed at 0, so the
 * Estimate tab warns about them.
 */
export function missingRateRefs(rates: RateItemRow[], items: LineItemRow[]): { item: LineItemRow; refs: string[] }[] {
  const known = new Set(rates.map((r) => r.id));
  const out: { item: LineItemRow; refs: string[] }[] = [];
  for (const item of items) {
    if (item.rate_mode === "flat") continue;
    const refs: string[] = [];
    for (const list of [item.labour, item.plant, item.material, item.subcontract]) {
      for (const c of list || []) if (c.ref && !known.has(c.ref) && !refs.includes(c.ref)) refs.push(c.ref);
    }
    if (refs.length) out.push({ item, refs });
  }
  return out;
}

/**
 * A line item's unit rate: either the flat rate typed directly (rate_mode
 * "flat" — used by imported items, or any item you'd rather not build up
 * from the Rate Library), or the sum of its labour/plant/material/subcontract
 * build-up (rate_mode "buildup", the default — unset rate_mode is treated as
 * "buildup" for items that predate this field).
 */
export function itemUnitRate(rates: RateItemRow[], item: LineItemRow): number {
  if (item.rate_mode === "flat") return item.flat_rate || 0;
  return (
    compUnitCost(rates, item.labour) +
    compUnitCost(rates, item.plant) +
    compUnitCost(rates, item.material) +
    compUnitCost(rates, item.subcontract)
  );
}

export function itemLineTotal(rates: RateItemRow[], item: LineItemRow): number {
  return itemUnitRate(rates, item) * item.qty;
}

export function itemCostByType(rates: RateItemRow[], item: LineItemRow) {
  if (item.rate_mode === "flat") {
    // A flat-rate item has no labour/plant/material/subcontract split to
    // report — its whole line total is shown under "material" so it still
    // shows up somewhere in the cost-by-resource-type chart rather than
    // silently vanishing from it.
    return { labour: 0, plant: 0, material: itemUnitRate(rates, item) * item.qty, subcontract: 0 };
  }
  return {
    labour: compUnitCost(rates, item.labour) * item.qty,
    plant: compUnitCost(rates, item.plant) * item.qty,
    material: compUnitCost(rates, item.material) * item.qty,
    subcontract: compUnitCost(rates, item.subcontract) * item.qty,
  };
}

export function categoryTotal(rates: RateItemRow[], items: LineItemRow[], categoryId: string): number {
  return items
    .filter((it) => it.category_id === categoryId)
    .reduce((sum, it) => sum + itemLineTotal(rates, it), 0);
}

export function directTotal(rates: RateItemRow[], items: LineItemRow[]): number {
  return items.reduce((sum, it) => sum + itemLineTotal(rates, it), 0);
}

export function costTypeTotals(rates: RateItemRow[], items: LineItemRow[]) {
  return items.reduce(
    (t, it) => {
      const b = itemCostByType(rates, it);
      t.labour += b.labour;
      t.plant += b.plant;
      t.material += b.material;
      t.subcontract += b.subcontract;
      return t;
    },
    { labour: 0, plant: 0, material: 0, subcontract: 0 }
  );
}

/** One item's contribution to the preliminaries total: its fixed cost as-is, or rate × duration if time-related. */
export function preliminaryItemTotal(item: PreliminaryItem, durationWeeks: number): number {
  return item.type === "time_related" ? item.rate * durationWeeks : item.rate;
}

/** Sum of an itemised preliminaries build-up — fixed items plus every time-related item's rate × project duration. */
export function preliminariesBuildupTotal(items: PreliminaryItem[] | undefined | null, durationWeeks: number): number {
  if (!items || !items.length) return 0;
  return items.reduce((sum, it) => sum + preliminaryItemTotal(it, durationWeeks), 0);
}

/** The preliminaries total to use in the cost cascade, respecting whichever mode (percent vs itemised build-up) the project is set to. Defaults to percent mode for older projects that predate the build-up feature. */
export function preliminariesTotal(markups: Markups, direct: number): number {
  if (markups.preliminariesMode === "buildup") {
    return preliminariesBuildupTotal(markups.preliminariesItems, markups.projectDurationWeeks || 0);
  }
  return direct * (markups.preliminaries / 100);
}

/** One item's contribution to the client-cost total — same fixed-vs-time-related shape as preliminaryItemTotal. */
export function clientCostItemTotal(item: ClientCostItem, durationWeeks: number): number {
  return item.type === "time_related" ? item.rate * durationWeeks : item.rate;
}

/** Sum of an itemised client-cost build-up. */
export function clientCostBuildupTotal(items: ClientCostItem[] | undefined | null, durationWeeks: number): number {
  if (!items || !items.length) return 0;
  return items.reduce((sum, it) => sum + clientCostItemTotal(it, durationWeeks), 0);
}

/** The client's administrative cost, computed against the contractor's contract price — respecting percent vs itemised build-up mode. Defaults to percent mode for older projects that predate the build-up feature. */
export function clientCostTotal(markups: Markups, contractPrice: number): number {
  if (markups.principalCostMode === "buildup") {
    const weeks = markups.clientCostDurationWeeks ?? markups.projectDurationWeeks ?? 0;
    return clientCostBuildupTotal(markups.principalCostItems, weeks);
  }
  return contractPrice * (markups.principalCost / 100);
}

export interface FullBuildup {
  direct: number;
  prelim: number;
  risk: number; // itemised risk register total (expected value, $)
  cont: number;
  overhead: number;
  margin: number;
  s3: number; // subtotal ex GST (contractor side)
  gst: number;
  contractPrice: number; // = s3 + gst — what the contractor would tender
  principalCost: number; // client-side admin cost, informational, not part of contract price
  totalProjectCost: number; // = contractPrice + principalCost
}

/**
 * Cascade: Direct -> +Preliminaries -> +Risk (from register) -> +Contingency
 * -> +Overhead -> +Margin -> subtotal ex GST -> +GST -> Contract Price.
 * Principal's Administrative Cost is then added on top as a separate,
 * client-side line to produce the Total Project Cost — it is NOT part of
 * the contractor's tender price or its GST calculation.
 *
 * riskOverride: if provided, this exact dollar figure is used for the risk
 * line instead of the deterministic expected value computed from `risks`.
 * Used to re-run the same cascade for the low/high ends of the simulated
 * risk range (see simulateRiskRange below) without duplicating this logic.
 */
export function fullBuildup(
  rates: RateItemRow[],
  items: LineItemRow[],
  markups: Markups,
  risks: RiskItemRow[] = [],
  riskOverride?: number
): FullBuildup {
  const direct = directTotal(rates, items);
  const prelim = preliminariesTotal(markups, direct);
  const risk = riskOverride !== undefined ? riskOverride : totalRiskAllowance(risks);
  const s0 = direct + prelim + risk;
  const cont = s0 * (markups.contingency / 100);
  const s1 = s0 + cont;
  const overhead = s1 * (markups.overhead / 100);
  const s2 = s1 + overhead;
  const margin = s2 * (markups.margin / 100);
  const s3 = s2 + margin;
  const gst = s3 * (markups.gst / 100);
  const contractPrice = s3 + gst;
  const principalCost = clientCostTotal(markups, contractPrice);
  const totalProjectCost = contractPrice + principalCost;
  return { direct, prelim, risk, cont, overhead, margin, s3, gst, contractPrice, principalCost, totalProjectCost };
}

export interface RiskRange {
  low: number; // 10th percentile simulated risk total ("best case")
  p50: number; // 50th percentile (median) simulated risk total — the client-side P50 contingency
  expected: number; // deterministic expected value — same as totalRiskAllowance()
  high: number; // 90th percentile simulated risk total ("if things go wrong")
}

export const RISK_SIMULATION_ITERATIONS = 8000;

/**
 * A lightweight Monte Carlo simulation of the itemised risk register.
 *
 * Each risk is modelled as an independent event: with its stated
 * probability, the full cost impact happens; otherwise it doesn't. This
 * runs many simulated versions of the project, sums the risks that "hit"
 * in each one, and reads off the 10th/90th percentiles — giving a
 * defensible low/expected/high spread instead of a single blended number.
 * It deliberately does NOT assume correlation between risks — that would
 * need more input than a simple register captures. It DOES, however,
 * sample a triangular(min, likely, max) distribution for the cost impact
 * itself, for any risk where a min/max range has been entered — for risks
 * with just a single impact figure, that fixed figure is used as before.
 *
 * What the four figures are:
 *   low / p50 / high — the 10th, 50th and 90th percentiles of the simulated
 *     totals. Convention (unchanged since the simulation was introduced):
 *     sort the N totals ascending and take the value at zero-based index
 *     round(p × (N − 1)) — no interpolation. For N = 8,000: P10 = index 800,
 *     P50 = index 4,000, P90 = index 7,199. P50 is the median.
 *   expected — the deterministic mean (sum of probability × mean impact),
 *     NOT a simulated figure. With a few large, unlikely risks the mean
 *     can sit well above P50; that is expected, not an error.
 *
 * Each risk occurs independently with its own probability; when it occurs
 * its cost is its fixed impact, or a triangular(min, likely, max) draw.
 * Random numbers come from a fixed seed, so results are repeatable.
 *
 * `iterations` must be a whole number of at least 1 (a RangeError
 * otherwise). Invalid risks (see validateRisk) are left out, exactly as in
 * totalRiskAllowance(), so the simulation and the expected value always
 * cover the same risks.
 */
export function simulateRiskRange(risks: RiskItemRow[], iterations: number = RISK_SIMULATION_ITERATIONS): RiskRange {
  const totals = simulateRiskTotals(risks, iterations);
  const expected = totalRiskAllowance(risks.filter(isValidRisk));
  if (!risks.some(isValidRisk)) return { low: 0, p50: 0, expected: 0, high: 0 };
  return {
    low: percentileOfSorted(totals, 0.1),
    p50: percentileOfSorted(totals, 0.5),
    expected,
    high: percentileOfSorted(totals, 0.9),
  };
}

/**
 * The percentile convention used by simulateRiskRange: the value at
 * zero-based index round(p × (N − 1)) of the ascending-sorted values, no
 * interpolation. `sorted` must already be sorted ascending.
 */
export function percentileOfSorted(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[idx];
}

/**
 * The raw simulated risk totals behind simulateRiskRange, sorted ascending
 * — one per iteration, same seed, same rules. Exposed so the simulation can
 * be checked statistically (mean, spread, percentiles) in tests.
 */
export function simulateRiskTotals(risks: RiskItemRow[], iterations: number = RISK_SIMULATION_ITERATIONS): number[] {
  if (!Number.isInteger(iterations) || iterations < 1) {
    throw new RangeError(`simulateRiskRange: iterations must be a whole number of at least 1 (got ${iterations})`);
  }
  const valid = risks.filter(isValidRisk);
  if (!valid.length) return new Array(iterations).fill(0);

  const rand = seededRandom(20240611);
  const totals: number[] = new Array(iterations);
  for (let i = 0; i < iterations; i++) {
    let sum = 0;
    for (const r of valid) {
      if (rand() * 100 < r.probability) sum += sampleImpact(r, rand);
    }
    totals[i] = sum;
  }
  totals.sort((a, b) => a - b);
  return totals;
}

// ---------------------------------------------------------------------------
// Client (owner) estimates
// ---------------------------------------------------------------------------
//
// An owner's estimate is built the way public funding guidance asks for it
// (e.g. Australia's Cost Estimation Guidance, FHWA's risk-based estimating):
//   base estimate = expected construction cost (what a contractor would
//                   charge, ex tax: direct + preliminaries + overhead + margin,
//                   with NO contractor risk or contingency, to avoid counting
//                   risk twice) + the client's own costs
//   contingency   = the P50 / P90 of the simulated risk register
//   outturn cost  = current cost escalated across the yearly cash flow.

export const ESTIMATE_STAGES: Record<
  EstimateStage,
  { label: string; usLabel: string; aaceClass: string; low: [number, number]; high: [number, number]; note: string }
> = {
  // Typical accuracy ranges from AACE International's generic estimate
  // classification (18R-97 / 17R-97): low and high, as % of the estimate.
  strategic: { label: "Strategic / options", usLabel: "Planning", aaceClass: "Class 5", low: [-20, -50], high: [30, 100], note: "Little more than a concept; parametric or historical rates" },
  concept: { label: "Concept", usLabel: "Preliminary engineering", aaceClass: "Class 4", low: [-15, -30], high: [20, 50], note: "Preferred option chosen; quantities from concept design" },
  detailed: { label: "Detailed design", usLabel: "Design", aaceClass: "Class 3", low: [-10, -20], high: [10, 30], note: "Design well advanced; measured quantities and build-up rates" },
  pre_tender: { label: "Pre-tender", usLabel: "Engineer's estimate (PS&E)", aaceClass: "Class 1–2", low: [-3, -15], high: [3, 20], note: "Design complete; the yardstick for checking tenders" },
};

/** Default yearly cash flow for a new client estimate, from the estimate date (Australian financial years for AUD/NZD, calendar years otherwise). */
export function defaultCashflow(projectDate: string, currency: string): CashflowYear[] {
  const d = parseLocalDate(projectDate) || new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  const shares = [30, 50, 20];
  if (currency === "AUD" || currency === "NZD") {
    const fyStart = m >= 6 ? y : y - 1; // FY runs 1 July – 30 June
    return shares.map((share, i) => ({ label: `${fyStart + i}–${String((fyStart + i + 1) % 100).padStart(2, "0")}`, share }));
  }
  return shares.map((share, i) => ({ label: String(y + i), share }));
}

/** A project's client settings with defaults filled in: a 3-year cash flow from the estimate date and 3% a year escalation. */
export function effectiveClientSettings(
  settings: ClientSettings | null | undefined,
  projectDate: string,
  currency: string
): ClientSettings {
  const s = settings || {};
  return {
    ...s,
    escalationRatePct: s.escalationRatePct ?? 3,
    cashflow: s.cashflow?.length ? s.cashflow : defaultCashflow(projectDate, currency),
    tenders: s.tenders || [],
  };
}

/** The first four-digit year in a cash-flow label ("2027–28" → 2027, "FY2029" → 2029), or null. */
function labelYear(label: string | null | undefined): number | null {
  const m = /(?:^|\D)((?:19|20|21)\d{2})(?!\d)/.exec(label || "");
  return m ? Number(m[1]) : null;
}

/**
 * LEGACY timing, kept only as the fallback when a cash-flow label can't be
 * read as a year (see analyseEscalation): how many years after the first
 * row each row falls, by the year in its label, or by listed order if any
 * label has no year or the years don't strictly increase.
 */
export function cashflowYearOffsets(rows: CashflowYear[]): number[] {
  const years = rows.map((r) => labelYear(r.label));
  const usable =
    years.length > 0 &&
    years.every((y) => y !== null) &&
    years.every((y, i) => i === 0 || (y as number) > (years[i - 1] as number));
  if (!usable) return rows.map((_, i) => i);
  return years.map((y) => (y as number) - (years[0] as number));
}

export type CashflowPeriodKind = "financial_year" | "calendar_year";

/** The dates a cash-flow row covers, as read from its label. */
export interface CashflowPeriod {
  kind: CashflowPeriodKind;
  /** First day of the period. */
  start: Date;
  /** Last day of the period. */
  end: Date;
}

/**
 * Reads a cash-flow row label as a period. Accepted forms, and only these
 * (anything else returns null rather than being guessed at):
 *   "2027–28", "2027-28", "2027/28", "2027–2028"  Australian financial year, 1 Jul 2027 – 30 Jun 2028
 *   "FY2028", "FY28", "FY 2028"                   Australian financial year ENDING 30 Jun 2028
 *   "2027"                                        calendar year, 1 Jan – 31 Dec 2027
 */
export function parseCashflowLabel(label: string | null | undefined): CashflowPeriod | null {
  const s = (label || "").trim();
  const ok = (y: number) => y >= 1900 && y <= 2199;
  let m = /^(\d{4})\s*[–—\-/]\s*(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const y1 = Number(m[1]);
    const y2 = m[2].length === 2 ? Math.floor(y1 / 100) * 100 + Number(m[2]) + (Number(m[2]) < y1 % 100 ? 100 : 0) : Number(m[2]);
    if (!ok(y1) || y2 !== y1 + 1) return null;
    return { kind: "financial_year", start: new Date(y1, 6, 1), end: new Date(y2, 5, 30) };
  }
  m = /^FY\s*(\d{4}|\d{2})$/i.exec(s);
  if (m) {
    const yEnd = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
    if (!ok(yEnd)) return null;
    return { kind: "financial_year", start: new Date(yEnd - 1, 6, 1), end: new Date(yEnd, 5, 30) };
  }
  m = /^(\d{4})$/.exec(s);
  if (m && ok(Number(m[1]))) {
    const y = Number(m[1]);
    return { kind: "calendar_year", start: new Date(y, 0, 1), end: new Date(y, 11, 31) };
  }
  return null;
}

/** Whole calendar days from a to b (b − a), unaffected by daylight saving. */
function daysBetween(a: Date, b: Date): number {
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000
  );
}

/** Average days in a year (Gregorian), used to turn days into years of escalation. */
const DAYS_PER_YEAR = 365.2425;

export interface EscalationRow {
  label: string;
  /** The share as entered (%). */
  share: number;
  /** Fraction of total spend this row carries after any scaling (0–1). Negative or invalid shares count as 0. */
  weight: number;
  /** The period read from the label, or null if the label couldn't be read. */
  period: CashflowPeriod | null;
  /**
   * Midpoint of the spend in this row: the middle of the period, or of the
   * part of it after the estimate date when the estimate date falls inside it.
   * Null when timed by row order (label not readable).
   */
  midpoint: Date | null;
  /** Years of escalation applied: estimate date → midpoint. */
  years: number;
  /** (1 + rate) ^ years */
  factor: number;
}

export interface EscalationIssue {
  level: "error" | "warning";
  /** Index of the cash-flow row it relates to, if any. */
  row?: number;
  message: string;
}

export interface EscalationAnalysis {
  /** Spend-weighted escalation factor for the whole cash flow. */
  factor: number;
  /** "dates": every row timed from its label's dates. "row_order": at least one label couldn't be read, so rows are timed by listed order (approximate — reported in issues). */
  method: "dates" | "row_order";
  /** The date escalation is measured from (the estimate date), or null if none could be found. */
  baseline: Date | null;
  rows: EscalationRow[];
  issues: EscalationIssue[];
}

/**
 * Escalation of a client estimate's yearly cash flow, measured from the
 * estimate date (ProjectRow.project_date).
 *
 * Each row's spend is escalated from the estimate date to the midpoint of
 * that row's spend: factor = (1 + rate)^(years), years = days ÷ 365.2425.
 * The midpoint is the middle of the period the label names (Australian
 * financial year July–June, or calendar year), or — when the estimate date
 * falls inside the period — the middle of the part still to come. Gaps
 * between years and zero-share years are handled naturally because every
 * row is placed by its own dates, not its position in the list.
 *
 * Nothing invalid is silently reinterpreted. Every problem is returned in
 * `issues` for the screen to show:
 *   error   — a label that isn't a recognisable year (that cash flow is
 *             then timed by row order from the estimate date, the original
 *             method, and labelled approximate); a period wholly before
 *             the estimate date (no escalation applied to it); an invalid
 *             escalation rate (treated as 0); no estimate date.
 *   warning — rows out of date order or overlapping; shares that don't add
 *             to 100% (scaled pro rata); negative or blank shares (counted
 *             as 0).
 */
export function analyseEscalation(
  settings: ClientSettings | null | undefined,
  projectDate: string | null | undefined
): EscalationAnalysis {
  const issues: EscalationIssue[] = [];
  const cashflow = settings?.cashflow || [];

  // Rate
  let ratePct = settings?.escalationRatePct ?? 0;
  if (typeof ratePct !== "number" || !Number.isFinite(ratePct) || ratePct <= -100) {
    issues.push({ level: "error", message: "The escalation rate isn't a valid percentage, so no escalation has been applied." });
    ratePct = 0;
  }
  const rate = ratePct / 100;

  // Shares
  const shares = cashflow.map((r, i) => {
    const v = r.share;
    if (typeof v !== "number" || !Number.isFinite(v)) {
      issues.push({ level: "warning", row: i, message: `${r.label || `Row ${i + 1}`}: share is blank, so it counts as 0%.` });
      return 0;
    }
    if (v < 0) {
      issues.push({ level: "warning", row: i, message: `${r.label || `Row ${i + 1}`}: a share can't be negative, so it counts as 0%.` });
      return 0;
    }
    return v;
  });
  const shareTotal = shares.reduce((a, b) => a + b, 0);
  if (cashflow.length && shareTotal <= 0) {
    issues.push({ level: "error", message: "No year has a share of spend, so no escalation has been applied." });
  } else if (cashflow.length && Math.abs(shareTotal - 100) > 0.01) {
    issues.push({
      level: "warning",
      message: `Shares add up to ${Math.round(shareTotal * 100) / 100}%, not 100%. They've been scaled pro rata.`,
    });
  }
  const weights = shares.map((v) => (shareTotal > 0 ? v / shareTotal : 0));

  // Periods
  const periods = cashflow.map((r) => parseCashflowLabel(r.label));
  periods.forEach((p, i) => {
    if (!p)
      issues.push({
        level: "error",
        row: i,
        message: `"${cashflow[i].label || ""}" isn't a year the app can read. Use 2027–28 for a financial year or 2027 for a calendar year.`,
      });
  });
  for (let i = 1; i < periods.length; i++) {
    const a = periods[i - 1];
    const b = periods[i];
    if (a && b && b.start <= a.end) {
      issues.push({
        level: "warning",
        row: i,
        message: `${cashflow[i].label} ${b.start < a.start ? "comes before" : "overlaps"} ${cashflow[i - 1].label}. Check the years are in order.`,
      });
    }
  }

  // Baseline: the estimate date. Without one, the start of the first readable period.
  let baseline = parseLocalDate(projectDate);
  if (!baseline) {
    const first = periods.find((p) => p) || null;
    baseline = first ? first.start : null;
    issues.push({
      level: "error",
      message: first
        ? `The project has no valid estimate date, so escalation is measured from the start of ${cashflow[periods.indexOf(first)].label}.`
        : "The project has no valid estimate date, so escalation can't be timed.",
    });
  }

  const allReadable = periods.length > 0 && periods.every((p) => p);
  const rows: EscalationRow[] = cashflow.map((r, i) => ({
    label: r.label,
    share: r.share,
    weight: weights[i],
    period: periods[i],
    midpoint: null,
    years: 0,
    factor: 1,
  }));

  if (allReadable && baseline) {
    rows.forEach((row, i) => {
      const p = row.period as CashflowPeriod;
      if (p.end < baseline!) {
        if (weights[i] > 0)
          issues.push({
            level: "error",
            row: i,
            message: `${row.label} ends before the estimate date (${formatDay(baseline!)}). Spend in it isn't escalated.`,
          });
        row.midpoint = null;
        row.years = 0;
        row.factor = 1;
        return;
      }
      const from = p.start > baseline! ? p.start : baseline!;
      // Midpoint of [from, end] inclusive of both days.
      const spanDays = daysBetween(from, p.end) + 1;
      const mid = new Date(from.getFullYear(), from.getMonth(), from.getDate());
      mid.setDate(mid.getDate() + Math.floor(spanDays / 2));
      const years = (daysBetween(baseline!, from) + spanDays / 2) / DAYS_PER_YEAR;
      row.midpoint = mid;
      row.years = years;
      row.factor = rate ? Math.pow(1 + rate, years) : 1;
    });
  } else {
    // Fallback: a label can't be read. Time rows by listed order, first row
    // starting at the estimate date (the original method), and say so above.
    const offsets = rows.map((_, i) => i);
    rows.forEach((row, i) => {
      row.years = offsets[i] + 0.5;
      row.factor = rate ? Math.pow(1 + rate, row.years) : 1;
    });
  }

  const factor = shareTotal > 0 ? rows.reduce((sum, row) => sum + row.weight * row.factor, 0) : 1;
  return { factor, method: allReadable && baseline ? "dates" : "row_order", baseline, rows, issues };
}

function formatDay(d: Date): string {
  return new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

/**
 * Per-row escalation factors (see analyseEscalation). Pass the project's
 * estimate date; without it, escalation is measured from the start of the
 * first cash-flow period.
 */
export function escalationYearFactors(settings: ClientSettings | null | undefined, projectDate?: string | null): number[] {
  return analyseEscalation(settings, projectDate).rows.map((r) => r.factor);
}

/** Spend-weighted escalation factor for the whole cash flow (see analyseEscalation). */
export function escalationFactor(settings: ClientSettings | null | undefined, projectDate?: string | null): number {
  return analyseEscalation(settings, projectDate).factor;
}

export interface ClientEstimate {
  direct: number;
  prelim: number;
  overhead: number;
  margin: number;
  construction: number; // expected construction (tender) cost, ex tax — the pre-tender estimate
  clientCosts: number;
  base: number; // construction + client costs
  contP50: number;
  contP90: number;
  currentP50: number;
  currentP90: number;
  escalationFactor: number;
  /** How the escalation factor was worked out, row by row, with any problems found in the cash flow. */
  escalation: EscalationAnalysis;
  outturnP50: number;
  outturnP90: number;
}

export function clientEstimate(
  rates: RateItemRow[],
  items: LineItemRow[],
  markups: Markups,
  range: Pick<RiskRange, "p50" | "high">,
  settings: ClientSettings | null | undefined,
  /** The project's estimate date (ProjectRow.project_date) — escalation is measured from it. */
  projectDate?: string | null
): ClientEstimate {
  const b = fullBuildup(rates, items, { ...markups, contingency: 0, gst: 0 }, [], 0);
  const construction = b.s3;
  const clientCosts = clientCostTotal(markups, construction);
  const base = construction + clientCosts;
  const contP50 = range.p50;
  const contP90 = Math.max(range.high, range.p50);
  const currentP50 = base + contP50;
  const currentP90 = base + contP90;
  const escalation = analyseEscalation(settings, projectDate);
  const f = escalation.factor;
  return {
    direct: b.direct,
    prelim: b.prelim,
    overhead: b.overhead,
    margin: b.margin,
    construction,
    clientCosts,
    base,
    contP50,
    contP90,
    currentP50,
    currentP90,
    escalationFactor: f,
    escalation,
    outturnP50: currentP50 * f,
    outturnP90: currentP90 * f,
  };
}

export const numFmt = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 2 });

export function pct1(n: number): string {
  return `${Math.round(n * 10) / 10}%`;
}

export const DEFAULT_MARKUPS: Markups = {
  preliminaries: 8,
  preliminariesMode: "percent",
  preliminariesItems: [],
  projectDurationWeeks: 12,
  contingency: 5,
  overhead: 6,
  margin: 8,
  principalCost: 5,
  principalCostMode: "percent",
  principalCostItems: [],
  clientCostDurationWeeks: 12,
  gst: 10,
  cashFlowMonths: 12,
};

/**
 * Common contractor's on-site overhead / supervisory staff roles for a
 * civil infrastructure project. Purely a convenience list for the
 * "quick add" picker in the preliminaries build-up — selecting one drops
 * in a ready-made time-related ($/week) item under the "Site management
 * & supervision" category, so the estimator only has to fill in the rate.
 * Not exhaustive — "+ Add item" still covers anything not listed here.
 */
export const SITE_STAFF_PRESETS: string[] = [
  "Project Director",
  "Project Manager",
  "Site Manager / Construction Manager",
  "General Foreman / Site Foreman",
  "Site Engineer",
  "Project Engineer",
  "Quantity Surveyor / Cost Controller",
  "Quality Manager / QA Representative",
  "Environmental Manager",
  "Surveyor / Setout Engineer",
  "Safety Officer (WHS/HSE Manager)",
  "Traffic Management Coordinator",
  "Community & Stakeholder Relations Officer",
  "Contracts Administrator",
  "Document Controller",
  "Site Administrator",
];
// Note: deliberately NOT labelled "Superintendent" on its own — under AU
// standard-form contracts (AS2124/AS4000) that term specifically means the
// PRINCIPAL's (client's) contract administrator, not contractor staff.
// "Site Manager / Construction Manager" is the contractor-side equivalent
// role in AU/UK usage; "Superintendent" remains the correct term in US usage.

export interface PreliminaryPreset {
  description: string;
  category: PreliminaryCategory;
  type: "fixed" | "time_related";
}

/**
 * Common non-staff preliminaries / indirect job cost pay items — insurances,
 * bonds & guarantees, permits, mobilisation and the like. A convenience list
 * for the "quick add" picker alongside SITE_STAFF_PRESETS, so these don't
 * have to be typed from scratch either. Most are realistically one-off costs
 * (type "fixed"); a couple (site security, waste management) are more often
 * priced $/week — either way, every quick-added item can still have its
 * type and category changed afterwards like any other row.
 */
export const PRELIMINARY_ITEM_PRESETS: PreliminaryPreset[] = [
  { description: "Mobilisation", category: "mobilisation", type: "fixed" },
  { description: "Demobilisation", category: "mobilisation", type: "fixed" },
  { description: "Site establishment (compound, fencing, hoarding)", category: "site_facilities", type: "fixed" },
  { description: "Site sheds & amenities", category: "site_facilities", type: "time_related" },
  { description: "Temporary power & water", category: "temporary_services", type: "time_related" },
  { description: "Site security (guards / patrols)", category: "security", type: "time_related" },
  { description: "Contract works / construction all-risks insurance", category: "insurances", type: "fixed" },
  { description: "Public liability insurance", category: "insurances", type: "fixed" },
  { description: "Professional indemnity insurance", category: "insurances", type: "fixed" },
  { description: "Workers compensation insurance", category: "insurances", type: "fixed" },
  { description: "Performance bond", category: "bonds_guarantees", type: "fixed" },
  { description: "Unconditional / bank guarantee", category: "bonds_guarantees", type: "fixed" },
  { description: "Statutory permits & approvals", category: "permits_approvals", type: "fixed" },
  { description: "Traffic management plan & approval", category: "permits_approvals", type: "fixed" },
  { description: "Waste management & site cleaning", category: "cleaning_waste", type: "time_related" },
];

export const PRELIMINARY_CATEGORY_LABELS: Record<string, string> = {
  site_management: "Site management & supervision",
  site_facilities: "Site facilities",
  temporary_services: "Temporary services",
  security: "Security",
  temporary_works: "Temporary works",
  quality_safety_environmental: "Quality, safety & environmental",
  cleaning_waste: "Cleaning & waste management",
  insurances: "Insurances",
  bonds_guarantees: "Bonds & guarantees",
  permits_approvals: "Permits & approvals",
  mobilisation: "Mobilisation / demobilisation",
  other: "Other",
};

/**
 * Common CLIENT-side ("Principal's") staff roles running the project from
 * the client's own team — as distinct from SITE_STAFF_PRESETS above, which
 * are contractor staff. Used by the "quick add" picker in the client-cost
 * build-up.
 */
export const CLIENT_STAFF_PRESETS: string[] = [
  "Project Director",
  "Project Manager",
  "Design Manager",
  "Project Officer",
  "Project Scheduler",
  "Communications Officer",
  "Project Support Officer",
  "Technical Advisor",
  "Public Utility Plant (PUP) Coordinator",
  "Environmental & Cultural Heritage Officer",
  "Contract Superintendent",
  "Contract Administrator",
];

export interface ClientCostPreset {
  description: string;
  category: ClientCostCategory;
  type: "fixed" | "time_related";
}

/**
 * Common one-off client-side studies, investigations and approvals pay
 * items. A convenience list for the "quick add" picker alongside
 * CLIENT_STAFF_PRESETS.
 */
export const CLIENT_COST_ITEM_PRESETS: ClientCostPreset[] = [
  { description: "Environmental approvals & assessment", category: "environmental_approvals", type: "fixed" },
  { description: "Geotechnical investigation", category: "design_investigation", type: "fixed" },
  { description: "Survey", category: "design_investigation", type: "fixed" },
  { description: "Contaminated land investigation", category: "design_investigation", type: "fixed" },
  { description: "Noise assessment", category: "design_investigation", type: "fixed" },
  { description: "Public utility plant (PUP) potholing", category: "design_investigation", type: "fixed" },
  { description: "Detailed design — Stage 1", category: "design_investigation", type: "fixed" },
  { description: "Detailed design — issued for construction (IFC)", category: "design_investigation", type: "fixed" },
  { description: "Property / land acquisition costs", category: "property_acquisition", type: "fixed" },
  { description: "Property acquisition — transactional & other costs", category: "property_acquisition", type: "fixed" },
];

export const CLIENT_COST_CATEGORY_LABELS: Record<string, string> = {
  project_management: "Project management",
  design_investigation: "Design & investigation",
  environmental_approvals: "Environmental approvals",
  property_acquisition: "Property acquisition",
  contract_administration: "Contract administration",
  other: "Other",
};

export const RISK_CATEGORY_LABELS: Record<string, string> = {
  weather: "Weather",
  geotechnical: "Geotechnical",
  flood: "Flood",
  seismic: "Seismic",
  programme: "Programme",
  market: "Market / Price escalation",
  safety: "Safety",
  utilities: "Utilities",
  latent_conditions: "Latent conditions",
  other: "Other",
};

/**
 * Suggested probability for a utility-strike / clash risk, based on how many
 * separate services a Dial Before You Dig referral identified. These
 * breakpoints are a starting point, not a standard — adjust freely on the
 * Risk tab once you've added the suggestion; this only sets the initial
 * probability.
 */
export function utilityStrikeProbability(utilityCount: number): number {
  if (utilityCount <= 0) return 0;
  if (utilityCount <= 3) return 15;
  if (utilityCount <= 7) return 30;
  if (utilityCount <= 15) return 45;
  return 60;
}

/**
 * Suggested probability for a latent/unknown site-conditions risk, based on
 * how much ground investigation has actually been done. Less investigation
 * means more of the site is still a guess. Same caveat as above — a starting
 * point to adjust, not a fixed rule.
 */
export const INVESTIGATION_LEVEL_RISK: Record<string, number> = {
  minimal: 45,
  some: 25,
  detailed: 10,
};

export const INVESTIGATION_LEVEL_LABELS: Record<string, string> = {
  minimal: "Minimal (desktop study only)",
  some: "Some (preliminary boreholes / test pits)",
  detailed: "Detailed (comprehensive investigation)",
};

export const DEFAULT_CATEGORIES: { name: string; color: string }[] = [
  { name: "Earthworks & Site Works", color: "var(--cat-earth)" },
  { name: "Roads & Pavements", color: "var(--cat-pave)" },
  { name: "Drainage & Pipelines", color: "var(--cat-drain)" },
  { name: "Structures (Bridges & Culverts)", color: "var(--cat-struct)" },
];

// A small rotating palette used to colour categories created by the
// spreadsheet importer — deliberately reuses the same CSS variables the app
// already defines for DEFAULT_CATEGORIES plus the resource-type chart, so no
// new colours need to be added to the stylesheet.
export const IMPORT_CATEGORY_COLORS: string[] = [
  "var(--cat-earth)",
  "var(--cat-pave)",
  "var(--cat-drain)",
  "var(--cat-struct)",
  "var(--cost-labour)",
  "var(--cost-plant)",
  "var(--cost-material)",
  "var(--cost-markup)",
];

export interface CashFlowMonth {
  label: string; // e.g. "Mar 2027"
  amount: number; // this month's spend
  cumulative: number; // running total through this month
  cumulativePct: number; // running total as a % of the full total, 0-100
}

/**
 * An even (straight-line) spread of the total project cost across `months`
 * calendar months, starting from `startDate` (a "YYYY-MM-DD" string, as
 * stored on projects.project_date). Deliberately simple — a straight-line
 * spread rather than a front/back-loaded S-curve — since this app doesn't
 * track a construction programme in enough detail to justify a shaped curve;
 * it's meant to give a defensible first-pass view of "roughly how much a
 * month", not a contractual payment schedule.
 */
export function cashFlowSchedule(totalProjectCost: number, months: number, startDate: string): CashFlowMonth[] {
  const n = Math.max(1, Math.round(finiteOr(months, 1) || 1));
  const total = finiteOr(totalProjectCost, 0);

  // Allocate in whole cents so the months add up to the total exactly
  // (100 over 3 months = 33.33 + 33.33 + 33.34): every month gets the
  // rounded-down share and the leftover cents go in the last month.
  const totalCents = Math.round(total * 100);
  const baseCents = Math.trunc(totalCents / n);
  const lastCents = totalCents - baseCents * (n - 1);

  const start = parseLocalDate(startDate) || new Date();
  const startYear = start.getFullYear();
  const startMonth = start.getMonth();

  const fmt = new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric" });

  const rows: CashFlowMonth[] = [];
  let cumulativeCents = 0;
  for (let i = 0; i < n; i++) {
    const cents = i === n - 1 ? lastCents : baseCents;
    cumulativeCents += cents;
    const d = new Date(startYear, startMonth + i, 1);
    rows.push({
      label: fmt.format(d),
      amount: cents / 100,
      cumulative: cumulativeCents / 100,
      cumulativePct: totalCents > 0 ? (cumulativeCents / totalCents) * 100 : 0,
    });
  }
  return rows;
}

// ---- Dashboard: Major Category roll-up ----
//
// A project's categories are often imported from a large, granular BOQ
// (dozens of pay-item categories) rather than typed by hand, so grouping
// them into a handful of high-level "Major Categories" (Earthworks, Roads &
// Pavements, Drainage, Structures & Bridgework, etc.) is deliberately a
// one-time MANUAL mapping the estimator does once per project — via the
// Dashboard tab's mapping panel — rather than an automatic keyword guess
// that could silently misclassify an unfamiliar category name.

/** Suggested Major Category names shown in the Dashboard's mapping datalist. Not exhaustive — any free text can be typed instead. */
export const MAJOR_CATEGORY_PRESETS: string[] = [
  "Earthworks",
  "Roads & Pavements",
  "Drainage",
  "Structures & Bridgework",
  "Traffic Management & Signage",
  "Utilities & Services",
  "Landscaping & Environmental",
  "Site Establishment & Preliminaries",
  "Other",
];

// A rotating palette for Dashboard groupings, since Major Categories are
// free text (not one of the four fixed --cat-* colours DEFAULT_CATEGORIES
// uses) — reuses the same CSS variables already defined elsewhere so no new
// colours need to be added to the stylesheet.
export const DASHBOARD_GROUP_COLORS: string[] = [
  "var(--cat-earth)",
  "var(--cat-pave)",
  "var(--cat-drain)",
  "var(--cat-struct)",
  "var(--cost-labour)",
  "var(--cost-plant)",
  "var(--cost-material)",
  "var(--cost-subcontract)",
  "var(--cost-markup)",
];

export interface MajorCategoryGroup {
  name: string;
  value: number;
  categoryIds: string[];
}

/**
 * Rolls every category's direct cost up into its assigned Major Category
 * (categories.major_category), for the Dashboard tab's high-level chart.
 * Categories that haven't been mapped yet (major_category null/blank) are
 * grouped under "Unmapped" so their cost never silently disappears from the
 * total — the Dashboard's mapping panel is how you clear that bucket.
 */
export function majorCategoryTotals(
  rates: RateItemRow[],
  items: LineItemRow[],
  categories: CategoryRow[]
): MajorCategoryGroup[] {
  const groups = new Map<string, MajorCategoryGroup>();
  for (const cat of categories) {
    const key = (cat.major_category || "").trim() || "Unmapped";
    const total = categoryTotal(rates, items, cat.id);
    const existing = groups.get(key);
    if (existing) {
      existing.value += total;
      existing.categoryIds.push(cat.id);
    } else {
      groups.set(key, { name: key, value: total, categoryIds: [cat.id] });
    }
  }
  return Array.from(groups.values()).sort((a, b) => b.value - a.value);
}

// ---- Programme: category-level schedule, driving time-phased Planned Value ----
//
// Earned Value needs a time-phased BUDGET baseline ("Planned Value") — how
// much you expected to have spent by a given date — rather than the even
// spread the Cash Flow section uses (which spreads the WHOLE project cost,
// including overhead/margin/tax, purely for billing-forecast purposes).
// Planned Value here is deliberately scoped to each category's own direct
// cost budget (DJC) spread across ITS OWN planned start/end window, not an
// even spread across the whole project — that's the actual point of adding
// a programme. It's also deliberately scoped to direct cost only (no
// overhead/margin/tax): those are fee layered on top of work, not "work"
// that can itself be ahead of or behind schedule.

export interface ProgrammeMonth {
  label: string; // e.g. "Mar 2027"
  amount: number; // this month's planned spend
  cumulative: number; // running total through this month — the Planned Value (PV) as of this month
  cumulativePct: number; // running total as a % of the full programme budget, 0-100
}

interface MonthKey {
  year: number;
  month: number; // 0-11
}

function toMonthKey(d: Date): MonthKey {
  return { year: d.getFullYear(), month: d.getMonth() };
}
function monthsBetween(a: MonthKey, b: MonthKey): number {
  return (b.year - a.year) * 12 + (b.month - a.month);
}
function parseDateSafe(s: string | null | undefined): Date | null {
  return parseLocalDate(s);
}

/**
 * A category's planned window, or null if it isn't properly scheduled:
 * either date missing, or an end date before the start date. An inverted
 * window is treated as unscheduled rather than guessed at — the Programme
 * tab flags it so it can be fixed.
 */
export function categoryWindow(cat: CategoryRow): { start: Date; end: Date } | null {
  const start = parseDateSafe(cat.planned_start);
  const end = parseDateSafe(cat.planned_end);
  if (!start || !end || end < start) return null;
  return { start, end };
}

/** True when a category has both dates but its end is before its start. */
export function hasInvertedDates(cat: CategoryRow): boolean {
  const s = parseDateSafe(cat.planned_start);
  const e = parseDateSafe(cat.planned_end);
  return !!s && !!e && e < s;
}

/**
 * The overall programme window — the earliest planned_start and latest
 * planned_end across every category that has BOTH dates set (in the right
 * order). Returns null if no category has been scheduled yet (nothing to
 * show a Programme for).
 */
export function programmeWindow(categories: CategoryRow[]): { start: Date; end: Date } | null {
  let start: Date | null = null;
  let end: Date | null = null;
  for (const c of categories) {
    const w = categoryWindow(c);
    if (!w) continue;
    const s = w.start;
    const e = w.end;
    if (!start || s < start) start = s;
    if (!end || e > end) end = e;
  }
  if (!start || !end) return null;
  return { start, end };
}

/**
 * Time-phased Planned Value. Each scheduled category's direct-cost budget
 * (categoryTotal) is spread evenly across its OWN planned start-end window
 * (inclusive months). Any category that hasn't been scheduled yet (missing
 * one or both dates) falls back to an even spread across the WHOLE
 * programme window instead of silently dropping out of the total — same
 * "don't lose anything unmapped" approach as the Dashboard's Major Category
 * grouping. Returns an empty array until at least one category has been
 * scheduled (see programmeWindow).
 */
export function plannedValueSchedule(
  rates: RateItemRow[],
  items: LineItemRow[],
  categories: CategoryRow[]
): ProgrammeMonth[] {
  const window = programmeWindow(categories);
  if (!window) return [];

  const startKey = toMonthKey(window.start);
  const endKey = toMonthKey(window.end);
  const totalMonths = Math.max(1, monthsBetween(startKey, endKey) + 1);
  const monthlyTotals: number[] = new Array(totalMonths).fill(0);

  for (const cat of categories) {
    const budget = categoryTotal(rates, items, cat.id);
    // Negative budgets (credits, deductions) are spread like any other so
    // Planned Value still ties back to the direct-cost total.
    if (!budget) continue;
    const w = categoryWindow(cat);
    if (w) {
      const catStart = toMonthKey(w.start);
      const catEnd = toMonthKey(w.end);
      const catMonths = Math.max(1, monthsBetween(catStart, catEnd) + 1);
      const perMonth = budget / catMonths;
      const offset = monthsBetween(startKey, catStart);
      for (let i = 0; i < catMonths; i++) {
        const idx = offset + i;
        if (idx >= 0 && idx < totalMonths) monthlyTotals[idx] += perMonth;
      }
    } else {
      // Not yet scheduled — spread evenly across the whole programme window
      // rather than dropping it out of Planned Value.
      const perMonth = budget / totalMonths;
      for (let i = 0; i < totalMonths; i++) monthlyTotals[i] += perMonth;
    }
  }

  const grandTotal = monthlyTotals.reduce((s, v) => s + v, 0);
  const fmt = new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric" });
  const rows: ProgrammeMonth[] = [];
  let cumulative = 0;
  for (let i = 0; i < totalMonths; i++) {
    cumulative += monthlyTotals[i];
    const d = new Date(startKey.year, startKey.month + i, 1);
    rows.push({
      label: fmt.format(d),
      amount: monthlyTotals[i],
      cumulative,
      cumulativePct: grandTotal !== 0 ? (cumulative / grandTotal) * 100 : 0,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Programme scheduling dependencies (Duration + Predecessor)
// ---------------------------------------------------------------------------

/**
 * Days spanned by a category's planned window, inclusive of both ends (Mon
 * to Mon = 1 day, Mon to Wed = 3 days) — shown as the read-only "Duration"
 * column on the Programme tab. Not stored — always derived from
 * planned_start/planned_end, so it can never drift out of sync with them.
 */
export function categoryDurationDays(cat: CategoryRow): number | null {
  const s = parseDateSafe(cat.planned_start);
  const e = parseDateSafe(cat.planned_end);
  if (!s || !e || e < s) return null; // inverted dates: flagged on the Programme tab, no duration
  // Count calendar days via UTC so a daylight-saving change in between doesn't knock it out by one.
  const days = Math.round(
    (Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()) - Date.UTC(s.getFullYear(), s.getMonth(), s.getDate())) / 86400000
  );
  return days + 1;
}

/**
 * The earliest this category can start, given its predecessor's planned end
 * plus predecessor_lag_days — Finish-to-Start only (a simplified subset of
 * Microsoft Project's relationship types, matching this app's scope): the
 * successor can't start until the predecessor finishes, optionally plus an
 * extra gap (or, with a negative lag, some overlap). Returns null if this
 * category has no predecessor set, the predecessor can't be found, or the
 * predecessor has no planned_end yet.
 *
 * This only ever drives the successor's START — each category's own END
 * date is still set directly by whoever schedules it, so a predecessor
 * shifting doesn't ripple through every downstream category's duration,
 * only its earliest possible start.
 */
export function predecessorDrivenStart(cat: CategoryRow, categories: CategoryRow[]): Date | null {
  if (!cat.predecessor_category_id) return null;
  const predecessor = categories.find((c) => c.id === cat.predecessor_category_id);
  const predecessorEnd = predecessor ? parseDateSafe(predecessor.planned_end) : null;
  if (!predecessorEnd) return null;
  const start = new Date(predecessorEnd);
  start.setDate(start.getDate() + 1 + (cat.predecessor_lag_days || 0));
  return start;
}

/** Formats a Date as "YYYY-MM-DD" in LOCAL time (unlike toISOString, which converts to UTC and can shift the date by a day) — the format Supabase's date columns expect. */
export function toIsoDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------------
// Positions (Indirect Job Cost register)
// ---------------------------------------------------------------------------

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  wage: "Wage",
  salaried: "Salaried",
};

export const RATE_BASIS_LABELS: Record<string, string> = {
  hour: "$/hour",
  week: "$/week",
  annum: "$/annum",
};

/** Assumed hours-per-week used only to compare an hourly rate against a weekly one below - not stored, shown as a hint wherever it's used. */
export const ASSUMED_HOURS_PER_WEEK = 40;
/** Assumed weeks-per-year used only to compare an annual salary against a weekly one below - not stored, shown as a hint wherever it's used. */
export const ASSUMED_WEEKS_PER_YEAR = 52;

/**
 * A position's fully-recovered rate, in its own rate_basis. "wage" positions
 * always come back as their raw base_rate - the multiplier is ignored even if
 * one is somehow stored, since a wage rate already IS the true cost. Only
 * "salaried" positions apply their rcm.
 */
export function fullyLoadedRate(position: PositionRow): number {
  if (position.employment_type === "wage") return position.base_rate;
  return position.base_rate * (position.rcm || 1);
}

/** Converts a fully-loaded rate from its own basis to a weekly figure, using the assumed hours/weeks above - for rolling up a mixed register (some hourly, some annual) into one comparable total. */
export function toWeeklyEquivalent(position: PositionRow): number {
  const loaded = fullyLoadedRate(position);
  if (position.rate_basis === "hour") return loaded * ASSUMED_HOURS_PER_WEEK;
  if (position.rate_basis === "annum") return loaded / ASSUMED_WEEKS_PER_YEAR;
  return loaded;
}

/** Sum of every position's fully-loaded cost, expressed as a weekly figure - see toWeeklyEquivalent. */
export function totalWeeklyIndirectCost(positions: PositionRow[]): number {
  return positions.reduce((sum, p) => sum + toWeeklyEquivalent(p), 0);
}

/** A position's fully-loaded rate converted to a plain $/hour figure, regardless of its own rate_basis — used to price actual-hours ledger entries against any position consistently. */
export function hourlyEquivalentRate(position: PositionRow): number {
  const loaded = fullyLoadedRate(position);
  if (position.rate_basis === "hour") return loaded;
  if (position.rate_basis === "week") return loaded / ASSUMED_HOURS_PER_WEEK;
  return loaded / (ASSUMED_WEEKS_PER_YEAR * ASSUMED_HOURS_PER_WEEK);
}

// ---------------------------------------------------------------------------
// Actuals: Direct Job Cost ledger, Indirect Job Cost ledger, Earned Value
// ---------------------------------------------------------------------------

export const COST_TYPE_LABELS: Record<CostType, string> = {
  labour: "Labour",
  plant: "Plant",
  material: "Material",
  subcontract: "Subcontract",
};

/** The $ cost of one actual-hours ledger entry — hours × the logged position's current fully-loaded hourly-equivalent rate. Returns 0 if the position can't be found (e.g. it was since deleted). */
export function actualHoursCost(entry: ActualHoursRow, positions: PositionRow[]): number {
  const position = positions.find((p) => p.id === entry.position_id);
  if (!position) return 0;
  return entry.hours * hourlyEquivalentRate(position);
}

/** Sum of every actual-cost ledger entry's amount — total Direct Job Cost actually spent to date, across all categories and cost types. */
export function totalActualDjc(actualCosts: ActualCostRow[]): number {
  return actualCosts.reduce((sum, r) => sum + r.amount, 0);
}

/** Sum of every actual-hours ledger entry's calculated cost — total Indirect Job Cost actually spent to date, across all positions. */
export function totalActualIjc(actualHours: ActualHoursRow[], positions: PositionRow[]): number {
  return actualHours.reduce((sum, r) => sum + actualHoursCost(r, positions), 0);
}

/** Actual DJC spend, rolled up per category then per cost type — e.g. result["<catId>"].labour. Categories with no entries simply don't appear as a key. */
export function actualDjcByCategory(actualCosts: ActualCostRow[]): Record<string, Record<CostType, number>> {
  const out: Record<string, Record<CostType, number>> = {};
  for (const r of actualCosts) {
    if (!r.category_id) continue;
    if (!out[r.category_id]) out[r.category_id] = { labour: 0, plant: 0, material: 0, subcontract: 0 };
    out[r.category_id][r.cost_type] += r.amount;
  }
  return out;
}

/** Earned Value of one line item: its full budgeted total × how complete it is (0-100%). This is the per-line-item granularity chosen for this app's Earned Value tracking. */
export function lineItemEarnedValue(rates: RateItemRow[], item: LineItemRow): number {
  // Clamped: an item can't earn more than its budget, or less than nothing, whatever was typed or imported.
  const pct = Math.min(100, Math.max(0, finiteOr(item.percent_complete, 0)));
  return itemLineTotal(rates, item) * (pct / 100);
}

/** Total Earned Value (EV) across every line item — see lineItemEarnedValue. This is the direct-cost-only EV figure to compare against the Programme tab's Planned Value (PV) and the Actuals tab's Actual Cost (AC) for CV/SV/CPI/SPI. */
export function totalEarnedValue(rates: RateItemRow[], items: LineItemRow[]): number {
  return items.reduce((sum, it) => sum + lineItemEarnedValue(rates, it), 0);
}
