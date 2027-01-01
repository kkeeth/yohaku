# 0022. redirect() stays on the site unless told otherwise

Status: Proposed (2027-01-01)

## Context

A login page often sends the visitor back to where they came from:
`redirect(form.get('next'))`. The code does not show that the value comes from
whoever made the link. With `/login?next=https://evil.com`, a visitor logs in
on the real site and lands on a copy of it that asks for the password again.
This is known as an open redirect.

The framework can tell a path on this site from an address elsewhere without
knowing the application, so by
[0017](./0017-what-the-framework-owns.md) the check belongs to it.

## Decision

`redirect(location)` accepts only a path on this site. To leave the site, the
author says so at the call:

```ts
redirect('/orders')
redirect('https://accounts.example.com/login', { external: true })
```

Anything else throws a `ContractError`, in production too.

## Consequences

- A forgotten check on `next` ends in an error, not on another site.
- `external: true` can be searched for in a review. With a value from the
  request it is still unsafe; the option only makes that visible.
- Redirecting to another site takes a few more characters.
- An absolute URL of this site needs the option as well, because `redirect()`
  does not see the request. A path is shorter anyway.
- An application that wants to fall back to a default page for a bad `next`
  has to check the value itself.
- A `Response` made by hand is not checked.
