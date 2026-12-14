# Pull requests

Cómo se entrega un cambio como pull request en este proyecto: qué comprobar antes de abrirla, cómo enlazar la tarea y cómo escribir su título y su descripción. Recoge solo las convenciones del proyecto, la abra quien la abra.

## Antes de abrirla

- Ejecuta `pnpm lint` (que también comprueba el formato), `pnpm check` y los tests relacionados con el cambio. La CI ejecuta todas las suites.
- Actualiza los documentos de `docs/` a los que afecta el cambio, en inglés y en español (`.es.md`), en la misma pull request.
- Si el trabajo viene de una issue, la descripción dice `Closes #<número>`, para que al fusionarla se cierre. Si solo se hace una parte, pon `Refs #<número>`, comenta en la issue lo que falta y dilo en la descripción.

## Commits

_Conventional commits_, en inglés, con un cuerpo breve que diga el porqué cuando el cambio no es trivial. Sin líneas de atribución a la IA (`Co-Authored-By`, "Generated with").

## Título

Un título de _conventional commit_, en inglés (`feat(reservations): …`). Las pull requests se fusionan con _squash_, así que el título pasa a ser el mensaje del commit en `master`.

## Descripción

El título y la descripción forman el commit del _squash_, así que escríbelos para quien lea el historial de `master`. Secciones, en este orden; omite las que no apliquen, salvo "How it was tested":

- **Summary**: qué cambia, funcionalmente, para quien usa la aplicación.
- **Task**: la issue que resuelve (`Closes #<número>`), o de dónde vino la petición.
- **What changes**: las piezas principales, en breve.
- **Design decisions**: las decisiones tomadas, las alternativas descartadas y por qué. Si una decisión salió de una conversación con el usuario, resúmela y di quién decidió qué.
- **Documentation**: qué documentos se actualizaron, o dónde se aparta el cambio de lo que dice un documento.
- **How it was tested**: los tests añadidos, qué comprobaciones y suites se ejecutaron y qué no se pudo verificar. Di lo que no se comprobó; no des a entender nunca que sí.
- **Risks**: migraciones de base de datos, variables de entorno nuevas, cambios incompatibles en la API, issues con la etiqueta `blocks-production` a las que afecta.
- **Out of scope**: lo que se vio pero no se hizo.

## Abrirla

Contra `master`, no como borrador salvo que se pida. Solo el usuario la fusiona.
