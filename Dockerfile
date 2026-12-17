# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------------------
#  Kodra · imagen única para app (Next.js) y worker (procesos programados)
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production
RUN groupadd -r kodra && useradd -r -g kodra -d /app kodra && chown kodra:kodra /app
COPY --from=build --chown=kodra:kodra /app/node_modules ./node_modules
COPY --from=build --chown=kodra:kodra /app/.next ./.next
COPY --from=build --chown=kodra:kodra /app/public ./public
COPY --from=build --chown=kodra:kodra /app/dist ./dist
COPY --from=build --chown=kodra:kodra /app/prisma ./prisma
COPY --from=build --chown=kodra:kodra /app/package.json /app/next.config.mjs ./
COPY --chown=kodra:kodra docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh
USER kodra
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint.sh"]
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
