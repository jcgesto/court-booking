# court-booking

Aplicación para gestionar alquileres de pistas: reservar una superficie durante un tramo de tiempo. Empieza con pistas de tenis y deportes de raqueta, pero el modelo es genérico.

@AGENTS.md

## Principio

Este fichero contiene solo lo que ningún otro mecanismo puede aplicar. El proyecto empieza sin reglas: se añaden cuando hacen falta, cada una en su sitio. Una regla ligada a un tipo de fichero va en `.claude/rules/` con `paths:`; una ligada a un momento concreto, en `.claude/skills/`; una comprobable por script, en un hook o en oxlint. Este fichero es el último recurso.

## Comandos

- Compilar: `pnpm build`
- Comprobar tipos: `pnpm check`
- Lint: `pnpm lint` (oxlint). Formato: `pnpm format` (Prettier)
- Tests unitarios: `pnpm test` (Vitest, `*.spec.ts`). E2E: `pnpm test:e2e` (`test/*.e2e-spec.ts`)
- Tests de integración: `pnpm test:int` (`src/**/*.int-spec.ts`, contra PostgreSQL; necesita el contenedor levantado). Ver `docs/database.md`
- Un fichero de test concreto: `pnpm exec vitest run <ruta>`
- Base de datos local (PostgreSQL en Docker): `docker compose up -d --wait`. Migraciones (Drizzle): `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:check`. Ver `docs/database.md`

Los hooks del proyecto formatean y lintean cada `.ts` editado y ejecutan `pnpm check` antes de dar una tarea por terminada.
Tras un cambio, ejecuta solo los tests relacionados; pregunta antes de lanzar la suite completa.

## Arquitectura

- NestJS 12, ESM, TypeScript estricto. PostgreSQL más adelante (aún sin configurar).
- Diseño orientado al dominio (DDD), organizado por módulos de contexto con capas `domain`, `application`, `infrastructure` y `presentation`. La regla de dependencias entre capas la comprueba oxlint. Ver `docs/architecture.md`.

## Git

- La rama principal es `master`.

## Comportamiento del agente

- Si el enfoque que propongo tiene una alternativa claramente mejor, dilo antes de implementar.
- Si detectas un patrón que merecería ser una regla, propón dónde ponerla (rule, skill, hook o lint) y espera mi aprobación antes de escribirla.
