/**
 * 18-books-tab.tsx — Whose words are shown: his face and the ācāryas' faces
 *
 * "Faces", chosen by the owner on 25 December 2026 in place of a wide tab that
 * pushed the answer off a phone's first screen. Two round pictures with two
 * names under the question. The one that is showing is lit and underlined; the
 * other is a link to the same question on the other page. His words always come
 * first: a search starts there.
 *
 * A press changes only the light, from gold to lavender: the browser fades one
 * page into the other, and nothing moves, because both pages begin alike. A
 * browser that cannot do this, or a visitor who wants no motion, gets the plain
 * change of page.
 *
 * Once the faces have scrolled away, a small bubble with the pictures of the
 * other side stays in the corner, so that nobody has to scroll up to change over
 * (the owner, 26 December 2026). It comes and goes by opacity alone.
 *
 * Colours and sizes live in app/advanced.css.
 */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildSearchHref, type QuestionPlace } from "@/app/lib/22-search-navigation";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";

/** Volumes on the ācāryas' shelf. */
export const ACHARYA_VOLUMES = 167;

/** The old page's picture is let go after this long, should the new one be late. */
const LONGEST_HOLD_MS = 1500;

/** A press on one of the two: the next pair of faces stands still from the start. */
let pressed = false;
/** Tells the browser that the old page is gone, so that the fade can begin. */
let oldPageGone: (() => void) | null = null;

function Face({ src, size }: { src: string; size: number }) {
  return (
    <span className="asp-face">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/redesign/${src}`} alt="" width={size} height={size} decoding="sync" />
    </span>
  );
}

const HIS_FACE = <Face src="photos/lecturing-face.webp" size={320} />;
const THEIR_FACES = (
  <>
    <Face src="acharyas/rupa-gosvami-face.webp" size={160} />
    <Face src="acharyas/bhaktivinoda-thakura-face.webp" size={160} />
    <Face src="acharyas/sanatana-gosvami-face.webp" size={160} />
  </>
);

/** The way to the other page: one light fades into the other. */
function ToTheOther({ href, className, shown, children }: { href: string; className: string; shown?: boolean; children: ReactNode }) {
  const router = useRouter();
  return (
    <Link
      className={className}
      data-shown={shown || undefined}
      href={href}
      prefetch
      onNavigate={(event) => {
        pressed = true;
        if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        event.preventDefault();
        document.startViewTransition(() => new Promise<void>((resolve) => {
          oldPageGone = resolve;
          window.setTimeout(resolve, LONGEST_HOLD_MS);
          router.push(href);
        }));
      }}
    >
      {children}
    </Link>
  );
}

function Side({ href, name, children }: { href?: string; name: string; children: ReactNode }) {
  const inside = (
    <>
      <span aria-hidden="true" className="asp-who-faces">{children}</span>
      <span className="asp-who-name">{name}</span>
    </>
  );
  return href
    ? <ToTheOther className="asp-who-side" href={href}>{inside}</ToTheOther>
    : <div className="asp-who-side" aria-current="page">{inside}</div>;
}

export default function BooksTab({ showing, q, place }: {
  showing: "prabhupada" | "acharyas";
  q: string;
  /** Of a message with several questions, the other side opens the same one. */
  place?: QuestionPlace;
}) {
  useLayoutEffect(() => {
    const page = document.documentElement;
    if (pressed) page.dataset.still = "";
    pressed = false;
    return () => {
      delete page.dataset.still;
      oldPageGone?.();
      oldPageGone = null;
    };
  }, []);

  const faces = useRef<HTMLElement>(null);
  // The bubble belongs to the page and not to its head, where it would lie under the passages.
  const [page, setPage] = useState<Element | null>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const here = faces.current;
    if (!here || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setPage(here.closest(".asp-page"));
      setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(here);
    return () => observer.disconnect();
  }, []);

  const his = showing === "prabhupada";
  const other = his
    ? { name: "Previous ācāryas", href: buildAdvancedHref(q, undefined, place), faces: THEIR_FACES }
    : { name: "Śrīla Prabhupāda", href: buildSearchHref(q, place), faces: HIS_FACE };
  return (
    <nav ref={faces} className="asp-who asp-rise" data-showing={showing} aria-label="Whose words are shown">
      <Side name="Śrīla Prabhupāda" href={his ? undefined : other.href}>{HIS_FACE}</Side>
      <Side name="Previous ācāryas" href={his ? other.href : undefined}>{THEIR_FACES}</Side>
      {page && createPortal(
        <ToTheOther className="asp-bubble" href={other.href} shown={away}>
          <span aria-hidden="true" className="asp-bubble-faces">{other.faces}</span>
          <span className="asp-bubble-name">{other.name}</span>
        </ToTheOther>,
        page,
      )}
    </nav>
  );
}

/** The licence of the free pictures asks for their makers' names. */
export function PictureCredits() {
  return (
    <p className="asp-credits">
      Pictures: <a href="https://commons.wikimedia.org/wiki/File:Rupa_Goswami.jpg">Rūpa Gosvāmī</a> and{" "}
      <a href="https://commons.wikimedia.org/wiki/File:Srila_Sanatana_Goswami.JPG">Sanātana Gosvāmī</a> by HareKrishnaPhotos
      (Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>, cropped);{" "}
      <a href="https://commons.wikimedia.org/wiki/File:Bhaktivinoda_Thakura.jpg">Bhaktivinoda Ṭhākura</a> (public domain, cropped).
    </p>
  );
}
