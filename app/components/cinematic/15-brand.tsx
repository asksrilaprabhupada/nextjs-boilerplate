/**
 * 15-brand.tsx — The logo: face medallion, gold divider, two-line logotype
 *
 * Copied from the header of every redesign screen (docs/redesign/designs/
 * Ask.dc.html) and the logo sheet (Logo.dc.html): his portrait in a gold
 * gradient ring, a thin vertical gold rule, then "Ask" in gold italic with a
 * hairline running out to the right, and "Śrīla Prabhupāda" with a soft glint
 * crossing it every 8 seconds (.asp-foil): violet by day, gold foil in Warm
 * Evening. His face is in colour by day and gold in the evening; it is a CSS
 * background (.asp-med-face), so only the one in use is fetched. Desktop 40 px / 14 px /
 * 22 px; phone 34 px / 12 px / 18 px — the sizes live in app/redesign.css.
 *
 * `Medallion` is exported for the other places the face appears (the "Search
 * in" switch). The image is decorative; the link carries the accessible name.
 */
import Link from "next/link";

export function Medallion({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`asp-med ${className}`.trim()}>
      <span>
        <span className="asp-med-face" />
      </span>
    </span>
  );
}

export function Logotype() {
  return (
    <span className="asp-logotype">
      <span className="asp-logo-ask">Ask</span>
      <span className="asp-logo-name-wrap" data-text="Śrīla Prabhupāda">
        <span className="asp-logo-name asp-foil">Śrīla Prabhupāda</span>
      </span>
    </span>
  );
}

/** The brand as a link home. Internal links home never replay the doorway. */
export default function BrandLink({ href = "/?entrance=0" }: { href?: string }) {
  return (
    <Link href={href} className="asp-brand" aria-label="Ask Śrīla Prabhupāda">
      <Medallion />
      <span aria-hidden="true" className="asp-brand-div" />
      <Logotype />
    </Link>
  );
}
