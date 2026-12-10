#!/bin/sh
# Install the figma-freeconnect skill: a real copy in Codex's skills folder (the local source of
# truth), then links from the other harnesses' skills folders to that copy.
# Rerun after changing the skill in this repo.
set -eu
NAME=figma-freeconnect
SRC="$(cd "$(dirname "$0")" && pwd)/$NAME"
DEST="$HOME/.codex/skills/$NAME"

[ -L "$DEST" ] && rm "$DEST"
rm -rf "$DEST"
mkdir -p "$HOME/.codex/skills"
cp -R "$SRC" "$DEST"
echo "copied  $DEST"

for dir in "$HOME/.claude/skills" "$HOME/.config/opencode/skills"; do
  [ -d "$dir" ] || continue
  link="$dir/$NAME"
  if [ -e "$link" ] && [ ! -L "$link" ]; then echo "skipped $link (a real folder is there)"; continue; fi
  ln -sfn "$DEST" "$link"
  echo "linked  $link -> $DEST"
done
