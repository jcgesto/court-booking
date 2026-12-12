import { InvalidPhoneNumberError } from './invalid-phone-number.error.js'
import { faker } from '@faker-js/faker'
import { PhoneNumber } from './phone-number.value-object.js'

const digits = (length: number | {
  min: number
  max: number
}): string =>
  faker.string.numeric({
    length,
    allowLeadingZeros: true,
  })

describe('PhoneNumber', () => {
  describe('when creating a phone number value object', () => {
    it('should create a phone number from 7 to 15 digits', () => {
      const number = digits({
        min: 7,
        max: 15,
      })

      const phoneNumber = PhoneNumber.create(number)

      expect(phoneNumber.value).toBe(number)
    })

    it('should accept a leading +', () => {
      const number = `+${digits({
        min: 7,
        max: 15,
      })}`

      const phoneNumber = PhoneNumber.create(number)

      expect(phoneNumber.value).toBe(number)
    })

    it('should remove whitespace', () => {
      const number = `+${digits(11)}`
      const numberWithSpaces = ` ${number.slice(0, 3)} ${number.slice(3, 6)}\t${number.slice(6)} `

      const phoneNumber = PhoneNumber.create(numberWithSpaces)

      expect(phoneNumber.value).toBe(number)
    })

    it('should remove dashes', () => {
      const number = `+${digits(11)}`
      const numberWithDashes = `${number.slice(0, 3)}-${number.slice(3, 6)}-${number.slice(6)}`

      const phoneNumber = PhoneNumber.create(numberWithDashes)

      expect(phoneNumber.value).toBe(number)
    })

    it('should remove parentheses', () => {
      const number = digits(9)
      const numberWithParentheses = `(${number.slice(0, 3)})${number.slice(3)}`

      const phoneNumber = PhoneNumber.create(numberWithParentheses)

      expect(phoneNumber.value).toBe(number)
    })

    it.each([
      ['is empty', ''],
      ['has fewer than 7 digits', digits(6)],
      ['has more than 15 digits', digits(16)],
      ['has letters', `${digits(5)}abc`],
      ['has a + that is not at the start', `${digits(4)}+${digits(5)}`],
    ])('should reject a phone number that %s', (_case, number) => {
      expect(() => PhoneNumber.create(number)).toThrow(InvalidPhoneNumberError)
    })
  })
})
