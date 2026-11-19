/**
 * An expected error raised by the domain or the application. It says what
 * happened, never how to answer it: each inbound adapter decides that (see
 * "Errors" in docs/architecture.md).
 */
export abstract class DomainError extends Error {
  /** Stable, machine-readable identifier. Never changes once published. */
  abstract readonly code: string

  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = new.target.name
  }
}
