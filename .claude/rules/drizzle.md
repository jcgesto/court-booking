---
paths:
  - "src/**/infrastructure/persistence/**/*.ts"
  - "src/**/*spec.ts"
  - "test/**/*.ts"
---
# Drizzle

- In the options of a relational query (`findMany`, `findFirst`), write the keys in this order: `columns`, `with`, `where`, `orderBy`. `columns` and `with` go together because both say what the query returns. Leave out the ones the query does not need, without changing the order of the others:

  ```ts
  this.drizzleTransactionManager.executor.query.court.findMany({
    columns: {
      uuid: true,
      name: true,
    },
    with: {
      reservations: true,
    },
    where: {
      sport: Sport.TENNIS,
    },
    orderBy: {
      name: 'asc',
    },
  })
  ```
