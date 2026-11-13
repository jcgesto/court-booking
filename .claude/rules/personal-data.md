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
- Los errores de base de datos no se registran tal cual: ni el objeto completo ni `cause.message` ni `cause.detail`, porque el error original de PostgreSQL incluye los valores de la consulta (por ejemplo, `Key (email)=(...) already exists.`). Registra el tipo de error, el código SQLSTATE (`cause.code`, por ejemplo `23505`) y, si aplica, el nombre de la restricción (`cause.constraint`). Detalle en `docs/database.md`.
- El cliente gestiona su reserva (verla o cancelarla) con un token secreto asociado a ella, que recibe en el enlace del email de confirmación. Los endpoints de cliente nunca autorizan solo con el id de la reserva.
- En tests y fixtures, usa siempre datos inventados.
