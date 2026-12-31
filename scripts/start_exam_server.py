#!/usr/bin/env python3
"""Local & LAN HTTP/HTTPS exam, PWA, and real-time sync server for IELTS Folio V26.7.

Pure Python 3 standard library only (zero third-party dependencies; auto-discovers local `openssl` CLI for HTTPS).

Features:
    - Secure by default: binds 127.0.0.1 unless `--lan` (0.0.0.0) or explicit `--host` is passed.
    - LAN mode (`--lan`): auto-detects preferred LAN IPv4 (192.168 -> 10 -> 172 -> 100),
      generates a 6-digit pairing code (or accepts validated 4-16 alnum `--pair-code`), passwordless for
      loopback (127.0.0.1 / ::1), Cookie (`folio_auth` HttpOnly HMAC) + token authenticated for LAN peers,
      with IP brute-force rate limiting (429), POST CSRF protection (Origin / Sec-Fetch-Site -> 403),
      and personal HTML pairing gate on non-loopback LAN clients.
    - Zero-third-party-app local HTTPS (`--https`, e.g. `--lan --https`):
        * Auto-generates long-lived local Root CA (`<profile_dir>/.certs/ca.crt`, 3650d, iOS 13+ compliant)
          with POSIX 0600 private key permissions
        * Auto-signs/re-signs 825-day SAN leaf cert (`<hostname>.local`, `localhost`, `127.0.0.1`, all active private IPv4s)
          silently whenever the active IP/SAN set changes (Wi-Fi <-> phone hotspot) without reinstalling Root CA
        * Minimal stdlib mDNS responder thread (UDP 224.0.0.251:5353) with silent OS fallback
        * Companion HTTP CA install server (`--ca-port`, default port + 1) serving `/ca.crt` & token-free `/install` guide
    - Standard PWA endpoints: `/manifest.webmanifest`, `/icon.svg`, pure-stdlib `/icon-180.png`, `/sw.js`
      (Stale-While-Revalidate HTML: 0ms cached return + background refresh, direct fetch when uncached;
      Cache-first versioned `ielts-folio-dict-v1-<hash>` `/dict/*.js` with 6s timeout, `no-cache` ETag validation
      + batch `CACHE_ALL_DICT`; versioned `ielts-folio-papers-v1-<hash>` + batch `CACHE_ALL_PAPERS`;
      never caches `/api/*` or MP3 Range audio).
    - Pure Python stdlib ISO/IEC 18004 QR Code generator (Byte mode, Versions 2-6, ECC M/L,
      8-mask penalty selection) outputting compact crisp SVG (`/api/qr.svg` & loopback `/api/health`).
    - Real-time bidirectional sync & local speaking REST API protected by `threading.Lock`:
        * GET    /api/health   (minimal unauthenticated LAN response; full disk/baked & ASR status when authenticated)
        * GET    /api/qr.svg
        * GET    /api/state    (ETag + If-None-Match 304, `?includeContent=1&since=...` content pull)
        * POST   /api/sync     (<10ms meta/delta fast-path vs validated content+meta path)
        * POST   /api/rebuild  (application/json required + re-entrancy-locked + 409 anti-empty/anti-downgrade guardrail)
        * POST   /api/pair     (LAN 6-digit pair code -> HttpOnly `folio_auth` Cookie)
        * GET/POST /api/speaking/recordings & DELETE /api/speaking/recordings/echo/<file>
        * POST   /api/speaking/assess & /api/speaking/asr (lazy loopback speech worker proxy)
    - On-the-fly cached gzip compression + ETag/304 for `.html`/`.js`/`.json`/`.css`/`.svg`
      with `public, no-cache` ETag/304 validation on `dict/*.js`, `papers/*.js`, and `audio/manifest.js`.
    - Strict non-compressed HTTP 206 Partial Content Range streaming for `.mp3`/`.wav`/`.m4a`/`.ogg`.
    - Optional explicit stdlib TLS/HTTPS (`--cert`, `--key`) also supported.

Usage:
    python scripts/start_exam_server.py
    python scripts/start_exam_server.py --lan
    python scripts/start_exam_server.py --lan --https
    python scripts/start_exam_server.py --lan --pair-code 123456 --port 8765
    python scripts/start_exam_server.py --profile demo --no-browser
    python scripts/start_exam_server.py --lan --cert cert.pem --key key.pem
"""

from __future__ import annotations

import argparse
import atexit
import base64
import collections
from datetime import datetime, timezone
import gzip
import hashlib
import hmac
import html
from http import HTTPStatus
import http.client
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import ssl
import struct
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Callable
import urllib.parse
import weakref
import webbrowser
import zlib

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DEFAULT_DATA_DIR = ROOT_DIR / "data"
DEFAULT_PERSONAL_DIR = ROOT_DIR / "dist" / "personal"
DEFAULT_DEMO_DIR = ROOT_DIR / "dist" / "demo"

if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

try:
    import build as build_mod  # type: ignore
except Exception:  # pragma: no cover
    build_mod = None

try:
    import sync_state as sync_state_mod  # type: ignore
except Exception:  # pragma: no cover
    sync_state_mod = None

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
COMPRESSIBLE_EXTS = frozenset({".html", ".htm", ".js", ".json", ".css", ".svg"})
NEVER_COMPRESS_EXTS = frozenset(
    {".mp3", ".wav", ".m4a", ".ogg", ".opus", ".aac", ".png", ".jpg", ".jpeg", ".webp", ".woff2", ".zip"}
)
MAX_API_BODY_BYTES = 25 * 1024 * 1024  # 25 MiB safety cap
GZIP_MIN_BYTES = 512
GZIP_CACHE_MAX_ITEMS = 64
GZIP_CACHE_MAX_TOTAL_BYTES = 24 * 1024 * 1024  # 24 MiB

# Ensure crisp MIME types on Windows where registry entries can be incomplete
mimetypes.add_type("audio/mpeg", ".mp3")
mimetypes.add_type("audio/wav", ".wav")
mimetypes.add_type("audio/ogg", ".ogg")
mimetypes.add_type("audio/mp4", ".m4a")
mimetypes.add_type("audio/mp4", ".mp4")
mimetypes.add_type("audio/webm", ".webm")
mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("text/html; charset=utf-8", ".html")
mimetypes.add_type("image/svg+xml; charset=utf-8", ".svg")
mimetypes.add_type("application/json; charset=utf-8", ".json")
mimetypes.add_type("application/manifest+json; charset=utf-8", ".webmanifest")
mimetypes.add_type("application/x-x509-ca-cert", ".crt")

MDNS_MCAST_GROUP = "224.0.0.251"
MDNS_PORT = 5353
CERT_RENEW_THRESHOLD_SEC = 30 * 86400  # Renew if expiring within 30 days
ROOT_CA_DAYS = 3650
LEAF_CERT_DAYS = 825  # Apple iOS/macOS TLS server cert hard limit (<= 825 days)
PAIR_CODE_RE = re.compile(r"^[A-Za-z0-9]{4,16}$")
AUTH_COOKIE_NAME = "folio_auth"
AUTH_COOKIE_MAX_AGE_SEC = 2592000  # 30 days
AUTH_SECRET_FILENAME = "auth_secret.key"
SW_SCHEMA_VERSION = "v26.8"
_CONTENT_HASH_CACHE_LOCK = threading.Lock()
_CONTENT_HASH_CACHE: dict[tuple[str, int, int], str] = {}
_CONTENT_HASH_CACHE_MAX_ITEMS = 4096
_HTML_CODE_HASH_CACHE_LOCK = threading.Lock()
_HTML_CODE_HASH_CACHE: dict[tuple[str, int, int], str] = {}
_HTML_CODE_HASH_CACHE_MAX_ITEMS = 1024
_HTML_CODE_HASH_RE = re.compile(
    r'<meta\b[^>]*\bname\s*=\s*["\']ielts-folio-code-hash["\'][^>]*\bcontent\s*=\s*["\']([a-f0-9]{8,32})["\']',
    re.IGNORECASE,
)
_HTML_CODE_HASH_REV_RE = re.compile(
    r'<meta\b[^>]*\bcontent\s*=\s*["\']([a-f0-9]{8,32})["\'][^>]*\bname\s*=\s*["\']ielts-folio-code-hash["\']',
    re.IGNORECASE,
)
AUTH_RATE_LIMIT_MAX_FAILURES = 8
AUTH_RATE_LIMIT_WINDOW_SEC = 60.0
MAX_RECORDING_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MiB cap for speaking recordings
SAFE_RECORDING_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
ALLOWED_RECORDING_EXTS = frozenset({"wav", "mp4", "m4a", "webm", "ogg"})
RECORDING_EXT_TO_MIME = {
    "wav": "audio/wav",
    "mp4": "audio/mp4",
    "m4a": "audio/mp4",
    "webm": "audio/webm",
    "ogg": "audio/ogg",
}
RECORDING_MIME_TO_EXT = {
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/mp4": "mp4",
    "audio/m4a": "m4a",
    "audio/x-m4a": "m4a",
    "audio/webm": "webm",
    "audio/ogg": "ogg",
}
MAX_SPEECH_AUDIO_BYTES = MAX_RECORDING_UPLOAD_BYTES  # 15 MiB cap for /api/speaking/assess & /api/speaking/asr
MAX_ECHO_WEAK_RECORDINGS = 40
DEFAULT_WIN_ASR_PYTHON = Path(r"W:\conda\envs\folio-asr\python.exe")
DEFAULT_ASR_CACHE_DIR = ROOT_DIR / ".cache" / "speech-models"
DEFAULT_SPEECH_WORKER_SCRIPT = SCRIPT_DIR / "speech_assess_worker.py"
SPEECH_WORKER_STARTUP_TIMEOUT_SEC = 20.0
SPEECH_ASSESS_COLD_TIMEOUT_SEC = 30.0
SPEECH_ASSESS_WARM_TIMEOUT_SEC = 15.0
SPEECH_ASR_TIMEOUT_SEC = 60.0
_DISABLE_ASR_SENTINELS = frozenset({"0", "off", "none", "false", "disabled"})
LAN_WATCHER_POLL_INTERVAL_SEC = 3.0
_LAN_PREFIX_PRIORITY = ("192.168.", "10.", "172.", "100.")
_VIRTUAL_ADAPTER_KEYWORDS = (
    "vmware",
    "vmnet",
    "virtualbox",
    "vbox",
    "hyper-v",
    "vethernet",
    "default switch",
    "wsl",
    "clash",
    "mihomo",
    "wintun",
    "wireguard",
    "tailscale",
    "zerotier",
    "hamachi",
    "openvpn",
    "tap-windows",
    "meta tunnel",
    "hillstone",
    "trustagent",
    "bluetooth",
    "wi-fi direct",
    "wifi direct",
    "loopback",
    "virtual",
    "tunnel",
    "vpn",
)
_MDNS_GRATUITOUS_DELAYS_SEC = (0.0, 0.8, 2.0)
_PWA_ICON_PNG_CACHE: dict[int, bytes] = {}
_DICT_SW_FILES = (
    "/dict/manifest.js",
    *[f"/dict/{chr(c)}.js" for c in range(ord("a"), ord("z") + 1)],
    "/dict/cn.js",
    "/dict/phrases.js",
    "/dict/visuals.js",
)


# =============================================================================
# Pure Python stdlib ISO/IEC 18004 QR Code Generator (Versions 2-6, ECC M/L)
# =============================================================================

_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_generator_poly(ec_len: int) -> list[int]:
    g = [1]
    for i in range(ec_len):
        nxt = [0] * (len(g) + 1)
        alpha_i = _GF_EXP[i]
        for j, coeff in enumerate(g):
            nxt[j] ^= coeff
            nxt[j + 1] ^= _gf_mul(coeff, alpha_i)
        g = nxt
    return g


def _rs_encode_block(data: list[int], ec_len: int) -> list[int]:
    gen = _rs_generator_poly(ec_len)
    buf = list(data) + [0] * ec_len
    for i in range(len(data)):
        factor = buf[i]
        if factor != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], factor)
    return buf[len(data) :]


# ISO/IEC 18004 Table 9 specs for Versions 2-6 (all have uniform blocks and 7 remainder bits)
# Tuple: (version, ecc_label, ecc_format_bits, total_data_cw, num_blocks, data_per_block, ec_per_block)
_QR_SPECS_M = (
    (2, "M", 0b00, 28, 1, 28, 16),   # 25x25, max 26 bytes
    (3, "M", 0b00, 44, 1, 44, 26),   # 29x29, max 42 bytes
    (4, "M", 0b00, 64, 2, 32, 18),   # 33x33, max 62 bytes
    (5, "M", 0b00, 86, 2, 43, 24),   # 37x37, max 84 bytes
    (6, "M", 0b00, 108, 4, 27, 16),  # 41x41, max 106 bytes
    (6, "L", 0b01, 136, 2, 68, 18),  # 41x41, max 134 bytes (L fallback for long URLs)
)

_QR_SPECS_L = (
    (2, "L", 0b01, 34, 1, 34, 10),   # 25x25, max 32 bytes
    (3, "L", 0b01, 55, 1, 55, 15),   # 29x29, max 53 bytes
    (4, "L", 0b01, 80, 1, 80, 20),   # 33x33, max 78 bytes
    (5, "L", 0b01, 108, 1, 108, 26), # 37x37, max 106 bytes
    (6, "L", 0b01, 136, 2, 68, 18),  # 41x41, max 134 bytes
)


def _qr_select_spec(byte_len: int, ecc: str = "M") -> tuple[int, str, int, int, int, int, int]:
    table = _QR_SPECS_L if ecc.upper() == "L" else _QR_SPECS_M
    for spec in table:
        # Byte mode header for V1-V9: 4 (mode) + 8 (count) = 12 bits -> max bytes = total_data_cw - 2
        if byte_len <= spec[3] - 2:
            return spec
    raise ValueError(f"QR payload too long ({byte_len} bytes; max 134 bytes for Version 2-6)")


def _qr_mask_cond(mask_id: int, r: int, c: int) -> bool:
    if mask_id == 0:
        return (r + c) % 2 == 0
    if mask_id == 1:
        return r % 2 == 0
    if mask_id == 2:
        return c % 3 == 0
    if mask_id == 3:
        return (r + c) % 3 == 0
    if mask_id == 4:
        return ((r // 2) + (c // 3)) % 2 == 0
    if mask_id == 5:
        return ((r * c) % 2) + ((r * c) % 3) == 0
    if mask_id == 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 == 0
    return (((r + c) % 2) + ((r * c) % 3)) % 2 == 0


def _qr_format_bits(ecc_format_bits: int, mask_id: int) -> int:
    data = (ecc_format_bits << 3) | (mask_id & 0x7)
    rem = data << 10
    for i in range(4, -1, -1):
        if rem & (1 << (i + 10)):
            rem ^= 0x537 << i
    return ((data << 10) | rem) ^ 0x5412


def _qr_place_format_info(matrix: list[list[int]], ecc_format_bits: int, mask_id: int) -> None:
    n = len(matrix)
    fmt = _qr_format_bits(ecc_format_bits, mask_id)
    # Bit 14 (MSB) -> (8,0) and (n-1,8); Bit 0 (LSB) -> (0,8) and (8,n-1)
    bits = [(fmt >> (14 - i)) & 1 for i in range(15)]

    tl_coords = (
        (8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
        (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8),
    )
    split_coords = (
        (n - 1, 8), (n - 2, 8), (n - 3, 8), (n - 4, 8), (n - 5, 8), (n - 6, 8), (n - 7, 8),
        (8, n - 8), (8, n - 7), (8, n - 6), (8, n - 5), (8, n - 4), (8, n - 3), (8, n - 2), (8, n - 1),
    )
    for idx, bit in enumerate(bits):
        r1, c1 = tl_coords[idx]
        r2, c2 = split_coords[idx]
        matrix[r1][c1] = bit
        matrix[r2][c2] = bit


def _qr_penalty(matrix: list[list[int]]) -> int:
    n = len(matrix)
    penalty = 0

    # Rule 1: adjacent modules in row/col in same color (5+ -> 3 + (run - 5))
    for r in range(n):
        row = matrix[r]
        run_color = row[0]
        run_len = 1
        for c in range(1, n):
            if row[c] == run_color:
                run_len += 1
            else:
                if run_len >= 5:
                    penalty += 3 + (run_len - 5)
                run_color = row[c]
                run_len = 1
        if run_len >= 5:
            penalty += 3 + (run_len - 5)

    for c in range(n):
        run_color = matrix[0][c]
        run_len = 1
        for r in range(1, n):
            if matrix[r][c] == run_color:
                run_len += 1
            else:
                if run_len >= 5:
                    penalty += 3 + (run_len - 5)
                run_color = matrix[r][c]
                run_len = 1
        if run_len >= 5:
            penalty += 3 + (run_len - 5)

    # Rule 2: 2x2 blocks of same color
    for r in range(n - 1):
        row0 = matrix[r]
        row1 = matrix[r + 1]
        for c in range(n - 1):
            v = row0[c]
            if v == row0[c + 1] == row1[c] == row1[c + 1]:
                penalty += 3

    # Rule 3: finder-like 1:1:3:1:1 patterns with 4 light modules on either side
    pat1 = (1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0)
    pat2 = (0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1)
    for r in range(n):
        row = matrix[r]
        for c in range(n - 10):
            seg = tuple(row[c : c + 11])
            if seg == pat1 or seg == pat2:
                penalty += 40
    for c in range(n):
        for r in range(n - 10):
            seg = tuple(matrix[r + k][c] for k in range(11))
            if seg == pat1 or seg == pat2:
                penalty += 40

    # Rule 4: dark module balance around 50%
    dark = sum(sum(row) for row in matrix)
    total = n * n
    k = abs(dark * 20 - total * 10) // total
    penalty += k * 10
    return penalty


def generate_qr_matrix(text: str, ecc: str = "M") -> tuple[list[list[int]], int, str, int]:
    """Encode UTF-8 text into an ISO/IEC 18004 QR matrix (Versions 2-6, Byte mode).

    Returns `(matrix, version, ecc_label, mask_id)` where `matrix[r][c]` is 1 (dark) or 0 (light).
    """
    raw = text.encode("utf-8")
    version, ecc_label, ecc_bits, total_data_cw, num_blocks, data_per_block, ec_per_block = _qr_select_spec(
        len(raw), ecc=ecc
    )
    n = 17 + 4 * version

    # 1. Build Byte-mode bit stream
    bits: list[int] = []

    def _append_bits(val: int, count: int) -> None:
        for shift in range(count - 1, -1, -1):
            bits.append((val >> shift) & 1)

    _append_bits(0b0100, 4)          # Byte mode indicator
    _append_bits(len(raw), 8)        # 8-bit character count (Versions 1-9)
    for b in raw:
        _append_bits(b, 8)

    cap_bits = total_data_cw * 8
    term_len = min(4, cap_bits - len(bits))
    if term_len > 0:
        _append_bits(0, term_len)
    while len(bits) % 8 != 0:
        bits.append(0)

    codewords = [0] * (len(bits) // 8)
    for i in range(len(codewords)):
        byte_val = 0
        base = i * 8
        for k in range(8):
            byte_val = (byte_val << 1) | bits[base + k]
        codewords[i] = byte_val

    pad_cycle = (0xEC, 0x11)
    pad_idx = 0
    while len(codewords) < total_data_cw:
        codewords.append(pad_cycle[pad_idx])
        pad_idx ^= 1

    # 2. Split into blocks, compute RS EC codewords, and interleave
    data_blocks: list[list[int]] = []
    ec_blocks: list[list[int]] = []
    offset = 0
    for _ in range(num_blocks):
        blk = codewords[offset : offset + data_per_block]
        offset += data_per_block
        data_blocks.append(blk)
        ec_blocks.append(_rs_encode_block(blk, ec_per_block))

    final_cw: list[int] = []
    for i in range(data_per_block):
        for blk in data_blocks:
            final_cw.append(blk[i])
    for i in range(ec_per_block):
        for ec in ec_blocks:
            final_cw.append(ec[i])

    final_bits: list[int] = []
    for cw in final_cw:
        for shift in range(7, -1, -1):
            final_bits.append((cw >> shift) & 1)
    # Versions 2-6 all require exactly 7 remainder 0-bits
    final_bits.extend([0] * 7)

    # 3. Place function patterns & track reserved modules
    base_matrix = [[0] * n for _ in range(n)]
    reserved = [[False] * n for _ in range(n)]

    def _set_fn(r: int, c: int, val: int) -> None:
        if 0 <= r < n and 0 <= c < n:
            base_matrix[r][c] = val
            reserved[r][c] = True

    def _place_finder(top: int, left: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = top + dr, left + dc
                if not (0 <= r < n and 0 <= c < n):
                    continue
                if dr in (-1, 7) or dc in (-1, 7):
                    _set_fn(r, c, 0)
                elif dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4):
                    _set_fn(r, c, 1)
                else:
                    _set_fn(r, c, 0)

    _place_finder(0, 0)
    _place_finder(0, n - 7)
    _place_finder(n - 7, 0)

    # Alignment pattern for Versions 2-6: single pattern centered at (n - 7, n - 7)
    align_pos = n - 7
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            dist = max(abs(dr), abs(dc))
            _set_fn(align_pos + dr, align_pos + dc, 1 if dist in (0, 2) else 0)

    # Timing patterns (row 6 and col 6)
    for idx in range(8, n - 8):
        bit = 1 if (idx % 2 == 0) else 0
        _set_fn(6, idx, bit)
        _set_fn(idx, 6, bit)

    # Always-dark module at (4*version + 9, 8) == (n - 8, 8)
    _set_fn(n - 8, 8, 1)

    # Reserve format information areas (values filled per mask candidate)
    for c in range(9):
        if c != 6:
            reserved[8][c] = True
    for r in range(8):
        if r != 6:
            reserved[r][8] = True
    for c in range(n - 8, n):
        reserved[8][c] = True
    for r in range(n - 7, n):
        reserved[r][8] = True

    # 4. Zig-zag data bit placement
    bit_idx = 0
    col = n - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        row_iter = range(n - 1, -1, -1) if upward else range(n)
        for row in row_iter:
            for dc in (0, -1):
                c = col + dc
                if not reserved[row][c]:
                    base_matrix[row][c] = final_bits[bit_idx] if bit_idx < len(final_bits) else 0
                    bit_idx += 1
        col -= 2
        upward = not upward

    # 5. Evaluate all 8 masks and choose lowest ISO penalty
    best_matrix: list[list[int]] | None = None
    best_mask = 0
    best_score = 10**9
    for mask_id in range(8):
        cand = [row[:] for row in base_matrix]
        for r in range(n):
            for c in range(n):
                if not reserved[r][c] and _qr_mask_cond(mask_id, r, c):
                    cand[r][c] ^= 1
        _qr_place_format_info(cand, ecc_bits, mask_id)
        score = _qr_penalty(cand)
        if score < best_score:
            best_score = score
            best_mask = mask_id
            best_matrix = cand

    assert best_matrix is not None
    return best_matrix, version, ecc_label, best_mask


def generate_qr_svg(text: str, ecc: str = "M", quiet_zone: int = 4) -> str:
    """Render compact, razor-sharp SVG QR code with 4-module quiet zone for mobile scanning."""
    matrix, _version, _ecc_label, _mask_id = generate_qr_matrix(text, ecc=ecc)
    n = len(matrix)
    qz = max(4, int(quiet_zone))
    vb = n + 2 * qz

    # Combine horizontal dark runs into a single compact SVG path (zero anti-aliasing seams)
    cmds: list[str] = []
    for r, row in enumerate(matrix):
        y = r + qz
        c = 0
        while c < n:
            if row[c]:
                start = c
                while c < n and row[c]:
                    c += 1
                w = c - start
                cmds.append(f"M{start + qz} {y}h{w}v1h-{w}z")
            else:
                c += 1

    path_d = "".join(cmds)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vb} {vb}" '
        f'shape-rendering="crispEdges" role="img" aria-label="IELTS Folio LAN QR">'
        f'<rect width="{vb}" height="{vb}" fill="#ffffff"/>'
        f'<path fill="#111111" d="{path_d}"/>'
        f"</svg>"
    )


# =============================================================================
# Network, Security, ETag, and Sync State Helpers
# =============================================================================


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_usable_lan_ipv4(ip_str: str) -> bool:
    """Return True if IP is a non-loopback, non-link-local, non-TUN-benchmark IPv4."""
    try:
        addr = ipaddress.IPv4Address(ip_str)
    except ValueError:
        return False
    if addr.is_loopback or addr.is_link_local or addr.is_unspecified or addr.is_multicast:
        return False
    # Exclude RFC 2544 198.18.0.0/15 commonly used by virtual proxy TUN adapters (Clash/Mihomo/Surge)
    if addr in ipaddress.IPv4Network("198.18.0.0/15"):
        return False
    return True


def _is_virtual_adapter_name(name: str, desc: str = "") -> bool:
    combined = f"{name or ''} {desc or ''}".lower()
    return any(kw in combined for kw in _VIRTUAL_ADAPTER_KEYWORDS)


def _is_apple_hotspot_ipv4(ip_str: str) -> bool:
    try:
        return ipaddress.IPv4Address(ip_str) in ipaddress.IPv4Network("172.20.10.0/28")
    except ValueError:
        return False


def _enumerate_windows_lan_interfaces() -> list[dict[str, Any]]:
    """Fast (<2ms) pure-stdlib Windows NIC enumeration via `iphlpapi!GetAdaptersAddresses`.

    Returns active (`OperStatus == 1`) non-loopback, non-tunnel private IPv4 interfaces with
    exact prefix lengths and adapter metadata (detects Wi-Fi/iPhone hotspot even when Ethernet
    has a lower route metric or `gethostbyname_ex` omits secondary NICs).
    """
    if sys.platform != "win32":
        return []
    try:
        import ctypes
        from ctypes import wintypes
    except Exception:
        return []

    AF_INET = 2
    GAA_FLAG_SKIP_ANYCAST = 0x0002
    GAA_FLAG_SKIP_MULTICAST = 0x0004
    GAA_FLAG_SKIP_DNS_SERVER = 0x0008
    ERROR_BUFFER_OVERFLOW = 111

    class _SOCKADDR(ctypes.Structure):
        _fields_ = [("sa_family", ctypes.c_ushort), ("sa_data", ctypes.c_ubyte * 14)]

    class _SOCKET_ADDRESS(ctypes.Structure):
        _fields_ = [("lpSockaddr", ctypes.POINTER(_SOCKADDR)), ("iSockaddrLength", ctypes.c_int)]

    class _IP_ADAPTER_UNICAST_ADDRESS(ctypes.Structure):
        pass

    _IP_ADAPTER_UNICAST_ADDRESS._fields_ = [
        ("Length", wintypes.ULONG),
        ("Flags", wintypes.DWORD),
        ("Next", ctypes.POINTER(_IP_ADAPTER_UNICAST_ADDRESS)),
        ("Address", _SOCKET_ADDRESS),
        ("PrefixOrigin", ctypes.c_int),
        ("SuffixOrigin", ctypes.c_int),
        ("DadState", ctypes.c_int),
        ("ValidLifetime", wintypes.ULONG),
        ("PreferredLifetime", wintypes.ULONG),
        ("LeaseLifetime", wintypes.ULONG),
        ("OnLinkPrefixLength", ctypes.c_ubyte),
    ]

    class _IP_ADAPTER_ADDRESSES(ctypes.Structure):
        pass

    _IP_ADAPTER_ADDRESSES._fields_ = [
        ("Length", wintypes.ULONG),
        ("IfIndex", wintypes.DWORD),
        ("Next", ctypes.POINTER(_IP_ADAPTER_ADDRESSES)),
        ("AdapterName", ctypes.c_char_p),
        ("FirstUnicastAddress", ctypes.POINTER(_IP_ADAPTER_UNICAST_ADDRESS)),
        ("FirstAnycastAddress", ctypes.c_void_p),
        ("FirstMulticastAddress", ctypes.c_void_p),
        ("FirstDnsServerAddress", ctypes.c_void_p),
        ("DnsSuffix", wintypes.LPWSTR),
        ("Description", wintypes.LPWSTR),
        ("FriendlyName", wintypes.LPWSTR),
        ("PhysicalAddress", ctypes.c_ubyte * 8),
        ("PhysicalAddressLength", wintypes.DWORD),
        ("Flags", wintypes.DWORD),
        ("Mtu", wintypes.DWORD),
        ("IfType", wintypes.DWORD),
        ("OperStatus", ctypes.c_int),
    ]

    try:
        iphlpapi = ctypes.windll.iphlpapi
        flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER
        buf_len = wintypes.ULONG(16384)
        buf = None
        for _ in range(3):
            buf = ctypes.create_string_buffer(buf_len.value)
            ret = iphlpapi.GetAdaptersAddresses(AF_INET, flags, None, ctypes.byref(buf), ctypes.byref(buf_len))
            if ret == 0:
                break
            if ret != ERROR_BUFFER_OVERFLOW:
                return []
        else:
            return []
    except Exception:
        return []

    out: list[dict[str, Any]] = []
    seen_ips: set[str] = set()
    ptr = ctypes.cast(buf, ctypes.POINTER(_IP_ADAPTER_ADDRESSES))
    while ptr:
        try:
            a = ptr.contents
            oper_up = int(a.OperStatus) == 1
            if_type = int(a.IfType)
            # Skip down adapters, loopback (24), proprietary virtual/tunnel (53, 131)
            if oper_up and if_type not in (24, 53, 131):
                fname = str(a.FriendlyName or "")
                desc = str(a.Description or "")
                is_virtual = _is_virtual_adapter_name(fname, desc)
                u = a.FirstUnicastAddress
                while u:
                    uc = u.contents
                    if uc.Address.lpSockaddr:
                        sa = uc.Address.lpSockaddr.contents
                        if sa.sa_family == AF_INET:
                            ip = socket.inet_ntoa(bytes(sa.sa_data[2:6]))
                            prefix = int(uc.OnLinkPrefixLength or 24)
                            if prefix <= 0 or prefix > 32:
                                prefix = 24
                            if _is_private_lan_ipv4(ip) and ip not in seen_ips:
                                seen_ips.add(ip)
                                out.append(
                                    {
                                        "ip": ip,
                                        "prefix": prefix,
                                        "if_type": if_type,
                                        "is_wifi": if_type == 71,
                                        "is_virtual": is_virtual,
                                        "name": fname,
                                        "desc": desc,
                                    }
                                )
                    u = uc.Next
            ptr = a.Next
        except Exception:
            break
    return out


def _rank_lan_interface(entry: dict[str, Any]) -> tuple[int, int, int, str]:
    """Rank LAN interfaces so iPhone hotspot / active physical Wi-Fi beats wired corporate Ethernet,
    and physical NICs always beat VMware/VirtualBox host-only adapters."""
    ip = str(entry.get("ip") or "")
    is_virtual = bool(entry.get("is_virtual"))
    is_wifi = bool(entry.get("is_wifi"))
    is_hotspot = _is_apple_hotspot_ipv4(ip)
    is_dot1 = ip.endswith(".1")
    if is_virtual:
        tier = 4
    elif is_hotspot and is_wifi:
        tier = 0
    elif is_wifi and not is_dot1:
        tier = 1
    elif not is_dot1:
        tier = 2
    else:
        tier = 3
    pref_idx = len(_LAN_PREFIX_PRIORITY)
    for idx, pref in enumerate(_LAN_PREFIX_PRIORITY):
        if ip.startswith(pref):
            pref_idx = idx
            break
    return (tier, 1 if is_dot1 else 0, pref_idx, ip)


def collect_active_lan_interfaces(
    preferred_ip: str | None = None,
    extra_ips: list[str] | None = None,
    *,
    include_virtual: bool = False,
) -> list[tuple[str, int]]:
    """Return ordered `(ipv4, prefix_len)` tuples for all active usable LAN NICs.

    On multi-NIC Windows PCs (e.g. corporate Ethernet `172.16.13.190/24` + iPhone Hotspot WLAN
    `172.20.10.6/28`), returns BOTH physical interfaces with exact prefix lengths, putting
    iPhone hotspot / active Wi-Fi first so peer setup & fallback URLs target the phone-reachable NIC.
    """
    win_ifaces = _enumerate_windows_lan_interfaces()
    entries_by_ip: dict[str, dict[str, Any]] = {}
    for item in win_ifaces:
        if not include_virtual and item.get("is_virtual"):
            continue
        entries_by_ip[item["ip"]] = item

    # If Windows returned physical adapters, keep them authoritative; otherwise (POSIX / fallback)
    # synthesize from UDP route probes + hostname resolution.
    if not entries_by_ip:
        for probe in (("8.8.8.8", 80), ("192.168.1.1", 80), ("10.255.255.255", 1), ("172.16.0.1", 80)):
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                    s.connect(probe)
                    ip = s.getsockname()[0]
                    if _is_private_lan_ipv4(ip) and ip not in entries_by_ip:
                        entries_by_ip[ip] = {
                            "ip": ip,
                            "prefix": 28 if _is_apple_hotspot_ipv4(ip) else 24,
                            "if_type": 0,
                            "is_wifi": _is_apple_hotspot_ipv4(ip),
                            "is_virtual": False,
                        }
            except OSError:
                continue
        for resolver in (
            lambda: socket.gethostbyname_ex(socket.gethostname())[2],
            lambda: [str(info[4][0]) for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)],
        ):
            try:
                for ip in resolver():
                    if _is_private_lan_ipv4(ip) and ip not in entries_by_ip:
                        is_v = ip.endswith(".1") and len(entries_by_ip) > 0
                        if is_v and not include_virtual:
                            continue
                        entries_by_ip[ip] = {
                            "ip": ip,
                            "prefix": 28 if _is_apple_hotspot_ipv4(ip) else 24,
                            "if_type": 0,
                            "is_wifi": _is_apple_hotspot_ipv4(ip),
                            "is_virtual": is_v,
                        }
            except OSError:
                continue

    for cand in [preferred_ip, *(extra_ips or [])]:
        if isinstance(cand, str):
            cleaned = cand.strip()
            if _is_usable_lan_ipv4(cleaned) and cleaned not in entries_by_ip:
                entries_by_ip[cleaned] = {
                    "ip": cleaned,
                    "prefix": 28 if _is_apple_hotspot_ipv4(cleaned) else 24,
                    "if_type": 0,
                    "is_wifi": _is_apple_hotspot_ipv4(cleaned),
                    "is_virtual": False,
                }

    ranked = sorted(entries_by_ip.values(), key=_rank_lan_interface)
    return [(str(item["ip"]), int(item.get("prefix") or 24)) for item in ranked]


def detect_lan_ipv4() -> str:
    """Detect preferred local LAN IPv4 address.

    On multi-homed Windows PCs with BOTH corporate wired Ethernet and active Wi-Fi / iPhone Hotspot,
    prefers the active physical Wi-Fi / hotspot interface so phone pairing & fallback URLs target
    the phone-reachable subnet. Falls back to non-transmitting UDP route probes & hostname lookup.
    """
    win_phys = [item for item in _enumerate_windows_lan_interfaces() if not item.get("is_virtual")]
    if win_phys:
        win_phys.sort(key=_rank_lan_interface)
        top = win_phys[0]
        if _is_usable_lan_ipv4(top["ip"]):
            return str(top["ip"])

    for probe in (("8.8.8.8", 80), ("192.168.1.1", 80), ("10.255.255.255", 1), ("172.16.0.1", 80)):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(probe)
                ip = s.getsockname()[0]
                if _is_usable_lan_ipv4(ip):
                    return ip
        except OSError:
            continue

    try:
        _, _, ips = socket.gethostbyname_ex(socket.gethostname())
        usable = [ip for ip in ips if _is_usable_lan_ipv4(ip)]
        # Prefer active private NICs in strict priority: 192.168. -> 10. -> 172. -> 100.
        # (non-.1 first avoids VMware/VirtualBox/WSL host-only adapters preempting real Wi-Fi)
        for pref in _LAN_PREFIX_PRIORITY:
            for ip in usable:
                if ip.startswith(pref) and not ip.endswith(".1"):
                    return ip
        for pref in _LAN_PREFIX_PRIORITY:
            for ip in usable:
                if ip.startswith(pref):
                    return ip
        if usable:
            return usable[0]
    except OSError:
        pass

    try:
        ip = socket.gethostbyname(socket.gethostname())
        if _is_usable_lan_ipv4(ip):
            return ip
    except OSError:
        pass
    return "127.0.0.1"


def get_mdns_hostname() -> str:
    """Return lowercase mDNS hostname (`<hostname>.local`) suitable for SAN & iOS Safari."""
    raw = ""
    try:
        raw = socket.gethostname()
    except OSError:
        raw = ""
    label = raw.strip().lower().split(".", 1)[0]
    label = re.sub(r"[^a-z0-9-]+", "-", label).strip("-")
    if not label:
        label = "ielts-folio"
    return f"{label[:63]}.local"


def _is_private_lan_ipv4(ip_str: str) -> bool:
    """Return True if IP is a usable RFC1918 private or CGNAT (100.64/10) IPv4 address."""
    if not _is_usable_lan_ipv4(ip_str):
        return False
    try:
        addr = ipaddress.IPv4Address(ip_str)
    except ValueError:
        return False
    return (
        addr in ipaddress.IPv4Network("10.0.0.0/8")
        or addr in ipaddress.IPv4Network("172.16.0.0/12")
        or addr in ipaddress.IPv4Network("192.168.0.0/16")
        or addr in ipaddress.IPv4Network("100.64.0.0/10")
    )


def collect_active_private_ipv4s(
    preferred_ip: str | None = None,
    extra_ips: list[str] | None = None,
) -> list[str]:
    """Collect preferred LAN IPv4 and all active local private IPv4 addresses (including multi-NIC Wi-Fi/hotspot)."""
    ips: set[str] = set()
    for cand in [preferred_ip, *(extra_ips or [])]:
        if isinstance(cand, str) and _is_usable_lan_ipv4(cand.strip()):
            ips.add(cand.strip())

    for item in _enumerate_windows_lan_interfaces():
        ip = str(item.get("ip") or "")
        if _is_private_lan_ipv4(ip):
            ips.add(ip)

    for probe in (("8.8.8.8", 80), ("192.168.1.1", 80), ("10.255.255.255", 1), ("172.16.0.1", 80)):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(probe)
                ip = s.getsockname()[0]
                if _is_private_lan_ipv4(ip):
                    ips.add(ip)
        except OSError:
            continue

    try:
        _, _, host_ips = socket.gethostbyname_ex(socket.gethostname())
        for ip in host_ips:
            if _is_private_lan_ipv4(ip):
                ips.add(ip)
    except OSError:
        pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = str(info[4][0])
            if _is_private_lan_ipv4(ip):
                ips.add(ip)
    except OSError:
        pass

    return sorted(ips)


# =============================================================================
# Local Auto Root CA + Dynamic SAN Leaf Certificate Generator (OpenSSL CLI)
# =============================================================================


def find_openssl_executable() -> Path | None:
    """Dynamically locate an installed `openssl` CLI without hardcoded user paths."""
    found = shutil.which("openssl")
    if found:
        p = Path(found)
        if p.is_file():
            return p

    candidates: list[Path] = []
    exe_dir = Path(sys.executable).resolve().parent
    candidates.extend(
        [
            exe_dir / "Library" / "bin" / "openssl.exe",
            exe_dir.parent / "Library" / "bin" / "openssl.exe",
            exe_dir.parent.parent / "Library" / "bin" / "openssl.exe",
            exe_dir / "bin" / "openssl",
            exe_dir / "openssl.exe",
        ]
    )

    conda_prefix = os.environ.get("CONDA_PREFIX")
    if conda_prefix:
        cp = Path(conda_prefix)
        candidates.extend([cp / "Library" / "bin" / "openssl.exe", cp / "bin" / "openssl"])

    conda_exe = os.environ.get("CONDA_EXE")
    if conda_exe:
        ce_root = Path(conda_exe).resolve().parent.parent
        candidates.extend([ce_root / "Library" / "bin" / "openssl.exe", ce_root / "bin" / "openssl"])

    for env_key in ("PROGRAMFILES", "PROGRAMFILES(X86)"):
        base = os.environ.get(env_key)
        if not base:
            continue
        bp = Path(base)
        candidates.extend(
            [
                bp / "Git" / "usr" / "bin" / "openssl.exe",
                bp / "Git" / "mingw64" / "bin" / "openssl.exe",
                bp / "OpenSSL-Win64" / "bin" / "openssl.exe",
                bp / "OpenSSL-Win32" / "bin" / "openssl.exe",
                bp / "OpenSSL" / "bin" / "openssl.exe",
            ]
        )

    prog_data = os.environ.get("PROGRAMDATA")
    if prog_data:
        pd = Path(prog_data)
        for sub in ("Anaconda3", "anaconda3", "Miniconda3", "miniconda3"):
            candidates.append(pd / sub / "Library" / "bin" / "openssl.exe")

    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        la = Path(local_app)
        candidates.append(la / "Programs" / "Git" / "usr" / "bin" / "openssl.exe")
        for sub in ("anaconda3", "miniconda3", "miniforge3"):
            candidates.append(la / sub / "Library" / "bin" / "openssl.exe")

    if os.name != "nt":
        candidates.extend(
            [
                Path("/usr/bin/openssl"),
                Path("/usr/local/bin/openssl"),
                Path("/opt/homebrew/bin/openssl"),
            ]
        )

    seen: set[str] = set()
    for cand in candidates:
        try:
            key = str(cand.resolve()).lower()
        except OSError:
            key = str(cand).lower()
        if key in seen:
            continue
        seen.add(key)
        if cand.is_file():
            return cand
    return None


def _run_openssl(openssl_exe: Path, args: list[str], cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        [str(openssl_exe), *args],
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise RuntimeError(f"openssl {' '.join(args[:2])} failed (exit {proc.returncode}): {detail}")
    return proc


def _cert_valid_for_seconds(openssl_exe: Path, cert_path: Path, seconds: int) -> bool:
    if not cert_path.is_file():
        return False
    proc = subprocess.run(
        [str(openssl_exe), "x509", "-in", str(cert_path), "-noout", "-checkend", str(max(0, int(seconds)))],
        capture_output=True,
        text=True,
        timeout=15,
        check=False,
    )
    return proc.returncode == 0


def _verify_leaf_against_ca(openssl_exe: Path, ca_crt: Path, server_crt: Path) -> bool:
    if not ca_crt.is_file() or not server_crt.is_file():
        return False
    proc = subprocess.run(
        [str(openssl_exe), "verify", "-CAfile", str(ca_crt), str(server_crt)],
        capture_output=True,
        text=True,
        timeout=15,
        check=False,
    )
    return proc.returncode == 0


def _extract_cert_sans(openssl_exe: Path, cert_path: Path) -> tuple[set[str], set[str]] | None:
    """Parse X509v3 Subject Alternative Name DNS & IP entries directly from an existing certificate."""
    if not cert_path.is_file():
        return None
    proc = subprocess.run(
        [str(openssl_exe), "x509", "-in", str(cert_path), "-noout", "-text"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout:
        return None
    lines = proc.stdout.splitlines()
    dns_set: set[str] = set()
    ip_set: set[str] = set()
    in_san = False
    san_indent: int | None = None
    for line in lines:
        if not in_san:
            if "X509v3 Subject Alternative Name:" in line:
                in_san = True
                san_indent = len(line) - len(line.lstrip(" "))
            continue
        stripped = line.strip()
        if not stripped:
            break
        cur_indent = len(line) - len(line.lstrip(" "))
        if san_indent is not None and cur_indent <= san_indent:
            break
        for part in stripped.split(","):
            item = part.strip()
            if item.startswith("DNS:"):
                val = item[4:].strip().lower()
                if val:
                    dns_set.add(val)
            elif item.startswith("IP Address:"):
                val = item[len("IP Address:") :].strip()
                if val:
                    ip_set.add(val)
            elif item.startswith("IP:"):
                val = item[3:].strip()
                if val:
                    ip_set.add(val)
    if not dns_set and not ip_set:
        return None
    return dns_set, ip_set


def _is_path_within(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def resolve_certs_dir(
    profile_dir: Path,
    serve_dir: Path,
    data_dir: Path,
    cert_dir: Path | None = None,
) -> Path:
    """Resolve local `.certs` directory while keeping temp-dir tests isolated from real user certs."""
    if cert_dir is not None:
        return Path(cert_dir).resolve()
    if data_dir.resolve() != DEFAULT_DATA_DIR.resolve():
        return (profile_dir.resolve() / ".certs").resolve()
    if _is_path_within(serve_dir, ROOT_DIR):
        return (profile_dir.resolve() / ".certs").resolve()
    return (serve_dir.resolve() / ".certs").resolve()


def load_or_create_auth_secret(
    cert_dir: Path,
    *,
    rotate: bool = False,
) -> tuple[bytes, Path, bool]:
    """Load or atomically create a persistent 32-byte hex HMAC secret at `<cert_dir>/auth_secret.key`.

    Returns `(secret_bytes, secret_path, created_or_rotated)`.
    """
    resolved_dir = Path(cert_dir).resolve()
    secret_path = resolved_dir / AUTH_SECRET_FILENAME
    if not rotate and secret_path.is_file():
        try:
            raw_hex = secret_path.read_text(encoding="utf-8").strip()
            if len(raw_hex) == 64:
                secret_bytes = bytes.fromhex(raw_hex)
                if len(secret_bytes) == 32:
                    return secret_bytes, secret_path, False
        except (OSError, ValueError):
            pass

    resolved_dir.mkdir(parents=True, exist_ok=True)
    secret_bytes = secrets.token_bytes(32)
    tmp_path = resolved_dir / f".{AUTH_SECRET_FILENAME}.{os.getpid()}.{threading.get_ident()}.tmp"
    with tmp_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(secret_bytes.hex() + "\n")
    if os.name != "nt":
        try:
            os.chmod(tmp_path, 0o600)
        except OSError:
            pass
    os.replace(tmp_path, secret_path)
    if os.name != "nt":
        try:
            os.chmod(secret_path, 0o600)
        except OSError:
            pass
    return secret_bytes, secret_path, True


def ensure_local_https_certs(
    profile_dir: Path,
    *,
    lan_ip: str | None = None,
    extra_ips: list[str] | None = None,
    mdns_host: str | None = None,
    openssl_bin: Path | None = None,
    certs_dir: Path | None = None,
) -> dict[str, Any]:
    """Ensure a persistent local Root CA + up-to-date 825-day SAN leaf cert in `<certs_dir>`.

    - Root CA (`ca.key` + `ca.crt`, 3650d, iOS 13+ compliant) is generated ONCE and preserved across IP changes.
    - Server leaf cert (`server.key` + `server.crt`, 825d) automatically re-signs in <0.3s whenever
      missing, near expiry, or the SAN set (hostname.local + localhost + 127.0.0.1 + active private IPv4s) changes.
    """
    openssl_exe = openssl_bin or find_openssl_executable()
    if openssl_exe is None or not openssl_exe.is_file():
        raise RuntimeError(
            "未检测到本机 OpenSSL 命令行工具，无法自动生成 HTTPS 根证书与服务器证书。\n"
            "  解决方式（任选其一）：\n"
            "    1. 安装 Git for Windows（自带 openssl）或 Conda / OpenSSL；\n"
            "    2. 使用 --cert <pem> --key <pem> 指定已有证书；\n"
            "    3. 不带 --https 直接以 HTTP 局域网模式启动。"
        )

    resolved_certs_dir = Path(certs_dir).resolve() if certs_dir is not None else (profile_dir / ".certs").resolve()
    resolved_certs_dir.mkdir(parents=True, exist_ok=True)

    ca_key = resolved_certs_dir / "ca.key"
    ca_crt = resolved_certs_dir / "ca.crt"
    server_key = resolved_certs_dir / "server.key"
    server_crt = resolved_certs_dir / "server.crt"
    san_meta_path = resolved_certs_dir / "server_san.json"

    host_local = (mdns_host or get_mdns_hostname()).strip().lower()
    if not host_local.endswith(".local"):
        host_local = f"{host_local}.local"

    dns_names = sorted({host_local, "localhost"})
    priv_ips = collect_active_private_ipv4s(preferred_ip=lan_ip, extra_ips=extra_ips)
    ip_addrs = sorted({"127.0.0.1", *priv_ips})

    ca_regenerated = False
    server_regenerated = False

    with tempfile.TemporaryDirectory(prefix="folio_certs_", dir=str(resolved_certs_dir)) as tmp_dir_str:
        tmp_dir = Path(tmp_dir_str)

        # 1. Persistent Root CA (3650 days, iOS 13+ compliant v3 CA extensions)
        ca_ok = (
            ca_key.is_file()
            and ca_crt.is_file()
            and _cert_valid_for_seconds(openssl_exe, ca_crt, CERT_RENEW_THRESHOLD_SEC)
        )
        if not ca_ok:
            ca_cnf = tmp_dir / "ca.cnf"
            with ca_cnf.open("w", encoding="utf-8", newline="\n") as fh:
                fh.write(
                    "[req]\n"
                    "distinguished_name = req_dn\n"
                    "x509_extensions = v3_ca\n"
                    "prompt = no\n\n"
                    "[req_dn]\n"
                    "CN = IELTS Folio Local Root CA\n"
                    "O = IELTS Folio Local\n\n"
                    "[v3_ca]\n"
                    "subjectKeyIdentifier = hash\n"
                    "authorityKeyIdentifier = keyid:always,issuer\n"
                    "basicConstraints = critical, CA:TRUE, pathlen:0\n"
                    "keyUsage = critical, digitalSignature, cRLSign, keyCertSign\n"
                )
            tmp_ca_key = tmp_dir / "ca.key"
            tmp_ca_crt = tmp_dir / "ca.crt"
            _run_openssl(
                openssl_exe,
                [
                    "req",
                    "-x509",
                    "-new",
                    "-nodes",
                    "-newkey",
                    "rsa:2048",
                    "-sha256",
                    "-days",
                    str(ROOT_CA_DAYS),
                    "-keyout",
                    str(tmp_ca_key),
                    "-out",
                    str(tmp_ca_crt),
                    "-config",
                    str(ca_cnf),
                ],
                cwd=tmp_dir,
            )
            if os.name != "nt":
                try:
                    os.chmod(tmp_ca_key, 0o600)
                except OSError:
                    pass
            os.replace(tmp_ca_key, ca_key)
            os.replace(tmp_ca_crt, ca_crt)
            ca_regenerated = True

        ca_sha256 = hashlib.sha256(ca_crt.read_bytes()).hexdigest()

        # 2. Check if actual leaf X.509 cert SANs & metadata cover current DNS/IP SAN set and CA
        prev_san: dict[str, Any] = {}
        if san_meta_path.is_file():
            try:
                loaded = json.loads(san_meta_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    prev_san = loaded
            except Exception:
                prev_san = {}

        cert_sans = _extract_cert_sans(openssl_exe, server_crt) if server_crt.is_file() else None
        cert_covers_sans = (
            cert_sans is not None
            and set(dns_names).issubset(cert_sans[0])
            and set(ip_addrs).issubset(cert_sans[1])
        )
        san_matches = (
            cert_covers_sans
            and prev_san.get("dns") == dns_names
            and prev_san.get("ips") == ip_addrs
            and prev_san.get("caSha256") == ca_sha256
        )
        need_leaf = (
            ca_regenerated
            or not server_key.is_file()
            or not server_crt.is_file()
            or not san_matches
            or not _cert_valid_for_seconds(openssl_exe, server_crt, CERT_RENEW_THRESHOLD_SEC)
            or not _verify_leaf_against_ca(openssl_exe, ca_crt, server_crt)
        )

        if need_leaf:
            if not server_key.is_file():
                tmp_srv_key = tmp_dir / "server.key"
                _run_openssl(openssl_exe, ["genrsa", "-out", str(tmp_srv_key), "2048"], cwd=tmp_dir)
                if os.name != "nt":
                    try:
                        os.chmod(tmp_srv_key, 0o600)
                    except OSError:
                        pass
                os.replace(tmp_srv_key, server_key)

            srv_req_cnf = tmp_dir / "server_req.cnf"
            with srv_req_cnf.open("w", encoding="utf-8", newline="\n") as fh:
                fh.write(
                    "[req]\n"
                    "distinguished_name = req_dn\n"
                    "prompt = no\n\n"
                    "[req_dn]\n"
                    f"CN = {host_local}\n"
                    "O = IELTS Folio Local\n"
                )

            alt_lines = [f"DNS.{i} = {d}" for i, d in enumerate(dns_names, start=1)]
            alt_lines.extend(f"IP.{i} = {ip}" for i, ip in enumerate(ip_addrs, start=1))
            srv_ext_cnf = tmp_dir / "server_ext.cnf"
            with srv_ext_cnf.open("w", encoding="utf-8", newline="\n") as fh:
                fh.write(
                    "basicConstraints = critical, CA:FALSE\n"
                    "keyUsage = critical, digitalSignature, keyEncipherment\n"
                    "extendedKeyUsage = serverAuth\n"
                    "subjectKeyIdentifier = hash\n"
                    "authorityKeyIdentifier = keyid,issuer\n"
                    "subjectAltName = @alt_names\n\n"
                    "[alt_names]\n"
                    + "\n".join(alt_lines)
                    + "\n"
                )

            tmp_csr = tmp_dir / "server.csr"
            tmp_srv_crt = tmp_dir / "server.crt"
            serial_hex = f"0x{secrets.randbits(120) | (1 << 119):030x}"
            _run_openssl(
                openssl_exe,
                [
                    "req",
                    "-new",
                    "-key",
                    str(server_key),
                    "-out",
                    str(tmp_csr),
                    "-config",
                    str(srv_req_cnf),
                ],
                cwd=tmp_dir,
            )
            _run_openssl(
                openssl_exe,
                [
                    "x509",
                    "-req",
                    "-in",
                    str(tmp_csr),
                    "-CA",
                    str(ca_crt),
                    "-CAkey",
                    str(ca_key),
                    "-set_serial",
                    serial_hex,
                    "-out",
                    str(tmp_srv_crt),
                    "-days",
                    str(LEAF_CERT_DAYS),
                    "-sha256",
                    "-extfile",
                    str(srv_ext_cnf),
                ],
                cwd=tmp_dir,
            )
            os.replace(tmp_srv_crt, server_crt)
            _atomic_write_json(
                san_meta_path,
                {
                    "mdnsHost": host_local,
                    "dns": dns_names,
                    "ips": ip_addrs,
                    "caSha256": ca_sha256,
                    "updatedAt": _utc_now_iso(),
                },
            )
            server_regenerated = True

    if os.name != "nt":
        for key_file in (ca_key, server_key):
            if key_file.is_file():
                try:
                    os.chmod(key_file, 0o600)
                except OSError:
                    pass

    return {
        "certs_dir": resolved_certs_dir,
        "ca_key": ca_key,
        "ca_crt": ca_crt,
        "server_key": server_key,
        "server_crt": server_crt,
        "san_meta": san_meta_path,
        "mdns_host": host_local,
        "dns": dns_names,
        "ips": ip_addrs,
        "ca_sha256": ca_sha256,
        "ca_regenerated": ca_regenerated,
        "server_regenerated": server_regenerated,
    }


# =============================================================================
# Minimal Pure-Stdlib mDNS Responder Thread (UDP 224.0.0.251:5353)
# =============================================================================


def _dns_encode_name(hostname: str) -> bytes:
    parts = [p.strip() for p in hostname.strip().rstrip(".").split(".") if p.strip()]
    out = bytearray()
    for part in parts:
        raw = part.encode("ascii", errors="ignore")[:63]
        out.append(len(raw))
        out.extend(raw)
    out.append(0)
    return bytes(out)


def _dns_decode_name(packet: bytes, offset: int) -> tuple[str, int] | None:
    labels: list[str] = []
    pos = offset
    next_offset = offset
    jumped = False
    jumps = 0
    pkt_len = len(packet)

    while True:
        if pos >= pkt_len:
            return None
        length = packet[pos]
        if length == 0:
            if not jumped:
                next_offset = pos + 1
            break
        if (length & 0xC0) == 0xC0:
            if pos + 1 >= pkt_len:
                return None
            ptr = ((length & 0x3F) << 8) | packet[pos + 1]
            if not jumped:
                next_offset = pos + 2
                jumped = True
            pos = ptr
            jumps += 1
            if jumps > 16:
                return None
            continue
        if length & 0xC0:
            return None
        pos += 1
        end = pos + length
        if end > pkt_len:
            return None
        labels.append(packet[pos:end].decode("ascii", errors="ignore"))
        pos = end
        if not jumped:
            next_offset = pos

    return ".".join(labels), next_offset


def _build_mdns_a_response(
    hostname: str,
    ipv4: str,
    *,
    txid: int = 0,
    cache_flush: bool = True,
    ttl: int = 120,
) -> bytes:
    header = struct.pack("!HHHHHH", txid & 0xFFFF, 0x8400, 0, 1, 0, 0)
    rr_name = _dns_encode_name(hostname)
    rr_class = 0x8001 if cache_flush else 0x0001
    rr_body = struct.pack("!HHIH", 1, rr_class, max(1, int(ttl)), 4) + socket.inet_aton(ipv4)
    return header + rr_name + rr_body


class MdnsResponder:
    """Multi-NIC subnet-aware stdlib mDNS A-record responder for `<hostname>.local`.

    - Joins `224.0.0.251:5353` on EVERY active physical LAN interface (e.g. corporate Ethernet
      AND iPhone Hotspot WLAN simultaneously).
    - Replies with the exact local IPv4 matching the requester's subnet (`IP_MULTICAST_IF`),
      preventing Ethernet IPs from poisoning Wi-Fi/hotspot clients.
    - Broadcasts RFC 6762 gratuitous unsolicited `A` announcements whenever started or when a
      new interface (e.g. iPhone hotspot) comes up, immediately busting iOS negative mDNS caches.
    """

    def __init__(
        self,
        hostname: str,
        ipv4: str,
        interfaces: list[Any] | None = None,
    ) -> None:
        self.hostname = hostname.strip().rstrip(".").lower()
        self.ipv4 = ipv4.strip()
        self.active = False
        self._stop_event = threading.Event()
        self._lock = threading.Lock()
        self._sock: socket.socket | None = None
        self._thread: threading.Thread | None = None
        self._joined_ips: set[str] = set()
        self._interfaces: list[tuple[str, int]] = self._normalize_interfaces(self.ipv4, interfaces)

    @staticmethod
    def _normalize_interfaces(primary_ip: str, interfaces: list[Any] | None) -> list[tuple[str, int]]:
        out: list[tuple[str, int]] = []
        seen: set[str] = set()
        raw_items: list[Any] = list(interfaces) if interfaces else []
        if primary_ip:
            raw_items.append((primary_ip, 28 if _is_apple_hotspot_ipv4(primary_ip) else 24))
        for item in raw_items:
            if isinstance(item, (tuple, list)) and len(item) >= 2:
                ip_s = str(item[0] or "").strip()
                try:
                    pref = int(item[1])
                except (TypeError, ValueError):
                    pref = 24
            else:
                ip_s = str(item or "").strip()
                pref = 28 if _is_apple_hotspot_ipv4(ip_s) else 24
            if not ip_s or ip_s in seen:
                continue
            try:
                socket.inet_aton(ip_s)
            except OSError:
                continue
            if pref <= 0 or pref > 32:
                pref = 24
            seen.add(ip_s)
            out.append((ip_s, pref))
        return out

    @property
    def interfaces(self) -> list[tuple[str, int]]:
        with self._lock:
            return list(self._interfaces)

    def _select_reply_ipv4(self, src_ip: str) -> str:
        """Select the local interface IPv4 matching `src_ip`'s subnet (longest prefix match)."""
        with self._lock:
            ifaces = list(self._interfaces)
            fallback = self.ipv4
        try:
            src_addr = ipaddress.IPv4Address(str(src_ip or "").strip())
        except ValueError:
            return fallback

        best_ip: str | None = None
        best_prefix = -1
        for local_ip, prefix in ifaces:
            try:
                net = ipaddress.IPv4Network(f"{local_ip}/{prefix}", strict=False)
                if src_addr in net and prefix > best_prefix:
                    best_ip = local_ip
                    best_prefix = prefix
            except ValueError:
                continue
        if best_ip:
            return best_ip

        # Fallback: same /24 prefix match
        for local_ip, _prefix in ifaces:
            try:
                if src_addr in ipaddress.IPv4Network(f"{local_ip}/24", strict=False):
                    return local_ip
            except ValueError:
                continue
        return fallback

    def _send_multicast_on_iface(self, sock: socket.socket, iface_ip: str, pkt: bytes) -> None:
        try:
            sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(iface_ip))
        except OSError:
            pass
        try:
            sock.sendto(pkt, (MDNS_MCAST_GROUP, MDNS_PORT))
        except OSError:
            pass

    def announce_interfaces(self, target_ips: list[str] | None = None, *, async_burst: bool = True) -> None:
        """Broadcast RFC 6762 gratuitous unsolicited mDNS `A` announcements on target interfaces."""
        with self._lock:
            ips = list(target_ips) if target_ips is not None else [ip for ip, _ in self._interfaces]
            sock = self._sock
        if not ips or sock is None or self._stop_event.is_set():
            return

        def _send_once(send_ips: list[str]) -> None:
            for ip in send_ips:
                if self._stop_event.is_set():
                    return
                with self._lock:
                    cur_sock = self._sock
                    if cur_sock is None:
                        return
                    pkt = _build_mdns_a_response(self.hostname, ip, txid=0, cache_flush=True, ttl=120)
                    self._send_multicast_on_iface(cur_sock, ip, pkt)

        if not async_burst:
            _send_once(ips)
            return

        def _burst_worker() -> None:
            prev_t = 0.0
            for delay in _MDNS_GRATUITOUS_DELAYS_SEC:
                wait_s = max(0.0, float(delay) - prev_t)
                prev_t = float(delay)
                if wait_s > 0.0 and self._stop_event.wait(wait_s):
                    return
                if self._stop_event.is_set():
                    return
                _send_once(ips)

        threading.Thread(target=_burst_worker, name="ielts-folio-mdns-announce", daemon=True).start()

    def _sync_memberships_locked(self, sock: socket.socket) -> list[str]:
        mcast_bin = socket.inet_aton(MDNS_MCAST_GROUP)
        desired_ips = {ip for ip, _ in self._interfaces}
        added: list[str] = []
        # Drop departed memberships cleanly
        for old_ip in list(self._joined_ips - desired_ips):
            try:
                sock.setsockopt(socket.IPPROTO_IP, socket.IP_DROP_MEMBERSHIP, mcast_bin + socket.inet_aton(old_ip))
            except OSError:
                pass
            self._joined_ips.discard(old_ip)
        # Join newly arrived interfaces
        for new_ip in [ip for ip, _ in self._interfaces if ip not in self._joined_ips]:
            try:
                sock.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, mcast_bin + socket.inet_aton(new_ip))
                self._joined_ips.add(new_ip)
                added.append(new_ip)
            except OSError:
                pass
        if not self._joined_ips:
            try:
                sock.setsockopt(
                    socket.IPPROTO_IP,
                    socket.IP_ADD_MEMBERSHIP,
                    mcast_bin + struct.pack("=I", socket.INADDR_ANY),
                )
            except OSError:
                pass
        return added

    def update_interfaces(self, interfaces: list[Any], primary_ip: str | None = None) -> list[str]:
        """Hot-update active interfaces without tearing down the UDP 5353 socket.

        Returns list of newly added interface IPv4s and triggers immediate gratuitous mDNS bursts on them.
        """
        new_primary = str(primary_ip or self.ipv4 or "").strip()
        normalized = self._normalize_interfaces(new_primary, interfaces)
        if not normalized:
            return []
        with self._lock:
            prev_ips = {ip for ip, _ in self._interfaces}
            self.ipv4 = normalized[0][0] if not new_primary else new_primary
            self._interfaces = normalized
            sock = self._sock
            newly_added = [ip for ip, _ in normalized if ip not in prev_ips]
            if sock is not None:
                joined_added = self._sync_memberships_locked(sock)
                for ip in joined_added:
                    if ip not in newly_added:
                        newly_added.append(ip)
        if newly_added and self.active:
            self.announce_interfaces(newly_added, async_burst=True)
        return newly_added

    def start(self) -> bool:
        if not self._interfaces:
            return False

        sock: socket.socket | None = None
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            if hasattr(socket, "SO_REUSEPORT"):
                try:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
                except OSError:
                    pass
            sock.bind(("", MDNS_PORT))
            try:
                sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 255)
            except OSError:
                pass
            sock.settimeout(1.0)
            with self._lock:
                self._joined_ips.clear()
                self._sync_memberships_locked(sock)
                self._sock = sock
        except OSError:
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass
            self.active = False
            return False

        self.active = True
        self._thread = threading.Thread(target=self._serve_loop, name="ielts-folio-mdns", daemon=True)
        self._thread.start()
        self.announce_interfaces(async_burst=True)
        return True

    def _handle_packet(self, data: bytes, src_addr: tuple[str, int]) -> None:
        if len(data) < 12 or self._sock is None:
            return
        txid, flags, qdcount, _ancount, _nscount, _arcount = struct.unpack("!HHHHHH", data[:12])
        if (flags & 0x8000) != 0 or qdcount == 0:
            return
        pos = 12
        matched = False
        want_unicast = src_addr[1] != MDNS_PORT
        for _ in range(min(qdcount, 32)):
            decoded = _dns_decode_name(data, pos)
            if decoded is None:
                return
            qname, pos = decoded
            if pos + 4 > len(data):
                return
            qtype, qclass = struct.unpack("!HH", data[pos : pos + 4])
            pos += 4
            base_class = qclass & 0x7FFF
            if qname.lower().rstrip(".") == self.hostname and qtype in (1, 255) and base_class in (1, 255):
                matched = True
                if qclass & 0x8000:
                    want_unicast = True
        if not matched:
            return
        reply_ip = self._select_reply_ipv4(src_addr[0])
        try:
            with self._lock:
                cur_sock = self._sock
                if cur_sock is None:
                    return
                mcast_pkt = _build_mdns_a_response(self.hostname, reply_ip, txid=0, cache_flush=True)
                self._send_multicast_on_iface(cur_sock, reply_ip, mcast_pkt)
                if want_unicast:
                    uni_pkt = _build_mdns_a_response(self.hostname, reply_ip, txid=txid, cache_flush=False)
                    cur_sock.sendto(uni_pkt, src_addr)
        except OSError:
            pass

    def _serve_loop(self) -> None:
        while not self._stop_event.is_set():
            sock = self._sock
            if sock is None:
                break
            try:
                data, src_addr = sock.recvfrom(4096)
            except socket.timeout:
                continue
            except OSError:
                break
            self._handle_packet(data, src_addr)

    def stop(self) -> None:
        self._stop_event.set()
        with self._lock:
            sock = self._sock
            self._sock = None
            self._joined_ips.clear()
        self.active = False
        if sock is not None:
            try:
                sock.close()
            except OSError:
                pass
        if self._thread is not None and self._thread.is_alive():
            self._thread.join(timeout=0.5)


# =============================================================================
# PWA Static Assets (/manifest.webmanifest, /icon.svg, /icon-180.png, /sw.js)
# =============================================================================


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type)
    crc = zlib.crc32(data, crc) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + chunk_type + data + struct.pack("!I", crc)


def generate_pwa_icon_png(size: int = 180) -> bytes:
    """Generate a valid RGB PNG icon (botanical green rounded-book 'IF' emblem) using pure stdlib."""
    dim = max(32, int(size))
    cached = _PWA_ICON_PNG_CACHE.get(dim)
    if cached is not None:
        return cached

    # Canvas RGB buffer
    buf = bytearray(dim * dim * 3)

    def _blend_pixel(x: int, y: int, r: int, g: int, b: int, alpha: float = 1.0) -> None:
        if x < 0 or x >= dim or y < 0 or y >= dim or alpha <= 0.0:
            return
        idx = (y * dim + x) * 3
        if alpha >= 0.999:
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
        else:
            inv = 1.0 - alpha
            buf[idx] = int(buf[idx] * inv + r * alpha + 0.5)
            buf[idx + 1] = int(buf[idx + 1] * inv + g * alpha + 0.5)
            buf[idx + 2] = int(buf[idx + 2] * inv + b * alpha + 0.5)

    def _fill_rect(x0: int, y0: int, x1: int, y1: int, rgb: tuple[int, int, int], alpha: float = 1.0) -> None:
        r, g, b = rgb
        xa = max(0, x0)
        xb = min(dim, x1)
        ya = max(0, y0)
        yb = min(dim, y1)
        for py in range(ya, yb):
            for px in range(xa, xb):
                _blend_pixel(px, py, r, g, b, alpha)

    def _fill_rounded_rect(
        x0: int, y0: int, x1: int, y1: int, radius: int, rgb: tuple[int, int, int], alpha: float = 1.0
    ) -> None:
        r, g, b = rgb
        rad = max(0, min(radius, (x1 - x0) // 2, (y1 - y0) // 2))
        r2 = rad * rad
        for py in range(max(0, y0), min(dim, y1)):
            for px in range(max(0, x0), min(dim, x1)):
                cx = x0 + rad if px < x0 + rad else (x1 - rad - 1 if px >= x1 - rad else px)
                cy = y0 + rad if py < y0 + rad else (y1 - rad - 1 if py >= y1 - rad else py)
                dx = px - cx
                dy = py - cy
                if dx * dx + dy * dy <= r2:
                    _blend_pixel(px, py, r, g, b, alpha)

    # 1. Botanical green diagonal gradient background (#357b57 -> #215038)
    denom = float(max(1, 2 * (dim - 1)))
    for y in range(dim):
        row_off = y * dim * 3
        for x in range(dim):
            t = (x + y) / denom
            idx = row_off + x * 3
            buf[idx] = int(53 + (33 - 53) * t + 0.5)
            buf[idx + 1] = int(123 + (80 - 123) * t + 0.5)
            buf[idx + 2] = int(87 + (56 - 87) * t + 0.5)

    # Scale helper from 512 SVG coordinate system -> `dim`
    def _s(v: float) -> int:
        return int(round(v * dim / 512.0))

    # 2. Subtle inner rounded frame shadow + open book cream card (#f6f8f5)
    _fill_rounded_rect(_s(92), _s(114), _s(420), _s(414), _s(28), (20, 48, 34), alpha=0.22)
    _fill_rounded_rect(_s(92), _s(106), _s(420), _s(406), _s(28), (246, 248, 245), alpha=0.97)

    # 3. Book center spine divider (#2f6f4e at 28%)
    _fill_rect(_s(251), _s(116), _s(261), _s(396), (47, 111, 78), alpha=0.28)

    # 4. Warm amber bookmark ribbon (#c97b36) with bottom V-notch
    bm_x0, bm_x1 = _s(332), _s(384)
    bm_y0, bm_y1 = _s(106), _s(210)
    bm_mid_x = (bm_x0 + bm_x1) / 2.0
    bm_notch_h = max(4, _s(20))
    bm_half_w = max(1.0, (bm_x1 - bm_x0) / 2.0)
    for py in range(bm_y0, bm_y1):
        for px in range(bm_x0, bm_x1):
            dist_center = abs(px - bm_mid_x) / bm_half_w
            notch_y = bm_y1 - bm_notch_h * (1.0 - dist_center)
            if py <= notch_y:
                _blend_pixel(px, py, 201, 123, 54, 1.0)

    # 5. Crisp geometric serif 'I' on left page (#234f38)
    ink_left = (35, 79, 56)
    _fill_rect(_s(146), _s(192), _s(206), _s(210), ink_left)   # top serif
    _fill_rect(_s(166), _s(210), _s(186), _s(284), ink_left)   # stem
    _fill_rect(_s(146), _s(284), _s(206), _s(302), ink_left)   # bottom serif

    # 6. Crisp geometric serif 'F' on right page (#2f6f4e)
    ink_right = (47, 111, 78)
    _fill_rect(_s(296), _s(192), _s(366), _s(212), ink_right)  # top bar
    _fill_rect(_s(296), _s(212), _s(316), _s(302), ink_right)  # vertical stem
    _fill_rect(_s(316), _s(242), _s(354), _s(260), ink_right)  # middle bar
    _fill_rect(_s(288), _s(286), _s(326), _s(302), ink_right)  # bottom foot

    # 7. Decorative ruled lines at bottom of both pages (#2f6f4e at 32%)
    _fill_rounded_rect(_s(130), _s(344), _s(222), _s(358), _s(6), (47, 111, 78), alpha=0.32)
    _fill_rounded_rect(_s(290), _s(344), _s(382), _s(358), _s(6), (47, 111, 78), alpha=0.32)

    # 8. Encode valid 8-bit RGB PNG (filter type 0 per scanline)
    row_bytes = dim * 3
    raw_scanlines = bytearray((row_bytes + 1) * dim)
    src_mv = memoryview(buf)
    dst_pos = 0
    for y in range(dim):
        raw_scanlines[dst_pos] = 0
        dst_pos += 1
        src_start = y * row_bytes
        raw_scanlines[dst_pos : dst_pos + row_bytes] = src_mv[src_start : src_start + row_bytes]
        dst_pos += row_bytes

    ihdr = struct.pack("!IIBBBBB", dim, dim, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw_scanlines), level=9)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )
    _PWA_ICON_PNG_CACHE[dim] = png_bytes
    return png_bytes


def get_file_content_hash(path: Path, st: os.stat_result | None = None) -> str:
    """Return thread-safe cached SHA-256[:16] content hash keyed by (abs_path, st_mtime_ns, st_size)."""
    stat_res = st if st is not None else path.stat()
    abs_key = os.path.normcase(os.path.abspath(str(path)))
    cache_key = (abs_key, int(stat_res.st_mtime_ns), int(stat_res.st_size))
    with _CONTENT_HASH_CACHE_LOCK:
        cached = _CONTENT_HASH_CACHE.get(cache_key)
        if cached is not None:
            return cached

    h = hashlib.sha256()
    with path.open("rb") as fh:
        while True:
            chunk = fh.read(65536)
            if not chunk:
                break
            h.update(chunk)
    digest = h.hexdigest()[:16]

    with _CONTENT_HASH_CACHE_LOCK:
        stale_keys = [k for k in _CONTENT_HASH_CACHE if k[0] == abs_key and k != cache_key]
        for sk in stale_keys:
            _CONTENT_HASH_CACHE.pop(sk, None)
        if len(_CONTENT_HASH_CACHE) >= _CONTENT_HASH_CACHE_MAX_ITEMS:
            try:
                _CONTENT_HASH_CACHE.pop(next(iter(_CONTENT_HASH_CACHE)))
            except StopIteration:
                pass
        _CONTENT_HASH_CACHE[cache_key] = digest
    return digest


def extract_html_code_hash(entry_path: Path, st: os.stat_result | None = None) -> str:
    """Extract `<meta name="ielts-folio-code-hash" content="...">` from the first 8 KiB of entry_path.

    Cached in a thread-safe dict keyed by `(abs_path, st_mtime_ns, st_size)` so repeated checks
    incur zero disk reads. Returns lowercase hex (8-32 chars), or `""` when absent/unreadable.
    """
    p = Path(entry_path)
    try:
        stat_res = st if st is not None else p.stat()
    except OSError:
        return ""
    abs_key = os.path.normcase(os.path.abspath(str(p)))
    cache_key = (abs_key, int(stat_res.st_mtime_ns), int(stat_res.st_size))
    with _HTML_CODE_HASH_CACHE_LOCK:
        cached = _HTML_CODE_HASH_CACHE.get(cache_key)
        if cached is not None:
            return cached

    code_hash = ""
    try:
        with p.open("rb") as fh:
            head_bytes = fh.read(8192)
        head_text = head_bytes.decode("utf-8", errors="ignore")
        m = _HTML_CODE_HASH_RE.search(head_text) or _HTML_CODE_HASH_REV_RE.search(head_text)
        if m:
            code_hash = m.group(1).lower()
    except OSError:
        return ""

    with _HTML_CODE_HASH_CACHE_LOCK:
        stale_keys = [k for k in _HTML_CODE_HASH_CACHE if k[0] == abs_key and k != cache_key]
        for sk in stale_keys:
            _HTML_CODE_HASH_CACHE.pop(sk, None)
        if len(_HTML_CODE_HASH_CACHE) >= _HTML_CODE_HASH_CACHE_MAX_ITEMS:
            try:
                _HTML_CODE_HASH_CACHE.pop(next(iter(_HTML_CODE_HASH_CACHE)))
            except StopIteration:
                pass
        _HTML_CODE_HASH_CACHE[cache_key] = code_hash
    return code_hash


def build_pwa_manifest_bytes(entry_file: str) -> bytes:
    manifest = {
        "id": f"/{entry_file}",
        "name": "IELTS Folio",
        "short_name": "IELTS Folio",
        "description": "IELTS Four-Skill Study & Exam Notebook",
        "display": "standalone",
        "start_url": f"/{entry_file}",
        "scope": "/",
        "theme_color": "#2f6f4e",
        "background_color": "#f6f8f5",
        "icons": [
            {
                "src": "/icon-180.png",
                "sizes": "180x180",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": "/icon.svg",
                "sizes": "any",
                "type": "image/svg+xml",
                "purpose": "any maskable",
            },
        ],
    }
    return json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")


PWA_ICON_SVG_BYTES = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="IELTS Folio">'
    "<defs>"
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">'
    '<stop offset="0%" stop-color="#357b57"/>'
    '<stop offset="100%" stop-color="#215038"/>'
    "</linearGradient>"
    "</defs>"
    '<rect width="512" height="512" rx="112" fill="url(#bg)"/>'
    '<rect x="92" y="106" width="328" height="300" rx="28" fill="#f6f8f5" opacity="0.96"/>'
    '<path d="M256 116v280" stroke="#2f6f4e" stroke-width="10" stroke-linecap="round" opacity="0.28"/>'
    '<path d="M332 106v104l26-20 26 20V106z" fill="#c97b36"/>'
    '<text x="176" y="294" text-anchor="middle" font-family="Georgia,serif" font-size="136" font-weight="700" fill="#234f38">I</text>'
    '<text x="332" y="294" text-anchor="middle" font-family="Georgia,serif" font-size="136" font-weight="700" fill="#2f6f4e">F</text>'
    '<rect x="130" y="346" width="92" height="12" rx="6" fill="#2f6f4e" opacity="0.32"/>'
    '<rect x="290" y="346" width="92" height="12" rx="6" fill="#2f6f4e" opacity="0.32"/>'
    "</svg>"
).encode("utf-8")


def compute_app_cache_version(entry_path: Path) -> tuple[str, tuple[str, int]]:
    """Compute an 8-hex APP_FINGERPRINT from code hash when present, else full HTML content hash & size."""
    try:
        st = entry_path.stat()
        code_hash = extract_html_code_hash(entry_path, st)
        if code_hash:
            sig = (f"code:{code_hash}", 0)
            raw = "{0}:{1}:{2}".format(SW_SCHEMA_VERSION, entry_path.name, code_hash).encode("utf-8")
            return hashlib.sha256(raw).hexdigest()[:8], sig
        chash = get_file_content_hash(entry_path, st)
        sig = (chash, int(st.st_size))
        raw = "{0}:{1}:{2}:{3}".format(SW_SCHEMA_VERSION, entry_path.name, sig[0], sig[1]).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:8], sig
    except OSError:
        return "v268", ("", 0)


def compute_dict_cache_version(dict_dir: Path) -> tuple[str, tuple[tuple[str, str, int], ...]]:
    """Compute a content-hash 8-hex version fingerprint across /dict/*.js (name, sha256[:16], size)."""
    if not dict_dir.is_dir():
        return "v1", ()
    sig_items: list[tuple[str, str, int]] = []
    for p in sorted(dict_dir.glob("*.js")):
        if not p.is_file():
            continue
        try:
            st = p.stat()
            chash = get_file_content_hash(p, st)
            sig_items.append((p.name, chash, int(st.st_size)))
        except OSError:
            continue
    if not sig_items:
        return "v1", ()
    sig_tuple = tuple(sig_items)
    raw = "|".join("{0}:{1}:{2}".format(n, ch, sz) for n, ch, sz in sig_tuple).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:8], sig_tuple


def compute_papers_cache_version(papers_dir: Path) -> tuple[str, tuple[tuple[str, str, int], ...]]:
    """Compute a content-hash 8-hex version fingerprint across /papers/*.js (name, sha256[:16], size)."""
    if not papers_dir.is_dir():
        return "v1", ()
    sig_items: list[tuple[str, str, int]] = []
    candidates: list[Path] = []
    idx_file = papers_dir / "index.js"
    if idx_file.is_file():
        candidates.append(idx_file)
    for pattern in ("cam*.js", "demo*.js"):
        for p in sorted(papers_dir.glob(pattern)):
            if p.is_file() and p not in candidates:
                candidates.append(p)
    for p in candidates:
        try:
            st = p.stat()
            chash = get_file_content_hash(p, st)
            sig_items.append((p.name, chash, int(st.st_size)))
        except OSError:
            continue
    if not sig_items:
        return "v1", ()
    sig_tuple = tuple(sig_items)
    raw = "|".join("{0}:{1}:{2}".format(n, ch, sz) for n, ch, sz in sig_tuple).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:8], sig_tuple


def build_pwa_sw_bytes(
    entry_file: str,
    paper_files: list[str] | None = None,
    app_version: str = "v1",
    papers_version: str = "v1",
    dict_version: str = "v1",
    app_code_hash: str = "",
) -> bytes:
    entry_json = json.dumps(entry_file)
    dict_files_json = json.dumps(list(_DICT_SW_FILES))
    default_papers = [
        p for p in (paper_files or [])
        if isinstance(p, str) and p.startswith("/papers/") and p.endswith(".js")
    ]
    default_papers_json = json.dumps(default_papers)
    safe_ver = re.sub(r"[^a-zA-Z0-9_-]", "", str(app_version or "v1"))[:16] or "v1"
    safe_code_hash = re.sub(r"[^a-fA-F0-9]", "", str(app_code_hash or "")).lower()[:32]
    safe_dver = re.sub(r"[^a-zA-Z0-9_-]", "", str(dict_version or "v1"))[:16] or "v1"
    safe_pver = re.sub(r"[^a-zA-Z0-9_-]", "", str(papers_version or "v1"))[:16] or "v1"
    app_cache_name = "ielts-folio-app-v1"
    dict_cache_name = "ielts-folio-dict-v1"
    papers_cache_name = "ielts-folio-papers-v1"
    audio_cache_name = "ielts-folio-audio-v1"
    js = f"""/* IELTS Folio V26.8 PWA Service Worker (auto-generated by start_exam_server.py) */
'use strict';

const SW_VERSION = {json.dumps(SW_SCHEMA_VERSION)};
const SW_SCHEMA_VERSION = SW_VERSION;
const APP_FINGERPRINT = {json.dumps(safe_ver)};
const APP_CODE_HASH = {json.dumps(safe_code_hash)};
const DICT_FINGERPRINT = {json.dumps(safe_dver)};
const PAPERS_FINGERPRINT = {json.dumps(safe_pver)};
const APP_CACHE = {json.dumps(app_cache_name)};
const DICT_CACHE = {json.dumps(dict_cache_name)};
const PAPERS_CACHE = {json.dumps(papers_cache_name)};
const AUDIO_PACK_CACHE = {json.dumps(audio_cache_name)};
const KEEP_CACHES = new Set([APP_CACHE, DICT_CACHE, PAPERS_CACHE, AUDIO_PACK_CACHE]);
const ENTRY_FILE = {entry_json};
const ENTRY_PATH = '/' + ENTRY_FILE;
const NAV_TIMEOUT_MS = 2500;
const DICT_TIMEOUT_MS = 6000;
const SYNC_TIMEOUT_MS = 8000;
const DICT_FILES = {dict_files_json};
const DICT_FILE_SET = new Set(DICT_FILES);
const DEFAULT_PAPER_FILES = {default_papers_json};
const AUDIO_PATH_RE = /^\\/papers\\/.+\\.(?:mp3|wav|m4a|ogg|opus|aac|m4b)$/i;
const AUDIO_PACK_CLIP_RE = /^\\/audio\\/(?:manifest\\.js|[a-z0-9_-]+\\/[a-f0-9]{{2}}\\/[a-f0-9]+\\.(?:mp3|wav|m4a|ogg))$/i;
const PAPER_JS_RE = /^\\/papers\\/(?:index|(?:cam|demo)[a-z0-9_-]*)\\.js$/i;

function getResponseEtag(res) {{
  if (!res || !res.headers || typeof res.headers.get !== 'function') return '';
  return String(res.headers.get('etag') || '').trim();
}}

function buildConditionalFetchInit(existingRes) {{
  const etag = getResponseEtag(existingRes);
  if (etag) {{
    return {{
      cache: 'no-cache',
      credentials: 'same-origin',
      headers: {{ 'If-None-Match': etag }}
    }};
  }}
  return {{
    cache: 'no-cache',
    credentials: 'same-origin'
  }};
}}

function isHtmlResponse(res) {{
  if (!res || res.status !== 200) return false;
  if (res.type === 'opaqueredirect' || res.type === 'opaque') return false;
  const ct = (res.headers && typeof res.headers.get === 'function')
    ? String(res.headers.get('content-type') || '').toLowerCase()
    : '';
  return !ct || ct.includes('text/html');
}}

function isDirectPassThroughNavResponse(res) {{
  if (!res) return false;
  return (
    res.type === 'opaqueredirect'
    || (res.status >= 300 && res.status < 400)
    || res.status === 401
    || res.status === 429
  );
}}

function escapeHtmlInline(s) {{
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}}

function buildNavRecoveryHtmlResponse(errDetail) {{
  const safeReason = escapeHtmlInline(errDetail || '无法连接到电脑端 IELTS Folio 服务');
  const htmlBody = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<title>IELTS Folio · 暂时无法连接电脑</title>'
    + '<style>'
    + ':root{{--bg:#f6f8f5;--card:#fff;--ink:#1d2b22;--muted:#5a6b60;--accent:#2f6f4e;--border:#dce5de;--err-bg:#fef2f2;--err-bd:#fecaca;--err-ink:#991b1b;}}'
    + '*{{box-sizing:border-box;}}'
    + 'body{{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px 16px;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC",sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;}}'
    + '.card{{width:100%;max-width:420px;background:var(--card);border:1px solid var(--border);border-radius:20px;padding:24px 20px;box-shadow:0 12px 32px rgba(33,80,56,.10);}}'
    + 'h1{{margin:0 0 8px;font-size:20px;}}'
    + 'p{{margin:0 0 12px;font-size:14px;color:var(--muted);}}'
    + '.reason{{background:var(--err-bg);border:1px solid var(--err-bd);color:var(--err-ink);border-radius:10px;padding:10px 12px;font-size:13px;word-break:break-word;margin-bottom:14px;}}'
    + '.tips{{margin:0 0 16px;padding-left:18px;font-size:13.5px;color:var(--muted);}}'
    + 'code{{background:#eef3ef;padding:1px 5px;border-radius:5px;font-size:12.5px;color:#1f4933;}}'
    + 'button{{width:100%;border:none;border-radius:12px;padding:13px 16px;font-size:16px;font-weight:700;background:var(--accent);color:#fff;cursor:pointer;}}'
    + '</style></head><body><main class="card">'
    + '<h1>📡 暂未连接到电脑端服务</h1>'
    + '<p>当前设备尚未缓存离线页面，且本次连接电脑失败：</p>'
    + '<div class="reason">' + safeReason + '</div>'
    + '<ul class="tips">'
    + '<li>请确认电脑已启动 <code>start_exam_server.py --lan --https</code>；</li>'
    + '<li>请确认 iPhone 与电脑已连接在<strong>同一 Wi-Fi 或个人热点</strong>；</li>'
    + '<li>若刚切换 Wi-Fi，可重启电脑端服务后点击下方按钮重试。</li>'
    + '</ul>'
    + '<button type="button" onclick="window.location.reload()">🔄 重新连接</button>'
    + '</main></body></html>';
  return new Response(htmlBody, {{
    status: 503,
    headers: {{
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }}
  }});
}}

async function storeNavigationHtml(appCache, cleanPath, res) {{
  if (!isHtmlResponse(res)) return;
  try {{
    const cacheKey = (!cleanPath || cleanPath === '/') ? ENTRY_PATH : cleanPath;
    await appCache.put(ENTRY_PATH, res.clone());
    if (cacheKey !== ENTRY_PATH && cacheKey.startsWith('/')) {{
      await appCache.put(cacheKey, res.clone());
    }}
  }} catch (_e) {{}}
}}

self.addEventListener('install', (event) => {{
  event.waitUntil((async () => {{
    try {{
      const appCache = await caches.open(APP_CACHE);
      const appUrls = [ENTRY_PATH, '/manifest.webmanifest', '/icon.svg', '/icon-180.png'];
      await Promise.all(appUrls.map(async (u) => {{
        try {{
          const existing = await appCache.match(u, {{ ignoreVary: true }});
          const res = await fetch(u, buildConditionalFetchInit(existing));
          if (!res || res.status === 304) return null;
          if (res.status !== 200) return null;
          if (u === ENTRY_PATH && !isHtmlResponse(res)) return null;
          return await appCache.put(u, res.clone());
        }} catch (_e) {{
          return null;
        }}
      }}));
    }} catch (_e) {{}}
    try {{
      const dictCache = await caches.open(DICT_CACHE);
      const existingDictMf = await dictCache.match('/dict/manifest.js', {{ ignoreVary: true }});
      const res = await fetch('/dict/manifest.js', buildConditionalFetchInit(existingDictMf));
      if (res && res.status === 200) await dictCache.put('/dict/manifest.js', res.clone());
    }} catch (_e) {{}}
    try {{
      const audioCache = await caches.open(AUDIO_PACK_CACHE);
      const existingAudioMf = await audioCache.match('/audio/manifest.js', {{ ignoreVary: true }});
      const res = await fetch('/audio/manifest.js', buildConditionalFetchInit(existingAudioMf));
      if (res && res.status === 200) await audioCache.put('/audio/manifest.js', res.clone());
    }} catch (_e) {{}}
    await self.skipWaiting();
  }})());
}});

async function migrateCacheBucket(oldCacheName, targetCache, pathFilter) {{
  let migrated = 0;
  let failed = 0;
  try {{
    const oldCache = await caches.open(oldCacheName);
    const reqs = await oldCache.keys();
    for (const req of reqs) {{
      try {{
        const pathname = new URL(req.url, self.location.origin).pathname;
        if (typeof pathFilter === 'function' && !pathFilter(pathname)) continue;
        const already = (await targetCache.match(pathname, {{ ignoreVary: true }}))
          || (await targetCache.match(req, {{ ignoreVary: true }}));
        if (already) continue;
        const oldRes = (await oldCache.match(req, {{ ignoreVary: true }}))
          || (await oldCache.match(pathname, {{ ignoreVary: true }}));
        if (oldRes && oldRes.ok && oldRes.status === 200) {{
          await targetCache.put(pathname, oldRes.clone());
          migrated += 1;
        }}
      }} catch (_e) {{
        failed += 1;
      }}
    }}
  }} catch (_e) {{
    failed += 1;
  }}
  return {{ ok: failed === 0, migrated, failed }};
}}

self.addEventListener('activate', (event) => {{
  event.waitUntil((async () => {{
    try {{
      const keys = await caches.keys();
      const preserveKeys = new Set(KEEP_CACHES);
      const appCache = await caches.open(APP_CACHE);
      let hasEntry = Boolean(await appCache.match(ENTRY_PATH, {{ ignoreVary: true }}));
      if (!hasEntry) {{
        const legacySlash = await appCache.match('/', {{ ignoreVary: true }});
        if (legacySlash && isHtmlResponse(legacySlash)) {{
          try {{
            await appCache.put(ENTRY_PATH, legacySlash.clone());
            hasEntry = true;
          }} catch (_e) {{}}
        }}
      }}
      if (!hasEntry) {{
        for (const k of keys) {{
          if (k !== APP_CACHE && k.startsWith('ielts-folio-app-')) {{
            try {{
              const oldCache = await caches.open(k);
              const oldEntry = (await oldCache.match(ENTRY_PATH, {{ ignoreVary: true }}))
                || (await oldCache.match('/', {{ ignoreVary: true }}));
              if (oldEntry && isHtmlResponse(oldEntry)) {{
                await appCache.put(ENTRY_PATH, oldEntry.clone());
                hasEntry = true;
                break;
              }}
            }} catch (_e) {{
              preserveKeys.add(k);
            }}
          }}
        }}
      }}
      // Reclaim duplicate '/' HTML copy once ENTRY_PATH is safely stored in APP_CACHE.
      if (hasEntry && typeof appCache.delete === 'function') {{
        try {{
          await appCache.delete('/', {{ ignoreVary: true }});
        }} catch (_e) {{}}
      }}
      // Safe one-time migration from legacy versioned buckets (ielts-folio-dict-v1-* / ielts-folio-papers-v1-*).
      // Delete an old bucket ONLY when failed === 0 so iOS QuotaExceededError never wipes surviving shards.
      const oldDictCaches = keys.filter((k) => k !== DICT_CACHE && k.startsWith('ielts-folio-dict-'));
      if (oldDictCaches.length > 0) {{
        const dictCache = await caches.open(DICT_CACHE);
        for (const oldKey of oldDictCaches) {{
          const res = await migrateCacheBucket(oldKey, dictCache, (p) => p.startsWith('/dict/') && p.endsWith('.js'));
          if (res && res.ok && res.failed === 0) {{
            await caches.delete(oldKey);
          }}
          preserveKeys.add(oldKey);
        }}
      }}
      const oldPaperCaches = keys.filter((k) => k !== PAPERS_CACHE && k.startsWith('ielts-folio-papers-'));
      if (oldPaperCaches.length > 0) {{
        const papersCache = await caches.open(PAPERS_CACHE);
        for (const oldKey of oldPaperCaches) {{
          const res = await migrateCacheBucket(oldKey, papersCache, (p) => p.startsWith('/papers/') && p.endsWith('.js') && !AUDIO_PATH_RE.test(p));
          if (res && res.ok && res.failed === 0) {{
            await caches.delete(oldKey);
          }}
          preserveKeys.add(oldKey);
        }}
      }}
      await Promise.all(keys.filter((k) => !preserveKeys.has(k)).map((k) => caches.delete(k)));
    }} catch (_e) {{}}
    await self.clients.claim();
  }})());
}});

async function fetchWithTimeout(request, timeoutMs, init) {{
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {{
    timer = setTimeout(() => reject(new Error('Fetch timeout after ' + timeoutMs + 'ms')), timeoutMs);
  }});
  const netPromise = (init !== undefined) ? fetch(request, init) : fetch(request);
  netPromise.catch(() => null);
  try {{
    return await Promise.race([netPromise, timeoutPromise]);
  }} finally {{
    if (timer !== null) clearTimeout(timer);
  }}
}}

function extractPaperFilesFromIndexText(jsText) {{
  const found = ['/papers/index.js'];
  const seen = new Set(found);
  if (typeof jsText === 'string' && jsText) {{
    const addPath = (raw) => {{
      const clean = String(raw || '').trim().replace(/^\\.?\\/+/, '');
      if (!clean) return;
      const p = clean.startsWith('papers/') ? ('/' + clean) : ('/papers/' + clean);
      if (AUDIO_PATH_RE.test(p) || !PAPER_JS_RE.test(p) || seen.has(p)) return;
      seen.add(p);
      found.push(p);
    }};
    const scriptRe = /scriptFile\\s*:\\s*["']([^"']+\\.js)["']/gi;
    let m;
    while ((m = scriptRe.exec(jsText)) !== null) addPath(m[1]);
    const camRe = /(?:\\/?papers\\/)?(cam[a-z0-9_-]+\\.js)\\b/gi;
    while ((m = camRe.exec(jsText)) !== null) addPath(m[1]);
  }}
  return found;
}}

async function handleNavigationNetworkFirst(request, event) {{
  const appCache = await caches.open(APP_CACHE);
  const url = new URL(request.url);
  const pathname = url.pathname || '/';
  const cacheKey = (pathname === '/' ? ENTRY_PATH : pathname);
  const cached = (await appCache.match(cacheKey, {{ ignoreVary: true }}))
    || (cacheKey !== ENTRY_PATH ? (await appCache.match(ENTRY_PATH, {{ ignoreVary: true }})) : null)
    || (await appCache.match('/', {{ ignoreVary: true }}));

  // Cache-empty branch: never apply a 2.5s abort/timeout; await pure fetch(request) directly (iOS WebKit safe).
  if (!cached) {{
    try {{
      const netRes = await fetch(request);
      if (isDirectPassThroughNavResponse(netRes)) {{
        return netRes;
      }}
      if (netRes && netRes.status === 200) {{
        if (isHtmlResponse(netRes)) {{
          await storeNavigationHtml(appCache, cacheKey, netRes);
        }}
        return netRes;
      }}
      if (netRes && netRes.ok) {{
        return netRes;
      }}
      const statusLabel = netRes ? ('HTTP ' + netRes.status + (netRes.statusText ? (' ' + netRes.statusText) : '')) : '无响应';
      return buildNavRecoveryHtmlResponse('服务器返回异常状态：' + statusLabel);
    }} catch (err) {{
      const msg = (err && err.message) ? String(err.message) : String(err || '网络请求失败');
      return buildNavRecoveryHtmlResponse('网络连接失败：' + msg);
    }}
  }}

  // Cache-present branch (Stale-While-Revalidate + conditional ETag 304): return cached HTML in 0ms
  // while refreshing APP_CACHE in background via event.waitUntil(...) (never passing 2nd arg to navigate Request).
  const cachedEtag = getResponseEtag(cached);
  const revalidatePromise = (cachedEtag
    ? fetch(cacheKey, {{ cache: 'no-cache', credentials: 'same-origin', headers: {{ 'If-None-Match': cachedEtag }} }})
    : fetch(request)
  )
    .then(async (netRes) => {{
      if (!netRes || netRes.status === 304 || isDirectPassThroughNavResponse(netRes)) {{
        return null;
      }}
      if (netRes.status === 200 && isHtmlResponse(netRes)) {{
        await storeNavigationHtml(appCache, cacheKey, netRes);
      }}
      return netRes;
    }})
    .catch(() => null);
  if (event && typeof event.waitUntil === 'function') {{
    event.waitUntil(revalidatePromise);
  }}
  return cached;
}}

async function handleDictCacheFirst(request, pathname, event) {{
  const dictCache = await caches.open(DICT_CACHE);
  const cached = (await dictCache.match(pathname, {{ ignoreVary: true }}))
    || (await dictCache.match(request, {{ ignoreVary: true }}));
  const cachedEtag = getResponseEtag(cached);
  const fetchOpts = cachedEtag
    ? {{ cache: 'no-cache', credentials: 'same-origin', headers: {{ 'If-None-Match': cachedEtag }} }}
    : {{ cache: 'no-cache', credentials: 'same-origin' }};
  const bgFetch = fetchWithTimeout(pathname, DICT_TIMEOUT_MS, fetchOpts)
    .then((res) => {{
      if (res && res.status === 304) return null;
      if (res && res.status === 200) dictCache.put(pathname, res.clone()).catch(() => null);
      return res;
    }})
    .catch(() => null);
  if (cached) {{
    if (event && typeof event.waitUntil === 'function') {{
      event.waitUntil(bgFetch);
    }}
    return cached;
  }}
  const netRes = await bgFetch;
  if (netRes && netRes.status !== 304) return netRes;
  return new Response('', {{ status: 503 }});
}}

async function handlePaperNetworkFirst(request, pathname, event) {{
  // Cache-first SWR with conditional ETag 304 (eliminates 2.5s offline stall).
  const papersCache = await caches.open(PAPERS_CACHE);
  let cached = (await papersCache.match(pathname, {{ ignoreVary: true }}))
    || (await papersCache.match(request, {{ ignoreVary: true }}));
  if (!cached) {{
    const appCache = await caches.open(APP_CACHE);
    cached = (await appCache.match(pathname, {{ ignoreVary: true }}))
      || (await appCache.match(request, {{ ignoreVary: true }}));
  }}
  const cachedEtag = getResponseEtag(cached);
  const fetchOpts = cachedEtag
    ? {{ cache: 'no-cache', credentials: 'same-origin', headers: {{ 'If-None-Match': cachedEtag }} }}
    : {{ cache: 'no-cache', credentials: 'same-origin' }};
  const bgFetch = fetchWithTimeout(pathname, DICT_TIMEOUT_MS, fetchOpts)
    .then((res) => {{
      if (res && res.status === 304) return null;
      if (res && res.status === 200) papersCache.put(pathname, res.clone()).catch(() => null);
      return res;
    }})
    .catch(() => null);
  if (cached) {{
    if (event && typeof event.waitUntil === 'function') {{
      event.waitUntil(bgFetch);
    }}
    return cached;
  }}
  const netRes = await bgFetch;
  if (netRes && netRes.status !== 304) return netRes;
  return new Response('', {{ status: 503 }});
}}

async function buildRangeResponseFromFull(fullRes, rangeHeader) {{
  const buf = await fullRes.clone().arrayBuffer();
  const total = buf.byteLength;
  const contentType = fullRes.headers.get('Content-Type') || 'audio/mpeg';
  const m = /^bytes=(\\d*)-(\\d*)$/i.exec(String(rangeHeader || '').trim());
  if (!m) return fullRes;
  let start = 0;
  let end = total - 1;
  if (m[1] === '' && m[2] !== '') {{
    const suffix = Math.min(total, parseInt(m[2], 10) || 0);
    start = Math.max(0, total - suffix);
  }} else {{
    start = parseInt(m[1], 10) || 0;
    end = m[2] !== '' ? Math.min(total - 1, parseInt(m[2], 10) || 0) : (total - 1);
  }}
  if (total === 0 || start >= total || start > end) {{
    return new Response('', {{
      status: 416,
      headers: {{
        'Content-Range': 'bytes */' + total,
        'Accept-Ranges': 'bytes'
      }}
    }});
  }}
  const sliced = buf.slice(start, end + 1);
  return new Response(sliced, {{
    status: 206,
    statusText: 'Partial Content',
    headers: {{
      'Content-Type': contentType,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes'
    }}
  }});
}}

async function handleAudioPackClip(req, p, event) {{
  const audioCache = await caches.open(AUDIO_PACK_CACHE);
  const rangeHdr = req.headers && req.headers.get('range');
  const cached = await audioCache.match(p, {{ ignoreVary: true }});
  if (cached) {{
    if (p === '/audio/manifest.js') {{
      const cachedEtag = getResponseEtag(cached);
      const fetchOpts = cachedEtag
        ? {{ cache: 'no-cache', credentials: 'same-origin', headers: {{ 'If-None-Match': cachedEtag }} }}
        : {{ cache: 'no-cache', credentials: 'same-origin' }};
      const bg = fetchWithTimeout(p, DICT_TIMEOUT_MS, fetchOpts).then((res) => {{
        if (res && res.status === 304) return null;
        if (res && res.status === 200) audioCache.put(p, res.clone()).catch(() => null);
        return res;
      }}).catch(() => null);
      if (event && typeof event.waitUntil === 'function') {{
        event.waitUntil(bg);
      }}
      return cached;
    }}
    return rangeHdr ? buildRangeResponseFromFull(cached, rangeHdr) : cached;
  }}
  // Always fetch full 200 clip (Cache API rejects 206) then slice 206 for iOS Safari Range probes
  const fullReq = (p === '/audio/manifest.js')
    ? new Request(p, {{ method: 'GET', credentials: 'same-origin', cache: 'no-cache' }})
    : new Request(p, {{ method: 'GET', credentials: 'same-origin' }});
  const netRes = await fetchWithTimeout(fullReq, 6000).catch(() => null);
  if (netRes && netRes.ok && netRes.status === 200) {{
    audioCache.put(p, netRes.clone()).catch(() => null);
    return (rangeHdr && p !== '/audio/manifest.js') ? buildRangeResponseFromFull(netRes, rangeHdr) : netRes;
  }}
  return new Response('', {{ status: 503 }});
}}

self.addEventListener('fetch', (event) => {{
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const p = url.pathname;
  // Never intercept QR pairing/auth redirects or pairing routes (critical for iOS Safari 302 Set-Cookie)
  if (url.searchParams.has('token') || p === '/api/pair' || p.startsWith('/pair')) return;
  // Never cache REST sync API or large Cambridge exam audio streams under /papers/
  if (p.startsWith('/api/')) return;
  if (AUDIO_PATH_RE.test(p)) return;

  // Handle small offline vocab audio pack clips BEFORE generic Range bypass (critical for iOS Safari 206 probes!)
  if (AUDIO_PACK_CLIP_RE.test(p)) {{
    event.respondWith(handleAudioPackClip(req, p, event));
    return;
  }}

  if (req.headers && req.headers.has('range')) return;

  if (req.mode === 'navigate' || p === '/' || p === ENTRY_PATH) {{
    event.respondWith(handleNavigationNetworkFirst(req, event));
    return;
  }}

  if (p.startsWith('/dict/') && p.endsWith('.js')) {{
    event.respondWith(handleDictCacheFirst(req, p, event));
    return;
  }}

  if (p.startsWith('/papers/') && p.endsWith('.js')) {{
    event.respondWith(handlePaperNetworkFirst(req, p, event));
    return;
  }}

  if (p === '/manifest.webmanifest' || p === '/icon.svg' || p === '/icon-180.png') {{
    event.respondWith((async () => {{
      const appCache = await caches.open(APP_CACHE);
      const cached = await appCache.match(p, {{ ignoreVary: true }});
      const bg = fetchWithTimeout(p, DICT_TIMEOUT_MS, buildConditionalFetchInit(cached)).then((res) => {{
        if (res && res.status === 304) return null;
        if (res && res.status === 200) appCache.put(p, res.clone()).catch(() => null);
        return res;
      }}).catch(() => null);
      if (cached) {{
        event.waitUntil(bg);
        return cached;
      }}
      const net = await bg;
      return (net && net.status !== 304) ? net : new Response('', {{ status: 503 }});
    }})());
  }}
}});

async function notifyClients(event, msg) {{
  if (event && event.ports && event.ports[0]) {{
    try {{ event.ports[0].postMessage(msg); }} catch (_e) {{}}
  }}
  const sent = new Set();
  if (event && event.source && typeof event.source.postMessage === 'function') {{
    try {{
      event.source.postMessage(msg);
      if (event.source.id) sent.add(event.source.id);
    }} catch (_e) {{}}
  }}
  try {{
    const all = await self.clients.matchAll({{ includeUncontrolled: true, type: 'window' }});
    for (const c of all) {{
      if (c.id && sent.has(c.id)) continue;
      try {{ c.postMessage(msg); }} catch (_e) {{}}
    }}
  }} catch (_e) {{}}
}}

async function countActualDictCached(dictCache) {{
  try {{
    const keys = await dictCache.keys();
    const hit = new Set();
    for (const req of keys) {{
      try {{
        const p = new URL(req.url, self.location.origin).pathname;
        if (DICT_FILE_SET.has(p)) hit.add(p);
      }} catch (_e) {{}}
    }}
    return hit.size;
  }} catch (_e) {{
    return 0;
  }}
}}

async function countActualPapersCached(papersCache, expectedSet) {{
  try {{
    const keys = await papersCache.keys();
    const hit = new Set();
    for (const req of keys) {{
      try {{
        const p = new URL(req.url, self.location.origin).pathname;
        if (expectedSet ? expectedSet.has(p) : (!AUDIO_PATH_RE.test(p) && PAPER_JS_RE.test(p))) {{
          hit.add(p);
        }}
      }} catch (_e) {{}}
    }}
    return hit.size;
  }} catch (_e) {{
    return 0;
  }}
}}

async function handleCacheAllDict(event, opts) {{
  const silent = Boolean(opts && opts.silent === true);
  const dictCache = await caches.open(DICT_CACHE);
  const total = DICT_FILES.length;
  let nextIdx = 0;
  let done = 0;
  let cached = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;

  async function worker() {{
    while (nextIdx < total) {{
      const path = DICT_FILES[nextIdx++];
      let existing = null;
      try {{
        existing = await dictCache.match(path, {{ ignoreVary: true }});
      }} catch (_e) {{}}
      try {{
        const fetchOpts = buildConditionalFetchInit(existing);
        const res = await fetchWithTimeout(path, SYNC_TIMEOUT_MS, fetchOpts);
        if (res && res.status === 304) {{
          if (existing) {{
            unchanged += 1;
            cached += 1;
          }} else {{
            failed += 1;
          }}
        }} else if (res && res.status === 200) {{
          await dictCache.put(path, res.clone());
          updated += 1;
          cached += 1;
        }} else {{
          failed += 1;
          if (existing) cached += 1;
        }}
      }} catch (_e) {{
        failed += 1;
        if (existing) cached += 1;
      }}
      done += 1;
      if (!silent) {{
        await notifyClients(event, {{
          type: 'DICT_CACHE_PROGRESS',
          done,
          cached,
          updated,
          unchanged,
          failed,
          total,
          silent
        }});
      }}
    }}
  }}

  const workers = [];
  const concurrency = Math.min(4, total);
  for (let i = 0; i < concurrency; i++) workers.push(worker());
  await Promise.all(workers);

  const actualCachedCount = await countActualDictCached(dictCache);
  await notifyClients(event, {{
    type: 'DICT_CACHE_DONE',
    cached: actualCachedCount,
    actualCachedCount,
    updated,
    unchanged,
    failed,
    total,
    silent,
    dictFingerprint: DICT_FINGERPRINT,
    papersFingerprint: PAPERS_FINGERPRINT
  }});
}}

async function handleCacheAllPapers(event, opts) {{
  const silent = Boolean(opts && opts.silent === true);
  const papersCache = await caches.open(PAPERS_CACHE);
  let paperFiles = [];
  let done = 0;
  let cached = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;
  let existingIdx = null;
  try {{
    existingIdx = await papersCache.match('/papers/index.js', {{ ignoreVary: true }});
  }} catch (_e) {{}}
  try {{
    const idxRes = await fetchWithTimeout('/papers/index.js', SYNC_TIMEOUT_MS, buildConditionalFetchInit(existingIdx));
    if (idxRes && idxRes.status === 304 && existingIdx) {{
      const text = await existingIdx.clone().text();
      paperFiles = extractPaperFilesFromIndexText(text);
      unchanged += 1;
      cached += 1;
      done += 1;
    }} else if (idxRes && idxRes.status === 200) {{
      const text = await idxRes.clone().text();
      await papersCache.put('/papers/index.js', idxRes.clone());
      paperFiles = extractPaperFilesFromIndexText(text);
      updated += 1;
      cached += 1;
      done += 1;
    }} else {{
      failed += 1;
      done += 1;
      if (existingIdx) {{
        cached += 1;
        try {{
          paperFiles = extractPaperFilesFromIndexText(await existingIdx.clone().text());
        }} catch (_e) {{}}
      }}
    }}
  }} catch (_e) {{
    failed += 1;
    done += 1;
    if (existingIdx) {{
      cached += 1;
      try {{
        paperFiles = extractPaperFilesFromIndexText(await existingIdx.clone().text());
      }} catch (_e) {{}}
    }}
  }}

  if (paperFiles.length <= 1) {{
    const fallback = DEFAULT_PAPER_FILES.length > 0
      ? DEFAULT_PAPER_FILES.slice()
      : ['/papers/index.js', '/papers/cam17.js', '/papers/cam18.js', '/papers/cam19.js', '/papers/cam20.js', '/papers/cam21.js'];
    const merged = [];
    const seen = new Set();
    for (const p of ['/papers/index.js', ...paperFiles, ...fallback]) {{
      if (!AUDIO_PATH_RE.test(p) && PAPER_JS_RE.test(p) && !seen.has(p)) {{
        seen.add(p);
        merged.push(p);
      }}
    }}
    paperFiles = merged;
  }}

  const total = paperFiles.length;
  const remaining = paperFiles.filter((p) => p !== '/papers/index.js');

  if (!silent && total > 0) {{
    await notifyClients(event, {{
      type: 'PAPERS_CACHE_PROGRESS',
      done,
      cached,
      updated,
      unchanged,
      failed,
      total,
      silent
    }});
  }}

  let nextIdx = 0;
  async function worker() {{
    while (nextIdx < remaining.length) {{
      const path = remaining[nextIdx++];
      if (AUDIO_PATH_RE.test(path) || !path.endsWith('.js')) continue;
      let existing = null;
      try {{
        existing = await papersCache.match(path, {{ ignoreVary: true }});
      }} catch (_e) {{}}
      try {{
        const fetchOpts = buildConditionalFetchInit(existing);
        const res = await fetchWithTimeout(path, SYNC_TIMEOUT_MS, fetchOpts);
        if (res && res.status === 304) {{
          if (existing) {{
            unchanged += 1;
            cached += 1;
          }} else {{
            failed += 1;
          }}
        }} else if (res && res.status === 200) {{
          await papersCache.put(path, res.clone());
          updated += 1;
          cached += 1;
        }} else {{
          failed += 1;
          if (existing) cached += 1;
        }}
      }} catch (_e) {{
        failed += 1;
        if (existing) cached += 1;
      }}
      done += 1;
      if (!silent) {{
        await notifyClients(event, {{
          type: 'PAPERS_CACHE_PROGRESS',
          done,
          cached,
          updated,
          unchanged,
          failed,
          total,
          silent
        }});
      }}
    }}
  }}

  const workers = [];
  const concurrency = Math.min(3, Math.max(1, remaining.length));
  if (remaining.length > 0) {{
    for (let i = 0; i < concurrency; i++) workers.push(worker());
    await Promise.all(workers);
  }}

  const paperFileSet = new Set(paperFiles);
  const actualCachedCount = await countActualPapersCached(papersCache, paperFileSet);
  await notifyClients(event, {{
    type: 'PAPERS_CACHE_DONE',
    cached: actualCachedCount,
    actualCachedCount,
    updated,
    unchanged,
    failed,
    total,
    silent,
    dictFingerprint: DICT_FINGERPRINT,
    papersFingerprint: PAPERS_FINGERPRINT
  }});
}}

async function handleRefreshAppCache(event) {{
  let ok = false;
  let updated = false;
  let unchanged = false;
  try {{
    const appCache = await caches.open(APP_CACHE);
    const existingEntry = await appCache.match(ENTRY_PATH, {{ ignoreVary: true }});
    const existing = existingEntry || (await appCache.match('/', {{ ignoreVary: true }}));
    const res = await fetchWithTimeout(ENTRY_PATH, SYNC_TIMEOUT_MS, buildConditionalFetchInit(existing));
    if (res && res.status === 304 && existing) {{
      if (!existingEntry) {{
        try {{ await appCache.put(ENTRY_PATH, existing.clone()); }} catch (_e) {{}}
      }}
      ok = true;
      updated = false;
      unchanged = true;
    }} else if (res && res.status === 200 && isHtmlResponse(res)) {{
      await appCache.put(ENTRY_PATH, res.clone());
      ok = true;
      updated = true;
      unchanged = false;
    }}
  }} catch (_e) {{
    ok = false;
  }}
  await notifyClients(event, {{
    type: 'APP_CACHE_REFRESHED',
    ok,
    updated,
    unchanged,
    appFingerprint: APP_FINGERPRINT,
    appCodeHash: APP_CODE_HASH
  }});
}}

async function handleCacheAudioUrls(event, rawUrls) {{
  const audioCache = await caches.open(AUDIO_PACK_CACHE);
  try {{
    const existingMf = await audioCache.match('/audio/manifest.js', {{ ignoreVary: true }});
    const mfRes = await fetchWithTimeout('/audio/manifest.js', SYNC_TIMEOUT_MS, buildConditionalFetchInit(existingMf));
    if (mfRes && mfRes.status === 200) await audioCache.put('/audio/manifest.js', mfRes.clone());
  }} catch (_e) {{}}

  const seen = new Set();
  const urls = [];
  if (Array.isArray(rawUrls)) {{
    for (const raw of rawUrls) {{
      const clean = String(raw || '').trim();
      const norm = clean.startsWith('/') ? clean : ('/' + clean.replace(/^\\.?\\/+/, ''));
      if (AUDIO_PACK_CLIP_RE.test(norm) && norm !== '/audio/manifest.js' && !seen.has(norm)) {{
        seen.add(norm);
        urls.push(norm);
      }}
    }}
  }}
  const total = urls.length;
  if (total === 0) {{
    await notifyClients(event, {{ type: 'AUDIO_CACHE_DONE', cached: 0, total: 0, failed: 0, totalInCache: 0 }});
    return;
  }}

  let nextIdx = 0;
  let done = 0;
  let cached = 0;
  let failed = 0;
  let sincePost = 0;

  async function worker() {{
    while (nextIdx < total) {{
      const path = urls[nextIdx++];
      try {{
        const existing = await audioCache.match(path, {{ ignoreVary: true }});
        if (existing) {{
          cached += 1;
        }} else {{
          const res = await fetchWithTimeout(new Request(path, {{ method: 'GET', credentials: 'same-origin' }}), 6000);
          if (res && res.ok && res.status === 200) {{
            await audioCache.put(path, res.clone());
            cached += 1;
          }} else {{
            failed += 1;
          }}
        }}
      }} catch (_e) {{
        failed += 1;
      }}
      done += 1;
      sincePost += 1;
      if (sincePost >= 25 || done === total) {{
        sincePost = 0;
        await notifyClients(event, {{ type: 'AUDIO_CACHE_PROGRESS', done, total, cached }});
      }}
    }}
  }}

  const workers = [];
  const concurrency = Math.min(6, total);
  for (let i = 0; i < concurrency; i++) workers.push(worker());
  await Promise.all(workers);

  let totalInCache = cached;
  try {{
    const keys = await audioCache.keys();
    let cnt = 0;
    for (const k of keys) {{
      const kp = new URL(k.url, self.location.origin).pathname;
      if (AUDIO_PACK_CLIP_RE.test(kp) && kp !== '/audio/manifest.js') cnt += 1;
    }}
    totalInCache = cnt;
  }} catch (_e) {{}}
  await notifyClients(event, {{ type: 'AUDIO_CACHE_DONE', cached, total, failed, totalInCache }});
}}

async function handleGetCacheStatus(event, msg) {{
  let appCached = false;
  let dictCachedCount = 0;
  let papersCachedCount = 0;
  let papersTotal = DEFAULT_PAPER_FILES.length;
  let audioCachedCount = 0;
  let stageAudioCachedCount = 0;

  const stageUrls = [];
  const stageUrlSeen = new Set();
  const rawStageUrls = (msg && Array.isArray(msg.stageAudioUrls)) ? msg.stageAudioUrls : [];
  for (const raw of rawStageUrls) {{
    const clean = String(raw || '').trim();
    if (!clean) continue;
    let norm = clean;
    try {{
      norm = new URL(clean, self.location.origin).pathname;
    }} catch (_e) {{
      norm = clean.startsWith('/') ? clean : ('/' + clean.replace(/^\\.?\\/+/, ''));
    }}
    if (norm && norm.startsWith('/audio/') && norm !== '/audio/manifest.js' && !stageUrlSeen.has(norm)) {{
      stageUrlSeen.add(norm);
      stageUrls.push(norm);
    }}
  }}

  try {{
    const appCache = await caches.open(APP_CACHE);
    appCached = Boolean(
      (await appCache.match(ENTRY_PATH, {{ ignoreVary: true }}))
      || (await appCache.match('/', {{ ignoreVary: true }}))
    );
  }} catch (_e) {{}}
  try {{
    const dictCache = await caches.open(DICT_CACHE);
    dictCachedCount = await countActualDictCached(dictCache);
  }} catch (_e) {{}}
  try {{
    const papersCache = await caches.open(PAPERS_CACHE);
    papersCachedCount = await countActualPapersCached(papersCache, null);
    const idxCached = await papersCache.match('/papers/index.js', {{ ignoreVary: true }});
    if (idxCached) {{
      const txt = await idxCached.clone().text();
      const parsed = extractPaperFilesFromIndexText(txt);
      if (parsed.length > 0) papersTotal = Math.max(parsed.length, papersCachedCount);
    }} else if (papersCachedCount > papersTotal) {{
      papersTotal = papersCachedCount;
    }}
  }} catch (_e) {{}}
  try {{
    const audioCache = await caches.open(AUDIO_PACK_CACHE);
    const keys = await audioCache.keys();
    const aHit = new Set();
    const aAllPaths = new Set();
    for (const req of keys) {{
      try {{
        const p = new URL(req.url, self.location.origin).pathname;
        if (p) aAllPaths.add(p);
        if (AUDIO_PACK_CLIP_RE.test(p) && p !== '/audio/manifest.js') aHit.add(p);
      }} catch (_e) {{}}
    }}
    audioCachedCount = aHit.size;
    if (stageUrls.length > 0) {{
      let stageHits = 0;
      for (const sp of stageUrls) {{
        if (aAllPaths.has(sp)) stageHits += 1;
      }}
      stageAudioCachedCount = stageHits;
    }}
  }} catch (_e) {{}}
  await notifyClients(event, {{
    type: 'CACHE_STATUS',
    appCached,
    dictCachedCount,
    dictCached: dictCachedCount,
    dictTotal: DICT_FILES.length,
    papersCachedCount,
    papersCached: papersCachedCount,
    papersTotal,
    audioCachedCount,
    audioCached: audioCachedCount,
    stageAudioCachedCount,
    stageAudioTotal: stageUrls.length,
    dictFingerprint: DICT_FINGERPRINT,
    papersFingerprint: PAPERS_FINGERPRINT,
    appFingerprint: APP_FINGERPRINT,
    appCodeHash: APP_CODE_HASH,
    swSchemaVersion: SW_SCHEMA_VERSION
  }});
}}

function handleGetSwVersion(event) {{
  const payload = {{
    type: 'SW_VERSION_INFO',
    appCodeHash: APP_CODE_HASH,
    appFingerprint: APP_FINGERPRINT,
    swSchemaVersion: SW_SCHEMA_VERSION
  }};
  if (event && event.ports && event.ports[0] && typeof event.ports[0].postMessage === 'function') {{
    try {{
      event.ports[0].postMessage(payload);
      return Promise.resolve();
    }} catch (_e) {{}}
  }}
  return notifyClients(event, payload);
}}

self.addEventListener('message', (event) => {{
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'CACHE_ALL_DICT') {{
    event.waitUntil(handleCacheAllDict(event, data));
  }} else if (data.type === 'CACHE_ALL_PAPERS') {{
    event.waitUntil(handleCacheAllPapers(event, data));
  }} else if (data.type === 'CACHE_AUDIO_URLS') {{
    event.waitUntil(handleCacheAudioUrls(event, data.urls || []));
  }} else if (data.type === 'REFRESH_APP_CACHE') {{
    event.waitUntil(handleRefreshAppCache(event));
  }} else if (data.type === 'GET_CACHE_STATUS') {{
    event.waitUntil(handleGetCacheStatus(event, data));
  }} else if (data.type === 'GET_SW_VERSION') {{
    const p = handleGetSwVersion(event);
    if (typeof event.waitUntil === 'function') event.waitUntil(p);
  }}
}});
"""
    return js.encode("utf-8")


# =============================================================================
# Companion HTTP Root CA Install Guide Server (--lan --https) & LAN Pair Gate
# =============================================================================


def build_ca_install_html(cfg: FolioServerConfig) -> bytes:
    """Render clean, zero-external-URL Chinese iPhone/iPad Root CA onboarding page (NEVER exposes pair code)."""
    lan_lock = getattr(cfg, "_lan_lock", None)
    if lan_lock is not None:
        with lan_lock:
            primary_url = cfg.lan_url or cfg.local_url
            fallback_ip_url = cfg.lan_ip_url or ""
            mdns_or_ip = cfg.mdns_host or cfg.lan_ip
    else:
        primary_url = cfg.lan_url or cfg.local_url
        fallback_ip_url = cfg.lan_ip_url or ""
        mdns_or_ip = cfg.mdns_host or cfg.lan_ip

    esc_primary = html.escape(primary_url, quote=True)
    esc_host = html.escape(mdns_or_ip)
    esc_fallback = html.escape(fallback_ip_url, quote=True)
    fallback_block = (
        f'<p class="fallback">若当前网络屏蔽 <code>.local</code> 域名，也可点此备选 IP 入口：'
        f'<a href="{esc_fallback}">{html.escape(fallback_ip_url)}</a></p>'
        if fallback_ip_url and fallback_ip_url != primary_url
        else ""
    )

    page = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>IELTS Folio · 首次安全证书安装向导</title>
<style>
  :root {{ --bg:#f6f8f5; --card:#ffffff; --ink:#1d2b22; --muted:#5a6b60; --accent:#2f6f4e; --accent-d:#22543a; --border:#dce5de; --warm:#b45309; --warm-bg:#fffbeb; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; padding:20px 16px 40px; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",sans-serif; background:var(--bg); color:var(--ink); line-height:1.6; }}
  .wrap {{ max-width:520px; margin:0 auto; }}
  .hero {{ background:linear-gradient(135deg,#2f6f4e,#215038); color:#fff; border-radius:20px; padding:22px 20px; margin-bottom:16px; box-shadow:0 8px 24px rgba(33,80,56,.16); }}
  .hero h1 {{ margin:0 0 6px; font-size:21px; font-weight:700; }}
  .hero p {{ margin:0; font-size:13.5px; opacity:.92; }}
  .card {{ background:var(--card); border:1px solid var(--border); border-radius:16px; padding:16px 18px; margin-bottom:12px; }}
  .step-hd {{ display:flex; align-items:center; gap:10px; font-weight:700; font-size:15.5px; margin-bottom:6px; }}
  .num {{ width:26px; height:26px; border-radius:50%; background:var(--accent); color:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:13px; flex-shrink:0; }}
  .desc {{ margin:0; font-size:14px; color:var(--muted); }}
  .btn {{ display:block; width:100%; text-align:center; text-decoration:none; border-radius:12px; padding:13px 16px; font-size:15.5px; font-weight:700; margin-top:12px; }}
  .btn-primary {{ background:var(--accent); color:#fff; }}
  .btn-primary:active {{ background:var(--accent-d); }}
  .btn-enter {{ background:#1d4ed8; color:#fff; }}
  .tip {{ background:var(--warm-bg); border:1px solid #fde68a; color:#78350f; border-radius:12px; padding:12px 14px; font-size:13px; margin-top:14px; }}
  .fallback {{ font-size:12.5px; color:var(--muted); margin:10px 0 0; word-break:break-all; }}
  .fallback a {{ color:var(--accent); }}
  code {{ background:#eef3ef; padding:1px 5px; border-radius:5px; font-size:12.5px; color:#1f4933; }}
</style>
</head>
<body>
<div class="wrap">
  <div class="hero">
    <h1>🔐 IELTS Folio 本地 HTTPS 证书向导</h1>
    <p>仅首次安装 1 次私有根证书，即可解锁 iPhone / iPad 断网秒开（PWA）与口语录音，切换家庭 Wi-Fi 或手机热点永久免重装。</p>
  </div>

  <div class="card">
    <div class="step-hd"><span class="num">1</span>下载私有根证书</div>
    <p class="desc">点击下方按钮，Safari 弹窗提示下载配置描述文件时选择「允许」。</p>
    <a class="btn btn-primary" href="/ca.crt">📥 下载根证书 (ielts-folio-ca.crt)</a>
  </div>

  <div class="card">
    <div class="step-hd"><span class="num">2</span>在系统设置中安装描述文件</div>
    <p class="desc">打开 iPhone / iPad <strong>设置 → 通用 → VPN 与设备管理</strong>，点击已下载的 <code>IELTS Folio Local Root CA</code>，点右上角「安装」。</p>
  </div>

  <div class="card">
    <div class="step-hd"><span class="num">3</span>开启根证书完全信任（关键一步）</div>
    <p class="desc">打开 <strong>设置 → 通用 → 关于本机 → 证书信任设置</strong>，将 <code>IELTS Folio Local Root CA</code> 的完全信任开关打开。</p>
  </div>

  <div class="card">
    <div class="step-hd"><span class="num">4</span>进入 HTTPS 安全学习空间</div>
    <p class="desc">完成信任后点击下方按钮访问 <code>{esc_host}</code>，按页面提示输入电脑端显示的 6 位配对码（或直接扫电脑端主二维码免输）即可进入：</p>
    <a class="btn btn-enter" href="{esc_primary}">🚀 进入 IELTS Folio HTTPS</a>
    {fallback_block}
  </div>

  <div class="tip">
    💡 <strong>推荐小技巧：</strong>进入后点 Safari 底部分享按钮 → <strong>添加到主屏幕</strong>，即可像原生 App 一样全屏打开；电脑关机或切飞行模式也能断网秒开背词，重连后自动双向合并进度。
  </div>
</div>
</body>
</html>
"""
    return page.encode("utf-8")


def build_lan_pair_gate_html(
    cfg: FolioServerConfig,
    *,
    error_msg: str = "",
    rate_limited: bool = False,
    retry_after: int = 0,
    next_path: str | None = None,
) -> bytes:
    """Render a zero-external-URL Chinese 6-digit pairing gate protecting personal HTML over LAN."""
    target_path = next_path if (next_path and next_path.startswith("/") and not next_path.startswith("//")) else f"/{cfg.entry_file}"
    esc_target = html.escape(target_path, quote=True)
    esc_err = html.escape(error_msg)
    if rate_limited:
        err_text = esc_err or f"输错次数过多，已暂时锁定（请 {max(1, int(retry_after))} 秒后再试）。"
    else:
        err_text = esc_err
    err_block = f'<div class="err" id="pair-err" role="alert">{err_text}</div>' if err_text else '<div class="err" id="pair-err" role="alert" style="display:none"></div>'
    disabled_attr = " disabled" if rate_limited else ""

    page = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>IELTS Folio · 局域网安全配对</title>
<style>
  :root {{ --bg:#f6f8f5; --card:#ffffff; --ink:#1d2b22; --muted:#5a6b60; --accent:#2f6f4e; --accent-d:#22543a; --border:#dce5de; --err-bg:#fef2f2; --err-bd:#fecaca; --err-ink:#991b1b; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:20px 16px; font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; }}
  .card {{ width:100%; max-width:420px; background:var(--card); border:1px solid var(--border); border-radius:20px; padding:26px 22px 24px; box-shadow:0 12px 32px rgba(33,80,56,.10); }}
  .badge {{ display:inline-flex; align-items:center; gap:6px; background:#eaf3ee; color:var(--accent); font-size:12.5px; font-weight:700; padding:4px 10px; border-radius:999px; margin-bottom:12px; }}
  h1 {{ margin:0 0 8px; font-size:21px; font-weight:700; }}
  .desc {{ margin:0 0 18px; font-size:14px; color:var(--muted); }}
  label {{ display:block; font-size:13px; font-weight:600; margin-bottom:8px; color:var(--ink); }}
  input {{ width:100%; font-size:22px; letter-spacing:4px; text-align:center; padding:12px 14px; border:1.5px solid var(--border); border-radius:12px; outline:none; background:#fbfdfb; color:var(--ink); font-family:ui-monospace,SFMono-Regular,Menlo,monospace; }}
  input:focus {{ border-color:var(--accent); background:#fff; box-shadow:0 0 0 3px rgba(47,111,78,.14); }}
  button {{ width:100%; margin-top:14px; border:none; border-radius:12px; padding:13px 16px; font-size:16px; font-weight:700; background:var(--accent); color:#fff; cursor:pointer; }}
  button:hover:not(:disabled) {{ background:var(--accent-d); }}
  button:disabled {{ opacity:.55; cursor:not-allowed; }}
  .err {{ margin-top:12px; background:var(--err-bg); border:1px solid var(--err-bd); color:var(--err-ink); border-radius:10px; padding:10px 12px; font-size:13.5px; }}
  .foot {{ margin-top:16px; font-size:12.5px; color:var(--muted); text-align:center; }}
</style>
</head>
<body>
<main class="card">
  <div class="badge">🔐 个人学习档案保护</div>
  <h1>请输入 6 位局域网配对码</h1>
  <p class="desc">为防止同网段陌生设备直接读取你的个人雅思笔记与词库，请输入电脑终端或同步弹窗中显示的 6 位配对码（验证一次后本设备自动保持登录）。</p>
  <form id="pair-form" method="GET" action="{esc_target}">
    <label for="pair-code-input">6 位配对码</label>
    <input id="pair-code-input" name="token" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="16" placeholder="例如 123456" autofocus required{disabled_attr}>
    <button id="pair-submit-btn" type="submit"{disabled_attr}>验证并进入 IELTS Folio</button>
    {err_block}
  </form>
  <p class="foot">💡 也可直接使用手机相机扫描电脑端主二维码免输直连。</p>
</main>
<script>
(function(){{
  var form = document.getElementById('pair-form');
  var inp = document.getElementById('pair-code-input');
  var btn = document.getElementById('pair-submit-btn');
  var errEl = document.getElementById('pair-err');
  var targetUrl = {json.dumps(target_path)};
  if (!form || !inp || typeof fetch !== 'function') return;
  form.addEventListener('submit', function(ev) {{
    ev.preventDefault();
    var code = (inp.value || '').trim();
    if (!code) {{
      errEl.textContent = '请输入配对码';
      errEl.style.display = 'block';
      return;
    }}
    btn.disabled = true;
    errEl.style.display = 'none';
    fetch('/api/pair', {{
      method: 'POST',
      headers: {{ 'Content-Type': 'application/json' }},
      body: JSON.stringify({{ token: code, next: targetUrl }})
    }}).then(function(res) {{
      return res.json().catch(function() {{ return {{ ok: false }}; }}).then(function(data) {{
        return {{ status: res.status, data: data }};
      }});
    }}).then(function(out) {{
      if (out.status === 200 && out.data && out.data.ok) {{
        window.location.replace((out.data.redirect || targetUrl));
        return;
      }}
      errEl.textContent = (out.data && out.data.error) ? out.data.error : (out.status === 429 ? '输错次数过多，请稍后再试' : '配对码不正确，请核对电脑端显示的 6 位配对码');
      errEl.style.display = 'block';
      if (out.status !== 429) {{
        btn.disabled = false;
        inp.focus();
        inp.select();
      }}
    }}).catch(function() {{
      errEl.textContent = '网络请求失败，请确认电脑端服务正在运行';
      errEl.style.display = 'block';
      btn.disabled = false;
    }});
  }});
}})();
</script>
</body>
</html>
"""
    return page.encode("utf-8")


class CaInstallRequestHandler(BaseHTTPRequestHandler):
    """Lightweight companion HTTP handler serving Root CA certificate and install wizard."""

    server_version = "IELTSFolioCAInstall/26.6"
    protocol_version = "HTTP/1.1"

    @property
    def cfg(self) -> FolioServerConfig:
        return self.server.folio_config  # type: ignore[attr-defined]

    def log_message(self, format: str, *args: object) -> None:
        return

    def _dispatch(self, head_only: bool) -> None:
        route = urllib.parse.urlsplit(self.path).path
        if route in ("/ca.crt", "/ielts-folio-ca.crt"):
            ca_path = self.cfg.ca_crt_path
            if ca_path is None or not ca_path.is_file():
                self.send_error(HTTPStatus.NOT_FOUND, "Root CA certificate not available")
                return
            body = ca_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/x-x509-ca-cert")
            self.send_header("Content-Disposition", 'attachment; filename="ielts-folio-ca.crt"')
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not head_only:
                try:
                    self.wfile.write(body)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
            return

        if route in ("/", "/install"):
            body = build_ca_install_html(self.cfg)
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not head_only:
                try:
                    self.wfile.write(body)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
            return

        if route == "/favicon.ico":
            self.send_response(HTTPStatus.NO_CONTENT)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch(head_only=False)

    def do_HEAD(self) -> None:  # noqa: N802
        self._dispatch(head_only=True)


_BENIGN_SOCKET_ERRNOS = {32, 54, 104, 10053, 10054}


def _is_benign_disconnect_exc(exc: BaseException | None) -> bool:
    if exc is None:
        return False
    if isinstance(
        exc,
        (
            ConnectionResetError,
            ConnectionAbortedError,
            BrokenPipeError,
            TimeoutError,
            socket.timeout,
            ssl.SSLError,
        ),
    ):
        return True
    if isinstance(exc, OSError) and getattr(exc, "errno", None) in _BENIGN_SOCKET_ERRNOS:
        return True
    return False


class CaInstallHTTPServer(ThreadingHTTPServer):
    """Companion plain-HTTP server for one-time Root CA download on iOS/iPadOS."""

    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, server_address: tuple[str, int], config: FolioServerConfig) -> None:
        self.folio_config = config
        super().__init__(server_address, CaInstallRequestHandler)

    def handle_error(self, request: Any, client_address: Any) -> None:
        _, exc, _ = sys.exc_info()
        if _is_benign_disconnect_exc(exc):
            return
        super().handle_error(request, client_address)


def is_loopback_ip(ip_str: str) -> bool:
    """Return True iff `ip_str` is a loopback address (127.0.0.0/8, ::1, or ::ffff:127.x.x.x)."""
    if not ip_str:
        return False
    raw = ip_str.split("%", 1)[0].strip()
    try:
        addr = ipaddress.ip_address(raw)
        if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
            return addr.ipv4_mapped.is_loopback
        return addr.is_loopback
    except ValueError:
        return raw in ("localhost", "127.0.0.1", "::1")


def generate_pair_code() -> str:
    """Generate a cryptographically secure 6-digit numeric pairing code."""
    return f"{secrets.randbelow(1_000_000):06d}"


def validate_pair_code(raw_code: str) -> str:
    """Validate `--pair-code` (4..16 ASCII alphanumeric chars) so QR payload stays safely <=134B."""
    cleaned = str(raw_code or "").strip()
    if not PAIR_CODE_RE.match(cleaned):
        raise ValueError(
            f"Invalid --pair-code {raw_code!r}: must be 4-16 ASCII letters/digits (e.g. 123456)"
        )
    return cleaned


def format_http_etag(raw_etag: str) -> str:
    s = str(raw_etag or "").strip()
    if not s:
        return ""
    if s.startswith('"') and s.endswith('"'):
        return s
    return f'"{s}"'


def _normalize_etag_token(token: str) -> str:
    t = token.strip()
    if t.startswith("W/") or t.startswith("w/"):
        t = t[2:].strip()
    if len(t) >= 2 and t[0] == '"' and t[-1] == '"':
        t = t[1:-1]
    return t


def etag_matches_if_none_match(if_none_match: str | None, current_etag: str) -> bool:
    if not if_none_match or not current_etag:
        return False
    target = _normalize_etag_token(current_etag)
    for part in if_none_match.split(","):
        p = part.strip()
        if not p:
            continue
        if p == "*":
            return True
        if _normalize_etag_token(p) == target:
            return True
    return False


# =============================================================================
# Sync-State Integration (uses scripts/sync_state.py V22 APIs with safe fallback)
# =============================================================================


def _compute_fallback_etag(obj: Any) -> str:
    blob = json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()[:16]


def _atomic_write_json(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    tmp_path = path.parent / f".{path.name}.{os.getpid()}.{threading.get_ident()}.tmp"
    with tmp_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    os.replace(tmp_path, path)


def _iso_cmp(a: str, b: str) -> int:
    fn = getattr(sync_state_mod, "_iso_compare", None) if sync_state_mod is not None else None
    if callable(fn):
        return int(fn(a, b))
    sa = str(a or "").strip()
    sb = str(b or "").strip()
    if not sa and not sb:
        return 0
    if sa and not sb:
        return 1
    if not sa and sb:
        return -1
    if sa > sb:
        return 1
    if sa < sb:
        return -1
    return 0


def _fallback_inspect_offline_html_stats(html_path: Path) -> dict[str, Any]:
    empty: dict[str, Any] = {
        "exists": False,
        "sizeBytes": 0,
        "srsCount": 0,
        "dailyDays": 0,
        "lastMeaningfulEditAt": "",
        "stateUpdatedAt": "",
    }
    if not html_path.is_file():
        return empty
    size_bytes = int(html_path.stat().st_size)
    return {**empty, "exists": True, "sizeBytes": size_bytes}


def call_inspect_offline_html_stats(html_path: Path, *, use_cache: bool = True) -> dict[str, Any]:
    fn = getattr(sync_state_mod, "inspect_offline_html_stats", None) if sync_state_mod is not None else None
    if callable(fn):
        return fn(html_path, use_cache=use_cache)
    return _fallback_inspect_offline_html_stats(html_path)


def _fallback_get_profile_state_snapshot(profile_dir: Path) -> dict[str, Any]:
    meta_path = profile_dir / "meta.json"
    meta_raw = json.loads(meta_path.read_text(encoding="utf-8"))
    meta = {k: v for k, v in meta_raw.items() if k != "modules"}
    custom_words: list[dict[str, Any]] = []
    notes_meta: list[dict[str, Any]] = []
    for mod in ("writing", "speaking", "listening", "reading"):
        mp = profile_dir / f"{mod}.json"
        if not mp.is_file():
            continue
        mdata = json.loads(mp.read_text(encoding="utf-8"))
        for pk in mdata.get("packs") or []:
            if isinstance(pk, dict) and str(pk.get("id") or "").endswith("-CUSTOM"):
                for it in pk.get("items") or []:
                    if isinstance(it, dict) and it.get("w"):
                        row = dict(it)
                        row["mod"] = mod
                        custom_words.append(row)
        for note in mdata.get("notes") or []:
            if isinstance(note, dict) and note.get("id"):
                notes_meta.append(
                    {
                        "id": note.get("id"),
                        "module": note.get("module") or mod,
                        "title": note.get("title") or "",
                        "date": note.get("date") or "",
                        "updatedAt": note.get("updatedAt") or note.get("date") or "",
                    }
                )
    snap_core = {"meta": meta, "customWords": custom_words, "notesMeta": notes_meta}
    etag = _compute_fallback_etag(snap_core)
    srs = meta.get("srs") if isinstance(meta.get("srs"), dict) else {}
    daily = meta.get("dailyLog") if isinstance(meta.get("dailyLog"), dict) else {}
    daily_days = sum(
        1
        for rec in daily.values()
        if isinstance(rec, dict)
        and (
            (isinstance(rec.get("done"), (int, float)) and not isinstance(rec.get("done"), bool) and rec["done"] > 0)
            or any(
                isinstance(rec.get(k), (int, float)) and not isinstance(rec.get(k), bool) and rec[k] > 0
                for k in ("examDone", "vocabDone", "notesReviewed", "examsCompleted")
            )
        )
    )
    return {
        "meta": meta,
        "customWords": custom_words,
        "notesMeta": notes_meta,
        "stateUpdatedAt": str(meta.get("stateUpdatedAt") or meta.get("lastUpdated") or ""),
        "lastMeaningfulEditAt": str(meta.get("lastMeaningfulEditAt") or ""),
        "srsCount": len(srs),
        "dailyDays": daily_days,
        "customWordCount": len(custom_words),
        "notebookId": str(meta.get("notebookId") or ""),
        "etag": etag,
    }


def _fallback_sync_meta_fast_path(profile_dir: Path, incoming_meta: dict[str, Any]) -> dict[str, Any]:
    meta_path = profile_dir / "meta.json"
    cur_meta = json.loads(meta_path.read_text(encoding="utf-8"))
    updated = dict(cur_meta)
    inc = incoming_meta if isinstance(incoming_meta, dict) else {}
    cur_ts = str(cur_meta.get("stateUpdatedAt") or cur_meta.get("lastUpdated") or "")
    inc_ts = str(inc.get("stateUpdatedAt") or inc.get("lastUpdated") or "")
    inc_is_newer = (not cur_ts or not inc_ts or inc_ts >= cur_ts)

    if sync_state_mod is not None:
        if isinstance(inc.get("srs"), dict) and hasattr(sync_state_mod, "_merge_srs"):
            updated["srs"] = sync_state_mod._merge_srs(cur_meta.get("srs") or {}, inc["srs"], inc_is_newer=inc_is_newer)
        if isinstance(inc.get("dailyLog"), dict) and hasattr(sync_state_mod, "_merge_daily_log"):
            updated["dailyLog"] = sync_state_mod._merge_daily_log(
                cur_meta.get("dailyLog") or {}, inc["dailyLog"], inc_is_newer=inc_is_newer
            )
        if isinstance(inc.get("studyPlan"), dict) and hasattr(sync_state_mod, "_merge_study_plan"):
            updated["studyPlan"] = sync_state_mod._merge_study_plan(
                cur_meta.get("studyPlan"), inc["studyPlan"], inc_is_newer=inc_is_newer
            )
        if isinstance(inc.get("mockHistory"), list) and hasattr(sync_state_mod, "_merge_mock_history"):
            updated["mockHistory"] = sync_state_mod._merge_mock_history(
                cur_meta.get("mockHistory"), inc["mockHistory"], inc_is_newer=inc_is_newer
            )
        if isinstance(inc.get("noteMemory"), dict) and hasattr(sync_state_mod, "_merge_note_memory"):
            updated["noteMemory"] = sync_state_mod._merge_note_memory(
                cur_meta.get("noteMemory") or {}, inc["noteMemory"], inc_is_newer=inc_is_newer
            )
        if isinstance(inc.get("kbMemory"), dict) and hasattr(sync_state_mod, "_merge_timestamped_map"):
            updated["kbMemory"] = sync_state_mod._merge_timestamped_map(
                cur_meta.get("kbMemory") or {}, inc["kbMemory"], inc_is_newer=inc_is_newer
            )
        if isinstance(inc.get("uiMemory"), dict) and hasattr(sync_state_mod, "_merge_ui_memory"):
            updated["uiMemory"] = sync_state_mod._merge_ui_memory(
                cur_meta.get("uiMemory") or {}, inc["uiMemory"], inc_is_newer=inc_is_newer
            )
    else:
        for k in ("srs", "dailyLog", "studyPlan", "mockHistory", "noteMemory", "kbMemory", "uiMemory"):
            if k in inc:
                updated[k] = inc[k]

    for k in ("todayStats", "masteredIds", "defaultTheme"):
        if k in inc and inc_is_newer:
            updated[k] = inc[k]

    updated["stateUpdatedAt"] = max(cur_ts, inc_ts, _utc_now_iso())
    changed = updated != cur_meta
    if changed:
        _atomic_write_json(meta_path, updated)
    snap = _fallback_get_profile_state_snapshot(profile_dir)
    return {
        "meta": snap["meta"],
        "stateUpdatedAt": snap["stateUpdatedAt"],
        "lastMeaningfulEditAt": snap["lastMeaningfulEditAt"],
        "srsCount": snap["srsCount"],
        "dailyDays": snap["dailyDays"],
        "customWordCount": snap["customWordCount"],
        "etag": snap["etag"],
        "changed": changed,
    }


def _fallback_sync_content_and_meta(profile_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    res = _fallback_sync_meta_fast_path(profile_dir, payload.get("meta") if isinstance(payload.get("meta"), dict) else {})
    changed_modules: list[str] = []
    # Basic customWords / notes / knowledge fallback if sync_state V22 has not landed yet
    for key_mod in ("writing", "speaking", "listening", "reading"):
        mod_path = profile_dir / f"{key_mod}.json"
        if not mod_path.is_file():
            continue
        mdata = json.loads(mod_path.read_text(encoding="utf-8"))
        mod_changed = False
        inc_notes = [n for n in (payload.get("notes") or []) if isinstance(n, dict) and n.get("module") == key_mod]
        if inc_notes:
            cur_notes = mdata.setdefault("notes", [])
            by_id = {n.get("id"): idx for idx, n in enumerate(cur_notes) if isinstance(n, dict) and n.get("id")}
            for n in inc_notes:
                nid = n.get("id")
                if not nid:
                    continue
                if nid in by_id:
                    if cur_notes[by_id[nid]] != n:
                        cur_notes[by_id[nid]] = n
                        mod_changed = True
                else:
                    cur_notes.append(n)
                    mod_changed = True
        if mod_changed:
            _atomic_write_json(mod_path, mdata)
            changed_modules.append(key_mod)
    snap = _fallback_get_profile_state_snapshot(profile_dir)
    return {
        "meta": snap["meta"],
        "stateUpdatedAt": snap["stateUpdatedAt"],
        "lastMeaningfulEditAt": snap["lastMeaningfulEditAt"],
        "srsCount": snap["srsCount"],
        "dailyDays": snap["dailyDays"],
        "customWordCount": snap["customWordCount"],
        "etag": snap["etag"],
        "changedModules": changed_modules,
        "changed": bool(res.get("changed") or changed_modules),
    }


def call_get_profile_state_snapshot(
    profile_dir: Path,
    *,
    include_content: bool = False,
    since: str | None = None,
    note_ids: set[str] | list[str] | None = None,
    kb_ids: set[str] | list[str] | None = None,
) -> dict[str, Any]:
    fn = getattr(sync_state_mod, "get_profile_state_snapshot", None) if sync_state_mod is not None else None
    if callable(fn):
        try:
            return fn(
                profile_dir,
                include_content=include_content,
                since=since,
                note_ids=note_ids,
                kb_ids=kb_ids,
            )
        except TypeError:
            return fn(profile_dir)
    return _fallback_get_profile_state_snapshot(profile_dir)


def call_sync_meta_fast_path(
    profile_dir: Path,
    incoming_meta: dict[str, Any],
    *,
    delta: bool = False,
) -> dict[str, Any]:
    fn = getattr(sync_state_mod, "sync_meta_fast_path", None) if sync_state_mod is not None else None
    if callable(fn):
        try:
            return fn(profile_dir, incoming_meta, delta=delta)
        except TypeError:
            return fn(profile_dir, incoming_meta)
    return _fallback_sync_meta_fast_path(profile_dir, incoming_meta)


def call_sync_content_and_meta(
    profile_dir: Path,
    payload: dict[str, Any],
    *,
    delta: bool = False,
) -> dict[str, Any]:
    fn = getattr(sync_state_mod, "sync_content_and_meta", None) if sync_state_mod is not None else None
    if callable(fn):
        try:
            return fn(profile_dir, payload, delta=delta)
        except TypeError:
            return fn(profile_dir, payload)
    return _fallback_sync_content_and_meta(profile_dir, payload)


# =============================================================================
# =============================================================================
# Optional Persistent Loopback Speech Assessment / ASR Worker Manager (Stdlib)
# =============================================================================


def resolve_default_asr_python() -> Path | None:
    """Resolve optional local speech-worker Python path (zero startup cost when absent).

    Priority:
      1. Env `FOLIO_SPEECH_PYTHON` (values 0/off/none/false/disabled explicitly disable).
      2. On Windows, auto-detect `W:\\conda\\envs\\folio-asr\\python.exe` if present.
      3. Otherwise None.
    """
    env_val = (os.environ.get("FOLIO_SPEECH_PYTHON") or "").strip()
    if env_val:
        if env_val.lower() in _DISABLE_ASR_SENTINELS:
            return None
        return Path(env_val).expanduser().resolve()
    if sys.platform == "win32" and DEFAULT_WIN_ASR_PYTHON.is_file():
        return DEFAULT_WIN_ASR_PYTHON
    return None


def resolve_default_asr_cache_dir(asr_python: Path | str | None = None) -> Path:
    """Resolve speech model cache directory.

    Priority:
      1. Env `FOLIO_SPEECH_CACHE_DIR` when set.
      2. Sibling `<Path(asr_python).resolve().parent>/models_cache` (or `<env>/models_cache` for POSIX `bin/python`)
         when that directory already exists (e.g. `W:\\conda\\envs\\folio-asr\\models_cache`).
      3. Fallback `<ROOT_DIR>/.cache/speech-models`.
    """
    env_val = (os.environ.get("FOLIO_SPEECH_CACHE_DIR") or "").strip()
    if env_val:
        return Path(env_val).expanduser().resolve()
    if asr_python is not None:
        raw_py = str(asr_python).strip()
        if raw_py and raw_py.lower() not in _DISABLE_ASR_SENTINELS:
            py_parent = Path(raw_py).expanduser().resolve().parent
            sibling_cache = py_parent / "models_cache"
            if sibling_cache.is_dir():
                return sibling_cache.resolve()
            if py_parent.name.lower() == "bin":
                env_root_cache = py_parent.parent / "models_cache"
                if env_root_cache.is_dir():
                    return env_root_cache.resolve()
    return DEFAULT_ASR_CACHE_DIR.resolve()


def _is_ascii_header_safe(val: str, max_len: int = 256) -> bool:
    if not val or len(val) > max_len:
        return False
    if "\r" in val or "\n" in val:
        return False
    try:
        val.encode("ascii")
        return True
    except UnicodeEncodeError:
        return False


class SpeechAssessWorkerManager:
    """Thread-safe, lazy-starting loopback HTTP manager for `scripts/speech_assess_worker.py`.

    - 100% Python 3.8+ standard library.
    - Cleanly disabled (`configured=False, ready=False`) with zero startup cost when
      `asr_python` or `scripts/speech_assess_worker.py` is absent.
    - Keeps the worker warm across requests on an ephemeral `127.0.0.1` port authenticated with
      a per-process random bearer token (`FOLIO_SPEECH_WORKER_TOKEN`) and parent PID (`FOLIO_PARENT_PID`).
    - Auto-restarts once if the worker crashes mid-session and terminates cleanly on shutdown / atexit.
    """

    def __init__(
        self,
        *,
        asr_python: Path | str | None = None,
        cache_dir: Path | str | None = None,
        worker_script: Path | str | None = None,
        startup_timeout_sec: float = SPEECH_WORKER_STARTUP_TIMEOUT_SEC,
        assess_cold_timeout_sec: float = SPEECH_ASSESS_COLD_TIMEOUT_SEC,
        assess_warm_timeout_sec: float = SPEECH_ASSESS_WARM_TIMEOUT_SEC,
        asr_timeout_sec: float = SPEECH_ASR_TIMEOUT_SEC,
    ) -> None:
        if isinstance(asr_python, str):
            cleaned = asr_python.strip()
            self.asr_python: Path | None = (
                None if (not cleaned or cleaned.lower() in _DISABLE_ASR_SENTINELS) else Path(cleaned).expanduser().resolve()
            )
        elif isinstance(asr_python, Path):
            self.asr_python = asr_python.expanduser().resolve()
        else:
            self.asr_python = None

        self.cache_dir: Path = (
            Path(cache_dir).expanduser().resolve()
            if cache_dir
            else resolve_default_asr_cache_dir(self.asr_python)
        )
        self.worker_script: Path = (
            Path(worker_script).expanduser().resolve() if worker_script else DEFAULT_SPEECH_WORKER_SCRIPT.resolve()
        )
        self.startup_timeout_sec = max(1.0, float(startup_timeout_sec))
        self.assess_cold_timeout_sec = max(2.0, float(assess_cold_timeout_sec))
        self.assess_warm_timeout_sec = max(2.0, float(assess_warm_timeout_sec))
        self.asr_timeout_sec = max(2.0, float(asr_timeout_sec))

        self._lifecycle_lock = threading.Lock()
        self._status_lock = threading.Lock()
        self._proc: subprocess.Popen[bytes] | None = None
        self._port: int | None = None
        self._token: str = ""
        self._ready: bool = False
        self._assess_warm: bool = False
        self._worker_wire_format: str = "auto"  # "auto" (raw audio default), "raw", or "json"
        self._engines: dict[str, Any] | None = None
        self._last_error: str | None = None
        self._output_tail: collections.deque[str] = collections.deque(maxlen=30)
        self._atexit_cb: Callable[[], None] | None = None

    @property
    def is_configured(self) -> bool:
        return bool(
            self.asr_python is not None
            and self.asr_python.is_file()
            and self.worker_script.is_file()
        )

    def _unconfigured_reason(self) -> str:
        if self.asr_python is None:
            return "Local speech worker is not configured (--asr-python / FOLIO_SPEECH_PYTHON not set)"
        if not self.asr_python.is_file():
            return f"Speech worker Python executable not found: {self.asr_python}"
        if not self.worker_script.is_file():
            return f"Speech worker script not found: {self.worker_script}"
        return ""

    def get_status(self) -> dict[str, Any]:
        """Non-blocking snapshot for `GET /api/health` (never spawns worker or blocks on locks)."""
        configured = self.is_configured
        with self._status_lock:
            proc = self._proc
            ready = self._ready
            engines = dict(self._engines) if isinstance(self._engines, dict) else None
            last_error = self._last_error
            if proc is not None and proc.poll() is not None:
                ready = False
                if not last_error:
                    last_error = f"Speech worker exited unexpectedly (code {proc.returncode})"
        if not configured:
            return {
                "speechAssessConfigured": False,
                "speechAssessReady": False,
                "speechAssessEngines": None,
                "speechAssessError": None,
            }
        return {
            "speechAssessConfigured": True,
            "speechAssessReady": bool(ready),
            "speechAssessEngines": engines,
            "speechAssessError": last_error,
        }

    def _register_atexit(self) -> None:
        if self._atexit_cb is not None:
            return
        mgr_ref = weakref.ref(self)

        def _cleanup() -> None:
            mgr = mgr_ref()
            if mgr is not None:
                try:
                    mgr.stop()
                except Exception:
                    pass

        self._atexit_cb = _cleanup
        atexit.register(_cleanup)

    def _unregister_atexit(self) -> None:
        cb = self._atexit_cb
        self._atexit_cb = None
        if cb is not None:
            try:
                atexit.unregister(cb)
            except Exception:
                pass

    @staticmethod
    def _drain_stream(stream: Any, tail: collections.deque[str]) -> None:
        try:
            while True:
                line = stream.readline()
                if not line:
                    break
                try:
                    text = line.decode("utf-8", errors="replace").strip()
                except Exception:
                    text = ""
                if text:
                    tail.append(text[:300])
        except Exception:
            pass
        finally:
            try:
                stream.close()
            except Exception:
                pass

    def _terminate_proc(self, proc: subprocess.Popen[bytes] | None) -> None:
        if proc is None:
            return
        try:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3.0)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    try:
                        proc.wait(timeout=2.0)
                    except subprocess.TimeoutExpired:
                        pass
        except Exception:
            pass
        try:
            if proc.stdout is not None:
                proc.stdout.close()
        except Exception:
            pass

    def _clear_proc_locked(self) -> None:
        with self._status_lock:
            proc = self._proc
            self._proc = None
            self._port = None
            self._token = ""
            self._ready = False
            self._assess_warm = False
        self._terminate_proc(proc)

    def _tail_snippet(self) -> str:
        lines = list(self._output_tail)[-2:]
        return " | ".join(lines) if lines else ""

    @staticmethod
    def _alloc_loopback_port() -> int:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            return int(s.getsockname()[1])

    @staticmethod
    def _probe_health(port: int, token: str, timeout_sec: float = 1.5) -> tuple[bool, dict[str, Any] | None]:
        conn: http.client.HTTPConnection | None = None
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=max(0.25, float(timeout_sec)))
            conn.request(
                "GET",
                "/health",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/json",
                    "Connection": "close",
                },
            )
            resp = conn.getresponse()
            raw = resp.read()
            if resp.status != 200:
                return False, None
            obj = json.loads(raw.decode("utf-8"))
            if not isinstance(obj, dict):
                return False, None
            if obj.get("ok") is False:
                return False, obj
            if str(obj.get("status") or "").lower() == "starting":
                return False, obj
            return True, obj
        except Exception:
            return False, None
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass

    def _ensure_running_locked(self) -> tuple[bool, int, str, str | None]:
        if not self.is_configured or self.asr_python is None:
            reason = self._unconfigured_reason()
            return False, 0, "", reason

        with self._status_lock:
            proc = self._proc
            port = self._port
            token = self._token
            ready = self._ready
        if proc is not None and proc.poll() is None and port and ready:
            return True, port, token, None

        self._clear_proc_locked()
        self._output_tail.clear()

        try:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            port = self._alloc_loopback_port()
        except OSError as exc:
            err = f"Failed to prepare speech worker socket/cache: {exc}"
            with self._status_lock:
                self._last_error = err
            return False, 0, "", err

        token = secrets.token_urlsafe(32)
        env = os.environ.copy()
        for env_key in list(env.keys()):
            if env_key.upper() in ("PYTHONHOME", "PYTHONPATH"):
                env.pop(env_key, None)
        env["PYTHONNOUSERSITE"] = "1"
        env["FOLIO_SPEECH_WORKER_TOKEN"] = token
        env["FOLIO_PARENT_PID"] = str(os.getpid())
        env["FOLIO_SPEECH_CACHE_DIR"] = str(self.cache_dir)
        env["HF_HOME"] = str(self.cache_dir / "hf")
        env["HUGGINGFACE_HUB_CACHE"] = str(self.cache_dir / "hf" / "hub")
        env["HF_XET_CACHE"] = str(self.cache_dir / "hf" / "xet")
        env["TORCH_HOME"] = str(self.cache_dir / "torch")
        env["XDG_CACHE_HOME"] = str(self.cache_dir / "xdg")
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONUTF8"] = "1"
        if sys.platform == "win32":
            py_dir = self.asr_python.parent
            prepend_dirs = [
                str(d)
                for d in (py_dir, py_dir / "Library" / "bin", py_dir / "DLLs", py_dir / "Scripts")
                if d.is_dir()
            ]
            if prepend_dirs:
                path_key = next((k for k in env.keys() if k.upper() == "PATH"), "PATH")
                cur_path = env.get(path_key, "")
                env[path_key] = os.pathsep.join(prepend_dirs + ([cur_path] if cur_path else []))

        cmd = [
            str(self.asr_python),
            str(self.worker_script),
            "--port",
            str(port),
            "--host",
            "127.0.0.1",
            "--cache-dir",
            str(self.cache_dir),
            "--parent-pid",
            str(os.getpid()),
            "--idle-timeout",
            "1800",
        ]
        popen_kwargs: dict[str, Any] = {
            "stdin": subprocess.DEVNULL,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.STDOUT,
            "env": env,
            "cwd": str(ROOT_DIR),
        }
        if sys.platform == "win32":
            popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)

        try:
            proc = subprocess.Popen(cmd, **popen_kwargs)
        except OSError as exc:
            err = f"Failed to spawn speech worker: {exc}"
            with self._status_lock:
                self._last_error = err
            return False, 0, "", err

        if proc.stdout is not None:
            threading.Thread(
                target=self._drain_stream,
                args=(proc.stdout, self._output_tail),
                name="ielts-folio-speech-stderr",
                daemon=True,
            ).start()
        self._register_atexit()

        deadline = time.monotonic() + self.startup_timeout_sec
        attempt = 0
        while True:
            rc = proc.poll()
            if rc is not None:
                time.sleep(0.03)
                tail = self._tail_snippet()
                err = f"Speech worker exited during startup (code {rc})" + (f": {tail}" if tail else "")
                self._terminate_proc(proc)
                with self._status_lock:
                    self._last_error = err
                    self._ready = False
                return False, 0, "", err

            remaining = deadline - time.monotonic()
            if remaining <= 0:
                tail = self._tail_snippet()
                err = (
                    f"Speech worker failed healthcheck within {self.startup_timeout_sec:.1f}s"
                    + (f": {tail}" if tail else "")
                )
                self._terminate_proc(proc)
                with self._status_lock:
                    self._last_error = err
                    self._ready = False
                return False, 0, "", err

            ok, health_obj = self._probe_health(port, token, timeout_sec=min(1.5, remaining))
            if ok and health_obj is not None:
                engines = health_obj.get("engines") if isinstance(health_obj.get("engines"), dict) else None
                wf = str(health_obj.get("wireFormat") or "").strip().lower()
                with self._status_lock:
                    self._proc = proc
                    self._port = port
                    self._token = token
                    self._ready = True
                    self._assess_warm = False
                    self._engines = engines
                    self._last_error = None
                    if wf in ("json", "raw"):
                        self._worker_wire_format = wf
                return True, port, token, None

            attempt += 1
            delay = 0.05 if attempt <= 10 else (0.1 if attempt <= 30 else 0.2)
            time.sleep(min(delay, max(0.02, deadline - time.monotonic())))

    def _send_worker_http(
        self,
        port: int,
        token: str,
        path_with_qs: str,
        body: bytes,
        content_type: str,
        extra_headers: dict[str, str],
        timeout_sec: float,
    ) -> tuple[int, dict[str, Any]]:
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": content_type,
            "Content-Length": str(len(body)),
            "Accept": "application/json",
            "Connection": "close",
        }
        for hk, hv in extra_headers.items():
            if _is_ascii_header_safe(hv):
                headers[hk] = hv

        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout_sec)
        try:
            conn.request("POST", path_with_qs, body=body, headers=headers)
            resp = conn.getresponse()
            raw = resp.read()
            status = int(resp.status)
        finally:
            try:
                conn.close()
            except Exception:
                pass

        if not raw:
            return status, {"ok": status == 200}
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            snippet = raw.decode("utf-8", errors="replace").strip()[:240]
            return status, {
                "ok": False,
                "error": "speech_worker_invalid_response",
                "detail": snippet or f"Non-JSON response (HTTP {status})",
            }
        if not isinstance(parsed, dict):
            return status, {
                "ok": False,
                "error": "speech_worker_invalid_response",
                "detail": "Worker response must be a JSON object",
            }
        return status, parsed

    def _forward_audio_request(
        self,
        endpoint: str,
        audio_bytes: bytes,
        *,
        audio_content_type: str,
        query_fields: dict[str, Any],
        json_fields: dict[str, Any],
        extra_headers: dict[str, str],
        timeout_sec: float,
        mark_assess_warm: bool = False,
    ) -> tuple[int, dict[str, Any]]:
        if not self.is_configured:
            return (
                int(HTTPStatus.SERVICE_UNAVAILABLE),
                {
                    "ok": False,
                    "error": "speech_worker_unavailable",
                    "detail": self._unconfigured_reason(),
                },
            )

        qs = urllib.parse.urlencode(query_fields, doseq=True, encoding="utf-8") if query_fields else ""
        path_with_qs = f"{endpoint}?{qs}" if qs else endpoint

        for attempt in range(2):
            with self._lifecycle_lock:
                ok, port, token, err = self._ensure_running_locked()
            if not ok:
                return (
                    int(HTTPStatus.SERVICE_UNAVAILABLE),
                    {
                        "ok": False,
                        "error": "speech_worker_unavailable",
                        "detail": err or "Speech worker failed to start",
                    },
                )

            with self._status_lock:
                wire_fmt = self._worker_wire_format

            try:
                if wire_fmt == "json":
                    jbody = dict(json_fields)
                    jbody["audioBase64"] = base64.b64encode(audio_bytes).decode("ascii")
                    payload_bytes = json.dumps(jbody, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                    status, resp_obj = self._send_worker_http(
                        port,
                        token,
                        endpoint,
                        payload_bytes,
                        "application/json; charset=utf-8",
                        extra_headers,
                        timeout_sec,
                    )
                else:
                    status, resp_obj = self._send_worker_http(
                        port,
                        token,
                        path_with_qs,
                        audio_bytes,
                        audio_content_type or "audio/wav",
                        extra_headers,
                        timeout_sec,
                    )
                    if status == int(HTTPStatus.UNSUPPORTED_MEDIA_TYPE) and wire_fmt == "auto":
                        jbody = dict(json_fields)
                        jbody["audioBase64"] = base64.b64encode(audio_bytes).decode("ascii")
                        payload_bytes = json.dumps(jbody, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                        status, resp_obj = self._send_worker_http(
                            port,
                            token,
                            endpoint,
                            payload_bytes,
                            "application/json; charset=utf-8",
                            extra_headers,
                            timeout_sec,
                        )
                        if status == 200:
                            with self._status_lock:
                                self._worker_wire_format = "json"
            except (socket.timeout, TimeoutError):
                detail = f"Speech worker request timed out after {timeout_sec:.0f}s"
                with self._status_lock:
                    self._last_error = detail
                return (
                    int(HTTPStatus.SERVICE_UNAVAILABLE),
                    {
                        "ok": False,
                        "error": "speech_worker_unavailable",
                        "detail": detail,
                    },
                )
            except (ConnectionError, http.client.HTTPException, OSError) as exc:
                if attempt == 0:
                    with self._lifecycle_lock:
                        if self._port == port:
                            self._clear_proc_locked()
                    continue
                detail = f"Speech worker connection failed: {exc}"
                with self._status_lock:
                    self._ready = False
                    self._last_error = detail
                return (
                    int(HTTPStatus.SERVICE_UNAVAILABLE),
                    {
                        "ok": False,
                        "error": "speech_worker_unavailable",
                        "detail": detail,
                    },
                )

            if status == 200:
                with self._status_lock:
                    if isinstance(resp_obj.get("engines"), dict):
                        self._engines = dict(resp_obj["engines"])
                    if mark_assess_warm and resp_obj.get("ok") is not False:
                        self._assess_warm = True
                    self._last_error = None
                return 200, resp_obj

            if status >= 500:
                with self._status_lock:
                    proc = self._proc
                if attempt == 0 and (proc is None or proc.poll() is not None):
                    with self._lifecycle_lock:
                        if self._port == port:
                            self._clear_proc_locked()
                    continue
                detail = str(resp_obj.get("detail") or resp_obj.get("error") or f"Speech worker returned HTTP {status}")
                with self._status_lock:
                    self._last_error = detail
                out_status = int(HTTPStatus.SERVICE_UNAVAILABLE) if status == 503 else status
                return (
                    out_status,
                    {
                        "ok": False,
                        "error": str(resp_obj.get("error") or "speech_worker_unavailable"),
                        "detail": detail,
                    },
                )

            # Forward 4xx client validation errors from worker cleanly
            if "ok" not in resp_obj:
                resp_obj = {"ok": False, **resp_obj}
            return status, resp_obj

        return (
            int(HTTPStatus.SERVICE_UNAVAILABLE),
            {
                "ok": False,
                "error": "speech_worker_unavailable",
                "detail": "Speech worker unavailable after restart attempt",
            },
        )

    def request_assess(
        self,
        audio_bytes: bytes,
        *,
        content_type: str = "audio/wav",
        target_text: str = "",
        accent: str = "en-GB",
        target_ipa: str = "",
        mode: str = "",
    ) -> tuple[int, dict[str, Any]]:
        eff_accent = (accent or "en-GB").strip() or "en-GB"
        query_fields: dict[str, str] = {"accent": eff_accent}
        if target_text:
            query_fields["targetText"] = target_text
        if target_ipa:
            query_fields["targetIpa"] = target_ipa
        if mode:
            query_fields["mode"] = mode

        json_fields: dict[str, Any] = {
            "targetText": target_text,
            "accent": eff_accent,
            "targetIpa": target_ipa,
            "mode": mode,
        }
        extra_headers: dict[str, str] = {"X-Folio-Accent": eff_accent}
        if target_text:
            extra_headers["X-Folio-Target-Text"] = target_text
        if mode:
            extra_headers["X-Folio-Mode"] = mode

        with self._status_lock:
            timeout_sec = self.assess_warm_timeout_sec if self._assess_warm else self.assess_cold_timeout_sec

        return self._forward_audio_request(
            "/assess",
            audio_bytes,
            audio_content_type=content_type,
            query_fields=query_fields,
            json_fields=json_fields,
            extra_headers=extra_headers,
            timeout_sec=timeout_sec,
            mark_assess_warm=True,
        )

    def request_asr(
        self,
        audio_bytes: bytes,
        *,
        content_type: str = "audio/wav",
        accent: str = "en-GB",
        prompt: str = "",
        target_phrases: list[str] | None = None,
        preserve_disfluencies: bool = True,
    ) -> tuple[int, dict[str, Any]]:
        eff_accent = (accent or "en-GB").strip() or "en-GB"
        cleaned_phrases = [p.strip() for p in (target_phrases or []) if isinstance(p, str) and p.strip()][:100]
        query_fields: dict[str, Any] = {
            "accent": eff_accent,
            "preserveDisfluencies": "1" if preserve_disfluencies else "0",
        }
        if prompt:
            query_fields["prompt"] = prompt
        if cleaned_phrases:
            query_fields["targetPhrases"] = cleaned_phrases

        json_fields: dict[str, Any] = {
            "accent": eff_accent,
            "prompt": prompt,
            "targetPhrases": cleaned_phrases,
            "preserveDisfluencies": bool(preserve_disfluencies),
        }
        extra_headers: dict[str, str] = {
            "X-Folio-Accent": eff_accent,
            "X-Folio-Preserve-Disfluencies": "1" if preserve_disfluencies else "0",
        }
        if prompt:
            extra_headers["X-Folio-Prompt"] = prompt

        return self._forward_audio_request(
            "/asr",
            audio_bytes,
            audio_content_type=content_type,
            query_fields=query_fields,
            json_fields=json_fields,
            extra_headers=extra_headers,
            timeout_sec=self.asr_timeout_sec,
            mark_assess_warm=False,
        )

    def stop(self) -> None:
        """Terminate persistent worker process cleanly (idempotent)."""
        self._unregister_atexit()
        with self._lifecycle_lock:
            self._clear_proc_locked()


# =============================================================================
# Server Context & Bounded Static Gzip Cache
# =============================================================================


class FolioServerConfig:
    """Shared runtime state for IELTS Folio V26.7 local/LAN HTTP(S) & PWA server."""

    def __init__(
        self,
        *,
        serve_dir: Path,
        entry_file: str,
        profile: str,
        data_dir: Path,
        host: str,
        port: int,
        lan_enabled: bool,
        pair_code: str | None,
        https_enabled: bool,
        lan_ip: str | None = None,
        lan_ips: list[str] | None = None,
        mdns_host: str | None = None,
        ca_crt_path: Path | None = None,
        ca_port: int | None = None,
        cert_info: dict[str, Any] | None = None,
        cert_dir: Path | None = None,
        rotate_auth_secret: bool = False,
        asr_python: Path | str | None = None,
        asr_cache_dir: Path | str | None = None,
        asr_worker_script: Path | str | None = None,
        speech_worker: SpeechAssessWorkerManager | None = None,
    ) -> None:
        self.serve_dir = serve_dir.resolve()
        self.entry_file = entry_file
        self.profile = profile
        self.data_dir = data_dir.resolve()
        self.profile_dir = (self.data_dir / profile).resolve()
        self.host = host
        self.port = int(port)
        self.lan_enabled = bool(lan_enabled)
        self.pair_code = validate_pair_code(pair_code) if pair_code else None
        self.https_enabled = bool(https_enabled)
        self.scheme = "https" if self.https_enabled else "http"
        self.lan_ip = lan_ip or (detect_lan_ipv4() if self.lan_enabled else "127.0.0.1")
        init_ips: list[str] = []
        if self.lan_enabled:
            for cand in [self.lan_ip, *(lan_ips or [])]:
                c = str(cand or "").strip()
                if c and _is_usable_lan_ipv4(c) and c not in init_ips:
                    init_ips.append(c)
        self.lan_ips: list[str] = init_ips or ([self.lan_ip] if self.lan_ip else [])
        self.mdns_host = (mdns_host or get_mdns_hostname()) if self.lan_enabled else None
        self.ca_crt_path = ca_crt_path.resolve() if ca_crt_path else None
        self.ca_port = int(ca_port) if ca_port is not None else None
        self.cert_info = cert_info or {}
        if cert_dir is not None:
            self.cert_dir = Path(cert_dir).resolve()
        elif isinstance(self.cert_info.get("certs_dir"), (Path, str)):
            self.cert_dir = Path(self.cert_info["certs_dir"]).resolve()
        else:
            self.cert_dir = resolve_certs_dir(self.profile_dir, self.serve_dir, self.data_dir)

        # Persistent HMAC secret for HttpOnly `folio_auth` session cookie (survives restarts & IP switches)
        self.auth_secret_path: Path | None = None
        self.auth_secret_rotated = bool(rotate_auth_secret)
        if self.lan_enabled or self.pair_code or rotate_auth_secret:
            self._auth_secret, self.auth_secret_path, _created = load_or_create_auth_secret(
                self.cert_dir,
                rotate=bool(rotate_auth_secret),
            )
        else:
            self._auth_secret = secrets.token_bytes(32)
        if self.pair_code:
            self.auth_cookie_value = hmac.new(
                self._auth_secret,
                f"folio-auth:v2:{self.profile}".encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()
        else:
            self.auth_cookie_value = ""

        # IP-based auth failure rate limiter (default: 8 failures in 60s -> 429)
        self.auth_rate_limit_max = AUTH_RATE_LIMIT_MAX_FAILURES
        self.auth_rate_limit_window_sec = AUTH_RATE_LIMIT_WINDOW_SEC
        self._auth_fail_lock = threading.Lock()
        self._auth_failures: dict[str, list[float]] = {}

        self.local_url = f"{self.scheme}://127.0.0.1:{self.port}/{self.entry_file}"
        self.lan_ip_url = (
            f"{self.scheme}://{self.lan_ip}:{self.port}/{self.entry_file}"
            if self.lan_enabled
            else None
        )
        self.lan_ip_urls: list[str] = (
            [f"{self.scheme}://{ip}:{self.port}/{self.entry_file}" for ip in self.lan_ips]
            if self.lan_enabled
            else []
        )
        # In `--lan --https`, prioritize fixed `<hostname>.local` Origin so iOS Safari PWA & localStorage
        # survive switching between home Wi-Fi and phone hotspot without origin reset.
        if self.lan_enabled:
            if self.https_enabled and self.mdns_host:
                self.lan_url = f"{self.scheme}://{self.mdns_host}:{self.port}/{self.entry_file}"
            else:
                self.lan_url = self.lan_ip_url
        else:
            self.lan_url = None

        if self.lan_enabled and self.lan_url:
            self.qr_target_url = (
                f"{self.lan_url}?token={urllib.parse.quote(self.pair_code, safe='')}"
                if self.pair_code
                else self.lan_url
            )
        else:
            self.qr_target_url = self.local_url
        self.qr_svg = generate_qr_svg(self.qr_target_url, ecc="M")

        self.ca_install_url: str | None = None
        self.ca_qr_svg: str | None = None
        if self.lan_enabled and self.https_enabled and self.ca_crt_path and self.ca_port:
            self.ca_install_url = f"http://{self.lan_ip}:{self.ca_port}/install"
            self.ca_qr_svg = generate_qr_svg(self.ca_install_url, ecc="M")

        self.pwa_manifest_bytes = build_pwa_manifest_bytes(self.entry_file)
        self.pwa_icon_bytes = PWA_ICON_SVG_BYTES
        self.pwa_icon_png_bytes = generate_pwa_icon_png(180)
        self._sw_lock = threading.Lock()
        self._sw_paper_files = self.discover_paper_files()
        self._sw_cache_sig: tuple[
            tuple[str, int],
            tuple[tuple[str, str, int], ...],
            tuple[tuple[str, str, int], ...],
        ] | None = None
        self._sw_cached_bytes: bytes = b""
        self.get_pwa_sw_bytes()

        self._lan_lock = threading.Lock()
        self.ipv6_enabled = False
        self.state_lock = threading.Lock()
        self.rebuild_lock = threading.Lock()
        self.recordings_lock = threading.Lock()
        self._last_echo_mtime_ns: int = 0
        self._gzip_lock = threading.Lock()
        self._gzip_cache: dict[tuple[str, int, int], bytes] = {}
        self._gzip_cache_bytes = 0
        self._offline_tts_lock = threading.Lock()
        self._offline_tts_sem = threading.Semaphore(2)
        self._offline_tts_cache: dict[tuple[str, str], bytes] = {}
        self.speech_worker: SpeechAssessWorkerManager = (
            speech_worker
            if speech_worker is not None
            else SpeechAssessWorkerManager(
                asr_python=asr_python,
                cache_dir=asr_cache_dir,
                worker_script=asr_worker_script,
            )
        )

    def get_speech_assess_status(self) -> dict[str, Any]:
        """Return non-blocking speech assessment worker capability/status fields for `/api/health`."""
        return self.speech_worker.get_status()

    def update_lan_ips(self, primary_ip: str, active_ips: list[str] | None = None) -> bool:
        """Atomically update primary LAN IPv4 and full active multi-NIC IPv4 list + URLs/QRs."""
        cleaned_primary = str(primary_ip or "").strip()
        if not cleaned_primary or not _is_usable_lan_ipv4(cleaned_primary):
            return False
        ordered_ips: list[str] = [cleaned_primary]
        for cand in (active_ips or []):
            c = str(cand or "").strip()
            if c and _is_usable_lan_ipv4(c) and c not in ordered_ips:
                ordered_ips.append(c)
        with self._lan_lock:
            if cleaned_primary == self.lan_ip and sorted(ordered_ips) == sorted(self.lan_ips):
                return False
            self.lan_ip = cleaned_primary
            self.lan_ips = ordered_ips
            if self.lan_enabled:
                self.lan_ip_url = f"{self.scheme}://{self.lan_ip}:{self.port}/{self.entry_file}"
                self.lan_ip_urls = [
                    f"{self.scheme}://{ip}:{self.port}/{self.entry_file}" for ip in self.lan_ips
                ]
                if self.https_enabled and self.mdns_host:
                    self.lan_url = f"{self.scheme}://{self.mdns_host}:{self.port}/{self.entry_file}"
                else:
                    self.lan_url = self.lan_ip_url
                if self.lan_url:
                    self.qr_target_url = (
                        f"{self.lan_url}?token={urllib.parse.quote(self.pair_code, safe='')}"
                        if self.pair_code
                        else self.lan_url
                    )
                    self.qr_svg = generate_qr_svg(self.qr_target_url, ecc="M")
                if self.https_enabled and self.ca_crt_path and self.ca_port:
                    self.ca_install_url = f"http://{self.lan_ip}:{self.ca_port}/install"
                    self.ca_qr_svg = generate_qr_svg(self.ca_install_url, ecc="M")
            return True

    def update_lan_ip(self, new_ip: str) -> bool:
        """Atomically update LAN IPv4 and regenerate dependent URLs/QRs on live network switch."""
        return self.update_lan_ips(new_ip, [new_ip])

    def get_pwa_sw_bytes(self) -> bytes:
        """Return /sw.js bytes with dynamic APP_FINGERPRINT, APP_CODE_HASH, DICT_CACHE & PAPERS_CACHE fingerprints."""
        entry_path = self.serve_dir / self.entry_file
        papers_dir = self.serve_dir / "papers"
        dict_dir = self.serve_dir / "dict"
        ver, app_sig = compute_app_cache_version(entry_path)
        app_code_hash = extract_html_code_hash(entry_path)
        pver, papers_sig = compute_papers_cache_version(papers_dir)
        dver, dict_sig = compute_dict_cache_version(dict_dir)
        sig = (app_sig, app_code_hash, papers_sig, dict_sig)
        with self._sw_lock:
            if self._sw_cache_sig == sig and self._sw_cached_bytes:
                return self._sw_cached_bytes
            self._sw_paper_files = self.discover_paper_files()
            sw_bytes = build_pwa_sw_bytes(
                self.entry_file,
                paper_files=self._sw_paper_files,
                app_version=ver,
                papers_version=pver,
                dict_version=dver,
                app_code_hash=app_code_hash,
            )
            self._sw_cache_sig = sig
            self._sw_cached_bytes = sw_bytes
            return sw_bytes

    @property
    def pwa_sw_bytes(self) -> bytes:
        return self.get_pwa_sw_bytes()

    def discover_paper_files(self) -> list[str]:
        """Discover paper JS files (`/papers/index.js`, `/papers/cam*.js`, `/papers/demo*.js`, NEVER audio)."""
        papers_dir = self.serve_dir / "papers"
        if not papers_dir.is_dir():
            return []
        out: list[str] = []
        if (papers_dir / "index.js").is_file():
            out.append("/papers/index.js")
        for pattern in ("cam*.js", "demo*.js"):
            for p in sorted(papers_dir.glob(pattern)):
                rel = f"/papers/{p.name}"
                if p.is_file() and rel not in out:
                    out.append(rel)
        return out

    def is_ip_rate_limited(self, client_ip: str, now: float | None = None) -> tuple[bool, int]:
        if not client_ip or is_loopback_ip(client_ip):
            return False, 0
        ts = time.monotonic() if now is None else float(now)
        cutoff = ts - self.auth_rate_limit_window_sec
        with self._auth_fail_lock:
            hist = self._auth_failures.get(client_ip)
            if not hist:
                return False, 0
            recent = [t for t in hist if t > cutoff]
            if not recent:
                self._auth_failures.pop(client_ip, None)
                return False, 0
            self._auth_failures[client_ip] = recent
            if len(recent) >= self.auth_rate_limit_max:
                retry_after = max(1, int(recent[0] + self.auth_rate_limit_window_sec - ts + 0.99))
                return True, retry_after
            return False, 0

    def record_auth_failure(self, client_ip: str, now: float | None = None) -> tuple[bool, int]:
        if not client_ip or is_loopback_ip(client_ip):
            return False, 0
        ts = time.monotonic() if now is None else float(now)
        cutoff = ts - self.auth_rate_limit_window_sec
        with self._auth_fail_lock:
            if len(self._auth_failures) > 1024 and client_ip not in self._auth_failures:
                stale_ips = [ip for ip, vals in self._auth_failures.items() if not vals or vals[-1] <= cutoff]
                for sip in stale_ips:
                    self._auth_failures.pop(sip, None)
                if len(self._auth_failures) > 1024:
                    self._auth_failures.pop(next(iter(self._auth_failures)), None)
            recent = [t for t in self._auth_failures.get(client_ip, []) if t > cutoff]
            recent.append(ts)
            self._auth_failures[client_ip] = recent
            if len(recent) >= self.auth_rate_limit_max:
                retry_after = max(1, int(recent[0] + self.auth_rate_limit_window_sec - ts + 0.99))
                return True, retry_after
            return False, 0

    def clear_auth_failures(self, client_ip: str) -> None:
        if not client_ip:
            return
        with self._auth_fail_lock:
            self._auth_failures.pop(client_ip, None)

    def build_disk_and_baked_stats(
        self,
        snap: dict[str, Any] | None = None,
        *,
        use_html_cache: bool = True,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        if snap is None:
            if (self.profile_dir / "meta.json").is_file():
                snap = call_get_profile_state_snapshot(self.profile_dir)
            else:
                snap = {}
        disk_stats: dict[str, Any] = {
            "srsCount": int(snap.get("srsCount") or 0),
            "dailyDays": int(snap.get("dailyDays") or 0),
            "customWordCount": int(snap.get("customWordCount") or 0),
            "lastMeaningfulEditAt": str(snap.get("lastMeaningfulEditAt") or ""),
            "stateUpdatedAt": str(snap.get("stateUpdatedAt") or ""),
        }
        baked_raw = call_inspect_offline_html_stats(
            self.serve_dir / self.entry_file,
            use_cache=use_html_cache,
        )
        disk_srs = disk_stats["srsCount"]
        baked_srs = int(baked_raw.get("srsCount") or 0)
        disk_lme = disk_stats["lastMeaningfulEditAt"]
        baked_lme = str(baked_raw.get("lastMeaningfulEditAt") or "")
        needs_rebuild = bool(
            disk_srs > 0
            and (
                not bool(baked_raw.get("exists"))
                or disk_srs > baked_srs
                or (bool(disk_lme) and _iso_cmp(disk_lme, baked_lme) > 0)
            )
        )
        baked_stats = {
            "exists": bool(baked_raw.get("exists")),
            "sizeBytes": int(baked_raw.get("sizeBytes") or 0),
            "srsCount": baked_srs,
            "dailyDays": int(baked_raw.get("dailyDays") or 0),
            "lastMeaningfulEditAt": baked_lme,
            "stateUpdatedAt": str(baked_raw.get("stateUpdatedAt") or ""),
            "needsRebuild": needs_rebuild,
        }
        return disk_stats, baked_stats

    def detect_assets(self) -> tuple[bool, bool, bool]:
        dict_dir = self.serve_dir / "dict"
        has_dict = (dict_dir / "manifest.js").is_file() or (
            dict_dir.is_dir() and any(dict_dir.glob("*.js"))
        )
        papers_dir = self.serve_dir / "papers"
        has_papers = (papers_dir / "index.js").is_file() or (
            papers_dir.is_dir() and any(papers_dir.glob("*.js"))
        )
        has_mp3 = False
        if papers_dir.is_dir():
            for _ in papers_dir.rglob("*.mp3"):
                has_mp3 = True
                break
        return has_dict, has_papers, has_mp3

    def get_gzipped_file(self, target: Path, mtime_ns: int, file_size: int) -> bytes:
        key = (str(target), mtime_ns, file_size)
        with self._gzip_lock:
            cached = self._gzip_cache.get(key)
            if cached is not None:
                return cached

        raw = target.read_bytes()
        compressed = gzip.compress(raw, compresslevel=6)

        if len(compressed) <= GZIP_CACHE_MAX_TOTAL_BYTES // 2:
            with self._gzip_lock:
                # Drop stale versions of the same file path
                stale_keys = [k for k in self._gzip_cache if k[0] == key[0]]
                for sk in stale_keys:
                    self._gzip_cache_bytes -= len(self._gzip_cache.pop(sk))
                # Evict oldest if cache is full
                while (
                    len(self._gzip_cache) >= GZIP_CACHE_MAX_ITEMS
                    or self._gzip_cache_bytes + len(compressed) > GZIP_CACHE_MAX_TOTAL_BYTES
                ) and self._gzip_cache:
                    oldest_key = next(iter(self._gzip_cache))
                    self._gzip_cache_bytes -= len(self._gzip_cache.pop(oldest_key))
                self._gzip_cache[key] = compressed
                self._gzip_cache_bytes += len(compressed)
        return compressed


class LanNetworkWatcher:
    """Background daemon watcher detecting live single-NIC & multi-NIC LAN IPv4 changes.

    Handles both full network switches (Wi-Fi <-> hotspot / sleep-wake) AND secondary NIC arrivals
    (e.g. PC stays plugged into corporate Ethernet while Wi-Fi connects to iPhone Personal Hotspot):
      1. Updates `config.lan_ip`, `config.lan_ips` (and fallback IP/CA URLs + QR SVGs);
      2. Re-runs `ensure_local_https_certs(...)` with ALL active NICs in SANs (reusing persistent
         Root CA untouched) and atomically swaps `httpd._ssl_context` under lock;
      3. Hot-updates `MdnsResponder` across ALL active interfaces and broadcasts gratuitous mDNS `A`
         announcements on newly arrived NICs so iPhone/iPad discovers the PC within seconds;
      4. Prints a crisp one-line notice to console.
    """

    def __init__(
        self,
        httpd: FolioHTTPServer,
        config: FolioServerConfig,
        *,
        interval_sec: float = LAN_WATCHER_POLL_INTERVAL_SEC,
        auto_https: bool = False,
        enable_mdns: bool = True,
        detect_ip_fn: Callable[[], str] | None = None,
        detect_interfaces_fn: Callable[[], list[tuple[str, int]]] | None = None,
    ) -> None:
        self.httpd = httpd
        self.config = config
        self.interval_sec = max(0.05, float(interval_sec))
        self.auto_https = bool(auto_https)
        self.enable_mdns = bool(enable_mdns)
        self._explicit_single_ip_mode = detect_ip_fn is not None and detect_interfaces_fn is None
        self._detect_ip_fn = detect_ip_fn or detect_lan_ipv4
        self._detect_interfaces_fn = detect_interfaces_fn or collect_active_lan_interfaces
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._switch_lock = threading.Lock()

    def start(self) -> bool:
        if self._thread is not None and self._thread.is_alive():
            return True
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._watch_loop,
            name="ielts-folio-lan-watcher",
            daemon=True,
        )
        self._thread.start()
        return True

    def stop(self) -> None:
        self._stop_event.set()
        thr = self._thread
        self._thread = None
        if thr is not None and thr.is_alive() and thr is not threading.current_thread():
            thr.join(timeout=1.0)

    def _poll_active_interfaces(self) -> tuple[str, list[tuple[str, int]]]:
        if self._explicit_single_ip_mode:
            new_ip = str(self._detect_ip_fn() or "").strip()
            if not new_ip or not _is_usable_lan_ipv4(new_ip):
                return "", []
            pref = 28 if _is_apple_hotspot_ipv4(new_ip) else 24
            return new_ip, [(new_ip, pref)]

        raw_ifaces = self._detect_interfaces_fn() or []
        valid_ifaces: list[tuple[str, int]] = []
        seen: set[str] = set()
        for item in raw_ifaces:
            if isinstance(item, (tuple, list)) and len(item) >= 2:
                ip_s = str(item[0] or "").strip()
                pref = int(item[1] or 24)
            else:
                ip_s = str(item or "").strip()
                pref = 28 if _is_apple_hotspot_ipv4(ip_s) else 24
            if ip_s and _is_usable_lan_ipv4(ip_s) and ip_s not in seen:
                seen.add(ip_s)
                valid_ifaces.append((ip_s, pref))
        if valid_ifaces:
            return valid_ifaces[0][0], valid_ifaces
        fallback_ip = str(self._detect_ip_fn() or "").strip()
        if fallback_ip and _is_usable_lan_ipv4(fallback_ip):
            pref = 28 if _is_apple_hotspot_ipv4(fallback_ip) else 24
            return fallback_ip, [(fallback_ip, pref)]
        return "", []

    def check_once(self) -> bool:
        """Poll active LAN interfaces once and apply live SAN/mDNS switch if primary or active NIC set changed."""
        try:
            new_ip, active_ifaces = self._poll_active_interfaces()
        except Exception:
            return False
        if not new_ip or not _is_usable_lan_ipv4(new_ip):
            return False
        active_ips = [ip for ip, _ in active_ifaces]

        with self._switch_lock:
            old_ip = self.config.lan_ip
            old_ips = list(self.config.lan_ips)
            if not self.config.update_lan_ips(new_ip, active_ips):
                return False

            added_ips = [ip for ip in active_ips if ip not in old_ips]
            removed_ips = [ip for ip in old_ips if ip not in active_ips]
            notes: list[str] = []

            if self.auto_https:
                try:
                    cert_info = ensure_local_https_certs(
                        self.config.profile_dir,
                        lan_ip=new_ip,
                        extra_ips=active_ips,
                        mdns_host=self.config.mdns_host or get_mdns_hostname(),
                        certs_dir=self.config.cert_dir,
                    )
                    self.config.cert_info = cert_info
                    self.config.ca_crt_path = cert_info["ca_crt"]
                    new_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    new_ctx.load_cert_chain(
                        certfile=str(cert_info["server_crt"]),
                        keyfile=str(cert_info["server_key"]),
                    )
                    self.httpd.set_ssl_context(new_ctx)
                    notes.append("TLS SAN 证书已热更新")
                except Exception as exc:
                    notes.append(f"TLS 热更新失败: {exc}")

            if self.enable_mdns and self.config.mdns_host:
                cur_mdns = self.httpd.mdns_responder
                if cur_mdns is not None and cur_mdns.active:
                    try:
                        cur_mdns.update_interfaces(active_ifaces, primary_ip=new_ip)
                        notes.append("多网卡 mDNS 已热更新并广播")
                    except Exception:
                        pass
                else:
                    if cur_mdns is not None:
                        try:
                            cur_mdns.stop()
                        except Exception:
                            pass
                    try:
                        new_mdns = MdnsResponder(self.config.mdns_host, new_ip, interfaces=active_ifaces)
                        if new_mdns.start():
                            self.httpd.mdns_responder = new_mdns
                            notes.append("多网卡 mDNS 已启动并广播")
                        else:
                            self.httpd.mdns_responder = new_mdns
                            notes.append("mDNS 交由系统接管")
                    except Exception:
                        pass

            detail = f"（{' · '.join(notes)}）" if notes else ""
            try:
                if old_ip != new_ip:
                    change_desc = f"网络切换 {old_ip} -> {new_ip}"
                else:
                    parts: list[str] = []
                    if added_ips:
                        parts.append(f"+{','.join(added_ips)}")
                    if removed_ips:
                        parts.append(f"-{','.join(removed_ips)}")
                    change_desc = f"多网卡变化 {' '.join(parts) or ','.join(active_ips)}"
                print(
                    f"[lan-watcher] {change_desc}{detail} | 活跃网卡: {', '.join(active_ips)} | 备选地址: {self.config.lan_ip_url}",
                    flush=True,
                )
            except Exception:
                pass
            return True

    def _watch_loop(self) -> None:
        while not self._stop_event.wait(self.interval_sec):
            if self._stop_event.is_set():
                break
            try:
                self.check_once()
            except Exception:
                pass


class FolioHTTPServer(ThreadingHTTPServer):
    """ThreadingHTTPServer carrying `FolioServerConfig`, lock-swappable TLS context, IPv6 companion, CA server, mDNS, and LAN watcher."""

    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, server_address: tuple[str, int], handler_cls: type[SimpleHTTPRequestHandler], config: FolioServerConfig) -> None:
        self.folio_config = config
        self._ssl_lock = threading.Lock()
        self._ssl_context: ssl.SSLContext | None = None
        self.ca_server: CaInstallHTTPServer | None = None
        self.ca_thread: threading.Thread | None = None
        self.mdns_responder: MdnsResponder | None = None
        self.ipv6_server: FolioIPv6HTTPServer | None = None
        self.ipv6_thread: threading.Thread | None = None
        self.lan_watcher: LanNetworkWatcher | None = None
        self._is_companion: bool = False
        super().__init__(server_address, handler_cls)

    @property
    def ssl_context(self) -> ssl.SSLContext | None:
        with self._ssl_lock:
            return self._ssl_context

    @ssl_context.setter
    def ssl_context(self, ctx: ssl.SSLContext | None) -> None:
        self.set_ssl_context(ctx)

    def set_ssl_context(self, ctx: ssl.SSLContext | None) -> None:
        """Atomically swap TLS context under lock (and propagate to companion IPv6 server)."""
        with self._ssl_lock:
            self._ssl_context = ctx
        v6_srv = self.ipv6_server
        if v6_srv is not None and v6_srv is not self:
            v6_srv.set_ssl_context(ctx)

    def process_request_thread(self, request: Any, client_address: Any) -> None:
        with self._ssl_lock:
            active_ssl_ctx = self._ssl_context
        if active_ssl_ctx is not None:
            try:
                request.settimeout(10.0)
                tls_sock = active_ssl_ctx.wrap_socket(request, server_side=True)
                tls_sock.settimeout(25.0)
                request = tls_sock
            except (ssl.SSLError, OSError):
                try:
                    request.close()
                except OSError:
                    pass
                return
        super().process_request_thread(request, client_address)

    def handle_error(self, request: Any, client_address: Any) -> None:
        _, exc, _ = sys.exc_info()
        if _is_benign_disconnect_exc(exc):
            return
        super().handle_error(request, client_address)

    def shutdown(self) -> None:
        watcher = self.lan_watcher
        self.lan_watcher = None
        if watcher is not None:
            try:
                watcher.stop()
            except Exception:
                pass
        v6_srv = self.ipv6_server
        v6_thr = self.ipv6_thread
        if v6_srv is not None and v6_thr is not None and v6_thr.is_alive():
            try:
                v6_srv.shutdown()
            except Exception:
                pass
        super().shutdown()

    def server_close(self) -> None:
        watcher = self.lan_watcher
        self.lan_watcher = None
        if watcher is not None:
            try:
                watcher.stop()
            except Exception:
                pass
        v6_srv = self.ipv6_server
        v6_thr = self.ipv6_thread
        self.ipv6_server = None
        self.ipv6_thread = None
        if v6_srv is not None:
            try:
                if v6_thr is not None and v6_thr.is_alive():
                    v6_srv.shutdown()
            except Exception:
                pass
            try:
                v6_srv.server_close()
            except Exception:
                pass
            if v6_thr is not None and v6_thr.is_alive():
                v6_thr.join(timeout=1.0)
        mdns = self.mdns_responder
        self.mdns_responder = None
        if mdns is not None:
            try:
                mdns.stop()
            except Exception:
                pass
        ca_srv = self.ca_server
        ca_thr = self.ca_thread
        self.ca_server = None
        self.ca_thread = None
        if ca_srv is not None:
            try:
                if ca_thr is not None and ca_thr.is_alive():
                    ca_srv.shutdown()
            except Exception:
                pass
            try:
                ca_srv.server_close()
            except Exception:
                pass
            if ca_thr is not None and ca_thr.is_alive():
                ca_thr.join(timeout=1.0)
        if not getattr(self, "_is_companion", False):
            worker = getattr(self.folio_config, "speech_worker", None)
            if worker is not None:
                try:
                    worker.stop()
                except Exception:
                    pass
        super().server_close()


class FolioIPv6HTTPServer(FolioHTTPServer):
    """IPv6 companion (or dual-stack) FolioHTTPServer sharing config, state_lock, and TLS context."""

    address_family = socket.AF_INET6

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls: type[SimpleHTTPRequestHandler],
        config: FolioServerConfig,
        *,
        v6only: bool = True,
    ) -> None:
        self._v6only = bool(v6only)
        super().__init__(server_address, handler_cls, config=config)

    def server_bind(self) -> None:
        if hasattr(socket, "IPPROTO_IPV6") and hasattr(socket, "IPV6_V6ONLY"):
            try:
                self.socket.setsockopt(
                    socket.IPPROTO_IPV6,
                    socket.IPV6_V6ONLY,
                    1 if self._v6only else 0,
                )
            except OSError:
                pass
        super().server_bind()


# =============================================================================
# Request Handler: REST Sync API + PWA + Gzip/ETag Static + MP3 Range 206
# =============================================================================


class RangeExamRequestHandler(SimpleHTTPRequestHandler):
    """Static + API + PWA handler with Range 206 MP3 streaming, gzip+ETag caching, and hardened LAN sync API."""

    server_version = "IELTSFolioExamServer/26.6"
    protocol_version = "HTTP/1.1"
    timeout = 25.0

    def __init__(self, *args: Any, directory: str | None = None, **kwargs: Any) -> None:
        super().__init__(*args, directory=directory, **kwargs)

    @property
    def cfg(self) -> FolioServerConfig:
        return self.server.folio_config  # type: ignore[attr-defined]

    def log_message(self, format: str, *args: object) -> None:
        msg = format % args
        if any(code in msg for code in (" 200 ", " 206 ", " 204 ", " 304 ", " 302 ")) or msg.startswith("Request timed out:"):
            return
        sys.stderr.write(f"[exam-server] {self.address_string()} - {msg}\n")

    def _client_ip(self) -> str:
        raw = self.client_address[0] if self.client_address else ""
        cleaned = raw.split("%", 1)[0].strip()
        try:
            addr = ipaddress.ip_address(cleaned)
            if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
                return str(addr.ipv4_mapped)
            return str(addr)
        except ValueError:
            return cleaned

    def _client_is_loopback(self) -> bool:
        return is_loopback_ip(self.client_address[0] if self.client_address else "")

    def _effective_scheme(self) -> str:
        xff_proto = (self.headers.get("X-Forwarded-Proto") or "").split(",", 1)[0].strip().lower()
        return "https" if (self.cfg.https_enabled or xff_proto == "https") else "http"

    def _accepts_gzip(self) -> bool:
        ae = (self.headers.get("Accept-Encoding") or "").lower()
        return "gzip" in ae

    def _extract_auth_cookie(self) -> str:
        cookie_hdr = self.headers.get("Cookie")
        if not cookie_hdr:
            return ""
        try:
            jar = SimpleCookie()
            jar.load(cookie_hdr)
            morsel = jar.get(AUTH_COOKIE_NAME)
            if morsel is not None:
                return str(morsel.value or "").strip()
        except Exception:
            pass
        for part in cookie_hdr.split(";"):
            k, sep, v = part.strip().partition("=")
            if sep and k.strip() == AUTH_COOKIE_NAME:
                return v.strip().strip('"')
        return ""

    def _build_auth_set_cookie_header(self) -> str:
        parts = [
            f"{AUTH_COOKIE_NAME}={self.cfg.auth_cookie_value}",
            "HttpOnly",
            "SameSite=Lax",
            "Path=/",
            f"Max-Age={AUTH_COOKIE_MAX_AGE_SEC}",
        ]
        if self._effective_scheme() == "https":
            parts.append("Secure")
        return "; ".join(parts)

    def _extract_token(self, query_params: dict[str, list[str]], body_obj: dict[str, Any] | None = None) -> str:
        # 1. X-Folio-Token header (fetch / fetch keepalive)
        hdr = (self.headers.get("X-Folio-Token") or "").strip()
        if hdr:
            return hdr
        # 2. URL query param ?token=... (iOS Safari navigator.sendBeacon fallback or QR code)
        q_vals = query_params.get("token")
        if q_vals and q_vals[0].strip():
            return q_vals[0].strip()
        # 3. JSON body token field
        if isinstance(body_obj, dict):
            bt = body_obj.get("token")
            if isinstance(bt, str) and bt.strip():
                return bt.strip()
        return ""

    def _check_auth_status(
        self,
        query_params: dict[str, list[str]],
        body_obj: dict[str, Any] | None = None,
    ) -> tuple[str, int, bool]:
        """Evaluate LAN auth with HttpOnly Cookie + token + per-IP brute-force rate limiting.

        Returns `(status, retry_after_sec, should_set_cookie)` where status is
        `'ok'`, `'unauthorized'`, or `'rate_limited'`.
        """
        if not self.cfg.lan_enabled:
            return "ok", 0, False
        if self._client_is_loopback():
            return "ok", 0, False
        expected = self.cfg.pair_code
        if not expected:
            return "ok", 0, False

        client_ip = self._client_ip()
        limited, retry_after = self.cfg.is_ip_rate_limited(client_ip)
        if limited:
            return "rate_limited", retry_after, False

        cookie_val = self._extract_auth_cookie()
        if (
            cookie_val
            and self.cfg.auth_cookie_value
            and secrets.compare_digest(cookie_val, self.cfg.auth_cookie_value)
        ):
            self.cfg.clear_auth_failures(client_ip)
            return "ok", 0, False

        provided = self._extract_token(query_params, body_obj=body_obj)
        if provided:
            if secrets.compare_digest(provided, expected):
                self.cfg.clear_auth_failures(client_ip)
                return "ok", 0, True
            now_limited, retry_after = self.cfg.record_auth_failure(client_ip)
            if now_limited:
                return "rate_limited", retry_after, False
            return "unauthorized", 0, False

        return "unauthorized", 0, False

    def _is_authorized(self, query_params: dict[str, list[str]], body_obj: dict[str, Any] | None = None) -> bool:
        status, _retry_after, _set_cookie = self._check_auth_status(query_params, body_obj=body_obj)
        return status == "ok"

    def _parse_origin_tuple(self, origin_val: str) -> tuple[str, str, int] | None:
        raw = origin_val.strip()
        if not raw or raw.lower() == "null":
            return None
        try:
            sp = urllib.parse.urlsplit(raw)
        except ValueError:
            return None
        scheme = (sp.scheme or "").lower()
        host = (sp.hostname or "").lower()
        if scheme not in ("http", "https") or not host:
            return None
        try:
            port = sp.port
        except ValueError:
            return None
        if port is None:
            port = 443 if scheme == "https" else 80
        return scheme, host, int(port)

    def _expected_host_tuple(self) -> tuple[str, str, int] | None:
        scheme = self._effective_scheme()
        host_hdr = (self.headers.get("Host") or "").strip()
        if not host_hdr:
            return scheme, ("127.0.0.1" if self._client_is_loopback() else self.cfg.lan_ip.lower()), self.cfg.port
        parsed = self._parse_origin_tuple(f"{scheme}://{host_hdr}")
        if parsed is not None:
            return parsed
        return scheme, host_hdr.lower(), self.cfg.port

    def _check_post_csrf(self) -> tuple[bool, str]:
        """Protect all `POST /api/*` endpoints against cross-site browser CSRF attacks.

        Allows same-origin browser requests and non-browser/CLI requests without Origin/Sec-Fetch-Site.
        Rejects cross-site `Sec-Fetch-Site` or mismatched/`null` `Origin` with 403 Forbidden.
        """
        sfs = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
        origin_hdr = self.headers.get("Origin")

        if sfs:
            if sfs == "cross-site":
                return False, "Forbidden: cross-site POST rejected by CSRF guard"
            if sfs == "same-site":
                # Different port on localhost/LAN is `same-site` (not `same-origin`); require exact Origin match
                if not origin_hdr:
                    return False, "Forbidden: cross-origin same-site POST rejected by CSRF guard"
            elif sfs not in ("same-origin", "none"):
                return False, f"Forbidden: unsupported Sec-Fetch-Site '{sfs}'"

        if origin_hdr is not None and origin_hdr.strip() != "":
            orig_tuple = self._parse_origin_tuple(origin_hdr)
            exp_tuple = self._expected_host_tuple()
            if orig_tuple is None or exp_tuple is None or orig_tuple != exp_tuple:
                return False, "Forbidden: cross-origin POST rejected by CSRF guard"
        else:
            referer_hdr = self.headers.get("Referer")
            if referer_hdr is not None and referer_hdr.strip() != "":
                ref_tuple = self._parse_origin_tuple(referer_hdr)
                exp_tuple = self._expected_host_tuple()
                if ref_tuple is None or exp_tuple is None or ref_tuple != exp_tuple:
                    return False, "Forbidden: cross-origin Referer rejected by CSRF guard"

        return True, ""

    def _send_bytes_response(
        self,
        status: int,
        body: bytes,
        content_type: str,
        *,
        extra_headers: dict[str, str] | None = None,
        allow_gzip: bool = True,
        head_only: bool = False,
    ) -> None:
        payload = body
        use_gzip = allow_gzip and self._accepts_gzip() and len(body) >= GZIP_MIN_BYTES
        if use_gzip:
            payload = gzip.compress(body, compresslevel=6)

        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        elif allow_gzip:
            self.send_header("Vary", "Accept-Encoding")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if not head_only and payload:
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def _send_etag_bytes_response(
        self,
        body: bytes,
        content_type: str,
        *,
        extra_headers: dict[str, str] | None = None,
        allow_gzip: bool = True,
        head_only: bool = False,
    ) -> None:
        use_gzip = allow_gzip and self._accepts_gzip() and len(body) >= GZIP_MIN_BYTES
        content_hash = hashlib.sha256(body).hexdigest()[:16]
        raw_etag = f"{content_hash}{'-gz' if use_gzip else ''}"
        http_etag = format_http_etag(raw_etag)

        if etag_matches_if_none_match(self.headers.get("If-None-Match"), raw_etag):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", http_etag)
            if allow_gzip:
                self.send_header("Vary", "Accept-Encoding")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        hdrs = {"ETag": http_etag}
        if extra_headers:
            hdrs.update(extra_headers)
        self._send_bytes_response(
            HTTPStatus.OK,
            body,
            content_type,
            extra_headers=hdrs,
            allow_gzip=allow_gzip,
            head_only=head_only,
        )

    def _send_json(
        self,
        status: int,
        obj: dict[str, Any],
        *,
        extra_headers: dict[str, str] | None = None,
        allow_gzip: bool = True,
        head_only: bool = False,
    ) -> None:
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        headers = {"Cache-Control": "no-store"}
        if extra_headers:
            headers.update(extra_headers)
        self._send_bytes_response(
            status,
            raw,
            "application/json; charset=utf-8",
            extra_headers=headers,
            allow_gzip=allow_gzip,
            head_only=head_only,
        )

    def _send_unauthorized(self) -> None:
        self._send_json(
            HTTPStatus.UNAUTHORIZED,
            {
                "ok": False,
                "error": "Unauthorized: valid pairing code required",
                "authRequired": True,
            },
            allow_gzip=False,
        )

    def _send_rate_limited(self, retry_after: int) -> None:
        wait_sec = max(1, int(retry_after))
        self._send_json(
            HTTPStatus.TOO_MANY_REQUESTS,
            {
                "ok": False,
                "error": f"Too many failed pairing attempts; retry in {wait_sec}s",
                "retryAfter": wait_sec,
            },
            extra_headers={"Retry-After": str(wait_sec)},
            allow_gzip=False,
        )

    def _send_csrf_forbidden(self, reason: str) -> None:
        self.close_connection = True
        self._send_json(
            HTTPStatus.FORBIDDEN,
            {"ok": False, "error": reason},
            extra_headers={"Connection": "close"},
            allow_gzip=False,
        )

    def _read_json_body(self) -> tuple[dict[str, Any] | None, str | None, int]:
        cl_hdr = self.headers.get("Content-Length")
        if cl_hdr is None:
            return {}, None, HTTPStatus.OK
        try:
            length = int(cl_hdr.strip())
        except ValueError:
            return None, "Invalid Content-Length header", HTTPStatus.BAD_REQUEST
        if length < 0:
            return None, "Negative Content-Length header", HTTPStatus.BAD_REQUEST
        if length > MAX_API_BODY_BYTES:
            self.close_connection = True
            return None, f"Payload too large (max {MAX_API_BODY_BYTES} bytes)", HTTPStatus.REQUEST_ENTITY_TOO_LARGE
        if length == 0:
            return {}, None, HTTPStatus.OK
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return None, f"Invalid JSON body: {exc}", HTTPStatus.BAD_REQUEST
        if not isinstance(parsed, dict):
            return None, "JSON body must be an object", HTTPStatus.BAD_REQUEST
        return parsed, None, HTTPStatus.OK

    # -------------------------------------------------------------------------
    # REST API Handlers
    # -------------------------------------------------------------------------

    def _handle_api_health(self, query_params: dict[str, list[str]], head_only: bool = False) -> None:
        is_lb = self._client_is_loopback()
        auth_required = bool(self.cfg.lan_enabled and self.cfg.pair_code and not is_lb)
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        authenticated = auth_status == "ok"
        effective_https = self._effective_scheme() == "https"

        # Unauthenticated non-loopback LAN clients get minimal fields only & skip multi-MiB disk reads
        if not is_lb and not authenticated:
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "lanEnabled": self.cfg.lan_enabled,
                    "authRequired": auth_required,
                    "authenticated": False,
                    "https": effective_https,
                    "port": self.cfg.port,
                },
                allow_gzip=False,
                head_only=head_only,
            )
            return

        has_dict, has_papers, has_mp3 = self.cfg.detect_assets()

        notebook_id = ""
        state_updated_at = ""
        etag = ""
        snap: dict[str, Any] = {}
        if (self.cfg.profile_dir / "meta.json").is_file():
            try:
                with self.cfg.state_lock:
                    snap = call_get_profile_state_snapshot(self.cfg.profile_dir)
                notebook_id = str(snap.get("notebookId") or "")
                state_updated_at = str(snap.get("stateUpdatedAt") or "")
                etag = str(snap.get("etag") or "")
            except Exception:
                snap = {}

        disk_stats, baked_html_stats = self.cfg.build_disk_and_baked_stats(snap)

        with self.cfg._lan_lock:
            snap_mdns_host = self.cfg.mdns_host
            snap_lan_url = self.cfg.lan_url
            snap_lan_ip_url = self.cfg.lan_ip_url
            snap_lan_ip_urls = list(self.cfg.lan_ip_urls)
            snap_qr_svg = self.cfg.qr_svg
            snap_ca_install_url = self.cfg.ca_install_url
            snap_ca_qr_svg = self.cfg.ca_qr_svg

        resp: dict[str, Any] = {
            "ok": True,
            "profile": self.cfg.profile,
            "notebookId": notebook_id,
            "stateUpdatedAt": state_updated_at,
            "lastMeaningfulEditAt": disk_stats["lastMeaningfulEditAt"],
            "etag": etag,
            "lanEnabled": self.cfg.lan_enabled,
            "mdnsHost": snap_mdns_host,
            "lanUrl": snap_lan_url,
            "lanIpUrl": snap_lan_ip_url,
            "lanIpUrls": snap_lan_ip_urls,
            "isLoopback": is_lb,
            "authRequired": auth_required,
            "authenticated": authenticated,
            "hasDict": has_dict,
            "hasPapers": has_papers,
            "hasMp3": has_mp3,
            "https": effective_https,
            "ipv6": bool(self.cfg.ipv6_enabled),
            "port": self.cfg.port,
            "diskStats": disk_stats,
            "bakedHtmlStats": baked_html_stats,
            **self.cfg.get_speech_assess_status(),
        }
        # Only expose pairCode, qrSvg, and CA install URL/QR to loopback clients (prevent LAN credential theft)
        if is_lb:
            resp["pairCode"] = self.cfg.pair_code if self.cfg.lan_enabled else None
            resp["qrSvg"] = snap_qr_svg
            if snap_ca_install_url:
                resp["caInstallUrl"] = snap_ca_install_url
            if snap_ca_qr_svg:
                resp["caQrSvg"] = snap_ca_qr_svg

        refresh_cookie = bool(self.cfg.auth_cookie_value and (should_set_cookie or (authenticated and not is_lb)))
        extra_hdrs = {"Set-Cookie": self._build_auth_set_cookie_header()} if refresh_cookie else None
        self._send_json(HTTPStatus.OK, resp, extra_headers=extra_hdrs, head_only=head_only)

    def _handle_api_pair(self, query_params: dict[str, list[str]]) -> None:
        ct = (self.headers.get("Content-Type") or "").lower()
        body_obj: dict[str, Any] = {}
        is_form = "application/x-www-form-urlencoded" in ct
        if is_form:
            cl_hdr = self.headers.get("Content-Length") or "0"
            try:
                length = int(cl_hdr.strip())
            except ValueError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid Content-Length"}, allow_gzip=False)
                return
            if length < 0 or length > 4096:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid form payload size"}, allow_gzip=False)
                return
            raw = self.rfile.read(length).decode("utf-8", errors="replace") if length > 0 else ""
            form_qs = urllib.parse.parse_qs(raw)
            body_obj = {k: (v[0] if v else "") for k, v in form_qs.items()}
        else:
            parsed, err, err_status = self._read_json_body()
            if err is not None or parsed is None:
                self._send_json(err_status, {"ok": False, "error": err or "Invalid request"}, allow_gzip=False)
                return
            body_obj = parsed

        # Accept `code`, `token`, or `pairCode` in JSON/form body for in-app PWA pairing compatibility
        auth_body = dict(body_obj)
        if not (isinstance(auth_body.get("token"), str) and auth_body["token"].strip()):
            for alias in ("code", "pairCode"):
                raw_alias = auth_body.get(alias)
                if isinstance(raw_alias, str) and raw_alias.strip():
                    auth_body["token"] = raw_alias.strip()
                    break
                if isinstance(raw_alias, int) and not isinstance(raw_alias, bool):
                    auth_body["token"] = str(raw_alias)
                    break

        auth_status, retry_after, _should_set_cookie = self._check_auth_status(query_params, body_obj=auth_body)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_json(
                HTTPStatus.UNAUTHORIZED,
                {"ok": False, "error": "配对码不正确，请核对电脑端显示的 6 位配对码", "authRequired": True},
                allow_gzip=False,
            )
            return

        next_raw = str(body_obj.get("next") or "").strip()
        redirect_path = (
            next_raw
            if next_raw.startswith("/") and not next_raw.startswith("//")
            else f"/{self.cfg.entry_file}"
        )
        cookie_hdr = self._build_auth_set_cookie_header() if self.cfg.auth_cookie_value else ""
        if is_form:
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", redirect_path)
            if cookie_hdr:
                self.send_header("Set-Cookie", cookie_hdr)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        extra = {"Set-Cookie": cookie_hdr} if cookie_hdr else None
        self._send_json(
            HTTPStatus.OK,
            {"ok": True, "authenticated": True, "redirect": redirect_path},
            extra_headers=extra,
            allow_gzip=False,
        )

    def _handle_api_qr_svg(self, query_params: dict[str, list[str]], head_only: bool = False) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return
        extra = {"Cache-Control": "no-store"}
        if should_set_cookie:
            extra["Set-Cookie"] = self._build_auth_set_cookie_header()
        with self.cfg._lan_lock:
            qr_svg_bytes = self.cfg.qr_svg.encode("utf-8")
        self._send_bytes_response(
            HTTPStatus.OK,
            qr_svg_bytes,
            "image/svg+xml; charset=utf-8",
            extra_headers=extra,
            allow_gzip=True,
            head_only=head_only,
        )

    def _handle_api_state(self, query_params: dict[str, list[str]], head_only: bool = False) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return
        if not (self.cfg.profile_dir / "meta.json").is_file():
            self._send_json(
                HTTPStatus.SERVICE_UNAVAILABLE,
                {"ok": False, "error": f"Profile data not found for '{self.cfg.profile}'"},
                allow_gzip=False,
            )
            return

        inc_content_raw = (query_params.get("includeContent") or [""])[0].strip().lower()
        include_content = inc_content_raw in ("1", "true", "yes")
        since_raw = (query_params.get("since") or [""])[0].strip() or None
        note_ids_raw = (query_params.get("noteIds") or [""])[0].strip()
        kb_ids_raw = (query_params.get("kbIds") or [""])[0].strip()
        note_ids = [x.strip() for x in note_ids_raw.split(",") if x.strip()] if note_ids_raw else None
        kb_ids = [x.strip() for x in kb_ids_raw.split(",") if x.strip()] if kb_ids_raw else None

        try:
            with self.cfg.state_lock:
                snap = call_get_profile_state_snapshot(
                    self.cfg.profile_dir,
                    include_content=include_content,
                    since=since_raw,
                    note_ids=note_ids,
                    kb_ids=kb_ids,
                )
        except Exception as exc:
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": f"Failed to read profile state: {exc}"},
                allow_gzip=False,
            )
            return

        raw_etag = str(snap.get("etag") or "")
        etag_for_http = raw_etag
        if raw_etag and include_content:
            if since_raw or note_ids or kb_ids:
                flt_sig = hashlib.sha256(
                    f"{since_raw or ''}|{','.join(sorted(note_ids or []))}|{','.join(sorted(kb_ids or []))}".encode("utf-8")
                ).hexdigest()[:8]
                etag_for_http = f"{raw_etag}-c-{flt_sig}"
            else:
                etag_for_http = f"{raw_etag}-c"
        http_etag = format_http_etag(etag_for_http)
        if http_etag and etag_matches_if_none_match(self.headers.get("If-None-Match"), etag_for_http):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", http_etag)
            self.send_header("Cache-Control", "no-cache")
            if should_set_cookie:
                self.send_header("Set-Cookie", self._build_auth_set_cookie_header())
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        body = {"ok": True, **snap}
        extra = {"Cache-Control": "no-cache"}
        if http_etag:
            extra["ETag"] = http_etag
        if should_set_cookie:
            extra["Set-Cookie"] = self._build_auth_set_cookie_header()
        self._send_json(HTTPStatus.OK, body, extra_headers=extra, head_only=head_only)

    def _handle_api_sync(self, query_params: dict[str, list[str]]) -> None:
        payload, err, err_status = self._read_json_body()
        if err is not None or payload is None:
            self._send_json(err_status, {"ok": False, "error": err or "Invalid request"}, allow_gzip=False)
            return

        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params, body_obj=payload)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        if not (self.cfg.profile_dir / "meta.json").is_file():
            self._send_json(
                HTTPStatus.SERVICE_UNAVAILABLE,
                {"ok": False, "error": f"Profile data not found for '{self.cfg.profile}'"},
                allow_gzip=False,
            )
            return

        # Extract optional baseEtag conflict guard & strip auth token before passing into sync_state
        raw_base_etag = payload.get("baseEtag")
        base_etag = _normalize_etag_token(raw_base_etag) if isinstance(raw_base_etag, str) and raw_base_etag.strip() else ""
        clean_payload = {k: v for k, v in payload.items() if k not in ("token", "baseEtag")}
        is_content_delta = bool(clean_payload.get("contentDelta") is True)
        is_delta = bool(clean_payload.get("delta") is True or is_content_delta)
        return_meta = bool(clean_payload.get("returnMeta") is True)
        incoming_meta = clean_payload.get("meta")
        has_content_flag = bool(clean_payload.get("contentChanged") or is_content_delta)
        has_nonempty_content = any(
            isinstance(clean_payload.get(field), list) and len(clean_payload.get(field)) > 0
            for field in ("notes", "knowledge", "customWords", "packs")
        )
        if not isinstance(incoming_meta, dict) and not has_nonempty_content and not has_content_flag:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Sync payload must include 'meta' object or content fields"},
                allow_gzip=False,
            )
            return

        use_content_path = has_content_flag or has_nonempty_content
        sync_val_err_cls = getattr(sync_state_mod, "SyncValidationError", None) if sync_state_mod is not None else None
        remote_ahead = False
        try:
            with self.cfg.state_lock:
                pre_snap = call_get_profile_state_snapshot(self.cfg.profile_dir)
                pre_etag = _normalize_etag_token(str(pre_snap.get("etag") or ""))
                remote_ahead = bool(base_etag and pre_etag and base_etag != pre_etag)
                if use_content_path:
                    res = call_sync_content_and_meta(self.cfg.profile_dir, clean_payload, delta=is_delta)
                else:
                    res = call_sync_meta_fast_path(self.cfg.profile_dir, incoming_meta or {}, delta=is_delta)
        except Exception as exc:
            if sync_val_err_cls is not None and isinstance(exc, sync_val_err_cls):
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {
                        "ok": False,
                        "error": f"Sync content validation failed: {exc}",
                        "validationErrors": list(getattr(exc, "errors", []))[:10],
                    },
                    allow_gzip=False,
                )
                return
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": f"Sync failed: {exc}"},
                allow_gzip=False,
            )
            return

        raw_etag = str(res.get("etag") or "")
        http_etag = format_http_etag(raw_etag)
        extra: dict[str, str] = {"Cache-Control": "no-store"}
        if http_etag:
            extra["ETag"] = http_etag
        if should_set_cookie:
            extra["Set-Cookie"] = self._build_auth_set_cookie_header()

        if is_delta and not use_content_path and not return_meta:
            resp: dict[str, Any] = {
                "ok": True,
                "delta": True,
                "mode": "delta",
                "changed": bool(res.get("changed", True)),
                "remoteAhead": remote_ahead,
                "etag": raw_etag,
                "stateUpdatedAt": res.get("stateUpdatedAt") or "",
                "lastMeaningfulEditAt": res.get("lastMeaningfulEditAt") or "",
                "srsCount": int(res.get("srsCount") or 0),
                "dailyDays": int(res.get("dailyDays") or 0),
                "customWordCount": int(res.get("customWordCount") or 0),
                "syncedAt": _utc_now_iso(),
            }
            self._send_json(HTTPStatus.OK, resp, extra_headers=extra, allow_gzip=False)
            return

        resp = {
            "ok": True,
            "stateUpdatedAt": res.get("stateUpdatedAt") or "",
            "lastMeaningfulEditAt": res.get("lastMeaningfulEditAt") or "",
            "srsCount": int(res.get("srsCount") or 0),
            "dailyDays": int(res.get("dailyDays") or 0),
            "customWordCount": int(res.get("customWordCount") or 0),
            "remoteAhead": remote_ahead,
            "etag": raw_etag,
            "meta": res.get("meta") or {},
            "syncedAt": _utc_now_iso(),
            "mode": "content" if use_content_path else ("delta" if is_delta else "meta"),
            "changed": bool(res.get("changed", True)),
        }
        if is_delta:
            resp["delta"] = True
        if is_content_delta:
            resp["contentDelta"] = True
        if "customWords" in res:
            resp["customWords"] = res["customWords"]
        if "changedModules" in res:
            resp["changedModules"] = res["changedModules"]
        self._send_json(HTTPStatus.OK, resp, extra_headers=extra)

    def _handle_api_rebuild(self, query_params: dict[str, list[str]]) -> None:
        ct = (self.headers.get("Content-Type") or "").lower()
        if "application/json" not in ct:
            self.close_connection = True
            self._send_json(
                HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
                {"ok": False, "error": "POST /api/rebuild requires Content-Type: application/json"},
                extra_headers={"Connection": "close"},
                allow_gzip=False,
            )
            return

        payload, err, err_status = self._read_json_body()
        if err is not None:
            self._send_json(err_status, {"ok": False, "error": err}, allow_gzip=False)
            return

        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params, body_obj=payload)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        if build_mod is None or not hasattr(build_mod, "build_profile"):
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": "Build module scripts/build.py unavailable"},
                allow_gzip=False,
            )
            return

        force_rebuild = bool(isinstance(payload, dict) and payload.get("force") is True)

        if not self.cfg.rebuild_lock.acquire(blocking=False):
            self._send_json(
                HTTPStatus.CONFLICT,
                {"ok": False, "blocked": False, "busy": True, "error": "Rebuild already in progress"},
                allow_gzip=False,
            )
            return

        try:
            out_path = self.cfg.serve_dir / self.cfg.entry_file
            with self.cfg.state_lock:
                disk_stats, baked_stats = self.cfg.build_disk_and_baked_stats(use_html_cache=False)
                disk_srs = int(disk_stats.get("srsCount") or 0)
                baked_srs = int(baked_stats.get("srsCount") or 0)
                disk_lme = str(disk_stats.get("lastMeaningfulEditAt") or "")
                baked_lme = str(baked_stats.get("lastMeaningfulEditAt") or "")

                is_blocked = (
                    not force_rebuild
                    and (
                        (disk_srs == 0 and baked_srs > 0)
                        or (
                            disk_srs < baked_srs
                            and (not disk_lme or (bool(baked_lme) and _iso_cmp(disk_lme, baked_lme) < 0))
                        )
                    )
                )
                if is_blocked:
                    self._send_json(
                        HTTPStatus.CONFLICT,
                        {
                            "ok": False,
                            "blocked": True,
                            "error": (
                                f"已拦截：磁盘有效进度（{disk_srs} 词）少于已有离线本（{baked_srs} 词），"
                                "防止误覆盖！请先同步或导入完整进度。"
                            ),
                            "diskStats": disk_stats,
                            "bakedHtmlStats": baked_stats,
                        },
                        allow_gzip=False,
                    )
                    return

                ok, target_path, errors = build_mod.build_profile(
                    self.cfg.profile,
                    out_path=out_path,
                    data_dir=self.cfg.data_dir,
                )
            if not ok or target_path is None:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"ok": False, "error": "; ".join(errors) if errors else "Build failed"},
                    allow_gzip=False,
                )
                return
            size_bytes = target_path.stat().st_size if target_path.is_file() else 0
            with self.cfg.state_lock:
                disk_after, baked_after = self.cfg.build_disk_and_baked_stats(use_html_cache=False)
            extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "profile": self.cfg.profile,
                    "outFile": target_path.name,
                    "sizeBytes": size_bytes,
                    "rebuiltAt": _utc_now_iso(),
                    "diskStats": disk_after,
                    "bakedHtmlStats": baked_after,
                },
                extra_headers=extra,
            )
        except Exception as exc:
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": f"Rebuild exception: {exc}"},
                allow_gzip=False,
            )
        finally:
            self.cfg.rebuild_lock.release()

    # -------------------------------------------------------------------------
    # Static File Serving (Gzip + ETag/304 + Strict MP3 Range 206)
    # -------------------------------------------------------------------------

    def _safe_resolve_file(self) -> tuple[Path | None, str]:
        parsed = urllib.parse.urlsplit(self.path)
        rel = urllib.parse.unquote(parsed.path).lstrip("/")
        base_dir = Path(self.directory).resolve()
        target = (base_dir / rel).resolve()
        try:
            rel_path = target.relative_to(base_dir).as_posix()
        except ValueError:
            return None, ""
        if target.is_dir():
            for cand in (self.cfg.entry_file, "ielts-notes.html", "index.html"):
                if (target / cand).is_file():
                    resolved = target / cand
                    return resolved, resolved.relative_to(base_dir).as_posix()
        return (target, rel_path) if target.is_file() else (None, "")

    def _cache_control_for_static(self, rel_posix: str, ext: str) -> str:
        low = rel_posix.lower()
        if (low.startswith("dict/") or low.startswith("papers/") or low == "audio/manifest.js") and ext == ".js":
            return "public, no-cache"
        if low.startswith("audio/") and ext in (".mp3", ".wav", ".m4a", ".ogg"):
            return "public, max-age=604800"
        if ext in (".mp3", ".wav", ".m4a", ".ogg"):
            return "public, max-age=86400"
        if ext in (".html", ".htm") and self.cfg.lan_enabled and self.cfg.profile == "personal":
            return "private, no-cache"
        return "no-cache"

    def _send_range_or_full(self, head_only: bool = False) -> None:
        target, rel_posix = self._safe_resolve_file()
        if target is None:
            if urllib.parse.urlsplit(self.path).path == "/favicon.ico":
                self.send_response(HTTPStatus.NO_CONTENT)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        st = target.stat()
        file_size = st.st_size
        mtime_ns = st.st_mtime_ns
        ext = target.suffix.lower()
        ctype = self.guess_type(str(target)) or "application/octet-stream"
        cache_ctrl = self._cache_control_for_static(rel_posix, ext)
        range_hdr = self.headers.get("Range")

        # 1. Strict HTTP 206 Partial Content Range path (never gzipped!)
        if range_hdr:
            m = RANGE_RE.match(range_hdr.strip())
            if not m:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            start_s, end_s = m.group(1), m.group(2)
            if start_s == "" and end_s == "":
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            if start_s == "":
                suffix_len = int(end_s)
                if suffix_len <= 0:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes */{file_size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                start = max(0, file_size - suffix_len)
                end = file_size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else file_size - 1

            if start >= file_size or end < start:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            end = min(end, file_size - 1)
            length = end - start + 1
            if ext in COMPRESSIBLE_EXTS or file_size <= 2 * 1024 * 1024:
                raw_etag = get_file_content_hash(target, st)
            else:
                raw_etag = f"{mtime_ns:x}-{file_size:x}"

            self.send_response(HTTPStatus.PARTIAL_CONTENT)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", cache_ctrl)
            self.send_header("ETag", format_http_etag(raw_etag))
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            self.send_header("Content-Length", str(length))
            self.end_headers()

            if not head_only:
                self._stream_file_slice(target, start, length)
            return

        # 2. Full file response: optional gzip for text/code assets, NEVER for audio/binary
        can_gzip = (
            ext in COMPRESSIBLE_EXTS
            and ext not in NEVER_COMPRESS_EXTS
            and file_size >= GZIP_MIN_BYTES
            and self._accepts_gzip()
        )
        if ext in COMPRESSIBLE_EXTS or file_size <= 2 * 1024 * 1024:
            content_hash = get_file_content_hash(target, st)
            raw_etag = f"{content_hash}{'-gz' if can_gzip else ''}"
        else:
            raw_etag = f"{mtime_ns:x}-{file_size:x}"
        http_etag = format_http_etag(raw_etag)

        if etag_matches_if_none_match(self.headers.get("If-None-Match"), raw_etag):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", http_etag)
            self.send_header("Cache-Control", cache_ctrl)
            if ext in COMPRESSIBLE_EXTS:
                self.send_header("Vary", "Accept-Encoding")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if can_gzip:
            gz_bytes = self.cfg.get_gzipped_file(target, mtime_ns, file_size)
            self.send_response(HTTPStatus.OK)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", cache_ctrl)
            self.send_header("ETag", http_etag)
            self.send_header("Vary", "Accept-Encoding")
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(gz_bytes)))
            self.end_headers()
            if not head_only:
                try:
                    self.wfile.write(gz_bytes)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
            return

        self.send_response(HTTPStatus.OK)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", cache_ctrl)
        self.send_header("ETag", http_etag)
        if ext in COMPRESSIBLE_EXTS:
            self.send_header("Vary", "Accept-Encoding")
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

    # -------------------------------------------------------------------------
    # HTTP Method Routing
    # -------------------------------------------------------------------------

    def _clean_redirect_without_token(self, parsed: urllib.parse.SplitResult) -> str:
        route = parsed.path or "/"
        pairs = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
        filtered = [(k, v) for k, v in pairs if k != "token"]
        qs = urllib.parse.urlencode(filtered)
        return f"{route}?{qs}" if qs else route

    def _maybe_handle_personal_html_gate(
        self,
        parsed: urllib.parse.SplitResult,
        query_params: dict[str, list[str]],
        head_only: bool,
    ) -> bool:
        """Gate personal HTML on non-loopback LAN clients behind HttpOnly Cookie / 6-digit pair code.

        Returns True if the request has been handled (302 redirect, 401 gate page, or 429 lockout).
        Loopback (127.0.0.1 / ::1) and non-personal profiles always bypass with zero friction.
        """
        if not (
            self.cfg.lan_enabled
            and self.cfg.profile == "personal"
            and self.cfg.pair_code
            and not self._client_is_loopback()
        ):
            return False

        route = parsed.path
        target, _rel_posix = self._safe_resolve_file()
        is_html_route = (
            route in ("/", f"/{self.cfg.entry_file}")
            or (target is not None and target.suffix.lower() in (".html", ".htm"))
        )
        if not is_html_route:
            return False

        has_query_token = "token" in query_params and any(v.strip() for v in query_params.get("token") or [])
        auth_status, retry_after, _should_set_cookie = self._check_auth_status(query_params)

        if auth_status == "rate_limited":
            gate_bytes = build_lan_pair_gate_html(
                self.cfg,
                rate_limited=True,
                retry_after=retry_after,
                next_path=self._clean_redirect_without_token(parsed),
            )
            self._send_bytes_response(
                HTTPStatus.TOO_MANY_REQUESTS,
                gate_bytes,
                "text/html; charset=utf-8",
                extra_headers={
                    "Cache-Control": "no-store",
                    "Retry-After": str(max(1, int(retry_after))),
                },
                allow_gzip=False,
                head_only=head_only,
            )
            return True

        if auth_status == "ok":
            if has_query_token:
                clean_loc = self._clean_redirect_without_token(parsed)
                self.send_response(HTTPStatus.FOUND)
                self.send_header("Location", clean_loc)
                if self.cfg.auth_cookie_value:
                    self.send_header("Set-Cookie", self._build_auth_set_cookie_header())
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return True
            return False

        err_msg = "配对码不正确，请核对电脑端显示的 6 位配对码" if has_query_token else ""
        gate_bytes = build_lan_pair_gate_html(
            self.cfg,
            error_msg=err_msg,
            next_path=self._clean_redirect_without_token(parsed),
        )
        self._send_bytes_response(
            HTTPStatus.UNAUTHORIZED,
            gate_bytes,
            "text/html; charset=utf-8",
            extra_headers={"Cache-Control": "no-store"},
            allow_gzip=False,
            head_only=head_only,
        )
        return True

    def _handle_api_tts(self, query_params: dict[str, list[str]], head_only: bool = False) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        raw_text = ((query_params.get("text") or [""])[0] or "").strip()
        accent = ((query_params.get("accent") or ["en-GB"])[0] or "en-GB").strip()
        if accent not in ("en-GB", "en-US", "en-AU"):
            accent = "en-GB"
        clean = re.sub(r"[\x00-\x1f\x7f]+", " ", raw_text).strip()
        if not clean or len(clean) > 400:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Query parameter 'text' must be 1..400 characters"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        if sys.platform != "win32":
            self._send_json(
                HTTPStatus.NOT_IMPLEMENTED,
                {"ok": False, "error": "Local SAPI5 offline TTS fallback is Windows-only"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        tts_lock = getattr(self.cfg, "_offline_tts_lock", None)
        if tts_lock is None:
            tts_lock = threading.Lock()
            setattr(self.cfg, "_offline_tts_lock", tts_lock)
        tts_sem = getattr(self.cfg, "_offline_tts_sem", None)
        if tts_sem is None:
            tts_sem = threading.Semaphore(2)
            setattr(self.cfg, "_offline_tts_sem", tts_sem)
        cache = getattr(self.cfg, "_offline_tts_cache", None)
        if cache is None:
            cache = {}
            setattr(self.cfg, "_offline_tts_cache", cache)
        cache_key = (accent, clean.lower())
        with tts_lock:
            wav_bytes = cache.get(cache_key)
        if wav_bytes is None:
            import base64 as _b64
            import tempfile as _tmp

            with tts_sem:
                with tts_lock:
                    wav_bytes = cache.get(cache_key)
                if wav_bytes is None:
                    tmp_fd, tmp_wav = _tmp.mkstemp(prefix="folio_tts_", suffix=".wav")
                    os.close(tmp_fd)
                    try:
                        ps_script = (
                            "Add-Type -AssemblyName System.Speech; "
                            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                            "$acc = $env:FOLIO_TTS_ACCENT; "
                            "$voices = $s.GetInstalledVoices() | Where-Object { $_.Enabled }; "
                            "$pick = $voices | Where-Object { $_.VoiceInfo.Culture.Name -ieq $acc } | Select-Object -First 1; "
                            "if (-not $pick) { $pick = $voices | Where-Object { $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1 }; "
                            "if ($pick) { $s.SelectVoice($pick.VoiceInfo.Name) }; "
                            "$s.SetOutputToWaveFile($env:FOLIO_TTS_OUT); "
                            "$s.Speak($env:FOLIO_TTS_TEXT); "
                            "$s.Dispose()"
                        )
                        enc_cmd = _b64.b64encode(ps_script.encode("utf-16-le")).decode("ascii")
                        sub_env = dict(os.environ)
                        sub_env["FOLIO_TTS_TEXT"] = clean
                        sub_env["FOLIO_TTS_ACCENT"] = accent
                        sub_env["FOLIO_TTS_OUT"] = tmp_wav
                        proc = subprocess.run(
                            ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", enc_cmd],
                            env=sub_env,
                            stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE,
                            timeout=10,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                        )
                        if proc.returncode == 0 and os.path.isfile(tmp_wav) and os.path.getsize(tmp_wav) > 44:
                            with open(tmp_wav, "rb") as fh:
                                wav_bytes = fh.read()
                            with tts_lock:
                                if len(cache) >= 64:
                                    try:
                                        cache.pop(next(iter(cache)))
                                    except StopIteration:
                                        pass
                                cache[cache_key] = wav_bytes
                    except Exception:
                        wav_bytes = None
                    finally:
                        try:
                            os.unlink(tmp_wav)
                        except OSError:
                            pass

        if not wav_bytes:
            self._send_json(
                HTTPStatus.SERVICE_UNAVAILABLE,
                {"ok": False, "error": "Local offline TTS unavailable"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        extra = {"Cache-Control": "public, max-age=3600"}
        if should_set_cookie and self.cfg.auth_cookie_value:
            extra["Set-Cookie"] = self._build_auth_set_cookie_header()
        self._send_bytes_response(
            HTTPStatus.OK,
            wav_bytes,
            "audio/wav",
            extra_headers=extra,
            allow_gzip=False,
            head_only=head_only,
        )

    # -------------------------------------------------------------------------
    # Speaking Recording Upload / List / Range-206 Playback API
    # -------------------------------------------------------------------------

    def _recordings_dir(self) -> Path:
        return (self.cfg.profile_dir / "recordings").resolve()

    def _echo_weak_recordings_dir(self) -> Path:
        return (self.cfg.profile_dir / "recordings" / "echo").resolve()

    @staticmethod
    def _is_echo_weak_scope(scope: str, topic_id: str = "", note_id: str = "") -> bool:
        if scope.strip().lower() == "echo_weak":
            return True
        if topic_id.strip().lower().startswith("echo-weak-"):
            return True
        if note_id.strip().lower().startswith("echo-weak-"):
            return True
        return False

    @staticmethod
    def _prune_echo_weak_recordings(echo_dir: Path, max_files: int = MAX_ECHO_WEAK_RECORDINGS) -> tuple[int, int]:
        """Prune oldest recordings in `echo_dir` beyond `max_files`. Returns `(pruned_count, remaining_count)`."""
        if not echo_dir.is_dir():
            return 0, 0
        items: list[tuple[int, str, Path]] = []
        try:
            for p in echo_dir.iterdir():
                if not p.is_file():
                    continue
                fname = p.name
                if fname.startswith(".") or not SAFE_RECORDING_NAME_RE.match(fname):
                    continue
                ext = p.suffix.lstrip(".").lower()
                if ext not in ALLOWED_RECORDING_EXTS:
                    continue
                try:
                    st = p.stat()
                except OSError:
                    continue
                items.append((int(st.st_mtime_ns), fname, p))
        except OSError:
            return 0, 0

        if len(items) <= max_files:
            return 0, len(items)

        items.sort(key=lambda tup: (tup[0], tup[1]))
        to_remove = items[: len(items) - max_files]
        pruned = 0
        for _mtime, _fname, target in to_remove:
            try:
                resolved = target.resolve()
                if _is_path_within(resolved, echo_dir) and resolved.parent == echo_dir:
                    resolved.unlink()
                    pruned += 1
            except OSError:
                pass
        return pruned, len(items) - pruned

    @staticmethod
    def _has_traversal_chars(raw: str) -> bool:
        if not raw:
            return False
        low = raw.lower()
        return (
            ".." in raw
            or "/" in raw
            or "\\" in raw
            or "\x00" in raw
            or "%2f" in low
            or "%5c" in low
            or "%2e" in low
        )

    @staticmethod
    def _parse_recording_filename_meta(filename: str) -> tuple[str, str]:
        stem = Path(filename).stem
        parts = stem.split("__")
        if len(parts) >= 2:
            return parts[0], parts[1]
        return "", ""

    def _serve_raw_file_with_range(
        self,
        target: Path,
        *,
        ctype: str,
        cache_ctrl: str,
        head_only: bool = False,
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        st = target.stat()
        file_size = st.st_size
        mtime_ns = st.st_mtime_ns
        raw_etag = f"{mtime_ns:x}-{file_size:x}"
        http_etag = format_http_etag(raw_etag)
        range_hdr = self.headers.get("Range")

        if range_hdr:
            m = RANGE_RE.match(range_hdr.strip())
            if not m:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            start_s, end_s = m.group(1), m.group(2)
            if start_s == "" and end_s == "":
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            if start_s == "":
                suffix_len = int(end_s)
                if suffix_len <= 0:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes */{file_size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                start = max(0, file_size - suffix_len)
                end = file_size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else file_size - 1

            if start >= file_size or end < start:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes */{file_size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            end = min(end, file_size - 1)
            length = end - start + 1

            self.send_response(HTTPStatus.PARTIAL_CONTENT)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", cache_ctrl)
            self.send_header("ETag", http_etag)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.send_header("Content-Length", str(length))
            self.end_headers()
            if not head_only:
                self._stream_file_slice(target, start, length)
            return

        if etag_matches_if_none_match(self.headers.get("If-None-Match"), raw_etag):
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", http_etag)
            self.send_header("Cache-Control", cache_ctrl)
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        self.send_response(HTTPStatus.OK)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", cache_ctrl)
        self.send_header("ETag", http_etag)
        self.send_header("Content-Type", ctype)
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(file_size))
        self.end_headers()
        if not head_only:
            self._stream_file_slice(target, 0, file_size)

    def _reject_upload_early(
        self,
        status: int,
        obj: dict[str, Any],
        *,
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        """Close keep-alive cleanly when rejecting a raw POST body before reading it."""
        try:
            cl_raw = self.headers.get("Content-Length")
            cl_int = int(cl_raw.strip()) if cl_raw else 0
            if 0 < cl_int <= 65536:
                self.rfile.read(cl_int)
        except Exception:
            pass
        self.close_connection = True
        hdrs = {"Connection": "close"}
        if extra_headers:
            hdrs.update(extra_headers)
        self._send_json(status, obj, extra_headers=hdrs, allow_gzip=False)

    def _handle_api_speaking_recording_upload(self, query_params: dict[str, list[str]]) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            wait_sec = max(1, int(retry_after))
            self._reject_upload_early(
                HTTPStatus.TOO_MANY_REQUESTS,
                {
                    "ok": False,
                    "error": f"Too many failed pairing attempts; retry in {wait_sec}s",
                    "retryAfter": wait_sec,
                },
                extra_headers={"Retry-After": str(wait_sec)},
            )
            return
        if auth_status != "ok":
            self._reject_upload_early(
                HTTPStatus.UNAUTHORIZED,
                {
                    "ok": False,
                    "error": "Unauthorized: valid pairing code required",
                    "authRequired": True,
                },
            )
            return

        cl_hdr = self.headers.get("Content-Length")
        if cl_hdr is None:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Missing Content-Length header for recording upload"},
            )
            return
        try:
            length = int(cl_hdr.strip())
        except ValueError:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid Content-Length header"},
            )
            return
        if length <= 0:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Recording audio body must not be empty"},
            )
            return
        if length > MAX_RECORDING_UPLOAD_BYTES:
            self.close_connection = True
            self._send_json(
                HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                {
                    "ok": False,
                    "error": f"Recording exceeds max size ({MAX_RECORDING_UPLOAD_BYTES // (1024 * 1024)} MiB)",
                },
                extra_headers={"Connection": "close"},
                allow_gzip=False,
            )
            return

        raw_ct = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if raw_ct and raw_ct not in RECORDING_MIME_TO_EXT and raw_ct != "application/octet-stream":
            self._reject_upload_early(
                HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
                {"ok": False, "error": f"Unsupported audio Content-Type: {raw_ct}"},
            )
            return

        note_id = ((query_params.get("noteId") or [""])[0] or "").strip()
        slot_key = ((query_params.get("slotKey") or [""])[0] or "").strip()
        scope_raw = ((query_params.get("scope") or [""])[0] or "").strip().lower()
        topic_id = ((query_params.get("topicId") or [""])[0] or "").strip()
        word_raw = ((query_params.get("word") or [""])[0] or "").strip()
        ts_raw = ((query_params.get("ts") or [""])[0] or "").strip()
        ext_raw = ((query_params.get("ext") or [""])[0] or "").strip().lstrip(".").lower()
        custom_fn = ((query_params.get("filename") or [""])[0] or "").strip()

        for field_name, field_val in (
            ("noteId", note_id),
            ("slotKey", slot_key),
            ("scope", scope_raw),
            ("topicId", topic_id),
            ("word", word_raw),
            ("ts", ts_raw),
            ("ext", ext_raw),
            ("filename", custom_fn),
        ):
            if self._has_traversal_chars(field_val):
                self._reject_upload_early(
                    HTTPStatus.BAD_REQUEST,
                    {"ok": False, "error": f"Invalid path characters in '{field_name}'"},
                )
                return

        if scope_raw and scope_raw not in ("speaking", "default", "echo_weak"):
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": f"Unsupported recording scope: {scope_raw!r}"},
            )
            return

        is_echo_weak = self._is_echo_weak_scope(scope_raw, topic_id=topic_id, note_id=note_id)

        ext = ext_raw or RECORDING_MIME_TO_EXT.get(raw_ct, "wav")
        if ext not in ALLOWED_RECORDING_EXTS:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": f"Unsupported audio extension: {ext!r}"},
            )
            return

        if custom_fn:
            if custom_fn.startswith(".") or not SAFE_RECORDING_NAME_RE.match(custom_fn):
                self._reject_upload_early(
                    HTTPStatus.BAD_REQUEST,
                    {"ok": False, "error": "Invalid recording filename"},
                )
                return
            fn_ext = Path(custom_fn).suffix.lstrip(".").lower()
            if fn_ext not in ALLOWED_RECORDING_EXTS:
                safe_name = f"{custom_fn}.{ext}"
            else:
                safe_name = custom_fn
        else:
            if is_echo_weak:
                raw_primary = topic_id or note_id or (f"echo-weak-{word_raw}" if word_raw else "echo-weak")
                safe_note = re.sub(r"[^A-Za-z0-9_-]+", "_", raw_primary).strip("_")[:48] or "echo-weak"
                safe_slot = re.sub(r"[^A-Za-z0-9_-]+", "_", slot_key).strip("_")[:48]
                if safe_slot.lower().startswith(safe_note.lower() + "_"):
                    safe_slot = safe_slot[len(safe_note) + 1 :].strip("_")
                if not safe_slot:
                    safe_slot = "echo"
                safe_ts = re.sub(r"[^A-Za-z0-9_-]+", "", ts_raw)[:28] if ts_raw else ""
                if not safe_ts:
                    safe_ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%fZ")
                safe_name = f"{safe_note}__{safe_slot}__{safe_ts}.{ext}"
            else:
                safe_note = re.sub(r"[^A-Za-z0-9_-]+", "_", note_id).strip("_")[:48] or "speaking"
                safe_slot = re.sub(r"[^A-Za-z0-9_-]+", "_", slot_key).strip("_")[:48]
                if safe_slot.lower().startswith(safe_note.lower() + "_"):
                    safe_slot = safe_slot[len(safe_note) + 1 :].strip("_")
                if not safe_slot:
                    safe_slot = "ALL"
                if ts_raw:
                    safe_ts = re.sub(r"[^A-Za-z0-9_-]+", "", ts_raw)[:24]
                else:
                    safe_ts = ""
                if not safe_ts:
                    safe_ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
                safe_name = f"{safe_note}__{safe_slot}__{safe_ts}.{ext}"

        if (
            not safe_name
            or safe_name.startswith(".")
            or ".." in safe_name
            or not SAFE_RECORDING_NAME_RE.match(safe_name)
        ):
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Sanitized recording filename is invalid"},
            )
            return

        audio_bytes = self.rfile.read(length)
        if not audio_bytes:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Empty audio upload"},
                allow_gzip=False,
            )
            return

        rec_dir = self._echo_weak_recordings_dir() if is_echo_weak else self._recordings_dir()
        pruned_count = 0
        echo_count = 0
        with self.cfg.recordings_lock:
            rec_dir.mkdir(parents=True, exist_ok=True)
            dest_path = (rec_dir / safe_name).resolve()
            if not _is_path_within(dest_path, rec_dir) or dest_path.parent != rec_dir:
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {"ok": False, "error": "Path traversal rejected"},
                    allow_gzip=False,
                )
                return

            if not custom_fn and dest_path.exists():
                stem = Path(safe_name).stem
                safe_name = f"{stem}_{secrets.token_hex(2)}.{ext}"
                dest_path = (rec_dir / safe_name).resolve()

            tmp_path: Path | None = None
            try:
                with tempfile.NamedTemporaryFile(
                    mode="wb",
                    dir=str(rec_dir),
                    prefix=".rec_",
                    suffix=".tmp",
                    delete=False,
                ) as fh:
                    tmp_path = Path(fh.name)
                    fh.write(audio_bytes)
                    fh.flush()
                    try:
                        os.fsync(fh.fileno())
                    except OSError:
                        pass
                os.replace(str(tmp_path), str(dest_path))
                tmp_path = None
            except Exception as exc:
                if tmp_path is not None:
                    try:
                        os.unlink(str(tmp_path))
                    except OSError:
                        pass
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"ok": False, "error": f"Failed to save recording: {exc}"},
                    allow_gzip=False,
                )
                return

            if is_echo_weak:
                try:
                    cur_ns = dest_path.stat().st_mtime_ns
                    if cur_ns <= self.cfg._last_echo_mtime_ns:
                        cur_ns = self.cfg._last_echo_mtime_ns + 1_000_000
                        os.utime(str(dest_path), ns=(cur_ns, cur_ns))
                    self.cfg._last_echo_mtime_ns = cur_ns
                except OSError:
                    pass
                pruned_count, echo_count = self._prune_echo_weak_recordings(
                    rec_dir,
                    max_files=MAX_ECHO_WEAK_RECORDINGS,
                )

        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        if is_echo_weak:
            resp_body: dict[str, Any] = {
                "ok": True,
                "filename": safe_name,
                "relPath": f"data/{self.cfg.profile}/recordings/echo/{safe_name}",
                "playbackUrl": f"/api/speaking/recordings/echo/{safe_name}",
                "scope": "echo_weak",
                "sizeBytes": len(audio_bytes),
                "savedAt": _utc_now_iso(),
                "noteId": note_id,
                "slotKey": slot_key,
                "topicId": topic_id,
                "prunedCount": pruned_count,
                "echoCount": echo_count,
                "echoMax": MAX_ECHO_WEAK_RECORDINGS,
            }
        else:
            resp_body = {
                "ok": True,
                "filename": safe_name,
                "relPath": f"data/{self.cfg.profile}/recordings/{safe_name}",
                "sizeBytes": len(audio_bytes),
                "savedAt": _utc_now_iso(),
                "noteId": note_id,
                "slotKey": slot_key,
            }
        self._send_json(
            HTTPStatus.OK,
            resp_body,
            extra_headers=extra,
            allow_gzip=False,
        )

    def _handle_api_speaking_recordings_list(
        self,
        query_params: dict[str, list[str]],
        head_only: bool = False,
    ) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        scope_raw = ((query_params.get("scope") or [""])[0] or "").strip().lower()
        topic_id = ((query_params.get("topicId") or [""])[0] or "").strip()
        if self._has_traversal_chars(scope_raw) or self._has_traversal_chars(topic_id):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid query parameter"},
                allow_gzip=False,
                head_only=head_only,
            )
            return
        if scope_raw and scope_raw not in ("speaking", "default", "echo_weak"):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": f"Unsupported recording scope: {scope_raw!r}"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        is_echo_weak = self._is_echo_weak_scope(scope_raw, topic_id=topic_id)
        rec_dir = self._echo_weak_recordings_dir() if is_echo_weak else self._recordings_dir()
        rel_prefix = (
            f"data/{self.cfg.profile}/recordings/echo"
            if is_echo_weak
            else f"data/{self.cfg.profile}/recordings"
        )
        entries: list[tuple[int, str, dict[str, Any]]] = []
        if rec_dir.is_dir():
            try:
                for p in rec_dir.iterdir():
                    if not p.is_file():
                        continue
                    fname = p.name
                    if fname.startswith(".") or not SAFE_RECORDING_NAME_RE.match(fname):
                        continue
                    ext = p.suffix.lstrip(".").lower()
                    if ext not in ALLOWED_RECORDING_EXTS:
                        continue
                    try:
                        st = p.stat()
                    except OSError:
                        continue
                    n_id, s_key = self._parse_recording_filename_meta(fname)
                    mtime_iso = datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                    item: dict[str, Any] = {
                        "filename": fname,
                        "relPath": f"{rel_prefix}/{fname}",
                        "sizeBytes": int(st.st_size),
                        "mtime": mtime_iso,
                        "noteId": n_id,
                        "slotKey": s_key,
                    }
                    if is_echo_weak:
                        item["scope"] = "echo_weak"
                        item["playbackUrl"] = f"/api/speaking/recordings/echo/{fname}"
                    entries.append((int(st.st_mtime_ns), fname, item))
            except OSError:
                pass

        entries.sort(key=lambda tup: (tup[0], tup[1]), reverse=True)
        limit = MAX_ECHO_WEAK_RECORDINGS if is_echo_weak else 50
        items = [tup[2] for tup in entries[:limit]]
        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        out_payload: dict[str, Any] = {"ok": True, "recordings": items, "count": len(items)}
        if is_echo_weak:
            out_payload["scope"] = "echo_weak"
            out_payload["maxRecordings"] = MAX_ECHO_WEAK_RECORDINGS
        self._send_json(
            HTTPStatus.OK,
            out_payload,
            extra_headers=extra,
            head_only=head_only,
        )

    def _handle_api_speaking_recording_get(
        self,
        route: str,
        query_params: dict[str, list[str]],
        head_only: bool = False,
    ) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        raw_tail = route[len("/api/speaking/recordings/") :]
        scope_raw = ((query_params.get("scope") or [""])[0] or "").strip().lower()
        is_echo_weak = False
        if raw_tail.startswith("echo/"):
            is_echo_weak = True
            raw_tail = raw_tail[len("echo/") :]
        elif scope_raw == "echo_weak":
            is_echo_weak = True

        if not raw_tail or self._has_traversal_chars(raw_tail):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid recording filename"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        decoded_name = urllib.parse.unquote(raw_tail)
        if (
            not decoded_name
            or decoded_name.startswith(".")
            or self._has_traversal_chars(decoded_name)
            or not SAFE_RECORDING_NAME_RE.match(decoded_name)
        ):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid recording filename"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        ext = Path(decoded_name).suffix.lstrip(".").lower()
        if ext not in ALLOWED_RECORDING_EXTS:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Unsupported recording extension"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        rec_dir = self._echo_weak_recordings_dir() if is_echo_weak else self._recordings_dir()
        target = (rec_dir / decoded_name).resolve()
        if not _is_path_within(target, rec_dir) or target.parent != rec_dir:
            self._send_json(
                HTTPStatus.FORBIDDEN,
                {"ok": False, "error": "Path traversal rejected"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        if not target.is_file():
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"ok": False, "error": "Recording not found"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        ctype = RECORDING_EXT_TO_MIME.get(ext, "application/octet-stream")
        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        self._serve_raw_file_with_range(
            target,
            ctype=ctype,
            cache_ctrl="private, no-cache",
            head_only=head_only,
            extra_headers=extra,
        )

    @staticmethod
    def _count_echo_weak_recordings(echo_dir: Path) -> int:
        if not echo_dir.is_dir():
            return 0
        count = 0
        try:
            for p in echo_dir.iterdir():
                if not p.is_file():
                    continue
                fname = p.name
                if fname.startswith(".") or not SAFE_RECORDING_NAME_RE.match(fname):
                    continue
                ext = p.suffix.lstrip(".").lower()
                if ext not in ALLOWED_RECORDING_EXTS:
                    continue
                count += 1
        except OSError:
            return 0
        return count

    def _handle_api_speaking_recording_echo_delete(
        self,
        route: str,
        query_params: dict[str, list[str]],
    ) -> None:
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            self._send_rate_limited(retry_after)
            return
        if auth_status != "ok":
            self._send_unauthorized()
            return

        raw_tail = route[len("/api/speaking/recordings/echo/") :]
        if not raw_tail or self._has_traversal_chars(raw_tail):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid recording filename"},
                allow_gzip=False,
            )
            return

        decoded_name = urllib.parse.unquote(raw_tail)
        if (
            not decoded_name
            or decoded_name.startswith(".")
            or self._has_traversal_chars(decoded_name)
            or not SAFE_RECORDING_NAME_RE.match(decoded_name)
        ):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid recording filename"},
                allow_gzip=False,
            )
            return

        ext = Path(decoded_name).suffix.lstrip(".").lower()
        if ext not in ALLOWED_RECORDING_EXTS:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Unsupported recording extension"},
                allow_gzip=False,
            )
            return

        echo_dir = self._echo_weak_recordings_dir()
        with self.cfg.recordings_lock:
            target = (echo_dir / decoded_name).resolve()
            if not _is_path_within(target, echo_dir) or target.parent != echo_dir:
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {"ok": False, "error": "Path traversal rejected"},
                    allow_gzip=False,
                )
                return
            if not target.is_file():
                self._send_json(
                    HTTPStatus.NOT_FOUND,
                    {"ok": False, "error": "Recording not found"},
                    allow_gzip=False,
                )
                return
            try:
                target.unlink()
            except OSError as exc:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"ok": False, "error": f"Failed to delete recording: {exc}"},
                    allow_gzip=False,
                )
                return
            remaining_count = self._count_echo_weak_recordings(echo_dir)

        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        self._send_json(
            HTTPStatus.OK,
            {
                "ok": True,
                "deleted": decoded_name,
                "remainingCount": remaining_count,
            },
            extra_headers=extra,
            allow_gzip=False,
        )

    # -------------------------------------------------------------------------
    # Local Speech Assessment & Verbatim ASR Proxy Endpoints
    # -------------------------------------------------------------------------

    def _parse_speech_audio_request(
        self,
        query_params: dict[str, list[str]],
    ) -> tuple[bytes, str, dict[str, Any], bool] | None:
        """Validate LAN auth, Content-Type, and 15 MiB audio size cap for `/api/speaking/assess` & `/api/speaking/asr`.

        Supports BOTH:
          - Raw audio (`Content-Type: audio/wav`, `audio/x-wav`, `audio/wave`, `application/octet-stream`,
            or other allowed audio MIME) with URL query params and/or `X-Folio-*` headers.
          - JSON (`Content-Type: application/json`) containing `audioBase64` (+ optional metadata & `token`).
        """
        raw_ct = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()

        if raw_ct == "application/json":
            client_ip = self._client_ip()
            if self.cfg.lan_enabled and self.cfg.pair_code and not self._client_is_loopback():
                limited, retry_after = self.cfg.is_ip_rate_limited(client_ip)
                if limited:
                    wait_sec = max(1, int(retry_after))
                    self._reject_upload_early(
                        HTTPStatus.TOO_MANY_REQUESTS,
                        {
                            "ok": False,
                            "error": f"Too many failed pairing attempts; retry in {wait_sec}s",
                            "retryAfter": wait_sec,
                        },
                        extra_headers={"Retry-After": str(wait_sec)},
                    )
                    return None

            parsed, err, err_status = self._read_json_body()
            if err is not None or parsed is None:
                self._send_json(err_status, {"ok": False, "error": err or "Invalid JSON request"}, allow_gzip=False)
                return None

            auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params, body_obj=parsed)
            if auth_status == "rate_limited":
                self._send_rate_limited(retry_after)
                return None
            if auth_status != "ok":
                self._send_unauthorized()
                return None

            raw_b64 = parsed.get("audioBase64")
            if not isinstance(raw_b64, str) or not raw_b64.strip():
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"ok": False, "error": "JSON body must include non-empty 'audioBase64'"},
                    allow_gzip=False,
                )
                return None

            b64_clean = raw_b64.strip()
            audio_mime = str(parsed.get("mimeType") or parsed.get("contentType") or "audio/wav").split(";", 1)[0].strip().lower()
            if b64_clean.startswith("data:") and "," in b64_clean:
                meta_part, b64_clean = b64_clean.split(",", 1)
                mime_cand = meta_part[5:].split(";", 1)[0].strip().lower()
                if mime_cand:
                    audio_mime = mime_cand
            if audio_mime not in RECORDING_MIME_TO_EXT and audio_mime != "application/octet-stream":
                audio_mime = "audio/wav"

            # Fast upper-bound size check before decoding
            if (len(b64_clean) * 3) // 4 > MAX_SPEECH_AUDIO_BYTES + 1024:
                self._send_json(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                    {
                        "ok": False,
                        "error": f"Audio exceeds max size ({MAX_SPEECH_AUDIO_BYTES // (1024 * 1024)} MiB)",
                    },
                    allow_gzip=False,
                )
                return None

            try:
                audio_bytes = base64.b64decode(b64_clean, validate=True)
            except Exception as exc:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"ok": False, "error": f"Invalid audioBase64 payload: {exc}"},
                    allow_gzip=False,
                )
                return None

            if not audio_bytes:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"ok": False, "error": "Decoded audioBase64 payload must not be empty"},
                    allow_gzip=False,
                )
                return None
            if len(audio_bytes) > MAX_SPEECH_AUDIO_BYTES:
                self._send_json(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                    {
                        "ok": False,
                        "error": f"Audio exceeds max size ({MAX_SPEECH_AUDIO_BYTES // (1024 * 1024)} MiB)",
                    },
                    allow_gzip=False,
                )
                return None
            return audio_bytes, audio_mime, parsed, should_set_cookie

        # Raw audio / octet-stream branch (check auth & size before reading body)
        auth_status, retry_after, should_set_cookie = self._check_auth_status(query_params)
        if auth_status == "rate_limited":
            wait_sec = max(1, int(retry_after))
            self._reject_upload_early(
                HTTPStatus.TOO_MANY_REQUESTS,
                {
                    "ok": False,
                    "error": f"Too many failed pairing attempts; retry in {wait_sec}s",
                    "retryAfter": wait_sec,
                },
                extra_headers={"Retry-After": str(wait_sec)},
            )
            return None
        if auth_status != "ok":
            self._reject_upload_early(
                HTTPStatus.UNAUTHORIZED,
                {
                    "ok": False,
                    "error": "Unauthorized: valid pairing code required",
                    "authRequired": True,
                },
            )
            return None

        cl_hdr = self.headers.get("Content-Length")
        if cl_hdr is None:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Missing Content-Length header for audio payload"},
            )
            return None
        try:
            length = int(cl_hdr.strip())
        except ValueError:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Invalid Content-Length header"},
            )
            return None
        if length <= 0:
            self._reject_upload_early(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Audio body must not be empty"},
            )
            return None
        if length > MAX_SPEECH_AUDIO_BYTES:
            self.close_connection = True
            self._send_json(
                HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                {
                    "ok": False,
                    "error": f"Audio exceeds max size ({MAX_SPEECH_AUDIO_BYTES // (1024 * 1024)} MiB)",
                },
                extra_headers={"Connection": "close"},
                allow_gzip=False,
            )
            return None

        if raw_ct and raw_ct not in RECORDING_MIME_TO_EXT and raw_ct != "application/octet-stream":
            self._reject_upload_early(
                HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
                {"ok": False, "error": f"Unsupported Content-Type: {raw_ct}"},
            )
            return None

        audio_bytes = self.rfile.read(length)
        if not audio_bytes:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Empty audio body"},
                allow_gzip=False,
            )
            return None
        return audio_bytes, (raw_ct or "audio/wav"), {}, should_set_cookie

    def _extract_speech_str_field(
        self,
        body_obj: dict[str, Any],
        query_params: dict[str, list[str]],
        key: str,
        header_name: str,
        default: str = "",
    ) -> str:
        val = body_obj.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
        q_vals = query_params.get(key)
        if q_vals and q_vals[0].strip():
            return q_vals[0].strip()
        h_val = (self.headers.get(header_name) or "").strip()
        if h_val:
            return h_val
        return default

    def _extract_speech_phrases(
        self,
        body_obj: dict[str, Any],
        query_params: dict[str, list[str]],
    ) -> list[str]:
        raw = body_obj.get("targetPhrases")
        if isinstance(raw, list):
            return [str(x).strip() for x in raw if isinstance(x, str) and x.strip()][:100]
        if isinstance(raw, str) and raw.strip():
            q_list = [raw.strip()]
        else:
            q_vals = query_params.get("targetPhrases") or []
            if not q_vals:
                hdr = (self.headers.get("X-Folio-Target-Phrases") or "").strip()
                q_list = [hdr] if hdr else []
            else:
                q_list = [v.strip() for v in q_vals if v.strip()]
        out: list[str] = []
        for item in q_list:
            if item.startswith("["):
                try:
                    arr = json.loads(item)
                    if isinstance(arr, list):
                        for elem in arr:
                            if isinstance(elem, str) and elem.strip():
                                out.append(elem.strip())
                        continue
                except Exception:
                    pass
            if "|" in item:
                out.extend(p.strip() for p in item.split("|") if p.strip())
            else:
                out.append(item)
        return out[:100]

    def _extract_speech_bool_field(
        self,
        body_obj: dict[str, Any],
        query_params: dict[str, list[str]],
        key: str,
        header_name: str,
        default: bool = True,
    ) -> bool:
        val = body_obj.get(key)
        if isinstance(val, bool):
            return val
        if isinstance(val, (int, float)):
            return bool(val)
        raw_str = ""
        if isinstance(val, str) and val.strip():
            raw_str = val.strip().lower()
        else:
            q_vals = query_params.get(key)
            if q_vals and q_vals[0].strip():
                raw_str = q_vals[0].strip().lower()
            else:
                raw_str = (self.headers.get(header_name) or "").strip().lower()
        if not raw_str:
            return default
        if raw_str in ("0", "false", "no", "off"):
            return False
        if raw_str in ("1", "true", "yes", "on"):
            return True
        return default

    def _handle_api_speaking_assess(self, query_params: dict[str, list[str]]) -> None:
        parsed_req = self._parse_speech_audio_request(query_params)
        if parsed_req is None:
            return
        audio_bytes, audio_mime, body_obj, should_set_cookie = parsed_req

        target_text = self._extract_speech_str_field(body_obj, query_params, "targetText", "X-Folio-Target-Text", "")
        accent = self._extract_speech_str_field(body_obj, query_params, "accent", "X-Folio-Accent", "en-GB")
        target_ipa = self._extract_speech_str_field(body_obj, query_params, "targetIpa", "X-Folio-Target-Ipa", "")
        mode = self._extract_speech_str_field(body_obj, query_params, "mode", "X-Folio-Mode", "")

        status, resp_obj = self.cfg.speech_worker.request_assess(
            audio_bytes,
            content_type=audio_mime,
            target_text=target_text,
            accent=accent,
            target_ipa=target_ipa,
            mode=mode,
        )
        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        self._send_json(status, resp_obj, extra_headers=extra, allow_gzip=False)

    def _handle_api_speaking_asr(self, query_params: dict[str, list[str]]) -> None:
        parsed_req = self._parse_speech_audio_request(query_params)
        if parsed_req is None:
            return
        audio_bytes, audio_mime, body_obj, should_set_cookie = parsed_req

        accent = self._extract_speech_str_field(body_obj, query_params, "accent", "X-Folio-Accent", "en-GB")
        prompt = self._extract_speech_str_field(body_obj, query_params, "prompt", "X-Folio-Prompt", "")
        target_phrases = self._extract_speech_phrases(body_obj, query_params)
        preserve_disfluencies = self._extract_speech_bool_field(
            body_obj,
            query_params,
            "preserveDisfluencies",
            "X-Folio-Preserve-Disfluencies",
            default=True,
        )

        status, resp_obj = self.cfg.speech_worker.request_asr(
            audio_bytes,
            content_type=audio_mime,
            accent=accent,
            prompt=prompt,
            target_phrases=target_phrases,
            preserve_disfluencies=preserve_disfluencies,
        )
        extra = {"Set-Cookie": self._build_auth_set_cookie_header()} if should_set_cookie else None
        self._send_json(status, resp_obj, extra_headers=extra, allow_gzip=False)

    def _dispatch_get_head(self, head_only: bool) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        route = parsed.path
        query_params = urllib.parse.parse_qs(parsed.query)

        if route == "/api/health":
            self._handle_api_health(query_params, head_only=head_only)
            return
        if route == "/api/qr.svg":
            self._handle_api_qr_svg(query_params, head_only=head_only)
            return
        if route == "/api/state":
            self._handle_api_state(query_params, head_only=head_only)
            return
        if route == "/api/tts":
            self._handle_api_tts(query_params, head_only=head_only)
            return
        if route == "/api/speaking/recordings":
            self._handle_api_speaking_recordings_list(query_params, head_only=head_only)
            return
        if route.startswith("/api/speaking/recordings/"):
            self._handle_api_speaking_recording_get(route, query_params, head_only=head_only)
            return
        if route == "/manifest.webmanifest":
            self._send_etag_bytes_response(
                self.cfg.pwa_manifest_bytes,
                "application/manifest+json; charset=utf-8",
                extra_headers={"Cache-Control": "no-cache"},
                allow_gzip=True,
                head_only=head_only,
            )
            return
        if route == "/icon.svg":
            self._send_etag_bytes_response(
                self.cfg.pwa_icon_bytes,
                "image/svg+xml; charset=utf-8",
                extra_headers={"Cache-Control": "public, max-age=86400"},
                allow_gzip=True,
                head_only=head_only,
            )
            return
        if route == "/icon-180.png":
            self._send_etag_bytes_response(
                self.cfg.pwa_icon_png_bytes,
                "image/png",
                extra_headers={"Cache-Control": "public, max-age=86400"},
                allow_gzip=False,
                head_only=head_only,
            )
            return
        if route == "/sw.js":
            self._send_etag_bytes_response(
                self.cfg.get_pwa_sw_bytes(),
                "application/javascript; charset=utf-8",
                extra_headers={
                    "Cache-Control": "no-cache",
                    "Service-Worker-Allowed": "/",
                },
                allow_gzip=True,
                head_only=head_only,
            )
            return
        if route.startswith("/api/"):
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"ok": False, "error": f"Unknown API endpoint: {route}"},
                allow_gzip=False,
                head_only=head_only,
            )
            return

        if self._maybe_handle_personal_html_gate(parsed, query_params, head_only=head_only):
            return

        self._send_range_or_full(head_only=head_only)

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch_get_head(head_only=False)

    def do_HEAD(self) -> None:  # noqa: N802
        self._dispatch_get_head(head_only=True)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlsplit(self.path)
        route = parsed.path
        query_params = urllib.parse.parse_qs(parsed.query)

        if route.startswith("/api/"):
            csrf_ok, csrf_err = self._check_post_csrf()
            if not csrf_ok:
                # Drain small unread POST bodies before closing so Windows loopback does not emit TCP RST (WinError 10053).
                try:
                    cl_raw = self.headers.get("Content-Length")
                    cl_int = int(cl_raw) if cl_raw else 0
                    if 0 < cl_int <= 65536:
                        self.rfile.read(cl_int)
                except Exception:
                    pass
                self._send_csrf_forbidden(csrf_err)
                return

        if route == "/api/sync":
            self._handle_api_sync(query_params)
            return
        if route == "/api/rebuild":
            self._handle_api_rebuild(query_params)
            return
        if route == "/api/pair":
            self._handle_api_pair(query_params)
            return
        if route == "/api/speaking/recordings":
            self._handle_api_speaking_recording_upload(query_params)
            return
        if route == "/api/speaking/assess":
            self._handle_api_speaking_assess(query_params)
            return
        if route == "/api/speaking/asr":
            self._handle_api_speaking_asr(query_params)
            return
        if route.startswith("/api/"):
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"ok": False, "error": f"Unknown API endpoint: {route}"},
                allow_gzip=False,
            )
            return
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED, "POST not allowed for static resources")

    def do_DELETE(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlsplit(self.path)
        route = parsed.path
        query_params = urllib.parse.parse_qs(parsed.query)

        if route.startswith("/api/"):
            csrf_ok, csrf_err = self._check_post_csrf()
            if not csrf_ok:
                try:
                    cl_raw = self.headers.get("Content-Length")
                    cl_int = int(cl_raw) if cl_raw else 0
                    if 0 < cl_int <= 65536:
                        self.rfile.read(cl_int)
                except Exception:
                    pass
                self._send_csrf_forbidden(csrf_err)
                return

        if route.startswith("/api/speaking/recordings/echo/"):
            self._handle_api_speaking_recording_echo_delete(route, query_params)
            return
        if route.startswith("/api/"):
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"ok": False, "error": f"Unknown API endpoint: {route}"},
                allow_gzip=False,
            )
            return
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED, "DELETE not allowed for static resources")


# =============================================================================
# Windows Firewall Private & Root CA Startup Diagnostics + --fix-win-env
# =============================================================================


def _win_firewall_rule_allows_tcp_port(rule_val: str, port: int, exe_norm: str) -> bool:
    """Parse a Windows FirewallRules registry string and test whether it allows inbound TCP `port` on Private."""
    tokens = str(rule_val or "").split("|")
    action = ""
    active = ""
    direction = ""
    protocol = ""
    app_path = ""
    profiles: set[str] = set()
    lports: list[str] = []

    for tok in tokens:
        if "=" not in tok:
            continue
        k, v = tok.split("=", 1)
        kl = k.strip().lower()
        vl = v.strip()
        if kl == "action":
            action = vl.lower()
        elif kl == "active":
            active = vl.lower()
        elif kl == "dir":
            direction = vl.lower()
        elif kl == "protocol":
            protocol = vl.lower()
        elif kl == "profile":
            profiles.add(vl.lower())
        elif kl == "lport":
            lports.append(vl)
        elif kl == "app":
            app_path = vl

    if action != "allow" or active != "true" or direction != "in":
        return False
    # Empty Profile list in Windows Firewall registry means Any (Domain + Private + Public)
    if profiles and "private" not in profiles and "any" not in profiles:
        return False
    if protocol and protocol not in ("6", "tcp", "any"):
        return False

    target_str = str(int(port))
    if lports:
        for lp in lports:
            lp_clean = lp.strip()
            if lp_clean == target_str or lp_clean.lower() == "any":
                return True
            if "-" in lp_clean:
                lo_s, _, hi_s = lp_clean.partition("-")
                if lo_s.isdigit() and hi_s.isdigit() and int(lo_s) <= port <= int(hi_s):
                    return True
        return False

    # No explicit LPort restriction: counts only if unrestricted App or explicitly matches this python.exe
    if not app_path:
        return True
    try:
        expanded = os.path.normcase(os.path.abspath(os.path.expandvars(app_path)))
        return expanded == exe_norm
    except Exception:
        return False


def _check_win_firewall_private_port(port: int) -> bool | None:
    """Fast (~15ms, locale-independent) Windows Registry check for an inbound Private TCP allow rule on `port`."""
    if sys.platform != "win32":
        return None
    try:
        import winreg  # type: ignore
    except ImportError:
        return None

    exe_norm = os.path.normcase(os.path.abspath(sys.executable))
    reg_path = r"SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\FirewallRules"
    try:
        key = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, reg_path)
    except OSError:
        return None
    try:
        idx = 0
        while True:
            try:
                _name, val, _vtype = winreg.EnumValue(key, idx)
                idx += 1
            except OSError:
                break
            if isinstance(val, str) and _win_firewall_rule_allows_tcp_port(val, port, exe_norm):
                return True
        return False
    finally:
        try:
            winreg.CloseKey(key)
        except OSError:
            pass


def _check_win_root_ca_installed(
    subject_cn: str = "IELTS Folio Local Root CA",
    timeout_sec: float = 1.4,
) -> bool | None:
    """Fast (~160ms, non-blocking) check whether `IELTS Folio Local Root CA` exists in `CurrentUser\\Root`."""
    if sys.platform != "win32":
        return None
    try:
        proc = subprocess.run(
            ["certutil", "-user", "-verifystore", "Root", subject_cn],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=max(0.2, float(timeout_sec)),
            check=False,
        )
        return proc.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return None


def diagnose_windows_lan_env(
    port: int,
    ca_port: int | None = None,
    *,
    check_root_ca: bool = True,
    timeout_sec: float = 1.5,
) -> dict[str, Any]:
    """Non-blocking (<= 1.5s) Windows startup diagnostics for Private firewall rule & CurrentUser Root CA."""
    if sys.platform != "win32":
        return {
            "supported": False,
            "firewallPrivateOk": None,
            "rootCaInstalled": None,
        }
    t0 = time.monotonic()
    fw_ok = _check_win_firewall_private_port(port)
    rem = max(0.25, float(timeout_sec) - (time.monotonic() - t0))
    ca_ok = _check_win_root_ca_installed(timeout_sec=rem) if check_root_ca else None
    return {
        "supported": True,
        "port": int(port),
        "caPort": int(ca_port) if ca_port is not None else None,
        "firewallPrivateOk": fw_ok,
        "rootCaInstalled": ca_ok,
    }


def _is_windows_admin() -> bool:
    if sys.platform != "win32":
        return False
    try:
        import ctypes

        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def run_fix_windows_env(
    *,
    profile_dir: Path,
    cert_dir: Path,
    port: int = 8765,
    ca_port: int | None = None,
    lan_ip: str | None = None,
    mdns_host: str | None = None,
) -> int:
    """One-click Windows environment fixer (`--fix-win-env`):
    1) Installs `IELTS Folio Local Root CA` into `CurrentUser\\Root` via `certutil -user -addstore Root`;
    2) Opens Windows Firewall `Private,Public` inbound rules for TCP `port,ca_port` and UDP `5353` (mDNS).
    """
    if sys.platform != "win32":
        print("[INFO] --fix-win-env 仅适用于 Windows 系统。")
        return 0

    import base64

    eff_port = int(port)
    eff_ca_port = int(ca_port) if ca_port is not None else (eff_port + 1)
    tcp_ports = f"{eff_port},{eff_ca_port}" if eff_ca_port != eff_port else f"{eff_port}"

    print("=" * 72)
    print("  IELTS Folio V26.7 · Windows 防火墙与 Root CA 证书一键配置")
    print("=" * 72)

    # 1. Root CA installation into CurrentUser\Root (no admin needed)
    ca_crt = cert_dir / "ca.crt"
    if not ca_crt.is_file():
        print(f"  [1/2] 未检测到本地 Root CA，正在自动生成 ({cert_dir})...")
        try:
            cert_info = ensure_local_https_certs(
                profile_dir,
                lan_ip=lan_ip or detect_lan_ipv4(),
                mdns_host=mdns_host or get_mdns_hostname(),
                certs_dir=cert_dir,
            )
            ca_crt = cert_info["ca_crt"]
        except Exception as exc:
            print(f"  [WARN] 自动生成 Root CA 失败: {exc}")
            ca_crt = Path("")

    ca_ok = False
    if ca_crt and ca_crt.is_file():
        print(f'  [1/2] 正在导入 Root CA 至本机 CurrentUser\\Root: "{ca_crt}"')
        try:
            proc_ca = subprocess.run(
                ["certutil", "-user", "-addstore", "Root", str(ca_crt)],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=30,
                check=False,
            )
            ca_ok = proc_ca.returncode == 0
            if ca_ok:
                print("  [OK]  本机 Root CA 信任安装成功（重启浏览器后访问 HTTPS 即显示绿锁）。")
            else:
                out_txt = (proc_ca.stderr or proc_ca.stdout or b"").decode("mbcs", errors="replace").strip()
                print(f"  [WARN] certutil 返回 {proc_ca.returncode}: {out_txt[:200]}")
        except Exception as exc:
            print(f"  [WARN] certutil 执行异常: {exc}")
    else:
        print("  [SKIP] 未找到 ca.crt，跳过 Root CA 安装。")

    # 2. Windows Firewall Private,Public inbound rules for TCP port(s) & UDP 5353
    fw_ps = (
        'Remove-NetFirewallRule -DisplayName "IELTS Folio LAN" -ErrorAction SilentlyContinue; '
        'Remove-NetFirewallRule -DisplayName "IELTS Folio mDNS" -ErrorAction SilentlyContinue; '
        f'New-NetFirewallRule -DisplayName "IELTS Folio LAN" -Direction Inbound -Protocol TCP -LocalPort {tcp_ports} -Action Allow -Profile Private,Public | Out-Null; '
        'New-NetFirewallRule -DisplayName "IELTS Folio mDNS" -Direction Inbound -Protocol UDP -LocalPort 5353 -Action Allow -Profile Private,Public | Out-Null'
    )
    print(f"  [2/2] 正在放行 Windows 防火墙 (Private,Public): TCP {tcp_ports} + UDP 5353 (mDNS)...")
    fw_ok = False
    try:
        enc = base64.b64encode(fw_ps.encode("utf-16-le")).decode("ascii")
        if _is_windows_admin():
            p_fw = subprocess.run(
                ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", enc],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=30,
                check=False,
            )
            fw_ok = p_fw.returncode == 0
        else:
            print("        (将弹出一次 Windows UAC 管理员授权窗口，请点击「是」完成放行...)")
            elev_cmd = (
                f"$p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru "
                f"-ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','{enc}'; "
                "exit $p.ExitCode"
            )
            p_fw = subprocess.run(
                ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", elev_cmd],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=60,
                check=False,
            )
            fw_ok = p_fw.returncode == 0
    except Exception as exc:
        print(f"  [WARN] 防火墙自动配置未完成: {exc}")

    if fw_ok or _check_win_firewall_private_port(eff_port) is True:
        print(f"  [OK]  Windows 防火墙规则已生效（Private + Public 放行 TCP {tcp_ports} 与 UDP 5353）。")
        fw_ok = True
    else:
        print("  [WARN] 防火墙规则未能自动写入，请以管理员身份打开 PowerShell 手动执行：")
        print(
            f'        New-NetFirewallRule -DisplayName "IELTS Folio LAN" '
            f"-Direction Inbound -Protocol TCP -LocalPort {tcp_ports} -Action Allow -Profile Private,Public"
        )
        print(
            '        New-NetFirewallRule -DisplayName "IELTS Folio mDNS" '
            "-Direction Inbound -Protocol UDP -LocalPort 5353 -Action Allow -Profile Private,Public"
        )

    print("=" * 72)
    return 0 if (ca_ok or fw_ok) else 1


# =============================================================================
# Server Bootstrap & CLI
# =============================================================================


def _is_ipv6_host(host: str) -> bool:
    return ":" in str(host or "")


def _can_bind_ipv6_port(port: int, *, v6only: bool = True) -> bool | None:
    """Return True if IPv6 `::` can bind `port`, False if port busy, None if IPv6 unsupported."""
    if not getattr(socket, "has_ipv6", False):
        return None
    try:
        s6 = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    except OSError:
        return None
    try:
        s6.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if hasattr(socket, "IPPROTO_IPV6") and hasattr(socket, "IPV6_V6ONLY"):
            try:
                s6.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1 if v6only else 0)
            except OSError:
                pass
        s6.bind(("::", port))
        return True
    except OSError as exc:
        import errno as _errno

        if getattr(exc, "errno", None) in (
            getattr(_errno, "EAFNOSUPPORT", -1),
            getattr(_errno, "EPROTONOSUPPORT", -1),
            getattr(_errno, "ENOPROTOOPT", -1),
        ):
            return None
        return False
    finally:
        try:
            s6.close()
        except OSError:
            pass


def find_free_port(host: str, preferred: int, max_tries: int = 35) -> int:
    if _is_ipv6_host(host):
        for port in range(preferred, preferred + max_tries):
            try:
                with socket.socket(socket.AF_INET6, socket.SOCK_STREAM) as s:
                    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                    if hasattr(socket, "IPPROTO_IPV6") and hasattr(socket, "IPV6_V6ONLY"):
                        try:
                            s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0 if host == "::" else 1)
                        except OSError:
                            pass
                    s.bind((host, port))
                    return port
            except OSError:
                continue
        with socket.socket(socket.AF_INET6, socket.SOCK_STREAM) as s:
            s.bind((host, 0))
            return int(s.getsockname()[1])

    fallback_v4_port: int | None = None
    want_v6_pair = host == "0.0.0.0" and getattr(socket, "has_ipv6", False)
    for port in range(preferred, preferred + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((host, port))
            except OSError:
                continue
        if not want_v6_pair:
            return port
        v6_ok = _can_bind_ipv6_port(port, v6only=True)
        if v6_ok is not False:
            return port
        if fallback_v4_port is None:
            fallback_v4_port = port
    if fallback_v4_port is not None:
        return fallback_v4_port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


def resolve_serve_target(profile: str | None, custom_dir: str | None) -> tuple[Path, str, str]:
    """Return `(serve_dir, entry_file, resolved_profile)`."""
    if custom_dir:
        d = Path(custom_dir).resolve()
        entry = "ielts-notes.html" if (d / "ielts-notes.html").is_file() else "index.html"
        resolved_profile = profile or ("demo" if d.name.lower() == "demo" else "personal")
        return d, entry, resolved_profile

    if profile == "demo":
        return DEFAULT_DEMO_DIR, "index.html", "demo"
    if profile == "personal":
        return DEFAULT_PERSONAL_DIR, "ielts-notes.html", "personal"

    if (DEFAULT_PERSONAL_DIR / "ielts-notes.html").is_file():
        return DEFAULT_PERSONAL_DIR, "ielts-notes.html", "personal"
    if (DEFAULT_DEMO_DIR / "index.html").is_file():
        return DEFAULT_DEMO_DIR, "index.html", "demo"
    return DEFAULT_PERSONAL_DIR, "ielts-notes.html", "personal"


def create_server(
    *,
    serve_dir: Path,
    entry_file: str,
    profile: str,
    data_dir: Path = DEFAULT_DATA_DIR,
    host: str = "127.0.0.1",
    port: int = 8765,
    lan_enabled: bool = False,
    pair_code: str | None = None,
    cert_path: Path | None = None,
    key_path: Path | None = None,
    auto_https: bool = False,
    ca_port: int | None = None,
    enable_mdns: bool = True,
    enable_lan_watcher: bool = True,
    lan_ip: str | None = None,
    cert_dir: Path | None = None,
    rotate_auth_secret: bool = False,
    asr_python: Path | str | None = None,
    asr_cache_dir: Path | str | None = None,
    asr_worker_script: Path | str | None = None,
    speech_worker: SpeechAssessWorkerManager | None = None,
) -> tuple[FolioHTTPServer, FolioServerConfig]:
    """Build and bind a `FolioHTTPServer` (dual-stack IPv4+IPv6 in `--lan`, optional auto Root CA TLS,
    live network-switch watcher, companion CA HTTP server, and mDNS)."""
    effective_pair_code = validate_pair_code(pair_code) if pair_code else None
    if lan_enabled and not effective_pair_code:
        effective_pair_code = generate_pair_code()

    actual_port = find_free_port(host, port)
    active_lan_ifaces: list[tuple[str, int]] = []
    if lan_enabled:
        if lan_ip:
            pref = 28 if _is_apple_hotspot_ipv4(lan_ip) else 24
            active_lan_ifaces = [(lan_ip, pref)]
            resolved_lan_ip = lan_ip
        else:
            active_lan_ifaces = collect_active_lan_interfaces()
            resolved_lan_ip = active_lan_ifaces[0][0] if active_lan_ifaces else detect_lan_ipv4()
            if not active_lan_ifaces and _is_usable_lan_ipv4(resolved_lan_ip):
                active_lan_ifaces = [(resolved_lan_ip, 28 if _is_apple_hotspot_ipv4(resolved_lan_ip) else 24)]
    else:
        resolved_lan_ip = lan_ip or "127.0.0.1"
    active_lan_ips = [ip for ip, _ in active_lan_ifaces] if active_lan_ifaces else ([resolved_lan_ip] if lan_enabled else [])
    mdns_host = get_mdns_hostname() if lan_enabled else None

    profile_dir = (data_dir.resolve() / profile).resolve()
    resolved_cert_dir = resolve_certs_dir(profile_dir, serve_dir, data_dir, cert_dir=cert_dir)

    ca_crt_path: Path | None = None
    cert_info: dict[str, Any] = {}
    https_enabled = bool(cert_path and key_path)
    used_auto_https = False

    if auto_https and not https_enabled:
        cert_info = ensure_local_https_certs(
            profile_dir,
            lan_ip=resolved_lan_ip if lan_enabled else None,
            extra_ips=active_lan_ips if lan_enabled else None,
            mdns_host=mdns_host or get_mdns_hostname(),
            certs_dir=resolved_cert_dir,
        )
        cert_path = cert_info["server_crt"]
        key_path = cert_info["server_key"]
        ca_crt_path = cert_info["ca_crt"]
        https_enabled = True
        used_auto_https = True

    actual_ca_port: int | None = None
    if lan_enabled and https_enabled and ca_crt_path is not None:
        preferred_ca_port = int(ca_port) if ca_port is not None else (actual_port + 1)
        if preferred_ca_port == actual_port:
            preferred_ca_port = actual_port + 1
        actual_ca_port = find_free_port("0.0.0.0", preferred_ca_port)

    config = FolioServerConfig(
        serve_dir=serve_dir,
        entry_file=entry_file,
        profile=profile,
        data_dir=data_dir,
        host=host,
        port=actual_port,
        lan_enabled=lan_enabled,
        pair_code=effective_pair_code,
        https_enabled=https_enabled,
        lan_ip=resolved_lan_ip,
        lan_ips=active_lan_ips,
        mdns_host=mdns_host,
        ca_crt_path=ca_crt_path,
        ca_port=actual_ca_port,
        cert_info=cert_info,
        cert_dir=resolved_cert_dir,
        rotate_auth_secret=rotate_auth_secret,
        asr_python=asr_python,
        asr_cache_dir=asr_cache_dir,
        asr_worker_script=asr_worker_script,
        speech_worker=speech_worker,
    )

    def handler_factory(*h_args: Any, **h_kwargs: Any) -> RangeExamRequestHandler:
        return RangeExamRequestHandler(*h_args, directory=str(config.serve_dir), **h_kwargs)

    if _is_ipv6_host(host):
        httpd: FolioHTTPServer = FolioIPv6HTTPServer(
            (host, actual_port),
            handler_factory,
            config=config,
            v6only=(host != "::"),
        )
        config.ipv6_enabled = True
    else:
        httpd = FolioHTTPServer((host, actual_port), handler_factory, config=config)

    try:
        ssl_ctx: ssl.SSLContext | None = None
        if https_enabled and cert_path and key_path:
            ssl_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ssl_ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
            httpd.set_ssl_context(ssl_ctx)

        # Dual-stack IPv6 companion server for `--lan` (`0.0.0.0`) so iPhone/Bonjour IPv6 probes respond instantly
        if lan_enabled and host == "0.0.0.0" and getattr(socket, "has_ipv6", False):
            try:
                v6_srv = FolioIPv6HTTPServer(
                    ("::", actual_port),
                    handler_factory,
                    config=config,
                    v6only=True,
                )
                v6_srv._is_companion = True
                if ssl_ctx is not None:
                    v6_srv.set_ssl_context(ssl_ctx)
                v6_thr = threading.Thread(
                    target=v6_srv.serve_forever,
                    kwargs={"poll_interval": 0.25},
                    name="ielts-folio-ipv6",
                    daemon=True,
                )
                v6_thr.start()
                httpd.ipv6_server = v6_srv
                httpd.ipv6_thread = v6_thr
                config.ipv6_enabled = True
            except OSError:
                # Host OS has IPv6 disabled or unavailable; gracefully stay IPv4-only
                config.ipv6_enabled = False

        if lan_enabled and https_enabled and ca_crt_path is not None and actual_ca_port is not None:
            ca_srv = CaInstallHTTPServer(("0.0.0.0", actual_ca_port), config=config)
            ca_thr = threading.Thread(
                target=ca_srv.serve_forever,
                kwargs={"poll_interval": 0.25},
                name="ielts-folio-ca-http",
                daemon=True,
            )
            ca_thr.start()
            httpd.ca_server = ca_srv
            httpd.ca_thread = ca_thr

        if lan_enabled and enable_mdns and config.mdns_host and _is_usable_lan_ipv4(config.lan_ip):
            responder = MdnsResponder(config.mdns_host, config.lan_ip, interfaces=active_lan_ifaces)
            responder.start()
            httpd.mdns_responder = responder

        if lan_enabled and enable_lan_watcher:
            watcher = LanNetworkWatcher(
                httpd,
                config,
                interval_sec=LAN_WATCHER_POLL_INTERVAL_SEC,
                auto_https=used_auto_https,
                enable_mdns=enable_mdns,
            )
            watcher.start()
            httpd.lan_watcher = watcher
    except Exception:
        httpd.server_close()
        raise

    return httpd, config


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=f"Start IELTS Folio {SW_SCHEMA_VERSION.upper()} local/LAN HTTP(S) exam, PWA, & real-time sync server."
    )
    parser.add_argument("--profile", choices=("personal", "demo"), default=None, help="Target build profile")
    parser.add_argument("--dir", default=None, help="Explicit directory to serve")
    parser.add_argument("--data-dir", default=None, help="Explicit base data directory (default: data/)")
    parser.add_argument("--host", default=None, help="Bind host (default: 127.0.0.1, or 0.0.0.0 with --lan)")
    parser.add_argument("--lan", action="store_true", help="Enable LAN access (binds 0.0.0.0 with 6-digit pair code)")
    parser.add_argument(
        "--https",
        action="store_true",
        help="Enable auto local Root CA + dynamic SAN HTTPS + PWA (combine with --lan for iPhone/iPad)",
    )
    parser.add_argument(
        "--ca-port",
        type=int,
        default=None,
        help="Companion HTTP port for one-time Root CA install guide (default: port + 1)",
    )
    parser.add_argument("--pair-code", default=None, help="Explicit 4-16 alnum pairing code for LAN mode (default: random 6 digits)")
    parser.add_argument(
        "--rotate-auth-secret",
        action="store_true",
        help="Rotate persisted LAN cookie signing secret (invalidates all previously paired devices)",
    )
    parser.add_argument("--port", type=int, default=8765, help="Preferred port (default: 8765)")
    parser.add_argument("--cert", default=None, help="Explicit TLS certificate file (.pem) to enable HTTPS")
    parser.add_argument("--key", default=None, help="Explicit TLS private key file (.pem) to enable HTTPS")
    parser.add_argument(
        "--asr-python",
        default=None,
        help="Optional Python executable for local speech_assess_worker.py (default: FOLIO_SPEECH_PYTHON or auto-detected folio-asr env)",
    )
    parser.add_argument(
        "--asr-cache-dir",
        default=None,
        help="Model cache directory for local speech worker (default: FOLIO_SPEECH_CACHE_DIR, <asr_python_dir>/models_cache if present, else <repo>/.cache/speech-models)",
    )
    parser.add_argument(
        "--fix-win-env",
        action="store_true",
        help="Windows one-click setup: install Root CA into CurrentUser\\Root and open Firewall (Private,Public + UDP 5353)",
    )
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser")
    return parser


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
            sys.stderr.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if bool(args.cert) ^ bool(args.key):
        print("[FAIL] --cert and --key must be provided together to enable HTTPS.", file=sys.stderr)
        return 1

    cert_path = Path(args.cert).resolve() if args.cert else None
    key_path = Path(args.key).resolve() if args.key else None
    if cert_path and not cert_path.is_file():
        print(f"[FAIL] TLS certificate file not found: {cert_path}", file=sys.stderr)
        return 1
    if key_path and not key_path.is_file():
        print(f"[FAIL] TLS private key file not found: {key_path}", file=sys.stderr)
        return 1

    serve_dir, entry_file, resolved_profile = resolve_serve_target(args.profile, args.dir)
    data_dir = Path(args.data_dir).resolve() if args.data_dir else DEFAULT_DATA_DIR

    if args.fix_win_env:
        profile_dir = (data_dir / resolved_profile).resolve()
        cert_dir = resolve_certs_dir(profile_dir, serve_dir, data_dir)
        return run_fix_windows_env(
            profile_dir=profile_dir,
            cert_dir=cert_dir,
            port=args.port,
            ca_port=args.ca_port,
        )

    if not serve_dir.is_dir():
        print(f"[FAIL] Serve directory does not exist: {serve_dir}", file=sys.stderr)
        print("       Run `python scripts/build.py --profile personal` (or `--profile demo`) first.", file=sys.stderr)
        return 1

    if args.host:
        host = args.host.strip()
        lan_enabled = bool(args.lan or not is_loopback_ip(host))
    elif args.lan:
        host = "0.0.0.0"
        lan_enabled = True
    else:
        host = "127.0.0.1"
        lan_enabled = False

    pair_code = args.pair_code.strip() if args.pair_code else None
    if pair_code is not None:
        try:
            pair_code = validate_pair_code(pair_code)
        except ValueError as exc:
            print(f"[FAIL] {exc}", file=sys.stderr)
            return 1

    if args.asr_python is not None:
        raw_asr_py = args.asr_python.strip()
        asr_python_path: Path | None = (
            None if (not raw_asr_py or raw_asr_py.lower() in _DISABLE_ASR_SENTINELS) else Path(raw_asr_py).expanduser().resolve()
        )
    else:
        asr_python_path = resolve_default_asr_python()
    asr_cache_dir = (
        Path(args.asr_cache_dir).expanduser().resolve()
        if args.asr_cache_dir
        else resolve_default_asr_cache_dir(asr_python_path)
    )

    try:
        httpd, cfg = create_server(
            serve_dir=serve_dir,
            entry_file=entry_file,
            profile=resolved_profile,
            data_dir=data_dir,
            host=host,
            port=args.port,
            lan_enabled=lan_enabled,
            pair_code=pair_code,
            cert_path=cert_path,
            key_path=key_path,
            auto_https=bool(args.https),
            ca_port=args.ca_port,
            rotate_auth_secret=bool(args.rotate_auth_secret),
            asr_python=asr_python_path,
            asr_cache_dir=asr_cache_dir,
        )
    except Exception as exc:
        print(f"[FAIL] Could not start server: {exc}", file=sys.stderr)
        return 1

    if cfg.lan_enabled and cfg.https_enabled:
        mode_label = "局域网 HTTPS + PWA 离线模式 (IPv4+IPv6 双栈)" if cfg.ipv6_enabled else "局域网 HTTPS + PWA 离线模式 (0.0.0.0)"
    elif cfg.lan_enabled:
        mode_label = "LAN 联机同步模式 (IPv4+IPv6 双栈)" if cfg.ipv6_enabled else "LAN 联机同步模式 (0.0.0.0)"
    elif cfg.https_enabled:
        mode_label = "本机 HTTPS + PWA 模式 (127.0.0.1)"
    else:
        mode_label = "本机安全模式 (127.0.0.1)"
    proto_label = "HTTPS (Auto Root CA TLS)" if (cfg.https_enabled and cfg.ca_crt_path) else ("HTTPS (TLS)" if cfg.https_enabled else "HTTP")

    print("=" * 72)
    print(f"  IELTS Folio {SW_SCHEMA_VERSION.upper()} · 考场、PWA 与实时同步中心 [{mode_label}]")
    print("=" * 72)
    print(f"  Profile   : {cfg.profile} ({proto_label})")
    print(f"  Directory : {cfg.serve_dir}")
    print(f"  Local URL : {cfg.local_url}")
    if cfg.lan_enabled and cfg.lan_url:
        print("-" * 72)
        if cfg.https_enabled:
            print(f"  主地址 (.local 固定源) : {cfg.lan_url}")
            if cfg.lan_ip_url and cfg.lan_ip_url != cfg.lan_url:
                print(f"  IP 备选直连地址       : {cfg.lan_ip_url}")
            extra_ip_urls = [u for u in cfg.lan_ip_urls if u != cfg.lan_ip_url and u != cfg.lan_url]
            if extra_ip_urls:
                print(f"  其他活跃网卡地址      : {', '.join(extra_ip_urls)}")
            if cfg.ca_install_url:
                print(f"  首次证书安装地址      : {cfg.ca_install_url}  (仅首次装1次，换Wi-Fi/热点永久免重装)")
            if cfg.ca_crt_path:
                print(f'  Windows 本机信任根证书 : certutil -user -addstore Root "{cfg.ca_crt_path}"')
        else:
            print(f"  LAN URL   : {cfg.lan_url}")
        print(f"  Pair Code : {cfg.pair_code}  (iPhone / iPad 6位配对码，本机免密)")
        if cfg.auth_secret_rotated:
            print("  Auth Key  : 已轮换持久化会话密钥（所有旧设备需重新配对一次）")
        else:
            print("  Auth Key  : 持久化免重登已启用（重启服务免重配；加 --rotate-auth-secret 可撤销旧设备）")
        print(f"  QR Image  : {cfg.scheme}://127.0.0.1:{cfg.port}/api/qr.svg")
        if cfg.mdns_host:
            mdns_state = "内置 mDNS 已响应" if (httpd.mdns_responder and httpd.mdns_responder.active) else "由系统原生 mDNS 接管"
            v6_state = "IPv4+IPv6 双栈监听" if cfg.ipv6_enabled else "IPv4 监听"
            print(f"  mDNS Host : {cfg.mdns_host} ({mdns_state} · {v6_state} · 换网自动热更新)")
        print("-" * 72)
        fw_ports = f"{cfg.port},{cfg.ca_port}" if cfg.ca_port else f"{cfg.port}"
        if sys.platform == "win32":
            win_diag = diagnose_windows_lan_env(
                cfg.port,
                cfg.ca_port,
                check_root_ca=bool(cfg.https_enabled and cfg.ca_crt_path),
                timeout_sec=1.5,
            )
            fw_priv_ok = win_diag.get("firewallPrivateOk")
            ca_trust_ok = win_diag.get("rootCaInstalled")
            if fw_priv_ok is False:
                print(f"  [自检警告] Windows 防火墙 (Private) 尚未放行 TCP {cfg.port}，iPhone 可能无法连入！")
                print(
                    f'    一键放行 : New-NetFirewallRule -DisplayName "IELTS Folio LAN" '
                    f"-Direction Inbound -Protocol TCP -LocalPort {fw_ports} -Action Allow -Profile Private,Public"
                )
            elif fw_priv_ok is True:
                print(f"  [自检通过] Windows 防火墙 (Private) 已允许 TCP {cfg.port} 入站。")
            if ca_trust_ok is False and cfg.ca_crt_path:
                print("  [自检提示] 本机 CurrentUser\\Root 尚未信任 IELTS Folio Local Root CA：")
                print(f'    一键信任 : certutil -user -addstore Root "{cfg.ca_crt_path}"')
            elif ca_trust_ok is True:
                print("  [自检通过] 本机已信任 IELTS Folio Local Root CA（Chrome/Edge 绿锁就绪）。")
            if fw_priv_ok is False or ca_trust_ok is False:
                print("    懒人修复 : 双击 start_ielts_exam.bat 选 [4]，或运行 python scripts/start_exam_server.py --fix-win-env")
        else:
            print("  [局域网提示] 请确认电脑与 iPhone/iPad 连在同一 Wi-Fi 或手机热点。")
    print("-" * 72)
    if cfg.speech_worker.is_configured and cfg.speech_worker.asr_python is not None:
        print(f"  Speech ASR: Ready (lazy worker: {cfg.speech_worker.asr_python.parent}, cache: {cfg.speech_worker.cache_dir})")
    else:
        print("  Speech ASR: Optional local worker not installed")
    print("  Sync API  : GET /api/health | /api/state | /api/speaking/recordings | POST /api/sync | /api/speaking/recordings | /api/speaking/assess | /api/speaking/asr | /api/rebuild | /api/pair | DELETE /api/speaking/recordings/echo/<file>")
    print("  PWA       : /manifest.webmanifest | /sw.js | /icon.svg | /icon-180.png")
    print("  Streaming : Gzip+ETag (HTML/JS/CSS/JSON/SVG) | Range 206 (MP3/Audio)")
    print("  Press Ctrl+C to stop the server.")
    print("=" * 72)
    sys.stdout.flush()

    if not args.no_browser:
        def _open() -> None:
            time.sleep(0.45)
            try:
                webbrowser.open(cfg.local_url)
            except Exception:
                pass

        threading.Thread(target=_open, daemon=True).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[OK] IELTS Folio Exam & Sync Server stopped.")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
