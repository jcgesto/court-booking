# Pagos

Requisitos funcionales de pago para la primera versión. El modelado de dominio está pendiente; este documento solo deja constancia de qué tiene que poder hacer el sistema.

## Alcance

- Proveedor de pagos: Stripe.
- Un único comercio: el propio sistema cobra directamente. No hay varios clubes cobrando en la misma plataforma (sin Stripe Connect por ahora).
- Solo entorno de test de Stripe. Nunca claves ni modo live: es un proyecto personal y no debe generar cargos reales.
- Las claves van en variables de entorno, definidas en el `.env` del proyecto (nunca en el repo ni en el chat).

## Quién vende

- El vendedor es el club. De momento, la empresa propietaria de la plataforma y el club son la misma entidad: ella tiene la cuenta de Stripe, cobra y factura.
- Modelo de despliegue: una instalación por club. Cada club tiene su propio despliegue, su base de datos, su cuenta de Stripe y su programa de facturación, configurados por variables de entorno.
- Por eso nada propio del club va escrito en el código: claves de Stripe, secreto del webhook, id del tipo de IVA en Stripe (`txr_…`), moneda y URLs de vuelta tras el pago (éxito y cancelación).
- Fuera de alcance: que una misma instalación sirva a varios clubes. Eso exigiría Stripe Connect (la plataforma pasaría a ser intermediaria y su IVA sería sobre la comisión) y otra forma de modelar los datos.

## Impuestos y facturación

- **IVA**: un único tipo, incluido en el precio final (obligatorio en venta a particulares). Se aplica con un tipo fijo de Stripe (`tax_rates` con `inclusive: true`) en la sesión de Checkout, de modo que cada pago guarda en Stripe el desglose de base y cuota.
- **Sin Stripe Tax**: solo aporta el cálculo por país, y aquí todo tributa en España a un único tipo, porque la pista está en España. Además tiene coste por transacción. Stripe Tax tampoco emite facturas ni presenta las declaraciones españolas.
- **Facturas**: las emite un programa de facturación certificado para Verifactu, conectado a Stripe. Factura cada pago y genera una rectificativa por cada devolución, a partir de los datos de Stripe y no de nuestras reservas. No construimos facturación propia: quien la programa pasa a ser fabricante de software de facturación a efectos de Verifactu. El proveedor lo elige la gestoría.
- Las declaraciones (303 y 390) las presenta la gestoría; la plataforma no las presenta.

## Datos personales

- Del cliente solo se piden nombre y email. Los datos de pago los introduce en Stripe y no pasan por la plataforma.
- El RGPD se aplica igualmente, porque nombre y email son datos personales. Hace falta: política de privacidad (incluido que Stripe recibe los datos), registro de actividades de tratamiento, medidas de seguridad y atención de los derechos de los clientes. La base legal es la ejecución del contrato; para emails comerciales haría falta consentimiento aparte.

## Operaciones

1. **Pagar una reserva.** El usuario paga al reservar una pista. La reserva solo queda confirmada cuando el pago se completa.
2. **Cancelar una reserva con devolución.** El usuario puede cancelar una reserva pagada y recibir la devolución del importe.

## Pendiente de decidir al modelar

- Qué pasa con la pista mientras el pago está en curso (bloqueo temporal, expiración si no se paga).
- Política de cancelación: hasta cuándo se puede cancelar y si la devolución es total o parcial.
- Cómo se confirma un pago o una devolución en el sistema (webhooks de Stripe).

## Dudas abiertas para la gestoría

- Tipo de IVA del alquiler de pistas: 21 % general, 10 % del art. 91.Uno.2.6º de la Ley del IVA, o exento si el prestador es una entidad sin ánimo de lucro (art. 20.Uno.13º). No afecta al código: solo cambia el `tax_rate` configurado.
- Fecha de obligatoriedad de Verifactu: según el RDL 15/2025, 1 de enero de 2027 para sociedades y 1 de julio de 2027 para el resto. Hay noticias de un nuevo aplazamiento a 2028 que no se han podido verificar.
- Proveedor de facturación: que esté certificado para Verifactu y tenga integración con Stripe (facturas y rectificativas).
