# Agent workflow

How AI agents take a task from an issue to a merged pull request: where the tasks live, what each skill does, who decides what, and how the user is asked and notified. The orchestrator that chains the steps is still being designed, see "Orchestrator" and "Pending decisions". The skills themselves are in `.claude/skills/`.

## Tasks

- **Each task is an issue** of the repository. Its body is the source of truth: the problem, the options considered, the decisions and when it is done.
- **The issues are items of the [court-booking Project](https://github.com/users/jcgesto/projects/1)**, with two fields:
  - **Priority**: High, Medium, Low.
  - **Status**, the step the task is in:

| Status | Meaning | Set by |
| --- | --- | --- |
| Backlog | Not ready for the agent yet | GitHub, when the issue is added |
| Ready | The agent may take it | The user |
| In progress | The agent is working on it; it is also the lock (see "One agent at a time") | The orchestrator |
| Needs you | The agent is waiting for an answer from the user | The orchestrator |
| In review | Its pull request is ready for review | The orchestrator |
| Done | Its pull request was merged, or it was closed | GitHub, when the issue is closed |

- **Only the user moves an issue to Ready.** Many tasks leave decisions open; the agent only takes what the user has said is ready.
- **`blocks-production`** is a label, not a status: the task must be done before the application goes to production.
- **The Project's workflows** (set in its web page, not by the API): issues of the repository are added on their own, enter as Backlog, and move to Done when they are closed. "Pull request linked to issue" is off, because a draft pull request would move its issue to In review while the agent is still working.
- **A pull request closes its issue** with `Closes #<number>` in its description.

## Skills

- **`implement-task`**, given an issue number: reads the issue and the documents that cover it, works in a worktree, writes the tests first and hands over to `open-pull-request`. Given a pull request number, fixes what the review asked for.
- **`open-pull-request`**: runs the checks, updates the documents and opens the pull request, which says `Closes #<number>`.
- **`review-pull-request`**: a subagent with a clean context reviews the pull request and the session that ran the skill sets one verdict label:
  - `approved`, with a comment whose first line is `Approved at <sha>`;
  - `changes-requested`, pointing to the inline comments;
  - `needs-user`, when the change touches something the user decides (personal data, payments, authentication, `blocks-production`, migrations that drop data, how agents work), departs from a document, or leaves a decision open.
- **`merge-pull-request`**: merges only the approved SHA, with every check green, then removes the worktree and the local branch. While the user merges by hand, it only cleans up.

## Decisions

### One agent at a time

Only one task is in progress at a time. Two agents would compete for the Pro plan's usage, collide when merging and in the database migrations, and share the local PostgreSQL. Concurrency can come later, once the single-agent flow works.

### Worktrees

- **The agent works in a Claude Code worktree** (`EnterWorktree`), in `.claude/worktrees/`, so the user's checkout is not touched. Git, `tsc` and Vitest ignore that folder.
- **`.worktreeinclude`** copies `.env` and `.claude/settings.local.json` into each new worktree.
- **Dependencies are installed by copying** (`pnpm install --package-import-method copy`). By default pnpm hard-links files from its store, so the worktree shares them with the main checkout; on Windows a file that any process has loaded, such as the editor's oxlint server, cannot be deleted under any of its names, and the worktree could not be removed.
- **Removing a worktree**: `git worktree remove` succeeds and still leaves the junctions pnpm puts in `node_modules`, so cleanup checks that the folder is gone and removes what is left with `cmd /c rmdir /s /q`, which does not follow junctions.
- **The database is the main checkout's container.** Docker Compose names the project after the folder, so `docker compose` run from a worktree would start a second PostgreSQL on the same port.

### Review

- **Another agent reviews, never the one that wrote the change**, so the review does not inherit the author's reasoning.
- **The approval is tied to a commit.** A push after the review makes it stale, and merging checks that the approved SHA is the head.
- **The review does not block the merge on its own**: it is not a required check. The CI checks are.

### The user merges, for now

The agent takes a task up to `approved`, and the user merges from GitHub. After 10 to 15 tasks, the user compares what the review approved with what they would have approved. If the review holds up, the agent merges low-risk changes on its own (`refactor`, `docs`, `test`, no migrations), and `needs-user` keeps the rest for the user. This is how teams that let agents merge got there: by measuring the automatic review first.

To disagree with an approval, the user changes the label to `changes-requested` and comments why. Counting those gives the measure.

### Notifications and answers from the phone

- The agent notifies the user with the `PushNotification` tool when it needs a decision and when a pull request is approved.
- **A notification reaches the phone only if the session has Remote Control on**, and only then can the user open the session in the Claude app and answer there.
- **A session started by another session, or by a scheduled task, starts with Remote Control off**, even with "Connect new sessions to Remote Control" on in the app: that setting only covers sessions the user opens. Tested on 2026-12-07: the notification was not sent ("Remote Control inactive") until another session turned Remote Control on for it, and then it reached the phone.
- **So whoever starts a task's session turns its Remote Control on** before the session works.
- The subagent that reviews has no `PushNotification` tool: the session that runs the review notifies.

### Fixing a pull request

When the review asks for changes, **the session that wrote the pull request fixes it**: it is still in its worktree and remembers what it did. `implement-task` with a pull request number is only for when that session no longer exists.

## Orchestrator

Being designed. What is decided:

- **It is a skill**, started by hand for now (`/orchestrate`, or with an issue number), and later by a scheduled job.
- **One session per task.** The orchestrator starts the task's session, turns its Remote Control on, writes in a comment on the issue which session has it, and archives the session when the task is done. Archiving also ends the processes that would keep its worktree from being removed.
- **Each run reads the state and does the next step**, and goes on while it can, stopping when the next move is the user's. The state is on GitHub, so a run that stops halfway is picked up by the next one:
  1. A task in progress, in review or waiting for the user: its next step.
     - Its pull request has no verdict: review it.
     - `changes-requested`: ask the task's session to fix it.
     - `approved`: notify the user to merge it.
     - Merged: clean up and archive the session.
     - Needs you: if the user answered, go on.
  2. Otherwise, the Ready task with the highest priority: move it to In progress, start its session and record it on the issue.
- **The pull request opens at the start, as a draft**, so the work is visible from the first minute: the task's session makes an empty commit ("start work on #<number>"), since GitHub does not open a pull request with no changes, and marks it ready when the work is done. The squash merge drops that commit. The orchestrator then moves the issue to In review.

## Pending decisions

- **How the orchestrator tells a stuck task's session from one still working**, to restart it.
- **Where the agent asks before there is a pull request**: in the session, answered through Remote Control, or in a comment on the issue.
- **Whether a scheduled session can turn Remote Control on** for itself or for the sessions it starts. Only turning it on from a session the user opened has been tested.
- **Whether optional findings of the review count as changes to request.**
- **The scheduled job** that runs the orchestrator.
- **When the agent may merge on its own**, after measuring the review.
