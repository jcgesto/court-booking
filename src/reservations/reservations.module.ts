import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { CourtRepository } from './domain/court/court.repository.js'
import { DrizzleCourtRepository } from './infrastructure/drizzle-court.repository.js'
import { ReserveCourtUseCase } from './application/use-cases/reserve-court.use-case.js'
import { CourtController } from './presentation/http/court.controller.js'

@Module({
  imports: [],
  controllers: [CourtController],
  providers: [
    { provide: CourtRepository, useClass: DrizzleCourtRepository },
    CreateEmptyCourtUseCase,
    ReserveCourtUseCase,
  ],
})
export class ReservationsModule {}
