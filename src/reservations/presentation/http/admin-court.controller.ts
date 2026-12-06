import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import {
  type CreateEmptyCourtBody,
  createEmptyCourtSchema,
} from './create-empty-court.schema.js'
import { CancelReservationUseCase } from '../../application/use-cases/cancel-reservation.use-case.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import { type CourtUuid } from '../../domain/court/court-uuid.type.js'
import { type ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import z from 'zod'

@Controller('admin/court')
export class AdminCourtController {
  constructor(
    private readonly createEmptyCourtUseCase: CreateEmptyCourtUseCase,
    private readonly cancelReservationUseCase: CancelReservationUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createEmptyCourt(
    @Body({ schema: createEmptyCourtSchema }) body: CreateEmptyCourtBody,
  ): Promise<void> {
    await this.createEmptyCourtUseCase.execute(body)
  }

  @Post(':courtUuid/reservation/:reservationUuid/cancellation')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelReservation(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Param('reservationUuid', { schema: z.uuid() })
    reservationUuid: ReservationUuid,
  ): Promise<void> {
    await this.cancelReservationUseCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CLUB,
    )
  }
}
