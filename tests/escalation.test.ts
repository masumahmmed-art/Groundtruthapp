// Audit round 2, §1: escalation measured from the estimate date (ProjectRow.project_date).
//
// Method under test (lib/calc.ts analyseEscalation):
//   years  = days from the estimate date to the midpoint of each row's spend ÷ 365.2425
//   factor = (1 + rate) ^ years, weighted by each row's share of spend
// The midpoint is the middle of the period the label names, or of the part of it after the
// estimate date if the estimate date falls inside it.
//
// Tolerances: a whole financial or calendar year is 365 or 366 days, so "2.5 years" by day
// count is 2.4997–2.5011 years. At 3–4% a year that moves a factor by under 0.00005, so
// factor checks use ±0.0001 and dollar checks ±0.01% of the amount.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyseEscalation,
  clientEstimate,
  escalationFactor,
  parseCashflowLabel,
  simulateRiskRange,
} from "../lib/calc.ts";

const near = (a: number, b: number, eps: number, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b} (±${eps})`);
const ymd = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);

test("§1 brief example: estimate 2027, spend in 2029, $1,000,000 at 4% ≈ $1,103,020", () => {
  const s = { escalationRatePct: 4, cashflow: [{ label: "2029–30", share: 100 }] };
  const a = analyseEscalation(s, "2027-07-01");
  assert.equal(a.method, "dates");
  assert.deepEqual(a.issues, []);
  near(a.rows[0].years, 2.5, 0.002, "years");
  const outturn = 1_000_000 * a.factor;
  near(outturn, 1_103_020, 1_103_020 * 0.0001, "outturn");
  // The defect being fixed: the old method gave 1.04^0.5 (~$1,019,804) because it took the first row as the estimate year.
  assert.ok(outturn - 1_019_804 > 83_000);
});

test("§1 calendar-year cash flow is timed by calendar dates", () => {
  const a = analyseEscalation({ escalationRatePct: 4, cashflow: [{ label: "2029", share: 100 }] }, "2027-01-01");
  near(a.rows[0].years, 2.5, 0.002);
  assert.equal(ymd(a.rows[0].midpoint), "2029-07-02");
  assert.equal(a.rows[0].period?.kind, "calendar_year");
});

test("§1 Australian financial years run 1 July – 30 June, in every accepted spelling", () => {
  for (const label of ["2027–28", "2027-28", "2027/28", "2027–2028", "FY2028", "FY28", "fy 2028"]) {
    const p = parseCashflowLabel(label);
    assert.ok(p, label);
    assert.equal(p!.kind, "financial_year", label);
    assert.equal(ymd(p!.start), "2027-07-01", label);
    assert.equal(ymd(p!.end), "2028-06-30", label);
  }
  const century = parseCashflowLabel("2099–00");
  assert.equal(ymd(century!.end), "2100-06-30");
});

test("§1 labels that aren't a recognisable year are refused, not guessed", () => {
  for (const label of ["Year 1", "2027–29", "27–28", "Stage 2", "", "20277", "2027 onwards", "1850"]) {
    assert.equal(parseCashflowLabel(label), null, label);
  }
  const a = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2027–28", share: 50 }, { label: "Year 2", share: 50 }] }, "2027-07-01");
  assert.equal(a.method, "row_order");
  assert.ok(a.issues.some((i) => i.level === "error" && i.row === 1 && /isn't a year/.test(i.message)));
});

test("§1 estimate date inside the first year: only the remaining part of that year is timed", () => {
  // The one live client-mode project: dated 20 Dec 2026, 4%, FY 2026–27 / 27–28 / 28–29 at 15/55/30.
  const s = { escalationRatePct: 4, cashflow: [{ label: "2026–27", share: 15 }, { label: "2027–28", share: 55 }, { label: "2028–29", share: 30 }] };
  const a = analyseEscalation(s, "2026-12-20");
  // 20 Dec 2026 – 30 Jun 2027 is 193 days, so its midpoint is 96.5 days out.
  near(a.rows[0].years, 96.5 / 365.2425, 1e-9);
  // FY 2027–28 starts 193 days after the estimate date and is 366 days long (includes 29 Feb 2028).
  near(a.rows[1].years, (193 + 183) / 365.2425, 1e-9);
  near(a.rows[2].years, (193 + 366 + 182.5) / 365.2425, 1e-9);
  const expected = 0.15 * 1.04 ** a.rows[0].years + 0.55 * 1.04 ** a.rows[1].years + 0.3 * 1.04 ** a.rows[2].years;
  near(a.factor, expected, 1e-12);
});

test("§1 missing years (gaps) and zero-spend years are placed by their own dates", () => {
  const s = { escalationRatePct: 5, cashflow: [{ label: "2027–28", share: 40 }, { label: "2028–29", share: 0 }, { label: "2031–32", share: 60 }] };
  const a = analyseEscalation(s, "2027-07-01");
  assert.deepEqual(a.issues, []);
  near(a.rows[2].years, 4.5, 0.002);
  near(a.factor, 0.4 * 1.05 ** a.rows[0].years + 0.6 * 1.05 ** a.rows[2].years, 1e-12);
  assert.equal(a.rows[1].weight, 0);
});

test("§1 years out of order or overlapping are reported", () => {
  const a = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2028–29", share: 50 }, { label: "2027–28", share: 50 }] }, "2027-07-01");
  assert.ok(a.issues.some((i) => i.level === "warning" && i.row === 1 && /comes before/.test(i.message)));
  const b = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2027–28", share: 50 }, { label: "2028", share: 50 }] }, "2027-07-01");
  assert.ok(b.issues.some((i) => /overlaps/.test(i.message)));
  // Each row is still timed by its own dates.
  near(a.rows[0].years, 1.5, 0.002);
  near(a.rows[1].years, 0.5, 0.002);
});

test("§1 shares that don't add to 100% are reported and scaled pro rata; negative shares count as 0", () => {
  const a = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2027", share: 30 }, { label: "2028", share: 30 }] }, "2027-01-01");
  assert.ok(a.issues.some((i) => /add up to 60%/.test(i.message)));
  near(a.rows[0].weight, 0.5, 1e-12);
  const b = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2027", share: -20 }, { label: "2028", share: 100 }] }, "2027-01-01");
  assert.ok(b.issues.some((i) => i.row === 0 && /can't be negative/.test(i.message)));
  assert.equal(b.rows[0].weight, 0);
  const c = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2027", share: 0 }] }, "2027-01-01");
  assert.equal(c.factor, 1);
  assert.ok(c.issues.some((i) => i.level === "error" && /No year has a share/.test(i.message)));
});

test("§1 a year that ends before the estimate date is reported and not escalated (or de-escalated)", () => {
  const a = analyseEscalation({ escalationRatePct: 4, cashflow: [{ label: "2025–26", share: 20 }, { label: "2027–28", share: 80 }] }, "2027-01-15");
  assert.ok(a.issues.some((i) => i.level === "error" && i.row === 0 && /ends before the estimate date/.test(i.message)));
  assert.equal(a.rows[0].factor, 1);
  assert.ok(a.rows[1].factor > 1);
});

test("§1 no estimate date: measured from the start of the first year, and reported", () => {
  const a = analyseEscalation({ escalationRatePct: 3, cashflow: [{ label: "2029–30", share: 100 }] }, "");
  assert.equal(ymd(a.baseline), "2029-07-01");
  near(a.rows[0].years, 0.5, 0.002);
  assert.ok(a.issues.some((i) => i.level === "error" && /no valid estimate date/.test(i.message)));
});

test("§1 an invalid escalation rate is reported and not applied", () => {
  for (const rate of [NaN, -100, -150, Infinity]) {
    const a = analyseEscalation({ escalationRatePct: rate, cashflow: [{ label: "2029", share: 100 }] }, "2027-01-01");
    assert.equal(a.factor, 1, String(rate));
    assert.ok(a.issues.some((i) => /rate isn't a valid/.test(i.message)), String(rate));
  }
  // A modest negative rate (falling prices) is allowed.
  assert.ok(escalationFactor({ escalationRatePct: -2, cashflow: [{ label: "2029", share: 100 }] }, "2027-01-01") < 1);
});

test("§1 clientEstimate applies the date-based factor to P50 and P90", () => {
  const rates = [{ id: "lab", name: "Labour", kind: "labour", unit: "hr", rate: 100 }] as any;
  const items = [{ id: "i", category_id: "c", description: "Work", unit: "hr", qty: 10000, labour: [{ ref: "lab", perUnit: 1 }], plant: [], material: [], subcontract: [], rate_mode: "buildup", flat_rate: 0 }] as any;
  const markups = { preliminaries: 0, contingency: 0, overhead: 0, margin: 0, principalCost: 0, gst: 0 } as any;
  const settings = { escalationRatePct: 4, cashflow: [{ label: "2029–30", share: 100 }] };
  const est = clientEstimate(rates, items, markups, simulateRiskRange([]), settings, "2027-07-01");
  near(est.base, 1_000_000, 1e-6);
  near(est.outturnP50, 1_103_020, 110, "P50 outturn");
  near(est.outturnP90, est.currentP90 * est.escalationFactor, 1e-6);
  assert.equal(est.escalation.method, "dates");
});
