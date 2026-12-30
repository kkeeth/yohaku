# Contract: Router

Status: Accepted (2026-12-30)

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
- The **segments of a pathname** are the pieces between its `/` characters.
  `/` has none. `/about/` has two: `about` and an empty one.
- A **decoded segment** is a pathname segment after `decodeURIComponent`.
- A **control character** is a character of the Unicode category `Cc`: U+0000
  to U+001F and U+007F to U+009F. It includes the null character, tab and the
  line breaks.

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

// Exported as a type only.
declare class RouteTable {
  readonly #checked
  readonly routes: readonly Route[]
}

interface Match {
  readonly route: Route
  readonly params: Readonly<Record<string, string>>
}

function createRouteTable(patterns: readonly string[]): RouteTable

function matchRoute(table: RouteTable, pathname: string): Match | null
```

Validation happens once, in `createRouteTable`. `matchRoute` can then assume a
valid table.

`RouteTable` has a private field, which code outside the class cannot add. An
object that `createRouteTable` did not make is therefore not a `RouteTable`,
both for the compiler and at run time
([0016](../decisions/0016-route-tables-are-checked-at-run-time.md)).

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
- **P11.** No pattern contains a control character. Such a route could never
  match (Q11).

These are checked in production too, like P8–P10
([0015](../decisions/0015-cheap-precondition-checks-stay-in-production.md)):
a bad route table must stop the application at start-up. A violation throws
a `ContractError` naming the clause and the offending pattern.

### Postconditions

- **Q1.** The table contains exactly one route per input pattern.
- **Q2.** Each route's `pattern` equals the input pattern it came from.

## `matchRoute`

### Preconditions

- **P8.** `table` was returned by `createRouteTable`. A copy of a table does
  not count.
- **P9.** `pathname` starts with `/`.
- **P10.** `pathname` contains neither `?` nor `#`. The caller passes
  `new URL(request.url).pathname`, not the whole URL.

P9 and P10 together say that `pathname` has the form of `URL.pathname`. The
router does not repair other strings: `about` is not read as `/about`.

P8, P9 and P10 are checked on every call, in production too
([0015](../decisions/0015-cheap-precondition-checks-stay-in-production.md)).
A violation throws a `ContractError` naming the clause and, for P9 and P10,
the pathname; for P8, the kind of value received. The checks cost almost
nothing, and without them a bad argument gives a wrong match instead of an
error: `xabout` would match `/about`, and `/users/42?tab=1` would give `id`
the value `42?tab=1`.

### Postconditions

A pathname is **decodable** when every one of its segments can be decoded.

A route **matches** a pathname when the pathname is decodable, no decoded
segment contains a control character, both have the same number of segments,
every static segment equals the decoded segment in the same position, and
every parameter segment faces a non-empty decoded segment. Comparison is exact
and case-sensitive.

Decoding happens after splitting, so an encoded slash (`%2F`) never separates
segments ([0011](../decisions/0011-route-parameters-are-decoded.md)).

- **Q3.** The result is `null` if and only if no route in the table matches.
- **Q4.** If the result is not `null`, `result.route` is a route of the table
  and it matches `pathname`.
- **Q5.** `result.params` has exactly the parameter names of
  `result.route.pattern` as its keys — no more, no fewer.
- **Q6.** Each value in `result.params` is the decoded segment in the
  position of that parameter. It is untrusted input
  ([threat model](../security.md)): the router decodes it but does not
  sanitise it, so it can be `<script>` or `../../etc/passwd`. Code that puts
  it into HTML, a file path or a query must make it safe there.
- **Q7.** Replacing each parameter segment of `result.route.pattern` with its
  value from `result.params` yields the decoded segments of `pathname`, in
  order.
- **Q8.** When several routes match, the result is the most specific one.
  Compare two matching routes segment by segment from the left; at the first
  position where one has a static segment and the other a parameter, the one
  with the static segment is more specific.

- **Q9.** If `pathname` is not decodable, the result is `null`.
- **Q10.** If `pathname` ends with `/`, the result is `null`. The root, `/`,
  is the only exception.
- **Q11.** If a decoded segment of `pathname` contains a control character,
  the result is `null`.

Q8 always picks exactly one route. Two different routes that match the same
pathname have the same length and, because of P7, different shapes, so there
is a first position where one is static and the other is a parameter.

Q9, Q10 and Q11 follow from the definition of "matches" and from Q3. They are
stated separately because other modules rely on them: request handling
redirects a trailing slash
([0010](../decisions/0010-one-url-per-page-no-trailing-slash.md)), a malformed
path must end as a 404, not as an exception, and a loader never receives a
control character in a parameter.

Q11 rejects control characters because a page address has no use for them,
while a null character or a line break can do harm in a file path, a header or
a log. `<script>` and `../` are not rejected: they can be part of a search
term or a file name, and only the code that uses the value knows how to make
it safe (Q6).

### Invariants

- **I1.** `matchRoute` is deterministic: the same table and pathname always give an
  equal result.
- **I2.** The result does not depend on the order of the patterns passed to
  `createRouteTable`.
- **I3.** `matchRoute` does not modify `table`.
- **I4.** `matchRoute` performs no I/O and reads no state other than its arguments.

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
| P5 | `/docs/[...rest]` | throws (catch-all is not supported) |
| P6 | `/[id]/posts/[id]` | throws |
| P7 | `/users/[id]`, `/users/[name]` | throws |
| P7 | `/about`, `/about` | throws |
| P11 | `/a`, a line break and `b` | throws |
| Q1, Q2 | `/`, `/about`, `/users/[id]` | table with those three patterns |

### `matchRoute`

Table for these cases, unless stated: `/`, `/about`, `/users/new`,
`/users/[id]`, `/users/[id]/posts/[postId]`.

| Clause | Pathname | Expected |
|---|---|---|
| P8 | any, with the table `{ routes: [] }` cast to `RouteTable` | throws |
| P8 | any, with a copy of a genuine table | throws |
| P8 | any, with `null` as the table | throws |
| P9 | `about` | throws |
| P10 | `/users/42?tab=1` | throws |
| P10 | `/about#team` | throws |
| Q3 | `/missing` | `null` |
| Q3 | `/users` | `null` (segment count differs) |
| Q3 | `/users/1/posts` | `null` (segment count differs) |
| Q3 | `/About` | `null` (case differs) |
| Q4 | `/` | route `/`, params `{}` |
| Q4 | `/about` | route `/about`, params `{}` |
| Q5, Q6 | `/users/42` | route `/users/[id]`, params `{ id: '42' }` |
| Q5, Q6 | `/users/42/posts/7` | params `{ id: '42', postId: '7' }` |
| Q6 | `/users/a%20b` | params `{ id: 'a b' }` |
| Q6 | `/users/a%2Fb` | route `/users/[id]`, params `{ id: 'a/b' }` (one segment) |
| Q4 | `/caf%C3%A9` with table `/café` | route `/café` |
| Q7 | every non-null case above | substituting params gives the decoded segments back |
| Q8 | `/users/new` | route `/users/new`, not `/users/[id]` |
| Q8 | `/a/b` with table `/[x]/b`, `/a/[y]` | route `/a/[y]` (static at the first differing position) |
| Q9 | `/users/%E0%A4%A` | `null` |
| Q10 | `/about/` | `null` |
| Q10 | `/users/42/` | `null` |
| Q11 | `/users/a%00b` | `null` |
| Q11 | `/users/a%0D%0Ab` | `null` |
| Q11 | `/users/%7F` | `null` |
| Q11 | `/users/%C2%85` | `null` (U+0085) |
| Q11 | `/users/%2500` | params `{ id: '%00' }` (decoded once, so it is plain text) |
| I1 | any | two calls give equal results |
| I2 | any, with the patterns shuffled | same result as unshuffled |
| I3 | any | table is deeply equal before and after |

Q7 and I2 are good candidates for property-based tests: generate a table and a
pathname, and check the clause for all of them.

## Not in this version

- **Catch-all segments** (`[...rest]`, matching any number of segments). No
  current need. Adding them changes the definition of "matches" and extends
  Q8. Until then P5 rejects the syntax, so it stays free for later.
- **Optional segments and groups.** No current need.

## Open questions

1. **P5 and reserved words.** "A valid JavaScript identifier" can be read two
   ways. The implementation accepts any identifier *name*, which includes
   reserved words such as `class`; `/tags/[class]` is a valid pattern. That
   is harmless as long as a parameter name is only a property key
   (`params.class`). Decide whether P5 should say so, or reject reserved
   words.

The questions of the draft were settled as follows.

| Question | Answer |
|---|---|
| Trailing slash | Matches nothing (Q10). Request handling redirects ([0010](../decisions/0010-one-url-per-page-no-trailing-slash.md)) |
| Percent-encoding | Parameters are decoded ([0011](../decisions/0011-route-parameters-are-decoded.md)) |
| Case sensitivity | Case-sensitive |
| Catch-all, optional segments | Not in this version |
| P8 enforcement | A private field, checked by the compiler and at run time ([0016](../decisions/0016-route-tables-are-checked-at-run-time.md)) |
