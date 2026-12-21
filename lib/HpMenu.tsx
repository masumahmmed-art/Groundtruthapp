"use client";

import { useRef } from "react";

// The phone menu (a <details> dropdown). Closes itself when a link in it is
// tapped, so jumping to a section on the same page doesn't leave it open.
export default function HpMenu({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details className="hp-menu" ref={ref}>
      <summary aria-label="Menu">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </summary>
      <div
        className="hp-menu-panel"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) ref.current?.removeAttribute("open");
        }}
      >
        {children}
      </div>
    </details>
  );
}
