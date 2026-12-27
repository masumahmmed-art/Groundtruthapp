// Audit round 2, §2: risk impact validation.
// The register models cost-increasing risks only (no opportunity type exists in the app, the
// user guide or the data), so negative impacts are input errors. Invalid risks are reported and
// left out of every total — never clamped or zeroed silently.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidRisk, riskAllowance, riskIssues, simulateRiskRange, totalRiskAllowance, validateRisk } from "../lib/calc.ts";

function risk(over: Record<string, unknown> = {}) {
  return { id: "r", project_id: "p", category: "other", description: "", probability: 50, impact: 1000, impact_min: null, impact_max: null, ...over } as any;
}
const has = (r: any, re: RegExp) => validateRisk(r).some((m) => re.test(m));

test("§2 valid risks: fixed impact, full range, zero impact, 0% and 100%", () => {
  for (const r of [risk(), risk({ impact: 0 }), risk({ probability: 0 }), risk({ probability: 100 }), risk({ impact_min: 500, impact: 1000, impact_max: 2000 }), risk({ impact_min: 1000, impact: 1000, impact_max: 1000 })]) {
    assert.deepEqual(validateRisk(r), [], JSON.stringify(r));
  }
});

test("§2 negative impact, min or max is rejected", () => {
  assert.ok(has(risk({ impact: -1 }), /can't be negative/));
  assert.ok(has(risk({ impact_min: -10, impact: 0, impact_max: 10 }), /Min can't be negative/));
  assert.ok(has(risk({ impact_min: 0, impact: 0, impact_max: -10 }), /Max can't be negative/));
});

test("§2 invalid probability is rejected", () => {
  assert.ok(has(risk({ probability: -0.1 }), /between 0 and 100/));
  assert.ok(has(risk({ probability: 100.1 }), /between 0 and 100/));
  assert.ok(has(risk({ probability: NaN }), /Enter a probability/));
  assert.ok(has(risk({ probability: null }), /Enter a probability/));
});

test("§2 non-finite financial inputs are rejected", () => {
  assert.ok(has(risk({ impact: NaN }), /Enter the likely cost impact/));
  assert.ok(has(risk({ impact: Infinity }), /Enter the likely cost impact/));
  assert.ok(has(risk({ impact_min: NaN, impact_max: 10 }), /Min must be a number/));
  assert.ok(has(risk({ impact_min: 0, impact_max: Infinity }), /Max must be a number/));
});

test("§2 min ≤ likely ≤ max is required, and one-sided ranges are rejected", () => {
  assert.ok(has(risk({ impact_min: 3300, impact: 45000, impact_max: 9000 }), /between Min and Max/));
  assert.ok(has(risk({ impact_min: 50000, impact: 0, impact_max: 60000 }), /between Min and Max/));
  assert.ok(has(risk({ impact_min: 200, impact: 150, impact_max: 100 }), /Min must not be more than Max/));
  assert.ok(has(risk({ impact_min: 100 }), /both Min and Max/));
  assert.ok(has(risk({ impact_max: 100 }), /both Min and Max/));
});

test("§2 an invalid risk has no allowance and is left out of totals and the simulation", () => {
  const good = risk({ probability: 40, impact: 1000 });
  const bad = risk({ probability: 40, impact: -1000 });
  assert.equal(riskAllowance(bad), null);
  assert.equal(isValidRisk(bad), false);
  assert.equal(totalRiskAllowance([good, bad]), 400);
  assert.deepEqual(simulateRiskRange([good, bad]), simulateRiskRange([good]));
  const issues = riskIssues([good, bad]);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].risk, bad);
});

test("§2 the likely impact is no longer clamped into the range", () => {
  // Before round 2, likely 45,000 with range 3,300–9,000 was silently treated as 9,000.
  const r = risk({ probability: 40, impact_min: 3300, impact: 45000, impact_max: 9000 });
  assert.equal(riskAllowance(r), null);
  assert.equal(totalRiskAllowance([r]), 0);
});
