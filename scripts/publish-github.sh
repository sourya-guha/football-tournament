#!/usr/bin/env bash
# Pushes main to the public GitHub repository without the original video and without personal email addresses.
# It rewrites a throwaway copy, never this repository. The same commits always come out the same, so later
# runs only add to what is already there.
set -euo pipefail
REMOTE=https://github.com/sourya-guha/football-tournament.git
export NOREPLY=188730682+sourya-guha@users.noreply.github.com
export FILTER_BRANCH_SQUELCH_WARNING=1

copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT
git clone -q --no-local --single-branch --branch main "$(git rev-parse --show-toplevel)" "$copy/repo"
cd "$copy/repo"
git remote remove origin
git filter-branch \
  --env-filter 'export GIT_AUTHOR_EMAIL=$NOREPLY GIT_COMMITTER_EMAIL=$NOREPLY' \
  --index-filter 'git rm -r -q --cached --ignore-unmatch media' \
  main > /dev/null

# Stop rather than publish something private.
if git log main --format='%ae %ce' | tr ' ' '\n' | grep -vxF "$NOREPLY"; then echo "An email address is left. Nothing was pushed." >&2; exit 1; fi
if git log main --name-only --format= | grep -E '^media/|(^|/)\.env(\.|$)|client_secret|^exports/' | grep -vxF .env.example; then
  echo "A private file is left. Nothing was pushed." >&2; exit 1
fi
if git log main -p --no-color | grep -qE 'sb_secret_[A-Za-z0-9_-]{8,}|GOCSPX-[A-Za-z0-9_-]+|^\+GAMBLE_KEY=.+'; then
  echo "A key is left. Nothing was pushed." >&2; exit 1
fi
echo "$(git rev-list --count main) commits, newest: $(git log -1 --format=%s main)"
if [ "${1:-}" = "--check" ]; then echo "Check only. Nothing was pushed."; exit 0; fi
git push "$REMOTE" main:main
