/**
 * 05-one-question.tsx — One question, the exact answer, and the owner's judgement
 *
 * The answer is printed from the stored data by the same components that showed
 * it to the visitor, passage by passage in the same order. Below each passage one
 * press says "does not fit"; the bar at the bottom holds Good, Partly, Wrong and a
 * note, and leads to the next question. Everything is stored at once.
 */
"use client";

import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import NarrativeResponse, { FIRST_VIEW, type AnswerView } from "../results/01-narrative-response";
import DigDeeperPage, { type DigSource } from "../results/03-cinematic-dig-deeper";
import AcharyaCard from "../results/06-acharya-card";
import { useReview } from "@/app/hooks/05-use-review";
import {
  askReview, countryName, didWords, MARKS, ReviewError, seconds, TROUBLE_WORDS, when,
  type Judged, type OneQuestion, type ReviewShelf, type ReviewTrouble,
} from "@/app/lib/43-review";

const SHELVES: readonly { shelf: ReviewShelf; name: string }[] = [
  { shelf: "prabhupada", name: "Śrīla Prabhupāda" }, { shelf: "acharyas", name: "Previous ācāryas" },
];
/** A note is stored when the typing rests for so long. */
const NOTE_RESTS_MS = 900;

/** An answer from an older version of the website, which today's components can no longer print, still shows its words. */
class StoredAnswer extends Component<{ passages: object[]; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="rv-old">
        <p className="rv-note">This answer is from an older version of the website, so it stands here without its look.</p>
        {this.props.passages.map((passage, i) => {
          const { label, acharya, text } = passage as { label?: string; acharya?: string; text?: string };
          return <article key={i}><h3>{i + 1}. {label ?? acharya}</h3><p>{text}</p></article>;
        })}
      </div>
    );
  }
}

const storedJudgement = (kept: Judged | undefined): Judged =>
  ({ mark: kept?.mark ?? null, note: kept?.note ?? null, unfit: kept?.unfit ?? null });

/** Stores the judgement of one answer. What is shown (`judged`) stands above, so it outlives a look at Dig Deeper. */
function useJudgement(id: string, shelf: ReviewShelf, judged: Judged, onJudged: (next: Judged) => void, onKept: () => void) {
  const [state, setState] = useState<"" | "saving" | "saved" | ReviewTrouble>("");
  const timer = useRef<number | undefined>(undefined);
  const waiting = useRef<Judged | null>(null);
  // One after the other: of two quick presses the second must be stored last.
  const before = useRef<Promise<unknown>>(Promise.resolve());

  const store = (next: Judged) => {
    window.clearTimeout(timer.current);
    waiting.current = null;
    setState("saving");
    before.current = before.current.then(() => askReview("judge", { id, shelf, ...next })).then(
      () => { setState("saved"); onKept(); },
      (error: unknown) => setState(error instanceof ReviewError ? error.trouble : "unknown"),
    );
  };
  const latest = useRef(store);
  useEffect(() => { latest.current = store; });
  // Whoever leaves while still typing loses nothing.
  useEffect(() => () => { if (waiting.current) latest.current(waiting.current); }, []);

  return {
    state,
    judge: (change: Partial<Judged>) => {
      const next = { ...judged, ...change };
      onJudged(next);
      store(next);
    },
    write: (note: string) => {
      const next = { ...judged, note };
      onJudged(next);
      waiting.current = next;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => latest.current(next), NOTE_RESTS_MS);
    },
  };
}

function Answer({ one, shelf, judged, onJudged, onDig, view, onView, onKept, onNext }: {
  one: OneQuestion;
  shelf: ReviewShelf;
  judged: Judged;
  onJudged: (next: Judged) => void;
  onDig: (source?: DigSource) => void;
  view: AnswerView;
  onView: (view: AnswerView) => void;
  onKept: () => void;
  onNext: (() => void) | null;
}) {
  const kept = one.answers[shelf];
  const { state, judge, write } = useJudgement(one.id, shelf, judged, onJudged, onKept);
  const [noteOpen, setNoteOpen] = useState(Boolean(judged.note));
  const his = one.exact.prabhupada;
  const theirs = one.exact.acharyas;
  const unfit = judged.unfit ?? [];

  const under = (index: number) => {
    const nr = index + 1;
    const on = unfit.includes(nr);
    return (
      <button type="button" className="rv-unfit" aria-pressed={on}
        onClick={() => judge({ unfit: on ? unfit.filter((n) => n !== nr) : [...unfit, nr] })}>
        {on ? "✕ You marked: does not fit the question" : "Does not fit the question"}
      </button>
    );
  };

  return (
    <>
      <div className="rv-exact">
        {kept?.state === "failed" && (
          <p className="rv-empty">The search failed, and the visitor was told so. Code: {kept.code ?? "unknown"}.</p>
        )}
        {shelf === "prabhupada" && his && (
          <StoredAnswer passages={his.passages}>
            <NarrativeResponse results={his} view={view} onView={onView} onSearch={() => undefined} onOpenDigDeeper={onDig} under={under} />
          </StoredAnswer>
        )}
        {shelf === "acharyas" && theirs && (
          <StoredAnswer passages={theirs.passages}>
            <div className="asp-adv-page rv-acharyas asp-sec">
              {theirs.passages.length === 0 && <p className="rv-empty">No passage was found.</p>}
              {theirs.passages.map((p, i) => <AcharyaCard key={p.id} p={p} index={i} queryTerms={theirs.queryTerms} under={under(i)} />)}
            </div>
          </StoredAnswer>
        )}
      </div>

      <section className="rv-judge" aria-label="Your judgement">
        {noteOpen && (
          <div className="rv-judge-note">
            <label htmlFor="rv-note" className="asp-sr">Your note</label>
            <textarea id="rv-note" rows={2} maxLength={4000} placeholder="Your note" value={judged.note ?? ""} onChange={(event) => write(event.target.value)} />
          </div>
        )}
        <div className="rv-judge-row">
          <div className="rv-marks" role="group" aria-label="How good is this answer?">
            {MARKS.map(({ mark, name, sign }) => (
              <button key={mark} type="button" data-mark={mark} aria-pressed={judged.mark === mark}
                onClick={() => judge({ mark: judged.mark === mark ? null : mark })}>
                <i aria-hidden="true">{sign}</i> {name}
              </button>
            ))}
          </div>
          <button type="button" className="rv-quiet" aria-expanded={noteOpen} onClick={() => setNoteOpen((open) => !open)}>Note</button>
          {onNext && <button type="button" className="rv-quiet" onClick={onNext}>Next →</button>}
          <span className="rv-saved" role="status">
            {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state ? `Not saved. ${TROUBLE_WORDS[state]}` : ""}
          </span>
        </div>
      </section>
    </>
  );
}

export default function OneQuestionView({ id, onBack, onOpen, onKept, onNext, onTrouble }: {
  id: string;
  onBack: () => void;
  onOpen: (id: string) => void;
  /** A judgement was stored: the list and the numbers are no longer fresh. */
  onKept: () => void;
  onNext: (() => void) | null;
  onTrouble: (trouble: ReviewTrouble) => void;
}) {
  const { data: one, trouble } = useReview<OneQuestion | null>("one", { id });
  const [picked, setPicked] = useState<ReviewShelf | null>(null);
  /** What was judged since the question was opened. */
  const [judgements, setJudgements] = useState<Partial<Record<ReviewShelf, Judged>>>({});
  const [dig, setDig] = useState<{ source: DigSource | null } | null>(null);
  const [view, setView] = useState<AnswerView>(FIRST_VIEW);
  const heading = useRef<HTMLHeadingElement>(null);
  const place = useRef(0);

  useEffect(() => { if (trouble) onTrouble(trouble); }, [trouble, onTrouble]);
  useEffect(() => { if (one) heading.current?.focus({ preventScroll: true }); }, [one]);

  if (!one) {
    return (
      <div className="rv-body">
        <button type="button" className="rv-back" onClick={onBack}>← All questions</button>
        <p className="rv-empty" role="status">{trouble ? "" : "Opening…"}</p>
      </div>
    );
  }

  const his = one.exact.prabhupada;
  if (dig && his) {
    return (
      <DigDeeperPage q={one.words} list={his.additional} totalCount={his.additionalCount} truncated={his.additionalTruncated} initialSource={dig.source}
        onBack={() => {
          setDig(null);
          requestAnimationFrame(() => window.scrollTo({ top: place.current, behavior: "instant" }));
        }} />
    );
  }

  const there = SHELVES.filter(({ shelf }) => one.answers[shelf]);
  const shelf = picked ?? there[0]?.shelf ?? "prabhupada";
  const did = didWords(one.acts);
  const facts = [
    when(one.at), one.country && countryName(one.country), one.device, one.own && "your own visit",
    one.came_from && `came from ${one.came_from}`, `waited ${seconds(one.answers[there[0]?.shelf ?? "prabhupada"]?.ms ?? null)}`,
  ];

  return (
    <>
      <div className="rv-body rv-one">
        <button type="button" className="rv-back" onClick={onBack}>← All questions</button>
        <h1 ref={heading} tabIndex={-1}>{one.words}</h1>
        <p className="rv-meta">{facts.filter(Boolean).join(" · ")}</p>
        <dl className="rv-facts">
          {one.corrected && <><dt>Also searched as</dt><dd>{one.corrected}</dd></>}
          {one.topics.length > 0 && <><dt>Topics</dt><dd>{one.topics.map((t) => t.name).join(", ")}</dd></>}
          {one.filters && <><dt>Only the ācāryas</dt><dd>{Object.values(one.filters).flat().join(", ") || "without filters"}</dd></>}
          {there.some(({ shelf: s }) => one.answers[s]?.state === "missing") && <><dt>Search</dt><dd>A step was missing</dd></>}
        </dl>
        <details className="rv-did">
          <summary>What this visitor did</summary>
          {did.length === 0 ? <p className="rv-note">Nothing was seen: the visitor left before the answer came, or the browser told nothing.</p> : (
            <ol>{did.map((line, i) => <li key={i}><time>{when(line.at).split(", ")[1]}</time> {line.words}</li>)}</ol>
          )}
          {one.same_visitor.length > 0 && (
            <>
              <h3>The same visitor also asked that day</h3>
              <ul>{one.same_visitor.map((other) => <li key={other.id}><button type="button" onClick={() => onOpen(other.id)}>{other.words}</button></li>)}</ul>
            </>
          )}
        </details>
        <p className="rv-exact-head">The exact answer</p>
        {there.length > 1 && (
          <div className="rv-chips" role="group" aria-label="Whose words">
            {there.map(({ shelf: s, name }) => (
              <button key={s} type="button" aria-pressed={s === shelf} onClick={() => setPicked(s)}>
                {name} <small>{one.answers[s]?.passages}{one.answers[s]?.seen ? "" : ", not looked at"}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      <Answer
        key={shelf}
        one={one}
        shelf={shelf}
        judged={judgements[shelf] ?? storedJudgement(one.answers[shelf])}
        onJudged={(next) => setJudgements((all) => ({ ...all, [shelf]: next }))}
        view={view}
        onView={setView}
        onDig={(source) => {
          place.current = window.scrollY;
          setDig({ source: source ?? null });
          window.scrollTo({ top: 0, behavior: "instant" });
        }}
        onKept={onKept}
        onNext={onNext}
      />
    </>
  );
}
