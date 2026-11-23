import { Cron, CronExpression } from '@nestjs/schedule'
import { ReservationExpirationUseCase } from '../../application/use-cases/reservation-expiration.use-case.js'
import { Injectable } from '@nestjs/common'

@Injectable()
export class ReservationExpirationJob {
  constructor(
    private readonly reservationExpirationUseCase: ReservationExpirationUseCase,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, {
    waitForCompletion: true,
  })
  async handleCron(): Promise<void> {
    await this.reservationExpirationUseCase.execute()
  }
}
