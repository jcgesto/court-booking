import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import {
  ReservationConfirmedMail,
  type ReservationConfirmedMailData,
} from './reservation-confirmed.mail.js'

/** Every run of spaces, tabs and line breaks, such as the indentation between two HTML tags. */
const WHITESPACE_RUN = /\s+/g

describe('ReservationConfirmedMail', () => {
  const mail = new ReservationConfirmedMail()

  const buildData = (
    data: Partial<ReservationConfirmedMailData> = {},
  ): ReservationConfirmedMailData => ({
    customerName: 'Jordan Example',
    courtName: 'Central court',
    start: Temporal.PlainDateTime.from('2026-11-16T10:00'),
    end: Temporal.PlainDateTime.from('2026-11-16T11:30'),
    amountInCents: 1500,
    paymentChannel: PaymentChannel.ONLINE,
    cancellationDeadlineInHours: 24,
    managementUrl:
      'https://frontend.example/court/c/reservation/r#token=made-up-token',
    currency: 'EUR',
    locale: 'en-GB',
    ...data,
  })

  const renderHtml = (data: ReservationConfirmedMailData): string =>
    String(mail.render(data).html).replace(WHITESPACE_RUN, ' ')

  it('should name the court and the day in the subject', () => {
    expect(mail.render(buildData()).subject).toBe(
      'Reservation confirmed: Central court, Monday, 16 November 2026',
    )
  })

  it('should show the customer, the court, the day, the time and the amount paid', () => {
    const html = renderHtml(buildData())

    expect(html).toContain('Hi Jordan Example,')
    expect(html).toContain('Court: Central court')
    expect(html).toContain('Day: Monday, 16 November 2026')
    expect(html).toContain('Time: 10:00 – 11:30')
    expect(html).toContain('Amount paid: €15.00')
  })

  it('should show the day and the amount in the currency and the locale it receives', () => {
    const html = renderHtml(buildData({
      currency: 'USD',
      locale: 'en-US',
    }))

    expect(html).toContain('Day: Monday, November 16, 2026')
    expect(html).toContain('Amount paid: $15.00')
  })

  it('should show the cancellation deadline', () => {
    const html = renderHtml(buildData({ cancellationDeadlineInHours: 48 }))

    expect(html).toContain('up to 48 hours before it starts')
  })

  it('should offer a full refund to an online payment', () => {
    const html = renderHtml(buildData())

    expect(html).toContain('You can cancel it, with a full refund, up to 24 hours')
    expect(html).not.toContain('Refunds are handled at the club')
  })

  describe('when the reservation is paid at the desk', () => {
    it('should show the amount paid at the club, 0 included', () => {
      expect(renderHtml(buildData({ paymentChannel: PaymentChannel.DESK }))).toContain(
        'Amount paid at the club: €15.00',
      )
      expect(
        renderHtml(buildData({
          paymentChannel: PaymentChannel.DESK,
          amountInCents: 0,
        })),
      ).toContain('Amount paid at the club: €0.00')
    })

    it('should say that refunds are handled at the club', () => {
      const html = renderHtml(buildData({ paymentChannel: PaymentChannel.DESK }))

      expect(html).toContain(
        'You can cancel it up to 24 hours before it starts. Refunds are handled at the club.',
      )
      expect(html).not.toContain('with a full refund')
    })
  })

  it('should link to the management page', () => {
    const managementUrl = 'https://frontend.example/court/c/reservation/r#token=made-up-token'

    const html = renderHtml(buildData({ managementUrl }))

    expect(html).toContain(`<a href="${managementUrl}">`)
  })

  it('should escape the values it shows', () => {
    const html = renderHtml(buildData({ customerName: '<b>Jordan</b>' }))

    expect(html).not.toContain('<b>Jordan</b>')
    expect(html).toContain('&lt;b&gt;Jordan&lt;/b&gt;')
  })
})
