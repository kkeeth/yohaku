# 0007. Onion architecture with three layers

Status: Accepted (2026-12-17)

## Context

The code needs a structure that keeps the understandable part (routing rules,
the request lifecycle) separate from the part that deals with tools (the file
system, Vite, Node, Riot's renderer).

Onion architecture gives one rule — dependencies point inward — and little
else, which suits a small codebase. It pairs well with contract programming:
the onion says which way dependencies go, and contracts say what is promised
at each boundary. The two do not overlap.

A framework has no business domain, so the usual four or more layers would be
ceremony.

## Decision

Three layers: **core**, **application**, **adapters**, as described in
[architecture](../architecture.md). A layer imports only from layers inside
it. The application layer defines ports; adapters implement them.

## Consequences

- Core code is pure and trivially testable.
- An adapter can be replaced without touching the layers inside it, and the
  replacement is checked by the same contract tests.
- The import rule should be enforced mechanically, not by review. The
  mechanism is an [open question](../open-questions.md).
- Adding a fourth layer requires a new decision record.
