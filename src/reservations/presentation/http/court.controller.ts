import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ReservationAccessTokenGuard } from './reservation-access-token.guard.js'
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
import { type ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CancelReservationUseCase } from '../../application/use-cases/cancel-reservation.use-case.js'
import { CancellationRequester } from '../../application/use-cases/cancellation-requester.enum.js'
import {
  GetCourtReservationQuery,
  type GetCourtReservationQueryResult,
} from '../../application/ports/get-court-reservation.query.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import {
  ListCourtsQuery,
  ListCourtsQueryResult,
} from '../../application/ports/list-courts.query.js'
import {
  type ListCourtReservationsParams,
  listCourtReservationsSchema,
} from './list-court-reservations.schema.js'
import {
  ListCourtReservationsUseCase,
  ListCourtReservationsUseCaseInput,
  ListCourtReservationsUseCaseResult,
} from '../../application/use-cases/list-court-reservations.use-case.js'

@Controller('court')
export class CourtController {
  constructor(
    private readonly reserveCourtUseCase: ReserveCourtUseCase,
    private readonly cancelReservationUseCase: CancelReservationUseCase,
    private readonly listCourtsQuery: ListCourtsQuery,
    private readonly listCourtReservationsUseCase: ListCourtReservationsUseCase,
    private readonly getCourtReservationQuery: GetCourtReservationQuery,
  ) {}

  @Get()
  async listCourts(): Promise<ListCourtsQueryResult[]> {
    return this.listCourtsQuery.execute()
  }

  @Get(':courtUuid/reservation')
  async listCourtReservations(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Query({ schema: listCourtReservationsSchema })
    params: ListCourtReservationsParams,
  ): Promise<ListCourtReservationsUseCaseResult[]> {
    const input: ListCourtReservationsUseCaseInput = {
      uuid: courtUuid,
      day: params.day,
    }

    return this.listCourtReservationsUseCase.execute(input)
  }

  @Get(':courtUuid/reservation/:reservationUuid')
  @UseGuards(ReservationAccessTokenGuard)
  async getCourtReservation(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Param('reservationUuid', { schema: z.uuid() })
    reservationUuid: ReservationUuid,
  ): Promise<GetCourtReservationQueryResult> {
    const reservation = await this.getCourtReservationQuery.execute({
      courtUuid,
      reservationUuid,
    })

    if (!reservation) {
      throw new ReservationNotFoundError()
    }

    return reservation
  }

  @Post(':courtUuid/reservation')
  @HttpCode(HttpStatus.CREATED)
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

  @Post(':courtUuid/reservation/:reservationUuid/cancellation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ReservationAccessTokenGuard)
  async cancelReservation(
    @Param('courtUuid', { schema: z.uuid() }) courtUuid: CourtUuid,
    @Param('reservationUuid', { schema: z.uuid() })
    reservationUuid: ReservationUuid,
  ): Promise<void> {
    await this.cancelReservationUseCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )
  }
}
