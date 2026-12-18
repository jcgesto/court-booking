import { CancellationRequester } from '../use-cases/cancellation-requester.enum.js'
import type { SlotDurationInMinutes } from '../../domain/shared/slot-duration.value-object.js'

export interface GetClubSettingsQueryResult {
  timeZone: string
  currency: string
  locale: string
  cancellationDeadlineInHours: Record<CancellationRequester, number>
  /** The duration of the club's slots in minutes: 15, 30 or 60. Use cases pass it to the domain as a SlotDuration. */
  slotDurationInMinutes: SlotDurationInMinutes
  emailSender: string
  frontendBaseUrl: string
  /** The payment provider's ids for the club, only read by the payment adapter. */
  payments: {
    /** The club's account with the payment provider, which every payment and refund goes through. */
    accountId: string
    taxRateId: string
  }
}

/** Port that defines the query for the club's settings. */
export abstract class GetClubSettingsQuery {
  // TODO: there is a single, implicit club. execute() will receive the club's
  // id when the club exists ("Model the club, for several clubs").
  abstract execute(): Promise<GetClubSettingsQueryResult>
}
