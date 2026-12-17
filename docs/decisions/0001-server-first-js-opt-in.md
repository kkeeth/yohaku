# 0001. Server-first rendering, browser JavaScript is opt-in

Status: Accepted (2026-12-17)

## Context

The common shape of a React-style framework is: render every page on the
server, send the JavaScript for every component, hydrate the whole page, then
take over navigation with a client router. This is the heaviest and hardest
part of such a framework — all component code is shipped twice (as HTML and as
JavaScript), and the state of the whole page has to be serialised and
reconciled in the browser.

Astro and HonoX take the opposite default. HTML is rendered on the server and
nothing else is sent. A component that needs to be interactive is marked, and
only that component is hydrated ("islands").

Riot.js fits the second shape well: a component is close to plain HTML, the
official `@riotjs/ssr` and `@riotjs/hydrate` packages exist, and mounting is
per component.

## Decision

Pages are rendered on the server. By default no JavaScript is sent to the
browser. A component opts in to hydration explicitly, and only opted-in
components are shipped and mounted.

Islands are not treated as an extra feature. They are what server rendering
looks like when implemented in the cheapest way.

## Consequences

- The default costs nothing; making a page heavier takes a visible step.
- The framework has no whole-page hydration and no whole-page state transfer
  to implement.
- State shared between two islands on one page needs an answer. See
  [open questions](../open-questions.md).
- This is the basis of constitutional invariant 2.
