/**
 * 18-books-tab.tsx — Whose books are shown: the wide tab under the question
 *
 * The person's own design (canvas screens "Answer" and "Advanced"): one gold and
 * violet frame with two halves, Śrīla Prabhupāda and the previous ācāryas. The
 * half that is showing is the larger one; the other is a link to the same
 * question on the other page. His words always come first: a search starts
 * there, and only the button "Advanced" leads to the ācāryas' books.
 *
 * Colours and sizes live in app/advanced.css.
 */
import Link from "next/link";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";

/** Volumes on the ācāryas' shelf, for the page that has not asked for its list. */
export const ACHARYA_VOLUMES = 167;

const PICTURES = {
  rupa: { src: "/images/redesign/acharyas/rupa-gosvami.webp", name: ["Rūpa", "Gosvāmī"] },
  sanatana: { src: "/images/redesign/acharyas/sanatana-gosvami.webp", name: ["Sanātana", "Gosvāmī"] },
  jiva: { src: "/images/redesign/acharyas/jiva-gosvami.webp", name: ["Jīva", "Gosvāmī"] },
  bhaktivinoda: { src: "/images/redesign/acharyas/bhaktivinoda-thakura.webp", name: ["Bhaktivinoda", "Ṭhākura"] },
} as const;

type PictureKey = keyof typeof PICTURES;

/** A picture under a temple arch. */
function Arch({ who }: { who: PictureKey }) {
  const { src, name } = PICTURES[who];
  const clip = `asp-arch-${who}`;
  return (
    <span className="asp-arch">
      <svg viewBox="0 0 66 124" aria-hidden="true">
        <defs>
          <clipPath id={clip}>
            <path d="M2 122V42C2 19 19 15 33 2c14 13 31 17 31 40v80z" />
          </clipPath>
        </defs>
        <image href={src} x="2" y="2" width="62" height="120" preserveAspectRatio="xMidYMin slice" clipPath={`url(#${clip})`} />
        <path className="asp-arch-edge" d="M2 122V42C2 19 19 15 33 2c14 13 31 17 31 40v80z" />
        <path className="asp-arch-line" d="M6 118V43C6 23 21 19 33 8c12 11 27 15 27 35v75z" />
      </svg>
      <span className="asp-arch-name">{name[0]}<br />{name[1]}</span>
    </span>
  );
}

function Arrow() {
  return (
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function HisPhoto() {
  return (
    <span aria-hidden="true" className="asp-tab-photo asp-tab-lit">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/redesign/photos/lecturing.webp" alt="" width={972} height={1261} decoding="async" />
    </span>
  );
}

function ShowingNow() {
  return (
    <span className="asp-tab-kicker asp-tab-now">
      <span aria-hidden="true" className="asp-tab-dot" />
      Showing now
    </span>
  );
}

const count = (n: number): string => `${n} ${n === 1 ? "passage" : "passages"}`;

export default function BooksTab({
  showing,
  q,
  passages,
  volumes = ACHARYA_VOLUMES,
}: {
  showing: "prabhupada" | "acharyas";
  q: string;
  /** Passages in the answer that is showing. */
  passages?: number;
  volumes?: number;
}) {
  const his = showing === "prabhupada";
  const arches: PictureKey[] = his ? ["rupa", "jiva", "sanatana"] : ["rupa", "sanatana", "jiva", "bhaktivinoda"];

  const hisPane = (
    <>
      <HisPhoto />
      <span aria-hidden="true" className="asp-tab-shade" />
      {his && <span aria-hidden="true" className="asp-tab-pass" />}
      <span className="asp-tab-text">
        {his ? <ShowingNow /> : <span className="asp-tab-kicker">His words</span>}
        <span className="asp-tab-name">Śrīla <br className="asp-only-phone" />Prabhupāda</span>
        {his ? (
          <span className="asp-tab-sub">
            <span className="asp-not-phone">Books, talks and letters{passages ? " · " : ""}</span>
            {passages ? count(passages) : <span className="asp-only-phone">All his words</span>}
          </span>
        ) : (
          <span className="asp-tab-btn">Open<Arrow /></span>
        )}
      </span>
    </>
  );

  const theirPane = (
    <>
      <span aria-hidden="true" className="asp-tab-glow asp-tab-lit" />
      <span aria-hidden="true" className="asp-tab-arches asp-tab-lit">
        {arches.map((who) => <Arch key={who} who={who} />)}
      </span>
      {!his && <span aria-hidden="true" className="asp-tab-pass" />}
      <span className="asp-tab-text">
        {his ? <span className="asp-tab-kicker">{volumes} books</span> : <ShowingNow />}
        <span className="asp-tab-name"><span className="asp-not-phone">The previous</span><span className="asp-only-phone">Previous</span> <br />ācāryas</span>
        {his ? (
          <span className="asp-tab-btn">Advanced<Arrow /></span>
        ) : (
          <span className="asp-tab-sub"><span className="asp-not-phone">Advanced · </span>{volumes} books</span>
        )}
      </span>
    </>
  );

  return (
    <nav className="asp-tabs asp-rise" data-showing={showing} aria-label="Whose books are shown">
      {his ? (
        <>
          <div className="asp-tab asp-tab-his" aria-current="page">{hisPane}</div>
          <Link className="asp-tab asp-tab-theirs" href={buildAdvancedHref(q)} prefetch={false}>{theirPane}</Link>
        </>
      ) : (
        <>
          <Link className="asp-tab asp-tab-his" href={buildSearchHref(q)} prefetch={false}>{hisPane}</Link>
          <div className="asp-tab asp-tab-theirs" aria-current="page">{theirPane}</div>
        </>
      )}
    </nav>
  );
}

/** The licence of the free pictures asks for their makers' names. `all`: the fourth picture is shown too. */
export function PictureCredits({ all = false }: { all?: boolean }) {
  return (
    <p className="asp-credits">
      Pictures: <a href="https://commons.wikimedia.org/wiki/File:Rupa_Goswami.jpg">Rūpa Gosvāmī</a> and{" "}
      <a href="https://commons.wikimedia.org/wiki/File:Srila_Sanatana_Goswami.JPG">Sanātana Gosvāmī</a> by HareKrishnaPhotos,{" "}
      <a href="https://commons.wikimedia.org/wiki/File:Statue_of_Jiva_Goswami_in_his_tomb_in_Vrindavan.png">Jīva Gosvāmī</a> by Cinosaur
      (Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>, cropped)
      {all && <>; <a href="https://commons.wikimedia.org/wiki/File:Bhaktivinoda_Thakura.jpg">Bhaktivinoda Ṭhākura</a> (public domain, cropped)</>}.
    </p>
  );
}
