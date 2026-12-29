# 0016. Route tables are checked at run time

Status: Proposed (2026-12-30)

## Context

`matchRoute` relies on P1–P7, which only `createRouteTable` checks. Until now
a branded type kept other values out (P8). The brand exists only for the
compiler: a cast gets past it, and so does any caller written in plain
JavaScript. An unchecked table does not fail. It gives wrong matches.

The framework is open source and `matchRoute` is meant to be called from
outside it, so the callers are not only our own TypeScript code.

Two ways to recognise a genuine table at run time were considered.

- **A `WeakSet` of the tables made so far.** It is state outside the
  arguments, which I4 of the router contract rules out.
- **A class with a private field** (`#checked`). Code outside the class
  cannot add the field, and the mark is part of the argument itself.

## Decision

`RouteTable` is a class with a private field. `matchRoute` tests for the
field on every call, in production too, and throws a `ContractError` naming P8
when it is missing. The check is cheap and a violation would give a wrong
result without an error, which is what
[0015](./0015-cheap-precondition-checks-stay-in-production.md) asks for.

- The constructor does the validation, so there is no way to get an instance
  that has not passed P1–P7, not even through `table.constructor`.
- Only the type is exported. `createRouteTable` stays the one public way to
  make a table.
- For TypeScript, a class with a private field matches only objects that come
  from the same class declaration, so the class replaces the brand: passing
  an object literal is still a compile error.

## Consequences

- P8 now holds for JavaScript callers and for casts.
- A copy of a table is not a table: `{ ...table }`, `structuredClone(table)`
  and a table read back from JSON are all rejected. A build step has to emit
  the patterns and call `createRouteTable` at start-up.
- A table made by one copy of the router module is rejected by another copy.
  The Vite plugin has to make sure an application loads only one.
- This catches mistakes in code. It does not protect against a visitor, who
  can only choose the pathname.
