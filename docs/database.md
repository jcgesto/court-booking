# Base de datos

Setup de PostgreSQL para desarrollo local. La conexión desde NestJS y el ORM se decidirán más adelante.

## Contenedor

Definido en `compose.yaml`:

- **Imagen** `postgres:18-alpine`. Está fijada la versión mayor: una 19 solo entra si se cambia a mano (ver "Actualizar PostgreSQL").
- **Puerto** `127.0.0.1:5432`: solo accesible desde la propia máquina, no desde la red local.
- **Volumen** `court-booking_postgres-data`, montado en `/var/lib/postgresql`.
- **Healthcheck** con `pg_isready`: indica cuándo PostgreSQL acepta conexiones.
- **Sin política de `restart`**: no arranca solo con Docker. Se levanta cuando se necesita.

### Comandos

| Acción | Comando |
| --- | --- |
| Levantar (y esperar a que esté sano) | `docker compose up -d --wait` |
| Parar sin borrar nada | `docker compose stop` o `docker compose down` |
| Consola SQL | `docker compose exec postgres psql -U <POSTGRES_USER> -d <POSTGRES_DB>` |
| **Borrar todos los datos** | `docker compose down -v`: irreversible, borra el volumen |

## Volumen y datos

- El contenedor es desechable; los datos viven en el volumen. Se puede destruir y recrear el contenedor (cambiar la configuración, actualizar a una versión menor) sin perder datos. Comprobado: una fila sobrevive a `docker compose down` + `up`.
- El volumen lo gestiona Docker y está en el disco virtual de Docker Desktop (`%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`), no en carpetas del proyecto. Ese fichero crece con los datos y no encoge solo.
- Solo dos cosas borran los datos: `docker compose down -v` y `docker volume rm court-booking_postgres-data`.
- Desde PostgreSQL 18, la imagen guarda los datos en `/var/lib/postgresql/<versión mayor>/docker` (hoy `/var/lib/postgresql/18/docker`). Por eso el volumen se monta en `/var/lib/postgresql` y no en la ruta antigua `.../data`: montado en la antigua, los datos se perderían.

## Actualizar PostgreSQL

- **Versión menor** (18.6 → 18.7): compatible. Basta con actualizar la imagen y recrear el contenedor.
- **Versión mayor** (18 → 19): el formato de los ficheros cambia y PostgreSQL se niega a arrancar sobre datos de otra versión mayor. Opciones:
  - `pg_dump` desde la 18 y restaurar en una 19 con volumen vacío (lo más sencillo);
  - `pg_upgrade`;
  - en desarrollo, recrear la base de datos desde las migraciones.

  La ruta por versión de la v18 permite que una 19 escriba al lado, en `19/docker`, sin pisar la 18.
- **Variante**: nos quedamos con Alpine. Pasar a Debian (`18`) puede dejar índices de texto inconsistentes, porque las dos ordenan el texto de forma distinta.

## Credenciales

- `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` vienen del `.env` (plantilla en `.env.example`). El `:?` del `compose.yaml` hace que falle con un error claro si falta alguna.
- **Solo se usan la primera vez**, cuando el volumen está vacío: crean el usuario (superusuario), su contraseña y la base de datos. Con datos existentes, la imagen las ignora.
- **Cambiar la contraseña en el `.env` no la cambia en la base de datos.** Hay que hacer también `ALTER ROLE <usuario> PASSWORD '...'`, o recrear el volumen.
- **Autenticación:**
  - Por red (aplicación y clientes gráficos, en `localhost:5432`): pide contraseña.
  - Desde dentro del contenedor (`docker compose exec postgres psql …`): no la pide, porque la imagen oficial lo configura así para el socket local. Solo puede hacerlo quien ya tiene acceso a Docker en la máquina.

### Conexión desde la aplicación

- Usará las mismas variables del `.env`, con host `localhost` y puerto `5432`. Si algún día la aplicación corriera en Docker Compose, el host sería `postgres`, el nombre del servicio.
- El formato (`DATABASE_URL` o variables sueltas) se decide con el ORM.

### Usuarios adicionales

Se crean con SQL, conectado como el superusuario:

```sql
CREATE ROLE app_user LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE court_booking TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
```

- Los usuarios se guardan dentro de PostgreSQL, en el volumen, no en ningún fichero del proyecto.
- Un usuario que deba existir siempre se crea con un script de inicialización o una migración, para que quede en el código.

## Pendiente antes de producción

- [ ] **La aplicación no debe conectarse con el superusuario.** En desarrollo usa el superusuario de `POSTGRES_USER` por comodidad. En producción, la aplicación tiene que usar un usuario con los permisos justos: lectura y escritura de datos, sin poder crear o borrar bases de datos ni gestionar usuarios. Es la misma idea que la clave restringida de Stripe. Las migraciones, que sí crean y modifican tablas, se ejecutan con otro usuario o en un paso aparte.
- [ ] Elegir ORM y definir cómo se conecta la aplicación (`DATABASE_URL` o variables sueltas).
- [ ] Base de datos desechable para los tests de integración: un contenedor sin volumen persistente, para que cada ejecución empiece limpia.
