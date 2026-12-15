import { Test, TestingModule } from '@nestjs/testing'
import { AppController } from './app.controller.js'

describe('AppController', () => {
  let sut: AppController

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [],
    }).compile()

    sut = app.get<AppController>(AppController)
  })

  describe('getHello', () => {
    it('should return "Hello world"', () => {
      expect(sut.getHello()).toBe('Hello world')
    })
  })
})
