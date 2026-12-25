#!/usr/bin/env python3
"""Local 127.0.0.1 HTTP exam server for IELTS Folio V16 (CD-IELTS Exam Hall).

Pure Python 3 standard library only (zero third-party dependencies).
Supports HTTP 206 Partial Content Range requests so Chrome/Edge <audio> seeking
on Cambridge IELTS MP3 files is instant and glitch-free.

Usage:
    python scripts/start_exam_server.py
    python scripts/start_exam_server.py --profile demo
    python scripts/start_exam_server.py --dir dist/personal --port 8765 --no-browser
"""

from __future__ import annotations

import argparse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
import os
from pathlib import Path
import re
import socket
import sys
import threading
import time
import urllib.parse
import webbrowser

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_PERSONAL_DIR = ROOT_DIR / "dist" / "personal"
DEFAULT_DEMO_DIR = ROOT_DIR / "dist" / "demo"

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")

# Ensure crisp MIME types on Windows where registry entries can be incomplete
mimetypes.add_type("audio/mpeg", ".mp3")
mimetypes.add_type("audio/wav", ".wav")
mimetypes.add_type("audio/ogg", ".ogg")
mimetypes.add_type("audio/mp4", ".m4a")
mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("text/html; charset=utf-8", ".html")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("application/json; charset=utf-8", ".json")


class RangeExamRequestHandler(SimpleHTTPRequestHandler):
    """Static file handler with strict Range (206 Partial Content) support for MP3 seeking."""

    server_version = "IELTSFolioExamServer/16.0"
    protocol_version = "HTTP/1.1"

    def end_headers(self) -> None:
        self.send_header("Accept-Ranges", "bytes")
        # Prevent stale caching of local papers/index.js during active study
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        # Keep console output clean and readable
        msg = format % args
        if "200" in msg or "206" in msg or "204" in msg or "304" in msg:
            return
        sys.stderr.write(f"[exam-server] {self.address_string()} - {msg}\n")

    def _safe_resolve_file(self) -> Path | None:
        parsed = urllib.parse.urlsplit(self.path)
        rel = urllib.parse.unquote(parsed.path).lstrip("/")
        base_dir = Path(self.directory).resolve()
        target = (base_dir / rel).resolve()
        try:
            target.relative_to(base_dir)
        except ValueError:
            return None
        if target.is_dir():
            for cand in ("ielts-notes.html", "index.html"):
                if (target / cand).is_file():
                    return target / cand
        return target if target.is_file() else None

    def _send_range_or_full(self, head_only: bool = False) -> None:
        target = self._safe_resolve_file()
        if target is None:
            if urllib.parse.urlsplit(self.path).path == "/favicon.ico":
                self.send_response(HTTPStatus.NO_CONTENT)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        file_size = target.stat().st_size
        ctype = self.guess_type(str(target)) or "application/octet-stream"
        range_hdr = self.headers.get("Range")

        if range_hdr:
            m = RANGE_RE.match(range_hdr.strip())
            if not m:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            start_s, end_s = m.group(1), m.group(2)
            if start_s == "" and end_s == "":
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            if start_s == "":
                suffix_len = int(end_s)
                start = max(0, file_size - suffix_len)
                end = file_size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else file_size - 1

            if start >= file_size or end < start:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            end = min(end, file_size - 1)
            length = end - start + 1

            self.send_response(HTTPStatus.PARTIAL_CONTENT)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            self.send_header("Content-Length", str(length))
            self.end_headers()

            if not head_only:
                self._stream_file_slice(target, start, length)
            return

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        if not head_only:
            self._stream_file_slice(target, 0, file_size)

    def _stream_file_slice(self, path: Path, offset: int, length: int) -> None:
        chunk_size = 65536
        remaining = length
        try:
            with path.open("rb") as fh:
                fh.seek(offset)
                while remaining > 0:
                    data = fh.read(min(chunk_size, remaining))
                    if not data:
                        break
                    self.wfile.write(data)
                    remaining -= len(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            # Browser aborted audio seek request cleanly
            pass

    def do_GET(self) -> None:  # noqa: N802
        self._send_range_or_full(head_only=False)

    def do_HEAD(self) -> None:  # noqa: N802
        self._send_range_or_full(head_only=True)


def find_free_port(host: str, preferred: int, max_tries: int = 35) -> int:
    for port in range(preferred, preferred + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


def resolve_serve_target(profile: str | None, custom_dir: str | None) -> tuple[Path, str]:
    if custom_dir:
        d = Path(custom_dir).resolve()
        entry = "ielts-notes.html" if (d / "ielts-notes.html").is_file() else "index.html"
        return d, entry

    if profile == "demo":
        return DEFAULT_DEMO_DIR, "index.html"

    if (DEFAULT_PERSONAL_DIR / "ielts-notes.html").is_file():
        return DEFAULT_PERSONAL_DIR, "ielts-notes.html"
    if (DEFAULT_DEMO_DIR / "index.html").is_file():
        return DEFAULT_DEMO_DIR, "index.html"
    return DEFAULT_PERSONAL_DIR, "ielts-notes.html"


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
            sys.stderr.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = argparse.ArgumentParser(
        description="Start local 127.0.0.1 HTTP exam server with Range MP3 streaming for IELTS Folio."
    )
    parser.add_argument("--profile", choices=("personal", "demo"), default=None, help="Target build profile")
    parser.add_argument("--dir", default=None, help="Explicit directory to serve")
    parser.add_argument("--port", type=int, default=8765, help="Preferred port on 127.0.0.1 (default: 8765)")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser")
    args = parser.parse_args(argv)

    serve_dir, entry_file = resolve_serve_target(args.profile, args.dir)
    if not serve_dir.is_dir():
        print(f"[FAIL] Serve directory does not exist: {serve_dir}", file=sys.stderr)
        print("       Run `python scripts/build.py --profile personal` (or `--profile demo`) first.", file=sys.stderr)
        return 1

    host = "127.0.0.1"
    port = find_free_port(host, args.port)

    def handler_factory(*h_args: object, **h_kwargs: object) -> RangeExamRequestHandler:
        return RangeExamRequestHandler(*h_args, directory=str(serve_dir), **h_kwargs)

    httpd = ThreadingHTTPServer((host, port), handler_factory)
    httpd.daemon_threads = True
    url = f"http://{host}:{port}/{entry_file}"

    print("=" * 64)
    print("  IELTS Folio V16 · CD-IELTS Local Exam Server (127.0.0.1)")
    print("=" * 64)
    print(f"  Directory : {serve_dir}")
    print(f"  Exam URL  : {url}")
    print("  MP3 Range : Enabled (HTTP 206 Partial Content)")
    print("  Press Ctrl+C to stop the server.")
    print("=" * 64)

    if not args.no_browser:
        def _open() -> None:
            time.sleep(0.45)
            try:
                webbrowser.open(url)
            except Exception:
                pass
        threading.Thread(target=_open, daemon=True).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[OK] IELTS Folio Exam Server stopped.")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
