#!/usr/bin/env python3
"""Validate and compile visual disambiguation lexicon shards for IELTS Folio V26.0.

Pure Python 3.8+ standard library only (zero third-party dependencies).

Reads all `data/visuals/*.json` files in sorted order, strictly validates every group,
item, glyph ID, archetype layout/vis field, relatedGroups integrity, and hygiene rules
(0 forbidden dictation terms, 0 external URLs), and emits a compact zero-CORS JS shard:

    dist/<profile>/dict/visuals.js
    -> window.__IELTS_VISUAL_LEXICON__={version:1,groupCount,wordCount,indexCount,groups:{...},index:{...}};

Usage:
    python scripts/build_visual_lexicon.py --all
    python scripts/build_visual_lexicon.py --profile demo
    python scripts/build_visual_lexicon.py --profile personal
    python scripts/build_visual_lexicon.py --check-only
    python scripts/build_visual_lexicon.py --all --coverage
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DEFAULT_VISUALS_DIR = ROOT_DIR / "data" / "visuals"
DEFAULT_DATA_DIR = ROOT_DIR / "data"
DEFAULT_SHARD_PATHS = {
    "demo": ROOT_DIR / "dist" / "demo" / "dict" / "visuals.js",
    "personal": ROOT_DIR / "dist" / "personal" / "dict" / "visuals.js",
}
PROFILES = ("demo", "personal")

GROUP_ID_RE = re.compile(r"^vg_[a-z0-9_]+$")
EXTERNAL_URL_RE = re.compile(r"https?://[^\s\"'<>`]+", re.IGNORECASE)
CLOSE_SCRIPT_RE = re.compile(r"</(script)", re.IGNORECASE)
FORBIDDEN_TERM_TINGXIE = "\u542c\u5199"

VALID_ARCHETYPES = frozenset({"curve", "scale", "scene", "space", "matrix", "flow"})
VALID_ACCENTS = frozenset({"primary", "c1", "c2", "ok", "warn", "err"})
VALID_SPACE_LAYOUTS = frozenset(
    {"floorplan", "elevation", "containment", "distance", "path", "landscape"}
)
VALID_SCALE_LAYOUTS = frozenset({"bars", "circles", "steps"})
VALID_CURVE_SHAPES = frozenset(
    {
        "gentle_up",
        "step_up",
        "surge_up",
        "soar_up",
        "gentle_down",
        "step_down",
        "drop_down",
        "plummet_down",
        "flat",
        "fluctuate",
        "peak",
        "trough",
        "rebound",
        "cycle",
    }
)
VALID_SPACE_POS = frozenset(
    {
        "center",
        "left",
        "right",
        "top",
        "mid",
        "bottom",
        "inner",
        "edge",
        "outer",
        "wide",
        "medium",
        "narrow",
        "direct",
        "curved",
        "fork",
        "across",
        "beside",
    }
)
VALID_FLOW_ROLES = frozenset(
    {
        "before",
        "during",
        "after",
        "cause",
        "effect",
        "stop",
        "start",
        "continue",
        "reverse",
    }
)
VALID_FLOW_ARROWS = frozenset({"forward", "backward", "both", "dashed", "block"})

# Exact shared glyph registry synced with src/js/08b-visual-lexicon.js and all 4 corpus curators
VALID_GLYPHS = frozenset(
    {
        # Vision / eye
        "eye-glance",
        "eye-stare",
        "eye-peer",
        "eye-gaze",
        "eye-scan",
        # Speech / mouth
        "mouth-whisper",
        "mouth-speak",
        "mouth-shout",
        "mouth-argue",
        # Cognition / brain
        "brain-idea",
        "brain-memory",
        "brain-focus",
        "brain-doubt",
        # Emotion / face
        "face-happy",
        "face-sad",
        "face-angry",
        "face-calm",
        "face-worry",
        "face-surprise",
        "face-sweat-load",
        # Movement / walk
        "walk-stroll",
        "walk-stride",
        "walk-wander",
        "walk-rush",
        "walk-tiptoe",
        # Action / hand
        "hand-grab",
        "hand-hold",
        "hand-give",
        "hand-push",
        "hand-pull",
        "hand-point",
        "hand-drop",
        # Calendar & clock / time
        "cal-postpone",
        "cal-cancel",
        "cal-deadline",
        "clock-fast",
        "clock-slow",
        "clock-repeat",
        # Directional & spatial arrows
        "arrow-up",
        "arrow-down",
        "arrow-right",
        "arrow-left",
        "arrow-split",
        "arrow-merge",
        "arrow-loop",
        "arrow-bounce",
        "arrow-cross",
        "arrow-through",
        "arrow-around",
        "arrow-away",
        "arrow-back",
        # Nature & weather
        "flame-lit",
        "flame-out",
        "water-drop",
        "water-wave",
        "cloud-fog",
        "cloud-rain",
        "sun-bright",
        "star-shine",
        "leaf-sprout",
        "tree-forest",
        "mountain-peak",
        # Care & protection
        "shield-guard",
        "heart-care",
        "wave-ease",
        # Academic, campus, work, city & objects
        "pen-note",
        "book-read",
        "magnifier",
        "coin-money",
        "scale-balance",
        "lock-closed",
        "key-open",
        "gear-work",
        "bridge-link",
        "door-enter",
        "house-home",
        "building-city",
        "road-path",
        "car-move",
        "warning-alert",
        "check-ok",
        "cut-scissors",
        "box-pack",
    }
)

MAX_TAG_LEN = 14
MAX_REG_LEN = 16
MAX_MATRIX_TARGET_LEN = 36
MAX_MATRIX_CUE_LEN = 10


def configure_utf8_stdio() -> None:
    """Ensure UTF-8 console output on Windows without crashing on non-UTF-8 codepages."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _is_non_empty_str(val: Any) -> bool:
    return isinstance(val, str) and bool(val.strip())


def _is_int_strict(val: Any) -> bool:
    return isinstance(val, int) and not isinstance(val, bool)


def _norm_key(text: str) -> str:
    return " ".join(str(text or "").strip().lower().split())


def _escape_script_close(text: str) -> str:
    return CLOSE_SCRIPT_RE.sub(r"<\/\1", text)


def _check_hygiene_text(raw: str, ctx: str, errors: list[str]) -> None:
    if FORBIDDEN_TERM_TINGXIE in raw:
        errors.append(f"{ctx}: contains forbidden Chinese dictation term")
    urls = EXTERNAL_URL_RE.findall(raw)
    if urls:
        sample = ", ".join(urls[:3])
        errors.append(f"{ctx}: contains forbidden external URL(s): {sample}")


def _validate_item(
    item: Any,
    archetype: str,
    ictx: str,
    seen_words_in_group: set[str],
    errors: list[str],
) -> dict[str, Any] | None:
    if not isinstance(item, dict):
        errors.append(f"{ictx}: item must be an object")
        return None

    w = item.get("w")
    if not _is_non_empty_str(w):
        errors.append(f"{ictx}.w: required non-empty string")
        w_clean = ""
    else:
        w_clean = w.strip()
        w_norm = _norm_key(w_clean)
        if w_norm in seen_words_in_group:
            errors.append(f"{ictx}.w: duplicate word {w_clean!r} in same group")
        else:
            seen_words_in_group.add(w_norm)

    cn = item.get("cn")
    if not _is_non_empty_str(cn):
        errors.append(f"{ictx}.cn: required non-empty string")
        cn_clean = ""
    else:
        cn_clean = cn.strip()

    tag = item.get("tag")
    if not _is_non_empty_str(tag):
        errors.append(f"{ictx}.tag: required non-empty string (<= {MAX_TAG_LEN} chars)")
        tag_clean = ""
    else:
        tag_clean = tag.strip()
        if len(tag_clean) > MAX_TAG_LEN:
            errors.append(
                f"{ictx}.tag: {tag_clean!r} exceeds {MAX_TAG_LEN} chars ({len(tag_clean)})"
            )

    reg = item.get("reg")
    if not _is_non_empty_str(reg):
        errors.append(f"{ictx}.reg: required non-empty string (<= {MAX_REG_LEN} chars)")
        reg_clean = ""
    else:
        reg_clean = reg.strip()
        if len(reg_clean) > MAX_REG_LEN:
            errors.append(
                f"{ictx}.reg: {reg_clean!r} exceeds {MAX_REG_LEN} chars ({len(reg_clean)})"
            )

    diff = item.get("diff")
    if not _is_non_empty_str(diff):
        errors.append(f"{ictx}.diff: required non-empty string")
        diff_clean = ""
    else:
        diff_clean = diff.strip()

    colloc = item.get("colloc")
    if not _is_non_empty_str(colloc):
        errors.append(f"{ictx}.colloc: required non-empty string")
        colloc_clean = ""
    else:
        colloc_clean = colloc.strip()

    aliases_clean: list[str] = []
    if "aliases" in item and item["aliases"] is not None:
        raw_aliases = item["aliases"]
        if not isinstance(raw_aliases, list):
            errors.append(f"{ictx}.aliases: must be a list of non-empty strings")
        else:
            seen_alias: set[str] = set()
            for a_idx, a_val in enumerate(raw_aliases):
                if not _is_non_empty_str(a_val):
                    errors.append(f"{ictx}.aliases[{a_idx}]: must be a non-empty string")
                else:
                    a_clean = a_val.strip()
                    a_norm = _norm_key(a_clean)
                    if a_norm not in seen_alias:
                        seen_alias.add(a_norm)
                        aliases_clean.append(a_clean)

    vis = item.get("vis")
    vis_clean: dict[str, Any] = {}
    if not isinstance(vis, dict):
        errors.append(f"{ictx}.vis: required object")
    else:
        accent = vis.get("accent")
        if not isinstance(accent, str) or accent not in VALID_ACCENTS:
            errors.append(
                f"{ictx}.vis.accent: must be one of {sorted(VALID_ACCENTS)}, got {accent!r}"
            )
        else:
            vis_clean["accent"] = accent

        def _check_glyph(required: bool) -> None:
            g_val = vis.get("glyph")
            if g_val is None or (isinstance(g_val, str) and not g_val.strip()):
                if required:
                    errors.append(f"{ictx}.vis.glyph: required glyph ID from shared registry")
                return
            if not isinstance(g_val, str) or g_val.strip() not in VALID_GLYPHS:
                errors.append(
                    f"{ictx}.vis.glyph: unknown glyph {g_val!r} (must be in shared glyph registry)"
                )
            else:
                vis_clean["glyph"] = g_val.strip()

        if archetype == "curve":
            shape = vis.get("shape")
            if not isinstance(shape, str) or shape not in VALID_CURVE_SHAPES:
                errors.append(
                    f"{ictx}.vis.shape: must be one of {sorted(VALID_CURVE_SHAPES)}, got {shape!r}"
                )
            else:
                vis_clean["shape"] = shape
            level = vis.get("level")
            if not _is_int_strict(level) or not (10 <= level <= 100):
                errors.append(f"{ictx}.vis.level: must be an integer in 10..100, got {level!r}")
            else:
                vis_clean["level"] = level
            _check_glyph(required=False)

        elif archetype == "scale":
            rank = vis.get("rank")
            if not _is_int_strict(rank) or not (1 <= rank <= 100):
                errors.append(f"{ictx}.vis.rank: must be an integer in 1..100, got {rank!r}")
            else:
                vis_clean["rank"] = rank
            _check_glyph(required=False)

        elif archetype == "scene":
            _check_glyph(required=True)

        elif archetype == "space":
            pos = vis.get("pos")
            if not isinstance(pos, str) or pos not in VALID_SPACE_POS:
                errors.append(
                    f"{ictx}.vis.pos: must be one of {sorted(VALID_SPACE_POS)}, got {pos!r}"
                )
            else:
                vis_clean["pos"] = pos
            _check_glyph(required=False)

        elif archetype == "matrix":
            _check_glyph(required=True)
            target = vis.get("target")
            if not _is_non_empty_str(target):
                errors.append(
                    f"{ictx}.vis.target: required non-empty string (<= {MAX_MATRIX_TARGET_LEN} chars)"
                )
            else:
                t_clean = target.strip()
                if len(t_clean) > MAX_MATRIX_TARGET_LEN:
                    errors.append(
                        f"{ictx}.vis.target: {t_clean!r} exceeds {MAX_MATRIX_TARGET_LEN} chars ({len(t_clean)})"
                    )
                else:
                    vis_clean["target"] = t_clean
            cue = vis.get("cue")
            if not _is_non_empty_str(cue):
                errors.append(
                    f"{ictx}.vis.cue: required non-empty string (<= {MAX_MATRIX_CUE_LEN} chars)"
                )
            else:
                c_clean = cue.strip()
                if len(c_clean) > MAX_MATRIX_CUE_LEN:
                    errors.append(
                        f"{ictx}.vis.cue: {c_clean!r} exceeds {MAX_MATRIX_CUE_LEN} chars ({len(c_clean)})"
                    )
                else:
                    vis_clean["cue"] = c_clean

        elif archetype == "flow":
            has_step = "step" in vis and vis["step"] is not None
            has_role = "role" in vis and vis["role"] is not None
            if not has_step and not has_role:
                errors.append(
                    f"{ictx}.vis: flow item requires 'step' (int 1..6) or 'role' ({sorted(VALID_FLOW_ROLES)})"
                )
            if has_step:
                step = vis["step"]
                if not _is_int_strict(step) or not (1 <= step <= 6):
                    errors.append(f"{ictx}.vis.step: must be an integer in 1..6, got {step!r}")
                else:
                    vis_clean["step"] = step
            if has_role:
                role = vis["role"]
                if not isinstance(role, str) or role not in VALID_FLOW_ROLES:
                    errors.append(
                        f"{ictx}.vis.role: must be one of {sorted(VALID_FLOW_ROLES)}, got {role!r}"
                    )
                else:
                    vis_clean["role"] = role
            arrow = vis.get("arrow")
            if not isinstance(arrow, str) or arrow not in VALID_FLOW_ARROWS:
                errors.append(
                    f"{ictx}.vis.arrow: must be one of {sorted(VALID_FLOW_ARROWS)}, got {arrow!r}"
                )
            else:
                vis_clean["arrow"] = arrow
            _check_glyph(required=True)

        if "hl" in vis and vis["hl"] is not None:
            hl = vis["hl"]
            if not _is_non_empty_str(hl):
                errors.append(f"{ictx}.vis.hl: must be a non-empty string with *...* highlight")
            else:
                hl_clean = hl.strip()
                star_cnt = hl_clean.count("*")
                if star_cnt < 2 or star_cnt % 2 != 0 or "**" in hl_clean or not re.search(r"\*[^*]+\*", hl_clean):
                    errors.append(
                        f"{ictx}.vis.hl: {hl_clean!r} must contain balanced non-empty *...* highlight span(s)"
                    )
                elif w_clean and hl_clean.replace("*", "").lower() != w_clean.lower():
                    errors.append(
                        f"{ictx}.vis.hl: stripping '*' from {hl_clean!r} does not match w={w_clean!r}"
                    )
                else:
                    vis_clean["hl"] = hl_clean

    cleaned: dict[str, Any] = {
        "w": w_clean,
        "cn": cn_clean,
        "tag": tag_clean,
        "reg": reg_clean,
        "diff": diff_clean,
        "colloc": colloc_clean,
        "vis": vis_clean,
    }
    if aliases_clean:
        cleaned["aliases"] = aliases_clean
    return cleaned


def validate_visual_groups(
    raw_groups_with_sources: list[tuple[str, Any]],
) -> tuple[bool, list[dict[str, Any]], list[str], list[str], dict[str, int]]:
    """Validate an in-memory list of `(source_label, group_obj)` pairs.

    Returns `(ok, normalized_groups, errors, warnings, stats)`.
    """
    errors: list[str] = []
    warnings: list[str] = []
    normalized_groups: list[dict[str, Any]] = []
    seen_group_ids: dict[str, str] = {}
    canonical_words: set[str] = set()
    indexed_keys: set[str] = set()

    for idx, (src_label, grp) in enumerate(raw_groups_with_sources):
        gctx = f"{src_label}[{idx}]"
        if not isinstance(grp, dict):
            errors.append(f"{gctx}: group must be an object")
            continue

        gid = grp.get("id")
        if not isinstance(gid, str) or not GROUP_ID_RE.match(gid):
            errors.append(f"{gctx}.id: required string matching ^vg_[a-z0-9_]+$, got {gid!r}")
            gid_clean = ""
        else:
            gid_clean = gid
            gctx = f"{src_label} ({gid_clean})"
            if gid_clean in seen_group_ids:
                errors.append(
                    f"{gctx}.id: duplicate group id '{gid_clean}' (already defined in {seen_group_ids[gid_clean]})"
                )
            else:
                seen_group_ids[gid_clean] = src_label

        title = grp.get("title")
        if not _is_non_empty_str(title):
            errors.append(f"{gctx}.title: required non-empty string")
            title_clean = ""
        else:
            title_clean = title.strip()

        category = grp.get("category")
        if not _is_non_empty_str(category):
            errors.append(f"{gctx}.category: required non-empty string")
            cat_clean = ""
        else:
            cat_clean = category.strip()

        archetype = grp.get("archetype")
        if not isinstance(archetype, str) or archetype not in VALID_ARCHETYPES:
            errors.append(
                f"{gctx}.archetype: must be one of {sorted(VALID_ARCHETYPES)}, got {archetype!r}"
            )
            archetype_clean = ""
        else:
            archetype_clean = archetype

        layout_clean: str | None = None
        if "layout" in grp and grp["layout"] is not None:
            raw_layout = grp["layout"]
            if not isinstance(raw_layout, str) or not raw_layout.strip():
                errors.append(f"{gctx}.layout: must be a non-empty string when provided")
            else:
                lval = raw_layout.strip()
                if archetype_clean == "space" and lval not in VALID_SPACE_LAYOUTS:
                    errors.append(
                        f"{gctx}.layout: space layout must be one of {sorted(VALID_SPACE_LAYOUTS)}, got {lval!r}"
                    )
                elif archetype_clean == "scale" and lval not in VALID_SCALE_LAYOUTS:
                    errors.append(
                        f"{gctx}.layout: scale layout must be one of {sorted(VALID_SCALE_LAYOUTS)}, got {lval!r}"
                    )
                else:
                    layout_clean = lval

        related_clean: list[str] = []
        if "relatedGroups" in grp and grp["relatedGroups"] is not None:
            raw_rel = grp["relatedGroups"]
            if not isinstance(raw_rel, list):
                errors.append(f"{gctx}.relatedGroups: must be a list of group ID strings")
            else:
                seen_rel: set[str] = set()
                for r_idx, rid in enumerate(raw_rel):
                    if not isinstance(rid, str) or not GROUP_ID_RE.match(rid):
                        errors.append(
                            f"{gctx}.relatedGroups[{r_idx}]: invalid group id {rid!r}"
                        )
                    elif gid_clean and rid == gid_clean:
                        errors.append(f"{gctx}.relatedGroups[{r_idx}]: cannot self-reference {rid!r}")
                    elif rid not in seen_rel:
                        seen_rel.add(rid)
                        related_clean.append(rid)

        items = grp.get("items")
        cleaned_items: list[dict[str, Any]] = []
        if not isinstance(items, list):
            errors.append(f"{gctx}.items: required list of 2..6 items")
        else:
            if not (2 <= len(items) <= 6):
                errors.append(
                    f"{gctx}.items: must contain 2..6 items, got {len(items)}"
                )
            seen_words_in_group: set[str] = set()
            for it_idx, it in enumerate(items):
                ictx = f"{gctx}.items[{it_idx}]"
                cleaned_it = _validate_item(
                    it, archetype_clean, ictx, seen_words_in_group, errors
                )
                if cleaned_it is not None:
                    cleaned_items.append(cleaned_it)
                    if cleaned_it["w"]:
                        nk = _norm_key(cleaned_it["w"])
                        canonical_words.add(nk)
                        indexed_keys.add(nk)
                    for al in cleaned_it.get("aliases") or []:
                        indexed_keys.add(_norm_key(al))

        norm_grp: dict[str, Any] = {
            "id": gid_clean,
            "title": title_clean,
            "category": cat_clean,
            "archetype": archetype_clean,
            "items": cleaned_items,
        }
        if layout_clean is not None:
            norm_grp["layout"] = layout_clean
        if related_clean:
            norm_grp["relatedGroups"] = related_clean
        normalized_groups.append(norm_grp)

    # Cross-group integrity: every relatedGroups ID must exist
    valid_id_set = set(seen_group_ids.keys())
    for grp in normalized_groups:
        gid = grp.get("id") or "?"
        for rid in grp.get("relatedGroups") or []:
            if rid not in valid_id_set:
                errors.append(
                    f"group '{gid}'.relatedGroups: dangling group reference '{rid}'"
                )

    stats = {
        "groups": len(normalized_groups),
        "words": len(canonical_words),
        "index_keys": len(indexed_keys),
    }
    return len(errors) == 0, normalized_groups, errors, warnings, stats


def load_and_validate_visuals(
    visuals_dir: Path | None = None,
    *,
    allow_empty: bool = False,
) -> tuple[bool, list[dict[str, Any]], list[str], list[str], dict[str, int]]:
    """Read all `*.json` files in `visuals_dir` (sorted) and validate them."""
    vdir = Path(visuals_dir) if visuals_dir is not None else DEFAULT_VISUALS_DIR
    errors: list[str] = []
    warnings: list[str] = []
    stats = {"files": 0, "groups": 0, "words": 0, "index_keys": 0}

    if not vdir.exists() or not vdir.is_dir():
        if allow_empty:
            return True, [], errors, warnings, stats
        return False, [], [f"Visuals directory not found: {vdir}"], warnings, stats

    json_files = sorted(p for p in vdir.glob("*.json") if p.is_file())
    if not json_files:
        if allow_empty:
            return True, [], errors, warnings, stats
        return False, [], [f"No visual lexicon JSON files found in {vdir}"], warnings, stats

    stats["files"] = len(json_files)
    raw_groups_with_sources: list[tuple[str, Any]] = []

    for fp in json_files:
        try:
            raw_text = fp.read_text(encoding="utf-8-sig")
        except OSError as exc:
            errors.append(f"{fp.name}: failed to read ({exc})")
            continue

        _check_hygiene_text(raw_text, fp.name, errors)

        try:
            parsed = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            errors.append(
                f"{fp.name}: invalid JSON (line {exc.lineno}, col {exc.colno}): {exc.msg}"
            )
            continue

        if isinstance(parsed, list):
            group_list = parsed
        elif isinstance(parsed, dict) and isinstance(parsed.get("groups"), list):
            group_list = parsed["groups"]
        else:
            errors.append(
                f"{fp.name}: root must be a JSON array of groups (or object with 'groups' array)"
            )
            continue

        for grp in group_list:
            raw_groups_with_sources.append((fp.name, grp))

    ok_groups, normalized_groups, grp_errors, grp_warnings, grp_stats = validate_visual_groups(
        raw_groups_with_sources
    )
    errors.extend(grp_errors)
    warnings.extend(grp_warnings)
    stats.update(grp_stats)
    return (len(errors) == 0 and ok_groups), normalized_groups, errors, warnings, stats


def build_visual_payload(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Assemble the compact runtime payload for `window.__IELTS_VISUAL_LEXICON__`."""
    groups_map: dict[str, dict[str, Any]] = {}
    index_map: dict[str, list[str]] = {}
    canonical_words: set[str] = set()

    for grp in groups:
        gid = grp["id"]
        groups_map[gid] = grp
        for item in grp.get("items") or []:
            w_norm = _norm_key(item["w"])
            if w_norm:
                canonical_words.add(w_norm)
                bucket = index_map.setdefault(w_norm, [])
                if gid not in bucket:
                    bucket.append(gid)
            for alias in item.get("aliases") or []:
                a_norm = _norm_key(alias)
                if a_norm:
                    bucket = index_map.setdefault(a_norm, [])
                    if gid not in bucket:
                        bucket.append(gid)

    sorted_index = {k: index_map[k] for k in sorted(index_map.keys())}
    return {
        "version": 1,
        "groupCount": len(groups_map),
        "wordCount": len(canonical_words),
        "indexCount": len(sorted_index),
        "groups": groups_map,
        "index": sorted_index,
    }


def serialize_visual_shard_js(payload: dict[str, Any]) -> str:
    """Serialize visual lexicon payload as compact zero-CORS JS assignment."""
    raw_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    safe_json = _escape_script_close(raw_json)
    return f"window.__IELTS_VISUAL_LEXICON__={safe_json};\n"


def build_visual_shard(
    out_path: str | Path,
    visuals_dir: Path | None = None,
) -> tuple[bool, Path | None, list[str], dict[str, int]]:
    """Validate `data/visuals/*.json` and emit a compact zero-CORS `visuals.js` shard."""
    ok, groups, errors, _warnings, stats = load_and_validate_visuals(
        visuals_dir=visuals_dir, allow_empty=False
    )
    if not ok:
        return False, None, errors, stats

    payload = build_visual_payload(groups)
    js_text = serialize_visual_shard_js(payload)

    hygiene_errors: list[str] = []
    _check_hygiene_text(js_text, "visuals.js", hygiene_errors)
    if hygiene_errors:
        return False, None, hygiene_errors, stats

    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(js_text)

    stats["bytes"] = target.stat().st_size
    return True, target, [], stats


def compute_vocab_coverage(
    payload: dict[str, Any],
    data_dir: Path | None = None,
) -> dict[str, dict[str, Any]]:
    """Compute read-only hit rates of the visual lexicon index against demo and personal packs."""
    base = Path(data_dir) if data_dir is not None else DEFAULT_DATA_DIR
    index = payload.get("index") or {}
    results: dict[str, dict[str, Any]] = {}

    for profile in PROFILES:
        pdir = base / profile
        if not pdir.is_dir():
            continue
        unique_words: set[str] = set()
        hits: set[str] = set()
        for mod in ("listening", "reading", "writing", "speaking"):
            fp = pdir / f"{mod}.json"
            if not fp.is_file():
                continue
            try:
                mdata = json.loads(fp.read_text(encoding="utf-8-sig"))
            except (OSError, json.JSONDecodeError):
                continue
            for pack in mdata.get("packs") or []:
                for it in pack.get("items") or []:
                    if not isinstance(it, dict):
                        continue
                    wk = _norm_key(str(it.get("w") or ""))
                    if not wk:
                        continue
                    unique_words.add(wk)
                    if wk in index:
                        hits.add(wk)
        total = len(unique_words)
        hit_cnt = len(hits)
        pct = (hit_cnt / total * 100.0) if total else 0.0
        results[profile] = {
            "uniqueWords": total,
            "exactHits": hit_cnt,
            "hitRatePct": round(pct, 2),
        }
    return results


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate data/visuals/*.json and build zero-CORS dict/visuals.js shards."
    )
    parser.add_argument(
        "--profile",
        choices=PROFILES,
        default=None,
        help="Target profile shard to emit (demo or personal).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        dest="build_all",
        help="Emit both dist/demo/dict/visuals.js and dist/personal/dict/visuals.js.",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Explicit output path for visuals.js (overrides --profile / --all).",
    )
    parser.add_argument(
        "--visuals-dir",
        default=None,
        help="Override source directory containing visual lexicon *.json files (default: data/visuals).",
    )
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Validate data/visuals/*.json without writing any output shard.",
    )
    parser.add_argument(
        "--coverage",
        action="store_true",
        help="Print read-only exact hit-rate statistics against data/demo and data/personal packs.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    vdir = Path(args.visuals_dir) if args.visuals_dir else DEFAULT_VISUALS_DIR

    ok, groups, errors, warnings, stats = load_and_validate_visuals(
        visuals_dir=vdir, allow_empty=False
    )
    for w in warnings:
        print(f"[WARN] visuals: {w}", file=sys.stderr)
    if not ok:
        print(
            f"[FAIL] visual lexicon validation failed with {len(errors)} error(s):",
            file=sys.stderr,
        )
        for err in errors[:50]:
            print(f"  - {err}", file=sys.stderr)
        if len(errors) > 50:
            print(f"  ... (+{len(errors) - 50} more error(s))", file=sys.stderr)
        return 1

    payload = build_visual_payload(groups)

    if args.check_only:
        print(
            f"[OK] visuals validated: {stats['files']} files, {payload['groupCount']} groups, "
            f"{payload['wordCount']} unique words, {payload['indexCount']} indexed keys."
        )
    else:
        targets: list[Path] = []
        if args.out:
            targets.append(Path(args.out))
        elif args.build_all:
            targets.extend([DEFAULT_SHARD_PATHS["demo"], DEFAULT_SHARD_PATHS["personal"]])
        else:
            prof = args.profile or "demo"
            targets.append(DEFAULT_SHARD_PATHS[prof])

        js_text = serialize_visual_shard_js(payload)
        hygiene_errors: list[str] = []
        _check_hygiene_text(js_text, "visuals.js", hygiene_errors)
        if hygiene_errors:
            for err in hygiene_errors:
                print(f"[FAIL] {err}", file=sys.stderr)
            return 1

        for target in targets:
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("w", encoding="utf-8", newline="\n") as fh:
                fh.write(js_text)
            size_kb = target.stat().st_size / 1024
            print(
                f"[OK] built visual lexicon shard -> {target} "
                f"({payload['groupCount']} groups, {payload['wordCount']} words, "
                f"{payload['indexCount']} keys, {size_kb:.1f} KiB, 0 external URLs)"
            )

    if args.coverage:
        cov = compute_vocab_coverage(payload)
        for prof, info in cov.items():
            print(
                f"[COV] {prof}: {info['exactHits']}/{info['uniqueWords']} "
                f"exact pack hits ({info['hitRatePct']:.2f}%)"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
