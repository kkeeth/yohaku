# 0005. Data flows through loader and action

Status: Accepted (2026-12-17)

## Context

The target is applications — pages behind a login, forms that change data —
more than content sites. Astro's model covers rendering but says little about
writes. Remix and SvelteKit have a model that does: one function reads data
for a page, one function handles its form posts, and the form is plain HTML.

## Decision

A page may define two server-only functions.

- **`loader`** runs on `GET` (and after an action that returns data). Its
  return value is the data the page component renders.
- **`action`** runs on `POST`. It either redirects, or returns data —
  typically the submitted values and validation errors — and the page is
  rendered again with it.

Writes are made by `<form method="post">`. No JavaScript is involved.

The exact signatures, and where these functions live relative to the `.riot`
file, are not decided here. See [open questions](../open-questions.md).

## Consequences

- There is one place per page to read and one place to write.
- The validation-error round trip (submit, fail, see the form again with
  values and messages) is a core flow and gets a contract of its own.
- This is the basis of constitutional invariant 3.
- Where the functions live decides how constitutional invariant 1 is enforced
  at build time, so that question must be settled before the Vite plugin.
