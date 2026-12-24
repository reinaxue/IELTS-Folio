#!/usr/bin/env python3
"""Self-contained Python regression suite for IELTS Folio (stdlib only)."""

from __future__ import annotations

import json
from pathlib import Path
import py_compile
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

import build as build_mod
import sync_state as sync_mod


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


def main() -> int:
    print("Running IELTS Folio Python regression checks...")
    test_py_compile()
    test_script_escape_and_sync_roundtrip()
    test_pack_v3_tuple_empty_f_roundtrip()
    test_sync_state_ui_memory_deep_merge()
    test_sync_state_speaking_note_memory_roundtrip()
    test_hygiene_invariants()
    print("ALL PYTHON REGRESSION CHECKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
