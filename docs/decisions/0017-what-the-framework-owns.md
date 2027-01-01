# 0017. What the framework owns and what the application owns

Status: Proposed (2027-01-01)

## Context

Request handling has to draw a line. Some checks belong in the framework, so
that an application gets them without asking. Others depend on what the
application is about. Without a stated rule, every new feature reopens the
question, and the framework grows by whatever was asked for last.

## Decision

The framework owns what can be judged without knowing the application. The
application owns what cannot.

| Framework | Application |
|---|---|
| Malformed URLs and control characters | Who is logged in |
| Cross-site form posts ([0020](./0020-csrf-protection-is-on-by-default.md)) | Who may see or change what |
| The order hook, action, loader ([0019](./0019-hooks-guard-route-patterns.md)) | Whether a submitted value is valid |
| Keeping error details out of the response | Limits on how often a visitor may call |

For what the application owns, the framework provides the place to put it.

## Consequences

- A proposal for a new check starts with this question: can it be judged from
  the request and the route table alone?
- Passing the hooks does not make a request safe in every respect. Whether
  `/users/43` belongs to the visitor is known only where the data is read, so
  the loader checks it.
- The [threat model](../security.md) already divides the work this way.
