#!/bin/sh
# Restores the agent skills in .agents/skills.
#
# The skills are agent tooling, not app code: 75 packages, ~1,067 files, 58 MB.
# They pushed this workspace over Freecode's 2,000-file backup limit, so they
# are stored outside the project and unpacked on demand.
#
#   sh tools/bootstrap_skills.sh
#
# The app, its build and its preview do not need this script; only the coding
# agent's extra skills do.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
TARGET="$ROOT/.agents/skills"
CACHE="${SKILLS_CACHE:-$HOME/.cache/freecode-deps/agent-skills}"
ARCHIVE="$CACHE/skills-2026-12-12.tar.gz"

have=$(find "$TARGET" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | wc -l | tr -d ' ')
if [ "$have" -ge 50 ]; then
  echo "skills already present ($have packages); nothing to do"
  exit 0
fi

if [ -f "$ARCHIVE" ]; then
  expected=$(cat "$ROOT/tools/skills.sha256" 2>/dev/null || true)
  actual=$(sha256sum "$ARCHIVE" | cut -d' ' -f1)
  if [ -n "$expected" ] && [ "$expected" != "$actual" ]; then
    echo "cached archive checksum changed; refusing to unpack it" >&2
    exit 1
  fi
  echo "restoring skills from $ARCHIVE"
  mkdir -p "$ROOT/.agents"
  tar -xzf "$ARCHIVE" -C "$ROOT/.agents"
  restored=$(find "$TARGET" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ')
  echo "restored $restored skill packages"
  exit 0
fi

# No cache: re-add each source repo recorded in skills-lock.json.
command -v skills >/dev/null 2>&1 || {
  echo "no cached archive and no skills CLI; install skills with: skills add <owner/repo>" >&2
  exit 1
}
echo "cache empty; re-adding sources from skills-lock.json"
cd "$ROOT"
jq -r '.skills | to_entries[].value | select(.sourceType=="github") | .source' \
  skills-lock.json | sort -u | while read -r repo; do
  echo "  skills add $repo"
  skills add "$repo" </dev/null >/dev/null 2>&1 || echo "  (failed: $repo)" >&2
done
echo "note: the CLI installs current versions; skills-lock.json keeps the pinned commit"
