  // =========================================================================
  // Note Cards, Reading Anatomy, Inline Memory, Extra LLM Fields, KB & renderAll()
  // V3 Lean 4-Tab Edition: notes | kb | packs | train (no bulky separate history tab)
  // =========================================================================
  const STANDARD_NOTE_KEYS = new Set([
    'id', 'module', 'date', 'source', 'title', 'band', 'prompt', 'attempt',
    'verdict', 'diagnosis', 'baseline', 'writingVersions', 'speakingCard',
    'listeningCard', 'readingAnatomy', 'extensions', 'tags',
    'wordLimit', 'timeLimitSec', 'taskType', 'minWords', 'wordTarget',
    'defaultMinutes', 'kind', 'extra'
  ]);

  const inlineAudioObjectUrls = [];
  function revokeInlineAudioUrls() {
    while (inlineAudioObjectUrls.length) {
      try { URL.revokeObjectURL(inlineAudioObjectUrls.pop()); } catch (e) {}
    }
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
    if (!nMem) return false;
    return Boolean(
      nMem.lastAttempt ||
      nMem.examinerFeedback ||
      (nMem.bestScore !== undefined && nMem.bestScore !== null) ||
      (Number(nMem.reviewCount) || 0) > 0 ||
      (Array.isArray(nMem.highlights) && nMem.highlights.length > 0)
    );
  }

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
                  <ul class="ra-trace-list">${sq.locateTrace.map(line => `<li>${formatRich(line)}</li>`).join('')}</ul>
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

  function buildNoteCard(n, isMastered, data) {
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
    if (nMem && nMem.highlights && nMem.highlights.length) memPills.push(`高亮 ${nMem.highlights.length} 处`);
    if (nMem && nMem.lastReviewed) memPills.push(`上次 ${nMem.lastReviewed}`);
    const memStripHtml = memPills.length ? `<div class="note-mem-strip">${memPills.map(p => `<span class="note-mem-pill">${escapeHtml(p)}</span>`).join('')}</div>` : '';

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
    const examinerRefHtml = (n.module === 'speaking' || n.module === 'writing')
      ? renderExaminerFeedbackCard(n.id, data, false, n.module)
      : '';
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
        <ul class="ra-steps">${sc.pronunciationTips.map(tip => `<li class="ra-step-item">${formatRich(tip)}</li>`).join('')}</ul>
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
            <button type="button" class="btn btn-primary btn-sm" data-dict-check="${escapeHtml(n.id)}">核对拼写并同步 SRS</button>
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
          const fullSentence = interpolateListeningSentence(item.sentence, item.blanks);
          return `
            <div class="dict-item">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div class="dict-sentence"><span style="color:var(--ink-faint);font-size:12px;margin-right:6px;">0${idx + 1}.</span>${renderedLine}</div>
                ${(supportsTTS || typeof speakText === 'function') ? `<button type="button" class="tts-btn" data-speak-sentence="${escapeHtml(fullSentence)}" data-speak-note-id="${escapeHtml(n.id)}" title="朗读完整句子（自动替换空格为标准词，优先匹配挂载本地音频）">🔊 朗读</button>` : ''}
              </div>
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
    const actionButtonsHtml = `
      <div class="card-top-actions">
        <button type="button" class="btn btn-accent-soft btn-sm" data-exam-note-id="${escapeHtml(n.id)}" data-exam-note-mod="${escapeHtml(n.module)}" title="切换至 CD-IELTS 仿真宽屏考场作答本题">📝 考场作答</button>
        <button type="button" class="card-icon-btn" data-edit-id="${escapeHtml(n.id)}" title="在线编辑本条笔记">编辑</button>
        <button type="button" class="card-icon-btn btn-danger-ghost" data-delete-id="${escapeHtml(n.id)}" title="删除本条笔记">删除</button>
        <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">
          ${isMastered ? '✓ 已掌握' : '○ 标记掌握'}
        </button>
      </div>
    `;

    const fullBodyInner = `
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

    if (compactMode) {
      const isExp = expandedCompactIds.has(n.id);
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

  function hydrateInlineSpeakingAudios(container) {
    revokeInlineAudioUrls();
    const loader = typeof loadTopicAudio === 'function'
      ? loadTopicAudio
      : (typeof speakingAudioDb !== 'undefined' && speakingAudioDb ? speakingAudioDb.loadLatest : null);
    if (!loader) return;
    container.querySelectorAll('[data-sp-audio-slot]').forEach(slot => {
      const tid = slot.dataset.spAudioSlot;
      if (!tid) return;
      loader(tid).then(rec => {
        if (!rec || !rec.blob || !slot.isConnected) return;
        const url = URL.createObjectURL(rec.blob);
        inlineAudioObjectUrls.push(url);
        slot.innerHTML = `
          <div style="padding:8px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line-soft);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;">
              <strong>🎙️ 本题最新录音回放${rec.duration ? `（${formatTimer(rec.duration)}）` : ''}</strong>
              <a class="btn btn-sm" href="${escapeHtml(url)}" download="ielts-speaking-${escapeHtml(tid)}.webm" style="text-decoration:none;">⬇ 导出 .webm</a>
            </div>
            <audio controls src="${escapeHtml(url)}" style="width:100%;height:34px;"></audio>
          </div>
        `;
      }).catch(() => {});
    });
  }

  function buildKbCard(kb, data) {
    const kMem = (data && data.kbMemory && data.kbMemory[kb.id]) || {};
    let bodyHtml = '';
    if (kb.type === 'table') {
      const colTypes = kb.colTypes || [];
      const colCls = idx => colTypes[idx] ? `col-${escapeHtml(colTypes[idx])}` : '';
      bodyHtml = `
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead><tr>${kb.headers.map((h, i) => `<th class="${colCls(i)}">${escapeHtml(h)}</th>`).join('')}</tr></thead>
            <tbody>${kb.rows.map(r => `<tr>${r.map((c, i) => `<td class="${colCls(i)}">${formatRich(c)}</td>`).join('')}</tr>`).join('')}</tbody>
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
            <div class="kb-kicker">知识库 · ${escapeHtml(kb.id)}${kMem.lastReviewed ? ` · 上次复习 ${escapeHtml(kMem.lastReviewed)}` : ''}</div>
            <div class="kb-title">${escapeHtml(kb.title)}</div>
            ${kb.subtitle ? `<div class="kb-subtitle">${escapeHtml(kb.subtitle)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="mastery-btn ${kMem.bookmarked ? 'checked' : ''}" data-kb-bookmark="${escapeHtml(kb.id)}">${kMem.bookmarked ? '★ 已收藏' : '☆ 收藏'}</button>
            <button type="button" class="mastery-btn ${kMem.mastered ? 'checked' : ''}" data-kb-master="${escapeHtml(kb.id)}">${kMem.mastered ? '✓ 已熟记' : '○ 标熟记'}</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function bindReadingAnatomyInteractions(container) {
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

  function bindCommonMasteryButtons(container, data) {
    container.querySelectorAll('[data-master-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const id = btn.dataset.masterId;
        const set = new Set(data.masteredSet);
        const nowMastered = !set.has(id);
        if (nowMastered) { set.add(id); showToast('已标记为「已掌握」'); }
        else { set.delete(id); showToast('已移回「待复习」'); }
        updateNoteMemory(id, { level: nowMastered ? 5 : 1 }, nowMastered);
        renderAll();
      });
    });
  }

  // =========================================================================
  // Compact Module Checkpoint Strip (🧭 本科节奏点条)
  // =========================================================================
  let lastRenderedModule = null;

  function buildModuleCheckpointStripInner(data, mod) {
    if (typeof getModuleCheckpoint !== 'function' || !MODULE_ORDER.includes(mod)) return '';
    const cp = getModuleCheckpoint(data, mod);
    if (!cp || !cp.activeTier) return '';

    const stageMain = cp.stageLabel || (cp.stageIdx > 0 ? `阶段 ${cp.stageIdx} · 攻克 ${cp.activeTier}` : `攻克 ${cp.activeTier}`);
    const deadlineText = cp.stageEndShort ? ` · 截至 ${cp.stageEndShort}` : '';
    const intensityText = `${cp.tierBadge || '⚖️ 均衡'} · ${cp.dailyMinutes || 20}m/天`;

    const toneCls = (cp.todayCompleted || cp.paceStatus === 'done')
      ? 'is-done'
      : (cp.paceStatus === 'behind' ? 'is-behind' : (cp.paceStatus === 'ahead' ? 'is-ahead' : ''));

    let statusText = String(cp.paceLabel || '').trim();
    if (cp.todayCompleted && !statusText.includes('已达标')) {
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

    return `
      <div class="mod-checkpoint-strip ${toneCls}" data-cp-mod="${escapeHtml(mod)}">
        <div class="mcs-left">
          <span class="mcs-stage-pill t-${escapeHtml(cp.activeTier)}">🧭 ${escapeHtml(stageMain)}${escapeHtml(deadlineText)}</span>
          <span class="intensity-pill is-${escapeHtml(cp.tierId || 'balanced')}">${escapeHtml(intensityText)}</span>
          <span class="mcs-status ${toneCls}">${escapeHtml(statusText)}</span>
          <select class="mcs-stage-sel" id="mod-cp-stage-select" title="切换本模块攻克阶段（跟随计划自动推进，或手动指定词库分级）" aria-label="本模块阶段选择">
            <option value="auto" ${selVal === 'auto' ? 'selected' : ''}>跟随计划(自动)</option>
            ${tierOpts.map(t => `<option value="${t}" ${selVal === t ? 'selected' : ''}>${t}${TIER_META[t] ? ' · ' + escapeHtml(TIER_META[t].short.replace(/^T\d\s*/, '')) : ''}</option>`).join('')}
          </select>
        </div>
        <div class="mcs-right">
          <button type="button" class="btn btn-primary btn-sm" id="btn-mod-cp-cta" title="锁定本模块今日计划节奏点并立即开启训练">▶ 直达今日节奏点（${escapeHtml(ctaTargetText)}）</button>
          <button type="button" class="btn btn-sm" id="btn-mod-cp-packs" title="在分级词库中直接定位到本组词表">📦 看本组词表</button>
        </div>
      </div>
    `;
  }

  function renderModuleCheckpointStrip(data, mod) {
    const inner = buildModuleCheckpointStripInner(data, mod);
    if (!inner) return '';
    return `<div id="mod-checkpoint-strip-slot">${inner}</div>`;
  }

  function bindModuleCheckpointStrip(mod) {
    const stageSel = document.getElementById('mod-cp-stage-select');
    if (stageSel) {
      stageSel.addEventListener('change', () => {
        if (typeof setModuleStageOverride === 'function') {
          setModuleStageOverride(mod, stageSel.value);
        }
      });
    }
    const ctaBtn = document.getElementById('btn-mod-cp-cta');
    if (ctaBtn) {
      ctaBtn.addEventListener('click', () => {
        const data = getMergedData();
        const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
        const hasTrainerPack = Boolean(cp && cp.activePart) || mod === 'listening' || mod === 'speaking';
        const targetView = hasTrainerPack ? 'train' : 'packs';
        if (typeof jumpToModuleCheckpoint === 'function') {
          jumpToModuleCheckpoint(mod, targetView);
        } else if (typeof syncModuleToCheckpoint === 'function') {
          const resolved = syncModuleToCheckpoint(mod, targetView);
          navigateTo(mod, resolved || targetView);
        } else {
          navigateTo(mod, targetView);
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

  function refreshModuleCheckpointStrip(mod) {
    const slot = document.getElementById('mod-checkpoint-strip-slot');
    if (!slot || !MODULE_ORDER.includes(mod)) return;
    const data = getMergedData();
    slot.innerHTML = buildModuleCheckpointStripInner(data, mod);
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
    renderSidebar(data);
    syncSubTabButtons();
    syncPersistentAudioDock();

    const modHeader = document.getElementById('module-header');
    const subTabsBar = document.getElementById('sub-tabs-bar');
    const subTabActions = document.getElementById('sub-tab-actions');
    const notesToolbar = document.getElementById('notes-toolbar');
    const container = document.getElementById('content-area');

    if (examState.active) {
      if (modHeader) modHeader.style.display = 'none';
      if (subTabsBar) subTabsBar.style.display = 'none';
      if (notesToolbar) notesToolbar.style.display = 'none';
      if (container) container.style.display = 'none';
      renderExamShell(data);
      return;
    }

    renderExamShell(data); // hides #exam-stage-root
    if (modHeader) modHeader.style.display = 'flex';
    if (container) container.style.display = 'block';

    const updEl = document.getElementById('last-updated-label');
    if (updEl) updEl.textContent = '更新于 ' + (data.meta.lastUpdated || getTodayIso());

    if (currentModule === 'focus') {
      lastRenderedModule = 'focus';
      const fPlan = getStudyPlan(data);
      const fTarget = calcIeltsOverall(fPlan.targets) || fPlan.targetOverall || 8.0;
      document.getElementById('module-title').textContent = `🎯 今日待攻克 · 倒推节奏与 Band ${fTarget.toFixed(1)} 作战板`;
      document.getElementById('module-desc').textContent = '按目标考试日期与真实分差自动调节四科强度、SRS 稳态复习与仿真模考，坚持轨迹一目了然。';
      if (subTabsBar) subTabsBar.style.display = 'none';
      if (notesToolbar) notesToolbar.style.display = 'none';
      container.innerHTML = renderFocusDashboard(data);
      bindFocusDashboard(container);
      return;
    }

    const moduleChanged = lastRenderedModule !== currentModule;
    lastRenderedModule = currentModule;
    if (moduleChanged && MODULE_ORDER.includes(currentModule)) {
      if (typeof alignPackUiToCheckpoint === 'function') {
        alignPackUiToCheckpoint(data, currentModule, { moduleChanged: true });
      }
      if (trainerState && trainerState[currentModule] && !trainerState[currentModule].manualSourceLock) {
        trainerState[currentModule]._cpNeedsRefresh = true;
      }
    }

    const mod = data.modules[currentModule];
    renderTagFilter(data);
    document.getElementById('module-title').textContent = mod.name;
    document.getElementById('module-desc').textContent = mod.desc;
    if (subTabsBar) subTabsBar.style.display = 'flex';

    const cpStripHtml = renderModuleCheckpointStrip(data, currentModule);

    const isNotesOnly = currentView === 'notes';
    const isKbOnly = currentView === 'kb';
    if (subTabActions) subTabActions.style.display = 'flex';
    ['compact-toggle', 'reviews-toggle', 'quiz-toggle'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = isNotesOnly ? 'inline-flex' : 'none';
    });
    if (notesToolbar) notesToolbar.style.display = (isNotesOnly || isKbOnly) ? 'flex' : 'none';
    const statusSel = document.getElementById('status-filter');
    const tagSel = document.getElementById('tag-filter');
    if (statusSel) statusSel.style.display = isNotesOnly ? '' : 'none';
    if (tagSel) tagSel.style.display = isNotesOnly ? '' : 'none';

    if (currentView === 'packs') {
      container.innerHTML = cpStripHtml + renderPacksView(data, currentModule);
      bindModuleCheckpointStrip(currentModule);
      bindPacksView(container, currentModule);
      return;
    }

    if (currentView === 'train') {
      if (currentModule === 'listening') {
        container.innerHTML = cpStripHtml + renderListeningTrainer(data);
        bindModuleCheckpointStrip(currentModule);
        bindListeningTrainer(container, data);
      } else if (currentModule === 'reading') {
        container.innerHTML = cpStripHtml + renderReadingTrainer(data);
        bindModuleCheckpointStrip(currentModule);
        bindReadingTrainer(container, data);
        bindReadingAnatomyInteractions(container);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'writing') {
        container.innerHTML = cpStripHtml + renderWritingTrainer(data);
        bindModuleCheckpointStrip(currentModule);
        bindWritingTrainer(container, data);
        bindCommonMasteryButtons(container, data);
      } else if (currentModule === 'speaking') {
        container.innerHTML = cpStripHtml + renderSpeakingTrainer(data);
        bindModuleCheckpointStrip(currentModule);
        bindSpeakingTrainer(container, data);
      }
      return;
    }

    const searchEl = document.getElementById('search-input');
    const q = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const statusFilter = statusSel ? statusSel.value : 'all';
    const tagFilter = tagSel ? tagSel.value : 'all';

    if (isKbOnly) {
      const filteredKb = data.knowledge.filter(kb => {
        if (kb.module !== currentModule) return false;
        if (q && !JSON.stringify(kb).toLowerCase().includes(q)) return false;
        return true;
      });
      if (filteredKb.length) {
        container.innerHTML = cpStripHtml + `<div class="card-stack">${filteredKb.map(kb => buildKbCard(kb, data)).join('')}</div>`;
      } else {
        container.innerHTML = cpStripHtml + `
          <div class="empty-state">
            <h3>该模块暂无知识库专题</h3>
            <p>可点击侧栏「+ 粘贴 / 导入内容」直接粘贴 Markdown 表格或 AI JSON 生成知识库卡片。</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-empty-paste">+ 粘贴 / 导入内容</button>
              <button type="button" class="btn btn-sm" id="btn-empty-prompt-studio">🤖 AI 提示词工坊</button>
            </div>
          </div>
        `;
      }
      bindModuleCheckpointStrip(currentModule);
      const epBtn = document.getElementById('btn-empty-paste');
      if (epBtn) epBtn.addEventListener('click', () => { if (typeof openPasteModal === 'function') openPasteModal(); });
      const epsBtn = document.getElementById('btn-empty-prompt-studio');
      if (epsBtn) epsBtn.addEventListener('click', () => { if (typeof openPromptStudioModal === 'function') openPromptStudioModal(currentModule); });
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
          updateKbMemory(id, { mastered: !cur.mastered, _incReview: true });
          renderAll();
        });
      });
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
      if (q && !JSON.stringify(n).toLowerCase().includes(q)) return false;
      return true;
    });

    const quickFilterBar = modNotesAll.length ? `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="mode-pill ${statusFilter === 'attempted' ? 'active' : ''}" id="btn-filter-attempted" title="筛选有考场作答、高亮或第三方批改记录的笔记">
            📝 仅看有作答记录（${attemptedCount}）
          </button>
          ${statusFilter !== 'all' || tagFilter !== 'all' || q ? `<button type="button" class="btn btn-sm" id="btn-reset-note-filters">重置筛选</button>` : ''}
        </div>
        <span style="font-size:12px;color:var(--ink-faint);">显示 ${filteredNotes.length} / ${modNotesAll.length} 篇</span>
      </div>
    ` : '';

    let html = quickFilterBar;
    if (filteredNotes.length) {
      html += `<div class="card-stack">${filteredNotes.map(n => buildNoteCard(n, data.masteredSet.has(n.id), data)).join('')}</div>`;
    } else {
      html += `
        <div class="empty-state">
          <h3>${modNotesAll.length ? '当前筛选条件下无匹配笔记' : '该模块暂无练习笔记'}</h3>
          <p>${modNotesAll.length
            ? '可点击上方「重置筛选」查看全部笔记，或清空搜索关键词。'
            : '可直接开启「🎓 考场连刷」（内置官方起步模考题），或打开「🤖 AI 提示词工坊」一键复制提示词让 AI 生成标准内容入库。'}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-empty-exam">🎓 开启 CD-IELTS 仿真模考</button>
            <button type="button" class="btn btn-sm" id="btn-empty-prompt-studio">🤖 AI 提示词工坊</button>
            <button type="button" class="btn btn-sm" id="btn-empty-paste">+ 粘贴 / 导入内容</button>
            <button type="button" class="btn btn-sm" id="btn-empty-train">🎯 开启专项训练</button>
          </div>
        </div>
      `;
    }

    container.innerHTML = cpStripHtml + html;
    bindModuleCheckpointStrip(currentModule);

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

    bindCommonMasteryButtons(container, data);

    // Note-level Dual Mode Exam Launch
    container.querySelectorAll('[data-exam-note-id]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        openExamSession(btn.dataset.examNoteMod, 'single', btn.dataset.examNoteId);
      });
    });

    // Inline Replay of latest Reading attempt from noteMemory
    container.querySelectorAll('[data-replay-note]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.replayNote;
        const nMem = (data.noteMemory && data.noteMemory[nid]) || null;
        if (!nMem || !nMem.lastAttempt) return;
        openExamSession('reading', 'replay', nid, nMem.lastAttempt);
      });
    });

    // Inline Listening wrong words re-drill from lastAttempt
    container.querySelectorAll('[data-drill-note-typos]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.drillNoteTypos;
        const nMem = (data.noteMemory && data.noteMemory[nid]) || null;
        if (nMem && nMem.lastAttempt && Array.isArray(nMem.lastAttempt.typos)) {
          launchListeningWrongWordsDrill(nMem.lastAttempt.typos);
        }
      });
    });

    // Inline Writing lastAttempt copy + Examiner prompt
    container.querySelectorAll('[data-copy-last-w]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.copyLastW;
        const note = data.notes.find(x => x.id === nid);
        const nMem = (data.noteMemory && data.noteMemory[nid]) || null;
        if (!note || !nMem || !nMem.lastAttempt) return;
        copyTextToClipboard(buildWritingGradingPrompt(note, nMem.lastAttempt.text || ''), '已复制最近作答与雅思考官批改 Prompt！');
      });
    });

    // Examiner Reference Hint Card modal button on Note Cards (Speaking & Writing)
    container.querySelectorAll('[data-open-sf-modal]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'speaking');
      });
    });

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
      chip.addEventListener('click', () => {
        if (tagSel) tagSel.value = chip.dataset.tag;
        renderAll();
      });
    });

    bindReadingAnatomyInteractions(container);
    hydrateInlineSpeakingAudios(container);

    // Listening Card Inline Checker (feeds SRS + dailyLog + lean noteMemory, unlocks extensions, blank-interpolated audio!)
    container.querySelectorAll('[data-speak-sentence]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rate = persistentAudioState.speed || 1.0;
        const nid = btn.dataset.speakNoteId || '';
        if (typeof speakText === 'function') speakText(btn.dataset.speakSentence, { rate, noteId: nid });
        else speakEnglish(btn.dataset.speakSentence, rate);
      });
    });
    container.querySelectorAll('[data-dict-box]').forEach(box => {
      const nid = box.dataset.dictBox;
      const cardEl = box.closest('.note-card');
      const unlockExt = () => {
        if (!cardEl) return;
        const ext = cardEl.querySelector(`[data-note-ext="${nid}"]`);
        if (ext) ext.style.display = 'grid';
      };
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
          setSrsRating('listening', expected, getWordMeaning('listening', expected) || '精听填空词', res.ok ? 3 : 1, false, res.ok, res.ok ? '' : inp.value.trim());
        });
        box.querySelectorAll('.dict-answer-hint').forEach(h => h.classList.add('visible'));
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
          unlockExt();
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
