# 0013. AI review on pull requests

Status: Proposed (2026-12-17)

## Context

Review is meant to happen on the contract, where a misunderstanding is cheap
to fix ([0008](./0008-contract-first-tdd.md)). The project has one maintainer,
and much of the writing is done with an AI assistant. A second reader that
checks every pull request against the process, the constitution and the
contract format catches what the author and the assistant both missed.

The repository is public. A review that runs with a secret must not be
steerable by someone who can only open a pull request.

## Decision

A GitHub Actions workflow (`.github/workflows/ai-review.yml`) runs Claude on
every pull request against `main`, through `anthropics/claude-code-action`.
What it looks for is in `.claude/review/checklist.md`. It posts line comments
and one summary comment, and the check fails when a finding is Critical.

The workflow is not a framework module, so it has no file in
`docs/contracts/`. Its contract is stated here in the same vocabulary.

### Preconditions

- **P1.** The repository secret `CLAUDE_CODE_OAUTH_TOKEN` holds a valid Claude
  subscription token.
- **P2.** The workflow is triggered by `pull_request`, never by
  `pull_request_target`.

### Guarantees

- **G1. Fail closed.** If the review does not run to the end, or its result
  cannot be read, the check fails. A missing result is never treated as "no
  findings".
- **G2.** When a review ran and was read, the check fails if it counts at
  least one Critical finding. With no Critical finding, the check passes
  unless the summary cannot be posted.
- **G3. The reviewer only reads and comments.** Claude may read files in the
  checkout and post line comments. It has no shell and cannot edit files. Its
  only network access is the line-comment tool, which calls the GitHub API.
  The job's token can read the repository and write pull request comments,
  nothing else. The Claude Code configuration (`.claude/`, `.mcp.json`,
  `CLAUDE.md`) is taken from the base branch, so the pull request cannot add
  hooks or MCP servers that run during the review.
- **G4.** The checklist used is the base branch's version. The pull request's
  own version is used only when the base branch has none.
- **G5.** No secret is exposed to a pull request from a fork. Such pull
  requests, drafts and runs started by Dependabot are skipped.
- **G6.** Each summary comment records the commit it reviewed. The next run
  reviews only what changed since that commit, and carries forward the
  previous findings that are still open. Only comments by
  `github-actions[bot]` are trusted for this. Any workflow in this repository
  posts as that user, which is acceptable because only people with write
  access can add one.

### Scope of G3 and G4

On `pull_request`, GitHub runs the workflow file from the pull request. A pull
request that changes `.github/workflows/ai-review.yml` is therefore reviewed by
its own version of the workflow, and G3 and G4 hold only as far as that version
keeps them. Only people with write access can run such a version with the
secret (G5).

### Choices

- **Two rounds.** The first review covers the whole pull request and reports
  everything. Later reviews cover the changes since the last one and may not
  raise new findings on unchanged lines, unless they are Critical. This keeps
  a pull request from circling.
- **Inputs are prepared before Claude starts.** The diff, the pull request
  description, the checklist and the previous summary are written to files by
  a shell step. This is what makes G3 possible: the reviewer needs no `gh` or
  `git`.
- **Two models.** Contracts, decisions, the constitution, code and CI
  configuration are reviewed by the deeper model. A change that touches only
  other Markdown files is reviewed by the lighter one.
- **Documentation is always reviewed.** In this project the documents are the
  source of truth, so there is no shortcut for "wording only" changes.
- **Subscription token.** Reviews use the quota of the account that created
  the token. No API key is stored.

## Consequences

- The maintainer still reviews and merges. The AI review is a second reader,
  not an approver.
- A pull request from a fork gets no AI review (G5). The skipped job counts as
  passed if the check is made required, so the maintainer reviews those by
  hand.
- The check blocks a merge only if a ruleset on `main` makes `ai-review` a
  required check. That is a repository setting, not part of this record.
- G1–G6 are not covered by automated tests. They are checked by reading the
  workflow, and aspect 8 of the checklist asks the review to guard them when
  the workflow changes.
- Someone with write access can weaken the review of their own pull request
  by changing `.github/workflows/ai-review.yml`, or by writing instructions in
  a nested `CLAUDE.md` that Claude reads. People with write access are trusted;
  people without it are covered by G5. A change to the workflow is reviewed
  under aspect 8 of the checklist, and by the maintainer.
- The actions are pinned to commit SHAs and have to be updated by hand until
  an update tool is set up.
