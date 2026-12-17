# 0003. Depend on Vite, not on a server framework

Status: Accepted (2026-12-17)

## Context

The goal is a framework its maintainer understands end to end, so the parts
that define its behaviour should be written here. At the same time, writing a
bundler and a development server would be most of the work and none of the
point. Astro, SvelteKit and HonoX all build on Vite.

Building on Hono was considered. It would make this project HonoX with a
different renderer, and the routing and request handling — the parts worth
understanding — would be someone else's.

## Decision

- **Written here:** routing, request handling, loaders and actions, server
  rendering orchestration, hydration.
- **Depended on:** Vite (development server and bundling), Riot.js, and the
  official `@riotjs/*` packages.
- **Not depended on:** any server framework.

## Consequences

- The server layer must stay small enough to own. Decision
  [0004](./0004-core-is-request-to-response.md) makes that practical.
- Running on a given runtime needs a small adapter that converts that
  runtime's request and response to the web-standard ones. Node needs one;
  runtimes that already speak `Request` / `Response` need almost nothing.
- Adding a server framework later requires a new decision record.
