# 0002. No implicit RPC

Status: Accepted (2026-12-17)

## Context

RPC (remote procedure call) lets code call a function on another machine as if
it were local. In web frameworks this usually means the browser calling a
function defined on the server.

Some frameworks make this implicit: mark a function as server-side, and the
compiler generates a public HTTP endpoint for it. Nothing in the source shows a
URL. This has three costs:

- **The entry point is invisible.** The author does not see that they created
  a public endpoint, so the authorisation check is easy to forget.
- **Arguments look trusted.** They carry types, but they are an HTTP body that
  an attacker can craft freely.
- **It needs a protocol.** Identifying functions and serialising arguments
  takes machinery, and that machinery is itself attack surface.

Authorisation is needed for any entry point that changes data, RPC or not.
What differs is visibility. When every entry point is a URL, a whole section
can be guarded in one place; when entry points are scattered functions, it
cannot.

## Decision

The framework does not provide server functions, generated endpoints or any
other implicit RPC. Every way into the server is a route with a visible URL.
Data is written through an HTML form that posts to a route's `action`
([0005](./0005-loader-and-action-data-flow.md)).

## Consequences

- The list of routes is the complete list of entry points.
- Hooks can guard by URL prefix.
- There is no end-to-end typed function call from browser to server. An island
  that needs data after load uses `fetch` against a route.
- Applications that want typed RPC can add a library for it; the framework
  does not stand in the way and does not help.
