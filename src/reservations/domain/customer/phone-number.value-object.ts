import { InvalidPhoneNumberError } from './invalid-phone-number.error.js'
import { ValueObject } from '../../../shared/domain/value-object.js'

/** A phone number once formatted: an optional `+`, then 7 to 15 digits, such as `+34600123456`. */
const PHONE_NUMBER_REGEX = /^\+?\d{7,15}$/
/** What people write between a phone number's digits: runs of spaces, dashes and parentheses, as in `(+34) 600-123 456`. */
const PHONE_NUMBER_SEPARATORS = /[\s\-()]+/g

export class PhoneNumber extends ValueObject {
  private constructor(readonly value: string) {
    super()
  }

  static create(phoneNumber: string): PhoneNumber {
    const formattedPhoneNumber = PhoneNumber.format(phoneNumber)

    if (!PHONE_NUMBER_REGEX.test(formattedPhoneNumber)) {
      throw new InvalidPhoneNumberError()
    }

    return new PhoneNumber(formattedPhoneNumber)
  }

  /**
   * Formats a phone number by removing whitespace, dashes and parentheses.
   */
  private static format(phoneNumber: string): string {
    return phoneNumber.replace(PHONE_NUMBER_SEPARATORS, '')
  }
}
