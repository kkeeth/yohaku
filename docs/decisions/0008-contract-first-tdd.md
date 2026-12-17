# 0008. Contract first, then tests, then code

Status: Accepted (2026-12-17)

## Context

The maintainer wants to settle what "correct" means before writing code, and
to understand every part of the result. Test-driven development gives the
rhythm. Design by contract gives the vocabulary for stating correctness:

- a **precondition** is what the caller must guarantee,
- a **postcondition** is what the module guarantees in return,
- an **invariant** is what stays true throughout.

## Decision

Each module is built in this order:

1. **Contract.** A document in `docs/contracts/` lists the module's
   preconditions, postconditions and invariants, each with an identifier.
2. **Tests.** Every postcondition and invariant becomes at least one test,
   named after its identifier.
3. **Implementation.** Code is written until the tests pass.

Contracts are expressed three ways, in order of preference:

1. **Types**, where TypeScript can state the clause.
2. **Tests**, for every postcondition and invariant.
3. **Run-time checks in development**, for preconditions on values that come
   from application code (for example "a loader returns a serialisable
   value"). These are removed from production builds.

No implementation is written for a module whose contract is not `Accepted`.

## Consequences

- Review happens on the contract, where a misunderstanding is cheap to fix.
- The test suite documents behaviour clause by clause.
- A behaviour change starts with a change to the contract.
- The format is defined in [contracts/README](../contracts/README.md).
