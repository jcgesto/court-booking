import {
  postgresConnection,
  readRequiredProcessVariable,
} from './database.config.js'

const variables: Record<string, string> = {
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'test_user',
  POSTGRES_PASSWORD: 'test_password',
  POSTGRES_DB: 'test_db',
}

const readFrom = (values: Record<string, string>) =>
  (name: string): string => {
    const value = values[name]
    if (value === undefined) {
      throw new Error(`missing ${name}`)
    }
    return value
  }

describe('postgresConnection', () => {
  it('should build the connection from the POSTGRES_* variables', () => {
    expect(postgresConnection(readFrom(variables))).toEqual({
      host: 'localhost',
      port: 5432,
      user: 'test_user',
      password: 'test_password',
      database: 'test_db',
    })
  })

  it.each(['abc', '0', '65536', '54.32', ''])(
    'should reject an invalid port (%s)',
    (port) => {
      expect(() =>
        postgresConnection(readFrom({
          ...variables,
          POSTGRES_PORT: port,
        }))).toThrow('POSTGRES_PORT must be a port number between 1 and 65535')
    },
  )

  it('should not include the invalid port value in the error', () => {
    expect(() =>
      postgresConnection(readFrom({
        ...variables,
        POSTGRES_PORT: 'secret',
      }))).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('secret'),
      }),
    )
  })

  it('should throw the missing variable error when POSTGRES_PASSWORD is missing', () => {
    const {
      POSTGRES_PASSWORD: _omitted,
      ...withoutPassword
    } = variables
    expect(() => postgresConnection(readFrom(withoutPassword))).toThrow(
      'missing POSTGRES_PASSWORD',
    )
  })
})

describe('readRequiredProcessVariable', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should return the value of a defined variable', () => {
    vi.stubEnv('COURT_BOOKING_TEST_VARIABLE', 'value')
    expect(readRequiredProcessVariable('COURT_BOOKING_TEST_VARIABLE')).toBe(
      'value',
    )
  })

  it.each([undefined, ''])('should throw when the variable is %j', (value) => {
    vi.stubEnv('COURT_BOOKING_TEST_VARIABLE', value)
    expect(() =>
      readRequiredProcessVariable('COURT_BOOKING_TEST_VARIABLE')).toThrow(
      'Missing required environment variable COURT_BOOKING_TEST_VARIABLE',
    )
  })
})
