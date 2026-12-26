/**
 * 22-pop-up.tsx — The pop-up of the Ask page, and the example questions in it
 *
 * Design: docs/redesign/designs/Ask.dc.html and PhoneAsk.dc.html. A sheet over
 * the darkened page; on the phone it comes up from the foot of the screen. It is
 * the browser's own <dialog>: Escape and a press beside it close it, the
 * keyboard stays inside while it is open, and afterwards the focus goes back to
 * where it was. What carries data-first gets the focus when it opens. A window may
 * open another one over it; each closes alone.
 *
 * ExampleQuestions: ten questions. A chosen one is written into the question
 * box; it does not search by itself (the visitor presses Enter or Ask).
 */
"use client";

import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { EXAMPLE_QUESTIONS } from "@/app/lib/35-ask-page";

export function PopUp({
  labelledBy,
  className = "",
  onClose,
  onEscape = onClose,
  children,
  ...rest
}: {
  labelledBy: string;
  className?: string;
  onClose: () => void;
  /** What Escape does while something smaller is open inside the window. */
  onEscape?: () => void;
  children: ReactNode;
  "data-live"?: "true" | "false";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  /** The press began beside the window. One that began inside marks words and ends anywhere. */
  const beganBeside = useRef(false);

  const isBeside = ({ target, clientX, clientY }: MouseEvent<HTMLElement>): boolean => {
    if (!ref.current || target !== ref.current) return false;
    const box = ref.current.getBoundingClientRect();
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
  };

  // A layout effect: it is undone while the dialog still stands in the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // The browser would choose the close button. On a phone a text box is left
    // alone: its keyboard would cover the questions below it.
    const first = dialog.querySelector<HTMLElement>("[data-first]");
    const touch = window.matchMedia("(hover: none)").matches;
    if (first && !(touch && first.tagName === "INPUT")) first.focus({ preventScroll: true });
    // Closing it before it leaves the page gives the focus back.
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`asp-pop ${className}`.trim()}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        if (event.target !== ref.current) return; // A window over this one.
        event.preventDefault();
        onEscape();
      }}
      // A browser may close it by itself, at a second Escape in a row.
      onClose={(event) => { if (event.target === ref.current && !ref.current.open) onClose(); }}
      onPointerDown={(event) => { beganBeside.current = isBeside(event); }}
      onClick={(event) => { if (beganBeside.current && isBeside(event)) onClose(); }}
      {...rest}
    >
      {children}
    </dialog>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="asp-pop-close" aria-label="Close" onClick={onClose}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

export function QuestionList({ onPick, first = false }: { onPick: (question: string) => void; first?: boolean }) {
  return (
    <ol className="asp-exlist">
      {EXAMPLE_QUESTIONS.map((question, i) => (
        <li key={question} style={{ animationDelay: `${80 + i * 28}ms` } as CSSProperties}>
          <button type="button" className="asp-exq" data-first={first && i === 0 ? "" : undefined} onClick={() => onPick(question)}>
            <span aria-hidden="true">{i + 1}</span>
            <span>{question}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export default function ExampleQuestions({ onPick, onClose }: { onPick: (question: string) => void; onClose: () => void }) {
  return (
    <PopUp labelledBy="asp-ex-h" onClose={onClose}>
      <div className="asp-pop-head">
        <h2 id="asp-ex-h">Example questions</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="asp-pop-sub">Choose one. It goes into the question box.</p>
      <QuestionList onPick={onPick} first />
    </PopUp>
  );
}
