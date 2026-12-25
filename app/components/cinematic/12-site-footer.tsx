/**
 * 12-site-footer.tsx — The footer on every page (cinematic redesign)
 *
 * The three links of the approved designs: Support the seva (opens the existing
 * seva modal), Send feedback (opens the existing feedback form) and GitHub; and
 * Privacy, since questions and answers are kept (December 2026). The home page
 * also shows the name beside the copyright line.
 */
"use client";

import Link from "next/link";
import { useSiteModals } from "./13-site-modals";

const GITHUB_URL = "https://github.com/asksrilaprabhupada/nextjs-boilerplate";

export default function SiteFooter({ showName = false }: { showName?: boolean }) {
  const { openModal } = useSiteModals();
  // The year the site opens to everyone, and from then on the current one.
  const year = Math.max(2027, new Date().getFullYear());

  return (
    <footer className="asp-foot">
      <div className="asp-foot-inner">
        <div className="asp-foot-brand">
          {showName && <span className="asp-foot-name">Ask Śrīla Prabhupāda</span>}
          <span className="asp-foot-copy">© {year} · All rights reserved</span>
        </div>
        <nav aria-label="Footer">
          <button type="button" className="asp-foot-link" onClick={() => openModal("donate")}>
            Support the seva
          </button>
          <button type="button" className="asp-foot-link" onClick={() => openModal("feedback")}>
            Send feedback
          </button>
          <a className="asp-foot-link" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <Link className="asp-foot-link" href="/privacy" prefetch={false}>
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
