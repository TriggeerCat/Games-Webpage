# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------
# Backend: Node.js + Express + Socket.IO (TypeScript)
# Multi-stage: deps -> build -> prod-deps -> runtime
# ---------------------------------------------------------------
# ---------- Stage 1: усі залежності (включно з dev) для компіляції ----------
FROM node:22-alpine AS deps
WORKDIR /app
# Спочатку лише маніфести — шар кешується, поки не змінились залежності
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

# ---------- Stage 2: компіляція TypeScript -> JavaScript ----------
FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------- Stage 3: тільки production-залежності ----------
FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# ---------- Stage 4: runtime ----------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    SERVER_PORT=12250
WORKDIR /app

# Файли належать root і доступні процесу лише на читання:
# навіть зламаний застосунок не зможе підмінити власний код.
COPY package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# Пакетні менеджери в runtime не потрібні: менша поверхня атаки і менше CVE (ЛР 3)
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

# Непривілейований користувач (uid 1000), який вже є в образі node
USER node

EXPOSE 12250

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.SERVER_PORT||12250)+'/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

# Exec-форма: node отримує SIGTERM напряму (graceful shutdown у main.ts)
CMD ["node", "dist/main.js"]
