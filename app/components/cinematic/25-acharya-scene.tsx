/**
 * 25-acharya-scene.tsx — "Are you curious what the previous ācāryas said?"
 *
 * Design: docs/redesign/designs/Ask.dc.html and PhoneAsk.dc.html. A river at
 * sunrise (at night in Warm Evening) with floating lamps; one button, "Go and
 * find out", opens a small window that takes a question to the ācāryas' books
 * (/advanced). Below it one sentence of a previous ācārya, whose name comes when
 * asked for, and a wall of twelve lamps: each ācārya with the number of their
 * books in the library, and the books themselves when a name is chosen.
 *
 * Every number and book comes from app/lib/35-ask-page.ts.
 */
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ACHARYA_BOOKS, ACHARYA_WORDS } from "@/app/lib/35-ask-page";
import { buildAdvancedHref } from "@/app/lib/33-advanced-address";
import { useSeen } from "@/app/hooks/03-use-seen";
import { CloseButton, PopUp, QuestionList } from "./22-pop-up";
import CountUp from "./28-count-up";
import RiverDrawing from "./26-river-drawing";

const JIVA = 3;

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

function WallOfLamps() {
  const [chosen, setChosen] = useState(JIVA);
  const { ref, waiting } = useSeen<HTMLDivElement>();
  const acharya = ACHARYA_BOOKS[chosen];
  return (
    <>
      <h3>Whose books are here</h3>
      <p className="asp-wall-sub">Choose a name to see the books.</p>
      <div ref={ref} className="asp-wall" data-wait={waiting ? "true" : undefined}>
        {ACHARYA_BOOKS.map((a, i) => (
          <button key={a.name} type="button" className="asp-ac" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
            <svg aria-hidden="true" viewBox="-16 -34 32 50" style={{ transitionDelay: `${i * 70}ms` }}>
              <g className="dv-fl" style={{ transformOrigin: "0px 0px", animationDelay: `-${(i * 0.7) % 3.8}s` }}>
                <circle cx="0" cy="-10" r="16" fill="#ffdf94" fillOpacity="0.14" />
                <path d="M0-28c7 10 9 16 6 23-2 6-10 6-12 0-3-7-1-13 6-23z" fill="#f0b148" />
                <path d="M0-16c4 5 4 8 3 12-1 3-5 3-6 0-1-4-1-7 3-12z" fill="#fff3cf" />
              </g>
              <path d="M-14 1h28c-1 8-7 12-14 12S-13 9-14 1z" fill="#8f6a2c" />
              <path d="M-14 1h28" stroke="#e8cf8f" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span>
              <span className="asp-ac-n"><CountUp value={a.volumes} waiting={waiting} delay={i * 70} /></span>
              <span className="asp-ac-name">{a.name}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="asp-ac-books" role="status">
        <h4>{acharya.name}</h4>
        {acharya.parts.map((part) => (
          <p key={part.kind}><b>{part.kind}: </b>{part.books}</p>
        ))}
      </div>
      <p className="asp-ac-rest">
        <b>One book each: </b>Bilvamaṅgala Ṭhākura, Dhyānacandra Gosvāmī, Govinda dāsa, Govindadeva Kavi, Jagadānanda
        Paṇḍita, Jayadeva Gosvāmī, Murāri Gupta, Narahari Sarakāra, Nayanānanda dāsa, Pujārī Gosvāmī, Rāghava Gosvāmī,
        Rāmānanda Rāya, Vopadeva and Śrīnivāsa Ācārya.
      </p>
      <p className="asp-ac-rest">
        <b>On the Upaniṣads, from other schools: </b>Ranga Rāmānuja 10, Madhvācārya 1, Vedānta Deśika 1.{" "}
        <b>Without a named writer: </b>3.
      </p>
      <p className="asp-ac-how">Every volume counts as one book. A book with two writers stands under both names.</p>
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
