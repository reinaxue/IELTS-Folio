@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo   IELTS Folio - One-Click Personal Notebook Launcher
echo ========================================================
echo.

set "PY_CMD="
python -c "import sys; assert sys.version_info >= (3, 9)" >nul 2>&1 && set "PY_CMD=python"
if "%PY_CMD%"=="" (
  py -3 -c "import sys; assert sys.version_info >= (3, 9)" >nul 2>&1 && set "PY_CMD=py -3"
)

if "%PY_CMD%"=="" (
  echo [!] Python 3 was not found on your computer.
  echo     1. Open https://www.python.org/downloads/ and install Python 3.
  echo     2. IMPORTANT: Check "Add python.exe to PATH" during installation.
  echo     3. Double-click this file again!
  echo.
  pause
  exit /b 1
)

echo [1/2] Initializing and building your offline notebook...
%PY_CMD% scripts\build.py --profile personal --init
if errorlevel 1 (
  echo [!] Build failed. Please inspect the message above.
  pause
  exit /b 1
)

echo [2/2] Opening your offline notebook in browser...
start "" "dist\personal\ielts-notes.html"
echo.
echo Done! Next time you can double-click dist\personal\ielts-notes.html directly offline.
timeout /t 3 >nul
