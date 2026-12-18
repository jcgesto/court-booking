import type { DeepMocked } from '@golevelup/ts-vitest'
import { HttpStatus } from '@nestjs/common'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import {
  GetClubDetailsQuery,
  type GetClubDetailsQueryResult,
} from '../../application/ports/get-club-details.query.js'
import { ClubController } from './club.controller.js'

describe('ClubController', () => {
  const testController = useTestController(ClubController)
  let getClubDetailsQuery: DeepMocked<GetClubDetailsQuery>

  beforeAll(() => {
    getClubDetailsQuery = testController.moduleRef.get(GetClubDetailsQuery)
  })

  describe('GET /club/:clubSlug', () => {
    it('should answer OK with the details from the query', async () => {
      const clubDetails: GetClubDetailsQueryResult = {
        name: 'Court Booking',
        primaryColor: '#1f6feb',
        timeZone: 'Europe/Madrid',
        currency: 'EUR',
        slotDurationInMinutes: 30,
      }
      getClubDetailsQuery.execute.mockResolvedValue(clubDetails)

      const response = await request(testController.app.getHttpServer())
        .get('/club/court-booking')
        .expect(HttpStatus.OK)

      expect(getClubDetailsQuery.execute).toHaveBeenCalledExactlyOnceWith(
        'court-booking',
      )
      expect(response.body).toEqual(clubDetails)
    })

    it('should answer not found when the query finds no club', async () => {
      getClubDetailsQuery.execute.mockResolvedValue(null)

      const response = await request(testController.app.getHttpServer())
        .get('/club/another-club')
        .expect(HttpStatus.NOT_FOUND)

      expect(response.body).toMatchObject({ errorCode: 'CLUB_NOT_FOUND' })
    })
  })
})
