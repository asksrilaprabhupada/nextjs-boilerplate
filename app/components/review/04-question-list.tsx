/**
 * 04-question-list.tsx — Every question, the newest first
 *
 * Search in the questions, choose which ones to see, open one, or take the whole
 * list as an Excel file. Each line says whether the answer was seen, how far down
 * it was read, and what the owner thought of it.
 */
"use client";

import { useState, type FormEvent } from "react";
import {
  countryName, MARKS, ONLY, seconds, when,
  type Only, type QuestionRow, type ReviewShelf,
} from "@/app/lib/43-review";

const SHELF_SHORT: Record<ReviewShelf, string> = { prabhupada: "", acharyas: "ācāryas: " };

export function MarkBadges({ row }: { row: QuestionRow }) {
  return (
    <>
      {(["prabhupada", "acharyas"] as const).map((shelf) => {
        const mark = MARKS.find((m) => m.mark === row.answers[shelf]?.mark);
        return mark && <span key={shelf} className="rv-badge" data-mark={mark.mark}><i aria-hidden="true">{mark.sign}</i> {SHELF_SHORT[shelf]}{mark.name}</span>;
      })}
    </>
  );
}

/** "20 passages, read down to 9" */
function answerWords(row: QuestionRow): string {
  const his = row.answers.prabhupada;
  const one = his ?? row.answers.acharyas;
  if (!one) return "No answer was kept";
  if (one.state === "failed") return "The search failed";
  const count = `${one.passages} ${one.passages === 1 ? "passage" : "passages"}`;
  const looked = one.seen ? (one.reach ? `read down to ${one.reach}` : "seen") : "left before the answer came";
  return [`${count}, ${looked}`, one.state === "missing" ? "a step was missing" : "", seconds(one.ms)].filter(Boolean).join(" · ");
}

export default function QuestionList({ rows, more, loading, find, only, onFind, onOnly, onMore, onOpen, onDownload }: {
  rows: QuestionRow[];
  more: boolean;
  loading: boolean;
  find: string;
  only: Only;
  onFind: (words: string) => void;
  onOnly: (only: Only) => void;
  onMore: () => void;
  onOpen: (id: string) => void;
  onDownload: () => Promise<void>;
}) {
  const [words, setWords] = useState(find);
  const [saving, setSaving] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onFind(words.trim());
  };
  const download = async () => {
    setSaving(true);
    await onDownload();
    setSaving(false);
  };

  return (
    <div className="rv-list" aria-busy={loading}>
      <form className="rv-find" role="search" onSubmit={submit}>
        <label htmlFor="rv-find" className="asp-sr">Find a question</label>
        <input id="rv-find" type="search" value={words} placeholder="Find a question" enterKeyHint="search" maxLength={200}
          onChange={(event) => {
            setWords(event.target.value);
            if (event.target.value === "" && find) onFind("");
          }} />
        <button type="submit" className="asp-btn-ghost">Find</button>
      </form>
      <div className="rv-chips" role="group" aria-label="Show">
        {ONLY.map((choice) => (
          <button key={choice.name} type="button" aria-pressed={only === choice.only} onClick={() => onOnly(choice.only)}>{choice.name}</button>
        ))}
      </div>

      {rows.length === 0 && !loading && (
        <p className="rv-empty">{find || only ? "No question fits this choice." : "No questions in this time yet."}</p>
      )}
      <ol className="rv-rows">
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" onClick={() => onOpen(row.id)}>
              <span className="rv-words">{row.words}</span>
              <span className="rv-badges">
                <MarkBadges row={row} />
                {row.filters && <span className="rv-badge">Only the ācāryas</span>}
                {row.own && <span className="rv-badge">You</span>}
              </span>
              <span className="rv-meta">
                {[when(row.at), row.country && countryName(row.country), row.device].filter(Boolean).join(" · ")}
              </span>
              <span className="rv-meta">{answerWords(row)}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="rv-after">
        {more && <button type="button" className="asp-btn-ghost" disabled={loading} onClick={onMore}>{loading ? "Loading…" : "Show older questions"}</button>}
        {rows.length > 0 && <button type="button" className="asp-btn-ghost" disabled={saving} onClick={download}>{saving ? "Making the file…" : "Download as Excel"}</button>}
      </div>
    </div>
  );
}
