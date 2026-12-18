# Arquitectura

Organización del código según DDD en NestJS. Este documento fija la estructura genérica; las entidades, agregados y casos de uso concretos se deciden al modelar cada contexto.

## Idioma

El idioma oficial del proyecto es el **inglés**. Van en inglés el código (nombres de ficheros, tipos, variables, funciones), los comentarios, los mensajes de error y de lint, y la documentación.

Cada documento de `docs/` existe en dos versiones:

- `<nombre>.md` en inglés. Es la versión de referencia.
- `<nombre>.es.md` en español. Es una traducción de la inglesa; sus enlaces a otros documentos apuntan a las versiones `.es.md`.

Un cambio en un documento actualiza las dos versiones en el mismo commit. Si no coinciden, manda la inglesa.

## Contextos

- El código se agrupa por **contexto** (bounded context): una parte del negocio con su propio lenguaje y modelo. Cada contexto es un módulo de Nest en `src/<contexto>/`.
- No se agrupa por tipo de fichero (todos los controladores juntos, todos los servicios juntos…).
- `src/shared/domain/` es el núcleo compartido: lo mínimo común a todos los contextos (clases base de agregado, objeto valor, evento de dominio…).
- `src/shared/infrastructure/` es infraestructura técnica compartida. No es un contexto: no tiene modelo de negocio, y la usan todos los contextos.
  - `database/`: la conexión con Drizzle; ver `docs/database.es.md`.
  - `email/`: configura `@nestjs/mail` una sola vez para toda la aplicación (remitente y transporte); ver "Emails al cliente" en `docs/privacy.es.md`.
  - `logging/`: el logger de la aplicación, que escribe los errores sin datos personales; ver "Logs" en `docs/privacy.es.md`.

## Capas de un contexto

```
src/<contexto>/
  <contexto>.module.ts   ← cableado: qué adaptador se inyecta en cada puerto
  domain/                ← reglas de negocio: agregados, entidades, objetos valor, eventos, errores
  application/           ← casos de uso: orquestan el dominio
  infrastructure/        ← adaptadores de salida: persistencia, servicios externos
  presentation/          ← adaptadores de entrada: controladores HTTP, notificaciones externas, validación de la entrada
```

## Puertos y adaptadores

Es la forma de separar el negocio de la tecnología: el negocio dice **qué** necesita; la tecnología resuelve **cómo**.

### Puerto

- Un **contrato** que define una capa interior (`domain` o `application`) para describir algo que necesita de fuera, **sin decir cómo se hace**. Por ejemplo, "guardar y recuperar un agregado" o "pedir algo a un servicio externo".
- Se declara como **clase abstracta** (`export abstract class CourtRepository { abstract save(…): Promise<void> }`), no como `interface`. Una interfaz desaparece al compilar y Nest no podría usarla para inyectar; la clase abstracta existe en tiempo de ejecución y sirve de token. Así el caso de uso recibe el puerto por su tipo, sin `@Inject`, y el dominio sigue sin importar Nest.
- Se expresa **en el lenguaje del dominio**: recibe y devuelve tipos propios, nunca tipos de una librería o de un proveedor. Lo mismo vale para sus nombres y sus comentarios: dicen lo que el sistema necesita, no cómo lo hace un proveedor.
- Las capas interiores solo conocen el puerto, nunca su implementación.
- Se diseña a partir de lo que el sistema necesita hoy, no para encajar con tecnologías o proveedores hipotéticos. Si un día cambia lo que hay detrás, el puerto puede cambiar: lo importante es que el cambio quede acotado al puerto, sus adaptadores y los casos de uso que lo usan.

### Adaptador

- La **implementación concreta** de un puerto con una tecnología (una base de datos, un servicio externo…). Traduce entre el lenguaje del dominio y el de esa tecnología.
- Por dentro se organiza como convenga: por ejemplo, una fachada que implementa el puerto delegando en servicios pequeños, uno por operación.
- Hay adaptadores en las dos direcciones:
  - **De salida**: el sistema pide algo hacia fuera (persistencia, servicios externos). Implementan un puerto. Viven en `infrastructure/`.
  - **De entrada**: algo de fuera llama al sistema (una petición HTTP, una notificación de un servicio externo). Traducen la llamada y ejecutan un caso de uso. Viven en `presentation/`.

### Mappers

Un adaptador de persistencia traduce entre filas y entidades con mappers (`<entidad>.mapper.ts`, en `infrastructure/`). Hay **un mapper por tabla**, y es el único sitio que sabe traducir esa tabla, en los dos sentidos.

- **`toDomain` compone.** Recibe su fila con los hijos anidados (como los devuelve una consulta con `with`) y **delega cada hijo en el mapper del hijo**: `courtMapper` llama a `reservationMapper`, que llama a `customerMapper`. Nunca lee a mano las columnas del hijo.
- **`toPersistence` no compone.** Devuelve solo la fila de su tabla. Si la fila necesita una clave foránea que la entidad no tiene (por ejemplo el id del padre), la recibe como parámetro: `customerMapper.toPersistence(customer, reservationUuid)`.
- **El repositorio aplana el agregado.** Recorre el agregado, junta las filas de cada tabla con su mapper y las escribe en el orden de las claves foráneas dentro de la transacción.

Por qué:

- **Las formas son distintas.** El dominio es un árbol: el `restore` de un padre necesita a sus hijos ya construidos, así que leer compone. La base de datos es plana, una fila por tabla enlazadas por claves foráneas, y Drizzle no tiene inserts anidados, así que escribir no compone.
- **Un solo sitio por tabla.** Una columna nueva se añade en un único mapper. Si el mapper del padre tradujera él mismo las columnas del hijo, habría dos traducciones de la misma tabla que podrían desincronizarse.
- **Reutilización.** La misma tabla puede aparecer en otras consultas o agregados, y su mapper sirve para todos.

### Cableado

- `<contexto>.module.ts` decide qué adaptador se inyecta en cada puerto: `{ provide: CourtRepository, useClass: DrizzleCourtRepository }`.
- Quien recibe el puerto lo importa con `import` normal, no con `import type`: Nest necesita la clase en tiempo de ejecución para saber qué inyectar.
- Cambiar de tecnología, o usar un adaptador falso en los tests, no toca el dominio ni los casos de uso.

### Para qué sirve

- Probar el dominio y los casos de uso sin base de datos ni servicios externos.
- Que los tipos y el vocabulario de las librerías y de los proveedores no se cuelen en el dominio.
- Tener en un solo sitio todo lo que depende de cada tecnología.

## Entidades y objetos valor

Patrón acordado para todo el dominio:

- **Una entidad nunca existe en un estado inválido.** Nada de constructores vacíos con getters y setters (modelo anémico).
- **Constructor privado.** Desde fuera solo se crea por dos métodos estáticos:
  - **`create`**: una instancia nueva. Genera el identificador, aplica las reglas de creación y registra los eventos que correspondan.
  - **`restore`**: reconstruye una instancia que ya existía, a partir de la persistencia. No aplica reglas de creación ni registra eventos. **Solo lo usan los mappers de `infrastructure/`.**
- **Una entidad tiene exactamente esas dos fábricas.** Una nueva forma de crearla (por ejemplo, una reserva pagada en el mostrador) es un parámetro de `create`, no otro método de fábrica con el nombre del caso. Con una sola puerta, las reglas de creación viven en un único sitio y las fábricas no se multiplican para acomodar a cada llamador. Se permiten otros métodos estáticos, pero no construyen la entidad. La regla de lint `architecture/entity-built-by-create-or-restore` lo comprueba en los ficheros `*.entity.ts`: `new <Entidad>(…)` solo puede aparecer dentro de `create` y `restore`, y ningún otro código llama al `create` o `restore` de la propia entidad (`static createActive() { return Reservation.create(…) }`). Sus límites: depende del sufijo `.entity.ts` y del nombre de la clase, así que no ve una subclase ni un alias de la clase.
- **Las invariantes se comprueban en el constructor.** Son las reglas que deben cumplirse siempre, así que se aplican por los dos caminos. `restore` no puede producir un estado imposible, y unos datos corruptos en la base de datos fallan al cargarse en lugar de propagarse.
- **Sin setters públicos.** El estado cambia solo mediante métodos con nombre de negocio, que comprueban sus reglas. Leer sí está permitido (`readonly` o getters).
- **Validación repartida:**
  - cada **objeto valor** valida su propio dato al crearse;
  - la **entidad**, la coherencia entre sus datos;
  - la **raíz del agregado**, las reglas sobre el conjunto.
- **Los objetos valor solo tienen `create`, y los mappers también lo usan.** Un objeto valor no tiene identidad ni historia que reconstruir, así que `restore` es solo para entidades, y al cargar de la base de datos se vuelve a validar. Si la base de datos devuelve un formato distinto del que acepta `create`, el mapper lo adapta. El coste: si una regla se endurece, las filas guardadas con la regla anterior fallan al cargarse, así que el cambio necesita una migración de datos.
- **Los formatos de negocio se validan en el dominio, no en `presentation`.** El esquema de entrada (Zod) comprueba solo la forma de la petición: que los campos existen, su tipo básico y, como mucho, una longitud. Si un email, un teléfono o una fecha de reserva son válidos es una regla de negocio; la comprueba su objeto valor y el esquema no la duplica.
- **Los esquemas de entrada se prueban a través del endpoint, no con tests unitarios.** Un esquema que solo comprueba la forma acabaría probando sobre todo Zod. Un test e2e que envía un cuerpo mal formado y espera un 400 comprueba el esquema y además que el pipe está conectado en el controller, que es lo que de verdad se puede romper. Un esquema tiene tests unitarios propios (`safeParse`, comprobando `error.issues`) solo cuando tiene lógica propia: `transform`, `refine`, campos que dependen unos de otros, uniones discriminadas.
- **Los identificadores tienen un tipo propio por entidad** (*branded type*: `type ClaimId = Id<'ClaimId'>`, un `string` marcado solo en el sistema de tipos), y los genera el dominio al crear la instancia, no la base de datos. Así el compilador impide intercambiar ids de entidades distintas. **Decisión provisional, a confirmar más adelante** (ver "Pendiente de decidir").
- Pendiente: una regla de lint que impida llamar a `restore` fuera de `infrastructure/` (por probar con `no-restricted-properties` de oxlint).

## Errores

El dominio y la aplicación lanzan errores que dicen **qué ha pasado**, nunca cómo responder. Cada adaptador de entrada decide qué hacer con ellos: la API HTTP los convierte en un código de estado, mientras que un webhook o un job programado puede tratar el mismo error de otra forma.

- **Todo error esperado extiende `DomainError`** (`src/shared/domain/domain.error.ts`), una clase de TypeScript puro con un `code` estable y legible por máquina (`COURT_NOT_FOUND`). El `code` no cambia una vez publicado; los clientes deciden según él, no según el mensaje.
- **El dominio y la aplicación nunca lanzan las excepciones HTTP de Nest** (`NotFoundException`…). El dominio no podría importarlas de todas formas, y decidirían la respuesta HTTP para todos los que llaman, incluidos los que no son HTTP.
- **Dónde viven:** junto a lo que los lanza, en ficheros `<nombre>.error.ts`. Los errores de dominio, en `domain/<agregado>/` (o `domain/shared/`); los que lanzan los casos de uso, como "no encontrado" o "ya existe", en `application/errors/`.
- **Granularidad:**
  - **Datos inválidos** (un objeto valor, o la coherencia entre los datos de una entidad): una clase por objeto valor o entidad, cuyo mensaje dice qué ha fallado (`InvalidReservationDateError`). Al cliente le basta con saber qué dato está mal.
  - **Reglas de negocio y conflictos de estado:** una clase por regla (`ReservationOverlapError`), para que cada regla tenga su propio `code`.
- **El mensaje llega al cliente.** Se escribe en inglés y nunca incluye datos personales (ver `.claude/rules/personal-data.md`); un identificador sí.
- **El mensaje dice qué ha fallado y con qué valor, nunca un valor o una regla definidos en otro sitio**: copiados, se quedan desfasados cuando cambia el original. `Invalid slot duration: ${minutes} minutes.`, no `The slot duration must be 15, 30 or 60 minutes`, que lo seguiría diciendo después de admitir un 45. Los valores recibidos se interpolan. La regla `architecture/no-number-in-error-message` de oxlint rechaza una cifra en el texto fijo del mensaje de un error en `domain/` y `application/`: en `super(…)` dentro de una clase cuyo nombre acaba en `Error`, y en el primer argumento de `new …Error(…)`. No ve una regla escrita con palabras (`on the hour or half-hour`): eso queda para la revisión.
- **Los datos de lo que ha pasado van en propiedades `readonly`** (`CancellationDeadlinePassedError` lleva `requestedAt` y `deadline`), para que quien los necesite, como un test o un log, los lea de ahí y no del mensaje. Solo se añaden los datos que alguien usa y, como el mensaje, nunca incluyen datos personales.
- **Los fallos inesperados no son `DomainError`**: errores de configuración, bugs, una base de datos caída. Se quedan como `Error` y la API responde 500.
- **Todo error esperado se mapea, 5xx incluidos.** Una inconsistencia en los datos guardados que detecta el dominio o un caso de uso (`ReservationWithoutPaymentError`) es un `DomainError` mapeado a 500 en el `.http-status.ts` del contexto, no se deja sin mapear. `DomainErrorFilter` registra en el log los errores mapeados con un estado 5xx (su código y su mensaje), porque el filtro de Nest no registra un `HttpException`; los 4xx no se registran.

### Traducción a HTTP

- **Cada contexto declara su contrato HTTP** en una tabla en su `presentation/http/` (`reservations.http-status.ts`): clase de error → status. La tabla se consulta con `instanceof`, así que, si crece demasiado, una clase intermedia se puede mapear con una sola línea.
- **`DomainErrorFilter`** (`src/shared/presentation/http/domain-error.filter.ts`) recibe las tablas de todos los contextos y se registra en `configureApp`, así que lo usan `main.ts`, los tests e2e y los tests de controller. Convierte un error mapeado en un `HttpException` con su status y su `code` como `errorCode`, y se lo pasa al filtro base de Nest, de modo que todas las respuestas de error tienen la misma forma, incluidos los 400 de Zod:

  ```json
  { "statusCode": 409, "message": "Reservation overlaps with an existing reservation.", "error": "Conflict", "errorCode": "RESERVATION_OVERLAP" }
  ```

- **Un `DomainError` que no está en la tabla** se pasa sin cambios al filtro de Nest: 500, y se registra.
- **Los controllers no capturan errores.** Solo un adaptador de entrada que necesita otra respuesta captura los errores que le importan: por ejemplo, un webhook que confirma la recepción de un evento que nunca va a salir bien, para que el proveedor deje de reintentarlo.
- **Los estados se escriben con `HttpStatus`** de `@nestjs/common`, nunca como números literales: en `@HttpCode(…)`, en las tablas de los contextos y en los tests (`.expect(HttpStatus.CREATED)`). Los nombres de los tests también nombran el estado a través del enum (`` `should answer ${HttpStatus.BAD_REQUEST}…` ``), aunque la salida de los tests muestre el número. La regla propia `architecture/http-status-by-name` (plugin JS de oxlint en `tools/oxlint/architecture.plugin.js`, probada en `architecture.plugin.spec.ts`) rechaza un número literal como primer argumento de `@HttpCode(…)` y de cualquier llamada `.expect(…)`. No ve los nombres de los tests ni otros sitios, como un `statusCode` en un cuerpo esperado: eso queda a revisión.
- **Criterio de status:**

| Status | Cuándo |
| --- | --- |
| 400 | Datos inválidos: un objeto valor o la coherencia de los datos de una entidad |
| 404 | Lo pedido no existe |
| 409 | Choca con el estado actual o incumple una regla de negocio: ya existe, ya está cancelada, hueco ocupado, fuera del horario |

### Limitación conocida: los datos guardados inválidos responden 400

Al cargar de la base de datos se vuelve a validar (ver "Entidades y objetos valor"): los objetos valor se construyen con `create` en los mappers, y `restore` comprueba las invariantes. Si una fila guardada incumple una regla (porque la regla se endureció después de guardarla, o porque se editó a mano), la carga lanza el mismo `DomainError` que una entrada inválida, y el cliente recibe un **400 por un dato que es culpa nuestra**, cuando debería ser un 500 que se registra.

Aceptado de momento. La solución que se ha considerado: el repositorio envuelve cualquier `DomainError` lanzado al mapear el agregado en un error que no es `DomainError` (por ejemplo `InconsistentStoredDataError`, con el original como `cause`), para que el filtro no lo mapee.

## Concurrencia

Cuando dos peticiones modifican a la vez el mismo agregado, se usa **bloqueo pesimista**:

- **El caso de uso toma el bloqueo** al empezar, con `LockManager.withLock(clave, trabajo)` (`src/shared/application/lock.manager.ts`). Cargar, decidir y guardar van dentro de `trabajo`.
- `withLock` abre **una transacción que abarca todo el caso de uso** y toma un **advisory lock de transacción** sobre la clave (`pg_advisory_xact_lock`). Quien pide la misma clave espera a que termine esa transacción. El bloqueo se suelta con el commit o el rollback, nunca a mano.
- La clave identifica **el agregado**: `court:<uuid>`. Cada contexto construye sus claves con una función en `application/<contexto>.lock-key.ts` (`courtLockKey`), así ningún caso de uso escribe una clave a mano, y buscar la función dice quién bloquea el agregado. Las operaciones sobre agregados distintos no se esperan entre sí.
- **Los repositorios no saben nada de bloqueos.** Sus métodos son los de siempre (`findByUuid`, `save`), y se unen a la transacción en curso a través de `TransactionManager` (`src/shared/application/transaction.manager.ts`) sin recibirla por parámetro. Fuera de una transacción, `save` abre la suya.
- Quien esperaba ve, al cargar, lo que guardó el otro. Esto depende del nivel de aislamiento por defecto de PostgreSQL, **`READ COMMITTED`**, en el que cada consulta ve lo confirmado antes de empezar. Con `REPEATABLE READ` el segundo fallaría con un error de serialización.
- **No se usa bloqueo optimista** (columna `version`). Se descartó para que una petición concurrente espere, en lugar de fallar con un conflicto que obliga a reintentar.

Por qué bloquea el caso de uso y no el repositorio: se consideró y se descartó bloquear la fila raíz con `SELECT … FOR UPDATE` dentro de un método del repositorio (`findByUuidForUpdate`). El bloqueo sería un efecto secundario escondido en qué método se elige: leyendo el caso de uso no se vería que bloquea, y un caso de uso que llamase a `findByUuid` se saltaría el bloqueo sin avisar. Con `withLock`, el bloqueo es una línea visible al principio del caso de uso.

Adaptadores (`src/shared/infrastructure/database/`):

- `DrizzleTransactionManager` guarda la transacción en curso en un `AsyncLocalStorage`, por proceso y por cadena de llamadas. Una transacción es una conexión de PostgreSQL, que nunca sale de la instancia que la abrió, así que varias instancias no necesitan un almacén compartido. Los bloqueos viven en PostgreSQL y los comparten todas las instancias.
- `PostgresLockManager` convierte la clave en el entero de 64 bits que necesita el bloqueo (`hashtextextended`). Dos claves con el mismo hash solo hacen que una espere sin necesidad; nunca dejan pasar a las dos.
- `DatabaseModule` es global y proporciona ambos, para que todos los contextos compartan el mismo almacén.

Reglas de uso:

- **El bloqueo solo protege a quien lo toma.** Todo caso de uso que modifique el agregado debe tomarlo, con la misma clave.
- **El bloqueo dura lo que la transacción**: todo el trabajo que lo necesita va dentro de `withLock`. Un advisory lock fuera de una transacción habría que soltarlo a mano; por eso `withLock` siempre abre una, o se une a la que está en curso.
- **La entrada se valida antes del bloqueo**: los objetos valor y entidades que se construyen con la entrada se crean antes de `withLock`, así una entrada inválida nunca espera ni bloquea.
- **Transacciones cortas, sin llamadas a servicios externos** (Stripe, email…) mientras se tiene el bloqueo. Primero se confirma la transacción y después se llama al servicio externo. La regla `architecture/no-gateway-call-inside-lock` rechaza una llamada a un miembro `*Gateway` dentro de la función que se pasa a `withLock`, escrita ahí o en un método de la misma clase al que llama (`this.sendConfirmation()`). Reconoce los gateways por el nombre, así que todo puerto a un servicio externo termina en `Gateway`. No ve una llamada hecha a través de una función de otra clase o de otro fichero.
- **Tiempo máximo de espera** (`lock_timeout`), para que una espera larga devuelva un error en lugar de dejar la petición colgada. Cada transacción lo fija con `SET LOCAL`, y también se aplica a los advisory locks (comprobado). De momento el valor es un `5s` provisional, y el error no se traduce, así que responde 500 (ver "Decisiones pendientes").
- **El test de concurrencia** (`reserve-court.use-case.int-spec.ts`) lanza dos reservas simultáneas de la misma franja y comprueba que solo entra una. Retrasa la lectura de la pista para que, sin el bloqueo, las dos lean antes de que ninguna guarde. Sin el retraso, la primera llamada puede terminar antes de que empiece la segunda, y el test pasa incluso sin el bloqueo (comprobado quitándolo).

## Fechas y horas

Hay dos clases de valores, y cada una tiene su tipo:

| Clase | Ejemplos | Tipo en el dominio | Columna |
| --- | --- | --- | --- |
| **Instante**: un momento absoluto | `created_at`, `updated_at`, `expires_at` | `Date` | `timestamp` con `withTimezone: true` |
| **Hora local de reloj del club** | inicio y fin de una reserva | `Temporal.PlainDateTime` | `timestamp` sin zona horaria, leída con `mode: 'string'` |

Los horarios de apertura también son hora local de reloj (`HH:MM:SS`), porque "abre a las 09:00" es una regla que se repite cada día.

Los horarios de apertura de una pista se comprueban contra la duración del hueco del club (su minuto es múltiplo de ella, contado desde cada hora) solo al crear la pista, en `Court.create`, nunca al cargarla. Un cambio de la duración se aplica solo a partir de entonces y no debe impedir que se cargue una pista guardada: la parte de un tramo que ya no contiene un hueco entero simplemente no se puede reservar.

Por qué las reservas son hora local y no instantes:

- **Una reserva es "las 18:00 en el club"**, no un momento absoluto. Las reglas de zona horaria las fijan los gobiernos y cambian, a veces con poco aviso (México quitó el horario de verano en 2022). Un valor en UTC guardado meses antes apuntaría entonces a la hora local equivocada; la hora local sigue siendo correcta, y el instante se calcula con las reglas vigentes.
- Es la recomendación habitual para eventos futuros fijados en hora local (citas, reservas, clases). Guardar en UTC es lo correcto para instantes que ya han ocurrido.

Reglas de uso:

- **La zona horaria es del club** (identificador IANA, por ejemplo `Europe/Madrid`), y no se copia en cada reserva. Solo hace falta para convertir una hora local en un instante: comparar con ahora, recordatorios, exportar a calendarios. Se obtendrá por un puerto, que lee la configuración mientras haya un solo club y la base de datos cuando haya varios. Aún sin implementar.
- **Nunca se usa `Date` para horas locales.** Siempre es un instante, y leerlo como hora local depende de la zona horaria del servidor (`toLocaleTimeString`, `new Date('2026-04-20T10:00')`).
- **Drizzle lee la columna como texto** (`mode: 'string'`), así que el valor nunca pasa por `Date`. PostgreSQL devuelve `2026-04-20 10:00:00`, y el mapper lo adapta al formato que espera `ReservationDate.create`.
- **Las comparaciones usan `Temporal.PlainDateTime.compare`.** Temporal lanza un `TypeError` con `<`, `>`, `<=` o `>=`, a propósito.
- **Formato del API: `YYYY-MM-DDTHH:mm`**, sin desfase ni segundos. Es ISO 8601, no es ambiguo, se ordena como texto y es lo que produce `<input type="datetime-local">`. `ReservationDate` rechaza la `Z` y los desfases en vez de ignorarlos, que es lo que haría en silencio `Temporal.PlainDateTime.from`.
- **La duración de tramo es del club** (15, 30 o 60 minutos). Los casos de uso la leen con `GetClubSettingsQuery` y la pasan al dominio como `SlotDuration`, igual que `deadlineInHours`. El inicio y el fin de una reserva deben ser coherentes con ella (su minuto, múltiplo de la duración, contado desde cada hora), y `Court.reserveCourt` lo comprueba solo al crear la reserva, y responde 409 (`ReservationTimesInconsistentWithSlotDurationError`). Nunca se comprueba al cargar una reserva, y `ReservationDate` solo comprueba el formato y que la fecha exista: un cambio de duración se aplica solo a las reservas que se hagan desde entonces, y no debe impedir cargar las guardadas. Efecto secundario aceptado: tras pasar de 30 a 60, una reserva guardada de 10:30 a 11:30 deja libre 11:30–12:00, y nadie puede reservarlo.
- Temporal viene con Node 26 sin flags. Sus tipos se activan con `"lib": ["ES2023", "esnext.temporal"]` en `tsconfig.json`.

## Regla de dependencias

Las dependencias apuntan siempre hacia dentro:

```
presentation ──▶ application ──▶ domain ◀── infrastructure
```

| Capa | Puede importar de | No puede importar de |
| --- | --- | --- |
| **domain** | Nada salvo `shared/domain`. **Ni Nest, ni Drizzle, ni Stripe** | todo lo demás |
| **application** | `domain` y algo de Nest para la inyección (`@Injectable`) | `infrastructure`, `presentation` y librerías concretas (Drizzle, Stripe) |
| **infrastructure** | `domain` y `application` (implementa sus puertos) y librerías externas | `presentation` |
| **presentation** | `application`, y de `domain` solo tipos, enums y errores | `infrastructure`; nunca instancia entidades ni invoca comportamiento de dominio: eso pasa por un caso de uso |

### Comprobación automática (oxlint)

La regla se comprueba con `no-restricted-imports` en `.oxlintrc.json`, por carpetas (`src/*/domain/**`, `src/*/application/**`, etc.). Se aplica en `pnpm lint` y en el hook que lintea cada fichero editado.

| Capa | Importaciones que dan error |
| --- | --- |
| `domain` (y `shared/domain`) | carpetas `application`, `infrastructure` y `presentation`; paquetes `@nestjs/*`, `drizzle-orm`, `pg` y `stripe` |
| `application` | carpetas `infrastructure` y `presentation`; paquetes `drizzle-orm`, `pg` y `stripe` |
| `infrastructure` | carpeta `presentation` |
| `presentation` | carpeta `infrastructure`; paquetes `drizzle-orm`, `pg` y `stripe` |

- Las reglas reconocen las carpetas por el nombre de cada tramo de la ruta importada (`../application/…`, `../../infrastructure/…`). Una carpeta o fichero con otro nombre que lo contenga (por ejemplo `application-fee.ts`) no cuenta.
- También se bloquean los `import type` de esos paquetes, para que tampoco se filtren sus tipos.
- Comprobado con ficheros de prueba: se detectan las 26 importaciones prohibidas, la infraestructura compartida incluida, y ninguna de las permitidas.

### Objetos valor

Todo objeto valor extiende `ValueObject` (`src/shared/domain/value-object.ts`). Su marca privada hace que TypeScript compare por nombre: donde se espera un objeto valor no encaja un objeto plano con la misma forma, así que hay que pasar por `create` y su validación no se puede saltar.

Lo comprueba la regla propia `architecture/value-object-extends-base` (plugin JS de oxlint en `tools/oxlint/architecture.plugin.js`): toda clase de un fichero `*.value-object.ts` debe extender `ValueObject`.

- Se apoya en el sufijo: un objeto valor en un fichero sin `.value-object.ts` no se comprueba.
- Reconoce la clase base por el nombre `ValueObject`, no por la ruta de la que se importa.
- Los plugins JS de oxlint están en alfa y no siguen semver: si una actualización de oxlint lo rompe, la alternativa es un test de arquitectura en Vitest.

**Lo que no comprueba** (queda a revisión):

- Que `presentation` use del dominio solo tipos, enums y errores, sin instanciar entidades ni invocar su comportamiento.
- Que un contexto no importe el dominio de otro contexto.
- Un paquete nuevo de persistencia o de servicios externos: hay que añadirlo a la regla.

## Módulos ESM

El proyecto es **ESM** (`"type": "module"` en `package.json`, `module: nodenext` en `tsconfig.json`), igual que los paquetes de Nest, que solo se publican en ESM. Esto tiene varias consecuencias:

- **Los imports relativos llevan la extensión `.js`**, aunque el fichero fuente sea `.ts`. ESM no completa rutas (`./claim` no busca `./claim.js` ni `./claim/index.js`, como hacía CommonJS), y TypeScript no reescribe los imports al compilar. Por eso se escribe la ruta del fichero que existirá al ejecutar: `import { Claim } from './claim.js'`. Al revisar tipos, TypeScript entiende que se refiere a `./claim.ts`.
- **Tampoco hay importación de carpetas**: no existe el `index.js` implícito; se importa el fichero concreto.
- **No existen `__dirname`, `__filename` ni `require`.** Se usan `import.meta.dirname`, `import.meta.filename` e `import`. Si hiciera falta cargar un módulo CommonJS de forma dinámica, se usa `createRequire`.
- **Se permite `await` en el nivel superior** de un módulo (lo usa `main.ts`).
- **Los ficheros que deban ser CommonJS** (por ejemplo, scripts de herramientas que no soportan ESM, como los hooks de `.claude/hooks/`) llevan la extensión `.cjs`.

## Imports

- **Rutas relativas** en todo el proyecto (`./x.js`, `../domain/x.js`), con la extensión `.js` que exige ESM.
- **Sin alias** por ahora. TypeScript lo hace cumplir: no hay alias configurados, así que uno sin configurar no compila.
- **Las tablas de Drizzle se importan desde el fichero del propio contexto** (`./<tabla>.table.js`), nunca desde `src/shared/infrastructure/database/schema.ts`.
  - La tabla pertenece a su contexto. `schema.ts` solo reúne las tablas de todos los contextos para dos cosas: que drizzle-kit genere las migraciones y que `defineRelations` vea el esquema entero. No es la fuente de las tablas, solo las reexporta.
  - Importar de `schema.ts` da acceso a las tablas de todos los contextos y facilita usar la de otro sin darse cuenta.
  - De `src/shared/infrastructure/database/` sí se importa el tipo `Database` (con `import type`), que representa la conexión compartida.
- Si los `../../../` empiezan a molestar, la opción a usar son los **subpath imports de Node** (`#…`, campo `"imports"` de `package.json`), no `paths` de `tsconfig`: TypeScript no reescribe `paths` al compilar y Node no sabría resolverlos sin herramientas extra. Antes de adoptarlos, comprobar que `nest build`, Vitest y el arranque los resuelven.

## Expresiones regulares

Una expresión regular es difícil de leer: `/^[^.]+\.(.+)\.ts$/` no dice para qué sirve. Por eso vive siempre en una constante, y el código usa su nombre: `FILE_SUFFIX.exec(fileName)`.

- **El nombre dice para qué sirve:** `PHONE_NUMBER_SEPARATORS`.
- **Su JSDoc dice qué texto encaja, con un ejemplo,** como hace el de `PHONE_NUMBER_SEPARATORS` en `phone-number.value-object.ts`: quien lee sabe el formato sin leer la expresión. Todas lo llevan, también las que parecen evidentes, como `LINE_BREAK`: lo que es evidente para quien la escribe no lo es para quien la lee.
- **La constante va arriba del fichero, o dentro de la función** cuando se construye con valores del momento, como `new RegExp` con una variable.
- **También en los tests.** Para comprobar un error, mejor `toThrow(new Error('…'))` con el mensaje entero que una expresión regular.

La regla `no-inline-regex` de oxlint comprueba que cada expresión regular está en una constante con un JSDoc justo encima; que el JSDoc diga lo correcto queda para la revisión. Ve los literales de expresión regular y `RegExp`, no las cadenas normales: `text.split(',')` no es una expresión regular.

## Nombres de ficheros

- Cada fichero lleva, antes de `.ts`, un **sufijo que dice qué tipo de pieza contiene**: `<nombre>.<tipo>.ts` (por ejemplo, `court.entity.ts`).
- El sufijo va **siempre en singular**, aunque el fichero contenga varias piezas del mismo tipo (`reservations.relation.ts`).
- Sufijos en uso:

| Sufijo | Contenido |
| --- | --- |
| `.entity.ts` | Entidad o raíz de agregado |
| `.value-object.ts` | Objeto valor |
| `.enum.ts` | Enum de TypeScript |
| `.type.ts` | Definición de tipo, un alias `type` o una interfaz, con su fábrica si la tiene (por ejemplo, los tipos de identificador) |
| `.regex.ts` | Expresión regular compartida |
| `.use-case.ts` | Caso de uso, en `application/use-cases/commands/` o `application/use-cases/queries/` |
| `.table.ts` | Tabla de Drizzle |
| `.db-schema.ts` | Esquema de PostgreSQL del contexto (`pgSchema`) |
| `.relation.ts` | Relaciones de Drizzle del contexto (`defineRelationsPart`) |
| `.mapper.ts` | Traducción entre las filas de una tabla y su entidad, en `infrastructure/persistence/` (ver "Mappers") |
| `.module.ts`, `.controller.ts`, `.service.ts` | Piezas de Nest |
| `.config.ts` | Lectura y validación de configuración |
| `.logger.ts` | Un logger de Nest, como `SafeConsoleLogger` en `shared/infrastructure/logging/` |
| `.error.ts` | Un error esperado, que extiende `DomainError` (ver "Errores") |
| `.filter.ts` | Filtro de excepciones de Nest |
| `.http-status.ts` | El contrato HTTP de un contexto: el status de cada uno de sus errores (ver "Errores") |
| `.schema.ts` | El esquema de validación de la entrada de un endpoint (Zod), en `presentation/http/` |
| `.repository.ts` | Persistencia de un agregado: el puerto en `domain/<agregado>/`, el adaptador en `infrastructure/persistence/` |
| `.gateway.ts` | Acceso a un servicio externo: el puerto en `application/ports/`, el adaptador en `infrastructure/` |
| `.guard.ts` | Una guarda de Nest que decide si una petición llega a su endpoint, en `presentation/http/` |
| `.job.ts` | Una tarea programada (`@Cron` de `@nestjs/schedule`) que llama a un caso de uso, en `presentation/schedule/` |
| `.query.ts` | Una consulta de lectura que no carga ningún agregado: el puerto en `application/ports/`, el adaptador en `infrastructure/persistence/`, o en `infrastructure/` si no lee la base de datos (`EnvironmentGetClubSettingsQuery`) |
| `.mail.ts` | Un email: una clase `Mailable` de `@nestjs/mail` que compone su asunto y su cuerpo, junto al adaptador que lo manda en `infrastructure/` |
| `.store.ts` | Guarda y comprueba valores que no son un agregado, como los tokens de acceso a las reservas: el puerto en `application/ports/`, el adaptador en `infrastructure/persistence/` |
| `.manager.ts` | Transacciones y bloqueos: los puertos en `shared/application`, los adaptadores en `src/shared/infrastructure/database/` (ver "Concurrencia") |
| `.lock-key.ts` | Las claves de bloqueo de un contexto, en `application/` (ver "Concurrencia") |
| `.setup.ts` | Configuración que se aplica a la aplicación Nest al arrancar (`app.setup.ts`, con `configureApp`), compartida por `main.ts` y los tests que arrancan la aplicación |
| `.spec.ts` | Test que no necesita nada externo (dominio, controllers con los casos de uso como mocks), junto al fichero que prueba. `pnpm test:unit` |
| `.int-spec.ts` | Test de integración contra la base de datos de test, junto al fichero que prueba (ver `docs/database.es.md`). `pnpm test:int` |
| `.e2e-spec.ts` | Test de la aplicación entera y la base de datos de test, junto al controller cuyos endpoints llama. `pnpm test:e2e` |
| `.fixtures.ts` | Funciones que crean datos de prueba compartidos por los tests de un contexto, en `<contexto>/testing/` (excluidas del build) |
| `.builder.ts` | Builder de datos de prueba de una entidad, con sus hijas añadidas con métodos `with…` (`buildCourt().withReservation(…)`), en `<contexto>/testing/builders/` (excluidos del build) |

- **El sufijo dice qué necesita un test para ejecutarse, no qué capa prueba**, y todo test vive junto al fichero que prueba. Los tests no se replican en un árbol aparte: una segunda estructura hay que mantenerla al paso de `src/`, y un test que se queda atrás tras mover algo pasa desapercibido. La carpeta `test/` de la raíz solo contiene infraestructura compartida de tests, como `test/integration/` (base de datos de test) y `test/e2e/` (arranque de la aplicación).

- **`.schema.ts` es para los esquemas de validación de la entrada** en `presentation`. Por eso el esquema de base de datos usa `.db-schema.ts`.
- **Un puerto y su adaptador comparten sufijo**, que dice qué tipo de pieza son, nunca si es puerto o adaptador: eso lo dice la carpeta (`domain/` o `application/` para el puerto, `infrastructure/` para el adaptador), y el nombre del adaptador empieza por su tecnología (`court.repository.ts` y `drizzle-court.repository.ts`, `CourtRepository` y `DrizzleCourtRepository`). Los nombres de las clases tampoco llevan `Port` ni `Adapter`; su JSDoc lo dice en lenguaje natural: "Port that defines…" o "Adapter that implements <puerto> with…".
- Un tipo de pieza nuevo se añade a esta tabla, y a las listas de sufijos de `tools/oxlint/architecture.plugin.js`, al aparecer.

### Comprobación automática (oxlint)

Dos reglas propias del plugin JS de oxlint comprueban los nombres, con las listas de sufijos guardadas en `tools/oxlint/architecture.plugin.js`.

- **`architecture/file-suffix`**, solo en `src/`: todo fichero lleva un sufijo conocido. Unos pocos ficheros se permiten por nombre sin él (`main.ts` y las raíces de la base de datos). La carpeta `test/` de la raíz sigue sus propios nombres y no se comprueba.
- **`architecture/injectable-file-suffix`**: un inyectable vive en un fichero con sufijo de inyectable. Las reglas sobre tests unitarios (ver "Estrategia de testing") reconocen un inyectable por el sufijo del fichero del que se importa, así que dependen de esta. `@Catch()` queda fuera: `DomainErrorFilter` se construye con `new`, no se inyecta.
- Sin comprobar: un inyectable registrado con `useFactory`, sin decorador.

## Estrategia de testing

**Cada regla se prueba una vez, en la capa donde vive, con el test más barato que pueda probarla de verdad.**

| Capa | Qué se prueba | Tipo de test | Qué no se prueba ahí |
| --- | --- | --- | --- |
| **domain** | Todas las reglas de negocio: invariantes, transiciones de estado, validación de objetos valor, reglas del agregado | Unitario (`*.spec.ts`), sin mocks | Persistencia y orquestación |
| **application** (casos de uso) | La orquestación: qué se carga, qué pasa cuando algo no existe o ya existe, qué se guarda, transacción y bloqueo | Integración (`*.int-spec.ts`) con repositorios reales | Las reglas del dominio: basta un caso feliz que demuestre que se aplican |
| **infrastructure** (repositorios) | Lo propio de la persistencia: ida y vuelta de todos los campos, filtros de las consultas, upserts | Integración | La lógica de los casos de uso |
| **presentation** (controllers) | El contrato HTTP: validación de la entrada (400), códigos de respuesta y que se llama al caso de uso correcto | Test de controller (`*.spec.ts`) con Nest y supertest, con los casos de uso sustituidos por mocks (`useMocker` con `createMock` de `@golevelup/ts-vitest`), arrancado y cerrado por `useTestController()` (`test/controller/test-controller.ts`) | Las reglas de negocio |

Por qué:

- **Los casos de uso no se prueban con tests unitarios con mocks.** Son finos, porque la lógica vive en el dominio, así que un test con mocks solo comprobaría "llama a `findByUuid` y luego a `save`": la implementación, no el comportamiento, y se rompe con cada refactor. Hay cosas que solo se pueden probar contra una base de datos real, sobre todo la concurrencia: dos reservas simultáneas de la misma franja, de las que solo puede entrar una, que es lo que debe garantizar el bloqueo (ver "Concurrencia"). Estos tests obtienen el caso de uso de su módulo, compilado con el `DatabaseModule` real por `useTestModule()` (`test/integration/test-module.ts`), sin arrancar la aplicación: la capa `application` no puede importar los adaptadores para construirlo a mano.
- **Se descartan los repositorios falsos en memoria** (implementan el puerto en vez de simular llamadas): son menos frágiles que los mocks, pero hay que mantenerlos y no prueban ni la persistencia ni los bloqueos. Con una base de datos de test disponible, no compensan.
- **Los tests del repositorio y del caso de uso no se solapan.** Los dos llegan a la base de datos, así que la frontera se respeta a propósito: el test del repositorio comprueba que los datos se guardan y se leen bien; el del caso de uso, el flujo. Por ejemplo, "una reserva cancelada no se carga" es del repositorio, y "reservar una pista que no existe falla", del caso de uso.
- **Un e2e completo por endpoint** (`*.e2e-spec.ts`), de la petición a la base de datos, con un solo caso feliz. Es el único test que detecta errores de cableado, como un controller o un caso de uso que falta en su módulo, que ni los tests unitarios ni los de integración ven.
- **Los tests de controller comprueban que la validación está conectada, no cada regla de validación**: un cuerpo válido y uno inválido por endpoint. Juntos demuestran que el pipe está activo, que el esquema está asociado y que un cuerpo inválido nunca llega al caso de uso. Un test por regla solo repetiría el esquema, se rompería cada vez que cambia un límite y no detectaría nada que no se vea leyendo el esquema. Un endpoint que valida parámetros de ruta (`@Param('…', { schema })`) lleva un test más, con un valor inválido en la URL: la URL se valida con un mecanismo distinto del esquema del cuerpo, así que los tests del cuerpo no demuestran que también se valide la entrada de la URL. Igual que con el cuerpo, basta un valor inválido, no un test por parámetro.
- **La traducción de errores a HTTP se prueba una sola vez, en el test propio del filtro** (`domain-error.filter.spec.ts`), con errores y una tabla de prueba: un error mapeado responde su status con su `errorCode`, y uno sin mapear responde 500. Ni los tests de controller ni las tablas de los contextos (`*.http-status.ts`) la prueban error a error: solo repetirían la tabla, que se revisa leyéndola. Sin cubrir: que el filtro esté registrado en `configureApp`. Si esa línea desapareciera, los errores de dominio responderían 500 y ningún test lo detectaría.
- **Sin tests propios para mappers ni esquemas de entrada.** Los mappers quedan cubiertos por las idas y vueltas del repositorio; una función de conversión con lógica delicada propia puede tener un test unitario. Los esquemas se prueban a través del endpoint (ver "Entidades y objetos valor").
- **Un error esperado se comprueba por su clase, no por su mensaje**: `toThrow(ReservationOverlapError)`. La clase identifica la regla, y cambiar la redacción de un mensaje no rompe el test. Si el error lleva valores, el error esperado se construye con ellos: `toThrow(new InvalidStatusForExpirationError(status))`. Vitest compara entonces el error entero, mensaje incluido, así que el test también comprueba que el código pasó los valores correctos; el mensaje esperado sale de la misma clase, así que cambiar su redacción sigue sin romper el test. La excepción es una clase con varios mensajes (una por objeto valor o entidad, ver "Errores"): ahí la clase no dice qué regla ha fallado, así que el test comprueba el mensaje.
- **Los tests unitarios de inyectables de Nest obtienen la clase de Nest**, nunca con `new`: `Test.createTestingModule({ providers: [LaClase, { provide: Dependencia, useValue: createMock<Dependencia>() }] }).compile()` y luego `testingModule.get(LaClase)`, en un solo `beforeAll`. Una clase que lee configuración importa `ConfigModule.forRoot({ isGlobal: true })` en vez de construir `ConfigService`. Así el test unitario de cualquier inyectable tiene la misma forma, y Nest construye la clase como lo hace la aplicación, resolviendo sus dependencias por sus tokens. Las clases de dominio, y las que Nest no inyecta (una clase de email, un logger, un filtro de excepciones), se construyen con `new`.
  - **La instancia que se prueba se guarda en `sut`** (*system under test*), para que entre los mocks se vea de un vistazo de qué objeto trata el test.
  - **El testing module no se cierra.** Compilar providers no abre ninguna conexión, servidor ni temporizador, así que `close()` no tiene nada que liberar. Solo cierra lo que arranca algo: la aplicación de un test de controller (`useTestController()`), el test propio del filtro y los tests de integración.
  - **Los mocks de las dependencias se crean una vez**, junto a `sut`, y sus valores de retorno por defecto se fijan en un `beforeEach`. Vitest olvida sus llamadas antes de cada test (`clearMocks`), pero no los valores que un test les hizo devolver.
  - oxlint comprueba los tres primeros (`architecture/unit-test-through-nest`, `architecture/sut-name`, `architecture/no-module-close-in-unit-test`), solo en `*.spec.ts`: los tests de integración construyen algunos adaptadores a mano (ver `docs/database.es.md`). Reconocen un inyectable por el sufijo de su fichero, que `architecture/injectable-file-suffix` garantiza (ver "Nombres de ficheros").
- **Mocks solo en las fronteras que el proyecto no controla**: Stripe, el email y el reloj. El reloj se controla con `vi.useFakeTimers`, que solo mueve `Date`; `Temporal.Now`, que no lo mueve, con `vi.spyOn` sobre la función que llama el código (por ejemplo `vi.spyOn(Temporal.Now, 'plainDateTimeISO')`). Los servicios externos, con adaptadores falsos detrás de sus puertos.
- **Las variables de entorno salen de un solo sitio.** Las tres configs de Vitest pasan `testEnvironmentVariables` (`test/test-environment.ts`) con `env`, así que todos los workers las tienen y ningún test las asigna a mano; ganan a `.env`. Sus valores son inventados, nunca claves reales: ningún test llama a Stripe, pero su adaptador las lee al construirse. Una variable nueva que lea la aplicación se añade ahí.
- La forma resultante es una pirámide: una base ancha de tests de dominio, una franja media de integración y pocos e2e. Es consecuencia de tener casi toda la lógica en el dominio.

## Pendiente de decidir

- Dónde viven las consultas de solo lectura.
- Si los casos de uso implementan una interfaz común.
- Valor de `lock_timeout` (provisionalmente `5s`) y error de dominio cuando se agota (código de PostgreSQL `55P03`; hoy responde 500).
- Cómo modelar el dinero: un objeto valor `Money` (importe entero en la unidad mínima de la moneda, más la moneda) en lugar de números sueltos, y de dónde sale la moneda (fija por club, por pista o por pago). En base de datos, el importe como `integer` en unidades mínimas y la moneda como `char(3)` con el código ISO 4217; nunca coma flotante.
- Si se mantienen los tipos propios para los identificadores (*branded types*) o se usa `string` sin más. Los tipos propios evitan mezclar ids, a cambio de algo de boilerplate; con `string`, esa protección queda en manos del cuidado al escribir el código.
