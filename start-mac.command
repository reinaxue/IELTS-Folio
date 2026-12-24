#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "========================================================"
echo "  IELTS Folio - One-Click Personal Notebook Launcher"
echo "========================================================"
echo ""

if ! command -v python3 >/dev/null 2>&1; then
  echo "[!] Python 3 (>= 3.9) was not found."
  echo "    Download Python 3 from https://www.python.org/downloads/ and run again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

if ! python3 -c "import sys; assert sys.version_info >= (3, 9)" >/dev/null 2>&1; then
  echo "[!] Python 3.9 or higher is required (found: $(python3 --version 2>&1))."
  echo "    Please upgrade Python 3 from https://www.python.org/downloads/ and run again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

echo "[1/2] Initializing and building your offline notebook..."
python3 scripts/build.py --profile personal --init

echo "[2/2] Opening your offline notebook in browser..."
open "dist/personal/ielts-notes.html"
echo "Done! Next time you can open dist/personal/ielts-notes.html directly offline."
