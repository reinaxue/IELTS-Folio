#!/usr/bin/env python3
"""Build zero-CORS, sharded offline English-Chinese dictionary for IELTS Folio V21.

Pure Python 3 standard library only (zero third-party dependencies).
Produces JSONP-style `.js` shards in `dist/personal/dict/` that load seamlessly
via dynamic `<script>` tags on BOTH `file://` direct HTML open AND `http://127.0.0.1`.

Outputs:
    - manifest.js   -> window.__IELTS_DICT_MANIFEST__ = { version, totalEntries, totalPhrases, letters, hasCn, builtAt }
    - a.js .. z.js  -> window.__IELTS_DICT_LOAD__ && window.__IELTS_DICT_LOAD__(letter, { word: [ipa, enDef, cnDef, tagsCsv, exchangeStr, ?displayWord] })
    - cn.js         -> window.__IELTS_DICT_CN__ && window.__IELTS_DICT_CN__({ cnTerm: [word1, word2, ...] })
    - phrases.js    -> window.__IELTS_DICT_PHRASES__ && window.__IELTS_DICT_PHRASES__([[phrase, tagLabel, cnDef, enDef, example, source], ...])

Usage:
    python scripts/build_dict_shards.py
    python scripts/build_dict_shards.py --source /path/to/ecdict.csv
    python scripts/build_dict_shards.py --cache-dir /path/to/cache
    python scripts/build_dict_shards.py --merge-phrases /path/to/v21_extracted_phrases.json
"""

from __future__ import annotations

import argparse
import csv
from datetime import date
import gzip
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
from typing import Any, Iterable
import urllib.request
import zipfile

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DEFAULT_OUT_DIR = ROOT_DIR / "dist" / "personal" / "dict"
DEFAULT_DATA_DIR = ROOT_DIR / "data" / "personal"

ECDICT_RAW_URL = "https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv"

EXAM_TAG_ORDER = ("ielts", "toefl", "gre", "cet6", "cet4", "ky", "gk", "zk")
EXAM_TAG_SET = frozenset(EXAM_TAG_ORDER)
VALID_EXCHANGE_KEYS = frozenset({"p", "d", "i", "3", "s", "r", "t", "0", "1"})

WORD_TOKEN_RE = re.compile(r"[A-Za-z]+(?:['-][A-Za-z]+)*")
VALID_HEADWORD_RE = re.compile(r"^[A-Za-z][A-Za-z0-9'\-.\s/&]*$")
HAS_ASCII_LETTER_RE = re.compile(r"[A-Za-z]")
CJK_CHAR_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
CJK_PUNCT_RE = re.compile(r"[\u3000-\u303f\uff00-\uffef]")
TRAILING_CN_PAREN_RE = re.compile(
    r"^(?P<en>.+?[.!?][\"'\u201d\u2019\)\]]?)\s*[\(（\[【][^\)）\]】]*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff][^\)）\]】]*[\)）\]】]\s*$"
)
TRAILING_CN_SEP_RE = re.compile(
    r"^(?P<en>.+?)\s*(?:[\u2014\u2013]|(?:\s[-/|]\s)|//)\s*.*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff].*$"
)
CLOSE_SCRIPT_RE = re.compile(r"</(script)", re.IGNORECASE)
BRACKET_NOTE_RE = re.compile(r"[\(（\[【<][^\)）\]】>]{0,40}[\)）\]】>]")
WORDNET_POS_RE = re.compile(r"^([nvars])\s+(?=[a-zA-Z(])")
POS_PREFIX_RE = re.compile(
    r"^\s*(?:(?:n|v|vt|vi|a|adj|adv|prep|conj|pron|int|num|art|aux|abbr|pl|phr|phrv|idm|collocation|vlink|modal|det)\."
    r"(?:\s*[&/,]\s*(?:n|v|vt|vi|a|adj|adv|prep|conj|pron|int|num|art|aux|abbr|pl)\.)*)\s*",
    re.IGNORECASE,
)
CN_SPLIT_RE = re.compile(r"[,，;；、/\n。！？：:~\|\s]+")
PURE_CN_RE = re.compile(r"^[\u4e00-\u9fff]{2,4}$")
PURE_CN_LONG_RE = re.compile(r"^[\u4e00-\u9fff]{3,7}$")

# High-noise generic Chinese fragments excluded from reverse lookup index
CN_STOPWORDS = frozenset(
    {
        "的人",
        "之物",
        "之人",
        "东西",
        "一种",
        "某种",
        "某事",
        "某人",
        "某物",
        "事务",
        "事物",
        "事情",
        "情况",
        "状态",
        "性质",
        "过程",
        "方法",
        "方式",
        "方面",
        "地方",
        "时候",
        "时间",
        "行为",
        "活动",
        "程度",
        "关系",
        "作用",
        "现象",
        "部分",
        "种类",
        "类型",
        "物体",
        "物品",
        "人物",
        "人员",
        "人士",
        "家伙",
        "有关",
        "关于",
        "具有",
        "表示",
        "成为",
        "处于",
        "进行",
        "用于",
        "用来",
        "作为",
        "似的",
        "一样",
        "般的",
        "其他",
        "其它",
        "各种",
        "许多",
        "非常",
        "十分",
        "特别",
        "一般",
        "通常",
        "主要",
        "基本",
        "一定",
        "已经",
        "正在",
        "可以",
        "能够",
        "应该",
        "必须",
        "不是",
        "没有",
        "或者",
        "以及",
        "因为",
        "所以",
        "如果",
        "虽然",
        "但是",
        "然而",
        "而且",
        "此外",
        "另外",
        "这里",
        "那里",
        "什么",
        "怎么",
        "这样",
        "那样",
        "自己",
        "他们",
        "我们",
        "你们",
        "复数",
        "过去",
        "现在",
        "分词",
        "人名",
        "地名",
        "姓氏",
        "缩写",
        "简称",
        "男子",
        "女子",
        "网络",
        "口语",
        "俚语",
        "古语",
        "书面",
        "正式",
        "非正",
    }
)

CN_EDGE_PARTICLES = "的地得着了等"

# Modern Chinese gloss bridges for classic ECDICT StarDict entries whose wording
# predates modern IELTS phrasing (e.g., ECDICT uses "缓和, 减轻" rather than "缓解").
CN_GLOSS_BRIDGES: list[tuple[frozenset[str], str]] = [
    (frozenset({"缓和", "减轻"}), "缓解"),
    (frozenset({"平息", "缓和"}), "缓解"),
    (frozenset({"平静", "缓和"}), "缓解"),
    (frozenset({"减弱", "减轻"}), "缓解"),
    (frozenset({"减轻", "放松"}), "缓解"),
    (frozenset({"缓和", "安慰"}), "缓解"),
]

# Curated high-yield IELTS idioms, phrasal verbs, daily-life expressions & academic collocations
# Always present as a clean baseline even before `--merge-phrases` folds in extracted corpus feeds.
SEED_PHRASES: list[tuple[str, str, str, str, str, str]] = [
    ("cut corners", "idiom · 口语T3", "偷工减料；图省事降低质量", "do sth in the easiest or cheapest way, sacrificing quality", "Companies shouldn't cut corners on safety.", "Oxford Idioms"),
    ("get out of hand", "idiom · 口语T3", "失控；难以控制", "become difficult to control", "If traffic congestion gets out of hand, cities need stricter policies.", "Oxford Idioms"),
    ("hit it off", "idiom · 口语T3", "一拍即合；初次见面就很投缘", "have a friendly relationship immediately on first meeting", "We met at a seminar and hit it off right away.", "Oxford Idioms"),
    ("pull one's weight", "idiom · 口语T3", "尽本分；做好分内工作", "work as hard as everyone else in a group", "Team projects only succeed when every member pulls their weight.", "Oxford Idioms"),
    ("see eye to eye", "idiom · 口语T3", "意见一致；看法相同", "agree completely with someone", "Generations don't always see eye to eye on career choices.", "Oxford Idioms"),
    ("make ends meet", "idiom · 口语T3", "勉强维持生计；收支相抵", "earn just enough money to pay for basic living costs", "Rising rent makes it harder for young graduates to make ends meet.", "Oxford Idioms"),
    ("on the fence", "idiom · 口语T3", "持观望态度；举棋不定", "undecided between two sides of an argument", "I'm still on the fence about working remotely full time.", "Oxford Idioms"),
    ("in the long run", "idiom · 写作/口语", "从长远来看", "over a long period of time in the future", "Investing in public transport pays off in the long run.", "Oxford Idioms"),
    ("once in a blue moon", "idiom · 口语T3", "千载难逢；极少发生", "very rarely", "I only eat fast food once in a blue moon.", "Oxford Idioms"),
    ("break the ice", "idiom · 口语T3", "打破僵局；缓解尴尬气氛", "make people who have not met feel more relaxed", "A warm joke can quickly break the ice in a group discussion.", "Oxford Idioms"),
    ("a blessing in disguise", "idiom · 口语T3", "因祸得福；塞翁失马", "something that seems bad at first but turns out well", "Missing that job offer turned out to be a blessing in disguise.", "Oxford Idioms"),
    ("cost an arm and a leg", "idiom · 口语T3", "极其昂贵；花一大笔钱", "be very expensive", "Renting a flat near the city centre can cost an arm and a leg.", "Oxford Idioms"),
    ("burn the midnight oil", "idiom · 口语T3", "熬夜学习或工作；开夜车", "work or study late into the night", "Students often burn the midnight oil before final exams.", "Oxford Idioms"),
    ("get cold feet", "idiom · 口语T3", "临阵退缩；临场胆怯", "suddenly become too nervous to do sth planned", "He wanted to start a business but got cold feet at the last minute.", "Oxford Idioms"),
    ("go the extra mile", "idiom · 口语T3", "加倍努力；多付出一步", "make more effort than is expected", "Great teachers always go the extra mile to help struggling learners.", "Oxford Idioms"),
    ("under the weather", "idiom · 口语T3", "身体不适；有点不舒服", "feeling slightly ill or unwell", "I stayed home yesterday because I was feeling under the weather.", "Oxford Idioms"),
    ("out of the blue", "idiom · 口语T3", "出乎意料地；突然地", "suddenly and unexpectedly", "An old classmate called me completely out of the blue.", "Oxford Idioms"),
    ("piece of cake", "idiom · 口语T3", "小菜一碟；轻而易举的事", "something very easy to do", "Once you master the structure, Task 1 charts are a piece of cake.", "Oxford Idioms"),
    ("brush up on", "phrasal verb · 口语T3", "复习；重温；提高（生疏的技能）", "practise and improve your knowledge of sth you learned earlier", "I need to brush up on my spoken English before the interview.", "Oxford Phrasal Verbs"),
    ("come across", "phrasal verb · 口语/阅读", "偶然发现；偶遇；给人以某种印象", "find or meet by chance; give a particular impression", "I came across a fascinating documentary on urban farming.", "Oxford Phrasal Verbs"),
    ("put off", "phrasal verb · 口语/写作", "推迟；拖延；使反感", "delay doing sth until a later time; make sb lose interest", "We shouldn't put off tackling climate change any longer.", "Oxford Phrasal Verbs"),
    ("fall behind", "phrasal verb · 口语/阅读", "落后；跟不上进度", "fail to keep up with others or a schedule", "Without regular review, learners quickly fall behind.", "Oxford Phrasal Verbs"),
    ("run out of", "phrasal verb · 口语/写作", "用完；耗尽", "use all of sth and have none left", "Many cities are running out of affordable housing.", "Oxford Phrasal Verbs"),
    ("carry out", "phrasal verb · 写作/阅读", "执行；开展；实施（研究/实验）", "conduct or perform a task, survey, or experiment", "Researchers carried out a ten-year study on sleep patterns.", "Oxford Phrasal Verbs"),
    ("bring about", "phrasal verb · 写作T1", "导致；引起；促成", "cause sth to happen", "Digital technology has brought about profound changes in education.", "Oxford Phrasal Verbs"),
    ("account for", "phrasal verb · 写作/阅读", "占（比例）；解释说明", "form a particular proportion of sth; explain the reason for", "Renewable sources now account for over 30% of electricity output.", "Oxford Phrasal Verbs"),
    ("cope with", "phrasal verb · 写作/口语", "应对；处理；克服", "deal successfully with a difficult situation", "Green infrastructure helps cities cope with extreme rainfall.", "Oxford Phrasal Verbs"),
    ("stem from", "phrasal verb · 写作T1", "源于；由……引起", "be the result of sth", "Many health problems stem from a sedentary lifestyle.", "Oxford Phrasal Verbs"),
    ("give rise to", "collocation · 写作T1", "引起；导致；催生", "cause a situation or problem to exist", "Rapid urbanization can give rise to severe housing shortages.", "IELTS Core Collocations"),
    ("pave the way for", "collocation · 写作T2", "为……铺平道路；创造条件", "create a situation that makes sth possible", "Early childhood education paves the way for lifelong learning.", "IELTS Core Collocations"),
    ("shed light on", "collocation · 写作/阅读", "阐明；揭示；有助于理解", "help explain or clarify a difficult subject", "Recent findings shed light on how memory consolidates during sleep.", "IELTS Core Collocations"),
    ("take into account", "collocation · 写作T1", "考虑到；将……纳入考量", "consider a particular fact when making a decision", "Planners must take environmental impact into account.", "IELTS Core Collocations"),
    ("play a vital role", "collocation · 写作T1", "发挥至关重要的作用", "be extremely important in a process or outcome", "Libraries play a vital role in fostering community literacy.", "IELTS Core Collocations"),
    ("hit the snooze button", "daily life · 口语T3", "按下贪睡键；再赖一会儿床", "press the button on an alarm clock to sleep a little longer", "I hit the snooze button twice on rainy winter mornings.", "Daily Life Vocabulary"),
    ("get stuck in traffic", "daily life · 口语T3", "堵在路上；遇到交通堵塞", "be delayed because of heavy road congestion", "Commuters often get stuck in traffic during the morning rush hour.", "Daily Life Vocabulary"),
    ("do the laundry", "daily life · 口语T3", "洗衣服", "wash, dry, and fold dirty clothes", "I usually do the laundry on Sunday afternoons.", "Daily Life Vocabulary"),
    ("run errands", "daily life · 口语T3", "跑腿办事；办日常杂事", "go out to buy things or do small everyday tasks", "Saturday morning is my time to run errands like visiting the bank.", "Daily Life Vocabulary"),
    ("eat out", "daily life · 口语T3", "外出就餐；下馆子", "have a meal in a restaurant rather than at home", "My family only eats out on weekends to save money.", "Daily Life Vocabulary"),
    ("turn in", "daily life · 口语T3", "上床睡觉；上交", "go to bed; submit a piece of work", "I try to turn in before 11 p.m. on weekdays.", "Daily Life Vocabulary"),
    ("catch up on", "phrasal verb · 口语T3", "补上；弥补（睡眠/工作/消息）", "do sth you did not have time to do earlier", "I use weekends to catch up on sleep and reading.", "Oxford Phrasal Verbs"),
    ("cut down on", "phrasal verb · 写作/口语", "减少；削减（摄入/消费/排放）", "reduce the amount or number of sth", "Households can cut down on plastic waste by bringing reusable bags.", "Oxford Phrasal Verbs"),
    ("live up to", "phrasal verb · 口语/写作", "不辜负；达到（期望/标准）", "be as good as expected", "The new museum certainly lived up to its reputation.", "Oxford Phrasal Verbs"),
    ("look forward to", "phrasal verb · 口语/听力", "期待；盼望", "feel pleased and excited about sth that is going to happen", "I'm really looking forward to visiting Kyoto next spring.", "Oxford Phrasal Verbs"),
    ("make up for", "phrasal verb · 口语/写作", "弥补；补偿", "compensate for sth bad or missing", "High salaries alone cannot make up for poor work-life balance.", "Oxford Phrasal Verbs"),
    ("turn out", "phrasal verb · 口语/阅读", "结果是；证明是；出席", "happen or end in a particular way", "The outdoor concert turned out to be a huge success.", "Oxford Phrasal Verbs"),
    ("work out", "phrasal verb · 口语T3", "锻炼身体；解决；结果顺利", "exercise physically; find a solution; develop well", "I work out at a local gym three times a week.", "Oxford Phrasal Verbs"),
    ("figure out", "phrasal verb · 口语T3", "弄明白；想出解决办法", "understand or solve sth by thinking", "It took me a while to figure out how the metro map works.", "Oxford Phrasal Verbs"),
    ("keep track of", "collocation · 口语/写作", "记录；随时掌握……的动态", "stay informed about the progress or location of sth", "Budgeting apps help students keep track of daily expenses.", "Oxford Idioms"),
]


def sanitize_no_tingxie(text: str) -> str:
    """Replace any occurrence of the forbidden legacy term while preserving meaning."""
    if not text or "听写" not in text:
        return text or ""
    return text.replace("听写", "听录")


def _escape_js_json(obj: Any) -> str:
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    raw = CLOSE_SCRIPT_RE.sub(r"<\/\1", raw)
    raw = raw.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return sanitize_no_tingxie(raw)


def _fast_pos_int(val: Any) -> int:
    if not val:
        return 0
    if isinstance(val, int):
        return val if val > 0 else 0
    s = str(val).strip()
    if s.isdigit():
        return int(s)
    try:
        n = int(float(s))
        return n if n > 0 else 0
    except ValueError:
        return 0


def clean_ipa(phonetic: str) -> str:
    if not phonetic:
        return ""
    s = phonetic.strip()
    if len(s) >= 2 and ((s[0] == "/" and s[-1] == "/") or (s[0] == "[" and s[-1] == "]")):
        s = s[1:-1].strip()
    if "  " in s or "\t" in s:
        s = re.sub(r"\s+", " ", s)
    return sanitize_no_tingxie(s[:64])


def _truncate_clean(text: str, max_len: int, sep: str) -> str:
    if len(text) <= max_len:
        return text
    parts = [p.strip() for p in text.split(sep) if p.strip()]
    out: list[str] = []
    cur_len = 0
    for part in parts:
        add_len = len(part) + (len(sep) if out else 0)
        if out and cur_len + add_len > max_len:
            break
        if not out and len(part) > max_len:
            cut = part[: max_len - 1]
            for boundary in ("; ", "；", ", ", "，", " "):
                idx = cut.rfind(boundary)
                if idx >= int(max_len * 0.55):
                    cut = cut[:idx].rstrip(" ,;，；.")
                    break
            return cut.rstrip(" ,;，；") + "…"
        out.append(part)
        cur_len += add_len
    return sep.join(out)


def _normalize_wordnet_pos(line: str) -> str:
    m = WORDNET_POS_RE.match(line)
    if not m:
        return line
    code = m.group(1)
    rest = line[m.end() :]
    if code == "r":
        return f"adv. {rest}"
    if code == "s":
        return f"adj. {rest}"
    return f"{code}. {rest}"


def clean_en_def(definition: str, max_len: int = 220) -> str:
    if not definition:
        return ""
    text = definition.replace("\\n", "\n").replace("\r\n", "\n").replace("\r", "\n")
    lines: list[str] = []
    seen: set[str] = set()
    for raw_line in text.split("\n"):
        line = _normalize_wordnet_pos(" ".join(raw_line.split()))
        if not line:
            continue
        low = line.lower()
        if low in seen:
            continue
        seen.add(low)
        lines.append(line)
    if not lines:
        return ""
    joined = " ; ".join(lines)
    return sanitize_no_tingxie(_truncate_clean(joined, max_len, " ; "))


def clean_cn_def(translation: str, max_len: int = 200) -> str:
    if not translation:
        return ""
    text = translation.replace("\\n", "\n").replace("\r\n", "\n").replace("\r", "\n")
    lines: list[str] = []
    fallback_net: list[str] = []
    seen: set[str] = set()
    for raw_line in text.split("\n"):
        line = " ".join(raw_line.split())
        if not line or line in seen:
            continue
        seen.add(line)
        if line.startswith("[网络]"):
            fallback_net.append(line)
        else:
            lines.append(line)
    chosen = lines if lines else fallback_net
    if not chosen:
        return ""
    joined = "\n".join(chosen)
    return sanitize_no_tingxie(_truncate_clean(joined, max_len, "\n"))


def clean_phrase_example(raw_example: Any, max_len: int = 240) -> str:
    """Return a clean English-only example sentence, or '' if contaminated with CJK/non-sentence text.

    Never passes through Chinese tips/prompts. Strips trailing Chinese translations ONLY when a
    clean full English sentence precedes the separator (e.g. `English sentence. (中文)` or
    `English sentence. — 中文`).
    """
    if isinstance(raw_example, dict):
        raw_example = raw_example.get("en") or raw_example.get("example") or raw_example.get("ex") or ""
    if not isinstance(raw_example, str):
        return ""
    text = " ".join(raw_example.replace("\\n", " ").split()).strip()
    if not text:
        return ""

    cand = text
    stripped_trailing_cn = False
    if CJK_CHAR_RE.search(cand) or CJK_PUNCT_RE.search(cand):
        extracted = ""
        m_paren = TRAILING_CN_PAREN_RE.match(cand)
        if m_paren:
            extracted = m_paren.group("en").strip()
        else:
            m_sep = TRAILING_CN_SEP_RE.match(cand)
            if m_sep:
                en_part = m_sep.group("en").strip()
                has_terminal_punct = bool(re.search(r"[.!?][\"'\u201d\u2019\)\]]?$", en_part))
                en_words = WORD_TOKEN_RE.findall(en_part)
                if has_terminal_punct and len(en_words) >= 3:
                    extracted = en_part
                elif en_part[:1].isupper() and "/" not in en_part and len(en_words) >= 4:
                    extracted = en_part
        if not extracted:
            return ""
        cand = extracted
        stripped_trailing_cn = True

    if CJK_CHAR_RE.search(cand) or CJK_PUNCT_RE.search(cand):
        return ""
    words = WORD_TOKEN_RE.findall(cand)
    min_words = 3 if stripped_trailing_cn else 2
    if len(words) < min_words:
        return ""
    return sanitize_no_tingxie(_truncate_clean(cand, max_len, " "))


def _extract_corpus_item_example(it: dict[str, Any], max_len: int = 200) -> str:
    """Extract the first clean English example sentence from a corpus pack item (never from `tip`)."""
    usage = it.get("usage")
    if isinstance(usage, dict) and isinstance(usage.get("examples"), list):
        for ex_item in usage["examples"]:
            cleaned = clean_phrase_example(ex_item, max_len=max_len)
            if cleaned:
                return cleaned
    for key in ("example", "ex"):
        if key in it:
            cleaned = clean_phrase_example(it.get(key), max_len=max_len)
            if cleaned:
                return cleaned
    return ""


def build_tags_csv(oxford: int, collins: int, tag_tokens: set[str]) -> str:
    tags: list[str] = []
    if oxford == 1:
        tags.append("ox3")
    if 1 <= collins <= 5:
        tags.append(f"c{collins}")
    if tag_tokens:
        for t in EXAM_TAG_ORDER:
            if t in tag_tokens:
                tags.append(t)
    return ",".join(tags)


def clean_exchange(exchange_str: str) -> str:
    if not exchange_str:
        return ""
    parts: list[str] = []
    seen: set[str] = set()
    for item in exchange_str.strip().split("/"):
        if ":" not in item:
            continue
        k, v = item.split(":", 1)
        k = k.strip()
        v = v.strip()
        if k in VALID_EXCHANGE_KEYS and v:
            pair = f"{k}:{v}"
            if pair not in seen:
                seen.add(pair)
                parts.append(pair)
    return sanitize_no_tingxie("/".join(parts))


def collect_corpus_data(
    data_dir: Path | None,
) -> tuple[set[str], dict[str, list[str]], list[tuple[str, str, str, str, str, str]]]:
    """Scan `data/<profile>/*.json` for 100% corpus coverage, modern CN glosses, & folio phrases."""
    words: set[str] = set()
    corpus_word_cn: dict[str, list[str]] = {}
    phrases: list[tuple[str, str, str, str, str, str]] = []
    if not data_dir or not data_dir.is_dir():
        return words, corpus_word_cn, phrases

    mod_labels = {
        "listening": "听力",
        "reading": "阅读",
        "writing": "写作",
        "speaking": "口语",
    }

    payloads: list[tuple[Path, dict[str, Any]]] = []
    note_idiom_examples: dict[str, str] = {}

    for json_path in sorted(data_dir.glob("*.json")):
        if json_path.name == "meta.json":
            continue
        try:
            payload = json.loads(json_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(payload, dict):
            continue
        payloads.append((json_path, payload))

        # Harvest clean English idiom examples from speakingCard.idioms[] for corpus phrase backfill
        for note in payload.get("notes") or []:
            if not isinstance(note, dict):
                continue
            sc = note.get("speakingCard")
            if not isinstance(sc, dict):
                continue
            for idm in sc.get("idioms") or []:
                if not isinstance(idm, dict):
                    continue
                ph = str(idm.get("phrase") or idm.get("w") or "").strip()
                if not ph:
                    continue
                ex_clean = clean_phrase_example(idm.get("example") or idm.get("ex"), max_len=200)
                if ex_clean:
                    ph_key = " ".join(ph.lower().split())
                    note_idiom_examples.setdefault(ph_key, ex_clean)

    for json_path, payload in payloads:
        for pk in payload.get("packs") or []:
            if not isinstance(pk, dict):
                continue
            mod = str(pk.get("module") or json_path.stem)
            tier = str(pk.get("tier") or "")
            mod_cn = mod_labels.get(mod, mod)
            for it in pk.get("items") or []:
                if not isinstance(it, dict):
                    continue
                w = str(it.get("w") or "").strip()
                if not w:
                    continue
                w_low = w.lower()
                words.add(w_low)
                for tok in WORD_TOKEN_RE.findall(w):
                    t_low = tok.lower()
                    words.add(t_low)
                    if "-" in t_low:
                        for sub in t_low.split("-"):
                            if sub:
                                words.add(sub)

                cn_m = sanitize_no_tingxie(str(it.get("m") or "").strip())
                k = str(it.get("k") or "").strip().lower()
                is_phrase = (" " in w) or (k in ("phrase", "idiom", "collocation"))

                if not is_phrase and cn_m:
                    corpus_word_cn.setdefault(w_low, []).append(cn_m)

                if is_phrase and cn_m:
                    kind_label = "idiom" if k == "idiom" else ("collocation" if k == "collocation" else "phrase")
                    tag_label = f"{kind_label} · {mod_cn}{tier}" if tier else f"{kind_label} · {mod_cn}"
                    example = _extract_corpus_item_example(it, max_len=200)
                    if not example:
                        w_norm = " ".join(w_low.split())
                        example = note_idiom_examples.get(w_norm, "")
                    src = str(it.get("src") or f"IELTS Folio {mod_cn}").strip()
                    phrases.append(
                        (
                            sanitize_no_tingxie(w),
                            sanitize_no_tingxie(tag_label),
                            _truncate_clean(cn_m, 180, ";"),
                            "",
                            example,
                            sanitize_no_tingxie(src[:60]),
                        )
                    )

        for kn in payload.get("knowledge") or []:
            if not isinstance(kn, dict):
                continue
            for it in kn.get("items") or []:
                if isinstance(it, dict):
                    for key in ("w", "word", "term", "en"):
                        val = it.get(key)
                        if isinstance(val, str) and val.strip():
                            for tok in WORD_TOKEN_RE.findall(val):
                                words.add(tok.lower())

    return words, corpus_word_cn, phrases


def resolve_default_cache_dir(cache_dir_arg: str | None) -> Path:
    if cache_dir_arg:
        return Path(cache_dir_arg).expanduser().resolve()
    env_dir = os.environ.get("IELTS_DICT_CACHE", "").strip()
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    return (Path.home() / ".cache" / "ielts-folio-dict").resolve()


def download_ecdict_csv(dest_path: Path, url: str = ECDICT_RAW_URL) -> Path:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest_path.with_suffix(".csv.part")
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "ielts-folio-dict-builder/1.0",
            "Accept-Encoding": "gzip",
        },
    )
    print(f"[dict] Downloading ECDICT from {url} -> {dest_path} ...")
    with urllib.request.urlopen(req, timeout=180) as resp:
        is_gz = (resp.headers.get("Content-Encoding") or "").lower() == "gzip"
        stream: Any = gzip.GzipFile(fileobj=resp) if is_gz else resp
        written = 0
        with tmp_path.open("wb") as out_f:
            while True:
                chunk = stream.read(1024 * 256)
                if not chunk:
                    break
                out_f.write(chunk)
                written += len(chunk)
    tmp_path.replace(dest_path)
    print(f"[dict] Downloaded {written / (1024 * 1024):.2f} MiB -> {dest_path}")
    return dest_path


def _iter_csv_tuples(text_stream: Any) -> Iterable[tuple[str, str, str, str, str, str, str, str, str, str]]:
    reader = csv.reader(text_stream)
    header = next(reader, None)
    if not header:
        return
    idx_map = {name.strip().lower(): i for i, name in enumerate(header)}
    cols = (
        idx_map.get("word", 0),
        idx_map.get("phonetic", 1),
        idx_map.get("definition", 2),
        idx_map.get("translation", 3),
        idx_map.get("collins", 5),
        idx_map.get("oxford", 6),
        idx_map.get("tag", 7),
        idx_map.get("bnc", 8),
        idx_map.get("frq", 9),
        idx_map.get("exchange", 10),
    )
    max_col = max(cols)
    c0, c1, c2, c3, c4, c5, c6, c7, c8, c9 = cols
    for row in reader:
        if len(row) <= max_col:
            continue
        yield (row[c0], row[c1], row[c2], row[c3], row[c4], row[c5], row[c6], row[c7], row[c8], row[c9])


def iter_ecdict_tuples(source_path: Path) -> Iterable[tuple[str, str, str, str, str, str, str, str, str, str]]:
    """Yield `(word, phonetic, definition, translation, collins, oxford, tag, bnc, frq, exchange)` tuples."""
    suffix = source_path.suffix.lower()
    if suffix in (".db", ".sqlite", ".sqlite3"):
        conn = sqlite3.connect(str(source_path))
        try:
            cur = conn.execute(
                "SELECT word, phonetic, definition, translation, collins, oxford, tag, bnc, frq, exchange FROM stardict"
            )
            for row in cur:
                yield tuple("" if v is None else str(v) for v in row)  # type: ignore[misc]
        finally:
            conn.close()
        return

    if suffix == ".zip":
        with zipfile.ZipFile(source_path, "r") as zf:
            names = zf.namelist()
            csv_member = next((n for n in names if n.lower().endswith(".csv")), None)
            if csv_member:
                with zf.open(csv_member, "r") as raw_f:
                    text_f = io.TextIOWrapper(raw_f, encoding="utf-8-sig", errors="replace", newline="")
                    yield from _iter_csv_tuples(text_f)
                return
            db_member = next((n for n in names if n.lower().endswith((".db", ".sqlite", ".sqlite3"))), None)
            if db_member:
                with tempfile.TemporaryDirectory() as tmpd:
                    extracted = Path(zf.extract(db_member, tmpd))
                    yield from iter_ecdict_tuples(extracted)
                return
        raise ValueError(f"ZIP archive contains neither .csv nor .db/.sqlite: {source_path}")

    with source_path.open("r", encoding="utf-8-sig", errors="replace", newline="") as f:
        yield from _iter_csv_tuples(f)


def _is_valid_headword(word: str, in_corpus: bool) -> bool:
    if not word:
        return False
    if len(word) > 48 and not in_corpus:
        return False
    if in_corpus:
        return bool(HAS_ASCII_LETTER_RE.search(word))
    if " " in word:
        return False
    if len(word) == 1 and word.lower() not in ("a", "i"):
        return False
    if word[-1] in (".", "-"):
        return False
    return bool(VALID_HEADWORD_RE.match(word))


def _bnc_rank_bonus(bnc: int, frq: int) -> float:
    ranks = [r for r in (bnc, frq) if r > 0]
    if not ranks:
        return 0.0
    best = min(ranks)
    if best >= 40000:
        return 0.0
    return 4.0 * (1.0 - (best / 40000.0))


def extract_cn_terms(cn_def: str) -> list[tuple[str, bool, int]]:
    """Extract clean 2-4 char Chinese gloss terms from `cnDef`.

    Returns list of `(term, is_exact_segment, sense_index)`.
    """
    if not cn_def:
        return []
    results: list[tuple[str, bool, int]] = []
    seen: set[str] = set()
    sense_idx = 0

    for line in cn_def.split("\n"):
        cleaned = POS_PREFIX_RE.sub("", line).strip()
        cleaned = BRACKET_NOTE_RE.sub("", cleaned)
        for seg in CN_SPLIT_RE.split(cleaned):
            seg = POS_PREFIX_RE.sub("", seg).strip()
            if not seg:
                continue
            sense_idx += 1
            # Exact 2-4 char pure CJK gloss (never strip characters from a valid 2-char word!)
            if PURE_CN_RE.match(seg) and seg[-1] not in CN_EDGE_PARTICLES and seg[0] not in CN_EDGE_PARTICLES:
                if seg not in CN_STOPWORDS and seg not in seen:
                    seen.add(seg)
                    results.append((seg, True, sense_idx))
                continue

            # Strip trailing/leading grammatical particle (e.g. "环境的" -> "环境", marked non-exact so nouns outrank adj.)
            if len(seg) >= 3:
                cand = seg.strip(CN_EDGE_PARTICLES)
                if PURE_CN_RE.match(cand) and cand not in CN_STOPWORDS and cand not in seen:
                    seen.add(cand)
                    results.append((cand, False, sense_idx))
                    continue

            # Handle common causative verb glosses like "使缓和" / "使平静" -> extract clean tail
            if PURE_CN_LONG_RE.match(seg) and seg[0] in ("使", "令", "让", "把", "被"):
                tail = seg[1:].strip(CN_EDGE_PARTICLES)
                if PURE_CN_RE.match(tail) and tail not in CN_STOPWORDS and tail not in seen:
                    seen.add(tail)
                    results.append((tail, True, sense_idx))

    # Apply principled modern Chinese gloss bridges (e.g., 缓和 + 减轻 -> 缓解)
    if seen:
        for req_terms, target_term in CN_GLOSS_BRIDGES:
            if req_terms.issubset(seen) and target_term not in seen:
                seen.add(target_term)
                results.append((target_term, True, 2))
    return results


def build_entries_from_ecdict(
    source_path: Path,
    corpus_words: set[str],
    max_bnc: int = 40000,
    max_frq: int = 40000,
) -> dict[str, dict[str, Any]]:
    """Filter & normalize ECDICT rows into ~45K-55K highest-value canonical headword records."""
    kept: dict[str, dict[str, Any]] = {}
    total_scanned = 0

    for raw_word, raw_ph, raw_df, raw_tr, raw_col, raw_ox, raw_tag, raw_bnc, raw_frq, raw_ex in iter_ecdict_tuples(
        source_path
    ):
        total_scanned += 1
        word = raw_word.strip()
        if not word:
            continue
        w_low = word.lower()
        in_corpus = w_low in corpus_words

        # Fast-reject non-matching rows before expensive string/regex work
        oxford = 1 if raw_ox == "1" else 0
        collins = int(raw_col) if raw_col in ("1", "2", "3", "4", "5") else 0
        tag_tokens = {t.lower() for t in raw_tag.split()} if raw_tag else set()
        has_exam_tag = bool(tag_tokens & EXAM_TAG_SET)
        bnc = _fast_pos_int(raw_bnc)
        frq = _fast_pos_int(raw_frq)
        in_freq = (0 < bnc <= max_bnc) or (0 < frq <= max_frq)

        if not (oxford == 1 or collins >= 1 or has_exam_tag or in_freq or in_corpus):
            continue

        if not _is_valid_headword(word, in_corpus):
            continue

        # Core high-value words get full definitions; long-tail frequency words stay lean
        best_rank = min([r for r in (bnc, frq) if r > 0], default=999999)
        is_core = oxford == 1 or collins >= 1 or has_exam_tag or in_corpus or best_rank <= 10000
        en_cap = 240 if is_core else 96
        cn_cap = 220 if is_core else 84

        en_def = clean_en_def(raw_df, max_len=en_cap)
        cn_def = clean_cn_def(raw_tr, max_len=cn_cap)
        if not en_def and not cn_def:
            continue

        ipa = clean_ipa(raw_ph)
        tags_csv = build_tags_csv(oxford, collins, tag_tokens)
        exchange = clean_exchange(raw_ex)

        rank_bonus = _bnc_rank_bonus(bnc, frq)
        is_ielts = 1 if "ielts" in tag_tokens else 0
        priority = (
            oxford * 12.0
            + collins * 4.0
            + is_ielts * 5.0
            + (3.0 if has_exam_tag else 0.0)
            + rank_bonus
            + (2.5 if word.islower() else 0.0)
            + (1.5 if cn_def else 0.0)
            + (1.0 if en_def else 0.0)
            + (0.5 if ipa else 0.0)
            + (2.0 if in_corpus else 0.0)
        )

        rec = {
            "word": word,
            "key": w_low,
            "ipa": ipa,
            "enDef": en_def,
            "cnDef": cn_def,
            "tagsCsv": tags_csv,
            "exchange": exchange,
            "oxford": oxford,
            "collins": collins,
            "isIelts": is_ielts,
            "bnc": bnc,
            "frq": frq,
            "inCorpus": in_corpus,
            "priority": priority,
        }

        prev = kept.get(w_low)
        if prev is None or priority > prev["priority"]:
            kept[w_low] = rec

    print(f"[dict] Scanned {total_scanned:,} ECDICT rows -> kept {len(kept):,} canonical headwords.")
    return kept


def build_cn_index(
    entries: dict[str, dict[str, Any]],
    corpus_word_cn: dict[str, list[str]],
    phrases: list[tuple[str, str, str, str, str, str]],
    max_words_per_term: int = 10,
    max_terms: int = 10200,
) -> dict[str, list[str]]:
    """Build ranked Chinese -> English reverse lookup index (~300-550 KB)."""
    term_candidates: dict[str, dict[str, float]] = {}

    for key, rec in entries.items():
        cn_def = rec["cnDef"]
        extra_cn_list = corpus_word_cn.get(key) or []
        if not cn_def and not extra_cn_list:
            continue

        is_inflection_only = ("0:" in rec["exchange"]) and rec["oxford"] == 0 and rec["collins"] == 0
        base_score = (
            rec["oxford"] * 4.0
            + rec["collins"] * 2.0
            + rec["isIelts"] * 3.0
            + _bnc_rank_bonus(rec["bnc"], rec["frq"])
            + (0.8 if rec["inCorpus"] else 0.0)
            - (2.5 if is_inflection_only else 0.0)
        )

        for term, is_exact, sense_idx in extract_cn_terms(cn_def):
            score = base_score + (1.4 if is_exact else 0.0) + (1.0 if sense_idx <= 2 else (0.3 if sense_idx <= 4 else 0.0))
            bucket = term_candidates.setdefault(term, {})
            if key not in bucket or score > bucket[key]:
                bucket[key] = score

        # Also index modern IELTS Chinese glosses from `data/personal/*.json`
        for extra_m in extra_cn_list:
            for term, is_exact, sense_idx in extract_cn_terms(extra_m):
                score = base_score + 2.2 + (1.0 if is_exact else 0.0) + (0.6 if sense_idx <= 2 else 0.0)
                bucket = term_candidates.setdefault(term, {})
                if key not in bucket or score > bucket[key]:
                    bucket[key] = score

    ranked_terms: list[tuple[float, str, list[str]]] = []
    for term, cand_map in term_candidates.items():
        sorted_cands = sorted(cand_map.items(), key=lambda kv: (-kv[1], kv[0]))
        top_words = [w for w, _ in sorted_cands[:max_words_per_term]]
        top_score = sorted_cands[0][1]
        utility = top_score + min(len(sorted_cands), 8) * 0.45
        ranked_terms.append((utility, term, top_words))

    ranked_terms.sort(key=lambda item: (-item[0], item[1]))
    selected = ranked_terms[:max_terms]
    cn_index: dict[str, list[str]] = {term: words for _, term, words in selected}

    # Fold Chinese keywords from phrases into cn_index
    index_phrases_into_cn(cn_index, phrases, max_words_per_term=max_words_per_term)
    return dict(sorted(cn_index.items(), key=lambda kv: kv[0]))


def index_phrases_into_cn(
    cn_index: dict[str, list[str]],
    phrases: list[tuple[str, str, str, str, str, str]],
    max_words_per_term: int = 10,
) -> int:
    """Index Chinese keywords from phrases into `cn_index` without displacing top single words."""
    added_links = 0
    for ph_tuple in phrases:
        phrase = ph_tuple[0].strip()
        cn_def = ph_tuple[2].strip()
        if not phrase or not cn_def:
            continue
        p_key = phrase.lower()
        terms = extract_cn_terms(cn_def)
        for term, is_exact, sense_idx in terms:
            if not is_exact and sense_idx > 2:
                continue
            existing = cn_index.get(term)
            if existing is None:
                cn_index[term] = [p_key]
                added_links += 1
            elif p_key not in existing:
                if len(existing) < max_words_per_term:
                    existing.append(p_key)
                    added_links += 1
                elif is_exact and all(" " not in w for w in existing):
                    existing[-1] = p_key
                    added_links += 1
    return added_links


def load_external_phrases(json_path: Path) -> list[tuple[str, str, str, str, str, str]]:
    """Load extracted phrases JSON produced by corpus extractor or external feed."""
    if not json_path.is_file():
        raise FileNotFoundError(f"Phrase JSON not found: {json_path}")
    raw = json.loads(json_path.read_text(encoding="utf-8"))
    if isinstance(raw, dict):
        raw = raw.get("phrases") or raw.get("items") or []
    if not isinstance(raw, list):
        raise ValueError(f"Expected JSON array of phrases in {json_path}")

    out: list[tuple[str, str, str, str, str, str]] = []
    for entry in raw:
        if isinstance(entry, (list, tuple)) and len(entry) >= 3:
            phrase = str(entry[0] or "").strip()
            tag = str(entry[1] or "phrase").strip()
            cn = str(entry[2] or "").strip()
            en = str(entry[3] or "").strip() if len(entry) > 3 else ""
            ex = str(entry[4] or "").strip() if len(entry) > 4 else ""
            src = str(entry[5] or "Extracted").strip() if len(entry) > 5 else "Extracted"
        elif isinstance(entry, dict):
            phrase = str(entry.get("phrase") or entry.get("w") or "").strip()
            tag = str(entry.get("tag") or entry.get("tagLabel") or "phrase").strip()
            cn = str(entry.get("cn") or entry.get("cnDef") or entry.get("m") or "").strip()
            en = str(entry.get("en") or entry.get("enDef") or "").strip()
            ex = str(entry.get("example") or entry.get("ex") or "").strip()
            src = str(entry.get("source") or entry.get("src") or "Extracted").strip()
        else:
            continue

        if not phrase or not HAS_ASCII_LETTER_RE.search(phrase):
            continue
        if not cn and not en:
            continue

        out.append(
            (
                sanitize_no_tingxie(" ".join(phrase.split())),
                sanitize_no_tingxie(tag[:48]),
                sanitize_no_tingxie(_truncate_clean(cn, 220, "；")),
                sanitize_no_tingxie(_truncate_clean(en, 240, " ; ")),
                clean_phrase_example(ex, max_len=240),
                sanitize_no_tingxie(src[:60]),
            )
        )
    return out


def merge_phrase_lists(
    *groups: list[tuple[str, str, str, str, str, str]],
) -> list[tuple[str, str, str, str, str, str]]:
    """Merge phrase groups with earlier groups taking priority; deduplicate case-insensitively.

    Enforces `clean_phrase_example` on every entry's `example` (`it[4]`) so CJK tips never
    contaminate English carrier sentences or shadow clean examples from subsequent groups.
    """
    merged: dict[str, tuple[str, str, str, str, str, str]] = {}
    for group in groups:
        for item in group:
            key = " ".join(item[0].strip().lower().split())
            if not key:
                continue
            ex_clean = clean_phrase_example(item[4], max_len=240)
            prev = merged.get(key)
            if prev is None:
                merged[key] = (item[0], item[1], item[2], item[3], ex_clean, item[5])
            else:
                p0, p1, p2, p3, p4, p5 = prev
                merged[key] = (
                    p0,
                    p1 or item[1],
                    p2 or item[2],
                    p3 or item[3],
                    p4 or ex_clean,
                    p5 or item[5],
                )
    return sorted(merged.values(), key=lambda t: t[0].lower())


def _assert_clean_phrase_examples(phrases: list[tuple[str, str, str, str, str, str]]) -> None:
    bad = [p[0] for p in phrases if len(p) > 4 and p[4] and (CJK_CHAR_RE.search(p[4]) or CJK_PUNCT_RE.search(p[4]))]
    if bad:
        sample = ", ".join(bad[:5])
        raise RuntimeError(f"Phrase example hygiene gate failed: {len(bad)} entry(ies) contain CJK in example ({sample})")


def write_jsonp_shard(path: Path, prefix: str, payload: Any, suffix: str) -> int:
    content = f"{prefix}{_escape_js_json(payload)}{suffix}\n"
    if "听写" in content:
        raise RuntimeError(f"Sanitization failed: forbidden term detected in {path}")
    if path.is_file():
        try:
            if path.read_text(encoding="utf-8") == content:
                return path.stat().st_size
        except OSError:
            pass
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(content)
    return path.stat().st_size


def write_all_shards(
    out_dir: Path,
    entries: dict[str, dict[str, Any]],
    cn_index: dict[str, list[str]],
    phrases: list[tuple[str, str, str, str, str, str]],
) -> dict[str, Any]:
    """Write `a.js..z.js`, optional `other.js`, `cn.js`, `phrases.js`, and `manifest.js`."""
    out_dir.mkdir(parents=True, exist_ok=True)
    buckets: dict[str, dict[str, list[str]]] = {chr(c): {} for c in range(ord("a"), ord("z") + 1)}
    other_bucket: dict[str, list[str]] = {}

    for key in sorted(entries.keys()):
        rec = entries[key]
        tup: list[str] = [
            rec["ipa"],
            rec["enDef"],
            rec["cnDef"],
            rec["tagsCsv"],
            rec["exchange"],
        ]
        if rec["word"] != key:
            tup.append(rec["word"])

        first = key[0] if key else ""
        if "a" <= first <= "z":
            buckets[first][key] = tup
        else:
            other_bucket[key] = tup

    letters: list[str] = []
    shard_sizes: dict[str, int] = {}

    for letter in sorted(buckets.keys()):
        if not buckets[letter]:
            continue
        letters.append(letter)
        shard_path = out_dir / f"{letter}.js"
        size = write_jsonp_shard(
            shard_path,
            f'window.__IELTS_DICT_LOAD__&&window.__IELTS_DICT_LOAD__("{letter}",',
            buckets[letter],
            ");",
        )
        shard_sizes[f"{letter}.js"] = size

    other_path = out_dir / "other.js"
    if other_bucket:
        letters.append("other")
        shard_sizes["other.js"] = write_jsonp_shard(
            other_path,
            'window.__IELTS_DICT_LOAD__&&window.__IELTS_DICT_LOAD__("other",',
            other_bucket,
            ");",
        )
    elif other_path.exists():
        other_path.unlink()

    shard_sizes["cn.js"] = write_jsonp_shard(
        out_dir / "cn.js",
        "window.__IELTS_DICT_CN__&&window.__IELTS_DICT_CN__(",
        cn_index,
        ");",
    )

    _assert_clean_phrase_examples(phrases)
    shard_sizes["phrases.js"] = write_jsonp_shard(
        out_dir / "phrases.js",
        "window.__IELTS_DICT_PHRASES__&&window.__IELTS_DICT_PHRASES__(",
        [list(p) for p in phrases],
        ");",
    )

    manifest = {
        "version": 1,
        "totalEntries": len(entries),
        "totalPhrases": len(phrases),
        "letters": letters,
        "hasCn": bool(cn_index),
        "builtAt": date.today().isoformat(),
    }
    shard_sizes["manifest.js"] = write_jsonp_shard(
        out_dir / "manifest.js",
        "window.__IELTS_DICT_MANIFEST__=",
        manifest,
        ";",
    )

    return {"manifest": manifest, "sizes": shard_sizes, "cnTerms": len(cn_index)}


def _extract_json_from_jsonp(js_path: Path, expected_prefix: str, expected_suffix: str) -> Any:
    text = js_path.read_text(encoding="utf-8").strip()
    if not text.startswith(expected_prefix) or not text.endswith(expected_suffix):
        raise ValueError(f"Unexpected shard format in {js_path}")
    raw_json = text[len(expected_prefix) : -len(expected_suffix)]
    return json.loads(raw_json)


def _load_existing_phrases(out_dir: Path) -> list[tuple[str, str, str, str, str, str]]:
    """Load and example-sanitize existing phrases from `out_dir/phrases.js` if present."""
    phrases_path = out_dir / "phrases.js"
    if not phrases_path.is_file():
        return []
    existing_raw = _extract_json_from_jsonp(
        phrases_path, "window.__IELTS_DICT_PHRASES__&&window.__IELTS_DICT_PHRASES__(", ");"
    )
    return [
        (
            str(p[0]),
            str(p[1]) if len(p) > 1 else "",
            str(p[2]) if len(p) > 2 else "",
            str(p[3]) if len(p) > 3 else "",
            clean_phrase_example(str(p[4]) if len(p) > 4 else "", max_len=240),
            str(p[5]) if len(p) > 5 else "",
        )
        for p in existing_raw
        if isinstance(p, list) and p
    ]


def incremental_merge_phrases(
    out_dir: Path,
    phrase_paths: list[Path],
    data_dir: Path | None,
) -> dict[str, Any]:
    """Fast incremental `--merge-phrases` / `--phrases-only` refresh without re-reading ECDICT."""
    manifest_path = out_dir / "manifest.js"
    cn_path = out_dir / "cn.js"
    phrases_path = out_dir / "phrases.js"

    manifest = _extract_json_from_jsonp(manifest_path, "window.__IELTS_DICT_MANIFEST__=", ";")
    cn_index: dict[str, list[str]] = _extract_json_from_jsonp(
        cn_path, "window.__IELTS_DICT_CN__&&window.__IELTS_DICT_CN__(", ");"
    )
    existing_phrases = _load_existing_phrases(out_dir)

    external_groups = [load_external_phrases(p) for p in phrase_paths]
    _, _, corpus_phrases = collect_corpus_data(data_dir)
    merged = merge_phrase_lists(*external_groups, existing_phrases, list(SEED_PHRASES), corpus_phrases)
    _assert_clean_phrase_examples(merged)

    added_cn = index_phrases_into_cn(cn_index, merged)
    cn_sorted = dict(sorted(cn_index.items(), key=lambda kv: kv[0]))

    sizes: dict[str, int] = {}
    sizes["phrases.js"] = write_jsonp_shard(
        phrases_path,
        "window.__IELTS_DICT_PHRASES__&&window.__IELTS_DICT_PHRASES__(",
        [list(p) for p in merged],
        ");",
    )
    sizes["cn.js"] = write_jsonp_shard(
        cn_path,
        "window.__IELTS_DICT_CN__&&window.__IELTS_DICT_CN__(",
        cn_sorted,
        ");",
    )

    manifest["totalPhrases"] = len(merged)
    manifest["hasCn"] = bool(cn_sorted)
    manifest["builtAt"] = date.today().isoformat()
    sizes["manifest.js"] = write_jsonp_shard(
        manifest_path,
        "window.__IELTS_DICT_MANIFEST__=",
        manifest,
        ";",
    )

    print(
        f"[dict] Incremental merge complete ({out_dir}): {len(merged):,} phrases, "
        f"{len(cn_sorted):,} CN keywords (+{added_cn} phrase links)."
    )
    return {"manifest": manifest, "sizes": sizes, "cnTerms": len(cn_sorted)}


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build zero-CORS sharded offline English-Chinese dictionary for IELTS Folio."
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Build dictionary shards for both demo (dist/demo/dict) and personal (dist/personal/dict) profiles",
    )
    parser.add_argument(
        "--profile",
        choices=("personal", "demo"),
        default=None,
        help="Profile shortcut setting default --out and --data-dir (default: personal)",
    )
    parser.add_argument("--out", type=Path, default=None, help="Output directory (default: dist/<profile>/dict)")
    parser.add_argument("--source", type=Path, default=None, help="Path to local ECDICT .csv/.zip/.sqlite file")
    parser.add_argument("--cache-dir", type=str, default=None, help="Cache directory for downloaded ECDICT CSV")
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=None,
        help="IELTS Folio data profile directory to guarantee 100%% vocab coverage (default: data/<profile>)",
    )
    parser.add_argument(
        "--merge-phrases",
        action="append",
        default=[],
        help="Path to external extracted phrases JSON to merge into phrases.js and cn.js (repeatable)",
    )
    parser.add_argument("--max-bnc", type=int, default=40000, help="Max BNC frequency rank to keep (default: 40000)")
    parser.add_argument("--max-frq", type=int, default=40000, help="Max contemporary FRQ rank to keep (default: 40000)")
    parser.add_argument("--rebuild", action="store_true", help="Force full rebuild from ECDICT even when using --merge-phrases")
    parser.add_argument(
        "--phrases-only",
        action="store_true",
        help="Refresh only phrases.js, cn.js, and manifest.js on existing shards without re-reading ECDICT",
    )
    return parser.parse_args(argv)


def _resolve_ecdict_source(args: argparse.Namespace) -> Path:
    if args.source is not None:
        source_path = args.source.expanduser().resolve()
        if not source_path.is_file():
            raise FileNotFoundError(f"ECDICT source file not found: {source_path}")
        return source_path
    cache_dir = resolve_default_cache_dir(args.cache_dir)
    source_path = cache_dir / "ecdict.csv"
    if not source_path.is_file():
        download_ecdict_csv(source_path)
    return source_path


def _build_single_target(
    out_dir: Path,
    data_dir: Path | None,
    phrase_paths: list[Path],
    args: argparse.Namespace,
    source_path: Path | None = None,
) -> Path | None:
    has_existing_shards = (
        (out_dir / "manifest.js").is_file()
        and (out_dir / "cn.js").is_file()
        and (out_dir / "phrases.js").is_file()
    )

    # Fast-path incremental phrase refresh/merge when shards already exist and full rebuild was not requested
    if (
        (phrase_paths or args.phrases_only)
        and not args.rebuild
        and args.source is None
        and has_existing_shards
    ):
        incremental_merge_phrases(out_dir, phrase_paths, data_dir)
        return source_path

    if source_path is None:
        source_path = _resolve_ecdict_source(args)

    corpus_words, corpus_word_cn, corpus_phrases = collect_corpus_data(data_dir)
    print(f"[dict] Corpus scan ({data_dir}): {len(corpus_words):,} unique words/tokens, {len(corpus_phrases):,} folio phrases.")

    entries = build_entries_from_ecdict(
        source_path,
        corpus_words=corpus_words,
        max_bnc=args.max_bnc,
        max_frq=args.max_frq,
    )

    external_groups = [load_external_phrases(p) for p in phrase_paths]
    existing_phrases: list[tuple[str, str, str, str, str, str]] = []
    if not args.rebuild and (out_dir / "phrases.js").is_file():
        # Preserve clean English examples/definitions from previously merged external phrase feeds
        # for keys still in the active corpus/seed/external sets while scrubbing any legacy CJK examples.
        active_keys: set[str] = set()
        for grp in (*external_groups, list(SEED_PHRASES), corpus_phrases):
            for it in grp:
                k = " ".join(it[0].strip().lower().split())
                if k:
                    active_keys.add(k)
        try:
            existing_phrases = [
                p for p in _load_existing_phrases(out_dir)
                if " ".join(p[0].strip().lower().split()) in active_keys
            ]
        except Exception:
            existing_phrases = []

    phrases = merge_phrase_lists(*external_groups, existing_phrases, list(SEED_PHRASES), corpus_phrases)

    cn_index = build_cn_index(entries, corpus_word_cn, phrases)
    result = write_all_shards(out_dir, entries, cn_index, phrases)

    total_bytes = sum(result["sizes"].values())
    letter_bytes = sum(v for k, v in result["sizes"].items() if k not in ("cn.js", "phrases.js", "manifest.js"))
    print(
        f"[dict] Built ({out_dir}): {len(result['manifest']['letters'])} letter shards ({letter_bytes / 1024:.1f} KiB), "
        f"cn.js ({result['sizes']['cn.js'] / 1024:.1f} KiB, {result['cnTerms']:,} terms), "
        f"phrases.js ({result['sizes']['phrases.js'] / 1024:.1f} KiB, {len(phrases):,} phrases), "
        f"manifest.js ({result['sizes']['manifest.js']} B) -> Total {total_bytes / (1024 * 1024):.2f} MiB."
    )
    return source_path


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    phrase_paths = [Path(p).expanduser().resolve() for p in (args.merge_phrases or [])]

    if args.all:
        targets: list[tuple[str, Path, Path]] = [
            ("demo", (ROOT_DIR / "dist" / "demo" / "dict").resolve(), (ROOT_DIR / "data" / "demo").resolve()),
        ]
        personal_data = (ROOT_DIR / "data" / "personal").resolve()
        if personal_data.is_dir():
            targets.append(("personal", (ROOT_DIR / "dist" / "personal" / "dict").resolve(), personal_data))
        source_path: Path | None = None
        for prof, out_dir, data_dir in targets:
            prof_phrase_paths = phrase_paths if prof == "personal" else []
            source_path = _build_single_target(
                out_dir=out_dir,
                data_dir=data_dir if data_dir.exists() else None,
                phrase_paths=prof_phrase_paths,
                args=args,
                source_path=source_path,
            )
        return 0

    prof = args.profile or "personal"
    default_out = ROOT_DIR / "dist" / prof / "dict"
    default_data = ROOT_DIR / "data" / prof
    out_dir: Path = (args.out if args.out is not None else default_out).resolve()
    raw_data_dir = args.data_dir if args.data_dir is not None else default_data
    data_dir: Path | None = raw_data_dir.resolve() if raw_data_dir and raw_data_dir.exists() else None

    _build_single_target(
        out_dir=out_dir,
        data_dir=data_dir,
        phrase_paths=phrase_paths,
        args=args,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
