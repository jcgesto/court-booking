---
name: review-pull-request
description: >-
  Use when a pull request is to be reviewed, to decide whether it can be
  merged, needs changes, or needs the user to decide. Ends with a verdict
  label on the pull request. Not for merging it: that is the
  `merge-pull-request` skill.
---

# Review a pull request

## Who reviews

A subagent with a clean context reviews, never the session that wrote the
change: the review must not inherit the author's reasoning. Give it the pull
request's number and this skill; it returns its findings and the verdict.
The session that runs this skill sets the label, posts the comment and sends
any notification: the subagent has no `PushNotification` tool.

Before reading anything, note the commit under review:
`gh pr view <number> --json headRefOid`. The verdict is about that commit
only.

## What to check

- The description follows the `open-pull-request` skill.
- The change against the documents in `docs/` that cover it, and the rules in
  `.claude/rules/` for the files it touches.
- New behaviour has tests, and the description says what was not verified.
- Bugs: run `/code-review <number> --comment`, which posts its findings on the
  pull request as inline comments.

## Verdict

Exactly one of three labels. Set it and remove the other two in one call:
`gh pr edit <number> --add-label <verdict> --remove-label <the other two>`.

- `needs-user`, when any of these holds. It wins over the other two.
  - Anything in the review is unclear, or a decision is not covered by
    `docs/`.
  - The change departs from a document.
  - It changes personal data, payments or Stripe, authentication, or resolves
    an issue labelled `blocks-production`.
  - A migration drops or rewrites data.
  - It changes how agents work: `CLAUDE.md`, `AGENTS.md`, `.claude/`, or CI
    in `.github/`.
- `changes-requested`, when the review found something to fix.
- `approved`, when it found nothing to fix and there are no open questions.

Before setting it, check that the head is still the commit you noted. If it
moved, the review is stale: review again.

## Report it

Leave one comment on the pull request with the verdict:

- `approved`: the comment's first line is `Approved at <sha>`, with the full
  SHA you noted. `merge-pull-request` merges only that commit. For now the
  user merges approved pull requests: notify them with the `PushNotification`
  tool, one line under 200 characters with the number and the link, such as
  `PR #12 approved, merge it: https://github.com/…`.
- `changes-requested`: what has to change, pointing to the inline comments.
- `needs-user`: what the user has to decide, and why. Then notify the user
  with the `PushNotification` tool, one line under 200 characters, such as
  `PR #12 needs your decision: the migration drops the price column`, and
  stop.
