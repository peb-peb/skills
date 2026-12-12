#!/usr/bin/env bash
# Usage: upload-asset.sh <pr-branch> <file>...
# Uploads files to the orphan `pr-assets` branch and prints "<name>\t<url>" per file.
set -euo pipefail
[ $# -ge 2 ] || { echo "usage: upload-asset.sh <pr-branch> <file>..." >&2; exit 1; }

ASSET_BRANCH=pr-assets
pr_branch=$1; shift
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)

# Create the orphan branch on first use (empty commit, no checkout needed).
if ! git ls-remote --exit-code --heads origin "$ASSET_BRANCH" >/dev/null; then
  tree=$(git hash-object -w -t tree /dev/null)
  commit=$(git commit-tree "$tree" -m "chore: PR screenshot assets")
  git push -q origin "$commit:refs/heads/$ASSET_BRANCH"
fi

stamp=$(date +%s)
for f in "$@"; do
  path="$pr_branch/$stamp-$(basename "$f")"
  jq -n --arg m "assets: $path" --arg b "$ASSET_BRANCH" --rawfile c <(base64 -w0 "$f") \
    '{message: $m, branch: $b, content: $c}' |
    gh api -X PUT "repos/$repo/contents/$path" --input - >/dev/null
  printf '%s\thttps://github.com/%s/blob/%s/%s?raw=true\n' "$(basename "$f")" "$repo" "$ASSET_BRANCH" "$path"
done
