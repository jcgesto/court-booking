# Docker image

The backend is packaged as a Docker image that runs the same anywhere, so deploying it does not depend on the hosting platform's Node runtime. This document is about the image only; deploying it is a separate task.

## What the image holds

Two stages, in the `Dockerfile`:

- **Build stage**: installs with `pnpm install --frozen-lockfile --ignore-scripts`, runs `pnpm build`, then deletes `node_modules` and installs again with `--prod --offline`, from pnpm's store, so that it holds only the production dependencies. Installing `--prod` over the full `node_modules` is not enough: it removes the dev dependencies' top-level links but leaves their packages in `node_modules/.pnpm`.
- **Final stage**: only `dist/`, the production `node_modules` and `package.json`. No compiler, no source, no dev dependencies, no pnpm. It runs as the unprivileged `node` user, and the application files belong to root, so they are read-only for the app.

It starts with `CMD ["node", "dist/main.js"]` (exec form): Node is PID 1 and receives `SIGTERM`, so `enableShutdownHooks` in `main.ts` closes the database pool. Never start it through `pnpm start` or a shell.

`/app/var/mail` is the only folder `node` can write to: `FileMailTransport` writes emails there (see `email.module.ts`). Its files stay inside the container and are lost when it is removed.

## Versions

| What   | Where it lives                                                                                                                      | How to upgrade         |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Node   | `.node-version`, the only source. CI reads it with `node-version-file`; the image gets it through the `NODE_VERSION` build argument | Change `.node-version` |
| Alpine | `ALPINE_VERSION` in the `Dockerfile`                                                                                                | Change it there        |
| pnpm   | `Dockerfile` and `.github/workflows/ci.yml`                                                                                         | Change both            |

`NODE_VERSION` has no default on purpose: without it the `FROM` reference is invalid and the build fails, instead of silently using another Node. (Docker warns `InvalidDefaultArgInFrom` for the same reason; the warning is expected.) The base image is the official `node` image from the ECR public mirror (`public.ecr.aws/docker/library/node`), which avoids Docker Hub's anonymous pull limits. Never use a floating tag such as `node:26`.

Every install uses `--ignore-scripts`, so a dependency cannot run code while it installs. No dependency of the app needs an install script (`pg` is pure JavaScript).

## Build

```sh
docker build --build-arg NODE_VERSION="$(cat .node-version)" -t court-booking .
```

Optionally, `--build-arg VERSION=<commit sha>` sets the `VERSION` environment variable of the container, so `docker inspect` says which commit it is. Nothing in the app reads it.

`.dockerignore` keeps `.env` and everything else the image does not need out of the build context, so secrets never end up in a layer.

## Run

The container needs the variables of `.env.example`. Inside the container `localhost` is the container itself, so point the database host at the machine running PostgreSQL (see `compose.yaml`):

```sh
docker run --rm --env-file .env -e POSTGRES_HOST=host.docker.internal -p 3000:3000 court-booking
```

`PORT` defaults to 3000 (`main.ts`); platforms set their own. Stop it with `docker stop`: the app closes the database pool and exits within Docker's grace period.

## Decided not to do

- **No `--max-old-space-size`**: the memory limit depends on the instance, so the platform sets it through `NODE_OPTIONS`.
- **No `python3 make g++`**: no dependency compiles native modules.
- **No extra CA certificates.**
- **No `dev` stage**: development and tests run without Docker; `compose.yaml` only runs PostgreSQL.
- **No `ENV PORT`.**
- **No migrations, and no `drizzle/`**: the image never applies migrations. They run with `drizzle-kit`, a dev dependency, from a checkout of the same commit (see `docs/database.md`).

## CI

The `docker` job in `ci.yml` builds the image on every pull request, without pushing it, and checks that the user is `node`, that Node is the version in `.node-version`, and that `.env`, `src/`, `test/` and `typescript` are not in the image, neither as a top-level link nor in `node_modules/.pnpm`.
