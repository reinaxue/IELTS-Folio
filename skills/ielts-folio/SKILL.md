---
name: ielts-folio
description: Grade user IELTS Writing, Reading, Speaking, and Listening exercises as a senior examiner, append schema-valid JSON notes, knowledge cards, and optional tiered vocabulary/phrase packs to data/personal/, validate with scripts/validate.py, and rebuild the standalone offline HTML notebook via scripts/build.py.
---

# IELTS Folio Study & Grading Skill

Use this skill whenever the user asks you to grade, revise, dissect, or archive an IELTS exercise (Writing translation/essay, Reading long-sentence T/F/NG or vocabulary, Speaking Part 1/2/3 prompt, or Listening gap-fill/traps) — or import tiered vocabulary/phrase packs (`packs`) — into their **IELTS Folio** (V2 · Band 8.0 Targeted Training Edition) personal offline notebook.

---

## 1. Prerequisites & Profile Safety

1. **Always target `data/personal/`**, never `data/demo/` (unless the user explicitly asks to update the public open-source demo; NEVER copy private notes or imported bulk PDF/CSV wordlists into `data/demo/`).
2. **Bootstrap `data/personal/` if missing**: Before appending for the first time on a fresh clone, run `python scripts/build.py --profile personal --init` (or create `data/personal/` with `meta.json` using `"profile": "personal"`, `"version": "1.0"`, `"defaultTheme": "botanical"`, `"masteredIds": []`, today's `YYYY-MM-DD`, and `writing.json`, `speaking.json`, `listening.json`, `reading.json` each initialized as `{"notes": [], "knowledge": [], "packs": []}`).
3. **Zero external URLs**: Never put `http://` or `https://` URLs inside note, knowledge, or pack JSON values (`scripts/build.py` strictly blocks any external URL to guarantee 100% offline standalone HTML).
4. **Chinese Terminology Rule (`听力`, NEVER `听写`)**: Always write **`听力`** in all Chinese note titles, labels, tips, pack descriptions, and responses — **NEVER** write `听写`!

---

## 2. Module-Specific Pedagogical Standards

Identify the module (`writing`, `reading`, `speaking`, or `listening`) and apply the exact standards documented in `prompts/` and `schema/ielts-folio.schema.json`:

### Writing (`module: "writing"`, ID `W-NNN`, KB `KB-W-NN`)
- **Pure Academic Band 8.0+ Front-and-Center**: Put 2+ formal academic Band 8.0–8.5 models in `writingVersions` (`tag`, `text`, `note`).
- **Zero Speaking in Writing**: Never mix conversational idioms, slang, or contractions into Writing models.
- **Collapse Mistakes Cleanly**: Put the user's original sentence in `attempt`, overall feedback in `verdict`, categorized issues in `diagnosis` (`type`: `"grammar" | "vocab" | "register" | "good"`), and a Band 6.5–7.0 stepping-stone revision in `baseline`.
- Add `extensions` (`key`, `val`, optional `muted: true` for traps) and an optional `KB-W-NN` table/rules card when a reusable pattern emerges.

### Reading (`module: "reading"`, ID `R-NNN`, KB `KB-R-NN`)
- **Color-Coded Syntax + Interactive ①②③④ Linkage (`readingAnatomy`)**:
  - Populate `rawPassage` (plain unannotated sentence for Quiz Mode), `answer`, `passageSegments`, `statementSegments`, `relations`, `logicSummary`, and `steps` (`kind`: `"step" | "warn"`).
  - Segment roles: `plain | subj | verb | obj | mod | purp | conflict`. Ensure `plain` segments preserve spaces and punctuation cleanly.
  - Link every non-trivial modifier and pronoun reference via `relations` (`id`, `num`: `"①"`, `kind`, `source`, `target`, `detail`):
    - Target token in `passageSegments` carries `"anchors": ["r1"]`, `"anchorNum": "①"`.
    - Source (modifier/pronoun) token carries `"refs": ["r1"]`, `"refBadge": "→①"`.
    - **Invariant**: Every ID in `anchors` and `refs` MUST exist in `relations[].id`.
- **Reading Vocab Tables (`KB-R-NN`) — High-Frequency Meaning First**:
  - Use `type: "table"` with `colTypes: ["key", "good", "normal", "muted"]` (or 3 columns `["key", "good", "normal"]`).
  - Place the **most frequent core meaning & usage first** in the `"good"` column (highlighted with `==...==`), and put extended/context-specific meanings second.

### Speaking (`module: "speaking"`, ID `S-NNN`, KB `KB-S-NN`)
- **Natural Spoken Band 8.0+ (`speakingCard`)**: Populate `part`, `cuePoints`, `versions` (natural spoken rhythm, zero stiff essay connectors), `idioms` (`phrase`, `meaning`, `example` — authentic modern chunks, no clichés), and `pronunciationTips` (linking, elision, weak forms, stress, intonation).
- Put the user's draft transcript (if provided) in `attempt` / `diagnosis` / `baseline`.

### Listening (`module: "listening"`, ID `L-NNN`, KB `KB-L-NN`)
- **Interactive Gap-Fill & Targeted Spelling (`listeningCard`)**: Populate `section`, `audioHint`, and `dictationItems[]` (`sentence`, `blanks`, `phoneticTip`, `trap`). Always label Listening sections/tips in Chinese as **`听力`** (never `听写`).
- **Invariant**: In every `dictationItems` entry, the exact number of `___` (three underscores) in `sentence` **MUST equal** `len(blanks)`.
- Put recurring spelling traps or distractor signal rules in `KB-L-NN` when helpful.

### Tiered Vocabulary & Phrase Packs (`packs`, ID `PK-[WSLR]-NN` or `PK-[WSLR]-CUSTOM`)
- Each module JSON accepts an optional `"packs": [...]` array (default `[]` if omitted) merged into top-level `packs` by `scripts/build.py` to power the V2 **`分级词库`** explorer and **`🎯 专项训练`** trainers.
- **Strict Pack ID & Module Prefix Match**: `^PK-[WSLR]-(?:\d{2,}|CUSTOM)$`, unique across the profile (`writing -> PK-W-`, `speaking -> PK-S-`, `listening -> PK-L-`, `reading -> PK-R-`; `PK-[WSLR]-CUSTOM` is used by the in-app `⚡ 极速录词` 3-second entry modal).
- **4 Band Tiers & Bite-Sized Chunking**:
  - `T1` (`冲 7.0 必稳基本盘`, 25 items/Part) — core foundation & Listening must-spell traps.
  - `T2` (`冲 7.5 核心提分词`, 25 items/Part) — high-leverage Writing/Speaking upgrades & Reading paraphrases.
  - `T3` (`冲 8.0+ 高阶精准词`, 25 items/Part) — formal academic precision verbs/connectors (e.g., `in that` belongs in `writing` `T3`, not `speaking`) & natural Band 8.0+ spoken chunks.
  - `T4` (`阅读拓展混眼熟`, 40 items/Part) — Reading recognition-only words (4-choice/flashcard recognition; never rote spelling).
- **Exact Pack & Item Shape**:
  - Pack fields: `id`, `module`, `tier` (`"T1"|"T2"|"T3"|"T4"`), `tierLabel` (non-empty string), `part` (e.g., `"Part 1"`), `title` (non-empty string), optional `subtitle`, and non-empty `items` array.
  - Item fields: `{ "w": non-empty str, "m": non-empty str, "k": "word"|"phrase", "t": "T1"|"T2"|"T3"|"T4", "f"?: str, "src"?: str, "tip"?: str }`.
- **Bulk Import CLI**: When the user gives you an exported BuBeiDanCi PDF or two-column `CSV`/`TSV` wordlist, run:
  ```bash
  python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
  # Or two-column word,meaning CSV/TSV:
  python scripts/import_vocab.py --csv <path.csv> --profile personal --build
  ```
  It merges routed packs into `data/personal/` without modifying existing `notes` or `knowledge`, validates via `validate.py`, and triggers `build.py` (which automatically switches to compact JSON serialization `separators=(',', ':')` when total pack items exceed `400`).

---

## 3. Inline Rich-Text Boundaries

Use `==highlight==`, `~~muted~~`, `` `code` ``, and `**bold**` **only** in fields rendered with `formatRich`:
- Allowed: `writingVersions[].note`, `diagnosis[].text`, `extensions[].val`, `speakingCard.cuePoints[]`, `speakingCard.versions[].note`, `speakingCard.pronunciationTips[]`, `listeningCard.dictationItems[].phoneticTip`, `listeningCard.dictationItems[].trap`, `readingAnatomy.relations[].detail`, `readingAnatomy.logicSummary`, `readingAnatomy.steps[].text`, `knowledge[].rows[][]`, `knowledge[].items[]`.
- Plain text only (do **not** use `==`, `~~`, `**`, or backticks): `title`, `prompt`, `attempt`, `verdict`, `baseline`, `writingVersions[].text`, `speakingCard.versions[].text`, `speakingCard.idioms[]`, `readingAnatomy.rawPassage`, `passageSegments[].text`, `statementSegments[].text`, `relations[].source`, `relations[].target`, `dictationItems[].sentence`, `dictationItems[].blanks[]`, and all `packs[].items[]` fields (`w`, `m`, `f`, `src`, `tip`).

---

## 4. End-to-End Execution Procedure

Follow these exact steps every time the skill is triggered:

1. **Read Schema (when unsure of a field)**: Check `schema/ielts-folio.schema.json`.
2. **Draft Feedback & Payload**:
   - Compose the structured payload `{"notes": [...], "knowledge": [...]}` adhering strictly to Section 2 & 3.
   - Check existing IDs in `data/personal/<module>.json` (or supply a valid module-prefixed ID like `"W-001"` / `"KB-W-01"` — `scripts/add_note.py` automatically increments duplicate IDs, though checking existing KB cards also avoids duplicating an existing table topic; if updating an existing KB table like a Reading Vocab list, append rows directly to that KB card in `data/personal/<module>.json` instead of creating fragmented duplicate tables).
3. **Append & Build via CLI**:
   - Write the JSON payload to a temporary UTF-8 file (e.g., inside your scratch directory or a temp path outside tracked source dirs) and run:
     ```bash
     python scripts/add_note.py --profile personal --file <tmp_payload.json> --build
     ```
     *(Alternatively, pipe JSON directly to stdin: `python scripts/add_note.py --profile personal --build`.)*
   - Remove the temporary JSON file after ingestion succeeds.
4. **Explicitly Verify**:
   - Run validation to confirm zero errors across the profile:
     ```bash
     python scripts/validate.py --profile personal
     ```
   - Confirm `dist/personal/ielts-notes.html` was rebuilt cleanly with `0 external URLs` (if you edited an existing KB table or `packs` directly instead of using `add_note.py --build` / `import_vocab.py --build`, run `python scripts/build.py --profile personal` explicitly; profiles with `> 400` pack items automatically serialize compact JSON to keep the offline HTML fast and lightweight).
5. **Respond Concisely to the User**:
   - Present the Band 8.0+ model / reading anatomy summary / pronunciation or phonetic takeaways directly in chat.
   - Report the exact assigned Note ID(s) / Knowledge ID(s) / Pack ID(s) saved to `data/personal/<module>.json` and the updated offline HTML path (`dist/personal/ielts-notes.html`).

---

## 5. Troubleshooting Common Validation Errors

| Validation Error | Fix |
| --- | --- |
| `prefix '...' does not match module` | Ensure note ID starts with `W-`, `S-`, `L-`, or `R-` (3+ digits), KB ID starts with `KB-W-`, `KB-S-`, `KB-L-`, or `KB-R-` (2+ digits), and Pack ID matches `^PK-[WSLR]-(?:\d{2,}\|CUSTOM)$` for the matching `module`. |
| `invalid pack tier / item fields` | Verify every pack has non-empty `tier` (`T1`–`T4`), `tierLabel`, `part`, `title`, non-empty `items`, and each item has non-empty `w`, `m`, `k` (`word` \| `phrase`), and `t` (`T1`–`T4`). |
| `'___' placeholder count does not match blanks length` | Count every `___` (exactly 3 underscores) in `sentence` and make `blanks` match that exact count and order. |
| `anchor/ref '...' does not match any relation id` | Ensure every string in `passageSegments[].anchors` and `refs` matches an exact `id` inside `readingAnatomy.relations`. |
| `row length does not match headers length` | Verify every row in `knowledge[].rows` and `colTypes` has the exact same length as `headers`. |
| `found N external URL(s) in built HTML` | Strip any `http://` or `https://` links from note, knowledge card, or pack text and rebuild. |
| Accidental `听写` in Chinese copy | Replace every Chinese `听写` occurrence with **`听力`**. |
