import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Mailer } from '@nestjs/mail'
import {
  CustomerNotificationGateway,
  type ReservationConfirmedMessage,
} from '../../application/ports/customer-notification.gateway.js'
import { ReservationConfirmedMail } from './reservation-confirmed.mail.js'

/** Adapter that implements CustomerNotificationGateway with emails sent through @nestjs/mail. */
@Injectable()
export class MailCustomerNotificationGateway implements CustomerNotificationGateway {
  constructor(
    private readonly mailer: Mailer,
    private readonly configService: ConfigService,
  ) {}

  async sendReservationConfirmed(
    message: ReservationConfirmedMessage,
  ): Promise<void> {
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
        managementUrl: this.getManagementUrl(message),
      },
    })
  }

  private getManagementUrl({
    courtUuid,
    reservationUuid,
    accessToken,
  }: ReservationConfirmedMessage): string {
    const baseUrl = this.configService.getOrThrow<string>('FRONTEND_BASE_URL')

    return `${baseUrl}/court/${courtUuid}/reservation/${reservationUuid}#token=${accessToken}`
  }
}
