#!/usr/bin/env python3
"""Self-contained Python regression suite for IELTS Folio (stdlib only)."""

from __future__ import annotations

import base64
import gzip
import http.client
import json
from pathlib import Path
import os
import py_compile
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import zlib

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

import build as build_mod
import start_exam_server as srv_mod
import sync_state as sync_mod
import validate as validate_mod


def test_py_compile() -> None:
    for py_file in sorted(SCRIPTS_DIR.glob("*.py")):
        py_compile.compile(str(py_file), doraise=True)
    print("  [PASS] py_compile all scripts/*.py")


def test_script_escape_and_sync_roundtrip() -> None:
    payload = {
        "meta": {"profile": "personal", "version": "3.0"},
        "notes": [
            {
                "id": "W-001",
                "title": "Edge </script > and </SCRIPT\t> and literal <\\/script> test",
                "prompt": "Keep backslash \\/script intact",
            }
        ],
    }
    raw_json = json.dumps(payload, ensure_ascii=False)
    escaped = build_mod._escape_script_close(raw_json)
    assert "</script" not in escaped.lower(), f"Unescaped </script remained: {escaped}"
    fake_html = f'<!DOCTYPE html><html><body><script id="ielts-data-store" type="application/json">\n{escaped}\n</script></body></html>'

    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "exported.html"
        p.write_text(fake_html, encoding="utf-8")
        parsed, err = sync_mod._load_backup_payload(p)
        assert err is None, f"sync_state failed to parse escaped HTML: {err}"
        assert parsed == payload, f"Roundtrip mismatch: {parsed} != {payload}"
    print("  [PASS] </script > escape & sync_state lossless roundtrip")


def test_pack_v3_tuple_empty_f_roundtrip() -> None:
    pack = {
        "id": "PK-W-01",
        "module": "writing",
        "tier": "T1",
        "part": "Part 1",
        "title": "Mixed f test",
        "items": [
            {"w": "crucial", "m": "adj. 关键的", "k": "word", "t": "T1", "f": "高频", "src": "C1#1"},
            {"w": "vital", "m": "adj. 至关重要的", "k": "word", "t": "T1", "f": "高频", "src": "C1#2"},
            {"w": "mitigate", "m": "v. 缓解", "k": "word", "t": "T1", "f": "", "src": "C1#3"},
        ],
    }
    comp = build_mod.compress_pack_v3_tuple(pack)
    assert "defaultF" not in comp, f"defaultF must not be emitted when some items have empty f: {comp}"
    exp = build_mod.expand_pack_v3_tuple(comp)
    f_vals = [it.get("f", "") for it in exp["items"]]
    assert f_vals == ["高频", "高频", ""], f"Empty f corrupted after roundtrip: {f_vals}"

    uniform_pack = {
        **pack,
        "items": [
            {"w": "a", "m": "m1", "k": "word", "t": "T1", "f": "高频"},
            {"w": "b", "m": "m2", "k": "word", "t": "T1", "f": "高频"},
        ],
    }
    comp2 = build_mod.compress_pack_v3_tuple(uniform_pack)
    assert comp2.get("defaultF") == "高频"
    exp2 = build_mod.expand_pack_v3_tuple(comp2)
    assert [it.get("f", "") for it in exp2["items"]] == ["高频", "高频"]
    print("  [PASS] build.py v3-tuple pack empty-f lossless roundtrip")


def test_sync_state_ui_memory_deep_merge() -> None:
    existing = {
        "ttsAccent": "en-GB",
        "trainerTimerMode": {"listening": "sprint", "reading": "off"},
        "srsTodayTrack": {
            "date": "2026-12-23",
            "creditedNew": ["w:listening:a", "w:reading:b"],
            "creditedReview": ["w:writing:c"],
            "untracked": ["w:listening:d", "w:speaking:e"],
        },
    }
    incoming = {
        "ttsAccent": "en-AU",
        "trainerTimerMode": {"writing": "sprint"},
        "srsTodayTrack": {
            "date": "2026-12-23",
            "creditedNew": ["w:writing:f"],
            "creditedReview": ["w:listening:d"],  # d moved from untracked -> creditedReview
            "untracked": ["w:reading:g"],
        },
    }
    merged = sync_mod._merge_ui_memory(existing, incoming, inc_is_newer=True)
    assert merged["trainerTimerMode"] == {
        "listening": "sprint",
        "reading": "off",
        "writing": "sprint",
    }, f"trainerTimerMode lost keys: {merged['trainerTimerMode']}"
    tr = merged["srsTodayTrack"]
    assert tr["date"] == "2026-12-23"
    assert set(tr["creditedNew"]) == {"w:listening:a", "w:reading:b", "w:writing:f"}
    assert set(tr["creditedReview"]) == {"w:writing:c", "w:listening:d"}
    assert set(tr["untracked"]) == {"w:speaking:e", "w:reading:g"}, f"Credited key leaked in untracked: {tr}"

    # Different dates: newer date wins
    older_inc = {
        "srsTodayTrack": {
            "date": "2026-12-22",
            "creditedNew": ["w:listening:old"],
            "creditedReview": [],
            "untracked": [],
        }
    }
    merged2 = sync_mod._merge_ui_memory(existing, older_inc, inc_is_newer=True)
    assert merged2["srsTodayTrack"]["date"] == "2026-12-23"
    print("  [PASS] sync_state uiMemory srsTodayTrack & trainerTimerMode deep-merge")


def test_sync_state_speaking_note_memory_roundtrip() -> None:
    existing = {
        "S-STARTER-P1": {
            "updatedAt": "2026-12-24T01:00:00Z",
            "bestScore": 7.0,
            "lastAttempt": {
                "ts": "2026-12-24T01:00:00Z",
                "transcript": "I am a morning person.",
                "localDiag": {"wpm": 135, "matchedChunks": ["a morning person"]},
                "questionAttempts": {"Q1": {"durationSec": 31, "transcript": "I am a morning person."}},
            },
            "examinerFeedback": {
                "updatedAt": "2026-12-24T01:00:00Z",
                "overall": 7.0,
                "summary": "Good fluency",
                "upgradedAnswer": "I'm definitely more of a morning person.",
            },
        }
    }
    incoming = {
        "S-STARTER-P1": {
            "updatedAt": "2026-12-24T02:00:00Z",
            "bestScore": 7.5,
            "lastAttempt": {
                "ts": "2026-12-24T02:00:00Z",
                "transcript": "I enjoy my evening walk.",
                "localDiag": {"wpm": 142, "matchedChunks": ["unwind after a long day"]},
                "questionAttempts": {"Q2": {"durationSec": 34, "transcript": "I enjoy my evening walk."}},
            },
            "examinerFeedback": {
                "updatedAt": "2026-12-24T02:00:00Z",
                "overall": 7.5,
                "summary": "Natural phrasing",
            },
        }
    }
    merged = sync_mod._merge_note_memory(existing, incoming, inc_is_newer=True)
    entry = merged["S-STARTER-P1"]
    assert entry["bestScore"] == 7.5
    assert entry["lastAttempt"]["transcript"] == "I enjoy my evening walk."
    assert entry["lastAttempt"]["localDiag"]["wpm"] == 142
    assert set(entry["lastAttempt"]["questionAttempts"].keys()) == {"Q1", "Q2"}
    assert entry["examinerFeedback"]["upgradedAnswer"] == "I'm definitely more of a morning person."
    print("  [PASS] sync_state noteMemory speaking transcript/localDiag/questionAttempts & upgradedAnswer roundtrip")


def test_hygiene_invariants() -> None:
    # 1. Zero 听写 in src/, prompts/, data/demo/
    for folder in (ROOT / "src", ROOT / "prompts", ROOT / "data" / "demo"):
        if not folder.exists():
            continue
        for fp in folder.rglob("*"):
            if fp.is_file() and fp.suffix.lower() in (".js", ".css", ".html", ".json", ".md"):
                txt = fp.read_text(encoding="utf-8-sig")
                assert "听写" not in txt, f"Forbidden term 听写 found in {fp}"

    # 2. Zero undefined CSS vars in src/styles/*.css
    for css_file in sorted((ROOT / "src" / "styles").glob("*.css")):
        txt = css_file.read_text(encoding="utf-8")
        for bad_var in ("--surface", "--paper-soft", "--accent-soft"):
            assert bad_var not in txt, f"Undefined CSS variable {bad_var} found in {css_file}"

    # 3. Verify built demo HTML if present: zero external URLs & zero 听写
    demo_html = ROOT / "dist" / "demo" / "index.html"
    if demo_html.is_file():
        html_txt = demo_html.read_text(encoding="utf-8")
        assert "听写" not in html_txt, "Forbidden term 听写 found in dist/demo/index.html"
        urls = re.findall(r"https?://[^\s\"'<>`]+", html_txt, re.IGNORECASE)
        assert not urls, f"External URLs found in dist/demo/index.html: {urls[:5]}"
    print("  [PASS] Hygiene invariants (0 听写, 0 undefined CSS vars, 0 external URLs)")


def _create_temp_profile(
    base_dir: Path,
    profile: str = "personal",
    *,
    srs: dict | None = None,
    custom_words: list | None = None,
    builtin_words: list | None = None,
    notes_by_mod: dict | None = None,
) -> Path:
    pdir = base_dir / profile
    pdir.mkdir(parents=True, exist_ok=True)
    meta = {
        "version": "3.0",
        "profile": profile,
        "notebookId": "nb_test_v23",
        "lastUpdated": "2026-12-26",
        "stateUpdatedAt": "2026-12-26T01:00:00Z",
        "lastMeaningfulEditAt": "2026-12-26T01:00:00Z",
        "masteredIds": [],
        "srs": srs if srs is not None else {},
        "dailyLog": {"2026-12-26": {"done": 5, "correct": 4, "vocabDone": 5}},
        "studyPlan": {
            "examDate": "2027-03-01",
            "targetBand": 7.5,
            "dailyMinutesBudget": 120,
            "weekdayMinutes": 90,
            "weekendMinutes": 180,
            "vocabScope": "T1+T2",
        },
        "noteMemory": {},
        "kbMemory": {},
        "mockHistory": [],
    }
    (pdir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    mod_prefix = {"writing": "W", "speaking": "S", "listening": "L", "reading": "R"}
    for mod in ("writing", "speaking", "listening", "reading"):
        packs = []
        if builtin_words and mod == "writing":
            packs.append(
                {
                    "id": "PK-W-01",
                    "module": "writing",
                    "tier": "T1",
                    "tierLabel": "核心词袋",
                    "part": "Task 2",
                    "title": "Core Pack",
                    "items": [{"w": w, "m": f"n. {w}", "k": "word", "t": "T1"} for w in builtin_words],
                }
            )
        if custom_words and mod == "writing":
            packs.append(
                {
                    "id": "PK-W-CUSTOM",
                    "module": "writing",
                    "tier": "T1",
                    "tierLabel": "自定义词袋",
                    "part": "自定义词袋",
                    "title": "Custom Pack",
                    "items": [{"w": w, "m": f"v. {w}", "k": "word", "t": "T1"} for w in custom_words],
                }
            )
        mdata = {
            "notes": list((notes_by_mod or {}).get(mod, [])),
            "knowledge": [],
            "packs": packs,
        }
        (pdir / f"{mod}.json").write_text(json.dumps(mdata, ensure_ascii=False, indent=2), encoding="utf-8")
    return pdir


def test_build_deflate_safe_z85_roundtrip() -> None:
    samples = [
        "",
        "hello world",
        "雅思 IELTS Folio V23 </script> </SCRIPT\t> <!-- comment --> ${tpl} https://example.com/a?b=1&c=2",
        json.dumps({"k": "中文测试" * 500, "arr": list(range(200))}, ensure_ascii=False),
    ]
    for s in samples:
        enc = build_mod.compress_z85_text(s)
        for bad_ch in "\"'\\`<>&/$":
            assert bad_ch not in enc, f"Forbidden char {bad_ch!r} leaked into SafeZ85 output"
        assert "</script" not in enc.lower()
        assert "http" not in enc.lower() or s == ""
        dec = build_mod.decompress_z85_text(enc)
        assert dec == s, f"Deflate+SafeZ85 roundtrip mismatch for len={len(s)}"

    # Verify DATA_STORE_Z85_THRESHOLD lowered to 32 KiB in V25:
    # payloads >32 KiB (including Demo ~90 KiB) must use {"__z85": "..."} and unpack losslessly,
    # while tiny payloads (<32 KiB) stay plain JSON.
    assert build_mod.DATA_STORE_Z85_THRESHOLD == 32 * 1024, (
        f"Expected V25 DATA_STORE_Z85_THRESHOLD == 32 KiB, got {build_mod.DATA_STORE_Z85_THRESHOLD}"
    )
    tiny_payload = {
        "meta": {"version": "3.0", "profile": "demo", "notebookId": "z85_tiny"},
        "notes": [],
        "knowledge": [],
        "packs": [],
    }
    tiny_packed = json.loads(build_mod.serialize_data_json(tiny_payload, compress_packs=True, compress_z85=True))
    assert "__z85" not in tiny_packed, "Payload <32 KiB must remain plain JSON"

    demo_sized_payload = {
        "meta": {"version": "3.0", "profile": "demo", "notebookId": "z85_demo_90k"},
        "notes": [
            {
                "id": f"W-{i:03d}",
                "module": "writing",
                "title": f"Demo Note {i}",
                "date": "2026-12-26",
                "tags": ["T2"],
                "prompt": "Repeated academic essay prompt text for V25 32 KiB threshold compression test. " * 10,
            }
            for i in range(1, 95)
        ],
        "knowledge": [],
        "packs": [],
    }
    raw_demo_sized_len = len(json.dumps(demo_sized_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    assert 32 * 1024 < raw_demo_sized_len < 150 * 1024, f"Expected demo-sized payload in (32 KiB, 150 KiB), got {raw_demo_sized_len}"
    packed_str = build_mod.serialize_data_json(demo_sized_payload, compress_packs=True, compress_z85=True)
    packed_obj = json.loads(packed_str)
    assert set(packed_obj.keys()) == {"__z85"}, "Payload >32 KiB (incl. Demo ~90 KiB) must use __z85 wrapper"
    assert len(packed_str.encode("utf-8")) < raw_demo_sized_len, "__z85 payload must be smaller than raw JSON"
    with tempfile.TemporaryDirectory() as tmp:
        fake_html = Path(tmp) / "z85_test.html"
        fake_html.write_text(
            f'<!DOCTYPE html><html><body><script id="ielts-data-store" type="application/json">\n{packed_str}\n</script></body></html>',
            encoding="utf-8",
        )
        parsed, err = sync_mod._load_backup_payload(fake_html)
        assert err is None, f"_load_backup_payload failed on __z85: {err}"
        assert parsed == demo_sized_payload, "__z85 HTML backup roundtrip mismatch"

    # If dist/demo/index.html is built, verify its actual embedded store uses __z85 and unpacks losslessly
    demo_html = ROOT / "dist" / "demo" / "index.html"
    if demo_html.is_file():
        demo_txt = demo_html.read_text(encoding="utf-8")
        m_store = re.search(
            r'<script id="ielts-data-store" type="application/json">\s*([\s\S]*?)\s*</script>',
            demo_txt,
        )
        assert m_store, "Missing #ielts-data-store in dist/demo/index.html"
        demo_store_obj = json.loads(m_store.group(1))
        assert set(demo_store_obj.keys()) == {"__z85"}, "Built dist/demo/index.html data store must use __z85 compression"
        demo_unpacked, demo_err = sync_mod._load_backup_payload(demo_html)
        assert demo_err is None and isinstance(demo_unpacked, dict), f"Demo __z85 unpack failed: {demo_err}"
        assert demo_unpacked.get("meta", {}).get("profile") == "demo"
        assert len(demo_unpacked.get("notes") or []) >= 1 and len(demo_unpacked.get("packs") or []) >= 1
    print("  [PASS] build.py Deflate+SafeZ85 roundtrip & V25 >32 KiB Demo __z85 lossless store")


def test_sync_state_v23_features() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        data_root = Path(tmp) / "data"
        pdir = _create_temp_profile(
            data_root,
            "personal",
            srs={
                "w:writing:disk_existing": [3, 20815, 2, 0, None, "adj. 磁盘已有词", 1798200000],
                "w:writing:orphan_cw": [2, 20815, 1, 0, None, "v. 孤立自定义词", 1798200000],
                "w:writing:core_builtin": [4, 20820, 3, 0, None, "n. 内置核心词", 1798200000],
            },
            custom_words=["orphan_cw"],
            builtin_words=["core_builtin"],
            notes_by_mod={
                "speaking": [
                    {
                        "id": "S-001",
                        "module": "speaking",
                        "title": "Morning Routine",
                        "date": "2026-12-25",
                        "updatedAt": "2026-12-25T10:00:00Z",
                        "tags": ["P1"],
                    }
                ]
            },
        )

        # 1. verbatimTranscript preservation across merge
        r1 = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "stateUpdatedAt": "2026-12-26T02:00:00Z",
                "noteMemory": {
                    "S-001": {
                        "updatedAt": "2026-12-26T02:00:00Z",
                        "examinerFeedback": {
                            "updatedAt": "2026-12-26T02:00:00Z",
                            "overall": 7.0,
                            "summary": "Initial feedback",
                            "verbatimTranscript": "Uh, I usually wake up around seven.",
                        },
                    }
                },
            },
        )
        assert r1["meta"]["noteMemory"]["S-001"]["examinerFeedback"]["verbatimTranscript"] == "Uh, I usually wake up around seven."
        r2 = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "stateUpdatedAt": "2026-12-26T03:00:00Z",
                "noteMemory": {
                    "S-001": {
                        "updatedAt": "2026-12-26T03:00:00Z",
                        "examinerFeedback": {
                            "updatedAt": "2026-12-26T03:00:00Z",
                            "overall": 7.5,
                            "summary": "Score bumped manually",
                        },
                    }
                },
            },
        )
        assert r2["meta"]["noteMemory"]["S-001"]["examinerFeedback"]["overall"] == 7.5
        assert r2["meta"]["noteMemory"]["S-001"]["examinerFeedback"]["verbatimTranscript"] == "Uh, I usually wake up around seven."

        # 2. delta: true lossless merge (preserves existing disk SRS, dailyLog, studyPlan)
        r_delta = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "delta": True,
                "meta": {
                    "stateUpdatedAt": "2026-12-26T04:00:00Z",
                    "srs": {"w:listening:delta_new": [2, 20816, 1, 0, None, "n. 增量新词", 1798257600]},
                },
            },
            delta=True,
        )
        assert r_delta["delta"] is True
        assert "w:writing:disk_existing" in r_delta["meta"]["srs"], "Delta sync must preserve existing disk SRS keys"
        assert "w:listening:delta_new" in r_delta["meta"]["srs"], "Delta sync must add incoming dirty SRS key"
        assert r_delta["meta"]["studyPlan"]["examDate"] == "2027-03-01", "Delta sync must preserve omitted studyPlan"

        # 3. deletedCustomWords orphan SRS pruning (custom word pruned, built-in pack word preserved)
        r_prune = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "stateUpdatedAt": "2026-12-26T05:00:00Z",
                "deletedCustomWords": [
                    {"mod": "writing", "w": "orphan_cw"},
                    {"mod": "writing", "w": "core_builtin"},
                ],
            },
        )
        assert "w:writing:orphan_cw" not in r_prune["meta"]["srs"], "Orphan SRS for deleted custom word must be pruned"
        assert "w:writing:core_builtin" in r_prune["meta"]["srs"], "Built-in pack word SRS must NOT be pruned"

        # 4. Invalid note ID rejection via SyncValidationError without contaminating disk
        before_writing_bytes = (pdir / "writing.json").read_bytes()
        rejected = False
        try:
            sync_mod.sync_content_and_meta(
                pdir,
                {
                    "meta": {"stateUpdatedAt": "2026-12-26T06:00:00Z"},
                    "notes": [
                        {
                            "id": "BAD-ID-999",
                            "module": "writing",
                            "title": "Invalid note",
                            "date": "2026-12-26",
                            "tags": ["T2"],
                        }
                    ],
                },
            )
        except sync_mod.SyncValidationError as exc:
            rejected = True
            assert exc.errors, "SyncValidationError must list validation errors"
        assert rejected, "Invalid note ID must raise SyncValidationError"
        assert (pdir / "writing.json").read_bytes() == before_writing_bytes, "Failed validation must not touch disk"

        # 5. (mtime_ns, size) snapshot cache + include_content filtering + invalidation on write
        snap1 = sync_mod.get_profile_state_snapshot(pdir)
        snap2 = sync_mod.get_profile_state_snapshot(pdir)
        assert snap1["etag"] == snap2["etag"]
        assert "notes" not in snap1
        snap_c = sync_mod.get_profile_state_snapshot(pdir, include_content=True, note_ids=["S-001"])
        assert [n["id"] for n in snap_c["notes"]] == ["S-001"]

        sync_mod.sync_content_and_meta(
            pdir,
            {
                "meta": {"stateUpdatedAt": "2026-12-26T07:00:00Z"},
                "notes": [
                    {
                        "id": "W-001",
                        "module": "writing",
                        "title": "Valid Synced Essay",
                        "date": "2026-12-26",
                        "updatedAt": "2026-12-26T07:00:00Z",
                        "tags": ["T2"],
                    }
                ],
            },
        )
        snap3 = sync_mod.get_profile_state_snapshot(pdir, include_content=True, since="2026-12-26T00:00:00Z")
        assert snap3["etag"] != snap1["etag"], "Snapshot cache must invalidate immediately after write"
        assert [n["id"] for n in snap3["notes"]] == ["W-001"]
    print("  [PASS] sync_state.py V22/V23: verbatimTranscript, delta, orphan SRS prune, invalid ID guard & mtime_ns cache")


def test_server_crypto_qr_mdns_pwa_and_http_security() -> None:
    # 1. QR encode & ISO 18004 structural check
    url = "https://study-host.local:8765/ielts-notes.html?token=654321"
    matrix, ver, ecc_label, _mask = srv_mod.generate_qr_matrix(url, ecc="M")
    n = len(matrix)
    assert n == 17 + 4 * ver and 2 <= ver <= 6
    assert ecc_label in ("M", "L")
    assert matrix[0][:7] == [1, 1, 1, 1, 1, 1, 1], "Top-left finder pattern border broken"
    assert matrix[n - 8][8] == 1, "Always-dark module missing"
    qr_svg = srv_mod.generate_qr_svg(url)
    assert qr_svg.startswith("<svg ") and "</svg>" in qr_svg and 'shape-rendering="crispEdges"' in qr_svg

    # 2. mDNS encode/decode (incl. DNS compression pointer) & A-record response
    encoded = srv_mod._dns_encode_name("ielts-host.local")
    dec_name, next_off = srv_mod._dns_decode_name(encoded, 0)
    assert dec_name == "ielts-host.local" and next_off == len(encoded)
    pkt_with_ptr = encoded + b"\xc0\x00"
    ptr_name, ptr_end = srv_mod._dns_decode_name(pkt_with_ptr, len(encoded))
    assert ptr_name == "ielts-host.local" and ptr_end == len(pkt_with_ptr)
    mdns_resp = srv_mod._build_mdns_a_response("ielts-host.local", "192.168.1.42", txid=0x1234)
    txid, flags, qd, an, _ns, _ar = struct.unpack("!HHHHHH", mdns_resp[:12])
    assert txid == 0x1234 and flags == 0x8400 and qd == 0 and an == 1
    ans_name, pos = srv_mod._dns_decode_name(mdns_resp, 12)
    assert ans_name == "ielts-host.local"
    rtype, _rclass, _ttl, rdlen = struct.unpack("!HHIH", mdns_resp[pos : pos + 10])
    assert rtype == 1 and rdlen == 4
    assert socket.inet_ntoa(mdns_resp[pos + 10 : pos + 14]) == "192.168.1.42"

    # 3. Pure-stdlib PNG icon validation (180x180 8-bit RGB)
    png_bytes = srv_mod.generate_pwa_icon_png(180)
    assert png_bytes[:8] == b"\x89PNG\r\n\x1a\n"
    ihdr_len = struct.unpack("!I", png_bytes[8:12])[0]
    assert png_bytes[12:16] == b"IHDR" and ihdr_len == 13
    w, h, bit_depth, color_type = struct.unpack("!IIBB", png_bytes[16:26])
    assert (w, h, bit_depth, color_type) == (180, 180, 8, 2), f"Bad PNG IHDR: {(w, h, bit_depth, color_type)}"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        serve_dir = tmp_root / "dist" / "personal"
        serve_dir.mkdir(parents=True, exist_ok=True)
        pdir = _create_temp_profile(
            data_root,
            "personal",
            srs={"w:writing:srv_seed": [2, 20815, 1, 0, None, "n. 服务端种子词", 1798200000]},
            notes_by_mod={
                "writing": [
                    {
                        "id": "W-001",
                        "module": "writing",
                        "title": "Existing Essay",
                        "date": "2026-12-26",
                        "updatedAt": "2026-12-26T01:00:00Z",
                        "tags": ["T2"],
                    }
                ]
            },
        )

        # 4. OpenSSL Root CA + 825-day SAN leaf cert (when openssl is available)
        openssl_exe = srv_mod.find_openssl_executable()
        ca_crt_path = None
        if openssl_exe is not None:
            cert1 = srv_mod.ensure_local_https_certs(
                pdir, lan_ip="192.168.50.10", mdns_host="folio-test.local", openssl_bin=openssl_exe
            )
            assert cert1["ca_crt"].is_file() and cert1["server_crt"].is_file()
            assert srv_mod._verify_leaf_against_ca(openssl_exe, cert1["ca_crt"], cert1["server_crt"])
            x509_txt = subprocess.check_output(
                [str(openssl_exe), "x509", "-in", str(cert1["server_crt"]), "-noout", "-text"],
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            assert "DNS:folio-test.local" in x509_txt and "IP Address:192.168.50.10" in x509_txt
            # Re-running with new LAN IP keeps Root CA untouched and silently re-signs leaf cert
            cert2 = srv_mod.ensure_local_https_certs(
                pdir, lan_ip="10.0.0.88", mdns_host="folio-test.local", openssl_bin=openssl_exe
            )
            assert cert2["ca_sha256"] == cert1["ca_sha256"], "Root CA must persist unchanged across IP switch"
            assert cert2["ca_regenerated"] is False and cert2["server_regenerated"] is True
            ca_crt_path = cert2["ca_crt"]

        # Prepare static assets in serve_dir (HTML with >1KB for gzip, papers, MP3 audio)
        baked_meta_2srs = {
            "meta": {
                "version": "3.0",
                "profile": "personal",
                "srs": {
                    "w:writing:a": [2, 20815, 1, 0],
                    "w:writing:b": [2, 20815, 1, 0],
                },
                "lastMeaningfulEditAt": "2026-12-26T09:00:00Z",
                "stateUpdatedAt": "2026-12-26T09:00:00Z",
            },
            "notes": [],
            "knowledge": [],
            "packs": [],
        }
        html_body = (
            '<!DOCTYPE html><html><head><title>IELTS Folio Personal</title></head><body>'
            + ("<!-- padding for gzip compression test -->\n" * 40)
            + '<script id="ielts-data-store" type="application/json">'
            + json.dumps(baked_meta_2srs)
            + "</script></body></html>"
        )
        (serve_dir / "ielts-notes.html").write_bytes(html_body.encode("utf-8"))
        (serve_dir / "papers").mkdir(parents=True, exist_ok=True)
        (serve_dir / "papers" / "index.js").write_text('window.__IELTS_PAPER_INDEX__=[{scriptFile:"cam19.js"}];', encoding="utf-8")
        (serve_dir / "papers" / "cam19.js").write_text("window.__IELTS_PAPERS__={};", encoding="utf-8")
        mp3_payload = b"ID3\x03\x00\x00\x00\x00\x00\x00" + bytes(range(256)) * 4
        (serve_dir / "papers" / "sample.mp3").write_bytes(mp3_payload)

        # 5. Companion CA /install server: ZERO token / pair_code leakage
        pair_code = "654321"
        cfg_ca = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=srv_mod.find_free_port("127.0.0.1", 18765),
            lan_enabled=True,
            pair_code=pair_code,
            https_enabled=True,
            lan_ip="192.168.1.10",
            mdns_host="folio-test.local",
            ca_crt_path=ca_crt_path,
            ca_port=srv_mod.find_free_port("127.0.0.1", 18766),
        )
        install_html = srv_mod.build_ca_install_html(cfg_ca).decode("utf-8")
        assert "?token=" not in install_html, "CA /install page must NEVER leak ?token="
        assert pair_code not in install_html, "CA /install page must NEVER expose pair code"
        assert "href=\"/ca.crt\"" in install_html

        if ca_crt_path is not None:
            ca_srv = srv_mod.CaInstallHTTPServer(("127.0.0.1", cfg_ca.ca_port), cfg_ca)
            ca_thr = threading.Thread(target=ca_srv.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
            ca_thr.start()
            try:
                conn_ca = http.client.HTTPConnection("127.0.0.1", cfg_ca.ca_port, timeout=5)
                conn_ca.request("GET", "/install")
                r_inst = conn_ca.getresponse()
                body_inst = r_inst.read().decode("utf-8")
                assert r_inst.status == 200 and pair_code not in body_inst and "?token=" not in body_inst
                conn_ca.request("GET", "/ca.crt")
                r_crt = conn_ca.getresponse()
                crt_bytes = r_crt.read()
                assert r_crt.status == 200 and b"BEGIN CERTIFICATE" in crt_bytes
                conn_ca.close()
            finally:
                ca_srv.shutdown()
                ca_srv.server_close()

        # 6. Full in-process HTTP server integration tests (both loopback and simulated non-loopback LAN peer)
        port = srv_mod.find_free_port("127.0.0.1", 18800)
        cfg = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=port,
            lan_enabled=True,
            pair_code=pair_code,
            https_enabled=False,
            lan_ip="192.168.1.10",
            mdns_host="folio-test.local",
        )

        class TestSimulatedLanHandler(srv_mod.RangeExamRequestHandler):
            """Allows tests to simulate non-loopback LAN clients via X-Test-Peer-IP."""

            def _client_ip(self) -> str:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return sim if sim else super()._client_ip()

            def _client_is_loopback(self) -> bool:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return srv_mod.is_loopback_ip(sim) if sim else super()._client_is_loopback()

        def handler_factory(*h_args, **h_kwargs):
            return TestSimulatedLanHandler(*h_args, directory=str(serve_dir), **h_kwargs)

        httpd = srv_mod.FolioHTTPServer(("127.0.0.1", port), handler_factory, config=cfg)
        thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
        thr.start()

        def req(method: str, path: str, *, headers: dict | None = None, body: bytes | str | None = None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            hdrs = dict(headers or {})
            if isinstance(body, str):
                body_bytes = body.encode("utf-8")
            else:
                body_bytes = body
            conn.request(method, path, body=body_bytes, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            resp_hdrs = {k.lower(): v for k, v in resp.getheaders()}
            status = resp.status
            conn.close()
            return status, resp_hdrs, data

        try:
            # 6a. /icon-180.png & /sw.js
            st, hdrs, data = req("GET", "/icon-180.png")
            assert st == 200 and hdrs.get("content-type") == "image/png" and data[:8] == b"\x89PNG\r\n\x1a\n"

            st, hdrs, data = req("GET", "/sw.js")
            sw_txt = data.decode("utf-8")
            assert st == 200 and "CACHE_ALL_PAPERS" in sw_txt and "fetchWithTimeout" in sw_txt and "ielts-folio-papers-v1" in sw_txt

            # 6b. Range 206 Partial Content (no gzip!) + 416 invalid range
            st, hdrs, data = req("GET", "/papers/sample.mp3", headers={"Range": "bytes=0-15", "Accept-Encoding": "gzip"})
            assert st == 206 and data == mp3_payload[:16], f"Range 206 failed: status={st} len={len(data)}"
            assert hdrs.get("content-range") == f"bytes 0-15/{len(mp3_payload)}"
            assert "content-encoding" not in hdrs, "Range 206 audio must NEVER be gzipped"

            st, _hdrs, _data = req("GET", "/papers/sample.mp3", headers={"Range": "bytes=999999-1000000"})
            assert st == 416

            # 6c. gzip + ETag 304 on loopback HTML
            st, hdrs, data = req("GET", "/ielts-notes.html", headers={"Accept-Encoding": "gzip"})
            assert st == 200 and hdrs.get("content-encoding") == "gzip" and hdrs.get("etag")
            assert gzip.decompress(data).decode("utf-8") == html_body
            etag = hdrs["etag"]
            st, _hdrs, data = req("GET", "/ielts-notes.html", headers={"Accept-Encoding": "gzip", "If-None-Match": etag})
            assert st == 304 and data == b""

            # 6d. Non-loopback unauthenticated minimal /api/health
            lan_hdr = {"X-Test-Peer-IP": "192.168.1.50"}
            st, _hdrs, data = req("GET", "/api/health", headers=lan_hdr)
            health_unauth = json.loads(data.decode("utf-8"))
            assert st == 200
            assert set(health_unauth.keys()) == {"ok", "lanEnabled", "authRequired", "authenticated", "https", "port"}
            assert health_unauth["authenticated"] is False and health_unauth["authRequired"] is True
            assert "pairCode" not in health_unauth and "diskStats" not in health_unauth

            # 6e. Non-loopback unauthenticated HTML gate (401) -> ?token=654321 Cookie 302 -> Cookie access 200
            st, _hdrs, data = req("GET", "/ielts-notes.html", headers=lan_hdr)
            assert st == 401 and "配对码" in data.decode("utf-8") and "ielts-data-store" not in data.decode("utf-8")

            st, hdrs, _data = req("GET", f"/ielts-notes.html?token={pair_code}", headers=lan_hdr)
            assert st == 302 and hdrs.get("location") == "/ielts-notes.html"
            set_cookie = hdrs.get("set-cookie", "")
            assert "folio_auth=" in set_cookie and "HttpOnly" in set_cookie and "SameSite=Lax" in set_cookie
            cookie_kv = set_cookie.split(";", 1)[0]

            st, _hdrs, data = req("GET", "/ielts-notes.html", headers={**lan_hdr, "Cookie": cookie_kv})
            assert st == 200 and "ielts-data-store" in data.decode("utf-8")

            st, _hdrs, data = req("GET", "/api/state", headers={**lan_hdr, "Cookie": cookie_kv})
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True

            # 6f. Brute-force rate limiting (429 + Retry-After after 8 failures from 192.168.1.99)
            brute_hdr = {"X-Test-Peer-IP": "192.168.1.99", "Content-Type": "application/json"}
            statuses = []
            last_hdrs = {}
            for _ in range(9):
                st, hdrs, _data = req("POST", "/api/pair", headers=brute_hdr, body=json.dumps({"token": "000000"}))
                statuses.append(st)
                last_hdrs = hdrs
            assert statuses[:7] == [401] * 7, f"Expected first 7 wrong attempts to be 401, got {statuses}"
            assert 429 in statuses[7:], f"Expected 429 lockout on 8th+ failure, got {statuses}"
            assert int(last_hdrs.get("retry-after", "0")) >= 1

            # 6g. CSRF protection (403 on cross-site Origin / Sec-Fetch-Site / Origin: null)
            for csrf_hdr in (
                {"Origin": "https://evil.example", "Content-Type": "application/json"},
                {"Sec-Fetch-Site": "cross-site", "Content-Type": "application/json"},
                {"Origin": "null", "Content-Type": "application/json"},
                {"Origin": f"http://127.0.0.1:{port + 99}", "Sec-Fetch-Site": "same-site", "Content-Type": "application/json"},
            ):
                st, _hdrs, _data = req("POST", "/api/sync", headers=csrf_hdr, body=json.dumps({"meta": {}}))
                assert st == 403, f"Expected 403 CSRF rejection for {csrf_hdr}, got {st}"

            # 6h. /api/sync delta:true compact response & invalid note ID 400
            st, _hdrs, data = req(
                "POST",
                "/api/sync",
                headers={"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{port}"},
                body=json.dumps(
                    {
                        "delta": True,
                        "meta": {
                            "stateUpdatedAt": "2026-12-26T08:00:00Z",
                            "srs": {"w:reading:http_delta": [2, 20816, 1, 0]},
                        },
                    }
                ),
            )
            delta_resp = json.loads(data.decode("utf-8"))
            assert st == 200 and delta_resp["ok"] is True and delta_resp["delta"] is True and delta_resp["mode"] == "delta"
            assert "meta" not in delta_resp

            st, _hdrs, data = req(
                "POST",
                "/api/sync",
                headers={"Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "meta": {"stateUpdatedAt": "2026-12-26T08:05:00Z"},
                        "notes": [{"id": "INVALID-NOTE", "module": "writing", "title": "Bad", "date": "2026-12-26"}],
                    }
                ),
            )
            assert st == 400 and json.loads(data.decode("utf-8")).get("validationErrors")

            # 6i. /api/rebuild guardrails: 415 without application/json, 409 anti-downgrade when disk < baked HTML
            st, _hdrs, _data = req("POST", "/api/rebuild", headers={"Content-Type": "text/plain"}, body="{}")
            assert st == 415, f"Expected 415 on text/plain /api/rebuild, got {st}"

            # Reset disk meta SRS to 0 while baked HTML has 2 SRS -> must block with 409
            meta_json_path = pdir / "meta.json"
            m_obj = json.loads(meta_json_path.read_text(encoding="utf-8"))
            m_obj["srs"] = {}
            m_obj["lastMeaningfulEditAt"] = "2026-12-26T01:00:00Z"
            meta_json_path.write_text(json.dumps(m_obj, ensure_ascii=False, indent=2), encoding="utf-8")
            sync_mod._invalidate_file_caches(meta_json_path)

            st, _hdrs, data = req("POST", "/api/rebuild", headers={"Content-Type": "application/json"}, body="{}")
            rb_resp = json.loads(data.decode("utf-8"))
            assert st == 409 and rb_resp.get("blocked") is True, f"Expected 409 anti-downgrade block, got {st} {rb_resp}"
        finally:
            httpd.shutdown()
            httpd.server_close()

    print("  [PASS] start_exam_server.py V23: QR, mDNS, OpenSSL CA/SAN, PNG icon, SW, Range 206, gzip/304, auth/401/302/429/CSRF 403 & rebuild 415/409")


def test_v24_daily_review_cap_validation_and_merge() -> None:
    # 1. Schema declares studyPlan.dailyReviewCap as integer in [8, 40]
    schema = json.loads((ROOT / "schema" / "ielts-folio.schema.json").read_text(encoding="utf-8"))
    sp_props = schema["properties"]["meta"]["properties"]["studyPlan"]["properties"]
    cap_schema = sp_props.get("dailyReviewCap")
    assert isinstance(cap_schema, dict), "schema must declare meta.studyPlan.dailyReviewCap"
    assert cap_schema.get("type") == "integer" and cap_schema.get("minimum") == 8 and cap_schema.get("maximum") == 40

    # 2. validate.py accepts legal integer range [8..40] and omitted/None (backward compatibility)
    base_modules = {
        m: {"name": m.title(), "shortName": m[:1].upper(), "desc": f"{m} desc"}
        for m in ("writing", "speaking", "listening", "reading")
    }
    for good_cap in (8, 16, 24, 40, None, "__OMIT__"):
        sp = {
            "examDate": "2027-03-01",
            "targetOverall": 7.5,
            "vocabScope": "T1+T2",
            "weekdayMinutes": 90,
            "weekendMinutes": 180,
            "dailyMinutesBudget": 116,
            "studyDaysPerWeek": 6,
            "sprintBufferDays": 7,
        }
        if good_cap != "__OMIT__":
            sp["dailyReviewCap"] = good_cap
        meta = {
            "version": "3.0",
            "profile": "personal",
            "lastUpdated": "2026-12-26",
            "studyPlan": sp,
        }
        errs: list[str] = []
        validate_mod.validate_meta_and_modules(meta, base_modules, "personal", errs)
        assert not errs, f"Legal dailyReviewCap={good_cap!r} failed validation: {errs}"

    # 3. validate.py rejects out-of-range / non-integer / bool values
    for bad_cap in (0, 7, 41, 100, -5, 16.5, True, False, "16"):
        meta = {
            "version": "3.0",
            "profile": "personal",
            "lastUpdated": "2026-12-26",
            "studyPlan": {
                "examDate": "2027-03-01",
                "vocabScope": "T1+T2",
                "dailyReviewCap": bad_cap,
            },
        }
        errs = []
        validate_mod.validate_meta_and_modules(meta, base_modules, "personal", errs)
        assert any("dailyReviewCap" in e for e in errs), f"Illegal dailyReviewCap={bad_cap!r} was NOT rejected: {errs}"

    # 4. sync_state._merge_study_plan() preserves legal [8..40], inherits when omitted, clamps extremes & keeps absent
    m1 = sync_mod._merge_study_plan(
        {"examDate": "2027-03-01", "dailyReviewCap": 20},
        {"examDate": "2027-03-01", "dailyReviewCap": 28},
        inc_is_newer=True,
    )
    assert m1["dailyReviewCap"] == 28, f"Newer legal dailyReviewCap must win: {m1}"

    m2 = sync_mod._merge_study_plan(
        {"examDate": "2027-03-01", "dailyReviewCap": 22},
        {"examDate": "2027-03-01"},
        inc_is_newer=True,
    )
    assert m2["dailyReviewCap"] == 22, f"Omitted incoming dailyReviewCap must preserve existing value: {m2}"

    m3 = sync_mod._merge_study_plan(
        {"examDate": "2027-03-01"},
        {"examDate": "2027-03-01", "dailyReviewCap": 3},
        inc_is_newer=True,
    )
    assert m3["dailyReviewCap"] == 8, f"Below-range cap must clamp to 8 on merge: {m3}"

    m4 = sync_mod._merge_study_plan(
        {"examDate": "2027-03-01"},
        {"examDate": "2027-03-01", "dailyReviewCap": 99},
        inc_is_newer=True,
    )
    assert m4["dailyReviewCap"] == 40, f"Above-range cap must clamp to 40 on merge: {m4}"

    m5 = sync_mod._merge_study_plan(
        {"examDate": "2027-03-01"},
        {"examDate": "2027-03-01"},
        inc_is_newer=True,
    )
    assert "dailyReviewCap" not in m5, f"Legacy plans without dailyReviewCap must stay omitted: {m5}"

    # 5. End-to-end sync_meta_fast_path roundtrip preserves dailyReviewCap cleanly on disk
    with tempfile.TemporaryDirectory() as tmp:
        data_root = Path(tmp) / "data"
        pdir = _create_temp_profile(data_root, "personal")
        res = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "stateUpdatedAt": "2026-12-26T09:00:00Z",
                "studyPlan": {
                    "examDate": "2027-03-01",
                    "vocabScope": "T1+T2",
                    "dailyReviewCap": 24,
                },
            },
        )
        assert res["meta"]["studyPlan"]["dailyReviewCap"] == 24
        disk_meta = json.loads((pdir / "meta.json").read_text(encoding="utf-8"))
        assert disk_meta["studyPlan"]["dailyReviewCap"] == 24
        # Subsequent delta sync omitting studyPlan must keep dailyReviewCap=24
        res2 = sync_mod.sync_meta_fast_path(
            pdir,
            {
                "delta": True,
                "meta": {
                    "stateUpdatedAt": "2026-12-26T10:00:00Z",
                    "srs": {"w:reading:cap_keep": [3, 20820, 1, 0]},
                },
            },
            delta=True,
        )
        assert res2["meta"]["studyPlan"]["dailyReviewCap"] == 24

    print("  [PASS] V24 studyPlan.dailyReviewCap: schema, validate.py [8..40] guard & sync_state lossless merge")


def test_v25_dynamic_sw_fingerprint() -> None:
    """Verify V25 /sw.js dynamic APP_CACHE fingerprint refreshes immediately on entry HTML (mtime_ns, size) change."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        serve_dir = tmp_root / "dist" / "personal"
        serve_dir.mkdir(parents=True, exist_ok=True)
        _create_temp_profile(data_root, "personal")

        entry_path = serve_dir / "ielts-notes.html"
        entry_path.write_text("<!DOCTYPE html><html><body>v1</body></html>", encoding="utf-8")
        papers_dir = serve_dir / "papers"
        papers_dir.mkdir(parents=True, exist_ok=True)
        (papers_dir / "index.js").write_text("window.__IELTS_PAPER_INDEX__ = [];\n", encoding="utf-8")
        cam_sample = papers_dir / "cam17.js"
        cam_sample.write_text("window.__IELTS_PAPERS__ = {}; window.__IELTS_PAPERS__['cam17'] = {};\n", encoding="utf-8")

        ver1, sig1 = srv_mod.compute_app_cache_version(entry_path)
        assert re.fullmatch(r"[0-9a-f]{8}", ver1), f"Expected 8-hex SW fingerprint, got {ver1!r}"
        assert sig1[1] == entry_path.stat().st_size
        pver1, psig1 = srv_mod.compute_papers_cache_version(papers_dir)
        assert re.fullmatch(r"[0-9a-f]{8}", pver1), f"Expected 8-hex SW papers fingerprint, got {pver1!r}"
        assert len(psig1) == 2

        port = srv_mod.find_free_port("127.0.0.1", 18890)
        cfg = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=port,
            lan_enabled=False,
            pair_code="",
            https_enabled=False,
        )

        def handler_factory(*h_args, **h_kwargs):
            return srv_mod.RangeExamRequestHandler(*h_args, directory=str(serve_dir), **h_kwargs)

        httpd = srv_mod.FolioHTTPServer(("127.0.0.1", port), handler_factory, config=cfg)
        thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
        thr.start()

        def fetch_sw():
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request("GET", "/sw.js")
            resp = conn.getresponse()
            body = resp.read().decode("utf-8")
            hdrs = {k.lower(): v for k, v in resp.getheaders()}
            status = resp.status
            conn.close()
            return status, hdrs, body

        try:
            st1, hdrs1, sw1 = fetch_sw()
            assert st1 == 200
            assert "no-cache" in hdrs1.get("cache-control", "").lower()
            assert 'const APP_CACHE = "ielts-folio-app-v1"' in sw1, "APP_CACHE must stay stable (ielts-folio-app-v1) across rebuilds"
            assert f'const APP_FINGERPRINT = "{ver1}"' in sw1, f"Missing APP_FINGERPRINT {ver1} in /sw.js"
            assert f'const PAPERS_CACHE = "ielts-folio-papers-v1-{pver1}"' in sw1, f"Missing pver1 {pver1} in /sw.js"
            assert "const KEEP_CACHES = new Set([APP_CACHE, DICT_CACHE, PAPERS_CACHE, AUDIO_PACK_CACHE])" in sw1
            assert "AUDIO_PACK_CLIP_RE" in sw1 and "/audio/manifest.js" in sw1
            assert "buildRangeResponseFromFull" in sw1 and "status: 206" in sw1 and "CACHE_AUDIO_URLS" in sw1
            # Critical iOS Safari invariant: AUDIO_PACK_CLIP_RE MUST be handled BEFORE generic Range header bypass!
            assert sw1.index("if (AUDIO_PACK_CLIP_RE.test(p))") < sw1.index("if (req.headers && req.headers.has('range')) return;"), "AUDIO_PACK_CLIP_RE must precede Range bypass for iOS Safari 206 probes"

            # Unchanged entry HTML returns exact cached /sw.js bytes
            st1b, _hdrs1b, sw1b = fetch_sw()
            assert st1b == 200 and sw1b == sw1

            # 1) Mutate entry HTML size (simulating /api/rebuild writing updated HTML)
            entry_path.write_text(
                "<!DOCTYPE html><html><body>v2 rebuilt with extra bytes</body></html>",
                encoding="utf-8",
            )
            ver2, sig2 = srv_mod.compute_app_cache_version(entry_path)
            assert ver2 != ver1 and sig2 != sig1
            st2, _hdrs2, sw2 = fetch_sw()
            assert st2 == 200 and sw2 != sw1
            assert 'const APP_CACHE = "ielts-folio-app-v1"' in sw2
            assert f'const APP_FINGERPRINT = "{ver2}"' in sw2

            # 2) Mutate ONLY mtime while keeping identical byte size
            cur_st = entry_path.stat()
            os.utime(str(entry_path), ns=(cur_st.st_atime_ns, cur_st.st_mtime_ns + 5_000_000_000))
            ver3, sig3 = srv_mod.compute_app_cache_version(entry_path)
            assert sig3[1] == sig2[1], "Size must stay equal for mtime-only test"
            assert sig3[0] != sig2[0] and ver3 != ver2, "mtime_ns bump must produce a fresh fingerprint"
            st3, _hdrs3, sw3 = fetch_sw()
            assert st3 == 200 and sw3 != sw2
            assert 'const APP_CACHE = "ielts-folio-app-v1"' in sw3
            assert f'const APP_FINGERPRINT = "{ver3}"' in sw3

            # 3) Mutate /papers/cam17.js content/size -> PAPERS_CACHE fingerprint must refresh immediately
            cam_sample.write_text(
                "window.__IELTS_PAPERS__ = {}; window.__IELTS_PAPERS__['cam17'] = {updated: true};\n",
                encoding="utf-8",
            )
            pver2, psig2 = srv_mod.compute_papers_cache_version(papers_dir)
            assert pver2 != pver1 and psig2 != psig1
            st4, _hdrs4, sw4 = fetch_sw()
            assert st4 == 200 and sw4 != sw3
            assert f'const PAPERS_CACHE = "ielts-folio-papers-v1-{pver2}"' in sw4

            # 4) Mutate ONLY /papers/cam17.js mtime -> PAPERS_CACHE fingerprint must still refresh
            pst = cam_sample.stat()
            os.utime(str(cam_sample), ns=(pst.st_atime_ns, pst.st_mtime_ns + 5_000_000_000))
            pver3, psig3 = srv_mod.compute_papers_cache_version(papers_dir)
            assert pver3 != pver2 and psig3 != psig2
            st5, _hdrs5, sw5 = fetch_sw()
            assert st5 == 200 and sw5 != sw4
            assert f'const PAPERS_CACHE = "ielts-folio-papers-v1-{pver3}"' in sw5
        finally:
            httpd.shutdown()
            httpd.server_close()

    print("  [PASS] V25 /sw.js dynamic APP_CACHE & PAPERS_CACHE fingerprints refresh immediately on HTML/papers (mtime_ns, size) change")


def test_v254_offline_audio_pack_and_server_tts() -> None:
    """Verify V25.4 build_offline_audio.py hash parity, manifest writer & local /api/tts."""
    import http.client
    import importlib.util
    import socket
    import threading

    boa_spec = importlib.util.spec_from_file_location("build_offline_audio", ROOT / "scripts" / "build_offline_audio.py")
    assert boa_spec and boa_spec.loader
    boa = importlib.util.module_from_spec(boa_spec)
    boa_spec.loader.exec_module(boa)

    assert boa.format_phrase_for_tts("arrive at/in") == "arrive at, in"
    assert boa.format_phrase_for_tts("be familiar with sth") == "be familiar with something"
    assert boa.compute_auto_audio_hash(boa.normalize_auto_audio_key("arrive at/in")) == "03628f56f0ec"
    assert boa.compute_auto_audio_hash(boa.normalize_auto_audio_key("on one's own")) == "5cc611e26a75"

    # V25.5: verify PACK_EXAMPLES bucket collects packs[].items[].usage.examples[].en & listeningCard.dictationItems
    with tempfile.TemporaryDirectory() as tmp_ex:
        pdir_ex = Path(tmp_ex)
        sample_ex_en = (
            "The effectiveness of online university degrees is largely dependent on "
            "robust interactive mentoring rather than passive pre-recorded lectures."
        )
        (pdir_ex / "writing.json").write_text(
            json.dumps({
                "notes": [],
                "packs": [{
                    "id": "W-EX-01",
                    "tier": "T1",
                    "items": [{
                        "w": "be dependent on",
                        "m": "依赖于",
                        "usage": {"examples": [{"en": sample_ex_en, "cn": "测试例句"}]},
                    }],
                }],
            }, ensure_ascii=False),
            encoding="utf-8",
        )
        (pdir_ex / "listening.json").write_text(
            json.dumps({
                "notes": [{
                    "id": "L-EX-01",
                    "listeningCard": {
                        "dictationItems": [{
                            "sentence": "Please book your ____ in advance.",
                            "blanks": ["accommodation"],
                        }]
                    },
                }],
                "packs": [],
            }, ensure_ascii=False),
            encoding="utf-8",
        )
        (pdir_ex / "speaking.json").write_text(
            json.dumps({
                "notes": [{
                    "id": "S-EX-01",
                    "speakingCard": {
                        "questions": ["Do you prefer mornings or nights?"],
                        "idioms": [{"qIdx": 0, "phrase": "knock out demanding tasks", "meaning": "搞定烧脑任务"}],
                        "shadowScripts": [{
                            "qIdx": 0,
                            "stances": [{
                                "label": "早起派 (A)",
                                "text": "Honestly, I'm a morning person. Coffee wakes me up fast.",
                            }],
                        }],
                        "versions": [{
                            "qIdx": 0,
                            "tag": "Band 8.0 (Q1)",
                            "text": "I'm definitely a morning person. I knock out demanding tasks before noon.",
                        }],
                    },
                }],
                "packs": [],
            }, ensure_ascii=False),
            encoding="utf-8",
        )
        ex_entries = boa.collect_corpus_entries(pdir_ex)
        ex_hashes = {h for h, _, _ in ex_entries}
        exp_ex_hash = boa.compute_auto_audio_hash(boa.normalize_auto_audio_key(sample_ex_en))
        exp_dict_hash = boa.compute_auto_audio_hash(boa.normalize_auto_audio_key("Please book your accommodation in advance."))
        assert exp_ex_hash in ex_hashes, "PACK_EXAMPLES must collect Writing usage.examples[].en"
        assert exp_dict_hash in ex_hashes, "PACK_EXAMPLES must collect interpolated Listening dictationItems"
        for sp_expected in (
            "knock out demanding tasks",
            "Honestly, I'm a morning person. Coffee wakes me up fast.",
            "Honestly, I'm a morning person.",
            "Coffee wakes me up fast.",
            "I'm definitely a morning person. I knock out demanding tasks before noon.",
            "I knock out demanding tasks before noon.",
        ):
            sp_h = boa.compute_auto_audio_hash(boa.normalize_auto_audio_key(sp_expected))
            assert sp_h in ex_hashes, f"SPEAKING_SCRIPTS must collect {sp_expected!r}"
        starter_texts: list[str] = []
        boa._collect_speaking_starter_texts(ROOT / "src", starter_texts)
        assert any("knock out demanding tasks" in t for t in starter_texts), "SPEAKING_STARTER_CARDS idioms must be collected"
        assert any("morning person" in t for t in starter_texts), "SPEAKING_STARTER_CARDS scripts must be collected"

    with tempfile.TemporaryDirectory() as tmp:
        audio_root = Path(tmp) / "audio"
        clip = audio_root / "en-GB" / "03" / "03628f56f0ec.mp3"
        clip.parent.mkdir(parents=True, exist_ok=True)
        clip.write_bytes(b"ID3" + b"\x00" * 600)
        counts = boa.write_manifest_js(audio_root, {"en-GB": "en-GB-SoniaNeural"})
        assert counts == {"en-GB": 1}
        mf = (audio_root / "manifest.js").read_text(encoding="utf-8")
        assert "03628f56f0ec" in mf and "__IELTS_AUDIO_MANIFEST" in mf

        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        serve_dir = tmp_root / "dist" / "personal"
        serve_dir.mkdir(parents=True, exist_ok=True)
        _create_temp_profile(data_root, "personal")
        (serve_dir / "ielts-notes.html").write_text("<html></html>", encoding="utf-8")

        port = srv_mod.find_free_port("127.0.0.1", 18910)
        cfg = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=port,
            lan_enabled=False,
            pair_code="",
            https_enabled=False,
        )

        def handler_factory(*h_args, **h_kwargs):
            return srv_mod.RangeExamRequestHandler(*h_args, directory=str(serve_dir), **h_kwargs)

        httpd = srv_mod.FolioHTTPServer(("127.0.0.1", port), handler_factory, config=cfg)
        th = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
        th.start()
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
            conn.request("GET", "/api/tts?text=")
            r_bad = conn.getresponse()
            r_bad.read()
            assert r_bad.status == 400
            conn.close()

            if sys.platform == "win32":
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
                conn.request("GET", "/api/tts?text=arrive+at,+in&accent=en-GB")
                r_ok = conn.getresponse()
                wav_data = r_ok.read()
                conn.close()
                assert r_ok.status == 200, f"Expected 200 from local SAPI5 /api/tts, got {r_ok.status}"
                assert wav_data[:4] == b"RIFF" and len(wav_data) > 1000
        finally:
            httpd.shutdown()
            httpd.server_close()

    print("  [PASS] V25.4 build_offline_audio.py hash parity/manifest & local server offline /api/tts WAV synthesis")


def test_v2551_speaking_qidx_validation() -> None:
    """Ensure validate.py accepts optional non-negative int qIdx on speakingCard versions/idioms and rejects invalid ones."""
    valid_card = {
        "part": "Part 1 · Daily Routine",
        "questions": ["Q1?", "Q2?", "Q3?"],
        "versions": [
            {"qIdx": 0, "tag": "Band 8.0 (Q1)", "text": "Q1 model."},
            {"qIdx": 2, "tag": "Band 8.0 (Q3)", "text": "Q3 model."},
        ],
        "idioms": [
            {"qIdx": 0, "phrase": "morning person", "meaning": "早起型"},
            {"qIdx": 2, "phrase": "earlier night", "meaning": "早点睡"},
        ],
        "pronunciationTips": ["**Q1**：tip 1", "**Q3**：tip 3"],
    }
    errs_ok: list[str] = []
    validate_mod._validate_speaking_card(valid_card, "speakingCard", errs_ok)
    assert not errs_ok, f"Expected valid qIdx speakingCard, got errors: {errs_ok}"

    bad_card = {
        "part": "Part 1",
        "versions": [{"qIdx": -1, "tag": "Bad", "text": "Model."}],
        "idioms": [{"qIdx": "Q1", "phrase": "test", "meaning": "测试"}],
    }
    errs_bad: list[str] = []
    validate_mod._validate_speaking_card(bad_card, "speakingCard", errs_bad)
    assert any("versions[0].qIdx" in e for e in errs_bad), f"Expected negative version qIdx error, got {errs_bad}"
    assert any("idioms[0].qIdx" in e for e in errs_bad), f"Expected string idiom qIdx error, got {errs_bad}"
    print("  [PASS] V25.5.1 speakingCard versions[].qIdx & idioms[].qIdx schema validation")


def test_v26_papers_validator() -> None:
    """Verify validate_papers_dir catches duplicate MP3 MD5, footnote mismatch, spoiler/trivial optionsBox, paper wording, malformed SVG, multi/match & parenthesized answers."""
    # 1. Real demo papers dir (if built locally; dist/ is gitignored in CI) must pass cleanly with zero warnings
    demo_papers = ROOT / "dist" / "demo" / "papers"
    if demo_papers.is_dir():
        ok_demo, errs_demo, warns_demo, stats_demo = validate_mod.validate_papers_dir(demo_papers)
        assert ok_demo and not errs_demo and not warns_demo, f"Demo papers invalid: errs={errs_demo}, warns={warns_demo}"
        assert stats_demo["packs"] >= 1 and stats_demo["questions"] >= 80

    # 2. Real personal papers dir (if present) must pass in default mode and fail in strict_audio mode on documented corrupt-duplicate MP3
    personal_papers = ROOT / "dist" / "personal" / "papers"
    if personal_papers.is_dir():
        ok_p, errs_p, warns_p, stats_p = validate_mod.validate_papers_dir(personal_papers, strict_audio=False)
        assert ok_p and not errs_p, f"Personal papers invalid: {errs_p}"
        assert stats_p["packs"] == 5 and stats_p["tests"] == 20 and stats_p["questions"] == 1600
        assert any("ba8c9b8778a64ef2b5789d9605083972" in w for w in warns_p), f"Expected duplicate MP3 warning, got {warns_p}"
        ok_strict, errs_strict, _, _ = validate_mod.validate_papers_dir(personal_papers, strict_audio=True)
        assert not ok_strict and any("ba8c9b8778a64ef2b5789d9605083972" in e for e in errs_strict)

    # 3. Synthetic clean paper pack must pass cleanly even in CI where dist/demo/papers/ does not exist
    with tempfile.TemporaryDirectory() as tmp_clean:
        clean_dist = Path(tmp_clean) / "dist"
        clean_pdir = clean_dist / "papers"
        clean_aud = clean_pdir / "audio" / "demo"
        clean_aud.mkdir(parents=True, exist_ok=True)
        (clean_aud / "ok_p1.mp3").write_bytes(b"ID3" + (b"\x11" * 60_000))
        clean_pack = {
            "bookId": "demo_clean",
            "tests": [
                {
                    "id": "CLN-01",
                    "listening": {
                        "parts": [
                            {
                                "partNum": 1,
                                "audioRel": "papers/audio/demo/ok_p1.mp3",
                                "groups": [
                                    {
                                        "range": [1, 2],
                                        "type": "match",
                                        "instruction": "Label the map below. Choose the correct letter, A-B.",
                                        "chartSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect x='5' y='5' width='40' height='40'/></svg>",
                                        "optionKeys": ["A", "B"],
                                    }
                                ],
                            }
                        ],
                        "answers": {"1": ["A"], "2": ["B"]},
                    },
                    "reading": {
                        "passages": [
                            {
                                "passageNum": 1,
                                "paragraphs": [
                                    {"label": "A", "text": "A well-documented term* appears here."},
                                    {"label": "", "text": "* term: a brief glossary explanation"},
                                ],
                                "groups": [
                                    {
                                        "range": [1, 2],
                                        "type": "gap",
                                        "instruction": "Complete the summary below.",
                                        "body": "Use {{1}} and {{2}} here.",
                                    }
                                ],
                            }
                        ],
                        "answers": {"1": ["string", "strings"], "2": ["glossary"]},
                    },
                }
            ],
        }
        (clean_pdir / "demo_clean.js").write_text(
            "window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};\n"
            + "window.__IELTS_PAPERS__['demo_clean'] = "
            + json.dumps(clean_pack)
            + ";\n",
            encoding="utf-8",
        )
        ok_c, errs_c, warns_c, stats_c = validate_mod.validate_papers_dir(clean_pdir)
        assert ok_c and not errs_c and not warns_c, f"Clean synthetic pack failed: errs={errs_c}, warns={warns_c}"
        assert stats_c["packs"] == 1 and stats_c["tests"] == 1 and stats_c["questions"] == 4
        assert stats_c["svgs"] == 1 and stats_c["audio_files"] == 1

    # 4. Synthetic broken paper pack must trigger every Track A guardrail
    with tempfile.TemporaryDirectory() as tmp:
        dist_base = Path(tmp) / "dist"
        pdir = dist_base / "papers"
        aud_dir = pdir / "audio" / "demo"
        aud_dir.mkdir(parents=True, exist_ok=True)
        dup_bytes = b"ID3" + (b"\x55" * 60_000)
        (aud_dir / "p1.mp3").write_bytes(dup_bytes)
        (aud_dir / "p2.mp3").write_bytes(dup_bytes)

        broken_pack = {
            "bookId": "demo_broken",
            "tests": [
                {
                    "id": "BRK-01",
                    "listening": {
                        "parts": [
                            {
                                "partNum": 1,
                                "audioRel": "papers/audio/demo/p1.mp3",
                                "groups": [
                                    {
                                        "range": [1, 2],
                                        "type": "multi",
                                        "instruction": "Choose TWO letters, A-E, in boxes 1-2 on your answer sheet.",
                                    }
                                ],
                            },
                            {
                                "partNum": 2,
                                "audioRel": "papers/audio/demo/p2.mp3",
                                "groups": [
                                    {
                                        "range": [3, 4],
                                        "type": "match",
                                        "instruction": "Label the map below.",
                                        "chartSvg": "<svg viewBox='0 0 100 100'><rect></svg>",
                                        "optionsBox": [
                                            {"key": "A", "text": "Location A"},
                                            {"key": "B", "text": "Location B"},
                                        ],
                                    }
                                ],
                            },
                        ],
                        "answers": {
                            "1": ["A", "B"],
                            "2": ["A", "B"],
                            "3": ["A"],
                            "4": ["A"],
                        },
                    },
                    "reading": {
                        "passages": [
                            {
                                "passageNum": 1,
                                "paragraphs": [{"label": "A", "text": "A sample term* without glossary."}],
                                "groups": [
                                    {
                                        "range": [1, 1],
                                        "type": "gap",
                                        "instruction": "Complete the note below.",
                                        "body": "Use {{1}} here.",
                                    }
                                ],
                            }
                        ],
                        "answers": {"1": ["string(s)"]},
                    },
                }
            ],
        }
        (pdir / "demo_broken.js").write_text(
            "window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};\n"
            + "window.__IELTS_PAPERS__['demo_broken'] = "
            + json.dumps(broken_pack)
            + ";\n",
            encoding="utf-8",
        )
        ok_b, errs_b, _, _ = validate_mod.validate_papers_dir(pdir)
        assert not ok_b, "Broken synthetic pack must fail validation"
        joined = "\n".join(errs_b)
        for needle in (
            "Duplicate MP3 audio MD5",
            "footnote marker mismatch",
            "paper-and-pencil instruction wording",
            "malformed inline SVG XML",
            "map group must not contain optionsBox",
            "trivial optionsBox",
            "duplicated answer array",
            "more than once",
            "raw parenthetical syntax",
        ):
            assert needle in joined, f"Expected validator error containing {needle!r}, got:\n{joined}"

    print("  [PASS] V26 validate_papers_dir: demo/personal packs, duplicate MP3 MD5, SVG, footnotes, optionsBox & answer syntax guards")


def test_v258_pwa_sw_auth_persistence_and_san() -> None:
    """Verify V25.8 /sw.js bypass/pass-through, persisted auth_secret across restarts, --rotate-auth-secret, /api/health & /api/pair, and X.509 SAN checks."""
    # 1. CLI flag --rotate-auth-secret parses cleanly
    parsed_args = srv_mod.build_arg_parser().parse_args(["--lan", "--rotate-auth-secret"])
    assert parsed_args.lan is True and parsed_args.rotate_auth_secret is True

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        serve_dir = tmp_root / "dist" / "personal"
        cert_dir = tmp_root / "isolated_certs"
        serve_dir.mkdir(parents=True, exist_ok=True)
        pdir = _create_temp_profile(
            data_root,
            "personal",
            srs={"w:writing:v258_seed": [2, 20815, 1, 0, None, "n. 持久会话种子词", 1798200000]},
        )
        entry_path = serve_dir / "ielts-notes.html"
        entry_path.write_text(
            '<!DOCTYPE html><html><head><title>V25.8</title></head><body><script id="ielts-data-store" type="application/json">{"meta":{"profile":"personal"}}</script></body></html>',
            encoding="utf-8",
        )

        # 2. Test isolation: custom serve_dir outside repo with default data_dir never touches repo data/.certs
        isolated_fallback = srv_mod.resolve_certs_dir(
            srv_mod.DEFAULT_DATA_DIR / "personal",
            serve_dir,
            srv_mod.DEFAULT_DATA_DIR,
            cert_dir=None,
        )
        assert isolated_fallback == (serve_dir / ".certs").resolve(), (
            f"Custom temp serve_dir must isolate certs from repo data/: got {isolated_fallback}"
        )

        # Verify APP_CACHE version changed from pre-V25.8 hash so existing iPhones auto-update /sw.js
        st_entry = entry_path.stat()
        legacy_ver = srv_mod.hashlib.sha256(
            f"{entry_path.name}:{int(st_entry.st_mtime_ns)}:{int(st_entry.st_size)}".encode("utf-8")
        ).hexdigest()[:8]
        cur_ver, _sig = srv_mod.compute_app_cache_version(entry_path)
        assert cur_ver != legacy_ver, "V25.8 APP_CACHE hash must differ from legacy V25 hash to force iOS SW update"

        class SimLanHandler(srv_mod.RangeExamRequestHandler):
            def _client_ip(self) -> str:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return sim if sim else super()._client_ip()

            def _client_is_loopback(self) -> bool:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return srv_mod.is_loopback_ip(sim) if sim else super()._client_is_loopback()

        def start_instance(*, pair_code: str, rotate_secret: bool = False):
            port = srv_mod.find_free_port("127.0.0.1", 18940)
            cfg = srv_mod.FolioServerConfig(
                serve_dir=serve_dir,
                entry_file="ielts-notes.html",
                profile="personal",
                data_dir=data_root,
                host="127.0.0.1",
                port=port,
                lan_enabled=True,
                pair_code=pair_code,
                https_enabled=False,
                lan_ip="192.168.1.10",
                mdns_host="folio-v258.local",
                cert_dir=cert_dir,
                rotate_auth_secret=rotate_secret,
            )

            def hfactory(*h_args, **h_kwargs):
                return SimLanHandler(*h_args, directory=str(serve_dir), **h_kwargs)

            httpd = srv_mod.FolioHTTPServer(("127.0.0.1", port), hfactory, config=cfg)
            thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
            thr.start()
            return httpd, cfg, port

        def req(port: int, method: str, path: str, *, headers: dict | None = None, body: str | None = None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request(method, path, body=body.encode("utf-8") if body is not None else None, headers=headers or {})
            resp = conn.getresponse()
            data = resp.read()
            hdrs = {k.lower(): v for k, v in resp.getheaders()}
            status = resp.status
            conn.close()
            return status, hdrs, data

        lan_hdr = {"X-Test-Peer-IP": "192.168.1.77"}

        # 3. Server instance #1: /sw.js bypass + pass-through & QR ?token= 302 cookie issuance
        httpd1, cfg1, port1 = start_instance(pair_code="112233", rotate_secret=False)
        try:
            secret_file = cert_dir / srv_mod.AUTH_SECRET_FILENAME
            assert secret_file.is_file(), f"Expected persisted secret file at {secret_file}"
            secret_hex1 = secret_file.read_text(encoding="utf-8").strip()
            assert re.fullmatch(r"[0-9a-f]{64}", secret_hex1), "auth_secret.key must be 64-hex (32 bytes)"

            # 3a. Verify /sw.js iOS WebKit safety: stable APP_CACHE, dynamic APP_FINGERPRINT, zero fetch(request, { signal }),
            #     ?token=/pair bypass, cache-first branch (no timeout when empty + Chinese recovery HTML; Promise.race + waitUntil when cached)
            st, _hdrs, sw_raw = req(port1, "GET", "/sw.js")
            assert st == 200
            sw_js = sw_raw.decode("utf-8")
            assert f'const SW_VERSION = "{srv_mod.SW_SCHEMA_VERSION}"' in sw_js
            assert 'const APP_CACHE = "ielts-folio-app-v1"' in sw_js
            assert f'const APP_FINGERPRINT = "{cur_ver}"' in sw_js
            assert "fetch(request, { signal" not in sw_js, "Must NEVER pass { signal } to fetch(request) in /sw.js (iOS Safari TypeError)"
            assert "ctrl.signal" not in sw_js, "Must NEVER pass AbortController signal to fetch(request) in /sw.js"
            assert "url.searchParams.has('token')" in sw_js
            assert "p === '/api/pair'" in sw_js
            assert "p.startsWith('/pair')" in sw_js
            assert sw_js.index("url.searchParams.has('token')") < sw_js.index("handleNavigationNetworkFirst(req, event)")
            assert "isDirectPassThroughNavResponse" in sw_js
            assert "netRes.type === 'opaqueredirect'" in sw_js or "res.type === 'opaqueredirect'" in sw_js
            assert "res.status >= 300 && res.status < 400" in sw_js
            assert "res.status === 401" in sw_js
            assert "res.status === 429" in sw_js
            assert "重新连接" in sw_js and "text/html; charset=utf-8" in sw_js
            nav_idx = sw_js.index("async function handleNavigationNetworkFirst(request, event)")
            nav_end = sw_js.index("async function handleDictCacheFirst")
            nav_fn = sw_js[nav_idx:nav_end]
            for needle in (
                "if (!cached)",
                "await fetch(request)",
                "buildNavRecoveryHtmlResponse",
                "event.waitUntil(",
                "revalidatePromise",
                "storeNavigationHtml(",
            ):
                assert needle in nav_fn, f"handleNavigationNetworkFirst missing {needle!r}"
            assert nav_fn.index("await appCache.match(") < nav_fn.index("fetch(request)"), "Must inspect cache BEFORE fetch"

            # 3a-vm. Execute generated /sw.js inside Node VM (when node is available) simulating strict Safari WebKit rules
            node_bin = shutil.which("node")
            if node_bin:
                sw_tmp_path = tmp_root / "sw_v258_check.js"
                sw_tmp_path.write_text(sw_js, encoding="utf-8")
                chk = subprocess.run([node_bin, "--check", str(sw_tmp_path)], capture_output=True, text=True, timeout=15)
                assert chk.returncode == 0, f"node --check failed on /sw.js: {chk.stderr}"
                vm_script = r"""
const fs = require('fs');
const vm = require('vm');
const swCode = fs.readFileSync(process.argv[1], 'utf8').replace('const NAV_TIMEOUT_MS = 2500;', 'const NAV_TIMEOUT_MS = 60;');
const listeners = {};
const cacheStore = new Map();
const openCache = (name) => {
  if (!cacheStore.has(name)) cacheStore.set(name, new Map());
  const m = cacheStore.get(name);
  return {
    async put(k, v) { m.set(typeof k === 'string' ? k : k.url, v); },
    async match(k) { return m.get(typeof k === 'string' ? k : k.url) || null; },
    async keys() { return Array.from(m.keys()).map((u) => ({ url: 'https://host.local:8765' + u })); }
  };
};
let mockFetchImpl = async () => { throw new Error('offline'); };
class FakeResponse {
  constructor(body, init = {}) {
    this.body = body;
    this.status = init.status !== undefined ? init.status : 200;
    this.statusText = init.statusText || '';
    this.type = init.type || 'basic';
    this.ok = this.status >= 200 && this.status < 300;
    const hdrMap = {};
    for (const [k, v] of Object.entries(init.headers || {})) hdrMap[k.toLowerCase()] = v;
    this.headers = { get: (k) => hdrMap[String(k).toLowerCase()] || null };
  }
  clone() { return this; }
}
const ctx = {
  URL, Set, Map, Promise, Error, Object, Array, String, Number, Boolean, setTimeout, clearTimeout,
  Response: FakeResponse,
  Request: class FakeRequest { constructor(u, init = {}) { this.url = u; this.method = init.method || 'GET'; } },
  caches: {
    async open(n) { return openCache(n); },
    async keys() { return Array.from(cacheStore.keys()); },
    async delete(k) { cacheStore.delete(k); }
  },
  fetch: function(req, init) {
    // Enforce Safari/WebKit invariant: navigate Request MUST NOT receive a 2nd init argument!
    if (req && typeof req === 'object' && req.mode === 'navigate' && arguments.length > 1 && init !== undefined) {
      throw new TypeError('Safari WebKit forbids 2nd init arg on navigate Request');
    }
    return mockFetchImpl(req, init);
  },
  self: {
    location: { origin: 'https://host.local:8765' },
    addEventListener(ev, fn) { listeners[ev] = fn; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [] }
  }
};
vm.createContext(ctx);
vm.runInContext(swCode, ctx);
(async () => {
  const waitPromises = [];
  const dispatch = (url, mode = 'navigate') => {
    let responded = null;
    const ev = {
      request: { method: 'GET', url, mode, headers: { has: () => false, get: () => null } },
      respondWith(p) { responded = p; },
      waitUntil(p) { waitPromises.push(p); }
    };
    listeners.fetch(ev);
    return responded;
  };
  // 1. Native bypass for ?token=, /api/pair, /pair*
  for (const u of [
    'https://host.local:8765/ielts-notes.html?token=112233',
    'https://host.local:8765/?token=112233',
    'https://host.local:8765/api/pair',
    'https://host.local:8765/pair',
    'https://host.local:8765/pair/code'
  ]) {
    if (dispatch(u) !== null) throw new Error('SW intercepted ' + u);
  }
  // 2. Cache-empty + network reject -> observable Chinese HTML recovery page (503 text/html + reload button)
  mockFetchImpl = async () => { throw new Error('ECONNREFUSED simulated'); };
  const rec = await dispatch('https://host.local:8765/ielts-notes.html');
  if (rec.status !== 503) throw new Error('Expected 503 recovery, got ' + rec.status);
  if (!String(rec.headers.get('content-type') || '').includes('text/html')) throw new Error('Recovery must be text/html');
  if (!rec.body.includes('重新连接') || !rec.body.includes('ECONNREFUSED simulated')) throw new Error('Recovery missing reason or button');
  const appBucket = cacheStore.get('ielts-folio-app-v1');
  if (appBucket && appBucket.size > 0) throw new Error('Recovery/error must not populate APP_CACHE');

  // 3. Cache-empty + opaqueredirect/302/401/429 -> direct passthrough, never cached
  for (const [lbl, rObj] of [
    ['opaqueredirect', new FakeResponse('', { status: 0, type: 'opaqueredirect' })],
    ['302', new FakeResponse('', { status: 302 })],
    ['401', new FakeResponse('gate', { status: 401, headers: { 'Content-Type': 'text/html' } })],
    ['429', new FakeResponse('limit', { status: 429, headers: { 'Content-Type': 'text/html' } })]
  ]) {
    mockFetchImpl = async () => rObj;
    const out = await dispatch('https://host.local:8765/ielts-notes.html');
    if (out !== rObj) throw new Error('Cache-empty failed passthrough for ' + lbl);
    if (appBucket && appBucket.size > 0) throw new Error('Non-200 cached on empty for ' + lbl);
  }

  // 4. Cache-empty + slow 200 HTML (> NAV_TIMEOUT_MS=60ms) -> MUST NOT timeout, caches atomically!
  const htmlV1 = new FakeResponse('<html>v1</html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  mockFetchImpl = () => new Promise((resolve) => setTimeout(() => resolve(htmlV1), 120));
  const outSlowEmpty = await dispatch('https://host.local:8765/ielts-notes.html');
  if (outSlowEmpty !== htmlV1) throw new Error('Cache-empty must await slow fetch without 2.5s timeout');
  if (cacheStore.get('ielts-folio-app-v1').get('/ielts-notes.html') !== htmlV1) throw new Error('htmlV1 not cached');

  // 5. Cache-present + 401 / opaqueredirect (V26.2 0ms SWR) -> returns cached htmlV1 immediately AND background fetch NEVER overwrites APP_CACHE!
  const gate401 = new FakeResponse('gate', { status: 401, headers: { 'Content-Type': 'text/html' } });
  mockFetchImpl = async () => gate401;
  waitPromises.length = 0;
  const out401 = await dispatch('https://host.local:8765/ielts-notes.html');
  if (out401 !== htmlV1) throw new Error('V26.2 SWR cache-present must return cached htmlV1 immediately');
  if (waitPromises.length === 0) throw new Error('V26.2 SWR must schedule background revalidation via event.waitUntil');
  await Promise.all(waitPromises);
  if (cacheStore.get('ielts-folio-app-v1').get('/ielts-notes.html') !== htmlV1) throw new Error('401 overwrote cache');

  // 6. Cache-present + slow 200 HTML (> 60ms) -> V26.2 SWR serves cached htmlV1 in 0ms AND waitUntil refreshes to htmlV2!
  const htmlV2 = new FakeResponse('<html>v2</html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  mockFetchImpl = () => new Promise((resolve) => setTimeout(() => resolve(htmlV2), 120));
  waitPromises.length = 0;
  const t0 = Date.now();
  const outSwr = await dispatch('https://host.local:8765/ielts-notes.html');
  const elapsedMs = Date.now() - t0;
  if (outSwr !== htmlV1) throw new Error('V26.2 SWR must serve cached htmlV1 immediately');
  if (elapsedMs >= 100) throw new Error('V26.2 SWR waited for slow network instead of 0ms cached return: ' + elapsedMs + 'ms');
  if (waitPromises.length === 0) throw new Error('Background update must be registered via event.waitUntil');
  await Promise.all(waitPromises);
  if (cacheStore.get('ielts-folio-app-v1').get('/ielts-notes.html') !== htmlV2) throw new Error('Background update failed to refresh cache to htmlV2');

  // 7. Cache-present + offline reject -> serves latest cached htmlV2 immediately
  mockFetchImpl = async () => { throw new Error('offline'); };
  const outOff = await dispatch('https://host.local:8765/ielts-notes.html');
  if (outOff !== htmlV2) throw new Error('Offline fallback must serve htmlV2');

  // 8. Activate preserves ielts-folio-app-v1 and prunes legacy ielts-folio-app-deadbeef
  openCache('ielts-folio-app-deadbeef');
  const actWait = [];
  listeners.activate({ waitUntil(p) { actWait.push(p); } });
  await Promise.all(actWait);
  if (!cacheStore.has('ielts-folio-app-v1')) throw new Error('activate deleted stable APP_CACHE');
  if (cacheStore.has('ielts-folio-app-deadbeef')) throw new Error('activate failed to prune legacy cache');
  if (cacheStore.get('ielts-folio-app-v1').get('/ielts-notes.html') !== htmlV2) throw new Error('activate lost cached HTML');
})().catch((e) => { console.error(e); process.exit(1); });
"""
                vm_res = subprocess.run([node_bin, "-e", vm_script, str(sw_tmp_path)], capture_output=True, text=True, timeout=15)
                assert vm_res.returncode == 0, f"SW Node VM behavioral check failed: {vm_res.stderr}\n{vm_res.stdout}"

            # 3b. QR scan ?token=112233 -> 302 + long-lived HttpOnly cookie (and Secure when HTTPS)
            st, hdrs, _data = req(
                port1,
                "GET",
                "/ielts-notes.html?token=112233",
                headers={**lan_hdr, "X-Forwarded-Proto": "https"},
            )
            assert st == 302 and hdrs.get("location") == "/ielts-notes.html"
            sc = hdrs.get("set-cookie", "")
            for flag in ("folio_auth=", "Max-Age=2592000", "Path=/", "HttpOnly", "SameSite=Lax", "Secure"):
                assert flag in sc, f"Missing cookie attribute {flag!r} in {sc!r}"
            cookie1 = sc.split(";", 1)[0]

            # 3c. Cookie from instance #1 works on /api/state
            st, _hdrs, data = req(port1, "GET", "/api/state", headers={**lan_hdr, "Cookie": cookie1})
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True
        finally:
            httpd1.shutdown()
            httpd1.server_close()

        # 4. Server instance #2 (restarted with DIFFERENT random pair code on same cert_dir):
        #    persisted auth_secret.key MUST keep instance #1's cookie valid across restart!
        httpd2, cfg2, port2 = start_instance(pair_code="445566", rotate_secret=False)
        try:
            assert cfg2._auth_secret == cfg1._auth_secret, "Persisted _auth_secret must survive server restart"
            assert cfg2.auth_cookie_value == cfg1.auth_cookie_value, "Cookie value must remain valid across restarts"

            # Unauthenticated /api/health returns minimal fields without leaking user data
            st, _hdrs, data = req(port2, "GET", "/api/health", headers=lan_hdr)
            h_unauth = json.loads(data.decode("utf-8"))
            assert st == 200
            assert set(h_unauth.keys()) == {"ok", "lanEnabled", "authRequired", "authenticated", "https", "port"}
            assert h_unauth["ok"] is True and h_unauth["authRequired"] is True and h_unauth["authenticated"] is False
            for forbidden in ("diskStats", "bakedHtmlStats", "pairCode", "notebookId", "profile", "qrSvg"):
                assert forbidden not in h_unauth, f"Unauthenticated /api/health leaked {forbidden}"

            # Instance #1 cookie STILL authenticates on instance #2 (/api/health, /api/state, /api/sync, HTML)
            st, hdrs, data = req(port2, "GET", "/api/health", headers={**lan_hdr, "Cookie": cookie1})
            h_auth = json.loads(data.decode("utf-8"))
            assert st == 200 and h_auth["ok"] is True and h_auth["authenticated"] is True and h_auth["authRequired"] is True
            assert "Max-Age=2592000" in hdrs.get("set-cookie", ""), "Authenticated LAN /api/health should refresh Max-Age cookie"

            st, _hdrs, data = req(port2, "GET", "/api/state", headers={**lan_hdr, "Cookie": cookie1})
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True

            st, _hdrs, data = req(
                port2,
                "POST",
                "/api/sync",
                headers={
                    **lan_hdr,
                    "Cookie": cookie1,
                    "Content-Type": "application/json",
                    "Origin": f"http://127.0.0.1:{port2}",
                    "Sec-Fetch-Site": "same-origin",
                },
                body=json.dumps(
                    {
                        "delta": True,
                        "meta": {
                            "stateUpdatedAt": "2026-12-28T03:00:00Z",
                            "srs": {"w:writing:after_restart": [2, 20816, 1, 0]},
                        },
                    }
                ),
            )
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True
        finally:
            httpd2.shutdown()
            httpd2.server_close()

        # 5. Server instance #3 with rotate_auth_secret=True: old cookie MUST be invalidated & POST /api/pair {code} re-pairs cleanly
        httpd3, cfg3, port3 = start_instance(pair_code="778899", rotate_secret=True)
        try:
            assert cfg3.auth_secret_rotated is True
            assert cfg3._auth_secret != cfg1._auth_secret, "rotate_auth_secret=True must generate a brand-new secret"
            assert cfg3.auth_cookie_value != cfg1.auth_cookie_value

            # Old cookie is rejected everywhere
            st, _hdrs, _data = req(port3, "GET", "/api/state", headers={**lan_hdr, "Cookie": cookie1})
            assert st == 401, f"Rotated secret must reject old cookie on /api/state, got {st}"

            st, _hdrs, data = req(port3, "GET", "/api/health", headers={**lan_hdr, "Cookie": cookie1})
            h_rot = json.loads(data.decode("utf-8"))
            assert st == 200 and h_rot["authenticated"] is False and h_rot["authRequired"] is True
            assert "diskStats" not in h_rot and "pairCode" not in h_rot

            # Wrong code via JSON {code} -> 401
            st, _hdrs, data = req(
                port3,
                "POST",
                "/api/pair",
                headers={
                    **lan_hdr,
                    "Cookie": cookie1,
                    "Content-Type": "application/json",
                    "Origin": f"http://127.0.0.1:{port3}",
                    "Sec-Fetch-Site": "same-origin",
                },
                body=json.dumps({"code": "000000"}),
            )
            assert st == 401 and json.loads(data.decode("utf-8")).get("authRequired") is True

            # Valid code via JSON {code} -> 200 + Set-Cookie (Max-Age=2592000) -> immediately unlocks /api/state & /api/health
            st, hdrs, data = req(
                port3,
                "POST",
                "/api/pair",
                headers={
                    **lan_hdr,
                    "Cookie": cookie1,
                    "Content-Type": "application/json",
                    "Origin": f"http://127.0.0.1:{port3}",
                    "Sec-Fetch-Site": "same-origin",
                },
                body=json.dumps({"code": "778899"}),
            )
            pair_resp = json.loads(data.decode("utf-8"))
            assert st == 200 and pair_resp.get("ok") is True and pair_resp.get("authenticated") is True
            sc3 = hdrs.get("set-cookie", "")
            for flag in ("folio_auth=", "Max-Age=2592000", "Path=/", "HttpOnly", "SameSite=Lax"):
                assert flag in sc3, f"POST /api/pair missing cookie flag {flag!r} in {sc3!r}"
            cookie3 = sc3.split(";", 1)[0]

            st, _hdrs, data = req(port3, "GET", "/api/health", headers={**lan_hdr, "Cookie": cookie3})
            assert st == 200 and json.loads(data.decode("utf-8"))["authenticated"] is True
            st, _hdrs, data = req(port3, "GET", "/api/state", headers={**lan_hdr, "Cookie": cookie3})
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True
        finally:
            httpd3.shutdown()
            httpd3.server_close()

        # 6. Leaf TLS cert SAN check on startup (verifies actual X.509 SANs even if server_san.json is stale)
        openssl_exe = srv_mod.find_openssl_executable()
        if openssl_exe is not None:
            san_certs_dir = tmp_root / "san_certs"
            c1 = srv_mod.ensure_local_https_certs(
                pdir,
                lan_ip="192.168.77.10",
                mdns_host="folio-v258.local",
                openssl_bin=openssl_exe,
                certs_dir=san_certs_dir,
            )
            assert c1["ca_regenerated"] is True and c1["server_regenerated"] is True
            sans1 = srv_mod._extract_cert_sans(openssl_exe, c1["server_crt"])
            assert sans1 is not None and "folio-v258.local" in sans1[0] and "192.168.77.10" in sans1[1]

            # Unchanged IP -> zero regeneration
            c1_same = srv_mod.ensure_local_https_certs(
                pdir,
                lan_ip="192.168.77.10",
                mdns_host="folio-v258.local",
                openssl_bin=openssl_exe,
                certs_dir=san_certs_dir,
            )
            assert c1_same["ca_regenerated"] is False and c1_same["server_regenerated"] is False

            # Simulate stale server_san.json claiming new Wi-Fi IP is present while server.crt lacks it
            new_wifi_ip = "10.88.77.66"
            stale_meta = json.loads(c1["san_meta"].read_text(encoding="utf-8"))
            stale_meta["ips"] = sorted(set(stale_meta["ips"]) | {new_wifi_ip})
            c1["san_meta"].write_text(json.dumps(stale_meta), encoding="utf-8")

            c2 = srv_mod.ensure_local_https_certs(
                pdir,
                lan_ip=new_wifi_ip,
                mdns_host="folio-v258.local",
                openssl_bin=openssl_exe,
                certs_dir=san_certs_dir,
            )
            assert c2["ca_sha256"] == c1["ca_sha256"], "Root CA must be reused untouched on Wi-Fi IP switch"
            assert c2["ca_regenerated"] is False and c2["server_regenerated"] is True
            sans2 = srv_mod._extract_cert_sans(openssl_exe, c2["server_crt"])
            assert sans2 is not None and new_wifi_ip in sans2[1]
            assert srv_mod._verify_leaf_against_ca(openssl_exe, c2["ca_crt"], c2["server_crt"])

    print("  [PASS] V25.8 PWA SW ?token=/401/3xx bypass, persisted auth_secret across restarts, --rotate-auth-secret, /api/pair {code}, /api/health & X.509 SAN check")


def test_v26_visual_lexicon_build_validate_and_sw() -> None:
    import build_visual_lexicon as bvl_mod

    # 1. Real data/visuals/*.json validation & coverage baseline
    visuals_dir = ROOT / "data" / "visuals"
    ok, groups, errs, _warns, stats = bvl_mod.load_and_validate_visuals(
        visuals_dir=visuals_dir, allow_empty=False
    )
    assert ok and not errs, f"Real data/visuals validation failed: {errs[:5]}"
    assert stats["files"] >= 5, f"Expected >=5 visual corpus files, got {stats['files']}"
    assert stats["groups"] >= 420, f"Expected >=420 visual groups, got {stats['groups']}"
    assert stats["words"] >= 1650, f"Expected >=1650 unique words, got {stats['words']}"

    # 2. Exact glyph registry parity between Python validator & 08b-visual-lexicon.js + strict hygiene
    vl_js = (ROOT / "src" / "js" / "08b-visual-lexicon.js").read_text(encoding="utf-8")
    vl_css = (ROOT / "src" / "styles" / "v7-visual-lexicon.css").read_text(encoding="utf-8")
    m_reg = re.search(r"const VL_GLYPH_BUILDERS\s*=\s*\{([\s\S]*?)\n  \};", vl_js)
    assert m_reg, "Could not locate VL_GLYPH_BUILDERS in 08b-visual-lexicon.js"
    js_glyphs = set(re.findall(r"^\s*'([a-z0-9-]+)'\s*:", m_reg.group(1), re.M))
    assert js_glyphs == set(bvl_mod.VALID_GLYPHS), (
        f"Glyph registry mismatch: js-py={js_glyphs - set(bvl_mod.VALID_GLYPHS)}, "
        f"py-js={set(bvl_mod.VALID_GLYPHS) - js_glyphs}"
    )
    for label, txt in (("08b-visual-lexicon.js", vl_js), ("v7-visual-lexicon.css", vl_css)):
        assert "\u542c\u5199" not in txt, f"Forbidden dictation term found in {label}"
        urls = re.findall(r"https?://[^\s\"'<>`]+", txt, re.IGNORECASE)
        assert not urls, f"External URL found in {label}: {urls[:3]}"

    # 3. Negative schema validation (dangling/self relatedGroups, unknown glyph, vis.hl mismatch, lengths, bounds)
    def _mk_item(w="adapt", **overrides):
        it = {
            "w": w,
            "cn": "适应",
            "tag": "调整适应",
            "reg": "中性",
            "diff": "适应新环境",
            "colloc": "adapt to changes",
            "vis": {"glyph": "gear-work", "accent": "primary", "hl": "ad*a*pt"},
        }
        it.update(overrides)
        return it

    good_grp = {
        "id": "vg_test_ok",
        "title": "Test Look-alikes",
        "category": "形近易混词",
        "archetype": "scene",
        "items": [
            _mk_item("adapt", vis={"glyph": "gear-work", "accent": "primary", "hl": "ad*a*pt"}),
            _mk_item("adopt", cn="采纳", vis={"glyph": "heart-care", "accent": "ok", "hl": "ad*o*pt"}),
        ],
    }
    ok_g, _ng, e_g, _w_g, _st_g = bvl_mod.validate_visual_groups([("test.json", good_grp)])
    assert ok_g and not e_g, f"Valid vis.hl group rejected: {e_g}"

    bad_cases = [
        ("dangling relatedGroups", {**good_grp, "relatedGroups": ["vg_missing_999"]}),
        ("self relatedGroups", {**good_grp, "relatedGroups": ["vg_test_ok"]}),
        ("unknown glyph", {**good_grp, "items": [_mk_item("adapt", vis={"glyph": "not-a-glyph", "accent": "primary"}), _mk_item("adopt", vis={"glyph": "heart-care", "accent": "ok"})]}),
        ("vis.hl mismatch", {**good_grp, "items": [_mk_item("adapt", vis={"glyph": "gear-work", "accent": "primary", "hl": "ad*o*pt"}), _mk_item("adopt", vis={"glyph": "heart-care", "accent": "ok"})]}),
        ("vis.hl unbalanced", {**good_grp, "items": [_mk_item("adapt", vis={"glyph": "gear-work", "accent": "primary", "hl": "ad*apt"}), _mk_item("adopt", vis={"glyph": "heart-care", "accent": "ok"})]}),
        ("tag > 14", {**good_grp, "items": [_mk_item("adapt", tag="x" * 15, vis={"glyph": "gear-work", "accent": "primary"}), _mk_item("adopt", vis={"glyph": "heart-care", "accent": "ok"})]}),
        ("curve level out of range", {**good_grp, "archetype": "curve", "items": [_mk_item("rise", vis={"shape": "gentle_up", "level": 5, "accent": "primary"}), _mk_item("soar", vis={"shape": "soar_up", "level": 95, "accent": "ok"})]}),
        ("matrix target > 36", {**good_grp, "archetype": "matrix", "items": [_mk_item("ease", vis={"glyph": "wave-ease", "accent": "primary", "target": "a" * 37, "cue": "缓解"}), _mk_item("curb", vis={"glyph": "shield-guard", "accent": "ok", "target": "curb growth", "cue": "遏制"})]}),
    ]
    for cname, bgrp in bad_cases:
        ok_b, _nb, e_b, _w_b, _st_b = bvl_mod.validate_visual_groups([("bad.json", bgrp)])
        assert not ok_b and e_b, f"Negative case {cname!r} should have failed validation"

    # 4. Shard emission, validate.py hook & build.py unminified zero-URLs + auto visuals.js sync
    v_ok, v_errs, _v_warns, v_stats = validate_mod.validate_visuals_dir(visuals_dir)
    assert v_ok and not v_errs and v_stats["groups"] == stats["groups"]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        bad_dir = tmp_root / "bad_visuals"
        bad_dir.mkdir()
        (bad_dir / "01_bad.json").write_text(
            json.dumps([{**good_grp, "relatedGroups": ["vg_nonexistent"]}], ensure_ascii=False),
            encoding="utf-8",
        )
        bok, berrs, _bw, _bs = validate_mod.validate_visuals_dir(bad_dir)
        assert not bok and any("dangling" in e for e in berrs), f"validate_visuals_dir missed dangling ref: {berrs}"

        out_shard = tmp_root / "dict" / "visuals.js"
        s_ok, s_path, s_errs, s_stats = bvl_mod.build_visual_shard(out_shard, visuals_dir=visuals_dir)
        assert s_ok and s_path == out_shard and not s_errs, f"Shard build failed: {s_errs}"
        shard_txt = out_shard.read_text(encoding="utf-8")
        assert shard_txt.startswith("window.__IELTS_VISUAL_LEXICON__=")
        assert "\u542c\u5199" not in shard_txt
        assert not re.findall(r"https?://[^\s\"'<>`]+", shard_txt, re.IGNORECASE)
        payload = json.loads(shard_txt[len("window.__IELTS_VISUAL_LEXICON__="):].rstrip(";\n"))
        assert payload["groupCount"] == stats["groups"] and payload["wordCount"] == stats["words"]
        for probe in ("surge", "peer", "aisle", "mitigate", "put off", "adapt", "dessert"):
            assert probe in payload["index"], f"Expected spotlight key {probe!r} in visual lexicon index"

        # Build unminified demo into temp dir -> verifies 0 external URLs & auto-synced dict/visuals.js
        demo_out = tmp_root / "demo_out" / "index.html"
        b_ok, b_path, b_errs = build_mod.build_profile("demo", out_path=demo_out, minify=False)
        assert b_ok and b_path == demo_out and not b_errs, f"Unminified demo build failed: {b_errs}"
        demo_txt = demo_out.read_text(encoding="utf-8")
        assert "renderVisualLexiconSvg" in demo_txt and "visual-lex-modal" in demo_txt and ".vl-hl-char" in demo_txt
        assert not re.findall(r"https?://[^\s\"'<>`]+", demo_txt, re.IGNORECASE), "Unminified demo HTML leaked external URL"
        assert (demo_out.parent / "dict" / "visuals.js").is_file(), "build_profile must auto-emit dict/visuals.js"

        # 5. Service Worker /sw.js DICT_CACHE caches /dict/visuals.js (static + live HTTP check)
        assert "/dict/visuals.js" in srv_mod._DICT_SW_FILES, "_DICT_SW_FILES must include /dict/visuals.js"
        sw_cfg = srv_mod.FolioServerConfig(
            serve_dir=demo_out.parent,
            entry_file="index.html",
            profile="demo",
            data_dir=ROOT / "data",
            host="127.0.0.1",
            port=srv_mod.find_free_port("127.0.0.1", 19150),
            lan_enabled=False,
            pair_code="112233",
            https_enabled=False,
        )
        sw_js = sw_cfg.get_pwa_sw_bytes().decode("utf-8")
        assert "/dict/visuals.js" in sw_js, "/sw.js must list /dict/visuals.js in DICT_FILES & install precache"
        assert "DICT_CACHE" in sw_js and "CACHE_ALL_DICT" in sw_js

        def h_factory(*a, **kw):
            return srv_mod.RangeExamRequestHandler(*a, directory=str(demo_out.parent), **kw)

        httpd = srv_mod.FolioHTTPServer(("127.0.0.1", sw_cfg.port), h_factory, config=sw_cfg)
        thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thr.start()
        try:
            conn = http.client.HTTPConnection("127.0.0.1", sw_cfg.port, timeout=5)
            conn.request("GET", "/sw.js")
            r1 = conn.getresponse()
            b1 = r1.read().decode("utf-8")
            assert r1.status == 200 and "/dict/visuals.js" in b1 and "DICT_CACHE" in b1
            conn.request("GET", "/dict/visuals.js")
            r2 = conn.getresponse()
            b2 = r2.read().decode("utf-8")
            assert r2.status == 200 and b2.startswith("window.__IELTS_VISUAL_LEXICON__=")
            conn.close()
        finally:
            httpd.shutdown()
            httpd.server_close()

    print(
        f"  [PASS] V26.0 visual lexicon build/validate/SW ({stats['groups']} groups, "
        f"{stats['words']} words, {len(js_glyphs)} glyphs, --no-minify 0 URLs, /sw.js DICT_CACHE /dict/visuals.js)"
    )


def test_v262_lan_sync_recordings_swr_and_dual_stack() -> None:
    """Verify V26.2 sync_state parity, baseEtag/remoteAhead & contentDelta, Speaking recordings API, SW v26.2 SWR, dual-stack & LanNetworkWatcher."""
    import importlib.util
    import socket

    # 1. sync_state.py _merge_note_memory: lossless examinerFeedbackBySlot + clearedSlots anti-resurrection
    existing_nm = {
        "S-101": {
            "updatedAt": "2026-12-29T09:00:00Z",
            "examinerFeedbackBySlot": {
                "S-101#Q1": {
                    "slotKey": "S-101#Q1",
                    "importedAt": "2026-12-29T08:00:00Z",
                    "overallBand": 6.5,
                    "upgradedAnswer": "Upgraded Q1 from device A",
                    "verbatimTranscript": "Verbatim Q1 from device A",
                    "pronunciationFixes": ["quiet vs quite — crisp diphthong"],
                },
                "S-101#Q2": {
                    "slotKey": "S-101#Q2",
                    "importedAt": "2026-12-29T08:30:00Z",
                    "overallBand": 7.0,
                    "upgradedAnswer": "Upgraded Q2 only on device A",
                },
            },
            "lastAttempt": {
                "ts": "2026-12-29T09:00:00Z",
                "slotKey": "S-101#Q1",
                "questionAttempts": {
                    "Q1": {"ts": "2026-12-29T08:45:00Z", "transcript": "Old Q1 recording"},
                    "Q2": {"ts": "2026-12-29T08:50:00Z", "transcript": "Device A Q2 recording"},
                    "Q3": {"ts": "2026-12-29T11:30:00Z", "transcript": "Brand new Q3 re-record after clear"},
                },
                "clearedSlots": {
                    "Q3": "2026-12-29T09:10:00Z",
                },
            },
        }
    }
    incoming_nm = {
        "S-101": {
            "updatedAt": "2026-12-29T10:30:00Z",
            "examinerFeedbackBySlot": {
                "S-101#Q1": {
                    "slotKey": "S-101#Q1",
                    "importedAt": "2026-12-29T10:15:00Z",
                    "overallBand": 7.5,
                    # Intentionally omits upgradedAnswer/verbatimTranscript/pronunciationFixes -> must preserve losslessly!
                },
                "S-101#Q3": {
                    "slotKey": "S-101#Q3",
                    "importedAt": "2026-12-29T10:20:00Z",
                    "overallBand": 7.0,
                    "pronunciationFixes": ["wind down — drop final d gently"],
                },
            },
            "lastAttempt": {
                "ts": "2026-12-29T10:30:00Z",
                "slotKey": "S-101#Q2",
                "questionAttempts": {
                    "Q2": {"ts": "2026-12-29T10:25:00Z", "transcript": "Newer device B Q2 recording"},
                },
                "clearedSlots": {
                    "Q1": "2026-12-29T10:00:00Z",
                    "Q3": "2026-12-29T10:05:00Z",
                },
            },
        }
    }
    merged_nm = sync_mod._merge_note_memory(existing_nm, incoming_nm, inc_is_newer=True)
    slots_out = merged_nm["S-101"]["examinerFeedbackBySlot"]
    assert set(slots_out.keys()) == {"S-101#Q1", "S-101#Q2", "S-101#Q3"}, f"Lost examinerFeedbackBySlot slots: {slots_out.keys()}"
    assert slots_out["S-101#Q1"]["overallBand"] == 7.5
    assert slots_out["S-101#Q1"]["upgradedAnswer"] == "Upgraded Q1 from device A"
    assert slots_out["S-101#Q1"]["verbatimTranscript"] == "Verbatim Q1 from device A"
    assert slots_out["S-101#Q1"]["pronunciationFixes"] == ["quiet vs quite — crisp diphthong"]
    assert slots_out["S-101#Q2"]["overallBand"] == 7.0
    assert slots_out["S-101#Q3"]["pronunciationFixes"] == ["wind down — drop final d gently"]

    la_out = merged_nm["S-101"]["lastAttempt"]
    qa_out = la_out["questionAttempts"]
    assert "Q1" not in qa_out, f"Cleared Q1 (10:00Z) must NOT be resurrected by older 08:45Z attempt: {qa_out}"
    assert qa_out["Q2"]["transcript"] == "Newer device B Q2 recording"
    assert qa_out["Q3"]["transcript"] == "Brand new Q3 re-record after clear", "Newer re-record (11:30Z > cleared 10:05Z) must survive"
    assert la_out["clearedSlots"]["Q1"] == "2026-12-29T10:00:00Z"
    assert la_out["clearedSlots"]["Q3"] == "2026-12-29T10:05:00Z", "clearedSlots must retain max timestamp per slot"

    # Reverse direction (older device pushing stale Q1 to server that already cleared Q1) -> still anti-resurrection!
    merged_rev = sync_mod._merge_note_memory(merged_nm, existing_nm, inc_is_newer=False)
    assert "Q1" not in merged_rev["S-101"]["lastAttempt"]["questionAttempts"]

    # _merge_daily_log: byModOral max merge & srsTodayTrack union lifting vocabDone/done floor + speakingOralLog merge
    merged_dl = sync_mod._merge_daily_log(
        {"2026-12-29": {"done": 2, "vocabDone": 2, "byModOral": {"speaking": 2}}},
        {"2026-12-29": {"done": 3, "vocabDone": 3, "byModOral": {"speaking": 5}}},
        inc_is_newer=True,
        srs_today_track={
            "date": "2026-12-29",
            "creditedNew": ["w:listening:a", "w:listening:b", "w:reading:c"],
            "creditedReview": ["w:writing:d", "w:speaking:e"],
        },
    )
    assert merged_dl["2026-12-29"]["byModOral"]["speaking"] == 5
    assert merged_dl["2026-12-29"]["vocabDone"] >= 5 and merged_dl["2026-12-29"]["done"] >= 5

    merged_ui = sync_mod._merge_ui_memory(
        {"speakingOralLog": {"2026-12-29": 2, "2026-12-28": 4}},
        {"speakingOralLog": {"2026-12-29": 6}},
        inc_is_newer=True,
    )
    assert merged_ui["speakingOralLog"]["2026-12-29"] == 6 and merged_ui["speakingOralLog"]["2026-12-28"] == 4

    # 2. Live HTTP server tests: baseEtag/remoteAhead, contentDelta, /api/speaking/recordings, /sw.js v26.2 SWR
    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        serve_dir = tmp_root / "dist" / "personal"
        cert_dir = tmp_root / "certs"
        serve_dir.mkdir(parents=True, exist_ok=True)
        pdir = _create_temp_profile(
            data_root,
            "personal",
            srs={
                "w:writing:keep_a": [3, 20820, 2, 0, None, "v. 保留词A", 1798300000],
                "w:reading:keep_b": [4, 20825, 3, 0, None, "v. 保留词B", 1798300000],
            },
        )
        (serve_dir / "ielts-notes.html").write_text(
            "<!DOCTYPE html><html><head><title>V26.2</title></head><body>ok</body></html>",
            encoding="utf-8",
        )

        class SimLanV262Handler(srv_mod.RangeExamRequestHandler):
            def _client_ip(self) -> str:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return sim if sim else super()._client_ip()

            def _client_is_loopback(self) -> bool:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return srv_mod.is_loopback_ip(sim) if sim else super()._client_is_loopback()

        port = srv_mod.find_free_port("127.0.0.1", 19220)
        cfg = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=port,
            lan_enabled=True,
            pair_code="654321",
            https_enabled=False,
            lan_ip="192.168.50.10",
            mdns_host="folio-v262.local",
            cert_dir=cert_dir,
        )

        def h_factory(*h_args, **h_kwargs):
            return SimLanV262Handler(*h_args, directory=str(serve_dir), **h_kwargs)

        httpd = srv_mod.FolioHTTPServer(("127.0.0.1", port), h_factory, config=cfg)
        thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thr.start()

        def req_raw(method: str, path: str, *, headers: dict | None = None, body: bytes | None = None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request(method, path, body=body, headers=headers or {})
            resp = conn.getresponse()
            data = resp.read()
            hdrs = {k.lower(): v for k, v in resp.getheaders()}
            status = resp.status
            conn.close()
            return status, hdrs, data

        lan_hdr = {"X-Test-Peer-IP": "192.168.50.88"}
        same_origin_hdr = {"Origin": f"http://127.0.0.1:{port}", "Sec-Fetch-Site": "same-origin"}

        try:
            # 2a. Pair LAN device -> get cookie
            st, hdrs, data = req_raw(
                "POST",
                "/api/pair",
                headers={**lan_hdr, **same_origin_hdr, "Content-Type": "application/json"},
                body=json.dumps({"code": "654321"}).encode("utf-8"),
            )
            assert st == 200 and json.loads(data.decode("utf-8"))["ok"] is True
            cookie = hdrs["set-cookie"].split(";", 1)[0]
            auth_lan = {**lan_hdr, "Cookie": cookie}

            # 2b. POST /api/sync baseEtag -> remoteAhead: False when matching, True when stale (delta & full)
            st, _h, data = req_raw("GET", "/api/state", headers=auth_lan)
            assert st == 200
            etag_initial = json.loads(data.decode("utf-8"))["etag"]
            assert etag_initial

            # Matching baseEtag -> remoteAhead: False
            st, _h, data = req_raw(
                "POST",
                "/api/sync",
                headers={**auth_lan, **same_origin_hdr, "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "delta": True,
                        "baseEtag": etag_initial,
                        "meta": {
                            "stateUpdatedAt": "2026-12-29T10:00:00Z",
                            "srs": {"w:speaking:peer_a": [2, 20821, 1, 0]},
                        },
                    }
                ).encode("utf-8"),
            )
            r_match = json.loads(data.decode("utf-8"))
            assert st == 200 and r_match["ok"] is True and r_match["remoteAhead"] is False
            etag_after_a = r_match["etag"]
            assert etag_after_a and etag_after_a != etag_initial

            # Stale baseEtag (etag_initial) on delta sync -> remoteAhead: True
            st, _h, data = req_raw(
                "POST",
                "/api/sync",
                headers={**auth_lan, **same_origin_hdr, "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "delta": True,
                        "baseEtag": etag_initial,
                        "meta": {
                            "stateUpdatedAt": "2026-12-29T10:05:00Z",
                            "srs": {"w:speaking:peer_b": [3, 20822, 2, 0]},
                        },
                    }
                ).encode("utf-8"),
            )
            r_stale_delta = json.loads(data.decode("utf-8"))
            assert st == 200 and r_stale_delta["ok"] is True and r_stale_delta["mode"] == "delta"
            assert r_stale_delta["remoteAhead"] is True, f"Expected remoteAhead=True on stale delta baseEtag: {r_stale_delta}"

            # Stale baseEtag on contentDelta: True carrying ONLY a note & minimal meta (NO srs!) -> preserves all disk srs!
            st, _h, data = req_raw(
                "POST",
                "/api/sync",
                headers={**auth_lan, **same_origin_hdr, "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "contentDelta": True,
                        "contentChanged": True,
                        "baseEtag": etag_initial,
                        "meta": {
                            "stateUpdatedAt": "2026-12-29T10:10:00Z",
                            "lastMeaningfulEditAt": "2026-12-29T10:10:00Z",
                        },
                        "notes": [
                            {
                                "id": "S-262",
                                "module": "speaking",
                                "title": "V26.2 ContentDelta Note",
                                "date": "2026-12-29",
                                "updatedAt": "2026-12-29T10:10:00Z",
                                "tags": ["Part1"],
                                "summary": "Saved cleanly via contentDelta without 82 KiB srs",
                            }
                        ],
                    }
                ).encode("utf-8"),
            )
            r_cd = json.loads(data.decode("utf-8"))
            assert st == 200 and r_cd["ok"] is True and r_cd.get("contentDelta") is True
            assert r_cd["remoteAhead"] is True, "contentDelta with stale baseEtag must also report remoteAhead=True"
            disk_meta = json.loads((pdir / "meta.json").read_text(encoding="utf-8"))
            for kept_key in ("w:writing:keep_a", "w:reading:keep_b", "w:speaking:peer_a", "w:speaking:peer_b"):
                assert kept_key in disk_meta["srs"], f"contentDelta dropped existing disk SRS key {kept_key}"
            disk_sp = json.loads((pdir / "speaking.json").read_text(encoding="utf-8"))
            assert any(n.get("id") == "S-262" for n in disk_sp.get("notes", [])), "contentDelta failed to persist note S-262"

            # 2c. /api/speaking/recordings: auth 401, CSRF 403, traversal 400/403, size limit 413, MIME 415, upload + list + Range 206
            fake_wav = b"RIFF" + b"\x24\x01\x00\x00" + b"WAVEfmt " + (b"\xAB" * 256)

            # Unauthenticated LAN peer -> 401 on POST, GET list, GET file
            st, _h, _d = req_raw(
                "POST",
                "/api/speaking/recordings?noteId=S-262&slotKey=S-262%23Q1&ext=wav",
                headers={**lan_hdr, **same_origin_hdr, "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            assert st == 401, f"Unauth POST /api/speaking/recordings must return 401, got {st}"
            st, _h, _d = req_raw("GET", "/api/speaking/recordings", headers=lan_hdr)
            assert st == 401
            st, _h, _d = req_raw("GET", "/api/speaking/recordings/any.wav", headers=lan_hdr)
            assert st == 401

            # Cross-site CSRF -> 403
            st, _h, _d = req_raw(
                "POST",
                "/api/speaking/recordings?noteId=S-262&slotKey=Q1&ext=wav",
                headers={**auth_lan, "Origin": "https://evil.example", "Sec-Fetch-Site": "cross-site", "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            assert st == 403, f"Cross-site POST /api/speaking/recordings must return 403, got {st}"

            # Path traversal attempts on POST query params -> 400 or 403
            for bad_qs in (
                "noteId=../evil&slotKey=Q1&ext=wav",
                "noteId=S-262&slotKey=..%2Fescape&ext=wav",
                "filename=../escape.wav",
                "filename=sub/escape.wav",
            ):
                st, _h, _d = req_raw(
                    "POST",
                    f"/api/speaking/recordings?{bad_qs}",
                    headers={**auth_lan, **same_origin_hdr, "Content-Type": "audio/wav"},
                    body=fake_wav,
                )
                assert st in (400, 403), f"Traversal POST {bad_qs} must return 400/403, got {st}"

            # Unsupported MIME -> 415
            st, _h, _d = req_raw(
                "POST",
                "/api/speaking/recordings?noteId=S-262&slotKey=Q1&ext=wav",
                headers={**auth_lan, **same_origin_hdr, "Content-Type": "text/html"},
                body=b"<html>nope</html>",
            )
            assert st == 415, f"Non-audio MIME upload must return 415, got {st}"

            # Size limit (> 15 MiB) -> 413 (send oversized Content-Length header without streaming 16 MiB)
            conn_big = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn_big.putrequest("POST", "/api/speaking/recordings?noteId=S-262&slotKey=Q1&ext=wav")
            for hk, hv in {
                **auth_lan,
                **same_origin_hdr,
                "Content-Type": "audio/wav",
                "Content-Length": str(srv_mod.MAX_RECORDING_UPLOAD_BYTES + 1024),
            }.items():
                conn_big.putheader(hk, hv)
            conn_big.endheaders()
            r_big = conn_big.getresponse()
            r_big.read()
            conn_big.close()
            assert r_big.status == 413, f"Oversized recording upload must return 413, got {r_big.status}"

            # Valid authenticated WAV upload -> 200 & saved under data/personal/recordings/
            st, _h, data = req_raw(
                "POST",
                "/api/speaking/recordings?noteId=S-262&slotKey=S-262%23Q1&ts=20261229T103000Z&ext=wav",
                headers={**auth_lan, **same_origin_hdr, "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            up_res = json.loads(data.decode("utf-8"))
            assert st == 200 and up_res["ok"] is True, f"Valid WAV upload failed: {st} {up_res}"
            saved_fn = up_res["filename"]
            assert re.fullmatch(r"[A-Za-z0-9_.-]+", saved_fn) and saved_fn.endswith(".wav")
            assert up_res["sizeBytes"] == len(fake_wav)
            assert up_res["relPath"] == f"data/personal/recordings/{saved_fn}"
            assert (pdir / "recordings" / saved_fn).read_bytes() == fake_wav

            # GET /api/speaking/recordings lists uploaded clip
            st, _h, data = req_raw("GET", "/api/speaking/recordings", headers=auth_lan)
            list_res = json.loads(data.decode("utf-8"))
            assert st == 200 and list_res["ok"] is True
            assert any(it["filename"] == saved_fn and it["sizeBytes"] == len(fake_wav) for it in list_res["recordings"])

            # Path traversal on GET /api/speaking/recordings/<file> -> 400 or 403
            for bad_tail in ("..%2Fmeta.json", "..%5Cmeta.json", ".hidden.wav", "nested%2Fclip.wav"):
                st, _h, _d = req_raw("GET", f"/api/speaking/recordings/{bad_tail}", headers=auth_lan)
                assert st in (400, 403), f"Traversal GET {bad_tail} must return 400/403, got {st}"

            # GET /api/speaking/recordings/<file> with Range: bytes=0-63 -> 206 Partial Content
            st, hdrs, slice_bytes = req_raw(
                "GET",
                f"/api/speaking/recordings/{saved_fn}",
                headers={**auth_lan, "Range": "bytes=0-63"},
            )
            assert st == 206, f"Expected 206 Partial Content on recording Range request, got {st}"
            assert slice_bytes == fake_wav[:64]
            assert hdrs.get("content-range") == f"bytes 0-63/{len(fake_wav)}"
            assert hdrs.get("accept-ranges") == "bytes"

            # 2d. /sw.js v26.2 SWR & handleRefreshAppCache without cache: 'reload'
            st, _h, sw_raw = req_raw("GET", "/sw.js")
            assert st == 200
            sw_txt = sw_raw.decode("utf-8")
            assert srv_mod.SW_SCHEMA_VERSION == "v26.2"
            assert 'const SW_VERSION = "v26.2"' in sw_txt
            ref_idx = sw_txt.index("async function handleRefreshAppCache")
            ref_end = sw_txt.index("async function handleCacheAudioUrls")
            ref_fn = sw_txt[ref_idx:ref_end]
            assert "cache: 'reload'" not in ref_fn and 'cache: "reload"' not in ref_fn, (
                "handleRefreshAppCache must NOT pass cache:'reload' (avoid re-downloading 1.7 MiB unconditionally)"
            )

            # 2e. LanNetworkWatcher live IPv4 switch & multi-NIC hot-arrival check
            assert srv_mod.LAN_WATCHER_POLL_INTERVAL_SEC == 3.0, "LanNetworkWatcher poll interval should be 3.0s"
            st_h, _hh, health_raw = req_raw("GET", "/api/health", headers=auth_lan)
            health_h = json.loads(health_raw.decode("utf-8"))
            assert st_h == 200 and isinstance(health_h.get("lanIpUrls"), list) and len(health_h["lanIpUrls"]) >= 1, (
                f"/api/health must expose lanIpUrls list: {health_h}"
            )
            cur_ip_box = ["192.168.50.10"]
            watcher = srv_mod.LanNetworkWatcher(
                httpd,
                cfg,
                interval_sec=3.0,
                auto_https=False,
                enable_mdns=False,
                detect_ip_fn=lambda: cur_ip_box[0],
            )
            assert watcher.check_once() is False
            cur_ip_box[0] = "172.20.10.5"
            assert watcher.check_once() is True
            assert cfg.lan_ip == "172.20.10.5" and "172.20.10.5" in cfg.lan_ip_url
            assert watcher.check_once() is False

            # Multi-NIC watcher: corporate Ethernet stays connected while iPhone Hotspot WLAN arrives!
            cfg.update_lan_ips("172.16.13.190", ["172.16.13.190"])
            ifaces_box = [[("172.16.13.190", 24)]]
            multi_watcher = srv_mod.LanNetworkWatcher(
                httpd,
                cfg,
                interval_sec=3.0,
                auto_https=False,
                enable_mdns=False,
                detect_interfaces_fn=lambda: list(ifaces_box[0]),
            )
            assert multi_watcher.check_once() is False
            ifaces_box[0] = [("172.20.10.6", 28), ("172.16.13.190", 24)]
            assert multi_watcher.check_once() is True, "Multi-NIC watcher must detect secondary WLAN hotspot arrival"
            assert cfg.lan_ip == "172.20.10.6"
            assert cfg.lan_ips == ["172.20.10.6", "172.16.13.190"]
            assert any("172.20.10.6" in u for u in cfg.lan_ip_urls) and any("172.16.13.190" in u for u in cfg.lan_ip_urls)
            assert multi_watcher.check_once() is False

            # Multi-NIC MdnsResponder subnet matching: reply 172.20.10.6 to hotspot & 172.16.13.190 to Ethernet
            mdns_test = srv_mod.MdnsResponder(
                "desktop-test.local",
                "172.20.10.6",
                interfaces=[("172.20.10.6", 28), ("172.16.13.190", 24)],
            )
            assert mdns_test._select_reply_ipv4("172.20.10.1") == "172.20.10.6", (
                "Hotspot peer 172.20.10.1 must receive WLAN IP 172.20.10.6, never corporate Ethernet IP"
            )
            assert mdns_test._select_reply_ipv4("172.16.13.88") == "172.16.13.190", (
                "Ethernet peer 172.16.13.88 must receive Ethernet IP 172.16.13.190"
            )
            assert mdns_test._select_reply_ipv4("10.99.0.5") == "172.20.10.6"
        finally:
            httpd.shutdown()
            httpd.server_close()

        # 3. IPv6 companion server sanity (gracefully skipped if OS disables IPv6 loopback)
        if getattr(socket, "has_ipv6", False):
            v6_port = srv_mod.find_free_port("::1", 19260)
            v6_cfg = srv_mod.FolioServerConfig(
                serve_dir=serve_dir,
                entry_file="ielts-notes.html",
                profile="personal",
                data_dir=data_root,
                host="::1",
                port=v6_port,
                lan_enabled=False,
                pair_code="",
                https_enabled=False,
            )
            try:
                v6_srv = srv_mod.FolioIPv6HTTPServer(
                    ("::1", v6_port),
                    lambda *a, **kw: srv_mod.RangeExamRequestHandler(*a, directory=str(serve_dir), **kw),
                    config=v6_cfg,
                    v6only=True,
                )
            except OSError:
                v6_srv = None
            if v6_srv is not None:
                v6_thr = threading.Thread(target=v6_srv.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
                v6_thr.start()
                try:
                    c6 = http.client.HTTPConnection("::1", v6_port, timeout=5)
                    c6.request("GET", "/api/health")
                    r6 = c6.getresponse()
                    b6 = json.loads(r6.read().decode("utf-8"))
                    c6.close()
                    assert r6.status == 200 and b6["ok"] is True
                finally:
                    v6_srv.shutdown()
                    v6_srv.server_close()

        # 4. build_offline_audio.py _collect_speaking_phrase_examples reads phrases.js for speaking.json packs
        boa_spec = importlib.util.spec_from_file_location("build_offline_audio", ROOT / "scripts" / "build_offline_audio.py")
        assert boa_spec and boa_spec.loader
        boa = importlib.util.module_from_spec(boa_spec)
        boa_spec.loader.exec_module(boa)
        dist_dict = tmp_root / "fake_dist" / "dict"
        dist_dict.mkdir(parents=True, exist_ok=True)
        (dist_dict / "phrases.js").write_text(
            'window.__IELTS_DICT_PHRASES__([["wind down", "Daily", "放松", "relax", "I usually read a book to wind down before bed.", "Speaking"]]);\n',
            encoding="utf-8",
        )
        sp_pack_dir = tmp_root / "fake_profile"
        sp_pack_dir.mkdir(parents=True, exist_ok=True)
        (sp_pack_dir / "speaking.json").write_text(
            json.dumps({"notes": [], "packs": [{"id": "PK-S-01", "items": [{"w": "wind down", "m": "放松"}]}]}),
            encoding="utf-8",
        )
        out_phrases: list[str] = []
        added_cnt = boa._collect_speaking_phrase_examples(dist_dict / "phrases.js", {"wind down"}, out_phrases)
        assert added_cnt == 1 and any("wind down before bed" in s for s in out_phrases), f"Expected phrases.js example collected, got {out_phrases}"
        corpus_entries = boa.collect_corpus_entries(sp_pack_dir, phrases_js_path=dist_dict / "phrases.js")
        corpus_texts = [t for _h, t, _k in corpus_entries]
        assert any("wind down before bed" in t for t in corpus_texts), f"collect_corpus_entries missed phrases.js example: {corpus_texts}"

    print("  [PASS] V26.2 LAN sync (baseEtag/remoteAhead/contentDelta, examinerFeedbackBySlot/clearedSlots), Speaking recordings API (401/403/traversal/413/206), SW v26.2 SWR & dual-stack")


def test_v263_visual_lexicon_ukus_inflections_and_coverage() -> None:
    """Verify V26.3 build_visual_lexicon UK/US indexing, collision-safe inflections, multi-file audit & CI-safe coverage."""
    import build_visual_lexicon as bvl_mod

    def _mk_it(w: str, *, reg: str = "中性", aliases=None, hl: str | None = None, glyph: str = "gear-work"):
        vis = {"glyph": glyph, "accent": "primary"}
        if hl:
            vis["hl"] = hl
        it = {
            "w": w,
            "cn": f"释义-{w}",
            "tag": "辨析要点",
            "reg": reg,
            "diff": f"{w} 辨析说明",
            "colloc": f"use {w} well",
            "vis": vis,
        }
        if aliases:
            it["aliases"] = list(aliases)
        return it

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        vdir = tmp_root / "visuals"
        vdir.mkdir()

        # File 1: UK/US pairs, fixed-etymology traps, regular & irregular inflections, phrasal verb
        file1_groups = [
            {
                "id": "vg_t_ukus_a",
                "title": "UK/US Spelling Core",
                "category": "学术动词辨析",
                "archetype": "scene",
                "items": [
                    _mk_it("organise", reg="v. 正式", aliases=["organisation"]),
                    _mk_it("behaviour", reg="n. 学术"),
                    _mk_it("centre", reg="n. 通用"),
                    _mk_it("defence", reg="n. 正式"),
                    _mk_it("catalogue", reg="n. 通用"),
                    _mk_it("analyse", reg="v. 学术"),
                ],
            },
            {
                "id": "vg_t_ukus_us",
                "title": "US to UK Reverse & Guards",
                "category": "学术词汇",
                "archetype": "scene",
                "items": [
                    _mk_it("prioritize", reg="v. 写作"),
                    _mk_it("color", reg="n. 日常"),
                    _mk_it("theater", reg="n. 场所"),
                    _mk_it("offense", reg="n. 正式"),
                    _mk_it("dialog", reg="n. 交流"),
                    _mk_it("advise", reg="v. 正式"),
                ],
            },
            {
                "id": "vg_t_guards",
                "title": "False Conversion & Collision Guards",
                "category": "拼写易混",
                "archetype": "scene",
                "items": [
                    _mk_it("size", reg="n. 通用"),
                    _mk_it("curb", reg="v. 写作"),
                    _mk_it("water", reg="n. 自然"),
                    _mk_it("sense", reg="n. 感官"),
                    _mk_it("dog", reg="n. 动物"),
                    _mk_it("find", reg="v. 通用"),
                ],
            },
            {
                "id": "vg_t_found_infl",
                "title": "Found vs Inflections",
                "category": "学术动词辨析",
                "archetype": "scene",
                "items": [
                    _mk_it("found", reg="v. 正式"),
                    _mk_it("mitigate", reg="v. 写作"),
                    _mk_it("rise", reg="v. 趋势"),
                    _mk_it("criterion", reg="n. 学术"),
                    _mk_it("put off", reg="phrv. 口语"),
                    _mk_it("lie", reg="v. 通用"),
                ],
            },
        ]
        (vdir / "01_core.json").write_text(json.dumps(file1_groups, ensure_ascii=False), encoding="utf-8")

        # File 2: Multi-angle overlap (ALLOWED: look-alike + semantic share words) AND lay/left collision test
        file2_groups = [
            {
                "id": "vg_lk_multi_angle",
                "title": "adapt / adopt Look-alike",
                "category": "形近易混",
                "archetype": "scene",
                "items": [
                    _mk_it("adapt", reg="v. 学术", hl="ad*a*pt"),
                    _mk_it("adopt", reg="v. 学术", hl="ad*o*pt"),
                ],
            },
            {
                "id": "vg_sem_multi_angle",
                "title": "adapt / adopt Semantic",
                "category": "学术动词辨析",
                "archetype": "scene",
                "items": [
                    _mk_it("adapt", reg="v. 学术"),
                    _mk_it("adopt", reg="v. 学术"),
                ],
            },
            {
                "id": "vg_t_lay_left",
                "title": "lay / left / leave",
                "category": "动词辨析",
                "archetype": "scene",
                "items": [
                    _mk_it("lay", reg="v. 通用"),
                    _mk_it("left", reg="adj. 方位"),
                    _mk_it("leave", reg="v. 通用"),
                ],
            },
        ]
        (vdir / "02_multi.json").write_text(json.dumps(file2_groups, ensure_ascii=False), encoding="utf-8")

        ok, groups, errs, warns, stats = bvl_mod.load_and_validate_visuals(visuals_dir=vdir, allow_empty=False)
        assert ok and not errs, f"Multi-file load failed: {errs}"
        assert stats["files"] == 2 and stats["groups"] == 7
        assert not warns, f"Valid cross-angle (look-alike + semantic) reuse must NOT emit duplicate warnings: {warns}"

        payload = bvl_mod.build_visual_payload(groups)
        idx = payload["index"]

        # 1a. UK -> US & US -> UK bidirectional indexing
        for probe, expected_gid in (
            ("organize", "vg_t_ukus_a"),
            ("organization", "vg_t_ukus_a"),
            ("behavior", "vg_t_ukus_a"),
            ("center", "vg_t_ukus_a"),
            ("defense", "vg_t_ukus_a"),
            ("catalog", "vg_t_ukus_a"),
            ("analyze", "vg_t_ukus_a"),
            ("prioritise", "vg_t_ukus_us"),
            ("colour", "vg_t_ukus_us"),
            ("theatre", "vg_t_ukus_us"),
            ("offence", "vg_t_ukus_us"),
            ("dialogue", "vg_t_ukus_us"),
        ):
            assert expected_gid in (idx.get(probe) or []), f"UK/US variant {probe!r} missing {expected_gid}: {idx.get(probe)}"

        # 1b. False-conversion guards
        for bad_var in ("advize", "advised_fake", "sise", "kerb", "watre", "sence", "dogue"):
            assert bad_var not in idx, f"False UK/US variant {bad_var!r} leaked into index"

        # 1c. Regular + irregular + phrasal inflections
        for probe, expected_gid in (
            ("mitigated", "vg_t_found_infl"),
            ("mitigating", "vg_t_found_infl"),
            ("mitigates", "vg_t_found_infl"),
            ("risen", "vg_t_found_infl"),
            ("rising", "vg_t_found_infl"),
            ("criteria", "vg_t_found_infl"),
            ("putting off", "vg_t_found_infl"),
            ("puts off", "vg_t_found_infl"),
            ("organized", "vg_t_ukus_a"),
            ("organising", "vg_t_ukus_a"),
        ):
            assert expected_gid in (idx.get(probe) or []), f"Inflection {probe!r} missing {expected_gid}: {idx.get(probe)}"

        # 1d. Collision protection: find must NOT pollute found; lie must NOT pollute lay; leave must NOT pollute left
        assert idx.get("found") == ["vg_t_found_infl"], f"'found' polluted by 'find': {idx.get('found')}"
        assert idx.get("lay") == ["vg_t_lay_left"], f"'lay' polluted by 'lie': {idx.get('lay')}"
        assert idx.get("left") == ["vg_t_lay_left"], f"'left' polluted by 'leave': {idx.get('left')}"

        # 2. Same-angle duplicate word-set emits audit WARNING without breaking validation
        (vdir / "03_dup_warn.json").write_text(
            json.dumps(
                [
                    {
                        "id": "vg_lk_dup_adapt",
                        "title": "Duplicate Look-alike Adapt/Adopt",
                        "category": "形近易混",
                        "archetype": "scene",
                        "items": [
                            _mk_it("adapt", reg="v. 学术", hl="ad*a*pt"),
                            _mk_it("adopt", reg="v. 学术", hl="ad*o*pt"),
                        ],
                    }
                ],
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
        ok_w, _gw, errs_w, warns_w, _stw = bvl_mod.load_and_validate_visuals(visuals_dir=vdir, allow_empty=False)
        assert ok_w and not errs_w, f"Same-angle duplicate warning must stay non-fatal: {errs_w}"
        assert any("duplicate look-alike word-set" in w for w in warns_w), f"Expected duplicate audit warning, got {warns_w}"

        # 2b. Cross-file duplicate group ID MUST hard-fail
        (vdir / "04_dup_id.json").write_text(
            json.dumps(
                [
                    {
                        "id": "vg_t_ukus_a",
                        "title": "Duplicate ID",
                        "category": "学术",
                        "archetype": "scene",
                        "items": [_mk_it("alpha"), _mk_it("beta")],
                    }
                ],
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
        ok_d, _gd, errs_d, _wd, _std = bvl_mod.load_and_validate_visuals(visuals_dir=vdir, allow_empty=False)
        assert not ok_d and any("duplicate group id" in e for e in errs_d), f"Duplicate ID should fail: {errs_d}"

        # 3. CI-safe per-module coverage breakdown (personal/ absent -> gracefully skipped!)
        ci_data = tmp_root / "ci_data"
        demo_dir = ci_data / "demo"
        demo_dir.mkdir(parents=True)
        (demo_dir / "listening.json").write_text(
            json.dumps({"packs": [{"id": "PK-L", "items": [{"w": "center"}, {"w": "zzzzmiss"}]}]}),
            encoding="utf-8",
        )
        (demo_dir / "reading.json").write_text(
            json.dumps({"packs": [{"id": "PK-R", "items": [{"w": "criteria"}, {"w": "mitigated"}]}]}),
            encoding="utf-8",
        )
        (demo_dir / "writing.json").write_text(
            json.dumps({"packs": [{"id": "PK-W", "items": [{"w": "organization"}]}]}),
            encoding="utf-8",
        )
        (demo_dir / "speaking.json").write_text(
            json.dumps({"packs": [{"id": "PK-S", "items": [{"w": "putting off"}]}]}),
            encoding="utf-8",
        )
        cov_ci = bvl_mod.compute_vocab_coverage(payload, data_dir=ci_data)
        assert "demo" in cov_ci and "personal" not in cov_ci, f"CI coverage must gracefully skip missing personal/: {cov_ci}"
        assert cov_ci["demo"]["exactHits"] == 5 and cov_ci["demo"]["uniqueWords"] == 6
        bm = cov_ci["demo"]["byModule"]
        assert bm["listening"]["exactHits"] == 1 and bm["listening"]["uniqueWords"] == 2
        assert bm["reading"]["exactHits"] == 2 and bm["reading"]["uniqueWords"] == 2
        assert bm["writing"]["exactHits"] == 1 and bm["speaking"]["exactHits"] == 1

    # 4. Real corpus CLI --check-only --coverage exits 0 & JS engine exports V26.3 gallery/bridge API
    rc = bvl_mod.main(["--check-only", "--coverage"])
    assert rc == 0, f"build_visual_lexicon.py --check-only --coverage failed with rc={rc}"
    vl_js = (ROOT / "src" / "js" / "08b-visual-lexicon.js").read_text(encoding="utf-8")
    for fn_name in (
        "getVisualLexiconStats",
        "searchVisualLexiconGroups",
        "renderVisualLexiconBrowserHtml",
        "openVisualLexiconBrowser",
        "hasVisualLexiconHit",
    ):
        assert f"window.{fn_name} = {fn_name}" in vl_js, f"Missing window export {fn_name} in 08b-visual-lexicon.js"

    print("  [PASS] V26.3 visual lexicon UK/US + inflection indexing, collision guards, multi-file audit & CI-safe per-module coverage")


def test_v264_speech_assess_proxy_and_echo_weak_retention() -> None:
    """Verify V26.4 SpeechAssessWorkerManager (lazy-start, warm reuse, crash restart, clean shutdown),
    /api/health non-blocking speech fields, /api/speaking/assess & /api/speaking/asr auth/CSRF/15MiB/503/proxy,
    echo_weak 40-file rolling retention, .gitignore .cache/, and launcher hints."""
    # 1. Static repo hygiene: .gitignore ignores .cache/, launchers detect folio-asr, CLI parser flags work
    gitignore_txt = (ROOT / ".gitignore").read_text(encoding="utf-8")
    assert any(line.strip() == ".cache/" for line in gitignore_txt.splitlines()), ".gitignore must ignore .cache/"

    for launcher_name in ("start_ielts_exam.bat", "start_ielts_exam.sh"):
        l_txt = (ROOT / launcher_name).read_text(encoding="utf-8")
        assert "--asr-python" in l_txt, f"{launcher_name} must pass --asr-python"
        assert "FOLIO_SPEECH_PYTHON" in l_txt, f"{launcher_name} must check FOLIO_SPEECH_PYTHON"
        assert "[ASR] Ready:" in l_txt and "[ASR] Optional local worker not installed" in l_txt, (
            f"{launcher_name} missing crisp [ASR] startup status hints"
        )

    parser = srv_mod.build_arg_parser()
    parsed_args = parser.parse_args(["--asr-python", "X:/custom/python.exe", "--asr-cache-dir", "X:/custom/cache"])
    assert parsed_args.asr_python == "X:/custom/python.exe"
    assert parsed_args.asr_cache_dir == "X:/custom/cache"

    # Env resolution for FOLIO_SPEECH_PYTHON & FOLIO_SPEECH_CACHE_DIR (incl. sibling models_cache preference)
    old_py_env = os.environ.get("FOLIO_SPEECH_PYTHON")
    old_cache_env = os.environ.get("FOLIO_SPEECH_CACHE_DIR")
    try:
        os.environ["FOLIO_SPEECH_PYTHON"] = "none"
        assert srv_mod.resolve_default_asr_python() is None
        os.environ["FOLIO_SPEECH_PYTHON"] = sys.executable
        assert srv_mod.resolve_default_asr_python() == Path(sys.executable).resolve()
        os.environ.pop("FOLIO_SPEECH_CACHE_DIR", None)
        with tempfile.TemporaryDirectory() as env_tmp:
            fake_env_dir = Path(env_tmp) / "fake_asr_env"
            fake_env_dir.mkdir(parents=True)
            fake_py = fake_env_dir / "python.exe"
            fake_py.write_bytes(b"")
            # Without sibling models_cache -> falls back to <ROOT_DIR>/.cache/speech-models
            assert srv_mod.resolve_default_asr_cache_dir(fake_py) == (ROOT / ".cache" / "speech-models").resolve()
            # With sibling models_cache -> prefers <env>/models_cache
            sib_cache = fake_env_dir / "models_cache"
            sib_cache.mkdir()
            assert srv_mod.resolve_default_asr_cache_dir(fake_py) == sib_cache.resolve()
            mgr_sib = srv_mod.SpeechAssessWorkerManager(asr_python=fake_py, cache_dir=None)
            assert mgr_sib.cache_dir == sib_cache.resolve()
            # Explicit FOLIO_SPEECH_CACHE_DIR overrides sibling models_cache
            os.environ["FOLIO_SPEECH_CACHE_DIR"] = str(ROOT / ".cache" / "custom-speech-test")
            assert srv_mod.resolve_default_asr_cache_dir(fake_py) == (ROOT / ".cache" / "custom-speech-test").resolve()
    finally:
        if old_py_env is None:
            os.environ.pop("FOLIO_SPEECH_PYTHON", None)
        else:
            os.environ["FOLIO_SPEECH_PYTHON"] = old_py_env
        if old_cache_env is None:
            os.environ.pop("FOLIO_SPEECH_CACHE_DIR", None)
        else:
            os.environ["FOLIO_SPEECH_CACHE_DIR"] = old_cache_env

    fake_wav = b"RIFF" + b"\x24\x01\x00\x00" + b"WAVEfmt " + (b"\x5A" * 256)
    fake_wav_b64 = base64.b64encode(fake_wav).decode("ascii")

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        data_root = tmp_root / "data"
        pdir = _create_temp_profile(data_root, "personal")
        serve_dir = tmp_root / "dist_personal"
        serve_dir.mkdir(parents=True, exist_ok=True)
        (serve_dir / "ielts-notes.html").write_text("<!doctype html><html><body>v264</body></html>", encoding="utf-8")

        def make_req_fn(port: int):
            def _req(method: str, path: str, *, headers=None, body: bytes | None = None):
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
                try:
                    conn.request(method, path, body=body, headers=headers or {})
                    resp = conn.getresponse()
                    raw = resp.read()
                    hdrs = {k.lower(): v for k, v in resp.getheaders()}
                    return resp.status, hdrs, raw
                finally:
                    conn.close()

            return _req

        class SimLanV264Handler(srv_mod.RangeExamRequestHandler):
            def _client_ip(self) -> str:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return sim if sim else super()._client_ip()

            def _client_is_loopback(self) -> bool:
                sim = (self.headers.get("X-Test-Peer-IP") or "").strip()
                return srv_mod.is_loopback_ip(sim) if sim else super()._client_is_loopback()

        # 2. Disabled worker mode (CI / fresh machine) + echo_weak rolling 40-file retention
        port_off = srv_mod.find_free_port("127.0.0.1", 19310)
        cfg_off = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=port_off,
            lan_enabled=True,
            pair_code="264888",
            https_enabled=False,
            lan_ip="192.168.50.20",
            asr_python=None,
        )
        httpd_off = srv_mod.FolioHTTPServer(
            ("127.0.0.1", port_off),
            lambda *a, **kw: SimLanV264Handler(*a, directory=str(serve_dir), **kw),
            config=cfg_off,
        )
        t_off = threading.Thread(target=httpd_off.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        t_off.start()
        req_off = make_req_fn(port_off)
        lan_hdr = {"X-Test-Peer-IP": "192.168.50.90"}
        auth_lan = {"X-Test-Peer-IP": "192.168.50.90", "X-Folio-Token": "264888"}
        same_origin = {"Origin": f"http://127.0.0.1:{port_off}", "Sec-Fetch-Site": "same-origin"}
        try:
            # 2a. Unauthenticated LAN /api/health still returns strictly 6 minimal keys (zero leak)
            st, _h, raw = req_off("GET", "/api/health", headers=lan_hdr)
            h_unauth = json.loads(raw.decode("utf-8"))
            assert st == 200 and set(h_unauth.keys()) == {"ok", "lanEnabled", "authRequired", "authenticated", "https", "port"}

            # 2b. Authenticated /api/health exposes disabled speechAssess fields cleanly
            st, _h, raw = req_off("GET", "/api/health", headers=auth_lan)
            h_off = json.loads(raw.decode("utf-8"))
            assert st == 200 and h_off["ok"] is True
            assert h_off["speechAssessConfigured"] is False
            assert h_off["speechAssessReady"] is False
            assert h_off["speechAssessEngines"] is None
            assert h_off["speechAssessError"] is None

            # 2c. Auth 401, CSRF 403 (Origin, Sec-Fetch-Site, Referer), MIME 415, 15 MiB 413, graceful 503
            for ep in ("/api/speaking/assess?targetText=hello", "/api/speaking/asr?accent=en-GB"):
                # Unauth raw audio -> 401
                st, _h, _d = req_off(
                    "POST", ep, headers={**lan_hdr, **same_origin, "Content-Type": "audio/wav"}, body=fake_wav
                )
                assert st == 401, f"Unauth raw {ep} must return 401, got {st}"
                # Unauth JSON -> 401
                st, _h, _d = req_off(
                    "POST",
                    ep,
                    headers={**lan_hdr, **same_origin, "Content-Type": "application/json"},
                    body=json.dumps({"audioBase64": fake_wav_b64, "targetText": "hello"}).encode("utf-8"),
                )
                assert st == 401, f"Unauth JSON {ep} must return 401, got {st}"
                # Cross-site CSRF (Origin + Sec-Fetch-Site) -> 403
                st, _h, _d = req_off(
                    "POST",
                    ep,
                    headers={
                        **auth_lan,
                        "Origin": "https://evil.example",
                        "Sec-Fetch-Site": "cross-site",
                        "Content-Type": "audio/wav",
                    },
                    body=fake_wav,
                )
                assert st == 403, f"Cross-site CSRF {ep} must return 403, got {st}"
                # Cross-origin Referer without Origin -> 403
                st, _h, _d = req_off(
                    "POST",
                    ep,
                    headers={**auth_lan, "Referer": "https://evil.example/page", "Content-Type": "audio/wav"},
                    body=fake_wav,
                )
                assert st == 403, f"Cross-origin Referer {ep} must return 403, got {st}"
                # Bad MIME -> 415
                st, _h, _d = req_off(
                    "POST",
                    ep,
                    headers={**auth_lan, **same_origin, "Content-Type": "text/html"},
                    body=b"<html>nope</html>",
                )
                assert st == 415, f"Unsupported MIME {ep} must return 415, got {st}"
                # > 15 MiB size cap -> 413 (header-only check without uploading 16 MiB)
                conn_big = http.client.HTTPConnection("127.0.0.1", port_off, timeout=5)
                conn_big.putrequest("POST", ep)
                for hk, hv in {
                    **auth_lan,
                    **same_origin,
                    "Content-Type": "audio/wav",
                    "Content-Length": str(srv_mod.MAX_SPEECH_AUDIO_BYTES + 1024),
                }.items():
                    conn_big.putheader(hk, hv)
                conn_big.endheaders()
                r_big = conn_big.getresponse()
                r_big.read()
                conn_big.close()
                assert r_big.status == 413, f"Oversized upload on {ep} must return 413, got {r_big.status}"

                # Disabled worker -> clean 503 with speech_worker_unavailable
                st, _h, raw = req_off(
                    "POST", ep, headers={**auth_lan, **same_origin, "Content-Type": "audio/wav"}, body=fake_wav
                )
                res_503 = json.loads(raw.decode("utf-8"))
                assert st == 503, f"Disabled {ep} must return 503, got {st} {res_503}"
                assert res_503.get("ok") is False and res_503.get("error") == "speech_worker_unavailable"
                assert isinstance(res_503.get("detail"), str) and len(res_503["detail"]) > 0

            # 2d. Weak Echo .wav rolling retention (cap = 40, traversal rejected, backward-compatible normal list)
            for bad_qs in (
                "scope=echo_weak&topicId=../escape&ext=wav",
                "scope=echo_weak&word=..%2Fescape&ext=wav",
                "scope=../echo&ext=wav",
                "scope=echo_weak&filename=sub/clip.wav",
            ):
                st, _h, _d = req_off(
                    "POST",
                    f"/api/speaking/recordings?{bad_qs}",
                    headers={**auth_lan, **same_origin, "Content-Type": "audio/wav"},
                    body=fake_wav,
                )
                assert st in (400, 403), f"Traversal echo_weak upload {bad_qs} must return 400/403, got {st}"

            # Save one normal recording to confirm echo_weak pruning never touches normal speaking recordings
            st, _h, raw = req_off(
                "POST",
                "/api/speaking/recordings?noteId=S-264&slotKey=Q1&ext=wav",
                headers={**auth_lan, **same_origin, "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            norm_res = json.loads(raw.decode("utf-8"))
            assert st == 200 and norm_res["ok"] is True
            norm_fn = norm_res["filename"]

            # Upload 45 weak-echo clips (mix scope=echo_weak & topicId=echo-weak-... with reverse-alpha names)
            uploaded_echo_fns: list[str] = []
            for idx in range(45):
                # Deliberately use reverse-alpha stem (z44..z00) to prove pruning is strictly chronological oldest-first
                tag = f"z{99 - idx:02d}"
                if idx % 2 == 0:
                    qs = f"scope=echo_weak&word={tag}&slotKey=PK-S-01&ext=wav"
                else:
                    qs = f"topicId=echo-weak-{tag}&slotKey=PK-S-02&ext=wav"
                clip_bytes = fake_wav[:32] + f"CLIP-{idx:02d}".encode("ascii") + (b"\x00" * 64)
                st, _h, raw = req_off(
                    "POST",
                    f"/api/speaking/recordings?{qs}",
                    headers={**auth_lan, **same_origin, "Content-Type": "audio/wav"},
                    body=clip_bytes,
                )
                up = json.loads(raw.decode("utf-8"))
                assert st == 200 and up["ok"] is True, f"echo_weak upload #{idx} failed: {st} {up}"
                assert up["scope"] == "echo_weak"
                assert up["relPath"].startswith("data/personal/recordings/echo/")
                assert up["playbackUrl"] == f"/api/speaking/recordings/echo/{up['filename']}"
                assert up["echoMax"] == srv_mod.MAX_ECHO_WEAK_RECORDINGS == 40
                if idx >= 40:
                    assert up["prunedCount"] == 1 and up["echoCount"] == 40, (
                        f"Expected rolling prune to 40 on upload #{idx}, got {up}"
                    )
                uploaded_echo_fns.append(up["filename"])

            echo_dir = pdir / "recordings" / "echo"
            on_disk = sorted(p.name for p in echo_dir.iterdir() if p.is_file())
            assert len(on_disk) == 40, f"Expected exactly 40 weak echo files on disk, got {len(on_disk)}"
            for old_fn in uploaded_echo_fns[:5]:
                assert old_fn not in on_disk, f"Oldest echo_weak file {old_fn} should have been pruned"
            for kept_fn in uploaded_echo_fns[5:]:
                assert kept_fn in on_disk, f"Recent echo_weak file {kept_fn} should have been retained"

            # Normal GET /api/speaking/recordings lists ONLY normal recording (100% backward-compatible)
            st, _h, raw = req_off("GET", "/api/speaking/recordings", headers=auth_lan)
            norm_list = json.loads(raw.decode("utf-8"))
            assert st == 200 and [it["filename"] for it in norm_list["recordings"]] == [norm_fn]

            # Scoped GET /api/speaking/recordings?scope=echo_weak lists all 40 newest-first
            st, _h, raw = req_off("GET", "/api/speaking/recordings?scope=echo_weak", headers=auth_lan)
            echo_list = json.loads(raw.decode("utf-8"))
            assert st == 200 and echo_list["ok"] is True and echo_list["scope"] == "echo_weak"
            assert echo_list["count"] == 40 and len(echo_list["recordings"]) == 40
            assert echo_list["recordings"][0]["filename"] == uploaded_echo_fns[-1]
            assert echo_list["recordings"][0]["playbackUrl"] == f"/api/speaking/recordings/echo/{uploaded_echo_fns[-1]}"

            # Range 206 playback for echo_weak clip + traversal rejection under echo/
            latest_fn = uploaded_echo_fns[-1]
            st, hdrs, part = req_off(
                "GET",
                f"/api/speaking/recordings/echo/{latest_fn}",
                headers={**auth_lan, "Range": "bytes=0-38"},
            )
            assert st == 206 and hdrs.get("accept-ranges") == "bytes"
            assert part.endswith(b"CLIP-44"), f"Unexpected Range slice for latest echo clip: {part!r}"

            for bad_echo_get in ("echo/..%2Fmeta.json", "echo/sub%2Fclip.wav", "echo/.hidden.wav"):
                st, _h, _d = req_off("GET", f"/api/speaking/recordings/{bad_echo_get}", headers=auth_lan)
                assert st in (400, 403), f"Traversal GET /api/speaking/recordings/{bad_echo_get} must fail: {st}"
        finally:
            httpd_off.shutdown()
            httpd_off.server_close()

        # 3. Mock stdlib loopback worker: lazy-start, auth bearer token, warm reuse, raw & JSON modes, crash auto-restart once, clean shutdown
        crash_sentinel = tmp_root / "crashed_once.flag"
        mock_worker_script = tmp_root / "mock_speech_worker.py"
        mock_worker_script.write_text(
            f"""#!/usr/bin/env python3
import argparse, json, os, sys, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SENTINEL = {str(crash_sentinel)!r}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, required=True)
    p.add_argument("--cache-dir", default="")
    args = p.parse_args()
    expected_tok = os.environ.get("FOLIO_SPEECH_WORKER_TOKEN", "")
    parent_pid = int(os.environ.get("FOLIO_PARENT_PID", "0") or "0")

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, fmt, *a):
            pass
        def _send_json(self, code, obj):
            raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(raw)
        def _auth_ok(self):
            return (self.headers.get("Authorization") or "") == ("Bearer " + expected_tok)
        def do_GET(self):
            if not self._auth_ok():
                self._send_json(401, {{"ok": False, "error": "unauthorized"}})
                return
            if urllib.parse.urlsplit(self.path).path == "/health":
                self._send_json(200, {{
                    "ok": True,
                    "ready": True,
                    "pid": os.getpid(),
                    "cacheDir": args.cache_dir,
                    "engines": {{"pron": "mock-wav2vec2", "asr": "mock-whisper"}},
                }})
                return
            self._send_json(404, {{"ok": False, "error": "not_found"}})
        def do_POST(self):
            if not self._auth_ok():
                self._send_json(401, {{"ok": False, "error": "unauthorized"}})
                return
            sp = urllib.parse.urlsplit(self.path)
            qs = urllib.parse.parse_qs(sp.query)
            cl = int(self.headers.get("Content-Length") or "0")
            body = self.rfile.read(cl) if cl > 0 else b""
            if sp.path == "/assess":
                mode = (qs.get("mode") or [""])[0]
                if mode == "crash_once" and not os.path.exists(SENTINEL):
                    with open(SENTINEL, "w", encoding="utf-8") as fh:
                        fh.write("1")
                    os._exit(1)
                self._send_json(200, {{
                    "ok": True,
                    "pid": os.getpid(),
                    "parentPid": parent_pid,
                    "cacheDir": args.cache_dir,
                    "pythonNoUserSite": os.environ.get("PYTHONNOUSERSITE", ""),
                    "hasPythonHome": "PYTHONHOME" in os.environ,
                    "hasPythonPath": "PYTHONPATH" in os.environ,
                    "wavBytes": len(body),
                    "targetText": (qs.get("targetText") or [""])[0],
                    "accent": (qs.get("accent") or [""])[0],
                    "targetIpa": (qs.get("targetIpa") or [""])[0],
                    "mode": mode,
                    "score": 88,
                    "suggestedRating": 3,
                }})
                return
            if sp.path == "/asr":
                tp_list = [v.strip() for v in (qs.get("targetPhrases") or []) if v.strip()]
                self._send_json(200, {{
                    "ok": True,
                    "pid": os.getpid(),
                    "wavBytes": len(body),
                    "accent": (qs.get("accent") or [""])[0],
                    "prompt": (qs.get("prompt") or [""])[0],
                    "targetPhrases": tp_list,
                    "preserveDisfluencies": (qs.get("preserveDisfluencies") or ["1"])[0] == "1",
                    "transcript": "uh I usually wind down after work",
                }})
                return
            self._send_json(404, {{"ok": False, "error": "not_found"}})

    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    srv.serve_forever(poll_interval=0.05)

if __name__ == "__main__":
    main()
""",
            encoding="utf-8",
        )

        cache_dir = tmp_root / "speech_cache"
        httpd_on, cfg_on = srv_mod.create_server(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=data_root,
            host="127.0.0.1",
            port=19330,
            lan_enabled=True,
            pair_code="264999",
            enable_mdns=False,
            enable_lan_watcher=False,
            asr_python=sys.executable,
            asr_cache_dir=cache_dir,
            asr_worker_script=mock_worker_script,
        )
        t_on = threading.Thread(target=httpd_on.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        t_on.start()
        port_on = cfg_on.port
        req_on = make_req_fn(port_on)
        auth_on = {"X-Forwarded-For": "192.168.1.91", "X-Folio-Token": "264999"}
        same_origin_on = {"Origin": f"http://127.0.0.1:{port_on}", "Sec-Fetch-Site": "same-origin"}
        try:
            # 3a. Non-blocking /api/health BEFORE first request: configured=True, ready=False (lazy start!)
            t0 = time.monotonic()
            st, _h, raw = req_on("GET", "/api/health", headers=auth_on)
            elapsed = time.monotonic() - t0
            h_lazy = json.loads(raw.decode("utf-8"))
            assert st == 200 and elapsed < 1.5, f"/api/health must be non-blocking: {elapsed:.2f}s"
            assert h_lazy["speechAssessConfigured"] is True
            assert h_lazy["speechAssessReady"] is False
            assert h_lazy["speechAssessEngines"] is None
            assert h_lazy["speechAssessError"] is None
            assert cfg_on.speech_worker._proc is None, "Worker must NOT spawn until first assess/asr call"

            # 3b. POST /api/speaking/assess with raw audio/wav + Unicode IPA query param -> lazy-starts worker & returns 200
            # Poison parent PYTHONHOME/PYTHONPATH to prove child env isolation (PYTHONNOUSERSITE=1, stripped parent vars)
            old_pyhome = os.environ.get("PYTHONHOME")
            old_pypath = os.environ.get("PYTHONPATH")
            os.environ["PYTHONHOME"] = str(tmp_root / "poison_pyhome")
            os.environ["PYTHONPATH"] = str(tmp_root / "poison_pypath")
            try:
                assess_qs = urllib.parse.urlencode(
                    {
                        "targetText": "comfortable",
                        "accent": "en-GB",
                        "targetIpa": "/ˈkʌmfətəbl/",
                        "mode": "word",
                    },
                    encoding="utf-8",
                )
                st, _h, raw = req_on(
                    "POST",
                    f"/api/speaking/assess?{assess_qs}",
                    headers={**auth_on, **same_origin_on, "Content-Type": "audio/wav"},
                    body=fake_wav,
                )
            finally:
                if old_pyhome is None:
                    os.environ.pop("PYTHONHOME", None)
                else:
                    os.environ["PYTHONHOME"] = old_pyhome
                if old_pypath is None:
                    os.environ.pop("PYTHONPATH", None)
                else:
                    os.environ["PYTHONPATH"] = old_pypath
            r_assess = json.loads(raw.decode("utf-8"))
            assert st == 200 and r_assess["ok"] is True, f"Raw assess proxy failed: {st} {r_assess}"
            assert r_assess["pythonNoUserSite"] == "1", f"Child must set PYTHONNOUSERSITE=1: {r_assess}"
            assert r_assess["hasPythonHome"] is False, f"Child must strip inherited PYTHONHOME: {r_assess}"
            assert r_assess["hasPythonPath"] is False, f"Child must strip inherited PYTHONPATH: {r_assess}"
            assert r_assess["wavBytes"] == len(fake_wav)
            assert r_assess["targetText"] == "comfortable"
            assert r_assess["accent"] == "en-GB"
            assert r_assess["targetIpa"] == "/ˈkʌmfətəbl/"
            assert r_assess["mode"] == "word"
            assert r_assess["parentPid"] == os.getpid()
            assert Path(r_assess["cacheDir"]).resolve() == cache_dir.resolve()
            pid1 = r_assess["pid"]

            # 3c. /api/health now reflects warm ready worker & engine metadata
            st, _h, raw = req_on("GET", "/api/health", headers=auth_on)
            h_warm = json.loads(raw.decode("utf-8"))
            assert st == 200 and h_warm["speechAssessConfigured"] is True and h_warm["speechAssessReady"] is True
            assert h_warm["speechAssessEngines"] == {"pron": "mock-wav2vec2", "asr": "mock-whisper"}
            assert h_warm["speechAssessError"] is None

            # 3d. POST /api/speaking/assess via application/json (base64) reuses SAME warm worker PID!
            st, _h, raw = req_on(
                "POST",
                "/api/speaking/assess",
                headers={**auth_on, **same_origin_on, "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "audioBase64": f"data:audio/wav;base64,{fake_wav_b64}",
                        "targetText": "get away from it all",
                        "accent": "en-US",
                        "mode": "phrase",
                    }
                ).encode("utf-8"),
            )
            r_assess_json = json.loads(raw.decode("utf-8"))
            assert st == 200 and r_assess_json["ok"] is True
            assert r_assess_json["pid"] == pid1, "Warm worker PID must be reused across requests"
            assert r_assess_json["wavBytes"] == len(fake_wav)
            assert r_assess_json["targetText"] == "get away from it all" and r_assess_json["accent"] == "en-US"

            # 3e. POST /api/speaking/asr via BOTH raw audio/wav AND application/json
            asr_qs = urllib.parse.urlencode(
                {
                    "accent": "en-GB",
                    "prompt": "Describe a relaxing hobby",
                    "targetPhrases": json.dumps(["wind down", "have sth in common"]),
                    "preserveDisfluencies": "1",
                },
                encoding="utf-8",
            )
            st, _h, raw = req_on(
                "POST",
                f"/api/speaking/asr?{asr_qs}",
                headers={**auth_on, **same_origin_on, "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            r_asr_raw = json.loads(raw.decode("utf-8"))
            assert st == 200 and r_asr_raw["ok"] is True and r_asr_raw["pid"] == pid1
            assert r_asr_raw["targetPhrases"] == ["wind down", "have sth in common"]
            assert r_asr_raw["preserveDisfluencies"] is True
            assert "wind down" in r_asr_raw["transcript"]

            st, _h, raw = req_on(
                "POST",
                "/api/speaking/asr",
                headers={**auth_on, **same_origin_on, "Content-Type": "application/json"},
                body=json.dumps(
                    {
                        "audioBase64": fake_wav_b64,
                        "accent": "en-AU",
                        "prompt": "Part 2",
                        "targetPhrases": ["second nature"],
                        "preserveDisfluencies": False,
                    }
                ).encode("utf-8"),
            )
            r_asr_json = json.loads(raw.decode("utf-8"))
            assert st == 200 and r_asr_json["ok"] is True and r_asr_json["pid"] == pid1
            assert r_asr_json["accent"] == "en-AU" and r_asr_json["targetPhrases"] == ["second nature"]
            assert r_asr_json["preserveDisfluencies"] is False

            # 3f. Worker mid-request crash triggers automatic single restart & succeeds cleanly
            st, _h, raw = req_on(
                "POST",
                "/api/speaking/assess?targetText=recovery&accent=en-GB&mode=crash_once",
                headers={**auth_on, **same_origin_on, "Content-Type": "audio/wav"},
                body=fake_wav,
            )
            r_rec = json.loads(raw.decode("utf-8"))
            assert st == 200 and r_rec["ok"] is True, f"Worker crash auto-restart failed: {st} {r_rec}"
            assert r_rec["pid"] != pid1, "Restarted worker must have a new PID after crash recovery"
            assert crash_sentinel.is_file(), "Mock worker crash sentinel should have been written"
        finally:
            httpd_on.shutdown()
            httpd_on.server_close()

        assert cfg_on.speech_worker._proc is None, "Worker process must be cleanly terminated on server_close()"
        assert cfg_on.speech_worker.get_status()["speechAssessReady"] is False

    print("  [PASS] V26.4 SpeechAssessWorkerManager (lazy/warm/crash-restart/shutdown), /api/speaking/assess & /asr proxy (401/403/413/415/503/200), echo_weak 40-file rolling retention & .cache/ gitignore")


def test_v265_day_overrides_weekend_pace_and_due_shift_sync() -> None:
    """Verify V26.5 studyPlan.dayOverrides (pruning/merge/clearing), studyPlan.weekendNewPace,
    and 9th SRS tuple slot dueShiftSec validation & cross-device anti-rollback sync merge."""
    from datetime import date, timedelta

    today = date.today()
    d_old = (today - timedelta(days=75)).strftime("%Y-%m-%d")
    d_recent = (today - timedelta(days=10)).strftime("%Y-%m-%d")
    d_tmrw = (today + timedelta(days=1)).strftime("%Y-%m-%d")
    d_day2 = (today + timedelta(days=2)).strftime("%Y-%m-%d")
    d_exam = (today + timedelta(days=45)).strftime("%Y-%m-%d")

    # 1. JSON Schema exposes dayOverrides, weekendNewPace & 9-tuple dueShiftSec
    schema = json.loads((ROOT / "schema" / "ielts-folio.schema.json").read_text(encoding="utf-8"))
    sp_props = schema["properties"]["meta"]["properties"]["studyPlan"]["properties"]
    assert "dayOverrides" in sp_props and sp_props["dayOverrides"]["additionalProperties"]["enum"] == ["off", "light"]
    assert "weekendNewPace" in sp_props and sp_props["weekendNewPace"]["enum"] == ["mock", "uniform"]
    srs_oneof = schema["properties"]["meta"]["properties"]["srs"]["additionalProperties"]["oneOf"]
    assert srs_oneof[0]["maxItems"] == 9 and len(srs_oneof[0]["prefixItems"]) == 9
    assert "dueShiftSec" in srs_oneof[1]["properties"]

    base_modules = {
        "listening": {"name": "听力", "shortName": "听", "desc": "listening"},
        "reading": {"name": "阅读", "shortName": "读", "desc": "reading"},
        "writing": {"name": "写作", "shortName": "写", "desc": "writing"},
        "speaking": {"name": "口语", "shortName": "说", "desc": "speaking"},
    }

    # 2. validate.py accepts valid V26.5 meta and rejects invalid dayOverrides / weekendNewPace / 10-tuple / negative dueShiftSec
    def _base_meta(sp_patch=None, srs_patch=None):
        m = {
            "version": "3.0",
            "profile": "personal",
            "lastUpdated": today.strftime("%Y-%m-%d"),
            "defaultTheme": "botanical",
            "masteredIds": [],
            "studyPlan": {
                "examDate": d_exam,
                "vocabScope": "T1+T2",
                "dailyReviewCap": 20,
                "dayOverrides": {d_tmrw: "off", d_day2: "light"},
                "weekendNewPace": "uniform",
            },
            "srs": {
                "w:reading:alleviate": [3, 20820, 2, 0, None, None, 1798500000, None, 1798600000],
                "w:speaking:unwind": {"level": 3, "due": d_day2, "streak": 1, "wrong": 0, "dueShiftSec": 1798600005},
            },
        }
        if sp_patch is not None:
            m["studyPlan"].update(sp_patch)
        if srs_patch is not None:
            m["srs"] = srs_patch
        return m

    errs_ok: list[str] = []
    validate_mod.validate_meta_and_modules(_base_meta(), base_modules, "personal", errs_ok)
    assert not errs_ok, f"Valid V26.5 meta must pass validate_meta_and_modules, got {errs_ok}"

    for label, bad_meta in (
        ("bad date", _base_meta(sp_patch={"dayOverrides": {"2026-02-31": "off"}})),
        ("bad mode", _base_meta(sp_patch={"dayOverrides": {d_tmrw: "vacation"}})),
        ("bad weekendNewPace", _base_meta(sp_patch={"weekendNewPace": "turbo"})),
        ("10-tuple SRS", _base_meta(srs_patch={"w:reading:bad": [3, 20820, 1, 0, None, None, 1798500000, None, 1798600000, 99]})),
        ("negative dueShiftSec tuple", _base_meta(srs_patch={"w:reading:bad": [3, 20820, 1, 0, None, None, 1798500000, None, -5]})),
        ("negative dueShiftSec dict", _base_meta(srs_patch={"w:reading:bad": {"level": 3, "due": d_tmrw, "dueShiftSec": -1}})),
    ):
        e_bad: list[str] = []
        validate_mod.validate_meta_and_modules(bad_meta, base_modules, "personal", e_bad)
        assert e_bad, f"Invalid case ({label}) MUST fail validate_meta_and_modules"

    # 3. sync_state.py _merge_study_plan: dayOverrides pruning (>60d), explicit {} clear, legacy omit preservation & weekendNewPace
    existing_sp = {
        "examDate": d_exam,
        "vocabScope": "T1+T2",
        "dayOverrides": {d_old: "off", d_recent: "light", d_tmrw: "off"},
        "weekendNewPace": "uniform",
    }
    # Legacy incoming omitting dayOverrides & weekendNewPace preserves existing (while pruning >60d old entry)
    merged_legacy = sync_mod._merge_study_plan(existing_sp, {"examDate": d_exam, "vocabScope": "T1+T2"}, inc_is_newer=True)
    assert merged_legacy["dayOverrides"] == {d_recent: "light", d_tmrw: "off"}, f"Unexpected legacy merge: {merged_legacy}"
    assert merged_legacy["weekendNewPace"] == "uniform"

    # Explicit empty dayOverrides={} clears without resurrection
    merged_cleared = sync_mod._merge_study_plan(
        existing_sp,
        {"examDate": d_exam, "vocabScope": "T1+T2", "dayOverrides": {}, "weekendNewPace": "mock"},
        inc_is_newer=True,
    )
    assert merged_cleared["dayOverrides"] == {}, f"Explicit clear must stay empty: {merged_cleared}"
    assert merged_cleared["weekendNewPace"] == "mock"

    # Explicit studyPlan.updatedAt wins even when inc_is_newer=False (another device only studied vocab)
    merged_sp_ts = sync_mod._merge_study_plan(
        {"examDate": d_exam, "vocabScope": "T1+T2", "dayOverrides": {}, "weekendNewPace": "mock", "updatedAt": f"{today.strftime('%Y-%m-%d')}T09:00:00Z"},
        {"examDate": d_exam, "vocabScope": "T1+T2", "dayOverrides": {d_tmrw: "off"}, "weekendNewPace": "uniform", "updatedAt": f"{today.strftime('%Y-%m-%d')}T10:00:00Z"},
        inc_is_newer=False,
    )
    assert merged_sp_ts["dayOverrides"] == {d_tmrw: "off"}, f"Newer studyPlan.updatedAt must win dayOverrides: {merged_sp_ts}"
    assert merged_sp_ts["weekendNewPace"] == "uniform", f"Newer studyPlan.updatedAt must win weekendNewPace: {merged_sp_ts}"
    assert merged_sp_ts["updatedAt"] == f"{today.strftime('%Y-%m-%d')}T10:00:00Z"

    # 4. sync_state.py _merge_srs: 9th tuple slot dueShiftSec prevents cross-device smoothing/undo rollback while preserving upd_sec
    t_study = 1798000000
    t_smooth = 1798600000
    t_undo = 1798600050
    t_later_study = 1798700000

    # 4a. Incoming smoothed (due_day=20825, dueShiftSec=t_smooth, upd_sec=t_study) vs existing un-smoothed (due_day=20820),
    # EVEN WHEN inc_is_newer=False (remote server had newer global stateUpdatedAt)!
    ex_unsmoothed = {"w:reading:curb": [3, 20820, 2, 0, None, None, t_study]}
    inc_smoothed = {"w:reading:curb": [3, 20825, 2, 0, None, None, t_study, None, t_smooth]}
    m_smooth = sync_mod._merge_srs(ex_unsmoothed, inc_smoothed, inc_is_newer=False)
    assert m_smooth["w:reading:curb"][1] == 20825, f"Smoothed due_day must NOT revert when inc_is_newer=False: {m_smooth}"
    assert m_smooth["w:reading:curb"][6] == t_study, "Real study upd_sec must remain untouched (B12 safety)"
    assert m_smooth["w:reading:curb"][8] == t_smooth, "dueShiftSec must be preserved in slot 8"

    # 4b. Undo (due_day=20820, dueShiftSec=t_undo > t_smooth) beats smoothed!
    inc_undo = {"w:reading:curb": [3, 20820, 2, 0, None, None, t_study, None, t_undo]}
    m_undo = sync_mod._merge_srs(m_smooth, inc_undo, inc_is_newer=False)
    assert m_undo["w:reading:curb"][1] == 20820 and m_undo["w:reading:curb"][8] == t_undo

    # 4c. Real study later (upd_sec=t_later_study > t_undo, level=4, due_day=20832, no dueShiftSec) wins & clears slot 8!
    inc_studied = {"w:reading:curb": [4, 20832, 3, 0, None, None, t_later_study]}
    m_studied = sync_mod._merge_srs(m_undo, inc_studied, inc_is_newer=False)
    assert m_studied["w:reading:curb"][0] == 4 and m_studied["w:reading:curb"][1] == 20832
    assert m_studied["w:reading:curb"][6] == t_later_study and len(m_studied["w:reading:curb"]) == 7

    # 5. Live ephemeral HTTP server 2-device LAN /api/sync + /api/state roundtrip (smoothed -> undone -> offline dayOverrides)
    import http.client
    import threading
    import start_exam_server as srv_mod

    with tempfile.TemporaryDirectory() as tmp:
        tmp_root = Path(tmp)
        tmp_data = tmp_root / "data"
        pdir = _create_temp_profile(tmp_data, "personal")
        serve_dir = tmp_root / "dist"
        serve_dir.mkdir(parents=True, exist_ok=True)
        (serve_dir / "ielts-notes.html").write_text("<html><body>v265-lan-test</body></html>", encoding="utf-8")
        port = srv_mod.find_free_port("127.0.0.1", 19340)
        cfg = srv_mod.FolioServerConfig(
            serve_dir=serve_dir,
            entry_file="ielts-notes.html",
            profile="personal",
            data_dir=tmp_data,
            host="127.0.0.1",
            port=port,
            lan_enabled=False,
            pair_code="",
            https_enabled=False,
        )
        httpd = srv_mod.FolioHTTPServer(
            ("127.0.0.1", port),
            lambda *a, **kw: srv_mod.RangeExamRequestHandler(*a, directory=str(serve_dir), **kw),
            config=cfg,
        )
        thr = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        thr.start()
        try:
            def _http_json(method: str, path: str, body: dict | None = None):
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
                hdrs = {"Origin": f"http://127.0.0.1:{port}"}
                raw_b = None
                if body is not None:
                    hdrs["Content-Type"] = "application/json"
                    raw_b = json.dumps(body).encode("utf-8")
                conn.request(method, path, body=raw_b, headers=hdrs)
                resp = conn.getresponse()
                data_b = resp.read()
                conn.close()
                return resp.status, json.loads(data_b.decode("utf-8"))

            # Device B pushes a newer unrelated word at 15:00 with un-smoothed curb + empty dayOverrides
            st_b, res_b = _http_json("POST", "/api/sync", {
                "meta": {
                    "stateUpdatedAt": f"{today.strftime('%Y-%m-%d')}T15:00:00Z",
                    "studyPlan": {
                        "examDate": d_exam,
                        "vocabScope": "T1+T2",
                        "dailyReviewCap": 24,
                        "dayOverrides": {},
                        "weekendNewPace": "mock",
                        "updatedAt": f"{today.strftime('%Y-%m-%d')}T09:00:00Z",
                    },
                    "srs": {
                        "w:reading:curb": [3, 20820, 2, 0, None, None, t_study],
                        "w:listening:devb": [3, 20824, 1, 0, None, None, 1798642800],
                    },
                }
            })
            assert st_b == 200 and res_b["ok"] is True

            # Device A wakes up offline (older global stateUpdatedAt=10:00!) with smoothed curb (slot 8) + dayOverrides + uniform weekend
            st_a, res_a = _http_json("POST", "/api/sync", {
                "meta": {
                    "stateUpdatedAt": f"{today.strftime('%Y-%m-%d')}T10:00:00Z",
                    "studyPlan": {
                        "examDate": d_exam,
                        "vocabScope": "T1+T2",
                        "dailyReviewCap": 24,
                        "dayOverrides": {d_old: "off", d_tmrw: "off", d_day2: "light"},
                        "weekendNewPace": "uniform",
                        "updatedAt": f"{today.strftime('%Y-%m-%d')}T10:00:00Z",
                    },
                    "srs": {
                        "w:reading:curb": [3, 20825, 2, 0, None, None, t_study, None, t_smooth],
                    },
                }
            })
            assert st_a == 200 and res_a["ok"] is True

            # Device B polls GET /api/state -> MUST receive Device A's smoothed curb, slot 8, dayOverrides (pruned), weekendNewPace, AND keep Device B's word!
            st_get, state_1 = _http_json("GET", "/api/state")
            assert st_get == 200 and state_1["ok"] is True
            assert state_1["meta"]["srs"]["w:reading:curb"][1] == 20825
            assert state_1["meta"]["srs"]["w:reading:curb"][8] == t_smooth
            assert "w:listening:devb" in state_1["meta"]["srs"]
            assert state_1["meta"]["studyPlan"]["dayOverrides"] == {d_tmrw: "off", d_day2: "light"}
            assert state_1["meta"]["studyPlan"]["weekendNewPace"] == "uniform"

            # Device A clicks Undo (due_day=20820, dueShiftSec=t_undo > t_smooth) and syncs -> persists undone due_day!
            st_u, res_u = _http_json("POST", "/api/sync", {
                "delta": True,
                "meta": {
                    "stateUpdatedAt": f"{today.strftime('%Y-%m-%d')}T10:02:00Z",
                    "srs": {
                        "w:reading:curb": [3, 20820, 2, 0, None, None, t_study, None, t_undo],
                    },
                }
            })
            assert st_u == 200 and res_u["ok"] is True
            st_get2, state_2 = _http_json("GET", "/api/state")
            assert st_get2 == 200 and state_2["meta"]["srs"]["w:reading:curb"][1] == 20820
            assert state_2["meta"]["srs"]["w:reading:curb"][8] == t_undo

            saved_meta = json.loads((pdir / "meta.json").read_text(encoding="utf-8"))
            assert saved_meta["studyPlan"]["dayOverrides"] == {d_tmrw: "off", d_day2: "light"}
            assert saved_meta["studyPlan"]["weekendNewPace"] == "uniform"
            assert saved_meta["srs"]["w:reading:curb"][1] == 20820
            assert saved_meta["srs"]["w:reading:curb"][8] == t_undo
        finally:
            httpd.shutdown()
            httpd.server_close()

    print("  [PASS] V26.5 studyPlan.dayOverrides (pruning/clear/merge/updatedAt), weekendNewPace & 9-slot SRS dueShiftSec live HTTP anti-rollback sync & schema validation")


def main() -> int:
    print("Running IELTS Folio Python regression checks...")
    test_py_compile()
    test_script_escape_and_sync_roundtrip()
    test_pack_v3_tuple_empty_f_roundtrip()
    test_sync_state_ui_memory_deep_merge()
    test_sync_state_speaking_note_memory_roundtrip()
    test_hygiene_invariants()
    test_build_deflate_safe_z85_roundtrip()
    test_sync_state_v23_features()
    test_server_crypto_qr_mdns_pwa_and_http_security()
    test_v24_daily_review_cap_validation_and_merge()
    test_v25_dynamic_sw_fingerprint()
    test_v254_offline_audio_pack_and_server_tts()
    test_v2551_speaking_qidx_validation()
    test_v26_papers_validator()
    test_v258_pwa_sw_auth_persistence_and_san()
    test_v26_visual_lexicon_build_validate_and_sw()
    test_v262_lan_sync_recordings_swr_and_dual_stack()
    test_v263_visual_lexicon_ukus_inflections_and_coverage()
    test_v264_speech_assess_proxy_and_echo_weak_retention()
    test_v265_day_overrides_weekend_pace_and_due_shift_sync()
    print("ALL PYTHON REGRESSION CHECKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
