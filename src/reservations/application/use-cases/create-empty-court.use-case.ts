import { Injectable } from '@nestjs/common'
import type { CourtRepository } from '../../domain/court/court.repository.js'
import { Court } from '../../domain/court/court.entity.js'

@Injectable()
export class CreateEmptyCourtUseCase {
  public constructor(private readonly courtRepository: CourtRepository) {}

  public async execute(input: any): Promise<void> {
    const nameIsAlreadyTaken = await this.courtRepository.existsByName(
      input.name,
    )

    if (nameIsAlreadyTaken) {
      throw new Error('Court name is already taken.')
    }

    const court = Court.create(
      input.name,
      input.sport,
      input.operatingIntervals,
    )

    await this.courtRepository.save(court)
  }
}
