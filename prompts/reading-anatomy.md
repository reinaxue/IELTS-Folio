# 📖 Reading Anatomy Prompt（雅思阅读全题型解剖 · 整段多题定位 & 高频词表提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：支持**雅思阅读全部题型**（T/F/NG、Y/N/NG、单选/多选、摘要填空与 `wordLimit`、标题/段落配对、长难句顺句翻译），全面支持**整段多题定位**（`paragraphSentences` + `subQuestions` + `kind: "drill"` 非考题过滤）与**高频核心义优先**阅读词汇表。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file reading-note.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`title`、`prompt`、`readingAnatomy.questionType`、`passageSegments 或 paragraphSentences+subQuestions`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`id(R-xxx)`、`module`、`date`、`rawPassage`、`tags`
- **（c）可选与考场字段**：`wordLimit`、`timeLimitSec`、`kind(question|drill)`、`paragraphTitle`、`paragraphSentences[]`、`subQuestions[]`、`options[]`、`statementSegments[]`、`relations[]`、`logicSummary`、`steps[]`、`knowledge[]`
- **（d）开放扩展字段**：支持同义替换对等扩展字段，展示于「AI 扩展字段」抽屉。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **单题全题型精解**：顶层填 questionType、wordLimit(填空)、answer、rawPassage、passageSegments、relations、logicSummary、steps；选择补 options[]。
- **整段多题（paragraphSentences）**：给 paragraphTitle+paragraphSentences[{id,num,text}]，真题放 subQuestions(kind:"question",targetSentenceIds,keywords,answer)；非考题精读标 kind:"drill"(如 S2Drill)。
- **长难句精读 + 高频词表**：questionType:"长难句顺句翻译",kind:"drill"，细拆 relations 并必附 KB-R-xx 高频优先词表。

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

【阅读规则】
1. questionType 标全题型(T/F/NG,Y/N/NG,MCQ,Gap-Fill,Headings,Matching,长难句)；填空必写 wordLimit。
2. role 仅限 plain/subj/verb/obj/mod/purp/conflict，拼接空格标点自然。
3. 双向绑定硬校验：anchors/refs 中所有 ID 必在同级 relations[].id 存在！目标标 anchors+anchorNum(①)，修饰/指代标 refs+refBadge(→①)。
4. 整段多题：paragraphSentences + subQuestions(targetSentenceIds 须存在)；考题 kind:"question"，补讲长难句 kind:"drill"。
5. KB-R 词表：colTypes:["key","good","normal","muted"]，第 2 列(good)必将高频核心义置顶。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "notes": [
    {
      "id": "R-001",
      "module": "reading",
      "title": "整段定位拆解",
      "prompt": "题干",
      "readingAnatomy": {
        "questionType": "Gap-Fill",
        "wordLimit": "ONE WORD ONLY",
        "paragraphTitle": "Para B",
        "paragraphSentences": [
          {
            "id": "S1",
            "num": "①",
            "text": "Sentence 1."
          }
        ],
        "subQuestions": [
          {
            "id": "Q1",
            "kind": "question",
            "label": "题1",
            "question": "Complete: ___",
            "answer": "word",
            "keywords": [
              {
                "word": "定位词",
                "match": "替换",
                "role": "替换"
              }
            ],
            "targetSentenceIds": [
              "S1"
            ],
            "highlightTerms": [
              "word"
            ],
            "locateTrace": [
              "步骤"
            ],
            "passageSegments": [
              {
                "role": "subj",
                "text": "S",
                "anchors": [
                  "r1"
                ],
                "anchorNum": "①"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "mod",
                "text": "m",
                "refs": [
                  "r1"
                ],
                "refBadge": "→①"
              }
            ],
            "relations": [
              {
                "id": "r1",
                "num": "①",
                "kind": "定语",
                "source": "m",
                "target": "S",
                "detail": "修饰 ==S=="
              }
            ],
            "logicSummary": "==铁证== -> **word**",
            "steps": [
              {
                "kind": "step",
                "text": "先主干"
              }
            ]
          },
          {
            "id": "S2Drill",
            "kind": "drill",
            "label": "精读",
            "question": "顺句拆解",
            "logicSummary": "解析"
          }
        ]
      }
    }
  ],
  "knowledge": []
}
```

---
按规范输出阅读解剖 JSON：
【原文与题干】：

【卡点】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "notes": [
    {
      "id": "R-099",
      "module": "reading",
      "date": "2026-12-16",
      "source": "IELTS Academic Reading · 整段定位 + 非考题精读范例",
      "title": "城市绿地降温机制（整段多题定位 + S2Drill 精读）",
      "band": "长难句 · 双重后置修饰 + 同位语指代",
      "prompt": "Read Paragraph A and answer Question 1 (T/F/NG) and Question 2 (Gap-Fill, ONE WORD ONLY).",
      "readingAnatomy": {
        "questionType": "整段混合 · T/F/NG + Gap-Fill",
        "wordLimit": "ONE WORD ONLY",
        "paragraphTitle": "Paragraph A · Urban Cooling Mechanisms",
        "paragraphSentences": [
          {
            "id": "S1",
            "num": "①",
            "text": "Urban parks, which absorb solar radiation throughout the afternoon, significantly lower surrounding street temperatures, a cooling effect that planners deliberately harness to curb summer energy demand rather than merely to shelter wildlife."
          },
          {
            "id": "S2",
            "num": "②",
            "text": "Districts lacking shade canopies often experience prolonged heatwaves that strain municipal electricity grids."
          }
        ],
        "subQuestions": [
          {
            "id": "Q1",
            "kind": "question",
            "label": "题 1 · 判断题 (T/F/NG)",
            "questionType": "判断题 · T/F/NG",
            "question": "City planners use urban parks primarily to shelter wildlife.",
            "answer": "FALSE",
            "keywords": [
              {
                "word": "primarily to shelter wildlife",
                "match": "to curb summer energy demand rather than merely to shelter wildlife",
                "role": "目的对比冲突"
              }
            ],
            "targetSentenceIds": [
              "S1"
            ],
            "highlightTerms": [
              "deliberately harness",
              "curb summer energy demand",
              "rather than merely to shelter wildlife"
            ],
            "locateTrace": [
              "1. 凭定位词 `wildlife` 与 `planners` 秒锁 ① 句后半段。",
              "2. 识别对比结构 `to A rather than merely to B`：首要目的为 A（抑制夏季能耗），B 为被否定的次要目的。"
            ],
            "rawPassage": "Urban parks, which absorb solar radiation throughout the afternoon, significantly lower surrounding street temperatures, a cooling effect that planners deliberately harness to curb summer energy demand rather than merely to shelter wildlife.",
            "passageSegments": [
              {
                "role": "subj",
                "text": "Urban parks",
                "anchors": [
                  "r1"
                ],
                "anchorNum": "①"
              },
              {
                "role": "plain",
                "text": ", "
              },
              {
                "role": "mod",
                "text": "which absorb solar radiation throughout the afternoon",
                "refs": [
                  "r1"
                ],
                "refBadge": "→①"
              },
              {
                "role": "plain",
                "text": ", "
              },
              {
                "role": "verb",
                "text": "significantly lower"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "obj",
                "text": "surrounding street temperatures"
              },
              {
                "role": "plain",
                "text": ", "
              },
              {
                "role": "mod",
                "text": "a cooling effect",
                "anchors": [
                  "r2"
                ],
                "anchorNum": "②"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "mod",
                "text": "that planners deliberately harness",
                "refs": [
                  "r2"
                ],
                "refBadge": "→②"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "purp",
                "text": "to curb summer energy demand rather than merely to shelter wildlife"
              },
              {
                "role": "plain",
                "text": "."
              }
            ],
            "statementSegments": [
              {
                "role": "subj",
                "text": "City planners"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "verb",
                "text": "use urban parks"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "conflict",
                "text": "primarily to shelter wildlife"
              },
              {
                "role": "plain",
                "text": "."
              }
            ],
            "relations": [
              {
                "id": "r1",
                "num": "①",
                "kind": "非限制性定语从句",
                "source": "which absorb solar radiation throughout the afternoon",
                "target": "Urban parks",
                "detail": "补充说明 ==Urban parks== 的吸热机理；抓主干时跳过两逗号之间，直连谓语 `lower`。"
              },
              {
                "id": "r2",
                "num": "②",
                "kind": "同位语 + 定语从句",
                "source": "that planners deliberately harness",
                "target": "a cooling effect",
                "detail": "`a cooling effect` 概括前句降温结果，`that` 修饰 ==a cooling effect==，引出核心目的 `to curb summer energy demand`。"
              }
            ],
            "logicSummary": "原文明确指出规划者刻意利用降温效应是为了 ==抑制夏季能耗==，而非 ~~仅仅庇护野生动物~~，与题干 `primarily` 直接矛盾 → **FALSE**。",
            "steps": [
              {
                "kind": "step",
                "text": "隐去 `mod` 成分直取主干：`Urban parks significantly lower surrounding street temperatures`。"
              },
              {
                "kind": "warn",
                "text": "警惕 `rather than` 陷阱：原文出现 `wildlife` 原词绝不代表 TRUE！"
              }
            ]
          },
          {
            "id": "Q2",
            "kind": "question",
            "label": "题 2 · 摘要填空 (ONE WORD)",
            "questionType": "摘要填空 · Gap-Fill",
            "wordLimit": "ONE WORD ONLY",
            "question": "Extended hot periods in unshaded areas put pressure on local ___ grids.",
            "answer": "electricity",
            "keywords": [
              {
                "word": "put pressure on",
                "match": "strain",
                "role": "同义替换"
              },
              {
                "word": "local ... grids",
                "match": "municipal electricity grids",
                "role": "词性定位"
              }
            ],
            "targetSentenceIds": [
              "S2"
            ],
            "highlightTerms": [
              "strain",
              "municipal electricity grids"
            ],
            "locateTrace": [
              "1. 凭 `grids` 定位 ② 句末尾 `municipal electricity grids`。",
              "2. `local` 替换 `municipal`，空内需单数名词修饰 `grids` → **electricity**。"
            ],
            "logicSummary": "`local` = ==municipal==、`put pressure on` = ==strain==，严格按 `ONE WORD ONLY` 填入 **electricity**。"
          },
          {
            "id": "S2Drill",
            "kind": "drill",
            "label": "长难句精读 · ②（非计分）",
            "question": "顺句精读 ② 句的分词后置定语与定语从句",
            "rawPassage": "Districts lacking shade canopies often experience prolonged heatwaves that strain municipal electricity grids.",
            "passageSegments": [
              {
                "role": "subj",
                "text": "Districts",
                "anchors": [
                  "d1"
                ],
                "anchorNum": "①"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "mod",
                "text": "lacking shade canopies",
                "refs": [
                  "d1"
                ],
                "refBadge": "→①"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "verb",
                "text": "often experience"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "obj",
                "text": "prolonged heatwaves",
                "anchors": [
                  "d2"
                ],
                "anchorNum": "②"
              },
              {
                "role": "plain",
                "text": " "
              },
              {
                "role": "mod",
                "text": "that strain municipal electricity grids",
                "refs": [
                  "d2"
                ],
                "refBadge": "→②"
              },
              {
                "role": "plain",
                "text": "."
              }
            ],
            "relations": [
              {
                "id": "d1",
                "num": "①",
                "kind": "现在分词后置定语",
                "source": "lacking shade canopies",
                "target": "Districts",
                "detail": "限定 ==Districts==（缺乏树冠遮荫的街区）。"
              },
              {
                "id": "d2",
                "num": "②",
                "kind": "定语从句",
                "source": "that strain municipal electricity grids",
                "target": "prolonged heatwaves",
                "detail": "说明 ==prolonged heatwaves== 的后果（使市政电网承压）。"
              }
            ],
            "logicSummary": "本项标为 `kind: \"drill\"`，考场刷题自动跳过，精析模式辅助巩固后置定语链。"
          }
        ]
      },
      "extensions": [
        {
          "key": "高频同义替换",
          "val": "`deliberately harness` = ==intentionally utilize==；`strain` = ==put pressure on=="
        }
      ],
      "tags": [
        "T/F/NG",
        "Gap-Fill",
        "整段定位",
        "后置定语"
      ]
    }
  ],
  "knowledge": [
    {
      "id": "KB-R-99",
      "module": "reading",
      "title": "阅读核心词汇表（高频核心义优先）",
      "subtitle": "先牢记最高频核心义与常用法，再补充语境引申义",
      "type": "table",
      "headers": [
        "词汇 / 词性",
        "高频核心义与常用法（优先记）",
        "阅读引申 / 语境义",
        "搭配与记忆锚点"
      ],
      "colTypes": [
        "key",
        "good",
        "normal",
        "muted"
      ],
      "rows": [
        [
          "harness (v.)",
          "==利用、开发（自然资源/力量）==：`harness solar energy / a cooling effect`",
          "给马套上挽具（本义，少考）",
          "常替换 `utilize / exploit`"
        ],
        [
          "curb (v.)",
          "==控制、抑制（不良趋势）==：`curb demand / emissions`",
          "路缘 (n.)",
          "高频搭配 `curb growth / spending`"
        ],
        [
          "strain (v./n.)",
          "==使承压、拉伤；压力==：`strain electricity grids`",
          "菌株、品种 (n.)",
          "同义替换 `put pressure on`"
        ]
      ]
    }
  ]
}
```
