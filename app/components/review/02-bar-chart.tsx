/**
 * 02-bar-chart.tsx — Bars side by side, one or two series, on one axis
 *
 * Plain HTML, so it fits a phone and a wide screen alike. A finger, a mouse or
 * the arrow keys show the numbers of one bar; the same numbers stand in a table
 * below. Colours are the two checked ones of app/review.css.
 */
"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { inFull, scale } from "@/app/lib/43-review";

export interface Series { name: string; values: number[] }

/** At most so many names stand under the bars; more would touch each other on a phone. */
const MOST_NAMES = 4;

export default function BarChart({ title, names, series, first }: {
  title: string;
  /** One for each group of bars: "25 Dec". */
  names: string[];
  series: Series[];
  /** The head of the table's first column: "Day". */
  first: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const lines = scale(Math.max(0, ...series.flatMap((s) => s.values)));
  const top = lines[lines.length - 1];
  const every = Math.max(1, Math.ceil(names.length / MOST_NAMES));

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setActive(Math.min(names.length - 1, Math.max(0, Math.floor(((event.clientX - left) / width) * names.length))));
  };
  const step = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") setActive(null);
    if (!move) return;
    event.preventDefault();
    setActive((now) => (now === null ? names.length - 1 : Math.min(names.length - 1, Math.max(0, now + move))));
  };

  return (
    <figure className="rv-chart">
      <figcaption>
        <h2>{title}</h2>
        {series.length > 1 && (
          <ul className="rv-legend">
            {series.map((s, i) => <li key={s.name}><span aria-hidden="true" data-series={i} />{s.name}</li>)}
          </ul>
        )}
      </figcaption>

      <div className="rv-plot">
        <div className="rv-lines" aria-hidden="true">
          {lines.map((n) => <span key={n} style={{ bottom: `${(100 * n) / top}%` }}>{inFull(n)}</span>)}
        </div>
        <div
          className="rv-bars"
          role="img"
          tabIndex={0}
          aria-label={active === null
            ? `${title}. The numbers stand in the table below; the arrow keys go from bar to bar.`
            : `${names[active]}: ${series.map((s) => `${s.values[active]} ${s.name.toLowerCase()}`).join(", ")}`}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={step}
        >
          {names.map((name, i) => (
            <span key={`${name}-${i}`} className="rv-group" data-active={active === i || undefined}>
              {series.map((s, k) => (
                <span key={s.name} className="rv-bar" data-series={k} style={{ height: `${(100 * s.values[i]) / top}%` }} />
              ))}
            </span>
          ))}
          {active !== null && (
            <span className="rv-tip" aria-hidden="true" style={{ left: `clamp(70px, ${(100 * (active + 0.5)) / names.length}%, calc(100% - 70px))` }}>
              <b>{names[active]}</b>
              {series.map((s, k) => (
                <span key={s.name}><i data-series={k} />{s.name} <strong>{inFull(s.values[active])}</strong></span>
              ))}
            </span>
          )}
        </div>
        <div className="rv-names" aria-hidden="true">
          {names.map((name, i) => (
            // Counted from the right, so that the newest one always has its name.
            <span key={`${name}-${i}`}>{(names.length - 1 - i) % every === 0 ? <em>{name}</em> : null}</span>
          ))}
        </div>
      </div>

      <details className="rv-table">
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th scope="col">{first}</th>{series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
          <tbody>
            {names.map((name, i) => (
              <tr key={`${name}-${i}`}><th scope="row">{name}</th>{series.map((s) => <td key={s.name}>{inFull(s.values[i])}</td>)}</tr>
            )).reverse()}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
