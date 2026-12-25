@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PY_EXE="
if defined CONDA_PREFIX if exist "%CONDA_PREFIX%\python.exe" set "PY_EXE=%CONDA_PREFIX%\python.exe"
if not defined PY_EXE (
    where python >nul 2>nul
    if %errorlevel%==0 (
        set "PY_EXE=python"
    ) else (
        where py >nul 2>nul
        if %errorlevel%==0 (
            set "PY_EXE=py -3"
        ) else (
            set "PY_EXE=python3"
        )
    )
)

echo Launching IELTS Folio V16 CD-IELTS Exam Server...
%PY_EXE% "scripts\start_exam_server.py" %*
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to start IELTS Folio Exam Server.
    pause
)
endlocal
