# syntax=docker/dockerfile:1.7
# Seshatlas: one container serving the API and the web app (SPEC §14.1, P5).
#   docker build -f deploy/Dockerfile -t seshatlas .            (from the repository root)
#   docker run -d -p 8787:8787 -v seshatlas-data:/data \
#     -e SESHATLAS_SESSION_SECRET_FILE=/run/secrets/session_secret ... seshatlas
# The runtime image runs as the unprivileged `node` user, writes only to /data, and works with a
# read-only root filesystem (see docker-compose.yml).
#
# Base image: a tag moves with every Node/Debian security release, which is what you want for
# updates but not for a build you must reproduce. To pin it, resolve the digest once and pass it
# (the digest is deliberately not written here, so it cannot go stale unnoticed):
#   docker buildx imagetools inspect node:24-bookworm-slim --format '{{json .Manifest.Digest}}'
#   docker build -f deploy/Dockerfile --build-arg NODE_IMAGE=node:24-bookworm-slim@sha256:<digest> -t seshatlas .
# With docker compose, put NODE_IMAGE=node:24-bookworm-slim@sha256:<digest> in deploy/.env.
# Refresh the digest when you rebuild for updates (and pnpm audit --prod).
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /src
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY . .
RUN corepack pnpm install --frozen-lockfile
# The commit the About page shows (the build context has no .git): --build-arg SESHATLAS_COMMIT=$(git rev-parse HEAD)
ARG SESHATLAS_COMMIT=""
# Build the web app too (set WITH_WEB=0 for an API-only image).
ARG WITH_WEB=1
RUN if [ "$WITH_WEB" = "1" ]; then corepack pnpm --filter @seshatlas/web build; fi
RUN corepack pnpm --filter @seshatlas/server build
# The bundle keeps only the native modules external. `npm ci` installs exactly the versions in
# dist/package-lock.json, which the server build generates from pnpm-lock.yaml (versions, sha512
# integrity, per-platform builds): nothing is resolved fresh and every tarball is hash-checked.
RUN cd apps/server/dist && npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && mkdir -p /out/web && cp -r /src/apps/server/dist /out/server \
 && if [ -d /src/apps/web/build ]; then cp -r /src/apps/web/build/. /out/web/; fi

FROM ${NODE_IMAGE}
# AGPL-3.0-or-later (section 13): whoever runs this image for other people offers them the source of this exact
# build. SOURCE_URL fills the OCI label; the About page link comes from SESHATLAS_SOURCE_URL at run time.
ARG SOURCE_URL=""
ARG SESHATLAS_COMMIT=""
LABEL org.opencontainers.image.licenses="AGPL-3.0-or-later" \
      org.opencontainers.image.source="${SOURCE_URL}" \
      org.opencontainers.image.revision="${SESHATLAS_COMMIT}"
ENV NODE_ENV=production \
    SESHATLAS_ENV=production \
    SESHATLAS_DATA_DIR=/data \
    SESHATLAS_WEB_DIR=/app/web \
    SESHATLAS_HOST=0.0.0.0 \
    SESHATLAS_PORT=8787
WORKDIR /app
COPY --from=build /out/ /app/
COPY --from=build /src/LICENSE /app/LICENSE
RUN mkdir -p /data && chown node:node /data && chmod 0700 /data
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "/app/server/main.js"]
