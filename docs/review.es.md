# Revisión

Qué comprueba la revisión de una pull request en este proyecto, y qué cambios debe mirar el usuario con atención antes de fusionarla. Recoge solo los criterios del proyecto, revise quien revise.

## Quién revisa

Nunca quien escribió el cambio: la revisión no debe heredar el razonamiento del autor. Revisa un agente con el contexto limpio. El veredicto vale para el commit revisado; si la pull request avanza, necesita otra revisión.

## Qué comprobar

- La descripción sigue `docs/pull-requests.md`.
- El cambio frente a los documentos de `docs/` que lo cubren y las reglas de `.claude/rules/` de los ficheros que toca.
- El comportamiento nuevo tiene tests que fallarían sin él, y la descripción dice qué no se verificó.
- Bugs: casos que el código no trata y comportamientos que contradicen la tarea.

Pide un cambio solo por lo que debe cambiar: un bug, una regla o un documento incumplidos, algo que la tarea pedía y falta o está mal. Deja fuera las cuestiones de gusto.

## Lo que debe decidir el usuario

Pregunta al usuario, en vez de decidir, cuando algo de la revisión no está claro, una decisión no la cubre `docs/` o el cambio se aparta de un documento.

## Cambios delicados

No son motivo para pedir cambios, pero el usuario debe mirarlos con atención antes de fusionar. La revisión dice cuáles toca el cambio:

- Datos personales (ver `docs/privacy.md`).
- Pagos o Stripe.
- Autenticación, o el token de acceso a la reserva.
- Una migración que borra o reescribe datos.
- Cómo trabajan los agentes: `CLAUDE.md`, `AGENTS.md`, `.claude/` o la CI de `.github/`.
- Una issue con la etiqueta `blocks-production`.
