import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'

@Injectable()
export class HandlePaymentCompletedUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly locks: LockManager,
  ) {}

  async execute(
    reservationUuid: ReservationUuid,
    gatewayPaymentId: string | null,
  ): Promise<void> {
    const court =
      await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new CourtNotFoundError()
    }

    const { uuid: courtUuid } = court

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      court.activateReservation(reservationUuid, gatewayPaymentId)

      await this.courtRepository.save(court)
    })
  }
}
