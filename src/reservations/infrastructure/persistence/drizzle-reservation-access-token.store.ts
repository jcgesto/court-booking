import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { ReservationAccessTokenStore } from '../../application/ports/reservation-access-token.store.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { reservationAccessToken } from './reservation-access-token.table.js'

const TOKEN_BYTES = 32

/** Adapter that implements ReservationAccessTokenStore with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleReservationAccessTokenStore implements ReservationAccessTokenStore {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async issue(reservationUuid: ReservationUuid): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    const tokenHash = this.hashToken(token)

    await this.drizzleTransactionManager.executor
      .insert(reservationAccessToken)
      .values({
        reservationUuid,
        tokenHash,
      })
      .onConflictDoUpdate({
        target: reservationAccessToken.reservationUuid,
        set: {
          tokenHash,
          createdAt: new Date(),
        },
      })

    return token
  }

  async verify(
    reservationUuid: ReservationUuid,
    token: string,
  ): Promise<boolean> {
    const row = await this.drizzleTransactionManager.executor.query.reservationAccessToken.findFirst(
      {
        where: { reservationUuid },
      },
    )

    if (!row) {
      return false
    }

    return timingSafeEqual(
      Buffer.from(this.hashToken(token)),
      Buffer.from(row.tokenHash),
    )
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
  }
}
