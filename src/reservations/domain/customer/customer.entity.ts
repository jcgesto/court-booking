import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CustomerUuid } from './customer-uuid.type.js'
import { Email } from './email.value-object.js'
import { PhoneNumber } from './phone-number.value-object.js'

export class Customer {
  private constructor(
    readonly uuid: CustomerUuid,
    readonly fullName: string,
    readonly email: Email,
    readonly phoneNumber: PhoneNumber,
  ) {}

  static create(
    fullName: string,
    email: Email,
    phoneNumber: PhoneNumber,
  ): Customer {
    return new Customer(newUuid<CustomerUuid>(), fullName, email, phoneNumber)
  }

  static restore(
    uuid: CustomerUuid,
    fullName: string,
    email: Email,
    phoneNumber: PhoneNumber,
  ): Customer {
    return new Customer(uuid, fullName, email, phoneNumber)
  }
}
