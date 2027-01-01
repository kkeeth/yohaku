# Architecture

Status: Draft (2026-12-17)

The layering is decided ([0007](./decisions/0007-onion-architecture-three-layers.md)).
The request lifecycle below is a sketch: each step becomes precise when its
module gets a contract. Request handling has a
[draft](./contracts/request-handling.md), which is the reference for the order
of the steps once it is accepted.

## Layers

Three layers. A layer may import from the layers inside it and never from the
layers outside it.

```
┌─────────────────────────────────────────────────────────┐
│ adapters   file-system routes · Riot renderer ·         │
│            Node server · Vite plugin                    │
│  ┌───────────────────────────────────────────────────┐  │
│  │ application   createHandler: Request → Response   │  │
│  │  ┌─────────────────────────────────────────────┐  │  │
│  │  │ core   route matching · lifecycle types ·   │  │  │
│  │  │        contract checks                      │  │  │
│  │  └─────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
        dependencies point inward only
```

### Core

Pure functions and types. No I/O, no Node APIs, no Vite, no Riot.

- Route patterns and matching
- The types that describe a request's lifecycle (context, loader result,
  action result)
- The helper that checks contract clauses at run time in development

Because the core is pure, each contract clause translates directly into a unit
test.

### Application

One entry point: a function that turns a route table and a set of ports into a
handler of type `(request: Request) => Promise<Response>`.

It orchestrates the lifecycle and owns no I/O of its own. Everything it needs
from the outside world arrives through a **port** — an interface defined here
and implemented by an adapter. Expected ports:

- a renderer (component and data in, HTML out)
- a module loader (route in, page module out)

### Adapters

Everything that touches the outside world.

- **File-system routes** — scans `pages/` and produces route patterns
- **Riot renderer** — implements the renderer port with `@riotjs/ssr`
- **Node server** — converts between `node:http` and `Request` / `Response`
- **Vite plugin** — development server integration and the two builds
  (server and client)

Each adapter is tested against the contract of the port it implements. A second
implementation of a port (for example a server adapter for another runtime)
runs the same contract tests.

## Request lifecycle (sketch)

```
Request
  │
  ├─ 1. match the URL against the route table ── no match ──▶ 404
  │        (a trailing slash redirects first, see decision 0010)
  │
  ├─ 2. create the request context
  │
  ├─ 3. run hooks (session, authorisation) ───── may answer ─▶ Response
  │
  ├─ 4. method is POST? run the page's action
  │        ├─ redirect ──────────────────────────────────────▶ 303
  │        └─ data (values and errors) ── continue to step 5
  │
  ├─ 5. run the page's loader
  │
  ├─ 6. render the page component to HTML
  │
  ├─ 7. add client scripts for opted-in components only
  │
  └─ 8. Response
```

Notes:

- Steps 1–5 never touch Riot. They can be tested with plain objects.
- Step 3 is where a whole section of the site ("everything under `/admin`") is
  guarded at once. This is possible because every entry point is a URL
  ([0002](./decisions/0002-no-implicit-rpc.md)).
- Step 7 is where constitutional invariant 2 is enforced.
- The context created in step 2 is the only place request state may live
  (constitutional invariant 4).
