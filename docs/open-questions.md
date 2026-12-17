# Open questions

Things that are not decided. When one is settled, it moves into a decision
record or a contract and is removed from this list.

## Project

- **Name.** `yohaku` is the provisional choice
  ([0009](./decisions/0009-project-name.md)). Not final; the repository is
  still called `riot-metaframework`.
- **Licence.** Presumably MIT, like `riot-composables`. Not yet added.
- **Tooling.** Test runner (Vitest is the natural fit with Vite), package
  manager, lint and format.
- **Enforcing the layer rule.** How to fail the build when a layer imports
  outward — a lint rule, a dependency-graph check, or separate packages.

## Router

See the open questions at the end of the
[router contract](./contracts/router.md): trailing slash, percent-encoding,
case sensitivity, catch-all segments, branded `RouteTable`.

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

## Hooks, sessions and authorisation

- **Hook API.** How a function that runs before every matching request is
  declared, and how it guards a URL prefix.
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
