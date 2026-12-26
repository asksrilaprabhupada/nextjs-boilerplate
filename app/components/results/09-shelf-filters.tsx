/**
 * 09-shelf-filters.tsx — The filters of Dig Deeper
 *
 * One small button for each filter, in the bar above the passages that never
 * scrolls away; a press opens its choices under it, each with the number of
 * passages it would show. A book opens further into its cantos and chapters. One
 * panel is open at a time; the same button, a press beside it or Escape closes it.
 * The rules are in app/lib/48-shelf-filters.ts; nothing here asks a server, so the
 * passages change with the press.
 *
 * A choice that would show nothing is grey and stays where it is.
 */
"use client";

import { useId, useMemo, useState, type CSSProperties } from "react";
import { nameFits } from "@/app/lib/34-advanced-filters";
import { optionsOf, press, tickOf, type Facet, type ShelfChoice, type ShelfOption } from "@/app/lib/48-shelf-filters";

/** A longer list than this gets a box that finds a choice by its name. */
const LONG = 8;

function Chevron() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

const TICKED = { on: "true", part: "mixed", off: "false" } as const;
const SIGN = { on: "✓", part: "–", off: "" } as const;

interface PanelProps<P> {
  list: readonly P[];
  facets: readonly Facet<P>[];
  choice: ShelfChoice;
  onChoice: (next: ShelfChoice) => void;
}

function Options({ facet, options, choice, opened, onOpen, onPress }: {
  facet: string;
  options: readonly ShelfOption[];
  choice: ShelfChoice;
  /** The books and cantos that are open. */
  opened: ReadonlySet<string>;
  onOpen: (key: string) => void;
  onPress: (option: ShelfOption) => void;
}) {
  return (
    <ul className="asp-opts" data-inside={options.some((option) => option.inside.length > 0) || undefined}>
      {options.map((option) => {
        const tick = tickOf(choice, facet, option.key);
        const open = opened.has(option.key);
        return (
          <li key={option.key}>
            <div className="asp-opt">
              <button type="button" className="asp-fr" role="checkbox" aria-checked={TICKED[tick]}
                disabled={option.count === 0 && tick === "off"} onClick={() => onPress(option)}>
                <span aria-hidden="true" className="asp-fr-box">{SIGN[tick]}</span>
                <span className="asp-opt-name">{option.name}</span>
                <span className="asp-opt-count">{option.count}</span>
              </button>
              {option.inside.length > 0 && (
                <button type="button" className="asp-opt-in" aria-expanded={open} aria-label={`Inside ${option.name}`} onClick={() => onOpen(option.key)}>
                  <Chevron />
                </button>
              )}
            </div>
            {open && option.inside.length > 0 && (
              <Options facet={facet} options={option.inside} choice={choice} opened={opened} onOpen={onOpen} onPress={onPress} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FilterPanel<P>({ id, facet, list, facets, choice, onChoice, place, shown, onClose }: PanelProps<P> & {
  id: string;
  facet: Facet<P>;
  place: CSSProperties;
  shown: number;
  onClose: () => void;
}) {
  const [find, setFind] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const options = useMemo(() => optionsOf(list, facet, facets, choice), [list, facet, facets, choice]);

  const flip = (key: string, on = !opened.has(key)) => setOpened((now) => {
    const next = new Set(now);
    if (on) next.add(key); else next.delete(key);
    return next;
  });
  const pressed = (option: ShelfOption) => {
    // Whoever chose a book often wants one part of it next.
    if (tickOf(choice, facet.id, option.key) === "off") flip(option.key, true);
    onChoice(press(choice, facet.id, option.key));
  };
  const found = find.trim() ? options.filter((option) => nameFits(option.name, find)) : options;

  return (
    <div id={id} className="asp-dw-panel" style={place} role="group" aria-label={facet.name}>
      {facet.find && options.length > LONG && (
        <input className="asp-find" type="search" aria-label={facet.find} placeholder={facet.find} value={find} autoComplete="off"
          onChange={(event) => setFind(event.target.value)} />
      )}
      <div className="asp-dw-options">
        {facet.look === "pills" ? (
          <div className="asp-pills">
            {options.map((option) => {
              const on = tickOf(choice, facet.id, option.key) === "on";
              return (
                <button key={option.key} type="button" role="checkbox" aria-checked={on} disabled={option.count === 0 && !on} onClick={() => pressed(option)}>
                  {option.name} <span>{option.count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <Options facet={facet.id} options={found} choice={choice} opened={opened} onOpen={flip} onPress={pressed} />
        )}
        {found.length === 0 && <p className="asp-drop-none">Nothing with this name.</p>}
      </div>
      <div className="asp-drop-foot">
        <button type="button" className="asp-drop-clear" disabled={!choice[facet.id]?.length}
          onClick={() => onChoice({ ...choice, [facet.id]: [] })}>Clear</button>
        <button type="button" className="asp-drop-show" onClick={onClose}>
          Show {shown} {shown === 1 ? "passage" : "passages"}
        </button>
      </div>
    </div>
  );
}

/** The buttons, and the panel of the one that is open. */
export default function ShelfFilters<P>({ open, onOpen, shown, ...panel }: PanelProps<P> & {
  /** Which filter is open. */
  open: string | null;
  onOpen: (facet: string | null) => void;
  /** How many passages fit now. */
  shown: number;
}) {
  const id = useId();
  const [place, setPlace] = useState<CSSProperties>({});
  const facet = panel.facets.find((one) => one.id === open);

  return (
    <>
      {facet && <div aria-hidden="true" className="asp-dw-away" onClick={() => onOpen(null)} />}
      <div className="asp-dw-filters" role="group" aria-label="Filters">
        {panel.facets.map(({ id: one, name }) => {
          const ticked = panel.choice[one]?.length ?? 0;
          return (
            <button key={one} type="button" className="asp-fb" data-lit={ticked > 0 || undefined}
              aria-expanded={open === one} aria-controls={open === one ? id : undefined}
              onClick={({ currentTarget: button }) => {
                // The panel hangs under its button; app/dig-deeper.css keeps it inside the window.
                setPlace({ "--at-left": `${button.offsetLeft}px`, "--at-top": `${button.offsetTop + button.offsetHeight + 8}px` } as CSSProperties);
                onOpen(open === one ? null : one);
              }}>
              {name}
              {ticked > 0 ? <span className="asp-dw-ticked"><span className="asp-sr">, chosen: </span>{ticked}</span> : <Chevron />}
            </button>
          );
        })}
      </div>
      {facet && <FilterPanel key={facet.id} id={id} facet={facet} place={place} shown={shown} onClose={() => onOpen(null)} {...panel} />}
    </>
  );
}
