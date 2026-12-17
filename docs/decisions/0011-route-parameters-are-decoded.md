# 0011. Route parameters are decoded

Status: Accepted (2026-12-17)

## Context

Characters that a URL cannot carry as they are — a space, non-ASCII text, a
`/` inside a value — arrive percent-encoded: `/users/a%20b`.

The router can hand the loader the raw segment (`a%20b`) or the decoded value
(`a b`). With raw values every loader has to call `decodeURIComponent`
itself, and forgetting to do so is a bug that only shows up with unusual
input.

## Decision

The router decodes. `params.id` for `/users/a%20b` is `a b`.

- The pathname is split on `/` first, and each segment is decoded afterwards.
  In that order an encoded slash (`%2F`) stays inside its segment:
  `/files/a%2Fb` has two segments and the second decodes to `a/b`.
- Static segments are compared after decoding too, so `/caf%C3%A9` matches
  the pattern `/café`.
- A segment that cannot be decoded (`%E0%A4%A`) makes the pathname match no
  route. The application answers 404.

## Consequences

- Loaders receive values ready to use.
- A parameter value may contain `/`. Code that builds a URL from a parameter
  must encode it again with `encodeURIComponent`.
- Malformed encoding is a 404 rather than a 400. This keeps the router's
  result at `Match | null`. It can be revisited if the distinction matters.
- The round-trip postcondition of the router (Q7) is stated on decoded
  segments, not on the raw pathname.
