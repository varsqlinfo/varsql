#!/bin/sh
# ---------------------------------------------------------------------------
# Stop VarSQL started with bin/start.sh (Linux / macOS).
# ---------------------------------------------------------------------------
BASE=$(cd "$(dirname "$0")/.." && pwd)
PID_FILE="$BASE/bin/varsql.pid"

if [ ! -f "$PID_FILE" ]; then
  echo "[VarSQL] not running (no $PID_FILE)."
  exit 0
fi

PID=$(cat "$PID_FILE")
if ! kill -0 "$PID" 2> /dev/null; then
  echo "[VarSQL] not running (stale pid $PID)."
  rm -f "$PID_FILE"
  exit 0
fi

kill "$PID"
i=0
while kill -0 "$PID" 2> /dev/null; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "[VarSQL] still running after 60 seconds (pid $PID). Check it and stop it yourself."
    exit 1
  fi
  sleep 1
done
rm -f "$PID_FILE"
echo "[VarSQL] stopped."
