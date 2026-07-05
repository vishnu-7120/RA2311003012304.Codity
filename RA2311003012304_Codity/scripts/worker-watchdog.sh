#!/usr/bin/env bash
# Robust worker supervisor — starts workers and restarts them on death.
# Uses setsid to fully detach each worker from the parent shell.

cd /home/z/my-project
LOG_DIR=/tmp
RESTART_LOG=$LOG_DIR/ff-workers-restarts.log
mkdir -p "$LOG_DIR"

WORKERS=("worker-live-01:3" "worker-live-02:3" "worker-live-03:2")

while true; do
  TS=$(date)
  for entry in "${WORKERS[@]}"; do
    name="${entry%%:*}"
    conc="${entry##*:}"
    if ! pgrep -f "scripts/worker.ts --name $name" > /dev/null 2>&1; then
      echo "[$TS] Starting $name (concurrency=$conc)" >> "$RESTART_LOG"
      setsid bun run /home/z/my-project/scripts/worker.ts \
        --name "$name" \
        --max-concurrency "$conc" \
        >> "$LOG_DIR/ff-$name.log" 2>&1 < /dev/null &
      disown
    fi
  done
  sleep 8
done
