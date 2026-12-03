import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ListCourtReservationsQuery } from '../ports/list-court-reservations.query.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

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
    private readonly configService: ConfigService,
  ) {}

  /**
   * Lists the reservations of a court on a day, today in the club's local time if no day is given.
   */
  execute(
    input: ListCourtReservationsUseCaseInput,
  ): Promise<ListCourtReservationsUseCaseResult[]> {
    const day = input.day
      ? Temporal.PlainDate.from(input.day)
      : this.getLocalToday()

    return this.listCourtReservationsQuery.execute({
      uuid: input.uuid,
      day,
    })
  }

  private getLocalToday(): Temporal.PlainDate {
    // TODO: time zone is currently fixed and it comes from the environment.
    // When including multiclub support, it will come from the configuration of the club itself.
    const localTimeZone =
      this.configService.getOrThrow<string>('LOCAL_TIME_ZONE')

    return Temporal.Now.plainDateISO(localTimeZone)
  }
}
