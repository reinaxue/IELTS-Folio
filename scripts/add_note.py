#!/usr/bin/env python3
"""Append AI-generated or manually authored IELTS Folio JSON notes/knowledge/packs into a profile.

Pure Python 3 standard library only (zero third-party dependencies).

Includes a pure-stdlib Similarity Dedup Guard (char-bigram + token Jaccard/Dice, default 55%,
plus exact case-insensitive word matching for packs) that displays side-by-side comparisons
and blocks accidental duplicates by default unless `--skip-duplicates`, `--merge`, or `--force`
is explicitly chosen (or confirmed interactively in a TTY).

Usage:
    python scripts/add_note.py --profile personal --file incoming.json
    python scripts/add_note.py --profile personal --file incoming.json --skip-duplicates --build
    python scripts/add_note.py --profile personal --file incoming.json --merge --build
    python scripts/add_note.py --profile personal --file incoming.json --force --build
    type incoming.json | python scripts/add_note.py --profile personal --build
"""

from __future__ import annotations

import argparse
import copy
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sys
from typing import Any, Callable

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

DEFAULT_SIMILARITY_THRESHOLD = 0.55

_RICH_SYNTAX_RE = re.compile(r"(==|~~|\*\*|`)")
_EN_TOKEN_RE = re.compile(r"[a-z0-9]{2,}")
_CJK_RUN_RE = re.compile(r"[\u4e00-\u9fff]+")
_COMPACT_CHAR_RE = re.compile(r"[a-z0-9\u4e00-\u9fff]+")


def strip_markdown_fences(raw: str) -> str:
    """Remove leading/trailing markdown code fences (e.g. ```json ... ```) if present."""
    text = raw.lstrip("\ufeff").strip()
    if text.startswith("```") and text.endswith("```"):
        text = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
        text = text.strip()
    return text


def _is_pack_item(obj: dict[str, Any]) -> bool:
    pid = obj.get("id")
    if isinstance(pid, str) and pid.startswith("PK-"):
        return True
    if isinstance(obj.get("items"), list) and obj.get("tier") in validate_mod.VALID_PACK_TIERS:
        return True
    return False


def _is_knowledge_item(obj: dict[str, Any]) -> bool:
    if _is_pack_item(obj):
        return False
    kb_type = obj.get("type")
    if kb_type in validate_mod.VALID_KB_TYPES:
        return True
    kb_id = obj.get("id")
    if isinstance(kb_id, str) and kb_id.startswith("KB-"):
        return True
    return False


def normalize_incoming_payload(
    parsed: Any,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Normalize single object, array, or `{notes, knowledge, packs}` wrapper."""
    notes: list[dict[str, Any]] = []
    knowledge: list[dict[str, Any]] = []
    packs: list[dict[str, Any]] = []

    if isinstance(parsed, list):
        for idx, item in enumerate(parsed):
            if not isinstance(item, dict):
                raise ValueError(f"Input array item [{idx}] must be a JSON object.")
            if _is_pack_item(item):
                packs.append(item)
            elif _is_knowledge_item(item):
                knowledge.append(item)
            else:
                notes.append(item)
        return notes, knowledge, packs

    if isinstance(parsed, dict):
        has_notes_key = "notes" in parsed
        has_kb_key = "knowledge" in parsed
        has_packs_key = "packs" in parsed
        if has_notes_key or has_kb_key or has_packs_key:
            if has_notes_key:
                if not isinstance(parsed["notes"], list):
                    raise ValueError("'notes' field in input JSON must be a list.")
                for idx, item in enumerate(parsed["notes"]):
                    if not isinstance(item, dict):
                        raise ValueError(f"Input notes[{idx}] must be a JSON object.")
                    notes.append(item)
            if has_kb_key:
                if not isinstance(parsed["knowledge"], list):
                    raise ValueError("'knowledge' field in input JSON must be a list.")
                for idx, item in enumerate(parsed["knowledge"]):
                    if not isinstance(item, dict):
                        raise ValueError(f"Input knowledge[{idx}] must be a JSON object.")
                    knowledge.append(item)
            if has_packs_key:
                if not isinstance(parsed["packs"], list):
                    raise ValueError("'packs' field in input JSON must be a list.")
                for idx, item in enumerate(parsed["packs"]):
                    if not isinstance(item, dict):
                        raise ValueError(f"Input packs[{idx}] must be a JSON object.")
                    packs.append(item)
            return notes, knowledge, packs

        if _is_pack_item(parsed):
            packs.append(parsed)
        elif _is_knowledge_item(parsed):
            knowledge.append(parsed)
        else:
            notes.append(parsed)
        return notes, knowledge, packs

    raise ValueError("Input JSON must be a note/KB/pack object, an array, or {notes, knowledge, packs}.")


# =============================================================================
# Pure-Stdlib Similarity Engine (Char-Bigram + Token Jaccard/Dice)
# =============================================================================


def _normalize_text(text: str) -> str:
    cleaned = _RICH_SYNTAX_RE.sub("", str(text or "")).lower()
    return re.sub(r"\s+", " ", cleaned).strip()


def _char_bigrams(text: str) -> set[str]:
    compact = "".join(_COMPACT_CHAR_RE.findall(_normalize_text(text)))
    if not compact:
        return set()
    if len(compact) == 1:
        return {compact}
    return {compact[i : i + 2] for i in range(len(compact) - 1)}


def _tokenize(text: str) -> set[str]:
    norm = _normalize_text(text)
    tokens: set[str] = set(_EN_TOKEN_RE.findall(norm))
    for run in _CJK_RUN_RE.findall(norm):
        for ch in run:
            tokens.add(ch)
        for i in range(len(run) - 1):
            tokens.add(run[i : i + 2])
    return tokens


def _dice(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return (2.0 * len(a & b)) / (len(a) + len(b))


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def compute_text_similarity(text_a: str, text_b: str) -> float:
    """Compute blended char-bigram + token Jaccard/Dice similarity in [0.0, 1.0]."""
    na = _normalize_text(text_a)
    nb = _normalize_text(text_b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0

    bg_a, bg_b = _char_bigrams(na), _char_bigrams(nb)
    tk_a, tk_b = _tokenize(na), _tokenize(nb)

    bg_score = 0.65 * _dice(bg_a, bg_b) + 0.35 * _jaccard(bg_a, bg_b)
    tk_score = 0.60 * _dice(tk_a, tk_b) + 0.40 * _jaccard(tk_a, tk_b)
    return round(0.55 * bg_score + 0.45 * tk_score, 4)


def _clip(text: str, limit: int = 72) -> str:
    clean = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(clean) <= limit:
        return clean
    return clean[: limit - 1] + "…"


def _note_fingerprints(note: dict[str, Any]) -> tuple[str, str, str]:
    """Return (normalized_prompt, focus_text, full_text) for similarity matching."""
    title = str(note.get("title") or "")
    prompt = str(note.get("prompt") or "")
    attempt = str(note.get("attempt") or "")
    parts = [title, prompt, attempt]

    for wv in note.get("writingVersions") or []:
        if isinstance(wv, dict) and wv.get("text"):
            parts.append(str(wv["text"]))
            break

    sc = note.get("speakingCard")
    if isinstance(sc, dict):
        for sv in sc.get("versions") or []:
            if isinstance(sv, dict) and sv.get("text"):
                parts.append(str(sv["text"]))
                break

    lc = note.get("listeningCard")
    if isinstance(lc, dict):
        for di in lc.get("dictationItems") or []:
            if isinstance(di, dict) and di.get("sentence"):
                parts.append(str(di["sentence"]))

    ra = note.get("readingAnatomy")
    if isinstance(ra, dict):
        if ra.get("rawPassage"):
            parts.append(str(ra["rawPassage"]))
        for ps in ra.get("paragraphSentences") or []:
            if isinstance(ps, dict) and ps.get("text"):
                parts.append(str(ps["text"]))
        for sq in ra.get("subQuestions") or []:
            if isinstance(sq, dict) and sq.get("question"):
                parts.append(str(sq["question"]))

    norm_prompt = _normalize_text(prompt)
    focus = f"{title} {prompt}".strip()
    full = " ".join(p for p in parts if p).strip()
    return norm_prompt, focus, full


def compute_note_similarity(existing: dict[str, Any], incoming: dict[str, Any]) -> float:
    ep, e_focus, e_full = _note_fingerprints(existing)
    ip, i_focus, i_full = _note_fingerprints(incoming)
    if ep and ip and len(ep) >= 12 and ep == ip:
        return 1.0
    sim_focus = compute_text_similarity(e_focus, i_focus)
    sim_full = compute_text_similarity(e_full, i_full)
    sim_title = compute_text_similarity(str(existing.get("title") or ""), str(incoming.get("title") or ""))
    return max(sim_focus, sim_full, round(sim_title * 0.92, 4))


def _kb_fingerprints(card: dict[str, Any]) -> tuple[str, str]:
    title = str(card.get("title") or "")
    subtitle = str(card.get("subtitle") or "")
    parts = [title, subtitle]
    if isinstance(card.get("body"), str) and card["body"].strip():
        parts.append(card["body"])
    if isinstance(card.get("headers"), list):
        parts.extend(str(h) for h in card["headers"])
    if isinstance(card.get("rows"), list):
        for row in card["rows"][:12]:
            if isinstance(row, list):
                parts.extend(str(cell) for cell in row)
    if isinstance(card.get("items"), list):
        for it in card["items"][:12]:
            if isinstance(it, str):
                parts.append(it)
            elif isinstance(it, dict) and it.get("text"):
                parts.append(str(it["text"]))
    focus = f"{title} {subtitle}".strip()
    full = " ".join(p for p in parts if p).strip()
    return focus, full


def _is_tips_card(card: dict[str, Any]) -> bool:
    if card.get("type") == "tips":
        return True
    cid = card.get("id")
    return isinstance(cid, str) and cid.strip().upper().endswith("-TIPS")


def _canonical_tips_id(module: str) -> str:
    return f"KB-{validate_mod.MODULE_PREFIX[module]}-TIPS"


def _infer_kb_module(card: dict[str, Any], default_module: str | None) -> str | None:
    mod = card.get("module")
    if isinstance(mod, str) and mod in validate_mod.MODULE_PREFIX:
        return mod
    cid = str(card.get("id") or "").strip().upper()
    m = re.match(r"^KB-([WSLR])-", cid)
    if m:
        for mod_name, pref in validate_mod.MODULE_PREFIX.items():
            if pref == m.group(1):
                return mod_name
    return default_module


def _iso_to_epoch_sec(val: Any) -> int:
    if isinstance(val, int) and not isinstance(val, bool) and val > 0:
        return val
    if not isinstance(val, str) or not val.strip():
        return 0
    s = val.strip()
    try:
        if len(s) == 10:
            dt = datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            return int(dt.timestamp())
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp())
    except ValueError:
        return 0


def _ts_str(obj: Any, *keys: str) -> str:
    if not isinstance(obj, dict):
        return ""
    for k in keys:
        val = obj.get(k)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def _normalize_tip_item(
    raw_it: Any,
    module: str,
    used_ids: set[str],
    today: str,
) -> dict[str, Any] | None:
    if isinstance(raw_it, str):
        txt = raw_it.strip()
        if not txt:
            return None
        item: dict[str, Any] = {"text": txt}
    elif isinstance(raw_it, dict):
        txt = str(raw_it.get("text") or "").strip()
        if not txt:
            return None
        item = copy.deepcopy(raw_it)
        item["text"] = txt
    else:
        return None

    tid = str(item.get("id") or "").strip()
    if not tid:
        pref = validate_mod.MODULE_PREFIX.get(module, "X").lower()
        digest = hashlib.sha1(_normalize_text(txt).encode("utf-8")).hexdigest()[:8]
        cand = f"tip_{pref}_{digest}"
        seq = 1
        while cand in used_ids:
            seq += 1
            cand = f"tip_{pref}_{digest}_{seq}"
        tid = cand
    item["id"] = tid
    if not item.get("updatedAt"):
        item["updatedAt"] = today
    return item


def _autofill_kb_mechanical(card: dict[str, Any], today: str, default_module: str | None) -> None:
    inferred_mod = _infer_kb_module(card, default_module)
    if inferred_mod and not card.get("module"):
        card["module"] = inferred_mod
    mod = card.get("module")
    if _is_tips_card(card):
        card["type"] = "tips"
        if isinstance(mod, str) and mod in validate_mod.MODULE_PREFIX:
            card["id"] = _canonical_tips_id(mod)
        if not str(card.get("title") or "").strip():
            card["title"] = "💡 随手技巧流"
        if not str(card.get("updatedAt") or "").strip():
            card["updatedAt"] = today
        if isinstance(card.get("items"), list) and isinstance(mod, str) and mod in validate_mod.MODULE_PREFIX:
            used_ids: set[str] = set()
            norm_items: list[dict[str, Any]] = []
            for raw_it in card["items"]:
                norm = _normalize_tip_item(raw_it, mod, used_ids, today)
                if norm is not None:
                    used_ids.add(norm["id"])
                    norm_items.append(norm)
            card["items"] = norm_items


def compute_kb_similarity(existing: dict[str, Any], incoming: dict[str, Any]) -> float:
    e_focus, e_full = _kb_fingerprints(existing)
    i_focus, i_full = _kb_fingerprints(incoming)
    return max(
        compute_text_similarity(e_focus, i_focus),
        compute_text_similarity(e_full, i_full),
    )


def find_best_note_match(
    existing_notes: list[dict[str, Any]],
    incoming_note: dict[str, Any],
    threshold: float,
) -> dict[str, Any] | None:
    best_score = 0.0
    best_idx = -1
    for idx, ex in enumerate(existing_notes):
        if not isinstance(ex, dict):
            continue
        score = compute_note_similarity(ex, incoming_note)
        if score > best_score:
            best_score = score
            best_idx = idx
    if best_idx >= 0 and best_score >= threshold:
        return {
            "kind": "note",
            "score": best_score,
            "existing_index": best_idx,
            "existing": existing_notes[best_idx],
            "incoming": incoming_note,
            "reason": f"similarity {int(round(best_score * 100))}% >= {int(round(threshold * 100))}%",
        }
    return None


def find_best_kb_match(
    existing_kb: list[dict[str, Any]],
    incoming_kb: dict[str, Any],
    threshold: float,
) -> dict[str, Any] | None:
    inc_is_tips = _is_tips_card(incoming_kb)
    best_score = 0.0
    best_idx = -1
    for idx, ex in enumerate(existing_kb):
        if not isinstance(ex, dict):
            continue
        if _is_tips_card(ex) != inc_is_tips:
            continue
        score = compute_kb_similarity(ex, incoming_kb)
        if score > best_score:
            best_score = score
            best_idx = idx
    if best_idx >= 0 and best_score >= threshold:
        return {
            "kind": "knowledge",
            "score": best_score,
            "existing_index": best_idx,
            "existing": existing_kb[best_idx],
            "incoming": incoming_kb,
            "reason": f"similarity {int(round(best_score * 100))}% >= {int(round(threshold * 100))}%",
        }
    return None


def find_best_pack_match(
    existing_packs: list[dict[str, Any]],
    incoming_pack: dict[str, Any],
    threshold: float,
) -> dict[str, Any] | None:
    """Check exact case-insensitive word matches AND title similarity against same-module packs."""
    inc_items = incoming_pack.get("items") or []
    inc_words = [
        str(it.get("w") or "").strip().lower()
        for it in inc_items
        if isinstance(it, dict) and str(it.get("w") or "").strip()
    ]
    inc_word_set = set(inc_words)

    best_match: dict[str, Any] | None = None
    best_rank = -1.0
    all_matched_words: list[str] = []

    for idx, ex in enumerate(existing_packs):
        if not isinstance(ex, dict):
            continue
        ex_words = {
            str(it.get("w") or "").strip().lower()
            for it in (ex.get("items") or [])
            if isinstance(it, dict) and str(it.get("w") or "").strip()
        }
        overlap = sorted(inc_word_set & ex_words)
        if overlap:
            for w in overlap:
                if w not in all_matched_words:
                    all_matched_words.append(w)
        overlap_ratio = (len(overlap) / len(inc_word_set)) if inc_word_set else 0.0
        title_sim = compute_text_similarity(
            f"{ex.get('title', '')} {ex.get('part', '')}",
            f"{incoming_pack.get('title', '')} {incoming_pack.get('part', '')}",
        )
        score = max(overlap_ratio, title_sim)
        if (overlap or score >= threshold) and score > best_rank:
            best_rank = score
            best_match = {
                "kind": "pack",
                "score": max(score, 1.0 if overlap_ratio >= 1.0 else score),
                "existing_index": idx,
                "existing": ex,
                "incoming": incoming_pack,
                "matched_words": overlap,
                "all_matched_words": all_matched_words,
                "reason": (
                    f"{len(overlap)} exact word match(es) ({int(round(overlap_ratio * 100))}% overlap)"
                    if overlap
                    else f"title similarity {int(round(title_sim * 100))}%"
                ),
            }

    if best_match is not None:
        best_match["all_matched_words"] = all_matched_words
    return best_match


def format_duplicate_comparison(match: dict[str, Any], index_label: str) -> str:
    """Format a clear side-by-side comparison block (`existing` vs `incoming` + `XX%`)."""
    kind = match["kind"]
    pct = int(round(float(match["score"]) * 100))
    ex = match["existing"]
    inc = match["incoming"]
    ex_id = str(ex.get("id") or "?")
    inc_id = str(inc.get("id") or "NEW")
    mod = str(inc.get("module") or ex.get("module") or "?")

    lines = [
        f"[DUPLICATE {pct}%] {index_label} ({kind}, module={mod}) matches existing '{ex_id}' ({match['reason']}):"
    ]
    if kind == "note":
        lines.append(
            f"  Existing [{ex_id}]: {_clip(ex.get('title', ''))} | Prompt: {_clip(ex.get('prompt', ''))}"
        )
        lines.append(
            f"  Incoming [{inc_id}]: {_clip(inc.get('title', ''))} | Prompt: {_clip(inc.get('prompt', ''))}"
        )
    elif kind == "knowledge":
        lines.append(
            f"  Existing [{ex_id}]: {_clip(ex.get('title', ''))} ({ex.get('type', '')}) | {_clip(ex.get('subtitle', ''))}"
        )
        lines.append(
            f"  Incoming [{inc_id}]: {_clip(inc.get('title', ''))} ({inc.get('type', '')}) | {_clip(inc.get('subtitle', ''))}"
        )
    else:
        ex_cnt = len(ex.get("items") or [])
        inc_cnt = len(inc.get("items") or [])
        sample_w = ", ".join((match.get("all_matched_words") or match.get("matched_words") or [])[:8])
        lines.append(
            f"  Existing [{ex_id}]: {_clip(ex.get('title', ''))} ({ex.get('tier', '')} · {ex_cnt} items)"
        )
        lines.append(
            f"  Incoming [{inc_id}]: {_clip(inc.get('title', ''))} ({inc.get('tier', '')} · {inc_cnt} items)"
        )
        if sample_w:
            lines.append(f"  Matched words: {sample_w}")
    return "\n".join(lines)


# =============================================================================
# Auto-ID Assignment, Mechanical Auto-Fill & Safe Merge Helpers
# =============================================================================


def _next_note_id(module: str, existing_ids: set[str]) -> str:
    prefix = validate_mod.MODULE_PREFIX[module]
    pattern = re.compile(rf"^{prefix}-(\d+)$")
    max_num = 0
    for item_id in existing_ids:
        match = pattern.match(item_id)
        if match:
            max_num = max(max_num, int(match.group(1)))
    next_num = max_num + 1
    candidate = f"{prefix}-{next_num:03d}"
    while candidate in existing_ids:
        next_num += 1
        candidate = f"{prefix}-{next_num:03d}"
    return candidate


def _next_kb_id(module: str, existing_ids: set[str]) -> str:
    prefix = validate_mod.MODULE_PREFIX[module]
    pattern = re.compile(rf"^KB-{prefix}-(\d+)$")
    max_num = 0
    for item_id in existing_ids:
        match = pattern.match(item_id)
        if match:
            max_num = max(max_num, int(match.group(1)))
    next_num = max_num + 1
    candidate = f"KB-{prefix}-{next_num:02d}"
    while candidate in existing_ids:
        next_num += 1
        candidate = f"KB-{prefix}-{next_num:02d}"
    return candidate


def _next_pack_id(module: str, existing_ids: set[str]) -> str:
    prefix = validate_mod.MODULE_PREFIX[module]
    pattern = re.compile(rf"^PK-{prefix}-(\d+)$")
    max_num = 0
    for item_id in existing_ids:
        match = pattern.match(item_id)
        if match:
            max_num = max(max_num, int(match.group(1)))
    next_num = max_num + 1
    candidate = f"PK-{prefix}-{next_num:02d}"
    while candidate in existing_ids:
        next_num += 1
        candidate = f"PK-{prefix}-{next_num:02d}"
    return candidate


def _autofill_note_mechanical(note: dict[str, Any], today: str, default_module: str | None) -> None:
    if not note.get("module") and default_module:
        note["module"] = default_module
    if not note.get("date"):
        note["date"] = today
    ra = note.get("readingAnatomy")
    if isinstance(ra, dict):
        if not ra.get("rawPassage") and isinstance(ra.get("passageSegments"), list):
            synthesized = "".join(
                str(seg.get("text") or "") for seg in ra["passageSegments"] if isinstance(seg, dict)
            ).strip()
            if synthesized:
                ra["rawPassage"] = synthesized


def _autofill_pack_mechanical(pack: dict[str, Any], default_module: str | None) -> None:
    if not pack.get("module") and default_module:
        pack["module"] = default_module
    pack_tier = str(pack.get("tier") or "T2")
    if not pack.get("tier"):
        pack["tier"] = pack_tier
    if not pack.get("tierLabel"):
        tier_labels = {
            "T1": "冲 7.0 必稳基本盘",
            "T2": "冲 7.5 核心提分词",
            "T3": "冲 8.0+ 高阶精准词",
            "T4": "阅读拓展混眼熟",
        }
        pack["tierLabel"] = tier_labels.get(pack_tier, "核心词包")
    if "part" not in pack:
        pack["part"] = "Part 1"
    for it in pack.get("items") or []:
        if not isinstance(it, dict):
            continue
        w = str(it.get("w") or "")
        if not it.get("k"):
            it["k"] = "phrase" if " " in w.strip() else "word"
        if not it.get("t"):
            it["t"] = pack["tier"]


def _merge_note_into(existing: dict[str, Any], incoming: dict[str, Any], today: str) -> dict[str, Any]:
    merged = copy.deepcopy(existing)
    keep_id = existing["id"]
    for k, v in incoming.items():
        if k in ("id", "module"):
            continue
        if v is None or v == "" or v == []:
            continue
        if k == "tags" and isinstance(v, list):
            old_tags = merged.get("tags") if isinstance(merged.get("tags"), list) else []
            merged["tags"] = list(dict.fromkeys([str(t) for t in old_tags] + [str(t) for t in v]))
        else:
            merged[k] = copy.deepcopy(v)
    merged["id"] = keep_id
    merged["date"] = str(incoming.get("date") or existing.get("date") or today)
    return merged


def _merge_tips_kb_into(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    today: str | None = None,
    update_existing: bool = True,
) -> dict[str, Any]:
    """Item-level deduplicated merge for `type == 'tips'` (`KB-[WSLR]-TIPS`) cards."""
    merged = copy.deepcopy(existing)
    mod = str(existing.get("module") or incoming.get("module") or "writing")
    merged["id"] = _canonical_tips_id(mod) if mod in validate_mod.MODULE_PREFIX else existing["id"]
    merged["module"] = mod
    merged["type"] = "tips"
    if not str(merged.get("title") or "").strip():
        merged["title"] = str(incoming.get("title") or "💡 随手技巧流")
    for opt_k in ("subtitle", "source"):
        if not merged.get(opt_k) and incoming.get(opt_k):
            merged[opt_k] = incoming[opt_k]
    if "pinned" not in merged and isinstance(incoming.get("pinned"), bool):
        merged["pinned"] = incoming["pinned"]

    ex_tags = merged.get("tags") if isinstance(merged.get("tags"), list) else []
    inc_tags = incoming.get("tags") if isinstance(incoming.get("tags"), list) else []
    if ex_tags or inc_tags:
        merged["tags"] = list(dict.fromkeys(str(t) for t in (ex_tags + inc_tags) if isinstance(t, str)))

    today_val = today or date.today().isoformat()
    best_card_ts = max(_ts_str(existing, "updatedAt"), _ts_str(incoming, "updatedAt"), today_val)
    if best_card_ts:
        merged["updatedAt"] = best_card_ts

    merged_items: list[dict[str, Any]] = []
    by_id: dict[str, int] = {}
    by_text: dict[str, int] = {}
    used_ids: set[str] = set()

    def _register(idx: int, item: dict[str, Any]) -> None:
        tid = str(item.get("id") or "").strip()
        nt = _normalize_text(str(item.get("text") or ""))
        if tid:
            by_id[tid] = idx
            used_ids.add(tid)
        if nt:
            by_text[nt] = idx

    for raw_ex in existing.get("items") or []:
        norm_ex = _normalize_tip_item(raw_ex, mod, used_ids, today_val)
        if norm_ex is None:
            continue
        idx = len(merged_items)
        merged_items.append(norm_ex)
        _register(idx, norm_ex)

    for raw_inc in incoming.get("items") or []:
        norm_inc = _normalize_tip_item(raw_inc, mod, used_ids, today_val)
        if norm_inc is None:
            continue
        tid = norm_inc["id"]
        nt = _normalize_text(norm_inc["text"])
        hit_idx = by_id.get(tid)
        matched_by_text = False
        if hit_idx is None and nt:
            hit_idx = by_text.get(nt)
            matched_by_text = hit_idx is not None

        if hit_idx is None:
            idx = len(merged_items)
            merged_items.append(norm_inc)
            _register(idx, norm_inc)
            continue

        if not update_existing:
            continue

        cur_it = merged_items[hit_idx]
        c_sec = _iso_to_epoch_sec(cur_it.get("updatedAt"))
        s_sec = _iso_to_epoch_sec(norm_inc.get("updatedAt"))
        c_str = _ts_str(cur_it, "updatedAt")
        s_str = _ts_str(norm_inc, "updatedAt")
        if c_sec != s_sec and c_sec > 0 and s_sec > 0:
            inc_wins = s_sec >= c_sec
        elif c_str != s_str and c_str and s_str:
            inc_wins = s_str >= c_str
        else:
            inc_wins = True

        winner = copy.deepcopy(norm_inc) if inc_wins else copy.deepcopy(cur_it)
        loser = cur_it if inc_wins else norm_inc

        # Preserve stable existing ID if matched via normalized text
        if matched_by_text and cur_it.get("id"):
            winner["id"] = cur_it["id"]

        for opt_k in ("tag", "source"):
            if not winner.get(opt_k) and loser.get(opt_k):
                winner[opt_k] = loser[opt_k]
        c_created = _ts_str(cur_it, "createdAt")
        s_created = _ts_str(norm_inc, "createdAt")
        if c_created and s_created:
            winner["createdAt"] = min(c_created, s_created)
        elif c_created or s_created:
            winner["createdAt"] = c_created or s_created
        if "tone" not in winner and loser.get("tone") in validate_mod.VALID_RULE_TONES:
            winner["tone"] = loser["tone"]
        if "pinned" not in winner and isinstance(loser.get("pinned"), bool):
            winner["pinned"] = loser["pinned"]
        elif cur_it.get("pinned") is True and "pinned" not in (raw_inc if isinstance(raw_inc, dict) else {}):
            winner["pinned"] = True

        best_it_ts = max(c_str, s_str)
        if best_it_ts:
            winner["updatedAt"] = best_it_ts

        merged_items[hit_idx] = winner
        _register(hit_idx, winner)

    merged["items"] = merged_items
    return merged


def _merge_kb_into(
    existing: dict[str, Any],
    incoming: dict[str, Any],
    today: str | None = None,
) -> dict[str, Any]:
    if _is_tips_card(existing) and _is_tips_card(incoming):
        return _merge_tips_kb_into(existing, incoming, today=today)
    merged = copy.deepcopy(existing)
    if existing.get("type") == "table" and incoming.get("type") == "table":
        ex_headers = existing.get("headers") or []
        inc_headers = incoming.get("headers") or []
        if len(ex_headers) == len(inc_headers) and ex_headers:
            ex_rows = list(existing.get("rows") or [])
            seen = {tuple(_normalize_text(c) for c in r) for r in ex_rows if isinstance(r, list)}
            for r in incoming.get("rows") or []:
                if isinstance(r, list):
                    sig = tuple(_normalize_text(c) for c in r)
                    if sig not in seen:
                        seen.add(sig)
                        ex_rows.append(copy.deepcopy(r))
            merged["rows"] = ex_rows
            if incoming.get("subtitle"):
                merged["subtitle"] = incoming["subtitle"]
            return merged
    elif existing.get("type") == "rules" and incoming.get("type") == "rules":
        ex_items = list(existing.get("items") or [])
        seen_txt = {
            _normalize_text(it["text"] if isinstance(it, dict) else str(it))
            for it in ex_items
        }
        for it in incoming.get("items") or []:
            txt = _normalize_text(it["text"] if isinstance(it, dict) else str(it))
            if txt not in seen_txt:
                seen_txt.add(txt)
                ex_items.append(copy.deepcopy(it))
        merged["items"] = ex_items
        return merged

    # Fallback: update non-empty fields keeping existing ID
    keep_id = existing["id"]
    for k, v in incoming.items():
        if k not in ("id", "module") and v not in (None, "", []):
            merged[k] = copy.deepcopy(v)
    merged["id"] = keep_id
    return merged


def _merge_pack_into(existing: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    merged = copy.deepcopy(existing)
    ex_items = list(existing.get("items") or [])
    seen_w = {
        str(it.get("w") or "").strip().lower()
        for it in ex_items
        if isinstance(it, dict) and it.get("w")
    }
    for it in incoming.get("items") or []:
        if not isinstance(it, dict) or not it.get("w"):
            continue
        wk = str(it["w"]).strip().lower()
        if wk not in seen_w:
            seen_w.add(wk)
            ex_items.append(copy.deepcopy(it))
    merged["items"] = ex_items
    return merged


def _write_json_file(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def add_entries(
    raw_text: str,
    profile: str,
    data_dir: Path | None = None,
    today_str: str | None = None,
    default_module: str | None = None,
    threshold: float = DEFAULT_SIMILARITY_THRESHOLD,
    duplicate_policy: str = "block",
    prompt_fn: Callable[[dict[str, Any], str], str] | None = None,
    dry_run: bool = False,
) -> tuple[bool, list[str], dict[str, Any]]:
    """Parse, normalize, dedup-check, assign IDs, validate transactionally, and persist entries.

    `duplicate_policy`:
        - "block": report side-by-side comparison and refuse write if any duplicate >= threshold is found.
        - "skip": skip flagged duplicates and persist all non-duplicate entries.
        - "merge": merge flagged duplicates into matched existing entries (preserving IDs).
        - "force": add flagged duplicates as new entries with fresh IDs.
        - "prompt": invoke `prompt_fn(match, label)` returning "skip" | "merge" | "force".
    """
    cleaned = strip_markdown_fences(raw_text)
    if not cleaned:
        return False, ["Empty input: provide JSON via --file or stdin."], {}

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        return (
            False,
            [f"Invalid input JSON (line {exc.lineno}, col {exc.colno}): {exc.msg}"],
            {},
        )

    try:
        incoming_notes, incoming_kb, incoming_packs = normalize_incoming_payload(parsed)
    except ValueError as exc:
        return False, [str(exc)], {}

    if not incoming_notes and not incoming_kb and not incoming_packs:
        return False, ["No notes, knowledge cards, or packs found in input JSON."], {}

    meta_raw, module_files, load_errors = validate_mod.load_profile_from_disk(
        profile, data_dir=data_dir
    )
    if load_errors or meta_raw is None:
        return False, load_errors or [f"Failed to load profile '{profile}'."], {}

    # Work on deep copies so disk files are never modified unless validation succeeds.
    updated_meta = copy.deepcopy(meta_raw)
    updated_modules: dict[str, dict[str, Any]] = copy.deepcopy(module_files)

    existing_note_ids: set[str] = set()
    existing_kb_ids: set[str] = set()
    existing_pack_ids: set[str] = set()
    for mod_name in validate_mod.MODULES:
        mdata = updated_modules.get(mod_name, {})
        for n in mdata.get("notes", []):
            if isinstance(n, dict) and isinstance(n.get("id"), str):
                existing_note_ids.add(n["id"])
        for k in mdata.get("knowledge", []):
            if isinstance(k, dict) and isinstance(k.get("id"), str):
                existing_kb_ids.add(k["id"])
        for pk in mdata.get("packs", []) or []:
            if isinstance(pk, dict) and isinstance(pk.get("id"), str):
                existing_pack_ids.add(pk["id"])

    today = today_str or date.today().isoformat()
    touched_modules: set[str] = set()
    added_note_ids: list[str] = []
    merged_note_ids: list[str] = []
    added_kb_ids: list[str] = []
    merged_kb_ids: list[str] = []
    added_pack_ids: list[str] = []
    merged_pack_ids: list[str] = []
    reassigned: list[str] = []
    duplicate_reports: list[str] = []
    skipped_duplicates: list[dict[str, Any]] = []
    blocked_duplicates: list[dict[str, Any]] = []
    pre_errors: list[str] = []

    def resolve_duplicate(match: dict[str, Any], label: str) -> str:
        report = format_duplicate_comparison(match, label)
        duplicate_reports.append(report)
        if duplicate_policy == "prompt" and prompt_fn is not None:
            decision = prompt_fn(match, report)
            if decision in ("skip", "merge", "force"):
                return decision
            return "skip"
        return duplicate_policy

    # 1. Process incoming notes
    for idx, raw_note in enumerate(incoming_notes):
        note = copy.deepcopy(raw_note)
        _autofill_note_mechanical(note, today=today, default_module=default_module)
        mod = note.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULE_PREFIX:
            pre_errors.append(
                f"incoming notes[{idx}].module: required value in "
                f"{list(validate_mod.MODULES)}, got {mod!r}"
            )
            continue

        mod_notes = updated_modules[mod].setdefault("notes", [])
        dup = find_best_note_match(mod_notes, note, threshold=threshold)
        if dup is not None:
            action = resolve_duplicate(dup, f"notes[{idx}]")
            if action == "block":
                blocked_duplicates.append(dup)
                continue
            if action == "skip":
                skipped_duplicates.append(dup)
                continue
            if action == "merge":
                ex_idx = dup["existing_index"]
                mod_notes[ex_idx] = _merge_note_into(mod_notes[ex_idx], note, today=today)
                merged_note_ids.append(mod_notes[ex_idx]["id"])
                touched_modules.add(mod)
                continue

        raw_id = note.get("id")
        if not isinstance(raw_id, str) or not raw_id.strip():
            new_id = _next_note_id(mod, existing_note_ids)
            note["id"] = new_id
            reassigned.append(f"assigned note id '{new_id}' (was missing)")
        elif raw_id in existing_note_ids:
            new_id = _next_note_id(mod, existing_note_ids)
            note["id"] = new_id
            reassigned.append(f"reassigned duplicate note id '{raw_id}' -> '{new_id}'")

        existing_note_ids.add(note["id"])
        mod_notes.append(note)
        touched_modules.add(mod)
        added_note_ids.append(note["id"])

    # 2. Process incoming knowledge cards
    for idx, raw_kb in enumerate(incoming_kb):
        card = copy.deepcopy(raw_kb)
        _autofill_kb_mechanical(card, today=today, default_module=default_module)
        mod = card.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULE_PREFIX:
            pre_errors.append(
                f"incoming knowledge[{idx}].module: required value in "
                f"{list(validate_mod.MODULES)}, got {mod!r}"
            )
            continue

        mod_kb = updated_modules[mod].setdefault("knowledge", [])

        # Singleton tips stream (KB-[WSLR]-TIPS): item-level merge, never rename to KB-*-01 or wipe existing tips
        if _is_tips_card(card):
            canonical_id = _canonical_tips_id(mod)
            card["id"] = canonical_id
            card["type"] = "tips"
            ex_idx = next(
                (
                    i
                    for i, ex in enumerate(mod_kb)
                    if isinstance(ex, dict) and (ex.get("id") == canonical_id or _is_tips_card(ex))
                ),
                -1,
            )
            if ex_idx >= 0:
                mod_kb[ex_idx] = _merge_tips_kb_into(
                    mod_kb[ex_idx],
                    card,
                    today=today,
                    update_existing=(duplicate_policy != "skip"),
                )
                existing_kb_ids.add(canonical_id)
                merged_kb_ids.append(canonical_id)
                touched_modules.add(mod)
            else:
                dedup_card = _merge_tips_kb_into(
                    {
                        "id": canonical_id,
                        "module": mod,
                        "title": card.get("title") or "💡 随手技巧流",
                        "type": "tips",
                        "items": [],
                    },
                    card,
                    today=today,
                )
                existing_kb_ids.add(canonical_id)
                mod_kb.append(dedup_card)
                touched_modules.add(mod)
                added_kb_ids.append(canonical_id)
            continue

        dup = find_best_kb_match(mod_kb, card, threshold=threshold)
        if dup is not None:
            action = resolve_duplicate(dup, f"knowledge[{idx}]")
            if action == "block":
                blocked_duplicates.append(dup)
                continue
            if action == "skip":
                skipped_duplicates.append(dup)
                continue
            if action == "merge":
                ex_idx = dup["existing_index"]
                mod_kb[ex_idx] = _merge_kb_into(mod_kb[ex_idx], card, today=today)
                merged_kb_ids.append(mod_kb[ex_idx]["id"])
                touched_modules.add(mod)
                continue

        raw_id = card.get("id")
        if not isinstance(raw_id, str) or not raw_id.strip():
            new_id = _next_kb_id(mod, existing_kb_ids)
            card["id"] = new_id
            reassigned.append(f"assigned knowledge id '{new_id}' (was missing)")
        elif raw_id in existing_kb_ids:
            new_id = _next_kb_id(mod, existing_kb_ids)
            card["id"] = new_id
            reassigned.append(f"reassigned duplicate knowledge id '{raw_id}' -> '{new_id}'")

        existing_kb_ids.add(card["id"])
        mod_kb.append(card)
        touched_modules.add(mod)
        added_kb_ids.append(card["id"])

    # 3. Process incoming vocabulary/phrase packs
    for idx, raw_pk in enumerate(incoming_packs):
        pack = copy.deepcopy(raw_pk)
        _autofill_pack_mechanical(pack, default_module=default_module)
        mod = pack.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULE_PREFIX:
            pre_errors.append(
                f"incoming packs[{idx}].module: required value in "
                f"{list(validate_mod.MODULES)}, got {mod!r}"
            )
            continue

        mod_packs = updated_modules[mod].setdefault("packs", [])
        dup = find_best_pack_match(mod_packs, pack, threshold=threshold)
        if dup is not None:
            action = resolve_duplicate(dup, f"packs[{idx}]")
            if action == "block":
                blocked_duplicates.append(dup)
                continue
            if action == "skip":
                skipped_duplicates.append(dup)
                continue
            if action == "merge":
                ex_idx = dup["existing_index"]
                mod_packs[ex_idx] = _merge_pack_into(mod_packs[ex_idx], pack)
                merged_pack_ids.append(mod_packs[ex_idx]["id"])
                touched_modules.add(mod)
                continue

        raw_id = pack.get("id")
        if not isinstance(raw_id, str) or not raw_id.strip():
            new_id = _next_pack_id(mod, existing_pack_ids)
            pack["id"] = new_id
            reassigned.append(f"assigned pack id '{new_id}' (was missing)")
        elif raw_id in existing_pack_ids:
            new_id = _next_pack_id(mod, existing_pack_ids)
            pack["id"] = new_id
            reassigned.append(f"reassigned duplicate pack id '{raw_id}' -> '{new_id}'")

        existing_pack_ids.add(pack["id"])
        mod_packs.append(pack)
        touched_modules.add(mod)
        added_pack_ids.append(pack["id"])

    if pre_errors:
        return False, pre_errors, {"duplicate_reports": duplicate_reports}

    if blocked_duplicates:
        block_errors = [
            f"Blocked {len(blocked_duplicates)} suspected duplicate entry/entries "
            f"(threshold={int(round(threshold * 100))}%). Re-run with --skip-duplicates, --merge, or --force."
        ]
        return (
            False,
            block_errors,
            {
                "profile": profile,
                "blocked_duplicates": len(blocked_duplicates),
                "duplicate_reports": duplicate_reports,
            },
        )

    summary_base = {
        "profile": profile,
        "dry_run": dry_run,
        "added_notes": added_note_ids,
        "merged_notes": merged_note_ids,
        "added_knowledge": added_kb_ids,
        "merged_knowledge": merged_kb_ids,
        "added_packs": added_pack_ids,
        "merged_packs": merged_pack_ids,
        "skipped_duplicates": len(skipped_duplicates),
        "duplicate_reports": duplicate_reports,
        "touched_modules": sorted(touched_modules),
        "reassigned": reassigned,
        "lastUpdated": today,
    }

    if not touched_modules:
        summary_base["totals"] = {}
        return True, [], summary_base

    updated_meta["lastUpdated"] = today

    val_errors, stats = validate_mod.validate_profile_data(
        updated_meta,
        updated_modules,
        expected_profile=profile,
        profile_label=profile,
    )
    if val_errors:
        return False, val_errors, summary_base

    # Persist changes only after full validation passes (and not dry-run).
    if not dry_run:
        profile_dir = (data_dir or validate_mod.DATA_DIR) / profile
        for mod_name in sorted(touched_modules):
            _write_json_file(profile_dir / f"{mod_name}.json", updated_modules[mod_name])
        _write_json_file(profile_dir / "meta.json", updated_meta)

    summary_base["totals"] = stats
    return True, [], summary_base


def _read_input_text(file_arg: str | None) -> str:
    if file_arg and file_arg != "-":
        path = Path(file_arg)
        if not path.is_file():
            raise FileNotFoundError(f"Input JSON file not found: {path}")
        return path.read_text(encoding="utf-8-sig")

    if hasattr(sys.stdin, "reconfigure"):
        try:
            sys.stdin.reconfigure(encoding="utf-8")
        except Exception:
            pass
    return sys.stdin.read()


def _interactive_duplicate_prompt(_match: dict[str, Any], report: str) -> str:
    print(report, file=sys.stderr)
    while True:
        try:
            ans = input("  Choose action: [s]kip (default) / [m]erge into existing / [a]dd as new: ").strip().lower()
        except EOFError:
            return "skip"
        if ans in ("", "s", "skip"):
            return "skip"
        if ans in ("m", "merge"):
            return "merge"
        if ans in ("a", "add", "f", "force"):
            return "force"
        print("  Please enter s, m, or a.", file=sys.stderr)


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Append IELTS Folio notes/knowledge/packs JSON with similarity dedup guard."
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default="personal",
        help="Target profile to update (default: personal).",
    )
    parser.add_argument(
        "--file",
        default=None,
        help="Path to input JSON file (reads from stdin if omitted or '-').",
    )
    parser.add_argument(
        "--module",
        choices=validate_mod.MODULES,
        default=None,
        help="Optional default module to auto-fill when incoming JSON omits 'module'.",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_SIMILARITY_THRESHOLD,
        help=f"Similarity dedup threshold in [0.0, 1.0] (default: {DEFAULT_SIMILARITY_THRESHOLD}).",
    )
    dup_group = parser.add_mutually_exclusive_group()
    dup_group.add_argument(
        "--skip-duplicates",
        action="store_true",
        help="Automatically skip suspected duplicate entries and import remaining non-duplicates.",
    )
    dup_group.add_argument(
        "--merge",
        action="store_true",
        help="Merge suspected duplicate entries into their matched existing entries.",
    )
    dup_group.add_argument(
        "--force",
        action="store_true",
        help="Force adding suspected duplicates as brand-new entries.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run dedup check and schema validation without writing any files.",
    )
    parser.add_argument(
        "--data-dir",
        default=None,
        help="Optional custom base data directory (default: data/).",
    )
    parser.add_argument(
        "--build",
        action="store_true",
        help="Rebuild standalone offline HTML after appending and validating.",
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

    try:
        raw_text = _read_input_text(args.file)
    except OSError as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        return 1

    if args.force:
        policy = "force"
    elif args.merge:
        policy = "merge"
    elif args.skip_duplicates:
        policy = "skip"
    elif args.file and args.file != "-" and sys.stdin.isatty():
        policy = "prompt"
    else:
        policy = "block"

    data_dir = Path(args.data_dir) if args.data_dir else None
    ok, errors, summary = add_entries(
        raw_text,
        profile=args.profile,
        data_dir=data_dir,
        default_module=args.module,
        threshold=args.threshold,
        duplicate_policy=policy,
        prompt_fn=_interactive_duplicate_prompt if policy == "prompt" else None,
        dry_run=args.dry_run,
    )

    if policy != "prompt":
        for report in summary.get("duplicate_reports", []):
            print(report, file=sys.stderr)

    if not ok:
        print(f"[FAIL] could not add entries to profile '{args.profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    for note_msg in summary.get("reassigned", []):
        print(f"[INFO] {note_msg}")

    tag = "[DRY-RUN OK]" if args.dry_run else "[OK]"
    print(
        f"{tag} profile '{args.profile}' updated "
        f"(+{len(summary['added_notes'])}/~{len(summary['merged_notes'])} note(s), "
        f"+{len(summary['added_knowledge'])}/~{len(summary['merged_knowledge'])} KB, "
        f"+{len(summary['added_packs'])}/~{len(summary['merged_packs'])} pack(s), "
        f"skipped={summary['skipped_duplicates']}, lastUpdated={summary['lastUpdated']})."
    )

    if args.build and not args.dry_run:
        build_ok, target_path, build_errors = build_mod.build_profile(
            args.profile, out_path=args.out, data_dir=data_dir
        )
        if not build_ok or target_path is None:
            print("[FAIL] build failed after adding notes:", file=sys.stderr)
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
