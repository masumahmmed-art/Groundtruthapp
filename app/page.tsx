import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SiteFooterLinks } from "@/lib/SitePageShell";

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
export default async function RootPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/dashboard");

  return (
    <div className="landing">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <header className="landing-nav home-nav">
        <Link href="/" className="landing-nav-brand" style={{ textDecoration: "none" }}>
          <span className="mark">GT</span>
          <span className="landing-nav-name">Ground Truth Estimator</span>
        </Link>
        <nav className="home-nav-sections" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <Link href="/pricing">Pricing</Link>
          <Link href="/methvin-alternative">Compare</Link>
        </nav>
        <nav className="landing-nav-links" aria-label="Account">
          <Link href="/login">Log in</Link>
          <Link href="/try" className="btn btn-primary btn-sm">
            Try it free
          </Link>
        </nav>
      </header>

      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-hero-copy">
            <p className="home-hero-eyebrow">Built in Australia for civil contractors &amp; quantity surveyors</p>
            <h1>
              Build estimates from the ground up — not from a <span className="nowrap">gut-feel</span>{" "}
              <span className="nowrap">per-metre</span> rate.
            </h1>
            <p className="home-hero-lead">
              First-principles cost estimating and cost control for civil infrastructure. Labour,
              plant, and material rates assemble into build-ups, get stress-tested against a real
              risk register, then carry through to actual cost and earned value once work starts.
            </p>
            <div className="home-hero-cta">
              <Link href="/try" className="btn btn-primary">
                Try it now — no sign-up
              </Link>
              <Link href="/signup" className="btn">
                Create your workspace
              </Link>
            </div>
            <p className="home-hero-fineprint">
              Opens a working sample civil project in seconds · Free during early access · No credit card
            </p>
            <p className="home-hero-links">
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
          <li>Geoscience Australia</li>
          <li>CSIRO soils</li>
          <li>USGS seismic</li>
          <li>FEMA flood maps</li>
          <li>ABN Lookup</li>
        </ul>
      </section>

      <section className="home-section" id="how" aria-labelledby="how-title">
        <p className="home-section-eyebrow">How it works</p>
        <h2 id="how-title">From first rate to final cost, in one place</h2>
        <ol className="home-steps">
          <li>
            <img className="home-step-art" src="/photos/estimator.webp" alt="An estimator in a site office building up rates on two screens, with drawings and a hard hat on the desk" width={750} height={500} loading="lazy" />
            <span className="home-step-num">01</span>
            <h3>Build your rates</h3>
            <p>
              Set up crews, plant and materials once, or import the rates you already keep in Excel. Every rate is
              built from real resources and output, so you can see exactly where the number comes from.
            </p>
          </li>
          <li>
            <img className="home-step-art" src="/photos/site-risk.webp" alt="An excavator digging a stormwater trench on a wet, overcast civil site" width={750} height={500} loading="lazy" />
            <span className="home-step-num">02</span>
            <h3>Price the job and its risks</h3>
            <p>
              Measure quantities off the drawings, then price the risks. Wet weather comes from the site&apos;s
              rainfall history, and a Monte Carlo simulation gives you a P10–P90 price range to stand behind.
            </p>
          </li>
          <li>
            <img className="home-step-art" src="/photos/site-team.webp" alt="Two site engineers in hi-vis reviewing the schedule on a tablet in front of a bridge under construction" width={750} height={500} loading="lazy" />
            <span className="home-step-num">03</span>
            <h3>Track cost once you win</h3>
            <p>
              Log actual cost against the same rates, record progress, and watch earned value and variance as the
              job runs. That record is exactly what cost-plus and day-works jobs need.
            </p>
          </li>
        </ol>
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
          A short walkthrough: build a rate from crews and plant, price the risks, roll up to a contract price, then track
          earned value on site.
        </video>
      </section>

      <div className="home-section home-section-head" id="features">
        <p className="home-section-eyebrow">Features</p>
        <h2>Everything from tender to final cost</h2>
      </div>
      <section className="landing-features" aria-label="Features">
        <div className="feature-card" style={{ borderTopColor: "var(--cat-earth)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-earth)" }}>
            Rate library
          </span>
          <h3>Your own rates, reused everywhere</h3>
          <p>
            Import the rates you already keep in Excel, or start from a library of typical
            Australian civil rates. Every project draws from the same source, so estimates stay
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
            Every line item is assembled from its actual labour, plant, and material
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
            A stacked breakdown of labour, plant, material, and markup for every
            project, so you can explain and defend a price at a glance, then export a priced
            Bill of Quantities to Excel for your tender.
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
            credible range for a client or tender panel, not one number that quietly
            hides the uncertainty.
          </p>
        </div>

        <div className="feature-card" style={{ borderTopColor: "var(--cat-earth)" }}>
          <span className="feature-tag" style={{ color: "var(--cat-earth)" }}>
            Programme &amp; Positions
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
            Log real Labour, Plant, Material, and Subcontract cost against the same
            Rate Library used in the estimate, record % complete as work happens, and
            see Earned Value and Actual Cost — so the number you defended at tender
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
            <span role="cell">Per-metre rates copied from the last job</span>
            <span role="cell">Rates built from crews, plant and output you can show line by line</span>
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

      <section className="home-facts" aria-label="Good to know">
        <div className="home-fact">
          <h3>Made for Australian civil work</h3>
          <p>
            Prices in AUD with GST, metric units, ABN-checked supplier register, and a starter library of
            typical civil labour, plant and material rates, ready for state road authority and council
            tenders. Other currencies and imperial units are available too.
          </p>
        </div>
        <div className="home-fact">
          <h3>What &ldquo;early access&rdquo; means</h3>
          <p>
            Every feature is free while the product is shaped by its first users, with no credit card.
            Paid plans will come later, mainly for high-volume AI invoice reading. Nothing is ever charged
            without notice, and early-access workspaces keep everything they&apos;ve built.{" "}
            <Link href="/pricing">Pricing details</Link>
          </p>
        </div>
        <div className="home-fact">
          <h3>Your data stays yours</h3>
          <p>
            One private workspace per company, never visible to anyone outside your organisation. Data is
            stored on Supabase servers in Singapore. Drawings stay on your own computer. Export your
            estimates to Excel any time. <Link href="/privacy">Privacy policy</Link>
          </p>
        </div>
      </section>

      <section className="landing-band">
        <h2>See it on a real project first.</h2>
        <p>
          Open the sample civil project, change the rates and risks, and watch the price move.
          When you&apos;re ready, bring in your own rates and estimate your next tender.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/try" className="btn btn-primary">
            Try it now — no sign-up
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
