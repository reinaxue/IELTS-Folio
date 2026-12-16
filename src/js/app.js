(function() {
  const storeEl = document.getElementById('ielts-data-store');
  let baseData = JSON.parse(storeEl.textContent);
  if (!Array.isArray(baseData.notes)) baseData.notes = [];
  if (!Array.isArray(baseData.knowledge)) baseData.knowledge = [];
  if (!Array.isArray(baseData.packs)) baseData.packs = [];

  const profileKey = (baseData.meta && baseData.meta.profile) ? baseData.meta.profile : 'default';
  const STORAGE_KEY = 'ielts_folio_state_v1_' + profileKey;
  const THEME_KEY = 'ielts_folio_theme_v1';
  const STYLE_KEY = 'ielts_folio_style_v1';

  const MODULE_ORDER = ['writing', 'speaking', 'listening', 'reading'];
  const MODULE_PREFIX = { writing: 'W', speaking: 'S', listening: 'L', reading: 'R' };
  const TIER_META = {
    T1: { label: '冲 7.0 必稳', short: 'T1 必稳', dot: '🟢' },
    T2: { label: '冲 7.5 核心', short: 'T2 核心', dot: '🔵' },
    T3: { label: '冲 8.0+ 高阶', short: 'T3 高阶', dot: '🟡' },
    T4: { label: '阅读拓展', short: 'T4 拓展', dot: '⚪' }
  };

  // Curated 60 High-Frequency IELTS Listening Spelling Traps (Built-in Offline Starter Pack)
  const LISTENING_STARTER_60 = [
    { w: 'accommodation', m: '住宿；膳宿', tip: 'ac-com-mo-da-tion：牢记双 c 双 m，Part 1 租房必考' },
    { w: 'questionnaire', m: '调查问卷', tip: 'ques-tion-naire：双 n + 法语后缀 -aire' },
    { w: 'environment', m: '环境', tip: 'en-vi-ron-ment：英音弱读易漏中间的 n' },
    { w: 'government', m: '政府', tip: 'go-vern-ment：连读常吞掉中间的 n' },
    { w: 'exhibition', m: '展览会', tip: 'ex-hi-bi-tion：h 不发音但必须拼写' },
    { w: 'restaurant', m: '餐厅', tip: 'res-tau-rant：中间为 au，不是 ao' },
    { w: 'maintenance', m: '维护；保养', tip: 'main-ten-ance：中间是 ten，不是动词 maintain 的 tain' },
    { w: 'committee', m: '委员会', tip: 'com-mit-tee：双 m、双 t、双 e 三组双写' },
    { w: 'colleague', m: '同事', tip: 'col-league：双 l + -eague 结尾' },
    { w: 'laboratory', m: '实验室', tip: 'la-bo-ra-to-ry：英音常吞倒数第二个 o' },
    { w: 'schedule', m: '日程表；计划', tip: 'sche-dule：英音读 /ˈʃedjuːl/，sch- 开头' },
    { w: 'necessary', m: '必要的', tip: 'ne-ces-sa-ry：一 c 双 s（一件衬衫两只袖）' },
    { w: 'definitely', m: '明确地；肯定地', tip: 'de-fi-nite-ly：词根 finite，不是 -nately' },
    { w: 'separate', m: '分开的；分离', tip: 'se-pa-rate：中间是 par，切忌误拼 seperate' },
    { w: 'calendar', m: '日历', tip: 'ca-len-dar：结尾是 -dar，不是 -der' },
    { w: 'brochure', m: '宣传手册', tip: 'bro-chure：法语词尾 -chure，读 /ʃə/' },
    { w: 'itinerary', m: '旅行行程单', tip: 'i-ti-ne-ra-ry：注意 i-ti-ne-ra-ry 五音节' },
    { w: 'receipt', m: '收据；发票', tip: 're-ceipt：p 不发音，且先 e 后 i' },
    { w: 'mortgage', m: '按揭贷款', tip: 'mort-gage：第一个 t 不发音' },
    { w: 'insurance', m: '保险', tip: 'in-su-rance：-ance 结尾，Part 1 租车/租房高频' },
    { w: 'guarantee', m: '保修；保证', tip: 'gua-ran-tee：gua- 开头 + 结尾双 e' },
    { w: 'archaeology', m: '考古学', tip: 'ar-chae-o-lo-gy：英式保留 ae（也兼容 archeology）' },
    { w: 'architecture', m: '建筑学；建筑风格', tip: 'ar-chi-tec-ture：ch 读 /k/' },
    { w: 'psychology', m: '心理学', tip: 'psy-cho-lo-gy：开头 p 不发音' },
    { w: 'vegetarian', m: '素食者；素食的', tip: 've-ge-ta-ri-an：结尾 -tarian' },
    { w: 'nutrition', m: '营养', tip: 'nu-tri-tion：单 t + -tion，Part 4 健康讲座高频' },
    { w: 'symptom', m: '症状', tip: 'symp-tom：y + mp，易漏写中间的 p' },
    { w: 'allergy', m: '过敏症', tip: 'al-ler-gy：双 l + -gy' },
    { w: 'pharmacy', m: '药房；药店', tip: 'phar-ma-cy：ph- 开头，-cy 结尾' },
    { w: 'pedestrian', m: '行人', tip: 'pe-des-tri-an：Part 2 地图题高频词' },
    { w: 'bicycle', m: '自行车', tip: 'bi-cy-cle：注意中间是 y，结尾 -cle' },
    { w: 'commuter', m: '通勤者', tip: 'com-mu-ter：双 m + -er' },
    { w: 'passenger', m: '乘客', tip: 'pas-sen-ger：双 s + -en-ger' },
    { w: 'luggage', m: '行李（不可数）', tip: 'lug-gage：双 g，注意不可加复数 -s' },
    { w: 'departure', m: '出发；启程', tip: 'de-par-ture：中间 par + -ture' },
    { w: 'curriculum', m: '全部课程体系', tip: 'cur-ri-cu-lum：双 r + -culum' },
    { w: 'dissertation', m: '学位论文', tip: 'dis-ser-ta-tion：双 s，Part 3 学术讨论高频' },
    { w: 'scholarship', m: '奖学金', tip: 'scho-lar-ship：scho- 开头 + -lar-' },
    { w: 'certificate', m: '证书；证明', tip: 'cer-ti-fi-cate：-ti-fi-cate' },
    { w: 'appointment', m: '预约；约会', tip: 'ap-point-ment：双 p + point + ment' },
    { w: 'application', m: '申请；应用', tip: 'ap-pli-ca-tion：双 p' },
    { w: 'registration', m: '注册；登记', tip: 're-gis-tra-tion：re-gis-tra-tion' },
    { w: 'cancellation', m: '取消', tip: 'can-cel-la-tion：英式双 l（也兼容单 l）' },
    { w: 'cafeteria', m: '自助餐厅', tip: 'ca-fe-te-ri-a：-te-ri-a 结尾' },
    { w: 'dormitory', m: '学生宿舍', tip: 'dor-mi-to-ry：结尾 -tory' },
    { w: 'auditorium', m: '礼堂；观众席', tip: 'au-di-to-ri-um：au- 开头 + -orium' },
    { w: 'rehearsal', m: '排练；彩排', tip: 're-hear-sal：中间是 hear，不可漏 a' },
    { w: 'orchestra', m: '管弦乐队', tip: 'or-ches-tra：ch 读 /k/' },
    { w: 'sculpture', m: '雕塑；雕像', tip: 'sculp-ture：易漏写 p' },
    { w: 'microscope', m: '显微镜', tip: 'mi-cro-scope：micro + scope' },
    { w: 'telescope', m: '望远镜', tip: 'te-le-scope：tele + scope' },
    { w: 'satellite', m: '卫星', tip: 'sa-tel-lite：单 t 双 l，易错写成双 t' },
    { w: 'fertiliser', m: '化肥；肥料', tip: 'fer-ti-li-ser：英式 -ser（兼容美式 fertilizer）' },
    { w: 'pesticide', m: '杀虫剂；农药', tip: 'pes-ti-cide：pest + i + cide' },
    { w: 'irrigation', m: '灌溉', tip: 'ir-ri-ga-tion：双 r，Part 4 农业史高频' },
    { w: 'glacier', m: '冰川', tip: 'gla-cier：结尾 -cier，不是 -sher' },
    { w: 'volcano', m: '火山', tip: 'vol-ca-no：单 l，复数 volcanoes / volcanos' },
    { w: 'erosion', m: '侵蚀；水土流失', tip: 'e-ro-sion：单 r + -sion' },
    { w: 'aluminium', m: '铝', tip: 'a-lu-mi-ni-um：英式含第二个 i（兼容美式 aluminum）' },
    { w: 'electricity', m: '电力；电', tip: 'e-lec-tri-ci-ty：-tri-ci-ty 音节清晰' }
  ];

  // Accepted UK/US IELTS spelling pairs for Listening checker
  const UK_US_EQUIV = {
    fertiliser: 'fertilizer', fertilizer: 'fertiliser',
    aluminium: 'aluminum', aluminum: 'aluminium',
    archaeology: 'archeology', archeology: 'archaeology',
    cancellation: 'cancelation', cancelation: 'cancellation',
    organisation: 'organization', organization: 'organisation',
    programme: 'program', program: 'programme',
    centre: 'center', center: 'centre',
    behaviour: 'behavior', behavior: 'behaviour',
    colour: 'color', color: 'colour',
    labour: 'labor', labor: 'labour',
    theatre: 'theater', theater: 'theatre',
    catalogue: 'catalog', catalog: 'catalogue'
  };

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

  // Fallback Writing Translation Prompts (used when user has 0 Writing notes)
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

  // Built-in Starter Speaking Cue Cards (Part 1 / Part 2 / Part 3)
  const SPEAKING_STARTER_CARDS = [
    {
      id: 'S-STARTER-P1',
      part: '内置起步卡 · Part 1 日常高频',
      title: 'Work, Study & Daily Routine（日常与时间管理）',
      prompt: '1) Do you prefer studying or working in the morning or at night?  2) What part of your daily routine do you enjoy most?  3) Would you like to change anything about your schedule?',
      cuePoints: [
        '先直接亮明倾向（I am definitely more of a morning person / night owl...）',
        '补 1 个具体生活细节（画面感 > 抽象道理）',
        '用 1 个自然口语词块收尾，控制在 35–45 秒'
      ],
      versions: [
        {
          tag: 'Band 8.0 自然范答（Q1 示例）',
          text: "I'm definitely more of a morning person. My mind feels much sharper right after a quick coffee, so I try to knock out my most demanding tasks before noon. By late evening, my energy usually dips and I'd rather just unwind.",
          note: '`knock out`（搞定）、`demanding tasks`、`energy dips`、`unwind` 均为极自然的高分口语词块。'
        }
      ],
      idioms: [
        { phrase: 'a morning person', meaning: '早起高效型的人' },
        { phrase: 'knock out demanding tasks', meaning: '搞定最耗脑力的任务' },
        { phrase: 'unwind after a long day', meaning: '在忙碌一天后放松下来' }
      ],
      pronunciationTips: ['使用自然缩略 `I\'m / I\'d rather`，在转折词 `so / by late evening` 处略作停顿。']
    },
    {
      id: 'S-STARTER-P2',
      part: '内置起步卡 · Part 2 个人独白',
      title: 'Describe a skill you learned that took a lot of patience',
      prompt: 'Describe a practical skill you learned that required a great deal of patience.',
      cuePoints: [
        'What the skill is and why you decided to learn it',
        'How you went about learning it and what difficulties you faced',
        'How long it took before you felt confident',
        'And explain how learning this skill has benefited you'
      ],
      versions: [
        {
          tag: 'Band 8.0 自然叙事范答',
          text: "If I had to pick one skill, it would be cooking decent home-made meals from scratch. I picked it up a couple of years ago when I first lived on my own and got tired of pricey takeaways. At first it was a real steep learning curve—I constantly misjudged the heat and ended up with soggy vegetables. That said, sticking with it taught me to slow down, and now prepping dinner actually helps me recharge my batteries after a hectic day.",
          note: '`from scratch`、`picked it up`、`steep learning curve`、`recharge my batteries` 完美兼顾流利度与地道表达。'
        }
      ],
      idioms: [
        { phrase: 'from scratch', meaning: '从零开始' },
        { phrase: 'a steep learning curve', meaning: '陡峭的学习曲线（上手不易）' },
        { phrase: 'recharge my batteries', meaning: '恢复精力、给自己充电' }
      ],
      pronunciationTips: ['叙事过去经历时注意动词过去式尾音清晰，重读情感关键词 `constantly / actually`。']
    },
    {
      id: 'S-STARTER-P3',
      part: '内置起步卡 · Part 3 抽象思辨',
      title: 'Technology, Patience & Modern Pace of Life',
      prompt: '1) Do you think modern technology has made people less patient than in the past?  2) What kinds of skills still require long-term practice today?',
      cuePoints: [
        '先给有分寸的立场判断（By and large / To a large extent...）',
        '拆解因果：即时满足（instant gratification）如何改变预期',
        '用 `That said / On the flip side` 补充另一面，体现 Band 8.0 辩证思维'
      ],
      versions: [
        {
          tag: 'Band 8.0 辩证范答',
          text: "By and large, I'd say yes. We've grown so used to instant gratification—same-day delivery, short-form videos, immediate replies—that waiting for anything feels frustrating. That said, technology is a bit of a double-edged sword: while it erodes patience for minor delays, it also gives self-motivated learners unprecedented access to tutorials and feedback, which can make mastering complex skills much more achievable.",
          note: '开篇 `By and large`，中间举例具象化，再用 `That said` + `double-edged sword` 转折升华。'
        }
      ],
      idioms: [
        { phrase: 'instant gratification', meaning: '即时满足' },
        { phrase: 'a double-edged sword', meaning: '双刃剑' },
        { phrase: 'strike a healthy balance', meaning: '找到良性平衡点' }
      ],
      pronunciationTips: ['列举三项（same-day delivery ↗, short-form videos ↗, immediate replies ↘）时运用升升落语调。']
    }
  ];

  const SPEAKING_STARTER_CHUNKS = [
    { w: 'off the beaten track', m: '人迹罕至的、小众清静的' },
    { w: 'a breath of fresh air', m: '令人耳目一新的事物' },
    { w: 'lose track of time', m: '沉浸其中忘记时间' },
    { w: 'recharge my batteries', m: '放松恢复精力' },
    { w: 'a double-edged sword', m: '双刃剑（利弊并存）' },
    { w: 'come at the expense of', m: '以牺牲……为代价' },
    { w: 'strike a healthy balance', m: '找到良性平衡点' },
    { w: 'a steep learning curve', m: '陡峭的学习曲线' },
    { w: 'on the flip side', m: '另一方面；反过来看' },
    { w: 'by and large', m: '总体而言；大体上' },
    { w: 'make a world of difference', m: '产生天壤之别的影响' },
    { w: 'from scratch', m: '从零开始；白手起家' }
  ];

  // Date & SRS Utilities
  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysIso(isoStr, days) {
    const parts = String(isoStr || getTodayIso()).split('-').map(Number);
    const utc = Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1) + days * 86400000;
    const d = new Date(utc);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function srsKey(mod, word) {
    return `w:${mod}:${String(word || '').trim().toLowerCase()}`;
  }

  // Persistent State
  let localState = {
    addedNotes: [],
    editedNotes: {},
    deletedNoteIds: [],
    addedKnowledge: [],
    customWords: [],
    masteredIds: null,
    srs: null,
    todayStats: null,
    dirty: false
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        localState = {
          addedNotes: Array.isArray(parsed.addedNotes) ? parsed.addedNotes : [],
          editedNotes: (parsed.editedNotes && typeof parsed.editedNotes === 'object') ? parsed.editedNotes : {},
          deletedNoteIds: Array.isArray(parsed.deletedNoteIds) ? parsed.deletedNoteIds : [],
          addedKnowledge: Array.isArray(parsed.addedKnowledge) ? parsed.addedKnowledge : [],
          customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
          masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds : null,
          srs: (parsed.srs && typeof parsed.srs === 'object') ? parsed.srs : null,
          todayStats: (parsed.todayStats && typeof parsed.todayStats === 'object') ? parsed.todayStats : null,
          dirty: Boolean(parsed.dirty)
        };
      }
    }
  } catch (e) {}

  function saveLocalState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(localState)); } catch (e) {}
  }

  function updateDirtyBadge() {
    const badge = document.getElementById('dirty-badge');
    const btn = document.getElementById('btn-export-html');
    if (badge) badge.style.display = localState.dirty ? 'inline-flex' : 'none';
    if (btn) btn.classList.toggle('has-dirty', Boolean(localState.dirty));
  }

  function markDirty() {
    localState.dirty = true;
    saveLocalState();
    updateDirtyBadge();
  }

  function getTodayStatsObj() {
    const today = getTodayIso();
    const baseStats = (baseData.meta && baseData.meta.todayStats) ? baseData.meta.todayStats : null;
    const src = localState.todayStats || baseStats;
    const goal = (src && Number(src.goal) > 0) ? Number(src.goal) : 25;
    if (src && src.date === today) {
      return { date: today, done: Number(src.done) || 0, correct: Number(src.correct) || 0, goal };
    }
    return { date: today, done: 0, correct: 0, goal };
  }

  function recordTodayActivity(isCorrect) {
    const st = getTodayStatsObj();
    st.done += 1;
    if (isCorrect) st.correct += 1;
    localState.todayStats = st;
    markDirty();
  }

  function setDailyGoal(goal) {
    const st = getTodayStatsObj();
    st.goal = goal;
    localState.todayStats = st;
    markDirty();
    renderAll();
  }

  function getMergedData() {
    const deletedSet = new Set(localState.deletedNoteIds || []);
    const editedMap = localState.editedNotes || {};
    const mergedNotes = [];
    const noteIds = new Set();

    (baseData.notes || []).forEach(n => {
      if (deletedSet.has(n.id)) return;
      const finalNote = editedMap[n.id] ? editedMap[n.id] : n;
      mergedNotes.push(finalNote);
      noteIds.add(finalNote.id);
    });
    (localState.addedNotes || []).forEach(n => {
      if (deletedSet.has(n.id)) return;
      const finalNote = editedMap[n.id] ? editedMap[n.id] : n;
      if (!noteIds.has(finalNote.id)) {
        mergedNotes.push(finalNote);
        noteIds.add(finalNote.id);
      }
    });

    const mergedKb = [...(baseData.knowledge || [])];
    const kbMap = new Map(mergedKb.map((k, idx) => [k.id, idx]));
    (localState.addedKnowledge || []).forEach(k => {
      if (kbMap.has(k.id)) mergedKb[kbMap.get(k.id)] = k;
      else {
        mergedKb.push(k);
        kbMap.set(k.id, mergedKb.length - 1);
      }
    });

    const mergedPacks = (baseData.packs || []).map(p => ({
      ...p,
      items: Array.isArray(p.items) ? p.items.map(it => ({ ...it })) : []
    }));

    // Merge localState.customWords into PK-{PREFIX}-CUSTOM packs
    const customByMod = {};
    (localState.customWords || []).forEach(cw => {
      if (!cw || !cw.mod || !cw.w) return;
      if (!customByMod[cw.mod]) customByMod[cw.mod] = [];
      customByMod[cw.mod].push(cw);
    });
    Object.keys(customByMod).forEach(mod => {
      const prefix = MODULE_PREFIX[mod] || 'W';
      const customId = `PK-${prefix}-CUSTOM`;
      let pack = mergedPacks.find(p => p.id === customId);
      if (!pack) {
        pack = {
          id: customId,
          module: mod,
          tier: 'T1',
          tierLabel: '个人极速录词',
          part: '⚡ 自定义词袋',
          title: '个人极速录词库（自定义）',
          subtitle: '通过侧边栏「⚡ 极速录词」快速收录的生词与高分搭配',
          items: []
        };
        mergedPacks.unshift(pack);
      }
      customByMod[mod].forEach(cw => {
        const item = {
          w: cw.w,
          m: cw.m,
          k: cw.k || (cw.w.includes(' ') ? 'phrase' : 'word'),
          t: cw.tier || 'T1',
          src: '极速录词',
          tip: cw.tip || ''
        };
        const key = String(cw.w).trim().toLowerCase();
        const existingIdx = pack.items.findIndex(it => String(it.w).trim().toLowerCase() === key);
        if (existingIdx >= 0) pack.items[existingIdx] = item;
        else pack.items.unshift(item);
      });
    });

    const masteredSet = new Set(
      localState.masteredIds !== null ? localState.masteredIds : ((baseData.meta && baseData.meta.masteredIds) || [])
    );
    const srs = localState.srs !== null
      ? localState.srs
      : ((baseData.meta && baseData.meta.srs && typeof baseData.meta.srs === 'object') ? baseData.meta.srs : {});
    const todayStats = getTodayStatsObj();

    return {
      meta: {
        ...(baseData.meta || {}),
        masteredIds: Array.from(masteredSet),
        srs,
        todayStats
      },
      modules: baseData.modules,
      notes: mergedNotes,
      knowledge: mergedKb,
      packs: mergedPacks,
      masteredSet,
      srs,
      todayStats
    };
  }

  function setSrsRating(mod, word, meaning, level, trackProgress, explicitCorrect) {
    const merged = getMergedData();
    if (localState.srs === null) localState.srs = { ...merged.srs };
    const key = srsKey(mod, word);
    const prev = localState.srs[key] || {};
    const today = getTodayIso();
    const interval = level === 3 ? 7 : (level === 2 ? 2 : 0);
    localState.srs[key] = {
      level,
      due: addDaysIso(today, interval),
      streak: level === 3 ? (prev.streak || 0) + 1 : 0,
      wrong: level === 1 ? (prev.wrong || 0) + 1 : (prev.wrong || 0),
      mod,
      w: word,
      m: meaning || prev.m || '',
      updated: today
    };
    if (trackProgress) {
      const isOk = explicitCorrect !== undefined && explicitCorrect !== null ? Boolean(explicitCorrect) : level >= 2;
      recordTodayActivity(isOk);
    } else {
      markDirty();
    }
  }

  function getDueSrsList(data, modFilter) {
    const today = getTodayIso();
    const list = [];
    Object.keys(data.srs || {}).forEach(key => {
      const entry = data.srs[key];
      if (!entry || !entry.w) return;
      if (modFilter && entry.mod !== modFilter) return;
      if (entry.level === 1 || !entry.due || entry.due <= today) {
        list.push(entry);
      }
    });
    list.sort((a, b) => {
      if ((a.level || 1) !== (b.level || 1)) return (a.level || 1) - (b.level || 1);
      if ((b.wrong || 0) !== (a.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
      return String(a.due || '').localeCompare(String(b.due || ''));
    });
    return list;
  }

  // UI Navigation & View State
  const urlParams = new URLSearchParams(window.location.search);
  const validTabs = ['focus', 'writing', 'speaking', 'listening', 'reading'];
  const paramTab = (urlParams.get('tab') || '').toLowerCase();
  let currentModule = validTabs.includes(paramTab) ? paramTab : 'writing';
  const paramView = (urlParams.get('view') || '').toLowerCase();
  let currentView = ['all', 'notes', 'kb', 'packs', 'train'].includes(paramView) ? paramView : 'all';
  let quizMode = false;
  let expandAllReviews = false;
  let compactMode = false;
  let revealedInQuiz = new Set();
  let expandedCompactIds = new Set();

  // Per-module Pack Explorer UI state (Performance-safe: renders only 1 active Part at a time!)
  const PART_PAGE_SIZE = 24;
  const packUiState = {
    writing: { tier: 'all', partId: null, partPage: 0, query: '', hideMeaning: false },
    speaking: { tier: 'all', partId: null, partPage: 0, query: '', hideMeaning: false },
    listening: { tier: 'all', partId: null, partPage: 0, query: '', hideMeaning: false },
    reading: { tier: 'all', partId: null, partPage: 0, query: '', hideMeaning: false }
  };

  // Offline Web Speech TTS
  const supportsTTS = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  function speakEnglish(text, rate) {
    if (!supportsTTS || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text).trim());
      u.lang = 'en-GB';
      u.rate = rate || 1.0;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const preferred = voices.find(v => /en[-_]GB/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang));
      if (preferred) u.voice = preferred;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  // 4-Module Targeted Trainer State
  const supportsMic = typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
  const trainerState = {
    listening: {
      source: 'starter60', // 'starter60' | 'radar' | 'pack' | 'due'
      starterBatch: '0-20', // '0-20' | '20-40' | '40-60' | 'rand20'
      packId: null,
      speed: 1.0,
      showHintCn: true,
      queue: [],
      checked: false,
      lastInput: '',
      lastOk: false,
      lastVariantNote: '',
      sessionRight: 0,
      sessionTotal: 0,
      localAudioUrl: null,
      localAudioName: ''
    },
    reading: {
      mode: 'vocab', // 'vocab' | 'match' | 'blind'
      subMode: 'mcq', // 'mcq' | 'flash'
      source: 'pack', // 'pack' | 'kb' | 'due'
      packId: null,
      items: [],
      idx: 0,
      mcqOptions: [],
      mcqPicked: null,
      flipped: false,
      matchPool: [],
      matchRound: [],
      matchRightOrder: [],
      selLeft: null,
      selRight: null,
      matchedIds: new Set(),
      mismatchPair: null,
      matchErrors: 0,
      blindIdx: 0,
      blindRevealed: false
    },
    writing: {
      mode: 'collocation', // 'collocation' | 'translation'
      source: 'pack', // 'pack' | 'notes' | 'due'
      packId: null,
      items: [],
      idx: 0,
      checked: false,
      lastInput: '',
      lastOk: false,
      showHint: false,
      transIdx: 0,
      transDraft: '',
      transRevealed: false,
      transShowHint: false
    },
    speaking: {
      cardIdx: 0,
      includeStarters: false,
      packId: null,
      activePhrases: [],
      usedPhrases: new Set(),
      showPhraseCn: true,
      timerPreset: 120,
      timerLeft: 120,
      timerRunning: false,
      timerHandle: null,
      isRecording: false,
      recSeconds: 0,
      recTimerHandle: null,
      mediaRecorder: null,
      mediaStream: null,
      recChunks: [],
      recAudioUrl: null,
      recError: ''
    }
  };

  function cleanupSpeakingResources() {
    const sp = trainerState.speaking;
    if (sp.timerHandle) {
      clearInterval(sp.timerHandle);
      sp.timerHandle = null;
      sp.timerRunning = false;
    }
    if (sp.recTimerHandle) {
      clearInterval(sp.recTimerHandle);
      sp.recTimerHandle = null;
    }
    if (sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') {
      try { sp.mediaRecorder.stop(); } catch (e) {}
    }
    if (sp.mediaStream) {
      try { sp.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      sp.mediaStream = null;
    }
    sp.isRecording = false;
  }

  // Utilities
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRich(str) {
    let s = escapeHtml(str);
    s = s.replace(/==([^=]+)==/g, '<span class="good-chip">$1</span>');
    s = s.replace(/~~([^~]+)~~/g, '<span class="bad-muted">$1</span>');
    s = s.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return s;
  }

  function stripRich(str) {
    return String(str || '')
      .replace(/==([^=]+)==/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // Char-by-Char LCS Diff for Spelling Accuracy (Green = right, Red = wrong/extra, Amber = missing)
  function buildCharDiffHtml(gotRaw, expectedRaw) {
    const a = String(gotRaw || '').trim().toLowerCase();
    const b = String(expectedRaw || '').trim().toLowerCase();
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    const ops = [];
    let i = m, j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
        ops.push({ type: 'ok', ch: b[j - 1] });
        i--; j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        ops.push({ type: 'miss', ch: b[j - 1] });
        j--;
      } else {
        ops.push({ type: 'err', ch: a[i - 1] });
        i--;
      }
    }
    ops.reverse();
    return ops.map(op => {
      const ch = escapeHtml(op.ch === ' ' ? '␣' : op.ch);
      if (op.type === 'ok') return `<span class="diff-ok">${ch}</span>`;
      if (op.type === 'err') return `<span class="diff-err" title="多余或拼错">${ch}</span>`;
      return `<span class="diff-miss" title="漏写字母">${ch}</span>`;
    }).join('');
  }

  function buildWordDiffHtml(gotRaw, expectedRaw) {
    const gWords = String(gotRaw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const eWords = String(expectedRaw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const maxLen = Math.max(gWords.length, eWords.length);
    const parts = [];
    for (let i = 0; i < maxLen; i++) {
      const gw = gWords[i];
      const ew = eWords[i];
      if (gw === ew) {
        parts.push(`<span class="diff-ok">${escapeHtml(ew)}</span>`);
      } else if (gw && ew) {
        parts.push(`<span title="期望：${escapeHtml(ew)}">${buildCharDiffHtml(gw, ew)}</span>`);
      } else if (ew) {
        parts.push(`<span class="diff-miss" title="漏词">${escapeHtml(ew)}</span>`);
      } else {
        parts.push(`<span class="diff-err" title="多余词">${escapeHtml(gw)}</span>`);
      }
    }
    return parts.join(' ');
  }

  function checkSpellingMatch(gotRaw, expectedRaw) {
    const g = String(gotRaw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const e = String(expectedRaw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (g === e) return { ok: true, variantNote: '' };
    if (UK_US_EQUIV[e] && g === UK_US_EQUIV[e]) {
      return { ok: true, variantNote: `美式/变体拼写同样判对（雅思听力英式标准：${expectedRaw}）` };
    }
    return { ok: false, variantNote: '' };
  }

  function makeClozeHint(phrase) {
    return String(phrase || '').trim().split(/\s+/).map(tok => {
      if (tok.length <= 2) return tok[0] + '_'.repeat(Math.max(0, tok.length - 1));
      return tok[0] + '_'.repeat(tok.length - 1);
    }).join('  ');
  }

  // Profile Badge, Demo Banner & Mobile Menu
  const profileBadge = document.getElementById('profile-badge');
  const btnExportBlank = document.getElementById('btn-export-blank');
  const demoBanner = document.getElementById('demo-banner');
  const btnBannerExportBlank = document.getElementById('btn-banner-export-blank');
  const btnDismissBanner = document.getElementById('btn-dismiss-banner');
  const isDemoProfile = Boolean(baseData.meta && baseData.meta.profile === 'demo');

  if (isDemoProfile) {
    if (profileBadge) profileBadge.textContent = 'Demo 演示';
    if (demoBanner) demoBanner.style.display = 'flex';
  } else {
    if (btnExportBlank) {
      btnExportBlank.classList.remove('btn-accent-soft');
      btnExportBlank.classList.add('btn-sm');
      btnExportBlank.textContent = '新建空白个人离线本';
    }
  }
  if (btnDismissBanner && demoBanner) {
    btnDismissBanner.addEventListener('click', () => { demoBanner.style.display = 'none'; });
  }

  const sidebarEl = document.getElementById('app-sidebar');
  const btnMobileMenu = document.getElementById('btn-mobile-menu');
  if (btnMobileMenu && sidebarEl) {
    btnMobileMenu.addEventListener('click', () => {
      const open = sidebarEl.classList.toggle('mobile-open');
      btnMobileMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
      btnMobileMenu.textContent = open ? '收起' : '菜单';
    });
  }
  function closeMobileMenu() {
    if (sidebarEl && sidebarEl.classList.contains('mobile-open')) {
      sidebarEl.classList.remove('mobile-open');
      if (btnMobileMenu) {
        btnMobileMenu.setAttribute('aria-expanded', 'false');
        btnMobileMenu.textContent = '菜单';
      }
    }
  }

  // Visual Style & Dark/Light Mode
  function applyStyle(styleId) {
    const valid = ['botanical', 'oxford', 'minimal'];
    const target = valid.includes(styleId) ? styleId : 'botanical';
    document.documentElement.setAttribute('data-style', target);
    document.querySelectorAll('#style-switcher .style-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.styleId === target);
    });
    try { localStorage.setItem(STYLE_KEY, target); } catch (e) {}
  }

  const paramStyle = (urlParams.get('style') || '').toLowerCase();
  const savedStyle = ['botanical', 'oxford', 'minimal'].includes(paramStyle)
    ? paramStyle
    : (localStorage.getItem(STYLE_KEY) || (baseData.meta && baseData.meta.defaultTheme) || 'botanical');
  applyStyle(savedStyle);

  document.querySelectorAll('#style-switcher .style-chip').forEach(btn => {
    btn.addEventListener('click', () => applyStyle(btn.dataset.styleId));
  });

  const paramTheme = (urlParams.get('theme') || '').toLowerCase();
  if (paramTheme === 'dark' || (paramTheme !== 'light' && localStorage.getItem(THEME_KEY) === 'dark')) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  document.getElementById('btn-theme').addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem(THEME_KEY, 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem(THEME_KEY, 'dark');
    }
  });

  // Render Sidebar
  function renderSidebar(data) {
    const nav = document.getElementById('sidebar-nav');
    const dueSrs = getDueSrsList(data);
    const pendingNotes = data.notes.filter(n => !data.masteredSet.has(n.id)).length;
    const dueTotal = dueSrs.length + pendingNotes;

    const focusBtnHtml = `
      <button type="button" class="nav-btn nav-btn-focus ${currentModule === 'focus' ? 'active' : ''}" data-mod="focus">
        <span class="nav-btn-left">
          <span>🎯 今日待攻克</span>
        </span>
        <span class="nav-due-pill" title="到期词条 ${dueSrs.length} · 待复习笔记 ${pendingNotes}">${dueTotal}</span>
      </button>
      <div class="nav-divider"></div>
    `;

    const modButtonsHtml = MODULE_ORDER.map(key => {
      const m = data.modules[key];
      const noteCnt = data.notes.filter(n => n.module === key).length;
      const kbCnt = data.knowledge.filter(k => k.module === key).length;
      const packItemCnt = data.packs.filter(p => p.module === key).reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
      const active = key === currentModule ? 'active' : '';
      return `
        <button type="button" class="nav-btn ${active}" data-mod="${key}">
          <span class="nav-btn-left">
            <span class="nav-dot"></span>
            <span>${escapeHtml(m.name)}</span>
          </span>
          <span class="nav-count" title="练习 ${noteCnt} · 归纳 ${kbCnt} · 词库 ${packItemCnt}">${noteCnt} · ${kbCnt}</span>
        </button>
      `;
    }).join('');

    nav.innerHTML = focusBtnHtml + modButtonsHtml;

    nav.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (currentModule === 'speaking' && btn.dataset.mod !== 'speaking') cleanupSpeakingResources();
        currentModule = btn.dataset.mod;
        document.getElementById('tag-filter').value = 'all';
        closeMobileMenu();
        renderAll();
      });
    });

    const totalNotes = data.notes.length;
    const masteredCnt = data.notes.filter(n => data.masteredSet.has(n.id)).length;
    const totalPackWords = data.packs.reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
    const srsSolid = Object.values(data.srs || {}).filter(e => e && e.level === 3).length;

    document.getElementById('stats-box').innerHTML = `
      <div class="stat-item"><span class="stat-num">${totalNotes}</span><span class="stat-label">练习精析</span></div>
      <div class="stat-item"><span class="stat-num accent">${masteredCnt}</span><span class="stat-label">已掌握笔记</span></div>
      <div class="stat-item"><span class="stat-num">${totalPackWords}</span><span class="stat-label">分级词库</span></div>
      <div class="stat-item"><span class="stat-num accent">${srsSolid}</span><span class="stat-label">牢记词条</span></div>
    `;
    updateDirtyBadge();
  }

  function renderTagFilter(data) {
    const sel = document.getElementById('tag-filter');
    if (currentModule === 'focus') return;
    const prev = sel.value;
    const tags = new Set();
    data.notes.filter(n => n.module === currentModule).forEach(n => {
      (n.tags || []).forEach(t => tags.add(t));
    });
    sel.innerHTML = '<option value="all">标签：全部</option>' +
      Array.from(tags).map(t => `<option value="${escapeHtml(t)}"># ${escapeHtml(t)}</option>`).join('');
    if (tags.has(prev)) sel.value = prev;
  }

  function syncSubTabButtons() {
    document.querySelectorAll('#sub-tab-pills .sub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === currentView);
    });
  }

  // Live Today Progress & Accuracy Strip (Shared by Focus Dashboard & Trainers)
  function renderTodayProgressBar(data, showGoalControls, kbdTips) {
    const st = data.todayStats;
    const pct = Math.min(100, Math.round((st.done / Math.max(1, st.goal)) * 100));
    const acc = st.done > 0 ? Math.round((st.correct / st.done) * 100) : 0;
    const goalHtml = showGoalControls ? `
      <span class="goal-pills" title="自定义今日训练目标">
        <span style="font-size:11.5px;color:var(--ink-faint);">目标：</span>
        ${[15, 25, 40].map(g => `<button type="button" class="goal-chip ${st.goal === g ? 'active' : ''}" data-set-goal="${g}">${g}</button>`).join('')}
      </span>
    ` : '';
    const kbdHtml = kbdTips ? `<div class="kbd-strip">${kbdTips}</div>` : '';

    return `
      <div class="today-bar">
        <div class="today-bar-top">
          <div class="today-bar-title">
            <span>今日训练进度</span>
            <span style="font-size:12px;color:var(--ink-faint);font-weight:500;">${escapeHtml(st.date)}</span>
            ${goalHtml}
          </div>
          <div class="today-metrics">
            <span>已完成 <strong>${st.done} / ${st.goal}</strong> (${pct}%)</span>
            <span>正确率 <strong>${st.done > 0 ? acc + '%' : '—'}</strong>${st.done > 0 ? ` (${st.correct}/${st.done})` : ''}</span>
          </div>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${kbdHtml}
      </div>
    `;
  }

  // =========================================================================
  // 1. Focus Dashboard: 🎯 今日待攻克 (currentModule === 'focus')
  // =========================================================================
  function renderFocusDashboard(data) {
    const dueAll = getDueSrsList(data);
    const srsVals = Object.values(data.srs || {});
    const weakCnt = srsVals.filter(e => e && e.level === 1).length;
    const fuzzyCnt = srsVals.filter(e => e && e.level === 2).length;
    const solidCnt = srsVals.filter(e => e && e.level === 3).length;
    const pendingNotes = data.notes.filter(n => !data.masteredSet.has(n.id));

    const modCardsSpec = [
      {
        mod: 'listening',
        title: '🎧 听力 · 盲拼死磕',
        band: '冲 8.5',
        desc: '离线多倍速朗读盲拼、逐字红绿纠错、拼错词自动回炉直到连对 2 次 + 内置高频 60 词起步包。',
        cta: '开始听力盲拼 →'
      },
      {
        mod: 'reading',
        title: '📖 阅读 · 语境识词 & 同义速配',
        band: '冲 8.5',
        desc: '拒绝枯燥默写！专注 4 选 1 秒认词义、同义替换连线速配与长难句盲拆主干自测。',
        cta: '开始阅读速测 →'
      },
      {
        mod: 'writing',
        title: '✍️ 写作 · 搭配手敲 & 中译英',
        band: '冲 7.5',
        desc: '死磕 Task 2 学术搭配介词与精确拼写，配全句手写中译英 + Band 8.0+ 左右分栏对照。',
        cta: '开始写作实战 →'
      },
      {
        mod: 'speaking',
        title: '🗣️ 口语 · 计时开口 & 词块调用',
        band: '冲 7.5',
        desc: 'Part 1/2/3 考场倒计时 + 3–4 个目标词块点亮打卡 + 浏览器纯本地麦克风录音回放。',
        cta: '开始口语模考 →'
      }
    ];

    const gridHtml = `
      <div class="focus-grid">
        ${modCardsSpec.map(spec => {
          const modDue = dueAll.filter(e => e.mod === spec.mod).length;
          const modNotesTodo = pendingNotes.filter(n => n.module === spec.mod).length;
          const modPackItems = data.packs.filter(p => p.module === spec.mod).reduce((a, p) => a + (p.items ? p.items.length : 0), 0);
          return `
            <div class="focus-mod-card">
              <div class="focus-mod-head">
                <div class="focus-mod-name">${spec.title}</div>
                <span class="focus-band-pill">${spec.band}</span>
              </div>
              <div class="focus-mod-desc">${spec.desc}</div>
              <div class="focus-mod-stats">
                <span class="focus-stat-pill ${modDue > 0 ? 'is-warn' : ''}">待攻克词条 ${modDue}</span>
                <span class="focus-stat-pill">待复习精析 ${modNotesTodo}</span>
                <span class="focus-stat-pill">词库 ${modPackItems} 词</span>
              </div>
              <div class="focus-mod-foot">
                <button type="button" class="btn btn-primary btn-sm" data-jump-train="${spec.mod}">${spec.cta}</button>
                <button type="button" class="btn btn-sm" data-jump-packs="${spec.mod}">逛分级词库</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const dueSlice = dueAll.slice(0, 30);
    const modShortName = m => (data.modules[m] && data.modules[m].shortName) || m;

    const srsQueueHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong style="font-size:15px;">艾宾浩斯 3 档 SRS 待攻克词条</strong>
            <div style="font-size:12px;color:var(--ink-faint);margin-top:2px;">生疏（0 天当天回炉）· 模糊（2 天复盘）· 牢记（7 天巩固）</div>
          </div>
          <div class="srs-summary-pills">
            <span class="srs-pill p-weak">生疏 ${weakCnt}</span>
            <span class="srs-pill p-fuzzy">模糊 ${fuzzyCnt}</span>
            <span class="srs-pill p-solid">牢记 ${solidCnt}</span>
          </div>
        </div>
        ${dueSlice.length ? `
          <div class="pack-items-card" style="box-shadow:none;">
            ${dueSlice.map((entry, idx) => `
              <div class="pack-item-row">
                <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
                <div class="pack-word-cell">
                  <div class="pack-word-line">
                    <span class="pack-word">${escapeHtml(entry.w)}</span>
                    <span class="kind-pill">${escapeHtml(modShortName(entry.mod))}</span>
                    ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(entry.w)}">🔊 朗读</button>` : ''}
                  </div>
                  <div class="pack-sub-meta">${entry.level === 1 ? '生疏 · 需今日攻克' : `到期日 ${escapeHtml(entry.due || '')}`}${entry.wrong ? ` · 错拼/误认 ${entry.wrong} 次` : ''}</div>
                </div>
                <div class="pack-meaning-cell">${escapeHtml(entry.m || '（去对应专项训练查看完整解析）')}</div>
                <div class="srs-group">
                  <button type="button" class="srs-btn srs-1 ${entry.level === 1 ? 'active' : ''}" data-focus-srs="1" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">生疏</button>
                  <button type="button" class="srs-btn srs-2 ${entry.level === 2 ? 'active' : ''}" data-focus-srs="2" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">模糊</button>
                  <button type="button" class="srs-btn srs-3 ${entry.level === 3 ? 'active' : ''}" data-focus-srs="3" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">牢记</button>
                </div>
              </div>
            `).join('')}
          </div>
          ${dueAll.length > 30 ? `<div style="font-size:12px;color:var(--ink-faint);margin-top:10px;">仅展示最优先的 30 条，共 ${dueAll.length} 条待攻克词条。</div>` : ''}
        ` : `
          <div class="empty-state" style="padding:26px 18px;">
            <h3>当前暂无到期的 SRS 薄弱词条</h3>
            <p>打开任意模块的「🎯 专项训练」或在「分级词库」中标记生疏/模糊词条，系统会自动为你排程今日回炉队列。</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-jump-train="listening">🎧 立即测听力高频 60 词</button>
              <button type="button" class="btn btn-sm" data-jump-train="reading">📖 立即做阅读语境快测</button>
            </div>
          </div>
        `}
      </section>
    `;

    const pendingNotesHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong style="font-size:15px;">待复习练习精析（${pendingNotes.length}）</strong>
            <div style="font-size:12px;color:var(--ink-faint);margin-top:2px;">点击任意条目直接跳转到该模块练习卡</div>
          </div>
        </div>
        ${pendingNotes.length ? `
          <div class="card-stack" style="gap:8px;">
            ${pendingNotes.slice(0, 10).map(n => `
              <div class="compact-row" style="padding:9px 12px;border:1px solid var(--line-soft);border-radius:9px;background:var(--subtle);" data-jump-note-mod="${escapeHtml(n.module)}" data-jump-note-id="${escapeHtml(n.id)}">
                <div class="compact-row-left">
                  <span class="card-id">${escapeHtml(n.id)}</span>
                  <span class="kind-pill">${escapeHtml(modShortName(n.module))}</span>
                  <span class="compact-title">${escapeHtml(n.title)}</span>
                </div>
                <span style="font-size:12px;color:var(--accent);font-weight:600;flex-shrink:0;">去复习 →</span>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:13px;color:var(--ink-faint);">所有练习精析均已标记为「已掌握」！可以继续粘贴新练习或转战专项训练。</div>`}
      </section>
    `;

    const kbdTips = `
      <span><span class="kbd-key">Ctrl+K</span>或<span class="kbd-key">/</span>快捷搜索</span>
      <span><span class="kbd-key">Space</span>训练区朗读/翻卡</span>
      <span><span class="kbd-key">Enter</span>提交核对</span>
      <span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>艾宾浩斯评级</span>
    `;

    return renderTodayProgressBar(data, true, kbdTips) + gridHtml + srsQueueHtml + pendingNotesHtml;
  }

  function bindFocusDashboard(container) {
    container.querySelectorAll('[data-set-goal]').forEach(btn => {
      btn.addEventListener('click', () => setDailyGoal(Number(btn.dataset.setGoal)));
    });
    container.querySelectorAll('[data-jump-train]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentModule = btn.dataset.jumpTrain;
        currentView = 'train';
        syncSubTabButtons();
        renderAll();
      });
    });
    container.querySelectorAll('[data-jump-packs]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentModule = btn.dataset.jumpPacks;
        currentView = 'packs';
        syncSubTabButtons();
        renderAll();
      });
    });
    container.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); speakEnglish(btn.dataset.speak, 1.0); });
    });
    container.querySelectorAll('[data-focus-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.focusSrs);
        setSrsRating(btn.dataset.srsMod, btn.dataset.srsW, btn.dataset.srsM, lv, true);
        showToast(lv === 3 ? '已标记牢记（7 天后巩固）' : (lv === 2 ? '已标记模糊（2 天后复盘）' : '已标记生疏（留在今日队列）'));
        renderAll();
      });
    });
    container.querySelectorAll('[data-jump-note-mod]').forEach(row => {
      row.addEventListener('click', () => {
        const targetId = row.dataset.jumpNoteId;
        currentModule = row.dataset.jumpNoteMod;
        currentView = 'notes';
        syncSubTabButtons();
        renderAll();
        const cards = document.querySelectorAll('.note-card');
        for (let ci = 0; ci < cards.length; ci++) {
          if (cards[ci].dataset.id === targetId) {
            cards[ci].scrollIntoView({ behavior: 'smooth', block: 'center' });
            break;
          }
        }
      });
    });
  }

  // =========================================================================
  // 2. Tiered Vocabulary & Phrase Packs Explorer (view === 'packs')
  //    Performance invariant: ONLY renders 1 active Part (25-40 items) at once!
  // =========================================================================
  function getModulePacksFiltered(data, mod, tierFilter) {
    const modPacks = data.packs.filter(p => p.module === mod);
    if (tierFilter === 'all') return modPacks;
    return modPacks.filter(p => {
      if (p.tier === tierFilter) return true;
      if (p.id.endsWith('-CUSTOM')) return (p.items || []).some(it => it.t === tierFilter);
      return false;
    });
  }

  function renderPackItemsRows(items, mod, srsMap, hideMeaning, showPackTag) {
    return items.map((entry, idx) => {
      const it = entry.item || entry;
      const srsRec = srsMap[srsKey(mod, it.w)];
      const lv = srsRec ? srsRec.level : 0;
      const isPhrase = it.k === 'phrase' || String(it.w || '').includes(' ');
      const metaParts = [];
      if (showPackTag && entry.packPart) metaParts.push(entry.packPart);
      if (it.t && TIER_META[it.t]) metaParts.push(TIER_META[it.t].short);
      if (it.f) metaParts.push(it.f);
      if (it.src) metaParts.push(it.src);

      return `
        <div class="pack-item-row">
          <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
          <div class="pack-word-cell">
            <div class="pack-word-line">
              <span class="pack-word">${escapeHtml(it.w)}</span>
              <span class="kind-pill ${isPhrase ? 'k-phrase' : ''}">${isPhrase ? '词组' : '单词'}</span>
              ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(it.w)}">🔊 朗读</button>` : ''}
            </div>
            ${metaParts.length ? `<div class="pack-sub-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
          </div>
          <div class="pack-meaning-cell">
            <span class="pack-meaning-text ${hideMeaning ? 'is-masked' : ''}" data-peek-meaning="1">${escapeHtml(it.m)}</span>
            ${it.tip ? `<div class="pack-tip-inline">💡 ${formatRich(it.tip)}</div>` : ''}
          </div>
          <div class="srs-group">
            <button type="button" class="srs-btn srs-1 ${lv === 1 ? 'active' : ''}" data-pack-srs="1" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="生疏：今天回炉">生疏</button>
            <button type="button" class="srs-btn srs-2 ${lv === 2 ? 'active' : ''}" data-pack-srs="2" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="模糊：2 天后复盘">模糊</button>
            <button type="button" class="srs-btn srs-3 ${lv === 3 ? 'active' : ''}" data-pack-srs="3" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="牢记：7 天后巩固">牢记</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function buildPackDynamicRegion(data, mod) {
    const ui = packUiState[mod];
    const filteredPacks = getModulePacksFiltered(data, mod, ui.tier);
    const q = (ui.query || '').trim().toLowerCase();

    if (!filteredPacks.length) {
      return `
        <div class="empty-state">
          <h3>当前筛选下暂无词包</h3>
          <p>可以切换到「全部」分段，或点击左下角「⚡ 极速录词」3 秒录入个人词汇，也可使用 <code>python scripts/import_vocab.py</code> 批量导入词表。</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-pack-empty-quick">⚡ 极速录词</button>
            <button type="button" class="btn btn-sm" id="btn-pack-empty-train">🎯 直接进入专项训练</button>
          </div>
        </div>
      `;
    }

    // Search Mode across filtered packs (capped to 60 DOM rows for instant performance)
    if (q) {
      const matches = [];
      for (let pi = 0; pi < filteredPacks.length; pi++) {
        const pk = filteredPacks[pi];
        const items = pk.items || [];
        for (let ii = 0; ii < items.length; ii++) {
          const it = items[ii];
          if (ui.tier !== 'all' && pk.id.endsWith('-CUSTOM') && it.t !== ui.tier) continue;
          if (String(it.w).toLowerCase().includes(q) || String(it.m).toLowerCase().includes(q) || String(it.tip || '').toLowerCase().includes(q)) {
            matches.push({ item: it, packId: pk.id, packPart: `${pk.part} (${pk.tier})` });
          }
        }
      }
      if (!matches.length) {
        return `<div class="empty-state"><h3>未找到匹配「${escapeHtml(ui.query)}」的词条</h3><p>换一个关键词或切换「全部」分段试试。</p></div>`;
      }
      const shown = matches.slice(0, 60);
      return `
        <div class="pack-header-card">
          <div class="pack-header-top">
            <div>
              <strong style="font-size:15px;">跨词包检索结果</strong>
              <div style="font-size:12.5px;color:var(--ink-faint);margin-top:2px;">共命中 ${matches.length} 条${matches.length > 60 ? '（为保证流畅性能，仅展示前 60 条，可输入更精确关键词缩小范围）' : ''}</div>
            </div>
            <button type="button" class="btn btn-sm" data-clear-pack-search="1">清除搜索</button>
          </div>
        </div>
        <div class="pack-items-card">
          ${renderPackItemsRows(shown, mod, data.srs, ui.hideMeaning, true)}
        </div>
      `;
    }

    // Part-Browse Mode: ensure active Part exists and keep pagination in sync
    let activeIdx = filteredPacks.findIndex(p => p.id === ui.partId);
    if (activeIdx < 0) {
      activeIdx = 0;
      ui.partId = filteredPacks[0].id;
      ui.partPage = 0;
    }
    const totalPages = Math.max(1, Math.ceil(filteredPacks.length / PART_PAGE_SIZE));
    if (ui.partPage >= totalPages) ui.partPage = totalPages - 1;
    if (ui.partPage < 0) ui.partPage = 0;

    const pageStart = ui.partPage * PART_PAGE_SIZE;
    const pagePacks = filteredPacks.slice(pageStart, pageStart + PART_PAGE_SIZE);
    const activePack = filteredPacks[activeIdx];
    const activeItems = (activePack.id.endsWith('-CUSTOM') && ui.tier !== 'all')
      ? (activePack.items || []).filter(it => it.t === ui.tier)
      : (activePack.items || []);

    const activeSolid = activeItems.filter(it => {
      const r = data.srs[srsKey(mod, it.w)];
      return r && r.level === 3;
    }).length;
    const activeFuzzy = activeItems.filter(it => {
      const r = data.srs[srsKey(mod, it.w)];
      return r && r.level === 2;
    }).length;
    const activePct = activeItems.length ? Math.round((activeSolid / activeItems.length) * 100) : 0;

    const partChipsHtml = pagePacks.map(pk => {
      const pkItems = pk.items || [];
      const mastered = pkItems.filter(it => {
        const r = data.srs[srsKey(mod, it.w)];
        return r && r.level === 3;
      }).length;
      const isAct = pk.id === activePack.id;
      return `
        <button type="button" class="part-chip ${isAct ? 'active' : ''}" data-select-part="${escapeHtml(pk.id)}" title="${escapeHtml(pk.title)}">
          <span class="tier-dot tier-dot-${escapeHtml(pk.tier || 'T1')}"></span>
          <span>${escapeHtml(pk.part || pk.id)}</span>
          <span class="part-chip-prog">${mastered}/${pkItems.length}</span>
        </button>
      `;
    }).join('');

    const pagerHtml = totalPages > 1 ? `
      <div class="part-pager">
        <button type="button" class="btn btn-sm" data-part-page="${ui.partPage - 1}" ${ui.partPage === 0 ? 'disabled' : ''}>← 上一组 Part</button>
        <span>第 ${ui.partPage + 1} / ${totalPages} 页 · 共 ${filteredPacks.length} 组</span>
        <button type="button" class="btn btn-sm" data-part-page="${ui.partPage + 1}" ${ui.partPage >= totalPages - 1 ? 'disabled' : ''}>下一组 Part →</button>
      </div>
    ` : '';

    const t4BannerHtml = (mod === 'reading' && activePack.tier === 'T4') ? `
      <div class="pack-tip-banner">
        <strong>考官备考策略：</strong>这批为阅读拓展认知词，只需在语境中混眼熟识义，无需花时间默写拼写！
      </div>
    ` : '';

    return `
      <div class="part-selector-box">
        <div class="part-selector-head">
          <span>选择分包（每次仅渲染当前 1 组 25–40 词，保持极速响应）</span>
          <span>共 ${filteredPacks.length} 组</span>
        </div>
        <div class="part-chip-grid">${partChipsHtml}</div>
        ${pagerHtml}
      </div>

      <div class="pack-header-card">
        <div class="pack-header-top">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="pack-tier-tag t-${escapeHtml(activePack.tier || 'T1')}">${escapeHtml(activePack.tier || 'T1')} · ${escapeHtml(activePack.tierLabel || '')}</span>
              <span class="card-id">${escapeHtml(activePack.id)}</span>
              <span style="font-size:12px;color:var(--ink-faint);">${escapeHtml(activePack.part || '')}</span>
            </div>
            <div style="font-size:16px;font-weight:700;color:var(--ink);">${escapeHtml(activePack.title)}</div>
            ${activePack.subtitle ? `<div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(activePack.subtitle)}</div>` : ''}
          </div>
          <button type="button" class="btn btn-primary" data-train-this-pack="${escapeHtml(activePack.id)}">🎯 用本组开启专项训练 →</button>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-faint);margin-bottom:5px;font-variant-numeric:tabular-nums;">
            <span>本组掌握进度：牢记 ${activeSolid} · 模糊 ${activeFuzzy} · 共 ${activeItems.length} 词</span>
            <span>${activePct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${activePct}%"></div></div>
        </div>
      </div>

      ${t4BannerHtml}

      <div class="pack-items-card">
        ${renderPackItemsRows(activeItems, mod, data.srs, ui.hideMeaning, false)}
      </div>
    `;
  }

  function renderPacksView(data, mod) {
    const ui = packUiState[mod];
    const modPacks = data.packs.filter(p => p.module === mod);
    const countTier = t => {
      if (t === 'all') return modPacks.reduce((a, p) => a + (p.items ? p.items.length : 0), 0);
      return modPacks.reduce((a, p) => {
        if (p.tier === t) return a + (p.items ? p.items.length : 0);
        if (p.id.endsWith('-CUSTOM')) return a + (p.items || []).filter(it => it.t === t).length;
        return a;
      }, 0);
    };

    const hasT4 = mod === 'reading' || countTier('T4') > 0;
    const tierTabs = [
      { id: 'all', label: '全部', cnt: countTier('all') },
      { id: 'T1', label: '🟢 T1 冲7.0必稳', cnt: countTier('T1') },
      { id: 'T2', label: '🔵 T2 冲7.5核心', cnt: countTier('T2') },
      { id: 'T3', label: '🟡 T3 冲8.0+高阶', cnt: countTier('T3') }
    ];
    if (hasT4) tierTabs.push({ id: 'T4', label: '⚪ T4 阅读混眼熟', cnt: countTier('T4') });

    return `
      <div class="pack-controls">
        <div class="tier-pills">
          ${tierTabs.map(t => `
            <button type="button" class="tier-pill ${ui.tier === t.id ? 'active' : ''}" data-pack-tier="${t.id}">
              <span>${t.label}</span>
              <span class="tier-pill-cnt">${t.cnt}</span>
            </button>
          `).join('')}
        </div>
        <div class="pack-search-row">
          <input type="text" class="search-input" id="pack-search-input" value="${escapeHtml(ui.query)}" placeholder="在本模块词库中搜索单词、词组或中文释义...（Ctrl+K）">
          <button type="button" class="mode-pill ${ui.hideMeaning ? 'active' : ''}" id="btn-toggle-mask">
            ${ui.hideMeaning ? '遮挡释义：开' : '遮挡释义：关'}
          </button>
          <button type="button" class="btn btn-sm" id="btn-pack-quick-add">⚡ 极速录词</button>
        </div>
      </div>
      <div id="pack-results-region">
        ${buildPackDynamicRegion(data, mod)}
      </div>
    `;
  }

  function bindPackDynamicRegion(regionEl, mod) {
    const ui = packUiState[mod];
    const emptyQuick = regionEl.querySelector('#btn-pack-empty-quick');
    if (emptyQuick) emptyQuick.addEventListener('click', () => openQuickWordModal(mod));
    const emptyTrain = regionEl.querySelector('#btn-pack-empty-train');
    if (emptyTrain) emptyTrain.addEventListener('click', () => {
      currentView = 'train';
      syncSubTabButtons();
      renderAll();
    });

    regionEl.querySelectorAll('[data-clear-pack-search]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.query = '';
        const inp = document.getElementById('pack-search-input');
        if (inp) inp.value = '';
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-select-part]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.partId = btn.dataset.selectPart;
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-part-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.partPage = Number(btn.dataset.partPage);
        const data = getMergedData();
        const filtered = getModulePacksFiltered(data, mod, ui.tier);
        const firstOnPage = filtered[ui.partPage * PART_PAGE_SIZE];
        if (firstOnPage) ui.partId = firstOnPage.id;
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-train-this-pack]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.trainThisPack;
        launchTrainerForPack(mod, pid);
      });
    });

    regionEl.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        speakEnglish(btn.dataset.speak, 1.0);
      });
    });

    regionEl.querySelectorAll('[data-peek-meaning]').forEach(el => {
      el.addEventListener('click', () => {
        if (el.classList.contains('is-masked')) el.classList.toggle('is-peeked');
      });
    });

    regionEl.querySelectorAll('[data-pack-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.packSrs);
        setSrsRating(mod, btn.dataset.w, btn.dataset.m, lv, true);
        const data = getMergedData();
        renderSidebar(data);
        refreshPackDynamicRegion(mod);
      });
    });
  }

  function refreshPackDynamicRegion(mod) {
    const regionEl = document.getElementById('pack-results-region');
    if (!regionEl) return;
    const data = getMergedData();
    regionEl.innerHTML = buildPackDynamicRegion(data, mod);
    bindPackDynamicRegion(regionEl, mod);
  }

  function bindPacksView(container, mod) {
    const ui = packUiState[mod];
    container.querySelectorAll('[data-pack-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.tier = btn.dataset.packTier;
        ui.partId = null;
        ui.partPage = 0;
        renderAll();
      });
    });

    const searchInp = document.getElementById('pack-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        ui.query = searchInp.value;
        refreshPackDynamicRegion(mod);
      });
    }

    const maskBtn = document.getElementById('btn-toggle-mask');
    if (maskBtn) {
      maskBtn.addEventListener('click', () => {
        ui.hideMeaning = !ui.hideMeaning;
        maskBtn.classList.toggle('active', ui.hideMeaning);
        maskBtn.textContent = ui.hideMeaning ? '遮挡释义：开' : '遮挡释义：关';
        refreshPackDynamicRegion(mod);
      });
    }

    const quickBtn = document.getElementById('btn-pack-quick-add');
    if (quickBtn) quickBtn.addEventListener('click', () => openQuickWordModal(mod));

    const regionEl = document.getElementById('pack-results-region');
    if (regionEl) bindPackDynamicRegion(regionEl, mod);
  }

  function launchTrainerForPack(mod, packId) {
    const data = getMergedData();
    if (mod === 'listening') {
      trainerState.listening.source = 'pack';
      trainerState.listening.packId = packId;
      initListeningQueue(data);
    } else if (mod === 'reading') {
      trainerState.reading.mode = 'vocab';
      trainerState.reading.source = 'pack';
      trainerState.reading.packId = packId;
      initReadingVocab(data);
    } else if (mod === 'writing') {
      trainerState.writing.mode = 'collocation';
      trainerState.writing.source = 'pack';
      trainerState.writing.packId = packId;
      initWritingCollocations(data);
    } else if (mod === 'speaking') {
      trainerState.speaking.packId = packId;
      drawSpeakingPhrases(data);
    }
    currentModule = mod;
    currentView = 'train';
    syncSubTabButtons();
    renderAll();
    showToast('已将该词包载入专项训练！');
  }

  // =========================================================================
  // 3A. Listening Band 8.5 Blind Spelling Trainer (with 2x Auto-Loop!)
  // =========================================================================
  function extractListeningRadarItems(data) {
    const items = [];
    const seen = new Set();
    const pushItem = (w, m, tip) => {
      const cleanW = stripRich(w).replace(/\(.*?\)/g, '').trim();
      if (!cleanW || cleanW.length < 2) return;
      const key = cleanW.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ w: cleanW, m: stripRich(m) || '听力高频考点词', tip: stripRich(tip) || '' });
    };

    data.knowledge.filter(k => k.module === 'listening' && k.type === 'table').forEach(kb => {
      (kb.rows || []).forEach(r => {
        const rawWords = stripRich(r[0] || '').split('/').map(s => s.trim()).filter(Boolean);
        rawWords.forEach(rw => pushItem(rw, r[3] || '听力拼写雷达', r[1] || r[2] || ''));
      });
    });

    data.notes.filter(n => n.module === 'listening' && n.listeningCard && Array.isArray(n.listeningCard.dictationItems)).forEach(n => {
      n.listeningCard.dictationItems.forEach(di => {
        (di.blanks || []).forEach(b => pushItem(b, n.title || '精听填空词', di.phoneticTip || di.trap || ''));
      });
    });
    return items;
  }

  function initListeningQueue(data) {
    const st = trainerState.listening;
    const modPacks = data.packs.filter(p => p.module === 'listening');
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let rawList = [];
    if (st.source === 'starter60') {
      if (st.starterBatch === '0-20') rawList = LISTENING_STARTER_60.slice(0, 20);
      else if (st.starterBatch === '20-40') rawList = LISTENING_STARTER_60.slice(20, 40);
      else if (st.starterBatch === '40-60') rawList = LISTENING_STARTER_60.slice(40, 60);
      else rawList = shuffleArray(LISTENING_STARTER_60).slice(0, 20);
    } else if (st.source === 'radar') {
      rawList = extractListeningRadarItems(data);
    } else if (st.source === 'due') {
      rawList = getDueSrsList(data, 'listening').map(e => ({ w: e.w, m: e.m || '听力待攻克词', tip: '来自艾宾浩斯待攻克队列' }));
    } else if (st.source === 'pack') {
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        rawList = (pk.items || []).map(it => ({ w: it.w, m: it.m, tip: it.tip || '' }));
      }
    }

    st.queue = rawList.map(it => ({
      w: it.w,
      m: it.m,
      tip: it.tip || '',
      everWrong: false,
      consecutiveOk: 0
    }));
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.lastVariantNote = '';
    st.sessionRight = 0;
    st.sessionTotal = 0;
  }

  function renderListeningTrainer(data) {
    const st = trainerState.listening;
    const modPacks = data.packs.filter(p => p.module === 'listening');
    if (!st.queue.length && st.sessionTotal === 0) initListeningQueue(data);

    const cur = st.queue[0] || null;
    const loopCount = st.queue.filter(q => q.everWrong).length;
    const kbdTips = `
      <span><span class="kbd-key">Space</span>重听当前词（输入框外）</span>
      <span><span class="kbd-key">Enter</span>提交拼写 / 下一词</span>
      <span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>艾宾浩斯评级</span>
    `;

    const sourceOptionsHtml = `
      <select class="filter-select" id="listen-source-sel">
        <option value="starter60" ${st.source === 'starter60' ? 'selected' : ''}>内置起步包：雅思听力高频易错拼写 60 词</option>
        <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>当前模块分级词包（${modPacks.length} 组）</option>
        <option value="radar" ${st.source === 'radar' ? 'selected' : ''}>个人拼写雷达（KB-L-* & 听力笔记）</option>
        <option value="due" ${st.source === 'due' ? 'selected' : ''}>听力待攻克错词本（${getDueSrsList(data, 'listening').length} 词）</option>
      </select>
      ${st.source === 'starter60' ? `
        <select class="filter-select" id="listen-batch-sel">
          <option value="0-20" ${st.starterBatch === '0-20' ? 'selected' : ''}>第 1 组（1–20 词 · 租房/校园/日常）</option>
          <option value="20-40" ${st.starterBatch === '20-40' ? 'selected' : ''}>第 2 组（21–40 词 · 健康/交通/学术）</option>
          <option value="40-60" ${st.starterBatch === '40-60' ? 'selected' : ''}>第 3 组（41–60 词 · 场馆/科研/自然）</option>
          <option value="rand20" ${st.starterBatch === 'rand20' ? 'selected' : ''}>60 词随机抽测 20 词</option>
        </select>
      ` : ''}
      ${st.source === 'pack' && modPacks.length ? `
        <select class="filter-select" id="listen-pack-sel">
          ${modPacks.map(p => `<option value="${escapeHtml(p.id)}" ${st.packId === p.id ? 'selected' : ''}>${escapeHtml(p.tier)} · ${escapeHtml(p.part)} · ${escapeHtml(p.title)} (${p.items.length})</option>`).join('')}
        </select>
      ` : ''}
      <button type="button" class="btn btn-sm" id="btn-listen-restart">重新洗牌本组</button>
      <label class="mode-pill ${st.showHintCn ? 'active' : ''}" id="btn-listen-toggle-cn" style="margin-left:auto;">
        <span>${st.showHintCn ? '中文释义提示：开' : '纯听音盲拼：开'}</span>
      </label>
    `;

    const localAudioHtml = `
      <div class="local-audio-bar">
        <span>🎵 本地音频跟练（零上传）：</span>
        <label class="btn btn-sm" style="cursor:pointer;">
          挂载本地 MP3 / 音频
          <input type="file" id="listen-audio-file" accept="audio/*" style="display:none">
        </label>
        ${st.localAudioUrl ? `
          <span style="font-size:11.5px;color:var(--accent-deep);font-weight:600;">${escapeHtml(st.localAudioName)}</span>
          <audio id="listen-local-audio" controls src="${escapeHtml(st.localAudioUrl)}"></audio>
        ` : `<span style="font-size:11.5px;color:var(--ink-faint);">可选：导入剑雅真题 MP3 同步精听</span>`}
      </div>
    `;

    let stageHtml = '';
    if (!cur) {
      const rate = st.sessionTotal ? Math.round((st.sessionRight / st.sessionTotal) * 100) : 100;
      stageHtml = `
        <div class="empty-state" style="padding:30px 20px;">
          <h3>${st.sessionTotal > 0 ? '🎉 本组盲拼已全部清关！' : '当前词源暂无词条'}</h3>
          <p>${st.sessionTotal > 0
            ? `本轮共作答 ${st.sessionTotal} 次，正确率 ${rate}%。所有拼错过的词条均已连续拼对 2 次彻底攻克！`
            : '请切换到「内置 60 词高频易错拼写起步包」或选择其他听力词包开始训练。'}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-listen-again">再来一轮</button>
            ${st.source !== 'starter60' ? `<button type="button" class="btn btn-sm" id="btn-listen-use-starter">切换到内置高频 60 词</button>` : ''}
          </div>
        </div>
      `;
    } else {
      const loopBadgeHtml = cur.everWrong
        ? `<span class="loop-badge ${cur.consecutiveOk > 0 ? 'is-progress' : ''}">🔁 错词回炉攻坚 · 需连续拼对 2 次过关（当前 ${cur.consecutiveOk}/2）</span>`
        : '';

      let feedbackHtml = '';
      if (st.checked) {
        const diffMarkup = buildCharDiffHtml(st.lastInput, cur.w);
        const loopHint = !st.lastOk
          ? '已自动加入回炉队列：须连续拼对 2 次才会移出本轮！'
          : (cur.everWrong
            ? (cur.consecutiveOk >= 2 ? '连续 2 次全对，已彻底攻克移出队列！' : '已连对 1/2 次，稍后再考 1 次即可彻底过关！')
            : '一次拼对！');

        feedbackHtml = `
          <div class="diff-box ${st.lastOk ? 'is-ok' : 'is-bad'}">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
              <strong style="font-size:13.5px;color:${st.lastOk ? 'var(--accent-deep)' : 'var(--clay)'};">
                ${st.lastOk ? '✓ 拼写正确！' : '✗ 存在拼写偏差，请逐字母核对：'}
              </strong>
              <span style="font-size:12px;color:var(--ink-muted);">${escapeHtml(loopHint)}</span>
            </div>
            <div class="diff-chars">${diffMarkup}</div>
            <div style="font-size:13.5px;">
              <strong>标准拼写：</strong><span class="good-chip">${escapeHtml(cur.w)}</span>
              <span style="margin-left:10px;color:var(--ink-muted);">${escapeHtml(cur.m)}</span>
            </div>
            ${st.lastVariantNote ? `<div style="font-size:12px;color:var(--accent-deep);">💡 ${escapeHtml(st.lastVariantNote)}</div>` : ''}
            ${cur.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 记忆要点：${formatRich(cur.tip)}</div>` : ''}
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
              <div class="srs-group">
                <button type="button" class="srs-btn srs-1" data-train-srs="1">1 生疏 (0天)</button>
                <button type="button" class="srs-btn srs-2" data-train-srs="2">2 模糊 (2天)</button>
                <button type="button" class="srs-btn srs-3" data-train-srs="3">3 牢记 (7天)</button>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-listen-next">下一词 (Enter) →</button>
            </div>
          </div>
        `;
      }

      stageHtml = `
        <div class="trainer-stage">
          <div class="trainer-meta-row">
            <span>队列剩余 <strong>${st.queue.length}</strong> 词${loopCount ? `（含回炉攻坚 ${loopCount} 词）` : ''}</span>
            <span>本轮正确：${st.sessionRight} / ${st.sessionTotal}</span>
          </div>
          ${loopBadgeHtml}
          <div class="audio-panel">
            ${supportsTTS ? `
              <button type="button" class="btn btn-primary" id="btn-listen-play">🔊 朗读单词（Space）</button>
              <div class="speed-group" title="调节离线朗读语速">
                ${[0.85, 1.0, 1.15].map(sp => `<button type="button" class="speed-btn ${st.speed === sp ? 'active' : ''}" data-listen-speed="${sp}">${sp}x</button>`).join('')}
              </div>
            ` : `<span style="font-size:12.5px;color:var(--ochre);">当前浏览器不支持离线语音合成，已自动为您展示中文释义辅助拼写。</span>`}
            <span style="font-size:12px;color:var(--ink-faint);">字母数提示：${cur.w.replace(/\s+/g, '').length} 字母${cur.w.includes(' ') ? ` · ${cur.w.split(/\s+/).length} 词` : ''}</span>
          </div>
          ${(st.showHintCn || !supportsTTS) ? `
            <div style="font-size:15px;font-weight:600;color:var(--ink);">
              释义提示：${escapeHtml(cur.m)}
            </div>
          ` : `<div style="font-size:12.5px;color:var(--ink-faint);">纯听音盲拼模式已开启（点击上方「朗读单词」听音拼写）</div>`}

          <div class="spell-input-row">
            <input type="text" class="spell-input ${st.checked ? (st.lastOk ? 'is-ok' : 'is-bad') : ''}" id="listen-spell-input"
              value="${escapeHtml(st.lastInput)}" autocomplete="off" autocapitalize="off" spellcheck="false"
              placeholder="盲拼输入听到的英文单词，按 Enter 核对..." ${st.checked ? 'readonly' : ''}>
            ${!st.checked
              ? `<button type="button" class="btn btn-primary" id="btn-listen-submit">核对拼写 (Enter)</button>
                 <button type="button" class="btn" id="btn-listen-giveup">看答案</button>`
              : ''}
          </div>
          ${feedbackHtml}
        </div>
      `;
    }

    return `
      ${renderTodayProgressBar(data, false, kbdTips)}
      <div class="trainer-shell">
        <div class="trainer-top-bar">
          <div>
            <strong style="font-size:16px;">🎧 听力 · Band 8.5 盲拼死磕训练器</strong>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">逐字母红绿差错比对 + 错词自动回炉直到连续拼对 2 次才放行</div>
          </div>
        </div>
        <div class="trainer-source-bar">${sourceOptionsHtml}</div>
        ${localAudioHtml}
        ${stageHtml}
      </div>
    `;
  }

  function advanceListeningQueue() {
    const st = trainerState.listening;
    if (!st.queue.length) return;
    const cur = st.queue.shift();
    if (!st.lastOk) {
      cur.everWrong = true;
      cur.consecutiveOk = 0;
      const insertAt = Math.min(st.queue.length, 2);
      st.queue.splice(insertAt, 0, cur);
    } else if (cur.everWrong && cur.consecutiveOk < 2) {
      const insertAt = Math.min(st.queue.length, 3);
      st.queue.splice(insertAt, 0, cur);
    }
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.lastVariantNote = '';
    renderAll();
    const nextWord = st.queue[0];
    if (nextWord && supportsTTS) speakEnglish(nextWord.w, st.speed);
    const inp = document.getElementById('listen-spell-input');
    if (inp) inp.focus();
  }

  function submitListeningAnswer(forceGiveUp) {
    const st = trainerState.listening;
    const cur = st.queue[0];
    if (!cur || st.checked) return;
    const inp = document.getElementById('listen-spell-input');
    const val = forceGiveUp ? '' : (inp ? inp.value.trim() : '');
    if (!forceGiveUp && !val) { showToast('请先输入拼写，或点击「看答案」'); return; }

    const res = forceGiveUp ? { ok: false, variantNote: '' } : checkSpellingMatch(val, cur.w);
    st.lastInput = val;
    st.lastOk = res.ok;
    st.lastVariantNote = res.variantNote;
    st.checked = true;
    st.sessionTotal += 1;

    if (res.ok) {
      st.sessionRight += 1;
      if (cur.everWrong) cur.consecutiveOk += 1;
      const autoLv = (cur.everWrong && cur.consecutiveOk < 2) ? 2 : 3;
      setSrsRating('listening', cur.w, cur.m, autoLv, true, true);
    } else {
      cur.everWrong = true;
      cur.consecutiveOk = 0;
      setSrsRating('listening', cur.w, cur.m, 1, true, false);
    }
    renderAll();
  }

  function bindListeningTrainer(container, data) {
    const st = trainerState.listening;
    const srcSel = document.getElementById('listen-source-sel');
    if (srcSel) srcSel.addEventListener('change', () => {
      st.source = srcSel.value;
      initListeningQueue(data);
      renderAll();
    });
    const batchSel = document.getElementById('listen-batch-sel');
    if (batchSel) batchSel.addEventListener('change', () => {
      st.starterBatch = batchSel.value;
      initListeningQueue(data);
      renderAll();
    });
    const packSel = document.getElementById('listen-pack-sel');
    if (packSel) packSel.addEventListener('change', () => {
      st.packId = packSel.value;
      initListeningQueue(data);
      renderAll();
    });

    const restartBtn = document.getElementById('btn-listen-restart');
    if (restartBtn) restartBtn.addEventListener('click', () => {
      initListeningQueue(data);
      st.queue = shuffleArray(st.queue);
      renderAll();
      showToast('已重新洗牌本组词条');
    });
    const againBtn = document.getElementById('btn-listen-again');
    if (againBtn) againBtn.addEventListener('click', () => { initListeningQueue(data); renderAll(); });
    const useStarterBtn = document.getElementById('btn-listen-use-starter');
    if (useStarterBtn) useStarterBtn.addEventListener('click', () => {
      st.source = 'starter60';
      initListeningQueue(data);
      renderAll();
    });

    const cnToggle = document.getElementById('btn-listen-toggle-cn');
    if (cnToggle) cnToggle.addEventListener('click', () => {
      st.showHintCn = !st.showHintCn;
      renderAll();
    });

    const playBtn = document.getElementById('btn-listen-play');
    if (playBtn && st.queue[0]) {
      playBtn.addEventListener('click', () => speakEnglish(st.queue[0].w, st.speed));
    }
    container.querySelectorAll('[data-listen-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.speed = Number(btn.dataset.listenSpeed);
        const locAudio = document.getElementById('listen-local-audio');
        if (locAudio) locAudio.playbackRate = st.speed;
        renderAll();
        if (st.queue[0]) speakEnglish(st.queue[0].w, st.speed);
      });
    });

    const fileInput = document.getElementById('listen-audio-file');
    if (fileInput) {
      fileInput.addEventListener('change', () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        if (st.localAudioUrl) URL.revokeObjectURL(st.localAudioUrl);
        st.localAudioUrl = URL.createObjectURL(f);
        st.localAudioName = f.name;
        renderAll();
        const locAudio = document.getElementById('listen-local-audio');
        if (locAudio) locAudio.playbackRate = st.speed;
        showToast('已加载本地音频：' + f.name);
      });
    }
    const locAudio = document.getElementById('listen-local-audio');
    if (locAudio) locAudio.playbackRate = st.speed;

    const inp = document.getElementById('listen-spell-input');
    if (inp) {
      if (!st.checked) setTimeout(() => { try { inp.focus(); } catch (e) {} }, 20);
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (st.checked) advanceListeningQueue();
          else submitListeningAnswer(false);
        }
      });
    }
    const subBtn = document.getElementById('btn-listen-submit');
    if (subBtn) subBtn.addEventListener('click', () => submitListeningAnswer(false));
    const giveBtn = document.getElementById('btn-listen-giveup');
    if (giveBtn) giveBtn.addEventListener('click', () => submitListeningAnswer(true));
    const nextBtn = document.getElementById('btn-listen-next');
    if (nextBtn) nextBtn.addEventListener('click', advanceListeningQueue);

    container.querySelectorAll('[data-train-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = st.queue[0];
        if (!cur) return;
        const lv = Number(btn.dataset.trainSrs);
        setSrsRating('listening', cur.w, cur.m, lv, false);
        showToast(`已调整为「${lv === 3 ? '牢记' : (lv === 2 ? '模糊' : '生疏')}」`);
        advanceListeningQueue();
      });
    });
  }

  // =========================================================================
  // 3B. Reading Band 8.5 Trainer (Context Vocab / Paraphrase Match / Blind Anatomy)
  // =========================================================================
  function extractReadingKbVocab(data) {
    const items = [];
    const seen = new Set();
    data.knowledge.filter(k => k.module === 'reading' && k.type === 'table').forEach(kb => {
      if (/同义替换|paraphras/i.test(kb.title || '')) return;
      (kb.rows || []).forEach(r => {
        const rawW = stripRich(r[0] || '').replace(/\b(v\.|n\.|adj\.|adv\.|prep\.)\b/gi, '').trim();
        const rawM = stripRich(r[1] || '');
        if (!rawW || !rawM) return;
        const key = rawW.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ w: rawW, m: rawM, tip: stripRich(r[2] || ''), t: 'T1', k: rawW.includes(' ') ? 'phrase' : 'word' });
      });
    });
    return items;
  }

  function extractReadingParaphrasePairs(data) {
    const pairs = [];
    const seen = new Set();
    const pushPair = (l, r) => {
      const cl = stripRich(l).replace(/^["']|["']$/g, '').trim();
      const cr = stripRich(r).replace(/^["']|["']$/g, '').trim();
      if (!cl || !cr || cl.toLowerCase() === cr.toLowerCase()) return;
      const key = cl.toLowerCase() + '|' + cr.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      pairs.push({ id: 'P' + (pairs.length + 1), left: cl, right: cr });
    };

    data.knowledge.filter(k => k.module === 'reading' && k.type === 'table').forEach(kb => {
      if (kb.id === 'KB-R-01' || /同义|替换|paraphras/i.test(kb.title || '')) {
        (kb.rows || []).forEach(r => {
          if (r[0] && r[1]) pushPair(r[0], r[1]);
        });
      }
    });

    data.notes.filter(n => n.module === 'reading').forEach(n => {
      (n.extensions || []).forEach(ext => {
        if (ext.muted) return;
        const val = String(ext.val || '');
        if (val.includes('⇔')) {
          val.split(/[；;]/).forEach(part => {
            if (part.includes('⇔')) {
              const segs = part.split('⇔');
              if (segs.length >= 2) pushPair(segs[0], segs[1]);
            }
          });
        }
      });
    });

    if (pairs.length < 5) {
      READING_PARAPHRASE_FALLBACK.forEach(fp => pushPair(fp.left, fp.right));
    }
    return pairs;
  }

  function buildReadingMcqChoices(items, curIdx, allFallbackItems) {
    const cur = items[curIdx];
    if (!cur) return [];
    const pool = [...items, ...(allFallbackItems || [])].filter(it => it && it.m && it.w.toLowerCase() !== cur.w.toLowerCase() && it.m !== cur.m);
    const distractors = [];
    const usedM = new Set([cur.m]);
    shuffleArray(pool).forEach(it => {
      if (distractors.length < 3 && !usedM.has(it.m)) {
        usedM.add(it.m);
        distractors.push({ text: it.m, correct: false });
      }
    });
    const fallbackDistractors = ['加速城市扩张与人口迁徙', '维持生态系统的长期稳定', '缺乏足够实证支持的假设', '通过立法手段加以限制'];
    while (distractors.length < 3) {
      const fb = fallbackDistractors[distractors.length % fallbackDistractors.length];
      distractors.push({ text: fb, correct: false });
    }
    return shuffleArray([{ text: cur.m, correct: true }, ...distractors]);
  }

  function initReadingVocab(data) {
    const st = trainerState.reading;
    const modPacks = data.packs.filter(p => p.module === 'reading');
    if (st.source === 'pack' && !modPacks.length) st.source = 'kb';
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let list = [];
    if (st.source === 'pack') {
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        list = (pk.items || []).map(it => ({ ...it }));
      }
    } else if (st.source === 'kb') {
      list = extractReadingKbVocab(data);
    } else if (st.source === 'due') {
      list = getDueSrsList(data, 'reading').map(e => ({ w: e.w, m: e.m || '阅读待攻克词', t: 'T2', k: e.w.includes(' ') ? 'phrase' : 'word' }));
    }

    st.items = list;
    st.idx = 0;
    st.mcqPicked = null;
    st.flipped = false;
    const fallbackPool = extractReadingKbVocab(data);
    st.mcqOptions = buildReadingMcqChoices(st.items, 0, fallbackPool);
  }

  function initReadingMatchRound(data) {
    const st = trainerState.reading;
    st.matchPool = extractReadingParaphrasePairs(data);
    const round = shuffleArray(st.matchPool).slice(0, Math.min(5, st.matchPool.length));
    st.matchRound = round;
    st.matchRightOrder = shuffleArray(round.map(r => r.id));
    st.selLeft = null;
    st.selRight = null;
    st.matchedIds = new Set();
    st.mismatchPair = null;
    st.matchErrors = 0;
  }

  function renderReadingTrainer(data) {
    const st = trainerState.reading;
    const modPacks = data.packs.filter(p => p.module === 'reading');
    const kbVocab = extractReadingKbVocab(data);
    const readingNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);

    if (st.mode === 'vocab' && !st.items.length) initReadingVocab(data);
    if (st.mode === 'match' && !st.matchRound.length) initReadingMatchRound(data);

    const modeTabsHtml = `
      <div class="trainer-mode-tabs">
        <button type="button" class="trainer-mode-btn ${st.mode === 'vocab' ? 'active' : ''}" data-r-mode="vocab">1. 语境识词快测</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'match' ? 'active' : ''}" data-r-mode="match">2. 同义替换速配</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'blind' ? 'active' : ''}" data-r-mode="blind">3. 长难句盲拆自测</button>
      </div>
    `;

    let bodyHtml = '';
    if (st.mode === 'vocab') {
      const cur = st.items[st.idx] || null;
      const sourceBar = `
        <div class="trainer-source-bar">
          <select class="filter-select" id="read-source-sel">
            <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>阅读分级词包（${modPacks.length} 组）</option>
            <option value="kb" ${st.source === 'kb' ? 'selected' : ''}>阅读核心词汇表 KB-R-*（${kbVocab.length} 词）</option>
            <option value="due" ${st.source === 'due' ? 'selected' : ''}>阅读待攻克队列（${getDueSrsList(data, 'reading').length} 词）</option>
          </select>
          ${st.source === 'pack' && modPacks.length ? `
            <select class="filter-select" id="read-pack-sel">
              ${modPacks.map(p => `<option value="${escapeHtml(p.id)}" ${st.packId === p.id ? 'selected' : ''}>${escapeHtml(p.tier)} · ${escapeHtml(p.part)} · ${escapeHtml(p.title)} (${p.items.length})</option>`).join('')}
            </select>
          ` : ''}
          <div class="speed-group" style="margin-left:auto;">
            <button type="button" class="speed-btn ${st.subMode === 'mcq' ? 'active' : ''}" data-r-sub="mcq">4 选 1 秒选</button>
            <button type="button" class="speed-btn ${st.subMode === 'flash' ? 'active' : ''}" data-r-sub="flash">极速翻卡秒认</button>
          </div>
        </div>
      `;

      if (!cur) {
        bodyHtml = sourceBar + `<div class="empty-state"><h3>当前词源暂无阅读词条</h3><p>切换其他词包或「阅读核心词汇表」即可开始快速识义训练。</p></div>`;
      } else {
        const isAnsweredMcq = st.subMode === 'mcq' && st.mcqPicked !== null;
        const mcqHtml = st.subMode === 'mcq' ? `
          <div class="mcq-grid">
            ${st.mcqOptions.map((opt, oi) => {
              let cls = '';
              if (isAnsweredMcq) {
                if (opt.correct) cls = 'is-correct';
                else if (oi === st.mcqPicked) cls = 'is-wrong';
              }
              return `
                <button type="button" class="mcq-opt ${cls}" data-r-mcq="${oi}" ${isAnsweredMcq ? 'disabled' : ''}>
                  <span class="mcq-key">${oi + 1}</span>
                  <span>${escapeHtml(opt.text)}</span>
                </button>
              `;
            }).join('')}
          </div>
          ${isAnsweredMcq ? `
            <div class="flashcard-answer">
              <div style="font-size:13.5px;"><strong>完整释义：</strong>${escapeHtml(cur.m)}</div>
              ${cur.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 ${formatRich(cur.tip)}</div>` : ''}
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:6px;">
                <div class="srs-group">
                  <button type="button" class="srs-btn srs-1" data-r-srs="1">1 生疏</button>
                  <button type="button" class="srs-btn srs-2" data-r-srs="2">2 模糊</button>
                  <button type="button" class="srs-btn srs-3" data-r-srs="3">3 秒认</button>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="btn-read-next">下一词 (Enter) →</button>
              </div>
            </div>
          ` : ''}
        ` : `
          ${!st.flipped ? `
            <div style="text-align:center;padding:18px 0;">
              <button type="button" class="btn btn-primary" id="btn-read-flip">翻开释义（Space）</button>
            </div>
          ` : `
            <div class="flashcard-answer">
              <div style="font-size:15px;font-weight:600;color:var(--ink);">${escapeHtml(cur.m)}</div>
              ${cur.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 ${formatRich(cur.tip)}</div>` : ''}
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:8px;">
                <div class="srs-group">
                  <button type="button" class="srs-btn srs-1" data-r-srs="1">1 生疏 (0天)</button>
                  <button type="button" class="srs-btn srs-2" data-r-srs="2">2 模糊 (2天)</button>
                  <button type="button" class="srs-btn srs-3" data-r-srs="3">3 秒认 (7天)</button>
                </div>
                <button type="button" class="btn btn-sm" id="btn-read-next">跳过 →</button>
              </div>
            </div>
          `}
        `;

        bodyHtml = sourceBar + `
          <div class="trainer-stage">
            <div class="trainer-meta-row">
              <span>进度 ${st.idx + 1} / ${st.items.length}</span>
              <span>${cur.t ? (TIER_META[cur.t] ? TIER_META[cur.t].short : cur.t) : '阅读核心词'} · 仅考快速识义，不考默写</span>
            </div>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <div class="trainer-hero-word">${escapeHtml(cur.w)}</div>
              ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(cur.w)}">🔊 发音</button>` : ''}
              <span class="kind-pill ${cur.k === 'phrase' ? 'k-phrase' : ''}">${cur.k === 'phrase' ? '词组' : '单词'}</span>
            </div>
            ${mcqHtml}
          </div>
        `;
      }
    } else if (st.mode === 'match') {
      const doneRound = st.matchedIds.size >= st.matchRound.length && st.matchRound.length > 0;
      const rightMap = new Map(st.matchRound.map(r => [r.id, r]));
      bodyHtml = `
        <div class="trainer-source-bar">
          <span>左列为题干常见基础表达，右列为雅思原文高阶同义替换；依次点选一对完成速配！</span>
          <button type="button" class="btn btn-sm" id="btn-match-new" style="margin-left:auto;">换一组配对</button>
        </div>
        <div class="trainer-stage">
          <div class="trainer-meta-row">
            <span>已成功配对 <strong>${st.matchedIds.size} / ${st.matchRound.length}</strong></span>
            <span>误点次数：${st.matchErrors} · 词库共 ${st.matchPool.length} 对替换</span>
          </div>
          ${doneRound ? `
            <div class="diff-box is-ok">
              <strong>🎉 本组 ${st.matchRound.length} 组同义替换全部速配完成！</strong>
              <div><button type="button" class="btn btn-primary btn-sm" id="btn-match-next-round">再来一组同义替换 →</button></div>
            </div>
          ` : ''}
          <div class="match-board">
            <div class="match-col">
              <div class="match-col-label">题干常见基础词</div>
              ${st.matchRound.map(pair => {
                const matched = st.matchedIds.has(pair.id);
                const selected = st.selLeft === pair.id;
                const bad = st.mismatchPair && st.mismatchPair.left === pair.id;
                return `<button type="button" class="match-tile ${matched ? 'is-matched' : (bad ? 'is-mismatch' : (selected ? 'is-selected' : ''))}" data-match-left="${escapeHtml(pair.id)}" ${matched ? 'disabled' : ''}>${matched ? '✓ ' : ''}${escapeHtml(pair.left)}</button>`;
              }).join('')}
            </div>
            <div class="match-col">
              <div class="match-col-label">原文高阶同义替换</div>
              ${st.matchRightOrder.map(rid => {
                const pair = rightMap.get(rid);
                if (!pair) return '';
                const matched = st.matchedIds.has(pair.id);
                const selected = st.selRight === pair.id;
                const bad = st.mismatchPair && st.mismatchPair.right === pair.id;
                return `<button type="button" class="match-tile ${matched ? 'is-matched' : (bad ? 'is-mismatch' : (selected ? 'is-selected' : ''))}" data-match-right="${escapeHtml(pair.id)}" ${matched ? 'disabled' : ''}>${matched ? '✓ ' : ''}${escapeHtml(pair.right)}</button>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      // Mode 3: Long-Sentence Blind Anatomy Drill
      if (!readingNotes.length) {
        bodyHtml = `<div class="empty-state"><h3>暂无阅读长难句笔记</h3><p>导入含 <code>readingAnatomy</code> 的阅读笔记后，这里会自动生成长难句盲拆自测。</p></div>`;
      } else {
        if (st.blindIdx >= readingNotes.length) st.blindIdx = 0;
        const n = readingNotes[st.blindIdx];
        const ra = n.readingAnatomy;
        const hasPara = Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length;
        const rawText = hasPara
          ? ra.paragraphSentences.map(ps => `${ps.num} ${ps.text}`).join(' ')
          : (ra.rawPassage || n.prompt || '');
        const isMastered = data.masteredSet.has(n.id);

        bodyHtml = `
          <div class="trainer-source-bar">
            <span>当前句子：<strong>${escapeHtml(n.id)} · ${escapeHtml(n.title)}</strong>（${st.blindIdx + 1} / ${readingNotes.length}）</span>
            <div style="margin-left:auto;display:flex;gap:6px;">
              <button type="button" class="btn btn-sm" id="btn-blind-prev">← 上一句</button>
              <button type="button" class="btn btn-sm" id="btn-blind-next">下一句 →</button>
            </div>
          </div>
          <div class="trainer-stage">
            <div style="font-size:14.5px;font-weight:600;color:var(--ink);">${escapeHtml(n.prompt || '')}</div>
            ${!st.blindRevealed ? `
              <div style="padding:16px 18px;border-radius:var(--radius-sm);background:var(--paper);border:1px solid var(--line);font-family:var(--font-hero);font-size:15.5px;line-height:1.95;color:var(--ink);">
                <div class="mini-label">纯原文盲读区（先自行抓主谓宾主干、划出定语从句与指代目标）</div>
                <div>${escapeHtml(rawText)}</div>
              </div>
              <div style="text-align:center;">
                <button type="button" class="btn btn-primary" id="btn-blind-reveal">揭示彩色句法拆解与 ①②③④ 联动（Space）</button>
              </div>
            ` : `
              ${buildReadingAnatomyHtml(n)}
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:8px;">
                <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">${isMastered ? '✓ 已掌握本句' : '○ 标记掌握本句'}</button>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn btn-sm" id="btn-blind-hide">重新盲读</button>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-blind-next-2">下一句 →</button>
                </div>
              </div>
            `}
          </div>
        `;
      }
    }

    const kbdTips = st.mode === 'vocab'
      ? `<span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span><span class="kbd-key">4</span>选答案或评级</span><span><span class="kbd-key">Space</span>翻卡/朗读</span><span><span class="kbd-key">Enter</span>下一词</span>`
      : `<span><span class="kbd-key">Space</span>盲拆模式一键揭示彩色句法</span>`;

    return `
      ${renderTodayProgressBar(data, false, kbdTips)}
      <div class="trainer-shell">
        <div class="trainer-top-bar">
          <div>
            <strong style="font-size:16px;">📖 阅读 · Band 8.5 语境识词 & 同义速配</strong>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">专注快速再认词义、同义替换定位与长难句主干拆解——不考默写！</div>
          </div>
          ${modeTabsHtml}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function advanceReadingVocab(data) {
    const st = trainerState.reading;
    if (!st.items.length) return;
    st.idx = (st.idx + 1) % st.items.length;
    st.mcqPicked = null;
    st.flipped = false;
    st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(data));
    renderAll();
  }

  function pickReadingMcq(optIdx, data) {
    const st = trainerState.reading;
    const cur = st.items[st.idx];
    if (!cur || st.mcqPicked !== null) return;
    const opt = st.mcqOptions[optIdx];
    if (!opt) return;
    st.mcqPicked = optIdx;
    setSrsRating('reading', cur.w, cur.m, opt.correct ? 3 : 1, true, opt.correct);
    renderAll();
  }

  function bindReadingTrainer(container, data) {
    const st = trainerState.reading;
    container.querySelectorAll('[data-r-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.mode = btn.dataset.rMode;
        if (st.mode === 'vocab' && !st.items.length) initReadingVocab(data);
        if (st.mode === 'match' && !st.matchRound.length) initReadingMatchRound(data);
        renderAll();
      });
    });
    container.querySelectorAll('[data-r-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.subMode = btn.dataset.rSub;
        st.mcqPicked = null;
        st.flipped = false;
        st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(data));
        renderAll();
      });
    });

    const srcSel = document.getElementById('read-source-sel');
    if (srcSel) srcSel.addEventListener('change', () => {
      st.source = srcSel.value;
      initReadingVocab(data);
      renderAll();
    });
    const pkSel = document.getElementById('read-pack-sel');
    if (pkSel) pkSel.addEventListener('change', () => {
      st.packId = pkSel.value;
      initReadingVocab(data);
      renderAll();
    });

    container.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', () => speakEnglish(btn.dataset.speak, 1.0));
    });
    container.querySelectorAll('[data-r-mcq]').forEach(btn => {
      btn.addEventListener('click', () => pickReadingMcq(Number(btn.dataset.rMcq), data));
    });
    const flipBtn = document.getElementById('btn-read-flip');
    if (flipBtn) flipBtn.addEventListener('click', () => { st.flipped = true; renderAll(); });

    container.querySelectorAll('[data-r-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = st.items[st.idx];
        if (!cur) return;
        const lv = Number(btn.dataset.rSrs);
        const track = st.subMode === 'flash';
        setSrsRating('reading', cur.w, cur.m, lv, track);
        advanceReadingVocab(data);
      });
    });
    const nextBtn = document.getElementById('btn-read-next');
    if (nextBtn) nextBtn.addEventListener('click', () => advanceReadingVocab(data));

    // Match Mode bindings
    const tryMatch = () => {
      if (!st.selLeft || !st.selRight) return;
      if (st.selLeft === st.selRight) {
        st.matchedIds.add(st.selLeft);
        st.selLeft = null;
        st.selRight = null;
        st.mismatchPair = null;
        recordTodayActivity(true);
        renderAll();
      } else {
        st.mismatchPair = { left: st.selLeft, right: st.selRight };
        st.matchErrors += 1;
        recordTodayActivity(false);
        renderAll();
        setTimeout(() => {
          st.selLeft = null;
          st.selRight = null;
          st.mismatchPair = null;
          if (currentModule === 'reading' && currentView === 'train' && st.mode === 'match') renderAll();
        }, 650);
      }
    };
    container.querySelectorAll('[data-match-left]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.mismatchPair = null;
        st.selLeft = btn.dataset.matchLeft;
        if (st.selRight) tryMatch();
        else renderAll();
      });
    });
    container.querySelectorAll('[data-match-right]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.mismatchPair = null;
        st.selRight = btn.dataset.matchRight;
        if (st.selLeft) tryMatch();
        else renderAll();
      });
    });
    const newMatchBtn = document.getElementById('btn-match-new');
    if (newMatchBtn) newMatchBtn.addEventListener('click', () => { initReadingMatchRound(data); renderAll(); });
    const nextRoundBtn = document.getElementById('btn-match-next-round');
    if (nextRoundBtn) nextRoundBtn.addEventListener('click', () => { initReadingMatchRound(data); renderAll(); });

    // Blind Long-Sentence bindings
    const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
    const revBtn = document.getElementById('btn-blind-reveal');
    if (revBtn) revBtn.addEventListener('click', () => {
      st.blindRevealed = true;
      recordTodayActivity(true);
      renderAll();
    });
    const hideBtn = document.getElementById('btn-blind-hide');
    if (hideBtn) hideBtn.addEventListener('click', () => { st.blindRevealed = false; renderAll(); });
    const goBlind = delta => {
      if (!rNotes.length) return;
      st.blindIdx = (st.blindIdx + delta + rNotes.length) % rNotes.length;
      st.blindRevealed = false;
      renderAll();
    };
    const bp = document.getElementById('btn-blind-prev');
    if (bp) bp.addEventListener('click', () => goBlind(-1));
    const bn1 = document.getElementById('btn-blind-next');
    if (bn1) bn1.addEventListener('click', () => goBlind(1));
    const bn2 = document.getElementById('btn-blind-next-2');
    if (bn2) bn2.addEventListener('click', () => goBlind(1));
  }

  // =========================================================================
  // 3C. Writing Band 7.5+ Trainer (Collocation Typing + Side-by-Side Translation)
  // =========================================================================
  function extractWritingNoteCollocations(data) {
    const items = [];
    const seen = new Set();
    const addColloc = (phrase, cue, tip) => {
      const clean = String(phrase || '').replace(/\s*\([^)]*\)/g, '').replace(/\.\.\./g, '').trim();
      if (!clean || clean.length < 3 || !/[a-zA-Z]/.test(clean) || /[\u4e00-\u9fff]/.test(clean)) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ w: clean, m: cue || 'Task 2 高分学术搭配', tip: tip || '' });
    };

    data.notes.filter(n => n.module === 'writing').forEach(n => {
      (n.extensions || []).forEach(ext => {
        if (ext.muted) return;
        const val = String(ext.val || '');
        const backticks = val.match(/`([^`]+)`/g) || [];
        const highlights = val.match(/==([^=]+)==/g) || [];
        [...backticks, ...highlights].forEach(tok => {
          const inner = tok.replace(/[`=]/g, '').trim();
          addColloc(inner, `${ext.key}（出自 ${n.id}）`, `原题主题：${n.title}`);
        });
      });
      (n.writingVersions || []).forEach(v => {
        const noteStr = String(v.note || '');
        const bts = noteStr.match(/`([^`]+)`/g) || [];
        bts.forEach(tok => {
          const inner = tok.replace(/`/g, '').trim();
          if (inner.includes(' ')) addColloc(inner, `${n.title} · 范文核心词块`, stripRich(v.note));
        });
      });
    });
    return items;
  }

  function initWritingCollocations(data) {
    const st = trainerState.writing;
    const modPacks = data.packs.filter(p => p.module === 'writing');
    if (st.source === 'pack' && !modPacks.length) st.source = 'notes';
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let list = [];
    if (st.source === 'pack') {
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        list = (pk.items || []).map(it => ({ w: it.w, m: it.m, tip: it.tip || '' }));
      }
    } else if (st.source === 'notes') {
      list = extractWritingNoteCollocations(data);
      if (!list.length) list = WRITING_STARTER_COLLOCATIONS.map(it => ({ ...it }));
    } else if (st.source === 'due') {
      list = getDueSrsList(data, 'writing').map(e => ({ w: e.w, m: e.m || '写作待攻克搭配', tip: '' }));
    }

    st.items = list;
    st.idx = 0;
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.showHint = false;
  }

  function renderWritingTrainer(data) {
    const st = trainerState.writing;
    const modPacks = data.packs.filter(p => p.module === 'writing');
    const noteCollocs = extractWritingNoteCollocations(data);
    const transNotes = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
    const activeTransPool = transNotes.length ? transNotes : WRITING_TRANSLATION_FALLBACK;

    if (st.mode === 'collocation' && !st.items.length) initWritingCollocations(data);

    const modeTabsHtml = `
      <div class="trainer-mode-tabs">
        <button type="button" class="trainer-mode-btn ${st.mode === 'collocation' ? 'active' : ''}" data-w-mode="collocation">1. 核心搭配手敲拼写</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'translation' ? 'active' : ''}" data-w-mode="translation">2. 中译英全句手敲对照</button>
      </div>
    `;

    let bodyHtml = '';
    if (st.mode === 'collocation') {
      const cur = st.items[st.idx] || null;
      const sourceBar = `
        <div class="trainer-source-bar">
          <select class="filter-select" id="write-source-sel">
            <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>写作分级词包（${modPacks.length} 组）</option>
            <option value="notes" ${st.source === 'notes' ? 'selected' : ''}>范文自动抽取高分搭配（${noteCollocs.length} 条）</option>
            <option value="due" ${st.source === 'due' ? 'selected' : ''}>写作待攻克队列（${getDueSrsList(data, 'writing').length} 条）</option>
          </select>
          ${st.source === 'pack' && modPacks.length ? `
            <select class="filter-select" id="write-pack-sel">
              ${modPacks.map(p => `<option value="${escapeHtml(p.id)}" ${st.packId === p.id ? 'selected' : ''}>${escapeHtml(p.tier)} · ${escapeHtml(p.part)} · ${escapeHtml(p.title)} (${p.items.length})</option>`).join('')}
            </select>
          ` : ''}
          <button type="button" class="btn btn-sm" id="btn-write-shuffle" style="margin-left:auto;">随机洗牌</button>
        </div>
      `;

      if (!cur) {
        bodyHtml = sourceBar + `<div class="empty-state"><h3>当前词源暂无写作搭配</h3><p>切换写作分级词包或「范文自动抽取高分搭配」即可开始手敲拼写训练。</p></div>`;
      } else {
        const wordCount = cur.w.trim().split(/\s+/).length;
        bodyHtml = sourceBar + `
          <div class="trainer-stage">
            <div class="trainer-meta-row">
              <span>进度 ${st.idx + 1} / ${st.items.length}</span>
              <span>精确核对拼写与介词搭配 · 共 ${wordCount} 个词</span>
            </div>
            <div style="font-size:16.5px;font-weight:700;color:var(--ink);line-height:1.6;">
              中文提示：${escapeHtml(cur.m)}
            </div>
            ${st.showHint ? `<div style="font-family:var(--font-mono);font-size:14.5px;color:var(--accent-deep);background:var(--accent-bg);padding:8px 12px;border-radius:8px;border:1px solid var(--accent-border);">首字母线索：${escapeHtml(makeClozeHint(cur.w))}</div>` : ''}

            <div class="spell-input-row">
              <input type="text" class="spell-input ${st.checked ? (st.lastOk ? 'is-ok' : 'is-bad') : ''}" id="write-cloze-input"
                value="${escapeHtml(st.lastInput)}" autocomplete="off" spellcheck="false"
                placeholder="手敲对应的英文核心搭配或高分词（注意介词与单复数）..." ${st.checked ? 'readonly' : ''}>
              ${!st.checked ? `
                <button type="button" class="btn btn-primary" id="btn-write-check">核对搭配 (Enter)</button>
                <button type="button" class="btn" id="btn-write-hint">首字母提示</button>
                <button type="button" class="btn" id="btn-write-giveup">看答案</button>
              ` : ''}
            </div>

            ${st.checked ? `
              <div class="diff-box ${st.lastOk ? 'is-ok' : 'is-bad'}">
                <strong style="font-size:13.5px;color:${st.lastOk ? 'var(--accent-deep)' : 'var(--clay)'};">
                  ${st.lastOk ? '✓ 搭配拼写与介词完全精准！' : '✗ 存在拼写或介词差异（红=误拼/多词，琥珀=漏词）：'}
                </strong>
                <div class="diff-chars" style="font-size:16px;">${buildWordDiffHtml(st.lastInput, cur.w)}</div>
                <div style="font-size:13.5px;">
                  <strong>标准高分表达：</strong><span class="good-chip">${escapeHtml(cur.w)}</span>
                  ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(cur.w)}" style="margin-left:8px;">🔊 朗读</button>` : ''}
                </div>
                ${cur.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 ${formatRich(cur.tip)}</div>` : ''}
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
                  <div class="srs-group">
                    <button type="button" class="srs-btn srs-1" data-w-srs="1">1 生疏 (0天)</button>
                    <button type="button" class="srs-btn srs-2" data-w-srs="2">2 模糊 (2天)</button>
                    <button type="button" class="srs-btn srs-3" data-w-srs="3">3 牢记 (7天)</button>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-write-next">下一题 (Enter) →</button>
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }
    } else {
      // Mode 2: Full-Sentence Chinese -> English Translation + Side-by-Side Comparison
      if (st.transIdx >= activeTransPool.length) st.transIdx = 0;
      const curNote = activeTransPool[st.transIdx];
      const wc = st.transDraft.trim() ? st.transDraft.trim().split(/\s+/).length : 0;
      const isMastered = data.masteredSet.has(curNote.id);
      const hintChips = (curNote.extensions || []).filter(e => !e.muted).map(e => `${e.key}：${formatRich(e.val)}`);

      bodyHtml = `
        <div class="trainer-source-bar">
          <span>题库：<strong>${escapeHtml(curNote.id)} · ${escapeHtml(curNote.title)}</strong>（${st.transIdx + 1} / ${activeTransPool.length}）</span>
          <div style="margin-left:auto;display:flex;gap:6px;">
            <button type="button" class="btn btn-sm" id="btn-trans-prev">← 上一题</button>
            <button type="button" class="btn btn-sm" id="btn-trans-next">下一题 →</button>
          </div>
        </div>
        <div class="trainer-stage">
          <div style="font-size:16px;font-weight:700;color:var(--ink);line-height:1.7;">
            ${escapeHtml(curNote.prompt)}
          </div>
          ${st.transShowHint && hintChips.length ? `
            <div style="padding:10px 14px;border-radius:8px;background:var(--paper);border:1px dashed var(--accent-border);font-size:12.8px;display:flex;flex-direction:column;gap:4px;">
              ${hintChips.map(h => `<div>${h}</div>`).join('')}
            </div>
          ` : ''}
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:12px;color:var(--ink-faint);">
              <span>手敲完整英文句（注重主动/被动语态与高分学术搭配）</span>
              <span id="write-word-count" style="font-variant-numeric:tabular-nums;">当前词数：${wc} words</span>
            </div>
            <textarea class="trans-box" id="write-trans-input" placeholder="在这里写出你的英文翻译...">${escapeHtml(st.transDraft)}</textarea>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary" id="btn-trans-reveal">${st.transRevealed ? '刷新对照视图' : '完成作答 · 展开 Band 8.0+ 对照'}</button>
            ${hintChips.length ? `<button type="button" class="btn btn-sm" id="btn-trans-hint">${st.transShowHint ? '隐藏关键词提示' : '查看高分关键词提示'}</button>` : ''}
            <button type="button" class="btn btn-sm" id="btn-trans-clear">清空重写</button>
          </div>

          ${st.transRevealed ? `
            <div class="compare-grid">
              <div class="compare-col">
                <div class="mini-label">我的手写译文</div>
                <div style="font-family:var(--font-en);font-size:15px;line-height:1.75;color:var(--ink);white-space:pre-wrap;">${escapeHtml(st.transDraft.trim() || '（尚未输入，可直接对照右侧范式精读）')}</div>
                ${curNote.baseline ? `<div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--line-soft);font-size:12.5px;color:var(--ink-muted);"><strong>保底参考：</strong>${escapeHtml(curNote.baseline)}</div>` : ''}
              </div>
              <div class="compare-col is-model">
                <div class="band8-kicker">BAND 8.0+ 学术书面范式</div>
                ${(curNote.writingVersions || []).map(v => `
                  <div class="ver-entry">
                    ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
                    <div class="en-hero" style="font-size:15.5px;">${escapeHtml(v.text)}</div>
                    ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
            ${transNotes.length ? `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(curNote.id)}">${isMastered ? '✓ 已掌握本句' : '○ 标记掌握本句'}</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-trans-next-2">下一题 →</button>
              </div>
            ` : ''}
          ` : ''}
        </div>
      `;
    }

    const kbdTips = st.mode === 'collocation'
      ? `<span><span class="kbd-key">Enter</span>核对搭配 / 下一题</span><span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>艾宾浩斯评级</span>`
      : `<span>先独立完成英文翻译，再对照 Band 8.0+ 学术范式复盘差距</span>`;

    return `
      ${renderTodayProgressBar(data, false, kbdTips)}
      <div class="trainer-shell">
        <div class="trainer-top-bar">
          <div>
            <strong style="font-size:16px;">✍️ 写作 · Band 7.5+ 搭配手敲 & 中译英实战</strong>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">打磨学术搭配介词与拼写精确度，强化汉译英全句输出能力</div>
          </div>
          ${modeTabsHtml}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function submitWritingColloc(forceGiveUp) {
    const st = trainerState.writing;
    const cur = st.items[st.idx];
    if (!cur || st.checked) return;
    const inp = document.getElementById('write-cloze-input');
    const val = forceGiveUp ? '' : (inp ? inp.value.trim() : '');
    if (!forceGiveUp && !val) { showToast('请先输入英文搭配，或点击「首字母提示」'); return; }
    const res = forceGiveUp ? { ok: false } : checkSpellingMatch(val, cur.w);
    st.lastInput = val;
    st.lastOk = res.ok;
    st.checked = true;
    setSrsRating('writing', cur.w, cur.m, res.ok ? 3 : 1, true, res.ok);
    renderAll();
  }

  function advanceWritingColloc() {
    const st = trainerState.writing;
    if (!st.items.length) return;
    st.idx = (st.idx + 1) % st.items.length;
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.showHint = false;
    renderAll();
    const inp = document.getElementById('write-cloze-input');
    if (inp) inp.focus();
  }

  function bindWritingTrainer(container, data) {
    const st = trainerState.writing;
    container.querySelectorAll('[data-w-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.mode = btn.dataset.wMode;
        if (st.mode === 'collocation' && !st.items.length) initWritingCollocations(data);
        renderAll();
      });
    });

    const srcSel = document.getElementById('write-source-sel');
    if (srcSel) srcSel.addEventListener('change', () => { st.source = srcSel.value; initWritingCollocations(data); renderAll(); });
    const pkSel = document.getElementById('write-pack-sel');
    if (pkSel) pkSel.addEventListener('change', () => { st.packId = pkSel.value; initWritingCollocations(data); renderAll(); });
    const shufBtn = document.getElementById('btn-write-shuffle');
    if (shufBtn) shufBtn.addEventListener('click', () => {
      st.items = shuffleArray(st.items);
      st.idx = 0; st.checked = false; st.lastInput = ''; st.showHint = false;
      renderAll();
    });

    const inp = document.getElementById('write-cloze-input');
    if (inp) {
      if (!st.checked) setTimeout(() => { try { inp.focus(); } catch (e) {} }, 20);
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (st.checked) advanceWritingColloc();
          else submitWritingColloc(false);
        }
      });
    }
    const chkBtn = document.getElementById('btn-write-check');
    if (chkBtn) chkBtn.addEventListener('click', () => submitWritingColloc(false));
    const hintBtn = document.getElementById('btn-write-hint');
    if (hintBtn) hintBtn.addEventListener('click', () => { st.showHint = true; renderAll(); });
    const giveBtn = document.getElementById('btn-write-giveup');
    if (giveBtn) giveBtn.addEventListener('click', () => submitWritingColloc(true));
    const nextBtn = document.getElementById('btn-write-next');
    if (nextBtn) nextBtn.addEventListener('click', advanceWritingColloc);

    container.querySelectorAll('[data-w-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cur = st.items[st.idx];
        if (!cur) return;
        setSrsRating('writing', cur.w, cur.m, Number(btn.dataset.wSrs), false);
        advanceWritingColloc();
      });
    });
    container.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', () => speakEnglish(btn.dataset.speak, 1.0));
    });

    // Translation Mode bindings
    const transBox = document.getElementById('write-trans-input');
    if (transBox) {
      transBox.addEventListener('input', () => {
        st.transDraft = transBox.value;
        const wcEl = document.getElementById('write-word-count');
        const wc = st.transDraft.trim() ? st.transDraft.trim().split(/\s+/).length : 0;
        if (wcEl) wcEl.textContent = `当前词数：${wc} words`;
      });
    }
    const revBtn = document.getElementById('btn-trans-reveal');
    if (revBtn) revBtn.addEventListener('click', () => {
      if (!st.transRevealed) recordTodayActivity(true);
      st.transRevealed = true;
      renderAll();
    });
    const tHintBtn = document.getElementById('btn-trans-hint');
    if (tHintBtn) tHintBtn.addEventListener('click', () => { st.transShowHint = !st.transShowHint; renderAll(); });
    const tClearBtn = document.getElementById('btn-trans-clear');
    if (tClearBtn) tClearBtn.addEventListener('click', () => { st.transDraft = ''; st.transRevealed = false; renderAll(); });

    const tPool = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
    const activeLen = tPool.length || WRITING_TRANSLATION_FALLBACK.length;
    const goTrans = delta => {
      st.transIdx = (st.transIdx + delta + activeLen) % activeLen;
      st.transDraft = '';
      st.transRevealed = false;
      st.transShowHint = false;
      renderAll();
    };
    const tp = document.getElementById('btn-trans-prev');
    if (tp) tp.addEventListener('click', () => goTrans(-1));
    const tn1 = document.getElementById('btn-trans-next');
    if (tn1) tn1.addEventListener('click', () => goTrans(1));
    const tn2 = document.getElementById('btn-trans-next-2');
    if (tn2) tn2.addEventListener('click', () => goTrans(1));
  }

  // =========================================================================
  // 3D. Speaking Band 7.5+ Trainer (Timer + Phrase Chips + Local Mic Recorder)
  // =========================================================================
  function getSpeakingCuePool(data) {
    const userCards = data.notes.filter(n => n.module === 'speaking').map(n => ({
      id: n.id,
      part: (n.speakingCard && n.speakingCard.part) || n.source || 'Speaking 话题卡',
      title: n.title,
      prompt: n.prompt,
      cuePoints: (n.speakingCard && n.speakingCard.cuePoints) || [],
      versions: (n.speakingCard && n.speakingCard.versions) || n.writingVersions || [],
      idioms: (n.speakingCard && n.speakingCard.idioms) || [],
      pronunciationTips: (n.speakingCard && n.speakingCard.pronunciationTips) || [],
      isStarter: false
    }));
    if (!userCards.length || trainerState.speaking.includeStarters) {
      return [...userCards, ...SPEAKING_STARTER_CARDS.map(c => ({ ...c, isStarter: true }))];
    }
    return userCards;
  }

  function drawSpeakingPhrases(data) {
    const st = trainerState.speaking;
    const modPacks = data.packs.filter(p => p.module === 'speaking');
    if (modPacks.length && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks[0].id;
    }
    let pool = [];
    if (st.packId) {
      const pk = modPacks.find(p => p.id === st.packId);
      if (pk && pk.items && pk.items.length) pool = pk.items.map(it => ({ w: it.w, m: it.m }));
    }
    if (pool.length < 4) {
      data.notes.filter(n => n.module === 'speaking' && n.speakingCard && n.speakingCard.idioms).forEach(n => {
        n.speakingCard.idioms.forEach(id => pool.push({ w: id.phrase, m: id.meaning }));
      });
    }
    if (pool.length < 4) {
      SPEAKING_STARTER_CHUNKS.forEach(c => pool.push({ w: c.w, m: c.m }));
    }
    st.activePhrases = shuffleArray(pool).slice(0, 4);
    st.usedPhrases = new Set();
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function renderSpeakingTrainer(data) {
    const st = trainerState.speaking;
    const modPacks = data.packs.filter(p => p.module === 'speaking');
    const cards = getSpeakingCuePool(data);
    if (st.cardIdx >= cards.length) st.cardIdx = 0;
    const card = cards[st.cardIdx];
    if (!st.activePhrases.length) drawSpeakingPhrases(data);

    const timerPct = Math.max(0, Math.round((st.timerLeft / Math.max(1, st.timerPreset)) * 100));
    const usedCnt = st.activePhrases.filter(p => st.usedPhrases.has(p.w)).length;
    const hasUserCards = data.notes.some(n => n.module === 'speaking');

    const recorderHtml = supportsMic ? `
      <div class="recorder-box">
        <div class="recorder-head">
          <strong style="font-size:13.5px;">🎙️ 本地口语录音与回放</strong>
          <span class="rec-privacy-tag">🔒 纯本地浏览器录音 · 零上传</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          ${!st.isRecording
            ? `<button type="button" class="btn btn-primary btn-sm" id="btn-rec-start">🎙️ 开始录音</button>`
            : `<button type="button" class="btn btn-sm" id="btn-rec-stop" style="border-color:var(--clay);background:var(--clay-bg);color:var(--clay);"><span class="rec-live-dot"></span>停止录音 (${formatTimer(st.recSeconds)})</button>`}
          ${st.recAudioUrl ? `
            <button type="button" class="btn btn-sm" id="btn-rec-clear">删除重录</button>
            <a class="btn btn-sm" href="${escapeHtml(st.recAudioUrl)}" download="ielts-speaking-practice.webm" style="text-decoration:none;">保存音频</a>
          ` : ''}
        </div>
        ${st.recError ? `<div class="rec-fallback">${escapeHtml(st.recError)}</div>` : ''}
        ${st.recAudioUrl ? `<audio id="speak-rec-audio" controls src="${escapeHtml(st.recAudioUrl)}"></audio>` : `<div style="font-size:12px;color:var(--ink-faint);">录完即可即时回放，自查流利度停顿、过去式尾音与目标词块自然度。</div>`}
      </div>
    ` : `
      <div class="recorder-box">
        <div class="recorder-head">
          <strong style="font-size:13.5px;">🎙️ 本地口语录音</strong>
          <span class="rec-privacy-tag">当前环境不可用</span>
        </div>
        <div class="rec-fallback">当前浏览器或运行环境暂不支持 <code>MediaRecorder</code> 麦克风录音（例如未授权麦克风或非安全上下文）。你仍可完整使用右侧考场倒计时与目标词块主动调用打卡！</div>
      </div>
    `;

    return `
      ${renderTodayProgressBar(data, false, '<span>先按考场时间计时开口，在回答中主动用出下方目标词块并点击打卡！</span>')}
      <div class="trainer-shell">
        <div class="trainer-top-bar">
          <div>
            <strong style="font-size:16px;">🗣️ 口语 · Band 7.5+ 计时开口 & 词块调用</strong>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">1 分钟准备 / 2 分钟独白倒计时 + 目标词块打卡 + 纯本地录音即时复盘</div>
          </div>
          ${hasUserCards ? `
            <button type="button" class="mode-pill ${st.includeStarters ? 'active' : ''}" id="btn-speak-toggle-starters">
              ${st.includeStarters ? '已含内置 Part 1/2/3 起步卡' : '+ 加入内置 Part 1/2/3 起步卡'}
            </button>
          ` : `<span class="pack-tier-tag t-T1">已自动载入内置 Part 1 / 2 / 3 起步卡</span>`}
        </div>

        <div class="trainer-source-bar">
          <select class="filter-select" id="speak-card-sel" style="max-width:100%;">
            ${cards.map((c, ci) => `<option value="${ci}" ${ci === st.cardIdx ? 'selected' : ''}>${escapeHtml(c.id)} · ${escapeHtml(c.title)}</option>`).join('')}
          </select>
          ${modPacks.length ? `
            <select class="filter-select" id="speak-pack-sel">
              ${modPacks.map(p => `<option value="${escapeHtml(p.id)}" ${st.packId === p.id ? 'selected' : ''}>词块库：${escapeHtml(p.tier)} · ${escapeHtml(p.part)} (${p.items.length})</option>`).join('')}
            </select>
          ` : ''}
        </div>

        <div class="speaking-trainer-grid">
          <div style="display:flex;flex-direction:column;gap:14px;">
            <div class="cue-card-box" style="background:var(--canvas);">
              <div class="mini-label">${escapeHtml(card.part)}</div>
              <div style="font-size:16px;font-weight:700;color:var(--ink);margin:4px 0 8px;">${escapeHtml(card.prompt || card.title)}</div>
              ${(card.cuePoints && card.cuePoints.length) ? `
                <ul class="cue-list">
                  ${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}
                </ul>
              ` : ''}
            </div>

            <div class="cue-card-box" style="background:var(--paper);">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div>
                  <strong style="font-size:13.5px;">🎯 目标词块调用打卡（已用出 ${usedCnt} / ${st.activePhrases.length}）</strong>
                  <div style="font-size:11.5px;color:var(--ink-faint);">开口说到某个词块时顺手点亮它，逼自己把被动词变为主动口语！</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-sm" id="btn-speak-toggle-cn">${st.showPhraseCn ? '隐去中文' : '显示中文'}</button>
                  <button type="button" class="btn btn-sm" id="btn-speak-draw">换一批词块</button>
                </div>
              </div>
              <div class="phrase-chip-grid">
                ${st.activePhrases.map(ph => {
                  const used = st.usedPhrases.has(ph.w);
                  return `
                    <button type="button" class="phrase-chip ${used ? 'is-used' : ''}" data-use-phrase="${escapeHtml(ph.w)}" data-use-m="${escapeHtml(ph.m)}">
                      <span class="phrase-chip-en">${used ? '✓ ' : '○ '}${escapeHtml(ph.w)}</span>
                      ${st.showPhraseCn ? `<span class="phrase-chip-cn">${escapeHtml(ph.m)}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            ${recorderHtml}
          </div>

          <div class="timer-box">
            <div class="mini-label" style="margin-bottom:0;">考场计时器</div>
            <div class="speed-group" style="width:100%;">
              <button type="button" class="speed-btn ${st.timerPreset === 60 ? 'active' : ''}" data-timer-preset="60" style="flex:1;">1 分钟准备</button>
              <button type="button" class="speed-btn ${st.timerPreset === 120 ? 'active' : ''}" data-timer-preset="120" style="flex:1;">2 分钟独白</button>
              <button type="button" class="speed-btn ${st.timerPreset === 45 ? 'active' : ''}" data-timer-preset="45" style="flex:1;">45 秒精答</button>
            </div>
            <div class="timer-display ${st.timerLeft <= 15 && st.timerLeft > 0 ? 'is-warn' : ''}" id="speak-timer-display">${formatTimer(st.timerLeft)}</div>
            <div class="progress-track"><div class="progress-fill" id="speak-timer-fill" style="width:${timerPct}%"></div></div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" id="btn-timer-toggle">${st.timerRunning ? '暂停计时' : '开始计时'}</button>
              <button type="button" class="btn" id="btn-timer-reset">重置</button>
            </div>
          </div>
        </div>

        ${(card.versions && card.versions.length) ? `
          <details class="review-drawer">
            <summary class="review-summary">
              <span class="review-summary-left">
                <span class="review-chevron">▸</span>
                <span>查看 Band 8.0+ 口语范答、加分词块与发音节奏提示</span>
              </span>
              <span>展开 / 收起</span>
            </summary>
            <div class="review-drawer-body">
              <div class="speaking-box">
                <div class="band8-kicker">BAND 8.0+ 地道口语范式</div>
                ${card.versions.map(v => `
                  <div class="ver-entry">
                    ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
                    <div class="en-hero" style="font-size:15.5px;">${escapeHtml(v.text)}</div>
                    ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
              ${(card.pronunciationTips && card.pronunciationTips.length) ? `
                <ul class="ra-steps">
                  ${card.pronunciationTips.map(tip => `<li class="ra-step-item">${formatRich(tip)}</li>`).join('')}
                </ul>
              ` : ''}
            </div>
          </details>
        ` : ''}
      </div>
    `;
  }

  function updateSpeakingTimerDom() {
    const st = trainerState.speaking;
    const disp = document.getElementById('speak-timer-display');
    const fill = document.getElementById('speak-timer-fill');
    if (disp) {
      disp.textContent = formatTimer(st.timerLeft);
      disp.classList.toggle('is-warn', st.timerLeft <= 15 && st.timerLeft > 0);
    }
    if (fill) {
      const pct = Math.max(0, Math.round((st.timerLeft / Math.max(1, st.timerPreset)) * 100));
      fill.style.width = pct + '%';
    }
  }

  function bindSpeakingTrainer(container, data) {
    const st = trainerState.speaking;
    const starterBtn = document.getElementById('btn-speak-toggle-starters');
    if (starterBtn) starterBtn.addEventListener('click', () => {
      st.includeStarters = !st.includeStarters;
      st.cardIdx = 0;
      renderAll();
    });
    const cardSel = document.getElementById('speak-card-sel');
    if (cardSel) cardSel.addEventListener('change', () => {
      st.cardIdx = Number(cardSel.value);
      renderAll();
    });
    const packSel = document.getElementById('speak-pack-sel');
    if (packSel) packSel.addEventListener('change', () => {
      st.packId = packSel.value;
      drawSpeakingPhrases(data);
      renderAll();
    });
    const drawBtn = document.getElementById('btn-speak-draw');
    if (drawBtn) drawBtn.addEventListener('click', () => { drawSpeakingPhrases(data); renderAll(); });
    const cnBtn = document.getElementById('btn-speak-toggle-cn');
    if (cnBtn) cnBtn.addEventListener('click', () => { st.showPhraseCn = !st.showPhraseCn; renderAll(); });

    container.querySelectorAll('[data-use-phrase]').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = btn.dataset.usePhrase;
        const m = btn.dataset.useM || '';
        if (st.usedPhrases.has(w)) {
          st.usedPhrases.delete(w);
        } else {
          st.usedPhrases.add(w);
          setSrsRating('speaking', w, m, 3, true, true);
          showToast(`已成功调用词块「${w}」！`);
        }
        renderAll();
      });
    });

    // Timer controls (updates DOM directly without tearing down audio/recorder)
    container.querySelectorAll('[data-timer-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.timerHandle) { clearInterval(st.timerHandle); st.timerHandle = null; }
        st.timerRunning = false;
        st.timerPreset = Number(btn.dataset.timerPreset);
        st.timerLeft = st.timerPreset;
        renderAll();
      });
    });

    const toggleTimerBtn = document.getElementById('btn-timer-toggle');
    if (toggleTimerBtn) {
      toggleTimerBtn.addEventListener('click', () => {
        if (st.timerRunning) {
          clearInterval(st.timerHandle);
          st.timerHandle = null;
          st.timerRunning = false;
          toggleTimerBtn.textContent = '继续计时';
        } else {
          if (st.timerLeft <= 0) st.timerLeft = st.timerPreset;
          st.timerRunning = true;
          toggleTimerBtn.textContent = '暂停计时';
          st.timerHandle = setInterval(() => {
            st.timerLeft = Math.max(0, st.timerLeft - 1);
            updateSpeakingTimerDom();
            if (st.timerLeft <= 0) {
              clearInterval(st.timerHandle);
              st.timerHandle = null;
              st.timerRunning = false;
              const tb = document.getElementById('btn-timer-toggle');
              if (tb) tb.textContent = '开始计时';
              showToast('⏱️ 倒计时结束！干得漂亮！');
            }
          }, 1000);
        }
      });
    }
    const resetTimerBtn = document.getElementById('btn-timer-reset');
    if (resetTimerBtn) {
      resetTimerBtn.addEventListener('click', () => {
        if (st.timerHandle) { clearInterval(st.timerHandle); st.timerHandle = null; }
        st.timerRunning = false;
        st.timerLeft = st.timerPreset;
        updateSpeakingTimerDom();
        const tb = document.getElementById('btn-timer-toggle');
        if (tb) tb.textContent = '开始计时';
      });
    }

    // Local Browser MediaRecorder (zero upload, graceful error handling)
    const startRecBtn = document.getElementById('btn-rec-start');
    if (startRecBtn) {
      startRecBtn.addEventListener('click', async () => {
        st.recError = '';
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mr = new MediaRecorder(stream);
          st.mediaStream = stream;
          st.mediaRecorder = mr;
          st.recChunks = [];
          st.recSeconds = 0;
          st.isRecording = true;

          mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) st.recChunks.push(ev.data); };
          mr.onstop = () => {
            if (st.recTimerHandle) { clearInterval(st.recTimerHandle); st.recTimerHandle = null; }
            if (st.mediaStream) {
              try { st.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
              st.mediaStream = null;
            }
            st.isRecording = false;
            if (st.recChunks.length) {
              if (st.recAudioUrl) URL.revokeObjectURL(st.recAudioUrl);
              const blob = new Blob(st.recChunks, { type: mr.mimeType || 'audio/webm' });
              st.recAudioUrl = URL.createObjectURL(blob);
              recordTodayActivity(true);
            }
            if (currentModule === 'speaking' && currentView === 'train') renderAll();
          };
          mr.start();
          st.recTimerHandle = setInterval(() => {
            st.recSeconds += 1;
            const sb = document.getElementById('btn-rec-stop');
            if (sb) sb.innerHTML = `<span class="rec-live-dot"></span>停止录音 (${formatTimer(st.recSeconds)})`;
          }, 1000);
          renderAll();
        } catch (err) {
          st.isRecording = false;
          st.recError = '无法访问麦克风（未授权或未检测到麦克风设备）。你仍可继续使用计时器与词块打卡！';
          renderAll();
        }
      });
    }
    const stopRecBtn = document.getElementById('btn-rec-stop');
    if (stopRecBtn) {
      stopRecBtn.addEventListener('click', () => {
        if (st.mediaRecorder && st.mediaRecorder.state !== 'inactive') {
          try { st.mediaRecorder.stop(); } catch (e) {}
        }
      });
    }
    const clearRecBtn = document.getElementById('btn-rec-clear');
    if (clearRecBtn) {
      clearRecBtn.addEventListener('click', () => {
        if (st.recAudioUrl) { URL.revokeObjectURL(st.recAudioUrl); st.recAudioUrl = null; }
        st.recError = '';
        renderAll();
      });
    }
  }

  // =========================================================================
  // 4. Reusable Reading Anatomy Builder + Note Cards (with Compact / Edit / Delete)
  // =========================================================================
  function buildReadingAnatomyHtml(n) {
    const ra = n.readingAnatomy || null;
    if (!ra) return '';

    const renderSegs = segs => (segs || []).map(seg => {
      if (seg.role === 'plain') return escapeHtml(seg.text);
      const aAttr = (seg.anchors && seg.anchors.length) ? ` data-anchors="${escapeHtml(seg.anchors.join(','))}"` : '';
      const rAttr = (seg.refs && seg.refs.length) ? ` data-refs="${escapeHtml(seg.refs.join(','))}"` : '';
      const badgeBefore = seg.refBadge ? `<span class="ra-ref-badge">${escapeHtml(seg.refBadge)}</span>` : '';
      const numAfter = seg.anchorNum ? `<span class="ra-num" title="被修饰/被指代目标 ${escapeHtml(seg.anchorNum)}">${escapeHtml(seg.anchorNum)}</span>` : '';
      return `<span class="ra-tok ra-${escapeHtml(seg.role)}"${aAttr}${rAttr}>${badgeBefore}${escapeHtml(seg.text)}${numAfter}</span>`;
    }).join('');

    const qTypeText = ra.questionType || '';
    const qContext = `${qTypeText} ${n.source || ''} ${n.prompt || ''}`;
    const hasOptions = Array.isArray(ra.options) && ra.options.length;
    const isGapFill = /填空|summary|gap|completion|简答|short/i.test(qContext);
    const hasParagraphDrill = Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length && Array.isArray(ra.subQuestions) && ra.subQuestions.length;
    const stmtLabel = isGapFill ? '题干填空与词性定位' : (hasOptions ? '题干定位与选项考点' : '题干定位与考点对照');

    function renderAnatomyCore(item, boxKey, itemQType, itemStmtLabel) {
      const iAnsUpper = item.answer ? String(item.answer).trim().toUpperCase() : '';
      const iAnsCls = (iAnsUpper === 'FALSE' || iAnsUpper === 'NO')
        ? 'ans-false'
        : (iAnsUpper === 'NOT GIVEN' ? 'ans-ng' : '');
      const iHasOptions = Array.isArray(item.options) && item.options.length;

      const iRelationsHtml = (item.relations && item.relations.length) ? `
        <div class="ra-rel-box">
          <div class="ra-rel-header">
            <div class="mini-label" style="margin-bottom:0;">谁修饰谁 · 谁指代谁（悬停或点击任意一条，上方核心句同步高亮对应对象）</div>
            <span class="ra-rel-hint">绿色框 = 被修饰/指代目标 · 赭色框 = 修饰语/指代词</span>
          </div>
          <ul class="ra-rel-list">
            ${item.relations.map(rel => `
              <li class="ra-rel-item" data-rel-trigger="${escapeHtml(rel.id)}">
                <span class="ra-rel-badge">${escapeHtml(rel.num)} ${escapeHtml(rel.kind)}</span>
                <div>
                  <span style="font-family:var(--font-en);font-weight:600;color:var(--ochre);">${escapeHtml(rel.source)}</span>
                  <span class="ra-rel-arrow">→</span>
                  <span class="good-chip">${escapeHtml(rel.target)}</span>
                  <div style="margin-top:3px;font-size:12.5px;">${formatRich(rel.detail)}</div>
                </div>
              </li>
            `).join('')}
          </ul>
        </div>
      ` : '';

      const iOptionsHtml = iHasOptions ? `
        <div class="ra-options-box">
          <div class="mini-label">选项对照与干扰项排除（绿色为正确答案，弱化项为干扰排雷）</div>
          <ul class="ra-opt-list">
            ${item.options.map(opt => {
              const cls = opt.correct === true ? 'is-correct' : (opt.correct === false ? 'is-distractor' : '');
              return `
                <li class="ra-opt-item ${cls}">
                  <span class="ra-opt-key">${opt.correct === true ? '✓ ' : ''}${escapeHtml(opt.key)}</span>
                  <div>
                    <div class="ra-opt-text">${escapeHtml(opt.text)}</div>
                    ${opt.why ? `<div class="ra-opt-why">${formatRich(opt.why)}</div>` : ''}
                  </div>
                </li>
              `;
            }).join('')}
          </ul>
        </div>
      ` : '';

      return `
        <div class="reading-anatomy" data-ra-box="${escapeHtml(boxKey)}">
          <div class="ra-bar">
            <div class="ra-legend">
              ${itemQType ? `<span class="ra-qtype-badge">${escapeHtml(itemQType)}</span>` : ''}
              <span><span class="ra-dot" style="background:#3d6b52"></span>主语/核心</span>
              <span><span class="ra-dot" style="background:#3d6073"></span>谓语/动作</span>
              <span><span class="ra-dot" style="background:#745686"></span>宾语/表语</span>
              <span><span class="ra-dot" style="background:#b08a52"></span>定语/插入(先跳)</span>
              <span><span class="ra-dot" style="background:#8f9b92"></span>状语补充(先跳)</span>
              <span><span class="ra-dot" style="background:#9b4d45"></span>考点/干扰</span>
            </div>
            <button type="button" class="btn btn-sm" data-skeleton-btn="${escapeHtml(boxKey)}">一键隐去修饰，只看主干</button>
          </div>
          ${(item.passageSegments && item.passageSegments.length) ? `
            <div>
              <div class="mini-label">核心句彩色句法拆解（带 ①②③④ 修饰与指代标注）</div>
              <div class="ra-sentence">${renderSegs(item.passageSegments)}</div>
            </div>
          ` : ''}
          ${iRelationsHtml}
          ${(item.statementSegments && item.statementSegments.length) ? `
            <div style="padding-top:10px;border-top:1px solid var(--line);">
              <div class="mini-label">${itemStmtLabel}</div>
              <div class="ra-sentence">${renderSegs(item.statementSegments)}</div>
            </div>
          ` : ''}
          ${iOptionsHtml}
          ${(item.logicSummary || item.answer) ? `
            <div class="ra-logic-bar">
              <div>${formatRich(item.logicSummary || '')}</div>
              ${item.answer ? `<span class="ra-answer-badge ${iAnsCls}">答案：${escapeHtml(item.answer)}</span>` : ''}
            </div>
          ` : ''}
        </div>
        ${(item.steps && item.steps.length) ? `
          <ul class="ra-steps">
            ${item.steps.map(st => `<li class="ra-step-item ${st.kind === 'warn' ? 'ra-step-warn' : ''}">${formatRich(st.text)}</li>`).join('')}
          </ul>
        ` : ''}
      `;
    }

    function highlightParagraphText(text, terms) {
      let html = escapeHtml(text);
      if (!terms || !terms.length) return html;
      const sorted = [...terms].filter(Boolean).sort((a, b) => b.length - a.length);
      sorted.forEach(term => {
        const escTerm = escapeHtml(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        html = html.replace(new RegExp(`(${escTerm})`, 'gi'), '<mark class="ra-kw-mark">$1</mark>');
      });
      return html;
    }

    if (hasParagraphDrill) {
      const firstQ = ra.subQuestions[0];
      const firstTargets = new Set(firstQ.targetSentenceIds || []);
      const firstTerms = firstQ.highlightTerms || [];

      return `
        <div class="ra-drill-wrap" data-drill-card="${escapeHtml(n.id)}">
          <div class="ra-passage-box has-focus" data-passage-box="${escapeHtml(n.id)}">
            <div class="ra-passage-head">
              <div>
                <div class="mini-label" style="margin-bottom:2px;">完整原文段落 · 切换下方题目实时锁定对应核心句</div>
                ${ra.paragraphTitle ? `<div class="ra-passage-title">${escapeHtml(ra.paragraphTitle)}</div>` : ''}
              </div>
              ${qTypeText ? `<span class="ra-qtype-badge">${escapeHtml(qTypeText)}</span>` : ''}
            </div>
            <div class="ra-passage-body">
              ${ra.paragraphSentences.map(ps => {
                const isT = firstTargets.has(ps.id);
                const cls = isT ? 'is-target' : 'is-dim';
                const inner = isT ? highlightParagraphText(ps.text, firstTerms) : escapeHtml(ps.text);
                return `<span class="ra-psent ${cls}" data-psent-id="${escapeHtml(ps.id)}" data-raw-text="${escapeHtml(ps.text)}"><span class="ra-psent-num">${escapeHtml(ps.num)}</span><span class="ra-psent-text">${inner}</span></span> `;
              }).join('')}
            </div>
          </div>

          <div class="ra-qtabs" style="margin-top:14px;margin-bottom:14px;">
            ${ra.subQuestions.map((sq, idx) => `
              <button type="button" class="ra-qtab ${idx === 0 ? 'active' : ''}"
                data-qtab="${escapeHtml(sq.id)}"
                data-targets="${escapeHtml((sq.targetSentenceIds || []).join(','))}"
                data-terms="${escapeHtml(JSON.stringify(sq.highlightTerms || []))}">
                ${escapeHtml(sq.label)}${sq.targetSentenceIds && sq.targetSentenceIds.length ? ` · 锁定 ${escapeHtml(sq.targetSentenceIds.map(sid => {
                  const found = ra.paragraphSentences.find(p => p.id === sid);
                  return found ? found.num : sid;
                }).join(''))}` : ''}
              </button>
            `).join('')}
            <button type="button" class="btn btn-sm" data-qtab-all="1" style="margin-left:auto;">恢复整段无高亮</button>
          </div>

          ${ra.subQuestions.map((sq, idx) => `
            <div class="ra-qpanel ${idx === 0 ? '' : 'is-hidden'}" data-qpanel="${escapeHtml(sq.id)}">
              <div class="ra-step-block">
                <div class="ra-step-kicker">第 1 步 · 读题干，圈定定位词</div>
                <div style="font-family:var(--font-hero);font-size:14.5px;font-weight:600;color:var(--ink);">${escapeHtml(sq.question)}</div>
                ${(sq.keywords && sq.keywords.length) ? `
                  <div class="ra-kw-grid">
                    ${sq.keywords.map(kw => `
                      <div class="ra-kw-card">
                        <div><span class="good-chip">${escapeHtml(kw.word)}</span> <span style="color:var(--ink-faint);">→</span> <span style="font-family:var(--font-en);font-weight:600;color:var(--ochre);">${escapeHtml(kw.match)}</span></div>
                        ${kw.role ? `<span class="ra-kw-role">${escapeHtml(kw.role)}</span>` : ''}
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
              ${(sq.locateTrace && sq.locateTrace.length) ? `
                <div class="ra-step-block">
                  <div class="ra-step-kicker">第 2 步 · 回整段扫读，判断并锁定核心考察句</div>
                  <ul class="ra-trace-list">
                    ${sq.locateTrace.map(line => `<li>${formatRich(line)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
              <div class="ra-step-block" style="padding:0;border:none;background:transparent;">
                <div class="ra-step-kicker" style="margin-bottom:4px;">第 3 步 · 核心句彩色深度分析与最终锁定答案</div>
                ${renderAnatomyCore(sq, `${n.id}-${sq.id}`, '', stmtLabel)}
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }
    return renderAnatomyCore(ra, n.id, qTypeText, stmtLabel);
  }

  function buildNoteCard(n, isMastered) {
    const hideAns = quizMode && !revealedInQuiz.has(n.id);

    const writingHtml = (n.writingVersions && n.writingVersions.length) ? `
      <div class="band8-box">
        <div class="band8-kicker">BAND 8.0+ 学术书面范式</div>
        ${n.writingVersions.map(v => `
          <div class="ver-entry">
            ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
            <div class="en-hero">${escapeHtml(v.text)}</div>
            ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    ` : '';

    const sc = n.speakingCard || null;
    const speakingCuePreview = (sc && sc.cuePoints && sc.cuePoints.length) ? `
      <div class="cue-card-box">
        <div class="mini-label">${escapeHtml(sc.part || 'SPEAKING CUE CARD')} · 话题要点</div>
        <ul class="cue-list">
          ${sc.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}
        </ul>
      </div>
    ` : '';

    const speakingBodyHtml = sc ? `
      ${(sc.versions && sc.versions.length) ? `
        <div class="speaking-box">
          <div class="band8-kicker">BAND 8.0+ 地道口语范式</div>
          ${sc.versions.map(v => `
            <div class="ver-entry">
              ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
              <div class="en-hero">${escapeHtml(v.text)}</div>
              ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}
      ${(sc.idioms && sc.idioms.length) ? `
        <div>
          <div class="mini-label">加分地道词块</div>
          <div class="idiom-grid">
            ${sc.idioms.map(id => `
              <div class="idiom-item">
                <div><span class="idiom-phrase">${escapeHtml(id.phrase)}</span><span class="idiom-meaning">${escapeHtml(id.meaning)}</span></div>
                ${id.example ? `<div class="idiom-ex">${escapeHtml(id.example)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      ${(sc.pronunciationTips && sc.pronunciationTips.length) ? `
        <ul class="ra-steps">
          ${sc.pronunciationTips.map(tip => `<li class="ra-step-item">${formatRich(tip)}</li>`).join('')}
        </ul>
      ` : ''}
    ` : '';

    const lc = n.listeningCard || null;
    const listeningHtml = (lc && lc.dictationItems && lc.dictationItems.length) ? `
      <div class="dictation-box" data-dict-box="${escapeHtml(n.id)}">
        <div class="dict-head">
          <div>
            <div class="mini-label" style="margin-bottom:2px;">${escapeHtml(lc.section || '听力精听自测')}</div>
            ${lc.audioHint ? `<div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(lc.audioHint)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-dict-check="${escapeHtml(n.id)}">核对拼写</button>
            <button type="button" class="btn btn-sm" data-dict-reveal="${escapeHtml(n.id)}">显示答案</button>
            <button type="button" class="btn btn-sm" data-dict-reset="${escapeHtml(n.id)}">清空重填</button>
          </div>
        </div>
        ${lc.dictationItems.map((item, idx) => {
          let blankCursor = 0;
          const parts = escapeHtml(item.sentence).split('___');
          const renderedLine = parts.map((chunk, pIdx) => {
            if (pIdx >= parts.length - 1) return chunk;
            const ans = (item.blanks && item.blanks[blankCursor]) ? item.blanks[blankCursor] : '';
            blankCursor++;
            return chunk + `<input type="text" class="dict-input" data-ans="${escapeHtml(ans)}" autocomplete="off" spellcheck="false" placeholder="填入词汇">`;
          }).join('');
          return `
            <div class="dict-item">
              <div class="dict-sentence"><span style="color:var(--ink-faint);font-size:12px;margin-right:6px;">0${idx + 1}.</span>${renderedLine}</div>
              <div class="dict-answer-hint">
                <div><strong>标准答案：</strong>${(item.blanks || []).map(b => `<span class="good-chip">${escapeHtml(b)}</span>`).join(' ')}</div>
                ${item.phoneticTip ? `<div style="margin-top:4px;"><strong>连读 / 听辨要点：</strong>${formatRich(item.phoneticTip)}</div>` : ''}
                ${item.trap ? `<div style="margin-top:3px;color:var(--ink-faint);font-size:12px;"><strong>易错陷阱：</strong>${formatRich(item.trap)}</div>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    const ra = n.readingAnatomy || null;
    const ansUpper = (ra && ra.answer) ? String(ra.answer).trim().toUpperCase() : '';
    const qContext = `${(ra && ra.questionType) || ''} ${n.source || ''} ${n.prompt || ''}`;
    const hasOptions = Boolean(ra && Array.isArray(ra.options) && ra.options.length);
    const isTFNG = Boolean(ra) && (/t\/?f\/?ng|y\/?n\/?ng|判断/i.test(qContext) || ['TRUE', 'FALSE', 'NOT GIVEN', 'YES', 'NO'].includes(ansUpper));
    const isGapFill = Boolean(ra) && /填空|summary|gap|completion|简答|short/i.test(qContext);
    const hasParagraphDrill = Boolean(ra && Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length && Array.isArray(ra.subQuestions) && ra.subQuestions.length);
    const isTranslationOnly = Boolean(ra) && !hasParagraphDrill && !ra.answer && !hasOptions && !(ra.statementSegments && ra.statementSegments.length);
    const readingAnatomyHtml = buildReadingAnatomyHtml(n);

    const extHtml = (n.extensions && n.extensions.length) ? `
      <div class="ext-strip">
        ${n.extensions.map(e => `
          <div class="ext-item ${e.muted ? 'ext-muted' : ''}">
            <span class="ext-key">${escapeHtml(e.key)}</span>
            <span>${formatRich(e.val)}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    const diagHtml = (n.diagnosis && n.diagnosis.length) ? `
      <div>
        <div class="mini-label">考官逐项诊断</div>
        <ul class="diag-list">
          ${n.diagnosis.map(d => `
            <li class="diag-item type-${escapeHtml(d.type || 'vocab')}">
              <span class="diag-tag tag-${escapeHtml(d.type || 'vocab')}">${escapeHtml(d.label || '诊断')}</span>
              <span>${formatRich(d.text)}</span>
            </li>
          `).join('')}
        </ul>
      </div>
    ` : '';

    const baselineHtml = n.baseline ? `
      <div class="baseline-box">
        <div class="mini-label">保底修正版（Band 6.5–7.0 过渡）</div>
        <div class="baseline-sent">${escapeHtml(n.baseline)}</div>
      </div>
    ` : '';

    const hasReview = Boolean(n.attempt || (n.diagnosis && n.diagnosis.length) || n.baseline);
    const diagCount = (n.diagnosis && n.diagnosis.length) ? n.diagnosis.length : 0;
    const reviewSummaryMeta = [n.band || '', diagCount ? `${diagCount} 处诊断` : '', n.baseline ? '含保底修正' : ''].filter(Boolean).join(' · ');

    const reviewDrawerHtml = hasReview ? `
      <details class="review-drawer" ${expandAllReviews ? 'open' : ''}>
        <summary class="review-summary">
          <span class="review-summary-left">
            <span class="review-chevron">▸</span>
            <span>查看我的作答与考官纠错复盘</span>
            ${reviewSummaryMeta ? `<span class="review-meta-pill">${escapeHtml(reviewSummaryMeta)}</span>` : ''}
          </span>
          <span>展开 / 收起</span>
        </summary>
        <div class="review-drawer-body">
          ${n.attempt ? `
            <div class="attempt-box">
              <div class="mini-label">我的原始作答</div>
              <div class="attempt-sent">${escapeHtml(n.attempt)}</div>
              ${n.verdict ? `<div class="verdict-note">考官总评：${escapeHtml(n.verdict)}</div>` : ''}
            </div>
          ` : ''}
          ${diagHtml}
          ${baselineHtml}
        </div>
      </details>
    ` : '';

    const tagsHtml = (n.tags && n.tags.length) ? `
      <div class="tag-row">
        ${n.tags.map(t => `<span class="tag-chip" data-tag="${escapeHtml(t)}"># ${escapeHtml(t)}</span>`).join('')}
      </div>
    ` : '';

    const raQuizGuide = isTFNG
      ? '先自己剥离修饰抓主干，判断 TRUE / FALSE / NOT GIVEN（或 YES / NO / NOT GIVEN）'
      : (hasOptions
        ? '先自己剥离修饰抓主干，从下方选项中选出最匹配的一项'
        : (isGapFill
          ? '先自己抓主干定位原文同义替换，确定填空词与词性'
          : '先自己剥离修饰抓主干，试着顺句理解并作答'));

    const quizOptionsPreview = (hasOptions && hideAns) ? `
      <ul class="ra-opt-list" style="margin-top:10px;">
        ${ra.options.map(opt => `
          <li class="ra-opt-item">
            <span class="ra-opt-key">${escapeHtml(opt.key)}</span>
            <div class="ra-opt-text">${escapeHtml(opt.text)}</div>
          </li>
        `).join('')}
      </ul>
    ` : '';

    const quizPassagePreview = (ra && hideAns && (ra.rawPassage || hasParagraphDrill)) ? `
      <div style="padding:14px 18px;border-radius:var(--radius-sm);background:var(--subtle);border:1px solid var(--line);font-family:var(--font-hero);font-size:14.5px;line-height:1.85;color:var(--ink);">
        <div class="mini-label">${hasParagraphDrill ? '完整原段落（先根据题干找定位词，自行锁定核心句并作答）' : `原文摘录（${raQuizGuide}）`}</div>
        ${hasParagraphDrill
          ? `<div>${ra.paragraphSentences.map(ps => `<span class="ra-psent-num">${escapeHtml(ps.num)}</span>${escapeHtml(ps.text)}`).join(' ')}</div>`
          : `<div>${escapeHtml(ra.rawPassage)}</div>`}
        ${quizOptionsPreview}
      </div>
    ` : '';

    const effectiveHide = hideAns && !lc;
    const actionButtonsHtml = `
      <div class="card-top-actions">
        <button type="button" class="card-icon-btn" data-edit-id="${escapeHtml(n.id)}" title="在线编辑本条笔记">编辑</button>
        <button type="button" class="card-icon-btn btn-danger-ghost" data-delete-id="${escapeHtml(n.id)}" title="删除本条笔记">删除</button>
        <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">
          ${isMastered ? '✓ 已掌握' : '○ 标记掌握'}
        </button>
      </div>
    `;

    const fullBodyInner = `
      ${n.prompt ? `<div class="prompt-text">${escapeHtml(n.prompt)}</div>` : ''}
      ${speakingCuePreview}
      ${quizPassagePreview}

      <div class="quiz-reveal-bar ${effectiveHide ? 'visible' : ''}">
        <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">${ra ? `自测模式已隐藏彩色句法拆解与解析，${raQuizGuide}` : '自测模式已隐藏高分范式与复盘，先试着自己表达一遍'}</div>
        <button type="button" class="btn btn-primary btn-sm" data-reveal-id="${escapeHtml(n.id)}">${ra ? (isTranslationOnly ? '显示彩色句法拆解与译文' : '显示彩色拆解与答案') : '显示 Band 8.0+ 范式'}</button>
      </div>

      <div class="answer-wrap ${effectiveHide ? 'hidden-quiz' : ''}" style="display:${effectiveHide ? 'none' : 'flex'};flex-direction:column;gap:16px;">
        ${readingAnatomyHtml}
        ${writingHtml}
        ${speakingBodyHtml}
        ${listeningHtml}
        ${extHtml}
        ${reviewDrawerHtml}
      </div>

      ${tagsHtml}
    `;

    if (compactMode) {
      const isExp = expandedCompactIds.has(n.id);
      return `
        <article class="note-card is-compact ${isExp ? 'is-expanded' : ''} ${isMastered ? 'mastered' : ''}" data-id="${escapeHtml(n.id)}">
          <div class="compact-row" data-compact-toggle="${escapeHtml(n.id)}">
            <div class="compact-row-left">
              <span class="compact-chevron">▸</span>
              <span class="card-id">${escapeHtml(n.id)}</span>
              <span class="compact-title" title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</span>
              ${(n.tags && n.tags.length) ? `
                <span class="compact-tags">
                  ${n.tags.slice(0, 2).map(t => `<span class="compact-tag-pill"># ${escapeHtml(t)}</span>`).join('')}
                </span>
              ` : ''}
            </div>
            ${actionButtonsHtml}
          </div>
          <div class="compact-body">
            ${(n.source || n.date) ? `<div class="card-meta">${n.source ? `<span>${escapeHtml(n.source)}</span>` : ''}${n.date ? `<span class="meta-sep">·</span><span>${escapeHtml(n.date)}</span>` : ''}</div>` : ''}
            ${fullBodyInner}
          </div>
        </article>
      `;
    }

    return `
      <article class="note-card ${isMastered ? 'mastered' : ''}" data-id="${escapeHtml(n.id)}">
        <div class="card-top">
          <div>
            <div class="card-meta">
              <span class="card-id">${escapeHtml(n.id)}</span>
              ${n.source ? `<span class="meta-sep">·</span><span>${escapeHtml(n.source)}</span>` : ''}
              ${n.date ? `<span class="meta-sep">·</span><span>${escapeHtml(n.date)}</span>` : ''}
            </div>
            <div class="card-title">${escapeHtml(n.title)}</div>
          </div>
          ${actionButtonsHtml}
        </div>
        ${fullBodyInner}
      </article>
    `;
  }

  function buildKbCard(kb) {
    let bodyHtml = '';
    if (kb.type === 'table') {
      const colTypes = kb.colTypes || [];
      const colCls = idx => colTypes[idx] ? `col-${escapeHtml(colTypes[idx])}` : '';
      bodyHtml = `
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>${kb.headers.map((h, i) => `<th class="${colCls(i)}">${escapeHtml(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${kb.rows.map(r => `<tr>${r.map((c, i) => `<td class="${colCls(i)}">${formatRich(c)}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (kb.type === 'rules') {
      bodyHtml = `
        <ul class="rule-list">
          ${kb.items.map(it => {
            const isObj = it && typeof it === 'object';
            const text = isObj ? it.text : it;
            const tone = isObj && it.tone === 'muted' ? 'rule-muted' : '';
            return `<li class="rule-item ${tone}">${formatRich(text)}</li>`;
          }).join('')}
        </ul>
      `;
    }

    return `
      <section class="kb-card">
        <div class="kb-head">
          <div>
            <div class="kb-kicker">核心归纳 · ${escapeHtml(kb.id)}</div>
            <div class="kb-title">${escapeHtml(kb.title)}</div>
            ${kb.subtitle ? `<div class="kb-subtitle">${escapeHtml(kb.subtitle)}</div>` : ''}
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function bindReadingAnatomyInteractions(container) {
    // Full-Paragraph Multi-Question Locator Tabs
    container.querySelectorAll('[data-drill-card]').forEach(wrap => {
      const pBox = wrap.querySelector('[data-passage-box]');
      const qTabs = wrap.querySelectorAll('[data-qtab]');
      const allBtn = wrap.querySelector('[data-qtab-all]');
      const qPanels = wrap.querySelectorAll('[data-qpanel]');

      function markTerms(rawText, terms) {
        let html = escapeHtml(rawText);
        if (!terms || !terms.length) return html;
        const sorted = [...terms].filter(Boolean).sort((a, b) => b.length - a.length);
        sorted.forEach(term => {
          const esc = escapeHtml(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          html = html.replace(new RegExp(`(${esc})`, 'gi'), '<mark class="ra-kw-mark">$1</mark>');
        });
        return html;
      }

      qTabs.forEach(tab => {
        tab.addEventListener('click', () => {
          const qid = tab.dataset.qtab;
          const targetSet = new Set((tab.dataset.targets || '').split(',').filter(Boolean));
          let terms = [];
          try { terms = JSON.parse(tab.dataset.terms || '[]'); } catch (e) {}

          qTabs.forEach(t => t.classList.toggle('active', t === tab));
          qPanels.forEach(p => p.classList.toggle('is-hidden', p.dataset.qpanel !== qid));

          if (pBox) {
            pBox.classList.add('has-focus');
            pBox.querySelectorAll('.ra-psent').forEach(sp => {
              const isT = targetSet.has(sp.dataset.psentId);
              sp.classList.toggle('is-target', isT);
              sp.classList.toggle('is-dim', !isT);
              const txtEl = sp.querySelector('.ra-psent-text');
              if (txtEl) txtEl.innerHTML = isT ? markTerms(sp.dataset.rawText || '', terms) : escapeHtml(sp.dataset.rawText || '');
            });
          }
        });
      });

      if (allBtn && pBox) {
        allBtn.addEventListener('click', () => {
          pBox.classList.remove('has-focus');
          pBox.querySelectorAll('.ra-psent').forEach(sp => {
            sp.classList.remove('is-target', 'is-dim');
            const txtEl = sp.querySelector('.ra-psent-text');
            if (txtEl) txtEl.textContent = sp.dataset.rawText || '';
          });
        });
      }
    });

    // Reading Anatomy Skeleton + Hover/Click Modification & Reference Linkage
    container.querySelectorAll('[data-ra-box]').forEach(box => {
      let pinnedRelId = null;
      const boxId = box.dataset.raBox;
      const skelBtn = box.querySelector(`[data-skeleton-btn="${boxId}"]`);

      function applyRel(relId) {
        const toks = box.querySelectorAll('.ra-tok');
        const rows = box.querySelectorAll('[data-rel-trigger]');
        if (!relId) {
          box.classList.remove('rel-focusing');
          toks.forEach(t => t.classList.remove('rel-target-active', 'rel-source-active'));
          rows.forEach(r => r.classList.remove('is-active'));
          return;
        }
        box.classList.add('rel-focusing');
        toks.forEach(t => {
          const anchors = (t.dataset.anchors || '').split(',').filter(Boolean);
          const refs = (t.dataset.refs || '').split(',').filter(Boolean);
          const isTarget = anchors.includes(relId);
          const isSource = refs.includes(relId);
          t.classList.toggle('rel-target-active', isTarget);
          t.classList.toggle('rel-source-active', !isTarget && isSource);
        });
        rows.forEach(r => r.classList.toggle('is-active', r.dataset.relTrigger === relId));
      }

      if (skelBtn) {
        skelBtn.addEventListener('click', () => {
          pinnedRelId = null;
          applyRel(null);
          const on = box.classList.toggle('skeleton-only');
          skelBtn.textContent = on ? '还原完整彩色句子' : '一键隐去修饰，只看主干';
        });
      }

      box.querySelectorAll('[data-rel-trigger]').forEach(row => {
        const id = row.dataset.relTrigger;
        row.addEventListener('mouseenter', () => { if (!pinnedRelId) applyRel(id); });
        row.addEventListener('mouseleave', () => { if (!pinnedRelId) applyRel(null); });
        row.addEventListener('click', () => { pinnedRelId = (pinnedRelId === id) ? null : id; applyRel(pinnedRelId); });
      });

      box.querySelectorAll('.ra-tok[data-anchors], .ra-tok[data-refs]').forEach(tok => {
        const anchors = (tok.dataset.anchors || '').split(',').filter(Boolean);
        const refs = (tok.dataset.refs || '').split(',').filter(Boolean);
        const primaryId = anchors[0] || refs[refs.length - 1];
        if (!primaryId) return;
        tok.addEventListener('mouseenter', () => { if (!pinnedRelId) applyRel(primaryId); });
        tok.addEventListener('mouseleave', () => { if (!pinnedRelId) applyRel(null); });
        tok.addEventListener('click', () => { pinnedRelId = (pinnedRelId === primaryId) ? null : primaryId; applyRel(pinnedRelId); });
      });
    });
  }

  // =========================================================================
  // 5. Master Render Function
  // =========================================================================
  function renderAll() {
    const data = getMergedData();
    renderSidebar(data);
    syncSubTabButtons();

    const subTabsBar = document.getElementById('sub-tabs-bar');
    const subTabActions = document.getElementById('sub-tab-actions');
    const notesToolbar = document.getElementById('notes-toolbar');
    const container = document.getElementById('content-area');

    document.getElementById('last-updated-label').textContent = '更新于 ' + (data.meta.lastUpdated || getTodayIso());

    if (currentModule === 'focus') {
      document.getElementById('module-title').textContent = '🎯 今日待攻克 · Band 8.0 作战板';
      document.getElementById('module-desc').textContent = '汇总四科到期 SRS 薄弱词条与未掌握练习精析，一键直达对应模块专项训练。';
      if (subTabsBar) subTabsBar.style.display = 'none';
      if (notesToolbar) notesToolbar.style.display = 'none';
      container.innerHTML = renderFocusDashboard(data);
      bindFocusDashboard(container);
      return;
    }

    const mod = data.modules[currentModule];
    renderTagFilter(data);
    document.getElementById('module-title').textContent = mod.name;
    document.getElementById('module-desc').textContent = mod.desc;
    if (subTabsBar) subTabsBar.style.display = 'flex';

    const isNoteView = currentView === 'all' || currentView === 'notes' || currentView === 'kb';
    if (subTabActions) subTabActions.style.display = isNoteView ? 'flex' : 'none';
    if (notesToolbar) notesToolbar.style.display = isNoteView ? 'flex' : 'none';

    if (currentView === 'packs') {
      container.innerHTML = renderPacksView(data, currentModule);
      bindPacksView(container, currentModule);
      return;
    }

    if (currentView === 'train') {
      if (currentModule === 'listening') {
        container.innerHTML = renderListeningTrainer(data);
        bindListeningTrainer(container, data);
      } else if (currentModule === 'reading') {
        container.innerHTML = renderReadingTrainer(data);
        bindReadingTrainer(container, data);
        bindReadingAnatomyInteractions(container);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'writing') {
        container.innerHTML = renderWritingTrainer(data);
        bindWritingTrainer(container, data);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'speaking') {
        container.innerHTML = renderSpeakingTrainer(data);
        bindSpeakingTrainer(container, data);
      }
      return;
    }

    // Standard Notes / KB / All view
    const q = document.getElementById('search-input').value.trim().toLowerCase();
    const statusFilter = document.getElementById('status-filter').value;
    const tagFilter = document.getElementById('tag-filter').value;

    const filteredNotes = data.notes.filter(n => {
      if (n.module !== currentModule) return false;
      const isMastered = data.masteredSet.has(n.id);
      if (statusFilter === 'mastered' && !isMastered) return false;
      if (statusFilter === 'todo' && isMastered) return false;
      if (tagFilter !== 'all' && !(n.tags || []).includes(tagFilter)) return false;
      if (q && !JSON.stringify(n).toLowerCase().includes(q)) return false;
      return true;
    });

    const filteredKb = data.knowledge.filter(kb => {
      if (kb.module !== currentModule) return false;
      if (q && !JSON.stringify(kb).toLowerCase().includes(q)) return false;
      return true;
    });

    let html = '';
    if (currentView === 'all' || currentView === 'notes') {
      if (currentView === 'all') html += `<div class="group-heading">练习精析 · ${filteredNotes.length}</div>`;
      if (filteredNotes.length) {
        html += `<div class="card-stack">${filteredNotes.map(n => buildNoteCard(n, data.masteredSet.has(n.id))).join('')}</div>`;
      } else {
        html += `
          <div class="empty-state">
            <h3>该模块暂无练习记录</h3>
            <p>可使用项目 <code>prompts/</code> 提示词让任意 AI 生成标准 JSON，点击左下角「+ 粘贴 AI JSON 入库」一键导入，或直接前往「分级词库 / 🎯 专项训练」。</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-empty-paste">+ 粘贴 AI JSON 入库</button>
              <button type="button" class="btn btn-sm" id="btn-empty-train">🎯 开启专项训练</button>
            </div>
          </div>
        `;
      }
    }

    if (currentView === 'all' || currentView === 'kb') {
      if (currentView === 'all') html += `<div class="group-heading spaced">核心归纳与扩展 · ${filteredKb.length}</div>`;
      if (filteredKb.length) {
        html += `<div class="card-stack">${filteredKb.map(buildKbCard).join('')}</div>`;
      } else if (currentView === 'kb') {
        html += `<div class="empty-state"><h3>暂无核心归纳专题</h3><p>随着练习积累，这里会自动沉淀该模块的高频规律、词汇与替换。</p></div>`;
      }
    }

    container.innerHTML = html;

    const epBtn = document.getElementById('btn-empty-paste');
    if (epBtn) epBtn.addEventListener('click', () => document.getElementById('btn-open-paste').click());
    const etBtn = document.getElementById('btn-empty-train');
    if (etBtn) etBtn.addEventListener('click', () => { currentView = 'train'; syncSubTabButtons(); renderAll(); });

    bindCommonMasteryButtons(container, data);

    // Compact row expand/collapse
    container.querySelectorAll('[data-compact-toggle]').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        const id = row.dataset.compactToggle;
        const card = row.closest('.note-card');
        if (!card) return;
        const exp = card.classList.toggle('is-expanded');
        if (exp) expandedCompactIds.add(id);
        else expandedCompactIds.delete(id);
      });
    });

    // Online Edit & Delete Note bindings
    container.querySelectorAll('[data-edit-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const note = data.notes.find(n => n.id === btn.dataset.editId);
        if (note) openEditNoteModal(note);
      });
    });
    container.querySelectorAll('[data-delete-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const id = btn.dataset.deleteId;
        if (!window.confirm(`确认删除笔记 ${id} 吗？（将同步隐藏该笔记，导出最新 HTML 后永久固化）`)) return;
        if (!localState.deletedNoteIds.includes(id)) localState.deletedNoteIds.push(id);
        localState.addedNotes = (localState.addedNotes || []).filter(n => n.id !== id);
        delete localState.editedNotes[id];
        markDirty();
        renderAll();
        showToast(`已删除笔记 ${id}`);
      });
    });

    container.querySelectorAll('[data-reveal-id]').forEach(btn => {
      btn.addEventListener('click', () => { revealedInQuiz.add(btn.dataset.revealId); renderAll(); });
    });

    container.querySelectorAll('.tag-chip').forEach(chip => {
      chip.addEventListener('click', () => { document.getElementById('tag-filter').value = chip.dataset.tag; renderAll(); });
    });

    bindReadingAnatomyInteractions(container);

    // Listening Interactive Dictation Gap-Fill on Note Cards
    container.querySelectorAll('[data-dict-box]').forEach(box => {
      const checkAll = () => {
        let total = 0, ok = 0;
        box.querySelectorAll('.dict-input').forEach(inp => {
          total++;
          const res = checkSpellingMatch(inp.value, inp.dataset.ans || '');
          inp.classList.toggle('is-correct', res.ok);
          inp.classList.toggle('is-wrong', !res.ok);
          if (res.ok) ok++;
        });
        box.querySelectorAll('.dict-answer-hint').forEach(h => h.classList.add('visible'));
        showToast(`听力拼写核对完成：${ok} / ${total} 正确`);
      };

      const checkBtn = box.querySelector('[data-dict-check]');
      const revealBtn = box.querySelector('[data-dict-reveal]');
      const resetBtn = box.querySelector('[data-dict-reset]');

      if (checkBtn) checkBtn.addEventListener('click', checkAll);
      if (revealBtn) {
        revealBtn.addEventListener('click', () => {
          box.querySelectorAll('.dict-input').forEach(inp => {
            inp.value = inp.dataset.ans || '';
            inp.classList.add('is-correct');
            inp.classList.remove('is-wrong');
          });
          box.querySelectorAll('.dict-answer-hint').forEach(h => h.classList.add('visible'));
        });
      }
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          box.querySelectorAll('.dict-input').forEach(inp => {
            inp.value = '';
            inp.classList.remove('is-correct', 'is-wrong');
          });
          box.querySelectorAll('.dict-answer-hint').forEach(h => h.classList.remove('visible'));
        });
      }
      box.querySelectorAll('.dict-input').forEach(inp => {
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') checkAll(); });
      });
    });
  }

  function bindCommonMasteryButtons(container, data) {
    container.querySelectorAll('[data-master-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const id = btn.dataset.masterId;
        const set = new Set(data.masteredSet);
        if (set.has(id)) { set.delete(id); showToast('已移回「待复习」'); }
        else { set.add(id); showToast('已标记为「已掌握」'); }
        localState.masteredIds = Array.from(set);
        markDirty();
        renderAll();
      });
    });
  }

  // Sub-tabs & Filter Controls
  document.querySelectorAll('#sub-tab-pills .sub-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (currentView === 'train' && currentModule === 'speaking' && btn.dataset.view !== 'train') {
        cleanupSpeakingResources();
      }
      currentView = btn.dataset.view;
      syncSubTabButtons();
      renderAll();
    });
  });

  document.getElementById('search-input').addEventListener('input', renderAll);
  document.getElementById('status-filter').addEventListener('change', renderAll);
  document.getElementById('tag-filter').addEventListener('change', renderAll);

  document.getElementById('compact-toggle').addEventListener('click', () => {
    compactMode = !compactMode;
    expandedCompactIds.clear();
    document.getElementById('compact-toggle').classList.toggle('active', compactMode);
    document.getElementById('compact-toggle-text').textContent = compactMode ? '紧凑目录：开' : '紧凑目录：关';
    renderAll();
  });

  document.getElementById('reviews-toggle').addEventListener('click', () => {
    expandAllReviews = !expandAllReviews;
    document.getElementById('reviews-toggle').classList.toggle('active', expandAllReviews);
    document.getElementById('reviews-toggle-text').textContent = expandAllReviews ? '展开全部纠错：开' : '展开全部纠错：关';
    document.querySelectorAll('.review-drawer').forEach(el => { el.open = expandAllReviews; });
  });

  document.getElementById('quiz-toggle').addEventListener('click', e => {
    e.preventDefault();
    quizMode = !quizMode;
    revealedInQuiz.clear();
    document.getElementById('quiz-toggle').classList.toggle('active', quizMode);
    document.getElementById('quiz-toggle-text').textContent = quizMode ? '自测模式：开' : '自测模式：关';
    renderAll();
  });

  // =========================================================================
  // 6. Modals: Paste AI JSON, Manual Add / Online Edit Note, Quick-Add Word
  // =========================================================================
  const pasteModal = document.getElementById('paste-modal');
  const openPaste = () => pasteModal.classList.add('open');
  const closePaste = () => pasteModal.classList.remove('open');
  document.getElementById('btn-open-paste').addEventListener('click', () => { closeMobileMenu(); openPaste(); });
  document.getElementById('btn-close-paste').addEventListener('click', closePaste);
  document.getElementById('btn-cancel-paste').addEventListener('click', closePaste);
  pasteModal.addEventListener('click', e => { if (e.target === pasteModal) closePaste(); });

  document.getElementById('btn-apply-paste').addEventListener('click', () => {
    let raw = document.getElementById('paste-json-input').value.trim();
    if (!raw) { showToast('请先粘贴 JSON 内容'); return; }
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    try {
      const parsed = JSON.parse(raw);
      let newNotes = [];
      let newKb = [];
      if (Array.isArray(parsed)) {
        parsed.forEach(item => {
          if (item && item.type && (item.type === 'table' || item.type === 'rules')) newKb.push(item);
          else if (item && item.module && item.title) newNotes.push(item);
        });
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.notes)) newNotes = parsed.notes;
        if (Array.isArray(parsed.knowledge)) newKb = parsed.knowledge;
        if (!newNotes.length && !newKb.length && parsed.module && parsed.title) {
          if (parsed.type === 'table' || parsed.type === 'rules') newKb.push(parsed);
          else newNotes.push(parsed);
        }
      }
      if (!newNotes.length && !newKb.length) {
        showToast('未识别到有效的笔记或专题字段（需要 module 和 title）');
        return;
      }

      const merged = getMergedData();
      const existingNoteIds = new Set(merged.notes.map(n => n.id));
      const today = getTodayIso();
      let addedNoteCount = 0;

      newNotes.forEach(n => {
        if (!n.id || existingNoteIds.has(n.id)) {
          const mod = n.module || 'writing';
          const baseCnt = merged.notes.filter(x => x.module === mod).length + addedNoteCount + 1;
          n.id = `${MODULE_PREFIX[mod] || 'N'}-${String(baseCnt).padStart(3, '0')}`;
        }
        if (!n.date) n.date = today;
        existingNoteIds.add(n.id);
        localState.addedNotes.push(n);
        addedNoteCount++;
        currentModule = n.module || currentModule;
      });

      newKb.forEach(k => {
        if (!k.id) k.id = `KB-CUSTOM-${localState.addedKnowledge.length + 1}`;
        localState.addedKnowledge.push(k);
        if (!addedNoteCount && k.module) currentModule = k.module;
      });

      baseData.meta.lastUpdated = today;
      markDirty();
      document.getElementById('paste-json-input').value = '';
      closePaste();
      if (currentView === 'packs' || currentView === 'train') currentView = 'all';
      renderAll();
      showToast(`已成功写入 ${addedNoteCount} 条练习、${newKb.length} 条专题`);
    } catch (err) {
      showToast('JSON 解析失败，请检查括号与逗号格式');
    }
  });

  // Manual Add & Online Edit Note Modal
  const addModal = document.getElementById('add-modal');
  const fModule = document.getElementById('f-module');
  const fEditId = document.getElementById('f-edit-id');
  const addModalTitle = document.getElementById('add-modal-title');
  const btnSaveNote = document.getElementById('btn-save-note');
  const noteFormFieldIds = ['f-source', 'f-title', 'f-band', 'f-prompt', 'f-attempt', 'f-diagnosis', 'f-baseline', 'f-writing', 'f-tags'];

  function clearNoteModalFields() {
    fEditId.value = '';
    noteFormFieldIds.forEach(fid => { document.getElementById(fid).value = ''; });
  }

  function openAddModal() {
    clearNoteModalFields();
    fModule.value = MODULE_ORDER.includes(currentModule) ? currentModule : 'writing';
    fModule.disabled = false;
    addModalTitle.textContent = '手动新增离线笔记';
    btnSaveNote.textContent = '保存笔记';
    addModal.classList.add('open');
  }

  function openEditNoteModal(note) {
    clearNoteModalFields();
    fEditId.value = note.id;
    fModule.value = note.module || 'writing';
    fModule.disabled = true;
    addModalTitle.textContent = `编辑笔记 · ${note.id}`;
    btnSaveNote.textContent = '保存修改';

    document.getElementById('f-source').value = note.source || '';
    document.getElementById('f-title').value = note.title || '';
    document.getElementById('f-band').value = note.band || '';
    document.getElementById('f-prompt').value = note.prompt || '';
    document.getElementById('f-attempt').value = note.attempt || '';
    document.getElementById('f-baseline').value = note.baseline || '';
    document.getElementById('f-tags').value = (note.tags || []).join(', ');
    document.getElementById('f-diagnosis').value = (note.diagnosis || []).map(d => d.text || '').join('\n');

    const modelArr = (note.module === 'speaking' && note.speakingCard && note.speakingCard.versions)
      ? note.speakingCard.versions
      : (note.writingVersions || []);
    document.getElementById('f-writing').value = modelArr.map(v => v.text || '').join('\n');
    addModal.classList.add('open');
  }

  const closeAdd = () => addModal.classList.remove('open');
  document.getElementById('btn-open-add').addEventListener('click', () => { closeMobileMenu(); openAddModal(); });
  document.getElementById('btn-close-modal').addEventListener('click', closeAdd);
  document.getElementById('btn-cancel-modal').addEventListener('click', closeAdd);
  addModal.addEventListener('click', e => { if (e.target === addModal) closeAdd(); });

  btnSaveNote.addEventListener('click', () => {
    const editId = fEditId.value.trim();
    const mod = fModule.value;
    const title = document.getElementById('f-title').value.trim();
    const prompt = document.getElementById('f-prompt').value.trim();
    if (!title && !prompt) { showToast('请至少填写「标题」或「原题」'); return; }

    const today = getTodayIso();
    const data = getMergedData();
    const diagLines = document.getElementById('f-diagnosis').value.split('\n').map(s => s.trim()).filter(Boolean);
    const modelLines = document.getElementById('f-writing').value.split('\n').map(s => s.trim()).filter(Boolean);
    const tags = document.getElementById('f-tags').value.split(/[,，]/).map(s => s.trim()).filter(Boolean);

    if (editId) {
      const orig = data.notes.find(n => n.id === editId);
      if (!orig) { closeAdd(); return; }
      const updated = {
        ...orig,
        source: document.getElementById('f-source').value.trim() || orig.source || '自定义笔记',
        title: title || orig.title,
        band: document.getElementById('f-band').value.trim(),
        prompt,
        attempt: document.getElementById('f-attempt').value.trim(),
        baseline: document.getElementById('f-baseline').value.trim(),
        diagnosis: diagLines.map((text, idx) => {
          const prev = (orig.diagnosis && orig.diagnosis[idx]) || {};
          return { type: prev.type || 'vocab', label: prev.label || '要点', text };
        }),
        tags
      };
      if (mod === 'speaking') {
        if (modelLines.length || orig.speakingCard) {
          const prevSc = orig.speakingCard || { part: 'Speaking' };
          updated.speakingCard = {
            ...prevSc,
            versions: modelLines.map((text, idx) => {
              const prevV = (prevSc.versions && prevSc.versions[idx]) || {};
              return { tag: prevV.tag || `版本 ${idx + 1} · Band 8.0+`, text, note: prevV.note || '' };
            })
          };
        }
      } else if (modelLines.length || (orig.writingVersions && orig.writingVersions.length)) {
        updated.writingVersions = modelLines.map((text, idx) => {
          const prevV = (orig.writingVersions && orig.writingVersions[idx]) || {};
          return { tag: prevV.tag || `版本 ${idx + 1} · Band 8.0+`, text, note: prevV.note || '' };
        });
      }

      const addedIdx = (localState.addedNotes || []).findIndex(n => n.id === editId);
      if (addedIdx >= 0) localState.addedNotes[addedIdx] = updated;
      localState.editedNotes[editId] = updated;
      baseData.meta.lastUpdated = today;
      markDirty();
      closeAdd();
      renderAll();
      showToast(`已更新笔记 ${editId}，记得导出最新 HTML 固化保存`);
      return;
    }

    const existingIds = new Set(data.notes.map(n => n.id));
    let num = data.notes.filter(n => n.module === mod).length + 1;
    let id = `${MODULE_PREFIX[mod]}-${String(num).padStart(3, '0')}`;
    while (existingIds.has(id)) {
      num += 1;
      id = `${MODULE_PREFIX[mod]}-${String(num).padStart(3, '0')}`;
    }

    const formattedModel = modelLines.map((text, idx) => ({ tag: `版本 ${idx + 1} · Band 8.0+`, text, note: '' }));
    const newNote = {
      id,
      module: mod,
      date: today,
      source: document.getElementById('f-source').value.trim() || '自定义笔记',
      title: title || prompt.slice(0, 24),
      band: document.getElementById('f-band').value.trim(),
      prompt,
      attempt: document.getElementById('f-attempt').value.trim(),
      verdict: '',
      diagnosis: diagLines.map(text => ({ type: 'vocab', label: '要点', text })),
      baseline: document.getElementById('f-baseline').value.trim(),
      writingVersions: mod === 'speaking' ? [] : formattedModel,
      speakingCard: mod === 'speaking' && formattedModel.length ? { part: 'Speaking', versions: formattedModel } : undefined,
      extensions: [],
      tags
    };

    localState.addedNotes.push(newNote);
    baseData.meta.lastUpdated = today;
    markDirty();
    clearNoteModalFields();
    currentModule = mod;
    if (currentView === 'packs' || currentView === 'train') currentView = 'notes';
    closeAdd();
    renderAll();
    showToast(`已保存 ${id}，可点「导出最新 HTML」固化备份`);
  });

  // Quick-Add Word/Phrase Modal (⚡ 极速录词)
  const quickWordModal = document.getElementById('quick-word-modal');
  function openQuickWordModal(prefMod) {
    const modSel = document.getElementById('qw-module');
    modSel.value = MODULE_ORDER.includes(prefMod) ? prefMod : (MODULE_ORDER.includes(currentModule) ? currentModule : 'listening');
    document.getElementById('qw-word').value = '';
    document.getElementById('qw-meaning').value = '';
    document.getElementById('qw-tip').value = '';
    quickWordModal.classList.add('open');
    setTimeout(() => { try { document.getElementById('qw-word').focus(); } catch (e) {} }, 25);
  }
  const closeQuickWordModal = () => quickWordModal.classList.remove('open');

  document.getElementById('btn-open-quick-word').addEventListener('click', () => { closeMobileMenu(); openQuickWordModal(); });
  document.getElementById('btn-close-quick-word').addEventListener('click', closeQuickWordModal);
  document.getElementById('btn-cancel-quick-word').addEventListener('click', closeQuickWordModal);
  quickWordModal.addEventListener('click', e => { if (e.target === quickWordModal) closeQuickWordModal(); });

  function saveQuickWord() {
    const mod = document.getElementById('qw-module').value;
    const tier = document.getElementById('qw-tier').value || 'T1';
    const w = document.getElementById('qw-word').value.trim();
    const m = document.getElementById('qw-meaning').value.trim();
    const kindSel = document.getElementById('qw-kind').value;
    const tip = document.getElementById('qw-tip').value.trim();

    if (!w || !m) { showToast('请填写英文词条与中文释义'); return; }
    const k = kindSel === 'auto' ? (w.includes(' ') ? 'phrase' : 'word') : kindSel;
    localState.customWords = (localState.customWords || []).filter(cw => !(cw.mod === mod && String(cw.w).toLowerCase() === w.toLowerCase()));
    localState.customWords.push({ mod, tier, w, m, k, tip, createdAt: getTodayIso() });
    baseData.meta.lastUpdated = getTodayIso();
    markDirty();

    const customPackId = `PK-${MODULE_PREFIX[mod] || 'W'}-CUSTOM`;
    packUiState[mod].tier = 'all';
    packUiState[mod].partId = customPackId;
    packUiState[mod].partPage = 0;

    closeQuickWordModal();
    if (currentModule === mod && currentView === 'packs') renderAll();
    else renderSidebar(getMergedData());
    showToast(`已收录「${w}」到 ${customPackId} 自定义词袋`);
  }

  document.getElementById('btn-save-quick-word').addEventListener('click', saveQuickWord);
  ['qw-word', 'qw-meaning', 'qw-tip'].forEach(fid => {
    const el = document.getElementById(fid);
    if (el) el.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); saveQuickWord(); }
    });
  });

  // =========================================================================
  // 7. Global Keyboard Shortcuts (Ctrl+K, /, Space, Enter, 1/2/3/4, Esc)
  // =========================================================================
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);

    if (e.key === 'Escape') {
      closePaste();
      closeAdd();
      closeQuickWordModal();
      return;
    }

    // Ctrl+K / Cmd+K focuses search cleanly
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (currentModule !== 'focus' && currentView === 'packs') {
        const ps = document.getElementById('pack-search-input');
        if (ps) { ps.focus(); ps.select(); }
      } else {
        if (currentModule === 'focus') { currentModule = 'writing'; currentView = 'all'; renderAll(); }
        else if (currentView === 'train') { currentView = 'all'; renderAll(); }
        const si = document.getElementById('search-input');
        if (si) { si.focus(); si.select(); }
      }
      return;
    }

    if (isTyping) return;
    if (pasteModal.classList.contains('open') || addModal.classList.contains('open') || quickWordModal.classList.contains('open')) return;

    // '/' focuses search when not typing
    if (e.key === '/') {
      e.preventDefault();
      const target = (currentModule !== 'focus' && currentView === 'packs')
        ? document.getElementById('pack-search-input')
        : document.getElementById('search-input');
      if (target && target.offsetParent !== null) { target.focus(); target.select(); }
      return;
    }

    // Trainer shortcuts (only active when focus is NOT in input/textarea)
    if (currentView !== 'train') return;
    const data = getMergedData();

    if (currentModule === 'listening') {
      const st = trainerState.listening;
      const cur = st.queue[0];
      if (!cur) return;
      if (e.code === 'Space') {
        e.preventDefault();
        speakEnglish(cur.w, st.speed);
      } else if (e.key === 'Enter' && st.checked) {
        e.preventDefault();
        advanceListeningQueue();
      } else if (st.checked && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        setSrsRating('listening', cur.w, cur.m, Number(e.key), false);
        advanceListeningQueue();
      }
    } else if (currentModule === 'reading') {
      const st = trainerState.reading;
      if (st.mode === 'vocab' && st.items[st.idx]) {
        const cur = st.items[st.idx];
        if (e.code === 'Space') {
          e.preventDefault();
          if (st.subMode === 'flash' && !st.flipped) { st.flipped = true; renderAll(); }
          else if (supportsTTS) speakEnglish(cur.w, 1.0);
        } else if (st.subMode === 'mcq' && st.mcqPicked === null && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          pickReadingMcq(Number(e.key) - 1, data);
        } else if ((st.subMode === 'mcq' && st.mcqPicked !== null) || (st.subMode === 'flash' && st.flipped)) {
          if (['1', '2', '3'].includes(e.key)) {
            e.preventDefault();
            setSrsRating('reading', cur.w, cur.m, Number(e.key), st.subMode === 'flash');
            advanceReadingVocab(data);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            advanceReadingVocab(data);
          }
        }
      } else if (st.mode === 'blind' && e.code === 'Space' && !st.blindRevealed) {
        e.preventDefault();
        st.blindRevealed = true;
        recordTodayActivity(true);
        renderAll();
      }
    } else if (currentModule === 'writing') {
      const st = trainerState.writing;
      if (st.mode === 'collocation' && st.items[st.idx] && st.checked) {
        if (e.key === 'Enter') {
          e.preventDefault();
          advanceWritingColloc();
        } else if (['1', '2', '3'].includes(e.key)) {
          e.preventDefault();
          setSrsRating('writing', st.items[st.idx].w, st.items[st.idx].m, Number(e.key), false);
          advanceWritingColloc();
        }
      }
    }
  });

  // =========================================================================
  // 8. Export Standalone Offline HTML & JSON Backup / Import
  // =========================================================================
  function exportStandaloneHtml(payload, filename, toastMsg) {
    const clone = document.documentElement.cloneNode(true);
    ['sidebar-nav', 'stats-box', 'content-area', 'module-title', 'module-desc'].forEach(cid => {
      const el = clone.querySelector('#' + cid);
      if (el) el.innerHTML = '';
    });
    ['add-modal', 'paste-modal', 'quick-word-modal'].forEach(mid => {
      const m = clone.querySelector('#' + mid);
      if (m) m.classList.remove('open');
    });
    const sb = clone.querySelector('#app-sidebar');
    if (sb) sb.classList.remove('mobile-open');

    const blankBtn = clone.querySelector('#btn-export-blank');
    if (blankBtn) {
      if (payload.meta.profile === 'demo') {
        blankBtn.classList.add('btn-accent-soft');
        blankBtn.classList.remove('btn-sm');
        blankBtn.textContent = '下载空白个人离线本';
      } else {
        blankBtn.classList.remove('btn-accent-soft');
        blankBtn.classList.add('btn-sm');
        blankBtn.textContent = '新建空白个人离线本';
      }
    }
    const bannerEl = clone.querySelector('#demo-banner');
    if (bannerEl) bannerEl.style.display = payload.meta.profile === 'demo' ? 'flex' : 'none';
    const badgeEl = clone.querySelector('#profile-badge');
    if (badgeEl) badgeEl.textContent = payload.meta.profile === 'demo' ? 'Demo 演示' : '离线版';
    const dirtyEl = clone.querySelector('#dirty-badge');
    if (dirtyEl) dirtyEl.style.display = 'none';
    const expBtn = clone.querySelector('#btn-export-html');
    if (expBtn) expBtn.classList.remove('has-dirty');

    const toastEl = clone.querySelector('#toast');
    if (toastEl) { toastEl.classList.remove('show'); toastEl.textContent = ''; }
    const compEl = clone.querySelector('#compact-toggle');
    if (compEl) compEl.classList.remove('active');
    const compTxt = clone.querySelector('#compact-toggle-text');
    if (compTxt) compTxt.textContent = '紧凑目录：关';
    const revEl = clone.querySelector('#reviews-toggle');
    if (revEl) revEl.classList.remove('active');
    const revTxt = clone.querySelector('#reviews-toggle-text');
    if (revTxt) revTxt.textContent = '展开全部纠错：关';
    const qEl = clone.querySelector('#quiz-toggle');
    if (qEl) qEl.classList.remove('active');
    const qTxt = clone.querySelector('#quiz-toggle-text');
    if (qTxt) qTxt.textContent = '自测模式：关';
    const searchEl = clone.querySelector('#search-input');
    if (searchEl) searchEl.setAttribute('value', '');

    const totalPackItems = (payload.packs || []).reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
    const jsonStr = totalPackItems > 400
      ? JSON.stringify(payload)
      : JSON.stringify(payload, null, 2);

    const dataScript = clone.querySelector('#ielts-data-store');
    if (dataScript) {
      dataScript.textContent = '\n' + jsonStr.replace(/<\/script>/gi, '<\\/script>') + '\n';
    }

    const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(toastMsg);
  }

  document.getElementById('btn-export-html').addEventListener('click', () => {
    const merged = getMergedData();
    const today = getTodayIso();
    const cleanPayload = {
      meta: {
        version: merged.meta.version || '2.0',
        profile: merged.meta.profile || 'personal',
        lastUpdated: today,
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: merged.meta.masteredIds,
        srs: merged.srs,
        todayStats: merged.todayStats
      },
      modules: merged.modules,
      notes: merged.notes,
      knowledge: merged.knowledge,
      packs: merged.packs
    };
    exportStandaloneHtml(cleanPayload, `ielts-folio-${today}.html`, '已导出最新单文件离线 HTML（含 SRS 与自定义词条）');
    localState.dirty = false;
    saveLocalState();
    updateDirtyBadge();
  });

  function downloadBlankFolio() {
    const today = getTodayIso();
    const blankPayload = {
      meta: {
        version: (baseData.meta && baseData.meta.version) || '2.0',
        profile: 'personal',
        lastUpdated: today,
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: [],
        srs: {},
        todayStats: null
      },
      modules: baseData.modules,
      notes: [],
      knowledge: [],
      packs: []
    };
    exportStandaloneHtml(blankPayload, 'ielts-folio-personal.html', '已下载空白个人离线本，双击即可开始记录');
  }
  if (btnExportBlank) btnExportBlank.addEventListener('click', downloadBlankFolio);
  if (btnBannerExportBlank) btnBannerExportBlank.addEventListener('click', downloadBlankFolio);

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const merged = getMergedData();
    const payload = {
      meta: merged.meta,
      modules: merged.modules,
      notes: merged.notes,
      knowledge: merged.knowledge,
      packs: merged.packs
    };
    const totalPackItems = (merged.packs || []).reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
    const jsonStr = totalPackItems > 400 ? JSON.stringify(payload) : JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ielts-folio-backup-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份');
  });

  const importInput = document.getElementById('import-file-input');
  document.getElementById('btn-import-json').addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!Array.isArray(imported.notes)) throw new Error('invalid');

        const baseMap = new Map((baseData.notes || []).map(n => [n.id, n]));
        const impIds = new Set(imported.notes.map(n => n.id));
        localState.addedNotes = imported.notes.filter(n => !baseMap.has(n.id));
        localState.editedNotes = {};
        imported.notes.forEach(n => {
          if (baseMap.has(n.id) && JSON.stringify(baseMap.get(n.id)) !== JSON.stringify(n)) {
            localState.editedNotes[n.id] = n;
          }
        });
        localState.deletedNoteIds = (baseData.notes || []).filter(n => !impIds.has(n.id)).map(n => n.id);

        if (Array.isArray(imported.knowledge)) {
          const baseKbMap = new Map((baseData.knowledge || []).map(k => [k.id, JSON.stringify(k)]));
          localState.addedKnowledge = imported.knowledge.filter(k => baseKbMap.get(k.id) !== JSON.stringify(k));
        }
        if (Array.isArray(imported.packs)) {
          const extractedCustom = [];
          imported.packs.forEach(pk => {
            if (pk && String(pk.id || '').endsWith('-CUSTOM') && Array.isArray(pk.items)) {
              pk.items.forEach(it => extractedCustom.push({
                mod: pk.module, tier: it.t || 'T1', w: it.w, m: it.m, k: it.k || 'word', tip: it.tip || ''
              }));
            }
          });
          if (extractedCustom.length) localState.customWords = extractedCustom;
        }
        if (imported.meta && Array.isArray(imported.meta.masteredIds)) {
          localState.masteredIds = imported.meta.masteredIds;
        }
        if (imported.meta && imported.meta.srs && typeof imported.meta.srs === 'object') {
          localState.srs = imported.meta.srs;
        }
        if (imported.meta && imported.meta.todayStats && typeof imported.meta.todayStats === 'object') {
          localState.todayStats = imported.meta.todayStats;
        }
        markDirty();
        renderAll();
        showToast('JSON 导入成功（含笔记、词条与 SRS 进度）');
      } catch (err) {
        showToast('导入失败：JSON 格式不正确');
      }
      importInput.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  renderAll();
})();
