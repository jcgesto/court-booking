import request from 'supertest'
import { useTestApp } from '../../../../test/e2e/test-app.js'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'

describe('AdminCourtController (e2e)', () => {
  const db = useTestDatabase()
  const testApp = useTestApp()

  describe('POST /admin/court', () => {
    it('should create a court', async () => {
      const body = getCreateCourtBody()

      await request(testApp.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(201)

      const court = await db.query.court.findFirst({
        where: { name: body.name },
      })
      expect(court).toMatchObject(body)
    })
  })
})
