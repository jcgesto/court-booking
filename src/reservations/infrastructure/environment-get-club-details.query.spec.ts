import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { testEnvironmentVariables } from '../../../test/test-environment.js'
import { EnvironmentGetClubDetailsQuery } from './environment-get-club-details.query.js'

describe('EnvironmentGetClubDetailsQuery', () => {
  let sut: EnvironmentGetClubDetailsQuery

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [EnvironmentGetClubDetailsQuery],
    }).compile()

    sut = testingModule.get(EnvironmentGetClubDetailsQuery)
  })

  it('should return exactly the public details of the club with its slug', async () => {
    await expect(sut.execute('court-booking')).resolves.toEqual({
      name: 'Court Booking',
      primaryColor: '#1f6feb',
      timeZone: testEnvironmentVariables.LOCAL_TIME_ZONE,
      currency: 'EUR',
      slotDurationInMinutes: 30,
    })
  })

  it('should return null for any other slug', async () => {
    await expect(sut.execute('another-club')).resolves.toBeNull()
  })
})
