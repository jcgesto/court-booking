const PHONE_NUMBER_REGEX = / ^\+?\d{7,15}$/

export class PhoneNumber {
  private constructor(readonly value: string) {}

  static create(phoneNumber: string): PhoneNumber {
    const formattedPhoneNumber = PhoneNumber.format(phoneNumber)

    if (!PHONE_NUMBER_REGEX.test(formattedPhoneNumber)) {
      throw new Error('Invalid phone number format.')
    }

    return new PhoneNumber(formattedPhoneNumber)
  }

  /**
   * Formats a phone number by removing spaces.
   */
  private static format(phoneNumber: string): string {
    return phoneNumber.replace(/\s+/g, '')
  }
}
