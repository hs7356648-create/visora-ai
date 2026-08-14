#!/usr/bin/env bash
# Stop all processes started by `npm run dev:all`.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE="$ROOT/.dev"
C_RESET='\033[0m'; C_INFO='\033[1;36m'; C_OK='\033[1;32m'
log() { printf "${C_INFO}[dev]${C_RESET} %s\n" "$*"; }
ok()  { printf "${C_OK}[dev]${C_RESET} %s\n" "$*"; }

stop_pid() {
  if [ -f "$1" ]; then
    local p; p=$(cat "$1" 2>/dev/null)
    if [ -n "${p:-}" ] && kill -0 "$p" 2>/dev/null; then
      log "Stopping $(basename "$1" .pid) (pid $p)"
      kill "$p" 2>/dev/null
    fi
    rm -f "$1"
  fi
}

port_pid() {
  local port=$1 line pid
  line=$(ss -ltnp "sport = :$port" 2>/dev/null | tail -n +2 | head -1)
  pid=$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9]\+\).*/\1/p')
  printf '%s' "$pid"
}

kill_project_port_owner() { # free a port if THIS project still owns it
  local port=$1 owner
  owner=$(port_pid "$port")
  if [ -n "$owner" ] && [ -r "/proc/$owner/cmdline" ]; then
    if tr '\0' ' ' <"/proc/$owner/cmdline" | grep -qF "$ROOT"; then
      log "Stopping project process on :$port (pid $owner)"
      kill "$owner" 2>/dev/null
    fi
  fi
}

stop_pid "$STATE/vite.pid"
stop_pid "$STATE/backend.pid"
stop_pid "$STATE/cloudflared.pid"
kill_project_port_owner 5173
kill_project_port_owner 8000
rm -f "$STATE/public-url.txt"
ok "Done."
