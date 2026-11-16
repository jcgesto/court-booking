/**
 * Base class for every value object.
 *
 * The private brand makes subclasses nominal: TypeScript only accepts instances built by the
 * class itself (through its `create` or `restore`), never a plain object with the same shape.
 * `declare` keeps it type-only, so nothing is emitted at runtime.
 */
export abstract class ValueObject {
  declare private readonly brand: never
}
