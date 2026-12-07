# Token de acceso a la reserva

Cómo se permite a un cliente, que no tiene cuenta, gestionar su reserva (verla o cancelarla). El requisito viene de "Reservation without registration" en `docs/privacy.md`: conocer el id de una reserva no debe bastar.

## El token

- **Un secreto aleatorio por reserva**: 32 bytes de `randomBytes` (`node:crypto`), codificados en base64url, unos 43 caracteres. No es un uuid: un uuid no está pensado para ser secreto y lleva menos bits aleatorios.
- **Solo se guarda su hash**: `createHash('sha256').update(token).digest('hex')`. El token en claro solo existe en memoria mientras se emite, y después solo en el email del cliente.
- **Comprobarlo** es calcular el hash del token recibido y compararlo con el guardado. El hash nunca se acepta como credencial: mandar el hash guardado da el hash del hash, que no coincide.

### Por qué un SHA-256 sin más, sin clave

- SHA-256 es de un solo sentido: la única forma de volver de un hash es probar candidatos, y con 256 bits aleatorios hay 2²⁵⁶. Leer la base de datos no da los tokens.
- Por eso tampoco necesita sal ni un algoritmo lento (bcrypt, argon2): esos son para contraseñas, que son cortas y adivinables.
- **Descartado: un HMAC con una clave secreta ("pepper").** Solo ayuda si se filtra la base de datos y no la clave; con tokens de 256 bits no añade nada, y es un secreto más que gestionar.
- **Descartado: tokens firmados sin guardar nada** (un HMAC del id de la reserva, o un JWT). Se ahorran la tabla, pero un token no se puede revocar sin cambiar la clave (lo que invalida todos), una clave filtrada permite a cualquiera fabricar un token para cualquier reserva, y la caducidad tiene que viajar dentro del token.

## Un token por reserva

Tabla `reservation_access_token`:

| Columna | |
| --- | --- |
| `reservation_uuid` | Clave primaria, y clave foránea a `reservation` |
| `token_hash` | SHA-256 del token, único |
| `created_at` | Cuándo se emitió |

- **Emitir es un upsert**: un token nuevo sustituye el hash anterior de la reserva, así que el token anterior deja de valer solo. No hay columna de estado ni nada que limpiar.
- **Reenviar el enlace es también la forma de revocar uno filtrado**: el token no se puede volver a mandar (solo se guarda su hash), así que se emite uno nuevo que lo sustituye.

## Cuándo se emite y cómo llega al cliente

- **Cuando se confirma el pago**, en el mismo paso que manda el email de confirmación: se genera el token, se guarda su hash y se manda el token, y después desaparece. Solo cuando el pago activa de verdad la reserva (lo dice `activateReservation`): un evento de pago repetido la encuentra ya activa, y ni emite un token nuevo ni manda un segundo email. No se puede emitir al hacer la reserva, porque el email se manda más tarde, cuando llega el webhook del pago, y para entonces el token en claro se habría perdido.
- **En el email**, el token va en el fragmento del enlace para gestionar la reserva: `{FRONTEND_BASE_URL}/court/{courtUuid}/reservation/{reservationUuid}#token=…`. El fragmento no se manda al servidor, así que no acaba en los registros de acceso ni en la cabecera `Referer`.
- **En cada petición**, el frontend lo manda en una cabecera, `X-Reservation-Token`. Nunca en la ruta ni en la query, y nunca en las URLs que pasan por Stripe (`success_url`), que Stripe guarda en sus registros.

## Cómo se comprueba

- **Una guarda de Nest** en los endpoints de cliente lee la cabecera y verifica el token contra la reserva de la ruta antes de que se ejecute el caso de uso.
- **Un token que falta o no coincide responde 404**, no 403, para que la respuesta no revele si la reserva existe.

## Cómo se modela

- **No es parte del dominio.** Ninguna regla de reservar pistas lo usa. La regla "solo quien hizo la reserva puede cancelarla" podría ser del dominio; cómo comprobamos quién pregunta, no. Si el token se sustituyera por un inicio de sesión, el dominio no cambiaría.
- **Pertenece a un subdominio genérico**, la identidad y el acceso, que tiene todo sistema y que no es el negocio (los subdominios central, de apoyo y genérico de Evans; Vernon lo modela como un contexto propio, "Identity and Access"). La pasarela de pago es el mismo caso.
- **Dentro de este contexto es asunto de la capa de aplicación**: los servicios de aplicación coordinan los casos de uso y lo que los rodea sin ser reglas del negocio, la seguridad incluida. Es un puerto de salida, como `PaymentGateway` o `LockManager`:

```ts
/** Port that defines how the secret tokens that let a customer manage their reservation are issued and checked. */
export abstract class ReservationAccessTokenStore {
  /** Creates a token for the reservation, stores only its hash and returns the token in clear. */
  abstract issue(reservationUuid: ReservationUuid): Promise<string>
  /** Whether the token belongs to the reservation. */
  abstract verify(reservationUuid: ReservationUuid, token: string): Promise<boolean>
}
```

- **Su adaptador** (`DrizzleReservationAccessTokenStore`) genera el token, calcula su hash y lee y escribe la tabla.

## Más adelante

- **Caducidad**: el token podría dejar de valer cuando la reserva ya ha pasado, comprobándolo con la propia reserva al verificar, sin columna nueva.
- **Reenviar el enlace** cuando el cliente lo pierde, pidiéndolo con su email.
- **Limitar los intentos** con `@nestjs/throttler`. Con 256 bits no hay fuerza bruta que frenar, pero es barato.
- **Cancelar una reserva no borra su token**, para que el cliente pueda seguir viéndola y el estado del reembolso.

## Decisiones

- **El token se entrega en el email de confirmación.** El caso de uso del pago completado lo emite y se lo pasa a `CustomerNotificationGateway.sendReservationConfirmed` (ver "Pasos" en `docs/reservation-flow.md`). Todavía no hay transporte de correo de producción, así que en desarrollo el email se escribe en `var/mail` (ver "Emails al cliente" en `docs/privacy.md`).
- **La guarda es `ReservationAccessTokenGuard`** (`presentation/http`), en los endpoints de cliente que muestran una reserva y la cancelan. Valida ella misma el `reservationUuid` de la ruta antes de llamar a `verify`, porque las guardas se ejecutan antes que los pipes de la ruta. Autentica y autoriza a la vez, porque un token por reserva es las dos cosas: cuando los administradores inicien sesión, las guardas resolverían quién pide y el caso de uso lo autorizaría (ver el [issue #6](https://github.com/jcgesto/court-booking/issues/6), "Authenticate administrators and log their actions").
- **El sufijo del fichero del puerto es `.store.ts`**: algo que guarda y comprueba valores sin ser el repositorio de un agregado (ver "File names" en `docs/architecture.md`).
