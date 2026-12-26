/**
 * 11-question-list.tsx — A message with several questions: the list, and the one that is open
 *
 * The owner, 26 December 2026: no long page with every answer below the other, but
 * a short list. A press on a question shows its answer, a second press closes it and
 * the list is there again. Every question is answered already, so nothing is
 * searched while somebody walks through them.
 *
 * The words are the visitor's own, cut out of their message (search-v2/split.ts).
 * Used by Śrīla Prabhupāda's answer and by the ācāryas' page. The look is in
 * app/advanced.css, section 6.
 */
"use client";

import Link from "next/link";
import { OPEN_QUESTION_ID, questionLineId } from "@/app/hooks/06-use-open-question";
import { askQuestion, partParams, read } from "@/app/lib/38-answer-store";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import type { AnsweredQuestion, SeveralAnswers } from "@/app/lib/types/01-search";

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];
const inWords = (n: number): string => NUMBERS[n] ?? String(n);

function Arrow({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const FORWARD = "M9 6l6 6-6 6";
const BACK = "M15 6l-6 6 6 6";

function found(count: number | null): string {
  if (count === null) return "The search failed. Press to try again.";
  if (count === 0) return "No passages found";
  return `${count} ${count === 1 ? "passage" : "passages"}`;
}

export function QuestionList<T extends object>({ answers, params, count, onOpen, oneHref }: {
  answers: SeveralAnswers<T>;
  /** What the whole message is known under in the answer store. */
  params: string;
  /** How many passages the page of this answer shows. */
  count: (answer: T) => number;
  onOpen: (part: number) => void;
  /** The same message, answered as one question. */
  oneHref: string;
}) {
  const { several, later } = answers;
  /** Of a question whose search failed, the answer may have come since. */
  const answerOf = ({ question, answer }: AnsweredQuestion<T>): T | null =>
    answer ?? (read(partParams(params, question))?.answer as T | null | undefined) ?? null;
  return (
    <section className="asp-qs" aria-labelledby="asp-qs-h">
      <h2 id="asp-qs-h">
        Your message holds {inWords(several.length + later.length)} questions.{" "}
        <span>Press one to read its answer.</span>
      </h2>
      <ol>
        {several.map((asked, i) => {
          const answer = answerOf(asked);
          return (
            <li key={asked.requestId}>
              <button id={questionLineId(i + 1)} type="button" aria-expanded={false} onClick={() => onOpen(i + 1)}>
                <span aria-hidden="true" className="asp-qs-n">{i + 1}</span>
                <span className="asp-qs-words">
                  {asked.words}
                  <small>{found(answer && count(answer))}</small>
                </span>
                <Arrow d={FORWARD} />
              </button>
            </li>
          );
        })}
      </ol>
      {later.length > 0 && (
        <>
          <p className="asp-qs-later">Four are answered at once. Ask {later.length === 1 ? "this one" : "these"} next:</p>
          <ul>
            {later.map((words) => (
              <li key={words}>
                <Link href={buildSearchHref(words)} prefetch={false} onClick={() => askQuestion(words)}>
                  <span className="asp-qs-words">{words}</span>
                  <Arrow d={FORWARD} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="asp-qs-one"><Link href={oneHref} prefetch={false}>Answer it as one question instead</Link></p>
    </section>
  );
}

/** What stands in the place of "You asked" and the question while one of several is open. */
export function OpenQuestionHead({ question, part, total, onClose }: {
  question: AnsweredQuestion<unknown>;
  part: number;
  total: number;
  onClose: () => void;
}) {
  return (
    <>
      <p className="asp-eyebrow asp-rise">Question {part} of {total}</p>
      <h1 className="asp-answer-q asp-rise" style={{ animationDelay: "100ms" }}>
        <button id={OPEN_QUESTION_ID} type="button" className="asp-qs-open" aria-expanded onClick={onClose}>{question.words}</button>
      </h1>
      <BackToQuestions total={total} onClose={onClose} className="asp-rise" />
    </>
  );
}

export function BackToQuestions({ total, onClose, className = "" }: { total: number; onClose: () => void; className?: string }) {
  return (
    <button type="button" className={`asp-qs-back ${className}`.trim()} onClick={onClose}>
      <Arrow d={BACK} />
      Back to your {inWords(total)} questions
    </button>
  );
}
