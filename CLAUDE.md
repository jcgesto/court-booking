# court-booking

Aplicación para gestionar alquileres de pistas: reservar una superficie durante un tramo de tiempo. Empieza con pistas de tenis y deportes de raqueta, pero el modelo es genérico.

@AGENTS.md

## Principio

El código es lo que más pesa en cómo escribe un agente: copia lo que ve. El proyecto empieza sin reglas y se añaden cuando hacen falta. Una convención se aplica en este orden:

1. **Código.** El código existente la cumple. Al adoptar una convención, primero se corrigen los ficheros que la incumplen, para que no quede ningún mal ejemplo que copiar.
2. **Lint o hook.** Si se puede comprobar, la aplica una regla de oxlint o un hook. Su mensaje dice qué hacer y remite al documento.
3. **Prosa, al final.** `docs/` explica el porqué y los límites de cada regla, sin repetir lo que comprueba el lint. Lo que el lint no ve va en `.claude/rules/` con `paths:` si está ligado a un tipo de fichero, o en `.claude/skills/` si está ligado a un momento concreto. Este fichero es el último recurso.

## Comandos

- Compilar: `pnpm build`
- Comprobar tipos: `pnpm check`
- Lint: `pnpm lint` (oxlint). Formato del TypeScript: `pnpm format`, que aplica las correcciones de oxlint, reglas de estilo de `@stylistic` incluidas. Prettier solo formatea Markdown, JSON y YAML
- Todos los tests: `pnpm test` (unitarios, integración y e2e, en ese orden; necesita el contenedor levantado)
- Tests sin dependencias externas: `pnpm test:unit` (Vitest, `*.spec.ts`)
- Tests de integración: `pnpm test:int` (`*.int-spec.ts`, contra PostgreSQL; necesita el contenedor levantado). Ver `docs/database.md`
- Tests e2e: `pnpm test:e2e` (`*.e2e-spec.ts`, la aplicación entera contra PostgreSQL; necesita el contenedor levantado)
- Todos los tests viven junto al fichero que prueban; el sufijo indica qué necesitan (ver "File names" en `docs/architecture.md`)
- Un fichero de test concreto: `pnpm exec vitest run <ruta>`
- Base de datos local (PostgreSQL en Docker): `docker compose up -d --wait`. Migraciones (Drizzle): `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:check`. Ver `docs/database.md`
- Imagen Docker del backend: `docker build --build-arg NODE_VERSION="$(cat .node-version)" -t court-booking .`. Ver `docs/docker.md`

Los hooks del proyecto formatean y lintean cada `.ts` editado y ejecutan `pnpm check` antes de dar una tarea por terminada.
Tras un cambio, ejecuta solo los tests relacionados; pregunta antes de lanzar la suite completa.

## Arquitectura

- NestJS 12, ESM, TypeScript estricto. PostgreSQL 18 en Docker, con Drizzle (ver `docs/database.md`).
- Diseño orientado al dominio (DDD), organizado por módulos de contexto con capas `domain`, `application`, `infrastructure` y `presentation`. La regla de dependencias entre capas la comprueba oxlint. Ver `docs/architecture.md`.

## Git

- La rama principal es `master`.

## Comportamiento del agente

- Si el enfoque que propongo tiene una alternativa claramente mejor, dilo antes de implementar.
- Si detectas un patrón que merecería ser una regla, propón cómo aplicarla siguiendo ese orden (corregir el código, luego lint o hook, luego prosa) y espera mi aprobación antes de escribirla.

### Documentos del proyecto

Las decisiones del proyecto están en `docs/`. Antes de escribir o cambiar código, lee la sección que corresponde a la tarea, aunque creas recordarla:

- Código de cualquier capa: `docs/architecture.md` (capas, regla de dependencias, entidades y objetos valor, nombres de ficheros).
- Tests de cualquier tipo: `docs/architecture.md`, sección "Testing strategy".
- Fechas y horas: `docs/architecture.md`, sección "Dates and times".
- Concurrencia y bloqueos: `docs/architecture.md`, sección "Concurrency".
- Base de datos, migraciones y tests de integración: `docs/database.md`.
- Imagen Docker, versiones de Node, Alpine y pnpm: `docs/docker.md`.
- Datos personales: `docs/privacy.md`.
- Stripe y pagos: `docs/payments.md`.
- Flujo de reserva y pago (retención de la pista, autorización y captura, estados): `docs/reservation-flow.md`.
- Reembolsos (cómo funcionan en Stripe, estados y eventos, decisiones pendientes): `docs/refund-flow.md`.
- Token de acceso del cliente a su reserva (cómo se genera, guarda y comprueba): `docs/reservation-access-token.md`.
- Abrir una pull request (comprobaciones, título, descripción): `docs/pull-requests.md`.
- Revisar una pull request (qué comprobar, qué cambios son delicados): `docs/review.md`.

Lee la versión en inglés, que es la fuente de verdad, y solo la sección que necesites.

Si lo que pido contradice un documento, o el documento no cubre el caso o es ambiguo, dímelo antes de actuar: cita la sección y espera a que confirme qué hacer. Si decido apartarme del documento, propón actualizarlo en el mismo cambio para que no quede desfasado.
