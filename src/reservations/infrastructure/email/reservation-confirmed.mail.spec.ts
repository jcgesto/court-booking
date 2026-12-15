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
