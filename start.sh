#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8799}"
HOST="${HOST:-0.0.0.0}"
ACCOUNTS="${ACCOUNTS:-./accounts.json}"
echo "Starting Mistral Pool Proxy on http://${HOST}:${PORT}"
echo "WebUI Panel: http://127.0.0.1:${PORT}/panel"
exec node reverse_proxy.mjs --host "${HOST}" --port "${PORT}" --accounts "${ACCOUNTS}" "$@"
