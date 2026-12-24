/**
 * route.ts — One verse, for the reader's cross-reference previews
 *
 * GET /api/verse?id=bg/2/13      by the library's own id
 * GET /api/verse?ref=Bg.%202.13  by a written reference
 *
 * 404 means the library has no such verse; a library that cannot be reached is
 * a 503, never "not found".
 */
import { NextRequest, NextResponse } from "next/server";
import { getLibraryDoor } from "@/app/lib/01-library-door";
import { verseById, verseByReference } from "@/app/lib/30-verse";
import { isSearchError, newRequestId } from "@/app/lib/search-v2/errors";

const MAX_REFERENCE_CHARS = 80;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  const ref = searchParams.get("ref")?.trim() ?? "";
  if (!id && !ref) {
    return NextResponse.json({ error: "Verse 'id' or 'ref' is required" }, { status: 400 });
  }
  if (id.length > MAX_REFERENCE_CHARS || ref.length > MAX_REFERENCE_CHARS) {
    return NextResponse.json({ error: "Verse not found" }, { status: 404 });
  }

  const requestId = newRequestId();
  const ctx = { requestId, stage: "verse", source: "library" };
  try {
    const db = getLibraryDoor();
    const verse = id ? await verseById(db, id, ctx) : await verseByReference(db, ref, ctx);
    return verse
      ? NextResponse.json(verse)
      : NextResponse.json({ error: "Verse not found" }, { status: 404 });
  } catch (err) {
    console.error(JSON.stringify({
      level: "error",
      event: "verse.failed",
      requestId,
      code: isSearchError(err) ? err.code : "internal_error",
    }));
    return NextResponse.json({ error: "Failed to fetch verse", request_id: requestId }, { status: 503 });
  }
}
