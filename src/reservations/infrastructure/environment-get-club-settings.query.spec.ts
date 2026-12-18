import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { testEnvironmentVariables } from '../../../test/test-environment.js'
import { CancellationRequester } from '../application/use-cases/cancellation-requester.enum.js'
import { EnvironmentGetClubSettingsQuery } from './environment-get-club-settings.query.js'

describe('EnvironmentGetClubSettingsQuery', () => {
  let sut: EnvironmentGetClubSettingsQuery

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [EnvironmentGetClubSettingsQuery],
    }).compile()

    sut = testingModule.get(EnvironmentGetClubSettingsQuery)
  })

  it('should return the club settings from the environment and the constants', async () => {
    await expect(sut.execute()).resolves.toEqual({
      timeZone: testEnvironmentVariables.LOCAL_TIME_ZONE,
      currency: 'EUR',
      locale: 'en-GB',
      cancellationDeadlineInHours: {
        [CancellationRequester.CUSTOMER]: 24,
        [CancellationRequester.CLUB]: 0,
      },
      slotDurationInMinutes: 30,
      emailSender: 'Court Booking <reservations@court-booking.example>',
      frontendBaseUrl: testEnvironmentVariables.FRONTEND_BASE_URL,
      payments: {
        accountId: testEnvironmentVariables.STRIPE_CONNECTED_ACCOUNT_ID,
        taxRateId: testEnvironmentVariables.STRIPE_TAX_RATE_ID,
      },
    })
  })
})
