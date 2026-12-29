## CLAUDE.md

Instructions for Claude Code

### Current state — 26 December 2026

The website reads from the library's own PostgreSQL database (Hostinger, Germany)
through one small read-only service. Supabase is gone from the code: no client, no
migrations, no thumbs votes. The questions, their exact answers and a plain count of visits are
kept in a database of their own, apart from the books (see "The visit book"). Reports in `docs/` that
describe Supabase are history; see `docs/README.md`.

Project: Ask Śrīla Prabhupāda

Next.js 16 App Router project. The only app/ folder is the Next.js App Router directory. Run `npm install` then `npm run dev` to start at localhost:3000.

### Commands

```
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
npm test                               # vitest; no database, no provider keys
npm run test:e2e                       # Playwright; every search is a fixture
SITE=<url> npm run verify:release      # asks a real deployment real questions
```

### Tech Stack

Next.js 16 (App Router, Turbopack), TypeScript strict, PostgreSQL 17 with pgvector and word search on our own server, Tailwind CSS 4, Framer Motion, vitest, Playwright. The library: 231 books, talks and letters, 344,389 searchable pieces, about 187,000 of them Śrīla Prabhupāda's own words. Image processing: sharp plus bundled `heic-decode` JavaScript/WebAssembly for HEIC/HEVC → JPEG. Fonts: Cormorant Garamond, DM Sans, Noto Serif Devanagari.

### Environment Variables (in .env.local, and in Vercel)

```
LIBRARY_API_URL=<https address of the library service>   # server only
LIBRARY_API_KEY=<its secret key>                          # server only
VOYAGE_API_KEY=<voyage ai key>             # question embeddings (voyage-context-4, 1024-dim)
GEMINI_API_KEY=<google ai studio key>      # spelling and tags; where one question of a message ends
COHERE_API_KEY=<cohere key>                # reranking (rerank-v5.0-fast)
GEMINI_QUERY_PLANNER_MODEL=gemini-3.1-flash-lite   # optional; this is the default
NEXT_PUBLIC_SITE_URL=<canonical origin>       # optional; set after attaching the custom domain
```

Never print a value, never prefix a key with `NEXT_PUBLIC_`, never write the
library's address into this public repository. A changed value reaches a
deployment only after a new deployment.

No environment variable selects a search engine or a search mode. There is one
pipeline; nothing switches it.

### Tech Stack (AI)

Voyage AI (voyage-context-4, the model the library's own pieces were embedded
with; questions use input_type "query"), Google Gemini (corrects the question's
spelling and picks tags from the library's fixed list; a second, cheaper model finds where one question of a message ends and the next begins; nothing else), Cohere
Rerank v5.0 Fast (orders passages against the visitor's own question). No model
writes a word a devotee reads.

### Design Direction

The whole website is light (the owner, 25 December 2026): morning ivory, soft gold and lavender, gentle gradients, clean spacing, rounded corners, subtle shadows, and elegant typography. The overall feel is spiritual, warm, clean, and modern. The dark look exists only behind the moon button in the header ("Warm Evening", `.dark`, kept in localStorage `theme`); the device's own dark setting does not switch it on. All ambient animation is gated behind prefers-reduced-motion.

Cinematic redesign (2026-11, docs/redesign/): every screen opens on a scene with the in-flow header — face medallion (natural colours by day, gold in the evening), gold divider, "Ask / Śrīla Prabhupāda" logotype — and paper sections below. A scene takes its ground, type and lines from the `--asp-scene-…` values at the top of `app/redesign.css` (ivory in `:root`, #16120c in `.dark`; the class name `.asp-dark` now only means "a scene"). Shared styles and keyframes live in `app/redesign.css`, the Ask page's own in `app/ask-home.css`, the verse page's in `app/verse.css`. Large screens (from 1800 px) enlarge the whole page with `--asp-zoom`. Rules: animate only transform and opacity, never a CSS filter; grain is the PNG tile `public/images/redesign/grain.png`; no `overflow:hidden` around moving text; everything stops under reduced motion; phone layout below 768 px, desktop/iPad from 768 px. There is no audio anywhere on the site. The faces, the filters, the ācārya cards and the answer page's All/Books/Talks/Letters are styled in `app/advanced.css`, which takes every surface and text colour from shared values (`--asp-paper`, `--asp-card`, `--asp-scene…`). **Faces** (the owner, 25 December 2026, in place of a wide tab): his round photograph and three ācāryas' pictures under the question, with the two names; no word "Advanced", no numbers, no box, so the answer starts on a phone's first screen. A press fades gold light into lavender with the browser's own page transition; both pages begin alike, so nothing moves (`tests/e2e/advanced.spec.ts`). Once the faces are scrolled away, a bubble in the corner shows the other side's pictures and name and leads there, on both pages (the owner, 26 December 2026: "they don't have to keep scrolling to the top"); it lives in `18-books-tab.tsx`, so nothing else that is fixed belongs at the bottom right. The doorway shows every time somebody arrives at "/" (the owner, 25 December 2026; before that once a day), decided before paint into `<html data-door>`; every internal link home carries `?entrance=0`, which skips it. **Nothing in the doorway moves**: it animates opacity and nothing else, its words wait for their fonts, and a photograph takes its turn only when it is loaded (`tests/doorway.test.ts`). **It is there at once** (the owner, 25 December 2026: it "takes too much time to load"): a small script in the layout (`DOORWAY_ARRIVAL_SCRIPT`) asks for the first photograph and the letters before the page's own scripts run, and the fades of the arrival stay under 0.8 s; only the photographs that follow melt slowly. A new photograph every five seconds; a verse stands while two to four of them pass. **His whole head is seen on every screen, above the words**: each photograph states its shape and where his head is (`37-doorway-photos.ts`), and `.asp-ph-fit` in `app/redesign.css` works out its size and place from that and from the screen; a new photograph needs its own measured numbers. **The whole first screen of the Ask page stands on every device without scrolling**, the search box above all: its sizes come from the visible height (`--hero-h` in `app/ask-home.css`), so nothing there gets a fixed height. **The doorway has as few full-screen layers as possible** (29 December 2026): Chrome on Android gives a page 256 MB for its layers and leaves out what does not fit, so the owner's sharp tablet showed photographs cut off with a hard edge. Whatever fades by itself, and whatever lies over it, is one more layer of about 20 MB; `tests/e2e/doorway-memory.spec.ts` counts them. `tests/e2e/fixtures/screens.ts` lists the screens both are measured on (`first-screen.spec.ts`, `doorway.spec.ts`). His Journey, Features and How it works are hidden: 307 to `/` in next.config.ts, out of the sitemap, files kept.

### Search pipeline (app/api/search/route.ts)

**ONE ENGINE, ONE ROAD.** No flag, environment variable, `mode=` parameter or question classifier selects another one. A `mode=` in an old link is ignored.

GET `/api/search?q=…` (JSON) or `?stream=1` (SSE: `stage` events understood → searching → reranking → verifying → weaving, then `result`, then `done`). `route.ts` is the request boundary only. The website itself keeps no cache, and its log holds one line of numbers per search, without the question. The question and the exact answers go to the visit book after the visitor has everything (see "The visit book"). The last eight answers stay in the visitor's own browser tab (sessionStorage) and go when the tab closes.

**ONE QUESTION, ONE SEARCH** (the owner, 25 December 2026: "It should happen in one shot"). The page asks `?both=1&stream=1` once and gets both answers through one stream: `result` (Śrīla Prabhupāda's words) and `acharyas` (the previous ācāryas'; `acharyas_failure` if only that search failed). `app/lib/38-answer-store.ts` keeps them for the tab, a degraded answer too, so going to Advanced and back, or a phone that loads the page anew, never searches again. **The Searching screen shows for a new question only, never on Advanced.** The search starts when the question is sent, before the next page is there; `?warm=1` (204, asks no paid service) wakes the server up when somebody is about to ask.

The stages live in `app/lib/search-v2/`, joined in `pipeline.ts`. Every number is in `config.ts`.

1. **Search, all at once** (`retrieval.ts`). The visitor's own words start immediately: by meaning (the question's vector) and by words (the library knows ~169,000 spellings, so Krishna, Krsna and Kṛṣṇa are one word). Beside them the language model (`understand.ts`, 2.5 s at most, asked a second time after 1 s of silence) corrects the spelling and picks up to 5 Understanding and 5 Practice tags, only from the library's list of 791, each checked against that list in code. What it returns adds a second reading of the question and a search by topic (`search_tags`). This help has until 2.8 s after the start (`helpUntilMs`), and always 0.8 s of its own; what is later is left out and named. Tags only add passages; they never hide one. Without the model the search goes on. For the second shelf the understanding and the question's vectors are used again (`together.ts`).
2. **A written reference** ("BG 2.13", "Cc. Madhya 8.128", `reference.ts`) is looked up beside the searches and stands first whatever the ranking says. An input that is nothing but a reference skips the language model.
3. **Join** (`fusion.ts`): one weighted reciprocal-rank pass, K = 60. The visitor's own words weigh most; what several searches find rises.
4. **Read and judge**: the best 150 are read in full, fragments under 60 characters and real duplicates are dropped (`dedup.ts`), and ONE Cohere call orders the whole pool against the visitor's own question (`rerank.ts`).
5. **Choose** (`select.ts`): the first 20 stand on the page, every other passage waits in Dig Deeper in the same order, with all of its words. One verse makes one card. A letter without a receiver or a date is left out, because unframed it reads as a rule for everyone.
6. **Check** (`verify.ts`): every passage, those of Dig Deeper too, is read a second time, paragraph by paragraph, and compared word for word. A passage that differs is dropped and counted in `droppedBlocks`. That alone does not make the answer `degraded`: nothing of the search failed, and asking again changes nothing.

**Several questions in one message** (the owner, 26 December 2026: each gets its own answer, split by "the old cheapest and best model of Gemini"). Beside everything else, `split.ts` asks `gemini-2.5-flash-lite` (`SPLIT_MODEL`; a short request of its own, 1.5 s at most) for the questions of the message. It splits and does nothing else: tested on 100 messages it did that best, but picked topics worse than the model of `understand.ts`. Code checks the list (`acceptParts`): the words shown are cut out of the visitor's message; the completed form ("them" → "my rounds") is only searched and never shown. A choice, a comparison, the same thing asked twice, one personal situation or grief, and every doubt stay ONE question; so does the message when the splitter is late or absent. When there are several, the search of the whole message is dropped, and each question runs the whole road by itself on both shelves (`several.ts`, `together.ts`): own understanding, own vectors, own Cohere call over 100 passages. Four are answered (`questionsAnswered`), further ones are offered as the next question. The answer is then `{ query, several, later }` (`SeveralAnswers`), and the store knows each part as if it had been asked alone. `&one=1` answers the message as one question. **On the page** (the owner: "click each sub question, that answer comes first and then he can unclick, it will go back"): the list of questions first (`results/11-question-list.tsx`), a press opens one answer (`&part=2` in the address, `06-use-open-question.ts`), a second press, "Back to your questions" or the phone's Back closes it. Filters on Advanced belong to the open question. The visit book gets one entry for each question, and never learns that they came together.

**Whose words.** The default search asks for the shelf `prabhupada`: only pieces in which Śrīla Prabhupāda himself writes or speaks. Purports by his disciples (from SB 10.14 on) are not in it; a verse opened by its reference names its real writer. In talks, a paragraph spoken by someone else carries that person's name, and an uncertain speaker is called uncertain. Nothing unlabelled is ever assumed to be his. The previous ācāryas are the separate shelf `acharyas`; the two are never mixed in one search. The one place where both stand in one list is "Everything" in Dig Deeper, and there every passage carries the name and the face of the one who speaks.

**Advanced: the previous ācāryas' books.** `/api/search?shelf=acharyas&q=…` runs the same road on the other shelf; `by=`, `book=`, `scripture=` and `kind=` (ids, each as often as wanted) are its filters. Only the exact word `acharyas` opens it. `advanced.ts` keeps the search to a list of SOURCES (`"book id|kind of text|writer"`, the argument `only_from`), so filters work inside the search and never on its leftovers; the main search never sends `only_from`. `acharyas.ts` decides whose words a text holds, in one place: a commentary belongs to its commentator, a translated verse to the book's author, never to the translator; scripture inside a commentary's edition and introductions nobody signed are left out; "Writer not named" is said plainly; two books whose verse and commentary stand in one text (Kṛṣṇa-karṇāmṛta, Manaḥ-śikṣā) say so on every card. The sorting into kinds and scriptures is a table there, made by hand. A verse named in the question brings its commentaries first (`find_commentaries`). The parts found of one commentary make one card. The list of books (`read_shelf`, about a second) is kept for an hour. Without a filter it is not asked by itself: its passages come with the answer (`both=1`, above), so pressing Advanced shows them at once. Every question therefore costs two Cohere calls, but one understanding and one set of vectors.

**Dig Deeper, one window for both sides** (the owner, 26 December 2026: "universal for both Srila Prabhupada and Previous Acharyas", "like a popup window", "Keep the filters at the top. All passages must be visible", "I want the same paragraph which you show you top 20", "not complete whole text. Just like how you showed in the 20 passages"). Twenty passages stand on each page. `results/03-dig-deeper.tsx` lies over the page at `#dig-deeper` and holds every passage of the search, the best twenty included, each as the same card as on the page (`13-passage-card.tsx`, `06-acharya-card.tsx`): a long one folded in the same way, "Read in full" opens it in place. In the bar, which never scrolls away: Everything, Śrīla Prabhupāda or the previous ācāryas (it opens on the side of the page), and the filters of that choice; each side keeps its own ticks. Closing it (✕, Escape, Back, a press beside it) leaves the reader at the same place of the answer. Nothing in it asks the server; only a side whose search failed is asked for again, when somebody wants to see it (`07-use-other-side.ts`). `48-shelf-filters.ts` holds the rules of all filters (a filter is a list of paths from broad to fine, such as book › canto › chapter; ticks of one filter are joined with "or", two filters with "and"; the number behind an option counts what the other filters leave; an option with nothing behind it goes grey and never moves; a filter that offers no choice is left out). `31-dig-deeper.ts` lists his (kind, with the subject of a lecture and the receiver of a letter inside it; book to chapter; year; place), `49-acharya-shelf.ts` theirs (ācārya, scripture to chapter, book, kind), `50-one-shelf.ts` those of Everything (writer, scripture to chapter, kind) and the order: both sides were judged by the same reranker against the same question, so their scores are compared; without scores two lists stand there, his first. There is no filter by speaker or by topic (an earlier decision of the owner). An answer kept before 26 December 2026 still opens: it has only the first lines of what did not stand on the page. **Quick with 300 cards**: five cards stand at once and the others follow in small steps; the look (`app/dig-deeper.css`) must not use `:has()` on a card, which made every step slower than the one before. `tests/e2e/dig-deeper.spec.ts` holds the window, `tests/dig-deeper.test.ts` the rules.

**Failure discipline.** A search that fails is never "no teachings found". If one of the searches is missing, the answer says which one in `degradedSources`, with a short code for the cause (`embedding_key_missing`, `embedding_http_401`, a database code), never a message. If none could be made, the visitor gets an honest 503 with a request id.

**How an answer is set for reading** (the owner, 25 December 2026: beautiful and structured, and not one word changed). `results/08-reading-text.tsx` prints the words of every passage, on the answer, on Advanced, on `/review` and in the purports and commentaries of a verse. `45-reading-form.ts` says which words stand together, as positions in the stored text: a verse in its own lines (as stored, or by its metre), its translation and its book under it, a cut sentence whole again, a speaker's name. Each passage is checked before it is printed (`keepsEveryWord`); if a word were missing, its plain paragraphs are printed instead. The text in the answer itself is never altered: Copy, `verify.ts` and the visit book need it as stored. A sentence is joined only inside one speaker's or writer's paragraph, never over "…" or a gap. The ācāryas' books are printed with `linesKept`: since their paragraphs were repaired in the library, their line ends are those of the printed page, so the metre divides only a whole verse that stands in one line, and paragraphs are joined only where an English sentence goes on in the second (a speaker of a Sanskrit play also begins with a small letter). The number at the start of a line is printed: it is the number of a verse or of a point in a list. **The marked line** (`47-closest-line.ts`) is the sentence closest to the question, found by plain rules in the browser: shared words (rare ones count more, "gṛhastha" is "householder"), never somebody else's words in a talk, rather an answer than a question, and no mark when nothing fits. The look is in `app/reading.css`. `tests/reading-text.test.ts` holds all of this.

**Before a passage is followed** (the owner, 26 December 2026: "This platform is only to give you direction. But you must discuss with your Diksha Guru and/or Shiksha Guru to implement this in your life."). A search shows single passages without what stands around them. So the short notes (under the question, at the end of both pages, at the foot of Dig Deeper) ask the visitor to read in full and to speak with the dīkṣā-guru or śikṣā-guru, and "Why this matters" opens a window that says why (`results/12-before-you-follow.tsx`). It never opens by itself. Its two sentences of Śrīla Prabhupāda (BG 4.34 and CC Ādi 1.47, purports) were copied from the library; none is ever changed or added from memory. On a computer all of it is seen without scrolling, and "I understand" always is (`tests/e2e/before-you-follow.spec.ts`).

**How this search went.** Every answer carries `report` (`search-v2/report.ts`): each step, its time, how much it found, and the short code when it is missing. The page says it in plain words in one closed line under the answer (`39-search-report.ts`, `results/07-search-report.tsx`), with a button that copies it. `report.ranking` tells which model ordered the passages and what Cohere says it bills for it (in the copied text too), so the real cost of a question can be read from any answer. When only the help is missing (topics, corrected spelling), the visitor's own words were searched in full, so no yellow box appears; that line tells it.

### The library (database)

The database listens to nobody but its own server. In front of it stands a small service: `POST <LIBRARY_API_URL>/<function>` with named arguments, always a JSON array back. Its login may run the functions in `database/website-functions.sql` and nothing else; it cannot read a table and cannot write. `app/lib/01-library-door.ts` is the only client, `app/lib/search-v2/library.ts` the typed list of functions. Its limits: 10 s per question, 20 requests per second from one sender, 256 kB per request.

To change a function: edit `database/website-functions.sql`, have it loaded on the server (it replaces only its own functions), then deploy the website. Keep an old signature working until the old website is gone.

### The visit book (the count, the questions, the exact answers)

The owner, 25 December 2026: keep the questions and the answers exactly as they were seen, to review them; and "I just need visitor count. Not who and not even name or IP address. Just question and answers." They live in a database of their own (`visits`) behind a small service of their own (`server/visits`: README, setup, check); its login has no rights in the library, and the library's none here. The website reaches it at `<LIBRARY_API_URL>/visits/` with the same key; no new setting.

- **What is told.** `/api/search` hands over the question, its corrected spelling, topics and filters, and each answer as the very JSON that was sent (`42-keep-answers.ts`). When somebody arrives, the page sends one empty message to `/api/visit` (`41-tell.ts`), and one is added to the day's number. Moving inside the site, a reload and the Back button do not count. Somebody who comes twice counts twice: counting people once would need their address or a cookie.
- **Never in the way.** Everything is handed over after the response (`40-visits.ts`, `after()`), and a visit book that is slow, broken or not there changes nothing for a visitor.
- **Never kept, and never handed over:** anything about who asked. No name, internet address, country, device, cookie, page or click, and nothing that would show that two questions came from one person. A test holds the exact list of fields (`tests/visits.test.ts`). `mayKeep` in `40-visits.ts` keeps nothing of robots and scripts, or after the button on `/privacy`. Every other question is kept (the owner, 25 December 2026: "store all data of question and answers"), also from a browser that says "do not track": nobody is followed, and `/privacy` says so.
- **Told to visitors**, in the owner's words and short (25 December 2026: "we mention that I am saving questions and answers … for developing this further"): a line under the question box, `/privacy`, a link in the footer. Whoever keeps something more changes `/privacy` in the same commit. Kept for 12 months (`KEPT_MONTHS` in `44-privacy.ts`, `VISITS_KEEP_MONTHS` on the server: change both).
- **`/review`** is the owner's private page: numbers, the list of questions, each exact answer printed by the same components as on the site (`01-narrative-response.tsx`, `06-acharya-card.tsx`; an older answer they can no longer print shows its words), Good / Partly / Wrong, a note, "does not fit" on a passage, and an Excel file. The password is checked on our server; the browser holds a cookie no script can read.

### Asking by voice

**First record, then write** (the owner, 26 December 2026: "you record it, then process it"). The visitor presses the microphone, speaks, and presses "I have finished" (`app/hooks/01-use-voice-question.ts`); after 30 seconds the recording ends by itself. Nothing on the page decides that somebody has finished or that nothing was said: two earlier versions measured the loudness for that, and on the owner's phone and laptop they threw questions away. The seconds, the name of the microphone and bars that move with the voice show that it works; the bars are only something to look at. The microphone is asked for without echo cancellation and noise suppression (this site plays no sound, and on some devices they make a voice very quiet); after a recording without words, the next one leaves these settings to the browser. The finished recording is opened in the browser, brought to an even loudness, freed of the quiet around it (`madeReady` in `32-voice-question.ts`), and sent as WAV to `/api/listen`, which passes it to `<LIBRARY_API_URL>/listen` (`server/listen`, our own server); a browser that cannot open its own recording sends it as it is. The text is shown in the box and never searched at once, so a wrong name can be corrected. Nothing is kept or logged. When no words came out, the visitor can play the recording, and one small line says how long and how loud it was and from which microphone, so a picture of the screen tells where to look. The listener writes one question at a time and lets two wait; when it is busy (503) the page asks again twice by itself. The browser's own listener is used only where nothing can be recorded, or after ours did not answer (502). `tests/e2e/voice.spec.ts` plays all of this with a made-up microphone.

### File Structure

Every file has a doc comment at the top explaining its purpose. Files are numbered (01-, 02-) within each folder for clear ordering. Components under `components/landing/`, `components/lockscreen/`, `components/overlays/`, `components/feedback/`, and `components/search/01-04` are a retained earlier design generation (unmounted; the live UI is the `cinematic/` family + `results/` renderers). In `cinematic/`, `01-cinematic-home.tsx` (the previous home with Moments, manifesto, 1965 teaser, sample voices) and `05/06/07` (His Journey, Features, How it works) are kept for later but not shown.

```
/
├── app/
│   ├── api/
│   │   ├── health/route.ts            (can this deployment actually serve a search?)
│   │   ├── lockscreen-images/
│   │   │   ├── route.ts               (image list endpoint)
│   │   │   └── heic/route.ts          (HEIC/HEVC + mismatch normalization to JPEG)
│   │   ├── search/route.ts            (request boundary only: check → pipeline → JSON or SSE)
│   │   ├── listen/route.ts            (a spoken question → text, through our own listener; keeps nothing)
│   │   ├── visit/route.ts             (counts one visit and learns nothing else; always 204)
│   │   ├── review/route.ts            (the one address of the review page: sign-in and passing on)
│   │   └── verse/route.ts             (single verse by id, or by textual cross-reference)
│   ├── components/
│   │   ├── cinematic/                 # THE LIVE UI FAMILY
│   │   │   ├── 01-cinematic-home.tsx  (RETAINED, unmounted: the previous home — Moments, manifesto, 1965 teaser, sample voices)
│   │   │   ├── 04-use-cinematic-reveal.ts (scroll reveals + 1.5s failsafe; journey rail fill)
│   │   │   ├── 05-journey-page.tsx · 06-features-page.tsx · 07-how-it-works-page.tsx (RETAINED; their routes redirect home for now)
│   │   │   ├── 09-search-experience.tsx (SSE orchestrator: Searching → Answer → Dig Deeper)
│   │   │   ├── 10-search-loader.tsx   (Searching screen, for a new question only: the question, a sunrise that rises with the real SSE stages, one word, Cancel)
│   │   │   ├── 11-site-header.tsx     (in-flow header: logo left, a screen-specific control right; no nav)
│   │   │   ├── 12-site-footer.tsx     (four links: Support the seva · Send feedback · GitHub · Privacy)
│   │   │   ├── 13-site-modals.tsx     (provider: seva modal with India/International toggle + one Bug/Idea/General feedback form, mailto submit)
│   │   │   ├── 14-photo-slot.tsx      (path-addressed photo slot: placeholder until the exact file exists; useImageAvailable for bg swaps)
│   │   │   ├── 15-brand.tsx           (logo: face medallion, divider, foil logotype)
│   │   │   ├── 16-doorway.tsx         (doorway: photographs that stand still and melt from one to the next, each with its verse; on every arrival)
│   │   │   ├── 17-self-typing.tsx     (self-typing questions from public/data/self-typing-questions.json; CSS delays, 2 state changes per question)
│   │   │   ├── 18-books-tab.tsx       ("Faces" under the question: Śrīla Prabhupāda | the previous ācāryas, the soft change between them, and the bubble that stays while they are scrolled away; picture credits)
│   │   │   ├── 19-ask-home.tsx        (home: doorway, his photograph in an arch, question box with Enter/Ask/microphone, then 24, 25 and the trust cards)
│   │   │   ├── 20-advanced-page.tsx   (Advanced: the same question in the ācāryas' books; question and filters stand in the address; never shows the Searching screen)
│   │   │   ├── 21-advanced-filters.tsx (Ācārya, Book, Scripture, Kind; one Filters button on the phone; one search when the panel closes)
│   │   │   ├── 22-pop-up.tsx          (the shared window, the browser's own <dialog>, also one inside another; the ten example questions, which only fill the box)
│   │   │   ├── 23-voice-window.tsx    (the microphone window over 01-use-voice-question)
│   │   │   ├── 24-library-part.tsx    ("What you are searching": two devotees, the true numbers counting up)
│   │   │   ├── 25-acharya-scene.tsx   (the river at sunrise, "Go and find out" → Advanced; all 167 books under their 29 writers: twelve lamps, then the others like the names at the end of a film; every name opens the same window with the list of the books)
│   │   │   ├── 26-river-drawing.tsx · 27-devotees-drawing.tsx · 28-count-up.tsx (drawings and the counting number)
│   │   │   ├── 29-header-search.tsx   ("Ask another question" in the header, on the answer and on a verse)
│   │   │   └── 30-books-sunrise.tsx   (the total of the ācāryas' books: a sun of 167 flames, one lit for each book counted)
│   │   ├── results/
│   │   │   ├── 01-narrative-response.tsx (the answer: prints results.passages first-to-last — lead card, label, words, citation bar; All/Books/Talks/Letters; the best 7 (phone 5) first, one button for the rest; Dig Deeper card, the way to Advanced, disclaimer)
│   │   │   ├── 02-incomplete-search-warning.tsx (the line that says which part of a search was missing)
│   │   │   ├── 03-dig-deeper.tsx      (Dig Deeper: the card at the end of both pages, and the one window for both sides)
│   │   │   ├── 04-citation-bar.tsx    (gold medal + number, "Read in full ↗" when there is a URL, Copy with reference)
│   │   │   ├── 05-search-failure.tsx  (a search that gave no answer, said honestly)
│   │   │   ├── 06-acharya-card.tsx    (one passage of a previous ācārya: writer, place, translator, words)
│   │   │   ├── 07-search-report.tsx   ("How this search went": one line under the answer, opened by whoever wants to know)
│   │   │   ├── 08-reading-text.tsx    (the words of a passage, set for reading: verses, translations, sources, the marked line)
│   │   │   ├── 09-shelf-filters.tsx   (the filters of Dig Deeper: a button for each, one panel open at a time)
│   │   │   ├── 11-question-list.tsx   (a message with several questions: the list, and the one that is open)
│   │   │   ├── 12-before-you-follow.tsx (the short notes and the window behind "Why this matters", for both sides)
│   │   │   └── 13-passage-card.tsx    (one passage of Śrīla Prabhupāda, on the page and in Dig Deeper)
│   │   ├── verse/
│   │   │   ├── 01-verse-view.tsx      (one verse: script, translation, word meanings, purport; swipe; a window for each reference)
│   │   │   └── 02-verse-acharyas.tsx  (server, streamed after the verse: the previous ācāryas on this verse)
│   │   ├── visits/01-visit-teller.tsx (in the layout: counts an arrival) · 02-privacy-choice.tsx (the button on /privacy)
│   │   ├── review/                    (the owner's page: 01 the page and its password, 02 bar chart, 03 numbers, 04 list, 05 one question with its exact answer)
│   │   ├── layout/03-theme-toggle.tsx (light/warm-evening toggle, used by the site header)
│   │   ├── search/05-search-progress.tsx
│   │   └── landing/ · lockscreen/ · overlays/ · feedback/ · search/01-04 (retained earlier generation, unmounted)
│   ├── lib/
│   │   ├── 01-library-door.ts         (the only client of the library service)
│   │   ├── 03-embed.ts                (Voyage embeddings of the question)
│   │   ├── 04-gemini.ts               (one plain request to Google Gemini; no package)
│   │   ├── 06-lockscreen-data.ts      (shared lock-screen types + dormant legacy data)
│   │   ├── 08-cohere-rerank.ts        (Cohere Rerank v5.0 Fast; v4.0 Pro only if Cohere refuses it)
│   │   ├── 09-purport-format.ts       (what is not printed: the closing line of a chapter's purports, broken spacing)
│   │   ├── 10-passage-fold.ts         (the words of a question; from which length a passage opens folded)
│   │   ├── 11-motion.ts               (shared Framer Motion tokens)
│   │   ├── 17-verbatim-validator.ts   (how two readings of a text are compared)
│   │   ├── 19-seva-config.ts          (donation rows per region; an empty value renders as "Add in project")
│   │   ├── 20-site.ts                 (canonical origin from NEXT_PUBLIC_SITE_URL)
│   │   ├── 21-transcript-attribution.ts (who spoke, and when that is not sure)
│   │   ├── 22-search-navigation.ts … 27 (search links, copied text, progress labels, loader model, photo deck)
│   │   ├── 29-doorway-decision.ts     (show the doorway or not, before paint; its first photograph and letters before everything else)
│   │   ├── 30-verse.ts                (one verse for the verse page and preview)
│   │   ├── 31-dig-deeper.ts           (Śrīla Prabhupāda's side of Dig Deeper: its filters and its order)
│   │   ├── 32-voice-question.ts       (asking by voice: the recording made ready, messages; no browser, no React)
│   │   ├── 33-advanced-address.ts     (the address of an Advanced page: question and filters, and back)
│   │   ├── 34-advanced-filters.ts     (the rules of the four filters, used by server and page)
│   │   ├── 35-ask-page.ts             (what the Ask page says: example questions, the ācāryas' books as counted in the library)
│   │   ├── 36-verse-commentaries.ts   (the ācāryas' commentaries on one verse, joined in reading order)
│   │   ├── 37-doorway-photos.ts       (the doorway's two photo sets: shape, where his head is, soft form, and the pace)
│   │   ├── 38-answer-store.ts         (asks once for both answers and keeps them for the tab)
│   │   ├── 39-search-report.ts        ("How this search went" in plain words)
│   │   ├── 40-visits.ts               (whether anything may be kept, and handing it to the visit book; server only)
│   │   ├── 41-tell.ts                 (counts an arrival once; browser only)
│   │   ├── 42-keep-answers.ts         (the question and its exact answers, on their way to the visit book)
│   │   ├── 43-review.ts               (the contract of the review page, numbers in words)
│   │   ├── 44-privacy.ts              (who is responsible, how long things are kept)
│   │   ├── 45-reading-form.ts         (which words of a passage stand together: verse, translation, source, speaker; positions only)
│   │   ├── 46-english-words.ts        (the common English words of the library, to tell English from Sanskrit)
│   │   ├── 47-closest-line.ts         (the line closest to the question, by plain rules)
│   │   ├── 48-shelf-filters.ts        (how the filters of Dig Deeper work together, for both sides)
│   │   ├── 49-acharya-shelf.ts        (the previous ācāryas' side of Dig Deeper: its filters and its order)
│   │   ├── 50-one-shelf.ts            (both sides of Dig Deeper in one list: who speaks, the filters of Everything, the order)
│   │   ├── search-v2/                 # THE SEARCH ENGINE — the only one
│   │   │   ├── pipeline.ts            (joins every stage)
│   │   │   ├── config.ts              (weights, pool sizes, budgets, model names)
│   │   │   ├── library.ts             (the library's functions, typed)
│   │   │   ├── reference.ts           (reads a written scripture reference)
│   │   │   ├── understand.ts          (spelling and tags, by a small language model)
│   │   │   ├── split.ts               (where one question of a message ends and the next begins)
│   │   │   ├── several.ts             (each question of a message searched by itself)
│   │   │   ├── ask-model.ts           (one request to a small language model, its JSON checked)
│   │   │   ├── together.ts            (what both shelves share: one understanding, one set of vectors)
│   │   │   ├── retrieval.ts           (the searches, all at once)
│   │   │   ├── fusion.ts · dedup.ts   (joins the lists; real duplicates only)
│   │   │   ├── rerank.ts              (ONE Cohere call over the whole pool)
│   │   │   ├── select.ts              (first 20 on the page, the rest to Dig Deeper; one card per verse)
│   │   │   ├── verify.ts              (reads every passage again and compares it)
│   │   │   ├── acharyas.ts            (the ācāryas' shelf: whose words, which book, which filters)
│   │   │   ├── advanced.ts            (the search in their books; one card for one commentary)
│   │   │   ├── passage.ts · adapt.ts  (labels, writers, speakers; the shape the page receives)
│   │   │   ├── report.ts              (the steps of one search with their times, for the page)
│   │   │   └── rpc.ts · errors.ts · within.ts (strict database boundary, typed errors, time limits and the second request)
│   │   ├── types/01-search.ts         (shared server↔client search contract + SSE stage events)
│   │   ├── types/02-advanced.ts       (the same for Advanced; the two contracts share no passage type)
│   │   └── server/01-lockscreen-images.ts (validated build-time photo discovery + normalization)
│   ├── hooks/                         (01 asking by voice; 02 what one page shows of the answer store, for both searches; 03 says when a part of the page is seen; 04 one question of the review page; 05 opens Dig Deeper and comes back to the same place; 06 which question of a message is open; 07 the other side's answer, for Dig Deeper)
│   ├── types/01-speech.d.ts           (Web Speech API types)
│   ├── verse/[...id]/page.tsx         (verse page, e.g. /verse/bg/2/13 — server-rendered)
│   ├── review/page.tsx                (the owner's private page; noindex) · privacy/page.tsx ("What we save")
│   ├── search/page.tsx                (dynamic: reads ?q server-side → SearchExperience; noindex)
│   ├── journey/page.tsx · features/page.tsx · how-it-works/page.tsx
│   ├── fonts/                        (the three fonts, open licence; a build asks no other server)
│   ├── globals.css                    (design tokens, light + warm-evening themes, motion-safe gating)
│   ├── advanced.css                   (the faces, the filters, the ācārya cards, and the answer page's tabs)
│   ├── reading.css                    (how a verse, its translation and the marked line look, by day and in Warm Evening)
│   ├── dig-deeper.css                 (the window of Dig Deeper and its card)
│   ├── redesign.css                   (the colours of both looks, shared styles + keyframes; reduced-motion block at the end)
│   ├── review.css · privacy.css       (only those two pages)
│   ├── ask-home.css · verse.css       (only the Ask page and the shared windows; only the page of a verse)
│   ├── manifest.ts · apple-icon.png   (app icons: gold face medallion on a dark rounded square)
│   ├── advanced/page.tsx              (dynamic: reads ?q and the filters; without a question it goes home; noindex)
│   ├── layout.tsx                     (root layout + fonts + JSON-LD + modals provider)
│   ├── page.tsx                       (home page)
│   ├── icon.svg                       (16 px tab icon: the gold book emblem)
│   ├── robots.ts                      (allow all; disallow /api/, /search and /advanced)
│   └── sitemap.ts                     (home only while the extra pages are hidden)
├── docs/screenshots/                  (release verification screenshots)
├── public/
│   ├── data/donate.json               (legacy; live seva rows come from app/lib/19-seva-config.ts)
│   ├── data/entrance-quotes.json      (doorway verse pool, 24 verses; add lines here, no code change)
│   ├── data/lineage.json              (RETAINED, not shown now: the 15 names the earlier Searching screen walked through)
│   ├── data/self-typing-questions.json (8 desktop + 8 phone questions that type themselves in the search box)
│   ├── icons/icon-192.png · icon-512.png (PWA icons)
│   ├── images/
│   │   ├── README.md                  (how automatic photo discovery and validation work)
│   │   ├── lockscreen/                (photos; auto-discovered by /api/lockscreen-images)
│   │   ├── redesign/                  (the redesign's photos and logo crops, WebP, plus grain.png; acharyas/ = the three round pictures of the ācāryas, free licences, credited on the page)
│   │   ├── journey/                   (path-addressed /journey chapter photos; exact filenames in its README)
│   │   ├── moments/                   (path-addressed landing Moments photos: moments-01.jpg … moments-04.jpg)
│   │   ├── ChatGPT Image Aug 10, 2026, 05_51_20 AM.png (untouched social-card source)
│   │   └── social-share-v2.jpg         (sub-300 KiB Open Graph/Twitter derivative)
│   └── videos/lockscreen/             (optional admin video upload)
├── server/listen/                      (the listener on our server: speech → text, names put right; README has the setup)
├── server/visits/                      (the visit book on our server: its database, its service, its check; README has the setup)
├── database/website-functions.sql     (the only questions the website may ask the library)
├── scripts/verify-release.mjs         (asks a real deployment real questions: SITE=<url>)
├── scripts/build-redesign-assets.py   (makes grain.png and the app icons once; outputs are committed)
├── tests/                             (vitest unit tests; tests/e2e = Playwright)
├── package.json · next.config.ts · tsconfig.json · vitest.config.ts · postcss.config.mjs
└── CLAUDE.md
```

### Admin Actions Required

- Upload Śrīla Prabhupāda photos to `public/images/lockscreen/`, commit, and redeploy. Valid photos are byte-checked and added to the intro automatically; no manifest edit is needed. Corrupt or unsupported files fail the build with the exact filename.
- Upload the /journey chapter photos and the landing Moments photos by their exact filenames per `public/images/journey/README.md` and `public/images/moments/README.md` (path-addressed slots — placeholders are replaced automatically on redeploy, no code change).
- Fill in the real account details in `app/lib/19-seva-config.ts` (India and international rows). Any row left empty shows "Add in project" with its Copy button disabled; a filled row turns solid and copyable on its own.
- Before the site opens to everyone: put the real name and address into `RESPONSIBLE` in `app/lib/44-privacy.ts` (shown on `/privacy`), and let a lawyer look at `/privacy`.
- Set the real inbox in `FEEDBACK_EMAIL` (`app/components/cinematic/13-site-modals.tsx`) — every form currently composes a mail to a placeholder address.
- Replace the labelled sample voices in `app/components/cinematic/01-cinematic-home.tsx` (VOICES array) with real quotes, and drop the "Sample — a real voice will appear here" lines.
- Add or edit entrance verses in `public/data/entrance-quotes.json` (bhāva/prema only; verify wording and citations against Vedabase before shipping).
- After attaching the custom domain in Vercel, set `NEXT_PUBLIC_SITE_URL=https://asksrilaprabhupada.com`.
