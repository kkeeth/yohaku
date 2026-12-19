# 0015. Cheap precondition checks may stay in production

Status: Accepted (2026-12-19)

## Context

[0008](./0008-contract-first-tdd.md) lists run-time checks in development as
the third way to express a contract, and says they "are removed from
production builds". Its example is a precondition on a value from
application code: a loader returns a serialisable value. Such a check can be
expensive, since it has to walk the value.

The router has checks of another kind. `createRouteTable` checks its patterns
(P1–P7) once, at start-up. `matchRoute` checks that its argument is a URL
Standard pathname (P9, P10): two string tests per call. A pathname from
`new URL(request.url).pathname` always passes them, so they fail only when
framework code passes something else. Without them, a bad argument gives a
wrong match instead of an error: before the checks were added, `xabout`
matched `/about`, and `/users/42?tab=1` gave `id` the value `42?tab=1`.

Removing such checks from production saves almost nothing and turns a bug
that would show up as an error into a wrong page.

## Decision

A contract may say that a precondition is checked in production too. It does
so when the check is cheap and a violation would otherwise give a wrong
result without an error. A violation then throws a `ContractError` in
production as in development.

Every other run-time check follows 0008: it runs in development and is
removed from production builds. The
[contract rules](../contracts/README.md) already allow this exception: the
behaviour in production is unspecified "unless the contract says otherwise".

## Consequences

- The router's P1–P7, P9 and P10 are checked in production.
- Each contract that keeps a check in production says so next to the clause,
  and its tests check that the check is not tied to a development flag.
- How development-only checks are removed from a production build is still
  an open question.
