#!/usr/bin/env bash
# Pushes every branch to the public GitHub repository without the original media and without personal email addresses.
# It rewrites a throwaway copy, never this repository. The same commits always come out the same, so later
# runs only add to what is already there. It never forces and never deletes a branch on GitHub.
# With --check it stops before pushing.
set -euo pipefail
REMOTE=https://github.com/sourya-guha/football-tournament.git
export NOREPLY=188730682+sourya-guha@users.noreply.github.com
export FILTER_BRANCH_SQUELCH_WARNING=1

source=$(git rev-parse --show-toplevel)
copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT
git clone -q --no-local --no-checkout "$source" "$copy/repo"
cd "$copy/repo"
git for-each-ref --format='%(refname:strip=3)' refs/remotes/origin | grep -vx HEAD | while read -r b; do git branch -q -f --no-track "$b" "origin/$b" 2>/dev/null || true; done
git remote remove origin
git checkout -q main
git filter-branch \
  --env-filter 'export GIT_AUTHOR_EMAIL=$NOREPLY GIT_COMMITTER_EMAIL=$NOREPLY' \
  --index-filter 'git rm -r -q --cached --ignore-unmatch media' \
  -- --branches > /dev/null

# Stop rather than publish something private.
if git log --branches --format='%ae %ce' | tr ' ' '\n' | grep -vxF "$NOREPLY"; then echo "An email address is left. Nothing was pushed." >&2; exit 1; fi
if git log --branches -m --name-only --format= | grep -E '^media/|(^|/)\.env(\.|$)|client_secret|^exports/|^suggestions/' | grep -vxF .env.example; then
  echo "A private file is left. Nothing was pushed." >&2; exit 1
fi
# To a file first: with a pipe, grep stopping early would hide a match.
git log --branches -m -p --no-color > "$copy/all.diff"
if grep -aqE 'sb_secret_[A-Za-z0-9_-]{8,}|GOCSPX-[A-Za-z0-9_-]+|^\+GAMBLE_KEY=.+|^\+(VERCEL_OIDC_TOKEN|SUPABASE_SECRET_KEY)=.+' "$copy/all.diff"; then
  echo "A key is left. Nothing was pushed." >&2; exit 1
fi
if grep -aE '^\+' "$copy/all.diff" | grep -aoE '[A-Za-z0-9._%+-]+@gmail\.com' | sort -u | grep .; then echo "A Gmail address is left. Nothing was pushed." >&2; exit 1; fi

echo "$(git for-each-ref refs/heads | wc -l) branches, $(git rev-list --count --branches) commits. main: $(git log -1 --format=%s main)"
if [ "${1:-}" = "--check" ]; then
  git fetch -q "$REMOTE" main && { git merge-base --is-ancestor FETCH_HEAD main && echo "GitHub's main only needs new commits added." || echo "GitHub's main has different history; the push would be refused."; }
  echo "Check only. Nothing was pushed."
  exit 0
fi
git push "$REMOTE" 'refs/heads/*:refs/heads/*'
