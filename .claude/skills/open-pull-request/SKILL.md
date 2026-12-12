---
name: open-pull-request
description: >-
  Use when work is to be delivered as a pull request: an agent task, or when
  the user asks for a PR. Covers the branch, the commits, the issue, the
  title and the description. Not for committing straight to the current
  branch when the user only asks for a commit.
---

# Open a pull request

## Branch

Open it from the branch the work was done on, which `implement-task` creates.
If the work is on `master`, create the branch first as that skill names it.

## Before opening it

- Run `pnpm lint` (which also checks the format), `pnpm check` and the tests
  related to the change. CI runs every suite.
- Update the documents in `docs/` that the change affects, in English and in
  Spanish (`.es.md`), in the same pull request.
- If the work comes from an issue, the description says `Closes #<number>`,
  so that merging closes it. If only part of it is done, say
  `Refs #<number>` instead, comment on the issue what is left, and say so in
  the description.

## Commits

Conventional commits, in English, with a short body that says why when the
change is not trivial. No AI attribution lines (`Co-Authored-By`, "Generated
with").

## Title

A conventional commit title, in English (`feat(reservations): …`). Pull
requests are merged with squash, so the title becomes the commit message on
`master`.

## Description

The title and the description become the squash commit, so write them for
someone reading `master`'s history. Sections, in this order; leave out the ones
that do not apply, except "How it was tested":

- **Summary**: what changes, functionally, for whoever uses the application.
- **Task**: the issue it resolves (`Closes #<number>`), or where the request
  came from.
- **What changes**: the main pieces, briefly.
- **Design decisions**: the decisions taken, the alternatives discarded and
  why. If a decision came from a conversation with the user, summarise it and
  say who decided what.
- **Documentation**: which documents were updated, or where the change departs
  from what a document says.
- **How it was tested**: tests added, which checks and suites were run, and
  what could not be verified. Say what was not checked; never imply it was.
- **Risks**: database migrations, new environment variables, breaking API
  changes, issues labelled `blocks-production` it touches.
- **Out of scope**: what was noticed but not done.

## Opening it

`gh pr create --base master` with the description through `--body-file -`.
Never as a draft unless asked. Do not merge it: merging is done by the
`merge-pull-request` skill. Report the URL.
