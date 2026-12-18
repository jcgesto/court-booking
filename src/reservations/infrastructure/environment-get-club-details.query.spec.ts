import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { GetClubSettingsQuery } from '../application/ports/get-club-settings.query.js'
import { EnvironmentGetClubDetailsQuery } from './environment-get-club-details.query.js'
import { EnvironmentGetClubSettingsQuery } from './environment-get-club-settings.query.js'

describe('EnvironmentGetClubDetailsQuery', () => {
  let sut: EnvironmentGetClubDetailsQuery
  let getClubSettingsQuery: GetClubSettingsQuery

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [
        EnvironmentGetClubDetailsQuery,
        {
          provide: GetClubSettingsQuery,
          useClass: EnvironmentGetClubSettingsQuery,
        },
      ],
    }).compile()

    sut = testingModule.get(EnvironmentGetClubDetailsQuery)
    getClubSettingsQuery = testingModule.get(GetClubSettingsQuery)
  })

  it('should return exactly the public details of the club with its slug', async () => {
    const clubSettings = await getClubSettingsQuery.execute()

    await expect(sut.execute('court-booking')).resolves.toEqual({
      name: 'Court Booking',
      primaryColor: '#1f6feb',
      timeZone: clubSettings.timeZone,
      currency: clubSettings.currency,
      slotDurationInMinutes: clubSettings.slotDurationInMinutes,
    })
  })

  it('should return null for any other slug', async () => {
    await expect(sut.execute('another-club')).resolves.toBeNull()
  })
})
