import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from './drizzle-transaction.manager.js'
import { PostgresLockManager } from './postgres-lock.manager.js'

/** A lock holder that stays inside withLock until `leave` is called. */
const holdLock = (locks: PostgresLockManager, key: string) => {
  let leave!: () => void
  const left = new Promise<void>((resolve) => {
    leave = resolve
  })
  let inside!: () => void
  const entered = new Promise<void>((resolve) => {
    inside = resolve
  })

  const done = locks.withLock(key, async () => {
    inside()
    await left
  })

  return {
    entered,
    leave,
    done,
  }
}

describe('PostgresLockManager', () => {
  const db = useTestDatabase()
  const locks = new PostgresLockManager(new DrizzleTransactionManager(db))

  it('should make whoever asks for a held key wait until it is released', async () => {
    const holder = holdLock(locks, 'test:a')
    await holder.entered

    let secondEntered = false
    const second = locks.withLock('test:a', async () => {
      secondEntered = true
    })
    // Time for the second call to reach PostgreSQL and start waiting.
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(secondEntered).toBe(false)

    holder.leave()
    await Promise.all([holder.done, second])
    expect(secondEntered).toBe(true)
  })

  it('should not make a different key wait', async () => {
    const holder = holdLock(locks, 'test:a')
    await holder.entered

    let otherEntered = false
    await locks.withLock('test:b', async () => {
      otherEntered = true
    })
    expect(otherEntered).toBe(true)

    holder.leave()
    await holder.done
  })
})
