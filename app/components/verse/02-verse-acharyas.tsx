/**
 * 02-verse-acharyas.tsx — The previous ācāryas on this verse (server)
 *
 * The last card of the verse page. It is read after the verse, so the verse never
 * waits for it. Each ācārya is one row that opens and closes (the browser's own
 * <details>); the first stands open unless it is very long. A verse that no
 * ācārya's edition explains has no card. A library that did not answer is said
 * plainly: it is not the same as "nothing was written".
 */
import { getLibraryDoor } from "@/app/lib/01-library-door";
import { commentariesOn, type VerseCommentary } from "@/app/lib/36-verse-commentaries";
import ReadingText from "../results/08-reading-text";
import { newRequestId } from "@/app/lib/search-v2/errors";

/** A longer first commentary stays closed, so that the other names are seen. */
const OPEN_UP_TO = 2500;

export default async function VerseAcharyas({ verseId }: { verseId: string }) {
  let found: VerseCommentary[] | null;
  try {
    found = await commentariesOn(getLibraryDoor(), verseId, {
      requestId: newRequestId(),
      stage: "verse-commentaries",
      source: "library",
    });
  } catch {
    found = null;
  }
  if (found && found.length === 0) return null;

  return (
    <section className="asp-advcard asp-vs-acharyas" aria-labelledby="asp-vs-acharyas-h">
      <p className="asp-advcard-kicker">Advanced</p>
      <h2 id="asp-vs-acharyas-h">The <em>previous ācāryas</em> on this verse</h2>
      <p className="asp-advcard-sub">
        {found
          ? "These are their own books in English translation, not Śrīla Prabhupāda’s words."
          : "Their commentaries could not be read just now. Please open this page again in a moment."}
      </p>
      {found?.map((one, i) => {
        const size = one.paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
        return (
          <details key={one.id} className="asp-vs-acharya" open={i === 0 && size <= OPEN_UP_TO}>
            <summary>
              <span>
                <span className="asp-vs-who">{one.acharya}</span>
                <span className="asp-vs-book">
                  {one.book.before}<em>{one.book.title}</em>
                  {one.translator && ` · Translated by ${one.translator}`}
                </span>
              </span>
              <span className="asp-vs-sign" aria-hidden="true" />
            </summary>
            <div className="asp-vs-said">
              {one.note && <p className="asp-vs-said-note">{one.note}</p>}
              <ReadingText text={one.paragraphs.join("\n\n")} linesKept />
              {one.goesOn && <p className="asp-vs-said-note">The book has more on this verse.</p>}
              {one.url && (
                <a href={one.url} target="_blank" rel="noopener noreferrer">
                  {one.opens === "words" ? "Read in full ↗" : "Get the book ↗"}
                  <span className="asp-sr"> {one.book.title} (opens in a new tab)</span>
                </a>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
