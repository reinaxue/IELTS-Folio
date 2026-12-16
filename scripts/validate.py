#!/usr/bin/env python3
"""Validate IELTS Folio profile data against schema/ielts-folio.schema.json rules.

Pure Python 3 standard library only (zero third-party dependencies).

Usage:
    python scripts/validate.py --profile demo
    python scripts/validate.py --profile personal
    python scripts/validate.py --all
"""

from __future__ import annotations

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import sys
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SCHEMA_PATH = ROOT_DIR / "schema" / "ielts-folio.schema.json"

PROFILES = ("demo", "personal")
MODULES = ("writing", "speaking", "listening", "reading")
MODULE_PREFIX = {
    "writing": "W",
    "speaking": "S",
    "listening": "L",
    "reading": "R",
}

VALID_THEMES = {"botanical", "oxford", "minimal"}
VALID_DIAG_TYPES = {"grammar", "vocab", "register", "good"}
VALID_SEG_ROLES = {"plain", "subj", "verb", "obj", "mod", "purp", "conflict"}
VALID_STEP_KINDS = {"step", "warn"}
VALID_KB_TYPES = {"table", "rules"}
VALID_COL_TYPES = {"key", "normal", "good", "muted"}
VALID_RULE_TONES = {"good", "muted"}
VALID_PACK_TIERS = {"T1", "T2", "T3", "T4"}
VALID_PACK_KINDS = {"word", "phrase"}

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
NOTE_ID_RE = re.compile(r"^([WSLR])-\d{3,}$")
KB_ID_RE = re.compile(r"^KB-([WSLR])-\d{2,}$")
PACK_ID_RE = re.compile(r"^PK-([WSLR])-(?:\d{2,}|CUSTOM)$")


def configure_utf8_stdio() -> None:
    """Ensure UTF-8 console output on Windows without crashing on non-UTF-8 codepages."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def load_json_file(path: Path) -> tuple[Any | None, str | None]:
    """Read and parse a UTF-8 JSON file, returning (data, error_message)."""
    if not path.exists():
        return None, f"Missing file: {path}"
    if not path.is_file():
        return None, f"Expected a file, got directory or non-file: {path}"
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        return None, f"Failed to read {path}: {exc}"
    try:
        return json.loads(raw), None
    except json.JSONDecodeError as exc:
        return None, f"Invalid JSON in {path} (line {exc.lineno}, col {exc.colno}): {exc.msg}"


def _is_non_empty_str(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _check_optional_str(obj: dict[str, Any], key: str, ctx: str, errors: list[str]) -> None:
    if key in obj and not isinstance(obj[key], str):
        errors.append(f"{ctx}.{key}: must be a string")


def _check_str_list(value: Any, ctx: str, errors: list[str], non_empty_items: bool = False) -> bool:
    if not isinstance(value, list):
        errors.append(f"{ctx}: must be a list of strings")
        return False
    ok = True
    for idx, item in enumerate(value):
        if not isinstance(item, str):
            errors.append(f"{ctx}[{idx}]: must be a string")
            ok = False
        elif non_empty_items and not item.strip():
            errors.append(f"{ctx}[{idx}]: must be a non-empty string")
            ok = False
    return ok


def _validate_versions(versions: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(versions, list):
        errors.append(f"{ctx}: must be a list")
        return
    for idx, item in enumerate(versions):
        vctx = f"{ctx}[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{vctx}: must be an object")
            continue
        if not _is_non_empty_str(item.get("text")):
            errors.append(f"{vctx}.text: required non-empty string")
        _check_optional_str(item, "tag", vctx, errors)
        _check_optional_str(item, "note", vctx, errors)


def _validate_speaking_card(card: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(card, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(card, "part", ctx, errors)
    if "cuePoints" in card:
        _check_str_list(card["cuePoints"], f"{ctx}.cuePoints", errors)
    if "versions" in card:
        _validate_versions(card["versions"], f"{ctx}.versions", errors)
    if "idioms" in card:
        idioms = card["idioms"]
        if not isinstance(idioms, list):
            errors.append(f"{ctx}.idioms: must be a list")
        else:
            for idx, item in enumerate(idioms):
                ictx = f"{ctx}.idioms[{idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{ictx}: must be an object")
                    continue
                if not _is_non_empty_str(item.get("phrase")):
                    errors.append(f"{ictx}.phrase: required non-empty string")
                if not _is_non_empty_str(item.get("meaning")):
                    errors.append(f"{ictx}.meaning: required non-empty string")
                _check_optional_str(item, "example", ictx, errors)
    if "pronunciationTips" in card:
        _check_str_list(card["pronunciationTips"], f"{ctx}.pronunciationTips", errors)


def _validate_listening_card(card: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(card, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(card, "section", ctx, errors)
    _check_optional_str(card, "audioHint", ctx, errors)
    if "dictationItems" in card:
        items = card["dictationItems"]
        if not isinstance(items, list):
            errors.append(f"{ctx}.dictationItems: must be a list")
            return
        for idx, item in enumerate(items):
            ictx = f"{ctx}.dictationItems[{idx}]"
            if not isinstance(item, dict):
                errors.append(f"{ictx}: must be an object")
                continue
            sentence = item.get("sentence")
            blanks = item.get("blanks")
            sentence_ok = isinstance(sentence, str)
            if not sentence_ok:
                errors.append(f"{ictx}.sentence: required string")
            blanks_ok = False
            if "blanks" not in item:
                errors.append(f"{ictx}.blanks: required list of strings")
            else:
                blanks_ok = _check_str_list(blanks, f"{ictx}.blanks", errors, non_empty_items=True)
            if sentence_ok and blanks_ok:
                placeholder_count = sentence.count("___")
                if placeholder_count != len(blanks):
                    errors.append(
                        f"{ictx}: '___' placeholder count ({placeholder_count}) "
                        f"does not match blanks length ({len(blanks)})"
                    )
            _check_optional_str(item, "phoneticTip", ictx, errors)
            _check_optional_str(item, "trap", ictx, errors)


def _validate_reading_anatomy(ra: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(ra, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(ra, "questionType", ctx, errors)
    _check_optional_str(ra, "paragraphTitle", ctx, errors)
    _check_optional_str(ra, "answer", ctx, errors)
    _check_optional_str(ra, "rawPassage", ctx, errors)
    _check_optional_str(ra, "logicSummary", ctx, errors)

    sent_ids: set[str] = set()
    if "paragraphSentences" in ra:
        psents = ra["paragraphSentences"]
        if not isinstance(psents, list):
            errors.append(f"{ctx}.paragraphSentences: must be a list")
        else:
            for idx, ps in enumerate(psents):
                pctx = f"{ctx}.paragraphSentences[{idx}]"
                if not isinstance(ps, dict):
                    errors.append(f"{pctx}: must be an object")
                    continue
                for req in ("id", "num", "text"):
                    if not _is_non_empty_str(ps.get(req)):
                        errors.append(f"{pctx}.{req}: required non-empty string")
                sid = ps.get("id")
                if isinstance(sid, str) and sid.strip():
                    if sid in sent_ids:
                        errors.append(f"{pctx}.id: duplicate sentence id '{sid}'")
                    else:
                        sent_ids.add(sid)

    if "subQuestions" in ra:
        sqs = ra["subQuestions"]
        if not isinstance(sqs, list):
            errors.append(f"{ctx}.subQuestions: must be a list")
        else:
            seen_qids: set[str] = set()
            for idx, sq in enumerate(sqs):
                qctx = f"{ctx}.subQuestions[{idx}]"
                if not isinstance(sq, dict):
                    errors.append(f"{qctx}: must be an object")
                    continue
                for req in ("id", "label", "question"):
                    if not _is_non_empty_str(sq.get(req)):
                        errors.append(f"{qctx}.{req}: required non-empty string")
                qid = sq.get("id")
                if isinstance(qid, str) and qid.strip():
                    if qid in seen_qids:
                        errors.append(f"{qctx}.id: duplicate sub-question id '{qid}'")
                    else:
                        seen_qids.add(qid)
                if "keywords" in sq:
                    if not isinstance(sq["keywords"], list):
                        errors.append(f"{qctx}.keywords: must be a list")
                    else:
                        for kidx, kw in enumerate(sq["keywords"]):
                            kctx = f"{qctx}.keywords[{kidx}]"
                            if not isinstance(kw, dict):
                                errors.append(f"{kctx}: must be an object")
                                continue
                            if not _is_non_empty_str(kw.get("word")):
                                errors.append(f"{kctx}.word: required non-empty string")
                            if not _is_non_empty_str(kw.get("match")):
                                errors.append(f"{kctx}.match: required non-empty string")
                            _check_optional_str(kw, "role", kctx, errors)
                if "targetSentenceIds" in sq and _check_str_list(sq["targetSentenceIds"], f"{qctx}.targetSentenceIds", errors):
                    if sent_ids:
                        for tid in sq["targetSentenceIds"]:
                            if tid not in sent_ids:
                                errors.append(f"{qctx}.targetSentenceIds: '{tid}' not in paragraphSentences ({sorted(sent_ids)})")
                if "highlightTerms" in sq:
                    _check_str_list(sq["highlightTerms"], f"{qctx}.highlightTerms", errors)
                if "locateTrace" in sq:
                    _check_str_list(sq["locateTrace"], f"{qctx}.locateTrace", errors)
                _validate_reading_anatomy(sq, qctx, errors)

    if "options" in ra:
        options = ra["options"]
        if not isinstance(options, list):
            errors.append(f"{ctx}.options: must be a list")
        else:
            for idx, opt in enumerate(options):
                octx = f"{ctx}.options[{idx}]"
                if not isinstance(opt, dict):
                    errors.append(f"{octx}: must be an object")
                    continue
                if not _is_non_empty_str(opt.get("key")):
                    errors.append(f"{octx}.key: required non-empty string")
                if not _is_non_empty_str(opt.get("text")):
                    errors.append(f"{octx}.text: required non-empty string")
                if "correct" in opt and not isinstance(opt["correct"], bool):
                    errors.append(f"{octx}.correct: must be a boolean")
                _check_optional_str(opt, "why", octx, errors)

    relation_ids: set[str] = set()
    if "relations" in ra:
        relations = ra["relations"]
        if not isinstance(relations, list):
            errors.append(f"{ctx}.relations: must be a list")
        else:
            for idx, rel in enumerate(relations):
                rctx = f"{ctx}.relations[{idx}]"
                if not isinstance(rel, dict):
                    errors.append(f"{rctx}: must be an object")
                    continue
                for req_field in ("id", "num", "kind", "source", "target", "detail"):
                    if not isinstance(rel.get(req_field), str):
                        errors.append(f"{rctx}.{req_field}: required string")
                rel_id = rel.get("id")
                if isinstance(rel_id, str):
                    if not rel_id.strip():
                        errors.append(f"{rctx}.id: must be a non-empty string")
                    elif rel_id in relation_ids:
                        errors.append(f"{rctx}.id: duplicate relation id '{rel_id}'")
                    else:
                        relation_ids.add(rel_id)

    def _validate_segments(key: str, check_links: bool) -> None:
        if key not in ra:
            return
        segs = ra[key]
        if not isinstance(segs, list):
            errors.append(f"{ctx}.{key}: must be a list")
            return
        for idx, seg in enumerate(segs):
            sctx = f"{ctx}.{key}[{idx}]"
            if not isinstance(seg, dict):
                errors.append(f"{sctx}: must be an object")
                continue
            role = seg.get("role")
            if not isinstance(role, str) or role not in VALID_SEG_ROLES:
                errors.append(
                    f"{sctx}.role: required value in {sorted(VALID_SEG_ROLES)}, got {role!r}"
                )
            if not isinstance(seg.get("text"), str):
                errors.append(f"{sctx}.text: required string")
            if check_links or "anchors" in seg:
                if "anchors" in seg and _check_str_list(seg["anchors"], f"{sctx}.anchors", errors):
                    for aid in seg["anchors"]:
                        if aid not in relation_ids:
                            errors.append(
                                f"{sctx}.anchors: anchor '{aid}' does not match any relation id "
                                f"(available: {sorted(relation_ids)})"
                            )
                _check_optional_str(seg, "anchorNum", sctx, errors)
            if check_links or "refs" in seg:
                if "refs" in seg and _check_str_list(seg["refs"], f"{sctx}.refs", errors):
                    for rid in seg["refs"]:
                        if rid not in relation_ids:
                            errors.append(
                                f"{sctx}.refs: ref '{rid}' does not match any relation id "
                                f"(available: {sorted(relation_ids)})"
                            )
                _check_optional_str(seg, "refBadge", sctx, errors)

    _validate_segments("passageSegments", check_links=True)
    _validate_segments("statementSegments", check_links=False)

    if "steps" in ra:
        steps = ra["steps"]
        if not isinstance(steps, list):
            errors.append(f"{ctx}.steps: must be a list")
        else:
            for idx, step in enumerate(steps):
                sctx = f"{ctx}.steps[{idx}]"
                if not isinstance(step, dict):
                    errors.append(f"{sctx}: must be an object")
                    continue
                if not isinstance(step.get("text"), str):
                    errors.append(f"{sctx}.text: required string")
                if "kind" in step and step["kind"] not in VALID_STEP_KINDS:
                    errors.append(
                        f"{sctx}.kind: must be one of {sorted(VALID_STEP_KINDS)}, got {step['kind']!r}"
                    )


def validate_note(
    note: Any,
    ctx: str,
    seen_note_ids: set[str],
    errors: list[str],
    expected_module: str | None = None,
) -> None:
    """Validate a single note object against schema/ielts-folio.schema.json."""
    if not isinstance(note, dict):
        errors.append(f"{ctx}: note must be an object")
        return

    note_id = note.get("id")
    module = note.get("module")
    title = note.get("title")

    label = f"{ctx} (id={note_id!r})" if isinstance(note_id, str) else ctx

    if not isinstance(module, str) or module not in MODULE_PREFIX:
        errors.append(f"{label}.module: required value in {list(MODULES)}, got {module!r}")
        module_valid = False
    else:
        module_valid = True
        if expected_module is not None and module != expected_module:
            errors.append(
                f"{label}.module: expected '{expected_module}' for {expected_module}.json, got '{module}'"
            )

    if not isinstance(note_id, str):
        errors.append(f"{label}.id: required string matching ^[WSLR]-\\d{{3,}}$")
    else:
        match = NOTE_ID_RE.match(note_id)
        if not match:
            errors.append(f"{label}.id: '{note_id}' must match ^[WSLR]-\\d{{3,}}$")
        else:
            if module_valid and match.group(1) != MODULE_PREFIX[module]:
                errors.append(
                    f"{label}.id: prefix '{match.group(1)}' does not match module "
                    f"'{module}' (expected '{MODULE_PREFIX[module]}-...')"
                )
        if note_id in seen_note_ids:
            errors.append(f"{label}.id: duplicate note id '{note_id}'")
        else:
            seen_note_ids.add(note_id)

    if not _is_non_empty_str(title):
        errors.append(f"{label}.title: required non-empty string")

    for opt_str in ("date", "source", "band", "prompt", "attempt", "verdict", "baseline"):
        _check_optional_str(note, opt_str, label, errors)

    if "diagnosis" in note:
        diag = note["diagnosis"]
        if not isinstance(diag, list):
            errors.append(f"{label}.diagnosis: must be a list")
        else:
            for idx, item in enumerate(diag):
                dctx = f"{label}.diagnosis[{idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{dctx}: must be an object")
                    continue
                if not isinstance(item.get("label"), str):
                    errors.append(f"{dctx}.label: required string")
                if not isinstance(item.get("text"), str):
                    errors.append(f"{dctx}.text: required string")
                if "type" in item and item["type"] not in VALID_DIAG_TYPES:
                    errors.append(
                        f"{dctx}.type: must be one of {sorted(VALID_DIAG_TYPES)}, got {item['type']!r}"
                    )

    if "writingVersions" in note:
        _validate_versions(note["writingVersions"], f"{label}.writingVersions", errors)

    if "speakingCard" in note:
        _validate_speaking_card(note["speakingCard"], f"{label}.speakingCard", errors)

    if "listeningCard" in note:
        _validate_listening_card(note["listeningCard"], f"{label}.listeningCard", errors)

    if "readingAnatomy" in note:
        _validate_reading_anatomy(note["readingAnatomy"], f"{label}.readingAnatomy", errors)

    if "extensions" in note:
        exts = note["extensions"]
        if not isinstance(exts, list):
            errors.append(f"{label}.extensions: must be a list")
        else:
            for idx, item in enumerate(exts):
                ectx = f"{label}.extensions[{idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{ectx}: must be an object")
                    continue
                if not isinstance(item.get("key"), str):
                    errors.append(f"{ectx}.key: required string")
                if not isinstance(item.get("val"), str):
                    errors.append(f"{ectx}.val: required string")
                if "muted" in item and not isinstance(item["muted"], bool):
                    errors.append(f"{ectx}.muted: must be a boolean")

    if "tags" in note:
        _check_str_list(note["tags"], f"{label}.tags", errors)


def validate_knowledge(
    card: Any,
    ctx: str,
    seen_kb_ids: set[str],
    errors: list[str],
    expected_module: str | None = None,
) -> None:
    """Validate a single knowledge card object against schema/ielts-folio.schema.json."""
    if not isinstance(card, dict):
        errors.append(f"{ctx}: knowledge card must be an object")
        return

    kb_id = card.get("id")
    module = card.get("module")
    title = card.get("title")
    kb_type = card.get("type")

    label = f"{ctx} (id={kb_id!r})" if isinstance(kb_id, str) else ctx

    if not isinstance(module, str) or module not in MODULE_PREFIX:
        errors.append(f"{label}.module: required value in {list(MODULES)}, got {module!r}")
        module_valid = False
    else:
        module_valid = True
        if expected_module is not None and module != expected_module:
            errors.append(
                f"{label}.module: expected '{expected_module}' for {expected_module}.json, got '{module}'"
            )

    if not isinstance(kb_id, str):
        errors.append(f"{label}.id: required string matching ^KB-[WSLR]-\\d{{2,}}$")
    else:
        match = KB_ID_RE.match(kb_id)
        if not match:
            errors.append(f"{label}.id: '{kb_id}' must match ^KB-[WSLR]-\\d{{2,}}$")
        else:
            if module_valid and match.group(1) != MODULE_PREFIX[module]:
                errors.append(
                    f"{label}.id: prefix 'KB-{match.group(1)}' does not match module "
                    f"'{module}' (expected 'KB-{MODULE_PREFIX[module]}-...')"
                )
        if kb_id in seen_kb_ids:
            errors.append(f"{label}.id: duplicate knowledge id '{kb_id}'")
        else:
            seen_kb_ids.add(kb_id)

    if not _is_non_empty_str(title):
        errors.append(f"{label}.title: required non-empty string")
    _check_optional_str(card, "subtitle", label, errors)

    if kb_type not in VALID_KB_TYPES:
        errors.append(f"{label}.type: required value in {sorted(VALID_KB_TYPES)}, got {kb_type!r}")
        return

    if kb_type == "table":
        headers = card.get("headers")
        headers_ok = False
        if "headers" not in card:
            errors.append(f"{label}.headers: required non-empty list of strings for table card")
        elif _check_str_list(headers, f"{label}.headers", errors):
            if len(headers) == 0:
                errors.append(f"{label}.headers: must not be empty")
            else:
                headers_ok = True

        if "colTypes" in card:
            col_types = card["colTypes"]
            if not isinstance(col_types, list):
                errors.append(f"{label}.colTypes: must be a list")
            else:
                for idx, ct in enumerate(col_types):
                    if ct not in VALID_COL_TYPES:
                        errors.append(
                            f"{label}.colTypes[{idx}]: must be one of {sorted(VALID_COL_TYPES)}, got {ct!r}"
                        )
                if headers_ok and len(col_types) != len(headers):
                    errors.append(
                        f"{label}.colTypes: length ({len(col_types)}) must match headers length ({len(headers)})"
                    )

        rows = card.get("rows")
        if "rows" not in card:
            errors.append(f"{label}.rows: required list of rows for table card")
        elif not isinstance(rows, list):
            errors.append(f"{label}.rows: must be a list of string arrays")
        else:
            for r_idx, row in enumerate(rows):
                rctx = f"{label}.rows[{r_idx}]"
                if _check_str_list(row, rctx, errors) and headers_ok:
                    if len(row) != len(headers):
                        errors.append(
                            f"{rctx}: row length ({len(row)}) does not match headers length ({len(headers)})"
                        )

    elif kb_type == "rules":
        items = card.get("items")
        if "items" not in card:
            errors.append(f"{label}.items: required list for rules card")
        elif not isinstance(items, list):
            errors.append(f"{label}.items: must be a list")
        else:
            for idx, item in enumerate(items):
                ictx = f"{label}.items[{idx}]"
                if isinstance(item, str):
                    continue
                if isinstance(item, dict):
                    if not isinstance(item.get("text"), str):
                        errors.append(f"{ictx}.text: required string")
                    if "tone" in item and item["tone"] not in VALID_RULE_TONES:
                        errors.append(
                            f"{ictx}.tone: must be one of {sorted(VALID_RULE_TONES)}, got {item['tone']!r}"
                        )
                else:
                    errors.append(f"{ictx}: must be a string or an object with 'text'")


def validate_pack(
    pack: Any,
    ctx: str,
    seen_pack_ids: set[str],
    errors: list[str],
    expected_module: str | None = None,
) -> int:
    """Validate a single tiered vocabulary/phrase pack against schema/ielts-folio.schema.json.

    Returns the number of item entries encountered in pack['items'].
    """
    if not isinstance(pack, dict):
        errors.append(f"{ctx}: pack must be an object")
        return 0

    pack_id = pack.get("id")
    module = pack.get("module")
    tier = pack.get("tier")
    tier_label = pack.get("tierLabel")
    part = pack.get("part")
    title = pack.get("title")

    label = f"{ctx} (id={pack_id!r})" if isinstance(pack_id, str) else ctx

    if not isinstance(module, str) or module not in MODULE_PREFIX:
        errors.append(f"{label}.module: required value in {list(MODULES)}, got {module!r}")
        module_valid = False
    else:
        module_valid = True
        if expected_module is not None and module != expected_module:
            errors.append(
                f"{label}.module: expected '{expected_module}' for {expected_module}.json, got '{module}'"
            )

    if not isinstance(pack_id, str):
        errors.append(f"{label}.id: required string matching ^PK-[WSLR]-(?:\\d{{2,}}|CUSTOM)$")
    else:
        match = PACK_ID_RE.match(pack_id)
        if not match:
            errors.append(
                f"{label}.id: '{pack_id}' must match ^PK-[WSLR]-(?:\\d{{2,}}|CUSTOM)$"
            )
        else:
            if module_valid and match.group(1) != MODULE_PREFIX[module]:
                errors.append(
                    f"{label}.id: prefix 'PK-{match.group(1)}' does not match module "
                    f"'{module}' (expected 'PK-{MODULE_PREFIX[module]}-...')"
                )
        if pack_id in seen_pack_ids:
            errors.append(f"{label}.id: duplicate pack id '{pack_id}'")
        else:
            seen_pack_ids.add(pack_id)

    if not isinstance(tier, str) or tier not in VALID_PACK_TIERS:
        errors.append(
            f"{label}.tier: required value in {sorted(VALID_PACK_TIERS)}, got {tier!r}"
        )

    if not _is_non_empty_str(tier_label):
        errors.append(f"{label}.tierLabel: required non-empty string")

    if "part" not in pack or not isinstance(part, str):
        errors.append(f"{label}.part: required string")

    if not _is_non_empty_str(title):
        errors.append(f"{label}.title: required non-empty string")

    _check_optional_str(pack, "subtitle", label, errors)

    items = pack.get("items")
    if "items" not in pack or not isinstance(items, list):
        errors.append(f"{label}.items: required non-empty list")
        return 0
    if len(items) == 0:
        errors.append(f"{label}.items: must not be empty")
        return 0

    for idx, item in enumerate(items):
        ictx = f"{label}.items[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{ictx}: must be an object")
            continue
        if not _is_non_empty_str(item.get("w")):
            errors.append(f"{ictx}.w: required non-empty string")
        if not _is_non_empty_str(item.get("m")):
            errors.append(f"{ictx}.m: required non-empty string")
        kind = item.get("k")
        if not isinstance(kind, str) or kind not in VALID_PACK_KINDS:
            errors.append(
                f"{ictx}.k: required value in {sorted(VALID_PACK_KINDS)}, got {kind!r}"
            )
        item_tier = item.get("t")
        if not isinstance(item_tier, str) or item_tier not in VALID_PACK_TIERS:
            errors.append(
                f"{ictx}.t: required value in {sorted(VALID_PACK_TIERS)}, got {item_tier!r}"
            )
        for opt_field in ("f", "src", "tip"):
            _check_optional_str(item, opt_field, ictx, errors)

    return len(items)


def validate_meta_and_modules(
    meta: Any,
    modules: Any,
    expected_profile: str | None,
    errors: list[str],
    ctx: str = "meta.json",
) -> None:
    """Validate meta fields and modules metadata block."""
    if not isinstance(meta, dict):
        errors.append(f"{ctx}: must be a JSON object")
        return

    if not _is_non_empty_str(meta.get("version")):
        errors.append(f"{ctx}.version: required non-empty string")

    last_updated = meta.get("lastUpdated")
    if not isinstance(last_updated, str) or not DATE_RE.match(last_updated):
        errors.append(f"{ctx}.lastUpdated: required date string matching YYYY-MM-DD, got {last_updated!r}")
    else:
        try:
            datetime.strptime(last_updated, "%Y-%m-%d")
        except ValueError:
            errors.append(f"{ctx}.lastUpdated: '{last_updated}' is not a valid calendar date")

    if "profile" in meta:
        prof = meta["profile"]
        if prof not in PROFILES:
            errors.append(f"{ctx}.profile: must be one of {list(PROFILES)}, got {prof!r}")
        elif expected_profile is not None and prof != expected_profile:
            errors.append(
                f"{ctx}.profile: expected '{expected_profile}' for data/{expected_profile}/, got '{prof}'"
            )

    if "defaultTheme" in meta and meta["defaultTheme"] not in VALID_THEMES:
        errors.append(
            f"{ctx}.defaultTheme: must be one of {sorted(VALID_THEMES)}, got {meta['defaultTheme']!r}"
        )

    if "masteredIds" in meta:
        _check_str_list(meta["masteredIds"], f"{ctx}.masteredIds", errors)

    if not isinstance(modules, dict):
        errors.append(f"{ctx}.modules: required object containing {list(MODULES)}")
        return

    for mod_name in MODULES:
        if mod_name not in modules:
            errors.append(f"{ctx}.modules: missing required module '{mod_name}'")

    for mod_key, mod_val in modules.items():
        mctx = f"{ctx}.modules.{mod_key}"
        if not isinstance(mod_val, dict):
            errors.append(f"{mctx}: must be an object")
            continue
        for req_field in ("name", "shortName", "desc"):
            if not _is_non_empty_str(mod_val.get(req_field)):
                errors.append(f"{mctx}.{req_field}: required non-empty string")


def validate_profile_data(
    meta_raw: Any,
    module_files: dict[str, Any],
    expected_profile: str | None = None,
    profile_label: str | None = None,
) -> tuple[list[str], dict[str, int]]:
    """Validate in-memory profile data (meta.json dict + per-module dicts).

    Returns (errors, stats). Used by both validate.py CLI and add_note.py.
    """
    errors: list[str] = []
    prefix = f"data/{profile_label}/" if profile_label else ""

    if not isinstance(meta_raw, dict):
        errors.append(f"{prefix}meta.json: must be a JSON object")
    else:
        modules = meta_raw.get("modules")
        meta = {k: v for k, v in meta_raw.items() if k != "modules"}
        validate_meta_and_modules(meta, modules, expected_profile, errors, ctx=f"{prefix}meta.json")

    seen_note_ids: set[str] = set()
    seen_kb_ids: set[str] = set()
    seen_pack_ids: set[str] = set()
    note_count = 0
    kb_count = 0
    pack_count = 0
    pack_item_count = 0

    for mod_name in MODULES:
        mctx = f"{prefix}{mod_name}.json"
        if mod_name not in module_files:
            errors.append(f"{mctx}: missing module data")
            continue
        mdata = module_files[mod_name]
        if not isinstance(mdata, dict):
            errors.append(f"{mctx}: must be a JSON object with 'notes' and 'knowledge' lists")
            continue

        notes = mdata.get("notes")
        if not isinstance(notes, list):
            errors.append(f"{mctx}.notes: required list")
        else:
            for idx, note in enumerate(notes):
                validate_note(
                    note,
                    f"{mctx} -> notes[{idx}]",
                    seen_note_ids,
                    errors,
                    expected_module=mod_name,
                )
                note_count += 1

        knowledge = mdata.get("knowledge")
        if not isinstance(knowledge, list):
            errors.append(f"{mctx}.knowledge: required list")
        else:
            for idx, card in enumerate(knowledge):
                validate_knowledge(
                    card,
                    f"{mctx} -> knowledge[{idx}]",
                    seen_kb_ids,
                    errors,
                    expected_module=mod_name,
                )
                kb_count += 1

        if "packs" in mdata:
            packs = mdata.get("packs")
            if not isinstance(packs, list):
                errors.append(f"{mctx}.packs: must be a list")
            else:
                for idx, pack in enumerate(packs):
                    pack_item_count += validate_pack(
                        pack,
                        f"{mctx} -> packs[{idx}]",
                        seen_pack_ids,
                        errors,
                        expected_module=mod_name,
                    )
                    pack_count += 1

    stats = {
        "notes": note_count,
        "knowledge": kb_count,
        "packs": pack_count,
        "pack_items": pack_item_count,
    }
    return errors, stats


def load_profile_from_disk(
    profile: str,
    data_dir: Path | None = None,
) -> tuple[dict[str, Any] | None, dict[str, Any], list[str]]:
    """Load meta.json and the 4 module JSON files for a profile from disk."""
    base_dir = (data_dir or DATA_DIR) / profile
    errors: list[str] = []

    if not base_dir.exists() or not base_dir.is_dir():
        return None, {}, [f"Profile directory not found: {base_dir}"]

    meta_raw, meta_err = load_json_file(base_dir / "meta.json")
    if meta_err:
        errors.append(meta_err)

    module_files: dict[str, Any] = {}
    for mod_name in MODULES:
        mdata, merr = load_json_file(base_dir / f"{mod_name}.json")
        if merr:
            errors.append(merr)
        else:
            module_files[mod_name] = mdata

    return meta_raw, module_files, errors


def validate_profile(
    profile: str,
    data_dir: Path | None = None,
) -> tuple[bool, list[str], dict[str, int]]:
    """Load and validate a profile directory from disk."""
    meta_raw, module_files, load_errors = load_profile_from_disk(profile, data_dir=data_dir)
    if load_errors and meta_raw is None and not module_files:
        return False, load_errors, {"notes": 0, "knowledge": 0, "packs": 0, "pack_items": 0}

    val_errors, stats = validate_profile_data(
        meta_raw,
        module_files,
        expected_profile=profile,
        profile_label=profile,
    )
    # Deduplicate missing-module errors if load_json_file already reported missing file
    all_errors = list(load_errors)
    missing_mods = {
        mod for mod in MODULES if mod not in module_files
    }
    for err in val_errors:
        if any(err == f"data/{profile}/{mod}.json: missing module data" for mod in missing_mods):
            continue
        if meta_raw is None and err == f"data/{profile}/meta.json: must be a JSON object":
            continue
        all_errors.append(err)

    return len(all_errors) == 0, all_errors, stats


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate IELTS Folio data profiles against schema/ielts-folio.schema.json."
    )
    parser.add_argument(
        "--profile",
        choices=PROFILES,
        default="demo",
        help="Data profile to validate (default: demo).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        dest="validate_all",
        help="Validate all available profiles (demo and personal if present).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    # Sanity-check schema file itself when present
    if SCHEMA_PATH.exists():
        _, schema_err = load_json_file(SCHEMA_PATH)
        if schema_err:
            print(f"[ERROR] {schema_err}", file=sys.stderr)
            return 1

    if args.validate_all:
        targets: list[str] = ["demo"]
        personal_dir = DATA_DIR / "personal"
        if personal_dir.exists():
            targets.append("personal")
        else:
            print(f"[SKIP] profile 'personal': {personal_dir} not found (gitignored personal profile)")
    else:
        targets = [args.profile]

    had_error = False
    for profile in targets:
        ok, errors, stats = validate_profile(profile)
        if ok:
            print(
                f"[OK] profile '{profile}': "
                f"{stats['notes']} notes, {stats['knowledge']} knowledge cards, "
                f"{stats['packs']} packs ({stats['pack_items']} items) valid."
            )
        else:
            had_error = True
            print(
                f"[FAIL] profile '{profile}': found {len(errors)} validation error(s):",
                file=sys.stderr,
            )
            for err in errors:
                print(f"  - {err}", file=sys.stderr)

    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
