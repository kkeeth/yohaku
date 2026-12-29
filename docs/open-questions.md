# Open questions

Things that are not decided. When one is settled, it moves into a decision
record or a contract and is removed from this list.

## Project

- **Name.** `yohaku` is the provisional choice
  ([0009](./decisions/0009-project-name.md)). Not final, although the
  repository is already called `yohaku`.
- **Licence.** Presumably MIT, like `riot-composables`. Not yet added.
- **Tooling.** Lint and format. The package manager, test runner and
  language are settled
  ([0014](./decisions/0014-tooling-pnpm-vitest-typescript.md)).
- **Release notes.** Wanted once enough is built to be worth announcing,
  at the latest with the first version published to npm. Still to decide:
  where they live (`CHANGELOG.md`, GitHub Releases, or both), the format,
  and whether they are written by hand or generated from commit messages.
- **Development-only checks.** The contract rules say a violated
  precondition throws in development. No module has needed a check that is
  absent from production yet: the router's are cheap and stay in production
  ([0015](./decisions/0015-cheap-precondition-checks-stay-in-production.md)).
  How "development" is detected and how such checks are removed from a
  production build is undecided.
- **Enforcing the layer rule.** How to fail the build when a layer imports
  outward — a lint rule, a dependency-graph check, or separate packages.

## Pages, loaders and actions

- **Where do `loader` and `action` live?** Options: inside the `.riot` file,
  or in a companion file next to it (for example `users/[id].server.ts`).
  A companion file makes constitutional invariant 1 simple to enforce — the
  client build never imports `*.server.*`. Functions inside the `.riot` file
  need the compiler to strip them reliably.
- **Signatures.** What a loader and an action receive (request, params,
  context) and what they may return (data, redirect, error).
- **Serialisable results.** How "a loader returns a serialisable value"
  ([0006](./decisions/0006-mpa-first.md)) is defined and checked.
- **Layouts.** How a shared shell around several pages is expressed, and
  whether a layout has its own loader.
- **Error and not-found pages.**

## Request handling

- **Trailing-slash redirect.** `/about/` redirects to `/about`
  ([0010](./decisions/0010-one-url-per-page-no-trailing-slash.md)). Still to
  specify: the status code (308 keeps the method, 301 is the traditional
  choice), that the query string is kept, and that it never leaves the site
  (T5 in the [threat model](./security.md)).
- **Repeated slashes.** `/users//posts` matches no route. Decide whether
  request handling answers 404 or redirects to `/users/posts`. T5 applies to
  such a redirect too.
- **Files to patterns.** The adapter that maps `pages/` to patterns, including
  `index` files.

## Hooks, sessions and authorisation

- **Hook API.** How a function that runs before every matching request is
  declared, and how it guards a URL prefix. Comparing the raw pathname is not
  enough (T4 in the [threat model](./security.md)).
- **Request context.** What it contains and how hooks add to it (for example
  the current user).
- **Sessions.** Whether the framework ships a session helper or only the place
  to plug one in.
- **CSRF.** Form posts need protection. Decide whether it is built in and on
  by default.

## Hydration

- **Opt-in syntax.** How a component is marked for hydration: an attribute at
  the place of use, a directory convention, or a declaration in the component.
- **Props transfer.** How the data an island was rendered with reaches the
  browser.
- **Shared state between islands.**
- **`@riotjs/hydrate` behaviour.** Confirm what it does to the server-rendered
  DOM and whether that is acceptable per island.

## riot-composables

- **Server safety.** Confirm that reactive state is never created at module
  scope in a way that leaks between requests (constitutional invariant 4), and
  that effects and watchers do not keep running on the server.

## Later

- Client navigation as an opt-in enhancement
  ([0006](./decisions/0006-mpa-first.md)).
- Static pre-rendering of pages that need no request data.
- Runtimes other than Node.
- Catch-all and optional route segments
  ([router contract](./contracts/router.md)).
