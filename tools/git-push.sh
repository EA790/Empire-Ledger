#!/bin/sh
# Push the workspace to GitHub using the repo-scoped deploy key.
# Fails loudly with a plain-language hint if the key is not authorised.
set -eu
cd "$(dirname "$0")/.."

if [ ! -f .secrets/deploy_key ]; then
  echo "No deploy key at .secrets/deploy_key. See GITHUB.md → Restore the deploy key." >&2
  exit 1
fi

chmod 600 .secrets/deploy_key
chmod 700 .secrets

echo "Checking GitHub auth…"
if ! ssh -F .secrets/ssh_config -T git@github.com 2>&1 | grep -q "successfully authenticated"; then
  echo "" >&2
  echo "GitHub rejected the deploy key." >&2
  echo "1. Open https://github.com/EA790/Empire-Ledger/settings/keys" >&2
  echo "2. Add deploy key → paste .secrets/deploy_key.pub → tick 'Allow write access'" >&2
  echo "3. Re-run: sh tools/git-push.sh" >&2
  exit 1
fi

# The auth check above uses -F, but a bare `git push` would ignore that config
# and fall back to the default key and known_hosts. Point git at the same file.
GIT_SSH_COMMAND="ssh -F .secrets/ssh_config" git push -u origin main
