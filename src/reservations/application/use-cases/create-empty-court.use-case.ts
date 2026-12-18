import { CourtNameAlreadyTakenError } from '../errors/court-name-already-taken.error.js'
import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { Court } from '../../domain/court/court.entity.js'
import { Sport } from '../../domain/court/sport.enum.js'
import { CourtOperatingInterval } from '../../domain/court/court-operating-interval.value-object.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { SlotDuration } from '../../domain/shared/slot-duration.value-object.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'

export interface CreateEmptyCourtInput {
  name: string
  sport: Sport
  costPerSlot: number
  operatingIntervals: {
    weekDay: Weekday
    start: string
    end: string
  }[]
}

@Injectable()
export class CreateEmptyCourtUseCase {
  public constructor(
    private readonly courtRepository: CourtRepository,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  public async execute(input: CreateEmptyCourtInput): Promise<void> {
    const nameIsAlreadyTaken = await this.courtRepository.existsByName(
      input.name,
    )

    if (nameIsAlreadyTaken) {
      throw new CourtNameAlreadyTakenError()
    }

    const courtOperatingIntervals = input.operatingIntervals.map((interval) =>
      CourtOperatingInterval.create(
        interval.weekDay,
        interval.start,
        interval.end,
      ))

    const { slotDurationInMinutes } = await this.getClubSettingsQuery.execute()
    const slotDuration = SlotDuration.create(slotDurationInMinutes)

    const court = Court.create(
      input.name,
      input.sport,
      input.costPerSlot,
      courtOperatingIntervals,
      slotDuration,
    )

    await this.courtRepository.save(court)
  }
}
