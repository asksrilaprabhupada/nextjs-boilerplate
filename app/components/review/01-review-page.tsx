/**
 * 01-review-page.tsx — The owner's private page: visits, questions, exact answers
 *
 * Behind a password that is checked on our own server. Two views, the overview
 * and the list of questions, and each question opens with the exact answer. What
 * is shown stands in the address (?view=, ?days=, ?only=, ?find=, ?id=), so the
 * phone's Back button works. What is kept, and why: /privacy, server/visits.
 */
"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import SiteHeader from "../cinematic/11-site-header";
import Numbers from "./03-numbers";
import QuestionList from "./04-question-list";
import OneQuestionView from "./05-one-question";
import { useReview } from "@/app/hooks/05-use-review";
import {
  askReview, downloadQuestions, ONLY, PERIODS, ReviewError, TROUBLE_WORDS,
  type Only, type Overview, type Period, type QuestionList as Questions, type QuestionRow, type ReviewTrouble,
} from "@/app/lib/43-review";

/** Remembered on this device: count the owner's own visits or not. */
const WITHOUT_ME = "asp-review-without-me";
const listeners = new Set<() => void>();
const readWithoutMe = (): boolean => {
  try { return localStorage.getItem(WITHOUT_ME) === "1"; } catch { return false; }
};
const watchWithoutMe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const setWithoutMe = (on: boolean) => {
  try { localStorage.setItem(WITHOUT_ME, on ? "1" : "0"); } catch { /* it holds for no longer than this page, then */ }
  for (const listener of [...listeners]) listener();
};

function SignIn({ onIn }: { onIn: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<ReviewTrouble | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password.trim()) return;
    setBusy(true);
    setTrouble(null);
    try {
      await askReview("sign-in", { password });
      onIn();
    } catch (error) {
      setTrouble(error instanceof ReviewError ? error.trouble : "unknown");
      setBusy(false);
    }
  };
  return (
    <form className="rv-signin" onSubmit={submit}>
      <h1>Visits and answers</h1>
      <p className="rv-note">This page is private. Please enter your password.</p>
      <label htmlFor="rv-password">Password</label>
      {/* Four plain words and a number: easier to type when they can be seen. */}
      <input id="rv-password" type="text" name="password" autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        value={password} onChange={(event) => setPassword(event.target.value)} />
      <button type="submit" className="asp-btn-primary" disabled={busy}>{busy ? "One moment…" : "Open"}</button>
      <p role="alert" className="rv-wrong">{trouble && TROUBLE_WORDS[trouble]}</p>
    </form>
  );
}

const days = (value: string | null): Period => {
  const found = PERIODS.find((p) => String(p.days ?? "all") === value);
  return found ? found.days : 30;
};

export default function ReviewPage() {
  const params = useSearchParams();
  const period = days(params.get("days"));
  const only: Only = ONLY.find((o) => o.only === params.get("only"))?.only ?? null;
  const find = params.get("find") ?? "";
  const id = params.get("id");
  const listing = params.get("view") === "questions" || id !== null;

  const withoutMe = useSyncExternalStore(watchWithoutMe, readWithoutMe, () => false);
  const [signedOut, setSignedOut] = useState(false);
  const [trouble, setTrouble] = useState<ReviewTrouble | null>(null);
  const [version, setVersion] = useState(0);
  const stale = useRef(false);
  const place = useRef(0);

  const which = { days: period, mine: !withoutMe };
  const numbers = useReview<Overview>("overview", listing || signedOut ? null : { ...which, version });
  const listQuestion = { ...which, only, find, version };
  const list = useReview<Questions>("questions", listing && !signedOut ? listQuestion : null);

  // "Show older questions" adds pages to the first one; another choice begins anew.
  const listKey = JSON.stringify(listQuestion);
  const [older, setOlder] = useState<{ key: string; rows: QuestionRow[]; more: boolean } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const added = older?.key === listKey ? older : null;
  const rows = [...(list.data?.rows ?? []), ...(added?.rows ?? [])];

  const onTrouble = useCallback((what: ReviewTrouble) => {
    if (what === "signed_out") setSignedOut(true);
    else setTrouble(what);
  }, []);
  const asked = listing ? list : numbers;
  const [reported, setReported] = useState<ReviewTrouble | null>(null);
  if (asked.trouble !== reported) {
    setReported(asked.trouble);
    if (asked.trouble === "signed_out") setSignedOut(true);
    else setTrouble(asked.trouble);
  }

  const go = (change: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(change)) {
      if (value === null || value === "") next.delete(name);
      else next.set(name, value);
    }
    const address = next.size ? `/review?${next}` : "/review";
    // Next.js follows these two, so useSearchParams knows the new address.
    if (replace) window.history.replaceState(null, "", address);
    else window.history.pushState(null, "", address);
  };
  const open = (next: string) => {
    if (id === null) place.current = window.scrollY;
    go({ view: "questions", id: next });
  };

  // A question opens at its top; the list stands again where it was left.
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    window.scrollTo({ top: id === null ? place.current : 0, behavior: "instant" });
    if (id === null && stale.current) {
      stale.current = false;
      setVersion((n) => n + 1);
    }
  }, [id]);

  const showOlder = async () => {
    const last = rows[rows.length - 1];
    setLoadingOlder(true);
    try {
      const next = await askReview<Questions>("questions", { ...listQuestion, before: { at: last.at, id: last.id } });
      setOlder({ key: listKey, rows: [...(added?.rows ?? []), ...next.rows], more: next.more });
    } catch (error) {
      onTrouble(error instanceof ReviewError ? error.trouble : "unknown");
    }
    setLoadingOlder(false);
  };

  const download = async () => {
    try {
      const file = URL.createObjectURL(await downloadQuestions(which));
      const link = document.createElement("a");
      link.href = file;
      link.download = `questions-and-answers-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(file), 60_000);
    } catch (error) {
      onTrouble(error instanceof ReviewError ? error.trouble : "unknown");
    }
  };

  const signOut = async () => {
    await askReview("sign-out").catch(() => undefined);
    setSignedOut(true);
  };

  if (signedOut) {
    return (
      <div className="asp-page rv-page">
        <SiteHeader />
        <main className="rv-body">
          <SignIn onIn={() => { setSignedOut(false); setTrouble(null); setVersion((n) => n + 1); }} />
        </main>
      </div>
    );
  }

  const position = rows.findIndex((row) => row.id === id);
  const next = position >= 0 ? rows[position + 1] : undefined;

  return (
    <div className="asp-page rv-page">
      <SiteHeader right={<button type="button" className="asp-ghost-pill" onClick={signOut}>Sign out</button>} />
      {trouble && (
        <p className="rv-trouble" role="alert">
          {TROUBLE_WORDS[trouble]} <button type="button" onClick={() => { setTrouble(null); setVersion((n) => n + 1); }}>Try again</button>
        </p>
      )}

      {id !== null && (
        <OneQuestionView
          key={id}
          id={id}
          onBack={() => go({ id: null })}
          onOpen={open}
          onKept={() => { stale.current = true; }}
          onNext={next ? () => open(next.id) : null}
          onTrouble={onTrouble}
        />
      )}

      <main className="rv-body" hidden={id !== null}>
        <h1>Visits and answers</h1>
        <div className="rv-tabs" role="group" aria-label="View">
          <button type="button" aria-pressed={!listing} onClick={() => go({ view: null, only: null, find: null })}>Overview</button>
          <button type="button" aria-pressed={listing} onClick={() => go({ view: "questions" })}>Questions</button>
        </div>
        <div className="rv-choose">
          <div className="rv-chips" role="group" aria-label="Time">
            {PERIODS.map((p) => (
              <button key={p.name} type="button" aria-pressed={p.days === period} onClick={() => go({ days: String(p.days ?? "all") }, true)}>{p.name}</button>
            ))}
          </div>
          <label className="rv-switch">
            <input type="checkbox" checked={withoutMe} onChange={(event) => setWithoutMe(event.target.checked)} />
            Leave out my own visits
          </label>
        </div>

        {listing ? (
          <QuestionList
            key={find}
            rows={rows}
            more={added ? added.more : list.data?.more ?? false}
            loading={list.loading || loadingOlder}
            find={find}
            only={only}
            onFind={(words) => go({ find: words })}
            onOnly={(choice) => go({ only: choice })}
            onMore={showOlder}
            onOpen={open}
            onDownload={download}
          />
        ) : numbers.data ? (
          <div aria-busy={numbers.loading}>
            <Numbers overview={numbers.data} days={period} onQuestion={open} onList={(choice) => go({ view: "questions", only: choice })} />
          </div>
        ) : (
          <p className="rv-empty" role="status">{numbers.loading ? "Counting…" : ""}</p>
        )}
      </main>
    </div>
  );
}
