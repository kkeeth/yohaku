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
- **G2.** When a review ran and was read, the check fails if and only if it
  counts at least one Critical finding.
- **G3. The reviewer only reads and comments.** Claude may read files in the
  checkout and post line comments. It has no shell, cannot edit files and
  cannot reach the network. The job's token can read the repository and write
  pull request comments, nothing else. Code from the pull request is never
  executed.
- **G4.** The checklist used is the base branch's version. The pull request's
  own version is used only when the base branch has none.
- **G5.** No secret is exposed to a pull request from a fork. Such pull
  requests, drafts and runs started by Dependabot are skipped.
- **G6.** Each summary comment records the commit it reviewed. The next run
  reviews only what changed since that commit, and carries forward the
  previous findings that are still open. Only comments posted by the
  workflow's own token are trusted for this.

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
- The version of `CLAUDE.md` in the pull request is the one Claude loads.
  Someone with write access can therefore influence a review of their own pull
  request. People with write access are trusted; people without it are covered
  by G5.
- The actions are pinned to commit SHAs and have to be updated by hand until
  an update tool is set up.
