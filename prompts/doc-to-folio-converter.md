# 🔄 Doc-to-Folio Converter Prompt（任意学习文档无损转 IELTS Folio JSON 提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：将任意格式的课堂笔记、PDF 文本、Word/Notion 讲义、外教长评语一次性无损转换为标准 `{notes, knowledge, packs}` JSON，自动路由至写作/阅读/听力/口语四大模块，并将额外洞见保留在 `extra` 抽屉中。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file converted-folio.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`至少含 notes/knowledge/packs 之一，每条标注英文 module`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`id(冲突顺延)`、`date`、`rawPassage`、`tags`
- **（c）可选与考场字段**：`notes/knowledge/packs 混包`、`knowledge 四类型(tips/note/rules/table)+tags/pinned/source`、`所有考场字段(wordLimit/minWords/timeLimitSec/taskType/kind/mcqItems/examinerFeedback)`
- **（d）开放扩展字段**：无法归入固定字段的洞见放入 note.extra，零信息丢失。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **混合笔记自动分流四科**：按内容路由 writing/reading/listening/speaking，同时输出 notes/knowledge/packs。
- **阅读讲义转解剖卡 + 词表**：错题转 readingAnatomy，生词与替换提取至 KB-R 或 PK-R。
- **老师/AI 长评语转笔记 + 评分卡**：保留原题、attempt、diagnosis、范文与 examinerFeedback；额外洞见放 extra。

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

【文档转换规则】
1. 每条必标英文 module(writing|reading|listening|speaking)。
2. title/prompt 清晰还原原题，便于相似度查重守卫识别。
3. 护栏：听力 ___==blanks；阅读 anchors/refs 在 relations 存在；KB table 列数一致；KB tips 用 KB-[WSLR]-TIPS 且每条含非空 id/text；KB note 含非空 body；packs[].items 非空。
4. 额外洞见放 note.extra，绝不丢弃。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "notes": [
    {
      "id": "W-001",
      "module": "writing",
      "title": "文档笔记",
      "prompt": "原题",
      "writingVersions": [
        {
          "tag": "Band 8.0",
          "text": "Model.",
          "note": "要点"
        }
      ],
      "extra": {
        "note": "补充"
      }
    }
  ],
  "knowledge": [
    {
      "id": "KB-W-01",
      "module": "writing",
      "title": "规律表",
      "type": "table",
      "headers": [
        "点",
        "优",
        "避"
      ],
      "colTypes": [
        "key",
        "good",
        "muted"
      ],
      "rows": [
        [
          "搭配",
          "==优==",
          "~~错~~"
        ]
      ]
    }
  ],
  "packs": [
    {
      "id": "PK-R-01",
      "module": "reading",
      "tier": "T2",
      "tierLabel": "冲 7.5 核心提分词",
      "part": "Part 1",
      "title": "生词包",
      "items": [
        {
          "w": "ubiquitous",
          "m": "无处不在的",
          "k": "word",
          "t": "T2",
          "tip": "替换 `everywhere`"
        }
      ]
    }
  ]
}
```

---
将原始文档无损转为 IELTS Folio V5 纯 JSON：
【原始文档】：

【偏好】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "notes": [
    {
      "id": "W-098",
      "module": "writing",
      "date": "2026-12-16",
      "source": "课堂笔记文档智能转换",
      "taskType": "sentence",
      "title": "公共交通投入与私家车依赖",
      "prompt": "政府应优先建设高效公共交通以降低私家车依赖。",
      "writingVersions": [
        {
          "tag": "Band 8.0 学术改写",
          "text": "Governments ought to prioritize investment in reliable public transit systems to curb over-reliance on private vehicles.",
          "note": "用 ==prioritize investment in== 与 ==curb over-reliance on== 打造紧凑因果链。"
        }
      ],
      "extra": {
        "docSourceNote": "原课堂文档还提到可配合伦敦拥堵费（congestion charge）作为具体例证。"
      },
      "tags": [
        "公共交通",
        "文档转换"
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-L-98",
      "module": "listening",
      "title": "文档提炼：听力单复数自检清单",
      "type": "rules",
      "items": [
        {
          "tone": "good",
          "text": "空前无 `a/an/the` 的可数名词，优先核对 ==复数 -s==。"
        },
        {
          "tone": "muted",
          "text": "注意不可数陷阱：~~accommodations~~、~~luggages~~、~~equipments~~ 均不加 s。"
        }
      ]
    }
  ],
  "packs": [
    {
      "id": "PK-R-99",
      "module": "reading",
      "tier": "T2",
      "tierLabel": "冲 7.5 核心提分词",
      "part": "Part 1",
      "title": "文档提炼：阅读高频同义替换词包",
      "items": [
        {
          "w": "ubiquitous",
          "m": "无处不在的、普遍存在的",
          "k": "word",
          "t": "T2",
          "f": "高频",
          "src": "课堂文档",
          "tip": "阅读中高频替换 `everywhere / very common`，近义 ==prevalent=="
        }
      ]
    }
  ]
}
```
