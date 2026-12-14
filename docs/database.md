# Database

PostgreSQL setup for local development and how NestJS connects to it with Drizzle.

## Container

Defined in `compose.yaml`:

- **Image** `postgres:18-alpine`. The major version is pinned: a 19 only comes in if it is changed by hand (see "Upgrading PostgreSQL").
- **Port** `127.0.0.1:5432`: only reachable from the machine itself, not from the local network.
- **Volume** `court-booking_postgres-data`, mounted at `/var/lib/postgresql`.
- **Healthcheck** with `pg_isready`: tells when PostgreSQL accepts connections.
- **No `restart` policy**: it does not start on its own with Docker. It is brought up when needed.

### Commands

| Action | Command |
| --- | --- |
| Start (and wait until healthy) | `docker compose up -d --wait` |
| Stop without deleting anything | `docker compose stop` or `docker compose down` |
| SQL console | `docker compose exec postgres psql -U <POSTGRES_USER> -d <POSTGRES_DB>` |
| **Delete all data** | `docker compose down -v`: irreversible, deletes the volume |

### From a worktree

Every worktree uses the main checkout's container. Never run `docker compose up` from a worktree: Compose names the project after the folder, so it would start a second PostgreSQL on the same port. If the container is not running, start it with the main checkout's file: `docker compose -f <main checkout>/compose.yaml up -d --wait`, where the main checkout is the folder that contains `git rev-parse --git-common-dir`.

Install the dependencies in a worktree with `pnpm install --package-import-method copy`. By default pnpm hard-links files from its store, so the worktree would share them with the main checkout; on Windows a file that any process has loaded, such as the editor's oxlint, cannot be deleted under any of its names, and the worktree could not be removed.

## Volume and data

- The container is disposable; the data lives in the volume. The container can be destroyed and recreated (changing the configuration, upgrading to a minor version) without losing data. Verified: a row survives `docker compose down` + `up`.
- The volume is managed by Docker and lives on the Docker Desktop virtual disk (`%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`), not in project folders. That file grows with the data and does not shrink on its own.
- Only two things delete the data: `docker compose down -v` and `docker volume rm court-booking_postgres-data`.
- Since PostgreSQL 18, the image stores the data in `/var/lib/postgresql/<major version>/docker` (today `/var/lib/postgresql/18/docker`). That is why the volume is mounted at `/var/lib/postgresql` and not at the old `.../data` path: mounted at the old one, the data would be lost.

## Upgrading PostgreSQL

- **Minor version** (18.6 → 18.7): compatible. Updating the image and recreating the container is enough.
- **Major version** (18 → 19): the file format changes and PostgreSQL refuses to start on data from another major version. Options:
  - `pg_dump` from 18 and restore into a 19 with an empty volume (the simplest);
  - `pg_upgrade`;
  - in development, recreate the database from the migrations.

  The per-version path in v18 lets a 19 write alongside it, in `19/docker`, without overwriting 18.
- **Variant**: we stay on Alpine. Switching to Debian (`18`) can leave text indexes inconsistent, because the two sort text differently.

## Credentials

- `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` come from `.env` (template in `.env.example`). The `:?` in `compose.yaml` makes it fail with a clear error if any is missing.
- **They are only used the first time**, when the volume is empty: they create the user (superuser), its password and the database. With existing data, the image ignores them.
- **Changing the password in `.env` does not change it in the database.** You also have to run `ALTER ROLE <user> PASSWORD '...'`, or recreate the volume.
- **Authentication:**
  - Over the network (application and graphical clients, on `localhost:5432`): asks for a password.
  - From inside the container (`docker compose exec postgres psql …`): does not ask for it, because the official image configures it that way for the local socket. Only someone who already has Docker access on the machine can do this.

### Connecting from the application

- It uses the same `POSTGRES_*` variables as the container, plus `POSTGRES_HOST` and `POSTGRES_PORT`. There is no `DATABASE_URL`: this way each credential is defined only once in `.env`.
- `POSTGRES_PORT` is also used by `compose.yaml` to publish the port.
- If the application ever ran in Docker Compose, `POSTGRES_HOST` would be `postgres`, the service name.

### Additional users

They are created with SQL, connected as the superuser:

```sql
CREATE ROLE app_user LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE court_booking TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
```

- Users are stored inside PostgreSQL, in the volume, not in any project file.
- A user that must always exist is created with an initialization script or a migration, so that it stays in the code.

## Drizzle

### Why Drizzle

- The schema is in TypeScript and the queries look like SQL. It returns plain typed objects, with no decorated entities, so the domain does not depend on the database.
- It has an official Nest integration (`@nestjs/drizzle`) and is supported by `@nestjs/outbox`.
- Ruled out: TypeORM, because its entities mix domain and persistence; MikroORM, because `@nestjs/outbox` does not support it; Prisma was the reasonable alternative.
- It does not come with repositories. They are written by hand, one per aggregate and with few methods (the ones needed by the use cases that modify the aggregate). Read-only queries go separately, one per use case.

### Version

- `drizzle-orm` and `drizzle-kit` are **pinned to `1.0.0-rc.5`**, without `^`. It is 1.0 at release-candidate stage, which is the one the Nest documentation uses and whose relations API (`defineRelations`) is the one that will stay. The stable release (0.45) uses the old API.
- When stable 1.0 comes out, upgrade by hand and review its release notes.

### Drizzle skill for Claude Code

- `drizzle-kit` ships an official skill (`drizzle`) with guides for its version: migrations, how to resolve its prompts (rename or new column, data loss) and its errors.
- It is approved in `pnpm-workspace.yaml` (`permissions`). pnpm links it at `.claude/skills/drizzle`, which points to `node_modules`, so it updates with the package. That link is not versioned: pnpm excludes it with `.claude/skills/.gitignore`, and it is created on `pnpm install`.
- The skill presents `drizzle-kit push` as a valid option, but in this project it **is not used** (see "Migrations"). The decision in this document prevails.

### Pieces

| File | What it does |
| --- | --- |
| `src/shared/infrastructure/database/database.config.ts` | Builds the connection from the `POSTGRES_*` variables. Used by Nest and `drizzle-kit` |
| `src/shared/infrastructure/database/database.module.ts` | Global. `DrizzleModule.forRootAsync`: creates the `pg` pool on startup and closes it on shutdown. Also provides the transaction and lock adapters (`drizzle-transaction.manager.ts`, `postgres-lock.manager.ts`); see "Concurrency" in `docs/architecture.md` |
| `src/shared/infrastructure/database/schema.ts` | Exports all the tables (empty until the domain is modelled) |
| `src/shared/infrastructure/database/relations.ts` | Relations between tables: the main `defineRelations`, merged with each context's part |
| `src/shared/infrastructure/database/database.ts` | `Database` type, injected with `@InjectDrizzle()` |
| `drizzle.config.ts` | `drizzle-kit` configuration. Loads `.env` if it exists |

`main.ts` enables `enableShutdownHooks()` so that the pool is closed on SIGTERM or SIGINT.

### Relations

Drizzle relations only serve queries (`with`). The foreign keys are declared in the tables with `.references()`; relations do not create or replace them.

- **One part per context.** Each context defines its relations in `<context>.relation.ts` with `defineRelationsPart`. `src/shared/infrastructure/database/relations.ts` has the only `defineRelations` and spreads the parts after it: `{ ...defineRelations(schema), ...<context>Relations }`. The main one goes first; otherwise its empty entries overwrite the parts.
- **`from`/`to` goes on the table that holds the foreign key.** Look at where the `.references()` is: that table's relation declares `from` (its foreign key column) and `to` (the referenced column). The relation on the other side is declared without configuration, and Drizzle infers it from the reverse one. This holds for one-to-many and one-to-one alike, even if the relation that holds `from`/`to` is not queried yet.
- **`optional: false` when the foreign key column is `NOT NULL`.** `r.one` is optional by default and is typed as possibly `null`. If the database guarantees the related row exists, `optional: false` makes the type match. It applies to both sides of a one-to-one relation when the child always exists.

Example (`reservations.relation.ts`):

```ts
reservation: {
  court: r.one.court({ from: r.reservation.courtUuid, to: r.court.uuid, optional: false }),
  customer: r.one.customer({ optional: false }),   // inferred from customer.reservation
},
customer: {
  reservation: r.one.reservation({ from: r.customer.reservationUuid, to: r.reservation.uuid, optional: false }),
},
```

### Verified behaviour

- **The connection is lazy.** The application starts even if PostgreSQL is stopped, and fails on the first query. If it is worth detecting this earlier, a health check (`@nestjs/terminus`) can be added.
- **Personal data in query errors** (verified with made-up data):
  - The Drizzle error (`DrizzleQueryError`) has the SQL with placeholders (`$1`, `$2`) in its message, **without the values**. Its `stack` does not include them either, and `params` is empty.
  - **The original PostgreSQL error (`error.cause`) can include the values**: in the message, if the type is not valid (`invalid input syntax for type integer: "<value>"`), and in `detail`, if a unique constraint is violated (`Key (email)=(<value>) already exists.`).
  - Dumping the full error (`console.log(error)`, `util.inspect`, or a logger that serializes `cause`) **shows those values**.
  - That is why database errors are not logged as is: `SafeConsoleLogger` (`src/shared/infrastructure/logging/safe-console.logger.ts`) keeps the Drizzle error's message and stack and, from `cause`, only `code`, `constraint` and `table`. See `.claude/rules/personal-data.md`.
- `drizzle-kit migrate` records the applied migrations in the `drizzle.__drizzle_migrations` table, which it creates itself.

## Migrations

- **The source of truth is the TypeScript schema.** Migrations are generated from it and versioned in `drizzle/`.
- Flow:
  1. Change the schema.
  2. `pnpm db:generate` generates the migration SQL.
  3. Review that SQL.
  4. `pnpm db:migrate` applies the pending ones.
- `pnpm db:check` checks that the migrations are consistent. `pnpm db:studio` opens a database viewer.
- `pnpm db:check:schema` fails when the schema has changes that no migration captures, for example a column added to a table without running `pnpm db:generate`. `drizzle-kit check` does not catch it: it only warns, and exits 0. The script runs `drizzle-kit generate --explain`, which writes nothing and needs no database connection, and fails unless its JSON says `no_changes` (`tools/db/check-schema-sync.ts`). CI runs both checks.
- **Hand-written migration** (seed data, SQL the schema cannot express): `pnpm db:generate --custom`.
- **There are no down migrations.** A change is undone with another migration that reverts it.
- **`drizzle-kit push` is not used**, since it applies the schema without generating migrations.
- **Migrations run as a separate step** before starting the application, not on startup: with several instances they would run at the same time.

## Integration and e2e tests

`pnpm test:int` runs the `*.int-spec.ts` files (`vitest.config.int.ts`) and `pnpm test:e2e` the `*.e2e-spec.ts` files (`vitest.config.e2e.ts`), both against a real PostgreSQL. They need the container running and share the same database setup.

- **A separate database**, `<POSTGRES_DB>_test`, in the same container as the development one, so tests never touch development data. No second container is needed. `loadTestEnvironment()` (`test/test-environment.ts`), called by both Vitest configs, loads `.env` and sets its name in `POSTGRES_TEST_DB`.
- **Both configs set `POSTGRES_DB` to the test database in the workers**, and variables already in the environment win over `.env`. So whatever reads `POSTGRES_DB` (the real `DatabaseModule`) connects to the test database. `globalSetup` runs in the main process, outside the workers, and still uses the development database to drop and create the test one.
- **Use case integration tests compile their modules, without starting the application**: Each file calls `useTestModule()` (`test/integration/test-module.ts`), which compiles the given modules with `ConfigModule` and the real `DatabaseModule`, with no HTTP server, and closes them at the end. Repository tests do not use it: they build the repository by hand with the connection from `useTestDatabase()`.
- **The e2e tests start the whole application against the test database.** Each e2e file calls `useTestApp()` (`test/e2e/test-app.ts`), which starts `AppModule` with `configureApp`, as `main.ts` does, and closes it at the end.
- **Once per run** (`test/integration/global-setup.ts`): the test database is dropped, created again and the Drizzle migrations are applied. Every run starts from the same schema, and the migrations themselves are tested.
- **Before each test**, every application table is emptied with `TRUNCATE … CASCADE`. The table list is read from PostgreSQL, so new tables need no change. Drizzle's migrations journal is kept.
- **Each test file calls `useTestDatabase()`** (`test/integration/test-database.ts`), which opens a connection pool for the file, registers the emptying before each test and closes the pool at the end. There is no hidden setup file: what a test file does is in the test file.
- **Files run one at a time** (`fileParallelism: false`), since they share the database.
- **Ruled out for now:**
  - One database per Vitest worker, created from a template database with `CREATE DATABASE … TEMPLATE`, to run files in parallel. It is worth it when the suite becomes slow; the tests would not change.
  - Rolling back a transaction after each test: use cases open their own transaction with a lock, and nesting them inside the test's complicates how the locks behave.

## Pending before production

- [ ] **The application must not connect as the superuser.** In development it uses the `POSTGRES_USER` superuser for convenience. In production, the application has to use a user with just the right permissions: reading and writing data, without being able to create or drop databases or manage users. It is the same idea as Stripe's restricted key. Migrations, which do create and modify tables, run with another user or in a separate step.
