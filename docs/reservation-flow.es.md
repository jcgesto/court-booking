# Flujo de reserva

Cómo se hace y se paga una reserva: cuánto tiempo se retiene la pista, cómo se cobra el pago y qué ve el cliente. Los requisitos de pago, los impuestos y el setup de Stripe están en `docs/payments.md`. Los bloqueos y las transacciones, en `docs/architecture.md`, sección "Concurrency".

## Resumen

1. El cliente pide una franja. La pista se le retiene **10 minutos** con una reserva pendiente.
2. Se le manda a la página de pago de Stripe, que **solo autoriza** el pago: el dinero queda retenido en su tarjeta, no cobrado.
3. Stripe avisa al sistema por webhook. Si la reserva sigue pendiente y dentro de su retención, el pago se **captura** y la reserva pasa a activa. Si no, la autorización se **cancela**: no se le cobra nada y tiene que empezar de nuevo.
4. La página de vuelta no da el pago por hecho: muestra el estado real de la reserva.

## Retención de la pista

- La pista se retiene **10 minutos** (`EXPIRATION_TIME_IN_MINUTES` en `Reservation`). La retención es corta a propósito: una pista no debe quedar bloqueada mucho tiempo por alguien que no paga.
- Stripe no permite una página de pago que dure tan poco: el `expires_at` de una Checkout Session tiene que estar **entre 30 minutos y 24 horas después de crear la sesión**. La sesión se crea con `expires_at` **31 minutos** después de su creación; el minuto de más cubre el tiempo entre calcular el valor y que Stripe cree la sesión.
- Por tanto, la página de pago dura más que la retención, y un pago puede llegar cuando la reserva ya ha caducado. Ese caso se resuelve autorizando y capturando por separado, a continuación.

## Autorizar y después capturar

- La Checkout Session se crea con `payment_intent_data.capture_method: 'manual'`. Cuando el cliente paga, el importe queda **autorizado** (retenido en su método de pago), pero no cobrado.
- Después el sistema decide: **captura** el pago si la reserva sigue siendo válida, o **cancela** la autorización si no. Cancelar una autorización no es un reembolso: al cliente nunca se le cobra, y la retención desaparece de su cuenta.
- Solo se aceptan los métodos de pago que admiten autorizar y capturar por separado (tarjetas, PayPal, Klarna… pero no, por ejemplo, iDEAL). Checkout solo ofrece los compatibles.
- Una autorización caduca a los pocos días (5–7 en pagos con tarjeta online). Se captura en segundos, así que no afecta al flujo; sí implica que una autorización que el sistema no consiga cancelar se libera sola.

## Pasos

### 1. Reservar la pista

El caso de uso de reservar valida la petición y, con el bloqueo de la pista (ver "Concurrency"):

- crea la reserva como `PENDING`, con su pago como `REGISTERED` y el importe calculado a partir de los tramos;
- guarda la pista y suelta el bloqueo.

### 2. Iniciar el pago

Después del commit, nunca con el bloqueo puesto:

- Se crea la Checkout Session de Stripe con captura manual, `expires_at` a 31 minutos y el uuid de la reserva como `client_reference_id` y como `bookingId` en la `metadata` de la sesión y de su PaymentIntent. Es el único valor que va en la `metadata` (ver `docs/privacy.md`).
- Se devuelve al cliente la URL de la página de pago de la sesión, a la que se le redirige.
- **Si Stripe falla** en este punto, el cliente ve "no hemos podido iniciar el pago, inténtalo de nuevo". La reserva se queda `PENDING` hasta que caduque su retención. No hace falta nada más.

### 3. El cliente paga

En la página de Stripe. El importe queda autorizado, no cobrado.

### 4. Stripe avisa de la autorización (webhook)

El webhook comprueba que el aviso viene de Stripe y busca la reserva por su `bookingId`. Después, con el bloqueo de la pista:

- **La reserva está `PENDING` y su retención no ha caducado.** La reserva pasa a `ACTIVE` y el pago a `AUTHORIZED`, y se guardan. Después del commit se captura el pago en Stripe, y luego se guarda como `CAPTURED`.
- **La reserva ya no es válida** (su retención ha caducado, o no está `PENDING`). El pago pasa a `AUTHORIZATION_CANCELLED` y se guarda. Después del commit se cancela la autorización en Stripe. Al cliente no se le cobra. Esto vale aunque la franja siga libre: el cliente tiene que volver a hacer la reserva.

**Si Stripe falla al capturar o al cancelar**, el webhook no responde con un 2xx, así que Stripe vuelve a mandar el aviso más tarde. Cuando llega de nuevo, el webhook encuentra la reserva ya decidida y solo reintenta la captura o la cancelación. La autorización dura días, así que hay margen.

El orden inverso, capturar antes de guardar la reserva como activa, queda descartado: si fallara el guardado, el dinero estaría cobrado sin reserva.

### 5. El cliente vuelve

- La página de vuelta es del frontend propio de la plataforma. **No da por confirmada** la reserva: pregunta al backend por su estado hasta que el webhook lo haya resuelto, cosa que suele tardar unos segundos.
  - **Confirmada:** "Tu reserva está confirmada."
  - **Caducada:** "Tu reserva caducó antes de que llegara el pago. No se te ha cobrado. Vuelve a hacer la reserva."
  - **Tarda más de lo normal:** "Te avisaremos por email."
- El estado se consulta con el token secreto de la reserva, nunca solo con su id (ver `docs/privacy.md`).
- Las páginas concretas y sus URLs se definirán con el frontend.

## Estados

Modelo objetivo. El código todavía no tiene todos estos estados.

### Reserva

| Estado | Significado |
| --- | --- |
| `PENDING` | La pista está retenida y el pago aún no se ha resuelto |
| `ACTIVE` | El pago se ha aceptado: la reserva está confirmada |
| `EXPIRED` | La retención terminó antes de que llegara el pago; la pista queda libre |
| `CANCELLED` | Cancelada por el cliente o por el club |
| `COMPLETED` | La franja reservada ya se ha jugado |

Transiciones: `PENDING` → `ACTIVE`, `EXPIRED` o `CANCELLED`; `ACTIVE` → `COMPLETED` o `CANCELLED`.

### Pago

| Estado | Significado |
| --- | --- |
| `REGISTERED` | Creado con la reserva; el cliente aún no ha pagado |
| `AUTHORIZED` | El importe está retenido en el método de pago del cliente |
| `CAPTURED` | El importe se ha cobrado |
| `AUTHORIZATION_CANCELLED` | La retención se liberó sin cobrar, porque la reserva ya no era válida |
| `REFUND_REQUESTED` | Se ha pedido el reembolso de un pago capturado |
| `REFUND_CONFIRMED` | Stripe ha confirmado el reembolso |

Transiciones: `REGISTERED` → `AUTHORIZED` o `AUTHORIZATION_CANCELLED`; `AUTHORIZED` → `CAPTURED`; `CAPTURED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED`.

### Diferencias con el código actual

- `ReservationStatus` no tiene `EXPIRED`.
- `PaymentStatus` tiene `COMPLETED` en lugar de `AUTHORIZED` y `CAPTURED`, y no tiene `AUTHORIZATION_CANCELLED`.
- `EXPIRATION_TIME_IN_MINUTES` vale 5, no 10.
- La Checkout Session se crea con el `expiresAt` de la reserva como `expires_at`, en lugar de 31 minutos después de su creación.

## Decisiones pendientes

- Quién marca como `EXPIRED` las reservas `PENDING`: un job programado, o tratarlas como caducadas a partir de su `expiresAt` al comprobar solapes.
- Qué eventos del webhook se procesan y cómo se descartan los repetidos (guardando `event.id`, o confiando en que las transiciones sean idempotentes).
- Emails: cuáles se mandan (confirmada, caducada, reembolsada) y con qué proveedor.
- Páginas de vuelta: URLs, si se usa `cancel_url`, y el endpoint que devuelve el estado con el token secreto.
- Conciliación: un proceso que encuentre reservas `ACTIVE` cuyo pago nunca se capturó.
- Política de cancelación y reembolsos (también pendiente en `docs/payments.md`).
- Si Stripe cobra comisión por una autorización cancelada.
