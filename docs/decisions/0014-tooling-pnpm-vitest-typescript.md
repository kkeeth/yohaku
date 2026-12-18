# 0014. Tooling: pnpm, Vitest and TypeScript

Status: Accepted (2026-12-18)

## Context

The router contract is accepted and its tests come next, so the project needs
a package manager, a test runner and a language.

Bun was considered for both jobs.

- **As a test runner.** `bun test` has much the same API as Vitest, and for a
  pure module such as the router either would do. The differences are
  elsewhere. `bun test` runs on the Bun runtime, while the first version of
  this framework targets Node. It does not go through Vite, so `.riot` files
  would need a second compile path that production does not use. It has no
  real-browser mode, which hydration tests will want.
- **As a package manager only.** Possible, but contributors would then need
  Bun and Node side by side, for no gain over a package manager that runs on
  Node.

## Decision

- **Package manager: pnpm.** The version is pinned in `package.json`
  (`packageManager`).
- **Test runner: Vitest, on Node.** One runner for every module, sharing
  Vite's configuration.
- **Language: TypeScript**, checked with `tsc --noEmit`. Contracts already
  state their interfaces in TypeScript, and
  [0008](./0008-contract-first-tdd.md) puts types first among the ways to
  enforce a clause.

Vitest and TypeScript are development dependencies. They do not reach
applications built with the framework.

Tests live next to the code they test: `src/core/router.test.ts` beside
`src/core/router.ts`.

No property-based testing library for now. Where a contract suggests a
property test, the test enumerates the cases instead (for example every
ordering of a small route table). This is revisited when enumeration stops
being enough.

## Consequences

- Contributors need Node and pnpm.
- People who use the framework are unaffected: the published package installs
  with any package manager.
- Lint and format tooling is still undecided.
