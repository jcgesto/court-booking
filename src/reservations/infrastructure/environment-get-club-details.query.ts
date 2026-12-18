import { Injectable } from '@nestjs/common'
import {
  GetClubDetailsQuery,
  type GetClubDetailsQueryResult,
} from '../application/ports/get-club-details.query.js'
import { GetClubSettingsQuery } from '../application/ports/get-club-settings.query.js'

const SLUG = 'court-booking'
const NAME = 'Court Booking'
const PRIMARY_COLOR = '#1f6feb'

/**
 * Adapter that implements GetClubDetailsQuery with the constants of the single
 * club there is today and its settings.
 */
@Injectable()
export class EnvironmentGetClubDetailsQuery implements GetClubDetailsQuery {
  constructor(private readonly getClubSettingsQuery: GetClubSettingsQuery) {}

  async execute(slug: string): Promise<GetClubDetailsQueryResult | null> {
    if (slug !== SLUG) {
      return null
    }

    const clubSettings = await this.getClubSettingsQuery.execute()

    return {
      name: NAME,
      primaryColor: PRIMARY_COLOR,
      timeZone: clubSettings.timeZone,
      currency: clubSettings.currency,
      slotDurationInMinutes: clubSettings.slotDurationInMinutes,
    }
  }
}
