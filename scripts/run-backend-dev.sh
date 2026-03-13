#!/usr/bin/env bash
set -euo pipefail

RUNNER="uvicorn"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --runner)
      RUNNER="${2:-}"
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
ENV_FILE="$BACKEND_DIR/.env"
PYTHON_BIN="$BACKEND_DIR/.venv/bin/python"
UVICORN_BIN="$BACKEND_DIR/.venv/bin/uvicorn"
FASTAPI_BIN="$BACKEND_DIR/.venv/bin/fastapi"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing backend/.env." >&2
  echo "Copy backend/.env.example to backend/.env, set INTERNAL_API_SECRET, then retry." >&2
  exit 1
fi

if ! grep -Eq '^[[:space:]]*INTERNAL_API_SECRET[[:space:]]*=[[:space:]]*[^[:space:]].*$' "$ENV_FILE"; then
  echo "backend/.env is missing INTERNAL_API_SECRET." >&2
  echo "Set the same value in backend/.env and frontend/.env.local, then retry." >&2
  exit 1
fi

if [[ ! -x "$PYTHON_BIN" || ! -x "$UVICORN_BIN" ]]; then
  echo "Missing backend virtualenv executables." >&2
  echo "Create backend/.venv and install dependencies with: cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -e \".[dev]\"" >&2
  exit 1
fi

cd "$BACKEND_DIR"
export MPLCONFIGDIR="${MPLCONFIGDIR:-$BACKEND_DIR/.cache/matplotlib}"
mkdir -p "$MPLCONFIGDIR" "$BACKEND_DIR/model-cache"

read -r HOST PORT < <(
  "$PYTHON_BIN" - <<'PY'
from app.core.config import SettingsConfigurationError, get_settings

try:
    settings = get_settings()
except SettingsConfigurationError as exc:
    raise SystemExit(str(exc))

print(settings.recognition_host, settings.recognition_port)
PY
)

echo "Starting recognition backend on http://$HOST:$PORT with $RUNNER"

if [[ "$RUNNER" == "uvicorn" ]]; then
  exec "$UVICORN_BIN" app.main:app --host "$HOST" --port "$PORT" --reload
fi

if [[ "$RUNNER" == "fastapi" ]]; then
  if "$FASTAPI_BIN" --help >/dev/null 2>&1; then
    exec "$FASTAPI_BIN" dev app/main.py --host "$HOST" --port "$PORT"
  fi

  echo "\"fastapi dev\" is not available in backend/.venv." >&2
  echo "Reinstall backend dependencies: cd backend && source .venv/bin/activate && pip install -e \".[dev]\"" >&2
  exit 1
fi

echo "Unsupported runner: $RUNNER" >&2
exit 1
