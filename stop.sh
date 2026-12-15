#!/usr/bin/env bash
set -euo pipefail
PORT="${PORT:-8799}"
PIDS="$(lsof -tiTCP:${PORT} -sTCP:LISTEN 2>/dev/null || true)"
if [ -z "${PIDS}" ]; then
  echo "No proxy server listening on port ${PORT}."
  exit 0
fi
echo "Stopping proxy server on port ${PORT} (PID: ${PIDS})..."
kill ${PIDS} 2>/dev/null || true
echo "Stopped."
