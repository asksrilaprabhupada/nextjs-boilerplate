/**
 * 09-shelf-filters.tsx — The filters of Dig Deeper
 *
 * One quiet line for each filter; a press opens its choices, each with the number
 * of passages it would show. A book opens further into its cantos and chapters.
 * On a computer they stand beside the passages, on a phone in a window that comes
 * up from the foot of the screen. The rules are in app/lib/48-shelf-filters.ts;
 * nothing here asks a server, so the passages change with the press.
 *
 * A choice that would show nothing is grey and stays where it is.
 */
"use client";

import { useId, useMemo, useState } from "react";
import { CloseButton, PopUp } from "../cinematic/22-pop-up";
import { nameFits } from "@/app/lib/34-advanced-filters";
import {
  isChosen, NO_SHELF_CHOICE, optionsOf, press, tickOf,
  type Facet, type ShelfChoice, type ShelfOption,
} from "@/app/lib/48-shelf-filters";

/** So many choices stand in an open filter; more than a few beyond that wait behind a press. */
const AT_FIRST = 6;
const A_FEW = 2;

function Chevron() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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
    <ul className="asp-opts">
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

function OneFilter<P>({ facet, list, facets, choice, onChoice, openAtFirst }: PanelProps<P> & { facet: Facet<P>; openAtFirst: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(openAtFirst || Boolean(choice[facet.id]));
  const [whole, setWhole] = useState(false);
  const [find, setFind] = useState("");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const options = useMemo(() => optionsOf(list, facet, facets, choice), [list, facet, facets, choice]);
  const ticked = choice[facet.id]?.length ?? 0;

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

  const long = options.length > AT_FIRST + A_FEW;
  const found = find.trim() ? options.filter((option) => nameFits(option.name, find)) : options;
  const shown = !long || whole || find.trim()
    ? found
    : options.filter((option, i) => i < AT_FIRST || tickOf(choice, facet.id, option.key) !== "off");

  return (
    <section className="asp-facet">
      <h3>
        <button type="button" className="asp-facet-head" aria-expanded={open} aria-controls={id}
          data-empty={options.every((option) => option.count === 0) || undefined} onClick={() => setOpen((now) => !now)}>
          {facet.name}
          {ticked > 0 && <span className="asp-facet-ticked"><span className="asp-sr">, chosen: </span>{ticked}</span>}
          <Chevron />
        </button>
      </h3>
      {open && (
        <div id={id} className="asp-facet-body" role="group" aria-label={facet.name}>
          {long && facet.find && (
            <input className="asp-find" type="search" aria-label={facet.find} placeholder={facet.find} value={find} autoComplete="off"
              onChange={(event) => setFind(event.target.value)} />
          )}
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
            <Options facet={facet.id} options={shown} choice={choice} opened={opened} onOpen={flip} onPress={pressed} />
          )}
          {shown.length === 0 && <p className="asp-drop-none">Nothing with this name.</p>}
          {long && !find.trim() && facet.look !== "pills" && (
            <button type="button" className="asp-facet-all" aria-expanded={whole} onClick={() => setWhole((now) => !now)}>
              {whole ? "Show fewer" : `Show all ${options.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Every filter, one under the other. The first few are open. */
export function ShelfFilters<P>({ openAtFirst, ...panel }: PanelProps<P> & { openAtFirst: number }) {
  return <>{panel.facets.map((facet, i) => <OneFilter key={facet.id} facet={facet} {...panel} openAtFirst={i < openAtFirst} />)}</>;
}

/** The same filters in a window, for a phone. The passages behind it change at once. */
export function ShelfFiltersWindow<P>({ shown, onClose, hint, ...panel }: PanelProps<P> & {
  /** How many passages fit now. */
  shown: number;
  onClose: () => void;
  hint: string;
}) {
  const heading = useId();
  return (
    <PopUp labelledBy={heading} className="asp-fw" onClose={onClose}>
      <div className="asp-pop-head">
        <h2 id={heading}>Filters</h2>
        <CloseButton onClose={onClose} />
      </div>
      <ShelfFilters {...panel} openAtFirst={1} />
      <p className="asp-shelf-hint">{hint}</p>
      <div className="asp-fw-foot">
        <button type="button" className="asp-drop-clear" disabled={!isChosen(panel.choice)} onClick={() => panel.onChoice(NO_SHELF_CHOICE)}>Clear all</button>
        <button type="button" className="asp-drop-show" onClick={onClose}>
          Show {shown} {shown === 1 ? "passage" : "passages"}
        </button>
      </div>
    </PopUp>
  );
}
