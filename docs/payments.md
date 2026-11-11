# Pagos

Requisitos funcionales de pago para la primera versión. El modelado de dominio está pendiente; este documento solo deja constancia de qué tiene que poder hacer el sistema.

## Alcance

- Proveedor de pagos: Stripe.
- Un único comercio: el propio sistema cobra directamente. No hay varios clubes cobrando en la misma plataforma (sin Stripe Connect por ahora).
- Solo entorno de test de Stripe. Nunca claves ni modo live: es un proyecto personal y no debe generar cargos reales.
- Las claves van en variables de entorno, definidas en el `.env` del proyecto (nunca en el repo ni en el chat).

## Operaciones

1. **Pagar una reserva.** El usuario paga al reservar una pista. La reserva solo queda confirmada cuando el pago se completa.
2. **Cancelar una reserva con devolución.** El usuario puede cancelar una reserva pagada y recibir la devolución del importe.

## Pendiente de decidir al modelar

- Qué pasa con la pista mientras el pago está en curso (bloqueo temporal, expiración si no se paga).
- Política de cancelación: hasta cuándo se puede cancelar y si la devolución es total o parcial.
- Cómo se confirma un pago o una devolución en el sistema (webhooks de Stripe).
