  // =========================================================================
  // Note Cards, Reading Anatomy, Inline Memory, Extra LLM Fields, KB & renderAll()
  // V3 Lean 4-Tab Edition: notes | kb | packs | train (no bulky separate history tab)
  // =========================================================================
  const STANDARD_NOTE_KEYS = new Set([
    'id', 'module', 'date', 'source', 'title', 'band', 'prompt', 'attempt',
    'verdict', 'diagnosis', 'baseline', 'writingVersions', 'speakingCard',
    'listeningCard', 'readingAnatomy', 'extensions', 'tags', 'examinerFeedback',
    'wordLimit', 'timeLimitSec', 'taskType', 'minWords', 'wordTarget',
    'defaultMinutes', 'kind', 'extra'
  ]);

  const inlineAudioObjectUrls = [];
  function revokeInlineAudioUrls() {
    while (inlineAudioObjectUrls.length) {
      try { URL.revokeObjectURL(inlineAudioObjectUrls.pop()); } catch (e) {}
    }
  }

  function confirmActionSafe(message, opts, onConfirmed) {
    if (typeof window !== 'undefined' && typeof window.showConfirmDialog === 'function') {
      window.showConfirmDialog(message, { ...(opts && typeof opts === 'object' ? opts : {}), onConfirm: onConfirmed });
      return;
    }
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(message) && typeof onConfirmed === 'function') onConfirmed();
    }
  }

  const NOTES_PAGE_SIZE = 20;
  const notesPaginationState = {
    module: '',
    filterSig: '',
    visibleCount: NOTES_PAGE_SIZE,
    pendingTargetNoteId: ''
  };

  function ensureNoteVisibleInList(noteId) {
    const cleanId = String(noteId || '').trim();
    if (!cleanId) return;
    notesPaginationState.pendingTargetNoteId = cleanId;
  }
  if (typeof window !== 'undefined') {
    window.ensureNoteVisibleInList = ensureNoteVisibleInList;
  }

  const _noteSearchIndexCache = new WeakMap();
  function getNoteSearchText(n) {
    if (!n || typeof n !== 'object') return '';
    const sig = `${n.updatedAt || ''}|${n.title || ''}|${Array.isArray(n.tags) ? n.tags.length : 0}`;
    const hit = _noteSearchIndexCache.get(n);
    if (hit && hit.sig === sig) return hit.text;
    let text = '';
    try {
      text = JSON.stringify(n).toLowerCase();
    } catch (e) {
      text = `${n.id || ''} ${n.title || ''} ${n.prompt || ''} ${(n.tags || []).join(' ')}`.toLowerCase();
    }
    _noteSearchIndexCache.set(n, { sig, text });
    return text;
  }

  function formatExtraFieldValue(val, depth) {
    const d = Number(depth) || 0;
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') return formatRich(val);
    if (typeof val === 'number' || typeof val === 'boolean') return `<code>${escapeHtml(String(val))}</code>`;
    if (Array.isArray(val)) {
      if (!val.length) return '';
      if (val.every(v => typeof v === 'string' || typeof v === 'number')) {
        return `<ul style="margin:2px 0 0 18px;font-size:12.8px;line-height:1.6;">${val.map(v => `<li>${formatRich(String(v))}</li>`).join('')}</ul>`;
      }
      if (d >= 2) return `<code>${escapeHtml(JSON.stringify(val))}</code>`;
      return `<div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">${val.map(v => `<div style="padding:6px 8px;border-radius:6px;background:var(--subtle);border:1px solid var(--line-soft);">${formatExtraFieldValue(v, d + 1)}</div>`).join('')}</div>`;
    }
    if (typeof val === 'object') {
      const entries = Object.entries(val).filter(([k, v]) => !String(k).startsWith('_') && v !== null && v !== undefined && v !== '');
      if (!entries.length) return '';
      if (d >= 2) return `<code>${escapeHtml(JSON.stringify(val))}</code>`;
      return `<div style="display:flex;flex-direction:column;gap:5px;margin-top:4px;">${entries.map(([k, v]) => `<div><span class="ext-key" style="margin-right:6px;">${escapeHtml(k)}</span><span>${formatExtraFieldValue(v, d + 1)}</span></div>`).join('')}</div>`;
    }
    return escapeHtml(String(val));
  }

  function buildExtraFieldsDrawerHtml(n) {
    if (!n || typeof n !== 'object') return '';
    const extraPairs = [];
    if (n.extra && typeof n.extra === 'object' && !Array.isArray(n.extra)) {
      Object.entries(n.extra).forEach(([k, v]) => {
        if (!String(k).startsWith('_') && v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) {
          extraPairs.push([k, v]);
        }
      });
    }
    Object.keys(n).forEach(k => {
      if (STANDARD_NOTE_KEYS.has(k) || String(k).startsWith('_')) return;
      const v = n[k];
      if (v === null || v === undefined || v === '' || typeof v === 'function') return;
      if (Array.isArray(v) && !v.length) return;
      if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) return;
      extraPairs.push([k, v]);
    });
    if (!extraPairs.length) return '';
    return `
      <details class="review-drawer">
        <summary class="review-summary">
          <span class="review-summary-left">
            <span class="review-chevron">▸</span>
            <span>✨ AI 扩展字段（${extraPairs.length} 项）</span>
          </span>
          <span>展开 / 收起</span>
        </summary>
        <div class="review-drawer-body">
          ${extraPairs.map(([k, v]) => `
            <div style="padding:8px 10px;border-radius:7px;background:var(--paper);border:1px solid var(--line-soft);font-size:13px;line-height:1.6;">
              <div class="mini-label" style="margin-bottom:3px;">${escapeHtml(k)}</div>
              <div>${formatExtraFieldValue(v, 0)}</div>
            </div>
          `).join('')}
        </div>
      </details>
    `;
  }

  function noteHasAttemptRecord(n, data) {
    const nMem = (data && data.noteMemory && data.noteMemory[n.id]) || null;
    const hasDirectFb = Boolean(n && (n.examinerFeedback || (n.speakingCard && n.speakingCard.examinerFeedback)));
    if (!nMem) return hasDirectFb;
    return Boolean(
      hasDirectFb ||
      nMem.lastAttempt ||
      nMem.examinerFeedback ||
      (nMem.examinerFeedbackBySlot && typeof nMem.examinerFeedbackBySlot === 'object' && Object.keys(nMem.examinerFeedbackBySlot).length > 0) ||
      (nMem.bestScore !== undefined && nMem.bestScore !== null) ||
      (Number(nMem.reviewCount) || 0) > 0 ||
      (Array.isArray(nMem.highlights) && nMem.highlights.length > 0)
    );
  }

  const _lazyReadingAnatomyNotes = new Map();

  function renderReadingAnatomySegs(segs) {
    return (segs || []).map(seg => {
      if (seg.role === 'plain') return escapeHtml(seg.text);
      const aAttr = (seg.anchors && seg.anchors.length) ? ` data-anchors="${escapeHtml(seg.anchors.join(','))}"` : '';
      const rAttr = (seg.refs && seg.refs.length) ? ` data-refs="${escapeHtml(seg.refs.join(','))}"` : '';
      const badgeBefore = seg.refBadge ? `<span class="ra-ref-badge">${escapeHtml(seg.refBadge)}</span>` : '';
      const numAfter = seg.anchorNum ? `<span class="ra-num" title="被修饰/被指代目标 ${escapeHtml(seg.anchorNum)}">${escapeHtml(seg.anchorNum)}</span>` : '';
      return `<span class="ra-tok ra-${escapeHtml(seg.role)}"${aAttr}${rAttr}>${badgeBefore}${escapeHtml(seg.text)}${numAfter}</span>`;
    }).join('');
  }

  function getReadingAnatomyStmtLabel(n, ra) {
    const qTypeText = (ra && ra.questionType) || '';
    const qContext = `${qTypeText} ${(n && n.source) || ''} ${(n && n.prompt) || ''}`;
    const hasOptions = Boolean(ra && Array.isArray(ra.options) && ra.options.length);
    const isGapFill = /填空|summary|gap|completion|简答|short/i.test(qContext);
    return isGapFill ? '题干填空与词性定位' : (hasOptions ? '题干定位与选项考点' : '题干定位与考点对照');
  }

  function renderReadingAnatomyCore(item, boxKey, itemQType, itemStmtLabel) {
    const iAnsUpper = item.answer ? String(item.answer).trim().toUpperCase() : '';
    const iAnsCls = (iAnsUpper === 'FALSE' || iAnsUpper === 'NO')
      ? 'ans-false'
      : (iAnsUpper === 'NOT GIVEN' ? 'ans-ng' : '');
    const iHasOptions = Array.isArray(item.options) && item.options.length;

    const iRelationsHtml = (item.relations && item.relations.length) ? `
      <div class="ra-rel-box">
        <div class="ra-rel-header">
          <div class="mini-label" style="margin-bottom:0;">谁修饰谁 · 谁指代谁（${(typeof isTouchInputMode === 'function' && isTouchInputMode()) ? '点击任意一条' : '悬停或点击任意一条'}，上方核心句同步高亮对应对象）</div>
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
            <span><span class="ra-dot ra-dot-subj"></span>主语/核心</span>
            <span><span class="ra-dot ra-dot-verb"></span>谓语/动作</span>
            <span><span class="ra-dot ra-dot-obj"></span>宾语/表语</span>
            <span><span class="ra-dot ra-dot-mod"></span>定语/插入(先跳)</span>
            <span><span class="ra-dot ra-dot-purp"></span>状语补充(先跳)</span>
            <span><span class="ra-dot ra-dot-conflict"></span>考点/干扰</span>
          </div>
          <button type="button" class="btn btn-sm" data-skeleton-btn="${escapeHtml(boxKey)}">一键隐去修饰，只看主干</button>
        </div>
        ${(item.passageSegments && item.passageSegments.length) ? `
          <div>
            <div class="mini-label">核心句彩色句法拆解（带 ①②③④ 修饰与指代标注）</div>
            <div class="ra-sentence">${renderReadingAnatomySegs(item.passageSegments)}</div>
          </div>
        ` : ''}
        ${iRelationsHtml}
        ${(item.statementSegments && item.statementSegments.length) ? `
          <div style="padding-top:10px;border-top:1px solid var(--line);">
            <div class="mini-label">${itemStmtLabel}</div>
            <div class="ra-sentence">${renderReadingAnatomySegs(item.statementSegments)}</div>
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

  function buildReadingSubQuestionPanelInnerHtml(n, sq, stmtLabel) {
    return `
      <div class="ra-step-block">
        <div class="ra-step-kicker">第 1 步 · 读题干，圈定定位词</div>
        <div style="font-family:var(--font-hero);font-size:14.5px;font-weight:600;color:var(--ink);">${escapeHtml(sq.question)}</div>
        ${(sq.keywords && sq.keywords.length) ? `
          <div class="ra-kw-grid">
            ${sq.keywords.map(kw => {
              const kwClean = String(kw.word || '').trim();
              const hasEn = /[a-zA-Z]{2,}/.test(kwClean) && !/[\u4e00-\u9fa5]/.test(kwClean);
              return `
              <div class="ra-kw-card">
                <div><span class="good-chip">${escapeHtml(kw.word)}</span>${hasEn ? ` <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(kwClean)}" title="查牛津离线词典">📖</button>` : ''} <span style="color:var(--ink-faint);">→</span> <span style="font-family:var(--font-en);font-weight:600;color:var(--ochre);">${escapeHtml(kw.match)}</span></div>
                ${kw.role ? `<span class="ra-kw-role">${escapeHtml(kw.role)}</span>` : ''}
              </div>
            `;
            }).join('')}
          </div>
        ` : ''}
      </div>
      ${(sq.locateTrace && sq.locateTrace.length) ? `
        <div class="ra-step-block">
          <div class="ra-step-kicker">第 2 步 · 回整段扫读，判断并锁定核心考察句</div>
          <ul class="ra-trace-list">${sq.locateTrace.map(line => `<li>${formatRich(line)}</li>`).join('')}</ul>
        </div>
      ` : ''}
      <div class="ra-step-block" style="padding:0;border:none;background:transparent;">
        <div class="ra-step-kicker" style="margin-bottom:4px;">第 3 步 · 核心句彩色深度分析与最终锁定答案</div>
        ${renderReadingAnatomyCore(sq, `${n.id}-${sq.id}`, '', stmtLabel)}
      </div>
    `;
  }

  function highlightReadingTermsSafe(rawText, terms) {
    const escaped = escapeHtml(rawText);
    if (!Array.isArray(terms) || !terms.length) return escaped;
    const sorted = Array.from(new Set(
      terms.map(t => String(t || '').trim()).filter(Boolean)
    )).sort((a, b) => b.length - a.length);
    if (!sorted.length) return escaped;
    const pattern = sorted
      .map(t => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    if (!pattern) return escaped;
    return escaped.replace(new RegExp(`(${pattern})`, 'gi'), '<mark class="ra-kw-mark">$1</mark>');
  }

  function buildReadingAnatomyHtml(n) {
    const ra = n.readingAnatomy || null;
    if (!ra) return '';

    const qTypeText = ra.questionType || '';
    const hasParagraphDrill = Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length && Array.isArray(ra.subQuestions) && ra.subQuestions.length;
    const stmtLabel = getReadingAnatomyStmtLabel(n, ra);

    if (hasParagraphDrill) {
      if (n && n.id) _lazyReadingAnatomyNotes.set(String(n.id), n);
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
                const inner = isT ? highlightReadingTermsSafe(ps.text, firstTerms) : escapeHtml(ps.text);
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

          ${ra.subQuestions.map((sq, idx) => (idx === 0
            ? `<div class="ra-qpanel" data-qpanel="${escapeHtml(sq.id)}" data-lazy-rendered="1">${buildReadingSubQuestionPanelInnerHtml(n, sq, stmtLabel)}</div>`
            : `<div class="ra-qpanel is-hidden" data-qpanel="${escapeHtml(sq.id)}" data-lazy-sq-note="${escapeHtml(n.id)}" data-lazy-sq-idx="${idx}"></div>`
          )).join('')}
        </div>
      `;
    }
    return renderReadingAnatomyCore(ra, n.id, qTypeText, stmtLabel);
  }

  function buildInlineLastAttemptHtml(n, nMem) {
    const la = (nMem && nMem.lastAttempt && typeof nMem.lastAttempt === 'object') ? nMem.lastAttempt : null;
    const isSpeaking = n.module === 'speaking';
    if (!la && !isSpeaking) return '';

    const parts = [];
    if (la) {
      if (n.module === 'reading') {
        const hasScore = la.total !== undefined && la.total > 0;
        parts.push(`
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line-soft);font-size:12.5px;">
            <span><strong>最近 1 次作答（${escapeHtml(la.date || '')}）：</strong>${hasScore ? `正确 <strong>${la.correct || 0}/${la.total}</strong>（${la.accuracy || 0}%）` : '已完成自测'}${la.durationSec ? ` · 用时 ${formatTimer(la.durationSec)}` : ''}</span>
            <button type="button" class="btn btn-sm" data-replay-note="${escapeHtml(n.id)}">🔍 回放上次作答</button>
          </div>
        `);
      } else if (n.module === 'listening') {
        const typos = Array.isArray(la.typos) ? la.typos : [];
        parts.push(`
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line-soft);font-size:12.5px;">
            <span><strong>最近 1 次作答（${escapeHtml(la.date || '')}）：</strong>正确 <strong>${la.correct || 0}/${la.total || 0}</strong>（${la.accuracy || 0}%）${typos.length ? ` · 误拼 ${typos.length} 词` : ' · 全对 ✓'}</span>
            ${typos.length ? `<button type="button" class="btn btn-primary btn-sm" data-drill-note-typos="${escapeHtml(n.id)}">🔁 重拼上次 ${typos.length} 个错词</button>` : ''}
          </div>
        `);
      } else if (n.module === 'writing') {
        parts.push(`
          <details class="review-drawer">
            <summary class="review-summary">
              <span class="review-summary-left">
                <span class="review-chevron">▸</span>
                <span>✍️ 最近 1 次手写/模考作答（${escapeHtml(la.date || '')} · ${la.wordCount || 0} words）</span>
              </span>
              <span>展开 / 收起</span>
            </summary>
            <div class="review-drawer-body">
              <div style="font-family:var(--font-en);font-size:13.8px;line-height:1.72;padding:10px 12px;border-radius:8px;background:var(--paper);border:1px solid var(--line-soft);white-space:pre-wrap;">${escapeHtml(la.text || '')}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" data-copy-last-w="${escapeHtml(n.id)}">📋 复制本稿 + 考官批改 Prompt</button>
                <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(n.id)}" data-sf-mod="writing">📥 导入考官评语</button>
              </div>
            </div>
          </details>
        `);
      } else if (n.module === 'speaking') {
        const sc = la.scores || {};
        parts.push(`
          <div style="padding:9px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line-soft);font-size:12.5px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
              <span><strong>最近 1 次开口记录（${escapeHtml(la.date || '')}）：</strong>${sc.overall ? `自评 Overall <strong>${Number(sc.overall).toFixed(1)}</strong>` : '已打卡'}${la.durationSec ? ` · ${formatTimer(la.durationSec)}` : ''}</span>
              <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(n.id)}" data-sf-mod="speaking">📥 导入第三方考官评语</button>
            </div>
            ${(sc.fc || sc.lr || sc.gra || sc.pr) ? `
              <div class="speaking-ref-scores">
                ${sc.fc ? `<span class="score-chip">FC ${sc.fc}</span>` : ''}
                ${sc.lr ? `<span class="score-chip">LR ${sc.lr}</span>` : ''}
                ${sc.gra ? `<span class="score-chip">GRA ${sc.gra}</span>` : ''}
                ${sc.pr ? `<span class="score-chip">PR ${sc.pr}</span>` : ''}
              </div>
            ` : ''}
            ${la.prepNotes ? `<div style="white-space:pre-wrap;color:var(--ink-muted);"><strong>1 分钟草稿：</strong>${escapeHtml(la.prepNotes)}</div>` : ''}
            ${(la.usedPhrases && la.usedPhrases.length) ? `<div style="color:var(--accent-deep);">✓ 点亮词块：${escapeHtml(la.usedPhrases.join(' · '))}</div>` : ''}
          </div>
        `);
      }
    }

    if (isSpeaking) {
      parts.push(`<div class="inline-sp-audio-slot" data-sp-audio-slot="${escapeHtml(n.id)}"></div>`);
    }
    return parts.join('');
  }

  function buildNoteCardActionButtonsHtml(n, isMastered) {
    return `
      <div class="card-top-actions">
        <button type="button" class="btn btn-accent-soft btn-sm" data-exam-note-id="${escapeHtml(n.id)}" data-exam-note-mod="${escapeHtml(n.module)}" title="切换至 CD-IELTS 仿真宽屏考场作答本题">📝 考场作答</button>
        <button type="button" class="card-icon-btn" data-quick-tip-mod="${escapeHtml(n.module)}" data-quick-tip-src="${escapeHtml(n.id)}" title="顺手记一条本题技巧或心得">💡 记心得</button>
        <button type="button" class="card-icon-btn" data-edit-id="${escapeHtml(n.id)}" title="在线编辑本条笔记">编辑</button>
        <button type="button" class="card-icon-btn btn-danger-ghost" data-delete-id="${escapeHtml(n.id)}" title="删除本条笔记">删除</button>
        <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">
          ${isMastered ? '✓ 已掌握' : '○ 标记掌握'}
        </button>
      </div>
    `;
  }

  function buildNoteCardBodyInner(n, data) {
    const hideAns = quizMode && !revealedInQuiz.has(n.id);
    const nMem = (data && data.noteMemory && data.noteMemory[n.id]) || null;

    const memPills = [];
    const revCnt = nMem ? (Number(nMem.reviewCount) || Number(nMem.attemptsCount) || 0) : 0;
    if (revCnt > 0) memPills.push(`已练 ${revCnt} 次`);
    if (nMem && nMem.bestScore !== undefined && nMem.bestScore !== null) {
      if (n.module === 'speaking') memPills.push(`最高 Overall ${Number(nMem.bestScore).toFixed(1)}`);
      else if (n.module === 'writing') memPills.push(`最高 ${nMem.bestScore} 词`);
      else memPills.push(`最高 ${nMem.bestScore}%`);
    }
    if (n.module === 'speaking' && nMem && nMem.examinerFeedbackBySlot && typeof nMem.examinerFeedbackBySlot === 'object') {
      const fbSlots = Object.keys(nMem.examinerFeedbackBySlot).filter(k => nMem.examinerFeedbackBySlot[k]);
      if (fbSlots.length > 0) {
        const slotLabels = fbSlots.sort((a, b) => {
          if (/#ALL$/i.test(a)) return 1;
          if (/#ALL$/i.test(b)) return -1;
          return a.localeCompare(b);
        }).map(k => (/#ALL$/i.test(k) ? '整话题' : (k.includes('#') ? k.split('#')[1] : '单评')));
        memPills.push(`评语 ${slotLabels.join('/')}`);
      }
    }
    if (nMem && nMem.highlights && nMem.highlights.length) memPills.push(`高亮 ${nMem.highlights.length} 处`);
    if (nMem && nMem.lastReviewed) memPills.push(`上次 ${nMem.lastReviewed}`);
    const memStripHtml = memPills.length ? `<div class="note-mem-strip">${memPills.map(p => `<span class="note-mem-pill">${escapeHtml(p)}</span>`).join('')}</div>` : '';

    const writingHtml = (n.writingVersions && n.writingVersions.length) ? `
      <div class="band8-box">
        <div class="band8-kicker">BAND 8.0+ 学术书面范式</div>
        ${n.writingVersions.map(v => `
          <div class="ver-entry">
            ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
            <div class="en-hero"${String(v.text || '').includes('\n') ? ' style="white-space:pre-wrap;"' : ''}>${escapeHtml(v.text)}</div>
            ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    ` : '';

    const sc = n.speakingCard || null;
    const resolvedNoteFb = (n && n.id && typeof getExaminerFeedback === 'function')
      ? getExaminerFeedback(data, n.id, n)
      : null;
    let examinerRefHtml = '';
    if (resolvedNoteFb && typeof renderExaminerFeedbackCard === 'function') {
      const inferredFbMod = (n.module === 'writing' || n.module === 'speaking')
        ? n.module
        : ((resolvedNoteFb.tr !== undefined || resolvedNoteFb.ta !== undefined || resolvedNoteFb.cc !== undefined || (resolvedNoteFb.scores && (resolvedNoteFb.scores.tr !== undefined || resolvedNoteFb.scores.ta !== undefined || resolvedNoteFb.scores.cc !== undefined)))
          ? 'writing'
          : 'speaking');
      examinerRefHtml = renderExaminerFeedbackCard(n.id, data, false, inferredFbMod, n);
    }
    const speakingCuePreview = (sc && sc.cuePoints && sc.cuePoints.length) ? `
      <div class="cue-card-box">
        <div class="mini-label">${escapeHtml(sc.part || 'SPEAKING CUE CARD')} · 话题要点</div>
        <ul class="cue-list">${sc.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>
      </div>
    ` : '';

    const speakingBodyHtml = sc ? `
      ${(sc.versions && sc.versions.length) ? `
        <div class="speaking-box">
          <div class="band8-kicker">BAND 8.0+ 地道口语范式</div>
          ${sc.versions.map(v => `
            <div class="ver-entry">
              ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
              <div class="en-hero"${String(v.text || '').includes('\n') ? ' style="white-space:pre-wrap;"' : ''}>${escapeHtml(v.text)}</div>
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
                <div>${typeof id.qIdx === 'number' ? `<span class="sp-idiom-qtag">Q${id.qIdx + 1}</span>` : ''}<span class="idiom-phrase">${escapeHtml(id.phrase)}</span> <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(id.phrase)}" title="查牛津离线词典">📖</button><span class="idiom-meaning">${escapeHtml(id.meaning)}</span></div>
                ${id.example ? `<div class="idiom-ex">${escapeHtml(id.example)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      ${(sc.pronunciationTips && sc.pronunciationTips.length) ? `
        <ul class="ra-steps">${sc.pronunciationTips.map(tip => `<li class="ra-step-item">${formatRich(tip)}</li>`).join('')}</ul>
      ` : ''}
    ` : '';

    const lc = n.listeningCard || null;
    const hasListenDict = Boolean(lc && Array.isArray(lc.dictationItems) && lc.dictationItems.length);
    const hasListenMcq = Boolean(lc && Array.isArray(lc.mcqItems) && lc.mcqItems.length);
    const listeningMcqHtml = hasListenMcq ? `
      <div class="listen-mcq-section" style="display:flex;flex-direction:column;gap:12px;${hasListenDict ? 'padding-top:12px;border-top:1px dashed var(--line);' : ''}">
        <div class="mini-label" style="margin-bottom:0;">听力选择题 · Multiple Choice（${lc.mcqItems.length} 题${hideAns ? ' · 藏答案速刷已隐去答案，点击选项或「显示答案」核对' : ''}）</div>
        ${lc.mcqItems.map((mq, mIdx) => {
          const opts = Array.isArray(mq.options) ? mq.options : [];
          const explicitAns = String(mq.answer || '').trim().toUpperCase();
          const correctOpt = opts.find(o => o && o.correct === true);
          const derivedAns = explicitAns || (correctOpt ? String(correctOpt.key || '').trim().toUpperCase() : '');
          const qPrefix = mq.id ? `${mq.id}` : `Q${mIdx + 1}`;
          return `
            <div class="dict-item listen-mcq-item" data-listen-mcq="${escapeHtml(n.id)}-${mIdx}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div class="dict-sentence" style="font-weight:600;"><span style="color:var(--ink-faint);font-size:12px;margin-right:6px;">${escapeHtml(qPrefix)}.</span>${escapeHtml(mq.question || '')}</div>
                ${(mq.question && (supportsTTS || typeof speakText === 'function')) ? `<button type="button" class="tts-btn" data-speak-sentence="${escapeHtml(mq.question)}" title="朗读本题题干">🔊 朗读</button>` : ''}
              </div>
              <ul class="ra-opt-list" style="margin-top:8px;">
                ${opts.map(opt => {
                  const optKeyUpper = String(opt.key || '').trim().toUpperCase();
                  const isAns = opt.correct === true || (Boolean(derivedAns) && optKeyUpper === derivedAns);
                  const isDist = !isAns && (opt.correct === false || Boolean(derivedAns));
                  const stateCls = hideAns ? '' : (isAns ? 'is-correct' : (isDist ? 'is-distractor' : ''));
                  return `
                    <li class="ra-opt-item listen-mcq-opt ${stateCls}" data-mcq-correct="${isAns ? '1' : '0'}" data-mcq-distractor="${isDist ? '1' : '0'}"${hideAns ? ' style="cursor:pointer;" title="点击核对本题答案"' : ''}>
                      <span class="ra-opt-key"><span class="listen-mcq-check"${(hideAns || !isAns) ? ' style="display:none"' : ''}>✓ </span>${escapeHtml(opt.key || '')}</span>
                      <div>
                        <div class="ra-opt-text">${escapeHtml(opt.text || '')}</div>
                        ${opt.why ? `<div class="ra-opt-why listen-mcq-why"${hideAns ? ' style="display:none"' : ''}>${formatRich(opt.why)}</div>` : ''}
                      </div>
                    </li>
                  `;
                }).join('')}
              </ul>
              ${(derivedAns || mq.tip) ? `
                <div class="dict-answer-hint listen-mcq-hint ${hideAns ? '' : 'visible'}">
                  ${derivedAns ? `<div><strong>标准答案：</strong><span class="good-chip">${escapeHtml(derivedAns)}</span></div>` : ''}
                  ${mq.tip ? `<div style="margin-top:4px;"><strong>同义替换 / 听辨提示：</strong>${formatRich(mq.tip)}</div>` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';
    const listeningHtml = (hasListenDict || hasListenMcq) ? `
      <div class="dictation-box" data-dict-box="${escapeHtml(n.id)}">
        <div class="dict-head">
          <div>
            <div class="mini-label" style="margin-bottom:2px;">${escapeHtml(lc.section || '听力精听自测')}${lc.wordLimit ? ` · ${escapeHtml(lc.wordLimit)}` : ''}</div>
            ${lc.audioHint ? `<div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(lc.audioHint)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${hasListenDict ? `<button type="button" class="btn btn-primary btn-sm" data-dict-check="${escapeHtml(n.id)}">核对拼写并同步 SRS</button>` : ''}
            <button type="button" class="btn btn-sm" data-dict-reveal="${escapeHtml(n.id)}">显示答案</button>
            ${(hasListenDict || hideAns) ? `<button type="button" class="btn btn-sm" data-dict-reset="${escapeHtml(n.id)}">${hasListenDict ? '清空重填' : '隐藏答案'}</button>` : ''}
          </div>
        </div>
        ${hasListenDict ? lc.dictationItems.map((item, idx) => {
          let blankCursor = 0;
          const parts = escapeHtml(item.sentence).split('___');
          const renderedLine = parts.map((chunk, pIdx) => {
            if (pIdx >= parts.length - 1) return chunk;
            const ans = (item.blanks && item.blanks[blankCursor]) ? item.blanks[blankCursor] : '';
            blankCursor++;
            return chunk + `<input type="text" class="dict-input" data-ans="${escapeHtml(ans)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="填入词汇">`;
          }).join('');
          const fullSentence = interpolateListeningSentence(item.sentence, item.blanks);
          return `
            <div class="dict-item">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div class="dict-sentence"><span style="color:var(--ink-faint);font-size:12px;margin-right:6px;">0${idx + 1}.</span>${renderedLine}</div>
                ${(supportsTTS || typeof speakText === 'function') ? `<button type="button" class="tts-btn" data-speak-sentence="${escapeHtml(fullSentence)}" data-speak-note-id="${escapeHtml(n.id)}" title="朗读完整句子（自动替换空格为标准词，优先匹配挂载本地音频）">🔊 朗读</button>` : ''}
              </div>
              <div class="dict-answer-hint">
                <div><strong>标准答案：</strong>${(item.blanks || []).map(b => `<span class="good-chip">${escapeHtml(b)}</span><button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(b)}" title="查牛津离线词典">📖</button>`).join(' ')}</div>
                ${item.phoneticTip ? `<div style="margin-top:4px;"><strong>连读 / 听辨要点：</strong>${formatRich(item.phoneticTip)}</div>` : ''}
                ${item.trap ? `<div style="margin-top:3px;color:var(--ink-faint);font-size:12px;"><strong>易错陷阱：</strong>${formatRich(item.trap)}</div>` : ''}
              </div>
            </div>
          `;
        }).join('') : ''}
        ${listeningMcqHtml}
      </div>
    ` : '';

    const ra = n.readingAnatomy || null;
    const ansUpper = (ra && ra.answer) ? String(ra.answer).trim().toUpperCase() : '';
    const qContext = `${(ra && ra.questionType) || ''} ${n.source || ''} ${n.prompt || ''}`;
    const hasTopOptions = Boolean(ra && Array.isArray(ra.options) && ra.options.length);
    const hasParagraphDrill = Boolean(ra && Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length && Array.isArray(ra.subQuestions) && ra.subQuestions.length);
    const realQuizSqs = hasParagraphDrill ? ra.subQuestions.filter(sq => !isDrillSubQuestionSafe(sq)) : [];
    const hasSubOptions = realQuizSqs.some(sq => Array.isArray(sq.options) && sq.options.length);
    const hasOptions = hasTopOptions || hasSubOptions;
    const isTFNG = Boolean(ra) && (/t\/?f\/?ng|y\/?n\/?ng|判断/i.test(qContext) || ['TRUE', 'FALSE', 'NOT GIVEN', 'YES', 'NO'].includes(ansUpper));
    const isGapFill = Boolean(ra) && /填空|summary|gap|completion|简答|short/i.test(qContext);
    const isTranslationOnly = Boolean(ra) && !hasParagraphDrill && !ra.answer && !hasOptions && !(ra.statementSegments && ra.statementSegments.length);
    const readingAnatomyHtml = buildReadingAnatomyHtml(n);

    // Hide listening extensions spoilers during quick-hide mode until checked/revealed
    const hideListeningExt = Boolean(lc && hideAns);
    const extHtml = (n.extensions && n.extensions.length) ? `
      <div class="ext-strip" data-note-ext="${escapeHtml(n.id)}"${hideListeningExt ? ' style="display:none"' : ''}>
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

    const inlineAttemptHtml = buildInlineLastAttemptHtml(n, nMem);
    const extraFieldsDrawerHtml = buildExtraFieldsDrawerHtml(n);

    const tagsHtml = (n.tags && n.tags.length) ? `
      <div class="tag-row">${n.tags.map(t => `<span class="tag-chip" data-tag="${escapeHtml(t)}"># ${escapeHtml(t)}</span>`).join('')}</div>
    ` : '';

    const raQuizGuide = isTFNG
      ? '先自己剥离修饰抓主干，判断 TRUE / FALSE / NOT GIVEN（或 YES / NO / NOT GIVEN）'
      : (hasOptions
        ? '先自己剥离修饰抓主干，从下方选项中选出最匹配的一项'
        : (isGapFill
          ? '先自己抓主干定位原文同义替换，确定填空词与词性'
          : '先自己剥离修饰抓主干，试着顺句理解并作答'));

    const renderUnspoiledOptions = (opts, extraStyle) => `
      <ul class="ra-opt-list" style="${extraStyle || 'margin-top:8px;'}">
        ${opts.map(opt => `<li class="ra-opt-item"><span class="ra-opt-key">${escapeHtml(opt.key)}</span><div class="ra-opt-text">${escapeHtml(opt.text)}</div></li>`).join('')}
      </ul>
    `;

    // Synthesize rawPassage when missing & exclude S*Drill / kind:"drill" in quick-hide preview (no ①②③!)
    const synthesizedRaw = ra ? synthesizeRawPassage(ra) : '';
    const quizSubQsHtml = (hasParagraphDrill && hideAns) ? (() => {
      if (!realQuizSqs.length) return '';
      const sqsWithOpts = realQuizSqs.filter(sq => Array.isArray(sq.options) && sq.options.length);
      const optSigs = sqsWithOpts.map(sq => JSON.stringify(sq.options.map(o => [o.key, o.text])));
      const sharedOptionBank = (sqsWithOpts.length > 1 && optSigs.every(s => s === optSigs[0]))
        ? sqsWithOpts[0].options
        : null;
      return `
        <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line);display:flex;flex-direction:column;gap:8px;">
          <div class="mini-label">本题考题（已过滤长难句补讲与答案）</div>
          ${realQuizSqs.map((sq, si) => {
            const sqOptsHtml = (!sharedOptionBank && Array.isArray(sq.options) && sq.options.length)
              ? renderUnspoiledOptions(sq.options, 'margin-top:8px;')
              : '';
            return `
              <div>
                <div style="font-family:var(--font-en);font-size:13.8px;font-weight:600;">${escapeHtml(sanitizeQuestionLabel(sq.label, si, sq.answer))}：${escapeHtml(sq.question)}</div>
                ${sqOptsHtml}
              </div>
            `;
          }).join('')}
          ${sharedOptionBank ? `
            <div style="margin-top:4px;">
              <div class="mini-label">备选选项（List of Options）</div>
              ${renderUnspoiledOptions(sharedOptionBank, 'margin-top:6px;')}
            </div>
          ` : ''}
        </div>
      `;
    })() : '';

    const quizOptionsPreview = (hasTopOptions && hideAns)
      ? renderUnspoiledOptions(ra.options, 'margin-top:10px;')
      : '';

    const quizPassagePreview = (ra && hideAns && synthesizedRaw) ? `
      <div style="padding:14px 18px;border-radius:var(--radius-sm);background:var(--subtle);border:1px solid var(--line);font-family:var(--font-hero);font-size:14.5px;line-height:1.85;color:var(--ink);">
        <div class="mini-label">${hasParagraphDrill ? '完整原段落（速刷模式已隐去 ①②③ 编号与高亮，先独立找定位词）' : `原文摘录（${raQuizGuide}）`}</div>
        <div>${escapeHtml(synthesizedRaw)}</div>
        ${quizSubQsHtml}
        ${quizOptionsPreview}
      </div>
    ` : '';

    const effectiveHide = hideAns && !lc;

    return `
      ${memStripHtml}
      ${examinerRefHtml}
      ${inlineAttemptHtml}
      ${n.prompt ? `<div class="prompt-text">${escapeHtml(n.prompt)}</div>` : ''}
      ${speakingCuePreview}
      ${quizPassagePreview}

      <div class="quiz-reveal-bar ${effectiveHide ? 'visible' : ''}">
        <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">${ra ? `藏答案速刷已隐藏彩色句法拆解与解析，${raQuizGuide}` : '藏答案速刷已隐藏高分范式与复盘，先试着自己表达一遍'}</div>
        <button type="button" class="btn btn-primary btn-sm" data-reveal-id="${escapeHtml(n.id)}">${ra ? (isTranslationOnly ? '显示彩色句法拆解与译文' : '显示彩色拆解与答案') : '显示 Band 8.0+ 范式'}</button>
      </div>

      <div class="answer-wrap ${effectiveHide ? 'hidden-quiz' : ''}" style="display:${effectiveHide ? 'none' : 'flex'};flex-direction:column;gap:16px;">
        ${readingAnatomyHtml}
        ${writingHtml}
        ${speakingBodyHtml}
        ${listeningHtml}
        ${extHtml}
        ${reviewDrawerHtml}
        ${extraFieldsDrawerHtml}
      </div>

      ${tagsHtml}
    `;
  }

  function buildNoteCard(n, isMastered, data) {
    const actionButtonsHtml = buildNoteCardActionButtonsHtml(n, isMastered);

    if (compactMode) {
      const isExp = expandedCompactIds.has(n.id);
      const compactMetaHtml = (n.source || n.date)
        ? `<div class="card-meta">${n.source ? `<span>${escapeHtml(n.source)}</span>` : ''}${n.date ? `<span class="meta-sep">·</span><span>${escapeHtml(n.date)}</span>` : ''}</div>`
        : '';
      const compactBodyHtml = isExp
        ? `<div class="compact-body" data-compact-rendered="1">${compactMetaHtml}${buildNoteCardBodyInner(n, data)}</div>`
        : `<div class="compact-body" data-compact-lazy="${escapeHtml(n.id)}"></div>`;
      return `
        <article class="note-card is-compact ${isExp ? 'is-expanded' : ''} ${isMastered ? 'mastered' : ''}" data-id="${escapeHtml(n.id)}">
          <div class="compact-row" data-compact-toggle="${escapeHtml(n.id)}">
            <div class="compact-row-left">
              <span class="compact-chevron">▸</span>
              <span class="card-id">${escapeHtml(n.id)}</span>
              <span class="compact-title" title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</span>
              ${(n.tags && n.tags.length) ? `<span class="compact-tags">${n.tags.slice(0, 2).map(t => `<span class="compact-tag-pill"># ${escapeHtml(t)}</span>`).join('')}</span>` : ''}
            </div>
            ${actionButtonsHtml}
          </div>
          ${compactBodyHtml}
        </article>
      `;
    }

    const fullBodyInner = buildNoteCardBodyInner(n, data);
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

  function hydrateInlineSpeakingAudios(container, opts) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    const preserve = Boolean(opts && opts.preserveExistingUrls);
    if (!preserve) revokeInlineAudioUrls();
    const rawSlots = (opts && Array.isArray(opts.slots))
      ? opts.slots
      : Array.from(container.querySelectorAll('[data-sp-audio-slot]'));
    const slots = rawSlots.filter(s => s && s.dataset && s.dataset.spAudioSlot);
    if (!slots.length) return;
    const loader = typeof loadTopicAudio === 'function'
      ? loadTopicAudio
      : (typeof speakingAudioDb !== 'undefined' && speakingAudioDb ? speakingAudioDb.loadLatest : null);
    if (!loader) return;

    const paintSlot = (slot, tid, rec) => {
      if (!rec || !rec.blob || !slot.isConnected) return;
      const url = URL.createObjectURL(rec.blob);
      const ext = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(rec.blob.type) : 'webm';
      inlineAudioObjectUrls.push(url);
      slot.innerHTML = `
        <div style="padding:8px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line-soft);display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;">
            <strong>🎙️ 本题最新录音回放${rec.duration ? `（${formatTimer(rec.duration)}）` : ''}</strong>
            <a class="btn btn-sm" href="${escapeHtml(url)}" download="ielts-speaking-${escapeHtml(tid)}.${escapeHtml(ext)}" style="text-decoration:none;">⬇ 导出 .${escapeHtml(ext)}</a>
          </div>
          <audio controls src="${escapeHtml(url)}" style="width:100%;height:34px;"></audio>
        </div>
      `;
    };

    const fallbackPerSlot = () => {
      slots.forEach(slot => {
        const tid = slot.dataset.spAudioSlot;
        if (!tid || !slot.isConnected) return;
        Promise.resolve(loader(tid))
          .then(rec => (rec && rec.blob) ? rec : loader(`${tid}#Q1`))
          .then(rec => paintSlot(slot, tid, rec))
          .catch(() => {});
      });
    };

    const batchKeyFn = (typeof speakingAudioDb !== 'undefined' && speakingAudioDb && typeof speakingAudioDb.getAllTopicKeys === 'function')
      ? speakingAudioDb.getAllTopicKeys
      : null;

    if (!batchKeyFn) {
      fallbackPerSlot();
      return;
    }

    Promise.resolve()
      .then(() => batchKeyFn())
      .then(keysResult => {
        if (!keysResult) {
          fallbackPerSlot();
          return;
        }
        const keySet = keysResult instanceof Set
          ? keysResult
          : (Array.isArray(keysResult) ? new Set(keysResult) : null);
        if (!keySet) {
          fallbackPerSlot();
          return;
        }
        if (keySet.size === 0) return;
        slots.forEach(slot => {
          const tid = slot.dataset.spAudioSlot;
          if (!tid || !slot.isConnected) return;
          const q1Key = `${tid}#Q1`;
          const hasDirect = keySet.has(tid);
          const hasQ1 = keySet.has(q1Key);
          if (!hasDirect && !hasQ1) return;
          if (hasDirect && hasQ1) {
            Promise.resolve(loader(tid))
              .then(rec => (rec && rec.blob) ? rec : loader(q1Key))
              .then(rec => paintSlot(slot, tid, rec))
              .catch(() => {});
          } else {
            Promise.resolve(loader(hasDirect ? tid : q1Key))
              .then(rec => paintSlot(slot, tid, rec))
              .catch(() => {});
          }
        });
      })
      .catch(() => {
        fallbackPerSlot();
      });
  }

  // Per-module KB Filter State (tag + pinnedOnly)
  const kbFilterState = {
    writing: { tag: 'all', pinnedOnly: false },
    speaking: { tag: 'all', pinnedOnly: false },
    listening: { tag: 'all', pinnedOnly: false },
    reading: { tag: 'all', pinnedOnly: false }
  };

  function getKbFilter(mod) {
    if (!kbFilterState[mod]) kbFilterState[mod] = { tag: 'all', pinnedOnly: false };
    return kbFilterState[mod];
  }

  function renderNoteBodySafe(rawText) {
    if (typeof formatNoteBody === 'function') return formatNoteBody(rawText);
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;
    const closeLists = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    };
    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        closeLists();
        return;
      }
      if (/^#{1,4}\s+/.test(trimmed)) {
        closeLists();
        out.push(`<h4 class="kb-note-h">${formatRich(trimmed.replace(/^#{1,4}\s+/, ''))}</h4>`);
      } else if (/^[-*•]\s+/.test(trimmed)) {
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (!inUl) { out.push('<ul class="kb-note-ul">'); inUl = true; }
        out.push(`<li>${formatRich(trimmed.replace(/^[-*•]\s+/, ''))}</li>`);
      } else if (/^\d+[.)、]\s+/.test(trimmed)) {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (!inOl) { out.push('<ol class="kb-note-ol">'); inOl = true; }
        out.push(`<li>${formatRich(trimmed.replace(/^\d+[.)、]\s+/, ''))}</li>`);
      } else {
        closeLists();
        out.push(`<p class="kb-note-p">${formatRich(trimmed)}</p>`);
      }
    });
    closeLists();
    return `<div class="kb-note-body">${out.join('')}</div>`;
  }

  function buildKbCard(kb, data) {
    const kMem = (data && data.kbMemory && data.kbMemory[kb.id]) || {};
    const typeLabel = kb.type === 'note'
      ? '📝 专题笔记'
      : (kb.type === 'table' ? '📊 对照表格' : '📋 法则清单');

    let bodyHtml = '';
    if (kb.type === 'table') {
      const headers = Array.isArray(kb.headers) ? kb.headers : [];
      const rows = Array.isArray(kb.rows) ? kb.rows : [];
      const colTypes = kb.colTypes || [];
      const colCls = idx => colTypes[idx] ? `col-${escapeHtml(colTypes[idx])}` : '';
      bodyHtml = `
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead><tr>${headers.map((h, i) => `<th class="${colCls(i)}">${escapeHtml(h)}</th>`).join('')}</tr></thead>
            <tbody>${rows.map(r => `<tr>${(Array.isArray(r) ? r : []).map((c, i) => {
              let dictBtn = '';
              if (i === 0 && typeof c === 'string') {
                const plain = (typeof stripRich === 'function' ? stripRich(c) : c)
                  .replace(/\b(v|vt|vi|n|adj|adv|prep|conj|phr)\.\s*/gi, '')
                  .replace(/[（(][^）)]*[）)]/g, '')
                  .split(/[/,;；]/)[0]
                  .trim();
                if (/^[a-zA-Z][a-zA-Z\s'-]{1,40}$/.test(plain) && plain.split(/\s+/).length <= 5) {
                  dictBtn = ` <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(plain)}" title="查牛津离线词典">📖</button>`;
                }
              }
              return `<td class="${colCls(i)}">${formatRich(c)}${dictBtn}</td>`;
            }).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      `;
    } else if (kb.type === 'note') {
      const noteHtml = kb.body ? renderNoteBodySafe(kb.body) : '';
      const extraItems = (Array.isArray(kb.items) && kb.items.length) ? `
        <ul class="rule-list" style="margin-top:10px;">
          ${kb.items.map(it => {
            const isObj = it && typeof it === 'object';
            const text = isObj ? it.text : it;
            const tone = isObj && it.tone === 'muted' ? 'rule-muted' : '';
            return `<li class="rule-item ${tone}">${formatRich(text)}</li>`;
          }).join('')}
        </ul>
      ` : '';
      bodyHtml = noteHtml + extraItems;
    } else if (kb.type === 'rules') {
      const items = Array.isArray(kb.items) ? kb.items : [];
      bodyHtml = `
        <ul class="rule-list">
          ${items.map(it => {
            const isObj = it && typeof it === 'object';
            const text = isObj ? it.text : it;
            const tone = isObj && it.tone === 'muted' ? 'rule-muted' : '';
            return `<li class="rule-item ${tone}">${formatRich(text)}</li>`;
          }).join('')}
        </ul>
      `;
    }

    const tagsHtml = (Array.isArray(kb.tags) && kb.tags.length) ? `
      <div class="kb-card-tags">
        ${kb.tags.map(t => `<button type="button" class="tag-chip" data-kb-tag-chip="${escapeHtml(t)}"># ${escapeHtml(t)}</button>`).join('')}
      </div>
    ` : '';

    const metaBits = [typeLabel, kb.id];
    if (kb.source) metaBits.push(`来源：${kb.source}`);
    if (kb.updatedAt) metaBits.push(`更新 ${String(kb.updatedAt).slice(0, 10)}`);
    else if (kMem.lastReviewed) metaBits.push(`上次复习 ${kMem.lastReviewed}`);

    return `
      <section class="kb-card ${kb.pinned ? 'is-pinned' : ''}" data-kb-id="${escapeHtml(kb.id)}">
        <div class="kb-head">
          <div style="min-width:0;flex:1;">
            <div class="kb-kicker">
              ${kb.pinned ? '<span class="kb-pin-badge">📌 考前置顶</span> ' : ''}${escapeHtml(metaBits.join(' · '))}
            </div>
            <div class="kb-title">${escapeHtml(kb.title)}</div>
            ${kb.subtitle ? `<div class="kb-subtitle">${escapeHtml(kb.subtitle)}</div>` : ''}
            ${tagsHtml}
          </div>
          <div class="kb-card-actions" style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;align-items:flex-start;">
            <button type="button" class="card-icon-btn ${kb.pinned ? 'is-active' : ''}" data-kb-pin="${escapeHtml(kb.id)}" title="${kb.pinned ? '取消考前置顶' : '考前置顶到锦囊'}">${kb.pinned ? '📌 已置顶' : '📌 置顶'}</button>
            <button type="button" class="card-icon-btn" data-kb-edit="${escapeHtml(kb.id)}" title="在线编辑本知识卡">✏️ 编辑</button>
            <button type="button" class="card-icon-btn btn-danger-ghost" data-kb-delete="${escapeHtml(kb.id)}" title="删除本知识卡">🗑️ 删除</button>
            <button type="button" class="mastery-btn ${kMem.bookmarked ? 'checked' : ''}" data-kb-bookmark="${escapeHtml(kb.id)}">${kMem.bookmarked ? '★ 已收藏' : '☆ 收藏'}</button>
            <button type="button" class="mastery-btn ${kMem.mastered ? 'checked' : ''}" data-kb-master="${escapeHtml(kb.id)}">${kMem.mastered ? '✓ 已熟记' : '○ 标熟记'}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function buildPinnedTipsStripHtml(data, mod) {
    if (typeof getPinnedDigest !== 'function' || !MODULE_ORDER.includes(mod)) return '';
    const digest = getPinnedDigest(data, mod);
    const total = digest.tips.length + digest.cards.length;
    if (total === 0) return '';

    const tipsHtml = digest.tips.map(t => {
      const icon = t.tone === 'muted' ? '⚠️ ' : '📌 ';
      const bodyHtml = typeof formatTipBody === 'function' ? formatTipBody(t.text, icon) : `${icon}${formatRich(t.text)}`;
      return `
      <div class="pinned-tips-item ${t.tone === 'muted' ? 'is-muted' : ''}">
        <div style="flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;">
          <div style="flex:1;min-width:180px;">${bodyHtml}</div>
          ${t.tag ? `<span class="compact-tag-pill"># ${escapeHtml(t.tag)}</span>` : ''}
          ${t.source ? `<span class="kb-source-pill">${escapeHtml(t.source)}</span>` : ''}
        </div>
      </div>
    `;
    }).join('');

    const cardsHtml = digest.cards.map(c => `
      <div class="pinned-tips-item" style="cursor:pointer;" data-pinned-jump-card="${escapeHtml(c.id)}" data-pinned-jump-mod="${escapeHtml(mod)}" title="点击跳转至知识库查看完整卡片">
        <div style="flex:1;min-width:0;">
          <strong>${c.type === 'note' ? '📝' : (c.type === 'table' ? '📊' : '📋')} ${escapeHtml(c.title)}</strong>
          ${c.subtitle ? `<span style="color:var(--ink-muted);margin-left:6px;font-size:12px;">${escapeHtml(c.subtitle)}</span>` : ''}
        </div>
        <span style="font-size:11.5px;color:var(--accent);font-weight:600;flex-shrink:0;">查看 →</span>
      </div>
    `).join('');

    return `
      <details class="pinned-tips-strip" id="mod-pinned-tips-strip">
        <summary>
          <span>📌 本科考前锦囊（${total} 条置顶技巧 · 点击考前 10 秒速览）</span>
          <span style="font-size:11.5px;font-weight:600;opacity:0.85;">展开 / 收起 ▾</span>
        </summary>
        <div class="pinned-tips-strip-body">
          ${tipsHtml}
          ${cardsHtml}
          <div style="display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;padding-top:2px;">
            <button type="button" class="btn btn-accent-soft btn-sm" data-pinned-quick-add="${escapeHtml(mod)}">+ 💡 记一条</button>
            <button type="button" class="btn btn-sm" data-pinned-go-kb="${escapeHtml(mod)}">去知识库管理 →</button>
          </div>
        </div>
      </details>
    `;
  }

  function bindPinnedTipsStrip(container, mod) {
    container.querySelectorAll('[data-pinned-go-kb]').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.pinnedGoKb || mod, 'kb'));
    });
    container.querySelectorAll('[data-pinned-quick-add]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({ mode: 'tip', mod: btn.dataset.pinnedQuickAdd || mod });
        }
      });
    });
    container.querySelectorAll('[data-pinned-jump-card]').forEach(row => {
      row.addEventListener('click', () => {
        const targetMod = row.dataset.pinnedJumpMod || mod;
        const targetKbId = row.dataset.pinnedJumpCard;
        const f = getKbFilter(targetMod);
        if (f) { f.tag = 'all'; f.pinnedOnly = false; }
        const si = document.getElementById('search-input');
        if (si) si.value = '';
        navigateTo(targetMod, 'kb');
        setTimeout(() => {
          const el = document.querySelector(`.kb-card[data-kb-id="${targetKbId}"]`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 30);
      });
    });
  }

  let kbMergeState = { active: false, mod: null, selected: new Set() };

  function resetKbMergeState() {
    kbMergeState.active = false;
    kbMergeState.mod = null;
    kbMergeState.selected.clear();
  }

  function renderKbView(data, mod, q) {
    if (kbMergeState.active && kbMergeState.mod !== mod) {
      resetKbMergeState();
    }
    const filter = getKbFilter(mod);
    const tipsCard = typeof getTipsCard === 'function' ? getTipsCard(data, mod) : null;
    const allTips = (tipsCard && Array.isArray(tipsCard.items))
      ? tipsCard.items.filter(it => it && typeof it === 'object' && it.id && it.text)
      : [];
    const allCards = (data.knowledge || []).filter(kb => kb && kb.module === mod && kb.type !== 'tips');

    // Collect distinct tags across tips & KB cards in this module
    const tagSet = new Set();
    allTips.forEach(t => { if (t.tag) tagSet.add(t.tag); });
    allCards.forEach(c => { if (Array.isArray(c.tags)) c.tags.forEach(t => { if (t) tagSet.add(t); }); });
    const allTags = Array.from(tagSet);
    if (filter.tag !== 'all' && !tagSet.has(filter.tag)) filter.tag = 'all';

    // Filter & sort tips (pinned floated to top)
    const filteredTips = allTips.filter(t => {
      if (filter.pinnedOnly && !t.pinned) return false;
      if (filter.tag !== 'all' && t.tag !== filter.tag) return false;
      if (q) {
        const hay = `${t.text || ''} ${t.tag || ''} ${t.source || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

    // Filter & sort topic/knowledge cards (pinned/bookmarked first)
    const kbMem = data.kbMemory || {};
    const filteredCards = allCards.filter(kb => {
      const kMem = kbMem[kb.id] || {};
      if (filter.pinnedOnly && !kb.pinned && !kMem.bookmarked) return false;
      if (filter.tag !== 'all' && !(Array.isArray(kb.tags) && kb.tags.includes(filter.tag))) return false;
      if (q && !JSON.stringify(kb).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      const sa = (a.pinned ? 2 : 0) + (kbMem[a.id] && kbMem[a.id].bookmarked ? 1 : 0);
      const sb = (b.pinned ? 2 : 0) + (kbMem[b.id] && kbMem[b.id].bookmarked ? 1 : 0);
      return sb - sa;
    });

    const toolbarHtml = `
      <div class="kb-toolbar-bar">
        <div class="kb-toolbar-top">
          <div class="kb-toolbar-actions">
            <button type="button" class="btn btn-primary btn-sm" id="btn-kb-add-tip">+ 💡 记一条便签</button>
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-kb-add-card">+ 📝 新建专题卡</button>
            <button type="button" class="btn btn-sm" id="btn-kb-export-md">⬇️ 导出本科笔记 (.md)</button>
            <button type="button" class="mode-pill ${filter.pinnedOnly ? 'active' : ''}" id="btn-kb-pinned-only">📌 仅看置顶/收藏</button>
          </div>
          ${(filter.tag !== 'all' || filter.pinnedOnly || q) ? '<button type="button" class="btn btn-sm" id="btn-kb-reset-filters">重置筛选</button>' : ''}
        </div>
        ${allTags.length ? `
          <div class="kb-tag-pills">
            <button type="button" class="kb-tag-pill ${filter.tag === 'all' ? 'active' : ''}" data-kb-tag="all">全部标签</button>
            ${allTags.map(t => `<button type="button" class="kb-tag-pill ${filter.tag === t ? 'active' : ''}" data-kb-tag="${escapeHtml(t)}"># ${escapeHtml(t)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    `;

    const tipsIdLabel = typeof kbTipsId === 'function' ? kbTipsId(mod) : ('KB-' + (MODULE_PREFIX[mod] || 'W') + '-TIPS');
    if (kbMergeState.active && filteredTips.length < 2) {
      resetKbMergeState();
    }
    const visibleTipIdSet = new Set(filteredTips.map(t => t.id));
    if (kbMergeState.active) {
      Array.from(kbMergeState.selected).forEach(id => {
        if (!visibleTipIdSet.has(id)) kbMergeState.selected.delete(id);
      });
    }
    const inMergeMode = kbMergeState.active && kbMergeState.mod === mod;
    const selectedCount = inMergeMode ? kbMergeState.selected.size : 0;

    const tipsRowsHtml = filteredTips.length
      ? filteredTips.map(t => {
          const tipIcon = t.pinned ? '📌 ' : (t.tone === 'muted' ? '⚠️ ' : '💡 ');
          const tipHtml = typeof formatTipBody === 'function' ? formatTipBody(t.text, tipIcon) : `${tipIcon}${formatRich(t.text)}`;
          const isSel = inMergeMode && kbMergeState.selected.has(t.id);
          return `
          <div class="kb-tip-row ${t.pinned ? 'is-pinned' : ''} ${t.tone === 'muted' ? 'is-muted' : ''} ${inMergeMode ? 'is-selectable' : ''} ${isSel ? 'is-selected' : ''}" data-tip-id="${escapeHtml(t.id)}">
            ${inMergeMode ? `<label class="kb-tip-select-wrap" title="勾选参与合并"><input type="checkbox" class="kb-tip-select-cb" data-tip-select="${escapeHtml(t.id)}" ${isSel ? 'checked' : ''}></label>` : ''}
            <div class="kb-tip-main">
              <div class="kb-tip-text">${tipHtml}</div>
              ${(t.tag || t.source || t.updatedAt) ? `
                <div class="kb-tip-meta">
                  ${t.tag ? `<button type="button" class="compact-tag-pill" style="cursor:pointer;" data-kb-tag-chip="${escapeHtml(t.tag)}"># ${escapeHtml(t.tag)}</button>` : ''}
                  ${t.source ? `<span class="kb-source-pill">来源：${escapeHtml(t.source)}</span>` : ''}
                  ${t.updatedAt ? `<span>${escapeHtml(String(t.updatedAt).slice(0, 10))}</span>` : ''}
                </div>
              ` : ''}
            </div>
            ${inMergeMode ? '' : `
              <div class="kb-tip-actions">
                <button type="button" class="card-icon-btn ${t.pinned ? 'is-active' : ''}" data-tip-pin="${escapeHtml(t.id)}" title="${t.pinned ? '取消考前置顶' : '考前置顶到锦囊'}">📌</button>
                <button type="button" class="card-icon-btn" data-tip-edit="${escapeHtml(t.id)}" title="编辑此条便签">✏️</button>
                <button type="button" class="card-icon-btn" data-tip-promote="${escapeHtml(t.id)}" title="升级为专题笔记卡">⬆️</button>
                <button type="button" class="card-icon-btn btn-danger-ghost" data-tip-del="${escapeHtml(t.id)}" title="删除此条便签">🗑️</button>
              </div>
            `}
          </div>
        `;
        }).join('')
      : `<div style="font-size:12.5px;color:var(--ink-faint);padding:4px 2px;">${allTips.length ? '当前筛选条件下无匹配便签（点击上方「全部标签」或关闭「仅看置顶」查看全部）。' : `支持 ==高亮表达==、~~避坑错例~~、\`高分词块\`、**加粗**；也可用顶栏「+ 录入 ▾ → 💡 随手记笔记」${typeof kbdHintHtml === 'function' ? kbdHintHtml('Alt+N', { prefix: '或 ', suffix: ' ' }) : '或 Alt+N '}在任意页面随时记录。`}</div>`;

    const tipsBarHtml = inMergeMode
      ? `
        <div class="kb-merge-bar" id="kb-merge-bar">
          <span class="kb-merge-hint">☑️ 多选合并模式：已勾选 <strong id="kb-merge-count">${selectedCount}</strong> 条（点击便签自由勾选，按列表顺序合并）</span>
          <div class="kb-merge-actions">
            <button type="button" class="btn btn-sm" id="btn-kb-merge-select-all">全选当前 (${filteredTips.length})</button>
            <button type="button" class="btn btn-sm" id="btn-kb-merge-clear">清空</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-kb-merge-confirm" ${selectedCount < 2 ? 'disabled' : ''}>🔗 合并已选 (${selectedCount})</button>
            <button type="button" class="btn btn-sm" id="btn-kb-merge-cancel">取消</button>
          </div>
        </div>
      `
      : `
        <div class="kb-tip-inline-add">
          <input type="text" class="kb-inline-input" id="kb-inline-tip-input" enterkeyhint="done" placeholder="${(typeof isTouchInputMode === 'function' && isTouchInputMode()) ? '3 秒记一条本科小技巧或避坑点...' : '3 秒记一条本科小技巧或避坑点，按 Enter 秒存...'}">
          <label class="qn-check-label" title="置顶到考前锦囊">
            <input type="checkbox" id="kb-inline-tip-pin">
            <span>📌 置顶</span>
          </label>
          <button type="button" class="btn btn-primary btn-sm" id="btn-kb-inline-tip-save">存入</button>
        </div>
      `;

    const tipsStreamHtml = `
      <section class="kb-tips-card" id="kb-tips-stream">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:15px;color:var(--ink);">💡 本科随手技巧流</strong>
            <span class="kb-source-pill">${escapeHtml(tipsIdLabel)} · ${filteredTips.length}${filteredTips.length !== allTips.length ? ` / ${allTips.length}` : ''} 条</span>
            ${filteredTips.length >= 2 && !inMergeMode ? `<button type="button" class="btn btn-sm" id="btn-kb-enter-merge" style="padding:2px 9px;font-size:11.5px;" title="自由勾选想要合并的便签，合并为 1 条完整多行便签">☑️ 多选合并</button>` : ''}
          </div>
          <span style="font-size:12px;color:var(--ink-faint);">标 📌 置顶后将自动汇聚至首页、模考与刷题考前锦囊</span>
        </div>
        ${tipsBarHtml}
        <div class="kb-tips-list">${tipsRowsHtml}</div>
      </section>
    `;

    const cardsSectionHtml = filteredCards.length
      ? `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 12px;">
          <strong style="font-size:14.5px;color:var(--ink);">📚 专题笔记 & 知识卡片（${filteredCards.length}）</strong>
        </div>
        <div class="card-stack">${filteredCards.map(kb => buildKbCard(kb, data)).join('')}</div>
      `
      : `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 12px;">
          <strong style="font-size:14.5px;color:var(--ink);">📚 专题笔记 & 知识卡片（0）</strong>
        </div>
        <div class="empty-state" style="padding:26px 18px;">
          <h3>${allCards.length ? '当前筛选条件下无匹配专题卡' : '本科暂无专题笔记或知识卡片'}</h3>
          <p>${allCards.length ? '可重置筛选查看本科全部专题卡，或直接新建一张专题笔记卡。' : '点击下方「+ 📝 新建专题笔记卡」自由记录 Markdown 笔记/法则/表格，或用「📥 智能导入」粘贴 AI 提炼结果。'}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-empty-kb-card">+ 📝 新建专题笔记卡</button>
            <button type="button" class="btn btn-sm" id="btn-empty-paste">📥 智能导入</button>
            <button type="button" class="btn btn-sm" id="btn-empty-prompt-studio">🤖 AI 提示词工坊</button>
          </div>
        </div>
      `;

    return toolbarHtml + tipsStreamHtml + cardsSectionHtml;
  }

  function bindKbView(container, mod) {
    const filter = getKbFilter(mod);

    const addTipBtn = document.getElementById('btn-kb-add-tip');
    if (addTipBtn) addTipBtn.addEventListener('click', () => {
      if (typeof openQuickNoteModal === 'function') openQuickNoteModal({ mode: 'tip', mod });
    });

    const addCardBtn = document.getElementById('btn-kb-add-card');
    if (addCardBtn) addCardBtn.addEventListener('click', () => {
      if (typeof openQuickNoteModal === 'function') openQuickNoteModal({ mode: 'card', mod });
    });

    const emptyCardBtn = document.getElementById('btn-empty-kb-card');
    if (emptyCardBtn) emptyCardBtn.addEventListener('click', () => {
      if (typeof openQuickNoteModal === 'function') openQuickNoteModal({ mode: 'card', mod });
    });

    const exportMdBtn = document.getElementById('btn-kb-export-md');
    if (exportMdBtn) exportMdBtn.addEventListener('click', () => {
      if (typeof exportModuleNotesMarkdown === 'function') exportModuleNotesMarkdown(getMergedData(), mod);
    });

    const pinnedOnlyBtn = document.getElementById('btn-kb-pinned-only');
    if (pinnedOnlyBtn) pinnedOnlyBtn.addEventListener('click', () => {
      filter.pinnedOnly = !filter.pinnedOnly;
      renderAll();
    });

    const resetBtn = document.getElementById('btn-kb-reset-filters');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      filter.tag = 'all';
      filter.pinnedOnly = false;
      const si = document.getElementById('search-input');
      if (si) si.value = '';
      renderAll();
    });

    container.querySelectorAll('[data-kb-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        filter.tag = btn.dataset.kbTag || 'all';
        renderAll();
      });
    });

    container.querySelectorAll('[data-kb-tag-chip]').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.kbTagChip;
        filter.tag = filter.tag === t ? 'all' : t;
        renderAll();
      });
    });

    // Selective multi-checkbox merge mode
    const enterMergeBtn = document.getElementById('btn-kb-enter-merge');
    if (enterMergeBtn) {
      enterMergeBtn.addEventListener('click', () => {
        kbMergeState.active = true;
        kbMergeState.mod = mod;
        kbMergeState.selected.clear();
        renderAll();
      });
    }

    if (kbMergeState.active && kbMergeState.mod === mod) {
      const syncMergeUi = () => {
        const cnt = kbMergeState.selected.size;
        const cntEl = document.getElementById('kb-merge-count');
        const confirmBtn = document.getElementById('btn-kb-merge-confirm');
        if (cntEl) cntEl.textContent = String(cnt);
        if (confirmBtn) {
          confirmBtn.disabled = cnt < 2;
          confirmBtn.textContent = `🔗 合并已选 (${cnt})`;
        }
      };

      const toggleRowSelection = (tipId, rowEl, cbEl, forceVal) => {
        if (!tipId) return;
        const next = typeof forceVal === 'boolean' ? forceVal : !kbMergeState.selected.has(tipId);
        if (next) kbMergeState.selected.add(tipId);
        else kbMergeState.selected.delete(tipId);
        if (rowEl) rowEl.classList.toggle('is-selected', next);
        if (cbEl) cbEl.checked = next;
        syncMergeUi();
      };

      container.querySelectorAll('#kb-tips-stream .kb-tip-row[data-tip-id]').forEach(row => {
        const tid = row.dataset.tipId;
        const cb = row.querySelector('[data-tip-select]');
        if (cb) {
          cb.addEventListener('change', e => {
            e.stopPropagation();
            toggleRowSelection(tid, row, cb, cb.checked);
          });
        }
        row.addEventListener('click', e => {
          if (e.target.closest('button') || e.target.closest('input') || e.target.closest('label')) return;
          toggleRowSelection(tid, row, cb);
        });
      });

      const selAllBtn = document.getElementById('btn-kb-merge-select-all');
      if (selAllBtn) {
        selAllBtn.addEventListener('click', () => {
          container.querySelectorAll('#kb-tips-stream .kb-tip-row[data-tip-id]').forEach(row => {
            const tid = row.dataset.tipId;
            const cb = row.querySelector('[data-tip-select]');
            toggleRowSelection(tid, row, cb, true);
          });
        });
      }

      const clearSelBtn = document.getElementById('btn-kb-merge-clear');
      if (clearSelBtn) {
        clearSelBtn.addEventListener('click', () => {
          container.querySelectorAll('#kb-tips-stream .kb-tip-row[data-tip-id]').forEach(row => {
            const tid = row.dataset.tipId;
            const cb = row.querySelector('[data-tip-select]');
            toggleRowSelection(tid, row, cb, false);
          });
        });
      }

      const cancelMergeBtn = document.getElementById('btn-kb-merge-cancel');
      if (cancelMergeBtn) {
        cancelMergeBtn.addEventListener('click', () => {
          resetKbMergeState();
          renderAll();
        });
      }

      const confirmMergeBtn = document.getElementById('btn-kb-merge-confirm');
      if (confirmMergeBtn) {
        confirmMergeBtn.addEventListener('click', () => {
          const orderedSelected = Array.from(container.querySelectorAll('#kb-tips-stream .kb-tip-row[data-tip-id]'))
            .map(el => el.dataset.tipId)
            .filter(id => id && kbMergeState.selected.has(id));
          if (orderedSelected.length < 2) {
            showToast('请至少勾选 2 条便签再合并');
            return;
          }
          confirmActionSafe(
            `确认将勾选的 ${orderedSelected.length} 条便签按当前顺序合并为 1 条完整多行便签吗？（原标签与置顶状态保留）`,
            { title: '合并已选便签', confirmText: '确认合并' },
            () => {
              if (typeof mergeQuickTips === 'function') {
                const res = mergeQuickTips(mod, orderedSelected);
                if (res) {
                  resetKbMergeState();
                  renderAll();
                  showToast(`已将选中的 ${res.count} 条便签合并为 1 条完整便签！`);
                }
              }
            }
          );
        });
      }
    }

    // Inline 3-second Quick Tip capture bar
    const inlineInput = document.getElementById('kb-inline-tip-input');
    const inlinePin = document.getElementById('kb-inline-tip-pin');
    const inlineSave = document.getElementById('btn-kb-inline-tip-save');
    const submitInlineTip = () => {
      if (!inlineInput) return;
      const raw = inlineInput.value.trim();
      if (!raw) { showToast('请输入一条小技巧或避坑点'); inlineInput.focus(); return; }
      const text = typeof sanitizeTerms === 'function' ? sanitizeTerms(raw) : raw;
      const pinned = Boolean(inlinePin && inlinePin.checked);
      const tag = filter.tag !== 'all' ? filter.tag : '';
      if (typeof upsertQuickTip === 'function') {
        upsertQuickTip(mod, { text, pinned, tag, tone: 'good' });
      }
      renderAll();
      showToast(pinned ? '已存入并置顶到本科考前锦囊！' : '已秒存到本科随手技巧流！');
      setTimeout(() => {
        const nextInp = document.getElementById('kb-inline-tip-input');
        if (nextInp) {
          if (typeof focusIfKbdMode === 'function') focusIfKbdMode(nextInp);
          else nextInp.focus();
        }
      }, 20);
    };
    if (inlineSave) inlineSave.addEventListener('click', submitInlineTip);
    if (inlineInput) {
      inlineInput.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          submitInlineTip();
        }
      });
    }

    // Tip row actions: pin / edit / promote / delete
    container.querySelectorAll('[data-tip-pin]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = typeof toggleTipPin === 'function' ? toggleTipPin(mod, btn.dataset.tipPin) : null;
        renderAll();
        if (res) showToast(res.pinned ? '已置顶至考前锦囊' : '已取消置顶');
      });
    });
    container.querySelectorAll('[data-tip-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({ mode: 'tip', mod, editTipId: btn.dataset.tipEdit });
        }
      });
    });
    container.querySelectorAll('[data-tip-promote]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof promoteTipToNoteCard === 'function') {
          promoteTipToNoteCard(mod, btn.dataset.tipPromote);
        }
      });
    });
    container.querySelectorAll('[data-tip-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof deleteQuickTip === 'function') {
          deleteQuickTip(mod, btn.dataset.tipDel);
          renderAll();
          showToast('已删除该条便签');
        }
      });
    });

    // KB card actions: pin / edit / delete / bookmark / master
    container.querySelectorAll('[data-kb-pin]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = typeof toggleKbCardPin === 'function' ? toggleKbCardPin(btn.dataset.kbPin) : null;
        renderAll();
        if (res) showToast(res.pinned ? `已置顶 ${res.id} 至考前锦囊` : `已取消置顶 ${res.id}`);
      });
    });
    container.querySelectorAll('[data-kb-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({ mode: 'card', mod, editCardId: btn.dataset.kbEdit });
        }
      });
    });
    container.querySelectorAll('[data-kb-delete]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.kbDelete;
        confirmActionSafe(
          `确认删除知识卡片 ${id} 吗？（联机模式将自动同步落盘；纯离线模式请点「💾 保存离线本」永久固化）`,
          { title: '删除知识卡片', confirmText: '确认删除', danger: true },
          () => {
            if (typeof deleteKbCard === 'function') deleteKbCard(id);
            renderAll();
            showToast(`已删除知识卡片 ${id}`);
          }
        );
      });
    });
    container.querySelectorAll('[data-kb-bookmark]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.kbBookmark;
        const cur = (getMergedData().kbMemory && getMergedData().kbMemory[id]) || {};
        updateKbMemory(id, { bookmarked: !cur.bookmarked });
        renderAll();
      });
    });
    container.querySelectorAll('[data-kb-master]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.kbMaster;
        const cur = (getMergedData().kbMemory && getMergedData().kbMemory[id]) || {};
        const nextMastered = !cur.mastered;
        const today = typeof getTodayIso === 'function' ? getTodayIso() : '';
        const patch = { mastered: nextMastered, _incReview: true };
        if (nextMastered && today) patch.lastMasteredDate = today;
        updateKbMemory(id, patch);
        if (nextMastered && today && cur.lastMasteredDate !== today && typeof recordTodayActivity === 'function') {
          recordTodayActivity(true, mod, 0.5, { noteDone: true });
        }
        renderAll();
        if (typeof showToast === 'function') {
          showToast(nextMastered ? '✓ 已标记熟记并计入今日学习活跃记录' : '已取消熟记标记');
        }
      });
    });

    const epBtn = document.getElementById('btn-empty-paste');
    if (epBtn) epBtn.addEventListener('click', () => { if (typeof openPasteModal === 'function') openPasteModal(); });
    const epsBtn = document.getElementById('btn-empty-prompt-studio');
    if (epsBtn) epsBtn.addEventListener('click', () => { if (typeof openPromptStudioModal === 'function') openPromptStudioModal(mod); });
  }

  function bindReadingAnatomyBoxes(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('[data-ra-box]').forEach(box => {
      if (box.dataset.raBound === '1') return;
      box.dataset.raBound = '1';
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

  function hydrateReadingSubQuestionPanel(panelEl) {
    if (!panelEl || panelEl.dataset.lazyRendered === '1' || !panelEl.dataset.lazySqNote) return false;
    const noteId = panelEl.dataset.lazySqNote;
    const sqIdx = Number(panelEl.dataset.lazySqIdx);
    let n = _lazyReadingAnatomyNotes.get(noteId) || null;
    if (!n && typeof getMergedData === 'function') {
      const d = getMergedData();
      n = (d && Array.isArray(d.notes)) ? d.notes.find(x => x && String(x.id) === noteId) : null;
      if (n) _lazyReadingAnatomyNotes.set(noteId, n);
    }
    const ra = n && n.readingAnatomy;
    const sq = (ra && Array.isArray(ra.subQuestions) && !isNaN(sqIdx)) ? ra.subQuestions[sqIdx] : null;
    if (!sq) return false;
    const stmtLabel = getReadingAnatomyStmtLabel(n, ra);
    panelEl.innerHTML = buildReadingSubQuestionPanelInnerHtml(n, sq, stmtLabel);
    panelEl.dataset.lazyRendered = '1';
    bindReadingAnatomyBoxes(panelEl);
    return true;
  }

  function hydrateAllLazyReadingSubPanels(rootEl) {
    const scope = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!scope) return;
    scope.querySelectorAll('.ra-qpanel[data-lazy-sq-note]:not([data-lazy-rendered="1"])').forEach(p => {
      hydrateReadingSubQuestionPanel(p);
    });
  }

  if (typeof window !== 'undefined' && !window.__ieltsLazyRaPrintBound) {
    window.__ieltsLazyRaPrintBound = true;
    window.addEventListener('beforeprint', () => hydrateAllLazyReadingSubPanels(document));
  }

  function bindReadingAnatomyInteractions(container) {
    container.querySelectorAll('[data-drill-card]').forEach(wrap => {
      const pBox = wrap.querySelector('[data-passage-box]');
      const qTabs = wrap.querySelectorAll('[data-qtab]');
      const allBtn = wrap.querySelector('[data-qtab-all]');
      const qPanels = wrap.querySelectorAll('[data-qpanel]');

      qTabs.forEach(tab => {
        tab.addEventListener('click', () => {
          const qid = tab.dataset.qtab;
          const targetSet = new Set((tab.dataset.targets || '').split(',').filter(Boolean));
          let terms = [];
          try { terms = JSON.parse(tab.dataset.terms || '[]'); } catch (e) {}

          qTabs.forEach(t => t.classList.toggle('active', t === tab));
          qPanels.forEach(p => {
            const isActivePanel = p.dataset.qpanel === qid;
            if (isActivePanel) hydrateReadingSubQuestionPanel(p);
            p.classList.toggle('is-hidden', !isActivePanel);
          });

          if (pBox) {
            pBox.classList.add('has-focus');
            pBox.querySelectorAll('.ra-psent').forEach(sp => {
              const isT = targetSet.has(sp.dataset.psentId);
              sp.classList.toggle('is-target', isT);
              sp.classList.toggle('is-dim', !isT);
              const txtEl = sp.querySelector('.ra-psent-text');
              if (txtEl) txtEl.innerHTML = isT ? highlightReadingTermsSafe(sp.dataset.rawText || '', terms) : escapeHtml(sp.dataset.rawText || '');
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

    bindReadingAnatomyBoxes(container);
  }

  function renderTagFilter(data) {
    const sel = document.getElementById('tag-filter');
    if (!sel || currentModule === 'focus') return;
    const prev = sel.value;
    const tags = new Set();
    data.notes.filter(n => n.module === currentModule).forEach(n => {
      (n.tags || []).forEach(t => tags.add(t));
    });
    sel.innerHTML = '<option value="all">标签：全部</option>' +
      Array.from(tags).map(t => `<option value="${escapeHtml(t)}"># ${escapeHtml(t)}</option>`).join('');
    if (tags.has(prev)) sel.value = prev;
  }

  const masteredLoggedToday = new Set();

  function bindCommonMasteryButtons(container, data) {
    container.querySelectorAll('[data-master-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const id = btn.dataset.masterId;
        const set = new Set(data.masteredSet);
        const nowMastered = !set.has(id);
        const today = typeof getTodayIso === 'function' ? getTodayIso() : '';
        const prevMem = (data.noteMemory && data.noteMemory[id]) || null;
        const noteObj = (data.notes || []).find(n => n && n.id === id) || null;
        const logKey = `${today}|${id}`;
        if (nowMastered) {
          set.add(id);
          showToast('已标记为「已掌握」（已记入今日精析进度）');
        } else {
          set.delete(id);
          showToast('已移回「待复习」');
        }
        const alreadyLoggedNoteToday = Boolean(
          masteredLoggedToday.has(logKey) ||
          (prevMem && prevMem.masteredLoggedDate === today) ||
          (prevMem && prevMem.lastReviewed === today && Number(prevMem.level) >= 5)
        );
        const shouldCreditNote = Boolean(
          nowMastered &&
          noteObj &&
          MODULE_ORDER.includes(noteObj.module) &&
          !alreadyLoggedNoteToday &&
          typeof recordTodayActivity === 'function'
        );
        const memPatch = { level: nowMastered ? 5 : 1 };
        if (shouldCreditNote || (prevMem && prevMem.masteredLoggedDate === today)) {
          memPatch.masteredLoggedDate = today;
        }
        updateNoteMemory(id, memPatch, nowMastered);
        if (shouldCreditNote) {
          masteredLoggedToday.add(logKey);
          recordTodayActivity(true, noteObj.module, 2, { noteDone: true });
        }
        renderAll();
      });
    });
  }

  // =========================================================================
  // Global Offline Accent Quick-Cycle & UI Sync ([data-cycle-accent] <-> #accent-popover-label)
  // =========================================================================
  function syncAccentCycleButtons(accentOpt) {
    const acc = accentOpt || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB');
    const meta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[acc]) || { short: '🇬🇧 英', label: '英式英语 (UK)' };
    const popLabel = document.getElementById('accent-popover-label');
    if (popLabel) popLabel.textContent = meta.short;
    document.querySelectorAll('[data-set-accent]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setAccent === acc);
    });
    document.querySelectorAll('[data-cycle-accent]').forEach(btn => {
      btn.textContent = meta.short;
      btn.title = `切换发音口音（当前：${meta.label}，点击循环英/美/澳）`;
    });
  }

  function cycleTtsAccent(opts) {
    const order = (typeof VALID_ACCENTS !== 'undefined' && Array.isArray(VALID_ACCENTS) && VALID_ACCENTS.length)
      ? VALID_ACCENTS
      : ['en-GB', 'en-US', 'en-AU'];
    const cur = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
    const idx = order.indexOf(cur);
    const next = order[(idx >= 0 ? idx + 1 : 0) % order.length];
    if (typeof setTtsAccent === 'function') setTtsAccent(next, true);
    syncAccentCycleButtons(next);
    const meta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[next]) || { label: next };
    const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag(next) : '';
    if (!(opts && opts.silent) && typeof showToast === 'function') {
      showToast(`已切换发音口音为 ${meta.label}${modeTag}`);
    }
    return next;
  }

  if (typeof document !== 'undefined' && !window.__folioAccentCycleBound) {
    window.__folioAccentCycleBound = true;
    document.addEventListener('click', e => {
      const cycleBtn = e.target && e.target.closest ? e.target.closest('[data-cycle-accent]') : null;
      if (cycleBtn) {
        e.preventDefault();
        e.stopPropagation();
        cycleTtsAccent();
        return;
      }
      const setBtn = e.target && e.target.closest ? e.target.closest('[data-set-accent]') : null;
      if (setBtn) {
        setTimeout(() => syncAccentCycleButtons(setBtn.dataset.setAccent), 0);
      }
    });
    const accentLabelNode = document.getElementById('accent-popover-label');
    if (accentLabelNode && typeof MutationObserver !== 'undefined') {
      const accentObs = new MutationObserver(() => {
        const acc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
        const meta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[acc]) || { short: accentLabelNode.textContent || '🇬🇧 英', label: '英式英语 (UK)' };
        document.querySelectorAll('[data-cycle-accent]').forEach(btn => {
          if (btn.textContent !== meta.short) btn.textContent = meta.short;
          btn.title = `切换发音口音（当前：${meta.label}，点击循环英/美/澳）`;
        });
      });
      accentObs.observe(accentLabelNode, { childList: true, characterData: true, subtree: true });
    }
  }

  // =========================================================================
  // Compact Module Checkpoint Strip (🧭 本科节奏点条)
  // =========================================================================
  let lastRenderedModule = null;
  let lastRenderedView = null;

  function buildModuleCheckpointStripInner(data, mod, precomputedCp) {
    if (typeof getModuleCheckpoint !== 'function' || !MODULE_ORDER.includes(mod)) return '';
    const cp = precomputedCp !== undefined ? precomputedCp : getModuleCheckpoint(data, mod);
    if (!cp || !cp.activeTier) return '';

    const stageMain = cp.stageLabel || (cp.stageIdx > 0 ? `阶段 ${cp.stageIdx} · 攻克 ${cp.activeTier}` : `攻克 ${cp.activeTier}`);
    const deadlineText = cp.stageEndShort ? ` · 截至 ${cp.stageEndShort}` : '';
    const effDailyMinutes = (typeof cp.dailyMinutes === 'number' && isFinite(cp.dailyMinutes))
      ? Math.max(0, Math.round(cp.dailyMinutes))
      : 20;
    const intensityText = effDailyMinutes === 0
      ? '休整日 · 0m'
      : `${cp.tierBadge || '⚖️ 均衡'} · ${effDailyMinutes}m/天`;

    const toneCls = (cp.todayCompleted || cp.paceStatus === 'done')
      ? 'is-done'
      : (cp.isAheadCovered
        ? 'is-ahead-covered'
        : ((cp.paceStatus === 'behind' || cp.paceStatus === 'sprint_t1_choice')
          ? 'is-behind'
          : (cp.paceStatus === 'ahead' ? 'is-ahead' : '')));

    let statusText = String(cp.paceLabel || '').trim();
    if (cp.todayCompleted && !cp.isAheadCovered && !statusText.includes('已达标') && !statusText.includes('已通关')) {
      statusText = statusText ? `✓ 今日节奏已达标 · ${statusText}` : '✓ 今日节奏已达标';
    } else if (!statusText) {
      statusText = cp.activePartLabel ? `当前 ${cp.activePartLabel}` : `已触达 ${cp.touchedPct || 0}%`;
    }

    const tierOpts = ['T1', 'T2', 'T3'];
    if (mod === 'reading' || (Array.isArray(cp.availableTiers) && cp.availableTiers.includes('T4'))) {
      tierOpts.push('T4');
    }
    const selVal = cp.isManualOverride && cp.overrideValue ? cp.overrideValue : 'auto';
    const partLabel = cp.activePartLabel || (cp.activePart && cp.activePart.part) || '';
    const ctaTargetText = partLabel ? `${cp.activeTier} ${partLabel}` : cp.activeTier;
    const expandBtnHtml = (cp.scopeConqueredEarly && cp.nextExpandScope)
      ? `<button type="button" class="btn btn-sm" id="btn-mod-cp-expand" data-next-scope="${escapeHtml(cp.nextExpandScope)}" title="仅将本模块词库拓展至 ${escapeHtml(cp.nextExpandScope)}，其余科目保持原计划">➕ 拓展 ${escapeHtml(cp.nextExpandScope)}</button>`
      : '';

    return `
      <div class="mod-checkpoint-strip is-slim ${toneCls}" data-cp-mod="${escapeHtml(mod)}">
        <div class="mcs-left">
          <div class="mcs-stage-wrap" id="mcs-stage-wrap">
            <button type="button" class="mcs-stage-pill mcs-stage-btn t-${escapeHtml(cp.activeTier)}" id="btn-mod-cp-stage-toggle" aria-haspopup="true" aria-expanded="false" title="点击切换本模块攻克阶段（跟随计划自动或手动指定词库分级）">
              <span>🧭 ${escapeHtml(stageMain)}${escapeHtml(deadlineText)}</span>
              <span class="mcs-stage-caret" aria-hidden="true">▾</span>
            </button>
            <div class="mcs-stage-popover" id="mcs-stage-popover" role="menu" aria-label="切换本模块攻克阶段">
              <button type="button" class="mcs-stage-opt ${selVal === 'auto' ? 'active' : ''}" data-mcs-set-stage="auto" role="menuitem">跟随计划（自动）</button>
              ${tierOpts.map(t => `<button type="button" class="mcs-stage-opt ${selVal === t ? 'active' : ''}" data-mcs-set-stage="${t}" role="menuitem">${t}${TIER_META[t] ? ' · ' + escapeHtml(TIER_META[t].short.replace(/^T\d\s*/, '')) : ''}</button>`).join('')}
            </div>
          </div>
          <span class="intensity-pill is-${escapeHtml(cp.tierId || 'balanced')}" title="L1 复习 ${cp.layer1Minutes || 0}m + L2 新词 ${cp.layer2Minutes || 0}m + L3 实战 ${cp.layer3Minutes || 0}m">${escapeHtml(intensityText)}</span>
          <span class="mcs-status ${toneCls}">${escapeHtml(statusText)}</span>
        </div>
        <div class="mcs-right">
          ${expandBtnHtml}
          <button type="button" class="btn btn-accent-soft btn-sm" id="btn-mod-cp-cta" title="锁定本模块今日计划节奏点并立即开启训练">▶ ${escapeHtml(ctaTargetText)}</button>
          <button type="button" class="btn btn-sm" id="btn-mod-cp-packs" title="在分级词库中直接定位到本组词表">📦 词表</button>
        </div>
      </div>
    `;
  }

  function renderModuleCheckpointStrip(data, mod) {
    const inner = buildModuleCheckpointStripInner(data, mod);
    if (!inner) return '';
    return `<div id="mod-checkpoint-strip-slot">${inner}</div>`;
  }

  if (typeof document !== 'undefined' && !window.__mcsStagePopoverDocBound) {
    window.__mcsStagePopoverDocBound = true;
    document.addEventListener('click', e => {
      const pop = document.getElementById('mcs-stage-popover');
      const wrap = document.getElementById('mcs-stage-wrap');
      const btn = document.getElementById('btn-mod-cp-stage-toggle');
      if (!pop || !pop.classList.contains('open')) return;
      if (wrap && wrap.contains(e.target)) return;
      pop.classList.remove('open');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  function bindModuleCheckpointStrip(mod) {
    const stageToggleBtn = document.getElementById('btn-mod-cp-stage-toggle');
    const stagePopover = document.getElementById('mcs-stage-popover');
    if (stageToggleBtn && stagePopover) {
      stageToggleBtn.addEventListener('click', e => {
        e.stopPropagation();
        const isOpen = stagePopover.classList.toggle('open');
        stageToggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
      stagePopover.querySelectorAll('[data-mcs-set-stage]').forEach(optBtn => {
        optBtn.addEventListener('click', () => {
          stagePopover.classList.remove('open');
          stageToggleBtn.setAttribute('aria-expanded', 'false');
          if (typeof setModuleStageOverride === 'function') {
            setModuleStageOverride(mod, optBtn.dataset.mcsSetStage);
          }
        });
      });
    }
    const ctaBtn = document.getElementById('btn-mod-cp-cta');
    if (ctaBtn) {
      ctaBtn.addEventListener('click', () => {
        const data = getMergedData();
        const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
        const hasTrainerPack = Boolean(cp && cp.activePart) || mod === 'listening' || mod === 'speaking' || mod === 'writing';
        const targetView = hasTrainerPack ? 'train' : 'packs';
        if (typeof jumpToModuleCheckpoint === 'function') {
          jumpToModuleCheckpoint(mod, targetView, {
            openLobby: targetView === 'train',
            returnTo: { mod, view: currentView !== 'train' ? (currentView || 'packs') : 'packs' }
          });
        } else if (typeof syncModuleToCheckpoint === 'function') {
          const resolved = syncModuleToCheckpoint(mod, targetView);
          navigateTo(mod, resolved || targetView);
        } else {
          navigateTo(mod, targetView);
        }
      });
    }
    const expandBtn = document.getElementById('btn-mod-cp-expand');
    if (expandBtn) {
      expandBtn.addEventListener('click', () => {
        const nextScope = expandBtn.dataset.nextScope;
        if (nextScope && typeof setModuleScopeOverride === 'function') {
          setModuleScopeOverride(mod, nextScope);
        }
      });
    }
    const packsBtn = document.getElementById('btn-mod-cp-packs');
    if (packsBtn) {
      packsBtn.addEventListener('click', () => {
        if (typeof jumpToModuleCheckpoint === 'function') {
          jumpToModuleCheckpoint(mod, 'packs');
        } else if (typeof syncModuleToCheckpoint === 'function') {
          syncModuleToCheckpoint(mod, 'packs');
          navigateTo(mod, 'packs');
        } else {
          navigateTo(mod, 'packs');
        }
      });
    }
  }

  function refreshModuleCheckpointStrip(mod, existingData, precomputedCp) {
    const slot = document.getElementById('mod-checkpoint-strip-slot');
    if (!slot || !MODULE_ORDER.includes(mod)) return;
    const data = existingData || getMergedData();
    slot.innerHTML = buildModuleCheckpointStripInner(data, mod, precomputedCp);
    bindModuleCheckpointStrip(mod);
  }

  // =========================================================================
  // Master Render Function (Lean 4-Tab Architecture: notes | kb | packs | train)
  // =========================================================================
  function renderAll() {
    // Gracefully map legacy 'all' or 'history' views to 'notes'
    if (currentView !== 'notes' && currentView !== 'kb' && currentView !== 'packs' && currentView !== 'train') {
      currentView = 'notes';
    }

    const data = getMergedData();
    const isTrainerFocusView = Boolean(!examState.active && currentView === 'train' && MODULE_ORDER.includes(currentModule));
    const sidebarNavEl = document.getElementById('sidebar-nav');
    const sidebarNeedsInit = Boolean(
      sidebarNavEl &&
      ((sidebarNavEl.children && sidebarNavEl.children.length === 0) || (!sidebarNavEl.children && !sidebarNavEl.innerHTML))
    );
    if ((!examState.active && !isTrainerFocusView) || sidebarNeedsInit) {
      renderSidebar(data);
    } else if (sidebarNavEl && typeof sidebarNavEl.querySelectorAll === 'function') {
      sidebarNavEl.querySelectorAll('.nav-btn[data-mod]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mod === currentModule);
      });
    }
    syncSubTabButtons();
    syncPersistentAudioDock();
    syncAccentCycleButtons();

    const modHeader = document.getElementById('module-header');
    const subTabsBar = document.getElementById('sub-tabs-bar');
    const subTabActions = document.getElementById('sub-tab-actions');
    const notesToolbar = document.getElementById('notes-toolbar');
    const container = document.getElementById('content-area');

    document.body.classList.toggle('is-trainer-focus', isTrainerFocusView);
    if (!isTrainerFocusView) {
      if (typeof clearTrainerRemoteBanner === 'function') clearTrainerRemoteBanner();
      if (typeof window !== 'undefined' && window.spEchoEngine) {
        try {
          if (typeof window.spEchoEngine.abortRecord === 'function') window.spEchoEngine.abortRecord();
          else if (typeof window.spEchoEngine.isRecording === 'function' && window.spEchoEngine.isRecording()) {
            window.spEchoEngine.stopRecord();
          }
          if (typeof window.spEchoEngine.cancelEcho === 'function') window.spEchoEngine.cancelEcho();
        } catch (e) {}
      }
      if (typeof refreshLanSyncPillUi === 'function') {
        try { refreshLanSyncPillUi(); } catch (e) {}
      }
    }

    if (typeof renderExamShell === 'function') renderExamShell(data);
    if (modHeader) modHeader.style.display = isTrainerFocusView ? 'none' : 'flex';
    if (container) container.style.display = 'block';

    const updEl = document.getElementById('last-updated-label');
    if (updEl) updEl.textContent = '更新于 ' + (data.meta.lastUpdated || getTodayIso());

    if (currentModule === 'focus') {
      lastRenderedModule = 'focus';
      lastRenderedView = currentView;
      const fPlan = getStudyPlan(data);
      const fTarget = calcIeltsOverall(fPlan.targets) || fPlan.targetOverall || 8.0;
      document.getElementById('module-title').textContent = `今日学习 · Band ${fTarget.toFixed(1)} 节奏面板`;
      document.getElementById('module-desc').textContent = '按目标考期与单科分差自动平衡四科节奏、SRS 温习与仿真模考，学习轨迹清晰可见。';
      if (subTabsBar) subTabsBar.style.display = 'none';
      if (notesToolbar) notesToolbar.style.display = 'none';
      container.innerHTML = renderFocusDashboard(data);
      bindFocusDashboard(container);
      return;
    }

    const prevRenderedMod = lastRenderedModule;
    const moduleChanged = lastRenderedModule !== currentModule;
    lastRenderedModule = currentModule;
    lastRenderedView = currentView;

    if (moduleChanged && prevRenderedMod !== null) {
      const siReset = document.getElementById('search-input');
      if (siReset && document.activeElement !== siReset && siReset.value) {
        siReset.value = '';
      }
      const stReset = document.getElementById('status-filter');
      if (stReset && stReset.value !== 'all') {
        stReset.value = 'all';
      }
      if (kbFilterState && kbFilterState[currentModule]) {
        kbFilterState[currentModule].tag = 'all';
        kbFilterState[currentModule].pinnedOnly = false;
      }
    }
    const hasPendingCustomJump = Boolean(
      typeof window !== 'undefined' &&
      window._pendingCustomPackJump &&
      window._pendingCustomPackJump.mod === currentModule
    );
    if (moduleChanged && MODULE_ORDER.includes(currentModule)) {
      if (!hasPendingCustomJump && typeof alignPackUiToCheckpoint === 'function') {
        alignPackUiToCheckpoint(data, currentModule, { moduleChanged: true });
      }
      if (trainerState && trainerState[currentModule] && !trainerState[currentModule].manualSourceLock) {
        trainerState[currentModule]._cpNeedsRefresh = true;
      }
    }

    const mod = data.modules[currentModule];
    document.getElementById('module-title').textContent = mod.name;
    document.getElementById('module-desc').textContent = mod.desc;
    if (subTabsBar) subTabsBar.style.display = 'flex';

    const isNotesOnly = currentView === 'notes';
    const isKbOnly = currentView === 'kb';
    if (subTabActions) subTabActions.style.display = 'flex';
    ['compact-toggle', 'reviews-toggle', 'quiz-toggle'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = isNotesOnly ? 'inline-flex' : 'none';
    });
    const tbToggles = document.getElementById('notes-toolbar-toggles');
    if (tbToggles) tbToggles.style.display = isNotesOnly ? 'inline-flex' : 'none';
    if (notesToolbar) notesToolbar.style.display = (isNotesOnly || isKbOnly) ? 'flex' : 'none';
    const statusSel = document.getElementById('status-filter');
    const tagSel = document.getElementById('tag-filter');
    if (statusSel) statusSel.style.display = isNotesOnly ? '' : 'none';
    if (tagSel) tagSel.style.display = isNotesOnly ? '' : 'none';

    if (currentView === 'train') {
      const pinnedStripHtml = buildPinnedTipsStripHtml(data, currentModule);
      if (currentModule === 'listening') {
        container.innerHTML = pinnedStripHtml + renderListeningTrainer(data);
        bindPinnedTipsStrip(container, currentModule);
        bindListeningTrainer(container, data);
      } else if (currentModule === 'reading') {
        container.innerHTML = pinnedStripHtml + renderReadingTrainer(data);
        bindPinnedTipsStrip(container, currentModule);
        bindReadingTrainer(container, data);
        bindReadingAnatomyInteractions(container);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'writing') {
        container.innerHTML = pinnedStripHtml + renderWritingTrainer(data);
        bindPinnedTipsStrip(container, currentModule);
        bindWritingTrainer(container, data);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'speaking') {
        container.innerHTML = pinnedStripHtml + renderSpeakingTrainer(data);
        bindPinnedTipsStrip(container, currentModule);
        bindSpeakingTrainer(container, data);
      }
      return;
    }

    const cpStripHtml = renderModuleCheckpointStrip(data, currentModule);

    if (currentView === 'packs') {
      container.innerHTML = cpStripHtml + renderPacksView(data, currentModule);
      bindModuleCheckpointStrip(currentModule);
      bindPacksView(container, currentModule);
      return;
    }

    if (isNotesOnly) renderTagFilter(data);

    const searchEl = document.getElementById('search-input');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const statusFilter = statusSel ? statusSel.value : 'all';
    const tagFilter = tagSel ? tagSel.value : 'all';

    if (isKbOnly) {
      container.innerHTML = cpStripHtml + renderKbView(data, currentModule, q);
      bindModuleCheckpointStrip(currentModule);
      bindKbView(container, currentModule);
      return;
    }

    // Standard Notes View (currentView === 'notes')
    const modNotesAll = data.notes.filter(n => n.module === currentModule);
    const attemptedCount = modNotesAll.filter(n => noteHasAttemptRecord(n, data)).length;

    const filteredNotes = modNotesAll.filter(n => {
      const isMastered = data.masteredSet.has(n.id);
      if (statusFilter === 'mastered' && !isMastered) return false;
      if (statusFilter === 'todo' && isMastered) return false;
      if (statusFilter === 'attempted' && !noteHasAttemptRecord(n, data)) return false;
      if (tagFilter !== 'all' && !(n.tags || []).includes(tagFilter)) return false;
      if (q && !getNoteSearchText(n).includes(q)) return false;
      return true;
    });

    const filterSig = `${currentModule}|${statusFilter}|${tagFilter}|${q}`;
    if (notesPaginationState.module !== currentModule || notesPaginationState.filterSig !== filterSig) {
      notesPaginationState.module = currentModule;
      notesPaginationState.filterSig = filterSig;
      notesPaginationState.visibleCount = NOTES_PAGE_SIZE;
    }

    const pendingTargetId = notesPaginationState.pendingTargetNoteId
      || (typeof window !== 'undefined' && window._pendingTargetNoteId ? String(window._pendingTargetNoteId).trim() : '');
    if (pendingTargetId) {
      const targetIdx = filteredNotes.findIndex(n => n && n.id === pendingTargetId);
      if (targetIdx >= 0 && targetIdx + 1 > notesPaginationState.visibleCount) {
        notesPaginationState.visibleCount = Math.ceil((targetIdx + 1) / NOTES_PAGE_SIZE) * NOTES_PAGE_SIZE;
      }
      notesPaginationState.pendingTargetNoteId = '';
      if (typeof window !== 'undefined') window._pendingTargetNoteId = '';
    }

    const initialLimit = Math.max(NOTES_PAGE_SIZE, Number(notesPaginationState.visibleCount) || NOTES_PAGE_SIZE);
    const visibleNotes = filteredNotes.length > initialLimit ? filteredNotes.slice(0, initialLimit) : filteredNotes;
    const remainingNotes = Math.max(0, filteredNotes.length - visibleNotes.length);
    const notesCountText = remainingNotes > 0
      ? `已展示 ${visibleNotes.length} / ${filteredNotes.length} 篇（本模块共 ${modNotesAll.length} 篇）`
      : `显示 ${filteredNotes.length} / ${modNotesAll.length} 篇`;

    const quickFilterBar = modNotesAll.length ? `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="mode-pill ${statusFilter === 'attempted' ? 'active' : ''}" id="btn-filter-attempted" title="筛选有考场作答、高亮或第三方批改记录的笔记">
            📝 仅看有作答记录（${attemptedCount}）
          </button>
          ${statusFilter !== 'all' || tagFilter !== 'all' || q ? `<button type="button" class="btn btn-sm" id="btn-reset-note-filters">重置筛选</button>` : ''}
        </div>
        <span id="notes-count-label" style="font-size:12px;color:var(--ink-faint);">${escapeHtml(notesCountText)}</span>
      </div>
    ` : '';

    let html = quickFilterBar;
    if (visibleNotes.length) {
      html += `<div class="card-stack" id="notes-card-stack">${visibleNotes.map(n => buildNoteCard(n, data.masteredSet.has(n.id), data)).join('')}</div>`;
      if (remainingNotes > 0) {
        html += `
          <div class="notes-load-more-wrap" id="notes-load-more-wrap" style="display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:10px;margin-top:16px;padding:12px 0;">
            <button type="button" class="btn btn-accent-soft" id="btn-notes-load-more" data-load-more-notes="1">展开更多笔记（剩余 ${remainingNotes} 篇）</button>
            ${remainingNotes > NOTES_PAGE_SIZE ? `<button type="button" class="btn btn-sm" id="btn-notes-load-all" data-load-all-notes="1">全部展开（${filteredNotes.length} 篇）</button>` : ''}
          </div>
        `;
      }
    } else {
      html += `
        <div class="empty-state">
          <h3>${modNotesAll.length ? '当前筛选条件下无匹配笔记' : '该模块暂无练习笔记'}</h3>
          <p>${modNotesAll.length
            ? '可点击上方「重置筛选」查看全部笔记，或清空搜索关键词。'
            : '可直接点击下方「🎓 开启 CD-IELTS 仿真模考」（内置官方起步模考题），或打开「🤖 AI 提示词工坊」一键复制提示词让 AI 生成标准内容入库。'}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-empty-exam">🎓 开启 CD-IELTS 仿真模考</button>
            <button type="button" class="btn btn-sm" id="btn-empty-prompt-studio">🤖 AI 提示词工坊</button>
            <button type="button" class="btn btn-sm" id="btn-empty-paste">+ 粘贴 / 导入内容</button>
            <button type="button" class="btn btn-sm" id="btn-empty-train">🎯 开启专项训练</button>
          </div>
        </div>
      `;
    }

    const pinnedStripHtml = buildPinnedTipsStripHtml(data, currentModule);
    container.innerHTML = cpStripHtml + pinnedStripHtml + html;
    bindModuleCheckpointStrip(currentModule);
    bindPinnedTipsStrip(container, currentModule);

    const filterAttBtn = document.getElementById('btn-filter-attempted');
    if (filterAttBtn && statusSel) {
      filterAttBtn.addEventListener('click', () => {
        statusSel.value = statusSel.value === 'attempted' ? 'all' : 'attempted';
        renderAll();
      });
    }
    const resetFBtn = document.getElementById('btn-reset-note-filters');
    if (resetFBtn) {
      resetFBtn.addEventListener('click', () => {
        if (searchEl) searchEl.value = '';
        if (statusSel) statusSel.value = 'all';
        if (tagSel) tagSel.value = 'all';
        renderAll();
      });
    }

    const exBtn = document.getElementById('btn-empty-exam');
    if (exBtn) exBtn.addEventListener('click', () => openExamSession(currentModule, 'bundle'));
    const epBtn = document.getElementById('btn-empty-paste');
    if (epBtn) epBtn.addEventListener('click', () => { if (typeof openPasteModal === 'function') openPasteModal(); });
    const epsBtn = document.getElementById('btn-empty-prompt-studio');
    if (epsBtn) epsBtn.addEventListener('click', () => { if (typeof openPromptStudioModal === 'function') openPromptStudioModal(currentModule); });
    const etBtn = document.getElementById('btn-empty-train');
    if (etBtn) etBtn.addEventListener('click', () => navigateTo(currentModule, 'train'));

    const bindNoteBodyInteractions = (scopeEl, scopeData) => {
      if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;

      // Inline Replay of latest Reading attempt from noteMemory
      scopeEl.querySelectorAll('[data-replay-note]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nid = btn.dataset.replayNote;
          const latest = getMergedData();
          const nMem = (latest.noteMemory && latest.noteMemory[nid]) || null;
          if (!nMem || !nMem.lastAttempt) return;
          openExamSession('reading', 'replay', nid, nMem.lastAttempt);
        });
      });

      // Inline Listening wrong words re-drill from lastAttempt
      scopeEl.querySelectorAll('[data-drill-note-typos]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nid = btn.dataset.drillNoteTypos;
          const latest = getMergedData();
          const nMem = (latest.noteMemory && latest.noteMemory[nid]) || null;
          if (nMem && nMem.lastAttempt && Array.isArray(nMem.lastAttempt.typos)) {
            launchListeningWrongWordsDrill(nMem.lastAttempt.typos);
          }
        });
      });

      // Inline Writing lastAttempt copy + Examiner prompt
      scopeEl.querySelectorAll('[data-copy-last-w]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nid = btn.dataset.copyLastW;
          const latest = getMergedData();
          const note = latest.notes.find(x => x.id === nid);
          const nMem = (latest.noteMemory && latest.noteMemory[nid]) || null;
          if (!note || !nMem || !nMem.lastAttempt) return;
          copyTextToClipboard(buildWritingGradingPrompt(note, nMem.lastAttempt.text || ''), '已复制最近作答与雅思考官批改 Prompt！');
        });
      });

      // Examiner Reference Hint Card modal button on Note Cards (Speaking & Writing)
      scopeEl.querySelectorAll('[data-open-sf-modal]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const sfOpts = {};
          if (btn.dataset.sfSlot) sfOpts.slotKey = btn.dataset.sfSlot;
          if (btn.dataset.sfScope) sfOpts.scope = btn.dataset.sfScope;
          if (btn.dataset.sfQlabel) sfOpts.qLabel = btn.dataset.sfQlabel;
          openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'speaking', sfOpts);
        });
      });
      scopeEl.querySelectorAll('[data-speak-text]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const txt = btn.dataset.speakText || '';
          if (!txt) return;
          if (typeof speakText === 'function') speakText(txt, { rate: 1.0 });
          else speakEnglish(txt, 1.0);
        });
      });

      scopeEl.querySelectorAll('[data-reveal-id]').forEach(btn => {
        btn.addEventListener('click', () => { revealedInQuiz.add(btn.dataset.revealId); renderAll(); });
      });

      scopeEl.querySelectorAll('.tag-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          const curTagSel = document.getElementById('tag-filter');
          if (curTagSel) curTagSel.value = chip.dataset.tag;
          renderAll();
        });
      });

      bindReadingAnatomyInteractions(scopeEl);

      // Listening Card Inline Checker (feeds SRS + dailyLog + lean noteMemory, unlocks extensions, blank-interpolated audio!)
      scopeEl.querySelectorAll('[data-speak-sentence]').forEach(btn => {
        btn.addEventListener('click', () => {
          const rate = persistentAudioState.speed || 1.0;
          const nid = btn.dataset.speakNoteId || '';
          if (typeof speakText === 'function') speakText(btn.dataset.speakSentence, { rate, noteId: nid });
          else speakEnglish(btn.dataset.speakSentence, rate);
        });
      });
      scopeEl.querySelectorAll('[data-dict-box]').forEach(box => {
        const nid = box.dataset.dictBox;
        const cardEl = box.closest('.note-card');
        const unlockExt = () => {
          if (!cardEl) return;
          const ext = cardEl.querySelector(`[data-note-ext="${nid}"]`);
          if (ext) ext.style.display = 'grid';
        };
        const revealMcqScope = mcqScopeEl => {
          if (!mcqScopeEl) return;
          mcqScopeEl.querySelectorAll('.listen-mcq-opt').forEach(li => {
            const isOk = li.dataset.mcqCorrect === '1';
            const isDist = li.dataset.mcqDistractor === '1';
            li.classList.toggle('is-correct', isOk);
            li.classList.toggle('is-distractor', !isOk && isDist);
            const ck = li.querySelector('.listen-mcq-check');
            if (ck) ck.style.display = isOk ? 'inline' : 'none';
            const why = li.querySelector('.listen-mcq-why');
            if (why) why.style.display = '';
          });
          mcqScopeEl.querySelectorAll('.listen-mcq-hint').forEach(h => h.classList.add('visible'));
        };
        const hideMcqScope = mcqScopeEl => {
          if (!mcqScopeEl) return;
          mcqScopeEl.querySelectorAll('.listen-mcq-opt').forEach(li => {
            li.classList.remove('is-correct', 'is-distractor');
            const ck = li.querySelector('.listen-mcq-check');
            if (ck) ck.style.display = 'none';
            const why = li.querySelector('.listen-mcq-why');
            if (why) why.style.display = 'none';
          });
          mcqScopeEl.querySelectorAll('.listen-mcq-hint').forEach(h => h.classList.remove('visible'));
        };
        box.querySelectorAll('.listen-mcq-item').forEach(mcqItem => {
          mcqItem.querySelectorAll('.listen-mcq-opt').forEach(optEl => {
            optEl.addEventListener('click', () => {
              if (!quizMode || revealedInQuiz.has(nid)) return;
              revealMcqScope(mcqItem);
            });
          });
        });
        const checkAll = () => {
          let total = 0, ok = 0;
          const typos = [];
          box.querySelectorAll('.dict-input').forEach(inp => {
            total++;
            const expected = inp.dataset.ans || '';
            const res = checkSpellingMatch(inp.value, expected);
            inp.classList.toggle('is-correct', res.ok);
            inp.classList.toggle('is-wrong', !res.ok);
            if (res.ok) ok++;
            else typos.push({ expected, got: inp.value.trim() || '(未填)' });
            const resolvedM = typeof resolveWordMeaningQuick === 'function'
              ? resolveWordMeaningQuick('listening', expected, { asyncBackfill: true })
              : (getWordMeaning('listening', expected) || '');
            if (!res.ok && typeof ensureMissedWordInCustomPack === 'function') {
              ensureMissedWordInCustomPack('listening', expected, resolvedM, '精听错词收录');
            }
            setSrsRating('listening', expected, resolvedM, res.ok ? 3 : 1, false, res.ok, res.ok ? '' : inp.value.trim());
          });
          box.querySelectorAll('.dict-answer-hint').forEach(h => h.classList.add('visible'));
          revealMcqScope(box);
          unlockExt();
          const acc = total ? Math.round((ok / total) * 100) : 100;
          const attemptObj = { date: getTodayIso(), ts: getNowIso(), mode: 'note-card', correct: ok, total, accuracy: acc, typos };
          if (typeof recordNoteAttempt === 'function') {
            recordNoteAttempt(nid, attemptObj, { score: acc });
          } else {
            const prev = ((getMergedData().noteMemory || {})[nid] || {});
            updateNoteMemory(nid, {
              reviewCount: (Number(prev.reviewCount) || 0) + 1,
              bestScore: Math.max(Number(prev.bestScore) || 0, acc),
              lastAttempt: attemptObj
            });
          }
          recordTodayActivity(acc >= 70, 'listening', 2, { examDone: true });
          renderSidebar(getMergedData());
          refreshModuleCheckpointStrip('listening');
          showToast(`听力拼写核对完成：${ok} / ${total} 正确（已同步至 6 档 SRS 与本题记录）`);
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
            revealMcqScope(box);
            unlockExt();
          });
        }
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            box.querySelectorAll('.dict-input').forEach(inp => {
              inp.value = '';
              inp.classList.remove('is-correct', 'is-wrong');
            });
            box.querySelectorAll('.dict-answer-hint:not(.listen-mcq-hint)').forEach(h => h.classList.remove('visible'));
            if (quizMode && !revealedInQuiz.has(nid)) {
              hideMcqScope(box);
            }
          });
        }
        box.querySelectorAll('.dict-input').forEach(inp => {
          inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) checkAll(); });
        });
      });
    };

    const bindNoteCardShellInteractions = (scopeEl, scopeData) => {
      if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return;
      bindCommonMasteryButtons(scopeEl, scopeData);

      // Note-level Dual Mode Exam Launch
      scopeEl.querySelectorAll('[data-exam-note-id]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          openExamSession(btn.dataset.examNoteMod, 'single', btn.dataset.examNoteId);
        });
      });

      // Note Card Quick Review Tip Hook (💡 记心得)
      scopeEl.querySelectorAll('[data-quick-tip-src]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (typeof openQuickNoteModal === 'function') {
            openQuickNoteModal({
              mode: 'tip',
              mod: btn.dataset.quickTipMod || currentModule,
              source: btn.dataset.quickTipSrc || ''
            });
          }
        });
      });

      // Lazy Compact Expand: render full body & audio slot on first open!
      scopeEl.querySelectorAll('[data-compact-toggle]').forEach(row => {
        row.addEventListener('click', e => {
          if (e.target.closest('button')) return;
          const id = row.dataset.compactToggle;
          const card = row.closest('.note-card');
          if (!card) return;
          const exp = card.classList.toggle('is-expanded');
          if (exp) {
            expandedCompactIds.add(id);
            const bodyEl = card.querySelector('.compact-body');
            if (bodyEl && bodyEl.dataset && bodyEl.dataset.compactLazy && bodyEl.dataset.compactRendered !== '1') {
              const latest = getMergedData();
              const note = (latest.notes || []).find(x => x && x.id === id);
              if (note) {
                const compactMetaHtml = (note.source || note.date)
                  ? `<div class="card-meta">${note.source ? `<span>${escapeHtml(note.source)}</span>` : ''}${note.date ? `<span class="meta-sep">·</span><span>${escapeHtml(note.date)}</span>` : ''}</div>`
                  : '';
                bodyEl.innerHTML = compactMetaHtml + buildNoteCardBodyInner(note, latest);
                bodyEl.dataset.compactRendered = '1';
                delete bodyEl.dataset.compactLazy;
                bindNoteBodyInteractions(bodyEl, latest);
                hydrateInlineSpeakingAudios(bodyEl, { preserveExistingUrls: true });
              }
            }
          } else {
            expandedCompactIds.delete(id);
          }
        });
      });

      scopeEl.querySelectorAll('[data-edit-id]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const latest = getMergedData();
          const note = latest.notes.find(n => n.id === btn.dataset.editId);
          if (note) openEditNoteModal(note);
        });
      });
      scopeEl.querySelectorAll('[data-delete-id]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const id = btn.dataset.deleteId;
          confirmActionSafe(
            `确认删除笔记 ${id} 吗？（将同步隐藏该笔记；联机模式自动落盘，纯离线模式请点「💾 保存离线本」永久固化）`,
            { title: '删除笔记', confirmText: '确认删除', danger: true },
            () => {
              if (!localState.deletedNoteIds.includes(id)) localState.deletedNoteIds.push(id);
              localState.addedNotes = (localState.addedNotes || []).filter(n => n.id !== id);
              delete localState.editedNotes[id];
              markDirty();
              renderAll();
              showToast(`已删除笔记 ${id}`);
            }
          );
        });
      });
    };

    bindNoteCardShellInteractions(container, data);
    bindNoteBodyInteractions(container, data);
    hydrateInlineSpeakingAudios(container);

    // Pagination Load-More / Load-All Controls (incremental append without revoking existing audio!)
    let curShownCount = visibleNotes.length;
    const handleLoadMoreNotes = loadAll => {
      const nextTargetCount = loadAll
        ? filteredNotes.length
        : Math.min(filteredNotes.length, curShownCount + NOTES_PAGE_SIZE);
      notesPaginationState.visibleCount = Math.max(notesPaginationState.visibleCount, nextTargetCount);
      const chunk = filteredNotes.slice(curShownCount, nextTargetCount);
      const stackEl = document.getElementById('notes-card-stack');
      if (!chunk.length || !stackEl || typeof document.createElement !== 'function') {
        renderAll();
        return;
      }
      const latest = getMergedData();
      const tmp = document.createElement('div');
      tmp.innerHTML = chunk.map(n => buildNoteCard(n, latest.masteredSet.has(n.id), latest)).join('');
      const newCards = Array.from(tmp.children || []);
      if (!newCards.length || typeof stackEl.appendChild !== 'function') {
        renderAll();
        return;
      }
      const newAudioSlots = [];
      newCards.forEach(cardEl => {
        stackEl.appendChild(cardEl);
        bindNoteCardShellInteractions(cardEl, latest);
        bindNoteBodyInteractions(cardEl, latest);
        if (typeof cardEl.querySelectorAll === 'function') {
          cardEl.querySelectorAll('[data-sp-audio-slot]').forEach(s => newAudioSlots.push(s));
        }
      });
      if (newAudioSlots.length) {
        hydrateInlineSpeakingAudios(stackEl, { preserveExistingUrls: true, slots: newAudioSlots });
      }
      curShownCount += newCards.length;
      const nextRem = Math.max(0, filteredNotes.length - curShownCount);
      const cntEl = document.getElementById('notes-count-label');
      if (cntEl) {
        cntEl.textContent = nextRem > 0
          ? `已展示 ${curShownCount} / ${filteredNotes.length} 篇（本模块共 ${modNotesAll.length} 篇）`
          : `显示 ${filteredNotes.length} / ${modNotesAll.length} 篇`;
      }
      const wrapEl = document.getElementById('notes-load-more-wrap');
      if (wrapEl) {
        if (nextRem <= 0) {
          if (wrapEl.parentNode) wrapEl.parentNode.removeChild(wrapEl);
        } else {
          const moreBtn = document.getElementById('btn-notes-load-more');
          if (moreBtn) moreBtn.textContent = `展开更多笔记（剩余 ${nextRem} 篇）`;
          const allBtn = document.getElementById('btn-notes-load-all');
          if (allBtn && nextRem <= NOTES_PAGE_SIZE && allBtn.parentNode) {
            allBtn.parentNode.removeChild(allBtn);
          }
        }
      }
    };

    const loadMoreBtn = document.getElementById('btn-notes-load-more');
    if (loadMoreBtn) loadMoreBtn.addEventListener('click', () => handleLoadMoreNotes(false));
    const loadAllBtn = document.getElementById('btn-notes-load-all');
    if (loadAllBtn) loadAllBtn.addEventListener('click', () => handleLoadMoreNotes(true));
  }
