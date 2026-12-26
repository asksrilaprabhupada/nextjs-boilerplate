/** Fixed search payloads used only by responsive Playwright verification. */
import type { PassageIdentity, SearchResults, SearchStageEvent } from "@/app/lib/types/01-search";
import type { AdvancedPassage, AdvancedResults } from "@/app/lib/types/02-advanced";

export const RESPONSIVE_TEST_QUERY = "responsive layout verification";

const LONG_TOKEN = `unbroken-${"speaker-attribution-".repeat(12)}end`;

/** Talks and letters stand on no book shelf. */
const NO_SHELF: Pick<PassageIdentity, "bookId" | "book" | "division" | "chapter"> =
  { bookId: null, book: null, division: null, chapter: null };
const shelf = (bookId: string, book: string, division: string | null, chapter: string | null) =>
  ({ bookId, book, division, chapter });

/** Words alone: no verse, no purport, no word about their setting. */
const PLAIN = {
  sanskrit: null, transliteration: null, synonyms: null, purport: null, purportLabel: null, contextNotice: null, alsoAppearsIn: 0,
} as const;

export const RESPONSIVE_SEARCH_RESULT: SearchResults = {
  query: RESPONSIVE_TEST_QUERY,
  passages: [
    {
      type: "lecture",
      reference: "Lecture · Vṛndāvana · 1976",
      ...NO_SHELF,
      url: null,
      text: "Śrīla Prabhupāda: [Responsive layout fixture passage.]\nDevotee: [Second fixture turn.]",
      sanskrit: null,
      transliteration: null,
      synonyms: null,
      purport: null,
      speaker: "Śrīla Prabhupāda · Devotee",
      speakerUnidentified: true,
      recipient: null,
      date: "1976-01-01",
      location: "Vṛndāvana",
      label: `Lecture · Vṛndāvana · Śrīla Prabhupāda · Devotee · ${LONG_TOKEN}`,
      provenanceNote: "Speaker not identified — part of a recorded conversation",
      purportLabel: null,
      contextNotice: "This is part of a recorded exchange; speaker labels are shown only where proved.",
      rerankScore: 0.99,
      alsoAppearsIn: 0,
    },
    {
      type: "verse",
      reference: "BG 6.34",
      ...shelf("bg", "Bhagavad-gītā As It Is", null, "Chapter 6"),
      url: "https://vedabase.io/en/library/bg/6/34/",
      text: "[Responsive layout fixture translation.]",
      sanskrit: null,
      transliteration: null,
      synonyms: null,
      purport: "[Responsive layout fixture purport.]",
      speaker: null,
      recipient: null,
      date: null,
      location: null,
      label: "Bhagavad-gītā 6.34 · Translation",
      provenanceNote: "",
      purportLabel: "Bhagavad-gītā 6.34 · Purport",
      contextNotice: null,
      rerankScore: 0.91,
      alsoAppearsIn: 1,
    },
    {
      type: "letter",
      reference: "Letter · Responsive fixture",
      ...NO_SHELF,
      url: null,
      text: `[Responsive layout fixture letter with a long token: ${LONG_TOKEN}.]`,
      sanskrit: null,
      transliteration: null,
      synonyms: null,
      purport: null,
      speaker: null,
      recipient: "A recipient whose attribution label is intentionally very long for responsive verification",
      date: "1972-02-02",
      location: "Los Angeles",
      label: "Letter · A deliberately long recipient attribution · 1972",
      provenanceNote: "",
      purportLabel: null,
      contextNotice: "A dated letter to a named recipient; read it in that setting.",
      rerankScore: 0.83,
      alsoAppearsIn: 0,
    },
  ],
  additional: [
    {
      type: "lecture",
      reference: "Morning Walk · Additional fixture",
      ...NO_SHELF,
      url: null,
      label: `Morning Walk · Śrīla Prabhupāda · ${LONG_TOKEN}`,
      provenanceNote: "",
      ...PLAIN,
      text: `[Morning-walk responsive fixture containing ${LONG_TOKEN}.]`,
      talk: "Morning walk",
      speaker: "Śrīla Prabhupāda",
      speakerUnidentified: false,
      recipient: null,
      date: "1975-05-01",
      location: "Māyāpura",
      rerankScore: 0.76,
    },
    {
      type: "lecture",
      reference: "Room Conversation · Additional fixture",
      ...NO_SHELF,
      url: null,
      label: "Room Conversation · Mixed speakers",
      provenanceNote: "Speaker not identified — part of a recorded conversation",
      ...PLAIN,
      text: "[Room-conversation responsive fixture.]",
      talk: "Conversation",
      speaker: "Śrīla Prabhupāda · Guest",
      speakerUnidentified: true,
      recipient: null,
      date: "1975-01-01",
      location: "Vṛndāvana",
      rerankScore: 0.74,
    },
    {
      type: "verse",
      reference: "SB 7.8.9",
      ...shelf("sb", "Śrīmad-Bhāgavatam", "Canto 7", "Chapter 8"),
      url: "https://vedabase.io/en/library/sb/7/8/9/",
      label: "Śrīmad-Bhāgavatam 7.8.9 · Translation",
      provenanceNote: "",
      ...PLAIN,
      text: "[Skandha and chapter responsive fixture.]",
      speaker: null,
      recipient: null,
      date: null,
      location: null,
      rerankScore: 0.72,
    },
    {
      type: "purport",
      reference: "CC Madhya 9.265",
      ...shelf("cc", "Śrī Caitanya-caritāmṛta", "Madhya-līlā", "Chapter 9"),
      url: "https://vedabase.io/en/library/cc/madhya/9/265/",
      label: "Śrī Caitanya-caritāmṛta Madhya 9.265 · Purport",
      provenanceNote: "",
      ...PLAIN,
      text: "[Division and chapter responsive fixture.]",
      speaker: null,
      recipient: null,
      date: null,
      location: null,
      rerankScore: 0.7,
    },
    {
      type: "book",
      reference: "The Nectar of Devotion, Chapter 1",
      ...shelf("nod", "The Nectar of Devotion", null, "Chapter 1: Characteristics of Pure Devotional Service"),
      url: "https://vedabase.io/en/library/nod/",
      label: "Nectar of Devotion · Additional fixture",
      provenanceNote: "",
      ...PLAIN,
      text: "[Second additional responsive fixture.]",
      speaker: null,
      recipient: null,
      date: null,
      location: null,
      rerankScore: 0.68,
    },
    {
      type: "letter",
      reference: "Letter · Additional fixture",
      ...NO_SHELF,
      url: null,
      label: "Letter · Rūpānuga · 1972",
      provenanceNote: "",
      ...PLAIN,
      text: "[Dated letter responsive fixture.]",
      speaker: null,
      recipient: "Rūpānuga",
      date: "1972-03-15",
      location: "Bombay",
      rerankScore: 0.66,
    },
  ],
  additionalCount: 6,
  totalResults: 9,
  queryTerms: ["responsive", "fixture"],
  droppedBlocks: 0,
  requestId: "responsive-e2e-fixture",
  degraded: true,
  retrievalStatus: "degraded",
  degradedSources: [
    { source: "Search by meaning", reason: "embedding_unreachable" },
  ],
};

export const CLEAN_RESPONSIVE_SEARCH_RESULT: SearchResults = {
  ...RESPONSIVE_SEARCH_RESULT,
  requestId: "responsive-e2e-clean-fixture",
  degraded: false,
  retrievalStatus: "complete",
  degradedSources: [],
};

const ACHARYA_PASSAGE: AdvancedPassage = {
  id: "fixture-1",
  acharya: "Śrīla Viśvanātha Cakravartī Ṭhākura",
  place: { before: "", title: "Sārārtha-darśinī", after: ", commentary on Śrīmad-Bhāgavatam 11.23.47" },
  translator: "HH Bhanu Swami",
  note: "",
  medal: "SB",
  number: "11.23.47",
  text: "[Responsive fixture: the best part of a commentary.]",
  parts: [
    { text: "[Responsive fixture: an earlier part.]", gap: false },
    { text: "[Responsive fixture: the best part of a commentary.]", gap: true },
  ],
  alsoIn: [],
  url: "https://books.example/sarartha",
  opens: "book",
  fit: { by: ["visvanatha-cakravarti-thakura"], book: "sb-visvanatha", scripture: "sb", kind: "commentary" },
};

/** The other shelf: made-up passages, real names of ācāryas and books. */
export const ADVANCED_RESULT: AdvancedResults = {
  query: RESPONSIVE_TEST_QUERY,
  passages: [
    ACHARYA_PASSAGE,
    {
      ...ACHARYA_PASSAGE,
      id: "fixture-2",
      acharya: "Śrīla Rūpa Gosvāmī",
      place: { before: "", title: "Bhakti-rasāmṛta-sindhu", after: ` 2.5.1, ${LONG_TOKEN}` },
      medal: "Brs",
      number: "2.5.1",
      text: "[Responsive fixture: a verse of his own book.]",
      parts: [],
      fit: { by: ["rupa-gosvami"], book: "brs", scripture: "none", kind: "book" },
    },
  ],
  queryTerms: ["responsive", "fixture"],
  filters: {
    by: [
      { id: "rupa-gosvami", name: "Śrīla Rūpa Gosvāmī" },
      { id: "visvanatha-cakravarti-thakura", name: "Śrīla Viśvanātha Cakravartī Ṭhākura" },
    ],
    book: [
      { id: "brs", name: "Bhakti-rasāmṛta-sindhu · 4 volumes", under: "Śrīla Rūpa Gosvāmī" },
      { id: "sb-visvanatha", name: "Sārārtha-darśinī, on Śrīmad-Bhāgavatam · 12 volumes", under: "Śrīla Viśvanātha Cakravartī Ṭhākura" },
    ],
    scripture: [{ id: "sb", name: "Śrīmad-Bhāgavatam" }, { id: "none", name: "Other books" }],
    kind: [{ id: "commentary", name: "Commentaries on a verse" }, { id: "book", name: "Their own books" }],
    fits: [
      { by: ["rupa-gosvami"], book: "brs", scripture: "none", kind: "book" },
      { by: ["visvanatha-cakravarti-thakura"], book: "sb-visvanatha", scripture: "sb", kind: "commentary" },
    ],
    volumes: 167,
  },
  chosen: { by: [], book: [], scripture: [], kind: [] },
  droppedBlocks: 0,
  requestId: "advanced-e2e-fixture",
  degraded: false,
  retrievalStatus: "complete",
  degradedSources: [],
  rankingUnavailable: false,
};

/** Twenty-six passages: twenty stand on the page, six wait in Dig Deeper. */
export const LONG_ADVANCED_RESULT: AdvancedResults = {
  ...ADVANCED_RESULT,
  passages: Array.from({ length: 26 }, (_, i) => {
    const passage = ADVANCED_RESULT.passages[i % 2];
    if (i % 2) return { ...passage, id: `fixture-${i}` };
    const number = `${i < 23 ? 10 : 11}.${i}.1`;
    return {
      ...passage, id: `fixture-${i}`, number, parts: [],
      place: { ...passage.place, after: `, commentary on Śrīmad-Bhāgavatam ${number}` },
      text: `[Responsive fixture: a commentary whose preview is short. ${"One more sentence of it stands here. ".repeat(12)}Its last words.]`,
    };
  }),
};

export const RESPONSIVE_STAGE: SearchStageEvent = {
  stage: "verifying",
  pct: 84,
  label: "Verifying 5 passages against their original sources…",
  found: 5,
};

function frame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function resultEventStream(
  result: SearchResults | AdvancedResults = RESPONSIVE_SEARCH_RESULT,
): string {
  return [
    frame("stage", RESPONSIVE_STAGE),
    frame("result", result),
    frame("done", {}),
  ].join("");
}

export const failureEventStream = `${frame("failure", {
  code: "SEARCH_FAILED",
  requestId: "responsive-e2e-failure",
})}${frame("done", {})}`;
