#!/usr/bin/env bash
# Симуляція збоїв для верифікації НФВ (ЛР 5). Запуск з гіпервізора:
#   ./scripts/chaos-test.sh crash    # аварійне завершення backend -> автоперезапуск
#   ./scripts/chaos-test.sh outage   # backend зупинено на 3 хв -> алерт у Telegram
set -euo pipefail

HOST="${HOST:-10.10.10.10}"
SSH_USER="${SSH_USER:-deploy}"
CONTAINER="${CONTAINER:-games-webpage-backend-1}"
OUTAGE_SECONDS="${OUTAGE_SECONDS:-180}"
remote() { ssh -o BatchMode=yes "$SSH_USER@$HOST" "$@"; }
ts() { date '+%H:%M:%S'; }
ready() { curl -fsS --max-time 2 -o /dev/null "http://$HOST/api/readyz"; }

wait_ready() {
    local start=$1
    until ready; do sleep 1; done
    echo "[$(ts)] ✔ сервіс знову відповідає 200 через $(( $(date +%s) - start )) с"
}

firing_alerts() {
    remote "curl -fsS http://127.0.0.1:9093/api/v2/alerts?active=true&silenced=false&inhibited=false" \
        | jq -r '.[] | select(.status.state=="active") | .labels.alertname' | sort -u | paste -sd, -
}

case "${1:-}" in
    crash)
        echo "[$(ts)] Сценарій 1: аварійне завершення процесу node (SIGKILL) у $CONTAINER"
        start=$(date +%s)
        remote "docker exec $CONTAINER sh -c 'kill -9 \$(pidof node)'" || true
        sleep 1
        ready && echo "[$(ts)] (сервіс ще відповідає)" || echo "[$(ts)] ✘ сервіс недоступний"
        wait_ready "$start"
        remote "docker inspect -f 'RestartCount={{.RestartCount}} StartedAt={{.State.StartedAt}}' $CONTAINER"
        ;;
    outage)
        echo "[$(ts)] Сценарій 2: зупинка $CONTAINER на ${OUTAGE_SECONDS} с"
        start=$(date +%s)
        remote "docker stop $CONTAINER" >/dev/null
        detected=""
        while [ $(( $(date +%s) - start )) -lt "$OUTAGE_SECONDS" ]; do
            alerts=$(firing_alerts || true)
            if [ -n "$alerts" ] && [ -z "$detected" ]; then
                detected=$(( $(date +%s) - start ))
                echo "[$(ts)] 🔥 Alertmanager: $alerts — виявлено через ${detected} с (NFR-06: ≤ 120 с)"
            fi
            sleep 5
        done
        [ -n "$detected" ] || echo "[$(ts)] ✘ алерт не спрацював за ${OUTAGE_SECONDS} с"
        echo "[$(ts)] Запуск $CONTAINER"
        remote "docker start $CONTAINER" >/dev/null
        wait_ready "$(date +%s)"
        ;;
    *)
        echo "usage: $0 crash|outage" >&2
        exit 2
        ;;
esac
