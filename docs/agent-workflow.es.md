# Flujo de los agentes

Cómo los agentes de IA llevan una tarea desde un issue hasta una pull request mergeada: dónde trabajan, dónde viven las tareas, qué hace cada skill, quién decide qué, y cómo se pregunta y se avisa al usuario. El diseño pasó del ordenador del usuario a sesiones de Claude Code en la nube; las skills de `.claude/skills/` aún describen el flujo local hasta que se adapten (ver "Trabajo pendiente").

## Dónde trabajan los agentes

**En sesiones de Claude Code en la nube**, una sesión por tarea, cada una en su propia máquina virtual. El requisito que lo decidió: cuando un agente se bloquea, al usuario le llega un aviso al móvil y le contesta en esa misma sesión desde la app de Claude, para que el agente siga.

En el ordenador del usuario no se podía cumplir. Una sesión solo llega al móvil con Remote Control encendido, y las pruebas del 2026-12-07 mostraron:

- Una sesión abierta por una tarea programada no puede encender su propio Remote Control: la app pide aprobación cada vez ("Allow once" es la única opción), y no hay nadie delante del ordenador.
- Una sesión programada no tiene herramienta para abrir otras sesiones.
- Un turno de una sesión del propio usuario que arranca un temporizador tampoco puede abrir sesiones: la app solo abre sesiones cuando lo pide el usuario con sus palabras.

En una sesión en la nube, el usuario abre la sesión desde la app de Claude en el móvil sin Remote Control, y `PushNotification` llega al móvil. Probado: el aviso llegó y la respuesta desde el móvil llegó a la sesión.

## Tareas

- **Cada tarea es un issue** del repositorio. Su cuerpo es la fuente de verdad: el problema, las opciones consideradas, las decisiones y cuándo está hecha.
- **Su estado y su prioridad son etiquetas del issue.** Una sesión en la nube no puede usar los Projects de GitHub (ver "GitHub desde la nube"), así que no hay Project. La prioridad es `priority:high`, `priority:medium` o `priority:low`.
- **Para ver los issues abiertos por prioridad**, filtra por etiqueta: [alta](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Ahigh), [media](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Amedium), [baja](https://github.com/jcgesto/court-booking/issues?q=is%3Aissue+is%3Aopen+label%3Apriority%3Alow).

| Etiqueta | Significado | La pone |
| --- | --- | --- |
| (ninguna) | Backlog: aún no está lista para el agente | — |
| `status:ready` | El agente puede cogerla. Ponerla arranca la sesión en la nube de la tarea | El usuario |
| `status:in-progress` | El agente trabaja en ella | El agente, al empezar |
| `status:needs-you` | El agente espera una respuesta del usuario | El agente, al preguntar |
| `status:in-review` | Su pull request está aprobada y espera a que el usuario la mergee | El agente, al terminar |
| (issue cerrado) | Hecha | GitHub, al mergearse la pull request |

- **Solo el usuario pone `status:ready`.** Muchas tareas dejan decisiones abiertas; el agente solo coge lo que el usuario ha dicho que está listo.
- **`blocks-production`** es una etiqueta, no un estado: la tarea tiene que estar hecha antes de que la aplicación pase a producción.
- **Una pull request cierra su issue** con `Closes #<número>` en su descripción.

## Cómo se ejecuta una tarea

1. **Arranque.** El usuario pone `status:ready` en un issue. Una tarea programada en la nube, con un disparador de GitHub sobre esa etiqueta, abre una sesión en la nube para el issue. Si se ha llegado al límite de tareas en curso, la sesión termina sin trabajar y el issue espera (ver "Cuántos agentes a la vez").
2. **Trabajo.** La sesión pasa el issue a `status:in-progress`, abre una pull request borrador para que el trabajo se vea desde el principio, escribe primero los tests, luego el código, y ejecuta los checks.
3. **Revisión.** Marca la pull request como lista y pide a un subagente que la revise (ver "Revisión").
4. **Corrección.** Si la revisión pide cambios, la misma sesión los corrige y pide una nueva revisión, hasta 3 rondas. Si tras la tercera sigue pidiendo cambios, para y se lo pasa al usuario, como con `needs-user`.
5. **Entrega.** Con `approved`, pasa el issue a `status:in-review` y avisa al usuario para que mergee.
6. **Merge.** El usuario ejecuta la skill `merge-pull-request` (ver "De momento mergea el usuario").
7. **Siguiente.** El merge cierra el issue, y un disparador de GitHub sobre los issues cerrados abre una sesión que coge el issue `status:ready` de mayor prioridad.

Todo en una sola sesión: la sesión que escribió el código lo corrige, y recuerda qué hizo y por qué.

## Skills

- **`implement-task`**, con un número de issue: lee el issue y los documentos que lo cubren, escribe primero los tests y pasa a `open-pull-request`. Con un número de pull request, corrige lo que pidió la revisión; es para cuando la sesión de la tarea ya no existe.
- **`open-pull-request`**: ejecuta los checks, actualiza los documentos y abre la pull request, que dice `Closes #<número>`.
- **`review-pull-request`**: un subagente con el contexto limpio revisa la pull request, y la sesión que ejecuta la skill pone una etiqueta de veredicto en la pull request:
  - `approved`, con un comentario cuya primera línea es `Approved at <sha>`;
  - `changes-requested`, señalando los comentarios en línea;
  - `needs-user`, cuando el cambio toca algo que decide el usuario (datos personales, pagos, autenticación, `blocks-production`, migraciones que borran datos, cómo trabajan los agentes), se aparta de un documento o deja una decisión abierta.
- **`merge-pull-request`**: mergea solo el SHA aprobado, con todos los checks en verde, y limpia.

## Decisiones

### Revisión

- **Revisa otro agente, nunca el que escribió el cambio.** Un subagente empieza con el contexto vacío y solo sabe lo que dice su encargo, así que la revisión no hereda el razonamiento del autor. Devuelve sus hallazgos y desaparece.
- **La aprobación va ligada a un commit.** Un push después de la revisión la deja caducada, y el merge comprueba que el SHA aprobado es el último. La única excepción es actualizar la rama con `master` sin conflictos (ver "Actualizar una pull request antes del merge").
- **La revisión no bloquea el merge por sí sola**: no es un check obligatorio. Los checks del CI sí.

### De momento mergea el usuario

El agente lleva la tarea hasta `approved`; después el usuario ejecuta `/merge-pull-request <número>`, que mergea y limpia. Tras 10 a 15 tareas, el usuario compara lo que aprobó la revisión con lo que habría aprobado él. Si la revisión acierta, el agente mergea solo los cambios de bajo riesgo (`refactor`, `docs`, `test`, sin migraciones), y `needs-user` le deja el resto al usuario. Así llegaron a ello los equipos que dejan mergear a los agentes: midiendo antes la revisión automática.

Para no estar de acuerdo con una aprobación, el usuario cambia la etiqueta a `changes-requested` y comenta por qué. Contándolas se obtiene la medida.

### Actualizar una pull request antes del merge

Si `master` ha avanzado desde que se aprobó la pull request, `merge-pull-request` actualiza antes la rama:

- **Mezclando `master` en ella, no con rebase.** El endpoint REST `update-branch` de GitHub lo hace en los servidores de GitHub: sin force push, y funciona desde la nube. El merge con squash deja ese commit de mezcla fuera del historial de `master`.
- **Si mezcla sin conflictos, la pull request se mergea cuando los checks vuelven a pasar, sin nueva revisión**, aunque el último commit ya no sea el aprobado. Lo decidió el usuario: con pocas tareas a la vez, `master` rara vez avanza mientras una pull request espera, y los checks pillan la mayoría de los choques. Los tests no pillan todos los choques entre dos cambios que se mezclan bien como texto.
- **Si hay conflictos**, la skill no los resuelve: la pull request vuelve a la sesión de la tarea, que la corrige y pide una nueva revisión.
- La sesión espera a los checks.

### Preguntas y avisos

- **El agente pregunta en su sesión**, sea cual sea la pregunta, y pasa el issue a `status:needs-you`. El usuario contesta en la sesión, desde el móvil o desde el ordenador.
- **Avisa al usuario con la herramienta `PushNotification`** cuando pregunta y cuando se aprueba una pull request. La herramienta puede no enviarlo si el usuario ya está mirando la sesión, o si los avisos están desactivados; su resultado lo dice.
- El subagente que revisa no tiene la herramienta `PushNotification`: avisa la sesión que ejecuta la revisión.

### GitHub desde la nube

Todas las llamadas a GitHub desde una sesión en la nube pasan por un proxy de Anthropic, que mantiene las credenciales de GitHub del usuario fuera de la máquina virtual. Probado en una sesión en la nube:

- **La API GraphQL de GitHub se rechaza** con un 403, y un token propio en `GH_TOKEN` no lo evita. `gh issue` y `gh pr` usan GraphQL, así que también fallan.
- **La API REST funciona**: `gh api repos/{owner}/{repo}/...` lee y cambia issues, pull requests, etiquetas y comentarios.
- **Los Projects de GitHub no se pueden usar**: solo existen en GraphQL. Por eso el estado es una etiqueta.
- La app de Claude para GitHub tiene que estar instalada en el repositorio para que arranquen las sesiones en la nube.

### El entorno de la nube

Probado en una sesión en la nube: PostgreSQL 18 en Docker funciona y las migraciones se aplican. Para ejecutar los tests, el entorno necesita:

- **Node 26**, por `Temporal` (ver "Dates and times" en `docs/architecture.md`). La máquina virtual trae Node 22, y la mayoría de los tests fallan con `Temporal is not defined`. Va en el script de arranque del entorno, que se ejecuta como administrador antes de que empiece la sesión y cuyo resultado se guarda.
- **Docker arrancado a mano** (`sudo dockerd`): está instalado pero no en marcha. Los procesos que deja en marcha el script de arranque no se guardan, así que un hook `SessionStart` en `.claude/settings.json` arranca Docker y PostgreSQL en cada sesión.
- **La imagen de PostgreSQL sin el límite de Docker Hub.** Docker Hub contestó una vez con `429 Too Many Requests`; la misma imagen oficial está en `public.ecr.aws/docker/library/postgres`.

### Cuántos agentes a la vez

De momento, como mucho 1 tarea en curso. El límite es un número en la skill que lo comprueba, así que cambiarlo es un commit.

- **Por qué hay límite**: el uso del plan Pro va por ventanas de 5 horas, y varias sesiones a la vez lo agotan y se paran todas hasta que se renueva; y las pull requests en paralelo pueden tocar los mismos ficheros o añadir migraciones a la vez. En la nube cada sesión tiene su propia base de datos, así que eso ya no es un motivo.
- **Cómo se cumple**: el disparador abre una sesión por cada issue que recibe `status:ready`. Esa sesión cuenta primero los issues con `status:in-progress`; si se ha llegado al límite, termina sin trabajar y deja el issue en `status:ready`. Cuando se cierra un issue, una sesión coge el siguiente (paso 7 de "Cómo se ejecuta una tarea").

## Decisiones pendientes

- **Cómo distinguir una sesión que se paró o murió de una que sigue trabajando, y cómo abrirla.** Propuesta: la sesión comenta en el issue un enlace a sí misma al empezar, y una tarea en la nube cada hora avisa al usuario de los issues en `status:in-progress` sin commits ni comentarios desde hace 2 horas. Sin comprobar: si una sesión puede conocer su propio enlace.
- **Si los hallazgos opcionales de la revisión cuentan como cambios a pedir.**
- **Dónde ejecuta el usuario `merge-pull-request`**: en una sesión local o en una sesión en la nube.
- **Cuándo puede mergear el agente solo**, tras medir la revisión.

## Trabajo pendiente

1. Configurar el entorno de la nube y comprobarlo con una sesión de prueba. Sin comprobar todavía: si el dominio desde el que se descarga Node 26 está permitido por defecto, cómo distingue el hook `SessionStart` la nube del ordenador del usuario, y si la imagen de `public.ecr.aws` también funciona en local.
2. Adaptar las skills: `gh api` en lugar de `gh issue` y `gh pr`, sin worktrees, las etiquetas de estado, el límite de tareas en curso, la pull request borrador al empezar, el límite de 3 rondas de revisión y la actualización de la rama antes del merge.
3. Crear las etiquetas de estado y las tareas programadas en la nube que arrancan con `status:ready` y con un issue cerrado, y llevar un issue real de punta a punta. Sin comprobar todavía: el disparador sobre issues cerrados.
