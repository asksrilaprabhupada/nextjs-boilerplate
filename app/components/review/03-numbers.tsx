/**
 * 03-numbers.tsx — The overview: how many came, what they asked, what they did
 *
 * First the few numbers that matter, the days, the most asked questions and what
 * people do with an answer. Everything else waits behind "More numbers".
 */
"use client";

import type { ReactNode } from "react";
import BarChart from "./02-bar-chart";
import {
  barsOf, compared, countryName, dayName, inFull, seconds,
  type Counted, type Only, type Overview, type Period,
} from "@/app/lib/43-review";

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

const PAGE_NAMES: Record<string, string> = {
  "/": "Ask (home)", "/search": "An answer", "/advanced": "The ācāryas' page", "/privacy": "Privacy",
};

export default function Numbers({ overview, days, onQuestion, onList }: {
  overview: Overview;
  days: Period;
  onQuestion: (id: string) => void;
  onList: (only: Only) => void;
}) {
  const { totals: now, before, steps } = overview;
  const bars = barsOf(overview.days);
  const compare = (key: "visitors" | "questions" | "pages") => compared(now[key], before?.[key], days);
  const named = (list: Counted[], name: (raw: string) => string) => list.map((x) => ({ ...x, name: name(x.name) }));
  const did: Counted[] = [
    { name: "Saw the answer", times: steps.seen },
    { name: "Showed all passages", times: steps.whole },
    { name: "Read a passage in full", times: steps.read },
    { name: "Opened Dig Deeper", times: steps.dig },
    { name: "Looked at the ācāryas", times: steps.acharyas },
    { name: "Opened a source", times: steps.open },
    { name: "Copied a passage", times: steps.copy },
  ];

  return (
    <div className="rv-numbers">
      <div className="rv-tiles">
        <Tile name="Visitors" value={inFull(now.visitors)} note={compare("visitors")} />
        <Tile name="Questions" value={inFull(now.questions)} note={compare("questions")} onOpen={() => onList(null)} />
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
        title={bars.length === overview.days.length ? "Each day" : "Over time"}
        first={bars.length === overview.days.length ? "Day" : "Stretch"}
        names={bars.map((b) => b.name)}
        series={[
          { name: "Visitors", values: bars.map((b) => b.visitors) },
          { name: "Questions", values: bars.map((b) => b.questions) },
        ]}
      />

      <div className="rv-two">
        <CountedList
          title="Most asked"
          list={overview.asked.map((x) => ({ name: x.words, times: x.times, id: x.id }))}
          empty="No questions in this time."
          onOpen={onQuestion}
        />
        <CountedList
          title="What people do with an answer"
          list={did}
          of={now.questions + now.filtered}
          empty=""
          note={steps.reach ? `Half of them read down to passage ${steps.reach} or further.` : undefined}
        />
      </div>

      <details className="rv-more">
        <summary>More numbers</summary>
        <div className="rv-two">
          <CountedList title="Topics" list={overview.topics} empty="No topics yet." note="Picked by the language model from the library's own list." />
          <CountedList title="Books shown" list={overview.books} empty="No passages yet." note="How many passages each gave to Śrīla Prabhupāda's answers." />
          <CountedList title="Passages opened or copied" list={overview.opened} empty="None yet." />
          <CountedList title="Pages opened" list={named(overview.pages, (p) => PAGE_NAMES[p] ?? p)} empty="None yet." note={`${inFull(now.pages)} in all.`} />
          <CountedList title="Countries" list={named(overview.countries, countryName)} empty="None yet." />
          <CountedList title="Devices" list={named(overview.devices, (d) => d || "Not known")} empty="None yet." />
          <CountedList title="Came from" list={named(overview.came_from, (s) => s || "Typed the address, or not known")} empty="None yet." />
          <section className="rv-card">
            <h2>How long people wait</h2>
            <p className="rv-big">{seconds(now.median_ms)}</p>
            <p className="rv-note">Half of the answers were there sooner, half later.</p>
          </section>
        </div>
        <BarChart
          title="Questions by the hour, German time"
          first="Hour"
          names={overview.hours.map((_, h) => `${h}:00`)}
          series={[{ name: "Questions", values: overview.hours }]}
        />
      </details>

      <p className="rv-foot">
        {overview.first ? `Kept since ${dayName(overview.first.slice(0, 10))}. ` : "Nothing has been kept yet. "}
        A visitor is counted once a day; somebody who comes back tomorrow counts again. Everything older than 12 months is deleted.
      </p>
    </div>
  );
}
