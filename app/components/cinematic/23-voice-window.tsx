/**
 * 23-voice-window.tsx — The window that opens while the visitor speaks
 *
 * Design: docs/redesign/designs/Ask.dc.html. A round microphone with slow
 * rings, one line that says what is happening, the words as they are heard, and
 * "I have finished". The listening itself is app/hooks/01-use-voice-question.ts;
 * this only shows its state. Our own listener writes the words when the visitor
 * has finished; the browser's own listener shows them while they are spoken.
 *
 * Nothing is searched from here: the words land in the question box, where a
 * name heard wrongly can be put right. Closing the window drops the recording.
 */
"use client";

import type { CSSProperties } from "react";
import type { VoiceState } from "@/app/hooks/01-use-voice-question";
import { VOICE_MESSAGES } from "@/app/lib/32-voice-question";
import { CloseButton, PopUp } from "./22-pop-up";

/* Thirty small bars, higher towards the middle: [height px, start s, length s]. */
const BARS: readonly [number, number, number][] = Array.from({ length: 30 }, (_, i) => {
  const middle = 1 - Math.abs(i - 14.5) / 14.5;
  const uneven = [0, 4, -3, 6, -5, 2][i % 6];
  return [Math.round(10 + middle * 28 + uneven * middle), -((i * 37) % 130) / 100, 1.05 + ((i * 29) % 60) / 100];
});

export default function VoiceWindow({
  state,
  words,
  recorded,
  onFinish,
  onAgain,
  onClose,
}: {
  state: VoiceState;
  /** What has been heard so far; empty until something is. */
  words: string;
  /** What was recorded, in one line; shown only when it went wrong. */
  recorded: string;
  onFinish: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const listening = state === "listening";
  const problem = !listening && state !== "writing" && state !== "check" && state !== "idle";

  return (
    <PopUp labelledBy="asp-mw-h" className="asp-mw" data-live={listening ? "true" : "false"} onClose={onClose}>
      <CloseButton onClose={onClose} />
      <h2 id="asp-mw-h" className="asp-sr">Ask by voice</h2>
      <div aria-hidden="true" className="asp-mw-mic">
        <span className="asp-ring" />
        <span className="asp-ring" />
        <span className="asp-ring" />
        <span className="asp-mw-disc">
          <svg width="50" height="50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </span>
      </div>
      <p className="asp-mw-say" role="status">{state === "idle" ? "" : VOICE_MESSAGES[state]}</p>
      <p className="asp-mw-words">{problem ? "" : words}</p>
      <div aria-hidden="true" className="asp-bars" data-on={listening ? "true" : "false"}>
        {BARS.map(([height, start, length], i) => (
          <span
            key={i}
            data-gold={i > 8 && i < 21 ? "" : undefined}
            style={{ height, animationDelay: `${start}s`, animationDuration: `${length}s` } as CSSProperties}
          />
        ))}
      </div>
      <div className="asp-mw-do">
        {listening && <button type="button" className="asp-gold-btn" data-first="" autoFocus onClick={onFinish}>I have finished</button>}
        {problem && <button type="button" className="asp-gold-btn" data-first="" autoFocus onClick={onAgain}>Try again</button>}
      </div>
      <p className="asp-mw-note">{(problem && recorded) || "Your words go into the question box. You can still change them."}</p>
    </PopUp>
  );
}
