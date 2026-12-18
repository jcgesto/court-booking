import { Controller, Get, Param } from '@nestjs/common'
import { ClubNotFoundError } from '../../application/errors/club-not-found.error.js'
import {
  GetClubDetailsQuery,
  type GetClubDetailsQueryResult,
} from '../../application/ports/get-club-details.query.js'

@Controller('club')
export class ClubController {
  constructor(private readonly getClubDetailsQuery: GetClubDetailsQuery) {}

  @Get(':clubSlug')
  async getClubDetails(
    @Param('clubSlug') clubSlug: string,
  ): Promise<GetClubDetailsQueryResult> {
    const clubDetails = await this.getClubDetailsQuery.execute(clubSlug)

    if (!clubDetails) {
      throw new ClubNotFoundError()
    }

    return clubDetails
  }
}
