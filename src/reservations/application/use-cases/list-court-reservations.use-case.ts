import { Injectable } from '@nestjs/common'
import { ListCourtReservationsQuery } from '../ports/list-court-reservations.query.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'

export interface ListCourtReservationsUseCaseInput {
  uuid: CourtUuid
  /** YYYY-MM-DD, in the club's local time. */
  day?: string
}

export interface ListCourtReservationsUseCaseResult {
  uuid: ReservationUuid
  startTime: Temporal.PlainDateTime
  endTime: Temporal.PlainDateTime
}

@Injectable()
export class ListCourtReservationsUseCase {
  constructor(
    private readonly listCourtReservationsQuery: ListCourtReservationsQuery,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  /**
   * Lists the reservations of a court on a day, today in the club's local time if no day is given.
   */
  async execute(
    input: ListCourtReservationsUseCaseInput,
  ): Promise<ListCourtReservationsUseCaseResult[]> {
    const day = input.day
      ? Temporal.PlainDate.from(input.day)
      : await this.getLocalToday()

    return this.listCourtReservationsQuery.execute({
      uuid: input.uuid,
      day,
    })
  }

  private async getLocalToday(): Promise<Temporal.PlainDate> {
    const { timeZone } = await this.getClubSettingsQuery.execute()

    return Temporal.Now.plainDateISO(timeZone)
  }
}
