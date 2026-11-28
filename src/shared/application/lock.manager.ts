/**
 * Port that defines exclusive locks by key, taken by the use case before it loads the aggregate
 * it is going to modify. See "Concurrency" in docs/architecture.md.
 */
export abstract class LockManager {
  /**
   * Runs `work` in a transaction holding an exclusive lock on `key`. Whoever
   * asks for the same key waits until that transaction ends.
   */
  abstract withLock<T>(key: string, work: () => Promise<T>): Promise<T>
}
