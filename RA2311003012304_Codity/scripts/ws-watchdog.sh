#!/bin/bash
cd /home/z/my-project/mini-services/flowforge-ws
while true; do
  echo "[$(date)] Starting WS broker..." >> /tmp/ff-ws-restarts.log
  bun run index.ts >> /tmp/ff-ws.log 2>&1
  echo "[$(date)] WS broker exited, restarting in 3s..." >> /tmp/ff-ws-restarts.log
  sleep 3
done
