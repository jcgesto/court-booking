# Flujo de reembolso

Cómo se cancela y se reembolsa una reserva pagada: cómo funciona un reembolso en Stripe, y nuestro flujo para cancelar una reserva ("Cancelar una reserva"), que implementan el caso de uso de cancelar y el webhook de reembolso. Algunas partes siguen abiertas, ver "Decisiones pendientes". Los requisitos de pago y el setup de Stripe están en `docs/payments.md`. Cómo se retiene y se paga una reserva, en `docs/reservation-flow.md`.

## Cómo funciona un reembolso en Stripe

Comprobado en la documentación de Stripe: "Refund and cancel payments" (`/refunds`), el objeto Refund (`/api/refunds/object`), "Create a refund" (`/api/refunds/create`) y "Simulate an asynchronous refund" (`/testing`).

### Dos pasos, pero no como el pago

- **Lo empezamos nosotros.** Un reembolso se crea con una llamada a la API (`refunds.create`) con el `payment_intent` del pago. La respuesta es el objeto Refund, que ya trae un estado.
- **Su estado puede cambiar después.** Stripe avisa de los cambios por webhook. Los reembolsos son asíncronos: un reembolso puede parecer correcto y fallar más tarde, o empezar pendiente y completarse más tarde.
- **`succeeded` no es definitivo.** Significa que Stripe ha aceptado el reembolso y lo ha enviado al banco o al emisor de la tarjeta del cliente, no que el cliente tenga el dinero. Stripe nunca manda una confirmación de "dinero recibido": lo único que puede llegar después es un fallo.

### Respuesta a la primera llamada

- **`succeeded`.** Lo normal con tarjeta. En el sandbox, un reembolso total por `payment_intent` sale `succeeded` al momento (ver "Stripe setup" en `docs/payments.md`).
- **`pending`.** Stripe todavía no lo ha enviado. La razón documentada para tarjetas es que el saldo disponible en Stripe no cubra el reembolso: Stripe lo deja pendiente hasta 45 días.
- **Un error, no un Refund.** Cuando el reembolso no se puede crear, Stripe no devuelve un Refund con `status: "failed"`: la llamada falla. En el SDK de Node lanza:
  - `StripeInvalidRequestError`, con un `code` que dice por qué, por ejemplo `charge_already_refunded`, `refund_disputed_payment` (el cliente ha abierto una disputa por el cargo) o `amount_too_large`;
  - como en cualquier llamada a Stripe, un error de red, de autenticación, de límite de peticiones o de Stripe (`StripeConnectionError`, `StripeAuthenticationError`, `StripeRateLimitError`, `StripeAPIError`). En estos casos no se sabe si el reembolso llegó a crearse, así que la llamada se hace con una idempotency key: reintentar con la misma clave no crea un segundo reembolso.
- `requires_action` no nos aplica. Solo ocurre con métodos de pago que no admiten reembolsos directos (los ejemplos de Stripe: Konbini, PromptPay, Boleto y las transferencias bancarias), en los que Stripe pide al cliente sus datos bancarios. Konbini, Boleto y las transferencias se excluyen en el checkout (`DELAYED_PAYMENT_METHOD_TYPES`, ver "Pasos" en `docs/reservation-flow.md`), y PromptPay no se ofrece en pagos en euros.

### Transiciones posteriores

| De | A | Cuándo | Evento |
| --- | --- | --- | --- |
| `pending` | `succeeded` | El saldo cubre el reembolso | `refund.updated` |
| `pending` | `failed` | 45 días sin saldo suficiente (`failure_reason: insufficient_funds`) | `refund.failed` |
| `succeeded` | `failed` | El banco o el emisor lo rechaza y devuelve el dinero a Stripe, hasta 30 días después | `refund.failed` |
| `pending` o `succeeded` | `canceled` | Alguien lo cancela a mano en el Dashboard, en una ventana corta (30 minutos en el sandbox). Los reembolsos con tarjeta no se pueden cancelar por la API | No documentado |

- `failed` y `canceled` son finales. Stripe trata una cancelación como un tipo de fallo: el Refund lleva también `failure_reason` y `failure_balance_transaction`.
- Cuando un reembolso falla, el dinero vuelve a nuestro saldo de Stripe (`failure_balance_transaction`) y hay que devolvérselo al cliente por otra vía.
- `failure_reason` es uno de `charge_for_pending_refund_disputed`, `declined`, `expired_or_canceled_card`, `insufficient_funds`, `lost_or_stolen_card`, `merchant_request` o `unknown`.

### Eventos

- `refund.created`: se manda al crear un reembolso, también los hechos en el Dashboard. Lleva el reembolso con su estado inicial, así que el estado inicial llega dos veces: en la respuesta a la llamada y en este evento.
- `refund.updated`: se manda cuando el reembolso cambia, también al añadirle metadata o el número de referencia para rastrearlo.
- `refund.failed`: se manda cuando el reembolso falla.
- También se manda `charge.refunded`; Stripe recomienda `refund.created` para los detalles del reembolso. `charge.refund.updated` está obsoleto.

En todos los eventos el Refund va en `data.object`. En los eventos `*.updated`, `data.previous_attributes` trae solo los campos que han cambiado, con su valor anterior.

### Payloads de ejemplo

Recortados y con ids inventados. `metadata.bookingId` es lo que manda `createRefund`; Stripe no lo añade, así que un reembolso hecho en el Dashboard llega sin él.

Respuesta de `refunds.create` (`pending` es igual con `"status": "pending"`):

```json
{
  "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
  "object": "refund",
  "amount": 1500,
  "currency": "eur",
  "charge": "ch_3QxAbc2eZvKYlo2C1hIjKlMn",
  "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
  "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
  "reason": "requested_by_customer",
  "status": "succeeded",
  "failure_reason": null
}
```

Un error de `refunds.create` (un HTTP 400; el SDK lo lanza como `StripeInvalidRequestError`; el `message` es inventado):

```json
{
  "error": {
    "type": "invalid_request_error",
    "code": "charge_already_refunded",
    "message": "Charge ch_3QxAbc2eZvKYlo2C1hIjKlMn has already been refunded."
  }
}
```

`refund.updated`, de `pending` a `succeeded`:

```json
{
  "id": "evt_3QxDef2eZvKYlo2C0vWxYzAb",
  "object": "event",
  "type": "refund.updated",
  "data": {
    "object": {
      "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
      "object": "refund",
      "amount": 1500,
      "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
      "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
      "status": "succeeded",
      "failure_reason": null
    },
    "previous_attributes": { "status": "pending" }
  }
}
```

`refund.failed`, de `succeeded` a `failed`:

```json
{
  "id": "evt_3QxGhi2eZvKYlo2C0cDeFgHi",
  "object": "event",
  "type": "refund.failed",
  "data": {
    "object": {
      "id": "re_3QxAbc2eZvKYlo2C0aBcDeFg",
      "object": "refund",
      "amount": 1500,
      "payment_intent": "pi_3QxAbc2eZvKYlo2C1oPqRsTu",
      "metadata": { "bookingId": "6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b" },
      "status": "failed",
      "failure_reason": "expired_or_canceled_card",
      "failure_balance_transaction": "txn_3QxGhi2eZvKYlo2C0jKlMnOp"
    }
  }
}
```

### Pruebas en el sandbox

Stripe tiene métodos de pago de prueba que simulan los casos asíncronos (ver "Simulate an asynchronous refund" en `/testing`). Con cualquier otra tarjeta de prueba, los reembolsos salen bien.

| Caso | Número de tarjeta (página de Checkout) | Método de pago (API) |
| --- | --- | --- |
| Empieza `pending` y luego pasa a `succeeded` (`refund.updated`) | `4000000000007726` | `pm_card_pendingRefund` |
| Empieza `succeeded` y a los pocos minutos pasa a `failed` (`refund.failed`) | `4000000000005126` | `pm_card_refundFail` |

### Sin comprobar

- Si un fallo manda `refund.updated` además de `refund.failed`. Solo importa si el tratamiento depende de recibir uno o los dos; se puede comprobar en el sandbox con `4000000000005126` y `stripe listen`.
- Qué evento manda una cancelación.
- Los reembolsos con métodos de pago que no sean tarjeta (Apple Pay y Google Pay cuentan como tarjeta): sin saldo suficiente fallan en lugar de quedar pendientes, y la documentación no dice si ese fallo llega en la respuesta a la llamada o después. Depende de qué métodos de pago estén activados en el Dashboard.

## Cancelar una reserva

Diseñado, todavía no implementado. Una cancelación toca dos sistemas, nuestra base de datos y Stripe, sin una transacción común: sea cual sea el orden, uno puede quedar cambiado y el otro no. El diseño elige qué desajuste se acepta y cómo se corrige.

### Reglas

- **Solo se puede cancelar una reserva `ACTIVE`.** Un job marcará una reserva como `COMPLETED` cuando empiece (todavía no existe en el código); a partir de ahí ya no se puede cancelar.
- **Un plazo:** una reserva no se puede cancelar a menos de 24 horas de su inicio. Las horas no son una constante del dominio: el caso de uso de cancelar las lee de la configuración del club (`GetClubSettingsQuery`), según quién pida la cancelación, y las pasa a `cancel` y a `ensureCanBeCanceled` como `deadlineInHours`. El plazo se comprueba contra el momento en que se pide la cancelación (`requestedAt`), no contra el momento en que se aplica, así que comprobarlo dos veces siempre da el mismo resultado.
- **Un pago en el que no se cobró nada** (sin `gatewayPaymentId`) no debe llamar a Stripe. De momento su reserva no se puede cancelar (ver "Decisiones").
- **Un pago en el club nunca llama a Stripe.** Una reserva pagada en el club (`payment.channel` es `DESK`, ver "Reserva en el club" en `docs/reservation-flow.es.md`) sigue las mismas reglas, con el plazo del cliente o ninguno para el club, pero cancelarla solo cancela la reserva: no se crea ningún reembolso y el pago se deja como está.

### Pasos

```
CancelReservationUseCase.execute(reservationUuid)
│
├─ requestedAt = ahora
│
├─ ① Sin lock (solo lectura)
│     court = la pista de la reserva (una consulta, el último estado confirmado)
│     court.ensureReservationCanBeCanceled(reservationUuid, requestedAt)
│        └─ lanza ReservationNotFoundError,
│                 ReservationStatusNotValidForCancellationError (no está ACTIVE),
│                 o un error de plazo vencido (nombre por decidir)
│     el pago de la reserva → uuid, gatewayPaymentId
│     ── si lanza: el error llega al cliente, no ha cambiado nada
│
├─ ② Sin lock (solo si gatewayPaymentId no es null)
│     refund = paymentGateway.createRefund(...)     idempotency key refund-<paymentUuid>
│     ── si falla: error al cliente, no se ha guardado nada (puede reintentar)
│
└─ ③ Lock (escritura)
      court = findByUuid(courtUuid)
      court.cancelReservation(reservationUuid, requestedAt, refund)
         ├─ this.ensureReservationCanBeCanceled(reservationUuid, requestedAt)
         ├─ reserva → CANCELED
         └─ pago:
              sin gatewayPaymentId → estado pendiente (ver "Decisiones pendientes")
              refund succeeded     → REFUND_REQUESTED → REFUND_CONFIRMED
              refund pending       → REFUND_REQUESTED
      save(court)
      ── si falla: el dinero está devuelto y la reserva sigue ACTIVE
                   → el cliente reintenta (la key devuelve el mismo refund), o
                   → lo corrige el webhook de reembolso
```

- **`ensureReservationCanBeCanceled`** contiene las reglas de cancelación una sola vez. El paso ① lo llama para no llamar a Stripe con una cancelación que no es válida; el paso ③ lo vuelve a llamar a través de `cancelReservation`, con el lock, y esa segunda llamada es la que garantiza las reglas.
- **El paso ① no toma lock.** No guarda nada, y el lock solo impide que otros cambien el agregado entre la lectura y el guardado. Un lock en el paso ① se soltaría de todos modos antes de llamar a Stripe.
- **Entre ① y ③** la reserva solo puede cambiar por otra cancelación (misma idempotency key, así que Stripe devuelve el mismo reembolso; el court solo carga sus reservas activas y pendientes, así que la segunda cancelación no encuentra la reserva en el paso ③ y termina en `ReservationNotFoundError`, sin cambiar nada) o por el job de `COMPLETED`, que no puede actuar ahí: el plazo es mucho mayor que la llamada a Stripe.
- **A Stripe se le llama sin ningún lock tomado,** como exige "Concurrency" en `docs/architecture.md`: el lock dura lo que una transacción.
- **El caso de uso traduce el resultado del reembolso** a operaciones de dominio. El dominio no recibe los tipos del port (`RefundCreationStatus`), lo que prohíbe la regla de dependencias.
- **El desajuste que queda:** Stripe reembolsa y el paso ③ no consigue guardar. Se corrige si el cliente reintenta, o con el webhook de reembolso (`refund.created`, que encuentra el pago por su `payment_intent`), que entonces debe cancelar una reserva que sigue `ACTIVE` sin aplicar el plazo, porque el dinero ya está devuelto.
- **El webhook y la cancelación pueden aplicar el mismo reembolso.** Stripe manda `refund.created` en cuanto acepta el reembolso, así que puede llegar al lock antes que el paso ③. El que llega primero cancela la reserva y registra el reembolso. Si la cancelación llega segunda, encuentra el pago con un `gatewayRefundId` y termina sin cambiar nada ni fallar; si el webhook llega segundo, solo lleva el pago al estado actual del reembolso.

### Estados del pago

`COMPLETED` → `REFUND_REQUESTED` siempre, la única entrada a un reembolso. Después `REFUND_REQUESTED` → `REFUND_CONFIRMED` cuando Stripe responde `succeeded`, sea de inmediato (las dos transiciones ocurren antes del mismo guardado) o más tarde con `refund.updated`. Desde `REFUND_REQUESTED` o `REFUND_CONFIRMED`, `REFUND_FAILED` cuando llega `refund.failed`, porque `succeeded` no es definitivo. Un reembolso fallido se resuelve a mano, porque hay que devolver el dinero al cliente por otra vía. `REFUND_FAILED` todavía no existe en el código.

### Alternativas descartadas

- **Llamar a Stripe dentro del lock,** con un timeout corto. Descartada: rompe "Concurrency" en `docs/architecture.md`, y tampoco cierra el desajuste, porque un rollback no deshace un reembolso que Stripe ya ha hecho (un timeout sin respuesta, o un commit que falla después de que Stripe aceptara).
- **Cambiar primero la reserva y llamar a Stripe después** (dos transacciones). Descartada: si Stripe falla, queda guardado un reembolso pedido que Stripe no conoce, y nada lo reintenta.
- **Un outbox transaccional** (`@nestjs/outbox`): la cancelación y un mensaje "crear reembolso" se guardan en una transacción, y un relay llama a Stripe y reintenta hasta que sale bien. Cierra el desajuste, pero cuesta un paquete joven (0.1.4, sin probar con Drizzle 1.0.0-rc), su propio schema y migraciones, un relay y una tabla de dead letters que alguien tiene que vigilar, para un caso raro. Encaja con nuestras transacciones si `withLock` pasa la transacción en curso a su callback como un handle opaco, así el caso de uso llama a `outbox.add(tx, …)` sin conocer Drizzle. A reconsiderar cuando haya más efectos asíncronos, como los emails.

## Decisiones

- **El id del `payment_intent` se guarda con el pago.** Hace falta para crear el reembolso. El webhook de pago lo guarda como `gatewayPaymentId` al procesar `checkout.session.completed`, que lo trae (ver el paso 4 en `docs/reservation-flow.md`), así que reembolsar no necesita una llamada más para pedir la sesión. Un pago en el que no se cobró nada no tiene, y su reembolso no debe llamar a Stripe.
- **El orden en el caso de uso:** comprobar sin lock, llamar a Stripe y aplicar el resultado con el lock, comprobando otra vez (ver "Cancelar una reserva").
- **La reserva pasa a `CANCELED` y la pista queda libre** en cuanto Stripe ha aceptado el reembolso, sea `succeeded` o `pending`.
- **Un plazo de cancelación** de 24 horas antes del inicio de la reserva, comprobado contra `requestedAt`. `requestedAt` es la hora local del club (`Temporal.PlainDateTime`), como el inicio de la reserva: el caso de uso convierte el instante actual con la zona horaria del club, así que el dominio no sabe nada de zonas horarias. Las 24 horas son de reloj, así que en torno a un cambio de hora el margen real es de 23 o 25 horas.
- **De momento no se puede cancelar una reserva en la que no se cobró nada** (`NothingChargedToRefundError`), hasta que se decida el estado de su pago.
- **Cancelar una reserva del club solo cancela la reserva.** El club devuelve el dinero en el club, y la plataforma no registra ningún reembolso: el pago sigue `COMPLETED`, sin `gatewayRefundId`. El caso de uso hace las comprobaciones del paso ① y después sigue uno de dos caminos, cada uno en un método privado propio: los pasos ② y ③ para un pago online o, para un pago en el club, volver a cargar la pista bajo el lock y cancelar la reserva. El dominio dice cuál toca (`payment.isRefundedAtDesk()`), porque dónde se devuelve el dinero es un hecho de negocio; el caso de uso decide a partir de ahí si se llama a Stripe, algo que el dominio no conoce. Una reserva sin pago sigue fallando con `ReservationWithoutPaymentError`. Como el pago no cambia, `GET /court/:courtUuid/reservation/:reservationUuid` devuelve `payment.channel` para que el frontend distinga "reembolsada en el club" de "pagada online, reembolso pendiente".
- **El id del reembolso se guarda con el pago** como `gatewayRefundId`, al pedir el reembolso.
- **Un evento de reembolso encuentra su pago por el `payment_intent`** (`gatewayPaymentId`), y la reserva a través del `reservationUuid` del pago. No se usa el `bookingId` de la `metadata`: los reembolsos hechos en el Dashboard no lo llevan. Un reembolso cuyo `payment_intent` no corresponde a ningún pago nuestro no se procesa (`PaymentNotFoundError`): el webhook lo registra en el log y responde 200.
- **`refund.created`, `refund.updated` y `refund.failed` llevan el pago al estado actual del reembolso.** Stripe no garantiza el orden de los eventos ("Event ordering" en `/webhooks`), así que un evento se toma como un aviso de que el reembolso ha cambiado, no como su estado: el webhook pide a Stripe el reembolso actual (`getRefund`, fuera del lock) y lo aplica con el lock de la pista. Si el pago todavía no tiene `gatewayRefundId` (un paso ③ fallido, o un reembolso hecho en el Dashboard), la reserva se cancela sin plazo (`cancelAfterRefund`) y el reembolso se registra; después el pago pasa al estado actual (`confirmRefund` o `failRefund`). Como el estado de un reembolso solo avanza y el dominio no deja que un pago retroceda, aplicar un evento dos veces o fuera de orden da el mismo resultado. Un reembolso distinto del que tiene el pago, o un estado que la plataforma no trata (`canceled`, `requires_action`), se registra en el log y no se aplica.
- **Todo cambio en un pago toma el lock de su pista,** aunque la pista no cambie: dos claves de lock sobre la misma fila no se excluirían entre sí.
- **Un evento de reembolso que llega antes de que el pago se complete se resuelve a mano.** Stripe tampoco ordena eventos de tipos distintos, así que un reembolso hecho en el Dashboard segundos después de pagar puede llegar antes que `checkout.session.completed`. La reserva sigue `PENDING`, `cancelAfterRefund` la rechaza (`ReservationStatusNotValidForCancellationError`), el webhook lo registra en el log y responde 200, y después el evento del pago activa una reserva cuyo dinero ya se ha devuelto. Es muy improbable, así que de momento se deja en el log. Si algún día se ve, el webhook respondería con un estado que no sea 2xx para que Stripe lo reintente cuando el pago ya esté completado.

## Decisiones pendientes

- **Política de cancelación:** si el reembolso es total o parcial (también pendiente en `docs/payments.md`).
- **Quién pide el reembolso:** el cliente con el token secreto de la reserva (ver `docs/privacy.md`; todavía no existe en el código), un administrador, o los dos.
- **El estado del pago** al cancelar una reserva en la que no se cobró nada. Hasta entonces, cancelarla se rechaza.
- **Cómo se tratan los errores definitivos de Stripe en el paso ②,** por ejemplo `charge_already_refunded` (¿darlo por reembolsado?) o `refund_disputed_payment`.
- **Si se registran los cambios de estado del pago,** para reconstruir qué pasó y en qué orden cuando un reembolso sale mal: con los webhooks de reembolso, los estados llegan tarde, desordenados o repetidos, y `REFUND_FAILED` puede llegar después de `REFUND_CONFIRMED`. Una columna por estado solo guarda la última vez que se entró en cada uno, así que la opción es una tabla en la que solo se añaden filas, guardada en la misma transacción que el pago: pago, estado anterior y nuevo, cuándo, y qué lo provocó (el caso de uso, o el webhook con su `event.id` y `event.type`). El `event.id` serviría además para no procesar dos veces el mismo webhook. Por decidir: qué hora se guarda de un evento, la nuestra o el `created` de Stripe, y si la reserva registra los suyos de la misma forma. Mientras no existan los webhooks, bastan el historial de Stripe (su API de eventos guarda 30 días) y nuestros logs, con los ids. Se decide junto con los eventos que se procesan.
- **Reembolsos cancelados** (`canceled`): tratarlos como un fallo, o ignorarlos si nadie del club cancela reembolsos desde el Dashboard.
- **Emails** al cliente cuando se pide el reembolso, sale bien o falla (también pendiente en `docs/reservation-flow.md`).
