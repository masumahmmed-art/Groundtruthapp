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
 */
export default function DeleteButton({
  onConfirm,
  message = "Delete this item?",
  confirmLabel = "Delete",
  title = "Delete",
  disabled,
}: {
  onConfirm?: () => void;
  /** The question shown in the prompt. Can explain what else happens. */
  message?: React.ReactNode;
  confirmLabel?: string;
  /** Tooltip and screen-reader label for the bin icon. */
  title?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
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
  }, [open]);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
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

  function confirm() {
    setOpen(false);
    if (onConfirm) onConfirm();
    else btnRef.current?.form?.requestSubmit();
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
          setOpen((v) => !v);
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
            <div className="confirm-pop-actions">
              <button ref={cancelRef} type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-sm btn-danger-solid" onClick={confirm}>
                {confirmLabel}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
