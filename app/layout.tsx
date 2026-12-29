/**
 * layout.tsx — Root Layout
 *
 * Defines the HTML shell, fonts (Cormorant Garamond, DM Sans), metadata, and background gradients.
 * Wraps every page with consistent styling and SEO configuration.
 */
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import SiteModalsProvider from "./components/cinematic/13-site-modals";
import VisitTeller from "./components/visits/01-visit-teller";
import { SITE_URL } from "@/app/lib/20-site";
import { DOORWAY_ARRIVAL_SCRIPT, DOORWAY_DECISION_SCRIPT } from "@/app/lib/29-doorway-decision";
import { KEPT_ANSWER_SCRIPT } from "@/app/lib/38-answer-store";
import "./globals.css";
import "./redesign.css";
import "./ask-home.css";
import "./advanced.css";
import "./dig-deeper.css";
import "./reading.css";
import "./verse.css";

/*
 * The fonts live in app/fonts, so a build never waits for another server and a
 * visitor's browser never asks one. Each exposes a CSS variable consumed by the
 * .font-* classes in globals.css. All carry the IAST letters (ā, ṛ, ṣ, ṁ, ñ).
 * The Sanskrit script stands only on the page of a verse, which brings its own
 * font (components/verse/01-verse-view.tsx): no other page waits for it.
 */
const fontDisplay = localFont({
  src: [
    { path: "./fonts/cormorant-garamond.woff2", weight: "400 700", style: "normal" },
    { path: "./fonts/cormorant-garamond-italic.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const fontBody = localFont({
  src: "./fonts/dm-sans.woff2",
  weight: "300 600",
  variable: "--font-body",
  display: "swap",
});

const SOCIAL_IMAGE_PATH = "/images/social-share-v2.jpg";
const SOCIAL_IMAGE_TYPE = "image/jpeg";
const SOCIAL_IMAGE_WIDTH = 1672;
const SOCIAL_IMAGE_HEIGHT = 941;
const SOCIAL_IMAGE_ALT = "Ask Śrīla Prabhupāda — Books, Lectures, and Letters";

export const metadata: Metadata = {
  title: "Ask Śrīla Prabhupāda — Search His Books, Lectures & Letters",
  description:
    "Search Śrīla Prabhupāda's 34 books, 3,800 talks and 6,700 letters. Read his exact words with citations and Vedabase links. Nothing added, nothing invented.",
  keywords: [
    "Srila Prabhupada", "Bhagavad Gita", "Srimad Bhagavatam", "Caitanya Caritamrita",
    "ISKCON", "Krishna", "Vedic", "scripture search", "purport", "devotional service",
    "Hare Krishna", "Vaishnava", "bhakti", "spiritual", "Nectar of Devotion",
  ],
  authors: [{ name: "Ask Śrīla Prabhupāda" }],
  creator: "Ask Śrīla Prabhupāda",
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Ask Śrīla Prabhupāda",
    title: "Ask Śrīla Prabhupāda — Search His Books, Lectures & Letters",
    description:
      "Ask any question and read the answer in Śrīla Prabhupāda's own words — 187,000 searchable passages from his books, lectures, and letters, every citation linked to its source.",
    images: [
      {
        url: SOCIAL_IMAGE_PATH,
        width: SOCIAL_IMAGE_WIDTH,
        height: SOCIAL_IMAGE_HEIGHT,
        alt: SOCIAL_IMAGE_ALT,
        type: SOCIAL_IMAGE_TYPE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ask Śrīla Prabhupāda — Search His Books, Lectures & Letters",
    description:
      "Search Prabhupāda's books, lectures, and letters. 187,000 passages. Every answer in his actual words.",
    images: [
      {
        url: SOCIAL_IMAGE_PATH,
        width: SOCIAL_IMAGE_WIDTH,
        height: SOCIAL_IMAGE_HEIGHT,
        alt: SOCIAL_IMAGE_ALT,
        type: SOCIAL_IMAGE_TYPE,
      },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fbf8f1",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // suppressHydrationWarning: the scripts below write to <html> (class,
  // data-door…, data-kept) before React hydrates.
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fontDisplay.variable} ${fontBody.variable}`}
    >
      <body>
        {/* Apply a saved warm-evening theme before paint (no flash). Defaults to light. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
        {/* The home doorway: show or skip, decided before anything is painted. */}
        <script dangerouslySetInnerHTML={{ __html: DOORWAY_DECISION_SCRIPT }} />
        {/* When it shows: its photograph and its letters, before everything else. */}
        <script dangerouslySetInnerHTML={{ __html: DOORWAY_ARRIVAL_SCRIPT }} />
        {/* A reloaded answer that this tab still has: no Searching screen for it. */}
        <script dangerouslySetInnerHTML={{ __html: KEPT_ANSWER_SCRIPT }} />
        {/* Shows nothing: counts that the website was opened, and nothing else. */}
        <VisitTeller />
        {/* Garden Wash Background. "asp-ground": not drawn while the doorway covers it. */}
        <div
          className="asp-ground"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 0,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: "-10%",
              background: `
                radial-gradient(ellipse 1100px 460px at 22% 8%, color-mix(in srgb, var(--p-lavender) 20%, transparent), transparent),
                radial-gradient(ellipse 900px 420px at 80% 88%, color-mix(in srgb, var(--p-gold) 14%, transparent), transparent),
                radial-gradient(ellipse 700px 380px at 55% 55%, color-mix(in srgb, var(--p-gold) 7%, transparent), transparent)
              `,
            }}
            className="garden-wash"
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(ellipse at 50% 30%, transparent 62%, color-mix(in srgb, var(--surface) 55%, transparent) 100%)",
            }}
          />
        </div>

        {/* Paper grain: one small PNG tile (the live SVG turbulence filter that
            used to sit here was far too heavy for older phones). */}
        <div
          aria-hidden="true"
          className="asp-ground"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1,
            opacity: 0.05,
            pointerEvents: "none",
            backgroundImage: "url(/images/redesign/grain.png)",
            backgroundSize: "128px 128px",
          }}
        />

        {/* Structured data: the site + its search action, and the organization. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                "@context": "https://schema.org",
                "@type": "WebSite",
                name: "Ask Śrīla Prabhupāda",
                url: SITE_URL,
                potentialAction: {
                  "@type": "SearchAction",
                  target: {
                    "@type": "EntryPoint",
                    urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
                  },
                  "query-input": "required name=search_term_string",
                },
              },
              {
                "@context": "https://schema.org",
                "@type": "Organization",
                name: "Ask Śrīla Prabhupāda",
                url: SITE_URL,
                logo: new URL(SOCIAL_IMAGE_PATH, SITE_URL).toString(),
              },
            ]),
          }}
        />

        <div style={{ position: "relative", zIndex: 2 }}>
          <SiteModalsProvider>{children}</SiteModalsProvider>
        </div>
      </body>
    </html>
  );
}
