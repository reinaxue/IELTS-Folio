# IELTS Folio

**A calm, AI-collaborative, zero-dependency single-file offline notebook for IELTS Writing, Reading, Speaking, and Listening.**

English | [简体中文](./README_CN.md)

![Zero Dependencies](https://img.shields.io/badge/dependencies-zero-3d6b52) ![Offline HTML](https://img.shields.io/badge/output-single--file%20offline%20HTML-265446) ![Python 3 Stdlib](https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073) ![License: MIT](https://img.shields.io/badge/license-MIT-8a6432)

---

## Design Philosophy

Most IELTS study notes bury Band 8.0+ expressions under red ink, lock your data inside proprietary apps, or break without an internet connection. **IELTS Folio** is engineered around six deliberate principles:

1. **Band 8.0+ Front-and-Center, Mistakes Collapsed by Default**
   - Every Writing and Speaking card leads with pure **Band 8.0–8.5** models so active review reinforces high-band phrasing first.
   - Your original attempt, examiner diagnosis (`grammar` / `vocab` / `register` / `good`), and Band 6.5–7.0 baseline live inside a collapsible review drawer (with a one-click global expand/collapse toggle).
   - **Strict Register Hygiene**: Academic Writing stays 100% formal written English — zero Speaking idioms or colloquialisms mixed into Writing.
2. **Interactive `①②③④` Reading Long-Sentence Anatomy**
   - Complex IELTS Reading sentences are segmented by grammatical role (`subj`, `verb`, `obj`, `mod`, `purp`, `conflict`) with a one-click **"Hide Modifiers / Skeleton Only"** toggle.
   - Hovering or clicking any **`①②③④` modification/reference relation** highlights both the target noun (green frame) and its modifier or pronoun (ochre frame) simultaneously, paired with T/F/NG logic summaries and exam steps.
3. **High-Frequency-First Reading Vocabulary**
   - Reading vocabulary tables always place each word's **most frequent core meaning and everyday usage first** (highlighted in green), followed by secondary or passage-specific extensions — never letting rare meanings overshadow core retention.
4. **Native Interactive Practice Across All Four Modules**
   - **Writing**: Band 8.0+ academic models, high-value collocation strips, collapsed error diagnosis, and comparison tables.
   - **Reading**: Color-coded long-sentence anatomy, interactive `①②③④` links, paraphrase tables, T/F/NG rules, and high-frequency-first vocab tables.
   - **Speaking**: Part 1 / Part 2 Cue Cards / Part 3 models, authentic spoken idioms, and actionable pronunciation tips (linking, elision, weak forms, stress).
   - **Listening**: Interactive `___` gap-fill dictation with instant case-insensitive spell-checking, Enter-to-check, phonetic linking notes, and distractor/spelling trap alerts.
   - **Active Recall**: Built-in **Quiz Mode** hides answers/anatomy until revealed, plus Mastery tracking (`已掌握` / `待复习`), full-text search, and tag filtering.
5. **Three Calm Paper Themes + Dark Mode**
   - Switch instantly between **Botanical** (forest eye-care paper), **Oxford** (warm editorial serif), and **Minimal** (clean frameless flow) — each with matched Light & Dark palettes and print/PDF stylesheet support.
6. **100% Zero-Dependency Offline Single-File HTML**
   - Compiles with **Python 3 stdlib only** (zero `pip` packages, zero Node/npm build chains, zero external CDNs or fonts).
   - Every build enforces **0 `http://` or `https://` URLs** inside the output HTML. Open it directly from any local folder, tablet, or flight — and click **Export Latest Offline HTML** anytime to bake browser-added notes and mastery states right back into a single file.

---

## Quick Start

Requires **Python 3.9+** (standard library only — no virtual environment or `pip install` required).

### 1. Build & Open the Public Demo

```bash
git clone <your-repo-url>
cd ielts-folio

# Validate demo data against schema/ielts-folio.schema.json
python scripts/validate.py --profile demo

# Compile standalone offline HTML -> dist/demo/index.html
python scripts/build.py --profile demo
```

Open `dist/demo/index.html` directly in any modern browser.

### 2. Initialize Your Private Personal Notebook

`data/personal/` and `dist/` are **gitignored** so your private study notes never leak into public commits.

```bash
# macOS / Linux
mkdir -p data/personal
cp data/demo/meta.json data/personal/meta.json
# Edit data/personal/meta.json: set "profile": "personal" and "masteredIds": []
for m in writing speaking listening reading; do
  printf '{"notes": [], "knowledge": []}\n' > "data/personal/${m}.json"
done
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force data\personal | Out-Null
$meta = Get-Content data\demo\meta.json -Raw | ConvertFrom-Json
$meta.profile = "personal"
$meta.masteredIds = @()
$meta | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 data\personal\meta.json
foreach ($m in @("writing","speaking","listening","reading")) {
  '{"notes": [], "knowledge": []}' | Set-Content -Encoding UTF8 "data\personal\$m.json"
}
```

Then validate and build your personal offline notebook:

```bash
python scripts/validate.py --all
python scripts/build.py --profile personal
# Output -> dist/personal/ielts-notes.html
```

---

## Demo vs. Personal Dual-Profile Workflow

| Aspect | `demo` Profile | `personal` Profile |
| --- | --- | --- |
| **Data Directory** | `data/demo/` (tracked in Git) | `data/personal/` (**gitignored**, private) |
| **Default HTML Output** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **Browser `localStorage` Key** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **Purpose** | Sanitized public showcase & GitHub Pages deployment | Your daily private IELTS practice & review log |
| **Default Target of `add_note.py`** | Explicit `--profile demo` only | **Default** (`--profile personal`) |

---

## Dual-Track AI Collaboration Workflow

Choose the workflow that fits how you study — both produce identical schema-validated JSON.

### Track 1: Web AI Chat + One-Click Paste (Zero CLI Needed)

Works with **ChatGPT, Gemini, Claude**, or any web LLM:

1. Copy the prompt for your target module from [`prompts/`](./prompts/):
   - Writing: [`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
   - Reading: [`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
   - Speaking: [`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
   - Listening: [`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
2. Paste your exercise prompt and attempt at the bottom of the prompt and send it to the AI.
3. Open your IELTS Folio HTML file, click **`+ 粘贴 AI JSON 入库`** in the left sidebar, paste the JSON (Markdown ` ```json ` fences are stripped automatically), and apply.
4. Click **`导出最新离线 HTML`** (or **`备份 JSON`**) whenever you want to persist your browser additions permanently into a fresh standalone HTML file.

*(CLI power users can also pipe or pass the JSON file directly to `python scripts/add_note.py --profile personal --file note.json --build`.)*

### Track 2: Coding Agent Skill (End-to-End Local Automation)

Works with **Antigravity, Claude Code, Cursor, Codex**, and any Agent-Skill-compatible workspace:

1. Open this repository in your coding agent — it automatically reads [`AGENTS.md`](./AGENTS.md) and [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md).
2. Send your IELTS Writing sentence, Reading long sentence + T/F/NG statement, Speaking prompt, or Listening transcript directly in chat.
3. The agent grades your work as a senior examiner, appends schema-valid JSON to `data/personal/`, validates via `scripts/validate.py`, and rebuilds `dist/personal/ielts-notes.html` in one seamless loop.

---

## CLI Reference

All scripts live in `scripts/` and use **Python 3 stdlib only**.

| Command | Description | Key Flags |
| --- | --- | --- |
| `python scripts/validate.py` | Validate profile JSON files against `schema/ielts-folio.schema.json` (ID regexes, module prefix consistency, Reading `anchors`/`refs` vs `relations`, Listening `___` count vs `blanks`, table column counts). | `--profile demo\|personal` (default `demo`), `--all` |
| `python scripts/build.py` | Validate, merge `meta.json` + 4 module JSON files with `src/`, escape `</script>`, enforce **0 external URLs**, and emit standalone UTF-8 HTML. | `--profile demo\|personal` (default `demo`), `--out <path>` |
| `python scripts/add_note.py` | Parse a single note/KB object, array, or `{"notes": [...], "knowledge": [...]}` (stripping Markdown fences), auto-assign missing/duplicate IDs, update `lastUpdated`, validate transactionally, and save. | `--profile demo\|personal` (default `personal`), `--file <path>` (or stdin), `--build`, `--out <path>` |

Examples:

```bash
# Validate every available profile (demo + personal if present)
python scripts/validate.py --all

# Append AI JSON from a file into personal profile and rebuild immediately
python scripts/add_note.py --profile personal --file incoming.json --build

# Append AI JSON via stdin pipe and write HTML to a custom location
cat incoming.json | python scripts/add_note.py --profile personal --build --out dist/personal/ielts-notes.html
```

---

## Project Structure

```text
ielts-folio/
├── src/
│   ├── template.html                # Single-file HTML shell
│   ├── styles/
│   │   ├── themes.css               # Botanical / Oxford / Minimal themes + Dark mode
│   │   └── app.css                  # Responsive layout, cards, anatomy & print styles
│   └── js/
│       └── app.js                   # Zero-dependency vanilla JS interactive engine
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12)
├── scripts/
│   ├── validate.py                  # Schema & cross-reference validator
│   ├── build.py                     # Standalone zero-URL HTML builder
│   └── add_note.py                  # Transactional JSON appender & auto-ID manager
├── data/
│   ├── demo/                        # Public showcase data (committed)
│   └── personal/                    # Private user data (gitignored)
├── prompts/
│   ├── writing-examiner.md          # Band 8.0+ Academic Writing prompt
│   ├── reading-anatomy.md           # ①②③④ Reading Anatomy & High-Freq Vocab prompt
│   ├── speaking-coach.md            # Part 1/2/3 Speaking Coach prompt
│   └── listening-dictation.md       # ___ Interactive Listening Dictation prompt
├── skills/
│   └── ielts-folio/SKILL.md         # Reusable Agent Skill
├── .github/workflows/
│   └── deploy-pages.yml             # Auto-validate & deploy demo to GitHub Pages
├── AGENTS.md                        # AI coding agent engineering guide
├── README.md                        # English documentation (this file)
├── README_CN.md                     # Chinese documentation
└── LICENSE                          # MIT License
```

---

## GitHub Pages Deployment

`.github/workflows/deploy-pages.yml` automatically runs on pushes to `main` (and via manual `workflow_dispatch`):

1. Validates `data/demo/` via `python scripts/validate.py --profile demo`.
2. Builds `dist/demo/index.html` via `python scripts/build.py --profile demo --out dist/demo/index.html`.
3. Publishes `dist/demo` to GitHub Pages (enable **Settings → Pages → Source: GitHub Actions** in your repository).

---

## License

Released under the [MIT License](./LICENSE).
