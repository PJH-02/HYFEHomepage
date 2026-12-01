#!/usr/bin/env bash
# Vercel: exit 0 skips a build; exit 1 requests a build.
set -eu

repo_root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [ -z "$repo_root" ]; then
  echo "Git repository root unavailable — build required"
  exit 1
fi

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
current="${VERCEL_GIT_COMMIT_SHA:-}"
zero_sha="0000000000000000000000000000000000000000"

if [ -z "$previous" ] || [ -z "$current" ] ||
  [ "$previous" = "$zero_sha" ] || [ "$current" = "$zero_sha" ] ||
  ! git -C "$repo_root" cat-file -e "${previous}^{commit}" 2>/dev/null ||
  ! git -C "$repo_root" cat-file -e "${current}^{commit}" 2>/dev/null; then
  echo "Missing, shallow, or invalid SHA — build required"
  exit 1
fi

set +e
git -C "$repo_root" diff --quiet "$previous" "$current" -- Front Back
diff_status=$?
set -e

if [ "$diff_status" -eq 0 ]; then
  echo "No Front or Back changes — skipping build"
  exit 0
fi

if [ "$diff_status" -eq 1 ]; then
  echo "Front or Back changes detected — build required"
  exit 1
fi

echo "Git diff check failed (exit $diff_status) — build required"
exit 1
