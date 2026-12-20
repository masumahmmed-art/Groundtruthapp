"use client";

import HowItWorks from "@/lib/HowItWorks";
import DeleteButton from "@/lib/DeleteButton";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { InvestigationLevel, ProjectRow, RiskCategory, RiskItemRow, SiteNature } from "@/lib/types";
import {
  riskAllowance,
  totalRiskAllowance,
  RISK_CATEGORY_LABELS,
  utilityStrikeProbability,
  INVESTIGATION_LEVEL_RISK,
  INVESTIGATION_LEVEL_LABELS,
} from "@/lib/calc";
import { formatMoney } from "@/lib/units";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface WeatherResult {
  location: { name: string; state: string | null; country: string | null };
  cycloneZone: boolean;
  yearsCovered: number;
  monthly: { month: number; label: string; avgRainfallMm: number; avgRainyDays: number; avgHotDays: number }[];
  summary: string[];
  suggestedRisk: { category: "weather"; description: string; probability: number } | null;
}

interface GeotechResult {
  location: { name: string; state: string | null; country: string | null };
  source: string | null;
  summary: string[];
  suggestedRisk: { category: "geotechnical"; description: string; probability: number } | null;
}

interface FloodResult {
  location: { name: string; state: string | null; country: string | null };
  source: string | null;
  summary: string[];
  suggestedRisk: { category: "flood"; description: string; probability: number } | null;
}

interface SeismicResult {
  location: { name: string; state: string | null; country: string | null };
  source: string | null;
  summary: string[];
  suggestedRisk: { category: "seismic"; description: string; probability: number } | null;
}

interface MarketCategory {
  label: string;
  pct: number;
  latestLabel: string;
  suggestedRisk: { category: "market"; description: string; probability: number } | null;
}

interface MarketResult {
  location: { name: string; state: string | null; country: string | null };
  source: string | null;
  summary: string[];
  categories: MarketCategory[];
  suggestedRisk: { category: "market"; description: string; probability: number } | null;
}

export default function RiskTab({
  project,
  setProject,
  risks,
  setRisks,
  currency,
}: {
  project: ProjectRow;
  setProject: (updater: (p: ProjectRow) => ProjectRow) => void;
  risks: RiskItemRow[];
  setRisks: (updater: (r: RiskItemRow[]) => RiskItemRow[]) => void;
  currency: string;
}) {
  const supabase = createClient();
  const [location, setLocation] = useState(project.location || "");
  const [months, setMonths] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WeatherResult | null>(null);

  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoResult, setGeoResult] = useState<GeotechResult | null>(null);

  const [floodLoading, setFloodLoading] = useState(false);
  const [floodError, setFloodError] = useState<string | null>(null);
  const [floodResult, setFloodResult] = useState<FloodResult | null>(null);

  const [seismicLoading, setSeismicLoading] = useState(false);
  const [seismicError, setSeismicError] = useState<string | null>(null);
  const [seismicResult, setSeismicResult] = useState<SeismicResult | null>(null);

  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketResult, setMarketResult] = useState<MarketResult | null>(null);

  function toggleMonth(m: number) {
    setMonths((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m].sort((a, b) => a - b)));
  }

  async function checkWeather() {
    if (!location.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const qs = new URLSearchParams({ location });
      if (months.length) qs.set("months", months.join(","));
      const res = await fetch(`/api/weather-risk?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Something went wrong looking up weather risk.");
      } else {
        setResult(json);
      }
    } catch (e: any) {
      setError(e?.message || "Network error looking up weather risk.");
    } finally {
      setLoading(false);
    }
  }

  async function checkGeotech() {
    if (!location.trim()) return;
    setGeoLoading(true);
    setGeoError(null);
    setGeoResult(null);
    try {
      const qs = new URLSearchParams({ location });
      const res = await fetch(`/api/geotech-risk?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setGeoError(json.error || "Something went wrong looking up geotechnical risk.");
      } else {
        setGeoResult(json);
      }
    } catch (e: any) {
      setGeoError(e?.message || "Network error looking up geotechnical risk.");
    } finally {
      setGeoLoading(false);
    }
  }

  async function checkFlood() {
    if (!location.trim()) return;
    setFloodLoading(true);
    setFloodError(null);
    setFloodResult(null);
    try {
      const qs = new URLSearchParams({ location });
      const res = await fetch(`/api/flood-risk?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFloodError(json.error || "Something went wrong looking up flood risk.");
      } else {
        setFloodResult(json);
      }
    } catch (e: any) {
      setFloodError(e?.message || "Network error looking up flood risk.");
    } finally {
      setFloodLoading(false);
    }
  }

  async function checkSeismic() {
    if (!location.trim()) return;
    setSeismicLoading(true);
    setSeismicError(null);
    setSeismicResult(null);
    try {
      const qs = new URLSearchParams({ location });
      const res = await fetch(`/api/seismic-risk?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setSeismicError(json.error || "Something went wrong looking up seismic risk.");
      } else {
        setSeismicResult(json);
      }
    } catch (e: any) {
      setSeismicError(e?.message || "Network error looking up seismic risk.");
    } finally {
      setSeismicLoading(false);
    }
  }

  async function checkMarket() {
    if (!location.trim()) return;
    setMarketLoading(true);
    setMarketError(null);
    setMarketResult(null);
    try {
      const qs = new URLSearchParams({ location });
      const res = await fetch(`/api/market-risk?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setMarketError(json.error || "Something went wrong looking up market / price escalation risk.");
      } else {
        setMarketResult(json);
      }
    } catch (e: any) {
      setMarketError(e?.message || "Network error looking up market / price escalation risk.");
    } finally {
      setMarketLoading(false);
    }
  }

  async function addRisk(patch?: Partial<RiskItemRow>) {
    const { data, error } = await supabase
      .from("risk_items")
      .insert({
        project_id: project.id,
        category: patch?.category || "other",
        description: patch?.description || "New risk",
        probability: patch?.probability ?? 20,
        impact: patch?.impact ?? 0,
        notes: patch?.notes || "",
        sort_order: risks.length + 1,
      })
      .select("*")
      .single();
    if (!error && data) setRisks((prev) => [...prev, data as RiskItemRow]);
  }

  function updateLocal(id: string, patch: Partial<RiskItemRow>) {
    setRisks((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  async function persist(id: string, patch: Partial<RiskItemRow>) {
    await supabase.from("risk_items").update(patch).eq("id", id);
  }

  async function removeRisk(id: string) {
    setRisks((prev) => prev.filter((r) => r.id !== id));
    await supabase.from("risk_items").delete().eq("id", id);
  }

  // Site nature / utility count / investigation level live on the project
  // itself (not the risk register) — they're facts about the site that
  // don't change visit to visit, so they're saved rather than re-asked
  // every time like the weather/geotech lookups above.
  function changeProject<K extends keyof ProjectRow>(key: K, value: ProjectRow[K]) {
    setProject((p) => ({ ...p, [key]: value }));
  }

  async function persistProject<K extends keyof ProjectRow>(key: K, value: ProjectRow[K]) {
    await supabase.from("projects").update({ [key]: value }).eq("id", project.id);
  }

  const total = totalRiskAllowance(risks);
  const maxRain = result ? Math.max(...result.monthly.map((m) => m.avgRainfallMm), 1) : 1;

  const utilityCount = project.utility_count ?? 0;
  const utilitySuggestion =
    project.site_nature === "brownfield" && utilityCount > 0
      ? {
          description: `Utility strike / clash — ${utilityCount} service${utilityCount === 1 ? "" : "s"} identified via Dial Before You Dig`,
          probability: utilityStrikeProbability(utilityCount),
        }
      : null;

  const investigationSuggestion = project.investigation_level
    ? {
        description: `Latent / unknown site conditions — ${INVESTIGATION_LEVEL_LABELS[project.investigation_level].toLowerCase()} undertaken`,
        probability: INVESTIGATION_LEVEL_RISK[project.investigation_level],
      }
    : null;

  return (
    <div>
      <div className="titleblock">
        <div>
          <h2 style={{ fontSize: 20 }}>Risk & Location</h2>
          <div className="meta">Your risk register, plus site, weather, ground, flood, seismic and price lookups for the location.</div>
        </div>
        <div className="stamp">
          Risk allowance
          <br />
          <span className="mono" style={{ fontSize: 16, color: "var(--ink)" }}>{formatMoney(total, currency)}</span>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Risk register</h3>
          <button className="btn btn-sm" onClick={() => addRisk()}>+ Add risk</button>
        </div>
        <HowItWorks>
          <div className="hint" style={{ marginBottom: 10 }}>
            Min/Max are optional — leave them blank to use a single fixed cost impact. Fill them in for a 3-point
            estimate (min / likely / max), and the Summary tab's risk-adjusted price range will sample from that
            spread instead of treating the impact as one fixed number.
          </div>
        </HowItWorks>
        <div className="card rate-table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 130 }}>Category</th>
                <th style={{ minWidth: 240 }}>Description</th>
                <th className="num" style={{ width: 96 }}>Probability</th>
                <th className="num" style={{ width: 100 }}>Impact (likely)</th>
                <th className="num" style={{ width: 90 }}>Min</th>
                <th className="num" style={{ width: 90 }}>Max</th>
                <th className="num" style={{ width: 110 }}>Allowance</th>
                <th style={{ width: 36 }}></th>
              </tr>
            </thead>
            <tbody>
              {risks.length === 0 && (
                <tr><td colSpan={8} className="empty">No risks logged yet — add one, or use the lookups below.</td></tr>
              )}
              {risks.map((r) => (
                <tr key={r.id}>
                  <td>
                    <select
                      value={r.category}
                      onChange={(e) => { updateLocal(r.id, { category: e.target.value as RiskCategory }); persist(r.id, { category: e.target.value as RiskCategory }); }}
                    >
                      {Object.entries(RISK_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={r.description}
                      onChange={(e) => updateLocal(r.id, { description: e.target.value })}
                      onBlur={(e) => persist(r.id, { description: e.target.value })}
                    />
                  </td>
                  <td className="num">
                    <span className="input-suffix">
                      <input
                        type="number" className="mono" min={0} max={100} step={1}
                        value={r.probability}
                        onChange={(e) => updateLocal(r.id, { probability: parseFloat(e.target.value) || 0 })}
                        onBlur={(e) => persist(r.id, { probability: parseFloat(e.target.value) || 0 })}
                      />
                      <span aria-hidden="true">%</span>
                    </span>
                  </td>
                  <td className="num">
                    <input
                      type="number" className="mono" step="any"
                      value={r.impact}
                      onChange={(e) => updateLocal(r.id, { impact: parseFloat(e.target.value) || 0 })}
                      onBlur={(e) => persist(r.id, { impact: parseFloat(e.target.value) || 0 })}
                    />
                  </td>
                  <td className="num">
                    <input
                      type="number" className="mono" step="any"
                      placeholder="—"
                      value={r.impact_min ?? ""}
                      onChange={(e) => updateLocal(r.id, { impact_min: e.target.value === "" ? null : parseFloat(e.target.value) })}
                      onBlur={(e) => persist(r.id, { impact_min: e.target.value === "" ? null : parseFloat(e.target.value) || 0 })}
                    />
                  </td>
                  <td className="num">
                    <input
                      type="number" className="mono" step="any"
                      placeholder="—"
                      value={r.impact_max ?? ""}
                      onChange={(e) => updateLocal(r.id, { impact_max: e.target.value === "" ? null : parseFloat(e.target.value) })}
                      onBlur={(e) => persist(r.id, { impact_max: e.target.value === "" ? null : parseFloat(e.target.value) || 0 })}
                    />
                  </td>
                  <td className="num mono">{formatMoney(riskAllowance(r), currency)}</td>
                  <td><DeleteButton title="Delete risk" message={<>Delete the risk <b>{r.description || "with no description"}</b>?</>} onConfirm={() => removeRisk(r.id)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Site location</h3>
          <span className="hint">Used by both lookups below</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div className="field" style={{ minWidth: 260, flex: "1 1 260px" }}>
              <label>Site location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Suburb, STATE (or City, Country)"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Site &amp; investigation risk</h3>
          <span className="hint">Suggested probabilities are a starting point — adjust them on the register</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div className="field" style={{ marginBottom: 16 }}>
            <label>Site nature</label>
            <div style={{ display: "flex", gap: 6 }}>
              {(["greenfield", "brownfield"] as SiteNature[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={"btn btn-sm" + (project.site_nature === v ? " btn-primary" : "")}
                  onClick={() => { changeProject("site_nature", v); persistProject("site_nature", v); }}
                >
                  {v === "greenfield" ? "Greenfield" : "Brownfield"}
                </button>
              ))}
            </div>
          </div>

          {project.site_nature === "brownfield" && (
            <div className="field" style={{ marginBottom: 16, maxWidth: 360 }}>
              <label htmlFor="utility-count">Utility services identified (Dial Before You Dig referral)</label>
              <input
                id="utility-count"
                type="number"
                className="mono"
                min={0}
                step={1}
                placeholder="e.g. 6"
                value={project.utility_count ?? ""}
                onChange={(e) => changeProject("utility_count", e.target.value === "" ? null : parseInt(e.target.value, 10) || 0)}
                onBlur={(e) => persistProject("utility_count", e.target.value === "" ? null : parseInt(e.target.value, 10) || 0)}
              />
            </div>
          )}

          {utilitySuggestion && (
            <div style={{ marginBottom: 20 }}>
              <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>
                Suggested: <b>{utilitySuggestion.description}</b>, {utilitySuggestion.probability}% probability.
              </p>
              <button
                className="btn"
                onClick={() =>
                  addRisk({
                    category: "utilities",
                    description: utilitySuggestion.description,
                    probability: utilitySuggestion.probability,
                    impact: 0,
                  })
                }
              >
                + Add suggested risk to register
              </button>
            </div>
          )}

          <div className="field" style={{ marginBottom: 16 }}>
            <label>Site investigation undertaken</label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(Object.keys(INVESTIGATION_LEVEL_LABELS) as InvestigationLevel[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={"btn btn-sm" + (project.investigation_level === v ? " btn-primary" : "")}
                  onClick={() => { changeProject("investigation_level", v); persistProject("investigation_level", v); }}
                >
                  {INVESTIGATION_LEVEL_LABELS[v]}
                </button>
              ))}
            </div>
          </div>

          {investigationSuggestion && (
            <div>
              <p style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>
                Suggested: <b>{investigationSuggestion.description}</b>, {investigationSuggestion.probability}% probability.
              </p>
              <button
                className="btn"
                onClick={() =>
                  addRisk({
                    category: "latent_conditions",
                    description: investigationSuggestion.description,
                    probability: investigationSuggestion.probability,
                    impact: 0,
                  })
                }
              >
                + Add suggested risk to register
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Weather risk lookup</h3>
          <span className="hint">Live historical climate data via Open-Meteo</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
            <button className="btn" onClick={checkWeather} disabled={loading}>
              {loading ? "Checking…" : "Check weather risk"}
            </button>
          </div>
          <div className="field" style={{ marginBottom: 4 }}>
            <label>Planned construction months (optional — tailors the suggestion)</label>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            {MONTHS.map((label, idx) => {
              const m = idx + 1;
              const active = months.includes(m);
              return (
                <button
                  key={m}
                  className={"btn btn-sm" + (active ? " btn-primary" : "")}
                  onClick={() => toggleMonth(m)}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </div>

          {error && <div className="auth-error">{error}</div>}

          {result && (
            <div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Location matched</div>
                  <div className="value" style={{ fontSize: 15 }}>{result.location.name}{result.location.state ? `, ${result.location.state}` : ""}</div>
                </div>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Cyclone outlook zone</div>
                  <div className="value" style={{ fontSize: 15 }}>{result.cycloneZone ? "Yes (Nov–Apr)" : "No"}</div>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                {result.summary.map((s, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{s}</p>
                ))}
              </div>

              <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 90, marginBottom: 6 }}>
                {result.monthly.map((m) => (
                  <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }} title={`${m.label}: ${m.avgRainfallMm}mm avg`}>
                    <div
                      style={{
                        width: "100%",
                        height: Math.max(4, (m.avgRainfallMm / maxRain) * 70),
                        background: "var(--blueprint)",
                        borderRadius: "3px 3px 0 0",
                      }}
                    />
                    <span style={{ fontSize: 10, color: "var(--ink-faint)" }}>{m.label}</span>
                  </div>
                ))}
              </div>
              <div className="hint" style={{ marginBottom: 14 }}>Average monthly rainfall (mm), last {result.yearsCovered} years</div>

              {result.suggestedRisk && (
                <button
                  className="btn"
                  onClick={() =>
                    addRisk({
                      category: "weather",
                      description: result.suggestedRisk!.description,
                      probability: result.suggestedRisk!.probability,
                      impact: 0,
                    })
                  }
                >
                  + Add suggested risk to register
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Geotechnical / soil risk lookup</h3>
          <span className="hint">Government soil survey data — US (USDA) and Australia (CSIRO)</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
            <button className="btn" onClick={checkGeotech} disabled={geoLoading}>
              {geoLoading ? "Checking…" : "Check soil / geotechnical risk"}
            </button>
          </div>

          {geoError && <div className="auth-error">{geoError}</div>}

          {geoResult && (
            <div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Location matched</div>
                  <div className="value" style={{ fontSize: 15 }}>{geoResult.location.name}{geoResult.location.state ? `, ${geoResult.location.state}` : ""}</div>
                </div>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Data source</div>
                  <div className="value" style={{ fontSize: 15 }}>{geoResult.source || "Not available for this country"}</div>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                {geoResult.summary.map((s, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{s}</p>
                ))}
              </div>

              {geoResult.suggestedRisk && (
                <button
                  className="btn"
                  onClick={() =>
                    addRisk({
                      category: "geotechnical",
                      description: geoResult.suggestedRisk!.description,
                      probability: geoResult.suggestedRisk!.probability,
                      impact: 0,
                    })
                  }
                >
                  + Add suggested risk to register
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Flood risk lookup</h3>
          <span className="hint">FEMA National Flood Hazard Layer — United States</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
            <button className="btn" onClick={checkFlood} disabled={floodLoading}>
              {floodLoading ? "Checking…" : "Check flood risk"}
            </button>
          </div>

          {floodError && <div className="auth-error">{floodError}</div>}

          {floodResult && (
            <div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Location matched</div>
                  <div className="value" style={{ fontSize: 15 }}>{floodResult.location.name}{floodResult.location.state ? `, ${floodResult.location.state}` : ""}</div>
                </div>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Data source</div>
                  <div className="value" style={{ fontSize: 15 }}>{floodResult.source || "Not available for this country"}</div>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                {floodResult.summary.map((s, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{s}</p>
                ))}
              </div>

              {floodResult.suggestedRisk && (
                <button
                  className="btn"
                  onClick={() =>
                    addRisk({
                      category: "flood",
                      description: floodResult.suggestedRisk!.description,
                      probability: floodResult.suggestedRisk!.probability,
                      impact: 0,
                    })
                  }
                >
                  + Add suggested risk to register
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Seismic risk lookup</h3>
          <span className="hint">USGS Design Maps (US) and Geoscience Australia (AU)</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
            <button className="btn" onClick={checkSeismic} disabled={seismicLoading}>
              {seismicLoading ? "Checking…" : "Check seismic risk"}
            </button>
          </div>

          {seismicError && <div className="auth-error">{seismicError}</div>}

          {seismicResult && (
            <div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Location matched</div>
                  <div className="value" style={{ fontSize: 15 }}>{seismicResult.location.name}{seismicResult.location.state ? `, ${seismicResult.location.state}` : ""}</div>
                </div>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Data source</div>
                  <div className="value" style={{ fontSize: 15 }}>{seismicResult.source || "Not available for this country"}</div>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                {seismicResult.summary.map((s, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{s}</p>
                ))}
              </div>

              {seismicResult.suggestedRisk && (
                <button
                  className="btn"
                  onClick={() =>
                    addRisk({
                      category: "seismic",
                      description: seismicResult.suggestedRisk!.description,
                      probability: seismicResult.suggestedRisk!.probability,
                      impact: 0,
                    })
                  }
                >
                  + Add suggested risk to register
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h3>Market / price escalation lookup</h3>
          <span className="hint">Construction cost & materials trend — US, Australia, UK & EU</span>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
            <button className="btn" onClick={checkMarket} disabled={marketLoading}>
              {marketLoading ? "Checking…" : "Check market / price escalation risk"}
            </button>
          </div>

          {marketError && <div className="auth-error">{marketError}</div>}

          {marketResult && (
            <div>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Location matched</div>
                  <div className="value" style={{ fontSize: 15 }}>{marketResult.location.name}{marketResult.location.state ? `, ${marketResult.location.state}` : ""}</div>
                </div>
                <div className="kpi" style={{ flex: "1 1 200px" }}>
                  <div className="label">Data source</div>
                  <div className="value" style={{ fontSize: 15 }}>{marketResult.source || "Not available for this country"}</div>
                </div>
              </div>

              {marketResult.categories.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  {marketResult.categories.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: "8px 0",
                        borderBottom: i < marketResult.categories.length - 1 ? "1px solid var(--line, #e5e2da)" : "none",
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
                        <b>{c.label}</b>: {c.pct >= 0 ? "up" : "down"} {Math.abs(c.pct).toFixed(1)}% over the 12 months to {c.latestLabel}
                      </span>
                      {c.suggestedRisk && (
                        <button
                          className="btn btn-sm"
                          style={{ whiteSpace: "nowrap" }}
                          onClick={() =>
                            addRisk({
                              category: "market",
                              description: c.suggestedRisk!.description,
                              probability: c.suggestedRisk!.probability,
                              impact: 0,
                            })
                          }
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginBottom: 4 }}>
                {marketResult.summary.map((s, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: "var(--ink-soft)", margin: "0 0 8px" }}>{s}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
