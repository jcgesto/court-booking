# Flujo de reserva

Cómo se hace y se paga una reserva: cuánto tiempo se retiene la pista, cómo se cobra el pago y qué ve el cliente. Los requisitos de pago, los impuestos y el setup de Stripe están en `docs/payments.md`. Los bloqueos y las transacciones, en `docs/architecture.md`, sección "Concurrency".

## Resumen

1. El cliente pide una franja. La pista se le retiene **10 minutos** con una reserva pendiente.
2. Se le manda a la página de pago de Stripe. El sistema guarda el id de esa página (la Checkout Session).
3. Si el cliente paga a tiempo, Stripe avisa al sistema por webhook y la reserva pasa a activa.
4. Si antes termina la retención, un job programado **expira la Checkout Session** en Stripe, de modo que el cliente ya no puede pagar, y después marca la reserva como caducada. La pista vuelve a quedar libre.
5. La página de vuelta no da el pago por hecho: muestra el estado real de la reserva.

## Retención de la pista

- La pista se retiene **10 minutos** (`EXPIRATION_TIME_IN_MINUTES` en `Reservation`). La retención es corta a propósito: una pista no debe quedar bloqueada mucho tiempo por alguien que no paga.
- Stripe no permite una página de pago que dure tan poco: el `expires_at` de una Checkout Session tiene que estar **entre 30 minutos y 24 horas después de crear la sesión**. Por eso la retención no se aplica con `expires_at`, sino **expirando la sesión desde nuestro lado** cuando termina la retención. Stripe describe este enfoque en "Manage limited inventory" (`/payments/checkout/managing-limited-inventory`).
- Aun así, la sesión se crea con `expires_at` **31 minutos** después de su creación, como red de seguridad: si el job deja de funcionar, nadie puede pagar pasado ese tiempo. El minuto de más cubre el tiempo entre calcular el valor y que Stripe cree la sesión.
- La retención dura 10 minutos más, como mucho, el intervalo entre dos ejecuciones del job. Un pago hecho en ese margen se acepta.

## Por qué Stripe decide la carrera

- Stripe solo expira una sesión cuyo estado es `open`, que significa que el procesamiento del pago no ha empezado. En cuanto el cliente envía el pago, la sesión deja de estar `open` y Stripe se niega a expirarla.
- Así, entre "el cliente paga" y "el job expira la sesión", Stripe decide qué pasó primero, y el sistema solo lo refleja. El job **siempre expira la sesión en Stripe antes de marcar la reserva como caducada**. Nunca hay una reserva `EXPIRED` con su pago cobrado.
- Lo mismo vale para cualquier otra cosa que saque una reserva `PENDING` de `PENDING` (por ejemplo, una cancelación): primero tiene que expirar la sesión.

## Pasos

### 1. Reservar la pista

El caso de uso de reservar valida la petición y, con el bloqueo de la pista (ver "Concurrency"):

- crea la reserva como `PENDING`, con su pago como `REGISTERED` y el importe calculado a partir de los tramos, contados con la duración de tramo del club;
- guarda la pista y suelta el bloqueo.

### 2. Iniciar el pago

Después del commit, nunca con el bloqueo puesto:

- Se crea la Checkout Session de Stripe con `expires_at` a 31 minutos y el uuid de la reserva como `client_reference_id` y como `bookingId` en la `metadata` de la sesión. Es el único valor que va en la `metadata` (ver `docs/privacy.md`).
- **Solo se ofrecen métodos de pago que se confirman al momento.** La sesión excluye, con `excluded_payment_method_types`, los métodos cuyo pago se confirma horas o días después: adeudos bancarios (SEPA y otros), transferencias bancarias (`customer_balance`) y vales, según los agrupa la página de métodos de pago de Stripe. La pista se retiene 10 minutos, no días. La lista está en `DELAYED_PAYMENT_METHOD_TYPES`, en el adaptador de Stripe; el resto de métodos se gestionan en el Dashboard de Stripe. Es una lista de exclusiones: un método diferido nuevo que se active en el Dashboard no queda excluido hasta que se añada ahí.
- Se guarda el id de la sesión con el pago.
- Solo entonces se devuelve al cliente la URL de la página de pago de la sesión, a la que se le redirige. Un cliente nunca puede pagar una sesión cuyo id el sistema no tenga, así que el job siempre puede expirarla.
- **Si Stripe falla, o falla guardar el id de la sesión**, el cliente ve "no hemos podido iniciar el pago, inténtalo de nuevo" y nunca recibe la URL. La reserva se queda `PENDING` hasta que termine su retención. Si la sesión llegó a crearse, nadie tiene su URL y Stripe la expira a los 31 minutos.

### 3. El cliente paga

En la página de Stripe. El pago se cobra directamente; no hay autorización y captura por separado.

### 4. Stripe avisa del pago (webhook)

El webhook comprueba que el aviso viene de Stripe y procesa `checkout.session.completed`. Busca la reserva por su `bookingId` y, con el bloqueo de la pista:

- **La reserva está `PENDING`.** Pasa a `ACTIVE` y el pago a `COMPLETED`, y se guardan. El pago guarda el `payment_intent` de la sesión como `gatewayPaymentId`, contra el que se hacen los reembolsos (ver `docs/refund-flow.md`). Es null si la sesión no tiene ninguno (un total de 0 no crea PaymentIntent). En la misma transacción se emite el token de acceso a la reserva, y cuando la transacción se confirma, y antes de que el webhook responda, se manda el email de confirmación con el enlace para gestionar la reserva (ver `docs/reservation-access-token.md`). Si el email no se puede mandar, se registra con el id de la reserva y el webhook responde 200 igualmente: la reserva está pagada y sigue activa.
- **La reserva ya está `ACTIVE` o `COMPLETED`** (un aviso repetido: una reserva `COMPLETED` estuvo antes `ACTIVE`, así que su pago ya se aplicó). No cambia nada: no se emite un token nuevo ni se manda un email.
- **Cualquier otro caso** (la reserva está `EXPIRED` o `CANCELED`, o no existe) no debería ocurrir, porque el job expira la sesión antes de que la reserva salga de `PENDING`. Se registra como error, solo con los ids, el webhook responde 200 para que Stripe no reintente un aviso que nunca va a funcionar, y se resuelve a mano. No hay reembolso automático.

La reserva solo se confirma cuando el `payment_status` de la sesión es `paid`. Con métodos de pago asíncronos, una sesión puede estar `complete` sin que el dinero haya llegado todavía; se excluyen al crear la sesión (paso 2), así que no se procesan `checkout.session.async_payment_succeeded` ni `checkout.session.async_payment_failed`.

El resto de avisos se aceptan y se ignoran. Si falla el guardado, el webhook no responde con un 2xx, así que Stripe vuelve a mandar el aviso más tarde.

### 5. Termina la retención (job programado)

Un job programado se ejecuta cada minuto en una sola instancia. Para cada reserva `PENDING` cuyo `expiresAt` ya ha pasado:

- **No tiene id de sesión** (falló el paso 2): la reserva pasa a `EXPIRED`. Su cliente nunca recibió una página de pago.
- **Tiene id de sesión:** el job pide a Stripe que expire la sesión.
  - **Stripe la expira:** la reserva pasa a `EXPIRED` y la pista queda libre.
  - **Stripe se niega:** la sesión ya no está `open`. Stripe no documenta el código de error de este caso, así que el job consulta la sesión y actúa según su `status`, que sí está documentado:
    - `expired`: la reserva pasa a `EXPIRED`. Esto cubre también una ejecución anterior que expiró la sesión pero no llegó a guardar.
    - `complete`: el cliente pagó a tiempo. La reserva se deja `PENDING` para que la confirme el webhook.

La llamada a Stripe se hace sin el bloqueo de la pista, para que una petición HTTP nunca bloquee las reservas nuevas de esa pista. Después, con el bloqueo, el job recarga la pista y marca la reserva `EXPIRED`, junto con su pago, solo si sigue `PENDING`. Si ya no lo está (el webhook la confirmó entre medias), el dominio rechaza el cambio y el job registra el error solo con los ids. Cada reserva se procesa por separado: un fallo se registra y el job sigue con la siguiente; la siguiente pasada la vuelve a coger si sigue `PENDING`.

### 6. El cliente vuelve

- La página de vuelta es del frontend propio de la plataforma, en `{FRONTEND_BASE_URL}/reservation/{reservationUuid}/success`: `ReserveCourtUseCase` lee la URL del frontend de la configuración del club (`GetClubSettingsQuery`, que hoy la saca de la variable de entorno `FRONTEND_BASE_URL`, ver `.env.example`) y pasa esa URL a Stripe como `success_url` del checkout. **No da por confirmada** la reserva: pregunta al backend por su estado hasta que el webhook lo haya resuelto, cosa que suele tardar unos segundos.
  - **Confirmada:** "Tu reserva está confirmada."
  - **Caducada:** "Tu reserva caducó antes de que llegara el pago. No se te ha cobrado. Vuelve a hacer la reserva."
  - **Tarda más de lo normal:** "Te avisaremos por email."
- Un cliente que siga en la página de Stripe cuando la sesión ya ha expirado ve el mensaje de Stripe de que la sesión ha caducado, y no puede pagar.
- El estado se consulta con el token secreto de la reserva, nunca solo con su id (ver `docs/privacy.md`).
- Las páginas concretas y sus URLs se definirán con el frontend.

## Reserva en el club

El club puede reservar una pista para un cliente que paga en el club, sin pasar por Stripe: `POST /admin/court/:courtUuid/reservation` (`ReserveCourtAtDeskUseCase`). Recibe el cliente (nombre, email, teléfono), el rango y, opcionalmente, `amountInCents`, lo que el cliente pagó en el club. Si se omite, se usa el precio de la pista (franjas, contadas con la duración de tramo del club, × coste por franja); 0 es válido y significa gratis; un importe negativo se rechaza con 400 (`NegativeAmountError`), igual que `null`, un string o un decimal. Responde `201` con `{ "reservationUuid": "…" }`, para que el club pueda cancelarla después.

- **Las mismas reglas que cualquier reserva:** que las horas sean coherentes con la duración de tramo del club (409), el horario de apertura y los solapes los comprueba `Court.reserveCourt`, bajo el lock de la pista, y la reserva bloquea la franja como cualquier otra.
- **Sin retención y sin Stripe.** La reserva se crea `ACTIVE` sin `expiresAt` (`PaymentChannel.DESK`), y su pago `COMPLETED` con el importe y sin id de checkout, de pago ni de reembolso. Nunca se llama a la pasarela de pago. La reserva no guarda el canal; el pago sí (`payment.channel`).
- **La misma confirmación que una reserva online:** el token de acceso y el email (ver "6. El cliente vuelve"), enviado después del lock. El email muestra el importe pagado en el club y dice que los reembolsos se gestionan en el club. Si falla el envío, se registra en el log y la reserva no falla.
- **Cancelación:** las mismas reglas (las 24 horas del cliente, ninguna para el club), pero solo cancela la reserva; ver "Cancelar una reserva" en `docs/refund-flow.es.md`.

## Estados

Modelo objetivo. El código todavía no tiene todos estos estados.

### Reserva

| Estado | Significado |
| --- | --- |
| `PENDING` | La pista está retenida y el pago aún no se ha resuelto |
| `ACTIVE` | El pago se ha aceptado: la reserva está confirmada |
| `EXPIRED` | La retención terminó y la sesión de pago se expiró antes de que el cliente pagara; la pista queda libre |
| `CANCELED` | Cancelada por el cliente o por el club |
| `COMPLETED` | La franja reservada ya se ha jugado |

Una reserva hecha en el club empieza `ACTIVE`, sin pasar por `PENDING`. Transiciones: `PENDING` → `ACTIVE`, `EXPIRED` o `CANCELED`; `ACTIVE` → `COMPLETED` o `CANCELED`.

### Pago

| Estado | Significado |
| --- | --- |
| `REGISTERED` | Creado con la reserva; el cliente aún no ha pagado |
| `COMPLETED` | El importe se ha cobrado |
| `EXPIRED` | Su reserva caducó antes de que el cliente pagara; no se movió dinero |
| `REFUND_REQUESTED` | Stripe ha aceptado el reembolso y todavía no lo ha enviado |
| `REFUND_CONFIRMED` | Stripe ha enviado el reembolso (`succeeded`); aún puede fallar después |
| `REFUND_FAILED` | El reembolso ha fallado; hay que devolver el dinero al cliente a mano |

Un pago hecho en el club empieza `COMPLETED`. Transiciones: `REGISTERED` → `COMPLETED` o `EXPIRED`; `COMPLETED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED` o `REFUND_FAILED` (cuando Stripe responde `succeeded` de inmediato, el pago pasa por `REFUND_REQUESTED` y `REFUND_CONFIRMED` en el mismo guardado); `REFUND_CONFIRMED` → `REFUND_FAILED`. Cuando una reserva caduca, su pago caduca con ella. Cómo llega una cancelación a estos estados está en "Cancelar una reserva" en `docs/refund-flow.md`.

### Diferencias con el código actual

- El job programado se ejecuta en todas las instancias de la aplicación: todavía nada hace que se ejecute en una sola. `waitForCompletion` solo evita que una pasada se solape con la anterior dentro de la misma instancia. Que dos instancias lo ejecuten a la vez es seguro, porque cada reserva solo se expira si sigue `PENDING`, pero se hace el trabajo dos veces.

## Decisiones pendientes

- Si se procesa también `checkout.session.expired`, o solo el job marca las reservas como `EXPIRED`.
- Si los eventos repetidos del webhook se descartan también por su `event.id` (ver el [issue #10](https://github.com/jcgesto/court-booking/issues/10), "Store the payment gateway events we receive"). Hoy las transiciones son idempotentes: un evento repetido no cambia nada.
- Qué hace el job cuando encuentra una sesión `complete` cuyo webhook nunca llegó: esperar, o confirmar él mismo la reserva.
- Emails: el de confirmación se manda; falta decidir si también se escribe al cliente cuando una reserva caduca o se reembolsa, y el proveedor de producción (todavía no hay transporte de correo de producción).
- Páginas de vuelta: URLs, si se usa `cancel_url`, y el endpoint que devuelve el estado con el token secreto.
- Política de cancelación y reembolsos (también pendiente en `docs/payments.md`; cómo funciona un reembolso en Stripe y sus propias decisiones pendientes están en `docs/refund-flow.md`).
