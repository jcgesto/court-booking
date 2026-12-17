import { html, type MailContent, type Mailable } from '@nestjs/mail'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'

export interface ReservationConfirmedMailData {
  customerName: string
  courtName: string
  start: Temporal.PlainDateTime
  end: Temporal.PlainDateTime
  amountInCents: number
  paymentChannel: PaymentChannel
  cancellationDeadlineInHours: number
  managementUrl: string
  currency: string
  locale: string
}

/** The email that tells the customer their reservation is confirmed. */
export class ReservationConfirmedMail implements Mailable<ReservationConfirmedMailData> {
  render(data: ReservationConfirmedMailData): MailContent {
    const day = this.formatDay(data.start, data.locale)
    const isDesk = data.paymentChannel === PaymentChannel.DESK
    const amountLabel = isDesk
      ? 'Amount paid at the club'
      : 'Amount paid'
    const hours = `${this.formatTime(data.start, data.locale)} – ${this.formatTime(data.end, data.locale)}`

    return {
      subject: `Reservation confirmed: ${data.courtName}, ${day}`,
      html: html`
        <p>Hi ${data.customerName},</p>
        <p>Your reservation is confirmed.</p>
        <ul>
          <li>Court: ${data.courtName}</li>
          <li>Day: ${day}</li>
          <li>Time: ${hours}</li>
          <li>${amountLabel}: ${this.formatAmount(data.amountInCents, data.currency, data.locale)}</li>
        </ul>
        <p>${this.getCancellationText(data, isDesk)}</p>
        <p><a href="${data.managementUrl}">Manage your reservation</a></p>
      `,
    }
  }

  private getCancellationText(
    data: ReservationConfirmedMailData,
    isDesk: boolean,
  ): string {
    if (isDesk) {
      return `You can cancel it up to ${data.cancellationDeadlineInHours} hours before it starts. Refunds are handled at the club.`
    }

    return `You can cancel it, with a full refund, up to ${data.cancellationDeadlineInHours} hours before it starts.`
  }

  private formatDay(dateTime: Temporal.PlainDateTime, locale: string): string {
    return dateTime.toPlainDate().toLocaleString(locale, { dateStyle: 'full' })
  }

  private formatTime(dateTime: Temporal.PlainDateTime, locale: string): string {
    return dateTime
      .toPlainTime()
      .toLocaleString(locale, {
        hour: '2-digit',
        minute: '2-digit',
      })
  }

  private formatAmount(
    amountInCents: number,
    currency: string,
    locale: string,
  ): string {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).format(amountInCents / 100)
  }
}
