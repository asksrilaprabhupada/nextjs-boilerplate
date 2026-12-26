/**
 * acharyas.ts — Who wrote what on the shelf of the previous ācāryas.
 *
 * The library names three people for a piece of these books: the book's author,
 * the writer of the piece, and the translator. Which of them a reader has before
 * them depends on the kind of text, and mixing them up would put words into the
 * wrong mouth. This file decides it, once, by these rules:
 *
 *   purport, commentary   the writer is the commentator
 *   translation, text     the words are the book author's; the "writer" of a
 *                         translation is only the translator
 *   verses of scripture   Vyāsadeva's verses inside an edition with a commentary
 *                         are not an ācārya's words: they are left out
 *   introductions …       only when an ācārya signed them
 *   nobody named          said plainly: "Writer not named"
 *
 * It also makes the four filters (ācārya, book, scripture, kind) out of the
 * library's own list of what stands on the shelf (`read_shelf`). A SOURCE is one
 * kind of text by one writer in one book; a search is kept to a list of them.
 *
 * Pure: no database, no network. The names of scriptures, of the commentaries
 * and the sorting into kinds are tables below, to be corrected by hand.
 */
import { fitsChoice } from "@/app/lib/34-advanced-filters";
import type { Piece, ShelfRow } from "@/app/lib/search-v2/library";
import {
  FILTER_GROUPS,
  type AdvancedFilters,
  type FilterChoice,
  type FilterFit,
} from "@/app/lib/types/02-advanced";

/* ── names ────────────────────────────────────────────────────────────────── */

/** In story order; these twelve carry the honorific. Everyone else follows, as the library names them. */
const WITH_SRILA = [
  "Rūpa Gosvāmī",
  "Sanātana Gosvāmī",
  "Raghunātha dāsa Gosvāmī",
  "Jīva Gosvāmī",
  "Prabodhānanda Sarasvatī",
  "Kavi Karṇapūra",
  "Kṛṣṇadāsa Kavirāja Gosvāmī",
  "Narottama dāsa Ṭhākura",
  "Viśvanātha Cakravartī Ṭhākura",
  "Baladeva Vidyābhūṣaṇa",
  "Bhaktivinoda Ṭhākura",
  "Bhaktisiddhānta Sarasvatī Ṭhākura",
];

/** Commentators of other schools, whose books stand on the shelf too. They come last. */
const OTHER_SCHOOLS = ["Ranga Rāmānuja", "Madhvācārya", "Vedānta Deśika"];

const NOBODY = new Set(["", "not signed", "not named", "Vyāsadeva"]);

export const UNNAMED_ID = "unnamed";
const UNNAMED_FILTER = "Without a named writer";
export const UNNAMED_WRITER = "Writer not named";

/** "Śrīla Jīva Gosvāmī" → "srila-jiva-gosvami". Safe in an address. */
export function slug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The person behind a stored name, or null when nobody is named. */
function person(stored: string | null | undefined): string | null {
  const name = (stored ?? "").replace(/\s*\(attributed\)\s*$/i, "").trim();
  return NOBODY.has(name) ? null : name;
}

export function acharyaName(name: string): string {
  return WITH_SRILA.includes(name) ? `Śrīla ${name}` : name;
}

/* ── books ────────────────────────────────────────────────────────────────── */

const SCRIPTURES = {
  bg: "Bhagavad-gītā",
  sb: "Śrīmad-Bhāgavatam",
  up: "Upaniṣads",
  vs: "Vedānta-sūtra",
  bs: "Brahma-saṁhitā",
  none: "Other books",
} as const;
type ScriptureId = keyof typeof SCRIPTURES;

const KINDS = {
  commentary: "Commentaries on a verse",
  book: "Their own books",
  prayer: "Prayers and songs",
  drama: "Dramas and poems",
  scripture: "Scriptures in translation",
} as const;
type KindId = keyof typeof KINDS;

/** Commentaries that have a name of their own, and what they explain. */
const NAMED_COMMENTARIES: Record<string, { name: string; on: string; extent?: string }> = {
  "bg-baladeva": { name: "Gītā-bhūṣaṇa", on: "Bhagavad-gītā" },
  "bg-bhaktivinoda": { name: "Rasika-rañjana and Vidvad-rañjana", on: "Bhagavad-gītā" },
  "bg-visvanatha": { name: "Sārārtha-varṣiṇī", on: "Bhagavad-gītā" },
  "bs-jiva": { name: "Dig-darśanī-ṭīkā", on: "Brahma-saṁhitā" },
  "sb-baladeva": { name: "Vaiṣṇava-ānandinī", on: "Śrīmad-Bhāgavatam", extent: "Canto 10" },
  "sb-jiva": { name: "Krama-sandarbha", on: "Śrīmad-Bhāgavatam" },
  "sb-jiva-laghu": { name: "Laghu-vaiṣṇava-toṣaṇī", on: "Śrīmad-Bhāgavatam", extent: "Canto 10" },
  "sb-sanatana": { name: "Bṛhad-vaiṣṇava-toṣaṇī", on: "Śrīmad-Bhāgavatam", extent: "Canto 10" },
  "sb-visvanatha": { name: "Sārārtha-darśinī", on: "Śrīmad-Bhāgavatam" },
  "vs-baladeva": { name: "Govinda-bhāṣya", on: "Vedānta-sūtra" },
};

/** Titles that are too long for a line, or do not say what the book is. */
const TITLES: Record<string, string> = {
  bs: "Brahma-saṁhitā",
  "bs-bhaktivinoda": "Brahma-saṁhitā",
  "gopala-tapani": "Gopāla-tāpanī Upaniṣad",
  "iso-acharyas": "Īśopaniṣad",
  "kama-gayatri": "Kāma-gāyatrī",
};

/** An ācārya's explanation of verses that are not his: these verses are scripture. */
const VERSES_OF_SCRIPTURE = new Set([
  "bs", "catuh-sloki-bhasya", "gayatri-vyakhya", "sruti-stuti-vakya", "yogasara-stotra",
]);

const PRAYERS = new Set([
  "caitanya-candramrta", "gauranga-lila-smarana-mangala-stotra", "godruma-candra-bhajanopadesa",
  "gopala-virudavali", "krsna-karnamrta", "krsna-lila-stava", "manah-siksa", "navadvipa-sataka",
  "nikunja-keli-virudavali", "prema-bhakti-candrika", "radha-rasa-sudha-nidhi", "sankalpa-kalpadruma",
  "stavamala", "stavamrta-lahari", "stavavali", "svaniyama-dvadasaka", "vilapa-kusumanjali",
  "visnu-sahasra-nama", "vrndavana-mahimamrta", "yogasara-stotra",
]);

const DRAMAS_AND_POEMS = new Set([
  "ananda-vrndavana-campu", "ascarya-rasa-prabandha", "caitanya-candrodaya", "caitanya-carita-mahakavya",
  "camatkara-candrika", "dana-keli-cintamani", "dana-keli-kaumudi", "gaura-krsnodaya", "gita-govinda",
  "gopala-campu", "govinda-lilamrta", "hamsaduta", "jagannatha-vallabha-nataka", "krsna-bhavanamrta",
  "krsnahnika-kaumudi", "lalita-madhava", "madhava-mahotsava", "mukta-carita", "murari-gupta-kadaca",
  "navadvipa-bhava-taranga", "prema-samputika", "rupa-cintamani", "sangita-madhava", "sankalpa-kalpavrksa",
  "surata-kathamrta", "uddhava-sandesa", "vidagdha-madhava", "vraja-riti-cintamani",
]);

/**
 * Two books in which the verse and its commentary stand in ONE text, so that no
 * passage can be given to the verse's author alone.
 */
const MIXED_TEXT: Record<string, { commentator: string | null; with: string; note: string }> = {
  "krsna-karnamrta": {
    commentator: "Kṛṣṇadāsa Kavirāja Gosvāmī",
    with: ", with the commentary of Śrīla Kṛṣṇadāsa Kavirāja Gosvāmī",
    note: "In this book the verse and its commentary stand in one text. These words can be Bilvamaṅgala Ṭhākura's or the commentator's.",
  },
  "manah-siksa": {
    commentator: null,
    with: ", with the commentary Bhajana-darpaṇa",
    note: "In this book the verse and its commentary stand in one text. These words can be the commentary's, and our copy does not name its writer.",
  },
};

/** The volumes of one work share it: "sb-visvanatha/11" → "sb-visvanatha", "brs-vol-2" → "brs". */
export function workOf(bookId: string): string {
  return bookId.split("/")[0].replace(/-vol-\d+$/, "");
}

/** The title without its volume: "Gopāla-campū, Volume 1, Pūrva-campū" → "Gopāla-campū". */
function workTitle(work: string, bookTitle: string | null): string {
  return NAMED_COMMENTARIES[work]?.name
    ?? TITLES[work]
    ?? (bookTitle ?? "").replace(/,\s*(Volume|Canto|Vilāsa|Part)\s.*$/u, "").trim();
}

function scriptureOf(work: string): ScriptureId {
  if (work.startsWith("bg-")) return "bg";
  if (work.startsWith("sb-") || work === "catuh-sloki-bhasya" || work === "sruti-stuti-vakya") return "sb";
  if (work.endsWith("-upanisad") || work === "gopala-tapani" || work === "iso-acharyas") return "up";
  if (work.startsWith("vs-")) return "vs";
  if (work === "bs" || work.startsWith("bs-")) return "bs";
  return "none";
}

const isCommentary = (kind: string): boolean => kind === "purport" || kind === "commentary";

/* ── one source ───────────────────────────────────────────────────────────── */

/** Someone's words, or null: this kind of text is not shown as an ācārya's. */
interface Voice {
  /** Everyone it can belong to; empty when nobody is named. */
  people: string[];
  kind: KindId;
}

type SourceFields = Pick<Piece, "book_id" | "kind" | "writer"> & { author: string | null };

function voiceOf(row: SourceFields): Voice | null {
  const work = workOf(row.book_id);
  if (isCommentary(row.kind)) {
    const writer = person(row.writer);
    return { people: writer ? [writer] : [], kind: "commentary" };
  }
  const ownKind: KindId = PRAYERS.has(work) ? "prayer" : DRAMAS_AND_POEMS.has(work) ? "drama" : "book";
  if (row.kind === "translation") {
    const author = VERSES_OF_SCRIPTURE.has(work) ? null : person(row.author);
    if (!author) return { people: [], kind: "scripture" };
    const second = MIXED_TEXT[work]?.commentator;
    return { people: second ? [author, second] : [author], kind: ownKind };
  }
  if (row.kind === "text") {
    const writer = person(row.writer) ?? person(row.author);
    return { people: writer ? [writer] : [], kind: ownKind };
  }
  // Introductions, forewords, notes between the texts: the editor's, unless signed.
  const writer = person(row.writer);
  return writer ? { people: [writer], kind: row.kind === "introduction" || row.kind === "foreword" ? "commentary" : ownKind } : null;
}

/** Which filters a text fits. */
function fitFor(work: string, voice: Voice): FilterFit {
  return {
    by: voice.people.length > 0 ? voice.people.map(slug) : [UNNAMED_ID],
    book: work,
    scripture: scriptureOf(work),
    kind: voice.kind,
  };
}

/** The same for one found piece, so that Dig Deeper sorts by the very same rules. */
export function fitOf(piece: Piece): FilterFit | undefined {
  const voice = voiceOf({ ...piece, author: piece.book_author });
  return voice ? fitFor(workOf(piece.book_id), voice) : undefined;
}

/* ── the whole shelf ──────────────────────────────────────────────────────── */

interface Source extends FilterFit {
  /** As the database knows it: "book id|kind|writer". */
  key: string;
}

export interface AcharyaShelf {
  sources: Source[];
  filters: AdvancedFilters;
}

export const sourceKey = (row: Pick<Piece, "book_id" | "kind" | "writer">): string =>
  `${row.book_id}|${row.kind}|${row.writer ?? ""}`;

const byName = (a: string, b: string): number => slug(a).localeCompare(slug(b));

/** Story order first, then everyone else by name, then the other schools. */
function orderOf(name: string): number {
  const at = WITH_SRILA.indexOf(name);
  if (at >= 0) return at;
  return OTHER_SCHOOLS.includes(name) ? 1000 + OTHER_SCHOOLS.indexOf(name) : 100;
}

export function buildShelf(rows: ShelfRow[]): AcharyaShelf {
  const explained = new Set(rows.filter((r) => isCommentary(r.kind)).map((r) => workOf(r.book_id)));
  const sources: Source[] = [];
  const people = new Set<string>();
  const works = new Map<string, { title: string | null; author: string | null; volumes: Set<string>; people: Set<string> }>();

  for (const row of rows) {
    const work = workOf(row.book_id);
    const voice = voiceOf(row);
    if (!voice) continue;
    // Scripture stands here only for a book that is nothing but scripture.
    if (voice.kind === "scripture" && explained.has(work)) continue;
    for (const name of voice.people) people.add(name);
    sources.push({ key: sourceKey(row), ...fitFor(work, voice) });
    const known = works.get(work) ?? {
      title: row.title,
      author: VERSES_OF_SCRIPTURE.has(work) ? null : person(row.author),
      volumes: new Set<string>(),
      people: new Set<string>(),
    };
    known.volumes.add(row.book_id);
    for (const name of voice.people) known.people.add(name);
    works.set(work, known);
  }

  const inOrder = [...people].sort((a, b) => orderOf(a) - orderOf(b) || byName(a, b));
  const books = [...works].map(([id, w]) => {
    const own = w.author ?? (w.people.size === 1 ? [...w.people][0] : null);
    const named = NAMED_COMMENTARIES[id];
    const title = named
      ? `${named.name}, on ${named.on}${named.extent ? ` (${named.extent})` : ""}`
      : workTitle(id, w.title);
    return {
      id,
      name: w.volumes.size > 1 ? `${title} · ${w.volumes.size} volumes` : title,
      under: own ? acharyaName(own) : w.people.size > 1 ? "Several ācāryas" : UNNAMED_FILTER,
      place: own ? inOrder.indexOf(own) : inOrder.length + (w.people.size > 1 ? 0 : 1),
    };
  }).sort((a, b) => a.place - b.place || byName(a.name, b.name));

  const used = (group: "scripture" | "kind") => new Set(sources.map((s) => s[group]));
  const options = (names: Record<string, string>, present: Set<string>) =>
    Object.entries(names).filter(([id]) => present.has(id)).map(([id, name]) => ({ id, name }));
  const unnamed = sources.some((s) => s.by.includes(UNNAMED_ID));

  return {
    sources,
    filters: {
      by: [
        ...inOrder.map((name) => ({ id: slug(name), name: acharyaName(name) })),
        ...(unnamed ? [{ id: UNNAMED_ID, name: UNNAMED_FILTER }] : []),
      ],
      book: books.map(({ id, name, under }) => ({ id, name, under })),
      scripture: options(SCRIPTURES, used("scripture")),
      kind: options(KINDS, used("kind")),
      fits: [...new Map(sources.map(({ by, book, scripture, kind }) =>
        [`${by.join("+")}|${book}|${kind}`, { by, book, scripture, kind }])).values()],
      volumes: new Set(rows.map((r) => r.book_id)).size,
    },
  };
}

/** Only ids the shelf knows; an address may be old or typed by hand. */
export function knownChoice(shelf: AcharyaShelf, asked: FilterChoice): FilterChoice {
  const kept = {} as FilterChoice;
  for (const group of FILTER_GROUPS) {
    const known = new Set(shelf.filters[group].map((o) => o.id));
    kept[group] = [...new Set(asked[group])].filter((id) => known.has(id));
  }
  return kept;
}

/** The sources a search is kept to. Never the whole shelf blindly: unsigned notes are not in it. */
export function sourcesFor(shelf: AcharyaShelf, choice: FilterChoice): string[] {
  return shelf.sources.filter((s) => fitsChoice(s, choice)).map((s) => s.key);
}

/* ── one passage ──────────────────────────────────────────────────────────── */

export interface AcharyaPassage {
  acharya: string;
  place: { before: string; title: string; after: string };
  translator: string | null;
  note: string;
  medal: string;
  number: string | null;
}

const MEDALS: Record<ScriptureId, string | null> = { bg: "Bg", sb: "SB", up: "Up", vs: "Vs", bs: "Bs", none: null };

/** "Bhakti-rasāmṛta-sindhu" → "Brs". Only a mark; the full name stands above. */
function initials(title: string): string {
  const words = slug(title).split("-").filter((w) => /^[a-z]/.test(w));
  const letters = words.length > 1 ? words.slice(0, 3).map((w) => w[0]).join("") : (words[0] ?? "bk").slice(0, 2);
  return letters.charAt(0).toUpperCase() + letters.slice(1);
}

/** The library's titles are sometimes all capitals. */
function calm(title: string): string {
  if (title !== title.toUpperCase()) return title;
  const lower = title.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** "Bhakti-rasāmṛta-sindhu 2.5.1" → its title and its number. */
function splitCite(cite: string | null): { title: string; number: string } | null {
  const m = (cite ?? "").trim().match(/^(.*?)\s+(\d[\w.\-–]*)$/u);
  return m ? { title: m[1], number: m[2] } : null;
}

/** Where a piece without a verse stands: "section 61", "chapter 12: The Name". */
function partOf(piece: Piece): { words: string; number: string | null } {
  const number = (piece.part_number ?? "").trim();
  const title = calm((piece.part_title ?? "").trim());
  if (/^\d+$/.test(number)) {
    const word = piece.part_kind === "numbered text" ? "section" : piece.part_kind === "part" ? "part" : "chapter";
    return { words: `${word} ${number}${title ? `: ${title}` : ""}`, number };
  }
  return { words: title || calm((piece.part_label ?? "").trim()), number: null };
}

/** Everything a card and the reranker say about who speaks and where. */
export function describe(piece: Piece): AcharyaPassage {
  const work = workOf(piece.book_id);
  const voice = voiceOf({ ...piece, author: piece.book_author });
  const named = NAMED_COMMENTARIES[work];
  const mixed = MIXED_TEXT[work];
  const title = workTitle(work, piece.book_title);
  const cite = splitCite(piece.cite);
  // Two editions of the Brahma-saṁhitā count its fifth chapter's verses only.
  const verse = work === "bs-jiva" || work === "bs-bhaktivinoda"
    ? piece.verse_number ? `5.${piece.verse_number}` : null
    : cite?.number ?? null;
  const part = partOf(piece);

  let place: AcharyaPassage["place"];
  if (voice?.kind === "commentary" && isCommentary(piece.kind)) {
    const spot = verse ? ` ${verse}` : part.words ? `, ${part.words}` : "";
    place = named
      ? { before: "", title: named.name, after: `, commentary on ${named.on}${spot}` }
      : { before: "Commentary on ", title, after: spot };
  } else if (verse) {
    // The library's own title names the volume where the numbers begin again.
    place = { before: "", title: TITLES[work] ?? cite?.title ?? title, after: ` ${verse}${mixed?.with ?? ""}` };
  } else {
    const kind = piece.kind === "text" ? "" : piece.kind;
    const spot = part.words || kind;
    place = { before: "", title: named || TITLES[work] ? title : piece.book_title ?? title, after: spot ? `, ${spot}` : "" };
  }

  const people = voice?.people ?? [];
  const attributed = /\(attributed\)/i.test(piece.writer ?? "") && isCommentary(piece.kind);
  const translator = person(piece.book_translator);
  return {
    acharya: people.length > 0 ? acharyaName(people[0]) : UNNAMED_WRITER,
    place,
    translator: translator && !people.includes(translator) ? translator : null,
    note: mixed && piece.kind === "translation"
      ? mixed.note
      : attributed ? `This commentary is attributed to ${acharyaName(people[0])}.` : "",
    medal: MEDALS[scriptureOf(work)] ?? initials(title),
    number: verse ?? part.number,
  };
}

/** The verse and its commentary cannot be told apart in this book. */
export const isMixedText = (piece: Pick<Piece, "book_id" | "kind">): boolean =>
  piece.kind === "translation" && workOf(piece.book_id) in MIXED_TEXT;

/* ── a verse the visitor names ────────────────────────────────────────────── */

/** The editions that explain a scripture, by the library's chapter ids. */
const EDITIONS: Record<string, string[]> = {
  bg: ["bg-visvanatha", "bg-baladeva", "bg-bhaktivinoda"],
  sb: ["sb-sanatana", "sb-jiva", "sb-jiva-laghu", "sb-visvanatha", "sb-baladeva"],
};

/** "bg/2" → the second chapter in each ācārya's edition. Empty when none explains it. */
export function commentaryPlaces(place: string): string[] {
  const [book, ...above] = place.split("/");
  if (book === "bs") return above[0] === "5" ? ["bs-jiva", "bs-bhaktivinoda", "bs/5"] : [];
  if (book === "iso") return ["iso-acharyas"];
  return (EDITIONS[book] ?? []).map((edition) => [edition, ...above].join("/"));
}
