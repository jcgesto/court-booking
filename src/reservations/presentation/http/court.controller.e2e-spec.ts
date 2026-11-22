import { createMock } from '@golevelup/ts-vitest'
import request from 'supertest'
import { PaymentGatewayPort } from '../../application/ports/payment-gateway.port.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { buildCourt } from '../../testing/builders/court.builder.js'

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

  describe('POST /court/:courtUuid/reservation', () => {
    it('should reserve the court', async () => {
      // The built court is open every day, so any day works.
      const DAY = '2026-11-16'

      const court = buildCourt().build()
      await testApp.app.get(CourtRepository).save(court)
      const body = getReserveCourtBody({
        startTime: `${DAY}T10:00`,
        endTime: `${DAY}T11:00`,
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
        startTime: `${DAY} 10:00:00`,
        endTime: `${DAY} 11:00:00`,
        status: ReservationStatus.PENDING,
        customer: body.customer,
      })
    })
  })
})
