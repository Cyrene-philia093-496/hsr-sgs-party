#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PY_EXE="${PY_EXE:-}"
if [[ -z "$PY_EXE" && -x ".venv/bin/python" ]]; then
  PY_EXE=".venv/bin/python"
elif [[ -z "$PY_EXE" ]]; then
  PY_EXE="$(command -v python3 || command -v python)"
fi

if ! "$PY_EXE" -c "import aiohttp" >/dev/null 2>&1; then
  echo "[1/2] Installing lightweight WebUI dependency (aiohttp)..."
  "$PY_EXE" -m pip install -r requirements.txt
fi

URL="http://127.0.0.1:8765/"
echo "[2/2] Starting HSR x SGS WebUI at ${URL} ..."
echo "Tip: On first run, open '模型中心' in the top-right corner to download the local LLM pack."
(sleep 1.5 && (xdg-open "$URL" >/dev/null 2>&1 || open "$URL" >/dev/null 2>&1 || true)) &

exec "$PY_EXE" -u sgs_engine/play_ui_server.py \
  --host 127.0.0.1 --port 8765 \
  --llm-backend llama \
  --llama-url http://127.0.0.1:8890
