/**
 * page.tsx — Verse page (server-rendered)
 *
 * /verse/bg/2/13 — the address is the library's own id. Reads the verse on the
 * server, so the words are in the first paint, and leaves toggles, swipe and
 * cross-reference previews to the client child VerseView.
 */
import Link from "next/link";
import { getLibraryDoor } from "@/app/lib/01-library-door";
import { verseById } from "@/app/lib/30-verse";
import { newRequestId } from "@/app/lib/search-v2/errors";
import VerseView from "@/app/components/verse/01-verse-view";

export const dynamic = "force-dynamic";

export default async function VersePage({ params }: { params: Promise<{ id: string[] }> }) {
  const { id } = await params;
  // A library that cannot be reached throws, and shows the error page: that is
  // not the same as a verse that does not exist.
  const verse = await verseById(getLibraryDoor(), id.join("/"), {
    requestId: newRequestId(),
    stage: "verse",
    source: "library",
  });

  if (!verse) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
        <p className="font-display" style={{ fontSize: "1.2rem", color: "var(--ink-muted)" }}>Verse not found</p>
        <Link href="/?entrance=0" className="font-body" style={{ fontSize: 14, color: "var(--accent-strong)", textDecoration: "none", fontWeight: 500 }}>← Back to search</Link>
      </div>
    );
  }
  return <VerseView verse={verse} />;
}
