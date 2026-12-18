import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  GetClubSettingsQuery,
  type GetClubSettingsQueryResult,
} from '../application/ports/get-club-settings.query.js'
import { CancellationRequester } from '../application/use-cases/cancellation-requester.enum.js'

const CURRENCY = 'EUR'
const LOCALE = 'en-GB'
const CANCELLATION_DEADLINE_IN_HOURS: Record<CancellationRequester, number> = {
  [CancellationRequester.CUSTOMER]: 24,
  [CancellationRequester.CLUB]: 0,
}
const SLOT_DURATION_IN_MINUTES = 30
const EMAIL_SENDER = 'Court Booking <reservations@court-booking.example>'

/**
 * Adapter that implements GetClubSettingsQuery with the environment variables
 * and the constants of the single club there is today.
 */
@Injectable()
export class EnvironmentGetClubSettingsQuery implements GetClubSettingsQuery {
  constructor(private readonly configService: ConfigService) {}

  execute(): Promise<GetClubSettingsQueryResult> {
    return Promise.resolve({
      timeZone: this.configService.getOrThrow<string>('LOCAL_TIME_ZONE'),
      currency: CURRENCY,
      locale: LOCALE,
      cancellationDeadlineInHours: CANCELLATION_DEADLINE_IN_HOURS,
      slotDurationInMinutes: SLOT_DURATION_IN_MINUTES,
      emailSender: EMAIL_SENDER,
      frontendBaseUrl: this.configService.getOrThrow<string>('FRONTEND_BASE_URL'),
      payments: {
        accountId: this.configService.getOrThrow<string>('STRIPE_CONNECTED_ACCOUNT_ID'),
        taxRateId: this.configService.getOrThrow<string>('STRIPE_TAX_RATE_ID'),
      },
    })
  }
}
