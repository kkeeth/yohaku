# Handoff

Last updated: 2026-12-18

A note for whoever continues the work, human or assistant. It records where
things stand and what comes next. Update it at the end of a working session;
delete what is no longer true.

## Where things stand

| Module | Contract | Tests | Code |
|---|---|---|---|
| Router | Accepted | 67, all passing | `src/core/router.ts` |
| Request handling | not started | — | — |
| Server rendering | not started | — | — |
| Hydration | not started | — | — |
| Vite plugin | not started | — | — |

- Decisions 0001–0014 are recorded in [`decisions/`](./decisions/).
- Every pull request against `main` gets an AI review
  ([0013](./decisions/0013-ai-review-on-pull-requests.md)). Its checklist is
  `.claude/review/checklist.md`.
- Tooling is pnpm, Vitest on Node, and TypeScript
  ([0014](./decisions/0014-tooling-pnpm-vitest-typescript.md)). Run
  `pnpm install`, then `pnpm test` and `pnpm typecheck`.
- The router tests, tooling and implementation were proposed in pull
  request #5. If it is not merged yet, the work is on the branch
  `claude/laughing-cannon-msm0y6`.

## Next step: the request-handling contract

Request handling covers hooks, loaders and actions. It has many open points,
so the agreed way to start is:

1. List the points to decide, each with a recommendation.
2. Discuss them with the maintainer.
3. Only then write the contract draft in `contracts/`.

Points carried over from the router work:

- **Trailing-slash redirect.** `/about/` redirects to `/about`
  ([0010](./decisions/0010-one-url-per-page-no-trailing-slash.md)). Still to
  choose: status 308 (keeps the method and body of a POST) or 301. The query
  string must be kept.
- **Files to patterns.** Where the adapter lives that turns `pages/` into
  route patterns, and how `index` files map to their directory's path.

The rest are in [open questions](./open-questions.md) under "Pages, loaders
and actions" and "Hooks, sessions and authorisation".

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
  call; pre-parse if it shows up in a profile. P5 accepts reserved words
  such as `class` as parameter names; tighten the contract if that should be
  an error.

## Working with the maintainer

- Design is discussed in Japanese; everything in the repository is English.
- Explain a term the first time it appears, with a small example. Terms that
  needed explaining so far: segment, percent-encoding, catch-all, optional
  segment, branded type, status 308.
- Give a recommendation with each question, and say which points are real
  decisions and which can simply follow the draft.
- Refer to a contract clause by what it says, not only by its number.
- One step per pull request: contract, then tests, then implementation.
- Do not carry out steps that are hard to undo (publishing to npm, renaming)
  without asking.
