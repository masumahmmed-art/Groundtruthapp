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

  return (
    <div className="landing">
      {/* The hero photo is a CSS background, so the browser would only find it
          after the stylesheet loads. Preloading it (same size split as the CSS)
          lets it download alongside the HTML: it's the page's largest paint. */}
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

      <header className="landing-nav home-nav">
        <Link href="/" className="landing-nav-brand" style={{ textDecoration: "none" }}>
          <span className="mark">GT</span>
          <span className="landing-nav-name">Ground Truth Estimator</span>
        </Link>
        <nav className="home-nav-sections" aria-label="Sections">
          <a href="#product">Product</a>
          <a href="#how">How it works</a>
          <a href="#clients">{w("For clients", "For owners")}</a>
          <Link href="/pricing">Pricing</Link>
          <a href="#faq">FAQ</a>
          <Link href="/about">About</Link>
        </nav>
        <nav className="landing-nav-links" aria-label="Account">
          <Link href="/login">Log in</Link>
          <Link href={tryHref} className="btn btn-primary btn-sm">
            Try it free
          </Link>
        </nav>
      </header>

      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-hero-copy">
            <p className="home-hero-eyebrow">Built for civil contractors, {w("clients", "owners")} &amp; {w("quantity surveyors", "estimators")}</p>
            <h1>
              Build estimates from the ground up — not from a <span className="nowrap">gut-feel</span>{" "}
              <span className="nowrap">{w("per-metre", "per-foot")}</span> rate.
            </h1>
            <p className="home-hero-lead">
              First-principles cost estimating for civil infrastructure, from real rates and a real risk register. Built for both
              sides of the job: the contractor pricing it, and the {w("client", "owner")} budgeting for it.
            </p>
            <p className="home-paths-label">Who are you estimating for?</p>
            <div className="home-paths">
              <Link href={tryHref} className="home-path">
                <span className="home-path-tag">For contractors</span>
                <span className="home-path-title">Price {w("tenders", "bids")} to win</span>
                <span className="home-path-text">
                  Build-ups from crews, {w("plant", "equipment")} and materials, risk-priced contingency and margin, then cost control once you win.
                </span>
                <span className="home-path-cta">Try the contractor sample →</span>
              </Link>
              <Link href="/try?mode=client" className="home-path">
                <span className="home-path-tag">{w("For clients & consultants", "For owners & engineers")}</span>
                <span className="home-path-title">Estimate for the owner</span>
                <span className="home-path-text">
                  Base estimate, P50 and P90 contingency, outturn cost, estimate stage and {w("tender", "bid")} comparison.
                </span>
                <span className="home-path-cta">Try the client sample →</span>
              </Link>
            </div>
            <p className="home-hero-fineprint">
              Each opens a working sample project in seconds, no sign-up · Free during early access · No credit card
            </p>
            <p className="home-hero-links">
              <Link href="/signup">Create your workspace →</Link>
              <Link href="/methvin-alternative">Switching from Methvin? See how it compares →</Link>
            </p>
          </div>

          <div className="home-hero-shots">
            <Image
              className="home-shot home-shot-back-left"
              src="/home-risk-register.webp"
              alt="Risk register with weather, geotechnical and market-escalation lookups"
              width={1000}
              height={1073}
              sizes="(max-width: 900px) 0px, 360px"
            />
            <Image
              className="home-shot home-shot-back-right"
              src="/home-estimate-summary.webp"
              alt="Estimate summary with direct cost, risk allowance, contract price and a risk-adjusted price range"
              width={1000}
              height={842}
              sizes="(max-width: 900px) 0px, 360px"
            />
            <Image
              className="home-shot home-shot-front"
              src="/home-earned-value.webp"
              alt="Earned value tracking: budget, earned value and actual cost, with % complete per line item"
              width={1400}
              height={1088}
              sizes="(max-width: 900px) 92vw, 560px"
              priority
            />
          </div>
        </div>
        <p className="home-hero-note">Screens from a sample project — illustrative figures only.</p>
      </section>

      <section className="home-sources" aria-label="Public data behind the risk lookups">
        <span className="home-sources-label">Site risk lookups use public data from</span>
        <ul>
          <li>Open-Meteo weather history</li>
          {us ? (
            <>
              <li>USGS seismic</li>
              <li>FEMA flood maps</li>
              <li>USDA soil survey</li>
              <li>BLS price indexes</li>
            </>
          ) : (
            <>
              <li>Geoscience Australia</li>
              <li>CSIRO soils</li>
              <li>USGS seismic</li>
              <li>FEMA flood maps</li>
              <li>ABN Lookup</li>
            </>
          )}
        </ul>
      </section>

      <section className="home-section" id="how" aria-labelledby="how-title">
        <p className="home-section-eyebrow">How it works</p>
        <h2 id="how-title">From first rate to final cost, in one place</h2>
        <ol className="home-steps">
          <li>
            <img className="home-step-art" src="/photos/estimator.webp" alt="An estimator in a site office building up rates on two screens, with drawings and a hard hat on the desk" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <span className="home-step-num">01</span>
            <h3>Build your rates</h3>
            <p>
              Set up crews, {w("plant", "equipment")} and materials once, or import the rates you already keep in Excel. Every rate is
              built from real resources and output, so you can see exactly where the number comes from.
            </p>
          </li>
          <li>
            <img className="home-step-art" src="/photos/site-risk.webp" alt="An excavator digging a stormwater trench on a wet, overcast civil site" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <span className="home-step-num">02</span>
            <h3>Price the job and its risks</h3>
            <p>
              Measure quantities off the drawings, then price the risks. Wet weather comes from the site&apos;s
              rainfall history, and a Monte Carlo simulation gives you a P10–P90 price range to stand behind.
            </p>
          </li>
          <li>
            <img className="home-step-art" src="/photos/site-team.webp" alt="Two site engineers in hi-vis reviewing the schedule on a tablet in front of a bridge under construction" width={750} height={500} loading="lazy" decoding="async" fetchPriority="low" />
            <span className="home-step-num">03</span>
            <h3>Track cost once you win</h3>
            <p>
              Log actual cost against the same rates, record progress, and watch earned value and variance as the
              job runs. That record is exactly what cost-plus and {w("day-works", "T&M")} jobs need.
            </p>
          </li>
        </ol>
      </section>

      <section className="home-section" id="product" aria-labelledby="product-title">
        <p className="home-section-eyebrow">The product</p>
        <h2 id="product-title">See exactly where the number comes from</h2>
        <div className="home-showcase">
          <div className="home-showcase-row">
            <div className="home-showcase-copy">
              <p className="home-showcase-tag">Estimate summary</p>
              <h3>Know where every dollar of the price sits</h3>
              <p>
                The summary pulls the whole build-up together, so you can explain the price to a director or a
                client without opening a single spreadsheet.
              </p>
              <ul className="home-callouts">
                <li><b>Direct cost to contract price</b> Risk allowance and margin shown as separate lines</li>
                <li><b>Cost by work category</b> {w("Earthworks, pavements", "Earthwork, paving")}, drainage and structures at a glance</li>
                <li><b>{w("Labour, plant and materials", "Labor, equipment and materials")}</b> The resource split behind every rate</li>
                <li><b>Price range</b> Best case, expected and worst case from the risk simulation</li>
              </ul>
            </div>
            <figure className="home-frame">
              <span className="home-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image
                src="/home-estimate-summary.webp"
                alt="Estimate summary showing direct cost, risk allowance, contract price, cost by work category and resource type, and the risk-adjusted price range"
                width={1000}
                height={842}
                sizes="(max-width: 900px) 92vw, 620px"
              />
            </figure>
          </div>
          <div className="home-showcase-row home-showcase-row-flip">
            <div className="home-showcase-copy">
              <p className="home-showcase-tag">Risk register</p>
              <h3>Price the risks, not a flat 10%</h3>
              <p>
                Each risk gets a probability and a cost impact. Site lookups use public data, so the wet-weather
                and ground allowances come from the site itself rather than from memory.
              </p>
              <ul className="home-callouts">
                <li><b>Weather</b> Month-by-month rainfall history for the site&apos;s location</li>
                <li><b>Ground and site</b> Geotechnical, flood and seismic lookups</li>
                <li><b>Market escalation</b> Fuel and material price movement over the job</li>
                <li><b>Straight into the price</b> Allowances roll into the risk-adjusted range</li>
              </ul>
            </div>
            <figure className="home-frame">
              <span className="home-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image
                src="/home-risk-register.webp"
                alt="Risk register with weather, geotechnical and market-escalation risks, site investigation level and a monthly rainfall chart"
                width={1000}
                height={1073}
                sizes="(max-width: 900px) 92vw, 620px"
              />
            </figure>
          </div>
          <div className="home-showcase-row">
            <div className="home-showcase-copy">
              <p className="home-showcase-tag">Cost control</p>
              <h3>Stay on budget once the job is won</h3>
              <p>
                The estimate becomes the budget. Log progress and actual cost against the same line items, and see
                drift early. That record is what cost-plus and {w("day-works", "T&M")} jobs need.
              </p>
              <ul className="home-callouts">
                <li><b>Budget, earned value, actual cost</b> The three numbers that tell you where the job stands</li>
                <li><b>% complete per line item</b> Entered as work happens on site</li>
                <li><b>{w("Programme and positions", "Schedule and positions")}</b> Planned value from the {w("programme", "schedule")}, for schedule and cost variance</li>
              </ul>
            </div>
            <figure className="home-frame">
              <span className="home-frame-bar" aria-hidden="true"><i /><i /><i /></span>
              <Image
                src="/home-earned-value.webp"
                alt="Earned value tracking with budget, earned value and actual cost, and percent complete for each line item"
                width={1400}
                height={1088}
                sizes="(max-width: 900px) 92vw, 620px"
              />
            </figure>
          </div>
        </div>
        <p className="home-hero-note home-showcase-note">Screens from a sample project — illustrative figures only.</p>
      </section>

      <section className="home-video" id="demo" aria-labelledby="demo-title">
        <h2 id="demo-title">See how it works in 50 seconds</h2>
        <video
          className="home-video-player"
          src="/gte-demo.mp4"
          poster="/gte-demo-poster.webp"
          controls
          muted
          playsInline
          preload="none"
          width={1280}
          height={720}
        >
          A short walkthrough: build a rate from crews and {w("plant", "equipment")}, price the risks, roll up to a contract price, then track
          earned value on site.
        </video>
      </section>

      <div className="home-section home-section-head" id="features">
        <p className="home-section-eyebrow">Features</p>
        <h2>Everything from {w("tender", "bid")} to final cost</h2>
      </div>
      <section className="landing-features" aria-label="Features">
        <div className="feature-card" style={{ borderTopColor: "var(--cat-earth)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-earth)" }}>
            Rate library
          </span>
          <h3>Your own rates, reused everywhere</h3>
          <p>
            Import the rates you already keep in Excel, or start from a library of typical{" "}
            {w("Australian", "US")} civil rates. Every project draws from the same source, so estimates stay
            consistent as your real costs change.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--accent)" }}>
          <span className="feature-tag" style={{ color: "var(--accent-text)" }}>
            Drawing takeoff
          </span>
          <h3>Quantities straight off the drawing</h3>
          <p>
            Measure lengths, areas, and counts on your PDF or DXF drawings, with a scale for every
            page and a live running total, then send them into the estimate.{" "}
            <Link href="/drawing-takeoff">How takeoff works</Link>
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-pave)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-pave)" }}>
            Build-up estimating
          </span>
          <h3>Costs built from first principles</h3>
          <p>
            Every line item is assembled from its actual {w("labour, plant,", "labor, equipment,")} and material
            components — not typed in as a lump sum you can&apos;t defend later.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-drain)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-drain)" }}>
            Risk register
          </span>
          <h3>Contingency you can point to</h3>
          <p>
            Track project-level risk items alongside the estimate itself — with live
            geotechnical and weather lookups for your site — so contingency is a
            considered number, not a round-up at the end.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-struct)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-struct)" }}>
            Cost breakdown
          </span>
          <h3>See where the number comes from</h3>
          <p>
            A stacked breakdown of {w("labour, plant,", "labor, equipment,")} material, and markup for every
            project, so you can explain and defend a price at a glance, then export a priced
            {w("Bill of Quantities", "bid schedule")} to Excel for your {w("tender", "bid")}.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--warning)" }}>
          <span className="feature-tag" style={{ color: "var(--warning)" }}>
            Risk-adjusted price range
          </span>
          <h3>A range you can defend, not a guess</h3>
          <p>
            Every risk in the register feeds a simulation of thousands of possible
            outcomes, giving you a best case, an expected case, and a worst case — a
            credible range for a client or {w("tender panel", "owner")}, not one number that quietly
            hides the uncertainty.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-earth)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-earth)" }}>
            {w("Programme", "Schedule")} &amp; Positions
          </span>
          <h3>Schedule the work, register who&apos;s running it</h3>
          <p>
            Give each category a planned start and end date — link one to another&apos;s
            finish the way Microsoft Project&apos;s Predecessor field does — and register
            every site or support role&apos;s Wage or Salaried rate, ready to compare
            against real cost.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-pave)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-pave)" }}>
            Actuals &amp; Earned Value
          </span>
          <h3>Track real cost and progress, not just the estimate</h3>
          <p>
            Log real {w("Labour, Plant,", "Labor, Equipment,")} Material, and Subcontract cost against the same
            Rate Library used in the estimate, record % complete as work happens, and
            see Earned Value and Actual Cost — so the number you defended at {w("tender", "bid time")}
            keeps being checked against the job.
          </p>
        </div>
      </section>

      <section className="home-section" aria-labelledby="compare-title">
        <p className="home-section-eyebrow">Why switch</p>
        <h2 id="compare-title">The spreadsheet way, and the Ground Truth way</h2>
        <div className="home-compare" role="table" aria-label="Spreadsheet estimating compared with Ground Truth Estimator">
          <div className="home-compare-row home-compare-head" role="row">
            <span role="columnheader">The usual way</span>
            <span role="columnheader">With Ground Truth</span>
          </div>
          <div className="home-compare-row" role="row">
            <span role="cell">{w("Per-metre", "Per-foot")} rates copied from the last job</span>
            <span role="cell">Rates built from crews, {w("plant", "equipment")} and output you can show line by line</span>
          </div>
          <div className="home-compare-row" role="row">
            <span role="cell">A flat 10% contingency added at the end</span>
            <span role="cell">Risks priced one by one, with a P10–P90 range from simulation</span>
          </div>
          <div className="home-compare-row" role="row">
            <span role="cell">Wet weather allowed for by gut feel</span>
            <span role="cell">Wet weather worked out from the site&apos;s rainfall history</span>
          </div>
          <div className="home-compare-row" role="row">
            <span role="cell">Estimate in one file, actual costs in another</span>
            <span role="cell">Actual cost and earned value tracked against the same rates</span>
          </div>
        </div>
      </section>

      <section className="home-section" id="clients" aria-labelledby="clients-title">
        <p className="home-section-eyebrow">{w("For clients & consultants", "For owners & engineers")}</p>
        <h2 id="clients-title">
          {w("Estimate the project the way funding bodies ask for it", "Engineer's estimates with real risk ranges")}
        </h2>
        <p className="home-section-lead">
          {w(
            "Switch any project to a client estimate and the same rates, quantities and risk register become an owner's estimate: base estimate, P50 and P90 contingency, and outturn cost. Projects seeking Commonwealth funding must present both a P50 and a P90 estimate.",
            "Switch any project to a client estimate and the same rates, quantities and risk register become an owner's estimate: base estimate, P50 and P90 contingency instead of a flat percentage, and cost escalated to the year it's spent."
          )}
        </p>
        <div className="home-trust">
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16M7 15c3-1 4-7 6-7s3 5 6 6" /></svg></span>
            <h3>P50 and P90 contingency</h3>
            <p>The risk register&apos;s Monte Carlo simulation, read as the P50 and P90 contingency on top of the base estimate.</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h4v-5H4zM10 18h4V9h-4zM16 18h4V5h-4zM3 21h18" /></svg></span>
            <h3>Outturn cost</h3>
            <p>{w("Spread the spend across financial years and escalate it, for current and outturn P50 and P90.", "Spread the spend across years and escalate it, for current and outturn P50 and P90.")}</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-6 4 3 4-8 4 4M4 4v16h16" /></svg></span>
            <h3>Estimate stages</h3>
            <p>{w("Strategic, concept, detailed design or pre-tender,", "Planning, preliminary engineering, design or engineer's estimate,")} each with its typical accuracy range.</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5" /></svg></span>
            <h3>{w("Tender comparison", "Bid comparison")}</h3>
            <p>{w("Enter tenders as they arrive and see each one against the pre-tender estimate, with big gaps flagged.", "Enter bids as they arrive and see each one against the engineer's estimate, with big gaps flagged.")}</p>
          </div>
        </div>
        <p className="home-section-cta">
          <Link href="/try?mode=client" className="btn">
            {w("Try the council road upgrade sample", "Try the client estimate sample")} →
          </Link>
        </p>
      </section>

      <section className="home-section" aria-labelledby="realities-title">
        <p className="home-section-eyebrow">Why Ground Truth</p>
        <h2 id="realities-title">Built for the realities of civil construction</h2>
        <div className="home-trust">
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6" /></svg></span>
            <h3>Designed for civil contractors</h3>
            <p>Roads, drainage, earthworks, structures and utilities, priced the way civil jobs are actually built.</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h6M17 14l3 3-3 3M20 17h-6" /></svg></span>
            <h3>First-principles estimating</h3>
            <p>Every rate is built from crews, {w("plant", "equipment")}, materials and output, so you can show how the number was made.</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20L12 3zM12 10v4M12 17.5v.5" /></svg></span>
            <h3>Project-level risk visibility</h3>
            <p>Risks are priced one by one with a P10–P90 range, so contingency is a decision you can defend.</p>
          </div>
          <div className="home-trust-item">
            <span className="home-trust-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6" /></svg></span>
            <h3>Estimate-to-actual control</h3>
            <p>The {w("tender", "bid")} budget carries straight into progress, actual cost and earned value once you win.</p>
          </div>
        </div>
      </section>

      <section className="home-section" id="faq" aria-labelledby="faq-title">
        <p className="home-section-eyebrow">FAQ</p>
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

      <section className="landing-band">
        <h2>See it on a real project first.</h2>
        <p>
          Open the sample civil project, change the rates and risks, and watch the price move.
          When you&apos;re ready, bring in your own rates and estimate your next {w("tender", "bid")}.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link href={tryHref} className="btn btn-primary">
            Try it free — no sign-up
          </Link>
          <Link href="/signup" className="btn">
            Create your workspace
          </Link>
        </div>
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
