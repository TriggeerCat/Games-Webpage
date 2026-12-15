#!/usr/bin/env bash
# Перевірка ідемпотентності: другий запуск плейбука має показати changed=0.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ Run 1"
ansible-playbook playbooks/site.yml | tee /tmp/ansible-run1.log

echo "▶ Run 2 (idempotency check)"
ansible-playbook playbooks/site.yml | tee /tmp/ansible-run2.log

if grep -E 'changed=[1-9]' /tmp/ansible-run2.log >/dev/null; then
    echo "✘ Playbook is NOT idempotent:" >&2
    grep -E 'changed:' /tmp/ansible-run2.log >&2 || true
    exit 1
fi
echo "✔ Idempotent: second run reported changed=0"
