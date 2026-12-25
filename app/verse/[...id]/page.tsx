/**
 * page.tsx — Verse page (server-rendered)
 *
 * /verse/bg/2/13 — the address is the library's own id. Reads the verse on the
 * server, so the words are in the first paint, and leaves swipe and the small
 * windows for references to the client child VerseView. The previous ācāryas'
 * commentaries follow by themselves when they have been read.
 */
import { Suspense } from "react";
import Link from "next/link";
import { getLibraryDoor } from "@/app/lib/01-library-door";
import { verseById } from "@/app/lib/30-verse";
import { newRequestId } from "@/app/lib/search-v2/errors";
import SiteHeader from "@/app/components/cinematic/11-site-header";
import SiteFooter from "@/app/components/cinematic/12-site-footer";
import HeaderSearch from "@/app/components/cinematic/29-header-search";
import VerseView from "@/app/components/verse/01-verse-view";
import VerseAcharyas from "@/app/components/verse/02-verse-acharyas";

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

  if (!verse) return <VerseNotFound />;
  return (
    <VerseView
      verse={verse}
      acharyas={
        <Suspense key={verse.id} fallback={null}>
          <VerseAcharyas verseId={verse.id} />
        </Suspense>
      }
    />
  );
}

function VerseNotFound() {
  return (
    <div className="asp-page">
      <section className="asp-dark" aria-label="Verse not found">
        <div aria-hidden="true" className="asp-layer asp-answer-hero-base" />
        <div aria-hidden="true" className="asp-answer-glow-phone" />
        <SiteHeader right={<HeaderSearch id="asp-q-verse" />} />
        <div className="asp-answer-head asp-sec">
          <h1 className="asp-answer-q">Verse not found</h1>
        </div>
        <div aria-hidden="true" className="asp-answer-fade" />
      </section>
      <main className="asp-answer-main asp-sec">
        <div className="asp-answer-col asp-vs-missing">
          <p>No verse stands at this address. Some verses are explained together and share one page, such as 1.16–18.</p>
          <Link className="asp-btn-ghost" href="/?entrance=0">Ask a question</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
