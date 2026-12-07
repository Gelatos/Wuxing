#!/bin/bash
# Double-click to open the Imgur Linker (fills 0-Data.txt from Imgur albums) in Chrome.
# Starts it if it isn't already running; close this Terminal window (or press Ctrl+C) to stop it.

PROJECT="/Users/vincent/Projects/Wuxing"
# The art folder to work on: the folder that holds Spirits/ etc. Change this to your real art folder.
ART_FOLDER="/Users/vincent/Google Drive/My Drive/Artwork/Wuxing Art"
PORT="${PORT:-5179}"
URL="http://localhost:$PORT"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

cd "$PROJECT" || { echo "Can't find the project at $PROJECT"; read -r -p "Press Return to close."; exit 1; }

running() { curl -s -o /dev/null --max-time 1 "$URL/api/config"; }
open_chrome() { open -a "Google Chrome" "$URL" 2>/dev/null || open "$URL"; }

if running; then
    CURRENT=$(curl -s --max-time 1 "$URL/api/config" | sed -n 's/.*"artRoot":"\(.*\)".*/\1/p')
    if [ "$CURRENT" != "$ART_FOLDER" ]; then
        echo "An Imgur Linker is already running at $URL, but it's using a different art folder:"
        echo "    $CURRENT"
        echo "Close the Terminal window that's running it (or press Ctrl+C there), then double-click this again."
        read -r -p "Press Return to close."
        exit 1
    fi
    echo "The Imgur Linker is already running at $URL. Opening it in Chrome."
    open_chrome
    exit 0
fi

if [ ! -d "$ART_FOLDER" ]; then
    echo "Can't find the art folder:"
    echo "    $ART_FOLDER"
    echo "Check the ART_FOLDER line at the top of this file. In Finder, select the folder and press"
    echo "Option-Command-C to copy its full path, then paste it between the quotes."
    read -r -p "Press Return to close."
    exit 1
fi

echo "Starting the Imgur Linker..."
PORT="$PORT" WUXING_ART="$ART_FOLDER" node build/imgur-linker/server.mjs &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT

for _ in $(seq 1 50); do
    running && break
    sleep 0.2
done

if ! running; then
    echo "The Imgur Linker didn't start. See the messages above."
    read -r -p "Press Return to close."
    exit 1
fi

open_chrome
echo
echo "Imgur Linker open at $URL. Leave this window open while you use it; close it or press Ctrl+C to stop."
wait $SERVER
