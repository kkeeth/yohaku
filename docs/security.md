# Security: threat model

Status: Draft (2026-12-26)

What the framework defends against, what it leaves to the application, and
what is not a threat. Contracts and reviews use this document in both
directions: to find a missing defence, and to reject a defence nobody needs.

It adds no invariant and settles no open question. A rule it suggests becomes
binding only through a contract or a decision record.

## What is protected

- Server-only code, and the secrets it holds.
- One user's data from another user.
- The visitor's browser session: no script and no form post the application
  did not intend.

## Who is trusted

| Party | Trusted? | Consequence |
|---|---|---|
| The application's own source (patterns, loaders, components) | Yes | A mistake there gets a clear error, not a defence |
| Packages the application installs | Yes | The framework keeps its own dependencies few |
| The HTTP request: URL, headers, cookies, body | **No** | Nothing in it is used before it is parsed or checked |
| Data a loader returns | **Not as HTML** | It often contains what a user typed earlier |
| The reverse proxy or host in front of the server | Depends on the deployment | `Host` and `X-Forwarded-*` count as request data unless the application opts in |

## Threats and where they are handled

| # | Threat | Handled by | State |
|---|---|---|---|
| T1 | Server code or secrets reach the client bundle | Constitution 1 | Decided; test comes with the Vite plugin |
| T2 | One request sees another request's data | Constitution 4 | Decided; test comes with request handling |
| T3 | A public entry point nobody noticed | [0002](./decisions/0002-no-implicit-rpc.md) | Decided |
| T4 | A guard is bypassed with another spelling of the URL | [Request-handling contract](./contracts/request-handling.md), Q12 and Q14 | Decided; test comes with request handling |
| T5 | The trailing-slash redirect sends visitors to another site | [Request-handling contract](./contracts/request-handling.md), Q4 | Decided; test comes with request handling |
| T6 | Another site submits a form as the visitor (CSRF) | [Request-handling contract](./contracts/request-handling.md), Q11 | Decided; test comes with request handling |
| T7 | User text runs as script in the page (XSS) | Server-rendering contract | **Open**: confirm what `@riotjs/ssr` escapes, in text and in attributes |
| T8 | Island props break out of the `<script>` that carries them | Hydration contract | **Open**: `</script>` inside a string must stay data |
| T9 | An error page shows a stack trace or a secret | [Request-handling contract](./contracts/request-handling.md), Q36 | Decided; test comes with request handling |
| T10 | A null character or a line break in a path reaches a file path, a header or a log | [Router contract](./contracts/router.md), Q11 | Decided |
| T11 | A link decides where a redirect goes, for example `/login?next=https://evil.com` | [Request-handling contract](./contracts/request-handling.md), P7 | Decided; test comes with request handling |

### T4. A guard is bypassed with another spelling of the URL

The router compares segments after decoding
([0011](./decisions/0011-route-parameters-are-decoded.md)), so
`/%61dmin/users` matches the route `/admin/users`. Its raw pathname does not
start with `/admin`. A hook that compares the raw pathname with a prefix lets
the request through, and the page still renders.

So a guard is decided on the matched route's pattern, never on the raw
pathname ([0019](./decisions/0019-hooks-guard-route-patterns.md)).

### T5. The trailing-slash redirect sends visitors to another site

For `http://host//evil.com/` the pathname is `//evil.com/`. Without its
trailing slash it is `//evil.com`, and as a `Location` header a browser reads
that as another host. `http://host/\evil.com/` gives the same pathname.

So the handler redirects only when the path without the slash matches a
route. `matchRoute` returns `null` for `//evil.com`, because no pattern has
an empty segment (P3) and a parameter does not match one, so the answer is
404.

## Left to the application

- Who may see or change what. The framework gives one place to check it; the
  rules belong to the application.
- Validating form values. An `action` receives what the visitor sent.
- Storing passwords, rate limiting and TLS.

## Not a threat

Do not add code or raise a review finding for these.

- **A hostile route pattern, loader or component.** It comes from the
  application's author, who can already run any code on the server.
- **Someone reading the framework's source.** It is public.
- **A visitor changing their own page** with developer tools. The server
  checks every request anyway.
- **A type error an application could cause on purpose** by casting around
  the types. The router does check its table at run time (P8), but to catch
  mistakes, not attacks
  ([0016](./decisions/0016-route-tables-are-checked-at-run-time.md)).

## Keeping it current

A new module contract says which threats of this table it handles, and names
the clauses. A threat found later gets the next number; numbers are not
reused.
