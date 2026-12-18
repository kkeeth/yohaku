# Working agreements

This project is in the **design phase**. Read `docs/README.md` first, then
`docs/handoff.md` for the current state and the next step.

## Process

- Work proceeds in this order, one module at a time:
  **contract → tests → implementation**.
- Do not write implementation code for a module whose contract in
  `docs/contracts/` is not marked `Accepted`.
- Every postcondition and invariant in a contract becomes at least one test.
  Name the test after the clause it checks (for example `Q4`).
- A design choice that is not obvious from the code gets a decision record in
  `docs/decisions/`. Use the next free number and the existing format.
- `docs/constitution.md` changes only through a decision record.

## Review

- Every pull request against `main` gets an AI review
  (`.github/workflows/ai-review.yml`,
  [decision 0013](docs/decisions/0013-ai-review-on-pull-requests.md)).
- What it checks is in `.claude/review/checklist.md`. Follow the same
  checklist when reviewing locally.

## Module order

router → request handling (hooks, loader, action) → server rendering →
hydration → Vite plugin.

## Language

- Everything in the repository (docs, code, comments, commits, pull requests)
  is written in English.
- The maintainer discusses design in Japanese. Reply in Japanese in
  conversation.

## Dependencies

- Allowed: Vite, Riot.js and the official `@riotjs/*` packages.
- Allowed for development only: TypeScript and Vitest
  (`docs/decisions/0014-tooling-pnpm-vitest-typescript.md`).
- Package manager: pnpm. Run tests with `pnpm test` and type checks with
  `pnpm typecheck`.
- Not allowed without a decision record: a server framework (Hono, Express,
  h3 and the like).
