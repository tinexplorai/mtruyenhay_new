#!/bin/bash
# crawl-sstruyen-loop.sh — Auto-restart fill-content crawl
# Runs crawl-sstruyen.js --fill-content in a loop until all chapters are filled

DIR="$(cd "$(dirname "$0")" && pwd)"
LOG_DIR="$DIR/logs"
PID_FILE="$LOG_DIR/fill-content.pid"
mkdir -p "$LOG_DIR"

# Prevent multiple instances
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if ps -p $OLD_PID > /dev/null 2>&1; then
    echo "⚠️ Another instance is running (PID $OLD_PID). Exiting."
    exit 1
  fi
  rm -f "$PID_FILE"
fi
echo $$ > "$PID_FILE"
trap "rm -f $PID_FILE" EXIT

while true; do
  TIMESTAMP=$(date +%Y%m%d-%H%M%S)
  LOG_FILE="$LOG_DIR/fill-content-$TIMESTAMP.log"
  
  echo "[$(date '+%H:%M:%S')] 🚀 Starting fill-content crawl..." | tee -a "$LOG_FILE"
  node "$DIR/crawl-sstruyen.js" --fill-content --limit 20 >> "$LOG_FILE" 2>&1
  EXIT_CODE=$?
  
  # Check last line of log for completion
  LAST_LINE=$(tail -1 "$LOG_FILE")
  
  if echo "$LAST_LINE" | grep -q "Chapters: 0"; then
    echo "[$(date '+%H:%M:%S')] ✅ All chapters filled! Exiting." | tee -a "$LOG_FILE"
    break
  fi
  
  if [ $EXIT_CODE -ne 0 ]; then
    echo "[$(date '+%H:%M:%S')] ⚠️ Process exited with code $EXIT_CODE. Restarting in 10s..." | tee -a "$LOG_FILE"
    sleep 10
  else
    echo "[$(date '+%H:%M:%S')] 🔄 Batch done. Restarting in 3s..." | tee -a "$LOG_FILE"
    sleep 3
  fi
done