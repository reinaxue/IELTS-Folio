# AGENTS.md — IELTS Folio Engineering & AI Collaboration Guide

> Concise workspace contract for coding agents (**Antigravity**, **Claude Code**, **Cursor**, **Codex**, and compatible tools) working in this repository.

## 1. Project Overview

**IELTS Folio** (V2 · Band 8.0 Targeted Training Edition) is a zero-dependency, single-file offline IELTS study & training notebook covering all four modules (**Writing**, **Reading**, **Speaking**, **Listening**), featuring module-specific targeted trainers (`🎯 专项训练`), a unified daily focus dashboard (`🎯 今日待攻克` with 3-tier Ebbinghaus SRS), and optional tiered vocabulary/phrase packs (`分级词库` · `packs`). Source assets (`src/`) and structured JSON data (`data/<profile>/`) are validated and compiled by pure Python 3 stdlib scripts (`scripts/`) into one self-contained HTML file with **zero external URLs** and **zero runtime build frameworks**.

---

## 2. Directory Layout

```text
ielts-folio/
├── src/
│   ├── template.html                # HTML shell with {{TITLE}}, {{STYLES}}, {{DATA_JSON}}, {{SCRIPT}}
│   ├── styles/
│   │   ├── themes.css               # 3 calm paper themes (botanical | oxford | minimal) + dark mode
│   │   └── app.css                  # Core layout & 4-module interactive component styles
│   └── js/
│       └── app.js                   # Vanilla JS app (4-module targeted trainers, SRS, lazy packs, edit/delete, ⚡ quick-add, shortcuts, 待固化 badge, 紧凑目录)
├── schema/
│   └── ielts-folio.schema.json      # Authoritative JSON Schema (Draft 2020-12, including optional packs contract)
├── scripts/                         # Pure Python 3 stdlib only — NO third-party pip packages
│   ├── validate.py                  # Schema & cross-reference validator (notes, knowledge & optional packs)
│   ├── build.py                     # Single-file zero-URL offline HTML compiler (compact JSON when pack items > 400)
│   ├── add_note.py                  # Safe JSON note/knowledge appender + auto-ID + optional build
│   └── import_vocab.py              # Pure-stdlib PDF / CSV / TSV tiered vocab pack importer & 4-module router
├── data/
│   ├── demo/                        # PUBLIC open-source showcase + small sample packs (committed, deployed to GitHub Pages)
│   │   ├── meta.json
│   │   ├── writing.json
│   │   ├── speaking.json
│   │   ├── listening.json
│   │   └── reading.json
│   └── personal/                    # PRIVATE user notes & imported bulk packs (GITIGNORED — NEVER commit or copy into demo!)
│       ├── meta.json
│       └── {writing,speaking,listening,reading}.json
├── dist/                            # Build outputs (GITIGNORED)
│   ├── demo/index.html
│   └── personal/ielts-notes.html
├── prompts/                         # Copy-paste prompts for web AI chat (ChatGPT / Gemini / Claude)
├── skills/ielts-folio/SKILL.md      # Reusable Agent Skill for end-to-end grading -> personal notebook
└── .github/workflows/deploy-pages.yml
```

---

## 3. Data Separation & Privacy Rules (Critical)

1. **`data/personal/` and `dist/` are strictly gitignored** (see `.gitignore`). Never force-add (`git add -f`) personal notes, imported bulk vocabulary packs, or personal HTML builds.
2. **Never copy user-private content or copyrighted/bulk wordbooks into `data/demo/`**. `data/demo/` is strictly sanitized showcase data plus tiny original sample packs published to GitHub Pages.
3. **Default write target for user study sessions is `data/personal/`**. If `data/personal/` does not exist yet on a fresh clone, bootstrap it via `python scripts/build.py --profile personal --init` (or create `data/personal/meta.json` with `"profile": "personal"` and empty module files `{"notes": [], "knowledge": [], "packs": []}`) — do **not** overwrite `data/demo/`.
4. **Data file shape**:
   - `data/<profile>/meta.json` holds `version`, `profile` (`"demo"` | `"personal"`), `lastUpdated` (`YYYY-MM-DD`), `defaultTheme` (`"botanical"` | `"oxford"` | `"minimal"`), `masteredIds`, and `modules` (`writing`, `speaking`, `listening`, `reading` each with `name`, `shortName`, `desc`).
   - Each module file (`writing.json`, `speaking.json`, `listening.json`, `reading.json`) has shape `{"notes": [...], "knowledge": [...], "packs": [...]}` (`"packs"` is optional for backwards compatibility and defaults to `[]` if omitted).
   - `scripts/build.py` merges all four module files into top-level `{meta, modules, notes, knowledge, packs}` inside `<script id="ielts-data-store" type="application/json">`.

---

## 4. Core CLI Commands (Python 3 Stdlib Only)

```bash
# 1. Validate data profiles against schema/ielts-folio.schema.json
python scripts/validate.py --all               # Validates demo (and personal if present)
python scripts/validate.py --profile demo
python scripts/validate.py --profile personal

# 2. Build standalone single-file offline HTML (auto-validates + enforces 0 external URLs)
python scripts/build.py --profile demo         # -> dist/demo/index.html
python scripts/build.py --profile personal     # -> dist/personal/ielts-notes.html
python scripts/build.py --profile personal --init  # safely initialize missing files (with packs: []) & build
python scripts/build.py --profile demo --out dist/demo/index.html

# 3. Append structured AI JSON notes / knowledge cards (defaults to --profile personal)
python scripts/add_note.py --profile personal --file incoming.json --build
cat incoming.json | python scripts/add_note.py --profile personal --build --out dist/personal/ielts-notes.html

# 4. Import tiered vocabulary/phrase packs from exported BuBeiDanCi PDF or CSV/TSV into gitignored personal profile
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
python scripts/import_vocab.py --csv vocab.csv --profile personal --build
python scripts/import_vocab.py --tsv vocab.tsv --profile personal --build
```

`scripts/add_note.py` accepts a single note object, a single knowledge card, an array of items, or `{"notes": [...], "knowledge": [...]}`. It automatically strips Markdown code fences (` ```json ... ``` `), assigns the next non-colliding ID when missing or duplicate, updates `meta.json` `lastUpdated`, runs validation before saving, and optionally invokes `build.py` when `--build` is passed.

`scripts/import_vocab.py` uses pure Python 3 stdlib (ToUnicode CMap PDF extraction + two-column `word,meaning` CSV/TSV parsing) to classify items into Band Tiers `T1–T4`, route them across the four modules into bite-sized Parts (`--chunk-size 25` for `T1–T3`, `--t4-chunk-size 40` for `T4` Reading skim), merge (`--mode merge`, default) or rebuild generated packs (`--mode replace`) **without modifying existing `notes`, `knowledge`, or `PK-*-CUSTOM` packs**, validate via `validate.py`, and optionally run `build.py` (with `--init` and `--dry-run` support).

`scripts/build.py` automatically uses compact JSON serialization (`separators=(',', ':')`) whenever total embedded pack items exceed `400` so large personal builds (e.g., 5,200+ items) stay compact (~800 KB–1 MB) and fast, while smaller profiles such as `demo` remain pretty-printed.

---

## 5. Domain & Schema Invariants

Always obey `schema/ielts-folio.schema.json` and `scripts/validate.py`:

- **Zero External URLs**: Neither `src/` nor any `data/<profile>/*.json` entry may contain `http://` or `https://` URLs. `scripts/build.py` fails the build if any external URL appears in the compiled HTML.
- **Chinese Terminology Rule (`听力`, NEVER `听写`)**: Always write **`听力`** in all Chinese UI labels, notes, knowledge cards, pack metadata, and documentation — **NEVER** write `听写`!
- **Strict ID Patterns & Module Prefix Match**:
  - Notes: `^[WSLR]-\d{3,}$` (`writing -> W-`, `speaking -> S-`, `listening -> L-`, `reading -> R-`).
  - Knowledge cards: `^KB-[WSLR]-\d{2,}$` (`writing -> KB-W-`, `speaking -> KB-S-`, `listening -> KB-L-`, `reading -> KB-R-`).
  - Vocabulary / Phrase Packs (`packs`): `^PK-[WSLR]-(?:\d{2,}|CUSTOM)$` (`writing -> PK-W-`, `speaking -> PK-S-`, `listening -> PK-L-`, `reading -> PK-R-`; `PK-[WSLR]-CUSTOM` is reserved for in-app `⚡ 极速录词` entries). Every pack ID must be unique across the profile.
- **Optional Tiered Packs (`packs`) Schema Contract**:
  - Each module JSON may contain optional `"packs": [...]` (default `[]`).
  - Pack object required fields: `id`, `module` (`"writing" | "speaking" | "listening" | "reading"`), `tier` (`"T1" | "T2" | "T3" | "T4"`), `tierLabel` (non-empty string: `冲 7.0 必稳基本盘` / `冲 7.5 核心提分词` / `冲 8.0+ 高阶精准词` / `阅读拓展混眼熟`), `part` (e.g., `"Part 1"`), `title` (non-empty string), optional `subtitle`, and non-empty `items` array.
  - Each pack item object: `{ "w": non-empty str, "m": non-empty str, "k": "word" | "phrase", "t": "T1" | "T2" | "T3" | "T4", "f"?: str, "src"?: str, "tip"?: str }`.
  - Keep chunks bite-sized (25 items/Part for `T1–T3`, 40 items/Part for `T4` Reading skim). Frontend DOM rendering MUST stay lazy (Tier tabs + Part chips + active Part only — never render thousands of items at once).
  - Serialization: `scripts/build.py` switches `DATA_JSON` to compact JSON (`separators=(',', ':')`) when total pack items `> 400`, and keeps pretty-print otherwise.
- **Writing Purity**: Keep `writingVersions` 100% formal Band 8.0+ academic English. **Never mix Speaking idioms or colloquialisms into Writing notes.** Place user mistakes in `attempt`, `verdict`, `diagnosis`, and `baseline` (rendered inside a collapsed drawer by default).
- **Reading Interactive Anatomy (`readingAnatomy`)**:
  - Allowed segment `role` values: `plain`, `subj`, `verb`, `obj`, `mod`, `purp`, `conflict`.
  - Every relation ID referenced in `passageSegments[].anchors` or `passageSegments[].refs` **must exist** in `relations[].id`.
  - Always populate `rawPassage` so Quiz Mode hides the annotated breakdown cleanly.
  - **Reading Vocab Tables (`KB-R-xx`)**: Put the **high-frequency core meaning & everyday usage first** in a `"good"` column (`colTypes: ["key", "good", "normal", "muted"]`), with extended/secondary meanings second.
- **Speaking (`speakingCard`)**: Natural Band 8.0+ spoken English (`part`, `cuePoints`, `versions`, `idioms`, `pronunciationTips`) — avoid stiff academic essay transitions.
- **Listening (`listeningCard`)**: In every `dictationItems[]` item, the exact number of `___` placeholders in `sentence` **must equal** `len(blanks)`.
- **Knowledge Tables (`type: "table"`)**: `colTypes` (items in `key | normal | good | muted`) and every row in `rows` must match `len(headers)`.
- **Rich Text vs. Plain Text Rendering (`src/js/app.js`)**:
  - Rich markup (`==highlight==`, `~~muted~~`, `` `code` ``, `**bold**`) is parsed **only** in: `writingVersions[].note`, `diagnosis[].text`, `extensions[].val`, `speakingCard.cuePoints[]`, `speakingCard.versions[].note`, `speakingCard.pronunciationTips[]`, `listeningCard.dictationItems[].phoneticTip`, `listeningCard.dictationItems[].trap`, `readingAnatomy.relations[].detail`, `readingAnatomy.logicSummary`, `readingAnatomy.steps[].text`, `knowledge[].rows[][]`, and `knowledge[].items[]`.
  - Keep all other English model sentences, `prompt`, `attempt`, `baseline`, `passageSegments[].text`, `statementSegments[].text`, `dictationItems[].sentence`, `blanks[]`, `idioms[]`, and all `packs[].items[]` fields (`w`, `m`, `f`, `src`, `tip`) as clean plain text.

---

## 6. Agent Workflow & Verification Checklist

- **For grading user IELTS exercises**: Load and follow [`skills/ielts-folio/SKILL.md`](skills/ielts-folio/SKILL.md).
- **For code/UI changes in `src/`**:
  - Keep vanilla HTML/CSS/JS with zero CDN links, zero external fonts, and zero npm build steps.
  - Keep exact template placeholders (`{{TITLE}}`, `{{STYLES}}`, `{{DATA_JSON}}`, `{{SCRIPT}}`) and `#ielts-data-store`.
  - Never render all `packs` items into DOM simultaneously (render active Part only), and enforce `听力` (zero `听写`) in Chinese copy.
  - Syntax-check `src/js/app.js` with `node --check src/js/app.js`.
  - Verify `python scripts/validate.py --all` and `python scripts/build.py --profile demo` pass with exit code `0`.
- **For script changes in `scripts/`**:
  - Use Python 3 stdlib only, keep UTF-8 file I/O explicit for Windows compatibility, syntax-check with `python -m py_compile scripts/*.py`, and never write to `data/demo/` by default in `add_note.py` or `import_vocab.py`.
