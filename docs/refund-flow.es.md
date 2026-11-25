# Flujo de reembolso

Cómo se reembolsa una reserva pagada. De momento este documento solo recoge cómo funciona un reembolso en Stripe; nuestro propio flujo (quién lo pide, qué pasa con la reserva y la pista) está por decidir, ver "Decisiones pendientes". Los requisitos de pago y el setup de Stripe están en `docs/payments.md`. Cómo se retiene y se paga una reserva, en `docs/reservation-flow.md`.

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

Recortados y con ids inventados. `metadata.bookingId` es lo que mandaríamos nosotros; Stripe no lo añade (ver "Decisiones pendientes").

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

## Decisiones

- **El id del `payment_intent` se guarda con el pago.** Hace falta para crear el reembolso. El webhook de pago lo guarda como `gatewayPaymentId` al procesar `checkout.session.completed`, que lo trae (ver el paso 4 en `docs/reservation-flow.md`), así que reembolsar no necesita una llamada más para pedir la sesión. Un pago en el que no se cobró nada no tiene, y su reembolso no debe llamar a Stripe.

## Decisiones pendientes

- **Política de cancelación:** hasta cuándo se puede cancelar una reserva, y si el reembolso es total o parcial (también pendiente en `docs/payments.md`).
- **Quién pide el reembolso:** el cliente con el token secreto de la reserva (ver `docs/privacy.md`; todavía no existe en el código), un administrador, o los dos.
- **La reserva y la pista:** cuándo pasa la reserva a `CANCELLED` y queda libre la pista: al pedir el reembolso, o cuando sale bien.
- **Los estados del pago.** El modelo actual (`COMPLETED` → `REFUND_REQUESTED` → `REFUND_CONFIRMED`, ver "Estados" en `docs/reservation-flow.md`) no tiene estado para un reembolso fallido, y `succeeded` no es definitivo. Por decidir: qué significa "confirmado", un estado para un reembolso fallido, y qué pasa cuando llega `failed` después de haber dado el reembolso por confirmado. Un reembolso fallido se resuelve a mano, porque hay que devolver el dinero al cliente por otra vía.
- **Cómo encuentra su reserva un evento de reembolso:** con `bookingId` en la `metadata` del reembolso (el único valor permitido en la `metadata` de Stripe, ver `docs/privacy.md`), o con el `payment_intent`.
- **El orden en el caso de uso.** Si se cambia la reserva y luego falla la llamada a Stripe, o Stripe reembolsa y luego falla el guardado, el cliente puede acabar reembolsado con la reserva todavía activa. Por decidir qué va primero y cómo se recupera un fallo; la idempotency key (por ejemplo `refund-<paymentUuid>`) permite reintentar la llamada sin reembolsar dos veces.
- **Qué eventos se procesan:** `refund.updated` y `refund.failed`, decidiendo por el `status` del Refund; y qué hacer con los reembolsos hechos a mano en el Dashboard, que no llevan `bookingId`.
- **Reembolsos cancelados** (`canceled`): tratarlos como un fallo, o ignorarlos si nadie del club cancela reembolsos desde el Dashboard.
- **Emails** al cliente cuando se pide el reembolso, sale bien o falla (también pendiente en `docs/reservation-flow.md`).
