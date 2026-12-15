#!/usr/bin/env python3
"""Append AI-generated or manually authored IELTS Folio JSON notes/knowledge into a profile.

Pure Python 3 standard library only (zero third-party dependencies).

Usage:
    python scripts/add_note.py --profile personal --file incoming.json
    python scripts/add_note.py --profile personal --file incoming.json --build
    type incoming.json | python scripts/add_note.py --profile personal --build
"""

from __future__ import annotations

import argparse
import copy
from datetime import date
import json
from pathlib import Path
import re
import sys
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


def strip_markdown_fences(raw: str) -> str:
    """Remove leading/trailing markdown code fences (e.g. ```json ... ```) if present."""
    text = raw.lstrip("\ufeff").strip()
    if text.startswith("```") and text.endswith("```"):
        text = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
        text = text.strip()
    return text


def _is_knowledge_item(obj: dict[str, Any]) -> bool:
    kb_type = obj.get("type")
    if kb_type in validate_mod.VALID_KB_TYPES:
        return True
    kb_id = obj.get("id")
    if isinstance(kb_id, str) and kb_id.startswith("KB-"):
        return True
    return False


def normalize_incoming_payload(parsed: Any) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Normalize single note/knowledge object, array, or {notes, knowledge} wrapper."""
    notes: list[dict[str, Any]] = []
    knowledge: list[dict[str, Any]] = []

    if isinstance(parsed, list):
        for idx, item in enumerate(parsed):
            if not isinstance(item, dict):
                raise ValueError(f"Input array item [{idx}] must be a JSON object.")
            if _is_knowledge_item(item):
                knowledge.append(item)
            else:
                notes.append(item)
        return notes, knowledge

    if isinstance(parsed, dict):
        has_notes_key = "notes" in parsed
        has_kb_key = "knowledge" in parsed
        if has_notes_key or has_kb_key:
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
            return notes, knowledge

        if _is_knowledge_item(parsed):
            knowledge.append(parsed)
        else:
            notes.append(parsed)
        return notes, knowledge

    raise ValueError("Input JSON must be a note object, an array of objects, or {notes, knowledge}.")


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


def _write_json_file(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def add_entries(
    raw_text: str,
    profile: str,
    data_dir: Path | None = None,
    today_str: str | None = None,
) -> tuple[bool, list[str], dict[str, Any]]:
    """Parse, normalize, assign IDs, validate transactionally, and persist entries."""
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
        incoming_notes, incoming_kb = normalize_incoming_payload(parsed)
    except ValueError as exc:
        return False, [str(exc)], {}

    if not incoming_notes and not incoming_kb:
        return False, ["No notes or knowledge cards found in input JSON."], {}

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
    for mod_name in validate_mod.MODULES:
        mdata = updated_modules.get(mod_name, {})
        for n in mdata.get("notes", []):
            if isinstance(n, dict) and isinstance(n.get("id"), str):
                existing_note_ids.add(n["id"])
        for k in mdata.get("knowledge", []):
            if isinstance(k, dict) and isinstance(k.get("id"), str):
                existing_kb_ids.add(k["id"])

    today = today_str or date.today().isoformat()
    touched_modules: set[str] = set()
    added_note_ids: list[str] = []
    added_kb_ids: list[str] = []
    reassigned: list[str] = []
    pre_errors: list[str] = []

    for idx, raw_note in enumerate(incoming_notes):
        note = copy.deepcopy(raw_note)
        mod = note.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULE_PREFIX:
            pre_errors.append(
                f"incoming notes[{idx}].module: required value in "
                f"{list(validate_mod.MODULES)}, got {mod!r}"
            )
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

        if not note.get("date"):
            note["date"] = today

        existing_note_ids.add(note["id"])
        updated_modules[mod].setdefault("notes", []).append(note)
        touched_modules.add(mod)
        added_note_ids.append(note["id"])

    for idx, raw_kb in enumerate(incoming_kb):
        card = copy.deepcopy(raw_kb)
        mod = card.get("module")
        if not isinstance(mod, str) or mod not in validate_mod.MODULE_PREFIX:
            pre_errors.append(
                f"incoming knowledge[{idx}].module: required value in "
                f"{list(validate_mod.MODULES)}, got {mod!r}"
            )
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
        updated_modules[mod].setdefault("knowledge", []).append(card)
        touched_modules.add(mod)
        added_kb_ids.append(card["id"])

    if pre_errors:
        return False, pre_errors, {}

    updated_meta["lastUpdated"] = today

    val_errors, stats = validate_mod.validate_profile_data(
        updated_meta,
        updated_modules,
        expected_profile=profile,
        profile_label=profile,
    )
    if val_errors:
        return False, val_errors, {}

    # Persist changes only after full validation passes.
    profile_dir = (data_dir or validate_mod.DATA_DIR) / profile
    for mod_name in sorted(touched_modules):
        _write_json_file(profile_dir / f"{mod_name}.json", updated_modules[mod_name])
    _write_json_file(profile_dir / "meta.json", updated_meta)

    summary = {
        "profile": profile,
        "added_notes": added_note_ids,
        "added_knowledge": added_kb_ids,
        "touched_modules": sorted(touched_modules),
        "reassigned": reassigned,
        "lastUpdated": today,
        "totals": stats,
    }
    return True, [], summary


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


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Append IELTS Folio notes/knowledge JSON to a profile, validate, and optionally build."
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

    ok, errors, summary = add_entries(raw_text, profile=args.profile)
    if not ok:
        print(f"[FAIL] could not add entries to profile '{args.profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    for note_msg in summary["reassigned"]:
        print(f"[INFO] {note_msg}")

    print(
        f"[OK] profile '{args.profile}' updated "
        f"(+{len(summary['added_notes'])} note(s): {summary['added_notes']}, "
        f"+{len(summary['added_knowledge'])} knowledge card(s): {summary['added_knowledge']}, "
        f"lastUpdated={summary['lastUpdated']})."
    )

    if args.build:
        build_ok, target_path, build_errors = build_mod.build_profile(
            args.profile, out_path=args.out
        )
        if not build_ok or target_path is None:
            print(f"[FAIL] build failed after adding notes:", file=sys.stderr)
            for err in build_errors:
                print(f"  - {err}", file=sys.stderr)
            return 1
        size_kb = target_path.stat().st_size / 1024
        print(
            f"[OK] built standalone offline HTML for '{args.profile}' -> {target_path} "
            f"({size_kb:.1f} KB, 0 external URLs)"
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
