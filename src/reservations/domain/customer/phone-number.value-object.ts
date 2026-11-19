import { InvalidPhoneNumberError } from './invalid-phone-number.error.js'
import { ValueObject } from '../../../shared/domain/value-object.js'

const PHONE_NUMBER_REGEX = /^\+?\d{7,15}$/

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
    return phoneNumber.replace(/[\s\-()]+/g, '')
  }
}
