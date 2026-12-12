import { createMock } from '@golevelup/ts-vitest'
import type { ExecutionContext } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { ReservationAccessTokenStore } from '../../application/ports/reservation-access-token.store.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import {
  RESERVATION_TOKEN_HEADER,
  ReservationAccessTokenGuard,
} from './reservation-access-token.guard.js'

describe('ReservationAccessTokenGuard', () => {
  const reservationAccessTokenStore = createMock<ReservationAccessTokenStore>()
  let sut: ReservationAccessTokenGuard

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      providers: [
        ReservationAccessTokenGuard,
        {
          provide: ReservationAccessTokenStore,
          useValue: reservationAccessTokenStore,
        },
      ],
    }).compile()

    sut = testingModule.get(ReservationAccessTokenGuard)
  })

  beforeEach(() => {
    reservationAccessTokenStore.verify.mockResolvedValue(true)
  })

  const buildContext = ({
    reservationUuid,
    token,
  }: {
    reservationUuid: string
    token?: string
  }): ExecutionContext => {
    const headers: Record<string, string> = token
      ? { [RESERVATION_TOKEN_HEADER]: token }
      : {}
    const request = {
      params: { reservationUuid },
      header: (name: string) => headers[name.toLowerCase()],
    }
    return createMock<ExecutionContext>({
      switchToHttp: () => ({ getRequest: () => request }),
    })
  }

  it('should let through a request with the current token of the reservation in the route', async () => {
    const reservationUuid = newUuid<ReservationUuid>()

    await expect(
      sut.canActivate(
        buildContext({
          reservationUuid,
          token: 'made-up-token',
        }),
      ),
    ).resolves.toBe(true)

    expect(reservationAccessTokenStore.verify).toHaveBeenCalledExactlyOnceWith(
      reservationUuid,
      'made-up-token',
    )
  })

  it('should throw ReservationNotFoundError for a token that is not valid for the reservation', async () => {
    reservationAccessTokenStore.verify.mockResolvedValue(false)

    await expect(
      sut.canActivate(
        buildContext({
          reservationUuid: newUuid<ReservationUuid>(),
          token: 'made-up-token',
        }),
      ),
    ).rejects.toThrow(new ReservationNotFoundError())
  })

  it('should throw ReservationNotFoundError without checking anything for a request without a token', async () => {
    await expect(
      sut.canActivate(
        buildContext({ reservationUuid: newUuid<ReservationUuid>() }),
      ),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(reservationAccessTokenStore.verify).not.toHaveBeenCalled()
  })

  it('should throw ReservationNotFoundError without checking the token when the reservation in the route is not a uuid', async () => {
    await expect(
      sut.canActivate(
        buildContext({
          reservationUuid: 'not-a-uuid',
          token: 'made-up-token',
        }),
      ),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(reservationAccessTokenStore.verify).not.toHaveBeenCalled()
  })
})
