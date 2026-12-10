"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: { sitekey: string; callback: (token: string) => void; "expired-callback"?: () => void }
      ) => string;
      remove: (widgetId: string) => void;
    };
  }
}

const SCRIPT_ID = "cf-turnstile-script";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

/**
 * Cloudflare Turnstile widget for a plain <form action={serverAction}>.
 * Renders itself explicitly (rather than relying on Turnstile's automatic
 * div-scan) so it reliably reappears after a Next.js server-action redirect
 * back to the same page — and writes the verification token into a hidden
 * input named "cf-turnstile-response" that the surrounding <form> submits
 * like any other field. No client-side submit handling needed.
 *
 * Renders nothing if siteKey is empty, so this is a no-op until
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is set — safe to ship ahead of turning the
 * Cloudflare/Supabase side on.
 *
 * Until the check passes, the form's submit button(s) are disabled and a short
 * "checking" note shows, so nobody can submit early and get a "no captcha
 * token" error. If the widget hasn't produced a token after 20s (script
 * blocked, network trouble) the buttons are re-enabled so the form never gets
 * stuck; the server still rejects a missing token with a readable message.
 */
export default function Turnstile({ siteKey }: { siteKey: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const widgetId = useRef<string | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;

    const form = inputRef.current?.form ?? null;
    const setButtons = (disabled: boolean) => {
      form?.querySelectorAll<HTMLButtonElement>('button[type="submit"], button:not([type])').forEach((b) => {
        b.disabled = disabled;
      });
    };
    setButtons(true);
    const fallback = window.setTimeout(() => setButtons(false), 20000);

    function renderWidget() {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token: string) => {
          if (inputRef.current) inputRef.current.value = token;
          window.clearTimeout(fallback);
          setButtons(false);
          setVerified(true);
        },
        "expired-callback": () => {
          if (inputRef.current) inputRef.current.value = "";
          setButtons(true);
          setVerified(false);
        },
      });
    }

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = SCRIPT_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget, { once: true });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
      setButtons(false);
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // Widget's container may already be gone — safe to ignore.
        }
      }
    };
  }, [siteKey]);

  if (!siteKey) return null;

  return (
    <div className="field">
      <div ref={containerRef} />
      <input ref={inputRef} type="hidden" name="cf-turnstile-response" />
      {!verified && (
        <div aria-live="polite" style={{ marginTop: 6, fontSize: 12.5, color: "var(--ink-faint)" }}>
          Checking you&apos;re human — the button unlocks in a moment.
        </div>
      )}
    </div>
  );
}
