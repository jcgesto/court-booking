# Protección de datos

Decisiones de protección de datos (RGPD y LOPDGDD) que afectan al diseño y al código. No es asesoramiento legal: los textos legales y el registro de actividades de tratamiento se preparan aparte (por ejemplo, con la herramienta Facilita RGPD de la AEPD).

Las reglas de código que se derivan de este documento están en `.claude/rules/personal-data.md`.

## Roles

- **Responsable del tratamiento**: la empresa propietaria del club. Por ahora es la misma entidad que la plataforma; ver `docs/payments.es.md`.
- **Encargados del tratamiento**: el alojamiento y la base de datos, el servicio de emails y el programa de facturación. Con cada uno hace falta un contrato de encargo (normalmente, su DPA estándar).
- **Stripe**: en parte es encargado (procesa el pago) y en parte responsable propio (prevención de fraude, obligaciones legales). Se cubre con su acuerdo de tratamiento de datos y mencionándolo en la política de privacidad.
- **Alojamiento**: en la UE, eligiendo el proveedor más cómodo de gestionar. Para todos los proveedores, preferir la región UE para evitar transferencias internacionales.

## Datos que se recogen

Solo estos. **Cualquier campo nuevo tiene que justificarse aquí antes de añadirse.**

| Dato | Para qué | ¿Obligatorio? |
| --- | --- | --- |
| Nombre | Identificar la reserva en la pista | Sí |
| Email | Confirmación de la reserva, enlace de gestión y comunicaciones sobre ella | Sí |
| Teléfono | Gestión de la reserva: avisar al cliente de incidencias (pista no disponible, lluvia…) | Sí |
| Declaración de mayoría de edad | Prueba de que el cliente declaró ser mayor de edad (fecha y hora de la declaración) | Sí |

- Los datos de pago (tarjeta, etc.) los introduce el cliente en Stripe y nunca pasan por la plataforma.
- Si el cliente pide factura completa, el NIF y la dirección los gestiona el programa de facturación, no nuestra base de datos.

### Teléfono

- Es un dato personal ordinario, igual que el email: no exige un tratamiento distinto.
- Supone tres cosas: mencionarlo en la política de privacidad con su finalidad, guardarlo en formato normalizado (E.164) y aplicarle las mismas reglas que al resto (fuera de los logs y de la metadata de Stripe).
- Es obligatorio porque es necesario para gestionar las reservas. La política de privacidad tiene que decirlo con esa finalidad.
- Usarlo para comunicaciones comerciales (SMS, WhatsApp) requiere un consentimiento aparte.

## Dónde viven los datos personales

- Los datos personales están en **un único sitio**: una entidad cliente con su id. Las reservas referencian ese id y nunca copian nombre, email ni teléfono.
- Así, suprimir o anonimizar a una persona se hace en un solo registro y sus reservas quedan como datos anónimos.

## Reglas para el código

- **Minimización**: solo los campos de la tabla anterior.
- **Metadata de Stripe**: solo el `bookingId`, nunca datos personales.
- **Logs**: nunca datos personales. Los webhooks de Stripe traen email, nombre y a veces dirección: no se vuelca el evento completo, solo ids y tipos (`event.id`, `event.type`, ids de sesión o de pago). Los errores se registran enteros a través del logger de Nest, y el logger de la aplicación (`SafeConsoleLogger`, en `src/shared/infrastructure/logging/`) escribe cada uno solo con lo que no lleva datos personales: su nombre y las líneas de su stack, más los códigos de un error de base de datos o de Stripe y el mensaje de un error de dominio, cuyo texto escribe el proyecto.
- **Errores**: los mensajes de error y las excepciones tampoco incluyen datos personales.
- **Desarrollo y tests**: siempre datos inventados y Stripe en modo test. Nunca se copian datos reales de producción.
- **Emails al cliente**: llevan el nombre y el email del cliente y, en el de confirmación, el token de acceso a la reserva. Se mandan con `@nestjs/mail` (`src/shared/infrastructure/email/email.module.ts`) y nunca se registran en los logs. En desarrollo se escriben como ficheros `.eml` en `var/mail`, que git ignora, y se abren con cualquier cliente de correo; los tests los guardan en memoria (`InMemoryMailTransport`). Todavía no hay transporte de producción.

## Reserva sin registro

- Se reserva sin cuenta, dando solo los datos de la tabla. El cliente no tiene contraseña.
- El email de confirmación de la reserva incluye un enlace de gestión. Ese enlace abre una página del frontend donde el cliente puede ver la reserva y cancelarla.
- El enlace lleva un **token secreto asociado a esa reserva**, que es lo que autoriza al cliente a gestionarla. Conocer el id de la reserva no basta: si bastara, cualquiera podría cancelar o ver reservas ajenas cambiando el id en la URL.
- Que alguien escriba el email de otra persona es un riesgo propio de reservar sin registro. El enlace solo llega a quien controla ese email, lo que limita el daño.
- Pendiente al modelar: si dos reservas con el mismo email son el mismo cliente o clientes distintos.

## Administradores

- Hay un conjunto de endpoints para clientes y otro protegido por autenticación para administradores. No hay jerarquía de roles.
- Los administradores gestionan pistas y reservas: pueden crear reservas sin pasar por la pasarela de pago y cancelarlas.
- Las acciones de administración quedan registradas (quién, qué y cuándo, con ids y sin datos personales), como medida de seguridad y para poder responder ante una incidencia.
- Las cuentas de administrador también son datos personales: entran en el registro de actividades.

## Mayoría de edad

- No pueden reservar menores.
- Durante la reserva, el cliente declara ser **mayor de edad (18 años)** con una casilla, y se guarda cuándo lo declaró. Los 18 años son una decisión deliberada: no se baja a 14 por ahora.
- Por qué 18 y no 14: los 14 años son la edad para consentir el tratamiento de datos en España, pero reservar implica contratar y pagar, y para eso hace falta ser mayor de edad.
- Es una medida razonable de diligencia, no una verificación de la edad.

## Información al cliente (política de privacidad)

- La política de privacidad se muestra **donde se recogen los datos**: el formulario de reserva del frontend o, mientras no haya frontend, la página de Checkout de Stripe.
- **Casilla de aceptación en Stripe Checkout** (comprobado en la documentación de Stripe):
  - Con `consent_collection: { terms_of_service: 'required' }`, Checkout muestra una casilla obligatoria. Su texto se personaliza con `custom_text.terms_of_service_acceptance.message`, que admite enlaces en Markdown.
  - Antes hay que configurar la URL de las condiciones en los datos públicos de la cuenta de Stripe. Si ahí se configura también la URL de la política de privacidad, Checkout la enlaza automáticamente.
  - **Requiere la cuenta activada.** En un sandbox de una cuenta sin activar, los datos públicos no se pueden editar ("Business details" pide activar la cuenta), así que `consent_collection` no se puede usar. En desarrollo se prueba el pago sin la casilla, y se añade cuando la cuenta esté activada y existan las URLs reales de condiciones y privacidad. Ver `docs/payments.es.md`.
  - Al completarse el pago, la sesión trae `consent.terms_of_service = 'accepted'`.
  - **Solo hay una casilla.** Los campos personalizados de Checkout son de texto, desplegable o numéricos, no casillas. Por eso la declaración de mayoría de edad tiene que ir en el texto de esa misma casilla (por ejemplo: "Acepto las [condiciones] y declaro ser mayor de 18 años"), o en un formulario propio antes de Checkout.
  - Stripe no permite que el texto personalizado contradiga o haga ambiguo el texto que genera Checkout.
- Lo recomendado es una primera capa breve junto al formulario (responsable, finalidad, derechos y enlace) y el texto completo enlazado.
- El backend no la muestra, pero sí debe hacer posible mostrarla. La URL de la política es configuración, no código.
- Para la reserva no hace falta casilla de consentimiento: la base legal es la ejecución del contrato y basta con informar.
- **Comunicaciones comerciales**: necesitan una casilla aparte y sin marcar. Hay una excepción para clientes existentes con productos similares, siempre que se ofrezca darse de baja. Fuera de alcance por ahora.

## Conservación y supresión

- **Facturas**: se guardan varios años por obligación legal (4 por la Ley General Tributaria y 6 por el Código de Comercio). Viven en el programa de facturación.
- **Reservas**: plazo de conservación pendiente de decidir. Pasado el plazo, se anonimizan.
- **Solicitud de supresión**: se anonimiza el cliente. No se borra lo que haya obligación legal de conservar.
- **Derechos de los clientes** (acceso, rectificación, supresión, oposición, portabilidad): hay que responder en un mes. Al principio se atienden a mano, por email; no hace falta construir endpoints todavía.

## Seguridad

- HTTPS y secretos en variables de entorno.
- Base de datos con cifrado en reposo (lo da el proveedor) y copias de seguridad.
- Endpoints de administración protegidos por autenticación.
- **Brechas de seguridad**: se notifican a la AEPD en un máximo de 72 horas. Hace falta un procedimiento, y los logs y el registro de acciones de administración sirven para detectarlas.

## Cookies

- Si solo hay cookies técnicas (sesión), no hace falta banner de cookies.
- Stripe Checkout está alojado en el dominio de Stripe, así que sus cookies no son nuestras.
- Si se añade analítica, hará falta banner y consentimiento.

## Pendiente

- Plazo de conservación de las reservas.
- Proveedor de alojamiento, de emails y de facturación (todos con región UE y DPA).
