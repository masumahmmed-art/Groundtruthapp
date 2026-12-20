import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SiteFooterLinks } from "@/lib/SitePageShell";
import { getRegion } from "@/lib/region";

export const metadata: Metadata = {
  title: "Ground Truth Estimator — Cost Estimating & Cost Control for Civil Infrastructure",
  description:
    "Cost estimating and cost control software for Australian civil contractors — first-principles rates, drawing takeoff, risk-priced contingency and earned value in one place. Try it free, no sign-up.",
  // Fixes "Duplicate without user-selected canonical" in Search Console
  // (apex domain and www both serve this page; www is the real one).
  alternates: { canonical: "/" },
  openGraph: {
    title: "Ground Truth Estimator — Cost Estimating & Cost Control",
    description:
      "First-principles cost estimating and cost control for civil infrastructure projects, worldwide — real rates, actual costs, and earned value in one place.",
    url: "https://www.groundtruthestimator.com",
    siteName: "Ground Truth Estimator",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Ground Truth Estimator — Cost Estimating & Cost Control",
    description:
      "First-principles cost estimating and cost control for civil infrastructure projects, worldwide — real rates, actual costs, and earned value in one place.",
  },
};

// Structured data so search engines (and AI answer engines) understand
// exactly what this is, rather than inferring it from marketing prose.
// Update the "offers.price" field if/when this stops being free.
type Faq = { q: string; a: string; link?: { href: string; label: string } };

// Australian wording is the default (and what search engines index); US
// visitors get US terms. See lib/region.ts.
const getFaqs = (us: boolean): Faq[] => [
  {
    q: "Is it really free?",
    a: "Yes. Every feature is free while the product is shaped by its first users, with no credit card. Paid plans will come later, mainly for high-volume AI invoice reading. Nothing is ever charged without notice, and early-access workspaces keep everything they've built.",
    link: { href: "/pricing", label: "Pricing details" },
  },
  {
    q: "Do I have to sign up to try it?",
    a: "No. Try it free opens a working sample civil project in a private guest workspace in your browser. Change the rates and risks and watch the price move. To keep it, choose Save my workspace and add an email and password.",
  },
  {
    q: "Can I bring in the rates I already have?",
    a: us
      ? "Yes. Import your labor, equipment and material rates from Excel, or start from the built-in library of typical civil rates. You can export your estimates and a priced bid schedule to Excel at any time."
      : "Yes. Import your labour, plant and material rates from Excel, or start from the built-in library of typical civil rates. You can export your estimates and a priced bill of quantities to Excel at any time.",
  },
  {
    q: "What drawings can I measure from?",
    a: "PDF and DXF drawings. Lengths, areas and counts go straight into the estimate, and the drawings stay on your own computer.",
    link: { href: "/drawing-takeoff", label: "About drawing takeoff" },
  },
  {
    q: us ? "Can owners and engineers use it, not just contractors?" : "Can councils and consultants use it, not just contractors?",
    a: us
      ? "Yes. Any project can be a contractor bid or a client estimate. A client estimate shows the base estimate, P50 and P90 contingency from the risk register, outturn cost across the cash flow, the estimate stage with its typical accuracy range, and a comparison of bids against your engineer's estimate."
      : "Yes. Any project can be a contractor bid or a client estimate. A client estimate shows the base estimate, P50 and P90 contingency from the risk register, current and outturn cost across the financial years, the estimate stage with its typical accuracy range, and a comparison of tenders against the pre-tender estimate.",
    link: { href: "/try?mode=client", label: "Try the client sample" },
  },
  {
    q: "Where is my data stored, and who can see it?",
    a: us
      ? "Each company gets one private workspace that nobody outside your organization can see. Data is stored on Supabase servers in Singapore."
      : "Each company gets one private workspace that nobody outside your organisation can see. Data is stored on Supabase servers in Singapore.",
    link: { href: "/privacy", label: "Privacy policy" },
  },
  {
    q: us ? "Does it work for US projects?" : "Is it only for Australian work?",
    a: us
      ? "Yes. Workspaces can run in US dollars with feet, yards and tons, and the site risk lookups use FEMA flood maps, USGS seismic design values, USDA soil data and BLS price indexes for US sites. The sample project is a US subdivision bid in Wilmington, NC."
      : "It's built for Australian civil work, with AUD and GST, metric units, an ABN-checked supplier register and rates suited to state road authority and council tenders. Other currencies and imperial units are available, and the seismic and flood lookups also cover the United States.",
  },
];

const faqStructuredData = (faqs: Faq[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Ground Truth Estimator",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: "https://www.groundtruthestimator.com",
  description:
    "First-principles cost estimating and cost control for civil infrastructure projects, worldwide. Build labour, plant, and material rates into transparent build-ups, then track actual costs and earned value against the plan — backed by an itemised risk register and a risk-adjusted price range.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "AUD",
    description: "Free during early access",
  },
};

// Logged-in users skip the marketing page and go straight to work.
// Everyone else sees an explainer before being asked to sign up.
export default async function RootPage({ searchParams }: { searchParams: { region?: string } }) {
  const us = getRegion(searchParams.region) === "us";
  const w = (au: string, usText: string) => (us ? usText : au);
  const faqs = getFaqs(us);
  const tryHref = us ? "/try?region=us" : "/try";
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/dashboard");

  const I = {
    build: <path d="M4 20h16M6 20V10l6-5 6 5v10M10 20v-5h4v5" />,
    price: <path d="M12 3 2 20h20L12 3zM12 10v4M12 17.5v.5" />,
    track: <path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6" />,
    estimate: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" />,
    takeoff: <path d="M4 4h16v16H4zM4 9h16M9 9v11M13 13h4M13 16h3" />,
    rates: <path d="M4 6h16M4 12h16M4 18h10M18 16v4M16 18h4" />,
    risk: <path d="M4 19V5M4 19h16M7 15c3-1 4-7 6-7s3 5 6 6" />,
    cost: <path d="M12 3v18M16 7H10a2.5 2.5 0 0 0 0 5h4a2.5 2.5 0 0 1 0 5H8" />,
    excel: <path d="M5 3h10l4 4v14H5zM14 3v5h5M8.5 11l5 6M13.5 11l-5 6" />,
    region: <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
    open: <path d="M4 6h16M4 12h16M4 18h16M9 4v16" />,
  };
  const Icon = ({ d }: { d: JSX.Element }) => (
    <span className="hp-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24">{d}</svg>
    </span>
  );

  return (
    <div className="landing hp">
      {/* The hero photo is a CSS background, so the browser would only find it
          after the stylesheet loads. Preloading it (same size split as the CSS)
          lets it download alongside the HTML. */}
      <link rel="preload" as="image" href="/photos/hero-twilight.webp" media="(min-width: 901px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/photos/hero-twilight-sm.webp" media="(max-width: 900px)" fetchPriority="high" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData(faqs)) }}
      />

      <header className="hp-nav">
        <div className="hp-nav-inner">
          <Link href="/" className="landing-nav-brand" style={{ textDecoration: "none" }}>
            <span className="mark">GT</span>
            <span className="landing-nav-name">Ground Truth Estimator</span>
          </Link>
          <nav className="hp-nav-sections" aria-label="Sections">
            <a href="#product">Product</a>
            <a href="#how">How it works</a>
            <a href="#clients">{w("For clients", "For owners")}</a>
            <Link href="/pricing">Pricing</Link>
            <a href="#faq">FAQ</a>
          </nav>
          <nav className="hp-nav-actions" aria-label="Account">
            <Link href="/login" className="hp-nav-login">Log in</Link>
            <Link href={tryHref} className="btn btn-primary btn-sm">
              Try free
            </Link>
            <details className="hp-menu">
              <summary aria-label="Menu">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              </summary>
              <div className="hp-menu-panel">
                <a href="#product">Product</a>
                <a href="#how">How it works</a>
                <a href="#clients">{w("For clients", "For owners")}</a>
                <Link href="/pricing">Pricing</Link>
                <a href="#faq">FAQ</a>
                <Link href="/login">Log in</Link>
              </div>
            </details>
          </nav>
        </div>
      </header>

      <section className="hp-hero">
        <div className="hp-hero-inner">
          <p className="hp-eyebrow">
            Built for civil contractors, {w("clients", "owners")} &amp; {w("quantity surveyors", "estimators")}
          </p>
          <h1>
            Estimate with confidence.
            <br />
            Deliver with control.
          </h1>
          <p className="hp-lead">
            First-principles estimating, project risk analysis and cost control, built for civil construction.
          </p>
          <p className="hp-paths-label">Who are you estimating for?</p>
          <div className="hp-paths">
            <Link href={tryHref} className="hp-path">
              <span className="hp-path-tag">For contractors</span>
              <span className="hp-path-title">Price {w("tenders", "bids")} to win</span>
              <span className="hp-path-text">Build-ups, risk-priced contingency and margin, then cost control once you win.</span>
              <span className="hp-path-cta">Try free →</span>
            </Link>
            <Link href="/try?mode=client" className="hp-path">
              <span className="hp-path-tag">{w("For clients & consultants", "For owners & engineers")}</span>
              <span className="hp-path-title">Estimate for the owner</span>
              <span className="hp-path-text">Base estimate, P50 and P90, outturn cost and {w("tender", "bid")} comparison.</span>
              <span className="hp-path-cta">Try free →</span>
            </Link>
          </div>
          <p className="hp-hero-sub">
            <a href="#how">See how it works</a>
            <span aria-hidden="true">·</span>
            <span>No sign-up · No credit card</span>
          </p>
        </div>
        <figure className="hp-hero-shot">
          <span className="hp-frame-bar" aria-hidden="true"><i /><i /><i /></span>
          <Image
            src="/screens/dashboard.webp"
            alt="Project dashboard in Ground Truth Estimator: direct cost, risk allowance, contract price and total project cost, with cost broken down by category"
            width={2400}
            height={1500}
            sizes="(max-width: 1288px) 96vw, 1240px"
            priority
          />
        </figure>
      </section>

      <section className="hp-sources" aria-label="Public data behind the risk lookups">
        <span>Site risk lookups use public data from</span>
        <ul>
          {us ? (
            <>
              <li>USGS seismic</li>
              <li>FEMA flood maps</li>
              <li>USDA soil survey</li>
              <li>BLS price indexes</li>
              <li>Open-Meteo weather history</li>
            </>
          ) : (
            <>
              <li>Open-Meteo weather history</li>
              <li>Geoscience Australia</li>
              <li>CSIRO soils</li>
              <li>USGS seismic</li>
              <li>FEMA flood maps</li>
            </>
          )}
        </ul>
      </section>

      <section className="hp-section" id="how" aria-labelledby="how-title">
        <p className="hp-kicker">How it works</p>
        <h2 id="how-title">From first rate to final cost</h2>
        <ol className="hp-steps">
          <li>
            <img className="hp-step-art" src="/photos/estimator.webp" alt="An estimator in a site office building up rates on two screens" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <div className="hp-step-body">
              <span className="hp-step-num">01 · Build</span>
              <h3>Build the estimate</h3>
              <p>Rates from your own crews, {w("plant", "equipment")} and materials, with quantities measured off the drawings.</p>
            </div>
          </li>
          <li>
            <img className="hp-step-art" src="/photos/site-risk.webp" alt="An excavator digging a stormwater trench on a wet civil site" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <div className="hp-step-body">
              <span className="hp-step-num">02 · Price</span>
              <h3>Price the risk</h3>
              <p>Weather, ground and market risks from public data, simulated into a P10–P90 price range.</p>
            </div>
          </li>
          <li>
            <img className="hp-step-art" src="/photos/site-team.webp" alt="Two site engineers reviewing the schedule on a tablet" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <div className="hp-step-body">
              <span className="hp-step-num">03 · Track</span>
              <h3>Track the job</h3>
              <p>Actual cost, progress and earned value against the estimate, while the job is still running.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="hp-section hp-section-alt" id="product" aria-labelledby="product-title">
        <p className="hp-kicker">The product</p>
        <h2 id="product-title">See exactly where the number comes from</h2>
        <div className="hp-showcase">
          <div className="hp-row">
            <div className="hp-row-copy">
              <p className="hp-row-tag">Cost estimating</p>
              <h3>Every rate, built from first principles</h3>
              <p>Line items are assembled from crews, {w("plant", "equipment")} and materials, so you can show how every number was made.</p>
              <ul className="hp-checks">
                <li>Reusable rate library, or import from Excel</li>
                <li>Quantities straight off PDF and DXF drawings</li>
                <li>Priced {w("bill of quantities", "bid schedule")} export to Excel</li>
              </ul>
            </div>
            <figure className="hp-frame">
              <span className="hp-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image src="/screens/estimate.webp" alt="Bill of quantities grouped by work category, with quantities, unit rates and line totals" width={1600} height={1000} sizes="(max-width: 900px) 94vw, 700px" />
            </figure>
          </div>
          <div className="hp-row hp-row-flip">
            <div className="hp-row-copy">
              <p className="hp-row-tag">Risk management</p>
              <h3>Price the risks, not a flat 10%</h3>
              <p>Each risk gets a probability and a cost. A Monte Carlo simulation turns the register into a price range you can defend.</p>
              <ul className="hp-checks">
                <li>Weather, flood, soil and seismic lookups for the site</li>
                <li>Market escalation from published price indexes</li>
                <li>Best case, expected and P90 price</li>
              </ul>
            </div>
            <figure className="hp-frame">
              <span className="hp-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image src="/screens/risk.webp" alt="Risk register with probabilities, cost impacts and site risk lookups" width={1600} height={1000} sizes="(max-width: 900px) 94vw, 700px" />
            </figure>
          </div>
          <div className="hp-row">
            <div className="hp-row-copy">
              <p className="hp-row-tag">Cost control</p>
              <h3>Stay on budget once the job is won</h3>
              <p>The estimate becomes the budget. Log actual cost and progress against the same line items and see drift early.</p>
              <ul className="hp-checks">
                <li>Budget, earned value and actual cost side by side</li>
                <li>% complete per line item, entered as work happens</li>
                <li>A clear record for cost-plus and {w("day-works", "T&M")} jobs</li>
              </ul>
            </div>
            <figure className="hp-frame">
              <span className="hp-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image src="/screens/earned-value.webp" alt="Earned value tab: budget, earned value and actual cost, with percent complete for each line item" width={1600} height={1000} sizes="(max-width: 900px) 94vw, 700px" />
            </figure>
          </div>
        </div>
        <p className="hp-note">Screens from the sample projects. Illustrative figures only.</p>
      </section>

      <section className="hp-section" id="clients" aria-labelledby="clients-title">
        <div className="hp-row hp-row-flip">
          <div className="hp-row-copy">
            <p className="hp-row-tag">{w("For clients & consultants", "For owners & engineers")}</p>
            <h3 id="clients-title">
              {w("Estimate the project the way funding bodies ask for it", "Engineer's estimates with real risk ranges")}
            </h3>
            <p>
              {w(
                "Switch any project to a client estimate: base estimate, P50 and P90 contingency, and outturn cost across the financial years.",
                "Switch any project to a client estimate: base estimate, P50 and P90 contingency, and cost escalated to the year it's spent."
              )}
            </p>
            <ul className="hp-checks">
              <li>{w("Strategic to pre-tender stages, with accuracy ranges", "Planning to engineer's estimate, with accuracy ranges")}</li>
              <li>Escalation to outturn across the cash flow</li>
              <li>{w("Tenders compared against the pre-tender estimate", "Bids compared against the engineer's estimate")}</li>
            </ul>
            <p className="hp-row-cta">
              <Link href="/try?mode=client" className="btn">
                Try the client sample →
              </Link>
            </p>
          </div>
          <figure className="hp-frame">
            <span className="hp-frame-bar" aria-hidden="true"><i /><i /><i /></span>
            <Image src="/screens/client-estimate.webp" alt="Client estimate summary with base estimate, P50 and P90 current and outturn cost, and estimate stage" width={1600} height={1000} sizes="(max-width: 900px) 94vw, 700px" />
          </figure>
        </div>
      </section>

      <section className="hp-section hp-section-alt" id="features" aria-labelledby="features-title">
        <p className="hp-kicker">Features</p>
        <h2 id="features-title">Everything from {w("tender", "bid")} to final cost</h2>
        <div className="hp-features">
          <div className="hp-feature"><Icon d={I.estimate} /><h3>First-principles estimating</h3><p>Every line built from {w("labour, plant", "labor, equipment")} and materials, not a lump sum.</p></div>
          <div className="hp-feature"><Icon d={I.takeoff} /><h3>Drawing takeoff</h3><p>Measure lengths, areas and counts on PDF or DXF drawings.</p></div>
          <div className="hp-feature"><Icon d={I.rates} /><h3>Rate libraries</h3><p>Set rates once and reuse them on every project.</p></div>
          <div className="hp-feature"><Icon d={I.risk} /><h3>Risk analysis</h3><p>Site risk lookups and a Monte Carlo price range.</p></div>
          <div className="hp-feature"><Icon d={I.cost} /><h3>Cost tracking</h3><p>Actual cost, progress and earned value against the estimate.</p></div>
          <div className="hp-feature"><Icon d={I.excel} /><h3>Excel in and out</h3><p>Import your rates and export priced {w("schedules", "bid schedules")} to Excel.</p></div>
        </div>
      </section>

      <section className="hp-section" aria-labelledby="why-title">
        <p className="hp-kicker">Why Ground Truth</p>
        <h2 id="why-title">Built for the realities of civil construction</h2>
        <div className="hp-why">
          <div><Icon d={I.region} /><h3>{w("Built for Australian civil work", "Built for civil work")}</h3><p>{w("AUD and GST, metric units, ABN checks and state road authority rates.", "US dollars, imperial units and US public data for site risk.")}</p></div>
          <div><Icon d={I.open} /><h3>Transparent rates</h3><p>Every rate shows the crews, {w("plant", "equipment")} and output behind it.</p></div>
          <div><Icon d={I.price} /><h3>Risk-adjusted pricing</h3><p>Contingency you can point to, risk by risk.</p></div>
          <div><Icon d={I.track} /><h3>Estimate-to-actual visibility</h3><p>The {w("tender", "bid")} budget carries straight into cost control.</p></div>
        </div>
      </section>

      <section className="hp-section hp-section-alt" id="faq" aria-labelledby="faq-title">
        <p className="hp-kicker">FAQ</p>
        <h2 id="faq-title">Questions contractors ask</h2>
        <div className="home-faq">
          {faqs.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
              {f.link ? (
                <p>
                  <Link href={f.link.href}>{f.link.label} →</Link>
                </p>
              ) : null}
            </details>
          ))}
        </div>
      </section>

      <section className="landing-band hp-band">
        <h2>Better estimates. Better project control.</h2>
        <p>Start with a working civil project. No credit card required.</p>
        <Link href={tryHref} className="btn btn-primary">
          Try Ground Truth free
        </Link>
      </section>

      <nav className="landing-foot-links" aria-label="Learn more">
        <Link href="/cost-estimating-software">Cost estimating software</Link>
        <Link href="/drawing-takeoff">PDF drawing takeoff</Link>
        <Link href="/risk-register">Risk register &amp; contingency</Link>
        <Link href="/earned-value-management">Earned value management</Link>
        <Link href="/methvin-alternative">Compare: Methvin</Link>
        <a href="/GroundTruthEstimatorUserGuide.pdf">User guide (PDF)</a>
      </nav>
      <SiteFooterLinks />
      <footer className="landing-foot">
        <div className="landing-nav-brand">
          <span className="mark">GT</span>
          <span className="landing-nav-name">Ground Truth Estimator</span>
        </div>
        <p className="landing-fineprint">Cost estimating and cost control for civil infrastructure projects.</p>
      </footer>
    </div>
  );
}
