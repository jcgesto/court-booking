# Build with: docker build --build-arg NODE_VERSION="$(cat .node-version)" .
# NODE_VERSION has no default on purpose: without it the FROM reference is
# invalid and the build fails, instead of using some other Node version.
# See docs/docker.md.
ARG NODE_VERSION
ARG ALPINE_VERSION=3.25

FROM public.ecr.aws/docker/library/node:${NODE_VERSION}-alpine${ALPINE_VERSION} AS build

# Same pnpm version as ci.yml. --ignore-scripts: nothing runs at install time.
RUN npm install -g pnpm@12.18.0 --ignore-scripts

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN pnpm build

# A fresh node_modules with only the production dependencies. Installing
# --prod over the full one only removes the top-level links: the dev packages
# would stay in node_modules/.pnpm. --offline takes them from pnpm's store.
RUN rm -rf node_modules && pnpm install --prod --frozen-lockfile --ignore-scripts --offline


FROM public.ecr.aws/docker/library/node:${NODE_VERSION}-alpine${ALPINE_VERSION}

WORKDIR /app
ENV NODE_ENV=production

# Owned by root, so read-only for the app.
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# FileMailTransport writes the emails to var/mail (see email.module.ts).
RUN mkdir -p var/mail && chown node:node var/mail

USER node
EXPOSE 3000

# Exec form, no pnpm and no shell: Node is PID 1 and receives SIGTERM.
CMD ["node", "dist/main.js"]

# Last, so a new commit does not invalidate the layers above.
ARG VERSION
ENV VERSION=$VERSION
