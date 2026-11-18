import request from 'supertest'
import { useTestApp } from '../test/e2e/test-app.js'

describe('AppController (e2e)', () => {
  const testApp = useTestApp()

  it('/ (GET)', () => {
    return request(testApp.app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello world')
  })
})
