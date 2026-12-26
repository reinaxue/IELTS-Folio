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
      ['Band 8.0 (Q1)', "I'm definitely more of a morning person. My head feels clearer after coffee, so I knock out demanding tasks before noon. By evening my energy dips and I'd rather unwind.", '`knock out`、`energy dips`、`unwind` 地道自然。'],
      'a morning person:早起高效型的人|knock out demanding tasks:搞定烧脑任务|energy dips:精力下滑|unwind after a long day:忙碌后放松',
      ['自然缩略 `I\'m / I\'d rather`，在 `so / by evening` 处略停顿。'],
      [[0, [
        ['早起派 (A)', "I'm more of a *morning* person. / My mind feels *fresh* after breakfast, / so I can *focus* much better on hard tasks. / By night I usually feel *tired* / and just want to *relax*.", '我更偏早起型。早饭后脑子很清醒，处理难题更能集中精力；到了晚上通常比较累，只想放松一下。', 'morning|fresh|focus|tired|relax'],
        ['熬夜派 (B)', "I'm more of a *night* person. / It's really *quiet* late at night, / so I can *get* a lot done / without getting *distracted*. / In the morning, I'm still *sleepy*.", '我更偏夜猫子。深夜很安静，不容易分心，效率很高；早上我还很困。', 'night|quiet|get|distracted|sleepy']
      ]]]
    ],
    [
      'S-STARTER-P2', 1, 'Part 2 · Cue Card', 120, 'Describe a skill you learned that took a lot of patience',
      'Describe a practical skill you learned that took a lot of patience.',
      ['What the skill is and why you decided to learn it', 'How you learned it and what difficulties you faced', 'How long it took before you felt confident', 'And explain how learning this skill has benefited you'],
      ['Band 8.0 叙事范答', "If I had to pick one skill, it would be cooking proper meals from scratch. I picked it up two years ago when I first lived alone and got fed up with pricey takeaways. At first it was a steep learning curve—I kept misjudging the heat. Still, sticking with it taught me to slow down, and cooking now helps me recharge my batteries.", '`from scratch`、`steep learning curve`、`recharge my batteries` 兼顾流利与地道。'],
      'from scratch:从零开始|a steep learning curve:陡峭的学习曲线|stick with it:坚持下去|recharge my batteries:给自己充电',
      ['过去经历注意 `-ed` 尾音清晰（learned / picked / misjudged），重读 `steep / actually`。'],
      [[0, [
        ['做饭案例 (A)', "I'd like to talk about *cooking* real meals at home. / I started learning two years ago / when I began living *alone* and got tired of takeaways. / At first it was really *tricky* / because I often burned the food. / After a few months of *practice*, I became confident, / and now cooking helps me *relax* after work.", '我想说在家做饭。两年前独居吃腻外卖开始学，起初常炒糊挺难的；练了几个月变熟练，现在下班做饭能帮我放松。', 'cooking|alone|tricky|practice|relax'],
        ['乐器/运动案例 (B)', "A skill that took me real *patience* was learning to *swim*. / I signed up for lessons last summer / because I wanted a healthy way to *exercise*. / In the beginning I felt *nervous* about breathing in the water. / It took about two months to feel *comfortable*, / and now it's my favourite way to stay *fit*.", '最考验耐心的是学游泳。去年夏天想健康锻炼报了班，起初在水里换气很紧张；练了两个月才自如，现在是我最爱的健身方式。', 'patience|swim|exercise|nervous|comfortable|fit']
      ]]]
    ],
    [
      'S-STARTER-P3', 1, 'Part 3 · Patience & Tech', 55, 'Technology, Patience & Skill Mastery',
      ['Do you think modern technology has made people less patient than in the past?', 'What kinds of skills still require long-term practice today?', 'Should schools spend more time teaching practical life skills?'],
      ['先给分寸判断（By and large...）', '拆解因果：即时满足如何改变预期', '用 `That said` 补另一面体现辩证'],
      ['Band 8.0 (Q1)', "By and large, yes. We've grown so used to instant gratification—same-day delivery, short clips, immediate replies—that waiting feels frustrating. That said, tech is a double-edged sword: it erodes patience for minor delays yet gives self-motivated learners instant access to tutorials.", '`By and large` + 三连举例 + `That said / double-edged sword`。'],
      'instant gratification:即时满足|a double-edged sword:双刃剑|by and large:总体而言|strike a healthy balance:找到良性平衡',
      ['三项列举（same-day delivery ↗, short clips ↗, immediate replies ↘）用升升落语调。'],
      [[0, [
        ['赞同变急躁 (A)', "Overall, *yes*. / We're so used to *fast* delivery, short videos, and quick replies / that waiting even a few minutes feels *annoying*. / However, I still think technology is *helpful* / when people use it to learn new *skills*.", '总体来说是的。习惯了极速配送、短视频和秒回，等几分钟都觉得烦；但用它学新技能时依然很有帮助。', 'yes|fast|annoying|helpful|skills'],
        ['辩证不认同 (B)', "Not *necessarily*. / Technology does make daily life *faster*, / so people expect quick results for *simple* things. / Still, when it comes to *important* goals like learning a language, / most people know it still takes *time*.", '未必如此。科技确实让日常小事变快、让人期待即时结果，但面对学语言这类重要目标，大家仍明白需要时间积累。', 'necessarily|faster|simple|important|time']
      ]]]
    ],
    [
      'S-STARTER-P1B', 2, 'Part 1 · Hometown', 30, 'Hometown & Local Neighbourhood',
      ['What do you like most about the area where you live?', 'Has your hometown changed much over the past few years?', 'Is it easy to get around your city by public transport?'],
      ['用具体感官词（walkable / riverside path）替代 nice/good', '对比过去现在用 `used to` + 现在完成时', '轻松聊天语调，25–40s'],
      ['Band 8.0 (Q1)', "Honestly, the biggest draw is how walkable it is. A decent grocery store, a quiet riverside path, and a couple of cosy cafés are right on my doorstep, so I rarely sit in rush-hour traffic.", '`the biggest draw`、`walkable`、`right on my doorstep` 极有画面感。'],
      'right on my doorstep:就在家门口|the biggest draw:最大吸引力|get around easily:出行方便|change beyond recognition:变化翻天覆地',
      ['`walkable` 重音在首音节，`right on my doorstep` 连读 `right_on`。']
    ],
    [
      'S-STARTER-P2B', 2, 'Part 2 · Cue Card', 120, 'Describe a quiet or memorable place where you unwind',
      'Describe a quiet or memorable place in your city where you like to unwind.',
      ['Where this place is and how you first discovered it', 'What it looks like and what atmosphere it has', 'What you usually do when you go there', 'And explain why this place means so much to you'],
      ['Band 8.0 场景范答', "A spot that comes to mind is a tiny botanical garden tucked away off the beaten track near the old university district. I stumbled across it one rainy Sunday while escaping the hustle and bustle downtown. Whenever work gets hectic, I grab a book, wander its shaded paths, and lose track of time—it's a breath of fresh air.", '`tucked away`、`off the beaten track`、`hustle and bustle`、`breath of fresh air`。'],
      'off the beaten track:小众清静的|the hustle and bustle:城市喧嚣忙碌|lose track of time:沉浸忘时|a breath of fresh air:耳目一新',
      ['`tucked away` 连读 `tuck-taway`，重读对比词 `hectic` 与 `shaded`。']
    ],
    [
      'S-STARTER-P3B', 2, 'Part 3 · Urban Living', 55, 'Urban Development & Public Spaces',
      ['Why do so many people prefer living in big cities despite the high cost?', 'How important are public parks for people\'s mental well-being?', 'Should cities prioritize historic buildings or modern housing?'],
      ['分类展开（young graduates vs. families）', '用 `come at the expense of` 表达代价', '用 `tricky trade-off` 替代模板套话'],
      ['Band 8.0 (Q3)', "There's a tricky trade-off here. Fast-growing cities need affordable housing, yet tearing down historic areas comes at the expense of local identity. Personally, adaptive reuse—keeping the historic exterior while modernising the inside—is the smartest compromise.", '`tricky trade-off`、`comes at the expense of`、`adaptive reuse` 无模板味。'],
      'a tricky trade-off:棘手的权衡取舍|come at the expense of:以牺牲……为代价|a sense of belonging:归属感|urban sprawl:城市无序扩张',
      ['`trade-off` 重音在前，`at the expense of` 弱读虚词。']
    ],
    [
      'S-STARTER-P1C', 3, 'Part 1 · Apps & Tech', 30, 'Apps, Smartphones & Daily Tech',
      ['Which app on your phone do you use most often?', 'Do you think you spend too much time looking at screens?', 'Have you ever tried taking a break from social media?'],
      ['说具体 App 类型与真实场景', '用自嘲细节（mindlessly scrolling）提自然度', '控制在 25–40s'],
      ['Band 8.0 (Q2)', "To be completely honest, probably yes. Since work already keeps me glued to a laptop all day, I put my phone on silent after nine; otherwise I end up mindlessly scrolling until midnight.", '`glued to a laptop`、`put my phone on silent`、`mindlessly scrolling`。'],
      'glued to a screen:眼睛黏在屏幕上|mindlessly scrolling:漫无目的地刷手机|a digital detox:数字排毒|make a world of difference:带来天壤之别',
      ['`To be completely honest` 稍快作引子，主句重读 `glued` 和 `mindlessly`。']
    ],
    [
      'S-STARTER-P2C', 3, 'Part 2 · Cue Card', 120, 'Describe a useful app or piece of tech you rely on',
      'Describe a useful tool, app, or piece of technology you rely on regularly.',
      ['What the tool or app is and how you started using it', 'What main features it has and how you use it day to day', 'Whether it has any drawbacks or limitations', 'And explain why you would find it hard to live without it'],
      ['Band 8.0 体验范答', "One tool I genuinely rely on is a spaced-repetition flashcard app I picked up last year for English study. Before that, I scribbled new phrases in notebooks and promptly forgot them. It's a real game-changer because ten minutes on the subway actually pays off, even though skipping two days leaves a daunting backlog.", '`game-changer`、`pays off`、`daunting backlog` 故事线与精度兼备。'],
      'a real game-changer:彻底改变局面的利器|pay off in the long run:长期来看终有回报|a daunting backlog:令人望而生畏的积压|on the go:在路上、随时随地',
      ['长句按意群停顿，`game-changer` 与 `backlog` 首音节清晰重读。']
    ],
    [
      'S-STARTER-P3C', 3, 'Part 3 · Digital Society', 55, 'AI, Learning & Future Skills',
      ['How is artificial intelligence changing the way people learn new skills?', 'Do you worry that people are becoming overly dependent on digital tools?', 'What human skills will remain irreplaceable in the future?'],
      ['对比切入（sparring partner vs. crutch）', '区分提效与放弃独立思考', '45–65s 收束有力'],
      ['Band 8.0 (Q2)', "There's a real risk if we treat smart tools as a crutch rather than a sparring partner. When an app writes everything automatically, our own mental muscles quietly weaken. On the flip side, using it to spot blind spots helps learners progress far faster.", '`crutch` vs `sparring partner`、`spot blind spots`、`On the flip side`。'],
      'use it as a crutch:当成拐杖过度依赖|spot blind spots:发现思维盲区|on the flip side:反过来看|think on your feet:临场快速反应',
      ['对比结构 `crutch` vs `sparring partner` 用对比重音突出核心观点。']
    ]
  ].map(([id, mockSet, part, timeLimitSec, title, qOrCue, cuePoints, ver, idiomsStr, pronunciationTips, shRaw]) => ({
    id, mockSet, part, timeLimitSec, title,
    prompt: Array.isArray(qOrCue) ? qOrCue.map((q, i) => `${i + 1}) ${q}`).join(' ') : qOrCue,
    ...(Array.isArray(qOrCue) ? { questions: qOrCue } : { cueCardTitle: qOrCue }),
    cuePoints,
    versions: [{ tag: ver[0], text: ver[1], note: ver[2] }],
    idioms: idiomsStr.split('|').map(s => { const [phrase, meaning] = s.split(':'); return { phrase, meaning }; }),
    pronunciationTips,
    ...(shRaw ? { shadowScripts: shRaw.map(([qIdx, stList]) => ({ qIdx, stances: stList.map(([label, marked, cn, cl]) => ({ label, band: '7.0–7.5', marked, text: deriveShadowText(marked), cn, cloze: cl.split('|') })) })) } : {})
  }));

  const SPEAKING_STARTER_CHUNKS = SPEAKING_STARTER_CARDS.flatMap(c => (c.idioms || []).map(x => ({ w: x.phrase, m: x.meaning }))).slice(0, 12);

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
