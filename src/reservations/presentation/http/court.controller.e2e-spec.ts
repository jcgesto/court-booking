import { createMock } from '@golevelup/ts-vitest'
import request from 'supertest'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import {
  getCreateCourtBody,
  getReserveCourtBody,
} from '../../testing/court-request.fixtures.js'
import { getCourt, getOperatingInterval } from '../../testing/court.fixtures.js'

describe('CourtController (e2e)', () => {
  const db = useTestDatabase()
  // Stripe is a boundary the project does not control: never called for real.
  const paymentGateway = createMock<PaymentGatewayPort>()
  const testApp = useTestApp([
    { provide: PaymentGatewayPort, useValue: paymentGateway },
  ])

  beforeEach(() => {
    paymentGateway.createPayment.mockResolvedValue({
      checkoutId: getCheckoutId(),
      checkoutUrl: 'https://checkout.example.com/pay',
    })
  })

  describe('POST /court', () => {
    it('should create a court', async () => {
      const body = getCreateCourtBody()

      await request(testApp.app.getHttpServer())
        .post('/court')
        .send(body)
        .expect(201)

      const court = await db.query.court.findFirst({
        where: { name: body.name },
      })
      expect(court).toMatchObject(body)
    })
  })

  describe('POST /court/:courtUuid/reservation', () => {
    it('should reserve the court', async () => {
      // A Monday, so the reservation falls on the court's operating weekday.
      const MONDAY = '2026-11-16'

      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })
      await testApp.app.get(CourtRepository).save(court)
      const body = getReserveCourtBody({
        startTime: `${MONDAY}T10:00`,
        endTime: `${MONDAY}T11:00`,
      })

      await request(testApp.app.getHttpServer())
        .post(`/court/${court.uuid}/reservation`)
        .send(body)
        .expect(201)

      const reservation = await db.query.reservation.findFirst({
        where: { courtUuid: court.uuid },
        with: { customer: true },
      })
      expect(reservation).toMatchObject({
        startTime: `${MONDAY} 10:00:00`,
        endTime: `${MONDAY} 11:00:00`,
        status: ReservationStatus.PENDING,
        customer: body.customer,
      })
    })
  })
})
