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
  echo "Launching IELTS Folio V26.2 Exam & Sync Server..."
  exec "$PY_EXE" "scripts/start_exam_server.py" "$@"
fi

# Check if 127.0.0.1:8765 is ALREADY serving healthy IELTS Folio (/api/health)
if command -v curl >/dev/null 2>&1; then
  RUNNING_URL=""
  if curl -sk --connect-timeout 1 --max-time 2 "https://127.0.0.1:8765/api/health" 2>/dev/null | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
    RUNNING_URL="https://127.0.0.1:8765/ielts-notes.html"
  elif curl -s --connect-timeout 1 --max-time 2 "http://127.0.0.1:8765/api/health" 2>/dev/null | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
    RUNNING_URL="http://127.0.0.1:8765/ielts-notes.html"
  fi
  if [[ -n "$RUNNING_URL" ]]; then
    echo "[OK] 检测到 IELTS Folio 服务已在 127.0.0.1:8765 运行，直接打开浏览器：$RUNNING_URL"
    if command -v open >/dev/null 2>&1; then
      open "$RUNNING_URL" >/dev/null 2>&1 || true
    elif command -v xdg-open >/dev/null 2>&1; then
      xdg-open "$RUNNING_URL" >/dev/null 2>&1 || true
    fi
    exit 0
  fi
fi

echo "============================================================================"
echo "  IELTS Folio V26.2 - Local, LAN & HTTPS/PWA Exam / Sync Server (macOS/Linux)"
echo "============================================================================"
echo "  [1] 本机安全模式 (127.0.0.1)"
echo "  [2] 局域网联机模式 (同 Wi-Fi/热点 HTTP 快速扫码)"
echo "  [3] 局域网 HTTPS + PWA 离线模式 (默认推荐：IPv4/IPv6 双栈 + 换网自动刷新 + iPhone 断网秒开/录音)"
echo "----------------------------------------------------------------------------"

LAUNCH_MODE="3"
if [[ -t 0 ]]; then
  USER_MODE=""
  if read -r -t 5 -p "请选择启动模式 [1/2/3] (5秒后默认选择 3): " USER_MODE; then
    case "${USER_MODE}" in
      1) LAUNCH_MODE="1" ;;
      2) LAUNCH_MODE="2" ;;
      3|"") LAUNCH_MODE="3" ;;
      *) LAUNCH_MODE="3" ;;
    esac
  else
    echo ""
  fi
fi

echo ""
case "$LAUNCH_MODE" in
  1)
    echo "[LOCAL] 正在启动本机安全模式 (127.0.0.1)..."
    exec "$PY_EXE" "scripts/start_exam_server.py"
    ;;
  2)
    echo "[LAN HTTP] 正在启动局域网联机模式 (IPv4+IPv6 双栈)..."
    echo "           启动后终端将显示 LAN 地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan
    ;;
  *)
    echo "[LAN HTTPS+PWA] 正在启动局域网 HTTPS + PWA 离线模式 (双栈 + 自动 Root CA + 换网热更新 SAN + mDNS)..."
    echo "                启动后终端将醒目显示主地址 (.local)、IP 备选地址、首次证书安装地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan --https
    ;;
esac
