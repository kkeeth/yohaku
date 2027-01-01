# Handoff

Last updated: 2027-01-01

A note for whoever continues the work, human or assistant. It records where
things stand and what comes next. Update it at the end of a working session;
delete what is no longer true.

## Where things stand

| Module | Contract | Tests | Code |
|---|---|---|---|
| Router | Accepted | 106, all passing | `src/core/router.ts` |
| Request handling | Accepted | 150, waiting for the code | types only, `src/application/request-handling.ts` |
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

## Next step: implement request handling

The [contract](./contracts/request-handling.md) and decisions 0017 to 0022
were accepted on 2027-01-01. The tests are written, and
`src/application/request-handling.ts` has the types and functions that only
throw.

1. Write the implementation in that file.
2. In the test file, remove the line `const test = base.fails` and import
   `test` directly. Until then a test that passes is reported as an error,
   so this cannot be forgotten.

Ask the maintainer about the contract's third open question, a `Response`
that cannot be sent. It needs a clause and a test. The other two can wait for
the modules that need them.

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
- One step per pull request: contract, then tests, then implementation.
- Do not carry out steps that are hard to undo (publishing to npm, renaming)
  without asking.
