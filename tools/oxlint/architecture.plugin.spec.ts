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

describe('unit-test-through-nest', () => {
  ruleTester.run(
    'unit-test-through-nest',
    plugin.rules['unit-test-through-nest'],
    {
      valid: [
        {
          name: 'an injectable taken from the testing module',
          filename: 'stripe-payment.gateway.spec.ts',
          code: `
            import { StripePaymentGateway } from './stripe-payment.gateway.js'
            const testingModule = await Test.createTestingModule({ providers: [StripePaymentGateway] }).compile()
            const sut = testingModule.get(StripePaymentGateway)
          `,
        },
        {
          name: 'a class that is not an injectable',
          filename: 'reservation-confirmed.mail.spec.ts',
          code: `
            import { ReservationConfirmedMail } from './reservation-confirmed.mail.js'
            const sut = new ReservationConfirmedMail()
          `,
        },
        {
          name: 'an injectable built by hand outside a unit test',
          filename: 'drizzle-court.repository.int-spec.ts',
          code: `
            import { DrizzleCourtRepository } from './drizzle-court.repository.js'
            const repository = new DrizzleCourtRepository(transactionManager)
          `,
        },
      ],
      invalid: [
        {
          name: 'an injectable built with new',
          filename: 'stripe-payment.gateway.spec.ts',
          code: `
            import { StripePaymentGateway } from './stripe-payment.gateway.js'
            const sut = new StripePaymentGateway(configService)
          `,
          errors: [{ messageId: 'buildThroughNest' }],
        },
        {
          name: 'an injectable imported under another name and built with new',
          filename: 'reservation-access-token.guard.spec.ts',
          code: `
            import { ReservationAccessTokenGuard as Guard } from './reservation-access-token.guard.js'
            const sut = new Guard(store)
          `,
          errors: [{ messageId: 'buildThroughNest' }],
        },
        {
          name: 'ConfigService built with new',
          filename: 'stripe-payment.gateway.spec.ts',
          code: `
            import { ConfigService } from '@nestjs/config'
            const configService = new ConfigService()
          `,
          errors: [{ messageId: 'buildThroughNest' }],
        },
      ],
    },
  )
})

describe('sut-name', () => {
  ruleTester.run('sut-name', plugin.rules['sut-name'], {
    valid: [
      {
        name: 'the tested class assigned to sut',
        filename: 'stripe-payment.gateway.spec.ts',
        code: `
          import { StripePaymentGateway } from './stripe-payment.gateway.js'
          let sut
          sut = testingModule.get(StripePaymentGateway)
        `,
      },
      {
        name: 'the tested class declared as sut',
        filename: 'stripe-payment.gateway.spec.ts',
        code: `
          import { StripePaymentGateway } from './stripe-payment.gateway.js'
          const sut = testingModule.get(StripePaymentGateway)
        `,
      },
      {
        name: 'another class taken from the module under its own name',
        filename: 'court.controller.spec.ts',
        code: `
          import { CourtController } from './court.controller.js'
          import { ReserveCourtUseCase } from '../../application/use-cases/reserve-court.use-case.js'
          const reserveCourtUseCase = moduleRef.get(ReserveCourtUseCase)
        `,
      },
    ],
    invalid: [
      {
        name: 'the tested class assigned to another name',
        filename: 'stripe-payment.gateway.spec.ts',
        code: `
          import { StripePaymentGateway } from './stripe-payment.gateway.js'
          let adapter
          adapter = testingModule.get(StripePaymentGateway)
        `,
        errors: [{ messageId: 'useSut' }],
      },
      {
        name: 'the tested class declared with another name',
        filename: 'environment-get-club-settings.query.spec.ts',
        code: `
          import { EnvironmentGetClubSettingsQuery } from './environment-get-club-settings.query.js'
          const query = testingModule.get(EnvironmentGetClubSettingsQuery)
        `,
        errors: [{ messageId: 'useSut' }],
      },
    ],
  })
})

describe('no-module-close-in-unit-test', () => {
  ruleTester.run(
    'no-module-close-in-unit-test',
    plugin.rules['no-module-close-in-unit-test'],
    {
      valid: [
        {
          name: 'an application closed in a unit test',
          filename: 'domain-error.filter.spec.ts',
          code: `
            const moduleRef = await Test.createTestingModule({}).compile()
            const app = moduleRef.createNestApplication()
            afterAll(async () => { await app.close() })
          `,
        },
        {
          name: 'a testing module closed outside a unit test',
          filename: 'reserve-court.use-case.int-spec.ts',
          code: `
            const moduleRef = await Test.createTestingModule({}).compile()
            afterAll(async () => { await moduleRef.close() })
          `,
        },
      ],
      invalid: [
        {
          name: 'a testing module closed in a unit test',
          filename: 'mail-customer-notification.gateway.spec.ts',
          code: `
            let moduleRef
            beforeAll(async () => { moduleRef = await Test.createTestingModule({}).compile() })
            afterAll(async () => { await moduleRef.close() })
          `,
          errors: [{ messageId: 'noModuleClose' }],
        },
        {
          name: 'a testing module with overrides closed in a unit test',
          filename: 'mail-customer-notification.gateway.spec.ts',
          code: `
            const testingModule = await Test.createTestingModule({}).overrideProvider(A).useValue(b).compile()
            await testingModule.close()
          `,
          errors: [{ messageId: 'noModuleClose' }],
        },
      ],
    },
  )
})

describe('file-suffix', () => {
  ruleTester.run('file-suffix', plugin.rules['file-suffix'], {
    valid: [
      {
        name: 'a file with an injectable suffix',
        filename: 'src/reservations/infrastructure/stripe-payment.gateway.ts',
        code: `export {}`,
      },
      {
        name: 'a file with another suffix',
        filename: 'src/reservations/infrastructure/persistence/court.mapper.ts',
        code: `export {}`,
      },
      {
        name: 'a file with a suffix of several words',
        filename: 'src/reservations/application/reservations.lock-key.ts',
        code: `export {}`,
      },
      {
        name: 'an integration test',
        filename:
          'src/reservations/infrastructure/persistence/drizzle-court.repository.int-spec.ts',
        code: `export {}`,
      },
      {
        name: 'an e2e test',
        filename:
          'src/reservations/presentation/http/court.controller.e2e-spec.ts',
        code: `export {}`,
      },
      {
        name: 'a file allowed by name without a suffix',
        filename: 'src/main.ts',
        code: `export {}`,
      },
    ],
    invalid: [
      {
        name: 'a file with a suffix that is not on the list',
        filename: 'src/reservations/application/reservation.helper.ts',
        code: `export {}`,
        errors: [{ messageId: 'unknownSuffix' }],
      },
      {
        name: 'a test of a file with a suffix that is not on the list',
        filename: 'src/reservations/application/reservation.helper.spec.ts',
        code: `export {}`,
        errors: [{ messageId: 'unknownSuffix' }],
      },
      {
        name: 'a file without a suffix that is not allowed by name',
        filename: 'src/reservations/application/helpers.ts',
        code: `export {}`,
        errors: [{ messageId: 'unknownSuffix' }],
      },
    ],
  })
})

describe('injectable-file-suffix', () => {
  ruleTester.run(
    'injectable-file-suffix',
    plugin.rules['injectable-file-suffix'],
    {
      valid: [
        {
          name: 'an injectable in a file with an injectable suffix',
          filename: 'stripe-payment.gateway.ts',
          code: `@Injectable() export class StripePaymentGateway {}`,
        },
        {
          name: 'a controller in a file with an injectable suffix',
          filename: 'court.controller.ts',
          code: `@Controller('courts') export class CourtController {}`,
        },
        {
          name: 'an exception filter, built with new',
          filename: 'domain-error.filter.ts',
          code: `@Catch(DomainError) export class DomainErrorFilter {}`,
        },
        {
          name: 'a controller declared inside a test',
          filename: 'domain-error.filter.spec.ts',
          code: `@Controller() class ThrowingController {}`,
        },
      ],
      invalid: [
        {
          name: 'an injectable in a file with another suffix',
          filename: 'court.mapper.ts',
          code: `@Injectable() export class CourtMapper {}`,
          errors: [{ messageId: 'useInjectableSuffix' }],
        },
        {
          name: 'a controller in a file without a suffix',
          filename: 'courts.ts',
          code: `@Controller('courts') export class CourtController {}`,
          errors: [{ messageId: 'useInjectableSuffix' }],
        },
      ],
    },
  )
})

describe('injected-member-name', () => {
  ruleTester.run('injected-member-name', plugin.rules['injected-member-name'], {
    valid: [
      {
        name: 'dependencies named after their type',
        filename: 'cancel-reservation.use-case.ts',
        code: `
          @Injectable()
          class CancelReservationUseCase {
            constructor(
              private readonly courtRepository: CourtRepository,
              private readonly lockManager: LockManager,
            ) {}
          }
        `,
      },
      {
        name: 'a controller dependency named after its type',
        filename: 'court.controller.ts',
        code: `
          @Controller('court')
          class CourtController {
            constructor(private readonly listCourtsQuery: ListCourtsQuery) {}
          }
        `,
      },
      {
        name: 'a generic type named after its base name',
        filename: 'court.service.ts',
        code: `
          @Injectable()
          class CourtService {
            constructor(private readonly repository: Repository<Court>) {}
          }
        `,
      },
      {
        name: 'a dependency injected with a token, named after its type',
        filename: 'drizzle-transaction.manager.ts',
        code: `
          @Injectable()
          class DrizzleTransactionManager {
            constructor(@InjectDrizzle() private readonly database: Database) {}
          }
        `,
      },
      {
        name: 'a class Nest does not inject',
        filename: 'domain-error.filter.ts',
        code: `
          @Catch(DomainError)
          class DomainErrorFilter {
            constructor(applicationRef: HttpServer, private readonly statusByError: HttpStatusByError) {}
          }
        `,
      },
    ],
    invalid: [
      {
        name: 'a dependency with an alias',
        filename: 'cancel-reservation.use-case.ts',
        code: `
          @Injectable()
          class CancelReservationUseCase {
            constructor(private readonly locks: LockManager) {}
          }
        `,
        errors: [{ messageId: 'useTypeName' }],
      },
      {
        name: 'a dependency injected with a token and an alias',
        filename: 'drizzle-transaction.manager.ts',
        code: `
          @Injectable()
          class DrizzleTransactionManager {
            constructor(@InjectDrizzle() private readonly db: Database) {}
          }
        `,
        errors: [{ messageId: 'useTypeName' }],
      },
      {
        name: 'a constructor parameter without a modifier and with an alias',
        filename: 'court.controller.ts',
        code: `
          @Controller('court')
          class CourtController {
            constructor(query: ListCourtsQuery) {}
          }
        `,
        errors: [{ messageId: 'useTypeName' }],
      },
    ],
  })
})

describe('no-inline-await', () => {
  ruleTester.run('no-inline-await', plugin.rules['no-inline-await'], {
    valid: [
      {
        name: 'an awaited value stored in a constant',
        code: `async function f() { const managementUrl = await getManagementUrl(); send({ managementUrl }) }`,
      },
      {
        name: 'an awaited call as a statement',
        code: `async function f() { await mailer.send(mail) }`,
      },
      {
        name: 'an awaited value returned',
        code: `async function f() { return await getManagementUrl() }`,
      },
      {
        name: 'promises awaited together',
        code: `async function f() { const [a, b] = await Promise.all([getA(), getB()]) }`,
      },
      {
        name: 'an await inside a callback passed as an argument',
        code: `async function f() { await lockManager.withLock(key, async () => { const court = await find() }) }`,
      },
      {
        name: 'an awaited expect',
        code: `async function f() { await expect(sut.execute()).resolves.toBe(true) }`,
      },
    ],
    invalid: [
      {
        name: 'an await in an object property',
        code: `async function f() { await mailer.send({ managementUrl: await getManagementUrl() }) }`,
        errors: [{ messageId: 'storeFirst' }],
      },
      {
        name: 'an await as an argument',
        code: `async function f() { await store.issue(await saveReservation()) }`,
        errors: [{ messageId: 'storeFirst' }],
      },
      {
        name: 'an await as the argument of expect',
        code: `async function f() { expect(await findReservation(uuid)).toMatchObject({ status }) }`,
        errors: [{ messageId: 'storeFirst' }],
      },
      {
        name: 'an await in the condition of an if',
        code: `async function f() { if (await isAvailable()) { reserve() } }`,
        errors: [{ messageId: 'storeFirst' }],
      },
      {
        name: 'a negated await in the condition of an if',
        code: `async function f() { if (!(await isAvailable())) { reserve() } }`,
        errors: [{ messageId: 'storeFirst' }],
      },
    ],
  })
})

describe('noun-value-name', () => {
  ruleTester.run('noun-value-name', plugin.rules['noun-value-name'], {
    valid: [
      {
        name: 'a value named after what it is',
        code: `const requestOptions = { stripeAccount }`,
      },
      {
        name: 'a noun that ends with a preposition',
        code: `const numberWithSpaces = ' 600 '`,
      },
      {
        name: 'a function stored in a constant that starts with a preposition',
        code: `const toLocalDateTime = (value) => value`,
      },
      {
        name: 'a function or a method that starts with a preposition',
        code: `function toReservationUuid(value) { return value } class A { onModuleInit() {} }`,
      },
      {
        name: 'a property of an object literal, whose name an outside API may set',
        code: `send({ from: sender, to: customer })`,
      },
      {
        name: 'a preposition alone',
        code: `function between(from, to) { return [from, to] }`,
      },
      {
        name: 'a word that only starts like an article',
        code: `const theme = 'dark'; const otherTheme = theme`,
      },
    ],
    invalid: [
      {
        name: 'a constant that starts with a preposition',
        code: `const withSpaces = ' 600 '`,
        errors: [{ messageId: 'noun' }],
      },
      {
        name: 'a parameter that starts with a preposition',
        code: `function reserve(forCourt) { return forCourt }`,
        errors: [{ messageId: 'noun' }],
      },
      {
        name: 'a class property that starts with a preposition',
        code: `class A { inMemory = new Map() }`,
        errors: [{ messageId: 'noun' }],
      },
      {
        name: 'a function with an article',
        code: `const reserveTheSlot = () => reserve()`,
        errors: [{ messageId: 'article' }],
      },
      {
        name: 'a method with an article',
        code: `class A { getTheCourt() {} }`,
        errors: [{ messageId: 'article' }],
      },
      {
        name: 'a value that starts with a preposition and has an article',
        code: `const onTheClubsAccount = { stripeAccount }`,
        errors: [{ messageId: 'noun' }, { messageId: 'article' }],
      },
    ],
  })
})

describe('no-inline-regex', () => {
  ruleTester.run('no-inline-regex', plugin.rules['no-inline-regex'], {
    valid: [
      {
        name: 'a regular expression in a constant at the top of the file, with its JSDoc',
        code: `/** A line break. */
const LINE_BREAK = /\\r?\\n/
text.split(LINE_BREAK)`,
      },
      {
        name: 'a regular expression in a constant inside a function, with its JSDoc',
        code: `function f(stage) { /** The stage's heading. */ const stageHeading = new RegExp(\`# Skill: \${stage}\`); return stageHeading.test(text) }`,
      },
      {
        name: 'a regular expression built with RegExp in a constant, with its JSDoc',
        code: `/** Only digits. */
const DIGITS_ONLY = RegExp('^\\\\d+$')`,
      },
      {
        name: 'an exported regular expression, with its JSDoc',
        code: `/** Only digits. */
export const DIGITS_ONLY = /^\\d+$/`,
      },
    ],
    invalid: [
      {
        name: 'a regular expression as an argument',
        code: `text.split(/\\r?\\n/)`,
        errors: [{ messageId: 'nameIt' }],
      },
      {
        name: 'a regular expression that is tested inline',
        code: `if (/^\\d+$/.test(id)) { use(id) }`,
        errors: [{ messageId: 'nameIt' }],
      },
      {
        name: 'a regular expression built inline with new RegExp',
        code: `expect(text).toMatch(new RegExp(\`^# \${stage}\`))`,
        errors: [{ messageId: 'nameIt' }],
      },
      {
        name: 'a regular expression in a variable that can change',
        code: `let separator = /,/`,
        errors: [{ messageId: 'nameIt' }],
      },
      {
        name: 'a regular expression in an object',
        code: `const patterns = { digits: /^\\d+$/ }`,
        errors: [{ messageId: 'nameIt' }],
      },
      {
        name: 'a regular expression in a constant without a JSDoc',
        code: `const LINE_BREAK = /\\r?\\n/`,
        errors: [{ messageId: 'describeIt' }],
      },
      {
        name: 'a regular expression in a constant with a line comment instead of a JSDoc',
        code: `// A line break.
const LINE_BREAK = /\\r?\\n/`,
        errors: [{ messageId: 'describeIt' }],
      },
      {
        name: 'a regular expression in a constant with a plain block comment instead of a JSDoc',
        code: `/* A line break. */
const LINE_BREAK = /\\r?\\n/`,
        errors: [{ messageId: 'describeIt' }],
      },
    ],
  })
})

describe('entity-built-by-create-or-restore', () => {
  ruleTester.run(
    'entity-built-by-create-or-restore',
    plugin.rules['entity-built-by-create-or-restore'],
    {
      valid: [
        {
          name: 'new of the entity inside create',
          filename: 'court.entity.ts',
          code: `class Court { static create() { return new Court() } }`,
        },
        {
          name: 'new of the entity inside restore',
          filename: 'court.entity.ts',
          code: `class Court { static restore() { return new Court() } }`,
        },
        {
          name: 'new of the entity inside an arrow function within create',
          filename: 'court.entity.ts',
          code: `class Court { static create() { return [1].map(() => new Court()) } }`,
        },
        {
          name: 'new this inside create',
          filename: 'court.entity.ts',
          code: `class Court { static create() { return new this() } }`,
        },
        {
          name: 'another static method that builds nothing',
          filename: 'court.entity.ts',
          code: `class Court { private static validateName(name) { return name } }`,
        },
        {
          name: 'an instance method calling the create of another class',
          filename: 'court.entity.ts',
          code: `class Court { reserve() { return Reservation.create() } }`,
        },
        {
          name: 'new of an error in any method',
          filename: 'court.entity.ts',
          code: `class Court { reserve() { throw new SomeError() } }`,
        },
        {
          name: 'new of the entity in a file that is not an entity',
          filename: 'court.entity.spec.ts',
          code: `class Court {} const court = new Court()`,
        },
        {
          name: 'a wrapper in a file that is not an entity',
          filename: 'court.mapper.ts',
          code: `class Court { static createActive() { return Court.create() } }`,
        },
      ],
      invalid: [
        {
          name: 'new of the entity in another static method',
          filename: 'court.entity.ts',
          code: `class Court { static open() { return new Court() } }`,
          errors: [{ messageId: 'newOutsideFactory' }],
        },
        {
          name: 'new of the entity in an instance method',
          filename: 'court.entity.ts',
          code: `class Court { copy() { return new Court() } }`,
          errors: [{ messageId: 'newOutsideFactory' }],
        },
        {
          name: 'new this in another static method',
          filename: 'court.entity.ts',
          code: `class Court { static open() { return new this() } }`,
          errors: [{ messageId: 'newOutsideFactory' }],
        },
        {
          name: 'new of the entity in a static property initialiser',
          filename: 'court.entity.ts',
          code: `class Court { static readonly DEFAULT = new Court() }`,
          errors: [{ messageId: 'newOutsideFactory' }],
        },
        {
          name: 'new of the entity outside the class',
          filename: 'court.entity.ts',
          code: `class Court {} export const court = new Court()`,
          errors: [{ messageId: 'newOutsideFactory' }],
        },
        {
          name: 'a method that wraps the create of its class',
          filename: 'reservation.entity.ts',
          code: `class Reservation { static createActive() { return Reservation.create() } }`,
          errors: [{ messageId: 'factoryWrapper' }],
        },
        {
          name: 'this.create in another static method',
          filename: 'court.entity.ts',
          code: `class Court { static open() { return this.create() } }`,
          errors: [{ messageId: 'factoryWrapper' }],
        },
        {
          name: 'the restore of its class in an instance method',
          filename: 'court.entity.ts',
          code: `class Court { copy() { return Court.restore() } }`,
          errors: [{ messageId: 'factoryWrapper' }],
        },
      ],
    },
  )
})

describe('no-gateway-call-inside-lock', () => {
  ruleTester.run(
    'no-gateway-call-inside-lock',
    plugin.rules['no-gateway-call-inside-lock'],
    {
      valid: [
        {
          name: 'a gateway call after withLock',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `async function f() { await this.lockManager.withLock(key, async () => { await this.courtRepository.save(court) }); await this.paymentGateway.createPayment(input) }`,
        },
        {
          name: 'a repository call inside withLock',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `this.lockManager.withLock(key, async () => { await this.courtRepository.save(court) })`,
        },
        {
          name: 'a gateway call inside a callback passed to another method',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `this.transactionManager.run(async () => { await this.paymentGateway.createPayment(input) })`,
        },
        {
          name: 'a call inside withLock to a method of the class that calls no gateway',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `class C { execute() { this.lockManager.withLock(key, async () => { this.getProductName() }) } getProductName() { return this.name } }`,
        },
        {
          name: 'a call after withLock to a method of the class that calls a gateway',
          filename: 'src/reservations/application/use-cases/reserve-court-at-desk.use-case.ts',
          code: `class C { async execute() { await this.lockManager.withLock(key, async () => {}); await this.sendConfirmation() } async sendConfirmation() { await this.customerNotificationGateway.sendReservationConfirmed() } }`,
        },
      ],
      invalid: [
        {
          name: 'a gateway call inside withLock',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `this.lockManager.withLock(key, async () => { await this.paymentGateway.createPayment(input) })`,
          errors: [{ messageId: 'callAfterLock' }],
        },
        {
          name: 'a gateway call nested in a block inside withLock',
          filename: 'src/reservations/application/use-cases/reserve-court-at-desk.use-case.ts',
          code: `this.lockManager.withLock(key, async () => { if (paid) { await this.customerNotificationGateway.sendReservationConfirmed(message) } })`,
          errors: [{ messageId: 'callAfterLock' }],
        },
        {
          name: 'a call to a gateway held in a local constant inside withLock',
          filename: 'src/reservations/application/use-cases/reserve-court.use-case.ts',
          code: `lockManager.withLock(key, async function () { await paymentGateway.createPayment(input) })`,
          errors: [{ messageId: 'callAfterLock' }],
        },
        {
          name: 'a call inside withLock to a method of the class that calls a gateway',
          filename: 'src/reservations/application/use-cases/reserve-court-at-desk.use-case.ts',
          code: `class C { async execute() { await this.lockManager.withLock(key, async () => { await this.sendConfirmation() }) } async sendConfirmation() { await this.customerNotificationGateway.sendReservationConfirmed() } }`,
          errors: [{ messageId: 'callMethodAfterLock' }],
        },
        {
          name: 'a call inside withLock to a method of the class that calls a gateway through another method',
          filename: 'src/reservations/application/use-cases/reserve-court-at-desk.use-case.ts',
          code: `class C { async execute() { await this.lockManager.withLock(key, async () => { await this.notify() }) } async notify() { await this.sendConfirmation() } async sendConfirmation() { await this.customerNotificationGateway.sendReservationConfirmed() } }`,
          errors: [{ messageId: 'callMethodAfterLock' }],
        },
        {
          name: 'a call inside withLock to an arrow function property of the class that calls a gateway',
          filename: 'src/reservations/application/use-cases/reserve-court-at-desk.use-case.ts',
          code: `class C { async execute() { await this.lockManager.withLock(key, async () => { await this.sendConfirmation() }) } sendConfirmation = async () => { await this.customerNotificationGateway.sendReservationConfirmed() } }`,
          errors: [{ messageId: 'callMethodAfterLock' }],
        },
      ],
    },
  )
})

describe('no-number-in-error-message', () => {
  ruleTester.run(
    'no-number-in-error-message',
    plugin.rules['no-number-in-error-message'],
    {
      valid: [
        {
          name: 'an error\'s message that interpolates the number',
          filename: 'src/reservations/domain/shared/invalid-slot-duration.error.ts',
          code: 'class InvalidSlotDurationError extends DomainError { constructor(minutes) { super(`Invalid slot duration: ${minutes} minutes.`) } }',
        },
        {
          name: 'an error\'s message with no number',
          filename: 'src/reservations/application/errors/court-not-found.error.ts',
          code: `class CourtNotFoundError extends DomainError { constructor() { super('Court not found.') } }`,
        },
        {
          name: 'a message with no number passed to new of an error',
          filename: 'src/reservations/domain/shared/reservation-date.value-object.ts',
          code: `throw new InvalidReservationDateError('Reservation date does not exist.')`,
        },
        {
          name: 'a number in super of a class that is not an error',
          filename: 'src/reservations/domain/court/court.entity.ts',
          code: `class Court extends Base { constructor() { super('Court 1') } }`,
        },
        {
          name: 'a number passed to a call that is not new of an error',
          filename: 'src/reservations/domain/court/court.entity.ts',
          code: `const minutes = Number('30')`,
        },
        {
          name: 'a number in an error\'s message outside the domain and the application',
          filename: 'src/shared/infrastructure/database/database.config.ts',
          code: `throw new Error('POSTGRES_PORT must be a port number between 1 and 65535')`,
        },
      ],
      invalid: [
        {
          name: 'a number in the template of an error\'s message',
          filename: 'src/reservations/domain/shared/invalid-slot-duration.error.ts',
          code: 'class InvalidSlotDurationError extends DomainError { constructor(minutes) { super(`The slot duration must be 15, 30 or 60 minutes (got ${minutes}).`) } }',
          errors: [{ messageId: 'interpolateIt' }],
        },
        {
          name: 'a number in the string of an error\'s message',
          filename: 'src/reservations/application/errors/court-not-found.error.ts',
          code: `class CourtNotFoundError extends DomainError { constructor() { super('Court 1 not found.') } }`,
          errors: [{ messageId: 'interpolateIt' }],
        },
        {
          name: 'a number in a concatenated error\'s message',
          filename: 'src/reservations/domain/court/invalid-operating-interval.error.ts',
          code: `class InvalidOperatingIntervalError extends DomainError { constructor() { super('Operating hours ' + 'start at 0 minutes.') } }`,
          errors: [{ messageId: 'interpolateIt' }],
        },
        {
          name: 'a number in a message passed to new of an error',
          filename: 'src/reservations/domain/shared/reservation-date.value-object.ts',
          code: `throw new InvalidReservationDateError('Reservation times must be at minute 0 or 30.')`,
          errors: [{ messageId: 'interpolateIt' }],
        },
        {
          name: 'a number in super of an error declared as a class expression',
          filename: 'src/reservations/domain/shared/errors.ts',
          code: `const E = class SomeError extends DomainError { constructor() { super('Must be 15.') } }`,
          errors: [{ messageId: 'interpolateIt' }],
        },
      ],
    },
  )
})
