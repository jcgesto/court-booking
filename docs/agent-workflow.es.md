# Flujo de los agentes

Cómo los agentes de IA llevan una tarea desde un issue hasta una pull request mergeada: dónde viven las tareas, qué hace cada skill, quién decide qué, y cómo se pregunta y se avisa al usuario. El orquestador que encadena los pasos aún se está diseñando, ver "Orquestador" y "Decisiones pendientes". Las skills están en `.claude/skills/`.

## Tareas

- **Cada tarea es un issue** del repositorio. Su cuerpo es la fuente de verdad: el problema, las opciones consideradas, las decisiones y cuándo está hecha.
- **Los issues son elementos del [Project court-booking](https://github.com/users/jcgesto/projects/1)**, con dos campos:
  - **Priority**: High, Medium, Low.
  - **Status**, el paso en el que está la tarea:

| Status | Significado | Lo pone |
| --- | --- | --- |
| Backlog | Aún no está lista para el agente | GitHub, al añadirse el issue |
| Ready | El agente puede cogerla | El usuario |
| In progress | El agente trabaja en ella; también es el candado (ver "Un agente a la vez") | El orquestador |
| Needs you | El agente espera una respuesta del usuario | El orquestador |
| In review | Su pull request está lista para revisar | El orquestador |
| Done | Su pull request se mergeó, o se cerró | GitHub, al cerrarse el issue |

- **Solo el usuario pasa un issue a Ready.** Muchas tareas dejan decisiones abiertas; el agente solo coge lo que el usuario ha dicho que está listo.
- **`blocks-production`** es una etiqueta, no un estado: la tarea tiene que estar hecha antes de que la aplicación pase a producción.
- **Las automatizaciones del Project** (se configuran en su página web, no por la API): los issues del repositorio se añaden solos, entran como Backlog y pasan a Done al cerrarse. "Pull request linked to issue" está desactivada, porque una pull request borrador pasaría su issue a In review mientras el agente aún trabaja.
- **Una pull request cierra su issue** con `Closes #<número>` en su descripción.

## Skills

- **`implement-task`**, con un número de issue: lee el issue y los documentos que lo cubren, trabaja en un worktree, escribe primero los tests y pasa a `open-pull-request`. Con un número de pull request, corrige lo que pidió la revisión.
- **`open-pull-request`**: ejecuta los checks, actualiza los documentos y abre la pull request, que dice `Closes #<número>`.
- **`review-pull-request`**: un subagente con el contexto limpio revisa la pull request y la sesión que ejecuta la skill pone una etiqueta de veredicto:
  - `approved`, con un comentario cuya primera línea es `Approved at <sha>`;
  - `changes-requested`, señalando los comentarios en línea;
  - `needs-user`, cuando el cambio toca algo que decide el usuario (datos personales, pagos, autenticación, `blocks-production`, migraciones que borran datos, cómo trabajan los agentes), se aparta de un documento o deja una decisión abierta.
- **`merge-pull-request`**: mergea solo el SHA aprobado, con todos los checks en verde, y después borra el worktree y la rama local. Mientras el usuario mergea a mano, solo limpia.

## Decisiones

### Un agente a la vez

Solo hay una tarea en curso a la vez. Dos agentes competirían por el uso del plan Pro, chocarían al mergear y en las migraciones de base de datos, y compartirían el PostgreSQL local. La concurrencia puede llegar después, cuando el flujo con un solo agente funcione.

### Worktrees

- **El agente trabaja en un worktree de Claude Code** (`EnterWorktree`), en `.claude/worktrees/`, para no tocar la carpeta del usuario. Git, `tsc` y Vitest ignoran esa carpeta.
- **`.worktreeinclude`** copia `.env` y `.claude/settings.local.json` a cada worktree nuevo.
- **Las dependencias se instalan copiando** (`pnpm install --package-import-method copy`). Por defecto pnpm enlaza (hard links) los ficheros de su almacén, así que el worktree los comparte con la carpeta principal; en Windows, un fichero que algún proceso tiene cargado, como el servidor de oxlint del editor, no se puede borrar con ninguno de sus nombres, y el worktree no se podría borrar.
- **Borrar un worktree**: `git worktree remove` dice que ha ido bien y aun así deja los junctions que pnpm pone en `node_modules`, así que la limpieza comprueba que la carpeta ha desaparecido y borra lo que quede con `cmd /c rmdir /s /q`, que no sigue los junctions.
- **La base de datos es el contenedor de la carpeta principal.** Docker Compose nombra el proyecto según la carpeta, así que `docker compose` desde un worktree levantaría un segundo PostgreSQL en el mismo puerto.

### Revisión

- **Revisa otro agente, nunca el que escribió el cambio**, para que la revisión no herede el razonamiento del autor.
- **La aprobación va ligada a un commit.** Un push después de la revisión la deja caducada, y el merge comprueba que el SHA aprobado es el último.
- **La revisión no bloquea el merge por sí sola**: no es un check obligatorio. Los checks del CI sí.

### De momento mergea el usuario

El agente lleva la tarea hasta `approved` y el usuario mergea desde GitHub. Tras 10 a 15 tareas, el usuario compara lo que aprobó la revisión con lo que habría aprobado él. Si la revisión acierta, el agente mergea solo los cambios de bajo riesgo (`refactor`, `docs`, `test`, sin migraciones), y `needs-user` le deja el resto al usuario. Así llegaron a ello los equipos que dejan mergear a los agentes: midiendo antes la revisión automática.

Para no estar de acuerdo con una aprobación, el usuario cambia la etiqueta a `changes-requested` y comenta por qué. Contándolas se obtiene la medida.

### Avisos y respuestas desde el móvil

- El agente avisa al usuario con la herramienta `PushNotification` cuando necesita una decisión y cuando se aprueba una pull request.
- **Un aviso solo llega al móvil si la sesión tiene Remote Control encendido**, y solo entonces el usuario puede abrir la sesión en la app de Claude y contestar desde allí.
- **Una sesión lanzada por otra sesión, o por una tarea programada, arranca con Remote Control apagado**, aunque en la app esté activado "Connect new sessions to Remote Control": ese ajuste solo cubre las sesiones que abre el usuario. Probado el 2026-12-07: el aviso no se envió ("Remote Control inactive") hasta que otra sesión le encendió Remote Control, y entonces llegó al móvil.
- **Por eso, quien lanza la sesión de una tarea le enciende Remote Control** antes de que trabaje.
- El subagente que revisa no tiene la herramienta `PushNotification`: avisa la sesión que ejecuta la revisión.

### Corregir una pull request

Cuando la revisión pide cambios, **corrige la sesión que escribió la pull request**: sigue en su worktree y recuerda lo que hizo. `implement-task` con un número de pull request es solo para cuando esa sesión ya no existe.

## Orquestador

En diseño. Lo decidido:

- **Es una skill**, que de momento se lanza a mano (`/orchestrate`, o con un número de issue) y más adelante la lanzará un job programado.
- **Una sesión por tarea.** El orquestador lanza la sesión de la tarea, le enciende Remote Control, anota en un comentario del issue qué sesión la lleva y archiva la sesión cuando la tarea termina. Archivarla también cierra los procesos que impedirían borrar su worktree.
- **Cada ejecución mira el estado y hace el siguiente paso**, y sigue mientras pueda, hasta que el siguiente movimiento es del usuario. El estado está en GitHub, así que una ejecución que se corta a mitad la retoma la siguiente:
  1. Una tarea en curso, en revisión o esperando al usuario: su siguiente paso.
     - Su pull request no tiene veredicto: revisarla.
     - `changes-requested`: pedir a la sesión de la tarea que corrija.
     - `approved`: avisar al usuario para que la mergee.
     - Mergeada: limpiar y archivar la sesión.
     - Needs you: si el usuario ha contestado, seguir.
  2. Si no hay ninguna, la tarea Ready de mayor prioridad: pasarla a In progress, lanzar su sesión y anotarla en el issue.
- **La pull request se abre al empezar, como borrador**, para que el trabajo se vea desde el primer minuto: la sesión de la tarea hace un commit vacío ("start work on #<número>"), porque GitHub no abre una pull request sin cambios, y la marca como lista al terminar. El squash del merge elimina ese commit. Entonces el orquestador pasa el issue a In review.

## Decisiones pendientes

- **Cómo distingue el orquestador la sesión de una tarea atascada de una que sigue trabajando**, para relanzarla.
- **Dónde pregunta el agente antes de que haya pull request**: en la sesión, contestando por Remote Control, o en un comentario del issue.
- **Si una sesión programada puede encender Remote Control** en sí misma o en las sesiones que lanza. Solo se ha probado a encenderlo desde una sesión abierta por el usuario.
- **Si los hallazgos opcionales de la revisión cuentan como cambios a pedir.**
- **El job programado** que lanza el orquestador.
- **Cuándo puede mergear el agente solo**, tras medir la revisión.
