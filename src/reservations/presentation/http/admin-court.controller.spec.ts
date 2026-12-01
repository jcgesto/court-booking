import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { AdminCourtController } from './admin-court.controller.js'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'
import { CancelReservationUseCase } from '../../application/use-cases/cancel-reservation.use-case.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CancellationDeadlinePassedError } from '../../domain/reservation/cancellation-deadline-passed.error.js'

describe('AdminCourtController', () => {
  const testController = useTestController(AdminCourtController)
  let createEmptyCourtUseCase: DeepMocked<CreateEmptyCourtUseCase>
  let cancelReservationUseCase: DeepMocked<CancelReservationUseCase>

  beforeAll(() => {
    createEmptyCourtUseCase = testController.moduleRef.get(
      CreateEmptyCourtUseCase,
    )
    cancelReservationUseCase = testController.moduleRef.get(
      CancelReservationUseCase,
    )
  })

  describe('POST /admin/court', () => {
    it('should create a court with the request body', async () => {
      const body = getCreateCourtBody()

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(201)

      expect(createEmptyCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        body,
      )
    })

    it('should reject an invalid body', async () => {
      const body = { ...getCreateCourtBody(), name: undefined }

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(400)

      expect(createEmptyCourtUseCase.execute).not.toHaveBeenCalled()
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
        .expect(204)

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
      await request(testController.app.getHttpServer()).post(url).expect(400)

      expect(cancelReservationUseCase.execute).not.toHaveBeenCalled()
    })

    it('should answer 409 for a reservation that has already started', async () => {
      cancelReservationUseCase.execute.mockRejectedValue(
        new CancellationDeadlinePassedError(
          Temporal.PlainDateTime.from('2027-03-15T10:00'),
          Temporal.PlainDateTime.from('2027-03-15T09:00'),
          0,
        ),
      )

      await request(testController.app.getHttpServer())
        .post(
          `/admin/court/${courtUuid}/reservation/${reservationUuid}/cancellation`,
        )
        .expect(409)
    })
  })
})
