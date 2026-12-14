# Base de datos

Setup de PostgreSQL para desarrollo local y su conexión desde NestJS con Drizzle.

## Contenedor

Definido en `compose.yaml`:

- **Imagen** `postgres:18-alpine`. Está fijada la versión mayor: una 19 solo entra si se cambia a mano (ver "Actualizar PostgreSQL").
- **Puerto** `127.0.0.1:5432`: solo accesible desde la propia máquina, no desde la red local.
- **Volumen** `court-booking_postgres-data`, montado en `/var/lib/postgresql`.
- **Healthcheck** con `pg_isready`: indica cuándo PostgreSQL acepta conexiones.
- **Sin política de `restart`**: no arranca solo con Docker. Se levanta cuando se necesita.

### Comandos

| Acción | Comando |
| --- | --- |
| Levantar (y esperar a que esté sano) | `docker compose up -d --wait` |
| Parar sin borrar nada | `docker compose stop` o `docker compose down` |
| Consola SQL | `docker compose exec postgres psql -U <POSTGRES_USER> -d <POSTGRES_DB>` |
| **Borrar todos los datos** | `docker compose down -v`: irreversible, borra el volumen |

### Desde un worktree

Todos los worktrees usan el contenedor de la copia principal. No ejecutes nunca `docker compose up` desde un worktree: Compose nombra el proyecto según la carpeta, así que levantaría un segundo PostgreSQL en el mismo puerto. Si el contenedor no está levantado, levántalo con el fichero de la copia principal: `docker compose -f <copia principal>/compose.yaml up -d --wait`, donde la copia principal es la carpeta que contiene `git rev-parse --git-common-dir`.

Instala las dependencias de un worktree con `pnpm install --package-import-method copy`. Por defecto pnpm enlaza (*hard links*) los ficheros de su almacén, así que el worktree los compartiría con la copia principal; en Windows, un fichero que tenga cargado cualquier proceso, como el oxlint del editor, no se puede borrar por ninguno de sus nombres, y el worktree no se podría eliminar.

## Volumen y datos

- El contenedor es desechable; los datos viven en el volumen. Se puede destruir y recrear el contenedor (cambiar la configuración, actualizar a una versión menor) sin perder datos. Comprobado: una fila sobrevive a `docker compose down` + `up`.
- El volumen lo gestiona Docker y está en el disco virtual de Docker Desktop (`%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`), no en carpetas del proyecto. Ese fichero crece con los datos y no encoge solo.
- Solo dos cosas borran los datos: `docker compose down -v` y `docker volume rm court-booking_postgres-data`.
- Desde PostgreSQL 18, la imagen guarda los datos en `/var/lib/postgresql/<versión mayor>/docker` (hoy `/var/lib/postgresql/18/docker`). Por eso el volumen se monta en `/var/lib/postgresql` y no en la ruta antigua `.../data`: montado en la antigua, los datos se perderían.

## Actualizar PostgreSQL

- **Versión menor** (18.6 → 18.7): compatible. Basta con actualizar la imagen y recrear el contenedor.
- **Versión mayor** (18 → 19): el formato de los ficheros cambia y PostgreSQL se niega a arrancar sobre datos de otra versión mayor. Opciones:
  - `pg_dump` desde la 18 y restaurar en una 19 con volumen vacío (lo más sencillo);
  - `pg_upgrade`;
  - en desarrollo, recrear la base de datos desde las migraciones.

  La ruta por versión de la v18 permite que una 19 escriba al lado, en `19/docker`, sin pisar la 18.
- **Variante**: nos quedamos con Alpine. Pasar a Debian (`18`) puede dejar índices de texto inconsistentes, porque las dos ordenan el texto de forma distinta.

## Credenciales

- `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` vienen del `.env` (plantilla en `.env.example`). El `:?` del `compose.yaml` hace que falle con un error claro si falta alguna.
- **Solo se usan la primera vez**, cuando el volumen está vacío: crean el usuario (superusuario), su contraseña y la base de datos. Con datos existentes, la imagen las ignora.
- **Cambiar la contraseña en el `.env` no la cambia en la base de datos.** Hay que hacer también `ALTER ROLE <usuario> PASSWORD '...'`, o recrear el volumen.
- **Autenticación:**
  - Por red (aplicación y clientes gráficos, en `localhost:5432`): pide contraseña.
  - Desde dentro del contenedor (`docker compose exec postgres psql …`): no la pide, porque la imagen oficial lo configura así para el socket local. Solo puede hacerlo quien ya tiene acceso a Docker en la máquina.

### Conexión desde la aplicación

- Usa las mismas variables `POSTGRES_*` que el contenedor, más `POSTGRES_HOST` y `POSTGRES_PORT`. No hay `DATABASE_URL`: así cada credencial se define una sola vez en el `.env`.
- `POSTGRES_PORT` también lo usa `compose.yaml` para publicar el puerto.
- Si algún día la aplicación corriera en Docker Compose, `POSTGRES_HOST` sería `postgres`, el nombre del servicio.

### Usuarios adicionales

Se crean con SQL, conectado como el superusuario:

```sql
CREATE ROLE app_user LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE court_booking TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
```

- Los usuarios se guardan dentro de PostgreSQL, en el volumen, no en ningún fichero del proyecto.
- Un usuario que deba existir siempre se crea con un script de inicialización o una migración, para que quede en el código.

## Drizzle

### Por qué Drizzle

- El esquema está en TypeScript y las consultas se parecen al SQL. Devuelve objetos planos con tipos, sin entidades con decoradores, así que el dominio no depende de la base de datos.
- Tiene integración oficial de Nest (`@nestjs/drizzle`) y lo soporta `@nestjs/outbox`.
- Descartados: TypeORM, porque sus entidades mezclan dominio y persistencia; MikroORM, porque `@nestjs/outbox` no lo soporta; Prisma era la alternativa razonable.
- No trae repositorios. Se escriben a mano, uno por agregado y con pocos métodos (los que necesitan los casos de uso que modifican el agregado). Las consultas de solo lectura van aparte, una por caso de uso.

### Versión

- `drizzle-orm` y `drizzle-kit` están **fijados a `1.0.0-rc.5`**, sin `^`. Es la 1.0 en fase candidata, que es la que usa la documentación de Nest y cuya API de relaciones (`defineRelations`) es la que va a quedar. La estable (0.45) usa la API antigua.
- Al salir la 1.0 estable, actualizar a mano y revisar sus notas de versión.

### Skill de Drizzle para Claude Code

- `drizzle-kit` trae una skill oficial (`drizzle`) con guías de su versión: migraciones, cómo resolver sus dudas (renombrado o columna nueva, pérdida de datos) y sus errores.
- Está aprobada en `pnpm-workspace.yaml` (`permissions`). pnpm la enlaza en `.claude/skills/drizzle`, que apunta a `node_modules`, así que se actualiza con el paquete. Ese enlace no se versiona: pnpm lo excluye con `.claude/skills/.gitignore`, y se crea al hacer `pnpm install`.
- La skill presenta `drizzle-kit push` como opción válida, pero en este proyecto **no se usa** (ver "Migraciones"). Manda la decisión de este documento.

### Piezas

| Fichero | Qué hace |
| --- | --- |
| `src/shared/infrastructure/database/database.config.ts` | Construye la conexión a partir de las variables `POSTGRES_*`. La usan Nest y `drizzle-kit` |
| `src/shared/infrastructure/database/database.module.ts` | Global. `DrizzleModule.forRootAsync`: crea el pool de `pg` al arrancar y lo cierra al apagar. También proporciona los adaptadores de transacciones y bloqueos (`drizzle-transaction.manager.ts`, `postgres-lock.manager.ts`); ver "Concurrencia" en `docs/architecture.es.md` |
| `src/shared/infrastructure/database/schema.ts` | Exporta todas las tablas (vacío hasta modelar el dominio) |
| `src/shared/infrastructure/database/relations.ts` | Relaciones entre tablas: el `defineRelations` principal, combinado con la parte de cada contexto |
| `src/shared/infrastructure/database/database.ts` | Tipo `Database`, que se inyecta con `@InjectDrizzle()` |
| `drizzle.config.ts` | Configuración de `drizzle-kit`. Carga el `.env` si existe |

`main.ts` activa `enableShutdownHooks()` para que el pool se cierre con SIGTERM o SIGINT.

### Relaciones

Las relaciones de Drizzle solo sirven para las consultas (`with`). Las claves foráneas se declaran en las tablas con `.references()`; las relaciones no las crean ni las sustituyen.

- **Una parte por contexto.** Cada contexto define sus relaciones en `<contexto>.relation.ts` con `defineRelationsPart`. `src/shared/infrastructure/database/relations.ts` tiene el único `defineRelations` y extiende las partes detrás de él: `{ ...defineRelations(schema), ...<contexto>Relations }`. La principal va primero; si no, sus entradas vacías pisan las partes.
- **`from`/`to` va en la tabla que tiene la clave foránea.** Mira dónde está el `.references()`: la relación de esa tabla declara `from` (su columna de clave foránea) y `to` (la columna referenciada). La relación del otro lado se declara sin configuración, y Drizzle la deduce de la inversa. Vale igual para uno a muchos y para uno a uno, aunque la relación que lleva `from`/`to` todavía no se consulte.
- **`optional: false` cuando la columna de la clave foránea es `NOT NULL`.** `r.one` es opcional por defecto y se tipa como posible `null`. Si la base de datos garantiza que la fila relacionada existe, `optional: false` hace que el tipo coincida. Se aplica a los dos lados de una relación uno a uno cuando el hijo siempre existe.

Ejemplo (`reservations.relation.ts`):

```ts
reservation: {
  court: r.one.court({ from: r.reservation.courtUuid, to: r.court.uuid, optional: false }),
  customer: r.one.customer({ optional: false }),   // deducida de customer.reservation
},
customer: {
  reservation: r.one.reservation({ from: r.customer.reservationUuid, to: r.reservation.uuid, optional: false }),
},
```

### Comportamiento comprobado

- **La conexión es perezosa.** La aplicación arranca aunque PostgreSQL esté parado, y falla en la primera consulta. Si interesa detectarlo antes, se puede añadir una comprobación de salud (`@nestjs/terminus`).
- **Datos personales en los errores de consulta** (comprobado con datos inventados):
  - El error de Drizzle (`DrizzleQueryError`) tiene en su mensaje el SQL con marcadores (`$1`, `$2`), **sin los valores**. Su `stack` tampoco los incluye, y `params` viene vacío.
  - **El error original de PostgreSQL (`error.cause`) sí puede incluir los valores**: en el mensaje, si el tipo no es válido (`invalid input syntax for type integer: "<valor>"`), y en `detail`, si se viola una restricción única (`Key (email)=(<valor>) already exists.`).
  - Volcar el error completo (`console.log(error)`, `util.inspect`, o un logger que serialice `cause`) **muestra esos valores**.
  - Por eso los errores de base de datos no se registran tal cual: `SafeConsoleLogger` (`src/shared/infrastructure/logging/safe-console.logger.ts`) conserva el mensaje y el stack del error de Drizzle y, de `cause`, solo `code`, `constraint` y `table`. Ver `.claude/rules/personal-data.md`.
- `drizzle-kit migrate` registra las migraciones aplicadas en la tabla `drizzle.__drizzle_migrations`, que crea él mismo.

## Migraciones

- **La fuente de la verdad es el esquema en TypeScript.** Las migraciones se generan a partir de él y se versionan en `drizzle/`.
- Flujo:
  1. Cambiar el esquema.
  2. `pnpm db:generate` genera el SQL de la migración.
  3. Revisar ese SQL.
  4. `pnpm db:migrate` aplica las pendientes.
- `pnpm db:check` comprueba que las migraciones son coherentes. `pnpm db:studio` abre un visor de la base de datos.
- `pnpm db:check:schema` falla cuando el esquema tiene cambios que ninguna migración recoge, por ejemplo una columna añadida a una tabla sin ejecutar `pnpm db:generate`. `drizzle-kit check` no lo detecta: solo avisa, y termina con código 0. El script ejecuta `drizzle-kit generate --explain`, que no escribe nada ni necesita conexión a la base de datos, y falla salvo que su JSON diga `no_changes` (`tools/db/check-schema-sync.ts`). CI ejecuta las dos comprobaciones.
- **Migración escrita a mano** (datos iniciales, SQL que el esquema no expresa): `pnpm db:generate --custom`.
- **No hay migraciones hacia atrás.** Un cambio se deshace con otra migración que lo revierta.
- **No se usa `drizzle-kit push`**, que aplica el esquema sin generar migraciones.
- **Las migraciones se ejecutan como paso aparte** antes de arrancar la aplicación, no al arrancar: con varias instancias se ejecutarían a la vez.

## Tests de integración y e2e

`pnpm test:int` ejecuta los ficheros `*.int-spec.ts` (`vitest.config.int.ts`) y `pnpm test:e2e` los `*.e2e-spec.ts` (`vitest.config.e2e.ts`), los dos contra un PostgreSQL real. Necesitan el contenedor levantado y comparten la misma preparación de la base de datos.

- **Una base de datos aparte**, `<POSTGRES_DB>_test`, en el mismo contenedor que la de desarrollo, para que los tests nunca toquen los datos de desarrollo. No hace falta un segundo contenedor. `loadTestEnvironment()` (`test/test-environment.ts`), al que llaman las dos configuraciones de Vitest, carga el `.env` y deja su nombre en `POSTGRES_TEST_DB`.
- **Las dos configuraciones fijan `POSTGRES_DB` a la base de datos de test en los workers**, y las variables que ya están en el entorno tienen prioridad sobre el `.env`. Así, lo que lea `POSTGRES_DB` (el `DatabaseModule` real) se conecta a la base de datos de test. `globalSetup` se ejecuta en el proceso principal, fuera de los workers, y sigue usando la base de datos de desarrollo para borrar y crear la de test.
- **Los tests de integración de casos de uso compilan sus módulos, sin arrancar la aplicación**: Cada fichero llama a `useTestModule()` (`test/integration/test-module.ts`), que compila los módulos que recibe con `ConfigModule` y el `DatabaseModule` real, sin servidor HTTP, y los cierra al final. Los tests de repositorio no lo usan: construyen el repositorio a mano con la conexión de `useTestDatabase()`.
- **Los tests e2e arrancan la aplicación entera contra la base de datos de test.** Cada fichero e2e llama a `useTestApp()` (`test/e2e/test-app.ts`), que arranca `AppModule` con `configureApp`, igual que `main.ts`, y lo cierra al final.
- **Una vez por ejecución** (`test/integration/global-setup.ts`): se borra la base de datos de test, se vuelve a crear y se aplican las migraciones de Drizzle. Cada ejecución empieza con el mismo esquema, y de paso se prueban las propias migraciones.
- **Antes de cada test** se vacían todas las tablas de la aplicación con `TRUNCATE … CASCADE`. La lista de tablas se lee de PostgreSQL, así que una tabla nueva no requiere ningún cambio. El registro de migraciones de Drizzle se conserva.
- **Cada fichero de test llama a `useTestDatabase()`** (`test/integration/test-database.ts`), que abre un pool de conexiones para el fichero, registra el vaciado antes de cada test y cierra el pool al final. No hay ningún fichero de setup oculto: lo que hace un fichero de test está en el propio fichero.
- **Los ficheros se ejecutan de uno en uno** (`fileParallelism: false`), porque comparten la base de datos.
- **Descartado de momento:**
  - Una base de datos por worker de Vitest, creada a partir de una plantilla con `CREATE DATABASE … TEMPLATE`, para ejecutar ficheros en paralelo. Compensa cuando la suite se vuelva lenta; los tests no cambiarían.
  - Deshacer una transacción al final de cada test: los casos de uso abren su propia transacción con bloqueo, y anidarlas dentro de la del test complica el comportamiento de los bloqueos.

## Pendiente antes de producción

- [ ] **La aplicación no debe conectarse con el superusuario.** En desarrollo usa el superusuario de `POSTGRES_USER` por comodidad. En producción, la aplicación tiene que usar un usuario con los permisos justos: lectura y escritura de datos, sin poder crear o borrar bases de datos ni gestionar usuarios. Es la misma idea que la clave restringida de Stripe. Las migraciones, que sí crean y modifican tablas, se ejecutan con otro usuario o en un paso aparte.
