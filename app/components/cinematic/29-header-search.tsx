/**
 * 29-header-search.tsx — "Ask another question" in the header
 *
 * The small question box on the right of the header, on the answer and on a
 * verse. On narrow screens it is one round button that opens the Ask page.
 * Enter searches at once. The theme button stands beside it.
 */
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ThemeToggle from "../layout/03-theme-toggle";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { askQuestion, warmUp } from "@/app/lib/38-answer-store";

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

export default function HeaderSearch({ id }: { id: string }) {
  const router = useRouter();
  const [question, setQuestion] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    askQuestion(question); // At once: the search does not wait for the next page.
    router.push(buildSearchHref(question));
  };

  return (
    <>
      <form className="asp-hsearch" role="search" aria-label="Ask another question" onSubmit={submit}>
        <SearchIcon />
        <label htmlFor={id} className="asp-sr">Ask another question</label>
        <input
          id={id}
          type="search"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onFocus={warmUp}
          placeholder="Ask another question"
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>
      <Link className="asp-hicon" href="/?entrance=0" aria-label="Ask another question">
        <SearchIcon />
      </Link>
      <ThemeToggle variant="scene" />
    </>
  );
}
