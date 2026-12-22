# 🎧 Listening Prompt（雅思听力 [1][2] 填空 · 单选排雷 & 语音拼写陷阱提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：生成可直接在线盲填自测的 **`[1][2]` 编号交互式听力填空卡片**（支持 `wordLimit` 限制栏、离线朗读自动回填完整句、`mcqItems` 选择题干扰排雷、连读弱读音标解析与 `KB-L` 高频拼写雷达）。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file listening-note.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`title`、`prompt`、`listeningCard.dictationItems[](___数==blanks长)或 mcqItems[]`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`id(L-xxx)`、`module`、`date`、`tags`
- **（c）可选与考场字段**：`listeningCard.{section,audioHint,wordLimit,timeLimitSec,mcqItems[]}`、`attempt`、`diagnosis[]`、`extensions[]`、`knowledge[]`
- **（d）开放扩展字段**：支持额外安全字段，展示于「AI 扩展字段」抽屉。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **Part 1/4 交互填空（[1][2]+wordLimit）**：填 section、wordLimit、audioHint 与 dictationItems[]；严守 ___ 个数 == blanks 长度。
- **填空 + 单选组合**：同时输出 dictationItems[] 与 mcqItems[](options[{key,text,correct,why}],answer,tip)。
- **拼写陷阱 + KB-L 雷达表**：漏听/错拼放 attempt+diagnosis，附 KB-L-xx 拼写雷区表(colTypes:["key","good","muted"])。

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

【听力规则】
1. 术语统一用「听力 / 听力精听 / 听力填空」。
2. 占位硬校验：sentence 每个空用精确 3 个下划线 ___（前端渲染 [1][2] 框，朗读自动回填完整句）；___ 数必等于 blanks 长度！
3. 标明 wordLimit（如 WRITE ONE WORD ONLY）。
4. 选择题放 mcqItems[]，写清干扰项 why。
5. phoneticTip 写连读/失爆/弱读音标；trap 点明转折修正、复数 -s 与双写拼写。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "notes": [
    {
      "id": "L-001",
      "module": "listening",
      "title": "听力主题",
      "prompt": "完成 [1][2] 填空与单选",
      "listeningCard": {
        "section": "Part 4",
        "audioHint": "英澳口音",
        "wordLimit": "ONE WORD ONLY",
        "timeLimitSec": 300,
        "dictationItems": [
          {
            "sentence": "Early farms used ___ channels for ___.",
            "blanks": [
              "irrigation",
              "crops"
            ],
            "phoneticTip": "双 r 连读",
            "trap": "忌 ~~irigation~~"
          }
        ],
        "mcqItems": [
          {
            "id": "LMQ1",
            "question": "Reason?",
            "options": [
              {
                "key": "A",
                "text": "Wrong",
                "correct": false,
                "why": "干扰"
              },
              {
                "key": "B",
                "text": "Right",
                "correct": true,
                "why": "替换"
              }
            ],
            "answer": "B",
            "tip": "留意转折"
          }
        ]
      }
    }
  ],
  "knowledge": []
}
```

---
按规范生成听力交互卡片 JSON：
【原文与题目】：

【错听/错拼】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "notes": [
    {
      "id": "L-099",
      "module": "listening",
      "date": "2026-12-16",
      "source": "剑雅听力 Part 1 & Part 4 混合精听范例",
      "title": "住宿预订与海洋生态讲座（填空 + 单选组合）",
      "band": "重点：双写拼写 + 转折修正 + 复数弱音",
      "prompt": "按音频完成下方 [1][2] 编号填空与选择题，体验考场字数限制与语音陷阱解析。",
      "attempt": "accomodation / Febuary / coral reef",
      "verdict": "均属「听懂大意但拼写与复数细节丢分」，需通过盲拼与语法一致性预判彻底堵漏。",
      "diagnosis": [
        {
          "type": "vocab",
          "label": "双写漏字母",
          "text": "~~accomodation~~ 少写 `m`，牢记 ==a**cc**o**mm**odation==（双 c 双 m，不可数）。"
        },
        {
          "type": "grammar",
          "label": "复数尾音",
          "text": "无冠词可数名词泛指必用复数 ==coral reefs==，可用语法一致性兜底补全。"
        }
      ],
      "listeningCard": {
        "section": "Part 1 + Part 4 · 填空与单选精听",
        "audioHint": "英澳口音 · 重点盯防双写拼写、月份吞音与 self-correction 转折修正",
        "wordLimit": "WRITE NO MORE THAN TWO WORDS",
        "timeLimitSec": 300,
        "dictationItems": [
          {
            "sentence": "Student ___ on campus must be reserved before the end of ___.",
            "blanks": [
              "accommodation",
              "February"
            ],
            "phoneticTip": "`February` 英澳口语中第一个 `r` 常弱化（`/ˈfeb.ju.ə.ri/`），切勿按听感漏写 `r`。",
            "trap": "双 `c` 双 `m` ==accommodation==（不可数不加 s）；月份首字母大写勿写 ~~Febuary~~。"
          },
          {
            "sentence": "Rising ocean temperatures have severely damaged tropical ___ over the past two ___.",
            "blanks": [
              "coral reefs",
              "decades"
            ],
            "phoneticTip": "`coral reefs over` 中 `/s/` 与后元音连读，易误听为单数 `reef`。",
            "trap": "空前无 `a` 且后文有 `two`，两空均须保留复数 `-s`（==coral reefs== / ==decades==）。"
          }
        ],
        "mcqItems": [
          {
            "id": "LMQ1",
            "question": "Why did the laboratory postpone its official opening until Thursday?",
            "options": [
              {
                "key": "A",
                "text": "Equipment delivery arrived late",
                "correct": false,
                "why": "前文干扰：设备其实已提前送达。"
              },
              {
                "key": "B",
                "text": "Safety inspections took longer than planned",
                "correct": true,
                "why": "转折锁定：`originally Wednesday, though safety inspections pushed it back to Thursday`。"
              },
              {
                "key": "C",
                "text": "Several researchers were away at a conference",
                "correct": false,
                "why": "无中生有：音频未提及会议缺席。"
              }
            ],
            "answer": "B",
            "tip": "听到 `originally ... though` 立即舍弃旧日期，锁定转折后的真正原因。"
          }
        ]
      },
      "extensions": [
        {
          "key": "复数兜底原则",
          "val": "读题预判词性时，空前无 `a/an/the` 的可数名词大概率填 ==复数形式=="
        },
        {
          "key": "拼写红线",
          "val": "写完必扫视 ~~accomodation~~、~~Febuary~~、~~Wensday~~、~~goverment~~。",
          "muted": true
        }
      ],
      "tags": [
        "听力精听",
        "高频拼写",
        "转折干扰项",
        "Part 4"
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-L-99",
      "module": "listening",
      "title": "雅思听力高频拼写雷区雷达",
      "subtitle": "听懂却丢 0.5 分的头号杀手：双写字母、静音字母与不可数陷阱",
      "type": "table",
      "headers": [
        "标准拼写",
        "关键记忆锚点",
        "高频错误拼写（避坑）"
      ],
      "colTypes": [
        "key",
        "good",
        "muted"
      ],
      "rows": [
        [
          "accommodation",
          "==双 c 双 m==，不可数不加 s",
          "~~accomodation / accommodations~~"
        ],
        [
          "February",
          "第 4 个字母 ==r== 不可漏，首字母大写",
          "~~Febuary / Februry~~"
        ],
        [
          "Wednesday",
          "牢记 ==Wed-nes-day==，静音字母 `d` 不漏",
          "~~Wensday / Wendsday~~"
        ],
        [
          "questionnaire",
          "==双 n== + 法语词尾 `-aire`",
          "~~questionaire / questionnair~~"
        ]
      ]
    }
  ]
}
```
