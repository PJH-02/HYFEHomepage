#!/usr/bin/env bash
# Vercel: exit 0 skips a build; exit 1 requests a build.
set -eu
previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
current="${VERCEL_GIT_COMMIT_SHA:-}"
if [ -z "$previous" ] || [ -z "$current" ] ||
  ! git cat-file -e "$previous^{commit}" 2>/dev/null ||
  ! git cat-file -e "$current^{commit}" 2>/dev/null; then
  echo Missing-or-invalid-SHA-build-required
  exit 1
fi
if git diff --quiet "$previous" "$current" -- .; then
  echo No-Back-changes-skip-build
  exit 0
fi
echo Back-changed-build-required
exit 1
