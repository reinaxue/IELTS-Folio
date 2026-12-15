# IELTS Folio · 雅思四科离线精进笔记本

**专为雅思考生打造的 AI 协同、零依赖、单文件离线四科复习笔记本（写作 · 阅读 · 口语 · 听力）。**

[English](./README.md) | 简体中文

![零外部依赖](https://img.shields.io/badge/dependencies-zero-3d6b52) ![单文件离线 HTML](https://img.shields.io/badge/output-single--file%20offline%20HTML-265446) ![Python 3 标准库](https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073) ![MIT License](https://img.shields.io/badge/license-MIT-8a6432)

---

## 核心设计理念

传统错题本常把错误红字放得比高分范例更醒目，或者把个人笔记锁死在联网云端工具里。**IELTS Folio** 从真实备考习惯出发，坚持六项克制而实用的设计原则：

1. **Band 8.0+ 高分范式置顶，错题复盘默认折叠**
   - 写作与口语卡片第一时间呈现 **Band 8.0–8.5 高分地道范式**，让每次翻阅都优先强化正确语感。
   - 你的原始作答、考官逐项诊断（`grammar` / `vocab` / `register` / `good`）与保底修正版统一收纳在可折叠抽屉中（顶部提供「展开全部纠错」一键开关），复盘不抢戏、不错记。
   - **严格语域隔离**：写作模块 100% 保持正式学术书面语，**绝不将口语习语或非正式缩略混入写作**。
2. **阅读长难句彩色解剖与 `①②③④` 交互联动**
   - 原文长难句按 7 类句法角色着色（主语/原因、谓语/因果、宾语/结果、定语修饰、目的状语、题干冲突点），支持 **「一键隐去修饰，只看主干」**，3 秒训练考场抓主干直觉。
   - 显式列出「谁修饰谁 · 谁指代谁」关系清单：**悬停或点击任意 `①②③④` 关系，上方原文同步框选目标名词（绿色框）与修饰语/指代词（赭色框）**，配合 T/F/NG 逻辑链与考场避坑步骤。
3. **阅读词汇表「高频核心义与用法优先」**
   - 阅读核心词汇归纳表强制将每个词**最高频、最核心的释义与基本用法放在第一重点列（绿色高光）**，再补充本文语境引申义或熟词僻义，避免被冷门义项带偏基础词义记忆。
4. **听说读写四科原生交互体验**
   - **写作 Writing**：Band 8.0+ 学术范式、高频搭配拓展条、默认折叠的考官纠错抽屉、近义词辨析表与主被动法则。
   - **阅读 Reading**：长难句彩色解剖 + `①②③④` 修饰指代联动 + 同义替换表 + T/F/NG 判题法则 + 高频优先阅读词汇表。
   - **口语 Speaking**：Part 1 / Part 2 题卡要点 / Part 3 深度思辨范式、地道现代词块卡片、可张口跟练的连读/失爆/弱读/语调提示。
   - **听力 Listening**：内嵌 `___` 交互式精听填空，支持输入后按回车或点 **「核对拼写」** 即时判分（忽略大小写），展开连读辨音与转折干扰/双写拼写陷阱。
   - **全局复习工具**：内置 **「自测模式」**（隐藏高分答案与彩色解剖，仅保留题干或原文摘录用于主动回忆）、掌握进度打卡（已掌握 / 待复习）、全文实时搜索与标签筛选。
5. **三套护眼纸感主题 + 深色模式 + 打印 PDF**
   - 侧边栏一键切换 **森系护眼（Botanical）**、**牛津书房（Oxford · 外刊衬线风）**、**极简现代（Minimal · 无框流式）** 三套低饱和纸感主题，均内置精调浅色/深色双模式，并支持直接打印导出 PDF。
6. **100% 零依赖单文件离线 HTML**
   - 构建脚本仅使用 **Python 3 标准库**（零第三方 `pip` 依赖、零 Node/npm 构建链、零外部字体与 CDN）。
   - 构建器自动校验输出文件包含 **0 条 `http://` / `https://` 外部链接**。双击本地 HTML 即可在电脑、平板、飞机或自习室离线复习，并可随时点 **「导出最新离线 HTML」** 将网页端新增笔记与掌握状态固化回单文件。

---

## 快速开始

仅需安装 **Python 3.9+**（无需 `pip install` 任何包）。

### 1. 构建并体验公开 Demo

```bash
git clone <your-repo-url>
cd ielts-folio

# 校验 Demo 数据是否严格符合 Schema
python scripts/validate.py --profile demo

# 编译单文件离线 HTML -> dist/demo/index.html
python scripts/build.py --profile demo
```

直接在浏览器打开生成的 `dist/demo/index.html` 即可体验完整四科示例。

### 2. 初始化你的个人私有笔记本

`data/personal/` 与 `dist/` 已写入 `.gitignore`，**永远不会被提交到公开仓库**，放心记录你的日常练习。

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
```

**macOS / Linux：**

```bash
mkdir -p data/personal
cp data/demo/meta.json data/personal/meta.json
# 请手动将 data/personal/meta.json 中的 "profile" 改为 "personal"，"masteredIds" 改为 []
for m in writing speaking listening reading; do
  printf '{"notes": [], "knowledge": []}\n' > "data/personal/${m}.json"
done
```

随后校验并编译你的个人离线笔记本：

```bash
python scripts/validate.py --all
python scripts/build.py --profile personal
# 生成文件 -> dist/personal/ielts-notes.html
```

---

## Demo 与 Personal 双档案隔离机制

| 维度 | `demo` 公开演示档案 | `personal` 个人私有档案 |
| --- | --- | --- |
| **数据源目录** | `data/demo/`（受 Git 追踪，用于开源展示） | `data/personal/`（已 `.gitignore`，仅存本地） |
| **默认 HTML 产物** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **浏览器本地存储隔离** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **适用场景** | 公开展示四科能力、GitHub Pages 自动部署 | 你自己的日常刷题、AI 批改沉淀与考前冲刺 |
| **`add_note.py` 默认目标** | 需显式传 `--profile demo` | **默认目标**（`--profile personal`） |

---

## 双轨 AI 协同工作流

无论你习惯用网页版大模型还是本地 Coding Agent，两条路径共享同一套标准 JSON Schema：

### 轨道一：网页 AI 对话 + 一键粘贴入库（零命令行门槛）

适用于 **ChatGPT、Gemini、Claude** 等任意网页版 AI：

1. 从 [`prompts/`](./prompts/) 复制对应科目的雅思考官提示词：
   - 写作精批：[`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
   - 阅读解剖与词汇：[`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
   - 口语教练：[`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
   - 听力精听听写：[`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
2. 在提示词末尾贴入你的题目、原句或听写错题，发给 AI 获取标准 JSON。
3. 打开你的 IELTS Folio 离线网页，点击左下角 **「+ 粘贴 AI JSON 入库」**，直接粘贴（会自动剥离 ` ```json ` 代码块标记）并写入。
4. 点击 **「导出最新离线 HTML」**（或 **「备份 JSON」**）即可把新增卡片和打卡状态永久打包进新版离线文件。

> 熟悉命令行的用户也可以将 AI 输出保存为 JSON 文件，直接执行 `python scripts/add_note.py --profile personal --file note.json --build` 写入源码并重新编译。

### 轨道二：Coding Agent Skill 自动化闭环（重度效率首选）

适用于 **Antigravity、Claude Code、Cursor、Codex** 等本地 AI 编程助手：

1. 在你的 Agent 工作区打开本仓库，助手会自动遵循 [`AGENTS.md`](./AGENTS.md) 与可复用技能 [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md)。
2. 直接把你的英文翻译、阅读长难句 + 判断题、口语话题草稿或听力片段发给 Agent。
3. Agent 自动以雅思考官标准完成批改 -> 生成严格符合 Schema 的 JSON -> 写入 `data/personal/` -> 运行 `scripts/validate.py` 校验 -> 自动重新编译 `dist/personal/ielts-notes.html`。

---

## 命令行（CLI）速查手册

所有脚本位于 `scripts/`，纯 Python 3 标准库实现，Windows / macOS / Linux 通用 UTF-8 编码。

| 命令 | 功能说明 | 常用参数 |
| --- | --- | --- |
| `python scripts/validate.py` | 依据 `schema/ielts-folio.schema.json` 校验数据完整性（ID 正则与模块前缀、阅读 `anchors`/`refs` 与 `relations` 一致性、听力 `___` 数量与 `blanks` 长度匹配、表格列数校验等） | `--profile demo\|personal`（默认 `demo`）、`--all` |
| `python scripts/build.py` | 先执行校验，再合并 `meta.json` 与四科 JSON 及 `src/` 资源，安全转义 `</script>`，强制检查 **0 外部链接**，输出单文件离线 HTML | `--profile demo\|personal`（默认 `demo`）、`--out <路径>` |
| `python scripts/add_note.py` | 支持单条笔记/归纳卡、数组或 `{"notes": [...], "knowledge": [...]}`；自动去除 Markdown 代码围栏、缺失或重复 ID 自动顺延递增、更新 `lastUpdated`、事务性校验通过后才落盘 | `--profile demo\|personal`（默认 `personal`）、`--file <路径>`（省略则读 stdin）、`--build`、`--out <路径>` |

常用组合示例：

```bash
# 一次性校验所有可用档案（demo + 若存在则一并校验 personal）
python scripts/validate.py --all

# 从 JSON 文件追加笔记到 personal 档案并立即重新编译离线 HTML
python scripts/add_note.py --profile personal --file incoming.json --build

# 通过管道从标准输入导入并输出到指定路径
cat incoming.json | python scripts/add_note.py --profile personal --build --out dist/personal/ielts-notes.html
```

---

## 项目目录结构

```text
ielts-folio/
├── src/
│   ├── template.html                # 单文件离线 HTML 模板壳
│   ├── styles/
│   │   ├── themes.css               # 森系护眼 / 牛津书房 / 极简现代 + 深色模式
│   │   └── app.css                  # 响应式布局、四科交互组件与打印样式
│   └── js/
│       └── app.js                   # 零依赖原生 JS 交互引擎
├── schema/
│   └── ielts-folio.schema.json      # 权威 JSON Schema (Draft 2020-12)
├── scripts/
│   ├── validate.py                  # Schema 与跨字段一致性校验器
│   ├── build.py                     # 单文件零外链离线 HTML 构建器
│   └── add_note.py                  # 事务性 JSON 入库与自动编号工具
├── data/
│   ├── demo/                        # 公开演示数据（受 Git 管理）
│   └── personal/                    # 个人私有笔记（已 gitignore）
├── prompts/
│   ├── writing-examiner.md          # 写作 Band 8.0+ 学术精批提示词
│   ├── reading-anatomy.md           # 阅读长难句彩色解剖与高频词汇提示词
│   ├── speaking-coach.md            # 口语 Part 1/2/3 地道表达与发音提示词
│   └── listening-dictation.md       # 听力交互挖空听写与陷阱提示词
├── skills/
│   └── ielts-folio/SKILL.md         # 可复用 Coding Agent Skill
├── .github/workflows/
│   └── deploy-pages.yml             # GitHub Actions 自动校验并部署 Demo 页面
├── AGENTS.md                        # AI 编程助手协作与工程规范
├── README.md                        # 英文主文档
├── README_CN.md                     # 中文完整文档（本文件）
└── LICENSE                          # MIT 开源协议
```

---

## GitHub Pages 自动部署

仓库已内置 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)，每次推送至 `main` 分支（或手动触发）时自动执行：

1. 运行 `python scripts/validate.py --profile demo` 校验公开示例数据；
2. 运行 `python scripts/build.py --profile demo --out dist/demo/index.html` 构建零外链单文件 HTML；
3. 自动部署 `dist/demo` 至 GitHub Pages（在仓库 **Settings → Pages → Source** 中选择 **GitHub Actions** 即可启用）。

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源，欢迎自由复刻、定制与分享。
