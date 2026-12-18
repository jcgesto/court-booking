import { Controller, Get, Param } from '@nestjs/common'
import { ClubNotFoundError } from '../../application/errors/club-not-found.error.js'
import {
  GetClubDetailsQuery,
  type GetClubDetailsQueryResult,
} from '../../application/ports/get-club-details.query.js'

@Controller('club')
export class ClubController {
  constructor(private readonly getClubDetailsQuery: GetClubDetailsQuery) {}

  @Get(':club')
  async getClubDetails(
    @Param('club') club: string,
  ): Promise<GetClubDetailsQueryResult> {
    const details = await this.getClubDetailsQuery.execute(club)

    if (!details) {
      throw new ClubNotFoundError()
    }

    return details
  }
}
