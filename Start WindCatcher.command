#!/bin/bash
# WindCatcher one-click launcher (macOS)
# Double-click in Finder. Starts the Flask backend (:8082) and Next.js (:3002),
# opens the browser, and stops both when this window is closed or Ctrl-C is pressed.

cd "$(dirname "$0")" || exit 1
ROOT="$(pwd)"
WEB_PORT=3002
API_PORT=8082

# Each background job gets its own process group so we can kill its whole tree.
set -m

echo ""
echo "  ≋ WindCatcher launcher"
echo "  ──────────────────────"

fail() { echo ""; echo "  ✖ $1"; echo ""; read -r -p "  Press Enter to close..."; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js not found. Install it from https://nodejs.org"
command -v python3 >/dev/null 2>&1 || fail "python3 not found. Install Python 3 first."

# ── First-run setup ─────────────────────────────────────────────
if [ ! -d "$ROOT/node_modules" ]; then
  echo "  → Installing frontend dependencies (first run)..."
  npm install || fail "npm install failed."
fi

if [ ! -x "$ROOT/backend/.venv/bin/python" ]; then
  echo "  → Creating backend virtualenv (first run)..."
  python3 -m venv "$ROOT/backend/.venv" || fail "Could not create virtualenv."
  "$ROOT/backend/.venv/bin/pip" install -r "$ROOT/backend/requirements.txt" || fail "pip install failed."
fi

if [ ! -f "$ROOT/backend/.env" ] && [ -f "$ROOT/backend/.env.example" ]; then
  cp "$ROOT/backend/.env.example" "$ROOT/backend/.env"
fi

if [ ! -f "$ROOT/.env.local" ]; then
  cp "$ROOT/.env.example" "$ROOT/.env.local"
fi

# ── Port check ──────────────────────────────────────────────────
for PORT in $API_PORT $WEB_PORT; do
  OCCUPANT=$(lsof -nP -iTCP:$PORT -sTCP:LISTEN 2>/dev/null | tail -n +2)
  if [ -n "$OCCUPANT" ]; then
    echo ""
    echo "  ⚠ Port $PORT is already in use:"
    echo "$OCCUPANT" | sed 's/^/      /'
    read -r -p "  Continue anyway? [y/N] " ans
    [[ "$ans" =~ ^[Yy]$ ]] || exit 0
  fi
done

# ── Cleanup on exit ─────────────────────────────────────────────
API_PID=""; WEB_PID=""
cleanup() {
  trap - EXIT INT TERM HUP
  echo ""
  echo "  ■ Stopping WindCatcher..."
  for P in $WEB_PID $API_PID; do
    kill -TERM -- "-$P" 2>/dev/null || kill -TERM "$P" 2>/dev/null
  done
  sleep 1
  for P in $WEB_PID $API_PID; do
    kill -KILL -- "-$P" 2>/dev/null
  done
  wait 2>/dev/null
  echo "  ✔ Stopped."
}
trap cleanup EXIT INT TERM HUP

# ── Start servers ───────────────────────────────────────────────
echo "  → Starting backend  (http://localhost:$API_PORT)"
(cd "$ROOT/backend" && exec .venv/bin/python run.py) &
API_PID=$!

echo "  → Starting frontend (http://localhost:$WEB_PORT)"
(cd "$ROOT" && exec npm run dev) &
WEB_PID=$!

# ── Open browser once the frontend answers ──────────────────────
(
  for _ in $(seq 1 120); do
    if curl -s -o /dev/null "http://localhost:$WEB_PORT"; then
      open "http://localhost:$WEB_PORT"
      echo ""
      echo "  ✔ WindCatcher is running → http://localhost:$WEB_PORT"
      echo "    Close this window or press Ctrl-C to stop."
      echo ""
      exit 0
    fi
    sleep 1
  done
  echo "  ⚠ Frontend did not respond within 2 minutes — check the log above."
) &

wait $WEB_PID $API_PID
