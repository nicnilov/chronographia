#!/usr/bin/env bash
# Open the dev server and the dev page in two herdr panes to the right of the
# current one: dev server on top, dev page below. Run it as `pnpm dev:panes`.
set -euo pipefail

if [ "${HERDR_ENV:-}" != "1" ]; then
  echo "dev:panes must be run from inside a herdr pane (HERDR_ENV is not 1)." >&2
  exit 1
fi

root=$(git rev-parse --show-toplevel)

# Print .result.pane.pane_id from herdr's JSON on stdin.
pane_id() {
  if command -v jq >/dev/null 2>&1; then
    jq -er '.result.pane.pane_id'
  else
    sed -n 's/.*"pane_id" *: *"\([^"]*\)".*/\1/p' | head -n 1
  fi
}

top=$(herdr pane split --current --direction right --cwd "$root" --no-focus | pane_id)
bottom=$(herdr pane split "$top" --direction down --cwd "$root" --no-focus | pane_id)

if [ -z "$top" ] || [ -z "$bottom" ]; then
  echo "could not read pane ids from herdr output." >&2
  exit 1
fi

herdr pane run "$top" pnpm dev:server
herdr pane run "$bottom" pnpm dev
