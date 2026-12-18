import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  GetClubDetailsQuery,
  type GetClubDetailsQueryResult,
} from '../application/ports/get-club-details.query.js'

const SLUG = 'court-booking'
const NAME = 'Court Booking'
const PRIMARY_COLOR = '#1f6feb'
const CURRENCY = 'EUR'
const SLOT_DURATION_IN_MINUTES = 30

/**
 * Adapter that implements GetClubDetailsQuery with the environment variables
 * and the constants of the single club there is today.
 */
@Injectable()
export class EnvironmentGetClubDetailsQuery implements GetClubDetailsQuery {
  constructor(private readonly configService: ConfigService) {}

  execute(slug: string): Promise<GetClubDetailsQueryResult | null> {
    if (slug !== SLUG) {
      return Promise.resolve(null)
    }

    return Promise.resolve({
      name: NAME,
      primaryColor: PRIMARY_COLOR,
      timeZone: this.configService.getOrThrow<string>('LOCAL_TIME_ZONE'),
      currency: CURRENCY,
      slotDurationInMinutes: SLOT_DURATION_IN_MINUTES,
    })
  }
}
