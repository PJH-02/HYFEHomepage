#!/usr/bin/env bash
set -euo pipefail

UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/Sunnyhan5651/HYFE_Homepage.git}"
UPSTREAM_BRANCH="${UPSTREAM_BRANCH:-main}"
BASE_BRANCH="${BASE_BRANCH:-main}"
SYNC_BRANCH="${SYNC_BRANCH:-sync/upstream-main}"
REMOTE_NAME="${REMOTE_NAME:-origin}"

write_output() {
  local key="$1"
  local value="$2"
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    printf '%s=%s\n' "$key" "$value" >> "$GITHUB_OUTPUT"
  fi
  printf '%s=%s\n' "$key" "$value"
}

git fetch --no-tags "$UPSTREAM_URL" "$UPSTREAM_BRANCH"
UPSTREAM_SHA="$(git rev-parse FETCH_HEAD)"
UPSTREAM_SHORT_SHA="$(git rev-parse --short=7 FETCH_HEAD)"

if git rev-parse --verify --quiet "refs/remotes/${REMOTE_NAME}/${BASE_BRANCH}" >/dev/null; then
  BASE_REF="refs/remotes/${REMOTE_NAME}/${BASE_BRANCH}"
elif git rev-parse --verify --quiet "refs/heads/${BASE_BRANCH}" >/dev/null; then
  BASE_REF="refs/heads/${BASE_BRANCH}"
else
  BASE_REF="HEAD"
fi

BASE_TREE="$(git rev-parse "${BASE_REF}^{tree}")"
UPSTREAM_TREE="$(git rev-parse "${UPSTREAM_SHA}^{tree}")"

if [ "$BASE_TREE" = "$UPSTREAM_TREE" ]; then
  write_output "status" "no_changes"
  write_output "upstream_sha" "$UPSTREAM_SHA"
  write_output "sync_branch" "$SYNC_BRANCH"
  exit 0
fi

git fetch --no-tags "$REMOTE_NAME" "$SYNC_BRANCH" 2>/dev/null || true
if git rev-parse --verify --quiet "refs/remotes/${REMOTE_NAME}/${SYNC_BRANCH}^{tree}" >/dev/null; then
  REMOTE_SYNC_TREE="$(git rev-parse "refs/remotes/${REMOTE_NAME}/${SYNC_BRANCH}^{tree}")"
  if [ "$UPSTREAM_TREE" = "$REMOTE_SYNC_TREE" ]; then
    write_output "status" "already_synced"
    write_output "upstream_sha" "$UPSTREAM_SHA"
    write_output "sync_branch" "$SYNC_BRANCH"
    exit 0
  fi
fi

if git merge-base --is-ancestor "$BASE_REF" "$UPSTREAM_SHA"; then
  git checkout -B "$SYNC_BRANCH" "$UPSTREAM_SHA"
else
  if [ -z "$(git config user.name || true)" ]; then
    git config user.name "github-actions[bot]"
  fi
  if [ -z "$(git config user.email || true)" ]; then
    git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  fi

  git checkout -B "$SYNC_BRANCH" "$BASE_REF"
  if ! git merge --no-edit "$UPSTREAM_SHA"; then
    git merge --abort || true
    git read-tree --reset -u "$UPSTREAM_SHA"
    git commit -m "sync(upstream): mirror upstream (${UPSTREAM_BRANCH}@${UPSTREAM_SHORT_SHA})" \
      -m "Upstream-Repository: ${UPSTREAM_URL}" \
      -m "Upstream-Branch: ${UPSTREAM_BRANCH}" \
      -m "Upstream-Commit: ${UPSTREAM_SHA}"
  fi
fi

write_output "status" "synced"
write_output "upstream_sha" "$UPSTREAM_SHA"
write_output "sync_branch" "$SYNC_BRANCH"
