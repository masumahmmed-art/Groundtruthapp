/**
 * Longer explanations, folded away behind a small "How this works" link so
 * the screen shows the working parts first. Nothing is removed: one click
 * opens the full text. Not printed.
 */
export default function HowItWorks({ children, label = "How this works" }: { children: React.ReactNode; label?: string }) {
  return (
    <details className="how no-print">
      <summary>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7.2v4M8 4.8v.1" />
        </svg>
        {label}
      </summary>
      <div className="how-body">{children}</div>
    </details>
  );
}
