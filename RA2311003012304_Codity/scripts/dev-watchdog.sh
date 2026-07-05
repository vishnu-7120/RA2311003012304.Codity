#!/bin/bash
# Persistent dev server with auto-restart on death.
# Note: Do NOT use exec — we need bash to survive next's death.

cd /home/z/my-project

LOG=/home/z/my-project/dev.log
RESTART_LOG=/tmp/ff-restarts.log

while true; do
  echo "[$(date)] Starting Next.js dev server (mem limit 384MB)..." >> "$RESTART_LOG"
  NODE_OPTIONS="--max-old-space-size=384" ./node_modules/.bin/next dev -p 3000 >> "$LOG" 2>&1
  EXIT_CODE=$?
  echo "[$(date)] Next.js exited with code $EXIT_CODE, restarting in 5s..." >> "$RESTART_LOG"
  sleep 5
done
