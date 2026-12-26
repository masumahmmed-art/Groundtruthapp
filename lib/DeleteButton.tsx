"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A quiet bin icon for deleting a row, with an "Are you sure?" prompt.
 *
 * The prompt opens next to the icon and is drawn on the page body (fixed
 * position), so a table that scrolls or clips its overflow can't hide it.
 * Clicks inside never reach the row underneath (rows that open on click,
 * like the Estimate tab's line items, stay closed).
 *
 * Pass `onConfirm` for a normal delete. Leave it out inside a <form> (e.g. a
 * server action) and confirming submits that form instead.
 *
 * `onConfirm` may return a promise: the prompt then stays open with a
 * "Deleting…" button until it settles, and if it rejects, the error is shown
 * in the prompt (so a failed delete is never reported as done). Throw an
 * Error with a readable message from onConfirm for that.
 */
export default function DeleteButton({
  onConfirm,
  message = "Delete this item?",
  confirmLabel = "Delete",
  title = "Delete",
  disabled,
}: {
  onConfirm?: () => void | Promise<unknown>;
  /** The question shown in the prompt. Can explain what else happens. */
  message?: React.ReactNode;
  confirmLabel?: string;
  /** Tooltip and screen-reader label for the bin icon. */
  title?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const [pos, setPos] = useState<{ top: number; right: number; above: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  function place() {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const above = r.bottom + 120 > window.innerHeight;
    setPos({ top: above ? r.top - 6 : r.bottom + 6, right: Math.max(8, window.innerWidth - r.right), above });
  }

  useLayoutEffect(() => {
    if (open) place();
    else setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (busyRef.current || popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onMove = () => place();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  async function confirm() {
    if (busy) return;
    if (!onConfirm) {
      setOpen(false);
      btnRef.current?.form?.requestSubmit();
      return;
    }
    let result: void | Promise<unknown>;
    try {
      result = onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete. Please try again.");
      return;
    }
    if (!result || typeof (result as Promise<unknown>).then !== "function") {
      setOpen(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await result;
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't delete. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={"row-delete" + (open ? " is-open" : "")}
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (!busy) setOpen((v) => !v);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={typeof message === "string" ? message : "Confirm delete"}
            className="confirm-pop"
            style={{ top: pos.top, right: pos.right, transform: pos.above ? "translateY(-100%)" : undefined }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <p>{message}</p>
            {error && (
              <p role="alert" className="confirm-pop-error">
                {error}
              </p>
            )}
            <div className="confirm-pop-actions">
              <button ref={cancelRef} type="button" className="btn btn-sm" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-sm btn-danger-solid" disabled={busy} aria-busy={busy || undefined} onClick={confirm}>
                {busy ? "Deleting…" : error ? "Try again" : confirmLabel}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
