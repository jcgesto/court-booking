import { InvalidEmailError } from './invalid-email.error.js'
import { faker } from '@faker-js/faker'
import { Email } from './email.value-object.js'

describe('Email', () => {
  describe('when creating an email value object', () => {
    it('should create an email from a valid address', () => {
      const address = faker.internet.email()

      const email = Email.create(address)

      expect(email.value).toBe(address.toLowerCase())
    })

    it('should trim surrounding whitespace', () => {
      const address = faker.internet.email()

      const email = Email.create(`  ${address}  `)

      expect(email.value).toBe(address.toLowerCase())
    })

    it('should convert the address to lowercase', () => {
      const address = faker.internet.email().toUpperCase()

      const email = Email.create(address)

      expect(email.value).toBe(address.toLowerCase())
    })

    it.each([
      ['is empty', ''],
      ['is only whitespace', '   '],
      ['has no @', 'jane.doe.example.com'],
      ['has no local part', '@example.com'],
      ['has no domain', 'jane.doe@'],
      ['has no dot in the domain', 'jane.doe@example'],
      ['has nothing after the last dot', 'jane.doe@example.'],
      ['has two @', 'jane@doe@example.com'],
      ['has whitespace inside', 'jane doe@example.com'],
    ])('should reject an address that %s', (_case, address) => {
      expect(() => Email.create(address)).toThrow(InvalidEmailError)
    })
  })
})
