import { RuleTester } from 'oxlint/plugins-dev'
import plugin from './architecture.plugin.js'

const ruleTester = new RuleTester()

describe('http-status-by-name', () => {
  ruleTester.run('http-status-by-name', plugin.rules['http-status-by-name'], {
    valid: [
      {
        name: 'HttpCode with an HttpStatus member',
        filename: 'court.controller.ts',
        code: `class C { @HttpCode(HttpStatus.CREATED) create() {} }`,
      },
      {
        name: 'expect with an HttpStatus member',
        filename: 'court.controller.spec.ts',
        code: `request(server).get('/').expect(HttpStatus.OK)`,
      },
      {
        name: 'expect with a non-number argument',
        filename: 'court.controller.spec.ts',
        code: `request(server).get('/').expect('Content-Type', /json/)`,
      },
      {
        name: 'a number passed to a call that is not HttpCode or expect',
        filename: 'court.controller.ts',
        code: `setTimeout(done, 200)`,
      },
    ],
    invalid: [
      {
        name: 'HttpCode with a number literal',
        filename: 'court.controller.ts',
        code: `class C { @HttpCode(201) create() {} }`,
        errors: [{ messageId: 'useHttpStatus' }],
      },
      {
        name: 'expect with a number literal',
        filename: 'court.controller.spec.ts',
        code: `request(server).get('/').expect(400)`,
        errors: [{ messageId: 'useHttpStatus' }],
      },
      {
        name: 'expect with a number literal and a body',
        filename: 'court.controller.spec.ts',
        code: `request(server).get('/').expect(200, { ok: true })`,
        errors: [{ messageId: 'useHttpStatus' }],
      },
    ],
  })
})
