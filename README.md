<p align="center">
  <img src="./assets/hero-banner.svg" alt="IELTS Folio — Band 8.0+ First Offline IELTS Study Notebook" width="100%" />
</p>

<p align="center">
  <strong>Stop staring at your own red-ink mistakes. Put Band 8.0+ first — with 4-module targeted trainers, tiered vocab packs, and collapsed error drawers inside one zero-dependency offline HTML file.</strong>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><strong>🌐 Live Interactive Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="./README_CN.md"><strong>📖 简体中文文档</strong></a>
  &nbsp;·&nbsp;
  <a href="#-zero-coding-quick-start-flowchart"><strong>⚡ Quick Start</strong></a>
  &nbsp;·&nbsp;
  <a href="./prompts/"><strong>🤖 AI Prompts</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/reinaxue/IELTS-Folio/issues"><strong>💡 Feedback</strong></a>
</p>

<p align="center">
  <a href="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml"><img src="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy Demo" /></a>
  <a href="https://github.com/reinaxue/IELTS-Folio/stargazers"><img src="https://img.shields.io/github/stars/reinaxue/IELTS-Folio?style=flat&color=3d6b52" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/dependencies-zero-3d6b52" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/output-single--file%20offline%20HTML-265446" alt="Single-File Offline HTML" />
  <img src="https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073" alt="Python 3 Stdlib" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8a6432" alt="MIT License" /></a>
</p>

---

## ✨ Why IELTS Folio?

Every IELTS learner knows the pain: your notebook is covered in angry red corrections, AI chats vanish into scroll history ten minutes after grading an essay, and a 40-word Cambridge Reading sentence turns into an unreadable wall of clauses.

| Traditional IELTS Notes 😩 | IELTS Folio 🌿 |
| :--- | :--- |
| Red-ink Chinglish mistakes stare at you every time you review — your brain accidentally memorizes `the plenty of` and `be lack of`. | **Band 8.0+ models shine at the top.** Your original attempt & examiner diagnosis sleep quietly inside a collapsed drawer until you click to inspect. |
| 40-word Reading sentences make you lose track of what `which` actually refers to. | **One-click "Skeleton Only"** shrinks 38 words down to 10; hover **`①②③④`** to watch `which` jump over `the United States` straight to `the skies`. |
| Vocabulary lists mix obscure meanings with core ones, or bury everyday usage. | **High-Frequency-First Vocab Tables** highlight the #1 exam meaning & usage context in green, pushing secondary meanings quietly to the right. |
| Grinding a 5,000-word list passively still leaves you misspelling Listening words and wasting hours hand-spelling obscure Reading words. | **Tiered Vocab Packs (`T1–T4`) + 4-Module Targeted Trainers:** blind multi-speed Listening spelling with auto-requeue, Reading 4-choice/flashcard recognition (zero tedious spelling drills), Writing collocation typing, and local Speaking mic recording. |
| Locked inside bloated SaaS apps that break without Wi-Fi on a flight or in a library. | **One self-contained `.html` file (0 external URLs).** Double-click offline anywhere, edit/delete notes or quick-add words in 3s, watch the **`待固化`** unsaved badge, and re-export a fresh single-file HTML in 1 click. |
| AI essay feedback gets lost across 50 scattered ChatGPT / Gemini threads. | **Dual-Track AI + Stdlib Vocab Importer:** paste web AI JSON in 1 click, let your coding agent grade & rebuild, or import exported PDF / CSV / TSV wordlists directly into your private profile. |

---

## 🖼️ Visual Tour

<p align="center">
  <img src="./assets/ui-showcase.svg" alt="IELTS Folio Writing and Reading UI Showcase" width="100%" />
</p>

> **Try jumping straight into any interactive module on the Live Demo:**
> [✍️ Writing (Band 8.0+)](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 Reading (`①②③④` Anatomy)](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🗣️ Speaking (Part 2/3 Cards)](https://reinaxue.github.io/IELTS-Folio/?tab=speaking) · [🎧 Listening (`___` Dictation)](https://reinaxue.github.io/IELTS-Folio/?tab=listening)

### Four Native Study Experiences & 🎯 Targeted Trainers (V2 Band 8.0 Edition)

- **🎯 Today's Focus (`今日待攻克` · 3-Tier Ebbinghaus SRS)** — Top sidebar dashboard uniting due and weak items across all 4 modules (misspelled Listening words, unfamiliar Reading packs, unmastered Writing collocations/notes, pending Speaking cue cards) with **`生疏 0d` / `模糊 2d` / `牢记 7d`** scheduling, a live **today progress & accuracy bar**, and full persistence inside `localStorage` and exported offline HTML.
- **🎧 Listening** — Built-in `___` interactive gap-fill exercises with phonetic linking and distractor traps; **🎯 Targeted Trainer** adds **offline multi-speed TTS blind spelling (`0.85x / 1.0x / 1.15x`) + char-by-char green/red diff + automatic requeue until spelled right 2× in a row + built-in 60-word high-frequency spelling-trap starter pack toggle + local MP3 audio mounting**.
- **📖 Reading** — Native support for all IELTS Reading question types, 7-color syntax anatomy, one-click **Skeleton Only**, interactive **`①②③④` modification & reference highlighting**, and High-Frequency-First Vocab Tables; **🎯 Targeted Trainer** focuses on **4-choice / flashcard context recognition (zero tedious spelling drills!) + interactive synonym matching + blind long-sentence dissection**.
- **✍️ Writing** — Pure academic **Band 8.0–8.5** models front-and-center (strict register hygiene: zero Speaking idioms mixed into Writing) and default-collapsed examiner diagnosis drawer; **🎯 Targeted Trainer** adds **Band 8.0+ core collocation typing verification + full-sentence CN→EN translation practice** with live word count and side-by-side Band 8.0+ comparison.
- **🗣️ Speaking** — Part 1 / Part 2 Cue Cards / Part 3 discussion models, modern idiomatic chunks, and pronunciation tips; **🎯 Targeted Trainer** provides **Part 1/2/3 countdown timers (1-min prep / 2-min speak) + clickable target-chunk check-off + browser-local `MediaRecorder` microphone recording & instant playback (100% local, zero uploads)**, plus built-in starter cue cards so you can practice immediately.

### 📚 Tiered Vocab & Phrase Packs (`T1–T4`) + 4 Daily UX Upgrades

Each module now includes a **`分级词库` (`packs`)** view that routes vocabulary and phrases across all four modules by target band and chunks them into bite-sized **Parts (25–40 items each)**—lazily rendering only the active Part so even a 5,000+ item personal wordbook stays instant in one offline HTML file. Every Part offers meaning masks, offline TTS, 3-tier SRS rating, and a one-click **`🎯 用本组开启专项训练 →`** launch button:

| Band Tier | Role | Chunk Size | Training Strategy |
| :--- | :--- | :--- | :--- |
| **🟢 T1** | **Band 7.0 Core Foundation** (`冲 7.0 必稳基本盘`) | 25 items / Part | High-frequency Listening spellings & core exam words — lock in zero-error accuracy first |
| **🔵 T2** | **Band 7.5 Score Boosters** (`冲 7.5 核心提分词`) | 25 items / Part | High-leverage Writing/Speaking upgrades & Reading paraphrases |
| **🟡 T3** | **Band 8.0+ Precision Expressions** (`冲 8.0+ 高阶精准词`) | 25 items / Part | Nuanced academic verbs, formal connectors & natural Band 8.0+ chunks |
| **⚪ T4** | **Reading Skim & Recognition** (`阅读拓展混眼熟`) | 40 items / Part | Fast context recognition only — **never waste time rote-spelling these** |

Plus **4 UX upgrades** built for daily study flow:
- **✏️ Online Edit / Delete + `⚡ 极速录词` (3-Second Quick-Add):** Edit or delete any note card right in the browser (persisted in `localStorage` and baked into exported HTML); add a new word/phrase in 3 seconds directly into `PK-[WSLR]-CUSTOM`.
- **⌨️ Keyboard Shortcuts + Live Progress Bar:** `Ctrl+K` (or `/`) focuses search; inside trainers, `Enter` submits/checks, `Space` replays TTS or flips cards, and `1` / `2` / `3` logs SRS ratings alongside a live today progress & accuracy bar.
- **🟡 Unsaved Export Badge (`待固化`):** Any note edit, quick-add word, mastery toggle, or SRS session lights up a calm **`待固化`** badge on **`导出最新 HTML`** until you export a fresh HTML snapshot.
- **📑 Compact Directory Mode (`紧凑目录`) + Mobile/Tablet Polish:** Toggle **`紧凑目录`** in the toolbar to collapse long note cards into a crisp single-row expandable index, paired with responsive tablet and phone layouts.

### Three Calm Paper Themes + Night Forest Dark Mode

<p align="center">
  <img src="./assets/themes-preview.svg" alt="Botanical, Oxford, Minimal, and Night Forest Dark Themes" width="100%" />
</p>

Try live theme previews: [🌿 Botanical (Default)](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ Oxford Serif](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ Minimal Studio](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🌙 Night Forest Dark](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🚀 Zero-Coding Quick Start Flowchart

<p align="center">
  <img src="./assets/quickstart-flow-en.png" alt="IELTS Folio Zero-Coding Horizontal Quick Start Flowchart" width="100%" />
</p>

### Path 1 · Zero Code, Zero Install (10 Seconds — Recommended for Beginners)

No Python, no terminal, no Git — just a web browser:

1. Open the [**Live Interactive Demo**](https://reinaxue.github.io/IELTS-Folio/) and explore the 4 modules;
2. Click **`下载空白个人离线本`** in the top Demo banner or left sidebar to download a clean `ielts-folio-personal.html`;
3. Move that file to your Desktop and **double-click it anytime** — works 100% offline;
4. **Daily AI loop:** Copy a prompt from [`prompts/`](./prompts/) + your exercise into **ChatGPT / Gemini / Claude** → paste the JSON via **`+ 粘贴 AI JSON 入库`** → click **`导出最新 HTML`** (which shows a **`待固化`** badge whenever local changes are pending) to overwrite your Desktop file when done.

---

### Path 2 · Local Computer Setup (Double-Click Launcher, No Commands)

1. Click the green **`<> Code`** button above → **`Download ZIP`**, and unzip it to your Desktop;
2. Install **Python 3** once from [python.org/downloads](https://www.python.org/downloads/) *(Windows users: check **`Add python.exe to PATH`** at the bottom of the installer)*;
3. Open the unzipped folder and **double-click [`start-windows.bat`](./start-windows.bat)** *(macOS: double-click [`start-mac.command`](./start-mac.command))* — it initializes your private notebook, builds it, and opens it automatically!

---

### Path 3 · Developers & AI Coding Agents (Full Automation)

Works with **Antigravity, Claude Code, Cursor, Codex** (Python 3 stdlib only — zero `pip` or `npm` packages):

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# 1) Initialize gitignored data/personal/ safely and build your offline notebook in 1 command
python scripts/build.py --profile personal --init

# 2) (Optional) Import exported BuBeiDanCi PDF or two-column CSV/TSV wordlists into personal packs & rebuild
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
```

Open `IELTS-Folio` in your coding agent — it automatically follows [`AGENTS.md`](./AGENTS.md) and [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md). Send any Writing draft, Reading screenshot, Speaking cue card, or Listening transcript in chat to auto-grade, append via `add_note.py`, validate, and rebuild `dist/personal/ielts-notes.html`.

<details>
<summary><strong>👀 Browse AI Examiner Prompts & Sample JSON</strong></summary>

- Writing Examiner: [`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
- Reading Anatomy & High-Freq Vocab: [`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
- Speaking Coach: [`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
- Listening Dictation: [`prompts/listening-dictation.md`](./prompts/listening-dictation.md)

```json
{
  "id": "W-009",
  "module": "writing",
  "date": "2026-12-15",
  "source": "Task 2 · Environment",
  "title": "Curbing Private Car Use to Mitigate Pollution",
  "band": "Original Band 5.5–6.0",
  "prompt": "通过减少使用私家车，政府希望可以在一定程度上缓解空气污染。",
  "attempt": "By decreasing the use of private cars, to some extent, the government considers that it can reduce air pollution.",
  "verdict": "'considers' mistranslates 'hopes', and 'to some extent' is misplaced.",
  "diagnosis": [
    { "type": "vocab", "label": "Verb Accuracy", "text": "Use `hopes` / `aims` instead of `considers`." }
  ],
  "baseline": "By reducing the use of private cars, the government hopes to reduce air pollution to some extent.",
  "writingVersions": [
    {
      "tag": "Version A · Band 8.0 (Recommended)",
      "text": "By curbing the use of private vehicles, the government hopes to alleviate air pollution to some extent.",
      "note": "Concise infinitive structure with accurate academic collocations."
    }
  ],
  "tags": ["Environment", "Collocation"]
}
```

</details>

---

## 🛠️ Reference & Architecture

<details>
<summary><strong>📌 Demo vs. Personal Dual-Profile Isolation</strong></summary>

| Dimension | `demo` Profile (Public) | `personal` Profile (Private) |
| :--- | :--- | :--- |
| **Source Directory** | `data/demo/` (tracked in Git; sanitized showcase + tiny sample packs only) | `data/personal/` (**gitignored**, local private notes & imported vocab packs only) |
| **Default HTML Output** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **`localStorage` Namespace** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **`add_note.py` / `import_vocab.py` Target** | Explicit `--profile demo` only (never import private wordlists) | **Private default** (`--profile personal`, strictly gitignored) |

</details>

<details>
<summary><strong>💻 Python 3 Stdlib CLI Reference</strong></summary>

| Command | What It Does | Common Flags |
| :--- | :--- | :--- |
| `python scripts/validate.py` | Validates JSON files against `schema/ielts-folio.schema.json` (Note/KB/Pack ID regexes, Reading `anchors`/`refs` integrity, Listening `___` count vs `blanks`, table columns, and `packs` tier schema). | `--profile demo\|personal`, `--all` |
| `python scripts/build.py` | Validates, bundles `src/` + profile JSON (including optional `packs`, switching automatically to compact JSON serialization when total pack items `> 400`), safely escapes `</script>`, verifies **0 external URLs**, and writes standalone UTF-8 HTML. | `--profile demo\|personal`, `--init` (safely create missing files with `packs: []`), `--out <path>` |
| `python scripts/add_note.py` | Parses note/KB JSON (from `--file` or stdin, stripping code fences), auto-assigns next ID, validates transactionally, saves, and optionally rebuilds. | `--profile demo\|personal`, `--file <path>`, `--build`, `--out <path>` |
| `python scripts/import_vocab.py` | Zero-dependency Python stdlib importer for exported BuBeiDanCi PDFs or two-column `word,meaning` CSV/TSV files: classifies items into `T1–T4` tiers, routes across all 4 modules in bite-sized Parts, merges cleanly into `packs` while always preserving existing `notes`, `knowledge`, and `PK-*-CUSTOM` packs, validates, and optionally rebuilds. | `--pdf <path>` (repeatable), `--csv <path>`, `--tsv <path>`, `--profile personal`, `--mode merge\|replace`, `--dry-run`, `--build` |

```bash
# Append AI JSON from a file and rebuild your personal offline HTML in one command
python scripts/add_note.py --profile personal --file incoming.json --build

# Import exported PDF or CSV/TSV vocabulary packs into gitignored data/personal/ and rebuild
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
python scripts/import_vocab.py --csv my_vocab.csv --profile personal --build

# Validate every profile in the repo
python scripts/validate.py --all
```

</details>

<details>
<summary><strong>📂 Project Structure</strong></summary>

```text
IELTS-Folio/
├── assets/                          # Botanical hero banner, UI showcase, theme & quickstart visuals
├── start-windows.bat                # Windows 1-click double-click launcher
├── start-mac.command                # macOS 1-click double-click launcher
├── src/
│   ├── template.html                # Single-file HTML shell
│   ├── styles/
│   │   ├── themes.css               # Botanical / Oxford / Minimal + Dark modes
│   │   └── app.css                  # Four-module UI, ①②③④ anatomy & print CSS
│   └── js/
│       └── app.js                   # Zero-dependency vanilla JS engine (V2 trainers, SRS, packs & UX)
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12, with optional packs contract)
├── scripts/
│   ├── validate.py                  # Schema & cross-reference validator (notes, knowledge & packs)
│   ├── build.py                     # Zero-URL single-file HTML builder (auto-compact JSON > 400 items)
│   ├── add_note.py                  # Transactional JSON appender & auto-ID CLI
│   └── import_vocab.py              # Zero-dependency PDF / CSV / TSV tiered vocab pack importer
├── data/
│   ├── demo/                        # Public 4-module showcase + tiny sample packs (committed)
│   └── personal/                    # Your private IELTS notes & imported vocab packs (gitignored)
├── prompts/                         # Copy-paste prompts for ChatGPT / Gemini / Claude
├── skills/ielts-folio/SKILL.md      # Reusable AI Coding Agent Skill
├── .github/workflows/deploy-pages.yml # Auto-validate & publish demo to GitHub Pages
├── AGENTS.md                        # Engineering contract for AI coding agents
├── README.md                        # English README (this file)
├── README_CN.md                     # Chinese README
└── LICENSE                          # MIT License
```

</details>

<details>
<summary><strong>🌐 Enable Live GitHub Pages Demo (1-Minute Setup)</strong></summary>

`.github/workflows/deploy-pages.yml` automatically validates `data/demo/`, compiles `dist/demo/index.html`, and publishes to GitHub Pages whenever you push to `master` or `main`:

1. Go to your repo **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push any commit (or run **Actions → Validate & Deploy IELTS Folio Demo → Run workflow**).
4. Your live demo goes live at **`https://reinaxue.github.io/IELTS-Folio/`**!

</details>

---

## 🤝 Contributing & License

Pull requests for new calm paper themes, improved IELTS prompts, richer demo examples, or study UX tweaks are warmly welcome! If **IELTS Folio** helps you push toward Band 8.0+, consider leaving a ⭐ on [**reinaxue/IELTS-Folio**](https://github.com/reinaxue/IELTS-Folio).

Released under the [MIT License](./LICENSE).
