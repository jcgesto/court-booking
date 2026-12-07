---
name: merge-pull-request
description: >-
  Use when merging a pull request that the `review-pull-request` skill
  approved, or cleaning up after the user merged one. Covers the conditions
  for merging, how to merge, the cleanup and telling the user. Not for
  reviewing it.
---

# Merge a pull request

## Already merged

For now the user merges approved pull requests themselves. If
`gh pr view <number> --json state,headRefOid` shows `MERGED`, do not merge:
go to "Clean up", with that `headRefOid` as the approved SHA, and do not
notify the user.

## Merge only when all of this holds

Read the pull request with
`gh pr view <number> --json isDraft,mergeable,labels,headRefOid,comments`.

- It is not a draft and has no merge conflicts.
- It has the `approved` label.
- The latest comment that starts with `Approved at <sha>` names the head
  commit (`headRefOid`). If it names another one, the approval is stale:
  remove the label (`gh pr edit <number> --remove-label approved`) and stop,
  because the pull request needs a new review.
- Every check is green. Wait for them with
  `gh pr checks <number> --watch --fail-fast`; never merge while one is
  pending or failing.

If anything does not hold, do not merge: say what is missing.

## Merging

`gh pr merge <number> --squash --match-head-commit <sha>`, with the approved
SHA, so that GitHub refuses if the head moved after the checks. The
repository only allows squash, takes the commit message from the pull
request's title and description, and deletes the remote branch. Never pass
`--admin`, and do not edit the message. Then check that the pull request
shows as merged: `gh pr view <number> --json state`.

## Clean up

Delete the local branch, if there is one. A squash merge leaves it looking
unmerged to git, so first check that its tip is the approved SHA; if it has
other commits, leave it and tell the user.

If the session is in the branch's worktree, leave it first with the
`ExitWorktree` tool and `action: "keep"`: its `remove` refuses a branch whose
commits are not on `master`, which a squash merge always leaves.

If another session holds the worktree, `git worktree list --porcelain` shows
it as `locked claude session <name> (pid <n>)`. Do not remove it from under
that session: ask it, with `SendMessage`, to leave with `ExitWorktree` and
`action: "keep"`, and wait for its answer. If you cannot reach it, stop and
tell the user which session holds the worktree.

Then remove the worktree with `git worktree remove <path>`, never with
`--force`: if it refuses, the worktree has uncommitted changes, so leave it
and tell the user. Last, `git branch -D <branch>`. Do not switch the branch
of the user's checkout.

On Windows `git worktree remove` can succeed and still leave the folder:
it does not delete the junctions pnpm puts in `node_modules`. Always check
that the folder is gone. If it is not, delete what is left with
`cmd /c rmdir /s /q <path>`, which removes junctions without following them.
If the folder is still there, a process has files open in it, such as a
language server's `tsserver` started from its `node_modules`. Do not kill
those processes: tell the user that the folder is left and which processes
hold it (the ones whose command line contains its path).

## Tell the user

Notify them with the `PushNotification` tool, one line under 200 characters
with the number, the title and the link, such as
`Merged PR #12 feat(reservations): … https://github.com/…`.
