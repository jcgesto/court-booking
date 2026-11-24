import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

@Injectable()
export class HandlePaymentCompletedUseCase {
  async execute(_reservationUuid: ReservationUuid): Promise<void> {
    return
  }
}
