/**
 * 24-library-part.tsx — "Everything he wrote and spoke, searched together."
 *
 * Design: docs/redesign/designs/Ask.dc.html. Two devotees sit together: one asks
 * a real question, the other answers "Search it in Ask Śrīla Prabhupāda", which
 * is a link that searches exactly that question. After a few seconds the next
 * question comes; it waits while the pointer or the keyboard is on it. Below
 * them the true numbers of the library, which count up when first seen.
 *
 * With reduced motion the first question and its answer stand still.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DEVOTEE_QUESTIONS, LIBRARY_NUMBERS } from "@/app/lib/35-ask-page";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { useSeen, wantsLessMotion } from "@/app/hooks/03-use-seen";
import CountUp from "./28-count-up";
import DevoteesDrawing from "./27-devotees-drawing";

/** The conversation, step by step: quiet, the question, the answer, quiet again. */
const STEP_MS = [200, 1_900, 5_200, 800] as const;

function Talk() {
  const { ref, inView } = useSeen<HTMLDivElement>(0.3);
  const [step, setStep] = useState(2);
  const [question, setQuestion] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!inView || held || wantsLessMotion()) return;
    const timer = window.setTimeout(() => {
      if (step === 3) setQuestion((q) => (q + 1) % DEVOTEE_QUESTIONS.length);
      setStep((s) => (s + 1) % STEP_MS.length);
    }, STEP_MS[step]);
    return () => window.clearTimeout(timer);
  }, [inView, held, step]);

  const asked = DEVOTEE_QUESTIONS[question];
  const asks = step === 1 || step === 2;
  const answers = step === 2;

  return (
    <div
      ref={ref}
      className="asp-talk"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="asp-say-row">
        <div className="asp-say" data-on={asks ? "true" : "false"} aria-hidden={asks ? undefined : true}>
          <p className="asp-say-q">
            {asked}
            <svg aria-hidden="true" className="asp-say-tail" width="22" height="14" viewBox="0 0 22 14">
              <path d="M1 0c4 6 10 11 18 13-4-4-5-8-5-13z" />
              <path d="M0 0h16" strokeWidth="2.4" />
            </svg>
          </p>
        </div>
        <div className="asp-say" data-on={answers ? "true" : "false"} inert={answers ? undefined : true}>
          <Link className="asp-say-a" href={buildSearchHref(asked)} prefetch={false} aria-label={`Search “${asked}” in Ask Śrīla Prabhupāda`}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#e8cf8f" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M16.5 16.5L21 21" />
            </svg>
            <span>Search it in Ask Śrīla Prabhupāda</span>
            <svg aria-hidden="true" className="asp-say-tail" width="22" height="14" viewBox="0 0 22 14">
              <path d="M4 0c0 5-1 9-4 13 8-2 13-7 17-13z" fill="#5a48a6" />
            </svg>
          </Link>
        </div>
      </div>
      <div className="asp-devotees">
        <DevoteesDrawing />
      </div>
    </div>
  );
}

export default function LibraryPart() {
  const { ref, waiting } = useSeen<HTMLDivElement>();
  return (
    <section aria-labelledby="asp-lib-h" className="asp-lib asp-sec">
      <div className="asp-wrap">
        <div className="asp-lib-top">
          <div>
            <p className="asp-kicker">The library</p>
            <h2 id="asp-lib-h" className="asp-h2">
              Everything he wrote and spoke, <em>searched together.</em>
            </h2>
          </div>
          <Talk />
        </div>
        <div ref={ref} className="asp-g3 asp-stats">
          {LIBRARY_NUMBERS.map((item, i) => (
            <div key={item.label} className="asp-stat">
              <p className="asp-stat-n">
                <CountUp value={item.n} waiting={waiting} delay={i * 70} />
                {item.plus ? "+" : ""}
              </p>
              <p className="asp-stat-label">{item.label}</p>
              <p className="asp-stat-desc">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
