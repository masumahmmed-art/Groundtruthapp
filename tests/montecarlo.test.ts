// Audit round 2, §3: Monte Carlo verification of simulateRiskRange at 8,000 iterations.
//
// Percentile convention (unchanged): sort the N totals ascending and take zero-based index
// round(p × (N − 1)), no interpolation.
//
// Tolerances for continuous distributions are 4 standard errors at N = 8,000:
//   mean:        4 × σ / √N
//   percentile:  4 × √(q(1−q)/N) ÷ f(x_q)   (f = density at the true quantile)
// With a fixed seed the results are deterministic, so these either always pass or always fail;
// the tolerance documents how close the simulation is expected to be, not test flakiness.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RISK_SIMULATION_ITERATIONS, percentileOfSorted, simulateRiskRange, simulateRiskTotals, totalRiskAllowance } from "../lib/calc.ts";

const N = 8000;
function risk(over: Record<string, unknown> = {}) {
  return { id: "r", project_id: "p", category: "other", description: "", probability: 50, impact: 1000, impact_min: null, impact_max: null, ...over } as any;
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const within = (a: number, b: number, tol: number, msg: string) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs theoretical ${b} (±${tol.toFixed(3)})`);

test("§3 the app runs 8,000 iterations", () => {
  assert.equal(RISK_SIMULATION_ITERATIONS, N);
  assert.equal(simulateRiskTotals([risk()]).length, N);
});

test("§3 zero risks: every figure is 0", () => {
  assert.deepEqual(simulateRiskRange([]), { low: 0, p50: 0, expected: 0, high: 0 });
});

test("§3 0% probability never occurs; 100% always occurs at its fixed impact", () => {
  assert.deepEqual(simulateRiskRange([risk({ probability: 0, impact: 5000 })]), { low: 0, p50: 0, expected: 0, high: 0 });
  assert.deepEqual(simulateRiskRange([risk({ probability: 100, impact: 5000 })]), { low: 5000, p50: 5000, expected: 5000, high: 5000 });
});

test("§3 one fixed risk (30%, $1,000): P10 = P50 = 0, P90 = $1,000, expected $300 ≠ median", () => {
  const r = simulateRiskRange([risk({ probability: 30, impact: 1000 })]);
  assert.deepEqual(r, { low: 0, p50: 0, expected: 300, high: 1000 });
  const totals = simulateRiskTotals([risk({ probability: 30, impact: 1000 })]);
  const hitRate = totals.filter((t) => t > 0).length / N;
  within(hitRate, 0.3, 4 * Math.sqrt((0.3 * 0.7) / N), "occurrence rate");
});

test("§3 ten independent risks (50%, $100 each): exact binomial percentiles", () => {
  // Total = 100 × Binomial(10, 0.5). CDF: P(≤2)=0.055, P(≤3)=0.172, P(≤4)=0.377, P(≤5)=0.623, P(≤6)=0.828, P(≤7)=0.945.
  const reg = Array.from({ length: 10 }, (_, i) => risk({ id: `r${i}`, probability: 50, impact: 100 }));
  const r = simulateRiskRange(reg);
  assert.equal(r.low, 300);
  assert.equal(r.p50, 500);
  assert.equal(r.high, 700);
  assert.equal(r.expected, 500);
  within(mean(simulateRiskTotals(reg)), 500, 4 * Math.sqrt(10 * 0.25 * 100 * 100) / Math.sqrt(N), "mean");
});

test("§3 two independent fixed risks: percentiles from the exact distribution, mean distinct from median", () => {
  // A: 40% × $45,000. B: 20% × $300,000. Outcomes: 0 (0.48), 45k (0.32), 300k (0.12), 345k (0.08).
  // CDF: 0.48, 0.80, 0.92, 1.00 → P10 = 0, P50 = 45,000, P90 = 300,000. Mean = 18,000 + 60,000 = 78,000.
  const reg = [risk({ id: "a", probability: 40, impact: 45000 }), risk({ id: "b", probability: 20, impact: 300000 })];
  const r = simulateRiskRange(reg);
  assert.equal(r.low, 0);
  assert.equal(r.p50, 45000);
  assert.equal(r.high, 300000);
  assert.equal(r.expected, 78000);
  assert.notEqual(r.expected, r.p50);
  const sd = Math.sqrt(0.4 * 0.6 * 45000 ** 2 + 0.2 * 0.8 * 300000 ** 2);
  within(mean(simulateRiskTotals(reg)), 78000, (4 * sd) / Math.sqrt(N), "mean");
});

test("§3 triangular(0, 0, 100) at 100%: percentiles and mean match theory", () => {
  // CDF F(x) = 1 − (1 − x/100)², quantile x_q = 100(1 − √(1 − q)), density f(x) = 2(1 − x/100)/100.
  // Mean = 100/3, variance = 100²/18.
  const reg = [risk({ probability: 100, impact_min: 0, impact: 0, impact_max: 100 })];
  const r = simulateRiskRange(reg);
  const q = (p: number) => 100 * (1 - Math.sqrt(1 - p));
  const f = (x: number) => (2 * (1 - x / 100)) / 100;
  const tol = (p: number) => (4 * Math.sqrt((p * (1 - p)) / N)) / f(q(p));
  within(r.low, q(0.1), tol(0.1), "P10");
  within(r.p50, q(0.5), tol(0.5), "P50");
  within(r.high, q(0.9), tol(0.9), "P90");
  assert.equal(r.expected, 100 / 3);
  within(mean(simulateRiskTotals(reg)), 100 / 3, (4 * Math.sqrt(10000 / 18)) / Math.sqrt(N), "mean");
});

test("§3 symmetric triangular(100, 200, 300) at 100%: median and mean both 200", () => {
  const reg = [risk({ probability: 100, impact_min: 100, impact: 200, impact_max: 300 })];
  const r = simulateRiskRange(reg);
  // Density at the mode = 2/(300−100) = 0.01.
  within(r.p50, 200, (4 * Math.sqrt(0.25 / N)) / 0.01, "P50");
  assert.equal(r.expected, 200);
  // Variance = (a² + b² + c² − ab − ac − bc)/18 = 20000/18.
  within(mean(simulateRiskTotals(reg)), 200, (4 * Math.sqrt(20000 / 18)) / Math.sqrt(N), "mean");
});

test("§3 triangular with probability: expected = probability × triangular mean", () => {
  const reg = [risk({ probability: 25, impact_min: 50000, impact: 55000, impact_max: 60000 })];
  assert.equal(totalRiskAllowance(reg), 0.25 * 55000);
  const sd = Math.sqrt(0.25 * (55000 ** 2 + (50000 ** 2 + 55000 ** 2 + 60000 ** 2 - 50000 * 55000 - 50000 * 60000 - 55000 * 60000) / 18) - (0.25 * 55000) ** 2);
  within(mean(simulateRiskTotals(reg)), 0.25 * 55000, (4 * sd) / Math.sqrt(N), "mean");
});

test("§3 invalid impact ranges are left out; invalid iteration counts are refused", () => {
  const good = risk({ probability: 50, impact: 1000 });
  assert.deepEqual(simulateRiskRange([good, risk({ impact_min: 200, impact: 150, impact_max: 100 })]), simulateRiskRange([good]));
  for (const n of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => simulateRiskRange([good], n), RangeError, String(n));
});

test("§3 the seed is fixed: identical results on every run", () => {
  const reg = [risk({ id: "a", probability: 35, impact: 12000 }), risk({ id: "b", probability: 70, impact_min: 1000, impact: 4000, impact_max: 15000 })];
  assert.deepEqual(simulateRiskTotals(reg), simulateRiskTotals(reg));
  assert.deepEqual(simulateRiskRange(reg), simulateRiskRange(reg));
});

test("§3 percentile convention: index round(p × (N − 1)) of the sorted totals", () => {
  const sorted = Array.from({ length: N }, (_, i) => i);
  assert.equal(percentileOfSorted(sorted, 0.1), 800); // round(799.9)
  assert.equal(percentileOfSorted(sorted, 0.5), 4000); // round(3999.5)
  assert.equal(percentileOfSorted(sorted, 0.9), 7199); // round(7199.1)
  const reg = [risk({ probability: 60, impact_min: 0, impact: 500, impact_max: 2000 })];
  const totals = simulateRiskTotals(reg);
  const r = simulateRiskRange(reg);
  assert.equal(r.low, totals[800]);
  assert.equal(r.p50, totals[4000]);
  assert.equal(r.high, totals[7199]);
});

test("§3 P10 ≤ P50 ≤ P90 across 200 generated registers", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 200; k++) {
    const reg = Array.from({ length: 1 + Math.floor(rnd() * 8) }, (_, i) => {
      const lo = Math.round(rnd() * 50000);
      const hi = lo + Math.round(rnd() * 100000);
      const ranged = rnd() < 0.5;
      return risk({ id: `r${i}`, probability: Math.round(rnd() * 100), impact: ranged ? lo + Math.round(rnd() * (hi - lo)) : hi, impact_min: ranged ? lo : null, impact_max: ranged ? hi : null });
    });
    const r = simulateRiskRange(reg, 2000);
    assert.ok(r.low <= r.p50 && r.p50 <= r.high, JSON.stringify(r));
    assert.ok(r.low >= 0);
  }
});
