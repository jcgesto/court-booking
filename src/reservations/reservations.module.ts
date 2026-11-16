import { Module } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from './application/use-cases/create-empty-court.use-case.js'
import { DrizzleCourtRepository } from './infrastructure/drizzle-court.repository.js'

@Module({
  imports: [],
  controllers: [],
  providers: [DrizzleCourtRepository, CreateEmptyCourtUseCase],
})
export class ReservationsModule {}
