import { headers } from "next/headers";

export type Region = "au" | "us";

/**
 * Which market a visitor is in, for wording and the sample project.
 * An explicit ?region=us / ?region=au wins (email campaigns link with it);
 * otherwise US visitors are detected from Vercel's IP-country header.
 * Search-engine crawlers always get the Australian default, so the indexed
 * page stays the Australian one (Googlebot mostly crawls from US addresses).
 */
export function getRegion(param?: string): Region {
  if (param === "us" || param === "au") return param;
  const h = headers();
  if (/bot|crawl|spider|slurp|preview|lighthouse/i.test(h.get("user-agent") || "")) return "au";
  return h.get("x-vercel-ip-country") === "US" ? "us" : "au";
}
