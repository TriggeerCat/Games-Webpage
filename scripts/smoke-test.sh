#!/usr/bin/env bash
# Інтеграційний smoke-тест стеку docker compose (ЛР 2) на вже зібраних образах.
# Запуск локально:  APP_VERSION=local ./scripts/smoke-test.sh
# У CI образи збирає попередній крок, тому тут --no-build.
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:${FRONTEND_PORT:-8080}}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT

pass() { echo "  ✔ $*"; }
fail() { echo "  ✘ $*" >&2; exit 1; }

echo "▶ Starting stack (APP_VERSION=${APP_VERSION:-local})"
docker compose up -d --no-build --wait --wait-timeout 180
docker compose ps

echo "▶ Health checks"
check() { # check "<опис>" <команда...>
    local desc="$1"; shift
    if "$@"; then pass "$desc"; else fail "$desc"; fi
}
check "nginx /healthz" curl -fsS -o /dev/null "$BASE_URL/healthz"
check "backend /readyz через nginx-проксі" \
    test "$(curl -fsS "$BASE_URL/api/readyz" | jq -r .status)" = "ready"
check "SPA index.html" bash -c "curl -fsS '$BASE_URL/' | grep -q 'id=\"root\"'"
check "SPA fallback для клієнтських маршрутів" \
    bash -c "curl -fsS '$BASE_URL/room/ABCDEF' | grep -q 'id=\"root\"'"

echo "▶ API: гравець і кімната"
PLAYER_ID=$(curl -fsS -c "$JAR" -H 'Content-Type: application/json' \
    -d '{"nickname":"ci-bot"}' "$BASE_URL/api/player" | jq -r ._id)
check "POST /api/player -> $PLAYER_ID" test -n "$PLAYER_ID" -a "$PLAYER_ID" != "null"
check "GET /api/player/me (cookie playerId)" \
    test "$(curl -fsS -b "$JAR" "$BASE_URL/api/player/me" | jq -r .nickname)" = "ci-bot"
CODE=$(curl -fsS -b "$JAR" -H 'Content-Type: application/json' \
    -d '{"maxPlayers":4}' "$BASE_URL/api/room" | jq -r .code)
check "POST /api/room -> $CODE (6 символів A-Z0-9)" \
    bash -c "[[ '$CODE' =~ ^[A-Z0-9]{6}\$ ]]"
check "GET /api/room/$CODE" \
    test "$(curl -fsS "$BASE_URL/api/room/$CODE" | jq -r .code)" = "$CODE"
STATUS=$(curl -sS -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
    -d '{"nickname":"x"}' "$BASE_URL/api/player")
check "валідація: короткий нікнейм -> 400" test "$STATUS" = "400"

check "/api/metrics закритий ззовні (404)" \
    test "$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/api/metrics")" = "404"
check "backend віддає Prometheus-метрики всередині мережі" \
    bash -c "docker compose exec -T backend node -e \"fetch('http://127.0.0.1:12250/metrics').then(r=>r.text()).then(t=>process.exit(t.includes('http_requests_total')?0:1))\""

echo "▶ Socket.IO handshake через nginx"
check "Socket.IO polling handshake" \
    bash -c "curl -fsS '$BASE_URL/socket.io/?EIO=4&transport=polling' | grep -q '\"sid\"'"

echo "▶ Безпека контейнерів"
check "backend працює як uid 1000 (node)" \
    test "$(docker compose exec -T backend id -u | tr -d '\r')" = "1000"
check "frontend працює як uid 101 (nginx)" \
    test "$(docker compose exec -T frontend id -u | tr -d '\r')" = "101"
check "порт backend 12250 закритий на хості" \
    bash -c "! curl -fsS --max-time 3 -o /dev/null http://localhost:12250/healthz 2>/dev/null"
check "порт MongoDB 27017 закритий на хості" \
    bash -c "! (exec 3<>/dev/tcp/127.0.0.1/27017) 2>/dev/null"
check "frontend не бачить mongo (ізоляція мереж)" \
    bash -c "! docker compose exec -T frontend wget -q -T 3 -O /dev/null http://mongo:27017 2>/dev/null"

echo "▶ Збереження даних і graceful shutdown"
docker compose restart backend mongo >/dev/null
docker compose up -d --no-build --wait --wait-timeout 120 >/dev/null
check "гравець зберігся після перезапуску (volume mongo-data)" \
    test "$(curl -fsS "$BASE_URL/api/player/id/$PLAYER_ID" | jq -r .nickname)" = "ci-bot"
check "backend коректно обробив SIGTERM" \
    bash -c "docker compose logs backend | grep -q 'Shutdown complete'"

echo "✅ Smoke test passed"
