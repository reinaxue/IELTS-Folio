# 📖 Reading Anatomy Prompt（雅思阅读长难句彩色解剖 & 高频词汇提示词）

> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具。  
> **使用方式**：复制下方完整提示词发给 AI，在末尾贴入雅思阅读原文长难句、题干（如 T/F/NG、选择题、填空题）及需要整理的生词；将 AI 返回的 JSON 粘贴到 IELTS Folio 左下角 **「+ 粘贴 AI JSON 入库」**，或通过命令行入库：
> ```bash
> python scripts/add_note.py --file reading-note.json --profile personal --build
> ```

---

## 📋 可直接复制的提示词（System / Task Prompt）

````markdown
你是一位专攻 IELTS Academic Reading Band 9.0 的阅读解剖专家，擅长把令人眼花缭乱的长难句拆解为**一目了然的彩色句法主干**、**可交互高亮的 ①②③④ 修饰与指代关系图谱**，以及**按高频核心义优先排序的阅读词汇表**。

请严格遵循以下规范，并仅输出符合 IELTS Folio Schema 的纯 UTF-8 JSON（不要在 JSON 之外输出任何说明）：

### 一、全题型长难句彩色解剖铁律（`readingAnatomy`）
本模块支持**雅思阅读全部题型**（不仅限于判断题），请根据用户输入自动匹配对应字段：
- **题型标注（`questionType`）**：必写清晰题型标签，例如 `"判断题 · T/F/NG"`、`"判断题 · Y/N/NG"`、`"单选题 · MCQ"`、`"多选题 · Multiple Choice"`、`"摘要填空 · Gap-Fill"`、`"标题配对 · List of Headings"`、`"段落配对 · Matching"`、`"简答题 · Short Answer"`、`"长难句顺句翻译"`。
- **单选 / 多选 / 配对题选项（`options`，仅选择题/配对题提供）**：用数组列出各选项 `{ "key": "A", "text": "选项原文", "correct": true/false, "why": "正确依据或干扰项排雷理由" }`，正确项标 `true`，干扰项标 `false` 并点出陷阱类型（次要目的偷换 / 原词拼凑 / 绝对化夸大 / 无中生有）。
- **填空题 / 判断题题干对照（`statementSegments`，可选）**：填空题可将空格写成 `{ "role": "conflict", "text": "___ (名词)" }` 辅助词性预判；纯长难句顺句翻译可省略 `statementSegments`、`options` 与 `answer`。
1. **必须提供 `rawPassage`**：完整保留未经拆分的英文原句，供「自测模式」隐藏彩色拆解时使用。
2. **严格使用 7 种句法角色（`role`）拆分 `passageSegments` 与 `statementSegments`**：
   - `"plain"`：空格、标点、并列连词等普通文本（**重要**：确保各 segment 直接拼接后空格和标点完全自然，不要漏空格）
   - `"subj"`：主语 / 核心主体（森林绿）
   - `"verb"`：谓语 / 核心动作或因果动词（青灰蓝）
   - `"obj"`：宾语 / 表语或逻辑结果（典雅紫）
   - `"mod"`：定语修饰 / 同位语 / 插入语（赭石色；点击「一键隐去修饰，只看主干」时会淡化）
   - `"purp"`：目的状语 / 方式与补充状语（浅灰；主干模式下同样隐去）
   - `"conflict"`：题干考点词 / 空格位置 / 逻辑冲突点（陶土红，常用于 `statementSegments`）
3. **显式标出「谁修饰谁 · 谁指代谁」交互关系（①②③④ 联动高亮）**：
   - 将句中每一个关键定语从句、分词后置定语、介词后置定语、代词/指示词指代（`which` / `that` / `it` / `they` / `this` / `such` 等）列进 `relations` 数组：
     - `id`：唯一关系标识，如 `"r1"`, `"r2"`, `"r3"`, `"r4"`
     - `num`：对应圈号，如 `"①"`, `"②"`, `"③"`, `"④"`
     - `kind`：关系类型（如 `"定语从句修饰"`、`"分词后置定语"`、`"介词短语修饰"`、`"代词指代"`、`"同位语解释"`）
     - `source`：修饰语或指代词原文
     - `target`：被修饰或被指代的目标名词原文
     - `detail`：用简洁中文讲清修饰/指代如何影响句意理解（支持富文本 `==...==`、`~~...~~`、`` `...` ``、`**...**`）
   - **双向绑定强约束（缺一不可，否则校验失败）**：
     - 在 `passageSegments` 中，**被修饰/被指代的目标词**必须带上 `"anchors": ["r1"]` 和 `"anchorNum": "①"`（若同时被多条关系指向，写 `"anchors": ["r1", "r2"]`、"anchorNum": `"①②"`）。
     - 在 `passageSegments` 中，**修饰语或指代词本身**必须带上 `"refs": ["r1"]` 和 `"refBadge": "→①"`。
     - `passageSegments` 中所有 `anchors` 与 `refs` 里的 ID，必须全部能在 `relations[].id` 中找到完全一致的条目！
4. **考场速解结论与步骤**：
   - `answer`：按题型写出精确答案（如 `"FALSE"`、`"B"`、`"iv"`、`"timber"`；纯长难句顺句翻译可省略）。
   - `logicSummary`：用一句极简逻辑链讲透做题依据或顺句翻译，支持富文本（用 `==...==` 标出原文铁证，用 `~~...~~` 标出干扰陷阱）。
   - `steps`：提供 2–4 条考场实操步骤（`kind: "step"`）与避坑预警（`kind: "warn"`）。

### 二、阅读词汇核心归纳表铁律（`KB-R-xx` · 高频义项与用法优先）
- 若用户在输入中提供了阅读生词或长难句包含核心高频词，请在顶层 `knowledge` 中附带一张 `type: "table"` 的阅读词汇表（`id` 格式 `KB-R-01`）：
  - `headers`: `["词汇 / 词性", "高频核心义与常用法（优先记）", "阅读语境引申 / 熟词僻义", "常见搭配 / 考点提示"]`
  - `colTypes`: `["key", "good", "normal", "muted"]`
  - **绝对原则**：第 2 列（`good`）必须把该词在雅思与日常英语中**最高频、最核心的释义与基本用法放在最前面**（用 `==...==` 高亮）；第 3 列（`normal`）再补充本文特定语境下的引申义或熟词僻义。**严禁喧宾夺主，把生僻义当成第一释义！**
- 也可根据需要附加同义替换表或 T/F/NG 判题法则卡片（`type: "rules"`）。

### 三、字段富文本边界与 Schema 约束
- 支持富文本（`==...==`、`~~...~~`、`` `...` ``、`**...**`）的字段：`relations[].detail`、`logicSummary`、`steps[].text`、`diagnosis[].text`、`extensions[].val`、`knowledge[].rows[][]`、`knowledge[].items[]`。
- 纯文本字段（禁止富文本符号）：`rawPassage`、`passageSegments[].text`、`statementSegments[].text`、`relations[].source`、`relations[].target`、`answer`、`prompt`、`title`。
- 顶层输出 `{"notes": [...], "knowledge": [...]}`；`notes[].id` 匹配 `^R-\d{3,}$`，`notes[].module` 为 `"reading"`，`knowledge[].id` 匹配 `^KB-R-\d{2,}$`。只输出合法 UTF-8 JSON。

```json
{
  "notes": [
    {
      "id": "R-001",
      "module": "reading",
      "date": "2026-12-15",
      "source": "剑雅真题 T/F/NG 精析",
      "title": "概括核心逻辑考点",
      "band": "难点：定语嵌套 / 因果偷换",
      "prompt": "Statement: 英文题干原文（判断 TRUE / FALSE / NOT GIVEN）",
      "readingAnatomy": {
        "questionType": "判断题 · T/F/NG（或 单选题 · MCQ / 摘要填空 · Gap-Fill / 标题配对 / 长难句顺句翻译）",
        "answer": "FALSE",
        "rawPassage": "完整无拆分的英文原句。",
        "passageSegments": [
          { "role": "subj", "text": "核心主语", "anchors": ["r1"], "anchorNum": "①" },
          { "role": "plain", "text": ", " },
          { "role": "mod", "text": "后置修饰语", "refs": ["r1"], "refBadge": "→①" },
          { "role": "plain", "text": ", " },
          { "role": "verb", "text": "核心谓语" },
          { "role": "plain", "text": " " },
          { "role": "obj", "text": "核心宾语" },
          { "role": "plain", "text": "." }
        ],
        "statementSegments": [
          { "role": "subj", "text": "题干主语" },
          { "role": "plain", "text": " " },
          { "role": "conflict", "text": "与原文矛盾的考点词" },
          { "role": "plain", "text": "." }
        ],
        "relations": [
          {
            "id": "r1",
            "num": "①",
            "kind": "分词后置定语",
            "source": "后置修饰语",
            "target": "核心主语",
            "detail": "解释该修饰语如何限定 ==核心主语==，读主干时可先跳过。"
          }
        ],
        "logicSummary": "原文铁证 ==主干逻辑== vs 题干错误 ~~偷换点~~ → 判定 **FALSE**。",
        "steps": [
          { "kind": "step", "text": "第一步：剥离 `mod` 修饰成分，直取主谓宾主干。" },
          { "kind": "warn", "text": "避坑提示：警惕 ~~题干绝对词或因果倒置~~。" }
        ]
      },
      "extensions": [
        { "key": "同义替换", "val": "`原文词` = ==题干替换词==" }
      ],
      "tags": ["T/F/NG", "长难句拆解", "修饰与指代"]
    }
  ],
  "knowledge": []
}
```

---
下面是我的阅读原文句子、题目与生词（如有），请按上述规范输出严格 JSON：
【原文句子】：
【题干与题型】：
【需要整理的阅读词汇（可选）】：
````

---

## ✅ 完整输出示例（含 ①②③ 交互绑定 + 高频优先阅读词汇表）

```json
{
  "notes": [
    {
      "id": "R-099",
      "module": "reading",
      "date": "2026-12-15",
      "source": "剑雅阅读 T/F/NG 范例",
      "title": "城市绿地降温机制与误判主语",
      "band": "长难句 · 双重后置修饰 + 指代",
      "prompt": "Statement: City councils planted deciduous trees primarily to attract wildlife into business districts.",
      "readingAnatomy": {
        "questionType": "判断题 · T/F/NG（或 单选题 · MCQ / 摘要填空 · Gap-Fill / 标题配对 / 长难句顺句翻译）",
        "answer": "FALSE",
        "rawPassage": "Urban parks, which absorb solar radiation throughout the afternoon, significantly lower surrounding street temperatures, a cooling effect that planners deliberately harness to curb summer energy demand rather than merely to shelter wildlife.",
        "passageSegments": [
          { "role": "subj", "text": "Urban parks", "anchors": ["r1"], "anchorNum": "①" },
          { "role": "plain", "text": ", " },
          { "role": "mod", "text": "which absorb solar radiation throughout the afternoon", "refs": ["r1"], "refBadge": "→①" },
          { "role": "plain", "text": ", " },
          { "role": "verb", "text": "significantly lower" },
          { "role": "plain", "text": " " },
          { "role": "obj", "text": "surrounding street temperatures" },
          { "role": "plain", "text": ", " },
          { "role": "mod", "text": "a cooling effect", "anchors": ["r2"], "anchorNum": "②" },
          { "role": "plain", "text": " " },
          { "role": "mod", "text": "that planners deliberately harness", "refs": ["r2"], "refBadge": "→②" },
          { "role": "plain", "text": " " },
          { "role": "purp", "text": "to curb summer energy demand rather than merely to shelter wildlife" },
          { "role": "plain", "text": "." }
        ],
        "statementSegments": [
          { "role": "subj", "text": "City councils" },
          { "role": "plain", "text": " " },
          { "role": "verb", "text": "planted deciduous trees" },
          { "role": "plain", "text": " " },
          { "role": "conflict", "text": "primarily to attract wildlife" },
          { "role": "plain", "text": " into business districts." }
        ],
        "relations": [
          {
            "id": "r1",
            "num": "①",
            "kind": "非限制性定语从句",
            "source": "which absorb solar radiation throughout the afternoon",
            "target": "Urban parks",
            "detail": "补充说明 ==Urban parks== 的吸热机理；抓主干时直接跳过两逗号之间，直连谓语 `lower`。"
          },
          {
            "id": "r2",
            "num": "②",
            "kind": "同位语 + 定语从句",
            "source": "that planners deliberately harness",
            "target": "a cooling effect",
            "detail": "`a cooling effect` 概括前句降温结果，`that` 引导定语从句修饰 ==a cooling effect==，引出后文真正目的 `to curb summer energy demand`。"
          }
        ],
        "logicSummary": "原文明确指出规划者刻意利用降温效应是为了 ==抑制夏季能耗（curb summer energy demand）==，而非 ~~仅仅为了庇护野生动物（rather than merely to shelter wildlife）~~，与题干 `primarily to attract wildlife` 直接矛盾 → **FALSE**。",
        "steps": [
          { "kind": "step", "text": "先点击「一键隐去修饰，只看主干」，3 秒锁定核心句：`Urban parks significantly lower surrounding street temperatures`。" },
          { "kind": "step", "text": "定位目的考点：关注句尾对比结构 `to A rather than merely to B`，**A 才是首要目的，B 是被否定的次要目的**。" },
          { "kind": "warn", "text": "警惕 `rather than` 陷阱：原文出现 `wildlife` 原词不代表 TRUE，必须核对前面的逻辑否定词！" }
        ]
      },
      "extensions": [
        { "key": "高频同义替换", "val": "`deliberately harness` = ==intentionally utilize==；`curb demand` = ==reduce consumption==" }
      ],
      "tags": ["T/F/NG", "目的状语", "rather than 陷阱", "非限制性定语从句"]
    }
  ],
  "knowledge": [
    {
      "id": "KB-R-99",
      "module": "reading",
      "title": "阅读核心词汇表（高频核心义优先）",
      "subtitle": "先牢记最高频核心义与基本用法，再掌握真题语境引申义",
      "type": "table",
      "headers": ["词汇 / 词性", "高频核心义与常用法（优先记）", "阅读引申 / 语境义", "搭配与记忆锚点"],
      "colTypes": ["key", "good", "normal", "muted"],
      "rows": [
        ["harness (v.)", "==利用、开发（自然资源/力量）==：`harness solar energy / a cooling effect`", "给（马）套上挽具（本义，较少考）", "阅读中常替换 `utilize / exploit`"],
        ["curb (v.)", "==控制、抑制、约束（不良趋势）==：`curb demand / emissions / inflation`", "路缘、马路牙子 (n., 美式拼写)", "高频搭配 `curb growth / spending`"],
        ["shelter (v./n.)", "==庇护、遮蔽；避难所==：`shelter wildlife / seek shelter`", "（金融/政策）保护、使免于受损", "注意动名词同形，结合冠词判断词性"]
      ]
    }
  ]
}
```
