# 0006. Multi-page first, client navigation later

Status: Accepted (2026-12-17)

## Context

A client router makes navigation feel faster and lets state survive between
pages. It also brings history management, scroll restoration, focus handling,
and a second code path for loading data. Cross-document view transitions now
cover much of the visual benefit using the platform alone.

For application-style sites the demand for client navigation is real, so
ruling it out permanently would be a mistake.

## Decision

The first version is a multi-page application: every navigation is a document
request, handled by the browser.

Client navigation is not built now, but nothing may be designed in a way that
prevents adding it later as an opt-in enhancement. In practice: a loader's
result must be serialisable, so that it could one day be fetched as data
instead of rendered as HTML.

## Consequences

- No client router to build, test or ship.
- Loader results are restricted to serialisable values from the start.
- State does not survive navigation except through the server (session,
  database) or the URL.
