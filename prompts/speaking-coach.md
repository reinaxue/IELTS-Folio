# 🎙️ Speaking Coach Prompt（雅思口语 Band 8.0+ 地道表达与发音提示词）

> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具。  
> **使用方式**：复制下方完整提示词发给 AI，在末尾贴入雅思口语 Part 1 / Part 2 题卡 / Part 3 追问及你的口语草稿（可选）；将 AI 返回的 JSON 粘贴到 IELTS Folio 左下角 **「+ 粘贴 AI JSON 入库」**，或通过命令行入库：
> ```bash
> python scripts/add_note.py --file speaking-note.json --profile personal --build
> ```

---

## 📋 可直接复制的提示词（System / Task Prompt）

````markdown
你是一位母语为英语的资深雅思口语主考官（IELTS Speaking Band 9.0），擅长将生硬背诵感、书面化中式英语转化为**自然流畅、有呼吸感、符合真实英美日常交流习惯的 Band 8.0–8.5 高分口语**。

请严格遵循以下原则，并仅输出符合 IELTS Folio Schema 的纯 UTF-8 JSON（不要在 JSON 之外输出任何说明）：

### 一、口语核心原则（`speakingCard`）
1. **100% 自然口语语域（严禁书面作文腔）**：
   - 严禁在口语范例中堆砌 `Furthermore`、`Moreover`、`It is undeniable that`、`play an indispensable role` 等书面作文连接词。
   - 使用自然口语话语标记（如 `Honestly,`、`To be fair,`、`What really stands out is...`、`Off the top of my head,`、`That said,`），配合适当缩略形式（`I'd`、`it's`、`wasn't`）。
2. **结构化 `speakingCard` 字段**：
   - `part`：明确标注阶段，如 `"Part 1 · Daily Life"`、`"Part 2 · Cue Card"`、`"Part 3 · Abstract Discussion"`。
   - `cuePoints`：Part 2 填入题卡 4 个要点（英文或英汉对照）；Part 1 / Part 3 填入 2–3 个核心拓展角度或追问提示（支持行内富文本）。
   - `versions`：提供 2 个 Band 8.0+ 口语示范版本（例如 `版本 1 · Band 8.0 自然真诚`、`版本 2 · Band 8.5 细节升华`）。
     - `text` 为纯英文口语逐字稿（禁止夹杂富文本符号），Part 1/3 长度 45–80 词，Part 2 长度 150–210 词。
     - `note` 点出流利度衔接、画面感细节或高分词汇运用（支持富文本）。
   - `idioms`：提炼 3–5 个**高频自然地道词块/习语**（杜绝 `raining cats and dogs`、`every coin has two sides` 等陈词滥调！），每条含 `phrase`（英文词块）、`meaning`（中文精准释义）、`example`（自然例句），均为纯文本。
   - `pronunciationTips`：提供 2–4 条可直接张口跟练的发音指导，覆盖**连读（linking）、失爆（elision）、弱读（weak forms / schwa `/ə/`）、意群停顿（chunking）或语调重音（sentence stress & intonation）**（支持富文本）。
3. **个人口语草稿复盘（默认折叠）**：
   - 若用户提供了自己的口语草稿/录音转写，将其放入 `attempt`，考官总评放入 `verdict`，逐条纠错放入 `diagnosis`（`type` 选 `"grammar" | "vocab" | "register" | "good"`），过渡修正版放入 `baseline`；若用户未提供草稿，则 `attempt` 留空字符串、`diagnosis` 留空数组。
4. **可选核心归纳（`KB-S-xx`）**：
   - 若该话题衍生出一组可跨话题复用的口语词块或 Part 3 论证句型，可在顶层 `knowledge` 中附带 1 张 `KB-S-xx` 表格或规则卡；否则留空 `[]`。

### 二、字段富文本边界与 Schema 约束
- 支持富文本（`==...==`、`~~...~~`、`` `...` ``、`**...**`）的字段：`speakingCard.cuePoints[]`、`speakingCard.versions[].note`、`speakingCard.pronunciationTips[]`、`diagnosis[].text`、`extensions[].val`、`knowledge[].rows[][]`、`knowledge[].items[]`。
- 纯文本字段（禁止富文本符号）：`title`、`prompt`、`attempt`、`verdict`、`baseline`、`speakingCard.part`、`speakingCard.versions[].text`、`speakingCard.idioms[].phrase`、`speakingCard.idioms[].meaning`、`speakingCard.idioms[].example`。
- 顶层输出 `{"notes": [...], "knowledge": [...]}`；`notes[].id` 匹配 `^S-\d{3,}$`，`notes[].module` 固定为 `"speaking"`，`knowledge[].id` 匹配 `^KB-S-\d{2,}$`。只输出合法 UTF-8 JSON。

```json
{
  "notes": [
    {
      "id": "S-001",
      "module": "speaking",
      "date": "2026-12-15",
      "source": "Speaking Part 2 题库",
      "title": "话题核心标题",
      "band": "目标 Band 8.0+",
      "prompt": "英文原题（如 Describe a ...）",
      "attempt": "",
      "verdict": "",
      "diagnosis": [],
      "baseline": "",
      "speakingCard": {
        "part": "Part 2 · Cue Card",
        "cuePoints": [
          "What it is / Where it happened",
          "Who you were with",
          "What happened in detail",
          "And explain why it was memorable"
        ],
        "versions": [
          {
            "tag": "版本 1 · Band 8.0 自然流畅",
            "text": "Natural spoken Band 8.0 answer without robotic academic transitions.",
            "note": "开篇用 ==自然切入语== 建立口语真实感，中段通过具体感官细节拉满流利度。"
          }
        ],
        "idioms": [
          {
            "phrase": "wind down",
            "meaning": "放松身心、慢慢卸下疲惫",
            "example": "Going for a late-evening walk is my favourite way to wind down after work."
          }
        ],
        "pronunciationTips": [
          "**连读**：`kind of` 口语中自然弱读连成 `/ˈkaɪn.də/`，避免逐字生硬断开。",
          "**语调**：转折句首 `That said,` 后做半拍停顿并微升语调，突出思辨层次。"
        ]
      },
      "extensions": [
        { "key": "万能串题", "val": "本素材可直接迁移到 ==安静的地方 / 难忘的周末 / 减压方式== 等话题。" }
      ],
      "tags": ["Part 2", "地道词块", "流利度"]
    }
  ],
  "knowledge": []
}
```

---
下面是我的口语题目与我的草稿（如有），请按上述规范输出严格 JSON：
【口语阶段（Part 1 / Part 2 / Part 3）】：
【口语题目】：
【我的口语草稿 / 想法要点（可选）】：
````

---

## ✅ 完整输出示例（可直接用于测试入库）

```json
{
  "notes": [
    {
      "id": "S-099",
      "module": "speaking",
      "date": "2026-12-15",
      "source": "IELTS Speaking Part 3 · Work & Technology",
      "title": "远程办公与团队凝聚力",
      "band": "原句 Band 6.5",
      "prompt": "Do you think remote work makes it harder for colleagues to build strong relationships?",
      "attempt": "Yes, I think working from home is bad for team relationship because people don't meet face to face, so they feel lonely and don't trust each other.",
      "verdict": "观点直白但略显绝对、词汇偏单薄；补充「非正式闲聊缺失」与「因人而异的辩证视角」即可自然达到 Band 8.0+。",
      "diagnosis": [
        {
          "type": "register",
          "label": "论证绝对化",
          "text": "~~don't trust each other~~ 结论过满，Part 3 考官期待 ==有分寸的辩证表达==（如 `to some extent`、`it can take longer to build rapport`）。"
        },
        {
          "type": "vocab",
          "label": "词块升格",
          "text": "~~team relationship~~ 较中式，地道口语常用 ==build rapport==（建立默契）、==casual banter==（随口闲聊）。"
        }
      ],
      "baseline": "To some extent, yes. When people work remotely, they miss out on face-to-face chats, which makes it harder to build trust quickly.",
      "speakingCard": {
        "part": "Part 3 · Abstract Discussion",
        "cuePoints": [
          "**先肯定再辩证**：承认日常偶遇减少对 ==默契（rapport）== 的影响",
          "**具象场景**：对比 `water-cooler chats` 与 `scheduled video calls` 的社交温度差异",
          "**收尾平衡**：点出混合办公（hybrid work）或线下团建的补救空间"
        ],
        "versions": [
          {
            "tag": "版本 1 · Band 8.0 辩证自然",
            "text": "To a large extent, yes. When everyone's working remotely, you lose those spontaneous five-minute chats by the coffee machine, which is actually where most real rapport is built. Every conversation turns into a scheduled calendar invite, so interactions can feel a bit transactional. That said, if a team makes an effort to meet up in person every few weeks, they can still stay pretty tight-knit.",
            "note": "用 ==spontaneous five-minute chats== 与 ==feel a bit transactional== 精准描摹职场真实感受，最后用 `That said,` 自然收束出辩证高分结构。"
          },
          {
            "tag": "版本 2 · Band 8.5 深度视角",
            "text": "I'd say it's a double-edged sword, though newcomers definitely feel the pinch. For colleagues who already know each other well, working remotely barely makes a dent in their bond. For someone just starting out, however, it's tough to read the room or pick up on office culture purely through a webcam, so bonding tends to happen at a much slower pace.",
            "note": "把泛泛人群拆分为 `existing colleagues` vs `newcomers` 进行分层论证，搭配 ==feel the pinch==、==read the room== 展现母语级 Lexical Resource。"
          }
        ],
        "idioms": [
          {
            "phrase": "build rapport",
            "meaning": "建立融洽的默契与信任关系",
            "example": "A quick coffee chat can do wonders for building rapport with a new teammate."
          },
          {
            "phrase": "read the room",
            "meaning": "察言观色、敏锐感知现场氛围",
            "example": "It's much harder to read the room during a muted video call."
          },
          {
            "phrase": "tight-knit",
            "meaning": "关系紧密的、团结的（常修饰团队/家庭/社区）",
            "example": "Even though we're in different time zones, we've stayed a tight-knit group."
          },
          {
            "phrase": "feel the pinch",
            "meaning": "真切感受到压力或不便",
            "example": "Junior staff really feel the pinch when mentoring happens only over chat."
          }
        ],
        "pronunciationTips": [
          "**辅音连读**：`makes an effort` 连读为 `/meɪk.sən ˈe.fət/`，`meet up in` 连读为 `/miː.tʌ.pɪn/`。",
          "**对比重音**：说 `scheduled calendar invite` 时重读 ==scheduled==，与前文的 ==spontaneous== 形成听觉对比。",
          "**失爆处理**：`tight-knit` 中的第一个 `/t/` 做不完全爆破（舌尖抵住上齿龈停顿微瞬再发 `knit`），切忌读成生硬的 `tight-uh knit`。"
        ]
      },
      "extensions": [
        { "key": "Part 3 辩证句首", "val": "==To a large extent, yes.== / ==That said, ...== / ==I'd say it depends on whether...==" }
      ],
      "tags": ["Part 3", "远程办公", "职场社交", "辩证结构"]
    }
  ],
  "knowledge": [
    {
      "id": "KB-S-99",
      "module": "speaking",
      "title": "Part 3 辩证与让步高频口语衔接词",
      "subtitle": "拒绝生硬作文连接词，用母语者真实的口语转折提升 Fluency & Coherence",
      "type": "table",
      "headers": ["功能场景", "避免书面/模板腔", "Band 8.0+ 自然口语", "口语节奏提示"],
      "colTypes": ["key", "muted", "good", "normal"],
      "rows": [
        ["温和转折让步", "~~However, on the other hand,~~", "==That said, / Having said that,==", "说完短停 0.3 秒，语调微扬再引出反面视角"],
        ["分层讨论人群", "~~Firstly... Secondly...~~", "==For someone just starting out, ... whereas for...==", "用具体角色代替机械编号，显著降低背诵感"],
        ["不把话说满", "~~It is definitely true that~~", "==To a large extent, / More often than not,==", "展现客观思考深度，契合 Part 3 评分标准"]
      ]
    }
  ]
}
```
