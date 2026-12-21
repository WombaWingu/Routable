#!/bin/sh
# PreToolUse(Bash) guard for the five team agents: deploys, pushes, production database
# changes and billed live-Google runs go through the lead session after the user approves.
# shortcut: matches command starts and obvious forms only (not commands hidden inside quotes); the charter rule covers the rest.
cmd=$(jq -r '.tool_input.command // ""')
if printf '%s\n' "$cmd" | grep -Eiq \
  -e '(^|[;&|(])[[:space:]]*(npx[[:space:]]+)?wrangler[[:space:]]+(deploy|publish|pages[[:space:]]+deploy|versions[[:space:]]+deploy|secret)' \
  -e '(^|[;&|(])[[:space:]]*git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+push' \
  -e '(^|[;&|(])[[:space:]]*(npx[[:space:]]+)?supabase[[:space:]]+(db[[:space:]]+push|migration[[:space:]]+repair|link)' \
  -e '(^|[;&|(])[[:space:]]*npm[[:space:]]+run[[:space:]]+dev:live' \
  -e '(-c|--config)[[:space:]=]+[^[:space:]]*playwright\.live' \
  -e '(^|[;&|(])[[:space:]]*(NEXT_PUBLIC_)?GOOGLE_MODE=live[[:space:]]'; then
  echo "Blocked for team agents: deploys, pushes, production database changes and billed live-Google runs go through the lead after the user approves. Return it to the lead as a decision for the user." >&2
  exit 2
fi
exit 0
