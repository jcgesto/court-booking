import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import {
  GetCourtReservationQuery,
  GetCourtReservationQueryInput,
  GetCourtReservationQueryResult,
} from '../../application/ports/get-court-reservation.query.js'

/** Adapter that implements GetCourtReservationQuery with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleGetCourtReservationQuery implements GetCourtReservationQuery {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async execute(
    input: GetCourtReservationQueryInput,
  ): Promise<GetCourtReservationQueryResult | null> {
    const payment =
      await this.drizzleTransactionManager.executor.query.payment.findFirst({
        columns: {
          amount: true,
          status: true,
        },
        with: {
          reservation: {
            columns: {
              startTime: true,
              endTime: true,
              status: true,
            },
            with: {
              customer: {
                columns: {
                  fullName: true,
                  email: true,
                  phoneNumber: true,
                },
              },
            },
          },
        },
        where: {
          reservation: {
            uuid: input.reservationUuid,
            courtUuid: input.courtUuid,
          },
        },
      })

    if (!payment) {
      return null
    }

    const { reservation } = payment

    return {
      startTime: Temporal.PlainDateTime.from(reservation.startTime),
      endTime: Temporal.PlainDateTime.from(reservation.endTime),
      status: reservation.status,
      payment: {
        amount: payment.amount,
        status: payment.status,
      },
      customer: reservation.customer,
    }
  }
}
