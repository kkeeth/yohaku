# Contracts

One file per module. A contract is written and accepted before the module's
tests, and the tests before its code
([0008](../decisions/0008-contract-first-tdd.md)).

## Format

Every contract has these sections.

| Section | Content |
|---|---|
| Status | Draft, Proposed or Accepted, with a date |
| Purpose | One or two sentences: what the module is for |
| Interface | The types and function signatures |
| Preconditions | What the caller must guarantee. Identifiers `P1`, `P2`, … |
| Postconditions | What the module guarantees. Identifiers `Q1`, `Q2`, … |
| Invariants | What is always true. Identifiers `I1`, `I2`, … |
| Test cases | Concrete examples, each tied to a clause |
| Open questions | What this contract leaves undecided |

## Rules

- **A clause is one checkable statement.** If it needs "and", split it.
- **Every `Q` and `I` has at least one test**, named after it:
  `test('Q4: a static segment beats a parameter', …)`.
- **A violated precondition is the caller's bug.** In development the module
  throws a `ContractError` naming the clause: its `module` property holds the
  contract (`'router'`), its `clause` property the identifier (`'P1'`), and
  its message starts with both and includes the offending input. The
  module's behaviour in production when a precondition is violated is
  unspecified, unless the contract says otherwise.
- **A violated postcondition or invariant is this module's bug.**
- Module invariants are local. The framework-wide invariants are in the
  [constitution](../constitution.md).

## Index

| Module | Layer | Status | Code |
|---|---|---|---|
| [Router](./router.md) | core | Accepted | `src/core/router.ts` |
| [Request handling](./request-handling.md) | application | Accepted | `src/application/request-handling.ts` |
