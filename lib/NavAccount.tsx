"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// The account end of the public site's header. Visitors see "Log in" and
// "Try free"; anyone already signed in (guests included) sees one button back
// to their projects instead.
//
// This only looks for the Supabase session cookie in the browser, so the
// marketing pages can stay static. It decides which button to show and nothing
// else: middleware.ts is what actually checks the session.
const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=[^;]/;

function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(SESSION_COOKIE.test(document.cookie)), []);
  return signedIn;
}

export function NavAccountButtons({ tryHref }: { tryHref: string }) {
  if (useSignedIn()) {
    return (
      <Link href="/dashboard" className="btn btn-primary btn-sm">
        My projects
      </Link>
    );
  }
  return (
    <>
      <Link href="/login" className="hp-nav-login">
        Log in
      </Link>
      <Link href={tryHref} className="btn btn-primary btn-sm">
        Try free
      </Link>
    </>
  );
}

export function NavAccountMenuLink() {
  return useSignedIn() ? <Link href="/dashboard">My projects</Link> : <Link href="/login">Log in</Link>;
}
