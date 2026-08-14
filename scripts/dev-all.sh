#!/usr/bin/env bash
#
# YOLO project - one-command dev startup (backend + Vite + Cloudflare tunnel).
#
# Runs from inside WSL. Backend + Vite are WSL processes; cloudflared runs on the
# Windows side via WSL interop (powershell.exe / taskkill.exe / wslpath).
#
# Sequence:
#   1. Restart any stale Vite / cloudflared from a previous run.
#   2. Reuse a running backend if one exists (model already loaded), else start one.
#   3. Start cloudflared quick tunnel -> http://127.0.0.1:5173, capture the URL.
#   4. Start Vite (with VITE_PUBLIC_URL=<tunnel URL>).
#   5. Keep everything alive; report crashes; clean up on Ctrl+C.
#
# The backend + loaded YOLO model are long-lived: Ctrl+C stops only Vite and the
# tunnel so the next `dev:all` reuses the model instead of re-paying the cold start.
# Use `npm run dev:stop` to stop the backend too.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
STATE="$ROOT/.dev"
mkdir -p "$STATE"

CF_PID="$STATE/cloudflared.pid"
CF_LOG="$STATE/cloudflared.log"
CF_URL="$STATE/public-url.txt"
VITE_PID="$STATE/vite.pid"
VITE_LOG="$STATE/vite.log"
BACKEND_PID="$STATE/backend.pid"
BACKEND_LOG="$STATE/backend.log"

: >"$CF_LOG"; : >"$CF_URL"

C_RESET='\033[0m'; C_INFO='\033[1;36m'; C_OK='\033[1;32m'; C_WARN='\033[1;33m'; C_ERR='\033[1;31m'
log()   { printf "${C_INFO}[dev]${C_RESET} %s\n" "$*"; }
ok()    { printf "${C_OK}[dev]${C_RESET} %s\n" "$*"; }
warn()  { printf "${C_WARN}[dev]${C_RESET} %s\n" "$*"; }
err()   { printf "${C_ERR}[dev]${C_RESET} %s\n" "$*" >&2; }

pid_alive() { [ -f "$1" ] && local p; p=$(cat "$1" 2>/dev/null); [ -n "${p:-}" ] && kill -0 "$p" 2>/dev/null; }

stop_pid() { # stop a WSL pid from a pid file
  if [ -f "$1" ]; then
    local p; p=$(cat "$1" 2>/dev/null)
    [ -n "${p:-}" ] && kill "$p" 2>/dev/null
    rm -f "$1"
  fi
}

stop_cloudflared() {
  if [ -f "$CF_PID" ]; then
    local p; p=$(cat "$CF_PID" 2>/dev/null)
    if [ -n "${p:-}" ] && kill -0 "$p" 2>/dev/null; then
      warn "Stopped cloudflared (pid $p)"
      kill "$p" 2>/dev/null
    fi
    rm -f "$CF_PID"
  fi
}

cleanup() {
  log "Stopping Vite + Cloudflare tunnel..."
  stop_pid "$VITE_PID"
  stop_cloudflared
  rm -f "$CF_URL"
  ok "Frontend + tunnel stopped. Backend/model still running on :8000 (stop it with: npm run dev:stop)"
}

port_pid() { # PID of the WSL process listening on a port, or empty
  local port=$1 line pid
  line=$(ss -ltnp "sport = :$port" 2>/dev/null | tail -n +2 | head -1)
  pid=$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9]\+\).*/\1/p')
  printf '%s' "$pid"
}

project_cmdline() { # true if process $1's command line references this project root
  local pid=$1
  [ -r "/proc/$pid/cmdline" ] || return 1
  tr '\0' ' ' <"/proc/$pid/cmdline" | grep -qF "$ROOT"
}

backend_state() { # YOLO model state from /health (ready|loading|idle), else empty
  curl -s -m 2 "http://127.0.0.1:8000/health" 2>/dev/null \
    | sed -n 's/.*"state": *"\([a-z]*\)".*/\1/p' | head -1
}

backend_pid_on_port() { # PID of a PROJECT-owned process listening on :8000, else empty
  local owner
  owner=$(port_pid 8000)
  if [ -n "$owner" ] && project_cmdline "$owner"; then echo "$owner"; fi
}

kill_project_port_owner() { # kill whatever THIS project has listening on a port
  local port=$1 owner
  owner=$(port_pid "$port")
  if [ -n "$owner" ] && project_cmdline "$owner"; then
    warn "Stopping stale project process on :$port (pid $owner)"
    kill "$owner" 2>/dev/null
    sleep 1
  fi
}

port_used() { # true if anything listens on the port
  local port=$1
  ss -ltn "sport = :$port" 2>/dev/null | tail -n +2 | grep -q .
}

check_port() {
  local port=$1 name=$2
  if port_used "$port"; then
    local owner pid
    pid=$(port_pid "$port")
    if [ -n "$pid" ]; then
      owner=$(ps -o comm= -p "$pid" 2>/dev/null)
      owner="${owner:-unknown}"
      err "${name} port $port is already in use by process $pid (${owner})."
      err "Kill it (e.g. kill $pid) or close the app using it, then re-run npm run dev:all."
    else
      err "${name} port $port is already in use by another process."
      err "Find it with: ss -ltnp 'sport = :$port'  |  netstat -ano | findstr :$port"
    fi
    return 1
  fi
  return 0
}

find_cloudflared() {
  local p
  if [ -n "${CLOUDFLARED_PATH:-}" ] && [ -f "$CLOUDFLARED_PATH" ]; then echo "$CLOUDFLARED_PATH"; return 0; fi
  if command -v cloudflared.exe >/dev/null 2>&1; then command -v cloudflared.exe; return 0; fi
  if command -v cloudflared >/dev/null 2>&1; then command -v cloudflared; return 0; fi
  for p in \
    "/mnt/c/Windows/System32/cloudflared.exe" \
    "/mnt/c/Program Files/cloudflared/cloudflared.exe" \
    "/mnt/c/Program Files (x86)/cloudflared/cloudflared.exe"; do
    if [ -f "$p" ]; then echo "$p"; return 0; fi
  done
  return 1
}

start_cloudflared() {
  local cf url i origin ip
  cf="$(find_cloudflared)" || {
    err "cloudflared not found."
    err "Install it on Windows (winget install cloudflare.cloudflared) or set CLOUDFLARED_PATH=/mnt/c/path/to/cloudflared.exe"
    return 1
  }

  # cloudflared runs on Windows but Vite runs in WSL. WSL localhost forwarding is
  # not always enabled, so point the tunnel at the WSL VM IP (reachable from
  # Windows directly) rather than 127.0.0.1.
  origin="http://127.0.0.1:5173"
  ip=$(hostname -I 2>/dev/null | awk '{print $1}')
  if [ -n "$ip" ]; then
    origin="http://$ip:5173"
  fi

  stop_cloudflared
  log "Starting Cloudflare tunnel -> $origin"
  # Launch the Windows cloudflared directly from WSL (interop). All output goes
  # to one log file; cloudflared prints the trycloudflare URL on stderr.
  "$cf" tunnel --url "$origin" >"$CF_LOG" 2>&1 &
  echo $! >"$CF_PID"
  log "cloudflared launched (pid $(cat "$CF_PID")). Waiting for public URL..."

  for i in $(seq 1 120); do
    url=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$CF_LOG" 2>/dev/null | head -1)
    if [ -n "$url" ]; then
      printf '%s' "$url" >"$CF_URL"
      ok "Cloudflare URL: ${C_OK}$url${C_RESET}"
      return 0
    fi
    if ! pid_alive "$CF_PID"; then
      warn "cloudflared exited early:"
      tail -n 20 "$CF_LOG" 2>/dev/null
      rm -f "$CF_PID"
      return 1
    fi
    sleep 1
  done
  err "Timed out waiting for the Cloudflare URL. See $CF_LOG"
  rm -f "$CF_PID"
  return 1
}

start_backend() {
  stop_pid "$BACKEND_PID"
  log "Starting backend (uvicorn) on :8000"
  (cd "$BACKEND" && exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 >"$BACKEND_LOG" 2>&1) &
  echo $! >"$BACKEND_PID"
}

start_vite() {
  stop_pid "$VITE_PID"
  local url
  url="$(cat "$CF_URL" 2>/dev/null || true)"
  log "Starting Vite on :5173 (VITE_PUBLIC_URL=$url)"
  (cd "$FRONTEND" && exec env VITE_PUBLIC_URL="$url" npm run dev >"$VITE_LOG" 2>&1) &
  echo $! >"$VITE_PID"
}

wait_for() { # wait_for <url> <seconds> ; returns 0 when HTTP 2xx/3xx
  local url=$1 tries=$2 i code
  for i in $(seq 1 "$tries"); do
    code=$(curl -s -o /dev/null -w '%{http_code}' -m 2 "$url" 2>/dev/null || echo 000)
    if [ "$code" != "000" ]; then return 0; fi
    sleep 1
  done
  return 1
}

wait_model_ready() { # wait for the YOLO model to reach state ready (cold start)
  local tries=${1:-90} i st
  for i in $(seq 1 "$tries"); do
    if ! pid_alive "$BACKEND_PID"; then
      err "BACKEND crashed during model warm-up. Last output:"
      tail -n 40 "$BACKEND_LOG" 2>/dev/null
      return 1
    fi
    st=$(curl -s -m 2 "http://127.0.0.1:8000/health" 2>/dev/null | sed -n 's/.*"state": *"\([a-z]*\)".*/\1/p' | head -1)
    case "$st" in
      ready)  ok "Model ready (loaded once at startup)."; return 0;;
      loading) sleep 2;;
      *)      sleep 2;;
    esac
  done
  err "Model not ready after $((tries * 2))s. Check $BACKEND_LOG"
  return 1
}

main() {
  log "YOLO dev:all (backend + Vite + Cloudflare tunnel)"
  log "Root: $ROOT"

  # The backend is long-lived and survives restarts of Vite / the tunnel. Only
  # Vite and cloudflared are freely restarted here.
  if pid_alive "$VITE_PID"; then warn "Restarting Vite"; stop_pid "$VITE_PID"; fi
  if pid_alive "$CF_PID"; then warn "Restarting Cloudflare tunnel"; stop_cloudflared; fi
  kill_project_port_owner 5173
  rm -f "$CF_URL"

  # ---- Backend: reuse an already-running one (never kill a healthy backend). ----
  local reuse_pid st
  reuse_pid="$(cat "$BACKEND_PID" 2>/dev/null || true)"
  if [ -n "$reuse_pid" ] && ! kill -0 "$reuse_pid" 2>/dev/null; then reuse_pid=""; fi
  if [ -z "$reuse_pid" ]; then reuse_pid="$(backend_pid_on_port)"; fi

  if [ -n "$reuse_pid" ]; then
    echo "$reuse_pid" >"$BACKEND_PID"
    st="$(backend_state)"
    ok "Backend already running -> reusing PID $reuse_pid (model state: ${st:-?})"
  else
    check_port 8000 "Backend" || return 1
    start_backend
    log "Starting backend -> model initialization..."
  fi

  # Cloudflare tunnel first so Vite can receive the live public URL.
  start_cloudflared || return 1
  start_vite

  # Small wait for readiness.
  wait_for "http://127.0.0.1:5173" 30 || warn "Vite not responding yet"
  wait_for "http://127.0.0.1:8000/health" 30 || warn "Backend not responding yet (cold start?)"

  printf '\n'
  ok "Local frontend: http://localhost:5173"
  ok "Local backend:  http://localhost:8000/health"
  ok "Public URL:     $(cat "$CF_URL")"
  ok "Backend stays alive after exit; stop it with: npm run dev:stop"
  printf '\n'

  trap cleanup INT TERM EXIT

  # Wait for the YOLO model to finish cold-starting in the background. The backend
  # stays up and accepts connections (WebRTC/phone unaffected) during warm-up.
  wait_model_ready 90 || { cleanup; return 1; }
  ok "Backend ready -> YOLO loaded once"
  printf '\n'

  # Supervisor: keep children alive, report crashes.
  while true; do
    if ! pid_alive "$BACKEND_PID"; then
      err "BACKEND crashed. Last output:"
      tail -n 40 "$BACKEND_LOG" 2>/dev/null
      break
    fi
    if ! pid_alive "$VITE_PID"; then
      err "FRONTEND (Vite) crashed. Last output:"
      tail -n 40 "$VITE_LOG" 2>/dev/null
      break
    fi
    if [ -f "$CF_PID" ] && ! pid_alive "$CF_PID"; then
      warn "CLOUDFLARED stopped. Last output:"
      tail -n 20 "$CF_LOG" 2>/dev/null
      warn "Continuing with local access only. Re-run npm run dev:all to restart the tunnel."
      rm -f "$CF_PID" "$CF_URL"
    fi
    sleep 2
  done

  cleanup
  return 1
}

main "$@"
