"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

function siteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const origin = headers().get("origin");
  if (origin) return origin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

// Step 1 of turning a guest (anonymous) account into a normal one: attach an
// email. Supabase emails a confirmation link; once it's clicked the account
// stops being anonymous and keeps its workspace and projects. The
// needs_password flag makes the dashboard ask for a password next (step 2).
export async function saveEmail(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!email) redirect("/dashboard/save?error=" + encodeURIComponent("Enter your work email."));

  const { error } = await supabase.auth.updateUser(
    { email, data: { needs_password: true } },
    { emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent("/dashboard/save")}` }
  );
  if (error) {
    redirect(`/dashboard/save?error=${encodeURIComponent(error.message)}&email=${encodeURIComponent(email)}`);
  }
  redirect(`/dashboard/save?sent=1&email=${encodeURIComponent(email)}`);
}

// Step 2: once the email is confirmed, set a password so they can log in from
// any browser.
export async function savePassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  if (password.length < 6) redirect("/dashboard/save?error=" + encodeURIComponent("Use at least 6 characters."));
  const supabase = createClient();
  const { error } = await supabase.auth.updateUser({ password, data: { needs_password: false } });
  if (error) redirect(`/dashboard/save?error=${encodeURIComponent(error.message)}`);
  redirect("/dashboard?saved=1");
}
