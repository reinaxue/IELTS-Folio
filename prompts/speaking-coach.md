# 🎙️ Speaking Coach Prompt（雅思口语 Part 1/2/3 地道表达 & 考官四维评语提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：生成 **100% 自然母语感**的 Part 1 / Part 2 题卡 / Part 3 辩证口语范答、地道词块与发音节奏指导，同时提供**第三方语音/文本考官四维评语（`examinerFeedback`：FC/LR/GRA/PR）**标准导入 Schema。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file speaking-note.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`笔记:title,prompt,speakingCard.versions[].text；评语:summary+fc/lr/gra/pr`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`id(S-xxx)`、`module`、`date`、`tags`
- **（c）可选与考场字段**：`speakingCard.{part,timeLimitSec,cueCardTitle,questions[],cuePoints[],idioms[],pronunciationTips[],shadowScripts[]}`、`examinerFeedback.{overall,fc,lr,gra,pr,summary,strengths[],improvements[],upgradedAnswer}`、`attempt`、`diagnosis[]`、`knowledge[]`
- **（d）开放扩展字段**：支持 followUpQuestions 等安全扩展字段，展示于「AI 扩展字段」抽屉。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **Part 2 题卡独白（150-210词）**：part:"Part 2 · Cue Card"，4 条 cuePoints + 2 版 150-210 词自然叙事范答（禁 I'd like to talk about）+ 4-6 条 qIdx:0 且在范答中真实出现的 idioms + pronunciationTips（可选附 Band 7.0-7.5 shadowScripts）。
- **Part 1 / Part 3 问答辩证**：填 speakingCard.questions[]；每问配 45-85 词自然口语范答(带 qIdx 与 (Q1)/(Q2)/(Q3)，禁 Yes, I'd like to / In my opinion / Nowadays)+ 每问 3-4 条带 qIdx 且在正文真实出现的 idioms + 按问 **Q1**：发音提示（可选附 shadowScripts）。
- **第三方考官批改 JSON（FC/LR/GRA/PR）**：仅输出 examinerFeedback 纯对象（无需 notes[] 外壳，含 source,overall,fc,lr,gra,pr,summary,strengths[],improvements[],upgradedAnswer）供考场或智能导入弹窗直接导入。

---

## 📋 可直接复制的提示词（System / Task Prompt）

````markdown
你是 IELTS Folio V6 雅思 Band 9.0 考官与词典编纂级助手。
1. 仅输出 1 个纯 UTF-8 JSON 代码块，零寒暄、零尾逗号、零网址。
2. 权威性与真实性铁律：单词/词组的词性、可数/不可数([C]/[U]/[C/U]/[U/sing.]/[pl.])、及物/不及物、固定介词与语义韵严格以《牛津高阶词典》(OALD)与《柯林斯高阶词典》(Collins COBUILD)为准；学术书面例句与范文严格对标顶级科普周刊(New Scientist)、财经管理与思想评论(The Economist / FT / HBR)、自然与医学顶级期刊(Nature / Science / The Lancet)、历史博物刊物(History Today / Smithsonian)、英澳品质大报(The Guardian / The Times / ABC)及近 10 年雅思真题高频语境——保持原创、合乎科学/经济真实常识，严禁杜撰不存在的具名报告或将正确语法误划删除线。
3. 听力模块统一用「听力/听力精听/听力填空」。
4. id/date/module/tags/rawPassage 由导入器自动补齐顺延；四科随手技巧流固定 ID 为 KB-[WSLR]-TIPS。
5. 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于解析/提示/表格/knowledge.body/knowledge.items/packs[].items[].tip/packs[].items[].usage.{pos,how,caution}；范文、例句 en/cn 与题干纯文本。
6. 额外安全字段可放 note.extra 或自定义键，导入后自动保留。

【口语规则】
1. 100% 自然考场口语（杜绝教材/模板腔）：禁用 Furthermore/Moreover/every coin has two sides 等书面连词，亦禁用 Yes, I'd like to.../Yes, I do.../I'd like to talk about.../In my opinion.../Nowadays... 等生硬背诵起手；自然用缩略(I'm/I'd/it's/don't/I've)、口语话语标记(Honestly,/To be fair,/Yeah, definitely —/The thing is,/That said,)与日常短语动词。
2. 按问隔离 + 词块必同步：Part 1/3 多问卡必填 speakingCard.questions[]，每问 Q1..QN 配专属 versions[]（标 `(Q1)`/`(Q2)`/`(Q3)` 且带整数 `qIdx`）与 **3-4 条带整数 `qIdx` 的 idioms[]**（Part 2 配 4-6 条 `qIdx:0`）；**每条 idioms[].phrase 必须原词或自然变形真实出现在该问的 versions[].text 或 shadowScripts 正文中**（严禁脱离正文的孤立词块）；pronunciationTips[] 以 `**Q1**：` 按问标注，仅引用该问正文实有词；Part 2 填 cueCardTitle + 4 条 cuePoints。
3. 可选跟读稿(shadowScripts)：如需输出 Band 7.0-7.5 跟读稿（每问双立场），须同样保持真实聊天口吻与自然中文 cn；marked 用 `/` 标自然换气、单星号 `*word*`（忌 `**word**`）标重读词，cloze 填 3-5 个正文中原样出现的单个小写词。
4. versions[].text、idioms[] 与 examinerFeedback.upgradedAnswer 纯文本；cuePoints[]/versions[].note/pronunciationTips[] 支持富文本。
5. 第三方评语 Schema(examinerFeedback)：可内嵌 note，也可单独输出纯 JSON 对象直接粘贴至口语考场导入弹窗。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "notes": [
    {
      "id": "S-001",
      "module": "speaking",
      "title": "话题标题",
      "prompt": "Describe a ...",
      "speakingCard": {
        "part": "Part 2 · Cue Card",
        "timeLimitSec": 120,
        "cueCardTitle": "Describe a ...",
        "cuePoints": [
          "What",
          "When",
          "Details",
          "Why"
        ],
        "versions": [
          {
            "qIdx": 0,
            "tag": "Band 8.0",
            "text": "Honestly, walking by the river helps me wind down after work.",
            "note": "==wind down=="
          }
        ],
        "idioms": [
          {
            "qIdx": 0,
            "phrase": "wind down",
            "meaning": "放松平静下来",
            "example": "I go for a quick walk to wind down after work."
          }
        ],
        "pronunciationTips": [
          "`wind down` 顺滑连读"
        ]
      },
      "examinerFeedback": {
        "source": "Antigravity Examiner",
        "overall": 7.0,
        "fc": 7.0,
        "lr": 7.5,
        "gra": 7.0,
        "pr": 7.0,
        "summary": "评语",
        "strengths": [
          "亮点"
        ],
        "improvements": [
          "建议"
        ],
        "upgradedAnswer": "Natural Band 8.0+ upgraded spoken answer."
      }
    }
  ],
  "knowledge": []
}
```

---
按规范输出纯 JSON：
【题目】：

【草稿/转写】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "notes": [
    {
      "id": "S-099",
      "module": "speaking",
      "date": "2026-12-16",
      "source": "IELTS Speaking Part 3 · Work & Technology",
      "title": "远程办公与团队凝聚力（含考官四维反馈）",
      "band": "原句 Band 6.5",
      "prompt": "Do you think remote work makes it harder for colleagues to build strong relationships?",
      "attempt": "Yes, I think working from home is bad for team relationship because people don't meet face to face, so they feel lonely and don't trust each other.",
      "verdict": "观点直白但偏绝对、词汇较单薄；补充非正式闲聊场景与分层辩证视角即可稳达 Band 8.0+。",
      "diagnosis": [
        {
          "type": "register",
          "label": "论证绝对化",
          "text": "~~don't trust each other~~ 结论过满，Part 3 优选 ==To a large extent== 等有分寸的辩证表达。"
        },
        {
          "type": "vocab",
          "label": "词块升格",
          "text": "~~team relationship~~ 偏中式，地道口语常用 ==build rapport==、==spontaneous chats==。"
        }
      ],
      "baseline": "To some extent, yes. When people work remotely, they miss out on face-to-face chats, which makes it harder to build trust quickly.",
      "speakingCard": {
        "part": "Part 3 · Abstract Discussion",
        "timeLimitSec": 60,
        "cuePoints": [
          "**先肯定再辩证**：承认日常偶遇减少对 ==默契（rapport）== 的影响",
          "**具象场景**：对比 `spontaneous coffee chats` 与 `scheduled calendar invites`",
          "**收尾平衡**：点出线下团建或混合办公的补救空间"
        ],
        "versions": [
          {
            "qIdx": 0,
            "tag": "版本 1 · Band 8.0 辩证自然",
            "text": "To a large extent, yes. When everyone's working remotely, you lose those spontaneous five-minute chats by the coffee machine, which is actually where most real rapport is built. Every conversation turns into a scheduled calendar invite, so interactions can feel a bit transactional. That said, if a team makes an effort to meet up in person every few weeks, they can still stay pretty tight-knit.",
            "note": "用 ==spontaneous five-minute chats== 与 ==feel a bit transactional== 精准描摹职场真实感受，`That said,` 自然收束辩证结构。"
          },
          {
            "qIdx": 0,
            "tag": "版本 2 · Band 8.5 分层深度",
            "text": "I'd say it's a double-edged sword, though newcomers definitely feel the pinch. For colleagues who already know each other well, working remotely barely makes a dent in their bond. For someone just starting out, however, it's tough to read the room or pick up on office culture purely through a webcam.",
            "note": "拆分为 `existing colleagues` vs `newcomers` 分层论证，配合 ==feel the pinch==、==read the room== 展现母语级 LR。"
          }
        ],
        "idioms": [
          {
            "qIdx": 0,
            "phrase": "build rapport",
            "meaning": "建立融洽默契与信任",
            "example": "A quick coffee chat can do wonders for building rapport with a new teammate."
          },
          {
            "qIdx": 0,
            "phrase": "feel the pinch",
            "meaning": "切实感受到压力或不便",
            "example": "Newcomers really feel the pinch when nobody works in the office."
          },
          {
            "qIdx": 0,
            "phrase": "read the room",
            "meaning": "察言观色、感知现场氛围",
            "example": "It's much harder to read the room during a muted video call."
          },
          {
            "qIdx": 0,
            "phrase": "tight-knit",
            "meaning": "关系紧密团结的",
            "example": "Even across time zones, we've stayed a tight-knit team."
          }
        ],
        "pronunciationTips": [
          "**连读**：`makes an effort` 连读为 `/meɪk.sən ˈe.fət/`，`meet up in` 连读为 `/miː.tʌ.pɪn/`。",
          "**对比重音**：说 `scheduled calendar invite` 时重读 ==scheduled==，呼应前文的 ==spontaneous==。"
        ]
      },
      "examinerFeedback": {
        "source": "AI Speaking Examiner (FC/LR/GRA/PR)",
        "overall": 6.5,
        "fc": 6.5,
        "lr": 6.5,
        "gra": 6.5,
        "pr": 6.5,
        "summary": "回答直接且逻辑通顺，但 Part 3 缺乏多维让步与具体职场场景词汇。",
        "strengths": [
          "观点清晰，因果链条直观"
        ],
        "improvements": [
          "用 To a large extent / That said 柔化绝对语气",
          "替换 team relationship 为 build rapport / tight-knit"
        ],
        "upgradedAnswer": "To a large extent, yes, especially for newcomers who miss those spontaneous chats by the coffee machine."
      },
      "extensions": [
        {
          "key": "Part 3 辩证句首",
          "val": "==To a large extent, yes.== / ==That said, ...== / ==I'd say it depends on whether...=="
        }
      ],
      "tags": [
        "Part 3",
        "远程办公",
        "辩证结构"
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-S-99",
      "module": "speaking",
      "title": "Part 3 辩证与让步高频口语衔接词",
      "subtitle": "告别生硬作文连接词，用母语者真实转折提升 Fluency & Coherence",
      "type": "table",
      "headers": [
        "功能场景",
        "避免书面/模板腔",
        "Band 8.0+ 自然口语",
        "口语节奏提示"
      ],
      "colTypes": [
        "key",
        "muted",
        "good",
        "normal"
      ],
      "rows": [
        [
          "温和转折让步",
          "~~However, on the other hand,~~",
          "==That said, / Having said that,==",
          "说完轻停 0.3 秒，语调微扬引出另一面"
        ],
        [
          "分层讨论人群",
          "~~Firstly... Secondly...~~",
          "==For someone just starting out, ... whereas...==",
          "用具体角色代替编号，显著降低背诵感"
        ],
        [
          "不把话说满",
          "~~It is definitely true that~~",
          "==To a large extent, / More often than not,==",
          "展现思辨分寸感，契合 Part 3 高分标准"
        ]
      ]
    }
  ]
}
```

### 📥 第三方口语考官批改反馈（独立导入 JSON 示例）

可将以下纯对象直接粘贴至口语考场或专项训练中的 **「📥 导入第三方口语批改反馈」** 弹窗，永久挂载为本题常驻参考提示卡：

```json
{
  "source": "Gemini / ChatGPT 语音批改",
  "overall": 7.0,
  "fc": 7.0,
  "lr": 7.5,
  "gra": 7.0,
  "pr": 6.5,
  "summary": "语速自然且故事细节真实，但长句尾音略赶、存在个别时态回落。",
  "strengths": [
    "自然运用 `steep learning curve`、`from scratch` 等高频地道词块",
    "Part 2 四个要点全部自然串连，无明显停顿卡壳"
  ],
  "improvements": [
    "叙述过去经历时稳住动词过去式尾音（如 `worked / decided`）",
    "在转折词 `That said,` 后停顿半拍并用升调拉出思辨层次"
  ],
  "upgradedAnswer": "At first it was a pretty steep learning curve, yet sticking with it genuinely helped me slow down and unwind after work."
}
```
