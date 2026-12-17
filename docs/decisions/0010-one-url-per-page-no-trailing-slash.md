# 0010. One URL per page, without a trailing slash

Status: Accepted (2026-12-17)

## Context

A static file server answers `/about` with `about.html` and `/about/` with
`about/index.html`. The two paths can therefore be two different pages.

For an application this causes trouble:

- A visitor cannot tell the two apart. Different content, or a 404 on one of
  them, looks like a broken site.
- Relative links resolve differently. From `/about/`, `./team` is
  `/about/team`; from `/about`, it is `/team`.
- Search engines see two addresses for what is meant to be one page.

SvelteKit, Astro and Next.js all treat the two as the same page and settle
on one form.

## Decision

A page has exactly one URL, and that URL has no trailing slash. The only path
that ends with `/` is the root, `/`.

- `pages/about.riot` and `pages/about/index.riot` both produce the pattern
  `/about`. Which one to use is a matter of how the author organises files.
  Having both is an error at start-up (router contract, P7).
- A request for `/about/` is answered with a redirect to `/about` when
  `/about` matches a route. Otherwise it is a 404.

Responsibilities are split as follows:

- The **router** only says that `/about/` matches no route. It stays a pure
  lookup and never produces a response.
- **Request handling** does the redirect.

There is no option to choose the other form.

## Consequences

- The router contract needs no special case: a trailing slash is an empty
  last segment, which matches nothing.
- The request-handling contract has to specify the redirect: its status code,
  and that the query string is kept.
- The adapter that turns files into patterns must map `index` files to their
  directory's path.
- Sites that need the trailing-slash form (for example to keep old URLs
  alive) are not served by the first version.
