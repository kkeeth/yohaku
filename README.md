# yohaku (working title)

A small, server-first application framework for [Riot.js](https://riot.js.org).

> **Status: design phase.** There is no implementation yet; the router's
> tests exist and fail until the router is written. The name is
> provisional: *yohaku* (余白) is the empty space left on a page. See
> [decision 0009](./docs/decisions/0009-project-name.md).

## What this is

Riot.js is a thin component library that stays close to HTML. This project
adds the minimum an application needs around it — routing, data loading, form
handling and server rendering — without giving up that thinness.

It is deliberately not a port of Next.js. The reference points are:

- **Rendering:** Astro and HonoX — HTML is produced on the server, and
  JavaScript reaches the browser only for components that ask for it.
- **Data flow:** Remix and SvelteKit — one `loader` to read, one `action` to
  write, plain HTML forms that work without JavaScript.

## Principles

1. **Server-first.** Pages are rendered on the server. Browser JavaScript is
   opt-in, per component.
2. **Explicit boundaries.** Every way into the server is a URL you can see.
   There are no generated endpoints and no implicit RPC.
3. **Web standards.** The core is a function from `Request` to `Response`.
   Forms, URLs and HTTP do the work.
4. **Small enough to understand.** Each module has a written contract, and its
   tests are derived from that contract.

## Documentation

All design work lives in [`docs/`](./docs/README.md):

- [Constitution](./docs/constitution.md) — four invariants no module may break
- [Architecture](./docs/architecture.md) — layers and the request lifecycle
- [Decisions](./docs/decisions/) — why things are the way they are
- [Contracts](./docs/contracts/README.md) — what each module promises
- [Open questions](./docs/open-questions.md) — what is not decided yet
