# Roadmap

Trabajo pendiente, agrupado por prioridad. Cada item resume el análisis que hay detrás y las opciones consideradas, para poder retomarlo sin repetir la discusión.

- **Alta**: bloquea otro trabajo o deja el sistema en un estado incorrecto.
- **Media**: hoy no rompe nada, pero conviene hacerlo antes de que crezca lo que protege.
- **Baja**: mejoras sin urgencia.

## Alta

Nada todavía.

## Media

### Hacer privadas las reservas de la pista

**Problema.** `Court.activeAndPendingReservations` es un `readonly Reservation[]` público. `readonly` solo impide reasignar la propiedad: el código de fuera del agregado todavía puede hacer `push` o `splice` sobre el array, y puede llamar a cualquier método de una reserva (o de su pago) directamente, sin pasar por la pista. Nada en el compilador ni en el lint lo impide; pasar por la raíz es solo una convención.

**Por qué importa.** El agregado es la frontera de consistencia, y solo la raíz ve el conjunto, así que solo la raíz puede hacer cumplir las reglas sobre él (ver "Entities and value objects" en `docs/architecture.md`). Cambiar una reserva directamente hoy no rompe nada, porque sus métodos solo tocan su propio estado. Lo hará cuando haya reglas entre reservas (una lista de espera, límites por cliente) o eventos de dominio emitidos por la raíz: un cambio hecho sobre el hijo se las salta sin avisar. El bloqueo y el guardado ya funcionan por agregado (`court:<uuid>`, se guarda la pista entera), así que las operaciones también deberían entrar por la pista.

**Qué dice la literatura.**

- La guía de microservicios .NET de Microsoft (Order / OrderItem, eShopOnContainers): la colección de hijos es un campo privado expuesto como colección de solo lectura (`IReadOnlyCollection<OrderItem>`), las altas pasan por un método de la raíz (`AddOrderItem`) y `myOrder.OrderItems.Add(...)` está marcado como incorrecto. No impide que el código de fuera llame a los métodos propios de la entidad hija: esa parte la deja a la convención. Verificado en la guía.
- Eric Evans (*Domain-Driven Design*, *DDD Reference*): los objetos de fuera solo pueden guardar referencias a la raíz; la raíz puede pasar referencias a entidades internas solo para usarlas dentro de una misma operación; todas las invariantes del agregado tienen que cumplirse al confirmar un cambio. Citado de memoria, sin comprobarlo en el texto.
- Vaughn Vernon (*Implementing Domain-Driven Design*): relaciona los agregados con la ley de Demeter y con *tell, don't ask*: el cliente pide la operación a la raíz en lugar de navegar hasta sus hijos. Citado de memoria.
- Ninguno exige que las entidades hijas sean inalcanzables. Hasta dónde se puede imponer depende del lenguaje: visibilidad de paquete en Java, `internal` en C#. TypeScript no tiene ninguna de las dos.

**Opciones.**

1. **Colección privada, de solo lectura hacia fuera** (lo que hace la guía de Microsoft). El array pasa a ser un campo privado y la pista lo expone como `ReadonlyArray<Reservation>`. El código de fuera ya no puede añadir ni quitar reservas; todavía puede llamar a `reservation.expire()` sobre un elemento, que sigue siendo una convención. Cambio pequeño: quien lee la propiedad sigue funcionando.
2. **La opción 1 más un tipo de vista de solo lectura.** La pista mantiene `Reservation` internamente y expone sus reservas como una interfaz con sus datos (uuid, horas, estado, cliente, pago) y sin métodos que cambien estado; lo mismo para el pago que contiene. Así `tsc` rechaza `court.reservations[0].expire()`. Coste: los tests que cambian una reserva directamente tienen que pasar por métodos de la pista o construir la reserva ya en el estado que necesitan (por ejemplo, el test del repositorio que cancela una reserva y vuelve a guardar); el mapper tiene que leer a través de la vista o recibir la entidad completa de otra forma.
3. **Una regla de lint** que prohíba llamar a métodos de la reserva fuera de `domain/court/`. Descartada por ahora: difícil de expresar con `no-restricted-syntax` sin información de tipos, y frágil.

**Decisión.** Pendiente.

**Hecho cuando** la regla o convención acordada esté escrita en "Entities and value objects" de `docs/architecture.md` (y su gemelo `.es.md`), sea cual sea la opción elegida, incluida la de dejarlo solo como convención: que los hijos de un agregado solo cambian a través de la raíz, y cómo lo impone el código, si lo impone.

## Baja

Nada todavía.
