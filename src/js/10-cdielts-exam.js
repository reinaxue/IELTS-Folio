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
    '30': 'thirty', '40': 'forty', '50': 'fifty', '60': 'sixty', '70': 'seventy', '80': 'eighty', '90': 'ninety',
    '100': 'one hundred', '1000': 'one thousand',
    '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth',
    '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth', '10th': 'tenth'
  };
  const CD_NUM_REV = {};
  Object.keys(CD_NUM_WORDS).forEach(k => { CD_NUM_REV[CD_NUM_WORDS[k]] = k; });
  const CD_SPOKEN_NUM_TOKENS = new Set([
    'zero', 'oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
    'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
    'hundred', 'thousand', 'million', 'half', 'quarter',
    'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
    'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth',
    'twentieth', 'thirtieth'
  ]);
  const CD_SPOKEN_NUM_LINKERS = new Set(['and', 'past', 'to', 'a', 'point']);
  const CD_TIME_MERIDIEM_RE = /^(?:am|pm|a\.m\.?|p\.m\.?|o['’]?clock)$/i;
  const CD_UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}$/i;
  const CD_PHONE_MULTI_RE = /^\+?\d[\d-]{0,5}(?:\s+\d[\d-]{1,8}){1,4}$/;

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
  const CD_MOD_EN_LABELS = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };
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
          partNum: 1, title: 'Part 1 · Questions 1–5', audioRel: '', audioMode: 'tts-demo',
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
    lobbyTab: 'papers', // 'papers' | 'notes'
    lobbyBookFilter: 'all',
    lobbyNoteQuery: '',
    lobbyNoteExpanded: {},
    session: null, // Active exam overlay session
    spMediaRecorder: null,
    spStream: null,
    spChunks: [],
    spRecognition: null,
    spRecTimer: null,
    spRecSec: 0,
    spPrepTimer: null,
    spPrepLeft: 0,
    partTransitionTimer: null,
    autoNextPartTimer: null,
    audioEl: null,
    audioLoadSeq: 0,
    audioLoadedKey: ''
  };

  if (typeof registerMasterVolumeMediaHook === 'function') {
    registerMasterVolumeMediaHook((eff, muted) => {
      if (cdState.audioEl) {
        try { cdState.audioEl.volume = eff; } catch (e) {}
        try { cdState.audioEl.muted = muted; } catch (e) {}
      }
      if (cdState.session) cdState.session.listenVolume = eff;
    });
  }

  // ---- Safe Bridges to Global Helpers & Stage API ----
  function cdEsc(s) {
    if (typeof escapeHtml === 'function') return escapeHtml(s);
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function cdIsApplePlatform() {
    if (typeof isApplePlatform === 'function') return Boolean(isApplePlatform());
    if (typeof navigator === 'undefined') return false;
    const ua = String(navigator.userAgent || '');
    const plat = String(navigator.platform || '');
    return /iPad|iPhone|iPod|Macintosh|Mac OS X/i.test(ua) || /Mac|iPhone|iPad|iPod/i.test(plat) || (plat === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  }
  function cdIsIosTouchDevice() {
    if (typeof isIosTouchDevice === 'function') return Boolean(isIosTouchDevice());
    if (typeof navigator === 'undefined') return false;
    const ua = String(navigator.userAgent || '');
    const plat = String(navigator.platform || '');
    return /iPad|iPhone|iPod/i.test(ua) || (plat === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  }
  function cdIsTouchInputMode() {
    if (typeof isTouchInputMode === 'function') return Boolean(isTouchInputMode());
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset) {
      const m = document.documentElement.dataset.inputMode;
      if (m === 'touch') return true;
      if (m === 'kbd') return false;
    }
    return false;
  }
  function cdIsEscapeLikeKey(e) {
    if (typeof isEscapeLikeKey === 'function') return Boolean(isEscapeLikeKey(e));
    return Boolean(e && (e.key === 'Escape' || (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period'))));
  }
  function cdFormatShortcutLabel(winLabel) {
    if (typeof formatShortcutLabel === 'function') return formatShortcutLabel(winLabel);
    const s = String(winLabel || '');
    if (!cdIsApplePlatform()) return s;
    return s
      .replace(/Ctrl\+Alt\+/g, '⌃⌥')
      .replace(/Ctrl\+/g, '⌘')
      .replace(/Alt\+/g, '⌥')
      .replace(/\bEsc\b/g, 'Esc/⌘.');
  }
  function cdKbdHintHtml(label, opts) {
    if (typeof kbdHintHtml === 'function') return kbdHintHtml(label, opts);
    const o = opts || {};
    const formatted = cdFormatShortcutLabel(label);
    const prefix = o.prefix != null ? String(o.prefix) : (o.space ? ' ' : '');
    const inner = o.paren ? `(${formatted})` : formatted;
    const suffix = o.suffix != null ? String(o.suffix) : '';
    return `<span class="kbd-hint">${cdEsc(prefix + inner + suffix)}</span>`;
  }
  function cdGetAsrFallbackHint() {
    if (typeof getAsrFallbackHint === 'function') return getAsrFallbackHint();
    if (cdIsIosTouchDevice()) return '点击键盘 🎙️ 语音输入键';
    if (cdIsApplePlatform()) return '按系统语音输入快捷键（连按 Fn / 🌐）';
    return '按 Win+H 调用系统语音输入';
  }
  function cdFocusForExplicitTyping(el) {
    if (!el) return;
    if (typeof focusForExplicitTyping === 'function') {
      focusForExplicitTyping(el);
      return;
    }
    if (typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    }
  }
  function sanitizeCdDictLookupTerm(rawText) {
    const cleaned = (typeof sanitizeSelectionTextForDict === 'function'
      ? sanitizeSelectionTextForDict(rawText)
      : String(rawText || '')
          .replace(/[\r\n\t]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''));
    if (!cleaned || cleaned.length > 48) return '';
    if (!/[A-Za-z]/.test(cleaned)) return '';
    if (!/^[A-Za-z0-9\s'’./-]+$/.test(cleaned)) return '';
    const words = cleaned.split(/\s+/).filter(Boolean);
    return (words.length >= 1 && words.length <= 4) ? cleaned : '';
  }
  function hasActiveSplitPaneForSession(s) {
    if (!s) return false;
    if (s.submitted && !s.reportContextReview) return false;
    if (s.module === 'reading') {
      const passages = (s.sectionData && s.sectionData.passages) || [];
      return passages.length > 0;
    }
    if (s.module === 'writing') {
      return !s.submitted;
    }
    if (s.module === 'listening') {
      const parts = (s.sectionData && s.sectionData.parts) || [];
      const curPart = parts[s.partIdx] || parts[0];
      return Boolean(curPart && Array.isArray(curPart.groups) && curPart.groups.some(g => Boolean(getGroupVisualHtml(g))));
    }
    return false;
  }
  function renderCdHelpModalInnerHtml() {
    const isTouch = cdIsTouchInputMode();
    const escCloseSuffix = cdKbdHintHtml('Esc', { paren: true, space: true });
    if (isTouch) {
      return `
          <h3 style="margin:0 0 10px;">❓ CD-IELTS (Inspera) 触屏考场操作与规则</h3>
          <ul style="margin:0 0 12px;padding-left:18px;line-height:1.7;">
            <li><strong>切题与复查</strong>：点击底部导航条题号或 ◀ / ▶ 跨 Part 切题；点击 🏳 标记 / 🚩 已标记 标旗复查</li>
            <li><strong>拖拽或点击填槽</strong>：选词填空、标题匹配与流程图均支持拖拽词卡或先点槽再点词两步填选</li>
            <li><strong>长按划词工具条</strong>：在阅读文章与题区长按选中文字，在选区下方使用 <code>Highlight</code> 荧光高亮与 <code>Note</code> 内联批注（精练模式内含 <code>📖 查词</code>，轻点空白或滚动即可收起）</li>
            <li><strong>Hide / 遮屏</strong>：官方暂离遮屏（倒计时继续），点击 Resume test 恢复</li>
            <li><strong>⚙ Settings / 设置</strong>：零重绘切换三种对比度、Regular/Large/Extra Large 字号、电子草稿纸，以及一键 <code>⚖️ 重置分栏 50/50</code>（也可拖拽分栏条调宽）</li>
            <li><strong>全真规则</strong>：全真考场模式禁用页面查找并隐藏脚手架；精练复盘模式开放划词查词与辅助脚手架</li>
            <li><strong>听力规则</strong>：全真模式 Part 1→4 严格一遍过，结束后自动启动官方 <strong>02:00 检查倒计时</strong></li>
          </ul>
          <button type="button" class="btn btn-primary btn-sm" id="cd-help-close">我知道了${escCloseSuffix}</button>`;
    }
    const navNP = cdFormatShortcutLabel('Alt+N / Alt+P');
    const revR = cdFormatShortcutLabel('Alt+R');
    const editKeys = cdIsApplePlatform() ? '⌘C / V / X / Z' : 'Ctrl+C / V / X / Z';
    const findKey = cdFormatShortcutLabel('Ctrl+F');
    const escKey = cdFormatShortcutLabel('Esc');
    return `
          <h3 style="margin:0 0 10px;">❓ CD-IELTS (Inspera) 官方机考快捷键与规则</h3>
          <ul style="margin:0 0 12px;padding-left:18px;line-height:1.7;">
            <li><strong>Tab / Shift+Tab</strong>：在填空框与题项间按题号递增切换</li>
            <li><strong>${cdEsc(navNP)}</strong>：下一题 / 上一题（自动跨 Part / Passage）</li>
            <li><strong>${cdEsc(revR)}</strong>：标记 / 取消当前题 Review 复查圆圈</li>
            <li><strong>拖拽或点击填槽</strong>：选词填空、标题匹配与流程图均支持拖拽词卡或点槽+点词填选</li>
            <li><strong>${cdEsc(editKeys)}</strong>：支持常规复制/粘贴/撤销</li>
            <li><strong>${cdEsc(findKey)}</strong>：全真考场模式官方禁用，精练复盘模式开放</li>
            <li><strong>Hide / 遮屏</strong>：官方暂离遮屏（倒计时继续），点击 Resume test 或按 ${cdEsc(escKey)} 恢复</li>
            <li><strong>⚙ Settings / 设置</strong>：零重绘切换三种对比度、Regular/Large/Extra Large 字号、电子草稿纸与一键重置分栏 50/50；也可拖拽分栏条调宽（双击还原 50/50）</li>
            <li><strong>划词或右键</strong>：在阅读文章与听力/阅读题区呼出 <code>Highlight</code> 荧光高亮与 <code>Note</code> 内联批注（精练模式内含 <code>📖 查词</code>）</li>
            <li><strong>听力规则</strong>：全真模式 Part 1→4 严格一遍过，结束后自动启动官方 <strong>02:00 检查倒计时</strong></li>
          </ul>
          <button type="button" class="btn btn-primary btn-sm" id="cd-help-close">我知道了${escCloseSuffix}</button>`;
  }
  function cdToast(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }
  function dismissCdLoadingToast() {
    try {
      const el = typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('toast')
        : null;
      if (el && el.classList && typeof el.classList.remove === 'function') {
        el.classList.remove('show');
      }
      if (typeof showToast === 'function' && showToast._t) {
        clearTimeout(showToast._t);
        showToast._t = null;
      }
    } catch (e) {}
  }
  function cdWords(s) {
    // Official IDP IELTS Writing word count: hyphenated words (well-known), contractions (don't),
    // and formatted numbers (1,000 / 3.5%) each count as 1 word; standalone punctuation counts as 0.
    const m = String(s || '').trim().match(/[A-Za-z0-9\u00C0-\u024F]+(?:(?:['’_-]|[.,](?=\d))[A-Za-z0-9\u00C0-\u024F]+)*/g);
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
    s = s.replace(/[()]/g, '');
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
    const joined = `${before}${inside}${after}`;
    const spaced = `${before} ${inside} ${after}`;
    const withOpt = expandParenOptional(joined).concat(
      joined.replace(/\s+/g, ' ').trim() === spaced.replace(/\s+/g, ' ').trim() ? [] : expandParenOptional(spaced)
    );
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

  const CD_PROPER_PARTICLES = new Set([
    'van', 'von', 'de', 'da', 'di', 'del', 'della', 'du', 'la', 'le', 'el', 'al', 'bin', 'ibn', 'of', 'and', 'the', 'a', 'an', '&'
  ]);
  const CD_HONORIFIC_RE = /^(?:Dr|DR|Mr|MR|Mrs|MRS|Ms|MS|Miss|MISS|Prof|PROF|Professor|PROFESSOR|Sir|Dame|Lord|Lady|Saint|St|Rev|Capt|Col|Gen)\.?\s+[A-Z\u00C0-\u00D6\u00D8-\u00DE]/;
  const CD_INITIAL_NAME_RE = /^(?:[A-Z]\.\s*){1,3}[A-Z\u00C0-\u00D6\u00D8-\u00DE][a-z\u00DF-\u00F6\u00F8-\u00FF'-]{1,}$/;
  const CD_DATE_DAY_MONTH_RE = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)$/i;
  const CD_ROMAN_OR_CHOICE_RE = /^(?:[A-Z]|i{1,3}|iv|vi{0,3}|ix|x{1,3}|TRUE|FALSE|NOT GIVEN|YES|NO)$/i;

  // Well-known proper places & person/surname guards that must never be mistaken for common English vocab
  const CD_KNOWN_PROPER_PLACES = new Set((
    'venice london paris rome athens berlin madrid lisbon vienna prague warsaw moscow tokyo beijing shanghai ' +
    'seoul sydney melbourne brisbane auckland wellington toronto vancouver montreal chicago boston seattle ' +
    'miami oxford cambridge edinburgh glasgow manchester liverpool bristol york bath dublin belfast cardiff ' +
    'england britain scotland wales ireland france germany italy spain portugal greece egypt china japan ' +
    'korea india brazil argentina chile peru mexico canada russia ukraine poland sweden norway finland denmark ' +
    'netherlands belgium switzerland austria turkey iran iraq israel kenya nigeria ethiopia morocco australia ' +
    'europe asia africa america antarctica atlantic pacific mediterranean arctic baltic caribbean ' +
    'thames nile amazon sahara everest alps andes himalayas yorkshire cornwall devon sussex kent essex'
  ).split(/\s+/));

  const CD_KNOWN_PROPER_NOUNS = new Set([
    ...CD_KNOWN_PROPER_PLACES,
    ...(
      'keynes darwin einstein newton curie shakespeare freud chomsky hawking turing fleming pasteur galileo ' +
      'tesla edison goodall antonio copley upton pieter eijk caixia gao markus dotan soussan lovelace franklin ' +
      'attenborough carson smith jones williams taylor davies evans thomas roberts johnson wilson robinson ' +
      'wright thompson walker edwards hughes martin jackson clarke lewis harris james jane john mary david ' +
      'peter paul sarah emily michael richard charles william robert george henry stephen alan nick jon mat ' +
      'tal ben florence lawrence terence clarence clement inverness julius augustus marcus gregory hilary ' +
      'zachary canterbury alexis isis'
    ).split(/\s+/)
  ]);

  const CD_KNOWN_PROPER_PHRASES = new Set([
    'united states', 'united kingdom', 'great britain', 'new york', 'new zealand', 'south africa',
    'south korea', 'north korea', 'saudi arabia', 'hong kong', 'los angeles', 'san francisco',
    'european union', 'world bank', 'royal society', 'british museum', 'united nations'
  ]);

  // Built-in compact IELTS/academic core vocabulary fallback (works even when word-family / dict globals are unloaded)
  const CD_COMMON_ENGLISH_WORDS = new Set((
    'solar energy transport transportation traffic pollution recycling recycle biodiversity innovation innovate ' +
    'conservation conserve climate weather change power water air soil food waste noise heat wind wave tidal ' +
    'coal oil gas fuel carbon oxygen acid salt sugar fat protein vitamin crop seed tree forest wood timber ' +
    'stone rock sand clay glass metal iron steel gold silver copper plastic paper cotton wool silk leather ' +
    'rubber cement concrete brick health diet sleep stress pain crime law tax cost price wage salary income ' +
    'wealth debt loan bank trade market profit loss growth trend data skill job work staff team role goal plan ' +
    'rule risk rate level scale size speed time space area zone site land city town village road rail port ' +
    'ship car bus bike bicycle vehicle train plane flight route map park zoo farm shop store mall hotel hostel ' +
    'cafe school class exam test book film music art sport game play club tour trip visit event show stage ' +
    'hall room home house flat roof wall door floor yard pool lake river sea ocean coast beach cave hill peak ' +
    'mountain valley desert island bird fish whale shark coral reef plant leaf root stem fruit grain wheat rice ' +
    'corn meat milk egg honey tea coffee wine beer bread cake soup salad meal brain heart blood bone skin eye ' +
    'ear hand foot body mind mood life death birth age youth child adult human people group crowd tribe state ' +
    'media news press radio phone email text code tool gear wheel light sound voice smell taste touch sight ' +
    'shape form style brand model type kind sort part piece unit item goods stock craft value trust peace war ' +
    'fear hope care help aid gift prize award medal badge stamp coin card note list chart graph table board ' +
    'panel frame mirror clock watch lamp chair desk shelf bench tent camp trail path track lane gate fence ' +
    'bridge tower dome arch well pump pipe wire cable grid cell gene virus drug dose cure scan lab field study ' +
    'proof fact idea view claim issue topic theme point focus scope range limit gap shift cycle phase surge ' +
    'boost link bond chain web core base hub node edge layer tier rank grade score mark check audit trial ' +
    'pilot draft brief guide index atlas urban rural local global public private lunar polar clean green fresh ' +
    'pure raw wild rare rich poor high low fast slow long short wide deep heavy hard soft hot cold warm cool ' +
    'dry wet dark loud safe free open full smart small large major minor main chief prime basic key vital ' +
    'early late new old young modern ancient future past animal marine fossil nuclear hybrid blue red black ' +
    'white grey gray wellbeing wildlife ecosystem habitat species drought famine hazard crisis budget policy ' +
    'supply demand export import output input yield impact effect cause factor driver source origin method ' +
    'system device engine sensor robot drone laser radar fibre fiber alloy resin compost sewage sludge runoff ' +
    'smog soot ash dust pollen spore algae fungi insect mammal reptile predator prey parasite microbe bacteria ' +
    'enzyme hormone neuron cortex tissue organ muscle nerve spine skull joint lung liver kidney stomach immune ' +
    'allergy asthma cancer stroke obesity diabetes vaccine therapy surgery clinic ward nurse doctor patient ' +
    'museum gallery theatre theater cinema stadium arena plaza square harbour harbor pier dock canal dam ' +
    'reservoir aquifer glacier tundra savanna wetland estuary marsh swamp canyon plateau volcano crater lava ' +
    'mineral ore quartz granite limestone marble amber ivory ceramics pottery textile fabric garment fashion ' +
    'design patent trademark copyright retail wholesale freight cargo transit commute scooter ferry subway ' +
    'metro tram railway highway runway airport station depot shelter refuge welfare charity pension subsidy ' +
    'grant tariff quota embargo treaty charter statute verdict jury court prison police patrol border customs ' +
    'visa passport census ballot vote voter party senate council mayor office agency bureau ministry sector ' +
    'industry commerce finance banking credit equity asset share fund merger startup venture campus college ' +
    'faculty degree thesis essay lecture seminar tutor mentor pupil scholar alumni literacy numeracy archive ' +
    'library journal portal forum blog podcast video audio image photo pixel screen router server cloud ' +
    'network signal token battery turbine reactor boiler furnace kiln mill mine quarry orchard vineyard ' +
    'pasture meadow garden greenhouse nursery sanctuary reserve heritage artifact artefact relic monument ' +
    'statue temple palace castle fort abbey cathedral mosque shrine tomb pyramid mural mosaic scroll tablet ' +
    'script dialect accent idiom grammar syntax rhythm melody harmony tempo opera ballet drama comedy myth ' +
    'legend folklore ritual custom taboo ethic ethics moral morals virtue logic reason doubt belief faith ' +
    'bias stigma trauma grief anger joy pride shame guilt trust empathy habit hobby leisure travel tourism ' +
    'resort cruise safari trek hike picnic cuisine recipe spice herb flavour flavor aroma texture colour color ' +
    'pattern motif symbol emblem logo slogan motto quote proverb theory matrix vector ratio angle orbit pulse ' +
    'force mass charge atom ion oxide methane ozone nitrogen hydrogen calcium sodium mercury chlorine ethanol ' +
    'diesel petrol biomass biofuel biogas geothermal hydropower research science nature culture history ' +
    'society economy politics religion language education medicine justice freedom security privacy safety ' +
    'quality quantity variety density gravity motion earth world nation region season spring summer autumn ' +
    'winter north south east west social common shared mixed fair just strong weak good bad best first last ' +
    'next other same total whole single double triple multi dual solo mass bulk mini mega auto self zero ' +
    'military cultivation agriculture architecture infrastructure technology environment government management ' +
    'development employment investment equipment movement treatment assessment experiment achievement ' +
    'education communication population migration automation exploration adaptation radiation erosion emission ' +
    'expansion decision division provision efficiency intelligence evidence influence experience confidence ' +
    'resistance persistence existence importance performance maintenance attendance governance abundance ' +
    'insurance balance distance substance tolerance violence silence patience absence presence sequence ' +
    'consequence frequency currency emergency transparency dependency accuracy legacy democracy diplomacy ' +
    'sustainability creativity productivity flexibility reliability accessibility affordability availability ' +
    'equality inequality poverty community capacity diversity activity fertility anxiety scarcity stability ' +
    'mobility electricity publicity awareness happiness illness fitness weakness business effectiveness ' +
    'homelessness fairness wilderness leadership citizenship partnership ownership membership friendship ' +
    'relationship scholarship childhood adulthood neighbourhood neighborhood livelihood temperature literature ' +
    'feature structure furniture sculpture adventure moisture pressure measure leisure pleasure exposure ' +
    'manufacture expenditure biology ecology psychology sociology geology archaeology anthropology geography ' +
    'demography photography astronomy autonomy renewable sustainable affordable accessible reliable flexible ' +
    'available suitable edible portable biodegradable recyclable comfortable profitable vulnerable visible ' +
    'possible responsible predictable environmental ecological biological technological economic economical ' +
    'commercial industrial financial cultural natural artificial traditional educational international national ' +
    'regional political historical medical physical chemical mental digital virtual coastal aquatic organic ' +
    'genetic electric electronic magnetic domestic alternative effective productive creative innovative ' +
    'cognitive collective competitive comprehensive conservative constructive cooperative interactive preventive ' +
    'protective selective sensitive supportive positive negative active passive massive native relative ' +
    'excessive expensive intensive extensive various serious previous obvious curious dangerous hazardous ' +
    'poisonous nutritious ambitious conscious continuous enormous famous generous indigenous infectious ' +
    'mountainous numerous precious prosperous religious spontaneous tremendous harmful helpful useful careful ' +
    'powerful successful peaceful colourful colorful stressful wasteful harmless homeless wireless primary ' +
    'secondary temporary voluntary mandatory dietary sedentary sanitary monetary literary ordinary necessary ' +
    'contemporary extraordinary factory territory category laboratory observatory inventory directory sensory ' +
    'compulsory regulatory migratory respiratory circulatory reuse reduce protect preserve manage produce ' +
    'consume create invent develop improve expand grow rise fall drop move flow spend save invest fund build ' +
    'make learn teach train study test check track heat cool wash cook eat drink live walk run swim drive fly ' +
    'sail farm mine hunt log clear burn dump sort pack store share lead ban control measure monitor assess ' +
    'review report record print paint draw write read speak listen watch hear feel think know find seek ' +
    'choose decide solve fix heal prevent avoid stop start begin end finish keep hold give take bring send ' +
    'carry lift push pull cut break join connect combine mix blend split divide spread cover fill empty close ' +
    'lock turn spin roll raise lower sink float melt freeze boil glow shine fade rust rot decay erode drain ' +
    'filter purify absorb emit release trap block shield guard defend attack fight win gain earn pay charge ' +
    'owe lend borrow buy sell rent hire employ retire quit stay wait relax enjoy prefer like love hate wish ' +
    'want need lack miss use apply adopt adapt adjust alter modify update upgrade replace renew restore ' +
    'revive recover survive thrive flourish decline shrink collapse fail succeed achieve reach attain obtain ' +
    'acquire collect gather harvest extract refine process convert transform transfer deliver distribute ' +
    'allocate assign offer provide serve support assist guide direct coach inspire motivate encourage ' +
    'persuade convince inform warn advise suggest propose recommend argue debate prove verify confirm deny ' +
    'refuse reject accept agree allow permit enable compel require insist urge promote foster nurture breed ' +
    'feed house clothe equip finance sponsor insure fine punish reward praise blame criticise criticize judge ' +
    'count sum average compare contrast match pair order label tag sign seal bind wrap fold load unload ' +
    'launch land dock anchor steer row pedal ride explore discover observe notice detect sense spot trace ' +
    'locate plot sketch carve weave knit sew stitch glue weld bolt nail screw drill dig plough plow sow ' +
    'weed prune pick reap grind bake roast fry steam brew ferment distil distill chill dry cure pickle ' +
    'sweeten farming mining fishing logging housing funding flooding warming manufacturing advertising ' +
    'marketing engineering planning training learning teaching working shipping building cleaning cooking ' +
    'driving reading writing speaking listening swimming running walking cycling camping parking heating ' +
    'cooling lighting painting drawing printing weaving sewing knitting baking brewing roasting freezing ' +
    'melting boiling burning smoking drinking eating sleeping breathing ageing aging living growing sharing ' +
    'trading banking saving spending lending borrowing voting policing testing checking tracking mapping ' +
    'booking commuting packaging processing recycling'
  ).split(/\s+/));

  // Airtight academic/common English suffix patterns (len >= 6, proper-noun guard checked first)
  const CD_COMMON_SUFFIX_RE = /(?:tion|sion|ment|ity|ety|ness|ism|ist|yst|sis|ium|ology|ography|ometry|onomy|able|ible|ance|ence|ancy|ency|ship|hood|ture|sure|ical|ious|eous|tive|sive|ful|less|isation|ization|ising|izing|ised|ized|atory|itory|ular|istic|esque|cracy|pathy|phobia|ental|ional|orial|erial|tial|cial|ual|sphere|scape|ware|proof|worthy|maker|making|keeper|keeping|holder|holding|driven|based)s?$/;

  function isSingleCommonEnglishWord(lowWord) {
    const w = String(lowWord || '').toLowerCase().trim();
    if (!w || w.length < 2 || !/^[a-z]+$/.test(w)) return false;
    if (CD_KNOWN_PROPER_NOUNS.has(w)) return false;

    const cands = [w];
    if (w.length >= 5 && /ies$/.test(w)) cands.push(w.slice(0, -3) + 'y');
    if (w.length >= 5 && /(?:ches|shes|xes|zes|ses)$/.test(w)) cands.push(w.slice(0, -2));
    if (w.length >= 4 && /s$/.test(w) && !/(?:ss|us|is)$/.test(w)) cands.push(w.slice(0, -1));
    if (w.length >= 6 && /ing$/.test(w)) {
      const stem = w.slice(0, -3);
      cands.push(stem, stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) cands.push(stem.slice(0, -1));
    }
    if (w.length >= 5 && /ed$/.test(w)) {
      const stem = w.slice(0, -2);
      cands.push(stem, stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) cands.push(stem.slice(0, -1));
    }

    const wfIdx = (typeof getWordFamilyIndex === 'function') ? getWordFamilyIndex() : null;
    const hasPackCase = (typeof packWordCaseIndex !== 'undefined' && packWordCaseIndex && typeof packWordCaseIndex.get === 'function');
    const dictLetters = (typeof window !== 'undefined' && window.__IELTS_DICT_API__ && window.__IELTS_DICT_API__.dictState && window.__IELTS_DICT_API__.dictState.letters) || null;
    const mods = ['listening', 'reading', 'writing', 'speaking'];

    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      if (!c || c.length < 2) continue;
      if (i > 0 && CD_KNOWN_PROPER_NOUNS.has(c)) continue;
      if (CD_COMMON_ENGLISH_WORDS.has(c)) return true;
      if (wfIdx && wfIdx.has(c)) return true;
      if (hasPackCase) {
        for (let mi = 0; mi < mods.length; mi++) {
          const orig = packWordCaseIndex.get('w:' + mods[mi] + ':' + c);
          if (orig && /^[a-z]/.test(orig)) return true;
        }
      }
      if (dictLetters) {
        const shard = dictLetters[c[0]];
        const tup = shard && shard[c];
        if (Array.isArray(tup)) {
          const tags = String(tup[3] || '');
          const cnDef = String(tup[2] || '');
          if (/\b(?:ox3000|ox5000|ielts|cet4|cet6|toefl|gre)\b/i.test(tags) &&
              !/(?:人名|地名|姓氏|男子名|女子名|国名|首都|州名|河名|山脉)/.test(cnDef)) {
            return true;
          }
        }
      }
    }

    if (w.length >= 6 && CD_COMMON_SUFFIX_RE.test(w)) return true;
    return false;
  }

  function isKnownCommonEnglishWord(tok) {
    const cleanTok = String(tok || '').replace(/^['"\u2018\u201C(\[]+|['"\u2019\u201D),.:;!?\]]+$/g, '');
    if (!cleanTok) return false;
    const low = cleanTok.toLowerCase();
    if (!/^[a-z-]+$/.test(low)) return false;
    if (low.includes('-')) {
      const parts = low.split('-').filter(Boolean);
      return parts.length > 0 && parts.every(p => isSingleCommonEnglishWord(p));
    }
    return isSingleCommonEnglishWord(low);
  }

  function isCapitalizedNameToken(tok) {
    const cleanTok = String(tok || '').replace(/^['"\u2018\u201C(\[]+|['"\u2019\u201D),.:;!?\]]+$/g, '');
    if (!cleanTok) return false;
    // ALL-CAPS tokens (e.g. POLLUTION, SOLAR, ENERGY, TRANSPORT) are answer-key formatting, NOT capitalized person names
    const parts = cleanTok.split('-').filter(Boolean);
    return parts.length > 0 && parts.every(p =>
      /^[A-Z\u00C0-\u00D6\u00D8-\u00DE](?:[a-z\u00DF-\u00F6\u00F8-\u00FF']+(?:[A-Z\u00C0-\u00D6\u00D8-\u00DE][a-z\u00DF-\u00F6\u00F8-\u00FF']+)?|'[A-Z\u00C0-\u00D6\u00D8-\u00DE][a-z\u00DF-\u00F6\u00F8-\u00FF']+)$/.test(p)
    );
  }

  function isProperNounOrNameText(txt) {
    const clean = String(txt || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
    if (!clean) return false;
    if (CD_HONORIFIC_RE.test(clean)) return true;
    if (CD_INITIAL_NAME_RE.test(clean)) return true;
    if (/\d/.test(clean)) return true;
    if (CD_DATE_DAY_MONTH_RE.test(clean)) return true;
    const lowNorm = clean.replace(/\s+/g, ' ').toLowerCase();
    if (CD_KNOWN_PROPER_PHRASES.has(lowNorm)) return true;

    const tokens = clean.split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;

    // ALL-CAPS text (e.g. "POLLUTION", "SOLAR ENERGY", "TRANSPORT") is Cambridge answer-key formatting, NOT a proper name
    const isAllCapsText = /[A-Z\u00C0-\u00D6\u00D8-\u00DE]/.test(clean) && !/[a-z\u00DF-\u00F6\u00F8-\u00FF]/.test(clean);
    if (isAllCapsText) {
      const rawWords = tokens
        .map(t => t.replace(/^['"\u2018\u201C(\[]+|['"\u2019\u201D),.:;!?\]]+$/g, '').toLowerCase())
        .filter(Boolean);
      if (rawWords.length === 1 && CD_KNOWN_PROPER_PLACES.has(rawWords[0])) return true;
      if (rawWords.length >= 2 && rawWords.every(w => CD_PROPER_PARTICLES.has(w) || CD_KNOWN_PROPER_PLACES.has(w))) return true;
      return false;
    }

    if (tokens.length === 1) {
      const t0 = tokens[0].replace(/^['"\u2018\u201C(\[]+|['"\u2019\u201D),.:;!?\]]+$/g, '');
      if (!t0 || !/^[A-Z\u00C0-\u00D6\u00D8-\u00DE]/.test(t0)) return false;
      if (isKnownCommonEnglishWord(t0)) return false;
      return isCapitalizedNameToken(t0);
    }

    let capCount = 0;
    let nonParticleCount = 0;
    let commonCount = 0;
    for (let i = 0; i < tokens.length; i++) {
      const raw = tokens[i].replace(/^['"\u2018\u201C(\[]+|['"\u2019\u201D),.:;!?\]]+$/g, '');
      if (!raw) continue;
      const low = raw.toLowerCase();
      if (CD_PROPER_PARTICLES.has(low) && i < tokens.length - 1) continue;
      nonParticleCount++;
      if (isCapitalizedNameToken(raw)) capCount++;
      if (isKnownCommonEnglishWord(raw)) commonCount++;
    }
    if (nonParticleCount === 0) return false;
    // Title-Case academic concepts/phrases (e.g. "Solar Energy", "Public Transport", "Climate Change") are NOT proper names
    if (commonCount === nonParticleCount) return false;
    if (nonParticleCount >= 2 && capCount === nonParticleCount) return true;
    if (capCount >= 2 && (capCount / Math.max(1, nonParticleCount)) >= 0.75) return true;
    return false;
  }

  function isObjectiveVocabWord(ansStr) {
    const clean = String(ansStr || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
    if (!clean || clean.length < 3) return false;
    if (CD_ROMAN_OR_CHOICE_RE.test(clean)) return false;
    if (/^[\d.,:%£$€\s-]+$/.test(clean)) return false;
    if (isProperNounOrNameText(clean)) return false;
    return /[a-zA-Z]{3,}/.test(clean);
  }

  function resolveOptionBoxTerm(optMap, rawVal) {
    if (!optMap || !rawVal) return '';
    const trimmed = String(rawVal || '').trim();
    if (!trimmed) return '';
    const firstBranch = trimmed.split('/')[0].trim();
    const up = firstBranch.toUpperCase();
    return optMap[firstBranch] || optMap[up] || '';
  }

  function isSrsWorthyOptionText(txt, isWordBox) {
    const clean = String(txt || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
    if (!clean || !isObjectiveVocabWord(clean)) return false;
    if (isProperNounOrNameText(clean)) return false;
    if (/[.?!]$/.test(clean)) return false;
    const words = clean.split(/\s+/).filter(Boolean);
    if (isWordBox) return clean.length <= 36 && words.length <= 3;
    // For non-wordbox matching groups (e.g. concise flowchart terms), avoid pulling full sentences into SRS
    return clean.length <= 45 && words.length <= 4;
  }

  function gradeObjectiveModule(mod, sectionData, userAnswers) {
    const answersMap = (sectionData && sectionData.answers) || {};
    const qNums = Object.keys(answersMap).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
    const groups = collectAllGroups(mod, sectionData);
    const partByQ = {};
    const typeByQ = {};
    const optMetaByQ = {};
    const multiGroups = [];

    groups.forEach(({ partNum, group }) => {
      const r = group.range || [];
      const hasDescOpts = Array.isArray(group.optionsBox) && group.optionsBox.length && !isTrivialOptionsBox(group.optionsBox);
      const optMap = hasDescOpts ? buildOptionMap(group.optionsBox) : null;
      const isWordBox = hasDescOpts && isSummaryWordBoxGroup(group);
      const isHeadings = hasDescOpts && isMatchingHeadingsGroup(group);
      const isPeople = hasDescOpts && isMatchingPeopleGroup(group);
      if (r.length === 2) {
        for (let q = r[0]; q <= r[1]; q++) {
          partByQ[q] = partNum;
          typeByQ[q] = group.type || 'gap';
          if (optMap) optMetaByQ[q] = { optMap, isWordBox, isHeadings, isPeople };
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
      const optMeta = optMetaByQ[q] || null;
      const resolvedExpectedTxt = optMeta ? resolveOptionBoxTerm(optMeta.optMap, displayKey) : '';
      const resolvedUserTxt = (optMeta && userRaw) ? resolveOptionBoxTerm(optMeta.optMap, userRaw) : '';
      const expectedDisplay = resolvedExpectedTxt
        ? `${displayKey.split('/')[0].trim()} · ${resolvedExpectedTxt}`
        : displayKey;
      const userDisplay = resolvedUserTxt
        ? `${userRaw.trim()} · ${resolvedUserTxt}`
        : userRaw;

      let vocabTerm = '';
      if (resolvedExpectedTxt && !optMeta.isHeadings && !optMeta.isPeople && isSrsWorthyOptionText(resolvedExpectedTxt, optMeta.isWordBox)) {
        vocabTerm = resolvedExpectedTxt.replace(/\*\*/g, '').replace(/\*/g, '').trim();
      } else if (!optMeta && isObjectiveVocabWord(displayKey)) {
        vocabTerm = displayKey.replace(/\([^)]*\)/g, '').split('/')[0].trim();
      }
      if (!isHit && vocabTerm && !missedWords.includes(vocabTerm)) {
        missedWords.push(vocabTerm);
      }
      rows.push({
        q,
        partNum: partByQ[q] || 1,
        type: typeByQ[q] || 'gap',
        user: userRaw,
        userDisplay,
        expected: displayKey,
        expectedDisplay,
        vocabTerm,
        correct: isHit
      });
    });

    const total = qNums.length || 40;
    const band = convertBand(mod, correctCount, total);
    return { rawScore: correctCount, totalQuestions: total, band, rows, missedWords };
  }

  // ---- Audio Folder Picker & Smart Cambridge Filename Matcher ----
  function matchAudioFileToKey(filePathStr) {
    const s = String(filePathStr || '').replace(/\\/g, '/').trim();
    if (!/\.(?:mp3|m4a|wav|ogg|opus|aac)$/i.test(s)) return null;
    const segs = s.split('/').filter(Boolean);
    if (!segs.length) return null;
    const rawFile = segs[segs.length - 1];
    const baseName = rawFile.replace(/\.(?:mp3|m4a|wav|ogg|opus|aac)$/i, '').trim();
    const dirSegs = segs.slice(0, -1).reverse(); // closest parent directory first
    const searchSegs = [baseName].concat(dirSegs);

    const detectBook = seg => {
      const m = seg.match(/(?:^|[^a-z0-9])(?:cambridge(?:\s*[-_ ]?\s*ielts)?|cam|ielts|c)\s*[-_ ]?0?(1[0-9]|2[0-5])(?=$|[^0-9])/i)
        || seg.match(/剑桥?雅?思?\s*[-_ ]?0?(1[0-9]|2[0-5])(?=$|[^0-9])/);
      return m ? ('cam' + m[1]) : null;
    };

    let bookId = '*';
    for (let i = 0; i < searchSegs.length; i++) {
      const b = detectBook(searchSegs[i]);
      if (b) { bookId = b; break; }
    }

    let testNum = null;
    let partNum = null;

    // 1. Compact combined T<1-4>P<1-4> / C18T3P1 / Test 3 - Part 1 / c18_t3_p1 in basename
    const compactTp = baseName.match(/(?:^|[^a-z]|(?:cambridge(?:\s*[-_ ]?\s*ielts)?|cam|ielts|c)\s*[-_ ]?0?(?:1[0-9]|2[0-5]))(?:test|t)\s*[-_ ]?0?([1-4])[\s\-_.]*(?:part|section|sec|audio|track|p|s)\s*[-_ ]?0?([1-4])(?=$|[^0-9])/i);
    if (compactTp) {
      testNum = Number(compactTp[1]);
      partNum = Number(compactTp[2]);
    }

    // 2. Numeric triple in basename: 18-3-1 / 18_3_1 / 18.3.1 / C18-3-1 (rejects ISO dates like 2026-03-01)
    if (!testNum || !partNum) {
      const numTriple = baseName.match(/^(?:(?:cambridge(?:\s*[-_ ]?\s*ielts)?|cam|ielts|c|剑桥?雅?思?)\s*[-_ ]?)?(1[0-9]|2[0-5])\s*[-_.]\s*([1-4])\s*[-_.]\s*([1-4])(?:$|[^0-9])/i);
      if (numTriple) {
        if (bookId === '*') bookId = 'cam' + numTriple[1];
        testNum = Number(numTriple[2]);
        partNum = Number(numTriple[3]);
      }
    }

    // 3. Pure numeric pair in basename: 3-1 / 3_1 / 3.1 (e.g. Cambridge 18/3-1.mp3)
    if (!testNum || !partNum) {
      const numPair = baseName.match(/^([1-4])\s*[-_.]\s*([1-4])$/);
      if (numPair) {
        testNum = Number(numPair[1]);
        partNum = Number(numPair[2]);
      }
    }

    // 4. Separate test & part detection (basename first, then closest parent folder outward)
    const detectTest = seg => {
      const m = seg.match(/(?:^|[^a-z0-9])(?:test|t)\s*[-_ ]?0?([1-4])(?=$|[^0-9])/i)
        || seg.match(/(?:测试|第)\s*([1-4])\s*套?/);
      return m ? Number(m[1]) : null;
    };
    const detectPart = (seg, isBasename) => {
      const m = seg.match(/(?:^|[^a-z0-9])(?:part|section|sec|p|s)\s*[-_ ]?0?([1-4])(?=$|[^0-9])/i)
        || seg.match(/第\s*([1-4])\s*(?:部分|篇)/);
      if (m) return Number(m[1]);
      if (isBasename) {
        const mBase = seg.match(/(?:^|[^a-z0-9])(?:audio|track)\s*[-_ ]?0?([1-4])(?=$|[^0-9])/i)
          || seg.match(/^0?([1-4])$/);
        if (mBase) return Number(mBase[1]);
      }
      return null;
    };

    if (!partNum) {
      for (let i = 0; i < searchSegs.length; i++) {
        const p = detectPart(searchSegs[i], i === 0);
        if (p) { partNum = p; break; }
      }
    }
    if (!testNum) {
      for (let i = 0; i < searchSegs.length; i++) {
        const t = detectTest(searchSegs[i]);
        if (t) { testNum = t; break; }
      }
    }

    if (!testNum || !partNum) return null;
    return { bookId, testNum, partNum };
  }

  function clearMountedAudio() {
    cdState.mountedAudio.forEach(entry => {
      if (entry && entry.url) { try { URL.revokeObjectURL(entry.url); } catch (e) {} }
    });
    cdState.mountedAudio.clear();
    cdState.mountedCount = 0;
  }

  function handleAudioFolderFiles(fileList, opts) {
    if (!fileList || !fileList.length) return 0;
    const rawPref = opts && typeof opts.preferredBookId === 'string' ? opts.preferredBookId.trim().toLowerCase() : '';
    const prefBook = /^cam\d+$/.test(rawPref) ? rawPref : '';
    let added = 0;
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!f) continue;
      const rel = f.webkitRelativePath || f.name || '';
      const m = matchAudioFileToKey(rel);
      if (!m) continue;
      // Explicit bookId in path always wins; only unlabeled folders bind to active book context
      const effectiveBookId = m.bookId !== '*' ? m.bookId : (prefBook || '*');
      const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(f)
        : `blob:mock/${encodeURIComponent(rel || f.name || '')}`;
      const exactKey = `${effectiveBookId}:${m.testNum}:${m.partNum}`;
      const prev = cdState.mountedAudio.get(exactKey);
      if (prev && prev.url) { try { URL.revokeObjectURL(prev.url); } catch (e) {} }
      cdState.mountedAudio.set(exactKey, {
        url,
        name: f.name || rel.split('/').pop() || exactKey,
        relPath: rel,
        bookId: effectiveBookId,
        testNum: m.testNum,
        partNum: m.partNum
      });
      added++;
    }
    cdState.mountedCount = cdState.mountedAudio.size;
    return added;
  }

  function resolvePartAudioSrc(testObj, partObj) {
    const bId = (testObj && testObj.bookId) || '*';
    const tNum = (testObj && testObj.testNum) || 1;
    const pNum = (partObj && partObj.partNum) || 1;
    const expectedRel = (partObj && partObj.audioRel) ? String(partObj.audioRel) : '';
    const audioMode = (partObj && partObj.audioMode) ? String(partObj.audioMode) : '';
    const audioIssue = (partObj && partObj.audioIssue && typeof partObj.audioIssue === 'object') ? partObj.audioIssue : null;
    const expectedFile = expectedRel
      ? expectedRel.split('/').pop()
      : ((bId && bId !== '*' && bId !== 'builtin' && bId !== 'personal-notes' && audioMode !== 'tts-demo') ? `t${tNum}_p${pNum}.mp3` : '');
    const exactHit = (bId && bId !== '*') ? cdState.mountedAudio.get(`${bId}:${tNum}:${pNum}`) : null;
    const wildHit = !exactHit ? cdState.mountedAudio.get(`*:${tNum}:${pNum}`) : null;
    const hit = exactHit || wildHit;
    if (hit) {
      return {
        src: hit.url,
        label: hit.name,
        relPath: expectedRel,
        expectedFile: expectedFile || hit.name,
        mounted: true,
        exactBookMatch: Boolean(exactHit),
        isDemoTts: false,
        audioIssue: null
      };
    }
    if (audioMode === 'tts-demo') {
      return {
        src: '',
        label: 'Demo TTS 语音示范',
        relPath: '',
        expectedFile: '',
        mounted: false,
        exactBookMatch: false,
        isDemoTts: true,
        audioIssue: null
      };
    }
    if (expectedRel) {
      return {
        src: expectedRel,
        label: expectedFile || expectedRel,
        relPath: expectedRel,
        expectedFile: expectedFile || expectedRel,
        mounted: false,
        exactBookMatch: false,
        isDemoTts: false,
        audioIssue
      };
    }
    return {
      src: '',
      label: expectedFile || '未挂载音频',
      relPath: '',
      expectedFile,
      mounted: false,
      exactBookMatch: false,
      isDemoTts: false,
      audioIssue
    };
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

  function isSpokenNumberToken(tok) {
    const low = String(tok || '').toLowerCase().replace(/^[,.;:!?()[\]"'“”‘’]+|[,.;:!?()[\]"'“”‘’]+$/g, '');
    if (!low) return false;
    if (/^[£$€¥+-]?\d+(?:[.,:/-]\d+)*(?:st|nd|rd|th|%|s|am|pm)?$/i.test(low)) return true;
    if (CD_SPOKEN_NUM_TOKENS.has(low)) return true;
    if (low.includes('-')) {
      const parts = low.split('-').filter(Boolean);
      if (parts.length >= 2 && parts.every(pt => CD_SPOKEN_NUM_TOKENS.has(pt) || /^\d+$/.test(pt))) return true;
    }
    return false;
  }

  function isSpokenNumberOrTimePhrase(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return false;
    const toks = trimmed.split(/\s+/).filter(Boolean);
    if (!toks.length) return false;
    let hasNum = false;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i].replace(/^[,.;:!?()[\]"'“”‘’]+|[,.;:!?()[\]"'“”‘’]+$/g, '');
      const low = t.toLowerCase();
      if (!low) continue;
      if (isSpokenNumberToken(low)) {
        hasNum = true;
      } else if (CD_TIME_MERIDIEM_RE.test(low) && i === toks.length - 1 && hasNum) {
        continue;
      } else if (low === 'a' && i === 0 && toks.length >= 2) {
        const nextLow = toks[1].replace(/^[,.;:!?()[\]"'“”‘’]+|[,.;:!?()[\]"'“”‘’]+$/g, '').toLowerCase();
        if (/^(?:hundred|thousand|million|quarter|half)$/.test(nextLow)) continue;
        return false;
      } else if (CD_SPOKEN_NUM_LINKERS.has(low) && i > 0 && i < toks.length - 1) {
        continue;
      } else {
        return false;
      }
    }
    return hasNum;
  }

  // ---- Official IELTS Word/Number Limit Checker (separates wordCount & numCount) ----
  function checkIeltsWordLimit(val, wordLimitStr, maxWords) {
    const raw = String(val == null ? '' : val).trim();
    const wlRaw = String(wordLimitStr || '').trim();
    const wl = wlRaw.toUpperCase();
    const numberOnly = /\b(?:A\s+)?NUMBERS?\s+ONLY\b/.test(wl);
    const allowNumber = numberOnly || /\b(?:AND\/OR\s+)?(?:A\s+)?NUMBERS?\b/.test(wl);
    let maxW = 0;
    if (numberOnly) {
      maxW = 0;
    } else if (/\b(?:ONE|1)\s+WORD\b/.test(wl)) {
      maxW = 1;
    } else if (/\b(?:TWO|2)\s+WORDS?\b/.test(wl)) {
      maxW = 2;
    } else if (/\b(?:THREE|3)\s+WORDS?\b/.test(wl)) {
      maxW = 3;
    } else if (/\b(?:FOUR|4)\s+WORDS?\b/.test(wl)) {
      maxW = 4;
    } else if (Number(maxWords) > 0) {
      maxW = Math.floor(Number(maxWords));
    }

    const tokens = raw ? raw.split(/\s+/).filter(Boolean) : [];
    let wordCount = 0;
    let numCount = 0;
    const parenFree = raw.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
    const normLow = parenFree.toLowerCase();

    if (!tokens.length) {
      // empty
    } else if (CD_UK_POSTCODE_RE.test(parenFree) || CD_PHONE_MULTI_RE.test(parenFree) || isSpokenNumberOrTimePhrase(raw)) {
      // Official IELTS rules: postcodes (DW30 7YZ), multi-part phone numbers (0412 665 903),
      // and written-out numbers/times (two hundred and fifty, three thirty, eleven am) count as A NUMBER
      numCount = 1;
    } else if (CD_DATE_DM_RE.test(normLow) || CD_DATE_MD_RE.test(normLow)) {
      // Official IELTS date expressions (e.g. "the 13th of January", "24(th) April", "6th April") = 1 word + 1 number
      wordCount = 1;
      numCount = 1;
    } else {
      const numTokenRe = /^[£$€¥+-]?\d+(?:[.,:/-]\d+)*(?:st|nd|rd|th|%|s|am|pm)?$/i;
      tokens.forEach(tok => {
        const stripped = tok.replace(/^[,.;:!?()[\]"'“”‘’]+|[,.;:!?()[\]"'“”‘’]+$/g, '');
        if (!stripped) return;
        if (numTokenRe.test(stripped)) numCount++;
        else wordCount++;
      });
    }

    const limitLabel = wlRaw || (numberOnly ? 'A NUMBER ONLY' : (maxW === 1 ? 'ONE WORD ONLY' : (maxW > 1 ? `NO MORE THAN ${maxW} WORDS` : '')));
    if (!tokens.length || (!numberOnly && maxW <= 0)) {
      return { ok: true, over: false, wordCount, numCount, maxWords: maxW, allowNumber, numberOnly, limitLabel, reason: '' };
    }

    let over = false;
    if (numberOnly) {
      over = wordCount > 0 || numCount > 1;
    } else if (allowNumber) {
      over = wordCount > maxW || numCount > 1;
    } else {
      over = (wordCount + numCount) > maxW;
    }

    let reason = '';
    if (over) {
      const parts = [];
      if (wordCount > 0) parts.push(`${wordCount} 词`);
      if (numCount > 0) parts.push(`${numCount} 数字`);
      const curDesc = parts.length ? `当前 ${parts.join(' + ')}` : `当前 ${tokens.length} 项`;
      reason = `${curDesc} · 本题限 ${limitLabel}`;
    }
    return { ok: !over, over, wordCount, numCount, maxWords: maxW, allowNumber, numberOnly, limitLabel, reason };
  }

  function syncGapWordLimitDom(inp) {
    if (!inp) return null;
    const wlStr = (inp.dataset && inp.dataset.wordLimit) || '';
    const maxW = Number(inp.dataset && inp.dataset.maxWords) || 0;
    const res = checkIeltsWordLimit(inp.value, wlStr, maxW);
    const isStrict = Boolean(cdState.session && cdState.session.mode === 'exam');
    const showWarn = Boolean(!isStrict && res.over);
    inp.classList.toggle('is-over', showWarn);
    const wrap = inp.closest ? inp.closest('.cd-blank-wrap') : null;
    const tipEl = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.cd-wl-tip') : null;
    if (tipEl) {
      tipEl.textContent = showWarn ? res.reason : '';
      tipEl.style.display = showWarn ? 'inline-flex' : 'none';
    }
    return res;
  }

  function cdFormatInlineMd(seg) {
    let h = cdEsc(seg);
    h = h.replace(/&lt;br\s*\/?&gt;/gi, '<br>');
    h = h.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    h = h.replace(/\*\*([^*\n]+)\*([^*\n]+)\*\*\*/g, '<strong>$1<em>$2</em></strong>');
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(^|[\s([{"'“‘>;])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=$|[\s.,;:!?)\]}"'”’<&])/g, '$1<em>$2</em>');
    return h;
  }

  function renderDdSlotHtml(q, val, optMap, opts) {
    const o = opts || {};
    const keyUp = String(val || '').trim().toUpperCase();
    const matchKey = optMap && optMap[keyUp] ? keyUp : (optMap && optMap[String(val || '').trim()] ? String(val || '').trim() : keyUp);
    const optText = (optMap && optMap[matchKey]) || '';
    const isFilled = Boolean(val && optText);
    const cls = ['cd-dd-slot'];
    if (isFilled) cls.push('is-filled');
    if (o.isHeading) cls.push('is-heading-slot');
    if (o.inPassage) cls.push('is-in-passage');
    if (o.isActive) cls.push('is-active');
    if (o.isTarget) cls.push('is-target');
    let fbHtml = '';
    if (o.checked && o.gradeMap && o.gradeMap[q]) {
      const gr = o.gradeMap[q];
      cls.push(gr.correct ? 'is-ok' : 'is-bad');
      fbHtml = gr.correct
        ? `<span class="cd-instant-fb ok">✓</span>`
        : `<span class="cd-instant-fb bad">✗ ${cdEsc(gr.expectedDisplay || gr.expected)}</span>`;
    }
    const inner = isFilled
      ? `<span class="cd-dd-slot-pill" draggable="true" data-cd-drag-key="${cdEsc(matchKey)}" data-cd-from-q="${q}" data-cd-group="${cdEsc(o.groupKey || '')}"><span class="cd-dd-pill-text">${o.isHeading ? `<strong>${cdEsc(matchKey)}</strong> ` : ''}${cdFormatInlineMd(optText)}</span><button type="button" class="cd-dd-clear" data-cd-dd-clear="${q}" data-cd-group="${cdEsc(o.groupKey || '')}" title="Clear" aria-label="Clear Question ${q}">×</button></span>`
      : `<span class="cd-dd-slot-num">${q}</span>`;
    const wrapTag = o.inPassage ? 'div' : 'span';
    return `<${wrapTag} class="cd-dd-wrap${o.inPassage ? ' is-in-passage' : ''}" data-q-anchor="${q}"><span class="${cls.join(' ')}" data-cd-dd-slot="${q}" data-cd-group="${cdEsc(o.groupKey || '')}" tabindex="0" role="button" aria-label="Question ${q}">${inner}</span>${fbHtml}</${wrapTag}>`;
  }

  // ---- Markdown-Lite Gap Body Renderer ({{N}} inline inputs / drag-drop slots + tables/lists) ----
  function renderInlineRich(text, answers, extraMeta) {
    // Split on {{N}} tokens
    const parts = String(text || '').split(/(\{\{\d+\}\})/g);
    const isStrict = Boolean(extraMeta && extraMeta.strictExam);
    const ddOptMap = extraMeta && extraMeta.ddOptMap ? extraMeta.ddOptMap : null;
    return parts.map(seg => {
      const m = seg.match(/^\{\{(\d+)\}\}$/);
      if (!m) {
        return cdFormatInlineMd(seg);
      }
      const q = Number(m[1]);
      const val = (answers && answers[String(q)]) || '';
      if (ddOptMap) {
        return renderDdSlotHtml(q, val, ddOptMap, {
          groupKey: extraMeta.groupKey,
          isActive: extraMeta.activeQ === q,
          checked: extraMeta.checked,
          gradeMap: extraMeta.gradeMap
        });
      }
      const wlStr = (extraMeta && extraMeta.wordLimit) || '';
      const maxW = (extraMeta && extraMeta.maxWords) ? extraMeta.maxWords : 0;
      const wlRes = checkIeltsWordLimit(val, wlStr, maxW);
      const showWarn = Boolean(!isStrict && wlRes.over);
      const cls = ['cd-gap-input'];
      if (showWarn) cls.push('is-over');
      let fbHtml = '';
      if (extraMeta && extraMeta.checked && extraMeta.gradeMap && extraMeta.gradeMap[q]) {
        const g = extraMeta.gradeMap[q];
        cls.push(g.correct ? 'is-ok' : 'is-bad');
        fbHtml = g.correct
          ? `<span class="cd-instant-fb ok">✓</span>`
          : `<span class="cd-instant-fb bad">✗ ${cdEsc(g.expected)}</span>`;
      }
      const wlTipHtml = `<span class="cd-wl-tip" data-cd-wl-tip="${q}" style="display:${showWarn ? 'inline-flex' : 'none'}">${showWarn ? cdEsc(wlRes.reason) : ''}</span>`;
      return `<span class="cd-blank-wrap" data-q-anchor="${q}"><input type="text" class="${cls.join(' ')}" data-cd-q="${q}" data-word-limit="${cdEsc(wlStr)}" data-max-words="${maxW}" tabindex="${q}" placeholder="${q}" title="Question ${q}" value="${cdEsc(val)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" aria-label="Question ${q}">${wlTipHtml}${fbHtml}</span>`;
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

  function isTrivialOptionsBox(optionsBox) {
    if (!Array.isArray(optionsBox) || !optionsBox.length) return true;
    return optionsBox.every(o => {
      if (!o || typeof o !== 'object') return true;
      const k = String(o.key == null ? '' : o.key).trim().toUpperCase();
      const t = String(o.text == null ? '' : o.text).trim().toUpperCase();
      if (!t || k === t) return true;
      const trivM = t.match(/^(?:PARAGRAPH|SECTION|LOCATION|PART|AREA|LETTER|OPTION)\s+([A-Z])[.:]?$/);
      return Boolean(trivM && trivM[1] === k);
    });
  }

  function getMatchOptionKeys(g) {
    if (g && Array.isArray(g.optionKeys) && g.optionKeys.length) {
      return g.optionKeys.map(k => String(k).trim()).filter(Boolean);
    }
    if (g && Array.isArray(g.optionsBox) && g.optionsBox.length) {
      return g.optionsBox.map(o => String(o && o.key != null ? o.key : '').trim()).filter(Boolean);
    }
    const inst = String((g && g.instruction) || '');
    const rngM = inst.match(/\b([A-Z])[–-]([A-Z])\b/);
    if (rngM) {
      const c1 = rngM[1].charCodeAt(0);
      const c2 = rngM[2].charCodeAt(0);
      if (c2 >= c1 && c2 - c1 <= 15) {
        const arr = [];
        for (let c = c1; c <= c2; c++) arr.push(String.fromCharCode(c));
        return arr;
      }
    }
    const listM = inst.match(/\bA,\s*B(?:,\s*C)?(?:,\s*or\s*|\s+or\s+)([C-H])\b/);
    if (listM) {
      const c2 = listM[1].charCodeAt(0);
      const arr = [];
      for (let c = 65; c <= c2; c++) arr.push(String.fromCharCode(c));
      return arr;
    }
    return ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  }

  function isMatchingHeadingsGroup(g) {
    if (!g || g.type !== 'match' || !Array.isArray(g.optionsBox) || !g.optionsBox.length || isTrivialOptionsBox(g.optionsBox)) return false;
    const allRoman = g.optionsBox.every(o => /^[ivx]+$/i.test(String((o && o.key) || '').trim()));
    return allRoman || /\bheadings?\b/i.test(String(g.instruction || ''));
  }

  function isMatchingPeopleGroup(g) {
    if (!g || g.type !== 'match' || !Array.isArray(g.optionsBox) || !g.optionsBox.length || isTrivialOptionsBox(g.optionsBox)) return false;
    const metaTxt = `${g.instruction || ''} ${g.title || ''} ${g.optionsTitle || ''}`;
    if (/\blist\s+of\s+(?:people|researchers?|experts?|scientists?|authors?|writers?|psychologists?|historians?|organisations?|organizations?|companies|institutions?|countries|places|cities|regions|periods|dates|years|names)\b/i.test(metaTxt)) {
      return true;
    }
    const texts = g.optionsBox
      .map(o => String((o && o.text) || '').replace(/\*\*/g, '').replace(/\*/g, '').trim())
      .filter(Boolean);
    if (texts.length >= 2) {
      const properHits = texts.filter(t => isProperNounOrNameText(t)).length;
      if ((properHits / texts.length) >= 0.6) return true;
    }
    return false;
  }

  function isSummaryWordBoxGroup(g) {
    return Boolean(g && g.type === 'gap' && Array.isArray(g.optionsBox) && g.optionsBox.length && !isTrivialOptionsBox(g.optionsBox));
  }

  function buildOptionMap(optionsBox) {
    const map = {};
    (optionsBox || []).forEach(o => {
      if (!o || o.key == null) return;
      const k = String(o.key).trim();
      map[k] = String(o.text || '');
      map[k.toUpperCase()] = String(o.text || '');
    });
    return map;
  }

  function groupAllowsLetterReuse(g) {
    return /more than once/i.test(String((g && g.instruction) || ''));
  }

  function getUsedKeysInGroup(g, answers) {
    const used = new Set();
    const r = (g && g.range) || [];
    if (r.length === 2 && answers) {
      for (let q = r[0]; q <= r[1]; q++) {
        const v = String(answers[String(q)] || '').trim();
        if (v) {
          used.add(v);
          used.add(v.toUpperCase());
        }
      }
    }
    return used;
  }

  function renderDdBankHtml(optionsBox, gIdx, usedKeys, allowReuse, opts) {
    const o = opts || {};
    const cls = ['cd-dd-bank'];
    if (o.isHeadings) cls.push('is-headings');
    if (o.isFlow) cls.push('is-flow-bank');
    const titleTxt = o.title || (o.isHeadings ? 'List of Headings' : 'Options');
    return `
      <div class="${cls.join(' ')}" data-cd-dd-bank="${cdEsc(gIdx)}">
        <div class="cd-dd-bank-head">
          <span>${cdEsc(titleTxt)}</span>
          <span class="cd-dd-bank-hint">Drag or click into a gap</span>
        </div>
        <div class="cd-dd-bank-list">
          ${(optionsBox || []).map(opt => {
            const k = String(opt.key || '').trim();
            const isUsed = !allowReuse && (usedKeys.has(k) || usedKeys.has(k.toUpperCase()));
            return `<button type="button" class="cd-dd-chip${o.isHeadings ? ' is-heading' : ''}${isUsed ? ' is-used' : ''}" draggable="true" data-cd-dd-chip="${cdEsc(k)}" data-cd-group="${cdEsc(gIdx)}"><span class="cd-dd-chip-key">${cdEsc(k)}</span><span class="cd-dd-chip-txt">${cdFormatInlineMd(opt.text || '')}</span></button>`;
          }).join('')}
        </div>
      </div>`;
  }

  function renderFlowArrowHtml() {
    return '<div class="cd-flow-arrow" aria-hidden="true"><svg viewBox="0 0 24 22" width="22" height="20"><line x1="12" y1="1" x2="12" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polygon points="7,13 17,13 12,20" fill="currentColor"/></svg></div>';
  }

  function getGroupVisualHtml(g) {
    if (!g || typeof g !== 'object') return '';
    const svgRaw = g.chartSvg || g.mapSvg || g.diagramSvg || g.figureSvg || '';
    if (svgRaw && String(svgRaw).trim()) return String(svgRaw);
    const imgSrc = g.image || g.mapImage || g.diagramImage || g.figureImage || '';
    if (imgSrc && String(imgSrc).trim()) return `<img src="${cdEsc(imgSrc)}" alt="Diagram">`;
    return '';
  }

  // ---- Question Group Renderer (gap / dd-summary / mcq / multi / match / headings / flowchart / map / radio-matrix / tfng / ynng) ----
  function renderQuestionGroup(g, gIdx, s) {
    const range = g.range || [1, 1];
    const rangeTxt = range[0] === range[1] ? `Question ${range[0]}` : `Questions ${range[0]}–${range[1]}`;
    const isPractice = s.mode === 'practice';
    const isPostReview = Boolean(s.submitted && s.reportContextReview);
    const isStrict = !isPractice && !isPostReview;
    const checked = Boolean((isPractice && s.checkedGroups[gIdx]) || isPostReview);
    let gradeMap = null;
    if (checked) {
      const fullGrade = (isPostReview && s.report && Array.isArray(s.report.rows) && s.report.rows.length)
        ? s.report
        : gradeObjectiveModule(s.module, s.sectionData, s.answers);
      gradeMap = {};
      (fullGrade.rows || []).forEach(r => { gradeMap[r.q] = r; });
    }
    const checkBtn = (isPractice && !isPostReview)
      ? `<button type="button" class="btn btn-sm" data-cd-check-group="${gIdx}">${checked ? '🔄 隐藏核对' : '✓ 核对本组'}</button>`
      : '';
    const wlHtml = g.wordLimit ? `<span class="cd-wordlimit">${cdEsc(g.wordLimit)}</span>` : '';
    const rawVisual = getGroupVisualHtml(g);
    const useMapSplit = Boolean(s && s.module === 'listening' && rawVisual);
    const visualHtml = rawVisual
      ? (useMapSplit ? '' : `<div class="cd-chart-wrap" data-cd-visual-slot="${cdEsc(gIdx)}">${rawVisual}</div>`)
      : '';
    const isWordBoxSummary = isSummaryWordBoxGroup(g);
    const isHeadings = isMatchingHeadingsGroup(g);
    const isFlowChart = Boolean(g.flowChart);
    const hasDescriptiveOptBox = Array.isArray(g.optionsBox) && g.optionsBox.length && !isTrivialOptionsBox(g.optionsBox);
    const suppressStandardOptBox = isWordBoxSummary || isHeadings || (isFlowChart && g.type === 'match' && hasDescriptiveOptBox);
    const optBoxHtml = (hasDescriptiveOptBox && !suppressStandardOptBox)
      ? `<div class="cd-opt-box"><div class="cd-opt-box-grid">${g.optionsBox.map(o => `<div><strong>${cdEsc(o.key)}</strong> ${cdFormatInlineMd(o.text)}</div>`).join('')}</div></div>`
      : '';

    let contentHtml = '';
    if (isFlowChart && g.type === 'gap') {
      const steps = Array.isArray(g.flowSteps) && g.flowSteps.length
        ? g.flowSteps
        : String(g.body || '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^[-*•]?\s*↓$/.test(l)).map(l => l.replace(/^[-*•]\s+/, ''));
      const meta = { wordLimit: g.wordLimit || '', maxWords: g.maxWords || 0, checked, gradeMap, strictExam: isStrict };
      contentHtml = `
        <div class="cd-flowchart">
          ${g.flowTitle ? `<div class="cd-flow-title">${cdEsc(g.flowTitle)}</div>` : ''}
          ${steps.map((st, idx) => `<div class="cd-flow-box">${renderInlineRich(st, s.answers, meta)}</div>${idx < steps.length - 1 ? renderFlowArrowHtml() : ''}`).join('')}
        </div>`;
    } else if (isFlowChart && g.type === 'match' && hasDescriptiveOptBox) {
      const optMap = buildOptionMap(g.optionsBox);
      const usedKeys = getUsedKeysInGroup(g, s.answers);
      const allowReuse = groupAllowsLetterReuse(g);
      const boxesHtml = (g.items || []).map((it, idx) => {
        const cur = String(s.answers[String(it.q)] || '');
        const slotHtml = renderDdSlotHtml(it.q, cur, optMap, {
          groupKey: gIdx,
          isActive: s.activeQ === it.q,
          checked,
          gradeMap
        });
        const promptRaw = String(it.prompt || '');
        const stepContent = /_{3,}/.test(promptRaw)
          ? cdFormatInlineMd(promptRaw).replace(/_{3,}/, slotHtml)
          : `<div class="cd-flow-stage-row"><span class="cd-flow-stage-lbl">${cdFormatInlineMd(promptRaw)}</span>${slotHtml}</div>`;
        return `<div class="cd-flow-box">${stepContent}</div>${idx < (g.items || []).length - 1 ? renderFlowArrowHtml() : ''}`;
      }).join('');
      const bankHtml = renderDdBankHtml(g.optionsBox, gIdx, usedKeys, allowReuse, { isFlow: true, title: 'Choose from the box' });
      contentHtml = `
        <div class="cd-flow-split">
          <div class="cd-flowchart">
            ${g.flowTitle ? `<div class="cd-flow-title">${cdEsc(g.flowTitle)}</div>` : ''}
            ${boxesHtml}
          </div>
          ${bankHtml}
        </div>`;
    } else if (isWordBoxSummary) {
      const ddOptMap = buildOptionMap(g.optionsBox);
      const usedKeys = getUsedKeysInGroup(g, s.answers);
      const allowReuse = groupAllowsLetterReuse(g);
      const bodyHtml = renderGapBody(g.body || '', s.answers, {
        ddOptMap,
        groupKey: gIdx,
        activeQ: s.activeQ,
        checked,
        gradeMap,
        strictExam: isStrict
      });
      const bankHtml = renderDdBankHtml(g.optionsBox, gIdx, usedKeys, allowReuse, { title: 'Word / Phrase List' });
      contentHtml = `${bodyHtml}${bankHtml}`;
    } else if (g.type === 'gap') {
      contentHtml = renderGapBody(g.body || '', s.answers, { wordLimit: g.wordLimit || '', maxWords: g.maxWords || 0, checked, gradeMap, strictExam: isStrict });
      if (Array.isArray(g.sentenceAudioItems) && g.sentenceAudioItems.length) {
        contentHtml += `<div class="cd-note-tts-bar" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${g.sentenceAudioItems.map((it, si) => `<button type="button" class="btn btn-sm cd-note-tts-btn" data-cd-note-tts="${cdEsc(it.fullSpoken)}">🔊 朗读第 ${si + 1} 句</button>`).join('')}</div>`;
      }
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
          <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${range[0]}–${range[1]}</span><div>${cdFormatInlineMd(g.prompt || `Choose ${pick} letters.`)}</div></div>
          <div class="cd-opts-col">
            ${(g.options || []).map(o => {
              const sel = chosen.includes(String(o.key).toUpperCase());
              return `<label class="cd-opt-lbl ${sel ? 'is-selected' : ''}"><input type="checkbox" data-cd-multi-start="${range[0]}" data-cd-multi-end="${range[1]}" data-cd-multi-pick="${pick}" value="${cdEsc(o.key)}" ${sel ? 'checked' : ''}><span><strong>${cdEsc(o.key)}</strong> ${cdFormatInlineMd(o.text)}</span></label>`;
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
            <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${it.q}</span><div>${cdFormatInlineMd(it.prompt)} ${fb}</div></div>
            <div class="cd-opts-col">
              ${(it.options || []).map(o => {
                const sel = cur === String(o.key).toUpperCase();
                return `<label class="cd-opt-lbl ${sel ? 'is-selected' : ''}"><input type="radio" name="cd_q_${it.q}" data-cd-q="${it.q}" value="${cdEsc(o.key)}" ${sel ? 'checked' : ''}><span><strong>${cdEsc(o.key)}</strong> ${cdFormatInlineMd(o.text)}</span></label>`;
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
            <div class="cd-qitem-prompt"><span class="cd-qnum-tag">${it.q}</span><div>${cdFormatInlineMd(it.prompt)} ${fb}</div></div>
            <div class="cd-opts-row">
              ${choices.map(ch => `<label class="cd-opt-lbl ${cur === ch ? 'is-selected' : ''}"><input type="radio" name="cd_q_${it.q}" data-cd-q="${it.q}" value="${ch}" ${cur === ch ? 'checked' : ''}><span>${ch}</span></label>`).join('')}
            </div>
          </div>`;
      }).join('');
    } else if (isHeadings) {
      const optMap = buildOptionMap(g.optionsBox);
      const usedKeys = getUsedKeysInGroup(g, s.answers);
      const allowReuse = groupAllowsLetterReuse(g);
      const bankHtml = renderDdBankHtml(g.optionsBox, gIdx, usedKeys, allowReuse, { isHeadings: true, title: 'List of Headings' });
      const rowsHtml = (g.items || []).map(it => {
        const cur = String(s.answers[String(it.q)] || '');
        const slotHtml = renderDdSlotHtml(it.q, cur, optMap, {
          groupKey: gIdx,
          isHeading: true,
          isActive: s.activeQ === it.q,
          checked,
          gradeMap
        });
        return `
          <div class="cd-qitem cd-heading-qrow ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}">
            <div class="cd-heading-qlbl"><span class="cd-qnum-tag">${it.q}</span><span>${cdFormatInlineMd(it.prompt)}</span></div>
            ${slotHtml}
          </div>`;
      }).join('');
      contentHtml = `${bankHtml}<div class="cd-heading-qlist">${rowsHtml}</div>`;
    } else if (g.type === 'match') {
      const fallbackKeys = getMatchOptionKeys(g);
      const useRadioMatrix = fallbackKeys.length <= 10 && fallbackKeys.every(k => k.length <= 2);
      if (useRadioMatrix) {
        contentHtml = `
          <div class="cd-radio-matrix-wrap${useMapSplit ? ' is-map-matrix' : ''}">
            <table class="cd-radio-matrix${useMapSplit ? ' is-compact' : ''}">
              <thead>
                <tr>
                  <th class="cd-rm-qcol"></th>
                  ${fallbackKeys.map(k => `<th class="cd-rm-kcol">${cdEsc(k)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${(g.items || []).map(it => {
                  const cur = String(s.answers[String(it.q)] || '').toUpperCase();
                  const fb = checked && gradeMap && gradeMap[it.q]
                    ? (gradeMap[it.q].correct ? `<span class="cd-instant-fb ok">✓</span>` : `<span class="cd-instant-fb bad">✗ ${cdEsc(gradeMap[it.q].expected)}</span>`)
                    : '';
                  return `
                    <tr class="cd-qitem cd-rm-row ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}">
                      <td class="cd-rm-prompt"><span class="cd-qnum-tag">${it.q}</span><span class="cd-rm-text">${cdFormatInlineMd(it.prompt)} ${fb}</span></td>
                      ${fallbackKeys.map(k => {
                        const sel = cur === String(k).toUpperCase();
                        return `<td class="cd-rm-cell${sel ? ' is-selected' : ''}"><label class="cd-rm-lbl"><input type="radio" class="cd-rm-radio" name="cd_q_${it.q}" data-cd-q="${it.q}" value="${cdEsc(k)}" ${sel ? 'checked' : ''} aria-label="Question ${it.q} Option ${cdEsc(k)}"></label></td>`;
                      }).join('')}
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`;
      } else {
        contentHtml = (g.items || []).map(it => {
          const cur = String(s.answers[String(it.q)] || '').toUpperCase();
          const fb = checked && gradeMap && gradeMap[it.q]
            ? (gradeMap[it.q].correct ? `<span class="cd-instant-fb ok">✓</span>` : `<span class="cd-instant-fb bad">✗ ${cdEsc(gradeMap[it.q].expected)}</span>`)
            : '';
          return `
            <div class="cd-qitem ${s.activeQ === it.q ? 'is-active' : ''}" data-q-anchor="${it.q}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="display:flex;align-items:flex-start;gap:8px;flex:1;min-width:200px;"><span class="cd-qnum-tag">${it.q}</span><span>${cdFormatInlineMd(it.prompt)} ${fb}</span></div>
              <select class="cd-match-select" data-cd-q="${it.q}" aria-label="Question ${it.q}">
                <option value="">${isStrict ? 'Select' : '-- 选择 --'}</option>
                ${fallbackKeys.map(k => `<option value="${cdEsc(k)}" ${cur === String(k).toUpperCase() ? 'selected' : ''}>${cdEsc(k)}</option>`).join('')}
              </select>
            </div>`;
        }).join('');
      }
    }

    const mapSplitPct = (s && typeof s.mapSplitPct === 'number') ? s.mapSplitPct : 52;
    const bodyAreaHtml = useMapSplit
      ? `<div class="cd-map-split" data-cd-map-split="1">
           <div class="cd-map-left" style="flex:0 0 ${mapSplitPct}%;"><div class="cd-map-visual" data-cd-visual-slot="${cdEsc(gIdx)}">${rawVisual}</div></div>
           <div class="cd-splitter cd-map-splitter" role="separator" aria-orientation="vertical" aria-label="Resize map and questions" tabindex="0" title="拖拽调整地图与答题表比例（双击重置 50/50）"></div>
           <div class="cd-map-right">${optBoxHtml}${contentHtml}</div>
         </div>`
      : `${visualHtml}${optBoxHtml}${contentHtml}`;

    return `
      <section class="cd-qgroup${useMapSplit ? ' cd-qgroup-map' : ''}" data-cd-group-key="${cdEsc(gIdx)}">
        <div class="cd-qgroup-head">
          <span class="cd-qgroup-range">${rangeTxt} ${wlHtml}</span>
          ${checkBtn}
        </div>
        <div class="cd-qgroup-inst">${cdFormatInlineMd(g.instruction || '')}</div>
        ${bodyAreaHtml}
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

  // ---- Personal Notes & Starters -> CD-IELTS Unified Section Adapter ----
  function cdDetectReadingKindForNote(ra, sq, note) {
    const item = sq || ra || {};
    const ansUpper = String(item.answer || '').trim().toUpperCase();
    const ctx = `${(ra && ra.questionType) || ''} ${(note && note.source) || ''} ${item.question || (note && note.prompt) || ''}`;
    const hasOpts = Array.isArray(item.options) && item.options.length > 0;
    if (['YES', 'NO'].includes(ansUpper) || /y\s*\/\s*n\s*\/\s*ng|yes\s*\/\s*no/i.test(ctx)) return 'ynng';
    if (['TRUE', 'FALSE', 'NOT GIVEN'].includes(ansUpper) || /t\s*\/\s*f\s*\/\s*ng|true\s*\/\s*false|判断/i.test(ctx)) return 'tfng';
    if (hasOpts) {
      if (/heading|标题|配对|匹配|match/i.test(ctx)) return 'match';
      return 'mcq';
    }
    if (/填空|summary|gap|completion|简答|short|one word|two words|three words|___/i.test(ctx) || (item.answer && String(item.answer).trim())) {
      return 'gap';
    }
    return 'translation';
  }

  function cdIsDrillSq(sq) {
    if (typeof isDrillSubQuestionSafe === 'function') return isDrillSubQuestionSafe(sq);
    if (!sq || typeof sq !== 'object') return true;
    if (String(sq.kind || '').toLowerCase() === 'drill') return true;
    if (/drill/i.test(String(sq.id || ''))) return true;
    if (/长难句|补讲|精读|背景句/i.test(String(sq.label || ''))) return true;
    const hasAns = typeof sq.answer === 'string' && sq.answer.trim().length > 0;
    const hasOpts = Array.isArray(sq.options) && sq.options.length > 0;
    return !hasAns && !hasOpts;
  }

  function cdParseNoteWordLimit(text) {
    if (typeof parseWordLimit === 'function') return parseWordLimit(text);
    const s = String(text || '').toUpperCase();
    if (!s) return null;
    const allowNum = /AND\/OR\s+A\s+NUMBER|A\s+NUMBER/.test(s);
    if (/NO\s+MORE\s+THAN\s+(THREE|3)\s+WORDS/.test(s)) return { maxWords: 3, allowNumber: allowNum, label: allowNum ? 'NO MORE THAN THREE WORDS AND/OR A NUMBER' : 'NO MORE THAN THREE WORDS' };
    if (/NO\s+MORE\s+THAN\s+(TWO|2)\s+WORDS/.test(s)) return { maxWords: 2, allowNumber: allowNum, label: allowNum ? 'NO MORE THAN TWO WORDS AND/OR A NUMBER' : 'NO MORE THAN TWO WORDS' };
    if (/ONE\s+WORD\s+AND\/OR\s+A\s+NUMBER/.test(s)) return { maxWords: 1, allowNumber: true, label: 'ONE WORD AND/OR A NUMBER' };
    if (/ONE\s+WORD(\s+ONLY)?|NO\s+MORE\s+THAN\s+(ONE|1)\s+WORD/.test(s)) return { maxWords: 1, allowNumber: allowNum, label: allowNum ? 'ONE WORD AND/OR A NUMBER' : 'ONE WORD ONLY' };
    return null;
  }

  function cdInterpolateListenSentence(sentence, blanks) {
    if (typeof interpolateListeningSentence === 'function') return interpolateListeningSentence(sentence, blanks);
    let idx = 0;
    const arr = Array.isArray(blanks) ? blanks : [];
    return String(sentence || '').replace(/___/g, () => {
      const rep = arr[idx] !== undefined ? String(arr[idx]).trim() : '';
      idx++;
      return rep || ' ';
    }).replace(/\s+/g, ' ').trim();
  }

  function cdSynthesizeNotePassage(ra) {
    if (typeof synthesizeRawPassage === 'function') return synthesizeRawPassage(ra);
    if (!ra || typeof ra !== 'object') return '';
    if (typeof ra.rawPassage === 'string' && ra.rawPassage.trim()) return ra.rawPassage.trim();
    if (Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length) {
      return ra.paragraphSentences.map(ps => String(ps.text || '').trim()).filter(Boolean).join(' ');
    }
    if (Array.isArray(ra.passageSegments) && ra.passageSegments.length) {
      return ra.passageSegments.map(seg => String(seg.text || '')).join('').replace(/\s+/g, ' ').trim();
    }
    return '';
  }

  function cdStripSpoiler(title) {
    if (typeof stripReadingTitleSpoiler === 'function') return stripReadingTitleSpoiler(title);
    return String(title || '').trim();
  }

  function cdDetectSpPart(card) {
    if (typeof detectSpeakingPart === 'function') return detectSpeakingPart(card);
    const meta = `${(card && card.part) || ''} ${(card && card.id) || ''} ${(card && card.title) || ''}`;
    if (/\bpart\s*1\b|\bp1[a-z]?\b/i.test(meta)) return 'P1';
    if (/\bpart\s*3\b|\bp3[a-z]?\b/i.test(meta)) return 'P3';
    if (/\bpart\s*2\b|\bp2[a-z]?\b|cue\s*card/i.test(meta)) return 'P2';
    return (card && card.cueCardTitle) ? 'P2' : 'P1';
  }

  function cdParseSpQuestions(card) {
    if (typeof parseSpeakingQuestions === 'function') return parseSpeakingQuestions(card);
    if (!card) return [];
    if (Array.isArray(card.questions) && card.questions.length) return card.questions.map(q => String(q || '').trim()).filter(Boolean);
    const raw = String(card.cueCardTitle || card.prompt || card.title || '').trim();
    return raw ? [raw] : [];
  }

  function cdNormalizeSpCard(n) {
    if (typeof normalizeSpeakingNoteCard === 'function' && n && !n.isStarter && n.speakingCard) return normalizeSpeakingNoteCard(n);
    const sc = (n && n.speakingCard) || {};
    return {
      id: (n && n.id) || 'S-NOTE',
      module: 'speaking',
      part: (n && n.part) || sc.part || (n && n.source) || 'Speaking 话题卡',
      timeLimitSec: Number(sc.timeLimitSec || (n && n.timeLimitSec)) || 0,
      title: (n && n.title) || '',
      cueCardTitle: (n && n.cueCardTitle) || sc.cueCardTitle || '',
      prompt: (n && n.prompt) || '',
      questions: Array.isArray(n && n.questions) ? n.questions : (Array.isArray(sc.questions) ? sc.questions : null),
      cuePoints: (n && n.cuePoints) || sc.cuePoints || [],
      versions: (n && n.versions) || sc.versions || (n && n.writingVersions) || [],
      idioms: (n && n.idioms) || sc.idioms || [],
      pronunciationTips: (n && n.pronunciationTips) || sc.pronunciationTips || [],
      isStarter: Boolean(n && n.isStarter)
    };
  }

  function noteToCdSectionAdapter(mod, notesOrSingle, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const notes = (Array.isArray(notesOrSingle) ? notesOrSingle : (notesOrSingle ? [notesOrSingle] : [])).filter(Boolean);
    const scope = o.scope || (notes.length === 1 ? 'single' : 'bundle');
    const yearNow = new Date().getFullYear();
    const first = notes[0] || {};
    const noteIds = notes.map(n => n.id).filter(Boolean);
    const baseTitle = notes.length === 1
      ? `${first.id || '笔记'} · ${mod === 'reading' ? cdStripSpoiler(first.title || '个人阅读精析') : (first.title || '个人笔记抽测')}`
      : `个人笔记抽测 · ${CD_MOD_LABELS[mod] || mod} (${notes.length} 篇)`;

    const testObj = {
      id: notes.length === 1 ? `NOTE-${first.id || mod.toUpperCase()}` : `NOTE-BUNDLE-${mod.toUpperCase()}`,
      bookId: 'personal-notes',
      year: yearNow,
      testNum: 1,
      title: baseTitle,
      isNoteExam: true,
      noteScope: scope,
      noteIds,
      noteMeta: {
        module: mod,
        scope,
        notes,
        qMetaByNum: {},
        notesByPart: {},
        listeningMeta: {},
        speakingCardsByPart: {},
        replayEntry: o.replayEntry || null
      }
    };

    if (mod === 'reading') {
      const passages = [];
      const answers = {};
      let qCursor = 1;
      notes.forEach((note, pIdx) => {
        const ra = note.readingAnatomy || {};
        const rawPassage = cdSynthesizeNotePassage(ra) || String(note.prompt || '');
        const paras = rawPassage
          .split(/\n{2,}/)
          .map(t => t.trim())
          .filter(Boolean)
          .map((text, pi) => ({ label: rawPassage.includes('\n\n') ? String.fromCharCode(65 + pi) : '', text }));
        if (!paras.length) paras.push({ label: '', text: rawPassage || '(无原文)' });

        const rawUnits = [];
        if (Array.isArray(ra.subQuestions) && ra.subQuestions.length) {
          ra.subQuestions.filter(sq => !cdIsDrillSq(sq)).forEach((sq, sIdx) => {
            const kind = cdDetectReadingKindForNote(ra, sq, note);
            const lim = cdParseNoteWordLimit(`${sq.wordLimit || ''} ${ra.wordLimit || ''} ${ra.questionType || ''} ${sq.question || ''} ${note.prompt || ''}`);
            rawUnits.push({
              legacyKey: `${note.id}::${sq.id}`,
              sqId: sq.id,
              kind,
              label: typeof sanitizeQuestionLabel === 'function' ? sanitizeQuestionLabel(sq.label, sIdx, sq.answer) : (sq.label || `Question ${sIdx + 1}`),
              prompt: sq.question || note.prompt || '',
              options: Array.isArray(sq.options) ? sq.options : [],
              answer: String(sq.answer || '').trim(),
              wordLimit: lim
            });
          });
        } else {
          const kind = cdDetectReadingKindForNote(ra, null, note);
          const lim = cdParseNoteWordLimit(`${ra.wordLimit || ''} ${ra.questionType || ''} ${note.prompt || ''}`);
          rawUnits.push({
            legacyKey: `${note.id}::main`,
            sqId: null,
            kind,
            label: 'Question 1',
            prompt: note.prompt || note.title || '',
            options: Array.isArray(ra.options) ? ra.options : [],
            answer: String(ra.answer || '').trim(),
            wordLimit: lim
          });
        }

        const groups = [];
        rawUnits.forEach(u => {
          const qNum = qCursor++;
          testObj.noteMeta.qMetaByNum[qNum] = {
            noteId: note.id,
            sqId: u.sqId,
            legacyKey: u.legacyKey,
            kind: u.kind,
            answer: u.answer,
            wordLimit: u.wordLimit,
            partIdx: pIdx
          };
          if (u.kind !== 'translation' && u.answer) {
            answers[String(qNum)] = [u.answer];
          } else if (u.kind === 'translation') {
            answers[String(qNum)] = [u.answer || '(自测长难句翻译)'];
          }

          if (u.kind === 'tfng' || u.kind === 'ynng') {
            const lastG = groups[groups.length - 1];
            if (lastG && lastG.type === u.kind) {
              lastG.range[1] = qNum;
              lastG.items.push({ q: qNum, prompt: u.prompt });
            } else {
              groups.push({
                range: [qNum, qNum],
                type: u.kind,
                instruction: u.kind === 'ynng' ? 'Choose YES, NO or NOT GIVEN.' : 'Choose TRUE, FALSE or NOT GIVEN.',
                items: [{ q: qNum, prompt: u.prompt }]
              });
            }
          } else if (u.kind === 'mcq') {
            groups.push({
              range: [qNum, qNum],
              type: 'mcq',
              instruction: 'Choose the correct letter.',
              items: [{ q: qNum, prompt: u.prompt, options: u.options.map(opt => ({ key: opt.key, text: opt.text })) }]
            });
          } else if (u.kind === 'match') {
            groups.push({
              range: [qNum, qNum],
              type: 'match',
              instruction: 'Match the statement with the correct option.',
              optionsBox: u.options.map(opt => ({ key: opt.key, text: opt.text })),
              items: [{ q: qNum, prompt: u.prompt }]
            });
          } else {
            const wlStr = u.wordLimit ? u.wordLimit.label : '';
            const maxW = u.wordLimit ? u.wordLimit.maxWords : 0;
            const bodyLine = u.prompt.includes('___')
              ? u.prompt.replace('___', `{{${qNum}}}`)
              : `${u.prompt}\n\n- 答案：{{${qNum}}}`;
            groups.push({
              range: [qNum, qNum],
              type: 'gap',
              wordLimit: wlStr,
              maxWords: maxW,
              instruction: u.kind === 'translation'
                ? '长难句顺句翻译/主干自测（交卷后自动展开考官彩色句法解剖）'
                : (wlStr ? `Complete the answer below. Write ${wlStr}.` : 'Complete the answer below.'),
              body: bodyLine
            });
          }
        });

        testObj.noteMeta.notesByPart[pIdx] = note;
        passages.push({
          passageNum: pIdx + 1,
          noteId: note.id,
          title: cdStripSpoiler(ra.paragraphTitle || note.title || `Passage ${pIdx + 1}`),
          subtitle: ra.questionType ? `${note.id} · ${ra.questionType}` : (note.source || note.id),
          paragraphs: paras,
          groups
        });
      });

      const firstSec = Number(first.timeLimitSec) || 0;
      const totalTimeSec = (notes.length === 1 && firstSec > 0)
        ? firstSec
        : Math.min(60, Math.max(10, notes.length * 15)) * 60;
      testObj.reading = { totalTimeSec, passages, answers };
    } else if (mod === 'listening') {
      const parts = [];
      const answers = {};
      let qCursor = 1;
      notes.forEach((note, pIdx) => {
        const lc = note.listeningCard || {};
        const lim = cdParseNoteWordLimit(`${lc.wordLimit || ''} ${lc.audioHint || ''} ${note.prompt || ''}`) || {
          maxWords: 1, allowNumber: true, label: 'ONE WORD AND/OR A NUMBER'
        };
        const groups = [];
        const dictItems = Array.isArray(lc.dictationItems) ? lc.dictationItems : [];
        const sentenceLines = [];
        const sentenceAudioItems = [];
        const startGapQ = qCursor;
        dictItems.forEach((item, dIdx) => {
          let bIdx = 0;
          const blanks = Array.isArray(item.blanks) ? item.blanks : [];
          const rendered = String(item.sentence || '').replace(/___/g, () => {
            const ans = blanks[bIdx] != null ? String(blanks[bIdx]).trim() : '';
            const qNum = qCursor++;
            answers[String(qNum)] = [ans];
            testObj.noteMeta.qMetaByNum[qNum] = {
              noteId: note.id,
              legacyKey: `${note.id}::d${dIdx}::b${bIdx}`,
              kind: 'blank',
              answer: ans,
              phoneticTip: item.phoneticTip || '',
              trap: item.trap || '',
              partIdx: pIdx
            };
            bIdx++;
            return `{{${qNum}}}`;
          });
          sentenceLines.push(`- ${rendered}`);
          sentenceAudioItems.push({
            fullSpoken: cdInterpolateListenSentence(item.sentence, blanks),
            phoneticTip: item.phoneticTip || '',
            trap: item.trap || '',
            blanks
          });
        });
        if (sentenceLines.length) {
          groups.push({
            range: [startGapQ, qCursor - 1],
            type: 'gap',
            wordLimit: lim.label,
            maxWords: lim.maxWords,
            instruction: lc.audioHint || `Complete the notes below. Write ${lim.label}.`,
            body: sentenceLines.join('\n'),
            sentenceAudioItems
          });
        }

        const mcqItems = Array.isArray(lc.mcqItems) ? lc.mcqItems : [];
        if (mcqItems.length) {
          const mcqStart = qCursor;
          const itemsOut = mcqItems.map((mq, mIdx) => {
            const qNum = qCursor++;
            const corrOpt = (mq.options || []).find(opt => opt.correct);
            const ans = String(mq.answer || (corrOpt ? corrOpt.key : '')).trim();
            answers[String(qNum)] = [ans];
            testObj.noteMeta.qMetaByNum[qNum] = {
              noteId: note.id,
              legacyKey: `${note.id}::m${mIdx}`,
              kind: 'mcq',
              answer: ans,
              tip: mq.tip || '',
              partIdx: pIdx
            };
            return { q: qNum, prompt: mq.question || '', options: (mq.options || []).map(opt => ({ key: opt.key, text: opt.text })) };
          });
          groups.push({
            range: [mcqStart, qCursor - 1],
            type: 'mcq',
            instruction: 'Choose the correct letter, A, B or C.',
            items: itemsOut
          });
        }

        const transcript = sentenceAudioItems.map(x => x.fullSpoken).filter(Boolean).join(' ');
        testObj.noteMeta.notesByPart[pIdx] = note;
        testObj.noteMeta.listeningMeta[pIdx + 1] = { note, sentenceAudioItems };
        parts.push({
          partNum: pIdx + 1,
          noteId: note.id,
          title: note.title || lc.section || `Part ${pIdx + 1}`,
          audioRel: lc.audioRel || '',
          transcript,
          groups
        });
      });

      const firstSec = Number(first.timeLimitSec) || 0;
      const totalTimeSec = (notes.length === 1 && firstSec > 0)
        ? firstSec
        : Math.min(30, Math.max(10, notes.length * 10)) * 60;
      testObj.listening = { totalTimeSec, reviewTimeSec: 120, parts, answers };
    } else if (mod === 'writing') {
      const customPrompt = typeof o.customWritingPrompt === 'string' ? o.customWritingPrompt : '';
      const customTarget = Number(o.customWritingTarget) || 250;
      const getTaskSec = t => {
        const exp = Number(t && t.timeLimitSec) || 0;
        if (exp > 0) return exp;
        if (Number(t && t.defaultMinutes) > 0) return Number(t.defaultMinutes) * 60;
        const tt = String((t && (t.taskType || t.source)) || '').toLowerCase();
        if (/task\s*1\b/.test(tt)) return 20 * 60;
        if (/task\s*2\b/.test(tt) || (t && (t.isCustom || t.id === 'W-CUSTOM-PROMPT'))) return 40 * 60;
        return 10 * 60;
      };
      const noteTasks = notes.map((t, idx) => {
        const isCustom = Boolean(t.isCustom || t.id === 'W-CUSTOM-PROMPT');
        const tt = String(t.taskType || t.source || (idx === 0 ? 'Task 1' : 'Task 2'));
        const minWords = isCustom
          ? customTarget
          : (Number(t.minWords || t.wordTarget) || (/task\s*1\b/i.test(tt) ? 150 : 250));
        const timeLimitSec = getTaskSec(t);
        return {
          key: `task${idx + 1}`,
          noteId: t.id || `W-NOTE-${idx + 1}`,
          title: t.title || tt,
          taskType: tt,
          source: t.source || '个人写作笔记',
          prompt: isCustom ? (customPrompt || t.prompt || '') : (t.prompt || ''),
          minWords,
          recommendedMin: Math.max(1, Math.round(timeLimitSec / 60)),
          timeLimitSec,
          isCustom,
          writingVersions: Array.isArray(t.writingVersions) ? t.writingVersions : [],
          topicTags: Array.isArray(t.tags) ? t.tags : [],
          band7Hints: Array.isArray(t.band7Hints) ? t.band7Hints : []
        };
      });
      const wSection = {
        totalTimeSec: noteTasks[0] ? noteTasks[0].timeLimitSec : 2400,
        task1: noteTasks[0] || { key: 'task1', noteId: 'W-CUSTOM-PROMPT', title: 'Writing Task 1', minWords: 150, recommendedMin: 20, timeLimitSec: 1200, prompt: '', isCustom: true, writingVersions: [], topicTags: [], band7Hints: [] },
        task2: noteTasks[1] || null,
        noteTasks
      };
      testObj.writing = wSection;
    } else if (mod === 'speaking') {
      const cards = notes.map(cdNormalizeSpCard);
      let p1Card = null;
      let p2Card = null;
      let p3Card = null;
      cards.forEach(c => {
        const p = cdDetectSpPart(c);
        if (p === 'P1' && !p1Card) p1Card = c;
        else if (p === 'P2' && !p2Card) p2Card = c;
        else if (p === 'P3' && !p3Card) p3Card = c;
        else if (!p1Card) p1Card = c;
        else if (!p2Card) p2Card = c;
        else if (!p3Card) p3Card = c;
      });
      const firstPartCode = cards[0] ? cdDetectSpPart(cards[0]) : 'P1';
      const initialSpeakingPart = firstPartCode === 'P2' ? 2 : (firstPartCode === 'P3' ? 3 : 1);
      if (p1Card) testObj.noteMeta.speakingCardsByPart[1] = p1Card;
      if (p2Card) testObj.noteMeta.speakingCardsByPart[2] = p2Card;
      if (p3Card) testObj.noteMeta.speakingCardsByPart[3] = p3Card;
      testObj.speaking = {
        totalTimeSec: 840,
        initialSpeakingPart,
        part1: p1Card
          ? { topic: p1Card.title || p1Card.part || 'Part 1 Interview', questions: cdParseSpQuestions(p1Card), noteId: p1Card.id }
          : { topic: 'General Interview', questions: ['Do you work or are you a student?'] },
        part2: p2Card
          ? { cueCardTitle: p2Card.cueCardTitle || p2Card.prompt || p2Card.title, cuePoints: Array.isArray(p2Card.cuePoints) ? p2Card.cuePoints : [], noteId: p2Card.id }
          : { cueCardTitle: 'Describe a memorable learning experience.', cuePoints: ['what it was', 'when it happened', 'why it was memorable'] },
        part3: p3Card
          ? { topic: p3Card.title || p3Card.part || 'Part 3 Discussion', questions: cdParseSpQuestions(p3Card), noteId: p3Card.id }
          : { topic: 'Abstract Discussion', questions: ['How can adults keep learning effectively?'] }
      };
    }

    return testObj;
  }

  function resolveNoteTasksForExam(mod, scope, targetNoteId, dataOverride) {
    const data = dataOverride || (typeof getMergedData === 'function' ? getMergedData() : { notes: [], masteredSet: new Set() });
    const allNotes = Array.isArray(data.notes) ? data.notes : [];
    const masteredSet = data.masteredSet instanceof Set ? data.masteredSet : new Set();
    let tasks = [];
    if (mod === 'reading') {
      const rNotes = allNotes.filter(n => n && n.module === 'reading' && n.readingAnatomy);
      if (targetNoteId) {
        const hit = rNotes.find(n => n.id === targetNoteId);
        if (hit) tasks = [hit];
      }
      if (!tasks.length) {
        const unm = rNotes.filter(n => !masteredSet.has(n.id));
        tasks = unm.length ? unm : rNotes;
      }
    } else if (mod === 'writing') {
      const wStarters = (typeof WRITING_ESSAY_STARTERS !== 'undefined' && Array.isArray(WRITING_ESSAY_STARTERS)) ? WRITING_ESSAY_STARTERS : [];
      const wNotes = allNotes.filter(n => n && n.module === 'writing');
      const customTask = {
        id: 'W-CUSTOM-PROMPT',
        module: 'writing',
        taskType: 'Custom Task',
        wordTarget: (typeof examState !== 'undefined' && examState && examState.customWritingTarget) || 250,
        defaultMinutes: 40,
        title: '自定义作文题（自由粘贴 Task 1 / Task 2 题干）',
        source: '自定义 CD-IELTS 模考',
        prompt: (typeof examState !== 'undefined' && examState && examState.customWritingPrompt) || '',
        isCustom: true
      };
      if (targetNoteId === 'W-CUSTOM-PROMPT') {
        tasks = [customTask];
      } else if (targetNoteId) {
        const hit = wNotes.find(n => n.id === targetNoteId) || wStarters.find(s => s.id === targetNoteId);
        if (hit) tasks = [hit];
      }
      if (!tasks.length) {
        const unm = wNotes.filter(n => !masteredSet.has(n.id));
        tasks = [...wStarters, customTask, ...(unm.length ? unm : wNotes)];
      }
    } else if (mod === 'listening') {
      const lStarters = (typeof LISTENING_EXAM_STARTERS !== 'undefined' && Array.isArray(LISTENING_EXAM_STARTERS)) ? LISTENING_EXAM_STARTERS : [];
      const lNotes = allNotes.filter(n => n && n.module === 'listening' && n.listeningCard);
      if (targetNoteId) {
        const hit = lNotes.find(n => n.id === targetNoteId) || lStarters.find(s => s.id === targetNoteId);
        if (hit) tasks = [hit];
      }
      if (!tasks.length) {
        tasks = lNotes.length ? [...lNotes, ...lStarters] : [...lStarters];
      }
    } else if (mod === 'speaking') {
      const sStarters = (typeof SPEAKING_STARTER_CARDS !== 'undefined' && Array.isArray(SPEAKING_STARTER_CARDS)) ? SPEAKING_STARTER_CARDS : [];
      const sNotes = allNotes.filter(n => n && n.module === 'speaking').map(cdNormalizeSpCard);
      const allPool = [...sNotes, ...sStarters];
      if (scope === 'single' && targetNoteId) {
        const hit = allPool.find(c => c.id === targetNoteId);
        if (hit) tasks = [hit];
      }
      if (!tasks.length) {
        const targetCard = targetNoteId ? allPool.find(c => c.id === targetNoteId) : null;
        const setNum = (targetCard && targetCard.mockSet) ? targetCard.mockSet : 1;
        const setStarters = sStarters.filter(c => c.mockSet === setNum);
        const pickPart = pCode => {
          if (targetCard && cdDetectSpPart(targetCard) === pCode) return targetCard;
          if (!targetCard || !targetCard.mockSet) {
            const uHit = sNotes.find(c => cdDetectSpPart(c) === pCode);
            if (uHit) return uHit;
          }
          return setStarters.find(c => cdDetectSpPart(c) === pCode)
            || sStarters.find(c => cdDetectSpPart(c) === pCode)
            || null;
        };
        tasks = [pickPart('P1'), pickPart('P2'), pickPart('P3')].filter(Boolean);
        if (!tasks.length) tasks = sStarters.slice(0, 3);
      }
    }
    return tasks;
  }

  function resolveNoteTasksByIdsUnfiltered(mod, ids, dataOverride, opts) {
    if (!Array.isArray(ids) || !ids.length) return [];
    const data = dataOverride || (typeof getMergedData === 'function' ? getMergedData() : { notes: [] });
    const allNotes = Array.isArray(data.notes) ? data.notes : [];
    const o = (opts && typeof opts === 'object') ? opts : {};
    const byId = new Map();
    const put = item => {
      if (item && item.id && !byId.has(item.id)) byId.set(item.id, item);
    };
    if (mod === 'reading') {
      allNotes.filter(n => n && n.module === 'reading' && n.readingAnatomy).forEach(put);
      allNotes.filter(n => n && n.module === 'reading').forEach(put);
    } else if (mod === 'writing') {
      const wStarters = (typeof WRITING_ESSAY_STARTERS !== 'undefined' && Array.isArray(WRITING_ESSAY_STARTERS)) ? WRITING_ESSAY_STARTERS : [];
      const customTarget = Number(o.customWritingTarget)
        || (typeof examState !== 'undefined' && examState && Number(examState.customWritingTarget))
        || 250;
      const customPrompt = typeof o.customWritingPrompt === 'string'
        ? o.customWritingPrompt
        : ((typeof examState !== 'undefined' && examState && typeof examState.customWritingPrompt === 'string') ? examState.customWritingPrompt : '');
      const customTask = {
        id: 'W-CUSTOM-PROMPT',
        module: 'writing',
        taskType: 'Custom Task',
        wordTarget: customTarget,
        defaultMinutes: 40,
        title: '自定义作文题（自由粘贴 Task 1 / Task 2 题干）',
        source: '自定义 CD-IELTS 模考',
        prompt: customPrompt,
        isCustom: true
      };
      allNotes.filter(n => n && n.module === 'writing').forEach(put);
      wStarters.forEach(put);
      put(customTask);
    } else if (mod === 'listening') {
      const lStarters = (typeof LISTENING_EXAM_STARTERS !== 'undefined' && Array.isArray(LISTENING_EXAM_STARTERS)) ? LISTENING_EXAM_STARTERS : [];
      allNotes.filter(n => n && n.module === 'listening' && n.listeningCard).forEach(put);
      allNotes.filter(n => n && n.module === 'listening').forEach(put);
      lStarters.forEach(put);
    } else if (mod === 'speaking') {
      const sStarters = (typeof SPEAKING_STARTER_CARDS !== 'undefined' && Array.isArray(SPEAKING_STARTER_CARDS)) ? SPEAKING_STARTER_CARDS : [];
      allNotes.filter(n => n && n.module === 'speaking').map(cdNormalizeSpCard).forEach(put);
      sStarters.forEach(put);
    }
    return ids.map(id => byId.get(id)).filter(Boolean);
  }

  function openNoteExamSession(mod, scope, targetNoteId, replayEntry) {
    if (!CD_MOD_LABELS[mod]) return false;
    if (typeof cleanupSpeakingResources === 'function') cleanupSpeakingResources();
    if (typeof stopDrillTimer === 'function') stopDrillTimer();
    const data = typeof getMergedData === 'function' ? getMergedData() : { notes: [], masteredSet: new Set() };
    const tasks = resolveNoteTasksForExam(mod, scope, targetNoteId, data);
    if (!tasks.length) {
      cdToast(`当前暂无${CD_MOD_LABELS[mod]}笔记可抽测，请先添加或导入笔记`);
      return false;
    }
    const adapted = noteToCdSectionAdapter(mod, tasks, {
      scope: scope || (tasks.length === 1 ? 'single' : 'bundle'),
      replayEntry: replayEntry || null,
      customWritingPrompt: (typeof examState !== 'undefined' && examState && examState.customWritingPrompt) || '',
      customWritingTarget: (typeof examState !== 'undefined' && examState && examState.customWritingTarget) || 250
    });

    const restoreOpts = {};
    if (mod === 'writing' && !replayEntry && typeof getActiveDraft === 'function') {
      const drafts = { task1: '', task2: '' };
      (adapted.writing.noteTasks || []).forEach((t, ti) => {
        const saved = getActiveDraft(t.noteId);
        if (saved) drafts[`task${ti + 1}`] = saved;
      });
      restoreOpts.writingDrafts = drafts;
    }
    if (mod === 'speaking' && adapted.speaking && adapted.speaking.initialSpeakingPart) {
      restoreOpts.speakingPart = adapted.speaking.initialSpeakingPart;
    }
    if (replayEntry && replayEntry.userAnswers && (mod === 'reading' || mod === 'listening')) {
      const mappedAns = {};
      const qMeta = (adapted.noteMeta && adapted.noteMeta.qMetaByNum) || {};
      Object.keys(qMeta).forEach(qNum => {
        const meta = qMeta[qNum];
        if (meta && meta.legacyKey && replayEntry.userAnswers[meta.legacyKey] !== undefined) {
          mappedAns[String(qNum)] = replayEntry.userAnswers[meta.legacyKey];
        } else if (replayEntry.userAnswers[String(qNum)] !== undefined) {
          mappedAns[String(qNum)] = replayEntry.userAnswers[String(qNum)];
        }
      });
      restoreOpts.answers = mappedAns;
      restoreOpts.submitted = true;
      restoreOpts.report = { durationSec: Number(replayEntry.durationSec) || 0 };
    }

    const mode = replayEntry ? 'practice' : 'exam';
    openCdExamSession(adapted, mod, mode, null, Object.keys(restoreOpts).length ? { ...restoreOpts, _skipReloadPause: true } : null);
    return true;
  }

  // ---- Exam Hall Lobby Renderer ----
  function canPaintMockLobby(containerEl) {
    if (!containerEl) return false;
    if (typeof currentModule !== 'undefined' && currentModule !== 'mock') return false;
    if (typeof document !== 'undefined') {
      const liveArea = document.getElementById('content-area');
      if (liveArea && containerEl.id === 'content-area' && containerEl !== liveArea) return false;
      if (containerEl.isConnected === false) return false;
    }
    return true;
  }

  function renderCdIeltsExamHall(containerEl, opts) {
    if (!containerEl) return;
    cdState.lobbyContainer = containerEl;
    if (opts && opts.mode && (opts.mode === 'exam' || opts.mode === 'practice')) {
      cdState.lobbyMode = opts.mode;
    }
    if (opts && (opts.tab === 'papers' || opts.tab === 'notes')) {
      cdState.lobbyTab = opts.tab;
    }
    if (opts && opts.bookId) cdState.lobbyBookFilter = opts.bookId;

    containerEl.innerHTML = `<div class="cd-lobby"><div class="cd-lobby-hero"><div><h2>🖥️ 正在加载 CD-IELTS 真题索引...</h2><div class="cd-lobby-sub">零跨域懒加载本地 papers/index.js</div></div></div></div>`;

    ensurePaperIndex().then(indexList => {
      if (!canPaintMockLobby(containerEl)) return;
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

  function listAllNoteExamCatalogTasks(mod, data) {
    const allNotes = Array.isArray(data && data.notes) ? data.notes : [];
    const seen = new Set();
    const out = [];
    const pushItem = it => {
      if (!it || !it.id || seen.has(it.id)) return;
      seen.add(it.id);
      out.push(it);
    };
    if (mod === 'reading') {
      allNotes.filter(n => n && n.module === 'reading' && n.readingAnatomy).forEach(pushItem);
    } else if (mod === 'writing') {
      allNotes.filter(n => n && n.module === 'writing').forEach(pushItem);
      const wStarters = (typeof WRITING_ESSAY_STARTERS !== 'undefined' && Array.isArray(WRITING_ESSAY_STARTERS)) ? WRITING_ESSAY_STARTERS : [];
      wStarters.forEach(pushItem);
    } else if (mod === 'listening') {
      allNotes.filter(n => n && n.module === 'listening' && n.listeningCard).forEach(pushItem);
      const lStarters = (typeof LISTENING_EXAM_STARTERS !== 'undefined' && Array.isArray(LISTENING_EXAM_STARTERS)) ? LISTENING_EXAM_STARTERS : [];
      lStarters.forEach(pushItem);
    } else if (mod === 'speaking') {
      allNotes.filter(n => n && n.module === 'speaking').map(cdNormalizeSpCard).forEach(pushItem);
      const sStarters = (typeof SPEAKING_STARTER_CARDS !== 'undefined' && Array.isArray(SPEAKING_STARTER_CARDS)) ? SPEAKING_STARTER_CARDS : [];
      sStarters.forEach(pushItem);
    }
    return out;
  }

  function renderPersonalNotesExamSectionsHtml() {
    const data = typeof getMergedData === 'function' ? getMergedData() : { notes: [], noteMemory: {} };
    const mem = data.noteMemory || {};
    const qRaw = String(cdState.lobbyNoteQuery || '').trim();
    const qLow = qRaw.toLowerCase();
    const expandedMap = cdState.lobbyNoteExpanded || {};
    let totalMatched = 0;

    const sections = CD_SUITE_ORDER.map(mod => {
      const icon = mod === 'listening' ? '🎧' : (mod === 'reading' ? '📖' : (mod === 'writing' ? '✍️' : '🗣️'));
      const allTasks = listAllNoteExamCatalogTasks(mod, data);
      const filtered = qLow
        ? allTasks.filter(t => {
            const hay = [t.id, t.title, t.taskType, t.source, t.prompt, (t.speakingCard && t.speakingCard.part) || '']
              .filter(Boolean).join(' ').toLowerCase();
            return hay.includes(qLow);
          })
        : allTasks;
      totalMatched += filtered.length;
      const isExpanded = Boolean(qLow || expandedMap[mod]);
      const visible = isExpanded ? filtered.slice(0, 200) : filtered.slice(0, 18);
      const hiddenCount = Math.max(0, filtered.length - visible.length);
      const cardsHtml = visible.map(t => {
        const displayTitle = mod === 'reading' ? cdStripSpoiler(t.title || t.id) : (t.title || t.id);
        const nm = mem[t.id] || {};
        const lastBadge = nm.lastAttempt
          ? `<span class="cd-score-pill has-val">${nm.lastAttempt.accuracy != null ? `${nm.lastAttempt.accuracy}%` : (nm.lastAttempt.wordCount ? `${nm.lastAttempt.wordCount}w` : (nm.bestScore ? `${nm.bestScore}` : '已测'))}</span>`
          : `<span class="cd-score-pill">待抽测</span>`;
        return `
          <div class="cd-note-exam-card">
            <div class="cd-note-exam-title">${cdEsc(displayTitle)}</div>
            <div class="cd-note-exam-meta"><span>${cdEsc(t.id)}</span>${lastBadge}</div>
            <div style="margin-top:auto;display:flex;gap:6px;">
              <button type="button" class="btn btn-sm" data-cd-note-launch="${cdEsc(mod)}|single|${cdEsc(t.id)}">开始单篇抽测</button>
            </div>
          </div>`;
      }).join('');
      const expandBtnHtml = (!qLow && filtered.length > 18)
        ? `<div class="cd-notes-expand-row"><button type="button" class="btn btn-sm" data-cd-notes-expand="${cdEsc(mod)}">${isExpanded ? `▲ 收起为前 18 项` : `▼ 展开全部 ${filtered.length} 项（还有 ${hiddenCount} 项）`}</button></div>`
        : '';
      return `
        <section class="cd-notes-mod-section">
          <div class="cd-notes-mod-head">
            <div>
              <strong>${icon} ${CD_MOD_LABELS[mod]}个人笔记抽测（${qLow ? `匹配 ${filtered.length} / ${allTasks.length}` : `共 ${allTasks.length}`} 项）</strong>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${mod === 'writing' ? `<button type="button" class="btn btn-sm" data-cd-note-launch="writing|single|W-CUSTOM-PROMPT">✏️ 自定义作文题</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" data-cd-note-launch="${cdEsc(mod)}|bundle|">▶ 整套连测 (${Math.min(allTasks.length, 18)})</button>
            </div>
          </div>
          <div class="cd-note-exam-grid">${cardsHtml || `<div class="cd-lobby-sub">${qLow ? '当前关键词下无匹配笔记。' : '暂无可抽测笔记，可先在对应科目中添加或导入笔记。'}</div>`}</div>
          ${expandBtnHtml}
        </section>`;
    }).join('');
    return { sections, totalMatched };
  }

  function renderPersonalNotesExamTabHtml() {
    const qRaw = String(cdState.lobbyNoteQuery || '');
    const { sections, totalMatched } = renderPersonalNotesExamSectionsHtml();
    return `
      <div class="cd-notes-search-bar">
        <input type="search" id="cd-notes-exam-search" class="cd-notes-search-inp" value="${cdEsc(qRaw)}" placeholder="🔍 搜索个人笔记标题 / ID / 题型（覆盖全部 4 科笔记，不再截断）..." aria-label="搜索个人笔记抽测">
        <span class="cd-notes-search-meta" id="cd-notes-search-meta">${qRaw.trim() ? `共匹配 ${totalMatched} 项` : `共 ${totalMatched} 项可抽测`}</span>
        ${qRaw.trim() ? `<button type="button" class="btn btn-sm" id="cd-notes-search-clear">清空</button>` : ''}
      </div>
      <div id="cd-notes-exam-sections" style="display:flex;flex-direction:column;gap:14px;">${sections}</div>`;
  }

  function buildHistoryFallbackTestObj(rec) {
    const mod = rec.module || 'listening';
    const title = rec.testTitle || rec.testId || '历史真机模考';
    const stub = {
      id: rec.testId || rec.id || 'HISTORY-MOCK',
      bookId: rec.bookId || 'builtin',
      year: rec.year || 2026,
      testNum: 1,
      title
    };
    if (mod === 'writing') {
      stub.writing = {
        totalTimeSec: 3600,
        task1: { title: 'Task 1', minWords: 150, recommendedMin: 20, prompt: '' },
        task2: { title: 'Task 2', minWords: 250, recommendedMin: 40, prompt: '' }
      };
    } else if (mod === 'speaking') {
      stub.speaking = { totalTimeSec: 840, part1: { topic: 'Part 1', questions: [] }, part2: { cueCardTitle: '', cuePoints: [] }, part3: { topic: 'Part 3', questions: [] } };
    } else {
      stub[mod] = { totalTimeSec: mod === 'listening' ? 1800 : 3600, parts: [], passages: [], answers: {} };
    }
    return stub;
  }

  function openSavedHistoryReport(rec, indexListOpt) {
    if (!rec || typeof rec !== 'object' || !CD_MOD_LABELS[rec.module]) return Promise.resolve(false);
    const launchWithTestObj = testObj => {
      const targetTest = testObj || buildHistoryFallbackTestObj(rec);
      const hasSavedAnswers = Boolean(rec.answers && typeof rec.answers === 'object' && Object.keys(rec.answers).length);
      const rawScoreNum = (rec.rawScore != null && !isNaN(Number(rec.rawScore))) ? Number(rec.rawScore) : null;
      const totalQNum = (rec.totalQuestions != null && !isNaN(Number(rec.totalQuestions)) && Number(rec.totalQuestions) > 0) ? Number(rec.totalQuestions) : null;
      const isFullScoreRec = Boolean(rawScoreNum !== null && totalQNum !== null && rawScoreNum >= totalQNum);
      const subScoresFromRec = (rec.subScores && typeof rec.subScores === 'object')
        ? { ...rec.subScores }
        : (rec.aiFeedback && rec.aiFeedback.criteria ? { ...rec.aiFeedback.criteria } : null);
      const restoreOpts = {
        submitted: true,
        attemptId: rec.id || '',
        autoSaved: true,
        syncedToPlan: Boolean(rec.syncedToPlan),
        srsAdded: Boolean(rec.srsAdded),
        noteSavedId: rec.noteSavedId || '',
        aiFeedback: rec.aiFeedback || null,
        answers: hasSavedAnswers ? { ...rec.answers } : {},
        writingDrafts: (rec.writingDrafts && typeof rec.writingDrafts === 'object') ? { task1: '', task2: '', ...rec.writingDrafts } : { task1: '', task2: '' },
        speakingTranscripts: (rec.speakingTranscripts && typeof rec.speakingTranscripts === 'object') ? { ...rec.speakingTranscripts } : {},
        speakingPrepNote: String(rec.speakingPrepNote || ''),
        report: {
          durationSec: Number(rec.durationSec) || 0,
          band: typeof rec.band === 'number' ? rec.band : null,
          rawScore: rawScoreNum,
          totalQuestions: totalQNum,
          missedWords: Array.isArray(rec.missedWords) ? rec.missedWords.slice() : [],
          subScores: subScoresFromRec,
          _legacyMissedItems: !hasSavedAnswers
            ? (Array.isArray(rec.missedItems) ? rec.missedItems.slice() : (isFullScoreRec ? [] : null))
            : null,
          _missingSavedAnswers: !hasSavedAnswers
        },
        _fromHistory: true,
        _historyDate: rec.date || '',
        _skipReloadPause: true
      };
      openCdExamSession(targetTest, rec.module, rec.mode || 'exam', null, restoreOpts);
      return true;
    };

    const resolveBook = list => {
      if (!Array.isArray(list) || !list.length) return launchWithTestObj(null);
      let book = list.find(b => b && b.bookId === rec.bookId);
      if (!book && rec.testId) {
        book = list.find(b => b && Array.isArray(b.tests) && b.tests.some(t => t.id === rec.testId));
      }
      if (!book) return launchWithTestObj(null);
      return loadBookPack(book)
        .then(pack => {
          const hit = (pack && Array.isArray(pack.tests)) ? pack.tests.find(t => t.id === rec.testId) : null;
          return launchWithTestObj(hit || null);
        })
        .catch(() => launchWithTestObj(null));
    };

    if (Array.isArray(indexListOpt) && indexListOpt.length) {
      return Promise.resolve(resolveBook(indexListOpt));
    }
    return ensurePaperIndex().then(resolveBook).catch(() => launchWithTestObj(null));
  }

  function paintLobby(containerEl, indexList) {
    if (!canPaintMockLobby(containerEl)) return;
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
           <div class="cd-history-head">
             <strong style="font-size:13.5px;">📈 最近真机模考记录（共 ${history.length} 条）</strong>
             <span class="cd-history-hint">点击任意记录重开报告 · 导入 AI 批改 / 回看错题 / 加入 SRS</span>
           </div>
           <div class="cd-history-list">
             ${history.slice(0, 12).map((h, hIdx) => `
               <button type="button" class="cd-history-row cd-history-btn" data-cd-open-history="${cdEsc(h.id || '')}" data-cd-history-idx="${hIdx}" title="点击重新打开本场完整报告">
                 <span class="cd-history-left"><strong>${cdEsc(h.testId || '')}</strong> · ${CD_MOD_LABELS[h.module] || h.module} · <span style="opacity:.75">${h.mode === 'exam' ? '全真考场' : '精练复盘'}</span>${h.aiFeedback ? ' <span class="cd-score-pill has-val">🤖 AI</span>' : ''}${h.syncedToPlan ? ' <span class="cd-score-pill">✓ 已同步</span>' : ''}</span>
                 <span class="cd-history-right">${h.rawScore != null ? `${h.rawScore}/${h.totalQuestions || 40} · ` : ''}<strong>Band ${typeof h.band === 'number' ? h.band.toFixed(1) : '--'}</strong> · <span style="opacity:.7">${cdEsc(h.date || '')}</span> <span class="cd-history-open-lbl">查看报告 →</span></span>
               </button>`).join('')}
           </div>
         </div>`
      : '';

    const isNotesTab = cdState.lobbyTab === 'notes';

    containerEl.innerHTML = `
      <div class="cd-lobby">
        <div class="cd-lobby-hero">
          <div>
            <h2>🖥️ CD-IELTS 1:1 全真机考考场 <span class="cd-badge cd-badge-done">Inspera 仿真</span></h2>
            <div class="cd-lobby-sub">统一单考场引擎 · 剑雅真卷与个人笔记抽测共用三对比度、高亮批注、拖拽分栏与防漂移计时器</div>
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

        <div class="cd-lobby-tabs" role="tablist" aria-label="考场卷库切换">
          <button type="button" role="tab" class="cd-lobby-tab-btn ${!isNotesTab ? 'active' : ''}" data-cd-lobby-tab="papers" aria-selected="${!isNotesTab ? 'true' : 'false'}">📚 剑雅真卷 (C17–C21)</button>
          <button type="button" role="tab" class="cd-lobby-tab-btn ${isNotesTab ? 'active' : ''}" data-cd-lobby-tab="notes" aria-selected="${isNotesTab ? 'true' : 'false'}">📝 个人笔记抽测</button>
        </div>

        <div class="cd-stage-strip">
          <strong>当前四科阶段自适应：</strong> ${stageChips}
          <span style="margin-left:auto;font-size:12px;">${cdState.lobbyMode === 'exam' ? '全真模式：听力严格一遍过 + 2:00 检查 · 全科禁用 Ctrl+F · 全阶段隐藏脚手架' : '精练模式：支持暂停快进 · 单组即时核对（保留高亮） · 查看听力原文与分阶脚手架'}</span>
        </div>

        ${isNotesTab
          ? renderPersonalNotesExamTabHtml()
          : `<div class="cd-filter-bar"><div class="cd-year-pills">${yearPills}</div></div>
             <div class="cd-test-grid">${cards.join('') || '<div class="cd-lobby-sub">该筛选下暂无试卷。</div>'}</div>
             ${recentHtml}`}
      </div>`;

    containerEl.querySelectorAll('[data-cd-lobby-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        cdState.lobbyTab = btn.dataset.cdLobbyTab === 'notes' ? 'notes' : 'papers';
        triggerCdSnapSave();
        paintLobby(containerEl, indexList);
      });
    });
    const bindNotesExamDynamicEvents = scope => {
      if (!scope) return;
      scope.querySelectorAll('[data-cd-note-launch]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [m, sc, nid] = btn.dataset.cdNoteLaunch.split('|');
          openNoteExamSession(m, sc || 'single', nid || undefined);
        });
      });
      scope.querySelectorAll('[data-cd-notes-expand]').forEach(btn => {
        btn.addEventListener('click', () => {
          const m = btn.dataset.cdNotesExpand;
          if (!cdState.lobbyNoteExpanded) cdState.lobbyNoteExpanded = {};
          cdState.lobbyNoteExpanded[m] = !cdState.lobbyNoteExpanded[m];
          const secWrap = containerEl.querySelector('#cd-notes-exam-sections');
          if (secWrap) {
            const res = renderPersonalNotesExamSectionsHtml();
            secWrap.innerHTML = res.sections;
            bindNotesExamDynamicEvents(secWrap);
          } else {
            paintLobby(containerEl, indexList);
          }
        });
      });
    };
    bindNotesExamDynamicEvents(containerEl);
    const notesSearchInp = containerEl.querySelector('#cd-notes-exam-search');
    if (notesSearchInp) {
      notesSearchInp.addEventListener('input', () => {
        cdState.lobbyNoteQuery = notesSearchInp.value;
        const secWrap = containerEl.querySelector('#cd-notes-exam-sections');
        const metaEl = containerEl.querySelector('#cd-notes-search-meta');
        if (secWrap) {
          const res = renderPersonalNotesExamSectionsHtml();
          secWrap.innerHTML = res.sections;
          if (metaEl) metaEl.textContent = cdState.lobbyNoteQuery.trim() ? `共匹配 ${res.totalMatched} 项` : `共 ${res.totalMatched} 项可抽测`;
          bindNotesExamDynamicEvents(secWrap);
        }
      });
    }
    const notesSearchClear = containerEl.querySelector('#cd-notes-search-clear');
    if (notesSearchClear) {
      notesSearchClear.addEventListener('click', () => {
        cdState.lobbyNoteQuery = '';
        paintLobby(containerEl, indexList);
      });
    }
    containerEl.querySelectorAll('[data-cd-open-history]').forEach(btn => {
      btn.addEventListener('click', () => {
        const recId = btn.dataset.cdOpenHistory;
        const hIdx = Number(btn.dataset.cdHistoryIdx);
        const rec = (recId && history.find(x => x && x.id === recId)) || history[hIdx];
        if (rec) openSavedHistoryReport(rec, indexList);
      });
    });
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
        try { folderInp.value = ''; } catch (e) {}
        cdToast(cnt ? `成功识别并挂载 ${cnt} 段剑桥听力 MP3！` : '未识别到匹配命名（如 cam18/t3_p1.mp3、C18T3P1.mp3、Test 3/Part 1.mp3、18-3-1.mp3）的音频文件');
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

  function isListeningExamAudioDriven(s) {
    return Boolean(s && s.module === 'listening' && s.mode === 'exam' && (s.listenPhase === 'ready' || s.listenPhase === 'playing'));
  }

  function partHasRealAudio(s, partObj) {
    const info = resolvePartAudioSrc(s && s.testObj, partObj);
    return Boolean(info && info.src);
  }

  function resetListeningAudioEl(opts) {
    cdState.audioLoadSeq = (cdState.audioLoadSeq || 0) + 1;
    cdState.audioLoadedKey = '';
    if (cdState.autoNextPartTimer) {
      clearTimeout(cdState.autoNextPartTimer);
      cdState.autoNextPartTimer = null;
    }
    const au = cdState.audioEl;
    if (au) {
      try {
        au.ontimeupdate = null;
        au.onerror = null;
        au.onended = null;
        au.onloadedmetadata = null;
        au.pause();
        if (typeof au.removeAttribute === 'function') {
          au.removeAttribute('src');
          if (au.src && (typeof HTMLMediaElement === 'undefined' || !(au instanceof HTMLMediaElement))) {
            au.src = '';
          }
        } else {
          au.src = '';
        }
        if (typeof au.load === 'function') au.load();
      } catch (e) {}
    }
    if (opts && opts.clearError && cdState.session) {
      cdState.session.audioErrorMsg = '';
      cdState.session.audioErrorInfo = null;
    }
  }

  function revokeSessionSpeakingUrls(s) {
    if (s && s.speakingUrls && typeof s.speakingUrls === 'object') {
      Object.values(s.speakingUrls).forEach(u => {
        try { if (u) URL.revokeObjectURL(u); } catch (e) {}
      });
      s.speakingUrls = {};
    }
  }

  function stopExamTimersAndAudio() {
    const s = cdState.session;
    if (s && s.timerHandle) { clearInterval(s.timerHandle); s.timerHandle = null; }
    if (s) s.endAt = null;
    if (cdState.partTransitionTimer) { clearTimeout(cdState.partTransitionTimer); cdState.partTransitionTimer = null; }
    if (cdSelChangeTimer) { clearTimeout(cdSelChangeTimer); cdSelChangeTimer = null; }
    resetListeningAudioEl({ clearError: true });
    if (typeof stopAllAudio === 'function') stopAllAudio();
    else { try { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
    if (s) s.ttsPlaying = false;
    stopSpeakingRecorder(true);
    if (cdState.spPrepTimer) { clearInterval(cdState.spPrepTimer); cdState.spPrepTimer = null; }
    cdState.spPrepLeft = 0;
  }

  function openCdExamSession(testObj, mod, mode, suiteQueue, restoreOpts) {
    const prevSession = cdState.session;
    stopExamTimersAndAudio();
    revokeSessionSpeakingUrls(prevSession);
    const ro = (restoreOpts && typeof restoreOpts === 'object') ? restoreOpts : null;
    const sectionData = testObj[mod] || {};
    const stageInfo = cdGetStage(mod);
    const defaultWTask = (ro && typeof ro.writingTask === 'string' && ro.writingTask) ? ro.writingTask : 'task1';
    let totalSec = Number(sectionData.totalTimeSec) || (mod === 'listening' ? 1800 : (mod === 'speaking' ? 840 : 3600));
    if (mod === 'writing' && Array.isArray(sectionData.noteTasks) && sectionData.noteTasks.length) {
      const savedTimer = (ro && ro.writingTaskTimers && typeof ro.writingTaskTimers === 'object')
        ? ro.writingTaskTimers[defaultWTask]
        : null;
      const activeWTask = sectionData.noteTasks.find(t => t && t.key === defaultWTask) || sectionData.noteTasks[0];
      const taskTotalSec = (activeWTask && Number(activeWTask.timeLimitSec) > 0)
        ? Number(activeWTask.timeLimitSec)
        : ((activeWTask && Number(activeWTask.recommendedMin) > 0) ? Number(activeWTask.recommendedMin) * 60 : totalSec);
      totalSec = (savedTimer && Number(savedTimer.totalSec) > 0) ? Number(savedTimer.totalSec) : taskTotalSec;
    }
    const prevContrast = (ro && ro.contrast) || (cdState.session && cdState.session.contrast) || 'white';
    const prevFont = (ro && ro.fontSize) || (cdState.session && cdState.session.fontSize) || 'std';
    const prevScratch = (ro && typeof ro.scratchpad === 'string') ? ro.scratchpad : ((cdState.session && cdState.session.scratchpad) || '');

    const restoredPaneCache = (ro && ro.paneHtmlCache && typeof ro.paneHtmlCache === 'object')
      ? buildBoundedPaneHtmlCache(ro.paneHtmlCache)
      : {};
    const restoredSubmitted = Boolean(ro && ro.submitted);
    const validListenPhases = ['ready', 'playing', 'review2m', 'done'];
    const restoredListenPhase = (ro && validListenPhases.includes(ro.listenPhase)) ? ro.listenPhase : 'ready';
    const maxAllowedRemain = Math.max(totalSec, Number(sectionData.reviewTimeSec) || 120);
    const restoredRemainSec = (ro && typeof ro.remainSec === 'number')
      ? Math.max(0, Math.min(maxAllowedRemain, Math.floor(ro.remainSec)))
      : totalSec;
    const restoredDrafts = (ro && ro.writingDrafts && typeof ro.writingDrafts === 'object')
      ? { task1: '', task2: '', ...ro.writingDrafts }
      : { task1: '', task2: '' };

    let restoredReport = null;
    if (restoredSubmitted) {
      const rr = (ro && ro.report && typeof ro.report === 'object') ? ro.report : {};
      if (mod === 'listening' || mod === 'reading') {
        const hasAns = Boolean(ro && ro.answers && Object.keys(ro.answers).length);
        const hasSectionAns = Boolean(sectionData && sectionData.answers && Object.keys(sectionData.answers).length);
        const sectionAnsCount = hasSectionAns ? Object.keys(sectionData.answers).length : 0;
        const savedRaw = (typeof rr.rawScore === 'number' && isFinite(rr.rawScore)) ? rr.rawScore : null;
        const savedTotal = (typeof rr.totalQuestions === 'number' && isFinite(rr.totalQuestions) && rr.totalQuestions > 0) ? rr.totalQuestions : null;
        const inferredTotal = savedTotal || sectionAnsCount || 40;
        const isSavedFullScore = Boolean(savedRaw !== null && inferredTotal > 0 && savedRaw >= inferredTotal);
        const hasLegacyMissedArr = Array.isArray(rr._legacyMissedItems);
        const isZeroMissFullScore = Boolean(
          !hasAns && (
            isSavedFullScore ||
            (ro && ro._fromHistory && hasLegacyMissedArr && rr._legacyMissedItems.length === 0 && (savedRaw === null || savedRaw >= inferredTotal))
          )
        );

        if (isZeroMissFullScore) {
          const finalTotal = inferredTotal;
          const finalRaw = savedRaw !== null ? Math.min(finalTotal, savedRaw) : finalTotal;
          if (hasSectionAns) {
            // Reconstruct clean all-green full-score rows from official paper key (never mark 40 red-X!)
            const template = gradeObjectiveModule(mod, sectionData, {});
            const fullRows = (template.rows || []).map(row => ({
              ...row,
              user: row.expected || '',
              userDisplay: '✓ (历史满分全对)',
              correct: true
            }));
            restoredReport = {
              rawScore: finalRaw,
              totalQuestions: template.totalQuestions || finalTotal,
              band: typeof rr.band === 'number' ? rr.band : convertBand(mod, finalRaw, template.totalQuestions || finalTotal),
              rows: fullRows,
              missedWords: [],
              durationSec: Number(rr.durationSec) || 0
            };
          } else {
            restoredReport = {
              rawScore: finalRaw,
              totalQuestions: finalTotal,
              band: typeof rr.band === 'number' ? rr.band : convertBand(mod, finalRaw, finalTotal),
              rows: [],
              missedWords: [],
              durationSec: Number(rr.durationSec) || 0,
              isLegacySummaryOnly: true
            };
          }
        } else if (!hasAns && ro && ro._fromHistory) {
          // Legacy saved history record missing per-question answers: NEVER fall back to gradeObjectiveModule(..., {}) marking all 40 questions red-X!
          const legRows = hasLegacyMissedArr
            ? rr._legacyMissedItems.map(it => ({
                q: it.q,
                partNum: it.partNum || 1,
                type: it.type || 'gap',
                user: it.user || '',
                userDisplay: it.user || '',
                expected: it.expected || '',
                expectedDisplay: it.expected || '',
                vocabTerm: isObjectiveVocabWord(it.expected) ? String(it.expected).replace(/\([^)]*\)/g, '').split('/')[0].trim() : '',
                correct: false
              }))
            : [];
          const totalQuestions = inferredTotal;
          const rawScore = savedRaw !== null
            ? savedRaw
            : (hasLegacyMissedArr ? Math.max(0, totalQuestions - legRows.length) : 0);
          restoredReport = {
            rawScore,
            totalQuestions,
            band: typeof rr.band === 'number' ? rr.band : convertBand(mod, rawScore, totalQuestions),
            rows: legRows,
            missedWords: Array.isArray(rr.missedWords) ? rr.missedWords.slice() : [],
            durationSec: Number(rr.durationSec) || 0,
            isLegacySummaryOnly: true
          };
        } else if (hasSectionAns) {
          const reGraded = gradeObjectiveModule(mod, sectionData, (ro && ro.answers) || {});
          restoredReport = {
            ...reGraded,
            durationSec: Number(rr.durationSec) || 0
          };
        } else {
          const rawScore = savedRaw !== null ? savedRaw : 0;
          const totalQuestions = inferredTotal;
          restoredReport = {
            rawScore,
            totalQuestions,
            band: typeof rr.band === 'number' ? rr.band : convertBand(mod, rawScore, totalQuestions),
            rows: [],
            missedWords: Array.isArray(rr.missedWords) ? rr.missedWords.slice() : [],
            durationSec: Number(rr.durationSec) || 0
          };
        }
      } else if (mod === 'writing') {
        const { items: taskStats, totalWords } = buildWritingTaskWordCounts({
          testObj,
          sectionData,
          writingTask: defaultWTask,
          writingDrafts: restoredDrafts
        });
        const taskWordCounts = {};
        taskStats.forEach(it => { taskWordCounts[it.key] = it.wc; });
        restoredReport = {
          durationSec: Number(rr.durationSec) || 0,
          wc1: cdWords(restoredDrafts.task1),
          wc2: cdWords(restoredDrafts.task2),
          totalWords,
          taskWordCounts,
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

    const initPartIdx = (ro && typeof ro.partIdx === 'number') ? Math.max(0, ro.partIdx) : 0;
    const rawActiveQ = (ro && typeof ro.activeQ === 'number') ? ro.activeQ : 1;
    let calibratedActiveQ = rawActiveQ;
    if (mod === 'listening' || mod === 'reading') {
      const partList = mod === 'listening' ? (sectionData.parts || []) : (sectionData.passages || []);
      const activePartObj = partList[initPartIdx] || partList[0];
      if (activePartObj && Array.isArray(activePartObj.groups) && activePartObj.groups.length) {
        let minQ = Infinity;
        let maxQ = -Infinity;
        activePartObj.groups.forEach(gr => {
          if (gr && Array.isArray(gr.range) && gr.range.length === 2) {
            if (gr.range[0] < minQ) minQ = gr.range[0];
            if (gr.range[1] > maxQ) maxQ = gr.range[1];
          }
        });
        if (minQ !== Infinity && (calibratedActiveQ < minQ || calibratedActiveQ > maxQ)) {
          calibratedActiveQ = minQ;
        }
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
      mapSplitPct: (ro && typeof ro.mapSplitPct === 'number') ? Math.max(32, Math.min(68, ro.mapSplitPct)) : 52,
      partIdx: initPartIdx,
      writingTask: defaultWTask,
      writingTaskTimers: (ro && ro.writingTaskTimers && typeof ro.writingTaskTimers === 'object') ? { ...ro.writingTaskTimers } : {},
      speakingPart: (ro && typeof ro.speakingPart === 'number') ? ro.speakingPart : (Number(sectionData.initialSpeakingPart) || 1),
      speakingQIdx: (ro && typeof ro.speakingQIdx === 'number') ? ro.speakingQIdx : 0,
      activeQ: calibratedActiveQ,
      answers: (ro && ro.answers && typeof ro.answers === 'object') ? { ...ro.answers } : {},
      writingDrafts: restoredDrafts,
      prevWritingText: '',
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
      settingsOpen: false,
      hideScreenOpen: false,
      armedDrag: null,
      armedSlot: null,
      helpOpen: false,
      aiModalOpen: false,
      timerHidden: Boolean(ro && ro.timerHidden),
      timerShowSec: false,
      _timerHover: false,
      totalSec,
      remainSec: restoredRemainSec,
      endAt: null,
      pausedByReload: Boolean(ro && !ro._skipReloadPause && !restoredSubmitted),
      listenPhase: restoredListenPhase, // 'ready' | 'playing' | 'review2m' | 'done'
      listenVolume: (typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0),
      listenSpeed: 1.0,
      listenProgressPct: 0,
      audioErrorMsg: '',
      audioErrorInfo: null,
      partTransitionMsg: '',
      ttsUsedParts: (ro && ro.ttsUsedParts && typeof ro.ttsUsedParts === 'object') ? { ...ro.ttsUsedParts } : {},
      ttsPlaying: false,
      onlyWrongFilter: false,
      startedAt: (ro && typeof ro.remainSec === 'number')
        ? (Date.now() - Math.max(0, totalSec - Math.max(0, Math.min(totalSec, Math.floor(ro.remainSec)))) * 1000)
        : Date.now(),
      attemptId: (ro && typeof ro.attemptId === 'string') ? ro.attemptId : '',
      autoSaved: Boolean(ro && ro.autoSaved),
      submitted: restoredSubmitted,
      reportContextReview: false,
      fromHistory: Boolean(ro && ro._fromHistory),
      historyDate: (ro && typeof ro._historyDate === 'string') ? ro._historyDate : '',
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
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.add('cd-exam-open');
    }
    if (!cdState.session.pausedByReload && !cdState.session.submitted) startSessionCountdown();
    renderExamOverlay();
    dismissCdLoadingToast();
    bindGlobalExamKeys(true);
    if (mod === 'speaking') {
      hydrateSpeakingBlobsFromDb(cdState.session, ro && ro.speakingRecordedSlots);
    }
    triggerCdSnapSaveImmediate();
  }

  function pauseSessionCountdown() {
    const s = cdState.session;
    if (!s) return;
    if (typeof s.endAt === 'number') {
      s.remainSec = Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000));
      s.endAt = null;
    }
    if (s.timerHandle) { clearInterval(s.timerHandle); s.timerHandle = null; }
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

  function tickSessionClock() {
    const cur = cdState.session;
    if (!cur || cur.submitted || cur.pausedByReload) return;
    if (isListeningExamAudioDriven(cur)) {
      cur.endAt = null;
      return;
    }
    if (typeof cur.endAt !== 'number') {
      cur.endAt = Date.now() + Math.max(0, Number(cur.remainSec) || 0) * 1000;
    }
    const nextRem = Math.max(0, Math.ceil((cur.endAt - Date.now()) / 1000));
    if (nextRem !== cur.remainSec) {
      cur.remainSec = nextRem;
      updateTimerDom();
      if (cur.module === 'writing') updateWritingPaceHintDom();
      if (cur.remainSec === 0) {
        cur.endAt = null;
        if (cur.timerHandle) { clearInterval(cur.timerHandle); cur.timerHandle = null; }
        if (cur.module === 'listening' && cur.listenPhase === 'review2m') {
          cur.listenPhase = 'done';
          cdToast('⏰ 2 分钟检查时间结束，系统自动交卷！');
          submitCurrentModule();
        } else if (cur.mode === 'exam' && cur.module !== 'speaking') {
          cdToast('⏰ 考试时间到，系统自动交卷！');
          submitCurrentModule();
        }
      }
    }
  }

  function startSessionCountdown() {
    const s = cdState.session;
    if (!s || s.pausedByReload || s.submitted) return;
    if (s.timerHandle) { clearInterval(s.timerHandle); s.timerHandle = null; }
    // Official Listening Exam Mode: pause main countdown during ready/playing; only start wall-clock on review2m!
    if (isListeningExamAudioDriven(s)) {
      s.endAt = null;
      updateTimerDom();
      return;
    }
    s.endAt = Date.now() + Math.max(0, Number(s.remainSec) || 0) * 1000;
    s.timerHandle = setInterval(tickSessionClock, 500);
    updateTimerDom();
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
    if (s.submitted) {
      el.textContent = s.mode === 'exam' ? '✓ Submitted' : '✓ 已交卷';
      el.className = 'cd-timer is-submitted';
      if (el.setAttribute) el.setAttribute('title', s.mode === 'exam' ? 'Completed' : '已交卷');
      return;
    }
    if (s.pausedByReload) {
      if (isListeningExamAudioDriven(s)) {
        const parts = (s.sectionData && s.sectionData.parts) || [];
        const pNum = (parts[s.partIdx] && parts[s.partIdx].partNum) || (s.partIdx + 1);
        el.textContent = `⏸ Part ${pNum}/${parts.length || 4} · 点击恢复听力`;
      } else {
        el.textContent = `⏸ 刷新已暂停 · 点击继续 (${fmtClock(s.remainSec)})`;
      }
      el.className = 'cd-timer is-paused';
      return;
    }
    if (isListeningExamAudioDriven(s)) {
      const parts = (s.sectionData && s.sectionData.parts) || [];
      const totalP = parts.length || 4;
      const curP = (parts[s.partIdx] && parts[s.partIdx].partNum) || (s.partIdx + 1);
      if (s.listenPhase === 'playing') {
        el.textContent = `🎧 Part ${curP}/${totalP} · Playing`;
        el.className = 'cd-timer is-playing';
      } else {
        el.textContent = `🎧 Part ${curP}/${totalP} · Ready`;
        el.className = 'cd-timer is-ready';
      }
      return;
    }
    if (s.timerHidden) {
      el.textContent = s.mode === 'exam' ? '⏱ Time hidden (click to show)' : '⏱ 已隐藏 (点击显示)';
      el.className = 'cd-timer';
      return;
    }
    const exactClock = fmtClock(s.remainSec);
    if (el.setAttribute) el.setAttribute('title', `Exact time: ${exactClock} · Click to toggle exact seconds / hide`);
    if (s.module === 'listening' && s.listenPhase === 'review2m') {
      el.textContent = `Review · ${exactClock}`;
      el.className = 'cd-timer' + (s.remainSec <= 30 ? ' is-red' : ' is-review');
      return;
    }
    if (s.mode === 'exam' && s.remainSec > 300 && !s.timerShowSec && !s._timerHover) {
      const minsLeft = Math.max(1, Math.ceil(s.remainSec / 60));
      el.textContent = `${minsLeft} ${minsLeft === 1 ? 'minute' : 'minutes'} remaining`;
    } else {
      el.textContent = s.mode === 'exam' ? `${exactClock} remaining` : `⏱ ${exactClock}`;
    }
    el.className = 'cd-timer'
      + (s.remainSec <= 300 ? ' is-red' : (s.remainSec <= 600 ? ' is-amber' : ''));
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
      menu.innerHTML = `<button type="button" data-hl-act="hl">🖍️ Highlight</button><button type="button" data-hl-act="note">📝 Note</button><button type="button" data-hl-act="dict" class="cd-hl-dict-btn" style="display:none;">📖 查词</button><button type="button" data-hl-act="clear">🧹 Clear</button><button type="button" data-hl-act="clearall">🗑️ Clear all</button>`;
      document.body.appendChild(menu);
    }
    let notePop = document.getElementById('cd-note-popover');
    if (!notePop) {
      notePop = document.createElement('div');
      notePop.id = 'cd-note-popover';
      notePop.className = 'cd-note-popover';
      notePop.innerHTML = `
        <div class="cd-note-popover-head">
          <span id="cd-note-pop-title">📝 高亮批注</span>
          <button type="button" class="btn btn-sm" id="cd-note-pop-cancel">×</button>
        </div>
        <textarea id="cd-note-pop-ta" placeholder="输入本题原文批注（留空仅保留高亮）..."></textarea>
        <div class="cd-note-popover-actions">
          <button type="button" class="btn btn-sm" id="cd-note-pop-del" style="display:none;">🗑️ 删除高亮</button>
          <button type="button" class="btn btn-primary btn-sm" id="cd-note-pop-save">✓ 保存</button>
        </div>`;
      document.body.appendChild(notePop);
    }
    if (!cdState.audioEl) {
      cdState.audioEl = document.createElement('audio');
      cdState.audioEl.preload = 'auto';
    }
    if (typeof applyMasterVolumeToAllMedia === 'function') applyMasterVolumeToAllMedia();
    return ov;
  }

  // ---- Highlight & Anchored Inline Note Popover Engine (Zero window.prompt) ----
  let cdPendingRange = null;
  let cdPendingMarkEl = null;
  let cdPendingZoneEl = null;
  let cdPendingDictText = '';
  let cdSelChangeTimer = null;
  let cdNotePopCtx = null; // { mode: 'new' | 'edit', range, markEl, zoneEl }
  const CD_PASSIVE_CAPTURE = { capture: true, passive: true };

  function hideHlMenu() {
    const menu = document.getElementById('cd-hl-menu');
    if (menu) menu.style.display = 'none';
    cdPendingDictText = '';
  }

  function hideNotePopover() {
    cdNotePopCtx = null;
    const pop = document.getElementById('cd-note-popover');
    if (pop) pop.style.display = 'none';
  }

  function showNotePopover(anchorRect, ctx) {
    ensureOverlayDom();
    const pop = document.getElementById('cd-note-popover');
    if (!pop) return;
    cdNotePopCtx = ctx;
    const ov = document.getElementById('cd-exam-overlay');
    if (ov) {
      pop.setAttribute('data-cd-contrast', ov.getAttribute('data-cd-contrast') || 'white');
      pop.style.background = 'var(--cd-bg, #fff)';
    }
    const titleEl = pop.querySelector('#cd-note-pop-title');
    const ta = pop.querySelector('#cd-note-pop-ta');
    const delBtn = pop.querySelector('#cd-note-pop-del');
    if (titleEl) titleEl.textContent = ctx.mode === 'edit' ? '📝 查看 / 编辑批注' : '📝 添加高亮批注';
    if (ta) ta.value = ctx.initialText || '';
    if (delBtn) delBtn.style.display = ctx.mode === 'edit' ? 'inline-flex' : 'none';
    pop.style.display = 'flex';
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.height)
      ? window.visualViewport.height
      : (typeof window !== 'undefined' ? window.innerHeight : 768);
    const popW = Math.min(300, vw - 24);
    const popH = pop.offsetHeight || 165;
    const baseLeft = anchorRect ? anchorRect.left : (vw / 2 - popW / 2);
    const baseBottom = anchorRect ? (anchorRect.bottom + 8) : (vh / 2 - popH / 2);
    const left = Math.min(Math.max(12, vw - popW - 12), Math.max(12, baseLeft));
    const top = (baseBottom + popH < vh - 12)
      ? Math.max(12, baseBottom)
      : Math.max(12, (anchorRect ? anchorRect.top : vh / 2) - popH - 10);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    hideHlMenu();
    if (ta) cdFocusForExplicitTyping(ta);
  }

  function serializeHlZoneForCache(z) {
    if (!z) return '';
    if (typeof z.cloneNode === 'function') {
      const clone = z.cloneNode(true);
      if (typeof clone.querySelectorAll === 'function') {
        clone.querySelectorAll('.cd-instant-fb, .cd-multi-fb').forEach(el => el.remove());
        clone.querySelectorAll('.cd-gap-input').forEach(inp => inp.classList.remove('is-ok', 'is-bad'));
        // Strip authoritative SVG/visual payloads before caching so sanitizePaneHtml's SVG drop never destroys them;
        // rehydrateVisualSlotsFromSession() restores authoritative visuals on every render & F5 reload.
        clone.querySelectorAll('[data-cd-visual-slot]').forEach(slot => { slot.innerHTML = ''; });
      }
      return clone.innerHTML;
    }
    return z.innerHTML || '';
  }

  function saveZoneHighlightsToCache() {
    const s = cdState.session;
    if (!s || typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('#cd-exam-overlay .cd-hl-zone[data-hl-key]').forEach(z => {
      if (z.querySelector('mark.cd-hl')) {
        s.paneHtmlCache[z.dataset.hlKey] = serializeHlZoneForCache(z);
      } else {
        delete s.paneHtmlCache[z.dataset.hlKey];
      }
    });
    triggerCdSnapSave();
  }

  function findGroupByKeyForSession(s, groupKey) {
    if (!s || !groupKey || !s.sectionData) return null;
    const m = String(groupKey).match(/^([LR])(\d+)_(\d+)$/);
    if (!m) return null;
    const pIdx = Number(m[2]);
    const gIdx = Number(m[3]);
    const list = m[1] === 'L' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
    const part = list[pIdx];
    if (!part || !Array.isArray(part.groups)) return null;
    return part.groups[gIdx] || null;
  }

  function rehydrateVisualSlotsFromSession(ov, s) {
    if (!ov || !s || (s.submitted && !s.reportContextReview) || typeof ov.querySelectorAll !== 'function') return 0;
    let restored = 0;
    const ensureVisualInSlot = (slot, key) => {
      if (!slot || !key) return;
      const g = findGroupByKeyForSession(s, key);
      if (!g) return;
      const rawVisual = getGroupVisualHtml(g);
      if (rawVisual && (!slot.innerHTML || (slot.innerHTML.indexOf('<svg') === -1 && slot.innerHTML.indexOf('<img') === -1))) {
        slot.innerHTML = rawVisual;
        restored++;
      }
    };
    ov.querySelectorAll('[data-cd-visual-slot]').forEach(slot => {
      ensureVisualInSlot(slot, slot.dataset && slot.dataset.cdVisualSlot);
    });
    // Fallback for legacy cached panes that lack data-cd-visual-slot attribute
    ov.querySelectorAll('section.cd-qgroup[data-cd-group-key]').forEach(sec => {
      const gk = sec.dataset && sec.dataset.cdGroupKey;
      if (!gk || typeof sec.querySelectorAll !== 'function') return;
      sec.querySelectorAll('.cd-map-visual, .cd-chart-wrap').forEach(slot => {
        if (slot.dataset && slot.dataset.cdVisualSlot) return;
        ensureVisualInSlot(slot, gk);
      });
    });
    // Rehydrate stripped flowchart connector arrows after highlight + F5 sanitization
    ov.querySelectorAll('.cd-flow-arrow').forEach(arr => {
      if (!arr.innerHTML || arr.innerHTML.indexOf('<svg') === -1) {
        arr.innerHTML = '<svg viewBox="0 0 24 22" width="22" height="20"><line x1="12" y1="1" x2="12" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polygon points="7,13 17,13 12,20" fill="currentColor"/></svg>';
        restored++;
      }
    });
    return restored;
  }

  function isCoarseTouchDevice() {
    if (typeof isCoarseTouchPointer === 'function') return Boolean(isCoarseTouchPointer());
    return typeof window !== 'undefined' && Boolean(
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      ('ontouchstart' in window && navigator.maxTouchPoints > 0) ||
      (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
    );
  }

  function showHlMenuAt(x, y, hasSel, hasMark, rectOpt, selTextOpt) {
    const menu = document.getElementById('cd-hl-menu');
    if (!menu) return;
    const s = cdState.session;
    const ov = document.getElementById('cd-exam-overlay');
    if (ov && typeof menu.setAttribute === 'function') {
      menu.setAttribute('data-cd-contrast', ov.getAttribute('data-cd-contrast') || 'white');
    }
    const rawSelText = selTextOpt != null
      ? String(selTextOpt)
      : (cdPendingRange && typeof cdPendingRange.toString === 'function' ? cdPendingRange.toString() : '');
    const dictTerm = (hasSel && s && s.mode !== 'exam') ? sanitizeCdDictLookupTerm(rawSelText) : '';
    cdPendingDictText = dictTerm;
    const hlBtn = menu.querySelector('[data-hl-act="hl"]');
    const noteBtn = menu.querySelector('[data-hl-act="note"]');
    const dictBtn = menu.querySelector('[data-hl-act="dict"]');
    const clearBtn = menu.querySelector('[data-hl-act="clear"]');
    if (hlBtn) hlBtn.style.display = hasSel ? 'inline-flex' : 'none';
    if (noteBtn) noteBtn.style.display = hasSel ? 'inline-flex' : 'none';
    if (dictBtn) dictBtn.style.display = dictTerm ? 'inline-flex' : 'none';
    if (clearBtn) clearBtn.style.display = hasMark ? 'inline-flex' : 'none';
    menu.style.display = 'flex';
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.height)
      ? window.visualViewport.height
      : (typeof window !== 'undefined' ? window.innerHeight : 768);
    const menuW = Math.min(vw - 16, menu.offsetWidth || (dictTerm ? 350 : 280));
    const menuH = menu.offsetHeight || 40;
    const left = Math.min(Math.max(8, vw - menuW - 8), Math.max(8, x));
    let top;
    if (isCoarseTouchDevice() && rectOpt) {
      // Position below selection on iOS/iPadOS so it avoids native Copy/Look Up top bar
      const belowTop = rectOpt.bottom + 12;
      top = (belowTop + menuH < vh - 12)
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
    if (!s || s.submitted || !ov) {
      hideHlMenu();
      return false;
    }
    const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      hideHlMenu();
      return false;
    }
    const txt = sel.toString().trim();
    if (!txt) {
      hideHlMenu();
      return false;
    }
    const r = sel.getRangeAt(0);
    const anc = r.commonAncestorContainer;
    const ancEl = anc && anc.nodeType === 1 ? anc : (anc && anc.parentElement);
    if (!ancEl || ancEl.closest('input,select,textarea,button,.cd-map-visual,.cd-chart-wrap,svg')) {
      hideHlMenu();
      return false;
    }
    const zone = ancEl.closest('#cd-exam-overlay .cd-hl-zone');
    if (!zone) {
      hideHlMenu();
      return false;
    }
    cdPendingRange = r.cloneRange();
    cdPendingZoneEl = zone;
    cdPendingMarkEl = ancEl.closest('mark.cd-hl');
    const rect = r.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) {
      hideHlMenu();
      return false;
    }
    showHlMenuAt(rect.left, rect.top, true, Boolean(cdPendingMarkEl), rect, txt);
    return true;
  }

  function onCdSelectionChange() {
    if (!cdState.session || cdState.session.submitted) {
      hideHlMenu();
      return;
    }
    if (cdSelChangeTimer) clearTimeout(cdSelChangeTimer);
    cdSelChangeTimer = setTimeout(() => {
      cdSelChangeTimer = null;
      const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function' ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        hideHlMenu();
        return;
      }
      tryShowHlMenuFromSelection();
    }, 220);
  }

  function resolveCdEventElement(t) {
    if (!t) return null;
    if (t.nodeType === 1 || (t.nodeType == null && typeof t.closest === 'function')) return t;
    return t.parentElement || (t.parentNode && t.parentNode.nodeType === 1 ? t.parentNode : null);
  }

  function onCdOutsidePointerDown(e) {
    const menu = document.getElementById('cd-hl-menu');
    if (!menu || menu.style.display === 'none') return;
    const el = resolveCdEventElement(e && e.target);
    if (el && ((typeof el.closest === 'function' && el.closest('#cd-hl-menu')) || (typeof menu.contains === 'function' && menu.contains(el)))) return;
    hideHlMenu();
  }

  function onCdOverlayScroll(e) {
    const menu = document.getElementById('cd-hl-menu');
    if (!menu || menu.style.display === 'none') return;
    const ov = document.getElementById('cd-exam-overlay');
    const t = e && e.target;
    if (!ov || !t || t === ov || t === document || t === window || (typeof ov.contains === 'function' && ov.contains(t))) {
      hideHlMenu();
    }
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

  function commitHighlightRange(range, noteText) {
    const s = cdState.session;
    if (!s || !range) return;
    try {
      const id = 'h' + (s.hlCounter++);
      const mark = document.createElement('mark');
      mark.className = 'cd-hl';
      mark.dataset.hlId = id;
      const trimmed = String(noteText || '').trim();
      if (trimmed) mark.dataset.note = trimmed;
      const contents = range.extractContents();
      mark.appendChild(contents);
      range.insertNode(mark);
      if (trimmed) {
        const dot = document.createElement('span');
        dot.className = 'cd-note-dot';
        dot.dataset.forHl = id;
        dot.title = trimmed;
        dot.textContent = '📝';
        mark.insertAdjacentElement('afterend', dot);
      }
      if (typeof window !== 'undefined' && window.getSelection) {
        try { window.getSelection().removeAllRanges(); } catch (e) {}
      }
      saveZoneHighlightsToCache();
    } catch (e) {
      cdToast('请选择同一段落内的连续文字进行高亮');
    }
  }

  function applyHighlightRange(withNote) {
    const s = cdState.session;
    if (!s || !cdPendingRange) return;
    const savedRange = cdPendingRange.cloneRange();
    if (withNote) {
      const rect = savedRange.getBoundingClientRect ? savedRange.getBoundingClientRect() : null;
      cdPendingRange = null;
      showNotePopover(rect, { mode: 'new', range: savedRange, initialText: '' });
      return;
    }
    commitHighlightRange(savedRange, '');
    cdPendingRange = null;
    hideHlMenu();
  }

  function bindHighlightHandlers(ov) {
    const menu = document.getElementById('cd-hl-menu');
    if (menu && !menu.dataset.cdBound) {
      menu.dataset.cdBound = '1';
      menu.addEventListener('mousedown', e => {
        const el = resolveCdEventElement(e && e.target);
        if (el && typeof el.closest === 'function' && el.closest('[data-hl-act]')) {
          e.preventDefault();
        }
      });
      menu.addEventListener('click', e => {
        const el = resolveCdEventElement(e && e.target);
        const btn = el && typeof el.closest === 'function' ? el.closest('[data-hl-act]') : null;
        if (!btn) return;
        const act = btn.dataset.hlAct;
        if (act === 'hl') applyHighlightRange(false);
        else if (act === 'note') applyHighlightRange(true);
        else if (act === 'dict') {
          const sCur = cdState.session;
          const term = cdPendingDictText || (cdPendingRange && typeof cdPendingRange.toString === 'function' ? sanitizeCdDictLookupTerm(cdPendingRange.toString()) : '');
          hideHlMenu();
          if (sCur && sCur.mode !== 'exam' && term && typeof openDictLookup === 'function') {
            openDictLookup(term);
          }
        }
        else if (act === 'clear' && cdPendingMarkEl) { unwrapMarkEl(cdPendingMarkEl); hideHlMenu(); }
        else if (act === 'clearall' && cdPendingZoneEl) {
          cdPendingZoneEl.querySelectorAll('mark.cd-hl').forEach(m => unwrapMarkEl(m));
          hideHlMenu();
          cdToast('已清空本区域所有高亮与批注');
        }
      });
    }
    const notePop = document.getElementById('cd-note-popover');
    if (notePop && !notePop.dataset.cdBound) {
      notePop.dataset.cdBound = '1';
      const saveFn = () => {
        const ctx = cdNotePopCtx;
        if (!ctx) { hideNotePopover(); return; }
        const ta = notePop.querySelector('#cd-note-pop-ta');
        const val = ta ? ta.value.trim() : '';
        if (ctx.mode === 'new' && ctx.range) {
          commitHighlightRange(ctx.range, val);
        } else if (ctx.mode === 'edit' && ctx.markEl) {
          const mk = ctx.markEl;
          const zone = ctx.zoneEl || (mk.closest && mk.closest('.cd-hl-zone'));
          mk.dataset.note = val;
          let d = zone ? zone.querySelector(`.cd-note-dot[data-for-hl="${mk.dataset.hlId}"]`) : null;
          if (val) {
            if (!d) {
              d = document.createElement('span');
              d.className = 'cd-note-dot';
              d.dataset.forHl = mk.dataset.hlId;
              d.textContent = '📝';
              mk.insertAdjacentElement('afterend', d);
            }
            d.title = val;
          } else if (d) {
            d.remove();
          }
          saveZoneHighlightsToCache();
        }
        hideNotePopover();
      };
      const saveBtn = notePop.querySelector('#cd-note-pop-save');
      const delBtn = notePop.querySelector('#cd-note-pop-del');
      const cancelBtn = notePop.querySelector('#cd-note-pop-cancel');
      const ta = notePop.querySelector('#cd-note-pop-ta');
      if (saveBtn) saveBtn.addEventListener('click', saveFn);
      if (cancelBtn) cancelBtn.addEventListener('click', hideNotePopover);
      if (delBtn) delBtn.addEventListener('click', () => {
        if (cdNotePopCtx && cdNotePopCtx.markEl) unwrapMarkEl(cdNotePopCtx.markEl);
        hideNotePopover();
      });
      if (ta) ta.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveFn(); }
        else if (cdIsEscapeLikeKey(e)) { e.preventDefault(); hideNotePopover(); }
      });
    }
    ov.querySelectorAll('.cd-hl-zone').forEach(zone => {
      zone.addEventListener('mouseup', e => {
        if (e.target.closest('input,select,textarea,button,.cd-map-visual,.cd-chart-wrap,svg')) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.rangeCount) {
          const r = sel.getRangeAt(0);
          const selTxt = sel.toString().trim();
          if (zone.contains(r.commonAncestorContainer) && selTxt.length > 0) {
            cdPendingRange = r.cloneRange();
            cdPendingZoneEl = zone;
            cdPendingMarkEl = e.target.closest('mark.cd-hl');
            const rect = r.getBoundingClientRect();
            showHlMenuAt(rect.left, rect.top, true, Boolean(cdPendingMarkEl), rect, selTxt);
            return;
          }
        }
        hideHlMenu();
      });
      zone.addEventListener('touchend', e => {
        if (e.target.closest('input,select,textarea,button,.cd-map-visual,.cd-chart-wrap,svg')) return;
        setTimeout(() => tryShowHlMenuFromSelection(), 60);
      }, { passive: true });
      zone.addEventListener('contextmenu', e => {
        if (e.target.closest('input,select,textarea,.cd-map-visual,.cd-chart-wrap,svg')) return;
        e.preventDefault();
        const sel = window.getSelection();
        const selTxt = sel ? sel.toString().trim() : '';
        const hasSel = Boolean(sel && !sel.isCollapsed && sel.rangeCount && zone.contains(sel.getRangeAt(0).commonAncestorContainer) && selTxt.length > 0);
        cdPendingRange = hasSel ? sel.getRangeAt(0).cloneRange() : null;
        cdPendingZoneEl = zone;
        cdPendingMarkEl = e.target.closest('mark.cd-hl');
        if (hasSel || cdPendingMarkEl || zone.querySelector('mark.cd-hl')) {
          const rect = hasSel ? sel.getRangeAt(0).getBoundingClientRect() : null;
          showHlMenuAt(e.clientX, e.clientY, hasSel, Boolean(cdPendingMarkEl), rect, hasSel ? selTxt : '');
        }
      });
      zone.addEventListener('click', e => {
        const dot = e.target.closest('.cd-note-dot');
        const mk = dot ? zone.querySelector(`mark.cd-hl[data-hl-id="${dot.dataset.forHl}"]`) : e.target.closest('mark.cd-hl');
        if (!mk) return;
        const rect = (dot || mk).getBoundingClientRect ? (dot || mk).getBoundingClientRect() : null;
        showNotePopover(rect, { mode: 'edit', markEl: mk, zoneEl: zone, initialText: mk.dataset.note || '' });
      });
    });
  }

  // ---- Global Keyboard Shortcuts & Wall-Clock Wake Sync (Official CD-IELTS) ----
  function onCdVisibilityChange() {
    if (typeof document !== 'undefined' && !document.hidden) {
      tickSessionClock();
    }
  }

  function setCdModalVisible(id, visible) {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? 'flex' : 'none';
  }

  function onCdKeydown(e) {
    const s = cdState.session;
    if (!s || !e) return;
    const keyLow = String(e.key || '').toLowerCase();
    const tgt = e.target;
    const tag = (tgt && tgt.tagName || '').toUpperCase();
    const inEditable = Boolean(tag === 'INPUT' || tag === 'TEXTAREA' || (tgt && tgt.isContentEditable));
    if ((e.ctrlKey || e.metaKey) && (keyLow === 'f' || e.code === 'KeyF') && !e.altKey && !e.shiftKey) {
      if (cdIsApplePlatform() && inEditable && e.ctrlKey && !e.metaKey) {
        return;
      }
      if (s.mode === 'exam') {
        e.preventDefault();
        e.stopPropagation();
        cdToast(`🚫 全真考场模式已禁用 ${cdFormatShortcutLabel('Ctrl+F')} 页面查找（官网规则），请使用段落定位与高亮工具`);
      }
      return;
    }
    const cmdpEl = typeof document !== 'undefined' ? document.getElementById('cmdp-modal') : null;
    if (cmdpEl && cmdpEl.classList && cmdpEl.classList.contains('open')) {
      return;
    }
    if (cdIsEscapeLikeKey(e)) {
      if (typeof isMasterVolumePopoverOpen === 'function' && isMasterVolumePopoverOpen()) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof closeMasterVolumePopover === 'function') closeMasterVolumePopover();
        return;
      }
      if (cdNotePopCtx) {
        e.preventDefault();
        e.stopPropagation();
        hideNotePopover();
        return;
      }
      if (s.hideScreenOpen) {
        e.preventDefault();
        e.stopPropagation();
        s.hideScreenOpen = false;
        setCdModalVisible('cd-hide-screen', false);
        return;
      }
      if (s.settingsOpen) {
        e.preventDefault();
        e.stopPropagation();
        s.settingsOpen = false;
        const spEl = document.getElementById('cd-settings-popover');
        if (spEl) spEl.style.display = 'none';
        const sbEl = document.getElementById('cd-btn-settings');
        if (sbEl) sbEl.classList.remove('active');
        return;
      }
      const cbd = document.getElementById('cd-confirm-backdrop');
      if (cbd && cbd.style.display !== 'none') {
        e.preventDefault();
        e.stopPropagation();
        cbd.style.display = 'none';
        return;
      }
      if (s.aiModalOpen) {
        e.preventDefault();
        e.stopPropagation();
        s.aiModalOpen = false;
        setCdModalVisible('cd-ai-import-backdrop', false);
        return;
      }
      if (s.helpOpen) {
        e.preventDefault();
        e.stopPropagation();
        s.helpOpen = false;
        setCdModalVisible('cd-help-backdrop', false);
        return;
      }
      const hlMenu = document.getElementById('cd-hl-menu');
      if (hlMenu && hlMenu.style.display !== 'none') {
        e.preventDefault();
        e.stopPropagation();
        hideHlMenu();
        return;
      }
    }
    if (s.submitted && !s.reportContextReview) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.isComposing) {
      if (keyLow === 'n' || e.code === 'KeyN') {
        e.preventDefault();
        e.stopPropagation();
        stepQuestion(1);
      } else if (keyLow === 'p' || e.code === 'KeyP') {
        e.preventDefault();
        e.stopPropagation();
        stepQuestion(-1);
      } else if (!s.submitted && (keyLow === 'r' || e.code === 'KeyR')) {
        e.preventDefault();
        e.stopPropagation();
        toggleReviewQ(s.activeQ);
      }
    }
  }

  function bindGlobalExamKeys(attach) {
    window.removeEventListener('keydown', onCdKeydown, true);
    document.removeEventListener('selectionchange', onCdSelectionChange);
    document.removeEventListener('visibilitychange', onCdVisibilityChange);
    document.removeEventListener('pointerdown', onCdOutsidePointerDown, CD_PASSIVE_CAPTURE);
    document.removeEventListener('touchstart', onCdOutsidePointerDown, CD_PASSIVE_CAPTURE);
    document.removeEventListener('scroll', onCdOverlayScroll, CD_PASSIVE_CAPTURE);
    if (cdSelChangeTimer) { clearTimeout(cdSelChangeTimer); cdSelChangeTimer = null; }
    if (attach) {
      window.addEventListener('keydown', onCdKeydown, true);
      document.addEventListener('selectionchange', onCdSelectionChange);
      document.addEventListener('visibilitychange', onCdVisibilityChange);
      document.addEventListener('pointerdown', onCdOutsidePointerDown, CD_PASSIVE_CAPTURE);
      document.addEventListener('touchstart', onCdOutsidePointerDown, CD_PASSIVE_CAPTURE);
      document.addEventListener('scroll', onCdOverlayScroll, CD_PASSIVE_CAPTURE);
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
    if (!s.submitted && s.module === 'listening' && s.mode === 'exam' && s.listenPhase === 'playing') {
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
      if (s.module === 'listening') {
        s.audioErrorMsg = '';
        s.audioErrorInfo = null;
        if (s.mode === 'practice' || s.listenPhase !== 'playing') {
          resetListeningAudioEl();
          s.listenProgressPct = 0;
        }
      }
      renderExamOverlay();
    } else {
      updateBottomBarDom();
    }
    setTimeout(() => {
      const ov = document.getElementById('cd-exam-overlay');
      if (!ov) return;
      ov.querySelectorAll('.cd-qitem.is-active').forEach(el => el.classList.remove('is-active'));
      const inp = ov.querySelector(`[data-cd-q="${q}"]`);
      const anchor = ov.querySelector(`[data-q-anchor="${q}"]`) || inp;
      if (anchor && anchor.classList && anchor.classList.contains('cd-qitem')) anchor.classList.add('is-active');
      if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (!s.submitted && inp && inp.focus) inp.focus();
    }, 30);
  }

  function stepQuestion(delta) {
    const s = cdState.session;
    if (!s) return;
    if (s.module === 'writing') {
      const noteTasks = (s.sectionData && Array.isArray(s.sectionData.noteTasks) && s.sectionData.noteTasks.length) ? s.sectionData.noteTasks : null;
      if (noteTasks) {
        const curIdx = Math.max(0, noteTasks.findIndex(t => t.key === s.writingTask));
        const nextIdx = (curIdx + delta + noteTasks.length) % noteTasks.length;
        switchCdWritingTask(noteTasks[nextIdx].key);
      } else {
        switchCdWritingTask(s.writingTask === 'task1' ? 'task2' : 'task1');
      }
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

  // ---- Listening Audio Playback Controller (In-Place DOM Sync + Strict One-Pass) ----
  function showPartTransitionBanner(msg, autoHideMs) {
    const s = cdState.session;
    if (s) s.partTransitionMsg = msg || '';
    const el = document.getElementById('cd-part-transition-bar');
    if (el) {
      el.textContent = msg || '';
      el.style.display = msg ? 'flex' : 'none';
    }
    if (cdState.partTransitionTimer) {
      clearTimeout(cdState.partTransitionTimer);
      cdState.partTransitionTimer = null;
    }
    if (msg && autoHideMs > 0) {
      cdState.partTransitionTimer = setTimeout(() => {
        cdState.partTransitionTimer = null;
        if (cdState.session && cdState.session.partTransitionMsg === msg) {
          cdState.session.partTransitionMsg = '';
        }
        const bar = document.getElementById('cd-part-transition-bar');
        if (bar && bar.textContent === msg) bar.style.display = 'none';
      }, autoHideMs);
    }
  }

  function enterListeningReview2m(cur) {
    if (!cur || cur.submitted) return;
    cur.listenPhase = 'review2m';
    cur.ttsPlaying = false;
    cur.remainSec = Number(cur.sectionData && cur.sectionData.reviewTimeSec) || 120;
    cur.audioErrorMsg = '';
    cur.audioErrorInfo = null;
    startSessionCountdown();
    showPartTransitionBanner('✅ 听力全部播完 · 已自动启动官方 02:00 检查倒计时（可自由切换各 Part 核对拼写）', 0);
    cdToast('🎧 听力播放结束！已自动进入官方 02:00 答题检查倒计时');
    syncListeningControlsDom();
    triggerCdSnapSaveImmediate();
  }

  function buildListeningAudioErrorModel(s, partObj) {
    if (!s || s.module !== 'listening') return null;
    const curTestId = (s.testObj && s.testObj.id) || '';
    const curPartIdx = Number(s.partIdx) || 0;
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const part = partObj || parts[curPartIdx] || parts[0];
    if (!part) return null;
    const info = resolvePartAudioSrc(s.testObj, part);
    const pNum = part.partNum || (curPartIdx + 1);
    const hasTranscript = Boolean(part.transcript && String(part.transcript).trim());
    const isExam = s.mode === 'exam';

    // Explicit audio-integrity warning (e.g. C-P0-1 cam21/t4_p2.mp3 byte-identical duplicate of t3_p1.mp3)
    if (info.audioIssue && !info.mounted) {
      const expectedFile = info.expectedFile || info.label || `Part ${pNum} MP3`;
      const relPath = info.relPath || '';
      const actions = [{ action: 'mount', label: '📁 挂载音频文件夹', primary: true }];
      if (hasTranscript) {
        actions.push(
          isExam
            ? { action: 'switch-practice-tts', label: '切练习模式用 TTS 试听', primary: false }
            : { action: 'tts', label: '🔊 用 TTS 朗读本 Part', primary: false }
        );
      }
      const msg = String(info.audioIssue.message || `音频文件异常（${expectedFile}）：检测到与其它套题重复的原声文件，已阻止误播。`);
      return {
        kind: info.audioIssue.kind || 'corrupt-duplicate',
        expectedFile,
        relPath,
        hasTranscript,
        isExam,
        text: msg,
        actions
      };
    }

    const err = s.audioErrorInfo;
    if (!err) return null;
    // Render-level stale guard: never render an error belonging to another test or another part
    if (err.testId && curTestId && err.testId !== curTestId) return null;
    if (typeof err.partIdx === 'number' && err.partIdx !== curPartIdx) return null;

    const expectedFile = info.expectedFile || err.expectedFile || info.label || `Part ${pNum} MP3`;
    const relPath = info.relPath || err.relPath || '';
    const pathNote = (relPath && relPath !== expectedFile) ? `（路径：${relPath}）` : '';

    if (err.kind === 'autoplay') {
      const text = `浏览器拦截了自动播放（${expectedFile}）：请点击手动开始播放。`;
      return {
        kind: 'autoplay',
        expectedFile,
        relPath,
        text,
        actions: [{ action: 'retry', label: '▶ 手动开始播放', primary: true }]
      };
    }

    const actions = [{ action: 'mount', label: '📁 挂载音频文件夹', primary: true }];
    let text = '';
    if (isExam) {
      text = err.kind === 'unmounted'
        ? `当前 Part ${pNum} 未挂载本地音频（${expectedFile}）${pathNote}：全真考场需挂载本地 MP3 文件夹（支持父目录自动识别书号/套题/Part）。`
        : `未能读取当前音频（${expectedFile}）${pathNote}：请点击右侧挂载包含剑桥听力 MP3 的本地文件夹（支持父目录自动识别书号/套题/Part）。`;
      if (err.kind === 'missing') {
        actions.push({ action: 'retry', label: '↻ 重试', primary: false });
      }
      if (hasTranscript) {
        actions.push({ action: 'switch-practice-tts', label: '切练习模式用 TTS 试听', primary: false });
      }
    } else {
      text = hasTranscript
        ? `未能读取当前音频（${expectedFile}）${pathNote}：可一键挂载本地 MP3 文件夹，或用 TTS 朗读本 Part 原文。`
        : `未能读取当前音频（${expectedFile}）${pathNote}：本卷暂未附带听力原文，请挂载本地 MP3 文件夹继续练习。`;
      if (hasTranscript) {
        actions.push({ action: 'tts', label: '🔊 用 TTS 朗读本 Part', primary: false });
      }
      if (err.kind === 'missing') {
        actions.push({ action: 'retry', label: '↻ 重试', primary: false });
      }
    }

    return {
      kind: err.kind || 'missing',
      expectedFile,
      relPath,
      hasTranscript,
      isExam,
      text,
      actions
    };
  }

  function renderListeningAudioErrorHtml(s, partObj) {
    const model = buildListeningAudioErrorModel(s, partObj);
    if (!model) return '';
    const fileChip = model.expectedFile ? `<code class="cd-audio-err-file">${cdEsc(model.expectedFile)}</code>` : '';
    const pathChip = (model.relPath && model.relPath !== model.expectedFile)
      ? ` <span style="opacity:.82;font-size:12px;">(${cdEsc(model.relPath)})</span>`
      : '';
    let bodyLine = '';
    if (model.kind === 'corrupt-duplicate') {
      bodyLine = `⚠️ ${cdEsc(model.text)}`;
    } else if (model.kind === 'autoplay') {
      bodyLine = `⚠️ 浏览器拦截了自动播放 ${fileChip}：请点击按钮手动开始。`;
    } else if (model.isExam) {
      bodyLine = model.kind === 'unmounted'
        ? `⚠️ 当前 Part 未挂载本地音频 ${fileChip}${pathChip}：请挂载本地 MP3 文件夹（自动识别书号 / Test / Part）。`
        : `⚠️ 未能读取音频 ${fileChip}${pathChip}：请挂载本地 MP3 文件夹（支持父目录自动识别书号 / Test / Part）。`;
    } else {
      bodyLine = model.hasTranscript
        ? `⚠️ 未能读取音频 ${fileChip}${pathChip}：请挂载本地 MP3 文件夹，或直接用 TTS 朗读本 Part。`
        : `⚠️ 未能读取音频 ${fileChip}${pathChip}：本卷暂无听力原文，请挂载本地 MP3 文件夹。`;
    }
    const btnsHtml = model.actions.map(a =>
      `<button type="button" class="cd-audio-err-btn${a.primary ? ' is-primary' : ''}" data-cd-err-action="${cdEsc(a.action)}">${cdEsc(a.label)}</button>`
    ).join('');
    return `<div class="cd-audio-err-text">${bodyLine}</div><div class="cd-audio-err-actions">${btnsHtml}</div>`;
  }

  function syncListeningControlsDom() {
    const s = cdState.session;
    const ov = document.getElementById('cd-exam-overlay');
    if (!s || s.module !== 'listening' || !ov) return;
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const part = parts[s.partIdx] || parts[0];
    const audioInfo = resolvePartAudioSrc(s.testObj, part);
    const hasReal = Boolean(audioInfo && audioInfo.src && !audioInfo.audioIssue);
    const isDemoTts = Boolean(audioInfo && audioInfo.isDemoTts && !audioInfo.mounted);
    const isPlaying = Boolean((cdState.audioEl && !cdState.audioEl.paused && cdState.audioEl.src) || s.ttsPlaying);

    const toggleBtn = ov.querySelector('#cd-btn-audio-toggle');
    if (toggleBtn) toggleBtn.textContent = isPlaying ? '⏸ 暂停' : '▶ 播放';

    ov.querySelectorAll('[data-cd-speed]').forEach(btn => {
      btn.classList.toggle('btn-primary', Number(btn.dataset.cdSpeed) === s.listenSpeed);
    });

    const trBtn = ov.querySelector('#cd-btn-transcript');
    if (trBtn) trBtn.textContent = s.showTranscript ? '🙈 隐藏原文' : '📄 查看听力原文';
    const trBox = ov.querySelector('#cd-transcript-box');
    if (trBox) trBox.style.display = s.showTranscript ? 'block' : 'none';

    const errBox = ov.querySelector('#cd-audio-error-box');
    if (errBox) {
      const errHtml = renderListeningAudioErrorHtml(s, part);
      if (errHtml) {
        errBox.innerHTML = errHtml;
        errBox.style.display = 'flex';
      } else if (s.audioErrorMsg) {
        errBox.textContent = `⚠️ ${s.audioErrorMsg}`;
        errBox.style.display = 'flex';
      } else {
        errBox.innerHTML = '';
        errBox.style.display = 'none';
      }
    }

    const transBar = ov.querySelector('#cd-part-transition-bar');
    if (transBar) {
      transBar.textContent = s.partTransitionMsg || '';
      transBar.style.display = s.partTransitionMsg ? 'flex' : 'none';
    }

    const examSlot = ov.querySelector('#cd-exam-audio-slot');
    if (examSlot && s.mode === 'exam') {
      const startBtn = examSlot.querySelector('#cd-btn-audio-start');
      const playingLbl = examSlot.querySelector('#cd-exam-playing-lbl');
      const revLbl = examSlot.querySelector('#cd-exam-review-lbl');
      const skipRevBtn = examSlot.querySelector('#cd-btn-enter-review2m');
      const showStart = s.listenPhase === 'ready' || (s.listenPhase === 'playing' && !isPlaying);
      if (startBtn) {
        const isTtsStart = Boolean((isDemoTts || (s.testObj && s.testObj.isNoteExam)) && !hasReal && part && part.transcript);
        startBtn.style.display = showStart ? 'inline-flex' : 'none';
        startBtn.textContent = isTtsStart
          ? (s.partIdx > 0
            ? `▶ Play Part ${(part && part.partNum) || (s.partIdx + 1)} (Demo TTS)`
            : `▶ Start Listening Audio (Part 1→${parts.length || 4} TTS)`)
          : (s.partIdx > 0
            ? `▶ Resume Part ${(part && part.partNum) || (s.partIdx + 1)}`
            : `▶ Start Listening (Part 1→${parts.length || 4})`);
      }
      if (playingLbl) {
        playingLbl.style.display = (s.listenPhase === 'playing' && isPlaying) ? 'inline-flex' : 'none';
        playingLbl.textContent = `🎧 Part ${(part && part.partNum) || (s.partIdx + 1)}/${parts.length || 4} playing (no pause/seek)`;
      }
      if (revLbl) revLbl.style.display = s.listenPhase === 'review2m' ? 'inline-flex' : 'none';
      if (skipRevBtn) skipRevBtn.style.display = (!hasReal && !isDemoTts && s.listenPhase !== 'review2m' && s.listenPhase !== 'done') ? 'inline-flex' : 'none';
    }

    const ttsBtn = ov.querySelector('#cd-btn-tts-part');
    if (ttsBtn && s.mode === 'exam') {
      if (hasReal || isDemoTts) {
        ttsBtn.style.display = 'none';
      } else {
        ttsBtn.style.display = 'inline-flex';
        const used = Boolean(s.ttsUsedParts && s.ttsUsedParts[s.partIdx]);
        ttsBtn.disabled = Boolean(used || s.ttsPlaying);
        ttsBtn.textContent = s.ttsPlaying
          ? '🔊 Playing TTS...'
          : (used ? '✓ TTS Completed' : '🔊 Offline TTS (Single Pass)');
      }
    }

    updateTimerDom();
  }

  function playListeningTtsSinglePass() {
    const s = cdState.session;
    if (!s || s.module !== 'listening') return;
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const p = parts[s.partIdx];
    if (!p || !p.transcript) return;
    if (s.mode === 'exam' && !s.reportContextReview) {
      if (partHasRealAudio(s, p)) {
        cdToast('当前 Part 已挂载真实 MP3，全真模式请使用官方原声连播');
        return;
      }
      if (s.ttsUsedParts && s.ttsUsedParts[s.partIdx]) {
        cdToast('全真模式每段仅支持单遍朗读，可切换下一 Part 或进入 02:00 检查');
        return;
      }
      const effVolExam = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0;
      const mutedExam = (typeof isMasterMuted === 'function' && isMasterMuted()) || effVolExam <= 0;
      if (mutedExam) {
        cdToast('当前已静音（点击顶栏音量图标可恢复）');
        return;
      }
      if (s.pausedByReload) resumeCdSessionFromReload();
      s.ttsUsedParts[s.partIdx] = true;
      s.listenPhase = 'playing';
      s.ttsPlaying = true;
      s.audioErrorMsg = '';
      s.audioErrorInfo = null;
      syncListeningControlsDom();
      const onTtsFinish = () => {
        if (cdState.session !== s || s.submitted) return;
        s.ttsPlaying = false;
        if (s.partIdx + 1 >= parts.length) {
          enterListeningReview2m(s);
        } else {
          s.listenPhase = 'ready';
          const curNum = p.partNum || (s.partIdx + 1);
          const nextNum = (parts[s.partIdx + 1] && parts[s.partIdx + 1].partNum) || (s.partIdx + 2);
          showPartTransitionBanner(`🎧 Part ${curNum} 单遍朗读完成 → 请切换 Part ${nextNum} 继续或进入 02:00 检查`, 5000);
          syncListeningControlsDom();
        }
      };
      if (typeof speakText === 'function') {
        const ttsRes = speakText(p.transcript, { rate: 1.0, forceTts: true, onEnd: onTtsFinish, onError: onTtsFinish });
        if (ttsRes && ttsRes.ok) {
          const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag() : '';
          cdToast(`🔊 无本地 MP3，已启动单遍语音回退朗读${modeTag}`);
        } else {
          onTtsFinish();
        }
        return;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(p.transcript);
          u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          u.rate = 1.0;
          u.volume = effVolExam;
          u.onend = onTtsFinish;
          u.onerror = onTtsFinish;
          window.speechSynthesis.speak(u);
          cdToast('🔊 无本地 MP3，已启动单遍语音回退朗读');
          return;
        } catch (e) {}
      }
      onTtsFinish();
      return;
    }

    // Practice mode: freely replayable TTS
    if (typeof speakText === 'function') {
      const res = speakText(p.transcript, { rate: s.listenSpeed });
      if (res && res.muted) return;
    } else if (typeof window !== 'undefined' && window.speechSynthesis) {
      const effVolPr = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0;
      if ((typeof isMasterMuted === 'function' && isMasterMuted()) || effVolPr <= 0) {
        cdToast('当前已静音（点击顶栏音量图标可恢复）');
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(p.transcript);
      u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
      u.rate = s.listenSpeed;
      u.volume = effVolPr;
      window.speechSynthesis.speak(u);
    }
    const modeTagPr = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag() : '';
    cdToast(`🔊 正在用语音朗读本段听力原文${modeTagPr}`);
  }

  function setListeningAudioError(s, partIdx, part, kind, info) {
    if (!s || s.module !== 'listening') return;
    const pNum = (part && part.partNum) || (partIdx + 1);
    const expectedFile = (info && (info.expectedFile || info.label)) || `Part ${pNum} MP3`;
    const relPath = (info && info.relPath) || '';
    s.audioErrorInfo = {
      kind,
      testId: (s.testObj && s.testObj.id) || '',
      partIdx,
      partNum: pNum,
      expectedFile,
      relPath
    };
    const model = buildListeningAudioErrorModel(s, part);
    s.audioErrorMsg = model ? model.text : `未能读取音频 (${expectedFile})`;
  }

  function playListeningPart(partIdx) {
    const s = cdState.session;
    if (!s || s.module !== 'listening' || (s.submitted && !s.reportContextReview)) return;
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const part = parts[partIdx];
    if (!part) return;
    if (!cdState.audioEl && typeof document !== 'undefined' && typeof document.createElement === 'function') {
      cdState.audioEl = document.createElement('audio');
      cdState.audioEl.preload = 'auto';
    }
    // Always detach previous listeners, cancel pending next-part timer, and bump monotonic seq
    resetListeningAudioEl({ clearError: true });
    const seq = cdState.audioLoadSeq;
    const sessionRef = s;
    const expectedTestId = (s.testObj && s.testObj.id) || '';
    const isStale = () => (
      seq !== cdState.audioLoadSeq
      || cdState.session !== sessionRef
      || !cdState.session
      || (cdState.session.submitted && !cdState.session.reportContextReview)
      || ((cdState.session.testObj && cdState.session.testObj.id) || '') !== expectedTestId
      || cdState.session.partIdx !== partIdx
    );

    const info = resolvePartAudioSrc(s.testObj, part);
    // Demo TTS mode: cleanly use offline TTS without raising missing-file error
    if (info.isDemoTts && !info.mounted && part.transcript) {
      playListeningTtsSinglePass();
      return;
    }
    // Corrupt-duplicate audio guard (e.g. C21-T4 Part 2): refuse to play wrong track silently!
    if (info.audioIssue && !info.mounted) {
      if (s.listenPhase === 'playing') s.listenPhase = 'ready';
      setListeningAudioError(s, partIdx, part, info.audioIssue.kind || 'corrupt-duplicate', info);
      cdToast(`⚠️ ${info.audioIssue.message || '检测到异常重复音频文件，已阻止误播'}`);
      syncListeningControlsDom();
      return;
    }
    const au = cdState.audioEl;
    if (!info.src || !au) {
      // Never get stuck in 'playing' when no MP3 is mounted
      if (s.listenPhase === 'playing') s.listenPhase = 'ready';
      setListeningAudioError(s, partIdx, part, 'unmounted', info);
      cdToast(`未找到 Part ${part.partNum || (partIdx + 1)} 音频 (${info.expectedFile || 'MP3'})，请点击「📁 挂载音频文件夹」`);
      syncListeningControlsDom();
      return;
    }

    const loadKey = `${expectedTestId}:${partIdx}:${info.src}`;
    cdState.audioLoadedKey = loadKey;
    const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : s.listenVolume;
    s.listenVolume = effVol;
    au.volume = effVol;
    au.muted = (typeof isMasterMuted === 'function' && isMasterMuted()) || effVol <= 0;
    au.playbackRate = (s.mode === 'exam' && !s.reportContextReview) ? 1.0 : s.listenSpeed;

    let errNotified = false;
    const handleMissingFailure = () => {
      if (isStale()) return;
      if (sessionRef.listenPhase === 'playing') sessionRef.listenPhase = 'ready';
      setListeningAudioError(sessionRef, partIdx, part, 'missing', info);
      if (!errNotified) {
        errNotified = true;
        cdToast(`未能读取 ${info.expectedFile || info.label}，请点击提示栏「📁 挂载音频文件夹」`);
      }
      syncListeningControlsDom();
    };

    au.ontimeupdate = () => {
      if (isStale() || !au.duration) return;
      sessionRef.listenProgressPct = Math.min(100, (au.currentTime / au.duration) * 100);
      const fill = document.getElementById('cd-audio-fill');
      const tm = document.getElementById('cd-audio-time');
      if (fill) fill.style.width = sessionRef.listenProgressPct.toFixed(1) + '%';
      if (tm) tm.textContent = `${fmtClock(au.currentTime)} / ${fmtClock(au.duration)}`;
    };
    au.onerror = () => {
      handleMissingFailure();
    };
    au.onended = () => {
      if (isStale()) return;
      const cur = sessionRef;
      if (cur.mode === 'exam' && !cur.submitted) {
        if (cur.partIdx + 1 < parts.length) {
          saveZoneHighlightsToCache();
          const prevNum = (parts[cur.partIdx] && parts[cur.partIdx].partNum) || (cur.partIdx + 1);
          cur.partIdx++;
          const nextIdx = cur.partIdx;
          const nextP = parts[nextIdx];
          const nextNum = (nextP && nextP.partNum) || (nextIdx + 1);
          const firstG = (nextP && nextP.groups && nextP.groups[0]) || null;
          if (firstG && firstG.range) cur.activeQ = firstG.range[0];
          cur.audioErrorMsg = '';
          cur.audioErrorInfo = null;
          cur.listenProgressPct = 0;
          cur.partTransitionMsg = `🎧 Part ${prevNum} 播放完毕 → 已切换至 Part ${nextNum}${firstG && firstG.range ? ` (Questions ${firstG.range[0]}–${firstG.range[1]})` : ''}`;
          renderExamOverlay();
          if (cdState.autoNextPartTimer) clearTimeout(cdState.autoNextPartTimer);
          cdState.autoNextPartTimer = setTimeout(() => {
            cdState.autoNextPartTimer = null;
            if (cdState.session !== cur || cur.submitted || cur.partIdx !== nextIdx) return;
            playListeningPart(nextIdx);
          }, 800);
        } else {
          enterListeningReview2m(cur);
        }
      } else {
        syncListeningControlsDom();
      }
    };

    au.src = info.src;
    s.listenPhase = 'playing';
    const playPromise = typeof au.play === 'function' ? au.play() : null;
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(() => {
        if (isStale()) return;
        sessionRef.audioErrorMsg = '';
        sessionRef.audioErrorInfo = null;
        syncListeningControlsDom();
      }).catch(err => {
        if (isStale()) return;
        const errName = (err && err.name) || '';
        if (errName === 'AbortError') return;
        if (errName === 'NotAllowedError') {
          if (sessionRef.listenPhase === 'playing') sessionRef.listenPhase = 'ready';
          setListeningAudioError(sessionRef, partIdx, part, 'autoplay', info);
          syncListeningControlsDom();
          return;
        }
        handleMissingFailure();
      });
    }
    syncListeningControlsDom();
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

  const CD_ASR_FATAL_ERRORS = new Set(['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

  function setCdAsrState(s, slotKey, status, errorCode) {
    if (!s || !slotKey) return;
    if (!s.speakingAsrStatus) s.speakingAsrStatus = {};
    if (!s.speakingAsrErrorCode) s.speakingAsrErrorCode = {};
    s.speakingAsrStatus[slotKey] = status || 'idle';
    s.speakingAsrErrorCode[slotKey] = errorCode || '';
  }

  function getCdAsrState(s, slotKey) {
    if (!s || !slotKey) return { status: 'idle', errorCode: '' };
    return {
      status: (s.speakingAsrStatus && s.speakingAsrStatus[slotKey]) || 'idle',
      errorCode: (s.speakingAsrErrorCode && s.speakingAsrErrorCode[slotKey]) || ''
    };
  }

  function buildCdAsrHintInfo(status, errorCode, isRec, hasText) {
    if (status === 'local-asr-armed') {
      if (!isRec) return null;
      return {
        tone: 'live',
        badge: '本地离线 ASR 就绪',
        text: '正在录制 16kHz 原声，停止后将自动通过局域网本地 ASR 生成原声逐字稿（保留 um/uh 与停顿）。'
      };
    }
    if (status === 'local-asr-loading') {
      return {
        tone: 'live',
        badge: '本地转写中',
        text: '正在调用本地离线 ASR 生成原声逐字稿…'
      };
    }
    if (status === 'local-asr-ok') {
      if (isRec || !hasText) return null;
      return {
        tone: 'good',
        badge: '本地离线逐字稿',
        text: '已由本地离线 ASR 忠实还原原声逐字稿（保留 um/uh 与停顿）。'
      };
    }
    if (status === 'local-asr-offline') {
      if (hasText && !isRec) return null;
      return {
        tone: 'info',
        badge: '本地离线转写未就绪',
        text: `本地离线转写未就绪（.wav 原声已完整保存，可试听或交卷供 AI 考官盲听）。如需本地核对，可${cdGetAsrFallbackHint()}或粘贴英文文本。`
      };
    }
    if (hasText && !isRec) return null;
    const asrFallback = cdGetAsrFallbackHint();
    switch (status) {
      case 'network':
        return {
          tone: 'info',
          badge: '离线/网络受限',
          text: isRec
            ? '浏览器实时转写未连上语音服务，.wav 原声正常录制中。'
            : `浏览器实时转写未连上语音服务（.wav 原声已完整录制，AI 考官会直接盲听原声）。如需本地核对，可聚焦下方输入框，${asrFallback}或粘贴英文文本。`
        };
      case 'denied':
        return {
          tone: 'warn',
          badge: '转写权限受限',
          text: isRec
            ? '浏览器未开放实时转写权限，.wav 原声正常录制中。'
            : `浏览器未开放实时转写权限（.wav 原声已完整录制，AI 考官会直接盲听原声）。如需本地核对，可${asrFallback}或粘贴英文文本。`
        };
      case 'unsupported':
        return {
          tone: 'info',
          badge: '无实时转写',
          text: isRec
            ? '当前浏览器不支持实时转写，.wav 原声正常录制中。'
            : `当前浏览器不支持实时转写（.wav 原声录制与 AI 考官盲听不受影响）。如需本地核对，可${asrFallback}或粘贴英文文本。`
        };
      case 'no-speech':
        if (isRec) return null;
        return {
          tone: 'info',
          badge: '未捕获到文本',
          text: `本次未捕获到实时转写（.wav 原声已保存，可试听后交卷供 AI 考官盲听）。如需本地核对，可${asrFallback}或粘贴英文文本。`
        };
      case 'error':
        return {
          tone: 'warn',
          badge: '实时转写中断',
          text: isRec
            ? `浏览器实时转写中断${errorCode ? `（${errorCode}）` : ''}，.wav 原声正常录制中。`
            : `浏览器实时转写中断${errorCode ? `（${errorCode}）` : ''}（.wav 原声已保存，AI 考官会直接盲听）。如需本地核对，可${asrFallback}或粘贴英文文本。`
        };
      case 'listening':
        if (!isRec) return null;
        return {
          tone: 'live',
          badge: '实时转写中',
          text: '正在后台尝试实时转写（受网络环境影响，不影响 .wav 原声录制）。'
        };
      default:
        return null;
    }
  }

  function renderCdAsrHintHtml(status, errorCode, isRec, hasText) {
    const info = buildCdAsrHintInfo(status, errorCode, isRec, hasText);
    if (!info) return '<div class="sp-asr-hint" id="cd-sp-asr-hint" hidden></div>';
    return `<div class="sp-asr-hint is-${cdEsc(info.tone)}" id="cd-sp-asr-hint"><span class="sp-asr-pill">${cdEsc(info.badge)}</span><span class="sp-asr-text">${cdEsc(info.text)}</span></div>`;
  }

  function updateCdAsrHintDom(s, slotKey, isRec) {
    const el = document.getElementById('cd-sp-asr-hint');
    if (!el || !s || cdState.session !== s) return;
    if (s.module === 'speaking' && slotKey) {
      const activeInfo = getSpeakingPromptInfo(s);
      if (!activeInfo || activeInfo.slotKey !== slotKey) return;
    }
    const st = getCdAsrState(s, slotKey);
    const hasText = Boolean(s.speakingTranscripts && String(s.speakingTranscripts[slotKey] || '').trim());
    const info = buildCdAsrHintInfo(st.status, st.errorCode, isRec, hasText);
    if (!info) {
      el.className = 'sp-asr-hint';
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.className = `sp-asr-hint is-${info.tone}`;
    el.hidden = false;
    el.innerHTML = `<span class="sp-asr-pill">${cdEsc(info.badge)}</span><span class="sp-asr-text">${cdEsc(info.text)}</span>`;
  }

  function stopSpeakingRecorder(silent) {
    if (cdState.spRecTimer) { clearInterval(cdState.spRecTimer); cdState.spRecTimer = null; }
    if (!silent && typeof cdState.spAsrFlush === 'function') {
      try { cdState.spAsrFlush(); } catch (e) {}
    }
    if (typeof cdState.spAsrCancel === 'function') {
      try { cdState.spAsrCancel(); } catch (e) {}
    }
    cdState.spAsrFlush = null;
    cdState.spAsrCancel = null;
    if (cdState.spRecognition) {
      try {
        cdState.spRecognition.onresult = null;
        cdState.spRecognition.onerror = null;
        cdState.spRecognition.onend = null;
        cdState.spRecognition.stop();
      } catch (e) {}
      cdState.spRecognition = null;
    }
    if (!silent && cdState.session && cdState.spAsrSlotKey) {
      const s = cdState.session;
      const sk = cdState.spAsrSlotKey;
      const trVal = String((s.speakingTranscripts && s.speakingTranscripts[sk]) || '').trim();
      if (trVal) setCdAsrState(s, sk, 'ok', '');
      else {
        const cur = getCdAsrState(s, sk);
        if (cur.status === 'listening') setCdAsrState(s, sk, 'no-speech', 'no-speech');
      }
    }
    cdState.spAsrSlotKey = null;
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
    if (s.speakingAsrStatus && Object.prototype.hasOwnProperty.call(s.speakingAsrStatus, slotKey)) {
      delete s.speakingAsrStatus[slotKey];
    }
    if (s.speakingAsrErrorCode && Object.prototype.hasOwnProperty.call(s.speakingAsrErrorCode, slotKey)) {
      delete s.speakingAsrErrorCode[slotKey];
    }
    if (s.speakingAsrMetrics && Object.prototype.hasOwnProperty.call(s.speakingAsrMetrics, slotKey)) {
      delete s.speakingAsrMetrics[slotKey];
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
          // V26.4 Local LAN Verbatim Offline ASR (POST /api/speaking/asr) when configured
          const canLocalCdAsr = Boolean(
            typeof window !== 'undefined' &&
            typeof window.isLocalSpeechAssessAvailable === 'function' &&
            window.isLocalSpeechAssessAvailable() &&
            typeof window.transcribeSpeakingAudioViaLan === 'function'
          );
          if (canLocalCdAsr) {
            const accent = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
            const durSnap = cdState.spRecSec;
            setCdAsrState(s, slotKey, 'local-asr-loading', '');
            const wavConvP = (typeof window.convertAudioBlobToWav16k === 'function')
              ? Promise.resolve(window.convertAudioBlobToWav16k(blob)).catch(() => ({ blob, converted: false }))
              : Promise.resolve({ blob, converted: /wav/i.test(String((blob && blob.type) || '')) });
            wavConvP
              .then(conv => {
                if (cdState.session !== s || !s.speakingBlobs || s.speakingBlobs[slotKey] !== blob) return null;
                const wavBlob = (conv && conv.blob) || blob;
                const isWav = Boolean(
                  (conv && conv.converted) ||
                  /wav/i.test(String((wavBlob && wavBlob.type) || (blob && blob.type) || ''))
                );
                if (!isWav) {
                  return { ok: false, skippedNonWav: true, status: 0, error: 'non_wav_decode_failed' };
                }
                return window.transcribeSpeakingAudioViaLan(wavBlob, { accent, preserveDisfluencies: true });
              })
              .then(asrRes => {
                if (!asrRes || cdState.session !== s || !s.speakingBlobs || s.speakingBlobs[slotKey] !== blob) return;
                const activeInfo = getSpeakingPromptInfo(s);
                const isActiveSlot = Boolean(activeInfo && activeInfo.slotKey === slotKey);
                if (asrRes && asrRes.ok) {
                  const metrics = typeof window.computeVerbatimAsrMetrics === 'function'
                    ? window.computeVerbatimAsrMetrics(asrRes, durSnap)
                    : { verbatimTranscript: String(asrRes.verbatimTranscript || asrRes.transcript || '').trim() };
                  const verbatim = metrics ? metrics.verbatimTranscript : '';
                  if (verbatim) {
                    s.speakingTranscripts[slotKey] = verbatim;
                    if (!s.speakingAsrMetrics) s.speakingAsrMetrics = {};
                    s.speakingAsrMetrics[slotKey] = metrics;
                    setCdAsrState(s, slotKey, 'local-asr-ok', '');
                    triggerCdSnapSave();
                    if (isActiveSlot) {
                      const ta = document.getElementById('cd-sp-transcript');
                      if (ta && document.activeElement !== ta) ta.value = verbatim;
                      renderExamOverlay();
                    }
                    return;
                  }
                }
                const curTxt = String((s.speakingTranscripts && s.speakingTranscripts[slotKey]) || '').trim();
                const isWorkerOffline = Boolean(
                  !asrRes.ok && (
                    asrRes.skippedNonWav ||
                    asrRes.status === 503 ||
                    asrRes.offline ||
                    asrRes.unavailable ||
                    /503|unavailable|offline|non_wav/i.test(String(asrRes.error || asrRes.reason || ''))
                  )
                );
                setCdAsrState(
                  s,
                  slotKey,
                  curTxt ? 'ok' : (isWorkerOffline ? 'local-asr-offline' : 'no-speech'),
                  curTxt ? '' : (isWorkerOffline ? 'local-asr-unavailable' : 'no-speech')
                );
                if (isActiveSlot) updateCdAsrHintDom(s, slotKey, false);
              })
              .catch(() => {
                if (cdState.session !== s || !s.speakingBlobs || s.speakingBlobs[slotKey] !== blob) return;
                const activeInfo = getSpeakingPromptInfo(s);
                const isActiveSlot = Boolean(activeInfo && activeInfo.slotKey === slotKey);
                const curTxt = String((s.speakingTranscripts && s.speakingTranscripts[slotKey]) || '').trim();
                setCdAsrState(s, slotKey, curTxt ? 'ok' : 'local-asr-offline', curTxt ? '' : 'local-asr-unavailable');
                if (isActiveSlot) updateCdAsrHintDom(s, slotKey, false);
              });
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
      // Optional local LAN offline ASR (preferred when configured) or Web Speech API fallback
      cdState.spAsrSlotKey = slotKey;
      const cdUseLocalAsr = Boolean(
        typeof window !== 'undefined' &&
        typeof window.isLocalSpeechAssessAvailable === 'function' &&
        window.isLocalSpeechAssessAvailable()
      );
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (cdUseLocalAsr) {
        setCdAsrState(s, slotKey, 'local-asr-armed', '');
      } else if (!SR) {
        setCdAsrState(s, slotKey, 'unsupported', 'unsupported');
      } else {
        try {
          const rec = new SR();
          let fin = '';
          let lastInterim = '';
          let fatalStopped = false;
          let restartCount = 0;
          let restartTimer = null;
          let gotResult = false;
          const commitCdMerged = finalizeInterim => {
            if (finalizeInterim && lastInterim.trim()) {
              fin = [fin, lastInterim.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
              lastInterim = '';
            }
            const merged = [fin, lastInterim.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
            if (merged) {
              s.speakingTranscripts[slotKey] = merged;
              const ta = document.getElementById('cd-sp-transcript');
              if (ta && document.activeElement !== ta) ta.value = merged;
              triggerCdSnapSave();
            }
            return merged;
          };
          cdState.spAsrFlush = () => {
            if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
            return commitCdMerged(true);
          };
          cdState.spAsrCancel = () => {
            fatalStopped = true;
            if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
          };
          rec.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = ev => {
            if (cdState.spRecognition !== rec) return;
            let inter = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const t = ev.results[i][0] ? ev.results[i][0].transcript : '';
              if (ev.results[i].isFinal) fin = [fin, t.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
              else inter += t;
            }
            lastInterim = inter.trim();
            const merged = commitCdMerged(false);
            if (merged) {
              gotResult = true;
              if (getCdAsrState(s, slotKey).status !== 'ok') {
                setCdAsrState(s, slotKey, 'ok', '');
                updateCdAsrHintDom(s, slotKey, true);
              }
            }
          };
          rec.onerror = ev => {
            if (cdState.spRecognition !== rec) return;
            const code = String((ev && ev.error) || 'error').toLowerCase();
            if (code === 'aborted') {
              if (!cdState.spMediaRecorder || cdState.spMediaRecorder.state !== 'recording') return;
              fatalStopped = true;
              if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
              if (!gotResult) { setCdAsrState(s, slotKey, 'error', 'aborted'); updateCdAsrHintDom(s, slotKey, true); }
              return;
            }
            if (code === 'no-speech') {
              if (!gotResult && getCdAsrState(s, slotKey).status !== 'ok') setCdAsrState(s, slotKey, 'no-speech', 'no-speech');
              return;
            }
            fatalStopped = true;
            if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
            const nextStatus = code === 'network'
              ? 'network'
              : ((code === 'not-allowed' || code === 'service-not-allowed') ? 'denied' : 'error');
            setCdAsrState(s, slotKey, nextStatus, code);
            updateCdAsrHintDom(s, slotKey, true);
          };
          rec.onend = () => {
            commitCdMerged(true);
            const stillRec = Boolean(cdState.spMediaRecorder && cdState.spMediaRecorder.state === 'recording');
            if (!stillRec || cdState.spRecognition !== rec || fatalStopped) return;
            const curCode = getCdAsrState(s, slotKey).errorCode;
            if (CD_ASR_FATAL_ERRORS.has(curCode) || restartCount >= 6) {
              fatalStopped = true;
              return;
            }
            restartCount += 1;
            if (restartTimer) clearTimeout(restartTimer);
            restartTimer = setTimeout(() => {
              restartTimer = null;
              const activeRec = Boolean(cdState.spMediaRecorder && cdState.spMediaRecorder.state === 'recording');
              if (activeRec && cdState.spRecognition === rec && !fatalStopped) {
                try { rec.start(); } catch (e) { fatalStopped = true; }
              }
            }, 250);
          };
          cdState.spRecognition = rec;
          setCdAsrState(s, slotKey, 'listening', '');
          rec.start();
        } catch (e) {
          cdState.spRecognition = null;
          setCdAsrState(s, slotKey, 'error', (e && e.name) || 'start-failed');
        }
      }
      renderExamOverlay();
    } catch (e) {
      if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (err) {} }
      s.audioErrorMsg = '无法访问麦克风，已切换为「计时 + 文字转写」模式；请检查浏览器麦克风权限或安全连接设置';
      cdToast(s.audioErrorMsg);
      startSpeakingTimerOnly(slotKey);
    }
  }

  // ---- Note-Exam Lossless Writeback to noteMemory + Activity + SRS ----
  function writeBackNoteExamMemory(s) {
    if (!s || !s.testObj || !s.testObj.isNoteExam) return;
    const meta = s.testObj.noteMeta || {};
    const data = typeof getMergedData === 'function' ? getMergedData() : { noteMemory: {} };
    const today = cdToday();
    const nowIso = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString();
    const durationSec = (s.report && s.report.durationSec) || Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));

    const saveAttemptForNote = (noteId, attemptObj, scoreVal, extraPatch) => {
      if (!noteId) return;
      if (typeof recordNoteAttempt === 'function') {
        recordNoteAttempt(noteId, attemptObj, { score: scoreVal });
        if (extraPatch && typeof updateNoteMemory === 'function') updateNoteMemory(noteId, extraPatch);
      } else if (typeof updateNoteMemory === 'function') {
        const prev = (data.noteMemory && data.noteMemory[noteId]) || {};
        updateNoteMemory(noteId, {
          reviewCount: (Number(prev.reviewCount) || 0) + 1,
          bestScore: Math.max(Number(prev.bestScore) || 0, Number(scoreVal) || 0),
          lastAttempt: attemptObj,
          ...(extraPatch || {})
        });
      }
    };

    if (s.module === 'reading' || s.module === 'listening') {
      const qMeta = meta.qMetaByNum || {};
      const rows = (s.report && Array.isArray(s.report.rows)) ? s.report.rows : [];
      const rowByQ = {};
      rows.forEach(r => { rowByQ[r.q] = r; });

      // Partial-grading protection: when multiple notes are bundled, only grade & record notes with answers (or active part)
      const allNoteIds = Array.from(new Set(Object.values(qMeta).map(m => m && m.noteId).filter(Boolean)));
      const answeredNoteIds = new Set();
      Object.keys(qMeta).forEach(qStr => {
        if (String(s.answers[qStr] || '').trim()) {
          if (qMeta[qStr] && qMeta[qStr].noteId) answeredNoteIds.add(qMeta[qStr].noteId);
        }
      });
      const activeNote = meta.notesByPart && meta.notesByPart[s.partIdx];
      const gradedNoteIds = allNoteIds.length <= 1
        ? new Set(allNoteIds)
        : (answeredNoteIds.size > 0 ? answeredNoteIds : new Set(activeNote && activeNote.id ? [activeNote.id] : allNoteIds.slice(0, 1)));
      s.noteGradedIds = Array.from(gradedNoteIds);

      const perNote = {};
      let totalG = 0;
      let rightG = 0;
      Object.keys(qMeta).forEach(qStr => {
        const qm = qMeta[qStr];
        if (!qm || !qm.noteId || !gradedNoteIds.has(qm.noteId)) return;
        if (!perNote[qm.noteId]) perNote[qm.noteId] = { total: 0, right: 0, typos: [], userAnswers: {} };
        const userVal = String(s.answers[qStr] || '').trim();
        if (qm.legacyKey) perNote[qm.noteId].userAnswers[qm.legacyKey] = userVal;
        perNote[qm.noteId].userAnswers[qStr] = userVal;
        if (qm.kind === 'translation') return;
        const row = rowByQ[Number(qStr)];
        const isOk = Boolean(row && row.correct);
        perNote[qm.noteId].total++;
        totalG++;
        if (isOk) {
          perNote[qm.noteId].right++;
          rightG++;
        }
        if (s.module === 'listening' && qm.kind === 'blank') {
          const primaryAns = String(qm.answer || '').replace(/\([^)]*\)/g, '').split('/')[0].trim() || String(qm.answer || '').trim();
          if (primaryAns && typeof setSrsRating === 'function') {
            const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
              ? window.resolveWordMeaningQuick('listening', primaryAns, { asyncBackfill: true, merged: data })
              : (typeof getWordMeaning === 'function' ? (getWordMeaning('listening', primaryAns) || '') : '');
            setSrsRating('listening', primaryAns, resolvedM || '', isOk ? 3 : 1, false, isOk, isOk ? '' : userVal);
          }
          if (!isOk) perNote[qm.noteId].typos.push({ expected: qm.answer, got: userVal || '(未填)' });
        } else if (s.module === 'reading' && qm.kind === 'gap' && !isOk) {
          const primaryAns = String(qm.answer || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
          if (primaryAns && /[a-zA-Z]{2,}/.test(primaryAns) && typeof setSrsRating === 'function') {
            const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
              ? window.resolveWordMeaningQuick('reading', primaryAns, { asyncBackfill: true, merged: data })
              : (typeof getWordMeaning === 'function' ? (getWordMeaning('reading', primaryAns) || '') : '');
            setSrsRating('reading', primaryAns, resolvedM || '', 1, false, false, userVal);
          }
        }
      });

      Object.keys(perNote).forEach(nid => {
        const pn = perNote[nid];
        const pct = pn.total ? Math.round((pn.right / pn.total) * 100) : 100;
        const attemptObj = {
          date: today,
          ts: nowIso,
          mode: meta.scope || 'single',
          correct: pn.right,
          total: pn.total,
          accuracy: pct,
          durationSec,
          userAnswers: pn.userAnswers,
          ...(s.module === 'listening' ? { typos: pn.typos } : {})
        };
        saveAttemptForNote(nid, attemptObj, pct);
      });
      const overallAcc = totalG ? Math.round((rightG / totalG) * 100) : 100;
      if (typeof recordTodayActivity === 'function') {
        recordTodayActivity(overallAcc >= 70, s.module, Math.max(1, Math.round(durationSec / 60)), { examDone: true });
      }
    } else if (s.module === 'writing') {
      if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
      const tasks = getCdWritingTasksList(s);
      const activeKey = s.writingTask || 'task1';
      const activeTask = tasks.find(t => t.key === activeKey) || tasks[0];
      const targets = tasks.filter(t => String(s.writingDrafts[t.key] || '').trim().length > 0);
      if (!targets.length && activeTask) targets.push(activeTask);
      targets.forEach(t => {
        const draftText = String(s.writingDrafts[t.key] || '').trim();
        const wc = cdWords(draftText);
        const prevMem = (data.noteMemory && data.noteMemory[t.noteId]) || {};
        const prevTxt = (prevMem.lastAttempt && prevMem.lastAttempt.text) ? String(prevMem.lastAttempt.text) : '';
        if (t === activeTask) {
          s.prevWritingText = (prevTxt && prevTxt !== draftText) ? prevTxt : '';
        }
        const nextBestWc = Math.max(Number(prevMem.bestWordCount) || 0, wc);
        const attemptObj = {
          date: today,
          ts: nowIso,
          mode: meta.scope || 'single',
          taskType: t.taskType || 'Writing',
          wordCount: wc,
          wordTarget: t.minWords || 250,
          durationSec,
          prompt: t.prompt || '',
          text: draftText
        };
        saveAttemptForNote(t.noteId, attemptObj, wc, { bestWordCount: nextBestWc });
      });
      const totalWc = targets.reduce((acc, t) => acc + cdWords(s.writingDrafts[t.key] || ''), 0);
      if (typeof recordTodayActivity === 'function') {
        recordTodayActivity(totalWc > 0, 'writing', Math.max(1, Math.round(durationSec / 60)), { examDone: true });
      }
    } else if (s.module === 'speaking') {
      const cardsByPart = meta.speakingCardsByPart || {};
      const band = (s.report && typeof s.report.band === 'number') ? s.report.band : 6.5;
      Object.keys(cardsByPart).forEach(pNumStr => {
        const card = cardsByPart[pNumStr];
        if (!card || !card.id) return;
        const pNum = Number(pNumStr);
        const pref = pNum === 2 ? 'P2' : `P${pNum}-`;
        const trEntries = Object.entries(s.speakingTranscripts || {}).filter(([k, v]) => (k === pref || k.startsWith(pref)) && String(v || '').trim());
        const combinedTr = trEntries.map(([, v]) => String(v).trim()).join('\n');
        const hasDur = Object.keys(s.speakingDurations || {}).some(k => k === pref || k.startsWith(pref));
        if (!combinedTr && !hasDur && pNum !== s.speakingPart) return;
        const attemptObj = {
          date: today,
          ts: nowIso,
          part: card.part || `Part ${pNum}`,
          prepNotes: pNum === 2 ? (s.speakingPrepNote || '') : '',
          transcript: combinedTr,
          durationSec,
          scores: { ...(s.report && s.report.subScores ? s.report.subScores : {}), overall: band }
        };
        saveAttemptForNote(card.id, attemptObj, band);
      });
      if (typeof recordTodayActivity === 'function') {
        recordTodayActivity(true, 'speaking', 3, { examDone: true });
      }
    }

    if (typeof renderSidebar === 'function' && typeof getMergedData === 'function') {
      renderSidebar(getMergedData());
    }
  }

  function getNoteExamTargetIds(s) {
    if (!s || !s.testObj || !s.testObj.isNoteExam) return [];
    const meta = s.testObj.noteMeta || {};
    if (s.module === 'writing') {
      const ids = getWritingReportTasks(s).map(t => t && t.noteId).filter(Boolean);
      if (ids.length) return Array.from(new Set(ids));
      const active = getActiveWritingTaskObj(s);
      if (active && active.noteId) return [active.noteId];
      return Array.isArray(s.testObj.noteIds) ? s.testObj.noteIds.slice(0, 1) : [];
    }
    if (s.module === 'speaking') {
      const cardsByPart = meta.speakingCardsByPart || {};
      const answeredIds = [];
      Object.keys(cardsByPart).forEach(pNumStr => {
        const card = cardsByPart[pNumStr];
        if (!card || !card.id) return;
        const pNum = Number(pNumStr);
        const pref = pNum === 2 ? 'P2' : `P${pNum}-`;
        const hasTr = Object.entries(s.speakingTranscripts || {}).some(([k, v]) => (k === pref || k.startsWith(pref)) && String(v || '').trim());
        const hasDur = Object.keys(s.speakingDurations || {}).some(k => k === pref || k.startsWith(pref));
        const hasBlob = Object.keys(s.speakingBlobs || {}).some(k => k === pref || k.startsWith(pref));
        if (hasTr || hasDur || hasBlob) answeredIds.push(card.id);
      });
      if (answeredIds.length) return Array.from(new Set(answeredIds));
      const activeCard = cardsByPart[s.speakingPart] || Object.values(cardsByPart).find(Boolean);
      if (activeCard && activeCard.id) return [activeCard.id];
      return Array.isArray(s.testObj.noteIds) ? s.testObj.noteIds.slice(0, 1) : [];
    }
    if (Array.isArray(s.noteGradedIds) && s.noteGradedIds.length) return Array.from(new Set(s.noteGradedIds));
    return Array.isArray(s.testObj.noteIds) ? s.testObj.noteIds.slice() : [];
  }

  function writeBackNoteExamFeedbackToMemory(s, opts) {
    if (!s || !s.testObj || !s.testObj.isNoteExam) return [];
    if (typeof updateNoteMemory !== 'function') return [];
    const o = (opts && typeof opts === 'object') ? opts : {};
    const targetIds = getNoteExamTargetIds(s);
    if (!targetIds.length) return [];
    const data = typeof getMergedData === 'function' ? getMergedData() : { noteMemory: {} };
    const nowIso = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString();
    const today = cdToday();
    const subScores = (s.report && s.report.subScores && typeof s.report.subScores === 'object') ? { ...s.report.subScores } : {};
    const ai = o.aiData || null;
    const overallBand = (ai && typeof ai.band === 'number')
      ? ai.band
      : (s.report && typeof s.report.band === 'number' ? s.report.band : null);
    const mergedScores = { ...subScores, ...((ai && ai.criteria) || {}) };
    if (typeof overallBand === 'number') mergedScores.overall = overallBand;

    targetIds.forEach(nid => {
      const prev = (data.noteMemory && data.noteMemory[nid]) || {};
      const prevAttempt = (prev.lastAttempt && typeof prev.lastAttempt === 'object') ? { ...prev.lastAttempt } : null;
      const patch = {};
      if (ai) {
        patch.examinerFeedback = {
          source: ai.source || 'CD-IELTS AI 考官精批',
          modHint: s.module,
          overall: overallBand,
          ...mergedScores,
          scores: { ...mergedScores },
          summary: ai.feedback || '',
          ...(ai.verbatimTranscript ? { verbatimTranscript: ai.verbatimTranscript } : {}),
          strengths: Array.isArray(ai.strengths) ? ai.strengths.slice() : [],
          improvements: Array.isArray(ai.weaknesses) ? ai.weaknesses.slice() : [],
          upgradedAnswer: ai.revisedEssay || '',
          updatedAt: ai.updatedAt || nowIso
        };
      } else if (prev.examinerFeedback && typeof prev.examinerFeedback === 'object') {
        patch.examinerFeedback = {
          ...prev.examinerFeedback,
          modHint: prev.examinerFeedback.modHint || s.module,
          overall: overallBand != null ? overallBand : prev.examinerFeedback.overall,
          ...mergedScores,
          scores: { ...(prev.examinerFeedback.scores || {}), ...mergedScores },
          updatedAt: nowIso
        };
      }
      const nextAttempt = prevAttempt ? { ...prevAttempt } : { date: today, ts: nowIso };
      nextAttempt.scores = { ...(nextAttempt.scores || {}), ...mergedScores };
      if (typeof overallBand === 'number') nextAttempt.band = overallBand;
      patch.lastAttempt = nextAttempt;
      if (s.module === 'speaking' && typeof overallBand === 'number') {
        patch.bestScore = Math.max(Number(prev.bestScore) || 0, overallBand);
      }
      updateNoteMemory(nid, patch);
    });
    return targetIds;
  }

  // ---- Submit & Post-Exam Report ----
  function submitCurrentModule() {
    const s = cdState.session;
    if (!s || s.submitted) return;
    saveZoneHighlightsToCache();
    stopExamTimersAndAudio();
    s.pausedByReload = false;
    s.submitted = true;
    const durationSec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
    if (s.module === 'listening' || s.module === 'reading') {
      const graded = gradeObjectiveModule(s.module, s.sectionData, s.answers);
      s.report = { ...graded, durationSec };
    } else if (s.module === 'writing') {
      const wc1 = cdWords(s.writingDrafts.task1);
      const wc2 = cdWords(s.writingDrafts.task2);
      const { items: taskStats, totalWords } = buildWritingTaskWordCounts(s);
      const taskWordCounts = {};
      taskStats.forEach(it => { taskWordCounts[it.key] = it.wc; });
      s.report = {
        durationSec,
        wc1,
        wc2,
        totalWords,
        taskWordCounts,
        subScores: { tr: 6.5, cc: 6.5, lr: 6.5, gra: 6.5 },
        band: 6.5
      };
    } else {
      s.report = { durationSec, subScores: { fc: 6.5, lr: 6.5, gra: 6.5, pr: 6.5 }, band: 6.5 };
    }
    if (!s.attemptId) {
      s.attemptId = `MOCK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
    s.syncedToPlan = false;
    s.autoSaved = true;
    if (s.testObj && s.testObj.isNoteExam) {
      writeBackNoteExamMemory(s);
    } else {
      const autoRec = makeAttemptRecord(s, s.report.band, { syncedToPlan: false });
      cdSaveAttempt(autoRec, false);
    }
    renderExamOverlay();
    triggerCdSnapSaveImmediate();
  }

  function buildAiGradingBundle(s) {
    if (s.module === 'writing') {
      const w = s.sectionData || {};
      if (isWritingNoteTasksMode(s)) {
        const { items } = buildWritingTaskWordCounts(s);
        const taskBlocks = items.flatMap(it => [
          `=== ${it.taskType || it.key.toUpperCase()}${it.title && it.title !== it.taskType ? ` · ${it.title}` : ''} (Word count: ${it.wc} / min ${it.minWords}) ===`,
          `Prompt: ${it.prompt || ''}`,
          it.chartDataSummary ? `Chart Data Summary: ${it.chartDataSummary}` : '',
          `Candidate Response:\n${it.text || '(未作答)'}`,
          ''
        ]);
        return [
          `请作为官方雅思 Academic 写作考官，严格按照 TR/TA、CC、LR、GRA 四项官方评分标准，为以下 ${s.testObj.title} 写作作答打分（0.5 步进）并给出逐句升格建议：`,
          '',
          ...taskBlocks,
          '请返回以下标准 UTF-8 JSON（可直接粘贴回 CD-IELTS 报告页「📥 导入 AI 批改 JSON」）：',
          '```json',
          '{',
          '  "source": "Antigravity Examiner",',
          '  "overall": 7.0,',
          '  "tr": 7.0,',
          '  "cc": 7.0,',
          '  "lr": 7.5,',
          '  "gra": 7.0,',
          '  "summary": "一句核心总评（核心表现与冲 7.5/8.0 最大瓶颈）",',
          '  "strengths": ["亮点 1", "亮点 2"],',
          '  "weaknesses": ["核心扣分点 1"],',
          '  "improvements": ["最关键提分动作 1（含具体高分改写对照句）"],',
          '  "revisedEssay": "Band 7.5–8.0+ upgraded model essay or paragraph rewrite."',
          '}',
          '```'
        ].filter(x => x !== '').join('\n');
      }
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
    const writingNoteMode = s.module === 'writing' && isWritingNoteTasksMode(s);
    const writingStats = writingNoteMode ? buildWritingTaskWordCounts(s) : null;
    const rec = {
      id: recId,
      testId: s.testObj.id,
      testTitle: s.testObj.title || s.testObj.id || '',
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
      essayWordCount: s.module === 'writing'
        ? (writingStats ? writingStats.totalWords : ((r.wc1 || 0) + (r.wc2 || 0)))
        : 0,
      notes: s.module === 'writing'
        ? (writingStats ? writingStats.items.map(it => `${it.shortLabel}:${it.wc}w`).join(' ') : `T1:${r.wc1 || 0}w T2:${r.wc2 || 0}w`)
        : '',
      syncedToPlan: xo.syncedToPlan !== undefined ? Boolean(xo.syncedToPlan) : Boolean(s.syncedToPlan),
      srsAdded: Boolean(s.srsAdded),
      noteSavedId: s.noteSavedId || ''
    };
    if ((s.module === 'writing' || s.module === 'speaking') && r.subScores && typeof r.subScores === 'object') {
      rec.subScores = { ...r.subScores };
    }
    if (s.module === 'writing' && s.writingDrafts) {
      if (writingStats) {
        const draftsOut = {};
        writingStats.items.forEach(it => {
          draftsOut[it.key] = String(s.writingDrafts[it.key] || '').slice(0, 12000);
        });
        Object.keys(s.writingDrafts).forEach(k => {
          const val = String(s.writingDrafts[k] || '');
          if (val.trim() && !(k in draftsOut)) draftsOut[k] = val.slice(0, 12000);
        });
        rec.writingDrafts = draftsOut;
      } else {
        rec.writingDrafts = {
          task1: String(s.writingDrafts.task1 || '').slice(0, 12000),
          task2: String(s.writingDrafts.task2 || '').slice(0, 12000)
        };
      }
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
      const compactAnswers = {};
      Object.keys(s.answers || {}).forEach(k => {
        const val = String(s.answers[k] || '').trim();
        if (val) compactAnswers[k] = val.slice(0, 80);
      });
      rec.answers = compactAnswers;
      rec.missedItems = r.rows
        .filter(row => row && !row.correct)
        .slice(0, 40)
        .map(row => ({
          q: row.q,
          partNum: row.partNum || 1,
          user: String(row.userDisplay || row.user || '').slice(0, 80),
          expected: String(row.expectedDisplay || row.expected || '').slice(0, 120),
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
    if (!s || !CD_MOD_LABELS[s.module]) return null;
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
        const prefMap = { listening: 'L', reading: 'R', writing: 'W', speaking: 'S' };
        const pref = prefMap[s.module] || 'N';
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
    if (s.module === 'listening' || s.module === 'reading') {
      const wrongRows = (Array.isArray(r.rows) ? r.rows : []).filter(row => row && !row.correct);
      const missedWords = Array.isArray(r.missedWords) ? r.missedWords : [];
      const errLines = wrongRows.length
        ? wrongRows.map(row => `- Q${row.q} (${s.module === 'listening' ? `Part ${row.partNum}` : `P${row.partNum}`}): 我的作答 \`${row.user || '(空)'}\` → 官方答案 ==${row.expected}==`)
        : ['- 本套全对，无错题！'];
      const wrongDiag = wrongRows.slice(0, 12).map(row => ({
        type: 'vocab',
        label: `Q${row.q} 错题对照`,
        text: `我的作答：${row.user || '(空)'} → 官方答案：${row.expected}`
      }));
      noteObj = {
        id: noteId,
        module: s.module,
        date: cdToday(),
        updatedAt: nowIso,
        source: `CD-IELTS ${s.testObj.id}`,
        title: `${s.testObj.title} · ${CD_MOD_LABELS[s.module]}错题精析 (${r.rawScore || 0}/${r.totalQuestions || 40} · Band ${bandStr || '--'})`,
        band: bandStr,
        prompt: `${s.testObj.title} · ${CD_MOD_LABELS[s.module]}模考错题复盘（共错 ${wrongRows.length} 题）`,
        attempt: errLines.join('\n').slice(0, 16000),
        verdict: `实测 ${r.rawScore || 0}/${r.totalQuestions || 40}（Band ${bandStr || '--'}），共整理 ${wrongRows.length} 道错题与 ${missedWords.length} 个核心词汇。`,
        diagnosis: wrongDiag,
        baseline: '',
        writingVersions: [],
        extensions: missedWords.length
          ? [{ key: '本卷错题高频词', val: missedWords.map(w => `==${w}==`).join(' / ') }]
          : [],
        tags: ['CD-IELTS', '错题精析', s.testObj.bookId || 'mock', s.testObj.id]
      };
    } else if (s.module === 'writing') {
      const w = s.sectionData || {};
      let promptStr = '';
      let attemptStr = '';
      let taskTypeStr = 'Task 1 + Task 2';
      let noteTitleStr = `${s.testObj.title} · 写作精析`;
      let defaultVerdict = `CD-IELTS 机考归档（T1:${r.wc1 || 0}w / T2:${r.wc2 || 0}w）`;
      if (isWritingNoteTasksMode(s)) {
        const { items } = buildWritingTaskWordCounts(s);
        promptStr = items.map(it => it.prompt
          ? `[${it.shortLabel}${it.title && it.title !== it.shortLabel ? ` · ${it.title}` : ''}]\n${it.prompt}`
          : ''
        ).filter(Boolean).join('\n\n');
        attemptStr = items.map(it => `[${it.shortLabel}${it.title && it.title !== it.shortLabel ? ` · ${it.title}` : ''} · ${it.wc} words]\n${it.text || '(未作答)'}`).join('\n\n');
        taskTypeStr = items.length === 1 ? (items[0].taskType || 'Writing') : items.map(it => it.shortLabel).join(' + ');
        if (items.length === 1 && items[0].title) noteTitleStr = `${items[0].title} · 写作精析`;
        defaultVerdict = `CD-IELTS 机考归档（${items.map(it => `${it.shortLabel}:${it.wc}w`).join(' / ')}）`;
      } else {
        const t1 = w.task1 || {}, t2 = w.task2 || {};
        promptStr = [
          t1.prompt ? `[Task 1]\n${t1.prompt}` : '',
          t2.prompt ? `[Task 2]\n${t2.prompt}` : ''
        ].filter(Boolean).join('\n\n');
        attemptStr = [
          `[Task 1 · ${cdWords(s.writingDrafts.task1)} words]\n${s.writingDrafts.task1 || '(未作答)'}`,
          `[Task 2 · ${cdWords(s.writingDrafts.task2)} words]\n${s.writingDrafts.task2 || '(未作答)'}`
        ].join('\n\n');
      }
      noteObj = {
        id: noteId,
        module: 'writing',
        date: cdToday(),
        updatedAt: nowIso,
        source: `CD-IELTS ${s.testObj.id}`,
        title: noteTitleStr,
        band: bandStr,
        taskType: taskTypeStr,
        prompt: promptStr,
        attempt: attemptStr.slice(0, 24000),
        verdict: (ai && ai.feedback) ? ai.feedback : defaultVerdict,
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

    const isBakedNote = Boolean(
      typeof baseData !== 'undefined' && baseData && Array.isArray(baseData.notes) &&
      baseData.notes.some(n => n && n.id === noteId)
    );
    if (Array.isArray(localState.deletedNoteIds) && localState.deletedNoteIds.includes(noteId)) {
      localState.deletedNoteIds = localState.deletedNoteIds.filter(id => id !== noteId);
    }
    if (isBakedNote) {
      if (!localState.editedNotes || typeof localState.editedNotes !== 'object') {
        localState.editedNotes = {};
      }
      localState.editedNotes[noteId] = noteObj;
      localState.addedNotes = localState.addedNotes.filter(n => n && n.id !== noteId);
    } else {
      const existIdx = localState.addedNotes.findIndex(n => n && n.id === noteId);
      if (existIdx >= 0) localState.addedNotes[existIdx] = noteObj;
      else localState.addedNotes.push(noteObj);
      if (localState.editedNotes && typeof localState.editedNotes === 'object' && Object.prototype.hasOwnProperty.call(localState.editedNotes, noteId)) {
        delete localState.editedNotes[noteId];
      }
    }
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

    const isExam = s.mode === 'exam';
    const hasSplitPane = hasActiveSplitPaneForSession(s);
    const showVolume = s.module === 'listening' || s.module === 'speaking';
    const masterVolBtnHtml = showVolume
      ? (typeof renderMasterVolumeBtnHtml === 'function'
          ? renderMasterVolumeBtnHtml('cd-tbtn cd-master-vol-btn')
          : '<button type="button" class="cd-tbtn cd-master-vol-btn" data-master-vol-toggle="1" title="全局总音量控制（控制朗读、听音、录音回放与考场音频）"><span class="mv-icon" aria-hidden="true">🔊</span><span class="mv-pct">100%</span></button>')
      : '';
    const modLabel = isExam ? (CD_MOD_EN_LABELS[s.module] || s.module) : CD_MOD_LABELS[s.module];

    const topBarHtml = `
      <header class="cd-topbar">
        <div class="cd-top-left">
          <span class="cd-cand-id">CN-IELTS-2026</span>
          <span class="cd-top-title">${cdEsc(s.testObj.title)} · ${cdEsc(modLabel)}</span>
          <span class="cd-mode-tag ${s.mode === 'practice' ? 'is-practice' : ''}">${isExam ? 'IDP Exam' : '精练复盘'}</span>
        </div>
        <div class="cd-top-center">
          <div class="cd-timer" id="cd-timer-el" title="Click to toggle exact seconds / hide">⏱ ${fmtClock(s.remainSec)}</div>
        </div>
        <div class="cd-top-right">
          ${masterVolBtnHtml}
          ${s.module === 'listening' ? `
            <button type="button" class="cd-tbtn" id="cd-top-mount-audio" title="挂载本地剑桥听力 MP3 文件夹">📂 ${isExam ? 'Audio' : '音频'}${cdState.mountedCount ? `(${cdState.mountedCount})` : ''}</button>
            <input type="file" id="cd-top-audio-input" webkitdirectory directory multiple style="display:none">
          ` : ''}
          ${!s.submitted ? `<button type="button" class="cd-tbtn" id="cd-btn-hide" title="暂离遮屏（倒计时继续，等同官方 IDP Hide 按钮）">${isExam ? 'Hide' : '🙈 遮屏'}</button>` : ''}
          <div class="cd-settings-wrap">
            <button type="button" class="cd-tbtn ${s.settingsOpen ? 'active' : ''}" id="cd-btn-settings" title="对比度、字号与草稿纸设置">⚙ ${isExam ? 'Settings' : '设置'}</button>
            <div class="cd-settings-popover" id="cd-settings-popover" style="display:${s.settingsOpen ? 'flex' : 'none'};">
              <div class="cd-set-group">
                <div class="cd-set-label">Contrast · 对比度</div>
                <div class="cd-set-btns">
                  <button type="button" class="cd-set-opt ${s.contrast === 'white' ? 'active' : ''}" data-cd-contrast="white">Black on White</button>
                  <button type="button" class="cd-set-opt ${s.contrast === 'black' ? 'active' : ''}" data-cd-contrast="black">White on Black</button>
                  <button type="button" class="cd-set-opt ${s.contrast === 'yellow' ? 'active' : ''}" data-cd-contrast="yellow">Yellow on Black</button>
                </div>
              </div>
              <div class="cd-set-group">
                <div class="cd-set-label">Text size · 字号</div>
                <div class="cd-set-btns cd-set-row">
                  <button type="button" class="cd-set-opt ${s.fontSize === 'std' ? 'active' : ''}" data-cd-font="std">Regular</button>
                  <button type="button" class="cd-set-opt ${s.fontSize === 'lg' ? 'active' : ''}" data-cd-font="lg">Large</button>
                  <button type="button" class="cd-set-opt ${s.fontSize === 'xl' ? 'active' : ''}" data-cd-font="xl">Extra Large</button>
                </div>
              </div>
              <div class="cd-set-group cd-set-footer">
                <button type="button" class="cd-set-opt ${s.scratchOpen ? 'active' : ''}" id="cd-btn-scratch">📝 ${isExam ? 'Scratchpad / Notes' : '电子草稿纸'}</button>
                ${hasSplitPane ? `<button type="button" class="cd-set-opt cd-set-reset-split" id="cd-btn-reset-split">⚖️ 重置分栏 50/50</button>` : ''}
              </div>
            </div>
          </div>
          <button type="button" class="cd-tbtn" id="cd-btn-help" title="考场快捷键与规则说明">? Help</button>
          ${!s.submitted ? `<button type="button" class="cd-tbtn cd-tbtn-submit" id="cd-btn-submit" title="检查作答并交卷评分">${isExam ? '✓ Submit' : '✓ 交卷评分'}</button>` : ''}
          <button type="button" class="cd-tbtn cd-tbtn-exit" id="cd-btn-exit" title="退出考场">${isExam ? 'Exit' : '退出'}</button>
        </div>
      </header>`;

    let mainHtml = '';
    let bottomHtml = '';
    let ctxBarHtml = '';
    const isPostContextReview = Boolean(s.submitted && s.reportContextReview && (s.module === 'reading' || s.module === 'listening'));

    if (isPostContextReview) {
      const r = s.report || {};
      const parts = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
      const rowMap = {};
      (r.rows || []).forEach(rw => { if (rw) rowMap[rw.q] = rw; });
      const partPills = parts.map((p, idx) => {
        const pQs = getQuestionNumbersForPartObj(p);
        const wrongCnt = pQs.filter(q => rowMap[q] && !rowMap[q].correct).length;
        const pLbl = s.module === 'listening' ? `Part ${p.partNum || (idx + 1)}` : `Passage ${p.passageNum || (idx + 1)}`;
        const badge = wrongCnt > 0
          ? `<span class="cd-ctx-wrong-pill">${wrongCnt} 错</span>`
          : `<span class="cd-ctx-ok-pill">全对</span>`;
        return `<button type="button" class="cd-part-tab ${s.partIdx === idx ? 'active' : ''}" data-cd-ctx-part="${idx}">${cdEsc(pLbl)}${badge}</button>`;
      }).join('');
      ctxBarHtml = `
        <div class="cd-ctx-review-bar" id="cd-ctx-review-bar">
          <div class="cd-ctx-review-left">
            <strong>🔍 原卷错题上下文回看（只读）</strong>
            <span>答对 ${r.rawScore != null ? r.rawScore : 0}/${r.totalQuestions || 40} · Band ${typeof r.band === 'number' ? r.band.toFixed(1) : '--'}</span>
          </div>
          <div class="cd-ctx-review-parts">${partPills}</div>
          <button type="button" class="btn btn-primary btn-sm" id="cd-rep-back-report">← 返回评分报告</button>
        </div>`;
      mainHtml = s.module === 'reading' ? renderReadingWorkspace(s) : renderListeningWorkspace(s);
      bottomHtml = renderBottomBarHtml(s);
    } else if (s.submitted) {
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

    const hideScreenHtml = `
      <div class="cd-hide-screen" id="cd-hide-screen" style="display:${s.hideScreenOpen ? 'flex' : 'none'};">
        <div class="cd-hide-card">
          <div class="cd-hide-badge">IDP IELTS on Computer</div>
          <h2>Screen Hidden</h2>
          <p>Your test content is hidden while you step away. The test clock continues running.</p>
          <button type="button" class="btn btn-primary" id="cd-btn-resume-hide">Resume test</button>
        </div>
      </div>`;

    const scratchHtml = `
      <div class="cd-scratchpad" id="cd-scratchpad" style="display:${s.scratchOpen ? 'flex' : 'none'};">
        <div class="cd-scratch-head"><span>📝 电子草稿纸 (全科通用)</span><button type="button" class="cd-tbtn" id="cd-scratch-close">收起</button></div>
        <textarea id="cd-scratch-ta" placeholder="记录听力关键词、写作提纲或口语 Part 2 要点...">${cdEsc(s.scratchpad)}</textarea>
      </div>`;

    const helpHtml = `
      <div class="cd-modal-backdrop" id="cd-help-backdrop" style="display:${s.helpOpen ? 'flex' : 'none'};">
        <div class="cd-modal" id="cd-help-dialog">${renderCdHelpModalInnerHtml()}</div>
      </div>`;

    const confirmModalHtml = `
      <div class="cd-modal-backdrop" id="cd-confirm-backdrop" style="display:none;">
        <div class="cd-modal" id="cd-confirm-dialog"></div>
      </div>`;

    const aiModalPlaceholder = s.module === 'speaking'
      ? '{"verbatimTranscript": "...", "overall": 7.0, "fc": 7.0, "lr": 7.5, "gra": 7.0, "pr": 7.0, "summary": "...", "strengths": ["..."], "improvements": ["..."], "upgradedAnswer": "..."}'
      : '{"overall": 7.0, "tr": 7.0, "cc": 7.0, "lr": 7.5, "gra": 7.0, "summary": "...", "strengths": ["..."], "weaknesses": ["..."], "improvements": ["..."], "revisedEssay": "..."}';
    const aiModalHtml = `
      <div class="cd-modal-backdrop" id="cd-ai-import-backdrop" style="display:${s.aiModalOpen ? 'flex' : 'none'};">
        <div class="cd-modal">
          <h3 style="margin:0 0 8px;">📥 导入 AI 考官批改 JSON</h3>
          <div style="font-size:12.5px;opacity:.82;margin-bottom:8px;">支持粘贴考官返回的纯 JSON 或 <code>\`\`\`json</code> 代码块（自动识别 <code>overall</code>/四维分、<code>verbatimTranscript</code>、<code>summary</code>/<code>feedback</code>、<code>strengths</code>、<code>weaknesses</code>/<code>improvements</code>、<code>revisedEssay</code>/<code>upgradedAnswer</code>）。</div>
          <textarea id="cd-ai-json-ta" rows="9" style="width:100%;padding:8px 10px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);font-family:var(--font-mono);font-size:12.5px;box-sizing:border-box;" placeholder='${aiModalPlaceholder}'></textarea>
          <div id="cd-ai-json-err" class="cd-ai-err" style="display:none;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
            <button type="button" class="btn btn-sm" id="cd-ai-import-cancel">取消</button>
            <button type="button" class="btn btn-primary btn-sm" id="cd-ai-import-confirm">✓ 解析并回挂到本次报告</button>
          </div>
        </div>
      </div>`;

    ov.innerHTML = topBarHtml + ctxBarHtml + `<div class="cd-workspace${isPostContextReview ? ' is-post-review' : ''}">${mainHtml}</div>` + bottomHtml + hideScreenHtml + scratchHtml + helpHtml + confirmModalHtml + aiModalHtml;
    rehydrateVisualSlotsFromSession(ov, s);
    syncAnswersToRestoredControls(ov, s);
    updateTimerDom();
    bindExamOverlayEvents(ov);
    if (typeof applyMasterVolumeToAllMedia === 'function') applyMasterVolumeToAllMedia();
    if (typeof syncMasterVolumeUi === 'function') syncMasterVolumeUi();
    triggerCdSnapSave();
  }

  function syncDragDropGroupDom(ov, s, groupKey) {
    if (!ov || !s || !groupKey) return;
    const g = findGroupByKeyForSession(s, groupKey);
    if (!g || !Array.isArray(g.optionsBox)) return;
    const optMap = buildOptionMap(g.optionsBox);
    const usedKeys = getUsedKeysInGroup(g, s.answers);
    const allowReuse = groupAllowsLetterReuse(g);
    const isHeading = isMatchingHeadingsGroup(g);

    ov.querySelectorAll(`[data-cd-dd-slot][data-cd-group="${groupKey}"]`).forEach(slot => {
      const q = Number(slot.dataset.cdDdSlot);
      const val = String((s.answers && s.answers[String(q)]) || '').trim();
      const keyUp = val.toUpperCase();
      const matchKey = optMap[keyUp] ? keyUp : (optMap[val] ? val : keyUp);
      const optText = optMap[matchKey] || '';
      const filled = Boolean(val && optText);
      slot.classList.toggle('is-filled', filled);
      slot.classList.toggle('is-active', s.activeQ === q);
      slot.classList.toggle('is-target', Boolean(s.armedSlot && s.armedSlot.group === groupKey && s.armedSlot.q === q));
      if (filled) {
        slot.innerHTML = `<span class="cd-dd-slot-pill" draggable="true" data-cd-drag-key="${cdEsc(matchKey)}" data-cd-from-q="${q}" data-cd-group="${cdEsc(groupKey)}"><span class="cd-dd-pill-text">${isHeading ? `<strong>${cdEsc(matchKey)}</strong> ` : ''}${cdFormatInlineMd(optText)}</span><button type="button" class="cd-dd-clear" data-cd-dd-clear="${q}" data-cd-group="${cdEsc(groupKey)}" title="Clear" aria-label="Clear Question ${q}">×</button></span>`;
      } else {
        slot.innerHTML = `<span class="cd-dd-slot-num">${q}</span>`;
      }
    });

    ov.querySelectorAll(`[data-cd-dd-chip][data-cd-group="${groupKey}"]`).forEach(chip => {
      const k = String(chip.dataset.cdDdChip || '').trim();
      const isUsed = !allowReuse && (usedKeys.has(k) || usedKeys.has(k.toUpperCase()));
      chip.classList.toggle('is-used', isUsed);
      const isArmed = Boolean(s.armedDrag && s.armedDrag.group === groupKey && s.armedDrag.key === k);
      chip.classList.toggle('is-armed', isArmed);
    });
  }

  function applyGroupCheckInPlace(ov, s, gIdx, forceChecked) {
    if (!ov || !s || !gIdx) return;
    const sec = ov.querySelector(`section.cd-qgroup[data-cd-group-key="${gIdx}"]`);
    if (!sec) return;
    const checked = forceChecked !== undefined ? Boolean(forceChecked) : Boolean(s.checkedGroups && s.checkedGroups[gIdx]);
    const chkBtn = sec.querySelector(`[data-cd-check-group="${gIdx}"]`);
    if (chkBtn) chkBtn.textContent = checked ? '🔄 隐藏核对' : '✓ 核对本组';

    // Strip previous feedback nodes in this group only (preserving ALL user <mark class="cd-hl"> highlights!)
    sec.querySelectorAll('.cd-instant-fb, .cd-multi-fb').forEach(el => el.remove());
    sec.querySelectorAll('.cd-gap-input, .cd-dd-slot').forEach(el => el.classList.remove('is-ok', 'is-bad'));

    if (!checked) return;
    const fullGrade = (s.submitted && s.reportContextReview && s.report && Array.isArray(s.report.rows) && s.report.rows.length)
      ? s.report
      : gradeObjectiveModule(s.module, s.sectionData, s.answers);
    const gradeMap = {};
    (fullGrade.rows || []).forEach(r => { gradeMap[r.q] = r; });

    // Drag-drop slots (Summary word box / Matching headings / Flowchart match)
    const ddSlots = sec.querySelectorAll('[data-cd-dd-slot]');
    if (ddSlots && ddSlots.length) {
      ddSlots.forEach(slot => {
        const q = Number(slot.dataset.cdDdSlot);
        const g = gradeMap[q];
        if (!g) return;
        slot.classList.add(g.correct ? 'is-ok' : 'is-bad');
        const wrap = slot.closest('.cd-dd-wrap') || slot.parentNode;
        if (wrap) {
          const span = document.createElement('span');
          span.className = `cd-instant-fb ${g.correct ? 'ok' : 'bad'}`;
          span.textContent = g.correct ? '✓' : `✗ ${g.expectedDisplay || g.expected}`;
          wrap.appendChild(span);
        }
      });
      return;
    }

    // Gap inputs
    sec.querySelectorAll('input[type="text"][data-cd-q]').forEach(inp => {
      const q = Number(inp.dataset.cdQ);
      const g = gradeMap[q];
      if (!g) return;
      inp.classList.add(g.correct ? 'is-ok' : 'is-bad');
      const wrap = inp.closest('.cd-blank-wrap');
      if (wrap) {
        const span = document.createElement('span');
        span.className = `cd-instant-fb ${g.correct ? 'ok' : 'bad'}`;
        span.textContent = g.correct ? '✓' : `✗ ${g.expectedDisplay || g.expected}`;
        wrap.appendChild(span);
      }
    });

    // Multi checkboxes
    const multiFirst = sec.querySelector('input[type="checkbox"][data-cd-multi-start]');
    if (multiFirst) {
      const st = Number(multiFirst.dataset.cdMultiStart);
      const g = gradeMap[st];
      const box = multiFirst.closest('.cd-qitem');
      if (g && box) {
        const div = document.createElement('div');
        div.className = 'cd-multi-fb';
        div.style.cssText = 'margin-top:6px;font-size:12.5px;font-weight:700;color:var(--cd-accent);';
        div.textContent = `参考答案：${g.expectedDisplay || g.expected}（顺序不限）`;
        box.appendChild(div);
      }
      return;
    }

    // MCQ / TFNG / YNNG / Match / Radio Matrix
    sec.querySelectorAll('.cd-qitem[data-q-anchor]').forEach(item => {
      const q = Number(item.dataset.qAnchor);
      const g = gradeMap[q];
      if (!g) return;
      const host = item.querySelector('.cd-qitem-prompt > div')
        || item.querySelector('.cd-map-qtext')
        || item.querySelector('.cd-rm-text')
        || item.querySelector('div > span:last-child')
        || item;
      const span = document.createElement('span');
      span.className = `cd-instant-fb ${g.correct ? 'ok' : 'bad'}`;
      span.textContent = g.correct ? '✓' : `✗ ${g.expectedDisplay || g.expected}`;
      host.appendChild(span);
    });
  }

  function applyAllCheckedGroupsInPlace(ov, s) {
    if (!ov || !s) return;
    if (s.submitted && s.reportContextReview) {
      ov.querySelectorAll('section.cd-qgroup[data-cd-group-key]').forEach(sec => {
        const gk = sec.dataset && sec.dataset.cdGroupKey;
        if (gk) applyGroupCheckInPlace(ov, s, gk, true);
      });
      return;
    }
    if (s.mode !== 'practice' || !s.checkedGroups) return;
    Object.keys(s.checkedGroups).forEach(k => {
      if (s.checkedGroups[k]) applyGroupCheckInPlace(ov, s, k);
    });
  }

  function syncAnswersToRestoredControls(ov, s) {
    const isPostReview = Boolean(s && s.submitted && s.reportContextReview);
    if (!ov || !s || (s.submitted && !isPostReview) || (s.module !== 'listening' && s.module !== 'reading')) return;
    const ans = s.answers || {};
    ov.querySelectorAll('input[type="text"][data-cd-q]').forEach(inp => {
      const v = String(ans[inp.dataset.cdQ] || '');
      if (inp.value !== v) inp.value = v;
      if (isPostReview) inp.disabled = true;
      else syncGapWordLimitDom(inp);
    });
    ov.querySelectorAll('input[type="radio"][data-cd-q]').forEach(rad => {
      const cur = String(ans[rad.dataset.cdQ] || '').toUpperCase();
      const sel = cur === String(rad.value || '').toUpperCase();
      rad.checked = sel;
      if (isPostReview) rad.disabled = true;
      const lbl = rad.closest('.cd-opt-lbl, .cd-map-pill');
      if (lbl) lbl.classList.toggle('is-selected', sel);
      const rmCell = rad.closest('.cd-rm-cell');
      if (rmCell) rmCell.classList.toggle('is-selected', sel);
    });
    ov.querySelectorAll('select[data-cd-q]').forEach(sel => {
      const cur = String(ans[sel.dataset.cdQ] || '');
      if (sel.value !== cur) sel.value = cur;
      if (isPostReview) sel.disabled = true;
    });
    const ddGroupKeys = new Set();
    ov.querySelectorAll('[data-cd-dd-slot][data-cd-group]').forEach(sl => {
      if (sl.dataset && sl.dataset.cdGroup) ddGroupKeys.add(sl.dataset.cdGroup);
    });
    ddGroupKeys.forEach(gk => syncDragDropGroupDom(ov, s, gk));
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
        if (isPostReview) chk.disabled = true;
        const lbl = chk.closest('.cd-opt-lbl');
        if (lbl) lbl.classList.toggle('is-selected', sel);
      });
    });
    applyAllCheckedGroupsInPlace(ov, s);
  }

  function findHeadingMapForPassage(p, partIdx) {
    if (!p || !Array.isArray(p.groups)) return null;
    for (let i = 0; i < p.groups.length; i++) {
      const g = p.groups[i];
      if (isMatchingHeadingsGroup(g)) {
        const byLabel = {};
        (g.items || []).forEach(it => {
          const m = String(it.prompt || '').match(/\b(?:Paragraph|Section)\s+([A-Z])\b/i);
          if (m) byLabel[m[1].toUpperCase()] = it.q;
        });
        if (Object.keys(byLabel).length) {
          return { groupKey: `R${partIdx}_${i}`, group: g, optMap: buildOptionMap(g.optionsBox), byLabel };
        }
      }
    }
    return null;
  }

  function renderReadingWorkspace(s) {
    const passages = (s.sectionData && s.sectionData.passages) || [];
    const p = passages[s.partIdx] || passages[0];
    if (!p) return '<div class="cd-pane-single">本卷暂无阅读文章数据。</div>';
    const hlKey = `R-P${p.passageNum}`;
    const qHlKey = `RQ-P${p.passageNum}`;
    const headingCtx = findHeadingMapForPassage(p, s.partIdx);
    const passageInner = s.paneHtmlCache[hlKey] || `
      <h2 class="cd-passage-title">${cdEsc(p.title)}</h2>
      ${p.subtitle ? `<div class="cd-passage-sub">${cdEsc(p.subtitle)}</div>` : ''}
      ${(p.paragraphs || []).map(pa => {
        const lbl = String(pa.label || '').trim();
        const txt = String(pa.text || '');
        const isFootnote = !lbl && /^\s*\*+\s*[A-Za-z]/.test(txt);
        if (isFootnote) {
          return `<div class="cd-para cd-para-footnote"><div class="cd-para-txt">${cdEsc(txt).replace(/\n/g, '<br>')}</div></div>`;
        }
        const hq = headingCtx && lbl ? headingCtx.byLabel[lbl.toUpperCase()] : null;
        const inParaSlotHtml = hq
          ? `<div class="cd-para-heading-row"><span class="cd-para-heading-tag">Heading for ${cdEsc(lbl)}</span>${renderDdSlotHtml(hq, (s.answers && s.answers[String(hq)]) || '', headingCtx.optMap, { groupKey: headingCtx.groupKey, isHeading: true, inPassage: true, isActive: s.activeQ === hq })}</div>`
          : '';
        return `${inParaSlotHtml}<div class="cd-para">${lbl ? `<span class="cd-para-lbl">${cdEsc(lbl)}</span>` : ''}<div class="cd-para-txt">${cdEsc(txt)}</div></div>`;
      }).join('')}`;
    const groupsHtml = s.paneHtmlCache[qHlKey]
      ? s.paneHtmlCache[qHlKey]
      : (p.groups || []).map((g, i) => renderQuestionGroup(g, `R${s.partIdx}_${i}`, s)).join('');
    return `
      <div class="cd-split" id="cd-split">
        <div class="cd-pane-left cd-hl-zone" data-hl-key="${hlKey}" style="flex:0 0 ${s.splitPct}%;">${passageInner}</div>
        <div class="cd-splitter" id="cd-splitter" role="separator" aria-orientation="vertical" aria-label="Resize passage and questions" tabindex="0" title="拖拽调整分栏比例（双击重置 50/50）"></div>
        <div class="cd-pane-right cd-hl-zone" data-hl-key="${qHlKey}">${groupsHtml}</div>
      </div>`;
  }

  function renderListeningWorkspace(s) {
    const parts = (s.sectionData && s.sectionData.parts) || [];
    const p = parts[s.partIdx] || parts[0];
    if (!p) return '<div class="cd-pane-single">本卷暂无听力数据。</div>';
    const audioInfo = resolvePartAudioSrc(s.testObj, p);
    const hasReal = Boolean(audioInfo && audioInfo.src && !audioInfo.audioIssue);
    const isDemoTts = Boolean(audioInfo && audioInfo.isDemoTts && !audioInfo.mounted);
    const isPostReview = Boolean(s.submitted && s.reportContextReview);
    const isExam = s.mode === 'exam' && !isPostReview;
    const isPlaying = Boolean((cdState.audioEl && !cdState.audioEl.paused && cdState.audioEl.src) || s.ttsPlaying);
    const speedBtns = !isExam
      ? [0.85, 1.0, 1.15, 1.25].map(sp => `<button type="button" class="btn btn-sm ${s.listenSpeed === sp ? 'btn-primary' : ''}" data-cd-speed="${sp}">${sp}x</button>`).join('')
      : '';
    const qHlKey = `LQ-P${p.partNum}`;
    const groupsHtml = s.paneHtmlCache[qHlKey]
      ? s.paneHtmlCache[qHlKey]
      : (p.groups || []).map((g, i) => renderQuestionGroup(g, `L${s.partIdx}_${i}`, s)).join('');
    const showTtsBtn = Boolean(p.transcript && (!isExam || (!hasReal && !isDemoTts)));
    const ttsUsed = Boolean(s.ttsUsedParts && s.ttsUsedParts[s.partIdx]);
    const showExamStart = isExam && (s.listenPhase === 'ready' || (s.listenPhase === 'playing' && !isPlaying));
    const errHtml = renderListeningAudioErrorHtml(s, p);
    const hasErr = Boolean(errHtml || s.audioErrorMsg);
    const headerAudioTag = audioInfo.mounted ? `✓ 已挂载: ${audioInfo.label}` : audioInfo.label;
    const isTtsStart = Boolean((isDemoTts || (s.testObj && s.testObj.isNoteExam)) && !hasReal && p.transcript);

    return `
      <div class="cd-pane-single cd-listen-pane">
        <div class="cd-part-header cd-listen-bar-compact">
          <div class="cd-listen-part-meta">
            <strong>${cdEsc(p.title || `Part ${p.partNum}`)}</strong>
            <span class="cd-listen-audio-tag">(${cdEsc(headerAudioTag)})</span>
            ${isDemoTts ? '<span class="cd-demo-tts-badge">Built-in Offline TTS Demo</span>' : ''}
          </div>
          <div class="cd-listen-part-tools">
            ${!isExam && p.transcript ? `<button type="button" class="btn btn-sm" id="cd-btn-transcript">${s.showTranscript ? '🙈 隐藏原文' : '📄 查看听力原文'}</button>` : ''}
            ${!isExam && !p.transcript ? '<span class="cd-no-tr-tag" title="本册剑桥真题暂未内置文字稿">暂无听力原文</span>' : ''}
            ${showTtsBtn ? `<button type="button" class="btn btn-sm" id="cd-btn-tts-part" ${(isExam && (ttsUsed || s.ttsPlaying)) ? 'disabled' : ''}>${isExam ? (s.ttsPlaying ? '🔊 单遍朗读中...' : (ttsUsed ? '✓ 本段 TTS 已播完' : '🔊 无 MP3 · 单遍 TTS 朗读本段')) : '🔊 TTS 朗读本段'}</button>` : ''}
          </div>
        </div>
        <div class="cd-part-transition" id="cd-part-transition-bar" style="display:${s.partTransitionMsg ? 'flex' : 'none'};">${cdEsc(s.partTransitionMsg || '')}</div>
        <div class="cd-audio-strip">
          ${isExam
            ? `<div id="cd-exam-audio-slot" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                 <button type="button" class="btn btn-primary btn-sm" id="cd-btn-audio-start" style="display:${showExamStart ? 'inline-flex' : 'none'};">${isTtsStart ? (s.partIdx > 0 ? `▶ Play Part ${p.partNum} (Demo TTS)` : `▶ Start Listening Audio (Part 1→${parts.length || 4} TTS)`) : (s.partIdx > 0 ? `▶ Resume Part ${p.partNum}` : `▶ Start Listening (Part 1→${parts.length || 4})`)}</button>
                 <span id="cd-exam-playing-lbl" style="display:${(s.listenPhase === 'playing' && isPlaying) ? 'inline-flex' : 'none'};">🎧 Part ${p.partNum}/${parts.length || 4} playing (no pause/seek)</span>
                 <strong id="cd-exam-review-lbl" style="display:${s.listenPhase === 'review2m' ? 'inline-flex' : 'none'};">✅ Audio finished · Official 02:00 review countdown active</strong>
                 <button type="button" class="btn btn-sm" id="cd-btn-enter-review2m" style="display:${(!hasReal && !isDemoTts && s.listenPhase !== 'review2m' && s.listenPhase !== 'done') ? 'inline-flex' : 'none'};">⏱ 无 MP3 直接进入 02:00 检查</button>
               </div>`
            : `<button type="button" class="btn btn-primary btn-sm" id="cd-btn-audio-toggle">${isPlaying ? '⏸ 暂停' : '▶ 播放'}</button>
               <button type="button" class="btn btn-sm" id="cd-btn-audio-back">-5s</button>
               <button type="button" class="btn btn-sm" id="cd-btn-audio-fwd">+5s</button>
               ${speedBtns}`}
          <div class="cd-audio-progress" id="cd-audio-bar" style="${isExam ? '' : 'cursor:pointer;'}"><div class="cd-audio-fill" id="cd-audio-fill" style="width:${s.listenProgressPct.toFixed(1)}%"></div></div>
          <span id="cd-audio-time" style="font-family:var(--font-mono);font-size:12.5px;">--:--</span>
        </div>
        <div id="cd-audio-error-box" class="cd-audio-err" style="display:${hasErr ? 'flex' : 'none'};">${errHtml || (s.audioErrorMsg ? `⚠️ ${cdEsc(s.audioErrorMsg)}` : '')}</div>
        ${(!isExam && p.transcript) ? `<div class="cd-transcript-box" id="cd-transcript-box" style="display:${s.showTranscript ? 'block' : 'none'};">${cdEsc(p.transcript)}</div>` : ''}
        <div class="cd-hl-zone" data-hl-key="${qHlKey}">${groupsHtml}</div>
      </div>`;
  }

  function getCdWritingTasksList(s) {
    const w = (s && s.sectionData) || {};
    if (Array.isArray(w.noteTasks) && w.noteTasks.length) return w.noteTasks;
    const out = [];
    if (w.task1) out.push({ key: 'task1', minWords: 150, recommendedMin: 20, ...w.task1 });
    if (w.task2) out.push({ key: 'task2', minWords: 250, recommendedMin: 40, ...w.task2 });
    return out.length ? out : [
      { key: 'task1', title: 'Writing Task 1', minWords: 150, recommendedMin: 20, prompt: '' },
      { key: 'task2', title: 'Writing Task 2', minWords: 250, recommendedMin: 40, prompt: '' }
    ];
  }

  function getActiveWritingTaskObj(s) {
    const list = getCdWritingTasksList(s);
    return list.find(t => t.key === s.writingTask) || list[0];
  }

  function isWritingNoteTasksMode(s) {
    const w = (s && s.sectionData) || {};
    return Boolean((s && s.testObj && s.testObj.isNoteExam) || (Array.isArray(w.noteTasks) && w.noteTasks.length));
  }

  function getWritingReportTasks(s) {
    const tasks = getCdWritingTasksList(s);
    if (!isWritingNoteTasksMode(s)) return tasks;
    const drafts = (s && s.writingDrafts) || {};
    const answered = tasks.filter(t => t && String(drafts[t.key] || '').trim().length > 0);
    if (answered.length) return answered;
    const active = getActiveWritingTaskObj(s);
    return active ? [active] : tasks.slice(0, 1);
  }

  function buildWritingTaskWordCounts(s) {
    const tasks = getWritingReportTasks(s);
    const drafts = (s && s.writingDrafts) || {};
    const isNote = isWritingNoteTasksMode(s);
    const items = tasks.map((t, idx) => {
      const text = String(drafts[t.key] || '');
      const wc = cdWords(text);
      const label = isNote
        ? (t.title || t.taskType || t.noteId || `Task ${idx + 1}`)
        : (t.key === 'task1' ? 'Task 1' : (t.key === 'task2' ? 'Task 2' : (t.title || t.taskType || `Task ${idx + 1}`)));
      const shortLabel = isNote
        ? (t.taskType || t.noteId || t.key || `Task ${idx + 1}`)
        : (t.key === 'task1' ? 'Task 1' : (t.key === 'task2' ? 'Task 2' : (t.taskType || t.key || `Task ${idx + 1}`)));
      return {
        key: t.key,
        noteId: t.noteId || '',
        title: t.title || label,
        taskType: t.taskType || shortLabel,
        label,
        shortLabel,
        minWords: Number(t.minWords) || (t.key === 'task1' ? 150 : 250),
        prompt: t.prompt || '',
        chartDataSummary: t.chartDataSummary || '',
        wc,
        text
      };
    });
    const totalWords = items.reduce((acc, it) => acc + it.wc, 0);
    return { items, totalWords };
  }

  function getWritingPaceHintText(s) {
    if (!s || s.module !== 'writing') return '';
    const elapsedMin = Math.max(0, Math.floor((Date.now() - (s.startedAt || Date.now())) / 60000));
    const task = getActiveWritingTaskObj(s);
    if (s.testObj && s.testObj.isNoteExam) {
      return `节奏参考：本题建议 ${task.recommendedMin || 40}m · 已用 ${elapsedMin}m`;
    }
    if (s.writingTask === 'task1' && elapsedMin >= 20) {
      return `节奏提醒：已用 ${elapsedMin}m · 建议预留约 40m 完成 Task 2`;
    }
    return `节奏参考：Task 1 约 20m · Task 2 约 40m（已用 ${elapsedMin}m）`;
  }

  function updateWritingPaceHintDom() {
    const s = cdState.session;
    const el = document.getElementById('cd-writing-pace-hint');
    if (s && el) el.textContent = getWritingPaceHintText(s);
  }

  function switchCdWritingTask(nextKey) {
    const s = cdState.session;
    if (!s || s.module !== 'writing' || !nextKey) return;
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    saveZoneHighlightsToCache();
    // Save per-task remaining timer for multi-note writing sessions
    if (s.testObj && s.testObj.isNoteExam) {
      pauseSessionCountdown();
      if (!s.writingTaskTimers) s.writingTaskTimers = {};
      s.writingTaskTimers[s.writingTask] = { remainSec: s.remainSec, totalSec: s.totalSec };
      s.writingTask = nextKey;
      const nextTask = getActiveWritingTaskObj(s);
      const saved = s.writingTaskTimers[nextKey];
      const defSec = (nextTask && Number(nextTask.timeLimitSec)) || ((nextTask && Number(nextTask.recommendedMin) || 40) * 60);
      s.totalSec = (saved && saved.totalSec > 0) ? saved.totalSec : defSec;
      s.remainSec = (saved && typeof saved.remainSec === 'number' && saved.remainSec > 0) ? saved.remainSec : s.totalSec;
      if (!s.pausedByReload && !s.submitted) startSessionCountdown();
    } else {
      s.writingTask = nextKey;
    }
    renderExamOverlay();
  }

  function renderWritingWorkspace(s) {
    const tasks = getCdWritingTasksList(s);
    const task = getActiveWritingTaskObj(s);
    const tKey = task.key || 'task1';
    s.writingTask = tKey;
    const draft = s.writingDrafts[tKey] || '';
    const wc = cdWords(draft);
    const minW = Number(task.minWords) || (tKey === 'task1' ? 150 : 250);
    const pct = Math.min(100, Math.round((wc / Math.max(1, minW)) * 100));
    const stage = s.stageInfo ? s.stageInfo.stage : 'consolidation';
    const isStrictExam = s.mode === 'exam';
    const isNoteExam = Boolean(s.testObj && s.testObj.isNoteExam);
    const showScaffold = !isStrictExam;
    const hints = showScaffold ? cdGetWritingHints(task.topicTags || []) : [];
    const b7 = Array.isArray(task.band7Hints) ? task.band7Hints : [];
    const partIdxNum = Math.max(1, tasks.findIndex(t => t.key === tKey) + 1);
    const recMin = Number(task.recommendedMin) || (tKey === 'task1' ? 20 : 40);

    const taskBtnsHtml = (!isStrictExam || isNoteExam)
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${tasks.map((t, idx) => {
          const label = isNoteExam
            ? `${t.taskType || t.noteId || `Task ${idx + 1}`} (≥${t.minWords || 250}词 · ${cdWords(s.writingDrafts[t.key])}w)`
            : `${idx === 0 ? 'Task 1' : 'Task 2'} (建议 ${t.recommendedMin || (idx === 0 ? 20 : 40)}m · ≥${t.minWords || (idx === 0 ? 150 : 250)}词 · 已写 ${cdWords(s.writingDrafts[t.key])})`;
          return `<button type="button" class="btn btn-sm ${tKey === t.key ? 'btn-primary' : ''}" data-cd-wtask="${cdEsc(t.key)}">${cdEsc(label)}</button>`;
        }).join('')}</div>`
      : `<div class="cd-w-idp-banner"><strong>Part ${partIdxNum}</strong><span>You should spend about ${recMin} minutes on this task. Write at least ${minW} words.</span></div>`;

    const noteTimerPresetsHtml = isNoteExam
      ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
           <span style="font-size:12px;color:var(--cd-muted);align-self:center;">独立计时：</span>
           <button type="button" class="btn btn-sm" data-cd-w-preset="20">20m T1</button>
           <button type="button" class="btn btn-sm" data-cd-w-preset="40">40m T2</button>
           <button type="button" class="btn btn-sm" data-cd-w-preset="5">5m 段落</button>
         </div>`
      : '';

    const customPromptHtml = task.isCustom
      ? `<div class="cd-custom-prompt-box">
           <label for="cd-custom-w-prompt" style="font-size:12.5px;font-weight:700;">✏️ 自定义题干（支持中英文 Task 1 / Task 2）</label>
           <textarea id="cd-custom-w-prompt" placeholder="粘贴你的雅思大作文或小作文题干...">${cdEsc(task.prompt || '')}</textarea>
           <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;">
             <span>目标词数：</span>
             <button type="button" class="btn btn-sm ${minW === 150 ? 'btn-primary' : ''}" data-cd-custom-target="150">150 词 (Task 1)</button>
             <button type="button" class="btn btn-sm ${minW === 250 ? 'btn-primary' : ''}" data-cd-custom-target="250">250 词 (Task 2)</button>
           </div>
         </div>`
      : `<div class="cd-w-prompt-text">${cdEsc(task.prompt || '')}</div>`;

    const scaffoldHtml = showScaffold
      ? `<div class="cd-scaffold-box">
           <div style="display:flex;justify-content:space-between;align-items:center;">
             <strong>🧭 分阶写作脚手架（当前：${cdEsc(s.stageInfo.label || stage)}）</strong>
             <button type="button" class="btn btn-sm" id="cd-btn-toggle-scaffold">${s.scaffoldOpen ? '收起' : '展开搭配与框架'}</button>
           </div>
           <div id="cd-scaffold-body" style="display:${s.scaffoldOpen ? 'block' : 'none'};">
             ${b7.length ? `<ul style="margin:8px 0;padding-left:18px;">${b7.map(h => `<li>${cdEsc(h)}</li>`).join('')}</ul>` : ''}
             <div class="cd-chip-wrap">${hints.slice(0, stage === 'foundation' ? 12 : 6).map(h => `<button type="button" class="cd-hint-chip" data-cd-insert-chip="${cdEsc(h.w)}" title="${cdEsc(h.m || '')}">${cdEsc(h.w)}${stage === 'foundation' && h.m ? ` · ${cdEsc(h.m)}` : ''}</button>`).join('')}</div>
           </div>
         </div>`
      : '';

    const rightPaneHtml = isStrictExam
      ? `<div class="cd-pane-right cd-pane-writing-strict">
           <textarea class="cd-writing-editor cd-writing-editor-strict" id="cd-writing-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Write your response here...">${cdEsc(draft)}</textarea>
           <div class="cd-wc-bar cd-wc-bar-strict">
             <span id="cd-wc-label">Words: ${wc}</span>
           </div>
         </div>`
      : `<div class="cd-pane-right">
           <div class="cd-w-toolbar">
             <span class="cd-w-pace-hint" id="cd-writing-pace-hint">${cdEsc(getWritingPaceHintText(s))}</span>
             <div class="cd-w-tools">
               <button type="button" class="cd-w-tool-btn" id="cd-w-undo" title="撤销上一步输入${cdIsTouchInputMode() ? '' : ` (${cdFormatShortcutLabel('Ctrl+Z')})`}">↶ 撤销</button>
               <button type="button" class="cd-w-tool-btn" id="cd-w-copy" title="复制当前作答">📋 复制</button>
             </div>
           </div>
           <textarea class="cd-writing-editor" id="cd-writing-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Start typing your ${cdEsc(task.title || tKey)} essay here...">${cdEsc(draft)}</textarea>
           <div class="cd-wc-progress-wrap">
             <div class="cd-wc-progress-track" aria-hidden="true"><div class="cd-wc-progress-fill ${wc >= minW ? 'is-met' : ''}" id="cd-wc-progress-fill" style="width:${pct}%;"></div></div>
             <div class="cd-wc-bar" style="margin-top:2px;">
               <span id="cd-wc-label" class="${wc >= minW ? 'cd-wc-ok' : ''}">Word count: ${wc} / ${minW}${wc >= minW ? ' · 已达标 ✓' : ''}</span>
               <span style="font-size:12px;opacity:.75;">精练模式 · spellcheck=false</span>
             </div>
           </div>
         </div>`;

    return `
      <div class="cd-split" id="cd-split">
        <div class="cd-pane-left" style="flex:0 0 ${s.splitPct}%;">
          ${taskBtnsHtml}
          ${noteTimerPresetsHtml}
          ${!isStrictExam ? `<h3 style="margin:0 0 8px;">${cdEsc(task.title || tKey.toUpperCase())}</h3>` : ''}
          ${customPromptHtml}
          ${task.chartSvg ? `<div class="cd-chart-wrap">${task.chartSvg}</div>` : (task.chartImg ? `<div class="cd-chart-wrap"><img src="${cdEsc(task.chartImg)}" alt="Task 1 Chart"></div>` : '')}
          ${scaffoldHtml}
        </div>
        <div class="cd-splitter" id="cd-splitter" role="separator" aria-orientation="vertical" aria-label="Resize prompt and editor" tabindex="0" title="拖拽调整宽度（双击重置 50/50）"></div>
        ${rightPaneHtml}
      </div>`;
  }

  function renderSpeakingWorkspace(s) {
    const info = getSpeakingPromptInfo(s);
    const isRec = Boolean((cdState.spMediaRecorder && cdState.spMediaRecorder.state === 'recording') || s.speakingTimerOnly);
    const micSupported = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined');
    const url = s.speakingUrls[info.slotKey];
    const tr = s.speakingTranscripts[info.slotKey] || '';
    const trTrim = String(tr).trim();
    const dur = (s.speakingDurations && s.speakingDurations[info.slotKey]) || 0;
    const trWords = trTrim ? (trTrim.replace(/\[pause[^\]]*\]/gi, ' ').match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || []).length : 0;
    const asrState = getCdAsrState(s, info.slotKey);
    const asrMetric = (s.speakingAsrMetrics && s.speakingAsrMetrics[info.slotKey]) || null;
    const asrHintHtml = micSupported ? renderCdAsrHintHtml(asrState.status, asrState.errorCode, isRec, Boolean(trTrim)) : '';
    const selfCheckOpen = !micSupported || Boolean(s.speakingSelfCheckOpen) || asrState.status === 'local-asr-ok';
    const summarySegs = [];
    if (dur > 0) summarySegs.push(`时长 ${dur}s`);
    if (trWords > 0) summarySegs.push(`${trWords}词`);
    if (asrMetric && asrMetric.netWpm > 0) summarySegs.push(`${asrMetric.netWpm} WPM`);
    else if (isRec && micSupported) summarySegs.push(asrState.status === 'network' ? '录音中 · 转写未连网' : '录音中');
    const summaryMeta = summarySegs.join(' · ');
    const hasPrevSlot = Boolean(url || trTrim);
    const startTitle = hasPrevSlot
      ? '点击开始新一轮作答（将自动覆盖本题旧录音与转写）'
      : '点击开始本题录音并计时（再次点击将自动覆盖本题旧内容）';
    const stage = s.stageInfo ? s.stageInfo.stage : 'consolidation';
    const showScaffold = s.mode !== 'exam';

    const scaffoldHtml = showScaffold
      ? `<div class="cd-scaffold-box">
           <strong>🧭 口语分阶脚手架（${cdEsc(s.stageInfo.label || stage)}）</strong>
           ${s.speakingPart === 2
             ? `<div style="margin-top:6px;">💡 Band 7.0–7.5 四段法：<strong>背景定位 (15s) → 细节描绘 (45s) → 具体经历/故事复用 (40s) → 个人反思升华 (20s)</strong>。可复用 8 大核心个人故事素材（人物/地点/物品/经历串联）！</div>`
             : `<div style="margin-top:6px;">💡 Band 7.0–7.5 结构：<strong>Direct Answer (直接观点) → Reason/Example (个人例子) → Contrast/Nuance (补充对比)</strong>，注意自然重音与停顿。</div>`}
         </div>`
      : '';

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
              : `<button type="button" class="btn btn-sm cd-btn-rec-stop" id="cd-sp-rec-stop"><span class="cd-rec-dot"></span> ${s.speakingTimerOnly ? '⏹ 停止计时' : '⏹ 停止录音并保存'} (<span id="cd-sp-rec-clock">${fmtClock(cdState.spRecSec)}</span>)</button>`}
            <button type="button" class="btn btn-sm" id="cd-sp-prev">◀ 上一题</button>
            <button type="button" class="btn btn-sm" id="cd-sp-next">下一题 ▶</button>
          </div>
          ${url ? `<div class="sp-audio-strip cd-audio-strip"><audio controls src="${url}"></audio><div class="sp-audio-actions"><span class="sp-audio-meta" title="本地离线 16kHz 单声道 WAV 格式">🔒 16kHz WAV</span><button type="button" class="btn btn-sm sp-wav-btn" id="cd-sp-dl-wav">⬇️ 导出 .wav</button></div></div>` : ''}
          ${s.speakingPart === 2 ? `<textarea id="cd-sp-prep-note" rows="3" style="width:100%;margin:8px 0;padding:8px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);box-sizing:border-box;" placeholder="Part 2 · 1 分钟准备草稿（仅写关键词）...">${cdEsc(s.speakingPrepNote)}</textarea>` : ''}
          <details class="sp-local-selfcheck" id="cd-sp-local-selfcheck"${selfCheckOpen ? ' open' : ''}>
            <summary class="sp-local-selfcheck-summary"><span class="sp-selfcheck-title">${micSupported ? '本地转写自查' : '文字作答区（无录音降级）'}</span><span class="sp-selfcheck-right">${summaryMeta ? `<span class="sp-selfcheck-meta">${cdEsc(summaryMeta)}</span>` : ''}<span class="sp-selfcheck-toggle${trWords > 0 ? ' is-compact' : ''}" aria-hidden="true"></span></span></summary>
            <div class="sp-local-selfcheck-body">
              ${asrHintHtml}
              <textarea id="cd-sp-transcript" rows="4" style="width:100%;padding:8px;border:1px solid var(--cd-border);border-radius:6px;background:var(--cd-input-bg);color:var(--cd-fg);box-sizing:border-box;" placeholder="${micSupported ? cdEsc(`可留空直接导出 .wav 给 AI 考官盲听；若需本地核对，可${cdGetAsrFallbackHint()}或粘贴英文回答...`) : '当前设备无麦克风，请在此输入英文作答...'}">${cdEsc(tr)}</textarea>
              <div class="cd-selfcheck-note">${micSupported ? '🔒 仅本地自查，有 .wav 录音时不发给 AI 考官' : '无麦克风环境 · 完卷后将以纯文字降级模式打包给 AI 考官'}</div>
            </div>
          </details>
          ${scaffoldHtml}
        </div>
      </div>`;
  }

  function getQuestionNumbersForPartObj(partObj) {
    const out = [];
    if (!partObj || !Array.isArray(partObj.groups)) return out;
    partObj.groups.forEach(g => {
      const r = g && g.range;
      if (Array.isArray(r) && r.length === 2) {
        for (let q = r[0]; q <= r[1]; q++) {
          if (!out.includes(q)) out.push(q);
        }
      } else if (g && Array.isArray(g.items)) {
        g.items.forEach(it => {
          const q = Number(it && it.q);
          if (q && !out.includes(q)) out.push(q);
        });
      }
    });
    return out.sort((a, b) => a - b);
  }

  function renderBottomBarHtml(s) {
    const isExam = s.mode === 'exam';
    if (s.module === 'writing') {
      const tasks = getCdWritingTasksList(s);
      const tabs = tasks.map((t, idx) => {
        const shortLbl = (s.testObj && s.testObj.isNoteExam)
          ? (t.taskType || t.noteId || `Task ${idx + 1}`)
          : (isExam ? `Part ${idx + 1}` : (idx === 0 ? 'Task 1' : 'Task 2'));
        return `<button type="button" class="cd-part-tab ${s.writingTask === t.key ? 'active' : ''}" data-cd-wtask="${cdEsc(t.key)}">${cdEsc(shortLbl)} (${cdWords(s.writingDrafts[t.key])}w)</button>`;
      }).join('');
      const navHint = cdFormatShortcutLabel('Alt+N / Alt+P');
      return `<footer class="cd-bottombar cd-bottombar-idp" id="cd-bottombar"><div class="cd-bot-row"><div class="cd-part-tabs">${tabs}</div><div class="cd-bot-controls"><span class="cd-bot-shortcut">${isExam ? cdEsc(navHint) : `快捷键：${cdEsc(navHint)} 切换 Task`}</span></div></div></footer>`;
    }
    if (s.module === 'speaking') {
      return `<footer class="cd-bottombar cd-bottombar-idp" id="cd-bottombar"><div class="cd-bot-row"><div class="cd-part-tabs">${[1, 2, 3].map(p => `<button type="button" class="cd-part-tab ${s.speakingPart === p ? 'active' : ''}" data-cd-spart="${p}">Part ${p}</button>`).join('')}</div><div class="cd-bot-controls"><button type="button" class="cd-part-tab" id="cd-bot-prev">◀</button><button type="button" class="cd-part-tab" id="cd-bot-next">▶</button></div></div></footer>`;
    }
    const parts = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
    const isPostReview = Boolean(s.submitted && s.reportContextReview);
    const gradeByQ = {};
    if (isPostReview && s.report && Array.isArray(s.report.rows)) {
      s.report.rows.forEach(rw => { if (rw) gradeByQ[rw.q] = rw; });
    }
    const partGroupsHtml = parts.map((p, i) => {
      const pLbl = s.module === 'listening' ? `Part ${p.partNum || (i + 1)}` : `Part ${p.passageNum || (i + 1)}`;
      const pQs = getQuestionNumbersForPartObj(p);
      const ansCnt = pQs.filter(q => Boolean(String(s.answers[String(q)] || '').trim())).length;
      if (i === s.partIdx) {
        const qBtns = pQs.map(q => {
          const answered = Boolean(String(s.answers[String(q)] || '').trim());
          const revCls = isPostReview && gradeByQ[q] ? (gradeByQ[q].correct ? 'is-rev-ok' : 'is-rev-bad') : '';
          const cls = ['cd-qbtn', answered ? 'is-answered' : '', s.activeQ === q ? 'is-active' : '', s.reviewed.has(q) ? 'is-review' : '', revCls].filter(Boolean).join(' ');
          return `<button type="button" class="${cls}" data-cd-navq="${q}">${q}</button>`;
        }).join('');
        return `<div class="cd-bot-part-group is-active" data-cd-part-group="${i}"><button type="button" class="cd-part-tab active" data-cd-part="${i}">${cdEsc(pLbl)}</button><div class="cd-qgrid">${qBtns}</div></div>`;
      }
      return `<button type="button" class="cd-part-tab cd-part-collapsed" data-cd-part="${i}" title="切换到 ${cdEsc(pLbl)} (${ansCnt}/${pQs.length})">${cdEsc(pLbl)} <span class="cd-part-count" data-cd-part-count="${i}">${ansCnt}/${pQs.length}</span></button>`;
    }).join('');
    const revLbl = s.reviewed.has(s.activeQ)
      ? (isExam ? '🚩 Review' : '🚩 已标记')
      : (isExam ? '🏳 Review' : '🏳 标记');
    return `
      <footer class="cd-bottombar cd-bottombar-idp" id="cd-bottombar">
        <div class="cd-bot-row cd-bot-single-row">
          <div class="cd-bot-nav-groups">${partGroupsHtml}</div>
          <div class="cd-bot-controls">
            ${isPostReview ? '' : `<button type="button" class="cd-part-tab cd-bot-review-btn ${s.reviewed.has(s.activeQ) ? 'is-marked' : ''}" id="cd-bot-review" title="标记当前题 Review 复查${cdIsTouchInputMode() ? '' : ` (${cdFormatShortcutLabel('Alt+R')})`}">${revLbl}</button>`}
            <button type="button" class="cd-part-tab cd-bot-step-btn" id="cd-bot-prev" title="上一题${cdIsTouchInputMode() ? '' : ` (${cdFormatShortcutLabel('Alt+P')})`}">◀</button>
            <button type="button" class="cd-part-tab cd-bot-step-btn" id="cd-bot-next" title="下一题${cdIsTouchInputMode() ? '' : ` (${cdFormatShortcutLabel('Alt+N')})`}">▶</button>
          </div>
        </div>
      </footer>`;
  }

  function updateBottomBarDom() {
    const s = cdState.session;
    const bar = document.getElementById('cd-bottombar');
    if (!s || !bar) return;
    const isExam = s.mode === 'exam';
    bar.querySelectorAll('[data-cd-navq]').forEach(btn => {
      const q = Number(btn.dataset.cdNavq);
      btn.classList.toggle('is-answered', Boolean(String(s.answers[String(q)] || '').trim()));
      btn.classList.toggle('is-active', s.activeQ === q);
      btn.classList.toggle('is-review', s.reviewed.has(q));
    });
    const parts = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
    bar.querySelectorAll('[data-cd-part-count]').forEach(sp => {
      const idx = Number(sp.dataset.cdPartCount);
      const pObj = parts[idx];
      if (!pObj) return;
      const pQs = getQuestionNumbersForPartObj(pObj);
      const ansCnt = pQs.filter(q => Boolean(String(s.answers[String(q)] || '').trim())).length;
      sp.textContent = `${ansCnt}/${pQs.length}`;
    });
    const revBtn = document.getElementById('cd-bot-review');
    if (revBtn) {
      const marked = s.reviewed.has(s.activeQ);
      revBtn.textContent = marked ? (isExam ? '🚩 Review' : '🚩 已标记') : (isExam ? '🏳 Review' : '🏳 标记');
      revBtn.classList.toggle('is-marked', marked);
    }
  }

  function getScoreSyncDeltaLabel(s, bandOverride) {
    if (!s || !s.module) return '';
    const modEn = CD_MOD_EN_LABELS[s.module] || s.module;
    const newBandRaw = typeof bandOverride === 'number'
      ? bandOverride
      : (s.report && typeof s.report.band === 'number' ? s.report.band : null);
    if (newBandRaw === null) return '';
    let curBand = null;
    try {
      const data = typeof getMergedData === 'function' ? getMergedData() : null;
      const plan = typeof getStudyPlan === 'function' ? getStudyPlan(data) : null;
      const rawCur = plan && plan.currentScores ? plan.currentScores[s.module] : null;
      if (rawCur !== null && rawCur !== undefined && rawCur !== '' && !isNaN(Number(rawCur))) {
        curBand = Number(rawCur);
      }
    } catch (e) {}
    const nextStr = newBandRaw.toFixed(1);
    if (curBand === null) return `${modEn} — → ${nextStr}`;
    const curStr = curBand.toFixed(1);
    if (curStr === nextStr) return `${modEn} ${curStr} → ${nextStr}`;
    return `${modEn} ${curStr} → ${nextStr}`;
  }

  function launchReadingWrongWordsDrill(missedWords, typoByExpected) {
    const words = Array.isArray(missedWords) ? missedWords : [];
    const seen = new Set();
    const data = typeof getMergedData === 'function' ? getMergedData() : { packs: [], notes: [], knowledge: [], srs: {} };
    const modPacks = Array.isArray(data.packs) ? data.packs.filter(p => p && p.module === 'reading') : [];
    const packLookup = new Map();
    modPacks.forEach(pk => (pk.items || []).forEach(it => {
      const k = String((it && it.w) || '').trim().toLowerCase();
      if (k && !packLookup.has(k)) packLookup.set(k, { ...it, _packTier: pk.tier || 'T2' });
    }));
    const items = [];
    words.forEach(rawW => {
      const w = String(rawW || '').trim();
      const key = w.toLowerCase();
      if (!w || seen.has(key)) return;
      seen.add(key);
      const ref = packLookup.get(key) || null;
      const resolvedM = (ref && ref.m)
        || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('reading', w, { asyncBackfill: true, merged: data }) : '')
        || (typeof getWordMeaning === 'function' ? (getWordMeaning('reading', w) || '') : '');
      const got = (typoByExpected && typoByExpected[key] && typoByExpected[key] !== '(未填)') ? typoByExpected[key] : '';
      items.push({
        w,
        m: resolvedM || '',
        t: (ref && (ref.t || ref._packTier)) || 'T2',
        k: (ref && ref.k) || (w.includes(' ') ? 'phrase' : 'word'),
        tip: got ? `模考误填：${got}` : ((ref && ref.tip) || '本场模考错词'),
        usage: (ref && ref.usage) || null
      });
    });
    if (!items.length) {
      cdToast('本场暂无阅读错词需要速刷！');
      return 0;
    }
    if (typeof trainerState !== 'undefined' && trainerState && trainerState.reading) {
      const st = trainerState.reading;
      st.mode = 'vocab';
      st.source = 'due';
      st.dueChunkIdx = 0;
      st.dueChunks = [items];
      st.dueFullPool = items;
      st.items = items;
      st.idx = 0;
      st.mcqPicked = null;
      st.flipped = false;
      st.lastTiming = null;
      st.roundDone = false;
      st.roundRight = 0;
      st.roundTotal = 0;
      st.roundTimeSum = 0;
      st.roundTimeCount = 0;
      st.roundTimedOut = 0;
      st.roundGaveUp = 0;
      st.roundWrongItems = [];
      st.isRetryWrong = false;
      st.history = {};
      st.maxReachedIdx = 0;
      st.manualSourceLock = true;
      st.previewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
      st._restoredFromSnap = true;
      st._checkedAt = 0;
      const fallbackPool = [
        ...items,
        ...(typeof extractReadingKbVocab === 'function' ? extractReadingKbVocab(data) : []),
        ...modPacks.slice(0, 2).flatMap(p => p.items || [])
      ];
      st.mcqOptions = (typeof buildReadingMcqChoices === 'function')
        ? buildReadingMcqChoices(st.items, 0, fallbackPool)
        : [];
    }
    if (typeof navigateTo === 'function') navigateTo('reading', 'train', { skipLobby: true });
    cdToast(`▶ 已载入本场 ${items.length} 个阅读错词进入精准速刷！`);
    return items.length;
  }

  function renderAiFeedbackCardHtml(s) {
    const ai = s && s.aiFeedback;
    if (!ai) return '';
    const isNoteExam = Boolean(s && s.testObj && s.testObj.isNoteExam);
    const deltaLbl = getScoreSyncDeltaLabel(s, typeof ai.band === 'number' ? ai.band : undefined);
    const critEntries = Object.entries(ai.criteria || {});
    const critLabels = { tr: 'TR/TA', cc: 'CC', lr: 'LR', gra: 'GRA', fc: 'FC', pr: 'PR' };
    return `
      <div class="cd-qgroup cd-ai-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <strong>🤖 ${cdEsc(ai.source || 'AI 考官精批结果')}${ai.band != null ? ` · Overall Band ${Number(ai.band).toFixed(1)}` : ''}</strong>
          ${!isNoteExam ? `<button type="button" class="btn btn-primary btn-sm" id="cd-ai-sync-plan" ${s.syncedToPlan ? 'disabled' : ''}>${s.syncedToPlan ? '✅ 已用实测分同步节奏计划' : `📊 同步节奏计划${deltaLbl ? ` (${cdEsc(deltaLbl)})` : ''}`}</button>` : ''}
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
    const syncDeltaLbl = getScoreSyncDeltaLabel(s);
    const syncBtnText = s.syncedToPlan
      ? `✅ 已回写学习节奏${syncDeltaLbl ? ` (${cdEsc(syncDeltaLbl)})` : ''}`
      : `📊 回写实测分并微调节奏${syncDeltaLbl ? ` (${cdEsc(syncDeltaLbl)})` : ''}`;

    if (s.module === 'listening' || s.module === 'reading') {
      const pct = Math.round((r.rawScore * 100) / Math.max(1, r.totalQuestions));
      const missedList = Array.isArray(r.missedWords) ? r.missedWords : [];
      const rowWrongCount = (r.rows || []).filter(row => row && !row.correct).length;
      const wrongCount = (r.isLegacySummaryOnly && !(r.rows && r.rows.length))
        ? Math.max(0, (Number(r.totalQuestions) || 0) - (Number(r.rawScore) || 0))
        : rowWrongCount;
      const hasContextParts = Boolean(
        s.sectionData && (
          (s.module === 'listening' && Array.isArray(s.sectionData.parts) && s.sectionData.parts.length) ||
          (s.module === 'reading' && Array.isArray(s.sectionData.passages) && s.sectionData.passages.length)
        )
      );
      const missedStripHtml = missedList.length
        ? `<div class="cd-qgroup"><strong style="font-size:13.5px;">🔍 错题高频词速查（点击 📖 查离线牛津词典 / 🎨 辨析）</strong><div class="cd-missed-chips">${missedList.map(w => {
          const vlPill = typeof renderVisualLexiconPillHtml === 'function'
            ? renderVisualLexiconPillHtml(w, { compact: true, allowFamilyFallback: true })
            : '';
          return `<span class="cd-missed-chip"><span>${cdEsc(w)}</span><button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${cdEsc(w)}" title="查牛津离线词典">📖</button>${vlPill}</span>`;
        }).join('')}</div></div>`
        : '';
      const rowsHtml = (r.rows && r.rows.length)
        ? r.rows.map(row => {
            const cleanQuery = row.vocabTerm
              || (isObjectiveVocabWord(row.expected)
                ? String(row.expected || '').replace(/\([^)]*\)/g, '').split('/')[0].trim()
                : '');
            const dictBtn = cleanQuery
              ? ` <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${cdEsc(cleanQuery)}" title="查牛津离线词典">📖</button>`
              : '';
            const qCell = hasContextParts
              ? `<button type="button" class="cd-rep-qjump-btn" data-cd-rep-jump-q="${row.q}" title="定位至原卷 Q${row.q} 上下文">Q${row.q}</button>`
              : `<strong>Q${row.q}</strong>`;
            return `
            <tr class="${row.correct ? 'cd-diff-row-ok' : 'cd-diff-row-bad'}">
              <td>${qCell}</td>
              <td>${s.module === 'listening' ? `Part ${row.partNum}` : `P${row.partNum}`}</td>
              <td>${cdEsc(row.userDisplay || row.user || '(空)')}</td>
              <td><strong>${cdEsc(row.expectedDisplay || row.expected)}</strong>${dictBtn}</td>
              <td>${row.correct ? '✅ 正确' : '❌ 错/漏'}</td>
            </tr>`;
          }).join('')
        : `<tr><td colspan="5" style="text-align:center;padding:16px;opacity:.78;">${(Number(r.totalQuestions) > 0 && Number(r.rawScore) >= Number(r.totalQuestions)) ? '🎉 本场满分全对，无错题记录' : '📜 历史归档仅保留总分摘要（未保存逐题作答明细）'}</td></tr>`;

      let noteReviewExtraHtml = '';
      if (s.testObj && s.testObj.isNoteExam && s.testObj.noteMeta) {
        const nm = s.testObj.noteMeta;
        if (s.module === 'reading' && typeof buildReadingAnatomyHtml === 'function') {
          const notesToShow = (nm.notes || []).filter(n => !s.noteGradedIds || !s.noteGradedIds.length || s.noteGradedIds.includes(n.id));
          if (notesToShow.length) {
            noteReviewExtraHtml = `
              <div class="cd-anatomy-review-box" id="cd-note-anatomy-box">
                <h4 style="margin:0 0 10px;">🔬 个人阅读笔记 · 考官彩色句法解剖回看（①②③④ 联动）</h4>
                ${notesToShow.map(n => `<details open style="margin-bottom:10px;"><summary style="cursor:pointer;font-weight:700;margin-bottom:6px;">${cdEsc(n.id)} · ${cdEsc(n.title || '')}</summary>${buildReadingAnatomyHtml(n)}</details>`).join('')}
              </div>`;
          }
        } else if (s.module === 'listening' && nm.listeningMeta) {
          const metaBlocks = Object.values(nm.listeningMeta).map(({ note, sentenceAudioItems }) => {
            const tips = (sentenceAudioItems || []).filter(it => it.phoneticTip || it.trap).map((it, idx) =>
              `<div style="margin:6px 0;font-size:13px;"><strong>句 ${idx + 1} (${cdEsc((it.blanks || []).join(', '))})：</strong>${it.phoneticTip ? `<div>连读要点：${typeof formatRich === 'function' ? formatRich(it.phoneticTip) : cdEsc(it.phoneticTip)}</div>` : ''}${it.trap ? `<div style="opacity:.82;">易错陷阱：${typeof formatRich === 'function' ? formatRich(it.trap) : cdEsc(it.trap)}</div>` : ''}</div>`
            ).join('');
            const exts = (note && Array.isArray(note.extensions) && note.extensions.length)
              ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--cd-border);">${note.extensions.map(e => `<div style="font-size:12.5px;"><strong>${cdEsc(e.key)}：</strong>${typeof formatRich === 'function' ? formatRich(e.val) : cdEsc(e.val)}</div>`).join('')}</div>`
              : '';
            return (tips || exts) ? `<div class="cd-qgroup"><h4 style="margin:0 0 6px;">🎧 ${cdEsc((note && note.title) || '')} · 连读精析与延伸词族</h4>${tips}${exts}</div>` : '';
          }).join('');
          noteReviewExtraHtml = metaBlocks;
        }
      }

      const replayBannerHtml = (s.testObj && s.testObj.noteMeta && s.testObj.noteMeta.replayEntry)
        ? `<div class="cd-qgroup" style="border-left:4px solid var(--cd-accent);"><strong>📜 历史作答回放（${cdEsc(s.testObj.noteMeta.replayEntry.date || '')}）：</strong>已还原历史填答与标准答案对照，下方可展开考官彩色句法解剖。</div>`
        : (s.fromHistory
          ? `<div class="cd-qgroup" style="border-left:4px solid var(--cd-accent);"><strong>📜 历史模考报告重开${s.historyDate ? `（${cdEsc(s.historyDate)}）` : ''}：</strong>可随时回看原卷上下文、将错词加入 SRS 或同步学习节奏。</div>`
          : '');

      return `
        <div class="cd-report-wrap">
          <div class="cd-report-hero">
            <div>
              <h2 style="margin:0 0 4px;">📊 ${cdEsc(s.testObj.title)} · ${CD_MOD_LABELS[s.module]} 官方式评分报告 ${autoBadgeHtml}</h2>
              <div style="opacity:.8;font-size:13.5px;">答对 <strong>${r.rawScore} / ${r.totalQuestions}</strong>（正确率 ${pct}%） · 用时 ${fmtClock(r.durationSec)} · 错题 ${wrongCount} 题 · 核心错词 ${missedList.length} 个</div>
            </div>
            <div class="cd-band-big">Band ${r.band.toFixed(1)}</div>
          </div>
          ${replayBannerHtml}
          <div class="cd-report-actions">
            ${hasContextParts ? `<button type="button" class="btn btn-accent-soft" id="cd-rep-toggle-context">🔍 回看原卷上下文</button>` : ''}
            ${!(s.testObj && s.testObj.isNoteExam) ? `<button type="button" class="btn btn-primary" id="cd-rep-sync-score" ${s.syncedToPlan ? 'disabled' : ''}>${syncBtnText}</button>` : ''}
            ${missedList.length ? `<button type="button" class="btn btn-accent-soft" id="cd-rep-add-srs" ${s.srsAdded ? 'disabled' : ''}>${s.srsAdded ? '✅ 已加入 SRS' : `📥 错题词一键加入 SRS (${missedList.length})`}</button>` : ''}
            ${(s.srsAdded && missedList.length) ? `<button type="button" class="btn btn-primary" id="cd-rep-drill-missed">▶ 立即速刷这 ${missedList.length} 个错词</button>` : ''}
            <button type="button" class="btn" id="cd-rep-save-note">${s.noteSavedId ? `📝 已存精析笔记 (${cdEsc(s.noteSavedId)}) · 更新` : '📝 错题存为精析笔记'}</button>
            ${nextBtnHtml}
            <button type="button" class="btn" id="cd-rep-back-lobby">返回考场大厅</button>
          </div>
          ${missedStripHtml}
          <div class="cd-rep-filter-bar">
            <strong style="font-size:13.5px;">📋 逐题作答对照表（${r.isLegacySummaryOnly ? (r.rows.length ? `历史错题 ${r.rows.length} 题` : (wrongCount === 0 ? '历史满分全对 · 无错题' : '历史总分摘要')) : `共 ${r.totalQuestions} 题`}）</strong>
            <label class="cd-rep-only-wrong-lbl">
              <input type="checkbox" id="cd-rep-only-wrong" ${s.onlyWrongFilter ? 'checked' : ''}>
              <span>仅看错题 (${wrongCount} 题)</span>
            </label>
          </div>
          <table class="cd-diff-table ${s.onlyWrongFilter ? 'is-only-wrong' : ''}" id="cd-rep-diff-table">
            <thead><tr><th>题号</th><th>部分</th><th>我的作答</th><th>官方参考答案</th><th>判定</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${noteReviewExtraHtml}
        </div>`;
    }

    // Writing or Speaking Report
    const subKeys = s.module === 'writing'
      ? [['tr', 'TR/TA 任务回应'], ['cc', 'CC 连贯衔接'], ['lr', 'LR 词汇资源'], ['gra', 'GRA 语法多样性']]
      : [['fc', 'FC 流利度与连贯'], ['lr', 'LR 词汇资源'], ['gra', 'GRA 语法多样性'], ['pr', 'PR 发音清晰度']];
    const bandOpts = [4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0];
    const wavKeys = s.module === 'speaking' ? Object.keys(s.speakingBlobs) : [];

    let writingNoteExtrasHtml = '';
    const writingNoteMode = s.module === 'writing' && isWritingNoteTasksMode(s);
    const writingReportItems = writingNoteMode ? buildWritingTaskWordCounts(s).items : [];
    if (s.module === 'writing') {
      const activeTask = getActiveWritingTaskObj(s);
      const activeDraft = String(s.writingDrafts[activeTask.key] || '');
      if (s.prevWritingText && typeof buildSentenceDiffHtml === 'function') {
        writingNoteExtrasHtml += `<div class="cd-qgroup"><h4>🔄 较上次作答修改对照（绿=新增，划除=删除）</h4><div style="font-size:14px;line-height:1.7;">${buildSentenceDiffHtml(s.prevWritingText, activeDraft)}</div></div>`;
      }
      const refTasks = writingNoteMode ? getWritingReportTasks(s) : [activeTask];
      refTasks.forEach(t => {
        if (t && Array.isArray(t.writingVersions) && t.writingVersions.length) {
          const refTitle = refTasks.length > 1
            ? `✨ ${cdEsc(t.title || t.taskType || t.key)} · Band 8.0+ 参考范式`
            : '✨ 本题 Band 8.0+ 参考范式';
          writingNoteExtrasHtml += `<div class="cd-qgroup"><h4>${refTitle}</h4>${t.writingVersions.map(v => `<div style="margin-bottom:8px;"><strong>${cdEsc(v.tag || '范式')}</strong><div style="white-space:pre-wrap;margin-top:4px;">${cdEsc(v.text || '')}</div></div>`).join('')}</div>`;
        }
      });
    }
    let speakingNoteExtrasHtml = '';
    if (s.module === 'speaking' && s.testObj && s.testObj.isNoteExam && s.testObj.noteMeta && s.testObj.noteMeta.speakingCardsByPart) {
      const cards = Object.values(s.testObj.noteMeta.speakingCardsByPart).filter(Boolean);
      const blocks = cards.map(c => {
        const vers = (c.versions || []).map(v => `<div style="margin:6px 0;"><strong>${cdEsc(v.tag || 'Band 8.0+')}</strong><div>${cdEsc(v.text || '')}</div></div>`).join('');
        const ids = (c.idioms || []).map(x => `<span class="cd-missed-chip">${cdEsc(x.phrase)} · ${cdEsc(x.meaning)}</span>`).join('');
        return (vers || ids) ? `<div class="cd-qgroup"><h4 style="margin:0 0 8px;">🗣️ ${cdEsc(c.part || '')} · ${cdEsc(c.title || c.id)} 范答与地道词块</h4>${vers}${ids ? `<div class="cd-missed-chips">${ids}</div>` : ''}</div>` : '';
      }).join('');
      speakingNoteExtrasHtml = blocks;
    }

    const writingHeroSummary = writingNoteMode
      ? writingReportItems.map(it => `${cdEsc(it.shortLabel)}: ${it.wc} 词`).join(' / ')
      : `Task 1: ${r.wc1} 词 / Task 2: ${r.wc2} 词`;
    const writingDraftCardsHtml = writingNoteMode
      ? writingReportItems.map(it => `<div class="cd-qgroup"><h4>${cdEsc(it.label)} (${it.wc} words)</h4>${it.prompt ? `<div style="font-size:12.5px;opacity:.75;margin-bottom:8px;white-space:pre-wrap;">${cdEsc(it.prompt)}</div>` : ''}<div style="white-space:pre-wrap;font-size:14px;">${cdEsc(it.text || '(未作答)')}</div></div>`).join('')
      : `<div class="cd-qgroup"><h4>Task 1 (${r.wc1} words)</h4><div style="white-space:pre-wrap;font-size:14px;">${cdEsc(s.writingDrafts.task1 || '(未作答)')}</div></div>
         ${s.sectionData && s.sectionData.task2 ? `<div class="cd-qgroup"><h4>Task 2 (${r.wc2} words)</h4><div style="white-space:pre-wrap;font-size:14px;">${cdEsc(s.writingDrafts.task2 || '(未作答)')}</div></div>` : ''}`;

    return `
      <div class="cd-report-wrap">
        <div class="cd-report-hero">
          <div>
            <h2 style="margin:0 0 4px;">📊 ${cdEsc(s.testObj.title)} · ${CD_MOD_LABELS[s.module]} 完卷复盘与 AI 精批闭环 ${autoBadgeHtml}</h2>
            <div style="opacity:.8;font-size:13.5px;">用时 ${fmtClock(r.durationSec)}${s.module === 'writing' ? ` · ${writingHeroSummary}` : ` · 已录制 ${wavKeys.length} 段音频`}</div>
          </div>
          <div class="cd-band-big" id="cd-rep-overall-band">Band ${r.band.toFixed(1)}</div>
        </div>
        <div class="cd-report-actions">
          <button type="button" class="btn btn-primary" id="cd-rep-copy-ai">📋 一键复制 4 维度考官批改包 (发给 AI 精批)</button>
          <button type="button" class="btn btn-accent-soft" id="cd-rep-import-ai">📥 导入 AI 批改 JSON</button>
          <button type="button" class="btn" id="cd-rep-save-note">${s.noteSavedId ? `📝 已存永久笔记 (${cdEsc(s.noteSavedId)}) · 更新` : '📝 一键转为永久精析笔记'}</button>
          ${!(s.testObj && s.testObj.isNoteExam) ? `<button type="button" class="btn btn-accent-soft" id="cd-rep-sync-score" ${s.syncedToPlan ? 'disabled' : ''}>${syncBtnText}</button>` : ''}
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
          ${writingNoteExtrasHtml}
          ${writingDraftCardsHtml}
        ` : `
          <div class="cd-qgroup">
            <h4>🎙️ 本次口语录音导出 (.wav)</h4>
            ${wavKeys.length ? wavKeys.map(k => `<div style="display:flex;align-items:center;gap:10px;margin:6px 0;flex-wrap:wrap;"><strong>${cdEsc(k)}</strong><audio controls src="${s.speakingUrls[k]}" style="height:32px;max-width:100%;"></audio><button type="button" class="btn btn-sm" data-cd-rep-wav="${cdEsc(k)}">⬇️ 导出 .wav</button></div>`).join('') : '<div style="opacity:.75;">本次未录制麦克风音频，可直接复制转写批改包。</div>'}
          </div>
          ${speakingNoteExtrasHtml}
        `}
      </div>`;
  }

  // ---- Inline Pre-Submit Check Panel & Exit Confirm Dialog (Zero window.confirm) ----
  function openPreSubmitModal() {
    const s = cdState.session;
    const bd = document.getElementById('cd-confirm-backdrop');
    const dlg = document.getElementById('cd-confirm-dialog');
    if (!s || !bd || !dlg) {
      if (s && !s.submitted) submitCurrentModule();
      return;
    }

    let bodyHtml = '';
    if (s.module === 'listening' || s.module === 'reading') {
      const qNums = getQuestionNumbersForSession(s);
      const answered = qNums.filter(q => Boolean(String(s.answers[String(q)] || '').trim()));
      const unanswered = qNums.filter(q => !String(s.answers[String(q)] || '').trim());
      const reviewedList = qNums.filter(q => s.reviewed && s.reviewed.has(q));
      bodyHtml = `
        <h3 style="margin:0 0 6px;">📋 交卷前检查 · ${CD_MOD_LABELS[s.module]}</h3>
        <div class="cd-presubmit-stats">
          <span class="cd-presubmit-pill ${unanswered.length === 0 ? 'is-ok' : ''}">已答 ${answered.length} / ${qNums.length}</span>
          ${unanswered.length ? `<span class="cd-presubmit-pill is-warn">未答 ${unanswered.length} 题</span>` : `<span class="cd-presubmit-pill is-ok">✓ 全部已作答</span>`}
          ${reviewedList.length ? `<span class="cd-presubmit-pill is-warn">🚩 标记 Review ${reviewedList.length} 题</span>` : ''}
        </div>
        ${unanswered.length ? `
          <div class="cd-presubmit-section">
            <div class="cd-presubmit-label">未答题号（点击直达补答）：</div>
            <div class="cd-presubmit-qlist">${unanswered.map(q => `<button type="button" class="cd-presubmit-qchip" data-cd-presubmit-jump="${q}">Q${q}</button>`).join('')}</div>
          </div>` : ''}
        ${reviewedList.length ? `
          <div class="cd-presubmit-section">
            <div class="cd-presubmit-label">🚩 已标记 Review 题号（点击直达复查）：</div>
            <div class="cd-presubmit-qlist">${reviewedList.map(q => `<button type="button" class="cd-presubmit-qchip is-review" data-cd-presubmit-jump="${q}">Q${q}</button>`).join('')}</div>
          </div>` : ''}
        <div class="cd-presubmit-actions">
          <button type="button" class="btn btn-sm" id="cd-confirm-cancel">← 返回继续检查</button>
          <button type="button" class="btn btn-primary btn-sm" id="cd-confirm-ok">✓ 确认交卷评分</button>
        </div>`;
    } else if (s.module === 'writing') {
      const tasks = getCdWritingTasksList(s);
      bodyHtml = `
        <h3 style="margin:0 0 6px;">📋 交卷前检查 · 写作</h3>
        <div class="cd-presubmit-stats">
          ${tasks.map(t => {
            const wc = cdWords(s.writingDrafts[t.key]);
            const minW = Number(t.minWords) || 250;
            return `<span class="cd-presubmit-pill ${wc >= minW ? 'is-ok' : 'is-warn'}">${cdEsc(t.taskType || t.key.toUpperCase())}: ${wc} / ${minW} 词</span>`;
          }).join('')}
        </div>
        <div class="cd-presubmit-section">
          <div class="cd-presubmit-label">快速跳转完善：</div>
          <div class="cd-presubmit-qlist">${tasks.map(t => `<button type="button" class="cd-presubmit-qchip" data-cd-presubmit-wtask="${cdEsc(t.key)}">${cdEsc(t.taskType || t.key.toUpperCase())}</button>`).join('')}</div>
        </div>
        <div class="cd-presubmit-actions">
          <button type="button" class="btn btn-sm" id="cd-confirm-cancel">← 返回继续写作</button>
          <button type="button" class="btn btn-primary btn-sm" id="cd-confirm-ok">✓ 确认交卷评分</button>
        </div>`;
    } else {
      const recCnt = Object.keys(s.speakingBlobs || {}).length;
      const trCnt = Object.values(s.speakingTranscripts || {}).filter(v => String(v || '').trim()).length;
      bodyHtml = `
        <h3 style="margin:0 0 6px;">📋 交卷前检查 · 口语</h3>
        <div class="cd-presubmit-stats">
          <span class="cd-presubmit-pill ${recCnt > 0 ? 'is-ok' : ''}">🎙️ 已录制音频 ${recCnt} 段</span>
          <span class="cd-presubmit-pill">📝 文字自查 ${trCnt} 段</span>
        </div>
        <div class="cd-presubmit-actions">
          <button type="button" class="btn btn-sm" id="cd-confirm-cancel">← 返回继续作答</button>
          <button type="button" class="btn btn-primary btn-sm" id="cd-confirm-ok">✓ 结束模考 · 进入复盘</button>
        </div>`;
    }

    dlg.innerHTML = bodyHtml;
    bd.style.display = 'flex';
    const closeM = () => { bd.style.display = 'none'; };
    const cancelBtn = dlg.querySelector('#cd-confirm-cancel');
    const okBtn = dlg.querySelector('#cd-confirm-ok');
    if (cancelBtn) cancelBtn.addEventListener('click', closeM);
    if (okBtn) okBtn.addEventListener('click', () => { closeM(); submitCurrentModule(); });
    dlg.querySelectorAll('[data-cd-presubmit-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = Number(btn.dataset.cdPresubmitJump);
        closeM();
        jumpToQuestion(q);
      });
    });
    dlg.querySelectorAll('[data-cd-presubmit-wtask]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.cdPresubmitWtask;
        closeM();
        switchCdWritingTask(k);
      });
    });
  }

  function openExitConfirmModal() {
    const s = cdState.session;
    const bd = document.getElementById('cd-confirm-backdrop');
    const dlg = document.getElementById('cd-confirm-dialog');
    if (!s || s.submitted || !bd || !dlg) {
      closeExamOverlay();
      return;
    }
    const preservesNoteWritingDraft = Boolean(s.testObj && s.testObj.isNoteExam && s.module === 'writing');
    const exitWarnMsg = preservesNoteWritingDraft
      ? '当前模块尚未交卷评分。退出考场将返回主界面（个人笔记写作草稿已自动暂存）。'
      : '当前模块尚未交卷评分。退出考场将返回主界面，本场未交卷作答（含真卷写作草稿与客观题填答）将被清空。';
    dlg.innerHTML = `
      <h3 style="margin:0 0 8px;">🚪 确认退出当前考场？</h3>
      <div style="font-size:13.5px;line-height:1.6;opacity:.88;">${exitWarnMsg}</div>
      <div class="cd-presubmit-actions">
        <button type="button" class="btn btn-primary btn-sm" id="cd-confirm-cancel">← 继续答题</button>
        <button type="button" class="btn btn-sm" id="cd-confirm-ok">确认退出考场</button>
      </div>`;
    bd.style.display = 'flex';
    const closeM = () => { bd.style.display = 'none'; };
    const cancelBtn = dlg.querySelector('#cd-confirm-cancel');
    const okBtn = dlg.querySelector('#cd-confirm-ok');
    if (cancelBtn) cancelBtn.addEventListener('click', closeM);
    if (okBtn) okBtn.addEventListener('click', () => { closeM(); closeExamOverlay(); });
  }

  function runOverlayCleanup(ov) {
    if (!ov) return;
    if (ov.classList && typeof ov.classList.remove === 'function') {
      ov.classList.remove('cd-is-resizing');
    }
    if (Array.isArray(ov._cdCleanupFns)) {
      while (ov._cdCleanupFns.length) {
        const fn = ov._cdCleanupFns.pop();
        try { if (typeof fn === 'function') fn(); } catch (e) {}
      }
    }
  }

  // ---- Bind All Exam Overlay Interactions (In-Place DOM Updates, Zero Destructive Redraws) ----
  function bindExamOverlayEvents(ov) {
    const s = cdState.session;
    if (!s) return;
    runOverlayCleanup(ov);
    ov._cdCleanupFns = [];
    const addTrackedListener = (target, type, fn, opts) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, opts);
      ov._cdCleanupFns.push(() => {
        try { target.removeEventListener(type, fn, opts); } catch (e) {}
      });
    };

    const b = (id, fn) => { const el = ov.querySelector('#' + id); if (el) el.addEventListener('click', fn); };
    const timerEl = ov.querySelector('#cd-timer-el');
    if (timerEl) {
      timerEl.addEventListener('mouseenter', () => {
        if (s.mode === 'exam' && s.remainSec > 300 && !s.timerHidden && !s.timerShowSec && !isListeningExamAudioDriven(s)) {
          s._timerHover = true;
          updateTimerDom();
        }
      });
      timerEl.addEventListener('mouseleave', () => {
        if (s._timerHover) {
          s._timerHover = false;
          updateTimerDom();
        }
      });
    }
    b('cd-timer-el', () => {
      if (s.submitted) return;
      if (s.pausedByReload) {
        resumeCdSessionFromReload();
        cdToast('⏱ 已恢复考场倒计时');
        return;
      }
      if (isListeningExamAudioDriven(s)) return;
      if (s.mode === 'exam' && s.remainSec > 300) {
        if (!s.timerHidden && !s.timerShowSec) s.timerShowSec = true;
        else if (s.timerShowSec) { s.timerShowSec = false; s.timerHidden = true; }
        else { s.timerHidden = false; }
      } else {
        s.timerHidden = !s.timerHidden;
      }
      updateTimerDom();
      triggerCdSnapSave();
    });
    // Settings popover toggle (IN-PLACE, ZERO redraw!)
    const setSettingsOpenInPlace = open => {
      s.settingsOpen = Boolean(open);
      const pop = ov.querySelector('#cd-settings-popover');
      if (pop) pop.style.display = s.settingsOpen ? 'flex' : 'none';
      const btn = ov.querySelector('#cd-btn-settings');
      if (btn) btn.classList.toggle('active', s.settingsOpen);
    };
    b('cd-btn-settings', ev => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      setSettingsOpenInPlace(!s.settingsOpen);
    });
    // Official IDP Hide Screen cover toggle (IN-PLACE, ZERO redraw, timer keeps running!)
    const setHideScreenInPlace = open => {
      s.hideScreenOpen = Boolean(open);
      const scr = ov.querySelector('#cd-hide-screen');
      if (scr) scr.style.display = s.hideScreenOpen ? 'flex' : 'none';
      if (s.hideScreenOpen) setSettingsOpenInPlace(false);
    };
    b('cd-btn-hide', () => setHideScreenInPlace(true));
    b('cd-btn-resume-hide', () => setHideScreenInPlace(false));
    addTrackedListener(ov, 'scroll', hideHlMenu, CD_PASSIVE_CAPTURE);
    addTrackedListener(ov, 'click', ev => {
      if (!s.settingsOpen) return;
      const t = ev.target;
      if (t && typeof t.closest === 'function' && !t.closest('.cd-settings-wrap')) {
        setSettingsOpenInPlace(false);
      }
    });
    // Contrast toggle: IN-PLACE attribute & button active update (ZERO renderExamOverlay!)
    ov.querySelectorAll('[data-cd-contrast]').forEach(btn => btn.addEventListener('click', () => {
      s.contrast = btn.dataset.cdContrast;
      ov.setAttribute('data-cd-contrast', s.contrast);
      const hlM = document.getElementById('cd-hl-menu');
      if (hlM && typeof hlM.setAttribute === 'function') hlM.setAttribute('data-cd-contrast', s.contrast);
      const npEl = document.getElementById('cd-note-popover');
      if (npEl && typeof npEl.setAttribute === 'function') npEl.setAttribute('data-cd-contrast', s.contrast);
      ov.querySelectorAll('[data-cd-contrast]').forEach(x => x.classList.toggle('active', x.dataset.cdContrast === s.contrast));
      if (typeof syncMasterVolumePopoverContrast === 'function') syncMasterVolumePopoverContrast(s.contrast);
      triggerCdSnapSave();
    }));
    // Font size toggle: IN-PLACE attribute & button active update (ZERO renderExamOverlay!)
    ov.querySelectorAll('[data-cd-font]').forEach(btn => btn.addEventListener('click', () => {
      s.fontSize = btn.dataset.cdFont;
      ov.setAttribute('data-cd-font', s.fontSize);
      ov.querySelectorAll('[data-cd-font]').forEach(x => x.classList.toggle('active', x.dataset.cdFont === s.fontSize));
      triggerCdSnapSave();
    }));
    // One-tap 50/50 split-pane reset in Settings (IN-PLACE, ZERO redraw!)
    b('cd-btn-reset-split', () => {
      let resetAny = false;
      const mainSplit = ov.querySelector('#cd-split .cd-pane-left');
      if (mainSplit || s.module === 'reading' || s.module === 'writing') {
        s.splitPct = 50;
        if (mainSplit) mainSplit.style.flex = '0 0 50.0%';
        resetAny = true;
      }
      const mapLefts = ov.querySelectorAll('.cd-map-split .cd-map-left');
      if ((mapLefts && mapLefts.length) || (s.module === 'listening' && hasActiveSplitPaneForSession(s))) {
        s.mapSplitPct = 50;
        if (mapLefts) mapLefts.forEach(el => { el.style.flex = '0 0 50.0%'; });
        resetAny = true;
      }
      if (resetAny) {
        triggerCdSnapSave();
        cdToast('⚖️ 已重置分栏比例为 50/50');
      }
      setSettingsOpenInPlace(false);
    });
    // Scratchpad toggle: IN-PLACE display toggle (preserves writing Ctrl+Z stack & highlights!)
    const setScratchOpenInPlace = open => {
      s.scratchOpen = Boolean(open);
      const box = ov.querySelector('#cd-scratchpad');
      if (box) box.style.display = s.scratchOpen ? 'flex' : 'none';
      const btn = ov.querySelector('#cd-btn-scratch');
      if (btn) btn.classList.toggle('active', s.scratchOpen);
      if (s.scratchOpen) {
        setSettingsOpenInPlace(false);
        const ta = ov.querySelector('#cd-scratch-ta');
        if (ta) cdFocusForExplicitTyping(ta);
      }
      triggerCdSnapSave();
    };
    b('cd-btn-scratch', () => setScratchOpenInPlace(!s.scratchOpen));
    b('cd-scratch-close', () => setScratchOpenInPlace(false));
    const sta = ov.querySelector('#cd-scratch-ta');
    if (sta) sta.addEventListener('input', () => { s.scratchpad = sta.value; triggerCdSnapSave(); });

    // Help modal toggle: IN-PLACE display toggle (ZERO renderExamOverlay!)
    const setHelpOpenInPlace = open => {
      s.helpOpen = Boolean(open);
      const hbdEl = ov.querySelector('#cd-help-backdrop');
      if (s.helpOpen) {
        const dlg = ov.querySelector('#cd-help-dialog');
        if (dlg) {
          dlg.innerHTML = renderCdHelpModalInnerHtml();
          const closeBtn = dlg.querySelector('#cd-help-close');
          if (closeBtn) closeBtn.addEventListener('click', () => setHelpOpenInPlace(false));
        }
      }
      if (hbdEl) hbdEl.style.display = s.helpOpen ? 'flex' : 'none';
    };
    b('cd-btn-help', () => setHelpOpenInPlace(true));
    b('cd-help-close', () => setHelpOpenInPlace(false));
    const hbd = ov.querySelector('#cd-help-backdrop');
    if (hbd) hbd.addEventListener('click', e => { if (e.target === hbd) setHelpOpenInPlace(false); });

    const cbd = ov.querySelector('#cd-confirm-backdrop');
    if (cbd) cbd.addEventListener('click', e => { if (e.target === cbd) cbd.style.display = 'none'; });

    const setAiModalOpenInPlace = open => {
      s.aiModalOpen = Boolean(open);
      const abdEl = ov.querySelector('#cd-ai-import-backdrop');
      if (abdEl) abdEl.style.display = s.aiModalOpen ? 'flex' : 'none';
    };
    b('cd-ai-import-cancel', () => setAiModalOpenInPlace(false));
    const abd = ov.querySelector('#cd-ai-import-backdrop');
    if (abd) abd.addEventListener('click', e => { if (e.target === abd) setAiModalOpenInPlace(false); });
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
      if (s.testObj && s.testObj.isNoteExam) {
        writeBackNoteExamFeedbackToMemory(s, { aiData: res.data });
        cdToast(`✅ 已导入 AI 批改${res.data.band != null ? `（Band ${res.data.band.toFixed(1)}）` : ''}并写入本篇笔记！`);
      } else {
        const updatedRec = makeAttemptRecord(s, s.report ? s.report.band : null, { syncedToPlan: s.syncedToPlan });
        cdSaveAttempt(updatedRec, false);
        cdToast(`✅ 已导入 AI 批改${res.data.band != null ? `（Band ${res.data.band.toFixed(1)}）` : ''}并回挂至模考记录！`);
      }
      renderExamOverlay();
      triggerCdSnapSaveImmediate();
    });
    b('cd-btn-submit', () => {
      if (!s.submitted) openPreSubmitModal();
    });
    b('cd-btn-exit', () => {
      if (!s.submitted) openExitConfirmModal();
      else closeExamOverlay();
    });

    const vol = ov.querySelector('#cd-vol-slider');
    if (vol) vol.addEventListener('input', () => {
      const nextV = Number(vol.value);
      s.listenVolume = nextV;
      if (typeof setMasterVolume === 'function') setMasterVolume(nextV);
      else if (cdState.audioEl) cdState.audioEl.volume = nextV;
    });
    const topMount = ov.querySelector('#cd-top-mount-audio');
    const topInp = ov.querySelector('#cd-top-audio-input');
    const triggerFolderMountPicker = () => {
      if (topInp) topInp.click();
    };
    if (topMount && topInp) {
      topMount.addEventListener('click', triggerFolderMountPicker);
      topInp.addEventListener('change', () => {
        const cnt = handleAudioFolderFiles(topInp.files, {
          preferredBookId: s.testObj && s.testObj.bookId
        });
        try { topInp.value = ''; } catch (e) {}
        const parts = (s.sectionData && s.sectionData.parts) || [];
        const curPart = parts[s.partIdx] || parts[0];
        const resolved = curPart ? resolvePartAudioSrc(s.testObj, curPart) : null;
        if (cnt > 0 && resolved && resolved.mounted) {
          resetListeningAudioEl({ clearError: true });
          s.listenProgressPct = 0;
          cdToast(`✅ 已挂载 ${cnt} 段听力 MP3，当前 Part ${curPart.partNum || (s.partIdx + 1)} (${resolved.label}) 已就绪！`);
        } else if (cnt > 0) {
          const expName = (resolved && resolved.expectedFile) || `Part ${(curPart && curPart.partNum) || (s.partIdx + 1)} MP3`;
          cdToast(`已识别 ${cnt} 段音频，但未包含当前套题 ${expName}（请检查所选目录）`);
        } else {
          cdToast('未识别到匹配的剑桥听力 MP3（支持如 cam18/t3_p1.mp3、C18T3P1.mp3、Test 3/Part 1.mp3、18-3-1.mp3）');
        }
        renderExamOverlay();
      });
    }

    // Reusable Draggable Split Pane Helper (Reading Passage|Questions, Writing Prompt|Editor, Listening Map|Matrix)
    const bindResizableSplitter = (splitterEl, wrapEl, leftPaneEl, opts) => {
      if (!splitterEl || !wrapEl || !leftPaneEl) return;
      const minPct = (opts && opts.minPct) || 28;
      const maxPct = (opts && opts.maxPct) || 72;
      const resetPct = (opts && opts.resetPct) || 50;
      const getPct = (opts && opts.getPct) || (() => 50);
      const setPct = (opts && opts.setPct) || (() => {});

      const applyPct = pct => {
        const clamped = Math.max(minPct, Math.min(maxPct, pct));
        setPct(clamped);
        leftPaneEl.style.flex = `0 0 ${clamped.toFixed(1)}%`;
      };
      splitterEl.addEventListener('dblclick', () => {
        applyPct(resetPct);
        triggerCdSnapSave();
      });
      splitterEl.addEventListener('keydown', ev => {
        if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          applyPct(getPct() - 2);
          triggerCdSnapSave();
        } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
          ev.preventDefault();
          applyPct(getPct() + 2);
          triggerCdSnapSave();
        } else if (ev.key === 'Home' || ev.key === 'Enter') {
          ev.preventDefault();
          applyPct(resetPct);
          triggerCdSnapSave();
        }
      });
      const applyDragPos = (clientX, clientY) => {
        const rect = wrapEl.getBoundingClientRect();
        const isCol = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
          && window.getComputedStyle(wrapEl).flexDirection === 'column';
        const pct = isCol
          ? Math.max(22, Math.min(78, ((clientY - rect.top) / Math.max(1, rect.height)) * 100))
          : ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
        applyPct(pct);
      };
      if (typeof window !== 'undefined' && 'PointerEvent' in window) {
        splitterEl.addEventListener('pointerdown', ev => {
          ev.preventDefault();
          const pid = ev.pointerId;
          splitterEl.classList.add('is-dragging');
          ov.classList.add('cd-is-resizing');
          if (typeof splitterEl.setPointerCapture === 'function' && pid != null) {
            try { splitterEl.setPointerCapture(pid); } catch (e) {}
          }
          const onMove = mv => {
            if (pid != null && mv.pointerId != null && mv.pointerId !== pid) return;
            applyDragPos(mv.clientX, mv.clientY);
          };
          const cleanupDrag = () => {
            splitterEl.classList.remove('is-dragging');
            ov.classList.remove('cd-is-resizing');
            if (typeof splitterEl.releasePointerCapture === 'function' && pid != null) {
              try {
                if (!splitterEl.hasPointerCapture || splitterEl.hasPointerCapture(pid)) splitterEl.releasePointerCapture(pid);
              } catch (e) {}
            }
            splitterEl.removeEventListener('pointermove', onMove);
            splitterEl.removeEventListener('pointerup', onUp);
            splitterEl.removeEventListener('pointercancel', onUp);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
          };
          const onUp = upEv => {
            if (pid != null && upEv && upEv.pointerId != null && upEv.pointerId !== pid) return;
            cleanupDrag();
            triggerCdSnapSave();
          };
          ov._cdCleanupFns.push(cleanupDrag);
          splitterEl.addEventListener('pointermove', onMove);
          splitterEl.addEventListener('pointerup', onUp);
          splitterEl.addEventListener('pointercancel', onUp);
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });
      } else {
        splitterEl.addEventListener('touchstart', ev => {
          if (!ev.touches || !ev.touches.length) return;
          ev.preventDefault();
          splitterEl.classList.add('is-dragging');
          ov.classList.add('cd-is-resizing');
          const onTouchMove = mv => {
            if (!mv.touches || !mv.touches.length) return;
            mv.preventDefault();
            applyDragPos(mv.touches[0].clientX, mv.touches[0].clientY);
          };
          const cleanupTouch = () => {
            splitterEl.classList.remove('is-dragging');
            ov.classList.remove('cd-is-resizing');
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('touchcancel', onTouchEnd);
          };
          const onTouchEnd = () => {
            cleanupTouch();
            triggerCdSnapSave();
          };
          ov._cdCleanupFns.push(cleanupTouch);
          window.addEventListener('touchmove', onTouchMove, { passive: false });
          window.addEventListener('touchend', onTouchEnd);
          window.addEventListener('touchcancel', onTouchEnd);
        }, { passive: false });
      }
    };

    const splitter = ov.querySelector('#cd-splitter');
    const splitWrap = ov.querySelector('#cd-split');
    if (splitter && splitWrap) {
      bindResizableSplitter(splitter, splitWrap, splitWrap.querySelector('.cd-pane-left'), {
        minPct: 28,
        maxPct: 72,
        resetPct: 50,
        getPct: () => s.splitPct || 50,
        setPct: v => { s.splitPct = v; }
      });
    }
    ov.querySelectorAll('.cd-map-split[data-cd-map-split]').forEach(mapWrap => {
      const mSplitter = mapWrap.querySelector('.cd-map-splitter');
      const mLeft = mapWrap.querySelector('.cd-map-left');
      bindResizableSplitter(mSplitter, mapWrap, mLeft, {
        minPct: 32,
        maxPct: 68,
        resetPct: 50,
        getPct: () => s.mapSplitPct || 52,
        setPct: v => { s.mapSplitPct = v; }
      });
    });

    if (s.submitted && s.reportContextReview) {
      b('cd-rep-back-report', () => {
        if (s.module === 'listening') resetListeningAudioEl({ clearError: true });
        s.reportContextReview = false;
        renderExamOverlay();
      });
      const switchReviewPart = idx => {
        s.partIdx = idx;
        const list = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
        const firstG = list[idx] && list[idx].groups && list[idx].groups[0];
        if (firstG && firstG.range) s.activeQ = firstG.range[0];
        if (s.module === 'listening') {
          resetListeningAudioEl({ clearError: true });
          s.listenProgressPct = 0;
        }
        renderExamOverlay();
      };
      ov.querySelectorAll('[data-cd-ctx-part], [data-cd-part]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.cdCtxPart !== undefined ? btn.dataset.cdCtxPart : btn.dataset.cdPart);
          if (!isNaN(idx)) switchReviewPart(idx);
        });
      });
      ov.querySelectorAll('[data-cd-navq]').forEach(btn => {
        btn.addEventListener('click', () => {
          const q = Number(btn.dataset.cdNavq);
          if (!q) return;
          const targetPart = findPartIndexForQ(s, q);
          s.activeQ = q;
          if (targetPart !== s.partIdx) {
            s.partIdx = targetPart;
            renderExamOverlay();
          } else {
            updateBottomBarDom();
          }
          setTimeout(() => {
            const curOv = document.getElementById('cd-exam-overlay');
            const anchor = curOv && curOv.querySelector(`[data-q-anchor="${q}"]`);
            if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 30);
        });
      });
      b('cd-bot-prev', () => stepQuestion(-1));
      b('cd-bot-next', () => stepQuestion(1));
      b('cd-btn-transcript', () => {
        s.showTranscript = !s.showTranscript;
        syncListeningControlsDom();
      });
      b('cd-btn-audio-toggle', () => {
        const parts = (s.sectionData && s.sectionData.parts) || [];
        const curPart = parts[s.partIdx] || parts[0];
        const info = curPart ? resolvePartAudioSrc(s.testObj, curPart) : null;
        const expectedKey = `${(s.testObj && s.testObj.id) || ''}:${s.partIdx}:${(info && info.src) || ''}`;
        const au = cdState.audioEl;
        if (!au || !au.src || au.error || cdState.audioLoadedKey !== expectedKey) {
          playListeningPart(s.partIdx);
          return;
        }
        if (au.paused) {
          const p = au.play();
          if (p && typeof p.then === 'function') p.then(() => syncListeningControlsDom()).catch(() => {});
        } else {
          au.pause();
          syncListeningControlsDom();
        }
      });
      b('cd-btn-audio-back', () => { if (cdState.audioEl) cdState.audioEl.currentTime = Math.max(0, cdState.audioEl.currentTime - 5); });
      b('cd-btn-audio-fwd', () => { if (cdState.audioEl && cdState.audioEl.duration) cdState.audioEl.currentTime = Math.min(cdState.audioEl.duration, cdState.audioEl.currentTime + 5); });
      ov.querySelectorAll('[data-cd-speed]').forEach(btn => btn.addEventListener('click', () => {
        s.listenSpeed = Number(btn.dataset.cdSpeed) || 1.0;
        if (cdState.audioEl) cdState.audioEl.playbackRate = s.listenSpeed;
        syncListeningControlsDom();
      }));
      const revBar = ov.querySelector('#cd-audio-bar');
      if (revBar) {
        revBar.addEventListener('click', ev => {
          if (!cdState.audioEl || !cdState.audioEl.duration) return;
          const r = revBar.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width)));
          cdState.audioEl.currentTime = frac * cdState.audioEl.duration;
        });
      }
      b('cd-btn-tts-part', () => playListeningTtsSinglePass());
      return;
    }

    if (s.submitted) {
      b('cd-rep-back-lobby', () => closeExamOverlay());
      b('cd-rep-toggle-context', () => {
        s.reportContextReview = true;
        // Jump to the first part containing a mistake if any
        const firstWrong = s.report && Array.isArray(s.report.rows) ? s.report.rows.find(rw => rw && !rw.correct) : null;
        if (firstWrong && firstWrong.q) {
          s.partIdx = findPartIndexForQ(s, firstWrong.q);
          s.activeQ = firstWrong.q;
        }
        renderExamOverlay();
      });
      ov.querySelectorAll('[data-cd-rep-jump-q]').forEach(btn => {
        btn.addEventListener('click', () => {
          const q = Number(btn.dataset.cdRepJumpQ);
          if (!q) return;
          s.reportContextReview = true;
          s.partIdx = findPartIndexForQ(s, q);
          s.activeQ = q;
          renderExamOverlay();
          setTimeout(() => {
            const curOv = document.getElementById('cd-exam-overlay');
            const anchor = curOv && curOv.querySelector(`[data-q-anchor="${q}"]`);
            if (anchor && anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 30);
        });
      });
      b('cd-rep-next-mod', () => {
        const nextMod = s.suiteQueue && s.suiteQueue[s.suiteQueue.indexOf(s.module) + 1];
        if (nextMod) openCdExamSession(s.testObj, nextMod, s.mode, s.suiteQueue);
      });
      const doSyncScoreToPlan = () => {
        if (s.testObj && s.testObj.isNoteExam) {
          cdToast('ℹ️ 个人笔记抽测不覆盖全局学习节奏实测分');
          return;
        }
        const deltaBefore = getScoreSyncDeltaLabel(s);
        s.syncedToPlan = true;
        const rec = makeAttemptRecord(s, s.report.band, { syncedToPlan: true });
        cdSaveAttempt(rec, true);
        cdToast(`✅ 已回写 ${deltaBefore || `${CD_MOD_LABELS[s.module]} Band ${rec.band.toFixed(1)}`}，学习节奏与阶段权重已自动更新！`);
        renderExamOverlay();
        triggerCdSnapSaveImmediate();
      };
      b('cd-rep-sync-score', doSyncScoreToPlan);
      b('cd-ai-sync-plan', doSyncScoreToPlan);
      b('cd-rep-import-ai', () => setAiModalOpenInPlace(true));
      b('cd-rep-save-note', () => {
        const nid = saveCdSessionAsPermanentNote(s);
        if (nid) {
          if (!(s.testObj && s.testObj.isNoteExam)) {
            cdSaveAttempt(makeAttemptRecord(s, s.report ? s.report.band : null, { syncedToPlan: s.syncedToPlan }), false);
          }
          cdToast(`📝 已存为永久精析笔记 ${nid}，可在${CD_MOD_LABELS[s.module]}笔记库浏览与复习！`);
          renderExamOverlay();
        }
      });
      b('cd-rep-add-srs', () => {
        const added = cdAddMissedToSrs(s.module, s.report.missedWords || []);
        s.srsAdded = true;
        if (!(s.testObj && s.testObj.isNoteExam)) {
          cdSaveAttempt(makeAttemptRecord(s, s.report ? s.report.band : null, { syncedToPlan: s.syncedToPlan }), false);
        }
        cdToast(added > 0 ? `📥 已将 ${added} 个错题核心词加入 ${CD_MOD_LABELS[s.module]} SRS（今日到期）！` : '已同步错题词至记忆队列');
        renderExamOverlay();
        triggerCdSnapSaveImmediate();
      });
      b('cd-rep-drill-missed', () => {
        const mod = s.module;
        const missedWords = (s.report && Array.isArray(s.report.missedWords)) ? s.report.missedWords.slice() : [];
        const rows = (s.report && Array.isArray(s.report.rows)) ? s.report.rows : [];
        const typoByExpected = {};
        rows.forEach(rw => {
          if (rw && !rw.correct) {
            const clean = String(rw.vocabTerm || rw.expected || '').replace(/\([^)]*\)/g, '').split('/')[0].trim().toLowerCase();
            if (clean && !typoByExpected[clean]) typoByExpected[clean] = rw.userDisplay || rw.user || '(未填)';
          }
        });
        const pairs = missedWords.map(w => ({ expected: w, got: typoByExpected[String(w).toLowerCase()] || '' }));
        closeExamOverlay();
        if (mod === 'listening' && typeof launchListeningWrongWordsDrill === 'function') {
          launchListeningWrongWordsDrill(pairs);
        } else if (mod === 'reading') {
          launchReadingWrongWordsDrill(missedWords, typoByExpected);
        }
      });
      const onlyWrongCb = ov.querySelector('#cd-rep-only-wrong');
      const diffTbl = ov.querySelector('#cd-rep-diff-table');
      if (onlyWrongCb && diffTbl) {
        onlyWrongCb.addEventListener('change', () => {
          s.onlyWrongFilter = Boolean(onlyWrongCb.checked);
          diffTbl.classList.toggle('is-only-wrong', s.onlyWrongFilter);
        });
      }
      const anatomyBox = ov.querySelector('#cd-note-anatomy-box');
      if (anatomyBox && typeof bindReadingAnatomyInteractions === 'function') {
        bindReadingAnatomyInteractions(anatomyBox);
      }
      b('cd-rep-copy-ai', () => {
        const bundle = buildAiGradingBundle(s);
        if (typeof copyTextToClipboard === 'function') copyTextToClipboard(bundle, '📋 已复制 4 维度考官批改包，可直接粘贴给 AI 精批！');
        else if (navigator.clipboard) navigator.clipboard.writeText(bundle).then(() => cdToast('📋 已复制批改包！'));
      });
      ov.querySelectorAll('[data-cd-subscore]').forEach(sel => {
        sel.addEventListener('change', () => {
          const dimKey = sel.dataset.cdSubscore;
          const dimVal = Number(sel.value);
          s.report.subScores[dimKey] = dimVal;
          const vals = Object.values(s.report.subScores);
          const avg = vals.reduce((a, c) => a + c, 0) / vals.length;
          s.report.band = Math.round(avg * 2) / 2;
          const el = ov.querySelector('#cd-rep-overall-band');
          if (el) el.textContent = `Band ${s.report.band.toFixed(1)}`;
          if (s.aiFeedback && typeof s.aiFeedback === 'object') {
            if (!s.aiFeedback.criteria || typeof s.aiFeedback.criteria !== 'object') s.aiFeedback.criteria = {};
            s.aiFeedback.criteria[dimKey] = dimVal;
            s.aiFeedback.band = s.report.band;
            s.aiFeedback.overall = s.report.band;
          }
          if (s.testObj && s.testObj.isNoteExam) {
            writeBackNoteExamFeedbackToMemory(s, { subScoresOnly: true });
            cdToast(`✅ 已将微调评分（Band ${s.report.band.toFixed(1)}）写入本篇笔记！`);
          } else {
            const updatedRec = makeAttemptRecord(s, s.report.band, { syncedToPlan: s.syncedToPlan });
            cdSaveAttempt(updatedRec, false);
          }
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
        syncGapWordLimitDom(inp);
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });
    ov.querySelectorAll('[data-cd-note-tts]').forEach(btn => {
      btn.addEventListener('click', () => {
        const spoken = btn.dataset.cdNoteTts || '';
        if (!spoken) return;
        const rate = s.mode === 'exam' ? 1.0 : s.listenSpeed;
        if (typeof speakText === 'function') speakText(spoken, { rate });
        else if (typeof window !== 'undefined' && window.speechSynthesis) {
          const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0;
          if ((typeof isMasterMuted === 'function' && isMasterMuted()) || effVol <= 0) {
            cdToast('当前已静音（点击顶栏音量图标可恢复）');
            return;
          }
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(spoken);
          u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          u.rate = rate;
          u.volume = effVol;
          window.speechSynthesis.speak(u);
        }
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
          parent.querySelectorAll('.cd-opt-lbl, .cd-map-pill, .cd-rm-cell').forEach(l => l.classList.remove('is-selected'));
          const lbl = rad.closest('.cd-opt-lbl, .cd-map-pill');
          if (lbl) lbl.classList.add('is-selected');
          const rmCell = rad.closest('.cd-rm-cell');
          if (rmCell) rmCell.classList.add('is-selected');
          ov.querySelectorAll('.cd-qitem.is-active').forEach(el => el.classList.remove('is-active'));
          parent.classList.add('is-active');
        }
        updateBottomBarDom();
        triggerCdSnapSave();
      });
    });

    // Preserve natural DOM Tab order on gap inputs (no positive tabIndex jumps)

    // Official IDP Drag & Drop + Effortless 2-Click Placement (Summary Word Box, Matching Headings & Flowcharts)
    const advanceActiveSlotInGroup = (groupKey, fromQ) => {
      const g = findGroupByKeyForSession(s, groupKey);
      const r = g && g.range;
      if (!r || r.length !== 2) return;
      for (let nq = fromQ + 1; nq <= r[1]; nq++) {
        if (!String(s.answers[String(nq)] || '').trim()) {
          s.activeQ = nq;
          s.armedSlot = { group: groupKey, q: nq };
          syncDragDropGroupDom(ov, s, groupKey);
          updateBottomBarDom();
          return;
        }
      }
    };

    const applyDdAssign = (groupKey, targetQ, optionKey, fromQ) => {
      if (!groupKey || !targetQ) return;
      if (s.pausedByReload) resumeCdSessionFromReload();
      const g = findGroupByKeyForSession(s, groupKey);
      const allowReuse = groupAllowsLetterReuse(g);
      const prevValAtTarget = String(s.answers[String(targetQ)] || '').trim();
      const keyNorm = String(optionKey || '').trim();
      if (fromQ && Number(fromQ) !== Number(targetQ)) {
        // Move or swap between two slots
        s.answers[String(fromQ)] = prevValAtTarget;
      } else if (!allowReuse && g && Array.isArray(g.range) && g.range.length === 2 && keyNorm) {
        for (let q = g.range[0]; q <= g.range[1]; q++) {
          if (q !== Number(targetQ) && String(s.answers[String(q)] || '').trim().toUpperCase() === keyNorm.toUpperCase()) {
            s.answers[String(q)] = '';
          }
        }
      }
      s.answers[String(targetQ)] = keyNorm;
      s.activeQ = Number(targetQ);
      s.armedDrag = null;
      s.armedSlot = null;
      syncDragDropGroupDom(ov, s, groupKey);
      if (s.mode === 'practice' && s.checkedGroups && s.checkedGroups[groupKey]) {
        applyGroupCheckInPlace(ov, s, groupKey);
      }
      updateBottomBarDom();
      triggerCdSnapSave();
    };

    let activeDragPayload = null;
    addTrackedListener(ov, 'dragstart', ev => {
      const t = ev.target;
      if (!t || typeof t.closest !== 'function') return;
      const chip = t.closest('[data-cd-dd-chip]');
      const pill = !chip ? t.closest('.cd-dd-slot-pill[data-cd-drag-key]') : null;
      if (chip) {
        activeDragPayload = { group: chip.dataset.cdGroup, key: chip.dataset.cdDdChip, fromQ: null };
        if (ev.dataTransfer) {
          try { ev.dataTransfer.setData('text/plain', JSON.stringify(activeDragPayload)); ev.dataTransfer.effectAllowed = 'move'; } catch (e) {}
        }
      } else if (pill) {
        activeDragPayload = { group: pill.dataset.cdGroup, key: pill.dataset.cdDragKey, fromQ: Number(pill.dataset.cdFromQ) || null };
        if (ev.dataTransfer) {
          try { ev.dataTransfer.setData('text/plain', JSON.stringify(activeDragPayload)); ev.dataTransfer.effectAllowed = 'move'; } catch (e) {}
        }
      }
    });
    addTrackedListener(ov, 'dragover', ev => {
      const t = ev.target;
      if (!t || typeof t.closest !== 'function') return;
      const slot = t.closest('[data-cd-dd-slot]');
      const bank = !slot ? t.closest('[data-cd-dd-bank]') : null;
      if (slot || (bank && activeDragPayload && activeDragPayload.fromQ)) {
        ev.preventDefault();
        if (slot) slot.classList.add('is-drag-over');
      }
    });
    addTrackedListener(ov, 'dragleave', ev => {
      const t = ev.target;
      const slot = t && typeof t.closest === 'function' ? t.closest('[data-cd-dd-slot]') : null;
      if (slot) slot.classList.remove('is-drag-over');
    });
    addTrackedListener(ov, 'drop', ev => {
      const t = ev.target;
      if (!t || typeof t.closest !== 'function') return;
      ov.querySelectorAll('.cd-dd-slot.is-drag-over').forEach(el => el.classList.remove('is-drag-over'));
      let payload = activeDragPayload;
      if (!payload && ev.dataTransfer) {
        try { payload = JSON.parse(ev.dataTransfer.getData('text/plain') || 'null'); } catch (e) {}
      }
      activeDragPayload = null;
      if (!payload || !payload.group) return;
      const slot = t.closest('[data-cd-dd-slot]');
      if (slot && slot.dataset.cdGroup === payload.group) {
        ev.preventDefault();
        applyDdAssign(payload.group, Number(slot.dataset.cdDdSlot), payload.key, payload.fromQ);
        return;
      }
      const bank = t.closest('[data-cd-dd-bank]');
      if (bank && payload.fromQ && bank.dataset.cdDdBank === payload.group) {
        ev.preventDefault();
        applyDdAssign(payload.group, payload.fromQ, '', null);
      }
    });
    const handleSlotActivate = (gk, q) => {
      const existingVal = String(s.answers[String(q)] || '').trim();
      // 1. Tile was armed -> place (or replace) directly into clicked slot
      if (s.armedDrag && s.armedDrag.group === gk) {
        applyDdAssign(gk, q, s.armedDrag.key, null);
        return;
      }
      // 2. Another slot in the same group was armed -> swap/move if either has a tile
      if (s.armedSlot && s.armedSlot.group === gk && s.armedSlot.q !== q) {
        const srcQ = s.armedSlot.q;
        const srcVal = String(s.answers[String(srcQ)] || '').trim();
        if (srcVal) {
          applyDdAssign(gk, q, srcVal, srcQ);
          return;
        }
      }
      // 3. Clicking the SAME already-armed filled slot -> return tile cleanly to bank
      if (s.armedSlot && s.armedSlot.group === gk && s.armedSlot.q === q && existingVal) {
        applyDdAssign(gk, q, '', null);
        return;
      }
      // 4. Otherwise mark clicked slot as active target (ready for 1-click tile placement or swap)
      s.activeQ = q;
      s.armedDrag = null;
      s.armedSlot = { group: gk, q };
      syncDragDropGroupDom(ov, s, gk);
      updateBottomBarDom();
    };
    addTrackedListener(ov, 'click', ev => {
      const t = ev.target;
      if (!t || typeof t.closest !== 'function') return;
      const clearBtn = t.closest('[data-cd-dd-clear]');
      if (clearBtn) {
        ev.stopPropagation();
        applyDdAssign(clearBtn.dataset.cdGroup, Number(clearBtn.dataset.cdDdClear), '', null);
        return;
      }
      const chip = t.closest('[data-cd-dd-chip]');
      if (chip) {
        const gk = chip.dataset.cdGroup;
        const key = chip.dataset.cdDdChip;
        const g = findGroupByKeyForSession(s, gk);
        const r = g && g.range;
        // Priority 1: explicitly targeted slot in this group (even if filled -> replaces cleanly!)
        if (s.armedSlot && s.armedSlot.group === gk) {
          const targetQ = s.armedSlot.q;
          applyDdAssign(gk, targetQ, key, null);
          advanceActiveSlotInGroup(gk, targetQ);
          return;
        }
        // Priority 2: current activeQ is an empty slot in this group -> fill immediately & auto-advance
        const inRange = Boolean(r && r.length === 2 && s.activeQ >= r[0] && s.activeQ <= r[1]);
        if (inRange && !String(s.answers[String(s.activeQ)] || '').trim()) {
          const curQ = s.activeQ;
          applyDdAssign(gk, curQ, key, null);
          advanceActiveSlotInGroup(gk, curQ);
        } else {
          // Priority 3: arm/disarm tile for next slot click
          s.armedSlot = null;
          s.armedDrag = (s.armedDrag && s.armedDrag.group === gk && s.armedDrag.key === key)
            ? null
            : { group: gk, key };
          syncDragDropGroupDom(ov, s, gk);
        }
        return;
      }
      const slot = t.closest('[data-cd-dd-slot]');
      if (slot) {
        handleSlotActivate(slot.dataset.cdGroup, Number(slot.dataset.cdDdSlot));
      }
    });
    addTrackedListener(ov, 'keydown', ev => {
      const t = ev.target;
      const slot = t && typeof t.closest === 'function' ? t.closest('[data-cd-dd-slot]') : null;
      if (!slot) return;
      if (ev.key === 'Backspace' || ev.key === 'Delete') {
        if (slot.classList.contains('is-filled')) {
          ev.preventDefault();
          applyDdAssign(slot.dataset.cdGroup, Number(slot.dataset.cdDdSlot), '', null);
        }
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        handleSlotActivate(slot.dataset.cdGroup, Number(slot.dataset.cdDdSlot));
      }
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
    // Practice mode group check: IN-PLACE update preserving ALL passage & question stem highlights!
    ov.querySelectorAll('[data-cd-check-group]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gIdx = btn.dataset.cdCheckGroup;
        s.checkedGroups[gIdx] = !s.checkedGroups[gIdx];
        applyGroupCheckInPlace(ov, s, gIdx);
        triggerCdSnapSave();
      });
    });

    // Listening Controls (100% IN-PLACE DOM updates, zero overlay teardown!)
    b('cd-btn-audio-start', () => {
      if (s.pausedByReload) resumeCdSessionFromReload();
      const parts = (s.sectionData && s.sectionData.parts) || [];
      const part = parts[s.partIdx || 0];
      if (s.testObj && s.testObj.isNoteExam && !partHasRealAudio(s, part) && part && part.transcript) {
        playListeningTtsSinglePass();
        return;
      }
      playListeningPart(s.partIdx || 0);
    });
    b('cd-btn-enter-review2m', () => {
      if (s.pausedByReload) resumeCdSessionFromReload();
      enterListeningReview2m(s);
    });
    b('cd-btn-audio-toggle', () => {
      if (s.pausedByReload) resumeCdSessionFromReload();
      const parts = (s.sectionData && s.sectionData.parts) || [];
      const curPart = parts[s.partIdx] || parts[0];
      const info = curPart ? resolvePartAudioSrc(s.testObj, curPart) : null;
      const expectedKey = `${(s.testObj && s.testObj.id) || ''}:${s.partIdx}:${(info && info.src) || ''}`;
      const au = cdState.audioEl;
      if (!au || !au.src || au.error || cdState.audioLoadedKey !== expectedKey) {
        playListeningPart(s.partIdx);
        return;
      }
      const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : s.listenVolume;
      au.volume = effVol;
      au.muted = (typeof isMasterMuted === 'function' && isMasterMuted()) || effVol <= 0;
      if (au.paused) {
        const p = au.play();
        if (p && typeof p.then === 'function') {
          p.then(() => syncListeningControlsDom()).catch(() => playListeningPart(s.partIdx));
        }
      } else {
        au.pause();
        syncListeningControlsDom();
      }
    });
    const errBoxEl = ov.querySelector('#cd-audio-error-box');
    if (errBoxEl) {
      errBoxEl.addEventListener('click', ev => {
        const btn = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-cd-err-action]') : null;
        if (!btn) return;
        const act = btn.dataset.cdErrAction;
        if (act === 'mount') {
          triggerFolderMountPicker();
        } else if (act === 'retry') {
          if (s.pausedByReload) resumeCdSessionFromReload();
          playListeningPart(s.partIdx || 0);
        } else if (act === 'tts') {
          playListeningTtsSinglePass();
        } else if (act === 'switch-practice-tts') {
          saveZoneHighlightsToCache();
          resetListeningAudioEl({ clearError: true });
          s.mode = 'practice';
          s.listenPhase = 'ready';
          s.listenProgressPct = 0;
          if (!s.pausedByReload && !s.submitted) startSessionCountdown();
          cdToast('已切换为「精练复盘」模式，正在用 TTS 朗读本 Part');
          renderExamOverlay();
          playListeningTtsSinglePass();
        }
      });
    }
    b('cd-btn-audio-back', () => { if (cdState.audioEl) cdState.audioEl.currentTime = Math.max(0, cdState.audioEl.currentTime - 5); });
    b('cd-btn-audio-fwd', () => { if (cdState.audioEl && cdState.audioEl.duration) cdState.audioEl.currentTime = Math.min(cdState.audioEl.duration, cdState.audioEl.currentTime + 5); });
    ov.querySelectorAll('[data-cd-speed]').forEach(btn => btn.addEventListener('click', () => {
      s.listenSpeed = Number(btn.dataset.cdSpeed) || 1.0;
      if (cdState.audioEl) cdState.audioEl.playbackRate = s.listenSpeed;
      syncListeningControlsDom();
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
    b('cd-btn-transcript', () => {
      s.showTranscript = !s.showTranscript;
      syncListeningControlsDom();
      triggerCdSnapSave();
    });
    b('cd-btn-tts-part', () => playListeningTtsSinglePass());

    // Writing Controls
    ov.querySelectorAll('[data-cd-wtask]').forEach(btn => btn.addEventListener('click', () => {
      switchCdWritingTask(btn.dataset.cdWtask);
    }));
    ov.querySelectorAll('[data-cd-w-preset]').forEach(btn => btn.addEventListener('click', () => {
      const m = Number(btn.dataset.cdWPreset) || 40;
      s.totalSec = m * 60;
      s.remainSec = m * 60;
      if (!s.writingTaskTimers) s.writingTaskTimers = {};
      s.writingTaskTimers[s.writingTask] = { remainSec: s.remainSec, totalSec: s.totalSec };
      startSessionCountdown();
      triggerCdSnapSave();
      cdToast(`⏱ 已切换当前写作题计时为 ${m} 分钟`);
    }));
    const customPromptTa = ov.querySelector('#cd-custom-w-prompt');
    if (customPromptTa) {
      customPromptTa.addEventListener('input', () => {
        const task = getActiveWritingTaskObj(s);
        if (task) task.prompt = customPromptTa.value;
        if (typeof examState !== 'undefined' && examState) examState.customWritingPrompt = customPromptTa.value;
        triggerCdSnapSave();
      });
    }
    ov.querySelectorAll('[data-cd-custom-target]').forEach(btn => btn.addEventListener('click', () => {
      const tgt = Number(btn.dataset.cdCustomTarget) || 250;
      const task = getActiveWritingTaskObj(s);
      if (task) task.minWords = tgt;
      if (typeof examState !== 'undefined' && examState) examState.customWritingTarget = tgt;
      ov.querySelectorAll('[data-cd-custom-target]').forEach(x => x.classList.toggle('btn-primary', Number(x.dataset.cdCustomTarget) === tgt));
      const wtaCur = ov.querySelector('#cd-writing-ta');
      if (wtaCur) wtaCur.dispatchEvent(new Event('input'));
      triggerCdSnapSave();
    }));

    const wta = ov.querySelector('#cd-writing-ta');
    if (wta) {
      wta.addEventListener('input', () => {
        if (s.pausedByReload) resumeCdSessionFromReload();
        const task = getActiveWritingTaskObj(s);
        const k = task.key || 'task1';
        s.writingDrafts[k] = wta.value;
        if (s.testObj && s.testObj.isNoteExam && task.noteId && typeof setActiveDraft === 'function') {
          setActiveDraft(task.noteId, wta.value);
        }
        const wc = cdWords(wta.value);
        const minW = Number(task.minWords) || (k === 'task1' ? 150 : 250);
        const pct = Math.min(100, Math.round((wc / Math.max(1, minW)) * 100));
        const lbl = ov.querySelector('#cd-wc-label');
        if (lbl) {
          if (s.mode === 'exam') {
            lbl.textContent = `Words: ${wc}`;
          } else {
            lbl.textContent = `Word count: ${wc} / ${minW}${wc >= minW ? ' · 已达标 ✓' : ''}`;
            lbl.classList.toggle('cd-wc-ok', wc >= minW);
          }
        }
        const fill = ov.querySelector('#cd-wc-progress-fill');
        if (fill) {
          fill.style.width = `${pct}%`;
          fill.classList.toggle('is-met', wc >= minW);
        }
        updateWritingPaceHintDom();
        const topBtn = ov.querySelector(`.cd-pane-left [data-cd-wtask="${k}"]`);
        if (topBtn) {
          topBtn.textContent = (s.testObj && s.testObj.isNoteExam)
            ? `${task.taskType || task.noteId || k} (≥${minW}词 · ${wc}w)`
            : (k === 'task1'
              ? `Task 1 (建议 20m · ≥${minW}词 · 已写 ${wc})`
              : `Task 2 (建议 40m · ≥${minW}词 · 已写 ${wc})`);
        }
        const botBtn = ov.querySelector(`.cd-bottombar [data-cd-wtask="${k}"]`);
        if (botBtn) {
          const shortLbl = (s.testObj && s.testObj.isNoteExam)
            ? (task.taskType || task.noteId || k)
            : (s.mode === 'exam' ? (k === 'task1' ? 'Part 1' : 'Part 2') : (k === 'task1' ? 'Task 1' : 'Task 2'));
          botBtn.textContent = `${shortLbl} (${wc}w)`;
        }
        triggerCdSnapSave();
      });
      wta.addEventListener('blur', () => {
        if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
      });
    }
    b('cd-w-undo', () => {
      if (!wta) return;
      wta.focus();
      try { document.execCommand('undo'); } catch (e) {}
      wta.dispatchEvent(new Event('input'));
    });
    b('cd-w-copy', () => {
      const txt = wta ? wta.value : (s.writingDrafts[s.writingTask] || '');
      if (!txt.trim()) { cdToast('当前作答为空'); return; }
      if (typeof copyTextToClipboard === 'function') copyTextToClipboard(txt, '📋 已复制当前作文草稿！');
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => cdToast('📋 已复制当前作文草稿！'));
    });
    // Writing scaffold toggle: IN-PLACE display toggle (protects #cd-writing-ta Ctrl+Z undo stack, cursor & scroll!)
    b('cd-btn-toggle-scaffold', () => {
      s.scaffoldOpen = !s.scaffoldOpen;
      const body = ov.querySelector('#cd-scaffold-body');
      if (body) body.style.display = s.scaffoldOpen ? 'block' : 'none';
      const btn = ov.querySelector('#cd-btn-toggle-scaffold');
      if (btn) btn.textContent = s.scaffoldOpen ? '收起' : '展开搭配与框架';
      triggerCdSnapSave();
    });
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
          const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0;
          if ((typeof isMasterMuted === 'function' && isMasterMuted()) || effVol <= 0) {
            cdToast('当前已静音（点击顶栏音量图标可恢复）');
            return;
          }
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(txt);
          u.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
          u.volume = effVol;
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
      if (tta) tta.addEventListener('input', () => {
        s.speakingTranscripts[info.slotKey] = tta.value;
        const hintEl = ov.querySelector('#cd-sp-asr-hint');
        const stillRec = Boolean((cdState.spMediaRecorder && cdState.spMediaRecorder.state === 'recording') || s.speakingTimerOnly);
        if (hintEl && String(tta.value || '').trim() && !stillRec) hintEl.hidden = true;
        triggerCdSnapSave();
      });
      const cdSelfCheck = ov.querySelector('#cd-sp-local-selfcheck');
      if (cdSelfCheck) {
        cdSelfCheck.addEventListener('toggle', () => { s.speakingSelfCheckOpen = cdSelfCheck.open; });
      }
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
        cdToast('全真考场听力播放中禁止跳段，音频结束后将进入 02:00 自由检查');
        return;
      }
      saveZoneHighlightsToCache();
      const prevIdx = s.partIdx;
      s.partIdx = idx;
      const list = s.module === 'listening' ? (s.sectionData.parts || []) : (s.sectionData.passages || []);
      const firstG = list[idx] && list[idx].groups && list[idx].groups[0];
      if (firstG && firstG.range) s.activeQ = firstG.range[0];
      if (s.module === 'listening') {
        s.audioErrorMsg = '';
        s.audioErrorInfo = null;
        if (prevIdx !== idx && list[idx]) {
          s.partTransitionMsg = `🎧 已切换至 Part ${list[idx].partNum || (idx + 1)}${firstG && firstG.range ? ` (Questions ${firstG.range[0]}–${firstG.range[1]})` : ''}`;
        }
        if (s.mode === 'practice' || s.listenPhase !== 'playing') {
          resetListeningAudioEl();
          s.listenProgressPct = 0;
        }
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

  let _closingExamViaProxy = false;

  function closeExamOverlay() {
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    stopExamTimersAndAudio();
    bindGlobalExamKeys(false);
    hideHlMenu();
    hideNotePopover();
    if (typeof closeMasterVolumePopover === 'function') closeMasterVolumePopover();
    const wasNoteExam = Boolean(cdState.session && cdState.session.testObj && cdState.session.testObj.isNoteExam);
    revokeSessionSpeakingUrls(cdState.session);
    const ov = document.getElementById('cd-exam-overlay');
    if (ov) {
      runOverlayCleanup(ov);
      if (typeof ov.remove === 'function') ov.remove();
    }
    cdState.session = null;
    if (typeof document !== 'undefined') {
      if (document.body && document.body.classList) document.body.classList.remove('cd-exam-open');
      const ca = document.getElementById('content-area');
      if (ca && ca.style && ca.style.display === 'none') ca.style.display = 'block';
      const mh = document.getElementById('module-header');
      if (mh && mh.style && mh.style.display === 'none' && !document.body.classList.contains('is-trainer-focus')) {
        mh.style.display = 'flex';
      }
    }
    triggerCdSnapSaveImmediate();
    if (cdState.lobbyContainer && canPaintMockLobby(cdState.lobbyContainer)) {
      const targetEl = cdState.lobbyContainer;
      ensurePaperIndex().then(idx => {
        if (!canPaintMockLobby(targetEl)) return;
        paintLobby(targetEl, idx);
      });
    } else if (wasNoteExam && !_closingExamViaProxy && typeof renderAll === 'function') {
      renderAll();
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
      ...(typeof r.totalWords === 'number' ? { totalWords: r.totalWords } : {}),
      ...(r.taskWordCounts && typeof r.taskWordCounts === 'object' ? { taskWordCounts: { ...r.taskWordCounts } } : {}),
      subScores: (r.subScores && typeof r.subScores === 'object') ? { ...r.subScores } : null,
      missedWords: Array.isArray(r.missedWords) ? r.missedWords.slice(0, 40) : []
    };
  }

  function getCdIeltsViewSnapshot() {
    const s = cdState.session;
    if (s && !s.submitted) {
      if (typeof s.endAt === 'number' && !isListeningExamAudioDriven(s) && !s.pausedByReload) {
        s.remainSec = Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000));
      }
      const ov = typeof document !== 'undefined' ? document.getElementById('cd-exam-overlay') : null;
      if (ov && typeof ov.querySelectorAll === 'function') {
        ov.querySelectorAll('.cd-hl-zone[data-hl-key]').forEach(z => {
          if (z.querySelector('mark.cd-hl')) {
            s.paneHtmlCache[z.dataset.hlKey] = serializeHlZoneForCache(z);
          } else {
            delete s.paneHtmlCache[z.dataset.hlKey];
          }
        });
      }
    }
    const isNoteWritingSnap = Boolean(s && s.testObj && s.testObj.isNoteExam && s.module === 'writing');
    const customWTaskSnap = isNoteWritingSnap
      ? getCdWritingTasksList(s).find(t => t && (t.isCustom || t.noteId === 'W-CUSTOM-PROMPT'))
      : null;
    const snapCustomWritingPrompt = isNoteWritingSnap
      ? (customWTaskSnap
        ? String(customWTaskSnap.prompt || '')
        : ((typeof examState !== 'undefined' && examState && typeof examState.customWritingPrompt === 'string') ? examState.customWritingPrompt : ''))
      : undefined;
    const snapCustomWritingTarget = isNoteWritingSnap
      ? (customWTaskSnap
        ? (Number(customWTaskSnap.minWords) || 250)
        : ((typeof examState !== 'undefined' && examState && Number(examState.customWritingTarget)) || 250))
      : undefined;
    const activeSession = (s && s.testObj)
      ? {
          bookId: s.testObj.bookId || 'builtin',
          testId: s.testObj.id || '',
          testNum: Number(s.testObj.testNum) || 1,
          isNoteExam: Boolean(s.testObj.isNoteExam),
          noteScope: s.testObj.noteScope || 'single',
          noteIds: Array.isArray(s.testObj.noteIds) ? s.testObj.noteIds.slice() : [],
          sectionMod: s.module,
          partIdx: Number(s.partIdx) || 0,
          writingTask: s.writingTask || 'task1',
          writingTaskTimers: s.writingTaskTimers ? { ...s.writingTaskTimers } : {},
          ...(isNoteWritingSnap ? {
            customWritingPrompt: snapCustomWritingPrompt,
            customWritingTarget: snapCustomWritingTarget
          } : {}),
          speakingPart: Number(s.speakingPart) || 1,
          speakingQIdx: Number(s.speakingQIdx) || 0,
          activeQ: Number(s.activeQ) || 1,
          strictMode: s.mode === 'exam',
          mode: s.mode || 'exam',
          listenPhase: s.listenPhase || 'ready',
          ttsUsedParts: s.ttsUsedParts ? { ...s.ttsUsedParts } : {},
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
          mapSplitPct: Number(s.mapSplitPct) || 52,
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
      lobbyTab: cdState.lobbyTab || 'papers',
      lobbyBookFilter: cdState.lobbyBookFilter || 'all',
      activeSession
    };
  }

  function restoreCdIeltsViewSnapshot(snap, opts) {
    if (!snap || typeof snap !== 'object') return false;
    if (snap.lobbyMode === 'exam' || snap.lobbyMode === 'practice') {
      cdState.lobbyMode = snap.lobbyMode;
    }
    if (snap.lobbyTab === 'papers' || snap.lobbyTab === 'notes') {
      cdState.lobbyTab = snap.lobbyTab;
    }
    if (typeof snap.lobbyBookFilter === 'string' && snap.lobbyBookFilter) {
      cdState.lobbyBookFilter = snap.lobbyBookFilter;
    }
    const shouldRestoreSession = !(opts && opts.restoreActiveSession === false);
    const as = snap.activeSession;
    if (shouldRestoreSession && as && typeof as === 'object' && as.sectionMod && CD_MOD_LABELS[as.sectionMod]) {
      if (as.isNoteExam) {
        const data = typeof getMergedData === 'function' ? getMergedData() : { notes: [], masteredSet: new Set() };
        const customWritingPrompt = typeof as.customWritingPrompt === 'string'
          ? as.customWritingPrompt
          : ((typeof examState !== 'undefined' && examState && typeof examState.customWritingPrompt === 'string') ? examState.customWritingPrompt : '');
        const customWritingTarget = Number(as.customWritingTarget)
          || (typeof examState !== 'undefined' && examState && Number(examState.customWritingTarget))
          || 250;
        if (as.sectionMod === 'writing' && typeof examState !== 'undefined' && examState) {
          if (typeof as.customWritingPrompt === 'string') examState.customWritingPrompt = as.customWritingPrompt;
          if (Number(as.customWritingTarget) > 0) examState.customWritingTarget = Number(as.customWritingTarget);
        }
        let tasks = [];
        if (Array.isArray(as.noteIds) && as.noteIds.length) {
          tasks = resolveNoteTasksByIdsUnfiltered(as.sectionMod, as.noteIds, data, {
            customWritingPrompt,
            customWritingTarget
          });
        }
        if (!tasks.length) tasks = resolveNoteTasksForExam(as.sectionMod, as.noteScope || 'bundle', null, data);
        if (tasks.length) {
          const adapterOpts = {
            scope: as.noteScope || 'single',
            ...(as.sectionMod === 'writing' ? { customWritingPrompt, customWritingTarget } : {})
          };
          const adapted = noteToCdSectionAdapter(as.sectionMod, tasks, adapterOpts);
          const mode = as.mode || (as.strictMode === false ? 'practice' : 'exam');
          openCdExamSession(adapted, as.sectionMod, mode, null, as);
        }
        return true;
      }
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

  // ---- Lightweight Compatibility Proxy for examState (03-utils-shell / 09-command-palette / tests) ----
  if (typeof examState !== 'undefined' && examState && typeof examState === 'object') {
    let _manualExamActive = Boolean(examState.active);
    let _manualExamModule = examState.module || null;
    let _manualExamMode = examState.mode || 'exam';
    try {
      Object.defineProperty(examState, 'active', {
        configurable: true,
        enumerable: true,
        get() {
          return _manualExamActive || Boolean(cdState.session && !cdState.session.submitted);
        },
        set(val) {
          _manualExamActive = Boolean(val);
          if (!val && cdState.session && !_closingExamViaProxy) {
            _closingExamViaProxy = true;
            try { closeExamOverlay(); } finally { _closingExamViaProxy = false; }
          }
        }
      });
      Object.defineProperty(examState, 'module', {
        configurable: true,
        enumerable: true,
        get() { return cdState.session ? cdState.session.module : _manualExamModule; },
        set(val) { _manualExamModule = val; }
      });
      Object.defineProperty(examState, 'mode', {
        configurable: true,
        enumerable: true,
        get() {
          if (cdState.session) return cdState.session.submitted ? 'review' : (cdState.session.mode || 'exam');
          return _manualExamMode;
        },
        set(val) { _manualExamMode = val; }
      });
    } catch (e) {}
  }

  // Expose Public Global Entry API & Helper Engine
  window._cdOpenNoteExamSession = openNoteExamSession;
  window.openExamSession = openNoteExamSession;
  window.hideHighlightPopover = typeof window.hideHighlightPopover === 'function' ? window.hideHighlightPopover : function () {};
  window.renderCdIeltsExamHall = renderCdIeltsExamHall;
  window.getCdIeltsViewSnapshot = getCdIeltsViewSnapshot;
  window.restoreCdIeltsViewSnapshot = restoreCdIeltsViewSnapshot;
  window.__CD_IELTS_ENGINE__ = {
    renderCdIeltsExamHall,
    getCdIeltsViewSnapshot,
    restoreCdIeltsViewSnapshot,
    openCdExamSession,
    closeExamOverlay,
    openExitConfirmModal,
    openNoteExamSession,
    noteToCdSectionAdapter,
    cdWords,
    checkIeltsWordLimit,
    convertBand,
    normalizeIeltsAnswer,
    expandSpellingAndForms,
    expandOfficialKeyVariants,
    gradeObjectiveModule,
    matchAudioFileToKey,
    handleAudioFolderFiles,
    clearMountedAudio,
    resolvePartAudioSrc,
    resetListeningAudioEl,
    playListeningPart,
    buildListeningAudioErrorModel,
    renderListeningAudioErrorHtml,
    isTrivialOptionsBox,
    getMatchOptionKeys,
    isMatchingHeadingsGroup,
    isMatchingPeopleGroup,
    isProperNounOrNameText,
    isObjectiveVocabWord,
    isSrsWorthyOptionText,
    isSummaryWordBoxGroup,
    updateTimerDom,
    submitCurrentModule,
    updateCdAsrHintDom,
    setCdAsrState,
    cdFormatInlineMd,
    rehydrateVisualSlotsFromSession,
    getGroupVisualHtml,
    renderQuestionGroup,
    openSavedHistoryReport,
    launchReadingWrongWordsDrill,
    getScoreSyncDeltaLabel,
    renderPersonalNotesExamTabHtml,
    makeAttemptRecord,
    getAudioDebugState: () => ({
      audioEl: cdState.audioEl,
      audioLoadSeq: cdState.audioLoadSeq,
      audioLoadedKey: cdState.audioLoadedKey,
      mountedCount: cdState.mountedCount,
      session: cdState.session
    }),
    parseExaminerAiJson,
    buildAiGradingBundle,
    buildBoundedPaneHtmlCache,
    ensurePaperIndex,
    sanitizeCdDictLookupTerm,
    hasActiveSplitPaneForSession,
    buildCdAsrHintInfo,
    renderCdHelpModalInnerHtml,
    showHlMenuAt,
    hideHlMenu,
    onCdSelectionChange,
    onCdKeydown
  };
  window.__CD_IELTS_TEST_API__ = window.__CD_IELTS_ENGINE__;

  if (typeof window !== 'undefined' && window._pendingCdIeltsViewSnap) {
    const pendingSnap = window._pendingCdIeltsViewSnap;
    window._pendingCdIeltsViewSnap = null;
    const isPendingNoteExam = Boolean(pendingSnap.activeSession && pendingSnap.activeSession.isNoteExam);
    restoreCdIeltsViewSnapshot(pendingSnap, {
      restoreActiveSession: isPendingNoteExam || typeof currentModule === 'undefined' || currentModule === 'mock'
    });
  }
