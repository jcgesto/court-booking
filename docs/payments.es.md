# Pagos

Requisitos funcionales de pago para la primera versión. El modelado de dominio está pendiente; este documento solo deja constancia de qué tiene que poder hacer el sistema.

## Alcance

- Proveedor de pagos: Stripe, con Stripe Connect: cada club cobra a través de su propia cuenta conectada (ver "Stripe Connect").
- Solo entorno de test de Stripe. Nunca claves ni modo live: es un proyecto personal y no debe generar cargos reales.
- Las claves van en variables de entorno, definidas en el `.env` del proyecto (nunca en el repo ni en el chat).

## Quién vende

- El vendedor es el club: es el vendedor legal (*merchant of record*) de cada reserva, cobra en su propia cuenta de Stripe y factura con su propio programa de facturación.
- Modelo de despliegue: una única instalación sirve a todos los clubes. Cada club tiene el mismo frontal con su propia marca (marca blanca), y dar de alta un club no requiere un despliegue nuevo.
- Por eso nada propio del club va escrito en el código ni en variables de entorno: la cuenta conectada del club, el id del tipo de IVA en Stripe (`txr_…`), la moneda y las URLs de vuelta tras el pago (éxito y cancelación) son configuración del club (ver la issue "Model the club, for several clubs"). Las variables de entorno solo guardan lo que es de la plataforma, como su clave de Stripe y el secreto del webhook.
- El código lee la configuración del club (zona horaria, moneda, formato regional, plazos de cancelación, remitente de los emails, URL del frontend y tipo de IVA) solo a través del puerto `GetClubSettingsQuery`. Su adaptador, `EnvironmentGetClubSettingsQuery`, todavía la saca de variables de entorno y constantes, y el código todavía cobra con una única cuenta de Stripe. El paso a Connect está pendiente.

## Stripe Connect

Decidido el 2026-12-11.

- **Modelo SaaS, con cargos directos.** Las sesiones de Checkout, los reembolsos y los descuentos se crean en la cuenta conectada del club, indicando su id en cada llamada (`stripeAccount` en el SDK). Como el club es el vendedor legal, sigue valiendo lo que se apoya en los datos de Stripe: las facturas emitidas a partir de los pagos del club, los reembolsos leídos del pago y los descuentos en Stripe.
- **Descartado: cobrar a todos los clubes por la cuenta de la plataforma** (cargos en destino, o una cuenta normal que luego paga a los clubes). La plataforma pasaría a ser el vendedor legal, lo que cambia la facturación y el IVA, y asumiría las disputas y pérdidas de todos los clubes. Además, los códigos promocionales serían comunes a todos los clubes: el mismo texto no podría existir en dos clubes, y el código de un club se aceptaría en la reserva de otro, porque Stripe lo comprueba en su propia página sin saber de qué club es.
- **La plataforma crea la cuenta del club.** Al dar de alta un club, el backend crea su cuenta conectada con Accounts v2 (`POST /v2/core/accounts`) y guarda su id `acct_…` con el club. El club no se registra en stripe.com ni nos pasa ningún id.
- **El alta se hace en una página de Stripe, de momento.** El club completa la verificación de Stripe (empresa, representante, cuenta bancaria) en una página de Stripe a la que llega mediante un Account Link (`POST /v2/core/account_links`). Se elige porque aún no hay frontal y se puede probar solo desde el backend. El componente integrado (`account_onboarding`) puede sustituirlo cuando exista el frontal, con la misma cuenta.
  - El enlace es de un solo uso y caduca en minutos, así que se crea cuando el club lo pide y nunca se envía por email: los clientes de mensajería visitan los enlaces para generar la vista previa, y eso los gasta.
  - Stripe manda al club a `refresh_url` cuando el enlace ya no es válido; allí se crea uno nuevo y se le redirige otra vez.
  - Stripe manda al club a `return_url` cuando termina o lo deja para más tarde, así que llegar ahí no significa que el alta esté completa. Lo dicen los `requirements` de la cuenta o el evento `v2.core.account[requirements].updated`.
- Los datos que el club introduce en el alta van directamente a Stripe y nunca pasan por la plataforma.
- No se crea ningún pago para un club hasta que su cuenta puede cobrar (`configuration.merchant.capabilities.card_payments.status` es `active`).
- Un único endpoint de webhook de Connect recibe los eventos de todas las cuentas conectadas. Cada evento indica de qué cuenta viene (`event.account`).

### Decisiones pendientes

- **El panel del club y quién asume las pérdidas.** Con el panel completo de Stripe, Stripe asume los saldos negativos de la cuenta. Con el panel Express o sin panel, los asume la plataforma (Stripe rechaza Express con Stripe asumiendo las pérdidas), y sin panel la plataforma tiene que construir ella misma las pantallas para completar datos pendientes, disputas, reembolsos y transferencias.
- **Quién paga las comisiones de Stripe**, y si la plataforma cobra una comisión por cada reserva (`application_fee_amount`).

### Probado en el sandbox

Hecho el 2026-12-11 y el 2026-12-12, a mano y sin código (fase 1 de la issue "Charge through a test club's Stripe connected account").

- **Activar Connect.** Se puede activar en el sandbox sin activar la cuenta de Stripe. En el Dashboard se eligió la opción "Your merchants collect payments directly".
- **El club de prueba.** Cuenta conectada "Club JC", `acct_1UlaN275JLcMByKc`. Se creó desde la CLI con `POST /v2/core/accounts`, con esta configuración: empresa en España, EUR, panel completo, Stripe cobra las comisiones y asume las pérdidas, y `card_payments` solicitado. Su alta se completó con un Account Link y los datos de prueba de Stripe, y `card_payments` quedó `active` sin requisitos pendientes.
- **El alta.** Stripe guarda lo que el club ha rellenado: un Account Link nuevo retoma donde se quedó el anterior. Al terminar, Stripe lleva al club a `return_url`.
- **Tipo de IVA por club.** Una sesión en la cuenta del club rechaza el `txr_…` de la plataforma (`resource_missing`: "No such tax rate"). Cada club necesita su propio tipo en su propia cuenta. El del club de prueba es `txr_1Ulalt75JLcMByKc6NHX2mPQ`, con los mismos valores que el de la plataforma (ver "Tipo de IVA"). Se creó desde la CLI con la sesión del desarrollador, así que a la clave de la aplicación le basta con leerlo.
- **Códigos promocionales por cuenta.** Un código solo existe en la cuenta donde se creó. Una sesión en la cuenta del club acepta los códigos de ese club y rechaza los de la plataforma, tanto desde la API (`resource_missing`) como en la página de pago ("This promotion code is invalid"). El mismo texto puede existir como código en dos cuentas a la vez.
- **IVA con descuento.** Con un código del 10 % sobre 15,00 €, el total es 13,50 € y el IVA (2,34 €) se calcula sobre el total ya descontado.
- **Ciclo completo en la cuenta del club.** La clave restringida de la aplicación creó la sesión con `price_data` y el tipo de IVA del club. Tras pagar con una tarjeta de prueba, la sesión quedó `complete` / `paid`, y un reembolso por `payment_intent` quedó `succeeded`. La página de pago dice "Pay Club JC".
- **Los objetos viven en la cuenta del club.** El pago y el reembolso solo se encuentran con la cabecera `Stripe-Account`. Sin ella, Stripe responde `resource_missing`, como si no existieran.
- **Eventos de webhook.** `stripe listen --events-from @accounts` recibió los eventos de la cuenta del club, cada uno con `account` igual al `acct_…` del club. Entre ellos llegaron `checkout.session.completed`, `refund.created` y `refund.updated`, con el metadato `bookingId` que envía la aplicación. No siempre llegan en orden: `payment_intent.created` llegó después de `payment_intent.succeeded`.
- **Ciclo completo a través de la aplicación.** Hecho el 2026-12-13, con la aplicación y `stripe listen` en local. Una reserva creó la sesión en la cuenta del club, con el tipo de IVA del club. Tras pagar con una tarjeta de prueba, el webhook procesó el `checkout.session.completed` del club y la reserva pasó a `ACTIVE`. Al cancelarla como club, el pago se reembolsó en la cuenta del club, y el webhook procesó `refund.created` y `refund.updated`, que dejaron el pago en `REFUND_CONFIRMED`. Los eventos llegaron con `2026-10-28.endive`, la versión por defecto de la cuenta, también al pedirlos a la API, y la aplicación, con `2026-11-18.endive`, los procesó bien.

### Sin comprobar

- Si el programa de facturación puede leer los pagos de la cuenta conectada de un club, sobre todo cuando el club no tiene el panel completo.
- Si `/v2/core/accounts` y `/v2/core/account_links` necesitan una versión preview de la API: la guía de Stripe usa `2026-11-18.preview`, y el proyecto usa `2026-11-18.endive`. El club de prueba se creó desde la CLI, y no se sabe qué versión envió la CLI, así que sigue abierto para el código de la aplicación. La Account Session del alta integrada sigue en la v1 (`/v1/account_sessions`).
- Las tarifas de Connect en cada configuración.
- Si un club que ya tiene cuenta de Stripe puede vincularla, o Accounts v2 siempre crea una nueva. La primera pantalla del alta ofrece "Have a Stripe account? You can use the same email address", pero no se probó.

## Impuestos y facturación

- **IVA**: un único tipo, incluido en el precio final (obligatorio en venta a particulares). Se aplica con un tipo fijo de Stripe (`tax_rates` con `inclusive: true`) en la sesión de Checkout, de modo que cada pago guarda en Stripe el desglose de base y cuota.
- **Sin Stripe Tax**: solo aporta el cálculo por país, y aquí todo tributa en España a un único tipo, porque la pista está en España. Además tiene coste por transacción. Stripe Tax tampoco emite facturas ni presenta las declaraciones españolas.
- **Facturas**: las emite un programa de facturación certificado para Verifactu, conectado a Stripe. Factura cada pago y genera una rectificativa por cada devolución, a partir de los datos de Stripe y no de nuestras reservas. No construimos facturación propia: quien la programa pasa a ser fabricante de software de facturación a efectos de Verifactu. El proveedor lo elige la gestoría.
- Las declaraciones (303 y 390) las presenta la gestoría; la plataforma no las presenta.

## Datos personales

- Del cliente solo se piden nombre y email. Los datos de pago los introduce en Stripe y no pasan por la plataforma.
- El RGPD se aplica igualmente, porque nombre y email son datos personales. Hace falta: política de privacidad (incluido que Stripe recibe los datos), registro de actividades de tratamiento, medidas de seguridad y atención de los derechos de los clientes. La base legal es la ejecución del contrato; para emails comerciales haría falta consentimiento aparte.

## Setup de Stripe (desarrollo local)

Hecho y probado el 2026-11-12. Se hizo un ciclo completo de prueba sin código: leer el tipo de IVA, crear la sesión de Checkout, pagar con tarjeta de prueba y devolver.

### Cuenta y sandbox

- Cuenta de Stripe sin activar (sin verificar empresa). Todo el desarrollo ocurre en el sandbox **"Tenis sandbox"**.
- No hay que activar la cuenta ni pulsar "Get live account" hasta que se vaya a cobrar de verdad.
- Sin activar la cuenta, el sandbox no permite: crear o gestionar más sandboxes ni editar los datos públicos de la empresa (nombre público, URLs de condiciones y de privacidad).

### Variables de entorno (`.env`)

| Variable | Contenido | Origen |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Clave restringida `rk_test_…` | Dashboard → API keys → clave restringida `court-booking-local-connect` |
| `STRIPE_TAX_RATE_ID` | Id del tipo de IVA `txr_…` de la cuenta conectada del club de prueba (no es secreto): una sesión en la cuenta del club rechaza el de la plataforma | Dashboard → Tax rates, en la cuenta del club |
| `STRIPE_CONNECTED_ACCOUNT_ID` | Id de la cuenta conectada del club de prueba `acct_…` (no es secreto) | Dashboard → Connect → Connected accounts |
| `STRIPE_WEBHOOK_SECRET` | Secreto `whsec_…` de la Stripe CLI en esta máquina | `stripe listen --print-secret` |

### Clave restringida `court-booking-local-connect`

Creada el 2026-12-12 con "Custom permissions", sin plantilla. Sustituye a `court-booking-local`, que tenía los mismos permisos pero solo en la cuenta de la plataforma.

Cada permiso tiene dos niveles: "In your account", para la cuenta de la plataforma, e "In connected accounts", para las llamadas en nombre de la cuenta conectada de un club (cabecera `Stripe-Account`). Sin el segundo, una llamada sobre una cuenta conectada falla con `more_permissions_required`. La columna "In connected accounts" apareció al crear una clave nueva, no al editar la antigua.

| Permiso | In your account | In connected accounts |
| --- | --- | --- |
| Checkout Sessions | Write | Write |
| Charges and Refunds | Write (Stripe agrupa cargos y devoluciones en un solo permiso) | Write |
| PaymentIntents | Read | Read |
| Tax Rates | Read | Read |

Comprobado hasta ahora:

- En la cuenta de la plataforma, el flujo completo, incluido el precio al vuelo con `price_data` (con `court-booking-local`, el 2026-11-12).
- En la cuenta conectada "Club JC", el ciclo completo: leer el tipo de IVA del club, crear la sesión con `price_data`, recuperarla tras el pago, y crear y recuperar el reembolso (el 2026-12-12, ver "Probado en el sandbox").

Cada entorno (local, staging, CI) tiene su propia clave, para poder revocar una sin afectar a las demás.

### Tipo de IVA

- `display_name: IVA`, `tax_type: vat`, 21 %, `inclusive: true`, país ES. El 21 % es provisional hasta que la gestoría confirme el tipo.
- El porcentaje y el "incluido" no se pueden cambiar. Para cambiar el tipo, se crea uno nuevo, se archiva el anterior y se actualiza `STRIPE_TAX_RATE_ID`.
- El campo "Tipo" del formulario del Dashboard rellena el nombre visible (`display_name`), no `tax_type`. `tax_type` se fijó con la CLI: `stripe tax_rates update <txr_id> -d display_name=IVA -d tax_type=vat`.

### Stripe CLI

- Conectada al sandbox con `stripe login`. Lo hace el desarrollador, porque es su sesión. La autorización caduca a los 90 días; se renueva repitiendo `stripe login`.
- Para comprobar a qué cuenta está conectada: `stripe whoami --format json`.
- `stripe listen` recibe los eventos del sandbox. Con `--forward-to localhost:3000/<ruta del webhook>` los reenvía al backend.
- Desde la versión 1.55.10, `stripe listen` necesita saber qué eventos recibir: `--events` con una lista, `--all-snapshot` o `--all-thin`. Sin ellos falla con "must specify events to forward". El proyecto indica los cuatro eventos que procesa el webhook.
- Por defecto `stripe listen` recibe los eventos de la plataforma y de sus cuentas conectadas (`--events-from all`). `--events-from @accounts` recibe solo los de las cuentas conectadas. Los eventos de Connect se reenvían a `--forward-connect-to`, que por defecto es la misma URL que `--forward-to`.
- Para actuar sobre la cuenta conectada de un club desde la CLI: `--stripe-account=acct_…`.
- Nunca se usa `--live`.

### Eventos del webhook

- El webhook procesa `checkout.session.completed`, `refund.created`, `refund.updated` y `refund.failed` de la cuenta conectada del club. Cualquier otro evento se acepta y se ignora.
- Un evento de cualquier otra cuenta se acepta, se ignora y se registra como aviso con sus ids (`eventId`, `eventType`, `account`). Eso incluye los eventos de la propia plataforma, que llegan sin `account`. Un aviso por cada evento es la señal de un `STRIPE_CONNECTED_ACCOUNT_ID` equivocado: no se confirmaría ningún pago.
- `stripe listen --events checkout.session.completed,refund.created,refund.updated,refund.failed` reenvía esos eventos, también los de las cuentas conectadas (`--forward-connect-to` toma por defecto la URL de `--forward-to`), así que en local no hay que configurar nada más; los eventos de esos tipos de la propia plataforma muestran el aviso. El endpoint del webhook que se cree en el Dashboard para cualquier otro entorno debe escuchar los eventos de las cuentas conectadas y estar suscrito a estos cuatro eventos.

### Resultados de la prueba

- Una sesión de 15,00 € con el tipo de IVA da `amount_total: 1500` y `amount_tax: 260` (base 12,40 € + IVA 2,60 €). La página de pago muestra el IVA incluido.
- Tras pagar, la sesión queda `complete` / `paid` con su `payment_intent`. La devolución completa por `payment_intent` queda `succeeded` al instante en el sandbox.
- Con `curl` desde Git Bash, los caracteres no ASCII (por ejemplo, "·") rompen la petición: Stripe responde con un "Invalid request" genérico. Desde Node no ocurre.
- Pendiente de comprobar en el código: el parámetro `integration_identifier` de `checkout.sessions.create`.

## Operaciones

1. **Pagar una reserva.** El usuario paga al reservar una pista. La reserva solo queda confirmada cuando el pago se completa.
2. **Cancelar una reserva con devolución.** El usuario puede cancelar una reserva pagada y recibir la devolución del importe.

Cómo se retiene, se paga y se confirma una reserva (operación 1) está en `docs/reservation-flow.md`. Cómo funciona un reembolso en Stripe, y lo que queda por decidir de la operación 2, está en `docs/refund-flow.md`.

## Pendiente de decidir al modelar

- Política de cancelación: hasta cuándo se puede cancelar y si la devolución es total o parcial.
- Cómo se confirma una devolución en el sistema (webhooks de Stripe). Ver "Decisiones pendientes" en `docs/refund-flow.md`.

## Dudas abiertas para la gestoría

- Tipo de IVA del alquiler de pistas: 21 % general, 10 % del art. 91.Uno.2.6º de la Ley del IVA, o exento si el prestador es una entidad sin ánimo de lucro (art. 20.Uno.13º). No afecta al código: solo cambia el `tax_rate` configurado.
- Fecha de obligatoriedad de Verifactu: según el RDL 15/2025, 1 de enero de 2027 para sociedades y 1 de julio de 2027 para el resto. Hay noticias de un nuevo aplazamiento a 2028 que no se han podido verificar.
- Proveedor de facturación: que esté certificado para Verifactu y tenga integración con Stripe (facturas y rectificativas).
