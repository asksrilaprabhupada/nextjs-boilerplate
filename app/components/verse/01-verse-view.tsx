/**
 * 01-verse-view.tsx — One verse, to be read slowly (client)
 *
 * From the approved design canvas (screens "Verse" and "Phone verse"). At the
 * top, on the light scene: the verse before and after, the reference, the verse
 * in its own script and in Roman letters. Below, on paper: the translation, the
 * word meanings and the purport; then, in a card of its own, the previous
 * ācāryas on this verse (02-verse-acharyas.tsx, handed in by the page, because it
 * is read on the server after the verse stands).
 *
 * A swipe to the left or right turns to the next verse or the one before.
 * A reference written in the text opens a small window with that verse. The
 * stored words are never altered.
 */
"use client";

import { useRef, useState, type ReactNode, type TouchEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import localFont from "next/font/local";
import SiteHeader from "../cinematic/11-site-header";
import SiteFooter from "../cinematic/12-site-footer";
import { CloseButton, PopUp } from "../cinematic/22-pop-up";
import HeaderSearch from "../cinematic/29-header-search";
import CitationBar, { citeFor, type CitablePassage } from "../results/04-citation-bar";
import ReadingText from "../results/08-reading-text";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { verseNumberOf, type VerseData } from "@/app/lib/30-verse";

/** The Sanskrit script. Only this page shows it, so only this page fetches it. */
const fontDeva = localFont({
  src: "../../fonts/noto-serif-devanagari.woff2",
  weight: "400 600",
  variable: "--font-deva",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const REF_RE = /\[?\b(BG|Bg|SB|CC|Cc|NOI|ISO|BS|Bs)\.?\s+((?:Ādi|Adi|Madhya|Antya|\d+)[.\s])?(\d+)[.\s](\d+(?:[–-]\d+)?)\]?/g;

const passageOf = (verse: VerseData): CitablePassage => ({
  type: "verse",
  reference: verse.cite || verse.reference,
  url: verse.url,
  bookId: verse.id.split("/")[0],
  book: verse.bookTitle,
  label: verse.reference,
  speaker: null,
  speakerUnidentified: false,
  recipient: null,
  date: null,
  location: null,
});

function wordMeanings(synonyms: string | null): { term: string; meaning: string }[] {
  return (synonyms ?? "")
    .split(";")
    .map((entry) => {
      const text = entry.trim();
      const parts = text.includes("—") ? text.split("—") : text.split("-");
      const mark = text.includes("—") ? "—" : "-";
      return { term: parts[0].trim(), meaning: parts.slice(1).join(mark).trim() };
    })
    .filter((entry) => entry.term);
}

function Neighbour({ id, side }: { id: string | null; side: "before" | "next" }) {
  if (!id) return <span className="asp-vs-turn" aria-hidden="true" />;
  const number = verseNumberOf(id);
  const name = side === "before" ? "Verse before" : "Next verse";
  return (
    <Link className="asp-vs-turn" href={`/verse/${id}`} aria-label={number ? `${name}, ${number}` : name}>
      {side === "before" ? `‹ ${number || "Before"}` : `${number || "Next"} ›`}
    </Link>
  );
}

interface Preview {
  ref: string;
  state: "loading" | "ready" | "missing";
  verse?: VerseData;
}

export default function VerseView({ verse, acharyas }: { verse: VerseData; acharyas?: ReactNode }) {
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const title = citeFor(passageOf(verse));
  const meanings = wordMeanings(verse.synonyms);
  const length = verse.translation?.length ?? 0;

  const onTouchStart = (e: TouchEvent) => {
    touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || preview) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    // Scrolling a page is never quite straight, so only a clear swipe counts.
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const id = dx < 0 ? verse.nextId : verse.previousId;
    if (id) router.push(`/verse/${id}`);
  };

  const openPreview = async (ref: string) => {
    setPreview({ ref, state: "loading" });
    let found: Preview = { ref, state: "missing" };
    try {
      const response = await fetch(`/api/verse?ref=${encodeURIComponent(ref)}`);
      if (response.ok) found = { ref, state: "ready", verse: (await response.json()) as VerseData };
    } catch {
      // The window says that the verse could not be loaded.
    }
    // Closed in the meantime, or another one opened: this answer is not wanted.
    setPreview((now) => (now?.ref === ref ? found : now));
  };

  const withRefs = (text: string): ReactNode[] => {
    const out: ReactNode[] = [];
    let last = 0;
    for (const match of text.matchAll(REF_RE)) {
      if (match.index > last) out.push(text.slice(last, match.index));
      const ref = match[0].replace(/[[\]]/g, "").trim();
      out.push(
        <button key={match.index} type="button" className="asp-vs-ref" onClick={() => openPreview(ref)}>{ref}</button>,
      );
      last = match.index + match[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  };

  return (
    <div className={`asp-page ${fontDeva.variable}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <section className="asp-dark" aria-label="The verse">
        <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
        <div aria-hidden="true" className="asp-answer-glow-gold asp-drift" />
        <div aria-hidden="true" className="asp-answer-glow-violet asp-drift" />
        <div aria-hidden="true" className="asp-answer-glow-phone" />
        <div aria-hidden="true" className="asp-grain asp-grain-10" />

        <SiteHeader right={<HeaderSearch id="asp-q-verse" />} />

        <div className="asp-vs-head asp-sec" key={verse.id}>
          <div className="asp-vs-top" data-long={title.length > 9 ? "true" : undefined}>
            <Neighbour id={verse.previousId} side="before" />
            <p className="asp-vs-place asp-rise">
              <span>{verse.bookTitle}</span>
              {verse.chapterLine && <span>{verse.chapterLine}</span>}
            </p>
            <h1 className="asp-vs-h1 asp-rise">{title}</h1>
            <Neighbour id={verse.nextId} side="next" />
          </div>
          {verse.note && <p className="asp-vs-note">{verse.note}</p>}
          {verse.sanskrit && (
            <p
              className="asp-vs-script font-deva asp-rise"
              lang={/[\u0980-\u09ff]/.test(verse.sanskrit) ? "bn" : "sa"}
              style={{ animationDelay: "100ms" }}
            >
              {verse.sanskrit}
            </p>
          )}
          {verse.transliteration && (
            <p className="asp-vs-roman asp-rise" style={{ animationDelay: "180ms" }}>{verse.transliteration}</p>
          )}
        </div>
        <div aria-hidden="true" className="asp-answer-fade asp-vs-fade" />
      </section>

      <main className="asp-answer-main asp-sec">
        <div className="asp-answer-col">
          {verse.translation && (
            <section className="asp-vs-part" aria-labelledby="asp-vs-translation">
              <h2 id="asp-vs-translation" className="asp-vs-label">Translation</h2>
              <p className="asp-vs-translation" data-size={length > 900 ? "long" : length > 420 ? "medium" : undefined}>
                {withRefs(verse.translation)}
              </p>
              <CitationBar passage={passageOf(verse)} copyText={verse.translation} />
            </section>
          )}

          {meanings.length > 0 && (
            <section className="asp-vs-part" aria-labelledby="asp-vs-words">
              <h2 id="asp-vs-words" className="asp-vs-label">Word meanings</h2>
              <ul className="asp-vs-words">
                {meanings.map(({ term, meaning }, i) => (
                  <li key={i}>
                    <Link href={buildSearchHref(term)} prefetch={false} aria-label={`Search for ${term}`}>{term}</Link>
                    {meaning && <span> — {meaning}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {verse.purports.map((purport, n) => (
            <section className="asp-vs-part" key={n} aria-labelledby={`asp-vs-purport-${n}`}>
              <h2 id={`asp-vs-purport-${n}`} className="asp-vs-label">{purport.label.replace(" · ", " by ")}</h2>
              <div className="asp-vs-purport">
                <ReadingText text={purport.paragraphs.join("\n\n")} words={withRefs} />
              </div>
            </section>
          ))}

          {!verse.translation && verse.url && (
            <p className="asp-vs-part">
              <a className="asp-btn-ghost" href={verse.url} target="_blank" rel="noopener noreferrer">Read on Vedabase ↗</a>
            </p>
          )}

          {acharyas}

          <p className="asp-vs-end">Ask senior devotees when something is unclear.</p>
        </div>
      </main>
      <SiteFooter />

      {preview && (
        <PopUp labelledBy="asp-vs-preview" className="asp-vs-preview" onClose={() => setPreview(null)}>
          <div className="asp-pop-head">
            <h2 id="asp-vs-preview">{preview.verse?.reference ?? preview.ref}</h2>
            <CloseButton onClose={() => setPreview(null)} />
          </div>
          <div className="asp-vs-preview-body" aria-live="polite">
            {preview.state === "loading" && <p className="asp-vs-preview-line">One moment…</p>}
            {preview.state === "missing" && <p className="asp-vs-preview-line">This verse could not be opened here.</p>}
            {preview.verse && (
              <>
                {preview.verse.note && <p className="asp-vs-preview-line">{preview.verse.note}</p>}
                {preview.verse.translation && <p className="asp-vs-preview-words">{preview.verse.translation}</p>}
                <Link className="asp-btn-ghost" href={`/verse/${preview.verse.id}`} onClick={() => setPreview(null)}>
                  Open this verse
                </Link>
              </>
            )}
          </div>
        </PopUp>
      )}
    </div>
  );
}
