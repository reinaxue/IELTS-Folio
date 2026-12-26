  // =========================================================================
  // IELTS Folio V22 · 1:1 Official CD-IELTS (Inspera) Exam Hall Engine
  // Lazy-loads local papers/index.js & papers/<bookId>.js (file:// & local server)
  // =========================================================================

  const CD_LISTEN_BAND = [
    [39, 9.0], [37, 8.5], [35, 8.0], [32, 7.5], [30, 7.0],
    [26, 6.5], [23, 6.0], [18, 5.5], [16, 5.0], [13, 4.5],
    [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5], [2, 2.0], [1, 1.5], [0, 1.0]
  ];
  const CD_READ_BAND = [
    [39, 9.0], [37, 8.5], [35, 8.0], [33, 7.5], [30, 7.0],
    [27, 6.5], [23, 6.0], [19, 5.5], [15, 5.0], [13, 4.5],
    [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5], [2, 2.0], [1, 1.5], [0, 1.0]
  ];
  const CD_NUM_WORDS = {
    '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five',
    '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten',
    '11': 'eleven', '12': 'twelve', '13': 'thirteen', '14': 'fourteen', '15': 'fifteen',
    '16': 'sixteen', '17': 'seventeen', '18': 'eighteen', '19': 'nineteen', '20': 'twenty',
    '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth',
    '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth', '10th': 'tenth'
  };
  const CD_NUM_REV = {};
  Object.keys(CD_NUM_WORDS).forEach(k => { CD_NUM_REV[CD_NUM_WORDS[k]] = k; });

  const CD_MONTH_MAP = {
    jan: 'january', january: 'january',
    feb: 'february', february: 'february',
    mar: 'march', march: 'march',
    apr: 'april', april: 'april',
    may: 'may',
    jun: 'june', june: 'june',
    jul: 'july', july: 'july',
    aug: 'august', august: 'august',
    sep: 'september', sept: 'september', september: 'september',
    oct: 'october', october: 'october',
    nov: 'november', november: 'november',
    dec: 'december', december: 'december'
  };
  const CD_MONTH_ABBRS = {
    january: ['jan'],
    february: ['feb'],
    march: ['mar'],
    april: ['apr'],
    may: ['may'],
    june: ['jun'],
    july: ['jul'],
    august: ['aug'],
    september: ['sep', 'sept'],
    october: ['oct'],
    november: ['nov'],
    december: ['dec']
  };
  const CD_MONTH_RE_SRC = 'jan\\.?|january|feb\\.?|february|mar\\.?|march|apr\\.?|april|may|jun\\.?|june|jul\\.?|july|aug\\.?|august|sep\\.?|sept\\.?|september|oct\\.?|october|nov\\.?|november|dec\\.?|december';
  const CD_DATE_DM_RE = new RegExp(`^(?:the\\s+)?0?([1-9]|[12]\\d|3[01])(?:\\s*(?:st|nd|rd|th))?(?:\\s+of)?\\s+(${CD_MONTH_RE_SRC})$`);
  const CD_DATE_MD_RE = new RegExp(`^(${CD_MONTH_RE_SRC})\\s+(?:the\\s+)?0?([1-9]|[12]\\d|3[01])(?:\\s*(?:st|nd|rd|th))?$`);

  function cdDayOrdinal(dayNum) {
    const n = Number(dayNum);
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return 'th';
    const mod10 = n % 10;
    if (mod10 === 1) return 'st';
    if (mod10 === 2) return 'nd';
    if (mod10 === 3) return 'rd';
    return 'th';
  }

  const CD_MOD_LABELS = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
  const CD_SUITE_ORDER = ['listening', 'reading', 'writing', 'speaking'];

  // Compact built-in fallback paper if sibling papers/index.js is absent
  const CD_FALLBACK_BOOK = {
    bookId: 'builtin',
    bookLabel: '内置精简体验卷 (无外部 papers 目录回退)',
    year: 2026,
    tests: [{
      id: 'BUILTIN-01', bookId: 'builtin', year: 2026, testNum: 1,
      title: 'IELTS Folio Built-in Sample · Test 1',
      listening: {
        totalTimeSec: 600, reviewTimeSec: 120,
        parts: [{
          partNum: 1, title: 'Part 1 · Questions 1–5', audioRel: '',
          transcript: 'Welcome to Northbridge Sports Centre. Membership costs thirty-five pounds per month, and swimming sessions start at 7 am on Tuesdays. Please bring a padlock for the lockers and register at reception.',
          groups: [{
            range: [1, 5], type: 'gap', wordLimit: 'ONE WORD AND/OR A NUMBER', maxWords: 2,
            instruction: 'Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
            body: '### Northbridge Sports Centre\n- Monthly fee: £{{1}}\n- Swimming starts at {{2}} am on {{3}}\n- Bring a {{4}} for lockers and register at {{5}}.'
          }]
        }],
        answers: { '1': ['35', 'thirty-five'], '2': ['7', 'seven'], '3': ['Tuesday', 'Tuesdays'], '4': ['padlock'], '5': ['reception'] }
      },
      reading: {
        totalTimeSec: 900,
        passages: [{
          passageNum: 1, title: 'Compact Urban Libraries', subtitle: 'Built-in offline preview passage',
          paragraphs: [
            { label: 'A', text: 'Modern city libraries have evolved from silent book warehouses into flexible learning hubs offering digital workshops, coworking desks, and community seed banks.' },
            { label: 'B', text: 'Municipal surveys show that extending evening opening hours raises adult attendance by nearly forty percent, particularly among commuters seeking quiet study space.' }
          ],
          groups: [
            { range: [1, 3], type: 'tfng', instruction: 'Choose TRUE, FALSE or NOT GIVEN.', items: [
              { q: 1, prompt: 'Modern city libraries only function as silent storage for printed books.' },
              { q: 2, prompt: 'Longer evening hours increase adult attendance according to city surveys.' },
              { q: 3, prompt: 'All urban libraries now charge an annual membership fee.' }
            ]},
            { range: [4, 5], type: 'gap', wordLimit: 'ONE WORD ONLY', maxWords: 1, instruction: 'Choose ONE WORD ONLY from the passage.', body: '- Libraries now offer digital {{4}} and quiet space for {{5}}.' }
          ]
        }],
        answers: { '1': ['FALSE'], '2': ['TRUE'], '3': ['NOT GIVEN'], '4': ['workshops'], '5': ['commuters'] }
      },
      writing: {
        totalTimeSec: 3600,
        task1: {
          title: 'Writing Task 1', minWords: 150, recommendedMin: 20,
          prompt: 'The chart below compares daily commute modes (Public Transit vs Cycling vs Car) in 2015 and 2025. Summarise the main features and make comparisons.',
          chartSvg: "<svg viewBox='0 0 420 190' style='background:#fff;border:1px solid #cbd5e1;border-radius:6px'><text x='210' y='22' text-anchor='middle' font-size='12' font-weight='700' fill='#111'>Commute Modes (%)</text><line x1='45' y1='150' x2='390' y2='150' stroke='#334155'/><rect x='75' y='80' width='28' height='70' fill='#94a3b8'/><rect x='108' y='52' width='28' height='98' fill='#005eb8'/><text x='105' y='168' text-anchor='middle' font-size='11'>Transit 35→49%</text><rect x='190' y='126' width='28' height='24' fill='#94a3b8'/><rect x='223' y='100' width='28' height='50' fill='#005eb8'/><text x='220' y='168' text-anchor='middle' font-size='11'>Cycling 12→25%</text><rect x='305' y='44' width='28' height='106' fill='#94a3b8'/><rect x='338' y='98' width='28' height='52' fill='#005eb8'/><text x='335' y='168' text-anchor='middle' font-size='11'>Car 53→26%</text></svg>",
          chartDataSummary: 'Public transit rose from 35% (2015) to 49% (2025); cycling more than doubled from 12% to 25%; car share halved from 53% to 26%.',
          topicTags: ['transport', 'trend'], band7Hints: ['Overview: Car dominance declined sharply while public transit and cycling expanded.', 'Key shift: Transit became the leading mode by 2025 (49%).']
        },
        task2: {
          title: 'Writing Task 2', minWords: 250, recommendedMin: 40,
          prompt: 'Some people argue that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?',
          topicTags: ['transport', 'government'], band7Hints: ['Thesis: Strongly agree due to congestion relief and lower urban emissions.', 'Concession: Rural freight corridors still require targeted road maintenance.']
        }
      },
      speaking: {
        part1: { topic: 'Work & Study', questions: ['Do you work or are you a student?', 'What do you enjoy most about your daily routine?', 'How do you usually travel around your city?'] },
        part2: { cueCardTitle: 'Describe a useful skill you learned recently.', cuePoints: ['what the skill is', 'how you learned it', 'how long it took', 'and explain why it is useful to you.'] },
        part3: { topic: 'Lifelong Learning', questions: ['Why is it important for adults to keep learning new skills?', 'Do online courses make traditional classrooms less necessary?'] }
      }
    }]
  };

  // ---- Persistent Engine State ----
  const cdState = {
    indexLoaded: false,
    indexPromise: null,
    booksCache: {},
    mountedAudio: new Map(), // key: "cam20:1:1" or "*:1:1" -> { url, name }
    mountedCount: 0,
    lobbyContainer: null,
    lobbyMode: 'exam', // 'exam' | 'practice'
    lobbyBookFilter: 'all',
    session: null, // Active exam overlay session
    spMediaRecorder: null,
    spStream: null,
    spChunks: [],
    spRecognition: null,
    spRecTimer: null,
    spRecSec: 0,
    spPrepTimer: null,
    spPrepLeft: 0,
    audioEl: null
  };

  // ---- Safe Bridges to Global Helpers & Stage API ----
  function cdEsc(s) {
    if (typeof escapeHtml === 'function') return escapeHtml(s);
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function cdToast(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }
  function cdWords(s) {
    if (typeof countWords === 'function') return countWords(s);
    const m = String(s || '').trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
    return m ? m.length : 0;
  }
  function cdToday() {
    if (typeof getTodayIso === 'function') return getTodayIso();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function cdStageApi() {
    return window.__IELTS_STAGE_API__ || null;
  }
  function cdGetStage(mod) {
    const api = cdStageApi();
    if (api && typeof api.getModuleStage === 'function') {
      try {
        const res = api.getModuleStage(mod);
        if (res && res.stage) return res;
      } catch (e) {}
    }
    return { stage: 'consolidation', label: '巩固提速', scaffoldLevel: 'compact', recommendedMode: 'exam' };
  }
  function cdGetHistory() {
    const api = cdStageApi();
    if (api && typeof api.getMockHistory === 'function') {
      try {
        const h = api.getMockHistory();
        if (Array.isArray(h)) return h;
      } catch (e) {}
    }
    try {
      const raw = localStorage.getItem('ielts_folio_cd_mock_fallback_v16');
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function cdSaveAttempt(rec, syncScores) {
    const api = cdStageApi();
    if (api && typeof api.applyMockScoreToStudyPlan === 'function') {
      try { return api.applyMockScoreToStudyPlan(rec, { syncScores: Boolean(syncScores) }); } catch (e) {}
    }
    try {
      const arr = cdGetHistory();
      const idx = rec && rec.id ? arr.findIndex(x => x && x.id === rec.id) : -1;
      if (idx >= 0) arr[idx] = rec;
      else arr.unshift(rec);
      localStorage.setItem('ielts_folio_cd_mock_fallback_v16', JSON.stringify(arr.slice(0, 80)));
    } catch (e) {}
    return { saved: true, fallback: true };
  }
  function cdAddMissedToSrs(mod, words) {
    const api = cdStageApi();
    if (api && typeof api.addMissedWordsToSrs === 'function') {
      try { return api.addMissedWordsToSrs(mod, words); } catch (e) {}
    }
    return 0;
  }
  function cdGetWritingHints(topicTags) {
    const api = cdStageApi();
    if (api && typeof api.getWritingTopicHints === 'function') {
      try {
        const list = api.getWritingTopicHints(topicTags || []);
        if (Array.isArray(list) && list.length) return list;
      } catch (e) {}
    }
    return [
      { w: 'strike a balance between', m: '在……之间取得平衡' },
      { w: 'pose a significant threat to', m: '对……构成重大威胁' },
      { w: 'yield long-term benefits', m: '产生长期效益' },
      { w: 'exacerbate existing disparities', m: '加剧现有差距' },
      { w: 'play an indispensable role in', m: '在……中发挥不可或缺的作用' },
      { w: 'implement targeted policies', m: '实施有针对性的政策' }
    ];
  }

  // ---- Official Band Score Conversion & Answer Normalizer ----
  function convertBand(mod, rawScore, totalQ) {
    const total = Number(totalQ) || 40;
    const scaled = total === 40 ? rawScore : Math.round((rawScore * 40) / Math.max(1, total));
    const table = mod === 'reading' ? CD_READ_BAND : CD_LISTEN_BAND;
    for (let i = 0; i < table.length; i++) {
      if (scaled >= table[i][0]) return table[i][1];
    }
    return 1.0;
  }

  function normalizeIeltsAnswer(raw) {
    let s = String(raw == null ? '' : raw).trim().toLowerCase();
    s = s.replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');
    s = s.replace(/\bper\s+cent\b/g, '%').replace(/\bpercent\b/g, '%');
    s = s.replace(/^[£$€¥]\s*(?=\d)/, '');
    // Time meridiem normalization BEFORE trailing punctuation trim: a.m./p.m. -> am/pm
    s = s.replace(/(^|[\s\d])([ap])\s*\.\s*m\.?(?=$|[\s,.;:!?()[\]])/g, '$1 $2m');
    s = s.replace(/(\d)(am|pm)\b/g, '$1 $2');
    // Whole-hour time normalization: 11:00 -> 11, 11:00 am -> 11 am
    s = s.replace(/\b0?(\d{1,2}):00\b/g, '$1');
    s = s.replace(/^[,.;:!?()[\]]+|[,.;:!?()[\]]+$/g, '');
    // Strip numeric thousands commas only (e.g. 1,000 kg -> 1000 kg), preserving list commas
    while (/\d,\d{3}(?!\d)/.test(s)) {
      s = s.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
    }
    // Strip trailing decimal zeros (67.50 -> 67.5, 10.00 -> 10), keeping dates like 13.01 / 06.04 intact
    s = s.replace(/(^|[^\d.])(\d+)\.(\d*?[1-9])0+(?=$|[^\d.])/g, '$1$2.$3');
    s = s.replace(/(^|[^\d.])(\d+)\.0+(?=$|[^\d.])/g, '$1$2');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function expandParenOptional(str) {
    const m = str.match(/\(([^()]+)\)/);
    if (!m) return [str];
    const before = str.slice(0, m.index);
    const inside = m[1];
    const after = str.slice(m.index + m[0].length);
    const withOpt = expandParenOptional(`${before} ${inside} ${after}`);
    const withoutOpt = expandParenOptional(`${before} ${after}`);
    return withOpt.concat(withoutOpt);
  }

  function expandSpellingAndForms(normStr) {
    const out = new Set();
    const pushAll = s => {
      const n = normalizeIeltsAnswer(s);
      if (!n) return;
      out.add(n);
      if (n.includes('-')) out.add(n.replace(/-/g, ' '));
      if (n.includes(' ')) out.add(n.replace(/\s+/g, ''));
      if (CD_NUM_WORDS[n]) out.add(CD_NUM_WORDS[n]);
      if (CD_NUM_REV[n]) out.add(CD_NUM_REV[n]);
    };
    pushAll(normStr);

    // Date & month mutual recognition (13 January <-> January 13 <-> 13th January <-> 13 Jan)
    const nBase = normalizeIeltsAnswer(normStr);
    const addDateForms = (dayRaw, monthRaw) => {
      const mKey = String(monthRaw || '').replace(/\.+$/, '');
      const fullM = CD_MONTH_MAP[mKey];
      const dayN = Number(dayRaw);
      if (!fullM || isNaN(dayN) || dayN < 1 || dayN > 31) return;
      const dStr = String(dayN);
      const ord = `${dStr}${cdDayOrdinal(dayN)}`;
      const months = [fullM].concat(CD_MONTH_ABBRS[fullM] || []);
      months.forEach(mon => {
        pushAll(`${dStr} ${mon}`);
        pushAll(`${mon} ${dStr}`);
        pushAll(`${ord} ${mon}`);
        pushAll(`${mon} ${ord}`);
      });
    };
    const dmMatch = nBase.match(CD_DATE_DM_RE);
    if (dmMatch) addDateForms(dmMatch[1], dmMatch[2]);
    const mdMatch = nBase.match(CD_DATE_MD_RE);
    if (mdMatch) addDateForms(mdMatch[2], mdMatch[1]);
    const singleMonthKey = nBase.replace(/\.+$/, '');
    if (CD_MONTH_MAP[singleMonthKey]) {
      const fullM = CD_MONTH_MAP[singleMonthKey];
      pushAll(fullM);
      (CD_MONTH_ABBRS[fullM] || []).forEach(ab => pushAll(ab));
    }

    const toks = nBase.split(' ');
    if (toks.length <= 4) {
      let combos = [''];
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        const vars = new Set([t]);
        if (CD_NUM_WORDS[t]) vars.add(CD_NUM_WORDS[t]);
        if (CD_NUM_REV[t]) vars.add(CD_NUM_REV[t]);
        const tmKey = t.replace(/\.+$/, '');
        if (CD_MONTH_MAP[tmKey]) vars.add(CD_MONTH_MAP[tmKey]);
        if (typeof wfGetSpellingVariants === 'function') {
          wfGetSpellingVariants(t).forEach(v => vars.add(v));
        }
        const next = [];
        combos.forEach(c => {
          vars.forEach(v => {
            if (next.length < 24) next.push(c ? `${c} ${v}` : v);
          });
        });
        combos = next;
      }
      combos.forEach(pushAll);
    }
    return out;
  }

  function expandOfficialKeyVariants(keyList) {
    const accepted = new Set();
    const arr = Array.isArray(keyList) ? keyList : [keyList];
    arr.forEach(entry => {
      if (entry == null) return;
      String(entry).split('/').forEach(branch => {
        expandParenOptional(branch).forEach(expanded => {
          const n = normalizeIeltsAnswer(expanded);
          if (n) expandSpellingAndForms(n).forEach(v => accepted.add(v));
        });
      });
    });
    return accepted;
  }

  function collectAllGroups(mod, sectionData) {
    const list = [];
    if (mod === 'listening') {
      (sectionData.parts || []).forEach(p => {
        (p.groups || []).forEach(g => list.push({ partNum: p.partNum, group: g }));
      });
    } else if (mod === 'reading') {
      (sectionData.passages || []).forEach(p => {
        (p.groups || []).forEach(g => list.push({ partNum: p.passageNum, group: g }));
      });
    }
    return list;
  }

  function isObjectiveVocabWord(ansStr) {
    const clean = String(ansStr || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
    if (!clean || clean.length < 3) return false;
    if (/^(?:[A-Z]|TRUE|FALSE|NOT GIVEN|YES|NO)$/i.test(clean)) return false;
    if (/^[\d.,:%£$€\s-]+$/.test(clean)) return false;
    return /[a-zA-Z]{3,}/.test(clean);
  }

  function gradeObjectiveModule(mod, sectionData, userAnswers) {
    const answersMap = (sectionData && sectionData.answers) || {};
    const qNums = Object.keys(answersMap).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
    const groups = collectAllGroups(mod, sectionData);
    const partByQ = {};
    const typeByQ = {};
    const multiGroups = [];

    groups.forEach(({ partNum, group }) => {
      const r = group.range || [];
      if (r.length === 2) {
        for (let q = r[0]; q <= r[1]; q++) {
          partByQ[q] = partNum;
          typeByQ[q] = group.type || 'gap';
        }
      }
      if (group.type === 'multi' && r.length === 2) {
        multiGroups.push({ start: r[0], end: r[1], partNum });
      }
    });

    const multiResultByQ = {};
    multiGroups.forEach(mg => {
      const targetSet = new Set();
      for (let q = mg.start; q <= mg.end; q++) {
        const raw = answersMap[String(q)];
        const arr = Array.isArray(raw) ? raw : [raw];
        arr.forEach(v => {
          String(v || '').split(/[/,\s]+/).forEach(tok => {
            const up = tok.trim().toUpperCase();
            if (/^[A-Z]$/.test(up)) targetSet.add(up);
          });
        });
      }
      const usedCorrect = new Set();
      for (let q = mg.start; q <= mg.end; q++) {
        const u = String((userAnswers && userAnswers[String(q)]) || '').trim().toUpperCase();
        const isHit = Boolean(u && targetSet.has(u) && !usedCorrect.has(u));
        if (isHit) usedCorrect.add(u);
        multiResultByQ[q] = {
          q,
          partNum: mg.partNum,
          type: 'multi',
          user: u,
          expected: Array.from(targetSet).sort().join(' / '),
          correct: isHit
        };
      }
    });

    const rows = [];
    let correctCount = 0;
    const missedWords = [];

    qNums.forEach(q => {
      if (multiResultByQ[q]) {
        const r = multiResultByQ[q];
        if (r.correct) correctCount++;
        rows.push(r);
        return;
      }
      const rawKey = answersMap[String(q)];
      const accepted = expandOfficialKeyVariants(rawKey);
      const userRaw = String((userAnswers && userAnswers[String(q)]) || '').trim();
      const userNorm = normalizeIeltsAnswer(userRaw);
      let isHit = false;
      if (userNorm) {
        const uVars = expandSpellingAndForms(userNorm);
        for (const v of uVars) {
          if (accepted.has(v)) { isHit = true; break; }
        }
      }
      if (isHit) correctCount++;
      const displayKey = Array.isArray(rawKey) ? rawKey.join(' / ') : String(rawKey || '');
      if (!isHit && isObjectiveVocabWord(displayKey)) {
        const w = displayKey.replace(/\([^)]*\)/g, '').split('/')[0].trim();
        if (w && !missedWords.includes(w)) missedWords.push(w);
      }
      rows.push({
        q,
        partNum: partByQ[q] || 1,
        type: typeByQ[q] || 'gap',
        user: userRaw,
        expected: displayKey,
        correct: isHit
      });
    });

    const total = qNums.length || 40;
    const band = convertBand(mod, correctCount, total);
    return { rawScore: correctCount, totalQuestions: total, band, rows, missedWords };
  }

  // ---- Audio Folder Picker & Smart Cambridge Filename Matcher ----
  function matchAudioFileToKey(filePathStr) {
    const s = String(filePathStr || '').replace(/\\/g, '/');
    if (!/\.(?:mp3|m4a|wav|ogg)$/i.test(s)) return null;
    // Detect book number (cam17..21, 剑17..21, IELTS17..21, C17..21)
    let bookId = '*';
    const bm = s.match(/(?:^|[^a-z0-9])(?:cam|ielts|c)\s*0?(1[0-9]|2[0-5])(?=$|[^0-9])/i)
      || s.match(/剑桥?雅?思?\s*(1[0-9]|2[0-5])/);
    if (bm) bookId = 'cam' + bm[1];
    // Detect test number & part/audio/section number (underscore-safe boundaries)
    const tm = s.match(/(?:^|[^a-z0-9])(?:test|t)\s*[-_ ]?([1-4])(?=$|[^0-9])/i);
    const pm = s.match(/(?:^|[^a-z0-9])(?:part|section|audio|p|s)\s*[-_ ]?([1-4])(?=$|[^0-9])/i);
    if (!tm || !pm) return null;
    return { bookId, testNum: Number(tm[1]), partNum: Number(pm[1]) };
  }

  function handleAudioFolderFiles(fileList) {
    if (!fileList || !fileList.length) return 0;
    let added = 0;
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const rel = f.webkitRelativePath || f.name;
      const m = matchAudioFileToKey(rel);
      if (!m) continue;
      const url = URL.createObjectURL(f);
      const exactKey = `${m.bookId}:${m.testNum}:${m.partNum}`;
      const prev = cdState.mountedAudio.get(exactKey);
      if (prev && prev.url) { try { URL.revokeObjectURL(prev.url); } catch (e) {} }
      cdState.mountedAudio.set(exactKey, { url, name: f.name });
      // Also store wildcard fallback if no book matched or as convenience
      if (m.bookId === '*') {
        cdState.mountedAudio.set(`*:${m.testNum}:${m.partNum}`, { url, name: f.name });
      }
      added++;
    }
    cdState.mountedCount = cdState.mountedAudio.size;
    return added;
  }

  function resolvePartAudioSrc(testObj, partObj) {
    const bId = (testObj && testObj.bookId) || '*';
    const tNum = (testObj && testObj.testNum) || 1;
    const pNum = (partObj && partObj.partNum) || 1;
    const hit = cdState.mountedAudio.get(`${bId}:${tNum}:${pNum}`)
      || cdState.mountedAudio.get(`*:${tNum}:${pNum}`);
    if (hit) return { src: hit.url, label: hit.name, mounted: true };
    if (partObj && partObj.audioRel) return { src: partObj.audioRel, label: partObj.audioRel.split('/').pop(), mounted: false };
    return { src: '', label: '未挂载音频', mounted: false };
  }

  // ---- Dynamic Zero-CORS Script Loader (file:// & local server) ----
  function loadExternalScript(src) {
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = src;
      sc.async = true;
      const cleanup = () => {
        try { if (sc.parentNode) sc.parentNode.removeChild(sc); } catch (e) {}
      };
      sc.onload = () => { cleanup(); resolve(true); };
      sc.onerror = () => { cleanup(); reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(sc);
    });
  }

  function ensurePaperIndex() {
    if (Array.isArray(window.__IELTS_PAPER_INDEX__) && window.__IELTS_PAPER_INDEX__.length) {
      cdState.indexLoaded = true;
      return Promise.resolve(window.__IELTS_PAPER_INDEX__);
    }
    if (cdState.indexPromise) return cdState.indexPromise;
    const p = loadExternalScript('papers/index.js')
      .then(() => {
        if (Array.isArray(window.__IELTS_PAPER_INDEX__) && window.__IELTS_PAPER_INDEX__.length) {
          cdState.indexLoaded = true;
          return window.__IELTS_PAPER_INDEX__;
        }
        // Empty index result: do not permanently lock fallback cache
        cdState.indexLoaded = false;
        cdState.indexPromise = null;
        window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};
        window.__IELTS_PAPERS__.builtin = CD_FALLBACK_BOOK;
        return [fallbackIndexEntry()];
      })
      .catch(() => {
        // Offline / transient load failure: clear promise so next open retries real index
        cdState.indexLoaded = false;
        cdState.indexPromise = null;
        window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};
        window.__IELTS_PAPERS__.builtin = CD_FALLBACK_BOOK;
        return [fallbackIndexEntry()];
      });
    cdState.indexPromise = p;
    return p;
  }

  function fallbackIndexEntry() {
    return {
      bookId: 'builtin',
      bookLabel: CD_FALLBACK_BOOK.bookLabel,
      year: 2026,
      scriptFile: '',
      tests: [{
        id: 'BUILTIN-01', testNum: 1, label: 'Built-in Sample · Test 1',
        topics: { L: 'Sports Centre', R: 'Urban Libraries', W: 'Commute Chart + Transport', S: 'Work & Skills' }
      }]
    };
  }

  function loadBookPack(bookMeta) {
    window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};
    if (bookMeta.bookId === 'builtin') {
      window.__IELTS_PAPERS__.builtin = CD_FALLBACK_BOOK;
      return Promise.resolve(CD_FALLBACK_BOOK);
    }
    if (window.__IELTS_PAPERS__[bookMeta.bookId]) {
      return Promise.resolve(window.__IELTS_PAPERS__[bookMeta.bookId]);
    }
    if (!bookMeta.scriptFile) return Promise.reject(new Error('Missing scriptFile'));
    return loadExternalScript(bookMeta.scriptFile).then(() => {
      const pack = window.__IELTS_PAPERS__[bookMeta.bookId];
      if (!pack) throw new Error('Book pack did not register: ' + bookMeta.bookId);
      return pack;
    });
  }

  // ---- Markdown-Lite Gap Body Renderer ({{N}} inline inputs + tables/lists) ----
  function renderInlineRich(text, answers, extraMeta) {
    // Split on {{N}} tokens
    const parts = String(text || '').split(/(\{\{\d+\}\})/g);
    return parts.map(seg => {
      const m = seg.match(/^\{\{(\d+)\}\}$/);
      if (!m) {
        return cdEsc(seg).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      }
      const q = Number(m[1]);
      const val = (answers && answers[String(q)]) || '';
      const cls = ['cd-gap-input'];
      let fbHtml = '';
      if (extraMeta && extraMeta.checked && extraMeta.gradeMap && extraMeta.gradeMap[q]) {
        const g = extraMeta.gradeMap[q];
        cls.push(g.correct ? 'is-ok' : 'is-bad');
        fbHtml = g.correct
          ? `<span class="cd-instant-fb ok">✓</span>`
          : `<span class="cd-instant-fb bad">✗ ${cdEsc(g.expected)}</span>`;
      }
      return `<span class="cd-blank-wrap" data-q-anchor="${q}"><span class="cd-qnum-tag">${q}</span><input type="text" class="${cls.join(' ')}" data-cd-q="${q}" data-max-words="${extraMeta && extraMeta.maxWords ? extraMeta.maxWords : 0}" value="${cdEsc(val)}" autocomplete="off" spellcheck="false" aria-label="Question ${q}">${fbHtml}</span>`;
    }).join('');
  }

  function renderGapBody(bodyStr, answers, extraMeta) {
    const lines = String(bodyStr || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let inUl = false;
    let tableRows = [];

    const flushUl = () => { if (inUl) { out.push('</ul>'); inUl = false; } };
    const flushTable = () => {
      if (!tableRows.length) return;
      let html = '<table>';
      tableRows.forEach((row, rIdx) => {
        if (rIdx === 1 && row.every(c => /^:?-{2,}:?$/.test(c.trim()))) return;
        const tag = rIdx === 0 ? 'th' : 'td';
        html += '<tr>' + row.map(c => `<${tag}>${renderInlineRich(c.trim(), answers, extraMeta)}</${tag}>`).join('') + '</tr>';
      });
      html += '</table>';
      out.push(html);
      tableRows = [];
    };

    lines.forEach(line => {
      const tr = line.trim();
      if (!tr) { flushUl(); flushTable(); return; }
      if (tr.startsWith('|') && tr.endsWith('|')) {
        flushUl();
        tableRows.push(tr.slice(1, -1).split('|'));
        return;
      }
      flushTable();
      const hm = tr.match(/^#{1,4}\s+(.+)$/);
      if (hm) { flushUl(); out.push(`<h4>${renderInlineRich(hm[1], answers, extraMeta)}</h4>`); return; }
      const lm = tr.match(/^[-*•]\s+(.+)$/);
      if (lm) {
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push(`<li>${renderInlineRich(lm[1], answers, extraMeta)}</li>`);
        return;
      }
      flushUl();
      out.push(`<p>${renderInlineRich(tr, answers, extraMeta)}</p>`);
    });
    flushUl();
    flushTable();
    return `<div class="cd-gap-body">${out.join('')}</div>`;
  }

  // ---- Question Group Renderer (gap / mcq / multi / match / tfng / ynng) ----
  function renderQuestionGroup(g, gIdx, s) {
    const range = g.range || [1, 1];
    const rangeTxt = range[0] === range[1] ? `Question ${range[0]}` : `Questions ${range[0]}–${range[1]}`;
    const isPractice = s.mode === 'practice';
    const checked = Boolean(isPractice && s.checkedGroups[gIdx]);
    let gradeMap = null;
    if (checked) {
      const fullGrade = gradeObjectiveModule(s.module, s.sectionData, s.answers);
      gradeMap = {};
      fullGrade.rows.forEach(r => { gradeMap[r.q] = r; });
    }
    const checkBtn = isPractice
      ? `<button type="button" class="btn btn-sm" data-cd-check-group="${gIdx}">${checked ? '🔄 隐藏核对' : '✓ 核对本组'}</button>`
      : '';
    const wlHtml = g.wordLimit ? `<span class="cd-wordlimit">${cdEsc(g.wordLimit)}</span>` : '';
    const visualHtml = g.chartSvg
      ? `<div class="cd-chart-wrap">${g.chartSvg}</div>`
      : (g.image ? `<div class="cd-chart-wrap"><img src="${cdEsc(g.image)}" alt="Diagram"></div>` : '');
    const optBoxHtml = (Array.isArray(g.optionsBox) && g.optionsBox.length)
      ? `<div class="cd-opt-box"><div class="cd-opt-box-grid">${g.optionsBox.map(o => `<div><strong>${cdEsc(o.key)}</strong> ${cdEsc(o.text)}</div>`).join('')}</div></div>`
      : '';

    let contentHtml = '';
    if (g.type === 'gap') {
      contentHtml = renderGapBody(g.body || '', s.answers, { maxWords: g.maxWords || 0, checked, gradeMap });
    } else if (g.type === 'multi') {
      const pick = Number(g.pick) || (range[1] - range[0] + 1);
      const chosen = [];
      for (let q = range[0]; q <= range[1]; q++) {
        const v = String(s.answers[String(q)] || '').trim().toUpperCase();
        if (v && !chosen.includes(v)) chosen.push(v);
      }
      let fbHtml = '';
      if (checked && gradeMap && gradeMap[range[0]]) {
        fbHtml = `<div style="margin-top:6px;font-size:12.5px;font-weight:700;color:var(--cd-accent);">参考答案：${cdEsc(gradeMap[range[0]].expected)}（顺序不限）</div>`;
      }
      contentHtml = `
        <div class="cd-qitem" data-q-anchor="${range[0]}">
          <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${range[0]}–${range[1]}</span><div>${cdEsc(g.prompt || `Choose ${pick} letters.`)}</div></div>
          <div class="cd-opts-col">
            ${(g.options || []).map(o => {
              const sel = chosen.includes(String(o.key).toUpperCase());
              return `<label class="cd-opt-lbl ${sel ? 'is-selected' : ''}"><input type="checkbox" data-cd-multi-start="${range[0]}" data-cd-multi-end="${range[1]}" data-cd-multi-pick="${pick}" value="${cdEsc(o.key)}" ${sel ? 'checked' : ''}><span><strong>${cdEsc(o.key)}</strong> ${cdEsc(o.text)}</span></label>`;
            }).join('')}
          </div>
          ${fbHtml}
        </div>`;
    } else if (g.type === 'mcq') {
      contentHtml = (g.items || []).map(it => {
        const cur = String(s.answers[String(it.q)] || '').toUpperCase();
        const fb = checked && gradeMap && gradeMap[it.q]
          ? (gradeMap[it.q].correct ? `<span class="cd-instant-fb ok">✓ 正确</span>` : `<span class="cd-instant-fb bad">✗ 答案: ${cdEsc(gradeMap[it.q].expected)}</span>`)
          : '';
        return `
          <div class="cd-qitem ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}">
            <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${it.q}</span><div>${cdEsc(it.prompt)} ${fb}</div></div>
            <div class="cd-opts-col">
              ${(it.options || []).map(o => {
                const sel = cur === String(o.key).toUpperCase();
                return `<label class="cd-opt-lbl ${sel ? 'is-selected' : ''}"><input type="radio" name="cd_q_${it.q}" data-cd-q="${it.q}" value="${cdEsc(o.key)}" ${sel ? 'checked' : ''}><span><strong>${cdEsc(o.key)}</strong> ${cdEsc(o.text)}</span></label>`;
              }).join('')}
            </div>
          </div>`;
      }).join('');
    } else if (g.type === 'tfng' || g.type === 'ynng') {
      const choices = g.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : ['YES', 'NO', 'NOT GIVEN'];
      contentHtml = (g.items || []).map(it => {
        const cur = String(s.answers[String(it.q)] || '').toUpperCase();
        const fb = checked && gradeMap && gradeMap[it.q]
          ? (gradeMap[it.q].correct ? `<span class="cd-instant-fb ok">✓</span>` : `<span class="cd-instant-fb bad">✗ ${cdEsc(gradeMap[it.q].expected)}</span>`)
          : '';
        return `
          <div class="cd-qitem ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}">
            <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${it.q}</span><div>${cdEsc(it.prompt)} ${fb}</div></div>
            <div class="cd-opts-row">
              ${choices.map(ch => `<label class="cd-opt-lbl ${cur === ch ? 'is-selected' : ''}"><input type="radio" name="cd_q_${it.q}" data-cd-q="${it.q}" value="${ch}" ${cur === ch ? 'checked' : ''}><span>${ch}</span></label>`).join('')}
            </div>
          </div>`;
      }).join('');
    } else if (g.type === 'match') {
      const keys = (g.optionsBox || []).map(o => o.key);
      const fallbackKeys = keys.length ? keys : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      contentHtml = (g.items || []).map(it => {
        const cur = String(s.answers[String(it.q)] || '').toUpperCase();
        const fb = checked && gradeMap && gradeMap[it.q]
          ? (gradeMap[it.q].correct ? `<span class="cd-instant-fb ok">✓</span>` : `<span class="cd-instant-fb bad">✗ ${cdEsc(gradeMap[it.q].expected)}</span>`)
          : '';
        return `
          <div class="cd-qitem ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:flex-start;gap:8px;flex:1;min-width:200px;"><span class="cd-qnum-tag">${it.q}</span><span>${cdEsc(it.prompt)} ${fb}</span></div>
            <select class="cd-match-select" data-cd-q="${it.q}" aria-label="Question ${it.q}">
              <option value="">-- 选择 --</option>
              ${fallbackKeys.map(k => `<option value="${cdEsc(k)}" ${cur === String(k).toUpperCase() ? 'selected' : ''}>${cdEsc(k)}</option>`).join('')}
            </select>
          </div>`;
      }).join('');
    }

    return `
      <section class="cd-qgroup">
        <div class="cd-qgroup-head">
          <span class="cd-qgroup-range">${rangeTxt} ${wlHtml}</span>
          ${checkBtn}
        </div>
        <div class="cd-qgroup-inst">${cdEsc(g.instruction || '')}</div>
        ${visualHtml}
        ${optBoxHtml}
        ${contentHtml}
      </section>`;
  }

  // ---- 16kHz Mono WAV Exporter (delegates to shared encoder in 05-exam-shell.js) ----
  async function downloadBlobAsWav(blob, filename) {
    if (!blob) return;
    const triggerDl = (outBlob, outName) => {
      const url = URL.createObjectURL(outBlob);
      const a = document.createElement('a');
      a.href = url; a.download = outName;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
    };
    try {
      if (typeof window !== 'undefined' && typeof window.convertAudioBlobToWav16k === 'function') {
        const res = await window.convertAudioBlobToWav16k(blob);
        const outName = res.converted ? filename : filename.replace(/\.wav$/i, '.' + (res.ext || 'webm'));
        triggerDl(res.blob, outName);
        cdToast(res.converted ? `已导出 16kHz WAV：${outName}` : `已导出原始录音文件：${outName}`);
        return;
      }
      if (typeof window !== 'undefined' && typeof window.encodeAudioBufferToWavBlob === 'function') {
        const arrBuf = await blob.arrayBuffer();
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('No AudioContext');
        const ctx = new AC();
        const decoded = await ctx.decodeAudioData(arrBuf);
        const targetRate = 16000;
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        let rendered = decoded;
        if (OAC) {
          const offline = new OAC(1, Math.max(1, Math.ceil(decoded.duration * targetRate)), targetRate);
          const src = offline.createBufferSource();
          src.buffer = decoded;
          src.connect(offline.destination);
          src.start(0);
          rendered = await offline.startRendering();
        }
        ctx.close().catch(() => {});
        const wavBlob = window.encodeAudioBufferToWavBlob(rendered, targetRate);
        triggerDl(wavBlob, filename);
        cdToast(`已导出 16kHz WAV：${filename}`);
        return;
      }
      throw new Error('WAV encoder unavailable');
    } catch (e) {
      const ext = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(blob && blob.type) : 'webm';
      const fallbackName = filename.replace(/\.wav$/i, '.' + ext);
      triggerDl(blob, fallbackName);
      cdToast('已导出原始录音文件');
    }
  }

  // ---- Exam Hall Lobby Renderer ----
  function renderCdIeltsExamHall(containerEl, opts) {
    if (!containerEl) return;
    cdState.lobbyContainer = containerEl;
    if (opts && opts.mode && (opts.mode === 'exam' || opts.mode === 'practice')) {
      cdState.lobbyMode = opts.mode;
    }
    if (opts && opts.bookId) cdState.lobbyBookFilter = opts.bookId;

    containerEl.innerHTML = `<div class="cd-lobby"><div class="cd-lobby-hero"><div><h2>🖥️ 正在加载 CD-IELTS 真题索引...</h2><div class="cd-lobby-sub">零跨域懒加载本地 papers/index.js</div></div></div></div>`;

    ensurePaperIndex().then(indexList => {
      // Direct launch if caller passed testId / random / module
      if (opts && (opts.testId || opts.random)) {
        launchFromOpts(indexList, opts);
        return;
      }
      paintLobby(containerEl, indexList);
    });
  }

  function pickSmartRandomTest(indexList, bookFilter) {
    const history = cdGetHistory();
    const attemptedIds = new Set(history.map(h => h && h.testId).filter(Boolean));
    const pool = [];
    indexList.forEach(book => {
      if (bookFilter && bookFilter !== 'all' && book.bookId !== bookFilter) return;
      (book.tests || []).forEach(t => pool.push({ book, testMeta: t }));
    });
    if (!pool.length) return null;
    const unattempted = pool.filter(x => !attemptedIds.has(x.testMeta.id));
    const cand = unattempted.length ? unattempted : pool;
    return cand[Math.floor(Math.random() * cand.length)];
  }

  function launchFromOpts(indexList, opts) {
    let picked = null;
    if (opts.testId) {
      for (const book of indexList) {
        const hit = (book.tests || []).find(t => t.id === opts.testId);
        if (hit) { picked = { book, testMeta: hit }; break; }
      }
    }
    if (!picked) picked = pickSmartRandomTest(indexList, opts.bookId || 'all');
    if (!picked) {
      if (cdState.lobbyContainer) paintLobby(cdState.lobbyContainer, indexList);
      return;
    }
    const mod = opts.module && CD_MOD_LABELS[opts.module] ? opts.module : 'listening';
    const mode = opts.mode || cdState.lobbyMode || 'exam';
    const suite = opts.fullSuite ? [...CD_SUITE_ORDER] : null;
    startExamByMeta(picked.book, picked.testMeta.id, mod, mode, suite);
  }

  function paintLobby(containerEl, indexList) {
    const history = cdGetHistory();
    const bestByTestMod = {};
    const attemptedTests = new Set();
    history.forEach(h => {
      if (!h || !h.testId) return;
      attemptedTests.add(h.testId);
      if (h.module && typeof h.band === 'number') {
        const k = `${h.testId}:${h.module}`;
        if (bestByTestMod[k] == null || h.band > bestByTestMod[k]) bestByTestMod[k] = h.band;
      }
    });

    const stageChips = CD_SUITE_ORDER.map(m => {
      const st = cdGetStage(m);
      return `<span class="cd-stage-chip is-${cdEsc(st.stage)}">${CD_MOD_LABELS[m]}·${cdEsc(st.label || st.stage)}</span>`;
    }).join('');

    const yearPills = [`<button type="button" class="cd-pill ${cdState.lobbyBookFilter === 'all' ? 'active' : ''}" data-cd-book="all">全部年份 (${indexList.reduce((a, b) => a + (b.tests ? b.tests.length : 0), 0)} 套)</button>`]
      .concat(indexList.map(b => {
        const shortLabel = b.bookId.startsWith('cam') ? `${b.year} 剑${b.bookId.slice(3)}` : `${b.year} ${b.bookId.toUpperCase()}`;
        return `<button type="button" class="cd-pill ${cdState.lobbyBookFilter === b.bookId ? 'active' : ''}" data-cd-book="${cdEsc(b.bookId)}">${cdEsc(shortLabel)}</button>`;
      })).join('');

    const cards = [];
    indexList.forEach(book => {
      if (cdState.lobbyBookFilter !== 'all' && book.bookId !== cdState.lobbyBookFilter) return;
      (book.tests || []).forEach(t => {
        const done = attemptedTests.has(t.id);
        const scorePills = CD_SUITE_ORDER.map(m => {
          const val = bestByTestMod[`${t.id}:${m}`];
          const abbr = m[0].toUpperCase();
          return `<span class="cd-score-pill ${val != null ? 'has-val' : ''}">${abbr}: ${val != null ? val.toFixed(1) : '--'}</span>`;
        }).join('');
        const topics = t.topics || {};
        const topicHtml = ['L', 'R', 'W', 'S'].filter(k => topics[k]).map(k => `<div><strong>${k}:</strong> ${cdEsc(topics[k])}</div>`).join('');
        cards.push(`
          <div class="cd-test-card">
            <div class="cd-test-head">
              <div>
                <div class="cd-test-title">${cdEsc(t.label || t.id)}</div>
                <div class="cd-test-meta">${cdEsc(book.bookLabel)} · ${book.year} · ID: ${cdEsc(t.id)}</div>
              </div>
              <span class="cd-badge ${done ? 'cd-badge-done' : 'cd-badge-todo'}">${done ? '✓ 已实测' : '待模考'}</span>
            </div>
            <div class="cd-scores-row">${scorePills}</div>
            ${topicHtml ? `<div class="cd-topics-box">${topicHtml}</div>` : ''}
            <div class="cd-card-actions">
              <button type="button" class="btn btn-sm" data-cd-launch="${cdEsc(book.bookId)}|${cdEsc(t.id)}|listening">🎧 听力</button>
              <button type="button" class="btn btn-sm" data-cd-launch="${cdEsc(book.bookId)}|${cdEsc(t.id)}|reading">📖 阅读</button>
              <button type="button" class="btn btn-sm" data-cd-launch="${cdEsc(book.bookId)}|${cdEsc(t.id)}|writing">✍️ 写作</button>
              <button type="button" class="btn btn-sm" data-cd-launch="${cdEsc(book.bookId)}|${cdEsc(t.id)}|speaking">🗣️ 口语</button>
              <button type="button" class="btn btn-primary btn-sm" data-cd-suite="${cdEsc(book.bookId)}|${cdEsc(t.id)}">🚀 全科连考</button>
            </div>
          </div>`);
      });
    });

    const recentHtml = history.length
      ? `<div class="cd-history-panel">
           <strong style="font-size:13.5px;">📈 最近真机模考记录（共 ${history.length} 条）</strong>
           <div class="cd-history-list">
             ${history.slice(0, 8).map(h => `
               <div class="cd-history-row">
                 <span><strong>${cdEsc(h.testId || '')}</strong> · ${CD_MOD_LABELS[h.module] || h.module} · <span style="opacity:.75">${h.mode === 'exam' ? '全真考场' : '精练复盘'}</span></span>
                 <span>${h.rawScore != null ? `${h.rawScore}/${h.totalQuestions || 40} · ` : ''}<strong>Band ${typeof h.band === 'number' ? h.band.toFixed(1) : '--'}</strong> · <span style="opacity:.7">${cdEsc(h.date || '')}</span></span>
               </div>`).join('')}
           </div>
         </div>`
      : '';

    containerEl.innerHTML = `
      <div class="cd-lobby">
        <div class="cd-lobby-hero">
          <div>
            <h2>🖥️ CD-IELTS 1:1 全真机考考场 <span class="cd-badge cd-badge-done">Inspera 仿真</span></h2>
            <div class="cd-lobby-sub">支持白/黑/黄三对比度 · 三级字号 · 右键高亮批注 · 阅读拖拽分栏 · 听力连播与 2:00 检查计时 · 完卷直连 SRS 与学习节奏</div>
          </div>
          <div class="cd-lobby-controls">
            <div class="cd-seg" role="group" aria-label="考场模式">
              <button type="button" class="cd-seg-btn ${cdState.lobbyMode === 'exam' ? 'active' : ''}" data-cd-set-mode="exam">🎓 全真考场模式</button>
              <button type="button" class="cd-seg-btn ${cdState.lobbyMode === 'practice' ? 'active' : ''}" data-cd-set-mode="practice">🧪 精练复盘模式</button>
            </div>
            <button type="button" class="btn btn-sm" id="cd-btn-mount-audio">📂 挂载音频目录${cdState.mountedCount ? ` (${cdState.mountedCount})` : ''}</button>
            <input type="file" id="cd-audio-folder-input" webkitdirectory directory multiple style="display:none">
            <button type="button" class="btn btn-accent-soft btn-sm" id="cd-btn-random-draw">🎲 随机抽卷</button>
          </div>
        </div>

        <div class="cd-stage-strip">
          <strong>当前四科阶段自适应：</strong> ${stageChips}
          <span style="margin-left:auto;font-size:12px;">${cdState.lobbyMode === 'exam' ? '全真模式：听力不可暂停/拖拽 · 阅读禁用 Ctrl+F · 冲刺阶段锁定写作/口语脚手架' : '精练模式：支持暂停快进 · 单组即时核对 · 查看听力原文与分阶脚手架'}</span>
        </div>

        <div class="cd-filter-bar">
          <div class="cd-year-pills">${yearPills}</div>
        </div>

        <div class="cd-test-grid">${cards.join('') || '<div class="cd-lobby-sub">该筛选下暂无试卷。</div>'}</div>
        ${recentHtml}
      </div>`;

    containerEl.querySelectorAll('[data-cd-set-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        cdState.lobbyMode = btn.dataset.cdSetMode;
        triggerCdSnapSave();
        paintLobby(containerEl, indexList);
      });
    });
    containerEl.querySelectorAll('[data-cd-book]').forEach(btn => {
      btn.addEventListener('click', () => {
        cdState.lobbyBookFilter = btn.dataset.cdBook;
        triggerCdSnapSave();
        paintLobby(containerEl, indexList);
      });
    });
    const mountBtn = containerEl.querySelector('#cd-btn-mount-audio');
    const folderInp = containerEl.querySelector('#cd-audio-folder-input');
    if (mountBtn && folderInp) {
      mountBtn.addEventListener('click', () => folderInp.click());
      folderInp.addEventListener('change', () => {
        const cnt = handleAudioFolderFiles(folderInp.files);
        cdToast(cnt ? `成功识别并挂载 ${cnt} 段剑桥听力 MP3！` : '未识别到匹配命名（如 t1_p1.mp3 / Test1 Part1.mp3 / 剑20听力 T1-P1.mp3）的音频文件');
        paintLobby(containerEl, indexList);
      });
    }
    const randBtn = containerEl.querySelector('#cd-btn-random-draw');
    if (randBtn) {
      randBtn.addEventListener('click', () => {
        const picked = pickSmartRandomTest(indexList, cdState.lobbyBookFilter);
        if (!picked) { cdToast('当前没有可抽取的试卷'); return; }
        cdToast(`🎲 已抽取：${picked.testMeta.label || picked.testMeta.id}（优先未做真题）`);
        startExamByMeta(picked.book, picked.testMeta.id, 'listening', cdState.lobbyMode, [...CD_SUITE_ORDER]);
      });
    }
    containerEl.querySelectorAll('[data-cd-launch]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [bId, tId, mod] = btn.dataset.cdLaunch.split('|');
        const book = indexList.find(b => b.bookId === bId);
        if (book) startExamByMeta(book, tId, mod, cdState.lobbyMode, null);
      });
    });
    containerEl.querySelectorAll('[data-cd-suite]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [bId, tId] = btn.dataset.cdSuite.split('|');
        const book = indexList.find(b => b.bookId === bId);
        if (book) startExamByMeta(book, tId, 'listening', cdState.lobbyMode, [...CD_SUITE_ORDER]);
      });
    });
  }

  function triggerCdSnapSave() {
    if (typeof scheduleViewSnapshot === 'function') scheduleViewSnapshot(400);
    else if (typeof window !== 'undefined' && typeof window.scheduleViewSnapshot === 'function') window.scheduleViewSnapshot(400);
    else if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
    else if (typeof window !== 'undefined' && typeof window.saveViewSnapshot === 'function') window.saveViewSnapshot();
  }

  function triggerCdSnapSaveImmediate() {
    if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
    else if (typeof window !== 'undefined' && typeof window.saveViewSnapshot === 'function') window.saveViewSnapshot();
    else triggerCdSnapSave();
  }

  function cdSpeakingAudioKey(testId, slotKey) {
    return `cd_sp::${String(testId || 'unknown')}::${String(slotKey || 'P1-Q1')}`;
  }

  function cdPickRecorderMime() {
    if (typeof window !== 'undefined' && typeof window.pickSupportedAudioMimeType === 'function') {
      return window.pickSupportedAudioMimeType();
    }
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    const list = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    for (let i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }

  const CD_PANE_ALLOWED_TAGS = new Set([
    'DIV', 'SPAN', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
    'STRONG', 'B', 'EM', 'I', 'U', 'BR', 'HR', 'SECTION', 'LABEL',
    'INPUT', 'SELECT', 'OPTION', 'BUTTON', 'MARK', 'IMG', 'CODE', 'SUP', 'SUB', 'SMALL'
  ]);
  const CD_PANE_DROP_SUBTREE_TAGS = new Set([
    'SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'STYLE', 'LINK', 'META', 'BASE', 'NOSCRIPT', 'MATH', 'APPLET'
  ]);
  const CD_PANE_URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'poster', 'background', 'xlink:href']);

  function isUnsafePaneUri(val) {
    const norm = String(val || '').replace(/[\u0000-\u0020]+/g, '').toLowerCase();
    return norm.startsWith('javascript:') || norm.startsWith('vbscript:') || norm.startsWith('data:text/html');
  }

  function sanitizePaneHtml(rawHtml) {
    const src = String(rawHtml || '');
    if (!src) return '';
    // Prefer real DOMParser / inert <template> whitelist sanitizer in browsers
    try {
      let root = null;
      if (typeof DOMParser === 'function') {
        const doc = new DOMParser().parseFromString(src, 'text/html');
        if (doc && doc.body) root = doc.body;
      } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const tpl = document.createElement('template');
        if (tpl && tpl.content && typeof tpl.content.querySelectorAll === 'function') {
          tpl.innerHTML = src;
          root = tpl.content;
        }
      }
      if (root && typeof root.querySelectorAll === 'function') {
        const walk = node => {
          const children = Array.from(node.childNodes || []);
          for (let i = 0; i < children.length; i++) {
            const ch = children[i];
            if (ch.nodeType === 8) {
              if (ch.parentNode) ch.parentNode.removeChild(ch);
              continue;
            }
            if (ch.nodeType !== 1) continue;
            const tag = String(ch.tagName || '').toUpperCase();
            if (CD_PANE_DROP_SUBTREE_TAGS.has(tag)) {
              if (ch.parentNode) ch.parentNode.removeChild(ch);
              continue;
            }
            if (!CD_PANE_ALLOWED_TAGS.has(tag)) {
              // Unwrap unknown/disallowed container tags while keeping safe text/children
              walk(ch);
              if (ch.parentNode) {
                while (ch.firstChild) ch.parentNode.insertBefore(ch.firstChild, ch);
                ch.parentNode.removeChild(ch);
              }
              continue;
            }
            const attrs = Array.from(ch.attributes || []);
            for (let a = 0; a < attrs.length; a++) {
              const attrName = String(attrs[a].name || '').toLowerCase();
              const attrVal = String(attrs[a].value || '');
              if (attrName.startsWith('on') || attrName === 'srcdoc' || attrName === 'formaction' || attrName === 'xlink:href') {
                ch.removeAttribute(attrs[a].name);
              } else if (CD_PANE_URL_ATTRS.has(attrName) && isUnsafePaneUri(attrVal)) {
                ch.removeAttribute(attrs[a].name);
              } else if (attrName === 'style' && /(?:expression\s*\(|javascript\s*:|vbscript\s*:|@import|url\s*\()/i.test(attrVal)) {
                ch.removeAttribute(attrs[a].name);
              }
            }
            walk(ch);
          }
        };
        walk(root);
        if (root.innerHTML !== undefined) return root.innerHTML;
        const wrap = document.createElement('div');
        wrap.appendChild(root.cloneNode(true));
        return wrap.innerHTML;
      }
    } catch (e) {}
    // Headless non-DOM fallback sanitizer (Node tests without DOMParser/template)
    let clean = src
      .replace(/<\s*(script|iframe|object|embed|svg|style|noscript|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|svg|style|link|meta|base)\b[^>]*\/?>/gi, '');
    clean = clean
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+(?:srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+(href|src|action|poster|background)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '');
    return clean;
  }

  function buildBoundedPaneHtmlCache(rawCache) {
    const out = {};
    if (!rawCache || typeof rawCache !== 'object') return out;
    let totalLen = 0;
    const keys = Object.keys(rawCache);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = sanitizePaneHtml(rawCache[k]);
      if (!v || v.indexOf('cd-hl') === -1) continue;
      if (v.length > 24000) continue;
      if (totalLen + v.length > 60000) break;
      out[k] = v;
      totalLen += v.length;
    }
    return out;
  }

  function getMaxHlIdFromCache(cache) {
    let maxId = 0;
    if (!cache || typeof cache !== 'object') return 1;
    Object.values(cache).forEach(html => {
      const matches = String(html || '').match(/data-hl-id="h(\d+)"/g);
      if (matches) {
        matches.forEach(m => {
          const n = Number(m.replace(/\D+/g, '')) || 0;
          if (n > maxId) maxId = n;
        });
      }
    });
    return maxId + 1;
  }

  function hydrateSpeakingBlobsFromDb(s, extraSlots) {
    if (!s || s.module !== 'speaking' || !s.testObj) return;
    const loader = (typeof loadTopicAudio === 'function')
      ? loadTopicAudio
      : (typeof speakingAudioDb !== 'undefined' && speakingAudioDb && typeof speakingAudioDb.loadLatest === 'function'
          ? (k => speakingAudioDb.loadLatest(k))
          : null);
    if (!loader) return;
    const sp = s.sectionData || {};
    const slots = new Set(Array.isArray(extraSlots) ? extraSlots : []);
    const p1Len = ((sp.part1 && sp.part1.questions) || []).length || 3;
    const p3Len = ((sp.part3 && sp.part3.questions) || []).length || 2;
    for (let i = 1; i <= p1Len; i++) slots.add(`P1-Q${i}`);
    slots.add('P2');
    for (let i = 1; i <= p3Len; i++) slots.add(`P3-Q${i}`);
    const targetSession = s;
    Promise.all(Array.from(slots).map(slotKey =>
      Promise.resolve(loader(cdSpeakingAudioKey(s.testObj.id, slotKey)))
        .then(rec => ({ slotKey, rec }))
        .catch(() => ({ slotKey, rec: null }))
    )).then(results => {
      if (cdState.session !== targetSession) return;
      let restoredAny = false;
      results.forEach(({ slotKey, rec }) => {
        if (targetSession._clearedSpeakingSlots && targetSession._clearedSpeakingSlots.has(slotKey)) return;
        if (rec && rec.blob && !targetSession.speakingBlobs[slotKey]) {
          targetSession.speakingBlobs[slotKey] = rec.blob;
          targetSession.speakingUrls[slotKey] = URL.createObjectURL(rec.blob);
          restoredAny = true;
        }
      });
      if (restoredAny) renderExamOverlay();
    }).catch(() => {});
  }

  // ---- Start Exam Session (Lazy Load Book Pack) ----
  function startExamByMeta(bookMeta, testId, mod, mode, suiteQueue) {
    cdToast(`正在载入 ${testId} (${CD_MOD_LABELS[mod]})...`);
    loadBookPack(bookMeta).then(bookPack => {
      const testObj = (bookPack.tests || []).find(t => t.id === testId) || (bookPack.tests || [])[0];
      if (!testObj) { cdToast('试卷数据缺失：' + testId); return; }
      openCdExamSession(testObj, mod, mode, suiteQueue);
    }).catch(err => {
      cdToast('加载试卷包失败：' + (err && err.message ? err.message : '请检查 papers 目录'));
    });
  }

  function stopExamTimersAndAudio() {
    const s = cdState.session;
    if (s && s.timerHandle) { clearInterval(s.timerHandle); s.timerHandle = null; }
    if (cdState.audioEl) { try { cdState.audioEl.pause(); cdState.audioEl.src = ''; } catch (e) {} }
    if (typeof stopAllAudio === 'function') stopAllAudio();
    stopSpeakingRecorder(true);
    if (cdState.spPrepTimer) { clearInterval(cdState.spPrepTimer); cdState.spPrepTimer = null; }
    cdState.spPrepLeft = 0;
  }

  function openCdExamSession(testObj, mod, mode, suiteQueue, restoreOpts) {
    stopExamTimersAndAudio();
    const ro = (restoreOpts && typeof restoreOpts === 'object') ? restoreOpts : null;
    const sectionData = testObj[mod] || {};
    const stageInfo = cdGetStage(mod);
    let totalSec = Number(sectionData.totalTimeSec) || (mod === 'listening' ? 1800 : (mod === 'speaking' ? 840 : 3600));
    const prevContrast = (ro && ro.contrast) || (cdState.session && cdState.session.contrast) || 'white';
    const prevFont = (ro && ro.fontSize) || (cdState.session && cdState.session.fontSize) || 'std';
    const prevScratch = (ro && typeof ro.scratchpad === 'string') ? ro.scratchpad : ((cdState.session && cdState.session.scratchpad) || '');

    const restoredPaneCache = (ro && ro.paneHtmlCache && typeof ro.paneHtmlCache === 'object')
      ? buildBoundedPaneHtmlCache(ro.paneHtmlCache)
      : {};
    const restoredSubmitted = Boolean(ro && ro.submitted);
    let restoredReport = null;
    if (restoredSubmitted) {
      const rr = (ro && ro.report && typeof ro.report === 'object') ? ro.report : {};
      if (mod === 'listening' || mod === 'reading') {
        const reGraded = gradeObjectiveModule(mod, sectionData, (ro && ro.answers) || {});
        restoredReport = { ...reGraded, durationSec: Number(rr.durationSec) || 0 };
      } else if (mod === 'writing') {
        const wd = (ro && ro.writingDrafts) || { task1: '', task2: '' };
        restoredReport = {
          durationSec: Number(rr.durationSec) || 0,
          wc1: cdWords(wd.task1),
          wc2: cdWords(wd.task2),
          subScores: (rr.subScores && typeof rr.subScores === 'object') ? { ...rr.subScores } : { tr: 6.5, cc: 6.5, lr: 6.5, gra: 6.5 },
          band: typeof rr.band === 'number' ? rr.band : 6.5
        };
      } else {
        restoredReport = {
          durationSec: Number(rr.durationSec) || 0,
          subScores: (rr.subScores && typeof rr.subScores === 'object') ? { ...rr.subScores } : { fc: 6.5, lr: 6.5, gra: 6.5, pr: 6.5 },
          band: typeof rr.band === 'number' ? rr.band : 6.5
        };
      }
    }

    cdState.session = {
      testObj,
      module: mod,
      mode: mode || 'exam',
      stageInfo,
      sectionData,
      suiteQueue: suiteQueue || null,
      contrast: prevContrast,
      fontSize: prevFont,
      splitPct: (ro && typeof ro.splitPct === 'number') ? ro.splitPct : 50,
      partIdx: (ro && typeof ro.partIdx === 'number') ? Math.max(0, ro.partIdx) : 0,
      writingTask: (ro && ro.writingTask === 'task2') ? 'task2' : 'task1',
      speakingPart: (ro && typeof ro.speakingPart === 'number') ? ro.speakingPart : 1,
      speakingQIdx: (ro && typeof ro.speakingQIdx === 'number') ? ro.speakingQIdx : 0,
      activeQ: (ro && typeof ro.activeQ === 'number') ? ro.activeQ : 1,
      answers: (ro && ro.answers && typeof ro.answers === 'object') ? { ...ro.answers } : {},
      writingDrafts: (ro && ro.writingDrafts && typeof ro.writingDrafts === 'object')
        ? { task1: String(ro.writingDrafts.task1 || ''), task2: String(ro.writingDrafts.task2 || '') }
        : { task1: '', task2: '' },
      speakingTranscripts: (ro && ro.speakingTranscripts && typeof ro.speakingTranscripts === 'object') ? { ...ro.speakingTranscripts } : {},
      speakingBlobs: {},
      speakingUrls: {},
      speakingDurations: (ro && ro.speakingDurations && typeof ro.speakingDurations === 'object') ? { ...ro.speakingDurations } : {},
      speakingPrepNote: (ro && typeof ro.speakingPrepNote === 'string') ? ro.speakingPrepNote : '',
      speakingTimerOnly: false,
      reviewed: new Set(ro && Array.isArray(ro.reviewed) ? ro.reviewed : []),
      checkedGroups: (ro && ro.checkedGroups && typeof ro.checkedGroups === 'object') ? { ...ro.checkedGroups } : {},
      showTranscript: Boolean(ro && ro.showTranscript),
      scaffoldOpen: (ro && typeof ro.scaffoldOpen === 'boolean') ? ro.scaffoldOpen : (stageInfo.stage === 'foundation'),
      scratchOpen: Boolean(ro && ro.scratchOpen),
      scratchpad: prevScratch,
      helpOpen: false,
      aiModalOpen: false,
      timerHidden: Boolean(ro && ro.timerHidden),
      totalSec,
      remainSec: (ro && typeof ro.remainSec === 'number') ? Math.max(0, Math.min(totalSec, Math.floor(ro.remainSec))) : totalSec,
      pausedByReload: Boolean(ro && !restoredSubmitted),
      listenPhase: 'ready', // 'ready' | 'playing' | 'review2m' | 'done'
      listenVolume: 0.9,
      listenSpeed: 1.0,
      listenProgressPct: 0,
      audioErrorMsg: '',
      startedAt: (ro && typeof ro.remainSec === 'number')
        ? (Date.now() - Math.max(0, totalSec - Math.max(0, Math.min(totalSec, Math.floor(ro.remainSec)))) * 1000)
        : Date.now(),
      attemptId: (ro && typeof ro.attemptId === 'string') ? ro.attemptId : '',
      autoSaved: Boolean(ro && ro.autoSaved),
      submitted: restoredSubmitted,
      report: restoredReport,
      aiFeedback: (ro && ro.aiFeedback && typeof ro.aiFeedback === 'object') ? ro.aiFeedback : null,
      noteSavedId: (ro && typeof ro.noteSavedId === 'string') ? ro.noteSavedId : '',
      syncedToPlan: Boolean(ro && ro.syncedToPlan),
      srsAdded: Boolean(ro && ro.srsAdded),
      paneHtmlCache: restoredPaneCache, // preserves user highlights across part switches & F5
      hlCounter: getMaxHlIdFromCache(restoredPaneCache),
      timerHandle: null
    };

    ensureOverlayDom();
    if (!cdState.session.pausedByReload && !cdState.session.submitted) startSessionCountdown();
    renderExamOverlay();
    bindGlobalExamKeys(true);
    if (mod === 'speaking') {
      hydrateSpeakingBlobsFromDb(cdState.session, ro && ro.speakingRecordedSlots);
    }
    triggerCdSnapSaveImmediate();
  }

  function resumeCdSessionFromReload() {
    const s = cdState.session;
    if (!s || !s.pausedByReload || s.submitted) return false;
    s.pausedByReload = false;
    s.startedAt = Date.now() - Math.max(0, (Number(s.totalSec) || 0) - (Number(s.remainSec) || 0)) * 1000;
    startSessionCountdown();
    updateTimerDom();
    return true;
  }

  function startSessionCountdown() {
    const s = cdState.session;
    if (!s || s.pausedByReload) return;
    if (s.timerHandle) clearInterval(s.timerHandle);
    s.timerHandle = setInterval(() => {
      if (!cdState.session || cdState.session.submitted || cdState.session.pausedByReload) return;
      const cur = cdState.session;
      // In listening exam mode, main clock pauses while audio drives parts until 2:00 review starts; or ticks down smoothly
      if (cur.remainSec > 0) {
        cur.remainSec--;
        updateTimerDom();
        if (cur.remainSec === 0) {
          if (cur.module === 'listening' && cur.listenPhase === 'review2m') {
            cdToast('⏰ 2 分钟检查时间结束，系统自动交卷！');
            submitCurrentModule();
          } else if (cur.mode === 'exam' && cur.module !== 'speaking') {
            cdToast('⏰ 考试时间到，系统自动交卷！');
            submitCurrentModule();
          }
        }
      }
    }, 1000);
  }

  function fmtClock(sec) {
    const n = Math.max(0, Math.floor(sec));
    const m = Math.floor(n / 60);
    const s = n % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateTimerDom() {
    const s = cdState.session;
    const el = document.getElementById('cd-timer-el');
    if (!s || !el) return;
    if (s.pausedByReload) {
      el.textContent = `⏸ 刷新已暂停 · 点击继续 (${fmtClock(s.remainSec)})`;
      el.className = 'cd-timer is-paused';
      return;
    }
    if (s.timerHidden) {
      el.textContent = '⏱ 已隐藏 (点击显示)';
      el.className = 'cd-timer';
      return;
    }
    const prefix = (s.module === 'listening' && s.listenPhase === 'review2m') ? '检查时间 ' : '⏱ ';
    el.textContent = prefix + fmtClock(s.remainSec);
    el.className = 'cd-timer'
      + (s.listenPhase === 'review2m' ? ' is-review' : (s.remainSec <= 300 ? ' is-red' : (s.remainSec <= 600 ? ' is-amber' : '')));
  }

  function ensureOverlayDom() {
    let ov = document.getElementById('cd-exam-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'cd-exam-overlay';
      ov.className = 'cd-exam-overlay';
      document.body.appendChild(ov);
    }
    let menu = document.getElementById('cd-hl-menu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'cd-hl-menu';
      menu.className = 'cd-hl-menu';
      menu.innerHTML = `<button type="button" data-hl-act="hl">🖍️ Highlight</button><button type="button" data-hl-act="note">📝 Note</button><button type="button" data-hl-act="clear">🧹 Clear</button><button type="button" data-hl-act="clearall">🗑️ Clear all</button>`;
      document.body.appendChild(menu);
    }
    if (!cdState.audioEl) {
      cdState.audioEl = document.createElement('audio');
      cdState.audioEl.preload = 'auto';
    }
    return ov;
  }

  // ---- Highlight & Note Context Menu Engine (Desktop + iPhone/iPad Touch) ----
  let cdPendingRange = null;
  let cdPendingMarkEl = null;
  let cdPendingZoneEl = null;
  let cdSelChangeTimer = null;

  function hideHlMenu() {
    const menu = document.getElementById('cd-hl-menu');
    if (menu) menu.style.display = 'none';
  }

  function saveZoneHighlightsToCache() {
    const s = cdState.session;
    if (!s) return;
    document.querySelectorAll('#cd-exam-overlay .cd-hl-zone[data-hl-key]').forEach(z => {
      if (z.querySelector('mark.cd-hl')) s.paneHtmlCache[z.dataset.hlKey] = z.innerHTML;
      else delete s.paneHtmlCache[z.dataset.hlKey];
    });
    triggerCdSnapSave();
  }

  function isCoarseTouchDevice() {
    return typeof window !== 'undefined' && Boolean(
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      ('ontouchstart' in window && navigator.maxTouchPoints > 0)
    );
  }

  function showHlMenuAt(x, y, hasSel, hasMark, rectOpt) {
    const menu = document.getElementById('cd-hl-menu');
    if (!menu) return;
    menu.querySelector('[data-hl-act="hl"]').style.display = hasSel ? 'inline-block' : 'none';
    menu.querySelector('[data-hl-act="note"]').style.display = hasSel ? 'inline-block' : 'none';
    menu.querySelector('[data-hl-act="clear"]').style.display = hasMark ? 'inline-block' : 'none';
    menu.style.display = 'flex';
    const menuW = Math.min(310, menu.offsetWidth || 280);
    const menuH = menu.offsetHeight || 38;
    const left = Math.min(Math.max(8, window.innerWidth - menuW - 8), Math.max(8, x));
    let top;
    if (isCoarseTouchDevice() && rectOpt) {
      // Position below selection on iOS/iPadOS so it avoids native Copy/Look Up top bar
      const belowTop = rectOpt.bottom + 12;
      top = (belowTop + menuH < window.innerHeight - 12)
        ? belowTop
        : Math.max(12, rectOpt.top - menuH - 12);
    } else {
      top = Math.max(8, y - 44);
    }
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }

  function tryShowHlMenuFromSelection() {
    const s = cdState.session;
    const ov = document.getElementById('cd-exam-overlay');
    if (!s || s.submitted || !ov) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const txt = sel.toString().trim();
    if (!txt) return;
    const r = sel.getRangeAt(0);
    const anc = r.commonAncestorContainer;
    const ancEl = anc && anc.nodeType === 1 ? anc : (anc && anc.parentElement);
    if (!ancEl || ancEl.closest('input,select,textarea,button')) return;
    const zone = ancEl.closest('#cd-exam-overlay .cd-hl-zone');
    if (!zone) return;
    cdPendingRange = r.cloneRange();
    cdPendingZoneEl = zone;
    cdPendingMarkEl = ancEl.closest('mark.cd-hl');
    const rect = r.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;
    showHlMenuAt(rect.left, rect.top, true, Boolean(cdPendingMarkEl), rect);
  }

  function onCdSelectionChange() {
    if (!cdState.session || cdState.session.submitted) return;
    if (cdSelChangeTimer) clearTimeout(cdSelChangeTimer);
    cdSelChangeTimer = setTimeout(() => {
      cdSelChangeTimer = null;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        return;
      }
      tryShowHlMenuFromSelection();
    }, 220);
  }

  function unwrapMarkEl(markEl) {
    if (!markEl || !markEl.parentNode) return;
    const next = markEl.nextSibling;
    if (next && next.nodeType === 1 && next.classList && next.classList.contains('cd-note-dot') && next.dataset.forHl === markEl.dataset.hlId) {
      next.remove();
    }
    const frag = document.createDocumentFragment();
    while (markEl.firstChild) frag.appendChild(markEl.firstChild);
    markEl.parentNode.replaceChild(frag, markEl);
    saveZoneHighlightsToCache();
  }

  function applyHighlightRange(withNote) {
    const s = cdState.session;
    if (!s || !cdPendingRange) return;
    const noteText = withNote ? window.prompt('输入高亮批注内容：', '') : '';
    if (withNote && noteText === null) return;
    try {
      const id = 'h' + (s.hlCounter++);
      const mark = document.createElement('mark');
      mark.className = 'cd-hl';
      mark.dataset.hlId = id;
      if (noteText && noteText.trim()) mark.dataset.note = noteText.trim();
      const contents = cdPendingRange.extractContents();
      mark.appendChild(contents);
      cdPendingRange.insertNode(mark);
      if (noteText && noteText.trim()) {
        const dot = document.createElement('span');
        dot.className = 'cd-note-dot';
        dot.dataset.forHl = id;
        dot.title = noteText.trim();
        dot.textContent = '📝';
        mark.insertAdjacentElement('afterend', dot);
      }
      window.getSelection().removeAllRanges();
      saveZoneHighlightsToCache();
    } catch (e) {
      cdToast('请选择同一段落内的连续文字进行高亮');
    }
    cdPendingRange = null;
    hideHlMenu();
  }

  function bindHighlightHandlers(ov) {
    const menu = document.getElementById('cd-hl-menu');
    if (menu && !menu.dataset.cdBound) {
      menu.dataset.cdBound = '1';
      menu.addEventListener('click', e => {
        const btn = e.target.closest('[data-hl-act]');
        if (!btn) return;
        const act = btn.dataset.hlAct;
        if (act === 'hl') applyHighlightRange(false);
        else if (act === 'note') applyHighlightRange(true);
        else if (act === 'clear' && cdPendingMarkEl) { unwrapMarkEl(cdPendingMarkEl); hideHlMenu(); }
        else if (act === 'clearall' && cdPendingZoneEl) {
          cdPendingZoneEl.querySelectorAll('mark.cd-hl').forEach(m => unwrapMarkEl(m));
          hideHlMenu();
          cdToast('已清空本区域所有高亮与批注');
        }
      });
    }
    ov.querySelectorAll('.cd-hl-zone').forEach(zone => {
      zone.addEventListener('mouseup', e => {
        if (e.target.closest('input,select,textarea,button')) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.rangeCount) {
          const r = sel.getRangeAt(0);
          if (zone.contains(r.commonAncestorContainer) && sel.toString().trim().length > 0) {
            cdPendingRange = r.cloneRange();
            cdPendingZoneEl = zone;
            cdPendingMarkEl = e.target.closest('mark.cd-hl');
            const rect = r.getBoundingClientRect();
            showHlMenuAt(rect.left, rect.top, true, Boolean(cdPendingMarkEl), rect);
            return;
          }
        }
        hideHlMenu();
      });
      zone.addEventListener('touchend', e => {
        if (e.target.closest('input,select,textarea,button')) return;
        setTimeout(() => tryShowHlMenuFromSelection(), 60);
      }, { passive: true });
      zone.addEventListener('contextmenu', e => {
        if (e.target.closest('input,select,textarea')) return;
        e.preventDefault();
        const sel = window.getSelection();
        const hasSel = Boolean(sel && !sel.isCollapsed && sel.rangeCount && zone.contains(sel.getRangeAt(0).commonAncestorContainer) && sel.toString().trim().length > 0);
        cdPendingRange = hasSel ? sel.getRangeAt(0).cloneRange() : null;
        cdPendingZoneEl = zone;
        cdPendingMarkEl = e.target.closest('mark.cd-hl');
        if (hasSel || cdPendingMarkEl || zone.querySelector('mark.cd-hl')) {
          const rect = hasSel ? sel.getRangeAt(0).getBoundingClientRect() : null;
          showHlMenuAt(e.clientX, e.clientY, hasSel, Boolean(cdPendingMarkEl), rect);
        }
      });
      zone.addEventListener('click', e => {
        const dot = e.target.closest('.cd-note-dot');
        const mk = dot ? zone.querySelector(`mark.cd-hl[data-hl-id="${dot.dataset.forHl}"]`) : e.target.closest('mark.cd-hl');
        if (!mk) return;
        const edited = window.prompt('查看/编辑批注（留空仅保留高亮；输入 DELETE 删除此高亮）：', mk.dataset.note || '');
        if (edited === null) return;
        if (edited.trim().toUpperCase() === 'DELETE') { unwrapMarkEl(mk); return; }
        mk.dataset.note = edited.trim();
        let d = zone.querySelector(`.cd-note-dot[data-for-hl="${mk.dataset.hlId}"]`);
        if (edited.trim()) {
          if (!d) {
            d = document.createElement('span');
            d.className = 'cd-note-dot';
            d.dataset.forHl = mk.dataset.hlId;
            d.textContent = '📝';
            mk.insertAdjacentElement('afterend', d);
          }
          d.title = edited.trim();
        } else if (d) {
          d.remove();
        }
        saveZoneHighlightsToCache();
      });
    });
  }

  // ---- Global Keyboard Shortcuts (Official CD-IELTS) ----
  function onCdKeydown(e) {
    const s = cdState.session;
    if (!s) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (s.mode === 'exam') {
        e.preventDefault();
        e.stopPropagation();
        cdToast('🚫 全真考场模式已禁用 Ctrl+F 页面查找（官网规则），请使用段落定位与高亮工具');
      }
      return;
    }
    if (e.key === 'Escape' && s.aiModalOpen) {
      e.preventDefault();
      e.stopPropagation();
      s.aiModalOpen = false;
      renderExamOverlay();
      return;
    }
    if (e.key === 'Escape' && s.helpOpen) {
      e.preventDefault();
      e.stopPropagation();
      s.helpOpen = false;
      renderExamOverlay();
      return;
    }
    if (s.submitted) return;
    if (e.altKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      e.stopPropagation();
      stepQuestion(1);
    } else if (e.altKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      e.stopPropagation();
      stepQuestion(-1);
    } else if (e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      e.stopPropagation();
      toggleReviewQ(s.activeQ);
    }
  }

  function bindGlobalExamKeys(attach) {
    window.removeEventListener('keydown', onCdKeydown, true);
    document.removeEventListener('selectionchange', onCdSelectionChange);
    if (cdSelChangeTimer) { clearTimeout(cdSelChangeTimer); cdSelChangeTimer = null; }
    if (attach) {
      window.addEventListener('keydown', onCdKeydown, true);
      document.addEventListener('selectionchange', onCdSelectionChange);
    }
  }

  function getQuestionNumbersForSession(s) {
    if (s.module !== 'listening' && s.module !== 'reading') return [];
    const ans = (s.sectionData && s.sectionData.answers) || {};
    return Object.keys(ans).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
  }

  function findPartIndexForQ(s, q) {
    const list = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
    for (let i = 0; i < list.length; i++) {
      const gs = list[i].groups || [];
      for (let j = 0; j < gs.length; j++) {
        const r = gs[j].range || [];
        if (q >= r[0] && q <= r[1]) return i;
      }
    }
    return 0;
  }

  function jumpToQuestion(q) {
    const s = cdState.session;
    if (!s) return;
    if (s.module === 'listening' && s.mode === 'exam' && s.listenPhase === 'playing') {
      const targetPart = findPartIndexForQ(s, q);
      if (targetPart !== s.partIdx) {
        cdToast('全真听力播放中，将随音频自动切换下一 Part');
        return;
      }
    }
    s.activeQ = q;
    const targetPart = findPartIndexForQ(s, q);
    if (targetPart !== s.partIdx) {
      saveZoneHighlightsToCache();
      s.partIdx = targetPart;
      renderExamOverlay();
    } else {
      updateBottomBarDom();
    }
    setTimeout(() => {
      const ov = document.getElementById('cd-exam-overlay');
      if (!ov) return;
      const inp = ov.querySelector(`[data-cd-q="${q}"]`);
      const anchor = ov.querySelector(`[data-q-anchor="${q}"]`) || inp;
      if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (inp && inp.focus) inp.focus();
    }, 30);
  }

  function stepQuestion(delta) {
    const s = cdState.session;
    if (!s) return;
    if (s.module === 'writing') {
      s.writingTask = s.writingTask === 'task1' ? 'task2' : 'task1';
      renderExamOverlay();
      return;
    }
    if (s.module === 'speaking') {
      advanceSpeakingStep(delta);
      return;
    }
    const qNums = getQuestionNumbersForSession(s);
    if (!qNums.length) return;
    const idx = Math.max(0, qNums.indexOf(s.activeQ));
    const nextIdx = Math.max(0, Math.min(qNums.length - 1, idx + delta));
    jumpToQuestion(qNums[nextIdx]);
  }

  function toggleReviewQ(q) {
    const s = cdState.session;
    if (!s) return;
    if (s.reviewed.has(q)) s.reviewed.delete(q);
    else s.reviewed.add(q);
    updateBottomBarDom();
  }

  // ---- Listening Audio Playback Controller ----
  function playListeningPart(partIdx) {
    const s = cdState.session;
    if (!s || s.module !== 'listening') return;
    const parts = s.sectionData.parts || [];
    const part = parts[partIdx];
    if (!part) return;
    const info = resolvePartAudioSrc(s.testObj, part);
    const au = cdState.audioEl;
    s.audioErrorMsg = '';
    if (!info.src) {
      s.audioErrorMsg = '当前 Part 未挂载 MP3（可点击「📂 音频」挂载本地音频目录，或点击「🔊 TTS 朗读原文」试听）';
      renderExamOverlay();
      return;
    }
    au.volume = s.listenVolume;
    au.playbackRate = s.mode === 'exam' ? 1.0 : s.listenSpeed;
    au.src = info.src;
    au.ontimeupdate = () => {
      if (!cdState.session || !au.duration) return;
      cdState.session.listenProgressPct = Math.min(100, (au.currentTime / au.duration) * 100);
      const fill = document.getElementById('cd-audio-fill');
      const tm = document.getElementById('cd-audio-time');
      if (fill) fill.style.width = cdState.session.listenProgressPct.toFixed(1) + '%';
      if (tm) tm.textContent = `${fmtClock(au.currentTime)} / ${fmtClock(au.duration)}`;
    };
    au.onerror = () => {
      if (!cdState.session) return;
      cdState.session.audioErrorMsg = `未能读取音频 (${info.label})：请通过「📂 音频」挂载文件夹，或使用「🔊 TTS 朗读」体验`;
      renderExamOverlay();
    };
    au.onended = () => {
      if (!cdState.session || cdState.session.submitted) return;
      const cur = cdState.session;
      if (cur.mode === 'exam') {
        if (cur.partIdx + 1 < parts.length) {
          saveZoneHighlightsToCache();
          cur.partIdx++;
          const firstG = (parts[cur.partIdx].groups || [])[0];
          if (firstG && firstG.range) cur.activeQ = firstG.range[0];
          renderExamOverlay();
          setTimeout(() => playListeningPart(cur.partIdx), 600);
        } else {
          cur.listenPhase = 'review2m';
          cur.remainSec = Number(cur.sectionData.reviewTimeSec) || 120;
          cdToast('🎧 Part 4 播放结束！已自动进入官方 2:00 答题检查时间');
          renderExamOverlay();
        }
      }
    };
    s.listenPhase = 'playing';
    au.play().catch(() => {
      s.audioErrorMsg = '浏览器拦截自动播放，请点击「▶ 播放音频」手动开始';
      renderExamOverlay();
    });
    renderExamOverlay();
  }

  // ---- Speaking Recorder & Part Timer ----
  function getSpeakingPromptInfo(s) {
    const sp = s.sectionData || {};
    if (s.speakingPart === 1) {
      const qs = (sp.part1 && sp.part1.questions) || ['Tell me about your daily routine.'];
      const qi = Math.min(qs.length - 1, Math.max(0, s.speakingQIdx));
      return { slotKey: `P1-Q${qi + 1}`, partLabel: `Part 1 · ${sp.part1 ? sp.part1.topic : 'Interview'} (${qi + 1}/${qs.length})`, targetSec: 30, text: qs[qi], totalQ: qs.length };
    }
    if (s.speakingPart === 2) {
      const p2 = sp.part2 || {};
      return { slotKey: 'P2', partLabel: 'Part 2 · Cue Card (1m 准备 + 2m 作答)', targetSec: 120, text: p2.cueCardTitle || 'Describe a memorable experience.', cuePoints: p2.cuePoints || [], totalQ: 1 };
    }
    const qs = (sp.part3 && sp.part3.questions) || ['How has technology changed education?'];
    const qi = Math.min(qs.length - 1, Math.max(0, s.speakingQIdx));
    return { slotKey: `P3-Q${qi + 1}`, partLabel: `Part 3 · ${sp.part3 ? sp.part3.topic : 'Discussion'} (${qi + 1}/${qs.length})`, targetSec: 55, text: qs[qi], totalQ: qs.length };
  }

  function advanceSpeakingStep(delta) {
    const s = cdState.session;
    if (!s || s.module !== 'speaking') return;
    stopSpeakingRecorder(true);
    if (cdState.spPrepTimer) { clearInterval(cdState.spPrepTimer); cdState.spPrepTimer = null; }
    cdState.spPrepLeft = 0;
    const info = getSpeakingPromptInfo(s);
    if (delta > 0) {
      if (s.speakingQIdx + 1 < info.totalQ) s.speakingQIdx++;
      else if (s.speakingPart < 3) { s.speakingPart++; s.speakingQIdx = 0; }
    } else {
      if (s.speakingQIdx > 0) s.speakingQIdx--;
      else if (s.speakingPart > 1) { s.speakingPart--; s.speakingQIdx = 0; }
    }
    renderExamOverlay();
  }

  function updateCdSpPrepBtnDom() {
    const btn = document.getElementById('cd-sp-prep-1m');
    if (btn) {
      btn.textContent = cdState.spPrepLeft > 0
        ? `⏱ 1分钟准备计时 (${fmtClock(cdState.spPrepLeft)})`
        : '⏱ 1分钟准备计时';
      btn.classList.toggle('btn-accent-soft', cdState.spPrepLeft > 0);
    }
    const badge = document.getElementById('cd-sp-prep-badge');
    if (badge) {
      if (cdState.spPrepLeft > 0) {
        badge.textContent = `⏱ 准备倒计时 ${fmtClock(cdState.spPrepLeft)}`;
        badge.style.display = 'inline-flex';
      } else {
        badge.textContent = '';
        badge.style.display = 'none';
      }
    }
  }

  function stopSpeakingRecorder(silent) {
    if (cdState.spRecTimer) { clearInterval(cdState.spRecTimer); cdState.spRecTimer = null; }
    if (cdState.spRecognition) {
      try {
        cdState.spRecognition.onresult = null;
        cdState.spRecognition.onerror = null;
        cdState.spRecognition.onend = null;
        cdState.spRecognition.stop();
      } catch (e) {}
      cdState.spRecognition = null;
    }
    if (cdState.session) cdState.session.speakingTimerOnly = false;
    const mr = cdState.spMediaRecorder;
    if (mr) {
      if (silent) {
        mr.onstop = null;
        mr.ondataavailable = null;
      }
      if (mr.state !== 'inactive') {
        try { mr.stop(); } catch (e) {}
      }
      if (silent) cdState.spMediaRecorder = null;
    }
    if (silent && cdState.spStream) {
      cdState.spStream.getTracks().forEach(t => t.stop());
      cdState.spStream = null;
    }
  }

  function clearCdSpeakingSlot(s, slotKey) {
    if (!s || !slotKey) return;
    if (!(s._clearedSpeakingSlots instanceof Set)) s._clearedSpeakingSlots = new Set();
    s._clearedSpeakingSlots.add(slotKey);
    if (s.speakingUrls && s.speakingUrls[slotKey]) {
      try { URL.revokeObjectURL(s.speakingUrls[slotKey]); } catch (e) {}
      delete s.speakingUrls[slotKey];
    }
    if (s.speakingBlobs && Object.prototype.hasOwnProperty.call(s.speakingBlobs, slotKey)) {
      delete s.speakingBlobs[slotKey];
    }
    if (s.speakingDurations && Object.prototype.hasOwnProperty.call(s.speakingDurations, slotKey)) {
      delete s.speakingDurations[slotKey];
    }
    if (s.speakingTranscripts && Object.prototype.hasOwnProperty.call(s.speakingTranscripts, slotKey)) {
      delete s.speakingTranscripts[slotKey];
    }
    const ta = document.getElementById('cd-sp-transcript');
    if (ta) ta.value = '';
    const audioKey = (s.testObj && s.testObj.id) ? cdSpeakingAudioKey(s.testObj.id, slotKey) : '';
    if (audioKey) {
      if (typeof deleteTopicAudio === 'function') {
        deleteTopicAudio(audioKey);
      } else if (typeof speakingAudioDb !== 'undefined' && speakingAudioDb && typeof speakingAudioDb.deleteLatest === 'function') {
        speakingAudioDb.deleteLatest(audioKey);
      }
    }
    triggerCdSnapSave();
  }

  function startSpeakingTimerOnly(slotKey) {
    const s = cdState.session;
    if (!s) return;
    stopSpeakingRecorder(true);
    if (slotKey) clearCdSpeakingSlot(s, slotKey);
    s.speakingTimerOnly = true;
    cdState.spRecSec = 0;
    cdState.spRecTimer = setInterval(() => {
      cdState.spRecSec++;
      const el = document.getElementById('cd-sp-rec-clock');
      if (el) el.textContent = fmtClock(cdState.spRecSec);
    }, 1000);
    renderExamOverlay();
  }

  async function startSpeakingRecorder(slotKey) {
    const s = cdState.session;
    if (!s) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      s.audioErrorMsg = '当前环境浏览器限制麦克风，已切换为「计时 + 文字转写」模式；如需录音请使用本机访问或开启证书安全连接';
      cdToast(s.audioErrorMsg);
      startSpeakingTimerOnly(slotKey);
      return;
    }
    let stream = null;
    try {
      stopSpeakingRecorder(true);
      s.audioErrorMsg = '';
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cdState.session !== s) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
        return;
      }
      const sessionChunks = [];
      const preferredMime = cdPickRecorderMime();
      let mr = null;
      if (preferredMime) {
        try { mr = new MediaRecorder(stream, { mimeType: preferredMime }); } catch (e) { mr = null; }
      }
      if (!mr) mr = new MediaRecorder(stream);
      mr.ondataavailable = ev => { if (ev.data && ev.data.size) sessionChunks.push(ev.data); };
      mr.onstop = () => {
        if (cdState.spMediaRecorder === mr) cdState.spMediaRecorder = null;
        if (cdState.session !== s) {
          stream.getTracks().forEach(t => t.stop());
          if (cdState.spStream === stream) cdState.spStream = null;
          return;
        }
        if (sessionChunks.length) {
          const blob = new Blob(sessionChunks, { type: mr.mimeType || preferredMime || 'audio/webm' });
          if (s.speakingUrls[slotKey]) { try { URL.revokeObjectURL(s.speakingUrls[slotKey]); } catch (e) {} }
          s.speakingBlobs[slotKey] = blob;
          s.speakingUrls[slotKey] = URL.createObjectURL(blob);
          if (!s.speakingDurations) s.speakingDurations = {};
          s.speakingDurations[slotKey] = cdState.spRecSec;
          if (s._clearedSpeakingSlots instanceof Set) s._clearedSpeakingSlots.delete(slotKey);
          if (typeof saveTopicAudio === 'function') {
            saveTopicAudio(cdSpeakingAudioKey(s.testObj.id, slotKey), blob, cdState.spRecSec);
          } else if (typeof speakingAudioDb !== 'undefined' && speakingAudioDb && typeof speakingAudioDb.saveLatest === 'function') {
            speakingAudioDb.saveLatest(cdSpeakingAudioKey(s.testObj.id, slotKey), blob, cdState.spRecSec);
          }
        }
        stream.getTracks().forEach(t => t.stop());
        if (cdState.spStream === stream) cdState.spStream = null;
        triggerCdSnapSave();
        renderExamOverlay();
      };
      mr.start();
      // Confirmed new recording session: wipe previous audio & transcript for current slot only
      clearCdSpeakingSlot(s, slotKey);
      cdState.spStream = stream;
      cdState.spChunks = sessionChunks;
      cdState.spMediaRecorder = mr;
      cdState.spRecSec = 0;
      cdState.spRecTimer = setInterval(() => {
        cdState.spRecSec++;
        const el = document.getElementById('cd-sp-rec-clock');
        if (el) el.textContent = fmtClock(cdState.spRecSec);
      }, 1000);
      // Optional Web Speech API live transcription (local self-check only; synced to user TTS accent)
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          const rec = new SR();
          rec.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          rec.continuous = true;
          rec.interimResults = false;
          rec.onresult = ev => {
            if (cdState.spRecognition !== rec) return;
            let added = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              if (ev.results[i].isFinal) added += ev.results[i][0].transcript + ' ';
            }
            if (added.trim()) {
              s.speakingTranscripts[slotKey] = ((s.speakingTranscripts[slotKey] || '') + ' ' + added.trim()).trim();
              const ta = document.getElementById('cd-sp-transcript');
              if (ta) ta.value = s.speakingTranscripts[slotKey];
              triggerCdSnapSave();
            }
          };
          rec.start();
          cdState.spRecognition = rec;
        } catch (e) {}
      }
      renderExamOverlay();
    } catch (e) {
      if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (err) {} }
      s.audioErrorMsg = '无法访问麦克风，已切换为「计时 + 文字转写」模式；请检查浏览器麦克风权限或安全连接设置';
      cdToast(s.audioErrorMsg);
      startSpeakingTimerOnly(slotKey);
    }
  }

  // ---- Submit & Post-Exam Report ----
  function submitCurrentModule() {
    const s = cdState.session;
    if (!s || s.submitted) return;
    saveZoneHighlightsToCache();
    stopExamTimersAndAudio();
    s.submitted = true;
    const durationSec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
    if (s.module === 'listening' || s.module === 'reading') {
      const graded = gradeObjectiveModule(s.module, s.sectionData, s.answers);
      s.report = { ...graded, durationSec };
    } else if (s.module === 'writing') {
      const wc1 = cdWords(s.writingDrafts.task1);
      const wc2 = cdWords(s.writingDrafts.task2);
      s.report = { durationSec, wc1, wc2, subScores: { tr: 6.5, cc: 6.5, lr: 6.5, gra: 6.5 }, band: 6.5 };
    } else {
      s.report = { durationSec, subScores: { fc: 6.5, lr: 6.5, gra: 6.5, pr: 6.5 }, band: 6.5 };
    }
    if (!s.attemptId) {
      s.attemptId = `MOCK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
    s.syncedToPlan = false;
    s.autoSaved = true;
    const autoRec = makeAttemptRecord(s, s.report.band, { syncedToPlan: false });
    cdSaveAttempt(autoRec, false);
    renderExamOverlay();
    triggerCdSnapSaveImmediate();
  }

  function buildAiGradingBundle(s) {
    if (s.module === 'writing') {
      const w = s.sectionData || {};
      const t1 = w.task1 || {}, t2 = w.task2 || {};
      return [
        `请作为官方雅思 Academic 写作考官，严格按照 TR/TA、CC、LR、GRA 四项官方评分标准，为以下 ${s.testObj.title} 全真机考作文打分（0.5 步进，Task 2 占 2/3 权重）并给出逐句升格建议：`,
        '',
        `=== TASK 1 (Word count: ${cdWords(s.writingDrafts.task1)} / min ${t1.minWords || 150}) ===`,
        `Prompt: ${t1.prompt || ''}`,
        t1.chartDataSummary ? `Chart Data Summary: ${t1.chartDataSummary}` : '',
        `Candidate Response:\n${s.writingDrafts.task1 || '(未作答)'}`,
        '',
        `=== TASK 2 (Word count: ${cdWords(s.writingDrafts.task2)} / min ${t2.minWords || 250}) ===`,
        `Prompt: ${t2.prompt || ''}`,
        `Candidate Response:\n${s.writingDrafts.task2 || '(未作答)'}`,
        '',
        '请返回以下标准 UTF-8 JSON（可直接粘贴回 CD-IELTS 报告页「📥 导入 AI 批改 JSON」）：',
        '```json',
        '{',
        '  "source": "Antigravity Examiner",',
        '  "overall": 7.0,',
        '  "tr": 7.0,',
        '  "cc": 7.0,',
        '  "lr": 7.5,',
        '  "gra": 7.0,',
        '  "summary": "一句核心总评（Task 1/2 综合表现与冲 7.5/8.0 最大瓶颈）",',
        '  "strengths": ["亮点 1", "亮点 2"],',
        '  "weaknesses": ["核心扣分点 1"],',
        '  "improvements": ["最关键提分动作 1（含具体高分改写对照句）"],',
        '  "revisedEssay": "Band 7.5–8.0+ upgraded model essay or paragraph rewrite."',
        '}',
        '```'
      ].filter(Boolean).join('\n');
    }
    const sp = s.sectionData || {};
    const blobs = s.speakingBlobs || {};
    const durs = s.speakingDurations || {};
    const hasAudio = Object.keys(blobs).length > 0;
    const fmtSlotAudio = slotKey => {
      if (!blobs[slotKey]) return '  · 录音状态：未录制';
      const dur = Number(durs[slotKey]) || 0;
      return `  · 附带音频：${s.testObj.id}_${slotKey}.wav${dur > 0 ? `（时长 ${Math.round(dur)}s）` : ''}`;
    };
    const p1Qs = (sp.part1 && sp.part1.questions) || [];
    const p2 = sp.part2 || {};
    const p3Qs = (sp.part3 && sp.part3.questions) || [];
    const lines = [
      hasAudio
        ? `你是官方 IELTS Speaking Band 9.0 考官。请直接盲听附带的 16kHz \`.wav\` 原声（绝不受任何外部转写干扰），先在 \`verbatimTranscript\` 中忠实还原考生真实开口逐字稿（保留停顿、uh/um、自我修正与真实语法/发音细节），再按 FC/LR/GRA/PR 四项官方标准为以下 ${s.testObj.title} 全真口语作答精准打分并给出 Band 8.0+ 自然口语升格版：`
        : `你是官方 IELTS Speaking Band 9.0 考官。本次为【无录音纯文字降级作答】（考生设备无麦克风，未录制 \`.wav\` 音频），请根据下方考生手动输入的文字作答，按 FC/LR/GRA/PR（PR 可结合文本节奏估分并注明无录音）为以下 ${s.testObj.title} 模拟口语打分并给出 Band 8.0+ 升格版：`,
      '',
      `【Part 1 · ${sp.part1 ? sp.part1.topic : 'Interview'}】`,
      ...p1Qs.flatMap((q, i) => {
        const k = `P1-Q${i + 1}`;
        if (hasAudio) return [`- Q${i + 1}: ${q}`, fmtSlotAudio(k)];
        const manual = (s.speakingTranscripts && s.speakingTranscripts[k]) ? String(s.speakingTranscripts[k]).trim() : '(未填写)';
        return [`- Q${i + 1}: ${q}`, `  · 手动输入作答：${manual}`];
      }),
      '',
      `【Part 2 Cue Card】：${p2.cueCardTitle || ''}`,
      ...(Array.isArray(p2.cuePoints) && p2.cuePoints.length ? [`【题卡要点】：${p2.cuePoints.join(' ; ')}`] : []),
      ...(s.speakingPrepNote && String(s.speakingPrepNote).trim() ? [`【1分钟关键词】：\n${String(s.speakingPrepNote).trim()}`] : []),
      hasAudio
        ? fmtSlotAudio('P2')
        : `  · 手动输入作答：${(s.speakingTranscripts && s.speakingTranscripts.P2 && String(s.speakingTranscripts.P2).trim()) || '(未填写)'}`,
      '',
      `【Part 3 · ${sp.part3 ? sp.part3.topic : 'Discussion'}】`,
      ...p3Qs.flatMap((q, i) => {
        const k = `P3-Q${i + 1}`;
        if (hasAudio) return [`- Q${i + 1}: ${q}`, fmtSlotAudio(k)];
        const manual = (s.speakingTranscripts && s.speakingTranscripts[k]) ? String(s.speakingTranscripts[k]).trim() : '(未填写)';
        return [`- Q${i + 1}: ${q}`, `  · 手动输入作答：${manual}`];
      }),
      '',
      '请返回以下标准 UTF-8 JSON（可直接粘贴回 CD-IELTS 报告页「📥 导入 AI 批改 JSON」）：',
      '```json',
      '{',
      '  "source": "Antigravity Examiner",',
      '  "verbatimTranscript": "Faithful verbatim transcript heard directly from the .wav audio (preserving pauses, uh/um, self-corrections, and exact grammar/wording).",',
      '  "overall": 7.0,',
      '  "fc": 7.0,',
      '  "lr": 7.5,',
      '  "gra": 7.0,',
      '  "pr": 7.0,',
      '  "summary": "核心总评",',
      '  "strengths": ["亮点 1"],',
      '  "improvements": ["最关键提分动作 1（含自然口语替换例句）"],',
      '  "upgradedAnswer": "Natural Band 8.0+ spoken version with contractions and idioms."',
      '}',
      '```'
    ];
    return lines.join('\n');
  }

  function makeAttemptRecord(s, bandOverride, extraOpts) {
    const r = s.report || {};
    const xo = (extraOpts && typeof extraOpts === 'object') ? extraOpts : {};
    const recId = s.attemptId || `MOCK-${Date.now()}`;
    const rec = {
      id: recId,
      testId: s.testObj.id,
      bookId: s.testObj.bookId || '',
      year: s.testObj.year || 2026,
      module: s.module,
      mode: s.mode,
      stage: s.stageInfo ? s.stageInfo.stage : 'consolidation',
      date: cdToday(),
      rawScore: r.rawScore != null ? r.rawScore : null,
      totalQuestions: r.totalQuestions != null ? r.totalQuestions : null,
      band: typeof bandOverride === 'number' ? bandOverride : (typeof r.band === 'number' ? r.band : null),
      durationSec: r.durationSec || 0,
      missedWords: Array.isArray(r.missedWords) ? r.missedWords.slice(0, 40) : [],
      essayWordCount: s.module === 'writing' ? ((r.wc1 || 0) + (r.wc2 || 0)) : 0,
      notes: s.module === 'writing' ? `T1:${r.wc1 || 0}w T2:${r.wc2 || 0}w` : '',
      syncedToPlan: xo.syncedToPlan !== undefined ? Boolean(xo.syncedToPlan) : Boolean(s.syncedToPlan)
    };
    if (s.module === 'writing' && s.writingDrafts) {
      rec.writingDrafts = {
        task1: String(s.writingDrafts.task1 || '').slice(0, 12000),
        task2: String(s.writingDrafts.task2 || '').slice(0, 12000)
      };
    } else if (s.module === 'speaking') {
      const trOut = {};
      Object.keys(s.speakingTranscripts || {}).forEach(k => {
        const val = String(s.speakingTranscripts[k] || '').trim();
        if (val) trOut[k] = val.slice(0, 6000);
      });
      rec.speakingTranscripts = trOut;
      if (s.speakingPrepNote && String(s.speakingPrepNote).trim()) {
        rec.speakingPrepNote = String(s.speakingPrepNote).trim().slice(0, 3000);
      }
    } else if ((s.module === 'listening' || s.module === 'reading') && Array.isArray(r.rows)) {
      rec.missedItems = r.rows
        .filter(row => row && !row.correct)
        .slice(0, 40)
        .map(row => ({
          q: row.q,
          partNum: row.partNum || 1,
          user: String(row.user || '').slice(0, 80),
          expected: String(row.expected || '').slice(0, 120),
          type: String(row.type || 'gap')
        }));
    }
    if (s.aiFeedback && typeof s.aiFeedback === 'object') {
      rec.aiFeedback = s.aiFeedback;
    }
    return rec;
  }

  function parseExaminerAiJson(rawInput, mod) {
    let txt = String(rawInput || '').trim();
    if (!txt) return { ok: false, error: '请先粘贴考官批改 JSON 内容' };
    const fenceMatch = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) txt = fenceMatch[1].trim();
    let parsed = null;
    try {
      parsed = JSON.parse(txt);
    } catch (e) {
      const firstBrace = txt.indexOf('{');
      const lastBrace = txt.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try { parsed = JSON.parse(txt.slice(firstBrace, lastBrace + 1)); } catch (e2) {}
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '无法解析为有效 JSON 对象，请确认格式或完整复制 ```json 代码块' };
    }
    const clampBand = v => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      if (isNaN(n) || n < 0 || n > 9) return null;
      return Math.round(n * 2) / 2;
    };
    const toStrList = v => {
      if (Array.isArray(v)) return v.map(x => (typeof x === 'string' ? x.trim() : (x && (x.text || x.point || x.detail || x.fix) ? String(x.text || x.point || x.detail || x.fix).trim() : ''))).filter(Boolean).slice(0, 12);
      if (typeof v === 'string' && v.trim()) return v.split(/\n+/).map(x => x.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 12);
      return [];
    };

    const rawCrit = parsed.criteria || parsed.subScores || parsed.scores || parsed.dimensions || {};
    const criteria = {};
    const critNotes = {};
    const knownKeys = mod === 'speaking' ? ['fc', 'lr', 'gra', 'pr'] : ['tr', 'ta', 'cc', 'lr', 'gra'];
    const absorbCrit = (k, val) => {
      const low = String(k || '').toLowerCase().replace(/[^a-z]/g, '');
      let mapped = low;
      if (low === 'taskresponse' || low === 'taskachievement' || low === 'trta') mapped = 'tr';
      else if (low === 'coherenceandcohesion' || low === 'coherence') mapped = 'cc';
      else if (low === 'lexicalresource' || low === 'vocabulary') mapped = 'lr';
      else if (low === 'grammaticalrangeandaccuracy' || low === 'grammar') mapped = 'gra';
      else if (low === 'fluencyandcoherence' || low === 'fluency') mapped = 'fc';
      else if (low === 'pronunciation') mapped = 'pr';
      if (!knownKeys.includes(mapped)) return;
      if (val && typeof val === 'object') {
        const b = clampBand(val.band != null ? val.band : (val.score != null ? val.score : val.value));
        if (b !== null) criteria[mapped === 'ta' ? 'tr' : mapped] = b;
        const note = String(val.feedback || val.comment || val.reason || val.summary || '').trim();
        if (note) critNotes[mapped === 'ta' ? 'tr' : mapped] = note.slice(0, 400);
      } else {
        const b = clampBand(val);
        if (b !== null) criteria[mapped === 'ta' ? 'tr' : mapped] = b;
      }
    };
    if (rawCrit && typeof rawCrit === 'object') {
      Object.keys(rawCrit).forEach(k => absorbCrit(k, rawCrit[k]));
    }
    Object.keys(parsed).forEach(k => absorbCrit(k, parsed[k]));

    let band = clampBand(
      parsed.band != null ? parsed.band
        : (parsed.overall != null ? parsed.overall
          : (parsed.overallBand != null ? parsed.overallBand
            : (parsed.overall_band != null ? parsed.overall_band : parsed.score)))
    );
    const critVals = Object.values(criteria);
    if (band === null && critVals.length) {
      const avg = critVals.reduce((a, c) => a + c, 0) / critVals.length;
      band = Math.round(avg * 2) / 2;
    }

    const feedback = String(
      parsed.feedback || parsed.summary || parsed.overallFeedback || parsed.comment || parsed.verdict || ''
    ).trim().slice(0, 2000);
    const verbatimTranscript = String(
      parsed.verbatimTranscript || parsed.verbatim_transcript || parsed.audioTranscript || ''
    ).trim().slice(0, 6000);
    const strengths = toStrList(parsed.strengths || parsed.highlights || parsed.goodPoints || parsed.positives);
    const rawWeak = toStrList(parsed.weaknesses || parsed.issues || parsed.diagnosis);
    const rawImp = toStrList(parsed.improvements || parsed.suggestions || parsed.areasToImprove);
    const weaknesses = Array.from(new Set([...rawWeak, ...rawImp])).slice(0, 12);
    let revisedEssay = '';
    if (typeof parsed.revisedEssay === 'string') revisedEssay = parsed.revisedEssay;
    else if (typeof parsed.upgradedAnswer === 'string') revisedEssay = parsed.upgradedAnswer;
    else if (typeof parsed.modelAnswer === 'string') revisedEssay = parsed.modelAnswer;
    else if (typeof parsed.revised === 'string') revisedEssay = parsed.revised;
    else if (typeof parsed.rewrite === 'string') revisedEssay = parsed.rewrite;
    else if (parsed.task1Revised || parsed.task2Revised) {
      revisedEssay = [
        parsed.task1Revised ? `=== Task 1 ===\n${parsed.task1Revised}` : '',
        parsed.task2Revised ? `=== Task 2 ===\n${parsed.task2Revised}` : ''
      ].filter(Boolean).join('\n\n');
    }
    revisedEssay = String(revisedEssay || '').trim().slice(0, 12000);

    if (band === null && !critVals.length && !feedback && !verbatimTranscript && !strengths.length && !weaknesses.length && !revisedEssay) {
      return { ok: false, error: '未识别到有效字段（支持 band/overall/criteria/verbatimTranscript/feedback/strengths/weaknesses/improvements/revisedEssay/upgradedAnswer）' };
    }

    return {
      ok: true,
      data: {
        source: String(parsed.source || 'CD-IELTS AI 考官精批').slice(0, 80),
        band,
        overall: band,
        criteria,
        criteriaNotes: critNotes,
        feedback,
        ...(verbatimTranscript ? { verbatimTranscript } : {}),
        strengths,
        weaknesses,
        revisedEssay,
        updatedAt: typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString()
      }
    };
  }

  function saveCdSessionAsPermanentNote(s) {
    if (!s || (s.module !== 'writing' && s.module !== 'speaking')) return null;
    if (typeof localState === 'undefined' || !localState) {
      cdToast('当前环境无法写入本地笔记库');
      return null;
    }
    if (!Array.isArray(localState.addedNotes)) localState.addedNotes = [];
    const merged = typeof getMergedData === 'function' ? getMergedData() : { notes: [] };
    const usedIds = new Set(((merged && merged.notes) || []).map(n => n && n.id).filter(Boolean));
    let noteId = s.noteSavedId || '';
    if (!noteId) {
      if (typeof allocateNextNoteId === 'function') {
        noteId = allocateNextNoteId(s.module, usedIds);
      } else {
        const pref = s.module === 'writing' ? 'W' : 'S';
        let maxN = 0;
        usedIds.forEach(id => {
          const m = String(id).match(new RegExp(`^${pref}-(\\d+)$`, 'i'));
          if (m) maxN = Math.max(maxN, Number(m[1]) || 0);
        });
        noteId = `${pref}-${String(maxN + 1).padStart(3, '0')}`;
      }
    }

    const ai = s.aiFeedback || null;
    const r = s.report || {};
    const bandStr = typeof r.band === 'number' ? r.band.toFixed(1) : '';
    const diagnosis = [];
    if (ai) {
      (ai.strengths || []).forEach(st => diagnosis.push({ type: 'good', label: '亮点', text: st }));
      (ai.weaknesses || []).forEach(wk => diagnosis.push({ type: 'grammar', label: '改进建议', text: wk }));
    }

    const nowIso = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString();
    const examinerFb = ai ? {
      source: ai.source || 'CD-IELTS AI 考官精批',
      overall: ai.band != null ? ai.band : (typeof r.band === 'number' ? r.band : null),
      ...(ai.criteria || {}),
      scores: ai.criteria || {},
      summary: ai.feedback || '',
      ...(ai.verbatimTranscript ? { verbatimTranscript: ai.verbatimTranscript } : {}),
      strengths: ai.strengths || [],
      improvements: ai.weaknesses || [],
      upgradedAnswer: ai.revisedEssay || '',
      updatedAt: ai.updatedAt || nowIso
    } : undefined;

    let noteObj = null;
    if (s.module === 'writing') {
      const w = s.sectionData || {};
      const t1 = w.task1 || {}, t2 = w.task2 || {};
      const promptStr = [
        t1.prompt ? `[Task 1]\n${t1.prompt}` : '',
        t2.prompt ? `[Task 2]\n${t2.prompt}` : ''
      ].filter(Boolean).join('\n\n');
      const attemptStr = [
        `[Task 1 · ${cdWords(s.writingDrafts.task1)} words]\n${s.writingDrafts.task1 || '(未作答)'}`,
        `[Task 2 · ${cdWords(s.writingDrafts.task2)} words]\n${s.writingDrafts.task2 || '(未作答)'}`
      ].join('\n\n');
      noteObj = {
        id: noteId,
        module: 'writing',
        date: cdToday(),
        updatedAt: nowIso,
        source: `CD-IELTS ${s.testObj.id}`,
        title: `${s.testObj.title} · 写作精析`,
        band: bandStr,
        taskType: 'Task 1 + Task 2',
        prompt: promptStr,
        attempt: attemptStr.slice(0, 24000),
        verdict: (ai && ai.feedback) ? ai.feedback : `CD-IELTS 机考归档（T1:${r.wc1 || 0}w / T2:${r.wc2 || 0}w）`,
        diagnosis,
        baseline: '',
        writingVersions: (ai && ai.revisedEssay) ? [{ tag: 'AI 考官升格范文', text: ai.revisedEssay, note: ai.source || '' }] : [],
        extensions: [],
        tags: ['CD-IELTS', s.testObj.bookId || 'mock', s.testObj.id]
      };
      if (examinerFb) noteObj.examinerFeedback = examinerFb;
    } else {
      const sp = s.sectionData || {};
      const p1Qs = (sp.part1 && sp.part1.questions) || [];
      const p2 = sp.part2 || {};
      const p3Qs = (sp.part3 && sp.part3.questions) || [];
      const promptStr = [
        p1Qs.length ? `[Part 1 · ${sp.part1.topic || ''}]\n` + p1Qs.map((q, i) => `Q${i + 1}: ${q}`).join('\n') : '',
        p2.cueCardTitle ? `[Part 2 Cue Card]\n${p2.cueCardTitle}` : '',
        p3Qs.length ? `[Part 3 · ${sp.part3.topic || ''}]\n` + p3Qs.map((q, i) => `Q${i + 1}: ${q}`).join('\n') : ''
      ].filter(Boolean).join('\n\n');
      const attemptLines = [];
      p1Qs.forEach((_, i) => {
        const val = s.speakingTranscripts[`P1-Q${i + 1}`];
        if (val) attemptLines.push(`[P1-Q${i + 1}] ${val}`);
      });
      if (s.speakingPrepNote) attemptLines.push(`[P2 Prep Note] ${s.speakingPrepNote}`);
      if (s.speakingTranscripts.P2) attemptLines.push(`[P2] ${s.speakingTranscripts.P2}`);
      p3Qs.forEach((_, i) => {
        const val = s.speakingTranscripts[`P3-Q${i + 1}`];
        if (val) attemptLines.push(`[P3-Q${i + 1}] ${val}`);
      });
      noteObj = {
        id: noteId,
        module: 'speaking',
        date: cdToday(),
        updatedAt: nowIso,
        source: `CD-IELTS ${s.testObj.id}`,
        title: `${s.testObj.title} · 口语精析`,
        band: bandStr,
        prompt: promptStr,
        attempt: attemptLines.join('\n\n') || (ai && ai.verbatimTranscript ? ai.verbatimTranscript : '(口语录音作答，未填写文字转写)'),
        verdict: (ai && ai.feedback) ? ai.feedback : `CD-IELTS 口语全真模考归档`,
        diagnosis,
        baseline: '',
        writingVersions: [],
        speakingCard: {
          part: 'Part 1-3',
          cuePoints: Array.isArray(p2.cuePoints) ? p2.cuePoints.slice() : [],
          versions: (ai && ai.revisedEssay) ? [{ tag: 'AI 考官升格示范', text: ai.revisedEssay, note: ai.source || '' }] : [],
          ...(examinerFb ? { examinerFeedback: examinerFb } : {})
        },
        extensions: [],
        tags: ['CD-IELTS', s.testObj.bookId || 'mock', s.testObj.id]
      };
      if (examinerFb) noteObj.examinerFeedback = examinerFb;
    }

    const existIdx = localState.addedNotes.findIndex(n => n && n.id === noteId);
    if (existIdx >= 0) localState.addedNotes[existIdx] = noteObj;
    else localState.addedNotes.push(noteObj);
    if (typeof baseData !== 'undefined' && baseData && baseData.meta) {
      baseData.meta.lastUpdated = cdToday();
    }
    if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
    if (typeof markDirty === 'function') markDirty();
    if (typeof renderSidebar === 'function' && typeof getMergedData === 'function') {
      renderSidebar(getMergedData());
    }
    s.noteSavedId = noteId;
    triggerCdSnapSaveImmediate();
    return noteId;
  }

  // ---- Main Exam Overlay Renderer ----
  function renderExamOverlay() {
    const s = cdState.session;
    const ov = document.getElementById('cd-exam-overlay');
    if (!s || !ov) return;

    ov.setAttribute('data-cd-contrast', s.contrast);
    ov.setAttribute('data-cd-font', s.fontSize);

    const topBarHtml = `
      <header class="cd-topbar">
        <div class="cd-top-left">
          <span class="cd-cand-id">CN-IELTS-2026</span>
          <span class="cd-top-title">${cdEsc(s.testObj.title)} · ${CD_MOD_LABELS[s.module]}</span>
          <span class="cd-mode-tag ${s.mode === 'practice' ? 'is-practice' : ''}">${s.mode === 'exam' ? '全真考场' : '精练复盘'}</span>
        </div>
        <div class="cd-top-center">
          <div class="cd-timer" id="cd-timer-el" title="点击隐藏/显示倒计时">⏱ ${fmtClock(s.remainSec)}</div>
        </div>
        <div class="cd-top-right">
          ${s.module === 'listening' ? `
            <span class="cd-vol-wrap">🔊<input type="range" id="cd-vol-slider" min="0" max="1" step="0.05" value="${s.listenVolume}"></span>
            <button type="button" class="cd-tbtn" id="cd-top-mount-audio">📂 音频${cdState.mountedCount ? `(${cdState.mountedCount})` : ''}</button>
            <input type="file" id="cd-top-audio-input" webkitdirectory directory multiple style="display:none">
          ` : ''}
          <button type="button" class="cd-tbtn ${s.contrast === 'white' ? 'active' : ''}" data-cd-contrast="white" title="白底黑字">白底</button>
          <button type="button" class="cd-tbtn ${s.contrast === 'black' ? 'active' : ''}" data-cd-contrast="black" title="黑底白字">黑底白</button>
          <button type="button" class="cd-tbtn ${s.contrast === 'yellow' ? 'active' : ''}" data-cd-contrast="yellow" title="黑底黄字">黑底黄</button>
          <button type="button" class="cd-tbtn ${s.fontSize === 'std' ? 'active' : ''}" data-cd-font="std" title="Standard 16px">A</button>
          <button type="button" class="cd-tbtn ${s.fontSize === 'lg' ? 'active' : ''}" data-cd-font="lg" title="Large 19px">A+</button>
          <button type="button" class="cd-tbtn ${s.fontSize === 'xl' ? 'active' : ''}" data-cd-font="xl" title="Extra Large 22px">A++</button>
          <button type="button" class="cd-tbtn ${s.scratchOpen ? 'active' : ''}" id="cd-btn-scratch">📝 草稿纸</button>
          <button type="button" class="cd-tbtn" id="cd-btn-help">❓ Help</button>
          ${!s.submitted ? `<button type="button" class="cd-tbtn cd-tbtn-submit" id="cd-btn-submit">✓ 交卷评分</button>` : ''}
          <button type="button" class="cd-tbtn cd-tbtn-exit" id="cd-btn-exit">退出</button>
        </div>
      </header>`;

    let mainHtml = '';
    let bottomHtml = '';

    if (s.submitted) {
      mainHtml = renderReportHtml(s);
    } else if (s.module === 'reading') {
      mainHtml = renderReadingWorkspace(s);
      bottomHtml = renderBottomBarHtml(s);
    } else if (s.module === 'listening') {
      mainHtml = renderListeningWorkspace(s);
      bottomHtml = renderBottomBarHtml(s);
    } else if (s.module === 'writing') {
      mainHtml = renderWritingWorkspace(s);
      bottomHtml = renderBottomBarHtml(s);
    } else {
      mainHtml = renderSpeakingWorkspace(s);
      bottomHtml = renderBottomBarHtml(s);
    }

    const scratchHtml = s.scratchOpen ? `
      <div class="cd-scratchpad" id="cd-scratchpad">
        <div class="cd-scratch-head"><span>📝 电子草稿纸 (全科通用)</span><button type="button" class="cd-tbtn" id="cd-scratch-close">收起</button></div>
        <textarea id="cd-scratch-ta" placeholder="记录听力关键词、写作提纲或口语 Part 2 要点...">${cdEsc(s.scratchpad)}</textarea>
      </div>` : '';

    const helpHtml = s.helpOpen ? `
      <div class="cd-modal-backdrop" id="cd-help-backdrop">
        <div class="cd-modal">
          <h3 style="margin:0 0 10px;">❓ CD-IELTS (Inspera) 官方机考快捷键与规则</h3>
          <ul style="margin:0 0 12px;padding-left:18px;line-height:1.7;">
            <li><strong>Tab / Shift+Tab</strong>：在填空框与题项间快速切换</li>
            <li><strong>Alt+N / Alt+P</strong>：下一题 / 上一题（自动跨 Part / Passage）</li>
            <li><strong>Alt+R</strong>：标记 / 取消当前题 Review 复查圆圈</li>
            <li><strong>Ctrl+C / V / X / Z</strong>：支持常规复制/粘贴/撤销</li>
            <li><strong>Ctrl+F</strong>：全真考场模式官方禁用，精练复盘模式开放</li>
            <li><strong>划词或右键</strong>：在阅读文章与听力/阅读题区呼出 <code>Highlight</code> 荧光高亮与 <code>Note</code> 批注</li>
            <li><strong>听力规则</strong>：全真模式 Part 1→4 连续播放不可暂停，结束后自动进入 <strong>2:00 检查倒计时</strong></li>
          </ul>
          <button type="button" class="btn btn-primary btn-sm" id="cd-help-close">我知道了 (Esc)</button>
        </div>
      </div>` : '';

    const aiModalPlaceholder = s.module === 'speaking'
      ? '{"verbatimTranscript": "...", "overall": 7.0, "fc": 7.0, "lr": 7.5, "gra": 7.0, "pr": 7.0, "summary": "...", "strengths": ["..."], "improvements": ["..."], "upgradedAnswer": "..."}'
      : '{"overall": 7.0, "tr": 7.0, "cc": 7.0, "lr": 7.5, "gra": 7.0, "summary": "...", "strengths": ["..."], "weaknesses": ["..."], "improvements": ["..."], "revisedEssay": "..."}';
    const aiModalHtml = s.aiModalOpen ? `
      <div class="cd-modal-backdrop" id="cd-ai-import-backdrop">
        <div class="cd-modal">
          <h3 style="margin:0 0 8px;">📥 导入 AI 考官批改 JSON</h3>
          <div style="font-size:12.5px;opacity:.82;margin-bottom:8px;">支持粘贴考官返回的纯 JSON 或 <code>\`\`\`json</code> 代码块（自动识别 <code>overall</code>/四维分、<code>verbatimTranscript</code>、<code>summary</code>/<code>feedback</code>、<code>strengths</code>、<code>weaknesses</code>/<code>improvements</code>、<code>revisedEssay</code>/<code>upgradedAnswer</code>）。</div>
          <textarea id="cd-ai-json-ta" rows="9" style="width:100%;padding:8px 10px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);font-family:var(--font-mono);font-size:12.5px;box-sizing:border-box;" placeholder='${aiModalPlaceholder}'></textarea>
          <div id="cd-ai-json-err" style="color:#dc2626;font-size:12.5px;margin-top:6px;display:none;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
            <button type="button" class="btn btn-sm" id="cd-ai-import-cancel">取消</button>
            <button type="button" class="btn btn-primary btn-sm" id="cd-ai-import-confirm">✓ 解析并回挂到本次报告</button>
          </div>
        </div>
      </div>` : '';

    ov.innerHTML = topBarHtml + `<div class="cd-workspace">${mainHtml}</div>` + bottomHtml + scratchHtml + helpHtml + aiModalHtml;
    syncAnswersToRestoredControls(ov, s);
    updateTimerDom();
    bindExamOverlayEvents(ov);
    triggerCdSnapSave();
  }

  function syncAnswersToRestoredControls(ov, s) {
    if (!ov || !s || s.submitted || (s.module !== 'listening' && s.module !== 'reading')) return;
    const ans = s.answers || {};
    ov.querySelectorAll('input[type="text"][data-cd-q]').forEach(inp => {
      const v = String(ans[inp.dataset.cdQ] || '');
      if (inp.value !== v) inp.value = v;
    });
    ov.querySelectorAll('input[type="radio"][data-cd-q]').forEach(rad => {
      const cur = String(ans[rad.dataset.cdQ] || '').toUpperCase();
      const sel = cur === String(rad.value || '').toUpperCase();
      rad.checked = sel;
      const lbl = rad.closest('.cd-opt-lbl');
      if (lbl) lbl.classList.toggle('is-selected', sel);
    });
    ov.querySelectorAll('select[data-cd-q]').forEach(sel => {
      const cur = String(ans[sel.dataset.cdQ] || '');
      if (sel.value !== cur) sel.value = cur;
    });
    const multiBoxes = new Set();
    ov.querySelectorAll('input[type="checkbox"][data-cd-multi-start]').forEach(chk => {
      const box = chk.closest('.cd-qitem');
      if (box) multiBoxes.add(box);
    });
    multiBoxes.forEach(box => {
      const first = box.querySelector('input[type="checkbox"][data-cd-multi-start]');
      if (!first) return;
      const st = Number(first.dataset.cdMultiStart);
      const en = Number(first.dataset.cdMultiEnd);
      const chosen = new Set();
      for (let q = st; q <= en; q++) {
        const v = String(ans[String(q)] || '').trim().toUpperCase();
        if (v) chosen.add(v);
      }
      box.querySelectorAll('input[type="checkbox"]').forEach(chk => {
        const sel = chosen.has(String(chk.value || '').toUpperCase());
        chk.checked = sel;
        const lbl = chk.closest('.cd-opt-lbl');
        if (lbl) lbl.classList.toggle('is-selected', sel);
      });
    });
  }

  function renderReadingWorkspace(s) {
    const passages = (s.sectionData && s.sectionData.passages) || [];
    const p = passages[s.partIdx] || passages[0];
    if (!p) return '<div class="cd-pane-single">本卷暂无阅读文章数据。</div>';
    const hlKey = `R-P${p.passageNum}`;
    const qHlKey = `RQ-P${p.passageNum}`;
    const passageInner = s.paneHtmlCache[hlKey] || `
      <h2 class="cd-passage-title">${cdEsc(p.title)}</h2>
      ${p.subtitle ? `<div class="cd-passage-sub">${cdEsc(p.subtitle)}</div>` : ''}
      ${(p.paragraphs || []).map(pa => `<div class="cd-para">${pa.label ? `<span class="cd-para-lbl">${cdEsc(pa.label)}</span>` : ''}<div class="cd-para-txt">${cdEsc(pa.text)}</div></div>`).join('')}`;
    const hasCheckedInPart = (p.groups || []).some((_, i) => Boolean(s.checkedGroups && s.checkedGroups[`R${s.partIdx}_${i}`]));
    const groupsHtml = (!hasCheckedInPart && s.paneHtmlCache[qHlKey])
      ? s.paneHtmlCache[qHlKey]
      : (p.groups || []).map((g, i) => renderQuestionGroup(g, `R${s.partIdx}_${i}`, s)).join('');
    return `
      <div class="cd-split" id="cd-split">
        <div class="cd-pane-left cd-hl-zone" data-hl-key="${hlKey}" style="flex:0 0 ${s.splitPct}%;">${passageInner}</div>
        <div class="cd-splitter" id="cd-splitter" title="拖拽调整分栏比例（双击重置 50/50）"></div>
        <div class="cd-pane-right cd-hl-zone" data-hl-key="${qHlKey}">${groupsHtml}</div>
      </div>`;
  }

  function renderListeningWorkspace(s) {
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const p = parts[s.partIdx] || parts[0];
    if (!p) return '<div class="cd-pane-single">本卷暂无听力数据。</div>';
    const audioInfo = resolvePartAudioSrc(s.testObj, p);
    const isExam = s.mode === 'exam';
    const isPlaying = cdState.audioEl && !cdState.audioEl.paused && cdState.audioEl.src;
    const speedBtns = !isExam
      ? [0.85, 1.0, 1.15, 1.25].map(sp => `<button type="button" class="btn btn-sm ${s.listenSpeed === sp ? 'btn-primary' : ''}" data-cd-speed="${sp}">${sp}x</button>`).join('')
      : '';
    const qHlKey = `LQ-P${p.partNum}`;
    const hasCheckedInPart = (p.groups || []).some((_, i) => Boolean(s.checkedGroups && s.checkedGroups[`L${s.partIdx}_${i}`]));
    const groupsHtml = (!hasCheckedInPart && s.paneHtmlCache[qHlKey])
      ? s.paneHtmlCache[qHlKey]
      : (p.groups || []).map((g, i) => renderQuestionGroup(g, `L${s.partIdx}_${i}`, s)).join('');

    return `
      <div class="cd-pane-single">
        <div class="cd-part-header">
          <div><strong>${cdEsc(p.title || `Part ${p.partNum}`)}</strong> <span style="opacity:.75;font-size:12.5px;">(${cdEsc(audioInfo.label)})</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${!isExam && p.transcript ? `<button type="button" class="btn btn-sm" id="cd-btn-transcript">${s.showTranscript ? '🙈 隐藏原文' : '📄 查看听力原文'}</button>` : ''}
            ${p.transcript ? `<button type="button" class="btn btn-sm" id="cd-btn-tts-part">🔊 TTS 朗读本段</button>` : ''}
          </div>
        </div>
        <div class="cd-audio-strip">
          ${isExam
            ? (s.listenPhase === 'ready'
                ? `<button type="button" class="btn btn-primary btn-sm" id="cd-btn-audio-start">▶ 开始全真听力连播 (Part 1→4)</button>`
                : (s.listenPhase === 'review2m'
                    ? `<strong>✅ 听力播放完毕 · 正在进行官方 2:00 检查倒计时（可自由切换 Part 1–4 核对拼写）</strong>`
                    : `<span>🎧 全真播放中（不可暂停/拖拽）</span>`))
            : `<button type="button" class="btn btn-primary btn-sm" id="cd-btn-audio-toggle">${isPlaying ? '⏸ 暂停' : '▶ 播放'}</button>
               <button type="button" class="btn btn-sm" id="cd-btn-audio-back">-5s</button>
               <button type="button" class="btn btn-sm" id="cd-btn-audio-fwd">+5s</button>
               ${speedBtns}`}
          <div class="cd-audio-progress" id="cd-audio-bar" style="${isExam ? '' : 'cursor:pointer;'}"><div class="cd-audio-fill" id="cd-audio-fill" style="width:${s.listenProgressPct.toFixed(1)}%"></div></div>
          <span id="cd-audio-time" style="font-family:var(--font-mono);font-size:12.5px;">--:--</span>
        </div>
        ${s.audioErrorMsg ? `<div style="margin:-8px 0 12px;font-size:12.5px;color:#b45309;">⚠️ ${cdEsc(s.audioErrorMsg)}</div>` : ''}
        ${(!isExam && s.showTranscript && p.transcript) ? `<div class="cd-transcript-box">${cdEsc(p.transcript)}</div>` : ''}
        <div class="cd-hl-zone" data-hl-key="${qHlKey}">${groupsHtml}</div>
      </div>`;
  }

  function renderWritingWorkspace(s) {
    const w = s.sectionData || {};
    const tKey = s.writingTask === 'task2' ? 'task2' : 'task1';
    const task = w[tKey] || {};
    const draft = s.writingDrafts[tKey] || '';
    const wc = cdWords(draft);
    const minW = Number(task.minWords) || (tKey === 'task1' ? 150 : 250);
    const stage = s.stageInfo ? s.stageInfo.stage : 'consolidation';
    const lockedScaffold = stage === 'sprint' && s.mode === 'exam';
    const hints = lockedScaffold ? [] : cdGetWritingHints(task.topicTags || []);
    const b7 = Array.isArray(task.band7Hints) ? task.band7Hints : [];

    const scaffoldHtml = lockedScaffold
      ? `<div class="cd-scaffold-box">🔒 <strong>冲刺全真模式</strong>：写作阶段脚手架与搭配提示已锁定隐藏，完全模拟真实考场。</div>`
      : `<div class="cd-scaffold-box">
           <div style="display:flex;justify-content:space-between;align-items:center;">
             <strong>🧭 分阶写作脚手架（当前：${cdEsc(s.stageInfo.label || stage)}）</strong>
             <button type="button" class="btn btn-sm" id="cd-btn-toggle-scaffold">${s.scaffoldOpen ? '收起' : '展开搭配与框架'}</button>
           </div>
           ${s.scaffoldOpen ? `
             ${b7.length ? `<ul style="margin:8px 0;padding-left:18px;">${b7.map(h => `<li>${cdEsc(h)}</li>`).join('')}</ul>` : ''}
             <div class="cd-chip-wrap">${hints.slice(0, stage === 'foundation' ? 12 : 6).map(h => `<button type="button" class="cd-hint-chip" data-cd-insert-chip="${cdEsc(h.w)}" title="${cdEsc(h.m || '')}">${cdEsc(h.w)}${stage === 'foundation' && h.m ? ` · ${cdEsc(h.m)}` : ''}</button>`).join('')}</div>
           ` : ''}
         </div>`;

    return `
      <div class="cd-split" id="cd-split">
        <div class="cd-pane-left" style="flex:0 0 ${s.splitPct}%;">
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <button type="button" class="btn btn-sm ${tKey === 'task1' ? 'btn-primary' : ''}" data-cd-wtask="task1">Task 1 (建议 20m · ≥150词 · 已写 ${cdWords(s.writingDrafts.task1)})</button>
            <button type="button" class="btn btn-sm ${tKey === 'task2' ? 'btn-primary' : ''}" data-cd-wtask="task2">Task 2 (建议 40m · ≥250词 · 已写 ${cdWords(s.writingDrafts.task2)})</button>
          </div>
          <h3 style="margin:0 0 8px;">${cdEsc(task.title || tKey.toUpperCase())}</h3>
          <div style="white-space:pre-wrap;margin-bottom:12px;">${cdEsc(task.prompt || '')}</div>
          ${task.chartSvg ? `<div class="cd-chart-wrap">${task.chartSvg}</div>` : (task.chartImg ? `<div class="cd-chart-wrap"><img src="${cdEsc(task.chartImg)}" alt="Task 1 Chart"></div>` : '')}
          ${scaffoldHtml}
        </div>
        <div class="cd-splitter" id="cd-splitter" title="拖拽调整宽度"></div>
        <div class="cd-pane-right">
          <textarea class="cd-writing-editor" id="cd-writing-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Start typing your ${tKey === 'task1' ? 'Task 1' : 'Task 2'} essay here... (Spellcheck disabled per official CD-IELTS rules)">${cdEsc(draft)}</textarea>
          <div class="cd-wc-bar">
            <span id="cd-wc-label" class="${wc >= minW ? 'cd-wc-ok' : ''}">Word count: ${wc} / ${minW}</span>
            <span style="font-size:12px;opacity:.75;">官方拼写检查已关闭 (spellcheck=false)</span>
          </div>
        </div>
      </div>`;
  }

  function renderSpeakingWorkspace(s) {
    const info = getSpeakingPromptInfo(s);
    const isRec = Boolean((cdState.spMediaRecorder && cdState.spMediaRecorder.state === 'recording') || s.speakingTimerOnly);
    const micSupported = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined');
    const url = s.speakingUrls[info.slotKey];
    const tr = s.speakingTranscripts[info.slotKey] || '';
    const hasPrevSlot = Boolean(url || String(tr).trim());
    const startTitle = hasPrevSlot
      ? '点击开始新一轮作答（将自动覆盖本题旧录音与转写）'
      : '点击开始本题录音并计时（再次点击将自动覆盖本题旧内容）';
    const stage = s.stageInfo ? s.stageInfo.stage : 'consolidation';
    const blindLocked = stage === 'sprint' && s.mode === 'exam';

    const scaffoldHtml = blindLocked
      ? `<div class="cd-scaffold-box">🔒 <strong>冲刺全真盲说模式</strong>：已隐藏提示框架，模拟考官面对面即兴作答。</div>`
      : `<div class="cd-scaffold-box">
           <strong>🧭 口语分阶脚手架（${cdEsc(s.stageInfo.label || stage)}）</strong>
           ${s.speakingPart === 2
             ? `<div style="margin-top:6px;">💡 Band 7.0–7.5 四段法：<strong>背景定位 (15s) → 细节描绘 (45s) → 具体经历/故事复用 (40s) → 个人反思升华 (20s)</strong>。可复用 8 大核心个人故事素材（人物/地点/物品/经历串联）！</div>`
             : `<div style="margin-top:6px;">💡 Band 7.0–7.5 结构：<strong>Direct Answer (直接观点) → Reason/Example (个人例子) → Contrast/Nuance (补充对比)</strong>，注意自然重音与停顿。</div>`}
         </div>`;

    const micHintHtml = !micSupported
      ? `<div class="cd-mic-fallback-tip">ℹ️ 当前环境浏览器限制麦克风，已切换为「计时 + 文字转写」模式；如需录音请使用本机访问或开启证书安全连接。</div>`
      : (s.audioErrorMsg ? `<div class="cd-mic-fallback-tip">⚠️ ${cdEsc(s.audioErrorMsg)}</div>` : '');

    return `
      <div class="cd-pane-single">
        <div class="cd-speaking-card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <strong>🗣️ ${cdEsc(info.partLabel)}</strong>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${s.speakingPart === 2 ? `<span id="cd-sp-prep-badge" class="cd-sp-prep-badge" style="display:${cdState.spPrepLeft > 0 ? 'inline-flex' : 'none'};">${cdState.spPrepLeft > 0 ? `⏱ 准备倒计时 ${fmtClock(cdState.spPrepLeft)}` : ''}</span>` : ''}
              <span style="font-size:12.5px;opacity:.8;">目标时长：${info.targetSec}s</span>
            </div>
          </div>
          <div class="cd-sp-cue">
            <div style="font-size:1.08em;font-weight:700;">${cdEsc(info.text)}</div>
            ${info.cuePoints && info.cuePoints.length ? `<ul style="margin:8px 0 0;padding-left:20px;">${info.cuePoints.map(pt => `<li>${cdEsc(pt)}</li>`).join('')}</ul>` : ''}
          </div>
          ${micHintHtml}
          <div class="cd-sp-controls">
            <button type="button" class="btn btn-sm" id="cd-sp-tts">🔊 考官朗读题目</button>
            ${s.speakingPart === 2 ? `<button type="button" class="btn btn-sm ${cdState.spPrepLeft > 0 ? 'btn-accent-soft' : ''}" id="cd-sp-prep-1m">⏱ 1分钟准备计时${cdState.spPrepLeft > 0 ? ` (${fmtClock(cdState.spPrepLeft)})` : ''}</button>` : ''}
            ${!isRec
              ? `<button type="button" class="btn btn-primary btn-sm" id="cd-sp-rec-start" title="${cdEsc(startTitle)}">${micSupported ? '🎙️ 开始录音作答' : '⏱️ 开始计时作答'}</button>`
              : `<button type="button" class="btn btn-sm" style="background:#dc2626;color:#fff;border-color:#dc2626;" id="cd-sp-rec-stop"><span class="cd-rec-dot"></span> ${s.speakingTimerOnly ? '⏹ 停止计时' : '⏹ 停止录音并保存'} (<span id="cd-sp-rec-clock">${fmtClock(cdState.spRecSec)}</span>)</button>`}
            ${url ? `<button type="button" class="btn btn-sm" id="cd-sp-dl-wav">⬇️ 导出 .wav</button>` : ''}
            <button type="button" class="btn btn-sm" id="cd-sp-prev">◀ 上一题</button>
            <button type="button" class="btn btn-sm" id="cd-sp-next">下一题 ▶</button>
          </div>
          ${url ? `<audio controls src="${url}" style="width:100%;margin:8px 0;"></audio>` : ''}
          ${s.speakingPart === 2 ? `<textarea id="cd-sp-prep-note" rows="3" style="width:100%;margin:8px 0;padding:8px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);box-sizing:border-box;" placeholder="Part 2 · 1 分钟准备草稿（仅写关键词）...">${cdEsc(s.speakingPrepNote)}</textarea>` : ''}
          <details class="sp-local-selfcheck" id="cd-sp-local-selfcheck"${!micSupported ? ' open' : ''}>
            <summary class="sp-local-selfcheck-summary">▸ ${micSupported ? '展开本地转写自查（仅本地自查，有 .wav 录音时不发给 AI 考官）' : '展开文字作答区（无录音纯文字降级作答）'}</summary>
            <div class="sp-local-selfcheck-body">
              <textarea id="cd-sp-transcript" rows="4" style="width:100%;padding:8px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);box-sizing:border-box;" placeholder="${micSupported ? '录音时后台自动转写，仅用于本地自查（导出 .wav 发给 AI 考官时绝不附带）...' : '当前设备无麦克风，请在此输入英文作答（完卷后将以纯文字降级模式打包给 AI 考官）...'}">${cdEsc(tr)}</textarea>
            </div>
          </details>
          ${scaffoldHtml}
        </div>
      </div>`;
  }

  function renderBottomBarHtml(s) {
    if (s.module === 'writing') {
      return `<footer class="cd-bottombar"><div class="cd-bot-row"><div class="cd-part-tabs"><button type="button" class="cd-part-tab ${s.writingTask === 'task1' ? 'active' : ''}" data-cd-wtask="task1">Task 1 (${cdWords(s.writingDrafts.task1)}w)</button><button type="button" class="cd-part-tab ${s.writingTask === 'task2' ? 'active' : ''}" data-cd-wtask="task2">Task 2 (${cdWords(s.writingDrafts.task2)}w)</button></div><div><span>快捷键：Alt+N / Alt+P 切换 Task</span></div></div></footer>`;
    }
    if (s.module === 'speaking') {
      return `<footer class="cd-bottombar"><div class="cd-bot-row"><div class="cd-part-tabs">${[1, 2, 3].map(p => `<button type="button" class="cd-part-tab ${s.speakingPart === p ? 'active' : ''}" data-cd-spart="${p}">Part ${p}</button>`).join('')}</div><div><button type="button" class="cd-part-tab" id="cd-bot-prev">◀ Prev</button> <button type="button" class="cd-part-tab" id="cd-bot-next">Next ▶</button></div></div></footer>`;
    }
    const parts = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
    const qNums = getQuestionNumbersForSession(s);
    const tabsHtml = parts.map((p, i) => `<button type="button" class="cd-part-tab ${i === s.partIdx ? 'active' : ''}" data-cd-part="${i}">${s.module === 'listening' ? `Part ${p.partNum}` : `Passage ${p.passageNum}`}</button>`).join('');
    const qBtnsHtml = qNums.map(q => {
      const answered = Boolean(String(s.answers[String(q)] || '').trim());
      const cls = ['cd-qbtn', answered ? 'is-answered' : '', s.activeQ === q ? 'is-active' : '', s.reviewed.has(q) ? 'is-review' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-cd-navq="${q}">${q}</button>`;
    }).join('');
    return `
      <footer class="cd-bottombar" id="cd-bottombar">
        <div class="cd-bot-row">
          <div class="cd-part-tabs">${tabsHtml}</div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="cd-part-tab" id="cd-bot-review">${s.reviewed.has(s.activeQ) ? '🚩 已标记 Review' : '🏳️ 标记 Review (Alt+R)'}</button>
            <button type="button" class="cd-part-tab" id="cd-bot-prev">◀ Prev</button>
            <button type="button" class="cd-part-tab" id="cd-bot-next">Next ▶</button>
          </div>
        </div>
        <div class="cd-qgrid">${qBtnsHtml}</div>
      </footer>`;
  }

  function updateBottomBarDom() {
    const s = cdState.session;
    const bar = document.getElementById('cd-bottombar');
    if (!s || !bar) return;
    bar.querySelectorAll('[data-cd-navq]').forEach(btn => {
      const q = Number(btn.dataset.cdNavq);
      btn.classList.toggle('is-answered', Boolean(String(s.answers[String(q)] || '').trim()));
      btn.classList.toggle('is-active', s.activeQ === q);
      btn.classList.toggle('is-review', s.reviewed.has(q));
    });
    const revBtn = document.getElementById('cd-bot-review');
    if (revBtn) revBtn.textContent = s.reviewed.has(s.activeQ) ? '🚩 已标记 Review' : '🏳️ 标记 Review (Alt+R)';
  }

  function renderAiFeedbackCardHtml(s) {
    const ai = s && s.aiFeedback;
    if (!ai) return '';
    const critEntries = Object.entries(ai.criteria || {});
    const critLabels = { tr: 'TR/TA', cc: 'CC', lr: 'LR', gra: 'GRA', fc: 'FC', pr: 'PR' };
    return `
      <div class="cd-qgroup cd-ai-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <strong>🤖 ${cdEsc(ai.source || 'AI 考官精批结果')}${ai.band != null ? ` · Overall Band ${Number(ai.band).toFixed(1)}` : ''}</strong>
          <button type="button" class="btn btn-primary btn-sm" id="cd-ai-sync-plan" ${s.syncedToPlan ? 'disabled' : ''}>${s.syncedToPlan ? '✅ 已用实测分同步节奏计划' : '📊 用此实测分同步节奏计划'}</button>
        </div>
        ${critEntries.length ? `<div class="cd-ai-crit-row">${critEntries.map(([k, v]) => `<span class="cd-score-pill has-val">${critLabels[k] || k.toUpperCase()}: ${Number(v).toFixed(1)}</span>`).join('')}</div>` : ''}
        ${ai.feedback ? `<div style="margin:8px 0;font-size:13.5px;line-height:1.6;">${cdEsc(ai.feedback)}</div>` : ''}
        ${ai.verbatimTranscript ? `<div class="sf-verbatim-box"><div class="sf-verbatim-head">🎧 考官听音真实逐字稿</div><div class="sf-verbatim-text">${cdEsc(ai.verbatimTranscript)}</div></div>` : ''}
        <div class="cd-ai-grid">
          ${(ai.strengths && ai.strengths.length) ? `<div class="cd-ai-col"><strong>✅ 亮点优势</strong><ul class="cd-ai-list">${ai.strengths.map(x => `<li>${cdEsc(x)}</li>`).join('')}</ul></div>` : ''}
          ${(ai.weaknesses && ai.weaknesses.length) ? `<div class="cd-ai-col"><strong>🔧 提分改错点</strong><ul class="cd-ai-list">${ai.weaknesses.map(x => `<li>${cdEsc(x)}</li>`).join('')}</ul></div>` : ''}
        </div>
        ${ai.revisedEssay ? `<details style="margin-top:10px;"><summary style="cursor:pointer;font-weight:700;font-size:13px;">✨ 展开 AI 考官升格范文 / 示范改写</summary><div style="white-space:pre-wrap;margin-top:8px;font-size:13.5px;line-height:1.65;padding:10px 12px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-panel);">${cdEsc(ai.revisedEssay)}</div></details>` : ''}
      </div>`;
  }

  function renderReportHtml(s) {
    const r = s.report || {};
    const nextMod = s.suiteQueue ? s.suiteQueue[s.suiteQueue.indexOf(s.module) + 1] : null;
    const nextBtnHtml = nextMod ? `<button type="button" class="btn btn-primary" id="cd-rep-next-mod">🚀 继续下一科：${CD_MOD_LABELS[nextMod]} →</button>` : '';
    const autoBadgeHtml = s.autoSaved ? `<span class="cd-badge cd-badge-done">✓ 已自动归档记录（刷新不丢失）</span>` : '';

    if (s.module === 'listening' || s.module === 'reading') {
      const pct = Math.round((r.rawScore * 100) / Math.max(1, r.totalQuestions));
      const missedList = Array.isArray(r.missedWords) ? r.missedWords : [];
      const missedStripHtml = missedList.length
        ? `<div class="cd-qgroup"><strong style="font-size:13.5px;">🔍 错题高频词速查（点击 📖 查离线牛津词典）</strong><div class="cd-missed-chips">${missedList.map(w => `<span class="cd-missed-chip"><span>${cdEsc(w)}</span><button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${cdEsc(w)}" title="查牛津离线词典">📖</button></span>`).join('')}</div></div>`
        : '';
      const rowsHtml = (r.rows || []).map(row => {
        const cleanQuery = isObjectiveVocabWord(row.expected)
          ? String(row.expected || '').replace(/\([^)]*\)/g, '').split('/')[0].trim()
          : '';
        const dictBtn = cleanQuery
          ? ` <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${cdEsc(cleanQuery)}" title="查牛津离线词典">📖</button>`
          : '';
        return `
        <tr class="${row.correct ? 'cd-diff-row-ok' : 'cd-diff-row-bad'}">
          <td><strong>Q${row.q}</strong></td>
          <td>${s.module === 'listening' ? `Part ${row.partNum}` : `P${row.partNum}`}</td>
          <td>${cdEsc(row.user || '(空)')}</td>
          <td><strong>${cdEsc(row.expected)}</strong>${dictBtn}</td>
          <td>${row.correct ? '✅ 正确' : '❌ 错/漏'}</td>
        </tr>`;
      }).join('');
      return `
        <div class="cd-report-wrap">
          <div class="cd-report-hero">
            <div>
              <h2 style="margin:0 0 4px;">📊 ${cdEsc(s.testObj.title)} · ${CD_MOD_LABELS[s.module]} 官方式评分报告 ${autoBadgeHtml}</h2>
              <div style="opacity:.8;font-size:13.5px;">答对 <strong>${r.rawScore} / ${r.totalQuestions}</strong>（正确率 ${pct}%） · 用时 ${fmtClock(r.durationSec)} · 错题高频词 ${missedList.length} 个</div>
            </div>
            <div class="cd-band-big">Band ${r.band.toFixed(1)}</div>
          </div>
          <div class="cd-report-actions">
            <button type="button" class="btn btn-primary" id="cd-rep-sync-score" ${s.syncedToPlan ? 'disabled' : ''}>${s.syncedToPlan ? '✅ 已回写学习节奏' : '📊 回写最新真机分并自动微调学习节奏'}</button>
            ${missedList.length ? `<button type="button" class="btn btn-accent-soft" id="cd-rep-add-srs" ${s.srsAdded ? 'disabled' : ''}>${s.srsAdded ? '✅ 已加入 SRS' : `📥 错题词一键加入 SRS (${missedList.length})`}</button>` : ''}
            ${nextBtnHtml}
            <button type="button" class="btn" id="cd-rep-back-lobby">返回考场大厅</button>
          </div>
          ${missedStripHtml}
          <table class="cd-diff-table">
            <thead><tr><th>题号</th><th>部分</th><th>我的作答</th><th>官方参考答案</th><th>判定</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>`;
    }

    // Writing or Speaking Report
    const subKeys = s.module === 'writing'
      ? [['tr', 'TR/TA 任务回应'], ['cc', 'CC 连贯衔接'], ['lr', 'LR 词汇资源'], ['gra', 'GRA 语法多样性']]
      : [['fc', 'FC 流利度与连贯'], ['lr', 'LR 词汇资源'], ['gra', 'GRA 语法多样性'], ['pr', 'PR 发音清晰度']];
    const bandOpts = [4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0];
    const wavKeys = s.module === 'speaking' ? Object.keys(s.speakingBlobs) : [];

    return `
      <div class="cd-report-wrap">
        <div class="cd-report-hero">
          <div>
            <h2 style="margin:0 0 4px;">📊 ${cdEsc(s.testObj.title)} · ${CD_MOD_LABELS[s.module]} 完卷复盘与 AI 精批闭环 ${autoBadgeHtml}</h2>
            <div style="opacity:.8;font-size:13.5px;">用时 ${fmtClock(r.durationSec)}${s.module === 'writing' ? ` · Task 1: ${r.wc1} 词 / Task 2: ${r.wc2} 词` : ` · 已录制 ${wavKeys.length} 段音频`}</div>
          </div>
          <div class="cd-band-big" id="cd-rep-overall-band">Band ${r.band.toFixed(1)}</div>
        </div>
        <div class="cd-report-actions">
          <button type="button" class="btn btn-primary" id="cd-rep-copy-ai">📋 一键复制 4 维度考官批改包 (发给 AI 精批)</button>
          <button type="button" class="btn btn-accent-soft" id="cd-rep-import-ai">📥 导入 AI 批改 JSON</button>
          <button type="button" class="btn" id="cd-rep-save-note">${s.noteSavedId ? `📝 已存永久笔记 (${cdEsc(s.noteSavedId)}) · 更新` : '📝 一键转为永久精析笔记'}</button>
          <button type="button" class="btn btn-accent-soft" id="cd-rep-sync-score" ${s.syncedToPlan ? 'disabled' : ''}>${s.syncedToPlan ? '✅ 已回写学习节奏' : '📊 回写实测分并自动微调学习节奏'}</button>
          ${nextBtnHtml}
          <button type="button" class="btn" id="cd-rep-back-lobby">返回考场大厅</button>
        </div>
        ${renderAiFeedbackCardHtml(s)}
        <div class="cd-qgroup">
          <h4 style="margin:0 0 10px;">🎯 AI 批改 / 自评 4 维分回填（自动按官方规则四舍五入至 0.5）</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
            ${subKeys.map(([k, lbl]) => `
              <label style="display:flex;flex-direction:column;gap:4px;font-size:13px;">
                <span>${lbl}</span>
                <select class="cd-match-select" data-cd-subscore="${k}">
                  ${bandOpts.map(v => `<option value="${v}" ${r.subScores[k] === v ? 'selected' : ''}>${v.toFixed(1)}</option>`).join('')}
                </select>
              </label>`).join('')}
          </div>
        </div>
        ${s.module === 'writing' ? `
          <div class="cd-qgroup"><h4>Task 1 (${r.wc1} words)</h4><div style="white-space:pre-wrap;font-size:14px;">${cdEsc(s.writingDrafts.task1 || '(未作答)')}</div></div>
          <div class="cd-qgroup"><h4>Task 2 (${r.wc2} words)</h4><div style="white-space:pre-wrap;font-size:14px;">${cdEsc(s.writingDrafts.task2 || '(未作答)')}</div></div>
        ` : `
          <div class="cd-qgroup">
            <h4>🎙️ 本次口语录音导出 (.wav)</h4>
            ${wavKeys.length ? wavKeys.map(k => `<div style="display:flex;align-items:center;gap:10px;margin:6px 0;flex-wrap:wrap;"><strong>${cdEsc(k)}</strong><audio controls src="${s.speakingUrls[k]}" style="height:32px;max-width:100%;"></audio><button type="button" class="btn btn-sm" data-cd-rep-wav="${cdEsc(k)}">⬇️ 导出 .wav</button></div>`).join('') : '<div style="opacity:.75;">本次未录制麦克风音频，可直接复制转写批改包。</div>'}
          </div>
        `}
      </div>`;
  }

  // ---- Bind All Exam Overlay Interactions ----
  function bindExamOverlayEvents(ov) {
    const s = cdState.session;
    if (!s) return;

    const b = (id, fn) => { const el = ov.querySelector('#' + id); if (el) el.addEventListener('click', fn); };
    b('cd-timer-el', () => {
      if (s.pausedByReload) {
        resumeCdSessionFromReload();
        cdToast('⏱ 已恢复考场倒计时');
        return;
      }
      s.timerHidden = !s.timerHidden;
      updateTimerDom();
      triggerCdSnapSave();
    });
    ov.querySelectorAll('[data-cd-contrast]').forEach(btn => btn.addEventListener('click', () => { s.contrast = btn.dataset.cdContrast; renderExamOverlay(); }));
    ov.querySelectorAll('[data-cd-font]').forEach(btn => btn.addEventListener('click', () => { s.fontSize = btn.dataset.cdFont; renderExamOverlay(); }));
    b('cd-btn-scratch', () => { s.scratchOpen = !s.scratchOpen; renderExamOverlay(); });
    b('cd-scratch-close', () => { s.scratchOpen = false; renderExamOverlay(); });
    const sta = ov.querySelector('#cd-scratch-ta');
    if (sta) sta.addEventListener('input', () => { s.scratchpad = sta.value; triggerCdSnapSave(); });
    b('cd-btn-help', () => { s.helpOpen = true; renderExamOverlay(); });
    b('cd-help-close', () => { s.helpOpen = false; renderExamOverlay(); });
    const hbd = ov.querySelector('#cd-help-backdrop');
    if (hbd) hbd.addEventListener('click', e => { if (e.target === hbd) { s.helpOpen = false; renderExamOverlay(); } });
    b('cd-ai-import-cancel', () => { s.aiModalOpen = false; renderExamOverlay(); });
    const abd = ov.querySelector('#cd-ai-import-backdrop');
    if (abd) abd.addEventListener('click', e => { if (e.target === abd) { s.aiModalOpen = false; renderExamOverlay(); } });
    b('cd-ai-import-confirm', () => {
      const ta = ov.querySelector('#cd-ai-json-ta');
      const errEl = ov.querySelector('#cd-ai-json-err');
      const res = parseExaminerAiJson(ta ? ta.value : '', s.module);
      if (!res.ok) {
        if (errEl) { errEl.textContent = res.error; errEl.style.display = 'block'; }
        return;
      }
      s.aiFeedback = res.data;
      if (s.report) {
        if (res.data.criteria && s.report.subScores) {
          Object.keys(res.data.criteria).forEach(k => {
            if (k in s.report.subScores) s.report.subScores[k] = res.data.criteria[k];
          });
        }
        if (typeof res.data.band === 'number') s.report.band = res.data.band;
      }
      s.aiModalOpen = false;
      const updatedRec = makeAttemptRecord(s, s.report ? s.report.band : null, { syncedToPlan: s.syncedToPlan });
      cdSaveAttempt(updatedRec, false);
      cdToast(`✅ 已导入 AI 批改${res.data.band != null ? `（Band ${res.data.band.toFixed(1)}）` : ''}并回挂至模考记录！`);
      renderExamOverlay();
      triggerCdSnapSaveImmediate();
    });
    b('cd-btn-submit', () => {
      if (!s.submitted && window.confirm('确认提交当前模块并生成官方评分报告？')) submitCurrentModule();
    });
    b('cd-btn-exit', () => {
      if (!s.submitted && !window.confirm('确认退出考场并返回大厅？当前未提交作答将被清除。')) return;
      closeExamOverlay();
    });

    const vol = ov.querySelector('#cd-vol-slider');
    if (vol) vol.addEventListener('input', () => {
      s.listenVolume = Number(vol.value);
      if (cdState.audioEl) cdState.audioEl.volume = s.listenVolume;
    });
    const topMount = ov.querySelector('#cd-top-mount-audio');
    const topInp = ov.querySelector('#cd-top-audio-input');
    if (topMount && topInp) {
      topMount.addEventListener('click', () => topInp.click());
      topInp.addEventListener('change', () => {
        const cnt = handleAudioFolderFiles(topInp.files);
        cdToast(cnt ? `已挂载 ${cnt} 段本地听力 MP3！` : '未找到匹配的剑桥听力 MP3');
        renderExamOverlay();
      });
    }

    // Draggable Split Pane (supports horizontal desktop & vertical mobile/iPad flex-direction: column)
    const splitter = ov.querySelector('#cd-splitter');
    const splitWrap = ov.querySelector('#cd-split');
    if (splitter && splitWrap) {
      const leftPane = splitWrap.querySelector('.cd-pane-left');
      splitter.addEventListener('dblclick', () => {
        s.splitPct = 50;
        if (leftPane) leftPane.style.flex = '0 0 50%';
        triggerCdSnapSave();
      });
      const applyDragPos = (clientX, clientY) => {
        const rect = splitWrap.getBoundingClientRect();
        const isCol = window.getComputedStyle(splitWrap).flexDirection === 'column';
        const pct = isCol
          ? Math.max(22, Math.min(78, ((clientY - rect.top) / Math.max(1, rect.height)) * 100))
          : Math.max(28, Math.min(72, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
        s.splitPct = pct;
        if (leftPane) leftPane.style.flex = `0 0 ${pct.toFixed(1)}%`;
      };
      if (typeof window !== 'undefined' && 'PointerEvent' in window) {
        splitter.addEventListener('pointerdown', ev => {
          ev.preventDefault();
          const pid = ev.pointerId;
          splitter.classList.add('is-dragging');
          if (typeof splitter.setPointerCapture === 'function' && pid != null) {
            try { splitter.setPointerCapture(pid); } catch (e) {}
          }
          const onMove = mv => {
            if (pid != null && mv.pointerId != null && mv.pointerId !== pid) return;
            applyDragPos(mv.clientX, mv.clientY);
          };
          const onUp = upEv => {
            if (pid != null && upEv && upEv.pointerId != null && upEv.pointerId !== pid) return;
            splitter.classList.remove('is-dragging');
            if (typeof splitter.releasePointerCapture === 'function' && pid != null) {
              try {
                if (!splitter.hasPointerCapture || splitter.hasPointerCapture(pid)) splitter.releasePointerCapture(pid);
              } catch (e) {}
            }
            splitter.removeEventListener('pointermove', onMove);
            splitter.removeEventListener('pointerup', onUp);
            splitter.removeEventListener('pointercancel', onUp);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            triggerCdSnapSave();
          };
          splitter.addEventListener('pointermove', onMove);
          splitter.addEventListener('pointerup', onUp);
          splitter.addEventListener('pointercancel', onUp);
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });
      } else {
        splitter.addEventListener('touchstart', ev => {
          if (!ev.touches || !ev.touches.length) return;
          ev.preventDefault();
          splitter.classList.add('is-dragging');
          const onTouchMove = mv => {
            if (!mv.touches || !mv.touches.length) return;
            mv.preventDefault();
            applyDragPos(mv.touches[0].clientX, mv.touches[0].clientY);
          };
          const onTouchEnd = () => {
            splitter.classList.remove('is-dragging');
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('touchcancel', onTouchEnd);
            triggerCdSnapSave();
          };
          window.addEventListener('touchmove', onTouchMove, { passive: false });
          window.addEventListener('touchend', onTouchEnd);
          window.addEventListener('touchcancel', onTouchEnd);
        }, { passive: false });
      }
    }

    if (s.submitted) {
      b('cd-rep-back-lobby', () => closeExamOverlay());
      b('cd-rep-next-mod', () => {
        const nextMod = s.suiteQueue && s.suiteQueue[s.suiteQueue.indexOf(s.module) + 1];
        if (nextMod) openCdExamSession(s.testObj, nextMod, s.mode, s.suiteQueue);
      });
      const doSyncScoreToPlan = () => {
        s.syncedToPlan = true;
        const rec = makeAttemptRecord(s, s.report.band, { syncedToPlan: true });
        cdSaveAttempt(rec, true);
        cdToast(`✅ 已回写 ${CD_MOD_LABELS[s.module]} Band ${rec.band.toFixed(1)}，学习节奏与阶段权重已自动更新！`);
        renderExamOverlay();
        triggerCdSnapSaveImmediate();
      };
      b('cd-rep-sync-score', doSyncScoreToPlan);
      b('cd-ai-sync-plan', doSyncScoreToPlan);
      b('cd-rep-import-ai', () => {
        s.aiModalOpen = true;
        renderExamOverlay();
      });
      b('cd-rep-save-note', () => {
        const nid = saveCdSessionAsPermanentNote(s);
        if (nid) {
          cdToast(`📝 已存为永久精析笔记 ${nid}，可在${CD_MOD_LABELS[s.module]}笔记库浏览与复习！`);
          renderExamOverlay();
        }
      });
      b('cd-rep-add-srs', () => {
        const added = cdAddMissedToSrs(s.module, s.report.missedWords || []);
        s.srsAdded = true;
        cdToast(added > 0 ? `📥 已将 ${added} 个错题核心词加入 ${CD_MOD_LABELS[s.module]} SRS（今日到期）！` : '已同步错题词至记忆队列');
        renderExamOverlay();
        triggerCdSnapSaveImmediate();
      });
      b('cd-rep-copy-ai', () => {
        const bundle = buildAiGradingBundle(s);
        if (typeof copyTextToClipboard === 'function') copyTextToClipboard(bundle, '📋 已复制 4 维度考官批改包，可直接粘贴给 AI 精批！');
        else if (navigator.clipboard) navigator.clipboard.writeText(bundle).then(() => cdToast('📋 已复制批改包！'));
      });
      ov.querySelectorAll('[data-cd-subscore]').forEach(sel => {
        sel.addEventListener('change', () => {
          s.report.subScores[sel.dataset.cdSubscore] = Number(sel.value);
          const vals = Object.values(s.report.subScores);
          const avg = vals.reduce((a, c) => a + c, 0) / vals.length;
          s.report.band = Math.round(avg * 2) / 2;
          const el = ov.querySelector('#cd-rep-overall-band');
          if (el) el.textContent = `Band ${s.report.band.toFixed(1)}`;
          const updatedRec = makeAttemptRecord(s, s.report.band, { syncedToPlan: s.syncedToPlan });
          cdSaveAttempt(updatedRec, false);
          triggerCdSnapSave();
        });
      });
      ov.querySelectorAll('[data-cd-rep-wav]').forEach(btn => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.cdRepWav;
          if (s.speakingBlobs[k]) downloadBlobAsWav(s.speakingBlobs[k], `${s.testObj.id}_${k}.wav`);
        });
      });
      return;
    }

    // Objective Question Inputs (Listening & Reading)
    ov.querySelectorAll('input[type="text"][data-cd-q]').forEach(inp => {
      inp.addEventListener('focus', () => { s.activeQ = Number(inp.dataset.cdQ); updateBottomBarDom(); });
      inp.addEventListener('input', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        const q = inp.dataset.cdQ;
        s.answers[q] = inp.value;
        const maxW = Number(inp.dataset.maxWords) || 0;
        if (maxW > 0) inp.classList.toggle('is-over', cdWords(inp.value) > maxW);
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });
    ov.querySelectorAll('input[type="radio"][data-cd-q]').forEach(rad => {
      rad.addEventListener('change', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        const q = rad.dataset.cdQ;
        s.answers[q] = rad.value;
        s.activeQ = Number(q);
        const parent = rad.closest('.cd-qitem');
        if (parent) {
          parent.querySelectorAll('.cd-opt-lbl').forEach(l => l.classList.remove('is-selected'));
          const lbl = rad.closest('.cd-opt-lbl');
          if (lbl) lbl.classList.add('is-selected');
        }
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });
    ov.querySelectorAll('select[data-cd-q]').forEach(sel => {
      sel.addEventListener('change', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        s.answers[sel.dataset.cdQ] = sel.value;
        s.activeQ = Number(sel.dataset.cdQ);
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });
    ov.querySelectorAll('input[type="checkbox"][data-cd-multi-start]').forEach(chk => {
      chk.addEventListener('change', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        const st = Number(chk.dataset.cdMultiStart);
        const en = Number(chk.dataset.cdMultiEnd);
        const pick = Number(chk.dataset.cdMultiPick) || (en - st + 1);
        const box = chk.closest('.cd-qitem');
        const checkedEls = Array.from(box.querySelectorAll('input[type="checkbox"]:checked'));
        if (checkedEls.length > pick) {
          chk.checked = false;
          cdToast(`本题最多选择 ${pick} 个选项`);
          return;
        }
        const vals = checkedEls.map(c => c.value).sort();
        for (let q = st; q <= en; q++) {
          s.answers[String(q)] = vals[q - st] || '';
        }
        box.querySelectorAll('.cd-opt-lbl').forEach(l => {
          const c = l.querySelector('input');
          l.classList.toggle('is-selected', Boolean(c && c.checked));
        });
        s.activeQ = st;
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });
    ov.querySelectorAll('[data-cd-check-group]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gIdx = btn.dataset.cdCheckGroup;
        s.checkedGroups[gIdx] = !s.checkedGroups[gIdx];
        renderExamOverlay();
      });
    });

    // Listening Controls
    b('cd-btn-audio-start', () => { if (s.pausedByReload) resumeCdSessionFromReload(); playListeningPart(0); });
    b('cd-btn-audio-toggle', () => {
      if (s.pausedByReload) resumeCdSessionFromReload();
      const au = cdState.audioEl;
      if (!au.src || au.error) { playListeningPart(s.partIdx); return; }
      if (au.paused) au.play().then(() => renderExamOverlay()).catch(() => {});
      else { au.pause(); renderExamOverlay(); }
    });
    b('cd-btn-audio-back', () => { if (cdState.audioEl) cdState.audioEl.currentTime = Math.max(0, cdState.audioEl.currentTime - 5); });
    b('cd-btn-audio-fwd', () => { if (cdState.audioEl && cdState.audioEl.duration) cdState.audioEl.currentTime = Math.min(cdState.audioEl.duration, cdState.audioEl.currentTime + 5); });
    ov.querySelectorAll('[data-cd-speed]').forEach(btn => btn.addEventListener('click', () => {
      s.listenSpeed = Number(btn.dataset.cdSpeed) || 1.0;
      if (cdState.audioEl) cdState.audioEl.playbackRate = s.listenSpeed;
      renderExamOverlay();
    }));
    const bar = ov.querySelector('#cd-audio-bar');
    if (bar && s.mode === 'practice') {
      bar.addEventListener('click', ev => {
        if (!cdState.audioEl || !cdState.audioEl.duration) return;
        const r = bar.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width)));
        cdState.audioEl.currentTime = frac * cdState.audioEl.duration;
      });
    }
    b('cd-btn-transcript', () => { s.showTranscript = !s.showTranscript; renderExamOverlay(); });
    b('cd-btn-tts-part', () => {
      const p = (s.sectionData.parts || [])[s.partIdx];
      if (!p || !p.transcript) return;
      if (typeof speakText === 'function') speakText(p.transcript, { rate: s.listenSpeed });
      else if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(p.transcript);
        u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
        u.rate = s.listenSpeed;
        window.speechSynthesis.speak(u);
      }
      cdToast('🔊 正在用本地离线语音朗读本段听力原文');
    });

    // Writing Controls
    ov.querySelectorAll('[data-cd-wtask]').forEach(btn => btn.addEventListener('click', () => {
      s.writingTask = btn.dataset.cdWtask;
      renderExamOverlay();
    }));
    const wta = ov.querySelector('#cd-writing-ta');
    if (wta) {
      wta.addEventListener('input', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        const k = s.writingTask === 'task2' ? 'task2' : 'task1';
        s.writingDrafts[k] = wta.value;
        const wc = cdWords(wta.value);
        const minW = Number((s.sectionData[k] && s.sectionData[k].minWords) || (k === 'task1' ? 150 : 250));
        const lbl = ov.querySelector('#cd-wc-label');
        if (lbl) { lbl.textContent = `Word count: ${wc} / ${minW}`; lbl.classList.toggle('cd-wc-ok', wc >= minW); }
        const topBtn = ov.querySelector(`.cd-pane-left [data-cd-wtask="${k}"]`);
        if (topBtn) {
          topBtn.textContent = k === 'task1'
            ? `Task 1 (建议 20m · ≥150词 · 已写 ${wc})`
            : `Task 2 (建议 40m · ≥250词 · 已写 ${wc})`;
        }
        const botBtn = ov.querySelector(`.cd-bottombar [data-cd-wtask="${k}"]`);
        if (botBtn) botBtn.textContent = `${k === 'task1' ? 'Task 1' : 'Task 2'} (${wc}w)`;
        triggerCdSnapSave();
      });
    }
    b('cd-btn-toggle-scaffold', () => { s.scaffoldOpen = !s.scaffoldOpen; renderExamOverlay(); });
    ov.querySelectorAll('[data-cd-insert-chip]').forEach(btn => btn.addEventListener('click', () => {
      if (!wta) return;
      const phrase = btn.dataset.cdInsertChip;
      const start = wta.selectionStart || wta.value.length;
      wta.value = wta.value.slice(0, start) + phrase + ' ' + wta.value.slice(wta.selectionEnd || start);
      wta.dispatchEvent(new Event('input'));
      wta.focus();
    }));

    // Speaking Controls
    if (s.module === 'speaking') {
      const info = getSpeakingPromptInfo(s);
      b('cd-sp-tts', () => {
        const txt = info.text + (info.cuePoints ? '. ' + info.cuePoints.join('. ') : '');
        if (typeof speakText === 'function') speakText(txt, { rate: 1.0 });
        else if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(txt);
          u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          window.speechSynthesis.speak(u);
        }
      });
      b('cd-sp-prep-1m', () => {
        if (cdState.spPrepTimer) {
          clearInterval(cdState.spPrepTimer);
          cdState.spPrepTimer = null;
        }
        cdState.spPrepLeft = 60;
        updateCdSpPrepBtnDom();
        cdState.spPrepTimer = setInterval(() => {
          cdState.spPrepLeft = Math.max(0, cdState.spPrepLeft - 1);
          updateCdSpPrepBtnDom();
          if (cdState.spPrepLeft <= 0) {
            clearInterval(cdState.spPrepTimer);
            cdState.spPrepTimer = null;
            cdToast('⏰ 1 分钟准备时间到，请开始 2 分钟作答！');
          }
        }, 1000);
      });
      b('cd-sp-rec-start', () => startSpeakingRecorder(info.slotKey));
      b('cd-sp-rec-stop', () => { stopSpeakingRecorder(false); renderExamOverlay(); });
      b('cd-sp-dl-wav', () => { if (s.speakingBlobs[info.slotKey]) downloadBlobAsWav(s.speakingBlobs[info.slotKey], `${s.testObj.id}_${info.slotKey}.wav`); });
      b('cd-sp-prev', () => advanceSpeakingStep(-1));
      b('cd-sp-next', () => advanceSpeakingStep(1));
      const pta = ov.querySelector('#cd-sp-prep-note');
      if (pta) pta.addEventListener('input', () => { s.speakingPrepNote = pta.value; triggerCdSnapSave(); });
      const tta = ov.querySelector('#cd-sp-transcript');
      if (tta) tta.addEventListener('input', () => { s.speakingTranscripts[info.slotKey] = tta.value; triggerCdSnapSave(); });
      ov.querySelectorAll('[data-cd-spart]').forEach(btn => btn.addEventListener('click', () => {
        stopSpeakingRecorder(true);
        if (cdState.spPrepTimer) { clearInterval(cdState.spPrepTimer); cdState.spPrepTimer = null; }
        cdState.spPrepLeft = 0;
        s.speakingPart = Number(btn.dataset.cdSpart) || 1;
        s.speakingQIdx = 0;
        renderExamOverlay();
      }));
    }

    // Bottom Navigation Bar
    ov.querySelectorAll('[data-cd-part]').forEach(btn => btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.cdPart);
      if (s.module === 'listening' && s.mode === 'exam' && s.listenPhase === 'playing' && idx !== s.partIdx) {
        cdToast('全真考场听力播放中禁止跳段，音频结束后将进入 2:00 自由检查');
        return;
      }
      saveZoneHighlightsToCache();
      s.partIdx = idx;
      const list = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
      const firstG = list[idx] && list[idx].groups && list[idx].groups[0];
      if (firstG && firstG.range) s.activeQ = firstG.range[0];
      if (s.module === 'listening' && s.mode === 'practice' && cdState.audioEl) {
        cdState.audioEl.pause();
        cdState.audioEl.src = '';
        s.listenProgressPct = 0;
      }
      renderExamOverlay();
    }));
    ov.querySelectorAll('[data-cd-navq]').forEach(btn => btn.addEventListener('click', () => jumpToQuestion(Number(btn.dataset.cdNavq))));
    b('cd-bot-review', () => toggleReviewQ(s.activeQ));
    b('cd-bot-prev', () => stepQuestion(-1));
    b('cd-bot-next', () => stepQuestion(1));

    // Bind Highlights & Notes
    bindHighlightHandlers(ov);
  }

  function closeExamOverlay() {
    stopExamTimersAndAudio();
    bindGlobalExamKeys(false);
    hideHlMenu();
    if (cdState.session && cdState.session.speakingUrls) {
      Object.values(cdState.session.speakingUrls).forEach(u => {
        try { URL.revokeObjectURL(u); } catch (e) {}
      });
    }
    const ov = document.getElementById('cd-exam-overlay');
    if (ov) ov.remove();
    cdState.session = null;
    triggerCdSnapSaveImmediate();
    if (cdState.lobbyContainer) {
      ensurePaperIndex().then(idx => paintLobby(cdState.lobbyContainer, idx));
    }
  }

  function compactReportForSnapshot(r) {
    if (!r || typeof r !== 'object') return null;
    return {
      rawScore: r.rawScore != null ? r.rawScore : null,
      totalQuestions: r.totalQuestions != null ? r.totalQuestions : null,
      band: typeof r.band === 'number' ? r.band : null,
      durationSec: Number(r.durationSec) || 0,
      wc1: Number(r.wc1) || 0,
      wc2: Number(r.wc2) || 0,
      subScores: (r.subScores && typeof r.subScores === 'object') ? { ...r.subScores } : null,
      missedWords: Array.isArray(r.missedWords) ? r.missedWords.slice(0, 40) : []
    };
  }

  function getCdIeltsViewSnapshot() {
    const s = cdState.session;
    if (s && !s.submitted) {
      const ov = document.getElementById('cd-exam-overlay');
      if (ov) {
        ov.querySelectorAll('.cd-hl-zone[data-hl-key]').forEach(z => {
          if (z.querySelector('mark.cd-hl')) s.paneHtmlCache[z.dataset.hlKey] = z.innerHTML;
          else delete s.paneHtmlCache[z.dataset.hlKey];
        });
      }
    }
    const activeSession = (s && s.testObj)
      ? {
          bookId: s.testObj.bookId || 'builtin',
          testId: s.testObj.id || '',
          testNum: Number(s.testObj.testNum) || 1,
          sectionMod: s.module,
          partIdx: Number(s.partIdx) || 0,
          writingTask: s.writingTask || 'task1',
          speakingPart: Number(s.speakingPart) || 1,
          speakingQIdx: Number(s.speakingQIdx) || 0,
          activeQ: Number(s.activeQ) || 1,
          strictMode: s.mode === 'exam',
          mode: s.mode || 'exam',
          suiteQueue: Array.isArray(s.suiteQueue) ? s.suiteQueue.slice() : null,
          answers: { ...(s.answers || {}) },
          writingDrafts: { ...(s.writingDrafts || { task1: '', task2: '' }) },
          speakingTranscripts: { ...(s.speakingTranscripts || {}) },
          speakingDurations: { ...(s.speakingDurations || {}) },
          speakingPrepNote: String(s.speakingPrepNote || ''),
          speakingRecordedSlots: Object.keys(s.speakingBlobs || {}),
          reviewed: Array.from(s.reviewed || []),
          checkedGroups: { ...(s.checkedGroups || {}) },
          showTranscript: Boolean(s.showTranscript),
          scaffoldOpen: Boolean(s.scaffoldOpen),
          scratchOpen: Boolean(s.scratchOpen),
          scratchpad: String(s.scratchpad || ''),
          contrast: s.contrast || 'white',
          fontSize: s.fontSize || 'std',
          splitPct: Number(s.splitPct) || 50,
          timerHidden: Boolean(s.timerHidden),
          remainSec: typeof s.remainSec === 'number' ? Math.max(0, Math.floor(s.remainSec)) : undefined,
          submitted: Boolean(s.submitted),
          attemptId: s.attemptId || '',
          autoSaved: Boolean(s.autoSaved),
          syncedToPlan: Boolean(s.syncedToPlan),
          srsAdded: Boolean(s.srsAdded),
          report: s.submitted ? compactReportForSnapshot(s.report) : null,
          aiFeedback: s.aiFeedback || null,
          noteSavedId: s.noteSavedId || '',
          paneHtmlCache: buildBoundedPaneHtmlCache(s.paneHtmlCache)
        }
      : null;
    return {
      lobbyMode: cdState.lobbyMode || 'exam',
      lobbyBookFilter: cdState.lobbyBookFilter || 'all',
      activeSession
    };
  }

  function restoreCdIeltsViewSnapshot(snap, opts) {
    if (!snap || typeof snap !== 'object') return false;
    if (snap.lobbyMode === 'exam' || snap.lobbyMode === 'practice') {
      cdState.lobbyMode = snap.lobbyMode;
    }
    if (typeof snap.lobbyBookFilter === 'string' && snap.lobbyBookFilter) {
      cdState.lobbyBookFilter = snap.lobbyBookFilter;
    }
    const shouldRestoreSession = !(opts && opts.restoreActiveSession === false);
    const as = snap.activeSession;
    if (shouldRestoreSession && as && typeof as === 'object' && as.sectionMod && CD_MOD_LABELS[as.sectionMod]) {
      ensurePaperIndex().then(indexList => {
        let book = indexList.find(b => b && b.bookId === as.bookId);
        if (!book && as.testId) {
          book = indexList.find(b => b && Array.isArray(b.tests) && b.tests.some(t => t.id === as.testId));
        }
        if (!book) book = indexList[0];
        if (!book) return;
        loadBookPack(book).then(bookPack => {
          const tests = (bookPack && bookPack.tests) || [];
          const testObj = tests.find(t => (as.testId && t.id === as.testId) || (as.testNum && t.testNum === as.testNum)) || tests[0];
          if (!testObj) return;
          const mode = as.mode || (as.strictMode === false ? 'practice' : 'exam');
          openCdExamSession(testObj, as.sectionMod, mode, Array.isArray(as.suiteQueue) ? as.suiteQueue : null, as);
        }).catch(() => {});
      });
    }
    return true;
  }

  // Expose Public Global Entry API & Helper Engine
  window.renderCdIeltsExamHall = renderCdIeltsExamHall;
  window.getCdIeltsViewSnapshot = getCdIeltsViewSnapshot;
  window.restoreCdIeltsViewSnapshot = restoreCdIeltsViewSnapshot;
  window.__CD_IELTS_ENGINE__ = {
    renderCdIeltsExamHall,
    getCdIeltsViewSnapshot,
    restoreCdIeltsViewSnapshot,
    convertBand,
    normalizeIeltsAnswer,
    expandSpellingAndForms,
    expandOfficialKeyVariants,
    gradeObjectiveModule,
    matchAudioFileToKey,
    parseExaminerAiJson,
    buildAiGradingBundle,
    buildBoundedPaneHtmlCache,
    ensurePaperIndex
  };
  window.__CD_IELTS_TEST_API__ = window.__CD_IELTS_ENGINE__;

  if (typeof window !== 'undefined' && window._pendingCdIeltsViewSnap) {
    const pendingSnap = window._pendingCdIeltsViewSnap;
    window._pendingCdIeltsViewSnap = null;
    restoreCdIeltsViewSnapshot(pendingSnap, {
      restoreActiveSession: typeof currentModule === 'undefined' || currentModule === 'mock'
    });
  }
