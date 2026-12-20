"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// "Try it without signing up": signs the visitor in as an anonymous Supabase
// user. The on_auth_user_created trigger gives every new user (anonymous or
// not) their own private workspace with the starter rate library, and we
// then load the example project into it so there's something to look at
// straight away. If they like it, /dashboard/save turns the guest account
// into a normal one (email + password) without losing anything.
//
// region=us loads a US sample instead (US dollars, imperial units, US starter
// rates, a North Carolina site) so US visitors aren't shown an Australian job.
export async function startGuest(formData: FormData) {
  const captchaToken = String(formData.get("cf-turnstile-response") || "") || undefined;
  const region = formData.get("region") === "us" ? "us" : "au";
  // mode=client loads the client-side (owner) sample: a council road upgrade
  // with P50/P90, outturn cost and a tender comparison. It's Australian.
  const clientMode = formData.get("mode") === "client";
  const supabase = createClient();

  const { data, error } = await supabase.auth.signInAnonymously({ options: { captchaToken } });
  if (error || !data.user) {
    redirect(
      `/try?${region === "us" ? "region=us&" : ""}${clientMode ? "mode=client&" : ""}error=${encodeURIComponent(error?.message || "Couldn't start a guest session. Please try again.")}`
    );
  }

  const { data: membership } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", data.user!.id)
    .limit(1)
    .single();

  if (membership) {
    await supabase
      .from("organizations")
      .update({ name: "Guest workspace", ...(clientMode ? { default_estimate_mode: "client" } : {}) })
      .eq("id", membership.org_id);
    const { data: projectId } = await supabase.rpc(
      clientMode ? "seed_example_project_client" : region === "us" ? "seed_example_project_us" : "seed_example_project",
      { p_org_id: membership.org_id, p_created_by: data.user!.id }
    );
    if (projectId) redirect(`/dashboard/projects/${projectId}?guest=1`);
  }

  redirect("/dashboard");
}
