#!/usr/bin/env python3
"""Losslessly merge exported IELTS Folio V3 browser JSON/HTML state back into data/<profile>/.

Pure Python 3 standard library only (zero third-party dependencies).

Supports:
    - V3 compact tuple SRS (`[level, dueDayEpoch, streak, wrong, typos?, customMeaning?, updatedEpochSec?, pronWeakCount?, dueShiftSec?]`)
      AND legacy object SRS (backward-compatible lossless merge).
    - Minimal bounded V3 history: permanent `dailyLog` (`examDone`/`vocabDone`/`byMod`),
      `noteMemory` (`bestScore`, latest 1 `lastAttempt`, `highlights`, `examinerFeedback`),
      `kbMemory`, `studyPlan`, `uiMemory` (merging per-note `activeDrafts` & `partLastStudied`).
    - Transparent expansion of `v3-tuple` custom packs (`PK-*-CUSTOM`) when syncing from an exported HTML file.
    - Refuses `--profile demo` unless `--allow-demo` is explicitly passed.
    - Validates the merged profile via `scripts/validate.py` before touching disk.

Usage:
    python scripts/sync_state.py --from backup.json --profile personal
    python scripts/sync_state.py --from backup.json --profile personal --dry-run
    python scripts/sync_state.py --from backup.json --profile personal --build
    python scripts/sync_state.py --from ielts-folio-2026-12-16.html --profile personal --meta-only --build
"""

from __future__ import annotations

import argparse
import copy
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

if __package__:
    from . import build as build_mod
    from . import validate as validate_mod
else:
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    import build as build_mod
    import validate as validate_mod

DATA_STORE_RE = re.compile(
    r'<script[^>]*\bid=["\']ielts-data-store["\'][^>]*>(.*?)</script>',
    re.IGNORECASE | re.DOTALL,
)
_RICH_SYNTAX_RE = re.compile(r"(==|~~|\*\*|`)")
_ISO_FRAC_RE = re.compile(r"\.(\d+)(?=[+-]\d{2}:?\d{2}|Z|z|$)")
_MEANINGFUL_META_KEYS = (
    "srs",
    "dailyLog",
    "studyPlan",
    "mockHistory",
    "noteMemory",
    "kbMemory",
    "masteredIds",
)
SYNCED_UI_MEMORY_KEYS: frozenset[str] = frozenset(
    {
        "dictHistory",
        "dictHistoryUpdatedAt",
        "partLastStudied",
        "srsTodayTrack",
        "activeDrafts",
        "skipReadyLobby",
        "speakingOralLog",
        "speakingEchoAutoStop",
        "speakingEchoAutoAb",
        "speakingEchoAutoPlay",
        "clearedClinicKeys",
        "dismissedRecoverySig",
        "dismissedAdviceSig",
        "sprintT1DismissedExamDate",
    }
)
_SYNCED_BOOL_UI_MEMORY_KEYS: tuple[str, ...] = (
    "skipReadyLobby",
    "speakingEchoAutoStop",
    "speakingEchoAutoAb",
    "speakingEchoAutoPlay",
)
_SYNCED_STR_UI_MEMORY_KEYS: tuple[str, ...] = (
    "dismissedRecoverySig",
    "dismissedAdviceSig",
    "sprintT1DismissedExamDate",
)
_MODULE_CUSTOM_PACK_CACHE: dict[str, tuple[int, int, list[tuple[str, tuple[str, ...]]]]] = {}
_MODULE_SNAPSHOT_CACHE: dict[str, tuple[int, int, dict[str, Any]]] = {}
_MODULE_CONTENT_CACHE: dict[str, tuple[int, int, tuple[list[dict[str, Any]], list[dict[str, Any]]]]] = {}
_META_JSON_CACHE: dict[str, tuple[int, int, dict[str, Any], bytes]] = {}
_HTML_STATS_CACHE: dict[tuple[str, int, int], dict[str, Any]] = {}


def _cache_path_key(path: Path) -> str:
    return os.path.normcase(os.path.abspath(str(path)))


def _invalidate_file_caches(path: Path) -> None:
    keys = {_cache_path_key(path)}
    try:
        keys.add(str(path.resolve()))
    except OSError:
        pass
    for k in keys:
        _META_JSON_CACHE.pop(k, None)
        _MODULE_SNAPSHOT_CACHE.pop(k, None)
        _MODULE_CONTENT_CACHE.pop(k, None)
        _MODULE_CUSTOM_PACK_CACHE.pop(k, None)


class SyncValidationError(ValueError):
    """Raised when incoming sync content fails schema/validator checks before touching disk."""

    def __init__(self, errors: list[str]) -> None:
        self.errors = list(errors)
        super().__init__("; ".join(self.errors[:5]) if self.errors else "Sync payload validation failed")


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _ts_str(obj: Any, *keys: str) -> str:
    if not isinstance(obj, dict):
        return ""
    for k in keys:
        val = obj.get(k)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def _iso_date_to_day_epoch(iso_str: str) -> int:
    if not iso_str:
        return 0
    try:
        dt = datetime.strptime(iso_str[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return int(dt.timestamp() // 86400)
    except ValueError:
        return 0


def _iso_to_epoch_float(val: Any) -> float:
    if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
        return float(val)
    if not isinstance(val, str) or not val.strip():
        return 0.0
    s = val.strip()
    try:
        if len(s) == 10:
            dt = datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            return float(dt.timestamp())
        if s.endswith(("Z", "z")):
            s = s[:-1] + "+00:00"
        # Python 3.10 fromisoformat accepts 0, 3, or 6 fractional digits; normalize any length to 6.
        m = _ISO_FRAC_RE.search(s)
        if m:
            frac = (m.group(1)[:6]).ljust(6, "0")
            s = s[: m.start()] + "." + frac + s[m.end() :]
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return float(dt.timestamp())
    except ValueError:
        return 0.0


def _iso_to_epoch_sec(val: Any) -> int:
    return int(_iso_to_epoch_float(val))


def _valid_iso_ts(val: Any) -> str:
    if not isinstance(val, str):
        return ""
    s = val.strip()
    if not s:
        return ""
    return s if _iso_to_epoch_float(s) > 0.0 else ""


def _max_iso_ts(*values: Any) -> str:
    best = ""
    best_ep = 0.0
    for val in values:
        s = _valid_iso_ts(val)
        if not s:
            continue
        ep = _iso_to_epoch_float(s)
        if not best or (ep, s) > (best_ep, best):
            best = s
            best_ep = ep
    return best


def _iso_compare(a: Any, b: Any) -> int:
    sa = _valid_iso_ts(a)
    sb = _valid_iso_ts(b)
    if not sa and not sb:
        return 0
    if sa and not sb:
        return 1
    if not sa and sb:
        return -1
    ka = (_iso_to_epoch_float(sa), sa)
    kb = (_iso_to_epoch_float(sb), sb)
    if ka > kb:
        return 1
    if ka < kb:
        return -1
    return 0


def _next_monotonic_iso(*prev_values: Any, now_iso: str | None = None) -> str:
    """Return a UTC ISO-8601 timestamp strictly greater than every valid timestamp in `prev_values`."""
    prev_max_sec = 0
    for val in prev_values:
        ep = _iso_to_epoch_float(val)
        if ep > 0.0:
            sec = int(ep)
            if sec > prev_max_sec:
                prev_max_sec = sec
    ref_now = _valid_iso_ts(now_iso) or _utc_now_iso()
    now_sec = int(_iso_to_epoch_float(ref_now))
    next_sec = max(now_sec, prev_max_sec + 1) if prev_max_sec > 0 else now_sec
    return datetime.fromtimestamp(next_sec, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load_backup_payload(path: Path) -> tuple[dict[str, Any] | None, str | None]:
    if not path.is_file():
        return None, f"Backup file not found: {path}"
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        return None, f"Failed to read {path}: {exc}"

    if path.suffix.lower() in (".html", ".htm") or "<script" in raw[:4000].lower():
        match = DATA_STORE_RE.search(raw)
        if not match:
            return None, f"Could not find <script id='ielts-data-store'> inside {path}"
        json_text = match.group(1).strip()
    else:
        json_text = raw.strip()

    try:
        parsed = json.loads(json_text)
    except json.JSONDecodeError as exc:
        return None, f"Invalid JSON in {path} (line {exc.lineno}, col {exc.colno}): {exc.msg}"

    if not isinstance(parsed, dict):
        return None, f"Backup payload in {path} must be a JSON object"

    # Transparently inflate V22 raw-deflate + safe-Base85 wrapped payloads `{"__z85": "..."}`
    if set(parsed.keys()) == {"__z85"} and isinstance(parsed.get("__z85"), str):
        try:
            inflated = build_mod.decompress_z85_text(parsed["__z85"])
            parsed = json.loads(inflated)
        except Exception as exc:
            return None, f"Failed to decode __z85 payload in {path}: {exc}"
        if not isinstance(parsed, dict):
            return None, f"Decoded __z85 payload in {path} must be a JSON object"

    # Restore any build-elided speakingCard.shadowScripts[].stances[].text from marked
    build_mod.hydrate_shadow_scripts_in_payload(parsed)
    return parsed, None


# =============================================================================
# Lossless V3 Compact Tuple + Legacy Object SRS Merger
# =============================================================================


def _safe_nonneg_int(val: Any, default: int = 0) -> int:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        try:
            iv = int(val)
            return iv if iv >= 0 else default
        except (ValueError, OverflowError):
            return default
    return default


def _day_epoch_to_iso(day_ep: int) -> str:
    if not isinstance(day_ep, int) or isinstance(day_ep, bool) or day_ep <= 0:
        return ""
    try:
        dt = datetime.fromtimestamp(day_ep * 86400, tz=timezone.utc)
        return dt.strftime("%Y-%m-%d")
    except (ValueError, OSError, OverflowError):
        return ""


def _unpack_srs_entry(val: Any) -> dict[str, Any] | None:
    """Normalize either a V3 compact tuple (4..9 elements) or legacy object SRS entry into a common dict."""
    if isinstance(val, list) and len(val) >= 4:
        level = _safe_nonneg_int(val[0], 1)
        due_day = _safe_nonneg_int(val[1], 0)
        streak = _safe_nonneg_int(val[2], 0)
        wrong = _safe_nonneg_int(val[3], 0)
        typos: list[str] = []
        if len(val) >= 5 and isinstance(val[4], list):
            typos = [str(t).strip() for t in val[4] if isinstance(t, str) and t.strip()]
        meaning = str(val[5]) if len(val) >= 6 and isinstance(val[5], str) else ""
        upd_sec = _iso_to_epoch_sec(val[6]) if len(val) >= 7 else 0
        pron_weak = _safe_nonneg_int(val[7], 0) if len(val) >= 8 else 0
        due_shift_sec = _safe_nonneg_int(val[8], 0) if len(val) >= 9 else 0
        return {
            "is_tuple": True,
            "level": max(1, min(6, level)),
            "due_day": max(0, due_day),
            "streak": max(0, streak),
            "wrong": max(0, wrong),
            "typos": typos[:3],
            "m": meaning,
            "upd_sec": upd_sec,
            "pronWeakCount": pron_weak,
            "dueShiftSec": due_shift_sec,
            "raw": val,
        }
    if isinstance(val, dict):
        level = _safe_nonneg_int(val.get("level"), 1)
        due_day = _iso_date_to_day_epoch(str(val.get("due") or ""))
        streak = _safe_nonneg_int(val.get("streak"), 0)
        wrong = _safe_nonneg_int(val.get("wrong"), 0)
        typos = [
            str(t).strip()
            for t in (val.get("recentTypos") or [])
            if isinstance(t, str) and t.strip()
        ]
        meaning = str(val.get("m") or "")
        upd_sec = _iso_to_epoch_sec(val.get("updatedAt") or val.get("updated") or "")
        pron_weak = _safe_nonneg_int(val.get("pronWeakCount"), 0)
        due_shift_sec = _safe_nonneg_int(val.get("dueShiftSec"), 0)
        return {
            "is_tuple": False,
            "level": max(1, min(6, level)),
            "due_day": max(0, due_day),
            "streak": max(0, streak),
            "wrong": max(0, wrong),
            "typos": typos[:3],
            "m": meaning,
            "upd_sec": upd_sec,
            "pronWeakCount": pron_weak,
            "dueShiftSec": due_shift_sec,
            "raw": val,
        }
    return None


def _pack_srs_tuple(
    level: int,
    due_day: int,
    streak: int,
    wrong: int,
    typos: list[str],
    meaning: str,
    upd_sec: int,
    pron_weak_count: int = 0,
    due_shift_sec: int = 0,
) -> list[Any]:
    """Encode an SRS record into compact V3 tuple `[level, dueDayEpoch, streak, wrong, typos?, m?, updSec?, pronWeakCount?, dueShiftSec?]`."""
    pw = _safe_nonneg_int(pron_weak_count, 0)
    ds = _safe_nonneg_int(due_shift_sec, 0)
    row: list[Any] = [
        max(1, min(6, _safe_nonneg_int(level, 1))),
        max(0, _safe_nonneg_int(due_day, 0)),
        max(0, _safe_nonneg_int(streak, 0)),
        max(0, _safe_nonneg_int(wrong, 0)),
        typos[:3] if typos else None,
        meaning if meaning else None,
        int(upd_sec) if isinstance(upd_sec, (int, float)) and not isinstance(upd_sec, bool) and upd_sec > 0 else None,
        pw if pw > 0 else None,
        ds if ds > 0 else None,
    ]
    while len(row) > 4 and row[-1] is None:
        row.pop()
    return row


_pack_srs_entry = _pack_srs_tuple


def _merge_srs(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool = True,
) -> dict[str, Any]:
    """Merge V3 compact tuple SRS and/or legacy object SRS losslessly (incl. slot-7 pronWeakCount & slot-8 dueShiftSec)."""
    merged = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    if not isinstance(incoming, dict):
        return merged

    for key, inc_raw in incoming.items():
        inc = _unpack_srs_entry(inc_raw)
        if inc is None:
            continue
        cur_raw = merged.get(key)
        cur = _unpack_srs_entry(cur_raw) if cur_raw is not None else None
        if cur is None:
            if inc["is_tuple"]:
                merged[key] = _pack_srs_tuple(
                    level=inc["level"],
                    due_day=inc["due_day"],
                    streak=inc["streak"],
                    wrong=inc["wrong"],
                    typos=inc["typos"],
                    meaning=inc["m"],
                    upd_sec=inc["upd_sec"],
                    pron_weak_count=inc["pronWeakCount"],
                    due_shift_sec=inc["dueShiftSec"],
                )
            else:
                out_new = copy.deepcopy(inc_raw)
                if inc["pronWeakCount"] > 0:
                    out_new["pronWeakCount"] = inc["pronWeakCount"]
                else:
                    out_new.pop("pronWeakCount", None)
                if inc["dueShiftSec"] > 0:
                    out_new["dueShiftSec"] = inc["dueShiftSec"]
                else:
                    out_new.pop("dueShiftSec", None)
                merged[key] = out_new
            continue

        # Decide study-state winner by explicit study timestamp (upd_sec) when available, otherwise global state timestamp
        if inc["upd_sec"] != cur["upd_sec"]:
            inc_wins = inc["upd_sec"] > cur["upd_sec"]
        elif inc["due_day"] != cur["due_day"] and not (inc["upd_sec"] or cur["upd_sec"]):
            inc_wins = inc_is_newer
        else:
            inc_wins = inc_is_newer

        winner = inc if inc_wins else cur
        loser = cur if inc_wins else inc

        # V26.7 Track A: NEVER let a losing older study state overwrite a winning newer study state's due
        # via a newer dueShiftSec! Only arbitrate due via max(upd_sec, dueShiftSec) within the SAME study generation.
        if inc["upd_sec"] != cur["upd_sec"]:
            due_winner = winner
        else:
            inc_due_eff = max(inc["upd_sec"], inc["dueShiftSec"])
            cur_due_eff = max(cur["upd_sec"], cur["dueShiftSec"])
            if inc_due_eff != cur_due_eff:
                due_winner = inc if inc_due_eff > cur_due_eff else cur
            else:
                due_winner = winner
        final_due_day = due_winner["due_day"]
        final_due_shift = (
            due_winner["dueShiftSec"]
            if due_winner["dueShiftSec"] > 0 and due_winner["dueShiftSec"] >= due_winner["upd_sec"]
            else 0
        )

        typos: list[str] = []
        for src_typos in (winner["typos"], loser["typos"]):
            for t in src_typos:
                if t and t not in typos:
                    typos.append(t)
        typos = typos[:3]
        wrong = max(cur["wrong"], inc["wrong"])
        # V26.6 Clinic Graduation Sync: strictly newer study upd_sec wins for pronWeakCount (allows reset to 0);
        # keep monotonic max() ONLY when study timestamps tie.
        if inc["upd_sec"] != cur["upd_sec"]:
            pron_weak = winner["pronWeakCount"]
        else:
            pron_weak = max(cur["pronWeakCount"], inc["pronWeakCount"])
        meaning = winner["m"] or loser["m"]
        upd_sec = max(cur["upd_sec"], inc["upd_sec"])

        if inc["is_tuple"] or cur["is_tuple"]:
            merged[key] = _pack_srs_tuple(
                level=winner["level"],
                due_day=final_due_day,
                streak=winner["streak"],
                wrong=wrong,
                typos=typos,
                meaning=meaning,
                upd_sec=upd_sec,
                pron_weak_count=pron_weak,
                due_shift_sec=final_due_shift,
            )
        else:
            out_dict = copy.deepcopy(winner["raw"])
            out_dict["wrong"] = wrong
            if due_winner is not winner:
                due_iso = (
                    due_winner["raw"].get("due")
                    if isinstance(due_winner["raw"], dict) and isinstance(due_winner["raw"].get("due"), str) and due_winner["raw"].get("due")
                    else _day_epoch_to_iso(final_due_day)
                )
                if due_iso:
                    out_dict["due"] = due_iso
            if pron_weak > 0:
                out_dict["pronWeakCount"] = pron_weak
            else:
                out_dict.pop("pronWeakCount", None)
            if final_due_shift > 0:
                out_dict["dueShiftSec"] = final_due_shift
            else:
                out_dict.pop("dueShiftSec", None)
            if typos:
                out_dict["recentTypos"] = typos
            if meaning and not out_dict.get("m"):
                out_dict["m"] = meaning
            merged[key] = out_dict
    return merged


def _merge_daily_log(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool = True,
    srs_today_track: dict[str, Any] | None = None,
) -> dict[str, Any]:
    def _clean_mod_count_map(raw: Any) -> dict[str, int]:
        if not isinstance(raw, dict):
            return {}
        cleaned: dict[str, int] = {}
        for m, v in raw.items():
            if m not in validate_mod.MODULES:
                continue
            if isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 0:
                cleaned[m] = int(v)
        return cleaned

    def _clean_start_targets(raw: Any) -> dict[str, int]:
        return _clean_mod_count_map(raw)

    def _ensure_by_mod_consistency(day_obj: dict[str, Any]) -> None:
        bm_new = day_obj.get("byModNew") if isinstance(day_obj.get("byModNew"), dict) else {}
        bm_rev = day_obj.get("byModReview") if isinstance(day_obj.get("byModReview"), dict) else {}
        bm_ahead = day_obj.get("byModAheadReview") if isinstance(day_obj.get("byModAheadReview"), dict) else {}
        if not (bm_new or bm_rev or bm_ahead):
            return
        bm_tot = dict(day_obj.get("byMod")) if isinstance(day_obj.get("byMod"), dict) else {}
        for m in set(bm_tot.keys()) | set(bm_new.keys()) | set(bm_rev.keys()) | set(bm_ahead.keys()):
            if m not in validate_mod.MODULES:
                continue
            nv = bm_new.get(m)
            rv = bm_rev.get(m)
            av = bm_ahead.get(m)
            tv = bm_tot.get(m)
            n_int = int(nv) if isinstance(nv, (int, float)) and not isinstance(nv, bool) and nv >= 0 else 0
            r_int = int(rv) if isinstance(rv, (int, float)) and not isinstance(rv, bool) and rv >= 0 else 0
            a_int = int(av) if isinstance(av, (int, float)) and not isinstance(av, bool) and av >= 0 else 0
            t_int = int(tv) if isinstance(tv, (int, float)) and not isinstance(tv, bool) and tv >= 0 else 0
            lifted = max(t_int, n_int + r_int + a_int)
            if lifted > 0 or m in bm_tot:
                bm_tot[m] = lifted
        if bm_tot:
            day_obj["byMod"] = bm_tot

    merged = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    if isinstance(incoming, dict):
        for day, inc in incoming.items():
            if not isinstance(inc, dict):
                continue
            cur = merged.get(day)
            if not isinstance(cur, dict):
                new_day = copy.deepcopy(inc)
                if "byModAheadReview" in new_day:
                    cleaned_ar = _clean_mod_count_map(new_day.get("byModAheadReview"))
                    if cleaned_ar:
                        new_day["byModAheadReview"] = cleaned_ar
                    else:
                        new_day.pop("byModAheadReview", None)
                if "startTargets" in new_day:
                    cleaned_st = _clean_start_targets(new_day.get("startTargets"))
                    if cleaned_st:
                        new_day["startTargets"] = cleaned_st
                    else:
                        new_day.pop("startTargets", None)
                inc_st_ts = _valid_iso_ts(new_day.get("startTargetsUpdatedAt"))
                if inc_st_ts:
                    new_day["startTargetsUpdatedAt"] = inc_st_ts
                elif "startTargetsUpdatedAt" in new_day:
                    new_day.pop("startTargetsUpdatedAt", None)
                _ensure_by_mod_consistency(new_day)
                merged[day] = new_day
                continue
            out = copy.deepcopy(cur)
            for num_k in (
                "done",
                "correct",
                "minutes",
                "examDone",
                "vocabDone",
                "notesReviewed",
                "examsCompleted",
            ):
                cv = cur.get(num_k)
                iv = inc.get(num_k)
                if isinstance(cv, (int, float)) and not isinstance(cv, bool) and isinstance(iv, (int, float)) and not isinstance(iv, bool):
                    out[num_k] = max(cv, iv)
                elif isinstance(iv, (int, float)) and not isinstance(iv, bool):
                    out[num_k] = iv
            for mod_map_k in (
                "byMod",
                "byModNew",
                "byModReview",
                "byModAheadReview",
                "byModExam",
                "byModNote",
                "byModOral",
                "byModOralWord",
                "byModOralSent",
            ):
                cur_bm = cur.get(mod_map_k) if isinstance(cur.get(mod_map_k), dict) else {}
                inc_bm = inc.get(mod_map_k) if isinstance(inc.get(mod_map_k), dict) else {}
                if cur_bm or inc_bm:
                    bm: dict[str, int] = {}
                    for m in set(cur_bm.keys()) | set(inc_bm.keys()):
                        if m not in validate_mod.MODULES:
                            continue
                        cv = cur_bm.get(m)
                        iv = inc_bm.get(m)
                        c_int = int(cv) if isinstance(cv, (int, float)) and not isinstance(cv, bool) and cv >= 0 else None
                        i_int = int(iv) if isinstance(iv, (int, float)) and not isinstance(iv, bool) and iv >= 0 else None
                        if c_int is None and i_int is None:
                            continue
                        bm[m] = max(c_int or 0, i_int or 0)
                    if bm:
                        out[mod_map_k] = bm
                    elif mod_map_k == "byModAheadReview":
                        out.pop(mod_map_k, None)
                elif mod_map_k == "byModAheadReview" and mod_map_k in out:
                    out.pop(mod_map_k, None)

            # V26.7 Track A: honor explicit startTargetsUpdatedAt so clearing startTargets on off/light
            # or refreshing targets after leave edits is NEVER reverted by stale server/client targets.
            cur_st_ts = _valid_iso_ts(cur.get("startTargetsUpdatedAt"))
            inc_st_ts = _valid_iso_ts(inc.get("startTargetsUpdatedAt"))
            if cur_st_ts or inc_st_ts:
                st_cmp = _iso_compare(inc_st_ts, cur_st_ts)
                if st_cmp > 0:
                    st_winner = inc
                    st_win_ts = inc_st_ts
                elif st_cmp < 0:
                    st_winner = cur
                    st_win_ts = cur_st_ts
                else:
                    st_winner = inc if inc_is_newer else cur
                    st_win_ts = inc_st_ts or cur_st_ts
                cleaned_st = _clean_start_targets(st_winner.get("startTargets"))
                if cleaned_st:
                    out["startTargets"] = cleaned_st
                else:
                    out.pop("startTargets", None)
                out["startTargetsUpdatedAt"] = st_win_ts
            else:
                cur_bm = _clean_start_targets(cur.get("startTargets"))
                inc_bm = _clean_start_targets(inc.get("startTargets"))
                if cur_bm or inc_bm:
                    pref = inc_bm if (inc_is_newer and inc_bm) else (cur_bm if (not inc_is_newer and cur_bm) else (inc_bm or cur_bm))
                    fallback = cur_bm if pref is inc_bm else inc_bm
                    bm_st: dict[str, int] = {}
                    for m in set(pref.keys()) | set(fallback.keys()):
                        if m in pref:
                            bm_st[m] = pref[m]
                        elif m in fallback:
                            bm_st[m] = fallback[m]
                    if bm_st:
                        out["startTargets"] = bm_st

            best_day_upd = _max_iso_ts(cur.get("updatedAt"), inc.get("updatedAt"))
            if best_day_upd:
                out["updatedAt"] = best_day_upd

            _ensure_by_mod_consistency(out)
            merged[day] = out

    # Allow merged srsTodayTrack unique credited counts (creditedNew ∪ creditedReview ∪ creditedAheadReview)
    # to lift same-day vocabDone / done floor across devices without losing existing counters.
    if isinstance(srs_today_track, dict):
        track_day = str(srs_today_track.get("date") or "").strip()
        if track_day:
            c_new = {
                str(x).strip()
                for x in (srs_today_track.get("creditedNew") or [])
                if isinstance(x, str) and x.strip()
            }
            c_rev = {
                str(x).strip()
                for x in (srs_today_track.get("creditedReview") or [])
                if isinstance(x, str) and x.strip()
            }
            c_ahead_rev = {
                str(x).strip()
                for x in (srs_today_track.get("creditedAheadReview") or [])
                if isinstance(x, str) and x.strip()
            }
            union_cnt = len(c_new | c_rev | c_ahead_rev)
            if union_cnt > 0:
                day_rec = merged.get(track_day)
                if not isinstance(day_rec, dict):
                    day_rec = {}
                    merged[track_day] = day_rec
                cur_vd = day_rec.get("vocabDone")
                cur_vd_num = cur_vd if isinstance(cur_vd, (int, float)) and not isinstance(cur_vd, bool) else 0
                if union_cnt > cur_vd_num:
                    day_rec["vocabDone"] = union_cnt
                cur_done = day_rec.get("done")
                cur_done_num = cur_done if isinstance(cur_done, (int, float)) and not isinstance(cur_done, bool) else 0
                if union_cnt > cur_done_num:
                    day_rec["done"] = union_cnt

    return merged


def _merge_examiner_feedback_obj(
    cur_fb: Any,
    inc_fb: Any,
    inc_is_newer: bool,
    *,
    same_slot: bool = True,
) -> Any:
    if not isinstance(inc_fb, dict):
        return copy.deepcopy(cur_fb)
    if not isinstance(cur_fb, dict):
        return copy.deepcopy(inc_fb)
    cur_ts = _ts_str(cur_fb, "importedAt", "updatedAt", "ts")
    inc_ts = _ts_str(inc_fb, "importedAt", "updatedAt", "ts")
    if cur_ts or inc_ts:
        cmp_res = _iso_compare(inc_ts, cur_ts)
        if cmp_res != 0:
            pick_inc = cmp_res > 0
        elif inc_ts != cur_ts:
            pick_inc = inc_ts >= cur_ts
        else:
            pick_inc = inc_is_newer
    else:
        pick_inc = inc_is_newer
    winner = copy.deepcopy(inc_fb) if pick_inc else copy.deepcopy(cur_fb)
    loser = cur_fb if pick_inc else inc_fb
    allow_copy = (
        same_slot
        or not winner.get("slotKey")
        or not loser.get("slotKey")
        or winner.get("slotKey") == loser.get("slotKey")
    )
    if allow_copy:
        if not winner.get("upgradedAnswer") and loser.get("upgradedAnswer"):
            winner["upgradedAnswer"] = loser["upgradedAnswer"]
        if not winner.get("verbatimTranscript") and loser.get("verbatimTranscript"):
            winner["verbatimTranscript"] = loser["verbatimTranscript"]
        if (
            (not isinstance(winner.get("questionBreakdown"), list) or not winner.get("questionBreakdown"))
            and isinstance(loser.get("questionBreakdown"), list)
            and loser.get("questionBreakdown")
        ):
            winner["questionBreakdown"] = copy.deepcopy(loser["questionBreakdown"])
        if (
            (not isinstance(winner.get("pronunciationFixes"), list) or not winner.get("pronunciationFixes"))
            and isinstance(loser.get("pronunciationFixes"), list)
            and loser.get("pronunciationFixes")
        ):
            winner["pronunciationFixes"] = copy.deepcopy(loser["pronunciationFixes"])
    return winner


def _merge_note_memory(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool = True,
) -> dict[str, Any]:
    """Merge V3 minimal bounded `noteMemory` preserving bestScore, latest attempt, highlights & examinerFeedback."""
    merged = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    if not isinstance(incoming, dict):
        return merged
    for key, inc in incoming.items():
        if not isinstance(inc, dict):
            continue
        cur = merged.get(key)
        if not isinstance(cur, dict):
            merged[key] = copy.deepcopy(inc)
            continue
        cur_ts = _ts_str(cur, "updatedAt", "lastReviewed", "updated")
        inc_ts = _ts_str(inc, "updatedAt", "lastReviewed", "updated")
        use_inc = (inc_ts >= cur_ts) if (cur_ts or inc_ts) else inc_is_newer
        winner = copy.deepcopy(inc) if use_inc else copy.deepcopy(cur)
        loser = cur if use_inc else inc

        # Preserve highest bestScore
        cs, is_ = cur.get("bestScore"), inc.get("bestScore")
        if isinstance(cs, (int, float)) and not isinstance(cs, bool) and isinstance(is_, (int, float)) and not isinstance(is_, bool):
            winner["bestScore"] = max(cs, is_)
        elif winner.get("bestScore") is None and loser.get("bestScore") is not None:
            winner["bestScore"] = loser["bestScore"]

        # Preserve highest bestWordCount
        cwc, iwc = cur.get("bestWordCount"), inc.get("bestWordCount")
        if isinstance(cwc, (int, float)) and not isinstance(cwc, bool) and isinstance(iwc, (int, float)) and not isinstance(iwc, bool):
            winner["bestWordCount"] = max(cwc, iwc)
        elif winner.get("bestWordCount") is None and loser.get("bestWordCount") is not None:
            winner["bestWordCount"] = loser["bestWordCount"]

        # Preserve max reviewCount
        cr, ir = cur.get("reviewCount"), inc.get("reviewCount")
        if isinstance(cr, int) and isinstance(ir, int):
            winner["reviewCount"] = max(cr, ir)
        elif winner.get("reviewCount") is None and loser.get("reviewCount") is not None:
            winner["reviewCount"] = loser["reviewCount"]

        # Authoritative highlight replacement by highlightsUpdatedAt (fallback updatedAt)
        def _clean_hl_list(raw_list: list[Any]) -> list[dict[str, Any]]:
            hl_seen: set[tuple[Any, Any, Any]] = set()
            hl_out: list[dict[str, Any]] = []
            for h in raw_list:
                if not isinstance(h, dict):
                    continue
                sig = (h.get("start"), h.get("end"), h.get("text"))
                if sig not in hl_seen:
                    hl_seen.add(sig)
                    hl_out.append(copy.deepcopy(h))
            return hl_out

        cur_hl_explicit = _ts_str(cur, "highlightsUpdatedAt")
        inc_hl_explicit = _ts_str(inc, "highlightsUpdatedAt")
        cur_hl_str = cur_hl_explicit or _ts_str(cur, "updatedAt", "lastReviewed", "updated")
        inc_hl_str = inc_hl_explicit or _ts_str(inc, "updatedAt", "lastReviewed", "updated")
        cur_hl_sec = _iso_to_epoch_sec(cur_hl_str)
        inc_hl_sec = _iso_to_epoch_sec(inc_hl_str)
        if cur_hl_sec != inc_hl_sec:
            hl_use_inc = inc_hl_sec > cur_hl_sec
        elif cur_hl_str != inc_hl_str:
            hl_use_inc = inc_hl_str > cur_hl_str
        elif bool(inc_hl_explicit) != bool(cur_hl_explicit):
            hl_use_inc = bool(inc_hl_explicit)
        else:
            hl_use_inc = inc_is_newer

        hl_newer = inc if hl_use_inc else cur
        hl_older = cur if hl_use_inc else inc
        if "highlights" in hl_newer and isinstance(hl_newer.get("highlights"), list):
            winner["highlights"] = _clean_hl_list(hl_newer["highlights"])
            hl_ts = _ts_str(hl_newer, "highlightsUpdatedAt")
            if hl_ts:
                winner["highlightsUpdatedAt"] = hl_ts
            else:
                winner.pop("highlightsUpdatedAt", None)
        elif "highlights" in hl_older and isinstance(hl_older.get("highlights"), list):
            winner["highlights"] = _clean_hl_list(hl_older["highlights"])
            hl_ts = _ts_str(hl_older, "highlightsUpdatedAt")
            if hl_ts:
                winner["highlightsUpdatedAt"] = hl_ts
        else:
            winner.pop("highlights", None)

        # Timestamp-safe merge of third-party examinerFeedback
        if cur.get("examinerFeedback") or inc.get("examinerFeedback"):
            winner["examinerFeedback"] = _merge_examiner_feedback_obj(
                cur.get("examinerFeedback"), inc.get("examinerFeedback"), use_inc, same_slot=False
            )

        # Lossless per-slot merge for examinerFeedbackBySlot (#Q1/#Q2/#Q3/#ALL merged individually)
        cur_by_slot_raw = cur.get("examinerFeedbackBySlot") if isinstance(cur.get("examinerFeedbackBySlot"), dict) else None
        inc_by_slot_raw = inc.get("examinerFeedbackBySlot") if isinstance(inc.get("examinerFeedbackBySlot"), dict) else None
        if cur_by_slot_raw is not None or inc_by_slot_raw is not None:
            cur_slots: dict[str, dict[str, Any]] = {}
            inc_slots: dict[str, dict[str, Any]] = {}
            if cur_by_slot_raw:
                for sk, sv in cur_by_slot_raw.items():
                    if isinstance(sk, str) and sk.strip() and isinstance(sv, dict):
                        cur_slots[sk.strip()] = sv
            elif isinstance(cur.get("examinerFeedback"), dict):
                leg_sk = str(cur["examinerFeedback"].get("slotKey") or "").strip()
                if leg_sk:
                    cur_slots[leg_sk] = cur["examinerFeedback"]
            if inc_by_slot_raw:
                for sk, sv in inc_by_slot_raw.items():
                    if isinstance(sk, str) and sk.strip() and isinstance(sv, dict):
                        inc_slots[sk.strip()] = sv
            elif isinstance(inc.get("examinerFeedback"), dict):
                leg_sk = str(inc["examinerFeedback"].get("slotKey") or "").strip()
                if leg_sk:
                    inc_slots[leg_sk] = inc["examinerFeedback"]

            merged_slots: dict[str, Any] = {}
            for sk in sorted(set(cur_slots.keys()) | set(inc_slots.keys())):
                c_fb = cur_slots.get(sk)
                i_fb = inc_slots.get(sk)
                if c_fb is not None and i_fb is not None:
                    merged_slots[sk] = _merge_examiner_feedback_obj(c_fb, i_fb, use_inc, same_slot=True)
                elif i_fb is not None:
                    merged_slots[sk] = copy.deepcopy(i_fb)
                elif c_fb is not None:
                    merged_slots[sk] = copy.deepcopy(c_fb)
            if merged_slots:
                winner["examinerFeedbackBySlot"] = merged_slots
            else:
                winner.pop("examinerFeedbackBySlot", None)

        # Keep latest 1 lastAttempt by timestamp, losslessly preserving transcript/localDiag/questionAttempts
        # while honoring clearedSlots (dict {slotKey: ISO ts} or legacy list) to prevent stale resurrection.
        def _extract_cleared_slots(att: dict[str, Any], fallback_ts: str) -> tuple[dict[str, str], bool]:
            raw_cs = att.get("clearedSlots")
            if isinstance(raw_cs, dict):
                out_cs: dict[str, str] = {}
                for k_cs, v_cs in raw_cs.items():
                    if not isinstance(k_cs, str) or not k_cs.strip():
                        continue
                    ts_val = _valid_iso_ts(v_cs) or (str(v_cs).strip() if isinstance(v_cs, str) and v_cs.strip() else fallback_ts)
                    out_cs[k_cs.strip()] = ts_val
                return out_cs, True
            if isinstance(raw_cs, list):
                out_cs = {}
                for item in raw_cs:
                    if isinstance(item, str) and item.strip():
                        out_cs[item.strip()] = fallback_ts
                return out_cs, False
            return {}, False

        def _cleared_ts_for_slot(cleared_map: dict[str, str], slot_key: str) -> str | None:
            if slot_key in cleared_map:
                return cleared_map[slot_key]
            suffix = f"#{slot_key}"
            best: str | None = None
            for ck, cts in cleared_map.items():
                if ck.endswith(suffix) or slot_key.endswith(f"#{ck}"):
                    if best is None or _iso_compare(cts, best) > 0:
                        best = cts
            return best

        cur_att = cur.get("lastAttempt") if isinstance(cur.get("lastAttempt"), dict) else None
        inc_att = inc.get("lastAttempt") if isinstance(inc.get("lastAttempt"), dict) else None
        if cur_att or inc_att:
            if not cur_att:
                winner["lastAttempt"] = copy.deepcopy(inc_att)
            elif not inc_att:
                winner["lastAttempt"] = copy.deepcopy(cur_att)
            else:
                cur_att_ts = _ts_str(cur_att, "ts", "date") or cur_ts
                inc_att_ts = _ts_str(inc_att, "ts", "date") or inc_ts
                if cur_att_ts or inc_att_ts:
                    att_cmp = _iso_compare(inc_att_ts, cur_att_ts)
                    if att_cmp != 0:
                        att_pick_inc = att_cmp > 0
                    elif inc_att_ts != cur_att_ts:
                        att_pick_inc = inc_att_ts >= cur_att_ts
                    else:
                        att_pick_inc = use_inc
                else:
                    att_pick_inc = use_inc
                att_win = copy.deepcopy(inc_att if att_pick_inc else cur_att)
                att_lose = cur_att if att_pick_inc else inc_att
                if not att_win.get("transcript") and att_lose.get("transcript"):
                    att_win["transcript"] = att_lose["transcript"]
                if not att_win.get("localDiag") and att_lose.get("localDiag"):
                    att_win["localDiag"] = copy.deepcopy(att_lose["localDiag"])

                cur_cs_map, cur_cs_is_dict = _extract_cleared_slots(cur_att, cur_att_ts)
                inc_cs_map, inc_cs_is_dict = _extract_cleared_slots(inc_att, inc_att_ts)
                merged_cs_map: dict[str, str] = {}
                for sk in set(cur_cs_map.keys()) | set(inc_cs_map.keys()):
                    c_ts_v = cur_cs_map.get(sk, "")
                    i_ts_v = inc_cs_map.get(sk, "")
                    best_ts = _max_iso_ts(c_ts_v, i_ts_v) or max(c_ts_v, i_ts_v)
                    merged_cs_map[sk] = best_ts

                cur_qa = cur_att.get("questionAttempts") if isinstance(cur_att.get("questionAttempts"), dict) else {}
                inc_qa = inc_att.get("questionAttempts") if isinstance(inc_att.get("questionAttempts"), dict) else {}
                if cur_qa or inc_qa:
                    merged_qa: dict[str, Any] = {}
                    for sk in set(cur_qa.keys()) | set(inc_qa.keys()):
                        c_q = cur_qa.get(sk)
                        i_q = inc_qa.get(sk)
                        c_qts = (_ts_str(c_q, "ts", "updatedAt", "date") if isinstance(c_q, dict) else "") or cur_att_ts
                        i_qts = (_ts_str(i_q, "ts", "updatedAt", "date") if isinstance(i_q, dict) else "") or inc_att_ts
                        if c_q is not None and i_q is not None:
                            q_cmp = _iso_compare(i_qts, c_qts)
                            if q_cmp != 0:
                                pick_i = q_cmp > 0
                            elif i_qts != c_qts:
                                pick_i = i_qts > c_qts
                            else:
                                pick_i = att_pick_inc
                            chosen_q = i_q if pick_i else c_q
                            chosen_qts = i_qts if pick_i else c_qts
                        elif i_q is not None:
                            chosen_q = i_q
                            chosen_qts = i_qts
                        else:
                            chosen_q = c_q
                            chosen_qts = c_qts

                        clr_ts = _cleared_ts_for_slot(merged_cs_map, sk)
                        if clr_ts is not None:
                            if not chosen_qts:
                                continue
                            clr_cmp = _iso_compare(clr_ts, chosen_qts)
                            if clr_cmp > 0 or (clr_cmp == 0 and clr_ts >= chosen_qts):
                                continue
                        merged_qa[sk] = copy.deepcopy(chosen_q)
                    att_win["questionAttempts"] = merged_qa

                if merged_cs_map:
                    if cur_cs_is_dict or inc_cs_is_dict:
                        att_win["clearedSlots"] = merged_cs_map
                    else:
                        remaining_list = [
                            sk for sk in sorted(merged_cs_map.keys())
                            if sk not in (att_win.get("questionAttempts") or {})
                        ]
                        if remaining_list:
                            att_win["clearedSlots"] = remaining_list
                        else:
                            att_win.pop("clearedSlots", None)
                winner["lastAttempt"] = att_win

        merged[key] = winner
    return merged


def _merge_timestamped_map(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool = True,
) -> dict[str, Any]:
    merged = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    if not isinstance(incoming, dict):
        return merged
    for key, inc in incoming.items():
        if not isinstance(inc, dict):
            continue
        cur = merged.get(key)
        if not isinstance(cur, dict):
            merged[key] = copy.deepcopy(inc)
            continue
        cur_ts = _ts_str(cur, "updatedAt", "lastReviewed", "updated")
        inc_ts = _ts_str(inc, "updatedAt", "lastReviewed", "updated")
        use_inc = (inc_ts >= cur_ts) if (cur_ts or inc_ts) else inc_is_newer
        winner = copy.deepcopy(inc) if use_inc else copy.deepcopy(cur)
        loser = cur if use_inc else inc
        if isinstance(cur.get("reviewedCount"), int) and isinstance(inc.get("reviewedCount"), int):
            winner["reviewedCount"] = max(cur["reviewedCount"], inc["reviewedCount"])
        elif winner.get("reviewedCount") is None and loser.get("reviewedCount") is not None:
            winner["reviewedCount"] = loser["reviewedCount"]
        merged[key] = winner
    return merged


def _merge_study_plan(
    existing: Any,
    incoming: Any,
    inc_is_newer: bool,
    *,
    delta: bool = False,
) -> dict[str, Any]:
    """Losslessly merge studyPlan preserving planStartDate, baselineTouched, scopeOverrides, stageOverrides & aheadStrategy."""
    if not isinstance(incoming, dict):
        return copy.deepcopy(existing) if isinstance(existing, dict) else {}
    if not isinstance(existing, dict):
        existing = {}
        inc_is_newer = True

    # Capture incoming studyPlan.updatedAt BEFORE merging existing defaults under delta=True,
    # so a legacy delta payload missing studyPlan.updatedAt can NEVER inherit existing["updatedAt"]
    # and tie-clobber a newer timestamped server studyPlan.
    raw_inc_sp_ts = _valid_iso_ts(_ts_str(incoming, "updatedAt"))

    if delta and existing:
        effective_inc = copy.deepcopy(existing)
        for k, v in incoming.items():
            if v is not None or k in existing:
                effective_inc[k] = copy.deepcopy(v)
        incoming = effective_inc

    # Honor explicit studyPlan.updatedAt so an unrelated vocab study on another device
    # (bumping global meta.stateUpdatedAt) NEVER wipes out offline dayOverrides / weekendNewPace edits!
    ex_sp_ts = _valid_iso_ts(_ts_str(existing, "updatedAt"))
    inc_sp_ts = raw_inc_sp_ts
    if ex_sp_ts and inc_sp_ts:
        sp_cmp = _iso_compare(inc_sp_ts, ex_sp_ts)
        eff_inc_newer = (sp_cmp > 0) if sp_cmp != 0 else inc_is_newer
    elif inc_sp_ts and not ex_sp_ts:
        sp_cmp = 1
        eff_inc_newer = True
    elif ex_sp_ts and not inc_sp_ts:
        sp_cmp = -1
        eff_inc_newer = False
    else:
        sp_cmp = 0
        eff_inc_newer = inc_is_newer

    winner = copy.deepcopy(incoming) if eff_inc_newer else copy.deepcopy(existing)
    loser = existing if eff_inc_newer else incoming

    # Preserve planStartDate if winner omitted it while examDate remained the same
    w_start = str(winner.get("planStartDate") or "").strip()
    l_start = str(loser.get("planStartDate") or "").strip()
    if not w_start and l_start and winner.get("examDate") == loser.get("examDate"):
        winner["planStartDate"] = l_start

    # Preserve baselineTouched when winner omitted it while examDate & planStartDate match
    w_bt = winner.get("baselineTouched") if isinstance(winner.get("baselineTouched"), dict) else {}
    l_bt = loser.get("baselineTouched") if isinstance(loser.get("baselineTouched"), dict) else {}
    same_plan_window = (
        winner.get("examDate") == loser.get("examDate")
        and str(winner.get("planStartDate") or "").strip() == str(loser.get("planStartDate") or "").strip()
    )
    if not w_bt and l_bt and same_plan_window:
        winner["baselineTouched"] = copy.deepcopy(l_bt)

    # Merge stageOverrides: strictly newer studyPlan.updatedAt (sp_cmp != 0) is authoritative
    # (allows single-key deletion or clearing to `{}` without union-resurrecting from loser).
    # Keep per-module union merge ONLY on exact timestamp tie (sp_cmp == 0).
    l_ov = loser.get("stageOverrides") if isinstance(loser.get("stageOverrides"), dict) else {}
    w_has_ov = "stageOverrides" in winner and isinstance(winner.get("stageOverrides"), dict)
    w_ov = winner.get("stageOverrides") if w_has_ov else {}
    if sp_cmp != 0:
        if w_has_ov:
            cleaned_ov: dict[str, str] = {}
            for m in validate_mod.MODULES:
                val = w_ov.get(m)
                if isinstance(val, str) and val in validate_mod.VALID_STAGE_OVERRIDES:
                    cleaned_ov[m] = val
            winner["stageOverrides"] = cleaned_ov
        else:
            winner.pop("stageOverrides", None)
    elif l_ov or w_ov:
        merged_ov: dict[str, str] = {}
        for m in validate_mod.MODULES:
            val = w_ov.get(m) if m in w_ov and w_ov.get(m) is not None else l_ov.get(m)
            if isinstance(val, str) and val in validate_mod.VALID_STAGE_OVERRIDES:
                merged_ov[m] = val
        if merged_ov:
            winner["stageOverrides"] = merged_ov
        elif w_has_ov:
            winner["stageOverrides"] = {}
        else:
            winner.pop("stageOverrides", None)

    # Merge V16 capability moduleStages per module without dropping untouched modules
    l_ms = loser.get("moduleStages") if isinstance(loser.get("moduleStages"), dict) else {}
    w_ms = winner.get("moduleStages") if isinstance(winner.get("moduleStages"), dict) else {}
    if l_ms or w_ms:
        merged_ms: dict[str, str] = {}
        for m in validate_mod.MODULES:
            val = w_ms.get(m) if m in w_ms and w_ms.get(m) is not None else l_ms.get(m)
            if isinstance(val, str) and val in validate_mod.VALID_CAPABILITY_STAGES:
                merged_ms[m] = val
        if merged_ms:
            winner["moduleStages"] = merged_ms

    # Merge scopeOverrides: strictly newer studyPlan.updatedAt (sp_cmp != 0) is authoritative
    # (allows single-key deletion or clearing to `{}` without union-resurrecting from loser).
    # Keep per-module union merge under same global vocabScope ONLY on exact timestamp tie (sp_cmp == 0).
    l_sov = loser.get("scopeOverrides") if isinstance(loser.get("scopeOverrides"), dict) else {}
    w_has_sov = "scopeOverrides" in winner and isinstance(winner.get("scopeOverrides"), dict)
    w_sov = winner.get("scopeOverrides") if w_has_sov else {}
    same_global_scope = winner.get("vocabScope") == loser.get("vocabScope")
    if sp_cmp != 0:
        if w_has_sov:
            cleaned_sov: dict[str, str] = {}
            for m in validate_mod.MODULES:
                val = w_sov.get(m)
                if isinstance(val, str) and val in validate_mod.VALID_VOCAB_SCOPES:
                    cleaned_sov[m] = val
            winner["scopeOverrides"] = cleaned_sov
        else:
            winner.pop("scopeOverrides", None)
    elif w_has_sov and len(w_sov) == 0:
        winner["scopeOverrides"] = {}
    elif w_has_sov:
        merged_sov: dict[str, str] = {}
        for m in validate_mod.MODULES:
            if m in w_sov:
                val = w_sov.get(m)
            elif same_global_scope:
                val = l_sov.get(m)
            else:
                val = None
            if isinstance(val, str) and val in validate_mod.VALID_VOCAB_SCOPES:
                merged_sov[m] = val
        winner["scopeOverrides"] = merged_sov
    elif l_sov and same_global_scope:
        merged_sov = {}
        for m in validate_mod.MODULES:
            val = l_sov.get(m)
            if isinstance(val, str) and val in validate_mod.VALID_VOCAB_SCOPES:
                merged_sov[m] = val
        if merged_sov:
            winner["scopeOverrides"] = merged_sov
        else:
            winner.pop("scopeOverrides", None)
    else:
        winner.pop("scopeOverrides", None)

    # Preserve aheadStrategy if valid
    w_as = winner.get("aheadStrategy")
    l_as = loser.get("aheadStrategy")
    if w_as not in validate_mod.VALID_AHEAD_STRATEGIES:
        if l_as in validate_mod.VALID_AHEAD_STRATEGIES:
            winner["aheadStrategy"] = l_as
        else:
            winner.pop("aheadStrategy", None)

    # Preserve and normalize V20 weekdayMinutes / weekendMinutes / dailyMinutesBudget / dismissedAdviceSig
    def _opt_num(obj: dict[str, Any], key: str) -> float | None:
        v = obj.get(key)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            return float(v)
        return None

    w_wd = _opt_num(winner, "weekdayMinutes")
    w_we = _opt_num(winner, "weekendMinutes")
    l_wd = _opt_num(loser, "weekdayMinutes")
    l_we = _opt_num(loser, "weekendMinutes")

    if w_wd is None and w_we is None:
        if (l_wd is not None or l_we is not None) and winner.get("dailyMinutesBudget") == loser.get("dailyMinutesBudget"):
            w_wd = l_wd
            w_we = l_we

    if w_wd is not None or w_we is not None:
        legacy_ref = _opt_num(winner, "dailyMinutesBudget")
        wd_val = int(round(w_wd)) if w_wd is not None else (int(round(legacy_ref)) if legacy_ref is not None else 120)
        wd_val = max(20, min(480, wd_val))
        if w_we is not None:
            we_val = max(20, min(600, int(round(w_we))))
        elif legacy_ref is not None:
            we_val = max(20, min(480, int(round((legacy_ref * 1.4) / 15.0) * 15)))
        else:
            we_val = 240
        winner["weekdayMinutes"] = wd_val
        winner["weekendMinutes"] = we_val
        winner["dailyMinutesBudget"] = max(20, min(480, int(round((wd_val * 5 + we_val * 2) / 7.0))))

    # Preserve and normalize V24 dailyReviewCap (8..40; optional for backward compatibility)
    w_cap = _opt_num(winner, "dailyReviewCap")
    l_cap = _opt_num(loser, "dailyReviewCap")
    eff_cap = w_cap if w_cap is not None else l_cap
    if eff_cap is not None:
        winner["dailyReviewCap"] = max(8, min(40, int(round(eff_cap))))
    else:
        winner.pop("dailyReviewCap", None)

    # Preserve and normalize V26.5 dayOverrides ({YYYY-MM-DD: "off"|"light"}, pruned > 60 days old)
    def _clean_day_overrides(raw_map: Any, ref_d: date | None = None) -> dict[str, str]:
        if not isinstance(raw_map, dict):
            return {}
        cutoff = (ref_d or date.today()) - timedelta(days=60)
        cutoff_iso = cutoff.strftime("%Y-%m-%d")
        cleaned: dict[str, str] = {}
        for dk in sorted(raw_map.keys()):
            dv = raw_map.get(dk)
            if not isinstance(dk, str) or not validate_mod.DATE_RE.match(dk):
                continue
            try:
                datetime.strptime(dk, "%Y-%m-%d")
            except ValueError:
                continue
            if dk < cutoff_iso:
                continue
            if isinstance(dv, str) and dv in validate_mod.VALID_DAY_OVERRIDES:
                cleaned[dk] = dv
        return cleaned

    w_has_dov = "dayOverrides" in winner and isinstance(winner.get("dayOverrides"), dict)
    l_dov = _clean_day_overrides(loser.get("dayOverrides"))
    if w_has_dov:
        w_dov = _clean_day_overrides(winner.get("dayOverrides"))
        winner["dayOverrides"] = w_dov
    elif l_dov:
        winner["dayOverrides"] = l_dov
    else:
        winner.pop("dayOverrides", None)

    # Preserve and normalize V26.5 weekendNewPace ("mock" | "uniform"; optional for backward compatibility)
    w_wp = winner.get("weekendNewPace")
    l_wp = loser.get("weekendNewPace")
    if isinstance(w_wp, str) and w_wp in validate_mod.VALID_WEEKEND_NEW_PACES:
        winner["weekendNewPace"] = w_wp
    elif isinstance(l_wp, str) and l_wp in validate_mod.VALID_WEEKEND_NEW_PACES:
        winner["weekendNewPace"] = l_wp
    else:
        winner.pop("weekendNewPace", None)

    w_has_sig = "dismissedAdviceSig" in winner
    w_sig = winner.get("dismissedAdviceSig")
    l_sig = loser.get("dismissedAdviceSig")
    if sp_cmp != 0:
        if isinstance(w_sig, str):
            winner["dismissedAdviceSig"] = w_sig.strip()
        elif w_has_sig:
            winner["dismissedAdviceSig"] = ""
    else:
        if isinstance(w_sig, str) and w_sig.strip():
            winner["dismissedAdviceSig"] = w_sig.strip()
        elif isinstance(l_sig, str) and l_sig.strip():
            winner["dismissedAdviceSig"] = l_sig.strip()
        elif isinstance(w_sig, str):
            winner["dismissedAdviceSig"] = ""
        else:
            winner.pop("dismissedAdviceSig", None)

    best_sp_ts = _max_iso_ts(ex_sp_ts, inc_sp_ts)
    if best_sp_ts:
        winner["updatedAt"] = best_sp_ts

    return winner


def _merge_mock_history(
    existing: Any,
    incoming: Any,
    inc_is_newer: bool = True,
    max_len: int = 120,
) -> list[dict[str, Any]]:
    """Deduplicate and merge compact CD-IELTS mockHistory records losslessly (capped at 120)."""
    entries: dict[str, tuple[dict[str, Any], int]] = {}
    seq = 0

    def _sig(item: dict[str, Any]) -> str:
        raw_id = str(item.get("id") or "").strip()
        if raw_id:
            return raw_id
        return f"{item.get('date','')}|{item.get('testId','')}|{item.get('module','')}|{item.get('mode','')}|{item.get('rawScore','')}|{item.get('band','')}"

    def _merge_mock_pair(older_rec: dict[str, Any], newer_rec: dict[str, Any]) -> dict[str, Any]:
        merged = copy.deepcopy(older_rec)
        merged.update(copy.deepcopy(newer_rec))
        if older_rec.get("syncedToPlan") is True or newer_rec.get("syncedToPlan") is True:
            merged["syncedToPlan"] = True
        if older_rec.get("srsAdded") is True or newer_rec.get("srsAdded") is True:
            merged["srsAdded"] = True
        elif "srsAdded" in older_rec or "srsAdded" in newer_rec:
            merged["srsAdded"] = bool(older_rec.get("srsAdded") or newer_rec.get("srsAdded"))
        for dict_k in ("writingDrafts", "speakingTranscripts"):
            o_d = older_rec.get(dict_k)
            n_d = newer_rec.get(dict_k)
            if isinstance(o_d, dict) and o_d and isinstance(n_d, dict) and n_d:
                comb = copy.deepcopy(o_d)
                for k, v in n_d.items():
                    if v or k not in comb:
                        comb[k] = copy.deepcopy(v)
                merged[dict_k] = comb
            elif isinstance(n_d, dict) and n_d:
                merged[dict_k] = copy.deepcopy(n_d)
            elif isinstance(o_d, dict) and o_d:
                merged[dict_k] = copy.deepcopy(o_d)
        # Preserve rich objective answers & Writing/Speaking subScores against stripped {} / None payloads
        o_ans = older_rec.get("answers")
        n_ans = newer_rec.get("answers")
        if isinstance(o_ans, dict) and o_ans and isinstance(n_ans, dict) and n_ans:
            comb_ans = copy.deepcopy(o_ans)
            for k, v in n_ans.items():
                has_val = (
                    (isinstance(v, str) and bool(v.strip()))
                    or (isinstance(v, list) and len(v) > 0)
                    or (v is not None and not isinstance(v, (str, list)))
                )
                if has_val or k not in comb_ans:
                    comb_ans[k] = copy.deepcopy(v)
            merged["answers"] = comb_ans
        elif isinstance(n_ans, dict) and n_ans:
            merged["answers"] = copy.deepcopy(n_ans)
        elif isinstance(o_ans, dict) and o_ans:
            merged["answers"] = copy.deepcopy(o_ans)

        o_ss = older_rec.get("subScores")
        n_ss = newer_rec.get("subScores")
        if isinstance(o_ss, dict) and o_ss and isinstance(n_ss, dict) and n_ss:
            comb_ss = copy.deepcopy(o_ss)
            for k, v in n_ss.items():
                if (isinstance(v, (int, float)) and not isinstance(v, bool)) or k not in comb_ss:
                    comb_ss[k] = v
            merged["subScores"] = comb_ss
        elif isinstance(n_ss, dict) and n_ss:
            merged["subScores"] = copy.deepcopy(n_ss)
        elif isinstance(o_ss, dict) and o_ss:
            merged["subScores"] = copy.deepcopy(o_ss)

        for str_k in ("speakingPrepNote", "testTitle", "noteSavedId"):
            if not (isinstance(merged.get(str_k), str) and merged[str_k].strip()):
                o_val = older_rec.get(str_k)
                if isinstance(o_val, str) and o_val.strip():
                    merged[str_k] = o_val

        mod_name = str(merged.get("module") or "").strip().lower()
        is_objective = mod_name in ("listening", "reading")
        o_mi = older_rec.get("missedItems")
        n_mi = newer_rec.get("missedItems")
        m_raw = merged.get("rawScore")
        m_tot = merged.get("totalQuestions")
        is_perfect_obj = (
            is_objective
            and isinstance(m_raw, (int, float)) and not isinstance(m_raw, bool)
            and isinstance(m_tot, (int, float)) and not isinstance(m_tot, bool)
            and m_tot > 0
            and m_raw >= m_tot
        )
        if isinstance(n_mi, list) and len(n_mi) > 0:
            merged["missedItems"] = copy.deepcopy(n_mi)
        elif is_perfect_obj and (isinstance(n_mi, list) or isinstance(o_mi, list)):
            merged["missedItems"] = []
        elif isinstance(o_mi, list) and len(o_mi) > 0:
            merged["missedItems"] = copy.deepcopy(o_mi)
        elif is_objective and (isinstance(n_mi, list) or isinstance(o_mi, list)):
            merged["missedItems"] = []

        if not merged.get("aiFeedback") and older_rec.get("aiFeedback"):
            merged["aiFeedback"] = copy.deepcopy(older_rec["aiFeedback"])
        return merged

    def _absorb(src: Any, is_inc: bool) -> None:
        nonlocal seq
        if not isinstance(src, list):
            return
        for raw in src:
            if not isinstance(raw, dict):
                continue
            key = _sig(raw)
            cur = entries.get(key)
            if cur is None:
                entries[key] = (copy.deepcopy(raw), seq)
                seq += 1
            else:
                c_obj, c_seq = cur
                c_ts = _ts_str(c_obj, "updatedAt", "date")
                r_ts = _ts_str(raw, "updatedAt", "date")
                take_new = (r_ts > c_ts) or (r_ts == c_ts and (is_inc if inc_is_newer else not is_inc))
                if take_new:
                    entries[key] = (_merge_mock_pair(c_obj, raw), c_seq)
                else:
                    entries[key] = (_merge_mock_pair(raw, c_obj), c_seq)

    _absorb(existing, is_inc=False)
    _absorb(incoming, is_inc=True)
    ordered = sorted(
        entries.values(),
        key=lambda pair: (
            str(pair[0].get("date") or ""),
            str(pair[0].get("updatedAt") or ""),
            pair[1],
        ),
    )
    return [pair[0] for pair in ordered[-max_len:]]


def _merge_ui_memory(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool,
) -> dict[str, Any]:
    cur = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    inc = copy.deepcopy(incoming) if isinstance(incoming, dict) else {}
    base = {**cur, **inc} if inc_is_newer else {**inc, **cur}

    # Merge per-note activeDrafts by updatedAt, honoring cleared tombstones ({text:"", cleared:True, updatedAt}),
    # pruning >30d TTL, and capping active drafts & tombstones at 30 newest each.
    if isinstance(cur.get("activeDrafts"), dict) or isinstance(inc.get("activeDrafts"), dict):
        c_drafts_raw = cur.get("activeDrafts") if isinstance(cur.get("activeDrafts"), dict) else {}
        i_drafts_raw = inc.get("activeDrafts") if isinstance(inc.get("activeDrafts"), dict) else {}

        def _norm_draft_entry(raw_v: Any) -> dict[str, Any] | None:
            if isinstance(raw_v, str):
                if not raw_v.strip():
                    return None
                return {"text": raw_v, "updatedAt": ""}
            if not isinstance(raw_v, dict):
                return None
            txt = str(raw_v.get("text") or "")
            upd_s = _ts_str(raw_v, "updatedAt", "updated")
            is_cleared = bool(raw_v.get("cleared")) and not txt.strip()
            if is_cleared:
                return {"text": "", "cleared": True, "updatedAt": upd_s}
            if not txt.strip():
                return None
            cleaned = copy.deepcopy(raw_v)
            cleaned["text"] = txt
            cleaned["updatedAt"] = upd_s
            cleaned.pop("cleared", None)
            return cleaned

        draft_cutoff = (date.today() - timedelta(days=30)).strftime("%Y-%m-%d")
        active_list: list[tuple[str, dict[str, Any]]] = []
        cleared_list: list[tuple[str, dict[str, Any]]] = []
        for raw_dk in set(c_drafts_raw.keys()) | set(i_drafts_raw.keys()):
            if not isinstance(raw_dk, str) or not raw_dk.strip():
                continue
            dk = raw_dk.strip()
            cv = _norm_draft_entry(c_drafts_raw.get(raw_dk))
            iv = _norm_draft_entry(i_drafts_raw.get(raw_dk))
            if cv is None and iv is None:
                continue
            if cv is None:
                chosen = iv
            elif iv is None:
                chosen = cv
            else:
                c_ts = _ts_str(cv, "updatedAt")
                i_ts = _ts_str(iv, "updatedAt")
                cmp_ts = _iso_compare(i_ts, c_ts)
                if cmp_ts > 0:
                    chosen = iv
                elif cmp_ts < 0:
                    chosen = cv
                elif i_ts != c_ts:
                    chosen = iv if i_ts > c_ts else cv
                else:
                    chosen = iv if inc_is_newer else cv
            assert chosen is not None
            upd_s = _ts_str(chosen, "updatedAt")
            if len(upd_s) >= 10 and validate_mod.DATE_RE.match(upd_s[:10]) and upd_s[:10] < draft_cutoff:
                continue
            if chosen.get("cleared") is True:
                cleared_list.append((dk, chosen))
            else:
                active_list.append((dk, chosen))
        if len(active_list) > 30:
            active_list.sort(key=lambda pair: (_iso_to_epoch_float(pair[1].get("updatedAt")), _ts_str(pair[1], "updatedAt")), reverse=True)
            active_list = active_list[:30]
        if len(cleared_list) > 30:
            cleared_list.sort(key=lambda pair: (_iso_to_epoch_float(pair[1].get("updatedAt")), _ts_str(pair[1], "updatedAt")), reverse=True)
            cleared_list = cleared_list[:30]
        merged_active_drafts = {dk: dv for dk, dv in active_list}
        for dk, dv in cleared_list:
            merged_active_drafts[dk] = dv
        base["activeDrafts"] = merged_active_drafts
    # Merge per-module partLastStudied
    if isinstance(cur.get("partLastStudied"), dict) or isinstance(inc.get("partLastStudied"), dict):
        c_pls = cur.get("partLastStudied") if isinstance(cur.get("partLastStudied"), dict) else {}
        i_pls = inc.get("partLastStudied") if isinstance(inc.get("partLastStudied"), dict) else {}
        base["partLastStudied"] = {**c_pls, **i_pls} if inc_is_newer else {**i_pls, **c_pls}
    # Deep-merge per-module trainerTimerMode
    if isinstance(cur.get("trainerTimerMode"), dict) or isinstance(inc.get("trainerTimerMode"), dict):
        c_ttm = cur.get("trainerTimerMode") if isinstance(cur.get("trainerTimerMode"), dict) else {}
        i_ttm = inc.get("trainerTimerMode") if isinstance(inc.get("trainerTimerMode"), dict) else {}
        base["trainerTimerMode"] = {**c_ttm, **i_ttm} if inc_is_newer else {**i_ttm, **c_ttm}
    # Deep-merge same-day srsTodayTrack (union credited arrays, clear credited keys from untracked)
    c_tr = cur.get("srsTodayTrack") if isinstance(cur.get("srsTodayTrack"), dict) and cur.get("srsTodayTrack").get("date") else None
    i_tr = inc.get("srsTodayTrack") if isinstance(inc.get("srsTodayTrack"), dict) and inc.get("srsTodayTrack").get("date") else None
    if c_tr and i_tr:
        c_date = str(c_tr.get("date") or "")
        i_date = str(i_tr.get("date") or "")
        if c_date == i_date:
            def _uniq_str(a: Any, b: Any) -> list[str]:
                seen: set[str] = set()
                res: list[str] = []
                for src_list in (a, b):
                    if not isinstance(src_list, list):
                        continue
                    for item in src_list:
                        s = str(item).strip() if isinstance(item, str) else ""
                        if s and s not in seen:
                            seen.add(s)
                            res.append(s)
                return res

            c_new = _uniq_str(c_tr.get("creditedNew"), i_tr.get("creditedNew"))
            c_new_set = set(c_new)
            c_rev = [k for k in _uniq_str(c_tr.get("creditedReview"), i_tr.get("creditedReview")) if k not in c_new_set]
            c_nr_set = c_new_set | set(c_rev)
            c_ahead_rev = [
                k for k in _uniq_str(c_tr.get("creditedAheadReview"), i_tr.get("creditedAheadReview"))
                if k not in c_nr_set
            ]
            c_all = c_nr_set | set(c_ahead_rev)
            c_untracked = [k for k in _uniq_str(c_tr.get("untracked"), i_tr.get("untracked")) if k not in c_all]
            merged_tr: dict[str, Any] = {
                "date": c_date,
                "creditedNew": c_new,
                "creditedReview": c_rev,
                "untracked": c_untracked,
            }
            if c_ahead_rev or "creditedAheadReview" in c_tr or "creditedAheadReview" in i_tr:
                merged_tr["creditedAheadReview"] = c_ahead_rev
            base["srsTodayTrack"] = merged_tr
        else:
            base["srsTodayTrack"] = copy.deepcopy(i_tr if i_date >= c_date else c_tr)
    elif i_tr:
        base["srsTodayTrack"] = copy.deepcopy(i_tr)
    elif c_tr:
        base["srsTodayTrack"] = copy.deepcopy(c_tr)
    # Deep-merge speakingOralLog (per-day max oral practice count, pruning entries > 90 days old)
    if isinstance(cur.get("speakingOralLog"), dict) or isinstance(inc.get("speakingOralLog"), dict):
        c_sol = cur.get("speakingOralLog") if isinstance(cur.get("speakingOralLog"), dict) else {}
        i_sol = inc.get("speakingOralLog") if isinstance(inc.get("speakingOralLog"), dict) else {}
        sol_cutoff = (date.today() - timedelta(days=90)).strftime("%Y-%m-%d")
        merged_sol: dict[str, Any] = {}
        for day_k in set(c_sol.keys()) | set(i_sol.keys()):
            if not isinstance(day_k, str) or not day_k.strip():
                continue
            dk_clean = day_k.strip()
            if validate_mod.DATE_RE.match(dk_clean) and dk_clean < sol_cutoff:
                continue
            cv = c_sol.get(day_k)
            iv = i_sol.get(day_k)
            if isinstance(cv, dict) or isinstance(iv, dict):
                c_obj = cv if isinstance(cv, dict) else {}
                i_obj = iv if isinstance(iv, dict) else {}
                c_ts = _ts_str(c_obj, "updatedAt")
                i_ts = _ts_str(i_obj, "updatedAt")
                if c_ts or i_ts:
                    use_i = _iso_compare(i_ts, c_ts) >= 0 if (c_ts and i_ts) else bool(i_ts)
                else:
                    use_i = inc_is_newer
                merged_sol[dk_clean] = {**c_obj, **i_obj} if use_i else {**i_obj, **c_obj}
            else:
                c_int = int(cv) if isinstance(cv, (int, float)) and not isinstance(cv, bool) and cv >= 0 else 0
                i_int = int(iv) if isinstance(iv, (int, float)) and not isinstance(iv, bool) and iv >= 0 else 0
                mx = max(c_int, i_int)
                if mx > 0:
                    merged_sol[dk_clean] = mx
        if merged_sol:
            base["speakingOralLog"] = merged_sol
        else:
            base.pop("speakingOralLog", None)
    # Deep-merge clearedClinicKeys (bounded map of mastered/unmarked clinic keys by updatedAt, max 200)
    if isinstance(cur.get("clearedClinicKeys"), dict) or isinstance(inc.get("clearedClinicKeys"), dict):
        c_cck = cur.get("clearedClinicKeys") if isinstance(cur.get("clearedClinicKeys"), dict) else {}
        i_cck = inc.get("clearedClinicKeys") if isinstance(inc.get("clearedClinicKeys"), dict) else {}

        def _norm_clinic_val(raw_v: Any) -> tuple[bool, str] | None:
            if raw_v is True:
                return True, ""
            if isinstance(raw_v, str):
                s_val = raw_v.strip()
                return (True, s_val) if s_val else None
            if isinstance(raw_v, dict):
                return bool(raw_v.get("cleared")), _ts_str(raw_v, "updatedAt")
            return None

        acc_cck: dict[str, tuple[bool, str]] = {}
        for src_cck in (c_cck, i_cck):
            for raw_k, raw_v in src_cck.items():
                if not isinstance(raw_k, str) or not raw_k.strip():
                    continue
                ck = raw_k.strip()
                parsed_v = _norm_clinic_val(raw_v)
                if parsed_v is None:
                    continue
                prev_v = acc_cck.get(ck)
                if prev_v is None:
                    acc_cck[ck] = parsed_v
                else:
                    cmp_ts = _iso_compare(parsed_v[1], prev_v[1])
                    if cmp_ts > 0:
                        acc_cck[ck] = parsed_v
                    elif cmp_ts == 0 and parsed_v[0] and not prev_v[0]:
                        acc_cck[ck] = parsed_v
        items_cck = list(acc_cck.items())
        if len(items_cck) > 200:
            items_cck.sort(key=lambda pair: (_iso_to_epoch_sec(pair[1][1]), pair[1][1]), reverse=True)
            items_cck = items_cck[:200]
        out_cck: dict[str, Any] = {}
        now_fallback = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        for ck, (is_cl, ts_s) in items_cck:
            if is_cl:
                out_cck[ck] = ts_s or now_fallback
            else:
                out_cck[ck] = {"cleared": False, "updatedAt": ts_s or now_fallback}
        if out_cck:
            base["clearedClinicKeys"] = out_cck
        else:
            base.pop("clearedClinicKeys", None)
    # Deep-merge dictHistory (honoring dictHistoryUpdatedAt explicit clear [], else case-insensitive dedup, capped at 30)
    def _dedup_dict_history(items: list[Any], limit: int = 30) -> list[str]:
        seen_dh: set[str] = set()
        out_dh: list[str] = []
        for item in items:
            if not isinstance(item, str):
                continue
            s = item.strip()
            if not s:
                continue
            lk = s.lower()
            if lk in seen_dh:
                continue
            seen_dh.add(lk)
            out_dh.append(s)
            if len(out_dh) >= limit:
                break
        return out_dh

    c_dh_has = isinstance(cur.get("dictHistory"), list)
    i_dh_has = isinstance(inc.get("dictHistory"), list)
    c_dh = _dedup_dict_history(cur["dictHistory"]) if c_dh_has else []
    i_dh = _dedup_dict_history(inc["dictHistory"]) if i_dh_has else []
    c_dh_ts = _valid_iso_ts(cur.get("dictHistoryUpdatedAt"))
    i_dh_ts = _valid_iso_ts(inc.get("dictHistoryUpdatedAt"))

    if c_dh_ts or i_dh_ts:
        dh_cmp = _iso_compare(i_dh_ts, c_dh_ts)
        best_dh_ts = _max_iso_ts(c_dh_ts, i_dh_ts)
        if best_dh_ts:
            base["dictHistoryUpdatedAt"] = best_dh_ts
        if dh_cmp > 0 and i_dh_has and len(i_dh) == 0:
            base["dictHistory"] = []
        elif dh_cmp < 0 and c_dh_has and len(c_dh) == 0:
            base["dictHistory"] = []
        elif c_dh or i_dh:
            ordered_dh = (i_dh + c_dh) if (dh_cmp > 0 or (dh_cmp == 0 and inc_is_newer)) else (c_dh + i_dh)
            base["dictHistory"] = _dedup_dict_history(ordered_dh)
        elif c_dh_has or i_dh_has:
            base["dictHistory"] = []
    elif c_dh or i_dh:
        ordered_dh = (i_dh + c_dh) if inc_is_newer else (c_dh + i_dh)
        base["dictHistory"] = _dedup_dict_history(ordered_dh)
    elif c_dh_has or i_dh_has:
        base["dictHistory"] = []
    else:
        base.pop("dictHistoryUpdatedAt", None)

    # Clean strict-boolean validation for synced toggle preferences (incl. Speaking Echo toggles)
    pref_ui = inc if inc_is_newer else cur
    fallback_ui = cur if inc_is_newer else inc
    for bk in _SYNCED_BOOL_UI_MEMORY_KEYS:
        if bk in cur or bk in inc or bk in base:
            if isinstance(pref_ui.get(bk), bool):
                base[bk] = pref_ui[bk]
            elif isinstance(fallback_ui.get(bk), bool):
                base[bk] = fallback_ui[bk]
            else:
                base.pop(bk, None)

    # Clean string validation for synced dismiss signatures
    for sk in _SYNCED_STR_UI_MEMORY_KEYS:
        if sk in cur or sk in inc or sk in base:
            if isinstance(pref_ui.get(sk), str):
                base[sk] = pref_ui[sk]
            elif sk in pref_ui and pref_ui.get(sk) is None:
                base[sk] = ""
            elif isinstance(fallback_ui.get(sk), str):
                base[sk] = fallback_ui[sk]
            else:
                base.pop(sk, None)

    return base


def _parse_deleted_custom_entry(item: Any) -> tuple[str, str, Any] | None:
    """Parse either {'mod': m, 'w': w} or 'module::word' / 'module|word' into (mod, w_lower, clean_entry)."""
    if isinstance(item, dict):
        mod = str(item.get("mod") or "").strip().lower()
        w = str(item.get("w") or "").strip()
        if mod in validate_mod.MODULES and w:
            return mod, w.lower(), {"mod": mod, "w": w}
        return None
    if isinstance(item, str):
        raw = item.strip()
        if not raw:
            return None
        mod, w = "", ""
        if "::" in raw:
            mod, w = raw.split("::", 1)
        elif "|" in raw:
            mod, w = raw.split("|", 1)
        elif ":" in raw:
            mod, w = raw.split(":", 1)
        mod = mod.strip().lower()
        w = w.strip()
        if mod in validate_mod.MODULES and w:
            return mod, w.lower(), f"{mod}::{w.lower()}"
    return None


def _extract_deleted_custom_keys(raw_list: Any) -> set[tuple[str, str]]:
    keys: set[tuple[str, str]] = set()
    if not isinstance(raw_list, list):
        return keys
    for item in raw_list:
        parsed = _parse_deleted_custom_entry(item)
        if parsed is not None:
            keys.add((parsed[0], parsed[1]))
    return keys


def _merge_deleted_custom(
    existing: Any,
    incoming: Any,
    re_added_keys: set[tuple[str, str]] | None = None,
) -> list[Any]:
    """Union deletedCustomWords (dict or 'mod::word' strings), stripping any re-added custom word keys."""
    clear = re_added_keys or set()
    seen: set[tuple[str, str]] = set()
    out: list[Any] = []
    for src in (incoming, existing):
        if not isinstance(src, list):
            continue
        for item in src:
            parsed = _parse_deleted_custom_entry(item)
            if parsed is None:
                continue
            sig = (parsed[0], parsed[1])
            if sig in clear or sig in seen:
                continue
            seen.add(sig)
            out.append(parsed[2])
    return out


def _normalize_tip_text(text: Any) -> str:
    cleaned = _RICH_SYNTAX_RE.sub("", str(text or "")).lower()
    return re.sub(r"\s+", " ", cleaned).strip()


def _merge_id_tombstones(
    existing: Any,
    incoming: Any,
    re_present_ids: set[str] | None = None,
) -> list[str]:
    """Union string ID tombstones, clearing any ID explicitly re-present in newer incoming payload."""
    clear = re_present_ids or set()
    out: list[str] = []
    seen: set[str] = set()
    for src in (existing, incoming):
        if not isinstance(src, list):
            continue
        for item in src:
            if not isinstance(item, str):
                continue
            tid = item.strip()
            if not tid or tid in clear or tid in seen:
                continue
            seen.add(tid)
            out.append(tid)
    return out


def _merge_deleted_knowledge_ids(
    existing: Any,
    incoming: Any,
    re_present_ids: set[str] | None = None,
) -> list[str]:
    """Union deletedKnowledgeIds tombstones, clearing any ID explicitly re-present in newer incoming knowledge."""
    return _merge_id_tombstones(existing, incoming, re_present_ids=re_present_ids)


def _merge_tips_card(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    inc_is_newer: bool = True,
    deleted_tip_ids: set[str] | None = None,
) -> dict[str, Any]:
    """Smart item-level merge for `type == 'tips'` cards (e.g. KB-[WSLR]-TIPS) by item id (fallback normalized text)."""
    del_tips = deleted_tip_ids or set()
    cur_card_sec = _iso_to_epoch_sec(existing.get("updatedAt"))
    inc_card_sec = _iso_to_epoch_sec(incoming.get("updatedAt"))
    cur_card_str = _ts_str(existing, "updatedAt")
    inc_card_str = _ts_str(incoming, "updatedAt")
    if cur_card_sec != inc_card_sec:
        card_inc_wins = inc_card_sec > cur_card_sec
    elif cur_card_str != inc_card_str:
        card_inc_wins = inc_card_str > cur_card_str
    else:
        card_inc_wins = inc_is_newer

    primary_card = incoming if card_inc_wins else existing
    secondary_card = existing if card_inc_wins else incoming
    merged = copy.deepcopy(primary_card)

    for opt_k in ("subtitle", "source"):
        if not merged.get(opt_k) and secondary_card.get(opt_k):
            merged[opt_k] = secondary_card[opt_k]
    if "pinned" not in merged and isinstance(secondary_card.get("pinned"), bool):
        merged["pinned"] = secondary_card["pinned"]

    p_tags = primary_card.get("tags") if isinstance(primary_card.get("tags"), list) else []
    s_tags = secondary_card.get("tags") if isinstance(secondary_card.get("tags"), list) else []
    if p_tags or s_tags:
        merged["tags"] = list(dict.fromkeys(str(t) for t in (p_tags + s_tags) if isinstance(t, str)))

    best_card_ts = max(cur_card_str, inc_card_str)
    if best_card_ts:
        merged["updatedAt"] = best_card_ts

    merged_items: list[dict[str, Any]] = []
    by_id: dict[str, int] = {}
    by_text: dict[str, int] = {}

    def _register(idx: int, item: dict[str, Any]) -> None:
        tid = str(item.get("id") or "").strip()
        nt = _normalize_tip_text(item.get("text"))
        if tid:
            by_id[tid] = idx
        if nt:
            by_text[nt] = idx

    def _absorb(src_items: Any, src_is_incoming: bool) -> None:
        if not isinstance(src_items, list):
            return
        for raw_it in src_items:
            if not isinstance(raw_it, dict):
                continue
            tid = str(raw_it.get("id") or "").strip()
            txt = str(raw_it.get("text") or "").strip()
            if not tid or not txt or tid in del_tips:
                continue
            nt = _normalize_tip_text(txt)
            hit_idx = by_id.get(tid)
            if hit_idx is None and nt:
                hit_idx = by_text.get(nt)

            if hit_idx is None:
                idx = len(merged_items)
                cloned = copy.deepcopy(raw_it)
                merged_items.append(cloned)
                _register(idx, cloned)
                continue

            cur_it = merged_items[hit_idx]
            c_sec = _iso_to_epoch_sec(cur_it.get("updatedAt"))
            s_sec = _iso_to_epoch_sec(raw_it.get("updatedAt"))
            c_str = _ts_str(cur_it, "updatedAt")
            s_str = _ts_str(raw_it, "updatedAt")

            if c_sec != s_sec:
                src_wins = s_sec > c_sec
            elif c_str != s_str:
                src_wins = s_str > c_str
            else:
                src_wins = src_is_incoming if card_inc_wins else (not src_is_incoming)

            winner = copy.deepcopy(raw_it) if src_wins else copy.deepcopy(cur_it)
            loser = cur_it if src_wins else raw_it

            for opt_k in ("tag", "source"):
                if not winner.get(opt_k) and loser.get(opt_k):
                    winner[opt_k] = loser[opt_k]
            c_created = _ts_str(cur_it, "createdAt")
            s_created = _ts_str(raw_it, "createdAt")
            if c_created and s_created:
                winner["createdAt"] = min(c_created, s_created)
            elif c_created or s_created:
                winner["createdAt"] = c_created or s_created
            if "tone" not in winner and loser.get("tone") in validate_mod.VALID_RULE_TONES:
                winner["tone"] = loser["tone"]
            if "pinned" not in winner and isinstance(loser.get("pinned"), bool):
                winner["pinned"] = loser["pinned"]

            best_it_ts = max(c_str, s_str)
            if best_it_ts:
                winner["updatedAt"] = best_it_ts

            merged_items[hit_idx] = winner
            _register(hit_idx, winner)

    if card_inc_wins:
        _absorb(incoming.get("items"), src_is_incoming=True)
        _absorb(existing.get("items"), src_is_incoming=False)
    else:
        _absorb(existing.get("items"), src_is_incoming=False)
        _absorb(incoming.get("items"), src_is_incoming=True)

    merged["items"] = merged_items
    return merged


def _write_json_file(path: Path, data: Any) -> None:
    """Atomically write JSON via a same-directory temp file + `os.replace()`."""
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as fh:
            tmp_path = Path(fh.name)
            fh.write(text)
            fh.flush()
            try:
                os.fsync(fh.fileno())
            except OSError:
                pass
        os.replace(tmp_path, path)
        _invalidate_file_caches(path)
    except Exception:
        if tmp_path is not None:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
        raise


_MODULE_PREFIX_MAP = {
    "writing": "W",
    "speaking": "S",
    "listening": "L",
    "reading": "R",
}


def _clean_meta_view(meta_raw: dict[str, Any]) -> dict[str, Any]:
    """Return client-facing meta dict without static `modules` registry."""
    return {k: v for k, v in meta_raw.items() if k != "modules"}


def _meta_semantic_view(meta_obj: dict[str, Any]) -> dict[str, Any]:
    """Return meta copy excluding volatile timestamp fields for semantic change detection."""
    return {k: v for k, v in meta_obj.items() if k not in ("stateUpdatedAt", "lastUpdated")}


def _meaningful_meta_view(meta_obj: dict[str, Any]) -> dict[str, Any]:
    """Return learning-semantic meta subset whose mutation advances `lastMeaningfulEditAt`."""
    return {k: meta_obj.get(k) for k in _MEANINGFUL_META_KEYS}


def _count_active_daily_days(daily_log: Any) -> int:
    """Count dailyLog days with meaningful study activity (done > 0 or activity counter > 0), matching frontend getLocalSyncStats()."""
    if not isinstance(daily_log, dict):
        return 0
    count = 0
    for rec in daily_log.values():
        if not isinstance(rec, dict):
            continue
        done = rec.get("done")
        if isinstance(done, (int, float)) and not isinstance(done, bool) and done > 0:
            count += 1
            continue
        for alt_k in ("examDone", "vocabDone", "notesReviewed", "examsCompleted"):
            val = rec.get(alt_k)
            if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                count += 1
                break
    return count


def _meta_summary_stats(clean_meta: dict[str, Any], custom_word_count: int) -> dict[str, Any]:
    srs = clean_meta.get("srs")
    daily_log = clean_meta.get("dailyLog")
    return {
        "lastMeaningfulEditAt": _valid_iso_ts(clean_meta.get("lastMeaningfulEditAt")),
        "srsCount": len(srs) if isinstance(srs, dict) else 0,
        "dailyDays": _count_active_daily_days(daily_log),
        "customWordCount": int(custom_word_count),
    }


def _note_effective_ts(note: dict[str, Any]) -> str:
    return _max_iso_ts(note.get("updatedAt"), note.get("date"))


def _kb_effective_ts(card: dict[str, Any]) -> str:
    best = _valid_iso_ts(card.get("updatedAt"))
    if card.get("type") == "tips" and isinstance(card.get("items"), list):
        for it in card["items"]:
            if isinstance(it, dict):
                best = _max_iso_ts(best, it.get("updatedAt"), it.get("createdAt"))
    return best


def _get_module_snapshot_cache_entry(mod_name: str, mod_path: Path) -> tuple[dict[str, Any], int, int]:
    """Return `(summary, size_bytes, mtime_ns)` using `(mtime_ns, size)` caching."""
    empty: dict[str, Any] = {
        "notes_meta": [],
        "knowledge_meta": [],
        "custom_packs": [],
        "builtin_words": frozenset(),
        "content_updated_at": "",
    }
    try:
        st = mod_path.stat()
    except OSError:
        return empty, 0, 0

    key = _cache_path_key(mod_path)
    mtime_ns = int(st.st_mtime_ns)
    size_bytes = int(st.st_size)
    cached = _MODULE_SNAPSHOT_CACHE.get(key)
    if cached is not None and cached[0] == mtime_ns and cached[1] == size_bytes:
        return cached[2], size_bytes, mtime_ns

    try:
        mod_data = _load_json_dict(mod_path)
    except Exception:
        return empty, size_bytes, mtime_ns

    notes_raw = [n for n in (mod_data.get("notes") or []) if isinstance(n, dict) and n.get("id")]
    kb_raw = [c for c in (mod_data.get("knowledge") or []) if isinstance(c, dict) and c.get("id")]

    notes_meta: list[dict[str, str]] = []
    knowledge_meta: list[dict[str, str]] = []
    custom_packs: list[tuple[str, list[dict[str, Any]]]] = []
    builtin_words_set: set[str] = set()
    content_updated_at = ""

    for note in notes_raw:
        nid = str(note["id"]).strip()
        if not nid:
            continue
        upd = _note_effective_ts(note)
        if upd:
            content_updated_at = _max_iso_ts(content_updated_at, upd)
        notes_meta.append(
            {
                "id": nid,
                "module": str(note.get("module") or mod_name),
                "title": str(note.get("title") or ""),
                "date": str(note.get("date") or ""),
                "updatedAt": str(note.get("updatedAt") or note.get("date") or ""),
            }
        )

    for card in kb_raw:
        kid = str(card["id"]).strip()
        if not kid:
            continue
        upd = _kb_effective_ts(card)
        if upd:
            content_updated_at = _max_iso_ts(content_updated_at, upd)
        knowledge_meta.append(
            {
                "id": kid,
                "module": str(card.get("module") or mod_name),
                "title": str(card.get("title") or ""),
                "type": str(card.get("type") or ""),
                "updatedAt": upd or str(card.get("updatedAt") or ""),
            }
        )

    for raw_pk in mod_data.get("packs") or []:
        if not isinstance(raw_pk, dict):
            continue
        pid = str(raw_pk.get("id") or "").strip()
        is_custom = pid.endswith("-CUSTOM")
        pk = build_mod.expand_pack_v3_tuple(raw_pk) if raw_pk.get("itemsFormat") == "v3-tuple" else raw_pk
        items = pk.get("items") or []
        if is_custom:
            clean_items: list[dict[str, Any]] = []
            for it in items:
                if not isinstance(it, dict) or not it.get("w"):
                    continue
                w = str(it["w"]).strip()
                if not w:
                    continue
                entry: dict[str, Any] = {
                    "mod": mod_name,
                    "w": w,
                    "m": str(it.get("m") or ""),
                    "k": str(it.get("k") or ("phrase" if " " in w else "word")),
                    "t": str(it.get("t") or "T1"),
                }
                for opt_k in ("f", "src", "tip"):
                    if isinstance(it.get(opt_k), str) and it[opt_k]:
                        entry[opt_k] = it[opt_k]
                if isinstance(it.get("usage"), dict) and it["usage"]:
                    entry["usage"] = copy.deepcopy(it["usage"])
                clean_items.append(entry)
            custom_packs.append((pid, clean_items))
        else:
            for it in items:
                if isinstance(it, dict):
                    w = it.get("w")
                    if isinstance(w, str) and w.strip():
                        builtin_words_set.add(w.strip().lower())
                elif isinstance(it, list) and it and isinstance(it[0], str) and it[0].strip():
                    builtin_words_set.add(it[0].strip().lower())

    entry_obj: dict[str, Any] = {
        "notes_meta": notes_meta,
        "knowledge_meta": knowledge_meta,
        "custom_packs": custom_packs,
        "builtin_words": frozenset(builtin_words_set),
        "content_updated_at": content_updated_at,
    }
    if len(_MODULE_SNAPSHOT_CACHE) >= 64:
        _MODULE_SNAPSHOT_CACHE.clear()
    _MODULE_SNAPSHOT_CACHE[key] = (mtime_ns, size_bytes, entry_obj)

    if len(_MODULE_CONTENT_CACHE) >= 32:
        _MODULE_CONTENT_CACHE.clear()
    _MODULE_CONTENT_CACHE[key] = (mtime_ns, size_bytes, (notes_raw, kb_raw))

    return entry_obj, size_bytes, mtime_ns


def _get_cached_clean_meta(meta_path: Path) -> tuple[dict[str, Any], bytes]:
    """Return `(mtime_ns, size)`-cached `(clean_meta, canonical_meta_utf8_bytes)` for fast snapshots."""
    st = meta_path.stat()
    mtime_ns = int(st.st_mtime_ns)
    size_bytes = int(st.st_size)
    key = _cache_path_key(meta_path)
    cached = _META_JSON_CACHE.get(key)
    if cached is not None and cached[0] == mtime_ns and cached[1] == size_bytes:
        return cached[2], cached[3]

    meta_raw = _load_json_dict(meta_path)
    clean_meta = _clean_meta_view(meta_raw)
    canonical_bytes = json.dumps(clean_meta, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    if len(_META_JSON_CACHE) >= 32:
        _META_JSON_CACHE.clear()
    _META_JSON_CACHE[key] = (mtime_ns, size_bytes, clean_meta, canonical_bytes)
    return clean_meta, canonical_bytes


def _get_module_cached_content(mod_name: str, mod_path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Return `(mtime_ns, size)`-cached full `(notes, knowledge)` lists for a module file."""
    try:
        st = mod_path.stat()
    except OSError:
        return [], []
    key = _cache_path_key(mod_path)
    mtime_ns = int(st.st_mtime_ns)
    size_bytes = int(st.st_size)
    cached = _MODULE_CONTENT_CACHE.get(key)
    if cached is not None and cached[0] == mtime_ns and cached[1] == size_bytes:
        return cached[2]
    _get_module_snapshot_cache_entry(mod_name, mod_path)
    cached = _MODULE_CONTENT_CACHE.get(key)
    if cached is not None and cached[0] == mtime_ns and cached[1] == size_bytes:
        return cached[2]
    return [], []


def _collect_builtin_pack_words(profile_dir: Path) -> dict[str, frozenset[str]]:
    """Return per-module frozenset of lowercased built-in (non-CUSTOM) pack words using mtime cache."""
    out: dict[str, frozenset[str]] = {}
    for mod_name in validate_mod.MODULES:
        mod_path = profile_dir / f"{mod_name}.json"
        snap, _, _ = _get_module_snapshot_cache_entry(mod_name, mod_path)
        out[mod_name] = snap["builtin_words"]
    return out


def _collect_builtin_pack_words_from_modules(module_files: dict[str, Any]) -> dict[str, frozenset[str]]:
    out: dict[str, frozenset[str]] = {}
    for mod_name in validate_mod.MODULES:
        mdata = module_files.get(mod_name)
        words: set[str] = set()
        if isinstance(mdata, dict):
            for raw_pk in mdata.get("packs") or []:
                if not isinstance(raw_pk, dict):
                    continue
                pid = str(raw_pk.get("id") or "").strip()
                if pid.endswith("-CUSTOM"):
                    continue
                pk = build_mod.expand_pack_v3_tuple(raw_pk) if raw_pk.get("itemsFormat") == "v3-tuple" else raw_pk
                for it in pk.get("items") or []:
                    if isinstance(it, dict) and isinstance(it.get("w"), str) and it["w"].strip():
                        words.add(it["w"].strip().lower())
        out[mod_name] = frozenset(words)
    return out


def _prune_deleted_custom_word_srs(
    meta_obj: dict[str, Any],
    builtin_words_by_mod: dict[str, frozenset[str]] | None,
) -> int:
    """Remove orphan SRS entries belonging to deletedCustomWords that are NOT in built-in packs."""
    if builtin_words_by_mod is None or not isinstance(meta_obj, dict):
        return 0
    srs_map = meta_obj.get("srs")
    if not isinstance(srs_map, dict) or not srs_map:
        return 0
    del_cw_keys = _extract_deleted_custom_keys(meta_obj.get("deletedCustomWords"))
    if not del_cw_keys:
        return 0

    purge_targets: set[str] = set()
    for mod_name, w_lower in del_cw_keys:
        if w_lower in builtin_words_by_mod.get(mod_name, frozenset()):
            continue
        purge_targets.add(f"w:{mod_name}:{w_lower}")
    if not purge_targets:
        return 0

    pruned = 0
    for k in list(srs_map.keys()):
        if isinstance(k, str) and k.lower() in purge_targets:
            srs_map.pop(k, None)
            pruned += 1
    return pruned


def _get_module_custom_pack_words(mod_path: Path) -> list[tuple[str, tuple[str, ...]]]:
    """Return cached `[(pack_id, (word_lower, ...))]` for PK-*-CUSTOM packs in a module file."""
    mod_name = mod_path.stem.lower()
    if mod_name in validate_mod.MODULES:
        snap, _, _ = _get_module_snapshot_cache_entry(mod_name, mod_path)
        return [
            (pid, tuple(str(it["w"]).strip().lower() for it in items if isinstance(it, dict) and it.get("w")))
            for pid, items in snap["custom_packs"]
        ]
    try:
        st = mod_path.stat()
    except OSError:
        return []
    key = str(mod_path.resolve())
    cached = _MODULE_CUSTOM_PACK_CACHE.get(key)
    if cached is not None and cached[0] == st.st_size and cached[1] == st.st_mtime_ns:
        return cached[2]

    packs_summary: list[tuple[str, tuple[str, ...]]] = []
    try:
        mod_data = _load_json_dict(mod_path)
        for raw_pk in mod_data.get("packs") or []:
            if not isinstance(raw_pk, dict):
                continue
            pid = str(raw_pk.get("id") or "").strip()
            if not pid.endswith("-CUSTOM"):
                continue
            pk = build_mod.expand_pack_v3_tuple(raw_pk)
            words: list[str] = []
            for it in pk.get("items") or []:
                if isinstance(it, dict) and isinstance(it.get("w"), str) and it["w"].strip():
                    words.append(it["w"].strip().lower())
            packs_summary.append((pid, tuple(words)))
    except Exception:
        return []

    if len(_MODULE_CUSTOM_PACK_CACHE) >= 64:
        _MODULE_CUSTOM_PACK_CACHE.clear()
    _MODULE_CUSTOM_PACK_CACHE[key] = (st.st_size, st.st_mtime_ns, packs_summary)
    return packs_summary


def _count_active_custom_words(profile_dir: Path, clean_meta: dict[str, Any]) -> int:
    """Fast mtime-cached count of active non-deleted custom words across all 4 modules."""
    del_cw_set = _extract_deleted_custom_keys(clean_meta.get("deletedCustomWords"))
    cleared_pack_set = {
        str(x).strip()
        for x in (clean_meta.get("clearedCustomPackIds") or [])
        if isinstance(x, str) and x.strip()
    }
    seen: set[tuple[str, str]] = set()
    for mod_name in validate_mod.MODULES:
        mod_path = profile_dir / f"{mod_name}.json"
        for pid, words in _get_module_custom_pack_words(mod_path):
            if pid in cleared_pack_set:
                continue
            for wk in words:
                sig = (mod_name, wk)
                if sig not in del_cw_set:
                    seen.add(sig)
    return len(seen)


def inspect_offline_html_stats(html_path: str | Path, *, use_cache: bool = True) -> dict[str, Any]:
    """Quickly inspect baked offline HTML (`dist/<profile>/ielts-notes.html`) meta progress.

    Supports both plaintext JSON and V22 `{"__z85":"..."}` compressed data stores.
    Never raises; returns safe empty stats on missing or unparseable files.
    """
    empty: dict[str, Any] = {
        "exists": False,
        "sizeBytes": 0,
        "srsCount": 0,
        "dailyDays": 0,
        "lastMeaningfulEditAt": "",
        "stateUpdatedAt": "",
    }
    if not html_path:
        return empty
    try:
        p = Path(html_path)
        if not p.is_file():
            return empty
        st = p.stat()
        size_bytes = int(st.st_size)
        mtime_ns = int(st.st_mtime_ns)
        cache_key = (str(p.resolve()), mtime_ns, size_bytes)
    except OSError:
        return empty

    if use_cache:
        cached = _HTML_STATS_CACHE.get(cache_key)
        if cached is not None:
            return dict(cached)

    fallback_existing: dict[str, Any] = {
        "exists": True,
        "sizeBytes": size_bytes,
        "srsCount": 0,
        "dailyDays": 0,
        "lastMeaningfulEditAt": "",
        "stateUpdatedAt": "",
    }
    try:
        raw = p.read_text(encoding="utf-8-sig", errors="replace")
        match = DATA_STORE_RE.search(raw)
        if not match:
            return fallback_existing
        parsed = json.loads(match.group(1).strip())
        if not isinstance(parsed, dict):
            return fallback_existing
        if set(parsed.keys()) == {"__z85"} and isinstance(parsed.get("__z85"), str):
            inflated = build_mod.decompress_z85_text(parsed["__z85"])
            parsed = json.loads(inflated)
        if not isinstance(parsed, dict):
            return fallback_existing
        meta = parsed.get("meta") if isinstance(parsed.get("meta"), dict) else {}
        srs = meta.get("srs") if isinstance(meta.get("srs"), dict) else {}
        daily_log = meta.get("dailyLog") if isinstance(meta.get("dailyLog"), dict) else {}
        result: dict[str, Any] = {
            "exists": True,
            "sizeBytes": size_bytes,
            "srsCount": len(srs),
            "dailyDays": _count_active_daily_days(daily_log),
            "lastMeaningfulEditAt": _valid_iso_ts(meta.get("lastMeaningfulEditAt")),
            "stateUpdatedAt": _ts_str(meta, "stateUpdatedAt", "lastUpdated"),
        }
        if len(_HTML_STATS_CACHE) >= 16:
            _HTML_STATS_CACHE.clear()
        _HTML_STATS_CACHE[cache_key] = dict(result)
        return result
    except Exception:
        return fallback_existing


def _compute_profile_etag(
    profile_dir: Path,
    clean_meta: dict[str, Any],
    *,
    meta_canonical_bytes: bytes | None = None,
    mod_stat_pairs: dict[str, tuple[int, int]] | None = None,
) -> str:
    """Compute a stable, fast 16-hex SHA-256 content ETag shared across snapshot & sync APIs."""
    h = hashlib.sha256()
    if meta_canonical_bytes is not None:
        h.update(meta_canonical_bytes)
    else:
        h.update(json.dumps(clean_meta, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8"))
    for mod_name in validate_mod.MODULES:
        if mod_stat_pairs is not None and mod_name in mod_stat_pairs:
            sz, mt = mod_stat_pairs[mod_name]
            h.update(f"|{mod_name}:{sz}:{mt}".encode("ascii"))
            continue
        mod_path = profile_dir / f"{mod_name}.json"
        try:
            st = mod_path.stat()
            h.update(f"|{mod_name}:{st.st_size}:{st.st_mtime_ns}".encode("ascii"))
        except OSError:
            h.update(f"|{mod_name}:0:0".encode("ascii"))
    return h.hexdigest()[:16]


def _load_json_dict(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        raise ValueError(f"Expected JSON object in {path}")
    return data


def _merge_meta_fields(
    existing_meta: dict[str, Any],
    inc_meta: dict[str, Any],
    *,
    re_present_note_ids: set[str] | None = None,
    re_present_kb_ids: set[str] | None = None,
    re_present_tip_ids: set[str] | None = None,
    re_added_cw_keys: set[tuple[str, str]] | None = None,
    re_present_custom_pack_ids: set[str] | None = None,
    profile_override: str | None = None,
    delta: bool = False,
    builtin_words_by_mod: dict[str, frozenset[str]] | None = None,
) -> tuple[dict[str, Any], bool, str, str]:
    """Deep-merge all V3–V23 meta fields into a copy of `existing_meta`.

    When `delta=True`, only keys explicitly supplied in `inc_meta` are merged (at entry/key level),
    guaranteeing disk SRS entries, history, and omitted optional fields are never dropped.

    Returns `(updated_meta, inc_is_newer, cur_ts, inc_ts)` without bumping `stateUpdatedAt` yet.
    """
    updated_meta = copy.deepcopy(existing_meta)
    inc = {k: v for k, v in inc_meta.items() if k != "delta"} if isinstance(inc_meta, dict) else {}

    cur_ts = _ts_str(updated_meta, "stateUpdatedAt", "lastUpdated")
    inc_ts = _ts_str(inc, "stateUpdatedAt", "lastUpdated")
    if not cur_ts or not inc_ts:
        inc_is_newer = True
    elif len(inc_ts) == 10 and len(cur_ts) > 10 and inc_ts == cur_ts[:10]:
        inc_is_newer = True
    else:
        inc_is_newer = inc_ts >= cur_ts

    if "masteredIds" in inc and isinstance(inc["masteredIds"], list):
        cur_m = updated_meta.get("masteredIds") if isinstance(updated_meta.get("masteredIds"), list) else []
        if inc_is_newer:
            updated_meta["masteredIds"] = list(dict.fromkeys(str(x) for x in inc["masteredIds"]))
        else:
            updated_meta["masteredIds"] = list(
                dict.fromkeys([str(x) for x in cur_m] + [str(x) for x in inc["masteredIds"]])
            )

    if isinstance(inc.get("srs"), dict):
        updated_meta["srs"] = _merge_srs(
            updated_meta.get("srs") or {}, inc["srs"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc.get("uiMemory"), dict):
        updated_meta["uiMemory"] = _merge_ui_memory(
            updated_meta.get("uiMemory") or {}, inc["uiMemory"], inc_is_newer=inc_is_newer
        )

    merged_srs_track = (
        (updated_meta.get("uiMemory") or {}).get("srsTodayTrack")
        if isinstance(updated_meta.get("uiMemory"), dict)
        else None
    )
    if isinstance(inc.get("dailyLog"), dict) or (
        isinstance(inc.get("uiMemory"), dict) and isinstance(inc["uiMemory"].get("srsTodayTrack"), dict)
    ):
        updated_meta["dailyLog"] = _merge_daily_log(
            updated_meta.get("dailyLog") or {},
            inc.get("dailyLog") if isinstance(inc.get("dailyLog"), dict) else {},
            inc_is_newer=inc_is_newer,
            srs_today_track=merged_srs_track,
        )

    if isinstance(inc.get("noteMemory"), dict):
        updated_meta["noteMemory"] = _merge_note_memory(
            updated_meta.get("noteMemory") or {}, inc["noteMemory"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc.get("speakingFeedback"), dict):
        nm = updated_meta.setdefault("noteMemory", {})
        for tid, fb in inc["speakingFeedback"].items():
            if not isinstance(fb, dict):
                continue
            entry = nm.setdefault(tid, {})
            entry["examinerFeedback"] = _merge_examiner_feedback_obj(
                entry.get("examinerFeedback"), fb, inc_is_newer
            )

    if isinstance(inc.get("kbMemory"), dict):
        updated_meta["kbMemory"] = _merge_timestamped_map(
            updated_meta.get("kbMemory") or {}, inc["kbMemory"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc.get("studyPlan"), dict):
        updated_meta["studyPlan"] = _merge_study_plan(
            updated_meta.get("studyPlan"), inc["studyPlan"], inc_is_newer=inc_is_newer, delta=delta
        )

    if isinstance(inc.get("mockHistory"), list):
        updated_meta["mockHistory"] = _merge_mock_history(
            updated_meta.get("mockHistory"), inc["mockHistory"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc.get("todayStats"), dict):
        cur_ts_obj = updated_meta.get("todayStats") if isinstance(updated_meta.get("todayStats"), dict) else {}
        inc_ts_obj = inc["todayStats"]
        if str(inc_ts_obj.get("date") or "") > str(cur_ts_obj.get("date") or ""):
            updated_meta["todayStats"] = copy.deepcopy(inc_ts_obj)
        elif str(inc_ts_obj.get("date") or "") == str(cur_ts_obj.get("date") or ""):
            updated_meta["todayStats"] = {
                "date": inc_ts_obj.get("date") or cur_ts_obj.get("date") or date.today().isoformat(),
                "done": max(int(cur_ts_obj.get("done") or 0), int(inc_ts_obj.get("done") or 0)),
                "correct": max(int(cur_ts_obj.get("correct") or 0), int(inc_ts_obj.get("correct") or 0)),
                "goal": int(inc_ts_obj.get("goal") or cur_ts_obj.get("goal") or 25),
            }

    merged_del_notes = _merge_id_tombstones(
        updated_meta.get("deletedNoteIds"),
        inc.get("deletedNoteIds"),
        re_present_ids=re_present_note_ids if inc_is_newer else set(),
    )
    if merged_del_notes:
        updated_meta["deletedNoteIds"] = merged_del_notes
    else:
        updated_meta.pop("deletedNoteIds", None)

    merged_del_kb = _merge_deleted_knowledge_ids(
        updated_meta.get("deletedKnowledgeIds"),
        inc.get("deletedKnowledgeIds"),
        re_present_ids=re_present_kb_ids if inc_is_newer else set(),
    )
    if merged_del_kb:
        updated_meta["deletedKnowledgeIds"] = merged_del_kb
    else:
        updated_meta.pop("deletedKnowledgeIds", None)

    merged_del_tips = _merge_id_tombstones(
        updated_meta.get("deletedTipIds"),
        inc.get("deletedTipIds"),
        re_present_ids=re_present_tip_ids if inc_is_newer else set(),
    )
    if merged_del_tips:
        updated_meta["deletedTipIds"] = merged_del_tips
    else:
        updated_meta.pop("deletedTipIds", None)

    merged_del_cw = _merge_deleted_custom(
        updated_meta.get("deletedCustomWords"),
        inc.get("deletedCustomWords"),
        re_added_keys=re_added_cw_keys if inc_is_newer else set(),
    )
    if merged_del_cw:
        updated_meta["deletedCustomWords"] = merged_del_cw
    else:
        updated_meta.pop("deletedCustomWords", None)

    merged_cleared_packs = _merge_id_tombstones(
        updated_meta.get("clearedCustomPackIds"),
        inc.get("clearedCustomPackIds"),
        re_present_ids=re_present_custom_pack_ids if inc_is_newer else set(),
    )
    if merged_cleared_packs:
        updated_meta["clearedCustomPackIds"] = merged_cleared_packs
    else:
        updated_meta.pop("clearedCustomPackIds", None)

    # Prune orphan SRS keys for deleted custom words that do not exist in built-in packs
    _prune_deleted_custom_word_srs(updated_meta, builtin_words_by_mod)

    if isinstance(inc.get("notebookId"), str) and inc["notebookId"].strip():
        updated_meta.setdefault("notebookId", inc["notebookId"].strip())
    if isinstance(inc.get("defaultTheme"), str) and inc["defaultTheme"] in validate_mod.VALID_THEMES:
        if inc_is_newer:
            updated_meta["defaultTheme"] = inc["defaultTheme"]

    # Merge `lastMeaningfulEditAt`: take max of valid non-empty timestamps from both sides;
    # only backfill when empty AND an actual learning-semantic mutation occurred.
    # Pure empty pings or no-op heartbeats NEVER advance `lastMeaningfulEditAt`.
    merged_lme = _max_iso_ts(existing_meta.get("lastMeaningfulEditAt"), inc.get("lastMeaningfulEditAt"))
    meaningful_meta_changed = _meaningful_meta_view(updated_meta) != _meaningful_meta_view(existing_meta)
    if not merged_lme and meaningful_meta_changed:
        merged_lme = _max_iso_ts(inc.get("stateUpdatedAt"), existing_meta.get("stateUpdatedAt")) or _utc_now_iso()
    if merged_lme:
        updated_meta["lastMeaningfulEditAt"] = merged_lme
    else:
        updated_meta.pop("lastMeaningfulEditAt", None)

    updated_meta["version"] = "3.0"
    if profile_override:
        updated_meta["profile"] = profile_override
    return updated_meta, inc_is_newer, cur_ts, inc_ts


def _custom_words_to_packs(custom_words: list[Any]) -> list[dict[str, Any]]:
    """Convert flat client `customWords` items `[{mod, w, m, ...}]` into `PK-*-CUSTOM` pack dicts."""
    grouped: dict[str, list[dict[str, Any]]] = {}
    for raw in custom_words:
        if not isinstance(raw, dict):
            continue
        mod = str(raw.get("mod") or raw.get("module") or "").strip().lower()
        w = str(raw.get("w") or "").strip()
        if mod not in validate_mod.MODULES or not w:
            continue
        raw_t = str(raw.get("t") or raw.get("tier") or "T1").strip()
        if raw_t not in validate_mod.VALID_PACK_TIERS:
            raw_t = "T1"
        raw_k = str(raw.get("k") or ("phrase" if " " in w else "word")).strip()
        if raw_k not in validate_mod.VALID_PACK_KINDS:
            raw_k = "phrase" if " " in w else "word"
        item: dict[str, Any] = {
            "w": w,
            "m": str(raw.get("m") or "").strip() or "（待补充释义）",
            "k": raw_k,
            "t": raw_t,
        }
        for opt_k in ("f", "src", "tip"):
            val = raw.get(opt_k)
            if isinstance(val, str) and val.strip():
                item[opt_k] = val
        if isinstance(raw.get("usage"), dict) and raw["usage"]:
            item["usage"] = copy.deepcopy(raw["usage"])
        grouped.setdefault(mod, []).append(item)

    packs: list[dict[str, Any]] = []
    for mod, items in grouped.items():
        prefix = _MODULE_PREFIX_MAP[mod]
        packs.append(
            {
                "id": f"PK-{prefix}-CUSTOM",
                "module": mod,
                "tier": "T1",
                "tierLabel": "自定义词袋",
                "part": "自定义词袋",
                "title": "自定义生词本",
                "items": items,
            }
        )
    return packs


def get_profile_state_snapshot(
    profile_dir: str | Path,
    include_content: bool = False,
    since: str | None = None,
    note_ids: set[str] | list[str] | None = None,
    kb_ids: set[str] | list[str] | None = None,
) -> dict[str, Any]:
    """Read and return authoritative merged client state snapshot + stable content ETag.

    Uses per-module `(mtime_ns, size)` caching so hot metadata snapshots run in <2ms without
    re-parsing multi-MiB module JSON files on disk. When `include_content=True`, also returns
    `notes` and `knowledge` (optionally filtered by `since` ISO timestamp and/or explicit IDs).
    """
    pdir = Path(profile_dir)
    meta_path = pdir / "meta.json"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Profile meta.json not found: {meta_path}")

    clean_meta, meta_canonical_bytes = _get_cached_clean_meta(meta_path)
    del_cw_set = _extract_deleted_custom_keys(clean_meta.get("deletedCustomWords"))
    del_note_set = {
        str(x).strip()
        for x in (clean_meta.get("deletedNoteIds") or [])
        if isinstance(x, str) and x.strip()
    }
    del_kb_set = {
        str(x).strip()
        for x in (clean_meta.get("deletedKnowledgeIds") or [])
        if isinstance(x, str) and x.strip()
    }
    cleared_pack_set = {
        str(x).strip()
        for x in (clean_meta.get("clearedCustomPackIds") or [])
        if isinstance(x, str) and x.strip()
    }

    custom_words: list[dict[str, Any]] = []
    seen_cw: set[tuple[str, str]] = set()
    notes_meta: list[dict[str, str]] = []
    knowledge_meta: list[dict[str, str]] = []
    content_updated_at = ""
    mod_stat_pairs: dict[str, tuple[int, int]] = {}

    for mod_name in validate_mod.MODULES:
        mod_path = pdir / f"{mod_name}.json"
        mod_snap, sz, mt = _get_module_snapshot_cache_entry(mod_name, mod_path)
        mod_stat_pairs[mod_name] = (sz, mt)
        if mod_snap["content_updated_at"]:
            content_updated_at = _max_iso_ts(content_updated_at, mod_snap["content_updated_at"])

        if del_note_set:
            notes_meta.extend(nm for nm in mod_snap["notes_meta"] if nm["id"] not in del_note_set)
        else:
            notes_meta.extend(mod_snap["notes_meta"])
        if del_kb_set:
            knowledge_meta.extend(km for km in mod_snap["knowledge_meta"] if km["id"] not in del_kb_set)
        else:
            knowledge_meta.extend(mod_snap["knowledge_meta"])
        for pid, items in mod_snap["custom_packs"]:
            if pid in cleared_pack_set:
                continue
            for entry in items:
                sig = (mod_name, entry["w"].lower())
                if sig in del_cw_set or sig in seen_cw:
                    continue
                seen_cw.add(sig)
                custom_words.append(dict(entry))

    summary = _meta_summary_stats(clean_meta, len(custom_words))
    result: dict[str, Any] = {
        "meta": clean_meta,
        "customWords": custom_words,
        "notesMeta": notes_meta,
        "knowledgeMeta": knowledge_meta,
        "contentUpdatedAt": content_updated_at,
        "stateUpdatedAt": _ts_str(clean_meta, "stateUpdatedAt", "lastUpdated"),
        "notebookId": str(clean_meta.get("notebookId") or ""),
        "etag": _compute_profile_etag(
            pdir,
            clean_meta,
            meta_canonical_bytes=meta_canonical_bytes,
            mod_stat_pairs=mod_stat_pairs,
        ),
        **summary,
    }

    if include_content:
        since_ts = _valid_iso_ts(since) if since else ""
        want_note_ids = {str(x).strip() for x in (note_ids or []) if isinstance(x, str) and x.strip()}
        want_kb_ids = {str(x).strip() for x in (kb_ids or []) if isinstance(x, str) and x.strip()}
        has_filter = bool(since_ts or want_note_ids or want_kb_ids)
        notes_out: list[dict[str, Any]] = []
        kb_out: list[dict[str, Any]] = []

        for mod_name in validate_mod.MODULES:
            mod_path = pdir / f"{mod_name}.json"
            mod_notes, mod_kb = _get_module_cached_content(mod_name, mod_path)
            for note in mod_notes:
                nid = str(note.get("id") or "").strip()
                if not nid or nid in del_note_set:
                    continue
                if not has_filter:
                    notes_out.append(copy.deepcopy(note))
                elif nid in want_note_ids:
                    notes_out.append(copy.deepcopy(note))
                elif since_ts:
                    nts = _note_effective_ts(note)
                    if nts and _iso_compare(nts, since_ts) > 0:
                        notes_out.append(copy.deepcopy(note))

            for card in mod_kb:
                kid = str(card.get("id") or "").strip()
                if not kid or kid in del_kb_set:
                    continue
                if not has_filter:
                    kb_out.append(copy.deepcopy(card))
                elif kid in want_kb_ids:
                    kb_out.append(copy.deepcopy(card))
                elif since_ts:
                    kts = _kb_effective_ts(card)
                    if kts and _iso_compare(kts, since_ts) > 0:
                        kb_out.append(copy.deepcopy(card))

        result["notes"] = notes_out
        result["knowledge"] = kb_out

    return result


def sync_meta_fast_path(
    profile_dir: str | Path,
    incoming_meta: dict[str, Any],
    *,
    delta: bool = False,
) -> dict[str, Any]:
    """Meta-only fast path (<10ms): reads/deep-merges/atomically writes ONLY `meta.json`.

    Supports `delta=True` (or `{"delta": true, "meta": {...}}`) for compact dirty-key merges
    without dropping disk SRS keys, history records, or omitted optional fields.
    """
    pdir = Path(profile_dir)
    meta_path = pdir / "meta.json"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Profile meta.json not found: {meta_path}")

    existing_meta = _load_json_dict(meta_path)
    inc = incoming_meta if isinstance(incoming_meta, dict) else {}
    is_delta = bool(delta or inc.get("delta") is True)
    if isinstance(inc.get("meta"), dict) and set(inc.keys()) <= {
        "meta",
        "token",
        "delta",
        "contentDelta",
        "contentChanged",
        "returnMeta",
        "baseEtag",
    }:
        inc = inc["meta"]
        if inc.get("delta") is True:
            is_delta = True

    builtin_words_by_mod = _collect_builtin_pack_words(pdir)
    updated_meta, _inc_is_newer, cur_ts, inc_ts = _merge_meta_fields(
        existing_meta,
        inc,
        delta=is_delta,
        builtin_words_by_mod=builtin_words_by_mod,
    )
    changed = _meta_semantic_view(updated_meta) != _meta_semantic_view(existing_meta)
    if changed:
        updated_meta["lastUpdated"] = max(
            str(existing_meta.get("lastUpdated") or ""),
            str(inc.get("lastUpdated") or ""),
            date.today().isoformat(),
        )
        updated_meta["stateUpdatedAt"] = max(cur_ts, inc_ts, _utc_now_iso())
        _write_json_file(meta_path, updated_meta)
        final_meta = updated_meta
    else:
        final_meta = existing_meta

    clean_meta = _clean_meta_view(final_meta)
    custom_words = _collect_active_custom_words_cached(pdir, clean_meta)
    summary = _meta_summary_stats(clean_meta, len(custom_words))
    res: dict[str, Any] = {
        "meta": clean_meta,
        "stateUpdatedAt": _ts_str(clean_meta, "stateUpdatedAt", "lastUpdated"),
        "etag": _compute_profile_etag(pdir, clean_meta),
        "changed": changed,
        "delta": is_delta,
        **summary,
    }
    if not is_delta:
        res["customWords"] = custom_words
    return res


def _collect_active_custom_words_cached(profile_dir: Path, clean_meta: dict[str, Any]) -> list[dict[str, Any]]:
    del_cw_set = _extract_deleted_custom_keys(clean_meta.get("deletedCustomWords"))
    cleared_pack_set = {
        str(x).strip()
        for x in (clean_meta.get("clearedCustomPackIds") or [])
        if isinstance(x, str) and x.strip()
    }
    out: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for mod_name in validate_mod.MODULES:
        mod_snap, _, _ = _get_module_snapshot_cache_entry(mod_name, profile_dir / f"{mod_name}.json")
        for pid, items in mod_snap["custom_packs"]:
            if pid in cleared_pack_set:
                continue
            for entry in items:
                sig = (mod_name, entry["w"].lower())
                if sig in del_cw_set or sig in seen:
                    continue
                seen.add(sig)
                out.append(dict(entry))
    return out


def _validate_modified_modules(
    profile_dir: Path,
    updated_mod_payloads: dict[str, dict[str, Any]],
) -> list[str]:
    """Validate all modified module payloads with validate_mod before touching disk."""
    errors: list[str] = []
    seen_note_ids: set[str] = set()
    seen_kb_ids: set[str] = set()
    seen_pack_ids: set[str] = set()

    # Seed IDs from unchanged modules via cached metadata so cross-module duplicates are caught too
    for mod_name in validate_mod.MODULES:
        if mod_name in updated_mod_payloads:
            continue
        mod_snap, _, _ = _get_module_snapshot_cache_entry(mod_name, profile_dir / f"{mod_name}.json")
        for nm in mod_snap["notes_meta"]:
            seen_note_ids.add(nm["id"])
        for km in mod_snap["knowledge_meta"]:
            seen_kb_ids.add(km["id"])
        for pid, _ in mod_snap["custom_packs"]:
            seen_pack_ids.add(pid)

    for mod_name in sorted(updated_mod_payloads.keys()):
        mdata = updated_mod_payloads[mod_name]
        mctx = f"{mod_name}.json"
        notes = mdata.get("notes")
        if not isinstance(notes, list):
            errors.append(f"{mctx}.notes: required list")
        else:
            for idx, note in enumerate(notes):
                validate_mod.validate_note(
                    note,
                    f"{mctx} -> notes[{idx}]",
                    seen_note_ids,
                    errors,
                    expected_module=mod_name,
                )

        knowledge = mdata.get("knowledge")
        if not isinstance(knowledge, list):
            errors.append(f"{mctx}.knowledge: required list")
        else:
            for idx, card in enumerate(knowledge):
                validate_mod.validate_knowledge(
                    card,
                    f"{mctx} -> knowledge[{idx}]",
                    seen_kb_ids,
                    errors,
                    expected_module=mod_name,
                )

        if "packs" in mdata:
            packs = mdata.get("packs")
            if not isinstance(packs, list):
                errors.append(f"{mctx}.packs: must be a list")
            else:
                for idx, pack in enumerate(packs):
                    validate_mod.validate_pack(
                        pack,
                        f"{mctx} -> packs[{idx}]",
                        seen_pack_ids,
                        errors,
                        expected_module=mod_name,
                    )
    return errors


def sync_content_and_meta(
    profile_dir: str | Path,
    payload: dict[str, Any],
    *,
    delta: bool = False,
) -> dict[str, Any]:
    """Deep-merge meta + validate + selectively atomically update only changed module JSON files."""
    pdir = Path(profile_dir)
    meta_path = pdir / "meta.json"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Profile meta.json not found: {meta_path}")

    existing_meta = _load_json_dict(meta_path)
    data = payload if isinstance(payload, dict) else {}
    is_delta = bool(delta or data.get("delta") is True or data.get("contentDelta") is True)
    inc_meta = data.get("meta") if isinstance(data.get("meta"), dict) else {}
    inc_notes_list = data.get("notes") if isinstance(data.get("notes"), list) else []
    inc_kb_list = data.get("knowledge") if isinstance(data.get("knowledge"), list) else []
    inc_packs_raw = list(data.get("packs") if isinstance(data.get("packs"), list) else [])
    inc_custom_words = data.get("customWords") if isinstance(data.get("customWords"), list) else []

    # Pre-validate incoming content envelopes so invalid modules/IDs are rejected cleanly (400) before merge
    pre_errors: list[str] = []
    for idx, n in enumerate(inc_notes_list):
        if not isinstance(n, dict):
            pre_errors.append(f"notes[{idx}]: must be an object")
            continue
        mod = n.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULES:
            pre_errors.append(f"notes[{idx}].module: required value in {list(validate_mod.MODULES)}, got {mod!r}")
        nid = n.get("id")
        if not isinstance(nid, str) or not validate_mod.NOTE_ID_RE.match(nid.strip()):
            pre_errors.append(f"notes[{idx}].id: {nid!r} must match ^[WSLR]-\\d{{3,}}$")
    for idx, c in enumerate(inc_kb_list):
        if not isinstance(c, dict):
            pre_errors.append(f"knowledge[{idx}]: must be an object")
            continue
        mod = c.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULES:
            pre_errors.append(f"knowledge[{idx}].module: required value in {list(validate_mod.MODULES)}, got {mod!r}")
        kid = c.get("id")
        if not isinstance(kid, str) or not validate_mod.KB_ID_RE.match(kid.strip()):
            pre_errors.append(f"knowledge[{idx}].id: {kid!r} must match ^KB-[WSLR]-(?:\\d{{2,}}|TIPS)$")
    for idx, raw_pk in enumerate(inc_packs_raw):
        if not isinstance(raw_pk, dict):
            pre_errors.append(f"packs[{idx}]: must be an object")
            continue
        pid = str(raw_pk.get("id") or "").strip()
        mod = raw_pk.get("module")
        if pid.endswith("-CUSTOM"):
            if not isinstance(mod, str) or mod not in validate_mod.MODULES:
                pre_errors.append(f"packs[{idx}].module: required value in {list(validate_mod.MODULES)}, got {mod!r}")
            elif not validate_mod.PACK_ID_RE.match(pid):
                pre_errors.append(f"packs[{idx}].id: {pid!r} must match ^PK-[WSLR]-(?:\\d{{2,}}|CUSTOM)$")
    if pre_errors:
        raise SyncValidationError(pre_errors)

    if inc_custom_words:
        inc_packs_raw.extend(_custom_words_to_packs(inc_custom_words))

    inc_note_ids = {
        str(n["id"]).strip()
        for n in inc_notes_list
        if isinstance(n, dict) and isinstance(n.get("id"), str) and n["id"].strip()
    }
    inc_del_note_set = {
        x.strip() for x in (inc_meta.get("deletedNoteIds") or []) if isinstance(x, str) and x.strip()
    }
    inc_kb_ids = {
        str(c["id"]).strip()
        for c in inc_kb_list
        if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"].strip()
    }
    inc_del_kb_set = {
        x.strip() for x in (inc_meta.get("deletedKnowledgeIds") or []) if isinstance(x, str) and x.strip()
    }
    inc_tip_ids: set[str] = set()
    for card in inc_kb_list:
        if isinstance(card, dict) and card.get("type") == "tips" and isinstance(card.get("items"), list):
            for it in card["items"]:
                if isinstance(it, dict) and isinstance(it.get("id"), str) and it["id"].strip():
                    inc_tip_ids.add(it["id"].strip())
    inc_del_tip_set = {
        x.strip() for x in (inc_meta.get("deletedTipIds") or []) if isinstance(x, str) and x.strip()
    }

    expanded_inc_custom_packs: list[dict[str, Any]] = []
    inc_custom_word_keys: set[tuple[str, str]] = set()
    inc_nonempty_custom_pack_ids: set[str] = set()
    for raw_pk in inc_packs_raw:
        if not isinstance(raw_pk, dict):
            continue
        pk = build_mod.expand_pack_v3_tuple(raw_pk)
        pid = str(pk.get("id") or "").strip()
        mod = pk.get("module")
        if not pid.endswith("-CUSTOM") or mod not in validate_mod.MODULES:
            continue
        expanded_inc_custom_packs.append(pk)
        valid_w_count = 0
        for it in pk.get("items") or []:
            if isinstance(it, dict) and isinstance(it.get("w"), str) and it["w"].strip():
                inc_custom_word_keys.add((mod, it["w"].strip().lower()))
                valid_w_count += 1
        if valid_w_count > 0:
            inc_nonempty_custom_pack_ids.add(pid)

    inc_del_cw_keys = _extract_deleted_custom_keys(inc_meta.get("deletedCustomWords"))
    inc_cleared_pack_set = {
        x.strip() for x in (inc_meta.get("clearedCustomPackIds") or []) if isinstance(x, str) and x.strip()
    }

    builtin_words_by_mod = _collect_builtin_pack_words(pdir)
    updated_meta, inc_is_newer, cur_ts, inc_ts = _merge_meta_fields(
        existing_meta,
        inc_meta,
        re_present_note_ids=(inc_note_ids - inc_del_note_set),
        re_present_kb_ids=(inc_kb_ids - inc_del_kb_set),
        re_present_tip_ids=(inc_tip_ids - inc_del_tip_set),
        re_added_cw_keys=(inc_custom_word_keys - inc_del_cw_keys),
        re_present_custom_pack_ids=(inc_nonempty_custom_pack_ids - inc_cleared_pack_set),
        delta=is_delta,
        builtin_words_by_mod=builtin_words_by_mod,
    )

    candidate_mods: set[str] = set()
    for n in inc_notes_list:
        if isinstance(n, dict) and n.get("module") in validate_mod.MODULES:
            candidate_mods.add(n["module"])
    for c in inc_kb_list:
        if isinstance(c, dict) and c.get("module") in validate_mod.MODULES:
            candidate_mods.add(c["module"])
    for pk in expanded_inc_custom_packs:
        if pk.get("module") in validate_mod.MODULES:
            candidate_mods.add(pk["module"])

    del_note_set = set(updated_meta.get("deletedNoteIds") or [])
    del_kb_set = set(updated_meta.get("deletedKnowledgeIds") or [])
    del_tip_set = set(updated_meta.get("deletedTipIds") or [])
    del_cw_set = _extract_deleted_custom_keys(updated_meta.get("deletedCustomWords"))
    cleared_pack_set = set(updated_meta.get("clearedCustomPackIds") or [])

    if (
        inc_del_note_set
        or inc_del_kb_set
        or inc_del_tip_set
        or inc_del_cw_keys
        or inc_cleared_pack_set
        or del_note_set != set(existing_meta.get("deletedNoteIds") or [])
        or del_kb_set != set(existing_meta.get("deletedKnowledgeIds") or [])
        or del_tip_set != set(existing_meta.get("deletedTipIds") or [])
        or del_cw_set != _extract_deleted_custom_keys(existing_meta.get("deletedCustomWords"))
        or cleared_pack_set != set(existing_meta.get("clearedCustomPackIds") or [])
    ):
        candidate_mods.update(validate_mod.MODULES)

    changed_modules: list[str] = []
    updated_mod_payloads: dict[str, dict[str, Any]] = {}
    sync_now_iso = _utc_now_iso()

    for mod_name in sorted(candidate_mods):
        mod_path = pdir / f"{mod_name}.json"
        orig_mod = _load_json_dict(mod_path) if mod_path.is_file() else {"notes": [], "knowledge": [], "packs": []}
        cur_mod = copy.deepcopy(orig_mod)

        # Notes deletions + additions/updates
        if del_note_set and isinstance(cur_mod.get("notes"), list):
            cur_mod["notes"] = [
                n
                for n in cur_mod["notes"]
                if not (isinstance(n, dict) and str(n.get("id") or "").strip() in del_note_set)
            ]
        for note in inc_notes_list:
            if not isinstance(note, dict) or note.get("module") != mod_name:
                continue
            nid = str(note.get("id") or "").strip()
            if not nid or nid in del_note_set:
                continue
            mod_notes = cur_mod.setdefault("notes", [])
            existing_idx = next((i for i, x in enumerate(mod_notes) if isinstance(x, dict) and x.get("id") == nid), -1)
            if existing_idx < 0:
                new_note = copy.deepcopy(note)
                if not _valid_iso_ts(new_note.get("updatedAt")):
                    new_note["updatedAt"] = sync_now_iso
                mod_notes.append(new_note)
            else:
                cur_note = mod_notes[existing_idx]
                c_note_ts = _valid_iso_ts(cur_note.get("updatedAt"))
                i_note_ts = _valid_iso_ts(note.get("updatedAt"))
                if c_note_ts and i_note_ts:
                    note_inc_wins = _iso_compare(i_note_ts, c_note_ts) >= 0
                else:
                    note_inc_wins = inc_is_newer
                if note_inc_wins:
                    cur_body = {k: v for k, v in cur_note.items() if k != "updatedAt"}
                    inc_body = {k: v for k, v in note.items() if k != "updatedAt"}
                    content_changed = cur_body != inc_body
                    ts_advanced = bool(i_note_ts) and _iso_compare(i_note_ts, c_note_ts) > 0
                    if content_changed or ts_advanced:
                        repl_note = copy.deepcopy(note)
                        if content_changed:
                            c_ref_ts = _note_effective_ts(cur_note)
                            if i_note_ts and _iso_compare(i_note_ts, c_ref_ts) > 0:
                                repl_note["updatedAt"] = i_note_ts
                            else:
                                repl_note["updatedAt"] = _next_monotonic_iso(
                                    c_ref_ts, i_note_ts, now_iso=sync_now_iso
                                )
                        elif not _valid_iso_ts(repl_note.get("updatedAt")):
                            repl_note["updatedAt"] = sync_now_iso
                        mod_notes[existing_idx] = repl_note

        # Knowledge & tips deletions + merges
        if del_kb_set and isinstance(cur_mod.get("knowledge"), list):
            cur_mod["knowledge"] = [
                c for c in cur_mod["knowledge"] if not (isinstance(c, dict) and c.get("id") in del_kb_set)
            ]
        if del_tip_set and isinstance(cur_mod.get("knowledge"), list):
            for card in cur_mod["knowledge"]:
                if isinstance(card, dict) and card.get("type") == "tips" and isinstance(card.get("items"), list):
                    card["items"] = [
                        it
                        for it in card["items"]
                        if not (isinstance(it, dict) and str(it.get("id") or "").strip() in del_tip_set)
                    ]
        for card in inc_kb_list:
            if not isinstance(card, dict) or card.get("module") != mod_name:
                continue
            kid = str(card.get("id") or "").strip()
            if not kid or kid in del_kb_set:
                continue
            mod_kb = cur_mod.setdefault("knowledge", [])
            existing_idx = next((i for i, x in enumerate(mod_kb) if isinstance(x, dict) and x.get("id") == kid), -1)
            if existing_idx < 0:
                new_card = copy.deepcopy(card)
                if new_card.get("type") == "tips" and isinstance(new_card.get("items"), list) and del_tip_set:
                    new_card["items"] = [
                        it
                        for it in new_card["items"]
                        if not (isinstance(it, dict) and str(it.get("id") or "").strip() in del_tip_set)
                    ]
                if not _valid_iso_ts(new_card.get("updatedAt")):
                    new_card["updatedAt"] = sync_now_iso
                mod_kb.append(new_card)
            else:
                cur_card = mod_kb[existing_idx]
                if cur_card.get("type") == "tips" and card.get("type") == "tips":
                    merged_tips = _merge_tips_card(
                        cur_card, card, inc_is_newer=inc_is_newer, deleted_tip_ids=del_tip_set
                    )
                    if merged_tips != cur_card:
                        if not _valid_iso_ts(merged_tips.get("updatedAt")):
                            merged_tips["updatedAt"] = sync_now_iso
                        mod_kb[existing_idx] = merged_tips
                else:
                    c_sec = _iso_to_epoch_sec(cur_card.get("updatedAt"))
                    i_sec = _iso_to_epoch_sec(card.get("updatedAt"))
                    c_str = _ts_str(cur_card, "updatedAt")
                    i_str = _ts_str(card, "updatedAt")
                    if c_sec != i_sec:
                        card_inc_wins = i_sec > c_sec
                    elif c_str != i_str:
                        card_inc_wins = i_str > c_str
                    else:
                        card_inc_wins = inc_is_newer
                    if card_inc_wins and cur_card != card:
                        repl_card = copy.deepcopy(card)
                        if not _valid_iso_ts(repl_card.get("updatedAt")):
                            repl_card["updatedAt"] = sync_now_iso
                        mod_kb[existing_idx] = repl_card

        # Custom pack deletions & merges
        if (del_cw_set or cleared_pack_set) and isinstance(cur_mod.get("packs"), list):
            new_packs: list[dict[str, Any]] = []
            for pk in cur_mod["packs"]:
                if not isinstance(pk, dict):
                    new_packs.append(pk)
                    continue
                pid = str(pk.get("id") or "").strip()
                if not pid.endswith("-CUSTOM"):
                    new_packs.append(pk)
                    continue
                if pid in cleared_pack_set and pid not in inc_nonempty_custom_pack_ids:
                    continue
                kept_items = [
                    it
                    for it in (pk.get("items") or [])
                    if isinstance(it, dict)
                    and it.get("w")
                    and (mod_name, str(it["w"]).strip().lower()) not in del_cw_set
                ]
                if kept_items:
                    pk["items"] = kept_items
                    new_packs.append(pk)
            cur_mod["packs"] = new_packs

        for pk in expanded_inc_custom_packs:
            if pk.get("module") != mod_name:
                continue
            pid = str(pk.get("id") or "").strip()
            mod_packs = cur_mod.setdefault("packs", [])
            cur_pk = next((p for p in mod_packs if isinstance(p, dict) and p.get("id") == pid), None)
            inc_items = [
                copy.deepcopy(it)
                for it in (pk.get("items") or [])
                if isinstance(it, dict)
                and it.get("w")
                and (mod_name, str(it["w"]).strip().lower()) not in del_cw_set
            ]
            if cur_pk is None:
                if inc_items:
                    new_pk = copy.deepcopy(pk)
                    new_pk["items"] = inc_items
                    mod_packs.insert(0, new_pk)
            else:
                merged_items: list[dict[str, Any]] = []
                seen_w: set[str] = set()
                for it in inc_items + (cur_pk.get("items") or []):
                    if not isinstance(it, dict) or not it.get("w"):
                        continue
                    wk = str(it["w"]).strip().lower()
                    if (mod_name, wk) in del_cw_set or wk in seen_w:
                        continue
                    seen_w.add(wk)
                    merged_items.append(copy.deepcopy(it))
                if merged_items:
                    cur_pk["items"] = merged_items
                else:
                    cur_mod["packs"] = [p for p in mod_packs if p.get("id") != pid]

        if cur_mod != orig_mod:
            changed_modules.append(mod_name)
            updated_mod_payloads[mod_name] = cur_mod

    # Validate all modified module payloads BEFORE writing a single file to disk!
    if updated_mod_payloads:
        val_errors = _validate_modified_modules(pdir, updated_mod_payloads)
        if val_errors:
            raise SyncValidationError(val_errors)

    # Always advance `lastMeaningfulEditAt` when module content (notes/knowledge/customWords) actually changed
    if changed_modules:
        updated_meta["lastMeaningfulEditAt"] = _max_iso_ts(
            updated_meta.get("lastMeaningfulEditAt"),
            inc_meta.get("lastMeaningfulEditAt"),
            inc_meta.get("stateUpdatedAt"),
            sync_now_iso,
        )

    meta_changed = _meta_semantic_view(updated_meta) != _meta_semantic_view(existing_meta)
    for mod_name in changed_modules:
        _write_json_file(pdir / f"{mod_name}.json", updated_mod_payloads[mod_name])

    if meta_changed or changed_modules:
        updated_meta["lastUpdated"] = max(
            str(existing_meta.get("lastUpdated") or ""),
            str(inc_meta.get("lastUpdated") or ""),
            date.today().isoformat(),
        )
        updated_meta["stateUpdatedAt"] = max(cur_ts, inc_ts, sync_now_iso)
        _write_json_file(meta_path, updated_meta)
        final_meta = updated_meta
    else:
        final_meta = existing_meta

    clean_meta = _clean_meta_view(final_meta)
    custom_words = _collect_active_custom_words_cached(pdir, clean_meta)
    summary = _meta_summary_stats(clean_meta, len(custom_words))
    return {
        "meta": clean_meta,
        "customWords": custom_words,
        "stateUpdatedAt": _ts_str(clean_meta, "stateUpdatedAt", "lastUpdated"),
        "etag": _compute_profile_etag(pdir, clean_meta),
        "changedModules": changed_modules,
        "changed": bool(meta_changed or changed_modules),
        "delta": is_delta,
        **summary,
    }


def sync_state(
    backup_path: Path,
    profile: str,
    data_dir: Path | None = None,
    meta_only: bool = False,
    dry_run: bool = False,
) -> tuple[bool, list[str], dict[str, Any]]:
    """Merge browser backup JSON/HTML state losslessly into data/<profile>/."""
    backup, load_err = _load_backup_payload(backup_path)
    if load_err or backup is None:
        return False, [load_err or "Failed to parse backup"], {}

    meta_raw, module_files, disk_errors = validate_mod.load_profile_from_disk(profile, data_dir=data_dir)
    if disk_errors or meta_raw is None:
        return False, disk_errors or [f"Failed to load profile '{profile}'"], {}

    updated_meta = copy.deepcopy(meta_raw)
    updated_modules = copy.deepcopy(module_files)
    inc_meta = backup.get("meta") if isinstance(backup.get("meta"), dict) else {}

    cur_ts = _ts_str(updated_meta, "stateUpdatedAt", "lastUpdated")
    inc_ts = _ts_str(inc_meta, "stateUpdatedAt", "lastUpdated")
    if not cur_ts or not inc_ts:
        inc_is_newer = True
    elif len(inc_ts) == 10 and len(cur_ts) > 10 and inc_ts == cur_ts[:10]:
        inc_is_newer = True
    else:
        inc_is_newer = inc_ts >= cur_ts

    # 1. Merge V3 lean meta state fields
    if "masteredIds" in inc_meta and isinstance(inc_meta["masteredIds"], list):
        cur_m = updated_meta.get("masteredIds") if isinstance(updated_meta.get("masteredIds"), list) else []
        if inc_is_newer:
            updated_meta["masteredIds"] = list(dict.fromkeys(str(x) for x in inc_meta["masteredIds"]))
        else:
            updated_meta["masteredIds"] = list(
                dict.fromkeys([str(x) for x in cur_m] + [str(x) for x in inc_meta["masteredIds"]])
            )

    if isinstance(inc_meta.get("srs"), dict):
        updated_meta["srs"] = _merge_srs(
            updated_meta.get("srs") or {}, inc_meta["srs"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc_meta.get("uiMemory"), dict):
        updated_meta["uiMemory"] = _merge_ui_memory(
            updated_meta.get("uiMemory") or {}, inc_meta["uiMemory"], inc_is_newer=inc_is_newer
        )

    merged_srs_track = (
        (updated_meta.get("uiMemory") or {}).get("srsTodayTrack")
        if isinstance(updated_meta.get("uiMemory"), dict)
        else None
    )
    if isinstance(inc_meta.get("dailyLog"), dict) or (
        isinstance(inc_meta.get("uiMemory"), dict) and isinstance(inc_meta["uiMemory"].get("srsTodayTrack"), dict)
    ):
        updated_meta["dailyLog"] = _merge_daily_log(
            updated_meta.get("dailyLog") or {},
            inc_meta.get("dailyLog") if isinstance(inc_meta.get("dailyLog"), dict) else {},
            inc_is_newer=inc_is_newer,
            srs_today_track=merged_srs_track,
        )

    if isinstance(inc_meta.get("noteMemory"), dict):
        updated_meta["noteMemory"] = _merge_note_memory(
            updated_meta.get("noteMemory") or {}, inc_meta["noteMemory"], inc_is_newer=inc_is_newer
        )

    # Migrate legacy speakingFeedback into minimal noteMemory[topicId].examinerFeedback
    if isinstance(inc_meta.get("speakingFeedback"), dict):
        nm = updated_meta.setdefault("noteMemory", {})
        for tid, fb in inc_meta["speakingFeedback"].items():
            if not isinstance(fb, dict):
                continue
            entry = nm.setdefault(tid, {})
            entry["examinerFeedback"] = _merge_examiner_feedback_obj(
                entry.get("examinerFeedback"), fb, inc_is_newer
            )

    if isinstance(inc_meta.get("kbMemory"), dict):
        updated_meta["kbMemory"] = _merge_timestamped_map(
            updated_meta.get("kbMemory") or {}, inc_meta["kbMemory"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc_meta.get("studyPlan"), dict):
        updated_meta["studyPlan"] = _merge_study_plan(
            updated_meta.get("studyPlan"), inc_meta["studyPlan"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc_meta.get("mockHistory"), list):
        updated_meta["mockHistory"] = _merge_mock_history(
            updated_meta.get("mockHistory"), inc_meta["mockHistory"], inc_is_newer=inc_is_newer
        )

    if isinstance(inc_meta.get("todayStats"), dict):
        cur_ts_obj = updated_meta.get("todayStats") if isinstance(updated_meta.get("todayStats"), dict) else {}
        inc_ts_obj = inc_meta["todayStats"]
        if str(inc_ts_obj.get("date") or "") > str(cur_ts_obj.get("date") or ""):
            updated_meta["todayStats"] = copy.deepcopy(inc_ts_obj)
        elif str(inc_ts_obj.get("date") or "") == str(cur_ts_obj.get("date") or ""):
            updated_meta["todayStats"] = {
                "date": inc_ts_obj.get("date") or cur_ts_obj.get("date") or date.today().isoformat(),
                "done": max(int(cur_ts_obj.get("done") or 0), int(inc_ts_obj.get("done") or 0)),
                "correct": max(int(cur_ts_obj.get("correct") or 0), int(inc_ts_obj.get("correct") or 0)),
                "goal": int(inc_ts_obj.get("goal") or cur_ts_obj.get("goal") or 25),
            }

    inc_notes_list = backup.get("notes") if isinstance(backup.get("notes"), list) else []
    inc_kb_list = backup.get("knowledge") if isinstance(backup.get("knowledge"), list) else []
    inc_packs_list = backup.get("packs") if isinstance(backup.get("packs"), list) else []

    # Collect active IDs / custom words present in incoming payload so restorations clear old disk tombstones
    inc_note_ids: set[str] = {
        str(n["id"]).strip()
        for n in inc_notes_list
        if isinstance(n, dict) and isinstance(n.get("id"), str) and n["id"].strip()
    }
    inc_del_note_set: set[str] = {
        x.strip()
        for x in (inc_meta.get("deletedNoteIds") or [])
        if isinstance(x, str) and x.strip()
    }
    re_present_note_ids = (inc_note_ids - inc_del_note_set) if inc_is_newer else set()
    merged_del_notes = _merge_id_tombstones(
        updated_meta.get("deletedNoteIds"),
        inc_meta.get("deletedNoteIds"),
        re_present_ids=re_present_note_ids,
    )
    if merged_del_notes:
        updated_meta["deletedNoteIds"] = merged_del_notes
    else:
        updated_meta.pop("deletedNoteIds", None)

    inc_kb_ids: set[str] = {
        str(c["id"]).strip()
        for c in inc_kb_list
        if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"].strip()
    }
    inc_del_kb_set: set[str] = {
        x.strip()
        for x in (inc_meta.get("deletedKnowledgeIds") or [])
        if isinstance(x, str) and x.strip()
    }
    re_present_kb_ids = (inc_kb_ids - inc_del_kb_set) if inc_is_newer else set()
    merged_del_kb = _merge_deleted_knowledge_ids(
        updated_meta.get("deletedKnowledgeIds"),
        inc_meta.get("deletedKnowledgeIds"),
        re_present_ids=re_present_kb_ids,
    )
    if merged_del_kb:
        updated_meta["deletedKnowledgeIds"] = merged_del_kb
    else:
        updated_meta.pop("deletedKnowledgeIds", None)

    inc_tip_ids: set[str] = set()
    for card in inc_kb_list:
        if isinstance(card, dict) and card.get("type") == "tips" and isinstance(card.get("items"), list):
            for it in card["items"]:
                if isinstance(it, dict) and isinstance(it.get("id"), str) and it["id"].strip():
                    inc_tip_ids.add(it["id"].strip())
    inc_del_tip_set: set[str] = {
        x.strip()
        for x in (inc_meta.get("deletedTipIds") or [])
        if isinstance(x, str) and x.strip()
    }
    re_present_tip_ids = (inc_tip_ids - inc_del_tip_set) if inc_is_newer else set()
    merged_del_tips = _merge_id_tombstones(
        updated_meta.get("deletedTipIds"),
        inc_meta.get("deletedTipIds"),
        re_present_ids=re_present_tip_ids,
    )
    if merged_del_tips:
        updated_meta["deletedTipIds"] = merged_del_tips
    else:
        updated_meta.pop("deletedTipIds", None)

    expanded_inc_custom_packs: list[dict[str, Any]] = []
    inc_custom_word_keys: set[tuple[str, str]] = set()
    inc_nonempty_custom_pack_ids: set[str] = set()
    for raw_pk in inc_packs_list:
        if not isinstance(raw_pk, dict):
            continue
        pk = build_mod.expand_pack_v3_tuple(raw_pk)
        pid = str(pk.get("id") or "").strip()
        mod = pk.get("module")
        if not pid.endswith("-CUSTOM") or mod not in validate_mod.MODULES:
            continue
        expanded_inc_custom_packs.append(pk)
        valid_w_count = 0
        for it in pk.get("items") or []:
            if isinstance(it, dict) and isinstance(it.get("w"), str) and it["w"].strip():
                inc_custom_word_keys.add((mod, it["w"].strip().lower()))
                valid_w_count += 1
        if valid_w_count > 0:
            inc_nonempty_custom_pack_ids.add(pid)

    inc_del_cw_keys = _extract_deleted_custom_keys(inc_meta.get("deletedCustomWords"))
    re_added_cw_keys = (inc_custom_word_keys - inc_del_cw_keys) if inc_is_newer else set()
    merged_del_cw = _merge_deleted_custom(
        updated_meta.get("deletedCustomWords"),
        inc_meta.get("deletedCustomWords"),
        re_added_keys=re_added_cw_keys,
    )
    if merged_del_cw:
        updated_meta["deletedCustomWords"] = merged_del_cw
    else:
        updated_meta.pop("deletedCustomWords", None)

    inc_cleared_pack_set: set[str] = {
        x.strip()
        for x in (inc_meta.get("clearedCustomPackIds") or [])
        if isinstance(x, str) and x.strip()
    }
    re_present_custom_pack_ids = (inc_nonempty_custom_pack_ids - inc_cleared_pack_set) if inc_is_newer else set()
    merged_cleared_packs = _merge_id_tombstones(
        updated_meta.get("clearedCustomPackIds"),
        inc_meta.get("clearedCustomPackIds"),
        re_present_ids=re_present_custom_pack_ids,
    )
    if merged_cleared_packs:
        updated_meta["clearedCustomPackIds"] = merged_cleared_packs
    else:
        updated_meta.pop("clearedCustomPackIds", None)

    if isinstance(inc_meta.get("notebookId"), str) and inc_meta["notebookId"].strip():
        updated_meta.setdefault("notebookId", inc_meta["notebookId"].strip())
    if isinstance(inc_meta.get("defaultTheme"), str) and inc_meta["defaultTheme"] in validate_mod.VALID_THEMES:
        if inc_is_newer:
            updated_meta["defaultTheme"] = inc_meta["defaultTheme"]

    updated_meta["version"] = "3.0"
    updated_meta["profile"] = profile
    updated_meta["lastUpdated"] = max(
        str(updated_meta.get("lastUpdated") or ""),
        str(inc_meta.get("lastUpdated") or ""),
        date.today().isoformat(),
    )
    updated_meta["stateUpdatedAt"] = max(cur_ts, inc_ts, _utc_now_iso())

    touched_modules: set[str] = set()
    notes_added = 0
    notes_updated = 0
    notes_deleted = 0
    kb_merged = 0
    kb_deleted = 0
    tips_merged = 0
    tips_deleted = 0
    custom_words_merged = 0
    custom_packs_removed = 0

    # 2. Optionally merge new/edited notes, knowledge, tombstones, and PK-*-CUSTOM words
    if not meta_only:
        del_note_set = set(merged_del_notes)
        if del_note_set:
            for mod_name in validate_mod.MODULES:
                mod_notes = updated_modules[mod_name].get("notes")
                if not isinstance(mod_notes, list):
                    continue
                kept_notes = [
                    n for n in mod_notes
                    if not (isinstance(n, dict) and str(n.get("id") or "").strip() in del_note_set)
                ]
                removed_cnt = len(mod_notes) - len(kept_notes)
                if removed_cnt > 0:
                    updated_modules[mod_name]["notes"] = kept_notes
                    notes_deleted += removed_cnt
                    touched_modules.add(mod_name)

        if inc_notes_list:
            for note in inc_notes_list:
                if not isinstance(note, dict):
                    continue
                mod = note.get("module")
                nid = note.get("id")
                if mod not in validate_mod.MODULES or not isinstance(nid, str):
                    continue
                nid = nid.strip()
                if not nid or nid in del_note_set:
                    continue
                mod_notes = updated_modules[mod].setdefault("notes", [])
                existing_idx = next((i for i, x in enumerate(mod_notes) if x.get("id") == nid), -1)
                if existing_idx < 0:
                    mod_notes.append(copy.deepcopy(note))
                    notes_added += 1
                    touched_modules.add(mod)
                elif inc_is_newer and mod_notes[existing_idx] != note:
                    mod_notes[existing_idx] = copy.deepcopy(note)
                    notes_updated += 1
                    touched_modules.add(mod)

        del_kb_set = set(merged_del_kb)
        if del_kb_set:
            for mod_name in validate_mod.MODULES:
                mod_kb = updated_modules[mod_name].get("knowledge")
                if not isinstance(mod_kb, list):
                    continue
                kept_kb = [c for c in mod_kb if not (isinstance(c, dict) and c.get("id") in del_kb_set)]
                removed_cnt = len(mod_kb) - len(kept_kb)
                if removed_cnt > 0:
                    updated_modules[mod_name]["knowledge"] = kept_kb
                    kb_deleted += removed_cnt
                    touched_modules.add(mod_name)

        del_tip_set = set(merged_del_tips)
        if del_tip_set:
            for mod_name in validate_mod.MODULES:
                mod_kb = updated_modules[mod_name].get("knowledge")
                if not isinstance(mod_kb, list):
                    continue
                for card in mod_kb:
                    if not isinstance(card, dict) or card.get("type") != "tips":
                        continue
                    items = card.get("items")
                    if not isinstance(items, list):
                        continue
                    kept_tips = [
                        it for it in items
                        if not (isinstance(it, dict) and str(it.get("id") or "").strip() in del_tip_set)
                    ]
                    removed_cnt = len(items) - len(kept_tips)
                    if removed_cnt > 0:
                        card["items"] = kept_tips
                        tips_deleted += removed_cnt
                        touched_modules.add(mod_name)

        if inc_kb_list:
            for card in inc_kb_list:
                if not isinstance(card, dict):
                    continue
                mod = card.get("module")
                kid = card.get("id")
                if mod not in validate_mod.MODULES or not isinstance(kid, str) or not kid.strip():
                    continue
                kid = kid.strip()
                if kid in del_kb_set:
                    continue
                mod_kb = updated_modules[mod].setdefault("knowledge", [])
                existing_idx = next((i for i, x in enumerate(mod_kb) if isinstance(x, dict) and x.get("id") == kid), -1)
                if existing_idx < 0:
                    new_card = copy.deepcopy(card)
                    if new_card.get("type") == "tips" and isinstance(new_card.get("items"), list) and del_tip_set:
                        new_card["items"] = [
                            it for it in new_card["items"]
                            if not (isinstance(it, dict) and str(it.get("id") or "").strip() in del_tip_set)
                        ]
                    mod_kb.append(new_card)
                    kb_merged += 1
                    if new_card.get("type") == "tips":
                        tips_merged += 1
                    touched_modules.add(mod)
                else:
                    cur_card = mod_kb[existing_idx]
                    if cur_card.get("type") == "tips" and card.get("type") == "tips":
                        merged_tips = _merge_tips_card(
                            cur_card, card, inc_is_newer=inc_is_newer, deleted_tip_ids=del_tip_set
                        )
                        if merged_tips != cur_card:
                            mod_kb[existing_idx] = merged_tips
                            kb_merged += 1
                            tips_merged += 1
                            touched_modules.add(mod)
                    else:
                        c_sec = _iso_to_epoch_sec(cur_card.get("updatedAt"))
                        i_sec = _iso_to_epoch_sec(card.get("updatedAt"))
                        c_str = _ts_str(cur_card, "updatedAt")
                        i_str = _ts_str(card, "updatedAt")
                        if c_sec != i_sec:
                            card_inc_wins = i_sec > c_sec
                        elif c_str != i_str:
                            card_inc_wins = i_str > c_str
                        else:
                            card_inc_wins = inc_is_newer
                        if card_inc_wins and cur_card != card:
                            mod_kb[existing_idx] = copy.deepcopy(card)
                            kb_merged += 1
                            touched_modules.add(mod)

        del_cw_set = _extract_deleted_custom_keys(merged_del_cw)
        cleared_pack_set = set(merged_cleared_packs)

        # First pass: apply deletedCustomWords & clearedCustomPackIds directly to existing disk PK-*-CUSTOM packs
        if del_cw_set or cleared_pack_set:
            for mod_name in validate_mod.MODULES:
                mod_packs = updated_modules[mod_name].get("packs")
                if not isinstance(mod_packs, list):
                    continue
                new_packs: list[dict[str, Any]] = []
                changed = False
                for pk in mod_packs:
                    if not isinstance(pk, dict):
                        new_packs.append(pk)
                        continue
                    pid = str(pk.get("id") or "").strip()
                    if not pid.endswith("-CUSTOM"):
                        new_packs.append(pk)
                        continue
                    if pid in cleared_pack_set and pid not in inc_nonempty_custom_pack_ids:
                        changed = True
                        custom_packs_removed += 1
                        continue
                    cur_items = pk.get("items") or []
                    kept_items = [
                        it for it in cur_items
                        if isinstance(it, dict)
                        and it.get("w")
                        and (mod_name, str(it["w"]).strip().lower()) not in del_cw_set
                    ]
                    if len(kept_items) != len(cur_items):
                        changed = True
                    if kept_items:
                        pk["items"] = kept_items
                        new_packs.append(pk)
                    else:
                        changed = True
                        custom_packs_removed += 1
                if changed:
                    updated_modules[mod_name]["packs"] = new_packs
                    touched_modules.add(mod_name)

        # Second pass: merge incoming PK-*-CUSTOM packs
        for pk in expanded_inc_custom_packs:
            pid = str(pk.get("id") or "").strip()
            mod = pk.get("module")
            if not pid.endswith("-CUSTOM") or mod not in validate_mod.MODULES:
                continue
            mod_packs = updated_modules[mod].setdefault("packs", [])
            cur_pk = next((p for p in mod_packs if isinstance(p, dict) and p.get("id") == pid), None)
            inc_items = [
                copy.deepcopy(it)
                for it in (pk.get("items") or [])
                if isinstance(it, dict)
                and it.get("w")
                and (mod, str(it["w"]).strip().lower()) not in del_cw_set
            ]
            if cur_pk is None:
                if inc_items:
                    new_pk = copy.deepcopy(pk)
                    new_pk["items"] = inc_items
                    mod_packs.insert(0, new_pk)
                    custom_words_merged += len(inc_items)
                    touched_modules.add(mod)
            else:
                merged_items: list[dict[str, Any]] = []
                seen_w: set[str] = set()
                for it in inc_items + (cur_pk.get("items") or []):
                    if not isinstance(it, dict) or not it.get("w"):
                        continue
                    wk = str(it["w"]).strip().lower()
                    if (mod, wk) in del_cw_set or wk in seen_w:
                        continue
                    seen_w.add(wk)
                    merged_items.append(copy.deepcopy(it))
                if merged_items:
                    cur_pk["items"] = merged_items
                else:
                    updated_modules[mod]["packs"] = [p for p in mod_packs if p.get("id") != pid]
                    custom_packs_removed += 1
                custom_words_merged += len(inc_items)
                touched_modules.add(mod)

    # Prune orphan SRS entries for deleted custom words that are not in built-in packs
    _prune_deleted_custom_word_srs(
        updated_meta, _collect_builtin_pack_words_from_modules(updated_modules)
    )

    merged_lme = _max_iso_ts(meta_raw.get("lastMeaningfulEditAt"), inc_meta.get("lastMeaningfulEditAt"))
    meaningful_changed = (
        _meaningful_meta_view(updated_meta) != _meaningful_meta_view(meta_raw)
        or bool(touched_modules)
    )
    if touched_modules:
        merged_lme = _max_iso_ts(merged_lme, inc_meta.get("stateUpdatedAt"), _utc_now_iso())
    elif not merged_lme and meaningful_changed:
        merged_lme = _max_iso_ts(inc_meta.get("stateUpdatedAt"), meta_raw.get("stateUpdatedAt")) or _utc_now_iso()
    if merged_lme:
        updated_meta["lastMeaningfulEditAt"] = merged_lme
    else:
        updated_meta.pop("lastMeaningfulEditAt", None)

    val_errors, stats = validate_mod.validate_profile_data(
        updated_meta,
        updated_modules,
        expected_profile=profile,
        profile_label=profile,
    )
    if val_errors:
        return False, val_errors, {}

    if not dry_run:
        profile_dir = (data_dir or validate_mod.DATA_DIR) / profile
        _write_json_file(profile_dir / "meta.json", updated_meta)
        for mod_name in sorted(touched_modules):
            _write_json_file(profile_dir / f"{mod_name}.json", updated_modules[mod_name])

    nm_dict = updated_meta.get("noteMemory") or {}
    fb_count = sum(1 for v in nm_dict.values() if isinstance(v, dict) and v.get("examinerFeedback"))
    summary = {
        "profile": profile,
        "dry_run": dry_run,
        "meta_only": meta_only,
        "srs_entries": len(updated_meta.get("srs") or {}),
        "daily_log_days": len(updated_meta.get("dailyLog") or {}),
        "note_memory_entries": len(nm_dict),
        "kb_memory_entries": len(updated_meta.get("kbMemory") or {}),
        "examiner_feedback_entries": fb_count,
        "mock_history_entries": len(updated_meta.get("mockHistory") or []),
        "has_study_plan": isinstance(updated_meta.get("studyPlan"), dict),
        "notes_added": notes_added,
        "notes_updated": notes_updated,
        "notes_deleted": notes_deleted,
        "kb_merged": kb_merged,
        "kb_deleted": kb_deleted,
        "tips_merged": tips_merged,
        "tips_deleted": tips_deleted,
        "deleted_note_ids": len(merged_del_notes),
        "deleted_tip_ids": len(merged_del_tips),
        "deleted_knowledge_ids": len(merged_del_kb),
        "cleared_custom_pack_ids": len(merged_cleared_packs),
        "custom_words_merged": custom_words_merged,
        "custom_packs_removed": custom_packs_removed,
        "touched_modules": sorted(touched_modules),
        "totals": stats,
    }
    return True, [], summary


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Merge exported browser IELTS Folio V3 JSON/HTML state back into data/<profile>/."
    )
    parser.add_argument(
        "--from",
        dest="from_path",
        required=True,
        help="Path to exported browser JSON backup (.json) or exported standalone HTML (.html).",
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default="personal",
        help="Target profile (default: personal; refuses 'demo' unless --allow-demo is passed).",
    )
    parser.add_argument(
        "--allow-demo",
        action="store_true",
        help="Explicitly allow writing synced state into data/demo/ (disabled by default for privacy safety).",
    )
    parser.add_argument(
        "--meta-only",
        action="store_true",
        help="Only merge state fields into meta.json without updating module notes/knowledge/custom packs.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and display merge summary without modifying files on disk.",
    )
    parser.add_argument(
        "--data-dir",
        default=None,
        help="Optional custom base data directory (default: data/).",
    )
    parser.add_argument(
        "--build",
        action="store_true",
        help="Rebuild standalone offline HTML after syncing.",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Optional custom output HTML path when --build is enabled.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    validate_mod.configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.profile == "demo" and not args.allow_demo:
        print(
            "[FAIL] Refusing to sync browser state into public 'demo' profile without --allow-demo "
            "(use --profile personal for private study progress).",
            file=sys.stderr,
        )
        return 1

    data_dir = Path(args.data_dir) if args.data_dir else None
    ok, errors, summary = sync_state(
        backup_path=Path(args.from_path),
        profile=args.profile,
        data_dir=data_dir,
        meta_only=args.meta_only,
        dry_run=args.dry_run,
    )
    if not ok:
        print(f"[FAIL] state sync failed for profile '{args.profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    tag = "[DRY-RUN OK]" if args.dry_run else "[OK]"
    print(
        f"{tag} synced state into profile '{args.profile}': "
        f"SRS={summary['srs_entries']}, dailyLog={summary['daily_log_days']}d, "
        f"noteMemory={summary['note_memory_entries']}, kbMemory={summary['kb_memory_entries']}, "
        f"examinerFeedback={summary['examiner_feedback_entries']}, "
        f"studyPlan={'yes' if summary['has_study_plan'] else 'no'}, "
        f"+notes={summary['notes_added']}, ~notes={summary['notes_updated']}, -notes={summary['notes_deleted']}, "
        f"kb={summary['kb_merged']} (tips={summary['tips_merged']}, -tips={summary['tips_deleted']}, -kb={summary['kb_deleted']}), "
        f"customWords={summary['custom_words_merged']} (-customPacks={summary['custom_packs_removed']})."
    )

    if args.build and not args.dry_run:
        build_ok, target_path, build_errors = build_mod.build_profile(
            args.profile, out_path=args.out, data_dir=data_dir
        )
        if not build_ok or target_path is None:
            print("[FAIL] build failed after state sync:", file=sys.stderr)
            for err in build_errors:
                print(f"  - {err}", file=sys.stderr)
            return 1
        size_kb = target_path.stat().st_size / 1024
        print(
            f"[OK] built standalone offline HTML for '{args.profile}' -> {target_path} "
            f"({size_kb:.1f} KiB, 0 external URLs)"
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
