/**
 * 10-acharya-dig-deeper.tsx — Dig Deeper in the books of the previous ācāryas
 *
 * Takes the place of "Show 20 more" (the owner, 25 December 2026). The best
 * passages stand on the page itself; all others wait here, with filters for the
 * ācārya, the scripture down to its chapter, the book, the kind and the
 * translator. The screen is the same as Śrīla Prabhupāda's
 * (03-cinematic-dig-deeper.tsx), in the ācāryas' own colours.
 *
 * These filters sort what was found. The filters on the page before search inside
 * the chosen books; the line under the filters says so.
 */
"use client";

import { useMemo } from "react";
import AcharyaCard from "./06-acharya-card";
import { DigDeeperCard, DigDeeperScreen } from "./03-cinematic-dig-deeper";
import BeforeYouFollow, { YourGuru } from "./12-before-you-follow";
import { acharyaSide } from "@/app/lib/49-acharya-shelf";
import { optionsOf, type ShelfChoice } from "@/app/lib/48-shelf-filters";
import type { AdvancedPassage, AdvancedResults } from "@/app/lib/types/02-advanced";

/** The page itself shows so many; the others are in Dig Deeper. */
export const CARDS_ON_THE_PAGE = 20;
/** The card leads straight to so many of the ācāryas, those with the most passages. */
const WAYS = 3;

export function AcharyaDigDeeperCard({ answer, onOpen }: { answer: AdvancedResults; onOpen: (choice?: ShelfChoice) => void }) {
  const others = answer.passages.slice(CARDS_ON_THE_PAGE);
  const people = optionsOf(others, acharyaSide(answer.filters).facets[0]);
  return (
    <DigDeeperCard
      total={others.length}
      sub="Filter them by ācārya, scripture and chapter, or book, so you can go straight to what you want."
      ways={people.length > 1 ? people.slice(0, WAYS).map(({ key, name }) => ({ name, choice: { by: [key] } })) : []}
      onOpen={onOpen}
    />
  );
}

export default function AcharyaDigDeeper({ q, answer, initialChoice, onBack }: {
  q: string;
  answer: AdvancedResults;
  initialChoice?: ShelfChoice;
  onBack: () => void;
}) {
  const { list, inAnswer, side } = useMemo(() => ({
    list: answer.passages.slice(CARDS_ON_THE_PAGE),
    inAnswer: answer.passages.slice(0, CARDS_ON_THE_PAGE),
    side: acharyaSide(answer.filters),
  }), [answer]);
  return (
    <DigDeeperScreen<AdvancedPassage>
      q={q}
      whose="Previous ācāryas"
      className="asp-adv-page"
      list={list}
      inAnswer={inAnswer}
      facets={side.facets}
      bookOrder={side.bookOrder}
      initialChoice={initialChoice}
      row={(passage) => <AcharyaCard p={passage} queryTerms={answer.queryTerms} />}
      hint="These filters sort what this search found. To search a whole book, choose it in the filters above the passages, on the page before."
      foot={(
        <BeforeYouFollow side="acharyas" className="asp-dig-foot">
          These passages come from translations. Read each one in full in the book, and speak with your <YourGuru /> before you follow it.
        </BeforeYouFollow>
      )}
      back={{ long: "Back to the passages", short: "Passages" }}
      onBack={onBack}
    />
  );
}
