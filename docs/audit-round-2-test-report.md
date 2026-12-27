# Ground Truth Estimator: audit round 2 test report

**Date:** 27 December 2026
**Scope:** Sections 1–3 of the round 2 brief: escalation, risk impact validation and Monte Carlo verification. The brief supplied was cut off at the heading of section 4.
**How to reproduce:** `npm test` (Node 22 or later). It needs no database or network.

## Summary

| Item | Result |
|---|---|
| §1 Escalation from the estimate date | Fixed. It now uses `project_date` and the actual dates of each year. |
| §2 Negative / invalid risk impacts | Fixed. Invalid risks are rejected, shown to the user and left out of all totals. A database check is written but **not applied** (see §2.4). |
| §3 Monte Carlo verification | Verified at 8,000 iterations. Every check is within the stated tolerance. The percentile convention is unchanged and now documented. |
| Automated tests | 50 tests, 50 pass. They were run under the Brisbane, Sydney, Auckland, Los Angeles and UTC time zones. |
| Typecheck / production build | Pass / pass |

All results below come from actually running the code. None are estimated.

---

## §1 Escalation (lib/calc.ts)

### 1.1 Root cause
Round 1 placed each cash-flow year by the year in its label, but always treated the **first row** as the estimate year. If spending started later than the estimate date, too little escalation was applied.

### 1.2 Fix
There is a new function, `analyseEscalation(settings, projectDate)`. `escalationFactor()`, `escalationYearFactors()` and `clientEstimate()` all use it.

- **Baseline:** `ProjectRow.project_date`, read as a local calendar day.
- **Each row's period** is read from its label:
  - `2027–28`, `2027-28`, `2027/28` or `2027–2028` is an Australian financial year (1 Jul 2027 – 30 Jun 2028).
  - `FY2028` or `FY28` is the financial year ending 30 Jun 2028.
  - `2027` is a calendar year.
- **Years of escalation** = days from the estimate date to the midpoint of that row's spend ÷ 365.2425. If the estimate date falls inside a period, the midpoint is that of the part still to come.
- **Factor** = Σ (share × (1 + rate)^years).
- **Gaps and zero-share years** are handled because every row is placed by its own dates, not its position in the list.
- **Nothing is silently reinterpreted.** Every problem is returned as an issue, shown against the row in the Client estimate panel and written into the Excel export:

| Situation | Level | Behaviour |
|---|---|---|
| Label isn't a recognisable year (e.g. "Year 5") | Error | The cash flow is timed by row order from the estimate date, and the screen says the escalation is approximate |
| Period ends before the estimate date | Error | That row isn't escalated, and isn't de-escalated either |
| No valid estimate date | Error | Escalation is measured from the start of the first period |
| Invalid rate (non-number, or −100% or lower) | Error | Treated as 0% |
| No year has any share | Error | Factor 1 |
| Years out of order or overlapping | Warning | Each row is still timed by its own dates |
| Shares don't add to 100% | Warning | Scaled pro rata, as before |
| Negative or blank share | Warning | Counted as 0% |

- **Data compatibility:** no change to stored data. `clientEstimate()` takes `projectDate` as a new optional last parameter.
- **The legacy helper** `cashflowYearOffsets()` is kept and is used only for the row-order fallback.

### 1.3 Results

| Check | Expected | Actual |
|---|---|---|
| Brief example: estimate 1 Jul 2027, 100% in FY 2029–30, $1,000,000 at 4% | ≈ $1,103,020 (1.04^2.5) | **$1,103,067**. Years = 2.5011 by day count (913.5 days ÷ 365.2425). The difference is 0.004% |
| Old result for the same input | $1,019,804 | No longer produced |
| Calendar year 2029, estimate 1 Jan 2027 | 2.5 years, midpoint 2 Jul 2029 | 2.501 years, 2 Jul 2029 |
| Estimate 1 Jul 2026, FY 26–27 / 27–28 / 28–29 at 30/50/20, 3% | Original formula, within day-count rounding | Within ±0.0001 |

### 1.4 Impact on live data
Only **one** project in production uses client mode. It is dated 20 Dec 2026, at 4%, with FY 2026–27 / 27–28 / 28–29 at 15 / 55 / 30.

- Before, the years were 0.5, 1.5 and 2.5, because the estimate date was assumed to be the start of FY 2026–27.
- Now they are 0.264, 1.029 and 2.030.
- The escalation factor goes from 1.06720 to 1.04909. That makes its outturn **1.70% lower**.
- The new figure is the correct one for those labels: less than half of FY 2026–27 is left after the estimate date.

---

## §2 Risk impact validation

### 2.1 Does the app intend to support negative impacts (opportunities)?
**No.** The evidence:

- The register has no opportunity type, and all ten risk categories are cost threats.
- The user guide never describes opportunities.
- No saved risk in production has ever had a negative impact, min or max (0 of 90 risks).

Negative figures are therefore treated as input errors. If opportunities are wanted later, they should be added as a separate, explicit type.

### 2.2 Root cause
In round 1, invalid inputs were made "safe" by clamping or zeroing them. Probability was clamped to 0–100, non-numbers became 0, and a likely value outside Min–Max was moved to the nearest end. That kept the totals finite but changed the user's figures without telling them.

### 2.3 Fix
**Calculations (lib/calc.ts)**

- New functions: `validateRisk()`, `isValidRisk()` and `riskIssues()`.
- A risk is valid only if all of these hold:
  - probability is a number from 0 to 100
  - the likely impact is a number ≥ 0
  - Min and Max are both blank or both filled
  - Min and Max are each a number ≥ 0
  - Min ≤ likely ≤ Max
- Invalid risks are **left out** of `riskAllowance()` (which returns `null`), `totalRiskAllowance()`, `simulateRiskRange()` and everything built on them. They are never clamped.

**User interface**

- **Risk tab:**
  - A banner gives the number of excluded risks, and each invalid row shows its problem underneath.
  - The allowance cell shows "—" for an invalid risk.
  - The number boxes now have `min=0`.
  - Blank entries are no longer turned into 0.
- **What gets saved:**
  - A figure that can't be stored (not a number, negative, or probability over 100) is **not saved**, and the row says so.
  - A row whose figures are fine individually but don't fit together (likely outside Min–Max) is saved, flagged and left out of the totals. This means editing Min, likely and Max one at a time never loses work.
- **Summary tab:** a notice appears when any risk is excluded.

### 2.4 Server and database
Risks are written straight from the browser to Supabase, so the only server-side enforcement point is the database.

- `supabase/migrations/014_risk_impact_checks.sql` adds checks that impact, Min and Max are each ≥ 0 and finite. Probability 0–100 is already enforced in production.
- **It has not been applied.** It needs a backup and the owner's approval, consistent with the owner's decision not to apply migration 013.
- Rules that span several fields (Min ≤ likely ≤ Max, both-or-neither) are deliberately not in the database. Rows pass through those states mid-edit.

### 2.5 Existing data affected
Two risks in one project (the "Riverbend Estate" sample) have a likely impact outside their Min–Max:

- likely 0, range 50,000–60,000
- likely 45,000, range 3,300–9,000

Round 1 silently moved each likely value to the nearest end of its range. These two risks are now excluded and flagged on the Risk tab until they're corrected.

---

## §3 Monte Carlo verification (simulateRiskRange, 8,000 iterations)

**Model:**
- Each valid risk occurs independently with its stated probability.
- When it occurs, its cost is the fixed impact, or a draw from a triangular(Min, likely, Max) distribution.
- The random seed is fixed (mulberry32, seed 20240611), so results are repeatable.

**Percentile convention (unchanged):**
- Sort the N totals and take the value at zero-based index round(p × (N − 1)), with no interpolation.
- For N = 8,000: P10 = index 800, P50 = index 4,000, P90 = index 7,199.
- It is now documented in the code and exposed as `percentileOfSorted()`.

**"Expected"** is the deterministic mean (Σ probability × mean impact). It is separate from the median.

**Tolerances:** 4 standard errors at N = 8,000.
- Mean: 4σ/√N.
- Percentile: 4·√(q(1−q)/N) ÷ f(x_q), where f is the density at the true quantile.

| Case | Theoretical | Simulated | Tolerance | Result |
|---|---|---|---|---|
| Zero risks | all 0 | all 0 | exact | Pass |
| 0% probability, $5,000 | all 0 | all 0 | exact | Pass |
| 100% probability, fixed $5,000 | all 5,000 | all 5,000 | exact | Pass |
| One risk 30% × $1,000: P10 / P50 / P90 / expected | 0 / 0 / 1,000 / 300 | 0 / 0 / 1,000 / 300 | exact | Pass |
| Same risk: occurrence rate | 0.3000 | 0.3025 | ±0.0205 | Pass |
| 10 risks × 50% × $100 (binomial): P10 / P50 / P90 | 300 / 500 / 700 | 300 / 500 / 700 | exact | Pass |
| Same: mean | 500 | 499.88 | ±7.07 | Pass |
| A 40% × $45k plus B 20% × $300k: P10 / P50 / P90 | 0 / 45,000 / 300,000 | 0 / 45,000 / 300,000 | exact | Pass |
| Same: mean (≠ median) | 78,000 | 78,791 | ±5,456 | Pass |
| Triangular(0, 0, 100) at 100%: P10 | 5.132 | 5.076 | ±0.707 | Pass |
| Same: P50 | 29.289 | 29.588 | ±1.581 | Pass |
| Same: P90 | 68.377 | 69.421 | ±2.121 | Pass |
| Same: mean | 33.333 | 33.536 | ±1.054 | Pass |
| Triangular(100, 200, 300): P50 / mean | 200 / 200 | 200.42 / 200.27 | ±2.24 / ±1.49 | Pass |
| 25% × triangular(50k, 55k, 60k): mean | 13,750 | 14,113 | ±1,066 | Pass |
| Invalid range in the register | excluded | identical to the register without it | exact | Pass |
| Iterations 0, −1, 1.5, NaN, ∞ | rejected | RangeError | n/a | Pass |
| Same register run twice | identical | identical | exact | Pass |
| P10 ≤ P50 ≤ P90 over 200 generated registers | always | always | n/a | Pass |

**Unchanged for valid registers:** 300 randomly generated valid registers were run through both the previous version (main before this change) and the new one. P10, P50, P90 and expected were identical in all 300. Results change only where a register contains invalid risks.

---

## Files changed
- `lib/calc.ts`: escalation analysis, risk validation, simulation split into `simulateRiskTotals()` and `percentileOfSorted()`, plus documentation.
- `app/dashboard/projects/[id]/ClientEstimatePanel.tsx`: years column, per-row issues, approximate-method notice, the estimate date in the heading and the Excel export.
- `app/dashboard/projects/[id]/RiskTab.tsx`: per-row validation, the excluded-risk banner, and no more silent zeroing or saving of figures that can't be stored.
- `app/dashboard/projects/[id]/SummaryTab.tsx`: the excluded-risk notice, and passes the estimate date.
- `app/dashboard/projects/[id]/EstimatorClient.tsx` and `app/dashboard/page.tsx`: pass the estimate date to `clientEstimate()`.
- `tests/escalation.test.ts`, `tests/risk.test.ts`, `tests/montecarlo.test.ts`: new. `tests/calc.test.ts`: round 1 tests updated to the revised rules.
- `supabase/migrations/014_risk_impact_checks.sql`: new, **not applied**.

## Open items
- Section 4 onward of the brief wasn't received.
- Migration 014 (and 013) await the owner's decision.
- The two sample-project risks in §2.5 need their figures corrected.
