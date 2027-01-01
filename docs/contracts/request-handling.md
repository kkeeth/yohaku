# Contract: Request handling

Status: Draft (2027-01-01)

## Purpose

Turn a `Request` into a `Response`: find the page, run its hooks, action and
loader in a fixed order, and have the page rendered. This is the application
layer ([0004](../decisions/0004-core-is-request-to-response.md),
[0007](../decisions/0007-onion-architecture-three-layers.md)). It does no I/O
of its own.

It relies on decisions [0017](../decisions/0017-what-the-framework-owns.md) to
[0021](../decisions/0021-no-session-management.md), which are still proposed.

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

| `under` | Covers | Does not cover |
|---|---|---|
| `/` | every route | |
| `/admin` | `/admin`, `/admin/users` | `/administrator`, `/[section]/users` |
| `/users/[id]` | `/users/[userId]/posts` | `/users/new` |

## Order

```
Request
  ├─ no route ─────────────── trailing slash? ─▶ 308, otherwise 404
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

function redirect(location: string, status?: 303 | 307 | 308): Response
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

export async function loader({ params, context }) {
  const order = await db.findOrder(params.id)
  if (order?.ownerId !== context.user.id) return notFound()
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

They are checked on every call, in production too. A violation is handled like
a thrown error, with a `ContractError` as the error.

### Postconditions: which page

- **Q1.** If no route matches and Q2 does not apply, the status is 404.
- **Q2.** If the pathname is not `/`, ends with `/`, and matches a route
  without that last `/`, the status is 308 and `Location` is the shorter
  pathname followed by the query string.
- **Q3.** The `Location` of Q2 never leads to another origin.

Q3 follows from Q2: `//evil.com` has an empty segment, so it matches no route
and the answer to `//evil.com/` is 404. It is stated separately because it is
what T5 of the [threat model](../security.md) asks for. Repeated slashes are
not repaired: `/users//posts` is 404.

### Postconditions: method

A page supports `GET` and `HEAD`, and `POST` if it has an action.

- **Q4.** If a route matches and the page does not support the method, the
  status is 405.
- **Q5.** A 405 response has an `Allow` header listing the methods the page
  supports.
- **Q6.** The answer to `HEAD` has the status and the headers that `GET` would
  have, and no body.

### Postconditions: where a post comes from

- **Q7.** If a page supports `POST` and the request is not same-site proven,
  the status is 403.

### Postconditions: hooks

- **Q8.** The covering hooks run in the order of the list, each after the one
  before it has finished.
- **Q9.** A hook that does not cover the matched route does not run.
- **Q10.** No action, loader or render starts before every covering hook has
  returned `undefined`.
- **Q11.** If a hook returns a `Response`, that is the answer, and no later
  hook runs.
- **Q12.** No page function runs for a request that is answered by Q1, Q2, Q4
  or Q7.

### Postconditions: action and loader

- **Q13.** On `POST` the action runs exactly once.
- **Q14.** On `GET` and `HEAD` no action runs.
- **Q15.** If the action returns a `Response`, that is the answer, and the
  loader does not run.
- **Q16.** If the page is going to be rendered and has a loader, the loader
  runs exactly once, after the action if there is one.
- **Q17.** If the loader returns a `Response`, that is the answer, and nothing
  is rendered.
- **Q18.** `render` receives what the loader returned as `data`, and what the
  action returned as `actionData`. For `invalid(data)` that is the `data`
  inside.
- **Q19.** A rendered page has the status 422 if the action returned
  `invalid(data)`, and 200 otherwise.
- **Q20.** A rendered page has the string from `render` as its body and
  `text/html; charset=utf-8` as its `Content-Type`.

### Postconditions: input

- **Q21.** All page functions of one request receive the same `context`
  object.
- **Q22.** `route` and `params` are the result of `matchRoute`.
- **Q23.** Every header a page function put into `headers` is in the response,
  whichever step produced it. `Set-Cookie` is added to the ones already there.
  For any other name, a value the `Response` already has is kept.

### Postconditions: errors

- **Q24.** If a page function or a port throws, the status is 500. This holds
  for a thrown `Response` too.
- **Q25.** No later step starts after something has thrown.
- **Q26.** The body of a 500 response is the same whatever was thrown.
- **Q27.** What was thrown is passed to `reportError` exactly once.

### Postconditions: helpers

- **Q28.** `redirect(location)` returns a `Response` with that `Location` and
  the status 303, or the status it was given.
- **Q29.** `notFound()` returns the same answer as Q1.

### Invariants

- **I1.** The handler never rejects. Whatever happens, there is a `Response`,
  also when `reportError` throws.
- **I2.** No state is shared between requests: `context`, `headers` and
  `params` are new objects for each one (constitutional invariant 4).
- **I3.** The module performs no I/O except through the ports.

## Threats handled

From the [threat model](../security.md).

| Threat | Clauses |
|---|---|
| T2. One request sees another request's data | I2 |
| T4. A guard is bypassed with another spelling of the URL | Q8, Q10 and the definition of "covers" |
| T5. The trailing-slash redirect leaves the site | Q3 |
| T6. Another site submits a form as the visitor | Q7 |
| T9. An error page shows a secret | Q26 |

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
| Q1 | `GET /missing`, `POST /missing` | 404 |
| Q1 | `GET /users//posts` | 404 |
| Q2 | `GET /about/?a=1` | 308 to `/about?a=1` |
| Q2 | `POST /login/` | 308 to `/login` |
| Q2 | `GET /missing/` | 404 |
| Q3 | `GET //evil.com/`, `GET /\evil.com/` | 404 |
| Q4, Q5 | `POST /about` | 405, `Allow: GET, HEAD` |
| Q4, Q5 | `DELETE /login` | 405, `Allow: GET, HEAD, POST` |
| Q6 | `HEAD /about` | as `GET`, empty body |
| Q7 | `POST /login`, `Sec-Fetch-Site: cross-site` | 403 |
| Q7 | `POST /login`, `Sec-Fetch-Site: same-site` | 403 |
| Q7 | `POST /login`, only `Origin` of this site | the action runs |
| Q7 | `POST /login`, only `Origin: null` | 403 |
| Q7 | `POST /login`, neither header | 403 |
| Q7 | `POST /login`, `Origin` in `trustedOrigins` | the action runs |
| Q8 | two covering hooks, the first one slow | the second starts after the first |
| Q9 | `GET /administrator` | the hook does not run |
| Q10 | `GET /%61dmin/users`, the hook answers 303 | 303, no loader runs |
| Q10 | `GET /admin/users`, a slow hook | the loader starts after it |
| Q11 | the first of two hooks answers 303 | 303, the second does not run |
| Q12 | each request above that gives 308, 403, 404 or 405 | no page function runs |
| Q13, Q14 | `POST`, `GET` and `HEAD /login` | the action runs once, never, never |
| Q15 | the action returns `redirect('/')` | 303, no loader runs |
| Q16, Q18, Q19 | the action returns `invalid({ message })` | 422, rendered with `message` and the loader's data |
| Q17 | the loader returns `notFound()` | 404, nothing rendered |
| Q19, Q20 | `GET /about` | 200, HTML |
| Q21 | the hook sets `context.user` | action and loader see it |
| Q22 | `GET /orders/42` | `params` is `{ id: '42' }` |
| Q23 | the hook adds `Set-Cookie`, the action redirects with another | both cookies are in the response |
| Q23 | the hook adds `Set-Cookie`, the loader throws | 500 with the cookie |
| Q24–Q27 | the hook, `loadPage`, action, loader and `render` throw in turn | 500, same body, reported once, nothing later runs |
| Q24 | the loader throws `redirect('/')` | 500 |
| Q28 | `redirect('/a')`, `redirect('/a', 308)` | 303, 308 |
| Q29 | `notFound()` | status and body of `GET /missing` |
| I1 | `reportError` throws | 500 |
| I2 | two requests at the same time, different users | neither sees the other's data |
| I3 | | checked by the imports: nothing from Node, Vite or Riot |

## Not in this version

- **Several actions on one page.** Use a field in the form, or another page.
- **Layouts with their own loader.**
- **Routes without a page**, such as a JSON endpoint or a webhook. A webhook
  would fail Q7, since it comes from another server.

## Open questions

The first five are details that came up while writing. Each has a
recommendation, which the text above follows where it can.

1. **A `POST` with neither header.** Current browsers always send at least
   one, so it is a very old browser or not a browser. Recommended: 403.
   Letting it through would be harmless in most cases, but "no proof, no
   write" is easier to rely on.
2. **Turning the check of Q7 off.** Recommended: no option.
   `trustedOrigins` covers the known needs.
3. **`headers` on the input.** A hook that renews a session has to set a
   cookie on a response it does not make. Recommended: as in Q23. The
   alternative, hooks that wrap the rest (`next()`), makes Q10 depend on
   every hook being written correctly.
4. **Data from an action without `invalid()`.** Recommended: render with
   status 200, for example for a search form that posts. The alternative is to
   allow only a `Response` or `invalid()`.
5. **`redirect()` to another site.** `redirect(form.get('next'))` lets a
   crafted link send visitors anywhere. Recommended: `redirect()` accepts only
   a path on this site, and another site needs an explicit option. This is not
   in the clauses yet.
6. **Names of clauses across modules.** `ContractError` carries `'P1'`, and
   now two contracts have a P1. Recommended: put the module into the message.
7. **Serialisable loader data**
   ([0006](../decisions/0006-mpa-first.md)). What counts, and how it is
   checked. Can wait for hydration, the first module that needs it.
8. **Custom 404 and 500 pages.** Can wait for server rendering. Until then
   the bodies are plain text.
