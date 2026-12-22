#!/usr/bin/env python3
"""Import vocabulary & phrase lists (PDF / CSV / TSV) into IELTS Folio tiered packs.

Pure Python 3 standard library only (zero third-party dependencies, Windows UTF-8 safe).
Supports:
  - BuBeiDanCi (不背单词) and compatible two-column PDFs via a pure-stdlib PDF ToUnicode
    CMap extractor + full CJK radical/glyph normalization (0x2E80..0x2FDF -> standard CJK).
  - Two-column (or headed) CSV / TSV files (`word,meaning` or `word<TAB>meaning`, with
    optional `kind`, `tier`, `module`, `tip`, `src` columns).
  - Full A-Z IELTS Band Tiering (T1 冲7.0必稳 / T2 冲7.5核心 / T3 冲8.0+高阶 / T4 阅读拓展)
    anchored to Coxhead AWL 570 + morphological word-family resolution + 4-module routing
    (`listening`, `reading`, `writing`, `speaking`), plus concise exam usage/spelling tips.
  - Safe merging/replacing into target profile's `packs` with cross-module deduplication
    without touching `notes`, `knowledge`, or `PK-*-CUSTOM` packs, transactional validation
    via `validate.py`, and optional offline HTML build.

Usage:
    python scripts/import_vocab.py --pdf path/to/phrases.pdf --pdf path/to/vocab.pdf --profile personal --mode replace --build
    python scripts/import_vocab.py --csv my_words.csv --profile personal --build
    python scripts/import_vocab.py --tsv my_phrases.tsv --profile personal --dry-run
"""

from __future__ import annotations

import argparse
from collections import defaultdict
import copy
import csv
from datetime import date
import json
from pathlib import Path
import re
import sys
from typing import Any
import unicodedata
import zlib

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


# =============================================================================
# Full CJK Radicals Supplement (U+2E80..U+2EF3) & PDF Glyph Normalization
# Note: Kangxi Radicals (U+2F00..U+2FDF) are normalized automatically by NFKC,
# while U+2E80..U+2EF3 and PDF CMap glitches require explicit mapping.
# =============================================================================
RADICAL_FIX: dict[str, str] = {
    "\u2e80": "丷", "\u2e81": "厂", "\u2e82": "乛", "\u2e83": "乚", "\u2e84": "乙",
    "\u2e85": "亻", "\u2e86": "冂", "\u2e87": "几", "\u2e88": "刀", "\u2e89": "刂",
    "\u2e8a": "卜", "\u2e8b": "卩", "\u2e8c": "小", "\u2e8d": "小", "\u2e8e": "尢",
    "\u2e8f": "尣", "\u2e90": "尢", "\u2e91": "尢", "\u2e92": "巳", "\u2e93": "幺",
    "\u2e94": "彑", "\u2e95": "彐", "\u2e96": "忄", "\u2e97": "心", "\u2e98": "扌",
    "\u2e99": "攵", "\u2e9b": "无", "\u2e9c": "日", "\u2e9d": "月", "\u2e9e": "歹",
    "\u2e9f": "母", "\u2ea0": "民", "\u2ea1": "氵", "\u2ea2": "氺", "\u2ea3": "灬",
    "\u2ea4": "爫", "\u2ea5": "爪", "\u2ea6": "丬", "\u2ea7": "牛", "\u2ea8": "犭",
    "\u2ea9": "王", "\u2eaa": "疋", "\u2eab": "目", "\u2eac": "示", "\u2ead": "礻",
    "\u2eae": "竹", "\u2eaf": "糹", "\u2eb0": "纟", "\u2eb1": "罓", "\u2eb2": "罒",
    "\u2eb3": "网", "\u2eb4": "网", "\u2eb5": "网", "\u2eb6": "羊", "\u2eb7": "羊",
    "\u2eb8": "羊", "\u2eb9": "耂", "\u2eba": "肀", "\u2ebb": "聿", "\u2ebc": "肉",
    "\u2ebd": "臼", "\u2ebe": "艹", "\u2ebf": "艹", "\u2ec0": "艹", "\u2ec1": "虍",
    "\u2ec2": "衤", "\u2ec3": "西", "\u2ec4": "西", "\u2ec5": "见", "\u2ec6": "角",
    "\u2ec7": "角", "\u2ec8": "讠", "\u2ec9": "贝", "\u2eca": "足", "\u2ecb": "车",
    "\u2ecc": "辶", "\u2ecd": "辶", "\u2ece": "辶", "\u2ecf": "阝", "\u2ed0": "钅",
    "\u2ed1": "长", "\u2ed2": "长", "\u2ed3": "长", "\u2ed4": "门", "\u2ed5": "阝",
    "\u2ed6": "阝", "\u2ed7": "雨", "\u2ed8": "青", "\u2ed9": "韦", "\u2eda": "页",
    "\u2edb": "风", "\u2edc": "飞", "\u2edd": "食", "\u2ede": "食", "\u2edf": "食",
    "\u2ee0": "饣", "\u2ee1": "首", "\u2ee2": "马", "\u2ee3": "骨", "\u2ee4": "鬼",
    "\u2ee5": "鱼", "\u2ee6": "鸟", "\u2ee7": "卤", "\u2ee8": "麦", "\u2ee9": "黄",
    "\u2eea": "黾", "\u2eeb": "齐", "\u2eec": "齐", "\u2eed": "齿", "\u2eee": "齿",
    "\u2eef": "龙", "\u2ef0": "龙", "\u2ef1": "龟", "\u2ef2": "龟", "\u2ef3": "龟",
    # PDF font CMap glitches & non-standard CJK variants observed in BBDC exports
    "\u3b35": "胶",  # 㬵 -> 胶 (胶囊 / 胶水 / 橡胶 / 明胶)
    "\u6236": "户",  # 戶 -> 户 (账户 / 客户 / 租户 / 户外)
}

TIERS = ("T1", "T2", "T3", "T4")

TIER_META: dict[str, tuple[str, str]] = {
    "T1": ("冲 7.0 必稳基本盘", "极高频核心，保底 7.0 绝不能丢分"),
    "T2": ("冲 7.5 核心提分词", "6.5 → 7.5 分水岭，同义替换与精准输出主力"),
    "T3": ("冲 8.0+ 高阶精准词", "书面高分地道替换与深度长难句精读"),
    "T4": ("阅读拓展混眼熟", "只需在阅读语境中眼熟识义，无需花时间默写拼写"),
}

TIER_FREQ_LABEL: dict[str, str] = {
    "T1": "极高频",
    "T2": "高频",
    "T3": "高阶精准",
    "T4": "拓展认知",
}

MOD_SKILL: dict[str, str] = {
    "listening": "听音盲拼零失误 · 场景定位",
    "reading": "语境 2 秒再认核心义 · 不考默写",
    "writing": "拼写准确 + 书面搭配主动输出",
    "speaking": "自然词块张口调用 · 告别中式表达",
}

POS_TOKEN_PATTERN = (
    r"(?:phrv|usage|idm|collocation|phr|prep|vlink|suff|pref|abbr|modal|aux|det|"
    r"conj|pron|num|int|art|vt|vi|adj|adv|n|v)\."
)
GLUED_POS_RE = re.compile(rf"([\u4e00-\u9fff）)])({POS_TOKEN_PATTERN})")


# =============================================================================
# Spelling Variant Canonicalizer & Morphological Word-Family Engine
# =============================================================================

_EXPLICIT_UK_US_PAIRS: dict[str, str] = {
    "acclimatise": "acclimatize", "aluminium": "aluminum", "analyse": "analyze",
    "apologise": "apologize", "artefact": "artifact", "authorise": "authorize",
    "behaviour": "behavior", "catalogue": "catalog", "centre": "center",
    "cheque": "check", "colour": "color", "colour-blind": "color-blind",
    "cosy": "cozy", "counsellor": "counselor", "criticise": "criticize",
    "defence": "defense", "dialogue": "dialog", "distil": "distill",
    "easy-going": "easygoing", "emphasise": "emphasize", "endeavour": "endeavor",
    "enquire": "inquire", "enquiry": "inquiry", "enrol": "enroll",
    "enrolment": "enrollment", "epitomise": "epitomize", "familiarise": "familiarize",
    "favour": "favor", "favourable": "favorable", "favourite": "favorite",
    "fertilise": "fertilize", "fertiliser": "fertilizer", "fibre": "fiber",
    "flavour": "flavor", "foetus": "fetus", "fulfil": "fulfill",
    "fulfilment": "fulfillment", "generalise": "generalize",
    "generalisation": "generalization", "glamor": "glamour", "globalisation": "globalization",
    "harbour": "harbor", "harmonise": "harmonize", "honour": "honor", "humour": "humor",
    "industrialisation": "industrialization", "industrialise": "industrialize",
    "instil": "instill", "jeopardise": "jeopardize", "labour": "labor",
    "licence": "license", "manoeuvre": "maneuver", "marginalise": "marginalize",
    "marvellous": "marvelous", "maximise": "maximize", "meagre": "meager",
    "memorise": "memorize", "metre": "meter", "minimise": "minimize",
    "modernisation": "modernization", "modernise": "modernize", "mould": "mold",
    "neighbour": "neighbor", "neighbourhood": "neighborhood", "odour": "odor",
    "offence": "offense", "organise": "organize", "organisation": "organization",
    "paralyse": "paralyze", "penalise": "penalize", "plagiarise": "plagiarize",
    "plough": "plow", "polarise": "polarize", "practise": "practice",
    "prioritise": "prioritize", "programme": "program", "pulverise": "pulverize",
    "realise": "realize", "recognise": "recognize", "rumour": "rumor",
    "savour": "savor", "sceptical": "skeptical", "scrutinise": "scrutinize",
    "skilful": "skillful", "socialise": "socialize", "specialise": "specialize",
    "specialisation": "specialization", "stabilise": "stabilize", "storey": "story",
    "subsidise": "subsidize", "summarise": "summarize", "sympathise": "sympathize",
    "synchronise": "synchronize", "theatre": "theater", "tranquility": "tranquillity",
    "urbanisation": "urbanization", "utilise": "utilize", "utilisation": "utilization",
    "vapour": "vapor", "verbalise": "verbalize", "victimise": "victimize",
    "well-being": "wellbeing",
}
_EXPLICIT_US_UK_PAIRS: dict[str, str] = {v: k for k, v in _EXPLICIT_UK_US_PAIRS.items()}


def spelling_variants(w: str) -> set[str]:
    """Return British/American orthographic variants of a lowercase English word."""
    res = {w}
    if w in _EXPLICIT_UK_US_PAIRS:
        res.add(_EXPLICIT_UK_US_PAIRS[w])
    if w in _EXPLICIT_US_UK_PAIRS:
        res.add(_EXPLICIT_US_UK_PAIRS[w])
    if w.endswith("ise") and len(w) > 5:
        res.add(w[:-3] + "ize")
    elif w.endswith("ize") and len(w) > 5:
        res.add(w[:-3] + "ise")
    if w.endswith("ised") and len(w) > 6:
        res.add(w[:-4] + "ized")
    elif w.endswith("ized") and len(w) > 6:
        res.add(w[:-4] + "ised")
    if w.endswith("ising") and len(w) > 7:
        res.add(w[:-5] + "izing")
    elif w.endswith("izing") and len(w) > 7:
        res.add(w[:-5] + "ising")
    if w.endswith("isation") and len(w) > 8:
        res.add(w[:-7] + "ization")
    elif w.endswith("ization") and len(w) > 8:
        res.add(w[:-7] + "isation")
    if w.endswith("our") and len(w) > 4:
        res.add(w[:-3] + "or")
    elif w.endswith("or") and len(w) > 4:
        res.add(w[:-2] + "our")
    if w.endswith("logue"):
        res.add(w[:-2])
    elif w.endswith("log") and len(w) > 4:
        res.add(w + "ue")
    if w.endswith("tre") and len(w) > 4:
        res.add(w[:-2] + "er")
    elif w.endswith("ter") and len(w) > 4:
        res.add(w[:-2] + "re")
    if w.endswith("nce") and len(w) > 4:
        res.add(w[:-2] + "se")
    elif w.endswith("nse") and len(w) > 4:
        res.add(w[:-2] + "ce")
    if "ae" in w:
        res.add(w.replace("ae", "e"))
    if "oe" in w:
        res.add(w.replace("oe", "e"))
    return res


def _in_lexicon(w: str, lexicon: set[str]) -> bool:
    if w in lexicon:
        return True
    for var in spelling_variants(w):
        if var in lexicon:
            return True
    return False


_MORPH_SUFFIXES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("ically", ("ic", "ical", "y", "")),
    ("ationally", ("ate", "ation", "")),
    ("ation", ("ate", "e", "")),
    ("ition", ("ite", "e", "")),
    ("isation", ("ise", "ize", "e", "")),
    ("ization", ("ize", "ise", "e", "")),
    ("tional", ("tion", "te", "t")),
    ("sional", ("sion", "de", "se", "t")),
    ("ality", ("al", "e", "")),
    ("ility", ("ile", "le", "able", "ible", "")),
    ("ibility", ("ible", "e", "")),
    ("ability", ("able", "ate", "e", "")),
    ("iveness", ("ive", "e", "")),
    ("ment", ("", "e")),
    ("ness", ("", "e")),
    ("iness", ("y",)),
    ("tion", ("te", "t", "e", "")),
    ("sion", ("de", "se", "d", "t", "")),
    ("ance", ("ant", "e", "")),
    ("ence", ("ent", "e", "")),
    ("ancy", ("ant", "e", "")),
    ("ency", ("ent", "e", "")),
    ("able", ("", "e", "ate")),
    ("ible", ("", "e")),
    ("ical", ("ic", "y", "")),
    ("ative", ("ate", "e", "")),
    ("itive", ("ite", "e", "")),
    ("ive", ("", "e", "de")),
    ("ous", ("", "e")),
    ("ious", ("y", "e", "")),
    ("eous", ("", "e")),
    ("ful", ("", "e")),
    ("less", ("", "e")),
    ("ship", ("",)),
    ("hood", ("",)),
    ("ally", ("al", "ic", "")),
    ("ily", ("y",)),
    ("ly", ("", "le", "e")),
    ("ity", ("", "e")),
    ("ism", ("", "e")),
    ("ist", ("", "e", "y")),
    ("ise", ("", "e")),
    ("ize", ("", "e")),
    ("ify", ("", "e")),
    ("ary", ("", "e")),
    ("ory", ("", "e")),
    ("al", ("", "e")),
    ("ic", ("", "e", "y")),
    ("an", ("", "e")),
    ("ian", ("y", "e", "")),
    ("ant", ("", "e", "ate")),
    ("ent", ("", "e")),
    ("ing", ("", "e")),
    ("ied", ("y",)),
    ("ies", ("y",)),
    ("ed", ("", "e")),
    ("er", ("", "e")),
    ("or", ("", "e", "ate")),
    ("est", ("", "e")),
    ("es", ("", "e")),
    ("s", ("",)),
)

_MORPH_PREFIXES: tuple[str, ...] = (
    "over", "under", "inter", "super", "counter", "multi", "micro", "macro",
    "non", "dis", "mis", "out", "pre", "sub", "anti", "auto", "semi", "post",
    "un", "in", "im", "il", "ir", "re", "de", "co", "en", "em",
)


def derive_base_candidates(w: str) -> set[str]:
    """Generate morphological root/stem candidates for word-family resolution."""
    bases: set[str] = set()
    seeds = set(spelling_variants(w))
    pref_seeds: set[str] = set()
    for s in list(seeds):
        for pref in _MORPH_PREFIXES:
            if s.startswith(pref) and len(s) - len(pref) >= 4:
                rem = s[len(pref):]
                pref_seeds.add(rem)
                bases.add(rem)
    for s in seeds | pref_seeds:
        for suf, repls in _MORPH_SUFFIXES:
            if s.endswith(suf) and len(s) - len(suf) >= 3:
                stem = s[:-len(suf)]
                for rep in repls:
                    cand = stem + rep
                    if len(cand) >= 3:
                        bases.add(cand)
                        if (
                            not rep
                            and len(stem) >= 4
                            and stem[-1] == stem[-2]
                            and stem[-1] not in "aeiouls"
                        ):
                            bases.add(stem[:-1])
    expanded = set(bases)
    for b in list(bases):
        expanded.update(spelling_variants(b))
    expanded.discard(w)
    return expanded


# =============================================================================
# Coxhead Academic Word List (All 570 Headwords, Sublists 1-5 & 6-10)
# Guarantee: 100% of AWL headwords sit cleanly in T1 or T2 (NEVER buried in T4).
# =============================================================================

AWL_SUBLIST_1_5: set[str] = {
    # Sublist 1
    "analyse", "analyze", "approach", "area", "assess", "assume", "authority", "available", "benefit", "concept",
    "consist", "constitute", "context", "contract", "create", "data", "define", "derive", "distribute", "economy",
    "environment", "establish", "estimate", "evident", "export", "factor", "finance", "formula", "function", "identify",
    "income", "indicate", "individual", "interpret", "involve", "issue", "labour", "labor", "legal", "legislate", "major",
    "method", "occur", "percent", "period", "policy", "principle", "proceed", "process", "require", "research", "respond",
    "role", "section", "sector", "significant", "similar", "source", "specific", "structure", "theory", "vary",
    # Sublist 2
    "achieve", "acquire", "administrate", "administer", "affect", "appropriate", "aspect", "assist", "category", "chapter",
    "commission", "community", "complex", "compute", "conclude", "conduct", "consequent", "construct", "consume", "credit",
    "culture", "design", "distinct", "element", "equate", "evaluate", "feature", "final", "focus", "impact", "injure",
    "institute", "invest", "item", "journal", "maintain", "normal", "obtain", "participate", "perceive", "positive",
    "potential", "previous", "primary", "purchase", "range", "region", "regulate", "relevant", "reside", "resource",
    "restrict", "secure", "seek", "select", "site", "strategy", "survey", "text", "tradition", "transfer",
    # Sublist 3
    "alternative", "circumstance", "comment", "compensate", "component", "consent", "considerable", "constant", "constrain",
    "contribute", "convene", "coordinate", "core", "corporate", "correspond", "criteria", "criterion", "deduce", "demonstrate",
    "document", "dominate", "emphasis", "emphasise", "emphasize", "ensure", "exclude", "framework", "fund", "illustrate",
    "immigrate", "imply", "initial", "instance", "interact", "justify", "layer", "link", "locate", "maximise", "maximize",
    "minor", "negate", "outcome", "partner", "philosophy", "physical", "proportion", "publish", "react", "register", "rely",
    "remove", "scheme", "sequence", "sex", "shift", "specify", "sufficient", "task", "technical", "technique", "technology",
    "valid", "volume",
    # Sublist 4
    "access", "adequate", "annual", "apparent", "approximate", "attitude", "attribute", "civil", "code", "commit",
    "communicate", "concentrate", "confer", "contrast", "cycle", "debate", "despite", "dimension", "domestic", "emerge",
    "error", "ethnic", "goal", "grant", "hence", "hypothesis", "implement", "implicate", "impose", "integrate", "internal",
    "investigate", "job", "label", "mechanism", "obvious", "occupy", "option", "output", "overall", "parallel", "parameter",
    "phase", "predict", "principal", "prior", "professional", "project", "promote", "regime", "resolve", "retain", "series",
    "statistic", "statistics", "status", "stress", "subsequent", "sum", "summary", "undertake",
    # Sublist 5
    "academy", "academic", "adjust", "alter", "amend", "aware", "capacity", "challenge", "clause", "compound", "conflict",
    "consult", "contact", "decline", "discrete", "draft", "enable", "energy", "enforce", "entity", "equivalent", "evolve",
    "expand", "expose", "external", "facilitate", "fundamental", "generate", "generation", "image", "liberal", "licence",
    "license", "logic", "margin", "medical", "mental", "modify", "monitor", "network", "notion", "objective", "orient",
    "orientate", "perspective", "precise", "prime", "psychology", "pursue", "ratio", "reject", "revenue", "stable", "style",
    "substitute", "sustain", "symbol", "target", "transit", "transition", "trend", "version", "welfare", "whereas",
}

AWL_SUBLIST_6_10: set[str] = {
    # Sublist 6
    "abstract", "accurate", "acknowledge", "aggregate", "allocate", "assign", "attach", "author", "bond", "brief", "capable",
    "cite", "cooperate", "discriminate", "display", "diverse", "domain", "edit", "enhance", "estate", "exceed", "expert",
    "explicit", "federal", "fee", "flexible", "furthermore", "gender", "ignore", "incentive", "incidence", "incorporate",
    "index", "inhibit", "initiate", "input", "instruct", "intelligence", "interval", "lecture", "migrate", "minimum",
    "ministry", "motive", "neutral", "nevertheless", "overseas", "precede", "presume", "rational", "recover", "reveal",
    "scope", "subsidy", "tape", "trace", "transform", "transport", "underlie", "utilise", "utilize",
    # Sublist 7
    "adapt", "adult", "advocate", "aid", "channel", "chemical", "classic", "comprehensive", "comprise", "confirm", "contrary",
    "convert", "couple", "decade", "definite", "deny", "differentiate", "dispose", "dynamic", "eliminate", "empirical",
    "equip", "extract", "file", "finite", "foundation", "globe", "global", "grade", "guarantee", "hierarchy", "identical",
    "ideology", "infer", "innovate", "insert", "intervene", "isolate", "media", "mode", "paradigm", "phenomenon", "priority",
    "prohibit", "publication", "quote", "release", "reverse", "simulate", "sole", "somewhat", "submit", "successor", "survive",
    "thesis", "topic", "transmit", "ultimate", "unique", "visible", "voluntary",
    # Sublist 8
    "abandon", "accompany", "accumulate", "ambiguous", "append", "appendix", "appreciate", "arbitrary", "automate", "bias",
    "chart", "clarify", "commodity", "complement", "conform", "contemporary", "contradict", "crucial", "currency", "denote",
    "detect", "deviate", "displace", "drama", "eventual", "exhibit", "exploit", "fluctuate", "guideline", "highlight",
    "implicit", "induce", "inevitable", "infrastructure", "inspect", "intense", "manipulate", "minimise", "minimize",
    "nuclear", "offset", "paragraph", "plus", "practitioner", "predominant", "prospect", "radical", "random", "reinforce",
    "restore", "revise", "schedule", "tension", "terminate", "theme", "thereby", "uniform", "vehicle", "via", "virtual",
    "visual", "widespread",
    # Sublist 9
    "accommodate", "analogy", "anticipate", "assure", "attain", "behalf", "bulk", "cease", "coherent", "coincide", "commence",
    "compatible", "concurrent", "confine", "controversy", "converse", "device", "devote", "diminish", "distort", "duration",
    "erode", "ethic", "ethical", "format", "founded", "inherent", "insight", "integral", "intermediate", "manual", "mature",
    "mediate", "medium", "military", "minimal", "mutual", "norm", "overlap", "passive", "portion", "preliminary", "protocol",
    "qualitative", "refine", "relax", "restrain", "revolution", "rigid", "route", "scenario", "sphere", "subordinate",
    "supplement", "suspend", "team", "temporary", "trigger", "unify", "violate", "vision",
    # Sublist 10
    "adjacent", "albeit", "assemble", "collapse", "colleague", "compile", "conceive", "convince", "depress", "encounter",
    "enormous", "forthcoming", "incline", "integrity", "intrinsic", "invoke", "levy", "likewise", "nonetheless",
    "notwithstanding", "odd", "ongoing", "panel", "persist", "pose", "reluctant", "so-called", "straightforward", "undergo",
    "whereby",
}


# =============================================================================
# Curated Full A-Z IELTS Examiner Lexicons (4-Module Routing & Band Tiering)
# =============================================================================

# --- 1. LISTENING: Authentic IELTS Part 1-4 Spelling & Scene Vocabulary ---
LISTENING_T1_SET: set[str] = {
    # Renting, Housing & Facilities (Part 1)
    "accommodation", "apartment", "flat", "dormitory", "hostel", "cottage", "balcony", "corridor",
    "basement", "suburb", "outskirts", "furniture", "deposit", "rent", "rental", "tenant", "landlord",
    "mortgage", "heating", "plumbing", "ventilation", "insulation", "maintenance", "renovation",
    "garage", "courtyard", "household", "laundry", "lounge", "terrace", "vacancy", "vacant",
    "homestay", "residence", "resident", "residential", "lease", "neighbourhood",
    "check-in", "checkout", "check-up",
    # Campus, Study & Library (Part 2-3)
    "campus", "tuition", "scholarship", "semester", "trimester", "curriculum", "syllabus", "lecture",
    "lecturer", "seminar", "tutorial", "assignment", "dissertation", "thesis", "deadline", "certificate",
    "diploma", "graduate", "undergraduate", "postgraduate", "professor", "supervisor", "tutor",
    "coordinator", "library", "librarian", "laboratory", "cafeteria", "canteen", "auditorium",
    "gymnasium", "enrolment", "enroll", "registration", "register", "orientation", "attendance",
    "attend", "catalogue", "journal", "magazine", "newsletter", "brochure", "leaflet", "pamphlet",
    "booklet", "manual", "directory", "reference", "transcript", "photocopy", "questionnaire", "survey",
    "interview", "presentation", "feedback", "qualification", "qualified", "recommendation", "handout",
    "checklist", "internship", "faculty", "stationery", "staff", "personnel",
    # Booking, Office, Shopping & Finance (Part 1-2)
    "appointment", "reservation", "reserve", "reception", "receptionist", "confirmation", "confirm",
    "cancellation", "cancel", "membership", "subscription", "subscribe", "application", "applicant",
    "candidate", "participant", "volunteer", "colleague", "committee", "schedule", "timetable",
    "calendar", "itinerary", "agenda", "receipt", "invoice", "voucher", "coupon", "discount", "refund",
    "refundable", "budget", "salary", "allowance", "pension", "insurance", "cheque", "currency", "cash",
    "fare", "inquiry", "enquiry", "complaint", "guarantee", "warranty", "licence", "permit", "passport",
    "visa", "customs", "embassy", "immigration", "immigrant", "payment", "retail", "client", "shipment",
    "headquarters", "agency", "council", "accountant", "recruit", "recruitment", "bonus", "charity",
    "donation", "donate",
    # Travel, Transport & Map Directions (Part 1-2)
    "transport", "transportation", "commute", "commuter", "passenger", "luggage", "baggage", "suitcase",
    "backpack", "departure", "depart", "arrival", "arrive", "destination", "excursion", "expedition",
    "shuttle", "ferry", "tram", "bicycle", "pedestrian", "pavement", "footpath", "motorway", "tunnel",
    "bridge", "junction", "roundabout", "crossroad", "crossroads", "signpost", "entrance", "exit",
    "escalator", "elevator", "wheelchair", "parking", "harbour", "coast", "coastal", "island",
    "waterfront", "route", "location", "locate", "adjacent", "opposite", "horizontal", "vertical",
    "circular", "rectangular", "rectangle", "triangular", "diagonal", "parallel", "lane", "avenue",
    "intersection", "pathway", "platform", "terminal", "aisle",
    # Museum, Arts, Sports & Leisure (Part 1-2)
    "museum", "gallery", "exhibition", "exhibit", "display", "theatre", "stadium", "venue", "concert",
    "festival", "ceremony", "souvenir", "documentary", "broadcast", "commercial", "advertisement",
    "programme", "fitness", "badminton", "basketball", "volleyball", "marathon", "tournament",
    "championship",
    # Health, Food, Jobs & Core Part 4 Scene Spelling
    "clinic", "pharmacy", "ambulance", "emergency", "dentist", "surgeon", "surgery", "physician", "vet",
    "therapist", "therapy", "pharmacist", "nutritionist", "specialist", "symptom", "allergy", "allergic",
    "prescription", "nutrition", "nutrient", "vitamin", "protein", "vegetarian", "refreshment",
    "catering", "restaurant", "equipment", "facility", "instrument", "architect", "architecture",
    "photographer", "journalist", "historian", "mechanic", "carpenter", "plumber", "electrician",
    "consultant", "environment", "species", "habitat", "wildlife", "agriculture", "agricultural",
    "conservation", "recycle", "recycling", "temperature", "humidity", "humid", "tropical", "temperate",
    "climate", "altitude", "diameter", "radius", "capacity", "volume", "height", "depth", "width",
    "length", "distance", "average", "maximum", "minimum", "statistics", "percentage", "decade",
    "century", "fortnight", "annual", "seasonal", "temporary", "permanent", "optional", "compulsory",
    "mandatory", "available", "accessible", "crowded", "rural", "urban", "diagram", "layout",
    "january", "february", "wednesday", "thursday", "saturday", "september", "october", "november",
    "december", "autumn",
}

LISTENING_T2_SET: set[str] = {
    # Part 3-4 Academic Lecture & Extended Scene Spelling
    "accountancy", "accreditation", "acoustic", "adjoining", "advertiser", "aerobics", "amphibian",
    "amphibious", "analyst", "announcer", "anthropologist", "antibiotic", "antiseptic", "apparatus",
    "appliance", "apprenticeship", "aquarium", "arcade", "archaeologist", "archaeology", "archive",
    "artefact", "arthritis", "asthma", "astronaut", "astronomer", "astronomical", "astronomy",
    "attorney", "audience", "audition", "audio", "autobiography", "avalanche", "aviation", "bachelor",
    "badge", "bamboo", "banner", "barbecue", "barge", "battery", "beverage", "bibliography", "binoculars",
    "biography", "biologist", "biscuit", "bistro", "blueprint", "booth", "botany", "brand", "brew",
    "brewery", "brick", "broccoli", "bronchitis", "bronze", "browser", "bulletin", "bureau", "cabbage",
    "calcium", "calorie", "caption", "cargo", "carnival", "cartography", "castle", "cater", "cathedral",
    "cement", "centigrade", "ceramic", "cereal", "ceremonial", "chapel", "charcoal", "chart", "chemist",
    "cholesterol", "chorus", "cinematography", "circuit", "climatic", "clientele", "clinical",
    "cloakroom", "clockwise", "column", "comedian", "comedy", "commentary", "commentator", "compass",
    "compost", "concrete", "conservatory", "consulate", "container", "copper", "costume", "cotton",
    "counsel", "counsellor", "course", "craft", "crater", "cricket", "crockery", "cruise", "cucumber",
    "curry", "cylindrical", "dairy", "database", "dean", "decibel", "decoration", "delta", "dessert",
    "detergent", "detour", "diesel", "dietary", "digestive", "digital", "dock", "doctorate", "download",
    "drainage", "drought", "earthquake", "electrical", "electronic", "embankment", "encyclopedia",
    "engine", "equator", "erosion", "estuary", "excavate", "excavation", "extinction", "extracurricular",
    "fabric", "fertile", "fertiliser", "fiction", "fieldwork", "filter", "flashlight", "flask",
    "flexitime", "flood", "footwear", "forestry", "fossil", "fountain", "freight", "fungus", "gadget",
    "garlic", "generator", "geographical", "geological", "geology", "geometric", "geometry", "glacial",
    "glacier", "glossary", "goggles", "granite", "grassland", "gravel", "gravity", "greenhouse", "grid",
    "grocery", "harvest", "headline", "headphones", "helicopter", "helmet", "hemisphere", "herbal",
    "herbivore", "hike", "hinge", "hire", "hurricane", "hygiene", "hygienic", "immune", "infection",
    "inland", "installment", "insulate", "interface", "inventory", "irrigation", "keyboard", "landfill",
    "landform", "latitude", "lavatory", "lawyer", "leaseholder", "leather", "limestone", "linen",
    "livestock", "lobby", "lodger", "longitude", "mammal", "mangrove", "manor", "mansion", "marble",
    "maritime", "marsh", "meadow", "mechanical", "medication", "memorandum", "metal", "meteorology",
    "microphone", "microscope", "migrate", "migration", "migratory", "millennium", "mineral", "moist",
    "moisture", "monument", "municipality", "mushroom", "navigable", "navigation", "navigator", "nectar",
    "nitrogen", "nocturnal", "nutritional", "nutritious", "observatory", "onion", "optical",
    "optometrist", "orchard", "orchestra", "overdue", "overdraft", "oxygen", "package", "palace",
    "parliament", "password", "pastry", "pasture", "pavilion", "payable", "pedal", "pepper", "perfume",
    "perimeter", "pesticide", "petroleum", "physicist", "picnic", "pilot", "pitcher", "plaster",
    "plastic", "pollen", "pollinate", "porcelain", "portable", "portrait", "pottery", "poultry",
    "precipitation", "predator", "predatory", "prescribe", "prey", "printer", "probation", "processor",
    "prospectus", "prototype", "psychologist", "pulley", "pump", "quake", "quarantine", "quarry",
    "quotation", "quote", "ranger", "recruiter", "redevelopment", "referee", "refresher",
    "refurbishment", "rehearsal", "rehearse", "repertoire", "reptile", "resit", "restoration",
    "retailer", "retake", "roast", "robotic", "rubber", "sanctuary", "sandstone", "sanitary",
    "sanitation", "satellite", "scanner", "sculpture", "seafood", "section", "sediment", "sedimentary",
    "sewage", "shallow", "shorthand", "signature", "silk", "silt", "slogan", "software", "solar",
    "solicitor", "spacecraft", "specimen", "spectator", "spice", "spinach", "stainless", "statue",
    "steel", "steep", "stereo", "storey", "studio", "submarine", "subscriber", "subtropical", "surf",
    "swamp", "symphony", "tanker", "technician", "telegraph", "telescope", "terrain", "textile",
    "thermal", "thermometer", "thunderstorm", "tile", "timber", "topsoil", "transmitter", "treadmill",
    "trek", "troupe", "turbine", "turnover", "umbrella", "unfurnished", "utensil", "vaccination",
    "velocity", "velvet", "vertebrate", "vessel", "veterinarian", "veterinary", "vicinity", "vineyard",
    "virus", "volcano", "voltage", "voyage", "waterproof", "website", "wetland", "windscreen",
    "workaholic",
}

LISTENING_T3_SET: set[str] = {
    "acclimatise", "acclimatize", "aeration", "aeronautics", "aerospace", "auditory", "biometrics",
    "capsule", "condensation", "evaporation", "extinguisher", "germinate", "malnutrition", "megacity",
    "merchandising", "microscopic", "molecule", "molecular", "oxide", "radiate", "radiation",
    "reclamation", "salinity", "sensory", "subterranean", "sunburn", "topography", "vaporize",
    "waterborne",
}

# --- 2. WRITING: Active Essay Production (Task 1 & Task 2, Zero Concrete Clutter) ---
WRITING_T1_SET: set[str] = {
    # Band 6.5-7.0 Core Essay Verbs, Abstract Nouns, Evaluative Adjectives, Task 1 Trends & Connectors
    "academic", "achieve", "achievement", "address", "adopt", "advance", "advanced", "advantage",
    "affect", "analyse", "analysis", "approach", "argue", "argument", "assess", "assessment", "assist",
    "assistance", "attitude", "authority", "avoid", "balance", "ban", "beneficial", "benefit", "blame",
    "boost", "budget", "challenge", "citizen", "combine", "communicate", "communication", "community",
    "compare", "comparison", "compete", "competition", "competitive", "conclude", "conclusion",
    "conflict", "consequence", "consequently", "consider", "consideration", "consume", "consumer",
    "contrast", "contribute", "contribution", "cooperate", "cooperation", "corporation", "crime",
    "criminal", "critical", "criticise", "cultural", "culture", "debate", "decline", "decrease",
    "demand", "demonstrate", "despite", "destroy", "destruction", "develop", "developing",
    "development", "disadvantage", "disagree", "discipline", "discourage", "distribute", "distribution",
    "diverse", "diversity", "double", "dramatic", "dramatically", "drawback", "economic", "economy",
    "educate", "education", "educational", "effect", "effective", "effectively", "effectiveness",
    "efficiency", "efficient", "eliminate", "employ", "employee", "employer", "employment", "enable",
    "encourage", "enhance", "ensure", "enterprise", "equal", "equality", "equally", "essential",
    "establish", "evaluate", "evaluation", "evident", "evolve", "exceed", "expand", "expansion",
    "factor", "fair", "finance", "financial", "fluctuate", "freedom", "fund", "funding", "furthermore",
    "gap", "generate", "global", "govern", "government", "gradual", "gradually", "growth", "halve",
    "harmful", "harmony", "hence", "however", "impact", "implement", "important", "impose", "improve",
    "improvement", "income", "increase", "increasing", "increasingly", "independence", "independent",
    "indicate", "individual", "industry", "influence", "inform", "integrate", "interact", "interaction",
    "invest", "investment", "issue", "justice", "justify", "labour", "lack", "leadership", "legal",
    "limit", "limitation", "maintain", "major", "majority", "minority", "moderate", "moreover",
    "motivate", "motivation", "necessarily", "necessary", "necessity", "negative", "neglect", "opinion",
    "opportunity", "oppose", "opposition", "option", "overall", "overcome", "overlook", "participate",
    "participation", "particularly", "peak", "percent", "percentage", "perspective", "policy",
    "pollute", "pollution", "population", "positive", "poverty", "practical", "predict", "preserve",
    "prevent", "priority", "privacy", "problem", "prohibit", "promote", "promotion", "proportion",
    "proposal", "propose", "protect", "provide", "public", "punish", "rapid", "rate", "ratio",
    "realistic", "reasonable", "reduce", "reduction", "reform", "regulate", "regulation", "relevant",
    "rely", "require", "requirement", "responsibility", "responsible", "restrict", "restriction",
    "retain", "rise", "significant", "significantly", "similar", "similarly", "slight", "slightly",
    "social", "society", "solution", "solve", "specifically", "stable", "steadily", "steady", "steep",
    "strategy", "strengthen", "strict", "sufficient", "support", "sustain", "tackle", "tax",
    "teamwork", "technology", "tend", "tendency", "therefore", "threat", "threaten", "thus",
    "traditional", "transform", "trend", "triple", "unemployment", "unfair", "urban", "viewpoint",
    "vocational", "welfare", "whereas", "widespread", "workforce",
}

WRITING_T2_SET: set[str] = {
    # Band 7.5 High-ROI Academic Upgrades & Core Essay Collocation Vocabulary
    "abolish", "abundant", "abundance", "abuse", "accelerate", "accountability", "accountable",
    "accumulate", "accuracy", "accurate", "acknowledge", "adapt", "adaptable", "adaptation", "addict",
    "addiction", "adequate", "administer", "administration", "administrative", "admittedly",
    "advantageous", "adverse", "advocate", "affordability", "aggravate", "aggressive", "albeit",
    "alienate", "alienated", "alienation", "alleviate", "allocate", "allocation", "alternatively",
    "ambiguous", "ambition", "amend", "ample", "analogy", "analytical", "anticipate", "apparent",
    "arbitrary", "arguably", "ascribe", "aspiration", "assert", "assertion", "asset", "assimilate",
    "assimilation", "attainable", "attribute", "audit", "augment", "authorise", "authoritative",
    "automate", "autonomous", "autonomy", "bankrupt", "bankruptcy", "barrier", "benchmark", "bias",
    "biased", "biodiversity", "bolster", "breakthrough", "burden", "bureaucracy", "capability",
    "capable", "catastrophe", "catastrophic", "censor", "censorship", "civic", "clarify", "clarity",
    "coexist", "coexistence", "cognition", "cognitive", "coherence", "coherent", "cohesion", "cohesive",
    "collaborate", "collaboration", "collapse", "collective", "combat", "commit", "commitment",
    "committed", "commodity", "comparable", "comparative", "compatible", "compensate", "compensation",
    "competent", "competitiveness", "complement", "complementary", "complexity", "compliance", "comply",
    "comprehensive", "compromise", "concede", "conceive", "concession", "condemn", "condemnation",
    "confine", "conform", "conformity", "confront", "congested", "congestion", "consensus",
    "consequent", "conservative", "conserve", "considerable", "considerably", "consistency",
    "consistent", "consistently", "constrain", "constraint", "constructive", "consumerism",
    "consumption", "contaminant", "contaminate", "contamination", "contemporary", "contradict",
    "contradiction", "contributor", "controversial", "controversy", "conventional", "conversely",
    "conversion", "convert", "convey", "conviction", "cooperative", "coordinate", "coordinated", "core",
    "corporate", "correlation", "corrupt", "corruption", "counteract", "counterproductive",
    "credibility", "credible", "criteria", "criterion", "crucial", "cultivate", "cultivation", "curb",
    "curtail", "dedicate", "dedication", "deficiency", "deficit", "deforestation", "degradation",
    "degrade", "deliberate", "demographic", "denote", "dependence", "deplete", "depletion", "deprive",
    "derive", "deter", "deteriorate", "deterioration", "determinant", "deterrence", "detrimental",
    "devastate", "devastating", "deviate", "deviation", "differentiate", "dilemma", "diminish",
    "disapprove", "disaster", "disastrous", "disclosure", "discriminate", "discrimination",
    "disempower", "dismantle", "dismiss", "disparity", "displace", "disposal", "dispute", "disrupt",
    "disruption", "disruptive", "dissatisfied", "distinction", "distinct", "distinctive", "distinguish",
    "distort", "distortion", "diversify", "domain", "dominant", "dominate", "drastic", "dwindle",
    "eco-friendly", "ecological", "ecology", "economical", "ecosystem", "elevate", "eligible", "elite",
    "embrace", "emission", "emit", "empower", "endeavour", "endorse", "enforce", "enforced",
    "enforcement", "enormous", "entrepreneur", "entrepreneurial", "environmental", "equity",
    "equivalent", "eradicate", "erode", "escalate", "essentially", "ethical", "ethic", "exacerbate",
    "excessive", "exclusively", "expenditure", "explicit", "exploit", "exploitation", "exploitative",
    "extensive", "facilitate", "feasible", "federal", "fiscal", "flexibility", "flexible", "flourish",
    "fluctuation", "foremost", "formulate", "forthcoming", "foster", "foundation", "fraction",
    "fragile", "framework", "fulfil", "fundamental", "generalisation", "generalise", "generational",
    "globalisation", "governance", "guideline", "harmonious", "harmonize", "hazard", "hazardous",
    "heritage", "high-tech", "highlight", "hinder", "hindrance", "hostile", "hostility", "humane",
    "humanitarian", "identical", "illiteracy", "imbalance", "immense", "impair", "impartial", "impede",
    "imperative", "implementation", "implication", "implicit", "imply", "inaccurate", "inadequacy",
    "inadequate", "incentive", "incentivize", "inclusion", "inclusive", "incompatible", "incorporate",
    "indicator", "indispensable", "induce", "industrialisation", "industrialise", "ineffective",
    "inefficiency", "inefficient", "inequality", "inescapable", "inevitable", "inevitably", "inflate",
    "inflation", "influential", "infrastructure", "infringe", "inherent", "inhibit", "initiate",
    "initiative", "innovate", "innovation", "innovative", "insight", "insightful", "insignificant",
    "instability", "instrumental", "insufficient", "intact", "integral", "integration", "integrity",
    "intellectual", "intensify", "intensity", "intensive", "interdependent", "interfere",
    "interrelationship", "intervene", "intervention", "intrinsic", "investigate", "invoke",
    "ironically", "irrational", "irrelevant", "isolate", "isolated", "jeopardise", "large-scale",
    "largely", "lawful", "legacy", "legislation", "legislative", "legitimacy", "legitimate", "lessen",
    "levy", "liability", "liberal", "liberty", "likewise", "literacy", "literate", "livelihood",
    "longevity", "mainstream", "manipulate", "manipulative", "marginal", "marginally", "marginalise",
    "marked", "markedly", "massive", "materialistic", "maximise", "mechanism", "merely", "merit",
    "methodology", "minimal", "minimise", "misuse", "mitigate", "moderation", "modernisation",
    "modernise", "modify", "monetary", "monitor", "monopoly", "moral", "morality", "mortality",
    "multinational", "mutual", "negligible", "neutral", "nevertheless", "nonetheless", "notable",
    "notably", "noticeable", "nurture", "obesity", "objection", "obligation", "obsolete", "obstacle",
    "offset", "ongoing", "optimal", "outdated", "outnumber", "outperform", "outstanding", "outweigh",
    "overestimate", "overwhelming", "overview", "paradox", "parental", "penalize", "penalty",
    "perceive", "perception", "perpetuate", "perseverance", "persist", "persistence", "persistent",
    "pervasive", "phenomenon", "plateau", "plausible", "plummet", "plunge", "popularize", "pragmatic",
    "precise", "precisely", "precision", "predominant", "predominantly", "prejudice", "prevail",
    "prevalence", "prevalent", "preventative", "primarily", "principal", "prior", "prioritise",
    "privilege", "privileged", "productive", "productivity", "profitable", "profound", "progressive",
    "progressively", "prohibition", "prolonged", "prominent", "prompt", "prone", "proposition",
    "prospect", "prosper", "prosperity", "prosperous", "psychological", "publicity", "publicize",
    "publicly", "pursue", "radical", "rational", "rationale", "recession", "reconcile", "rectify",
    "refine", "refinement", "rehabilitate", "rehabilitation", "reinforce", "reinforcement", "relevance",
    "reliance", "relieve", "remedy", "removal", "renew", "renewable", "renewal", "repercussion",
    "resilience", "resilient", "resistant", "resolve", "resort", "respectively", "restrain",
    "restraint", "retention", "revise", "rigid", "rigorous", "rigorously", "robust", "safeguard",
    "scarce", "scarcity", "sceptical", "sedentary", "self-esteem", "self-sufficient", "severely",
    "shrink", "signify", "simultaneous", "simultaneously", "slump", "soar", "solar-powered", "sole",
    "solely", "sophisticated", "specialise", "specialisation", "specialized", "spur", "stabilise",
    "stability", "stagnate", "stance", "statistical", "statistically", "stem", "stereotype", "stimulate",
    "strategic", "striking", "stringent", "strive", "subordinate", "subsequent", "subsequently",
    "subsidise", "subsidy", "substantial", "substantially", "subtle", "sufficiently", "supplement",
    "supplementary", "suppress", "suppression", "surge", "surpass", "surveillance", "susceptible",
    "sustainability", "sustainable", "systematic", "taxation", "tension", "thereby", "thorough",
    "thrive", "thriving", "toxic", "transformation", "transition", "transitional", "transparency",
    "transparent", "trigger", "ultimately", "unbiased", "unconventional", "underestimate", "underlie",
    "underlying", "undermine", "underpin", "undertake", "undoubtedly", "unethical", "unify", "uniform",
    "unintended", "unity", "unpredictable", "unrealistic", "unreasonable", "unsustainable",
    "up-to-date", "urbanisation", "urge", "urgency", "urgent", "urgently", "utilisation", "utilise",
    "utilization", "variable", "vast", "vastly", "viability", "viable", "violate", "violation",
    "virtually", "voluntary", "vulnerability", "vulnerable", "warrant", "well-being", "whereby",
    "yield",
}

WRITING_T3_SET: set[str] = {
    # Band 8.0+ Nuanced Precision Essay Vocabulary (0 AWL headwords so 100% AWL stays in T1/T2!)
    "abate", "abridge", "affluence", "affluent", "aggravation", "allege", "allotment", "altruistic",
    "ambiguity", "ameliorate", "analogous", "annul", "antiquated", "apportion", "appraisal",
    "appreciable", "assailable", "attest", "attrition", "autocratic", "avow", "baleful", "benevolence",
    "benevolent", "bilateral", "brunt", "burgeon", "catalyst", "cautionary", "censure", "circumscribe",
    "circumvent", "coalesce", "collateral", "commensurate", "commercialisation", "commonplace",
    "concord", "concur", "condone", "conduce", "conducive", "consolidate", "consolidation",
    "conspicuous", "constancy", "constituency", "constituent", "contend", "contingent", "contrived",
    "corroborate", "cosmopolitan", "culminate", "cumulative", "dearth", "deceptive", "decisive", "deem",
    "degenerate", "degeneration", "deleterious", "delinquency", "delinquent", "demerit", "detriment",
    "devaluation", "devalue", "deviance", "deviant", "devoid", "differentiation", "discrepancy",
    "discretion", "disharmony", "disillusion", "disillusionment", "disparage", "disparate",
    "disproportionate", "disreputable", "disseminate", "dissemination", "dissent", "dissonant",
    "divergence", "divergent", "doctrine", "dogma", "dubious", "edify", "elicit", "elucidate",
    "elusive", "embark", "embezzlement", "embody", "eminent", "emulate", "emulation", "enact",
    "encroach", "encumber", "enfranchise", "enfranchisement", "engender", "enlighten", "ensue",
    "entail", "entitle", "entrench", "ephemeral", "epitomise", "erratic", "erroneous", "estrange",
    "exacerbation", "exemplify", "exempt", "exert", "exhaustive", "exorbitant", "expedite", "extol",
    "extravagance", "extravagant", "extrinsic", "fallacy", "far-reaching", "fickle", "forfeit",
    "forgo", "formative", "formidable", "fraught", "fruitful", "fruitless", "futile", "gratuitous",
    "hamper", "haphazard", "heterogeneous", "hitherto", "holistic", "holistically", "homogeneous",
    "hypothetical", "imminent", "imperil", "impetus", "implausible", "impotent", "impoverish",
    "impoverished", "imprecise", "inalienable", "inaugural", "inaugurate", "inauguration",
    "incapacitate", "incendiary", "inclination", "incongruity", "incongruous", "inculcate", "incur",
    "indemnify", "inducement", "inference", "inferior", "inferiority", "infiltrate", "infiltration",
    "inflict", "infliction", "ingenuity", "inhumane", "inhumanity", "iniquity", "innate", "insidious",
    "insularity", "insurmountable", "interplay", "intractable", "intricate", "intrinsically",
    "intrusion", "intuitive", "inundate", "invalid", "invaluable", "inviolability", "inviolable",
    "invulnerable", "irresistible", "irrevocable", "jargon", "judicious", "lament", "latent", "lax",
    "legitimately", "legitimize", "leniency", "lenient", "lethal", "liable", "libel", "looming",
    "lucrative", "malevolent", "malicious", "malleable", "manifest", "meagre", "meritocracy",
    "microcosm", "militant", "misconstrue", "monumental", "moribund", "mundane", "necessitate",
    "niche", "noteworthy", "notoriety", "notorious", "notoriously", "noxious", "obscure", "obscurity",
    "obstruct", "obviate", "omnipresent", "onslaught", "opaque", "opaqueness", "optimum", "opulence",
    "opulent", "orthodox", "orthodoxy", "ostensibly", "outlaw", "overexploit", "overgraze", "overrate",
    "overshadow", "painstaking", "palpable", "paradoxically", "paramount", "parity", "patronage",
    "perilous", "peripheral", "periphery", "pernicious", "perpetrate", "perpetual", "perquisite",
    "persuasive", "pertinent", "petty", "pivotal", "plausibility", "pliable", "polarise", "populace",
    "precarious", "precedent", "precipitate", "preclude", "predicament", "predispose", "predisposition",
    "prerequisite", "presuppose", "pretension", "pretentious", "probity", "proclaim", "proclamation",
    "profligate", "profusion", "prohibitive", "proliferate", "proliferation", "prominence", "propagate",
    "propagation", "propel", "propensity", "prospective", "provenance", "prowess", "proximity",
    "quandary", "questionable", "quota", "ramification", "rampant", "recalcitrant", "reciprocate",
    "recourse", "redress", "redundancy", "redundant", "regressive", "reign", "reinstate",
    "reinvigorate", "reiterate", "relentless", "relinquish", "remnant", "remuneration", "repatriate",
    "replenish", "replenishment", "reprehensible", "reputable", "requisite", "requisition", "resent",
    "resurgence", "retaliate", "retrenchment", "revitalize", "revoke", "rhetoric", "righteous",
    "rivalry", "rudimentary", "ruthless", "ruthlessly", "salient", "sanction", "scanty", "scrutinise",
    "scrutiny", "scrupulous", "seclusion", "secrecy", "segregate", "segregated", "segregation",
    "sentient", "skew", "solidarity", "solidify", "sophistication", "spurious", "squander", "stagnant",
    "standpoint", "standstill", "stark", "statutory", "stigma", "stipulate", "stringency", "subjugate",
    "substantiate", "succumb", "suffice", "sufficiency", "superficial", "superfluous", "superintend",
    "superior", "supersede", "supposition", "surmount", "susceptibility", "sweeping", "synthesis",
    "tacit", "taint", "tangible", "tangibly", "tantamount", "tenable", "tenuous", "timely", "token",
    "transcend", "transient", "treatise", "trifling", "trivial", "trivialize", "turbulent",
    "ubiquitous", "ubiquity", "ulterior", "unanimity", "unanimous", "unanimously", "unauthorised",
    "unconditional", "unequivocal", "unfavorable", "unhindered", "unilateral", "unobtrusive",
    "unparalleled", "unprecedented", "unprejudiced", "unresolved", "unsolvable", "untenable",
    "unwarranted", "unyielding", "utilitarian", "vehement", "venerate", "verbatim", "vested",
    "victimise", "virtuous", "volatile", "wholly",
}

# --- 3. SPEAKING: Authentic Spoken English, Emotions, Personality & Lifestyle ---
SPEAKING_T1_SET: set[str] = {
    "absolutely", "active", "actually", "admire", "adventure", "affordable", "amaze", "amazing",
    "ambitious", "amuse", "angry", "annoy", "annoyed", "annoying", "anxious", "apologise", "appreciate",
    "atmosphere", "awesome", "awful", "barely", "basically", "bored", "boring", "bother", "brave",
    "bright", "brilliant", "busy", "calm", "careless", "casual", "celebrate", "celebration",
    "celebrity", "character", "cheer", "cheerful", "childhood", "clever", "coincidence", "comfort",
    "comfortable", "companion", "complain", "confidence", "confident", "congratulate", "convenience",
    "convenient", "convince", "cope", "cosy", "courage", "creative", "cuisine", "curiosity", "curious",
    "decent", "definitely", "delight", "desire", "disappointed", "disappointing", "disappointment",
    "discover", "disturb", "distract", "eager", "easy-going", "energetic", "enjoy", "enjoyable",
    "entertain", "entertainment", "enthusiasm", "enthusiastic", "eventually", "excellent", "excite",
    "excited", "excitement", "exciting", "explore", "extremely", "fairly", "familiar", "famous",
    "fantastic", "fashion", "fashionable", "favourite", "flavour", "forget", "forgive", "fortunately",
    "frankly", "frequent", "frequently", "friendly", "frightened", "funny", "gather", "gathering",
    "generous", "generally", "glad", "grateful", "happy", "hardly", "helpful", "hesitate", "hobby",
    "holiday", "honest", "honestly", "hopeful", "horrible", "host", "humble", "humour", "imagine",
    "immediately", "impress", "impression", "impressive", "incredible", "incredibly", "interesting",
    "interrupt", "jealous", "joy", "keen", "kind", "landscape", "lazy", "leisure", "literally",
    "lively", "lonely", "lovely", "luck", "lucky", "mature", "memory", "messy", "modest", "mood",
    "naturally", "neat", "neighbour", "nervous", "nice", "normally", "obviously", "occasion",
    "occasional", "occasionally", "optimistic", "ordinary", "organised", "outgoing", "passionate",
    "pastime", "patience", "patient", "peaceful", "personality", "personally", "persuade",
    "pessimistic", "pleasure", "polite", "popular", "prefer", "pretty", "proud", "punctual", "quiet",
    "quite", "rare", "rarely", "rather", "recall", "recreation", "relax", "relaxation", "relaxed",
    "relaxing", "remember", "remind", "respect", "routine", "rude", "satisfaction", "satisfy",
    "scenery", "seldom", "shy", "simple", "sincere", "smart", "snack", "spacious", "strange", "stress",
    "stressed", "stressful", "struggle", "stubborn", "super", "surprise", "surprised", "surprisingly",
    "sweet", "talented", "teenager", "terrible", "thankful", "thoughtful", "tidy", "tired", "totally",
    "treat", "typical", "typically", "uncomfortable", "unfortunately", "unforgettable", "unusual",
    "usually", "vacation", "warm", "weekend", "weird", "welcome", "willing", "wonder", "wonderful",
    "worry", "worried", "worthwhile", "youngster",
}

SPEAKING_T2_SET: set[str] = {
    "accomplish", "acquaintance", "adolescence", "adolescent", "adore", "adventurous", "agitation",
    "all-round", "ambience", "anecdote", "anniversary", "appetite", "approachable", "arrogance",
    "arrogant", "aspire", "aspirational", "astonish", "astound", "astounding", "attentive",
    "attractive", "awkward", "bicker", "bizarre", "blossom", "bond", "bothersome", "breathtaking",
    "breeze", "bustling", "captivate", "caring", "caution", "cautious", "chaotic", "charm", "charming",
    "chat", "cherish", "childish", "chill", "clumsy", "comforting", "compassionate", "conquer",
    "considerate", "console", "courageous", "crave", "crazy", "creativity", "daunting", "dazzle",
    "delicacy", "delighted", "delightful", "demanding", "dependable", "depress", "depression",
    "desperate", "determination", "determined", "discourteous", "disgust", "disgusting",
    "disrespectful", "draining", "dreadful", "dream", "embarrass", "embarrassed", "embarrassing",
    "emotional", "emotionally", "empathy", "enthusiast", "envious", "envy", "exceptional", "exhaust",
    "exhausted", "exhausting", "exhaustion", "exhilaration", "extrovert", "fabulous", "fancy",
    "fantastically", "fantasy", "fascinate", "fascinating", "fatigue", "fitting", "fond", "frustrate",
    "frustrating", "frustration", "fulfillment", "fulfilling", "genuine", "gifted", "glamor",
    "glorious", "gorgeous", "gossip", "grand", "gratify", "grim", "gripping", "grudge", "habitual",
    "handy", "hangout", "hassle", "heartless", "hectic", "hilarious", "homesick", "honour", "hopeless",
    "horrify", "horror", "hospitable", "hospitality", "hug", "hum", "imaginative", "imagination",
    "immature", "impatient", "impolite", "inconvenience", "indulge", "innocent", "insecure",
    "insecurity", "inspiration", "inspirational", "inspire", "inspiring", "intrigue", "intriguing",
    "introvert", "irritate", "irritating", "irritation", "laid-back", "lavish", "lifelike", "lifestyle",
    "loyalty", "loyal", "luxury", "magic", "magnificent", "marvel", "marvellous", "mediocre",
    "memorable", "mentor", "milestone", "mingle", "miserable", "mock", "motivating", "naive", "nasty",
    "nerve", "nightmare", "nostalgic", "novelty", "obsessed", "obsession", "obsessive", "odd", "oddly",
    "offend", "offensive", "optimism", "overpriced", "overwhelmed", "pamper", "panic", "passion",
    "peculiar", "pessimism", "picturesque", "pleasant", "praise", "pretend", "pricey", "procrastinate",
    "promising", "punctuality", "punctually", "quarrel", "recharge", "recreational", "refresh",
    "refreshing", "regret", "regretful", "rejuvenate", "rejuvenating", "reluctant", "remarkable",
    "reunion", "reunite", "rewarding", "ridiculous", "roam", "romance", "rubbish", "sadden", "savour",
    "scare", "scenic", "scorching", "selfish", "sensible", "sensitive", "sensitivity", "sentimental",
    "sibling", "siesta", "sincerely", "skilful", "sociable", "socialise", "solitary", "solitude",
    "sorrow", "specialty", "spectacular", "splendid", "spontaneous", "spot", "stroll", "stunning",
    "stylish", "superb", "supportive", "sympathetic", "sympathise", "sympathy", "tedious", "temper",
    "temperament", "tempt", "temptation", "tense", "terrific", "terrify", "thrifty", "thrill",
    "thrilled", "thrilling", "timid", "timidity", "tolerant", "tranquil", "tranquility", "treasure",
    "tremendous", "trendy", "tricky", "trustworthy", "unattractive", "unbeatable", "uncommon",
    "unconcerned", "unpleasant", "untrustworthy", "unwind", "upset", "upbeat", "vibe", "vibrant",
    "vintage", "vitality", "vivid", "wander", "welcoming", "wise", "witty",
}

SPEAKING_T3_SET: set[str] = {
    "accustom", "accustomed", "advisable", "alluring", "assertive", "assertiveness", "audacious",
    "bewilder", "bewildering", "boast", "charismatic", "close-knit", "consolation", "dispiriting",
    "down-to-earth", "eccentric", "eccentricity", "empathetic", "excusable", "exuberant", "fast-paced",
    "gregarious", "hands-on", "heartwarming", "hesitation", "idyllic", "inoffensive", "inviting",
    "knack", "light-hearted", "loath", "meticulous", "monotonous", "narrow-minded", "open-minded",
    "outlandish", "overrated", "plush", "practically", "promptly", "rarity", "rejoice",
    "self-conscious", "sensation", "sensational", "serene", "thought-provoking", "unassuming",
    "underrated", "unpretentious", "well-rounded", "whimsical",
}

# --- 4. READING: Full A-Z Balanced Core Academic Reading Sets ---
READING_T1_SET: set[str] = {
    # Band 6.5-7.0 Ultra-High-Frequency Academic Reading Core & AWL Sublists 1-5 (full A-Z)
    "ability", "absent", "absolute", "absorb", "abstract", "academy", "accept", "acceptable", "access",
    "account", "acquire", "action", "addition", "additional", "adjust", "admit", "adult", "agent",
    "agree", "aid", "alter", "ancient", "announce", "appear", "appearance", "apply", "appoint",
    "appropriate", "approval", "approve", "approximate", "area", "arise", "arrange", "arrangement",
    "article", "artificial", "aspect", "assume", "attach", "attempt", "attention", "attract",
    "attraction", "author", "automatic", "aware", "awareness", "award",
    "background", "band", "bar", "base", "basic", "basis", "behave", "behaviour", "belief", "believe",
    "belong", "beyond", "biological", "board", "border", "brief", "broad", "broken", "business",
    "calculate", "capacity", "capture", "career", "carry", "case", "category", "cause", "cell",
    "central", "chance", "change", "channel", "chapter", "charge", "chemical", "chief", "choice",
    "circle", "circumstance", "civil", "civilization", "claim", "classic", "classify", "clear", "code",
    "cold", "collect", "collection", "combine", "comment", "commerce", "commission", "commit",
    "common", "company", "complex", "component", "compose", "compound", "concentrate", "concept",
    "concern", "concerned", "concrete", "condition", "conduct", "conference", "confidence", "conflict",
    "confuse", "confused", "confusion", "connect", "connection", "conscious", "conserve", "consist",
    "constant", "constitute", "construct", "construction", "consult", "contact", "contain", "content",
    "context", "continue", "contract", "control", "convention", "convert", "convey", "copy", "cost",
    "couple", "cover", "create", "creation", "credit", "crisis", "crop", "current", "cycle",
    "damage", "data", "deal", "decade", "decide", "decision", "defend", "defence", "define",
    "definition", "definite", "degree", "delay", "deliver", "delivery", "depend", "dependent", "depth",
    "derive", "describe", "description", "design", "designed", "designer", "detail", "detect",
    "determine", "device", "differ", "difference", "different", "dimension", "direct", "direction",
    "disappear", "discover", "discovery", "discuss", "discussion", "disease", "distance", "distant",
    "divide", "division", "document", "domestic", "draft", "drop", "due", "dynamic",
    "earth", "edge", "edit", "element", "elementary", "emerge", "emotion", "end", "energy", "engage",
    "entire", "entirely", "entity", "equation", "era", "error", "escape", "essay", "estimate", "event",
    "eventual", "evidence", "exact", "exactly", "examination", "examine", "example", "excess",
    "exchange", "exclude", "exist", "existence", "expand", "expect", "expectation", "expense",
    "expensive", "experience", "experienced", "experiment", "expert", "explain", "exploration",
    "explore", "export", "expose", "exposure", "express", "expression", "extend", "extension",
    "extent", "external", "extinct", "extra", "extract", "extraordinary", "extreme",
    "factual", "fade", "faith", "fall", "fault", "favour", "feature", "feed", "female", "figure",
    "final", "finish", "fix", "fixed", "flaw", "flexible", "flow", "focus", "food", "force",
    "forecast", "foreign", "form", "formal", "format", "formation", "former", "formula", "found",
    "frame", "fuel", "function",
    "gain", "gap", "gender", "general", "generation", "genetic", "given", "globe", "goal", "goods",
    "grain", "grant", "grasp", "greatly", "grow", "guidance",
    "habit", "handle", "harsh", "heal", "health", "healthy", "hide", "historic", "historical",
    "horizon", "hot", "humanity",
    "idea", "ideal", "identify", "identity", "ignore", "illegal", "illustrate", "image", "imitate",
    "immediate", "immigrate", "impact", "imply", "import", "important", "income", "index",
    "individual", "initial", "initially", "initiate", "injure", "input", "insert", "insist", "inspect",
    "install", "institute", "institution", "instruct", "instruction", "intelligence", "intelligent",
    "intend", "intense", "intention", "interest", "interior", "internal", "interpret",
    "interpretation", "interval", "introduce", "introduction", "involve", "involved", "involvement",
    "iron", "issue", "item",
    "job", "join", "joint", "judgment", "knowledge", "label", "launch", "law", "layer", "lead",
    "level", "likely", "link", "literature", "load", "loan", "local", "logic", "logical", "loose",
    "lower",
    "main", "mainly", "male", "manage", "management", "manufacture", "margin", "mark", "market",
    "mass", "master", "match", "material", "mean", "meaningful", "means", "meanwhile", "measure",
    "media", "medical", "medium", "melt", "mental", "mention", "method", "mild", "military", "minor",
    "mixture", "mobile", "mode", "modern", "modify", "moral", "motion", "motive", "mount", "multiple",
    "multiply",
    "national", "native", "natural", "nature", "nerve", "network", "normal", "notion", "nuclear",
    "number", "numerous", "object", "objective", "observation", "observe", "obtain", "obvious",
    "occupation", "occupy", "occur", "offer", "operate", "operation", "opinion", "order", "organ",
    "organic", "organism", "organization", "organize", "orient", "origin", "original", "originate",
    "otherwise", "outcome", "outline", "output", "overseas", "oversee", "overweight", "owe",
    "pack", "parameter", "particle", "particular", "pattern", "perform", "performance", "period",
    "permission", "permit", "personal", "phase", "physical", "picture", "plain", "plan", "plant",
    "plate", "plus", "point", "portion", "position", "possess", "postpone", "potential", "power",
    "practice", "precede", "predictable", "prediction", "preference", "preparation", "prepare",
    "presence", "present", "president", "pressure", "previous", "price", "primary", "prime",
    "principle", "private", "probability", "probable", "procedure", "proceed", "process", "produce",
    "product", "production", "profession", "professional", "profile", "profit", "progress", "project",
    "promise", "proof", "property", "protect", "provided", "provision", "public", "purchase",
    "purpose", "puzzle",
    "quality", "quantity", "random", "range", "rank", "ratio", "raw", "reach", "react", "reaction",
    "real", "realise", "rear", "receive", "recent", "recognise", "recognize", "recognition", "recover",
    "recovery", "recycle", "refer", "reflect", "refuse", "regard", "region", "regional", "reject",
    "relate", "relation", "relationship", "relative", "relatively", "release", "relevant", "reliable",
    "relief", "religion", "religious", "remain", "remark", "remote", "remove", "replace", "report",
    "represent", "representative", "reproduce", "reproduction", "request", "rescue", "research",
    "resemble", "resign", "resist", "resistance", "resource", "respond", "response", "restore",
    "result", "resume", "reveal", "revenue", "reverse", "review", "revolution", "reward", "right",
    "rise", "risk", "role", "route", "ruin", "rule",
    "safety", "sample", "save", "scale", "scan", "scheme", "science", "scientific", "scope", "score",
    "screen", "seal", "secret", "sector", "secure", "security", "seek", "segment", "select",
    "selection", "senior", "separate", "sequence", "series", "serve", "service", "session", "settle",
    "settlement", "severe", "shade", "shake", "shape", "share", "sharp", "shift", "shortage", "show",
    "signal", "significance", "similar", "simple", "simplify", "site", "situation", "skill", "slight",
    "smooth", "solid", "solution", "sort", "sound", "source", "spare", "special", "specific",
    "specify", "speed", "spend", "split", "spread", "stage", "standard", "start", "state", "statement",
    "statistic", "status", "steel", "step", "stock", "strain", "stress", "stretch", "strike", "strong",
    "structure", "study", "style", "subject", "submit", "subsequent", "substitute", "succeed",
    "success", "suffer", "suggest", "suitable", "summarise", "summary", "supply", "suppose", "surface",
    "surround", "surroundings", "survey", "survival", "survive", "switch", "symbol", "system",
    "tackle", "target", "task", "technical", "technique", "temporary", "tend", "tense", "tension",
    "text", "theory", "think", "throughout", "tiny", "tool", "top", "topic", "total", "tough", "trace",
    "track", "trade", "tradition", "train", "transfer", "transform", "transition", "translate",
    "transmit", "trap", "treatment", "trial", "trick", "trigger", "trust", "tube", "tune", "twist",
    "type", "typical",
    "ultimate", "unaware", "uncertainty", "uncover", "underground", "underline", "underneath",
    "understandable", "understanding", "underwater", "unexpected", "union", "unique", "unite",
    "universal", "universe", "upper", "use", "useful", "valid", "valuable", "value", "variation",
    "variety", "various", "vary", "vehicle", "version", "view", "viewpoint", "violence", "violent",
    "virtual", "visible", "vision", "visual", "vital", "volume", "wage", "waste", "way", "weaken",
    "weakness", "wealth", "wealthy", "weigh", "willing", "willingness", "withdraw", "witness", "work",
    "worldwide", "wrap", "zone",
}

READING_T2_SET: set[str] = {
    # Band 7.0-7.5 Core Academic Reading Vocabulary & AWL Sublists 6-10 (full A-Z)
    "abandon", "absurd", "acclaim", "acclaimed", "accompany", "accord", "accuse", "acid", "activate",
    "acute", "admission", "alarm", "alert", "alike", "amateur", "angle", "announcement", "apart",
    "artistic", "assemble", "assembly", "attack", "automatically", "bargain", "bare", "battle",
    "behalf", "beneath", "besides", "betray", "bid", "bind", "blend", "block", "bold", "bond", "boom",
    "bound", "boundary", "branch", "breakdown", "breed", "briefly", "bulk", "bully", "bullying",
    "burst", "bury", "bypass", "campaign", "cap", "casualty", "cease", "chamber", "chaos", "charter",
    "chronological", "chronic", "circulation", "cite", "classical", "classification", "clause",
    "cleanse", "clue", "cluster", "coincide", "collective", "collision", "colony", "combination",
    "command", "commence", "compact", "compartment", "compel", "compile", "complete", "completely",
    "completion", "complicate", "complicated", "composition", "comprehend", "comprehension",
    "compress", "comprise", "compute", "conceal", "condense", "confess", "confidential", "confine",
    "congress", "conquer", "consent", "constitution", "consultation", "contest", "continent",
    "continental", "contrary", "convict", "coral", "correspond", "corrode", "cosmic", "cosmetics",
    "countless", "counter", "counterpart", "coverage", "creature", "critic", "crude", "cruel",
    "crystal", "curve", "customary", "cylinder", "dealer", "debris", "decay", "deceive", "declaration",
    "declare", "decorate", "dedicate", "deduce", "defeat", "defendant", "delegate", "delicate",
    "democracy", "democratic", "dense", "density", "deny", "department", "depict", "deputy", "descend",
    "desert", "deserve", "desirable", "detach", "detective", "devise", "diagnose", "dialect",
    "dictate", "diet", "diffuse", "digest", "digit", "disable", "disabled", "disagreement",
    "discharge", "discern", "disguise", "disobey", "disperse", "displace", "dispose", "distress",
    "diverge", "divert", "divine", "documentation", "domination", "doubtful", "drama", "drift", "dual",
    "duplicate", "durable", "duration", "edible", "eject", "elaborate", "elastic", "embed", "embryo",
    "emigrate", "empire", "empirical", "enclose", "encode", "encompass", "encounter", "endanger",
    "endless", "endure", "enlarge", "enlist", "enrich", "epidemic", "episode", "epoch", "erode",
    "eruption", "essence", "estate", "esteem", "eternal", "ethnic", "evacuate", "evacuation", "evade",
    "evoke", "exaggerate", "examiner", "exclusive", "execute", "execution", "executive", "exert",
    "exile", "exodus", "exotic", "expanding", "expanse", "expel", "expire", "expiry", "explode",
    "explosion", "explosive", "exquisite", "exterior", "extinguish", "facial", "famine", "fatal",
    "fate", "faulty", "fauna", "feminism", "fertility", "fierce", "finite", "flee", "fleet", "flora",
    "fluency", "formality", "formerly", "forth", "forum", "fracture", "fragment", "fragrance", "frail",
    "fraud", "friction", "frontier", "furious", "furnish", "fusion", "galaxy", "gauge", "gear",
    "generic", "germ", "gesture", "gigantic", "goodwill", "graft", "graphic", "grieve", "gross",
    "guilty", "habitable", "halt", "handicapped", "harness", "hasty", "healing", "heighten", "heir",
    "hierarchy", "humankind", "hybrid", "hypothesis", "idealistic", "ideally", "ideology", "ignorance",
    "ignorant", "illuminate", "illustration", "illusion", "imitation", "immortal", "impart", "impel",
    "implant", "impulse", "inactive", "inborn", "incidence", "inclination", "incoming", "incur",
    "indifferent", "indigenous", "individually", "infant", "inflict", "informal", "inhale", "inherit",
    "inheritance", "inhibit", "inject", "injection", "innate", "inscribe", "inspection", "instill",
    "instinct", "intake", "intellect", "intent", "interface", "intermediate", "intimate", "intimidate",
    "intricate", "invade", "invasion", "invasive", "inventive", "invert", "investor", "invisible",
    "irony", "irregular", "juvenile", "lag", "landmark", "languish", "latent", "lateral", "lawsuit",
    "legislator", "legislature", "lens", "lethal", "lever", "linguistic", "literal", "locality",
    "loosen", "lunar", "machinery", "magnetic", "magnify", "magnitude", "manufacturer", "martial",
    "masterpiece", "mastery", "maternal", "meantime", "mediate", "medieval", "meditate", "menace",
    "merge", "metaphor", "midst", "migrant", "mimic", "miniature", "minister", "ministry", "miracle",
    "mirage", "misconception", "missile", "mission", "modification", "module", "momentary", "momentum",
    "morale", "motif", "multiplication", "murder", "mutate", "mysterious", "narrative", "nationality",
    "neural", "nominal", "norm", "notify", "nourish", "novice", "occurrence", "odour", "offence",
    "offspring", "operational", "opponent", "optic", "optical", "orientate", "ornament", "outbreak",
    "outlook", "outpost", "outrage", "outset", "outward", "overlap", "overrun", "overwork", "paradigm",
    "paralysis", "partial", "partially", "passing", "patent", "pathology", "penetrate", "penetration",
    "perceptual", "periodical", "permeate", "perplex", "personnel", "philosopher", "philosophy",
    "pictorial", "pinpoint", "pioneer", "plagiarism", "poisonous", "polish", "poll", "ponder",
    "populate", "possession", "posture", "praise", "precaution", "preface", "preferable", "pregnancy",
    "pregnant", "preliminary", "premier", "premise", "prescribe", "preservative", "presidential",
    "presume", "primitive", "probe", "procession", "proficient", "prolong", "prolonged", "propaganda",
    "prosecute", "protest", "protrude", "proximity", "purify", "qualitative", "radical", "rapidity",
    "ration", "realm", "reckon", "reclaim", "reconstruction", "recreate", "recurring", "reform",
    "reformation", "refrain", "refusal", "regarding", "regardless", "regenerate", "regime",
    "regularity", "reign", "relay", "relocate", "render", "repay", "repel", "replacement", "replicate",
    "reputation", "resemblance", "resignation", "respondent", "responsive", "revelation", "revenge",
    "reversal", "reviewer", "revival", "revive", "revolutionary", "ritual", "rotate", "rumour",
    "sacred", "sacrifice", "saturate", "scandal", "scatter", "scenario", "scholar", "secrete",
    "secretion", "securely", "seep", "selective", "semantic", "serial", "setting", "settler",
    "shareholder", "shorten", "shrewd", "simplicity", "simulate", "simulation", "sinister", "situated",
    "sketch", "skim", "skyscraper", "slope", "sociology", "solemn", "span", "specification",
    "spectrum", "speculate", "speculation", "sphere", "spiral", "spiritual", "sponsor", "stake",
    "static", "stationary", "stimulus", "stockpile", "storyline", "strategist", "subjective",
    "submerge", "submerged", "subsidiary", "substance", "substitution", "subtract", "succession",
    "successive", "suicidal", "summit", "superior", "superstitious", "supervise", "supervision",
    "surcharge", "surrender", "suspect", "suspend", "suspicious", "swallow", "symbolic", "synchronise",
    "synthesis", "synthetic", "tariff", "tender", "terminal", "terminate", "terminology", "terms",
    "terrestrial", "territorial", "territory", "texture", "theoretical", "theoretically", "thermal",
    "threshold", "tighten", "tolerate", "tragic", "transaction", "transcribe", "transient", "transit",
    "transplant", "traverse", "trespass", "tribal", "triumph", "twofold", "unattractive", "undergo",
    "unfounded", "unprofitable", "unreasonable", "unsatisfactory", "unveil", "upgrade", "upset",
    "uptake", "utility", "utterance", "vacuum", "vague", "vanish", "variant", "venture", "verbal",
    "verdict", "verification", "verify", "vernacular", "versatile", "versus", "veteran", "via",
    "vibrate", "vibration", "vicious", "victim", "vigorous", "vile", "virtue", "wastage", "withstand",
    "worthy",
}

READING_T3_SET: set[str] = {
    # Band 8.0+ Reading Recognition & Concrete/Descriptive Vocabulary (keeps T1+T2 focused!)
    "ash", "batch", "beam", "belt", "bet", "bit", "blade", "blank", "blanket", "blast", "blaze",
    "bloom", "boot", "bore", "bounce", "bow", "brass", "bubble", "bud", "bullet", "bump", "bunch",
    "bush", "carve", "cast", "check", "chest", "chew", "chip", "chunk", "circus", "clamp", "clip",
    "clutch", "coach", "coarse", "cord", "cork", "crack", "crash", "crawl", "creep", "crisp", "crush",
    "crust", "cue", "damp", "dash", "dawn", "dim", "dome", "dose", "dot", "drag", "drain", "drench",
    "drill", "dub", "dull", "dump", "dusk", "dwell", "elbow", "exhale", "facade", "fake", "feeble",
    "flame", "flap", "flash", "flush", "foam", "fold", "foul", "frown", "fuse", "gamble", "gang",
    "gleam", "glide", "glimpse", "glitter", "glue", "grab", "graze", "grill", "grin", "grind", "grip",
    "groan", "hang", "hatch", "haul", "heap", "hive", "hollow", "hook", "hover", "hunch", "hurl",
    "jerk", "juggle", "kid", "kidney", "kit", "kneel", "knob", "leak", "leap", "limb", "limp",
    "liquor", "litter", "liver", "log", "loop", "lull", "mantle", "mate", "mess", "mock", "monster",
    "motor", "mould", "muscle", "naked", "nickel", "nursery", "orbit", "pad", "pierce", "pirate",
    "pitch", "plot", "plough", "pointed", "pointer", "pour", "pump", "punch", "quiver", "reel", "rig",
    "rim", "rinse", "ripe", "ripen", "rot", "sack", "savage", "scare", "scent", "scout", "scrap",
    "scrape", "scratch", "scream", "screw", "scrub", "seam", "shaft", "shark", "sharpen", "shatter",
    "shave", "sheen", "sheer", "shell", "shelter", "shin", "shrub", "shrug", "shutter", "sift", "sip",
    "skip", "skull", "slacken", "slash", "sledge", "sleek", "slender", "slice", "slide", "sliding",
    "slim", "slip", "slippery", "slum", "smear", "smell", "smelt", "smother", "smuggle", "snap",
    "soak", "sore", "spark", "spectacle", "spill", "spin", "spinal", "spine", "spiral", "spire", "spit",
    "spite", "splash", "spoil", "sponge", "spouse", "sprawl", "spray", "spring", "sprinkle", "squash",
    "squeeze", "stab", "stack", "stagger", "stain", "stake", "stale", "stall", "stamp", "starve",
    "steam", "steer", "stem", "stick", "sticky", "stiff", "stink", "stir", "stitch", "stout", "strand",
    "strap", "straw", "stray", "stream", "string", "strip", "stripe", "stroke", "stuff", "stuffy",
    "stupid", "sturdy", "super", "swallow", "swap", "sway", "swear", "swell", "swift", "swing", "tag",
    "tan", "tap", "tease", "thirsty", "thread", "thunder", "tickle", "tilt", "topple", "torment",
    "torrent", "tortoise", "torture", "toy", "tramp", "trash", "tribute", "trim", "truant", "truce",
    "trunk", "tug", "unload", "uphill", "vacate", "veil", "vomit", "vulgar", "wager", "wagon", "waver",
    "wax", "wean", "wedge", "whim", "whisper", "whistle", "wicked", "womb", "wordy", "worm",
    "worthless", "wrestle", "wrinkle",
}

# Genuine low-frequency, specialized domain, obscure concrete, or archaic recognition words
T4_EXPLICIT_SET: set[str] = {
    "abase", "abhorrent", "abject", "abode", "abstruse", "acumen", "acupuncture", "adjunct", "afield",
    "agitator", "ailment", "airtight", "aliment", "alluvial", "amorphous", "angular", "antidote",
    "apace", "ape", "arboreal", "archetype", "aridity", "arousal", "artery", "astrology", "asymmetric",
    "asymmetry", "autoimmune", "avenge", "baffle", "bafflement", "barbaric", "baron", "bead", "beehive",
    "begrimed", "begrudge", "bemoan", "bereave", "bestial", "bewilderment", "blonde", "blunt",
    "bluster", "boulder", "brittleness", "brood", "brutality", "buckle", "bulge", "bumper", "bumpy",
    "burglar", "burglary", "burial", "burrow", "calibrate", "calibre", "camouflage", "capsize",
    "cardiovascular", "cascade", "caustic", "cavort", "celestial", "centennial", "cervical",
    "chancellor", "chink", "churn", "clamour", "clench", "clot", "coil", "coinstantaneous", "collate",
    "colossal", "colourable", "combatant", "combative", "combustibility", "commiserate", "commotion",
    "compaction", "compactness", "compatriot", "compendium", "compulsively", "concealment",
    "congenital", "congregate", "consignment", "contiguous", "continuum", "convection", "corporal",
    "corps", "corpus", "cosset", "counterfeit", "courtship", "cowardly", "crank", "creeping",
    "crescent", "crusade", "crusty", "cull", "cunning", "curative", "curly", "daunt", "decapitate",
    "decipher", "decompression", "decouple", "decrepit", "decrepitude", "defile", "deflate", "deflect",
    "denomination", "derelict", "despoil", "destined", "detract", "dignify", "disconcert", "discord",
    "discredit", "disdain", "disembark", "disenchantment", "disesteem", "disfigure", "disintegrate",
    "disintegration", "dislodge", "dismal", "disorientate", "dispenser", "dispersal", "dissimilar",
    "distill", "ditch", "dividend", "dizziness", "donator", "dormancy", "dormant", "douche", "dove",
    "downsize", "dredge", "dredger", "droplet", "dupe", "dweller", "dwelling", "dystrophy",
    "earthwork", "earthworm", "eatable", "ecliptic", "elicitation", "elongate", "embedment", "emboss",
    "embryonic", "emeritus", "encapsulate", "encase", "enclosure", "engrave", "engross", "enslave",
    "enslavement", "entangle", "entice", "entrust", "entwine", "episodic", "ethereal", "evict",
    "excreta", "executioner", "exhaustible", "extrusion", "fabrication", "facsimile", "fallow",
    "fecund", "feral", "finale", "finitude", "firebrand", "flicker", "flip", "foetus", "foil",
    "foreland", "formability", "fosterer", "fosterling", "frock", "gallop", "gelatin", "giddy", "gland",
    "gloss", "glossy", "gorge", "grassy", "greasy", "grimy", "grope", "grunt", "gullibly", "gush",
    "guzzle", "guzzler", "hallowed", "helix", "hereditary", "hiccup", "hinterland", "huddle",
    "humanistic", "hunched", "hypnotic", "impetuous", "incarnate", "incendiary", "incinerate",
    "incomprehensible", "indolent", "inducible", "inductive", "inedible", "infamous", "infiltrator",
    "infirmity", "inflammable", "ingest", "inhalation", "inlet", "intermix", "intern",
    "internationalist", "internist", "interpose", "intestine", "introspection", "invader", "inveterate",
    "ion", "ionizer", "irate", "iris", "irritant", "jostle", "journalese", "keystone", "kindred",
    "knotty", "laboured", "larva", "laterality", "lateralize", "launcher", "lexicographer",
    "lexicographical", "liaise", "likeness", "longitudinal", "lump", "luxuriant", "malt", "maltreat",
    "mandarin", "maneuver", "matchless", "meek", "meld", "metaphorical", "mime", "miscellaneous",
    "mite", "modernism", "modernist", "modish", "molten", "moralistic", "muddle", "murky", "mystify",
    "narrator", "necessitous", "neoclassical", "niggle", "obscene", "obscenely", "obscenity",
    "objectify", "offensiveness", "opaquely", "ornamental", "ornamenter", "outdo", "outsell",
    "overfill", "overlie", "pacifist", "particulate", "pasturage", "patriot", "patriotic",
    "patriotism", "pedigree", "permeant", "perplexity", "post-mortem", "precedable", "prefabricate",
    "probationary", "prolongable", "prolongation", "pronounceable", "propellant", "psychiatric",
    "puerile", "pulverise", "pumice", "purification", "purist", "quake-resistant", "recalcitrant",
    "recapture", "recondite", "redden", "regent", "regurgitate", "rekindle", "rendering", "rendition",
    "reorient", "repack", "repaint", "repellent", "repulse", "resoluble", "retarded", "revegetate",
    "scamper", "scandalize", "scandalous", "scour", "scuffle", "seclude", "secluded", "securable",
    "seduce", "segmented", "shamble", "shattered", "sinew", "slander", "slat", "slenderness",
    "slothful", "slouch", "slumber", "sluttish", "snobbish", "spasm", "spasmodic", "spiteful",
    "splatter", "splint", "spoilage", "spool", "sporadically", "stammer", "starchy", "stash", "stench",
    "stereoscopic", "stint", "stranding", "strapless", "strapped", "studious", "subcommittee",
    "subcontract", "subjectivism", "subliminal", "subliminally", "sundial", "suppressant", "suspended",
    "suspender", "tackler", "taunt", "tauten", "teem", "tensile", "thicket", "thorny", "throng",
    "thundercloud", "tillable", "titular", "tome", "toxicity", "toxin", "trapeze", "trinket",
    "tropospheric", "turbid", "turret", "unblemished", "unbreakable", "underling", "undetected",
    "undisguised", "unintelligible", "unperturbed", "unquote", "unravel", "unregistered", "unwrap",
    "veneer", "venomous", "vileness", "viscous", "vulgarity", "vulgarly", "wind-resistant", "wretch",
}


# =============================================================================
# Phrase / Collocation Routing & Tiering Anchors
# =============================================================================

PHRASE_WRITING_KEYWORDS = [
    "purpose", "enable", "seek to", "extent", "expense", "exchange", "range from", "priority",
    "distinguish", "comparison", "response to", "devote", "equip", "deprive", "data on", "relation to",
    "combine", "attribute", "given that", "vulnerable", "recognize", "account", "regardless", "addition",
    "tend to", "contrast", "in effect", "stem from", "vice versa", "aware of", "evidence of", "commit",
    "assumption", "assign", "integral", "consistent", "consist of", "expose", "discriminate", "separate",
    "reliance", "alternative", "access to", "associate", "engage in", "supply", "distinct", "context",
    "improve on", "adaptation", "compete", "source of income", "existence", "apply to", "attempt",
    "subject to", "indicate", "integrate", "average", "in the form of", "lead to", "define", "respond to",
    "conjunction", "rely on", "focus on", "event of", "apart from", "vital", "avoid doing", "confine",
    "translate into", "threaten", "worthy of", "force sb", "extract", "transform", "beyond the scope",
    "cooperate", "responsible for", "interact", "in theory", "afford to", "participate", "due to",
    "impact on", "suitable for", "incorporate", "compensate", "respect", "interfere", "relevant",
    "convert", "connection with", "advantage", "relative to", "adjust", "discourage", "consider",
    "prone to", "in the long", "in the short", "progress", "put forward", "research into", "in part",
    "lie at the heart", "likely to", "reason for", "on the other hand", "in so far as", "by far",
    "mortality rate", "play an important role", "play a role", "at a rate of", "meet one's need",
    "in need of", "allow for", "by no means", "harmful to", "over time", "guard against", "in turn",
    "bring about", "as opposed to", "in some cases", "be the case", "in short", "in short supply",
    "no doubt", "take measures", "in the field of", "in itself", "in that", "react to", "in favor of",
    "add sth", "similar to", "together with", "support for", "in other words", "related to",
    "achieve one's goal", "artificial intelligence", "in accordance with", "show signs of",
    "for instance", "result in", "result from", "with regard to", "regard", "rule out",
    "life expectancy", "may well", "not only", "die out", "whether or not", "take", "seriously",
    "deal with", "cut down", "limit", "as a whole", "in order to", "in the face of", "be faced with",
    "per capita", "tolerant of", "view", "be of importance", "take steps", "make use of",
    "in recent years", "rooted in", "lie in", "above all", "build on", "fail to", "determined to",
    "according to", "with the exception of", "base sth on", "the key to", "pose a threat", "be true of",
    "point of view", "a burning issue", "an approach to", "an insight into", "an objection to",
    "as a result", "available to", "concerned about", "dependent on", "eligible for", "equivalent to",
    "inferior to", "instrumental in", "preferable to", "prior to", "sensitive to", "superior to",
    "compensation for", "convince", "correspond to", "debate about", "draw a conclusion",
    "give rise to", "in light of", "in sum", "in the case of", "in view of", "invest in", "owing to",
    "point to", "resort to", "shed light on", "demand for", "majority of", "range of", "variation",
    "variety of", "account for", "act as", "adapt to", "adjust to", "agree on", "agreement on",
    "aim at", "aim to", "attitude towards", "arise from", "assist", "accessible to", "central to",
    "composed of", "concerned with", "conscious of", "crucial to", "essential to", "free from",
    "identical to", "involved in", "linked to", "resistant to", "benefit from", "blame", "by means of",
    "cater for", "compare", "comply with", "concentrate on", "contribute to", "divide into",
    "evolve from", "form the basis", "perspective", "impose", "in respect of", "in spite of",
    "in terms of", "judging by", "lack of", "on the basis of", "serve as", "so as to", "potential for",
    "with respect to", "as to", "within limits", "within reason", "in nature", "by nature",
    "on behalf of", "for one's benefit", "and so forth", "in demand", "suffer from", "depend on",
]

PHRASE_LISTENING_KEYWORDS = [
    "appointment", "register for", "check on", "check with", "application form", "in stock", "arrange for",
    "in advance", "consult sb", "enroll in", "on board", "labour market", "on display", "inform sb",
    "charge for", "in charge of", "on campus", "greenhouse effect", "carbon dioxide", "waste disposal",
    "endangered species", "paid holiday", "natural selection", "ice age", "box office", "booked up",
    "sign up", "arrive at", "in writing", "take notes", "make a note", "hand out", "hand in", "fill in",
    "fill out", "on time", "time off", "in person", "by air", "on foot", "on business", "on offer",
    "on sale", "on the market", "for free", "in total", "take/do a course", "on duty", "inquire about",
    "job offer", "major in", "plan on", "on a diet", "on a daily basis", "on record", "at… intervals",
    "be located in", "be made from", "be rich in", "direct sb to", "federal government", "fine art",
    "the open air", "on land", "by hand", "give off", "give out", "pass through", "dry out", "catch fire",
    "crash into", "feed on", "suspend", "attach sth", "cover sth", "mix a with b", "in detail", "in full",
    "as follows", "if necessary", "if possible", "in case", "in case of", "at present", "at the beginning of",
    "at the end of", "in the middle of", "over the years", "from then on", "to date",
    "hundreds of thousands", "a couple of", "a set of", "on stage", "book", "raise money", "head for",
    "apologize", "communicate with", "report on", "specialize in", "advise sb", "be prepared for",
    "be ready to", "be welcome to", "pay for", "in contact", "follow up", "send out",
]

PHRASE_SPEAKING_KEYWORDS = [
    "willing to", "with one's bare hands", "in general", "not necessarily", "carry on",
    "be fair to", "persuade", "remind sb", "anxious to", "make an impression", "bound to",
    "complain", "reluctant", "sympathetic", "under pressure", "be to blame", "a bit",
    "figure out", "impress sb", "jump to conclusions", "take… for granted", "hang on",
    "come naturally", "be supposed to", "have no idea", "no longer", "in the first place",
    "make friends", "as far as… is concerned", "keep up with", "have… in mind", "once again",
    "for the most part", "be good for", "be no good", "as it were", "as for", "on hand", "pick up",
    "now that", "day and night", "so far", "far too", "in the public eye", "be blessed with",
    "take a break", "break down", "break up", "look after", "come up with", "come along",
    "when it comes to", "come across", "go on", "go out", "at times", "no problem", "in one's opinion",
    "work out", "turn up", "turn down", "turn out", "turn around", "bring up", "none of your business",
    "in that case", "sort out", "sort of", "take up", "take off", "take out", "by mistake",
    "what is more", "more or less", "the more", "feel free", "have trouble", "on one's own",
    "all of a sudden", "all in all", "a matter of time", "no matter", "no way", "in the way",
    "it is just as well", "for certain", "look on the bright side", "in a minute", "be familiar with",
    "come to life", "up and down", "on the road", "on top of", "ever so", "on the whole", "be about to",
    "take sb by surprise", "not yet", "straight away", "get going", "go without saying", "find out",
    "or so", "hardly ever", "try out", "to begin with", "in shape", "get hold of", "at first",
    "first of all", "be worried about", "for a while", "manage to", "believe in", "quite a few",
    "up to date", "for ages", "thanks to", "make a difference", "early on", "have sth in common",
    "let alone", "keep in touch", "think of", "by chance", "slow down", "around the corner",
    "be taken aback", "make money", "hear from", "be enthusiastic about", "be famous for", "be good at",
    "be interested in", "be nervous about", "be popular with", "be unfamiliar with", "be worth doing",
    "bear in mind", "care about", "make sense", "in a sense", "change one's mind", "make the most of",
    "for the moment", "at the moment", "give up", "wear sb out", "lose weight", "pay off", "move on",
    "care for", "be close to", "be surprised", "be better off", "for the better", "sure thing",
    "be sure to", "make sure", "worry about", "all walks of life", "in fact", "fit in", "at first glance",
    "stick to", "take a risk", "be used to", "be something of a", "nowhere near", "have something to do",
    "be/have to do with", "go with", "relate to", "end up", "put up", "put together", "run out",
    "last but not least",
]

PHRASE_WRITING_OVERRIDES = [
    "at the expense of", "give rise to", "in light of", "on the basis of",
    "in accordance with", "in conjunction with", "with respect to", "as opposed to",
    "in terms of", "attribute sth", "compensate for", "discriminate against",
    "take measures", "in so far as", "on behalf of", "for one's benefit", "and so forth",
]

PHRASE_READING_KEYWORDS = [
    "originate in", "credit a with b", "entitle", "infer", "with reference to", "refer to",
    "be native to", "bound up with", "clue to", "in the course of", "dispense with", "attend to",
    "be designed to", "masses of", "scores of", "dozens of", "a host of", "an array of", "a wealth of",
    "a great many", "a great deal", "a number of", "on the horizon", "succumb to", "be descended from",
    "a rare breed", "be analogous to", "at random", "draw up", "draw sth from", "draw sb to", "draw sth out",
    "keep to", "in place", "take place", "take one's place", "in the heart of", "as yet", "a far cry from",
    "rob sb of", "break through", "break into", "break in", "look through", "look into", "come about",
    "go over", "go about", "go into", "go through", "go by", "happen to", "of all time", "at all times",
    "at one time", "hunt for", "come to light", "bring in", "set off", "set out", "set aside",
    "under fire", "take in", "take over", "take down", "take on", "treat", "anything like", "leave",
    "in and out", "back up", "make up", "inside out", "pile up", "fall into", "word for word", "but then",
    "wear out", "search for", "in search of", "search out", "wipe out", "escape from", "later on",
    "take no notice", "run through", "run off", "date from", "all but", "in all", "late in life",
    "up to sth", "pass on", "in question", "fall into disuse", "on/at the edge of", "hold up",
    "build sth", "build up", "suit sth", "meet with", "dispose of", "at/from the outset", "be different from",
    "speed up", "as if", "be attached to", "be devoid of", "be exclusive of", "be noted for",
    "be parallel to", "be separate from", "embark on", "emerge from", "establish oneself", "look to sb",
    "set about", "the advent of", "trace sth to", "belong to", "bring together", "far from",
    "make sense of", "be born with", "be known as", "be known for", "be able to", "be no need to",
    "allow sb to", "hope for", "do business", "in business", "in particular", "for a", "a comment on",
    "be aware", "cope with", "intend to", "carry out", "proceed to", "describe", "introduce",
    "engage with", "in existence", "appeal to", "take the lead", "be in", "return to", "in return",
    "decide on", "add up", "add in", "a search for", "on the point of", "be/have", "too… to",
    "with the help of", "in front of", "in between", "the same as", "as… as", "as far as", "in use",
    "be full of", "at any time", "at work", "on the", "by", "of",
]

PHRASE_T1_SET = {
    "for the purpose of", "enable sb to do", "seek to do", "refer to", "to some extent", "be willing to do",
    "suffer from sth", "a couple of", "in general", "range from a to b", "in particular", "cope with",
    "not necessarily", "intend to do", "carry out", "carry on", "in response to", "compare a to b",
    "distinguish a from b", "depend on", "in relation to", "combine sth with sth", "complain about/of",
    "register for sth", "make an appointment", "take sth into account", "regardless of sth", "in addition",
    "tend to do", "in contrast to", "in contrast", "greenhouse effect", "be aware of", "describe… as sth",
    "introduce… to…", "evidence of sth", "commit a crime", "be reluctant to do", "be designed to do",
    "consist of", "expose… to…", "separate… from…", "under pressure", "reliance on", "an alternative to sth",
    "access to sth", "associate… with…", "engage in sth", "supply sth to…", "application form",
    "compete with/against", "a source of income", "a bit", "apply to", "attempt to do", "indicate that…",
    "endangered species", "appeal to sb", "on average", "an average of", "in the form of", "lead to sth",
    "define sth as sth", "figure out", "respond to", "rely on", "focus on", "apart from", "in demand",
    "be vital to sth", "arrange for sth", "in stock", "avoid doing sth", "in detail", "in advance",
    "force sb to do", "cooperate with sb", "be responsible for", "interact with", "afford to do",
    "participate in sth", "due to", "labour market", "have an impact on", "on display", "inform sb of sth",
    "be suitable for", "charge for", "in charge of", "be relevant to", "in connection with",
    "take advantage of", "adjust sth to sth", "discourage sb from doing sth", "be supposed to do",
    "a period of", "consider… as sth", "in the long run", "no longer", "make progress", "return to sth",
    "in return", "put forward", "in the first place", "take place", "research into/on", "make friends with sb",
    "as far as… is concerned", "keep up with", "for the most part", "be likely to do", "be good for",
    "a reason for", "on the other hand", "hand in", "pick up", "so far", "by far", "take a break",
    "break down", "look into sth", "look after", "play an important role in", "meet one's need",
    "in need of", "allow sb to do", "in the long term", "in the short term", "come up with sth",
    "when it comes to", "go on", "be harmful to", "on time", "over time", "time off", "at times",
    "in person", "no problem", "in one's opinion", "work out", "turn to", "turn down", "turn out",
    "bring up", "bring about", "as opposed to", "in some cases", "in case", "in short", "on offer",
    "no doubt", "sort out", "take up", "take over", "take off", "what is more", "more or less",
    "the more… the more…", "if necessary", "treat… as sth", "the same as", "at present",
    "take measures to do", "in writing", "be full of sth", "carbon dioxide", "in the field of",
    "last but not least", "react to sth", "decide on sth", "make sense", "in favor of", "take notes",
    "change one's mind", "be similar to", "dozens of", "make up", "make the most of", "at the moment",
    "together with", "give up", "support for sth", "in other words", "be related to", "lose weight",
    "pay for sth", "pay off", "search for", "in search of", "achieve one's goal", "move on",
    "be close to", "escape from", "be surprised at/by", "artificial intelligence", "make sure",
    "worry about", "for instance", "in fact", "fit in", "result in sth", "result from sth", "for free",
    "have trouble doing sth", "waste disposal", "paid holiday", "at the beginning of", "be able to do",
    "on one's own", "to date", "with regard to", "regard… as sth", "all of a sudden", "all in all",
    "no matter…", "fill in", "fill out", "life expectancy", "not only… but also…", "die out",
    "be familiar with sth", "whether or not", "take… seriously", "deal with", "a great deal",
    "cut down", "limit… to…", "as a whole", "on the whole", "in order to do", "be faced with sth",
    "be booked up", "sign up", "arrive at/in", "communicate with", "play a role in sth", "view… as sth",
    "box office", "with the help of", "too… to do", "be interested in", "apologize for sth", "take steps",
    "find out", "if possible", "a number of", "make use of", "on sale", "in recent years", "above all",
    "at first", "first of all", "in front of", "be worried about", "build up", "manage to do",
    "believe in", "fail to do", "raise money", "according to", "up to date", "thanks to",
    "make a difference", "on a daily basis", "have sth in common", "keep in touch", "think of",
    "base sth on sth", "the key to sth", "by chance", "slow down", "pose a threat", "in total",
    "make money", "be different from", "point of view", "speed up", "aim to do", "an approach to sth",
    "as a result", "be available to", "be concerned about sth", "be dependent on", "be used to sth/doing sth",
    "convince sb of sth", "debate about sth", "draw a conclusion", "invest in sth", "owing to",
    "a demand for", "a majority of", "a range of sth", "a variety of sth", "account for sth", "adapt to sth",
    "adjust to sth", "agree on sth", "an attitude towards", "apply for sth", "at the end of sth",
    "be essential to/for sth", "be famous for sth", "be good at sth", "be involved in sth", "be known as sth",
    "be known for sth", "be linked to/with sth", "be located in", "be made from sth", "be popular with/among sb",
    "be prepared for sth", "be ready to do", "be rich in sth", "be worth doing sth", "belong to",
    "benefit from/by sth", "care about", "compare a with b", "concentrate on sth", "contribute to sth",
    "divide into sth", "in case of sth", "in spite of sth", "in terms of sth", "in the middle of sth",
    "inquire about", "job offer", "lack of sth", "major in sth", "on the basis of sth", "plan on sth",
    "stick to sth", "take a risk", "run out", "enroll in sth", "on campus", "take/do a course",
    "make a note", "hand out", "check with sb", "on foot", "by air", "in contact", "follow up",
}

PHRASE_T3_SET = {
    "on the point of…", "scores of", "couple… with…", "credit a with b", "entitle sb to sth",
    "entitle sb to do", "infer sth from sth", "with reference to", "proceed to do", "be bound up with",
    "suspend… from sth", "in effect", "vice versa", "in the course of", "on the assumption that",
    "dispense with", "attend to", "be sympathetic to", "be distinct from", "masses of sth", "be subject to",
    "on the horizon", "in conjunction with", "in the event of sth", "at… intervals", "succumb to sth",
    "confine… to sth", "an array of", "be worthy of", "a host of", "beyond the scope of",
    "be descended from sb", "a rare breed", "be analogous to", "compensate sb for sth", "in… respect",
    "be relative to", "at random", "feed on/off sth", "be prone to do", "be prone to sth", "draw up",
    "draw sb to sth", "draw sth from…", "draw sth out", "keep to sth", "in part", "lie at the heart of sth",
    "within reason", "as it were", "as yet", "in so far as", "a far cry from sth", "be blessed with",
    "rob sb of sth", "break into sth", "allow for", "come about", "by no means", "go about sth",
    "guard against sth", "come to light", "in turn", "in short supply", "under fire", "take in",
    "take on", "anything like", "as follows", "in that", "in itself", "in a sense", "inside out",
    "word for word", "but then", "wipe out", "be better off", "in accordance with", "at first glance",
    "date from", "a great many", "all but", "rule out", "may well", "it is just as well that…",
    "up to sth", "on top of", "in question", "within limits", "ever so", "take sb by surprise",
    "in the face of sth", "fall into disuse", "per capita", "be tolerant of", "be of importance",
    "in nature", "by nature", "go without saying", "be rooted in sth", "lie in sth", "build on sth",
    "suit sth to…", "with the exception of", "let alone", "dispose of", "at/from the outset",
    "be taken aback", "be true of", "a burning issue", "a wealth of sth", "an insight into sth",
    "an objection to sth", "be devoid of sth", "be exclusive of", "be instrumental in sth",
    "be noted for sth", "be parallel to sth", "be preferable to sth", "be separate from",
    "be something of a…", "correspond to sth", "embark on sth", "emerge from sth", "establish oneself",
    "give rise to sth", "in light of sth", "in sum", "in the case of sth", "in view of sth",
    "look to sb to do", "nowhere near", "point to sth", "resort to sth", "set about sth",
    "shed light on sth", "the advent of…", "trace sth to sth", "a variation in/of sth",
    "be identical to/with", "by means of sth", "cater for", "give off sth",
    "in respect of sth", "judging by/from sth", "make sense of sth", "so as to do",
    "with respect to sth", "as to",
}


# =============================================================================
# Concise, High-ROI Exam Tips (Listening Spelling Traps, Writing Collocations,
# Reading Synonym Anchors, Speaking Natural Usage Cues — Zero Bloat!)
# =============================================================================

CURATED_TIPS: dict[str, str] = {
    # --- Listening Spelling & Exam Traps ---
    "accommodation": "双 c 双 m；不可数名词：ac-com-mo-da-tion",
    "questionnaire": "双 n + aire：question-naire",
    "maintenance": "注意 ten（非 tain）：main-ten-ance",
    "receipt": "静音 p：re-ceipt（收据）",
    "schedule": "sch 开头；英音 /ˈʃedjuːl/",
    "restaurant": "注意 au：res-tau-rant",
    "environment": "静音 n 易漏：en-vi-ron-ment",
    "committee": "双 m 双 t 双 e：com-mit-tee",
    "colleague": "双 l + gue：col-league",
    "exhibition": "静音 h：ex-hi-bi-tion",
    "brochure": "ch 发 /ʃ/：bro-chure（宣传册）",
    "itinerary": "按音节拆记：i-ti-ne-ra-ry（行程表）",
    "calendar": "-ar 结尾（非 er）：ca-len-dar",
    "guarantee": "gu + 双 e：gua-ran-tee",
    "catalogue": "英式 -gue / 美式 catalog",
    "archaeology": "ae + ch：ar-chae-o-lo-gy",
    "archaeologist": "ae + ch：ar-chae-o-lo-gist",
    "tuition": "ui 组合：tu-i-tion（学费）",
    "library": "双 r 易漏：li-bra-ry",
    "laboratory": "注意 bo-ra：la-bo-ra-to-ry",
    "vegetarian": "-arian 结尾：ve-ge-ta-ri-an",
    "cafeteria": "-teria 结尾：ca-fe-te-ri-a",
    "recommendation": "单 c 双 m：re-com-men-da-tion",
    "millennium": "双 l 双 n：mil-len-nium",
    "vacuum": "单 c 双 u：va-cu-um",
    "height": "ei + 静音 gh：height",
    "allergy": "双 l：al-ler-gy（过敏）",
    "allergic": "双 l + ic：al-ler-gic",
    "symptom": "y + p：symp-tom（症状）",
    "prescription": "pre（非 per）：pre-scrip-tion",
    "corridor": "双 r + or：cor-ri-dor",
    "luggage": "双 g；不可数名词（无 s）",
    "baggage": "双 g；不可数名词（无 s）",
    "passenger": "双 s + en：pas-sen-ger",
    "departure": "-ture 结尾：de-par-ture",
    "souvenir": "ou + ir：sou-ve-nir",
    "satellite": "单 t 双 l：sa-tel-lite",
    "curriculum": "双 r：cur-ri-cu-lum",
    "syllabus": "双 l：syl-la-bus",
    "assignment": "双 s + 静音 g：as-sign-ment",
    "dissertation": "双 s：dis-ser-ta-tion",
    "scholarship": "sch + ar：scho-lar-ship",
    "enrolment": "英式单 l / 美式 enrollment",
    "enroll": "美式双 l / 英式 enrol",
    "cancellation": "英式双 l：can-cel-la-tion",
    "attendance": "双 t + ance：at-ten-dance",
    "receptionist": "ce-p-tion-ist（前台接待）",
    "reservation": "re-ser-va-tion（预订）",
    "registration": "re-gis-tra-tion（注册登记）",
    "transportation": "trans-por-ta-tion（交通）",
    "qualification": "qua-li-fi-ca-tion（资格）",
    "orientation": "o-ri-en-ta-tion（新生迎新）",
    "certificate": "cer-ti-fi-cate（证书）",
    "apartment": "单 p：a-part-ment",
    "commuter": "双 m：com-mu-ter（通勤者）",
    "commute": "双 m：com-mute（通勤）",
    "pedestrian": "-trian 结尾：pe-des-trian",
    "pavement": "英式人行道（美式 sidewalk）",
    "escalator": "-or 结尾：es-ca-la-tor",
    "harbour": "英式 -our / 美式 harbor",
    "aquarium": "-ium 结尾：a-qua-rium",
    "sanctuary": "-uary 结尾：sanc-tu-ary",
    "auditorium": "-ium 结尾：au-di-to-rium",
    "gymnasium": "-ium 结尾：gym-na-sium",
    "museum": "-eum 结尾：mu-se-um",
    "theatre": "英式 -tre / 美式 theater",
    "orchestra": "ch 发 /k/：or-ches-tra",
    "rehearsal": "静音 h + ea：re-hear-sal",
    "sculpture": "-ture 结尾：sculp-ture",
    "pamphlet": "ph 发 /f/：pam-phlet",
    "bibliography": "bib-lio-gra-phy（参考文献）",
    "glossary": "双 s + ary：glos-sary",
    "equipment": "不可数名词（无 s）",
    "furniture": "不可数名词（无 s）",
    "feedback": "不可数名词（无 s）",
    "staff": "集合名词（不加 s）",
    "mortgage": "静音 t：mort-gage（按揭）",
    "cheque": "英式 cheque / 美式 check",
    "licence": "英式名词 licence / 动词 license",
    "architect": "ch 发 /k/：ar-chi-tect",
    "architecture": "ch 发 /k/：ar-chi-tec-ture",
    "psychologist": "静音 p：psy-cho-lo-gist",
    "physicist": "phy-si-cist（物理学家）",
    "pharmacist": "ph 发 /f/：phar-ma-cist",
    "nutritionist": "nu-tri-tion-ist（营养师）",
    "volunteer": "双 e：vo-lun-teer",
    "mechanic": "ch 发 /k/：me-cha-nic",
    "plumber": "静音 b：plum-ber",
    "electrician": "-cian 结尾：e-lec-tri-cian",
    "vaccination": "双 c：vac-ci-na-tion",
    "hygiene": "ie 顺序：hy-giene（卫生）",
    "quarantine": "qua-ran-tine（隔离）",
    "irrigation": "双 r：ir-ri-ga-tion（灌溉）",
    "fertiliser": "英式 -iser / 美式 fertilizer",
    "livestock": "不可数集合名词（牲畜）",
    "poultry": "集合名词（家禽）",
    "dairy": "辨析：dairy(乳品) ≠ diary(日记)",
    "cereal": "同音陷阱：cereal(谷物) ≠ serial",
    "dessert": "双 s 甜点 ≠ desert 沙漠",
    "biscuit": "ui 组合：bis-cuit",
    "broccoli": "双 c 单 l：broc-co-li",
    "species": "单复数同形：species",
    "mammal": "双 m：mam-mal（哺乳动物）",
    "amphibian": "ph 发 /f/：am-phi-bian",
    "fossil": "双 s：fos-sil（化石）",
    "hurricane": "双 r：hur-ri-cane",
    "drought": "静音 gh：drought(干旱) ≠ draught",
    "artefact": "英式 artefact / 美式 artifact",
    "bacteria": "复数形式（单数 bacterium）",
    "pollen": "双 l：pol-len（花粉）",
    "temperature": "注意 pera：tem-pe-ra-ture",
    "parallel": "单 r 双 l：pa-ral-lel",
    "annual": "双 n：an-nual（每年的）",
    "fortnight": "英式高频：两周（14 天）",
    "autumn": "静音 n：au-tumn",
    "accessible": "双 c 双 s + ible：ac-ces-si-ble",
    "commercial": "双 m：com-mer-cial",
    "diesel": "ie 顺序：die-sel",
    "aluminium": "英式 aluminium / 美式 aluminum",
    "circuit": "ui 组合：cir-cuit",
    "binoculars": "常用复数：binoculars",
    "goggles": "常用复数：goggles",
    "embassy": "双 s：em-bas-sy",
    "customs": "海关用复数：customs",
    "immigration": "双 m：im-mi-gra-tion",
    "ferry": "双 r：fer-ry（渡轮）",
    "shuttle": "双 t：shut-tle（班车）",
    "tunnel": "双 n：tun-nel（隧道）",
    "stationery": "辨析：-ery 文具 ≠ stationary 静止的",
    "stationary": "辨析：-ary 静止的 ≠ stationery 文具",
    "appointment": "双 p：ap-point-ment（预约）",
    "application": "双 p：ap-pli-ca-tion",
    "applicant": "双 p：ap-pli-cant（申请人）",
    "insurance": "in-su-rance（保险）",
    "accommodation": "双 c 双 m；不可数名词：ac-com-mo-da-tion",
    "questionnaire": "双 n + aire：question-naire",
    "balcony": "bal-co-ny（阳台）",
    "basement": "base-ment（地下室）",
    "suburb": "su-burb（郊区）",
    "outskirts": "复数：on the outskirts（市郊）",
    "tenant": "单 n：te-nant（租客）",
    "deposit": "de-po-sit（押金/定金）",
    "ventilation": "ven-ti-la-tion（通风）",
    "insulation": "in-su-la-tion（隔热/绝缘）",
    "laundry": "au 组合：laun-dry",
    "homestay": "home-stay（寄宿家庭）",
    "vacancy": "va-can-cy（空房/空缺）",
    "seminar": "-ar 结尾：se-mi-nar",
    "tutorial": "tu-to-rial（辅导课）",
    "trimester": "tri-mes-ter（三学期制）",
    "undergraduate": "under-gra-duate（本科生）",
    "postgraduate": "post-gra-duate（研究生）",
    "supervisor": "-or 结尾：su-per-vi-sor",
    "coordinator": "双 o + or：co-or-di-na-tor",
    "newsletter": "news-let-ter（简报）",
    "leaflet": "leaf-let（传单）",
    "directory": "di-rec-to-ry（名录）",
    "transcript": "tran-script（成绩单/文字稿）",
    "photocopy": "photo-copy（复印件）",
    "internship": "in-tern-ship（实习）",
    "membership": "mem-ber-ship（会员资格）",
    "subscription": "sub-scrip-tion（订阅）",
    "confirmation": "con-fir-ma-tion（确认函）",
    "invoice": "in-voice（发票/账单）",
    "voucher": "vou-cher（代金券）",
    "coupon": "cou-pon（优惠券）",
    "discount": "dis-count（折扣）",
    "refund": "re-fund（退款）",
    "allowance": "双 l + ance：al-lo-wance",
    "currency": "双 r：cur-ren-cy",
    "inquiry": "英式亦作 enquiry（咨询）",
    "enquiry": "美式常用 inquiry（咨询）",
    "excursion": "ex-cur-sion（短途旅行）",
    "expedition": "ex-pe-di-tion（探险/远征）",
    "destination": "des-ti-na-tion（目的地）",
    "junction": "junc-tion（交叉路口）",
    "crossroad": "地图高频：crossroads（十字路口）",
    "signpost": "sign-post（路标）",
    "adjacent": "ad-ja-cent（紧邻的）",
    "opposite": "双 p：op-po-site（在……对面）",
    "horizontal": "ho-ri-zon-tal（水平的）",
    "vertical": "ver-ti-cal（垂直的）",
    "rectangular": "rec-tan-gu-lar（长方形的）",
    "aisle": "静音 s：aisle（过道）",
    "venue": "ve-nue（场馆/举办地）",
    "festival": "fes-ti-val（节日）",
    "ceremony": "ce-re-mo-ny（典礼）",
    "programme": "英式 programme / 美式 program",
    "championship": "cham-pion-ship（锦标赛）",
    "ambulance": "am-bu-lance（救护车）",
    "emergency": "e-mer-gen-cy（紧急情况）",
    "physician": "phy-si-cian（内科医生）",
    "surgeon": "sur-geon（外科医生）",
    "therapy": "the-ra-py（疗法）",
    "nutrition": "nu-tri-tion（营养）",
    "catering": "ca-te-ring（餐饮服务）",
    "agriculture": "ag-ri-cul-ture（农业）",
    "conservation": "con-ser-va-tion（生态保护）",
    "habitat": "ha-bi-tat（栖息地）",
    "humidity": "hu-mi-di-ty（湿度）",
    "altitude": "al-ti-tude（海拔）",
    "diameter": "di-a-me-ter（直径）",
    "compulsory": "com-pul-so-ry（必修/强制）",
    "mandatory": "man-da-to-ry（强制的）",
    "optional": "op-tio-nal（选修/可选）",
    "temporary": "tem-po-ra-ry（临时的）",
    "permanent": "per-ma-nent（永久的）",
    "statistics": "sta-tis-tics（统计数据）",
    "percentage": "per-cen-tage（百分比）",
    "in advance": "听力 Part 1 高频：book in advance（提前预订）",
    "application form": "Part 1 填表高频：fill in an application form",
    "be booked up": "Part 1 住宿/餐厅高频：已被订满",
    "in stock": "Part 1 购物高频：有现货（反义 out of stock）",
    "box office": "Part 1/2 演出高频：售票处",
    "on campus": "Part 2/3 校园高频：在校内",
    "take notes": "Part 3 学术高频：记笔记",
    "hand in": "Part 3 作业高频：上交（区别 hand out 分发）",
    "hand out": "Part 3 课堂高频：分发讲义（区别 hand in）",
    "fill in": "Part 1 填表高频：fill in / fill out a form",
    "sign up": "Part 1/2 报名高频：sign up for a course",
    "in person": "Part 1 办理高频：亲自到场（区别 online）",
    "for free": "Part 1/2 费用陷阱：免费（同 free of charge）",
    "carbon dioxide": "Part 4 环保高频拼写：二氧化碳",
    "greenhouse effect": "Part 4 气候高频拼写：温室效应",
    "endangered species": "Part 4 生态高频拼写：濒危物种",
    "waste disposal": "Part 4 环保高频拼写：废物处理",
    "labour market": "Part 4 社科高频拼写：劳动力市场",
    # --- Writing Core Collocations & Band 7.5-8.5 Upgrades ---
    "government": "易漏 n：go-vern-ment；搭配 government intervention",
    "implement": "高频搭配：implement strict policies/measures",
    "mitigate": "Band 7.5 搭配：mitigate the adverse impact/risk",
    "alleviate": "Band 7.5 搭配：alleviate poverty / traffic congestion",
    "curb": "Band 7.5 搭配：curb carbon emissions / inflation",
    "incentivize": "Band 7.5 搭配：incentivize green innovation",
    "allocate": "Band 7.5 搭配：allocate funds/resources to",
    "allocation": "Band 7.5 搭配：resource/budget allocation",
    "disparity": "Band 7.5 搭配：widen/bridge the income disparity",
    "sustainable": "Band 7.5 搭配：sustainable development / energy",
    "sustainability": "Band 7.5 搭配：environmental/economic sustainability",
    "exacerbate": "Band 7.5 搭配：exacerbate inequality（替换 worsen）",
    "aggravate": "Band 7.5 搭配：aggravate pollution / social tension",
    "detrimental": "Band 7.5 搭配：be detrimental to health（替换 harmful）",
    "adverse": "Band 7.5 搭配：have an adverse impact on",
    "deteriorate": "不及物动词：air quality deteriorates（不用被动）",
    "deterioration": "Band 7.5 搭配：environmental deterioration",
    "foster": "Band 7.5 搭配：foster innovation / social cohesion",
    "cultivate": "Band 7.5 搭配：cultivate a sense of responsibility",
    "nurture": "Band 7.5 搭配：nurture creativity / young talent",
    "undermine": "Band 7.5 搭配：undermine public trust / stability",
    "erode": "Band 7.5 搭配：erode traditional values / trust",
    "jeopardise": "Band 7.5 搭配：jeopardize future generations",
    "subsidise": "Band 7.5 搭配：subsidize public transport / healthcare",
    "subsidy": "Band 7.5 搭配：government subsidies for clean energy",
    "prioritise": "Band 7.5 搭配：prioritize economic growth over",
    "advocate": "及物动词：advocate stricter laws（不加 for）",
    "endorse": "Band 7.5 搭配：endorse a policy / proposal",
    "condemn": "Band 7.5 搭配：strongly condemn unethical practices",
    "compensate": "固定搭配：compensate for the loss",
    "offset": "Band 7.5 搭配：offset rising costs / carbon footprint",
    "counteract": "Band 7.5 搭配：counteract the negative effects",
    "rectify": "Band 7.5 搭配：rectify the imbalance / flaw",
    "eradicate": "Band 7.5 搭配：eradicate poverty / illiteracy",
    "abolish": "Band 7.5 搭配：abolish outdated regulations",
    "enforce": "Band 7.5 搭配：enforce strict laws / penalties",
    "comply": "固定搭配：comply with safety regulations",
    "violate": "高频搭配：violate privacy / human rights",
    "penalize": "Band 7.5 搭配：penalize companies for polluting",
    "impose": "固定搭配：impose heavy fines/taxes on",
    "deprive": "固定搭配：deprive sb of equal opportunities",
    "infrastructure": "不可数名词：invest in public infrastructure",
    "prosperity": "Band 7.5 搭配：long-term economic prosperity",
    "productivity": "高频搭配：boost workplace productivity",
    "inequality": "高频搭配：widen/narrow social inequality",
    "consumption": "高频搭配：energy/excessive consumption",
    "consumerism": "高频主题词：rampant consumerism（消费主义）",
    "contamination": "环保高频：water/soil contamination",
    "deforestation": "环保高频：large-scale deforestation",
    "biodiversity": "环保高频：preserve/threaten biodiversity",
    "depletion": "环保高频：resource/ozone depletion",
    "scarcity": "高频搭配：water/housing scarcity（资源匮乏）",
    "legislation": "不可数名词：introduce strict legislation",
    "intervention": "高频搭配：state/government intervention",
    "expenditure": "高频搭配：public/healthcare expenditure",
    "revenue": "高频搭配：generate tax revenue（财政收入）",
    "substantial": "Task 1/2 替换 big：a substantial increase/amount",
    "considerable": "Task 1/2 替换 large：considerable progress/cost",
    "drastic": "高频搭配：take drastic measures（严厉措施）",
    "negligible": "Task 1/2 替换 tiny：a negligible difference",
    "indispensable": "Band 7.5 替换 necessary：play an indispensable role",
    "imperative": "Band 7.5 句型：It is imperative that governments...",
    "prevalent": "Band 7.5 替换 common：become increasingly prevalent",
    "pervasive": "Band 7.5 搭配：the pervasive influence of social media",
    "inevitable": "Band 7.5 搭配：an inevitable consequence of",
    "feasible": "Band 7.5 搭配：a financially feasible solution",
    "viable": "Band 7.5 搭配：an economically viable alternative",
    "inadequate": "Band 7.5 替换 not enough：inadequate funding",
    "vulnerable": "固定搭配：be vulnerable to climate change",
    "susceptible": "固定搭配：be susceptible to misinformation",
    "resilient": "Band 7.5 搭配：build a resilient economy/community",
    "obsolete": "Band 7.5 搭配：render traditional skills obsolete",
    "stringent": "Band 7.5 搭配：impose stringent regulations",
    "transparent": "Band 7.5 搭配：transparent governance/pricing",
    "accountability": "Band 7.5 搭配：promote corporate accountability",
    "sedentary": "健康高频：a sedentary lifestyle（久坐生活）",
    "congestion": "交通高频：ease traffic congestion",
    "deterrence": "犯罪高频：act as an effective deterrent/deterrence",
    "rehabilitation": "犯罪高频：offender rehabilitation（罪犯改造）",
    "bolster": "Band 7.5 搭配：bolster the economy / public confidence",
    "curtail": "Band 7.5 搭配：curtail public spending / emissions",
    "underpin": "Band 7.5 搭配：underpin long-term growth",
    "outperform": "Task 1/2 搭配：significantly outperform rivals",
    "inclusive": "Band 7.5 搭配：build an inclusive society",
    "hazardous": "环保/安全：hazardous waste / working conditions",
    "biased": "媒体高频：biased reporting / media coverage",
    "refine": "Band 7.5 搭配：refine existing policies/skills",
    "plummet": "Task 1 暴跌：plummet from X to Y",
    "surge": "Task 1 飙升：surge dramatically / a sharp surge",
    "soar": "Task 1 激增：prices soared to a peak",
    "fluctuate": "Task 1 波动：fluctuate slightly/wildly between",
    "stabilise": "Task 1 趋稳：stabilize at around 40%",
    "surpass": "Task 1 超过：surpass the figure for...",
    "outweigh": "Task 2 利弊经典：the benefits far outweigh the drawbacks",
    "arguably": "Band 7.5 谨慎立场：Arguably, education is...",
    "undeniably": "Band 7.5 强肯定：Undeniably, technology has...",
    "conversely": "Band 7.5 对比衔接：相反地（句首加逗号）",
    "nevertheless": "Band 7.5 让步转折：尽管如此（替代 but）",
    "nonetheless": "Band 7.5 让步转折：然而、尽管如此",
    "furthermore": "递进衔接：此外（替代 also/besides）",
    "moreover": "递进衔接：而且（引出更强论点）",
    "consequently": "因果衔接：因此（替代 so）",
    "whereas": "对比连词：句内对比两组数据/观点",
    "albeit": "Band 7.5 简洁让步：albeit at a slower pace",
    "ramification": "Band 8.0+：far-reaching ramifications（替换 results）",
    "catalyst": "Band 8.0+：act as a catalyst for social change",
    "unprecedented": "Band 8.0+：at an unprecedented rate/scale",
    "ubiquitous": "Band 8.0+：ubiquitous digital devices（替换 everywhere）",
    "repercussion": "Band 8.0+：severe economic/social repercussions",
    "paramount": "Band 8.0+：be of paramount importance",
    "pivotal": "Band 8.0+：play a pivotal role in shaping",
    "rampant": "Band 8.0+：rampant inflation / consumerism",
    "affluent": "Band 8.0+：affluent nations（替换 rich）",
    "lenient": "Band 8.0+：lenient sentences（宽松刑罚，反义 stringent）",
    "ameliorate": "Band 8.0+：ameliorate living conditions（改善）",
    "corroborate": "Band 8.0+：corroborate this claim（证实）",
    "disseminate": "Band 8.0+：disseminate accurate information",
    "engender": "Band 8.0+：engender mistrust / inequality（引发）",
    "entrench": "Band 8.0+：entrench social divisions（使根深蒂固）",
    "exorbitant": "Band 8.0+：exorbitant housing prices（高昂的）",
    "impede": "Band 8.0+：impede economic progress（阻碍）",
    "necessitate": "Band 8.0+：necessitate urgent reform（使……成为必要）",
    "perpetuate": "Band 8.0+：perpetuate the cycle of poverty",
    "preclude": "Band 8.0+：preclude low-income families from",
    "proliferate": "Band 8.0+：digital platforms have proliferated",
    "scrutinise": "Band 8.0+：scrutinize government spending",
    "stagnate": "Band 8.0+：economic growth stagnated（停滞）",
    "stigma": "Band 8.0+：remove the social stigma attached to",
    "stipulate": "Band 8.0+：regulations stipulate that...",
    "substantiate": "Band 8.0+：substantiate an argument with data",
    "superfluous": "Band 8.0+：eliminate superfluous bureaucracy",
    "supersede": "Band 8.0+：digital media has superseded print",
    "tangible": "Band 8.0+：yield tangible benefits（切实的）",
    "untenable": "Band 8.0+：economically untenable（难以维系的）",
    "in that": "Band 8.0+ 正式因果连词：精确引出原因，替代 because",
    "in so far as": "Band 8.0+ 程度限定：在……的程度上",
    "by no means": "Band 8.0+ 强否定：绝非（放句首需部分倒装）",
    "at the expense of": "Task 2 高频代价搭配：以牺牲……为代价",
    "give rise to": "Band 7.5+ 因果搭配：引发、导致（替换 cause）",
    "in light of": "Band 7.5+ 介词短语：鉴于、考虑到",
    "on the basis of": "高频论据引出：基于……",
    "stem from sth": "高频溯源搭配：源于……（替换 come from）",
    "pose a threat": "高频危机搭配：pose a serious threat to",
    "take measures to do": "高频对策搭配：take concrete measures to",
    "in accordance with": "Band 8.0+ 正式搭配：依照、符合",
    "in conjunction with": "Band 8.0+ 正式搭配：与……共同/结合",
    "with respect to sth": "Band 8.0+ 话题限定：关于、就……而言",
    "as opposed to": "高频对比搭配：而不是、与……相对",
    "in terms of sth": "高频维度限定：就……方面而言",
    "shed light on sth": "Band 8.0+ 学术表达：阐明、揭示",
    "be instrumental in sth": "Band 8.0+ 搭配：在……中起关键作用",
    "lie at the heart of sth": "Band 8.0+ 搭配：是……的核心所在",
    "in short supply": "Band 7.5+ 搭配：供应短缺、匮乏",
    "per capita": "Task 1/2 学术词块：人均（GDP / income per capita）",
    "to some extent": "Task 2 辩证限定：在某种程度上",
    "on the other hand": "Task 2 双边转折：另一方面",
    "in the long run": "Task 2 辩证视角：从长远来看",
    "play an important role in": "核心句型：可升格为 play a pivotal/vital role in",
    "account for sth": "Task 1 核心占比动词：占……比例；解释……原因",
    "attribute sth to sth": "Band 7.5 归因动词：把……归因于……",
    "deprive sb of sth": "Band 7.5 搭配：剥夺某人……",
    "be vulnerable to": "Band 7.5 搭配：易受……伤害/影响",
    # --- Reading High-Frequency Synonym Paraphrase Anchors ---
    "abundant": "阅读同义替换：plentiful / ample / copious",
    "adapt": "阅读同义替换：adjust / modify / acclimatize",
    "ancient": "阅读同义替换：archaic / prehistoric / early",
    "apparent": "阅读同义替换：obvious / evident / noticeable",
    "assess": "阅读同义替换：evaluate / appraise / gauge",
    "assume": "阅读同义替换：presume / suppose / hypothesize",
    "authentic": "阅读同义替换：genuine / real / original",
    "barrier": "阅读同义替换：obstacle / hurdle / impediment",
    "cease": "阅读同义替换：stop / halt / terminate",
    "chronic": "阅读同义替换：persistent / long-term / prolonged",
    "coincide": "阅读同义替换：occur simultaneously / overlap",
    "collapse": "阅读同义替换：crumble / break down / fail",
    "commence": "阅读同义替换：begin / initiate / launch",
    "compile": "阅读同义替换：collect / assemble / gather",
    "conceal": "阅读同义替换：hide / obscure / disguise",
    "confirm": "阅读同义替换：verify / corroborate / validate",
    "consent": "阅读同义替换：agree / permit / approve",
    "contradict": "阅读同义替换：conflict with / refute / oppose",
    "convey": "阅读同义替换：communicate / express / transmit",
    "crucial": "阅读同义替换：vital / pivotal / essential",
    "decay": "阅读同义替换：decompose / rot / deteriorate",
    "deceive": "阅读同义替换：mislead / trick / delude",
    "decline": "阅读同义替换：decrease / drop / dwindle",
    "deduce": "阅读同义替换：infer / conclude / reason",
    "dense": "阅读同义替换：thick / compact / concentrated",
    "depict": "阅读同义替换：portray / illustrate / represent",
    "derive": "阅读同义替换：originate from / stem from / obtain",
    "detect": "阅读同义替换：spot / identify / uncover",
    "deviate": "阅读同义替换：diverge / depart / stray",
    "diminish": "阅读同义替换：reduce / lessen / decline",
    "discard": "阅读同义替换：abandon / dispose of / reject",
    "disclose": "阅读同义替换：reveal / uncover / expose",
    "disperse": "阅读同义替换：scatter / spread / diffuse",
    "disrupt": "阅读同义替换：interrupt / disturb / upset",
    "distinct": "阅读同义替换：different / separate / unique",
    "distort": "阅读同义替换：twist / misrepresent / warp",
    "dominate": "阅读同义替换：control / prevail / govern",
    "durable": "阅读同义替换：long-lasting / sturdy / resilient",
    "elicit": "阅读同义替换：draw out / evoke / provoke",
    "emerge": "阅读同义替换：appear / arise / surface",
    "emit": "阅读同义替换：release / give off / discharge",
    "empirical": "阅读同义替换：experimental / observed / evidence-based",
    "encompass": "阅读同义替换：include / cover / embrace",
    "encounter": "阅读同义替换：meet / face / come across",
    "endure": "阅读同义替换：last / persist / withstand",
    "enormous": "阅读同义替换：vast / immense / colossal",
    "estimate": "阅读同义替换：approximate / calculate / gauge",
    "evade": "阅读同义替换：avoid / escape / elude",
    "evident": "阅读同义替换：clear / obvious / apparent",
    "exceed": "阅读同义替换：surpass / outstrip / go beyond",
    "exclude": "阅读同义替换：omit / leave out / bar",
    "exotic": "阅读同义替换：foreign / unusual / non-native",
    "explicit": "阅读同义替换：clear / direct / unambiguous",
    "expose": "阅读同义替换：reveal / uncover / subject to",
    "extinct": "阅读同义替换：died out / vanished / wiped out",
    "extract": "阅读同义替换：remove / draw out / obtain",
    "fabricate": "阅读同义替换：invent / manufacture / forge",
    "flourish": "阅读同义替换：thrive / prosper / boom",
    "fragile": "阅读同义替换：delicate / brittle / vulnerable",
    "fundamental": "阅读同义替换：basic / core / underlying",
    "halt": "阅读同义替换：stop / cease / suspend",
    "harness": "阅读同义替换：utilize / exploit / tap into",
    "hypothesis": "阅读同义替换：theory / assumption / proposition",
    "identical": "阅读同义替换：same / exact / indistinguishable",
    "identify": "阅读同义替换：recognize / pinpoint / detect",
    "ignore": "阅读同义替换：disregard / overlook / neglect",
    "illustrate": "阅读同义替换：demonstrate / show / exemplify",
    "immense": "阅读同义替换：huge / vast / enormous",
    "implicit": "阅读同义替换：implied / unspoken / indirect",
    "imply": "阅读同义替换：suggest / hint / indicate",
    "indigenous": "阅读同义替换：native / local / aboriginal",
    "infer": "阅读同义替换：deduce / conclude / gather",
    "inherent": "阅读同义替换：intrinsic / built-in / innate",
    "inhibit": "阅读同义替换：restrain / hinder / suppress",
    "initial": "阅读同义替换：first / original / preliminary",
    "initiate": "阅读同义替换：start / launch / trigger",
    "inspect": "阅读同义替换：examine / check / scrutinize",
    "intact": "阅读同义替换：undamaged / whole / unbroken",
    "intense": "阅读同义替换：strong / extreme / severe",
    "interpret": "阅读同义替换：explain / decode / construe",
    "intrinsic": "阅读同义替换：inherent / innate / essential",
    "investigate": "阅读同义替换：examine / explore / probe",
    "isolate": "阅读同义替换：separate / detach / segregate",
    "launch": "阅读同义替换：start / initiate / introduce",
    "lethal": "阅读同义替换：fatal / deadly / mortal",
    "locate": "阅读同义替换：find / pinpoint / situate",
    "massive": "阅读同义替换：huge / vast / substantial",
    "mere": "阅读同义替换：only / sheer / simple",
    "mimic": "阅读同义替换：imitate / copy / simulate",
    "modify": "阅读同义替换：alter / adjust / revise",
    "monitor": "阅读同义替换：track / observe / supervise",
    "mutual": "阅读同义替换：shared / reciprocal / common",
    "notion": "阅读同义替换：idea / concept / belief",
    "numerous": "阅读同义替换：many / countless / abundant",
    "objective": "阅读同义替换：unbiased / impartial；n. 目标",
    "obscure": "阅读同义替换：unclear / vague / little-known",
    "observe": "阅读同义替换：notice / watch / monitor",
    "obtain": "阅读同义替换：get / acquire / gain",
    "obvious": "阅读同义替换：clear / apparent / evident",
    "occur": "阅读同义替换：happen / take place / arise",
    "ongoing": "阅读同义替换：continuing / persistent / in progress",
    "originate": "阅读同义替换：begin / stem from / arise",
    "outcome": "阅读同义替换：result / consequence / effect",
    "parameter": "阅读同义替换：limit / boundary / criterion",
    "participate": "阅读同义替换：take part / engage / join",
    "perceive": "阅读同义替换：see / view / recognize",
    "perpetual": "阅读同义替换：continuous / endless / permanent",
    "ponder": "阅读同义替换：consider / contemplate / reflect on",
    "portion": "阅读同义替换：part / share / segment",
    "potential": "阅读同义替换：possible / latent；n. 潜力",
    "precede": "阅读同义替换：come before / predate / lead",
    "predict": "阅读同义替换：forecast / foresee / anticipate",
    "preliminary": "阅读同义替换：initial / early / preparatory",
    "prevent": "阅读同义替换：stop / hinder / avert",
    "previous": "阅读同义替换：prior / earlier / former",
    "primary": "阅读同义替换：main / chief / principal",
    "primitive": "阅读同义替换：early / basic / rudimentary",
    "proceed": "阅读同义替换：continue / advance / go ahead",
    "profound": "阅读同义替换：deep / intense / far-reaching",
    "prohibit": "阅读同义替换：ban / forbid / bar",
    "qualitative": "阅读高频：定性的（对比 quantitative 定量的）",
    "radical": "阅读同义替换：drastic / fundamental / extreme",
    "random": "阅读同义替换：arbitrary / haphazard / chance",
    "rational": "阅读同义替换：logical / reasonable / sensible",
    "raw": "阅读同义替换：unprocessed / crude / natural",
    "reflect": "阅读同义替换：show / mirror / contemplate",
    "region": "阅读同义替换：area / zone / territory",
    "regional": "阅读同义替换：local / territorial / provincial",
    "reject": "阅读同义替换：refuse / decline / dismiss",
    "relationship": "阅读同义替换：connection / link / correlation",
    "remain": "阅读同义替换：stay / persist / be left",
    "remote": "阅读同义替换：distant / isolated / far-off",
    "replicate": "阅读同义替换：copy / duplicate / reproduce",
    "resemble": "阅读同义替换：look like / mirror / parallel",
    "restore": "阅读同义替换：repair / revive / bring back",
    "reveal": "阅读同义替换：show / disclose / uncover",
    "reverse": "阅读同义替换：invert / overturn / undo",
    "revive": "阅读同义替换：restore / renew / revitalize",
    "sacred": "阅读同义替换：holy / revered / inviolable",
    "scatter": "阅读同义替换：disperse / spread / strew",
    "scheme": "阅读同义替换：plan / program / project",
    "scope": "阅读同义替换：range / extent / reach",
    "secure": "阅读同义替换：safe / obtain / fasten",
    "seek": "阅读同义替换：look for / pursue / aim to",
    "select": "阅读同义替换：choose / pick / opt for",
    "sequence": "阅读同义替换：order / series / progression",
    "severe": "阅读同义替换：harsh / serious / acute",
    "shift": "阅读同义替换：change / move / transition",
    "simulate": "阅读同义替换：imitate / mimic / model",
    "source": "阅读同义替换：origin / root / supply",
    "span": "阅读同义替换：extend across / cover / period",
    "specific": "阅读同义替换：particular / exact / concrete",
    "specify": "阅读同义替换：state clearly / define / pinpoint",
    "speculate": "阅读同义替换：guess / hypothesize / conjecture",
    "static": "阅读同义替换：unchanging / fixed / stationary",
    "status": "阅读同义替换：rank / position / standing",
    "structure": "阅读同义替换：framework / form / organization",
    "subsequent": "阅读同义替换：following / later / ensuing",
    "substitute": "阅读同义替换：replace / alternative / stand-in",
    "survive": "阅读同义替换：endure / outlive / remain alive",
    "suspend": "阅读同义替换：pause / halt / hang",
    "terminate": "阅读同义替换：end / conclude / halt",
    "thereby": "阅读逻辑词：因此、从而（因果定位）",
    "tiny": "阅读同义替换：minute / minuscule / negligible",
    "tolerate": "阅读同义替换：endure / put up with / accept",
    "trace": "阅读同义替换：track / follow / vestige",
    "transfer": "阅读同义替换：move / shift / transmit",
    "transient": "阅读同义替换：temporary / fleeting / brief",
    "transmit": "阅读同义替换：send / pass on / broadcast",
    "ultimate": "阅读同义替换：final / eventual / fundamental",
    "undergo": "阅读同义替换：experience / go through / endure",
    "unique": "阅读同义替换：distinctive / one of a kind / sole",
    "utilise": "阅读同义替换：use / employ / harness",
    "vague": "阅读同义替换：unclear / ambiguous / obscure",
    "valid": "阅读同义替换：sound / legitimate / well-founded",
    "vanish": "阅读同义替换：disappear / fade away / die out",
    "vary": "阅读同义替换：differ / change / fluctuate",
    "verify": "阅读同义替换：confirm / check / validate",
    "versatile": "阅读同义替换：adaptable / multi-purpose / flexible",
    "via": "阅读同义替换：through / by way of / by means of",
    "vigorous": "阅读同义替换：energetic / strong / robust",
    "virtual": "阅读同义替换：almost / digital / simulated",
    "visible": "阅读同义替换：apparent / noticeable / observable",
    "vivid": "阅读同义替换：clear / bright / graphic",
    "withstand": "阅读同义替换：endure / resist / bear",
    "originate in": "阅读定位词组：起源于（常替换 begin / come from）",
    "be native to": "阅读生态词组：原产于（同 indigenous to）",
    "be devoid of sth": "阅读 Band 8.0 否定替换：完全缺乏（同 lack completely）",
    "the advent of…": "阅读时间定位：……的到来/出现",
    "a far cry from sth": "阅读对比替换：与……大相径庭",
    "date from": "阅读历史定位：追溯到（同 date back to）",
    "come to light": "阅读发现替换：真相大白、被发现",
    # --- Speaking Natural Usage Cues ---
    "hectic": "Part 1/2 生活题：lead a hectic life（替换 very busy）",
    "unwind": "Part 1/2 休闲题：unwind after a long day（解压放松）",
    "memorable": "Part 2 经历题：a truly memorable experience",
    "affordable": "Part 1/2 消费题：budget-friendly / affordable",
    "picturesque": "Part 2 地点题：a picturesque town（风景如画）",
    "breathtaking": "Part 2 风景题：breathtaking views（美到窒息）",
    "vibrant": "Part 2 城市题：a vibrant atmosphere（充满活力）",
    "bustling": "Part 2 街区题：a bustling street/market（熙熙攘攘）",
    "cosy": "Part 1 居住题：a cosy café/room（温馨舒适）",
    "rewarding": "Part 2 经历/工作题：deeply rewarding（很有成就感）",
    "exhausting": "Part 2 感受题：mentally/physically exhausting",
    "nostalgic": "Part 2 回忆题：feel nostalgic about childhood",
    "overwhelmed": "Part 3 压力题：feel overwhelmed by deadlines",
    "generous": "Part 2 人物题：warm-hearted and generous",
    "dependable": "Part 2 人物题：reliable and dependable",
    "outgoing": "Part 2 人物题：outgoing and approachable",
    "easy-going": "Part 2 人物题：easy-going and laid-back",
    "stubborn": "Part 2 人物题：a bit stubborn at times",
    "hilarious": "Part 2 趣事题：absolutely hilarious（替换 very funny）",
    "tedious": "Part 1/3 吐槽题：repetitive and tedious（替换 boring）",
    "fascinating": "Part 2 兴趣题：find it utterly fascinating",
    "stunning": "Part 2 外观/风景题：absolutely stunning",
    "gorgeous": "Part 2 风景/美食题：gorgeous scenery/weather",
    "refreshing": "Part 2 体验题：a refreshing change of pace",
    "genuine": "Part 2 人物题：sincere and genuine",
    "spacious": "Part 1 住房题：bright and spacious（宽敞明亮）",
    "convenient": "Part 1 生活题：super convenient to get around",
    "enthusiastic": "Part 2 人物题：be enthusiastic about",
    "reluctant": "Part 3 观点题：be reluctant to change",
    "sympathetic": "Part 2 人物题：understanding and sympathetic",
    "optimistic": "Part 3 展望题：remain optimistic about",
    "pessimistic": "Part 3 观点题：sound a bit pessimistic",
    "atmosphere": "Part 1/2 地点题：a relaxed/lively atmosphere",
    "leisure": "Part 1 休闲题：in my leisure time（注意 ei 顺序）",
    "routine": "Part 1 日常题：stick to a daily routine",
    "cuisine": "Part 1/2 美食题：authentic local cuisine",
    "hospitality": "Part 2 旅行题：warm local hospitality",
    "hospitable": "Part 2 人物/地点题：warm and hospitable",
    "hassle": "Part 1/3 口语高频：avoid the hassle of（省去麻烦）",
    "handy": "Part 1/2 物品题：come in really handy（很实用）",
    "mediocre": "Part 2/3 评价题：pretty mediocre（平庸的）",
    "tranquility": "Part 2 地点题：a sense of tranquility（宁静）",
    "gregarious": "Band 8.0 人物题：outgoing and gregarious（爱社交的）",
    "meticulous": "Band 8.0 人物题：meticulous attention to detail",
    "monotonous": "Band 8.0 工作/日常：a monotonous routine（单调乏味）",
    "idyllic": "Band 8.0 地点题：an idyllic countryside village",
    "when it comes to": "Part 1/3 话题切入：说到……（后接名词/动名词）",
    "for the most part": "Part 1/3 概括过渡：在很大程度上",
    "make the most of": "Part 2/3 积极表达：充分利用",
    "all in all": "Part 2/3 自然收尾：总而言之",
    "on the whole": "Part 3 总体评价：总的来说",
    "come up with sth": "Part 2/3 想法表达：想出（点子/办法）",
    "keep up with": "Part 3 节奏/科技题：跟上……的步伐",
    "take… for granted": "Part 3 深度观点：把……视为理所当然",
    "jump to conclusions": "Part 3 理性辩证：草率下结论",
    "all walks of life": "Part 3 社会人群：各行各业的人",
    "around the corner": "Part 1/2 地点/时间：近在咫尺 / 即将到来",
    "look on the bright side": "Part 2/3 积极态度：往好的一面看",
    "make a difference": "Part 3 价值升华：产生积极影响",
    "have sth in common": "Part 2 人物/社交：有共同之处",
    "keep in touch": "Part 1/2 社交题：保持联系",
    "be worth doing sth": "Part 1/2 推荐句型：非常值得一试",
    "bear in mind": "Part 3 提醒补充：记住、考虑到",
    "as far as… is concerned": "Part 3 亮明观点：就……而言",
    "not necessarily": "Part 3 辩证反驳：未必如此",
    "at first glance": "Part 3 深度剖析：乍一看（后接转折）",
    "go without saying": "Part 3 强肯定：不言而喻",
    "let alone": "Part 3 递进强调：更不用说",
    "be taken aback": "Part 2 故事细节：大吃一惊",
    # --- Additional High-ROI Writing T1 Core Collocations ---
    "achieve": "高频搭配：achieve sustainable growth / one's goals",
    "address": "高频及物动词：address the root cause（不加 to）",
    "adopt": "高频搭配：adopt a balanced approach / strict measures",
    "advantage": "高频搭配：enjoy a competitive advantage over",
    "affect": "动词（辨析 effect 名词）：adversely affect health",
    "analyse": "高频搭配：analyse data/trends objectively",
    "argue": "高频观点句：Critics argue that...",
    "balance": "高频搭配：strike a healthy balance between A and B",
    "beneficial": "高频搭配：be mutually beneficial to（替换 good）",
    "benefit": "高频搭配：reap long-term benefits from",
    "boost": "高频搭配：boost economic growth / morale",
    "challenge": "高频搭配：pose a formidable challenge to",
    "compare": "Task 1 高频：compared with/to...（数据对比）",
    "compete": "高频搭配：compete fiercely in the global market",
    "conclude": "结尾高频：draw a conclusion / conclude that",
    "consequence": "高频搭配：face far-reaching consequences",
    "consider": "高频搭配：take ... into consideration",
    "consume": "高频搭配：consume excessive energy/resources",
    "contrast": "对比衔接：By contrast, ... / in stark contrast to",
    "contribute": "固定搭配：contribute significantly to（后接名词/动名词）",
    "cooperate": "高频搭配：cooperate closely on global issues",
    "criticise": "高频搭配：be widely criticised for",
    "debate": "开头高频：spark a heated debate over",
    "decrease": "Task 1 下降：decrease steadily / a slight decrease",
    "demand": "高频搭配：meet the surging demand for",
    "demonstrate": "高频搭配：clearly demonstrate a link between",
    "despite": "介词（不加 of）：Despite these drawbacks, ...",
    "develop": "高频搭配：develop critical thinking / infrastructure",
    "disadvantage": "高频搭配：outweigh the potential disadvantages",
    "discourage": "固定搭配：discourage people from driving",
    "distribute": "高频搭配：distribute wealth/resources equitably",
    "diverse": "高频搭配：a culturally diverse society",
    "dramatic": "Task 1 剧烈变化：witness a dramatic rise/fall",
    "drawback": "高频替换 disadvantage：a major drawback of",
    "economic": "辨析：economic(经济的) ≠ economical(节俭的)",
    "effective": "高频搭配：prove to be a cost-effective measure",
    "efficiency": "高频搭配：enhance energy/operational efficiency",
    "eliminate": "高频搭配：eliminate poverty / discrimination",
    "employ": "高频搭配：employ advanced technology / local staff",
    "enable": "核心句型：enable individuals to pursue higher education",
    "encourage": "高频搭配：encourage citizens to use public transit",
    "enhance": "高频替换 improve：enhance the quality of life",
    "ensure": "高频搭配：ensure equal access to education",
    "equal": "高频搭配：guarantee equal opportunities for all",
    "essential": "高频搭配：play an essential role in",
    "establish": "高频搭配：establish strict guidelines/standards",
    "evaluate": "高频搭配：evaluate the long-term impact of",
    "evolve": "高频搭配：continuously evolve in response to",
    "expand": "高频搭配：expand public transport networks",
    "factor": "高频搭配：a decisive/contributing factor in",
    "financial": "高频搭配：ease the financial burden on families",
    "freedom": "高频搭配：freedom of expression / personal freedom",
    "generate": "高频搭配：generate employment / clean electricity",
    "global": "高频搭配：tackle pressing global challenges",
    "gradual": "Task 1 缓变：experience a gradual decline",
    "growth": "高频搭配：fuel rapid economic growth",
    "harmful": "高频搭配：be harmful to（Band 7.5 升格 detrimental）",
    "impact": "高频搭配：exert a profound impact on",
    "improve": "高频搭配：significantly improve living standards",
    "increase": "Task 1 趋势：increase sharply / a steady increase",
    "independent": "高频搭配：foster independent thinking",
    "indicate": "Task 1 综述：The chart indicates that...",
    "individual": "高频搭配：at both the individual and societal levels",
    "influence": "高频搭配：exert considerable influence over",
    "integrate": "高频搭配：integrate technology into classrooms",
    "invest": "固定搭配：invest heavily in renewable energy",
    "issue": "高频替换 problem：address pressing social issues",
    "justify": "高频搭配：justify high public expenditure",
    "lack": "动词不加 of，名词加 of：lack funding / a lack of",
    "legal": "高频搭配：enforce strict legal frameworks",
    "limit": "高频搭配：impose strict limits on emissions",
    "maintain": "高频搭配：maintain social stability / a healthy diet",
    "major": "高频搭配：play a major role / a major concern",
    "majority": "Task 1 占比：the vast majority of respondents",
    "moderate": "Task 1 温和变化：a moderate increase in",
    "motivate": "高频搭配：motivate employees to innovate",
    "negative": "高频搭配：have a negative impact（升格 adverse）",
    "neglect": "高频搭配：neglect mental health / rural areas",
    "opportunity": "高频搭配：create lucrative career opportunities",
    "oppose": "及物动词：strongly oppose the proposal",
    "overcome": "高频搭配：overcome financial/cultural barriers",
    "overlook": "高频搭配：it would be unwise to overlook...",
    "policy": "高频搭配：formulate/implement public policies",
    "pollute": "环保动词：heavily pollute rivers and air",
    "population": "高频搭配：an ageing/growing urban population",
    "positive": "高频搭配：yield positive outcomes",
    "poverty": "高频搭配：alleviate extreme poverty",
    "preserve": "高频搭配：preserve cultural heritage / ecosystems",
    "priority": "高频搭配：give top priority to healthcare",
    "privacy": "科技高频：safeguard personal/data privacy",
    "promote": "高频搭配：promote gender equality / well-being",
    "proportion": "Task 1 核心占比：account for the largest proportion",
    "propose": "高频搭配：propose viable solutions",
    "protect": "高频搭配：protect endangered wildlife / consumers",
    "provide": "固定搭配：provide citizens with affordable housing",
    "rapid": "高频搭配：undergo rapid urbanization",
    "reduce": "高频搭配：substantially reduce carbon emissions",
    "reform": "高频搭配：carry out educational/tax reforms",
    "regulate": "高频搭配：strictly regulate online content",
    "relevant": "高频搭配：acquire job-relevant skills",
    "rely": "固定搭配：rely heavily on fossil fuels",
    "require": "高频搭配：require joint global efforts",
    "responsibility": "高频搭配：shoulder/assume social responsibility",
    "restrict": "高频搭配：restrict access to harmful content",
    "retain": "高频搭配：attract and retain skilled talent",
    "significant": "高频替换 big：make a significant contribution",
    "similar": "对比句型：follow a similar upward trend",
    "solution": "固定搭配：a long-term solution to（用介词 to）",
    "solve": "高频搭配：effectively solve（升格 address/resolve）",
    "stable": "Task 1 持平：remain relatively stable throughout",
    "steady": "Task 1 平稳：show a steady upward trend",
    "strategy": "高频搭配：adopt an effective long-term strategy",
    "strengthen": "高频搭配：strengthen international cooperation",
    "strict": "高频搭配：impose strict penalties（升格 stringent）",
    "sufficient": "高频搭配：allocate sufficient funding to",
    "support": "高频搭配：provide strong financial support for",
    "sustain": "高频搭配：sustain rapid economic growth",
    "tackle": "高频搭配：tackle climate change / unemployment",
    "threaten": "高频搭配：threaten marine biodiversity",
    "traditional": "高频搭配：preserve traditional craftsmanship",
    "transform": "高频搭配：fundamentally transform how we work",
    "trend": "高频搭配：reverse this alarming trend",
    "unemployment": "高频搭配：curb youth unemployment",
    "urban": "高频搭配：urban sprawl / urban infrastructure",
    "widespread": "高频搭配：gain widespread public support",
    "workforce": "高频搭配：a highly skilled workforce",
    # --- Additional Reading T1 Core Phrase/Word Anchors ---
    "refer to": "阅读定位词组：指代、提及（常考代词/术语指代）",
    "cope with": "阅读同义替换：deal with / handle / manage",
    "carry out": "阅读同义替换：conduct / perform / execute",
    "take place": "高频短语：发生（同 occur / happen，不及物无被动）",
    "look into sth": "阅读同义替换：investigate / examine / probe",
    "build up": "阅读同义替换：accumulate / increase / develop",
    "speed up": "阅读同义替换：accelerate / quicken / hasten",
    "be known as sth": "阅读定义定位：被称为（常引出专有名词）",
    "a number of": "阅读数量替换：several / various（复数谓语）",
    "a great deal": "阅读数量替换：substantially / a large amount",
    "in return": "阅读逻辑词组：作为回报/交换",
    "result in sth": "写作高频因果：导致（后接结果，区别 result from）",
    "result from sth": "写作高频因果：源于（后接原因，区别 result in）",
    "be designed to do": "阅读目的定位：旨在……（同 aim to / intended to）",
    "appeal to sb": "阅读同义替换：attract / interest / fascinate",
    "take over": "阅读同义替换：replace / assume control of",
    "make up": "阅读多义词组：构成/占比（同 constitute / account for）",
    "search for": "阅读同义替换：seek / look for / hunt for",
    "escape from": "阅读同义替换：flee / evade / break free from",
    # --- Additional Speaking T1 Natural Usage Cues ---
    "comfortable": "Part 1 居住/穿着：feel completely comfortable",
    "friendly": "Part 1/2 人物/邻里：warm and friendly",
    "honest": "Part 2 人物题：brutally honest / down-to-earth",
    "patient": "Part 2 人物题：incredibly patient and supportive",
    "creative": "Part 2 兴趣/人物：a creative outlet（创意出口）",
    "energetic": "Part 1/2 人物/状态：feel refreshed and energetic",
    "relax": "Part 1 休闲题：help me relax and unwind",
    "boring": "Part 1/3 口语升级：可替换成 tedious / monotonous",
    "exciting": "Part 2 体验题：可升级为 thrilling / exhilarating",
    "amazing": "Part 2 评价题：可升级为 breathtaking / stunning",
    "awful": "Part 2 吐槽题：had an awful experience（糟糕透了）",
    "cheerful": "Part 2 人物题：always upbeat and cheerful",
    "curious": "Part 2 兴趣题：be naturally curious about",
    "reliable": "Part 2 人物题：someone I can always count on",
    "ambitious": "Part 2 人物题：driven and ambitious",
    "thoughtful": "Part 2 人物题：kind and thoughtful（体贴周到）",
    "humble": "Part 2 人物题：modest and humble（谦逊低调）",
    "casual": "Part 1 穿着/社交：keep it casual and relaxed",
    "fashionable": "Part 1 穿搭题：trendy and fashionable",
    "peaceful": "Part 2 地点题：quiet and peaceful（升级 tranquil）",
    "tidy": "Part 1 习惯题：keep my room neat and tidy",
    "punctual": "Part 2 人物/习惯：always punctual / on time",
    "appreciate": "Part 2/3 表达感谢：genuinely appreciate...",
    "recommend": "Part 2 推荐结尾：I'd highly recommend visiting...",
    "celebrate": "Part 1/2 节日题：gather with family to celebrate",
    "explore": "Part 2 旅行题：explore off-the-beaten-track spots",
    "hobby": "Part 1 兴趣题：pick up a new hobby / pastime",
    "scenery": "Part 2 地点题：不可数名词（breathtaking scenery）",
    "frankly": "Part 3 坦诚表态：Frankly speaking, ...",
    "honestly": "Part 1/3 自然过渡：To be completely honest, ...",
    "actually": "Part 1 自然修正：Well, actually, ...",
    "definitely": "Part 1 肯定回答：Yes, definitely!（避免只答 Yes）",
    "personally": "Part 3 亮明立场：Personally, I'm inclined to think...",
    "occasionally": "Part 1 频率表达：every once in a while / occasionally",
    "unfortunately": "Part 2/3 转折铺垫：Unfortunately, due to...",
    "worthwhile": "Part 2/3 总结评价：a genuinely worthwhile experience",
}

_MODULE_SPECIFIC_TIPS: dict[tuple[str, str], str] = {
    ("listening", "locate"): "地图定位词：be located in/next to",
    ("listening", "confirm"): "Part 1 预订高频：confirm a reservation",
    ("reading", "reliable"): "阅读同义替换：dependable / trustworthy / consistent",
    ("speaking", "vivid"): "Part 2 回忆题：have a vivid memory of",
    ("writing", "thereby"): "Band 7.5 因果衔接：thereby reducing costs（后接 doing）",
    ("writing", "predict"): "高频搭配：predict future trends（替换 forecast）",
    ("writing", "exceed"): "Task 1 对比：far exceed the figure for...",
    ("writing", "prohibit"): "高频搭配：strictly prohibit smoking in public",
    ("writing", "assess"): "高频搭配：assess the long-term impact of",
    ("writing", "decline"): "Task 1 下降：decline steadily / a sharp decline",
    ("writing", "participate"): "固定搭配：actively participate in community life",
    ("writing", "prevent"): "固定搭配：prevent sb from doing sth",
}

_DOUBLE_LETTER_RE = re.compile(r"([bcdfglmnprst])\1")


def _adapt_tip_to_module(tip: str, mod: str) -> str:
    """Keep tip phrasing 100% consistent with the item's target module."""
    if not tip:
        return ""
    if mod == "writing" and tip.startswith("阅读同义替换："):
        return "写作高分替换：" + tip[len("阅读同义替换："):]
    if mod == "speaking" and tip.startswith("阅读同义替换："):
        return "口语地道替换：" + tip[len("阅读同义替换："):]
    if mod == "listening" and tip.startswith("阅读同义替换："):
        return "听力同义替换：" + tip[len("阅读同义替换："):]
    return tip


def build_exam_tip(word: str, meaning: str, mod: str, tier: str, kind: str) -> str:
    """Return a concise, module-consistent, high-ROI exam tip for core items, or ''."""
    if tier == "T4":
        return ""
    key = norm_key(word)
    if (mod, key) in _MODULE_SPECIFIC_TIPS:
        return _MODULE_SPECIFIC_TIPS[(mod, key)]
    if key in CURATED_TIPS:
        return _adapt_tip_to_module(CURATED_TIPS[key], mod)
    if kind == "word":
        for var in spelling_variants(key):
            if (mod, var) in _MODULE_SPECIFIC_TIPS:
                return _MODULE_SPECIFIC_TIPS[(mod, var)]
            if var in CURATED_TIPS:
                return _adapt_tip_to_module(CURATED_TIPS[var], mod)

    # Auto-detect genuine spelling traps for remaining Listening T1/T2 single words
    if mod == "listening" and tier in ("T1", "T2") and kind == "word" and len(key) >= 6:
        w_clean = re.sub(r"[^a-z]", "", key)
        doubles = _DOUBLE_LETTER_RE.findall(w_clean)
        if doubles:
            uniq = list(dict.fromkeys(doubles))
            if len(uniq) >= 2:
                return f"拼写易错：注意双 {uniq[0]} 双 {uniq[1]}"
            return f"拼写易错：注意双 {uniq[0]}"
        if "ie" in w_clean:
            return "拼写易错：注意 ie 顺序"
        if "ei" in w_clean:
            return "拼写易错：注意 ei 顺序"
        if "ph" in w_clean:
            return "拼写易错：ph 发 /f/"
        if w_clean.endswith(("ance", "ancy")):
            return "拼写易错：注意 -ance 结尾（非 ence）"
        if w_clean.endswith(("ence", "ency")):
            return "拼写易错：注意 -ence 结尾（非 ance）"
        if w_clean.endswith("ible"):
            return "拼写易错：注意 -ible 结尾（非 able）"
        if w_clean.endswith(("tory", "tary", "sary", "cary")):
            return f"拼写易错：注意 -{w_clean[-4:]} 结尾"
        if w_clean.endswith("our"):
            return "英式拼写 -our（美式 -or 亦接受）"
    return ""


# =============================================================================
# Text Normalization & Pure-Stdlib PDF ToUnicode CMap Extractor
# =============================================================================

def clean_str(text: str, *, preserve_ascii_ellipsis: bool = True) -> str:
    """Normalize NFKC, map CJK Radicals Supplement & glyph glitches, and collapse spaces."""
    s = unicodedata.normalize("NFKC", text)
    s = "".join(RADICAL_FIX.get(ch, ch) for ch in s)
    if not preserve_ascii_ellipsis:
        s = s.replace("...", "…")
    return re.sub(r"\s+", " ", s).strip()


def clean_word(text: str) -> str:
    """Clean an English headword/phrase (keeping ASCII '...' and fixing wrapped hyphen spacing like 'quake- resistant')."""
    s = clean_str(text, preserve_ascii_ellipsis=True).replace("…", "...")
    return re.sub(r"-\s+", "-", s)


def clean_meaning(text: str) -> str:
    """Clean a meaning string, fix glued POS tags & stray punctuation, and sanitize dictation phrasing."""
    s = clean_str(text, preserve_ascii_ellipsis=False).replace("\u542c\u5199", "听音拼写")
    # Insert ';' if a CJK char or ')' is directly glued to a POS marker (e.g. 出庭vlink. / 羊圈suff.)
    s = GLUED_POS_RE.sub(r"\1;\2", s)
    s = re.sub(r"[;；]{2,}", ";", s)
    s = re.sub(r"[,，]{2,}", ",", s)
    s = re.sub(r"[,，];|;[,，]", ";", s)
    s = re.sub(r"\(\s+", "(", s)
    s = re.sub(r"\s+\)", ")", s)
    s = s.strip(" ;；,，:")
    return s


def norm_key(word: str) -> str:
    """Canonical deduplication key for a word or phrase."""
    return re.sub(r"\s+", " ", clean_word(word).lower())


def parse_pdf_objects(raw: bytes) -> dict[int, tuple[bytes, bytes]]:
    """Parse PDF indirect objects cleanly respecting /Length for binary streams."""
    objs: dict[int, tuple[bytes, bytes]] = {}
    hdr_re = re.compile(rb"(?:^|[\r\n])(\d+)\s+0\s+obj\b")
    pos = 0
    total_len = len(raw)

    while True:
        match = hdr_re.search(raw, pos)
        if not match:
            break
        oid = int(match.group(1))
        body_start = match.end()
        endobj_pos = raw.find(b"endobj", body_start)
        stream_pos = raw.find(b"stream", body_start, endobj_pos if endobj_pos != -1 else total_len)

        if stream_pos != -1 and (endobj_pos == -1 or stream_pos < endobj_pos):
            dict_bytes = raw[body_start:stream_pos]
            s_start = stream_pos + 6
            if raw[s_start : s_start + 2] == b"\r\n":
                s_start += 2
            elif raw[s_start : s_start + 1] in (b"\n", b"\r"):
                s_start += 1

            mlen = re.search(rb"/Length\s+(\d+)(?!\s+\d+\s+R)", dict_bytes)
            if mlen:
                slen = int(mlen.group(1))
                stream_bytes = raw[s_start : s_start + slen]
                after = s_start + slen
                e_endobj = raw.find(b"endobj", after)
                pos = e_endobj + 6 if e_endobj != -1 else after
            else:
                es = raw.find(b"endstream", s_start)
                stream_bytes = raw[s_start:es].rstrip(b"\r\n") if es != -1 else b""
                e_endobj = raw.find(b"endobj", es if es != -1 else s_start)
                pos = e_endobj + 6 if e_endobj != -1 else total_len
            objs[oid] = (dict_bytes, stream_bytes)
        else:
            if endobj_pos == -1:
                break
            objs[oid] = (raw[body_start:endobj_pos], b"")
            pos = endobj_pos + 6
    return objs


def parse_cmap(data: bytes) -> tuple[dict[int, str], int]:
    """Parse a PDF ToUnicode CMap stream, returning (code_to_unicode, byte_width)."""
    txt = data.decode("latin1", errors="ignore")
    mapping: dict[int, str] = {}
    code_hex_len = 4

    for blk in re.findall(r"beginbfchar\s*(.*?)\s*endbfchar", txt, re.S):
        for src, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
            code_hex_len = len(src)
            mapping[int(src, 16)] = bytes.fromhex(dst).decode("utf-16-be", errors="ignore")

    for blk in re.findall(r"beginbfrange\s*(.*?)\s*endbfrange", txt, re.S):
        for line in blk.splitlines():
            line = line.strip()
            if not line:
                continue
            m_arr = re.match(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[(.*)\]", line)
            if m_arr:
                code_hex_len = len(m_arr.group(1))
                start = int(m_arr.group(1), 16)
                for idx, dst in enumerate(re.findall(r"<([0-9A-Fa-f]+)>", m_arr.group(3))):
                    mapping[start + idx] = bytes.fromhex(dst).decode("utf-16-be", errors="ignore")
                continue
            m_rng = re.match(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", line)
            if m_rng:
                code_hex_len = len(m_rng.group(1))
                start = int(m_rng.group(1), 16)
                end = int(m_rng.group(2), 16)
                dst_base = int(m_rng.group(3), 16)
                for code in range(start, end + 1):
                    mapping[code] = chr(dst_base + (code - start))

    byte_width = 1 if code_hex_len <= 2 else 2
    return mapping, byte_width


def decode_hex_str(hex_s: str, cmap_info: tuple[dict[int, str], int]) -> str:
    cmap, byte_width = cmap_info
    step = byte_width * 2
    return "".join(
        cmap.get(int(hex_s[i : i + step], 16), "")
        for i in range(0, len(hex_s), step)
        if i + step <= len(hex_s)
    )


def decode_pdf_literal(raw_bytes: bytes, cmap_info: tuple[dict[int, str], int]) -> str:
    cmap, byte_width = cmap_info
    buf = bytearray()
    i, n = 0, len(raw_bytes)
    esc = {
        ord("n"): 10,
        ord("r"): 13,
        ord("t"): 9,
        ord("b"): 8,
        ord("f"): 12,
        ord("("): 40,
        ord(")"): 41,
        ord("\\"): 92,
    }
    while i < n:
        ch = raw_bytes[i]
        if ch == 92 and i + 1 < n:
            nxt = raw_bytes[i + 1]
            if nxt in esc:
                buf.append(esc[nxt])
                i += 2
            elif 48 <= nxt <= 55:
                m = re.match(rb"[0-7]{1,3}", raw_bytes[i + 1 : i + 4])
                if m:
                    buf.append(int(m.group(0), 8))
                    i += 1 + len(m.group(0))
                else:
                    i += 1
            else:
                buf.append(nxt)
                i += 2
        else:
            buf.append(ch)
            i += 1

    if byte_width == 1:
        return "".join(cmap.get(b, chr(b) if 32 <= b < 127 else "") for b in buf)
    return "".join(
        cmap.get((buf[j] << 8) | buf[j + 1], "")
        for j in range(0, len(buf) - 1, 2)
    )


def extract_page_tokens(
    stream: bytes,
    font_cmaps: dict[str, tuple[dict[int, str], int]],
) -> list[tuple[float, float, str]]:
    """Extract positioned text tokens (x, y, text) from a PDF page content stream."""
    tokens: list[tuple[float, float, str]] = []
    empty_cmap: tuple[dict[int, str], int] = ({}, 2)

    for bt in re.finditer(rb"BT\b(.*?)\bET", stream, re.S):
        cur_font: str | None = None
        x, y = 0.0, 0.0
        for line in bt.group(1).splitlines():
            line = line.strip()
            if not line:
                continue
            mf = re.match(rb"/(F\d+)\s+[\d.]+\s+Tf", line)
            if mf:
                cur_font = mf.group(1).decode("ascii")
                continue
            mtm = re.match(
                rb"[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+([\d.\-]+)\s+([\d.\-]+)\s+Tm",
                line,
            )
            if mtm:
                x, y = float(mtm.group(1)), float(mtm.group(2))
                continue
            mtd = re.match(rb"([\d.\-]+)\s+([\d.\-]+)\s+T[dD]", line)
            if mtd:
                x += float(mtd.group(1))
                y += float(mtd.group(2))
                continue

            cmap_info = font_cmaps.get(cur_font or "", empty_cmap)
            if line.endswith(b"Tj"):
                mh = re.search(rb"<([0-9A-Fa-f]+)>\s*Tj$", line)
                if mh:
                    s = decode_hex_str(mh.group(1).decode("ascii"), cmap_info)
                    if s:
                        tokens.append((x, y, s))
                else:
                    ml = re.search(rb"\((.*)\)\s*Tj$", line)
                    if ml:
                        s = decode_pdf_literal(ml.group(1), cmap_info)
                        if s:
                            tokens.append((x, y, s))
            elif line.endswith(b"TJ"):
                ma = re.search(rb"\[(.*)\]\s*TJ$", line)
                if ma:
                    parts: list[str] = []
                    for item in re.finditer(rb"<([0-9A-Fa-f]+)>|\((?:\\.|[^\\)])*\)", ma.group(1)):
                        if item.group(1) is not None:
                            parts.append(decode_hex_str(item.group(1).decode("ascii"), cmap_info))
                        else:
                            parts.append(decode_pdf_literal(item.group(0)[1:-1], cmap_info))
                    s = "".join(parts)
                    if s:
                        tokens.append((x, y, s))
    return tokens


def _is_phrase_entry(word: str, meaning: str, section: str = "") -> bool:
    """Heuristically distinguish multi-word phrases/collocations from single words."""
    sec_lower = section.lower()
    if any(cue in sec_lower for cue in ("词组", "短语", "phrase", "collocation")):
        return True
    if re.search(r"^(?:phrv|idm|collocation|phr)\.", meaning):
        return True
    if " " in word or "…" in word or "/" in word:
        return True
    return False


def parse_bbdc_pdf(pdf_path: Path, source_label: str | None = None) -> list[dict[str, Any]]:
    """Parse a two-column vocabulary/phrase PDF (e.g. 不背单词 export) using pure stdlib."""
    if not pdf_path.is_file():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    raw = pdf_path.read_bytes()
    objs = parse_pdf_objects(raw)
    if not objs:
        raise ValueError(f"No PDF indirect objects found in {pdf_path}")

    def get_stream(oid: int) -> bytes:
        if oid not in objs:
            return b""
        dbytes, sbytes = objs[oid]
        if not sbytes:
            return b""
        if b"/FlateDecode" in dbytes:
            return zlib.decompress(sbytes)
        return sbytes

    font_obj_cmaps: dict[int, tuple[dict[int, str], int]] = {}
    for oid, (dbytes, _) in objs.items():
        m = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", dbytes)
        if m:
            font_obj_cmaps[oid] = parse_cmap(get_stream(int(m.group(1))))

    root_pages = next(
        (
            oid
            for oid, (db, _) in objs.items()
            if re.search(rb"/Type\s*/Pages\b", db) and b"/Parent" not in db
        ),
        None,
    )
    if root_pages is None:
        raise ValueError(f"Could not locate PDF /Pages tree root in {pdf_path}")

    ordered_pages: list[int] = []

    def walk_pages(oid: int) -> None:
        if oid not in objs:
            return
        db = objs[oid][0]
        if re.search(rb"/Type\s*/Pages\b", db):
            km = re.search(rb"/Kids\s*\[(.*?)\]", db, re.S)
            if km:
                for ref in re.findall(rb"(\d+)\s+0\s+R", km.group(1)):
                    walk_pages(int(ref))
        elif re.search(rb"/Type\s*/Page(?![a-zA-Z])", db):
            ordered_pages.append(oid)

    walk_pages(root_pages)

    entries: list[dict[str, Any]] = []
    pos_start_re = re.compile(rf"^{POS_TOKEN_PATTERN}")
    for p_idx, p_oid in enumerate(ordered_pages, start=1):
        p_db = objs[p_oid][0]
        res_db = p_db
        rm = re.search(rb"/Resources\s+(\d+)\s+0\s+R", p_db)
        if rm and int(rm.group(1)) in objs:
            res_db = objs[int(rm.group(1))][0]

        fmap: dict[str, tuple[dict[int, str], int]] = {}
        fm = re.search(rb"/Font\s*<<(.*?)>>", res_db, re.S)
        if not fm:
            fref = re.search(rb"/Font\s+(\d+)\s+0\s+R", res_db)
            if fref and int(fref.group(1)) in objs:
                fm = re.search(rb"<<(.*?)>>", objs[int(fref.group(1))][0], re.S)
        if fm:
            for fname, foid in re.findall(rb"/(F\d+)\s+(\d+)\s+0\s+R", fm.group(1)):
                fmap[fname.decode("ascii")] = font_obj_cmaps.get(int(foid), ({}, 2))

        stream_chunks: list[bytes] = []
        cm_single = re.search(rb"/Contents\s+(\d+)\s+0\s+R", p_db)
        if cm_single:
            stream_chunks.append(get_stream(int(cm_single.group(1))))
        else:
            cm_arr = re.search(rb"/Contents\s*\[(.*?)\]", p_db, re.S)
            if cm_arr:
                for cref in re.findall(rb"(\d+)\s+0\s+R", cm_arr.group(1)):
                    stream_chunks.append(get_stream(int(cref)))
        if not stream_chunks:
            continue

        toks = extract_page_tokens(b"\n".join(stream_chunks), fmap)
        title_toks = [clean_str(t) for x, y, t in toks if y > 775 and x < 350]
        sec_title = " ".join(title_toks).strip()

        left_nums = sorted(
            [
                (y, int(clean_str(t)))
                for x, y, t in toks
                if 36 <= x < 63 and 70 <= y <= 745 and clean_str(t).isdigit()
            ],
            key=lambda z: -z[0],
        )
        right_nums = sorted(
            [
                (y, int(clean_str(t)))
                for x, y, t in toks
                if 295 <= x < 335 and 70 <= y <= 745 and clean_str(t).isdigit()
            ],
            key=lambda z: -z[0],
        )

        def assign(
            anchors: list[tuple[float, int]],
            cands: list[tuple[float, float, str]],
        ) -> dict[int, list[tuple[float, float, str]]]:
            rmap: dict[int, list[tuple[float, float, str]]] = {num: [] for _, num in anchors}
            if not anchors:
                return rmap
            ys = [ay for ay, _ in anchors]
            nums = [an for _, an in anchors]
            for x, y, txt in cands:
                bi = min(range(len(ys)), key=lambda i: abs(ys[i] - y))
                if abs(ys[bi] - y) <= 22.0:
                    rmap[nums[bi]].append((y, x, txt))
            for arr in rmap.values():
                arr.sort(key=lambda z: (-round(z[0], 1), z[1]))
            return rmap

        l_rows = assign(
            left_nums,
            [(x, y, clean_str(t)) for x, y, t in toks if 62 <= x < 280 and 70 <= y <= 745 and clean_str(t)],
        )
        r_rows = assign(
            right_nums,
            [(x, y, clean_str(t)) for x, y, t in toks if 330 <= x < 548 and 70 <= y <= 745 and clean_str(t)],
        )

        for _, num in left_nums:
            w_str = clean_word(" ".join(t for _, _, t in l_rows.get(num, [])))
            m_parts: list[str] = []
            prev_y: float | None = None
            for yy, _xx, t in r_rows.get(num, []):
                if prev_y is not None and abs(prev_y - yy) > 3.5:
                    if pos_start_re.match(t):
                        m_parts.append(";" + t)
                    else:
                        m_parts.append(t)
                else:
                    sep = " " if m_parts and m_parts[-1][-1].isascii() and t[0].isascii() else ""
                    m_parts.append(sep + t)
                prev_y = yy
            m_str = clean_meaning("".join(m_parts))
            if not w_str or not m_str:
                continue

            is_phrase = _is_phrase_entry(w_str, m_str, sec_title)
            src_prefix = source_label or ("核心词组" if is_phrase else "词根词汇")
            entries.append(
                {
                    "word": w_str,
                    "meaning": m_str,
                    "kind": "phrase" if is_phrase else "word",
                    "src": f"{src_prefix} #{num}",
                    "section": sec_title,
                    "page": p_idx,
                    "num": num,
                }
            )
    return entries


# =============================================================================
# CSV / TSV Parser (Two-Column word,meaning + Optional Metadata Columns)
# =============================================================================

_HEADER_WORD_ALIASES = {"word", "w", "term", "phrase", "english", "vocab", "单词", "词组", "词汇", "英文"}
_HEADER_MEANING_ALIASES = {"meaning", "m", "definition", "chinese", "zh", "cn", "释义", "中文", "词义"}
_HEADER_KIND_ALIASES = {"kind", "k", "type", "类型"}
_HEADER_TIER_ALIASES = {"tier", "t", "band", "level", "分级", "梯队"}
_HEADER_MODULE_ALIASES = {"module", "mod", "skill", "模块", "科目"}
_HEADER_TIP_ALIASES = {"tip", "note", "memory", "提示", "助记"}
_HEADER_SRC_ALIASES = {"src", "source", "来源"}


def _read_text_auto_encoding(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_delimited_file(
    path: Path,
    delimiter: str = ",",
    source_label: str | None = None,
) -> list[dict[str, Any]]:
    """Parse a CSV or TSV vocabulary file (two-column word,meaning or headed columns)."""
    if not path.is_file():
        raise FileNotFoundError(f"Input file not found: {path}")

    text = _read_text_auto_encoding(path)
    reader = csv.reader(text.splitlines(), delimiter=delimiter)
    raw_rows = [
        [cell.strip() for cell in row]
        for row in reader
        if any(cell.strip() for cell in row)
    ]
    rows = [row for row in raw_rows if not row[0].startswith("#")]
    if not rows:
        return []

    col_map: dict[str, int] = {"word": 0, "meaning": 1}
    start_idx = 0

    first_norm = [c.strip().lower() for c in rows[0]]
    if (
        len(first_norm) >= 2
        and first_norm[0] in _HEADER_WORD_ALIASES
        and first_norm[1] in _HEADER_MEANING_ALIASES
    ):
        start_idx = 1
        col_map = {}
        for idx, cname in enumerate(first_norm):
            if cname in _HEADER_WORD_ALIASES and "word" not in col_map:
                col_map["word"] = idx
            elif cname in _HEADER_MEANING_ALIASES and "meaning" not in col_map:
                col_map["meaning"] = idx
            elif cname in _HEADER_KIND_ALIASES and "kind" not in col_map:
                col_map["kind"] = idx
            elif cname in _HEADER_TIER_ALIASES and "tier" not in col_map:
                col_map["tier"] = idx
            elif cname in _HEADER_MODULE_ALIASES and "module" not in col_map:
                col_map["module"] = idx
            elif cname in _HEADER_TIP_ALIASES and "tip" not in col_map:
                col_map["tip"] = idx
            elif cname in _HEADER_SRC_ALIASES and "src" not in col_map:
                col_map["src"] = idx

    src_prefix = source_label or path.stem
    entries: list[dict[str, Any]] = []

    def _get(row: list[str], key: str) -> str:
        idx = col_map.get(key)
        if idx is None or idx >= len(row):
            return ""
        return row[idx].strip()

    for line_no, row in enumerate(rows[start_idx:], start=1):
        if len(row) < 2:
            continue
        w_str = clean_word(_get(row, "word"))
        m_str = clean_meaning(_get(row, "meaning"))
        if not w_str or not m_str:
            continue

        raw_kind = _get(row, "kind").lower()
        if raw_kind in validate_mod.VALID_PACK_KINDS:
            kind = raw_kind
        else:
            kind = "phrase" if _is_phrase_entry(w_str, m_str) else "word"

        raw_tier = _get(row, "tier").upper()
        tier_override = raw_tier if raw_tier in validate_mod.VALID_PACK_TIERS else None

        raw_mod = _get(row, "module").lower()
        mod_override = raw_mod if raw_mod in validate_mod.MODULE_PREFIX else None

        tip_str = clean_str(_get(row, "tip"))
        if start_idx == 0 and len(row) >= 3 and not tip_str:
            col2 = clean_str(row[2])
            if col2.lower() in validate_mod.VALID_PACK_KINDS:
                kind = col2.lower()
            elif col2:
                tip_str = col2

        src_val = clean_str(_get(row, "src")) or f"{src_prefix} #{line_no}"
        entry: dict[str, Any] = {
            "word": w_str,
            "meaning": m_str,
            "kind": kind,
            "src": src_val,
        }
        if tier_override:
            entry["tier_override"] = tier_override
        if mod_override:
            entry["module_override"] = mod_override
        if tip_str:
            entry["tip"] = tip_str
        entries.append(entry)

    return entries


# =============================================================================
# IELTS Band Tier (T1-T4) & 4-Module Router (Full A-Z + AWL 570 + Morphology)
# =============================================================================

def classify_phrase(word: str, meaning: str) -> tuple[str, str, str]:
    """Return (module, tier, freq_label) for a multi-word phrase or collocation."""
    p = norm_key(word)
    m = meaning

    if p in PHRASE_T1_SET:
        tier, freq = "T1", TIER_FREQ_LABEL["T1"]
    elif p in PHRASE_T3_SET:
        tier, freq = "T3", TIER_FREQ_LABEL["T3"]
    else:
        tier, freq = "T2", TIER_FREQ_LABEL["T2"]

    def matches_any(kws: list[str]) -> bool:
        return any(kw in p for kw in kws)

    # Formal academic exact-phrase overrides (e.g. 'in that' -> writing T3, 'in that case' -> speaking T2)
    if p == "in that":
        mod = "writing"
    elif matches_any(PHRASE_LISTENING_KEYWORDS):
        mod = "listening"
    elif matches_any(PHRASE_SPEAKING_KEYWORDS) and not matches_any(PHRASE_WRITING_OVERRIDES):
        mod = "speaking"
    elif matches_any(PHRASE_WRITING_KEYWORDS):
        mod = "writing"
    elif matches_any(PHRASE_READING_KEYWORDS):
        mod = "reading"
    else:
        if "idm." in m:
            mod = "speaking"
        elif "collocation." in m:
            mod = "writing"
        else:
            mod = "reading"

    return mod, tier, freq


def classify_word(word: str, meaning: str) -> tuple[str, str, str]:
    """Return (module, tier, freq_label) for a single vocabulary item (zero A-Z bias)."""
    w = norm_key(word)
    w_clean = re.sub(r"[^a-z\-]", "", w)

    # 1. Explicit Module + Tier Exam Role Anchors (strictly separated across Listening/Writing/Speaking)
    if _in_lexicon(w_clean, LISTENING_T1_SET):
        return "listening", "T1", TIER_FREQ_LABEL["T1"]
    if _in_lexicon(w_clean, WRITING_T1_SET):
        return "writing", "T1", TIER_FREQ_LABEL["T1"]
    if _in_lexicon(w_clean, SPEAKING_T1_SET):
        return "speaking", "T1", TIER_FREQ_LABEL["T1"]
    if _in_lexicon(w_clean, WRITING_T2_SET):
        return "writing", "T2", TIER_FREQ_LABEL["T2"]
    if _in_lexicon(w_clean, SPEAKING_T2_SET):
        return "speaking", "T2", TIER_FREQ_LABEL["T2"]
    if _in_lexicon(w_clean, LISTENING_T2_SET):
        return "listening", "T2", TIER_FREQ_LABEL["T2"]
    if _in_lexicon(w_clean, WRITING_T3_SET):
        return "writing", "T3", TIER_FREQ_LABEL["T3"]
    if _in_lexicon(w_clean, SPEAKING_T3_SET):
        return "speaking", "T3", TIER_FREQ_LABEL["T3"]
    if _in_lexicon(w_clean, LISTENING_T3_SET):
        return "listening", "T3", TIER_FREQ_LABEL["T3"]

    # 2. Coxhead AWL 570 Guarantee: 100% of AWL headwords sit in T1 or T2 (NEVER buried in T4!)
    if _in_lexicon(w_clean, AWL_SUBLIST_1_5):
        return "reading", "T1", TIER_FREQ_LABEL["T1"]
    if _in_lexicon(w_clean, AWL_SUBLIST_6_10):
        return "reading", "T2", TIER_FREQ_LABEL["T2"]

    # 3. Full A-Z Curated IELTS Reading Core (T1 / T2 / T3)
    if _in_lexicon(w_clean, READING_T1_SET):
        return "reading", "T1", TIER_FREQ_LABEL["T1"]
    if _in_lexicon(w_clean, READING_T2_SET):
        return "reading", "T2", TIER_FREQ_LABEL["T2"]
    if _in_lexicon(w_clean, READING_T3_SET):
        return "reading", "T3", TIER_FREQ_LABEL["T3"]

    # 4. Explicit Low-Frequency / Specialized / Archaic Recognition Set (T4)
    if _in_lexicon(w_clean, T4_EXPLICIT_SET):
        return "reading", "T4", TIER_FREQ_LABEL["T4"]

    # 5. Morphological Word-Family Resolution (prevents AWL/Core inflections & derivatives sinking to T4)
    bases = derive_base_candidates(w_clean)
    if any(
        b in AWL_SUBLIST_1_5
        or b in WRITING_T1_SET
        or b in LISTENING_T1_SET
        or b in READING_T1_SET
        for b in bases
    ):
        if len(w_clean) <= 13 and w_clean.endswith(
            ("tion", "sion", "ment", "ity", "al", "ic", "ive", "ous", "ly", "able", "ible", "ance", "ence")
        ):
            return "reading", "T2", TIER_FREQ_LABEL["T2"]
        return "reading", "T3", TIER_FREQ_LABEL["T3"]

    if any(
        b in AWL_SUBLIST_6_10
        or b in WRITING_T2_SET
        or b in READING_T2_SET
        or b in SPEAKING_T1_SET
        for b in bases
    ):
        return "reading", "T3", TIER_FREQ_LABEL["T3"]

    if any(
        b in WRITING_T3_SET
        or b in SPEAKING_T2_SET
        or b in LISTENING_T2_SET
        for b in bases
    ):
        return "reading", "T3", TIER_FREQ_LABEL["T3"]

    # 6. Conservative Generalizable Fallback for Unseen Future CSV/TSV/PDF Entries
    is_technical_or_archaic = bool(
        re.search(
            r"\[(动|植|医|化|物|解|生|地|矿|律|军|航|古|宗|音|数|天|语)\]"
            r"|<古>|<罕>|<俚>|<方>|<诗>|<贬>|<书>|戏称|骂人|粗话"
            r"|(?:科|属|纲|目)动物|化学元素|金属元素|一种(?:植物|鱼|鸟|树|草|病|药|矿|乐器|织物)",
            meaning,
        )
    )
    if is_technical_or_archaic:
        return "reading", "T4", TIER_FREQ_LABEL["T4"]

    senses = meaning.count("；") + meaning.count(";") + 1
    if senses >= 3 and len(w_clean) <= 10:
        return "reading", "T2", TIER_FREQ_LABEL["T2"]
    if senses >= 2 and len(w_clean) <= 12:
        return "reading", "T3", TIER_FREQ_LABEL["T3"]
    return "reading", "T4", TIER_FREQ_LABEL["T4"]


def classify_entry(entry: dict[str, Any]) -> tuple[str, str, dict[str, str]]:
    """Classify a normalized input entry into (module, tier, pack_item_dict)."""
    w = clean_word(entry["word"])
    m = clean_meaning(entry["meaning"])
    kind = entry.get("kind") or ("phrase" if _is_phrase_entry(w, m) else "word")
    if kind == "phrase":
        mod, tier, freq = classify_phrase(w, m)
    else:
        mod, tier, freq = classify_word(w, m)

    if entry.get("module_override") in validate_mod.MODULE_PREFIX:
        mod = entry["module_override"]
    if entry.get("tier_override") in validate_mod.VALID_PACK_TIERS:
        tier = entry["tier_override"]
        freq = TIER_FREQ_LABEL[tier]

    item: dict[str, str] = {
        "w": w,
        "m": m,
        "k": kind,
        "t": tier,
        "f": freq,
    }
    if entry.get("src"):
        item["src"] = clean_str(str(entry["src"]))

    user_tip = clean_str(str(entry["tip"])) if entry.get("tip") else ""
    auto_tip = user_tip or build_exam_tip(w, m, mod, tier, kind)
    if auto_tip:
        item["tip"] = auto_tip.replace("\u542c\u5199", "听音拼写")
    return mod, tier, item


def build_module_packs(
    module: str,
    tier_buckets: dict[str, list[dict[str, Any]]],
    chunk_size: int = 25,
    t4_chunk_size: int = 40,
    custom_packs: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Chunk a module's tiered items into schema-compliant PK-{MOD}-XX packs."""
    prefix = validate_mod.MODULE_PREFIX[module]
    packs: list[dict[str, Any]] = []
    seq = 0

    for tier in TIERS:
        arr = tier_buckets.get(tier, [])
        if not arr:
            continue
        size = t4_chunk_size if tier == "T4" else chunk_size
        size = max(1, size)
        t_label, t_desc = TIER_META[tier]
        total_parts = (len(arr) + size - 1) // size
        for p_idx in range(total_parts):
            chunk = arr[p_idx * size : (p_idx + 1) * size]
            seq += 1
            p_phrases = sum(1 for x in chunk if x.get("k") == "phrase")
            p_words = len(chunk) - p_phrases
            comp_tag = (
                f"{p_phrases}词组+{p_words}单词"
                if p_phrases and p_words
                else (f"{p_phrases}词组" if p_phrases else f"{p_words}单词")
            )
            packs.append(
                {
                    "id": f"PK-{prefix}-{seq:02d}",
                    "module": module,
                    "tier": tier,
                    "tierLabel": t_label,
                    "part": f"Part {p_idx + 1}",
                    "title": f"{t_label} · Part {p_idx + 1}（{comp_tag}）",
                    "subtitle": f"{t_desc} · {MOD_SKILL[module]}",
                    "items": chunk,
                }
            )

    if custom_packs:
        packs.extend(custom_packs)
    return packs


def _write_json_file(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def import_entries_to_profile(
    raw_entries: list[dict[str, Any]],
    profile: str,
    mode: str = "merge",
    chunk_size: int = 25,
    t4_chunk_size: int = 40,
    data_dir: Path | None = None,
    init_if_missing: bool = False,
    dry_run: bool = False,
    today_str: str | None = None,
) -> tuple[bool, list[str], dict[str, Any]]:
    """Classify, merge/replace into profile packs, validate via validate.py, and persist."""
    if not raw_entries:
        return False, ["No valid vocabulary or phrase entries found in input file(s)."], {}

    if init_if_missing and not dry_run:
        try:
            build_mod.ensure_profile_initialized(profile, data_dir=data_dir)
        except OSError as exc:
            return False, [f"Failed to initialize profile '{profile}': {exc}"], {}

    meta_raw, module_files, load_errors = validate_mod.load_profile_from_disk(
        profile, data_dir=data_dir
    )
    if load_errors or meta_raw is None:
        return False, load_errors or [f"Failed to load profile '{profile}'."], {}

    updated_meta = copy.deepcopy(meta_raw)
    updated_modules: dict[str, dict[str, Any]] = copy.deepcopy(module_files)

    # Preserve notes, knowledge, and any PK-*-CUSTOM packs untouched; enforce global deduplication.
    custom_packs_by_mod: dict[str, list[dict[str, Any]]] = defaultdict(list)
    existing_buckets: dict[str, dict[str, list[dict[str, Any]]]] = {
        mod: defaultdict(list) for mod in validate_mod.MODULES
    }
    seen_global: set[str] = set()

    for mod in validate_mod.MODULES:
        mdata = updated_modules.get(mod, {})
        for pack in mdata.get("packs", []) or []:
            if not isinstance(pack, dict):
                continue
            pid = str(pack.get("id", ""))
            if pid.endswith("-CUSTOM"):
                custom_packs_by_mod[mod].append(pack)
                for item in pack.get("items", []) or []:
                    if isinstance(item, dict) and isinstance(item.get("w"), str):
                        seen_global.add(norm_key(item["w"]))
            elif mode == "merge":
                pack_tier = pack.get("tier")
                for item in pack.get("items", []) or []:
                    if not isinstance(item, dict) or not isinstance(item.get("w"), str):
                        continue
                    key = norm_key(item["w"])
                    if key in seen_global:
                        continue
                    seen_global.add(key)
                    it_tier = item.get("t") if item.get("t") in validate_mod.VALID_PACK_TIERS else pack_tier
                    if it_tier not in validate_mod.VALID_PACK_TIERS:
                        it_tier = "T2"
                    existing_buckets[mod][it_tier].append(item)

    # Order incoming: phrases first (keeps high-value collocations in Part 1),
    # then tipped high-ROI words before untipped words so Part 1-3 deliver maximum immediate ROI.
    classified_incoming: list[tuple[str, str, dict[str, str]]] = [
        classify_entry(entry) for entry in raw_entries
    ]
    classified_incoming.sort(
        key=lambda rec: (
            0 if rec[2].get("k") == "phrase" else 1,
            0 if rec[2].get("tip") else 1,
        )
    )

    added_by_mod_tier: dict[str, dict[str, int]] = {
        mod: {t: 0 for t in TIERS} for mod in validate_mod.MODULES
    }
    skipped_dups = 0
    touched_modules: set[str] = set()

    if mode == "replace":
        touched_modules.update(validate_mod.MODULES)

    for mod, tier, item in classified_incoming:
        key = norm_key(item["w"])
        if key in seen_global:
            skipped_dups += 1
            continue
        seen_global.add(key)
        existing_buckets[mod][tier].append(item)
        added_by_mod_tier[mod][tier] += 1
        touched_modules.add(mod)

    for mod in touched_modules:
        updated_modules[mod]["packs"] = build_module_packs(
            module=mod,
            tier_buckets=existing_buckets[mod],
            chunk_size=chunk_size,
            t4_chunk_size=t4_chunk_size,
            custom_packs=custom_packs_by_mod[mod],
        )

    today = today_str or date.today().isoformat()
    if touched_modules:
        updated_meta["lastUpdated"] = today

    val_errors, stats = validate_mod.validate_profile_data(
        updated_meta,
        updated_modules,
        expected_profile=profile,
        profile_label=profile,
    )
    if val_errors:
        return False, val_errors, {}

    if not dry_run and touched_modules:
        profile_dir = (data_dir or validate_mod.DATA_DIR) / profile
        for mod in sorted(touched_modules):
            _write_json_file(profile_dir / f"{mod}.json", updated_modules[mod])
        _write_json_file(profile_dir / "meta.json", updated_meta)

    added_total = sum(sum(tmap.values()) for tmap in added_by_mod_tier.values())
    per_mod_totals: dict[str, dict[str, int]] = {}
    for mod in validate_mod.MODULES:
        packs = updated_modules[mod].get("packs", []) or []
        tier_counts = {t: 0 for t in TIERS}
        for pk in packs:
            for it in pk.get("items", []):
                t = it.get("t", "T2")
                if t in tier_counts:
                    tier_counts[t] += 1
        per_mod_totals[mod] = {
            "packs": len(packs),
            "items": sum(tier_counts.values()),
            **tier_counts,
        }

    summary = {
        "profile": profile,
        "mode": mode,
        "dry_run": dry_run,
        "parsed_entries": len(raw_entries),
        "added_items": added_total,
        "skipped_duplicates": skipped_dups,
        "touched_modules": sorted(touched_modules),
        "added_by_mod_tier": added_by_mod_tier,
        "per_mod_totals": per_mod_totals,
        "stats": stats,
        "lastUpdated": updated_meta.get("lastUpdated"),
    }
    return True, [], summary


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Import PDF / CSV / TSV vocabulary & phrase lists into IELTS Folio tiered packs "
            "(T1-T4 across Listening, Reading, Writing, Speaking), validate, and optionally build."
        )
    )
    parser.add_argument(
        "--pdf",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a vocabulary/phrase PDF file (repeatable: --pdf a.pdf --pdf b.pdf).",
    )
    parser.add_argument(
        "--csv",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a two-column CSV file (`word,meaning`, optional header/columns; repeatable).",
    )
    parser.add_argument(
        "--tsv",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a two-column TSV file (`word<TAB>meaning`, optional header/columns; repeatable).",
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default="personal",
        help="Target profile to update (default: personal).",
    )
    parser.add_argument(
        "--mode",
        choices=("merge", "replace"),
        default="merge",
        help=(
            "How to update existing generated packs: 'merge' appends deduplicated new items "
            "(default); 'replace' rebuilds generated packs from input files only. "
            "Existing notes, knowledge cards, and PK-*-CUSTOM packs are always preserved."
        ),
    )
    parser.add_argument(
        "--chunk-size",
        type=int,
        default=25,
        help="Items per Part for T1-T3 packs (default: 25).",
    )
    parser.add_argument(
        "--t4-chunk-size",
        type=int,
        default=40,
        help="Items per Part for T4 Reading skim packs (default: 40).",
    )
    parser.add_argument(
        "--source-label",
        default=None,
        help="Optional custom 'src' label prefix for imported items.",
    )
    parser.add_argument(
        "--init",
        action="store_true",
        help="Safely create missing data/<profile>/ JSON files before importing.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse, classify, and validate in-memory without writing files to disk.",
    )
    parser.add_argument(
        "--build",
        action="store_true",
        help="Rebuild standalone offline HTML after updating and validating.",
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

    if not args.pdf and not args.csv and not args.tsv:
        parser.error("Provide at least one input source via --pdf, --csv, or --tsv.")

    if args.chunk_size < 1 or args.t4_chunk_size < 1:
        parser.error("--chunk-size and --t4-chunk-size must be >= 1.")

    all_entries: list[dict[str, Any]] = []
    try:
        for pdf_str in args.pdf:
            pdf_path = Path(pdf_str)
            parsed = parse_bbdc_pdf(pdf_path, source_label=args.source_label)
            print(f"[READ] PDF {pdf_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
        for csv_str in args.csv:
            csv_path = Path(csv_str)
            parsed = parse_delimited_file(csv_path, delimiter=",", source_label=args.source_label)
            print(f"[READ] CSV {csv_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
        for tsv_str in args.tsv:
            tsv_path = Path(tsv_str)
            parsed = parse_delimited_file(tsv_path, delimiter="\t", source_label=args.source_label)
            print(f"[READ] TSV {tsv_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
    except (OSError, ValueError, zlib.error) as exc:
        print(f"[FAIL] failed to parse input file: {exc}", file=sys.stderr)
        return 1

    ok, errors, summary = import_entries_to_profile(
        all_entries,
        profile=args.profile,
        mode=args.mode,
        chunk_size=args.chunk_size,
        t4_chunk_size=args.t4_chunk_size,
        init_if_missing=args.init,
        dry_run=args.dry_run,
    )
    if not ok:
        print(f"[FAIL] could not import vocabulary into profile '{args.profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    tag = "[DRY-RUN]" if args.dry_run else "[OK]"
    stats = summary["stats"]
    print(
        f"{tag} profile '{args.profile}' ({args.mode}): "
        f"+{summary['added_items']} item(s) added "
        f"({summary['skipped_duplicates']} duplicate(s) skipped) -> "
        f"{stats['notes']} notes, {stats['knowledge']} knowledge cards, "
        f"{stats['packs']} packs ({stats['pack_items']} items) valid."
    )
    for mod in ("listening", "reading", "writing", "speaking"):
        mt = summary["per_mod_totals"][mod]
        print(
            f"  - {mod:10s}: {mt['packs']:3d} packs, {mt['items']:4d} items "
            f"(T1={mt['T1']}, T2={mt['T2']}, T3={mt['T3']}, T4={mt['T4']})"
        )

    if args.build:
        if args.dry_run:
            print("[SKIP] --build skipped because --dry-run is active.")
            return 0
        build_ok, target_path, build_errors = build_mod.build_profile(
            args.profile, out_path=args.out
        )
        if not build_ok or target_path is None:
            print("[FAIL] build failed after importing vocabulary:", file=sys.stderr)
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
