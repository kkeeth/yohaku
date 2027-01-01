# Design documentation

This directory is the source of truth for the design. Code follows these
documents, not the other way round.

## Reading order

1. [Constitution](./constitution.md) — the four framework-wide invariants.
2. [Architecture](./architecture.md) — the three layers and what happens to a
   request.
3. [Decisions](./decisions/) — one file per decision, numbered in the order
   they were made.
4. [Contracts](./contracts/README.md) — one file per module.
5. [Security](./security.md) — the threat model: what is defended, by whom,
   and what is not a threat.
6. [Open questions](./open-questions.md) — what still needs a decision.
7. [Handoff](./handoff.md) — where the work stands and what comes next.

## How the documents relate

| Document | Answers | Changes when |
|---|---|---|
| Constitution | What must always be true? | Rarely, and only through a decision record |
| Decisions | Why did we choose this? | A new decision is made; old records are superseded, not edited |
| Contracts | What does this module promise? | The module's behaviour changes |
| Architecture | How do the modules fit together? | A module is added or a boundary moves |
| Security | What do we defend against, and what not? | A module contract handles a threat, or a new threat is found |
| Open questions | What is undecided? | A question is raised or resolved |

## Status values

Decisions and contracts carry a status line.

- **Draft** — written down, not yet reviewed by the maintainer.
- **Proposed** — ready for review, usually in an open pull request.
- **Accepted** — agreed. Implementation may rely on it.
- **Superseded** — replaced by a later record, which it links to.

## Decision index

| # | Decision | Status |
|---|---|---|
| [0001](./decisions/0001-server-first-js-opt-in.md) | Server-first rendering, browser JavaScript is opt-in | Accepted |
| [0002](./decisions/0002-no-implicit-rpc.md) | No implicit RPC | Accepted |
| [0003](./decisions/0003-depend-on-vite-not-a-server-framework.md) | Depend on Vite, not on a server framework | Accepted |
| [0004](./decisions/0004-core-is-request-to-response.md) | The core is a function from Request to Response | Accepted |
| [0005](./decisions/0005-loader-and-action-data-flow.md) | Data flows through `loader` and `action` | Accepted |
| [0006](./decisions/0006-mpa-first.md) | Multi-page first, client navigation later | Accepted |
| [0007](./decisions/0007-onion-architecture-three-layers.md) | Onion architecture with three layers | Accepted |
| [0008](./decisions/0008-contract-first-tdd.md) | Contract first, then tests, then code | Accepted |
| [0009](./decisions/0009-project-name.md) | Project name | Proposed (provisionally `yohaku`) |
| [0010](./decisions/0010-one-url-per-page-no-trailing-slash.md) | One URL per page, without a trailing slash | Accepted |
| [0011](./decisions/0011-route-parameters-are-decoded.md) | Route parameters are decoded | Accepted |
| [0012](./decisions/0012-rename-match-to-matchroute.md) | The router's lookup function is `matchRoute` | Accepted |
| [0013](./decisions/0013-ai-review-on-pull-requests.md) | AI review on pull requests | Proposed |
| [0014](./decisions/0014-tooling-pnpm-vitest-typescript.md) | Tooling: pnpm, Vitest and TypeScript | Accepted |
| [0015](./decisions/0015-cheap-precondition-checks-stay-in-production.md) | Cheap precondition checks may stay in production | Accepted |
| [0016](./decisions/0016-route-tables-are-checked-at-run-time.md) | Route tables are checked at run time | Accepted |
| [0017](./decisions/0017-what-the-framework-owns.md) | What the framework owns and what the application owns | Accepted |
| [0018](./decisions/0018-loaders-and-actions-return.md) | Loaders and actions return data or a Response | Accepted |
| [0019](./decisions/0019-hooks-guard-route-patterns.md) | Hooks guard route patterns, and nothing runs before them | Accepted |
| [0020](./decisions/0020-csrf-protection-is-on-by-default.md) | Protection against cross-site form posts is on by default | Accepted |
| [0021](./decisions/0021-no-session-management.md) | The framework does not manage sessions | Accepted |
| [0022](./decisions/0022-redirects-stay-on-the-site.md) | `redirect()` stays on the site unless told otherwise | Accepted |
