import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Turnstile from "@/lib/Turnstile";
import { getRegion } from "@/lib/region";
import { startGuest } from "./actions";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export const metadata: Metadata = {
  title: "Try Ground Truth Estimator — no sign-up | Ground Truth Estimator",
  description:
    "Open a fully working sample civil project in Ground Truth Estimator straight away, with no email or sign-up needed.",
  alternates: { canonical: "/try" },
};

export default async function TryPage({ searchParams }: { searchParams: { error?: string; region?: string; mode?: string } }) {
  // US visitors (by ?region=us, or a US IP) get the US sample project.
  const region = getRegion(searchParams.region);
  const clientMode = searchParams.mode === "client";

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="mark">GT</div>
        <h1>{clientMode ? "Try a client-side estimate" : "Try it with a sample project"}</h1>
        {clientMode ? (
          <p className="lead">
            Open a sample council road upgrade estimated the owner&apos;s way — base estimate, P50 and P90 contingency from the
            risk register, outturn cost across the cash flow, and three tenders compared against the pre-tender estimate. No
            email, no sign-up.
          </p>
        ) : (
          <p className="lead">
            Open a working civil project — rates, build-ups, risk register, {region === "us" ? "schedule" : "programme"} and earned value — and change
            anything you like. No email, no sign-up.
          </p>
        )}
        <ul className="hint" style={{ margin: "0 0 16px", paddingLeft: 18, lineHeight: 1.6 }}>
          <li>It&apos;s your own private guest workspace; nobody else can see it.</li>
          <li>It lives in this browser. To keep it, choose <b>Save my workspace</b> at any time and add an email and password.</li>
        </ul>

        {searchParams.error && <div className="auth-error" style={{ marginBottom: 14 }}>{searchParams.error}</div>}

        <form className="auth-form" action={startGuest}>
          <input type="hidden" name="region" value={region} />
          {clientMode && <input type="hidden" name="mode" value="client" />}
          <Turnstile siteKey={TURNSTILE_SITE_KEY} />
          <button type="submit" className="btn btn-primary" style={{ justifyContent: "center", padding: "10px 13px" }}>
            Open the sample project
          </button>
        </form>

        <div className="auth-foot">
          Rather set up your own workspace now? <Link href="/signup">Create workspace</Link> ·{" "}
          <Link href="/login">Log in</Link>
        </div>
      </div>
    </div>
  );
}
