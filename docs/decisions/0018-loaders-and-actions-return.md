# 0018. Loaders and actions return data or a Response

Status: Proposed (2027-01-01)

## Context

[0005](./0005-loader-and-action-data-flow.md) says that a page reads through
`loader` and writes through `action`, but not how either of them says
"redirect" or "not found". Two styles are common.

- **Throw.** `throw redirect('/login')` stops from any depth, also inside a
  helper function. A `try`/`catch` around it swallows the redirect, and the
  function's type does not show that it can happen.
- **Return.** `return redirect('/login')` is ordinary control flow and is
  visible in the type. A helper has to hand its result back to the caller.

## Decision

Both functions return. A `Response` is the answer to the request and ends it.
Anything else is data for the page.

- A thrown value is always an error, also when it is a `Response`.
- `redirect()` and `notFound()` are small helpers that make a standard
  `Response`. `Response.redirect('/login')` cannot replace the first: on the
  server it rejects a relative URL.
- `invalid(data)` marks data as the result of a failed validation, so that the
  form is shown again with status 422 and not 200.

## Consequences

- Loaders and actions can be tested as plain functions, and what they can
  answer is in their type.
- Forgetting `return` in front of `redirect()` does nothing by itself. The
  request-handling contract therefore treats an action that returns
  `undefined` as an error.
