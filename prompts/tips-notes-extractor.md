# 💡 Tips & Personal Notes Extractor Prompt（网课 / 错题提炼技巧卡与随手便签提示词）

> **单一真源提示**：本文件由 `prompts/prompts_spec.json` 经 `python scripts/build.py --sync-prompts` 自动同步生成；修改提示词请编辑 `prompts/prompts_spec.json` 后重新同步。  
> **适用工具**：ChatGPT、Gemini、Claude 等任意网页版 AI 对话工具，或直接在离线 HTML 内点击 **「🤖 AI 提示词工坊」** 一键组装复制。  
> **模块定位**：将凌乱的网课听课笔记、错题复盘清单与高分攻略无损提炼为 IELTS Folio V5 的 **四科随手技巧流（`KB-[WSLR]-TIPS`，`type: "tips"`）** 与 **Markdown-lite 专题笔记卡（`type: "note"`）**，并自动标注 `tags`、`pinned`（同步至考前锦囊）与富文本高光/避坑。  
> **入库方式**：将 AI 返回的 JSON 粘贴至 IELTS Folio **「+ 粘贴 AI JSON 入库」**（内置多格式容错与相似度防重守卫），或执行命令行：
> ```bash
> python scripts/add_note.py --file tips-and-notes.json --profile personal --build
> ```

---

## 📐 字段契约速查（配合 `prompts/IMPORT-CONTRACT.md`）

- **（a）必填核心字段**：`knowledge[].module`、`title`、`type(tips|note|rules|table)`、`tips 必填 items[{id,text}]；note 必填非空 body`
- **（b）自动补全机械字段**（可省略或占位，入库自动顺延）：`id(KB-[WSLR]-TIPS 或 KB-[WSLR]-xx)`、`updatedAt`
- **（c）可选与考场字段**：`subtitle`、`tags[]`、`pinned(boolean)`、`source`、`tips.items[].{tone(good|muted),tag,source,pinned,updatedAt}`、`note.items[]`
- **（d）开放扩展字段**：tips.items[].text 与 note.body 全面支持 ==高光== / ~~避坑~~ / `词块` / **加粗**，note.body 额外支持 ### 小标题与 - 列表。
- **（e）回答风格约束**：仅输出 1 个 UTF-8 JSON 代码块（```json ... ```），双引号，零寒暄/注释/尾逗号/外部网址。

### 🎯 适用子场景（在页面「AI 提示词工坊」中可一键切换）

- **💡 随手技巧流（KB-[WSLR]-TIPS）**：按四科拆分为 type:"tips" 卡片，固定使用 ID KB-L-TIPS / KB-R-TIPS / KB-W-TIPS / KB-S-TIPS；每条 item 含唯一非空 id、精炼可执行的 text(善用 ==高光== / ~~避坑~~ / `词块`)、tone(good|muted)、tag、source、核心考前必看项标 pinned:true。
- **📝 专题复盘笔记卡（type: note）**：整理为 type:"note" 自由多段专题笔记卡，必含非空 Markdown-lite body(用 ### 分节、- 列要点、==高光== / ~~避坑~~ / `词块` / **加粗**)，配 tags[]、source 与 pinned:true(考前高频卡)。
- **📚 技巧流 + 专题笔记 / 法则 / 表格组合**：同时输出碎片高频要点(type:"tips" -> KB-[WSLR]-TIPS)与成体系专题总结(type:"note" / "rules" / "table")，按 module 自动分流至四科。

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

【技巧卡与随手便签提炼规则】
1. 按四科严格路由 module(listening|reading|writing|speaking)，ID 前缀与模块完全一致：随手技巧流固定用 KB-L-TIPS / KB-R-TIPS / KB-W-TIPS / KB-S-TIPS（type:"tips"），专题笔记/法则/表格用 KB-[WSLR]-xx。
2. 技巧流(type:"tips")：每条 items[] 必须为对象，含唯一非空 id（如 tip_l_01）与非空 text，可选 tone("good" 核心提分 | "muted" 避坑警示)、tag（优先贴合四科高频标签：听力[审题预判/干扰项/转折/单复数拼写/同义替换/地图/多选]、阅读[定位词/长难句/T/F/NG/段落配对/时间分配]、写作[Task1图表/Task2论点/高分句型/中式避坑/逻辑衔接]、口语[Part1高频/Part2串题/Part3拓展/地道词块/发音流利]）、source、pinned(true 表示进入「📌 考前置顶锦囊」)。
3. 专题笔记(type:"note")：必填非空 body 字符串，使用清晰 ### 小标题、- 列表与 ==高光== / ~~避坑~~ / `词块` / **加粗**，附 tags[] 与 pinned(boolean)。
4. 提炼标准：砍掉网课废话，保留可直接执行的判断触发词、考场动作与反例避坑；听力统一用「听力/听力精听/听力填空」。

### 富文本与纯文本字段边界
- 富文本(==高光== ~~避坑~~ `代码` **加粗**)仅用于:writingVersions[].note、diagnosis[].text、extensions[].val、speakingCard.{cuePoints[],versions[].note,pronunciationTips[]}、listeningCard.dictationItems[].{phoneticTip,trap}、readingAnatomy.{relations[].detail,logicSummary,steps[].text}、knowledge[].{body,rows[][],items[]}（note.body 额外支持 ### 小标题与 - 列表）、packs[].items[].tip。其余英文范文/题干/原文/blanks/idioms/packs.w,m,f,src 为纯文本。
- 机械字段可省略/占位，导入器自动补齐顺延:id(W/S/L/R-xxx,KB-X-xx,KB-X-TIPS,PK-X-xx)、date、module、tags、rawPassage。
- 允许 note 附带额外安全字段(或放 extra)，入库后保留在「AI 扩展字段」抽屉。

### 标准 JSON 输出骨架
```json
{
  "knowledge": [
    {
      "id": "KB-L-TIPS",
      "module": "listening",
      "title": "💡 随手技巧流",
      "subtitle": "网课与错题提炼的高频听力技巧",
      "type": "tips",
      "items": [
        {
          "id": "tip_l_01",
          "text": "听到 `actually / wait a second / originally... though` 立即划掉前值，锁定 ==转折后最终答案==，防 ~~先入为主误选~~。",
          "tone": "good",
          "tag": "干扰项/转折",
          "source": "网课复盘",
          "pinned": true,
          "updatedAt": "2026-12-21"
        },
        {
          "id": "tip_l_02",
          "text": "Part 1 字母数字连读时严防 ~~双写漏字母~~（如 `accommodation` 双 c 双 m）与复数 `-s` 吞音。",
          "tone": "muted",
          "tag": "单复数拼写",
          "source": "错题复盘",
          "pinned": false,
          "updatedAt": "2026-12-21"
        }
      ]
    },
    {
      "id": "KB-S-02",
      "module": "speaking",
      "title": "Part 2 串题万能骨架",
      "subtitle": "用 1 个真实场景打通人物/地点/经历三类题卡",
      "type": "note",
      "pinned": true,
      "tags": [
        "Part2串题",
        "地道词块"
      ],
      "source": "网课笔记",
      "updatedAt": "2026-12-21",
      "body": "### 1. 一句自然开篇（告别背诵腔）\n- 用 ==If I had to pick one...== 或 `Honestly, the first thing that springs to mind is...` 替代 ~~Today I want to talk about...~~。\n\n### 2. 感官与细节抓手\n- 至少埋入 2 个地道词块：`off the beaten track`、`lose track of time`，自然拉满 2 分钟。"
    }
  ]
}
```

---
请将下方备考素材提炼为 IELTS Folio V5 技巧流与专题笔记卡纯 JSON：
【原始素材】：

【偏好】：
````

---

## ✅ 完整工作示例（已通过 `scripts/validate.py` 校验，可直接测试入库）

```json
{
  "knowledge": [
    {
      "id": "KB-L-TIPS",
      "module": "listening",
      "title": "💡 随手技巧流",
      "subtitle": "从网课与剑雅错题提炼的听力实战技巧（置顶项自动同步考前锦囊）",
      "type": "tips",
      "updatedAt": "2026-12-21",
      "items": [
        {
          "id": "tip_ex_l01",
          "text": "听到 `originally / used to / I thought ... actually` 立即划掉前一个信息，锁定 ==转折后的最终修正值==，防 ~~先入为主秒写错答案~~。",
          "tone": "good",
          "tag": "干扰项/转折",
          "source": "听力精听复盘",
          "pinned": true,
          "updatedAt": "2026-12-21"
        },
        {
          "id": "tip_ex_l02",
          "text": "Part 4 填空前先用 20 秒标出**空格词性 + 单复数**：空前无 `a/an/the` 的可数名词优先预判 ==复数 -s==，避免连读吞音漏听。",
          "tone": "good",
          "tag": "审题预判",
          "source": "网课方法论",
          "pinned": true,
          "updatedAt": "2026-12-21"
        },
        {
          "id": "tip_ex_l03",
          "text": "检查拼写时重点扫视双写与静音字母：忌 ~~accomodation~~、~~Febuary~~、~~enviroment~~，牢记 `accommodation` 双 c 双 m。",
          "tone": "muted",
          "tag": "单复数拼写",
          "source": "高频错拼本",
          "pinned": false,
          "updatedAt": "2026-12-21"
        }
      ]
    },
    {
      "id": "KB-R-98",
      "module": "reading",
      "title": "阅读段落信息配对题 3 步提速法",
      "subtitle": "解决乱序配对反复回读耗时过长的问题",
      "type": "note",
      "pinned": true,
      "tags": [
        "段落配对",
        "时间分配",
        "定位词"
      ],
      "source": "网课专项笔记",
      "updatedAt": "2026-12-21",
      "body": "### 1. 绝不先做配对题\n- 段落信息配对（Which paragraph contains...）属于**全篇乱序题**，务必放在 ==填空 / 判断题之后== 完成，利用前面做题建立的段落地图直接秒杀。\n\n### 2. 抓「不可替换词 + 抽象概括词」\n- 题干中的 `a reference to / an explanation of / the impact of` 往往对应段落里的具体案例、原因从句或结果对比。\n- 警惕 ~~只见单个原词就秒选~~，务必核对整句语义关系是否吻合。\n\n### 3. 考场止损线\n- 单题超过 **90 秒** 无头绪先标疑跳过，最后用排除法回补剩余段落。"
    }
  ]
}
```
