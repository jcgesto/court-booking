---
paths:
  - "src/**/*spec.ts"
  - "test/**/*.ts"
---
# Tests

Estrategia de tests en `docs/architecture.md`, sección "Testing strategy".

- Al comprobar un error lanzado, compáralo con una instancia construida con los valores esperados: `toThrow(new ClaseDelError(...))`. Vitest compara su clase (`name`), su mensaje y sus propiedades, así que comprueba también los valores que solo se usan para construir el mensaje. `toThrow(ClaseDelError)` solo no basta si el error recibe valores:

  ```ts
  expect(() =>
    reservation.ensureCanBeCanceled(afterDeadline, DEADLINE_IN_HOURS),
  ).toThrow(
    new CancellationDeadlinePassedError(
      afterDeadline,
      deadline,
      DEADLINE_IN_HOURS,
    ),
  )
  ```
