# Review

What a review of a pull request checks in this project, and which changes the user must look at closely before merging. It holds the project's criteria only, whoever reviews.

## Who reviews

Never the one who wrote the change: the review must not inherit the author's reasoning. An agent reviews with a clean context. The verdict is about the commit that was reviewed; if the pull request moves on, it needs another review.

## What to check

- The description follows `docs/pull-requests.md`.
- The change against the documents in `docs/` that cover it, and the rules in `.claude/rules/` for the files it touches.
- New behaviour has tests that would fail without it, and the description says what was not verified.
- Bugs: cases the code does not handle, and behaviour that contradicts the task.

Ask for a change only for what must change: a bug, a broken rule or document, something the task asked for that is missing or wrong. Leave out matters of taste.

## What the user must decide

Ask the user, instead of deciding, when anything in the review is unclear, a decision is not covered by `docs/`, or the change departs from a document.

## Sensitive changes

These are not a reason to ask for changes, but the user must look at them closely before merging. The review says which of them the change touches:

- Personal data (see `docs/privacy.md`).
- Payments or Stripe.
- Authentication, or the reservation access token.
- A migration that drops or rewrites data.
- How agents work: `CLAUDE.md`, `AGENTS.md`, `.claude/`, or CI in `.github/`.
- An issue labelled `blocks-production`.
