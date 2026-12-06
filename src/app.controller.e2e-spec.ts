import { HttpStatus } from '@nestjs/common'
import request from 'supertest'
import { useTestApp } from '../test/e2e/test-app.js'

describe('AppController (e2e)', () => {
  const testApp = useTestApp()

  it('/ (GET)', () => {
    return request(testApp.app.getHttpServer())
      .get('/')
      .expect(HttpStatus.OK)
      .expect('Hello world')
  })
})
