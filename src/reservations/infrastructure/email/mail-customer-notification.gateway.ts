import { Injectable } from '@nestjs/common'
import { Mailer } from '@nestjs/mail'
import {
  CustomerNotificationGateway,
  type ReservationConfirmedMessage,
} from '../../application/ports/customer-notification.gateway.js'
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
    const managementUrl = await this.getManagementUrl(message)

    await this.mailer.send(ReservationConfirmedMail, {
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
        cancellationDeadlineInHours: message.cancellationDeadlineInHours,
        managementUrl,
      },
    })
  }

  private async getManagementUrl({
    courtUuid,
    reservationUuid,
    accessToken,
  }: ReservationConfirmedMessage): Promise<string> {
    const { frontendBaseUrl } = await this.getClubSettingsQuery.execute()

    return `${frontendBaseUrl}/court/${courtUuid}/reservation/${reservationUuid}#token=${accessToken}`
  }
}
