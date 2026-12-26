/**
 * 03-dig-deeper.tsx — Dig Deeper: every passage of a search in one window
 *
 * The owner, 26 December 2026: "I want it to be universal for both Srila
 * Prabhupada and Previous Acharyas"; "Maybe like a popup window"; "Keep the filters
 * at the top. All passages must be visible"; "I want the same paragraph which you
 * show you top 20. In the dig deeper"; "not complete whole text. Just like how you
 * showed in the 20 passages."
 *
 * So one large window lies over the answer, and closing it leaves the reader where
 * they were. In its bar, which never scrolls away: Everything, Śrīla Prabhupāda or
 * the previous ācāryas, and the filters of that choice. Below it every passage this
 * search found — not everything the library holds — the best twenty included, each
 * as the same card as on the page, a long one folded in the same way, headed by the
 * face and the name of the one who speaks. No filter asks a server.
 *
 * Whose words they are and how both sides stand in one list: app/lib/50-one-shelf.ts.
 * Here: the card at the end of an answer, and the window. Look: app/dig-deeper.css.
 */
"use client";

import { memo, startTransition, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CloseButton, PopUp } from "../cinematic/22-pop-up";
import AcharyaCard from "./06-acharya-card";
import ShelfFilters from "./09-shelf-filters";
import BeforeYouFollow, { YourGuru } from "./12-before-you-follow";
import { PassageWords } from "./13-passage-card";
import type { ShelfState } from "@/app/hooks/07-use-other-side";
import { countSources, SOURCE_NAME, type DigOrder, type DigSource } from "@/app/lib/31-dig-deeper";
import {
  chosenOf, fitsShelf, isChosen, NO_SHELF_CHOICE, optionsOf, press, usefulFacets, type ShelfChoice,
} from "@/app/lib/48-shelf-filters";
import { acharyaSide } from "@/app/lib/49-acharya-shelf";
import { facetsOf, hisShelf, shelvesInOrder, theirShelf, voiceOf, type DigSide, type DigStart, type Shelved } from "@/app/lib/50-one-shelf";
import type { SearchResults } from "@/app/lib/types/01-search";
import type { AdvancedResults } from "@/app/lib/types/02-advanced";

const number = (n: number): string => n.toLocaleString("en-US");
const many = (n: number): string => `${number(n)} ${n === 1 ? "passage" : "passages"}`;

/* ── the card at the end of an answer ───────────────────────────────────── */

/** A way straight to one part of the shelf. */
interface DigWay { name: string; choice: ShelfChoice }

const SOURCES: readonly DigSource[] = ["scripture", "lecture", "letter"];

export function hisWays(results: SearchResults): DigWay[] {
  const counts = countSources([...results.passages, ...(results.additional ?? [])]);
  return SOURCES.filter((source) => counts[source] > 0)
    .map((source) => ({ name: SOURCE_NAME[source], choice: { kind: [SOURCE_NAME[source]] } }));
}

/** The card leads straight to so many of the ācāryas, those with the most passages. */
const PEOPLE = 3;

export function theirWays(answer: AdvancedResults): DigWay[] {
  const people = optionsOf(answer.passages, acharyaSide(answer.filters).facets[0]);
  return people.length > 1 ? people.slice(0, PEOPLE).map(({ key, name }) => ({ name, choice: { by: [key] } })) : [];
}

export function DigDeeperCard({ side, his, theirs, here, ways, onOpen }: {
  /** On whose page the card stands: the window opens there. */
  side: Exclude<DigSide, "all">;
  /** How many passages this search found on each side; 0 when that is not known. */
  his: number;
  theirs: number;
  /** How many of them stand on this page. */
  here: number;
  ways: readonly DigWay[];
  onOpen: (start: DigStart) => void;
}) {
  const total = his + theirs;
  if (total <= here) return null;
  return (
    <section aria-labelledby="asp-dig-h" className="asp-digcard">
      <p className="asp-kicker">Dig deeper</p>
      <h2 id="asp-dig-h">{many(total)} <em className="asp-grad-em">found in this search</em></h2>
      <p className="asp-digcard-sub">
        {his > 0 && theirs > 0
          ? `All of them in one window: ${number(his)} of Śrīla Prabhupāda and ${number(theirs)} of the previous ācāryas. `
          : "All of them in one window. "}
        Filter them by book, chapter, kind and more.
      </p>
      <div className="asp-digcard-actions">
        <button type="button" className="asp-btn-primary" aria-haspopup="dialog" onClick={() => onOpen({ side })}>Open Dig Deeper</button>
        {ways.map(({ name, choice }) => (
          <button key={name} type="button" className="asp-btn-ghost" aria-haspopup="dialog" onClick={() => onOpen({ side, choice })}>{name}</button>
        ))}
      </div>
    </section>
  );
}

/* ── who speaks ─────────────────────────────────────────────────────────── */

const HIS_PICTURE = "photos/lecturing-face.webp";
/** Three of them have a picture with a free licence (credited at the foot of the page). */
const PICTURES: Readonly<Record<string, string>> = {
  "rupa-gosvami": "acharyas/rupa-gosvami-face.webp",
  "bhaktivinoda-thakura": "acharyas/bhaktivinoda-thakura-face.webp",
  "sanatana-gosvami": "acharyas/sanatana-gosvami-face.webp",
};
const THREE = Object.values(PICTURES);

/** A round picture; without one, the first letter of the name. */
function Face({ picture, name, theirs = false }: { picture?: string; name: string; theirs?: boolean }) {
  return (
    <span aria-hidden="true" className="asp-dw-face" data-theirs={theirs || undefined} data-letter={!picture || undefined}>
      {picture
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`/images/redesign/${picture}`} alt="" width={52} height={52} decoding="async" />
        : name.replace(/^(Śrīla|Śrī|HH|HG) /, "").charAt(0)}
    </span>
  );
}

/** The same card as on the page, headed by the one who speaks. */
const OneCard = memo(function OneCard({ one, queryTerms }: { one: Shelved; queryTerms: string[] }) {
  if (one.side === "acharyas") {
    const { p } = one;
    return <AcharyaCard p={p} queryTerms={queryTerms} head={<Face theirs name={p.acharya} picture={PICTURES[p.fit?.by[0] ?? ""]} />} />;
  }
  const { name, where } = voiceOf(one.p);
  return (
    <article className="asp-passage" aria-label={`${name}, ${where}`} data-passage-type={one.p.type}>
      <div className="asp-acard-head">
        <Face name={name} picture={name === "Śrīla Prabhupāda" ? HIS_PICTURE : undefined} />
        <div>
          <h3>{name}</h3>
          {where && <p className="asp-acard-place">{where}</p>}
        </div>
      </div>
      <PassageWords p={one.p} queryTerms={queryTerms} />
    </article>
  );
});

/* ── the list ───────────────────────────────────────────────────────────── */

const AT_ONCE = 5;
const STEP = 12;

/** The first cards stand at once; the others follow in small steps, so that a phone never waits for 250 of them. */
function CardList({ groups, hisTerms, theirTerms }: { groups: readonly Shelved[][]; hisTerms: string[]; theirTerms: string[] }) {
  const total = groups.reduce((n, group) => n + group.length, 0);
  const [ready, setReady] = useState(AT_ONCE);
  useEffect(() => {
    if (ready >= total) return;
    const next = window.setTimeout(() => startTransition(() => setReady((n) => n + STEP)), 40);
    return () => window.clearTimeout(next);
  }, [ready, total]);

  return groups.map((group, i) => {
    const before = i === 0 ? 0 : groups[0].length;
    const shown = group.slice(0, Math.max(0, ready - before));
    const { side } = group[0];
    return shown.length > 0 && (
      <section key={side} aria-label={groups.length > 1 ? undefined : "Passages"}>
        {groups.length > 1 && (
          <h3 className="asp-dw-group">
            {side === "prabhupada" ? "Śrīla Prabhupāda" : "Previous ācāryas"} <span>{many(group.length)}</span>
          </h3>
        )}
        <ol className="asp-dw-cards">
          {shown.map((one) => (
            <li key={one.key}><OneCard one={one} queryTerms={one.side === "prabhupada" ? hisTerms : theirTerms} /></li>
          ))}
        </ol>
      </section>
    );
  });
}

/* ── the window ─────────────────────────────────────────────────────────── */

const SIDES: readonly { side: DigSide; name: string; faces: readonly string[] }[] = [
  { side: "all", name: "Everything", faces: [HIS_PICTURE, THREE[1]] },
  { side: "prabhupada", name: "Śrīla Prabhupāda", faces: [HIS_PICTURE] },
  { side: "acharyas", name: "Previous ācāryas", faces: THREE },
];
const NOTHING: string[] = [];

interface Props {
  /** The visitor's own words. */
  q: string;
  side: DigSide;
  onSide: (side: DigSide) => void;
  /** What is ticked when it opens, on the side where it opens. */
  choice?: ShelfChoice;
  his: ShelfState<SearchResults>;
  theirs: ShelfState<AdvancedResults>;
  /** The ācāryas' passages come only from what was chosen in the filters of their page. */
  narrowed?: boolean;
  onClose: () => void;
}

export default function DigDeeper({ q, side, onSide, choice: first = NO_SHELF_CHOICE, his, theirs, narrowed = false, onClose }: Props) {
  const title = useId();
  const list = useRef<HTMLDivElement>(null);
  /** Each side keeps what was ticked on it. */
  const [choices, setChoices] = useState<Partial<Record<DigSide, ShelfChoice>>>({ [side]: first });
  const [order, setOrder] = useState<DigOrder>("best");
  const [open, setOpen] = useState<string | null>(null);
  const choice = choices[side] ?? NO_SHELF_CHOICE;

  const hisList = useMemo(() => hisShelf(his.answer), [his.answer]);
  const theirList = useMemo(() => theirShelf(theirs.answer), [theirs.answer]);
  const all = useMemo(
    () => (side === "all" ? [...hisList, ...theirList] : side === "prabhupada" ? hisList : theirList),
    [side, hisList, theirList],
  );
  const facets = useMemo(() => facetsOf(side, all, theirs.answer), [side, all, theirs.answer]);
  const useful = useMemo(() => usefulFacets(all, facets), [all, facets]);
  const judged = !his.answer?.rankingUnavailable && !theirs.answer?.rankingUnavailable;
  const groups = useMemo(() => {
    const fits = all.filter((one) => fitsShelf(one, facets, choice));
    return shelvesInOrder(fits.filter((one) => one.side === "prabhupada"), fits.filter((one) => one.side === "acharyas"), order, theirs.answer, judged);
  }, [all, facets, choice, order, theirs.answer, judged]);
  const fitting = groups.reduce((n, group) => n + group.length, 0);
  const chosen = chosenOf(facets, choice);
  const filtered = isChosen(choice);

  /** Another list begins at its beginning. */
  const which = `${side}|${order}|${chosen.map(({ facet, key }) => `${facet}:${key}`).join("|")}`;
  useLayoutEffect(() => { list.current?.scrollTo({ top: 0, behavior: "instant" }); }, [which]);

  const choose = (next: ShelfChoice) => setChoices((now) => ({ ...now, [side]: next }));
  const shown = [
    ...(side === "acharyas" ? [] : [{ name: "Śrīla Prabhupāda's passages", ...his }]),
    ...(side === "prabhupada" ? [] : [{ name: "The previous ācāryas' passages", ...theirs }]),
  ];
  const found = side === "acharyas" ? 0 : (his.answer?.additionalCount ?? 0) - (his.answer?.additional?.length ?? 0);

  const notes: ReactNode[] = shown.flatMap(({ name, state, again }) => {
    if (state === "coming") return [<p key={name} className="asp-dw-note" role="status">{name} are coming…</p>];
    if (state === "failed") {
      return [
        <p key={name} className="asp-dw-note" role="alert">
          {name} could not be searched this time. {again && <button type="button" onClick={again}>Try again</button>}
        </p>,
      ];
    }
    return [];
  });
  if (narrowed && side !== "prabhupada" && theirs.state === "there") {
    notes.push(<p key="narrowed" className="asp-dw-note">The previous ācāryas&apos; passages come only from what you chose in the filters of their page.</p>);
  }

  return (
    <PopUp labelledBy={title} className="asp-dw" onClose={onClose} onEscape={open ? () => setOpen(null) : undefined}>
      <header className="asp-dw-top">
        <div className="asp-dw-title">
          <p className="asp-dw-kicker">Dig deeper</p>
          <h2 id={title}><span className="asp-sr">Dig deeper: </span>{q}</h2>
        </div>
        <CloseButton onClose={onClose} />
      </header>
      <div className="asp-dw-bar">
        <div className="asp-dw-sides" role="group" aria-label="Whose words are shown">
          {SIDES.map(({ side: one, name, faces }) => (
            <button key={one} type="button" aria-pressed={side === one} onClick={() => { setOpen(null); onSide(one); }}>
              <span aria-hidden="true" className="asp-dw-sidefaces">
                {faces.map((picture) => <Face key={picture} picture={picture} name="" theirs={picture !== HIS_PICTURE} />)}
              </span>
              {name}
            </button>
          ))}
        </div>
        {useful.length > 0 && (
          <ShelfFilters list={all} facets={useful} choice={choice} onChoice={choose} open={open} onOpen={setOpen} shown={fitting} />
        )}
      </div>

      <div ref={list} className="asp-dw-list" data-first="" tabIndex={0} role="region" aria-label="The passages">
        <div className="asp-dw-col">
          <div className="asp-dw-head">
            <p className="asp-dw-count" role="status">
              {filtered ? `${number(fitting)} of ${many(all.length)}` : many(all.length)}
            </p>
            {all.length > 1 && (
              <div className="asp-order" role="group" aria-label="Order">
                <button type="button" aria-pressed={order === "best"} onClick={() => setOrder("best")}>Best match</button>
                <button type="button" aria-pressed={order === "book"} onClick={() => setOrder("book")}>Book order</button>
              </div>
            )}
          </div>

          {filtered && (
            <ul className="asp-chosen" aria-label="Chosen filters">
              {chosen.map(({ facet, key, name }) => (
                <li key={`${facet}:${key}`}>
                  <button type="button" aria-label={`Take away: ${name}`} onClick={() => choose(press(choice, facet, key))}>
                    <span>{name}</span> <span aria-hidden="true">✕</span>
                  </button>
                </li>
              ))}
              <li><button type="button" className="asp-chosen-clear" onClick={() => choose(NO_SHELF_CHOICE)}>Clear all</button></li>
            </ul>
          )}

          {notes}

          <CardList key={which} groups={groups} hisTerms={his.answer?.queryTerms ?? NOTHING} theirTerms={theirs.answer?.queryTerms ?? NOTHING} />

          {fitting === 0 && notes.length === 0 && (
            <p className="asp-dw-none">{filtered ? "No passage fits this choice. Take one filter away." : "This search found no passage here."}</p>
          )}
          {found > 0 && (
            <p className="asp-dw-foot">{number(found)} more of Śrīla Prabhupāda were found. They are left out, because the answer would be too large to send.</p>
          )}
          {fitting > 0 && (side === "acharyas" ? (
            <BeforeYouFollow side="acharyas" className="asp-dw-foot">
              These passages come from translations. Read each one in full in the book, and speak with your <YourGuru /> before you follow it.
            </BeforeYouFollow>
          ) : (
            <BeforeYouFollow side="prabhupada" className="asp-dw-foot">
              These are passages, not the whole teaching. Read each one in full, and speak with your <YourGuru /> before you follow it.
            </BeforeYouFollow>
          ))}
        </div>
      </div>
    </PopUp>
  );
}
