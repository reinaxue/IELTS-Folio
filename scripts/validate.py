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
import hashlib
import json
from pathlib import Path
import re
import sys
from typing import Any
import xml.etree.ElementTree as ET

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DATA_DIR = ROOT_DIR / "data"
VISUALS_DIR = DATA_DIR / "visuals"
DIST_DIR = ROOT_DIR / "dist"
SCHEMA_PATH = ROOT_DIR / "schema" / "ielts-folio.schema.json"

if __package__:
    from . import build_visual_lexicon as build_visual_lexicon_mod
else:
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    import build_visual_lexicon as build_visual_lexicon_mod

PROFILES = ("demo", "personal")
MODULES = ("writing", "speaking", "listening", "reading")
MODULE_PREFIX = {
    "writing": "W",
    "speaking": "S",
    "listening": "L",
    "reading": "R",
}

VALID_THEMES = {"botanical", "oxford", "minimal", "cdielts"}
VALID_DIAG_TYPES = {"grammar", "vocab", "register", "good"}
VALID_SEG_ROLES = {"plain", "subj", "verb", "obj", "mod", "purp", "conflict"}
VALID_STEP_KINDS = {"step", "warn"}
VALID_KB_TYPES = {"table", "rules", "note", "tips"}
VALID_COL_TYPES = {"key", "normal", "good", "muted"}
VALID_RULE_TONES = {"good", "muted"}
VALID_PACK_TIERS = {"T1", "T2", "T3", "T4"}
VALID_PACK_KINDS = {"word", "phrase"}
VALID_VOCAB_SCOPES = {"T1", "T1+T2", "T1-T3", "ALL"}
VALID_STAGE_OVERRIDES = {"auto", "T1", "T2", "T3", "T4"}
VALID_CAPABILITY_STAGES = {"auto", "foundation", "consolidation", "sprint"}
VALID_MOCK_MODULES = {"listening", "reading", "writing", "speaking", "full"}
VALID_MOCK_MODES = {"exam", "practice"}
VALID_MOCK_STAGES = {"foundation", "consolidation", "sprint"}
VALID_AHEAD_STRATEGIES = {"rebalance", "keep_pace"}
VALID_DAY_OVERRIDES = {"off", "light"}
VALID_WEEKEND_NEW_PACES = {"mock", "uniform"}
VALID_SUBQUESTION_KINDS = {"question", "drill"}
VALID_TIMER_MODES = {"off", "standard", "sprint"}

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
NOTE_ID_RE = re.compile(r"^([WSLR])-\d{3,}$")
KB_ID_RE = re.compile(r"^KB-([WSLR])-(?:\d{2,}|TIPS)$")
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
    if key in obj and obj[key] is not None and not isinstance(obj[key], str):
        errors.append(f"{ctx}.{key}: must be a string")


def _check_optional_nonneg_int(obj: dict[str, Any], key: str, ctx: str, errors: list[str]) -> None:
    if key in obj and obj[key] is not None:
        val = obj[key]
        if not isinstance(val, int) or isinstance(val, bool) or val < 0:
            errors.append(f"{ctx}.{key}: must be a non-negative integer, got {val!r}")


def _validate_examiner_feedback(fb: Any, ctx: str, errors: list[str]) -> None:
    if fb is None:
        return
    if not isinstance(fb, dict):
        errors.append(f"{ctx}: must be an object")
        return
    for s_key in ("source", "summary", "upgradedAnswer", "verbatimTranscript", "raw", "updatedAt"):
        _check_optional_str(fb, s_key, ctx, errors)
    for b_key in ("overall", "fc", "lr", "gra", "pr", "tr", "ta", "cc"):
        if b_key in fb and fb[b_key] is not None:
            val = fb[b_key]
            if not isinstance(val, (int, float)) or isinstance(val, bool) or not (0 <= val <= 9):
                errors.append(f"{ctx}.{b_key}: must be a number in [0, 9] or null, got {val!r}")
    for list_key in ("strengths", "improvements"):
        if list_key in fb and fb[list_key] is not None:
            _check_str_list(fb[list_key], f"{ctx}.{list_key}", errors)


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
        _check_optional_nonneg_int(item, "qIdx", vctx, errors)
        _check_optional_str(item, "tag", vctx, errors)
        _check_optional_str(item, "note", vctx, errors)


def _validate_speaking_card(card: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(card, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(card, "part", ctx, errors)
    _check_optional_str(card, "cueCardTitle", ctx, errors)
    _check_optional_nonneg_int(card, "timeLimitSec", ctx, errors)
    if "questions" in card and card["questions"] is not None:
        _check_str_list(card["questions"], f"{ctx}.questions", errors)
    if "examinerFeedback" in card:
        _validate_examiner_feedback(card["examinerFeedback"], f"{ctx}.examinerFeedback", errors)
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
                _check_optional_nonneg_int(item, "qIdx", ictx, errors)
                _check_optional_str(item, "example", ictx, errors)
    if "pronunciationTips" in card:
        _check_str_list(card["pronunciationTips"], f"{ctx}.pronunciationTips", errors)
    if "shadowScripts" in card and card["shadowScripts"] is not None:
        ss = card["shadowScripts"]
        if not isinstance(ss, list):
            errors.append(f"{ctx}.shadowScripts: must be a list")
        else:
            for s_idx, item in enumerate(ss):
                sctx = f"{ctx}.shadowScripts[{s_idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{sctx}: must be an object")
                    continue
                _check_optional_nonneg_int(item, "qIdx", sctx, errors)
                stances = item.get("stances")
                if not isinstance(stances, list) or not stances:
                    errors.append(f"{sctx}.stances: must be a non-empty list")
                else:
                    for st_idx, st_obj in enumerate(stances):
                        stctx = f"{sctx}.stances[{st_idx}]"
                        if not isinstance(st_obj, dict):
                            errors.append(f"{stctx}: must be an object")
                            continue
                        if not _is_non_empty_str(st_obj.get("text")):
                            errors.append(f"{stctx}.text: required non-empty string")
                        _check_optional_str(st_obj, "label", stctx, errors)
                        _check_optional_str(st_obj, "band", stctx, errors)
                        _check_optional_str(st_obj, "marked", stctx, errors)
                        _check_optional_str(st_obj, "cn", stctx, errors)
                        if "cloze" in st_obj and st_obj["cloze"] is not None:
                            _check_str_list(st_obj["cloze"], f"{stctx}.cloze", errors)


def _validate_listening_card(card: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(card, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(card, "section", ctx, errors)
    _check_optional_str(card, "audioHint", ctx, errors)
    _check_optional_str(card, "wordLimit", ctx, errors)
    _check_optional_nonneg_int(card, "timeLimitSec", ctx, errors)
    if "dictationItems" in card:
        items = card["dictationItems"]
        if not isinstance(items, list):
            errors.append(f"{ctx}.dictationItems: must be a list")
        else:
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
    if "mcqItems" in card:
        mcqs = card["mcqItems"]
        if not isinstance(mcqs, list):
            errors.append(f"{ctx}.mcqItems: must be a list")
        else:
            for idx, mq in enumerate(mcqs):
                mctx = f"{ctx}.mcqItems[{idx}]"
                if not isinstance(mq, dict):
                    errors.append(f"{mctx}: must be an object")
                    continue
                _check_optional_str(mq, "id", mctx, errors)
                if not _is_non_empty_str(mq.get("question")):
                    errors.append(f"{mctx}.question: required non-empty string")
                _check_optional_str(mq, "answer", mctx, errors)
                _check_optional_str(mq, "tip", mctx, errors)
                opts = mq.get("options")
                if not isinstance(opts, list) or len(opts) == 0:
                    errors.append(f"{mctx}.options: required non-empty list")
                else:
                    for oidx, opt in enumerate(opts):
                        octx = f"{mctx}.options[{oidx}]"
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


def _validate_reading_anatomy(ra: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(ra, dict):
        errors.append(f"{ctx}: must be an object")
        return
    _check_optional_str(ra, "questionType", ctx, errors)
    _check_optional_str(ra, "wordLimit", ctx, errors)
    _check_optional_nonneg_int(ra, "timeLimitSec", ctx, errors)
    if "kind" in ra and ra["kind"] is not None:
        if not isinstance(ra["kind"], str) or ra["kind"] not in VALID_SUBQUESTION_KINDS:
            errors.append(
                f"{ctx}.kind: must be one of {sorted(VALID_SUBQUESTION_KINDS)}, got {ra['kind']!r}"
            )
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

    for opt_str in ("date", "source", "band", "taskType", "wordLimit", "prompt", "attempt", "verdict", "baseline"):
        _check_optional_str(note, opt_str, label, errors)
    _check_optional_nonneg_int(note, "minWords", label, errors)
    _check_optional_nonneg_int(note, "timeLimitSec", label, errors)
    if "examinerFeedback" in note:
        _validate_examiner_feedback(note["examinerFeedback"], f"{label}.examinerFeedback", errors)
    if "extra" in note and note["extra"] is not None and not isinstance(note["extra"], dict):
        errors.append(f"{label}.extra: must be an object")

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
        errors.append(f"{label}.id: required string matching ^KB-[WSLR]-(?:\\d{{2,}}|TIPS)$")
    else:
        match = KB_ID_RE.match(kb_id)
        if not match:
            errors.append(f"{label}.id: '{kb_id}' must match ^KB-[WSLR]-(?:\\d{{2,}}|TIPS)$")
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
    _check_optional_str(card, "source", label, errors)
    _check_optional_str(card, "updatedAt", label, errors)
    if "tags" in card:
        _check_str_list(card["tags"], f"{label}.tags", errors)
    if "pinned" in card and not isinstance(card["pinned"], bool):
        errors.append(f"{label}.pinned: must be a boolean")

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

    elif kb_type == "note":
        if not _is_non_empty_str(card.get("body")):
            errors.append(f"{label}.body: required non-empty string for note card")
        if "items" in card and card["items"] is not None:
            items = card["items"]
            if not isinstance(items, list):
                errors.append(f"{label}.items: must be a list")
            else:
                for idx, item in enumerate(items):
                    ictx = f"{label}.items[{idx}]"
                    if isinstance(item, str):
                        continue
                    if isinstance(item, dict):
                        if not _is_non_empty_str(item.get("text")):
                            errors.append(f"{ictx}.text: required non-empty string")
                        if "tone" in item and (not isinstance(item["tone"], str) or item["tone"] not in VALID_RULE_TONES):
                            errors.append(
                                f"{ictx}.tone: must be one of {sorted(VALID_RULE_TONES)}, got {item['tone']!r}"
                            )
                        for opt_k in ("id", "tag", "source", "createdAt", "updatedAt"):
                            _check_optional_str(item, opt_k, ictx, errors)
                        if "pinned" in item and not isinstance(item["pinned"], bool):
                            errors.append(f"{ictx}.pinned: must be a boolean")
                    else:
                        errors.append(f"{ictx}: must be a string or an object with 'text'")

    elif kb_type == "tips":
        items = card.get("items")
        if "items" not in card:
            errors.append(f"{label}.items: required list for tips card")
        elif not isinstance(items, list):
            errors.append(f"{label}.items: must be a list")
        else:
            seen_tip_ids: set[str] = set()
            for idx, item in enumerate(items):
                ictx = f"{label}.items[{idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{ictx}: must be an object with 'id' and 'text'")
                    continue
                tip_id = item.get("id")
                if not _is_non_empty_str(tip_id):
                    errors.append(f"{ictx}.id: required non-empty string")
                else:
                    if tip_id in seen_tip_ids:
                        errors.append(f"{ictx}.id: duplicate tip id '{tip_id}'")
                    else:
                        seen_tip_ids.add(tip_id)
                if not _is_non_empty_str(item.get("text")):
                    errors.append(f"{ictx}.text: required non-empty string")
                if "tone" in item and (not isinstance(item["tone"], str) or item["tone"] not in VALID_RULE_TONES):
                    errors.append(
                        f"{ictx}.tone: must be one of {sorted(VALID_RULE_TONES)}, got {item['tone']!r}"
                    )
                for opt_k in ("tag", "source", "createdAt", "updatedAt"):
                    _check_optional_str(item, opt_k, ictx, errors)
                if "pinned" in item and not isinstance(item["pinned"], bool):
                    errors.append(f"{ictx}.pinned: must be a boolean")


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
        if "usage" in item and item["usage"] is not None:
            usage = item["usage"]
            uctx = f"{ictx}.usage"
            if not isinstance(usage, dict):
                errors.append(f"{uctx}: must be an object")
            else:
                for ufield in ("pos", "how", "caution"):
                    _check_optional_str(usage, ufield, uctx, errors)
                if "examples" in usage:
                    exs = usage["examples"]
                    if not isinstance(exs, list):
                        errors.append(f"{uctx}.examples: must be a list")
                    else:
                        for eidx, ex in enumerate(exs):
                            ectx = f"{uctx}.examples[{eidx}]"
                            if not isinstance(ex, dict):
                                errors.append(f"{ectx}: must be an object")
                                continue
                            _check_optional_str(ex, "tag", ectx, errors)
                            if not _is_non_empty_str(ex.get("en")):
                                errors.append(f"{ectx}.en: required non-empty string")
                            if not _is_non_empty_str(ex.get("cn")):
                                errors.append(f"{ectx}.cn: required non-empty string")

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

    _check_optional_str(meta, "notebookId", ctx, errors)
    _check_optional_str(meta, "stateUpdatedAt", ctx, errors)
    _check_optional_str(meta, "lastMeaningfulEditAt", ctx, errors)

    if "studyPlan" in meta and meta["studyPlan"] is not None:
        sp = meta["studyPlan"]
        sctx = f"{ctx}.studyPlan"
        if not isinstance(sp, dict):
            errors.append(f"{sctx}: must be an object")
        else:
            for date_k in ("examDate", "planStartDate"):
                if date_k in sp and sp[date_k] not in ("", None):
                    dv = sp[date_k]
                    if not isinstance(dv, str) or not DATE_RE.match(dv):
                        errors.append(f"{sctx}.{date_k}: must match YYYY-MM-DD or be empty, got {dv!r}")
                    else:
                        try:
                            datetime.strptime(dv, "%Y-%m-%d")
                        except ValueError:
                            errors.append(f"{sctx}.{date_k}: '{dv}' is not a valid calendar date")
            if "vocabScope" in sp and sp["vocabScope"] not in VALID_VOCAB_SCOPES:
                errors.append(
                    f"{sctx}.vocabScope: must be one of {sorted(VALID_VOCAB_SCOPES)}, got {sp['vocabScope']!r}"
                )
            if "scopeOverrides" in sp and sp["scopeOverrides"] is not None:
                sov = sp["scopeOverrides"]
                if not isinstance(sov, dict):
                    errors.append(f"{sctx}.scopeOverrides: must be an object")
                else:
                    for mk, mv in sov.items():
                        if mk not in MODULES:
                            errors.append(f"{sctx}.scopeOverrides.{mk}: unknown module")
                        elif mv is not None and (not isinstance(mv, str) or mv not in VALID_VOCAB_SCOPES):
                            errors.append(
                                f"{sctx}.scopeOverrides.{mk}: must be one of {sorted(VALID_VOCAB_SCOPES)}, got {mv!r}"
                            )
            if "stageOverrides" in sp and sp["stageOverrides"] is not None:
                ov = sp["stageOverrides"]
                if not isinstance(ov, dict):
                    errors.append(f"{sctx}.stageOverrides: must be an object")
                else:
                    for mk, mv in ov.items():
                        if mk not in MODULES:
                            errors.append(f"{sctx}.stageOverrides.{mk}: unknown module")
                        elif mv is not None and (not isinstance(mv, str) or mv not in VALID_STAGE_OVERRIDES):
                            errors.append(
                                f"{sctx}.stageOverrides.{mk}: must be one of {sorted(VALID_STAGE_OVERRIDES)}, got {mv!r}"
                            )
            if "moduleStages" in sp and sp["moduleStages"] is not None:
                ms = sp["moduleStages"]
                if not isinstance(ms, dict):
                    errors.append(f"{sctx}.moduleStages: must be an object")
                else:
                    for mk, mv in ms.items():
                        if mk not in MODULES:
                            errors.append(f"{sctx}.moduleStages.{mk}: unknown module")
                        elif mv is not None and (not isinstance(mv, str) or mv not in VALID_CAPABILITY_STAGES):
                            errors.append(
                                f"{sctx}.moduleStages.{mk}: must be one of {sorted(VALID_CAPABILITY_STAGES)}, got {mv!r}"
                            )
            if "aheadStrategy" in sp and sp["aheadStrategy"] is not None:
                if not isinstance(sp["aheadStrategy"], str) or sp["aheadStrategy"] not in VALID_AHEAD_STRATEGIES:
                    errors.append(
                        f"{sctx}.aheadStrategy: must be one of {sorted(VALID_AHEAD_STRATEGIES)}, got {sp['aheadStrategy']!r}"
                    )
            if "baselineTouched" in sp and sp["baselineTouched"] is not None:
                bt = sp["baselineTouched"]
                if not isinstance(bt, dict):
                    errors.append(f"{sctx}.baselineTouched: must be an object")
                else:
                    for mk, mv in bt.items():
                        if mk not in MODULES:
                            errors.append(f"{sctx}.baselineTouched.{mk}: unknown module")
                        elif mv is not None:
                            if not isinstance(mv, dict):
                                errors.append(f"{sctx}.baselineTouched.{mk}: must be an object")
                            else:
                                for tk, tv in mv.items():
                                    if tk not in VALID_PACK_TIERS:
                                        errors.append(f"{sctx}.baselineTouched.{mk}.{tk}: unknown tier")
                                    elif tv is not None and (not isinstance(tv, int) or isinstance(tv, bool) or tv < 0):
                                        errors.append(f"{sctx}.baselineTouched.{mk}.{tk}: must be a non-negative integer")
            for num_k, lo, hi in (
                ("targetOverall", 4, 9),
                ("studyDaysPerWeek", 1, 7),
                ("sprintBufferDays", 0, 30),
                ("dailyMinutesBudget", 15, 480),
                ("weekdayMinutes", 15, 480),
                ("weekendMinutes", 15, 600),
            ):
                if num_k in sp and sp[num_k] is not None:
                    val = sp[num_k]
                    if not isinstance(val, (int, float)) or isinstance(val, bool) or not (lo <= val <= hi):
                        errors.append(f"{sctx}.{num_k}: must be a number in [{lo}, {hi}], got {val!r}")
            if "dailyReviewCap" in sp and sp["dailyReviewCap"] is not None:
                cap_v = sp["dailyReviewCap"]
                if not isinstance(cap_v, int) or isinstance(cap_v, bool) or not (8 <= cap_v <= 40):
                    errors.append(f"{sctx}.dailyReviewCap: must be an integer in [8, 40], got {cap_v!r}")
            if "dayOverrides" in sp and sp["dayOverrides"] is not None:
                dov = sp["dayOverrides"]
                if not isinstance(dov, dict):
                    errors.append(f"{sctx}.dayOverrides: must be an object")
                else:
                    for dk, dv in dov.items():
                        if not isinstance(dk, str) or not DATE_RE.match(dk):
                            errors.append(f"{sctx}.dayOverrides[{dk!r}]: key must match YYYY-MM-DD")
                        else:
                            try:
                                datetime.strptime(dk, "%Y-%m-%d")
                            except ValueError:
                                errors.append(f"{sctx}.dayOverrides[{dk!r}]: '{dk}' is not a valid calendar date")
                        if not isinstance(dv, str) or dv not in VALID_DAY_OVERRIDES:
                            errors.append(
                                f"{sctx}.dayOverrides[{dk!r}]: must be one of {sorted(VALID_DAY_OVERRIDES)}, got {dv!r}"
                            )
            if "weekendNewPace" in sp and sp["weekendNewPace"] is not None:
                wp = sp["weekendNewPace"]
                if not isinstance(wp, str) or wp not in VALID_WEEKEND_NEW_PACES:
                    errors.append(
                        f"{sctx}.weekendNewPace: must be one of {sorted(VALID_WEEKEND_NEW_PACES)}, got {wp!r}"
                    )
            _check_optional_str(sp, "dismissedAdviceSig", sctx, errors)
            _check_optional_str(sp, "updatedAt", sctx, errors)
            for map_k in ("targets", "currentScores"):
                if map_k in sp and sp[map_k] is not None:
                    if not isinstance(sp[map_k], dict):
                        errors.append(f"{sctx}.{map_k}: must be an object")
                    else:
                        for mk, mv in sp[map_k].items():
                            if mk not in MODULES:
                                errors.append(f"{sctx}.{map_k}.{mk}: unknown module")
                            elif mv is not None and (
                                not isinstance(mv, (int, float)) or isinstance(mv, bool) or not (0 <= mv <= 9)
                            ):
                                errors.append(f"{sctx}.{map_k}.{mk}: must be a number in [0, 9] or null")

    if "srs" in meta and meta["srs"] is not None:
        srs_obj = meta["srs"]
        if not isinstance(srs_obj, dict):
            errors.append(f"{ctx}.srs: must be an object")
        else:
            for sk, sv in srs_obj.items():
                if isinstance(sv, list):
                    # V3 compact tuple SRS: [level, dueDayEpoch, streak, wrong, typos?, customMeaning?, updatedEpochSec?, pronWeakCount?, dueShiftSec?]
                    if not (4 <= len(sv) <= 9):
                        errors.append(
                            f"{ctx}.srs[{sk!r}]: compact tuple must have 4..9 elements, got {len(sv)}"
                        )
                        continue
                    lv, due_ep, streak, wrong = sv[0], sv[1], sv[2], sv[3]
                    if not isinstance(lv, int) or isinstance(lv, bool) or not (1 <= lv <= 6):
                        errors.append(f"{ctx}.srs[{sk!r}][0] (level): must be integer in [1, 6], got {lv!r}")
                    if due_ep is not None and (not isinstance(due_ep, int) or isinstance(due_ep, bool) or due_ep < 0):
                        errors.append(f"{ctx}.srs[{sk!r}][1] (dueDayEpoch): must be non-negative int or null, got {due_ep!r}")
                    if not isinstance(streak, int) or isinstance(streak, bool) or streak < 0:
                        errors.append(f"{ctx}.srs[{sk!r}][2] (streak): must be non-negative int, got {streak!r}")
                    if not isinstance(wrong, int) or isinstance(wrong, bool) or wrong < 0:
                        errors.append(f"{ctx}.srs[{sk!r}][3] (wrong): must be non-negative int, got {wrong!r}")
                    if len(sv) >= 5 and sv[4] not in (None, ""):
                        if not isinstance(sv[4], list) or any(not isinstance(t, str) for t in sv[4]):
                            errors.append(f"{ctx}.srs[{sk!r}][4] (typos): must be list of strings, empty string, or null")
                    if len(sv) >= 6 and sv[5] is not None and not isinstance(sv[5], str):
                        errors.append(f"{ctx}.srs[{sk!r}][5] (customMeaning): must be string or null")
                    if len(sv) >= 7 and sv[6] is not None:
                        upd = sv[6]
                        if not isinstance(upd, (int, str)) or isinstance(upd, bool) or (isinstance(upd, int) and upd < 0):
                            errors.append(f"{ctx}.srs[{sk!r}][6] (updated): must be non-negative int, string, or null")
                    if len(sv) >= 8 and sv[7] is not None:
                        pw = sv[7]
                        if not isinstance(pw, int) or isinstance(pw, bool) or pw < 0:
                            errors.append(f"{ctx}.srs[{sk!r}][7] (pronWeakCount): must be non-negative int or null, got {pw!r}")
                    if len(sv) >= 9 and sv[8] is not None:
                        ds = sv[8]
                        if not isinstance(ds, int) or isinstance(ds, bool) or ds < 0:
                            errors.append(f"{ctx}.srs[{sk!r}][8] (dueShiftSec): must be non-negative int or null, got {ds!r}")
                elif isinstance(sv, dict):
                    lv = sv.get("level")
                    if lv is not None and (not isinstance(lv, int) or isinstance(lv, bool) or not (1 <= lv <= 6)):
                        errors.append(f"{ctx}.srs[{sk!r}].level: must be integer in [1, 6], got {lv!r}")
                    if "recentTypos" in sv and not isinstance(sv["recentTypos"], list):
                        errors.append(f"{ctx}.srs[{sk!r}].recentTypos: must be a list")
                    if "pronWeakCount" in sv and sv["pronWeakCount"] is not None:
                        pw_d = sv["pronWeakCount"]
                        if not isinstance(pw_d, int) or isinstance(pw_d, bool) or pw_d < 0:
                            errors.append(f"{ctx}.srs[{sk!r}].pronWeakCount: must be non-negative int, got {pw_d!r}")
                    if "dueShiftSec" in sv and sv["dueShiftSec"] is not None:
                        ds_d = sv["dueShiftSec"]
                        if not isinstance(ds_d, int) or isinstance(ds_d, bool) or ds_d < 0:
                            errors.append(f"{ctx}.srs[{sk!r}].dueShiftSec: must be non-negative int, got {ds_d!r}")
                else:
                    errors.append(f"{ctx}.srs[{sk!r}]: must be an object or V3 compact tuple array")

    if "dailyLog" in meta and meta["dailyLog"] is not None:
        dl = meta["dailyLog"]
        if not isinstance(dl, dict):
            errors.append(f"{ctx}.dailyLog: must be an object")
        else:
            for day_k, day_v in dl.items():
                if not isinstance(day_v, dict):
                    errors.append(f"{ctx}.dailyLog[{day_k!r}]: must be an object")
                    continue
                for nk in ("done", "correct", "minutes", "examDone", "vocabDone", "notesReviewed", "examsCompleted"):
                    if nk in day_v and day_v[nk] is not None:
                        nv = day_v[nk]
                        if not isinstance(nv, (int, float)) or isinstance(nv, bool) or nv < 0:
                            errors.append(f"{ctx}.dailyLog[{day_k!r}].{nk}: must be non-negative number")
                for mod_map_k in (
                    "byMod",
                    "byModNew",
                    "byModReview",
                    "byModExam",
                    "byModNote",
                    "byModOral",
                    "byModOralWord",
                    "byModOralSent",
                    "startTargets",
                ):
                    if mod_map_k in day_v and day_v[mod_map_k] is not None:
                        mm_val = day_v[mod_map_k]
                        if not isinstance(mm_val, dict):
                            errors.append(f"{ctx}.dailyLog[{day_k!r}].{mod_map_k}: must be an object")
                        else:
                            for mk, mv in mm_val.items():
                                if mk not in MODULES:
                                    errors.append(f"{ctx}.dailyLog[{day_k!r}].{mod_map_k}.{mk}: unknown module")
                                elif mv is not None and (not isinstance(mv, (int, float)) or isinstance(mv, bool) or mv < 0):
                                    errors.append(f"{ctx}.dailyLog[{day_k!r}].{mod_map_k}.{mk}: must be non-negative number")

    if "noteMemory" in meta and meta["noteMemory"] is not None:
        nm = meta["noteMemory"]
        if not isinstance(nm, dict):
            errors.append(f"{ctx}.noteMemory: must be an object")
        else:
            for nk, nv in nm.items():
                nctx = f"{ctx}.noteMemory[{nk!r}]"
                if not isinstance(nv, dict):
                    errors.append(f"{nctx}: must be an object")
                    continue
                if "bestScore" in nv and nv["bestScore"] is not None:
                    bs = nv["bestScore"]
                    if not isinstance(bs, (int, float)) or isinstance(bs, bool) or bs < 0:
                        errors.append(f"{nctx}.bestScore: must be a non-negative number or null")
                if "bestWordCount" in nv and nv["bestWordCount"] is not None:
                    bwc = nv["bestWordCount"]
                    if not isinstance(bwc, (int, float)) or isinstance(bwc, bool) or bwc < 0:
                        errors.append(f"{nctx}.bestWordCount: must be a non-negative number or null")
                if "highlights" in nv and nv["highlights"] is not None and not isinstance(nv["highlights"], list):
                    errors.append(f"{nctx}.highlights: must be a list")
                _check_optional_str(nv, "highlightsUpdatedAt", nctx, errors)
                if "examinerFeedback" in nv:
                    _validate_examiner_feedback(nv["examinerFeedback"], f"{nctx}.examinerFeedback", errors)

    for opt_dict_key in ("kbMemory", "speakingFeedback", "uiMemory"):
        if opt_dict_key in meta and meta[opt_dict_key] is not None:
            if not isinstance(meta[opt_dict_key], dict):
                errors.append(f"{ctx}.{opt_dict_key}: must be an object")

    if isinstance(meta.get("uiMemory"), dict):
        ui_mem = meta["uiMemory"]
        uctx = f"{ctx}.uiMemory"
        _check_optional_str(ui_mem, "dismissedAdviceSig", uctx, errors)
        if "srsTodayTrack" in ui_mem and ui_mem["srsTodayTrack"] is not None:
            tr = ui_mem["srsTodayTrack"]
            if not isinstance(tr, dict):
                errors.append(f"{uctx}.srsTodayTrack: must be an object")
            else:
                if "date" in tr and tr["date"] not in ("", None):
                    dv = tr["date"]
                    if not isinstance(dv, str) or not DATE_RE.match(dv):
                        errors.append(f"{uctx}.srsTodayTrack.date: must match YYYY-MM-DD, got {dv!r}")
                for arr_k in ("creditedNew", "creditedReview", "untracked"):
                    if arr_k in tr and tr[arr_k] is not None:
                        _check_str_list(tr[arr_k], f"{uctx}.srsTodayTrack.{arr_k}", errors)
        if "trainerTimerMode" in ui_mem and ui_mem["trainerTimerMode"] is not None:
            ttm = ui_mem["trainerTimerMode"]
            if not isinstance(ttm, dict):
                errors.append(f"{uctx}.trainerTimerMode: must be an object")
            else:
                for mk, mv in ttm.items():
                    if mk not in MODULES:
                        errors.append(f"{uctx}.trainerTimerMode.{mk}: unknown module")
                    elif mv is not None and (not isinstance(mv, str) or mv not in VALID_TIMER_MODES):
                        errors.append(
                            f"{uctx}.trainerTimerMode.{mk}: must be one of {sorted(VALID_TIMER_MODES)}, got {mv!r}"
                        )
        if "dictHistory" in ui_mem and ui_mem["dictHistory"] is not None:
            dh = ui_mem["dictHistory"]
            if _check_str_list(dh, f"{uctx}.dictHistory", errors, non_empty_items=True) and len(dh) > 30:
                errors.append(f"{uctx}.dictHistory: must have at most 30 items, got {len(dh)}")
        for echo_bk in ("speakingEchoAutoStop", "speakingEchoAutoAb", "speakingEchoAutoPlay"):
            if echo_bk in ui_mem and ui_mem[echo_bk] is not None and not isinstance(ui_mem[echo_bk], bool):
                errors.append(f"{uctx}.{echo_bk}: must be a boolean, got {ui_mem[echo_bk]!r}")

    if "examHistory" in meta and meta["examHistory"] is not None:
        eh = meta["examHistory"]
        if not isinstance(eh, dict):
            errors.append(f"{ctx}.examHistory: must be an object")
        else:
            for mk, mv in eh.items():
                if mk not in MODULES:
                    errors.append(f"{ctx}.examHistory.{mk}: unknown module")
                elif not isinstance(mv, list):
                    errors.append(f"{ctx}.examHistory.{mk}: must be a list")

    if "mockHistory" in meta and meta["mockHistory"] is not None:
        mh = meta["mockHistory"]
        if not isinstance(mh, list):
            errors.append(f"{ctx}.mockHistory: must be a list")
        else:
            for idx, item in enumerate(mh):
                mctx = f"{ctx}.mockHistory[{idx}]"
                if not isinstance(item, dict):
                    errors.append(f"{mctx}: must be an object")
                    continue
                for s_k in ("id", "testId", "bookId", "notes", "updatedAt"):
                    _check_optional_str(item, s_k, mctx, errors)
                if "date" in item and item["date"] not in ("", None):
                    dv = item["date"]
                    if not isinstance(dv, str) or not DATE_RE.match(dv):
                        errors.append(f"{mctx}.date: must match YYYY-MM-DD or be empty, got {dv!r}")
                if "module" in item and item["module"] is not None:
                    if not isinstance(item["module"], str) or item["module"] not in VALID_MOCK_MODULES:
                        errors.append(
                            f"{mctx}.module: must be one of {sorted(VALID_MOCK_MODULES)}, got {item['module']!r}"
                        )
                if "mode" in item and item["mode"] is not None:
                    if not isinstance(item["mode"], str) or item["mode"] not in VALID_MOCK_MODES:
                        errors.append(
                            f"{mctx}.mode: must be one of {sorted(VALID_MOCK_MODES)}, got {item['mode']!r}"
                        )
                if "stage" in item and item["stage"] is not None:
                    if not isinstance(item["stage"], str) or item["stage"] not in VALID_MOCK_STAGES:
                        errors.append(
                            f"{mctx}.stage: must be one of {sorted(VALID_MOCK_STAGES)}, got {item['stage']!r}"
                        )
                if "band" in item and item["band"] is not None:
                    bv = item["band"]
                    if not isinstance(bv, (int, float)) or isinstance(bv, bool) or not (0 <= bv <= 9):
                        errors.append(f"{mctx}.band: must be a number in [0, 9] or null, got {bv!r}")
                for num_k in ("year", "rawScore", "totalQuestions", "durationSec", "essayWordCount"):
                    if num_k in item and item[num_k] is not None:
                        nv = item[num_k]
                        if not isinstance(nv, (int, float)) or isinstance(nv, bool) or nv < 0:
                            errors.append(f"{mctx}.{num_k}: must be a non-negative number or null, got {nv!r}")
                if "missedWords" in item and item["missedWords"] is not None:
                    _check_str_list(item["missedWords"], f"{mctx}.missedWords", errors)

    if "deletedCustomWords" in meta and meta["deletedCustomWords"] is not None:
        dcw = meta["deletedCustomWords"]
        if not isinstance(dcw, list):
            errors.append(f"{ctx}.deletedCustomWords: must be a list")
        else:
            for idx, item in enumerate(dcw):
                dctx = f"{ctx}.deletedCustomWords[{idx}]"
                if isinstance(item, str):
                    if not item.strip():
                        errors.append(f"{dctx}: must be a non-empty string")
                elif isinstance(item, dict):
                    mod_val = item.get("mod")
                    if not isinstance(mod_val, str) or mod_val not in MODULES:
                        errors.append(f"{dctx}.mod: required value in {list(MODULES)}, got {mod_val!r}")
                    if not _is_non_empty_str(item.get("w")):
                        errors.append(f"{dctx}.w: required non-empty string")
                else:
                    errors.append(f"{dctx}: must be a non-empty string or {{mod, w}} object")

    for tombstone_key in (
        "clearedCustomPackIds",
        "deletedNoteIds",
        "deletedTipIds",
        "deletedKnowledgeIds",
    ):
        if tombstone_key in meta and meta[tombstone_key] is not None:
            _check_str_list(meta[tombstone_key], f"{ctx}.{tombstone_key}", errors, non_empty_items=True)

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


_PAPER_JSON_RE = re.compile(r"window\.__IELTS_PAPERS__\[[^\]]+\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$")
_TRIVIAL_OPT_RE = re.compile(r"^(?:paragraph|section|location|part|area)\s+([A-Z])$", re.IGNORECASE)
_PAPER_PENCIL_RE = re.compile(
    r"(?:on your answer sheet|in boxes\s+\d+|write the correct (?:letter|number)|write your answers in boxes)",
    re.IGNORECASE,
)
_EXT_URL_RE = re.compile(r"https?://[^\s\"'<>`]+", re.IGNORECASE)
_BODY_FOOTNOTE_MARK_RE = re.compile(r"(?:[A-Za-z][A-Za-z'\u2019-]*|\"[A-Za-z][A-Za-z'\u2019-]*\")(\*{1,3})(?=$|[\s,.;:!?)\u2019'\u201d\"])")
_FOOTNOTE_LINE_RE = re.compile(r"^\s*(\*{1,3})\s*[A-Za-z]")


def _parse_paper_pack_js(path: Path) -> tuple[dict[str, Any] | None, str | None]:
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        return None, f"Failed to read {path}: {exc}"
    m = _PAPER_JSON_RE.search(raw)
    if not m:
        return None, f"{path.name}: missing window.__IELTS_PAPERS__[...] = {{...}} wrapper"
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError as exc:
        return None, f"{path.name}: invalid JSON payload (line {exc.lineno}, col {exc.colno}): {exc.msg}"
    if not isinstance(data, dict):
        return None, f"{path.name}: root paper pack must be a JSON object"
    return data, None


def _check_svg_wellformed(svg_str: str, ctx: str, errors: list[str]) -> None:
    s = (svg_str or "").strip()
    if not s:
        return
    try:
        root = ET.fromstring(s)
    except ET.ParseError as exc:
        errors.append(f"{ctx}: malformed inline SVG XML ({exc})")
        return
    tag = root.tag.split("}")[-1].lower()
    if tag != "svg":
        errors.append(f"{ctx}: expected <svg> root element, got <{tag}>")
        return
    if not root.attrib.get("viewBox"):
        errors.append(f"{ctx}: <svg> missing viewBox attribute")


def validate_papers_dir(
    papers_dir: Path,
    *,
    strict_audio: bool = False,
) -> tuple[bool, list[str], list[str], dict[str, int]]:
    """Validate CD-IELTS paper packs (*.js) and referenced audio MP3 integrity under a papers/ directory."""
    errors: list[str] = []
    warnings: list[str] = []
    stats = {"packs": 0, "tests": 0, "questions": 0, "svgs": 0, "audio_files": 0}

    if not papers_dir.is_dir():
        return True, errors, warnings, stats

    pack_files: list[Path] = []
    for pattern in ("cam*.js", "demo*.js"):
        for fp in sorted(papers_dir.glob(pattern)):
            if fp.is_file() and fp not in pack_files:
                pack_files.append(fp)

    if not pack_files:
        return True, errors, warnings, stats

    audio_md5_map: dict[str, list[tuple[str, dict[str, Any] | None]]] = {}
    dist_base = papers_dir.parent

    for fp in pack_files:
        raw_txt = fp.read_text(encoding="utf-8-sig")
        if "\u542c\u5199" in raw_txt:
            errors.append(f"{fp.name}: contains forbidden Chinese dictation term")
        for u in _EXT_URL_RE.findall(raw_txt):
            if not u.lower().startswith("http://www.w3.org/2000/svg"):
                errors.append(f"{fp.name}: forbidden external URL {u!r}")
                break

        book, perr = _parse_paper_pack_js(fp)
        if perr or book is None:
            errors.append(perr or f"{fp.name}: failed to parse")
            continue

        stats["packs"] += 1
        tests = book.get("tests")
        if not isinstance(tests, list) or not tests:
            errors.append(f"{fp.name}: tests must be a non-empty list")
            continue

        is_cam = fp.stem.lower().startswith("cam")

        for t in tests:
            if not isinstance(t, dict):
                errors.append(f"{fp.name}: test entry must be an object")
                continue
            tid = str(t.get("id") or "?")
            stats["tests"] += 1

            for mod, pkey in (("listening", "parts"), ("reading", "passages")):
                sec = t.get(mod) or {}
                items_list = sec.get(pkey) or []
                ans_map = sec.get("answers") or {}
                expected_qs: set[int] = set()

                for p_idx, part in enumerate(items_list):
                    pnum = part.get("partNum" if mod == "listening" else "passageNum") or (p_idx + 1)
                    pctx = f"{fp.name} {tid} {mod[0].upper()}-P{pnum}"

                    # Audio check (Listening)
                    if mod == "listening":
                        audio_rel = str(part.get("audioRel") or "").strip()
                        audio_issue = part.get("audioIssue") if isinstance(part.get("audioIssue"), dict) else None
                        if audio_rel:
                            audio_path = dist_base / audio_rel
                            if not audio_path.is_file():
                                errors.append(f"{pctx}: missing audioRel file '{audio_rel}'")
                            else:
                                size = audio_path.stat().st_size
                                if size < 50_000:
                                    errors.append(f"{pctx}: audio file '{audio_rel}' unexpectedly small ({size} bytes)")
                                else:
                                    digest = hashlib.md5(audio_path.read_bytes()).hexdigest()
                                    stats["audio_files"] += 1
                                    audio_md5_map.setdefault(digest, []).append((f"{pctx} ({audio_rel})", audio_issue))

                    # Reading footnote consistency check
                    if mod == "reading":
                        paras = part.get("paragraphs") or []
                        body_star_levels: set[int] = set()
                        fn_star_levels: set[int] = set()
                        for pa in paras:
                            txt = str(pa.get("text") or "")
                            is_fn_para = (not str(pa.get("label") or "").strip()) and bool(_FOOTNOTE_LINE_RE.match(txt))
                            if is_fn_para:
                                for ln in txt.splitlines():
                                    fm = _FOOTNOTE_LINE_RE.match(ln)
                                    if fm:
                                        fn_star_levels.add(len(fm.group(1)))
                            else:
                                for bm in _BODY_FOOTNOTE_MARK_RE.finditer(txt):
                                    body_star_levels.add(len(bm.group(1)))
                        if body_star_levels != fn_star_levels:
                            errors.append(
                                f"{pctx}: footnote marker mismatch (body={sorted(body_star_levels)}, footnotes={sorted(fn_star_levels)})"
                            )

                    # Groups check
                    for g_idx, g in enumerate(part.get("groups") or []):
                        gctx = f"{pctx}-G{g_idx + 1}"
                        rng = g.get("range") or []
                        if len(rng) == 2 and isinstance(rng[0], int) and isinstance(rng[1], int) and rng[0] <= rng[1]:
                            for q in range(rng[0], rng[1] + 1):
                                if q in expected_qs:
                                    errors.append(f"{gctx}: duplicate question number Q{q}")
                                expected_qs.add(q)
                        else:
                            errors.append(f"{gctx}: invalid range {rng!r}")

                        inst = str(g.get("instruction") or "")
                        if _PAPER_PENCIL_RE.search(inst):
                            errors.append(f"{gctx}: paper-and-pencil instruction wording remaining: {inst!r}")

                        svg_raw = str(g.get("chartSvg") or g.get("mapSvg") or g.get("diagramSvg") or "").strip()
                        if svg_raw:
                            stats["svgs"] += 1
                            _check_svg_wellformed(svg_raw, gctx, errors)

                        ob = g.get("optionsBox") or []
                        if ob:
                            if svg_raw and "map" in inst.lower():
                                errors.append(f"{gctx}: map group must not contain optionsBox (use optionKeys instead)")
                            all_triv = all(
                                (
                                    str(o.get("text") or "").strip().upper() == str(o.get("key") or "").strip().upper()
                                    or bool(
                                        _TRIVIAL_OPT_RE.match(str(o.get("text") or "").strip())
                                        and _TRIVIAL_OPT_RE.match(str(o.get("text") or "").strip()).group(1).upper()
                                        == str(o.get("key") or "").strip().upper()
                                    )
                                )
                                for o in ob
                                if isinstance(o, dict)
                            )
                            if all_triv:
                                errors.append(f"{gctx}: trivial optionsBox must be replaced with optionKeys")
                            body_str = str(g.get("body") or "")
                            if any(ln.strip().startswith("|") and ln.strip().endswith("|") for ln in body_str.splitlines()):
                                errors.append(f"{gctx}: optionsBox duplicates an embedded Markdown table in body")

                        gtype = g.get("type")
                        if gtype == "multi" and len(rng) == 2:
                            for q in range(rng[0], rng[1] + 1):
                                aval = ans_map.get(str(q))
                                if isinstance(aval, list) and len(aval) > 1:
                                    errors.append(f"{gctx}: multi-choice Q{q} has duplicated answer array {aval!r}")
                        elif gtype == "match" and len(rng) == 2:
                            vals = [
                                (ans_map.get(str(q)) or [""])[0]
                                for q in range(rng[0], rng[1] + 1)
                            ]
                            if len(vals) != len(set(vals)) and "more than once" not in inst.lower():
                                errors.append(f"{gctx}: match answers repeat {vals!r} but instruction omits 'more than once'")

                # Contiguous 1..N question and answer coverage
                if expected_qs:
                    max_q = max(expected_qs)
                    req_total = 40 if is_cam else max_q
                    missing_q = [q for q in range(1, req_total + 1) if q not in expected_qs]
                    if missing_q:
                        errors.append(f"{fp.name} {tid} {mod}: missing question numbers {missing_q[:10]}")
                    missing_ans = [q for q in range(1, req_total + 1) if str(q) not in ans_map or not ans_map.get(str(q))]
                    if missing_ans:
                        errors.append(f"{fp.name} {tid} {mod}: missing answer keys for Q{missing_ans[:10]}")
                    for q in sorted(expected_qs):
                        aval = ans_map.get(str(q))
                        if isinstance(aval, list):
                            for entry in aval:
                                if isinstance(entry, str) and ("(" in entry or ")" in entry):
                                    errors.append(
                                        f"{fp.name} {tid} {mod} Q{q}: answer variant {entry!r} uses raw parenthetical syntax; expand to explicit clean variants"
                                    )
                    stats["questions"] += len(expected_qs)

            # Writing Task 1 SVG check
            w_sec = t.get("writing") or {}
            w_t1 = w_sec.get("task1") or {}
            if isinstance(w_t1, dict) and str(w_t1.get("chartSvg") or "").strip():
                stats["svgs"] += 1
                _check_svg_wellformed(str(w_t1["chartSvg"]), f"{fp.name} {tid} W-T1", errors)

    # Duplicate MP3 MD5 check across all audio files in this papers_dir
    for digest, entries in sorted(audio_md5_map.items()):
        if len(entries) <= 1:
            continue
        labels = [e[0] for e in entries]
        documented = any(
            isinstance(e[1], dict)
            and e[1].get("kind") == "corrupt-duplicate"
            and str(e[1].get("md5") or "").lower() == digest.lower()
            for e in entries
        )
        msg = f"Duplicate MP3 audio MD5={digest}: {' == '.join(labels)}"
        if documented and not strict_audio:
            warnings.append(f"{msg} (documented audioIssue; user must supply authentic replacement MP3)")
        else:
            errors.append(msg)

    return len(errors) == 0, errors, warnings, stats


def validate_visuals_dir(
    visuals_dir: Path | None = None,
) -> tuple[bool, list[str], list[str], dict[str, int]]:
    """Validate visual disambiguation lexicon JSON specs under data/visuals/."""
    vdir = Path(visuals_dir) if visuals_dir is not None else VISUALS_DIR
    ok, _groups, errors, warnings, stats = build_visual_lexicon_mod.load_and_validate_visuals(
        visuals_dir=vdir, allow_empty=True
    )
    return ok, errors, warnings, stats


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
        help="Validate all available profiles (demo and personal if present) and paper packs.",
    )
    parser.add_argument(
        "--papers",
        action="store_true",
        dest="validate_papers",
        help="Also validate CD-IELTS paper packs and audio integrity in dist/<profile>/papers/.",
    )
    parser.add_argument(
        "--strict-audio",
        action="store_true",
        dest="strict_audio",
        help="Treat documented corrupt-duplicate MP3 audio warnings as validation errors.",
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

        if args.validate_all or args.validate_papers:
            pdir = DIST_DIR / profile / "papers"
            if pdir.is_dir():
                pok, perrs, pwarns, pstats = validate_papers_dir(pdir, strict_audio=args.strict_audio)
                for w in pwarns:
                    print(f"[WARN] papers '{profile}': {w}", file=sys.stderr)
                if pok:
                    print(
                        f"[OK] papers '{profile}': "
                        f"{pstats['packs']} packs, {pstats['tests']} tests, "
                        f"{pstats['questions']} questions, {pstats['svgs']} SVGs, "
                        f"{pstats['audio_files']} audio files valid"
                        + (f" ({len(pwarns)} warning(s))." if pwarns else ".")
                    )
                else:
                    had_error = True
                    print(
                        f"[FAIL] papers '{profile}': found {len(perrs)} validation error(s):",
                        file=sys.stderr,
                    )
                    for err in perrs:
                        print(f"  - {err}", file=sys.stderr)

    if VISUALS_DIR.is_dir() and any(p.is_file() for p in VISUALS_DIR.glob("*.json")):
        vok, verrs, vwarns, vstats = validate_visuals_dir(VISUALS_DIR)
        for w in vwarns:
            print(f"[WARN] visuals: {w}", file=sys.stderr)
        if vok:
            print(
                f"[OK] visuals: {vstats['files']} files, {vstats['groups']} groups, "
                f"{vstats['words']} unique words ({vstats['index_keys']} indexed keys) valid."
            )
        else:
            had_error = True
            print(
                f"[FAIL] visuals: found {len(verrs)} validation error(s):",
                file=sys.stderr,
            )
            for err in verrs[:50]:
                print(f"  - {err}", file=sys.stderr)
            if len(verrs) > 50:
                print(f"  ... (+{len(verrs) - 50} more error(s))", file=sys.stderr)

    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
