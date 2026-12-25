# AGENTS.md

Short repo-wide rules. Project detail lives in `CLAUDE.md`.

## Commands

```
npm ci              # locked install (npm — package-lock.json is the only lockfile)
npm run dev
npm run build
npm run lint
npm run typecheck   # tsc --noEmit
npm test            # vitest
npm run test:e2e    # Playwright, with fixed answers
SITE=<url> npm run verify:release   # a real deployment, real questions
```

CI (`.github/workflows/ci.yml`) runs all of these except the last. It
deliberately does not check the live library — that needs the real address and
key, and a check that skips itself reports green while proving nothing.

## The product rule

This is a high-faithfulness religious corpus search engine, not a chatbot.

**AI may arrange the evidence. Only the corpus supplies the teaching.**

AI may correct the spelling of a question, pick tags from the library's fixed
list, and order passages. AI must not generate the
doctrinal answer, write connective theological prose, manufacture or shorten
quotations, invent citations, speakers, recipients, places or dates, or turn a
recipient-specific letter into a universal instruction.

Every passage shown in full is read from the library a second time and compared
word for word (`app/lib/search-v2/verify.ts`). Do not weaken or bypass that gate.

## The integrity invariant

**A database error must never become an empty result.**

In July 2026 every search function of the old database was dropped. Its client
*resolved* rather than rejected on an error, so `data || []` yielded `[]`, and
total infrastructure failure was served to devotees as "no passages found".

Therefore, in any code that asks the library:

- Never destructure `{ data }` without handling `error`. Use `rpcOrThrow` from
  `app/lib/search-v2/rpc.ts`, through the typed functions in `library.ts`.
- A caller that can go on without an answer catches the error and records it in
  the `DegradationLog`; the page then says what was missing.
- "No passages found" may only be shown after a search actually completed.
- Error bodies crossing the network carry a stable code and a request id, never
  a message, SQL, arguments or a stack.

## Database

- The website may ask only the functions in `database/website-functions.sql`.
  They are read-only, `SECURITY DEFINER` with a fixed `search_path`, owned by a
  role that cannot log in, and granted to the service's login alone.
- That file is loaded on the server by hand. Change it there and here together,
  and keep an old signature working until the old website is gone.
- No corpus, index or embedding change belongs in this repository.

## What is kept

- A number of visits per day, the questions and their exact answers go to a database of their own, never into
  the library (`server/visits`, "The visit book" in `CLAUDE.md`).
- Handing them over never slows a search and never breaks one.
- Nothing about who asked: no name, internet address, country, device, clicks or
  mark, and nothing that ties two questions together (the owner, 25 December 2026).
  Whoever keeps something more asks the owner first and changes `/privacy` with it.
- No stored question or answer belongs in this repository, not even as a test.

## Secrets

This repository is public. No key, no address of the library, no server name and
no book texts in it, in tests and commit messages included. `LIBRARY_API_URL` and
`LIBRARY_API_KEY` live in Vercel's settings and have no fallback: a missing one
raises a typed error. Never expose a key to the browser or prefix it
`NEXT_PUBLIC_`. Never print `.env` contents; verify presence, not values.
