import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GaEvent from "@/lib/GaEvent";
import { saveEmail, savePassword } from "./actions";

export default async function SaveWorkspacePage({
  searchParams,
}: {
  searchParams: { error?: string; sent?: string; email?: string };
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const isGuest = !!user.is_anonymous;
  const needsPassword = !isGuest && user.user_metadata?.needs_password === true;
  if (!isGuest && !needsPassword) redirect("/dashboard");

  return (
    <div style={{ maxWidth: 520 }}>
      <div className="titleblock">
        <div>
          <h2>Save your workspace</h2>
          <div className="meta">Keep your projects and rates, and log in from any browser.</div>
        </div>
      </div>

      {searchParams.error && <div className="auth-error" style={{ marginBottom: 14 }}>{searchParams.error}</div>}

      {isGuest && searchParams.sent ? (
        <div className="card" style={{ padding: 20 }}>
          <GaEvent name="sign_up" params={{ method: "guest_upgrade" }} />
          <h3 style={{ marginTop: 0 }}>Check your email</h3>
          <p>
            We sent a confirmation link to <b>{searchParams.email}</b>. Open it <b>in this browser</b> to finish — you&apos;ll
            then choose a password. Everything in your guest workspace is kept.
          </p>
          <p className="hint">Didn&apos;t get it? Check spam, or enter your email again below.</p>
        </div>
      ) : null}

      {isGuest && (
        <form className="card auth-form" action={saveEmail} style={{ padding: 20, marginTop: 14 }}>
          <div className="field">
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" required defaultValue={searchParams.email} autoFocus />
          </div>
          <button type="submit" className="btn btn-primary" style={{ justifyContent: "center" }}>
            Send confirmation link
          </button>
          <p className="hint" style={{ marginBottom: 0 }}>
            Free during early access. Your workspace stays private to your company.
          </p>
        </form>
      )}

      {needsPassword && (
        <form className="card auth-form" action={savePassword} style={{ padding: 20 }}>
          <p style={{ marginTop: 0 }}>
            Email confirmed: <b>{user.email}</b>. Last step — choose a password.
          </p>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" required minLength={6} autoFocus />
          </div>
          <button type="submit" className="btn btn-primary" style={{ justifyContent: "center" }}>
            Save workspace
          </button>
        </form>
      )}
    </div>
  );
}
