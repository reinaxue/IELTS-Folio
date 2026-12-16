<p align="center">
  <img src="./assets/hero-banner.svg" alt="IELTS Folio — 雅思四科离线精进笔记本" width="100%" />
</p>

<p align="center">
  <strong>别再天天盯着自己的红字错句背书了。把 Band 8.0+ 放在第一眼，四科专项训练 + 分级词库 + 错题折叠——全部装进一个零依赖的离线 HTML 文件里。</strong>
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
| 刷完 5000 词依旧听不出来、写不出来，还把时间耗在默写生僻阅读词上。 | **四科分级词库（T1–T4）+ 靶向专项训练**：听力离线朗读盲拼揪错回炉、阅读语境 4 选 1/翻卡秒认绝不枯燥默写、写作手敲核心搭配、口语倒计时本地录音回放。 |
| 笔记锁在臃肿的云端 App 里，去图书馆、坐飞机断网就打不开。 | **纯单文件离线 `.html`（0 条外部链接）**，双击即开；支持在线编辑/删除与 `⚡ 极速录词`，变更触发 **`待固化`** 提醒，一键重导出完整离线 HTML。 |
| ChatGPT / Gemini 聊完批改就散落在几十个窗口里，考前根本没法系统复盘。 | **双轨 AI 协同 + 词库一键导入**：网页粘贴 JSON 或交给本地 Coding Agent 自动批改入库，也支持零依赖脚本一键导入「不背单词」PDF 或 CSV/TSV 词表。 |

---

## 🖼️ 界面预览

<p align="center">
  <img src="./assets/ui-showcase.svg" alt="IELTS Folio 写作与阅读界面预览" width="100%" />
</p>

> **点击下方链接，直接跳转到在线 Demo 的对应互动模块体验：**
> [✍️ 写作（Band 8.0+ 置顶）](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 阅读（①②③④ 修饰指代联动）](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🗣️ 口语（Part 2/3 语料卡）](https://reinaxue.github.io/IELTS-Folio/?tab=speaking) · [🎧 听力（`___` 交互填空）](https://reinaxue.github.io/IELTS-Folio/?tab=listening)

### 听说读写四科原生交互 & 🎯 专项训练（V2 Band 8.0 实战版）

- **🎯 今日待攻克（3 档艾宾浩斯 SRS）**：侧栏顶部全新总控台，自动汇聚四科到期与薄弱项（听力拼错词、阅读生疏词、写作未掌握搭配与句子、口语待练卡），按 **`生疏 0 天` / `模糊 2 天` / `牢记 7 天`** 科学排程，配合实时 **今日训练进度条与正确率统计**，进度存入 `localStorage` 并随导出的离线 HTML 永久带走。
- **🎧 听力 Listening**：内嵌 `___` 交互式精听挖空，按回车即时判分并展开连读辨音与干扰陷阱；**🎯 专项训练**提供**离线多倍速朗读盲拼（0.85x / 1.0x / 1.15x）+ 逐字标红揪错 + 拼错词自动回炉直到连对 2 次 + 内置 60 词高频易错拼写起步包开关 + 本地 MP3 音频挂载**。
- **📖 阅读 Reading**：全面覆盖雅思阅读全题型，支持 7 色句法解剖、**一键「只看主干」**、悬停/点击 **`①②③④` 修饰指代联动**与高频核心义前置词汇表；**🎯 专项训练**专攻**语境再认 4 选 1 / 翻卡秒认（绝不考枯燥默写）+ 同义替换速配连线 + 长难句盲拆自测**。
- **✍️ 写作 Writing**：第一眼直达 **Band 8.0–8.5 学术书面范式**（严格语域隔离，写作绝不混杂口语），默认折叠考官纠错抽屉与语法辨析表；**🎯 专项训练**支持 **Band 8.0+ 核心搭配手敲拼写验证 + 中译英全句手写对照**（实时词数与高分范文并排复盘）。
- **🗣️ 口语 Speaking**：Part 1 / Part 2 题卡要点 / Part 3 深度思辨范式、地道词块与连读弱读提示；**🎯 专项训练**配备 **Part 1/2/3 倒计时（1 分钟准备 / 2 分钟开口）+ 词块主动调用打卡 + 浏览器本地麦克风录音与即时回放（纯本地零上传）**，内置起步练习卡，零笔记也能立刻开口练。

### 📚 四科分级词库（T1–T4）与 4 大体验升级

每个模块均内置 **`分级词库`（`packs`）** 视图，将海量词汇/词组按雅思目标分数划分为 4 个梯度，自动分流至对应科目并拆分为轻量 **Part 分组（25–40 词/组）**，按当前选中分组懒渲染（即使导入 5,000+ 词个人词库也能流畅秒开），每组支持释义遮罩、离线朗读与一键 **`🎯 用本组开启专项训练 →`**：

| 目标梯度 | 分级定位 | 每组容量 | 科学备考策略 |
| :--- | :--- | :--- | :--- |
| **🟢 T1** | **冲 7.0 必稳基本盘** | 25 词/组 | 听力必对拼写与全科高频基础表达，先求零失误 |
| **🔵 T2** | **冲 7.5 核心提分词** | 25 词/组 | 写作/口语核心提分替换与阅读高频同义词，重点强化 |
| **🟡 T3** | **冲 8.0+ 高阶精准词** | 25 词/组 | 学术精准动词、复杂连接词与地道高分词块，冲刺 8.0+ |
| **⚪ T4** | **阅读拓展混眼熟** | 40 词/组 | 仅在阅读语境中混眼熟识义即可，**不花时间默写拼写** |

同时带来 **4 项高频刷题体验升级**：
- **✏️ 在线编辑 / 删除 + `⚡ 极速录词`**：任意笔记卡片均支持直接在线 `编辑` 与 `删除`（写入本地状态并固化进导出 HTML）；侧栏 **`⚡ 极速录词`** 3 秒录入生词/短语直达自定义词包（`PK-[WSLR]-CUSTOM`）。
- **⌨️ 键盘快捷键 + 今日进度条**：`Ctrl+K`（或 `/`）快速聚焦搜索；训练中 `Enter` 提交判分、`Space` 重播朗读/翻卡、`1` / `2` / `3` 快速评定掌握度，顶部实时显示今日训练进度与正确率。
- **🟡 `待固化` 未导出提醒**：本地新增/编辑/删除笔记、极速录词或完成 SRS 打卡后，侧栏 **`导出最新 HTML`** 按钮自动点亮 **`待固化`** 徽标，导出新文件后自动熄灭，告别忘记固化丢进度。
- **📑 `紧凑目录` + 移动/平板适配**：工具栏一键切换 **`紧凑目录`**（单行折叠索引，点击即展开完整卡片），搭配移动端与平板响应式布局，地铁通勤或图书馆翻看都顺手。

### 三套护眼纸感主题 + 深林暗色模式

<p align="center">
  <img src="./assets/themes-preview.svg" alt="森系护眼、牛津书房、极简现代与深林暗色主题预览" width="100%" />
</p>

直达各主题在线体验：[🌿 森系护眼（默认）](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ 牛津书房（衬线外刊）](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ 极简现代（无框流式）](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🌙 深林暗色模式](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🚀 零基础上手流程图（无需懂代码）

<p align="center">
  <img src="./assets/quickstart-flow-cn.png" alt="IELTS Folio 零基础横向部署与使用流程图" width="100%" />
</p>

### 方式一：纯 0 代码免安装（10 秒搞定，最推荐）

完全不装任何软件、不碰黑框命令，只需要浏览器：

1. 打开 [**在线交互 Demo**](https://reinaxue.github.io/IELTS-Folio/)，先体验一下四科界面；
2. 点击页面顶部提示条或左侧栏的 **「下载空白个人离线本」**，浏览器会下载纯净空白的 `ielts-folio-personal.html`；
3. 把这个文件拖到**桌面**（或你的雅思文件夹），以后**直接双击即可离线打开**；
4. **日常加笔记**：打开 [`prompts/`](./prompts/) 复制对应科目的提示词 + 你的题目，发给 **ChatGPT / Gemini / Claude / 豆包** → 复制返回的 JSON → 点网页左侧 **「+ 粘贴 AI JSON 入库」** → 学完点 **「导出最新 HTML」**（有未保存变更时会亮起 **`待固化`** 徽标）覆盖桌面文件即可。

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

# 1) 一键初始化私有目录（data/personal/ 已 gitignore）并打包个人离线笔记本
python scripts/build.py --profile personal --init

# 2) （可选）零依赖一键导入「不背单词」导出 PDF 或 CSV/TSV 词表到个人分级词库并重新打包
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
```

在你的 Agent 工作区打开 `IELTS-Folio` 后，助手会自动读取 [`AGENTS.md`](./AGENTS.md) 与 [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md)。直接把写作翻译、阅读长难句截图、口语题或听力错词发给助手，它会自动完成 **考官批改 → `add_note.py` 写入 → `validate.py` 校验 → 重新打包 `dist/personal/ielts-notes.html`**。

<details>
<summary><strong>👀 查看网页 AI 提示词与标准 JSON 样例</strong></summary>

- 写作精批：[`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
- 阅读长难句解剖与高频词汇：[`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
- 口语语料教练：[`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
- 听力精听挖空：[`prompts/listening-dictation.md`](./prompts/listening-dictation.md)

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
| **数据源目录** | `data/demo/`（受 Git 管理，仅含少量非版权精选示例与演示词包） | `data/personal/`（已 `.gitignore`，个人笔记与批量词库仅存本地） |
| **默认输出路径** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **浏览器本地存储键** | `ielts_folio_state_v1_demo` | `ielts_folio_state_v1_personal` |
| **`add_note.py` / `import_vocab.py` 目标** | 需显式传 `--profile demo`（严禁导入私有词表） | **默认私有目标**（`--profile personal`，绝不入库 Git） |

</details>

<details>
<summary><strong>💻 Python 3 命令行（CLI）速查手册</strong></summary>

| 命令 | 功能说明 | 常用参数 |
| :--- | :--- | :--- |
| `python scripts/validate.py` | 校验数据与 `schema/ielts-folio.schema.json` 一致性（笔记/知识卡/词包 ID 正则、阅读 `anchors`/`refs` 引用完整性、听力 `___` 空格数与 `blanks` 长度、表格列数与 `packs` 分级字段）。 | `--profile demo\|personal`、`--all` |
| `python scripts/build.py` | 先校验，再合并 `src/` 与四科 JSON（含可选 `packs`），当词包总词条 `> 400` 自动紧凑序列化减小体积，安全转义 `</script>`，强制检查 **0 外部链接**，生成单文件离线 HTML。 | `--profile demo\|personal`、`--init`（安全初始化含 `packs: []` 的缺失文件）、`--out <路径>` |
| `python scripts/add_note.py` | 解析单条对象、数组或 `{notes, knowledge}`（自动去除代码围栏）、缺失或重复 ID 自动递增、事务性校验落盘并可选重打包。 | `--profile demo\|personal`、`--file <路径>`（省略读 stdin）、`--build`、`--out <路径>` |
| `python scripts/import_vocab.py` | 纯标准库解析「不背单词」导出 PDF 或两列 `word,meaning` 的 `CSV/TSV` 词表，自动按 `T1–T4` 梯度与四科路由拆分轻量 Part 词包并合并进目标档案（完整保留已有笔记、知识卡与 `PK-*-CUSTOM` 自定义词包）。 | `--pdf <路径>`（可多传）、`--csv <路径>`、`--tsv <路径>`、`--profile personal`、`--mode merge\|replace`、`--dry-run`、`--build` |

```bash
# 从 JSON 文件追加到个人笔记并立刻重新构建离线 HTML
python scripts/add_note.py --profile personal --file incoming.json --build

# 导入「不背单词」导出 PDF（或 --csv / --tsv）到私有个人档案（data/personal/ 已 gitignore）并重新打包
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
python scripts/import_vocab.py --csv my_vocab.csv --profile personal --build

# 一次性校验所有档案
python scripts/validate.py --all
```

</details>

<details>
<summary><strong>📂 项目目录结构</strong></summary>

```text
IELTS-Folio/
├── assets/                          # 定制植物纸感视觉头图、双屏预览、主题对比与上手流程图
├── start-windows.bat                # Windows 零基础双击一键初始化并打开笔记本
├── start-mac.command                # macOS 零基础双击一键初始化并打开笔记本
├── src/
│   ├── template.html                # 单文件离线 HTML 模板壳
│   ├── styles/
│   │   ├── themes.css               # 森系护眼 / 牛津书房 / 极简现代 + 深色模式
│   │   └── app.css                  # 四科交互组件、①②③④ 解剖与打印样式
│   └── js/
│       └── app.js                   # 零依赖原生 JS 引擎（四科专项训练、SRS、分级词库与快捷操作）
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12，含可选 packs 词包规范)
├── scripts/
│   ├── validate.py                  # Schema 与跨字段一致性校验器（含 packs）
│   ├── build.py                     # 零外链单文件离线 HTML 构建器（大词库自动紧凑序列化）
│   ├── add_note.py                  # 事务性 JSON 入库与自动编号脚本
│   └── import_vocab.py              # 零依赖 PDF / CSV / TSV 分级词库导入与四科路由脚本
├── data/
│   ├── demo/                        # 公开四科精选演示数据与轻量示例词包（受 Git 追踪）
│   └── personal/                    # 你的个人私有笔记与导入词库（已 gitignore，绝不上传）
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
