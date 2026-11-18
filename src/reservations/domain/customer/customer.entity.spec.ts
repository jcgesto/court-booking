import { faker } from '@faker-js/faker'
import { Customer } from './customer.entity.js'
import { CustomerUuid } from './customer-uuid.type.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { getEmail, getPhoneNumber } from '../../testing/customer.fixtures.js'

describe('Customer', () => {
  describe('when creating a customer', () => {
    it('should create a customer', () => {
      const fullName = faker.person.fullName()
      const email = getEmail()
      const phoneNumber = getPhoneNumber()

      const customer = Customer.create(fullName, email, phoneNumber)

      expect(customer.uuid).toBeDefined()
      expect(customer.fullName).toBe(fullName)
      expect(customer.email).toBe(email)
      expect(customer.phoneNumber).toBe(phoneNumber)
    })

    it('should generate a different uuid for each customer', () => {
      const create = (): Customer =>
        Customer.create(faker.person.fullName(), getEmail(), getPhoneNumber())

      expect(create().uuid).not.toBe(create().uuid)
    })
  })

  describe('when restoring a customer', () => {
    it('should keep the stored uuid and data', () => {
      const uuid = newUuid<CustomerUuid>()
      const fullName = faker.person.fullName()
      const email = getEmail()
      const phoneNumber = getPhoneNumber()

      const customer = Customer.restore(uuid, fullName, email, phoneNumber)

      expect(customer.uuid).toBe(uuid)
      expect(customer.fullName).toBe(fullName)
      expect(customer.email).toBe(email)
      expect(customer.phoneNumber).toBe(phoneNumber)
    })
  })
})
