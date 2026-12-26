/**
 * verify-release.mjs — Does this deployment really answer from the library?
 *
 *   SITE=https://the-site.example npm run verify:release
 *
 * Asks the running website what a visitor would ask and checks the answers:
 * the library is reachable, a named verse stands first, every passage has a
 * label and a link, no words were dropped by the verbatim check, and no part of
 * the search is missing. Then the same for Advanced, the previous ācāryas'
 * books: a writer on every card, and filters that hold. It prints counts and times, never a key or an address.
 *
 * The site may need a few paid calls per question, so the list is short.
 */
const site = (process.env.SITE ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(site)) {
  console.error("Set SITE, for example: SITE=http://localhost:3000 npm run verify:release");
  process.exit(2);
}

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const get = (path) => fetch(`${site}${path}`, { signal: AbortSignal.timeout(65_000) });

async function answer(question, more = "") {
  const started = Date.now();
  const response = await get(`/api/search?q=${encodeURIComponent(question)}${more}`);
  const body = await response.json();
  return { status: response.status, body, ms: Date.now() - started };
}

/** `first`: the reference that must lead, when the question names one. */
const QUESTIONS = [
  { q: "BG 2.13", first: /^BG 2\.13\b/ },
  { q: "SB 1.2.6", first: /^SB 1\.2\.6\b/ },
  { q: "What is the soul?" },
  { q: "how to controll the mind when chanting" },
  { q: "krishna consciousness in family life" },
  { q: "bhav" },
];

const health = await get("/api/health");
check("the library is reachable", health.status === 200, `status ${health.status}`);

for (const { q, first } of QUESTIONS) {
  const { status, body, ms } = await answer(q);
  const passages = body.passages ?? [];
  check(`"${q}" is answered`, status === 200 && passages.length > 0,
    `${passages.length} in full, ${body.additionalCount ?? 0} more, ${ms} ms${body.code ? `, ${body.code}` : ""}`);
  if (body.report) console.log(`      ${body.report.steps.map((s) => `${s.step} ${s.state === "done" ? s.ms : s.reason ?? s.state}`).join(" · ")}`);
  if (status !== 200) continue;
  check(`"${q}" lost no part of the search`, !body.degraded && !body.rankingUnavailable,
    (body.degradedSources ?? []).map((s) => `${s.source} (${s.reason})`).join(", "));
  check(`"${q}" has only verified words`, body.droppedBlocks === 0, `${body.droppedBlocks} dropped`);
  check(`"${q}" says where each passage is from`, passages.every((p) => p.label && p.reference));
  check(`"${q}" links to Vedabase or prabhupadabooks.com`,
    passages.every((p) => !p.url || /^https:\/\/(www\.)?(vedabase\.io|prabhupadabooks\.com)\//.test(p.url)),
    `${passages.filter((p) => p.url).length} of ${passages.length} linked`);
  if (first) check(`"${q}" opens that verse first`, first.test(passages[0]?.reference ?? ""), passages[0]?.reference);
}

/** Advanced. `first`: who must lead; `only`: the one writer a filter leaves. */
const ADVANCED = [
  { q: "how to control the mind" },
  { q: "BG 2.13", first: / 2\.13$/ },
  { q: "what is pure devotion", filter: "&by=jiva-gosvami", only: "Śrīla Jīva Gosvāmī" },
];

for (const { q, first, filter = "", only } of ADVANCED) {
  const { status, body, ms } = await answer(q, `&shelf=acharyas${filter}`);
  const cards = body.passages ?? [];
  const name = `Advanced "${q}"${only ? ` (${only})` : ""}`;
  check(`${name} is answered`, status === 200 && cards.length > 0, `${cards.length} cards, ${ms} ms${body.code ? `, ${body.code}` : ""}`);
  if (status !== 200) continue;
  check(`${name} lost no part of the search`, !body.degraded && !body.rankingUnavailable,
    (body.degradedSources ?? []).map((s) => `${s.source} (${s.reason})`).join(", "));
  check(`${name} has only verified words`, body.droppedBlocks === 0, `${body.droppedBlocks} dropped`);
  check(`${name} names a writer and a place on every card`, cards.every((c) => c.acharya && c.place?.title));
  check(`${name} never prints Śrīla Prabhupāda's shelf`, cards.every((c) => !/Prabhupāda/.test(c.acharya)));
  if (first) check(`${name} opens a commentary on that verse first`, first.test(cards[0]?.place.after ?? ""), `${cards[0]?.acharya}, ${cards[0]?.place.title}`);
  if (only) check(`${name} keeps to the filter`, cards.every((c) => c.acharya === only));
}

const SEVERAL = "What is the soul? And how many rounds should I chant every day?";
const { body: message, ms: messageMs } = await answer(SEVERAL);
check("a message with two questions gets two answers",
  message.several?.length === 2 && message.several.every((part) => SEVERAL.includes(part.words) && part.answer?.passages.length > 0),
  `${(message.several ?? []).map((part) => `${part.words} ${part.answer?.passages.length ?? part.code}`).join(" · ")}, ${messageMs} ms`);

const stream = await (await get(`/api/search?q=${encodeURIComponent("What is the soul?")}&stream=1`)).text();
check("progress is streamed", ["event: stage", "event: result", "event: done"].every((e) => stream.includes(e)));

const verse = await get("/verse/bg/2/13");
check("a verse page opens", verse.status === 200, `status ${verse.status}`);

const missing = await get("/api/search");
check("an empty question is refused", missing.status === 400, `status ${missing.status}`);

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
