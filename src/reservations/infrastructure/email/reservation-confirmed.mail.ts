import { html, type MailContent, type Mailable } from '@nestjs/mail'

// TODO: with several clubs, the currency will come from each club's configuration.
const CURRENCY = 'EUR'
const LOCALE = 'en-GB'

export interface ReservationConfirmedMailData {
  customerName: string
  courtName: string
  start: Temporal.PlainDateTime
  end: Temporal.PlainDateTime
  amountInCents: number
  cancellationDeadlineInHours: number
  managementUrl: string
}

/** The email that tells the customer their reservation is confirmed. */
export class ReservationConfirmedMail implements Mailable<ReservationConfirmedMailData> {
  render(data: ReservationConfirmedMailData): MailContent {
    const day = this.formatDay(data.start)
    const hours = `${this.formatTime(data.start)} – ${this.formatTime(data.end)}`

    return {
      subject: `Reservation confirmed: ${data.courtName}, ${day}`,
      html: html`
        <p>Hi ${data.customerName},</p>
        <p>Your reservation is confirmed.</p>
        <ul>
          <li>Court: ${data.courtName}</li>
          <li>Day: ${day}</li>
          <li>Time: ${hours}</li>
          <li>Amount paid: ${this.formatAmount(data.amountInCents)}</li>
        </ul>
        <p>
          You can cancel it, with a full refund, up to
          ${data.cancellationDeadlineInHours} hours before it starts.
        </p>
        <p><a href="${data.managementUrl}">Manage your reservation</a></p>
      `,
    }
  }

  private formatDay(dateTime: Temporal.PlainDateTime): string {
    return dateTime.toPlainDate().toLocaleString(LOCALE, { dateStyle: 'full' })
  }

  private formatTime(dateTime: Temporal.PlainDateTime): string {
    return dateTime
      .toPlainTime()
      .toLocaleString(LOCALE, {
        hour: '2-digit',
        minute: '2-digit',
      })
  }

  private formatAmount(amountInCents: number): string {
    return new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency: CURRENCY,
    }).format(amountInCents / 100)
  }
}
