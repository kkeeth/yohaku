# Contract: Request handling

Status: Accepted (2027-01-01)

## Purpose

Turn a `Request` into a `Response`: find the page, run its hooks, action and
loader in a fixed order, and have the page rendered. This is the application
layer ([0004](../decisions/0004-core-is-request-to-response.md),
[0007](../decisions/0007-onion-architecture-three-layers.md)). It does no I/O
of its own.

It relies on decisions [0017](../decisions/0017-what-the-framework-owns.md) to
[0022](../decisions/0022-redirects-stay-on-the-site.md).

## Terms

- A **hook** runs before the page's own code, for example to require a login.
- An **action** handles a form post. A **loader** reads the data a page shows.
- A hook **covers** a route when the segments of its `under` are the first
  segments of the route's pattern. Two segments are the same when both are
  static with equal text, or when both are parameters, whatever their names.
  `/` covers every route.
- The **covering hooks** of a request are the hooks that cover its matched
  route.
- A `POST` is **same-site proven** when at least one of these holds:
  - its `Sec-Fetch-Site` header is `same-origin` or `none`,
  - its `Origin` header is the origin of `request.url` or one of
    `trustedOrigins`.
- The **page functions** are the hooks, the action and the loader.
- A **path on this site** is a string that starts with `/`, that `URL`
  resolves to the origin it is resolved against, and whose resulting pathname
  does not start with `//`.

| `under` | Covers | Does not cover |
|---|---|---|
| `/` | every route | |
| `/admin` | `/admin`, `/admin/users` | `/administrator`, `/[section]/users` |
| `/users/[id]` | `/users/[userId]/posts` | `/users/new` |

## Order

```
Request
  ├─ no route ─────────────── trailing slash? ─▶ 308, otherwise 404
  ├─ loadPage
  ├─ method not supported ────────────────────▶ 405
  ├─ POST, not same-site proven ──────────────▶ 403
  ├─ covering hooks, in order ── a Response? ─▶ that Response
  ├─ POST: action ────────────── a Response? ─▶ that Response
  ├─ loader ──────────────────── a Response? ─▶ that Response
  └─ render ──────────────────────────────────▶ 200, or 422 after invalid()

anything thrown on the way ───────────────────▶ 500
```

## Interface

```ts
/** What hooks leave for the action and the loader. New for each request. */
interface Context {}

interface PageInput {
  readonly request: Request
  readonly url: URL
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
  readonly context: Context
  /** Headers to add to the response, for example `Set-Cookie`. */
  readonly headers: Headers
}

type Hook = (input: PageInput) => Promise<Response | void> | Response | void
type Loader = (input: PageInput) => unknown
type Action = (input: PageInput) => unknown

interface HookEntry {
  readonly under: string
  readonly run: Hook
}

interface PageModule {
  readonly component: unknown
  readonly loader?: Loader
  readonly action?: Action
}

interface RenderInput {
  readonly component: unknown
  /** What the loader returned. */
  readonly data: unknown
  /** What the action returned, or `undefined` if none ran. */
  readonly actionData: unknown
}

interface HandlerOptions {
  readonly table: RouteTable
  readonly hooks?: readonly HookEntry[]
  readonly trustedOrigins?: readonly string[]
  // Ports
  readonly loadPage: (route: Route) => Promise<PageModule>
  readonly render: (input: RenderInput) => Promise<string>
  readonly reportError: (error: unknown, request: Request) => void
}

function createHandler(
  options: HandlerOptions,
): (request: Request) => Promise<Response>

interface RedirectOptions {
  readonly status?: 303 | 307 | 308
  /** Set to `true` to leave this site. */
  readonly external?: boolean
}

function redirect(location: string, options?: RedirectOptions): Response
function notFound(): Response
function invalid<T>(data: T): Invalid<T>
```

An application gives `Context` its properties by declaration merging, a way in
TypeScript to add to an interface from another file:

```ts
declare module 'yohaku' {
  interface Context { user?: { id: string } }
}
```

`Invalid` has a private field, like `RouteTable`
([0016](../decisions/0016-route-tables-are-checked-at-run-time.md)), so only
`invalid()` makes one.

## Example

```ts
const requireLogin = {
  under: '/admin',
  run: async ({ request, context }) => {
    context.user = await findUser(request.headers.get('cookie'))
    if (!context.user) return redirect('/login')
  },
}

// The page /admin/orders/[id]
export async function loader({ params, context }) {
  const order = await db.findOrder(params.id)
  if (!order || order.ownerId !== context.user?.id) return notFound()
  return { order }
}

export async function action({ request }) {
  const form = await request.formData()
  if (!form.get('name')) return invalid({ message: 'Name is required' })
  await db.save(form.get('name'))
  return redirect('/admin/orders')
}
```

## `createHandler`

### Preconditions

- **P1.** `table` was returned by `createRouteTable`.
- **P2.** Every `under` is a valid pattern: the router contract's rules for a
  single pattern hold for it.
- **P3.** Every `under` covers at least one route of the table. Otherwise a
  typing mistake would leave pages without their guard.
- **P4.** Every entry of `trustedOrigins` is an origin as `URL.origin` writes
  it: `https://example.com`, without a path or a final `/`.

These are checked once, at start-up, in production too
([0015](../decisions/0015-cheap-precondition-checks-stay-in-production.md)). A
violation throws a `ContractError` naming the clause and the offending value.

## The handler

### Preconditions

These are about the application's functions.

- **P5.** A hook returns a `Response` or `undefined`. A guard that returns
  `false` must not count as "let through".
- **P6.** An action does not return `undefined`. That is what a forgotten
  `return` in front of `redirect()` looks like.
- **P9.** A `Response` that a page function returns does not have the status
  0. That is what `Response.error()` makes: it stands for a failed connection
  and cannot be sent.

They are checked on every call, in production too. A violation is handled like
a thrown error, with a `ContractError` as the error: the visitor gets a plain
500 and `reportError` gets the cause. It is a 500 because the request was
fine and the application's code is not. A 403 for `false` would hide the
mistake; a hook that means 403 returns a `Response` with that status.

### Postconditions: which page

- **Q1.** If no route matches and Q2 does not apply, the status is 404.
- **Q2.** If the pathname is not `/`, ends with `/`, and matches a route
  without that last `/`, the status is 308.
- **Q3.** The `Location` of a 308 from Q2 is the shorter pathname followed by
  the query string.
- **Q4.** That `Location` never leads to another origin.

Q4 follows from Q2: `//evil.com` has an empty segment, so it matches no route
and the answer to `//evil.com/` is 404. It is stated separately because it is
what T5 of the [threat model](../security.md) asks for. Repeated slashes are
not repaired: `/users//posts` is 404.

### Postconditions: loading the page

- **Q5.** If a route matches, `loadPage` is called exactly once, before the
  method is checked.
- **Q6.** If no route matches, `loadPage` is not called.

The page has to be loaded first because only it knows whether there is an
action. Loading runs the top-level code of the application's module, but none
of its page functions. If it fails, the answer is 500 whatever the method
(Q34).

### Postconditions: method

A page supports `GET` and `HEAD`, and `POST` if it has an action.

- **Q7.** If a route matches and the page does not support the method, the
  status is 405.
- **Q8.** A 405 response has an `Allow` header listing the methods the page
  supports.
- **Q9.** The answer to `HEAD` has the status and headers that `GET` would
  have.
- **Q10.** The answer to `HEAD` has no body.

### Postconditions: where a post comes from

- **Q11.** If the method is `POST`, the page supports it, and the request is
  not same-site proven, the status is 403.

Requests with another method are not checked.

### Postconditions: hooks

- **Q12.** The covering hooks run in the order of the list, each after the one
  before it has finished.
- **Q13.** A hook that does not cover the matched route does not run.
- **Q14.** No action, loader or render starts before every covering hook has
  returned `undefined`.
- **Q15.** If a hook returns a `Response`, that is the answer.
- **Q16.** After a hook has returned a `Response`, no later hook runs.
- **Q17.** No page function runs for a request that is answered by Q1, Q2, Q7
  or Q11.

### Postconditions: action and loader

- **Q18.** On a `POST` that every covering hook has let through, the action
  runs exactly once.
- **Q19.** On `GET` and `HEAD` no action runs.
- **Q20.** If the action returns a `Response`, that is the answer.
- **Q21.** After the action has returned a `Response`, the loader does not
  run.
- **Q22.** On a request that every covering hook has let through, and whose
  action, if one ran, has returned data, the page's loader runs exactly once.
- **Q23.** If the loader returns a `Response`, that is the answer.
- **Q24.** After the loader has returned a `Response`, nothing is rendered.
- **Q25.** `render` receives what the loader returned as `data`.
- **Q26.** `render` receives what the action returned as `actionData`. For
  `invalid(data)` that is the `data` inside.
- **Q27.** A rendered page has the status 422 if the action returned
  `invalid(data)`, and 200 otherwise.
- **Q28.** A rendered page has the string from `render` as its body.
- **Q29.** A rendered page has the `Content-Type` `text/html; charset=utf-8`.

On `HEAD` the body of Q28 is left out (Q10).

### Postconditions: input

- **Q30.** All page functions of one request receive the same `context`
  object.
- **Q31.** `route` and `params` are the result of `matchRoute`.
- **Q32.** Every `Set-Cookie` that a page function put into `headers` is in
  the response, next to the ones the response already has.
- **Q33.** Any other header that a page function put into `headers` is in the
  response, unless the response already has one of that name.

Q32 and Q33 hold for every response after the first page function has started,
also for a 500.

This is how a hook renews a session cookie on a response it does not make. The
alternative, hooks that wrap the rest (`next()`), would make Q14 depend on
every hook being written correctly.

### Postconditions: errors

- **Q34.** If a page function, `loadPage` or `render` throws, the status is
  500. This holds for a thrown `Response` too.
- **Q35.** No later step starts after something has thrown.
- **Q36.** The body of a 500 response is the same whatever was thrown.
- **Q37.** What was thrown is passed to `reportError` exactly once.

### Invariants

- **I1.** The handler never rejects. Whatever happens, there is a `Response`,
  also when `reportError` throws.
- **I2.** No state is shared between requests: `context`, `headers` and
  `params` are new objects for each one (constitutional invariant 4).
- **I3.** The module performs no I/O except through the ports.

## Helpers

### Preconditions

- **P7.** Without `external: true`, the `location` of `redirect()` is a path
  on this site.
- **P8.** With `external: true`, the `location` is an absolute `http:` or
  `https:` URL.

They are checked on every call, in production too
([0015](../decisions/0015-cheap-precondition-checks-stay-in-production.md)),
because the value may come from the request. A violation throws a `ContractError`, which inside a page
function leads to a 500 (Q34). Comparing only the first characters is not
enough for P7: browsers read `/\evil.com` as another site, and
`/.//evil.com` becomes `//evil.com` once it is normalised.

### Postconditions

- **Q38.** `redirect(location)` returns a `Response` whose `Location` is
  `location` as `URL` writes it. For a path that is the pathname, query and
  fragment, so `/café` becomes `/caf%C3%A9`.
- **Q39.** The status of `redirect()` is the one given, or 303 if none is.
- **Q40.** `notFound()` returns a `Response` with the status and the body of
  Q1.

## Threats handled

From the [threat model](../security.md).

| Threat | Clauses |
|---|---|
| T2. One request sees another request's data | I2 |
| T4. A guard is bypassed with another spelling of the URL | Q12, Q14 and the definition of "covers" |
| T5. The trailing-slash redirect leaves the site | Q4 |
| T6. Another site submits a form as the visitor | Q11 |
| T9. An error page shows a secret | Q36 |
| T11. A link decides where a redirect goes | P7 |

## Test cases

Each row becomes a test named after its clause. The pages are `/`, `/about`
(no action), `/login` (with an action), `/admin/users`, `/administrator` and
`/orders/[id]`. A hook covers `/admin`. A `POST` has
`Sec-Fetch-Site: same-origin` unless stated.

| Clause | Request or input | Expected |
|---|---|---|
| P1 | a copy of a table | throws |
| P2 | `under: 'admin'` | throws |
| P3 | `under: '/amdin'` | throws |
| P4 | `https://example.com/` | throws |
| P5 | the hook returns `false` | 500, no loader runs |
| P6 | the action returns nothing | 500 |
| P9 | the hook, action or loader returns `Response.error()` | 500, nothing later runs |
| P7 | `redirect('https://evil.com')`, `'//evil.com'`, `'/\evil.com'`, `'/<tab>/evil.com'` | throws |
| P7 | `redirect('/.//evil.com')`, `'/a/..//evil.com'` | throws |
| P7 | `redirect('about')`, `redirect('')` | throws |
| P7 | the action returns `redirect(next)`, `next` is `https://evil.com` | 500, no `Location` |
| P8 | `redirect('javascript:alert(1)', { external: true })`, `'/a'` | throws |
| P1–P9 | one violation of each with `NODE_ENV=production` | fails as without it |
| Q1 | `GET /missing`, `POST /missing` | 404 |
| Q1 | `GET /users//posts` | 404 |
| Q2, Q3 | `GET /about/?a=1` | 308 to `/about?a=1` |
| Q2, Q3 | `POST /login/` | 308 to `/login` |
| Q1 | `GET /missing/` | 404 |
| Q4 | `GET //evil.com/`, `GET /\evil.com/` | 404 |
| Q5 | `GET /about`, `POST /about` | `loadPage` is called once |
| Q6 | `GET /missing`, `GET /about/` | `loadPage` is not called |
| Q7, Q8 | `POST /about` | 405, `Allow: GET, HEAD` |
| Q7, Q8 | `DELETE /login` | 405, `Allow: GET, HEAD, POST` |
| Q9, Q10 | `HEAD /about` | status and headers of `GET`, no body |
| Q11 | `POST /login`, `Sec-Fetch-Site: cross-site` | 403 |
| Q11 | `POST /login`, `Sec-Fetch-Site: same-site` | 403 |
| Q11 | `POST /login`, only `Origin` of this site | the action runs |
| Q11 | `POST /login`, only `Origin: null` | 403 |
| Q11 | `POST /login`, neither header | 403 |
| Q11 | `POST /login`, `Origin` in `trustedOrigins` | the action runs |
| Q11 | `GET /login`, `Sec-Fetch-Site: cross-site` | 200 |
| Q12 | two covering hooks, the first one slow | the second starts after the first |
| Q13 | `GET /administrator` | the hook does not run |
| Q14, Q15 | `GET /%61dmin/users`, the hook answers 303 | 303, no loader runs |
| Q14 | `GET /admin/users`, a slow hook | the loader starts after it |
| Q16 | the first of two hooks answers 303 | the second does not run |
| Q17 | each request above that gives 308, 403, 404 or 405 | no page function runs |
| Q18, Q19 | `POST`, `GET` and `HEAD /login` | the action runs once, never, never |
| Q20, Q21 | the action returns `redirect('/')` | 303, no loader runs |
| Q22, Q25–Q27 | the action returns `invalid({ message })` | 422, rendered with `message` and the loader's data |
| Q23, Q24 | the loader returns `notFound()` | 404, nothing rendered |
| Q27–Q29 | `GET /about` | 200, the rendered HTML |
| Q30 | the hook sets `context.user` | the loader sees it |
| Q31 | `GET /orders/42` | `params` is `{ id: '42' }` |
| Q32 | the hook adds `Set-Cookie`, the action redirects with another | both cookies are in the response |
| Q32 | the hook adds `Set-Cookie`, the loader throws | 500 with the cookie |
| Q33 | the hook and the action's `Response` both set `Cache-Control` | the value of the `Response` |
| Q34–Q37 | `loadPage`, the hook, action, loader and `render` throw in turn | 500, same body, reported once, nothing later runs |
| Q34 | `DELETE /login`, `loadPage` throws | 500 |
| Q34 | the loader throws `redirect('/')` | 500 |
| Q38, Q39 | `redirect('/a?b=1#c')`, `redirect('/a', { status: 308 })` | 303 to `/a?b=1#c`, 308 to `/a` |
| Q38 | `redirect('/café')` | `Location: /caf%C3%A9` |
| Q38 | `redirect('https://example.com/', { external: true })` | `Location: https://example.com/` |
| Q27 | the action returns data without `invalid()` | 200, rendered with that data |
| Q40 | `notFound()` | status and body of `GET /missing` |
| I1 | `reportError` throws | 500 |
| I2 | two requests at the same time, different users | neither sees the other's data |
| I3 | | checked by the imports: nothing from Node, Vite or Riot |

## Not in this version

- **Several actions on one page.** Use a field in the form, or another page.
- **Layouts with their own loader.**
- **Routes without a page**, such as a JSON endpoint or a webhook. A webhook
  would fail Q11, since it comes from another server.

## Open questions

1. **Serialisable loader data**
   ([0006](../decisions/0006-mpa-first.md)). What counts, and how it is
   checked. Can wait for hydration, the first module that needs it.
2. **Custom 404 and 500 pages.** Can wait for server rendering. Until then
   the bodies are plain text.
3. **One `Response` for several requests.** A body can be read only once, so a
   `Response` made at module scope reaches the first visitor only. Today the
   second request gets a 500 if the first body has been read by then. If not,
   it gets a 200 whose body fails while it is sent, and `reportError` hears
   nothing. Recommended: take hold of the body when a `Response` is returned,
   so that returning it again is always a 500 that says why. This needs no
   state of its own: the stream itself knows that it is locked.

A development-only way to turn the check of Q11 off is noted under "Later" in
the [open questions](../open-questions.md).
