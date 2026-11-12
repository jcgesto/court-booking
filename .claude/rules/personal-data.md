---
paths:
  - "src/**/*.ts"
  - "test/**/*.ts"
---

# Datos personales

Contexto y motivos en `docs/privacy.md`.

- Los únicos datos personales del cliente son: nombre, email, teléfono (obligatorio) y la fecha y hora de la declaración de mayoría de edad. No añadas un campo personal nuevo sin justificarlo antes en `docs/privacy.md` y sin preguntarme.
- Los datos personales viven solo en la entidad cliente. Las reservas referencian el id del cliente; nunca copian su nombre, email ni teléfono.
- En la `metadata` de Stripe solo va el `bookingId`. Nunca datos personales.
- Ni los logs, ni los mensajes de error, ni las excepciones llevan datos personales. De los eventos de Stripe registra solo ids y tipos (`event.id`, `event.type`, ids de sesión o de pago), nunca el evento completo ni `event.data.object`.
- El cliente gestiona su reserva (verla o cancelarla) con un token secreto asociado a ella, que recibe en el enlace del email de confirmación. Los endpoints de cliente nunca autorizan solo con el id de la reserva.
- En tests y fixtures, usa siempre datos inventados.
