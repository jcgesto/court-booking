import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { CourtRepository } from './domain/court/court.repository.js'
import { DrizzleCourtRepository } from './infrastructure/drizzle-court.repository.js'

@Module({
  imports: [],
  controllers: [],
  providers: [
    { provide: CourtRepository, useClass: DrizzleCourtRepository },
    CreateEmptyCourtUseCase,
  ],
})
export class ReservationsModule {}
