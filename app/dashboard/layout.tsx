import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import RailNav from "./RailNav";
import TopSearch from "./TopSearch";
import { OrgSettingsProvider } from "@/lib/OrgSettingsContext";
import type { UnitSystem } from "@/lib/units";
import GaEvent from "@/lib/GaEvent";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("org_members")
    .select("org_id, organizations(name, currency, unit_system)")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  const org = (membership as any)?.organizations;
  const orgName = org?.name || "My Company";
  const currency = org?.currency || "AUD";
  const unitSystem = (org?.unit_system || "metric") as UnitSystem;
  const isGuest = !!user.is_anonymous;
  const needsPassword = !isGuest && user.user_metadata?.needs_password === true;

  return (
    <div id="app">
      <nav className="rail">
        <div className="rail-brand">
          <div className="mark">GT</div>
          <h1>Ground Truth</h1>
          <div className="tagline">{orgName}</div>
        </div>
        <RailNav />
        <div className="rail-totals">
          <div className="label">Signed in as</div>
          <div className="sub" style={{ marginTop: 6, wordBreak: "break-all", color: "var(--rail-text)" }}>
            {isGuest ? "Guest (not saved yet)" : user.email}
          </div>
          <form action={signOut} style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-sm" style={{ width: "100%", justifyContent: "center" }}>
              {isGuest ? "Leave guest mode" : "Sign out"}
            </button>
          </form>
        </div>
      </nav>
      <main className="content">
        <div className="topbar no-print">
          <TopSearch />
        </div>
        <div className="content-inner">
          {(isGuest || needsPassword) && (
            <div className="note no-print" style={{ marginBottom: 18, alignItems: "center" }}>
              {isGuest && <GaEvent name="guest_start" />}
              <span>★</span>
              <span style={{ flex: 1 }}>
                {isGuest ? (
                  <>
                    <b>You&apos;re trying Ground Truth Estimator as a guest.</b> Change anything you like. To keep your
                    work and log in from any browser, save your workspace — it&apos;s free during early access.
                  </>
                ) : (
                  <>
                    <b>Almost done.</b> Your email is confirmed; choose a password to finish saving your workspace.
                  </>
                )}
              </span>
              <Link href="/dashboard/save" className="btn btn-primary btn-sm">
                {isGuest ? "Save my workspace" : "Choose a password"}
              </Link>
            </div>
          )}
          <OrgSettingsProvider value={{ currency, unitSystem }}>{children}</OrgSettingsProvider>
        </div>
      </main>
    </div>
  );
}
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import RailNav from "./RailNav";
import TopSearch from "./TopSearch";
import { OrgSettingsProvider } from "@/lib/OrgSettingsContext";
import type { UnitSystem } from "@/lib/units";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("org_members")
    .select("org_id, organizations(name, currency, unit_system)")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  const org = (membership as any)?.organizations;
  const orgName = org?.name || "My Company";
  const currency = org?.currency || "AUD";
  const unitSystem = (org?.unit_system || "metric") as UnitSystem;

  return (
    <div id="app">
      <nav className="rail">
        <div className="rail-brand">
          <div className="mark">GT</div>
          <h1>Ground Truth</h1>
          <div className="tagline">{orgName}</div>
        </div>
        <RailNav />
        <div className="rail-totals">
          <div className="label">Signed in as</div>
          <div className="sub" style={{ marginTop: 6, wordBreak: "break-all", color: "var(--rail-text)" }}>
            {user.email}
          </div>
          <form action={signOut} style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-sm" style={{ width: "100%", justifyContent: "center" }}>
              Sign out
            </button>
          </form>
        </div>
      </nav>
      <main className="content">
        <div className="topbar no-print">
          <TopSearch />
        </div>
        <div className="content-inner">
          <OrgSettingsProvider value={{ currency, unitSystem }}>{children}</OrgSettingsProvider>
        </div>
      </main>
    </div>
  );
}
