/**
 * 25-acharya-scene.tsx — "Are you curious what the previous ācāryas said?"
 *
 * Design: docs/redesign/designs/Ask.dc.html and PhoneAsk.dc.html. A river at
 * sunrise (at night in Warm Evening) with floating lamps; one button, "Go and
 * find out", opens a small window that takes a question to the ācāryas' books
 * (/advanced). Below it one sentence of a previous ācārya, whose name comes when
 * asked for. Then a sun rises out of 167 small flames, one for every book, while
 * the total counts up inside it (30-books-sunrise.tsx). Under it the wall of twelve
 * lamps: each ācārya with the number of their books; and like the names at the
 * end of a film the 17 other writers, each beside the book itself (the owner,
 * 27 December 2026: every writer and every book, and the total at the top).
 * Every name opens the same window with the list of the books, and from there one
 * can go on to the next writer.
 *
 * Every number and book comes from app/lib/35-ask-page.ts.
 */
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ACHARYA_BOOKS,
  ACHARYA_WORDS,
  OTHER_SCHOOLS,
  OTHER_WRITERS,
  WITHOUT_A_NAME,
  type AcharyaBooks,
  type LibraryBook,
} from "@/app/lib/35-ask-page";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";
import { useSeen } from "@/app/hooks/03-use-seen";
import { CloseButton, PopUp, QuestionList } from "./22-pop-up";
import CountUp from "./28-count-up";
import RiverDrawing from "./26-river-drawing";
import BooksSunrise from "./30-books-sunrise";

const MORE_WRITERS = [...OTHER_WRITERS, ...OTHER_SCHOOLS];
/** In the order of the page; "Next" in the window goes through all of them. */
const EVERYONE: readonly AcharyaBooks[] = [...ACHARYA_BOOKS, ...MORE_WRITERS, WITHOUT_A_NAME];
const WRITERS = ACHARYA_BOOKS.length + MORE_WRITERS.length;

const ARROW = (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

function AskThem({ question, onClose }: { question: string; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(question);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) router.push(buildAdvancedHref(text));
  };
  return (
    <PopUp labelledBy="asp-goask-h" onClose={onClose}>
      <div className="asp-pop-head">
        <h2 id="asp-goask-h">Ask the previous ācāryas</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="asp-pop-sub">Write your question, or choose one.</p>
      <form role="search" aria-label="Ask the previous ācāryas" className="asp-goask" onSubmit={submit}>
        <label htmlFor="asp-q-them" className="asp-sr">Your question to the previous ācāryas</label>
        <input
          id="asp-q-them"
          type="search"
          name="q"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Your question"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={500}
          data-first=""
        />
        <button type="submit" className="asp-cta">Ask</button>
      </form>
      <QuestionList
        onPick={(picked) => {
          setText(picked);
          document.getElementById("asp-q-them")?.focus();
        }}
      />
    </PopUp>
  );
}

function OneOfThemWrote() {
  const [which, setWhich] = useState(0);
  const [named, setNamed] = useState(false);
  const words = ACHARYA_WORDS[which];
  return (
    <div className="asp-wrote">
      <p>One of them wrote</p>
      <blockquote key={which} className="asp-soft">“{words.text}”</blockquote>
      <div className="asp-wrote-who" role="status">
        {named ? (
          <>
            <p className="asp-soft">
              <b>{words.writer}</b>
              {words.place}
            </p>
            <button
              type="button"
              className="asp-line-btn"
              onClick={() => {
                setWhich((which + 1) % ACHARYA_WORDS.length);
                setNamed(false);
              }}
            >
              Another one
            </button>
          </>
        ) : (
          <button type="button" className="asp-line-btn" onClick={() => setNamed(true)}>
            Who wrote this?
          </button>
        )}
      </div>
    </div>
  );
}

function BookList({ title, books }: { title: string; books: readonly LibraryBook[] }) {
  return (
    <>
      <h3 className="asp-bk-kind">{title}</h3>
      <ul className="asp-bk-books">
        {books.map((book) => {
          const [name, volumes] = typeof book === "string" ? [book, 1] : book;
          return (
            <li key={name}>
              <span>{name}</span>
              {volumes > 1 && <span className="asp-bk-vol">{volumes} volumes</span>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The window of one writer: the name, a list that scrolls by itself, and the way to the next. */
function WriterWindow({ writer, onWriter, onClose }: { writer: AcharyaBooks; onWriter: (writer: AcharyaBooks) => void; onClose: () => void }) {
  const at = EVERYONE.indexOf(writer);
  const before = EVERYONE[(at + EVERYONE.length - 1) % EVERYONE.length];
  const after = EVERYONE[(at + 1) % EVERYONE.length];
  const school = OTHER_SCHOOLS.includes(writer) ? ", from another school" : "";
  return (
    <PopUp labelledBy="asp-bk-h" className="asp-bk" onClose={onClose}>
      <div className="asp-pop-head">
        <h2 id="asp-bk-h" aria-live="polite">{writer.name}</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="asp-pop-sub">{`${writer.volumes === 1 ? "1 book" : `${writer.volumes} books`} in the library${school}`}</p>
      {/* A new list starts at its top: the key makes it a new box. */}
      <div key={writer.name} className="asp-bk-scroll" role="group" aria-labelledby="asp-bk-h" tabIndex={0} data-first="">
        {writer.parts.map((part) => (
          <BookList key={part.kind} title={part.kind} books={part.books} />
        ))}
        <p className="asp-bk-note">Every volume counts as one book. A book with several writers stands under each name.</p>
      </div>
      <div className="asp-bk-foot">
        <button type="button" className="asp-line-btn" aria-label={`Previous: ${before.name}`} onClick={() => onWriter(before)}>
          <span aria-hidden="true">‹</span> Previous
        </button>
        <button type="button" className="asp-line-btn" aria-label={`Next: ${after.name}`} onClick={() => onWriter(after)}>
          Next <span aria-hidden="true">›</span>
        </button>
      </div>
    </PopUp>
  );
}

function Lamp({ i, stagger }: { i: number; stagger: number }) {
  return (
    <svg aria-hidden="true" viewBox="-16 -34 32 50" style={{ transitionDelay: `${i * stagger}ms` }}>
      <g className="dv-fl" style={{ transformOrigin: "0px 0px", animationDelay: `-${(i * 0.7) % 3.8}s` }}>
        <circle cx="0" cy="-10" r="16" fill="#ffdf94" fillOpacity="0.14" />
        <path d="M0-28c7 10 9 16 6 23-2 6-10 6-12 0-3-7-1-13 6-23z" fill="#f0b148" />
        <path d="M0-16c4 5 4 8 3 12-1 3-5 3-6 0-1-4-1-7 3-12z" fill="#fff3cf" />
      </g>
      <path d="M-14 1h28c-1 8-7 12-14 12S-13 9-14 1z" fill="#8f6a2c" />
      <path d="M-14 1h28" stroke="#e8cf8f" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** What stands beside a name in the credits: the book, or how many there are. */
function besideTheName({ volumes, parts: [{ kind, books }] }: AcharyaBooks): string {
  if (volumes > 1) return kind === "Commentaries" ? `On ${volumes} Upaniṣads` : `${volumes} books`;
  const book = String(books[0]);
  return kind === "Commentaries" ? `On ${book}` : book;
}

/** Name, lamp, book: like the names at the end of a film. */
function Credits({ writers, from = 0, onOpen }: { writers: readonly AcharyaBooks[]; from?: number; onOpen: (writer: AcharyaBooks) => void }) {
  return (
    <ul className="asp-roll">
      {writers.map((writer, i) => (
        <li key={writer.name}>
          <button type="button" className="asp-role" aria-haspopup="dialog" onClick={() => onOpen(writer)}>
            <span className="asp-role-name">{writer.name}</span>
            <Lamp i={from + i} stagger={55} />
            <span className="asp-role-book">{besideTheName(writer)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function WallOfLamps() {
  const [open, setOpen] = useState<AcharyaBooks | null>(null);
  const { ref: wall, waiting: wallWaits } = useSeen<HTMLDivElement>();
  const { ref: credits, waiting: creditsWait } = useSeen<HTMLDivElement>();
  return (
    <>
      <BooksSunrise />
      <p className="asp-wall-sub">From {WRITERS} writers. Choose a name to see the books.</p>
      <div ref={wall} className="asp-wall" data-wait={wallWaits ? "true" : undefined}>
        {ACHARYA_BOOKS.map((a, i) => (
          <button key={a.name} type="button" className="asp-ac" aria-haspopup="dialog" onClick={() => setOpen(a)}>
            <Lamp i={i} stagger={70} />
            <span>
              <span className="asp-ac-n"><CountUp value={a.volumes} waiting={wallWaits} delay={i * 70} /></span>
              <span className="asp-ac-name">{a.name}</span>
            </span>
          </button>
        ))}
      </div>
      <div ref={credits} className="asp-more" data-wait={creditsWait ? "true" : undefined}>
        <h3>And {MORE_WRITERS.length} more writers</h3>
        <Credits writers={OTHER_WRITERS} onOpen={setOpen} />
        <h4>On the Upaniṣads, from other schools</h4>
        <Credits writers={OTHER_SCHOOLS} from={OTHER_WRITERS.length} onOpen={setOpen} />
        <h4>{WITHOUT_A_NAME.name}</h4>
        <button type="button" className="asp-role asp-role-alone" aria-haspopup="dialog" onClick={() => setOpen(WITHOUT_A_NAME)}>
          {WITHOUT_A_NAME.parts[0].books.map((book) => <span key={String(book)} className="asp-role-book">{book}</span>)}
        </button>
      </div>
      {open && <WriterWindow writer={open} onWriter={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

export default function AcharyaScene({ question }: { question: string }) {
  const [asking, setAsking] = useState(false);
  const { ref, waiting } = useSeen<HTMLDivElement>();
  return (
    <section aria-labelledby="asp-ach-h" className="asp-river">
      <div aria-hidden="true" className="asp-river-sun asp-drift" />
      <div aria-hidden="true" className="asp-river-foot" />
      <div aria-hidden="true" className="asp-river-in" />
      <div aria-hidden="true" className="asp-river-out" />
      <RiverDrawing />
      <div className="asp-river-body">
        <div ref={ref} className="asp-curious" data-wait={waiting ? "true" : undefined}>
          <p className="asp-kicker asp-up">The previous ācāryas</p>
          <h2 id="asp-ach-h" className="asp-up">
            Are you curious what the <em>previous ācāryas</em> said?
          </h2>
          <p className="asp-curious-text asp-up">
            167 of their books are here, in English. If you are that curious, it will definitely help you.
          </p>
          <div className="asp-curious-go asp-up">
            <button type="button" className="asp-gold-btn asp-go" aria-haspopup="dialog" onClick={() => setAsking(true)}>
              Go and find out
              {ARROW}
            </button>
          </div>
        </div>
        <OneOfThemWrote />
        <WallOfLamps />
      </div>
      {asking && <AskThem question={question} onClose={() => setAsking(false)} />}
    </section>
  );
}
