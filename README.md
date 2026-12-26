<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/" title="Click to launch IELTS Folio V3 Live Interactive Demo">
    <img src="./assets/v3-live-preview.png" alt="IELTS Folio V3 — Click to Launch Live Interactive Demo" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><img src="https://img.shields.io/badge/%E2%96%B6%20Launch%20Live%20Online%20Demo%20(No%20Install)-224d3c?style=for-the-badge" alt="Launch Live Online Demo" /></a>
  &nbsp;
  <a href="./README_CN.md"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87%E6%96%87%E6%A1%A3-4a6b5d?style=for-the-badge" alt="简体中文文档" /></a>
  &nbsp;
  <a href="#-zero-coding-quick-start-flowchart"><img src="https://img.shields.io/badge/%E2%9A%A1%2010s%20Zero--Code%20Start-8a6432?style=for-the-badge" alt="Quick Start" /></a>
</p>

<p align="center">
  <strong>Stop staring at your own red-ink mistakes. Put Band 8.0+ first — with a 1:1 CD-IELTS Exam Hall, 49,484-entry offline dictionary, LAN HTTPS + PWA real-time sync, pure-audio Speaking review, exam-date reverse pacing, and dual-layer offline UK/US/AU audio inside one zero-dependency offline HTML file.</strong>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><strong>🌐 Live Interactive Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="./README_CN.md"><strong>📖 简体中文文档</strong></a>
  &nbsp;·&nbsp;
  <a href="#-live-interactive-walkthrough-click-to-try"><strong>🎬 Live Walkthrough</strong></a>
  &nbsp;·&nbsp;
  <a href="./prompts/"><strong>🤖 7 AI Prompts</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/reinaxue/IELTS-Folio/issues"><strong>💡 Feedback</strong></a>
</p>

<p align="center">
  <a href="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml"><img src="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy Demo" /></a>
  <a href="https://github.com/reinaxue/IELTS-Folio/stargazers"><img src="https://img.shields.io/github/stars/reinaxue/IELTS-Folio?style=flat&color=3d6b52" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/edition-V25%20Full--Loop-265446" alt="V25 Full-Loop Edition" />
  <img src="https://img.shields.io/badge/dependencies-zero-3d6b52" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/output-single--file%20offline%20HTML-265446" alt="Single-File Offline HTML" />
  <img src="https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073" alt="Python 3 Stdlib" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8a6432" alt="MIT License" /></a>
</p>

---

## ✨ Why IELTS Folio?

Every IELTS learner knows the trap: your notebook is covered in red-ink mistakes you accidentally memorize, AI essay reviews drown in chat scroll history, and juggling separate mock-test sites, flashcard apps, and voice recorders leaves you with no unified offline workflow before exam day.

| Traditional IELTS Prep Pain 😩 | IELTS Folio (V25 Full-Loop Offline Edition) 🌿 |
| :--- | :--- |
| Red-ink Chinglish mistakes greet you every review — your brain accidentally memorizes `the plenty of` and `be lack of`. | **Band 8.0+ models shine at the top.** Your original attempt & examiner diagnosis stay neatly collapsed until you click to inspect. |
| Static notes cannot replicate authentic computer-delivered exams, split-screen highlighters, or post-exam review loops. | **Unified 1:1 CD-IELTS Exam Engine (`10-cdielts-exam.js` + `noteToCdSectionAdapter()`):** One Inspera-style canvas powering both full authentic Cambridge papers (`🖥️ 考场真卷`) and per-module note drills (`🎓 本科笔记抽测`), with zero-redraw controls, live word-limit checks, inline note popovers, AI grading bundles & 1-click permanent notes. |
| Looking up words offline interrupts study flow, and web dictionaries fail when studying on flights or offline iPads. | **49,484-Entry Offline Sharded Dictionary (`Alt+D` / Selection / `📖`):** zero-CORS JSONP shards (`build_dict_shards.py`) with EN↔CN search, inflection→lemma, idioms, 1-click SRS capture, and `Ctrl+K` Command Palette. |
| Browser ASR mishears IELTS Speaking recordings and biases AI examiners with broken transcripts. | **Pure-Audio Speaking Review:** exports `.wav` for blind AI listening (zero browser ASR bias), imports examiner **`verbatimTranscript`** + 4-band scores, 1-click auto-overwrite re-recording, and collapsed-by-default local self-check. |
| Syncing study progress between PC and phone/iPad usually requires paid cloud SaaS or painful manual file copies. | **Local & LAN `--https` Real-Time Sync + PWA Offline Boot:** zero-third-party-app Root CA + `.local` mDNS + QR pairing, instant PWA offline launch, 29-shard dictionary & paper text pre-caching, and anti-overwrite guardrails. |
| Grinding a 5,000-word list blindly leaves you unsure if you'll finish before test day — while wasting hours spelling obscure Reading words. | **Calm Focus (`🎯 今日学习`) + Adaptive SLA Loops:** exam-date reverse pacing, 6-tier SRS (`L2 1d`, first-pass `L3 1/2/3d`, `L5/L6 → L2` soft demotion), Top-2 typo pattern diagnosis + `🩹 易错词` leech tags, L/R→W/S transfer micro-bridge, Writing 8-word→translation ammo bar, and dual-layer UK/US/AU audio. |
| Notes locked in bloated SaaS apps or heavy multi-megabyte HTML files that lag offline. | **One ultra-compact offline `.html` (0 external URLs):** `v3-tuple` packs + raw Deflate + Safe Base85 shared unpacker (`>32 KiB` threshold for both Demo `~792 KiB` & Personal `~1.73 MiB`) + lazy `PROMPT_SPEC` & paginated notes. |

---

## 🎬 Live Interactive Walkthrough (Click to Try)

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/" title="Click to launch IELTS Folio V3 Live Interactive Demo">
    <img src="./assets/v3-demo-walkthrough.gif" alt="IELTS Folio V3 Interactive Walkthrough — Click to Launch Live Demo" width="100%" />
  </a>
</p>

> **Try jumping straight into any interactive module on the Live Demo:**
> [🎯 Focus & Pacing Dashboard](https://reinaxue.github.io/IELTS-Folio/?tab=focus) · [✍️ Writing (Band 8.0+)](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 Reading (CD-IELTS Split & `①②③④` Anatomy)](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🎧 Listening (Offline Blind Spelling)](https://reinaxue.github.io/IELTS-Folio/?tab=listening&view=train) · [🗣️ Speaking (Timed Cue & Mic)](https://reinaxue.github.io/IELTS-Folio/?tab=speaking&view=train)

---

## 🎯 Core Capabilities (V3 → V25)

### 1. Unified 1:1 CD-IELTS Exam Engine (`10-cdielts-exam.js`)

One single Inspera-style CD-IELTS canvas (`10-cdielts-exam.js`) now powers **both** full authentic Cambridge papers (**`🖥️ 考场真卷`** in sidebar / `Ctrl+K`) and personal note/starter drills (**`🎓 本科笔记抽测`** via `noteToCdSectionAdapter()`, replacing the retired legacy `05-exam-shell.js` exam shell). Enjoy zero-redraw contrast (`white / black / yellow`), `A / A+ / A++` font sizing, scaffold toggles, inline Pre-Submit checklist (no native `window.confirm`), scratchpad, and sticky `1..N` flagged navigator:

- **📖 Reading:** Draggable 2-column split-screen; persisted character-offset **yellow Highlighter + inline `#cd-note-popover` Note editor** (zero `window.prompt`); hides `①②③④` annotations and filters out non-exam sentence drills (`S*Drill` / `kind: "drill"`) during Exam Mode; smart official answer normalization (thousands commas, trailing decimals, `11 a.m.`/`11:00`, `13 Jan` ↔ `January 13`); live Gap-Fill word-limit checker (`.cd-wl-tip`).
- **✍️ Writing:** 2-column split-screen with **`spellcheck="false"` default** matching official CD-IELTS rules, zero-redraw contrast/font toggling that preserves `#cd-writing-ta` cursor & draft, live word counter (`150 / 250`), timed Task 1 & Task 2 switching (plus custom prompts & personal notes), structured **AI Examiner Grading Bundle + JSON Feedback Import**, and 1-click **Save Session as Permanent Note**.
- **🎧 Listening:** Persistent top audio dock (local MP3 mount, `-5s / +5s`, speed control, official 1× Exam vs Replay mode, `ready`/`playing` pause handling, `review2m` 2:00 check clock & `listenPhase` F5 reload recovery), inline numbered blanks, blank-interpolated offline TTS fallback, and automatic missed-word SRS capture.
- **🗣️ Speaking (Pure-Audio Blind Review):** Examiner TTS (`en-GB / en-US / en-AU` + blind-listen toggle), Part 2 paper cue card + **1-min prep scratchpad** (non-destructive timer ticks that never drop cursor/IME focus), **1-click auto-overwrite re-recording** (`🎙️ 录音并计时` resets timer and cleanly replaces the current slot's audio, transcript, local precheck, and auto-lit chips while keeping sibling questions intact), **collapsed-by-default local self-check** (`<details>` drawer for local ASR & quick diagnostics), and **pure-audio `.wav` export** + blind-listening AI grading prompt returning **`verbatimTranscript`** + 4-band scores (`FC / LR / GRA / PR`) rendered directly in the feedback card.
- **Post-Exam Closed Loop:** Authentic papers auto-archive into `mockHistory` and sync scores to your 4-skill pacing plan (while personal note drills write cleanly back to `noteMemory` without polluting `mockHistory`), post-submit reports immediately unlock inline **`📖` dictionary lookup / `Alt+D` / text-selection lookup**, and any Writing/Speaking session converts into a permanent notebook card in one click.

### 2. 49,484-Entry Offline Sharded Dictionary & `Ctrl+K` Command Palette

- **Zero-CORS Sharded Dictionary (`scripts/build_dict_shards.py`):** Compiles **49,484 entries** + Oxford idioms & colloquial chunks into **29 lightweight JSONP `.js` shards** (`manifest.js`, `a.js–z.js`, `cn.js`, `phrases.js`) that work identically on `file://` direct open and local HTTP/HTTPS servers.
- **Everywhere Instant Lookup:** Trigger via **`Alt+D`**, text-selection floating pill, or inline **`📖`** buttons in vocab packs, notes, KB tables, and post-submit exam reports. Supports **EN↔CN bidirectional search**, automatic inflection→lemma lookup, 1-click capture into module SRS/custom packs, strict suppression during live timed exams, and automatic failed-shard recovery on network reconnect (`online`) or SW cache completion.
- **`Ctrl+K` Global Command Palette:** Sub-30ms unified search across vocab (with offline **word-family & morphology strips** from `00-word-families.js`), notes, KB/tips, offline dictionary, and workflow shortcuts (including **1:1 CD-IELTS Exam Hall** and **LAN Sync / PWA Offline Hub**).

### 3. Local & LAN `--https` Real-Time Sync + PWA Instant Offline Boot

Run **`start_ielts_exam.bat`** (Windows), **`start_ielts_exam.sh`** (macOS/Linux), or `python scripts/start_exam_server.py` (100% Python 3 stdlib + local `openssl` for HTTPS):

- **Three Launch Modes:** `[1]` **Local Safe** (`127.0.0.1`, passwordless) · `[2]` **LAN HTTP** (`--lan`, same Wi-Fi/hotspot) · `[3]` **LAN HTTPS + PWA** (`--lan --https`, recommended for iPhone/iPad — unlocks browser mic recording & PWA offline install without third-party apps).
- **Zero-App Local HTTPS & Seamless Network Switching:** Automatically generates a long-lived local Root CA (`data/<profile>/.certs/ca.crt`, gitignored) and silently re-signs an 825-day SAN leaf certificate (`<hostname>.local` + active LAN IPv4s) whenever you switch Wi-Fi ↔ hotspot, paired with a built-in stdlib **mDNS (`.local`)** responder, companion CA install page, stdlib **SVG QR code**, 6-digit pairing code / `HttpOnly` Cookie auth, rate-limiting, and CSRF guards.
- **Bidirectional Real-Time Sync & Anti-Overwrite Guardrails:** Syncs SRS, `dailyLog`, `noteMemory`, notes, KB, and custom words in real time (`GET /api/state?includeContent=1`, fast-path & `delta: true` `POST /api/sync` preventing 64 KiB `pagehide` truncation, and `POST /api/rebuild` protected by HTTP `409` anti-empty / anti-downgrade checks). Automatically enters silent `static-web` mode on GitHub Pages.
- **PWA Offline Pre-Caching:** Serves `/manifest.webmanifest`, stdlib `/icon-180.png`, and `/sw.js` for instant offline reopening even when your PC is asleep, with 1-click pre-caching of all **29 dictionary shards** and **authentic Cambridge paper texts** (excluding heavy `.mp3` audio).

### 4. Calm Header (`+ 录入 ▾`), Dual-Layer Offline Audio & 3-State Ergonomic Shell

- **3-State Collapsible Sidebar, `+ 录入 ▾` & 4 Lean Sub-Tabs:** Toggle **Expanded (`256px`) ↔ Mini Icon Rail (`60px`) ↔ Exam Auto-Hide (`0px`, `1440px` canvas)** via `[` or `Ctrl+\`; the top bar consolidates quick actions into **`+ 录入 ▾`** (Quick Note `Alt+N`, Quick Word, Smart Import, AI Prompt Studio) opening a unified **dual-tab `#paste-modal`** (`📥 粘贴入库` | `🤖 生成 AI 提示词`); Settings (`⚙️ 设置与数据`) includes dual-mode **Import / Restore Backup JSON** (merge or overwrite). Every module focuses on **`📝 笔记精析` / `📚 知识库` / `📦 分级词库` / `🎯 专项训练`** plus a single **`🎓 本科笔记抽测`** button.
- **Dual-Layer Offline UK/US/AU Audio (Zero External Scripts):** Global `🇬🇧 en-GB / 🇺🇸 en-US / 🇦🇺 en-AU` switcher prioritizing OS local voices (with built-in voice diagnostics & setup guide) plus 1-click local `.mp3/.wav/.m4a` folder mount.

### 5. 🎯 Calm Focus (`🎯 今日学习`), Adaptive SLA Loops & Deflate+Base85 Compression

- **Calm Focus Dashboard (`🎯 今日学习`) & Reverse Pacing:** Clean single-primary-CTA dashboard (`Enter` to resume, collapsible capability roadmap drawer, calm non-anxiety pacing copy). Configure target exam date, weekday/weekend budgets, and four-skill band targets (`T1+T2` default, switchable up to `ALL`) with time-weighted daily quotas, 8-word micro-chunk soft caps, 28/90-day heatmap, and 7-day forecast.
- **Adaptive 6-Tier SRS & SLA High-Leverage Loops:**
  - **Refined SRS Schedule:** `L1 (0d) / L2 (1d) / L3 (4d, fuzz 3–5d; first-pass new word → L3 uses a 1/2/3d consolidation window) / L4 (7d, fuzz 6–8d) / L5 (15d, fuzz 13–17d) / L6 (30d, fuzz 27–33d)`, plus **anti-punishment soft demotion** (`L5/L6` with `streak >= 2` lapses to `L2 (1d)` on first miss instead of dropping straight to `L1`).
  - **Typo Pattern Diagnosis & Leech Tagging:** Automatically surfaces your **Top-2 spelling error patterns** (`.typo-pattern-bar`) in Listening/Writing queues and tags repeated misses (`wrong >= 2`) with **`🩹 易错词`**.
  - **Receptive → Productive Bridges:** Highlights **L/R → W/S** production transfer chips (`.sla-transfer-chip`) and feeds completed **Writing 8-word collocation chunks** straight into Sentence Translation as an interactive **ammo bar (`#write-trans-ammo-bar`)**.
  - **Full Keyboard Coverage & Partial Hot-Path Stage Updates:** Reading Paraphrase Match supports **`1–9`** (left), **`A–I`** (right), **`↑↓←→`**, and **`Enter`/`Space`**; Writing Translation supports **`Ctrl/Cmd+Enter`** (submit/save) and **`Alt+← / →`** (step); trainers use `renderTrainerStageOnly` for flicker-free partial updates.
- **Deflate-Raw + Safe Base85 Shared Unpacker (`>32 KiB`) & Fast Paginated Notes:** `scripts/build.py` pairs lossless `v3-tuple` pack compression with a shared synchronous ~2.1 KiB **RFC 1951 raw Deflate + Safe Base85** unpacker (`window.__IF_INFLATE_B85__`) across CSS (zero-FOUC), JS (including `WORD_FAMILY_CLUSTERS`), lazy-unpacked `PROMPT_SPEC`, and **`>32 KiB`** data stores (so **both** Demo `~792 KiB` and Personal `~1.73 MiB` enjoy Deflate+SafeZ85, mirrored on browser export via native `CompressionStream('deflate-raw')`). On-disk `data/*.json` stays plain readable JSON, and notes use **20-note incremental pagination**, **lazy compact expansion**, `WeakMap` search indexing, and batch IDB audio lookup (`speakingAudioDb.getAllTopicKeys()`).

### 6. 📦 Tiered Vocab Packs (`T1–T4`), Micro Trainers & Multi-Model Dedup Importer

Every module lazily renders only 1 active Part (`25–40` items) with mastery quick-filters, word-family strips, custom word deletion tombstones (`deletedCustomWords` + orphan SRS cleanup), and one-click **`🎯 用本组开启专项训练 →`**:

| Band Tier | Role | Chunk Size | Training Strategy |
| :--- | :--- | :--- | :--- |
| **🟢 T1** | **Band 7.0 Core Foundation** (`冲 7.0 必稳基本盘`) | 25 items / Part | High-frequency Listening spellings & core exam words — lock in zero-error accuracy first |
| **🔵 T2** | **Band 7.5 Score Boosters** (`冲 7.5 核心提分词`) | 25 items / Part | High-leverage Writing/Speaking upgrades & Reading paraphrases |
| **🟡 T3** | **Band 8.0+ Precision Expressions** (`冲 8.0+ 高阶精准词`) | 25 items / Part | Nuanced academic verbs, formal connectors & natural Band 8.0+ chunks |
| **⚪ T4** | **Reading Skim & Recognition** (`阅读拓展混眼熟`) | 40 items / Part | Fast context recognition only — **never waste time rote-spelling these** |

- **Built-In 「🤖 AI 提示词工坊」 (7 Single-Source Prompts) & Tolerant Dedup Importer:** Driven by [`prompts/prompts_spec.json`](./prompts/prompts_spec.json), accepts JSON (with auto-repair & extensible AI fields drawer), Markdown tables, CSV/TSV wordlists, and Writing/Speaking examiner feedback (`verbatimTranscript` included) with character-bigram + token similarity dedup preview and explicit second confirmation.

### Four Calm Paper Themes + WCAG-AA Dark Mode

<p align="center">
  <img src="./assets/themes-preview.svg" alt="Botanical, Oxford, Minimal, CD-IELTS, and Night Forest Dark Themes" width="100%" />
</p>

Try live theme previews: [🌿 Botanical (Default)](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ Oxford Serif](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ Minimal Studio](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🖥️ CD-IELTS Official](https://reinaxue.github.io/IELTS-Folio/?style=cdielts) · [🌙 WCAG-AA Dark Mode](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🚀 Zero-Coding Quick Start Flowchart

<p align="center">
  <img src="./assets/quickstart-flow-en.png" alt="IELTS Folio Zero-Coding Horizontal Quick Start Flowchart" width="100%" />
</p>

### Path 1 · Zero Code, Zero Install (10 Seconds — Recommended for Beginners)

No Python, no terminal, no Git — just a web browser:

1. Open the [**Live Interactive Demo**](https://reinaxue.github.io/IELTS-Folio/) and explore the 4 modules & CD-IELTS Exam Mode;
2. Click **`下载空白个人离线本`** in the top Demo banner or left sidebar to download a clean `ielts-folio-personal.html` stamped with its own unique `notebookId`;
3. Move that file to your Desktop and **double-click it anytime** — works 100% offline;
4. **Daily AI loop:** Open **`+ 录入 ▾`** in the top bar (or [`prompts/`](./prompts/)) → switch to the **`🤖 生成 AI 提示词`** tab and paste the prompt + your exercise into **ChatGPT / Gemini / Claude / DeepSeek** → switch back to **`📥 粘贴入库`** to import the reply (JSON, Markdown table, CSV/TSV, or examiner feedback) through the similarity-checked importer → click **`保存离线本`** (the **`待固化`** badge lights up whenever local edits are pending) to overwrite your Desktop file.

---

### Path 2 · Local Computer Setup (Double-Click Launcher + Optional LAN/PWA Sync)

1. Click the green **`<> Code`** button above → **`Download ZIP`**, and unzip it to your Desktop;
2. Install **Python 3** once from [python.org/downloads](https://www.python.org/downloads/) *(Windows users: check **`Add python.exe to PATH`** at the bottom of the installer)*;
3. Open the unzipped folder:
   - **Pure offline file mode:** double-click [`start-windows.bat`](./start-windows.bat) *(macOS: [`start-mac.command`](./start-mac.command))* to initialize, build, and open your private notebook;
   - **Local real-time sync / PC ↔ iPhone/iPad HTTPS + PWA mode:** double-click [`start_ielts_exam.bat`](./start_ielts_exam.bat) *(macOS/Linux: `./start_ielts_exam.sh`)* and pick `[1]` Local Safe, `[2]` LAN HTTP, or `[3]` LAN HTTPS + PWA.

---

### Path 3 · Developers & AI Coding Agents (Full Automation)

Works with **Antigravity, Claude Code, Cursor, Codex** (Python 3 stdlib only — zero `pip` or `npm` packages):

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# 1) Initialize gitignored data/personal/ safely and build your offline notebook
python scripts/build.py --profile personal --init

# 2) (Optional) Build the 49,484-entry offline sharded dictionary into dist/personal/dict/
python scripts/build_dict_shards.py

# 3) (Optional) Start local / LAN HTTPS + PWA real-time sync & exam server
python scripts/start_exam_server.py --lan --https

# 4) (Optional) Import exported BuBeiDanCi PDF or two-column CSV/TSV wordlists into personal packs & rebuild
python scripts/import_vocab.py --pdf <exported-vocab.pdf> --profile personal --build

# 5) (Optional) Sync browser-exported JSON/HTML progress back into data/personal/ & rebuild
python scripts/sync_state.py --from ielts-folio-backup.json --profile personal --build
```

Open `IELTS-Folio` in your coding agent — it automatically follows [`AGENTS.md`](./AGENTS.md) and [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md). Send any Writing essay, Reading screenshot, Speaking cue card, or Listening exercise in chat to auto-grade, dedup-append via `add_note.py`, validate, and rebuild `dist/personal/ielts-notes.html`.

<details>
<summary><strong>👀 Browse All 7 AI Prompts, Import Contract & Sample JSON</strong></summary>

All 7 prompts and the embedded HTML Prompt Studio are generated from one single source of truth ([`prompts/prompts_spec.json`](./prompts/prompts_spec.json); see full contract in [`prompts/IMPORT-CONTRACT.md`](./prompts/IMPORT-CONTRACT.md)):

- ✍️ Writing Examiner (sentence & full Task 1/2 TR/CC/LR/GRA): [`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
- 📖 Reading Anatomy (full-paragraph `subQuestions` / `①②③④` / High-Freq Vocab): [`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
- 🎧 Listening Gap-Fill & MCQ Traps (`[1][2]` blanks + `mcqItems`): [`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
- 🗣️ Speaking Coach & Pure-Audio Examiner Feedback (`verbatimTranscript`): [`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
- 📦 Tiered Vocab Pack & Knowledge Table Builder (`T1–T4` / `KB`): [`prompts/vocab-pack-builder.md`](./prompts/vocab-pack-builder.md)
- 💡 Tips & Notes Extractor (pin-ready tips stream & structured KB notes): [`prompts/tips-notes-extractor.md`](./prompts/tips-notes-extractor.md)
- 🔄 Arbitrary Study Doc → IELTS Folio Converter: [`prompts/doc-to-folio-converter.md`](./prompts/doc-to-folio-converter.md)

```json
{
  "module": "writing",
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
> *Note: Mechanical fields such as `id` and `date` are auto-filled conflict-free by both the browser importer and `scripts/add_note.py`.*

</details>

---

## 🛠️ Reference & Architecture

<details>
<summary><strong>📌 Demo vs. Personal Dual-Profile Isolation</strong></summary>

| Dimension | `demo` Profile (Public) | `personal` Profile (Private) |
| :--- | :--- | :--- |
| **Source Directory** | `data/demo/` (tracked in Git; sanitized showcase + tiny sample packs only) | `data/personal/` (**gitignored**, local private notes, state & imported vocab packs only) |
| **Default HTML Output** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **`localStorage` Namespace** | `ielts_folio_state_v2_demo` (scoped per `notebookId` when present) | `ielts_folio_state_v2_personal_<notebookId>` (with safe `v1` fallback) |
| **Write CLI Defaults** | Explicit `--profile demo` (`sync_state.py` also requires `--allow-demo`) | **Private default** (`--profile personal`, strictly gitignored) |

</details>

<details>
<summary><strong>💻 Python 3 Stdlib CLI Reference</strong></summary>

| Command | What It Does | Common Flags |
| :--- | :--- | :--- |
| `python scripts/validate.py` | Validates JSON against `schema/ielts-folio.schema.json` (Note/KB/Pack ID regexes, Reading `paragraphSentences`/`subQuestions`/`anchors`/`refs`, Listening `___` vs `blanks` & `mcqItems`, `meta` state, compact tuple SRS & `examinerFeedback.verbatimTranscript`). | `--profile demo\|personal`, `--all` |
| `python scripts/build.py` | Validates, concatenates `src/styles/*.css` + `src/js/00-*.js`..`10-*.js`, injects `{{PROMPT_SPEC_JSON}}`, compresses HTML `packs` (`v3-tuple`) + packs CSS/JS/prompt spec and `>32 KiB` data stores (both Demo & Personal) with **raw Deflate + Safe Base85** shared sync unpacker (keeping disk `data/*.json` readable), enforces **0 external URLs**, and writes standalone UTF-8 HTML. | `--profile demo\|personal`, `--init`, `--out <path>`, `--sync-prompts`, `--no-minify` |
| `python scripts/build_dict_shards.py` | Pure-stdlib builder producing **49,484-entry** zero-CORS JSONP offline dictionary shards (`manifest.js`, `a.js–z.js`, `cn.js`, `phrases.js` — 29 files) for `Alt+D`, text selection, and inline `📖` lookup. | `--source <ecdict.csv>`, `--out <dir>`, `--merge-phrases <json>` |
| `python scripts/start_exam_server.py` | Local & LAN HTTP/HTTPS exam, PWA, and real-time sync server: `127.0.0.1` default, `--lan --https` zero-app Root CA + dynamic SAN + `.local` mDNS + SVG QR + Cookie/token auth + CSRF/rate-limit, PWA `/sw.js` & `/icon-180.png` (29 dict shards + paper text pre-cache), delta `/api/sync`, and 409 anti-overwrite `/api/rebuild`. | `--lan`, `--https`, `--port 8765`, `--pair-code <code4..16>`, `--profile personal\|demo`, `--no-browser` |
| `python scripts/add_note.py` | Parses note/KB/pack JSON (from `--file` or stdin, stripping fences), auto-assigns IDs, runs **character-bigram + token similarity dedup guard** (`>= 0.55` or exact pack word match, blocking duplicates by default), validates transactionally, saves, and optionally rebuilds. | `--profile demo\|personal`, `--file <path>`, `--module`, `--threshold`, `--skip-duplicates`, `--merge`, `--force`, `--dry-run`, `--build` |
| `python scripts/sync_state.py` | Losslessly merges browser JSON/HTML or `/api/sync` delta/full state (compact tuple SRS, `dailyLog`, `noteMemory` incl. `verbatimTranscript`, `kbMemory`, `studyPlan`, `mockHistory`, `uiMemory`, notes, custom words & orphan SRS cleanup) back into `data/personal/`; refuses `demo` unless `--allow-demo`. | `--from <backup.json\|exported.html>`, `--profile personal`, `--meta-only`, `--dry-run`, `--build`, `--allow-demo` |
| `python scripts/import_vocab.py` | Pure-stdlib importer for exported BuBeiDanCi PDFs or two-column `word,meaning` CSV/TSV files: classifies `T1–T4` tiers, routes across 4 modules into bite-sized Parts, preserves existing `notes`, `knowledge`, and `PK-*-CUSTOM` packs, validates, and optionally rebuilds. | `--pdf <path>` (repeatable), `--csv <path>`, `--tsv <path>`, `--profile personal`, `--mode merge\|replace`, `--dry-run`, `--build` |

```bash
# Dedup-append AI JSON from a file and rebuild your personal offline HTML
python scripts/add_note.py --profile personal --file incoming.json --build

# Start LAN HTTPS + PWA real-time sync server for PC <-> iPhone/iPad
python scripts/start_exam_server.py --lan --https

# Build 49,484-entry offline dictionary shards into dist/personal/dict/
python scripts/build_dict_shards.py

# Merge browser-exported state back into data/personal/ and rebuild (preview with --dry-run)
python scripts/sync_state.py --from ielts-folio-backup.json --profile personal --build

# Import exported PDF or CSV/TSV vocabulary packs into gitignored data/personal/ and rebuild
python scripts/import_vocab.py --pdf <exported-vocab.pdf> --profile personal --build
python scripts/import_vocab.py --csv my_vocab.csv --profile personal --build

# Sync all 7 prompts/*.md + IMPORT-CONTRACT.md from prompts/prompts_spec.json
python scripts/build.py --sync-prompts

# Validate every profile and run regression checks
python scripts/validate.py --all
python tests/run_checks.py
node tests/test_core.mjs
```

</details>

<details>
<summary><strong>📂 Project Structure</strong></summary>

```text
IELTS-Folio/
├── assets/                          # Botanical hero banner, UI showcase, theme & quickstart visuals
├── docs/
│   └── PAPER_PACK_FORMAT.md         # Authentic CD-IELTS paper pack JSONP format guide
├── start-windows.bat                # Windows 1-click offline HTML initializer & launcher
├── start-mac.command                # macOS 1-click offline HTML initializer & launcher
├── start_ielts_exam.bat             # Windows launcher for Local / LAN HTTP / LAN HTTPS + PWA sync server
├── start_ielts_exam.sh              # macOS/Linux launcher for Local / LAN HTTP / LAN HTTPS + PWA sync server
├── src/
│   ├── template.html                # Single-file HTML shell (#ielts-data-store + #ielts-prompt-spec + PWA meta)
│   ├── styles/
│   │   ├── themes.css               # 4 calm themes (Botanical / Oxford / Minimal / CD-IELTS) + WCAG-AA Dark modes
│   │   ├── app.css                  # Core layout, 3-state sidebar, 4 lean tabs & print CSS
│   │   ├── v3-exam.css              # Shared trainer/note-exam styling & navigator helpers
│   │   ├── v4-ergonomics.css        # Command Palette, offline dict, word families, SLA typo/transfer/ammo bars & Speaking UI
│   │   └── v5-cdielts.css           # Unified 1:1 Official CD-IELTS (Inspera) Exam Engine & report styles
│   └── js/                          # Modular zero-dep vanilla JS (concatenated into one IIFE by build.py)
│       ├── 00-constants.js          # Constants, 6-tier SRS schedule (L2 1d), starter packs & lazy PROMPT_SPEC loader
│       ├── 00-word-families.js      # Offline English word-family clusters, UK/US variants & morphology strip engine
│       ├── 01-state-memory.js       # v3-tuple/SRS codecs (first-pass L3 1/2/3d, L5/L6→L2, typo/leech), LAN/PWA sync & IDB audio
│       ├── 02-pacing-engine.js      # Exam-date reverse pacing, workload waves & offline dict meaning backfill
│       ├── 03-utils-shell.js        # 3-state sidebar, +录入 dropdown, 4-tab nav, UK/US/AU audio & CD-IELTS router
│       ├── 04-focus-pacing-ui.js    # Calm Focus (🎯 今日学习) dashboard, collapsible roadmap, 28/90-day heatmap & forecast
│       ├── 05-exam-shell.js         # Shared Speaking pure-audio .wav recorder/cards & unified CD-IELTS bridge shims
│       ├── 06-packs.js              # Lazy T1–T4 Packs Explorer, mastery filters & custom word tombstones
│       ├── 07-trainers.js           # 4-skill micro trainers, SLA typo/transfer/ammo loops, partial stage renderer & hotkeys
│       ├── 08-notes-kb-history.js   # Paginated lazy notes, WeakMap search, batch IDB audio hydration & KB editor
│       ├── 09-command-palette.js    # Ctrl+K Command Palette & 49,484-entry offline sharded dictionary (Alt+D / 📖)
│       ├── 09-importer-prompts-init.js # Dual-tab #paste-modal (dedup importer + Prompt Studio), selection lookup & bootstrap
│       └── 10-cdielts-exam.js       # Single unified 1:1 CD-IELTS engine (papers + noteToCdSectionAdapter personal exams)
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12, incl. mockHistory & verbatimTranscript)
├── scripts/                         # Pure Python 3 stdlib only (zero pip deps, NO gen_audio.py)
│   ├── validate.py                  # Schema & cross-reference validator
│   ├── build.py                     # Zero-URL HTML compiler (v3-tuple + raw Deflate/Safe Base85 + --sync-prompts)
│   ├── build_dict_shards.py         # 49,484-entry zero-CORS offline JSONP dictionary shard builder
│   ├── start_exam_server.py         # Local/LAN HTTPS + mDNS + PWA + real-time delta sync & exam server
│   ├── add_note.py                  # Transactional dedup-guarded JSON appender & auto-ID CLI
│   ├── sync_state.py                # Fast cached/delta/full state merger & orphan SRS cleaner
│   └── import_vocab.py              # Zero-dependency PDF / CSV / TSV tiered vocab pack importer
├── prompts/                         # Single-source 7 customized AI prompts & import contract
│   ├── prompts_spec.json            # Single source of truth (generates prompts/*.md & HTML Prompt Studio)
│   ├── IMPORT-CONTRACT.md           # Cross-LLM import schema, auto-fill & dedup contract
│   ├── writing-examiner.md          # Writing Examiner (single-sentence & Task 1/2)
│   ├── reading-anatomy.md           # Reading Anatomy (full-paragraph & ①②③④ + High-Freq Vocab)
│   ├── listening-dictation.md       # Listening Gap-Fill & MCQ Traps
│   ├── speaking-coach.md            # Speaking Coach & Pure-Audio Examiner Feedback Import
│   ├── vocab-pack-builder.md        # T1–T4 Vocab Packs & KB Table Generator
│   ├── tips-notes-extractor.md      # Tips Stream & Structured Knowledge Note Extractor
│   └── doc-to-folio-converter.md    # Arbitrary Study Doc → IELTS Folio Converter
├── tests/
│   ├── run_checks.py                # Pure-stdlib Python regression & hygiene suite
│   └── test_core.mjs                # Node VM core engine & UI regression test suite
├── data/
│   ├── demo/                        # Public 4-module showcase + tiny sample packs (committed)
│   └── personal/                    # Your private IELTS notes, state, certs (.certs/) & vocab (gitignored)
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
