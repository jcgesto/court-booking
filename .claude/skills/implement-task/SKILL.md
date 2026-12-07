---
name: implement-task
description: >-
  Use to implement a task from start to pull request, given the task's
  identifier, or to fix a pull request that review left with
  `changes-requested`, given its number. Covers reading the task, when to stop
  and ask, the branch and worktree, tests and handing over to
  `open-pull-request`.
---

# Implement a task

Being started with a task or a pull request is the order to write the code,
tests and documentation it needs. Do not ask for permission at each step; ask
only when the task leaves something to decide (see "Stop and ask").

## The task

The argument identifies the work:

- A task: the number of an issue of the repository. Read the whole issue and
  its comments (`gh issue view <number> --comments`): the task is what it
  says, nothing more.
- A pull request number: fix what the review asked for (see "Fixing a pull
  request").

Read the documents in `docs/` that cover the task before planning, as
`CLAUDE.md` lists them.

## Stop and ask

Do not guess. Stop when the task is ambiguous, contradicts a document, or
needs a decision the documents do not cover. Ask the question in the session,
saying what needs deciding and the options you see, and notify the user with
the `PushNotification` tool, one line under 200 characters such as
`Task "Refund webhook" needs your decision: …`. Wait for the answer.

## Branch and worktree

Work in a worktree, so that the user's checkout is not touched:

1. Enter one with the `EnterWorktree` tool, named after the task's short
   description. It branches from `origin/master` and copies the files listed
   in `.worktreeinclude`, `.env` among them.
2. Name the branch: `git branch -m <type>/<short-description>`. Types:
   `feat`, `fix`, `refactor`, `docs`, `chore`, `ci`, `test`.
3. Run `pnpm install --package-import-method copy`. By default pnpm hard-links
   files from its store, so the worktree would share them with the main
   checkout; on Windows a file that any process has loaded, such as the
   editor's oxlint, cannot be deleted under any of its names, and the
   worktree could not be removed after the merge.

The database is the main checkout's container; never run `docker compose`
from the worktree. Compose names the project after the folder, so it would
start a second PostgreSQL on the same port. If the container is not running,
start it with the main checkout's file:
`docker compose -f <main checkout>/compose.yaml up -d --wait`, where the main
checkout is the folder that contains `git rev-parse --git-common-dir`.

## Implement

- Tests first, as "Testing strategy" in `docs/architecture.md` says: write
  the test, see it fail, then the code.
- Follow the rules in `.claude/rules/` for the files you touch.
- Commit as `open-pull-request` says.

When the work is done, open the pull request with the `open-pull-request`
skill. It runs the checks, updates the documents and links the issue.

## Fixing a pull request

When the pull request has `changes-requested`:

1. Enter a worktree with `EnterWorktree` as above, then check out the pull
   request's branch: `git fetch origin`, `git switch <branch>`. Delete the
   branch the worktree was created with (`git branch -d`); if git refuses,
   leave it. If the switch fails because the branch is checked out in another
   worktree, stop and tell the user which one. Run
   `pnpm install --package-import-method copy`, as above.
2. Read the review: the verdict comment
   (`gh pr view <number> --comments`) and the inline comments
   (`gh api repos/{owner}/{repo}/pulls/<number>/comments`).
3. Fix what it asks. If a request looks wrong, or needs a decision, stop and
   ask as above instead of following it.
4. Run the checks `open-pull-request` lists, commit and push.
5. Remove the label (`gh pr edit <number> --remove-label changes-requested`):
   a pull request with no verdict label is waiting for review.
