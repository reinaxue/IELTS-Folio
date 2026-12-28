@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY_EXE="
set "PY_ARGS="
if defined CONDA_PREFIX if exist "%CONDA_PREFIX%\python.exe" set "PY_EXE=%CONDA_PREFIX%\python.exe"
if not defined PY_EXE (
    where python >nul 2>nul
    if %errorlevel%==0 (
        set "PY_EXE=python"
    ) else (
        where py >nul 2>nul
        if %errorlevel%==0 (
            set "PY_EXE=py"
            set "PY_ARGS=-3"
        ) else (
            set "PY_EXE=python3"
        )
    )
)

if not exist "dist\personal\ielts-notes.html" (
    echo [INIT] 未检测到 dist\personal\ielts-notes.html，正在自动初始化并构建个人离线本...
    "%PY_EXE%" %PY_ARGS% "scripts\build.py" --profile personal --init
    if errorlevel 1 (
        echo.
        echo [ERROR] 自动构建 personal 离线本失败，请检查 Python 环境或日志输出。
        pause
        exit /b 1
    )
)

rem Direct CLI pass-through when arguments are supplied (e.g. start_ielts_exam.bat --lan --https)
if not "%~1"=="" goto :direct_run

echo ============================================================================
echo   IELTS Folio V25.8 - Local, LAN ^& HTTPS/PWA Exam / Sync Server
echo ============================================================================
echo   [1] 本机安全模式 (127.0.0.1，默认)
echo   [2] 局域网联机模式 (同 Wi-Fi/热点 HTTP 快速扫码)
echo   [3] 局域网 HTTPS + PWA 离线模式 (推荐 iPhone/iPad：自动证书 + 断网秒开 + 解锁录音)
echo ----------------------------------------------------------------------------

set "LAUNCH_MODE=1"
where choice >nul 2>nul
if errorlevel 1 goto :prompt_fallback

choice /c 123 /t 5 /d 1 /n /m "请选择启动模式 [1/2/3] (5秒后默认选择 1): "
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
set /p "USER_MODE=请选择启动模式 [1=本机 / 2=局域网HTTP / 3=局域网HTTPS+PWA，默认1]: "
if "%USER_MODE%"=="3" set "LAUNCH_MODE=3"
if "%USER_MODE%"=="2" set "LAUNCH_MODE=2"

:launch_mode
echo.
if "%LAUNCH_MODE%"=="3" goto :launch_lan_https
if "%LAUNCH_MODE%"=="2" goto :launch_lan

echo [LOCAL] 正在启动本机安全模式 (127.0.0.1)...
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py"
goto :after_run

:launch_lan
echo [LAN HTTP] 正在启动局域网联机模式 (0.0.0.0)...
echo            启动后终端将显示 LAN 地址、6 位配对码与 Windows 防火墙放行指引。
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan
goto :after_run

:launch_lan_https
echo [LAN HTTPS+PWA] 正在启动局域网 HTTPS + PWA 离线模式 (自动 Root CA + 动态 SAN + mDNS)...
echo                 启动后终端将醒目显示主地址 (.local)、IP 备选地址、首次证书安装地址、6 位配对码与防火墙命令。
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" --lan --https
goto :after_run

:direct_run
echo Launching IELTS Folio V25.8 Exam ^& Sync Server...
"%PY_EXE%" %PY_ARGS% "scripts\start_exam_server.py" %*

:after_run
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to start IELTS Folio Exam Server.
    pause
)
endlocal
