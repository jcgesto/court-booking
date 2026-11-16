const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export class Email {
  private constructor(readonly value: string) {}

  static create(email: string): Email {
    const formattedEmail = email.trim().toLowerCase()

    if (!EMAIL_REGEX.test(formattedEmail)) {
      throw new Error('Invalid email format.')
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
