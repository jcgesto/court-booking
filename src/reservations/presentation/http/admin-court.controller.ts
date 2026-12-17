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
import { ReserveCourtAtDeskUseCase } from '../../application/use-cases/reserve-court-at-desk.use-case.js'
import {
  type ReserveCourtAtDeskBody,
  reserveCourtAtDeskSchema,
} from './reserve-court-at-desk.schema.js'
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
    private readonly reserveCourtAtDeskUseCase: ReserveCourtAtDeskUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createEmptyCourt(
    @Body({ schema: createEmptyCourtSchema }) body: CreateEmptyCourtBody,
  ): Promise<void> {
    await this.createEmptyCourtUseCase.execute(body)
  }

  @Post(':courtUuid/reservation')
  @HttpCode(HttpStatus.CREATED)
  async reserveCourtAtDesk(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Body({ schema: reserveCourtAtDeskSchema }) body: ReserveCourtAtDeskBody,
  ): Promise<{ reservationUuid: ReservationUuid }> {
    const reservationUuid = await this.reserveCourtAtDeskUseCase.execute({
      courtUuid,
      ...body,
    })

    return { reservationUuid }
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
