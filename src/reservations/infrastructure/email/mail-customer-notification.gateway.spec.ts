import { createMock } from '@golevelup/ts-vitest'
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail'
import { Test } from '@nestjs/testing'
import { EmailModule } from '../../../shared/infrastructure/email/email.module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import type { ReservationConfirmedMessage } from '../../application/ports/reservation-confirmed-message.type.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import {
  GetClubSettingsQuery,
  type GetClubSettingsQueryResult,
} from '../../application/ports/get-club-settings.query.js'
import { MailCustomerNotificationGateway } from './mail-customer-notification.gateway.js'
import { ReservationConfirmedMail } from './reservation-confirmed.mail.js'

/** Every run of spaces, tabs and line breaks, such as the indentation between two HTML tags. */
const WHITESPACE_RUN = /\s+/g

describe('MailCustomerNotificationGateway', () => {
  const transport = new InMemoryMailTransport()
  const getClubSettingsQuery = createMock<GetClubSettingsQuery>()
  const clubSettings: GetClubSettingsQueryResult = {
    timeZone: 'Europe/Madrid',
    currency: 'EUR',
    locale: 'en-GB',
    cancellationDeadlineInHours: {
      [CancellationRequester.CUSTOMER]: 24,
      [CancellationRequester.CLUB]: 0,
    },
    slotDurationInMinutes: 30,
    emailSender: 'Club Example <club@club.example>',
    frontendBaseUrl: 'https://club.example',
    payments: {
      accountId: 'acct_club_made_up',
      taxRateId: 'txr_made_up',
    },
  }
  let sut: MailCustomerNotificationGateway

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [EmailModule],
      providers: [
        MailCustomerNotificationGateway,
        {
          provide: GetClubSettingsQuery,
          useValue: getClubSettingsQuery,
        },
      ],
    })
      .overrideProvider(MailTransport)
      .useValue(transport)
      .compile()

    sut = testingModule.get(MailCustomerNotificationGateway)
  })

  beforeEach(() => {
    transport.clear()
    getClubSettingsQuery.execute.mockResolvedValue(clubSettings)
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
    paymentChannel: PaymentChannel.ONLINE,
    cancellationDeadlineInHours: 24,
    accessToken: 'made-up-token',
  })

  describe('when sending a reservation confirmation', () => {
    it('should send the confirmation email to the customer', async () => {
      const message = buildMessage()

      await sut.sendReservationConfirmed(message)

      const sent = transport.assertSent({
        to: message.customerEmail,
        mail: ReservationConfirmedMail,
      })
      expect(sent.to).toEqual([
        {
          name: message.customerName,
          address: message.customerEmail,
        },
      ])
    })

    it('should send it from the club\'s sender', async () => {
      const message = buildMessage()

      await sut.sendReservationConfirmed(message)

      const sent = transport.assertSent()
      expect(sent.from).toEqual({
        name: 'Club Example',
        address: 'club@club.example',
      })
    })

    it('should show the day and the amount in the club\'s locale and currency', async () => {
      const message = buildMessage()

      await sut.sendReservationConfirmed(message)

      const html = String(transport.assertSent().html).replace(WHITESPACE_RUN, ' ')
      expect(html).toContain('Day: Monday, 16 November 2026')
      expect(html).toContain('Amount paid: €15.00')
    })

    it('should pass the payment channel of the message to the email', async () => {
      const message: ReservationConfirmedMessage = {
        ...buildMessage(),
        paymentChannel: PaymentChannel.DESK,
      }

      await sut.sendReservationConfirmed(message)

      const html = String(transport.assertSent().html).replace(WHITESPACE_RUN, ' ')
      expect(html).toContain('Amount paid at the club: €15.00')
    })

    it('should link to the reservation in the club\'s frontend with the access token in the fragment', async () => {
      const message = buildMessage()

      await sut.sendReservationConfirmed(message)

      expect(transport.assertSent().links).toEqual([
        `${clubSettings.frontendBaseUrl}/court/${message.courtUuid}/reservation/${message.reservationUuid}#token=${message.accessToken}`,
      ])
    })
  })
})
