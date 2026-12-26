/**
 * 12-before-you-follow.tsx — "Why this matters": the window behind the short note
 *
 * The owner, 26 December 2026: "This platform is only to give you direction. But
 * you must discuss with your Diksha Guru and/or Shiksha Guru to implement this in
 * your life." A search shows single passages without what stands around them, so
 * the note asks the visitor to read in full, and the window says what to do before
 * a passage is put into practice.
 *
 * BeforeYouFollow prints one of the site's short notes (on the answer, on the
 * previous ācāryas' page and at the foot of both Dig Deeper screens) and puts the
 * words "Why this matters" behind it; a press opens the window. It opens for
 * nobody by itself.
 *
 * The two sentences of Śrīla Prabhupāda are copied from the library, letter by
 * letter, and were compared with Vedabase on 26 December 2026. Never change or
 * add one from memory.
 */
"use client";

import { useId, useState, type ReactNode } from "react";
import { CloseButton, PopUp } from "../cinematic/22-pop-up";

export type Side = "prabhupada" | "acharyas";

/** What a passage is, and where to read it in full: the one point that differs. */
const READ_IN_FULL: Record<Side, string> = {
  prabhupada: "Some were spoken or written to one person, at one time and place. Read each one in full, on Vedabase or in the book.",
  acharyas: "They are short parts of books, in English translation. Read each one in full in the book.",
};

const HIS_WORDS = [
  {
    words: "Nor by independent study of books of knowledge can one progress in spiritual life. One has to approach a bona fide spiritual master to receive the knowledge.",
    source: "Bhagavad-gītā As It Is 4.34, purport",
    url: "https://vedabase.io/en/library/bg/4/34/",
  },
  {
    words: "There is no difference between the shelter-giving Supreme Lord and the initiating and instructing spiritual masters.",
    source: "Śrī Caitanya-caritāmṛta, Ādi 1.47, purport",
    url: "https://vedabase.io/en/library/cc/adi/1/47/",
  },
];

/** The name of a guru is never broken at the end of a line. */
const Name = ({ children }: { children: string }) => <em className="asp-why-name">{children}</em>;

/** Whom to ask, as the short notes say it. */
export const YourGuru = () => (
  <><span className="asp-why-name">dīkṣā-guru</span> or <span className="asp-why-name">śikṣā-guru</span></>
);

function BeforeYouFollowWindow({ side, onClose }: { side: Side; onClose: () => void }) {
  const title = useId();
  return (
    <PopUp labelledBy={title} className="asp-why" onClose={onClose}>
      <div className="asp-why-scroll" tabIndex={0} role="group" aria-labelledby={title}>
        <div className="asp-why-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/redesign/photos/with-disciples.webp"
            alt="Śrīla Prabhupāda smiling among his disciples"
            width={1566}
            height={1049}
            decoding="async"
          />
        </div>
        <div className="asp-why-say">
          <h2 id={title}>Before you follow a passage</h2>
          <ol className="asp-why-points">
            <li>
              <strong>These are passages, not the whole teaching.</strong> {READ_IN_FULL[side]}
            </li>
            <li>
              <strong>This website only gives you direction.</strong> It cannot know your life, your nature or your duties.
            </li>
            <li>
              <strong>Speak with your guru before you act.</strong> Before you put something into practice in your life, discuss it with your <Name>dīkṣā-guru</Name> (who initiates you) and/or your <Name>śikṣā-guru</Name> (who guides and instructs you).
            </li>
            <li>
              <strong>If you have no guru yet,</strong> ask a senior devotee you trust.
            </li>
          </ol>
        </div>
        <div className="asp-why-his">
          <p className="asp-why-kicker">In Śrīla Prabhupāda&apos;s words</p>
          {HIS_WORDS.map(({ words, source, url }) => (
            <blockquote key={url} cite={url}>
              <p>{words}</p>
              <footer>
                <a href={url} target="_blank" rel="noopener noreferrer">{source} ↗</a>
              </footer>
            </blockquote>
          ))}
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="asp-why-foot">
        <button type="button" className="asp-btn-primary" data-first="" onClick={onClose}>I understand</button>
      </div>
    </PopUp>
  );
}

/** One short note, with the way to the window at its end. */
export default function BeforeYouFollow({ side, className, children }: { side: Side; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className={className}>
        {children}{" "}
        <button type="button" className="asp-why-open" aria-haspopup="dialog" onClick={() => setOpen(true)}>Why this matters</button>
      </p>
      {open && <BeforeYouFollowWindow side={side} onClose={() => setOpen(false)} />}
    </>
  );
}
