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
  <a href="#-零基础上手流程图无需懂代码"><strong>⚡ 零基础上手</strong></a>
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

## 🚀 零基础上手流程图（无需懂代码）

```mermaid
flowchart TD
    S(["开始使用 IELTS Folio"]) --> C{"选择启动方式"}

    C -->|"纯 0 代码 · 10 秒上手（推荐）"| A1["打开在线 Demo 网页"] --> A2["点左下角「下载空白个人离线本」"] --> A3["把 .html 放到桌面"] --> Open

    C -->|"本地完整部署 · 3 分钟"| B1["点右上角 Code → Download ZIP 解压"] --> B2["装一次 Python<br/>（勾 Add python.exe to PATH）"] --> B3["双击 start-windows.bat<br/>（Mac 双击 start-mac.command）"] --> Open

    Open(["🚀 双击 .html 文件直接开启（断网可用）"]) --> L1["记新题：复制 prompts/ 提示词 + 题目发给 AI<br/>→ 复制 JSON → 点「+ 粘贴 AI JSON 入库」"]
    Open --> L2["复习：开「自测模式」背 8.0+ · 阅读点 ①②③④<br/>听写填空按回车判分 · 勾「✓ 已掌握」"]
    L1 --> Export["学完点「导出最新离线 HTML」覆盖保存"]
    L2 --> Export
```

### 方式一：纯 0 代码免安装（10 秒搞定，最推荐）

完全不装任何软件、不碰黑框命令，只需要浏览器：

1. 打开 [**在线交互 Demo**](https://reinaxue.github.io/IELTS-Folio/)，先体验一下四科界面；
2. 点击左下角 **「下载空白个人离线本」**，浏览器会下载 `ielts-folio-personal.html`；
3. 把这个文件拖到**桌面**（或你的雅思文件夹），以后**直接双击即可离线打开**；
4. **日常加笔记**：打开 [`prompts/`](./prompts/) 复制对应科目的提示词 + 你的题目，发给 **ChatGPT / Gemini / Claude / 豆包** → 复制返回的 JSON → 点网页左侧 **「+ 粘贴 AI JSON 入库」** → 学完点 **「导出最新离线 HTML」** 覆盖桌面文件即可。

---

### 方式二：下载到自己电脑完整部署（双击启动，无需敲命令）

适合想把完整源码和本地笔记留在电脑里、随时随版本更新的同学：

1. 点击仓库右上角绿色 **`<> Code`** → **`Download ZIP`**，右键压缩包 **「全部解压缩」** 到桌面；
2. 安装一次 **Python 3**（去 [python.org/downloads](https://www.python.org/downloads/) 下载；Windows 安装时**务必勾选底部的 `Add python.exe to PATH`**）；
3. 打开解压后的文件夹，**直接双击 [`start-windows.bat`](./start-windows.bat)**（Mac 双击 [`start-mac.command`](./start-mac.command)）——自动创建私有笔记目录、打包并在浏览器中打开你的离线笔记本！

---

### 方式三：开发者 & AI Coding Agent 全自动闭环

适合使用 **Antigravity、Claude Code、Cursor、Codex** 的用户（仅需 Python 3 标准库，零 `pip` / `npm` 依赖）：

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# 一键初始化私有目录（data/personal/ 已 gitignore）并打包个人离线笔记本
python scripts/build.py --profile personal --init
```

在你的 Agent 工作区打开 `IELTS-Folio` 后，助手会自动读取 [`AGENTS.md`](./AGENTS.md) 与 [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md)。直接把写作翻译、阅读长难句截图、口语题或听写错词发给助手，它会自动完成 **考官批改 → `add_note.py` 写入 → `validate.py` 校验 → 重新打包 `dist/personal/ielts-notes.html`**。

<details>
<summary><strong>👀 查看网页 AI 提示词与标准 JSON 样例</strong></summary>

- 写作精批：[`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
- 阅读长难句解剖与高频词汇：[`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
- 口语语料教练：[`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
- 听力听写挖空：[`prompts/listening-dictation.md`](./prompts/listening-dictation.md)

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
| `python scripts/build.py` | 先校验，再合并 `src/` 与四科 JSON，安全转义 `</script>`，强制检查 **0 外部链接**，生成单文件离线 HTML。 | `--profile demo\|personal`、`--init`（安全初始化缺失文件）、`--out <路径>` |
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
├── start-windows.bat                # Windows 零基础双击一键初始化并打开笔记本
├── start-mac.command                # macOS 零基础双击一键初始化并打开笔记本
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
