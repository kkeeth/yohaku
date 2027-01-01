# Handoff

Last updated: 2027-01-01

A note for whoever continues the work, human or assistant. It records where
things stand and what comes next. Update it at the end of a working session;
delete what is no longer true.

## Where things stand

| Module | Contract | Tests | Code |
|---|---|---|---|
| Router | Accepted | 106, all passing | `src/core/router.ts` |
| Request handling | Accepted | 159, all passing | `src/application/request-handling.ts` |
| Server rendering | not started | — | — |
| Hydration | not started | — | — |
| Vite plugin | not started | — | — |

- Decisions 0001–0022 are recorded in [`decisions/`](./decisions/).
- Every pull request against `main` gets an AI review
  ([0013](./decisions/0013-ai-review-on-pull-requests.md)). Its checklist is
  `.claude/review/checklist.md`.
- Tooling is pnpm, Vitest on Node, and TypeScript
  ([0014](./decisions/0014-tooling-pnpm-vitest-typescript.md)). Run
  `pnpm install`, then `pnpm test` and `pnpm typecheck`.
- The router tests, tooling and implementation were merged in pull
  request #5.

## Next step: the contract for server rendering

Server rendering is the adapter behind the `render` port of the
[request-handling contract](./contracts/request-handling.md): it turns a page
component, its `data` and its `actionData` into an HTML document with
`@riotjs/ssr`.

1. Discuss the decisions with the maintainer, then draft the contract.
2. Tests, then the implementation, each in its own pull request.

Start from the threats and questions that are waiting for it:

- what `@riotjs/ssr` escapes, and that it leaves `javascript:` in an `href`
  (T7 of the [threat model](./security.md)),
- layouts, and pages for 404 and 500
  ([open questions](./open-questions.md)).

Still to decide later:

- **Files to patterns.** Where the adapter lives that turns `pages/` into
  route patterns, and how `index` files map to their directory's path.
- **Where `loader` and `action` live.** Needed before the Vite plugin. Request
  handling does not depend on it, because it gets pages through a port.

## Loose ends

- **Project name.** The repository has been renamed to `yohaku`, but
  [0009](./decisions/0009-project-name.md) still says Proposed and the
  README says "provisional". Ask the maintainer whether the name is final.
  If it is: set 0009 to Accepted, drop "working title" and "provisional"
  from the README, and remove the "Name" entry from the open questions.
- **npm.** The package name `yohaku` was free on 2026-12-17. It has not been
  reserved.
- **Licence.** Not added yet. Presumably MIT.
- **Lint and format.** Not chosen.
- **Release notes.** Wanted from the first npm release onwards; details are
  in the open questions.
- **Router, possible follow-ups.** `matchRoute` parses every pattern on each
  call; pre-parse if it shows up in a profile. Whether P5 should reject
  reserved words such as `class` is an open question in the router contract.

## Working with the maintainer

- Design is discussed in Japanese; everything in the repository is English.
- Explain a term the first time it appears, with a small example. Terms that
  needed explaining so far: segment, percent-encoding, catch-all, optional
  segment, branded type, status 308, status 405, CSRF,
  open redirect.
- Give a recommendation with each question, and say which points are real
  decisions and which can simply follow the draft.
- Refer to a contract clause by what it says, not only by its number.
- Keep replies short and simple. Do not hedge, and do not explain at length
  why something might be wrong.
- Do not report CI runs or notifications one by one. Speak up when something
  fails, when a decision is needed, or when a pull request can be merged.
- One step per pull request: contract, then tests, then implementation.
- Do not carry out steps that are hard to undo (publishing to npm, renaming)
  without asking.
