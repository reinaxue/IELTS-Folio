#!/usr/bin/env python3
"""Generate an auto-mounted offline neural audio pack for IELTS Folio.

Outputs:
  dist/<profile>/audio/<accent>/<h[:2]>/<hash>.mp3
  dist/<profile>/audio/manifest.js

Zero-CORS <script src="audio/manifest.js"> auto-mounting works on:
  - http://127.0.0.1 (local server)
  - https://<host>.local (LAN HTTPS PWA + iPhone/iPad offline SW cache)
  - file:// double-click direct open

Hash parity:
  Uses the exact same `format_phrase_for_tts` + `normalize_auto_audio_key` +
  12-hex-char dual FNV-1a hash as `src/js/03-utils-shell.js`.

Python 3.8.5+ compatible (run with an interpreter that has `edge-tts` installed).
"""
from __future__ import annotations

import argparse
import ast
import asyncio
import datetime
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
DIST_DIR = ROOT_DIR / "dist"
SRC_DIR = ROOT_DIR / "src"

DEFAULT_VOICES = {
    "en-GB": "en-GB-SoniaNeural",
    "en-US": "en-US-JennyNeural",
    "en-AU": "en-AU-NatashaNeural",
}

_IPA_GLYPH_CLASS = r"\u0250-\u02af\u02c8\u02cc\u02d0\u03b8\u00f0\u00e6\u014b\u0283\u0292"
_RE_IPA_SLASH = re.compile(r"/[^/\n]*[" + _IPA_GLYPH_CLASS + r"][^/\n]*/")
_RE_IPA_BRACKET = re.compile(r"\[[^\]\n]*[" + _IPA_GLYPH_CLASS + r"][^\]\n]*\]")
_RE_PHONETIC_SYM = re.compile(r"[\u203f\u0361\u02c8\u02cc\u00b7\u2022\u2192\u21c4\u2197\u2198\u2016|]")
_RE_CJK_PAREN = re.compile(r"[(\uFF08][^)\uFF09]*[\u4e00-\u9fff][^)\uFF09]*[)\uFF09]")
_RE_CJK_BLOCK = re.compile(r"[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+")
_RE_META_TAG = (
    r"(?:UK|US|BrE|AmE|AU|pl\.?|sing\.?|n\.?|v\.?|vt\.?|vi\.?|adj\.?|adv\.?|"
    r"prep\.?|conj\.?|pron\.?|phr\.?|phrv\.?|idiom|C|U|formal|informal|"
    r"spoken|written|literal|figurative|esp\.?)"
)
_RE_META_PAREN = re.compile(
    r"\(\s*" + _RE_META_TAG + r"(?:[\s/,;\u00b7&-]+" + _RE_META_TAG + r")*\s*\)",
    re.IGNORECASE,
)
_RE_SUFFIX_PAREN = re.compile(r"([A-Za-z]+)\(\s*(?:s|es|ed|d|ing|n|ly)\s*\)", re.IGNORECASE)
_RE_SB_POSS = re.compile(r"\bsb\.?['\u2019]s\b", re.IGNORECASE)
_RE_STH_POSS = re.compile(r"\bsth\.?['\u2019]s\b", re.IGNORECASE)
_RE_SB = re.compile(r"\bsb\.?(?=\s|$|[,.;:!?/)-])", re.IGNORECASE)
_RE_STH = re.compile(r"\bsth\.?(?=\s|$|[,.;:!?/)-])", re.IGNORECASE)
_RE_SLASH = re.compile(r"\s*/\s*")


def strip_rich(text: str) -> str:
    """Mirror `stripRich()` in src/js/03-utils-shell.js."""
    s = str(text or "")
    s = re.sub(r"==([^=]+)==", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"__([^_]+)__", r"\1", s)
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"~~([^~]+)~~", r"\1", s)
    s = re.sub(r"\*([^*\n]+)\*", r"\1", s)
    return s


def format_phrase_for_tts(text: str) -> str:
    """Mirror `formatPhraseForTts()` in src/js/03-utils-shell.js exactly."""
    s = strip_rich(str(text or ""))
    if not s:
        return ""
    s = _RE_IPA_SLASH.sub(" ", s)
    s = _RE_IPA_BRACKET.sub(" ", s)
    s = _RE_PHONETIC_SYM.sub(" ", s)
    s = _RE_CJK_PAREN.sub(" ", s)
    if re.search(r"[A-Za-z0-9]", s):
        s = _RE_CJK_BLOCK.sub(" ", s)
    s = _RE_META_PAREN.sub(" ", s)
    s = _RE_SUFFIX_PAREN.sub(r"\1", s)
    s = re.sub(r"[()\[\]]", " ", s)
    s = s.replace("\u2026", " ")
    s = re.sub(r"\.{2,}", " ", s)
    s = re.sub(r"[~\uff5e]+", " ", s)
    s = re.sub(r"_{2,}", " ", s)
    s = _RE_SB_POSS.sub("somebody's", s)
    s = _RE_STH_POSS.sub("something's", s)
    s = _RE_SB.sub("somebody", s)
    s = _RE_STH.sub("something", s)

    def _slash_repl(match: re.Match) -> str:
        start, end = match.span()
        prev_ch = s[start - 1] if start > 0 else ""
        next_ch = s[end] if end < len(s) else ""
        if prev_ch.isdigit() and next_ch.isdigit():
            return "/"
        return ", "

    s = _RE_SLASH.sub(_slash_repl, s)
    s = re.sub(r"([,;:.!?])\s*,+\s*", r"\1 ", s)
    s = re.sub(r"\s+([,;:.!?])", r"\1", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"^[\s,;]+|[\s,;]+$", "", s)
    return s.strip()


def normalize_auto_audio_key(text: str) -> str:
    """Mirror `normalizeAutoAudioKey()` in src/js/03-utils-shell.js exactly."""
    spoken = format_phrase_for_tts(text) or strip_rich(text)
    s = spoken.lower()
    s = re.sub(r"[\u2018\u2019\u2032`]", "'", s)
    s = re.sub(r"[^a-z0-9'\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def fnv1a32_hex(text: str) -> str:
    """Mirror `fnv1a32Hex()` in src/js/03-utils-shell.js exactly."""
    h = 0x811C9DC5
    for ch in text:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def compute_auto_audio_hash(norm_key: str) -> str:
    """Mirror `computeAutoAudioHash()` in src/js/03-utils-shell.js exactly."""
    if not norm_key:
        return ""
    return fnv1a32_hex(norm_key) + fnv1a32_hex("~" + norm_key)[:4]


def split_sentences(text: str) -> list[str]:
    """Split shadowing/model paragraphs into clickable sentences cleanly."""
    clean = strip_rich(str(text or "")).replace("/", " ")
    clean = re.sub(r"\s+", " ", clean).strip()
    if not clean:
        return []
    # Protect decimals and common abbreviations
    protected = re.sub(r"(\d)\.(\d)", lambda m: m.group(1) + "\x00" + m.group(2), clean)
    protected = re.sub(
        r"\b(Mr|Mrs|Ms|Dr|Prof|St|e\.g|i\.e|etc|a\.m|p\.m|U\.S\.A|U\.S|U\.K)\.",
        lambda m: m.group(0).replace(".", "\x00"),
        protected,
        flags=re.IGNORECASE,
    )
    parts = re.findall(r'[^.!?]+(?:[.!?]+["\'\u201d\u2019)\]]*)?', protected) or [protected]
    out: list[str] = []
    for p in parts:
        sent = p.replace("\x00", ".").strip()
        if sent and re.search(r"[A-Za-z]", sent):
            out.append(sent)
    return out


def _derive_shadow_text(marked: str) -> str:
    """Mirror deriveShadowText() in src/js/00-constants.js."""
    s = strip_rich(str(marked or ""))
    s = re.sub(r"\s*/\s*", " ", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def _collect_speaking_card_texts(sc: dict[str, Any], out: list[str]) -> None:
    """Extract all TTS-playable speaking strings from a speakingCard object."""
    cue_title = str(sc.get("cueCardTitle") or "").strip()
    if cue_title:
        out.append(cue_title)
    for q in sc.get("questions") or []:
        if isinstance(q, str) and q.strip():
            out.append(q.strip())
    for idm in sc.get("idioms") or []:
        if isinstance(idm, dict):
            phrase = str(idm.get("phrase") or idm.get("w") or "").strip()
            if phrase:
                out.append(phrase)
            ex = str(idm.get("example") or "").strip()
            if ex:
                out.append(ex)
        elif isinstance(idm, str) and idm.strip():
            out.append(idm.strip())
    for sh in sc.get("shadowScripts") or []:
        if not isinstance(sh, dict):
            continue
        stances = sh.get("stances")
        if isinstance(stances, list):
            for st in stances:
                if not isinstance(st, dict):
                    continue
                st_txt = str(st.get("text") or "").strip()
                if not st_txt and st.get("marked"):
                    st_txt = _derive_shadow_text(str(st.get("marked") or ""))
                if st_txt:
                    out.append(st_txt)
                    out.extend(split_sentences(st_txt))
        en = str(sh.get("en") or "").strip()
        if en:
            out.append(en)
            out.extend(split_sentences(en))
    for ver in sc.get("versions") or []:
        if not isinstance(ver, dict):
            continue
        txt = str(ver.get("text") or "").strip()
        if txt:
            out.append(txt)
            out.extend(split_sentences(txt))


def _collect_speaking_starter_texts(src_dir: Path, out: list[str]) -> None:
    """Extract TTS-playable speaking strings from SPEAKING_STARTER_CARDS in src/js/00-constants.js."""
    const_file = src_dir / "js" / "00-constants.js"
    if not const_file.is_file():
        return
    raw_js = const_file.read_text(encoding="utf-8")
    m = re.search(r"const SPEAKING_STARTER_CARDS\s*=\s*(\[[\s\S]*?\])\s*\.map\(", raw_js)
    if not m:
        return
    try:
        cards = ast.literal_eval(m.group(1))
    except (SyntaxError, ValueError):
        return
    if not isinstance(cards, list):
        return
    for row in cards:
        if not isinstance(row, list) or len(row) < 10:
            continue
        q_or_cue = row[5]
        ver = row[7]
        idioms_str = row[8]
        sh_raw = row[10] if len(row) > 10 else None
        if isinstance(q_or_cue, list):
            for q in q_or_cue:
                if isinstance(q, str) and q.strip():
                    out.append(q.strip())
        elif isinstance(q_or_cue, str) and q_or_cue.strip():
            out.append(q_or_cue.strip())
        if isinstance(ver, list):
            ver_items = ver if (ver and isinstance(ver[0], list)) else [ver]
            for v in ver_items:
                if isinstance(v, list) and len(v) >= 2 and isinstance(v[1], str) and v[1].strip():
                    txt = v[1].strip()
                    out.append(txt)
                    out.extend(split_sentences(txt))
        if isinstance(idioms_str, str) and idioms_str.strip():
            for seg in idioms_str.split("|"):
                body = re.sub(r"^\d+@", "", seg)
                phrase = body.split(":", 1)[0].strip()
                if phrase:
                    out.append(phrase)
        if isinstance(sh_raw, list):
            for grp in sh_raw:
                if not isinstance(grp, list) or len(grp) < 2 or not isinstance(grp[1], list):
                    continue
                for st in grp[1]:
                    if isinstance(st, list) and len(st) >= 2 and isinstance(st[1], str):
                        txt = _derive_shadow_text(st[1])
                        if txt:
                            out.append(txt)
                            out.extend(split_sentences(txt))


def _collect_speaking_phrase_examples(
    phrases_js_path: Path,
    speaking_pack_keys: set[str],
    out: list[str],
) -> int:
    """Optionally read dist/<profile>/dict/phrases.js and collect clean spoken English example sentences
    matching speaking.json pack items into PACK_EXAMPLES."""
    if not speaking_pack_keys or not phrases_js_path.is_file():
        return 0
    try:
        raw_js = phrases_js_path.read_text(encoding="utf-8-sig")
    except OSError:
        return 0
    m = re.search(r"window\.__IELTS_DICT_PHRASES__\(\s*(\[[\s\S]*\])\s*\)", raw_js)
    if not m:
        return 0
    try:
        rows = json.loads(m.group(1))
    except json.JSONDecodeError:
        return 0
    if not isinstance(rows, list):
        return 0

    added = 0
    for row in rows:
        if not isinstance(row, list) or len(row) < 5:
            continue
        phrase = str(row[0] or "").strip()
        example = str(row[4] or "").strip()
        if not phrase or not example:
            continue
        # Skip Chinese-only teaching notes; keep clean spoken English carrier sentences
        if re.search(r"[\u4e00-\u9fff]", example):
            continue
        if len(re.findall(r"[A-Za-z]{2,}", example)) < 3:
            continue
        low = phrase.lower()
        nk = normalize_auto_audio_key(phrase)
        if low in speaking_pack_keys or (nk and nk in speaking_pack_keys):
            out.append(example)
            added += 1
    return added


def collect_corpus_entries(
    profile: str,
    include_tiers: set[str] | None = None,
    include_speaking_scripts: bool = True,
    phrases_js_path: Path | None = None,
) -> list[tuple[str, str, str]]:
    """Collect deduplicated (hash, spoken_text, norm_key) in priority order."""
    pdir = DATA_DIR / profile
    if not pdir.is_dir():
        raise FileNotFoundError(f"Profile directory not found: {pdir}")

    buckets: dict[str, list[str]] = {
        "T1": [],
        "SPEAKING_SCRIPTS": [],
        "PACK_EXAMPLES": [],
        "T2": [],
        "T3": [],
        "OTHER": [],
    }
    speaking_pack_keys: set[str] = set()

    for mod in ("speaking", "listening", "reading", "writing"):
        mod_file = pdir / f"{mod}.json"
        if not mod_file.is_file():
            continue
        data = json.loads(mod_file.read_text(encoding="utf-8"))
        for pk in data.get("packs") or []:
            pk_tier = str(pk.get("tier") or "").upper()
            for it in pk.get("items") or []:
                w = str(it.get("w") or "").strip()
                if not w:
                    continue
                if mod == "speaking":
                    speaking_pack_keys.add(w.lower())
                    wnk = normalize_auto_audio_key(w)
                    if wnk:
                        speaking_pack_keys.add(wnk)
                t = str(it.get("t") or pk_tier or "OTHER").upper()
                if t not in ("T1", "T2", "T3"):
                    t = "OTHER"
                buckets[t].append(w)
                usage = it.get("usage")
                if isinstance(usage, dict):
                    for ex in usage.get("examples") or []:
                        en = ex.get("en") if isinstance(ex, dict) else (ex if isinstance(ex, str) else "")
                        if isinstance(en, str) and en.strip():
                            buckets["PACK_EXAMPLES"].append(en.strip())
                raw_ex = it.get("ex")
                if isinstance(raw_ex, str) and raw_ex.strip():
                    buckets["PACK_EXAMPLES"].append(raw_ex.strip())

        if mod == "listening" and include_speaking_scripts:
            for note in data.get("notes") or []:
                lc = note.get("listeningCard") or {}
                for di in lc.get("dictationItems") or []:
                    sent = str((di or {}).get("sentence") or "").strip()
                    blanks = (di or {}).get("blanks") or []
                    if sent:
                        filled = sent
                        for b in blanks:
                            filled = re.sub(r"_{2,}", str(b), filled, count=1)
                        buckets["PACK_EXAMPLES"].append(filled)

        if mod == "speaking" and include_speaking_scripts:
            for note in data.get("notes") or []:
                sc = note.get("speakingCard") or {}
                if isinstance(sc, dict):
                    _collect_speaking_card_texts(sc, buckets["SPEAKING_SCRIPTS"])

    resolved_phrases_js = phrases_js_path
    if resolved_phrases_js is None and not isinstance(profile, Path):
        resolved_phrases_js = DIST_DIR / str(profile) / "dict" / "phrases.js"
    if resolved_phrases_js is not None and speaking_pack_keys:
        _collect_speaking_phrase_examples(resolved_phrases_js, speaking_pack_keys, buckets["PACK_EXAMPLES"])

    if include_speaking_scripts and not isinstance(profile, Path):
        _collect_speaking_starter_texts(SRC_DIR, buckets["SPEAKING_SCRIPTS"])

    order = ["T1", "SPEAKING_SCRIPTS", "PACK_EXAMPLES", "T2", "T3", "OTHER"]
    seen_hashes: dict[str, str] = {}
    entries: list[tuple[str, str, str]] = []

    for bname in order:
        if include_tiers is not None and bname not in include_tiers:
            continue
        for raw in buckets[bname]:
            spoken = format_phrase_for_tts(raw)
            if not spoken or not re.search(r"[A-Za-z]", spoken):
                continue
            if len(spoken) > 360:
                continue
            norm_key = normalize_auto_audio_key(raw)
            if not norm_key:
                continue
            h = compute_auto_audio_hash(norm_key)
            prev = seen_hashes.get(h)
            if prev is not None:
                if prev != norm_key:
                    raise RuntimeError(f"Hash collision detected: {h} ({prev!r} vs {norm_key!r})")
                continue
            seen_hashes[h] = norm_key
            entries.append((h, spoken, norm_key))

    return entries


def _extract_manifest_payload_for_compare(
    js_text: str, prefix: str, suffix: str
) -> dict[str, Any] | None:
    """Extract manifest payload ignoring `generatedAt` so identical manifests keep mtime_ns."""
    norm = js_text.replace("\r\n", "\n")
    if not (norm.startswith(prefix) and norm.endswith(suffix)):
        return None
    raw_json = norm[len(prefix) : len(norm) - len(suffix)]
    try:
        parsed = json.loads(raw_json)
    except (ValueError, TypeError):
        return None
    if not isinstance(parsed, dict):
        return None
    return {k: v for k, v in parsed.items() if k != "generatedAt"}


def write_manifest_js(audio_root: Path, accent_voices: dict[str, str]) -> dict[str, int]:
    """Scan existing valid MP3 files in dist/<profile>/audio/ and write manifest.js atomically if changed."""
    accents_obj: dict[str, Any] = {}
    counts: dict[str, int] = {}
    for acc, voice in accent_voices.items():
        acc_dir = audio_root / acc
        if not acc_dir.is_dir():
            continue
        hashes: list[str] = []
        for mp3 in acc_dir.rglob("*.mp3"):
            try:
                if mp3.stat().st_size >= 512:
                    hashes.append(mp3.stem.lower())
            except OSError:
                continue
        hashes.sort()
        if hashes:
            accents_obj[acc] = {
                "voice": voice,
                "count": len(hashes),
                "ext": "mp3",
                "hashes": ",".join(hashes),
            }
            counts[acc] = len(hashes)

    payload = {
        "v": 1,
        "baseUrl": "audio/",
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "accents": accents_obj,
    }
    js_prefix = (
        "/* IELTS Folio Offline Audio Pack Manifest (auto-generated by scripts/build_offline_audio.py) */\n"
        "(function () {\n"
        "  var data = "
    )
    js_suffix = (
        ";\n"
        "  if (typeof window !== 'undefined') {\n"
        "    window.__IELTS_AUDIO_MANIFEST = data;\n"
        "    if (typeof window.__onIeltsAudioManifestLoaded === 'function') {\n"
        "      try { window.__onIeltsAudioManifestLoaded(data); } catch (e) {}\n"
        "    }\n"
        "  }\n"
        "})();\n"
    )
    js_content = js_prefix + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + js_suffix
    audio_root.mkdir(parents=True, exist_ok=True)
    out_path = audio_root / "manifest.js"
    if out_path.is_file():
        try:
            existing_text = out_path.read_text(encoding="utf-8")
            old_cmp = _extract_manifest_payload_for_compare(existing_text, js_prefix, js_suffix)
            new_cmp = {k: v for k, v in payload.items() if k != "generatedAt"}
            if old_cmp is not None and old_cmp == new_cmp:
                return counts
        except OSError:
            pass
    tmp_path = audio_root / "manifest.js.tmp"
    with tmp_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(js_content)
    os.replace(str(tmp_path), str(out_path))
    return counts


async def synthesize_accent(
    audio_root: Path,
    accent: str,
    voice: str,
    entries: list[tuple[str, str, str]],
    concurrency: int,
    proxy: str | None,
    all_accent_voices: dict[str, str],
    flush_every: int = 250,
) -> tuple[int, int, int]:
    import edge_tts

    acc_dir = audio_root / accent
    acc_dir.mkdir(parents=True, exist_ok=True)

    pending: list[tuple[str, str, Path]] = []
    skipped = 0
    for h, spoken, _nk in entries:
        out_file = acc_dir / h[:2] / f"{h}.mp3"
        if out_file.is_file() and out_file.stat().st_size >= 512:
            skipped += 1
            continue
        pending.append((h, spoken, out_file))

    print(
        f"[{accent} / {voice}] total={len(entries)}, already_cached={skipped}, to_generate={len(pending)}",
        flush=True,
    )
    if not pending:
        write_manifest_js(audio_root, all_accent_voices)
        return len(entries), skipped, 0

    sem = asyncio.Semaphore(max(1, concurrency))
    stats = {"ok": 0, "fail": 0, "since_flush": 0}
    t_start = time.time()

    async def worker(h: str, spoken: str, out_file: Path) -> None:
        async with sem:
            out_file.parent.mkdir(parents=True, exist_ok=True)
            tmp_file = out_file.with_suffix(".mp3.tmp")
            last_err: Exception | None = None
            for attempt in range(4):
                try:
                    comm = edge_tts.Communicate(spoken, voice, proxy=proxy)
                    await comm.save(str(tmp_file))
                    if tmp_file.is_file() and tmp_file.stat().st_size >= 512:
                        os.replace(str(tmp_file), str(out_file))
                        stats["ok"] += 1
                        stats["since_flush"] += 1
                        if stats["since_flush"] >= flush_every:
                            stats["since_flush"] = 0
                            elapsed = max(0.1, time.time() - t_start)
                            rate = stats["ok"] / elapsed
                            rem = max(0, len(pending) - stats["ok"] - stats["fail"])
                            eta = rem / max(0.1, rate)
                            write_manifest_js(audio_root, all_accent_voices)
                            print(
                                f"  [{accent}] {skipped + stats['ok']}/{len(entries)} ready "
                                f"(+{stats['ok']}, fail={stats['fail']}, {rate:.1f} clips/s, ETA ~{eta/60:.1f}m)",
                                flush=True,
                            )
                        return
                except Exception as exc:
                    last_err = exc
                    try:
                        if tmp_file.is_file():
                            tmp_file.unlink()
                    except OSError:
                        pass
                    await asyncio.sleep(min(6.0, 0.8 * (2 ** attempt)))
            stats["fail"] += 1
            if stats["fail"] <= 10:
                print(f"  [WARN] Failed {accent} {h} ({spoken!r}): {last_err}", flush=True)

    await asyncio.gather(*(worker(h, sp, fp) for h, sp, fp in pending))
    counts = write_manifest_js(audio_root, all_accent_voices)
    elapsed = max(0.1, time.time() - t_start)
    print(
        f"[{accent}] DONE in {elapsed:.1f}s: generated={stats['ok']}, cached={skipped}, "
        f"failed={stats['fail']}, manifest_count={counts.get(accent, 0)}",
        flush=True,
    )
    return stats["ok"] + skipped, skipped, stats["fail"]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build auto-mounted offline neural audio pack for IELTS Folio")
    parser.add_argument("--profile", default="personal", choices=("personal", "demo"))
    parser.add_argument("--accents", default="en-GB", help="Comma-separated accents, e.g. en-GB or en-GB,en-US")
    parser.add_argument("--tiers", default="", help="Optional comma-separated subset: T1,SPEAKING_SCRIPTS,T2,T3,OTHER")
    parser.add_argument("--concurrency", type=int, default=32)
    parser.add_argument("--proxy", default="", help="Optional HTTP/HTTPS proxy (auto-detects system proxy if omitted)")
    parser.add_argument("--manifest-only", action="store_true", help="Only rebuild manifest.js from existing MP3 files")
    args = parser.parse_args(argv)

    accents = [a.strip() for a in args.accents.split(",") if a.strip() in DEFAULT_VOICES]
    if not accents:
        print("[ERROR] No valid accents specified (supported: en-GB, en-US, en-AU)", file=sys.stderr)
        return 2

    audio_root = DIST_DIR / args.profile / "audio"
    all_voices = dict(DEFAULT_VOICES)

    if args.manifest_only:
        counts = write_manifest_js(audio_root, all_voices)
        print(f"[OK] Rebuilt {audio_root / 'manifest.js'}: {counts}")
        return 0

    tier_filter: set[str] | None = None
    if args.tiers.strip():
        tier_filter = {t.strip().upper() for t in args.tiers.split(",") if t.strip()}

    entries = collect_corpus_entries(args.profile, include_tiers=tier_filter)
    print(f"[INFO] Profile '{args.profile}': collected {len(entries)} unique speech entries (0 hash collisions)", flush=True)

    proxy = args.proxy.strip() or None
    if not proxy:
        px = urllib.request.getproxies()
        proxy = px.get("https") or px.get("http") or None
    if proxy:
        print(f"[INFO] Using proxy: {proxy}", flush=True)

    async def _run_all() -> int:
        total_fail = 0
        for acc in accents:
            _, _, fail = await synthesize_accent(
                audio_root=audio_root,
                accent=acc,
                voice=DEFAULT_VOICES[acc],
                entries=entries,
                concurrency=args.concurrency,
                proxy=proxy,
                all_accent_voices=all_voices,
            )
            total_fail += fail
        return total_fail

    fails = asyncio.run(_run_all())
    return 0 if fails == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
