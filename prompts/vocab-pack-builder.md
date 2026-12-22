# 📦 Vocab Pack & KB Builder Prompt（雅思 T1–T4 分级词包 & 核心知识表生成提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：将任意生词清单、错词表或主题词汇自动分级为 **T1–T4 分级词包（`PK-[WSLR]-xx`）**与**核心归纳表（`KB-[WSLR]-xx`）**，支持每条词汇 `tip` 行内富文本标注拼写/搭配要点，也可配合网页导入器使用极简 Markdown 表格。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file vocab-pack.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`packs:module,tier(T1-T4),tierLabel,part,title,items[{w,m,k,t}]`、`knowledge:module,title,type,headers+rows或items`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`packs[].id(PK-X-xx)`、`knowledge[].id(KB-X-xx)`、`k(按空格推断)`
- **（c）可选与考场字段**：`subtitle`、`items[].f`、`items[].src`、`items[].tip(支持富文本!)`、`items[].usage({pos,how,caution,examples[{tag,en,cn}]})`、`colTypes`
- **（d）开放扩展字段**：packs[].items[].tip 与 items[].usage.{pos,how,caution} 完全支持 ==高光==/~~避坑~~/`代码`/**加粗**；w/m/f/src/examples[].en,cn 为纯文本。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **T1–T4 分级词包（packs[]）**：输出 {"packs":[...]} 路由至四科，标 T1-T4；T1-T3 每包 15-25 条，T4 最多 40 条。
- **核心归纳表（KB table/rules）**：输出 {"knowledge":[...]}，headers/colTypes/rows 列数一致；阅读表高频核心义放第 2 列(good)。
- **极简 Markdown 表格（免 JSON）**：直接输出纯 Markdown 表格（严禁输出 JSON），列头为 `| Word | Meaning | Kind | Tier | Tip |`（Kind 填 word/phrase，Tier 填 T1–T4，Tip 支持富文本），网页导入器按表头自动无偏移转换。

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

【词包与知识表规则】
1. 词典权威基准：词条拼写、词性、可数性([C]/[U]/[C/U]/[U/sing.]/[pl.])、及物/不及物与固定介词严格核对《牛津高阶词典》(OALD)与《柯林斯词典》(Collins COBUILD)，区分语法对错与语域高低，严禁误标。
2. 真实权威例句标准：若附写作 `items[].usage`（pos 常见位置 / how 如何使用 / caution 避坑 / examples[{tag,en,cn}]），例句须对标 The Economist、New Scientist、Nature、Science、The Lancet、HBR、History Today、The Guardian/FT/ABC 及近 10 年雅思真题真实高频语境；Task 1 例句须明确图表语境（如 According to the chart...），Task 2 例句须合乎真实科学/经济学常识，严禁杜撰虚假调查报告，坚持 100% 原创无版权风险。
3. 分级与切片：T1(冲7.0必稳/极高频)、T2(冲7.5核心/高频)、T3(冲8.0+高阶/高阶精准)、T4(阅读拓展/拓展认知)；T1–T3 每包 20–25 条，T4 最多 40 条。
4. KB table：`headers`、`colTypes(key|normal|good|muted)`、`rows[]` 列数严格一致。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "packs": [
    {
      "id": "PK-W-01",
      "module": "writing",
      "tier": "T2",
      "tierLabel": "冲 7.5 核心提分词",
      "part": "Part 1",
      "title": "环保搭配",
      "items": [
        {
          "w": "curb emissions",
          "m": "抑制排放",
          "k": "phrase",
          "t": "T2",
          "f": "高频",
          "tip": "替代 ~~cut down~~，搭配 ==impose a tax=="
        }
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-R-01",
      "module": "reading",
      "title": "同义替换表",
      "type": "table",
      "headers": [
        "词汇",
        "高频核心义",
        "语境义",
        "搭配"
      ],
      "colTypes": [
        "key",
        "good",
        "normal",
        "muted"
      ],
      "rows": [
        [
          "curb (v.)",
          "==抑制==",
          "路缘",
          "`curb demand`"
        ]
      ]
    }
  ]
}
```

---
按规范生成分级词包与知识表纯 JSON：
【清单/主题】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "packs": [
    {
      "id": "PK-W-99",
      "module": "writing",
      "tier": "T2",
      "tierLabel": "冲 7.5 核心提分词",
      "part": "Part 1",
      "title": "公共政策与环保高频搭配包（示例）",
      "subtitle": "覆盖 Task 2 政府、基建与环保核心动词搭配，tip 支持行内富文本",
      "items": [
        {
          "w": "curb carbon emissions",
          "m": "抑制/削减碳排放",
          "k": "phrase",
          "t": "T2",
          "f": "高频",
          "src": "主题词包",
          "tip": "替代口语 ~~cut down emissions~~，常搭配 ==impose a carbon tax=="
        },
        {
          "w": "alleviate traffic congestion",
          "m": "缓解交通拥堵",
          "k": "phrase",
          "t": "T2",
          "f": "高频",
          "src": "主题词包",
          "tip": "`congestion` 不可数，替代 ~~traffic jam~~；注意 `alleviate` **双 l**"
        },
        {
          "w": "prioritize investment in",
          "m": "优先投资于……",
          "k": "phrase",
          "t": "T2",
          "f": "高频",
          "src": "主题词包",
          "tip": "政策建议段高频：`prioritize investment in ==public transit infrastructure==`"
        }
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-W-98",
      "module": "writing",
      "title": "环保与基建高阶替换对照表",
      "subtitle": "快速把 Band 6.0 通用词替换为 Band 8.0 学术词块",
      "type": "table",
      "headers": [
        "低阶常见词",
        "Band 8.0+ 学术替换",
        "典型用法"
      ],
      "colTypes": [
        "muted",
        "good",
        "normal"
      ],
      "rows": [
        [
          "~~solve the problem~~",
          "==mitigate / address the issue==",
          "`mitigate urban air pollution`"
        ],
        [
          "~~spend money on~~",
          "==allocate funding to / channel capital into==",
          "`allocate public funding to rail networks`"
        ]
      ]
    }
  ]
}
```
