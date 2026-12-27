"use client";

import HowItWorks from "@/lib/HowItWorks";
import DeleteButton from "@/lib/DeleteButton";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  CategoryRow,
  ClientCostCategory,
  ClientCostItem,
  LineItemRow,
  Markups,
  PreliminaryCategory,
  PreliminaryItem,
  ProjectRow,
  RateItemRow,
  RiskItemRow,
} from "@/lib/types";
import {
  categoryTotal,
  cashFlowSchedule,
  costTypeTotals,
  fullBuildup,
  preliminaryItemTotal,
  preliminariesBuildupTotal,
  clientCostItemTotal,
  clientCostBuildupTotal,
  simulateRiskRange,
  riskIssues,
  clientEstimate,
  effectiveClientSettings,
  RISK_SIMULATION_ITERATIONS,
  PRELIMINARY_CATEGORY_LABELS,
  SITE_STAFF_PRESETS,
  PRELIMINARY_ITEM_PRESETS,
  CLIENT_STAFF_PRESETS,
  CLIENT_COST_ITEM_PRESETS,
  CLIENT_COST_CATEGORY_LABELS,
  type FullBuildup,
  type RiskRange,
} from "@/lib/calc";
import { formatMoney } from "@/lib/units";
import ClientEstimatePanel from "./ClientEstimatePanel";

function newId(prefix: string) {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function SummaryTab({
  project,
  setProject,
  categories,
  items,
  risks,
  rates,
  build,
  currency,
  riskRange: sharedRiskRange,
}: {
  project: ProjectRow;
  setProject: (updater: (p: ProjectRow) => ProjectRow) => void;
  categories: CategoryRow[];
  items: LineItemRow[];
  risks: RiskItemRow[];
  rates: RateItemRow[];
  build: FullBuildup;
  currency: string;
  riskRange?: RiskRange;
}) {
  const supabase = createClient();
  const markups = project.markups as Markups;

  function changeMarkup(key: keyof Markups, value: number) {
    const next = { ...markups, [key]: value };
    setProject((p) => ({ ...p, markups: next }));
  }
  async function persistMarkups() {
    await supabase.from("projects").update({ markups }).eq("id", project.id);
  }

  function setMarkupsAndPersist(next: Markups) {
    setProject((p) => ({ ...p, markups: next }));
    supabase.from("projects").update({ markups: next }).eq("id", project.id);
  }

  // --- Preliminaries build-up (itemised alternative to the flat % above) ---
  const preliminariesMode = markups.preliminariesMode || "percent";
  const preliminaryItems = markups.preliminariesItems || [];
  const durationWeeks = markups.projectDurationWeeks ?? 12;

  function setPreliminariesMode(mode: "percent" | "buildup") {
    setMarkupsAndPersist({ ...markups, preliminariesMode: mode });
  }

  function setDurationWeeks(weeks: number) {
    setMarkupsAndPersist({ ...markups, projectDurationWeeks: weeks });
  }

  function addPreliminaryItem(overrides?: Partial<PreliminaryItem>) {
    const item: PreliminaryItem = {
      id: newId("pre"),
      category: "site_management",
      description: "New preliminaries item",
      type: "fixed",
      rate: 0,
      ...overrides,
    };
    setMarkupsAndPersist({ ...markups, preliminariesItems: [...preliminaryItems, item] });
  }

  // --- Quick-add: on-site overhead & staff (contractor side, preliminaries) ---
  const [quickRole, setQuickRole] = useState("");
  const [quickCustomRole, setQuickCustomRole] = useState("");
  const [quickRate, setQuickRate] = useState("");

  function handleQuickAddStaff() {
    const description = quickRole === "__custom__" ? quickCustomRole.trim() : quickRole;
    if (!description) return;
    addPreliminaryItem({
      category: "site_management",
      description,
      type: "time_related",
      rate: parseFloat(quickRate) || 0,
    });
    setQuickRole("");
    setQuickCustomRole("");
    setQuickRate("");
  }

  // --- Quick-add: insurances, bonds & other preliminaries pay items ---
  const [quickPayIdx, setQuickPayIdx] = useState("");
  const [quickPayRate, setQuickPayRate] = useState("");
  const selectedPayPreset = quickPayIdx !== "" ? PRELIMINARY_ITEM_PRESETS[parseInt(quickPayIdx, 10)] : undefined;

  function handleQuickAddPayItem() {
    if (quickPayIdx === "") return;
    const preset = PRELIMINARY_ITEM_PRESETS[parseInt(quickPayIdx, 10)];
    if (!preset) return;
    addPreliminaryItem({
      category: preset.category,
      description: preset.description,
      type: preset.type,
      rate: parseFloat(quickPayRate) || 0,
    });
    setQuickPayIdx("");
    setQuickPayRate("");
  }

  function updatePreliminaryItem(id: string, patch: Partial<PreliminaryItem>) {
    const next = preliminaryItems.map((it) => (it.id === id ? { ...it, ...patch } : it));
    setProject((p) => ({ ...p, markups: { ...markups, preliminariesItems: next } }));
  }

  function persistPreliminaryItems() {
    supabase.from("projects").update({ markups }).eq("id", project.id);
  }

  function removePreliminaryItem(id: string) {
    const next = preliminaryItems.filter((it) => it.id !== id);
    setMarkupsAndPersist({ ...markups, preliminariesItems: next });
  }

  // --- Client cost build-up (itemised alternative to the flat % principal's/client admin cost) ---
  const clientCostMode = markups.principalCostMode || "percent";
  const clientCostItems = markups.principalCostItems || [];
  const clientCostDurationWeeks = markups.clientCostDurationWeeks ?? markups.projectDurationWeeks ?? 12;

  function setClientCostMode(mode: "percent" | "buildup") {
    setMarkupsAndPersist({ ...markups, principalCostMode: mode });
  }

  function setClientCostDurationWeeks(weeks: number) {
    setMarkupsAndPersist({ ...markups, clientCostDurationWeeks: weeks });
  }

  function addClientCostItem(overrides?: Partial<ClientCostItem>) {
    const item: ClientCostItem = {
      id: newId("cc"),
      category: "project_management",
      description: "New client cost item",
      type: "fixed",
      rate: 0,
      ...overrides,
    };
    setMarkupsAndPersist({ ...markups, principalCostItems: [...clientCostItems, item] });
  }

  // --- Quick-add: client-side project team ---
  const [quickClientRole, setQuickClientRole] = useState("");
  const [quickClientCustomRole, setQuickClientCustomRole] = useState("");
  const [quickClientRate, setQuickClientRate] = useState("");

  function handleQuickAddClientStaff() {
    const description = quickClientRole === "__custom__" ? quickClientCustomRole.trim() : quickClientRole;
    if (!description) return;
    addClientCostItem({
      category: "project_management",
      description,
      type: "time_related",
      rate: parseFloat(quickClientRate) || 0,
    });
    setQuickClientRole("");
    setQuickClientCustomRole("");
    setQuickClientRate("");
  }

  // --- Quick-add: client-side studies, investigations & approvals ---
  const [quickClientPayIdx, setQuickClientPayIdx] = useState("");
  const [quickClientPayRate, setQuickClientPayRate] = useState("");
  const selectedClientPayPreset = quickClientPayIdx !== "" ? CLIENT_COST_ITEM_PRESETS[parseInt(quickClientPayIdx, 10)] : undefined;

  function handleQuickAddClientPayItem() {
    if (quickClientPayIdx === "") return;
    const preset = CLIENT_COST_ITEM_PRESETS[parseInt(quickClientPayIdx, 10)];
    if (!preset) return;
    addClientCostItem({
      category: preset.category,
      description: preset.description,
      type: preset.type,
      rate: parseFloat(quickClientPayRate) || 0,
    });
    setQuickClientPayIdx("");
    setQuickClientPayRate("");
  }

  function updateClientCostItem(id: string, patch: Partial<ClientCostItem>) {
    const next = clientCostItems.map((it) => (it.id === id ? { ...it, ...patch } : it));
    setProject((p) => ({ ...p, markups: { ...markups, principalCostItems: next } }));
  }

  function persistClientCostItems() {
    supabase.from("projects").update({ markups }).eq("id", project.id);
  }

  function removeClientCostItem(id: string) {
    const next = clientCostItems.filter((it) => it.id !== id);
    setMarkupsAndPersist({ ...markups, principalCostItems: next });
  }

  // --- Cash flow ---
  const cashFlowMonths = markups.cashFlowMonths ?? 12;
  function setCashFlowMonths(months: number) {
    setMarkupsAndPersist({ ...markups, cashFlowMonths: months });
  }
  const cashFlowRows = useMemo(
    () => cashFlowSchedule(build.totalProjectCost, cashFlowMonths, project.project_date),
    [build.totalProjectCost, cashFlowMonths, project.project_date]
  );
  const maxMonthlySpend = Math.max(1, ...cashFlowRows.map((r) => r.amount));

  const byType = costTypeTotals(rates, items);
  const catRows = categories
    .map((c) => ({ name: c.name, color: c.color, value: categoryTotal(rates, items, c.id) }))
    .filter((r) => r.value > 0);
  const typeRows = [
    { name: "Labour", color: "var(--cost-labour)", value: byType.labour },
    { name: "Plant", color: "var(--cost-plant)", value: byType.plant },
    { name: "Material", color: "var(--cost-material)", value: byType.material },
    { name: "Subcontract", color: "var(--cost-subcontract)", value: byType.subcontract },
    { name: "Risk, contingency, overhead & margin", color: "var(--cost-markup)", value: build.risk + build.cont + build.overhead + build.margin },
  ].filter((r) => r.value > 0);

  // Risk-adjusted price range: rather than blend every risk's probability
  // into one number, simulate many outcomes of "did each risk happen or
  // not" and read off the 10th/90th percentiles, then re-run the same
  // cost cascade at each end. Recomputed only when the risk register or
  // the cost inputs actually change, not on every render.
  const ownRiskRange = useMemo(() => (sharedRiskRange ? null : simulateRiskRange(risks)), [risks, sharedRiskRange]);
  const riskRange = sharedRiskRange || ownRiskRange!;
  const isClient = project.estimate_mode === "client";
  const est = useMemo(
    () =>
      clientEstimate(
        rates,
        items,
        markups,
        riskRange,
        effectiveClientSettings(project.client_settings, project.project_date, currency),
        project.project_date
      ),
    [rates, items, markups, riskRange, project.client_settings, project.project_date, currency]
  );
  const buildLow = useMemo(
    () => fullBuildup(rates, items, markups, risks, riskRange.low),
    [rates, items, markups, risks, riskRange.low]
  );
  const buildHigh = useMemo(
    () => fullBuildup(rates, items, markups, risks, riskRange.high),
    [rates, items, markups, risks, riskRange.high]
  );

  function directUnitRate(it: LineItemRow): number {
    return it.rate_mode === "flat"
      ? it.flat_rate || 0
      : (it.labour.concat(it.plant, it.material, it.subcontract || []) as any[]).reduce((sum, c) => {
          const r = rates.find((rr) => rr.id === c.ref);
          return sum + (r ? c.perUnit * r.rate : 0);
        }, 0);
  }

  // Tender-ready priced Bill of Quantities as an Excel workbook.
  //   Sheet 1 "Tender BoQ": every item's rate is "all-in" — direct cost
  //     uplifted by the same factor that takes direct cost to the ex-tax
  //     contract price (preliminaries, risk, contingency, overhead, margin
  //     spread pro rata), which is how a priced schedule is normally
  //     submitted. Sums to the subtotal ex tax; tax and contract price below.
  //   Sheet 2 "Cost build-up": direct-cost rates and the full cascade, for
  //     internal review — not for the client.
  async function exportXlsx() {
    const XLSX = await import("xlsx");
    const factor = build.direct > 0 ? build.s3 / build.direct : 1;
    const round2 = (n: number) => Math.round(n * 100) / 100;

    const boq: (string | number)[][] = [
      [project.name],
      ["Priced Bill of Quantities"],
      [`Rates are all-in (${currency}, excluding tax) and include preliminaries, risk, contingency, overhead and margin.`],
      [],
      ["Item", "Description", "Unit", "Quantity", `Rate (${currency})`, `Amount (${currency})`],
    ];
    const internal: (string | number)[][] = [
      [project.name],
      ["Cost build-up (internal, direct cost rates)"],
      [],
      ["Item", "Description", "Unit", "Quantity", `Direct rate (${currency})`, `Direct cost (${currency})`],
    ];

    let boqTotal = 0;
    categories.forEach((cat, ci) => {
      const catItems = items.filter((i) => i.category_id === cat.id);
      if (!catItems.length) return;
      boq.push([`${ci + 1}`, cat.name.toUpperCase()]);
      internal.push([`${ci + 1}`, cat.name.toUpperCase()]);
      let catBoq = 0;
      let catDirect = 0;
      catItems.forEach((it, ii) => {
        const direct = directUnitRate(it);
        const allIn = round2(direct * factor);
        const amount = round2(allIn * (it.qty || 0));
        catBoq += amount;
        catDirect += direct * (it.qty || 0);
        boq.push([`${ci + 1}.${ii + 1}`, it.description, it.unit, it.qty || 0, allIn, amount]);
        internal.push([`${ci + 1}.${ii + 1}`, it.description, it.unit, it.qty || 0, round2(direct), round2(direct * (it.qty || 0))]);
      });
      boqTotal += catBoq;
      boq.push(["", `Subtotal — ${cat.name}`, "", "", "", round2(catBoq)]);
      internal.push(["", `Subtotal — ${cat.name}`, "", "", "", round2(catDirect)]);
      boq.push([]);
      internal.push([]);
    });

    const taxLabel = currency === "AUD" || currency === "NZD" ? "Tax (GST)" : "Tax";
    boq.push(["", "TOTAL (excluding tax)", "", "", "", round2(boqTotal)]);
    boq.push(["", taxLabel, "", "", "", round2(build.gst)]);
    boq.push(["", "CONTRACT PRICE (including tax)", "", "", "", round2(boqTotal + build.gst)]);
    if (Math.abs(boqTotal - build.s3) > 1) {
      boq.push([]);
      boq.push(["", "Note: rates are rounded to the cent, so the total can differ slightly from the estimate summary."]);
    }

    internal.push(["", "Direct cost", "", "", "", round2(build.direct)]);
    internal.push(["", "Preliminaries / indirect job costs", "", "", "", round2(build.prelim)]);
    internal.push(["", "Risk allowance (from register)", "", "", "", round2(build.risk)]);
    internal.push(["", "Contingency", "", "", "", round2(build.cont)]);
    internal.push(["", "Overhead", "", "", "", round2(build.overhead)]);
    internal.push(["", "Margin", "", "", "", round2(build.margin)]);
    internal.push(["", "Subtotal (excluding tax)", "", "", "", round2(build.s3)]);
    internal.push(["", taxLabel, "", "", "", round2(build.gst)]);
    internal.push(["", "Contract price", "", "", "", round2(build.contractPrice)]);

    const wb = XLSX.utils.book_new();
    const widths = [{ wch: 8 }, { wch: 60 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 18 }];
    const ws1 = XLSX.utils.aoa_to_sheet(boq);
    ws1["!cols"] = widths;
    const ws2 = XLSX.utils.aoa_to_sheet(internal);
    ws2["!cols"] = widths;
    for (const ws of [ws1, ws2]) {
      for (const addr of Object.keys(ws)) {
        if (addr.startsWith("!")) continue;
        const col = addr.replace(/[0-9]/g, "");
        if ((col === "E" || col === "F") && typeof ws[addr].v === "number") ws[addr].z = "#,##0.00";
      }
    }
    XLSX.utils.book_append_sheet(wb, ws1, "Tender BoQ");
    XLSX.utils.book_append_sheet(wb, ws2, "Cost build-up");
    XLSX.writeFile(wb, `${project.name.replace(/[^a-z0-9]+/gi, "_")}_BoQ.xlsx`);
  }

  function exportCsv() {
    const header = ["Category", "Description", "Unit", "Quantity", `Unit Rate (${currency})`, `Line Total (${currency})`];
    const rows: string[][] = [];
    categories.forEach((cat) => {
      items.filter((i) => i.category_id === cat.id).forEach((it) => {
        const unitRate = directUnitRate(it);
        rows.push([cat.name, it.description, it.unit, String(it.qty), unitRate.toFixed(2), (unitRate * it.qty).toFixed(2)]);
      });
    });
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9]+/gi, "_")}_line_items.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function StackBar({ rows, total }: { rows: { name: string; color: string; value: number }[]; total: number }) {
    // The bar itself is the at-a-glance view; the per-category legend below it
    // repeats the same info as text and, on a project with many categories,
    // can run to a dozen+ lines — most of the time nobody needs to read every
    // one of those, so it starts collapsed and only takes up space once you
    // actually ask for the breakdown.
    const [open, setOpen] = useState(false);
    if (!rows.length || total <= 0) return <div className="empty">No costs yet — add line items in the Estimate tab.</div>;
    return (
      <>
        <div
          className="stackbar"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen((o) => !o);
            }
          }}
          style={{ cursor: "pointer" }}
        >
          {rows.map((r) => {
            const w = (r.value / total) * 100;
            return (
              <div key={r.name} className="seg" style={{ width: `${w}%`, background: r.color }} title={`${r.name}: ${formatMoney(r.value, currency)}`}>
                {w > 9 && <span>{Math.round(w)}%</span>}
              </div>
            );
          })}
        </div>
        <button type="button" className="btn btn-ghost btn-sm stackbar-toggle" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide breakdown ▲" : `Show breakdown (${rows.length}) ▼`}
        </button>
        {open && (
          <div className="legend">
            {rows.map((r) => (
              <div className="legend-item" key={r.name}>
                <span className="sw" style={{ background: r.color }}></span>
                {r.name} <b>{formatMoney(r.value, currency)}</b>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  // Only the flat-percentage markup fields — NOT all of `keyof Markups`, since
  // that now also includes non-numeric fields (preliminariesMode, preliminariesItems,
  // principalCostMode, principalCostItems, etc.) added for the itemised build-ups,
  // which can't be bound to a numeric <input>.
  type NumericMarkupKey = "preliminaries" | "contingency" | "overhead" | "margin" | "principalCost" | "gst";

  function MarkupRow({ label, value, mkKey }: { label: string; value: number; mkKey?: NumericMarkupKey }) {
    return (
      <tr>
        <td className="label-cell">{label}</td>
        <td className="num" style={{ width: 110 }}>
          {mkKey && (
            <>
              <span className="input-suffix">
                <input
                  type="number" className="mono" step="0.1"
                  value={markups[mkKey]}
                  onChange={(e) => changeMarkup(mkKey, parseFloat(e.target.value) || 0)}
                  onBlur={persistMarkups}
                />
                <span aria-hidden="true">%</span>
              </span>
            </>
          )}
        </td>
        <td className="num" style={{ width: 130, fontWeight: 600 }}>{formatMoney(value, currency)}</td>
      </tr>
    );
  }

  return (
    <div>
      <div className="titleblock">
        <div>
          <h2 style={{ fontSize: 20 }}>{isClient ? "Client Estimate Summary" : "Estimate Summary"}</h2>
          <div className="meta print-only">{project.name} · {project.location}</div>
        </div>
        <div className="stamp">{project.project_date}<br />Prepared by {project.prepared_by || "—"}</div>
      </div>

      {isClient && (
        <ClientEstimatePanel project={project} setProject={setProject} est={est} riskCount={risks.length} currency={currency} />
      )}

      {!isClient && <div className="kpi-row">
        <div className="kpi"><div className="label">Direct cost</div><div className="value">{formatMoney(build.direct, currency)}</div><div className="sub">{items.length} priced line items</div></div>
        <div className="kpi"><div className="label">Risk allowance</div><div className="value">{formatMoney(build.risk, currency)}</div><div className="sub">{risks.length} risks in register</div></div>
        <div className="kpi"><div className="label">Contract price</div><div className="value">{formatMoney(build.contractPrice, currency)}</div><div className="sub">Incl. tax — your tender (bid) price</div></div>
        <div className="kpi"><div className="label">Total project cost</div><div className="value">{formatMoney(build.totalProjectCost, currency)}</div><div className="sub">Incl. client's admin cost</div></div>
      </div>}

      <div className="section">
        <div className="section-head"><h3>Cost by work category</h3><span className="hint">Direct cost only, before markups</span></div>
        <div className="card chart-card"><StackBar rows={catRows} total={build.direct} /></div>
      </div>

      <div className="section">
        <div className="section-head"><h3>Cost by resource type</h3><span className="hint">Across the whole estimate</span></div>
        <div className="card chart-card"><StackBar rows={typeRows} total={typeRows.reduce((s, r) => s + r.value, 0)} /></div>
      </div>

      {riskIssues(risks).length > 0 && (
        <div className="note no-print" role="alert" style={{ marginBottom: 14 }}>
          <span>⚠</span>
          <span>
            <b>
              {riskIssues(risks).length === 1 ? "1 risk is" : `${riskIssues(risks).length} risks are`} left out of the risk
              figures
            </b>{" "}
            because of invalid figures (for example a negative impact, or a likely impact outside its Min–Max). Fix them on
            the Risk tab.
          </span>
        </div>
      )}
      {!isClient && <div className="section">
        <div className="section-head">
          <h3>Risk-adjusted price range</h3>
          <span className="hint">{RISK_SIMULATION_ITERATIONS.toLocaleString()} simulated outcomes of the risk register</span>
        </div>
        <div className="card" style={{ padding: "18px 22px" }}>
          <HowItWorks>
            <p style={{ marginTop: 0, fontSize: 12.5, color: "var(--ink-soft)" }}>
              Each risk in the register either happens, at its stated probability, or it doesn&apos;t — rather than
              blending that into a single number, this simulates many versions of the project and reads off the
              spread. Use it to show a client or tender/bid panel a defensible range, not just one point figure.
            </p>
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
              P10 and P90 are the 10th and 90th percentiles of the simulated outcomes: 1 in 10 came in below P10,
              and 1 in 10 above P90. &ldquo;Expected (mean)&rdquo; is the probability-weighted average of the register
              (probability × impact, added up), not a simulated figure. With a few large but unlikely risks it can sit
              well above the typical (P50) outcome. Risks are treated as independent of each other.
            </p>
          </HowItWorks>
          <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
            <table className="markup-table">
              <thead>
                <tr>
                  <th className="label-cell">Scenario</th>
                  <th className="num">Risk allowance</th>
                  <th className="num">Contract price</th>
                  <th className="num">Total project cost</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="label-cell">Best case (P10)</td>
                  <td className="num mono">{formatMoney(riskRange.low, currency)}</td>
                  <td className="num mono">{formatMoney(buildLow.contractPrice, currency)}</td>
                  <td className="num mono">{formatMoney(buildLow.totalProjectCost, currency)}</td>
                </tr>
                <tr className="grand-total-row">
                  <td className="label-cell">Expected (mean)</td>
                  <td className="num mono">{formatMoney(riskRange.expected, currency)}</td>
                  <td className="num mono">{formatMoney(build.contractPrice, currency)}</td>
                  <td className="num mono">{formatMoney(build.totalProjectCost, currency)}</td>
                </tr>
                <tr>
                  <td className="label-cell">If things go wrong (P90)</td>
                  <td className="num mono">{formatMoney(riskRange.high, currency)}</td>
                  <td className="num mono">{formatMoney(buildHigh.contractPrice, currency)}</td>
                  <td className="num mono">{formatMoney(buildHigh.totalProjectCost, currency)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {risks.length === 0 && (
            <p className="hint" style={{ marginTop: 10 }}>
              Add risks in the Risk &amp; Location tab to see a meaningful range here — with none logged, every
              scenario is the same.
            </p>
          )}
        </div>
      </div>}

      <div className="section">
        <div className="section-head"><h3>Preliminaries / Indirect Job Costs</h3><span className="hint">Called General Conditions in the US</span></div>
        <div className="card" style={{ padding: "14px 22px" }}>
          <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="radio"
                name="prelim-mode"
                checked={preliminariesMode === "percent"}
                onChange={() => setPreliminariesMode("percent")}
              />
              Simple % of direct cost
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="radio"
                name="prelim-mode"
                checked={preliminariesMode === "buildup"}
                onChange={() => setPreliminariesMode("buildup")}
              />
              Itemised build-up
            </label>
          </div>

          {preliminariesMode === "buildup" && (
            <div style={{ marginTop: 14 }}>
              <div className="field" style={{ maxWidth: 220, marginBottom: 14 }}>
                <label>Estimated project duration (weeks)</label>
                <input
                  type="number"
                  className="mono"
                  step="1"
                  min={0}
                  value={durationWeeks}
                  onChange={(e) => setProject((p) => ({ ...p, markups: { ...markups, projectDurationWeeks: parseFloat(e.target.value) || 0 } }))}
                  onBlur={(e) => setDurationWeeks(parseFloat(e.target.value) || 0)}
                />
              </div>
              <HowItWorks>
                <p className="hint" style={{ marginBottom: 10 }}>
                  Fixed items are a one-off cost. Time-related items are a $/week rate multiplied by the duration above —
                  so extending the programme automatically extends items like site supervision or temporary services.
                </p>
              </HowItWorks>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)", padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                  Quick add — on-site overhead &amp; staff
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Role</th>
                      {quickRole === "__custom__" && <th style={{ width: 200 }}>Custom role name</th>}
                      <th style={{ width: 130 }} className="num">$ / week</th>
                      <th style={{ width: 120 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <select value={quickRole} onChange={(e) => setQuickRole(e.target.value)}>
                          <option value="">Select a role…</option>
                          {SITE_STAFF_PRESETS.map((role) => (
                            <option key={role} value={role}>{role}</option>
                          ))}
                          <option value="__custom__">Custom role…</option>
                        </select>
                      </td>
                      {quickRole === "__custom__" && (
                        <td>
                          <input
                            type="text"
                            value={quickCustomRole}
                            onChange={(e) => setQuickCustomRole(e.target.value)}
                            placeholder="e.g. Utilities Coordinator"
                          />
                        </td>
                      )}
                      <td className="num">
                        <input
                          type="number"
                          className="mono"
                          step="0.01"
                          min={0}
                          value={quickRate}
                          onChange={(e) => setQuickRate(e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={handleQuickAddStaff}
                          disabled={!quickRole || (quickRole === "__custom__" && !quickCustomRole.trim())}
                        >
                          + Add to list
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <HowItWorks>
                  <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                    Pick a common role (or type your own), set its weekly rate, and it's added below as a time-related
                    item under Site management &amp; supervision — ready to fine-tune or re-categorise if needed.
                  </p>
                </HowItWorks>
              </div>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)", padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                  Quick add — insurances, bonds &amp; other preliminaries items
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th style={{ width: 130 }} className="num">
                        {selectedPayPreset?.type === "time_related" ? "$ / week" : "$ (one-off)"}
                      </th>
                      <th style={{ width: 120 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <select value={quickPayIdx} onChange={(e) => setQuickPayIdx(e.target.value)}>
                          <option value="">Select an item…</option>
                          {PRELIMINARY_ITEM_PRESETS.map((preset, i) => (
                            <option key={preset.description} value={String(i)}>{preset.description}</option>
                          ))}
                        </select>
                      </td>
                      <td className="num">
                        <input
                          type="number"
                          className="mono"
                          step="0.01"
                          min={0}
                          value={quickPayRate}
                          onChange={(e) => setQuickPayRate(e.target.value)}
                        />
                      </td>
                      <td>
                        <button className="btn btn-sm" onClick={handleQuickAddPayItem} disabled={quickPayIdx === ""}>
                          + Add to list
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <HowItWorks>
                  <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                    Covers insurances, bonds &amp; guarantees, permits, and mobilisation-type pay items — each is added
                    with a sensible default category and Fixed/$-per-week type, which you can still change below like
                    any other row.
                  </p>
                </HowItWorks>
              </div>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th style={{ width: 190 }}>Category</th>
                      <th style={{ width: 130 }}>Type</th>
                      <th className="num" style={{ width: 120 }}>Rate</th>
                      <th className="num" style={{ width: 120 }}>Total</th>
                      <th style={{ width: 40 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {preliminaryItems.length === 0 && (
                      <tr>
                        <td colSpan={6} className="empty">No preliminaries items yet — add one below.</td>
                      </tr>
                    )}
                    {preliminaryItems.map((it) => (
                      <tr key={it.id}>
                        <td>
                          <input
                            type="text"
                            value={it.description}
                            onChange={(e) => updatePreliminaryItem(it.id, { description: e.target.value })}
                            onBlur={persistPreliminaryItems}
                          />
                        </td>
                        <td>
                          <select
                            value={it.category}
                            onChange={(e) => { updatePreliminaryItem(it.id, { category: e.target.value as PreliminaryCategory }); persistPreliminaryItems(); }}
                          >
                            {Object.entries(PRELIMINARY_CATEGORY_LABELS).map(([key, label]) => (
                              <option key={key} value={key}>{label}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            value={it.type}
                            onChange={(e) => { updatePreliminaryItem(it.id, { type: e.target.value as "fixed" | "time_related" }); persistPreliminaryItems(); }}
                          >
                            <option value="fixed">Fixed</option>
                            <option value="time_related">$/week</option>
                          </select>
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            className="mono"
                            step="0.01"
                            value={it.rate}
                            onChange={(e) => updatePreliminaryItem(it.id, { rate: parseFloat(e.target.value) || 0 })}
                            onBlur={persistPreliminaryItems}
                          />
                        </td>
                        <td className="num mono">{formatMoney(preliminaryItemTotal(it, durationWeeks), currency)}</td>
                        <td>
                          <DeleteButton title="Remove item" message={<>Remove <b>{it.description || "this item"}</b>?</>} confirmLabel="Remove" onConfirm={() => removePreliminaryItem(it.id)} />
                        </td>
                      </tr>
                    ))}
                    <tr className="grand-total-row">
                      <td className="label-cell" colSpan={4}>Total preliminaries</td>
                      <td className="num mono">{formatMoney(preliminariesBuildupTotal(preliminaryItems, durationWeeks), currency)}</td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => addPreliminaryItem()}>+ Add item</button>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h3>Client Cost</h3><span className="hint">The client's (Principal's) own project administration — separate from the contractor's price</span></div>
        <div className="card" style={{ padding: "14px 22px" }}>
          <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="radio"
                name="client-cost-mode"
                checked={clientCostMode === "percent"}
                onChange={() => setClientCostMode("percent")}
              />
              {isClient ? "Simple % of construction cost" : "Simple % of contract price"}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="radio"
                name="client-cost-mode"
                checked={clientCostMode === "buildup"}
                onChange={() => setClientCostMode("buildup")}
              />
              Itemised build-up
            </label>
          </div>

          {clientCostMode === "buildup" && (
            <div style={{ marginTop: 14 }}>
              <div className="field" style={{ maxWidth: 260, marginBottom: 14 }}>
                <label>Client administration duration (weeks)</label>
                <input
                  type="number"
                  className="mono"
                  step="1"
                  min={0}
                  value={clientCostDurationWeeks}
                  onChange={(e) => setProject((p) => ({ ...p, markups: { ...markups, clientCostDurationWeeks: parseFloat(e.target.value) || 0 } }))}
                  onBlur={(e) => setClientCostDurationWeeks(parseFloat(e.target.value) || 0)}
                />
              </div>
              <HowItWorks>
                <p className="hint" style={{ marginBottom: 10 }}>
                  Kept separate from the contractor's construction duration above, since the client's own administration
                  usually spans more than just the construction period — concept, design, delivery and finalisation.
                  Fixed items are a one-off cost; time-related items are a $/week rate × this duration.
                </p>
              </HowItWorks>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)", padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                  Quick add — client project team
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Role</th>
                      {quickClientRole === "__custom__" && <th style={{ width: 200 }}>Custom role name</th>}
                      <th style={{ width: 130 }} className="num">$ / week</th>
                      <th style={{ width: 120 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <select value={quickClientRole} onChange={(e) => setQuickClientRole(e.target.value)}>
                          <option value="">Select a role…</option>
                          {CLIENT_STAFF_PRESETS.map((role) => (
                            <option key={role} value={role}>{role}</option>
                          ))}
                          <option value="__custom__">Custom role…</option>
                        </select>
                      </td>
                      {quickClientRole === "__custom__" && (
                        <td>
                          <input
                            type="text"
                            value={quickClientCustomRole}
                            onChange={(e) => setQuickClientCustomRole(e.target.value)}
                            placeholder="e.g. Utilities Coordinator"
                          />
                        </td>
                      )}
                      <td className="num">
                        <input
                          type="number"
                          className="mono"
                          step="0.01"
                          min={0}
                          value={quickClientRate}
                          onChange={(e) => setQuickClientRate(e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={handleQuickAddClientStaff}
                          disabled={!quickClientRole || (quickClientRole === "__custom__" && !quickClientCustomRole.trim())}
                        >
                          + Add to list
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                  Pick a common client-side role (or type your own), set its weekly rate, and it's added below as a
                  time-related item under Project management.
                </p>
              </div>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)", padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                  Quick add — studies, investigations &amp; approvals
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th style={{ width: 130 }} className="num">
                        {selectedClientPayPreset?.type === "time_related" ? "$ / week" : "$ (one-off)"}
                      </th>
                      <th style={{ width: 120 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <select value={quickClientPayIdx} onChange={(e) => setQuickClientPayIdx(e.target.value)}>
                          <option value="">Select an item…</option>
                          {CLIENT_COST_ITEM_PRESETS.map((preset, i) => (
                            <option key={preset.description} value={String(i)}>{preset.description}</option>
                          ))}
                        </select>
                      </td>
                      <td className="num">
                        <input
                          type="number"
                          className="mono"
                          step="0.01"
                          min={0}
                          value={quickClientPayRate}
                          onChange={(e) => setQuickClientPayRate(e.target.value)}
                        />
                      </td>
                      <td>
                        <button className="btn btn-sm" onClick={handleQuickAddClientPayItem} disabled={quickClientPayIdx === ""}>
                          + Add to list
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <HowItWorks>
                  <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
                    Covers approvals, investigations, design and property-acquisition type pay items — each is added
                    with a sensible default category and Fixed/$-per-week type, which you can still change below.
                  </p>
                </HowItWorks>
              </div>

              <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th style={{ width: 190 }}>Category</th>
                      <th style={{ width: 130 }}>Type</th>
                      <th className="num" style={{ width: 120 }}>Rate</th>
                      <th className="num" style={{ width: 120 }}>Total</th>
                      <th style={{ width: 40 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientCostItems.length === 0 && (
                      <tr>
                        <td colSpan={6} className="empty">No client cost items yet — add one below.</td>
                      </tr>
                    )}
                    {clientCostItems.map((it) => (
                      <tr key={it.id}>
                        <td>
                          <input
                            type="text"
                            value={it.description}
                            onChange={(e) => updateClientCostItem(it.id, { description: e.target.value })}
                            onBlur={persistClientCostItems}
                          />
                        </td>
                        <td>
                          <select
                            value={it.category}
                            onChange={(e) => { updateClientCostItem(it.id, { category: e.target.value as ClientCostCategory }); persistClientCostItems(); }}
                          >
                            {Object.entries(CLIENT_COST_CATEGORY_LABELS).map(([key, label]) => (
                              <option key={key} value={key}>{label}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            value={it.type}
                            onChange={(e) => { updateClientCostItem(it.id, { type: e.target.value as "fixed" | "time_related" }); persistClientCostItems(); }}
                          >
                            <option value="fixed">Fixed</option>
                            <option value="time_related">$/week</option>
                          </select>
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            className="mono"
                            step="0.01"
                            value={it.rate}
                            onChange={(e) => updateClientCostItem(it.id, { rate: parseFloat(e.target.value) || 0 })}
                            onBlur={persistClientCostItems}
                          />
                        </td>
                        <td className="num mono">{formatMoney(clientCostItemTotal(it, clientCostDurationWeeks), currency)}</td>
                        <td>
                          <DeleteButton title="Remove item" message={<>Remove <b>{it.description || "this item"}</b>?</>} confirmLabel="Remove" onConfirm={() => removeClientCostItem(it.id)} />
                        </td>
                      </tr>
                    ))}
                    <tr className="grand-total-row">
                      <td className="label-cell" colSpan={4}>Total client cost</td>
                      <td className="num mono">{formatMoney(clientCostBuildupTotal(clientCostItems, clientCostDurationWeeks), currency)}</td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => addClientCostItem()}>+ Add item</button>
            </div>
          )}
        </div>
      </div>

      {!isClient && <div className="section">
        <div className="section-head"><h3>Cash Flow</h3><span className="hint">An even monthly spread of the total project cost, from the project date</span></div>
        <div className="card" style={{ padding: "18px 22px" }}>
          <div className="field" style={{ maxWidth: 220, marginBottom: 14 }}>
            <label>Spread over how many months</label>
            <input
              type="number"
              className="mono"
              step="1"
              min={1}
              value={cashFlowMonths}
              onChange={(e) => setProject((p) => ({ ...p, markups: { ...markups, cashFlowMonths: parseFloat(e.target.value) || 1 } }))}
              onBlur={(e) => setCashFlowMonths(parseFloat(e.target.value) || 1)}
            />
          </div>
          <p className="hint" style={{ marginBottom: 14 }}>
            A straight-line spread, not a shaped construction curve — use it for a first-pass view of roughly how
            much is spent per month, not as a contractual payment schedule.
          </p>
          <div className="card rate-table-wrap" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th></th>
                  <th className="num" style={{ width: 130 }}>Spend</th>
                  <th className="num" style={{ width: 130 }}>Cumulative</th>
                  <th className="num" style={{ width: 70 }}>%</th>
                </tr>
              </thead>
              <tbody>
                {cashFlowRows.map((row) => (
                  <tr key={row.label}>
                    <td className="label-cell">{row.label}</td>
                    <td style={{ minWidth: 120 }}>
                      <div style={{ background: "var(--surface-2)", borderRadius: 4, height: 10, overflow: "hidden" }}>
                        <div
                          style={{
                            width: `${(row.amount / maxMonthlySpend) * 100}%`,
                            height: "100%",
                            background: "var(--blueprint)",
                          }}
                        />
                      </div>
                    </td>
                    <td className="num mono">{formatMoney(row.amount, currency)}</td>
                    <td className="num mono">{formatMoney(row.cumulative, currency)}</td>
                    <td className="num mono">{Math.round(row.cumulativePct)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>}

      <div className="section">
        <div className="section-head"><h3>Cost build-up</h3><span className="hint">Editable percentages — applied in sequence</span></div>
        {isClient ? (
        <div className="card" style={{ padding: "6px 22px" }}>
          <table className="markup-table">
            <tbody>
              <MarkupRow label="Direct cost" value={est.direct} />
              {preliminariesMode === "percent" ? (
                <MarkupRow label="Preliminaries / Indirect Job Costs" value={est.prelim} mkKey="preliminaries" />
              ) : (
                <tr>
                  <td className="label-cell">Preliminaries / Indirect Job Costs <span className="hint">(itemised — edit above)</span></td>
                  <td></td>
                  <td className="num mono" style={{ fontWeight: 600 }}>{formatMoney(est.prelim, currency)}</td>
                </tr>
              )}
              <MarkupRow label="Contractor's overhead (expected)" value={est.overhead} mkKey="overhead" />
              <MarkupRow label="Contractor's margin (expected)" value={est.margin} mkKey="margin" />
              <tr className="grand-total-row"><td className="label-cell">Expected construction cost (ex tax)</td><td></td><td className="num">{formatMoney(est.construction, currency)}</td></tr>
              {clientCostMode === "percent" ? (
                <MarkupRow label="Client's costs" value={est.clientCosts} mkKey="principalCost" />
              ) : (
                <tr>
                  <td className="label-cell">Client&apos;s costs <span className="hint">(itemised — edit above)</span></td>
                  <td></td>
                  <td className="num mono" style={{ fontWeight: 600 }}>{formatMoney(est.clientCosts, currency)}</td>
                </tr>
              )}
              <tr className="grand-total-row"><td className="label-cell">Base estimate</td><td></td><td className="num">{formatMoney(est.base, currency)}</td></tr>
            </tbody>
          </table>
        </div>
        ) : (
        <div className="card" style={{ padding: "6px 22px" }}>
          <table className="markup-table">
            <tbody>
              <MarkupRow label="Direct cost" value={build.direct} />
              {preliminariesMode === "percent" ? (
                <MarkupRow label="Preliminaries / Indirect Job Costs" value={build.prelim} mkKey="preliminaries" />
              ) : (
                <tr>
                  <td className="label-cell">Preliminaries / Indirect Job Costs <span className="hint">(itemised — edit above)</span></td>
                  <td></td>
                  <td className="num mono" style={{ fontWeight: 600 }}>{formatMoney(build.prelim, currency)}</td>
                </tr>
              )}
              <MarkupRow label="Risk allowance (from register)" value={build.risk} />
              <MarkupRow label="Contingency" value={build.cont} mkKey="contingency" />
              <MarkupRow label="Overhead" value={build.overhead} mkKey="overhead" />
              <MarkupRow label="Margin" value={build.margin} mkKey="margin" />
              <tr><td className="label-cell">Subtotal (ex tax)</td><td></td><td className="num mono" style={{ fontWeight: 600 }}>{formatMoney(build.s3, currency)}</td></tr>
              <MarkupRow label="Tax (GST / VAT / Sales tax)" value={build.gst} mkKey="gst" />
              <tr className="grand-total-row"><td className="label-cell">Contract price</td><td></td><td className="num">{formatMoney(build.contractPrice, currency)}</td></tr>
              {clientCostMode === "percent" ? (
                <MarkupRow label="Client's administrative cost" value={build.principalCost} mkKey="principalCost" />
              ) : (
                <tr>
                  <td className="label-cell">Client's administrative cost <span className="hint">(itemised — edit above)</span></td>
                  <td></td>
                  <td className="num mono" style={{ fontWeight: 600 }}>{formatMoney(build.principalCost, currency)}</td>
                </tr>
              )}
              <tr className="grand-total-row"><td className="label-cell">Total project cost</td><td></td><td className="num">{formatMoney(build.totalProjectCost, currency)}</td></tr>
            </tbody>
          </table>
        </div>
        )}
        {isClient ? (
        <p style={{ fontSize: 12, color: "var(--ink-faint)", marginTop: 8 }}>
          In a client estimate, the construction cost is what you expect a contractor to charge, without their risk or contingency: the
          project&apos;s risk sits in the P50/P90 contingency above instead. Client&apos;s percentage costs are a share of the construction cost.
        </p>
        ) : (
        <p style={{ fontSize: 12, color: "var(--ink-faint)", marginTop: 8 }}>
          &quot;Contract price&quot; is what you would tender or bid — Preliminaries / Indirect Job Costs (called General Conditions in the US), Risk, Contingency, Overhead, Margin and tax all sit inside it.
          &quot;Client's administrative cost&quot; (sometimes called the Principal's cost in Australia/UK) is the client's own project management/administration allowance, shown
          separately because it isn't part of your price.
        </p>
        )}
      </div>

      <div className="section no-print" style={{ display: "flex", gap: 10 }}>
        <button className="btn btn-primary" onClick={() => window.print()}>Print / Save PDF</button>
        {!isClient && <button className="btn" onClick={exportXlsx}>Export priced BoQ (Excel)</button>}
        <button className="btn" onClick={exportCsv}>Export line items (CSV)</button>
      </div>
    </div>
  );
}
