# 0009. Project name

Status: Proposed (2026-12-17)

## Context

`riot-metaframework` is a placeholder. The project needs a name before it is
published.

### What the name should do

1. **Convey simplicity.** Riot.js was a statement that a front-end library can
   stay simple while the ecosystem grows complex. This project makes the same
   statement one level up.
2. **Lend itself to a logo.** A name that is a thing, with a shape or a
   colour, is easier to draw than a name that is a quality.
3. **Be available on npm.**
4. **Be easy to say and spell** for people who do not speak Japanese, if the
   name is Japanese.

A Japanese word is welcome. Hono ("flame") is the precedent: one short
Japanese noun, an obvious picture, and a plain-English tagline that says what
it is.

### Directions already ruled out

- **Synonyms of "riot"** (uproar, fracas, melee, *ikki*). They take the word
  literally. Riot's name is about challenging complexity, not about unrest.
- ***isseki*** ("a single stone", as in casting a stone). It came from the
  maintainer's own paraphrase of Riot's intent, not from Riot itself, and
  did not feel right.
- ***mizu*** ("water"), as a counterpart to Hono. Rejected on feel.

## Candidates

npm availability was checked on 2026-12-17.

| Name | Meaning | How it fits | Logo direction | npm |
|---|---|---|---|---|
| `kinari` | 生成り — unbleached, undyed cloth; the natural off-white colour | Nothing added, nothing processed: HTML as it is | Woven texture or a simple grid in off-white; the colour itself is the brand | free |
| `sunao` | 素直 — straightforward, honest | Follows the standards, does what it says, hides nothing | A single straight line | free |
| `yohaku` | 余白 — the empty space left on a page | Leaves things out on purpose; no JavaScript by default | A frame, mostly empty, with one small mark | free |
| `muku` | 無垢 — pure, unmixed; solid wood as opposed to veneer | The same material all the way through; no hidden machinery | Wood grain or tree rings | free |
| `hitoe` | 一重 — a single layer | One thin layer around Riot | One sheet of paper or cloth | free |
| `riotkit` | Riot + kit, after SvelteKit | Says what it is with no explanation | Hard to give its own shape; would derive from Riot's logo | free |

Already taken on npm: `enso`, `sumi`, `shizuku`, `ito`, `hane`, `nagi`,
`musubi`, `kanso`, `soboku`.

### Notes on `riotkit`

It is the most self-explanatory option, and the project does borrow from
SvelteKit. Against it:

- It reads as an official Riot.js project. SvelteKit carries Svelte's name
  because the Svelte team makes it. Using `riot` in the name of a personal
  project would warrant asking Riot's maintainer first.
- It has no picture of its own.
- It frames the project permanently as "the SvelteKit of Riot".

The descriptive job can be done by the tagline and npm keywords instead, the
way Hono does it: a distinct name, plus "the server-first kit for Riot.js".

## Recommendation

Not yet agreed. The assistant's suggestion, for the maintainer to accept or
reject:

1. **`kinari`** — it says "simple" without using the word, it is a thing with
   a colour, and an off-white mark would stand out among framework logos,
   which are mostly saturated.
2. **`sunao`** — closest to the design philosophy in words, weaker as a
   picture.

## Decision

Pending.

## Consequences

Once decided:

- rename the GitHub repository and the local directory,
- replace the working title in `README.md` and `docs/`,
- reserve the npm package name,
- remove the "Name" entry from [open questions](../open-questions.md).
