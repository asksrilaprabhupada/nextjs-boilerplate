/**
 * How an answer is set for reading: verses, translations, sources, the marked line.
 * The first rule stands above all others: not one word is changed. No line of a
 * real book stands here; the verse and every sentence are made up.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ReadingText, { answerWords, isLong, VerseItself } from "@/app/components/results/08-reading-text";
import { extractQueryTerms, FOLD_CUTOFF_CHARS } from "@/app/lib/10-passage-fold";
import { keepsEveryWord, readingForm, type ReadingBlock } from "@/app/lib/45-reading-form";
import { closestLine } from "@/app/lib/47-closest-line";

const VERSE = ["vanāni yatra śobhante", "phalaiḥ puṣpaiś ca sarvataḥ", "tatra gāyanti kokilāḥ", "sadā madhurayā girā"];
/** Cut and run together the way a scanned commentary is stored. */
const COMMENTARY = [
  "The garden of the village is most pleasant (param)",
  "since it is the shelter of all other āśramas. It is also said:",
  `${VERSE.join(" ")} Where the forests shine with fruit and flowers, there the birds and`,
  "kokilas always sing with a sweet voice.",
  "Thus, it is the best. (Vana Purāṇa)",
  "Because the garden gives shade to all, it alone is mentioned here.",
].join("\n\n");
const TALK = [
  "Devotee: The garden is only for the gardener, is it not?",
  "Śrīla Prabhupāda: No. The garden is meant for everyone who comes with respect. Is the garden closed?",
  "Guest: The garden must be closed at night.",
].join("\n\n");

const wordsOf = (text: string) => (block: ReadingBlock) =>
  block.lines.map((line) => line.map((s) => text.slice(s.start, s.end)).join(" "));
const formOf = (text: string, talk = false) => readingForm(text, { talk }).blocks.map((b) => [b.kind, wordsOf(text)(b)]);
const markedIn = (text: string, question: string, talk = false) => {
  const line = closestLine(text, readingForm(text, { talk }), extractQueryTerms(question));
  return line && text.slice(line.start, line.end);
};
const print = (props: Parameters<typeof ReadingText>[0]) => renderToStaticMarkup(createElement(ReadingText, props));
const plain = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const signs = (words: string) => words.replace(/\s/g, "");

describe("not one word is changed", () => {
  const texts = {
    COMMENTARY,
    TALK,
    verses: `${VERSE.join("\n")}\n\n“Where forests shine, birds sing.” [Vana 1.2]\n\n4\n\nThe rest follows.`,
    "numbers": "12. The gardener said: Come early.\n\n1. That you water the trees.\n2) That you sweep the path.",
    "odd signs": "He said: \"A & B < C\"...\n\n[end]\n\n  12) What?\n— yes — no",
    empty: "",
  };
  for (const [name, text] of Object.entries(texts)) {
    it(`prints every sign of the stored text in its order: ${name}`, () => {
      for (const talk of [false, true]) {
        const html = print({ text: answerWords(text), talk, queryTerms: ["garden", "forest"] });
        expect(signs(plain(html))).toBe(signs(text));
        // Two words never become one where the stored text was cut or a line begins.
        const between = plain(html.replace(/<br\/>|<\/p>|<\/span>/g, " "));
        expect(between.match(/\S+/g) ?? []).toEqual(text.match(/\S+/g) ?? []);
      }
    });
  }

  it("notices when a word is missing, doubled or out of order", () => {
    const { blocks } = readingForm(COMMENTARY);
    expect(keepsEveryWord(COMMENTARY, { blocks })).toBe(true);
    expect(keepsEveryWord(COMMENTARY, { blocks: blocks.slice(1) })).toBe(false);
    expect(keepsEveryWord(COMMENTARY, { blocks: [...blocks, blocks[0]] })).toBe(false);
    expect(keepsEveryWord(COMMENTARY, { blocks: [...blocks].reverse() })).toBe(false);
  });

  it("shows words that look like tags as words", () => {
    expect(print({ text: "One <b>bold</b> & more." })).toContain("One &lt;b&gt;bold&lt;/b&gt; &amp; more.");
  });
});

describe("the arrangement of a passage", () => {
  it("joins cut sentences, sets the verse in its lines, and names translation and book", () => {
    expect(formOf(COMMENTARY)).toEqual([
      ["prose", ["The garden of the village is most pleasant (param) since it is the shelter of all other āśramas. It is also said:"]],
      ["verse", VERSE],
      ["translation", ["Where the forests shine with fruit and flowers, there the birds and kokilas always sing with a sweet voice.", "Thus, it is the best."]],
      ["source", ["(Vana Purāṇa)"]],
      ["prose", ["Because the garden gives shade to all, it alone is mentioned here."]],
    ]);
  });

  it("prints a verse with everything that belongs to it as one group", () => {
    const html = print({ text: COMMENTARY });
    expect(html.match(/class="asp-quoted"/g)).toHaveLength(1);
    expect(html.match(/class="asp-sloka-line"/g)).toHaveLength(4);
    expect(html).toMatch(/asp-sloka"[\s\S]*asp-sloka-meaning"[\s\S]*asp-sloka-source"/);
    expect(html).toContain('<i class="asp-term">āśramas</i>');
  });

  it("never joins words across a change of speaker, a pause or a gap", () => {
    const said = "Śrīla Prabhupāda: The garden is for the\n\nDevotee: people who come?";
    expect(readingForm(said, { talk: true }).blocks.map((b) => b.speaker && said.slice(b.speaker.start, b.speaker.end)))
      .toEqual(["Śrīla Prabhupāda:", "Devotee:"]);
    // The hour of a day is nobody's name.
    expect(readingForm("At 7:30 we walk in the garden.", { talk: true }).blocks[0].speaker).toBeUndefined();
    expect(formOf("The garden is…\n\nopen to all.")).toHaveLength(2);
    expect(formOf("It is said:\n\nopen to all.")).toHaveLength(2);
  });

  it("never joins two paragraphs that are really separate", () => {
    // The last letter of "khaṇḍa" or "Kṛṣṇa" is not the English word "a".
    for (const first of ["The river is praised in the Kāśī-khaṇḍa", "Everything here is meant for the service of Kṛṣṇa"]) {
      expect(formOf(`${first}\n\nThis is also said elsewhere.`)).toEqual([["prose", [first]], ["prose", ["This is also said elsewhere."]]]);
    }
    // The greeting of a letter and the name under it stand on lines of their own.
    expect(formOf("Dear Friend,\n\nPlease accept my greetings.")).toEqual([["prose", ["Dear Friend,"]], ["prose", ["Please accept my greetings."]]]);
    // A sentence that was really cut is still one.
    expect(formOf("He who bathes in the river every single morning before the rising of the\n\nSun is never tired."))
      .toEqual([["prose", ["He who bathes in the river every single morning before the rising of the Sun is never tired."]]]);
    expect(formOf("This is told by Vyāsa, by his son who walked alone in the forest, by Sūta,\n\nŚaunaka and the others."))
      .toEqual([["prose", ["This is told by Vyāsa, by his son who walked alone in the forest, by Sūta, Śaunaka and the others."]]]);
  });

  it("leaves Sanskrit words inside an English sentence in their sentence", () => {
    expect(formOf("The word sarvataḥ means that flowers, puṣpa, grow on every side.").map(([kind]) => kind)).toEqual(["prose"]);
  });

  it("leaves a list of names, and the end of the sentence before a verse, in the sentence", () => {
    const list = "This is the character of śūdra, brahmacārī, gṛhastha, vānaprastha, sannyāsa. This must be organized.";
    expect(formOf(list)).toEqual([["prose", [list]]]);
    expect(formOf("Śānta, dāsya, sākhya, vātsalya, mādhurya.").map(([kind]) => kind)).toEqual(["prose"]);
    const [said, verse] = formOf(`Therefore the gardener recommends, ${VERSE.join(" ")}`);
    expect(said).toEqual(["prose", ["Therefore the gardener recommends,"]]);
    expect(verse).toEqual(["verse", VERSE]);
    expect(formOf(`He sings of the kokila. ${VERSE.join(" ")}`)[0]).toEqual(["prose", ["He sings of the kokila."]]);
  });

  it("trusts the line ends of the printed page where the library keeps them", () => {
    const kept = (text: string) => readingForm(text, { linesKept: true }).blocks.map((b) => [b.kind, wordsOf(text)(b)]);
    const halves = [`${VERSE[0]} ${VERSE[1]}`, `${VERSE[2]} ${VERSE[3]}`];
    // Two verses that follow each other stay two, and a printed line is not divided.
    expect(kept(`${halves.join("\n")}\n\n${halves.join("\n")}`)).toEqual([["verse", halves], ["verse", halves]]);
    expect(kept(halves[0])).toEqual([["verse", [halves[0]]]]);
    // A whole verse in one line has lost its line ends, and one in separate paragraphs is one verse: the metre and the old rule still help.
    expect(kept(VERSE.join(" "))).toEqual([["verse", VERSE]]);
    expect(kept(halves.join("\n\n"))).toEqual([["verse", halves]]);
    // Paragraphs are joined only where the second goes on in the middle of a sentence.
    expect(kept("The garden is the home of the\n\nKokila sings there.")).toHaveLength(2);
    expect(kept("The garden is the home\n\nof all birds.")).toEqual([["prose", ["The garden is the home of all birds."]]]);
  });

  it("keeps the speakers of a play and the items of a list apart where the paragraphs are those of the printed page", () => {
    const kept = (text: string) => readingForm(text, { linesKept: true }).blocks.map((b) => wordsOf(text)(b).join(" "));
    // Not every new speaker begins with a capital letter: in the Sanskrit of a play none does.
    const play = ["Gardener: I will close the gate now. (Exits)", "mālinī (vihasya): sakhi, paśya paśya, vanaṁ śobhate |", "Mālinī: Friend, look at the forest."];
    expect(kept(play.join("\n\n"))).toEqual(play);
    // A Sanskrit heading and its English below it are two lines, not one sentence.
    expect(kept("vanasya mahimā\n\nthe greatness of the forest")).toHaveLength(2);
    expect(kept("Look! The birds are making\n\nnests in the garden of the village.")).toEqual(["Look! The birds are making nests in the garden of the village."]);
    const list = ["21. watering the trees of the garden", "22. sweeping the path", "23. singing with the birds"];
    expect(kept(answerWords(list.join("\n\n")))).toEqual(list);
  });

  it("prints a word whole that the end of a printed line has cut", () => {
    const text = "The village has a wish-\nfulfilling tree, phala- and puṣpa-\nand shade for\nall who come.";
    expect(plain(print({ text, linesKept: true }))).toBe("The village has a wish-fulfilling tree, phala- and puṣpa- and shade for all who come.");
  });

  it("sets the script and the transliteration of a verse line by line", () => {
    const html = renderToStaticMarkup(createElement(VerseItself, { sanskrit: "वनानि\nयत्र", transliteration: "vanāni\nyatra" }));
    expect(html.match(/asp-sloka-line/g)).toHaveLength(4);
    expect(renderToStaticMarkup(createElement(VerseItself, { sanskrit: null, transliteration: "" }))).toBe("");
  });

  it("hands every run of words to a page that prints links in them", () => {
    const html = print({ text: "See BG 2.13 for this.", words: (w) => createElement("b", null, w) });
    expect(html).toBe('<p class="pp"><b>See BG 2.13 for this.</b></p>');
  });
});

describe("the line closest to the question", () => {
  it("is whole where the stored text cuts it, and is marked once", () => {
    const html = print({ text: COMMENTARY, queryTerms: ["village", "garden"] });
    expect(html.match(/<mark/g)).toHaveLength(1);
    expect(plain(html.match(/<mark[^>]*>([\s\S]*?)<\/mark>/)![1]))
      .toBe("The garden of the village is most pleasant (param) since it is the shelter of all other āśramas.");
  });

  it("is never a sentence of another speaker, and rather an answer than a question", () => {
    expect(markedIn(TALK, "Who is the garden meant for?", true)).toBe("The garden is meant for everyone who comes with respect.");
    expect(markedIn("Guest: The garden is meant for everyone who comes.", "garden", true)).toBeNull();
  });

  it("knows a word in both languages, in other forms and without accents", () => {
    expect(markedIn("Rain falls on every field. A gṛhastha feeds his guests before himself.", "What does a householder do?"))
      .toBe("A gṛhastha feeds his guests before himself.");
    expect(markedIn("Rain falls on every field. One should go on planting trees near the road.", "Why plant a tree?"))
      .toBe("One should go on planting trees near the road.");
    expect(markedIn("Rain falls on every field. Everybody knows that Kṛṣṇa protects the cows.", "Krishna")).toContain("Kṛṣṇa");
  });

  it("does not mark what others think, an announcement, or anything at all without a reason", () => {
    expect(markedIn(
      "Some philosophers think that the garden is only a dream of the mind. The garden is real because the Lord made it.",
      "Is the garden real or a dream?",
    )).toBe("The garden is real because the Lord made it.");
    expect(markedIn("Now the garden of the king is described. The garden of the king has seven gates of gold.", "garden of the king"))
      .toBe("The garden of the king has seven gates of gold.");
    expect(markedIn("Rain falls on every field.", "garden")).toBeNull();
    expect(markedIn(COMMENTARY, "who is he")).toBeNull();
    expect(print({ text: COMMENTARY })).not.toContain("<mark");
  });

  it("does not end a sentence at a short form", () => {
    expect(markedIn("Dr. Patel, of house No. 5, planted the garden near the river. Rain fell.", "garden"))
      .toBe("Dr. Patel, of house No. 5, planted the garden near the river.");
  });
});

describe("a long passage", () => {
  const filler = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} tells about the rain that falls on every field near the wide river.`);
  const text = [filler.slice(0, 20).join(" "), COMMENTARY, filler.slice(20).join(" ")].join("\n\n");

  it("opens with whole sentences from the closest line on, in the form of the whole", () => {
    expect(isLong(text)).toBe(true);
    expect(isLong("x".repeat(FOLD_CUTOFF_CHARS))).toBe(false);
    const folded = plain(print({ text, folded: true, queryTerms: ["village", "garden"] }).replace(/<\/p>|<\/span>/g, " ")).trim();
    expect(folded.startsWith("The garden of the village")).toBe(true);
    // The verse that was begun keeps its translation and its source.
    expect(folded.endsWith("(Vana Purāṇa)")).toBe(true);
    expect(folded.length).toBeLessThan(600);
    expect(signs(text)).toContain(signs(folded));
  });

  it("opens with its beginning when no line is close", () => {
    const folded = plain(print({ text, folded: true, queryTerms: ["mountain"] }));
    expect(text.startsWith(folded)).toBe(true);
    expect(folded).toMatch(/\.$/);
  });

  it("is printed without the closing line of a chapter's purports", () => {
    expect(answerWords("The last words.\nThus end the Bhaktivedanta purports of the First Chapter.")).toBe("The last words.");
  });
});
