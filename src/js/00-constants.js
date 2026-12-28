  function parseJsonOrZ85(rawText) {
    const parsed = JSON.parse(rawText);
    if (
      parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
      typeof parsed.__z85 === 'string' && Object.keys(parsed).length === 1
    ) {
      if (typeof window === 'undefined' || typeof window.__IF_INFLATE_B85__ !== 'function') {
        throw new Error('Missing window.__IF_INFLATE_B85__ unpacker');
      }
      return JSON.parse(window.__IF_INFLATE_B85__(parsed.__z85));
    }
    return parsed;
  }

  function deriveShadowText(marked) {
    return String(marked || '')
      .replace(/\*/g, '')
      .replace(/\s*\/\s*/g, ' ')
      .replace(/—\s+/g, '—')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const storeEl = document.getElementById('ielts-data-store');
  let baseData = parseJsonOrZ85(storeEl.textContent);
  if (!Array.isArray(baseData.notes)) baseData.notes = [];
  if (!Array.isArray(baseData.knowledge)) baseData.knowledge = [];
  if (!Array.isArray(baseData.packs)) baseData.packs = [];
  if (!baseData.meta || typeof baseData.meta !== 'object') baseData.meta = { version: '3.0', lastUpdated: '' };
  baseData.notes.forEach(n => {
    const ss = n && n.speakingCard && Array.isArray(n.speakingCard.shadowScripts) ? n.speakingCard.shadowScripts : null;
    if (!ss) return;
    ss.forEach(g => (g && Array.isArray(g.stances) ? g.stances : []).forEach(st => {
      if (st && !st.text && st.marked) st.text = deriveShadowText(st.marked);
    }));
  });

  // Lazy Prompt Studio Spec loader (injected via {{PROMPT_SPEC_JSON}} in #ielts-prompt-spec)
  // Deferred until Prompt Studio / doc-convert is opened to avoid cold-start Z85 inflate.
  let _promptSpecCache = null;
  function getPromptSpec() {
    if (_promptSpecCache !== null) return _promptSpecCache;
    const fallback = { version: '3.0', base: {}, templates: [] };
    try {
      const el = document.getElementById('ielts-prompt-spec');
      if (!el) {
        _promptSpecCache = fallback;
        return _promptSpecCache;
      }
      const raw = String(el.textContent || '').trim();
      if (!raw || raw === '{{PROMPT_SPEC_JSON}}') {
        _promptSpecCache = fallback;
        return _promptSpecCache;
      }
      const parsed = parseJsonOrZ85(raw);
      if (!parsed || typeof parsed !== 'object') {
        _promptSpecCache = fallback;
        return _promptSpecCache;
      }
      _promptSpecCache = {
        version: parsed.version || '3.0',
        base: (parsed.base && typeof parsed.base === 'object') ? parsed.base : {},
        templates: Array.isArray(parsed.templates) ? parsed.templates : []
      };
      return _promptSpecCache;
    } catch (e) {
      _promptSpecCache = fallback;
      return _promptSpecCache;
    }
  }
  const PROMPT_SPEC = {
    get version() { return getPromptSpec().version; },
    get base() { return getPromptSpec().base; },
    get templates() { return getPromptSpec().templates; }
  };
  if (typeof window !== 'undefined') window.getPromptSpec = getPromptSpec;

  const ACCENT_META = {
    'en-GB': { code: 'en-GB', short: '🇬🇧 英', label: '英式英语 (UK)', folderKeys: ['uk', 'gb', 'en-gb', 'en_gb', 'british'] },
    'en-US': { code: 'en-US', short: '🇺🇸 美', label: '美式英语 (US)', folderKeys: ['us', 'en-us', 'en_us', 'american'] },
    'en-AU': { code: 'en-AU', short: '🇦🇺 澳', label: '澳式英语 (AU)', folderKeys: ['au', 'en-au', 'en_au', 'australian'] }
  };

  const MODULE_ORDER = ['writing', 'speaking', 'listening', 'reading'];
  const MODULE_PREFIX = { writing: 'W', speaking: 'S', listening: 'L', reading: 'R' };
  const KB_PRESET_TAGS = {
    listening: ['审题预判', '干扰项/转折', '单复数拼写', '同义替换', '地图/多选'],
    reading: ['定位词', '长难句', 'T/F/NG', '段落配对', '时间分配'],
    writing: ['Task1图表', 'Task2论点', '高分句型', '中式避坑', '逻辑衔接'],
    speaking: ['Part1高频', 'Part2串题', 'Part3拓展', '地道词块', '发音流利']
  };
  function kbTipsId(mod) {
    return 'KB-' + (MODULE_PREFIX[mod] || 'W') + '-TIPS';
  }
  const TIER_META = {
    T1: { label: '冲 7.0 必稳', short: 'T1 必稳', dot: '🟢' },
    T2: { label: '冲 7.5 核心', short: 'T2 核心', dot: '🔵' },
    T3: { label: '冲 8.0+ 高阶', short: 'T3 高阶', dot: '🟡' },
    T4: { label: '阅读拓展', short: 'T4 拓展', dot: '⚪' }
  };

  // Upgraded 6-Tier Adaptive Ebbinghaus SRS Schedule (days)
  const SRS_INTERVALS = { 1: 0, 2: 1, 3: 4, 4: 7, 5: 15, 6: 30 };
  const SRS_TIER_LABELS = {
    1: 'L1 生疏 (0天)',
    2: 'L2 模糊 (1天)',
    3: 'L3 初牢 (4天)',
    4: 'L4 稳固 (7天)',
    5: 'L5 熟练 (15天)',
    6: 'L6 精通 (30天)'
  };

  // Clean zero-dependency inline SVG icons for Sidebar & Mini Icon Rail
  const NAV_ICONS = {
    focus: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.6"/><line x1="8" y1="1.5" x2="8" y2="3.2"/><line x1="8" y1="12.8" x2="8" y2="14.5"/></svg>',
    writing: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.8 2.2a1.6 1.6 0 0 1 2.2 2.2L5.5 13l-3.1.8.8-3.1 8.6-8.5z"/></svg>',
    speaking: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="2" width="5" height="8" rx="2.5"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0"/><line x1="8" y1="12" x2="8" y2="14.5"/><line x1="5.8" y1="14.5" x2="10.2" y2="14.5"/></svg>',
    listening: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 9.5V8a5.5 5.5 0 0 1 11 0v1.5"/><rect x="2" y="9" width="2.8" height="4.5" rx="1.2"/><rect x="11.2" y="9" width="2.8" height="4.5" rx="1.2"/></svg>',
    reading: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3.2h4.2A1.8 1.8 0 0 1 8 5v8.5a1.4 1.4 0 0 0-1.4-1.4H2V3.2z"/><path d="M14 3.2H9.8A1.8 1.8 0 0 0 8 5v8.5a1.4 1.4 0 0 1 1.4-1.4H14V3.2z"/></svg>'
  };

  // Curated 60 High-Frequency IELTS Listening Spelling Traps (Built-in Offline Starter Pack)
  const LISTENING_STARTER_60 = (
    'accommodation|住宿；膳宿|ac-com-mo-da-tion：牢记双 c 双 m，Part 1 租房必考\n' +
    'questionnaire|调查问卷|ques-tion-naire：双 n + 法语后缀 -aire\n' +
    'environment|环境|en-vi-ron-ment：英音弱读易漏中间的 n\n' +
    'government|政府|go-vern-ment：连读常吞掉中间的 n\n' +
    'exhibition|展览会|ex-hi-bi-tion：h 不发音但必须拼写\n' +
    'restaurant|餐厅|res-tau-rant：中间为 au，不是 ao\n' +
    'maintenance|维护；保养|main-ten-ance：中间是 ten，不是动词 maintain 的 tain\n' +
    'committee|委员会|com-mit-tee：双 m、双 t、双 e 三组双写\n' +
    'colleague|同事|col-league：双 l + -eague 结尾\n' +
    'laboratory|实验室|la-bo-ra-to-ry：英音常吞倒数第二个 o\n' +
    'schedule|日程表；计划|sche-dule：英音读 /ˈʃedjuːl/，sch- 开头\n' +
    'necessary|必要的|ne-ces-sa-ry：一 c 双 s（一件衬衫两只袖）\n' +
    'definitely|明确地；肯定地|de-fi-nite-ly：词根 finite，不是 -nately\n' +
    'separate|分开的；分离|se-pa-rate：中间是 par，切忌误拼 seperate\n' +
    'calendar|日历|ca-len-dar：结尾是 -dar，不是 -der\n' +
    'brochure|宣传手册|bro-chure：法语词尾 -chure，读 /ʃə/\n' +
    'itinerary|旅行行程单|i-ti-ne-ra-ry：注意 i-ti-ne-ra-ry 五音节\n' +
    'receipt|收据；发票|re-ceipt：p 不发音，且先 e 后 i\n' +
    'mortgage|按揭贷款|mort-gage：第一个 t 不发音\n' +
    'insurance|保险|in-su-rance：-ance 结尾，Part 1 租车/租房高频\n' +
    'guarantee|保修；保证|gua-ran-tee：gua- 开头 + 结尾双 e\n' +
    'archaeology|考古学|ar-chae-o-lo-gy：英式保留 ae（也兼容 archeology）\n' +
    'architecture|建筑学；建筑风格|ar-chi-tec-ture：ch 读 /k/\n' +
    'psychology|心理学|psy-cho-lo-gy：开头 p 不发音\n' +
    'vegetarian|素食者；素食的|ve-ge-ta-ri-an：结尾 -tarian\n' +
    'nutrition|营养|nu-tri-tion：单 t + -tion，Part 4 健康讲座高频\n' +
    'symptom|症状|symp-tom：y + mp，易漏写中间的 p\n' +
    'allergy|过敏症|al-ler-gy：双 l + -gy\n' +
    'pharmacy|药房；药店|phar-ma-cy：ph- 开头，-cy 结尾\n' +
    'pedestrian|行人|pe-des-tri-an：Part 2 地图题高频词\n' +
    'bicycle|自行车|bi-cy-cle：注意中间是 y，结尾 -cle\n' +
    'commuter|通勤者|com-mu-ter：双 m + -er\n' +
    'passenger|乘客|pas-sen-ger：双 s + -en-ger\n' +
    'luggage|行李（不可数）|lug-gage：双 g，注意不可加复数 -s\n' +
    'departure|出发；启程|de-par-ture：中间 par + -ture\n' +
    'curriculum|全部课程体系|cur-ri-cu-lum：双 r + -culum\n' +
    'dissertation|学位论文|dis-ser-ta-tion：双 s，Part 3 学术讨论高频\n' +
    'scholarship|奖学金|scho-lar-ship：scho- 开头 + -lar-\n' +
    'certificate|证书；证明|cer-ti-fi-cate：-ti-fi-cate\n' +
    'appointment|预约；约会|ap-point-ment：双 p + point + ment\n' +
    'application|申请；应用|ap-pli-ca-tion：双 p\n' +
    'registration|注册；登记|re-gis-tra-tion：re-gis-tra-tion\n' +
    'cancellation|取消|can-cel-la-tion：英式双 l（也兼容单 l）\n' +
    'cafeteria|自助餐厅|ca-fe-te-ri-a：-te-ri-a 结尾\n' +
    'dormitory|学生宿舍|dor-mi-to-ry：结尾 -tory\n' +
    'auditorium|礼堂；观众席|au-di-to-ri-um：au- 开头 + -orium\n' +
    'rehearsal|排练；彩排|re-hear-sal：中间是 hear，不可漏 a\n' +
    'orchestra|管弦乐队|or-ches-tra：ch 读 /k/\n' +
    'sculpture|雕塑；雕像|sculp-ture：易漏写 p\n' +
    'microscope|显微镜|mi-cro-scope：micro + scope\n' +
    'telescope|望远镜|te-le-scope：tele + scope\n' +
    'satellite|卫星|sa-tel-lite：单 t 双 l，易错写成双 t\n' +
    'fertiliser|化肥；肥料|fer-ti-li-ser：英式 -ser（兼容美式 fertilizer）\n' +
    'pesticide|杀虫剂；农药|pest + i + cide\n' +
    'irrigation|灌溉|ir-ri-ga-tion：双 r，Part 4 农业史高频\n' +
    'glacier|冰川|gla-cier：结尾 -cier，不是 -sher\n' +
    'volcano|火山|vol-ca-no：单 l，复数 volcanoes / volcanos\n' +
    'erosion|侵蚀；水土流失|e-ro-sion：单 r + -sion\n' +
    'aluminium|铝|a-lu-mi-ni-um：英式含第二个 i（兼容美式 aluminum）\n' +
    'electricity|电力；电|e-lec-tri-ci-ty：-tri-ci-ty 音节清晰'
  ).split('\n').map(r => { const [w, m, tip] = r.split('|'); return { w, m, tip }; });

  // Built-in Starter Listening Part 1 & Part 4 CD-IELTS Exam Mini-Sets (works even when personal profile has 0 Listening notes)
  const LISTENING_EXAM_STARTERS = [
    {
      id: 'L-STARTER-P1',
      module: 'listening',
      source: '内置 CD-IELTS 模考套题 · Part 1 Form Completion',
      title: 'Part 1 · 社区体育中心会员登记（表格填空）',
      prompt: 'Complete the membership form below. Click Play Sentence (TTS) or mount your local MP3.',
      listeningCard: {
        section: 'Part 1 · Community Sports Centre Registration',
        audioHint: '高频 Part 1 信息登记考点：双写拼写、星期与费用表达；点击每句右侧 🔊 按钮将自动朗读完整句子（不含下划线）。',
        wordLimit: 'WRITE ONE WORD AND/OR A NUMBER',
        dictationItems: [
          {
            sentence: 'Applicant prefers to attend evening classes on ___ because of work commitments.',
            blanks: ['Wednesday'],
            phoneticTip: '`Wednesday` 中第一个 `d` 不发音，读作 `/ˈwenzdeɪ/`，务必检查拼写。',
            trap: '常见错拼 ~~Wensday~~ / ~~Wednsday~~，且专有名词建议首字母大写。'
          },
          {
            sentence: 'The annual membership fee includes complimentary ___ pool access and locker rental.',
            blanks: ['swimming'],
            phoneticTip: '`swimming pool` 连读较快，注意动名词双写 `m`。',
            trap: '漏双写 `m`（~~swiming~~）直接判错。'
          },
          {
            sentence: 'Temporary student ___ is located two blocks north of the sports hall.',
            blanks: ['accommodation'],
            phoneticTip: '`accommodation` 重音在倒数第二音节，双 `c` 双 `m` 听感完全平滑。',
            trap: '高频丢分王：忌 ~~accomodation~~ / ~~acommodation~~。'
          },
          {
            sentence: 'New members must complete a short health ___ before their first gym induction.',
            blanks: ['questionnaire'],
            phoneticTip: '法语词尾 `-naire` 读作 `/neə/`，注意双 `n`。',
            trap: '切忌漏写双 `n` 或结尾 `e`（~~questionaire~~）。'
          }
        ]
      },
      extensions: [
        { key: 'Part 1 必稳拼写', val: '==Wednesday== / ==accommodation== / ==questionnaire==' }
      ],
      tags: ['Part 1', '内置模考', '表格填空']
    },
    {
      id: 'L-STARTER-P4',
      module: 'listening',
      source: '内置 CD-IELTS 模考套题 · Part 4 Academic Lecture',
      title: 'Part 4 · 古代农业灌溉与生态演替（笔记填空 + 单选）',
      prompt: 'Complete the lecture notes below and answer the multiple-choice question.',
      listeningCard: {
        section: 'Part 4 · Ancient Irrigation & Urban Ecology Lecture',
        audioHint: '高频 Part 4 学术讲座考点：单复数尾音、吞音词汇与干扰转折（however / whereas）。',
        wordLimit: 'WRITE ONE WORD ONLY',
        dictationItems: [
          {
            sentence: 'Early desert settlements relied heavily on underground ___ channels to transport melted snow.',
            blanks: ['irrigation'],
            phoneticTip: '`irrigation` 开头双 `r`，注意元音 `/ɪrɪˈɡeɪʃn/`。',
            trap: '易漏双写 `r` 误拼 ~~irigation~~。'
          },
          {
            sentence: 'Long-term soil ___ forced several riverside communities to abandon their farms.',
            blanks: ['erosion'],
            phoneticTip: '注意单 `r` + `-sion` 结尾，不要与 `corrosion` 混淆。',
            trap: '易误拼为 ~~errosion~~ 或 ~~erotion~~。'
          },
          {
            sentence: 'Excavations inside the research ___ revealed bronze tools alongside grain storage jars.',
            blanks: ['laboratory'],
            phoneticTip: '英音常读 4 音节 `/ləˈbɒrətri/`，极易漏掉倒数第二个 `o`。',
            trap: '忌按听感漏写 `o`（~~labratory~~）。'
          }
        ],
        mcqItems: [
          {
            id: 'LMQ1',
            question: 'What was the primary reason the ancient canal system survived for over three centuries?',
            options: [
              { key: 'A', text: 'Local rulers funded yearly stone reconstructions', correct: false, why: '干扰项：讲座提到统治者仅在初期出资，后期未持续拨款。' },
              { key: 'B', text: 'Village committees shared routine maintenance duties', correct: true, why: '原文同义替换：collective upkeep by village committees = shared routine maintenance duties。' },
              { key: 'C', text: 'Seasonal rainfall increased unexpectedly in the region', correct: false, why: '反向干扰：气候实际趋于干旱。' }
            ],
            answer: 'B',
            tip: 'Part 4 选择题先划掉绝对或反向选项（右键点击选项即可加删除线）。'
          }
        ]
      },
      extensions: [
        { key: 'Part 4 高频学术词', val: '`irrigation` / `erosion` / `laboratory` / `maintenance`' }
      ],
      tags: ['Part 4', '内置模考', '学术讲座']
    }
  ];

  // Accepted UK/US IELTS spelling pairs for Listening & Writing checkers (auto-expanded bidirectionally)
  const UK_US_EQUIV = {};
  (
    'fertiliser:fertilizer|aluminium:aluminum|archaeology:archeology|cancellation:cancelation|' +
    'cancelled:canceled|organisation:organization|organise:organize|programme:program|centre:center|' +
    'behaviour:behavior|colour:color|labour:labor|favour:favor|flavour:flavor|honour:honor|' +
    'humour:humor|neighbour:neighbor|theatre:theater|catalogue:catalog|dialogue:dialog|' +
    'analyse:analyze|practise:practice|licence:license|enrol:enroll|defence:defense|offence:offense|' +
    'fibre:fiber|metre:meter|travelling:traveling|traveller:traveler|counselling:counseling|' +
    'modelling:modeling|labelled:labeled|fulfil:fulfill|skilful:skillful|ageing:aging|' +
    'judgement:judgment|acknowledgement:acknowledgment|apologise:apologize|criticise:criticize|' +
    'emphasise:emphasize|realise:realize|recognise:recognize|specialise:specialize|' +
    'summarise:summarize|utilise:utilize|prioritise:prioritize|minimise:minimize|maximise:maximize|' +
    'optimise:optimize|stabilise:stabilize|characterise:characterize|categorise:categorize|' +
    'urbanisation:urbanization|globalisation:globalization|industrialisation:industrialization|' +
    'modernisation:modernization|civilisation:civilization|sceptical:skeptical|jewellery:jewelry|' +
    'grey:gray'
  ).split('|').forEach(p => {
    const [a, b] = p.split(':');
    UK_US_EQUIV[a] = b;
    UK_US_EQUIV[b] = a;
  });

  // Fallback Reading Paraphrase Pairs (for brand-new or empty notebooks)
  const READING_PARAPHRASE_FALLBACK = [
    { left: 'was set up / created', right: 'the establishment of / was founded' },
    { left: 'as a result of', right: 'prompted / triggered / stemmed from' },
    { left: 'control and check', right: 'regulate and monitor / oversee' },
    { left: 'easily damaged', right: 'vulnerable / fragile / susceptible to' },
    { left: 'reduce sharply', right: 'curb / slash / markedly lower' },
    { left: 'very common', right: 'widespread / prevalent / ubiquitous' },
    { left: 'depend heavily on', right: 'rely extensively on / hinge upon' },
    { left: 'change completely', right: 'transform / revolutionize / overhaul' },
    { left: 'lack of money', right: 'financial constraints / scarce funding' },
    { left: 'old traditions', right: 'long-standing customs / heritage' },
    { left: 'unexpected result', right: 'unforeseen consequence / side effect' },
    { left: 'disappear gradually', right: 'dwindle / decline / die out' }
  ];

  // Fallback Writing Collocations (for blank personal notebooks with 0 packs and 0 notes)
  const WRITING_STARTER_COLLOCATIONS = [
    { w: 'commonly regarded as', m: '通常被看作（升级 usually seen as）', tip: 'Task 2 观点句高频被动书面搭配' },
    { w: 'a means of alleviating', m: '一种缓解……的途径（避开 method to do）', tip: 'means 后接 of + doing，切忌接 to do' },
    { w: 'curb carbon emissions', m: '抑制/减少碳排放', tip: 'curb 比 decrease 更具学术精准度' },
    { w: 'alleviate traffic congestion', m: '缓解交通拥堵', tip: 'traffic congestion 为不可数名词，替代口语 traffic jam' },
    { w: 'prioritize investment in', m: '优先投资于……', tip: '政策建议段高频动词搭配' },
    { w: 'foster a healthier balance', m: '培养更健康的平衡', tip: 'foster 表“促进/培养（抽象积极事物）”' },
    { w: 'an increasing proportion of', m: '越来越高比例的……', tip: '修饰人群或数量，避开 increasing people 硬伤' },
    { w: 'mitigate environmental impact', m: '减轻环境影响', tip: '环保类大作文核心动宾搭配' }
  ];

  // Fallback Writing Translation Prompts
  const WRITING_TRANSLATION_FALLBACK = [
    {
      id: 'W-STARTER-1',
      title: '远程办公与工作生活平衡（Task 2 起步题）',
      prompt: '远程办公通常被看作是一种缓解通勤压力、改善工作与生活平衡的方式。',
      writingVersions: [
        {
          tag: 'Band 8.0 参考范式',
          text: 'Remote work is commonly regarded as a means of alleviating commuting stress and fostering a healthier work-life balance.',
          note: '核心搭配：`commonly regarded as`、`a means of doing`、`alleviating commuting stress`、`fostering a healthier work-life balance`。'
        }
      ],
      extensions: [
        { key: '核心高分搭配', val: '`commonly regarded as` / `a means of alleviating` / `work-life balance`' }
      ]
    },
    {
      id: 'W-STARTER-2',
      title: '政府投资公共交通（Task 2 起步题）',
      prompt: '政府应当优先投资高效便捷的公共交通系统，以减少私家车使用并缓解城市空气污染。',
      writingVersions: [
        {
          tag: 'Band 8.0 参考范式',
          text: 'Governments ought to prioritize investment in efficient public transit systems in order to curb reliance on private vehicles and mitigate urban air pollution.',
          note: '核心搭配：`prioritize investment in`、`curb reliance on`、`mitigate urban air pollution`。'
        }
      ],
      extensions: [
        { key: '核心高分搭配', val: '`prioritize investment in` / `curb reliance on` / `mitigate urban air pollution`' }
      ]
    }
  ];

  // Built-in Official CD-IELTS Writing Starter Prompts (Task 1 150w + Task 2 250w)
  const WRITING_ESSAY_STARTERS = [
    {
      id: 'W-TASK1-STARTER',
      module: 'writing',
      taskType: 'Task 1',
      wordTarget: 150,
      defaultMinutes: 20,
      title: 'Academic Task 1 · 城市通勤方式变化（150+ 词 · 20 分钟）',
      source: '内置 CD-IELTS Writing Task 1 模考题',
      prompt: 'You should spend about 20 minutes on this task.\n\nThe table below compares the proportion of commuters using four modes of transport (Private Car, Bus, Rail/Metro, and Cycling) in a European city in 2000, 2010, and 2025:\n• Private Car: 54% (2000) → 46% (2010) → 31% (2025)\n• Bus: 22% (2000) → 21% (2010) → 19% (2025)\n• Rail/Metro: 16% (2000) → 23% (2010) → 34% (2025)\n• Cycling: 8% (2000) → 10% (2010) → 16% (2025)\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nWrite at least 150 words.',
      writingVersions: [
        {
          tag: 'Band 8.0 Task 1 写法框架参考',
          text: 'Overview: Overall, reliance on private vehicles fell sharply over the 25-year period, whereas rail transit and cycling both recorded steady expansion, with rail overtaking cars as the single largest commuting mode by 2025.',
          note: 'Task 1 冲 7.5+ 核心：先写清晰 Overview（大趋势+极值反转），再分段按「下降组 vs 上升组」精准对比数据，避免流水账报数。'
        }
      ]
    },
    {
      id: 'W-TASK2-STARTER',
      module: 'writing',
      taskType: 'Task 2',
      wordTarget: 250,
      defaultMinutes: 40,
      title: 'Academic Task 2 · 政府投资基建 vs 公共服务（250+ 词 · 40 分钟）',
      source: '内置 CD-IELTS Writing Task 2 模考题',
      prompt: 'You should spend about 40 minutes on this task.\n\nWrite about the following topic:\n\nSome people believe that governments should prioritize spending on public transportation infrastructure rather than building more roads for private cars. To what extent do you agree or disagree?\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words.',
      writingVersions: [
        {
          tag: 'Band 8.0 Task 2 高分论点参考',
          text: 'Investing predominantly in efficient public transit systems is far more sustainable than expanding urban road networks, as additional lanes frequently induce further private vehicle demand while doing little to curb long-term congestion or carbon emissions.',
          note: 'Task 2 冲 7.5+ 核心：立场鲜明、主体段紧扣「诱导需求（induced demand）」「碳排放（curb carbon emissions）」「社会公平（equitable mobility）」展开因果链，避开空泛套话。'
        }
      ]
    }
  ];

  // Built-in Starter Speaking Cue Cards: 9 Structured Cards (3 Full-Mock Sets × P1/P2/P3)
  const SPEAKING_STARTER_CARDS = [
    [
      'S-STARTER-P1', 1, 'Part 1 · Daily Routine', 30, 'Work, Study & Daily Routine',
      ['Do you prefer studying or working in the morning or at night?', 'What part of your daily routine do you enjoy most?', 'Would you like to change anything about your daily schedule?'],
      ['直接亮明倾向（morning person / night owl）', '补 1 个具体生活细节', '自然口语词块收尾，控制在 25–40s'],
      [
        ['Band 8.0 (Q1)', "Honestly, I'm definitely more of a morning person. Once I've had my coffee, my head feels way sharper, so I try to knock out demanding tasks before lunch. By evening my energy dips, and I'd much rather unwind after a long day than push through.", '`knock out demanding tasks`、`energy dips`、`unwind after a long day` 地道自然。'],
        ['Band 8.0 (Q2)', "Without a doubt, it's that quiet half-hour right after dinner. I usually head out for a brisk stroll with a podcast on, which really helps me switch off from work and clear my head before bed.", '`head out for a brisk stroll`、`switch off from work`、`clear my head` 画面感十足。'],
        ['Band 8.0 (Q3)', "Definitely—I'd love to get an earlier night instead of doom-scrolling in bed. If I cut back on screen time after ten and actually squeeze in a workout before breakfast, I'd strike a better balance and feel way more energised.", '`get an earlier night`、`cut back on screen time`、`squeeze in a workout`、`strike a better balance` 冲刺 8.0。']
      ],
      '0@a morning person:早起高效型的人|0@knock out demanding tasks:搞定烧脑任务|0@energy dips:精力下滑|0@unwind after a long day:忙碌一天后放松|1@wind down after work:下班后放松平静下来|1@switch off from work:从工作状态抽离|1@clear my head:放空大脑、清醒思绪|1@a calm start to the day:平静开启一天|2@get an earlier night:早点上床睡觉|2@cut back on screen time:减少刷屏时间|2@squeeze in a workout:挤出时间锻炼|2@strike a better balance:找到更好的作息平衡',
      [
        '自然缩略 `I\'m / It\'s / I\'d rather`，不要逐字重读成 `I am` 或 `I would`。',
        '**Q1**：在 `so / by evening` 处略停顿，重读实词 `morning / sharper / focus / demanding`。',
        '**Q2**：`half-hour` 中 `h` 不发音，`head out` 连读 `hea-dout`，`switch off` 与 `wind down` 顺滑连读。',
        '**Q3**：`earlier` 重音在首音节 `/ˈɜːliə/`，`staying up late` 顺滑连读，`cut back on` 弱读 `on`。'
      ],
      [[0, [
        ['早起派 (A)', "Honestly, I'm *definitely* a morning person. / Once I grab a *coffee*, my brain actually *switches* on, / so I can *focus* on the tough stuff before *lunch*. / By evening I'm pretty *drained* and just want to *unwind*.", '说实话，我绝对是早起型。喝杯咖啡脑子才真正开机，午饭前能专心攻克难题；到了傍晚电量就耗光了，只想彻底放松。', 'definitely|coffee|focus|drained|unwind'],
        ['熬夜派 (B)', "I'm way more of a *night* owl, to be *honest*. / Once everyone's *asleep*, the whole place goes *quiet*, / so I can *get* loads done without getting *distracted*. / First thing in the *morning*, I'm still half *asleep*.", '老实讲，我更偏夜猫子。等大家都睡了、周围彻底安静下来，我才能不分心地搞定一堆事；大清早我基本还是半梦半醒。', 'night|quiet|distracted|morning|asleep']
      ]], [1, [
        ['晚间放松 (A)', "Honestly, it's that *quiet* stretch right after *dinner*. / I'll usually go for a quick *walk* / with a *podcast* in my ears to *wind* down after work. / It's the easiest way to *clear* my head.", '说实话，是晚饭后那段安静时光。我通常会戴着播客出去溜达一圈、下班后缓一缓，这是放空大脑最轻松的办法。', 'quiet|dinner|walk|podcast|clear'],
        ['晨间时光 (B)', "To be *fair*, I love my first *fifteen* minutes with a cup of *coffee*. / Just sitting by the *window* before checking my *phone* / gives me a *calm* start to the day / before the *chaos* kicks in.", '讲真，我很享受早上端着咖啡的头十五分钟。先不看手机、在窗边静坐一会儿，能在忙碌拉开帷幕前平静开启一天。', 'coffee|window|phone|calm|chaos']
      ]], [2, [
        ['想早睡早起 (A)', "Yeah, *definitely*—I really need to get an *earlier* night. / Right now I keep *staying* up late scrolling on my *phone*, / which leaves me *groggy* the next morning. / Cutting back on *screen* time would give me way more *energy*.", '那肯定想——我真的该早点睡了。现在总忍不住熬夜刷手机，搞得第二天早上昏昏沉沉的；少刷会儿屏，白天精力会好得多。', 'definitely|earlier|scrolling|groggy|energy'],
        ['目前挺满意 (B)', "Actually, I'm pretty *happy* with how my days *run* right now. / I've finally managed to *strike* a better balance / between *study* hours and proper *downtime*. / If anything, I'd just *squeeze* in a quick *workout* twice a week.", '其实我对现在的作息还挺满意的，终于在学习时段和真正休息之间找到了更好的平衡；硬要改的话，也就是每周多挤出两次短锻炼。', 'happy|balance|downtime|squeeze|workout']
      ]]]
    ],
    [
      'S-STARTER-P2', 1, 'Part 2 · Cue Card', 120, 'Describe a skill you learned that took a lot of patience',
      'Describe a practical skill you learned that took a lot of patience.',
      ['What the skill is and why you decided to learn it', 'How you learned it and what difficulties you faced', 'How long it took before you felt confident', 'And explain how learning this skill has benefited you'],
      ['Band 8.0 叙事范答', "If I had to pick one skill, it'd definitely be learning to cook proper meals from scratch. I picked it up about two years ago when I first moved into my own place and got totally fed up with pricey, greasy takeaways. At first it was a steep learning curve—I kept misjudging the heat, burning the garlic, or ending up with bland sauces, and honestly there were nights when I nearly gave up. Instead of rushing, I started following one simple recipe at a time and tasting as I went. It took a good three months of trial and error before I felt genuinely confident in the kitchen. Still, sticking with it taught me to slow down, and now cooking actually helps me recharge my batteries after a hectic day.", '`from scratch`、`fed up with`、`steep learning curve`、`trial and error`、`sticking with it`、`recharge my batteries` 自然连贯。'],
      '0@from scratch:从零开始|0@fed up with:受够了、吃腻了|0@a steep learning curve:陡峭的学习曲线|0@trial and error:反复试错|0@stick with it:坚持下去|0@recharge my batteries:给自己充电',
      ['过去经历注意 `-ed` 尾音清晰（`picked / misjudged / learned`），重读 `steep / trial / batteries` 增强叙事画面感。'],
      [[0, [
        ['做饭案例 (A)', "Honestly, the skill that *tested* my patience most / was learning to cook proper *meals* from scratch. / I started about two *years* ago when I moved out on my *own* / and got completely *fed* up with pricey takeaways. / In the beginning it was *honestly* a disaster— / I kept *burning* the pan or making everything taste *bland*, / and it took a lot of *trial* and error. / Instead of *quitting*, I watched short clips / and took it one simple *dish* at a time. / After roughly three *months*, things finally *clicked*. / Looking back, I'm really glad I chose to *stick* with it, / because now cooking saves me *money* and helps me *unwind* after work.", '说实话，最磨我耐心的技能就是从零开始在家做正经饭菜。两年前刚独居，彻底吃腻了又贵又油的外卖才开始学。起初简直是灾难，不是糊锅就是没味儿，一路反复试错。我没半途放弃，而是跟着短视频一道道练；大概三个月后终于开了窍。回头看很庆幸坚持了下来，现在做饭既省钱又帮我下班减压。', 'patience|scratch|burning|clicked|unwind'],
        ['游泳案例 (B)', "If I had to *pick* one thing, / it'd be teaching myself to *swim* properly last summer. / I'd been sitting at a *desk* all week / and wanted a *low-impact* way to stay *fit*. / The toughest part was *definitely* my breathing— / every time I put my *face* in the water, I'd *panic* and swallow half the *pool*. / My coach kept *reminding* me to slow *down* / and nail one *movement* before rushing ahead. / It took nearly two *months* of showing up twice a *week* / before I could finally *glide* across the whole *lane* without stopping. / Choosing to *stick* with it paid *off* big time— / now swimming is my *go-to* way to clear my *head*.", '要挑一项的话，肯定是去年夏天学游泳。平时整周坐工位，就想找个不伤膝盖的运动方式。最难的绝对是换气，一低头入水就慌、猛呛池水。教练总提醒我放慢节奏、练稳一个动作再往下走。每周坚持游两次、磨了快两个月，才终于能一口气顺畅游完全程。坚持下来太值了，现在游泳是我放空大脑的首选。', 'swim|breathing|panic|glide|head']
      ]]]
    ],
    [
      'S-STARTER-P3', 1, 'Part 3 · Patience & Tech', 55, 'Technology, Patience & Skill Mastery',
      ['Do you think modern technology has made people less patient than in the past?', 'What kinds of skills still require long-term practice today?', 'Should schools spend more time teaching practical life skills?'],
      ['先给分寸判断（By and large...）', '拆解因果：即时满足如何改变预期', '用 `That said` 补另一面体现辩证'],
      [
        ['Band 8.0 (Q1)', "By and large, yes—I'd say we've all grown way too used to instant gratification. Between same-day delivery, short clips, and instant replies, waiting even five minutes starts feeling oddly frustrating. That said, tech is a bit of a double-edged sword: it chips away at everyday patience, yet gives motivated learners instant access to tutorials.", '`By and large` + 三连举例 + `That said / double-edged sword / chips away at`。'],
        ['Band 8.0 (Q2)', "Honestly, anything that relies on building muscle memory or nuanced judgement still takes real time and effort to master—think speaking another language naturally or playing an instrument. Apps can definitely speed up the basics, sure, yet there's still no real shortcut for steady, hands-on practice.", '`muscle memory`、`time and effort`、`no real shortcut`、`hands-on practice` 支撑抽象思辨。'],
        ['Band 8.0 (Q3)', "I'd definitely say yes, provided it doesn't crowd out core subjects like maths and science. Too many graduates ace exams yet have no clue how to budget money, cook a proper meal, or handle stress in the real world. Weaving basic life skills into weekly classes would strike a healthier balance.", '`provided it doesn\'t`、`crowd out core subjects`、`budget money`、`strike a healthier balance`。']
      ],
      '0@by and large:总体而言|0@instant gratification:即时满足|0@a double-edged sword:双刃剑|0@chips away at:逐渐消磨掉|1@muscle memory:肌肉记忆|1@time and effort:时间与精力|1@no real shortcut:没有真正的捷径|1@hands-on practice:亲身实操练习|2@crowd out core subjects:挤占核心学科|2@budget money:合理规划预算|2@in the real world:在现实社会中|2@strike a healthier balance:找到更健康的平衡',
      [
        '`That said` / `However` / `Still` 开头稍停半拍，引出辩证转折更有说服力。',
        '**Q1**：三项列举（`same-day delivery ↗, short clips ↗, instant replies ↘`）用升升落语调。',
        '**Q2**：`nuanced` 读 `/ˈnjuːɑːnst/`，`sure` 读微降升调自然引出 `yet` 转折。',
        '**Q3**：`provided` 重音在第二音节 `pro-VI-ded`，`core subjects` 与 `real world` 按意群连贯吐字。'
      ],
      [[0, [
        ['赞同变急躁 (A)', "Honestly, I'd say *yes*, at least for *small* things. / We've gotten so *used* to same-day delivery, short *videos*, and instant *replies* / that waiting even a few *minutes* feels weirdly *annoying*. / Still, it's not all *bad*—when people want to *learn* a serious skill, / having tutorials on *tap* is genuinely *helpful*.", '说实话我觉得是的，至少在日常小事上如此。习惯了当日达、短视频和秒回，现在多等几分钟都莫名烦躁；不过也不全是坏事，想认真学技能时随手就能找到教程确实很帮大忙。', 'delivery|replies|annoying|tutorials|helpful'],
        ['辩证分情况 (B)', "Not *necessarily*—I think it really *depends* on what we're talking *about*. / Sure, phones make *everyday* errands way faster, / so people get *impatient* over slow Wi-Fi or a *late* parcel. / When it comes to *bigger* goals like picking up a *language*, though, / most folks still know you can't *rush* it.", '未必如此，我觉得得看具体是什么事。手机确实把日常琐事变快了，大家对网慢或快递晚点容易急躁；但面对学语言这类长期目标，多数人依然明白急不来。', 'necessarily|errands|impatient|language|rush']
      ]], [1, [
        ['体能与艺术技能 (A)', "I'd say anything that *depends* on muscle *memory*, / like playing the *piano*, painting, or speaking a *foreign* language. / You can watch a hundred *tips* online, / but your hands and *ears* still need real *time* and effort to catch up. / There's simply no real *shortcut* for showing up and *practising*.", '我觉得凡是靠肌肉记忆的技能都绕不开，比如弹琴、画画或说外语。网上技巧看一百条，手和耳朵还是得花实打实的时间和精力去磨，坚持练习没有捷径。', 'memory|foreign|effort|shortcut|practising'],
        ['人际与判断力 (B)', "To be *fair*, soft skills take just as *long*— / things like *negotiating*, leading a *team*, or handling *tricky* clients. / No app can hand you *nuanced* judgement *overnight*. / You only really *build* that through years of *hands-on* practice / and learning from *awkward* mistakes in real *life*.", '讲真，软技能一样急不得，像谈判、带团队或应对难缠客户。没有哪个软件能一夜之间给你细腻的判断力，只能靠多年实操和踩坑慢慢攒出来。', 'negotiating|judgement|overnight|practice|mistakes']
      ]], [2, [
        ['赞成融入课表 (A)', "Yeah, *definitely*—as long as it doesn't *crowd* out core subjects. / Plenty of *students* ace exams / yet leave *school* with no idea how to *budget* money or cook a decent *meal*. / Adding even one *practical* class a week / would help kids *handle* life in the real *world*.", '那肯定该加，只要别挤占核心学科就行。太多学生考试拿高分，出了校门却连做预算、做顿像样饭都不会；哪怕每周加一节实用课，都能帮孩子更好适应现实生活。', 'students|exams|budget|practical|world'],
        ['家校分工配合 (B)', "Up to a *point*, yes, though *schools* can't do *everything*. / Teachers are already *stretched* thin covering *academic* subjects, / so *parents* still need to step *in* at home. / If schools cover *basics* like money management / and families handle daily *chores*, that'd strike a *healthier* balance.", '一定程度上同意，但学校不可能大包大揽。老师教主科就已经忙不过来，家长在家里也得配合；学校教理财基础、家里练日常家务，这样平衡感会健康得多。', 'stretched|academic|parents|chores|balance']
      ]]]
    ],
    [
      'S-STARTER-P1B', 2, 'Part 1 · Hometown', 30, 'Hometown & Local Neighbourhood',
      ['What do you like most about the area where you live?', 'Has your hometown changed much over the past few years?', 'Is it easy to get around your city by public transport?'],
      ['用具体感官词（walkable / riverside path）替代 nice/good', '对比过去现在用 `used to` + 现在完成时', '轻松聊天语调，25–40s'],
      [
        ['Band 8.0 (Q1)', "Honestly, the biggest draw for me is how walkable it is. A decent supermarket, a leafy riverside path, and a couple of cosy cafés are right on my doorstep—pretty much everything I need is within walking distance, so I rarely sit in rush-hour traffic.", '`the biggest draw`、`right on my doorstep`、`within walking distance`、`rush-hour traffic` 画面感强。'],
        ['Band 8.0 (Q2)', "Oh, massively—parts of it have changed beyond recognition. A few sleepy old streets have been transformed into lively pedestrian zones packed with indie cafés and new metro links. It's way more convenient now, though I do miss the slower pace of life we used to have.", '`changed beyond recognition`、`transformed into`、`lively pedestrian zones`、`slower pace of life`。'],
        ['Band 8.0 (Q3)', "For the most part, yes—you can get around easily without owning a car. The metro is spotless, pretty affordable, and runs every few minutes, though I'll admit the trains get tightly packed during rush hour.", '`for the most part`、`get around easily`、`tightly packed`、`during rush hour`。']
      ],
      '0@the biggest draw:最大吸引力|0@right on my doorstep:就在家门口|0@within walking distance:步行可达范围内|0@rush-hour traffic:早晚高峰堵车|1@changed beyond recognition:变化翻天覆地|1@transformed into:改造/蜕变为……|1@lively pedestrian zones:热闹的步行街区|1@slower pace of life:更慢的生活节奏|2@for the most part:大多数情况下|2@get around easily:出行非常方便|2@tightly packed:挤得水泄不通|2@during rush hour:在早晚高峰期',
      [
        '**Q1**：`walkable` 重音在首音节，`right on my doorstep` 连读 `right_on`，`within walking distance` 连贯意群。',
        '**Q2**：`massively` 重音在首音节，`recognition` 重音在 `NI`，`used to` 弱读连成 `/ˈjuːstə/`。',
        '**Q3**：`rush hour` 连读 `ru-shour`（`h` 不发音），`get around` 连读为 `ge-taround`。'
      ],
      [[0, [
        ['步行便利派 (A)', "Honestly, the *biggest* draw is how *walkable* it is. / There's a quiet *riverside* path, a decent *grocery* store, / and a couple of cosy *cafés* right on my *doorstep*. / Having everything within *walking* distance / saves me so much *hassle*.", '说实话，最吸引我的是这里特别适合步行。安静的河滨步道、不错的超市和几家温馨咖啡馆都在家门口，啥都在步行范围内，省心太多了。', 'walkable|riverside|doorstep|distance|hassle'],
        ['烟火气社区派 (B)', "I'd say the *friendly* vibe—it feels *lively* without being *chaotic*. / You see *neighbours* chatting at the corner *bakery*, / and there's a small *park* just two minutes *away*. / After a busy *day*, coming back here feels really *grounding*.", '我最喜欢这里的社区氛围，热闹又不吵闹。街角面包店总能看到邻居闲聊，走两分钟还有个小公园，忙完一天回来特别踏实。', 'lively|chaotic|neighbours|bakery|grounding']
      ]], [1, [
        ['焕然一新派 (A)', "Yeah, *massively*—some streets have changed beyond *recognition*. / Old rundown *blocks* have been transformed into *lively* cafés / and new *metro* stops popped up *everywhere*. / Life's definitely more *convenient* now, / even if I occasionally *miss* that slower pace of *life*.", '变化超大，好几条街简直翻天覆地。以前破旧的街区改造成了热闹咖啡街，地铁站也遍地开花；生活确实方便多了，只是偶尔会想念以前慢悠悠的节奏。', 'massively|recognition|transformed|convenient|slower'],
        ['保留韵味派 (B)', "To be *fair*, the skyline looks way more *modern*, / with shiny *malls* and wider *roads*. / Still, if you wander into the *older* alleys, / the morning *markets* and tea stalls haven't *changed* much at all, / so it hasn't lost its *local* charm.", '平心而论，天际线确实摩登多了，大商场和宽马路建了不少；不过钻进老巷子里，早市和茶摊几乎没怎么变，本土韵味都还在。', 'skyline|modern|alleys|markets|charm']
      ]], [2, [
        ['地铁便利派 (A)', "For the most *part*, yeah—you can get *around* easily just using the *metro*. / Trains are *spotless*, affordable, and show up every *few* minutes. / The only *catch* is during rush *hour*, / when the carriages get *tightly* packed.", '总体来说很方便，光坐地铁就能到处跑。车厢干净、票价实惠，几分钟就来一趟；唯一槽点就是早晚高峰挤得水泄不通。', 'metro|spotless|affordable|catch|packed'],
        ['末段接驳派 (B)', "Downtown it's *brilliant*, because *subways* and shared bikes cover *almost* every corner. / Once you head out to the *suburbs*, though, / *buses* don't run nearly as *often*, / so getting around without a *car* takes a bit more *planning*.", '市中心体验一流，地铁加共享单车几乎哪儿都能到；但一到郊区公交班次就少多了，没车的话出门得提前盘算好时间。', 'brilliant|suburbs|buses|without|planning']
      ]]]
    ],
    [
      'S-STARTER-P2B', 2, 'Part 2 · Cue Card', 120, 'Describe a quiet or memorable place where you unwind',
      'Describe a quiet or memorable place in your city where you like to unwind.',
      ['Where this place is and how you first discovered it', 'What it looks like and what atmosphere it has', 'What you usually do when you go there', 'And explain why this place means so much to you'],
      ['Band 8.0 场景范答', "If I had to pick one spot, it'd be a tiny botanical garden tucked away off the beaten track near the old university district. I stumbled across it one rainy Sunday a couple of years ago while trying to escape the hustle and bustle downtown. Unlike the big tourist parks, it barely gets any crowds—just winding shaded paths, a little glasshouse full of ferns, and the sound of rain tapping on the roof. Whenever work gets hectic, I'll pop over with a paperback and a flask of coffee, grab a wooden bench, and completely lose track of time. Honestly, stepping into that leafy corner feels like a real breath of fresh air, and by the time I head home, my head feels totally clear again.", '`tucked away`、`off the beaten track`、`stumbled across`、`the hustle and bustle`、`lose track of time`、`a breath of fresh air`。'],
      '0@tucked away:隐匿在角落里|0@off the beaten track:小众清静的|0@stumbled across:偶然发现|0@the hustle and bustle:城市喧嚣忙碌|0@lose track of time:沉浸忘时|0@a breath of fresh air:令人耳目一新',
      ['`tucked away` 连读 `tuck-taway`，`stumbled across` 连读 `stumbled_across`，重读对比词 `hectic` 与 `shaded`。'],
      [[0, [
        ['植物园玻璃房 (A)', "A spot that *immediately* comes to mind / is a tiny *botanical* garden tucked away near the old *campus*. / I stumbled *across* it one rainy *afternoon* / while escaping the *hustle* and bustle of *downtown*. / Because it's slightly off the *beaten* track, / you rarely run into big *crowds*— / just shaded *paths*, tall trees, and a little *pond*. / Whenever my week gets *hectic*, / I'll grab a *novel* and a cup of *coffee*, / sit by the *water*, and completely lose *track* of time. / Honestly, spending an *hour* there feels like a breath of *fresh* air. / Even when I'm *stressed*, it slows my *mind* right down.", '我脑海里立刻浮现的是老校区附近一个藏在角落的小植物园。几年前一个下雨的午后躲避市中心喧嚣时偶然撞见。因为它偏小众清静，很少撞见人群，只有林荫小道、大树和小池塘。每逢忙得焦头烂额，我就会带本小说和咖啡坐在水边，彻底忘记时间；哪怕待上一小时都神清气爽，整个人瞬间静下来。', 'botanical|crowds|hectic|novel|stressed'],
        ['社区老书店 (B)', "For me, it's a *cosy* independent *bookshop* / tucked away down a *quiet* side street near my *flat*. / A friend *dragged* me there last *winter* / when we were *hiding* from a sudden *downpour*. / Inside, it smells like *paper* and roasted *coffee*, / with warm *lamps* and soft jazz playing in the *background*. / On lazy *Sundays*, I'll browse the *shelves*, / pick up a *travel* book, and lose *track* of time in the window *seat*. / Compared with noisy *malls*, it's a real *breath* of fresh air. / Whenever life feels *non-stop*, that little corner gives me space to *breathe*.", '对我来说是家附近安静小巷里藏着的一家独立书店。去年冬天躲一阵骤雨时被朋友拽进去的。店里飘着纸香和现磨咖啡味，暖灯配着轻爵士。慵懒的周日我就逛逛书架、挑本游记窝在窗边，不知不觉就忘了时间；比起吵闹的商场简直耳目一新，生活连轴转时那里就是我的喘息角落。', 'bookshop|downpour|coffee|browse|breathe']
      ]]]
    ],
    [
      'S-STARTER-P3B', 2, 'Part 3 · Urban Living', 55, 'Urban Development & Public Spaces',
      ['Why do so many people prefer living in big cities despite the high cost?', 'How important are public parks for people\'s mental well-being?', 'Should cities prioritize historic buildings or modern housing?'],
      ['分类展开（young graduates vs. families）', '用 `come at the expense of` 表达代价', '用 `tricky trade-off` 替代模板套话'],
      [
        ['Band 8.0 (Q1)', "Honestly, I think it largely boils down to career prospects and sheer convenience. Big cities pack top employers, decent hospitals, and buzzing cultural scenes into one place. Even with sky-high rent eating up half a paycheque, young graduates often see it as a worthwhile investment in their future.", '`boils down to`、`career prospects`、`sky-high rent`、`investment in their future` 精准自然。'],
        ['Band 8.0 (Q2)', "They're honestly vital. Spending all week boxed in by concrete and traffic takes a quiet toll on your mood, so having green space nearby helps people decompress after work and shake off stress. Parks also build a genuine sense of belonging across different age groups.", '`takes a quiet toll on`、`decompress after work`、`shake off stress`、`a sense of belonging`。'],
        ['Band 8.0 (Q3)', "There's a really tricky trade-off here. Fast-growing cities desperately need affordable housing to curb urban sprawl, yet bulldozing old neighbourhoods comes at the expense of local identity. Personally, adaptive reuse—keeping historic facades while modernising the interiors—strikes the smartest middle ground.", '`tricky trade-off`、`urban sprawl`、`comes at the expense of`、`adaptive reuse` 无模板味。']
      ],
      '0@boils down to:归根结底在于……|0@career prospects:职业发展前景|0@sky-high rent:高昂的房租|0@investment in their future:对未来的投资|1@takes a quiet toll on:悄然损耗……|1@decompress after work:下班后释放压力|1@shake off stress:甩掉压力|1@a sense of belonging:归属感|2@tricky trade-off:棘手的权衡取舍|2@urban sprawl:城市无序扩张|2@comes at the expense of:以牺牲……为代价|2@adaptive reuse:旧建筑活化改造',
      [
        '**Q1**：`convenience` 重音在第二音节 `con-VE-nience`，`boils down to` 连读流畅。',
        '**Q2**：`decompress` 重音在末音节 `de-com-PRESS`，重读对比词 `concrete` 与 `green space`。',
        '**Q3**：`historic` 重音在第二音节 `his-TO-ric`，`trade-off` 重音在前，`at the expense of` 弱读虚词。'
      ],
      [[0, [
        ['职业机会派 (A)', "I'd say it mainly *boils* down to career *prospects*. / Big cities have way more *job* openings, better *hospitals*, / and a much *livelier* social scene. / Even though the *sky-high* rent hurts every *month*, / lots of young *graduates* treat it as a *stepping* stone for their *future*.", '我觉得归根结底还是看职业前景。大城市岗位多、医疗好，社交文化也丰富得多；尽管每个月高昂房租让人肉疼，很多刚毕业的年轻人还是把它当成通往未来的跳板。', 'prospects|openings|graduates|stepping|future'],
        ['便利社交派 (B)', "To be *fair*, convenience plays a *huge* part too. / You've got *late-night* restaurants, fast *subways*, / and concerts or *exhibitions* every single *weekend*. / For people in their *twenties*, that kind of *energy* / is hard to give *up*, even when living costs feel *crazy*.", '平心而论，便利度也占很大比重。深夜食堂、快捷地铁，加上周末看不完的演出和展览，对二十多岁的人来说，就算开销离谱也很难割舍那种活力。', 'convenience|subways|concerts|energy|crazy']
      ]], [1, [
        ['情绪减压派 (A)', "I think they're *massive* for mental *health*. / Being surrounded by *concrete* and traffic noise all *week* / quietly takes a *toll* on your *mood*. / Even a twenty-minute *stroll* under some *trees* / helps people *decompress* after work and *sleep* way better at *night*.", '我觉得对心理健康太关键了。整周被钢筋水泥和车流噪音包围，心情不知不觉就被消耗；哪怕下班在树荫下散步二十分钟，都能有效解压、晚上睡得香得多。', 'concrete|traffic|mood|stroll|decompress'],
        ['社区连接派 (B)', "Beyond just *relaxing*, parks are one of the few *free* places / where *everyone* mixes—joggers, young *parents*, and *retired* folks playing chess. / In a busy *city* where neighbours barely *talk*, / sharing that *open* space gives people a *sense* of belonging.", '除了放松之外，公园还是少数免费让大家聚到一起的地方——跑步的、带娃的、下棋的大爷都在一块儿。在邻居很少串门的快节奏城市里，共享空间能带来实实在在的归属感。', 'relaxing|joggers|retired|neighbours|belonging']
      ]], [2, [
        ['活化改造派 (A)', "Honestly, it's a really *tricky* trade-off. / Fast-growing cities need *affordable* homes to limit *urban* sprawl, / yet tearing down *historic* streets comes at the *expense* of local *character*. / For me, *adaptive* reuse—keeping the old *outside* while upgrading the *inside*—is the smartest *compromise*.", '说实话这是个挺棘手的权衡。扩张中的城市需要平价住房来避免无序摊大饼，可拆掉历史街区又会牺牲城市记忆；我觉得保留老外立面、升级内部设施的活化改造最聪明。', 'affordable|sprawl|historic|character|compromise'],
        ['实用优先派 (B)', "I'd lean slightly towards *modern* housing, to be *honest*. / Preserving a few *landmark* districts makes total *sense*, / since they give a *city* its soul. / That said, ordinary *families* still need safe, *decent* flats they can actually *afford*— / you can't turn a whole *city* into a *museum*.", '老实讲我稍微偏向现代住房。保留几片地标老街区完全应该，那是一座城市的灵魂；但普通家庭毕竟要住得起安全像样的房子，总不能把整座城都变成博物馆。', 'landmark|soul|families|afford|museum']
      ]]]
    ],
    [
      'S-STARTER-P1C', 3, 'Part 1 · Apps & Tech', 30, 'Apps, Smartphones & Daily Tech',
      ['Which app on your phone do you use most often?', 'Do you think you spend too much time looking at screens?', 'Have you ever tried taking a break from social media?'],
      ['说具体 App 类型与真实场景', '用自嘲细节（mindlessly scrolling）提自然度', '控制在 25–40s'],
      [
        ['Band 8.0 (Q1)', "Easily my main messaging app—it's pretty much an all-in-one tool in daily life. Beyond staying in touch with family and colleagues, I use it to split bills, hail rides, and fire off quick voice notes on the go.", '`an all-in-one tool`、`staying in touch with`、`split bills`、`on the go`。'],
        ['Band 8.0 (Q2)', "If I'm being completely honest, probably yes. Since work already keeps me glued to a screen all day, I try to put my phone on silent after nine; otherwise I just end up mindlessly scrolling until midnight and wrecking my sleep.", '`glued to a screen`、`put my phone on silent`、`end up`、`mindlessly scrolling`。'],
        ['Band 8.0 (Q3)', "Yeah, I did a week-long digital detox right before a big exam last year. The first couple of days felt weirdly quiet—almost like I was going to miss out on something—but by the weekend my focus shot up, and it genuinely made a world of difference.", '`digital detox`、`miss out on`、`made a world of difference`。']
      ],
      '0@an all-in-one tool:一站式全能工具|0@staying in touch with:与……保持联系|0@split bills:AA分账|0@on the go:随时随地、在路上|1@glued to a screen:眼睛黏在屏幕上|1@put my phone on silent:把手机调成静音|1@mindlessly scrolling:漫无目的地刷手机|1@end up:最后落得、结果变成|2@digital detox:数字排毒|2@miss out on:错过……|2@made a world of difference:带来天壤之别|2@cut my screen time:减少刷屏时间',
      [
        '**Q1**：`colleagues` 重音在首音节 `/ˈkɒliːɡz/`（`-s` 发浊音 `/z/`），`all-in-one` 三词连成顺畅气流。',
        '**Q2**：`If I\'m being completely honest` 稍快作引子，主句重读 `glued` 和 `mindlessly`。',
        '**Q3**：`detox` 重音在首音节 `/ˈdiːtɒks/`，`couple of` 弱读 `of` 为 `/ə/`，`miss out on` 流畅连读。'
      ],
      [[0, [
        ['全能聊天软件 (A)', "Definitely my main *messaging* app—it's basically an *all-in-one* tool now. / Apart from staying in *touch* with family and *friends*, / I use it to *split* bills after dinner / and send quick *voice* notes on the *go*.", '绝对是常用的聊天软件，现在简直是一站式全能工具。除了和亲友保持联系，饭后 AA 分账、路上随手发语音条全都靠它。', 'messaging|friends|split|voice|notes'],
        ['播客音乐软件 (B)', "Probably my *podcast* and music app, *honestly*. / I plug in my *earbuds* every time I *commute* or wash *dishes*, / because it turns *boring* chores into something I actually *look* forward to.", '老实说大概是播客和音乐软件。每次通勤或者洗碗我都塞上耳机，它能把无聊家务变成我挺期待的独处时间。', 'podcast|earbuds|commute|boring|chores']
      ]], [1, [
        ['确实超时派 (A)', "If I'm being *honest*, yeah, way too *much*. / Work already keeps me *glued* to a screen all *day*, / so I try to put my *phone* on silent after *nine*. / Otherwise I end up *mindlessly* scrolling until *midnight*.", '说句实话，确实看太多了。白天上班眼睛已经一整天黏在屏幕上，所以我尽量九点后把手机静音，不然准会漫无目的地刷到半夜。', 'honest|glued|screen|silent|midnight'],
        ['刻意控时派 (B)', "I *used* to, definitely, though I've gotten *better* lately. / I turned off most *notifications* / and leave my *phone* charging outside the *bedroom*. / It's surprising how much *calmer* evenings feel / when you aren't *glued* to a screen.", '以前肯定超标，不过最近好多了。我关掉大部分通知，晚上把手机放在卧室外充电；眼睛不黏在屏幕上时，晚上的心态意外平静得多。', 'notifications|charging|bedroom|calmer|screen']
      ]], [2, [
        ['考前断网派 (A)', "Yeah, I tried a week-long *digital* detox before a big *exam* last year. / For the first *couple* of days I kept feeling like I'd *miss* out on *news*, / yet by the *weekend* my focus felt way *sharper*— / it made a *world* of difference.", '试过，去年大考前搞了一周数字排毒。头两天总觉得自己会错过什么大新闻，可到了周末专注力明显在线得多，差别真的天壤之别。', 'detox|exam|couple|focus|difference'],
        ['精简减负派 (B)', "Not a *full* break, to be *fair*, / because I still need it for *work* updates. / Instead, I *muted* noisy group chats / and deleted two *short-video* apps off my *home* screen, / which cut my *screen* time almost in *half*.", '平心而论没完全戒断，毕竟还要看工作通知。但我把吵闹的群都免打扰了，还从主屏删了两个短视频软件，刷屏时间直接砍了一半。', 'updates|muted|deleted|screen|half']
      ]]]
    ],
    [
      'S-STARTER-P2C', 3, 'Part 2 · Cue Card', 120, 'Describe a useful app or piece of tech you rely on',
      'Describe a useful tool, app, or piece of technology you rely on regularly.',
      ['What the tool or app is and how you started using it', 'What main features it has and how you use it day to day', 'Whether it has any drawbacks or limitations', 'And explain why you would find it hard to live without it'],
      ['Band 8.0 体验范答', "One tool I genuinely rely on is a spaced-repetition flashcard app I picked up last year while prepping for IELTS. Before that, I used to scribble new phrases in paper notebooks and promptly forget them a week later. What makes it a real game-changer is how it schedules each word right before it slips my mind, plus it plays native audio so I can check stress and linking on the go. I usually squeeze in ten minutes on the subway, and that tiny habit really does pay off in the long run. The only catch is that skipping two days leaves a daunting backlog of reviews. Even so, it's saved me hours of aimless cramming, and I'd honestly find it hard to study without it.", '`a real game-changer`、`slips my mind`、`on the go`、`pay off in the long run`、`the only catch`、`a daunting backlog`。'],
      '0@a real game-changer:彻底改变局面的利器|0@slips my mind:从脑中溜走、淡忘|0@on the go:在路上、随时随地|0@pay off in the long run:长期来看终有回报|0@the only catch:唯一美中不足之处|0@a daunting backlog:令人望而生畏的积压',
      ['长句按意群停顿，`game-changer` 与 `backlog` 首音节清晰重读，`on the go` 弱读 `the`。'],
      [[0, [
        ['背词工具 (A)', "One app I *genuinely* rely on every *day* / is a flashcard *tool* I picked up last year for *English*. / Before that, I'd *scribble* new words in a *notebook* / and forget them by *Friday*. / It's been a real *game-changer* / because it brings back each *phrase* right before it *slips* my mind. / I usually do ten *minutes* on the *go* during my subway *ride*, / and it genuinely *pays* off in the long *run*. / The only *downside* is that if I *skip* two days, / I wake up to a *daunting* backlog. / Still, it's made my *memory* way sharper, / so I'd hate to *study* without it.", '有款我每天真离不开的软件，是去年备考英语开始用的记忆闪卡工具。以前生词记在本子上，没到周五就忘光了；它简直改变了局面，总在词块快淡忘前推回来复习。我常在地铁上随时刷十分钟，长远看特别见效。唯一麻烦的是偷懒两天就会攒出吓人的待复习积压，但它让我记忆扎实多了，真离不了。', 'flashcard|notebook|slips|subway|backlog'],
        ['地图导航 (B)', "A piece of *tech* I'd be lost *without* / is the map *app* on my phone. / I started *relying* on it heavily / when I moved to a *bigger* city and kept getting *turned* around. / It shows live *bus* times, the fastest *subway* exit, / and even nearby *cafés* with real *reviews*, / which is a *lifesaver* when you're on the *go*. / The main *catch* is that it *drains* my battery pretty *fast*, / and the *signal* drops out *underground*. / Even with those *quirks*, it saves me loads of *time* and stress / whenever I'm heading *somewhere* new.", '我真离不了的工具是手机地图导航。刚搬到大城市总转向时开始重度依赖它。它能看实时公交、最快的地铁出口，还能顺手查附近咖啡馆的真实评价，出门在外简直救星。唯一槽点是掉电挺快、进地下车库容易没信号，可就算有这些小毛病，去新地方时还是帮我省了无数时间和焦虑。', 'relying|subway|lifesaver|drains|underground']
      ]]]
    ],
    [
      'S-STARTER-P3C', 3, 'Part 3 · Digital Society', 55, 'AI, Learning & Future Skills',
      ['How is artificial intelligence changing the way people learn new skills?', 'Do you worry that people are becoming overly dependent on digital tools?', 'What human skills will remain irreplaceable in the future?'],
      ['对比切入（sparring partner vs. crutch）', '区分提效与放弃独立思考', '45–65s 收束有力'],
      [
        ['Band 8.0 (Q1)', "Honestly, it's making learning way more personalised and approachable. Instead of waiting all week for a teacher, you can get instant feedback, work at your own pace, and ask basic follow-up questions without feeling awkward. Of course, turning quick explanations into lasting mastery still takes real discipline.", '`instant feedback`、`at your own pace`、`follow-up questions`、`lasting mastery`。'],
        ['Band 8.0 (Q2)', "Yeah, a little—especially when we treat tools as a crutch rather than a sparring partner. If an app drafts every email and solves every snag automatically, our own critical thinking quietly gets rusty. On the flip side, using it to spot blind spots helps learners progress way faster.", '`treat tools as a crutch` vs `a sparring partner`、`spot blind spots`、`on the flip side`。'],
        ['Band 8.0 (Q3)', "I'd say genuine empathy, moral judgement, and being able to think on your feet will stay uniquely human. Algorithms can crunch data at lightning speed, sure, yet they can't truly read a room or comfort someone going through a crisis. That warm human touch is what builds lasting trust.", '`think on your feet`、`crunch data`、`read a room`、`a warm human touch`。']
      ],
      '0@instant feedback:即时反馈|0@at your own pace:按自己的节奏|0@follow-up questions:追问与跟进提问|0@lasting mastery:持久扎实的掌握|1@treat tools as a crutch:把工具当拐杖过度依赖|1@a sparring partner:思维陪练伙伴|1@spot blind spots:发现思维盲区|1@on the flip side:反过来看|2@think on your feet:临场快速反应|2@crunch data:高速处理数据|2@read a room:察言观色、感知氛围|2@a warm human touch:温暖的人情味',
      [
        '**Q1**：`artificial intelligence` 可自然简称 `AI`（`/ˌeɪˈaɪ/`），`personalised` 重音在首音节，`at your own pace` 流畅连读。',
        '**Q2**：对比结构 `crutch` vs `sparring partner` 用对比重音突出核心观点，`on the flip side` 略停引出转折。',
        '**Q3**：`irreplaceable` 重音在第三音节 `ir-re-PLA-ceable`，对比 `algorithms` 与 `empathy` 时放慢咬字。'
      ],
      [[0, [
        ['个性化即时反馈 (A)', "I'd say AI makes *learning* way more *personal*. / Years ago everyone *stuck* to the exact same *textbook*, / whereas now you get *instant* feedback at *midnight* / and move at your *own* pace. / You can ask *silly* follow-up questions without feeling *embarrassed*, / which lowers the *barrier* to picking up new *skills*.", '我觉得 AI 让学习个性化多了。以前大家都啃同一本教材，现在哪怕半夜也能拿到即时反馈、按自己节奏学，还能放心地追问基础问题不尴尬，大大降低了学新技能的门槛。', 'personal|textbook|feedback|embarrassed|barrier'],
        ['提效但仍需自律 (B)', "To be *fair*, it's a *brilliant* shortcut for getting *started*, / especially with *coding* or foreign *languages*. / That said, getting *polished* answers in two *seconds* / can trick you into *thinking* you've understood *everything*. / Building *lasting* mastery still comes *down* to regular, *focused* practice.", '平心而论，AI 确实是入门神器，尤其学编程或外语时；但两秒钟给你漂亮答案，很容易让人产生“我都懂了”的错觉，想真正扎实掌握归根结底还得靠规律专注地练习。', 'shortcut|polished|trick|mastery|focused']
      ]], [1, [
        ['防止思维退化 (A)', "Honestly, *yeah*, I do worry a *bit*. / If we start treating *tools* as a *crutch*, / letting apps write every *email* or solve every *problem*, / our own *thinking* muscles slowly get *rusty*. / Tech should *back* up our brains, / not do all the *heavy* lifting for *us*.", '说实话确实有点担心。如果把工具当成拐杖，每封邮件、每个难题都全丢给软件代劳，我们自己的思考肌肉就会慢慢生锈；科技应该是大脑的帮手，而不是替我们扛下全部脑力活。', 'crutch|email|muscles|rusty|lifting'],
        ['工具进化正常化 (B)', "Not *overly*, to be *honest*. / People *panicked* about calculators and *spellcheck* too, / yet we just *shifted* our energy to more *creative* work. / On the *flip* side, using AI as a *sparring* partner / to spot blind *spots* actually sharpens your *judgement*.", '老实讲我倒没过度焦虑。当年大家也担心计算器和拼写检查，结果我们只是把精力转到了更有创意的工作上；反过来看，拿 AI 当陪练找思维盲区反而能打磨判断力。', 'panicked|shifted|creative|sparring|judgement']
      ]], [2, [
        ['共情与人情味 (A)', "For me, *genuine* empathy and real *communication* / will always stay *irreplaceable*. / A machine can *crunch* data and spit out *advice*, / yet it can't *read* a room or truly *feel* someone's pain. / That's why *doctors*, teachers, and *counsellors* / still need a warm *human* touch.", '对我来说，真诚的共情和有温度的沟通永远无法替代。机器能高速处理数据、甩出建议，却没法察言观色或感同身受；所以医生、老师和咨询师永远离不开温暖的人情味。', 'empathy|irreplaceable|machine|counsellors|touch'],
        ['临场判断与创意 (B)', "I'd put my *money* on creativity and *thinking* on your *feet*. / AI is great at *remixing* old patterns, / yet handling a *messy* real-world *crisis* / or making a tough *ethical* call / still comes down to *lived* human experience and *building* lasting trust.", '我更押注创造力和临场应变。AI 擅长重组既有套路，可面对一团乱麻的现实危机或艰难伦理抉择时，终究得靠人类的真实阅历和长期建立起来的信任。', 'creativity|patterns|crisis|ethical|trust']
      ]]]
    ]
  ].map(([id, mockSet, part, timeLimitSec, title, qOrCue, cuePoints, ver, idiomsStr, pronunciationTips, shRaw]) => ({
    id, mockSet, part, timeLimitSec, title,
    prompt: Array.isArray(qOrCue) ? qOrCue.map((q, i) => `${i + 1}) ${q}`).join(' ') : qOrCue,
    ...(Array.isArray(qOrCue) ? { questions: qOrCue } : { cueCardTitle: qOrCue }),
    cuePoints,
    versions: (Array.isArray(ver) && Array.isArray(ver[0]))
      ? ver.map((v, vi) => ({ qIdx: vi, tag: v[0], text: v[1], note: v[2] }))
      : [{ qIdx: 0, tag: ver[0], text: ver[1], note: ver[2] }],
    idioms: idiomsStr.split('|').map(s => {
      const m = s.match(/^(\d+)@([\s\S]+)$/);
      const body = m ? m[2] : s;
      const [phrase, meaning] = body.split(':');
      return m ? { qIdx: Number(m[1]), phrase, meaning } : { phrase, meaning };
    }),
    pronunciationTips,
    ...(shRaw ? { shadowScripts: shRaw.map(([qIdx, stList]) => ({ qIdx, stances: stList.map(([label, marked, cn, cl]) => ({ label, band: '7.0–7.5', marked, text: deriveShadowText(marked), cn, cloze: cl.split('|') })) })) } : {})
  }));

  const SPEAKING_STARTER_CHUNKS = SPEAKING_STARTER_CARDS.flatMap(c => (c.idioms || []).slice(0, 2).map(x => ({ w: x.phrase, m: x.meaning }))).slice(0, 12);

  // =========================================================================
  // IELTS Grammar Knowledge Tables (Noun Countability, Irregular Plurals,
  // Transitivity & Phrase Complement Patterns — Zero-Hallucination Curated)
  // =========================================================================
  function makeWordSet(str) {
    return new Set(str.trim().split(/\s+/).filter(Boolean));
  }

  const VOCAB_NOUN_PL_ONLY = makeWordSet(
    'police cattle goods clothes trousers pants jeans shorts scissors glasses spectacles binoculars ' +
    'headphones surroundings outskirts premises belongings savings earnings proceeds remains ruins ' +
    'ashes stairs specifics fundamentals essentials basics renewables valuables consumables ' +
    'perishables pharmaceuticals electronics cosmetics groceries refreshments congratulations thanks ' +
    'regards whereabouts odds troops authorities fumes antibiotics goggles personnel poultry kindred'
  );

  const VOCAB_NOUN_SAME_PL = makeWordSet(
    'species series means aircraft spacecraft sheep deer fish salmon trout offspring bison moose ' +
    'swine hovercraft crossroads headquarters corps'
  );

  // [U, usually sing.] IELTS nouns that commonly take a/an in high-band collocations
  // (e.g. "a rich cultural heritage", "reach a consensus", "an abundance of", "a wealth of")
  const VOCAB_NOUN_U_SING = makeWordSet(
    'heritage consensus abundance wealth willingness ecology geology bother presence uptake ' +
    'surrender sprawl dazzle awareness mastery calm'
  );

  // Non-plain-[C] exclusions (substantivized adjectives, proper nouns, singular-only, plural-sense hybrids)
  // so heuristic suffix/CN checks never mislabel them as simple countable [C].
  const VOCAB_NOUN_NON_C_EXCLUDE = makeWordSet(
    'elderly insane wicked meek unquote mediterranean advent equator vicinity military crossroad ' +
    'spoil specific particular edible suspender refreshment ceramic moral demographic spectacle ' +
    'grocery thermal casual textile compass staff livestock data media leadership'
  );

  const VOCAB_NOUN_U = makeWordSet(
    'advice information evidence research equipment furniture luggage baggage ' +
    'knowledge progress traffic pollution garbage rubbish trash waste ' +
    'legislation funding welfare poverty unemployment employment obesity nutrition hygiene ' +
    'literacy numeracy privacy violence coverage guidance feedback homework coursework housework ' +
    'paperwork software hardware machinery scenery poetry prose pottery porcelain jewellery jewelry ' +
    'clothing footwear transport transportation electricity energy wildlife biodiversity weather news ' +
    'money cash capital inflation prestige chaos gravity oxygen hydrogen carbon nitrogen ' +
    'radiation erosion deforestation urbanisation urbanization globalisation globalization automation ' +
    'immigration discrimination corruption censorship surveillance tourism agriculture ' +
    'manufacturing commerce consumption efficiency productivity sustainability inequality ' +
    'creativity empathy anxiety insomnia hunger thirst warmth moisture humidity ' +
    'friction momentum alcohol caffeine sugar salt flour rice wheat wool cotton leather ' +
    'lumber concrete cement steel copper aluminium aluminum plastic rubber petrol gasoline ' +
    'coal water air dust mud sand snow rain ice steam smoke fog sunshine sunlight darkness silence ' +
    'music literature geography biology chemistry physics economics politics mathematics ' +
    'psychology sociology archaeology archeology astronomy meteorology ' +
    'engineering journalism advertising marketing banking insurance logistics maintenance storage ' +
    'disposal recycling conservation preservation evolution plagiarism consumerism ' +
    'feminism optimism pessimism bullying catering healing well-being wellbeing ' +
    'adolescence coexistence coherence arrogance assistance avoidance clarity ' +
    'conformity continuity availability effectiveness fitness ' +
    'access compliance congestion contamination degradation deprivation deterioration ' +
    'fertility fragility greed hospitality immunity loneliness malnutrition ' +
    'mobility mortality neglect nostalgia overcrowding overwork pacifism perseverance prosperity ' +
    'racism reliability resilience sanitation self-esteem sewage slavery solidarity ' +
    'stability starvation stigma toxicity transparency turmoil validity vitality ' +
    'laughter applause courage bravery honesty integrity patience wisdom luck fun ' +
    'leisure absorption accreditation agitation alienation ' +
    'cutlery crockery stationery merchandise foliage vegetation ' +
    'topography gold bronze platinum uranium mercury helium methane ozone kerosene ' +
    'asphalt gravel clay silt compost manure debris rubble soot smog ventilation insulation ' +
    'plumbing wiring lighting heating cooling refrigeration irrigation drainage navigation aviation ' +
    'shipping freight transit commuting telecommuting outsourcing downsizing ' +
    'solvency liquidity collateral leverage throughput austerity stagnation ' +
    'deflation taxation diplomacy sovereignty autonomy anarchy propaganda rhetoric ' +
    'litigation arbitration mediation custody parole bail probation detention imprisonment ' +
    'incarceration deterrence rehabilitation restitution redress accountability ' +
    'governance jurisdiction enforcement implementation supervision oversight scrutiny ' +
    'verification validation authenticity credibility legitimacy objectivity neutrality impartiality ' +
    'stereotyping compassion altruism benevolence animosity resentment jealousy ' +
    'envy grief despair melancholy euphoria contentment fulfillment fulfilment satisfaction ' +
    'indignation contempt disdain remorse guilt shame humiliation ' +
    'embarrassment dignity humility modesty vanity complacency apathy indifference skepticism ' +
    'scepticism cynicism naivety maturity innocence decency etiquette courtesy chivalry ' +
    'generosity frugality thrift laziness idleness diligence persistence tenacity ' +
    'ingenuity intuition cognition consciousness mindfulness dedication ' +
    'affection fondness intimacy kinship camaraderie companionship solitude isolation segregation ' +
    'integration assimilation inclusion exclusion marginalisation marginalization polarization ' +
    'polarisation gentrification industrialisation industrialization modernisation modernization ' +
    'privatisation privatization deregulation subsidisation subsidization mechanisation ' +
    'mechanization digitisation digitization electrification reforestation desertification ' +
    'salinisation salinization acidification eutrophication photosynthesis respiration digestion ' +
    'metabolism germination pollination fermentation evaporation condensation ' +
    'precipitation sedimentation weathering glaciation sublimation combustion oxidation corrosion ' +
    'decay decomposition pasteurisation pasteurization sterilisation sterilization immunisation ' +
    'immunization anaesthesia anesthesia chemotherapy radiotherapy physiotherapy psychotherapy ' +
    'acupuncture homeopathy diabetes asthma arthritis dementia malaria tuberculosis cholera ' +
    'influenza pneumonia leukemia epilepsy autism dyslexia anorexia bulimia hypertension ' +
    'cholesterol calcium sodium potassium magnesium zinc fibre fiber starch glucose insulin ' +
    'dopamine serotonin adrenaline cortisol plasma marrow cartilage enamel saliva sweat perspiration ' +
    'blood flesh approval blame anger butter clutter chatter thunder slaughter labor ' +
    'labour humor humour vigor vigour candor rigor rigour splendor armor armour liquor ' +
    'ownership citizenship stewardship sportsmanship workmanship worship fluency expertise ' +
    'craftsmanship proficiency urgency relevance significance prominence dominance ' +
    'visibility flexibility adequacy accuracy sufficiency endurance obedience defiance ' +
    'tolerance resistance teamwork independence publicity cohesion embezzlement attrition ' +
    'disillusionment replenishment enfranchisement differentiation produce permission humankind ' +
    'mankind humanity behalf intent simplicity revenge nourishment abandonment polling stuff ' +
    'transplantation gadgetry embedment disenchantment concealment pasturage patriotism ' +
    'absenteeism journalese bafflement bewilderment computerization computerisation bluster ' +
    'enslavement aliment recruitment fieldwork topsoil granite surf merchandising glamor glamour ' +
    'solitary scope unity inhumanity fauna flora jargon slang punctuation'
  );

  const VOCAB_NOUN_CU = makeWordSet(
    'experience work time space paper room light sound noise glass iron wood stone hair fruit food ' +
    'coffee tea wine beer chicken crime culture language education health sport exercise travel ' +
    'business industry technology science art design fashion architecture nature environment society ' +
    'population government policy law power authority influence impact effect pressure stress damage ' +
    'harm risk danger threat safety security freedom justice equality responsibility duty effort ' +
    'attempt change growth development expansion decline reduction increase decrease rise fall ' +
    'movement activity behaviour behavior performance production investment income profit cost ' +
    'expense budget debt tax value quality quantity capacity potential ability skill talent ' +
    'intelligence memory attention focus interest concern fear hope trust confidence respect pride ' +
    'pleasure pain suffering relief support aid help care treatment protection prevention control ' +
    'management cooperation competition conflict debate discussion argument disagreement agreement ' +
    'compromise communication interaction contact participation involvement contribution commitment ' +
    'loyalty reputation status identity personality character attitude opinion view belief theory ' +
    'concept philosophy principle tradition custom innovation invention study analysis proof truth ' +
    'reality success failure fortune opportunity chance choice variety diversity balance contrast ' +
    'similarity difference distance speed weight height depth length width strength temperature ' +
    'climate fire life death youth childhood sleep diet disease illness cancer medicine shelter ' +
    'housing land property soil ground surface material substance matter metal fuel force heat oil ' +
    'gas finance currency shortage surplus yield recession democracy monarchy ideology bias prejudice ' +
    'virtue perception tissue fat protein fertilizer fertiliser pesticide vaccination adaptation ' +
    'addiction addition administration allocation ambition application aspiration assertion ' +
    'assessment assignment charity complexity defence defense dependence existence incidence ' +
    'weakness understanding structure transfer shift launch estimate purpose emission resource ' +
    'discipline tension adventure altitude appearance atmosphere celebration challenge charge ' +
    'circumstance civilization civilisation cold comment commercial commission drought favour favor ' +
    'flavour flavor odour odor vapour vapor terror horror hardship deficiency discrepancy capability ' +
    'utility intensity density velocity frequency priority competency ' +
    'history famine upbringing accommodation harmony infrastructure scarcity disruption vulnerability ' +
    'morality compensation consistency hostility bankruptcy bureaucracy extravagance revenue trade ' +
    'output input execution circulation concentration terminology pathology comprehension antiquity ' +
    'silver outrage devotion litter attendance terrain diesel migration turnover cargo extinction ' +
    'voltage timber entertainment recreation curiosity irritation honour honor sympathy exhaust ' +
    'sorrow frustration fatigue vocabulary expenditure judgment judgement intention expression ' +
    'detail emphasis establishment gender correspondence confirmation enrolment enrollment apparatus ' +
    'landfill dairy sculpture sediment refurbishment disappointment excitement redundancy ' +
    'reinforcement composition assembly alignment disorder alarm murder burglary slander retrenchment ' +
    'devaluation precedent disaster incentive illustration indication presentation sanctuary ' +
    'commentary decoration wonder temptation rarity preserve warrant interrelationship refinement ' +
    'neutral hindrance allotment requisition arrangement image present scale finish extension mass ' +
    'stretch current distraction tender ornament improvisation charter metaphor nationality pitch ' +
    'scent conditioner remover attractant crust bloom induction drill liver assurance torment ' +
    'association consignment maneuver manoeuvre courtship propellant configuration churn mime ' +
    'repellent qualification homestay pavement shipment fare grassland pepper inventory biography ' +
    'curry parliament congress pasture detergent cheer acquaintance upset temper friendship membership'
  );

  const VOCAB_NOUN_C_CORE = makeWordSet(
    'reject notion substitute sequence parameter objective outcome scheme hypothesis thesis crisis ' +
    'basis criterion phenomenon diagnosis axis oasis stimulus focus radius syllabus index appendix ' +
    'matrix formula larva alga curriculum bacterium datum stratum stadium symposium source region ' +
    'relationship wage facility measure factor issue method approach strategy solution barrier ' +
    'obstacle trend symptom account address advantage agency agenda agent allergy alternative ' +
    'appointment aspect award background balcony band bar benefit board bonus border brochure ' +
    'calendar candidate career case catalogue catalog category cause celebrity cell ceremony ' +
    'certificate championship checklist chief circle claim clause client code coincidence collection ' +
    'committee community citizen resident consumer commuter pedestrian tourist passenger patient ' +
    'student graduate employee employer entrepreneur colleague specialist expert scientist researcher ' +
    'journalist politician official authority figure individual adult teenager child infant ' +
    'vehicle car bus train bicycle device gadget smartphone appliance machine tool instrument weapon ' +
    'building structure house apartment flat office factory warehouse museum gallery library theatre ' +
    'theater cinema stadium auditorium cafeteria campus dormitory hospital clinic pharmacy restaurant ' +
    'hotel resort airport station harbour harbor bridge tunnel highway avenue street road lane aisle ' +
    'park garden forest jungle desert island lake river ocean sea mountain valley coast beach cliff ' +
    'planet star galaxy satellite orbit organism mammal reptile insect bird plant crop seed ' +
    'root stem leaf branch flower tree ecosystem habitat gene organ brain heart lung ' +
    'muscle bone nerve vein vaccine drug pill tablet dose survey questionnaire poll census ' +
    'experiment trial sample specimen report article essay paragraph sentence phrase word term ' +
    'document contract license licence permit visa passport ticket receipt invoice bill fee fine ' +
    'grant subsidy loan mortgage bond share stock asset liability deficit penalty reward prize ' +
    'medal trophy scholarship internship apprenticeship partnership fellowship ' +
    'dictatorship mechanism harness witness setting fitting project program programme campaign ' +
    'initiative reform regulation rule statute guideline standard benchmark target goal aim ' +
    'milestone deadline schedule timetable routine habit pattern cycle phase stage era epoch ' +
    'decade century millennium generation minority majority proportion percentage ratio rate margin ' +
    'gap peak plateau trough flaw defect drawback downside pitfall shortcoming merit ' +
    'feature trait attribute dimension element component ingredient variable indicator metric ' +
    'constraint limitation hurdle dilemma paradox controversy dispute lawsuit ' +
    'verdict offence offense victim suspect culprit refugee immigrant migrant ' +
    'ancestor descendant pioneer founder leader mentor coach tutor lecturer professor'
  );

  const VOCAB_IRREG_PL = Object.fromEntries((
    'phenomenon:phenomena|criterion:criteria|analysis:analyses|basis:bases|crisis:crises|' +
    'hypothesis:hypotheses|thesis:theses|oasis:oases|diagnosis:diagnoses|axis:axes|emphasis:emphases|' +
    'synopsis:synopses|parenthesis:parentheses|medium:media|curriculum:curricula|bacterium:bacteria|' +
    'datum:data|stratum:strata|symposium:symposia|stimulus:stimuli|radius:radii|alumnus:alumni|' +
    'fungus:fungi|nucleus:nuclei|cactus:cacti|index:indices / indexes|appendix:appendices|' +
    'matrix:matrices|vertex:vertices|formula:formulae / formulas|larva:larvae|vertebra:vertebrae|' +
    'alga:algae|child:children|foot:feet|tooth:teeth|mouse:mice|goose:geese|person:people|woman:women|' +
    'man:men|ox:oxen|leaf:leaves|life:lives|knife:knives|wife:wives|shelf:shelves|half:halves|' +
    'wolf:wolves|thief:thieves|self:selves|loaf:loaves|calf:calves|echo:echoes|hero:heroes|' +
    'potato:potatoes|tomato:tomatoes|volcano:volcanoes|mosquito:mosquitoes|focus:foci / focuses|' +
    'syllabus:syllabi / syllabuses|stadium:stadiums / stadia'
  ).split('|').map(s => s.split(':')));

  // Explicit IELTS Usage & Complement Map (normalized lowercase phrase or single word)
  const VOCAB_USAGE_MAP = {
    // Single-word grammar & collective/plural traps
    'elderly': ['adj. 不可写 an elderly / elderlies！', '表“老年人群体”用 the elderly（接复数谓语）或 elderly people'],
    'refrain': ['vi. 不及物：后接 + from doing（忌加人作宾语，不可写 refrain sb from doing！）'],
    'staff': ['集合名词（全体员工）：忌写 a staff / staffs，单人写 a member of staff；英式常接复数谓语 (staff are)'],
    'livestock': ['集合复数 [pl.]：常接复数谓语 (Livestock are...)，不可加 a 或 -s'],
    'personnel': ['集合复数 [pl.]（员工）：接复数谓语，不可写 a personnel / personnels；表“人事部门”时作 [U]'],
    'poultry': ['表“家禽”作 [pl.] 接复数谓语；表“禽肉”作不可数 [U]'],
    'data': ['学术写作作复数 (data are) 或不可数单数 (data is) 均可，忌写 a data / datas'],
    'media': ['medium 复数，常用 the media（可接复数或单数谓语），忌写 a media / medias'],
    'leadership': ['表“领导力”作不可数 [U]；表“领导层”作集合单数 (the leadership)'],
    'besides': ['作介词后接 + 名词/doing（除…之外还）；作副词放句首加逗号 (Besides, ...)'],
    'since': ['作连词后接 + 完整从句（自从/既然）；作介词后接 + 时间点 (since 2010)'],
    'until': ['作连词后接 + 完整从句；作介词后接 + 时间点 (until 2030)'],
    'insane': ['adj. 表群体须用 the insane（接复数谓语），不可写 an insane'],
    'wicked': ['adj. 表群体须用 the wicked（接复数谓语），不可写 a wicked'],
    'meek': ['adj. 表群体须用 the meek（接复数谓语），不可写 a meek'],
    'advent': ['n.[sing.] 仅作单数，固定搭配 the advent of sth，无复数'],
    'equator': ['n.[sing.] 专指赤道，固定搭配 the equator'],
    'vicinity': ['n.[U/sing.] 常用固定搭配 in the vicinity of sth'],
    'military': ['表“军方”常用 the military（英式可接单数或复数谓语）'],
    'refreshment': ['表“茶点/饮品”常用复数 refreshments（听力高频）；表“恢复精力”作 [U]'],
    'ceramic': ['表“陶瓷制品”用复数 ceramics；表“制陶工艺”作 [U] (Ceramics is...)'],
    'humanity': ['表“人类/人性”作不可数 [U]；表“人文学科”用复数 the humanities'],
    'medium': ['n.[C] 媒介：不规则复数 media（传播媒介）/ mediums（灵媒）'],
    'crossroad': ['标准拼写为 crossroads（单复同形：a crossroads / several crossroads）'],
    // Curated phrase complement & transitivity entries (OALD / CALD verified)
    'refer to': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形）', '常搭配：refer to A as B（把 A 称作 B）'],
    'a number of': ['量词短语：后接 + 可数名词复数（谓语用复数！）', '区分：the number of 后谓语用单数'],
    'the number of': ['后接 + 可数名词复数（谓语用单数！）', '区分：a number of 后谓语用复数'],
    'a majority of': ['量词短语：后接 + 可数名词复数（谓语常复数；不可修饰不可数物质名词）'],
    'hundreds of thousands of': ['量词短语：后接 + 可数名词复数（忌 + doing）'],
    'an average of': ['后接 + 数字/数量 + 名词（如 an average of 30 hours），忌 + doing'],
    'a range of sth': ['量词短语：后接 + 可数名词复数（忌 + doing）'],
    'a variety of sth': ['量词短语：后接 + 可数名词复数（谓语常复数；区分 the variety of 用单数）'],
    'masses of sth': ['量词短语：后接 + 可数名词复数 / 不可数名词（偏口语，雅思写作宜用 large quantities of）'],
    'a wealth of sth': ['量词短语：后接 + 不可数名词 / 可数名词复数（如 a wealth of evidence）'],
    'a set of sth': ['量词短语：后接 + 可数名词复数（谓语常单数）'],
    'a sort of sth': ['限定词短语：后接 + 名词（单数可数名词前常省 a/an，忌 + doing）'],
    'at a rate of sth': ['介词短语：后接 + 具体数字/比率（如 at a rate of 5% per year）'],
    'a great deal': ['作副词：修饰动词或比较级（如 a great deal better）', '加 of 后接 + 不可数名词 [U]'],
    'a great deal of': ['量词短语：后接 + 不可数名词 [U]（谓语用单数）'],
    'a large amount of': ['量词短语：后接 + 不可数名词 [U]（谓语用单数）'],
    'an amount of': ['量词短语：后接 + 不可数名词 [U]'],
    'a wide range of': ['量词短语：后接 + 可数名词复数（或不可数名词）'],
    'a variety of': ['量词短语：后接 + 可数名词复数（谓语常复数）'],
    'dozens of': ['量词短语：后接 + 可数名词复数'],
    'scores of': ['量词短语：后接 + 可数名词复数'],
    'a host of': ['量词短语：后接 + 可数名词复数'],
    'a couple of': ['量词短语：后接 + 可数名词复数'],
    'a handful of': ['量词短语：后接 + 可数名词复数'],
    'an array of': ['量词短语：后接 + 可数名词复数'],
    'a means of': ['后接 + 名词 / doing（最地道；means 单复同形）'],
    'a lack of': ['后接 + 名词（可数复数或不可数）'],
    'a period of': ['后接 + 时间名词（如 a period of rapid growth）'],
    'come about': ['vi. 不及物动词短语（发生）：绝不直接带宾语，无被动语态！'],
    'sort of': ['口语缓冲副词：修饰形容词/动词/副词（如 sort of tired），不是介词，正式写作避免使用'],
    'take over': ['可分离及物（接管：代词放中间 take it over）；也可不及物（His son took over）'],
    'bring about': ['可分离及物动词短语（引发/促成）：后接名词，代词放中间 (bring it about)'],
    'in between': ['主要作副词独立修饰（如 somewhere in between）；口语偶作介词接成对名词，忌 + doing'],
    'in case': ['从属连词短语：后接 + 完整从句（以防万一）；区分 in case of + 名词'],
    'in case of sth': ['介词短语：后接 + 名词/动名词（不可直接接完整从句！）'],
    'up to date': ['形容词性短语：作表语 (be/keep up to date) 或加连字符作定语 (up-to-date)'],
    'on board': ['可作表语/状语 (be/come on board)，也可直接作介词接交通工具名词 (on board the flight)'],
    'act as sth': ['as 后接 + 名词 / 身份角色（如 act as a catalyst），严忌直接接形容词！'],
    'serve as sth': ['as 后接 + 名词 / 身份职务（如 serve as a reminder），严忌直接接形容词！'],
    'be known as sth': ['as 后接 + 名词 / 称号 / 身份（如 be known as a pioneer）'],
    'have trouble doing sth': ['结构：have trouble (in) doing sth 或 have trouble with + 名词（忌直接接名词或 + to do！）'],
    'consider… to be sth': ['to be 后接 + 名词 / 形容词（如 consider it to be essential / a success）'],
    'avoid doing sth': ['后接 + 名词 / doing（严忌 + to do！）'],
    'be worth doing sth': ['后接 + 名词 / doing（主动形式表被动意义，忌 + to do / being done！）'],
    'be used to sth/doing sth': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形；区分 used to do“过去常常”）'],
    'be no need to do': ['常用于存在句：There is no need to do sth（to 为不定式 + 动词原形）'],
    'work out': ['“锻炼/进展顺利”作不及物 (vi.)；“算出/解决”作可分离及物 (work it out)'],
    'take off': ['“起飞/迅速走红”作不及物 (vi.)；“脱下/请假”作可分离及物 (take it off)'],
    'come across': ['“给人印象”作不及物 + as adj./n. 或 adv.；“偶然遇见”为不可分及物 (+ sb/sth)'],
    'go through': ['“法案/协议通过”作不及物 (vi.)；“经历/仔细检查”为不可分及物 (+ 名词)'],
    'go over': ['“检查/复盘”为不可分及物 (+ 名词)；“前往某处”作不及物 (+ to + 地点)'],
    'break through': ['可作不及物 (vi.)，也可作及物 (+ 名词，突破障碍/瓶颈)'],
    'build up': ['“逐渐增多/积累”可作不及物 (vi.)，也可作可分离及物 (build it up)'],
    'give up': ['“投降/认输”可作不及物 (vi.)；“放弃”作可分离及物 (give it up / give up doing)'],
    'pick up': ['“改善/回升”可作不及物 (vi.)；“捡起/习得”作可分离及物 (pick it up)'],
    'fill in': ['“填写”作可分离及物 (fill it in)；“暂时代替”作不及物 + for sb'],
    'fill out': ['“填写表格”作可分离及物 (fill it out)；“变丰满/扩张”作不及物 (vi.)'],
    'cut down': ['“砍伐/压低成本”作可分离及物 (cut it down)；“削减摄入/消费”常用 cut down on + n./doing'],
    'be located in': ['后接 + 地点名词（不可接 doing）'],
    'go on sth': ['表“去旅行/休假/罢工”后仅接名词 (go on holiday/strike)，不可接 doing'],
    'far from sth': ['后接 + 形容词 / 名词 / doing（如 far from perfect / satisfactory）'],
    'as to': ['介词短语：后接 + 名词 / wh- 从句 / whether（忌直接接 that 从句）'],
    'be available to': ['接人/对象用介词 to + sb/sth；接动作可用不定式 to do（如 available to help）'],
    'be prone to sth': ['接名词/动名词 (prone to errors/overheating)，亦可接不定式 be prone to do'],
    'entitle sb to sth': ['接名词 (entitle sb to compensation) 或不定式 (entitle sb to do)'],
    'go on to sth': ['接名词 (go on to university) 或不定式 (go on to do，接着做另一事)'],
    'direct sb to sth': ['指路用 to + 地点；指示做某事用 direct sb to do'],
    'appeal to sb': ['表“吸引”接 sb/sth；表“呼吁/恳请”用 appeal to sb to do sth'],
    'in return': ['独立作副词状语', '加 for 后接 + 名词 / doing（in return for sth）'],
    'in addition': ['独立作副词衔接（句首加逗号）', '加 to 后接 + 名词 / doing'],
    'in addition to': ['to 为介词：后接 + 名词 / doing（忌接完整句子）'],
    'due to': ['to 为介词：后接 + 名词 / doing（忌接完整句子）'],
    'owing to': ['to 为介词：后接 + 名词 / doing（忌接完整句子）'],
    'prior to': ['to 为介词：后接 + 名词 / doing'],
    'according to': ['to 为介词：后接 + 名词 / 人 / 报告'],
    'contrary to': ['to 为介词：后接 + 名词（如 contrary to popular belief）'],
    'lead to': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形）'],
    'contribute to': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形）'],
    'give rise to': ['to 为介词：后接 + 名词 / doing（正式替代 cause）'],
    'look forward to': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形）'],
    'object to': ['to 为介词：后接 + 名词 / doing'],
    'pay attention to': ['to 为介词：后接 + 名词 / doing'],
    'turn to': ['to 为介词：后接 + 名词 / doing / sb（求助/转向）'],
    'belong to': ['to 为介词：后接 + 名词 / sb（无被动语态！）'],
    'happen to': ['happen to + sb/sth（发生在…身上）', 'happen to do（碰巧做某事）'],
    'apply to': ['表“适用于/申请”接 to + 名词/sb；表“申请做某事”可接 apply to do'],
    'respond to': ['to 为介词：后接 + 名词 / doing'],
    'react to': ['to 为介词：后接 + 名词 / doing'],
    'adapt to': ['to 为介词：后接 + 名词 / doing'],
    'adjust to': ['to 为介词：后接 + 名词 / doing'],
    'adhere to': ['to 为介词：后接 + 名词（遵守规则/原则）'],
    'resort to': ['to 为介词：后接 + 名词 / doing（诉诸于）'],
    'subscribe to': ['to 为介词：后接 + 名词 / doing（订阅/赞同）'],
    'be accustomed to': ['to 为介词：后接 + 名词 / doing（忌 + 动词原形）'],
    'be used to': ['to 为介词：后接 + 名词 / doing（习惯于；区别于 used to do）'],
    'be committed to': ['to 为介词：后接 + 名词 / doing'],
    'be dedicated to': ['to 为介词：后接 + 名词 / doing'],
    'be devoted to': ['to 为介词：后接 + 名词 / doing'],
    'be opposed to': ['to 为介词：后接 + 名词 / doing'],
    'be exposed to': ['to 为介词：后接 + 名词 / doing'],
    'be prone to': ['接名词 / doing（易遭受…），亦可接不定式 be prone to do'],
    'be subject to': ['to 为介词：后接 + 名词（易受…影响 / 须服从）'],
    'be attached to': ['to 为介词：后接 + 名词 / doing'],
    'be native to': ['to 为介词：后接 + 地点名词（原产于…）'],
    'be unique to': ['to 为介词：后接 + 名词 / 群体（为…所独有）'],
    'be analogous to': ['to 为介词：后接 + 名词（类似于…）'],
    'as opposed to': ['to 为介词：后接 + 名词 / doing（与…相反，而非…）'],
    'in response to': ['to 为介词：后接 + 名词 / doing'],
    'in relation to': ['to 为介词：后接 + 名词 / doing'],
    'in contrast to': ['to 为介词：后接 + 名词 / doing'],
    'with reference to': ['to 为介词：后接 + 名词 / doing'],
    'with regard to': ['to 为介词：后接 + 名词 / doing'],
    'at the expense of': ['of 为介词：后接 + 被牺牲的正面名词 / doing'],
    'in terms of': ['of 为介词：后接 + 名词 / doing'],
    'instead of': ['of 为介词：后接 + 名词 / doing（不可直接接完整句子）'],
    'in spite of': ['of 为介词：后接 + 名词 / doing（不可直接接完整句子）'],
    'in spite of sth': ['介词短语：后接 + 名词 / doing（不可直接接完整句子！）'],
    'because of': ['of 为介词：后接 + 名词 / doing（不可直接接完整句子）'],
    'regardless of': ['of 为介词：后接 + 名词 / doing / whether 从句'],
    'make up': ['及物动词短语：后接 + 名词（构成/占比/编造）', '表“和好”时常作不及物'],
    'speed up': ['及物/不及物：后接 + 名词，或独立表“加速”'],
    'the same as': ['as 后接 + 名词 / 代词 / 从句'],
    'as far as': ['表“直至/远至”后接 + 地点/数量；表“就…而言”后接从句 (as far as I am concerned)'],
    'in so far as': ['连词短语：后接 + 完整从句（在…程度上）'],
    'opt to': ['to 为不定式：后接 + 动词原形 (do)'],
    'tend to': ['to 为不定式：后接 + 动词原形 (do)'],
    'be likely to': ['to 为不定式：后接 + 动词原形 (do)'],
    'be eager to': ['to 为不定式：后接 + 动词原形 (do)'],
    'in order to': ['to 为不定式：后接 + 动词原形 (do)'],
    'so as to': ['to 为不定式：后接 + 动词原形 (do)'],
    'used to': ['to 为不定式：后接 + 动词原形 (do)（过去常常）']
  };

  const VOCAB_INFINITIVE_TO_PHRASES = new Set([
    'be able to', 'be willing to', 'be supposed to', 'be likely to', 'be reluctant to',
    'be bound to', 'be inclined to', 'be designed to', 'be expected to', 'be forced to',
    'be required to', 'be ready to', 'be sure to', 'be about to', 'be determined to',
    'be anxious to', 'be eager to', 'be welcome to', 'be fair to', 'feel free to',
    'fail to', 'manage to', 'aim to', 'attempt to', 'intend to', 'seek to', 'tend to',
    'afford to', 'threaten to', 'proceed to', 'mean to', 'opt to', 'ought to', 'have to',
    'need to', 'in order to', 'so as to', 'used to', 'be no need to'
  ]);

  const VOCAB_VERB_DOING = makeWordSet(
    'avoid enjoy suggest recommend consider mind deny admit finish risk postpone delay miss ' +
    'appreciate involve practice practise imagine resist tolerate resent quit'
  );
  const VOCAB_VERB_TODO = makeWordSet(
    'refuse decline decide choose opt afford manage fail tend aim strive seek intend attempt ' +
    'hesitate promise threaten agree offer prepare pretend deserve demand hope plan arrange volunteer'
  );
  const VOCAB_VERB_SB_TODO = makeWordSet(
    'allow enable encourage motivate persuade urge force compel require expect advise remind warn ' +
    'inspire entitle permit cause prompt'
  );
  const VOCAB_VERB_FROM_DOING = makeWordSet(
    'prevent stop prohibit deter discourage protect ban'
  );
  const VOCAB_VERB_AS = makeWordSet(
    'regard view perceive treat define classify depict portray'
  );
  const VOCAB_PREP_CONNECTORS = makeWordSet(
    'despite unlike during throughout amid amidst via versus'
  );
  const VOCAB_CONJ_CONNECTORS = makeWordSet(
    'although though whereas while unless whenever wherever'
  );
  const VOCAB_ADV_CONNECTORS = makeWordSet(
    'however nevertheless nonetheless furthermore moreover therefore consequently hence thus ' +
    'meanwhile otherwise likewise conversely instead additionally'
  );
  const VOCAB_SEPARABLE_PHRASAL = new Set((
    'carry out|bring in|bring up|call off|clear up|cut off|' +
    'figure out|find out|hand in|hold back|keep up|lay off|leave out|' +
    'look up|make out|pass on|point out|put forward|put off|put out|rule out|set aside|' +
    'set up|sort out|sum up|take in|take on|take up|turn down|use up|wipe out|write down'
  ).split('|'));
  const VOCAB_FIXED_ADVERBIAL = new Set([
    'later on', 'from then on', 'to begin with', 'on the other hand', 'in the long run',
    'in fact', 'in general', 'in particular', 'by contrast', 'at all', 'above all', 'after all',
    'all in all', 'as a result', 'as a whole', 'at least', 'at most', 'at once', 'by chance',
    'by far', 'for example', 'for instance', 'in advance', 'in brief', 'in common',
    'in conclusion', 'in detail', 'in effect', 'in essence', 'in order', 'in person', 'in place',
    'in practice', 'in principle', 'in private', 'in public', 'in reality', 'in short', 'in theory',
    'in time', 'in turn', 'in vain', 'on average', 'on duty', 'on earth', 'on purpose',
    'on sale', 'on time', 'out of date', 'out of order', 'out of place', 'out of work', 'so far',
    'vice versa', 'word for word', 'face to face', 'day by day', 'little by little',
    'now and then', 'once in a while', 'sooner or later', 'step by step', 'time and again',
    'at the same time', 'on the flip side', 'by and large', 'from scratch', 'off the beaten track'
  ]);
  const VOCAB_PREP_IN_ON_PHRASES = new Set([
    'depend on', 'rely on', 'reliance on', 'focus on', 'concentrate on', 'insist on',
    'have an impact on', 'be dependent on', 'be based on', 'count on', 'draw on', 'embark on',
    'impose on', 'check on', 'originate in', 'play an important role in',
    'be interested in', 'believe in', 'participate in', 'engage in', 'succeed in', 'result in',
    'invest in', 'specialize in', 'specialise in', 'consist in', 'persist in'
  ]);


  // Curated IELTS Academic Writing Synonym Clusters (OALD / Collins COBUILD verified)
  // Used for non-punitive soft-prompts when a learner enters a valid academic synonym
  // instead of the card's exact target expression.
  const WRITING_SYNONYM_CLUSTERS = [
    ['take place', 'occur', 'happen', 'arise', 'come about', 'unfold', 'transpire'],
    ['lead to', 'result in', 'give rise to', 'bring about', 'cause', 'trigger', 'induce', 'generate', 'spark', 'provoke', 'breed', 'produce'],
    ['result from', 'stem from', 'arise from', 'originate from', 'originate in', 'derive from', 'be rooted in', 'be attributed to'],
    ['rely on', 'depend on', 'count on', 'hinge on', 'rest on', 'be dependent on'],
    ['reliance on', 'dependence on', 'dependency on'],
    ['mitigate', 'alleviate', 'ease', 'relieve', 'lessen', 'reduce', 'curb', 'curtail', 'abate', 'soften', 'cushion', 'ameliorate'],
    ['vital', 'vital to', 'crucial', 'crucial to', 'essential', 'essential to', 'essential for', 'indispensable', 'indispensable to', 'pivotal', 'critical', 'paramount', 'key', 'key to', 'central', 'central to', 'fundamental'],
    ['in the long run', 'in the long term', 'over the long term', 'ultimately', 'eventually'],
    ['in the short run', 'in the short term', 'temporarily', 'initially', 'in the near term'],
    ['to some extent', 'to a certain extent', 'to a degree', 'to some degree', 'partly', 'partially', 'in part'],
    ['as opposed to', 'rather than', 'instead of', 'in contrast to', 'unlike', 'as distinct from'],
    ['on the other hand', 'by contrast', 'in contrast', 'conversely', 'however', 'nevertheless', 'nonetheless', 'yet', 'whereas'],
    ['for example', 'for instance', 'such as', 'by way of illustration'],
    ['in addition', 'furthermore', 'moreover', 'additionally', 'besides', 'what is more', 'in addition to', 'apart from', 'aside from'],
    ['in conclusion', 'to sum up', 'in sum', 'all in all', 'overall', 'in short', 'in brief', 'to conclude', 'on the whole'],
    ['due to', 'owing to', 'because of', 'on account of', 'as a result of', 'thanks to', 'in view of', 'given that'],
    ['in spite of', 'despite', 'regardless of', 'notwithstanding'],
    ['in order to', 'so as to', 'for the purpose of', 'with the aim of', 'with a view to'],
    ['seek to', 'aim to', 'attempt to', 'try to', 'strive to', 'endeavour to', 'endeavor to', 'intend to'],
    ['aim at', 'aim for', 'target', 'strive for', 'pursue'],
    ['pose a threat', 'threaten', 'endanger', 'jeopardise', 'jeopardize', 'imperil', 'put at risk', 'present a threat'],
    ['account for', 'make up', 'constitute', 'represent', 'comprise', 'explain'],
    ['regard as', 'view as', 'consider as', 'consider', 'see as', 'perceive as', 'treat as', 'recognise as', 'recognize as', 'deem'],
    ['a majority of', 'most of', 'the bulk of', 'the greater part of'],
    ['a wide range of', 'a range of', 'a variety of', 'a host of', 'an array of', 'a wealth of', 'numerous', 'various', 'diverse', 'myriad', 'multiple'],
    ['suitable for', 'appropriate for', 'well suited to', 'suited to', 'fit for', 'applicable to'],
    ['likely to', 'tend to', 'inclined to', 'prone to', 'apt to', 'bound to', 'liable to'],
    ['harmful to', 'detrimental to', 'damaging to', 'injurious to', 'adverse to', 'destructive to', 'deleterious to'],
    ['beneficial to', 'conducive to', 'advantageous to', 'favourable to', 'favorable to', 'helpful to'],
    ['comply with', 'adhere to', 'abide by', 'conform to', 'obey', 'follow', 'observe'],
    ['cope with', 'deal with', 'handle', 'tackle', 'address', 'confront', 'manage', 'attend to', 'grapple with'],
    ['allocate', 'distribute', 'assign', 'devote', 'channel', 'earmark', 'apportion', 'allot'],
    ['implement', 'carry out', 'enforce', 'execute', 'put into effect', 'enact', 'institute', 'introduce'],
    ['give priority to', 'prioritise', 'prioritize', 'put first'],
    ['make progress', 'advance', 'progress', 'improve', 'make headway', 'make strides'],
    ['put forward', 'propose', 'suggest', 'present', 'advance', 'advocate', 'recommend'],
    ['die out', 'become extinct', 'disappear', 'vanish', 'fade away', 'perish', 'dwindle'],
    ['cut down', 'cut down on', 'reduce', 'curb', 'slash', 'curtail', 'trim', 'lower', 'decrease', 'scale back'],
    ['focus on', 'concentrate on', 'centre on', 'center on', 'revolve around', 'prioritise', 'prioritize'],
    ['aware of', 'conscious of', 'mindful of', 'cognisant of', 'cognizant of', 'informed about'],
    ['similar to', 'comparable to', 'analogous to', 'akin to', 'resemble', 'parallel'],
    ['identical to', 'identical with', 'virtually the same as', 'indistinguishable from', 'equivalent to'],
    ['different from', 'distinct from', 'separate from', 'differ from', 'vary from', 'diverge from', 'a far cry from'],
    ['linked to', 'linked with', 'related to', 'associated with', 'connected to', 'connected with', 'tied to', 'correlated with'],
    ['in terms of', 'with regard to', 'with respect to', 'in relation to', 'regarding', 'concerning', 'as for', 'as to', 'with reference to'],
    ['as a result', 'consequently', 'therefore', 'thus', 'hence', 'accordingly', 'in turn'],
    ['transform into', 'convert into', 'turn into', 'evolve into', 'reshape into'],
    ['increase', 'rise', 'grow', 'surge', 'climb', 'escalate', 'expand', 'soar', 'mount', 'multiply', 'boost', 'elevate'],
    ['decrease', 'decline', 'fall', 'drop', 'shrink', 'dwindle', 'contract', 'plummet', 'plunge', 'slump', 'dip', 'diminish'],
    ['maintain', 'preserve', 'sustain', 'uphold', 'retain', 'safeguard', 'conserve', 'protect'],
    ['replace', 'substitute', 'displace', 'supersede', 'take over', 'supplant'],
    ['encourage', 'motivate', 'stimulate', 'incentivise', 'incentivize', 'prompt', 'foster', 'promote', 'spur', 'inspire'],
    ['prevent', 'deter', 'discourage', 'prohibit', 'hinder', 'impede', 'obstruct', 'inhibit', 'restrain', 'stop', 'ban'],
    ['require', 'demand', 'necessitate', 'entail', 'call for', 'involve'],
    ['indicate', 'indicate that', 'demonstrate', 'reveal', 'illustrate', 'show', 'suggest', 'signify', 'highlight', 'point to'],
    ['significant', 'substantial', 'considerable', 'marked', 'notable', 'pronounced', 'major', 'profound', 'appreciable'],
    ['common', 'widespread', 'prevalent', 'ubiquitous', 'pervasive', 'rampant', 'commonplace', 'routine'],
    ['serious', 'severe', 'acute', 'grave', 'pressing', 'urgent', 'critical', 'drastic'],
    ['scarce', 'limited', 'finite', 'insufficient', 'inadequate', 'deficient', 'sparse', 'meagre', 'meager'],
    ['abundant', 'plentiful', 'ample', 'sufficient', 'adequate', 'copious'],
    ['affordable', 'economical', 'cost-effective', 'inexpensive', 'accessible', 'reasonable'],
    ['expensive', 'costly', 'prohibitive', 'pricey', 'exorbitant', 'unaffordable'],
    ['rapid', 'swift', 'brisk', 'accelerated', 'sharp', 'steep', 'dramatic', 'exponential'],
    ['gradual', 'steady', 'progressive', 'incremental', 'moderate', 'modest'],
    ['effective', 'efficient', 'viable', 'feasible', 'constructive', 'productive', 'potent', 'efficacious'],
    ['ineffective', 'futile', 'counterproductive', 'inefficient', 'unviable', 'inadequate'],
    ['temporary', 'transient', 'short-lived', 'provisional', 'interim', 'fleeting'],
    ['permanent', 'lasting', 'durable', 'enduring', 'long-lasting', 'perpetual', 'persistent', 'chronic'],
    ['equitable', 'fair', 'just', 'impartial', 'unbiased', 'objective'],
    ['disparity', 'gap', 'inequality', 'imbalance', 'divide', 'discrepancy', 'variation'],
    ['obstacle', 'barrier', 'hurdle', 'impediment', 'constraint', 'bottleneck', 'hindrance'],
    ['drawback', 'downside', 'pitfall', 'shortcoming', 'flaw', 'limitation', 'defect', 'disadvantage'],
    ['advantage', 'benefit', 'merit', 'strength', 'asset', 'upside', 'edge'],
    ['impact', 'effect', 'influence', 'consequence', 'repercussion', 'ramification', 'outcome', 'implication'],
    ['have an impact on', 'affect', 'influence', 'shape', 'impact'],
    ['approach', 'method', 'strategy', 'measure', 'initiative', 'policy', 'mechanism', 'means', 'solution'],
    ['support', 'support for', 'advocate', 'endorse', 'back', 'favour', 'favor', 'in favour of', 'in favor of', 'champion'],
    ['oppose', 'object to', 'an objection to', 'resist', 'reject', 'oppose to', 'be opposed to'],
    ['adapt to', 'adjust to', 'accommodate', 'acclimatise to', 'acclimatize to', 'conform to'],
    ['participate in', 'take part in', 'engage in', 'be involved in', 'join in'],
    ['contribute to', 'facilitate', 'bolster', 'strengthen', 'enhance', 'reinforce', 'foster', 'advance'],
    ['erode', 'undermine', 'weaken', 'diminish', 'compromise', 'impair', 'degrade', 'corrode'],
    ['exacerbate', 'worsen', 'aggravate', 'intensify', 'compound', 'amplify', 'deepen', 'fuel'],
    ['incorporate into', 'integrate into', 'embed in', 'build into', 'assimilate into', 'merge into'],
    ['consistent with', 'aligned with', 'compatible with', 'in line with', 'coherent with', 'in harmony with'],
    ['sensitive to', 'vulnerable to', 'susceptible to', 'exposed to', 'prone to', 'subject to'],
    ['at the expense of', 'at the cost of', 'to the detriment of'],
    ['in response to', 'in reaction to', 'triggered by', 'prompted by'],
    ['take advantage of', 'make use of', 'utilise', 'utilize', 'leverage', 'harness', 'capitalise on', 'capitalize on', 'exploit'],
    ['by far', 'easily', 'overwhelmingly', 'decisively', 'hands down'],
    ['no doubt', 'undoubtedly', 'unquestionably', 'undeniably', 'indisputably', 'without doubt'],
    ['by no means', 'far from', 'not at all', 'in no way', 'nowhere near'],
    ['may well', 'could well', 'might well', 'is likely to', 'probably'],
    ['in effect', 'essentially', 'virtually', 'effectively', 'in essence', 'in practice', 'practically'],
    ['shed light on', 'illuminate', 'clarify', 'elucidate', 'reveal', 'explain', 'uncover'],
    ['instrumental in', 'play a vital role in', 'play a key role in', 'pivotal in', 'decisive in'],
    ['with the exception of', 'apart from', 'except for', 'aside from', 'other than', 'excluding'],
    ['in the event of', 'in case of', 'should ... occur', 'if ... occurs'],
    ['resort to', 'turn to', 'fall back on', 'adopt'],
    ['cater for', 'cater to', 'meet the needs of', 'accommodate', 'serve', 'satisfy'],
    ['worthy of', 'deserve', 'merit', 'worth'],
    ['confine to', 'restrict to', 'limit to', 'narrow to', 'constrain to'],
    ['eligible for', 'qualify for', 'qualified for', 'entitled to'],
    ['equivalent to', 'correspond to', 'equal to', 'comparable to', 'tantamount to'],
    ['take down', 'dismantle', 'demolish', 'remove', 'tear down', 'pull down'],
    ['assist in', 'assist with', 'help with', 'aid in', 'facilitate', 'support'],
    ['accessible to', 'available to', 'open to', 'within reach of'],
    ['serve as', 'act as', 'function as', 'operate as', 'constitute'],
    ['compare to', 'compare with', 'contrast with', 'in comparison', 'by comparison'],
    ['distinguish from', 'differentiate from', 'tell apart from', 'separate from'],
    ['respond to', 'react to', 'address', 'reply to', 'counter'],
    ['equip with', 'provide with', 'supply with', 'arm with', 'furnish with'],
    ['convince of', 'persuade of', 'assure of'],
    ['an alternative to', 'a substitute for', 'a replacement for'],
    ['in particular', 'particularly', 'especially', 'specifically', 'notably'],
    ['on average', 'generally', 'typically', 'ordinarily', 'usually'],
    ['together with', 'along with', 'coupled with', 'combined with', 'as well as', 'alongside'],
    ['base on', 'ground in', 'found on', 'root in'],
    ['take measures', 'take measures to', 'adopt measures', 'take steps', 'take action', 'introduce measures'],
    ['commit a crime', 'offend', 'reoffend', 'break the law', 'commit an offence', 'commit an offense'],
    ['suffer from', 'experience', 'endure', 'be afflicted by', 'struggle with'],
    ['relevant to', 'pertinent to', 'applicable to', 'related to', 'germane to'],
    ['force to', 'compel to', 'oblige to', 'coerce into', 'pressure into'],
    ['enable to', 'allow to', 'empower to', 'permit to', 'make it possible to'],
    ['afford to', 'have the means to', 'be able to finance', 'bear the cost of'],
    ['in demand', 'sought after', 'in short supply', 'popular', 'needed'],
    ['compete with', 'compete against', 'rival', 'vie with', 'contend with'],
    ['avoid', 'evade', 'shun', 'eschew', 'steer clear of', 'sidestep', 'refrain from'],
    ['interact with', 'engage with', 'communicate with', 'connect with'],
    ['agree on', 'reach consensus on', 'concur on', 'settle on', 'agreement on'],
    ['divide into', 'split into', 'break down into', 'categorise into', 'categorize into', 'classify into'],
    ['be composed of', 'consist of', 'comprise', 'be made up of', 'encompass'],
    ['extract from', 'draw from', 'obtain from', 'derive from', 'mine from'],
    ['improve on', 'surpass', 'outperform', 'exceed', 'better', 'upgrade'],
    ['in that', 'because', 'since', 'given that', 'inasmuch as'],
    ['as a whole', 'collectively', 'altogether', 'in its entirety', 'overall'],
    ['no matter', 'regardless of', 'irrespective of'],
    ['judging by', 'judging from', 'based on', 'in light of', 'to judge by'],
    ['perspective', 'from a perspective', 'point of view', 'standpoint', 'viewpoint', 'angle']
  ];
