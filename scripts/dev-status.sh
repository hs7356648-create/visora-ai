#!/usr/bin/env bash
# Show status of backend, Vite, and the Cloudflare tunnel for `npm run dev:all`.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE="$ROOT/.dev"

C_RESET='\033[0m'; C_OK='\033[1;32m'; C_WARN='\033[1;33m'; C_ERR='\033[1;31m'; C_INFO='\033[1;36m'
pct(){ printf '%s' "$*"; }
ok()  { printf "${C_OK}%s${C_RESET}" "$*"; }
warn(){ printf "${C_WARN}%s${C_RESET}" "$*"; }
bad() { printf "${C_ERR}%s${C_RESET}" "$*"; }

pid_alive()  { [ -f "$1" ] && local p; p=$(cat "$1" 2>/dev/null); [ -n "${p:-}" ] && kill -0 "$p" 2>/dev/null; }
http_code() { curl -s -o /dev/null -w '%{http_code}' -m 3 "$1" 2>/dev/null; }
health_state() {
  # Best-effort: pull the YOLO model state out of /health JSON.
  curl -s -m 3 "http://127.0.0.1:8000/health" 2>/dev/null \
    | sed -n 's/.*"state": *"\([a-z]*\)".*/\1/p' | head -1
}

printf "${C_INFO}== YOLO dev status ==${C_RESET}\n"

# Backend
if pid_alive "$STATE/backend.pid"; then
  code=$(http_code "http://127.0.0.1:8000/health")
  st=$(health_state)
  case "$st" in
    ready)   printf "  Backend   : %s (pid %s, /health=%s, model=%s)\n" "$(ok RUNNING)" "$(cat "$STATE/backend.pid")" "$code" "$(ok READY)";;
    loading) printf "  Backend   : %s (pid %s, /health=%s, model=%s)\n" "$(ok RUNNING)" "$(cat "$STATE/backend.pid")" "$code" "$(warn LOADING)";;
    *)       printf "  Backend   : %s (pid %s, /health=%s, model=%s)\n" "$(ok RUNNING)" "$(cat "$STATE/backend.pid")" "$code" "$(bad "$st")";;
  esac
elif ss -ltn 'sport = :8000' 2>/dev/null | tail -n +2 | grep -q .; then
  printf "  Backend   : %s (port 8000 busy, not managed by dev:all)\n" "$(bad PORT-BUSY)"
else
  printf "  Backend   : %s\n" "$(warn stopped)"
  if [ -s "$STATE/backend.log" ]; then
    printf "  Backend log tail (reason it may have stopped):\n"
    sed 's/^/    /' "$STATE/backend.log" | tail -n 15
  fi
fi

# Vite
if pid_alive "$STATE/vite.pid"; then
  code=$(http_code "http://127.0.0.1:5173")
  printf "  Frontend  : %s (pid %s, :5173=%s)\n" "$(ok RUNNING)" "$(cat "$STATE/vite.pid")" "$code"
elif ss -ltn 'sport = :5173' 2>/dev/null | tail -n +2 | grep -q .; then
  printf "  Frontend  : %s (port 5173 busy, not managed by dev:all)\n" "$(bad PORT-BUSY)"
else
  printf "  Frontend  : %s\n" "$(warn stopped)"
fi

# Cloudflare
if pid_alive "$STATE/cloudflared.pid"; then
  printf "  Tunnel     : %s (pid %s)\n" "$(ok RUNNING)" "$(cat "$STATE/cloudflared.pid")"
else
  printf "  Tunnel     : %s\n" "$(warn stopped)"
fi

# Public URL
if [ -f "$STATE/public-url.txt" ]; then
  printf "  Public URL : %s\n" "$(pct "$(cat "$STATE/public-url.txt")")"
else
  printf "  Public URL : %s\n" "$(warn none)"
fi

printf "\n  Local frontend: http://localhost:5173\n  Local backend:  http://localhost:8000/health\n"
