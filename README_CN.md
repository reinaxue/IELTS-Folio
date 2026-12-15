<p align="center">
  <img src="./assets/hero-banner.svg" alt="IELTS Folio — 雅思四科离线精进笔记本" width="100%" />
</p>

<p align="center">
  <strong>别再天天盯着自己的红字错句背书了。把 Band 8.0+ 放在第一眼，把错题折叠起来——装进一个零依赖的离线 HTML 文件里。</strong>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><strong>🌐 在线交互 Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="./README.md"><strong>📖 English Docs</strong></a>
  &nbsp;·&nbsp;
  <a href="#-三种使用方法总有一款适合你"><strong>⚡ 使用方法</strong></a>
  &nbsp;·&nbsp;
  <a href="./prompts/"><strong>🤖 考官提示词</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/reinaxue/IELTS-Folio/issues"><strong>💡 提建议</strong></a>
</p>

<p align="center">
  <a href="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml"><img src="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy Demo" /></a>
  <a href="https://github.com/reinaxue/IELTS-Folio/stargazers"><img src="https://img.shields.io/github/stars/reinaxue/IELTS-Folio?style=flat&color=3d6b52" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/dependencies-zero-3d6b52" alt="零外部依赖" />
  <img src="https://img.shields.io/badge/output-single--file%20offline%20HTML-265446" alt="单文件离线 HTML" />
  <img src="https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073" alt="Python 3 标准库" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8a6432" alt="MIT License" /></a>
</p>

---

## ✨ 为什么做 IELTS Folio？

备考雅思时最容易踩的几个坑：错题本满屏红叉让你反倒背熟了自己的中式错句；AI 批改完的聊天记录 10 分钟后就淹没在历史消息里；遇到 40 词的剑雅阅读长难句，看半天也不知道句末的 `which` 到底指代谁。

| 传统雅思错题本 😩 | IELTS Folio 🌿 |
| :--- | :--- |
| 每次复习第一眼全是自己的错句红字，大脑一不小心记牢了 `the plenty of` 和 `be lack of`。 | **Band 8.0+ 正规高分范式置顶**；你的原始作答、考官逐项诊断与保底修正默认折叠收纳，不抢戏、不干扰高分语感。 |
| 40 词剑雅阅读长难句密密麻麻，修饰嵌套根本分不清谁修饰谁。 | **一键「只看主干」**把 38 词瞬间缩成 10 词；悬停/点击 **`①②③④`**，一眼看清 `which` 如何跨过 `the United States` 指代前面的 `the skies`。 |
| 单词表把生僻义和常用义混成一锅粥，背完核心词义还是模糊。 | **阅读词汇表强制「高频核心义 + 使用场景」前置绿框高亮**，拓展义与熟词僻义放在右侧，先稳住拿分基本盘。 |
| 笔记锁在臃肿的云端 App 里，去图书馆、坐飞机断网就打不开。 | **纯单文件离线 `.html`（0 条外部链接）**，双击即开；网页里新增笔记后可一键重新导出完整离线 HTML。 |
| ChatGPT / Gemini 聊完批改就散落在几十个窗口里，考前根本没法系统复盘。 | **双轨 AI 协同**：网页聊天复制 JSON 一键粘贴入库，或交给本地 Coding Agent 自动批改、校验并重新打包。 |

---

## 🖼️ 界面预览

<p align="center">
  <img src="./assets/ui-showcase.svg" alt="IELTS Folio 写作与阅读界面预览" width="100%" />
</p>

> **点击下方链接，直接跳转到在线 Demo 的对应互动模块体验：**
> [✍️ 写作（Band 8.0+ 置顶）](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 阅读（①②③④ 修饰指代联动）](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🗣️ 口语（Part 2/3 语料卡）](https://reinaxue.github.io/IELTS-Folio/?tab=speaking) · [🎧 听写（`___` 交互填空）](https://reinaxue.github.io/IELTS-Folio/?tab=listening)

### 听说读写四科原生交互

- **✍️ 写作 Writing**：第一眼直达 **Band 8.0–8.5 学术书面范式**（严格语域隔离，写作绝不混杂口语）；高分搭配条、默认折叠的考官纠错抽屉、正向强化/弱化避坑的语法辨析表。
- **📖 阅读 Reading**：7 色句法角色解剖 + **「一键隐去修饰，只看主干」** + 悬停/点击 **`①②③④` 谁修饰谁/谁指代谁联动高亮** + T/F/NG 因果铁律 + **高频核心义前置阅读词汇表**。
- **🗣️ 口语 Speaking**：Part 1 / Part 2 题卡要点 / Part 3 深度思辨范式、现代地道词块卡片、可张口跟练的连读/失爆/弱读/重音提示。
- **🎧 听力 Listening**：内嵌 **`___` 交互式精听挖空**，输入听到的词按回车即时判分（忽略大小写），展开连读辨音技巧与双写/转折干扰陷阱。
- **🎯 主动回忆自测**：顶部一键开启 **「自测模式」** 隐藏答案与彩色拆解；自带掌握打卡（已掌握 / 待复习）、全文实时搜索、标签筛选与打印/导出 PDF。

### 三套护眼纸感主题 + 深林暗色模式

<p align="center">
  <img src="./assets/themes-preview.svg" alt="森系护眼、牛津书房、极简现代与深林暗色主题预览" width="100%" />
</p>

直达各主题在线体验：[🌿 森系护眼（默认）](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ 牛津书房（衬线外刊）](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ 极简现代（无框流式）](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🌙 深林暗色模式](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🔄 AI 批改 + 离线沉淀完整闭环

```mermaid
flowchart LR
    A["你的雅思练习<br/>(翻译句 / 阅读长难句 / 口语题 / 听写)"] --> B1["轨道 1：网页版 AI<br/>(ChatGPT · Gemini · Claude)"]
    A --> B2["轨道 2：本地 AI Agent<br/>(Antigravity · Claude Code · Cursor)"]
    P["prompts/*.md<br/>雅思考官提示词"] -.-> B1
    S["AGENTS.md + SKILL.md<br/>自动批改与入库规范"] -.-> B2
    B1 -->|"复制 JSON → 点「+ 粘贴 AI JSON 入库」"| C["IELTS Folio 离线笔记本"]
    B2 -->|"add_note.py → validate.py → build.py"| D["data/personal/*.json<br/>(.gitignore 私有隔离)"]
    D --> C
    C -->|"一键导出"| E["纯单文件离线 HTML<br/>(0 外部链接 · 断网可用)"]
```

---

## 🚀 三种使用方法（总有一款适合你）

### 方式一：10 秒零安装直接体验（新手推荐）

1. 点开 [**在线交互 Demo**](https://reinaxue.github.io/IELTS-Folio/)（或本地构建后双击 `dist/demo/index.html`）。
2. 切到 **阅读 Reading** → 把鼠标移到或点击 **`① ② ③ ④`**，感受被修饰词（绿框）与修饰语（赭色框）同步亮起，再试试右上角 **「一键隐去修饰，只看主干」**。
3. 切到 **听力 Listening** → 直接往 `___` 空格里填词按 **回车**，体验即时拼写核对。
4. 点顶部 **「自测模式」**，隐藏高分答案做主动回忆背诵。

---

### 方式二：搭配 ChatGPT / Gemini / Claude 网页版（零命令行！）

完全不需要懂代码，4 步就能养出自己的高分离线笔记本：

1. **复制对应模块的考官提示词**（位于 [`prompts/`](./prompts/)）：
   - 写作精批 → [`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
   - 阅读解剖与高频词汇 → [`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
   - 口语语料教练 → [`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
   - 听力听写挖空 → [`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
2. **贴上你的题目和作答**，发给任意网页版 AI，拿到它输出的标准 JSON。
3. **一键写入笔记**：打开你的离线 HTML 页面，点击左侧 **「+ 粘贴 AI JSON 入库」**，直接把 AI 的回复贴进去（会自动剥离 ` ```json ` 围栏）并点击 **「校验并写入笔记本」**。
4. **永久固化保存**：随时点击左侧 **「导出最新离线 HTML」**，把你在浏览器里新增的所有笔记和掌握打卡状态重新打包成一个新版单文件 `.html`，存到网盘、iPad 或 U 盘随身复习。

<details>
<summary><strong>👀 点此查看 AI 输出的标准 JSON 示例</strong></summary>

```json
{
  "id": "W-009",
  "module": "writing",
  "date": "2026-12-15",
  "source": "写作课课后练习 · 政府与环保",
  "title": "减少私家车以缓解空气污染",
  "band": "原句 Band 5.5–6.0",
  "prompt": "通过减少使用私家车，政府希望可以在一定程度上缓解空气污染。",
  "attempt": "By decreasing the use of private cars, to some extent, the government considers that it can reduce air pollution.",
  "verdict": "considers 错译了“希望”，且 to some extent 位置错乱。",
  "diagnosis": [
    { "type": "vocab", "label": "核心动词误译", "text": "`consider` 是认为/考虑，“希望”应改为 **`hopes`** / **`aims`**。" }
  ],
  "baseline": "By reducing the use of private cars, the government hopes to reduce air pollution to some extent.",
  "writingVersions": [
    {
      "tag": "版本 A · Band 8.0（推荐）",
      "text": "By curbing the use of private vehicles, the government hopes to alleviate air pollution to some extent.",
      "note": "`curbing` + `hopes to alleviate` 简洁凝练，`to some extent` 置末精准修饰缓解程度。"
    }
  ],
  "tags": ["环境交通", "固定搭配"]
}
```

</details>

---

### 方式三：本地仓库 + AI Coding Agent 全自动闭环（重度效率党）

仅需 **Python 3.9+**（纯标准库，**无需 `pip install`**，**无需 `npm install`**）。

#### 第 1 步：克隆仓库并构建公开 Demo

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# 校验 Demo 数据是否符合 Schema
python scripts/validate.py --profile demo

# 打包单文件离线 HTML -> dist/demo/index.html
python scripts/build.py --profile demo
```

#### 第 2 步：初始化你的个人私有笔记库（自动 `.gitignore`，永不误传！）

**Windows PowerShell：**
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
# 生成个人离线笔记 -> dist/personal/ielts-notes.html
```

**macOS / Linux：**
```bash
mkdir -p data/personal
python3 -c 'import json; d=json.load(open("data/demo/meta.json",encoding="utf-8")); d["profile"]="personal"; d["masteredIds"]=[]; json.dump(d,open("data/personal/meta.json","w",encoding="utf-8"),ensure_ascii=False,indent=2)'
for m in writing speaking listening reading; do
  printf '{"notes": [], "knowledge": []}\n' > "data/personal/${m}.json"
done
python3 scripts/build.py --profile personal
# 生成个人离线笔记 -> dist/personal/ielts-notes.html
```

#### 第 3 步：在 Agent 中一句话自动批改、入库并重打包

在 **Antigravity、Claude Code、Cursor 或 Codex** 中打开 `IELTS-Folio` 目录，助手会自动遵循 [`AGENTS.md`](./AGENTS.md) 与 [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md)。以后你只需要把写作翻译、阅读长难句截图、口语题或听写错词发给助手，它就会自动完成：

1. 按严格雅思考官标准给出诊断与 Band 8.0+ 范式；
2. 自动调用 `scripts/add_note.py` 写入你的 `data/personal/`；
3. 自动运行 `scripts/validate.py` 校验并重新编译 `dist/personal/ielts-notes.html`。

---

## 🛠️ 进阶参考（点击展开）

<details>
<summary><strong>📌 Demo 与 Personal 双档案隐私隔离说明</strong></summary>

| 维度 | `demo` 公开演示档案 | `personal` 个人私有档案 |
| :--- | :--- | :--- |
| **数据源目录** | `data/demo/`（受 Git 管理，用于开源展示） | `data/personal/`（已 `.gitignore`，仅存本地） |
| **默认输出路径** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **浏览器本地存储键** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **`add_note.py` 默认目标** | 需显式传 `--profile demo` | **默认目标**（`--profile personal`） |

</details>

<details>
<summary><strong>💻 Python 3 命令行（CLI）速查手册</strong></summary>

| 命令 | 功能说明 | 常用参数 |
| :--- | :--- | :--- |
| `python scripts/validate.py` | 校验数据与 `schema/ielts-folio.schema.json` 一致性（ID 正则、阅读 `anchors`/`refs` 引用完整性、听力 `___` 空格数与 `blanks` 长度匹配、表格列数）。 | `--profile demo\|personal`、`--all` |
| `python scripts/build.py` | 先校验，再合并 `src/` 与四科 JSON，安全转义 `</script>`，强制检查 **0 外部链接**，生成单文件离线 HTML。 | `--profile demo\|personal`、`--out <路径>` |
| `python scripts/add_note.py` | 解析单条对象、数组或 `{notes, knowledge}`（自动去除代码围栏）、缺失或重复 ID 自动递增、事务性校验落盘并可选重打包。 | `--profile demo\|personal`、`--file <路径>`（省略读 stdin）、`--build`、`--out <路径>` |

```bash
# 从 JSON 文件追加到个人笔记并立刻重新构建离线 HTML
python scripts/add_note.py --profile personal --file incoming.json --build

# 一次性校验所有档案
python scripts/validate.py --all
```

</details>

<details>
<summary><strong>📂 项目目录结构</strong></summary>

```text
IELTS-Folio/
├── assets/                          # 定制 SVG 视觉头图、双屏预览与主题对比图
├── src/
│   ├── template.html                # 单文件离线 HTML 模板壳
│   ├── styles/
│   │   ├── themes.css               # 森系护眼 / 牛津书房 / 极简现代 + 深色模式
│   │   └── app.css                  # 四科交互组件、①②③④ 解剖与打印样式
│   └── js/
│       └── app.js                   # 零依赖原生 JS 交互引擎
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12)
├── scripts/
│   ├── validate.py                  # Schema 与跨字段一致性校验器
│   ├── build.py                     # 零外链单文件离线 HTML 构建器
│   └── add_note.py                  # 事务性 JSON 入库与自动编号脚本
├── data/
│   ├── demo/                        # 公开四科精选演示数据（受 Git 追踪）
│   └── personal/                    # 你的个人私有笔记（已 gitignore）
├── prompts/                         # 适配 ChatGPT / Gemini / Claude 的四科考官提示词
├── skills/ielts-folio/SKILL.md      # 可复用 AI Coding Agent 技能文件
├── .github/workflows/deploy-pages.yml # 自动校验并部署 Demo 到 GitHub Pages
├── AGENTS.md                        # AI 编程助手协作与工程规范
├── README.md                        # 英文主文档
├── README_CN.md                     # 中文完整文档（本文件）
└── LICENSE                          # MIT 开源协议
```

</details>

<details>
<summary><strong>🌐 开启 GitHub Pages 在线 Demo（1 分钟完成）</strong></summary>

仓库已内置 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)，每次推送至 `master` 或 `main` 分支时自动校验并构建发布：

1. 进入仓库 **Settings → Pages**；
2. 在 **Build and deployment → Source** 中选择 **GitHub Actions**；
3. 推送一次提交（或到 **Actions → Validate & Deploy IELTS Folio Demo** 点 **Run workflow**）；
4. 稍等约 30 秒，即可访问在线互动演示：**`https://reinaxue.github.io/IELTS-Folio/`**！

</details>

---

## 🤝 参与贡献与开源协议

欢迎提交 PR 贡献新的护眼纸感主题、更精细的雅思提示词或交互优化！如果 **IELTS Folio** 帮你在备考路上更接近 Band 8.0+，欢迎给 [**reinaxue/IELTS-Folio**](https://github.com/reinaxue/IELTS-Folio) 点一颗 ⭐ 支持！

本项目基于 [MIT License](./LICENSE) 开源。
