// Parses pasted or uploaded spreadsheet data into Rate Library rows.
//
// Estimators nearly always already keep their rates in a spreadsheet, so the
// fastest way to make the Rate Library useful on day one is to let them bring
// that sheet in rather than retyping it. Like importParse.ts this is
// deliberately forgiving about layout: it looks for a header row with a
// description column plus a rate (and optionally unit / type) column, then
// reads every row below it.
//
// Working out whether a row is Labour, Plant, Material or Subcontract:
//   1. a "Type" / "Category" / "Kind" column, if there is one;
//   2. otherwise the most recent section heading row above it (a row with a
//      name but no rate, e.g. "PLANT HIRE" or "Labour rates");
//   3. otherwise the default the user picked in the dialog.

import type { RateKind } from "@/lib/types";

export interface ParsedRate {
  kind: RateKind;
  name: string;
  unit: string;
  rate: number;
}

export interface RateParseResult {
  rates: ParsedRate[];
  warnings: string[];
}

const HEADER_KEYWORDS: Record<"name" | "unit" | "rate" | "kind", string[]> = {
  name: ["description", "desc", "name", "item", "resource", "particulars", "trade"],
  unit: ["unit", "uom", "unit of measure", "per"],
  rate: ["rate", "unit rate", "price", "unit price", "cost", "hourly rate", "amount"],
  kind: ["type", "kind", "category", "class", "resource type", "group"],
};

/** Maps free text (a type cell or a section heading) to a rate kind, if it clearly is one. */
export function kindFromText(text: string): RateKind | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  if (/sub[\s-]?contract|subbie|\bsubs?\b/.test(t)) return "subcontract";
  if (/labou?r|wage|staff|crew|personnel|trade/.test(t)) return "labour";
  if (/plant|equipment|machine|hire|rental|vehicle|truck/.test(t)) return "plant";
  if (/material|supply|supplies|consumable|product/.test(t)) return "material";
  return null;
}

function splitDelimited(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

function parseNumberCell(cell: string): number | null {
  const trimmed = (cell || "").trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

interface Columns {
  name: number;
  unit: number;
  rate: number;
  kind: number;
}

function tryHeader(cells: string[]): Columns | null {
  const found: Partial<Columns> = {};
  cells.forEach((raw, idx) => {
    const cell = raw.trim().toLowerCase();
    if (!cell) return;
    // Check the more specific columns first so "unit rate" is read as the
    // rate column, not the unit column.
    for (const field of ["rate", "kind", "unit", "name"] as const) {
      if (found[field] !== undefined) continue;
      if (HEADER_KEYWORDS[field].some((kw) => cell === kw || cell.includes(kw))) {
        found[field] = idx;
        return;
      }
    }
  });
  if (found.name === undefined || found.rate === undefined) return null;
  return { name: found.name, rate: found.rate, unit: found.unit ?? -1, kind: found.kind ?? -1 };
}

export function parseRateSheet(text: string, defaultKind: RateKind): RateParseResult {
  const warnings: string[] = [];
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .filter((l) => l.trim().length > 0);
  if (!lines.length) return { rates: [], warnings: ["Nothing to read — upload a file or paste some rows first."] };

  const sample = lines.slice(0, 20).join("\n");
  const tabs = (sample.match(/\t/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const delimiter = tabs >= commas ? "\t" : ",";
  const rows = lines.map((l) => splitDelimited(l, delimiter));

  let headerIdx = -1;
  let cols: Columns | null = null;
  for (let i = 0; i < rows.length; i++) {
    const c = tryHeader(rows[i]);
    if (c) {
      headerIdx = i;
      cols = c;
      break;
    }
  }

  if (!cols) {
    // No recognisable header: assume Description | Unit | Rate, the most
    // common three-column layout, and say so.
    cols = { name: 0, unit: rows[0].length >= 3 ? 1 : -1, rate: rows[0].length >= 3 ? 2 : 1, kind: -1 };
    warnings.push(
      "No header row was found, so the columns were read as Description, Unit, Rate. Add a header row (Description / Unit / Rate) if that's wrong."
    );
  }

  const rates: ParsedRate[] = [];
  let sectionKind: RateKind | null = null;
  let skipped = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const name = (r[cols.name] || "").trim();
    const rate = parseNumberCell(r[cols.rate] || "");
    if (!name) continue;

    if (rate === null) {
      // A row with a name but no rate is a section heading ("PLANT", "Labour rates").
      const k = kindFromText(name);
      if (k) sectionKind = k;
      else skipped++;
      continue;
    }

    const typed = cols.kind >= 0 ? kindFromText(r[cols.kind] || "") : null;
    rates.push({
      kind: typed || sectionKind || defaultKind,
      name: name.slice(0, 200),
      unit: cols.unit >= 0 ? (r[cols.unit] || "").trim().slice(0, 30) || "item" : "item",
      rate: Math.round(rate * 100) / 100,
    });
  }

  if (skipped > 0) {
    warnings.push(`${skipped} row${skipped === 1 ? " had" : "s had"} no rate and ${skipped === 1 ? "was" : "were"} skipped.`);
  }
  if (!rates.length) warnings.push("No rows with both a description and a rate were found.");
  return { rates, warnings };
}
