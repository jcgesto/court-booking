import { InferSelectModel } from 'drizzle-orm'
import { Customer } from '../../domain/customer/customer.entity.js'
import { customer } from './customer.table.js'
import { Email } from '../../domain/customer/email.value-object.js'
import { PhoneNumber } from '../../domain/customer/phone-number.value-object.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

type CustomerRow = InferSelectModel<typeof customer>

export const customerMapper = {
  toDomain(raw: CustomerRow): Customer {
    return Customer.restore(
      raw.uuid,
      raw.fullName,
      Email.create(raw.email),
      PhoneNumber.create(raw.phoneNumber),
    )
  },

  toPersistence(
    entity: Customer,
    reservationUuid: ReservationUuid,
  ): Omit<CustomerRow, 'createdAt' | 'updatedAt'> {
    return {
      uuid: entity.uuid,
      reservationUuid,
      fullName: entity.fullName,
      email: entity.email.value,
      phoneNumber: entity.phoneNumber.value,
    }
  },
}
