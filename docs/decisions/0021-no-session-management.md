# 0021. The framework does not manage sessions

Status: Proposed (2027-01-01)

## Context

An application with a login has to remember who the visitor is between
requests. Where that is stored, how long it lasts and how it ends depend on
the application. Next.js and SvelteKit leave it to libraries as well.

## Decision

The first version has no session management and no login feature. It provides
the place to connect one:

- a hook can read the request, look up the visitor and put them on the
  context, where the action and the loader find them,
- a hook can add headers to the response, which is what setting a cookie
  needs.

## Consequences

- The framework stores no secret and no personal data.
- Applications choose their own library. The documentation should show one
  complete example, because this is where a mistake is expensive.
- A session or login feature can be added later with a new decision record.
