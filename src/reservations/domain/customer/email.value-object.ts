import { InvalidEmailError } from './invalid-email.error.js'
import { ValueObject } from '../../../shared/domain/value-object.js'

/** An email address: some text without spaces or `@`, an `@`, and a domain with at least one dot, such as `jordan@example.com`. */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class Email extends ValueObject {
  private constructor(readonly value: string) {
    super()
  }

  static create(email: string): Email {
    const formattedEmail = email.trim().toLowerCase()

    if (!EMAIL_REGEX.test(formattedEmail)) {
      throw new InvalidEmailError()
    }

    return new Email(formattedEmail)
  }

  /**
   * Formats an email by trimming whitespace and converting to lowercase.
   */
  private static format(email: string): string {
    return email.trim().toLowerCase()
  }
}
