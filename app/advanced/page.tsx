/**
 * advanced/page.tsx — Advanced: the previous ācāryas' books (dynamic)
 *
 * Thin server shell: reads the question and the filters from the address and
 * hands them to the page, which searches. Without a question there is nothing to
 * show, so it goes home. Never indexed, like every result page.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdvancedPage from "../components/cinematic/20-advanced-page";
import { readFilterChoice } from "../lib/33-advanced-address";
import { FILTER_GROUPS } from "../lib/types/02-advanced";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Advanced — Ask Śrīla Prabhupāda",
  description: "The previous ācāryas' own books in English translation, every passage with its writer and translator.",
  robots: { index: false, follow: false },
};

export default async function Advanced({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const given = await searchParams;
  const q = String([given.q].flat()[0] ?? "").trim();
  if (!q) redirect("/");
  const params = new URLSearchParams(
    FILTER_GROUPS.flatMap((group) => [given[group] ?? []].flat().map((id): [string, string] => [group, id])),
  );
  const one = given.one === "1";
  // A new question is a new page; a changed filter is not.
  return <AdvancedPage key={`${q} ${one}`} q={q} one={one} initialChoice={readFilterChoice(params)} />;
}
