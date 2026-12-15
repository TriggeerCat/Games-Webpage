#!/usr/bin/env bash
# Налаштування гілки main і правил захисту через GitHub CLI.
# Потрібно: gh auth login (обліковий запис з правами admin на репозиторій).
# Використання: ./scripts/setup-branch-protection.sh TriggeerCat/Games-Webpage
set -euo pipefail
REPO="${1:?usage: $0 owner/repo}"

# 1. Перейменувати master -> main (GitHub перенаправить старі посилання і PR)
DEFAULT=$(gh api "repos/$REPO" --jq .default_branch)
if [ "$DEFAULT" = "master" ]; then
    gh api -X POST "repos/$REPO/branches/master/rename" -f new_name=main >/dev/null
    echo "✔ master перейменовано на main"
fi

# 2. Налаштування злиття: тільки squash, видаляти гілки після злиття
gh api -X PATCH "repos/$REPO" \
    -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
    -F delete_branch_on_merge=true >/dev/null
echo "✔ merge settings"

# 3. Branch protection для main
gh api -X PUT "repos/$REPO/branches/main/protection" --input - <<'JSON' >/dev/null
{
  "required_status_checks": {
    "strict": true,
    "checks": [{ "context": "CI passed" }]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true,
    "require_last_push_approval": true
  },
  "restrictions": null,
  "required_linear_history": true,
  "required_conversation_resolution": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
echo "✔ branch protection для main"
gh api "repos/$REPO/branches/main/protection" \
    --jq '{checks: .required_status_checks.checks, reviews: .required_pull_request_reviews.required_approving_review_count, enforce_admins: .enforce_admins.enabled, linear: .required_linear_history.enabled}'
