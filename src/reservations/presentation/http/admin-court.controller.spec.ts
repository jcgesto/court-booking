import { HttpStatus } from '@nestjs/common'
import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { AdminCourtController } from './admin-court.controller.js'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'
import { CancelReservationUseCase } from '../../application/use-cases/cancel-reservation.use-case.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import { ReserveCourtAtDeskUseCase } from '../../application/use-cases/reserve-court-at-desk.use-case.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

describe('AdminCourtController', () => {
  const testController = useTestController(AdminCourtController)
  let createEmptyCourtUseCase: DeepMocked<CreateEmptyCourtUseCase>
  let cancelReservationUseCase: DeepMocked<CancelReservationUseCase>
  let reserveCourtAtDeskUseCase: DeepMocked<ReserveCourtAtDeskUseCase>

  beforeAll(() => {
    createEmptyCourtUseCase = testController.moduleRef.get(
      CreateEmptyCourtUseCase,
    )
    cancelReservationUseCase = testController.moduleRef.get(
      CancelReservationUseCase,
    )
    reserveCourtAtDeskUseCase = testController.moduleRef.get(
      ReserveCourtAtDeskUseCase,
    )
  })

  describe('POST /admin/court', () => {
    it('should create a court with the request body', async () => {
      const body = getCreateCourtBody()

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(HttpStatus.CREATED)

      expect(createEmptyCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        body,
      )
    })

    it('should reject an invalid body', async () => {
      const body = {
        ...getCreateCourtBody(),
        name: undefined,
      }

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)

      expect(createEmptyCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })

  describe('POST /admin/court/:courtUuid/reservation', () => {
    const courtUuid = newUuid<CourtUuid>()

    it('should reserve the court at the desk and answer with the uuid of the reservation', async () => {
      const body = {
        ...getReserveCourtBody(),
        amountInCents: 1500,
      }
      const reservationUuid = newUuid<ReservationUuid>()
      reserveCourtAtDeskUseCase.execute.mockResolvedValue(reservationUuid)

      const response = await request(testController.app.getHttpServer())
        .post(`/admin/court/${courtUuid}/reservation`)
        .send(body)
        .expect(HttpStatus.CREATED)

      expect(reserveCourtAtDeskUseCase.execute).toHaveBeenCalledExactlyOnceWith({
        courtUuid,
        ...body,
      })
      expect(response.body).toEqual({ reservationUuid })
    })

    it('should accept a body without an amount', async () => {
      const body = getReserveCourtBody()
      reserveCourtAtDeskUseCase.execute.mockResolvedValue(
        newUuid<ReservationUuid>(),
      )

      await request(testController.app.getHttpServer())
        .post(`/admin/court/${courtUuid}/reservation`)
        .send(body)
        .expect(HttpStatus.CREATED)

      expect(reserveCourtAtDeskUseCase.execute).toHaveBeenCalledExactlyOnceWith({
        courtUuid,
        ...body,
      })
    })

    it.each([
      ['null', null],
      ['a string', '15'],
      ['a decimal', 1.5],
    ])('should reject an amount that is %s', async (_, amountInCents) => {
      await request(testController.app.getHttpServer())
        .post(`/admin/court/${courtUuid}/reservation`)
        .send({
          ...getReserveCourtBody(),
          amountInCents,
        })
        .expect(HttpStatus.BAD_REQUEST)

      expect(reserveCourtAtDeskUseCase.execute).not.toHaveBeenCalled()
    })

    it('should reject a court uuid that is not valid', async () => {
      await request(testController.app.getHttpServer())
        .post('/admin/court/not-a-uuid/reservation')
        .send(getReserveCourtBody())
        .expect(HttpStatus.BAD_REQUEST)

      expect(reserveCourtAtDeskUseCase.execute).not.toHaveBeenCalled()
    })
  })

  describe('POST /admin/court/:courtUuid/reservation/:reservationUuid/cancellation', () => {
    const courtUuid = newUuid<CourtUuid>()
    const reservationUuid = newUuid<ReservationUuid>()

    it('should cancel the reservation as the club', async () => {
      await request(testController.app.getHttpServer())
        .post(
          `/admin/court/${courtUuid}/reservation/${reservationUuid}/cancellation`,
        )
        .expect(HttpStatus.NO_CONTENT)

      expect(cancelReservationUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        courtUuid,
        reservationUuid,
        CancellationRequester.CLUB,
      )
    })

    it.each([
      [
        'court',
        `/admin/court/not-a-uuid/reservation/${reservationUuid}/cancellation`,
      ],
      [
        'reservation',
        `/admin/court/${courtUuid}/reservation/not-a-uuid/cancellation`,
      ],
    ])('should reject an invalid %s uuid in the URL', async (_, url) => {
      await request(testController.app.getHttpServer())
        .post(url)
        .expect(HttpStatus.BAD_REQUEST)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
