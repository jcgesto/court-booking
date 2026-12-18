# Imagen Docker

El backend se empaqueta como una imagen Docker que funciona igual en cualquier sitio, de modo que desplegarlo no depende del runtime de Node de la plataforma. Este documento trata solo de la imagen; el despliegue es otra tarea.

## Qué contiene la imagen

Dos etapas, en el `Dockerfile`:

- **Etapa de build**: instala con `pnpm install --frozen-lockfile --ignore-scripts`, ejecuta `pnpm build` y después borra `node_modules` e instala otra vez con `--prod --offline`, desde el almacén de pnpm, para que solo contenga las dependencias de producción. Instalar `--prod` sobre el `node_modules` completo no basta: quita los enlaces de primer nivel de las dependencias de desarrollo, pero deja sus paquetes en `node_modules/.pnpm`.
- **Etapa final**: solo `dist/`, el `node_modules` de producción y `package.json`. Sin compilador, sin código fuente, sin dependencias de desarrollo, sin pnpm. Se ejecuta como el usuario sin privilegios `node`, y los ficheros de la aplicación son de root, así que la aplicación solo puede leerlos.

Arranca con `CMD ["node", "dist/main.js"]` (forma exec): Node es el PID 1 y recibe `SIGTERM`, de modo que `enableShutdownHooks` en `main.ts` cierra el pool de la base de datos. Nunca lo arranques con `pnpm start` ni con un shell.

`/app/var/mail` es la única carpeta donde `node` puede escribir: `FileMailTransport` guarda ahí los emails (ver `email.module.ts`). Sus ficheros se quedan dentro del contenedor y se pierden al eliminarlo.

## Versiones

| Qué    | Dónde vive                                                                                                                        | Cómo actualizar         |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Node   | `.node-version`, la única fuente. CI lo lee con `node-version-file`; la imagen lo recibe por el argumento de build `NODE_VERSION` | Cambiar `.node-version` |
| Alpine | `ALPINE_VERSION` en el `Dockerfile`                                                                                               | Cambiarlo ahí           |
| pnpm   | `Dockerfile` y `.github/workflows/ci.yml`                                                                                         | Cambiar los dos         |

`NODE_VERSION` no tiene valor por defecto a propósito: sin él, la referencia del `FROM` no es válida y el build falla, en lugar de usar otro Node sin avisar. (Docker avisa con `InvalidDefaultArgInFrom` por lo mismo; el aviso es esperado.) La imagen base es la oficial de `node` en el espejo público de ECR (`public.ecr.aws/docker/library/node`), que evita los límites de descarga anónima de Docker Hub. Nunca uses una etiqueta flotante como `node:26`.

Toda instalación usa `--ignore-scripts`, así que una dependencia no puede ejecutar código al instalarse. Ninguna dependencia de la aplicación necesita un script de instalación (`pg` es JavaScript puro).

## Construir

```sh
docker build --build-arg NODE_VERSION="$(cat .node-version)" -t court-booking .
```

Opcionalmente, `--build-arg VERSION=<sha del commit>` fija la variable de entorno `VERSION` del contenedor, para que `docker inspect` diga de qué commit es. Nada en la aplicación la lee.

`.dockerignore` deja fuera del contexto de build `.env` y todo lo que la imagen no necesita, así que los secretos nunca acaban en una capa.

## Ejecutar

El contenedor necesita las variables de `.env.example`. Dentro del contenedor `localhost` es el propio contenedor, así que apunta el host de la base de datos a la máquina donde corre PostgreSQL (ver `compose.yaml`):

```sh
docker run --rm --env-file .env -e POSTGRES_HOST=host.docker.internal -p 3000:3000 court-booking
```

`PORT` vale 3000 por defecto (`main.ts`); las plataformas fijan el suyo. Páralo con `docker stop`: la aplicación cierra el pool de la base de datos y termina dentro del plazo de gracia de Docker.

## Decidido no hacer

- **Sin `--max-old-space-size`**: el límite de memoria depende de la instancia, así que lo fija la plataforma con `NODE_OPTIONS`.
- **Sin `python3 make g++`**: ninguna dependencia compila módulos nativos.
- **Sin certificados CA adicionales.**
- **Sin etapa `dev`**: el desarrollo y los tests se ejecutan sin Docker; `compose.yaml` solo levanta PostgreSQL.
- **Sin `ENV PORT`.**
- **Sin migraciones y sin `drizzle/`**: la imagen nunca aplica migraciones. Se aplican con `drizzle-kit`, una dependencia de desarrollo, desde un checkout del mismo commit (ver `docs/database.md`).

## CI

El job `docker` de `ci.yml` construye la imagen en cada pull request, sin publicarla, y comprueba que el usuario es `node`, que Node es la versión de `.node-version` y que `.env`, `src/`, `test/` y `typescript` no están en la imagen, ni como enlace de primer nivel ni en `node_modules/.pnpm`.
