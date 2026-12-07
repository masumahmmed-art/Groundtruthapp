import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.groundtruthestimator.com"),
  title: "Ground Truth Estimator",
  description:
    "First-principles cost estimating for civil infrastructure projects, worldwide.",
  // No site-wide canonical here on purpose: a canonical in the root layout is
  // inherited by every page that doesn't set its own, which would tell Google
  // that /signup, /login etc. are copies of the homepage. Each public page
  // sets its own `alternates.canonical` instead (homepage: app/page.tsx).
};

// Google Analytics (gtag.js). Loaded once here in the root layout so every
// page in the app is tracked automatically — no need to add this to each
// page individually the way a plain HTML site would.
//
// Internal traffic: open any page once with ?internal=1 to mark that browser
// as "us" (?internal=0 undoes it). Its visits are then sent to GA with
// traffic_type=internal, which GA's "Internal Traffic" data filter excludes,
// and tagged internal=1 in Clarity so they can be filtered out there too.
const INTERNAL_FLAG = `
  var gteInternal = false;
  try {
    var m = location.search.match(/[?&]internal=(1|0)(&|$)/);
    if (m) localStorage.setItem('gte_internal', m[1]);
    gteInternal = localStorage.getItem('gte_internal') === '1';
  } catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <Script
          async
          src="https://www.googletagmanager.com/gtag/js?id=G-G1N468LQ5Q"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            ${INTERNAL_FLAG}
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-G1N468LQ5Q', gteInternal ? { traffic_type: 'internal' } : {});
          `}
        </Script>
        {/* Microsoft Clarity: heatmaps and session recordings. Everything inside
            the logged-in app is masked (data-clarity-mask on #app in
            app/dashboard/layout.tsx), so recordings never show workspace content. */}
        <Script id="ms-clarity" strategy="afterInteractive">
          {`
            (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
            })(window, document, "clarity", "script", "zom57leqab");
            try { if (localStorage.getItem('gte_internal') === '1') window.clarity('set', 'internal', '1'); } catch (e) {}
          `}
        </Script>
      </head>
      <body>{children}</body>
    </html>
  );
}
