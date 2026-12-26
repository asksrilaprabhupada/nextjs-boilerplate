/**
 * 23-voice-window.tsx — The window that opens while the visitor speaks
 *
 * Design: docs/redesign/designs/Ask.dc.html. A round microphone with slow
 * rings, one line that says what is happening, the seconds, bars that move with
 * the voice, and "I have finished". The recording itself is
 * app/hooks/01-use-voice-question.ts; this only shows its state. The words are
 * written when the visitor has finished. When none came out, the recording can
 * be played: a silent one tells more than any message.
 *
 * Nothing is searched from here: the words land in the question box, where a
 * name heard wrongly can be put right. Closing the window drops the recording.
 */
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { useVoiceQuestion } from "@/app/hooks/01-use-voice-question";
import { MAX_QUESTION_MS, VOICE_MESSAGES, clock } from "@/app/lib/32-voice-question";
import { CloseButton, PopUp } from "./22-pop-up";

/* Thirty small bars, higher towards the middle: [height px, how much each follows the voice]. */
const BARS: readonly [number, number][] = Array.from({ length: 30 }, (_, i) => {
  const middle = 1 - Math.abs(i - 14.5) / 14.5;
  return [Math.round(18 + middle * 42), [1, 0.7, 0.9, 0.55, 0.8, 0.65][i % 6]];
});

/** Plays the visitor's own recording, from this page's memory. */
function PlayRecording({ recording }: { recording: Blob }) {
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => () => stop.current(), []);
  return (
    <button
      type="button"
      className="asp-mw-play"
      onClick={() => {
        stop.current();
        const sound = new Audio(URL.createObjectURL(recording));
        stop.current = () => {
          sound.pause();
          URL.revokeObjectURL(sound.src);
        };
        void sound.play().catch(() => undefined);
      }}
    >
      Play my recording
    </button>
  );
}

export default function VoiceWindow({
  voice,
  words,
  onFinish,
  onAgain,
  onClose,
}: {
  voice: ReturnType<typeof useVoiceQuestion>;
  /** What was heard; empty until something is. */
  words: string;
  onFinish: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const { state, seconds, microphone, recorded, recording, bars } = voice;
  const listening = state === "listening";
  const problem = !listening && state !== "writing" && state !== "check" && state !== "idle";

  const note = listening && microphone
    ? `Up to ${MAX_QUESTION_MS / 1_000} seconds. Microphone: ${microphone}`
    : (problem && recorded) || "Your words go into the question box. You can still change them.";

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
      <p className="asp-mw-words">{problem ? "" : words || (listening ? clock(seconds) : "")}</p>
      <div ref={bars} aria-hidden="true" className="asp-bars" data-on={listening ? "true" : "false"}>
        {BARS.map(([height, follows], i) => (
          <span
            key={i}
            data-gold={i > 8 && i < 21 ? "" : undefined}
            style={{ height, "--follows": follows } as CSSProperties}
          />
        ))}
      </div>
      <div className="asp-mw-do">
        {listening && <button type="button" className="asp-gold-btn" data-first="" autoFocus onClick={onFinish}>I have finished</button>}
        {problem && <button type="button" className="asp-gold-btn" data-first="" autoFocus onClick={onAgain}>Try again</button>}
        {problem && recording && <PlayRecording recording={recording} />}
      </div>
      <p className="asp-mw-note">{note}</p>
    </PopUp>
  );
}
