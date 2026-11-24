import { InvalidUuidError } from './invalid-uuid.error.js'

export type Uuid<TName extends string> = string & { readonly __brand: TName }

export const newUuid = <T extends Uuid<string>>(): T => crypto.randomUUID() as T

/**
 * The uuids newUuid generates: crypto.randomUUID() returns a version 4 uuid
 * (RFC 9562), in lowercase, with the version digit 4 and the variant digit
 * 8, 9, a or b.
 */
const UUID_FORMAT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/**
 * Turns a string that comes from outside (an external service, a stored
 * value) into a uuid of a concrete type. Throws InvalidUuidError if it is not
 * a uuid like the ones newUuid generates.
 */
export const parseUuid = <T extends Uuid<string>>(value: string): T => {
  if (!UUID_FORMAT.test(value)) {
    throw new InvalidUuidError()
  }

  return value as T
}
