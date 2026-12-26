/**
 * 19-ask-home.tsx — The home page: the doorway, then Ask (cinematic redesign)
 *
 * Designs: docs/redesign/designs/Ask.dc.html (desktop and iPad) and
 * PhoneAsk.dc.html (phone). A light morning scene: his photograph in a temple
 * arch, "Ask / Śrīla Prabhupāda / Nothing added. Nothing invented.", the search
 * box with its travelling gold-and-violet rim and breathing halo, the
 * self-typing questions, a large Ask button, and one button for ten example
 * questions. Warm Evening shows the same page in the dark.
 *
 * Below it: the library with two devotees and its true numbers
 * (24-library-part.tsx), the previous ācāryas by the river
 * (25-acharya-scene.tsx), the three trust cards, and the footer.
 *
 * Enter or the Ask button goes to /search?q=…. An example question and a spoken
 * question (23-voice-window.tsx) are only written into the box: the visitor
 * still presses Enter. Everything behind the doorway waits, paused, until the
 * doorway opens.
 *
 * The Moments filmstrip, manifesto, 1965 teaser, sample voices and closing door
 * of the previous home (01-cinematic-home.tsx) are kept in that file, unmounted.
 */
"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildSearchHref } from "@/app/lib/22-search-navigation";
import { VOICE_MESSAGES } from "@/app/lib/32-voice-question";
import { askQuestion, warmUp } from "@/app/lib/38-answer-store";
import { useVoiceQuestion } from "@/app/hooks/01-use-voice-question";
import SiteHeader from "./11-site-header";
import SiteFooter from "./12-site-footer";
import Doorway from "./16-doorway";
import SelfTyping from "./17-self-typing";
import ExampleQuestions from "./22-pop-up";
import VoiceWindow from "./23-voice-window";
import LibraryPart from "./24-library-part";
import AcharyaScene from "./25-acharya-scene";

const TRUST = [
  { num: "I", title: "His words, not AI's", body: "You read his own sentences, exactly as printed or recorded. No AI writes, shortens or changes a word." },
  { num: "II", title: "Exact citations, always", body: "Every passage says where it comes from and links to the exact page, so you can read it in full." },
  { num: "III", title: "Never mixed up", body: "The previous ācāryas' books open only in their own tab. In conversations you always see who is speaking." },
];

/** The spoken words stay in the window this long before they go into the box. */
const WORDS_STAND_MS = 900;

type Bubble = [left: number, bottom: number, size: number, path: string, dur: number, delay: number, opacity: number, kind: "g" | "l" | "G" | "L"];

/* Copied from the design's .asp-bubs blocks: 16 dots + 5 discs on desktop,
   9 + 3 on phone; every third dot gold, the rest lavender. */
const BUBBLES_DESKTOP: readonly Bubble[] = [
  [33.8, -2.5, 9, "dA", 16.9, -6.2, 0.48, "g"], [9.3, 15.4, 5, "dB", 11.8, -1.1, 0.62, "l"],
  [43.1, 31.3, 6, "dC", 17.9, -17.0, 0.54, "l"], [57.1, 9.8, 11, "dD", 20.4, -5.9, 0.47, "g"],
  [17.3, -4.1, 7, "dA", 13.0, -7.6, 0.78, "l"], [62.8, 8.6, 8, "dB", 11.7, -2.4, 0.48, "l"],
  [66.6, 11.4, 7, "dC", 16.0, -4.8, 0.68, "g"], [77.1, 24.9, 6, "dD", 16.8, -14.7, 0.68, "l"],
  [71.1, 4.4, 11, "dA", 15.6, -11.8, 0.5, "l"], [18.0, 14.4, 5, "dB", 19.4, -11.1, 0.72, "g"],
  [84.5, 5.7, 9, "dC", 17.4, -7.9, 0.69, "l"], [81.3, 37.2, 8, "dD", 11.7, -8.2, 0.72, "l"],
  [63.5, 39.7, 10, "dA", 15.2, -10.2, 0.56, "g"], [6.1, 13.1, 6, "dB", 11.6, -8.9, 0.5, "l"],
  [15.9, 2.4, 7, "dC", 11.9, -5.3, 0.8, "l"], [54.5, 34.2, 10, "dD", 14.1, -5.8, 0.8, "g"],
  [37.6, 15.9, 35, "dD", 25.8, -6.0, 0.39, "G"], [26.5, 2.0, 29, "dC", 24.0, -10.1, 0.42, "L"],
  [38.5, 4.8, 35, "dB", 29.2, -18.0, 0.52, "G"], [65.5, -13.1, 34, "dA", 32.7, -26.1, 0.54, "L"],
  [40.5, -1.0, 20, "dD", 24.6, -1.7, 0.51, "G"],
];
const BUBBLES_PHONE: readonly Bubble[] = [
  [45.6, 18.0, 11, "pA", 16.6, -9.7, 0.64, "g"], [21.0, 15.6, 9, "pB", 12.0, -3.7, 0.77, "l"],
  [12.3, 30.5, 9, "pC", 21.8, -21.0, 0.47, "l"], [64.2, 20.8, 6, "pD", 16.8, -1.0, 0.46, "g"],
  [21.5, 2.1, 5, "pA", 15.8, -13.3, 0.64, "l"], [51.8, 22.0, 8, "pB", 16.0, -4.5, 0.71, "l"],
  [95.8, 39.8, 10, "pC", 14.5, -3.3, 0.73, "g"], [30.6, -6.5, 10, "pD", 20.3, -7.9, 0.61, "l"],
  [92.1, 32.4, 5, "pA", 21.0, -9.9, 0.53, "l"],
  [92.3, -1.1, 19, "pD", 31.8, -8.6, 0.51, "G"], [13.7, -3.4, 35, "pC", 25.2, -6.2, 0.54, "L"],
  [14.9, -12.9, 32, "pB", 29.6, -13.2, 0.39, "G"],
];

function Bubbles({ list, className }: { list: readonly Bubble[]; className: string }) {
  return (
    <div className={`asp-bubs ${className}`} aria-hidden="true">
      {list.map(([left, bottom, size, path, dur, delay, opacity, kind], i) => (
        <span
          key={i}
          className="asp-bub"
          style={{
            left: `${left}%`,
            bottom: `${bottom}%`,
            width: size,
            height: size,
            animation: `asp-bub-${path} ${dur}s cubic-bezier(.37,0,.63,1) ${delay}s infinite`,
          }}
        >
          <span className={`asp-bub-${kind}`} style={{ opacity }} />
        </span>
      ))}
    </div>
  );
}

const ARCH = "M6 268V104C6 56 52 44 110 6c58 38 104 50 104 98v164";

/** His photograph in a temple arch; the lower edge fades into the page. */
function ArchPortrait() {
  return (
    <div className="asp-portrait asp-rise">
      <span aria-hidden="true" className="asp-portrait-glow" />
      <svg role="img" aria-label="Śrīla Prabhupāda speaking" viewBox="0 0 220 268">
        <defs>
          <clipPath id="asp-portrait-shape"><path d={`${ARCH}z`} /></clipPath>
          <linearGradient id="asp-portrait-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.7" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="asp-portrait-mask"><rect width="220" height="268" fill="url(#asp-portrait-fade)" /></mask>
          <linearGradient id="asp-portrait-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b0883a" />
            <stop offset="0.6" stopColor="#d9b76a" />
            <stop offset="1" stopColor="#d9b76a" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g mask="url(#asp-portrait-mask)">
          <image href="/images/redesign/photos/lecturing.webp" x="-14" y="-4" width="240" height="312" preserveAspectRatio="xMidYMin slice" clipPath="url(#asp-portrait-shape)" />
        </g>
        <path d={ARCH} fill="none" stroke="url(#asp-portrait-gold)" strokeWidth="2.4" />
        <path d="M13 268V106C13 62 56 50 110 15c54 35 97 47 97 91v162" fill="none" stroke="url(#asp-portrait-gold)" strokeOpacity="0.55" />
      </svg>
    </div>
  );
}

export default function AskHome() {
  const router = useRouter();
  const [doorOpen, setDoorOpen] = useState(false);
  const [doorShowing, setDoorShowing] = useState(false);
  const [query, setQuery] = useState("");
  const [examples, setExamples] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const before = useRef("");
  const box = useRef<HTMLInputElement>(null);

  const onHeard = useCallback((text: string) => {
    setQuery(text);
    setHeard(text);
  }, []);
  const voice = useVoiceQuestion(onHeard);

  const onDoorOpen = useCallback(() => setDoorOpen(true), []);
  const onDoorShow = useCallback(() => setDoorShowing(true), []);

  // The search wakes up while the visitor is still thinking.
  useEffect(warmUp, []);

  /** Back to the question box, with the cursor behind the last word. */
  const toTheBox = useCallback(() => {
    requestAnimationFrame(() => {
      const input = box.current;
      if (!input) return;
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    askQuestion(query); // At once: the search does not wait for the next page.
    router.push(buildSearchHref(query));
  };

  const pickExample = (question: string) => {
    voice.settle();
    setQuery(question);
    setExamples(false);
    toTheBox();
  };

  const speak = () => {
    if (!speaking) before.current = query;
    setHeard("");
    setSpeaking(true);
    voice.press();
  };

  const closeVoice = () => {
    if (voice.state !== "check") {
      voice.cancel();
      setQuery(before.current);
    }
    setSpeaking(false);
  };

  // The words are there: let them stand for a moment, then hand them over.
  useEffect(() => {
    if (!speaking || voice.state !== "check") return;
    const timer = window.setTimeout(() => {
      setSpeaking(false);
      toTheBox();
    }, WORDS_STAND_MS);
    return () => window.clearTimeout(timer);
  }, [speaking, voice.state, toTheBox]);

  const check = !speaking && voice.state === "check";
  const filled = query.trim().length > 0;

  return (
    <div className="asp-page asp-home">
      <Doorway onShow={onDoorShow} onOpen={onDoorOpen} />

      <div className="asp-door-behind" inert={doorShowing && !doorOpen ? true : undefined}>
        <section className="asp-dark asp-ask-hero" aria-label="Ask Śrīla Prabhupāda">
          <div aria-hidden="true" className="asp-layer asp-ask-base" />
          <div aria-hidden="true" className="asp-ask-glow-violet asp-drift" />
          <div aria-hidden="true" className="asp-ask-glow-gold asp-drift" />
          <div aria-hidden="true" className="asp-ask-foot" />
          <div aria-hidden="true" className="asp-grain" />
          <Bubbles list={BUBBLES_DESKTOP} className="asp-bubs-desk" />
          <Bubbles list={BUBBLES_PHONE} className="asp-bubs-phone" />

          <SiteHeader />

          <div className="asp-hero">
            <ArchPortrait />
            <p className="asp-ask-line asp-rise">Ask</p>
            <h1 className="asp-word asp-rise" style={{ animationDelay: "100ms" }}>
              Śrīla <br className="asp-word-br" />Prabhupāda
            </h1>
            <p className="asp-tagline asp-rise" style={{ animationDelay: "200ms" }}>Nothing added. Nothing invented.</p>

            <form role="search" aria-label="Ask a question" className="asp-ask-form asp-rise" style={{ animationDelay: "320ms" }} onSubmit={submit}>
              <div className="asp-box">
                <span aria-hidden="true" className="asp-halo" />
                <div className="asp-frame">
                  <span aria-hidden="true" className="asp-rim" />
                  <div className="asp-box-inner">
                    <svg aria-hidden="true" className="asp-box-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6e6353" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <label htmlFor="asp-q-ask" className="asp-sr">Your question</label>
                    <span className="asp-qwrap">
                      <input
                        ref={box}
                        id="asp-q-ask"
                        type="search"
                        name="q"
                        value={query}
                        onChange={(event) => {
                          setQuery(event.target.value);
                          voice.settle();
                        }}
                        onFocus={warmUp}
                        autoComplete="off"
                        enterKeyHint="search"
                        maxLength={500}
                      />
                      <SelfTyping active={doorOpen} hidden={query.length > 0 || speaking} />
                    </span>
                    {voice.available && (
                      <button className="asp-mic" type="button" aria-label="Ask by voice" aria-haspopup="dialog" onClick={speak}>
                        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="3" width="6" height="11" rx="3" />
                          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                        </svg>
                      </button>
                    )}
                    <button className="asp-cta" type="submit" aria-label="Ask">
                      <span className="asp-cta-label" aria-hidden="true">Ask</span>
                      <svg aria-hidden="true" className="asp-cta-arrow-desk" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                      <svg aria-hidden="true" className="asp-cta-arrow-phone" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                      <span aria-hidden="true" className="asp-cta-glint asp-glint" />
                    </button>
                  </div>
                </div>
              </div>
            </form>

            <div className="asp-under asp-rise" style={{ animationDelay: "420ms" }}>
              <p className="asp-hint" role="status">
                {/* A phone's box shows only the first words, so the whole spoken question stands here. */}
                {check && <span className="asp-voice-heard">{query}</span>}
                {check ? <span>{VOICE_MESSAGES.check}</span> : filled && !speaking ? <span>Now press Enter, or the Ask button.</span> : null}
              </p>
              <button type="button" className="asp-ex" aria-haspopup="dialog" onClick={() => setExamples(true)}>
                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 6h16M4 12h16M4 18h9" />
                </svg>
                Example questions
              </button>
              <p className="asp-keeps">We save questions and answers, never who asked, to develop this website further. <Link href="/privacy" prefetch={false}>Read more</Link></p>
            </div>
          </div>

          <div aria-hidden="true" className="asp-scrollcue">
            <span className="asp-scrollcue-label">Scroll</span>
            <span className="asp-scrollcue-track">
              <span className="asp-scrollcue-line" />
            </span>
          </div>
        </section>

        <LibraryPart />
        <AcharyaScene question={query} />

        <section aria-labelledby="asp-trust-h" className="asp-trust asp-sec">
          <div className="asp-wrap">
            <h2 id="asp-trust-h" className="asp-h2">
              He wrote every word. <em>We only help you find them.</em>
            </h2>
            <div className="asp-g3 asp-cards">
              {TRUST.map((card) => (
                <article key={card.title} className="asp-card">
                  <p aria-hidden="true" className="asp-card-num">{card.num}</p>
                  <h3>{card.title}</h3>
                  <p className="asp-card-body">{card.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <SiteFooter showName />
      </div>

      {examples && <ExampleQuestions onPick={pickExample} onClose={() => setExamples(false)} />}
      {speaking && (
        <VoiceWindow
          state={voice.state}
          words={heard}
          recorded={voice.recorded}
          onFinish={voice.press}
          onAgain={speak}
          onClose={closeVoice}
        />
      )}
    </div>
  );
}
