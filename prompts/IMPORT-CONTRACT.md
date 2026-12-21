# 📑 IELTS Folio V5 多模型导入契约（Import Contract）

> **单一真源提示**：本契约与全部 7 份提示词均由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成。
> **目标**：让 ChatGPT、Gemini、Claude、DeepSeek 等任意大模型与人工笔记都能**零摩擦、低门槛、防重复**地导入 IELTS Folio（完整兼容 V3–V5，含四科随手技巧流与专题笔记卡）。

---

## 1. 7 套内置定制提示词总览

| 模板 ID | 提示词文档 | 目标模块 | 核心能力 |
| --- | --- | --- | --- |
| ✍️ `writing` | [writing-examiner.md](writing-examiner.md) | `writing` | 单句升格 + Task 1/2 四维(TR/CC/LR/GRA)精批，纯 Band 8.0+ 学术书面语域。 |
| 📖 `reading` | [reading-anatomy.md](reading-anatomy.md) | `reading` | 全题型彩色句法解剖、①②③④ 联动、整段多题(paragraphSentences/subQuestions/kind:drill)与高频优先词表。 |
| 🎧 `listening` | [listening-dictation.md](listening-dictation.md) | `listening` | [1][2] 交互听力填空、wordLimit 提示、mcqItems 单选排雷、连读辨音与拼写雷达。 |
| 🎙️ `speaking` | [speaking-coach.md](speaking-coach.md) | `speaking` | 自然母语感 Band 8.0+ 范答、地道词块与发音指导，支持第三方考官四维(FC/LR/GRA/PR)评语导入。 |
| 📦 `vocab-pack` | [vocab-pack-builder.md](vocab-pack-builder.md) | `all` | 生成 T1–T4 分级词包(PK-X-xx)与核心知识表(KB-X-xx)，tip 支持行内富文本。 |
| 🔄 `doc-convert` | [doc-to-folio-converter.md](doc-to-folio-converter.md) | `all` | 杂乱课堂笔记、PDF、Word/Notion 文档或外教长评语无损转为 {notes,knowledge,packs} JSON。 |
| 💡 `tips-notes-extractor` | [tips-notes-extractor.md](tips-notes-extractor.md) | `all` | 将网课笔记、错题复盘或攻略干货无损提炼为四科随手技巧流(KB-[WSLR]-TIPS)与专题笔记卡(type: note / rules / table)。 |

---

## 2. 支持的导入格式（网页端多格式容错导入器 + CLI）

1. **标准 JSON（网页端 + `scripts/add_note.py`）**：
   - 支持单个 note / knowledge / pack 对象、对象数组 `[...]`，或组合包裹 `{"notes": [...], "knowledge": [...], "packs": [...]}`。
   - 自动剥离 Markdown 代码围栏（`` ```json ... ``` ``）；网页端额外容错尾逗号、中文弯引号与悬挂阅读锚点自动修复。
2. **Markdown 表格（网页端）**：
   - 直接粘贴任意 Markdown 表格，自动识别并转换为词汇包（`packs`）或核心归纳表（`KB-X-xx`）。
3. **Markdown 清单 / 编号列表（网页端 V5 新增）**：
   - 直接粘贴 `- ` / `* ` / `• ` / `1. ` 开头的技巧清单，一键合并写入目标模块的 **「💡 随手技巧流（`KB-[WSLR]-TIPS`）」**。
4. **CSV / TSV / 逐行词表（网页端 + `scripts/import_vocab.py`）**：
   - `word,meaning` 或 `word<TAB>meaning` 快速导入自定义词袋（`PK-[WSLR]-CUSTOM`）或 T1–T4 分级词包。
5. **第三方考官批改反馈（JSON 或纯文本，网页端）**：
   - 支持 `{"source", "overall", "fc"/"tr", "lr", "gra", "pr"/"cc", "summary", "strengths", "improvements", "upgradedAnswer"}` 或纯文本评语，直接挂载为口语/写作题目的常驻参考提示卡。

---

## 3. 四层字段分级约定

### (a) 必填核心字段（Core Required）
- **Notes**：`title`（主题标题）、`module`（`writing | speaking | listening | reading`），以及对应模块核心内容（写作 `writingVersions`、阅读 `readingAnatomy`、听力 `listeningCard`、口语 `speakingCard`）。
- **Knowledge（4 种卡片类型）**：必填 `id`（`^KB-[WSLR]-(?:\d{2,}|TIPS)$`，字母前缀须与 `module` 一致）、`module`、`title`、`type`：
  - `type: "table"`：结构化对照表，必填非空 `headers[]` + `rows[][]`（可选 `colTypes[]`: `key | normal | good | muted`）。
  - `type: "rules"`：要点法则清单，必填 `items[]`（字符串或 `{ text, tone?: "good" | "muted" }`）。
  - `type: "note"`（V5 新增）：自由多段 / Markdown-lite 专题笔记卡，必填非空 `body` 字符串（支持 `### 标题`、`- 列表`、空行分段与 `==高光==` / `~~避坑~~` / `` `代码` `` / `**加粗**`），可选 `items[]`。
  - `type: "tips"`（V5 新增，通常使用固定 ID `KB-[WSLR]-TIPS`）：四科随手技巧流卡片，必填 `items[]` 数组（可为空 `[]`），每条为 `{ id, text, tone?: "good" | "muted", tag?, source?, pinned?, updatedAt? }`（`id` 与 `text` 均非空，同卡内 `id` 唯一）。
  - **通用可选元数据（适用于全部 4 种 `knowledge` 卡片）**：`tags?: string[]`、`pinned?: boolean`（考前置顶）、`source?: string`、`updatedAt?: string`。
- **Packs**：`module`、`tier`（`T1–T4`）、`tierLabel`、`part`、`title`、非空 `items[]`（每条必填 `w`, `m`, `k`, `t`）。

### (b) 自动补全机械字段（Auto-filled Mechanical）
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。

### (c) 可选考场与扩展字段（Optional Exam Fields）
- **写作**：`taskType`（`sentence | Task 1 | Task 2`）、`minWords`（`150 / 250`）、`timeLimitSec`（`1200 / 2400`）、`examinerFeedback`（`tr / cc / lr / gra / overall`）。
- **阅读**：`wordLimit`（如 `ONE WORD ONLY`）、`timeLimitSec`、`paragraphTitle`、`paragraphSentences[]`、`subQuestions[]`、`kind`（`"question"` 计分真题 vs `"drill"` 非考题长难句精读，考场模式自动过滤 `drill`）。
- **听力**：`listeningCard.wordLimit`、`timeLimitSec`、`dictationItems[]`（`___` 渲染为 `[1][2]` 编号空位）、`mcqItems[]`（选择题与干扰项排雷）。
- **口语**：`speakingCard.timeLimitSec`、`examinerFeedback`（`fc / lr / gra / pr / overall / strengths / improvements / upgradedAnswer`）。
- **跨设备同步删除墓碑（Meta）**：`meta.deletedKnowledgeIds?: string[]` 记录已删除知识卡片 ID，`scripts/sync_state.py` 同步时自动合集去重，并在更新端重新出现该 ID 时自动解除墓碑；对 `KB-[WSLR]-TIPS` 执行按条 `id`（回退归一化 `text`）的逐条 `updatedAt` 无损合并。

### (d) 开放扩展字段（Open Extensible Fields）
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

---

## 4. 富文本 vs 纯文本字段边界

- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- **特别对齐**：`packs[].items[].tip`、`knowledge[].body`（含 `###` 小标题与 `- ` 列表）与 `knowledge[].items[].text` 均**支持**行内富文本（`==高光==`、`~~避坑~~`、`` `代码` ``、`**加粗**`），前端渲染与 Schema/Prompt 规范完全一致。

---

## 5. 硬校验护栏与安全底线

- **回答风格**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。
- **零外部链接**：所有数据、提示词与构建产物严禁包含任何外部网址。
- **听力术语统一**：所有中文界面与提示词统一使用 **「听力 / 听力精听 / 听力填空」**。
- **听力占位一致**：每条 `dictationItems[].sentence` 中 `___` 的出现次数必须 100% 等于 `blanks` 数组长度。
- **阅读锚点闭环**：`passageSegments` 中引用的所有 `anchors` 与 `refs` ID 必须在同级 `relations[].id` 中存在；`subQuestions[].targetSentenceIds` 必须在 `paragraphSentences[].id` 中存在。
- **知识卡校验闭环**：`knowledge[].id` 前缀（`KB-W/S/L/R`）必须与 `module` 严格一致；`table` 列数一致；`note` 的 `body` 非空；`tips` 每条 `id` 与 `text` 非空、`tone` 仅限 `good | muted`、`pinned` 为布尔值、`tags` 为字符串数组。
- **磁盘 vs HTML 压缩分离**：磁盘 `data/<profile>/*.json` 始终保持人类可读的标准对象格式；`scripts/build.py` 编译 HTML 时自动将 `packs` 无损压缩为 `v3-tuple` 列式元组（`[w, m, k, f, tip, src, t]`）。

---

## 6. 相似度查重与二次确认守卫（防题库爆炸）

- 无论是网页端导入器还是命令行 `scripts/add_note.py`，在写入前都会对同模块已有条目计算 **字符二元组（Char-Bigram）+ 词元（Token）Jaccard/Dice 综合相似度**（默认阈值 `55%`），并对词包执行**大小写不敏感精确词条查重**；对于 `KB-[WSLR]-TIPS` 则按单条技巧归一化文本去重合并，避免整卡覆写。
- 命中疑似重复时展示 **「已有条目 vs 待导入条目（相似度 XX%）」** 并排对比，**默认跳过阻断**以防重复入库：
  - 网页端：每条可选「跳过（默认）/ 覆盖合并旧题 / 仍作为新题导入」，若存在非跳过动作须经显式**二次确认**。
  - CLI 端：`--skip-duplicates`（自动跳过重复并写入其余条目）、`--merge`（合并更新已有条目）、`--force`（强制作为新条目写入）；交互式终端会逐条询问确认。
