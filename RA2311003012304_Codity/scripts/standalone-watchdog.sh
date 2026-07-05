#!/bin/bash
# Persistent standalone server with auto-restart.
# Uses nohup-style detachment to survive child process deaths.

cd /home/z/my-project

LOG=/home/z/my-project/dev.log
RESTART_LOG=/tmp/ff-restarts.log

# Ensure logs exist
touch "$LOG" "$RESTART_LOG"

while true; do
  TS=$(date)
  echo "[$TS] Starting standalone server..." >> "$RESTART_LOG"

  cd /home/z/my-project/.next/standalone
  NODE_ENV=production \
  DATABASE_URL="file:/home/z/my-project/db/custom.db" \
  ENABLE_BACKGROUND_TASKS=1 \
  HOSTNAME=0.0.0.0 \
  PORT=3000 \
  bun server.js >> "$LOG" 2>&1
  EXIT_CODE=$?
  TS2=$(date)
  echo "[$TS2] Standalone exited with code $EXIT_CODE, restarting in 3s..." >> "$RESTART_LOG"
  cd /home/z/my-project
  sleep 3
done
