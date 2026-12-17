import { Injectable } from '@nestjs/common'
import { Mailer } from '@nestjs/mail'
import { CustomerNotificationGateway } from '../../application/ports/customer-notification.gateway.js'
import type { ReservationConfirmedMessage } from '../../application/ports/reservation-confirmed-message.type.js'
import { GetClubSettingsQuery } from '../../application/ports/get-club-settings.query.js'
import { ReservationConfirmedMail } from './reservation-confirmed.mail.js'

/** Adapter that implements CustomerNotificationGateway with emails sent through @nestjs/mail. */
@Injectable()
export class MailCustomerNotificationGateway implements CustomerNotificationGateway {
  constructor(
    private readonly mailer: Mailer,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  async sendReservationConfirmed(
    message: ReservationConfirmedMessage,
  ): Promise<void> {
    const {
      emailSender,
      currency,
      locale,
      frontendBaseUrl,
    } = await this.getClubSettingsQuery.execute()
    const managementUrl = this.getManagementUrl(frontendBaseUrl, message)

    await this.mailer.send(ReservationConfirmedMail, {
      from: emailSender,
      to: {
        name: message.customerName,
        address: message.customerEmail,
      },
      data: {
        customerName: message.customerName,
        courtName: message.courtName,
        start: message.start,
        end: message.end,
        amountInCents: message.amountInCents,
        paymentChannel: message.paymentChannel,
        cancellationDeadlineInHours: message.cancellationDeadlineInHours,
        managementUrl,
        currency,
        locale,
      },
    })
  }

  private getManagementUrl(
    frontendBaseUrl: string,
    {
      courtUuid,
      reservationUuid,
      accessToken,
    }: ReservationConfirmedMessage,
  ): string {
    return `${frontendBaseUrl}/court/${courtUuid}/reservation/${reservationUuid}#token=${accessToken}`
  }
}
