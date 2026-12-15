# AGENTS.md — IELTS Folio Engineering & AI Collaboration Guide

> Concise workspace contract for coding agents (**Antigravity**, **Claude Code**, **Cursor**, **Codex**, and compatible tools) working in this repository.

## 1. Project Overview

**IELTS Folio** is a zero-dependency, single-file offline IELTS study & review notebook covering all four modules (**Writing**, **Reading**, **Speaking**, **Listening**). Source assets (`src/`) and structured JSON data (`data/<profile>/`) are validated and compiled by pure Python 3 stdlib scripts (`scripts/`) into one self-contained HTML file with **zero external URLs** and **zero runtime build frameworks**.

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
│       └── app.js                   # Vanilla JS app (filters, quiz mode, reading links, dictation, paste-JSON)
├── schema/
│   └── ielts-folio.schema.json      # Authoritative JSON Schema (Draft 2020-12)
├── scripts/                         # Pure Python 3 stdlib only — NO third-party pip packages
│   ├── validate.py                  # Schema & cross-reference validator
│   ├── build.py                     # Single-file zero-URL offline HTML compiler
│   └── add_note.py                  # Safe JSON note/knowledge appender + auto-ID + optional build
├── data/
│   ├── demo/                        # PUBLIC open-source showcase (committed, deployed to GitHub Pages)
│   │   ├── meta.json
│   │   ├── writing.json
│   │   ├── speaking.json
│   │   ├── listening.json
│   │   └── reading.json
│   └── personal/                    # PRIVATE user notes (GITIGNORED — NEVER commit or copy into demo!)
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

1. **`data/personal/` and `dist/` are strictly gitignored** (see `.gitignore`). Never force-add (`git add -f`) personal notes or personal HTML builds.
2. **Never copy user-private content into `data/demo/`**. `data/demo/` is strictly sanitized showcase data published to GitHub Pages.
3. **Default write target for user study sessions is `data/personal/`**. If `data/personal/` does not exist yet on a fresh clone, bootstrap it by creating `data/personal/meta.json` (with `"profile": "personal"`) and empty module files `{"notes": [], "knowledge": []}` for `writing.json`, `speaking.json`, `listening.json`, and `reading.json` — do **not** overwrite `data/demo/`.
4. **Data file shape**:
   - `data/<profile>/meta.json` holds `version`, `profile` (`"demo"` | `"personal"`), `lastUpdated` (`YYYY-MM-DD`), `defaultTheme` (`"botanical"` | `"oxford"` | `"minimal"`), `masteredIds`, and `modules` (`writing`, `speaking`, `listening`, `reading` each with `name`, `shortName`, `desc`).
   - Each module file (`writing.json`, `speaking.json`, `listening.json`, `reading.json`) has shape `{"notes": [...], "knowledge": [...]}`.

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
python scripts/build.py --profile demo --out dist/demo/index.html

# 3. Append structured AI JSON notes / knowledge cards (defaults to --profile personal)
python scripts/add_note.py --profile personal --file incoming.json --build
cat incoming.json | python scripts/add_note.py --profile personal --build --out dist/personal/ielts-notes.html
```

`scripts/add_note.py` accepts a single note object, a single knowledge card, an array of items, or `{"notes": [...], "knowledge": [...]}`. It automatically strips Markdown code fences (` ```json ... ``` `), assigns the next non-colliding ID when missing or duplicate, updates `meta.json` `lastUpdated`, runs validation before saving, and optionally invokes `build.py` when `--build` is passed.

---

## 5. Domain & Schema Invariants

Always obey `schema/ielts-folio.schema.json` and `scripts/validate.py`:

- **Zero External URLs**: Neither `src/` nor any `data/<profile>/*.json` entry may contain `http://` or `https://` URLs. `scripts/build.py` fails the build if any external URL appears in the compiled HTML.
- **Strict ID Patterns & Module Prefix Match**:
  - Notes: `^[WSLR]-\d{3,}$` (`writing -> W-`, `speaking -> S-`, `listening -> L-`, `reading -> R-`).
  - Knowledge cards: `^KB-[WSLR]-\d{2,}$` (`writing -> KB-W-`, `speaking -> KB-S-`, `listening -> KB-L-`, `reading -> KB-R-`).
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
  - Keep all other English model sentences, `prompt`, `attempt`, `baseline`, `passageSegments[].text`, `statementSegments[].text`, `dictationItems[].sentence`, `blanks[]`, and `idioms[]` as clean plain text.

---

## 6. Agent Workflow & Verification Checklist

- **For grading user IELTS exercises**: Load and follow [`skills/ielts-folio/SKILL.md`](skills/ielts-folio/SKILL.md).
- **For code/UI changes in `src/`**:
  - Keep vanilla HTML/CSS/JS with zero CDN links, zero external fonts, and zero npm build steps.
  - Syntax-check `src/js/app.js` with `node --check src/js/app.js`.
  - Verify `python scripts/validate.py --all` and `python scripts/build.py --profile demo` pass with exit code `0`.
- **For script changes in `scripts/`**:
  - Use Python 3 stdlib only, keep UTF-8 file I/O explicit for Windows compatibility, and never write to `data/demo/` by default in `add_note.py`.
