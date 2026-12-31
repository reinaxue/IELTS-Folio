#!/usr/bin/env python3
"""Build a standalone, zero-external-URL offline HTML file for IELTS Folio V3.

Pure Python 3 standard library only (zero third-party dependencies).

Features:
    - Lossless columnar tuple compression (`itemsFormat: "v3-tuple"`) for embedded HTML `packs`
      while keeping on-disk `data/<profile>/*.json` untouched.
    - Pure-Python safe CSS comment/whitespace minifier and lexically sound JS comment/leading-
      whitespace trimmer (preserves string literals, template literals, and regex literals).
    - Single-source prompt spec injection (`prompts/prompts_spec.json` -> `{{PROMPT_SPEC_JSON}}`)
      and `--sync-prompts` generator for all `prompts/*.md` + `prompts/IMPORT-CONTRACT.md`.

Usage:
    python scripts/build.py --profile demo
    python scripts/build.py --profile personal
    python scripts/build.py --profile demo --out dist/demo/index.html
    python scripts/build.py --sync-prompts
"""

from __future__ import annotations

import argparse
import base64
import copy
from datetime import date
import hashlib
import html
import json
from pathlib import Path
import re
import sys
from typing import Any
import uuid
import zlib

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
SRC_DIR = ROOT_DIR / "src"
PROMPTS_DIR = ROOT_DIR / "prompts"

if __package__:
    from . import build_visual_lexicon as build_visual_lexicon_mod
    from . import validate as validate_mod
else:
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    import build_visual_lexicon as build_visual_lexicon_mod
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
DATA_STORE_Z85_THRESHOLD = 32 * 1024
FORBIDDEN_TERM_TINGXIE = "\u542c\u5199"

# Keywords after which `/` begins a regex literal rather than a division operator.
_JS_REGEX_PREV_KEYWORDS = frozenset(
    {
        "return",
        "case",
        "throw",
        "in",
        "instanceof",
        "typeof",
        "void",
        "delete",
        "new",
        "do",
        "else",
        "of",
        "yield",
        "await",
    }
)

# Keywords whose parenthesized header `kw (...)` can be followed directly by a regex literal.
_JS_CONTROL_PAREN_KEYWORDS = frozenset({"if", "while", "for", "with"})


def _read_source_text(path: Path) -> str:
    if not path.is_file():
        raise FileNotFoundError(f"Required source file not found: {path}")
    return path.read_text(encoding="utf-8")


def _escape_script_close(text: str) -> str:
    return CLOSE_SCRIPT_RE.sub(r"<\/\1", text)


# =============================================================================
# Lossless Pack Columnar Tuple Codec (`itemsFormat: "v3-tuple"`)
# =============================================================================


def compress_pack_v3_tuple(pack: dict[str, Any]) -> dict[str, Any]:
    """Compress a single pack's `items` into compact `v3-tuple` rows without mutating input.

    Tuple layout: `[w, m, k, f, tip, src, t]` with trailing `""` trimmed (min length 2).
    Pack-level defaults (`defaultK`, `defaultF`, `defaultSrc`, or `srcPrefix`) factor out
    repeated values across items for lossless structural compression in built HTML.
    """
    if not isinstance(pack, dict):
        return pack
    raw_items = pack.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        return dict(pack)
    if pack.get("itemsFormat") == "v3-tuple":
        return dict(pack)

    out = {k: v for k, v in pack.items() if k != "items"}
    out["itemsFormat"] = "v3-tuple"
    pack_tier = str(pack.get("tier") or "")

    k_set = {str(it.get("k") or "") for it in raw_items if isinstance(it, dict)}
    f_set = {str(it.get("f") or "") for it in raw_items if isinstance(it, dict)}
    srcs = [str(it.get("src") or "") for it in raw_items if isinstance(it, dict)]
    src_set = set(srcs)

    default_k = next(iter(k_set)) if len(k_set) == 1 and next(iter(k_set)) else ""
    default_f = next(iter(f_set)) if len(f_set) == 1 and next(iter(f_set)) else ""
    default_src = next(iter(src_set)) if len(src_set) == 1 and next(iter(src_set)) else ""

    src_prefix = ""
    if not default_src and srcs and all("#" in s for s in srcs):
        prefixes = {s.split("#", 1)[0] + "#" for s in srcs}
        if len(prefixes) == 1:
            candidate = next(iter(prefixes))
            if len(candidate) >= 3:
                src_prefix = candidate

    if default_k:
        out["defaultK"] = default_k
    if default_f:
        out["defaultF"] = default_f
    if default_src:
        out["defaultSrc"] = default_src
    elif src_prefix:
        out["srcPrefix"] = src_prefix

    encoded_rows: list[list[str]] = []
    raw_src_suffixes: list[str] = []
    for it in raw_items:
        if not isinstance(it, dict):
            continue
        raw_src = str(it.get("src") or "")
        if default_src and raw_src == default_src:
            raw_src_suffixes.append("")
        elif src_prefix and raw_src.startswith(src_prefix):
            raw_src_suffixes.append(raw_src[len(src_prefix) :])
        else:
            raw_src_suffixes.append(raw_src)

    use_src_cols = (
        not default_src
        and any(raw_src_suffixes)
        and all("," not in s for s in raw_src_suffixes)
    )
    if use_src_cols:
        out["srcCols"] = ",".join(raw_src_suffixes)

    src_idx = 0
    for it in raw_items:
        if not isinstance(it, dict):
            continue
        w = str(it.get("w") or "")
        m = str(it.get("m") or "")

        raw_k = str(it.get("k") or "")
        if default_k and raw_k == default_k:
            k_slot = ""
        elif raw_k == "phrase":
            k_slot = "p"
        elif raw_k == "word":
            k_slot = "w"
        else:
            k_slot = raw_k

        raw_f = str(it.get("f") or "")
        f_slot = "" if (default_f and raw_f == default_f) else raw_f

        tip_slot = str(it.get("tip") or "")
        src_slot = "" if use_src_cols else raw_src_suffixes[src_idx]
        src_idx += 1

        raw_t = str(it.get("t") or "")
        t_slot = "" if (pack_tier and raw_t == pack_tier) else raw_t

        raw_usage = it.get("usage")
        usage_slot = raw_usage if isinstance(raw_usage, dict) and raw_usage else None

        row: list[Any] = [w, m, k_slot, f_slot, tip_slot, src_slot, t_slot]
        if usage_slot is not None:
            row.append(usage_slot)
        else:
            while len(row) > 2 and row[-1] == "":
                row.pop()
        encoded_rows.append(row)

    out["items"] = encoded_rows
    return out


def expand_pack_v3_tuple(pack: dict[str, Any]) -> dict[str, Any]:
    """Losslessly expand a `v3-tuple` pack back into standard object items."""
    if not isinstance(pack, dict) or pack.get("itemsFormat") != "v3-tuple":
        return dict(pack) if isinstance(pack, dict) else pack

    default_k = str(pack.get("defaultK") or "")
    default_f = str(pack.get("defaultF") or "")
    default_src = str(pack.get("defaultSrc") or "")
    src_prefix = str(pack.get("srcPrefix") or "")
    src_cols = pack["srcCols"].split(",") if isinstance(pack.get("srcCols"), str) else None
    default_t = str(pack.get("tier") or "T1")

    expanded: list[dict[str, Any]] = []
    for idx, row in enumerate(pack.get("items") or []):
        if isinstance(row, dict):
            expanded.append(dict(row))
            continue
        if not isinstance(row, list) or len(row) < 2:
            continue
        w = str(row[0] or "")
        m = str(row[1] or "")
        rk = str(row[2]) if len(row) > 2 and row[2] is not None else ""
        if rk == "p":
            k = "phrase"
        elif rk == "w":
            k = "word"
        elif rk:
            k = rk
        elif default_k:
            k = default_k
        else:
            k = "phrase" if " " in w else "word"

        rf = str(row[3]) if len(row) > 3 and row[3] is not None else ""
        f = rf if rf != "" else default_f

        tip = str(row[4]) if len(row) > 4 and row[4] is not None else ""

        rsrc = str(row[5]) if len(row) > 5 and row[5] not in (None, "") else ""
        if not rsrc and src_cols is not None and idx < len(src_cols):
            rsrc = src_cols[idx]
        if rsrc:
            src = (src_prefix + rsrc) if src_prefix else rsrc
        else:
            src = default_src

        rt = str(row[6]) if len(row) > 6 and row[6] is not None else ""
        t = rt if rt else default_t

        item: dict[str, Any] = {"w": w, "m": m, "k": k, "t": t}
        if f:
            item["f"] = f
        if src:
            item["src"] = src
        if tip:
            item["tip"] = tip
        if len(row) > 7 and isinstance(row[7], dict) and row[7]:
            item["usage"] = row[7]
        expanded.append(item)

    out = {
        k: v
        for k, v in pack.items()
        if k not in ("items", "itemsFormat", "defaultK", "defaultF", "defaultSrc", "srcPrefix", "srcCols")
    }
    out["items"] = expanded
    return out


def compress_payload_for_html(payload: dict[str, Any]) -> dict[str, Any]:
    """Return a shallow-cloned payload whose `packs` are compressed into `v3-tuple` format."""
    packs = payload.get("packs")
    if not isinstance(packs, list) or not packs:
        return payload
    compressed_packs = [compress_pack_v3_tuple(p) for p in packs]
    out = dict(payload)
    out["packs"] = compressed_packs
    return out


# =============================================================================
# Pure-Python Safe CSS Minifier & Safe JS Comment / Leading-Whitespace Trimmer
# =============================================================================


_CSS_MATH_FUNCS = frozenset({"calc", "min", "max", "clamp"})
_CSS_HEX6_RE = re.compile(r"^#([0-9a-fA-F])\1([0-9a-fA-F])\2([0-9a-fA-F])\3$")
_CSS_PROP_NAME_RE = re.compile(r"^[a-zA-Z_-][a-zA-Z0-9_-]*$")


def _css_peek_is_declaration(css: str, start: int) -> bool:
    """Return True if a CSS declaration terminator (`;` or `}`) precedes `{` outside strings/parens."""
    n = len(css)
    i = start
    pdepth = 0
    while i < n:
        ch = css[i]
        if ch == "/" and i + 1 < n and css[i + 1] == "*":
            end = css.find("*/", i + 2)
            if end == -1:
                return True
            i = end + 2
            continue
        if ch in ('"', "'"):
            q = ch
            i += 1
            while i < n:
                if css[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if css[i] == q:
                    i += 1
                    break
                i += 1
            continue
        if ch == "(":
            pdepth += 1
        elif ch == ")":
            pdepth = max(0, pdepth - 1)
        elif pdepth == 0:
            if ch in (";", "}"):
                return True
            if ch == "{":
                return False
        i += 1
    return True


def _css_prev_ident(out: list[str]) -> str:
    """Return the trailing CSS identifier immediately before the current position in `out`."""
    chars: list[str] = []
    for part in reversed(out):
        for ch in reversed(part):
            if ch.isalnum() or ch in ("-", "_"):
                chars.append(ch)
            else:
                return "".join(reversed(chars))
    return "".join(reversed(chars))


def _css_since_last_delim(out: list[str]) -> str:
    """Return characters emitted since the last `{`, `}`, or `;`."""
    chunks: list[str] = []
    for part in reversed(out):
        idx = max(part.rfind("{"), part.rfind("}"), part.rfind(";"))
        if idx != -1:
            chunks.append(part[idx + 1 :])
            break
        chunks.append(part)
    return "".join(reversed(chunks))


def _css_next_non_ws(css: str, start: int) -> tuple[str, str]:
    """Return the next two characters after skipping whitespace and block comments."""
    n = len(css)
    i = start
    while i < n:
        ch = css[i]
        if ch in " \t\r\n\f":
            i += 1
            continue
        if ch == "/" and i + 1 < n and css[i + 1] == "*":
            end = css.find("*/", i + 2)
            if end == -1:
                return ("", "")
            i = end + 2
            continue
        return (ch, css[i + 1] if i + 1 < n else "")
    return ("", "")


def minify_css(css: str) -> str:
    """Safely strip CSS comments and redundant whitespace while preserving strings, url(), and calc().

    Conservative rules guarantee zero selector or calc() corruption:
    - Preserves string literals ("...", '...') and url(...) verbatim.
    - Strips /* ... */ block comments.
    - Tracks paren depth and math function state (`calc`, `min`, `max`, `clamp`) so spaces around
      `+` / `-` inside math expressions are NEVER stripped.
    - Removes spaces adjacent to `{`, `}`, `;`, `,`, `)` and combinators `>`, `+`, `~` outside math
      functions (preserving unary `+5px` values).
    - Drops space before `!important`, around property declaration colons (while keeping descendant
      pseudo-selectors like `a :hover` safe), and after `:` in media feature parens `(max-width:720px)`.
    - Shortens repeatable 6-digit hex colors (`#ffffff` -> `#fff`) and leading zeros (`0.5` -> `.5`)
      inside declaration blocks.
    """
    n = len(css)
    i = 0
    out: list[str] = []
    brace_depth = 0
    paren_math_stack: list[bool] = []
    pending_space = False
    suppress_next_space = False

    while i < n:
        ch = css[i]
        in_math_fn = bool(paren_math_stack and paren_math_stack[-1])

        # 1. Strip /* ... */ block comments
        if ch == "/" and i + 1 < n and css[i + 1] == "*":
            end = css.find("*/", i + 2)
            if end == -1:
                break
            i = end + 2
            continue

        # 2. Preserve quoted strings verbatim
        if ch in ('"', "'"):
            if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                out.append(" ")
            pending_space = False
            suppress_next_space = False
            quote = ch
            start = i
            i += 1
            while i < n:
                if css[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if css[i] == quote:
                    i += 1
                    break
                i += 1
            out.append(css[start:i])
            continue

        # 3. Preserve url(...) verbatim
        if ch in ("u", "U") and css[i : i + 4].lower() == "url(":
            if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                out.append(" ")
            pending_space = False
            suppress_next_space = False
            start = i
            i += 4
            while i < n and css[i] != ")":
                if css[i] in ('"', "'"):
                    q = css[i]
                    i += 1
                    while i < n:
                        if css[i] == "\\" and i + 1 < n:
                            i += 2
                            continue
                        if css[i] == q:
                            i += 1
                            break
                        i += 1
                else:
                    i += 1
            if i < n and css[i] == ")":
                i += 1
            out.append(css[start:i])
            continue

        # 4. Collapse whitespace runs
        if ch in " \t\r\n\f":
            pending_space = True
            i += 1
            continue

        # 5. Structural punctuation & parens
        if ch == "{":
            pending_space = False
            suppress_next_space = True
            brace_depth += 1
            out.append("{")
            i += 1
            continue
        if ch == "}":
            pending_space = False
            suppress_next_space = True
            if out and out[-1] == ";":
                out.pop()
            brace_depth = max(0, brace_depth - 1)
            out.append("}")
            i += 1
            continue
        if ch in (";", ","):
            pending_space = False
            suppress_next_space = True
            out.append(ch)
            i += 1
            continue
        if ch == "(":
            if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                out.append(" ")
            prev_fn = "" if pending_space else _css_prev_ident(out).lower()
            paren_math_stack.append(in_math_fn or prev_fn in _CSS_MATH_FUNCS)
            pending_space = False
            suppress_next_space = True
            out.append("(")
            i += 1
            continue
        if ch == ")":
            pending_space = False
            suppress_next_space = False
            if paren_math_stack:
                paren_math_stack.pop()
            out.append(")")
            i += 1
            continue

        # 6. Drop space before !important
        if ch == "!" and css[i : i + 10].lower() == "!important":
            pending_space = False
            suppress_next_space = False
            out.append("!important")
            i += 10
            continue

        # 7. Combinators `>`, `~`, `+` outside math functions
        if ch in (">", "~") and not in_math_fn:
            pending_space = False
            suppress_next_space = True
            out.append(ch)
            i += 1
            continue
        if ch == "+" and not in_math_fn:
            nxt, nxt2 = _css_next_non_ws(css, i + 1)
            is_unary_num = nxt.isdigit() or (nxt == "." and nxt2.isdigit())
            if not is_unary_num:
                pending_space = False
                suppress_next_space = True
                out.append("+")
                i += 1
                continue

        # 8. Colon handling: declarations, media feature parens, and pseudo-selectors
        if ch == ":":
            if brace_depth > 0 and not paren_math_stack:
                before = _css_since_last_delim(out)
                if _CSS_PROP_NAME_RE.match(before) and _css_peek_is_declaration(css, i + 1):
                    pending_space = False
                    suppress_next_space = True
                    out.append(":")
                    i += 1
                    continue
            elif paren_math_stack and not pending_space and out and (out[-1][-1].isalnum() or out[-1][-1] in ("-", "_")):
                suppress_next_space = True
                out.append(":")
                i += 1
                continue
            if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                out.append(" ")
            pending_space = False
            suppress_next_space = False
            out.append(":")
            i += 1
            continue

        # 9. Inside declaration blocks: shorten #aabbcc -> #abc and 0.x -> .x
        if ch == "#" and brace_depth > 0 and i + 6 < n:
            cand = css[i : i + 7]
            after_ok = (i + 7 == n) or not (css[i + 7].isalnum() or css[i + 7] in ("-", "_"))
            if after_ok and _CSS_HEX6_RE.match(cand):
                if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                    out.append(" ")
                pending_space = False
                suppress_next_space = False
                out.append("#" + cand[1] + cand[3] + cand[5])
                i += 7
                continue

        if ch == "0" and brace_depth > 0 and i + 2 < n and css[i + 1] == "." and css[i + 2].isdigit():
            prev_char = out[-1][-1] if out else ""
            if pending_space or prev_char in ("", ":", ",", "(", "{", ";", " "):
                if pending_space and not suppress_next_space and out and out[-1] not in ("{", "}", ";", ",", "("):
                    out.append(" ")
                pending_space = False
                suppress_next_space = False
                i += 1
                continue

        if pending_space and not suppress_next_space and out:
            prev = out[-1]
            if prev not in ("{", "}", ";", ",", "("):
                out.append(" ")
        pending_space = False
        suppress_next_space = False
        out.append(ch)
        i += 1

    return "".join(out).strip()


def _is_js_ident_start(ch: str) -> bool:
    return ch.isalpha() or ch in ("_", "$")


def _is_js_ident_part(ch: str) -> bool:
    return ch.isalnum() or ch in ("_", "$")


def _js_needs_space(prev_tok: str, next_tok: str) -> bool:
    if not prev_tok or not next_tok:
        return False
    p_last = prev_tok[-1]
    n_first = next_tok[0]
    if _is_js_ident_part(p_last) and _is_js_ident_part(n_first):
        return True
    if p_last == "+" and n_first == "+":
        return True
    if p_last == "-" and n_first == "-":
        return True
    if p_last == "/" and n_first in ("/", "*"):
        return True
    if p_last.isdigit() and n_first == ".":
        return True
    if prev_tok == "<" and next_tok.startswith("!"):
        return True
    return False


_JS_RESTRICTED_PREV = frozenset(
    {"return", "throw", "break", "continue", "yield", "await", "++", "--"}
)
_JS_SAFE_NL_AFTER = frozenset(
    {
        ";",
        "{",
        "(",
        "[",
        ",",
        "?",
        ":",
        "=",
        "&",
        "|",
        "+",
        "-",
        "*",
        "%",
        "<",
        ">",
        "^",
        "!",
        "~",
        ".",
        "=>",
        "&&",
        "||",
        "??",
        "===",
        "!==",
        "==",
        "!=",
        "<=",
        ">=",
        "+=",
        "-=",
        "*=",
        "/=",
        "%=",
        "**",
        "<<",
        ">>",
        ">>>",
        "?.",
        "${",
    }
)
_JS_SAFE_NL_BEFORE = frozenset(
    {")", "]", ",", ".", "?", ":", "&&", "||", "??", "else", "catch", "finally"}
)
_JS_BLOCK_PAREN_KEYWORDS = frozenset({"if", "while", "for", "with", "switch", "catch"})
_JS_STMT_START_PREV = frozenset({"", ";", "{", "}", "export", "default"})
_JS_MULTI_OPS = (
    "===",
    "!==",
    ">>>",
    "&&=",
    "||=",
    "??=",
    "**=",
    "...",
    "==",
    "!=",
    "<=",
    ">=",
    "&&",
    "||",
    "??",
    "=>",
    "++",
    "--",
    "+=",
    "-=",
    "*=",
    "/=",
    "%=",
    "<<",
    ">>",
    "**",
    "?.",
)

_INLINE_STYLE_ATTR_RE = re.compile(r'(\sstyle=")([^"]*)(")', re.IGNORECASE)
_HTML_TAG_DETECT_RE = re.compile(r"</?[a-z][a-z0-9-]*[\s>/]", re.IGNORECASE)
_HTML_TPL_INTERTAG_NL_RE = re.compile(r"(<[^>]+>)\n(<(/?[a-zA-Z][a-zA-Z0-9-]*))")
_HTML_TPL_INLINE_TAGS = frozenset(
    {
        "span",
        "a",
        "strong",
        "em",
        "b",
        "i",
        "code",
        "kbd",
        "small",
        "sub",
        "sup",
        "label",
        "button",
        "input",
        "select",
        "textarea",
        "svg",
        "img",
        "abbr",
        "mark",
    }
)
_HTML_TPL_BLOCK_TAG_SET = frozenset(
    {
        "html",
        "head",
        "meta",
        "title",
        "style",
        "body",
        "div",
        "aside",
        "main",
        "header",
        "footer",
        "section",
        "nav",
        "article",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "p",
        "ul",
        "ol",
        "li",
        "table",
        "thead",
        "tbody",
        "tr",
        "td",
        "th",
        "form",
        "fieldset",
        "legend",
        "option",
        "optgroup",
        "details",
        "summary",
        "script",
        "hr",
        "br",
    }
)
_HTML_LAST_TAG_RE = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9-]*)[^>]*>$")
_HTML_FIRST_TAG_RE = re.compile(r"^<(/?)([a-zA-Z][a-zA-Z0-9-]*)\b")


def _minify_inline_style_attrs(text: str) -> str:
    """Safely trim redundant spaces and trailing `;` inside HTML `style=\"...\"` attributes."""
    if 'style="' not in text and 'STYLE="' not in text:
        return text

    def _clean(match: re.Match[str]) -> str:
        val = match.group(2)
        low = val.lower()
        if "calc(" in low or "url(" in low or "'" in val:
            return match.group(0)
        cleaned = re.sub(r"\s*;\s*", ";", val.strip())
        cleaned = re.sub(r"\s*:\s*", ":", cleaned)
        cleaned = cleaned.rstrip(";")
        return match.group(1) + cleaned + match.group(3)

    return _INLINE_STYLE_ATTR_RE.sub(_clean, text)


def _collapse_tpl_intertag_nl(match: re.Match[str]) -> str:
    left = match.group(1)
    right_raw = match.group(2)
    mr = re.match(r"<(/?)([a-zA-Z][a-zA-Z0-9-]*)", right_raw)
    ml = re.match(r"<(/?)([a-zA-Z][a-zA-Z0-9-]*)", left)
    if not ml or not mr:
        return match.group(0)
    is_left_close = ml.group(1) == "/"
    left_name = ml.group(2).lower()
    is_right_close = mr.group(1) == "/"
    right_name = mr.group(2).lower()
    if (
        left_name in _HTML_TPL_INLINE_TAGS
        and right_name in _HTML_TPL_INLINE_TAGS
        and not is_right_close
        and (is_left_close or left_name in ("input", "img"))
    ):
        return left + " " + right_raw
    return left + right_raw


def _trim_html_template_body(body: str) -> str:
    """Safely collapse inter-tag whitespace/newlines and inline style spaces inside HTML template fragments.

    Never modifies fragments containing `<pre>`, `<textarea>`, `<code>`, or `white-space:pre`.
    """
    if "<" not in body and ">" not in body:
        return body
    low = body.lower()
    if "<pre" in low or "<textarea" in low or "<code" in low or "white-space:pre" in low or "white-space: pre" in low:
        return body
    if not _HTML_TAG_DETECT_RE.search(body):
        return body
    return _trim_html_template_chunks([body])[0]


def _trim_html_template_chunks(chunks: list[str]) -> list[str]:
    """Safely collapse whitespace across all static chunks of one HTML template literal."""
    if not chunks:
        return chunks
    joined = "".join(chunks)
    if "<" not in joined or ">" not in joined:
        return chunks
    low = joined.lower()
    if "<pre" in low or "<textarea" in low or "<code" in low or "white-space:pre" in low or "white-space: pre" in low:
        return chunks
    if not _HTML_TAG_DETECT_RE.search(joined):
        return chunks
    if "</" not in low and not low.lstrip().startswith("<"):
        return chunks

    total = len(chunks)
    result: list[str] = []
    for idx, raw in enumerate(chunks):
        s = _minify_inline_style_attrs(raw)
        s = re.sub(r"[ \t]*\r?\n[ \t]*", "\n", s)

        # Collapse `>\n<` while keeping a single space between adjacent inline tags
        prev_s = None
        while prev_s != s:
            prev_s = s
            s = _HTML_TPL_INTERTAG_NL_RE.sub(_collapse_tpl_intertag_nl, s)

        # Collapse `>\n` (after block or opening tags) and `\n<` (before block or closing tags)
        def _after_tag_nl(m: re.Match[str]) -> str:
            tag_text = m.group(1)
            ml = re.match(r"<(/?)([a-zA-Z][a-zA-Z0-9-]*)", tag_text)
            if ml:
                is_close = ml.group(1) == "/"
                tname = ml.group(2).lower()
                if tname in _HTML_TPL_BLOCK_TAG_SET or not is_close:
                    return tag_text
            return tag_text + " "

        def _before_tag_nl(m: re.Match[str]) -> str:
            tag_start = m.group(1)
            mr = re.match(r"<(/?)([a-zA-Z][a-zA-Z0-9-]*)", tag_start)
            if mr:
                is_close = mr.group(1) == "/"
                tname = mr.group(2).lower()
                if tname in _HTML_TPL_BLOCK_TAG_SET or is_close:
                    return tag_start
            return " " + tag_start

        s = re.sub(r"(<[^>]+>)\n", _after_tag_nl, s)
        s = re.sub(r"\n(<(/?[a-zA-Z][a-zA-Z0-9-]*))", _before_tag_nl, s)

        # Pure-newline/whitespace chunk between two `${...}` interpolations
        if s == "\n":
            prev_end_block = False
            next_start_block = False
            if idx > 0:
                ml = _HTML_LAST_TAG_RE.search(chunks[idx - 1].rstrip())
                if ml and ml.group(2).lower() in _HTML_TPL_BLOCK_TAG_SET:
                    prev_end_block = True
            if idx + 1 < total:
                mr = _HTML_FIRST_TAG_RE.match(chunks[idx + 1].lstrip())
                if mr and mr.group(2).lower() in _HTML_TPL_BLOCK_TAG_SET:
                    next_start_block = True
            s = "" if (prev_end_block or next_start_block) else " "
        else:
            s = s.replace("\n", " ")

        s = re.sub(r" {2,}", " ", s)
        if idx == 0:
            s = re.sub(r"^ +(?=<)", "", s)
        if idx == total - 1:
            s = re.sub(r"(?<=>) +$", "", s)
        result.append(s)

    return result


def minify_js_safe(js: str) -> str:
    """Safely strip JS comments, blank lines, and redundant whitespace without breaking syntax.

    Lexically aware of:
    - Single-quoted and double-quoted string literals (`'...'`, `"..."`)
    - Template literals with arbitrarily nested `${ ... }` expressions (whole-template HTML trimming)
    - Regex literals (`/pattern/flags`, including `[...]` character classes and escapes) vs division `/`
    - ECMAScript §11.9.1 ASI boundaries:
      * Always drops `\\n` before `}` (closing brace is an unconditional ASI boundary)
      * Drops `\\n` after operators/delimiters where ASI is impossible
      * Drops `\\n` before `)`, `]`, `,`, `.`, `?`, `:`, `&&`, `||`, `??`, `else`, `catch`, `finally`
        when `last_tok` is NOT a restricted-production token (`return`, `throw`, `break`, `continue`,
        `yield`, `await`, `++`, `--`)
      * Drops `\\n` after closing `}` of statement blocks (`if/for/while/switch/try/catch/finally/function`)
      * Drops redundant `;` immediately before `}` when not an empty-statement body
    """
    n = len(js)
    i = 0
    root_out: list[str] = []
    tpl_frames: list[dict[str, Any]] = []

    paren_is_control: list[bool] = []
    paren_is_block_hdr: list[bool] = []
    brace_is_block: list[bool] = []

    can_start_regex = True
    last_ident = ""
    last_non_ws_char = ""
    last_tok = ""
    prev_tok = ""
    last_rparen_was_control = False
    last_rparen_was_block_hdr = False
    prev_was_control_rparen = False
    last_closed_brace_was_block = False
    func_decl_pending = False
    async_stmt_start = False
    pending_space = False
    pending_nl = False

    def cur_out() -> list[str]:
        return tpl_frames[-1]["expr_buf"] if tpl_frames else root_out

    def flush_sep(next_tok: str) -> None:
        nonlocal pending_space, pending_nl
        buf = cur_out()
        if pending_nl:
            drop_nl = (
                next_tok == "}"
                or last_tok in _JS_SAFE_NL_AFTER
                or (next_tok in _JS_SAFE_NL_BEFORE and last_tok not in _JS_RESTRICTED_PREV)
                or (last_tok == "}" and last_closed_brace_was_block)
            )
            if drop_nl:
                if _js_needs_space(last_tok, next_tok):
                    buf.append(" ")
            elif buf and buf[-1] != "\n":
                buf.append("\n")
        elif pending_space:
            if _js_needs_space(last_tok, next_tok):
                buf.append(" ")
        pending_space = False
        pending_nl = False

    def advance_tok(tok: str) -> None:
        nonlocal prev_tok, last_tok, prev_was_control_rparen, last_rparen_was_control
        nonlocal last_rparen_was_block_hdr, last_closed_brace_was_block
        prev_tok = last_tok
        prev_was_control_rparen = last_rparen_was_control
        last_tok = tok
        if tok != ")":
            last_rparen_was_control = False
            last_rparen_was_block_hdr = False
        if tok != "}":
            last_closed_brace_was_block = False

    def scan_template_body(pos: int) -> int:
        """Scan static template body until closing `` ` `` or `${` interpolation."""
        nonlocal can_start_regex, last_ident, last_non_ws_char
        nonlocal pending_space, pending_nl, func_decl_pending, async_stmt_start
        start = pos
        while pos < n:
            c = js[pos]
            if c == "\\" and pos + 1 < n:
                pos += 2
                continue
            if c == "`":
                frame = tpl_frames.pop()
                frame["chunks"].append(js[start:pos])
                cleaned = _trim_html_template_chunks(frame["chunks"])
                pieces = ["`", cleaned[0]]
                for expr_txt, chunk_txt in zip(frame["exprs"], cleaned[1:]):
                    pieces.append("${")
                    pieces.append(expr_txt)
                    pieces.append("}")
                    pieces.append(chunk_txt)
                pieces.append("`")
                cur_out().append("".join(pieces))
                pos += 1
                can_start_regex = False
                last_ident = ""
                last_non_ws_char = "`"
                advance_tok("`")
                func_decl_pending = False
                async_stmt_start = False
                pending_space = False
                pending_nl = False
                return pos
            if c == "$" and pos + 1 < n and js[pos + 1] == "{":
                frame = tpl_frames[-1]
                frame["chunks"].append(js[start:pos])
                frame["brace_depth"] = 0
                frame["expr_buf"] = []
                pos += 2
                can_start_regex = True
                last_ident = ""
                last_non_ws_char = "{"
                advance_tok("${")
                func_decl_pending = False
                async_stmt_start = False
                pending_space = False
                pending_nl = False
                return pos
            pos += 1
        frame = tpl_frames.pop()
        frame["chunks"].append(js[start:pos])
        cur_out().append("`" + "".join(frame["chunks"]))
        return pos

    while i < n:
        ch = js[i]

        if ch == "\r":
            i += 1
            if i < n and js[i] == "\n":
                i += 1
            pending_nl = True
            continue
        if ch == "\n":
            i += 1
            pending_nl = True
            continue

        if ch in (" ", "\t"):
            i += 1
            pending_space = True
            continue

        # Line comment `// ...`
        if ch == "/" and i + 1 < n and js[i + 1] == "/":
            i += 2
            while i < n and js[i] not in ("\r", "\n"):
                i += 1
            continue

        # Block comment `/* ... */`
        if ch == "/" and i + 1 < n and js[i + 1] == "*":
            end = js.find("*/", i + 2)
            if end == -1:
                break
            if "\n" in js[i + 2 : end] or "\r" in js[i + 2 : end]:
                pending_nl = True
            else:
                pending_space = True
            i = end + 2
            continue

        # String literal `'...'` or `"..."`
        if ch in ('"', "'"):
            quote = ch
            start = i
            i += 1
            while i < n:
                c = js[i]
                if c == "\\" and i + 1 < n:
                    i += 2
                    continue
                if c == quote:
                    i += 1
                    break
                i += 1
            tok = js[start:i]
            flush_sep(tok)
            cur_out().append(tok)
            can_start_regex = False
            last_ident = ""
            last_non_ws_char = quote
            advance_tok(tok)
            func_decl_pending = False
            async_stmt_start = False
            continue

        # Template literal `` `...` ``
        if ch == "`":
            flush_sep("`")
            tpl_frames.append({"brace_depth": 0, "chunks": [], "exprs": [], "expr_buf": []})
            i = scan_template_body(i + 1)
            continue

        # Regex literal `/pattern/flags` vs division `/`
        if ch == "/" and can_start_regex:
            start = i
            i += 1
            in_class = False
            while i < n:
                c = js[i]
                if c == "\\" and i + 1 < n:
                    i += 2
                    continue
                if c == "[":
                    in_class = True
                    i += 1
                    continue
                if c == "]":
                    in_class = False
                    i += 1
                    continue
                if c == "/" and not in_class:
                    i += 1
                    while i < n and js[i].isalpha():
                        i += 1
                    break
                if c in ("\r", "\n"):
                    break
                i += 1
            tok = js[start:i]
            flush_sep(tok)
            cur_out().append(tok)
            can_start_regex = False
            last_ident = ""
            last_non_ws_char = "/"
            advance_tok(tok)
            func_decl_pending = False
            async_stmt_start = False
            continue

        # Closing brace `}`: check if it closes a template `${ ... }` expression
        if ch == "}":
            if tpl_frames:
                if tpl_frames[-1]["brace_depth"] == 0:
                    frame = tpl_frames[-1]
                    frame["exprs"].append("".join(frame["expr_buf"]))
                    frame["expr_buf"] = []
                    pending_space = False
                    pending_nl = False
                    i = scan_template_body(i + 1)
                    continue
                else:
                    tpl_frames[-1]["brace_depth"] -= 1
            buf = cur_out()
            if (
                last_tok == ";"
                and buf
                and buf[-1] == ";"
                and not prev_was_control_rparen
                and prev_tok not in ("else", "do", ":", ";", "{")
            ):
                buf.pop()
                last_tok = prev_tok
            flush_sep("}")
            buf.append("}")
            i += 1
            was_block = brace_is_block.pop() if brace_is_block else False
            can_start_regex = True
            last_ident = ""
            last_non_ws_char = "}"
            advance_tok("}")
            last_closed_brace_was_block = was_block
            func_decl_pending = False
            async_stmt_start = False
            continue

        if ch == "{":
            if tpl_frames:
                tpl_frames[-1]["brace_depth"] += 1
            is_blk = (
                last_tok in ("else", "try", "finally", "do")
                or (last_tok == ")" and last_rparen_was_block_hdr)
            )
            brace_is_block.append(is_blk)
            flush_sep("{")
            cur_out().append("{")
            i += 1
            can_start_regex = True
            last_ident = ""
            last_non_ws_char = "{"
            advance_tok("{")
            func_decl_pending = False
            async_stmt_start = False
            continue

        if ch == "(":
            is_ctrl = last_ident in _JS_CONTROL_PAREN_KEYWORDS
            is_blk_hdr = (last_ident in _JS_BLOCK_PAREN_KEYWORDS) or func_decl_pending
            paren_is_control.append(is_ctrl)
            paren_is_block_hdr.append(is_blk_hdr)
            flush_sep("(")
            cur_out().append("(")
            i += 1
            can_start_regex = True
            last_ident = ""
            last_non_ws_char = "("
            advance_tok("(")
            func_decl_pending = False
            async_stmt_start = False
            continue

        if ch == ")":
            was_ctrl = paren_is_control.pop() if paren_is_control else False
            was_blk_hdr = paren_is_block_hdr.pop() if paren_is_block_hdr else False
            flush_sep(")")
            cur_out().append(")")
            i += 1
            can_start_regex = was_ctrl
            last_ident = ""
            last_non_ws_char = ")"
            advance_tok(")")
            last_rparen_was_control = was_ctrl
            last_rparen_was_block_hdr = was_blk_hdr
            func_decl_pending = False
            async_stmt_start = False
            continue

        if _is_js_ident_start(ch):
            start = i
            i += 1
            while i < n and _is_js_ident_part(js[i]):
                i += 1
            word = js[start:i]
            prev_before_word = last_tok
            was_prop = last_non_ws_char == "."
            flush_sep(word)
            cur_out().append(word)
            if not was_prop and word in _JS_REGEX_PREV_KEYWORDS:
                can_start_regex = True
            else:
                can_start_regex = False
            last_ident = word if not was_prop else ""
            last_non_ws_char = word[-1]
            advance_tok(word)
            if not was_prop and word == "async":
                async_stmt_start = prev_before_word in _JS_STMT_START_PREV
                func_decl_pending = False
            elif not was_prop and word == "function":
                func_decl_pending = (prev_before_word in _JS_STMT_START_PREV) or async_stmt_start
                async_stmt_start = False
            elif func_decl_pending and not was_prop:
                # Identifier naming a function declaration: `function foo(...)`
                async_stmt_start = False
            else:
                func_decl_pending = False
                async_stmt_start = False
            continue

        if ch.isdigit():
            start = i
            i += 1
            while i < n and (js[i].isalnum() or js[i] in (".", "_")):
                i += 1
            num = js[start:i]
            flush_sep(num)
            cur_out().append(num)
            can_start_regex = False
            last_ident = ""
            last_non_ws_char = "0"
            advance_tok(num)
            func_decl_pending = False
            async_stmt_start = False
            continue

        matched_op = ""
        for op in _JS_MULTI_OPS:
            if js.startswith(op, i):
                matched_op = op
                break
        if matched_op:
            flush_sep(matched_op)
            cur_out().append(matched_op)
            i += len(matched_op)
            last_ident = ""
            last_non_ws_char = matched_op[-1]
            advance_tok(matched_op)
            if matched_op not in ("++", "--"):
                can_start_regex = matched_op != "?."
            func_decl_pending = False
            async_stmt_start = False
            continue

        flush_sep(ch)
        cur_out().append(ch)
        i += 1
        last_ident = ""
        last_non_ws_char = ch
        if ch != "*":
            func_decl_pending = False
        async_stmt_start = False
        advance_tok(ch)
        can_start_regex = ch not in ("]", ".")

    return "".join(root_out).strip()


_JS_BUILTIN_ALIAS_SPECS: tuple[tuple[str, str, str, str], ...] = (
    ("document", "getElementById", "_g", "_g=s=>document.getElementById(s)"),
    ("document", "querySelectorAll", "_qa", "_qa=s=>document.querySelectorAll(s)"),
    ("document", "querySelector", "_q", "_q=s=>document.querySelector(s)"),
    ("document", "createElement", "_ce", "_ce=s=>document.createElement(s)"),
    ("Array", "isArray", "_ia", "_ia=Array.isArray"),
    ("Object", "keys", "_ok", "_ok=Object.keys"),
    ("Object", "values", "_ov", "_ov=Object.values"),
    ("Object", "entries", "_oe", "_oe=Object.entries"),
    ("Array", "from", "_af", "_af=Array.from"),
    ("JSON", "stringify", "_js", "_js=JSON.stringify"),
    ("JSON", "parse", "_jp", "_jp=JSON.parse"),
    ("Math", "max", "_mx", "_mx=Math.max"),
    ("Math", "min", "_mn", "_mn=Math.min"),
    ("Math", "round", "_mr", "_mr=Math.round"),
    ("Math", "floor", "_mf", "_mf=Math.floor"),
    ("Math", "ceil", "_mc", "_mc=Math.ceil"),
    ("Math", "abs", "_ma", "_ma=Math.abs"),
)

_JS_GLOBAL_FN_ALIAS_SPECS: tuple[tuple[str, str, str], ...] = (
    ("String", "_S", "_S=String"),
    ("Number", "_N", "_N=Number"),
    ("Boolean", "_B", "_B=Boolean"),
    ("parseInt", "_pi", "_pi=parseInt"),
    ("parseFloat", "_pf", "_pf=parseFloat"),
    ("isNaN", "_in", "_in=isNaN"),
    ("encodeURIComponent", "_eu", "_eu=encodeURIComponent"),
)


def alias_js_builtins_in_iife(js: str) -> str:
    """Safely alias high-frequency immutable global built-in calls inside a bundled IIFE.

    Lexically tokenizes JS so strings, template literals, regexes, and property chains
    (`.document.getElementById`) are never touched. Verifies zero identifier collisions
    and zero local shadowing of global constructors/namespaces before applying.
    """
    prefix = "(function(){"
    if not (js.startswith(prefix) and js.endswith("})();")):
        return js

    # Quick safety guard against local shadowing or alias identifier collision
    for global_name in ("document", "Array", "Object", "JSON", "Math", "String", "Number", "Boolean", "parseInt", "parseFloat", "isNaN", "encodeURIComponent"):
        if re.search(rf"\b(?:const|let|var|function|class)\s+{global_name}\b", js):
            return js

    alias_lookup: dict[tuple[str, str], tuple[str, str]] = {}
    for obj, meth, alias, decl in _JS_BUILTIN_ALIAS_SPECS:
        if re.search(rf"\b{re.escape(alias)}\b", js):
            continue
        alias_lookup[(obj, meth)] = (alias, decl)

    fn_alias_lookup: dict[str, tuple[str, str]] = {}
    for fn_name, alias, decl in _JS_GLOBAL_FN_ALIAS_SPECS:
        if re.search(rf"\b{re.escape(alias)}\b", js):
            continue
        fn_alias_lookup[fn_name] = (alias, decl)

    if not alias_lookup and not fn_alias_lookup:
        return js

    # Tokenize the body inside `(function(){ ... })();` preserving exact strings/templates/regexes
    body = js[len(prefix) : -5]
    tokens: list[tuple[str, str]] = []
    n = len(body)
    i = 0
    tpl_brace_stack: list[int] = []
    paren_is_control: list[bool] = []
    can_start_regex = True
    last_ident = ""
    last_non_ws = ""

    def scan_tpl_raw(pos: int) -> int:
        nonlocal can_start_regex, last_ident, last_non_ws
        start = pos
        while pos < n:
            c = body[pos]
            if c == "\\" and pos + 1 < n:
                pos += 2
                continue
            if c == "`":
                tokens.append(("raw", body[start : pos + 1]))
                can_start_regex = False
                last_ident = ""
                last_non_ws = "`"
                return pos + 1
            if c == "$" and pos + 1 < n and body[pos + 1] == "{":
                tokens.append(("raw", body[start : pos + 2]))
                tpl_brace_stack.append(0)
                can_start_regex = True
                last_ident = ""
                last_non_ws = "{"
                return pos + 2
            pos += 1
        tokens.append(("raw", body[start:pos]))
        return pos

    while i < n:
        ch = body[i]
        if ch in ('"', "'"):
            q = ch
            start = i
            i += 1
            while i < n:
                if body[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if body[i] == q:
                    i += 1
                    break
                i += 1
            tokens.append(("raw", body[start:i]))
            can_start_regex = False
            last_ident = ""
            last_non_ws = q
            continue
        if ch == "`":
            tokens.append(("raw", "`"))
            i = scan_tpl_raw(i + 1)
            continue
        if ch == "/" and can_start_regex:
            start = i
            i += 1
            in_class = False
            while i < n:
                c = body[i]
                if c == "\\" and i + 1 < n:
                    i += 2
                    continue
                if c == "[":
                    in_class = True
                    i += 1
                    continue
                if c == "]":
                    in_class = False
                    i += 1
                    continue
                if c == "/" and not in_class:
                    i += 1
                    while i < n and body[i].isalpha():
                        i += 1
                    break
                if c in ("\r", "\n"):
                    break
                i += 1
            tokens.append(("raw", body[start:i]))
            can_start_regex = False
            last_ident = ""
            last_non_ws = "/"
            continue
        if ch == "}":
            if tpl_brace_stack:
                if tpl_brace_stack[-1] == 0:
                    tpl_brace_stack.pop()
                    tokens.append(("raw", "}"))
                    i = scan_tpl_raw(i + 1)
                    continue
                else:
                    tpl_brace_stack[-1] -= 1
            tokens.append(("punct", "}"))
            i += 1
            can_start_regex = True
            last_ident = ""
            last_non_ws = "}"
            continue
        if ch == "{":
            if tpl_brace_stack:
                tpl_brace_stack[-1] += 1
            tokens.append(("punct", "{"))
            i += 1
            can_start_regex = True
            last_ident = ""
            last_non_ws = "{"
            continue
        if ch == "(":
            paren_is_control.append(last_ident in _JS_CONTROL_PAREN_KEYWORDS)
            tokens.append(("punct", "("))
            i += 1
            can_start_regex = True
            last_ident = ""
            last_non_ws = "("
            continue
        if ch == ")":
            was_ctrl = paren_is_control.pop() if paren_is_control else False
            tokens.append(("punct", ")"))
            i += 1
            can_start_regex = was_ctrl
            last_ident = ""
            last_non_ws = ")"
            continue
        if ch in (" ", "\t", "\r", "\n"):
            tokens.append(("ws", ch))
            i += 1
            continue
        if _is_js_ident_start(ch):
            start = i
            i += 1
            while i < n and _is_js_ident_part(body[i]):
                i += 1
            word = body[start:i]
            tokens.append(("ident", word))
            can_start_regex = last_non_ws != "." and word in _JS_REGEX_PREV_KEYWORDS
            last_ident = word if last_non_ws != "." else ""
            last_non_ws = word[-1]
            continue
        if ch.isdigit():
            start = i
            i += 1
            while i < n and (body[i].isalnum() or body[i] in (".", "_")):
                i += 1
            tokens.append(("raw", body[start:i]))
            can_start_regex = False
            last_ident = ""
            last_non_ws = "0"
            continue
        if body.startswith("?.", i):
            tokens.append(("punct", "?."))
            i += 2
            last_ident = ""
            last_non_ws = "."
            can_start_regex = False
            continue
        tokens.append(("punct", ch))
        i += 1
        last_ident = ""
        last_non_ws = ch
        can_start_regex = ch not in ("]", ".")

    # Count eligible call-site occurrences for each candidate alias
    counts: dict[tuple[str, str], int] = {}
    fn_counts: dict[str, int] = {}
    # Also discover safe top-level hoisted IIFE `function name(` declarations
    all_idents: set[str] = set()
    ident_total: dict[str, int] = {}
    top_fn_decls: dict[str, int] = {}
    bare_call_counts: dict[str, int] = {}
    typeof_counts: dict[str, int] = {}
    _fn_disallowed_prev = frozenset({".", "?.", "new", "function", "class", "const", "let", "var", "get", "set"})
    tlen = len(tokens)
    prev_non_ws_tok = ""
    brace_depth = 0
    for idx in range(tlen):
        tk, tv = tokens[idx]
        if tk == "ws":
            continue
        if tk == "punct":
            if tv == "{":
                brace_depth += 1
            elif tv == "}":
                brace_depth = max(0, brace_depth - 1)
        if tk == "ident":
            all_idents.add(tv)
            ident_total[tv] = ident_total.get(tv, 0) + 1
            nxt_non_ws = ""
            j = idx + 1
            while j < tlen and tokens[j][0] == "ws":
                j += 1
            if j < tlen:
                nxt_non_ws = tokens[j][1]
            if (
                brace_depth == 0
                and prev_non_ws_tok == "function"
                and nxt_non_ws == "("
                and len(tv) >= 8
                and tv[0].islower()
            ):
                top_fn_decls[tv] = top_fn_decls.get(tv, 0) + 1
            elif prev_non_ws_tok == "typeof":
                typeof_counts[tv] = typeof_counts.get(tv, 0) + 1
            elif prev_non_ws_tok not in _fn_disallowed_prev and idx + 1 < tlen and tokens[idx + 1] == ("punct", "("):
                bare_call_counts[tv] = bare_call_counts.get(tv, 0) + 1
        if (
            tk == "ident"
            and prev_non_ws_tok not in (".", "?.")
            and idx + 3 < tlen
            and tokens[idx + 1] == ("punct", ".")
            and tokens[idx + 2][0] == "ident"
            and tokens[idx + 3] == ("punct", "(")
        ):
            key = (tv, tokens[idx + 2][1])
            if key in alias_lookup:
                counts[key] = counts.get(key, 0) + 1
        elif (
            tk == "ident"
            and tv in fn_alias_lookup
            and prev_non_ws_tok not in _fn_disallowed_prev
            and idx + 1 < tlen
            and tokens[idx + 1] == ("punct", "(")
        ):
            fn_counts[tv] = fn_counts.get(tv, 0) + 1
        prev_non_ws_tok = tv

    # Keep only aliases that yield a net byte reduction
    active: dict[tuple[str, str], str] = {}
    active_fn: dict[str, str] = {}
    decls: list[str] = []
    for obj, meth, alias, decl in _JS_BUILTIN_ALIAS_SPECS:
        key = (obj, meth)
        cnt = counts.get(key, 0)
        if cnt <= 0 or key not in alias_lookup:
            continue
        saved = (len(obj) + 1 + len(meth) - len(alias)) * cnt - (len(decl) + 1)
        if saved > 16:
            active[key] = alias
            decls.append(decl)

    for fn_name, alias, decl in _JS_GLOBAL_FN_ALIAS_SPECS:
        cnt = fn_counts.get(fn_name, 0)
        if cnt <= 0 or fn_name not in fn_alias_lookup:
            continue
        saved = (len(fn_name) - len(alias)) * cnt - (len(decl) + 1)
        if saved > 16:
            active_fn[fn_name] = alias
            decls.append(decl)

    # Airtight hoisted top-level IIFE function aliases:
    # Only alias functions whose ENTIRE identifier count equals 1 (decl) + bare_calls + typeof checks,
    # proving zero shadowing, zero reassignment, zero property/parameter collisions anywhere in the IIFE.
    hoisted_candidates: list[tuple[int, str]] = []
    for fname, dcnt in top_fn_decls.items():
        if dcnt != 1 or fname in active_fn or fname in fn_alias_lookup:
            continue
        calls = bare_call_counts.get(fname, 0)
        tcnt = typeof_counts.get(fname, 0)
        if calls >= 5 and ident_total.get(fname, 0) == 1 + calls + tcnt:
            est = (len(fname) - 3) * calls - (len(fname) + 5)
            if est > 48:
                hoisted_candidates.append((est, fname))
    hoisted_candidates.sort(reverse=True)
    used_aliases = set(all_idents) | set(active.values()) | set(active_fn.values())
    al_idx = 0
    for _est, fname in hoisted_candidates:
        while True:
            cand_alias = f"_f{al_idx}"
            al_idx += 1
            if cand_alias not in used_aliases:
                break
        decl_str = f"{cand_alias}={fname}"
        saved = (len(fname) - len(cand_alias)) * bare_call_counts[fname] - (len(decl_str) + 1)
        if saved > 32:
            used_aliases.add(cand_alias)
            active_fn[fname] = cand_alias
            decls.append(decl_str)

    if not active and not active_fn:
        return js

    # Rewrite matched call sites in a single pass
    out_parts: list[str] = []
    idx = 0
    prev_non_ws_tok = ""
    while idx < tlen:
        tk, tv = tokens[idx]
        if (
            tk == "ident"
            and prev_non_ws_tok not in (".", "?.")
            and idx + 3 < tlen
            and tokens[idx + 1] == ("punct", ".")
            and tokens[idx + 2][0] == "ident"
            and tokens[idx + 3] == ("punct", "(")
        ):
            key = (tv, tokens[idx + 2][1])
            if key in active:
                alias = active[key]
                out_parts.append(alias)
                out_parts.append("(")
                prev_non_ws_tok = "("
                idx += 4
                continue
        if (
            tk == "ident"
            and tv in active_fn
            and prev_non_ws_tok not in _fn_disallowed_prev
            and idx + 1 < tlen
            and tokens[idx + 1] == ("punct", "(")
        ):
            out_parts.append(active_fn[tv])
            out_parts.append("(")
            prev_non_ws_tok = "("
            idx += 2
            continue
        out_parts.append(tv)
        if tk != "ws":
            prev_non_ws_tok = tv
        idx += 1

    header = "const " + ",".join(decls) + ";"
    return prefix + header + "".join(out_parts) + "})();"


_WF_POS_TABLE = ("n", "adj", "v", "adv", "prep", "conj", "num")
_WF_POS_TO_CODE = {pos: str(idx) for idx, pos in enumerate(_WF_POS_TABLE)}
_WF_LCP_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
_WF_CLUSTERS_RE = re.compile(
    r"(const\s+WORD_FAMILY_CLUSTERS\s*=\s*`)([\s\S]*?)(`\.trim\(\)\.split\('\\n'\);)"
)
_WF_LCP_ENTRY_RE = re.compile(r"^([0-9A-Z])([a-z-]*)([0-6])([\s\S]+)$")


def _lcp_len(a: str, b: str) -> int:
    limit = min(len(a), len(b))
    i = 0
    while i < limit and a[i] == b[i]:
        i += 1
    return i


def decode_word_family_clusters_lcp(encoded_block: str) -> list[list[tuple[str, str, str]]]:
    """Decode LCP prefix-diff + 1-char digit POS encoded WORD_FAMILY_CLUSTERS back to (w, pos, cn) rows."""
    clusters: list[list[tuple[str, str, str]]] = []
    prev_first = ""
    for line in encoded_block.split("\n"):
        if not line:
            continue
        entries: list[tuple[str, str, str]] = []
        prev_w = ""
        for idx, part in enumerate(line.split("|")):
            m = _WF_LCP_ENTRY_RE.match(part)
            if not m:
                raise ValueError(f"Malformed LCP word-family entry: {part!r}")
            prefix_len = int(m.group(1), 36)
            ref = prev_first if idx == 0 else prev_w
            if prefix_len > len(ref):
                raise ValueError(f"LCP prefix length {prefix_len} exceeds reference {ref!r}")
            w = ref[:prefix_len] + m.group(2)
            pos = _WF_POS_TABLE[int(m.group(3))]
            cn = m.group(4)
            if idx == 0:
                prev_first = w
            prev_w = w
            entries.append((w, pos, cn))
        clusters.append(entries)
    return clusters


def encode_word_family_clusters_js(js_text: str) -> str:
    """Losslessly encode WORD_FAMILY_CLUSTERS in JS source using LCP prefix-diff + 1-char digit POS.

    Performs a mandatory Python reverse-decode equivalence check against the original clusters;
    raises ValueError on any mismatch so lossy encoding can never ship.
    """
    m = _WF_CLUSTERS_RE.search(js_text)
    if not m:
        return js_text

    raw_block = m.group(2).strip()
    orig_clusters: list[list[tuple[str, str, str]]] = []
    enc_lines: list[str] = []
    prev_first = ""

    for line in raw_block.split("\n"):
        line = line.strip()
        if not line:
            continue
        entries: list[tuple[str, str, str]] = []
        enc_parts: list[str] = []
        prev_w = ""
        for idx, part in enumerate(line.split("|")):
            seg = part.split(":")
            if len(seg) < 3:
                raise ValueError(f"Invalid WORD_FAMILY_CLUSTERS entry: {part!r}")
            w = seg[0].strip().lower()
            pos = seg[1].strip()
            cn = ":".join(seg[2:]).strip()
            if not re.fullmatch(r"[a-z-]+", w):
                raise ValueError(f"Unsupported word characters for LCP codec: {w!r}")
            if pos not in _WF_POS_TO_CODE:
                raise ValueError(f"Unknown POS {pos!r} in WORD_FAMILY_CLUSTERS for {w!r}")
            if any(bad in cn for bad in ("`", "${", "|", "\n", "\r")):
                raise ValueError(f"Unsupported template char in cn for {w!r}: {cn!r}")
            ref = prev_first if idx == 0 else prev_w
            lcp = _lcp_len(ref, w)
            if lcp >= len(_WF_LCP_ALPHABET):
                raise ValueError(f"LCP length {lcp} exceeds base-36 single-char limit for {w!r}")
            enc_parts.append(f"{_WF_LCP_ALPHABET[lcp]}{w[lcp:]}{_WF_POS_TO_CODE[pos]}{cn}")
            if idx == 0:
                prev_first = w
            prev_w = w
            entries.append((w, pos, cn))
        orig_clusters.append(entries)
        enc_lines.append("|".join(enc_parts))

    encoded_block = "\n".join(enc_lines)
    decoded_clusters = decode_word_family_clusters_lcp(encoded_block)
    if decoded_clusters != orig_clusters:
        raise ValueError(
            f"WORD_FAMILY_CLUSTERS LCP roundtrip verification failed "
            f"(orig={len(orig_clusters)} groups, decoded={len(decoded_clusters)} groups)"
        )
    orig_item_count = sum(len(c) for c in orig_clusters)
    dec_item_count = sum(len(c) for c in decoded_clusters)
    if orig_item_count != dec_item_count:
        raise ValueError(
            f"WORD_FAMILY_CLUSTERS item count mismatch: orig={orig_item_count}, decoded={dec_item_count}"
        )

    return js_text[: m.start()] + m.group(1) + encoded_block + "`.split('\\n');" + js_text[m.end() :]


_HTML_INLINE_TEXT_TAGS = frozenset(
    {
        "span",
        "a",
        "strong",
        "em",
        "b",
        "i",
        "code",
        "kbd",
        "small",
        "sub",
        "sup",
        "label",
        "button",
        "input",
        "select",
        "textarea",
        "svg",
        "img",
        "abbr",
        "mark",
    }
)
_HTML_BLOCK_TAGS = (
    "html|head|meta|title|style|body|div|aside|main|header|footer|section|nav|article|"
    "h[1-6]|p|ul|ol|li|table|thead|tbody|tr|td|th|form|fieldset|legend|option|optgroup|"
    "details|summary|script|hr|br"
)
_HTML_PROTECTED_RE = re.compile(
    r"(<(?:pre|textarea|script|style)\b[^>]*>[\s\S]*?</(?:pre|textarea|script|style)>)",
    re.IGNORECASE,
)
_HTML_TAG_NL_RE = re.compile(r"(<[^>]+>)\n(?=<(/?[a-zA-Z0-9!-]+))")
_HTML_OPEN_BLOCK_NL_RE = re.compile(rf"(<(?:{_HTML_BLOCK_TAGS})\b[^>]*>)\n", re.IGNORECASE)
_HTML_CLOSE_BLOCK_NL_RE = re.compile(rf"\n(</(?:{_HTML_BLOCK_TAGS})>)", re.IGNORECASE)


def minify_html_shell(template_html: str) -> str:
    """Safely strip HTML comments, indentation, and inter-block newlines from static template shell.

    Preserves `<pre>`, `<textarea>`, `<script>`, `<style>` verbatim and retains whitespace between
    adjacent inline elements (`</inline>\\n<inline>`) so rendered text spacing never changes.
    """
    parts = _HTML_PROTECTED_RE.split(template_html)
    out: list[str] = []

    def _collapse_tag_nl(match: re.Match[str]) -> str:
        left = match.group(1)
        right_raw = match.group(2)
        is_right_close = right_raw.startswith("/")
        right_name = right_raw[1:].lower() if is_right_close else right_raw.lower()
        ml = re.match(r"<(/?)([a-zA-Z0-9!-]+)", left)
        if not ml:
            return match.group(0)
        is_left_close = ml.group(1) == "/"
        left_name = ml.group(2).lower()
        if (
            left_name in _HTML_INLINE_TEXT_TAGS
            and right_name in _HTML_INLINE_TEXT_TAGS
            and not is_right_close
            and (is_left_close or left_name in ("input", "img"))
        ):
            return left + "\n"
        return left

    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out.append(part)
            continue
        cleaned = re.sub(r"<!--[\s\S]*?-->", "", part)
        cleaned = _minify_inline_style_attrs(cleaned)
        cleaned = "\n".join(line.strip() for line in cleaned.splitlines() if line.strip())
        cleaned = _HTML_TAG_NL_RE.sub(_collapse_tag_nl, cleaned)
        cleaned = _HTML_OPEN_BLOCK_NL_RE.sub(r"\1", cleaned)
        cleaned = _HTML_CLOSE_BLOCK_NL_RE.sub(r"\1", cleaned)
        out.append(cleaned)

    result = "".join(out)
    result = re.sub(r">\n+(<(?:script|style)\b)", r">\1", result, flags=re.IGNORECASE)
    result = re.sub(r"(</(?:script|style)>)\n+<", r"\1<", result, flags=re.IGNORECASE)
    return result.strip()


# =============================================================================
# Single-Source Prompts Spec (`prompts/prompts_spec.json`) & `--sync-prompts`
# =============================================================================


def load_prompt_spec(prompts_dir: Path | None = None) -> dict[str, Any] | None:
    """Load `prompts/prompts_spec.json` if present."""
    pdir = prompts_dir or PROMPTS_DIR
    spec_path = pdir / "prompts_spec.json"
    if not spec_path.is_file():
        return None
    return json.loads(spec_path.read_text(encoding="utf-8-sig"))


def build_compact_prompt_spec(spec: dict[str, Any] | None) -> dict[str, Any]:
    """Strip doc-only examples/prose so HTML receives only the lean runtime Prompt Studio spec."""
    if not isinstance(spec, dict):
        return {"version": "3.0", "base": {}, "templates": []}
    return {
        "version": spec.get("version", "3.0"),
        "base": spec.get("base", {}),
        "templates": spec.get("templates", []),
    }


def serialize_prompt_spec_json(spec: dict[str, Any] | None, compress_z85: bool = False) -> str:
    compact = build_compact_prompt_spec(spec)
    raw = json.dumps(compact, ensure_ascii=False, separators=(",", ":"))
    if compress_z85:
        wrapped = _wrap_json_z85(raw)
        if len(wrapped.encode("utf-8")) < len(raw.encode("utf-8")):
            return wrapped
    return _escape_script_close(raw)


def _format_skeleton_pretty(skeleton_raw: str) -> str:
    try:
        parsed = json.loads(skeleton_raw)
        return json.dumps(parsed, ensure_ascii=False, indent=2)
    except Exception:
        return skeleton_raw


def _render_single_prompt_md(spec: dict[str, Any], tpl: dict[str, Any]) -> str:
    """Render one human-readable `prompts/<file>.md` from `prompts_spec.json`."""
    base = spec.get("base", {})
    doc_only = spec.get("docOnly", {})
    tid = tpl["id"]
    title = doc_only.get("docTitles", {}).get(tid) or f"# {tpl.get('icon', '')} {tpl.get('name', tid)}"
    intro = doc_only.get("docIntros", {}).get(tid) or tpl.get("summary", "")
    cli_hint = doc_only.get("cliHints", {}).get(
        tid, "python scripts/add_note.py --file incoming.json --profile personal --build"
    )
    fields = tpl.get("fields", {})
    scenarios = tpl.get("scenarios", [])
    pretty_skeleton = _format_skeleton_pretty(tpl.get("skeleton", "{}"))
    example_obj = doc_only.get("examples", {}).get(tid)

    lines: list[str] = [
        title,
        "",
        "> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  ",
        "> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  ",
        f"> **模块定位**：{intro}  ",
        "> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：",
        "> ```bash",
        f"> {cli_hint}",
        "> ```",
        "",
        "---",
        "",
        "## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）",
        "",
        f"- **（a）必填核心字段**：{'、'.join(f'`{x}`' for x in fields.get('required', []))}",
        f"- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：{'、'.join(f'`{x}`' for x in fields.get('autoFilled', []))}",
        f"- **（c）可选与考场字段**：{'、'.join(f'`{x}`' for x in fields.get('optional', []))}",
        f"- **（d）开放扩展字段**：{fields.get('extensible', '')}",
        f"- **（e）回答风格约束**：{base.get('answerStyle', '')}",
        "",
    ]

    if scenarios:
        lines.append("### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）")
        lines.append("")
        for sc in scenarios:
            lines.append(f"- **{sc['label']}**：{sc['extraRules']}")
        lines.append("")

    # Build complete copy-paste prompt block
    user_block_doc = tpl.get("userBlock", "").replace("{{INPUT}}", "").replace("{{ATTEMPT}}", "").strip()
    lines.extend(
        [
            "---",
            "",
            "## 📋 可直接复制的提示词（System / Task Prompt）",
            "",
            "````markdown",
            base.get("preamble", "").strip(),
            "",
            tpl.get("rules", "").strip(),
            "",
            "### 富文本与纯文本字段边界",
            f"- {base.get('richTextRule', '')}",
            f"- {base.get('autoFillRule', '')}",
            f"- {base.get('openFieldsRule', '')}",
            "",
            "### 标准 JSON 输出骨架",
            "```json",
            pretty_skeleton,
            "```",
            "",
            "---",
            user_block_doc,
            "````",
            "",
        ]
    )

    if example_obj is not None:
        lines.extend(
            [
                "---",
                "",
                "## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）",
                "",
                "```json",
                json.dumps(example_obj, ensure_ascii=False, indent=2),
                "```",
                "",
            ]
        )

    # Extra standalone third-party feedback snippet for Speaking
    if tid == "speaking" and isinstance(doc_only.get("speakingFeedbackSnippet"), dict):
        lines.extend(
            [
                "### 📥 第三方口语考官批改反馈（独立导入 JSON 示例）",
                "",
                "可将以下纯对象直接粘贴至口语考场或专项训练中的 **「📥 导入第三方口语批改反馈」** 弹窗，永久挂载为本题常驻参考提示卡：",
                "",
                "```json",
                json.dumps(doc_only["speakingFeedbackSnippet"], ensure_ascii=False, indent=2),
                "```",
                "",
            ]
        )

    return "\n".join(lines).rstrip() + "\n"


def _render_import_contract_md(spec: dict[str, Any]) -> str:
    """Render `prompts/IMPORT-CONTRACT.md` from `prompts_spec.json`."""
    base = spec.get("base", {})
    templates = spec.get("templates", [])
    tpl_count = len(templates)

    tpl_rows = "\n".join(
        f"| {t.get('icon', '')} `{t['id']}` | [{t['file']}]({t['file']}) | `{t['module']}` | {t.get('summary', '')} |"
        for t in templates
    )

    return (
        "# 📑 IELTS Folio V5 多模型导入契约（Import Contract）\n"
        "\n"
        f"> **单一真源提示**：本契约与全部 {tpl_count} 份提示词均由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成。\n"
        "> **目标**：让 ChatGPT、Gemini、Claude、DeepSeek 等任意大模型与人工笔记都能**零摩擦、低门槛、防重复**地导入 IELTS Folio（完整兼容 V3–V5，含四科随手技巧流与专题笔记卡）。\n"
        "\n"
        "---\n"
        "\n"
        f"## 1. {tpl_count} 套内置定制提示词总览\n"
        "\n"
        "| 模板 ID | 提示词文档 | 目标模块 | 核心能力 |\n"
        "| --- | --- | --- | --- |\n"
        f"{tpl_rows}\n"
        "\n"
        "---\n"
        "\n"
        "## 2. 支持的导入格式（网页端多格式容错导入器 + CLI）\n"
        "\n"
        "1. **标准 JSON（网页端 + `scripts/add_note.py`）**：\n"
        "   - 支持单个 note / knowledge / pack 对象、对象数组 `[...]`，或组合包裹 `{\"notes\": [...], \"knowledge\": [...], \"packs\": [...]}`。\n"
        "   - 自动剥离 Markdown 代码围栏（`` ```json ... ``` ``）；网页端额外容错尾逗号、中文弯引号与悬挂阅读锚点自动修复。\n"
        "2. **Markdown 表格（网页端）**：\n"
        "   - 直接粘贴任意 Markdown 表格，自动识别并转换为词汇包（`packs`）或核心归纳表（`KB-X-xx`）。\n"
        "3. **Markdown 清单 / 编号列表（网页端 V5 新增）**：\n"
        "   - 直接粘贴 `- ` / `* ` / `• ` / `1. ` 开头的技巧清单，一键合并写入目标模块的 **「💡 随手技巧流（`KB-[WSLR]-TIPS`）」**。\n"
        "4. **CSV / TSV / 逐行词表（网页端 + `scripts/import_vocab.py`）**：\n"
        "   - `word,meaning` 或 `word<TAB>meaning` 快速导入自定义词袋（`PK-[WSLR]-CUSTOM`）或 T1–T4 分级词包。\n"
        "5. **第三方考官批改反馈（JSON 或纯文本，网页端）**：\n"
        "   - 支持 `{\"source\", \"overall\", \"fc\"/\"tr\", \"lr\", \"gra\", \"pr\"/\"cc\", \"summary\", \"strengths\", \"improvements\", \"upgradedAnswer\"}` 或纯文本评语，直接挂载为口语/写作题目的常驻参考提示卡。\n"
        "\n"
        "---\n"
        "\n"
        "## 3. 四层字段分级约定\n"
        "\n"
        "### (a) 必填核心字段（Core Required）\n"
        "- **Notes**：`title`（主题标题）、`module`（`writing | speaking | listening | reading`），以及对应模块核心内容（写作 `writingVersions`、阅读 `readingAnatomy`、听力 `listeningCard`、口语 `speakingCard`）。\n"
        "- **Knowledge（4 种卡片类型）**：必填 `id`（`^KB-[WSLR]-(?:\\d{2,}|TIPS)$`，字母前缀须与 `module` 一致）、`module`、`title`、`type`：\n"
        "  - `type: \"table\"`：结构化对照表，必填非空 `headers[]` + `rows[][]`（可选 `colTypes[]`: `key | normal | good | muted`）。\n"
        "  - `type: \"rules\"`：要点法则清单，必填 `items[]`（字符串或 `{ text, tone?: \"good\" | \"muted\" }`）。\n"
        "  - `type: \"note\"`（V5 新增）：自由多段 / Markdown-lite 专题笔记卡，必填非空 `body` 字符串（支持 `### 标题`、`- 列表`、空行分段与 `==高光==` / `~~避坑~~` / `` `代码` `` / `**加粗**`），可选 `items[]`。\n"
        "  - `type: \"tips\"`（V5 新增，通常使用固定 ID `KB-[WSLR]-TIPS`）：四科随手技巧流卡片，必填 `items[]` 数组（可为空 `[]`），每条为 `{ id, text, tone?: \"good\" | \"muted\", tag?, source?, pinned?, updatedAt? }`（`id` 与 `text` 均非空，同卡内 `id` 唯一）。\n"
        "  - **通用可选元数据（适用于全部 4 种 `knowledge` 卡片）**：`tags?: string[]`、`pinned?: boolean`（考前置顶）、`source?: string`、`updatedAt?: string`。\n"
        "- **Packs**：`module`、`tier`（`T1–T4`）、`tierLabel`、`part`、`title`、非空 `items[]`（每条必填 `w`, `m`, `k`, `t`）。\n"
        "\n"
        "### (b) 自动补全机械字段（Auto-filled Mechanical）\n"
        f"- {base.get('autoFillRule', '')}\n"
        "\n"
        "### (c) 可选考场与扩展字段（Optional Exam Fields）\n"
        "- **写作**：`taskType`（`sentence | Task 1 | Task 2`）、`minWords`（`150 / 250`）、`timeLimitSec`（`1200 / 2400`）、`examinerFeedback`（`tr / cc / lr / gra / overall`）。\n"
        "- **阅读**：`wordLimit`（如 `ONE WORD ONLY`）、`timeLimitSec`、`paragraphTitle`、`paragraphSentences[]`、`subQuestions[]`、`kind`（`\"question\"` 计分真题 vs `\"drill\"` 非考题长难句精读，考场模式自动过滤 `drill`）。\n"
        "- **听力**：`listeningCard.wordLimit`、`timeLimitSec`、`dictationItems[]`（`___` 渲染为 `[1][2]` 编号空位）、`mcqItems[]`（选择题与干扰项排雷）。\n"
        "- **口语**：`speakingCard.timeLimitSec`、`examinerFeedback`（`fc / lr / gra / pr / overall / strengths / improvements / upgradedAnswer`）。\n"
        "- **跨设备同步删除墓碑（Meta）**：`meta.deletedKnowledgeIds?: string[]` 记录已删除知识卡片 ID，`scripts/sync_state.py` 同步时自动合集去重，并在更新端重新出现该 ID 时自动解除墓碑；对 `KB-[WSLR]-TIPS` 执行按条 `id`（回退归一化 `text`）的逐条 `updatedAt` 无损合并。\n"
        "\n"
        "### (d) 开放扩展字段（Open Extensible Fields）\n"
        f"- {base.get('openFieldsRule', '')}\n"
        "\n"
        "---\n"
        "\n"
        "## 4. 富文本 vs 纯文本字段边界\n"
        "\n"
        f"- {base.get('richTextRule', '')}\n"
        "- **特别对齐**：`packs[].items[].tip`、`knowledge[].body`（含 `###` 小标题与 `- ` 列表）与 `knowledge[].items[].text` 均**支持**行内富文本（`==高光==`、`~~避坑~~`、`` `代码` ``、`**加粗**`），前端渲染与 Schema/Prompt 规范完全一致。\n"
        "\n"
        "---\n"
        "\n"
        "## 5. 硬校验护栏与安全底线\n"
        "\n"
        "- **回答风格**：" + base.get("answerStyle", "") + "\n"
        "- **零外部链接**：所有数据、提示词与构建产物严禁包含任何外部网址。\n"
        "- **听力术语统一**：所有中文界面与提示词统一使用 **「听力 / 听力精听 / 听力填空」**。\n"
        "- **听力占位一致**：每条 `dictationItems[].sentence` 中 `___` 的出现次数必须 100% 等于 `blanks` 数组长度。\n"
        "- **阅读锚点闭环**：`passageSegments` 中引用的所有 `anchors` 与 `refs` ID 必须在同级 `relations[].id` 中存在；`subQuestions[].targetSentenceIds` 必须在 `paragraphSentences[].id` 中存在。\n"
        "- **知识卡校验闭环**：`knowledge[].id` 前缀（`KB-W/S/L/R`）必须与 `module` 严格一致；`table` 列数一致；`note` 的 `body` 非空；`tips` 每条 `id` 与 `text` 非空、`tone` 仅限 `good | muted`、`pinned` 为布尔值、`tags` 为字符串数组。\n"
        "- **磁盘 vs HTML 压缩分离**：磁盘 `data/<profile>/*.json` 始终保持人类可读的标准对象格式；`scripts/build.py` 编译 HTML 时自动将 `packs` 无损压缩为 `v3-tuple` 列式元组（`[w, m, k, f, tip, src, t]`）。\n"
        "\n"
        "---\n"
        "\n"
        "## 6. 相似度查重与二次确认守卫（防题库爆炸）\n"
        "\n"
        "- 无论是网页端导入器还是命令行 `scripts/add_note.py`，在写入前都会对同模块已有条目计算 **字符二元组（Char-Bigram）+ 词元（Token）Jaccard/Dice 综合相似度**（默认阈值 `55%`），并对词包执行**大小写不敏感精确词条查重**；对于 `KB-[WSLR]-TIPS` 则按单条技巧归一化文本去重合并，避免整卡覆写。\n"
        "- 命中疑似重复时展示 **「已有条目 vs 待导入条目（相似度 XX%）」** 并排对比，**默认跳过阻断**以防重复入库：\n"
        "  - 网页端：每条可选「跳过（默认）/ 覆盖合并旧题 / 仍作为新题导入」，若存在非跳过动作须经显式**二次确认**。\n"
        "  - CLI 端：`--skip-duplicates`（自动跳过重复并写入其余条目）、`--merge`（合并更新已有条目）、`--force`（强制作为新条目写入）；交互式终端会逐条询问确认。\n"
    )


def sync_prompts(prompts_dir: Path | None = None) -> list[Path]:
    """Generate all `prompts/*.md` files + `prompts/IMPORT-CONTRACT.md` from `prompts_spec.json`."""
    pdir = prompts_dir or PROMPTS_DIR
    spec = load_prompt_spec(pdir)
    if spec is None:
        raise FileNotFoundError(f"Single-source prompt spec not found: {pdir / 'prompts_spec.json'}")

    written: list[Path] = []
    for tpl in spec.get("templates", []):
        filename = tpl.get("file")
        if not isinstance(filename, str) or not filename.endswith(".md"):
            continue
        target = pdir / filename
        content = _render_single_prompt_md(spec, tpl)
        with target.open("w", encoding="utf-8", newline="\n") as fh:
            fh.write(content)
        written.append(target)

    contract_path = pdir / "IMPORT-CONTRACT.md"
    contract_md = _render_import_contract_md(spec)
    with contract_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(contract_md)
    written.append(contract_path)
    return written


# =============================================================================
# Payload Merge, Bundling, HTML Rendering & Build Pipeline
# =============================================================================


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


def derive_shadow_script_text(marked: str) -> str:
    """Derive plain speaking shadowScript stance text from its marked string (matches 00-constants.js)."""
    cleaned = str(marked or "").replace("*", "")
    cleaned = re.sub(r"\s*/\s*", " ", cleaned)
    cleaned = re.sub(r"—\s+", "—", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def strip_derivable_shadow_texts_for_html(payload: dict[str, Any]) -> dict[str, Any]:
    """Return a non-mutating copy with derivable speakingCard.shadowScripts[].stances[].text omitted.

    Only removes `text` when `derive_shadow_script_text(marked) == text` (100% lossless);
    never modifies on-disk speaking.json or input objects.
    """
    notes = payload.get("notes")
    if not isinstance(notes, list) or not notes:
        return payload

    new_notes: list[Any] | None = None
    for idx, note in enumerate(notes):
        if not isinstance(note, dict):
            continue
        sc = note.get("speakingCard")
        if not isinstance(sc, dict):
            continue
        ss = sc.get("shadowScripts")
        if not isinstance(ss, list) or not ss:
            continue

        note_changed = False
        new_ss = []
        for grp in ss:
            if not isinstance(grp, dict) or not isinstance(grp.get("stances"), list):
                new_ss.append(grp)
                continue
            grp_changed = False
            new_stances = []
            for st in grp["stances"]:
                if (
                    isinstance(st, dict)
                    and isinstance(st.get("marked"), str)
                    and st["marked"]
                    and isinstance(st.get("text"), str)
                    and derive_shadow_script_text(st["marked"]) == st["text"]
                ):
                    st_copy = {k: v for k, v in st.items() if k != "text"}
                    new_stances.append(st_copy)
                    grp_changed = True
                else:
                    new_stances.append(st)
            if grp_changed:
                grp_copy = dict(grp)
                grp_copy["stances"] = new_stances
                new_ss.append(grp_copy)
                note_changed = True
            else:
                new_ss.append(grp)

        if note_changed:
            if new_notes is None:
                new_notes = list(notes)
            sc_copy = dict(sc)
            sc_copy["shadowScripts"] = new_ss
            note_copy = dict(note)
            note_copy["speakingCard"] = sc_copy
            new_notes[idx] = note_copy

    if new_notes is None:
        return payload
    out = dict(payload)
    out["notes"] = new_notes
    return out


def hydrate_shadow_scripts_in_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Restore any omitted speakingCard.shadowScripts[].stances[].text from `marked` (in-place safe)."""
    notes = payload.get("notes") if isinstance(payload, dict) else None
    if not isinstance(notes, list):
        return payload
    for note in notes:
        if not isinstance(note, dict):
            continue
        sc = note.get("speakingCard")
        if not isinstance(sc, dict):
            continue
        ss = sc.get("shadowScripts")
        if not isinstance(ss, list):
            continue
        for grp in ss:
            if not isinstance(grp, dict) or not isinstance(grp.get("stances"), list):
                continue
            for st in grp["stances"]:
                if isinstance(st, dict) and not st.get("text") and isinstance(st.get("marked"), str) and st["marked"]:
                    st["text"] = derive_shadow_script_text(st["marked"])
    return payload


def serialize_data_json(
    payload: dict[str, Any],
    compress_packs: bool = True,
    compress_z85: bool = False,
) -> str:
    """Serialize payload to UTF-8 JSON with lossless `v3-tuple` pack compression, optional shadowScript
    text elision, optional raw-deflate + safe-Base85 packing (>150 KiB), and `</script>` escaping.
    """
    effective = strip_derivable_shadow_texts_for_html(payload) if compress_z85 else payload
    if compress_packs:
        effective = compress_payload_for_html(effective)
    raw_json = json.dumps(effective, ensure_ascii=False, separators=(",", ":"))
    if compress_z85 and len(raw_json.encode("utf-8")) > DATA_STORE_Z85_THRESHOLD:
        wrapped = _wrap_json_z85(raw_json)
        if len(wrapped.encode("utf-8")) < len(raw_json.encode("utf-8")):
            return wrapped
    return _escape_script_close(raw_json)


def bundle_styles(src_dir: Path, minify: bool = True) -> str:
    """Concatenate themes.css, app.css, and any additional sorted CSS modules."""
    styles_dir = src_dir / "styles"
    parts = [
        _read_source_text(styles_dir / "themes.css").rstrip(),
        _read_source_text(styles_dir / "app.css").rstrip(),
    ]
    for extra in sorted(styles_dir.glob("*.css")):
        if extra.name in ("themes.css", "app.css"):
            continue
        parts.append(_read_source_text(extra).rstrip())
    combined = "\n\n".join(parts)
    return minify_css(combined) if minify else combined


_JS_MODULE_RE = re.compile(r"^(\d{2})([a-z]?)-.+\.js$")


def bundle_js(src_dir: Path, minify: bool = True) -> str:
    """Concatenate ordered `src/js/NN[a-z]-*.js` modules into one IIFE (fallback to legacy app.js only if present)."""
    js_dir = src_dir / "js"
    matched_modules: list[tuple[tuple[int, str, str], Path]] = []
    for p in js_dir.glob("*.js"):
        m = _JS_MODULE_RE.match(p.name)
        if m:
            matched_modules.append(((int(m.group(1)), m.group(2), p.name), p))
    ordered_modules = [p for _, p in sorted(matched_modules, key=lambda item: item[0])]
    if ordered_modules:
        chunks = [_read_source_text(mod_path).rstrip() for mod_path in ordered_modules]
        combined = "(function() {\n" + "\n\n".join(chunks) + "\n})();"
    else:
        legacy_app = js_dir / "app.js"
        if not legacy_app.is_file():
            raise FileNotFoundError(
                f"No ordered src/js/NN-*.js modules (or legacy app.js) found in {js_dir}"
            )
        combined = _read_source_text(legacy_app).rstrip()
    if minify:
        combined = encode_word_family_clusters_js(combined)
        combined = minify_js_safe(combined)
        return alias_js_builtins_in_iife(combined)
    return combined


# =============================================================================
# Raw Deflate (RFC 1951) + HTML/JS-Safe Base85 Codec & Shared Sync JS Inflater
# =============================================================================

_RFC1924_B85_BYTES = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~"
# 85 printable ASCII chars excluding ", ', \, `, <, >, &, /, $ (zero escaping in HTML/JS/JSON,
# mathematically impossible to emit </script, <!--, -->, ${, or https?://).
SAFE_Z85_ALPHABET = "".join(chr(c) for c in range(33, 127) if chr(c) not in "\"'\\`<>&/$")
assert len(SAFE_Z85_ALPHABET) == 85, f"Expected 85-char safe alphabet, got {len(SAFE_Z85_ALPHABET)}"
_SAFE_Z85_BYTES = SAFE_Z85_ALPHABET.encode("ascii")
_SAFE_Z85_SET = frozenset(SAFE_Z85_ALPHABET)
_Z85_ENC_TRANS = bytes.maketrans(_RFC1924_B85_BYTES, _SAFE_Z85_BYTES)
_Z85_DEC_TRANS = bytes.maketrans(_SAFE_Z85_BYTES, _RFC1924_B85_BYTES)

_WF_ENCODED_STMT_RE = re.compile(r"const WORD_FAMILY_CLUSTERS=`[\s\S]*?`\.split\('\\n'\);")


def encode_z85(raw_bytes: bytes) -> str:
    """Encode arbitrary bytes into an HTML/JS/JSON-safe 85-character ASCII string."""
    if not raw_bytes:
        return ""
    return base64.b85encode(raw_bytes).translate(_Z85_ENC_TRANS).decode("ascii")


def decode_z85(text: str) -> bytes:
    """Decode an HTML/JS/JSON-safe Base85 string created by `encode_z85` back to exact bytes."""
    if not text:
        return b""
    if not isinstance(text, str):
        raise ValueError("Base85 input must be a string")
    if len(text) % 5 == 1:
        raise ValueError("Invalid Base85 length (mod 5 == 1)")
    if any(ch not in _SAFE_Z85_SET for ch in text):
        raise ValueError("Base85 input contains disallowed character(s)")
    return base64.b85decode(text.encode("ascii").translate(_Z85_DEC_TRANS))


def compress_z85_bytes(raw_bytes: bytes) -> str:
    """Compress raw bytes with RFC 1951 raw deflate (level 9) + safe Base85 with mandatory roundtrip check."""
    comp = zlib.compressobj(9, zlib.DEFLATED, -15)
    deflated = comp.compress(raw_bytes) + comp.flush()
    encoded = encode_z85(deflated)
    # Mandatory Python-side bit-for-bit roundtrip verification
    roundtrip = zlib.decompress(decode_z85(encoded), -15)
    if roundtrip != raw_bytes:
        raise ValueError("Raw-deflate + Base85 roundtrip byte mismatch")
    return encoded


def decompress_z85_bytes(encoded: str) -> bytes:
    """Decode safe Base85 + inflate RFC 1951 raw deflate back to exact raw bytes."""
    return zlib.decompress(decode_z85(encoded), -15)


def compress_z85_text(text: str) -> str:
    """Compress UTF-8 text with raw deflate + safe Base85 (with mandatory byte-exact roundtrip check)."""
    return compress_z85_bytes(text.encode("utf-8"))


def decompress_z85_text(encoded: str) -> str:
    """Decompress safe Base85 + raw deflate string back to exact UTF-8 text."""
    return decompress_z85_bytes(encoded).decode("utf-8")


def _wrap_json_z85(raw_json: str) -> str:
    """Wrap a JSON string in `{"__z85":"..."}` using raw deflate + safe Base85."""
    return '{"__z85":"' + compress_z85_text(raw_json) + '"}'


def _build_sync_inflater_js() -> str:
    """Return compact (~2.1 KiB) pure-sync JS raw-deflate + Base85 inflater defining `window.__IF_INFLATE_B85__`.

    Supports all 3 RFC 1951 block types (stored/fixed/dynamic Huffman), fast 9-bit primary Huffman
    lookup + exact canonical fallback up to 15 bits, native TextDecoder with pure-JS UTF-8 fallback
    for minimal VM sandboxes, zero Promises, and 100% file:// / iOS Safari / Node VM compatibility.
    """
    return (
        'window.__IF_INFLATE_B85__=(function(){'
        f'var A="{SAFE_Z85_ALPHABET}",M=new Uint8Array(128),'
        'LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],'
        'LE=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],'
        'DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],'
        'DE=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13],'
        'CO=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],'
        'TD=typeof TextDecoder<"u"?new TextDecoder():null,i;'
        'for(i=0;i<85;i++)M[A.charCodeAt(i)]=i;'
        'function mk(L,n){'
        'var C=new Int32Array(16),N=new Int32Array(16),O=new Int32Array(16),X=new Int32Array(16),'
        'F=new Int32Array(512),m=0,t=0,j,l,c,r,k;'
        'F.fill(-1);'
        'for(j=0;j<n;j++){l=L[j];if(l){C[l]++;if(l>m)m=l;t++}}'
        'var S=new Uint16Array(t);c=0;'
        'for(j=1;j<=m;j++){c=(c+C[j-1])<<1;N[j]=X[j]=c;O[j]=O[j-1]+C[j-1]}'
        'var P=new Int32Array(O);'
        'for(j=0;j<n;j++){l=L[j];if(!l)continue;S[P[l]++]=j;c=X[l]++;'
        'if(l<=9){r=0;for(k=0;k<l;k++)r=(r<<1)|((c>>>k)&1);'
        'for(k=r;k<512;k+=1<<l)F[k]=(l<<16)|j}}'
        'return[F,C,N,O,S,m]}'
        'var fl=new Uint8Array(288),fd=new Uint8Array(32);'
        'for(i=0;i<144;i++)fl[i]=8;for(;i<256;i++)fl[i]=9;for(;i<280;i++)fl[i]=7;for(;i<288;i++)fl[i]=8;'
        'fd.fill(5);var FL=mk(fl,288),FD=mk(fd,32);'
        'function u8(u){'
        'if(TD)return TD.decode(u);'
        'var o="",p=0,n=u.length,c,x;'
        'while(p<n){c=u[p++];'
        'if(c<128)o+=String.fromCharCode(c);'
        'else if(c<224)o+=String.fromCharCode(((c&31)<<6)|(u[p++]&63));'
        'else if(c<240)o+=String.fromCharCode(((c&15)<<12)|((u[p++]&63)<<6)|(u[p++]&63));'
        'else{x=(((c&7)<<18)|((u[p++]&63)<<12)|((u[p++]&63)<<6)|(u[p++]&63))-65536;'
        'o+=String.fromCharCode(55296+(x>>10),56320+(x&1023))}}'
        'return o}'
        'return function(s){'
        'if(!s)return"";'
        'var n=s.length,rm=n%5,B=new Uint8Array(((n-rm)/5)*4+(rm?rm-1:0)),si=0,sp=0,v,j;'
        'for(;si+5<=n;si+=5){'
        'v=(((M[s.charCodeAt(si)]*85+M[s.charCodeAt(si+1)])*85+M[s.charCodeAt(si+2)])*85+M[s.charCodeAt(si+3)])*85+M[s.charCodeAt(si+4)];'
        'B[sp++]=v>>>24;B[sp++]=(v>>>16)&255;B[sp++]=(v>>>8)&255;B[sp++]=v&255}'
        'if(rm>1){v=0;for(j=0;j<5;j++)v=v*85+(j<rm?M[s.charCodeAt(si+j)]:84);'
        'B[sp++]=v>>>24;if(rm>2)B[sp++]=(v>>>16)&255;if(rm>3)B[sp++]=(v>>>8)&255}'
        'var sl=B.length,bp=0,bb=0,bn=0,U=new Uint8Array(sl*4+256),op=0,fin=0;'
        'function gb(k){while(bn<k){bb|=(B[bp++]||0)<<bn;bn+=8}var r=bb&((1<<k)-1);bb>>>=k;bn-=k;return r}'
        'function ds(t){'
        'while(bn<15&&bp<sl){bb|=B[bp++]<<bn;bn+=8}'
        'var e=t[0][bb&511],l;'
        'if(e>=0){l=e>>>16;bb>>>=l;bn-=l;return e&65535}'
        'var C=t[1],N=t[2],O=t[3],S=t[4],m=t[5],c=0,d;'
        'for(l=1;l<=m;l++){c=(c<<1)|(bb&1);bb>>>=1;bn--;d=c-N[l];if(d>=0&&d<C[l])return S[O[l]+d]}'
        'throw new Error("Bad deflate")}'
        'function gr(nd){var nl=U.length;while(nl<nd)nl<<=1;var nu=new Uint8Array(nl);nu.set(U);U=nu}'
        'while(!fin){'
        'fin=gb(1);var bt=gb(2);'
        'if(!bt){'
        'bn&=~7;bp-=bn>>3;bb=bn=0;'
        'var ln=B[bp]|(B[bp+1]<<8);bp+=4;'
        'if(op+ln>U.length)gr(op+ln);'
        'U.set(B.subarray(bp,bp+ln),op);bp+=ln;op+=ln'
        '}else{'
        'var lt,dt;'
        'if(bt===1){lt=FL;dt=FD}'
        'else{'
        'var hl=gb(5)+257,hd=gb(5)+1,hc=gb(4)+4,cl=new Uint8Array(19),k;'
        'for(k=0;k<hc;k++)cl[CO[k]]=gb(3);'
        'var ct=mk(cl,19),ls=new Uint8Array(hl+hd),li=0,sy,rp,vl;'
        'while(li<hl+hd){sy=ds(ct);if(sy<16)ls[li++]=sy;else{'
        'if(sy===16){vl=ls[li-1];rp=3+gb(2)}else if(sy===17){vl=0;rp=3+gb(3)}else{vl=0;rp=11+gb(7)}'
        'while(rp--)ls[li++]=vl}}'
        'lt=mk(ls,hl);dt=mk(ls.subarray(hl),hd)}'
        'for(;;){'
        'var s0=ds(lt);'
        'if(s0<256){if(op>=U.length)gr(op+1);U[op++]=s0}'
        'else if(s0===256)break;'
        'else{'
        'var i0=s0-257,l0=LB[i0]+(LE[i0]?gb(LE[i0]):0),'
        'd0=ds(dt),ds0=DB[d0]+(DE[d0]?gb(DE[d0]):0),cp;'
        'if(op+l0>U.length)gr(op+l0);cp=op-ds0;while(l0--)U[op++]=U[cp++]}}}}'
        'return u8(U.subarray(0,op))}})();'
    )


def encode_css_z85_tag(css: str) -> str:
    """Pack minified CSS via raw deflate + safe Base85 into a synchronous zero-FOUC `<head>` unpacker.

    Defines `window.__IF_INFLATE_B85__` once for reuse by JS, prompt spec, and data store,
    caches the original packed `<style>+<script>` HTML in `window.__PACKED_CSS_TAG__` so browser
    `exportStandaloneHtml()` can re-export losslessly without +144 KiB CSS bloat, and verifies
    bit-for-bit Python roundtrip equality before emitting.
    """
    z_css = compress_z85_text(css)
    inflater_js = _build_sync_inflater_js()
    return (
        '<style id="app-styles"></style><script>'
        f'(function(){{{inflater_js}'
        'var cs=document.currentScript;'
        'if(cs)window.__PACKED_CSS_TAG__=\'<style id="app-styles"></style>\'+cs.outerHTML;'
        f'var e=document.getElementById("app-styles");if(e)e.textContent=window.__IF_INFLATE_B85__("{z_css}");'
        'if(cs)cs.remove()})();'
        '</script>'
    )


def encode_js_z85_script(js: str) -> str:
    """Pack minified JS (including LCP-encoded WORD_FAMILY_CLUSTERS) via raw deflate + safe Base85.

    Reuses `window.__IF_INFLATE_B85__`, enforces Python roundtrip verification, and executes
    synchronously while saving ~30 KiB over leaving WORD_FAMILY_CLUSTERS outside the stream.
    """
    z_js = compress_z85_text(js)
    packed = f'(function(){{(new Function(window.__IF_INFLATE_B85__("{z_js}")))()}})();'

    if len(packed.encode("utf-8")) + 256 < len(js.encode("utf-8")):
        return packed
    return js


_META_CODE_HASH_RE = re.compile(
    r'<meta\b[^>]*\bname\s*=\s*["\']ielts-folio-code-hash["\'][^>]*>',
    re.IGNORECASE,
)
_META_CHARSET_RE = re.compile(
    r'<meta\b[^>]*\bcharset\s*=\s*["\'][^"\']+["\'][^>]*>',
    re.IGNORECASE,
)
_META_VIEWPORT_RE = re.compile(
    r'<meta\b[^>]*\bname\s*=\s*["\']viewport["\'][^>]*>',
    re.IGNORECASE,
)
_HEAD_OPEN_RE = re.compile(r"<head\b[^>]*>", re.IGNORECASE)


def compute_code_hash(template_html: str, styles_css: str, app_js: str) -> str:
    """Compute a deterministic 12-hex SHA-256 hash over template + CSS + JS (independent of data/)."""
    h = hashlib.sha256()
    h.update(template_html.encode("utf-8"))
    h.update(b"\x00")
    h.update(styles_css.encode("utf-8"))
    h.update(b"\x00")
    h.update(app_js.encode("utf-8"))
    return h.hexdigest()[:12]


def _inject_code_hash_meta(template_html: str, code_hash: str, minify: bool = True) -> str:
    """Inject `<meta name="ielts-folio-code-hash" content="{code_hash}">` into `<head>`."""
    meta_tag = f'<meta name="ielts-folio-code-hash" content="{code_hash}">'
    if _META_CODE_HASH_RE.search(template_html):
        return _META_CODE_HASH_RE.sub(lambda _m: meta_tag, template_html, count=1)
    sep = "" if minify else "\n"
    for pat in (_META_CHARSET_RE, _META_VIEWPORT_RE, _HEAD_OPEN_RE):
        m = pat.search(template_html)
        if m:
            return template_html[: m.end()] + sep + meta_tag + template_html[m.end() :]
    return meta_tag + sep + template_html


def render_html(
    payload: dict[str, Any],
    profile: str,
    src_dir: Path | None = None,
    prompts_dir: Path | None = None,
    minify: bool = True,
) -> str:
    """Assemble CSS modules (incl. v5-cdielts.css), JS modules (incl. 10-cdielts-exam.js), template.html, prompt spec, and payload."""
    sdir = src_dir or SRC_DIR
    styles_css = bundle_styles(sdir, minify=minify)
    app_js = bundle_js(sdir, minify=minify)
    template_html = _read_source_text(sdir / "template.html")
    if minify:
        template_html = minify_html_shell(template_html)

    missing = [ph for ph in REQUIRED_PLACEHOLDERS if ph not in template_html]
    if missing:
        raise ValueError(f"Template {sdir / 'template.html'} is missing placeholders: {missing}")

    code_hash = compute_code_hash(template_html, styles_css, app_js)
    template_html = _inject_code_hash_meta(template_html, code_hash, minify=minify)

    custom_title = payload.get("meta", {}).get("title")
    title = custom_title if isinstance(custom_title, str) and custom_title.strip() else DEFAULT_TITLES[profile]

    m_style = re.search(r"<style>\s*\{\{STYLES\}\}\s*</style>", template_html) if minify else None
    use_z85 = bool(minify and m_style is not None)

    replacements = {
        "{{TITLE}}": html.escape(title),
        "{{STYLES}}": styles_css,
        "{{DATA_JSON}}": serialize_data_json(payload, compress_packs=True, compress_z85=use_z85),
        "{{SCRIPT}}": encode_js_z85_script(app_js) if use_z85 else app_js,
    }
    if use_z85 and m_style is not None:
        replacements.pop("{{STYLES}}")
        replacements[m_style.group(0)] = encode_css_z85_tag(styles_css)
    if "{{PROMPT_SPEC_JSON}}" in template_html:
        spec = load_prompt_spec(prompts_dir)
        replacements["{{PROMPT_SPEC_JSON}}"] = serialize_prompt_spec_json(spec, compress_z85=use_z85)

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
        meta_data["version"] = "3.0"
        meta_data["profile"] = profile
        meta_data["notebookId"] = f"nb_{uuid.uuid4().hex[:12]}"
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
    prompts_dir: Path | None = None,
    init_if_missing: bool = False,
    minify: bool = True,
) -> tuple[bool, Path | None, list[str]]:
    """Validate, merge, compress, render, verify zero external URLs, and write standalone HTML."""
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
        output_html = render_html(
            payload,
            profile=profile,
            src_dir=src_dir,
            prompts_dir=prompts_dir,
            minify=minify,
        )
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

    if FORBIDDEN_TERM_TINGXIE in output_html:
        return (
            False,
            None,
            [f"Hygiene gate failed: forbidden term '{FORBIDDEN_TERM_TINGXIE}' found in built HTML"],
        )

    base_data_dir = Path(data_dir) if data_dir is not None else (ROOT_DIR / "data")
    visuals_dir = base_data_dir / "visuals"
    has_visuals = visuals_dir.is_dir() and any(p.is_file() for p in visuals_dir.glob("*.json"))
    if has_visuals:
        v_pre_ok, _v_groups, v_pre_errs, _v_warns, _v_stats = (
            build_visual_lexicon_mod.load_and_validate_visuals(visuals_dir=visuals_dir, allow_empty=False)
        )
        if not v_pre_ok:
            return (
                False,
                None,
                [f"Visual lexicon validation failed: {err}" for err in v_pre_errs],
            )

    target_path = Path(out_path) if out_path is not None else DEFAULT_OUT_PATHS[profile]
    target_path.parent.mkdir(parents=True, exist_ok=True)
    with target_path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(output_html)

    if has_visuals:
        v_ok, _v_path, v_errors, _v_stats = build_visual_lexicon_mod.build_visual_shard(
            target_path.parent / "dict" / "visuals.js",
            visuals_dir=visuals_dir,
        )
        if not v_ok:
            return (
                False,
                None,
                [f"Visual lexicon shard build failed: {err}" for err in v_errors],
            )

    return True, target_path, []


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Build standalone zero-dependency offline HTML for IELTS Folio V3."
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default=None,
        help="Data profile to build (default: demo, unless only --sync-prompts is requested).",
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
    parser.add_argument(
        "--sync-prompts",
        action="store_true",
        help="Generate/sync all prompts/*.md files + prompts/IMPORT-CONTRACT.md from prompts/prompts_spec.json.",
    )
    parser.add_argument(
        "--no-minify",
        action="store_true",
        help="Disable CSS/JS minification (useful for debugging).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    validate_mod.configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.sync_prompts:
        try:
            synced = sync_prompts()
        except (OSError, ValueError, json.JSONDecodeError) as exc:
            print(f"[FAIL] --sync-prompts failed: {exc}", file=sys.stderr)
            return 1
        names = ", ".join(p.name for p in synced)
        print(f"[OK] synced {len(synced)} prompt file(s) from prompts/prompts_spec.json -> {names}")
        if args.profile is None and args.out is None and not args.init:
            return 0

    profile = args.profile or "demo"
    ok, target_path, errors = build_profile(
        profile,
        out_path=args.out,
        init_if_missing=args.init,
        minify=not args.no_minify,
    )
    if not ok or target_path is None:
        print(f"[FAIL] build failed for profile '{profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    size_kb = target_path.stat().st_size / 1024
    print(
        f"[OK] built standalone offline HTML for '{profile}' -> {target_path} "
        f"({size_kb:.1f} KiB, 0 external URLs)"
    )
    visual_shard = target_path.parent / "dict" / "visuals.js"
    if visual_shard.is_file():
        v_kb = visual_shard.stat().st_size / 1024
        print(f"[OK] synced visual lexicon shard -> {visual_shard} ({v_kb:.1f} KiB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
