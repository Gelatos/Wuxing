#!/bin/bash
# Double-click to open the Wuxing data editor in Chrome.
# Starts the editor if it isn't already running; close this Terminal window (or press Ctrl+C) to stop it.

PROJECT="/Users/vincent/Projects/Wuxing"
PORT="${PORT:-5178}"
URL="http://localhost:$PORT"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

cd "$PROJECT" || { echo "Can't find the project at $PROJECT"; read -r -p "Press Return to close."; exit 1; }

running() { curl -s -o /dev/null --max-time 1 "$URL/api/tabs"; }
open_chrome() { open -a "Google Chrome" "$URL" 2>/dev/null || open "$URL"; }

if running; then
    echo "The editor is already running at $URL. Opening it in Chrome."
    open_chrome
    exit 0
fi

echo "Starting the Wuxing data editor..."
PORT="$PORT" node build/editor/server.mjs &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT

for _ in $(seq 1 50); do
    running && break
    sleep 0.2
done

if ! running; then
    echo "The editor didn't start. See the messages above."
    read -r -p "Press Return to close."
    exit 1
fi

open_chrome
echo
echo "Editor open at $URL. Leave this window open while you use it; close it or press Ctrl+C to stop."
wait $SERVER
