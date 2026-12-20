"use client";

import { createClient } from "@/lib/supabase/client";
import type { EstimateMode, ProjectRow, TeamMember } from "@/lib/types";

const MODES: { id: EstimateMode; title: string; body: string }[] = [
  {
    id: "contractor",
    title: "Contractor bid",
    body: "Price the job to win it: preliminaries, risk, contingency, overhead and margin roll up to your tender (bid) price.",
  },
  {
    id: "client",
    title: "Client / consultant estimate",
    body: "Estimate the project for the owner: base estimate plus P50/P90 contingency, outturn cost, estimate stage and tender comparison.",
  },
];

export default function ProjectTab({
  project,
  setProject,
  team = [],
}: {
  project: ProjectRow;
  setProject: (updater: (p: ProjectRow) => ProjectRow) => void;
  team?: TeamMember[];
}) {
  const supabase = createClient();

  function change<K extends keyof ProjectRow>(key: K, value: ProjectRow[K]) {
    setProject((p) => ({ ...p, [key]: value }));
  }

  async function persist<K extends keyof ProjectRow>(key: K, value: ProjectRow[K]) {
    await supabase.from("projects").update({ [key]: value }).eq("id", project.id);
  }

  const fields: { key: keyof ProjectRow; label: string; type?: string }[] = [
    { key: "name", label: "Project name" },
    { key: "client", label: "Client" },
    { key: "location", label: "Location" },
    { key: "prepared_by", label: "Prepared by" },
    { key: "project_date", label: "Date", type: "date" },
  ];

  const mode: EstimateMode = project.estimate_mode || "contractor";

  return (
    <div>
      <div className="card" style={{ padding: "18px 24px", marginBottom: 18 }}>
        <div className="field" style={{ marginBottom: 8 }}>
          <label>Estimate type</label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }} role="radiogroup" aria-label="Estimate type">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => {
                if (mode === m.id) return;
                change("estimate_mode", m.id);
                persist("estimate_mode", m.id);
              }}
              style={{
                textAlign: "left",
                padding: "12px 14px",
                borderRadius: 8,
                cursor: "pointer",
                background: mode === m.id ? "var(--accent-soft)" : "var(--surface)",
                border: `1.5px solid ${mode === m.id ? "var(--accent)" : "var(--line)"}`,
                color: "var(--ink)",
                font: "inherit",
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                {mode === m.id ? "● " : "○ "}
                {m.title}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--ink-soft)", lineHeight: 1.45 }}>{m.body}</div>
            </button>
          ))}
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          Switching only changes how the Summary tab presents the estimate. Your rates, quantities and risks stay as they are.
        </div>
      </div>

      <div className="card" style={{ padding: "22px 24px" }}>
        <div className="field-grid">
          {fields.map((f) => (
            <div className="field" key={f.key}>
              <label htmlFor={f.key}>{f.label}</label>
              <input
                id={f.key}
                type={f.type || "text"}
                value={(project[f.key] as string) || ""}
                onChange={(e) => change(f.key, e.target.value as any)}
                onBlur={(e) => persist(f.key, e.target.value as any)}
              />
            </div>
          ))}
        </div>
        <div className="field" style={{ marginTop: 16, maxWidth: 420 }}>
          <label htmlFor="manager_user_id">Project manager</label>
          <select
            id="manager_user_id"
            value={project.manager_user_id || ""}
            onChange={(e) => {
              const v = e.target.value || null;
              change("manager_user_id", v);
              persist("manager_user_id", v);
            }}
          >
            <option value="">Not set — anyone in the team can check invoices</option>
            {team.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.email}
              </option>
            ))}
          </select>
          <div className="hint" style={{ marginTop: 4 }}>
            With two-step invoice approval, this person confirms that goods and work on this project&apos;s supplier
            invoices were actually received.
          </div>
        </div>
        <div className="field" style={{ marginTop: 16 }}>
          <label htmlFor="notes">Notes</label>
          <textarea
            id="notes"
            rows={3}
            style={{ fontFamily: "var(--font-body)", resize: "vertical", padding: 8 }}
            value={project.notes || ""}
            onChange={(e) => change("notes", e.target.value)}
            onBlur={(e) => persist("notes", e.target.value)}
          />
        </div>
      </div>

      <div className="note" style={{ marginTop: 22 }}>
        <span>⚠</span>
        <span>
          <b>Indicative rates.</b> Your workspace&apos;s Rate Library ships pre-loaded with
          order-of-magnitude Australian civil rates so new projects work immediately. Replace them
          with your own supplier and subcontractor quotes on the Rate Library page before relying
          on this for a real tender.
        </span>
      </div>
    </div>
  );
}
