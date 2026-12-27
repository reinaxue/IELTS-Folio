#!/usr/bin/env python3
"""Self-contained Python regression suite for IELTS Folio (stdlib only)."""

from __future__ import annotations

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

        ver1, sig1 = srv_mod.compute_app_cache_version(entry_path)
        assert re.fullmatch(r"[0-9a-f]{8}", ver1), f"Expected 8-hex SW fingerprint, got {ver1!r}"
        assert sig1[1] == entry_path.stat().st_size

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
            assert f'const APP_CACHE = "ielts-folio-app-{ver1}"' in sw1, f"Missing ver1 {ver1} in /sw.js"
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
            assert f'const APP_CACHE = "ielts-folio-app-{ver2}"' in sw2

            # 2) Mutate ONLY mtime while keeping identical byte size
            cur_st = entry_path.stat()
            os.utime(str(entry_path), ns=(cur_st.st_atime_ns, cur_st.st_mtime_ns + 5_000_000_000))
            ver3, sig3 = srv_mod.compute_app_cache_version(entry_path)
            assert sig3[1] == sig2[1], "Size must stay equal for mtime-only test"
            assert sig3[0] != sig2[0] and ver3 != ver2, "mtime_ns bump must produce a fresh fingerprint"
            st3, _hdrs3, sw3 = fetch_sw()
            assert st3 == 200 and sw3 != sw2
            assert f'const APP_CACHE = "ielts-folio-app-{ver3}"' in sw3
        finally:
            httpd.shutdown()
            httpd.server_close()

    print("  [PASS] V25 /sw.js dynamic APP_CACHE fingerprint refreshes immediately on HTML (mtime_ns, size) change")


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
        ex_entries = boa.collect_corpus_entries(pdir_ex)
        ex_hashes = {h for h, _, _ in ex_entries}
        exp_ex_hash = boa.compute_auto_audio_hash(boa.normalize_auto_audio_key(sample_ex_en))
        exp_dict_hash = boa.compute_auto_audio_hash(boa.normalize_auto_audio_key("Please book your accommodation in advance."))
        assert exp_ex_hash in ex_hashes, "PACK_EXAMPLES must collect Writing usage.examples[].en"
        assert exp_dict_hash in ex_hashes, "PACK_EXAMPLES must collect interpolated Listening dictationItems"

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
    print("ALL PYTHON REGRESSION CHECKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
