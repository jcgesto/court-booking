import { HttpStatus } from '@nestjs/common'
import request from 'supertest'
import { testEnvironmentVariables } from '../../../../test/test-environment.js'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'

describe('ClubController (e2e)', () => {
  useTestDatabase()
  const testApp = useTestApp()

  describe('GET /club/:clubSlug', () => {
    it('should answer the public details of the club', async () => {
      const response = await request(testApp.app.getHttpServer())
        .get('/club/court-booking')
        .expect(HttpStatus.OK)

      expect(response.body).toEqual({
        name: 'Court Booking',
        primaryColor: '#1f6feb',
        timeZone: testEnvironmentVariables.LOCAL_TIME_ZONE,
        currency: 'EUR',
        slotDurationInMinutes: 30,
      })
    })
  })
})
