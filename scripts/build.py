#!/usr/bin/env python3
"""Build a standalone, zero-external-URL offline HTML file for IELTS Folio.

Pure Python 3 standard library only (zero third-party dependencies).

Usage:
    python scripts/build.py --profile demo
    python scripts/build.py --profile personal
    python scripts/build.py --profile demo --out dist/demo/index.html
"""

from __future__ import annotations

import argparse
from datetime import date
import html
import json
from pathlib import Path
import re
import sys
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
SRC_DIR = ROOT_DIR / "src"

if __package__:
    from . import validate as validate_mod
else:
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    import validate as validate_mod

DEFAULT_OUT_PATHS = {
    "demo": ROOT_DIR / "dist" / "demo" / "index.html",
    "personal": ROOT_DIR / "dist" / "personal" / "ielts-notes.html",
}

DEFAULT_TITLES = {
    "demo": "IELTS Folio · 雅思四科学习与复盘笔记本 (Demo)",
    "personal": "IELTS Folio · 雅思四科学习与复盘笔记本",
}

EXTERNAL_URL_RE = re.compile(r"https?://[^\s\"'<>`]+", re.IGNORECASE)
CLOSE_SCRIPT_RE = re.compile(r"</(script)", re.IGNORECASE)
REQUIRED_PLACEHOLDERS = ("{{TITLE}}", "{{STYLES}}", "{{DATA_JSON}}", "{{SCRIPT}}")
COMPACT_PACK_ITEM_THRESHOLD = 400


def _read_source_text(path: Path) -> str:
    if not path.is_file():
        raise FileNotFoundError(f"Required source file not found: {path}")
    return path.read_text(encoding="utf-8")


def merge_profile_payload(
    profile: str,
    meta_raw: dict[str, Any],
    module_files: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Merge meta.json and the 4 module JSON files into one unified payload."""
    modules = meta_raw["modules"]
    meta = {k: v for k, v in meta_raw.items() if k != "modules"}
    meta.setdefault("profile", profile)

    notes: list[dict[str, Any]] = []
    knowledge: list[dict[str, Any]] = []
    packs: list[dict[str, Any]] = []
    for mod_name in validate_mod.MODULES:
        mdata = module_files[mod_name]
        notes.extend(mdata.get("notes", []))
        knowledge.extend(mdata.get("knowledge", []))
        packs.extend(mdata.get("packs", []) or [])

    return {
        "meta": meta,
        "modules": modules,
        "notes": notes,
        "knowledge": knowledge,
        "packs": packs,
    }


def count_pack_items(payload: dict[str, Any]) -> int:
    """Count total vocabulary/phrase items across all packs in payload."""
    packs = payload.get("packs")
    if not isinstance(packs, list):
        return 0
    total = 0
    for pack in packs:
        if isinstance(pack, dict) and isinstance(pack.get("items"), list):
            total += len(pack["items"])
    return total


def serialize_data_json(payload: dict[str, Any]) -> str:
    """Serialize payload to UTF-8 JSON and escape </script> tags safely.

    Uses compact serialization when total pack items exceed COMPACT_PACK_ITEM_THRESHOLD
    so large single-file offline HTML builds remain lightweight and fast to load.
    """
    if count_pack_items(payload) > COMPACT_PACK_ITEM_THRESHOLD:
        raw_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    else:
        raw_json = json.dumps(payload, ensure_ascii=False, indent=2)
    return CLOSE_SCRIPT_RE.sub(r"<\/\1", raw_json)


def render_html(
    payload: dict[str, Any],
    profile: str,
    src_dir: Path | None = None,
) -> str:
    """Assemble themes.css, app.css, app.js, template.html, and payload into one HTML string."""
    sdir = src_dir or SRC_DIR
    themes_css = _read_source_text(sdir / "styles" / "themes.css").rstrip()
    app_css = _read_source_text(sdir / "styles" / "app.css").rstrip()
    app_js = _read_source_text(sdir / "js" / "app.js").rstrip()
    template_html = _read_source_text(sdir / "template.html")

    missing = [ph for ph in REQUIRED_PLACEHOLDERS if ph not in template_html]
    if missing:
        raise ValueError(f"Template {sdir / 'template.html'} is missing placeholders: {missing}")

    custom_title = payload.get("meta", {}).get("title")
    title = custom_title if isinstance(custom_title, str) and custom_title.strip() else DEFAULT_TITLES[profile]

    replacements = {
        "{{TITLE}}": html.escape(title),
        "{{STYLES}}": f"{themes_css}\n\n{app_css}",
        "{{DATA_JSON}}": serialize_data_json(payload),
        "{{SCRIPT}}": app_js,
    }
    pattern = re.compile("|".join(re.escape(k) for k in replacements))
    return pattern.sub(lambda match: replacements[match.group(0)], template_html)


def find_external_urls(html_content: str) -> list[str]:
    """Return any http:// or https:// URLs found in the generated HTML."""
    return EXTERNAL_URL_RE.findall(html_content)


def ensure_profile_initialized(profile: str, data_dir: Path | None = None) -> list[str]:
    """Safely initialize missing files for a profile (never overwrites existing files)."""
    base_data_dir = data_dir or (ROOT_DIR / "data")
    profile_dir = base_data_dir / profile
    demo_meta_path = base_data_dir / "demo" / "meta.json"
    created: list[str] = []

    profile_dir.mkdir(parents=True, exist_ok=True)
    meta_path = profile_dir / "meta.json"
    if not meta_path.is_file():
        if not demo_meta_path.is_file():
            raise FileNotFoundError(f"Template meta.json not found at {demo_meta_path}")
        meta_data = json.loads(demo_meta_path.read_text(encoding="utf-8"))
        meta_data["profile"] = profile
        meta_data["lastUpdated"] = date.today().isoformat()
        meta_data["masteredIds"] = []
        meta_path.write_text(json.dumps(meta_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        created.append(str(meta_path))

    for mod_name in validate_mod.MODULES:
        mod_path = profile_dir / f"{mod_name}.json"
        if not mod_path.is_file():
            mod_path.write_text('{"notes": [], "knowledge": [], "packs": []}\n', encoding="utf-8")
            created.append(str(mod_path))
    return created


def build_profile(
    profile: str,
    out_path: str | Path | None = None,
    data_dir: Path | None = None,
    src_dir: Path | None = None,
    init_if_missing: bool = False,
) -> tuple[bool, Path | None, list[str]]:
    """Validate, merge, render, verify zero external URLs, and write standalone HTML."""
    if init_if_missing:
        try:
            ensure_profile_initialized(profile, data_dir=data_dir)
        except OSError as exc:
            return False, None, [f"Failed to initialize profile '{profile}': {exc}"]

    ok, val_errors, _ = validate_mod.validate_profile(profile, data_dir=data_dir)
    if not ok:
        return False, None, val_errors

    meta_raw, module_files, load_errors = validate_mod.load_profile_from_disk(profile, data_dir=data_dir)
    if load_errors or meta_raw is None:
        return False, None, load_errors or ["Failed to load meta.json"]

    payload = merge_profile_payload(profile, meta_raw, module_files)

    try:
        output_html = render_html(payload, profile=profile, src_dir=src_dir)
    except (OSError, ValueError) as exc:
        return False, None, [str(exc)]

    external_urls = find_external_urls(output_html)
    if external_urls:
        sample = ", ".join(external_urls[:5])
        suffix = f" (+{len(external_urls) - 5} more)" if len(external_urls) > 5 else ""
        return (
            False,
            None,
            [
                f"Standalone offline check failed: found {len(external_urls)} external URL(s) "
                f"in built HTML: {sample}{suffix}"
            ],
        )

    target_path = Path(out_path) if out_path is not None else DEFAULT_OUT_PATHS[profile]
    target_path.parent.mkdir(parents=True, exist_ok=True)
    with target_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(output_html)
    return True, target_path, []


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Build standalone zero-dependency offline HTML for IELTS Folio."
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default="demo",
        help="Data profile to build (default: demo).",
    )
    parser.add_argument(
        "--out",
        default=None,
        help=(
            "Output HTML path (defaults: dist/demo/index.html for demo, "
            "dist/personal/ielts-notes.html for personal)."
        ),
    )
    parser.add_argument(
        "--init",
        action="store_true",
        help="Safely create missing data/<profile>/ JSON files before building (never overwrites existing data).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    validate_mod.configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    ok, target_path, errors = build_profile(
        args.profile,
        out_path=args.out,
        init_if_missing=args.init,
    )
    if not ok or target_path is None:
        print(f"[FAIL] build failed for profile '{args.profile}':", file=sys.stderr)
        for err in errors:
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
