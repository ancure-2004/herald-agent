#!/usr/bin/env bash
set -e

FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
  esac
done

export NEXT_TELEMETRY_DISABLED=1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
ENGINE_DIR="$ROOT_DIR/engines/dental-clinic-engine"
ENGINE_PORT="${ENGINE_PORT:-3001}"
FALLBACK_VENV_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/herald/backend-venv"

echo "=========================================================================="
echo " Starting Herald - Multi-Agent Operations Engine (Backend: 8000 | UI: 3000 | Engine: $ENGINE_PORT)"
echo "=========================================================================="

# 1. Inspect and optionally free ports 8000, 3000, $ENGINE_PORT before starting
port_pids() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -ti :"$port" 2>/dev/null || true
  elif command -v fuser >/dev/null 2>&1; then
    fuser -n tcp "$port" 2>/dev/null | tr -s ' ' '\n' | grep -E '^[0-9]+$' || true
  fi
}

kill_port() {
  local port="$1"
  if command -v fuser >/dev/null 2>&1; then
    fuser -k -n tcp "$port" >/dev/null 2>&1 || true
  elif command -v lsof >/dev/null 2>&1; then
    local pids
    pids=$(lsof -ti :"$port" 2>/dev/null || true)
    if [ -n "$pids" ]; then
      kill -9 $pids 2>/dev/null || true
    fi
  fi
}

check_and_free_port() {
  local port="$1"
  local pids
  pids=$(port_pids "$port")
  if [ -z "$pids" ]; then
    return 0
  fi

  local proc_info
  proc_info=$(ps -o pid=,comm=,args= -p "$(echo "$pids" | tr '\n' ',' | sed 's/,$//')" 2>/dev/null || echo "PID(s): $pids")

  if [ "$FORCE" -eq 1 ]; then
    echo "--> Port $port is busy ($proc_info). --force specified; stopping owning process..."
    kill_port "$port"
    return 0
  fi

  if [ -t 0 ]; then
    echo "--> Port $port is already in use by:"
    echo "    $proc_info"
    read -r -p "    Stop this process and continue? [y/N] " reply
    case "$reply" in
      [yY]|[yY][eE][sS])
        kill_port "$port"
        return 0
        ;;
      *)
        echo "Error: Refusing to kill process on port $port. Re-run with --force to override." >&2
        exit 1
        ;;
    esac
  fi

  echo "Error: Port $port is already in use by: $proc_info" >&2
  echo "       Non-interactive mode refuses to kill busy ports. Re-run with --force to override." >&2
  exit 1
}

echo "--> Checking ports 8000, 3000, $ENGINE_PORT..."
check_and_free_port 8000
check_and_free_port 3000
check_and_free_port "$ENGINE_PORT"

# 2. Trap cleanup on exit
BACKEND_PID=""
FRONTEND_PID=""
ENGINE_PID=""

CLEANED_UP=0
cleanup() {
  if [ "$CLEANED_UP" -eq 1 ]; then
    return
  fi
  CLEANED_UP=1
  echo ""
  echo "--> Stopping Herald services..."
  if [ -n "$BACKEND_PID" ]; then kill -TERM "$BACKEND_PID" 2>/dev/null || true; fi
  if [ -n "$FRONTEND_PID" ]; then kill -TERM "$FRONTEND_PID" 2>/dev/null || true; fi
  if [ -n "$ENGINE_PID" ]; then kill -TERM "$ENGINE_PID" 2>/dev/null || true; fi
  
  sleep 1
  kill_port 8000
  kill_port 3000
  kill_port "$ENGINE_PORT"
  echo "--> Herald services stopped."
}
trap cleanup EXIT INT TERM

# 3. Resolve Python & Virtualenv
PYTHON_BIN=""
UVICORN_BIN=""

# Check if .venv exists and is healthy
if [ -d "$BACKEND_DIR/.venv" ]; then
  if "$BACKEND_DIR/.venv/bin/python" --version >/dev/null 2>&1; then
    PYTHON_BIN="$BACKEND_DIR/.venv/bin/python"
    UVICORN_BIN="$BACKEND_DIR/.venv/bin/uvicorn"
  fi
fi

# Fallback: check user-scoped fallback venv or system python
if [ -z "$PYTHON_BIN" ]; then
  if [ -x "$FALLBACK_VENV_DIR/bin/python" ]; then
    PYTHON_BIN="$FALLBACK_VENV_DIR/bin/python"
    UVICORN_BIN="$FALLBACK_VENV_DIR/bin/uvicorn"
  fi
fi

# Auto-create venv if neither is healthy
if [ -z "$PYTHON_BIN" ] || [ ! -x "$UVICORN_BIN" ]; then
  echo "--> Python venv missing or unhealthy. Setting up fresh backend venv..."
  if python3 -m venv "$BACKEND_DIR/.venv" 2>/dev/null; then
    PYTHON_BIN="$BACKEND_DIR/.venv/bin/python"
    UVICORN_BIN="$BACKEND_DIR/.venv/bin/uvicorn"
  else
    echo "--> Warning: Unable to create venv at $BACKEND_DIR/.venv (filesystem constraint). Creating at $FALLBACK_VENV_DIR..."
    mkdir -p "$(dirname "$FALLBACK_VENV_DIR")"
    python3 -m venv "$FALLBACK_VENV_DIR"
    PYTHON_BIN="$FALLBACK_VENV_DIR/bin/python"
    UVICORN_BIN="$FALLBACK_VENV_DIR/bin/uvicorn"
  fi

  echo "--> Installing backend dependencies..."
  "$PYTHON_BIN" -m pip install --quiet --upgrade pip
  "$PYTHON_BIN" -m pip install --quiet -e "$BACKEND_DIR"
fi

# Final sanity check for uvicorn
if [ ! -x "$UVICORN_BIN" ]; then
  echo "Error: uvicorn executable not found. Please ensure backend requirements are installed."
  exit 1
fi

echo "--> Using Python: $("$PYTHON_BIN" --version 2>&1) ($PYTHON_BIN)"

# 4. Start Backend
echo "--> Starting Backend on http://0.0.0.0:8000..."
(
  cd "$BACKEND_DIR"
  exec "$UVICORN_BIN" app.main:app --reload --host 0.0.0.0 --port 8000
) &
BACKEND_PID=$!

# 5. Start Frontend
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "--> Installing missing Frontend dependencies in $FRONTEND_DIR..."
  (cd "$FRONTEND_DIR" && npm install)
fi
echo "--> Starting Frontend on http://localhost:3000..."
(
  cd "$FRONTEND_DIR"
  exec npm run dev
) &
FRONTEND_PID=$!

# 6. Start Engine (Optional Preview Engine on $ENGINE_PORT)
if [ -d "$ENGINE_DIR" ] && [ -f "$ENGINE_DIR/package.json" ]; then
  if [ ! -d "$ENGINE_DIR/node_modules" ]; then
    echo "--> Installing missing Engine dependencies in $ENGINE_DIR..."
    (cd "$ENGINE_DIR" && npm install)
  fi
  echo "--> Starting Engine on http://localhost:$ENGINE_PORT..."
  (
    cd "$ENGINE_DIR"
    exec npm run dev -- -p "$ENGINE_PORT"
  ) &
  ENGINE_PID=$!
else
  echo "--> Engine directory not found or unconfigured; skipping Engine ($ENGINE_PORT)."
fi

# 7. Verify child services stayed alive during startup
sleep 2
check_alive() {
  local name="$1"
  local pid="$2"
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
    echo "Error: $name (PID $pid) exited unexpectedly during startup." >&2
    exit 1
  fi
}
check_alive "Backend" "$BACKEND_PID"
check_alive "Frontend" "$FRONTEND_PID"
check_alive "Engine" "$ENGINE_PID"

echo "=========================================================================="
echo " Herald Engine is running. Press Ctrl+C to terminate all services."
echo "=========================================================================="

wait
