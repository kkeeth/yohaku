# Constitution

Status: Accepted (2026-12-17)

These four invariants hold for the framework as a whole. No module, option or
plugin may break them. A feature that cannot be built without breaking one is
not built.

They are different from the invariants inside a module contract. A module
invariant describes one module ("`matchRoute` is deterministic"). A constitutional
invariant describes every application built with the framework.

## 1. Server-only code never reaches the browser

Code that runs only on the server — loaders, actions, hooks, and anything they
import — is never included in a client bundle.

**Why.** Server code holds secrets and talks to the database. If the build can
leak it, every developer has to audit every bundle. The framework must make the
leak impossible, not merely unlikely.

**How it will be verified.** A build test: build a fixture application whose
server code contains a marker string, then assert that no client asset contains
the marker.

## 2. No JavaScript is shipped for a component that has not opted in

A component is rendered to HTML on the server. Its JavaScript is sent to the
browser only if the component is explicitly marked for hydration.

**Why.** The default should cost nothing. Making a page heavier takes a visible
step; keeping it light takes none.

**How it will be verified.** A build test: a fixture page with no opted-in
component produces a response with no `<script>` element and no client assets.

## 3. Every page and every form works without JavaScript

With JavaScript disabled in the browser, every page still renders, every link
still navigates, and every form still submits and shows its result, including
validation errors.

Behaviour that a component adds by opting in to hydration (a dropdown, a live
counter) is outside this guarantee. Reading and writing data is inside it.

**Why.** If the application works as plain HTML over HTTP, the server is the
only place where correctness and authorisation have to hold. JavaScript becomes
an enhancement and stops being a dependency.

**How it will be verified.** End-to-end tests against the handler using only
`Request` and `Response`: a `GET` returns complete HTML, a form `POST` returns a
redirect or a re-rendered page.

## 4. No state is shared between requests

Handling one request never reads or writes state created while handling
another. Anything request-specific lives in a context object created for that
request and discarded after it.

**Why.** On a server, module-level state is shared by every user. A reactive
store at module scope leaks one user's data to the next.

**How it will be verified.** A concurrency test: run two requests with
different data through the handler at the same time and assert that neither
response contains the other's data.

## Amending the constitution

An invariant is added, changed or removed only by a decision record in
[`decisions/`](./decisions/) that states what changes and why. This file is
then updated in the same pull request.
