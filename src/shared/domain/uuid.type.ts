export type Uuid<TName extends string> = string & { readonly __brand: TName }

export const newUuid = <T extends Uuid<string>>(): T => crypto.randomUUID() as T
