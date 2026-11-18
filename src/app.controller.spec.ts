import { Test, TestingModule } from '@nestjs/testing'
import { AppController } from './app.controller.js'

describe('AppController', () => {
  let appController: AppController

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [],
    }).compile()

    appController = app.get<AppController>(AppController)
  })

  describe('root', () => {
    it('should return "Hello world"', () => {
      expect(appController.getHello()).toBe('Hello world')
    })
  })
})
