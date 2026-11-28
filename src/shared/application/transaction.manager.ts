/**
 * Port that defines how work runs in a database transaction that the repositories join without
 * receiving it as a parameter.
 */
export abstract class TransactionManager {
  /** Runs `work` in a transaction. If one is already in progress, joins it. */
  abstract run<T>(work: () => Promise<T>): Promise<T>
}
