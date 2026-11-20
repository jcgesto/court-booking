import { faker } from '@faker-js/faker'
import { Payment } from '../domain/payment/payment.entity.js'

/** A new payment; the amount is random if not given. */
export const getPayment = ({
  amount = faker.number.int({ min: 1, max: 50000 }),
}: Partial<{ amount: number }> = {}): Payment => Payment.create(amount)
