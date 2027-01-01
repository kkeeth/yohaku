# 0020. Protection against cross-site form posts is on by default

Status: Proposed (2027-01-01)

## Context

CSRF (cross-site request forgery) is another site making a visitor's browser
send a form to this one. The browser may attach the visitor's cookies, so the
post looks like the visitor's own. Every write goes through a form post
([0005](./0005-loader-and-action-data-flow.md)), so every write is exposed.

Two defences are common.

- **A token** in every form, compared with one in the session. It needs a
  session, which the framework does not have
  ([0021](./0021-no-session-management.md)), and every form has to carry it.
- **The headers the browser sends.** `Sec-Fetch-Site` and `Origin` say where a
  request came from, and a page cannot forge them. This needs no state and
  nothing in the form.

## Decision

The framework checks the headers of every `POST`, and the check is on without
any setting. An application can list other origins it trusts.

## Consequences

- A forgotten setting cannot leave an application open.
- Forms need nothing extra, also without JavaScript.
- The check is only about where a post comes from. It does not say who the
  visitor is.
- A `GET` is not checked, so a loader must not change data.
- Behind a proxy that ends TLS, the server may see `http:` where the browser
  sees `https:`. `Sec-Fetch-Site` is not affected. For browsers that send only
  `Origin`, the public origin has to be listed as trusted.
