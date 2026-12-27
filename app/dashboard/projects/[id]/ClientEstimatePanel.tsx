"use client";

import DeleteButton from "@/lib/DeleteButton";
import { createClient } from "@/lib/supabase/client";
import type { CashflowYear, ClientSettings, EstimateStage, ProjectRow, TenderEntry } from "@/lib/types";
import {
  ESTIMATE_STAGES,
  RISK_SIMULATION_ITERATIONS,
  effectiveClientSettings,
  type ClientEstimate,
} from "@/lib/calc";
import { formatMoney } from "@/lib/units";

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const pct = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 10) / 10}%`;

/**
 * The client (owner) view of an estimate: base estimate, P50/P90
 * contingency from the risk simulation, current and outturn cost across a
 * yearly cash flow, the estimate stage's typical accuracy, and a comparison
 * of tenders received against the pre-tender estimate.
 */
export default function ClientEstimatePanel({
  project,
  setProject,
  est,
  riskCount,
  currency,
}: {
  project: ProjectRow;
  setProject: (updater: (p: ProjectRow) => ProjectRow) => void;
  est: ClientEstimate;
  riskCount: number;
  currency: string;
}) {
  const supabase = createClient();
  const us = currency === "USD";
  const settings: ClientSettings = effectiveClientSettings(project.client_settings, project.project_date, currency);
  const cashflow: CashflowYear[] = settings.cashflow || [];
  const rate = settings.escalationRatePct ?? 0;
  const tenders: TenderEntry[] = settings.tenders || [];
  const stage = project.estimate_stage || null;
  const stageInfo = stage ? ESTIMATE_STAGES[stage] : null;
  const money = (n: number) => formatMoney(n, currency);
  const shareTotal = cashflow.reduce((s, r) => s + Math.max(0, r.share || 0), 0);

  function updateSettings(next: ClientSettings, persist = true) {
    setProject((p) => ({ ...p, client_settings: next }));
    if (persist) supabase.from("projects").update({ client_settings: next }).eq("id", project.id).then(() => {});
  }
  function persistSettings() {
    supabase.from("projects").update({ client_settings: settings }).eq("id", project.id).then(() => {});
  }
  function setStage(v: EstimateStage | null) {
    setProject((p) => ({ ...p, estimate_stage: v }));
    supabase.from("projects").update({ estimate_stage: v }).eq("id", project.id).then(() => {});
  }
  function setCashflow(rows: CashflowYear[], persist = false) {
    updateSettings({ ...settings, cashflow: rows }, persist);
  }
  function setTenders(rows: TenderEntry[], persist = false) {
    updateSettings({ ...settings, tenders: rows }, persist);
  }

  // Per-year escalation, from the same analysis clientEstimate() used for the totals.
  const esc = est.escalation;
  const yearRows = cashflow.map((r, i) => {
    const row = esc.rows[i];
    const f = row?.factor ?? 1;
    const w = row?.weight ?? 0;
    return { ...r, factor: f, years: row?.years ?? 0, p50: est.currentP50 * w * f, p90: est.currentP90 * w * f };
  });
  const rowIssues = (i: number) => esc.issues.filter((x) => x.row === i);
  const generalIssues = esc.issues.filter((x) => x.row === undefined && !/^Shares add up/.test(x.message));

  const lowest = tenders.filter((t) => t.price > 0).reduce<TenderEntry | null>((m, t) => (!m || t.price < m.price ? t : m), null);

  async function exportXlsx() {
    const XLSX = await import("xlsx");
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const rows: (string | number)[][] = [
      [project.name],
      [`Client estimate${stageInfo ? ` — ${us ? stageInfo.usLabel : stageInfo.label} (AACE ${stageInfo.aaceClass})` : ""}`],
      [`${project.client || ""}${project.location ? ` · ${project.location}` : ""} · ${project.project_date}`],
      [`All figures ${currency}, excluding tax.`],
      [],
      ["", "P50", "P90"],
      ["Expected construction cost (pre-tender estimate)", r2(est.construction), r2(est.construction)],
      ["Client's costs", r2(est.clientCosts), r2(est.clientCosts)],
      ["Base estimate", r2(est.base), r2(est.base)],
      ["Contingency (risk simulation)", r2(est.contP50), r2(est.contP90)],
      ["Current cost", r2(est.currentP50), r2(est.currentP90)],
      [`Escalation (${rate}% a year)`, r2(est.outturnP50 - est.currentP50), r2(est.outturnP90 - est.currentP90)],
      ["Outturn cost", r2(est.outturnP50), r2(est.outturnP90)],
      [],
      [`Cash flow (outturn), escalated from ${project.project_date || "the start of the first year"}`, "Share", "Years from estimate date", "Escalation factor", "P50", "P90"],
      ...yearRows.map((y) => [y.label, `${y.share}%`, Math.round(y.years * 100) / 100, Math.round(y.factor * 10000) / 10000, r2(y.p50), r2(y.p90)]),
      ...esc.issues.map((x) => [`${x.level === "error" ? "Error" : "Check"}: ${x.message}`]),
    ];
    if (tenders.length) {
      rows.push([], ["Tender comparison", "Price (ex tax)", "vs pre-tender estimate", "%"]);
      for (const t of tenders) {
        const diff = t.price - est.construction;
        rows.push([t.name, r2(t.price), r2(diff), est.construction ? `${Math.round((diff / est.construction) * 1000) / 10}%` : ""]);
      }
    }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 48 }, { wch: 18 }, { wch: 22 }, { wch: 18 }, { wch: 18 }];
    for (const addr of Object.keys(ws)) {
      if (!addr.startsWith("!") && typeof ws[addr].v === "number" && ws[addr].v > 100) ws[addr].z = "#,##0";
    }
    XLSX.utils.book_append_sheet(wb, ws, "Client estimate");
    XLSX.writeFile(wb, `${project.name.replace(/[^a-z0-9]+/gi, "_")}_client_estimate.xlsx`);
  }

  return (
    <>
      <div className="kpi-row">
        <div className="kpi"><div className="label">Base estimate</div><div className="value">{money(est.base)}</div><div className="sub">Construction + client&apos;s costs</div></div>
        <div className="kpi"><div className="label">P50 current</div><div className="value">{money(est.currentP50)}</div><div className="sub">50% chance of not being exceeded</div></div>
        <div className="kpi"><div className="label">P90 current</div><div className="value">{money(est.currentP90)}</div><div className="sub">90% chance of not being exceeded</div></div>
        <div className="kpi"><div className="label">P90 outturn</div><div className="value">{money(est.outturnP90)}</div><div className="sub">Escalated over the cash flow</div></div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Estimate stage</h3>
          <span className="hint">Sets the typical accuracy range (AACE estimate classes)</span>
        </div>
        <div className="card" style={{ padding: "16px 22px" }}>
          <div style={{ display: "flex", gap: 18, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="field" style={{ minWidth: 240 }}>
              <label htmlFor="estimate_stage">Stage</label>
              <select
                id="estimate_stage"
                value={stage || ""}
                onChange={(e) => setStage((e.target.value || null) as EstimateStage | null)}
              >
                <option value="">Not set</option>
                {(Object.keys(ESTIMATE_STAGES) as EstimateStage[]).map((k) => (
                  <option key={k} value={k}>
                    {us ? ESTIMATE_STAGES[k].usLabel : ESTIMATE_STAGES[k].label} ({ESTIMATE_STAGES[k].aaceClass})
                  </option>
                ))}
              </select>
            </div>
            {stageInfo && (
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                <div>{stageInfo.note}.</div>
                <div>
                  Typical accuracy: <b>{stageInfo.low[0]}% to {stageInfo.low[1]}%</b> low,{" "}
                  <b>+{stageInfo.high[0]}% to +{stageInfo.high[1]}%</b> high — on the P50 current cost, roughly{" "}
                  <b className="mono">{money(est.currentP50 * (1 + stageInfo.low[1] / 100))}</b> to{" "}
                  <b className="mono">{money(est.currentP50 * (1 + stageInfo.high[1] / 100))}</b> at the outer bounds.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Client estimate</h3>
          <span className="hint">Excluding tax · contingency from {RISK_SIMULATION_ITERATIONS.toLocaleString()} simulated outcomes of the risk register</span>
        </div>
        <div className="card rate-table-wrap" style={{ padding: "6px 22px" }}>
          <table className="markup-table">
            <thead>
              <tr>
                <th className="label-cell"></th>
                <th className="num">P50</th>
                <th className="num">P90</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="label-cell">
                  Expected construction cost
                  <div style={{ fontSize: 12, color: "var(--ink-faint)", fontWeight: 400 }}>
                    Pre-tender estimate: direct {money(est.direct)} + preliminaries {money(est.prelim)} + contractor&apos;s overhead &amp; margin {money(est.overhead + est.margin)}
                  </div>
                </td>
                <td className="num mono">{money(est.construction)}</td>
                <td className="num mono">{money(est.construction)}</td>
              </tr>
              <tr>
                <td className="label-cell">
                  Client&apos;s costs
                  <div style={{ fontSize: 12, color: "var(--ink-faint)", fontWeight: 400 }}>Project management, design, investigations, approvals (Client Cost below)</div>
                </td>
                <td className="num mono">{money(est.clientCosts)}</td>
                <td className="num mono">{money(est.clientCosts)}</td>
              </tr>
              <tr style={{ fontWeight: 600 }}>
                <td className="label-cell">Base estimate</td>
                <td className="num mono">{money(est.base)}</td>
                <td className="num mono">{money(est.base)}</td>
              </tr>
              <tr>
                <td className="label-cell">
                  Contingency
                  <div style={{ fontSize: 12, color: "var(--ink-faint)", fontWeight: 400 }}>From {riskCount} risks in the register</div>
                </td>
                <td className="num mono">{money(est.contP50)}</td>
                <td className="num mono">{money(est.contP90)}</td>
              </tr>
              <tr className="grand-total-row">
                <td className="label-cell">Current cost (today&apos;s dollars)</td>
                <td className="num">{money(est.currentP50)}</td>
                <td className="num">{money(est.currentP90)}</td>
              </tr>
              <tr>
                <td className="label-cell">
                  Escalation to outturn
                  <div style={{ fontSize: 12, color: "var(--ink-faint)", fontWeight: 400 }}>{rate}% a year over the cash flow below</div>
                </td>
                <td className="num mono">{money(est.outturnP50 - est.currentP50)}</td>
                <td className="num mono">{money(est.outturnP90 - est.currentP90)}</td>
              </tr>
              <tr className="grand-total-row">
                <td className="label-cell">Outturn cost</td>
                <td className="num">{money(est.outturnP50)}</td>
                <td className="num">{money(est.outturnP90)}</td>
              </tr>
            </tbody>
          </table>
          {riskCount === 0 && (
            <p className="hint" style={{ margin: "10px 0" }}>
              Contingency is zero because the risk register is empty. Add risks on the Risk &amp; Location tab to get P50 and P90 figures.
            </p>
          )}
        </div>
        <p style={{ fontSize: 12, color: "var(--ink-faint)", marginTop: 8 }}>
          The expected construction cost leaves out the contractor-side risk and contingency lines, so risk is only counted once: in the
          P50/P90 contingency. P50 is the cost with a 50% chance of not being exceeded; P90 has a 90% chance.
        </p>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Cash flow &amp; escalation</h3>
          <span className="hint">
            Each year&apos;s spend is escalated from the estimate date ({project.project_date || "not set"}) to the middle of that year&apos;s spend
          </span>
        </div>
        <div className="card" style={{ padding: "16px 22px" }}>
          <div className="field" style={{ maxWidth: 260, marginBottom: 12 }}>
            <label htmlFor="esc_rate">Escalation rate (% a year)</label>
            <input
              id="esc_rate"
              type="number"
              className="mono"
              step="0.1"
              value={rate}
              onChange={(e) => updateSettings({ ...settings, escalationRatePct: parseFloat(e.target.value) || 0 }, false)}
              onBlur={persistSettings}
            />
            <div className="hint" style={{ marginTop: 4 }}>
              {us
                ? "Use your agency's construction cost index forecast."
                : "Use your agency's published escalation rates, e.g. per the Cost Estimation Guidance Note 4."}
            </div>
          </div>
          <div className="rate-table-wrap">
            <table className="markup-table">
              <thead>
                <tr>
                  <th className="label-cell">{currency === "AUD" || currency === "NZD" ? "Financial year" : "Year"}</th>
                  <th className="num">Share of spend</th>
                  <th className="num" title="Years from the estimate date to the middle of this year's spend">Years</th>
                  <th className="num">Escalation factor</th>
                  <th className="num">P50 outturn</th>
                  <th className="num">P90 outturn</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {yearRows.map((y, i) => (
                  <tr key={i}>
                    <td className="label-cell">
                      <input
                        type="text"
                        value={y.label}
                        style={{ width: 110, ...(rowIssues(i).some((x) => x.level === "error") ? { borderColor: "var(--danger)" } : {}) }}
                        aria-invalid={rowIssues(i).some((x) => x.level === "error") || undefined}
                        onChange={(e) => setCashflow(cashflow.map((r, j) => (j === i ? { ...r, label: e.target.value } : r)))}
                        onBlur={persistSettings}
                      />
                      {rowIssues(i).map((x, k) => (
                        <div key={k} className="hint" style={{ color: x.level === "error" ? "var(--danger)" : "var(--warning)", maxWidth: 260, whiteSpace: "normal" }}>
                          {x.message}
                        </div>
                      ))}
                    </td>
                    <td className="num">
                      <span className="input-suffix">
                        <input
                          type="number"
                          className="mono"
                          step="1"
                          min={0}
                          value={y.share}
                          style={{ width: 70 }}
                          onChange={(e) => setCashflow(cashflow.map((r, j) => (j === i ? { ...r, share: parseFloat(e.target.value) || 0 } : r)))}
                          onBlur={persistSettings}
                        />
                        <span aria-hidden="true">%</span>
                      </span>
                    </td>
                    <td className="num mono">{esc.method === "dates" ? y.years.toFixed(2) : "≈" + y.years.toFixed(1)}</td>
                    <td className="num mono">{y.factor.toFixed(3)}</td>
                    <td className="num mono">{money(y.p50)}</td>
                    <td className="num mono">{money(y.p90)}</td>
                    <td className="num">
                      {cashflow.length > 1 && (
                        <DeleteButton title="Remove year" message={<>Remove <b>{y.label}</b> from the cash flow?</>} confirmLabel="Remove" onConfirm={() => setCashflow(cashflow.filter((_, j) => j !== i), true)} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
            <button
              className="btn btn-sm"
              onClick={() => {
                const last = cashflow[cashflow.length - 1]?.label || "";
                const m = last.match(/^(\d{4})(?:[–-](\d{2}))?$/);
                const label = m ? (m[2] ? `${+m[1] + 1}–${String((+m[1] + 2) % 100).padStart(2, "0")}` : String(+m[1] + 1)) : `Year ${cashflow.length + 1}`;
                setCashflow([...cashflow, { label, share: 0 }], true);
              }}
            >
              + Add year
            </button>
            {Math.round(shareTotal) !== 100 && (
              <span className="hint" style={{ color: "var(--warning)" }}>
                Shares add up to {Math.round(shareTotal * 10) / 10}% — they&apos;re scaled to 100%, but check they&apos;re right.
              </span>
            )}
          </div>
          {(generalIssues.length > 0 || esc.method === "row_order") && (
            <div className="note" role="alert" style={{ marginTop: 12 }}>
              <span>⚠</span>
              <span>
                {esc.method === "row_order" && (
                  <>
                    <b>Escalation is approximate.</b> At least one year label couldn&apos;t be read, so years are timed by their
                    order in the list, starting from the estimate date.{" "}
                  </>
                )}
                {generalIssues.map((x) => x.message).join(" ")}
              </span>
            </div>
          )}
          <div className="hint" style={{ marginTop: 8 }}>
            Write years as 2027–28 (Australian financial year, July–June) or 2027 (calendar year). Years can be skipped.
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Tender comparison</h3>
          <span className="hint">Prices received, against the pre-tender estimate of {money(est.construction)} (ex tax)</span>
        </div>
        <div className="card" style={{ padding: "16px 22px" }}>
          <div className="rate-table-wrap">
            <table className="markup-table">
              <thead>
                <tr>
                  <th className="label-cell">{us ? "Bidder" : "Tenderer"}</th>
                  <th className="num">Price (ex tax)</th>
                  <th className="num">Difference</th>
                  <th className="num">%</th>
                  <th className="label-cell">Notes</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tenders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No {us ? "bids" : "tenders"} entered yet. Add them when they come in to see how they compare with your estimate.
                    </td>
                  </tr>
                )}
                {tenders.map((t, i) => {
                  const diff = t.price - est.construction;
                  const p = est.construction ? (diff / est.construction) * 100 : 0;
                  const flag = t.price > 0 && Math.abs(p) > 10;
                  return (
                    <tr key={t.id} style={lowest && lowest.id === t.id ? { background: "var(--accent-soft)" } : undefined}>
                      <td className="label-cell">
                        <input
                          type="text"
                          value={t.name}
                          style={{ width: "100%" }}
                          onChange={(e) => setTenders(tenders.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                          onBlur={persistSettings}
                        />
                      </td>
                      <td className="num">
                        <input
                          type="number"
                          className="mono"
                          step="1000"
                          value={t.price || ""}
                          style={{ width: 130 }}
                          onChange={(e) => setTenders(tenders.map((x, j) => (j === i ? { ...x, price: parseFloat(e.target.value) || 0 } : x)))}
                          onBlur={persistSettings}
                        />
                      </td>
                      <td className="num mono">{t.price ? money(diff) : "—"}</td>
                      <td className="num mono" style={flag ? { color: "var(--warning)", fontWeight: 600 } : undefined}>
                        {t.price ? pct(p) : "—"}
                      </td>
                      <td className="label-cell">
                        <input
                          type="text"
                          value={t.notes || ""}
                          placeholder={lowest && lowest.id === t.id ? "Lowest" : ""}
                          style={{ width: "100%" }}
                          onChange={(e) => setTenders(tenders.map((x, j) => (j === i ? { ...x, notes: e.target.value } : x)))}
                          onBlur={persistSettings}
                        />
                      </td>
                      <td className="num">
                        <DeleteButton title="Remove tender" message={<>Remove the tender from <b>{t.name || "this tenderer"}</b>?</>} confirmLabel="Remove" onConfirm={() => setTenders(tenders.filter((_, j) => j !== i), true)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
            <button
              className="btn btn-sm"
              onClick={() => setTenders([...tenders, { id: newId(), name: `${us ? "Bidder" : "Tenderer"} ${String.fromCharCode(65 + tenders.length)}`, price: 0 }], true)}
            >
              + Add {us ? "bid" : "tender"}
            </button>
            <span className="hint">
              Differences over 10% are highlighted. A big gap usually means a scope, quantity or pricing difference worth checking
              before award.
            </span>
          </div>
        </div>
      </div>

      <div className="section no-print" style={{ display: "flex", gap: 10 }}>
        <button className="btn" onClick={exportXlsx}>
          Export client estimate (Excel)
        </button>
      </div>
    </>
  );
}
