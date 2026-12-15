<p align="center">
  <img src="./assets/hero-banner.svg" alt="IELTS Folio — Band 8.0+ First Offline IELTS Study Notebook" width="100%" />
</p>

<p align="center">
  <strong>Stop staring at your own red-ink mistakes. Put Band 8.0+ first — in one calm, zero-dependency offline HTML file.</strong>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><strong>🌐 Live Interactive Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="./README_CN.md"><strong>📖 简体中文文档</strong></a>
  &nbsp;·&nbsp;
  <a href="#-how-to-use-3-ways"><strong>⚡ How to Use</strong></a>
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
| Locked inside bloated SaaS apps that break without Wi-Fi on a flight or in a library. | **One self-contained `.html` file (0 external URLs).** Double-click anywhere offline, add notes in the browser, and export a fresh single-file HTML in 1 click. |
| AI essay feedback gets lost across 50 scattered ChatGPT / Gemini threads. | **Dual-Track AI Workflow:** paste any web AI's JSON in one click, or let your coding agent grade, validate, and rebuild your private notebook automatically. |

---

## 🖼️ Visual Tour

<p align="center">
  <img src="./assets/ui-showcase.svg" alt="IELTS Folio Writing and Reading UI Showcase" width="100%" />
</p>

> **Try jumping straight into any interactive module on the Live Demo:**
> [✍️ Writing (Band 8.0+)](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 Reading (`①②③④` Anatomy)](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🗣️ Speaking (Part 2/3 Cards)](https://reinaxue.github.io/IELTS-Folio/?tab=speaking) · [🎧 Listening (`___` Dictation)](https://reinaxue.github.io/IELTS-Folio/?tab=listening)

### Four Native Study Experiences

- **✍️ Writing** — Pure academic **Band 8.0–8.5** models front-and-center (strict register hygiene: zero Speaking idioms mixed into Writing), high-scoring collocation strips, default-collapsed examiner diagnosis drawer, and positive-first grammar tables.
- **📖 Reading** — Color-coded sentence roles (`subj`, `verb`, `obj`, `mod`, `purp`, `conflict`), one-click **Skeleton Only** toggle, interactive **`①②③④` modification & reference highlighting**, T/F/NG causal-logic rules, and **High-Frequency-First Vocabulary Tables**.
- **🗣️ Speaking** — Part 1 / Part 2 Cue Cards / Part 3 discussion models, modern idiomatic phrasing cards, and actionable pronunciation tips (linking, elision, weak forms, intonation).
- **🎧 Listening** — Built-in **`___` interactive gap-fill dictation**: type what you hear, hit `Enter` to spell-check instantly, then reveal phonetic linking tips and distractor/double-letter traps.
- **🎯 Active Recall Everywhere** — One-click **Quiz Mode** hides answers/anatomy so you practice from scratch; mastery tracking (`已掌握` / `待复习`), instant search, tag filters, and print-to-PDF support.

### Three Calm Paper Themes + Night Forest Dark Mode

<p align="center">
  <img src="./assets/themes-preview.svg" alt="Botanical, Oxford, Minimal, and Night Forest Dark Themes" width="100%" />
</p>

Try live theme previews: [🌿 Botanical (Default)](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ Oxford Serif](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ Minimal Studio](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🌙 Night Forest Dark](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🔄 How the AI + Offline Loop Works

```mermaid
flowchart LR
    A["Your IELTS Practice<br/>(Sentence / Reading / Cue Card / Audio)"] --> B1["Track 1: Web AI Chat<br/>(ChatGPT · Gemini · Claude)"]
    A --> B2["Track 2: Coding Agent<br/>(Antigravity · Claude Code · Cursor)"]
    P["prompts/*.md<br/>Examiner Prompts"] -.-> B1
    S["AGENTS.md + SKILL.md<br/>Agent Workflow"] -.-> B2
    B1 -->|"Copy JSON → Click '+ Paste AI JSON'"| C["IELTS Folio Offline App"]
    B2 -->|"add_note.py → validate.py → build.py"| D["data/personal/*.json<br/>(gitignored & private)"]
    D --> C
    C -->|"1-Click Export"| E["Standalone Single-File HTML<br/>(0 external URLs · Works Offline)"]
```

---

## 🚀 How to Use (3 Ways)

Pick the path that fits you — from **zero install** to **full local AI automation**.

### Way 1 · 10-Second Playground (Zero Install)

1. Open the [**Live Interactive Demo**](https://reinaxue.github.io/IELTS-Folio/) (or download and double-click `dist/demo/index.html` after building).
2. Click **`Reading`** → hover or click **`① ② ③ ④`** to see target nouns and modifiers light up together, then click **`一键隐去修饰，只看主干`**.
3. Click **`Listening`** → type into the `___` dictation blanks and press **`Enter`** to check your spelling.
4. Click **`自测模式`** on top to hide Band 8.0+ answers and quiz yourself actively.

---

### Way 2 · Use with ChatGPT / Gemini / Claude Web (Zero Terminal Needed!)

Perfect if you don't want to touch a command line at all:

1. **Pick a prompt** from [`prompts/`](./prompts/):
   - Writing grading → [`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
   - Reading sentence anatomy & vocab → [`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
   - Speaking cue cards & idioms → [`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
   - Listening dictation blanks → [`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
2. **Paste your exercise + attempt** at the bottom of the prompt and send it to ChatGPT, Gemini, or Claude.
3. **Import in 1 click:** Open your IELTS Folio HTML page, click **`+ 粘贴 AI JSON 入库`** in the left sidebar, paste the AI's JSON output (` ```json ` fences are stripped automatically), and click **`校验并写入笔记本`**.
4. **Save permanently offline:** Click **`导出最新离线 HTML`** in the sidebar whenever you want to bake all newly added cards and mastery checkboxes into a fresh standalone `.html` file you can store anywhere.

<details>
<summary><strong>👀 Peek at what AI JSON looks like (click to expand)</strong></summary>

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

### Way 3 · Local Repo + Coding Agent Automation (Power Users)

Requires **Python 3.9+** (standard library only — **zero `pip install`**, **zero `npm install`**).

#### Step 1: Clone & Build the Demo

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# Validate demo data against schema/ielts-folio.schema.json
python scripts/validate.py --profile demo

# Build zero-dependency single-file HTML -> dist/demo/index.html
python scripts/build.py --profile demo
```

#### Step 2: Create Your Private `personal` Notebook (Gitignored!)

`data/personal/` and `dist/` are **gitignored**, so your private IELTS practice never leaks into public commits.

**Windows PowerShell:**
```powershell
New-Item -ItemType Directory -Force data\personal | Out-Null
$meta = Get-Content data\demo\meta.json -Raw | ConvertFrom-Json
$meta.profile = "personal"
$meta.masteredIds = @()
$meta | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 data\personal\meta.json
foreach ($m in @("writing","speaking","listening","reading")) {
  '{"notes": [], "knowledge": []}' | Set-Content -Encoding UTF8 "data\personal\$m.json"
}
python scripts/build.py --profile personal
# Output -> dist/personal/ielts-notes.html
```

**macOS / Linux:**
```bash
mkdir -p data/personal
python3 -c 'import json; d=json.load(open("data/demo/meta.json",encoding="utf-8")); d["profile"]="personal"; d["masteredIds"]=[]; json.dump(d,open("data/personal/meta.json","w",encoding="utf-8"),ensure_ascii=False,indent=2)'
for m in writing speaking listening reading; do
  printf '{"notes": [], "knowledge": []}\n' > "data/personal/${m}.json"
done
python3 scripts/build.py --profile personal
# Output -> dist/personal/ielts-notes.html
```

#### Step 3: Let Your AI Agent Run the Whole Loop Automatically

Open `IELTS-Folio` in **Antigravity, Claude Code, Cursor, or Codex**. It reads [`AGENTS.md`](./AGENTS.md) and [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md) automatically. Just drop a Writing sentence, a Reading screenshot, or a Listening transcript in chat — the agent will:

1. Grade your answer as a strict senior IELTS examiner;
2. Append schema-validated JSON into `data/personal/` via `scripts/add_note.py`;
3. Validate with `scripts/validate.py` and rebuild `dist/personal/ielts-notes.html` automatically.

---

## 🛠️ Reference & Architecture

<details>
<summary><strong>📌 Demo vs. Personal Dual-Profile Isolation</strong></summary>

| Dimension | `demo` Profile (Public) | `personal` Profile (Private) |
| :--- | :--- | :--- |
| **Source Directory** | `data/demo/` (tracked in Git) | `data/personal/` (**gitignored**, local only) |
| **Default HTML Output** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **`localStorage` Namespace** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **`add_note.py` Default** | Explicit `--profile demo` only | **Default** (`--profile personal`) |

</details>

<details>
<summary><strong>💻 Python 3 Stdlib CLI Reference</strong></summary>

| Command | What It Does | Common Flags |
| :--- | :--- | :--- |
| `python scripts/validate.py` | Validates JSON files against `schema/ielts-folio.schema.json` (ID regexes, Reading `anchors`/`refs` integrity, Listening `___` count vs `blanks`, table columns). | `--profile demo\|personal`, `--all` |
| `python scripts/build.py` | Validates, bundles `src/` + profile JSON, safely escapes `</script>`, verifies **0 external URLs**, and writes standalone UTF-8 HTML. | `--profile demo\|personal`, `--out <path>` |
| `python scripts/add_note.py` | Parses note/KB JSON (from `--file` or stdin, stripping code fences), auto-assigns next ID, validates transactionally, saves, and optionally rebuilds. | `--profile demo\|personal`, `--file <path>`, `--build`, `--out <path>` |

```bash
# Append AI JSON from a file and rebuild your personal offline HTML in one command
python scripts/add_note.py --profile personal --file incoming.json --build

# Validate every profile in the repo
python scripts/validate.py --all
```

</details>

<details>
<summary><strong>📂 Project Structure</strong></summary>

```text
IELTS-Folio/
├── assets/                          # SVG hero banner, UI showcase & theme preview
├── src/
│   ├── template.html                # Single-file HTML shell
│   ├── styles/
│   │   ├── themes.css               # Botanical / Oxford / Minimal + Dark modes
│   │   └── app.css                  # Four-module UI, ①②③④ anatomy & print CSS
│   └── js/
│       └── app.js                   # Zero-dependency vanilla JS interactive engine
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12)
├── scripts/
│   ├── validate.py                  # Schema & cross-reference validator
│   ├── build.py                     # Zero-URL single-file offline HTML builder
│   └── add_note.py                  # Transactional JSON appender & auto-ID CLI
├── data/
│   ├── demo/                        # Public 4-module showcase (committed)
│   └── personal/                    # Your private IELTS notes (gitignored)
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
