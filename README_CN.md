<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/" title="点击直达 IELTS Folio V3 在线交互 Demo（免安装）">
    <img src="./assets/v3-live-preview.png" alt="IELTS Folio V3 — 点击打开在线交互 Demo" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><img src="https://img.shields.io/badge/%E2%96%B6%20%E7%AB%8B%E5%8D%B3%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C%20Demo%EF%BC%88%E5%85%8D%E5%AE%89%E8%A3%85%EF%BC%89-224d3c?style=for-the-badge" alt="立即在线体验 Demo" /></a>
  &nbsp;
  <a href="./README.md"><img src="https://img.shields.io/badge/English%20Docs-4a6b5d?style=for-the-badge" alt="English Docs" /></a>
  &nbsp;
  <a href="#-零基础上手流程图无需懂代码"><img src="https://img.shields.io/badge/%E2%9A%A1%200%E4%BB%A3%E7%A0%8110%E7%A7%92%E4%B8%8A%E6%89%8B-8a6432?style=for-the-badge" alt="零基础上手" /></a>
</p>

<p align="center">
  <strong>别再天天盯着自己的红字错句背书了。把 Band 8.0+ 放在第一眼——1:1 CD-IELTS 真卷考场 + 49,484 词离线大词典 + 局域网 HTTPS/PWA 实时同步 + 口语纯净听音评审 + 考期倒推与双层离线英/美/澳语音，全部装进一个零依赖的离线 HTML 文件里。</strong>
</p>

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/"><strong>🌐 在线交互 Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="./docs/USER_MANUAL.md"><strong>📘 完整使用手册</strong></a>
  &nbsp;·&nbsp;
  <a href="./README.md"><strong>📖 English Docs</strong></a>
  &nbsp;·&nbsp;
  <a href="#-实机交互演示点击直达在线-demo"><strong>🎬 实机动态演示</strong></a>
  &nbsp;·&nbsp;
  <a href="./prompts/"><strong>🤖 7 大 AI 提示词</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/reinaxue/IELTS-Folio/issues"><strong>💡 提建议</strong></a>
</p>

<p align="center">
  <a href="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml"><img src="https://github.com/reinaxue/IELTS-Folio/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy Demo" /></a>
  <a href="https://github.com/reinaxue/IELTS-Folio/stargazers"><img src="https://img.shields.io/github/stars/reinaxue/IELTS-Folio?style=flat&color=3d6b52" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/edition-V26.6%20%E5%85%A8%E9%97%AD%E7%8E%AF%E7%89%88-265446" alt="V26.6 全闭环版" />
  <img src="https://img.shields.io/badge/dependencies-zero-3d6b52" alt="零外部依赖" />
  <img src="https://img.shields.io/badge/output-single--file%20offline%20HTML-265446" alt="单文件离线 HTML" />
  <img src="https://img.shields.io/badge/CLI-Python%203%20stdlib-3d6073" alt="Python 3 标准库" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8a6432" alt="MIT License" /></a>
</p>

---

## ✨ 为什么做 IELTS Folio？

备考雅思时最容易踩的坑：错题本满屏红叉让你反倒背熟了自己的中式错句；AI 批改完的聊天记录 10 分钟后就淹没在窗口里；买了一堆机考刷题网站、背词 App 和录音工具，结果考前既不知道每天该刷多少，也没法离线集中复盘。

| 传统雅思备考痛点 😩 | IELTS Folio（V26.6 全闭环离线实战版）🌿 |
| :--- | :--- |
| 复习第一眼全是自己的错句红字，大脑反倒记牢了 `the plenty of` 和 `be lack of`。 | **Band 8.0+ 正规高分范式置顶**；原始作答、考官诊断与保底修正默认折叠收纳，不干扰高分语感。 |
| 刷题时做不到真实剑雅机考分屏、高亮批注，考完也难以把错题与 AI 批改沉淀为长期笔记。 | **单一统一 1:1 CD-IELTS 考场引擎（`10-cdielts-exam.js` + `noteToCdSectionAdapter()`）**：同一 Inspera 仿真画布同时承载**剑雅全真整卷（`🖥️ 考场真卷`）**与**个人笔记抽测（`🎓 本科笔记抽测`）**，支持零重绘切色/字号、行内批注与交卷前体检、智能过滤人名的错词闭环与一键沉淀永久笔记。 |
| 断网或平板复习时没法顺手查词，切出去查网页词典还容易打断做题节奏。 | **49,484 词条离线分片大词典 + 🎨 视觉辨析图鉴（`Alt+D` / 划词 / 行内 `📖`）**：零跨域 JSONP **30 分片（~4.6 MiB gz，含 V2 紧缩版 `visuals.js`）**，支持英汉/汉英/词形还原/牛津习语、场景图解与形近词辨析，配合 `Ctrl+K` 全站命令面板。 |
| 浏览器语音识别总把口语口误“脑补修好”或听错，导致发给 AI 考官评审时产生偏置。 | **口语双引擎本地发音纠错 + 纯净听音评审**：可选局域网本地音素纠错（牛津英音 IPA 优先）、个人发音诊所练顺毕业持久化与 **🗂️ 弱音留存回听/删除抽屉**，支持导出 `.wav` 原声供 AI 考官盲听并回传 **`verbatimTranscript` 真实逐字稿**与四维评分。 |
| 电脑和手机/平板跨设备同步进度通常要买云端会员，或者每次手动拷贝备份文件。 | **本地/局域网 `--https` 实时同步 + PWA 断网秒开**：免装第三方 App 自动签发 Root CA + `.local` mDNS 扫码配对，支持 **30 分片词典（~4.6 MiB gz）** 与真卷文本离线预缓存、指纹分桶防滞留及防误覆盖保护。 |
| 5,000 词盲刷不知考前能否刷完，错词反复错却抓不到薄弱模式。 | **宁静专注主页（`🎯 今日学习`）+ 临时请假保底与 SLA 闭环**：6 档自适应 SRS（`L2 1天`、首过 `L3 1/2/3天` 巩固窗、`L5/L6 → L2` 软降级、休整日避让与错峰平摊撤销）、**`📅 请假/保底`** 与 **`⏩ 提前清明日复习`**、错误模式 Top-2 诊断与 `🩹 易错词`、L/R→W/S 产出升级微桥及双层离线英/美/澳语音。 |
| 笔记锁在云端 SaaS，或者单文件越存越臃肿、几百条笔记渲染卡顿。 | **纯单文件高压缩离线 `.html`（0 外链）**：`v3-tuple` 列式压缩 + Deflate-raw + Safe Base85 共享解包器（`>32 KiB` 阈值，Demo 约 `792 KiB` 与个人本约 `1.73 MiB` 均享高压缩），配合懒解包提示词与 20 篇分页秒开。 |

---

## 🎬 实机交互演示（点击直达在线 Demo）

<p align="center">
  <a href="https://reinaxue.github.io/IELTS-Folio/" title="点击打开 IELTS Folio V3 在线交互 Demo">
    <img src="./assets/v3-demo-walkthrough.gif" alt="IELTS Folio V3 实机交互动态演示（点击打开在线 Demo）" width="100%" />
  </a>
</p>

> **点击下方链接，直接跳转到在线 Demo 的对应模块体验：**
> [🎯 今日学习主页](https://reinaxue.github.io/IELTS-Folio/?tab=focus) · [✍️ 写作（Band 8.0+ 置顶）](https://reinaxue.github.io/IELTS-Folio/?tab=writing) · [📖 阅读（CD-IELTS 分屏 & ①②③④ 解剖）](https://reinaxue.github.io/IELTS-Folio/?tab=reading) · [🎧 听力（离线盲拼回炉）](https://reinaxue.github.io/IELTS-Folio/?tab=listening&view=train) · [🗣️ 口语（计时录音 & 草稿纸）](https://reinaxue.github.io/IELTS-Folio/?tab=speaking&view=train)

---

## 🎯 核心实战能力（V3 → V26.6 全闭环）

### 1. 单一统一 1:1 CD-IELTS 考场引擎（`10-cdielts-exam.js`）

旧版 `05-exam-shell.js` 考场壳已彻底退场，统一由单一 Inspera 仿真引擎 **`10-cdielts-exam.js`**（配合 **`noteToCdSectionAdapter()`**）同时承载侧栏 **`🖥️ 考场真卷`**（剑雅全真整卷）与科目顶栏 **`🎓 本科笔记抽测`**（个人笔记与内置起步题）。配备零重绘高对比度切换（白底/黑底白/黑底黄）、`A / A+ / A++` 字号、脚手架开关、内联交卷前检查面板（零原生 `window.confirm`）、电子草稿纸与吸底 **`1..N` 标旗题号导航**：

- **📖 阅读 Reading**：可拖拽双栏分屏与持久化**黄色高亮笔 + 内联 `#cd-note-popover` 批注气泡**（零原生 `window.prompt`）；严考自动隐藏 `①②③④` 与非考题长难句拆练（`kind: "drill"`）；官方客观题智能判分归一化（千分位逗号、小数尾零、`11 a.m.`/`11:00`、`13 Jan` ↔ `January 13`）；填空字数限制实时提醒（`.cd-wl-tip`）。
- **✍️ 写作 Writing**：双栏分屏，默认关闭拼写检查（`spellcheck="false"`）还原真实机考手感；切换对比度/字号/脚手架零 DOM 重建（保留 `#cd-writing-ta` 草稿与光标位置）；实时词数统计与多题切换（含 Task 1/2、自定义题干与全部个人写作笔记）；交卷后一键导出标准化 **AI 考官精批 Prompt + JSON 评语回填**，并支持**一键存为永久笔记**。
- **🎧 听力 Listening**：常驻顶栏音频控台（本地 MP3 目录挂载、`-5s / +5s`、倍速、全真 1× 与复听模式、`ready`/`playing` 暂停控制、`review2m` 2:00 核对倒计时与 `listenPhase` F5 刷新还原）、行内编号填空、无音频时离线整句朗读兜底，错词自动回流 SRS 生词本。
- **🗣️ 口语 Speaking（纯净听音评审闭环）**：考官英/美/澳语音与盲听开关；Part 2 仿纸质题卡 + **1 分钟准备草稿板**（原地倒计时刷新绝不打断输入光标/IME）；**一键自动覆盖重录**（再次点击「🎙️ 录音并计时」自动重置计时器并清空当前小题旧录音、旧转写、旧体检与自动点亮词块，严格隔离同话题兄弟小题）；**本地转写与「🩺 本地体检」默认折叠**于 `<details>` 抽屉内（仅本地自查，后台仍静默自动点亮词块）；导出 **`.wav` 原声** + 纯净盲听 Prompt（绝不附带易错的浏览器 ASR 文本，仅保留题目、波形停顿统计与 P2 关键词），回填 AI 考官返回的 **`verbatimTranscript`（考官听音真实逐字稿）** 与 `FC / LR / GRA / PR` 四维评语卡片。
- **考后复盘闭环**：剑雅真卷交卷自动归档 `mockHistory` 并同步学习节奏（个人笔记抽测则精准回写对应笔记 `noteMemory`，绝不污染全局模考档案）；交卷进入复盘报告页后立即自动解锁行内 **`📖` 查词、`Alt+D`、`Ctrl+K` 与划词查词**。

### 2. 49,484 词条离线分片大词典与 `Ctrl+K` 全站命令面板

- **零跨域 JSONP 离线大词典与场景图解（`scripts/build_dict_shards.py` + `scripts/build_visual_lexicon.py`）**：纯 Python 标准库将 **49,484 词条**、牛津高频习语/生活词块与 V2 紧缩版视觉辨析图鉴编为 **30 个轻量分片（~4.6 MiB gz）**（`manifest.js`、`a.js–z.js`、`cn.js`、`phrases.js`、`visuals.js`），无论是直接双击 `file://` 打开还是局域网服务均可瞬间按需加载。
- **全域无缝查词**：随时按 **`Alt+D`**、划词浮窗或点击词库/笔记/知识表/考后报告页中的行内 **`📖`** 按钮即可秒查；支持英汉/汉英双向检索、词形还原（如变形直达原形）、一键收入指定科目 SRS 与自定义词袋；全真严考答题中严格禁用，断网失败后联网（`online`）或 SW 缓存完成自动恢复分片。
- **`Ctrl+K` 全局命令面板**：`<30ms` 毫秒级检索全站词库（联动 `00-word-families.js` 离线词族与派生词条）、笔记、知识卡/技巧与高频快捷命令（含一键直达 **1:1 剑雅真卷考场** 与 **跨设备实时同步 / PWA 离线设置**）。

### 3. 本地/局域网 `--https` 实时同步 + PWA 断网秒开

运行 **`start_ielts_exam.bat`**（Windows）、**`start_ielts_exam.sh`**（macOS/Linux）或 `python scripts/start_exam_server.py`（纯 Python 3 标准库，HTTPS 自动调用本机 `openssl`）：

- **三种模式一键切换**：`[1]` **本机安全模式**（`127.0.0.1` 免密）· `[2]` **局域网 HTTP 联机**（`--lan`）· `[3]` **局域网 HTTPS + PWA 离线模式**（`--lan --https`，强烈推荐 iPhone/iPad：免装第三方 App、解锁手机录音与主屏离线安装）。
- **免装 App 自动 Root CA + `.local` mDNS**：首次运行自动生成长期有效的本机 Root CA（存放于已 `.gitignore` 的 `data/<profile>/.certs/`），每当切换 Wi-Fi / 手机热点导致局域网 IP 变化时自动静默重签 825 天 SAN 域名证书（`<hostname>.local` + 当前私有 IPv4），无需重装根证书；内置标准库 **mDNS（`.local`）响应器**、配套 CA 安装引导页、标准库 **SVG 二维码**、6 位配对码 / `HttpOnly` Cookie 认证、防爆破限流与跨站 CSRF 保护。
- **跨设备实时双向同步 & 防误覆盖保护**：支持 PC ↔ 手机/平板实时双向同步 SRS、打卡、笔记、知识卡与自定义词（`GET /api/state?includeContent=1`、快速/增量 `delta: true` `POST /api/sync` 根治 `pagehide` 64 KiB 截断、`POST /api/rebuild` 内置 HTTP `409` 防空/防降级误覆盖守卫）。部署至 GitHub Pages 等纯静态托管时自动进入静默 `static-web` 模式，不误报离线也不轮询。
- **PWA 断网秒开与离线预缓存**：提供 `/manifest.webmanifest`、标准库生成的 `/icon-180.png` 与 `/sw.js`（v26.6 指纹分桶），电脑休眠时手机/平板仍可断网秒开；弹窗内置一键预缓存 **30 分片离线大词典（~4.6 MiB gz，含场景辨析图鉴）** 与 **剑雅真卷文本（不含 `.mp3` 音频）**。

### 4. 极简顶栏（`+ 录入 ▾`）、3 态侧栏与双层离线英/美/澳语音

- **3 态折叠侧栏、`+ 录入 ▾` 与 4 精简页签**：`256px` 展开态 ↔ `60px` 迷你图标轨（含 `D-N` 徽章与 `待固化` 脉冲点）↔ 模考自动全隐藏 `0px`（画布扩宽至 `1440px`），按 **`[`** 或 **`Ctrl+\`** 随时切换；顶栏收纳 **`+ 录入 ▾`** 下拉菜单（随手记笔记 `Alt+N`、极速录词、智能导入、生成 AI 提示词）并整合为**双 Tab `#paste-modal`**（`📥 粘贴入库` | `🤖 生成 AI 提示词`）；设置弹窗保留 **「📥 导入 / 恢复备份 JSON」**（无损合并 / 覆盖恢复双模式）。四科统一聚焦 **`📝 笔记精析` / `📚 知识库` / `📦 分级词库` / `🎯 专项训练`**，并由单一 **`🎓 本科笔记抽测`** 按钮启动本科笔记考场。
- **双层离线英/美/澳语音（零外链、无外部音频脚本）**：全局切换 `🇬🇧 en-GB / 🇺🇸 en-US / 🇦🇺 en-AU`，优先调度系统本地离线语音（附语音体检与免费装包指引），并支持一键挂载本地 `.mp3 / .wav / .m4a` 音频文件夹。

### 5. 🎯 宁静专注（`🎯 今日学习`）、SLA 提分闭环与 Deflate+Base85 压缩

- **考期倒推与宁静主页（`🎯 今日学习`）**：聚焦单一实心主行动按钮（按 `Enter` 直接续练）、能力路线图收于可折叠抽屉、全页零焦虑文案；设定考期、工作日/周末预算与四科目标分（默认聚焦 `T1+T2`，可切至 `ALL`），配合 8 词微块软上限、28/90 天热力图与 7 天负荷预报。
- **6 档自适应 SRS 与 SLA 高杠杆闭环**：
  - **精细化间隔与防惩罚机制**：`L1 (0天) / L2 (1天) / L3 (4天，散列 3–5天；新词首过 L3 采用 1/2/3天 巩固窗口) / L4 (7天，散列 6–8天) / L5 (15天，散列 13–17天) / L6 (30天，散列 27–33天)`；成熟词 **`L5/L6 (streak >= 2)` 首次答错温和软降级至 `L2 (1天)`** 而非一棍打回 `L1`。
  - **错误模式 Top-2 诊断 & `🩹 易错词`**：听/写待复习队列顶部实时归纳 6 类常见拼写错因的 Top-2（`.typo-pattern-bar`），累计答错 `>= 2` 次词条自动标注 **`🩹 易错词`**。
  - **L/R → W/S 产出升级微桥 & 写作 8 词弹药条**：听/读输入词无缝识别写作/口语可迁移表达（`.sla-transfer-chip`）；写作 8 词搭配小块结算后可一键 **「✍️ 带本块 8 词进中译英造句」**，将 8 枚搭配直接装载为输入框上方可点插的**弹药条（`#write-trans-ammo-bar`）**。
  - **全键盘闭环与局部零闪烁刷新**：阅读同义速配支持 **`1–9`**（左列）+ **`A–I`**（右列）+ **`↑↓←→`** + **`Enter`/`Space`**；写作全句中译英支持 **`Ctrl/Cmd+Enter`** 提交保存与 **`Alt+← / →`** 切题；热路径统一走 `renderTrainerStageOnly` 局部舞台刷新。
- **Deflate-raw + Safe Base85 共享解包器（`>32 KiB`）与分页笔记**：`scripts/build.py` 结合 `v3-tuple` 列式词包与仅 `~2.1 KiB` 的同步 **RFC 1951 Deflate-raw + Safe Base85** 共享解包器（`window.__IF_INFLATE_B85__`），无 FOUC 压紧 CSS、JS（含 `WORD_FAMILY_CLUSTERS`）、懒解包 `PROMPT_SPEC` 与 **`>32 KiB`** 数据仓（**Demo 约 `792 KiB` 与个人本约 `1.73 MiB` 均享 Deflate+SafeZ85**；浏览器导出同步走原生 `CompressionStream('deflate-raw')`，磁盘 `data/*.json` 维持可读 JSON）。笔记页采用 20 篇增量分页、紧凑模式真懒展开、`WeakMap` 检索缓存与单次批量 IDB 录音查询。

### 6. 📦 四科分级词库（`T1–T4`）、微专项训练与多模型防重导入

每个科目懒渲染 1 个活跃 Part（`25–40` 词），内置掌握度快筛、离线词族/派生条、自定义词删除墓碑（`deletedCustomWords` + 同步清理孤立 SRS）与一键 **`🎯 用本组开启专项训练 →`**：

| 目标梯度 | 分级定位 | 每组容量 | 科学备考策略 |
| :--- | :--- | :--- | :--- |
| **🟢 T1** | **冲 7.0 必稳基本盘** | 25 词/组 | 听力必对拼写与全科高频基础表达，先求零失误 |
| **🔵 T2** | **冲 7.5 核心提分词** | 25 词/组 | 写作/口语核心提分替换与阅读高频同义词，重点强化 |
| **🟡 T3** | **冲 8.0+ 高阶精准词** | 25 词/组 | 学术精准动词、复杂连接词与地道高分词块，冲刺 8.0+ |
| **⚪ T4** | **阅读拓展混眼熟** | 40 词/组 | 仅在阅读语境中混眼熟识义即可，**不花时间默写拼写** |

- **内置「🤖 AI 提示词工坊」（单源 7 大提示词）与多格式防重导入器**：由 [`prompts/prompts_spec.json`](./prompts/prompts_spec.json) 单源驱动，容错解析 JSON（自动补全字段并把扩展项收纳进「AI 扩展字段」抽屉）、Markdown 表格、CSV/TSV 词表及写作/口语考官评语（支持 `verbatimTranscript`），导入前执行相似度体检并排对比与二次确认防重。

### 四套护眼纸感与真考主题 + WCAG AA 深色模式

<p align="center">
  <img src="./assets/themes-preview.svg" alt="森系护眼、牛津书房、极简现代、真考机考与深色模式预览" width="100%" />
</p>

直达各主题在线体验：[🌿 森系护眼（默认）](https://reinaxue.github.io/IELTS-Folio/?style=botanical) · [🏛️ 牛津书房（衬线外刊）](https://reinaxue.github.io/IELTS-Folio/?style=oxford) · [◻️ 极简现代（无框流式）](https://reinaxue.github.io/IELTS-Folio/?style=minimal) · [🖥️ 真考机考（CD-IELTS）](https://reinaxue.github.io/IELTS-Folio/?style=cdielts) · [🌙 深色模式（WCAG 达标）](https://reinaxue.github.io/IELTS-Folio/?theme=dark)

---

## 🚀 零基础上手流程图（无需懂代码）

<p align="center">
  <img src="./assets/quickstart-flow-cn.png" alt="IELTS Folio 零基础横向部署与使用流程图" width="100%" />
</p>

### 方式一：纯 0 代码免安装（10 秒搞定，最推荐）

完全不装任何软件、不碰黑框命令，只需要浏览器：

1. 打开 [**在线交互 Demo**](https://reinaxue.github.io/IELTS-Folio/)，先体验四科笔记、CD-IELTS 模考与倒推计划；
2. 点击页面顶部提示条或左侧栏的 **「下载空白个人离线本」**，浏览器会下载带有独立 `notebookId` 的纯净空白 `ielts-folio-personal.html`；
3. 把文件拖到**桌面**（或雅思复习文件夹），以后**直接双击即可离线打开**；
4. **日常加笔记**：点击网页顶栏 **「+ 录入 ▾」**（或打开 [`prompts/`](./prompts/)）切到 **「🤖 生成 AI 提示词」** 标签复制对应提示词 + 你的题目发给任意大模型 → 切回 **「📥 粘贴入库」** 粘贴回复（JSON / Markdown 表格 / 考官评语均可）体检防重后入库 → 学完点 **「💾 保存离线本」**（有未固化变更时会点亮 **`待固化`** 徽标）覆盖本地文件即可。

---

### 方式二：下载到自己电脑完整部署（双击启动，支持跨设备同步与 PWA）

适合想把完整源码和本地笔记留在电脑里、同时用电脑 + 手机/平板同步复习的同学：

1. 点击仓库右上角绿色 **`<> Code`** → **`Download ZIP`**，右键压缩包 **「全部解压缩」** 到桌面；
2. 安装一次 **Python 3**（去 [python.org/downloads](https://www.python.org/downloads/) 下载；Windows 安装时**务必勾选底部的 `Add python.exe to PATH`**）；
3. 打开解压后的文件夹：
   - **纯本地离线本**：双击 [`start-windows.bat`](./start-windows.bat)（Mac 双击 [`start-mac.command`](./start-mac.command)）即可自动初始化、打包并在浏览器中打开；
   - **本地实时同步 / PC ↔ iPhone/iPad 局域网 HTTPS + PWA**：双击 [`start_ielts_exam.bat`](./start_ielts_exam.bat)（macOS/Linux 运行 `./start_ielts_exam.sh`），按菜单选 `[1]` 本机安全、`[2]` 局域网 HTTP 或 `[3]` 局域网 HTTPS + PWA。

---

### 方式三：开发者 & AI Coding Agent 全自动闭环

适合使用 **Antigravity、Claude Code、Cursor、Codex** 的用户（仅需 Python 3 标准库，零 `pip` / `npm` 依赖）：

```bash
git clone https://github.com/reinaxue/IELTS-Folio.git
cd IELTS-Folio

# 1) 一键初始化私有目录（data/personal/ 已 gitignore）并打包个人离线笔记本
python scripts/build.py --profile personal --init

# 2) （可选）构建 49,484 词条离线 JSONP 分片大词典到 dist/personal/dict/
python scripts/build_dict_shards.py

# 3) （可选）启动本地/局域网 HTTPS + PWA 实时同步与真卷考场服务
python scripts/start_exam_server.py --lan --https

# 4) （可选）零依赖一键导入「不背单词」导出 PDF 或 CSV/TSV 词表到个人分级词库并重新打包
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build

# 5) （可选）把浏览器中导出的学习进度 JSON 或 HTML 无损同步回 data/personal/ 并重新构建
python scripts/sync_state.py --from ielts-folio-backup.json --profile personal --build
```

在你的 Agent 工作区打开 `IELTS-Folio` 后，助手会自动读取 [`AGENTS.md`](./AGENTS.md) 与 [`skills/ielts-folio/SKILL.md`](./skills/ielts-folio/SKILL.md)。把写作作文、阅读长难句截图、口语题或听力材料直接发给助手，它会自动完成 **考官批改 → `add_note.py` 相似度防重写入 → `validate.py` 校验 → 重新打包 `dist/personal/ielts-notes.html`**。

<details>
<summary><strong>👀 查看 7 大定制提示词、导入契约与标准 JSON 样例</strong></summary>

所有提示词与内置提示词工坊均由单源 [`prompts/prompts_spec.json`](./prompts/prompts_spec.json) 统一维护（详见通用契约 [`prompts/IMPORT-CONTRACT.md`](./prompts/IMPORT-CONTRACT.md)）：

- ✍️ 写作精批（单句翻译 + Task 1/2 全篇四维批改）：[`prompts/writing-examiner.md`](./prompts/writing-examiner.md)
- 📖 阅读全题型解剖（段落多题 / 长难句 ①②③④ / 高频词表）：[`prompts/reading-anatomy.md`](./prompts/reading-anatomy.md)
- 🎧 听力精听挖空与单选陷阱（`[1][2]` 填空 + `mcqItems`）：[`prompts/listening-dictation.md`](./prompts/listening-dictation.md)
- 🗣️ 口语语料教练 & 纯净听音考官评语（`verbatimTranscript`）：[`prompts/speaking-coach.md`](./prompts/speaking-coach.md)
- 📦 分级词库 & 知识表生成器（`T1–T4` 词包 / `KB` 表）：[`prompts/vocab-pack-builder.md`](./prompts/vocab-pack-builder.md)
- 💡 随手技巧与专题知识笔记提取器：[`prompts/tips-notes-extractor.md`](./prompts/tips-notes-extractor.md)
- 🔄 任意备考文档转 IELTS Folio 格式转换器：[`prompts/doc-to-folio-converter.md`](./prompts/doc-to-folio-converter.md)

```json
{
  "module": "writing",
  "source": "Task 2 · 政府与环保",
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
> *提示：`id` 与 `date` 等机械字段在网页导入器或 `scripts/add_note.py` 入库时均可自动补全并避免冲突。*

</details>

---

## 🛠️ 进阶参考（点击展开）

<details>
<summary><strong>📌 Demo 与 Personal 双档案隐私隔离说明</strong></summary>

| 维度 | `demo` 公开演示档案 | `personal` 个人私有档案 |
| :--- | :--- | :--- |
| **数据源目录** | `data/demo/`（受 Git 管理，仅含少量非版权精选示例与演示词包） | `data/personal/`（已 `.gitignore`，个人笔记、学习状态与批量词库仅存本地） |
| **默认输出路径** | `dist/demo/index.html` | `dist/personal/ielts-notes.html` |
| **浏览器本地存储键** | `ielts_folio_state_v2_demo`（带 `notebookId` 时自动按本隔离） | `ielts_folio_state_v2_personal_<notebookId>`（兼容读取旧 `v1` 键） |
| **`add_note.py` / `import_vocab.py` / `sync_state.py`** | 需显式传 `--profile demo`（`sync_state.py` 额外要求 `--allow-demo`） | **默认私有目标**（`--profile personal`，绝不入库 Git） |

</details>

<details>
<summary><strong>💻 Python 3 命令行（CLI）速查手册</strong></summary>

| 命令 | 功能说明 | 常用参数 |
| :--- | :--- | :--- |
| `python scripts/validate.py` | 校验数据与 `schema/ielts-folio.schema.json` 一致性（笔记/知识卡/词包 ID 正则、阅读引用完整性、听力 `___` 空格数与 `blanks` 长度、`meta` 状态、紧凑元组 SRS 与 `examinerFeedback.verbatimTranscript`）。 | `--profile demo\|personal`、`--all` |
| `python scripts/build.py` | 校验并合并 `src/styles/*.css` + `src/js/00-*.js`..`10-*.js`、注入单源 `{{PROMPT_SPEC_JSON}}`、在 HTML 内压缩 `packs`（`v3-tuple`）并以 **Deflate-raw + Safe Base85 共享解包器**无损打包 CSS/JS/提示词与 `>32 KiB` 数据仓（Demo 与 Personal 均享压缩，磁盘 `data/*.json` 不动），强制 **0 外链**并生成单文件离线 HTML。 | `--profile demo\|personal`、`--init`、`--out <路径>`、`--sync-prompts`、`--no-minify` |
| `python scripts/build_dict_shards.py` | 纯标准库构建 **49,484 词条**离线 JSONP 分片大词典（`manifest.js`、`a.js–z.js`、`cn.js`、`phrases.js`，搭配 `build_visual_lexicon.py` 共 30 个分片 · ~4.6 MiB gz），支持 `Alt+D`、划词与行内 `📖` 查词。 | `--source <ecdict.csv>`、`--out <目录>`、`--merge-phrases <json>` |
| `python scripts/start_exam_server.py` | 本地与局域网 HTTP/HTTPS 真卷考场、PWA 与实时同步服务：默认 `127.0.0.1`，`--lan --https` 免装第三方 App 自动 Root CA + 动态 SAN + `.local` mDNS + SVG 二维码 + Cookie/配对码认证 + CSRF/限流、PWA `/sw.js` 与 `/icon-180.png`（30 分片词典与真卷文本预缓存）、增量 `/api/sync`、可选本地发音评估/离线 ASR（含弱音留存回听与 `DELETE` 管理）及防误覆盖 409 `/api/rebuild`。 | `--lan`、`--https`、`--port 8765`、`--pair-code <4..16位>`、`--profile personal\|demo`、`--no-browser` |
| `python scripts/add_note.py` | 解析笔记/知识卡/词包 JSON（自动去围栏与分配 ID），内置**相似度防重守卫**（`>= 0.55` 或词包重词时左右对照并默认拦截/跳过），事务性校验落盘并可选重打包。 | `--profile demo\|personal`、`--file <路径>`、`--module`、`--threshold`、`--skip-duplicates`、`--merge`、`--force`、`--dry-run`、`--build` |
| `python scripts/sync_state.py` | 将浏览器导出的 `.json`/`.html` 或 `/api/sync` 增量/全量状态（紧凑元组 SRS、`dailyLog`、`noteMemory` 含 `verbatimTranscript`、`kbMemory`、`studyPlan`、`mockHistory`、`uiMemory`、笔记、自定义词与孤立 SRS 清理）无损合并回 `data/personal/`，默认拒绝写入 `demo`。 | `--from <备份JSON或HTML>`、`--profile personal`、`--meta-only`、`--dry-run`、`--build`、`--allow-demo` |
| `python scripts/import_vocab.py` | 纯标准库解析「不背单词」导出 PDF 或两列 `word,meaning` 的 `CSV/TSV` 词表，自动按 `T1–T4` 梯度与四科路由拆分轻量 Part 词包并合并进目标档案（完整保留已有笔记、知识卡与 `PK-*-CUSTOM` 自定义词包）。 | `--pdf <路径>`（可多传）、`--csv <路径>`、`--tsv <路径>`、`--profile personal`、`--mode merge\|replace`、`--dry-run`、`--build` |

```bash
# 从 AI JSON 文件防重追加到个人笔记并立刻重新构建离线 HTML
python scripts/add_note.py --profile personal --file incoming.json --build

# 启动 PC <-> iPhone/iPad 局域网 HTTPS + PWA 实时同步服务
python scripts/start_exam_server.py --lan --https

# 构建 49,484 词条离线分片大词典到 dist/personal/dict/
python scripts/build_dict_shards.py

# 将浏览器导出的进度快照合并回本地 data/personal/ 并重建 HTML（支持 --dry-run 预览）
python scripts/sync_state.py --from ielts-folio-backup.json --profile personal --build

# 导入「不背单词」导出 PDF（或 --csv / --tsv）到私有个人档案并重新打包
python scripts/import_vocab.py --pdf <不背单词导出PDF> --profile personal --build
python scripts/import_vocab.py --csv my_vocab.csv --profile personal --build

# 从单源 prompts/prompts_spec.json 同步更新 7 份 prompts/*.md 与 IMPORT-CONTRACT.md
python scripts/build.py --sync-prompts

# 一次性校验所有档案并运行回归测试
python scripts/validate.py --all
python tests/run_checks.py
node tests/test_core.mjs
```

</details>

<details>
<summary><strong>📂 项目目录结构</strong></summary>

```text
IELTS-Folio/
├── assets/                          # 定制植物纸感视觉头图、双屏预览、主题对比与上手流程图
├── docs/
│   └── PAPER_PACK_FORMAT.md         # 1:1 CD-IELTS 剑雅真卷分片格式说明
├── start-windows.bat                # Windows 零基础双击一键初始化并打开离线笔记本
├── start-mac.command                # macOS 零基础双击一键初始化并打开离线笔记本
├── start_ielts_exam.bat             # Windows 本地 / 局域网 HTTP / HTTPS + PWA 实时同步服务启动脚本
├── start_ielts_exam.sh              # macOS/Linux 本地 / 局域网 HTTP / HTTPS + PWA 实时同步服务启动脚本
├── src/
│   ├── template.html                # 单文件离线 HTML 模板壳（含 #ielts-data-store、#ielts-prompt-spec 与 PWA meta）
│   ├── styles/
│   │   ├── themes.css               # 4 套主题（森系护眼 / 牛津书房 / 极简现代 / 真考机考）+ WCAG AA 深色模式
│   │   ├── app.css                  # 核心布局、3 态折叠侧栏、4 精简页签与打印样式
│   │   ├── v3-exam.css              # 通用训练/考场辅助样式与导航组件
│   │   ├── v4-ergonomics.css        # 命令面板、离线词典、词族条、SLA 错误模式/迁移/弹药条与口语界面样式
│   │   └── v5-cdielts.css           # 单一统一 1:1 官方 CD-IELTS (Inspera) 考场与报告页样式
│   └── js/                          # 模块化零依赖原生 JS（构建期按序拼接为单个 IIFE）
│       ├── 00-constants.js          # 常量、6 档 SRS 曲线（L2 1天）、内置起步题与懒解包 PROMPT_SPEC 读取
│       ├── 00-word-families.js      # 离线英语词族簇、英美拼写变体、精准屈折还原与词形派生条引擎
│       ├── 01-state-memory.js       # v3-tuple/SRS 编解码（首过 L3 1/2/3天、L5/L6→L2、错因/易错词）、局域网/PWA 同步与 IDB 录音
│       ├── 02-pacing-engine.js      # 考期倒推算法、时间加权负荷、三阶段配额与离线词典释义回填
│       ├── 03-utils-shell.js        # 3 态侧栏、+ 录入 ▾ 下拉、4 页签导航、双层离线英/美/澳语音与考场路由
│       ├── 04-focus-pacing-ui.js    # 🎯 今日学习宁静主页、可折叠路线图、28/90 天热力图与 7 天负荷预报
│       ├── 05-exam-shell.js         # 共享口语纯净 .wav 录音/话题卡引擎与统一 CD-IELTS 桥接垫片（旧考场壳已退场）
│       ├── 06-packs.js              # 懒渲染 T1–T4 分级词库、掌握度快筛与自定义词墓碑
│       ├── 07-trainers.js           # 四科微专项训练、SLA 错因/迁移/写作弹药条、局部阶段刷新与全键盘快捷键
│       ├── 08-notes-kb-history.js   # 20 篇分页与懒展开笔记卡、WeakMap 检索、批量 IDB 录音查询与知识库
│       ├── 09-command-palette.js    # Ctrl+K 全站命令面板与 49,484 词条离线分片词典（Alt+D / 📖）
│       ├── 09-importer-prompts-init.js # 双 Tab #paste-modal（防重导入 + AI 提示词工坊）、划词查词与启动初始化
│       └── 10-cdielts-exam.js       # 单一统一 1:1 CD-IELTS 引擎（剑雅真卷 + noteToCdSectionAdapter 个人笔记抽测）
├── schema/
│   └── ielts-folio.schema.json      # JSON Schema (Draft 2020-12，覆盖模考归档与 verbatimTranscript)
├── scripts/                         # 纯 Python 3 标准库（零第三方依赖，无 gen_audio.py）
│   ├── validate.py                  # Schema 与跨字段引用一致性校验器
│   ├── build.py                     # 零外链离线 HTML 构建器（v3-tuple + Deflate-raw/Safe Base85 + --sync-prompts）
│   ├── build_dict_shards.py         # 49,484 词条零跨域离线 JSONP 分片词典构建器
│   ├── start_exam_server.py         # 本地/局域网 HTTPS + mDNS + PWA + 实时增量同步与考场服务端
│   ├── add_note.py                  # 事务性防重 JSON 入库与自动编号脚本
│   ├── sync_state.py                # 快照缓存/增量/全量状态合并与孤立 SRS 清理脚本
│   └── import_vocab.py              # 零依赖 PDF / CSV / TSV 分级词库导入与四科路由脚本
├── prompts/                         # 单源驱动的 7 大定制 AI 提示词与导入契约
│   ├── prompts_spec.json            # 唯一事实来源（同步生成下方 Markdown 并内嵌进 HTML 提示词工坊）
│   ├── IMPORT-CONTRACT.md           # 多模型通用导入契约与容错/防重说明
│   ├── writing-examiner.md          # 写作精批（单句 + Task 1/2）
│   ├── reading-anatomy.md           # 阅读全题型解剖与高频词表
│   ├── listening-dictation.md       # 听力挖空与单选陷阱
│   ├── speaking-coach.md            # 口语语料教练与纯净听音评语导入
│   ├── vocab-pack-builder.md        # T1–T4 分级词包与知识表生成
│   ├── tips-notes-extractor.md      # 随手技巧流与专题笔记提取
│   └── doc-to-folio-converter.md    # 任意备考资料转 IELTS Folio 格式
├── tests/
│   ├── run_checks.py                # Python 标准库回归与卫生门禁测试
│   └── test_core.mjs                # Node VM 核心引擎与 UI 回归单测套件
├── data/
│   ├── demo/                        # 公开四科精选演示数据与轻量示例词包（受 Git 追踪）
│   └── personal/                    # 你的个人私有笔记、状态、本地证书（.certs/）与词库（已 gitignore）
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
