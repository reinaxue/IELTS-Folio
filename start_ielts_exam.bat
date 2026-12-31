@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY_EXE="
set "PY_ARGS="
if defined CONDA_PREFIX if exist "%CONDA_PREFIX%\python.exe" set "PY_EXE=%CONDA_PREFIX%\python.exe"
if defined PY_EXE goto :py_done
where python >nul 2>nul
if not errorlevel 1 (
    set "PY_EXE=python"
    goto :py_done
)
where py >nul 2>nul
if not errorlevel 1 (
    set "PY_EXE=py"
    set "PY_ARGS=-3"
    goto :py_done
)
set "PY_EXE=python3"
:py_done

set "ASR_PY_EXE="
set "ASR_ENV_DIR="
set "ASR_DISABLED=0"
if not defined FOLIO_SPEECH_PYTHON goto :asr_autodetect
if /i "%FOLIO_SPEECH_PYTHON%"=="none" set "ASR_DISABLED=1"
if /i "%FOLIO_SPEECH_PYTHON%"=="off" set "ASR_DISABLED=1"
if /i "%FOLIO_SPEECH_PYTHON%"=="0" set "ASR_DISABLED=1"
if /i "%FOLIO_SPEECH_PYTHON%"=="false" set "ASR_DISABLED=1"
if /i "%FOLIO_SPEECH_PYTHON%"=="disabled" set "ASR_DISABLED=1"
if "%ASR_DISABLED%"=="1" goto :asr_done
if exist "%FOLIO_SPEECH_PYTHON%" set "ASR_PY_EXE=%FOLIO_SPEECH_PYTHON%"
goto :asr_resolve_dir

:asr_autodetect
if exist "W:\conda\envs\folio-asr\python.exe" set "ASR_PY_EXE=W:\conda\envs\folio-asr\python.exe"

:asr_resolve_dir
if not defined ASR_PY_EXE goto :asr_done
for %%I in ("%ASR_PY_EXE%") do set "ASR_ENV_DIR=%%~dpI"
if defined ASR_ENV_DIR if "%ASR_ENV_DIR:~-1%"=="\" set "ASR_ENV_DIR=%ASR_ENV_DIR:~0,-1%"
:asr_done

if exist "dist\personal\ielts-notes.html" goto :init_done
echo [INIT] 未检测到 dist\personal\ielts-notes.html，正在自动初始化并构建个人离线本...
"%PY_EXE%" %PY_ARGS% "scripts\build.py" --profile personal --init
if not errorlevel 1 goto :init_done
echo.
echo [ERROR] 自动构建 personal 离线本失败，请检查 Python 环境或日志输出。
pause
exit /b 1
:init_done

rem Direct CLI pass-through when arguments are supplied (e.g. start_ielts_exam.bat --lan --https or --fix-win-env)
if not "%~1"=="" goto :direct_run

rem Before starting Python, check if 127.0.0.1:8765 is ALREADY serving healthy IELTS Folio (/api/health)
set "RUNNING_URL="
set "RUNNING_HEALTH_TMP=%TEMP%\ielts_folio_health_%RANDOM%_%RANDOM%.tmp"
where curl.exe >nul 2>nul
if errorlevel 1 goto :show_menu
curl.exe -sk --connect-timeout 1 --max-time 2 "https://127.0.0.1:8765/api/health" >"%RUNNING_HEALTH_TMP%" 2>nul
findstr /r /c:"\"ok\"[ ]*:[ ]*true" "%RUNNING_HEALTH_TMP%" >nul 2>nul
if not errorlevel 1 set "RUNNING_URL=https://127.0.0.1:8765/ielts-notes.html"
if defined RUNNING_URL goto :already_running
curl.exe -s --connect-timeout 1 --max-time 2 "http://127.0.0.1:8765/api/health" >"%RUNNING_HEALTH_TMP%" 2>nul
findstr /r /c:"\"ok\"[ ]*:[ ]*true" "%RUNNING_HEALTH_TMP%" >nul 2>nul
if not errorlevel 1 set "RUNNING_URL=http://127.0.0.1:8765/ielts-notes.html"
if defined RUNNING_URL goto :already_running
if exist "%RUNNING_HEALTH_TMP%" del /f /q "%RUNNING_HEALTH_TMP%" >nul 2>nul
goto :show_menu

:already_running
set "RUNNING_ASR_STATUS=[ASR] Optional local worker not installed on running server"
findstr /r /c:"\"speechAssessConfigured\"[ ]*:[ ]*true" "%RUNNING_HEALTH_TMP%" >nul 2>nul
if not errorlevel 1 set "RUNNING_ASR_STATUS=[ASR] Ready (lazy-start) on running server"
findstr /r /c:"\"speechAssessReady\"[ ]*:[ ]*true" "%RUNNING_HEALTH_TMP%" >nul 2>nul
if not errorlevel 1 set "RUNNING_ASR_STATUS=[ASR] Ready (warm) on running server"
if exist "%RUNNING_HEALTH_TMP%" del /f /q "%RUNNING_HEALTH_TMP%" >nul 2>nul
echo ============================================================================
echo   IELTS Folio V26.6 - 检测到服务已在 127.0.0.1:8765 运行
echo ============================================================================
echo   %RUNNING_ASR_STATUS%
echo   [OK] 正在直接打开浏览器，避免重复启动漂移到 8766 端口：
echo        %RUNNING_URL%
echo   提示: 如需配置防火墙/本机 Root CA 信任，请运行 start_ielts_exam.bat --fix-win-env
start "" "%RUNNING_URL%"
timeout /t 2 >nul 2>nul
endlocal
exit /b 0

:show_menu
echo ============================================================================
echo   IELTS Folio V26.6 - Local, LAN ^& HTTPS/PWA Exam / Sync Server
echo ============================================================================
if defined ASR_PY_EXE goto :menu_asr_ready
if "%ASR_DISABLED%"=="1" goto :menu_asr_disabled
echo   [ASR] Optional local worker not installed
goto :menu_asr_done
:menu_asr_disabled
echo   [ASR] Disabled via FOLIO_SPEECH_PYTHON
goto :menu_asr_done
:menu_asr_ready
echo   [ASR] Ready: %ASR_ENV_DIR%
:menu_asr_done
echo   [1] 本机安全模式 (127.0.0.1)
echo   [2] 局域网联机模式 (同 Wi-Fi/热点 HTTP 快速扫码)
echo   [3] 局域网 HTTPS + PWA 离线模式 (默认推荐：IPv4/IPv6 双栈 + 换网自动刷新 + iPhone 断网秒开/录音)
echo   [4] 一键修复 Windows 防火墙 (Private/Public + mDNS) 与本机 Root CA 证书信任
echo ----------------------------------------------------------------------------

set "LAUNCH_MODE=3"
where choice >nul 2>nul
if errorlevel 1 goto :prompt_fallback

choice /c 1234 /t 5 /d 3 /n /m "请选择启动模式 [1/2/3/4] (5秒后默认选择 3): "
if errorlevel 4 (
    set "LAUNCH_MODE=4"
    goto :launch_mode
)
if errorlevel 3 (
    set "LAUNCH_MODE=3"
    goto :launch_mode
)
if errorlevel 2 (
    set "LAUNCH_MODE=2"
    goto :launch_mode
)
set "LAUNCH_MODE=1"
goto :launch_mode

:prompt_fallback
set "USER_MODE="
set /p "USER_MODE=请选择启动模式 [1=本机 / 2=局域网HTTP / 3=局域网HTTPS+PWA(默认) / 4=修复防火墙与证书]: "
if "%USER_MODE%"=="1" set "LAUNCH_MODE=1"
if "%USER_MODE%"=="2" set "LAUNCH_MODE=2"
if "%USER_MODE%"=="3" set "LAUNCH_MODE=3"
if "%USER_MODE%"=="4" set "LAUNCH_MODE=4"

:launch_mode
echo.
if "%LAUNCH_MODE%"=="4" goto :launch_fix_win_env
if "%LAUNCH_MODE%"=="3" goto :launch_lan_https
if "%LAUNCH_MODE%"=="2" goto :launch_lan

echo [LOCAL] 正在启动本机安全模式 (127.0.0.1)...
if defined ASR_PY_EXE goto :launch_local_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py"
goto :after_run
:launch_local_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --asr-python "%ASR_PY_EXE%"
goto :after_run

:launch_lan
echo [LAN HTTP] 正在启动局域网联机模式 (IPv4+IPv6 双栈)...
echo            启动后终端将显示 LAN 地址、6 位配对码与 Windows 环境自检结果。
if defined ASR_PY_EXE goto :launch_lan_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan
goto :after_run
:launch_lan_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan --asr-python "%ASR_PY_EXE%"
goto :after_run

:launch_lan_https
echo [LAN HTTPS+PWA] 正在启动局域网 HTTPS + PWA 离线模式 (双栈 + 自动 Root CA + 换网热更新 SAN + mDNS)...
echo                 启动后终端将醒目显示主地址 (.local)、IP 备选地址、首次证书安装地址、6 位配对码与自检状态。
if defined ASR_PY_EXE goto :launch_lan_https_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan --https
goto :after_run
:launch_lan_https_asr
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan --https --asr-python "%ASR_PY_EXE%"
goto :after_run

:launch_fix_win_env
echo [FIX-WIN-ENV] 正在配置本机 Root CA 证书信任与 Windows 防火墙 (Private/Public + UDP 5353)...
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --fix-win-env
echo.
pause
goto :done_exit

:direct_run
echo Launching IELTS Folio V26.6 Exam ^& Sync Server...
if defined ASR_PY_EXE goto :direct_run_asr
if "%ASR_DISABLED%"=="1" goto :direct_run_disabled
echo [ASR] Optional local worker not installed
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" %*
goto :after_run
:direct_run_disabled
echo [ASR] Disabled via FOLIO_SPEECH_PYTHON
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" %*
goto :after_run
:direct_run_asr
echo [ASR] Ready: %ASR_ENV_DIR%
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --asr-python "%ASR_PY_EXE%" %*

:after_run
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to start IELTS Folio Exam Server.
    pause
)
:done_exit
endlocal
