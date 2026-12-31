#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PY_EXE=""
if [[ -n "${CONDA_PREFIX:-}" && -x "${CONDA_PREFIX}/bin/python" ]]; then
  PY_EXE="${CONDA_PREFIX}/bin/python"
elif [[ -n "${CONDA_PREFIX:-}" && -x "${CONDA_PREFIX}/python.exe" ]]; then
  PY_EXE="${CONDA_PREFIX}/python.exe"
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

ASR_PY_EXE=""
ASR_DISABLED=0
if [[ -n "${FOLIO_SPEECH_PYTHON:-}" ]]; then
  _folio_asr_low="$(printf '%s' "${FOLIO_SPEECH_PYTHON}" | tr '[:upper:]' '[:lower:]')"
  case "$_folio_asr_low" in
    none|off|0|false|disabled)
      ASR_DISABLED=1
      ;;
    *)
      if [[ -x "${FOLIO_SPEECH_PYTHON}" || -f "${FOLIO_SPEECH_PYTHON}" ]]; then
        ASR_PY_EXE="${FOLIO_SPEECH_PYTHON}"
      fi
      ;;
  esac
elif [[ -f "W:/conda/envs/folio-asr/python.exe" ]]; then
  ASR_PY_EXE="W:\\conda\\envs\\folio-asr\\python.exe"
elif [[ -x "/w/conda/envs/folio-asr/python.exe" ]]; then
  ASR_PY_EXE="/w/conda/envs/folio-asr/python.exe"
else
  for _asr_cand in \
    "${HOME}/miniconda3/envs/folio-asr/bin/python" \
    "${HOME}/anaconda3/envs/folio-asr/bin/python" \
    "${HOME}/mambaforge/envs/folio-asr/bin/python" \
    "/opt/conda/envs/folio-asr/bin/python"
  do
    if [[ -x "$_asr_cand" ]]; then
      ASR_PY_EXE="$_asr_cand"
      break
    fi
  done
fi

ASR_ARGS=()
ASR_STATUS_LINE="[ASR] Optional local worker not installed"
if [[ "$ASR_DISABLED" -eq 1 ]]; then
  ASR_STATUS_LINE="[ASR] Disabled via FOLIO_SPEECH_PYTHON"
elif [[ -n "$ASR_PY_EXE" ]]; then
  ASR_ARGS=(--asr-python "$ASR_PY_EXE")
  if [[ "$ASR_PY_EXE" == "W:\\conda\\envs\\folio-asr\\python.exe" ]]; then
    ASR_STATUS_LINE="[ASR] Ready: W:\\conda\\envs\\folio-asr"
  else
    _asr_dir="$(dirname "$ASR_PY_EXE")"
    if [[ "$(basename "$_asr_dir")" == "bin" ]]; then
      _asr_dir="$(dirname "$_asr_dir")"
    fi
    ASR_STATUS_LINE="[ASR] Ready: ${_asr_dir}"
  fi
fi

# Direct CLI pass-through when arguments are supplied (e.g. ./start_ielts_exam.sh --lan --https)
if [[ $# -gt 0 ]]; then
  echo "Launching IELTS Folio V26.6 Exam & Sync Server..."
  echo "$ASR_STATUS_LINE"
  exec "$PY_EXE" "scripts/start_exam_server.py" ${ASR_ARGS[@]+"${ASR_ARGS[@]}"} "$@"
fi

# Check if 127.0.0.1:8765 is ALREADY serving healthy IELTS Folio (/api/health)
if command -v curl >/dev/null 2>&1; then
  RUNNING_URL=""
  RUNNING_HEALTH=""
  _h_https="$(curl -sk --connect-timeout 1 --max-time 2 "https://127.0.0.1:8765/api/health" 2>/dev/null || true)"
  if printf '%s' "$_h_https" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
    RUNNING_URL="https://127.0.0.1:8765/ielts-notes.html"
    RUNNING_HEALTH="$_h_https"
  else
    _h_http="$(curl -s --connect-timeout 1 --max-time 2 "http://127.0.0.1:8765/api/health" 2>/dev/null || true)"
    if printf '%s' "$_h_http" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
      RUNNING_URL="http://127.0.0.1:8765/ielts-notes.html"
      RUNNING_HEALTH="$_h_http"
    fi
  fi
  if [[ -n "$RUNNING_URL" ]]; then
    RUNNING_ASR_STATUS="[ASR] Optional local worker not installed on running server"
    if printf '%s' "$RUNNING_HEALTH" | grep -Eq '"speechAssessReady"[[:space:]]*:[[:space:]]*true'; then
      RUNNING_ASR_STATUS="[ASR] Ready (warm) on running server"
    elif printf '%s' "$RUNNING_HEALTH" | grep -Eq '"speechAssessConfigured"[[:space:]]*:[[:space:]]*true'; then
      RUNNING_ASR_STATUS="[ASR] Ready (lazy-start) on running server"
    fi
    echo "[OK] 检测到 IELTS Folio V26.6 服务已在 127.0.0.1:8765 运行，直接打开浏览器：$RUNNING_URL"
    echo "     ${RUNNING_ASR_STATUS}"
    if command -v open >/dev/null 2>&1; then
      open "$RUNNING_URL" >/dev/null 2>&1 || true
    elif command -v xdg-open >/dev/null 2>&1; then
      xdg-open "$RUNNING_URL" >/dev/null 2>&1 || true
    fi
    exit 0
  fi
fi

echo "============================================================================"
echo "  IELTS Folio V26.6 - Local, LAN & HTTPS/PWA Exam / Sync Server (macOS/Linux)"
echo "============================================================================"
echo "  ${ASR_STATUS_LINE}"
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
    exec "$PY_EXE" "scripts/start_exam_server.py" ${ASR_ARGS[@]+"${ASR_ARGS[@]}"}
    ;;
  2)
    echo "[LAN HTTP] 正在启动局域网联机模式 (IPv4+IPv6 双栈)..."
    echo "           启动后终端将显示 LAN 地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan ${ASR_ARGS[@]+"${ASR_ARGS[@]}"}
    ;;
  *)
    echo "[LAN HTTPS+PWA] 正在启动局域网 HTTPS + PWA 离线模式 (双栈 + 自动 Root CA + 换网热更新 SAN + mDNS)..."
    echo "                启动后终端将醒目显示主地址 (.local)、IP 备选地址、首次证书安装地址与 6 位配对码。"
    exec "$PY_EXE" "scripts/start_exam_server.py" --lan --https ${ASR_ARGS[@]+"${ASR_ARGS[@]}"}
    ;;
esac
