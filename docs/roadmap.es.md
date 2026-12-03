# Roadmap

Trabajo pendiente, agrupado por prioridad. Cada item resume el análisis que hay detrás y las opciones consideradas, para poder retomarlo sin repetir la discusión.

- **Alta**: bloquea otro trabajo o deja el sistema en un estado incorrecto.
- **Media**: hoy no rompe nada, pero conviene hacerlo antes de que crezca lo que protege.
- **Baja**: mejoras sin urgencia.

Sea cual sea su prioridad, un item marcado con **`[blocks production]`** tiene que estar hecho antes de que la aplicación pase a producción. Para listarlos, busca la etiqueta.

## Alta

### Registrar errores sin datos personales (`toLoggableError`) `[blocks production]`

**Problema.** `ReservationExpirationUseCase` registra cada expiración fallida con el objeto de error entero (`{ ...expiredReservation, error }`). Cuando el error viene de la base de datos, al serializarlo se incluye su `cause`, que puede llevar datos personales. Todos los casos de uso que registren errores se van a encontrar con lo mismo, y hoy cada uno lo resolvería a su manera.

**Qué lleva cada tipo de error.** Dentro del caso de uso de expiración, un error puede venir de:

- **La base de datos** (`findByUuid`, `save`, el bloqueo de `withLock`). Aquí está el riesgo. Según lo verificado en "Verified behaviour" de `docs/database.md`:
  - el `DrizzleQueryError` de primer nivel es seguro: su mensaje lleva el SQL con marcadores y sin valores, su `stack` tampoco los lleva, y `params` está vacío;
  - el error original de PostgreSQL en `error.cause` puede incluir valores: en `message` cuando un tipo no es válido (`invalid input syntax for type integer: "<valor>"`) y en `detail` cuando se viola una restricción única (`Key (email)=(<valor>) already exists.`);
  - guardar una pista también hace *upsert* de sus clientes (nombre, email, teléfono), así que un `save` fallido es justo el caso en que `detail` lleva datos personales.
- **Stripe** (`expireCheckout`). Riesgo bajo: expirar y consultar una sesión no debería devolver datos del cliente. Pero el error del SDK guarda la respuesta original (`raw`) y las cabeceras, y no se ha comprobado qué contienen en todos los casos.
- **El dominio** (`CourtNotFoundError`, `ReservationNotFoundError`, `ReservationOverlapError`…). Seguros: sus mensajes los escribe el proyecto, y `.claude/rules/personal-data.md` prohíbe meter datos personales en ellos.
- **Cualquier otro** (un `TypeError`, por ejemplo). No lleva datos de consultas, pero su contenido no se conoce de antemano.

**Qué basta para depurar.**

- Siempre: los ids de lo que se estaba procesando (en la expiración, `reservationUuid`, `courtUuid` y `checkoutId`) y el nombre del error.
- Base de datos: el mensaje del `DrizzleQueryError` (el SQL sin valores) y, de `cause`, solo `code` (SQLSTATE, por ejemplo `23505`, o `55P03` cuando se agota el `lock_timeout`), `constraint` y `table`.
- Stripe: `type`, `code`, `statusCode` y `requestId`. Con el `requestId` se encuentra la petición completa en el panel de Stripe sin que sus datos pasen por los logs.
- Dominio: nombre y mensaje.
- El `stack` del error de primer nivel, nunca nada de `cause`.

**Propuesta.** Una función compartida, `toLoggableError(error)`, que convierta cualquier error en un objeto seguro para el log, con una rama por cada tipo de error de arriba. Sería el único sitio donde vive la regla de privacidad para los logs, y se probaría con datos inventados para cada rama, incluido un error de PostgreSQL cuyo `detail` lleve un valor que no debe aparecer en la salida. Dónde vive (`shared/`, o `src/database/` para la rama de base de datos) está por decidir.

**Hecho cuando** la función exista con sus tests, se hayan revisado todos los sitios del código que registran un objeto de error entero y usen la función en su lugar, y `.claude/rules/personal-data.md` diga que los errores se registran a través de ella.

### Autorizar a los clientes con el token secreto de la reserva `[blocks production]`

**Problema.** El endpoint de cliente que cancela una reserva (`POST /court/:courtUuid/reservation/:reservationUuid/cancellation`) autoriza solo con el id de la reserva. "Reservation without registration" en `docs/privacy.md` y `.claude/rules/personal-data.md` lo prohíben: cualquiera que conozca o adivine el id de una reserva podría cancelar la de otro y provocar su reembolso. De momento el endpoint sigue adelante sin él, para poder construir y probar el resto del flujo.

**Qué está hecho.** El token secreto que describe `docs/privacy.md` existe, como lo diseña `docs/reservation-access-token.md`: se emite cuando el pago activa la reserva y se manda en el enlace del email de confirmación. `ReservationAccessTokenGuard` lo exige en el endpoint de cliente que cancela una reserva, y responde 404 si falta o no coincide.

**Qué hace falta.** Un transporte de correo de producción, sin el que ningún cliente recibe el token. Todo endpoint de cliente nuevo que lea o cambie una reserva lleva la misma guarda.

**Hecho cuando** el email de confirmación llega a los clientes en producción.

### Autenticar a los administradores y registrar sus acciones `[blocks production]`

**Problema.** Los endpoints de administración (`/admin/court`: crear pistas y cancelar reservas) no están protegidos, así que cualquiera puede llamarlos, y cancelar una reserva provoca un reembolso. "Administrators" en `docs/privacy.md` dice que van protegidos por autenticación y que sus acciones se registran: quién, qué y cuándo, con ids y sin datos personales.

**Qué hace falta.** Un sistema de autenticación para administradores, que no existe y que de momento no se va a construir: quién es administrador, cómo entra (Nest tiene `@nestjs/authentication` y `@nestjs/authorization`, ver `AGENTS.md`) y una guarda en cada endpoint de `/admin`. Después, el registro de sus acciones.

**Separar quién pide de si puede.** La guarda del cliente autentica y autoriza a la vez, porque un token por reserva es las dos cosas. Con administradores, las guardas solo resolverían quién pide (el titular de la reserva X, un administrador del club Y, el administrador de la plataforma) y lo dejarían en la petición; el caso de uso recibiría ese solicitante en lugar del `CancellationRequester` actual y decidiría si puede actuar y con qué plazo. Las reglas de autorización vivirían entonces en la aplicación y se probarían allí, como propone `@nestjs/authorization` con sus políticas.

**Hecho cuando** todo endpoint de `/admin` rechaza una petición sin autenticar, cada acción de administración queda registrada como dice `docs/privacy.md`, y los tests cubren las dos cosas.

### Mostrar las pistas y sus tramos libres

**Problema.** La API no tiene ningún endpoint de lectura. Un cliente no puede listar las pistas (nombre, deporte, precio por tramo, horario) ni ver qué tramos de una pista están libres un día. Para reservar hoy tiene que saber ya el uuid de la pista y adivinar un tramo libre; si se equivoca, solo se entera por el error de solapamiento.

**Qué hace falta.**

- Un endpoint público que liste las pistas con lo que un cliente necesita para elegir una.
- Un endpoint público que devuelva los tramos libres de una pista un día, a partir de su horario de ese día de la semana menos sus reservas activas y pendientes (una reserva pendiente retiene la pista mientras se paga, ver `docs/reservation-flow.md`).
- No exponen datos de clientes ni ids de reservas: solo qué tramos están ocupados.

**Preguntas abiertas.** Si los tramos libres se devuelven uno a uno (media hora) o como rangos libres; si se omiten los tramos ya pasados de hoy; cuántos días hacia delante puede mirar un cliente.

**Hecho cuando** un cliente puede listar las pistas y ver los tramos libres de una un día a través de la API, con sus tests.

### Avisar al cliente de cada cambio en su reserva

**Problema.** El único email es el de confirmación. Al cliente no se le avisa cuando se cancela su reserva (sobre todo si la cancela el club), de cómo acaba su reembolso, ni cuando se agota el plazo de pago y la reserva expira.

**Qué hace falta.** Métodos nuevos en `CustomerNotificationGateway`, cada uno con su mail, enviados desde el caso de uso donde ocurre el cambio:

- reserva cancelada, por el cliente o por el club, con lo que se reembolsa;
- reembolso confirmado y reembolso fallido (`HandleRefundUpdatedUseCase`);
- plazo de pago agotado (`ReservationExpirationUseCase`).

Un recordatorio antes de que empiece la reserva es opcional: necesita un job programado propio.

**Relacionado.** "Mandar los emails con una bandeja de salida transaccional": cada email nuevo tiene la misma decisión sobre cuándo enviarlo que la confirmación.

**Hecho cuando** cada cambio anterior envía su email, los tests de los casos de uso comprueban la llamada al puerto, y `docs/reservation-flow.md` y `docs/refund-flow.md` los describen.

## Media

### Hacer privadas las reservas de la pista

**Problema.** `Court.activeAndPendingReservations` es un `readonly Reservation[]` público. `readonly` solo impide reasignar la propiedad: el código de fuera del agregado todavía puede hacer `push` o `splice` sobre el array, y puede llamar a cualquier método de una reserva (o de su pago) directamente, sin pasar por la pista. Nada en el compilador ni en el lint lo impide; pasar por la raíz es solo una convención.

**Por qué importa.** El agregado es la frontera de consistencia, y solo la raíz ve el conjunto, así que solo la raíz puede hacer cumplir las reglas sobre él (ver "Entities and value objects" en `docs/architecture.md`). Cambiar una reserva directamente hoy no rompe nada, porque sus métodos solo tocan su propio estado. Lo hará cuando haya reglas entre reservas (una lista de espera, límites por cliente) o eventos de dominio emitidos por la raíz: un cambio hecho sobre el hijo se las salta sin avisar. El bloqueo y el guardado ya funcionan por agregado (`court:<uuid>`, se guarda la pista entera), así que las operaciones también deberían entrar por la pista.

**Qué dice la literatura.**

- La guía de microservicios .NET de Microsoft (Order / OrderItem, eShopOnContainers): la colección de hijos es un campo privado expuesto como colección de solo lectura (`IReadOnlyCollection<OrderItem>`), las altas pasan por un método de la raíz (`AddOrderItem`) y `myOrder.OrderItems.Add(...)` está marcado como incorrecto. No impide que el código de fuera llame a los métodos propios de la entidad hija: esa parte la deja a la convención. Verificado en la guía.
- Eric Evans (*Domain-Driven Design*, *DDD Reference*): los objetos de fuera solo pueden guardar referencias a la raíz; la raíz puede pasar referencias a entidades internas solo para usarlas dentro de una misma operación; todas las invariantes del agregado tienen que cumplirse al confirmar un cambio. Citado de memoria, sin comprobarlo en el texto.
- Vaughn Vernon (*Implementing Domain-Driven Design*): relaciona los agregados con la ley de Demeter y con *tell, don't ask*: el cliente pide la operación a la raíz en lugar de navegar hasta sus hijos. Citado de memoria.
- Ninguno exige que las entidades hijas sean inalcanzables. Hasta dónde se puede imponer depende del lenguaje: visibilidad de paquete en Java, `internal` en C#. TypeScript no tiene ninguna de las dos.

**Opciones.**

1. **Colección privada, de solo lectura hacia fuera** (lo que hace la guía de Microsoft). El array pasa a ser un campo privado y la pista lo expone como `ReadonlyArray<Reservation>`. El código de fuera ya no puede añadir ni quitar reservas; todavía puede llamar a `reservation.expire()` sobre un elemento, que sigue siendo una convención. Cambio pequeño: quien lee la propiedad sigue funcionando.
2. **La opción 1 más un tipo de vista de solo lectura.** La pista mantiene `Reservation` internamente y expone sus reservas como una interfaz con sus datos (uuid, horas, estado, cliente, pago) y sin métodos que cambien estado; lo mismo para el pago que contiene. Así `tsc` rechaza `court.reservations[0].expire()`. Coste: los tests que cambian una reserva directamente tienen que pasar por métodos de la pista o construir la reserva ya en el estado que necesitan (por ejemplo, el test del repositorio que cancela una reserva y vuelve a guardar); el mapper tiene que leer a través de la vista o recibir la entidad completa de otra forma.
3. **Una regla de lint** que prohíba llamar a métodos de la reserva fuera de `domain/court/`. Descartada por ahora: difícil de expresar con `no-restricted-syntax` sin información de tipos, y frágil.

**Decisión.** Pendiente.

**Hecho cuando** la regla o convención acordada esté escrita en "Entities and value objects" de `docs/architecture.md` (y su gemelo `.es.md`), sea cual sea la opción elegida, incluida la de dejarlo solo como convención: que los hijos de un agregado solo cambian a través de la raíz, y cómo lo impone el código, si lo impone.

### Guardar datos de prueba con sus pagos en los tests de integración

**Problema.** Desde que `Payment` es un agregado propio, guardar un court ya no guarda los pagos de sus reservas. En producción toda reserva tiene su pago, y algunas consultas cuentan con ello (`DrizzleExpiredReservationsQuery` parte de los pagos, así que no ve una reserva sin pago), así que un test de integración que necesita reservas reales tiene que guardar el court y después un pago por cada reserva, en ese orden por la clave foránea. Esto trae dos problemas:

- **Código duplicado.** `drizzle-expired-reservations.query.int-spec.ts` lo hace con una función local (`saveCourtWithPayments`), y los tests de integración de los casos de uso lo repiten con las suyas (`saveReservationWithPayment` en los del webhook de pago y la cancelación, `saveExpiredReservation` en el de la expiración), igual que el test e2e del webhook de pago, en línea.
- **Un arrange fragmentado.** Los datos de prueba ya no se describen en un solo sitio: el court y sus reservas se construyen con el builder, el court se guarda, y los pagos se construyen y guardan aparte, en un bucle sobre las reservas, de modo que cómo es el pago de cada reserva queda lejos de la reserva a la que pertenece.

**Opciones.**

1. **Un método de guardado en los builders**, por ejemplo `buildCourt().withReservation().saveWithPayments(transactions)`. Es la más cómoda de escribir. Descartada por ahora: los builders los usan también los tests unitarios de dominio, que cargarían Drizzle sin usarlo; la llamada necesita la conexión de todas formas; y `CourtBuilder` crearía y guardaría pagos, que ya no pertenecen a `Court`.
2. **Una función de guardado aparte de los builders**, `saveCourtWithPayments(transactions, court, paymentOptions)`, en un módulo solo para tests de integración (`<contexto>/testing/`, con un sufijo nuevo `.seed.ts`). Guarda a través de los repositorios reales, así que los datos pasan por los mappers igual que en producción. Todas las reservas del court reciben un pago con las mismas opciones.
3. **La opción 2 más opciones de pago por reserva en el builder** (la propuesta). El builder sigue sin tocar la base de datos: `withReservation(opcionesDeReserva, opcionesDePago)` y `buildWithPayments()` devuelven el court y un `Payment` por reserva, ya enlazado por `reservationUuid`, construidos en memoria. Una función de una línea en el módulo `.seed.ts` los guarda, el court primero. Cada reserva puede tener su propio pago, descrito junto a ella como con el antiguo `withPayment`, así que resuelve los dos problemas; la opción 2 solo resuelve la duplicación.

**Decisión.** Pendiente.

**Hecho cuando** la función elegida existe, los tests de integración que necesitan reservas con pago la usan, y el sufijo `.seed.ts` (si se adopta) tiene su fila en "File names" de `docs/architecture.md` (y su gemelo `.es.md`).

### Guardar los eventos que recibimos de la pasarela de pago

**Problema.** Los eventos de Stripe traen mucho más de lo que modelamos: el `failure_reason` y el `failure_balance_transaction` del Refund, el número de referencia para rastrear un reembolso, etc. Hoy solo se guarda lo que decide la acción, y solo como el estado del pago. Cuando algo sale mal (un reembolso que falla semanas después, eventos que llegan tarde, desordenados o repetidos) no queda constancia de lo que llegó, y la API de eventos de Stripe solo guarda los últimos 30 días. Con los webhooks de reembolso, además, Stripe puede reintentar el mismo evento y no debe aplicarse dos veces.

**Propuesta.** Una tabla con una fila por evento recibido, sea del tipo que sea y se procese o no:

- `event_id`, único: sirve también para no procesar dos veces el mismo evento.
- `type`, y el `created` de Stripe junto a nuestro `received_at`, porque no siempre coinciden.
- `reservation_uuid` y `payment_uuid`, opcionales los dos: un evento que no encontramos (un reembolso hecho a mano en el Dashboard, un `bookingId` que no es válido) también queda registrado, y es el que más interesa revisar.
- `payload`: el evento entero tal como llegó, para no tener que parsear nada al guardarlo y poder leer más adelante campos que hoy no modelamos.
- `result`: qué hicimos con él (aplicado, ignorado, no encontrado, fallido).

Se guarda en la misma transacción que los cambios que provoca el evento, así que el registro siempre cuadra con el estado.

**Qué cambia en `docs/privacy.md`.** El payload de `checkout.session.completed` trae el nombre, el email, el teléfono y a veces la dirección del cliente (`customer_details`). Guardarlo está permitido, pero va contra dos decisiones de ese documento, que habría que cambiar: que los datos personales vivan solo en la entidad cliente ("Where personal data lives") y que solo se guarden los campos de su tabla ("Rules for the code", minimización). Para que siga bien:

- **Borrado**: cuando un cliente pide que se borren sus datos, los payloads de sus eventos también se anonimizan o se borran. Se encuentran por `reservation_uuid`.
- **Conservación**: cuánto tiempo se guardan los eventos, a decidir junto con el plazo de conservación de las reservas (todavía pendiente en `docs/privacy.md`).
- **Logs**: sin cambios. El payload se guarda, nunca se registra en los logs.

**Relación con `docs/refund-flow.md`.** Cubre la parte de la decisión pendiente sobre registrar los cambios de estado del pago que viene de los eventos, y el `event.id` para no procesar dos veces un evento. Los cambios que hacen nuestros propios casos de uso (el `REFUND_REQUESTED` de la cancelación) no son eventos y quedan fuera.

**Decisión.** Pendiente. Se hace con los webhooks de reembolso, que es cuando la deduplicación empieza a hacer falta.

**Hecho cuando** la tabla y su migración existen, el webhook guarda cada evento que recibe con su resultado, un evento repetido no se aplica dos veces, y `docs/privacy.md` (y su gemelo `.es.md`) recoge los payloads como un sitio con datos personales, con su borrado y su conservación.

### Permitir al club reservar una pista sin pago

**Objetivo.** Que el club pueda ocupar una pista para sí mismo (mantenimiento, clases, torneos) o para alguien que paga en el mostrador, desde la administración y sin pasar por Stripe.

**Qué hace falta.** Un endpoint de `/admin` que cree una reserva sin pago, activa desde el principio, y un asunto opcional en la reserva que diga para qué es. Sigue las mismas reglas de horario y de solapamiento que cualquier reserva.

**Preguntas abiertas.**

- Si una reserva del club tiene cliente: hoy toda reserva tiene uno.
- El asunto es texto libre, así que puede acabar guardando datos personales (un nombre, un teléfono). Hay que justificarlo en `docs/privacy.md` antes de añadirlo, como exige `.claude/rules/personal-data.md`.
- Cómo la cancela el club: sin reembolso y sin el plazo del cliente.

**Hecho cuando** el club puede reservar un tramo sin pago, con o sin asunto, la reserva bloquea el tramo como cualquier otra, y los tests lo cubren.

### Gestionar las pistas

**Problema.** Una pista solo se puede crear. El club no puede cambiar su precio por tramo ni su horario, ni dejarla fuera de servicio.

**Qué hace falta.** Endpoints de `/admin` para editar el precio y el horario de una pista, y para desactivarla (deja de aceptar reservas) o borrarla.

**Preguntas abiertas.**

- Si un precio nuevo se aplica solo a las reservas nuevas. Una reserva pendiente ya tiene el importe de su pago.
- Qué pasa con las reservas existentes que quedan fuera de un horario nuevo.
- Desactivar o borrar: una pista con reservas, pasadas o futuras, probablemente no se pueda borrar sin perder su historial.

**Hecho cuando** el club puede editar el precio y el horario de una pista y dejarla fuera de servicio, las respuestas a las preguntas anteriores están escritas, y los tests lo cubren.

## Baja

### Admitir códigos de descuento

**Objetivo.** Que el cliente pueda pagar menos con un código de descuento, por ejemplo una promoción o un vale del club.

**Decisión: los descuentos viven en Stripe.** Los cupones y códigos promocionales se crean y se gestionan en Stripe, no se modelan en nuestro dominio. Por qué:

- Checkout ya los admite, con los límites que si no tendríamos que construir: porcentaje o importe fijo, número total de usos, fechas de validez, importe mínimo.
- Las facturas las emite el software de facturación a partir de los datos de Stripe, no de nuestras reservas (ver "Impuestos y facturación" en `docs/payments.md`), así que un descuento aplicado en Stripe llega a la factura sin trabajo por nuestra parte.
- Coste aceptado: más dependencia de Stripe (vendor lock-in), y solo se pueden expresar las restricciones que ofrece Stripe. Una regla como "solo entre semana por la mañana" no se podría.

**Cómo funciona en Stripe** (comprobado en "Add discounts", `/payments/checkout/discounts`):

- **Coupon**: el descuento en sí, `percent_off` o `amount_off` (con `currency`), con `max_redemptions` (usos entre todos los clientes), `redeem_by` (última fecha para aplicarlo) y `applies_to` (productos a los que se aplica), todos opcionales. `duration` solo se aplica a suscripciones.
- **Promotion code**: el código que escribe el cliente (por ejemplo `VERANO10`), que apunta a un coupon; varios códigos pueden apuntar al mismo coupon. Añade sus propias restricciones: un cliente, solo la primera compra, importe mínimo, fecha de caducidad (`expires_at`, no posterior a la del coupon). No distingue mayúsculas, y dos códigos activos válidos para cualquier cliente no pueden tener el mismo texto. Se desactiva con `active: false`.
- Los dos se pueden crear en el Dashboard (Productos → Cupones) o por la API.
- En una Checkout Session, o aplicamos nosotros un descuento al crearla (`discounts: [{ coupon }]` o `[{ promotion_code }]`), o el cliente escribe un código en la página de Stripe (`allow_promotion_codes: true`). Lo segundo es lo que implica esta decisión: el descuento solo se conoce cuando se completa el pago.

**Qué cambia en nuestro sistema.**

- **El importe cobrado se lee del webhook de pago.** Al hacer la reserva conocemos el precio; lo cobrado solo se conoce en `checkout.session.completed` (`session.amount_total`). El pago guarda los dos: el precio al reservar (`amount`) y un `amountCharged` nuevo, que se asigna al completarse el pago. Lo reembolsable es el importe cobrado (ver `docs/refund-flow.md`).
- **Qué descuento se usó** se guarda con el pago, leído del mismo evento.
- **Sin caso especial para un precio de 0 en el caso de uso de reservar.** Se valoró no llamar a Stripe cuando el importe es 0 y confirmar la reserva al momento, y se descartó: con los descuentos en Stripe, un total de 0 solo se conoce después de que el cliente escriba el código, así que toda reserva pasa por Checkout. Checkout acepta pedidos de 0 ("No-cost orders", `/payments/checkout/no-cost-orders`): no pide método de pago y no crea PaymentIntent.

**Comprobado en el sandbox** (2026-11-25): una sesión de 15 € con nuestro tipo de IVA y un cupón del 100 %, completada en la página de Stripe, y después leídos la sesión y su evento `checkout.session.completed`. Los dos traen los mismos valores:

- **Un total de 0 llega como `paid`.** `status: "complete"`, `payment_status: "paid"` (no `no_payment_required`) y `payment_intent: null`. El adaptador de Stripe lo acepta, y la reserva se activa con `gatewayPaymentId` a null. El reembolso de un pago así no debe llamar a Stripe.
- **Dónde trae la sesión el descuento.** `amount_subtotal` (1500, antes del descuento), `amount_total` (0, lo cobrado), `total_details.amount_discount` (1500) y `discounts` (`[{ coupon: "<id>", promotion_code: null }]`). No hay que expandir nada, ni en la sesión ni en el evento.
- **No se creó ningún Customer** (`customer: null`), aunque "No-cost orders" dice que se crea uno cuando no se indica `customer`.

**Pendiente de comprobar en el sandbox.**

- **El IVA con un descuento parcial.** Con un cupón del 100 % el impuesto fue 0 (`total_details.amount_tax: 0`, y la página mostraba el IVA del 21 % incluido a 0,00 €), lo que encaja con un desglose sobre el total rebajado pero no lo demuestra. Por confirmar con, por ejemplo, un cupón del 20 %.
- **Un código que deja el total entre 0 y 0,50 €.** El cobro mínimo de Stripe en euros es 0,50 € (`/currencies`, "Minimum and maximum charge amounts"; por debajo la API responde `amount_too_small`). No se sabe si Stripe no deja aplicar un código así o si falla al pagar.

**Relacionado, aunque no lo causan los descuentos.** Una pista cuyo precio por tramo dé un total entre 0 y 0,50 € no se puede pagar nunca: lo más probable es que crear la sesión falle con `amount_too_small` (sin comprobar), y el cliente ve "inténtalo de nuevo" (paso 2 en `docs/reservation-flow.md`). Por decidir: rechazar esos precios al configurar la pista, o responder con un error claro.

**Preguntas abiertas.**

- **Los códigos por cliente o de primera compra** necesitan un objeto Customer en Stripe con los datos del cliente. Hoy no se crea ninguno. Si se quieren, hay que justificarlo antes en `docs/privacy.md`. "No-cost orders" dice que un pedido de 0 crea un Customer automáticamente, pero la comprobación en el sandbox de arriba no creó ninguno.
- **`applies_to`** limita un coupon a ids de producto, pero cada sesión crea su producto en línea (`price_data.product_data`), lo más probable que uno nuevo cada vez (sin comprobar). Limitar cupones a pistas necesitaría productos fijos en Stripe.
- **Quién crea los códigos.** Desde el Dashboard, el personal del club, sin código nuestro. Por la API, la clave restringida necesita permiso sobre Coupons y Promotion Codes, que hoy no tiene (ver "Clave restringida `court-booking-local`" en `docs/payments.md`).

**Hecho cuando** estén resueltas las comprobaciones en el sandbox de arriba, el checkout ofrezca códigos promocionales, el pago guarde el importe cobrado y el descuento usado desde el webhook de pago, las sesiones con total 0 activen su reserva, y `docs/payments.md` y `docs/reservation-flow.md` lo describan.

### Revisar que los nombres de los tests digan con claridad qué se prueba

**Problema.** Algunos nombres de test describen algo distinto de lo que prepara el test. En `court.entity.spec.ts`, dos tests se llamaban *should reject a reservation that is not active or pending in the court*: el nombre habla de estados, pero el test pasa un uuid que la pista no tiene. La redacción venía de cómo carga las reservas el repositorio, no del test. Junto al test de la reserva que rechaza los estados que no pueden expirar, parecía que los dos probaban lo mismo. Los dos se han renombrado; el resto de los tests no se ha revisado.

**Criterio.** El nombre dice qué entra (el estado o la entrada que prepara el test) y qué sale (el resultado esperado o el error concreto). No describe cómo se cargan los datos ni otros detalles que el test no prepara.

**Hecho cuando** se hayan revisado todos los nombres de test de `src/` (`*.spec.ts`, `*.int-spec.ts`, `*.e2e-spec.ts`) con este criterio y se hayan renombrado los que confunden. Está por decidir si el criterio se escribe además como regla (en "Testing strategy" de `docs/architecture.md` o en `.claude/rules/`).

### Sustituir los códigos de estado HTTP escritos a mano por `HttpStatus`

**Problema.** Los controllers escriben los códigos de estado como números: `@HttpCode(201)` en `admin-court.controller.ts` y `court.controller.ts`, `@HttpCode(200)` en `stripe-webhook.controller.ts`. Un número no dice qué significa, y `reservations.http-status.ts` ya usa las constantes con nombre, así que hoy conviven dos estilos.

**Propuesta.** Usar el enum `HttpStatus` de `@nestjs/common`, que ya está instalado y en uso (`HttpStatus.OK`, `HttpStatus.CREATED`…). No hace falta ningún paquete nuevo. Nest responde 201 por defecto en los `POST`, así que en los endpoints `POST` también se podría quitar `@HttpCode(201)` en lugar de reescribirlo.

**Decisiones.**

- **Los tests entran en el cambio.** Hoy 7 ficheros de test comprueban los estados como números (`.expect(201)`, `.expect(400)`…); pasan a `.expect(HttpStatus.CREATED)`, `.expect(HttpStatus.BAD_REQUEST)`…
- **Los nombres de los tests tampoco llevan el número.** *should answer 400…* nombra el estado a través del enum. Detalle a resolver al hacerlo: `HttpStatus` es un enum numérico, así que `` `${HttpStatus.BAD_REQUEST}` `` se lee bien en el código, pero en la salida de los tests sigue apareciendo `400`. Para que salga `BAD_REQUEST`, hay que usar el mapeo inverso, `` `${HttpStatus[HttpStatus.BAD_REQUEST]}` ``, o escribir el nombre en el texto.
- **Una regla de lint impide que el estilo vuelva**: rechaza un número literal en `@HttpCode(…)` y en el `.expect(…)` de los tests. No se ha verificado si oxlint 1.93 admite `no-restricted-syntax`, que es lo que sugería este item al principio: no se usa en ningún sitio de `.oxlintrc.json`. El proyecto ya tiene su propio plugin de oxlint (`tools/oxlint/architecture.plugin.js`, con la regla `value-object-extends-base`), así que la regla puede ir ahí.

**Hecho cuando** ningún controller de `src/` pase un número literal a `@HttpCode`, ningún test compruebe un estado ni lo nombre por su número, y la regla de lint rechace las dos cosas, con un fichero de prueba que lo demuestre.

### Admitir reembolsos parciales

**Objetivo.** Devolver solo parte de lo cobrado, por ejemplo con una política de cancelación que se quede con una comisión, o cuando el club devuelve parte de una reserva que no pudo dar completa. Hoy todo reembolso es total, y si debe serlo es una decisión pendiente en `docs/refund-flow.md` y `docs/payments.md`.

**Cómo funciona en Stripe** (comprobado en "Create a refund", `/api/refunds/create`, y "Refund and cancel payments", `/refunds`): `refunds.create` acepta un `amount` opcional, en céntimos, hasta lo que queda sin reembolsar. Un pago puede tener varios reembolsos parciales, y cada uno tiene su propio objeto Refund, su estado y sus eventos. El Dashboard también permite al club hacer un reembolso parcial a mano.

**Qué cambia en nuestro sistema.**

- **Hoy el pago guarda un solo reembolso**: un `gatewayRefundId`, y sus estados (`REFUND_REQUESTED`, `REFUND_CONFIRMED`, `REFUND_FAILED`) describen ese único reembolso. Varios reembolsos necesitarían su propia entidad dentro del pago, cada uno con su id, su importe y su estado, y el estado del pago saldría de ellos (reembolsado en parte o del todo).
- **La clave de idempotencia** de `createRefund` es `refund-<paymentUuid>`, así que un segundo reembolso del mismo pago devolvería el primero. Haría falta una clave por reembolso.
- **El webhook de reembolso** hoy ignora, con un aviso, un reembolso distinto del que tiene el pago (ver "Decisiones" en `docs/refund-flow.md`). Tendría que registrarlo.
- **Cuánto se devuelve** depende de la política de cancelación y de lo que se cobró de verdad, que un descuento puede dejar por debajo del precio (ver "Admitir códigos de descuento").

**Decisión.** Pendiente: antes, la política de cancelación.

**Hecho cuando** una cancelación puede devolver parte de lo cobrado, un pago puede tener varios reembolsos con su propio estado, el webhook de reembolso registra los reembolsos hechos en el Dashboard sea cual sea su importe, y `docs/refund-flow.md` (y su gemelo `.es.md`) lo describe.

### Modelar el club, para varios clubs

**Objetivo.** Que la plataforma dé servicio a varios clubs, cada uno con su configuración. Hoy hay un único club implícito: su configuración son constantes y variables de entorno repartidas por el código.

**Qué pasa a ser configuración del club** (hoy, y dónde):

- Zona horaria: `LOCAL_TIME_ZONE`, que lee `CancelReservationUseCase` (con TODO).
- Moneda: `CURRENCY` en `StripePaymentGateway` y otra vez en `ReservationConfirmedMail` (con TODO solo en el email).
- Plazos de cancelación según quién cancela: `DEADLINE_IN_HOURS_BY_REQUESTER` en `CancelReservationUseCase` (con TODO).
- Remitente de los emails: la constante de `src/email/email.module.ts` (con TODO).
- Quizá su propia cuenta de Stripe, si cada club cobra lo suyo (Stripe Connect; ver "Who sells" en `docs/payments.md`). Un tema en sí mismo.

**Diseño propuesto.**

- **`Club` es un agregado propio**, con su repositorio, como `Payment`. Sus reglas son las de su configuración: una zona horaria válida, horas de plazo enteras y no negativas, una moneda soportada.
- **Los demás agregados lo referencian por id, no lo contienen**: `Court` lleva un `clubUuid`, y también los administradores de club (ver "Autenticar a los administradores y registrar sus acciones"). El club no contiene sus pistas: una reserva en cualquier pista bloquearía el club entero y cargaría todas sus pistas.
- **Los casos de uso de reservas lo leen, no lo cambian**: leen la configuración del club (zona horaria, horas de plazo, moneda) antes de llamar al dominio, sin tomar el lock del club. Puede bastar una consulta de solo lectura (un `.query.ts`) en lugar de cargar el agregado.
- **Lo que se aplicó se copia, no se vuelve a consultar después**: cambiar la configuración del club no debe reescribir el pasado. El pago ya guarda su importe; guardaría también su moneda, tomada del club al crear el pago, y el email y el reembolso la leerían del pago.

**Decisión.** Pendiente: si el club vive en el contexto de reservas o en un contexto propio de gestión de clubs que publica su configuración a reservas. Dentro de reservas es lo más simple para empezar.

**Hecho cuando** existen los clubs con su configuración, las pistas y los administradores de club pertenecen a uno, cada constante y variable de la lista se lee del club (o del pago, en el caso de la moneda) y sus TODO han desaparecido, y `docs/architecture.md` (y su gemelo `.es.md`) describe el agregado del club.

### Mandar los emails con una bandeja de salida transaccional

**Problema.** El email de confirmación se manda después de confirmar la transacción y antes de que responda el webhook de pago (ver el paso 4 en `docs/reservation-flow.md`). Si el proceso muere entre las dos cosas, la reserva queda confirmada pero el email nunca se manda; si el envío falla tras los reintentos de `@nestjs/mail`, solo queda en el log. Las dos cosas son raras, y de momento un email perdido se resuelve a mano.

**Propuesta.** `@nestjs/outbox`, que `@nestjs/mail` documenta como la forma de mandar después de confirmar: el caso de uso añade un mensaje a una tabla de bandeja de salida en la misma transacción (`outbox.add(tx, …)`), un proceso aparte lo manda desde un manejador `@OnOutboxMessage` con los reintentos del mailer desactivados, y los fallos definitivos van a una tabla de mensajes muertos. Los casos de uso no cambiarían, solo el adaptador de `CustomerNotificationGateway`; la llamada pasaría a estar dentro de la transacción.

**Coste.** Sus propias tablas y migraciones, un proceso de reenvío funcionando, una tabla de mensajes muertos que alguien tiene que vigilar, que `withLock` pase la transacción en curso a su función, y un paquete joven (ver "Alternatives considered" en `docs/refund-flow.md`).

**Decisión.** Pendiente: compensa cuando haya varios efectos que no deben perderse (más emails, avisos al club) o cuando empiecen a perderse emails.

**Hecho cuando** los emails se mandan desde la bandeja de salida, un fallo se reintenta y después queda como mensaje muerto, y `docs/reservation-flow.md` (y su gemelo `.es.md`) lo describe.
