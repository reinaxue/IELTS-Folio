(function() {
  const storeEl = document.getElementById('ielts-data-store');
  let baseData = JSON.parse(storeEl.textContent);
  const profileKey = (baseData.meta && baseData.meta.profile) ? baseData.meta.profile : 'default';

  const STORAGE_KEY = 'ielts_folio_state_v1_' + profileKey;
  const THEME_KEY = 'ielts_folio_theme_v1';
  const STYLE_KEY = 'ielts_folio_style_v1';

  let localState = { addedNotes: [], addedKnowledge: [], masteredIds: null };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        localState = {
          addedNotes: Array.isArray(parsed.addedNotes) ? parsed.addedNotes : [],
          addedKnowledge: Array.isArray(parsed.addedKnowledge) ? parsed.addedKnowledge : [],
          masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds : null
        };
      }
    }
  } catch (e) {}

  function getMergedData() {
    const mergedNotes = [...baseData.notes];
    const noteIds = new Set(mergedNotes.map(n => n.id));
    localState.addedNotes.forEach(n => {
      if (!noteIds.has(n.id)) { mergedNotes.push(n); noteIds.add(n.id); }
    });

    const mergedKb = [...baseData.knowledge];
    const kbMap = new Map(mergedKb.map((k, idx) => [k.id, idx]));
    localState.addedKnowledge.forEach(k => {
      if (kbMap.has(k.id)) {
        mergedKb[kbMap.get(k.id)] = k;
      } else {
        mergedKb.push(k);
        kbMap.set(k.id, mergedKb.length - 1);
      }
    });

    const masteredSet = new Set(
      localState.masteredIds !== null ? localState.masteredIds : (baseData.meta.masteredIds || [])
    );
    return {
      meta: { ...baseData.meta, masteredIds: Array.from(masteredSet) },
      modules: baseData.modules,
      notes: mergedNotes,
      knowledge: mergedKb,
      masteredSet
    };
  }

  function saveLocalState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(localState)); } catch (e) {}
  }

  const urlParams = new URLSearchParams(window.location.search);
  const validModules = ['writing', 'speaking', 'listening', 'reading'];
  const paramTab = (urlParams.get('tab') || '').toLowerCase();
  let currentModule = validModules.includes(paramTab) ? paramTab : 'writing';
  let currentView = 'all';
  let quizMode = false;
  let expandAllReviews = false;
  let revealedInQuiz = new Set();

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

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // Profile badge & Blank-export helper (always visible; prominently highlighted in Demo mode)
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
    const order = ['writing', 'speaking', 'listening', 'reading'];
    nav.innerHTML = order.map(key => {
      const m = data.modules[key];
      const noteCnt = data.notes.filter(n => n.module === key).length;
      const kbCnt = data.knowledge.filter(k => k.module === key).length;
      const active = key === currentModule ? 'active' : '';
      return `
        <button class="nav-btn ${active}" data-mod="${key}">
          <span class="nav-btn-left">
            <span class="nav-dot"></span>
            <span>${escapeHtml(m.name)}</span>
          </span>
          <span class="nav-count" title="练习 ${noteCnt} · 归纳 ${kbCnt}">${noteCnt} · ${kbCnt}</span>
        </button>
      `;
    }).join('');

    nav.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentModule = btn.dataset.mod;
        document.getElementById('tag-filter').value = 'all';
        renderAll();
      });
    });

    const totalNotes = data.notes.length;
    const totalKb = data.knowledge.length;
    const masteredCnt = data.notes.filter(n => data.masteredSet.has(n.id)).length;
    const todoCnt = totalNotes - masteredCnt;

    document.getElementById('stats-box').innerHTML = `
      <div class="stat-item"><span class="stat-num">${totalNotes}</span><span class="stat-label">练习精析</span></div>
      <div class="stat-item"><span class="stat-num">${totalKb}</span><span class="stat-label">核心专题</span></div>
      <div class="stat-item"><span class="stat-num accent">${masteredCnt}</span><span class="stat-label">已掌握</span></div>
      <div class="stat-item"><span class="stat-num">${todoCnt}</span><span class="stat-label">待复习</span></div>
    `;
  }

  function renderTagFilter(data) {
    const sel = document.getElementById('tag-filter');
    const prev = sel.value;
    const tags = new Set();
    data.notes.filter(n => n.module === currentModule).forEach(n => {
      (n.tags || []).forEach(t => tags.add(t));
    });
    sel.innerHTML = '<option value="all">标签：全部</option>' +
      Array.from(tags).map(t => `<option value="${escapeHtml(t)}"># ${escapeHtml(t)}</option>`).join('');
    if (tags.has(prev)) sel.value = prev;
  }

  // Build Note Card (supports Writing, Reading Anatomy, Speaking Cue Card, Listening Dictation)
  function buildNoteCard(n, isMastered) {
    const hideAns = quizMode && !revealedInQuiz.has(n.id);

    // 1. Writing Band 8.0+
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

    // 2. Speaking Card (Cue Points + Band 8.0+ Spoken Models + Idioms + Pronunciation)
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

    // 3. Listening Interactive Dictation Gap-Fill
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

    // 4. Reading Long-Sentence Color Anatomy + Modification/Reference Linkage
    const ra = n.readingAnatomy || null;
    const renderSegs = segs => (segs || []).map(seg => {
      if (seg.role === 'plain') return escapeHtml(seg.text);
      const aAttr = (seg.anchors && seg.anchors.length) ? ` data-anchors="${escapeHtml(seg.anchors.join(','))}"` : '';
      const rAttr = (seg.refs && seg.refs.length) ? ` data-refs="${escapeHtml(seg.refs.join(','))}"` : '';
      const badgeBefore = seg.refBadge ? `<span class="ra-ref-badge">${escapeHtml(seg.refBadge)}</span>` : '';
      const numAfter = seg.anchorNum ? `<span class="ra-num" title="被修饰/被指代目标 ${escapeHtml(seg.anchorNum)}">${escapeHtml(seg.anchorNum)}</span>` : '';
      return `<span class="ra-tok ra-${escapeHtml(seg.role)}"${aAttr}${rAttr}>${badgeBefore}${escapeHtml(seg.text)}${numAfter}</span>`;
    }).join('');

    const ansUpper = (ra && ra.answer) ? String(ra.answer).trim().toUpperCase() : '';
    const ansCls = (ansUpper === 'FALSE' || ansUpper === 'NO')
      ? 'ans-false'
      : (ansUpper === 'NOT GIVEN' ? 'ans-ng' : '');

    const qTypeText = (ra && ra.questionType) ? ra.questionType : '';
    const qContext = `${qTypeText} ${n.source || ''} ${n.prompt || ''}`;
    const hasOptions = Boolean(ra && Array.isArray(ra.options) && ra.options.length);
    const isTFNG = Boolean(ra) && (
      /t\/?f\/?ng|y\/?n\/?ng|判断/i.test(qContext) ||
      ['TRUE', 'FALSE', 'NOT GIVEN', 'YES', 'NO'].includes(ansUpper)
    );
    const isGapFill = Boolean(ra) && /填空|summary|gap|completion|简答|short/i.test(qContext);
    const isTranslationOnly = Boolean(ra) && !ra.answer && !hasOptions && !(ra.statementSegments && ra.statementSegments.length);
    const stmtLabel = isGapFill ? '题干填空与词性定位' : (hasOptions ? '题干定位与选项考点' : '题干定位与考点对照');

    const relationsHtml = (ra && ra.relations && ra.relations.length) ? `
      <div class="ra-rel-box">
        <div class="ra-rel-header">
          <div class="mini-label" style="margin-bottom:0;">谁修饰谁 · 谁指代谁（悬停或点击任意一条，上方句子同步高亮对应对象）</div>
          <span class="ra-rel-hint">绿色框 = 被修饰/指代目标 · 赭色框 = 修饰语/指代词</span>
        </div>
        <ul class="ra-rel-list">
          ${ra.relations.map(rel => `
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

    const optionsHtml = hasOptions ? `
      <div class="ra-options-box">
        <div class="mini-label">选项对照与干扰项排除（绿色为正确答案，弱化项为干扰排雷）</div>
        <ul class="ra-opt-list">
          ${ra.options.map(opt => {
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

    const readingAnatomyHtml = ra ? `
      <div class="reading-anatomy" data-ra-box="${escapeHtml(n.id)}">
        <div class="ra-bar">
          <div class="ra-legend">
            ${qTypeText ? `<span class="ra-qtype-badge">${escapeHtml(qTypeText)}</span>` : ''}
            <span><span class="ra-dot" style="background:#3d6b52"></span>主语/核心</span>
            <span><span class="ra-dot" style="background:#3d6073"></span>谓语/动作</span>
            <span><span class="ra-dot" style="background:#745686"></span>宾语/表语</span>
            <span><span class="ra-dot" style="background:#b08a52"></span>定语/插入(先跳)</span>
            <span><span class="ra-dot" style="background:#8f9b92"></span>状语补充(先跳)</span>
            <span><span class="ra-dot" style="background:#9b4d45"></span>考点/干扰</span>
          </div>
          <button type="button" class="btn btn-sm" data-skeleton-btn="${escapeHtml(n.id)}">一键隐去修饰，只看主干</button>
        </div>
        <div>
          <div class="mini-label">原文长难句彩色拆解（带 ①②③④ 修饰与指代标注）</div>
          <div class="ra-sentence">${renderSegs(ra.passageSegments)}</div>
        </div>
        ${relationsHtml}
        ${(ra.statementSegments && ra.statementSegments.length) ? `
          <div style="padding-top:10px;border-top:1px solid var(--line);">
            <div class="mini-label">${stmtLabel}</div>
            <div class="ra-sentence">${renderSegs(ra.statementSegments)}</div>
          </div>
        ` : ''}
        ${optionsHtml}
        <div class="ra-logic-bar">
          <div>${formatRich(ra.logicSummary || '')}</div>
          ${ra.answer ? `<span class="ra-answer-badge ${ansCls}">答案：${escapeHtml(ra.answer)}</span>` : ''}
        </div>
      </div>
      ${(ra.steps && ra.steps.length) ? `
        <ul class="ra-steps">
          ${ra.steps.map(st => `<li class="ra-step-item ${st.kind === 'warn' ? 'ra-step-warn' : ''}">${formatRich(st.text)}</li>`).join('')}
        </ul>
      ` : ''}
    ` : '';

    // 5. Extensions & Collapsed Mistake Review Drawer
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
    const reviewSummaryMeta = [
      n.band || '',
      diagCount ? `${diagCount} 处诊断` : '',
      n.baseline ? '含保底修正' : ''
    ].filter(Boolean).join(' · ');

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

    const quizPassagePreview = (ra && ra.rawPassage && hideAns) ? `
      <div style="padding:13px 16px;border-radius:var(--radius-sm);background:var(--subtle);border:1px solid var(--line);font-family:var(--font-hero);font-size:14.5px;line-height:1.8;color:var(--ink);">
        <div class="mini-label">原文摘录（${raQuizGuide}）</div>
        <div>${escapeHtml(ra.rawPassage)}</div>
        ${quizOptionsPreview}
      </div>
    ` : '';

    // Listening cards are inherently interactive fill-in-the-blanks, so never block them behind quiz cover
    const effectiveHide = hideAns && !lc;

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
          <button class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">
            ${isMastered ? '✓ 已掌握' : '○ 标记掌握'}
          </button>
        </div>

        ${n.prompt ? `<div class="prompt-text">${escapeHtml(n.prompt)}</div>` : ''}
        ${speakingCuePreview}
        ${quizPassagePreview}

        <div class="quiz-reveal-bar ${effectiveHide ? 'visible' : ''}">
          <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">${ra ? `自测模式已隐藏彩色句法拆解与解析，${raQuizGuide}` : '自测模式已隐藏高分范式与复盘，先试着自己表达一遍'}</div>
          <button class="btn btn-primary btn-sm" data-reveal-id="${escapeHtml(n.id)}">${ra ? (isTranslationOnly ? '显示彩色句法拆解与译文' : '显示彩色拆解与答案') : '显示 Band 8.0+ 范式'}</button>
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

  function renderAll() {
    const data = getMergedData();
    const mod = data.modules[currentModule];

    renderSidebar(data);
    renderTagFilter(data);

    document.getElementById('module-title').textContent = mod.name;
    document.getElementById('module-desc').textContent = mod.desc;
    document.getElementById('last-updated-label').textContent = '更新于 ' + data.meta.lastUpdated;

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

    const container = document.getElementById('content-area');
    let html = '';

    if (currentView === 'all' || currentView === 'notes') {
      if (currentView === 'all') html += `<div class="group-heading">练习精析 · ${filteredNotes.length}</div>`;
      if (filteredNotes.length) {
        html += `<div class="card-stack">${filteredNotes.map(n => buildNoteCard(n, data.masteredSet.has(n.id))).join('')}</div>`;
      } else {
        html += `
          <div class="empty-state">
            <h3>该模块暂无练习记录</h3>
            <p>可使用项目 <code>prompts/</code> 提示词让任意 AI 生成标准 JSON，点击左下角「+ 粘贴 AI JSON 入库」一键导入。</p>
            <button class="btn btn-primary btn-sm" onclick="document.getElementById('btn-open-paste').click()">+ 粘贴 AI JSON 入库</button>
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

    // Bind mastery buttons
    container.querySelectorAll('[data-master-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.masterId;
        const set = new Set(data.masteredSet);
        if (set.has(id)) { set.delete(id); showToast('已移回「待复习」'); }
        else { set.add(id); showToast('已标记为「已掌握」'); }
        localState.masteredIds = Array.from(set);
        saveLocalState();
        renderAll();
      });
    });

    // Bind quiz reveal
    container.querySelectorAll('[data-reveal-id]').forEach(btn => {
      btn.addEventListener('click', () => { revealedInQuiz.add(btn.dataset.revealId); renderAll(); });
    });

    // Bind tag filter click
    container.querySelectorAll('.tag-chip').forEach(chip => {
      chip.addEventListener('click', () => { document.getElementById('tag-filter').value = chip.dataset.tag; renderAll(); });
    });

    // Bind Reading Anatomy skeleton + hover/click modification & reference highlighting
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

    // Bind Listening Interactive Dictation Gap-Fill
    container.querySelectorAll('[data-dict-box]').forEach(box => {
      const checkAll = () => {
        let total = 0, ok = 0;
        box.querySelectorAll('.dict-input').forEach(inp => {
          total++;
          const expected = (inp.dataset.ans || '').trim().toLowerCase();
          const got = inp.value.trim().toLowerCase();
          const match = got === expected;
          inp.classList.toggle('is-correct', match);
          inp.classList.toggle('is-wrong', !match);
          if (match) ok++;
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

  // Sub-tabs & Filters
  document.querySelectorAll('.sub-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentView = btn.dataset.view;
      renderAll();
    });
  });

  document.getElementById('search-input').addEventListener('input', renderAll);
  document.getElementById('status-filter').addEventListener('change', renderAll);
  document.getElementById('tag-filter').addEventListener('change', renderAll);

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

  // Paste AI JSON Modal
  const pasteModal = document.getElementById('paste-modal');
  const openPaste = () => pasteModal.classList.add('open');
  const closePaste = () => pasteModal.classList.remove('open');
  document.getElementById('btn-open-paste').addEventListener('click', openPaste);
  document.getElementById('btn-close-paste').addEventListener('click', closePaste);
  document.getElementById('btn-cancel-paste').addEventListener('click', closePaste);
  pasteModal.addEventListener('click', e => { if (e.target === pasteModal) closePaste(); });

  document.getElementById('btn-apply-paste').addEventListener('click', () => {
    let raw = document.getElementById('paste-json-input').value.trim();
    if (!raw) { showToast('请先粘贴 JSON 内容'); return; }
    // Strip markdown code fence if user copied ```json ... ```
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
      const prefixMap = { writing: 'W', speaking: 'S', listening: 'L', reading: 'R' };
      const today = new Date().toISOString().slice(0, 10);
      let addedNoteCount = 0;

      newNotes.forEach(n => {
        if (!n.id || existingNoteIds.has(n.id)) {
          const mod = n.module || 'writing';
          const baseCnt = merged.notes.filter(x => x.module === mod).length + addedNoteCount + 1;
          n.id = `${prefixMap[mod] || 'N'}-${String(baseCnt).padStart(3, '0')}`;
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
      saveLocalState();
      document.getElementById('paste-json-input').value = '';
      closePaste();
      renderAll();
      showToast(`已成功写入 ${addedNoteCount} 条练习、${newKb.length} 条专题`);
    } catch (err) {
      showToast('JSON 解析失败，请检查括号与逗号格式');
    }
  });

  // Manual Add Modal
  const addModal = document.getElementById('add-modal');
  const fModule = document.getElementById('f-module');
  const openAdd = () => { fModule.value = currentModule; addModal.classList.add('open'); };
  const closeAdd = () => addModal.classList.remove('open');
  document.getElementById('btn-open-add').addEventListener('click', openAdd);
  document.getElementById('btn-close-modal').addEventListener('click', closeAdd);
  document.getElementById('btn-cancel-modal').addEventListener('click', closeAdd);
  addModal.addEventListener('click', e => { if (e.target === addModal) closeAdd(); });

  document.getElementById('btn-save-note').addEventListener('click', () => {
    const mod = fModule.value;
    const title = document.getElementById('f-title').value.trim();
    const prompt = document.getElementById('f-prompt').value.trim();
    if (!title && !prompt) { showToast('请至少填写「标题」或「原题」'); return; }

    const prefixMap = { writing: 'W', speaking: 'S', listening: 'L', reading: 'R' };
    const data = getMergedData();
    const count = data.notes.filter(n => n.module === mod).length + 1;
    const id = `${prefixMap[mod]}-${String(count).padStart(3, '0')}`;
    const today = new Date().toISOString().slice(0, 10);

    const diagLines = document.getElementById('f-diagnosis').value.split('\n').map(s => s.trim()).filter(Boolean)
      .map(text => ({ type: 'vocab', label: '要点', text }));
    const modelLines = document.getElementById('f-writing').value.split('\n').map(s => s.trim()).filter(Boolean)
      .map((text, idx) => ({ tag: `版本 ${idx + 1} · Band 8.0+`, text, note: '' }));
    const tags = document.getElementById('f-tags').value.split(/[,，]/).map(s => s.trim()).filter(Boolean);

    const newNote = {
      id, module: mod, date: today,
      source: document.getElementById('f-source').value.trim() || '自定义笔记',
      title: title || prompt.slice(0, 24),
      band: document.getElementById('f-band').value.trim(),
      prompt,
      attempt: document.getElementById('f-attempt').value.trim(),
      verdict: '',
      diagnosis: diagLines,
      baseline: document.getElementById('f-baseline').value.trim(),
      writingVersions: mod === 'speaking' ? [] : modelLines,
      speakingCard: mod === 'speaking' && modelLines.length ? { part: 'Speaking', versions: modelLines } : undefined,
      extensions: [],
      tags
    };

    localState.addedNotes.push(newNote);
    baseData.meta.lastUpdated = today;
    saveLocalState();

    ['f-source','f-title','f-band','f-prompt','f-attempt','f-diagnosis','f-baseline','f-writing','f-tags']
      .forEach(fid => document.getElementById(fid).value = '');

    currentModule = mod;
    closeAdd();
    renderAll();
    showToast(`已保存 ${id}，可点「导出最新离线 HTML」固化备份`);
  });

  // Helper: Serialize self-contained single-file HTML
  function exportStandaloneHtml(payload, filename, toastMsg) {
    const clone = document.documentElement.cloneNode(true);
    ['sidebar-nav', 'stats-box', 'content-area', 'module-title', 'module-desc'].forEach(cid => {
      const el = clone.querySelector('#' + cid);
      if (el) el.innerHTML = '';
    });
    ['add-modal', 'paste-modal'].forEach(mid => {
      const m = clone.querySelector('#' + mid);
      if (m) m.classList.remove('open');
    });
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
    const toastEl = clone.querySelector('#toast');
    if (toastEl) { toastEl.classList.remove('show'); toastEl.textContent = ''; }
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

    const dataScript = clone.querySelector('#ielts-data-store');
    if (dataScript) {
      dataScript.textContent = '\n' + JSON.stringify(payload, null, 2).replace(/<\/script>/gi, '<\\/script>') + '\n';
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

  // Export Self-Contained Single-File Offline HTML
  document.getElementById('btn-export-html').addEventListener('click', () => {
    const merged = getMergedData();
    const today = new Date().toISOString().slice(0, 10);
    const cleanPayload = {
      meta: {
        version: merged.meta.version || '1.0',
        profile: merged.meta.profile || 'personal',
        lastUpdated: today,
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: merged.meta.masteredIds
      },
      modules: merged.modules,
      notes: merged.notes,
      knowledge: merged.knowledge
    };
    exportStandaloneHtml(cleanPayload, `ielts-folio-${today}.html`, '已导出最新单文件离线 HTML');
  });

  // Export Clean Blank Personal Folio (Zero-Code Beginner Entry)
  function downloadBlankFolio() {
    const today = new Date().toISOString().slice(0, 10);
    const blankPayload = {
      meta: {
        version: (baseData.meta && baseData.meta.version) || '1.0',
        profile: 'personal',
        lastUpdated: today,
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: []
      },
      modules: baseData.modules,
      notes: [],
      knowledge: []
    };
    exportStandaloneHtml(blankPayload, 'ielts-folio-personal.html', '已下载空白个人离线本，双击即可开始记录');
  }
  if (btnExportBlank) btnExportBlank.addEventListener('click', downloadBlankFolio);
  if (btnBannerExportBlank) btnBannerExportBlank.addEventListener('click', downloadBlankFolio);

  // Export & Import JSON
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const merged = getMergedData();
    const payload = { meta: merged.meta, modules: merged.modules, notes: merged.notes, knowledge: merged.knowledge };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ielts-folio-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
        const baseIds = new Set(baseData.notes.map(n => n.id));
        localState.addedNotes = imported.notes.filter(n => !baseIds.has(n.id));
        if (Array.isArray(imported.knowledge)) {
          const baseKbMap = new Map(baseData.knowledge.map(k => [k.id, JSON.stringify(k)]));
          localState.addedKnowledge = imported.knowledge.filter(k => baseKbMap.get(k.id) !== JSON.stringify(k));
        }
        if (imported.meta && Array.isArray(imported.meta.masteredIds)) {
          localState.masteredIds = imported.meta.masteredIds;
        }
        saveLocalState();
        renderAll();
        showToast('JSON 导入成功');
      } catch (err) {
        showToast('导入失败：JSON 格式不正确');
      }
      importInput.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  renderAll();
})();
