#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PY_EXE=""
if [[ -n "${CONDA_PREFIX:-}" && -x "${CONDA_PREFIX}/bin/python" ]]; then
  PY_EXE="${CONDA_PREFIX}/bin/python"
elif command -v python3 >/dev/null 2>&1; then
  PY_EXE="$(command -v python3)"
elif command -v python >/dev/null 2>&1; then
  PY_EXE="$(command -v python)"
else
  echo "[ERROR] Python 3 not found. Please install Python 3.8+ and retry." >&2
  exit 1
fi

if [[ ! -f "dist/personal/ielts-notes.html" ]]; then
  echo "[INIT] 未检测到 dist/personal/ielts-notes.html，正在自动初始化并构建个人离线本..."
  "$PY_EXE" "scripts/build.py" --profile personal --init
fi

# Direct CLI pass-through when arguments are supplied (e.g. ./start_ielts_exam.sh --lan --https)
if [[ $# -gt 0 ]]; then
  echo "Launching IELTS Folio V25.8 Exam & Sync Server..."
  exec "$PY_EXE" "scripts/start_exam_server.py" "$@"
fi

echo "============================================================================"
echo "  IELTS Folio V25.8 - Local, LAN & HTTPS/PWA Exam / Sync Server (macOS/Linux)"
echo "============================================================================"
echo "  [1] 本机安全模式 (127.0.0.1，默认)"
echo "  [2] 局域网联机模式 (同 Wi-Fi/热点 HTTP 快速扫码)"
echo "  [3] 局域网 HTTPS + PWA 离线模式 (推荐 iPhone/iPad：自动证书 + 断网秒开 + 解锁录音)"
echo "----------------------------------------------------------------------------"

LAUNCH_MODE="1"
if [[ -t 0 ]]; then
  USER_MODE=""
  if read -r -t 5 -p "请选择启动模式 [1/2/3] (5秒后默认选择 1): " USER_MODE; then
    case "${USER_MODE}" in
      2) LAUNCH_MODE="2" ;;
      3) LAUNCH_MODE="3" ;;
      *) LAUNCH_MODE="1" ;;
    esac
  else
    echo ""
  fi
fi

echo ""
case "$LAUNCH_MODE" in
  3)
    echo "[LAN HTTPS+PWA] 正在启动局域网 HTTPS + PWA 离线模式 (自动 Root CA + 动态 SAN + mDNS)..."
    echo "                启动后终端将醒目显示主地址 (.local)、IP 备选地址、首次证书安装地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan --https
    ;;
  2)
    echo "[LAN HTTP] 正在启动局域网联机模式 (0.0.0.0)..."
    echo "           启动后终端将显示 LAN 地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan
    ;;
  *)
    echo "[LOCAL] 正在启动本机安全模式 (127.0.0.1)..."
    exec "$PY_EXE" "scripts/start_exam_server.py"
    ;;
esac
