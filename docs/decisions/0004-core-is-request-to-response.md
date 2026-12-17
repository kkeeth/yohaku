# 0004. The core is a function from Request to Response

Status: Accepted (2026-12-17)

## Context

`Request` and `Response` are web standards, available in browsers, Node, Bun,
Deno and edge runtimes. A server written against them is not tied to one
runtime.

They are also plain values. A function that takes a `Request` and returns a
`Response` can be called from a test with no server, no port and no network.

## Decision

The application layer exposes one thing: a handler of type

```ts
(request: Request) => Promise<Response>
```

Everything else — the Node server, the Vite development middleware, a
deployment target — is an adapter around that function.

## Consequences

- Tests for the whole request lifecycle are ordinary function calls, which is
  what makes contract-first TDD cheap
  ([0008](./0008-contract-first-tdd.md)).
- Constitutional invariants 3 and 4 can be verified at this level.
- Features that need more than a request and a response (WebSockets,
  streaming beyond what `Response` bodies allow) are out of scope until a
  decision record brings them in.
