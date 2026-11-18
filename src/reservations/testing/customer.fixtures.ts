import { faker } from '@faker-js/faker'
import { Customer } from '../domain/customer/customer.entity.js'
import { Email } from '../domain/customer/email.value-object.js'
import { PhoneNumber } from '../domain/customer/phone-number.value-object.js'

export const getEmail = (): Email =>
  Email.create(faker.internet.email({ provider: 'example.com' }))

export const getPhoneNumber = (): PhoneNumber =>
  PhoneNumber.create(faker.string.numeric(9))

type CustomerOptions = Partial<{
  fullName: string
  email: Email
  phoneNumber: PhoneNumber
}>

/** A new customer; anything not given is random. */
export const getCustomer = ({
  fullName = faker.person.fullName(),
  email = getEmail(),
  phoneNumber = getPhoneNumber(),
}: CustomerOptions = {}): Customer =>
  Customer.create(fullName, email, phoneNumber)
