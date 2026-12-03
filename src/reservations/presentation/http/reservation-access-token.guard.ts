import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common'
import type { Request } from 'express'
import { InvalidUuidError } from '../../../shared/domain/invalid-uuid.error.js'
import { parseUuid } from '../../../shared/domain/uuid.type.js'
import { ReservationAccessTokenStore } from '../../application/ports/reservation-access-token.store.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export const RESERVATION_TOKEN_HEADER = 'x-reservation-token'

/**
 * Guard that lets a request through only when its X-Reservation-Token header holds the current access token of the reservation in the route's `reservationUuid`. Otherwise it answers as if the reservation did not exist (ReservationNotFoundError), so that the answer does not reveal whether it does.
 */
@Injectable()
export class ReservationAccessTokenGuard implements CanActivate {
  constructor(
    private readonly reservationAccessTokenStore: ReservationAccessTokenStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>()
    const token = request.header(RESERVATION_TOKEN_HEADER)
    const reservationUuid = this.toReservationUuid(
      request.params.reservationUuid,
    )

    if (!token || !reservationUuid) {
      throw new ReservationNotFoundError()
    }

    const isTokenValid = await this.reservationAccessTokenStore.verify(
      reservationUuid,
      token,
    )

    if (!isTokenValid) {
      throw new ReservationNotFoundError()
    }

    return true
  }

  private toReservationUuid(
    value: string | string[] | undefined,
  ): ReservationUuid | null {
    if (typeof value !== 'string') {
      return null
    }

    try {
      return parseUuid<ReservationUuid>(value)
    } catch (error) {
      if (error instanceof InvalidUuidError) {
        return null
      }
      throw error
    }
  }
}
