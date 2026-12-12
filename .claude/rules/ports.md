---
paths:
  - "src/**/domain/**/*.ts"
  - "src/**/application/**/*.ts"
---

# Ports and the inner layers

Reasons in "Ports and adapters" in `docs/architecture.md`.

- Code in `domain/` and `application/`, comments included, never names a provider or a technology, nor uses their vocabulary or id formats (`acct_…`). Say what the system needs, not how the provider calls it:

  ```ts
  // No: it names the provider and its id format.
  /** The club's Stripe connected account (`acct_…`). */
  accountId: string

  // Yes: what the system needs.
  /** The club's account with the payment provider, which every payment and refund goes through. */
  accountId: string
  ```

- The import of a provider's library is already rejected by oxlint; this covers what it cannot see: names, comments and texts.
