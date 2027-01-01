# 0019. Hooks guard route patterns, and nothing runs before them

Status: Proposed (2027-01-01)

## Context

A hook is a function that runs before the page's own code, for example to
require a login for everything under `/admin`.
[0002](./0002-no-implicit-rpc.md) says hooks can guard "by URL prefix".
Comparing the pathname of the request is not safe: `/%61dmin/users` is another
spelling of `/admin/users` and does not start with `/admin` (T4 in the
[threat model](../security.md)).

The other risk is order. If a loader could start before a guard had finished,
or after it had failed, the database would be reached without permission.

## Decision

- A hook names the part of the site it covers as a **route pattern**. Whether
  it covers a request is decided on the pattern of the matched route, segment
  by segment. `/admin` covers `/admin` and `/admin/users`, not
  `/administrator`.
  This makes precise what 0002 calls a URL prefix.
- Hooks are one ordered list, and they run one after another.
- No action, loader or render starts before every covering hook has let the
  request through.
- A hook that fails, or returns something it should not, stops the request.

## Consequences

- Another spelling of a URL cannot get past a guard.
- A hook protects pages, not addresses. With a guard on `/admin` and a page
  `/[section]/users`, the address `/admin/users` may show that page with
  `section` set to `admin`. The guard does not cover it.
- A guard on a pattern that covers no page is probably a typing mistake, and
  it would leave the pages open. It is an error at start-up.
- Requests that match no page run no hooks.
- The page's module is loaded before the hooks run, because only the module
  says whether the page accepts a `POST`. Its top-level code must therefore
  not do anything that needs permission.
