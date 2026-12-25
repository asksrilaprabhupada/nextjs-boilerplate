/**
 * 05-search-failure.tsx — A search that gave no answer, said honestly.
 *
 * Three distinct failures, three distinct truths: a lost connection, a failure
 * on our side (an identical retry will likely fail identically, and the card
 * says so), and a timeout. Never sample verses, never "nothing found".
 */
import Link from "next/link";
import type { FailureKind } from "@/app/hooks/02-use-answer-stream";

const TITLES: Record<FailureKind, string> = {
  dropped: "The connection was lost.",
  server: "The search failed.",
  timeout: "The library didn’t answer in time.",
};

export default function SearchFailure({ q, kind, onRetry }: { q: string; kind: FailureKind; onRetry: () => void }) {
  return (
    <div className="asp-panel" role="alert" aria-live="assertive">
      <p className="asp-panel-title">{TITLES[kind]}</p>
      <p className="asp-panel-text">
        {kind === "dropped" && (
          <>Your question &ldquo;{q}&rdquo; was being answered when the connection dropped. Please try again.</>
        )}
        {kind === "server" && (
          <>Your question &ldquo;{q}&rdquo; reached the library, but the search failed on our side. An identical retry will most likely fail the same way — if it does, please try again in a few minutes.</>
        )}
        {kind === "timeout" && (
          <>Your question &ldquo;{q}&rdquo; reached the library, but no answer came back in time. Nothing is wrong with your question — please try again.</>
        )}
      </p>
      <div className="asp-panel-actions">
        <button type="button" className="asp-btn-primary" onClick={onRetry}>
          Try again
        </button>
        <Link href="/?entrance=0" className="asp-btn-ghost">
          New search
        </Link>
      </div>
    </div>
  );
}
