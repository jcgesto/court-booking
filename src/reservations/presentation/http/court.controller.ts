import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'
import {
  type ReserveCourtBody,
  reserveCourtSchema,
} from './reserve-court.schema.js'
import {
  ReserveCourtInput,
  ReserveCourtUseCase,
} from '../../application/use-cases/reserve-court.use-case.js'
import { type CourtUuid } from '../../domain/court/court-uuid.type.js'
import z from 'zod'

@Controller('court')
export class CourtController {
  constructor(private readonly reserveCourtUseCase: ReserveCourtUseCase) {}

  @Post(':courtUuid/reservation')
  @HttpCode(201)
  async reserveCourt(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Body({ schema: reserveCourtSchema }) body: ReserveCourtBody,
  ): Promise<string> {
    const input: ReserveCourtInput = {
      courtUuid,
      ...body,
    }

    return this.reserveCourtUseCase.execute(input)
  }
}
