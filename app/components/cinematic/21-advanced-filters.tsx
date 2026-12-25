/**
 * 21-advanced-filters.tsx — The four small filters of Advanced
 *
 * Ācārya, Book, Scripture and Kind, each a small button with a drop-down list;
 * on the phone one button "Filters" opens the same panel with the four on top.
 * Ticks are gathered while the panel is open and searched once, when it closes:
 * each search asks the whole library again, inside the chosen books only.
 *
 * Only choices that lead somewhere are offered: what finds nothing beside the
 * other filters is greyed out, and the long list of books leaves it out.
 */
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { isFiltered, nameFits, openOptions, sameChoice } from "@/app/lib/34-advanced-filters";
import { NO_CHOICE, FILTER_GROUPS, type AdvancedFilters, type FilterChoice, type FilterGroup } from "@/app/lib/types/02-advanced";

const NAMES: Record<FilterGroup, string> = { by: "Ācārya", book: "Book", scripture: "Scripture", kind: "Kind" };
const FIND: Partial<Record<FilterGroup, string>> = { by: "Find an ācārya", book: "Find a book" };

/** "Ācārya", or the first choice and how many more there are. */
function labelOf(filters: AdvancedFilters, choice: FilterChoice, group: FilterGroup): string {
  const chosen = filters[group].filter((o) => choice[group].includes(o.id));
  if (chosen.length === 0) return NAMES[group];
  return chosen.length === 1 ? chosen[0].name : `${chosen[0].name} +${chosen.length - 1}`;
}

function Chevron() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export default function AdvancedFilterBar({
  filters,
  choice,
  onChoose,
  status,
}: {
  filters: AdvancedFilters;
  choice: FilterChoice;
  onChoose: (next: FilterChoice) => void;
  /** "Searching…" or how many passages there are. */
  status: string;
}) {
  const [open, setOpen] = useState<FilterGroup | null>(null);
  const [draft, setDraft] = useState(choice);
  const [find, setFind] = useState("");
  const [place, setPlace] = useState<CSSProperties>({});
  const bar = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const isOpen = open !== null;

  useEffect(() => { if (isOpen) panel.current?.focus({ preventScroll: true }); }, [isOpen]);

  const show = (group: FilterGroup, from?: HTMLButtonElement) => {
    if (from) {
      // The same button again closes; another one keeps what is ticked already.
      if (isOpen && from === opener.current) return close();
      opener.current = from;
      if (!isOpen) setDraft(choice);
      // The panel hangs under its button, but never out of the page.
      const width = group === "book" ? 460 : 390;
      const left = Math.max(0, Math.min(from.offsetLeft, (bar.current?.clientWidth ?? 0) - width));
      setPlace({ "--at-left": `${left}px`, "--at-top": `${from.offsetTop + 54}px`, "--wide": `${width}px` } as CSSProperties);
    }
    setFind("");
    setOpen(group);
  };

  const close = () => {
    if (!isOpen) return;
    setOpen(null);
    opener.current?.focus({ preventScroll: true });
    if (!sameChoice(draft, choice)) onChoose(draft);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && isOpen) {
      e.stopPropagation();
      close();
    }
  };

  const toggle = (group: FilterGroup, id: string) =>
    setDraft((now) => ({
      ...now,
      [group]: now[group].includes(id) ? now[group].filter((x) => x !== id) : [...now[group], id],
    }));

  const rows = useMemo(() => {
    if (!open) return [];
    const possible = openOptions(filters, draft, open);
    return filters[open].flatMap((option) => {
      const under = "under" in option ? String(option.under) : null;
      const on = draft[open].includes(option.id);
      const leads = on || possible.has(option.id);
      if (open === "book" && !leads) return [];
      if (!nameFits(under ? `${option.name} ${under}` : option.name, find)) return [];
      return [{ ...option, under, on, leads }];
    });
  }, [filters, draft, open, find]);

  const chosenCount = FILTER_GROUPS.reduce((n, g) => n + choice[g].length, 0);

  const groupButton = (group: FilterGroup, shown: FilterChoice, inPanel: boolean) => (
    <button
      key={group}
      type="button"
      className="asp-fb"
      data-lit={shown[group].length > 0 ? "true" : undefined}
      aria-expanded={open === group}
      aria-label={shown[group].length > 0 ? `${NAMES[group]}: ${labelOf(filters, shown, group)}` : undefined}
      onClick={(e) => (inPanel ? show(group) : show(group, e.currentTarget))}
    >
      <span className="asp-fb-text">{inPanel && shown[group].length > 0 ? `${NAMES[group]} · ${shown[group].length}` : labelOf(filters, shown, group)}</span>
      {!inPanel && <Chevron />}
    </button>
  );

  return (
    <section ref={bar} className="asp-filters" aria-label="Filters" data-open={isOpen ? "true" : undefined} onKeyDown={onKeyDown}>
      <div className="asp-filters-row">
        {FILTER_GROUPS.map((group) => (
          <span key={group} className="asp-filters-wide">{groupButton(group, choice, false)}</span>
        ))}
        <button
          type="button"
          className="asp-fb asp-filters-one"
          data-lit={chosenCount > 0 ? "true" : undefined}
          aria-expanded={isOpen}
          onClick={(e) => show("by", e.currentTarget)}
        >
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          {chosenCount > 0 ? `Filters · ${chosenCount}` : "Filters"}
        </button>
        {isFiltered(choice) && (
          <button type="button" className="asp-filters-clear" onClick={() => onChoose(NO_CHOICE)}>Clear all</button>
        )}
        <p className="asp-filters-status" role="status">{status}</p>
      </div>

      {open && (
        <>
          <div aria-hidden="true" className="asp-filters-away" onClick={close} />
          <div ref={panel} className="asp-drop" role="dialog" aria-label={`Filter: ${NAMES[open]}`} tabIndex={-1} style={place}>
            <div className="asp-drop-groups">
              {FILTER_GROUPS.map((group) => groupButton(group, draft, true))}
            </div>
            {FIND[open] && (
              <>
                <label className="asp-sr" htmlFor="asp-find">{FIND[open]}</label>
                <input
                  id="asp-find"
                  className="asp-find"
                  type="search"
                  placeholder={FIND[open]}
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  autoComplete="off"
                />
              </>
            )}
            <div key={open} className="asp-drop-list" role="group" aria-label={NAMES[open]}>
              {rows.map((row, i) => (
                <div key={row.id}>
                  {row.under && row.under !== rows[i - 1]?.under && <p className="asp-drop-head">{row.under}</p>}
                  <button
                    type="button"
                    className="asp-fr"
                    role="checkbox"
                    aria-checked={row.on}
                    disabled={!row.leads}
                    onClick={() => toggle(open, row.id)}
                  >
                    <span aria-hidden="true" className="asp-fr-box">{row.on ? "✓" : ""}</span>
                    {row.name}
                  </button>
                </div>
              ))}
              {rows.length === 0 && <p className="asp-drop-none">Nothing with this name.</p>}
            </div>
            <div className="asp-drop-foot">
              <button type="button" className="asp-drop-clear" onClick={() => setDraft((now) => ({ ...now, [open]: [] }))}>Clear</button>
              <button type="button" className="asp-drop-show" onClick={close}>
                {sameChoice(draft, choice) ? "Close" : "Show passages"}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
