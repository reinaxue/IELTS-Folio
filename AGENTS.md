# AGENTS.md — IELTS Folio Engineering & AI Collaboration Guide

> Concise workspace contract for coding agents (**Antigravity**, **Claude Code**, **Cursor**, **Codex**, and compatible tools) working in this repository.

## 1. Project Overview

**IELTS Folio** (V3 · Lean Edition) is a zero-dependency, single-file offline IELTS study, CD-IELTS mock-exam, and spaced-repetition notebook covering all four modules (**Writing**, **Reading**, **Speaking**, **Listening**). Key V3 architecture highlights:

- **3-State Collapsible Sidebar & Wide Canvas**: `256px` expanded (with Exam Countdown Strip) ↔ `60px` mini icon rail ↔ `0px` auto-hidden in Exam Mode (`max-width: min(1440px, 100%)`), toggled via `[` or `Ctrl+\`.
- **4 Lean Module Sub-Tabs**: `📝 笔记精析` (`notes`, default) / `📚 知识库` (`kb`) / `📦 分级词库` (`packs`) / `🎯 专项训练` (`train`), with legacy `?view=all` / `?view=history` mapped to `notes` and lightweight `👁 藏答案速刷` replacing the old quiz checkbox.
- **4-Skill CD-IELTS Exam Mode**: Per-note dual mode (`考场作答模式` ↔ `考官精析模式`) + continuous timed module sessions (top timer/`A-/A/A+`/theme bar + sticky `1..N` flagged navigator).
- **Dual-Layer Offline UK/US/AU Audio**: Global `en-GB / en-US / en-AU` switch, OS local-voice priority & voice diagnostics modal, plus local audio folder mount (`uk/us/au` or word/noteId `.mp3/.wav/.m4a`). **Do NOT add `scripts/gen_audio.py` or external TTS generators.**
- **Ultra-Lean Storage & Reverse Pacing**: Columnar HTML-only `v3-tuple` pack compression + safe CSS/JS minification in `scripts/build.py` (keeping on-disk `data/*.json` readable), 6-tier compact tuple SRS (`L1–L6`), minimal bounded history (`dailyLog` + per-note `noteMemory` keeping ONLY `bestScore`, latest 1 `lastAttempt`, `highlights`, and `examinerFeedback`), IndexedDB latest-only Speaking audio (20-topic LRU cap), timestamp-safe merge (`notebookId` + `stateUpdatedAt`), and exam-date time-weighted reverse pacing (`T1+T2` default, overload warning, selective pre-exam SRS clamping).
- **Single-Source Prompts & Dedup Import**: `prompts/prompts_spec.json` drives both the embedded HTML `🤖 AI 提示词工坊` (`{{PROMPT_SPEC_JSON}}`) and all 6 `prompts/*.md` + `prompts/IMPORT-CONTRACT.md` via `python scripts/build.py --sync-prompts`. Both browser import and `scripts/add_note.py` enforce similarity-based duplicate detection before writing.

Source assets (`src/`), prompt specs (`prompts/prompts_spec.json`), and structured JSON data (`data/<profile>/`) are validated and compiled by pure Python 3 stdlib scripts (`scripts/`) into one self-contained HTML file with **zero external URLs** and **zero runtime build frameworks**.

---

## 2. Directory Layout

```text
ielts-folio/
├── src/
│   ├── template.html                # HTML shell with {{TITLE}}, {{STYLES}}, {{DATA_JSON}}, {{PROMPT_SPEC_JSON}}, {{SCRIPT}}
│   ├── styles/
│   │   ├── themes.css               # 3 calm paper themes (botanical | oxford | minimal) + dark mode (with AA solid/faint tokens)
│   │   ├── app.css                  # Core layout, 3-state sidebar, 4 lean tabs & light-forced print styles
│   │   ├── v3-exam.css              # CD-IELTS 4-skill Exam Mode split-screen, highlighter & navigator styles
│   │   └── v4-ergonomics.css        # Command Palette (Ctrl+K), Word Family strips, Focus Ribbon, Ready Lobby & Writing micro-chunking
│   └── js/                          # Modular vanilla JS concatenated in sorted order into ONE IIFE by scripts/build.py (NO legacy src/js/app.js!)
│       ├── 00-constants.js          # Constants, 6-tier SRS schedule, starter packs/exams & #ielts-prompt-spec loader
│       ├── 00-word-families.js      # Offline English word-family clusters, precision inflection engine & morphology strip renderer
│       ├── 01-state-memory.js       # v3-tuple codec, compact tuple SRS, minimal history, timestamp merge & IndexedDB Speaking audio
│       ├── 02-pacing-engine.js      # Exam-date reverse pacing, workload waves & selective pre-exam clamping
│       ├── 03-utils-shell.js        # 3-state sidebar, 4-tab navigateTo cleanup, UK/US/AU offline audio & local folder mount
│       ├── 04-focus-pacing-ui.js    # 🎯 今日待攻克 dashboard, 28/90-day heatmap & 7-day forecast
│       ├── 05-exam-shell.js         # CD-IELTS 4-skill Exam Mode (split-screen, highlighter, strike, timers, latest-only recording)
│       ├── 06-packs.js              # Lazy T1–T4 Packs Explorer, resume-Part CTA & deletedCustomWords tombstone
│       ├── 07-trainers.js           # 4-skill micro trainers sharing unified SRS/audio/dailyLog kernel & drill timer
│       ├── 08-notes-kb-history.js   # Inline note cards, best-score/last-attempt/feedback cards, KB & edit modal
│       ├── 09-command-palette.js    # Ctrl+K global instant search (vocab + morphology/inflections, notes, KB & workflow commands)
│       └── 09-importer-prompts-init.js # Tolerant multi-format importer, similarity dedup preview + 2nd confirm, Prompt Studio & init
├── schema/
│   └── ielts-folio.schema.json      # Authoritative JSON Schema (Draft 2020-12, V3 exam, packs & state)
├── scripts/                         # Pure Python 3 stdlib only — NO third-party pip packages, NO gen_audio.py
│   ├── validate.py                  # Schema & cross-reference validator (notes, knowledge, packs & V3 meta/SRS)
│   ├── build.py                     # Zero-URL HTML compiler (v3-tuple pack compression, safe CSS/JS minifier, {{PROMPT_SPEC_JSON}}, --sync-prompts)
│   ├── add_note.py                  # Safe JSON note/KB/pack appender + similarity dedup guard + auto-ID + optional build
│   ├── sync_state.py                # Lossless browser JSON/HTML state merger back into data/<profile>/
│   └── import_vocab.py              # Pure-stdlib PDF / CSV / TSV tiered vocab pack importer & 4-module router
├── prompts/                         # Single-source AI prompt library
│   ├── prompts_spec.json            # SINGLE SOURCE OF TRUTH (edit this, then run `python scripts/build.py --sync-prompts`)
│   ├── IMPORT-CONTRACT.md           # Generated cross-LLM import contract, auto-fill & dedup rules
│   ├── writing-examiner.md          # Generated Writing prompt (single-sentence + full Task 1/2)
│   ├── reading-anatomy.md           # Generated Reading prompt (full-paragraph subQuestions + ①②③④ + High-Freq Vocab)
│   ├── listening-dictation.md       # Generated Listening prompt ([1][2] blanks + wordLimit + mcqItems)
│   ├── speaking-coach.md            # Generated Speaking prompt (Part 1/2/3 + 3rd-party examinerFeedback import)
│   ├── vocab-pack-builder.md        # Generated Vocab Pack & KB table prompt
│   └── doc-to-folio-converter.md    # Generated arbitrary study-doc converter prompt
├── data/
│   ├── demo/                        # PUBLIC open-source showcase + small sample packs (committed, deployed to GitHub Pages)
│   │   ├── meta.json
│   │   └── {writing,speaking,listening,reading}.json
│   └── personal/                    # PRIVATE user notes, state & imported bulk packs (GITIGNORED — NEVER commit or copy into demo!)
│       ├── meta.json
│       └── {writing,speaking,listening,reading}.json
├── dist/                            # Build outputs (GITIGNORED)
│   ├── demo/index.html
│   └── personal/ielts-notes.html
├── skills/ielts-folio/SKILL.md      # Reusable Agent Skill for end-to-end grading -> personal notebook
└── .github/workflows/deploy-pages.yml
```

---

## 3. Data Separation & Privacy Rules (Critical)

1. **`data/personal/` and `dist/` are strictly gitignored** (see `.gitignore`). Never force-add (`git add -f`) personal notes, study state, imported bulk vocabulary packs, or personal HTML builds.
2. **Never copy user-private content or copyrighted/bulk wordbooks into `data/demo/`**. `data/demo/` is strictly sanitized showcase data plus tiny original sample packs published to GitHub Pages.
3. **Default write target for user study sessions is `data/personal/`**. If `data/personal/` does not exist yet on a fresh clone, bootstrap it via `python scripts/build.py --profile personal --init` — do **not** overwrite `data/demo/`. `scripts/sync_state.py` refuses `--profile demo` unless `--allow-demo` is explicitly passed.
4. **Data file shape**:
   - `data/<profile>/meta.json` holds `version`, `profile` (`"demo"` | `"personal"`), `lastUpdated` (`YYYY-MM-DD`), `defaultTheme` (`"botanical"` | `"oxford"` | `"minimal"`), `masteredIds`, `modules` (`writing`, `speaking`, `listening`, `reading`), plus optional V3 state fields: `notebookId`, `stateUpdatedAt`, `studyPlan`, `srs` (compact tuples OR legacy objects), `dailyLog`, `noteMemory`, `kbMemory`, `uiMemory`, and `deletedCustomWords`.
   - Each module file (`writing.json`, `speaking.json`, `listening.json`, `reading.json`) has shape `{"notes": [...], "knowledge": [...], "packs": [...]}` (`"packs"` defaults to `[]` if omitted). On-disk `packs[].items[]` MUST remain standard readable objects `{w, m, k, t, f?, src?, tip?}` — never write `v3-tuple` compressed packs back onto disk `data/*.json`.
   - `scripts/build.py` merges all four module files into `{meta, modules, notes, knowledge, packs}`, losslessly compresses `packs` into `v3-tuple` ONLY inside the compiled HTML `<script id="ielts-data-store" type="application/json">`, and injects compact `prompts/prompts_spec.json` (stripping `docOnly`) into `<script id="ielts-prompt-spec" type="application/json">`.

---

## 4. Core CLI Commands (Python 3 Stdlib Only)

```bash
# 1. Validate data profiles against schema/ielts-folio.schema.json
python scripts/validate.py --all
python scripts/validate.py --profile demo
python scripts/validate.py --profile personal

# 2. Build standalone single-file offline HTML (auto-validates, v3-tuple compresses HTML packs, minifies CSS/JS, enforces 0 external URLs)
python scripts/build.py --profile demo             # -> dist/demo/index.html
python scripts/build.py --profile personal         # -> dist/personal/ielts-notes.html
python scripts/build.py --profile personal --init  # safely initialize missing files & build
python scripts/build.py --profile demo --no-minify # optional unminified debug build
python scripts/build.py --sync-prompts             # regenerate all 6 prompts/*.md + prompts/IMPORT-CONTRACT.md from prompts/prompts_spec.json

# 3. Append structured AI JSON notes / KB / packs with similarity dedup guard (defaults to --profile personal)
python scripts/add_note.py --profile personal --file incoming.json --dry-run
python scripts/add_note.py --profile personal --file incoming.json --build
python scripts/add_note.py --profile personal --file incoming.json --skip-duplicates --build
python scripts/add_note.py --profile personal --file incoming.json --merge --build
python scripts/add_note.py --profile personal --file incoming.json --force --build

# 4. Losslessly sync browser-exported JSON/HTML state back into data/personal/
python scripts/sync_state.py --from backup.json --profile personal --dry-run
python scripts/sync_state.py --from backup.json --profile personal --build
python scripts/sync_state.py --from exported.html --profile personal --meta-only --build

# 5. Import tiered vocabulary/phrase packs from exported BuBeiDanCi PDF or CSV/TSV into gitignored personal profile
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
python scripts/import_vocab.py --csv vocab.csv --profile personal --build
python scripts/import_vocab.py --tsv vocab.tsv --profile personal --build
```

- **`scripts/add_note.py`** accepts a single object, an array, or `{"notes": [...], "knowledge": [...], "packs": [...]}`. It strips Markdown fences, auto-fills optional default `--module` if omitted, computes pure-stdlib character-bigram + token Jaccard/Dice similarity against same-module entries (and exact case-insensitive word match for packs), shows side-by-side comparison (`existing` vs `incoming` + `XX%`) when similarity `>= --threshold` (default `0.55`), and blocks/skips duplicates by default unless `--force` or `--merge` is explicitly passed (supports `--skip-duplicates`, `--dry-run`, `--data-dir`, and interactive TTY confirmation).
- **`scripts/sync_state.py`** accepts either exported `.json` backups or exported standalone `.html` files (parsing `#ielts-data-store`), merges compact tuple SRS OR legacy object SRS, `dailyLog`, minimal `noteMemory` (preserving highlights, `bestScore`, `lastAttempt`, `examinerFeedback`), `kbMemory`, `studyPlan`, `uiMemory`, `deletedCustomWords`, plus optional new/edited notes, KB, and `PK-*-CUSTOM` words, validates via `validate.py` before disk write, and refuses `demo` unless `--allow-demo` is passed.
- **`scripts/import_vocab.py`** classifies items into `T1–T4`, chunks into 25 items/Part (`T1–T3`) and 40 items/Part (`T4`), preserves existing `notes`, `knowledge`, and `PK-*-CUSTOM`, and sanitizes dictionary definitions so `听写` never slips into pack meanings.

---

## 5. Domain & Schema Invariants

Always obey `schema/ielts-folio.schema.json` and `scripts/validate.py`:

- **Zero External URLs**: Neither `src/`, `prompts/prompts_spec.json`, nor any `data/<profile>/*.json` entry may introduce `http://` or `https://` URLs into built HTML. `scripts/build.py` fails the build if any external URL appears in output HTML.
- **Chinese Terminology Rule (`听力`, NEVER `听写`)**: Always write **`听力`** in all Chinese UI labels, notes, knowledge cards, pack metadata, prompts, and README documentation — **NEVER** write `听写`!
- **Strict ID Patterns & Module Prefix Match**:
  - Notes: `^[WSLR]-\d{3,}$` (`writing -> W-`, `speaking -> S-`, `listening -> L-`, `reading -> R-`).
  - Knowledge cards: `^KB-[WSLR]-\d{2,}$` (`KB-W-`, `KB-S-`, `KB-L-`, `KB-R-`).
  - Vocabulary / Phrase Packs (`packs`): `^PK-[WSLR]-(?:\d{2,}|CUSTOM)$` (`PK-W-`, `PK-S-`, `PK-L-`, `PK-R-`; `PK-[WSLR]-CUSTOM` is reserved for in-app `⚡ 极速录词` and CSV/TSV quick imports).
- **V3 Lean Storage & Pack Compression Contract**:
  - HTML-only `v3-tuple` packs: `itemsFormat: "v3-tuple"`, optional `defaultK`, `defaultF`, `defaultSrc` or `srcPrefix` + `srcCols` (comma-joined per-item `src` suffix vector when `src` varies), items as `[w, m, k, f, tip, src, t]` with trailing `""` trimmed (`[2]` `k`: `""` default, `"w"`=`"word"`, `"p"`=`"phrase"`). `01-state-memory.js` expands transparently on load and re-encodes in `exportStandaloneHtml()`.
  - Compact tuple SRS in `meta.srs[key]`: `[level, dueDayEpoch, streak, wrong, typos?, customMeaning?, updatedEpochSec?]` (len 4..7, trailing nulls/empties trimmed). Legacy object SRS remains readable for backward compatibility.
  - Minimal bounded history: keep permanent `dailyLog["YYYY-MM-DD"]` and compact `noteMemory[noteId]` (`bestScore`, latest 1 `lastAttempt`, `highlights`, `examinerFeedback`). Do **not** re-introduce bulky 100-session global history streams or multi-version draft arrays.
- **Writing Purity (`writing`)**: Keep `writingVersions` 100% formal Band 8.0+ academic English (**never** mix Speaking idioms or contractions into Writing). Optional exam metadata: `taskType` (`"Task 1" | "Task 2" | "sentence"`), `minWords`, `timeLimitSec`, `examinerFeedback`. Place user mistakes in `attempt`, `verdict`, `diagnosis`, and `baseline` (collapsed by default).
- **Reading Anatomy, Full Paragraphs & Drill Tabs (`readingAnatomy`)**:
  - Allowed segment `role` values: `plain`, `subj`, `verb`, `obj`, `mod`, `purp`, `conflict`.
  - Every relation ID in `passageSegments[].anchors` or `passageSegments[].refs` **must exist** in `relations[].id`.
  - Optional exam fields: `questionType`, `wordLimit` (e.g. `"ONE WORD ONLY"`, `"NO MORE THAN TWO WORDS"`), `options[]` (`key`, `text`, `correct?`, `why?`), `rawPassage` (if omitted, frontend synthesizes from `paragraphSentences` or `passageSegments`, though populating `rawPassage` is still best practice for single-sentence cards).
  - **Full-Paragraph Multi-Question Mode**:
    - `paragraphTitle`: passage/paragraph heading.
    - `paragraphSentences[]`: array of `{ "id": "S1", "num": "①", "text": "..." }` with unique `id` values.
    - `subQuestions[]`: array of `{ "id", "label", "question", "kind"?, "keywords"?, "targetSentenceIds"?, "highlightTerms"?, "locateTrace"?, "answer"?, "options"?, "rawPassage"?, "passageSegments"?, "statementSegments"?, "relations"?, "logicSummary"?, "steps"? }`. Every ID in `targetSentenceIds` **must exist** in `paragraphSentences[].id`, and nested `passageSegments`/`relations` obey the same anchor/ref invariant.
    - **Non-Exam Drill Tabs (`kind: "drill"` / `S*Drill`)**: When adding a pure long-sentence syntax dissection tab inside `subQuestions[]` (not a real exam question), mark it with `"kind": "drill"` (and/or use the legacy `S*Drill` ID convention such as `S1Drill` / `S2Drill`). CD-IELTS Exam Mode automatically excludes `kind: "drill"` and `S*Drill` items from scored exam questions while displaying them in Review Mode.
  - **Reading Vocab Tables (`KB-R-xx`)**: Put the **high-frequency core meaning & everyday usage first** in a `"good"` column (`colTypes: ["key", "good", "normal", "muted"]`), with secondary meanings second.
- **Speaking (`speakingCard` & Third-Party `examinerFeedback`)**: Natural Band 8.0+ spoken English (`part`, `timeLimitSec?`, `cuePoints`, `versions`, `idioms`, `pronunciationTips`). Avoid stiff essay transitions. Third-party examiner feedback imported via UI or JSON (`{source, overall, fc/tr, lr, gra, pr/cc, summary, strengths[], improvements[], upgradedAnswer, raw?, updatedAt?}`) attaches to `noteMemory[topicKey].examinerFeedback` (or optional note/card `examinerFeedback`) and renders as a Reference Hint Card.
- **Listening (`listeningCard`)**: Optional `section`, `audioHint`, `wordLimit`, `dictationItems[]` (exact number of `___` placeholders in `sentence` **must equal** `len(blanks)`), and optional `mcqItems[]` (`id?`, `question`, `options[]`, `answer?`, `tip?`).
- **Open Extensible LLM Fields**: Core required fields are strictly validated; safe extra non-standard LLM fields on notes are preserved without failing validation and rendered inside a collapsible **"AI 扩展字段"** drawer on the note card.
- **Knowledge Tables (`type: "table"`)**: `colTypes` (`key | normal | good | muted`) and every row in `rows` must match `len(headers)`.
- **Rich Text vs. Plain Text Rendering (`formatRich` Alignment)**:
  - Rich markup (`==highlight==`, `~~muted~~`, `` `code` ``, `**bold**`) is parsed via `formatRich` in:
    - `writingVersions[].note`, `diagnosis[].text`, `extensions[].val`
    - `speakingCard.cuePoints[]`, `speakingCard.versions[].note`, `speakingCard.pronunciationTips[]`
    - `listeningCard.dictationItems[].phoneticTip`, `listeningCard.dictationItems[].trap`, `listeningCard.mcqItems[].tip`, `listeningCard.mcqItems[].options[].why`
    - `readingAnatomy.relations[].detail`, `readingAnatomy.logicSummary`, `readingAnatomy.steps[].text`, `readingAnatomy.options[].why` (including nested `subQuestions[]` counterparts and `subQuestions[].locateTrace[]`)
    - `knowledge[].rows[][]`, `knowledge[].items[]`
    - `packs[].items[].tip` *(aligned across Packs Explorer `06-packs.js` and Trainers `07-trainers.js`!)*
    - `examinerFeedback.{summary, strengths[], improvements[]}` and safe string values in extra LLM fields (`extra` drawer)
  - Keep all other English model sentences, `title`, `prompt`, `attempt`, `verdict`, `baseline`, `writingVersions[].text`, `speakingCard.versions[].text`, `speakingCard.idioms[]`, `readingAnatomy.rawPassage`, `paragraphSentences[].text`, `passageSegments[].text`, `statementSegments[].text`, `relations[].source/target`, `dictationItems[].sentence`, `dictationItems[].blanks[]`, and pack `w`/`m`/`f`/`src` fields as clean plain text.

---

## 6. Agent Workflow & Verification Checklist

- **For grading user IELTS exercises**: Load and follow [`skills/ielts-folio/SKILL.md`](skills/ielts-folio/SKILL.md).
- **For prompt changes**: Edit ONLY `prompts/prompts_spec.json`, then run `python scripts/build.py --sync-prompts` to regenerate all 6 `prompts/*.md` and `prompts/IMPORT-CONTRACT.md` so the repo docs and HTML Prompt Studio never drift.
- **For code/UI changes in `src/`**:
  - Edit modular files under `src/styles/` and `src/js/00-*.js`..`09-*.js` (never re-create legacy `src/js/app.js`).
  - Keep vanilla HTML/CSS/JS with zero CDN links, zero external fonts, zero npm steps, and exact template placeholders (`{{TITLE}}`, `{{STYLES}}`, `{{DATA_JSON}}`, `{{PROMPT_SPEC_JSON}}`, `{{SCRIPT}}`).
  - Never render all `packs` items into DOM simultaneously (render active Part only), keep `navigateTo()` cleaning up Speaking mic/timers & Listening audio, and enforce `听力` (zero `听写`) in Chinese copy.
  - Build both profiles (`demo` and `personal` if present), extract the compiled inline `<script>` from built HTML, and verify `node --check` passes with exit code `0`.
  - Verify `python scripts/validate.py --all` and `python scripts/build.py --profile demo --out dist/demo/index.html` pass with exit code `0`.
- **For script changes in `scripts/`**:
  - Use Python 3 stdlib only (no third-party pip packages, no `gen_audio.py`), keep UTF-8 I/O explicit for Windows compatibility, syntax-check with `python -m py_compile scripts/*.py`, and never write to `data/demo/` by default in `add_note.py`, `import_vocab.py`, or `sync_state.py`.
