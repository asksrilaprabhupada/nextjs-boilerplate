/**
 * 03-numbers.tsx — The overview: how many visits, how many questions, which ones
 *
 * First the few numbers that matter, the days and the most asked questions. The
 * topics and the books wait behind "More numbers". All of it is counted from the
 * questions and answers; nothing here is about who asked.
 */
"use client";

import type { ReactNode } from "react";
import BarChart from "./02-bar-chart";
import {
  barsOf, compared, dayName, inFull, seconds,
  type Counted, type Only, type Overview, type Period,
} from "@/app/lib/43-review";
import { KEPT_MONTHS } from "@/app/lib/44-privacy";

function Tile({ name, value, note, onOpen }: { name: string; value: string; note: string | null; onOpen?: () => void }) {
  const inside = <><span>{name}</span><strong>{value}</strong>{note && <small>{note}</small>}</>;
  return onOpen
    ? <button type="button" className="rv-tile" onClick={onOpen}>{inside}</button>
    : <div className="rv-tile">{inside}</div>;
}

/** Names with their numbers and a thin bar. `of` is the whole; without it the bars compare with the longest. */
function CountedList({ title, list, of, empty, note, onOpen }: {
  title: string;
  list: (Counted & { id?: string })[];
  of?: number;
  empty: string;
  note?: ReactNode;
  onOpen?: (id: string) => void;
}) {
  const whole = of || Math.max(1, ...list.map((x) => x.times));
  return (
    <section className="rv-card">
      <h2>{title}</h2>
      {note && <p className="rv-note">{note}</p>}
      {list.length === 0 ? <p className="rv-note">{empty}</p> : (
        <ol className="rv-counted">
          {list.map((x) => (
            <li key={x.id ?? x.name}>
              {x.id && onOpen ? <button type="button" onClick={() => onOpen(x.id!)}>{x.name}</button> : <span>{x.name}</span>}
              <b>{inFull(x.times)}</b>
              <i aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * x.times) / whole)}%` }} /></i>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** "9 good · 2 partly"; what did not happen is not said. */
const some = (...parts: [count: number, words: string][]): string =>
  parts.filter(([count]) => count > 0).map(([count, words]) => `${inFull(count)} ${words}`).join(" · ");

export default function Numbers({ overview, days, onQuestion, onList }: {
  overview: Overview;
  days: Period;
  onQuestion: (id: string) => void;
  onList: (only: Only) => void;
}) {
  const { totals: now, before } = overview;
  const bars = barsOf(overview.days);
  const daily = bars.length === overview.days.length;

  return (
    <div className="rv-numbers">
      <div className="rv-tiles">
        <Tile name="Visits" value={inFull(now.visits)} note={compared(now.visits, before?.visits, days)} />
        <Tile name="Questions" value={inFull(now.questions)} note={compared(now.questions, before?.questions, days)} onOpen={() => onList(null)} />
        <Tile
          name="Reviewed by you"
          value={`${inFull(now.reviewed)} of ${inFull(now.questions + now.filtered)}`}
          note={now.reviewed ? some([now.good, "good"], [now.partly, "partly"], [now.wrong, "wrong"]) : "nothing yet"}
          onOpen={() => onList("open")}
        />
        <Tile
          name="Search trouble"
          value={inFull(now.trouble)}
          note={now.trouble ? some([now.failed, "failed"], [now.missing, "with a step missing"], [now.nothing, "found nothing"]) : "every search was complete"}
          onOpen={() => onList("trouble")}
        />
      </div>

      <BarChart
        title={daily ? "Each day" : "Over time"}
        first={daily ? "Day" : "Stretch"}
        names={bars.map((b) => b.name)}
        series={[
          { name: "Visits", values: bars.map((b) => b.visits) },
          { name: "Questions", values: bars.map((b) => b.questions) },
        ]}
      />

      <CountedList
        title="Most asked"
        list={overview.asked.map((x) => ({ name: x.words, times: x.times, id: x.id }))}
        empty="No questions in this time."
        onOpen={onQuestion}
      />

      <details className="rv-more">
        <summary>More numbers</summary>
        <div className="rv-two">
          <CountedList title="Topics" list={overview.topics} empty="No topics yet." note="Picked by the language model from the library's own list." />
          <CountedList title="Books shown" list={overview.books} empty="No passages yet." note="How many passages each gave to Śrīla Prabhupāda's answers." />
          <section className="rv-card">
            <h2>How long an answer takes</h2>
            <p className="rv-big">{seconds(now.median_ms)}</p>
            <p className="rv-note">Half of the answers were there sooner, half later.</p>
          </section>
        </div>
      </details>

      <p className="rv-foot">
        {overview.first ? `Kept since ${dayName(overview.first)}. ` : "Nothing has been kept yet. "}
        Each time somebody opens the website is one visit. Nothing is kept about who it was. Everything older than {KEPT_MONTHS} months is deleted.
      </p>
    </div>
  );
}
