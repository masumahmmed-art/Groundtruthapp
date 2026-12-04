"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RateItemRow, RateKind } from "@/lib/types";
import { parseRateSheet, type ParsedRate } from "@/lib/rateImport";
import { formatMoney } from "@/lib/units";

const KIND_LABEL: Record<RateKind, string> = {
  labour: "Labour",
  plant: "Plant & Equipment",
  material: "Material",
  subcontract: "Subcontract",
};

// Brings an estimator's existing rates spreadsheet into the Rate Library.
// Rows whose description matches an existing rate of the same type update
// that rate; everything else is added as a new rate.
export default function RateImportDialog({
  orgId,
  rates,
  setRates,
  currency,
  onClose,
}: {
  orgId: string;
  rates: RateItemRow[];
  setRates: (updater: (r: RateItemRow[]) => RateItemRow[]) => void;
  currency: string;
  onClose: () => void;
}) {
  const supabase = createClient();
  const [rawText, setRawText] = useState("");
  const [defaultKind, setDefaultKind] = useState<RateKind>("material");
  const [rows, setRows] = useState<(ParsedRate & { include: boolean })[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ added: number; updated: number } | null>(null);
  const [sheets, setSheets] = useState<string[] | null>(null);
  const [file, setFile] = useState<File | null>(null);

  async function readSheet(f: File, sheetName?: string) {
    setError(null);
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      if (!sheetName && wb.SheetNames.length > 1) {
        setSheets(wb.SheetNames);
        setFile(f);
        return;
      }
      const name = sheetName || wb.SheetNames[0];
      const ws = wb.Sheets[name];
      if (!ws) throw new Error(`Couldn't find a tab called "${name}" in that file.`);
      const tsv = XLSX.utils.sheet_to_csv(ws, { FS: "\t", blankrows: false });
      setRawText(tsv);
      preview(tsv);
    } catch (err: any) {
      setError(err?.message || "Couldn't read that spreadsheet file.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setSheets(null);
    if (/\.xlsx?$/i.test(f.name)) {
      await readSheet(f);
    } else {
      const text = await f.text();
      setRawText(text);
      preview(text);
    }
  }

  function preview(text: string) {
    setDone(null);
    const result = parseRateSheet(text, defaultKind);
    setWarnings(result.warnings);
    setRows(result.rates.map((r) => ({ ...r, include: true })));
  }

  function patchRow(i: number, patch: Partial<ParsedRate & { include: boolean }>) {
    setRows((prev) => (prev ? prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) : prev));
  }

  async function runImport() {
    if (!rows) return;
    setBusy(true);
    setError(null);
    let added = 0;
    let updated = 0;
    try {
      const chosen = rows.filter((r) => r.include && r.name.trim());
      const key = (k: RateKind, n: string) => `${k}|${n.trim().toLowerCase()}`;
      const existing = new Map(rates.map((r) => [key(r.kind, r.name), r]));
      const toInsert: Omit<RateItemRow, "id">[] = [];
      const nextSort: Record<string, number> = {};
      for (const k of Object.keys(KIND_LABEL)) nextSort[k] = rates.filter((r) => r.kind === k).length;

      for (const r of chosen) {
        const match = existing.get(key(r.kind, r.name));
        if (match) {
          const { error: upErr } = await supabase
            .from("rate_items")
            .update({ rate: r.rate, unit: r.unit })
            .eq("id", match.id);
          if (upErr) throw new Error(upErr.message);
          setRates((prev) => prev.map((x) => (x.id === match.id ? { ...x, rate: r.rate, unit: r.unit } : x)));
          updated++;
        } else {
          nextSort[r.kind] += 1;
          toInsert.push({ org_id: orgId, kind: r.kind, name: r.name.trim(), unit: r.unit, rate: r.rate, sort_order: nextSort[r.kind] });
        }
      }

      for (let i = 0; i < toInsert.length; i += 200) {
        const { data, error: insErr } = await supabase.from("rate_items").insert(toInsert.slice(i, i + 200)).select("*");
        if (insErr) throw new Error(insErr.message);
        added += data?.length || 0;
        setRates((prev) => [...prev, ...((data || []) as RateItemRow[])]);
      }

      setDone({ added, updated });
      setRows(null);
      setRawText("");
    } catch (err: any) {
      setError(err?.message || "Something went wrong during the import.");
    } finally {
      setBusy(false);
    }
  }

  const includedCount = rows?.filter((r) => r.include).length || 0;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,20,20,0.45)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "40px 16px",
        zIndex: 100,
        overflowY: "auto",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card" style={{ maxWidth: 820, width: "100%", padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
          <div>
            <h3 style={{ margin: "0 0 4px" }}>Import rates from a spreadsheet</h3>
            <div className="meta">Bring in the rates you already keep in Excel, instead of retyping them.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        {done && (
          <div
            style={{
              margin: "14px 0",
              padding: "10px 13px",
              borderRadius: 8,
              background: "rgba(31,111,160,0.08)",
              border: "1px solid var(--blueprint)",
              color: "var(--blueprint)",
              fontSize: 14,
            }}
          >
            Added {done.added} new rate{done.added === 1 ? "" : "s"}
            {done.updated > 0 ? ` and updated ${done.updated} existing rate${done.updated === 1 ? "" : "s"}` : ""}. You can
            import another sheet, or close this dialog.
          </div>
        )}
        {error && <div className="auth-error" style={{ marginBottom: 14 }}>{error}</div>}

        {!rows && (
          <>
            <p className="hint" style={{ marginTop: 10 }}>
              Your sheet needs a <b>Description</b> column and a <b>Rate</b> column; a <b>Unit</b> column and a{" "}
              <b>Type</b> column (Labour / Plant / Material / Subcontract) are used if present. With no Type column,
              heading rows such as &quot;PLANT&quot; or &quot;Labour rates&quot; set the type for the rows under them.
              A rate whose description matches one already in your library updates it rather than adding a duplicate.
            </p>

            <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 14 }}>
              <div className="field" style={{ marginBottom: 0, minWidth: 220 }}>
                <label>Type for rows that don&apos;t say</label>
                <select value={defaultKind} onChange={(e) => setDefaultKind(e.target.value as RateKind)}>
                  {(Object.keys(KIND_LABEL) as RateKind[]).map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                {busy ? "Reading…" : "Upload .xlsx or .csv file"}
                <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={handleFile} style={{ display: "none" }} disabled={busy} />
              </label>
              {sheets && file && (
                <div className="field" style={{ marginBottom: 0, minWidth: 220 }}>
                  <label>Which tab?</label>
                  <select defaultValue="" onChange={(e) => e.target.value && readSheet(file, e.target.value)}>
                    <option value="" disabled>
                      Select a tab…
                    </option>
                    {sheets.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label>Or paste rows copied from Excel / Google Sheets (include the header row)</label>
              <textarea
                rows={9}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={"Description\tUnit\tRate\tType\nExcavator 20t\thour\t165\tPlant\nConcrete 32MPa\tm3\t310\tMaterial"}
                style={{ fontFamily: "monospace", fontSize: 12.5 }}
              />
            </div>
            <button className="btn btn-primary" onClick={() => preview(rawText)} disabled={!rawText.trim()}>
              Preview import
            </button>
          </>
        )}

        {rows && (
          <div>
            {warnings.length > 0 && (
              <div className="note" style={{ marginBottom: 14 }}>
                <span>⚠</span>
                <span>{warnings.join(" ")}</span>
              </div>
            )}
            {rows.length > 0 && (
              <div className="card rate-table-wrap" style={{ marginBottom: 16, maxHeight: 420, overflowY: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}></th>
                      <th>Description</th>
                      <th style={{ width: 90 }}>Unit</th>
                      <th className="num" style={{ width: 120 }}>Rate</th>
                      <th style={{ width: 170 }}>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} style={{ opacity: r.include ? 1 : 0.45 }}>
                        <td>
                          <input type="checkbox" checked={r.include} onChange={(e) => patchRow(i, { include: e.target.checked })} />
                        </td>
                        <td>{r.name}</td>
                        <td>{r.unit}</td>
                        <td className="num mono">{formatMoney(r.rate, currency, 2)}</td>
                        <td>
                          <select value={r.kind} onChange={(e) => patchRow(i, { kind: e.target.value as RateKind })}>
                            {(Object.keys(KIND_LABEL) as RateKind[]).map((k) => (
                              <option key={k} value={k}>
                                {KIND_LABEL[k]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={runImport} disabled={busy || includedCount === 0}>
                {busy ? "Importing…" : `Import ${includedCount} rate${includedCount === 1 ? "" : "s"}`}
              </button>
              <button className="btn" onClick={() => setRows(null)} disabled={busy}>
                ← Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
