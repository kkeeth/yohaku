# 0012. The router's lookup function is `matchRoute`

Status: Accepted (2026-12-17)

## Context

The draft router contract called its lookup function `match`. JavaScript
already has `String.prototype.match`, which does something unrelated. A
reader who meets `match(table, pathname)` can reasonably take it for a
standard function.

## Decision

The function is named `matchRoute`. `createRouteTable` keeps its name.

The constitution used `match` as its example of a module invariant. That
example now reads `matchRoute`. No invariant changes; this record exists
because the constitution is edited only through a decision record.

## Consequences

- The name says what is matched, at the cost of five characters.
- Later functions that could be mistaken for a platform API should be named
  with the same care.
