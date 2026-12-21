import Link from "next/link";
import HpMenu from "./HpMenu";

// The one header for every public page (home, pricing, about, the feature
// pages, privacy, terms). Same menu everywhere, so a visitor can always jump
// straight to any part of the site instead of clicking from page to page.
//
// On the homepage the section links stay on the page (#product); everywhere
// else they lead back to that section of the homepage (/#product).

type Current = "pricing" | "about" | null;

export default function MarketingNav({
  home = false,
  tryHref = "/try",
  clientsLabel = "For clients",
  current = null,
}: {
  home?: boolean;
  tryHref?: string;
  clientsLabel?: string;
  current?: Current;
}) {
  const s = (id: string) => (home ? `#${id}` : `/#${id}`);
  const items: { href: string; label: string; key?: Current }[] = [
    { href: s("product"), label: "Product" },
    { href: s("how"), label: "How it works" },
    { href: s("clients"), label: clientsLabel },
    { href: "/pricing", label: "Pricing", key: "pricing" },
    { href: s("faq"), label: "FAQ" },
  ];
  const link = (it: (typeof items)[number]) => {
    const props = it.key && it.key === current ? { "aria-current": "page" as const } : {};
    return it.href.startsWith("#") ? (
      <a key={it.label} href={it.href} {...props}>
        {it.label}
      </a>
    ) : (
      <Link key={it.label} href={it.href} {...props}>
        {it.label}
      </Link>
    );
  };

  return (
    <header className="hp-nav">
      <div className="hp-nav-inner">
        <Link href="/" className="landing-nav-brand" style={{ textDecoration: "none" }}>
          <span className="mark">GT</span>
          <span className="landing-nav-name">Ground Truth Estimator</span>
        </Link>
        <nav className="hp-nav-sections" aria-label="Site">
          {items.map(link)}
        </nav>
        <nav className="hp-nav-actions" aria-label="Account">
          <Link href="/login" className="hp-nav-login">
            Log in
          </Link>
          <Link href={tryHref} className="btn btn-primary btn-sm">
            Try free
          </Link>
          <HpMenu>
            {items.map(link)}
            <Link href="/login">Log in</Link>
          </HpMenu>
        </nav>
      </div>
    </header>
  );
}
