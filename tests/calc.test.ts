// Regression tests for the calculation fixes from the December 2026 audit.
// Run with: npm test   (Node's built-in test runner; no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cashFlowSchedule,
  cashflowYearOffsets,
  categoryDurationDays,
  categoryWindow,
  directTotal,
  escalationFactor,
  escalationYearFactors,
  lineItemEarnedValue,
  missingRateRefs,
  parseLocalDate,
  plannedValueSchedule,
  programmeWindow,
  riskAllowance,
  simulateRiskRange,
  totalRiskAllowance,
} from "../lib/calc.ts";
import { measurementValue } from "../lib/takeoff.ts";

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

// ---- fixtures -------------------------------------------------------------
const rates = [
  { id: "lab", name: "Labourer", kind: "labour", unit: "hr", rate: 80 },
  { id: "mat", name: "Concrete", kind: "material", unit: "m3", rate: 250 },
];
function item(over: Record<string, unknown> = {}) {
  return {
    id: "i1", category_id: "c1", description: "Item", unit: "m3", qty: 10,
    labour: [{ ref: "lab", perUnit: 1 }], plant: [], material: [{ ref: "mat", perUnit: 1 }], subcontract: [],
    rate_mode: "buildup", flat_rate: 0, percent_complete: 0, ...over,
  } as any;
}
function risk(over: Record<string, unknown> = {}) {
  return { id: "r", project_id: "p", category: "other", description: "", probability: 50, impact: 1000, impact_min: null, impact_max: null, ...over } as any;
}
function cat(id: string, start: string | null, end: string | null) {
  return { id, project_id: "p", name: id, color: "#000", sort_order: 0, planned_start: start, planned_end: end } as any;
}

// ---- CAL-06 / F-01: cash flow in whole cents --------------------------------
test("CAL-06 F-01: 100 over 3 months is 33.33 + 33.33 + 33.34", () => {
  const rows = cashFlowSchedule(100, 3, "2027-03-01");
  assert.deepEqual(rows.map((r) => r.amount), [33.33, 33.33, 33.34]);
  assert.equal(rows[2].cumulative, 100);
  assert.equal(rows[2].cumulativePct, 100);
});
test("CAL-06: months always add back to the total to the cent", () => {
  for (const [total, n] of [[1234567.89, 7], [0.05, 4], [999.99, 12], [-500, 3], [0, 5]] as const) {
    const rows = cashFlowSchedule(total, n, "2027-01-15");
    const cents = rows.reduce((s, r) => s + Math.round(r.amount * 100), 0);
    assert.equal(cents, Math.round(total * 100), `total ${total} over ${n}`);
    assert.equal(rows.length, n);
  }
});
test("CAL-06: bad month counts fall back to one month", () => {
  assert.equal(cashFlowSchedule(100, 0, "2027-01-01").length, 1);
  assert.equal(cashFlowSchedule(100, NaN, "2027-01-01").length, 1);
});

// ---- CAL-09: dates are calendar days, not UTC instants ----------------------
test("CAL-09: YYYY-MM-DD is read as that local calendar day", () => {
  const d = parseLocalDate("2027-03-01")!;
  assert.equal(d.getFullYear(), 2027);
  assert.equal(d.getMonth(), 2);
  assert.equal(d.getDate(), 1);
  // The first cash-flow month is March whatever the time zone (run under several TZ values).
  assert.match(cashFlowSchedule(100, 2, "2027-03-01")[0].label, /Mar/);
});
test("CAL-09: impossible or empty dates are rejected", () => {
  assert.equal(parseLocalDate("2027-02-30"), null);
  assert.equal(parseLocalDate("2027-13-01"), null);
  assert.equal(parseLocalDate(""), null);
  assert.equal(parseLocalDate(null), null);
  assert.equal(parseLocalDate("not a date"), null);
});
test("CAL-09: duration counts calendar days across a daylight-saving change", () => {
  // Sydney/Brisbane differ on DST; US changes in March. Either way it's 10 days inclusive.
  assert.equal(categoryDurationDays(cat("a", "2027-04-01", "2027-04-10")), 10);
  assert.equal(categoryDurationDays(cat("a", "2027-03-10", "2027-03-19")), 10);
  assert.equal(categoryDurationDays(cat("a", "2027-10-01", "2027-10-01")), 1);
  assert.equal(categoryDurationDays(cat("a", "2027-10-05", "2027-10-01")), null);
});

// ---- CAL-02 / S-01: risk simulation input checks ---------------------------
test("CAL-02 S-01: zero or invalid iteration counts are rejected", () => {
  assert.throws(() => simulateRiskRange([risk()], 0), RangeError);
  assert.throws(() => simulateRiskRange([risk()], -5), RangeError);
  assert.throws(() => simulateRiskRange([risk()], 1.5), RangeError);
  assert.throws(() => simulateRiskRange([risk()], NaN), RangeError);
  assert.doesNotThrow(() => simulateRiskRange([risk()], 1));
});
test("CAL-02 (revised in round 2): invalid probability or impact excludes the risk instead of clamping it", () => {
  // Round 2 §2: out-of-range or non-finite inputs are rejected and reported, not clamped or zeroed.
  for (const bad of [risk({ probability: 150 }), risk({ probability: -10 }), risk({ impact: NaN })]) {
    assert.deepEqual(simulateRiskRange([bad], 500), { low: 0, p50: 0, expected: 0, high: 0 });
    assert.equal(riskAllowance(bad), null);
  }
});
test("CAL-02/07: results are repeatable and ordered P10 ≤ P50 ≤ P90", () => {
  const reg = [
    risk({ probability: 40, impact: 45000 }),
    risk({ probability: 10, impact: 300000 }),
    risk({ probability: 70, impact: 20000, impact_min: 10000, impact_max: 60000 }),
  ];
  const a = simulateRiskRange(reg);
  const b = simulateRiskRange(reg);
  assert.deepEqual(a, b);
  assert.ok(a.low <= a.p50 && a.p50 <= a.high);
  // "expected" is the deterministic mean, not a simulated value.
  near(a.expected, totalRiskAllowance(reg));
  near(a.expected, 0.4 * 45000 + 0.1 * 300000 + 0.7 * ((10000 + 20000 + 60000) / 3), 1e-6);
});

// ---- CAL-04 / E-01: percent complete clamped --------------------------------
test("CAL-04 E-01: 150% complete earns the full budget, no more", () => {
  const budget = 10 * (80 + 250);
  assert.equal(lineItemEarnedValue(rates as any, item({ percent_complete: 150 })), budget);
  assert.equal(lineItemEarnedValue(rates as any, item({ percent_complete: -20 })), 0);
  assert.equal(lineItemEarnedValue(rates as any, item({ percent_complete: 50 })), budget / 2);
  assert.equal(lineItemEarnedValue(rates as any, item({ percent_complete: undefined })), 0);
});

// ---- CAL-03: missing rate references are reported --------------------------
test("CAL-03: a deleted rate is costed at 0 and reported", () => {
  const items = [item({ id: "ok" }), item({ id: "bad", labour: [{ ref: "gone", perUnit: 2 }] }), item({ id: "flat", rate_mode: "flat", labour: [{ ref: "gone", perUnit: 1 }] })];
  const found = missingRateRefs(rates as any, items);
  assert.deepEqual(found.map((f) => [f.item.id, f.refs]), [["bad", ["gone"]]]);
});

// ---- CAL-01: escalation timed by actual year ---------------------------------
// Round 2 measures escalation from the estimate date by actual days (see tests/escalation.test.ts).
// These CAL-01 checks use an estimate date at the start of the first year, where the result must
// match the original year-count formula to within day-count rounding (years = days ÷ 365.2425).
test("CAL-01: consecutive years match the original formula when the estimate starts the first year", () => {
  const s = { escalationRatePct: 3, cashflow: [{ label: "2026–27", share: 30 }, { label: "2027–28", share: 50 }, { label: "2028–29", share: 20 }] };
  const old = 0.3 * 1.03 ** 0.5 + 0.5 * 1.03 ** 1.5 + 0.2 * 1.03 ** 2.5;
  near(escalationFactor(s, "2026-07-01"), old, 1e-4);
});
test("CAL-01: a skipped year is escalated for the right number of years", () => {
  const s = { escalationRatePct: 3, cashflow: [{ label: "2027–28", share: 50 }, { label: "2029–30", share: 50 }] };
  assert.deepEqual(cashflowYearOffsets(s.cashflow), [0, 2]);
  near(escalationFactor(s, "2027-07-01"), 0.5 * 1.03 ** 0.5 + 0.5 * 1.03 ** 2.5, 1e-4);
});
test("CAL-01: a zero-share year still keeps the later years in place", () => {
  const s = { escalationRatePct: 5, cashflow: [{ label: "2027", share: 40 }, { label: "2028", share: 0 }, { label: "2029", share: 60 }] };
  near(escalationFactor(s, "2027-01-01"), 0.4 * 1.05 ** 0.5 + 0.6 * 1.05 ** 2.5, 1e-4);
  assert.equal(escalationYearFactors(s, "2027-01-01").length, 3);
});
test("CAL-01: labels without years fall back to listed order (legacy offsets helper)", () => {
  assert.deepEqual(cashflowYearOffsets([{ label: "Year 1", share: 1 }, { label: "Year 2", share: 1 }]), [0, 1]);
  assert.deepEqual(cashflowYearOffsets([{ label: "2029", share: 1 }, { label: "2027", share: 1 }]), [0, 1]);
  assert.equal(escalationFactor({ escalationRatePct: 0, cashflow: [{ label: "2027", share: 100 }] }), 1);
});

// ---- CAL-05 / CAL-10: planned value --------------------------------------------
test("CAL-05: a credit (negative) category is included in planned value", () => {
  const items = [item({ id: "a", category_id: "c1", qty: 10 }), item({ id: "b", category_id: "c2", rate_mode: "flat", flat_rate: -100, qty: 10 })];
  const cats = [cat("c1", "2027-01-01", "2027-03-31"), cat("c2", "2027-02-01", "2027-02-28")];
  const pv = plannedValueSchedule(rates as any, items, cats);
  near(pv[pv.length - 1].cumulative, directTotal(rates as any, items), 1e-6);
});
test("CAL-10: an end date before the start date is not treated as scheduled", () => {
  const bad = cat("c1", "2027-05-01", "2027-03-01");
  assert.equal(categoryWindow(bad), null);
  assert.equal(programmeWindow([bad]), null);
  const w = programmeWindow([bad, cat("c2", "2027-01-01", "2027-02-01")])!;
  assert.equal(w.start.getMonth(), 0);
  assert.equal(w.end.getMonth(), 1);
});

// ---- TAK-03: unfinished shapes measure nothing ----------------------------------
test("TAK-03: a length needs 2 points and an area needs 3", () => {
  assert.equal(measurementValue("length", [{ x: 0, y: 0 }], 10), 0);
  assert.equal(measurementValue("area", [{ x: 0, y: 0 }, { x: 10, y: 0 }], 10), 0);
  assert.equal(measurementValue("area", [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], 1), 100);
});
