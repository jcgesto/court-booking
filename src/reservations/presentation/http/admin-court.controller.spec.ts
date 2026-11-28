import type { DeepMocked } from '@golevelup/ts-vitest'
import request from 'supertest'
import { useTestController } from '../../../../test/controller/test-controller.js'
import { AdminCourtController } from './admin-court.controller.js'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'

describe('AdminCourtController', () => {
  const testController = useTestController(AdminCourtController)
  let createEmptyCourtUseCase: DeepMocked<CreateEmptyCourtUseCase>

  beforeAll(() => {
    createEmptyCourtUseCase = testController.moduleRef.get(
      CreateEmptyCourtUseCase,
    )
  })

  describe('POST /admin/court', () => {
    it('should create a court with the request body', async () => {
      const body = getCreateCourtBody()

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(201)

      expect(createEmptyCourtUseCase.execute).toHaveBeenCalledExactlyOnceWith(
        body,
      )
    })

    it('should reject an invalid body', async () => {
      const body = { ...getCreateCourtBody(), name: undefined }

      await request(testController.app.getHttpServer())
        .post('/admin/court')
        .send(body)
        .expect(400)

      expect(createEmptyCourtUseCase.execute).not.toHaveBeenCalled()
    })
  })
})
