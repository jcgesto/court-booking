import { CancelledReservationCannotBeCompletedError } from './cancelled-reservation-cannot-be-completed.error.js'
import { ReservationAlreadyCompletedError } from './reservation-already-completed.error.js'
import { ReservationAlreadyCancelledError } from './reservation-already-cancelled.error.js'
import { faker } from '@faker-js/faker'
import {
  EXPIRATION_TIME_IN_MINUTES,
  Reservation,
} from './reservation.entity.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import {
  getReservationDate,
  getRandomDay,
} from '../../testing/reservation-date.fixtures.js'
import { getReservationWithStatus } from '../../testing/reservation.fixtures.js'

describe('Reservation', () => {
  describe('when creating a reservation', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('should create a reservation', () => {
      const courtUuid = newUuid<CourtUuid>()
      const customer = getCustomer()
      const day = getRandomDay()
      const startTime = getReservationDate({ day, time: '10:00' })
      const endTime = getReservationDate({ day, time: '11:30' })

      const reservation = Reservation.create(
        courtUuid,
        customer,
        startTime,
        endTime,
      )

      expect(reservation.uuid).toBeDefined()
      expect(reservation.courtUuid).toBe(courtUuid)
      expect(reservation.customer).toBe(customer)
      expect(reservation.startTime).toBe(startTime)
      expect(reservation.endTime).toBe(endTime)
      expect(reservation.status).toBe(ReservationStatus.PENDING)
    })

    it(`should expire ${EXPIRATION_TIME_IN_MINUTES} minutes after being created`, () => {
      const now = faker.date.recent()
      vi.useFakeTimers({ now })
      const day = getRandomDay()

      const reservation = Reservation.create(
        newUuid<CourtUuid>(),
        getCustomer(),
        getReservationDate({ day, time: '10:00' }),
        getReservationDate({ day, time: '11:00' }),
      )

      expect(reservation.expiresAt).toEqual(
        new Date(now.getTime() + EXPIRATION_TIME_IN_MINUTES * 60 * 1000),
      )
    })

    it('should generate a different uuid for each reservation', () => {
      const day = getRandomDay()
      const create = (): Reservation =>
        Reservation.create(
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({ day, time: '10:00' }),
          getReservationDate({ day, time: '11:00' }),
        )

      expect(create().uuid).not.toBe(create().uuid)
    })

    it.each([
      ['starts when it ends', '10:00', '10:00'],
      ['starts after it ends', '11:00', '10:00'],
    ])('should reject a reservation that %s', (_case, start, end) => {
      const day = getRandomDay()

      expect(() =>
        Reservation.create(
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({ day, time: start }),
          getReservationDate({ day, time: end }),
        ),
      ).toThrow('Start time must be before end time.')
    })

    it('should reject a reservation that ends on a later date', () => {
      expect(() =>
        Reservation.create(
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({ day: '2026-04-20', time: '23:00' }),
          getReservationDate({ day: '2026-04-21', time: '00:30' }),
        ),
      ).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when restoring a reservation', () => {
    it('should keep the stored uuid, expiration and status', () => {
      const uuid = newUuid<ReservationUuid>()
      const expiresAt = faker.date.past()
      const status = faker.helpers.enumValue(ReservationStatus)
      const day = getRandomDay()

      const reservation = Reservation.restore(
        uuid,
        newUuid<CourtUuid>(),
        getCustomer(),
        getReservationDate({ day, time: '10:00' }),
        getReservationDate({ day, time: '11:00' }),
        expiresAt,
        status,
      )

      expect(reservation.uuid).toBe(uuid)
      expect(reservation.expiresAt).toBe(expiresAt)
      expect(reservation.status).toBe(status)
    })

    it('should reject a reservation that does not start before it ends', () => {
      const day = getRandomDay()

      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({ day, time: '11:00' }),
          getReservationDate({ day, time: '10:00' }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        ),
      ).toThrow('Start time must be before end time.')
    })

    it('should reject a reservation that ends on a later date', () => {
      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({ day: '2026-04-20', time: '23:00' }),
          getReservationDate({ day: '2026-04-21', time: '00:30' }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        ),
      ).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when cancelling a reservation', () => {
    it.each([ReservationStatus.PENDING, ReservationStatus.ACTIVE])(
      'should cancel a %s reservation',
      (status) => {
        const reservation = getReservationWithStatus({ status: status })

        reservation.cancel()

        expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      },
    )

    it('should reject cancelling a reservation that is already cancelled', () => {
      const reservation = getReservationWithStatus({
        status: ReservationStatus.CANCELLED,
      })

      expect(() => reservation.cancel()).toThrow(
        ReservationAlreadyCancelledError,
      )
    })

    it('should reject cancelling a reservation that is already completed', () => {
      const reservation = getReservationWithStatus({
        status: ReservationStatus.COMPLETED,
      })

      expect(() => reservation.cancel()).toThrow(
        ReservationAlreadyCompletedError,
      )
      expect(reservation.status).toBe(ReservationStatus.COMPLETED)
    })
  })

  describe('when completing a reservation', () => {
    it.each([ReservationStatus.PENDING, ReservationStatus.ACTIVE])(
      'should complete a %s reservation',
      (status) => {
        const reservation = getReservationWithStatus({ status: status })

        reservation.complete()

        expect(reservation.status).toBe(ReservationStatus.COMPLETED)
      },
    )

    it('should leave a completed reservation completed', () => {
      const reservation = getReservationWithStatus({
        status: ReservationStatus.COMPLETED,
      })

      reservation.complete()

      expect(reservation.status).toBe(ReservationStatus.COMPLETED)
    })

    it('should reject completing a cancelled reservation', () => {
      const reservation = getReservationWithStatus({
        status: ReservationStatus.CANCELLED,
      })

      expect(() => reservation.complete()).toThrow(
        CancelledReservationCannotBeCompletedError,
      )
      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
    })
  })
})
