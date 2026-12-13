export interface PostgresConnection {
  host: string
  port: number
  user: string
  password: string
  database: string
}

export type ReadRequiredVariable = (name: string) => string

/**
 * Builds the connection from the same POSTGRES_* variables that compose.yaml
 * uses, so each credential is defined only once in .env.
 */
export function postgresConnection(
  read: ReadRequiredVariable,
): PostgresConnection {
  const port = Number(read('POSTGRES_PORT'))
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('POSTGRES_PORT must be a port number between 1 and 65535')
  }

  return {
    host: read('POSTGRES_HOST'),
    port,
    user: read('POSTGRES_USER'),
    password: read('POSTGRES_PASSWORD'),
    database: read('POSTGRES_DB'),
  }
}

/** For code that runs outside Nest (drizzle-kit), where ConfigService is not available. */
export const readRequiredProcessVariable: ReadRequiredVariable = (name) => {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`)
  }
  return value
}
