# ==============================================================================
# S.B. PUBLIC SCHOOL — Hardened Production Multi-Stage Dockerfile (Node 24 LTS)
# ==============================================================================

FROM node:24-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat python3 make g++

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
COPY . .

ENV ASTRO_TELEMETRY_DISABLED=1
ENV BUILD_TARGET=node

# Generate Prisma Client for PostgreSQL production schema before Astro build
RUN npx prisma generate --schema=prisma/schema.postgresql.prisma
RUN npm run build

# ------------------------------------------------------------------------------
# Dedicated Database Migration & Seed Target (run before web starts)
# ------------------------------------------------------------------------------
FROM node:24-alpine AS migrator
WORKDIR /app

ENV NODE_ENV=production
ENV ASTRO_TELEMETRY_DISABLED=1

RUN apk add --no-cache openssl libc6-compat \
  && addgroup -g 1001 -S nodejs \
  && adduser -S astro -u 1001

COPY --from=builder --chown=astro:nodejs /app/package*.json ./
COPY --from=builder --chown=astro:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=astro:nodejs /app/prisma ./prisma
COPY --from=builder --chown=astro:nodejs /app/scripts ./scripts

USER astro
CMD ["npx", "prisma", "migrate", "deploy", "--schema=prisma/schema.postgresql.prisma"]

# ------------------------------------------------------------------------------
# Minimal Production Web Runtime (no devDependencies or Prisma CLI)
# ------------------------------------------------------------------------------
FROM builder AS prod-deps
RUN npm prune --omit=dev && npx prisma generate --schema=prisma/schema.postgresql.prisma

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321
ENV ASTRO_TELEMETRY_DISABLED=1

RUN apk add --no-cache openssl libc6-compat \
  && addgroup -g 1001 -S nodejs \
  && adduser -S astro -u 1001

COPY --from=prod-deps --chown=astro:nodejs /app/package*.json ./
COPY --from=prod-deps --chown=astro:nodejs /app/node_modules ./node_modules
COPY --from=prod-deps --chown=astro:nodejs /app/dist ./dist
COPY --from=prod-deps --chown=astro:nodejs /app/scripts/start-prod.mjs ./scripts/start-prod.mjs
COPY --from=prod-deps --chown=astro:nodejs /app/scripts/purge_expired_data.mjs ./scripts/purge_expired_data.mjs

USER astro
EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4321/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "./scripts/start-prod.mjs"]
