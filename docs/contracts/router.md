# Contract: Router

Status: Draft (2026-12-17)

## Purpose

Decide which route, if any, handles a URL path, and extract the parameters
from it. The router is in the core layer: pure, with no I/O.

Turning files in `pages/` into patterns is a separate adapter and is not part
of this contract.

## Terms

- A **pattern** is a string such as `/`, `/about` or `/users/[id]`.
- A pattern is a sequence of **segments** separated by `/`.
- A **static segment** is literal text: `users`.
- A **parameter segment** is a name in brackets: `[id]`.
- The **shape** of a pattern is the pattern with every parameter name
  removed: `/users/[id]` and `/users/[name]` both have the shape `/users/[]`.

```
/users/[id]/posts        pattern
 └─┬─┘ └┬─┘ └─┬─┘
static param static      segments
```

A static route matches one path. A route with a parameter matches many:
`/users/[id]` handles `/users/1`, `/users/2`, and so on.

## Interface

```ts
interface Route {
  readonly pattern: string
}

interface RouteTable {
  readonly routes: readonly Route[]
}

interface Match {
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
}

function createRouteTable(patterns: readonly string[]): RouteTable

function match(table: RouteTable, pathname: string): Match | null
```

Validation happens once, in `createRouteTable`. `match` can then assume a
valid table.

## `createRouteTable`

### Preconditions

- **P1.** Every pattern starts with `/`.
- **P2.** No pattern other than `/` ends with `/`.
- **P3.** No pattern contains an empty segment (`//`).
- **P4.** Every segment is either a static segment or a parameter segment —
  brackets appear only as a matching pair around a whole segment.
- **P5.** A parameter name is a valid JavaScript identifier.
- **P6.** A parameter name appears at most once in a pattern.
- **P7.** No two patterns have the same shape.

Unlike other preconditions, these are checked in production too: a bad route
table must stop the application at start-up. A violation throws a
`ContractError` naming the clause and the offending pattern.

### Postconditions

- **Q1.** The table contains exactly one route per input pattern.
- **Q2.** Each route's `pattern` equals the input pattern it came from.

## `match`

### Preconditions

- **P8.** `table` was returned by `createRouteTable`.
- **P9.** `pathname` starts with `/`.
- **P10.** `pathname` contains neither `?` nor `#`. The caller passes
  `new URL(request.url).pathname`, not the whole URL.

### Postconditions

A route **matches** a pathname when both have the same number of segments,
every static segment equals the pathname segment in the same position, and
every parameter segment faces a non-empty pathname segment.

- **Q3.** The result is `null` if and only if no route in the table matches.
- **Q4.** If the result is not `null`, `result.route` is a route of the table
  and it matches `pathname`.
- **Q5.** `result.params` has exactly the parameter names of
  `result.route.pattern` as its keys — no more, no fewer.
- **Q6.** Each value in `result.params` is the pathname segment in the
  position of that parameter.
- **Q7.** Replacing each parameter segment of `result.route.pattern` with its
  value from `result.params` yields `pathname`.
- **Q8.** When several routes match, the result is the most specific one.
  Compare two matching routes segment by segment from the left; at the first
  position where one has a static segment and the other a parameter, the one
  with the static segment is more specific.

Q8 always picks exactly one route. Two different routes that match the same
pathname have the same length and, because of P7, different shapes, so there
is a first position where one is static and the other is a parameter.

### Invariants

- **I1.** `match` is deterministic: the same table and pathname always give an
  equal result.
- **I2.** The result does not depend on the order of the patterns passed to
  `createRouteTable`.
- **I3.** `match` does not modify `table`.
- **I4.** `match` performs no I/O and reads no state other than its arguments.

## Test cases

Each row becomes a test named after its clause.

### `createRouteTable`

| Clause | Input patterns | Expected |
|---|---|---|
| P1 | `about` | throws |
| P2 | `/about/` | throws |
| P2 | `/` | accepted |
| P3 | `/users//posts` | throws |
| P4 | `/users/[id` | throws |
| P4 | `/users/user-[id]` | throws |
| P5 | `/users/[1d]` | throws |
| P6 | `/[id]/posts/[id]` | throws |
| P7 | `/users/[id]`, `/users/[name]` | throws |
| P7 | `/about`, `/about` | throws |
| Q1, Q2 | `/`, `/about`, `/users/[id]` | table with those three patterns |

### `match`

Table for these cases, unless stated: `/`, `/about`, `/users/new`,
`/users/[id]`, `/users/[id]/posts/[postId]`.

| Clause | Pathname | Expected |
|---|---|---|
| Q3 | `/missing` | `null` |
| Q3 | `/users` | `null` (segment count differs) |
| Q3 | `/users/1/posts` | `null` (segment count differs) |
| Q4 | `/` | route `/`, params `{}` |
| Q4 | `/about` | route `/about`, params `{}` |
| Q5, Q6 | `/users/42` | route `/users/[id]`, params `{ id: '42' }` |
| Q5, Q6 | `/users/42/posts/7` | params `{ id: '42', postId: '7' }` |
| Q7 | every non-null case above | substituting params gives the pathname back |
| Q8 | `/users/new` | route `/users/new`, not `/users/[id]` |
| Q8 | `/a/b` with table `/[x]/b`, `/a/[y]` | route `/a/[y]` (static at the first differing position) |
| I1 | any | two calls give equal results |
| I2 | any, with the patterns shuffled | same result as unshuffled |
| I3 | any | table is deeply equal before and after |

Q7 and I2 are good candidates for property-based tests: generate a table and a
pathname, and check the clause for all of them.

## Open questions

These are deliberately not settled in this draft. Each needs an answer before
the contract can be `Accepted`.

1. **Trailing slash.** Is `/about/` the same page as `/about`, a redirect, or
   a 404? The draft makes it a non-match (`null`), leaving the policy to the
   application layer.
2. **Percent-encoding.** Is `params.id` for `/users/a%20b` the raw `a%20b` or
   the decoded `a b`? Decoding breaks Q7 as written, so the clause would need
   rewording.
3. **Case sensitivity.** The draft is case-sensitive: `/About` does not match
   `/about`.
4. **Catch-all segments.** `[...rest]` matching any number of segments is
   common (for example a 404 page or a docs tree). It is left out of the first
   version; adding it changes the definition of "matches" and extends Q8.
5. **Optional segments and groups.** Left out. No current need.
6. **P8 enforcement.** Should `RouteTable` be an opaque branded type so that
   P8 is checked by the compiler?
