# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------
# Frontend: React + Vite SPA, роздається nginx (non-root)
# Multi-stage: deps -> build -> runtime
# ---------------------------------------------------------------
# ---------- Stage 1: залежності ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

# ---------- Stage 2: збирання статики ----------
FROM deps AS build
COPY . .
# VITE_BACKEND_URL навмисно НЕ задається: SPA звертається до того ж origin,
# тому один образ підходить для будь-якого середовища.
RUN npm run build:docker

# ---------- Stage 3: runtime — лише nginx і зібрані файли ----------
FROM nginxinc/nginx-unprivileged:1.30-alpine AS runtime

# Виправлення безпеки, випущені після публікації базового образу: пакети ОС і nginx
# з підписаного репозиторію nginx.org. Невикористані модулі nginx видаляються.
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk add --no-cache \
        --repository "https://nginx.org/packages/alpine/v$(cut -d. -f1,2 /etc/alpine-release)/main" \
        "nginx=~1.30" \
    && apk upgrade --no-cache

# Шаблон обробляється envsubst під час старту контейнера
# (підставляється ${BACKEND_UPSTREAM}) -> /etc/nginx/conf.d/default.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

ENV BACKEND_UPSTREAM=backend:12250

# Образ nginx-unprivileged вже працює від uid 101; фіксуємо явно
USER 101

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
