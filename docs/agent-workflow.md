# Agent workflow

How AI agents take a task from an issue to a merged pull request: where they run, where the tasks live, what each skill does, who decides what, and how the user is asked and notified. The design moved from the user's computer to Claude Code cloud sessions; the skills in `.claude/skills/` still describe the local flow until they are adapted (see "Pending work").

## Where the agents run

**In Claude Code cloud sessions**, one session per task, each on its own virtual machine. The requirement that decided it: when an agent is blocked, the user gets a notification on the phone and answers in that same session from the Claude app, so the agent goes on.

Running on the user's computer could not meet it. A session only reaches the phone with Remote Control on, and tests on 2026-12-07 showed:

- A session started by a scheduled task cannot turn its own Remote Control on: the app asks for approval each time ("Allow once" is the only option), and nobody is at the computer.
- A scheduled session has no tool to start other sessions.
- A turn of the user's own session that a timer starts cannot start sessions either: the app only starts sessions on the user's own words.

In a cloud session the user opens the session from the Claude app on the phone without Remote Control, and `PushNotification` reaches the phone. Tested: the notification arrived and the answer from the phone reached the session.

## Tasks

- **Each task is an issue** of the repository. Its body is the source of truth: the problem, the options considered, the decisions and when it is done.
- **Its status and its priority are labels on the issue.** A cloud session cannot use GitHub Projects (see "GitHub from the cloud"), so there is no Project. The priority is `priority:high`, `priority:medium` or `priority:low`.
- **To see the open issues by priority**, filter by label: [high](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Ahigh), [medium](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Amedium), [low](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Alow).

| Label | Meaning | Set by |
| --- | --- | --- |
| (none) | Backlog: not ready for the agent yet | — |
| `status:ready` | The agent may take it. Adding it starts the task's cloud session | The user |
| `status:in-progress` | The agent is working on it | The agent, when it starts |
| `status:needs-you` | The agent is waiting for an answer from the user | The agent, when it asks |
| `status:in-review` | Its pull request is approved and waits for the user to merge it | The agent, when it is done |
| (issue closed) | Done | GitHub, when the pull request is merged |

- **Only the user adds `status:ready`.** Many tasks leave decisions open; the agent only takes what the user has said is ready.
- **`blocks-production`** is a label, not a status: the task must be done before the application goes to production.
- **A pull request closes its issue** with `Closes #<number>` in its description.

## How a task runs

1. **Start.** The user adds `status:ready` to an issue. A cloud scheduled task with a GitHub trigger on that label starts a cloud session for the issue. If the limit of tasks in progress is reached, the session ends without working and the issue waits (see "How many agents at a time").
2. **Work.** The session moves the issue to `status:in-progress`, opens a draft pull request so the work is visible from the start, writes the tests first, then the code, and runs the checks.
3. **Review.** It marks the pull request ready and has a subagent review it (see "Review").
4. **Fix.** If the review asks for changes, the same session fixes them and asks for a new review, up to 3 rounds. If changes are still requested after the third, it stops and hands over to the user, as with `needs-user`.
5. **Hand over.** With `approved`, it moves the issue to `status:in-review` and notifies the user to merge.
6. **Merge.** The user runs the `merge-pull-request` skill (see "The user merges, for now").
7. **Next.** Merging closes the issue, and a GitHub trigger on closed issues starts a session that takes the `status:ready` issue with the highest priority.

All in one session: the session that wrote the code fixes it, and remembers what it did and why.

## Skills

- **`implement-task`**, given an issue number: reads the issue and the documents that cover it, writes the tests first and hands over to `open-pull-request`. Given a pull request number, fixes what the review asked for; that is for when the task's session no longer exists.
- **`open-pull-request`**: runs the checks, updates the documents and opens the pull request, which says `Closes #<number>`.
- **`review-pull-request`**: a subagent with a clean context reviews the pull request, and the session that ran the skill sets one verdict label on the pull request:
  - `approved`, with a comment whose first line is `Approved at <sha>`;
  - `changes-requested`, pointing to the inline comments;
  - `needs-user`, when the change touches something the user decides (personal data, payments, authentication, `blocks-production`, migrations that drop data, how agents work), departs from a document, or leaves a decision open.
- **`merge-pull-request`**: merges only the approved SHA, with every check green, and cleans up.

## Decisions

### Review

- **Another agent reviews, never the one that wrote the change.** A subagent starts with an empty context and knows only what its brief says, so the review does not inherit the author's reasoning. It returns its findings and is gone.
- **The approval is tied to a commit.** A push after the review makes it stale, and merging checks that the approved SHA is the head. The one exception is updating the branch with `master` without conflicts (see "Updating a pull request before merging").
- **The review does not block the merge on its own**: it is not a required check. The CI checks are.

### The user merges, for now

The agent takes a task up to `approved`; the user then runs `/merge-pull-request <number>`, which merges and cleans up. After 10 to 15 tasks, the user compares what the review approved with what they would have approved. If the review holds up, the agent merges low-risk changes on its own (`refactor`, `docs`, `test`, no migrations), and `needs-user` keeps the rest for the user. This is how teams that let agents merge got there: by measuring the automatic review first.

To disagree with an approval, the user changes the label to `changes-requested` and comments why. Counting those gives the measure.

### Updating a pull request before merging

If `master` moved since the pull request was approved, `merge-pull-request` updates the branch first:

- **By merging `master` into it, not by rebasing.** GitHub's REST endpoint `update-branch` does it on GitHub's side: no force push, and it works from the cloud. The squash merge leaves that merge commit out of `master`'s history.
- **If it merges cleanly, the pull request is merged once the checks pass again, with no new review**, although the head is no longer the approved commit. Decided by the user: with few tasks at a time `master` rarely moves under a waiting pull request, and the checks catch most clashes. The tests do not catch every clash between two changes that merge cleanly as text.
- **If there are conflicts**, the skill does not solve them: the pull request goes back to the task's session, which fixes it and asks for a new review.
- The session waits for the checks.

### Questions and notifications

- **The agent asks in its session**, whatever the question, and moves the issue to `status:needs-you`. The user answers in the session, from the phone or the computer.
- **It notifies the user with the `PushNotification` tool** when it asks and when a pull request is approved. The tool may not send it when the user is already looking at the session, or when notifications are off; its result says so.
- The subagent that reviews has no `PushNotification` tool: the session that runs the review notifies.

### GitHub from the cloud

Every GitHub request from a cloud session goes through Anthropic's proxy, which keeps the user's GitHub credentials off the virtual machine. Tested in a cloud session:

- **GitHub's GraphQL API is refused** with a 403, and a token of one's own in `GH_TOKEN` does not get around it. `gh issue` and `gh pr` use GraphQL, so they fail too.
- **The REST API works**: `gh api repos/{owner}/{repo}/...` reads and changes issues, pull requests, labels and comments.
- **GitHub Projects cannot be used**: they exist only in GraphQL. That is why the status is a label.
- The Claude GitHub App must be installed on the repository for cloud sessions to start.

### The cloud environment

Tested in a cloud session: PostgreSQL 18 in Docker runs and the migrations apply. To run the tests the environment needs:

- **Node 26**, for `Temporal` (see "Dates and times" in `docs/architecture.md`). The virtual machine comes with Node 22, and most tests fail with `Temporal is not defined`. It goes in the environment's setup script, which runs as root before the session starts and whose result is cached.
- **Docker started by hand** (`sudo dockerd`): it is installed but not running. Processes the setup script leaves running are not cached, so a `SessionStart` hook in `.claude/settings.json` starts Docker and PostgreSQL in every session.
- **The PostgreSQL image without Docker Hub's limit.** Docker Hub answered once with `429 Too Many Requests`; the same official image is on `public.ecr.aws/docker/library/postgres`.

### How many agents at a time

At most 1 task in progress for now. The limit is a number in the skill that checks it, so changing it is a commit.

- **Why a limit**: the Pro plan's usage runs by 5-hour windows, and several sessions at once use it up and all stop until it renews; and pull requests in parallel can touch the same files or add migrations at once. In the cloud each session has its own database, so that is no longer a reason.
- **How it holds**: the trigger starts a session for every issue that gets `status:ready`. That session first counts the issues with `status:in-progress`; at the limit, it ends without working and leaves the issue in `status:ready`. When an issue is closed, a session takes the next one (step 7 of "How a task runs").

## Pending decisions

- **How to tell a session that stopped or died from one still working, and how to open it.** Proposal: the session comments a link to itself on the issue when it starts, and an hourly cloud task notifies the user about issues in `status:in-progress` with no commits or comments for 2 hours. Not checked: whether a session can know its own link.
- **Whether optional findings of the review count as changes to request.**
- **Where the user runs `merge-pull-request`**: in a local session or in a cloud session.
- **When the agent may merge on its own**, after measuring the review.

## Pending work

1. Configure the cloud environment and check it with a test session. Not checked yet: whether the domain Node 26 is downloaded from is allowed by default, how the `SessionStart` hook tells the cloud from the user's computer, and whether the image from `public.ecr.aws` also works locally.
2. Adapt the skills: `gh api` instead of `gh issue` and `gh pr`, no worktrees, the status labels, the limit of tasks in progress, the draft pull request at the start, the limit of 3 review rounds, and updating the branch before merging.
3. Create the status labels and the cloud scheduled tasks triggered by `status:ready` and by a closed issue, and run one real issue end to end. Not checked yet: the trigger on closed issues.
