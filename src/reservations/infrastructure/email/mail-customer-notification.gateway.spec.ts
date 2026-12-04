import { ConfigModule } from '@nestjs/config'
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail'
import { Test, type TestingModule } from '@nestjs/testing'
import { EmailModule } from '../../../shared/infrastructure/email/email.module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { testEnvironmentVariables } from '../../../../test/test-environment.js'
import type { ReservationConfirmedMessage } from '../../application/ports/customer-notification.gateway.js'
import { MailCustomerNotificationGateway } from './mail-customer-notification.gateway.js'
import { ReservationConfirmedMail } from './reservation-confirmed.mail.js'

describe('MailCustomerNotificationGateway', () => {
  const transport = new InMemoryMailTransport()
  let moduleRef: TestingModule
  let gateway: MailCustomerNotificationGateway

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), EmailModule],
      providers: [MailCustomerNotificationGateway],
    })
      .overrideProvider(MailTransport)
      .useValue(transport)
      .compile()
    gateway = moduleRef.get(MailCustomerNotificationGateway)
  })

  beforeEach(() => {
    transport.clear()
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  const buildMessage = (): ReservationConfirmedMessage => ({
    customerName: 'Jordan Example',
    customerEmail: 'jordan@example.com',
    courtUuid: newUuid<CourtUuid>(),
    courtName: 'Central court',
    reservationUuid: newUuid<ReservationUuid>(),
    start: Temporal.PlainDateTime.from('2026-11-16T10:00'),
    end: Temporal.PlainDateTime.from('2026-11-16T11:00'),
    amountInCents: 1500,
    cancellationDeadlineInHours: 24,
    accessToken: 'made-up-token',
  })

  describe('when sending a reservation confirmation', () => {
    it('should send the confirmation email to the customer', async () => {
      const message = buildMessage()

      await gateway.sendReservationConfirmed(message)

      const sent = transport.assertSent({
        to: message.customerEmail,
        mail: ReservationConfirmedMail,
      })
      expect(sent.to).toEqual([
        { name: message.customerName, address: message.customerEmail },
      ])
    })

    it('should link to the reservation in the frontend with the access token in the fragment', async () => {
      const message = buildMessage()

      await gateway.sendReservationConfirmed(message)

      expect(transport.assertSent().links).toEqual([
        `${testEnvironmentVariables.FRONTEND_BASE_URL}/court/${message.courtUuid}/reservation/${message.reservationUuid}#token=${message.accessToken}`,
      ])
    })
  })
})
