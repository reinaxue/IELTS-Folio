---
name: ielts-folio
description: Grade user IELTS Writing, Reading, Speaking, and Listening exercises as a senior examiner, append schema-valid JSON notes, knowledge cards, third-party examiner feedback, or tiered vocabulary packs to data/personal/ with similarity dedup protection, validate with scripts/validate.py, sync browser state via scripts/sync_state.py, and rebuild the standalone offline HTML notebook via scripts/build.py.
---

# IELTS Folio Study & Grading Skill (V3 Lean Edition)

Use this skill whenever the user asks you to grade, revise, dissect, convert, or archive an IELTS exercise (Writing sentence or Task 1/2 essay, Reading single-sentence or full-paragraph multi-question anatomy & vocab, Speaking Part 1/2/3 prompt or third-party examiner feedback, or Listening gap-fill/MCQ traps) — or import tiered vocabulary packs (`packs`) / sync exported browser study state — into their **IELTS Folio V3 (Lean Edition)** personal offline notebook.

---

## 1. Prerequisites & Profile Safety

1. **Always target `data/personal/`**, never `data/demo/` (unless the user explicitly asks to update the public open-source demo; NEVER copy private notes, study state, or imported bulk PDF/CSV wordlists into `data/demo/`).
2. **Bootstrap `data/personal/` if missing**: Before appending for the first time on a fresh clone, run `python scripts/build.py --profile personal --init` (safely initializes missing `meta.json` and module JSON files `{"notes": [], "knowledge": [], "packs": []}` without overwriting existing files).
3. **Zero external URLs**: Never put `http://` or `https://` URLs inside note, knowledge, or pack JSON values (`scripts/build.py` strictly blocks any external URL in output HTML to guarantee 100% offline operation).
4. **Chinese Terminology Rule (`听力`, NEVER `听写`)**: Always write **`听力`** in all Chinese note titles, labels, tips, pack descriptions, and chat responses — **NEVER** write `听写`!
5. **Single-Source Prompt Reference**: Whenever you need the latest field skeleton or import rules, consult `prompts/IMPORT-CONTRACT.md` or `prompts/prompts_spec.json` (and `schema/ielts-folio.schema.json`).

---

## 2. Module-Specific Pedagogical & Schema Standards

Identify the module (`writing`, `reading`, `speaking`, or `listening`) and apply the exact V3 standards documented in `prompts/` and `schema/ielts-folio.schema.json`:

### Writing (`module: "writing"`, ID `W-NNN`, KB `KB-W-NN`)
- **Pure Academic Band 8.0+ Front-and-Center**: Put 2+ formal academic Band 8.0–8.5 models in `writingVersions` (`tag`, `text`, `note`).
- **Zero Speaking in Writing**: Never mix conversational idioms, slang, or contractions into Writing models.
- **Single-Sentence & Full Task 1/2 Support**: For full essay tasks, include optional exam fields `taskType` (`"Task 1" | "Task 2" | "sentence"`), `minWords` (`150` / `250`), and `timeLimitSec` (`1200` / `2400`), and structure `diagnosis[]` around official **TR / CC / LR / GRA** dimensions (`type`: `"grammar" | "vocab" | "register" | "good"`).
- **Collapse Mistakes Cleanly**: Put the user's original attempt in `attempt`, concise overall judgment in `verdict`, categorized issues in `diagnosis`, and a Band 6.5–7.0 stepping-stone revision in `baseline`.
- Add `extensions` (`key`, `val`, optional `muted: true` for traps) and an optional `KB-W-NN` table/rules card when a reusable grammar/collocation pattern emerges.

### Reading (`module: "reading"`, ID `R-NNN`, KB `KB-R-NN`)
- **Single-Sentence & Full-Paragraph Multi-Question Anatomy (`readingAnatomy`)**:
  - Core fields: `questionType`, optional `wordLimit` (e.g. `"ONE WORD ONLY"`, `"NO MORE THAN TWO WORDS"`), `rawPassage` (plain unannotated text for Exam/Quick-Hide Mode; synthesized automatically if omitted in paragraph mode), `answer`, `options[]` (for MCQ: `key`, `text`, `correct`, `why`), `passageSegments`, `statementSegments`, `relations`, `logicSummary`, and `steps` (`kind`: `"step" | "warn"`).
  - Segment roles: `plain | subj | verb | obj | mod | purp | conflict`. Ensure `plain` segments preserve spaces and punctuation cleanly.
  - Link every non-trivial modifier and pronoun reference via `relations` (`id`, `num`: `"①"`, `kind`, `source`, `target`, `detail`):
    - Target token in `passageSegments` carries `"anchors": ["r1"]`, `"anchorNum": "①"`.
    - Source (modifier/pronoun) token carries `"refs": ["r1"]`, `"refBadge": "→①"`.
    - **Invariant**: Every ID in `anchors` and `refs` MUST exist in `relations[].id`.
  - **Full-Paragraph Multi-Question Schema (`paragraphSentences` + `subQuestions`)**:
    - Populate `paragraphTitle` and `paragraphSentences[]` (`{ "id": "S1", "num": "①", "text": "..." }` with unique `id`s).
    - Populate `subQuestions[]` (`id`, `label`, `question`, optional `kind`, `keywords[]` `{word, match, role?}`, `targetSentenceIds[]`, `highlightTerms[]`, `locateTrace[]`, `answer`, `options[]`, `rawPassage`, `passageSegments`, `statementSegments`, `relations`, `logicSummary`, `steps`).
    - **Invariant**: Every ID in `subQuestions[].targetSentenceIds` MUST exist in `paragraphSentences[].id`.
    - **Non-Exam Sentence Drill Tabs (`kind: "drill"`)**: When adding an extra long-sentence syntax dissection tab inside `subQuestions[]` that is NOT a scored exam question, set `"kind": "drill"` (and/or use an `S*Drill` ID like `S1Drill`, `S2Drill`). CD-IELTS Exam Mode excludes `kind: "drill"` / `S*Drill` from scored questions while displaying them in Review Mode.
- **Reading Vocab Tables (`KB-R-NN`) — High-Frequency Meaning First**:
  - Use `type: "table"` with `colTypes: ["key", "good", "normal", "muted"]` (or `["key", "good", "normal"]`).
  - Place the **most frequent core meaning & usage first** in the `"good"` column (highlighted with `==...==`), and secondary/context meanings second.

### Speaking (`module: "speaking"`, ID `S-NNN`, KB `KB-S-NN`)
- **Natural Spoken Band 8.0+ (`speakingCard`)**: Populate `part`, `cuePoints`, `versions` (natural spoken rhythm, zero stiff essay connectors), `idioms` (`phrase`, `meaning`, `example` — authentic modern chunks, no clichés), and `pronunciationTips` (linking, elision, weak forms, stress, intonation).
- Put the user's draft transcript (if provided) in `attempt` / `diagnosis` / `baseline`.
- **Third-Party Examiner Grading Feedback (`examinerFeedback`)**: When the user pastes spoken/audio grading feedback from an external examiner or speech-scoring tool, format it cleanly matching `$defs.examinerFeedback` (`source`, `overall`, `fc`/`tr`, `lr`, `gra`, `pr`/`cc`, `summary`, `strengths[]`, `improvements[]`, `upgradedAnswer`) — either attached to the matching Speaking/Writing note or imported in-app into `noteMemory[topicKey].examinerFeedback` to render as a Reference Hint Card.

### Listening (`module: "listening"`, ID `L-NNN`, KB `KB-L-NN`)
- **Interactive Gap-Fill & MCQ Traps (`listeningCard`)**: Populate `section`, `audioHint`, optional `wordLimit` (e.g., `"WRITE ONE WORD AND/OR A NUMBER"`), `dictationItems[]` (`sentence`, `blanks`, `phoneticTip`, `trap`), and optional `mcqItems[]` (`id`, `question`, `options[]` `{key, text, correct, why}`, `answer`, `tip`). Always label Listening sections/tips in Chinese as **`听力`** (never `听写`).
- **Invariant**: In every `dictationItems` entry, the exact number of `___` (three underscores) in `sentence` **MUST equal** `len(blanks)`.
- Put recurring spelling traps or distractor signal rules in `KB-L-NN` when helpful.

### Tiered Vocabulary & Phrase Packs (`packs`, ID `PK-[WSLR]-NN` or `PK-[WSLR]-CUSTOM`)
- Each module JSON accepts an optional `"packs": [...]` array (on disk ALWAYS keep standard readable objects `{w, m, k, t, f?, src?, tip?}` — `scripts/build.py` handles lossless `v3-tuple` compression automatically inside the compiled HTML only!).
- **Strict Pack ID & Module Prefix Match**: `^PK-[WSLR]-(?:\d{2,}|CUSTOM)$`, unique across the profile (`writing -> PK-W-`, `speaking -> PK-S-`, `listening -> PK-L-`, `reading -> PK-R-`; `PK-[WSLR]-CUSTOM` is used by in-app `⚡ 极速录词` and quick CSV/TSV imports).
- **4 Band Tiers & Bite-Sized Chunking**:
  - `T1` (`冲 7.0 必稳基本盘`, 25 items/Part) — core foundation & Listening must-spell traps.
  - `T2` (`冲 7.5 核心提分词`, 25 items/Part) — high-leverage Writing/Speaking upgrades & Reading paraphrases.
  - `T3` (`冲 8.0+ 高阶精准词`, 25 items/Part) — formal academic precision verbs/connectors (e.g., `in that` belongs in `writing` `T3`, not `speaking`) & natural Band 8.0+ spoken chunks.
  - `T4` (`阅读拓展混眼熟`, 40 items/Part) — Reading recognition-only words (4-choice/flashcard recognition; never rote spelling).
- **Bulk Import CLI**: When the user gives you an exported BuBeiDanCi PDF or two-column `CSV`/`TSV` wordlist, run:
  ```bash
  python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
  # Or two-column word,meaning CSV/TSV:
  python scripts/import_vocab.py --csv <path.csv> --profile personal --build
  ```
  It merges routed packs into `data/personal/` without modifying existing `notes`, `knowledge`, or `PK-*-CUSTOM`, validates via `validate.py`, and triggers `build.py`.

---

## 3. Inline Rich-Text Boundaries (`formatRich` Alignment)

Use `==highlight==`, `~~muted~~`, `` `code` ``, and `**bold**` **only** in fields rendered with `formatRich`:
- **Allowed**:
  - `writingVersions[].note`, `diagnosis[].text`, `extensions[].val`
  - `speakingCard.cuePoints[]`, `speakingCard.versions[].note`, `speakingCard.pronunciationTips[]`
  - `listeningCard.dictationItems[].phoneticTip`, `listeningCard.dictationItems[].trap`, `listeningCard.mcqItems[].tip`, `listeningCard.mcqItems[].options[].why`
  - `readingAnatomy.relations[].detail`, `readingAnatomy.logicSummary`, `readingAnatomy.steps[].text`, `readingAnatomy.options[].why` (and nested `subQuestions[]` counterparts + `subQuestions[].locateTrace[]`)
  - `knowledge[].rows[][]`, `knowledge[].items[]`
  - `packs[].items[].tip`
  - `examinerFeedback.{summary, strengths[], improvements[]}`
- **Plain text only** (do **not** use `==`, `~~`, `**`, or backticks): `title`, `prompt`, `attempt`, `verdict`, `baseline`, `writingVersions[].text`, `speakingCard.versions[].text`, `speakingCard.idioms[]`, `readingAnatomy.rawPassage`, `readingAnatomy.paragraphSentences[].text`, `passageSegments[].text`, `statementSegments[].text`, `relations[].source`, `relations[].target`, `dictationItems[].sentence`, `dictationItems[].blanks[]`, and pack item fields `w`, `m`, `f`, `src`.

---

## 4. End-to-End Execution Procedure

Follow these exact steps every time the skill is triggered:

1. **Read Schema / Import Contract (when unsure of a field)**: Check `schema/ielts-folio.schema.json` and `prompts/IMPORT-CONTRACT.md`.
2. **Draft Feedback & Payload**:
   - Compose the structured payload `{"notes": [...], "knowledge": [...]}` (or `"packs": [...]` if creating vocab packs) adhering strictly to Section 2 & 3.
   - Check existing notes/KB in `data/personal/<module>.json` to avoid duplicating an existing question or fragmenting an existing KB table (if expanding an existing KB table such as a Reading Vocab list, append rows directly to that KB card instead of creating a duplicate table).
3. **Append with Similarity Dedup Guard & Build via CLI**:
   - Write the JSON payload to a temporary UTF-8 file (e.g., in your scratch directory outside tracked source dirs) and run:
     ```bash
     python scripts/add_note.py --profile personal --file <tmp_payload.json> --build
     ```
     - `scripts/add_note.py` automatically runs a character-bigram + token similarity check (`--threshold` default `0.55` for notes/KB, exact word match for packs; supports `--dry-run` and `--module`). If a suspected duplicate is flagged, inspect the side-by-side comparison and decide with the user before passing `--merge` (update existing), `--skip-duplicates` (skip flagged items), or `--force` (add as new).
     - Remove the temporary JSON file after ingestion succeeds.
4. **Syncing Exported Browser Progress (when the user gives you an exported `.json` backup or `.html` snapshot)**:
   ```bash
   python scripts/sync_state.py --from <backup.json|exported.html> --profile personal --dry-run
   python scripts/sync_state.py --from <backup.json|exported.html> --profile personal --build
   ```
   Use `--meta-only` if you only want to merge SRS / `dailyLog` / `noteMemory` / `studyPlan` / `uiMemory` into `data/personal/meta.json` without touching module JSON files.
5. **Explicitly Verify**:
   - Run validation to confirm zero errors across the profile:
     ```bash
     python scripts/validate.py --profile personal
     ```
   - Confirm `dist/personal/ielts-notes.html` was rebuilt cleanly with `0 external URLs` (if you edited an existing KB table or `packs` directly instead of using `--build`, run `python scripts/build.py --profile personal` explicitly).
6. **Respond Concisely to the User**:
   - Present the Band 8.0+ model / reading anatomy summary / pronunciation or phonetic takeaways directly in chat.
   - Report the exact assigned Note ID(s) / Knowledge ID(s) / Pack ID(s) saved to `data/personal/<module>.json` and the updated offline HTML path (`dist/personal/ielts-notes.html`).

---

## 5. Troubleshooting Common Validation & Dedup Errors

| Error / Warning | Fix |
| --- | --- |
| `suspected duplicate (similarity >= 55%)` in `add_note.py` | Review the side-by-side `existing` vs `incoming` diff printed by `add_note.py`. Re-run with `--merge` to update the existing card, `--skip-duplicates` to skip duplicates, or `--force` only if it is genuinely a distinct question. |
| `prefix '...' does not match module` | Ensure note ID starts with `W-`, `S-`, `L-`, or `R-` (3+ digits), KB ID starts with `KB-W-`, `KB-S-`, `KB-L-`, or `KB-R-` (2+ digits), and Pack ID matches `^PK-[WSLR]-(?:\d{2,}\|CUSTOM)$` for the matching `module`. |
| `targetSentenceIds: '...' not in paragraphSentences` | Ensure every sentence ID listed in `subQuestions[].targetSentenceIds` matches an exact `id` in `readingAnatomy.paragraphSentences`. |
| `anchor/ref '...' does not match any relation id` | Ensure every string in `passageSegments[].anchors` and `refs` (including inside `subQuestions[]`) matches an exact `id` inside its `relations`. |
| `'___' placeholder count does not match blanks length` | Count every `___` (exactly 3 underscores) in `sentence` and make `blanks` match that exact count and order. |
| `row length does not match headers length` | Verify every row in `knowledge[].rows` and `colTypes` has the exact same length as `headers`. |
| `Refusing to sync browser state into public 'demo'` | Always target `--profile personal` in `sync_state.py`; never sync private study state into `demo`. |
| `found N external URL(s) in built HTML` | Strip any `http://` or `https://` links from note, knowledge card, or pack text and rebuild. |
| Accidental `听写` in Chinese copy | Replace every Chinese `听写` occurrence with **`听力`**. |
