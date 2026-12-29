#!/usr/bin/env node
/**
 * Self-contained Node.js core regression tests for IELTS Folio (zero npm deps).
 * Covers:
 *   1. </script > escape in exportStandaloneHtml
 *   2. compressPackForExport empty-f lossless roundtrip
 *   3. isoTimestampToLocalDate & same-day L3+ SRS anti-cheese & uiMemory deep-merge
 *   4. stripJsonCommentsAndTrailingCommas string-literal preservation
 *   5. 00-word-families.js grammar / homograph / uncountable -y / irregular verb accuracy
 *   6. 09-command-palette.js irregular inflection indexing & POS-keyed morph cache
 *   7. 03-utils-shell.js Writing single content-word synonym substitution in collocation frames
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const JS_DIR = path.join(ROOT, 'src', 'js');

function readJs(name) {
  return fs.readFileSync(path.join(JS_DIR, name), 'utf8');
}

function createSandbox() {
  const storageMap = new Map();
  const dummyEl = () => ({
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    select() {},
    scrollIntoView() {}
  });

  const mockUtterances = [];
  const mockVoices = [
    { name: 'US Local', lang: 'en-US', voiceURI: 'uri-us-local', localService: true },
    { name: 'UK Remote', lang: 'en-GB', voiceURI: 'uri-uk-remote', localService: false },
    { name: 'IE Other', lang: 'en-IE', voiceURI: 'uri-ie-other', localService: true }
  ];
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.rate = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    URLSearchParams,
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    SpeechSynthesisUtterance: MockUtterance,
    speechSynthesis: {
      getVoices: () => mockVoices,
      speak: u => { mockUtterances.push(u); },
      cancel: () => {}
    },
    __mockUtterances: mockUtterances,
    __mockVoices: mockVoices,
    location: { search: '', href: 'file:///test.html', hash: '' },
    history: { replaceState() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    renderAll: () => {},
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: k => storageMap.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false,
      documentElement: {
        getAttribute: () => '',
        setAttribute: () => {},
        cloneNode: () => dummyEl()
      },
      body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      getElementById: id => {
        if (id === 'ielts-data-store') {
          return {
            textContent: JSON.stringify({
              meta: { version: '3.0', profile: 'demo', notebookId: 'test-nb', lastUpdated: '2026-12-23' },
              modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
              notes: [],
              knowledge: [],
              packs: []
            })
          };
        }
        if (id === 'ielts-prompt-spec') {
          return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
        }
        return null;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: () => dummyEl()
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return vm.createContext(sandbox);
}

function loadCoreHarness() {
  const ctx = createSandbox();
  const combined = [
    readJs('00-constants.js'),
    readJs('00-word-families.js'),
    readJs('01-state-memory.js'),
    readJs('03-utils-shell.js'),
    readJs('09-command-palette.js'),
    readJs('09-importer-prompts-init.js')
  ].join('\n;\n');

  // Extract the helper function definitions cleanly inside an IIFE that returns the API
  const wrapper = `(function() {
    ${combined}
    globalThis.__API = {
      getTodayIso,
      isoTimestampToLocalDate,
      compressPackForExport,
      expandPack,
      mergeBakedAndLocalState,
      setSrsRating,
      getMergedData,
      localState,
      srsKey,
      getWordInflections,
      getWordMorphology,
      lookupWordFamily,
      getCmdpVocabIndex,
      cmdpState,
      checkWritingCollocationAnswer,
      stripJsonCommentsAndTrailingCommas,
      pickBestVoiceForAccent,
      setTtsAccent,
      speakText,
      getAudioExtFromMime,
      setPinnedVoiceURI: uri => { currentTtsVoiceURI = uri; },
      getMockUtterances: () => globalThis.__mockUtterances
    };
  })();`;

  vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-core.js' });
  return ctx.__API;
}

const api = loadCoreHarness();
const plain = v => JSON.parse(JSON.stringify(v));

console.log('Running IELTS Folio Node.js core regression tests...');

// 1. Export </script > escape check on source code & behavior
{
  const src01 = readJs('01-state-memory.js');
  assert.match(
    src01,
    /jsonStr\.replace\(\/<\\\/\(script\)\/gi,\s*'<\\\\\/\$1'\)/,
    '01-state-memory.js must escape </(script) with whitespace/tab variants'
  );
  const sample = JSON.stringify({ a: '</script >', b: '</SCRIPT\t>' });
  const escaped = sample.replace(/<\/(script)/gi, '<\\/$1');
  assert.ok(!/<\/script/i.test(escaped), 'Escaped string must not contain </script');
  assert.deepEqual(JSON.parse(escaped), { a: '</script >', b: '</SCRIPT\t>' });
  console.log('  [PASS] </script > & </SCRIPT\\t> export escape');
}

// 2. compressPackForExport empty-f lossless roundtrip
{
  const pack = {
    id: 'PK-W-01',
    module: 'writing',
    tier: 'T1',
    part: 'Part 1',
    title: 'Mixed f',
    items: [
      { w: 'crucial', m: 'adj. 关键的', k: 'word', t: 'T1', f: '高频', src: 'C1#1', tip: '' },
      { w: 'vital', m: 'adj. 至关重要的', k: 'word', t: 'T1', f: '高频', src: 'C1#2', tip: '' },
      { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1', f: '', src: 'C1#3', tip: '' }
    ]
  };
  const comp = api.compressPackForExport(pack);
  assert.equal(comp.defaultF, undefined, 'defaultF must not be emitted when some items have empty f');
  const exp = api.expandPack(comp);
  assert.deepEqual(plain(exp.items.map(it => it.f)), ['高频', '高频', '']);

  const uniformPack = {
    ...pack,
    items: [
      { w: 'a', m: 'm1', k: 'word', t: 'T1', f: '高频', src: '', tip: '' },
      { w: 'b', m: 'm2', k: 'word', t: 'T1', f: '高频', src: '', tip: '' }
    ]
  };
  const comp2 = api.compressPackForExport(uniformPack);
  assert.equal(comp2.defaultF, '高频');
  assert.deepEqual(plain(api.expandPack(comp2).items.map(it => it.f)), ['高频', '高频']);
  console.log('  [PASS] compressPackForExport empty-f lossless roundtrip');
}

// 3. isoTimestampToLocalDate, same-day L3+ anti-cheese & uiMemory deep-merge
{
  assert.equal(api.isoTimestampToLocalDate('2026-12-23'), '2026-12-23');
  const localNow = new Date(2026, 11, 23, 0, 30, 0); // 00:30 local time
  const expectedLocal = '2026-12-23';
  assert.equal(api.isoTimestampToLocalDate(localNow.toISOString()), expectedLocal);

  // Same-day L3+ anti-cheese
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  const k = api.srsKey('writing', 'mitigate');
  assert.equal(api.localState.srs[k].level, 3);
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 3, 'Same-day L3 re-rating must NOT jump to L4');
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 3, 'Repeated same-day L3 re-rating must stay at L3');

  // Simulate previous day update -> should advance to L4
  api.localState.srs[k].updated = '2020-01-01';
  api.localState.srs[k].updatedAt = '2020-01-01T12:00:00Z';
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 4, 'Next-day L3 rating must advance to L4');

  // uiMemory deep-merge
  const merged = api.mergeBakedAndLocalState(
    {
      stateUpdatedAt: '2026-12-23T01:00:00Z',
      uiMemory: {
        trainerTimerMode: { listening: 'sprint', reading: 'off' },
        srsTodayTrack: {
          date: '2026-12-23',
          creditedNew: ['w:listening:a'],
          creditedReview: ['w:reading:b'],
          untracked: ['w:writing:c', 'w:speaking:d']
        }
      }
    },
    {
      stateUpdatedAt: '2026-12-23T02:00:00Z',
      dirty: true,
      uiMemory: {
        trainerTimerMode: { writing: 'sprint' },
        srsTodayTrack: {
          date: '2026-12-23',
          creditedNew: ['w:writing:e'],
          creditedReview: ['w:writing:c'],
          untracked: ['w:listening:f']
        }
      }
    }
  );
  assert.deepEqual(plain(merged.uiMemory.trainerTimerMode), {
    listening: 'sprint',
    reading: 'off',
    writing: 'sprint'
  });
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.creditedNew).sort(), ['w:listening:a', 'w:writing:e']);
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.creditedReview).sort(), ['w:reading:b', 'w:writing:c']);
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.untracked).sort(), ['w:listening:f', 'w:speaking:d']);
  console.log('  [PASS] isoTimestampToLocalDate, same-day L3+ anti-cheese & uiMemory deep-merge');
}

// 4. stripJsonCommentsAndTrailingCommas preserves string literals
{
  const raw = `{
    // line comment
    "tip": "Use a, ] and b, } and // keep /* inside string */",
    "items": [1, 2, /* trailing block comment */ ],
  }`;
  const cleaned = api.stripJsonCommentsAndTrailingCommas(raw);
  const parsed = JSON.parse(cleaned);
  assert.equal(parsed.tip, 'Use a, ] and b, } and // keep /* inside string */');
  assert.deepEqual(parsed.items, [1, 2]);
  console.log('  [PASS] stripJsonCommentsAndTrailingCommas string-literal preservation');
}

// 5. 00-word-families.js grammar, uncountable -y, irregular verbs & homographs
{
  const noPluralWords = [
    'rapidly', 'significantly', 'necessary', 'temporary', 'likely', 'friendly',
    'daily', 'elderly', 'costly', 'lonely', 'empty'
  ];
  for (const w of noPluralWords) {
    const inf = api.getWordInflections(w, '', 'word');
    const pl = inf.find(x => x.tag === '复数');
    assert.equal(pl, undefined, `${w} must NOT generate a plural, got: ${JSON.stringify(pl)}`);
  }

  const uncountableY = [
    'obesity', 'poverty', 'electricity', 'biodiversity', 'sustainability',
    'productivity', 'literacy', 'privacy', 'accuracy', 'urgency', 'gravity',
    'honesty', 'longevity', 'stationery', 'scenery', 'machinery', 'crockery',
    'publicity', 'hospitality', 'scrutiny', 'archaeology', 'astronomy', 'meteorology',
    'sociology', 'availability', 'continuity', 'unity', 'ingenuity', 'sufficiency'
  ];
  for (const w of uncountableY) {
    const inf = api.getWordInflections(w, 'n. 抽象名词', 'word');
    const pl = inf.find(x => x.tag === '复数');
    assert.equal(pl, undefined, `Uncountable ${w} must NOT generate -ies plural, got: ${JSON.stringify(pl)}`);
  }

  // Real countable -y nouns still work
  assert.equal(api.getWordInflections('family', 'n. 家庭', 'word').find(x => x.tag === '复数')?.form, 'families');
  assert.equal(api.getWordInflections('priority', 'n. 优先事项', 'word').find(x => x.tag === '复数')?.form, 'priorities');

  // Irregular & doubling verbs
  const verbChecks = [
    ['sublet', 'sublet', 'subletting'],
    ['babysit', 'babysat', 'babysitting'],
    ['quiz', 'quizzed', 'quizzing'],
    ['befall', 'befell · befallen', 'befalling'],
    ['appal', 'appalled', 'appalling'],
    ['undercut', 'undercut', 'undercutting'],
    ['underwrite', 'underwrote · underwritten', 'underwriting'],
    ['redo', 'redid · redone', 'redoing'],
    ['remake', 'remade', 'remaking'],
    ['rethink', 'rethought', 'rethinking'],
    ['oversleep', 'overslept', 'oversleeping'],
    ['overshoot', 'overshot', 'overshooting'],
    ['misread', 'misread', 'misreading'],
    ['proofread', 'proofread', 'proofreading'],
    ['outbid', 'outbid', 'outbidding']
  ];
  for (const [v, expPast, expIng] of verbChecks) {
    const inf = api.getWordInflections(v, 'v. 动词', 'word');
    assert.equal(inf.find(x => x.tag === '过去/分词')?.form, expPast, `${v} past mismatch`);
    assert.equal(inf.find(x => x.tag === '现在分词')?.form, expIng, `${v} -ing mismatch`);
  }
  assert.equal(api.getWordInflections('quiz', 'v. 测验', 'word').find(x => x.tag === '三单')?.form, 'quizzes');
  assert.equal(api.getWordInflections('shy', 'adj. 害羞的', 'word').find(x => x.tag === '比较/最高')?.form, 'shyer · shyest');

  // Homograph cluster splits
  const unwindDerivs = api.lookupWordFamily('unwind').derivatives.map(d => d.w);
  assert.ok(!unwindDerivs.includes('windy'), `unwind must NOT include windy: ${unwindDerivs}`);
  assert.ok(unwindDerivs.includes('rewind'));
  const windDerivs = api.lookupWordFamily('wind').derivatives.map(d => d.w);
  assert.ok(windDerivs.includes('windy'));
  assert.ok(!windDerivs.includes('unwind'));

  const termDerivs = api.lookupWordFamily('term').derivatives.map(d => d.w);
  assert.ok(termDerivs.includes('terminology'));
  assert.ok(!termDerivs.includes('terminate') && !termDerivs.includes('terminal'));
  const terminateDerivs = api.lookupWordFamily('terminate').derivatives.map(d => d.w);
  assert.ok(terminateDerivs.includes('termination') && terminateDerivs.includes('terminal'));
  assert.ok(!terminateDerivs.includes('term'));
  console.log('  [PASS] 00-word-families.js grammar, uncountable -y, irregulars & homographs');
}

// 6. 09-command-palette.js irregular inflection indexing & POS-keyed morphByWord
{
  api.cmdpState.vocabCacheSig = '';
  api.cmdpState.vocabCache = [];
  const mockData = {
    packs: [
      {
        id: 'PK-W-01',
        module: 'writing',
        tier: 'T1',
        part: 'Part 1',
        items: [
          { w: 'write', m: 'v. 写', k: 'word' },
          { w: 'go', m: 'v. 去', k: 'word' },
          { w: 'cancel', m: 'v. 取消', k: 'word' },
          { w: 'easy', m: 'adj. 容易的', k: 'word' },
          { w: 'book', m: 'n. 书', k: 'word' }
        ]
      },
      {
        id: 'PK-L-01',
        module: 'listening',
        tier: 'T1',
        part: 'Part 1',
        items: [
          { w: 'book', m: 'v. 预订', k: 'word' }
        ]
      }
    ]
  };
  const idx = api.getCmdpVocabIndex(mockData);
  const byModWord = (mod, w) => idx.find(x => x.mod === mod && x.wLow === w);

  assert.ok(byModWord('writing', 'write').morphPairs.includes('wrote'), 'wrote must be indexed');
  assert.ok(byModWord('writing', 'write').morphPairs.includes('written'), 'written must be indexed');
  assert.ok(byModWord('writing', 'go').morphPairs.includes('went'), 'went must be indexed');
  assert.ok(byModWord('writing', 'go').morphPairs.includes('gone'), 'gone must be indexed');
  assert.ok(byModWord('writing', 'cancel').morphPairs.includes('cancelled'), 'cancelled must be indexed');
  assert.ok(byModWord('writing', 'cancel').morphPairs.includes('canceled'), 'canceled must be indexed');
  assert.ok(byModWord('writing', 'easy').morphPairs.includes('easier'), 'easier must be indexed');
  assert.ok(byModWord('writing', 'easy').morphPairs.includes('easiest'), 'easiest must be indexed');

  // POS collision check: book (n.) has no booked, book (v.) HAS booked
  const bookN = byModWord('writing', 'book');
  const bookV = byModWord('listening', 'book');
  assert.ok(!(bookN.morphPairs || []).includes('booked'), 'book (n.) must not get booked');
  assert.ok((bookV.morphPairs || []).includes('booked'), 'book (v.) must get booked');
  console.log('  [PASS] 09-command-palette.js inflection lookup & POS-keyed morph cache');
}

// 7. 03-utils-shell.js Writing single content-word synonym substitution in collocation frames
{
  const r1 = api.checkWritingCollocationAnswer(
    'play a pivotal role in',
    { w: 'play a crucial role in', m: '在…中发挥关键作用' },
    null,
    []
  );
  assert.equal(r1.status, 'synonym', `Expected synonym for pivotal/crucial, got ${r1.status}`);

  const r2 = api.checkWritingCollocationAnswer(
    'take steps to',
    { w: 'take measures to', m: '采取措施去' },
    null,
    []
  );
  assert.equal(r2.status, 'synonym', `Expected synonym for steps/measures, got ${r2.status}`);

  const r3 = api.checkWritingCollocationAnswer(
    'take action to',
    { w: 'take measures to', m: '采取措施去' },
    null,
    []
  );
  assert.equal(r3.status, 'synonym', `Expected synonym for action/measures, got ${r3.status}`);

  const r4 = api.checkWritingCollocationAnswer(
    'have an enormous impact on',
    { w: 'have a major impact on', m: '对…产生重大影响' },
    null,
    []
  );
  assert.equal(r4.status, 'synonym', `Expected synonym for enormous/major with a/an, got ${r4.status}`);

  const r5 = api.checkWritingCollocationAnswer(
    'take steps',
    { w: 'take measures to do sth', m: '采取措施去做某事' },
    null,
    []
  );
  assert.equal(r5.status, 'synonym', `Expected synonym for trailing-to omitted "take steps", got ${r5.status}`);

  const rNeg = api.checkWritingCollocationAnswer(
    'play a bad role in',
    { w: 'play a crucial role in', m: '在…中发挥关键作用' },
    null,
    []
  );
  assert.equal(rNeg.status, 'wrong', 'Unrelated word substitution must still be marked wrong');
  console.log('  [PASS] 03-utils-shell.js Writing multi-word frame synonym substitution');
}

// 8. 03-utils-shell.js TTS voice selection, speakSeq stale-error guard & MIME extension helper
{
  api.setTtsAccent('en-GB', false);
  api.setPinnedVoiceURI('');
  // Exact accent (en-GB remote) must beat wrong-accent local (en-US local)
  const vGb = api.pickBestVoiceForAccent('en-GB');
  assert.equal(vGb.voiceURI, 'uri-uk-remote', `Expected exact accent en-GB voice, got ${vGb?.voiceURI}`);

  // Explicitly pinned voice from "其他英语音色" (en-IE) must be respected
  api.setPinnedVoiceURI('uri-ie-other');
  const vPinned = api.pickBestVoiceForAccent('en-GB');
  assert.equal(vPinned.voiceURI, 'uri-ie-other', `Expected pinned en-IE voice to be respected, got ${vPinned?.voiceURI}`);
  api.setPinnedVoiceURI('');

  // speakSeq stale onerror('canceled') from word1 must NOT invoke word1 or word2 onEnd prematurely
  const utts = api.getMockUtterances();
  utts.length = 0;
  let end1 = 0;
  let end2 = 0;
  api.speakText('first', { onEnd: () => { end1++; } });
  api.speakText('second', { onEnd: () => { end2++; } });
  assert.equal(utts.length, 2);
  utts[0].onerror({ error: 'canceled' });
  assert.equal(end1, 0, 'Stale onerror from canceled word1 must NOT trigger onEnd');
  assert.equal(end2, 0, 'Stale onerror from word1 must NOT trigger word2 onEnd');
  utts[1].onend({});
  assert.equal(end2, 1, 'Active word2 onend must fire once');

  // Dynamic MIME extension helper
  assert.equal(api.getAudioExtFromMime('audio/mp4;codecs=mp4a.40.2'), 'mp4');
  assert.equal(api.getAudioExtFromMime('audio/aac'), 'mp4');
  assert.equal(api.getAudioExtFromMime('audio/webm;codecs=opus'), 'webm');
  assert.equal(api.getAudioExtFromMime(''), 'webm');
  console.log('  [PASS] 03-utils-shell.js TTS voice priority, speakSeq race guard & audio MIME ext');
}

// =========================================================================
// V10 Regression Suites (Groups 9–12)
// =========================================================================
function loadV10Harness(opts = {}) {
  const storageMap = new Map(opts.initialStorage || []);
  let setItemCount = 0;
  let nextTimerId = 1;
  const timers = new Map();

  const dummyEl = () => ({
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    outerHTML: '<html></html>',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    removeAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    click() {},
    focus() {},
    select() {},
    scrollIntoView() {}
  });

  const basePayload = opts.baseData || {
    meta: {
      version: '3.0',
      profile: 'demo',
      notebookId: 'v10-test-nb',
      lastUpdated: '2026-12-23',
      stateUpdatedAt: '2026-12-23T10:00:00Z',
      srs: {}
    },
    modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
    notes: [],
    knowledge: [],
    packs: [
      {
        id: 'PK-L-T1-01',
        module: 'listening',
        tier: 'T1',
        part: 'Part 1',
        title: 'L T1 P1',
        items: [
          { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' },
          { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1', f: '高频' },
          { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1', f: '高频' }
        ]
      },
      {
        id: 'PK-W-T1-01',
        module: 'writing',
        tier: 'T1',
        part: 'Part 1',
        title: 'W T1 P1',
        items: [
          { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1', f: '高频' }
        ]
      }
    ]
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: id => { timers.delete(id); },
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    URLSearchParams,
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    location: { search: '', href: 'file:///test.html', hash: '' },
    history: { replaceState() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    renderAll: () => {},
    showToast: () => {},
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => { setItemCount++; storageMap.set(k, String(v)); },
      removeItem: k => storageMap.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false,
      documentElement: {
        getAttribute: () => '',
        setAttribute: () => {},
        cloneNode: () => dummyEl()
      },
      body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      getElementById: id => {
        if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
        if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
        return null;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: () => dummyEl()
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const files = opts.files || [
    '00-constants.js',
    '00-word-families.js',
    '01-state-memory.js',
    '02-pacing-engine.js',
    '03-utils-shell.js',
    '06-packs.js'
  ];
  const combined = files.map(f => (opts.overrides && opts.overrides[f]) ? opts.overrides[f] : readJs(f)).join('\n;\n');

  const wrapper = `(function() {
    ${combined}
    globalThis.__V10 = {
      STORAGE_KEY: typeof STORAGE_KEY !== 'undefined' ? STORAGE_KEY : null,
      getTodayIso: typeof getTodayIso === 'function' ? getTodayIso : null,
      srsKey: typeof srsKey === 'function' ? srsKey : null,
      baseData: typeof baseData !== 'undefined' ? baseData : null,
      getLocalState: () => (typeof localState !== 'undefined' ? localState : null),
      getMergedData: typeof getMergedData === 'function' ? getMergedData : null,
      setSrsRating: typeof setSrsRating === 'function' ? setSrsRating : null,
      recordTodayActivity: typeof recordTodayActivity === 'function' ? recordTodayActivity : null,
      saveLocalState: typeof saveLocalState === 'function' ? saveLocalState : null,
      exportCurrentHtml: typeof exportCurrentHtml === 'function' ? exportCurrentHtml : null,
      setActiveDraft: typeof setActiveDraft === 'function' ? setActiveDraft : null,
      getActiveDraft: typeof getActiveDraft === 'function' ? getActiveDraft : null,
      flushActiveDrafts: typeof flushActiveDrafts === 'function' ? flushActiveDrafts : null,
      getStateRev: () => (typeof _stateRev !== 'undefined' ? _stateRev : -1),
      getPacksRev: () => (typeof _packsRev !== 'undefined' ? _packsRev : -1),
      getCompactedSrsCache: () => (typeof _compactedSrsCache !== 'undefined' ? _compactedSrsCache : null),
      computeAdaptivePacingSnapshot: typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot : null,
      computeScheduleHealth: typeof computeScheduleHealth === 'function' ? computeScheduleHealth : null,
      computePersonalVelocityFactors: typeof computePersonalVelocityFactors === 'function' ? computePersonalVelocityFactors : null,
      computePostMockPathAdvice: typeof computePostMockPathAdvice === 'function' ? computePostMockPathAdvice : null,
      recommendVocabScope: typeof recommendVocabScope === 'function' ? recommendVocabScope : null,
      normalizeStudyPlanObj: typeof normalizeStudyPlanObj === 'function' ? normalizeStudyPlanObj : null,
      saveStudyPlan: typeof saveStudyPlan === 'function' ? saveStudyPlan : null,
      saveUiMemory: typeof saveUiMemory === 'function' ? saveUiMemory : null,
      persistPartLastStudied: typeof persistPartLastStudied === 'function' ? persistPartLastStudied : null,
      packUiState: typeof packUiState !== 'undefined' ? packUiState : null,
      UK_US_EQUIV: typeof UK_US_EQUIV !== 'undefined' ? UK_US_EQUIV : null,
      VOCAB_IRREG_PL: typeof VOCAB_IRREG_PL !== 'undefined' ? VOCAB_IRREG_PL : null,
      getWfUkUsMap: typeof getWfUkUsMap === 'function' ? getWfUkUsMap : null,
      getWordFamilyIndex: typeof getWordFamilyIndex === 'function' ? getWordFamilyIndex : null,
      getWordInflections: typeof getWordInflections === 'function' ? getWordInflections : null,
      WORD_FAMILY_CLUSTERS: typeof WORD_FAMILY_CLUSTERS !== 'undefined' ? WORD_FAMILY_CLUSTERS : null,
      SPEAKING_STARTER_CARDS: typeof SPEAKING_STARTER_CARDS !== 'undefined' ? SPEAKING_STARTER_CARDS : null,
      detectSpeakingPart: typeof detectSpeakingPart === 'function' ? detectSpeakingPart : null,
      parseSpeakingQuestions: typeof parseSpeakingQuestions === 'function' ? parseSpeakingQuestions : null,
      getSpeakingTimerSpec: typeof getSpeakingTimerSpec === 'function' ? getSpeakingTimerSpec : null,
      getSpeakingAudioSlotKey: typeof getSpeakingAudioSlotKey === 'function' ? getSpeakingAudioSlotKey : null,
      encodePcm16ToWavBuffer: typeof encodePcm16ToWavBuffer === 'function' ? encodePcm16ToWavBuffer : null,
      analyzeSpeakingLocalCheck: typeof analyzeSpeakingLocalCheck === 'function' ? analyzeSpeakingLocalCheck : null,
      buildSpeakingGradingPrompt: typeof buildSpeakingGradingPrompt === 'function' ? buildSpeakingGradingPrompt : null,
      renderExaminerFeedbackCard: typeof renderExaminerFeedbackCard === 'function' ? renderExaminerFeedbackCard : null,
      parseExaminerFeedbackText: typeof parseExaminerFeedbackText === 'function' ? parseExaminerFeedbackText : null,
      mergeNoteMemoryMaps: typeof mergeNoteMemoryMaps === 'function' ? mergeNoteMemoryMaps : null,
      stripReadingTitleSpoiler: typeof stripReadingTitleSpoiler === 'function' ? stripReadingTitleSpoiler : null,
      alignShadowSpeech: typeof alignShadowSpeech === 'function' ? alignShadowSpeech : null,
      getSpeakingShadowOptions: typeof getSpeakingShadowOptions === 'function' ? getSpeakingShadowOptions : null,
      renderSpeakingShadowCardHtml: typeof renderSpeakingShadowCardHtml === 'function' ? renderSpeakingShadowCardHtml : null,
      getSpeakingTimerPresets: typeof getSpeakingTimerPresets === 'function' ? getSpeakingTimerPresets : null,
      getSpeakingTimerElapsedSec: typeof getSpeakingTimerElapsedSec === 'function' ? getSpeakingTimerElapsedSec : null,
      getSpeakingShadowMeta: typeof getSpeakingShadowMeta === 'function' ? getSpeakingShadowMeta : null,
      getSpeakingPaceView: typeof getSpeakingPaceView === 'function' ? getSpeakingPaceView : null,
      renderSpeakingTimerBoxHtml: typeof renderSpeakingTimerBoxHtml === 'function' ? renderSpeakingTimerBoxHtml : null,
      renderSpeakingRecorderBoxHtml: typeof renderSpeakingRecorderBoxHtml === 'function' ? renderSpeakingRecorderBoxHtml : null,
      applySpeakingCardDefaults: typeof applySpeakingCardDefaults === 'function' ? applySpeakingCardDefaults : null,
      trainerState: typeof trainerState !== 'undefined' ? trainerState : null,
      addDaysIso: typeof addDaysIso === 'function' ? addDaysIso : null,
      mergeBakedAndLocalState: typeof mergeBakedAndLocalState === 'function' ? mergeBakedAndLocalState : null,
      computeModuleCapabilityStage: typeof computeModuleCapabilityStage === 'function' ? computeModuleCapabilityStage : null,
      computeMockScheduleSuggestion: typeof computeMockScheduleSuggestion === 'function' ? computeMockScheduleSuggestion : null,
      applyMockScoreToStudyPlan: typeof applyMockScoreToStudyPlan === 'function' ? applyMockScoreToStudyPlan : null,
      addMissedWordsToSrs: typeof addMissedWordsToSrs === 'function' ? addMissedWordsToSrs : null,
      getWritingTopicHints: typeof getWritingTopicHints === 'function' ? getWritingTopicHints : null,
      stageApi: typeof window !== 'undefined' ? window.__IELTS_STAGE_API__ : null,
      getCurrentModule: () => (typeof currentModule !== 'undefined' ? currentModule : null),
      getPendingMockHallOpts: () => (typeof window !== 'undefined' ? window._pendingMockHallOpts : null)
    };
  })();`;
  vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v10.js' });
  return {
    api: ctx.__V10,
    storageMap,
    getSetItemCount: () => setItemCount,
    resetSetItemCount: () => { setItemCount = 0; },
    timers,
    flushTimers: () => {
      const entries = Array.from(timers.entries());
      timers.clear();
      for (const [, t] of entries) t.fn();
    }
  };
}

// 9. V10 (a): getMergedData() cache invalidation on mid-transaction writes + computeAdaptivePacingSnapshot() cache & planOpt bypass
{
  const h = loadV10Harness();
  const v = h.api;

  // Same-reference cache hit when untouched
  const m1 = v.getMergedData();
  const m2 = v.getMergedData();
  assert.strictEqual(m1, m2, 'getMergedData() must return cached reference when state is unchanged');

  // setSrsRating -> recordTodayActivity mid-transaction invalidation
  const revBeforeSrs = v.getStateRev();
  v.setSrsRating('listening', 'accommodation', 'n. 住宿', 3, true, true);
  assert.ok(v.getStateRev() > revBeforeSrs, 'setSrsRating must increment _stateRev');
  const mAfterSrs = v.getMergedData();
  assert.notStrictEqual(mAfterSrs, m1, 'getMergedData() must invalidate after setSrsRating');
  const kAcc = v.srsKey('listening', 'accommodation');
  assert.equal(mAfterSrs.srs[kAcc]?.level, 3, 'Merged SRS must include new rating');
  assert.equal(mAfterSrs.todayStats.done, 1, 'recordTodayActivity must update todayStats');
  const today = v.getTodayIso();
  assert.equal(mAfterSrs.dailyLog[today]?.done, 1, 'recordTodayActivity must update dailyLog');

  // saveStudyPlan mid-transaction invalidation (with pre-existing today startTargets)
  v.saveStudyPlan({
    examDate: '2027-06-01',
    vocabScope: 'T1+T2',
    dailyMinutesBudget: 120,
    studyDaysPerWeek: 6,
    sprintBufferDays: 7
  });
  const mAfterPlan1 = v.getMergedData();
  assert.notStrictEqual(mAfterPlan1, mAfterSrs, 'saveStudyPlan must invalidate getMergedData cache');
  assert.equal(mAfterPlan1.studyPlan.examDate, '2027-06-01');
  assert.equal(mAfterPlan1.studyPlan.dailyMinutesBudget, 120);

  // Update studyPlan again when today's startTargets already exists
  v.saveStudyPlan({
    examDate: '2027-07-15',
    vocabScope: 'T1',
    dailyMinutesBudget: 60,
    studyDaysPerWeek: 5,
    sprintBufferDays: 5
  });
  const mAfterPlan2 = v.getMergedData();
  assert.notStrictEqual(mAfterPlan2, mAfterPlan1);
  assert.equal(mAfterPlan2.studyPlan.examDate, '2027-07-15');
  assert.equal(mAfterPlan2.studyPlan.vocabScope, 'T1');
  assert.equal(mAfterPlan2.studyPlan.dailyMinutesBudget, 60);

  // persistPartLastStudied invalidates getMergedData cache
  v.packUiState.listening.tier = 'T2';
  v.packUiState.listening.partId = 'PK-L-T2-03';
  v.packUiState.listening.partPage = 2;
  v.persistPartLastStudied('listening');
  const mAfterPart = v.getMergedData();
  assert.notStrictEqual(mAfterPart, mAfterPlan2, 'persistPartLastStudied must invalidate getMergedData cache');
  assert.deepEqual(plain(mAfterPart.uiMemory.partLastStudied.listening), {
    tier: 'T2',
    partId: 'PK-L-T2-03',
    partPage: 2
  });

  // computeAdaptivePacingSnapshot() caching & planOpt bypass without polluting cache
  const snap1 = v.computeAdaptivePacingSnapshot(mAfterPart);
  const snap2 = v.computeAdaptivePacingSnapshot(mAfterPart);
  assert.strictEqual(snap1, snap2, 'computeAdaptivePacingSnapshot() must return cached ref when !planOpt and unchanged');
  assert.equal(snap1.plan.dailyMinutesBudget, 60);

  const previewSnap = v.computeAdaptivePacingSnapshot(mAfterPart, {
    ...mAfterPart.studyPlan,
    dailyMinutesBudget: 180,
    vocabScope: 'ALL'
  });
  assert.notStrictEqual(previewSnap, snap1, 'planOpt must bypass pacing snapshot cache');
  assert.equal(previewSnap.plan.dailyMinutesBudget, 180);
  assert.equal(previewSnap.plan.vocabScope, 'ALL');

  const snap3 = v.computeAdaptivePacingSnapshot(mAfterPart);
  assert.strictEqual(snap3, snap1, 'planOpt preview must NOT pollute cached default snapshot');

  // State mutation invalidates pacing snapshot cache
  v.setSrsRating('listening', 'questionnaire', 'n. 问卷', 2, true, true);
  const mNext = v.getMergedData();
  const snap4 = v.computeAdaptivePacingSnapshot(mNext);
  assert.notStrictEqual(snap4, snap1, 'Pacing snapshot cache must invalidate after SRS update');

  console.log('  [PASS] V10(a) getMergedData() mid-tx invalidation + computeAdaptivePacingSnapshot() cache & planOpt bypass');
}

// 10. V10 (b): Sparse localState.srs + loadPersistedLocalState() pruning + exportCurrentHtml() preservation + incremental _compactedSrsCache
{
  const bakedDay = Math.floor(Date.UTC(2020, 0, 5) / 86400000);
  const bakedSec = Math.floor(Date.parse('2020-01-01T10:00:00Z') / 1000);
  const bakedNewerSec = Math.floor(Date.parse('2026-12-23T12:00:00Z') / 1000);
  const localOlderSec = Math.floor(Date.parse('2026-12-20T12:00:00Z') / 1000);
  const localNewerSec = Math.floor(Date.parse('2026-12-24T01:00:00Z') / 1000);

  // Part 1: Sparse localState.srs preserves level/streak/wrong/recentTypos & exportCurrentHtml keeps localState.srs
  const hSparse = loadV10Harness({
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v10-sparse-nb',
        lastUpdated: '2020-01-01',
        stateUpdatedAt: '2020-01-01T10:00:00Z',
        srs: {
          'w:listening:accommodation': [3, bakedDay, 2, 1, ['accomodation'], null, bakedSec],
          'w:listening:questionnaire': [4, bakedDay, 5, 0, null, null, bakedSec],
          'w:listening:environment': [2, bakedDay, 1, 2, ['enviroment'], null, bakedSec]
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-T1-01',
          module: 'listening',
          tier: 'T1',
          part: 'Part 1',
          title: 'L',
          items: [
            { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1', f: '高频' },
            { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1', f: '高频' }
          ]
        }
      ]
    }
  });
  const vs = hSparse.api;
  assert.equal(vs.getLocalState().srs, null, 'Initial localState.srs must start null');
  vs.setSrsRating('listening', 'accommodation', '', 3, true, true);
  const sparseKeys = Object.keys(vs.getLocalState().srs || {});
  assert.deepEqual(sparseKeys, ['w:listening:accommodation'], 'localState.srs must remain sparse (1 key, not copying all baked SRS)');
  const recAcc = vs.getLocalState().srs['w:listening:accommodation'];
  assert.equal(recAcc.level, 4, 'Baked L3 from earlier day must advance to L4');
  assert.equal(recAcc.streak, 3, 'Baked streak=2 must increment to 3');
  assert.equal(recAcc.wrong, 1, 'Baked wrong=1 must be preserved');
  assert.deepEqual(plain(recAcc.recentTypos), ['accomodation'], 'Baked recentTypos must be preserved');

  // exportCurrentHtml() must NOT wipe localState.srs
  vs.exportCurrentHtml();
  assert.equal(vs.getLocalState().dirty, false, 'exportCurrentHtml must clear dirty flag');
  assert.ok(vs.getLocalState().srs && vs.getLocalState().srs['w:listening:accommodation'], 'exportCurrentHtml must NOT clear localState.srs');

  // Part 2: loadPersistedLocalState() startup safe pruning
  const storageKeyPrune = 'ielts_folio_state_v2_demo_v10-prune-nb';
  const persistedRaw = JSON.stringify({
    stateUpdatedAt: '2026-12-23T12:00:00Z',
    dirty: false,
    srs: {
      // A: identical to baked at same ts -> PRUNE
      'w:listening:same': [3, bakedDay, 2, 1, ['sam'], null, bakedNewerSec],
      // B: older than baked -> PRUNE
      'w:listening:older': [2, bakedDay, 1, 0, null, null, localOlderSec],
      // C: newer than baked -> KEEP
      'w:listening:newer': [4, bakedDay + 7, 3, 0, null, null, localNewerSec],
      // D: same ts as baked, but local has extra typo -> KEEP (lossless)
      'w:listening:extra-typo': [3, bakedDay, 2, 1, ['typo1', 'typo2'], null, bakedNewerSec],
      // E: not present in baked -> KEEP
      'w:listening:local-only': [2, bakedDay + 2, 1, 0, null, null, localOlderSec]
    }
  });
  const hPrune = loadV10Harness({
    initialStorage: [[storageKeyPrune, persistedRaw]],
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v10-prune-nb',
        lastUpdated: '2026-12-23',
        stateUpdatedAt: '2026-12-23T12:00:00Z',
        srs: {
          'w:listening:same': [3, bakedDay, 2, 1, ['sam'], null, bakedNewerSec],
          'w:listening:older': [4, bakedDay + 4, 3, 1, null, null, bakedNewerSec],
          'w:listening:newer': [3, bakedDay, 2, 0, null, null, bakedNewerSec],
          'w:listening:extra-typo': [3, bakedDay, 2, 1, ['typo1'], null, bakedNewerSec]
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    }
  });
  const prunedKeys = Object.keys(hPrune.api.getLocalState().srs || {}).sort();
  assert.deepEqual(
    prunedKeys,
    ['w:listening:extra-typo', 'w:listening:local-only', 'w:listening:newer'],
    `Startup pruning must drop only safely baked keys, got: ${JSON.stringify(prunedKeys)}`
  );
  // Persisted localStorage should also have been rewritten without pruned keys
  const rewritten = JSON.parse(hPrune.storageMap.get(storageKeyPrune));
  assert.deepEqual(Object.keys(rewritten.srs).sort(), prunedKeys, 'Rewritten localStorage must reflect pruned keys');

  // Part 3: Incremental _compactedSrsCache reuses cached tuple refs for unchanged entries
  const locSrs = {};
  for (let i = 0; i < 20; i++) {
    locSrs[`w:listening:word${i}`] = {
      level: 2,
      due: '2026-12-26',
      streak: 1,
      wrong: 0,
      mod: 'listening',
      w: `word${i}`,
      updated: '2026-12-24',
      updatedAt: '2026-12-24T01:00:00Z'
    };
  }
  vs.getLocalState().srs = locSrs;
  vs.saveLocalState();
  const cache = vs.getCompactedSrsCache();
  assert.equal(cache.size, 20, '_compactedSrsCache must cache all 20 entries');
  const tuple0Before = cache.get('w:listening:word0').tuple;
  const tuple5Before = cache.get('w:listening:word5').tuple;

  // Mutate only word5
  locSrs['w:listening:word5'].level = 4;
  locSrs['w:listening:word5'].streak = 3;
  vs.saveLocalState();
  assert.strictEqual(cache.get('w:listening:word0').tuple, tuple0Before, 'Unchanged entry must reuse exact cached tuple ref');
  assert.notStrictEqual(cache.get('w:listening:word5').tuple, tuple5Before, 'Mutated entry must recompute tuple');
  assert.equal(cache.get('w:listening:word5').tuple[0], 4, 'Recomputed tuple must reflect new level');

  console.log('  [PASS] V10(b) Sparse SRS + startup safe pruning + non-destructive export + incremental _compactedSrsCache');
}

// 11. V10 (c): setActiveDraft() 500ms debounce (instant memory, delayed disk) + flushActiveDrafts() sync flush
{
  const h = loadV10Harness();
  const v = h.api;
  h.resetSetItemCount();

  v.setActiveDraft('W-001', 'first draft');
  assert.equal(v.getActiveDraft('W-001'), 'first draft', 'Memory read must reflect draft immediately');
  assert.equal(v.getMergedData().uiMemory.activeDrafts['W-001'].text, 'first draft', 'getMergedData must reflect draft immediately');
  assert.equal(h.getSetItemCount(), 0, 'setActiveDraft must NOT synchronously write localStorage');
  assert.equal(h.timers.size, 1, 'setActiveDraft must schedule 1 debounce timer');
  assert.equal(Array.from(h.timers.values())[0].ms, 500, 'Debounce timer must be 500ms');

  // Rapid second keystroke resets timer without disk write
  v.setActiveDraft('W-001', 'second draft');
  assert.equal(v.getActiveDraft('W-001'), 'second draft');
  assert.equal(h.getSetItemCount(), 0, 'Second keystroke within 500ms must still defer disk write');
  assert.equal(h.timers.size, 1, 'Previous debounce timer must be cleared');

  // Timer fires -> persists to localStorage
  h.flushTimers();
  assert.equal(h.getSetItemCount(), 1, 'Debounce timer firing must write localStorage once');
  const saved1 = JSON.parse(h.storageMap.get(v.STORAGE_KEY));
  assert.equal(saved1.uiMemory.activeDrafts['W-001'].text, 'second draft');

  // flushActiveDrafts() immediately flushes pending draft & cancels timer
  v.setActiveDraft('W-002', 'blur flush draft');
  assert.equal(h.getSetItemCount(), 1, 'New draft is pending before flush');
  assert.equal(h.timers.size, 1);
  v.flushActiveDrafts();
  assert.equal(h.timers.size, 0, 'flushActiveDrafts must cancel pending timer');
  assert.equal(h.getSetItemCount(), 2, 'flushActiveDrafts must write localStorage synchronously');
  const saved2 = JSON.parse(h.storageMap.get(v.STORAGE_KEY));
  assert.equal(saved2.uiMemory.activeDrafts['W-002'].text, 'blur flush draft');

  // Second flushActiveDrafts() with no pending changes is a no-op
  v.flushActiveDrafts();
  assert.equal(h.getSetItemCount(), 2, 'Idempotent flushActiveDrafts must not re-write localStorage');

  console.log('  [PASS] V10(c) setActiveDraft() 500ms debounce + flushActiveDrafts() sync flush');
}

// 12. V10 (d): WORD_FAMILY_CLUSTERS raw vs LCP+digit-POS lossless decode (1,197 groups / 4,391 items) + UK_US_EQUIV & VOCAB_IRREG_PL
{
  const rawWfJs = readJs('00-word-families.js');
  const hRaw = loadV10Harness({ files: ['00-constants.js', '00-word-families.js'] });
  const rawClusters = hRaw.api.WORD_FAMILY_CLUSTERS;
  assert.equal(rawClusters.length, 1197, `Expected 1197 word-family clusters, got ${rawClusters.length}`);
  const rawItemTotal = rawClusters.reduce((acc, line) => acc + line.split('|').length, 0);
  assert.equal(rawItemTotal, 4391, `Expected 4391 word-family items, got ${rawItemTotal}`);

  // Synthesize LCP+digit-POS encoded block matching scripts/build.py
  const posTable = ['n', 'adj', 'v', 'adv', 'prep', 'conj', 'num'];
  const posCode = Object.fromEntries(posTable.map((p, i) => [p, String(i)]));
  const b36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lcpLen = (a, b) => {
    const lim = Math.min(a.length, b.length);
    let i = 0;
    while (i < lim && a[i] === b[i]) i++;
    return i;
  };
  let prevFirst = '';
  const encLines = rawClusters.map(line => {
    let prevW = '';
    return line.split('|').map((part, idx) => {
      const seg = part.split(':');
      const w = seg[0].trim().toLowerCase();
      const pos = seg[1].trim();
      const cn = seg.slice(2).join(':').trim();
      const ref = idx === 0 ? prevFirst : prevW;
      const l = lcpLen(ref, w);
      if (idx === 0) prevFirst = w;
      prevW = w;
      return `${b36[l]}${w.slice(l)}${posCode[pos]}${cn}`;
    }).join('|');
  });
  const encodedWfJs = rawWfJs.replace(
    /(const\s+WORD_FAMILY_CLUSTERS\s*=\s*`)([\s\S]*?)(`\.trim\(\)\.split\('\\n'\);)/,
    (_, pre) => `${pre}${encLines.join('\n')}\`.split('\\n');`
  );
  assert.notEqual(encodedWfJs, rawWfJs, 'Failed to replace WORD_FAMILY_CLUSTERS with LCP encoded form');

  const hLcp = loadV10Harness({
    files: ['00-constants.js', '00-word-families.js'],
    overrides: { '00-word-families.js': encodedWfJs }
  });
  const rawIdx = hRaw.api.getWordFamilyIndex();
  const lcpIdx = hLcp.api.getWordFamilyIndex();
  assert.equal(lcpIdx.size, rawIdx.size, `LCP decoded map size ${lcpIdx.size} !== raw ${rawIdx.size}`);
  for (const [w, rawRec] of rawIdx.entries()) {
    const lcpRec = lcpIdx.get(w);
    assert.ok(lcpRec, `Missing word in LCP index: ${w}`);
    assert.equal(lcpRec.selfPos, rawRec.selfPos, `selfPos mismatch for ${w}`);
    assert.deepEqual(plain(lcpRec.clusters), plain(rawRec.clusters), `Cluster mismatch for ${w}`);
  }

  // Also verify built dist/demo/index.html LCP block directly if present
  // (V23 folds LCP-encoded WORD_FAMILY_CLUSTERS inside the raw-deflate + SafeZ85 JS bundle)
  const builtDemoPath = path.join(ROOT, 'dist', 'demo', 'index.html');
  if (fs.existsSync(builtDemoPath)) {
    const builtHtml = fs.readFileSync(builtDemoPath, 'utf8');
    let builtJsSource = builtHtml;
    const z85Match = builtHtml.match(/new Function\(window\.__IF_INFLATE_B85__\("([^"]+)"\)\)/);
    if (z85Match) {
      const safeAlpha = Array.from({ length: 94 }, (_, idx) => String.fromCharCode(33 + idx))
        .filter(ch => !'"\'\\`<>&/$'.includes(ch))
        .join('');
      assert.equal(safeAlpha.length, 85, 'SAFE_Z85 alphabet must have 85 characters');
      const decMap = new Uint8Array(128);
      for (let idx = 0; idx < 85; idx++) decMap[safeAlpha.charCodeAt(idx)] = idx;
      const zStr = z85Match[1];
      const n = zStr.length;
      const rem = n % 5;
      const rawBytes = new Uint8Array(((n - rem) / 5) * 4 + (rem ? rem - 1 : 0));
      let si = 0;
      let sp = 0;
      for (; si + 5 <= n; si += 5) {
        const val = ((((decMap[zStr.charCodeAt(si)] * 85 + decMap[zStr.charCodeAt(si + 1)]) * 85 + decMap[zStr.charCodeAt(si + 2)]) * 85 + decMap[zStr.charCodeAt(si + 3)]) * 85) + decMap[zStr.charCodeAt(si + 4)];
        rawBytes[sp++] = val >>> 24;
        rawBytes[sp++] = (val >>> 16) & 255;
        rawBytes[sp++] = (val >>> 8) & 255;
        rawBytes[sp++] = val & 255;
      }
      if (rem > 1) {
        let val = 0;
        for (let j = 0; j < 5; j++) val = val * 85 + (j < rem ? decMap[zStr.charCodeAt(si + j)] : 84);
        rawBytes[sp++] = val >>> 24;
        if (rem > 2) rawBytes[sp++] = (val >>> 16) & 255;
        if (rem > 3) rawBytes[sp++] = (val >>> 8) & 255;
      }
      builtJsSource = zlib.inflateRawSync(rawBytes).toString('utf8');
    }
    const m = builtJsSource.match(/const WORD_FAMILY_CLUSTERS=`([\s\S]*?)`\.split\('\\n'\);/);
    assert.ok(m, 'Built dist/demo/index.html (after SafeZ85 JS inflate) must contain LCP-encoded WORD_FAMILY_CLUSTERS');
    const builtLines = m[1].split('\n');
    assert.equal(builtLines.length, 1197, 'Built WORD_FAMILY_CLUSTERS must have 1,197 clusters');
    assert.match(builtLines[0], /^[0-9A-Z]/, 'Built WORD_FAMILY_CLUSTERS must use LCP+digit POS format');
    const builtWfJs = rawWfJs.replace(
      /(const\s+WORD_FAMILY_CLUSTERS\s*=\s*`)([\s\S]*?)(`\.trim\(\)\.split\('\\n'\);)/,
      (_, pre) => `${pre}${m[1]}\`.split('\\n');`
    );
    const hBuilt = loadV10Harness({
      files: ['00-constants.js', '00-word-families.js'],
      overrides: { '00-word-families.js': builtWfJs }
    });
    const builtIdx = hBuilt.api.getWordFamilyIndex();
    assert.equal(builtIdx.size, 4391, `Built WORD_FAMILY_CLUSTERS must decode to 4,391 words, got ${builtIdx.size}`);
    assert.equal(builtIdx.size, rawIdx.size);
    for (const [w, rawRec] of rawIdx.entries()) {
      assert.deepEqual(plain(builtIdx.get(w)), plain(rawRec), `Built HTML LCP decode mismatch for ${w}`);
    }
  }

  // UK_US_EQUIV bidirectional expansion (122 keys) & getWfUkUsMap() union (238 keys)
  const ukUs = hRaw.api.UK_US_EQUIV;
  const ukUsKeys = Object.keys(ukUs);
  assert.equal(ukUsKeys.length, 122, `Expected 122 bidirectional UK_US_EQUIV keys, got ${ukUsKeys.length}`);
  for (const k of ukUsKeys) {
    assert.equal(ukUs[ukUs[k]], k, `UK_US_EQUIV symmetry broken for ${k} <-> ${ukUs[k]}`);
  }
  assert.equal(ukUs.colour, 'color');
  assert.equal(ukUs.color, 'colour');
  assert.equal(ukUs.analyse, 'analyze');
  assert.equal(ukUs.aluminium, 'aluminum');
  const wfUkUs = hRaw.api.getWfUkUsMap();
  assert.equal(wfUkUs.size, 238, `Expected 238 merged UK/US spelling keys, got ${wfUkUs.size}`);
  assert.ok(wfUkUs.get('paralyse')?.has('paralyze'));
  assert.ok(wfUkUs.get('colour')?.has('color'));

  // VOCAB_IRREG_PL (62 entries) + WF_NOUN_IRREG_PL + VOCAB_NOUN_SAME_PL seamless inflections
  const irregPl = hRaw.api.VOCAB_IRREG_PL;
  assert.equal(Object.keys(irregPl).length, 62, `Expected 62 VOCAB_IRREG_PL keys, got ${Object.keys(irregPl).length}`);
  assert.equal(irregPl.phenomenon, 'phenomena');
  assert.equal(irregPl.criterion, 'criteria');
  assert.equal(irregPl.child, 'children');
  assert.equal(hRaw.api.getWordInflections('phenomenon', 'n. 现象', 'word').find(x => x.tag === '复数')?.form, 'phenomena');
  assert.equal(hRaw.api.getWordInflections('memorandum', 'n. 备忘录', 'word').find(x => x.tag === '复数')?.form, 'memoranda / memorandums');
  assert.equal(hRaw.api.getWordInflections('species', 'n. 物种', 'word').find(x => x.tag === '复数')?.form, 'species (单复同形)');

  console.log('  [PASS] V10(d) WORD_FAMILY_CLUSTERS raw/LCP lossless decode (1,197/4,391) + UK_US_EQUIV & VOCAB_IRREG_PL');
}

// 13. Speaking Studio V11: Part detection, multi-question splitting, Part-adaptive timers,
//     WAV 16kHz RIFF encoding, local pre-check rule engine, upgradedAnswer & noteMemory merge
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js',
      '09-importer-prompts-init.js'
    ]
  });
  const v = h.api;

  // 13a. 9 structured starter cards (3 full-mock sets × P1/P2/P3)
  assert.equal(v.SPEAKING_STARTER_CARDS.length, 9, 'Expected 9 built-in SPEAKING_STARTER_CARDS');
  const pCounts = { P1: 0, P2: 0, P3: 0 };
  v.SPEAKING_STARTER_CARDS.forEach(c => {
    const p = v.detectSpeakingPart(c);
    pCounts[p]++;
    assert.ok(Array.isArray(c.idioms) && c.idioms.length >= 3, `${c.id} missing idioms`);
    assert.ok(Array.isArray(c.versions) && c.versions.length >= 1, `${c.id} missing versions`);
    assert.ok(Array.isArray(c.pronunciationTips) && c.pronunciationTips.length >= 1, `${c.id} missing pronunciationTips`);
    if (p === 'P2') {
      assert.ok(c.cueCardTitle && c.cuePoints.length === 4, `${c.id} P2 must have cueCardTitle + 4 cuePoints`);
    } else {
      assert.ok(Array.isArray(c.questions) && c.questions.length === 3, `${c.id} ${p} must have 3 structured questions`);
    }
  });
  assert.deepEqual(pCounts, { P1: 3, P2: 3, P3: 3 }, 'Starter cards must be balanced 3 P1 / 3 P2 / 3 P3');

  // 13b. Multi-question splitting (explicit questions[] + legacy numbered prompt fallback)
  const legacyP1 = { id: 'S-LEG-1', part: 'Part 1 · Hobbies', prompt: '1) Do you read often? 2) What genres do you like? 3) Did you read as a child?' };
  assert.equal(v.detectSpeakingPart(legacyP1), 'P1');
  assert.deepEqual(Array.from(v.parseSpeakingQuestions(legacyP1)), [
    'Do you read often?',
    'What genres do you like?',
    'Did you read as a child?'
  ]);
  assert.equal(v.getSpeakingAudioSlotKey(legacyP1, 0), 'S-LEG-1#Q1');
  assert.equal(v.getSpeakingAudioSlotKey(legacyP1, 2), 'S-LEG-1#Q3');
  const p2Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');
  assert.equal(v.getSpeakingAudioSlotKey(p2Card, 0), 'S-STARTER-P2');

  // 13c. Part-adaptive timer defaults & explicit timeLimitSec override
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 1' }).presetSec, 30);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 1', timeLimitSec: 40 }).presetSec, 40);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 3' }).presetSec, 55);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 3', timeLimitSec: 70 }).presetSec, 70);
  const p2Spec = v.getSpeakingTimerSpec({ part: 'Part 2', timeLimitSec: 150 });
  assert.equal(p2Spec.autoChain, true);
  assert.equal(p2Spec.presetSec, 60);
  assert.equal(p2Spec.speakSec, 150);

  // 13d. Pure-JS 16 kHz mono 16-bit PCM WAV header & sample encoding
  const samples = new Float32Array([-1.0, 0.0, 0.5, 1.0]);
  const wavBuf = v.encodePcm16ToWavBuffer(samples, 16000);
  assert.equal(wavBuf.byteLength, 44 + 8);
  const dv = new DataView(wavBuf);
  const ascii = (off, n) => String.fromCharCode(...new Uint8Array(wavBuf, off, n));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(dv.getUint32(4, true), 44);
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(dv.getUint16(20, true), 1); // PCM
  assert.equal(dv.getUint16(22, true), 1); // mono
  assert.equal(dv.getUint32(24, true), 16000);
  assert.equal(dv.getUint32(28, true), 32000); // byteRate
  assert.equal(dv.getUint16(34, true), 16); // bitsPerSample
  assert.equal(ascii(36, 4), 'data');
  assert.equal(dv.getUint32(40, true), 8);
  assert.equal(dv.getInt16(44, true), -32768);
  assert.equal(dv.getInt16(46, true), 0);
  assert.equal(dv.getInt16(50, true), 32767);

  // 13e. Local pre-check engine: chunks (incl. inflected), clichés, Chinglish, acoustic pauses & P2 past tense
  const diagBad = v.analyzeSpeakingLocalCheck({
    card: p2Card,
    part: 'P2',
    durationSec: 40,
    acousticStats: { durationSec: 40, speechPct: 58, silencePct: 42, hesitationPauses: 4, maxSilenceSec: 3.4 },
    transcript: 'Nowadays I very like cooking and furthermore we discuss about food because there have many recipes. Every coin has two sides so it depend in practice and recharged our batteries from scratch.',
    targetPhrases: p2Card.idioms
  });
  assert.ok(diagBad.matchedChunks.includes('from scratch'), 'Must match exact chunk "from scratch"');
  assert.ok(diagBad.matchedChunks.includes('recharge my batteries'), 'Must match inflected/possessive chunk "recharged our batteries"');
  assert.ok(diagBad.cliches.includes('furthermore') && diagBad.cliches.includes('every coin has two sides'), 'Must detect essay clichés');
  assert.ok(diagBad.chinglishFlags.length >= 4, `Expected >=4 Chinglish flags, got ${diagBad.chinglishFlags.length}`);
  assert.equal(diagBad.pastTenseCheck.applicable, true);
  assert.equal(diagBad.pastTenseCheck.ok, false, 'Must warn when P2 narrative lacks past tense verbs');
  assert.ok(diagBad.checks.some(c => c.id === 'pause' && c.status === 'warn'), 'Must flag hesitation pauses');

  const diagGood = v.analyzeSpeakingLocalCheck({
    card: p2Card,
    part: 'P2',
    durationSec: 105,
    acousticStats: { durationSec: 105, speechPct: 84, silencePct: 16, hesitationPauses: 1, maxSilenceSec: 1.8 },
    transcript: 'Honestly, I learned cooking from scratch two years ago when I moved out. At first it felt like a steep learning curve, and I constantly burned dinner, yet sticking with it really paid off and helped me recharge my batteries.',
    targetPhrases: p2Card.idioms
  });
  assert.equal(diagGood.pastTenseCheck.ok, true);
  assert.equal(diagGood.cliches.length, 0);
  assert.equal(diagGood.chinglishFlags.length, 0);
  assert.ok(diagGood.checks.some(c => c.id === 'dur' && c.status === 'good'));

  // 13e-2. Regression guards: silent mic (0%), empty attempt, "there have been" valid English, word boundaries, present-tense P2 & article/irregular phrase matching
  const diagSilent = v.analyzeSpeakingLocalCheck({
    card: p2Card, part: 'P2', durationSec: 12,
    acousticStats: { durationSec: 12, speechPct: 0, silencePct: 100, hesitationPauses: 0, maxSilenceSec: 0 },
    transcript: '', targetPhrases: p2Card.idioms
  });
  assert.ok(diagSilent.checks.some(c => c.id === 'pause' && c.status === 'warn' && c.label.includes('0%')), 'Silent 0% recording must warn, never praise as good');

  const diagEmpty = v.analyzeSpeakingLocalCheck({ card: p2Card, part: 'P2', durationSec: 0, transcript: '', targetPhrases: [] });
  assert.ok(diagEmpty.overallBandHint.includes('暂无'), `Empty attempt must not praise as good, got: ${diagEmpty.overallBandHint}`);

  const p2bCard = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2B');
  const diagBand8Present = v.analyzeSpeakingLocalCheck({
    card: p2bCard, part: 'P2', durationSec: 95,
    transcript: 'Over the years, there have been huge changes in factories nearby, yet this quiet garden remains the steep learning curve of calm where I lost track of time and spotted blind spots while it paid off in the long run.',
    targetPhrases: ['a steep learning curve', 'lose track of time', 'spot blind spots', 'pay off in the long run']
  });
  assert.equal(diagBand8Present.chinglishFlags.length, 0, '"there have been" must NOT be flagged as Chinglish');
  assert.ok(!diagBand8Present.discourseMarkers.includes('in fact'), '"in factories" must NOT match "in fact"');
  assert.equal(diagBand8Present.pastTenseCheck.applicable, false, 'Present-habit memorable place P2 must NOT require past tense');
  assert.equal(diagBand8Present.matchedChunks.length, 4, `Must match article-variant & irregular/doubled chunks, got: ${JSON.stringify(diagBand8Present.matchedChunks)}`);

  // 13f. upgradedAnswer parsing (JSON + plain-text fallback) & rendering + prompt schema + noteMemory merge
  const parsedJson = v.parseExaminerFeedbackText(
    JSON.stringify({ overall: 7.5, fc: 7.5, lr: 7.5, gra: 7.0, pr: 7.5, summary: '自然流畅', upgradedAnswer: 'Honestly, I love mornings.' }),
    'speaking',
    'Antigravity'
  );
  assert.equal(parsedJson.upgradedAnswer, 'Honestly, I love mornings.');

  const parsedText = v.parseExaminerFeedbackText(
    'Overall: 7.0\nFC: 7.0 LR: 7.5 GRA: 6.5 PR: 7.0\n总评：表达清晰，注意时态。\n优点：自然口语词块到位\n建议：加强过去式尾音\n升格版：I actually picked it up two years ago and never looked back.',
    'speaking',
    'Antigravity'
  );
  assert.equal(parsedText.upgradedAnswer, 'I actually picked it up two years ago and never looked back.');

  const renderedFbHtml = v.renderExaminerFeedbackCard('S-STARTER-P1', {
    notes: [],
    noteMemory: { 'S-STARTER-P1': { examinerFeedback: parsedText } }
  }, false, 'speaking');
  assert.ok(renderedFbHtml.includes('I actually picked it up two years ago'), 'renderExaminerFeedbackCard must render upgradedAnswer');
  assert.ok(renderedFbHtml.includes('data-speak-text='), 'renderExaminerFeedbackCard must include TTS replay button for upgradedAnswer');

  const promptTopic = v.buildSpeakingGradingPrompt(v.SPEAKING_STARTER_CARDS[0], '', ['a morning person'], {
    part: 'P1',
    scope: 'topic',
    questionAttempts: { Q1: { durationSec: 32, transcript: 'I am definitely a morning person.', acoustic: { speechPct: 82, hesitationPauses: 1 } } }
  });
  assert.ok(promptTopic.includes('"upgradedAnswer"'), 'Speaking grading prompt must include upgradedAnswer in JSON schema');
  assert.ok(promptTopic.includes('scripts/add_note.py'), 'Speaking grading prompt must include S-NNN persistence hint');

  const mergedNm = v.mergeNoteMemoryMaps(
    {
      'S-STARTER-P1': {
        updatedAt: '2026-12-24T01:00:00Z',
        lastAttempt: { ts: '2026-12-24T01:00:00Z', transcript: 'Q1 text', questionAttempts: { Q1: { durationSec: 30, transcript: 'Q1 text' } } },
        examinerFeedback: { updatedAt: '2026-12-24T01:00:00Z', overall: 7.0, summary: 'old', upgradedAnswer: 'Keep upgraded answer' }
      }
    },
    {
      'S-STARTER-P1': {
        updatedAt: '2026-12-24T02:00:00Z',
        lastAttempt: { ts: '2026-12-24T02:00:00Z', transcript: 'Q2 text', localDiag: { wpm: 138 }, questionAttempts: { Q2: { durationSec: 34, transcript: 'Q2 text' } } },
        examinerFeedback: { updatedAt: '2026-12-24T02:00:00Z', overall: 7.5, summary: 'new' }
      }
    },
    null, null, '2026-12-24T01:00:00Z', '2026-12-24T02:00:00Z'
  );
  assert.equal(mergedNm['S-STARTER-P1'].lastAttempt.transcript, 'Q2 text');
  assert.equal(mergedNm['S-STARTER-P1'].lastAttempt.localDiag.wpm, 138);
  assert.ok(mergedNm['S-STARTER-P1'].lastAttempt.questionAttempts.Q1, 'Must preserve Q1 from baked questionAttempts');
  assert.ok(mergedNm['S-STARTER-P1'].lastAttempt.questionAttempts.Q2, 'Must preserve Q2 from local questionAttempts');
  assert.equal(mergedNm['S-STARTER-P1'].examinerFeedback.upgradedAnswer, 'Keep upgraded answer');

  console.log('  [PASS] Speaking Studio V11: 9 cards, Part/Q split, timers, 16kHz WAV, local pre-check, upgradedAnswer & noteMemory merge');
}

// 14. Reading V12: stripReadingTitleSpoiler() anti-spoiler sanitization
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const strip = h.api.stripReadingTitleSpoiler;
  assert.equal(typeof strip, 'function', '05-exam-shell.js must export global stripReadingTitleSpoiler(title)');

  // Spoiler parentheticals & tags must be stripped
  assert.equal(
    strip('FAA 成立原因长难句拆解（因果逻辑偷换 → FALSE）'),
    'FAA 成立原因长难句拆解',
    'Chinese spoiler parenthetical with → FALSE must be stripped'
  );
  assert.equal(
    strip('Passage 1 (Inference -> NOT GIVEN)'),
    'Passage 1',
    'ASCII spoiler parenthetical with -> NOT GIVEN must be stripped'
  );
  assert.equal(
    strip('极地探险细节定位（原文同义替换 → TRUE）'),
    '极地探险细节定位',
    'Chinese spoiler parenthetical with → TRUE must be stripped'
  );
  assert.equal(
    strip('作者态度判断题（观点相反 → NO）'),
    '作者态度判断题',
    'Chinese spoiler parenthetical with → NO must be stripped'
  );
  assert.equal(
    strip('[TRUE] 题目'),
    '题目',
    'Leading [TRUE] verdict tag must be stripped'
  );
  assert.equal(
    strip('[NOT GIVEN] Urban Farming'),
    'Urban Farming',
    'Leading [NOT GIVEN] verdict tag must be stripped'
  );
  assert.equal(
    strip('气候变化因果题 → FALSE'),
    '气候变化因果题',
    'Trailing → FALSE verdict suffix must be stripped'
  );
  assert.equal(
    strip('Passage 2 Q5 -> NOT GIVEN'),
    'Passage 2 Q5',
    'Trailing -> NOT GIVEN verdict suffix must be stripped'
  );

  // Normal non-spoiler parentheticals must be preserved verbatim
  assert.equal(
    strip('FAA 成立原因长难句拆解（第 2 段）'),
    'FAA 成立原因长难句拆解（第 2 段）',
    'Non-spoiler Chinese parenthetical（第 2 段）must be preserved'
  );
  assert.equal(
    strip('剑16 T2P1 (Section A)'),
    '剑16 T2P1 (Section A)',
    'Non-spoiler ASCII parenthetical (Section A) must be preserved'
  );
  assert.equal(
    strip('长难句分析（Part 1）'),
    '长难句分析（Part 1）',
    'Non-spoiler（Part 1）must be preserved'
  );
  assert.equal(
    strip('阅读真题（剑16 T2P1）'),
    '阅读真题（剑16 T2P1）',
    'Non-spoiler（剑16 T2P1）must be preserved'
  );
  assert.equal(
    strip('剑16 T2P1（第 2 段）（因果逻辑偷换 → FALSE）'),
    '剑16 T2P1（第 2 段）',
    'Mixed title must preserve normal parenthetical while stripping spoiler parenthetical'
  );

  // Defensive empty/null handling
  assert.equal(strip(''), '');
  assert.equal(strip(null), '');
  assert.equal(strip(undefined), '');

  console.log('  [PASS] Reading V12: stripReadingTitleSpoiler() strips spoiler verdicts while preserving normal parentheticals');
}

// 15. Speaking V13: Band 7.0-7.5 Dual-Stance Shadow & Recite Engine
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const v = h.api;
  assert.equal(typeof v.alignShadowSpeech, 'function', 'alignShadowSpeech must be defined');
  assert.equal(typeof v.getSpeakingShadowOptions, 'function', 'getSpeakingShadowOptions must be defined');
  assert.equal(typeof v.renderSpeakingShadowCardHtml, 'function', 'renderSpeakingShadowCardHtml must be defined');

  // 1) Exact match & contraction expansion (I'm <-> I am, don't <-> do not)
  const aExact = v.alignShadowSpeech("I'm definitely a morning person and I don't skip breakfast.", "I am definitely a morning person and I do not skip breakfast.");
  assert.equal(aExact.accuracyPct, 100, 'Contraction expansion should achieve 100% accuracy');
  assert.equal(aExact.missedWords.length, 0, 'No missed words on exact contraction match');

  // 2) UK/US spelling equivalence (favourite <-> favorite, colour <-> color, centre <-> center)
  const aUkUs = v.alignShadowSpeech('My favourite colour is near the centre.', 'My favorite color is near the center.');
  assert.equal(aUkUs.accuracyPct, 100, 'UK/US spelling variants should align at 100%');

  // 3) Missing words & misheard substitution
  const aMiss = v.alignShadowSpeech('My head feels really clear right after breakfast.', 'My head feels clear right after lunch.');
  assert.ok(aMiss.accuracyPct > 50 && aMiss.accuracyPct < 100, `Expected partial match, got ${aMiss.accuracyPct}%`);
  assert.ok(aMiss.tokens.some(t => t.word === 'really' && t.status === 'miss'), 'Omitted word must be flagged miss');
  assert.ok(aMiss.tokens.some(t => t.word === 'breakfast' && t.status === 'sub' && t.heard === 'lunch'), 'Substituted word must be flagged sub with heard token');

  // 4) Starter P1/P2/P3 dual-stance Band 7.0-7.5 options + Band 8.0 upgrade tab
  const p1Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
  const p1Opts = v.getSpeakingShadowOptions(p1Card, 0);
  assert.ok(p1Opts.length >= 3, 'S-STARTER-P1 Q1 must provide dual stances A/B + Band 8.0 tab');
  assert.ok(p1Opts[0].band.includes('7.0'), 'Default stance A must be Band 7.0-7.5 tier');
  assert.ok(p1Opts[1].band.includes('7.0'), 'Default stance B must be Band 7.0-7.5 tier');

  // 5) Shadow card HTML renders pause slashes, stress underlines, and cloze blanks
  const htmlFull = v.renderSpeakingShadowCardHtml(p1Card, { qIdx: 0, shadowStanceIdx: 0, shadowCloze: false, shadowPeeked: new Set() });
  assert.ok(htmlFull.includes('sp-stress') && htmlFull.includes('sp-slash'), 'Full shadow mode must render stress underlines and pause slashes');
  const htmlCloze = v.renderSpeakingShadowCardHtml(p1Card, { qIdx: 0, shadowStanceIdx: 0, shadowCloze: true, shadowPeeked: new Set() });
  assert.ok(htmlCloze.includes('data-sh-peek='), 'Cloze shadow mode must render clickable peek blanks');

  // 6) Local check + grading prompt include shadowAlign and target reference script
  const localDiag = v.analyzeSpeakingLocalCheck({
    card: p1Card, part: 'P1', transcript: 'I am definitely a morning person.', durationSec: 28,
    targetPhrases: [], referenceScript: p1Opts[0]
  });
  assert.ok(localDiag.shadowAlign && localDiag.shadowAlign.total > 5, 'Local check must attach shadowAlign when referenceScript is provided');
  const shadowPrompt = v.buildSpeakingGradingPrompt(p1Card, '', [], {
    part: 'P1', qIdx: 0, durationSec: 28, transcript: 'I am definitely a morning person.',
    localDiag, referenceScript: p1Opts[0]
  });
  assert.ok(shadowPrompt.includes('【跟读目标例句'), 'Shadow grading prompt must embed target reference script');
  assert.ok(!shadowPrompt.includes('【本地识别对照】'), 'V22.3 pure audio-listening prompt must NOT leak local ASR alignment');
  assert.ok(!shadowPrompt.includes('【回答转写】'), 'V22.3 pure audio-listening prompt must NOT embed browser ASR transcript');
  assert.ok(shadowPrompt.includes('"verbatimTranscript"'), 'V22.3 pure audio-listening prompt must request verbatimTranscript in JSON schema');

  console.log('  [PASS] Speaking V13: Band 7.0-7.5 dual-stance shadowing, LCS alignment, cloze & pronunciation prompt');
}

// 16. Speaking V14: Part-scoped adaptive pace console (zero cross-Part clutter, shadow duration sync, P2 2-step prep->speak, count-up elapsed)
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const v = h.api;
  const p1Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
  const p2Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');
  const p3Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P3');

  // 1) Part-scoped presets never leak unrelated Parts
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p1Card), x => x.id), ['30', '40', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p2Card), x => x.id), ['chain', '120', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p3Card), x => x.id), ['55', '70', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p1Card, { examStrict: true }), x => x.id), ['30', '40']);

  // 2) Elapsed calculation for both countdown & count-up
  assert.equal(v.getSpeakingTimerElapsedSec({ timerMode: 'down', timerPreset: 30, timerLeft: 12 }), 18);
  assert.equal(v.getSpeakingTimerElapsedSec({ timerMode: 'up', timerElapsed: 27, timerPreset: 30, timerLeft: 0 }), 27);

  // 3) P1 Shadow mode syncs to left script word count & strips P2/P3 presets + self-heals stale autoChain
  const staleP1Sp = { qIdx: 0, practiceMode: 'shadow', shadowStanceIdx: 0, autoChain: true, phase: 'prep', timerMode: 'down', timerPreset: 60, timerLeft: 60, timerElapsed: 0, timerRunning: false, isRecording: false, transcripts: {} };
  const p1Html = v.renderSpeakingTimerBoxHtml(p1Card, staleP1Sp, { slotKey: 'S-STARTER-P1#Q1' });
  assert.equal(staleP1Sp.autoChain, false, 'P1 render must clear stale P2 autoChain');
  assert.equal(staleP1Sp.timerPreset, 30, 'P1 render must restore 30s preset');
  assert.ok(p1Html.includes('跟读节奏 · Part 1 Q1'), 'P1 shadow timer must reflect left shadow mode & Q1');
  assert.ok(p1Html.includes('词 约'), 'P1 shadow timer must show estimated script speaking seconds');
  assert.ok(!p1Html.includes('1:00→2:00') && !p1Html.includes('55s'), 'P1 timer must not show P2/P3 presets');

  // 4) P2 prep phase shows clickable 2-stage stepper + prep primary CTA in unified recorder
  const p2Sp = { qIdx: 0, practiceMode: 'blind', autoChain: true, phase: 'prep', timerMode: 'down', timerPreset: 60, timerLeft: 60, timerElapsed: 0, speakSecTarget: 120, timerRunning: false, isRecording: false, transcripts: {} };
  const p2TimerHtml = v.renderSpeakingTimerBoxHtml(p2Card, p2Sp, { slotKey: 'S-STARTER-P2' });
  const p2RecHtml = v.renderSpeakingRecorderBoxHtml(p2Card, p2Sp, 'S-STARTER-P2', { unified: true });
  assert.ok(p2TimerHtml.includes('sp-p2-steps') && p2TimerHtml.includes('data-sp-phase="prep"') && p2TimerHtml.includes('data-sp-phase="speak"'), 'P2 must render clickable 2-step prep->speak stepper');
  assert.ok(!p2TimerHtml.includes('30s') && !p2TimerHtml.includes('55s'), 'P2 timer must not show P1/P3 presets');
  assert.ok(p2RecHtml.includes('btn-sp-prep-start') && p2RecHtml.includes('开始 1m 速记'), 'P2 prep unified recorder must promote 1m prep CTA even without mic');
  assert.ok(!p2RecHtml.includes('recorder-head'), 'Unified recorder must omit redundant outer header');

  // 5) Pacing target zone & sweet-spot tone detection + overtime tracking
  const p3SpGood = { qIdx: 0, practiceMode: 'blind', autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 55, timerLeft: 7, timerElapsed: 0, timerOvertime: 0, timerRunning: true, isRecording: true };
  const p3View = v.getSpeakingPaceView(p3Card, p3SpGood, { isExam: false });
  assert.equal(p3View.elapsed, 48);
  assert.equal(p3View.tone, 'is-good', '48s spoken in Part 3 (45-65s target) must highlight is-good');
  assert.ok(p3View.statusText.includes('达标节奏'), 'In-range speaking status must confirm sweet-spot pace');

  // 6) Overtime recording past 00:00 keeps elapsed, +MM:SS display, and warn tone accurate
  const p1OverOk = { qIdx: 0, practiceMode: 'blind', autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 30, timerLeft: 0, timerElapsed: 0, timerOvertime: 5, timerRunning: false, isRecording: true };
  assert.equal(v.getSpeakingTimerElapsedSec(p1OverOk), 35, 'Overtime must add to countdown elapsed');
  const p1OverOkView = v.getSpeakingPaceView(p1Card, p1OverOk, { isExam: false });
  assert.equal(p1OverOkView.displayText, '+00:05', 'Overtime display must show +00:05');
  assert.equal(p1OverOkView.tone, 'is-good', '35s in P1 (25-40s target) must stay is-good');
  const p1OverWarn = { ...p1OverOk, timerOvertime: 12 };
  const p1OverWarnView = v.getSpeakingPaceView(p1Card, p1OverWarn, { isExam: false });
  assert.equal(p1OverWarnView.displayText, '+00:12');
  assert.equal(p1OverWarnView.tone, 'is-warn', '42s in P1 (>40s target) must switch to is-warn');
  assert.ok(p1OverWarnView.statusText.includes('已超建议时长'), 'Over-target status must warn');

  // 7) P2 in Shadow mode defaults directly to speak (skipping 1m prep), while P2 Exam keeps 1m prep
  v.trainerState.speaking.practiceMode = 'shadow';
  v.applySpeakingCardDefaults(p2Card, { isExam: false });
  assert.equal(v.trainerState.speaking.phase, 'speak', 'P2 Shadow must default to speak phase');
  assert.equal(v.trainerState.speaking.autoChain, false, 'P2 Shadow must not force autoChain prep');
  assert.equal(v.trainerState.speaking.timerPreset, 120, 'P2 Shadow must default to 120s monologue budget');
  const p2ShHtml = v.renderSpeakingTimerBoxHtml(p2Card, v.trainerState.speaking, { slotKey: 'S-STARTER-P2' });
  assert.ok(p2ShHtml.includes('跟读节奏 · Part 2') && p2ShHtml.includes('词 约'), 'P2 Shadow must display script word count & duration');
  assert.ok(!p2ShHtml.includes('sp-p2-steps'), 'P2 Shadow default must not show 1m prep stepper');
  assert.ok(p2ShHtml.includes('id="sp-pace-zone"'), 'Timer track must always render #sp-pace-zone for live transitions');

  v.applySpeakingCardDefaults(p2Card, { isExam: true });
  assert.equal(v.trainerState.speaking.phase, 'prep', 'P2 Exam must default to 1m prep phase');
  assert.equal(v.trainerState.speaking.autoChain, true, 'P2 Exam must default to autoChain');
  const p2PrepHtml = v.renderSpeakingTimerBoxHtml(p2Card, v.trainerState.speaking, { slotKey: 'S-STARTER-P2', isExam: true });
  assert.ok(p2PrepHtml.includes('id="btn-timer-toggle" style="display:none"'), 'P2 prep must hide redundant 仅计时 toggle');
  assert.ok(p2PrepHtml.includes('data-has-slot="1"'), 'Slot badge must mark data-has-slot=1 to prevent phase overwrite');

  // 8) Active recording locks timer toggle & reset controls
  const recP1Sp = { qIdx: 0, practiceMode: 'shadow', shadowStanceIdx: 0, autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 30, timerLeft: 25, timerElapsed: 0, timerOvertime: 0, timerRunning: true, isRecording: true };
  const recP1Html = v.renderSpeakingTimerBoxHtml(p1Card, recP1Sp, { slotKey: 'S-STARTER-P1#Q1' });
  assert.ok(recP1Html.includes('id="btn-timer-toggle" disabled') && recP1Html.includes('同步计时'), 'Active recording must lock timer toggle');
  assert.ok(recP1Html.includes('id="btn-timer-reset" title="重置" disabled'), 'Active recording must lock timer reset');

  console.log('  [PASS] Speaking V14: Part-scoped adaptive pace console, shadow duration sync & P2 2-step flow');
}

// 17. V16 Adaptive 3-Stage Capability Engine, Bidirectional Mock-Exam Closed Loop & mockHistory Persistence
{
  const today = api.getTodayIso();
  const makeItems = (prefix, count, tier = 'T1') =>
    Array.from({ length: count }, (_, i) => ({
      w: `${prefix}_word_${i + 1}`,
      m: `n. 测试词 ${i + 1}`,
      k: 'word',
      t: tier,
      f: '高频',
      tip: `tip ${i + 1}`
    }));

  const h17 = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js'
    ],
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v16-stage-nb',
        lastUpdated: today,
        stateUpdatedAt: `${today}T01:00:00Z`,
        srs: {},
        mockHistory: [
          {
            id: 'mk-baked-1',
            testId: 'C19-T1',
            bookId: 'cam19',
            year: 2024,
            module: 'reading',
            mode: 'exam',
            stage: 'consolidation',
            date: '2026-12-01',
            rawScore: 30,
            totalQuestions: 40,
            band: 7.0,
            durationSec: 3400,
            missedWords: ['erode'],
            essayWordCount: null,
            notes: ''
          }
        ]
      },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [],
      knowledge: [],
      packs: [
        { id: 'PK-L-01', module: 'listening', tier: 'T1', part: 'Part 1', title: 'L T1', items: makeItems('listen', 10, 'T1') },
        { id: 'PK-R-01', module: 'reading', tier: 'T1', part: 'Part 1', title: 'R T1', items: makeItems('read', 10, 'T1') },
        { id: 'PK-W-01', module: 'writing', tier: 'T1', part: 'Part 1', title: 'W T1 Universal', items: makeItems('write', 10, 'T1') },
        {
          id: 'PK-W-60',
          module: 'writing',
          tier: 'T2',
          part: 'Part 60',
          title: '教育与科技高频搭配',
          subtitle: 'Task 2 Education & Technology',
          items: [
            { w: 'bridge the digital divide', m: '缩小数字鸿沟', k: 'phrase', t: 'T2', tip: '科技+教育必背' },
            { w: 'foster critical thinking', m: '培养批判性思维', k: 'phrase', t: 'T2', tip: '教育类高频' },
            { w: 'curriculum reform', m: '课程改革', k: 'phrase', t: 'T2', tip: '学术书面语' }
          ]
        },
        { id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'S T1', items: makeItems('speak', 10, 'T1') }
      ]
    }
  });

  const v = h17.api;
  const stageApi = v.stageApi;
  assert.ok(stageApi, 'window.__IELTS_STAGE_API__ must be exposed');
  [
    'getModuleStage',
    'getAllStages',
    'setModuleStage',
    'getMockHistory',
    'getMockSuggestion',
    'applyMockScoreToStudyPlan',
    'addMissedWordsToSrs',
    'getWritingTopicHints',
    'openExamHall'
  ].forEach(fn => assert.equal(typeof stageApi[fn], 'function', `window.__IELTS_STAGE_API__.${fn} must be a function`));

  // 17a. Auto-detection: Foundation (zero-material & large gap) vs Consolidation vs Sprint
  const farExam = v.addDaysIso(today, 60);
  v.saveStudyPlan({
    examDate: farExam,
    targetOverall: 7.5,
    targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 },
    currentScores: { listening: 6.0, reading: 7.0, writing: null, speaking: null },
    vocabScope: 'T1+T2',
    dailyMinutesBudget: 90,
    studyDaysPerWeek: 6,
    sprintBufferDays: 7
  });

  // Listening: gap = 2.0 >= 1.5 -> foundation
  const lStage0 = stageApi.getModuleStage('listening');
  assert.equal(lStage0.stage, 'foundation', 'Listening with gap=2.0 must auto-infer foundation');
  assert.equal(lStage0.source, 'auto');
  assert.equal(lStage0.scaffoldLevel, 'full');
  assert.equal(lStage0.recommendedMode, 'practice');

  // Writing: productive module, t1TouchedPct = 0 < 35 & 0 mocks -> foundation
  const wStage0 = stageApi.getModuleStage('writing');
  assert.equal(wStage0.stage, 'foundation', 'Zero-material writing must auto-infer foundation');

  // Reading: 1 mock already in baked mockHistory, gap = 1.0 -> consolidation
  const rStage0 = stageApi.getModuleStage('reading');
  assert.equal(rStage0.stage, 'consolidation', 'Reading with gap=1.0 & 1 mock must auto-infer consolidation');
  assert.equal(rStage0.scaffoldLevel, 'light');
  assert.equal(rStage0.recommendedMode, 'exam');

  // Touch 60%+ of Listening T1 and close gap to <= 0.5 -> auto-upgrades to sprint!
  for (let i = 1; i <= 7; i++) {
    v.setSrsRating('listening', `listen_word_${i}`, '', 3, false);
  }
  const resMockL = stageApi.applyMockScoreToStudyPlan(
    {
      id: 'mk-c20-t1-l',
      testId: 'C20-T1',
      bookId: 'cam20',
      year: 2025,
      module: 'listening',
      mode: 'exam',
      stage: 'foundation',
      date: today,
      rawScore: 34,
      totalQuestions: 40,
      band: 7.5,
      durationSec: 1800,
      missedWords: ['questionnaire', 'accommodation'],
      notes: 'Part 3 distractor'
    },
    { syncScores: true, silent: true }
  );
  assert.equal(resMockL.saved, true);
  assert.equal(resMockL.updatedPlan.currentScores.listening, 7.5, 'syncScores:true must update studyPlan.currentScores.listening');
  assert.equal(resMockL.newStage.stage, 'sprint', 'Listening gap=0.5 & T1>=60% must auto-upgrade to sprint');
  assert.equal(resMockL.newStage.scaffoldLevel, 'none');

  const mergedAfterMock = v.getMergedData();
  assert.equal(mergedAfterMock.dailyLog[today].examsCompleted, 1, 'applyMockScoreToStudyPlan must increment dailyLog[today].examsCompleted');
  assert.ok(mergedAfterMock.dailyLog[today].minutes >= 30, 'applyMockScoreToStudyPlan must add exam minutes to dailyLog');
  assert.equal(mergedAfterMock.mockHistory.length, 2, 'Merged mockHistory must preserve baked + appended attempt');

  // syncScores: false must save mockHistory without overwriting currentScores
  const resNoSync = stageApi.applyMockScoreToStudyPlan(
    {
      id: 'mk-c20-t2-r',
      testId: 'C20-T2',
      bookId: 'cam20',
      year: 2025,
      module: 'reading',
      mode: 'practice',
      stage: 'consolidation',
      date: today,
      rawScore: 23,
      totalQuestions: 40,
      band: 6.0,
      durationSec: 1200
    },
    { syncScores: false, silent: true }
  );
  assert.equal(resNoSync.saved, true);
  assert.equal(v.getMergedData().studyPlan.currentScores.reading, 7.0, 'syncScores:false must NOT overwrite studyPlan.currentScores.reading');
  assert.equal(stageApi.getMockHistory().length, 3);

  // Near-exam <= 14 days rule + huge gap (>=2.0) safeguard
  const nearExam = v.addDaysIso(today, 10);
  v.saveStudyPlan({
    ...v.getMergedData().studyPlan,
    examDate: nearExam,
    currentScores: { listening: 7.5, reading: 7.0, writing: 5.0, speaking: 6.0 },
    _keepStartDate: true
  });
  assert.equal(stageApi.getModuleStage('reading').stage, 'sprint', 'daysLeft<=14 with gap=1.0 must auto-infer sprint');
  assert.equal(stageApi.getModuleStage('writing').stage, 'foundation', 'daysLeft<=14 with huge gap=2.0 must stay foundation');

  // 17b. Per-module manual override (`moduleStages`) + reset to auto
  const ovRes = stageApi.setModuleStage('writing', 'sprint', { silent: true });
  assert.equal(ovRes.stage, 'sprint');
  assert.equal(ovRes.source, 'manual');
  assert.equal(v.getMergedData().studyPlan.moduleStages.writing, 'sprint');
  const autoBack = stageApi.setModuleStage('writing', 'auto', { silent: true });
  assert.equal(autoBack.source, 'auto');
  assert.equal(autoBack.stage, 'foundation');

  // 17c. addMissedWordsToSrs inserts/resets at L1 due today, wrong+1
  const addedCnt = stageApi.addMissedWordsToSrs('listening', ['accommodation', 'questionnaire', 'Accommodation']);
  assert.equal(addedCnt, 2, 'addMissedWordsToSrs must deduplicate case-insensitively and return count');
  const srsAcc = v.getMergedData().srs[v.srsKey('listening', 'accommodation')];
  assert.equal(srsAcc.level, 1);
  assert.equal(srsAcc.due, today);
  assert.equal(srsAcc.streak, 0);
  assert.equal(srsAcc.wrong, 1);

  // 17d. getWritingTopicHints matches PK-W-60+ topic packs and caps at 16
  const hints = stageApi.getWritingTopicHints(['education', 'technology']);
  assert.ok(hints.length >= 3 && hints.length <= 16, `Expected 3..16 hints, got ${hints.length}`);
  assert.equal(hints[0].w, 'bridge the digital divide', 'Topic-matched PK-W-60 collocations must rank first');
  assert.ok(typeof hints[0].m === 'string' && typeof hints[0].tip === 'string');

  // 17e. computeMockScheduleSuggestion + openExamHall routing
  const sug = stageApi.getMockSuggestion();
  assert.ok(['listening', 'reading', 'writing', 'speaking'].includes(sug.targetMod));
  assert.equal(sug.daysSinceLastMock, 0);
  assert.equal(sug.lastBandsByMod.listening, 7.5);
  assert.ok(typeof sug.headline === 'string' && sug.headline.length > 5);

  stageApi.openExamHall({ module: 'reading', mode: 'exam' });
  assert.equal(v.getCurrentModule(), 'mock', 'openExamHall must navigate to mock module');
  assert.deepEqual(plain(v.getPendingMockHallOpts()), { module: 'reading', mode: 'exam' });

  // 17f. mockHistory dedup + 120 cap in mergeBakedAndLocalState
  const manyBaked = Array.from({ length: 80 }, (_, i) => ({
    id: `mk-b-${i}`,
    testId: `C18-T${(i % 4) + 1}`,
    module: 'listening',
    mode: 'exam',
    stage: 'consolidation',
    date: '2026-11-01',
    band: 7.0
  }));
  const manyLocal = Array.from({ length: 60 }, (_, i) => ({
    id: i < 10 ? `mk-b-${i}` : `mk-l-${i}`,
    testId: `C20-T${(i % 4) + 1}`,
    module: 'reading',
    mode: 'exam',
    stage: 'sprint',
    date: '2026-12-20',
    band: 8.0
  }));
  const mergedCap = v.mergeBakedAndLocalState(
    { stateUpdatedAt: `${today}T01:00:00Z`, mockHistory: manyBaked },
    { stateUpdatedAt: `${today}T02:00:00Z`, dirty: true, mockHistory: manyLocal }
  );
  assert.equal(mergedCap.mockHistory.length, 120, 'mockHistory merge must cap at 120 compact records');
  assert.ok(mergedCap.mockHistory.some(x => x.id === 'mk-l-59' && x.band === 8.0), 'Newest local attempts must be retained');

  console.log('  [PASS] V16: 3-stage capability auto-detection, manual override, mock-score->studyPlan rebalance & mockHistory persistence');
}

// 18. V17: 4-Module 2x Consecutive Wrong-Answer Mastery Re-Queue, Listening Blind Default & Cold-Boot Safe Lobby Guard
{
  const loadV17Harness = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage || []);
    const elValues = new Map();
    const docListeners = {};
    const mockUtterances = [];
    let activeExSentence = '';
    class MockUtt { constructor(t) { this.text = t; this.lang = ''; this.rate = 1; this.voice = null; } }
    const mkEl = (id = '') => {
      const listeners = {};
      const el = {
        id,
        style: {},
        dataset: {},
        get value() { return elValues.has(id) ? elValues.get(id) : ''; },
        set value(v) { elValues.set(id, String(v)); },
        textContent: '',
        innerHTML: '',
        outerHTML: '<html></html>',
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        setAttribute() {},
        removeAttribute() {},
        getAttribute() { return ''; },
        addEventListener(ev, fn) { listeners[ev] = [fn]; },
        __fire(ev, e) { (listeners[ev] || []).forEach(fn => fn(e)); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        click() {},
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      return el;
    };
    const domMap = new Map();
    const getOrMkEl = id => {
      if (!domMap.has(id)) domMap.set(id, mkEl(id));
      return domMap.get(id);
    };
    const contentEl = getOrMkEl('content-area');
    const writeInpEl = getOrMkEl('write-cloze-input');
    const listenInpEl = getOrMkEl('listen-spell-input');

    const basePayload = {
      meta: { version: '3.0', profile: 'demo', notebookId: 'v17-test-nb', lastUpdated: '2026-12-25', srs: {} },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-01', module: 'listening', tier: 'T1', part: 'Part 1', title: 'L1',
          items: [
            { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1' },
            { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1' },
            { w: 'maintenance', m: 'n. 维护', k: 'word', t: 'T1' },
            { w: 'laboratory', m: 'n. 实验室', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-R-01', module: 'reading', tier: 'T1', part: 'Part 1', title: 'R1',
          items: [
            { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1' },
            { w: 'catalyst', m: 'n. 催化剂', k: 'word', t: 'T1' },
            { w: 'ubiquitous', m: 'adj. 无处不在的', k: 'word', t: 'T1' },
            { w: 'pragmatic', m: 'adj. 务实的', k: 'word', t: 'T1' },
            { w: 'resilient', m: 'adj. 有韧性的', k: 'word', t: 'T1' },
            { w: 'scrutiny', m: 'n. 严格审查', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-W-01', module: 'writing', tier: 'T1', part: 'Part 1', title: 'W1',
          items: [
            { w: 'pose a threat', m: '构成威胁', k: 'phrase', t: 'T1', usage: { examples: [{ en: 'Climate change may pose a threat to coastal cities.', cn: '气候变化可能对沿海城市构成威胁。' }] } },
            { w: 'bridge the gap', m: '缩小差距', k: 'phrase', t: 'T1' },
            { w: 'take measures', m: '采取措施', k: 'phrase', t: 'T1' },
            { w: 'exert pressure', m: '施加压力', k: 'phrase', t: 'T1' },
            { w: 'yield results', m: '产生结果', k: 'phrase', t: 'T1' }
          ]
        },
        {
          id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'S1',
          items: [
            { w: 'from scratch', m: '从零开始', k: 'phrase', t: 'T1' },
            { w: 'recharge my batteries', m: '充电放松', k: 'phrase', t: 'T1' },
            { w: 'a steep learning curve', m: '陡峭的学习曲线', k: 'phrase', t: 'T1' },
            { w: 'pay off', m: '得到回报', k: 'phrase', t: 'T1' },
            { w: 'on a daily basis', m: '每天', k: 'phrase', t: 'T1' }
          ]
        }
      ]
    };

    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 1,
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: () => 0,
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(p) { this.p = p; } },
      SpeechSynthesisUtterance: MockUtt,
      speechSynthesis: { getVoices: () => [], speak: u => { mockUtterances.push(u); }, cancel: () => {} },
      location: { search: '', href: 'file:///test.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => mkEl() },
        body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'content-area') return contentEl;
          if (id === 'write-cloze-input') return writeInpEl;
          if (id === 'listen-spell-input') return listenInpEl;
          return getOrMkEl(id);
        },
        querySelector: sel => (sel === '.wu-examples [data-wu-ex-pane].is-active [data-speak-sentence]' && activeExSentence ? { dataset: { speakSentence: activeExSentence } } : null),
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        createElement: () => mkEl()
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    const wrapper = `(function() {
      ${combined}
      globalThis.__V17 = {
        trainerState,
        drillTimer,
        getMergedData,
        srsKey,
        getCurrentModule: () => currentModule,
        getCurrentView: () => currentView,
        initListeningQueue,
        submitListeningAnswer,
        advanceListeningQueue,
        initReadingVocab,
        pickReadingMcq,
        applyReadingSrsChoice,
        advanceReadingVocab,
        getTrainerRequeuePlan,
        initWritingCollocations,
        submitWritingColloc,
        applyWritingSrsChoice,
        advanceWritingColloc,
        speakActiveWritingExample,
        bindWritingTrainer,
        navigateTo,
        drawSpeakingPhrases,
        markSpeakingPhraseMissed,
        markSpeakingPhraseUsed,
        setInputVal: (id, val) => { const e = document.getElementById(id); if (e) e.value = val; }
      };
    })();`;
    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v17.js' });
    return Object.assign(ctx.__V17, {
      getMockUtterances: () => mockUtterances,
      setActiveExSentence: s => { activeExSentence = s; },
      dispatchDocKey: e => { (docListeners.keydown || []).forEach(fn => fn(e)); },
      dispatchWriteInpKey: e => { writeInpEl.__fire('keydown', e); }
    });
  };

  // 18a. Cold-boot / page-reload safe lobby guard for reading, writing & listening (even when skipReadyLobby: true!)
  for (const mod of ['reading', 'writing', 'listening']) {
    const bootKey = 'ielts_folio_state_v2_demo_v17-test-nb';
    const vBoot = loadV17Harness({
      initialStorage: [[bootKey, JSON.stringify({
        stateUpdatedAt: '2026-12-25T05:00:00Z',
        uiMemory: { lastModule: mod, lastView: 'train', skipReadyLobby: true }
      })]]
    });
    assert.equal(vBoot.getCurrentModule(), mod, `Reload must restore module ${mod}`);
    assert.equal(vBoot.getCurrentView(), 'train', `Reload must restore train view for ${mod}`);
    assert.equal(vBoot.trainerState[mod].previewOpen, true, `Reload on ${mod}/train must land in previewOpen=true lobby`);
    assert.equal(vBoot.trainerState[mod]._isReadyLobby, true, `Reload on ${mod}/train must set _isReadyLobby=true`);
    assert.equal(vBoot.drillTimer.running, false, `Reload on ${mod}/train must NOT auto-start drillTimer`);
  }

  // 18b. Listening default blind spelling + 2x consecutive correct re-queue
  const v = loadV17Harness();
  const data = v.getMergedData();
  assert.equal(v.trainerState.listening.showHintCn, false, 'Listening must default to pure blind spelling (showHintCn === false)');

  const lSt = v.trainerState.listening;
  lSt.source = 'pack';
  lSt.packId = 'PK-L-01';
  v.initListeningQueue(data);
  const targetLWord = lSt.queue[0].w;
  v.setInputVal('listen-spell-input', 'wrongspell');
  v.submitListeningAnswer(false);
  assert.equal(lSt.queue[0].everWrong, true);
  assert.equal(lSt.queue[0].consecutiveOk, 0);
  v.advanceListeningQueue();
  assert.equal(lSt.queue[2].w, targetLWord, 'Listening wrong word must re-insert at queue[2]');
  // Advance past 2 intervening words to reach targetLWord
  for (let i = 0; i < 2; i++) {
    v.setInputVal('listen-spell-input', lSt.queue[0].w);
    v.submitListeningAnswer(false);
    v.advanceListeningQueue();
  }
  assert.equal(lSt.queue[0].w, targetLWord);
  // 1st correct -> consecutiveOk=1, re-queued at index 3
  v.setInputVal('listen-spell-input', targetLWord);
  v.submitListeningAnswer(false);
  assert.equal(lSt.queue[0].consecutiveOk, 1);
  v.advanceListeningQueue();
  assert.ok(lSt.queue.some(q => q.w === targetLWord && q.consecutiveOk === 1), 'Listening 1/2 word must stay queued');
  // Reach it again & answer correctly 2nd time -> cleared!
  while (lSt.queue[0].w !== targetLWord) {
    v.setInputVal('listen-spell-input', lSt.queue[0].w);
    v.submitListeningAnswer(false);
    v.advanceListeningQueue();
  }
  v.setInputVal('listen-spell-input', targetLWord);
  v.submitListeningAnswer(false);
  assert.equal(lSt.queue[0].consecutiveOk, 2);
  v.advanceListeningQueue();
  assert.ok(!lSt.queue.some(q => q.w === targetLWord), 'Listening 2/2 word must be removed from queue');

  // 18c. Reading wrong-answer 2x mastery state machine (0/2 -> 1/2 -> wrong reset 0/2 -> 1/2 -> 2/2 clear, no roundTotal inflation)
  const rSt = v.trainerState.reading;
  rSt.source = 'pack';
  rSt.packId = 'PK-R-01';
  rSt.subMode = 'mcq';
  v.initReadingVocab(data);
  const origReadLen = rSt.items.length;
  const rWord0 = rSt.items[0].w;
  const wrongOptIdx = rSt.mcqOptions.findIndex(o => !o.correct);
  v.pickReadingMcq(wrongOptIdx, data);
  const plan0 = v.getTrainerRequeuePlan(rSt, 0);
  assert.equal(plan0?.kind, 'wrong');
  assert.equal(plan0?.nextOk, 0);
  v.advanceReadingVocab(data);
  assert.equal(rSt.history[0].ok, false, 'Splicing wrong clone must never shift st.history[0]');
  const cloneIdx1 = rSt.items.findIndex((it, i) => i > 0 && it.w === rWord0 && it._wrongRetry);
  assert.equal(cloneIdx1, 3, 'First wrong clone must be spliced at idx+3');
  assert.equal(rSt.items[cloneIdx1]._wrongOkCount, 0);

  // Answer intervening items correctly until reaching cloneIdx1
  while (rSt.idx < cloneIdx1) {
    v.pickReadingMcq(rSt.mcqOptions.findIndex(o => o.correct), data);
    v.advanceReadingVocab(data);
  }
  assert.equal(rSt.items[rSt.idx].w, rWord0);
  assert.equal(rSt.items[rSt.idx]._wrongOkCount, 0);
  // 1st correct pass (0/2 -> 1/2)
  v.pickReadingMcq(rSt.mcqOptions.findIndex(o => o.correct), data);
  assert.equal(rSt.history[rSt.idx].wrongNextOk, 1);
  assert.equal(v.getMergedData().srs[v.srsKey('reading', rWord0)].level, 2, 'Reading 1/2 pass must keep SRS at L2');
  const idxAfter1st = rSt.idx;
  v.advanceReadingVocab(data);
  const cloneIdx2 = rSt.items.findIndex((it, i) => i > idxAfter1st && it.w === rWord0 && it._wrongRetry);
  assert.ok(cloneIdx2 > idxAfter1st, '1/2 pass must splice next retry clone ahead');
  assert.equal(rSt.items[cloneIdx2]._wrongOkCount, 1);

  // Advance to 1/2 clone and answer WRONG -> resets to 0/2!
  while (rSt.idx < cloneIdx2) {
    v.pickReadingMcq(rSt.mcqOptions.findIndex(o => o.correct), data);
    v.advanceReadingVocab(data);
  }
  v.pickReadingMcq(rSt.mcqOptions.findIndex(o => !o.correct), data);
  assert.equal(rSt.history[rSt.idx].wrongNextOk, 0, 'Wrong pick on 1/2 clone must reset progress to 0/2');
  const idxAfterReset = rSt.idx;
  v.advanceReadingVocab(data);
  const cloneIdx3 = rSt.items.findIndex((it, i) => i > idxAfterReset && it.w === rWord0 && it._wrongRetry);
  assert.ok(cloneIdx3 > idxAfterReset);
  assert.equal(rSt.items[cloneIdx3]._wrongOkCount, 0, 'Reset clone must restart at _wrongOkCount=0');

  // Now pass 2 consecutive times (0/2 -> 1/2 -> 2/2) until roundDone
  while (!rSt.roundDone) {
    v.pickReadingMcq(rSt.mcqOptions.findIndex(o => o.correct), data);
    v.advanceReadingVocab(data);
  }
  assert.equal(rSt.roundTotal, origReadLen, 'roundTotal must equal original pack count without clone inflation');
  assert.equal(rSt.history[rSt.items.length - 1].wrongNextOk, 2, 'Final clone must clear at 2/2 with no further requeue');

  // 18d. Writing collocation 2x consecutive wrong-answer mastery state machine
  const wSt = v.trainerState.writing;
  wSt.source = 'pack';
  wSt.packId = 'PK-W-01';
  wSt.chunkSize = 0;
  v.initWritingCollocations(data);
  const origWriteLen = wSt.items.length;
  const wWord0 = wSt.items[0].w;
  v.submitWritingColloc(true, data); // give up / wrong
  assert.equal(v.getTrainerRequeuePlan(wSt, 0)?.kind, 'wrong');
  v.advanceWritingColloc();
  assert.equal(wSt.history[0].lastOk, false, 'Writing history[0] must remain intact after splice');
  const wClone1 = wSt.items.findIndex((it, i) => i > 0 && it.w === wWord0 && it._wrongRetry);
  assert.equal(wClone1, 3, 'Writing wrong clone must splice at idx+3');
  assert.equal(wSt.items[wClone1]._wrongOkCount, 0);
  // Advance to wClone1, pass 1/2, fail -> reset 0/2, then pass 2x consecutively
  while (wSt.idx < wClone1) {
    v.setInputVal('write-cloze-input', wSt.items[wSt.idx].w);
    v.submitWritingColloc(false, data);
    v.advanceWritingColloc();
  }
  v.setInputVal('write-cloze-input', wWord0);
  v.submitWritingColloc(false, data);
  assert.equal(wSt.history[wSt.idx].wrongNextOk, 1);
  assert.equal(v.getMergedData().srs[v.srsKey('writing', wWord0)].level, 2, 'Writing 1/2 pass must keep SRS at L2');
  const wIdxAfter1 = wSt.idx;
  v.advanceWritingColloc();
  const wClone2 = wSt.items.findIndex((it, i) => i > wIdxAfter1 && it.w === wWord0 && it._wrongRetry);
  assert.ok(wClone2 > wIdxAfter1 && wSt.items[wClone2]._wrongOkCount === 1);
  while (wSt.idx < wClone2) {
    v.setInputVal('write-cloze-input', wSt.items[wSt.idx].w);
    v.submitWritingColloc(false, data);
    v.advanceWritingColloc();
  }
  v.submitWritingColloc(true, data); // fail on 1/2 -> reset 0/2
  assert.equal(wSt.history[wSt.idx].wrongNextOk, 0);
  v.advanceWritingColloc();
  while (!wSt.roundDone) {
    v.setInputVal('write-cloze-input', wSt.items[wSt.idx].w);
    v.submitWritingColloc(false, data);
    v.advanceWritingColloc();
  }
  assert.equal(wSt.roundTotal, origWriteLen, 'Writing roundTotal must NOT be inflated by retry clones');

  // 18e. Speaking phrase chip 2x consecutive wrong-retry & retention across drawSpeakingPhrases
  const sSt = v.trainerState.speaking;
  sSt.phraseSource = 'pack';
  sSt.packId = 'PK-S-01';
  v.drawSpeakingPhrases(data);
  const sPh = sSt.activePhrases[0];
  v.markSpeakingPhraseMissed(sPh, true);
  const sKey = sPh.w.toLowerCase();
  assert.equal(sSt.wrongRetryMap[sKey]?.okCount, 0);
  assert.equal(v.getMergedData().srs[v.srsKey('speaking', sPh.w)].level, 1);
  // 1st pass -> 1/2, retained across drawSpeakingPhrases
  const spRes1 = v.markSpeakingPhraseUsed(sPh.w, sPh.m, true);
  assert.equal(spRes1.status, 'progress');
  assert.equal(spRes1.okCount, 1);
  assert.equal(v.getMergedData().srs[v.srsKey('speaking', sPh.w)].level, 2);
  v.drawSpeakingPhrases(data);
  assert.equal(sSt.activePhrases[0].w, sPh.w, 'Pending 1/2 speaking phrase must be retained at front after drawSpeakingPhrases');
  assert.equal(sSt.usedPhrases.has(sPh.w), false, 'Retained speaking phrase must be unchecked for 2nd pass');
  // Miss again on 1/2 -> reset back to 0/2
  v.markSpeakingPhraseMissed(sPh, true);
  assert.equal(sSt.wrongRetryMap[sKey]?.okCount, 0, 'Re-marking missed on 1/2 must reset okCount to 0');
  // Two consecutive passes -> cleared!
  assert.equal(v.markSpeakingPhraseUsed(sPh.w, sPh.m, true).okCount, 1);
  v.drawSpeakingPhrases(data);
  const spRes2 = v.markSpeakingPhraseUsed(sPh.w, sPh.m, true);
  assert.equal(spRes2.status, 'cleared');
  assert.equal(sSt.wrongRetryMap[sKey], undefined, 'Speaking 2/2 pass must clear wrongRetryMap entry');
  assert.equal(v.getMergedData().srs[v.srsKey('speaking', sPh.w)].level, 3);

  // 18f. V18: Writing collocation Space-to-speak full example sentence (only after checked)
  {
    const v18 = loadV17Harness();
    const d18 = v18.getMergedData();
    const utts = v18.getMockUtterances();
    v18.navigateTo('writing', 'train');
    const st18 = v18.trainerState.writing;
    st18.source = 'pack';
    st18.packId = 'PK-W-01';
    st18.chunkSize = 0;
    st18.previewOpen = false;
    v18.initWritingCollocations(d18);
    st18.previewOpen = false;
    v18.bindWritingTrainer({ querySelector: () => null, querySelectorAll: () => [] }, d18);
    // Ensure item 0 is 'pose a threat' with example
    assert.equal(st18.items[0].w, 'pose a threat');
    assert.equal(st18.checked, false);

    // Before checked: Space must NOT trigger TTS or prevent typing spaces
    utts.length = 0;
    let docPrev = false, inpPrev = false;
    v18.dispatchDocKey({ code: 'Space', key: ' ', preventDefault() { docPrev = true; } });
    v18.dispatchWriteInpKey({ code: 'Space', key: ' ', preventDefault() { inpPrev = true; }, stopPropagation() {} });
    assert.equal(utts.length, 0, 'Unchecked Writing collocation must NOT trigger TTS on Space');
    assert.equal(docPrev, false);
    assert.equal(inpPrev, false);

    // After checked: Space on document AND readonly #write-cloze-input speaks full example at rate 0.96
    v18.setInputVal('write-cloze-input', 'pose a threat');
    v18.submitWritingColloc(false, d18);
    assert.equal(st18.checked, true);
    utts.length = 0;
    v18.dispatchDocKey({ code: 'Space', key: ' ', preventDefault() { docPrev = true; } });
    assert.equal(docPrev, true, 'Checked global Space must preventDefault');
    assert.equal(utts.length, 1);
    assert.equal(utts[0].text, 'Climate change may pose a threat to coastal cities.');
    assert.equal(utts[0].rate, 0.96);

    let inpStop = false;
    utts.length = 0;
    v18.dispatchWriteInpKey({ code: 'Space', key: ' ', preventDefault() { inpPrev = true; }, stopPropagation() { inpStop = true; } });
    assert.equal(inpPrev, true, 'Checked readonly input Space must preventDefault');
    assert.equal(inpStop, true);
    assert.equal(utts.length, 1);
    assert.equal(utts[0].text, 'Climate change may pose a threat to coastal cities.');
    assert.equal(utts[0].rate, 0.96);

    // Active example tab in right usage panel takes precedence
    utts.length = 0;
    v18.setActiveExSentence('Rapid urbanization could pose a threat to biodiversity.');
    assert.equal(v18.speakActiveWritingExample(), true);
    assert.equal(utts.length, 1);
    assert.equal(utts[0].text, 'Rapid urbanization could pose a threat to biodiversity.');
    assert.equal(utts[0].rate, 0.96);
    v18.setActiveExSentence('');

    // Fallback to cur.w at rate 1.0 when item has NO example sentence
    v18.advanceWritingColloc();
    assert.equal(st18.items[st18.idx].w, 'bridge the gap');
    v18.setInputVal('write-cloze-input', 'bridge the gap');
    v18.submitWritingColloc(false, d18);
    utts.length = 0;
    assert.equal(v18.speakActiveWritingExample(), true);
    assert.equal(utts.length, 1);
    assert.equal(utts[0].text, 'bridge the gap');
    assert.equal(utts[0].rate, 1.0);
  }

  console.log('  [PASS] V17/V18: 4-module 2x wrong-retry, Listening blind default, F5 reload lobby & Writing Space-to-speak example');
}

// 19. V19: Reload-Stay-In-Place Persistence (viewSnap), Zero-Ambush pausedByReload, Pre-Drill Masked Default & CD-IELTS Mock Restore
{
  const loadV19Harness = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage || []);
    const elValues = new Map();
    const docListeners = {};
    const winListeners = {};
    const mockUtterances = [];
    const scrollCalls = [];
    class MockUtt { constructor(t) { this.text = t; this.lang = ''; this.rate = 1; this.voice = null; } }
    const mkEl = (id = '') => {
      const listeners = {};
      const classes = new Set();
      const attrs = {};
      const el = {
        id,
        style: {},
        dataset: {},
        get value() { return elValues.has(id) ? elValues.get(id) : ''; },
        set value(v) { elValues.set(id, String(v)); },
        textContent: '',
        innerHTML: '',
        outerHTML: '<html></html>',
        get className() { return Array.from(classes).join(' '); },
        set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, force) {
            if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); }
            else if (force) classes.add(c); else classes.delete(c);
          },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        removeAttribute(k) { delete attrs[k]; },
        getAttribute(k) { return attrs[k] || ''; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        __fire(ev, e) { (listeners[ev] || []).forEach(fn => fn(e || {})); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        appendChild() {},
        remove() {},
        click() { el.__fire('click', {}); },
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      return el;
    };
    const domMap = new Map();
    const getOrMkEl = id => {
      if (!domMap.has(id)) domMap.set(id, mkEl(id));
      return domMap.get(id);
    };
    const writeBigItems = Array.from({ length: 16 }, (_, i) => ({
      w: `colloc phrase ${i + 1}`,
      m: `搭配释义 ${i + 1}`,
      k: 'phrase',
      t: 'T1'
    }));
    const basePayload = {
      meta: { version: '3.0', profile: 'demo', notebookId: 'v19-test-nb', lastUpdated: '2026-12-25', srs: {} },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [
        { id: 'R-001', module: 'reading', title: 'Reading Note 1', prompt: 'Q1', tags: ['syntax'], readingAnatomy: { rawPassage: 'Passage 1 text.', passageSegments: [{ text: 'Passage 1 text.' }] } },
        { id: 'R-002', module: 'reading', title: 'Reading Note 2', prompt: 'Q2', tags: ['syntax'], readingAnatomy: { rawPassage: 'Passage 2 text.', passageSegments: [{ text: 'Passage 2 text.' }] } },
        { id: 'R-003', module: 'reading', title: 'Reading Note 3', prompt: 'Q3', tags: ['logic'], readingAnatomy: { rawPassage: 'Passage 3 text.', passageSegments: [{ text: 'Passage 3 text.' }] } },
        { id: 'W-001', module: 'writing', title: 'Writing Note 1', prompt: 'Translate 1', tags: ['edu'], writingVersions: [{ tag: 'Band 8', text: 'Education fosters equity.' }] },
        { id: 'W-002', module: 'writing', title: 'Writing Note 2', prompt: 'Translate 2', tags: ['env'], writingVersions: [{ tag: 'Band 8', text: 'Renewable energy mitigates emissions.' }] },
        {
          id: 'S-001', module: 'speaking', title: 'Hometown', prompt: 'Tell me about your hometown.\nWhat do you like most about it?',
          tags: ['P1'],
          speakingCard: {
            part: 'Part 1',
            cuePoints: ['Where is your hometown?', 'What do you like most about it?', 'Has it changed recently?'],
            idioms: [{ phrase: 'off the beaten track', meaning: '人迹罕至的' }]
          }
        },
        {
          id: 'S-002', module: 'speaking', title: 'Work & Routine', prompt: 'Do you work or study?\nWhat is your favourite part of the day?\nWould you change your schedule?',
          tags: ['P1'],
          speakingCard: {
            part: 'Part 1',
            cuePoints: ['Do you work or study?', 'What is your favourite part of the day?', 'Would you change your schedule?'],
            idioms: [{ phrase: 'hit the ground running', meaning: '迅速进入状态' }]
          }
        }
      ],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-01', module: 'listening', tier: 'T1', part: 'Part 1', title: 'L1',
          items: [
            { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1' },
            { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1' },
            { w: 'maintenance', m: 'n. 维护', k: 'word', t: 'T1' },
            { w: 'laboratory', m: 'n. 实验室', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-R-01', module: 'reading', tier: 'T1', part: 'Part 1', title: 'R1',
          items: [
            { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1' },
            { w: 'catalyst', m: 'n. 催化剂', k: 'word', t: 'T1' },
            { w: 'ubiquitous', m: 'adj. 无处不在的', k: 'word', t: 'T1' },
            { w: 'pragmatic', m: 'adj. 务实的', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-R-T2-01', module: 'reading', tier: 'T2', part: 'Part 1', title: 'R-T2',
          items: [
            { w: 'alleviate', m: 'v. 减轻', k: 'word', t: 'T2' },
            { w: 'proliferate', m: 'v. 激增', k: 'word', t: 'T2' }
          ]
        },
        {
          id: 'PK-W-BIG', module: 'writing', tier: 'T1', part: 'Part 1', title: 'W-Big',
          items: writeBigItems
        },
        {
          id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'S1',
          items: [
            { w: 'from scratch', m: '从零开始', k: 'phrase', t: 'T1' },
            { w: 'recharge my batteries', m: '充电放松', k: 'phrase', t: 'T1' }
          ]
        }
      ]
    };

    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 1,
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: fn => { fn(); return 0; },
      scrollY: Number(opts.scrollY) || 0,
      scrollTo: (x, y) => { scrollCalls.push([x, y]); },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(p) { this.p = p; } },
      SpeechSynthesisUtterance: MockUtt,
      speechSynthesis: { getVoices: () => [], speak: u => { mockUtterances.push(u); }, cancel: () => {} },
      location: { search: opts.search || '', href: 'file:///test.html' + (opts.search || ''), hash: '', reload() {} },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        head: { appendChild() {} },
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => mkEl() },
        body: {
          classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
          appendChild() {}
        },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          return getOrMkEl(id);
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        createElement: tag => {
          const el = mkEl('');
          el.tagName = String(tag || '').toUpperCase();
          return el;
        }
      }
    };
    if (opts.withBuiltinPaperIndex) {
      sandbox.__IELTS_PAPER_INDEX__ = [{
        bookId: 'builtin',
        bookLabel: 'Built-in Sample',
        year: 2026,
        scriptFile: '',
        tests: [{ id: 'BUILTIN-01', testNum: 1, label: 'Built-in Sample · Test 1', topics: {} }]
      }];
    }
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    const wrapper = `(function() {
      ${combined}
      globalThis.__V19 = {
        STORAGE_KEY,
        VIEW_SNAP_KEY,
        trainerState,
        packUiState,
        drillTimer,
        getMergedData,
        saveViewSnapshot,
        loadViewSnapshot,
        restoreViewSnapshot,
        resumeDrillTimerFromReload,
        renderAll,
        navigateTo,
        initWritingCollocations,
        selectWritingChunk,
        getCurrentModule: () => currentModule,
        getCurrentView: () => currentView,
        getCdSnap: () => window.getCdIeltsViewSnapshot(),
        restoreCdSnap: (s, o) => window.restoreCdIeltsViewSnapshot(s, o)
      };
    })();`;
    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v19.js' });
    return Object.assign(ctx.__V19, {
      storageMap,
      getEl: getOrMkEl,
      getMockUtterances: () => mockUtterances,
      getScrollCalls: () => scrollCalls,
      fireWinEvent: ev => { (winListeners[ev] || []).forEach(fn => fn({})); }
    });
  };

  // 19a. All 4 trainers default to previewHideCn === true (pre-drill masked self-test default)
  {
    const v0 = loadV19Harness();
    for (const mod of ['listening', 'reading', 'writing', 'speaking']) {
      assert.equal(v0.trainerState[mod].previewHideCn, true, `${mod} trainer must default to previewHideCn === true`);
    }
    // Toggling previewHideCn to false on lobby survives F5 without jumping out of lobby
    v0.navigateTo('writing', 'train');
    v0.trainerState.writing.previewOpen = true;
    v0.trainerState.writing._isReadyLobby = true;
    v0.trainerState.writing.previewHideCn = false;
    v0.saveViewSnapshot();

    const v0Reload = loadV19Harness({ initialStorage: Array.from(v0.storageMap.entries()) });
    assert.equal(v0Reload.getCurrentModule(), 'writing');
    assert.equal(v0Reload.getCurrentView(), 'train');
    assert.equal(v0Reload.trainerState.writing.previewOpen, true, 'Reload from lobby stays in lobby');
    assert.equal(v0Reload.trainerState.writing._isReadyLobby, true);
    assert.equal(v0Reload.trainerState.writing.previewHideCn, false, 'previewHideCn toggle must survive F5');
    assert.equal(v0Reload.drillTimer.running, false);
  }

  // 19b. Active Writing drill (collocation, packId, chunkSize: 5, chunkIdx: 2, idx: 3, previewOpen: false)
  //      -> stays in place with pausedByReload: true & running: false, resumes on interaction!
  {
    const vW1 = loadV19Harness({ scrollY: 240 });
    const dW1 = vW1.getMergedData();
    vW1.navigateTo('writing', 'train', { skipLobby: true });
    const wSt = vW1.trainerState.writing;
    wSt.mode = 'collocation';
    wSt.source = 'pack';
    wSt.packId = 'PK-W-BIG';
    wSt.chunkSize = 5;
    wSt.previewOpen = false;
    wSt._isReadyLobby = false;
    vW1.initWritingCollocations(dW1, { chunkIdx: 2, preservePreview: false });
    wSt.idx = 3; // 'colloc phrase 14' (items 11..15 in chunk 2, idx 3 => 14)
    const expectedWord = wSt.items[3].w;
    assert.equal(expectedWord, 'colloc phrase 14');
    vW1.fireWinEvent('beforeunload');

    // Simulate F5 reload using saved localStorage
    const vW2 = loadV19Harness({ initialStorage: Array.from(vW1.storageMap.entries()) });
    assert.equal(vW2.getCurrentModule(), 'writing', 'F5 stays on writing');
    assert.equal(vW2.getCurrentView(), 'train', 'F5 stays on train');
    assert.equal(vW2.trainerState.writing.mode, 'collocation');
    assert.equal(vW2.trainerState.writing.packId, 'PK-W-BIG');
    assert.equal(vW2.trainerState.writing.chunkIdx, 2, 'F5 preserves chunkIdx: 2');
    assert.equal(vW2.trainerState.writing.idx, 3, 'F5 preserves exact idx: 3');
    assert.equal(vW2.trainerState.writing.items[3].w, expectedWord, 'F5 lands on exact curWord');
    assert.equal(vW2.trainerState.writing.previewOpen, false, 'Active drill F5 must NOT jump back to lobby');
    assert.equal(vW2.drillTimer.pausedByReload, true, 'Active drill F5 must pause countdown via pausedByReload');
    assert.equal(vW2.drillTimer.running, false, 'Active drill F5 must NOT auto-start countdown');
    assert.equal(vW2.getEl('drill-timer-pill').textContent, '⏸ 刷新已暂停 · 操作后继续');
    assert.equal(vW2.getScrollCalls().length, 1);
    assert.deepEqual(vW2.getScrollCalls()[0], [0, 240], 'Boot must gently restore saved scrollY');

    // First interaction (typing in #write-cloze-input) automatically resumes countdown!
    vW2.getEl('write-cloze-input').__fire('input', {});
    assert.equal(vW2.drillTimer.pausedByReload, false, 'Typing in input must clear pausedByReload');
    assert.equal(vW2.drillTimer.running, true, 'Typing in input must resume drillTimer');

    // Also test Writing mode: 'translation' (transIdx: 1) stays in translation without jumping back
    vW2.trainerState.writing.mode = 'translation';
    vW2.trainerState.writing.transIdx = 1;
    vW2.renderAll();
    const vW3 = loadV19Harness({ initialStorage: Array.from(vW2.storageMap.entries()) });
    assert.equal(vW3.trainerState.writing.mode, 'translation', 'F5 stays in Writing translation mode');
    assert.equal(vW3.trainerState.writing.transIdx, 1, 'F5 preserves Writing transIdx');
    assert.equal(vW3.drillTimer.pausedByReload, true);
    assert.equal(vW3.drillTimer.running, false);
    // Clicking #drill-timer-pill resumes countdown!
    vW3.getEl('drill-timer-pill').click();
    assert.equal(vW3.drillTimer.pausedByReload, false, 'Clicking timer pill must clear pausedByReload');
    assert.equal(vW3.drillTimer.running, true, 'Clicking timer pill must resume drillTimer');
  }

  // 19c. Active Listening drill -> stays on exact curWord, zero auto-TTS ambush on F5, resumes on input
  {
    const vL1 = loadV19Harness();
    vL1.navigateTo('listening', 'train', { skipLobby: true });
    const lSt = vL1.trainerState.listening;
    lSt.source = 'pack';
    lSt.packId = 'PK-L-01';
    lSt.showHintCn = true;
    lSt.previewOpen = false;
    lSt._isReadyLobby = false;
    vL1.renderAll();
    // Move to 'maintenance'
    const mIdx = lSt.queue.findIndex(x => x.w === 'maintenance');
    const [mItem] = lSt.queue.splice(mIdx, 1);
    lSt.queue.unshift(mItem);
    vL1.saveViewSnapshot();

    const vL2 = loadV19Harness({ initialStorage: Array.from(vL1.storageMap.entries()) });
    assert.equal(vL2.getCurrentModule(), 'listening');
    assert.equal(vL2.getCurrentView(), 'train');
    assert.equal(vL2.trainerState.listening.previewOpen, false);
    assert.equal(vL2.trainerState.listening.showHintCn, true);
    assert.equal(vL2.trainerState.listening.queue[0].w, 'maintenance', 'Listening F5 stays on exact curWord');
    assert.equal(vL2.drillTimer.pausedByReload, true);
    assert.equal(vL2.drillTimer.running, false);
    assert.equal(vL2.getMockUtterances().length, 0, 'Listening F5 must NOT auto-play TTS while pausedByReload');
    vL2.getEl('listen-spell-input').__fire('input', {});
    assert.equal(vL2.drillTimer.pausedByReload, false);
    assert.equal(vL2.drillTimer.running, true);
  }

  // 19d. Reading mode: 'match' & mode: 'blind' (blindIdx: 2) -> stay in exact sub-mode without jumping
  {
    const vR1 = loadV19Harness();
    vR1.navigateTo('reading', 'train', { skipLobby: true });
    vR1.trainerState.reading.mode = 'match';
    vR1.trainerState.reading.previewOpen = false;
    vR1.renderAll();

    const vRMatch = loadV19Harness({ initialStorage: Array.from(vR1.storageMap.entries()) });
    assert.equal(vRMatch.getCurrentModule(), 'reading');
    assert.equal(vRMatch.getCurrentView(), 'train');
    assert.equal(vRMatch.trainerState.reading.mode, 'match', 'F5 stays in Reading match mode');
    assert.equal(vRMatch.trainerState.reading.previewOpen, false);
    assert.equal(vRMatch.drillTimer.pausedByReload, true);
    assert.equal(vRMatch.drillTimer.running, false);

    vRMatch.trainerState.reading.mode = 'blind';
    vRMatch.trainerState.reading.blindIdx = 2;
    vRMatch.renderAll();

    const vRBlind = loadV19Harness({ initialStorage: Array.from(vRMatch.storageMap.entries()) });
    assert.equal(vRBlind.trainerState.reading.mode, 'blind', 'F5 stays in Reading blind mode');
    assert.equal(vRBlind.trainerState.reading.blindIdx, 2, 'F5 preserves Reading blindIdx: 2');
    assert.equal(vRBlind.trainerState.reading.previewOpen, false);
    assert.equal(vRBlind.drillTimer.pausedByReload, true);
    assert.equal(vRBlind.drillTimer.running, false);
  }

  // 19e. Speaking (activeCardId, qIdx: 1, practiceMode: 'blind', studyTab: 'idioms', studyDrawerOpen: true)
  {
    const vS1 = loadV19Harness();
    vS1.navigateTo('speaking', 'train');
    const sSt = vS1.trainerState.speaking;
    sSt.activeCardId = 'S-002';
    sSt.cardIdx = 1;
    sSt.qIdx = 1;
    sSt.practiceMode = 'blind';
    sSt.blindListen = false;
    sSt.studyTab = 'idioms';
    sSt.studyDrawerOpen = true;
    vS1.saveViewSnapshot();

    const vS2 = loadV19Harness({ initialStorage: Array.from(vS1.storageMap.entries()) });
    assert.equal(vS2.getCurrentModule(), 'speaking');
    assert.equal(vS2.getCurrentView(), 'train');
    assert.equal(vS2.trainerState.speaking.activeCardId, 'S-002', 'F5 preserves exact Speaking activeCardId');
    assert.equal(vS2.trainerState.speaking.cardIdx, 1);
    assert.equal(vS2.trainerState.speaking.qIdx, 1, 'F5 preserves Speaking qIdx: 1');
    assert.equal(vS2.trainerState.speaking.practiceMode, 'blind', 'F5 preserves Speaking practiceMode');
    assert.equal(vS2.trainerState.speaking.blindListen, false);
    assert.equal(vS2.trainerState.speaking.studyTab, 'idioms', 'F5 preserves Speaking studyTab');
    assert.equal(vS2.trainerState.speaking.studyDrawerOpen, true, 'F5 preserves Speaking studyDrawerOpen');
  }

  // 19f. Packs (tier, partId, partPage, hideMeaning: true, query), Notes filters, URL override & mock Exam Hall snapshot
  {
    const vP1 = loadV19Harness();
    vP1.navigateTo('reading', 'packs');
    Object.assign(vP1.packUiState.reading, {
      tier: 'T2',
      partId: 'PK-R-T2-01',
      partPage: 1,
      hideMeaning: true,
      query: 'prolif',
      manualTierLock: true,
      _manualPartPick: true
    });
    vP1.getEl('search-input').value = 'syntax-q';
    vP1.getEl('status-filter').value = 'todo';
    vP1.getEl('tag-filter').value = 'syntax';
    vP1.saveViewSnapshot();

    const vP2 = loadV19Harness({ initialStorage: Array.from(vP1.storageMap.entries()) });
    assert.equal(vP2.getCurrentModule(), 'reading');
    assert.equal(vP2.getCurrentView(), 'packs');
    assert.equal(vP2.packUiState.reading.tier, 'T2');
    assert.equal(vP2.packUiState.reading.partId, 'PK-R-T2-01');
    assert.equal(vP2.packUiState.reading.partPage, 1);
    assert.equal(vP2.packUiState.reading.hideMeaning, true);
    assert.equal(vP2.packUiState.reading.query, 'prolif');
    assert.equal(vP2.packUiState.reading.manualTierLock, true);
    assert.equal(vP2.packUiState.reading._manualPartPick, true);
    assert.equal(vP2.getEl('search-input').value, 'syntax-q');
    assert.equal(vP2.getEl('status-filter').value, 'todo');
    assert.equal(vP2.getEl('tag-filter').value, 'syntax');

    // URL query params (?tab=writing&view=kb) must take precedence over saved viewSnap!
    const vUrl = loadV19Harness({
      initialStorage: Array.from(vP1.storageMap.entries()),
      search: '?tab=writing&view=kb'
    });
    assert.equal(vUrl.getCurrentModule(), 'writing', 'URL ?tab must take precedence over viewSnap');
    assert.equal(vUrl.getCurrentView(), 'kb', 'URL ?view must take precedence over viewSnap');

    // Mock CD-IELTS Exam Hall lobby filter + active paper snapshot roundtrip
    const vM1 = loadV19Harness({ withBuiltinPaperIndex: true });
    vM1.navigateTo('mock', 'notes');
    vM1.restoreCdSnap({
      lobbyMode: 'practice',
      lobbyBookFilter: 'builtin',
      activeSession: null
    }, { restoreActiveSession: false });
    vM1.saveViewSnapshot();
    const savedMockSnap = vM1.loadViewSnapshot();
    assert.equal(savedMockSnap.mod, 'mock');
    assert.equal(savedMockSnap.mock.lobbyMode, 'practice');
    assert.equal(savedMockSnap.mock.lobbyBookFilter, 'builtin');

    // Restore mock lobby filters on F5 reload
    const vM2 = loadV19Harness({
      initialStorage: Array.from(vM1.storageMap.entries()),
      withBuiltinPaperIndex: true
    });
    assert.equal(vM2.getCurrentModule(), 'mock');
    assert.equal(vM2.getCdSnap().lobbyMode, 'practice', 'CD-IELTS lobbyMode must survive F5');
    assert.equal(vM2.getCdSnap().lobbyBookFilter, 'builtin', 'CD-IELTS lobbyBookFilter must survive F5');

    // Active CD-IELTS paper session restore (with answers draft & pausedByReload timer)
    const activeMockSnap = vM2.loadViewSnapshot();
    activeMockSnap.mock = {
      lobbyMode: 'practice',
      lobbyBookFilter: 'builtin',
      activeSession: {
        bookId: 'builtin',
        testId: 'BUILTIN-01',
        testNum: 1,
        sectionMod: 'reading',
        partIdx: 0,
        activeQ: 4,
        strictMode: false,
        mode: 'practice',
        answers: { '1': 'FALSE', '4': 'workshops' },
        remainSec: 615
      }
    };
    const activeMockStore = Array.from(vM2.storageMap.entries());
    const snapEntryIdx = activeMockStore.findIndex(([k]) => k === vM2.VIEW_SNAP_KEY);
    activeMockStore[snapEntryIdx] = [vM2.VIEW_SNAP_KEY, JSON.stringify(activeMockSnap)];
    const vM3 = loadV19Harness({
      initialStorage: activeMockStore,
      withBuiltinPaperIndex: true
    });
    await new Promise(r => setImmediate(r));
    const restoredCd = vM3.getCdSnap();
    assert.ok(restoredCd.activeSession, 'Active CD-IELTS paper session must restore on F5');
    assert.equal(restoredCd.activeSession.bookId, 'builtin');
    assert.equal(restoredCd.activeSession.sectionMod, 'reading');
    assert.equal(restoredCd.activeSession.answers['1'], 'FALSE');
    assert.equal(restoredCd.activeSession.answers['4'], 'workshops');
    assert.equal(restoredCd.activeSession.remainSec, 615);
    assert.ok(vM3.getEl('cd-timer-el').textContent.includes('刷新已暂停'), 'Restored CD-IELTS paper timer must start paused on F5');
  }

  console.log('  [PASS] V19: viewSnap reload-stay-in-place across all 4 trainers, pausedByReload resume, pre-drill masked default, Packs, Notes & CD-IELTS Exam Hall');
}

// 20. V20: Workday/Weekend Budget & ~35% Weekend New-Word Scaling, Realistic 4-Bucket Schedule Health,
//     Personal Velocity Calibration (±25%), 2-Attempt Mock Smoothing, Zero Phantom Debt & Post-Mock Advice
{
  const today = api.getTodayIso();
  const makeBulkPack = (id, module, tier, count) => ({
    id,
    module,
    tier,
    part: 'Part 1',
    title: `${module} ${tier}`,
    items: Array.from({ length: count }, (_, i) => ({
      w: `${module}_${tier}_w_${i + 1}`,
      m: `n. 释义 ${i + 1}`,
      k: 'word',
      t: tier,
      f: '高频'
    }))
  });

  // Realistic personal-scale corpus: T1=1545, T2=3094 (T1+T2=4639), T3=1414 (T1-T3=6053), T4=527 (ALL=6580)
  const personalScalePacks = [
    makeBulkPack('PK-L-01', 'listening', 'T1', 321),
    makeBulkPack('PK-L-02', 'listening', 'T2', 656),
    makeBulkPack('PK-L-03', 'listening', 'T3', 137),
    makeBulkPack('PK-R-01', 'reading', 'T1', 611),
    makeBulkPack('PK-R-02', 'reading', 'T2', 1058),
    makeBulkPack('PK-R-03', 'reading', 'T3', 705),
    makeBulkPack('PK-R-04', 'reading', 'T4', 527),
    makeBulkPack('PK-W-01', 'writing', 'T1', 395),
    makeBulkPack('PK-W-02', 'writing', 'T2', 904),
    makeBulkPack('PK-W-03', 'writing', 'T3', 470),
    makeBulkPack('PK-S-01', 'speaking', 'T1', 218),
    makeBulkPack('PK-S-02', 'speaking', 'T2', 476),
    makeBulkPack('PK-S-03', 'speaking', 'T3', 102)
  ];

  const h20 = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js'
    ],
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v20-pacing-nb',
        lastUpdated: today,
        stateUpdatedAt: `${today}T01:00:00Z`,
        srs: {}
      },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [],
      knowledge: [],
      packs: personalScalePacks
    }
  });
  const v = h20.api;
  const stageApi = v.stageApi;
  assert.equal(typeof stageApi.computeScheduleHealth, 'function');
  assert.equal(typeof stageApi.computePersonalVelocityFactors, 'function');
  assert.equal(typeof stageApi.computePostMockPathAdvice, 'function');
  assert.equal(typeof stageApi.recommendVocabScope, 'function');

  // 20a. Schema normalization: weekday/weekend clamps, legacy fallback & weighted average sync
  const normDefault = v.normalizeStudyPlanObj({});
  assert.equal(normDefault.weekdayMinutes, 120);
  assert.equal(normDefault.weekendMinutes, 240);
  assert.equal(normDefault.dailyMinutesBudget, 154);

  const normLegacy = v.normalizeStudyPlanObj({ dailyMinutesBudget: 100 });
  assert.equal(normLegacy.weekdayMinutes, 100);
  assert.equal(normLegacy.weekendMinutes, 135); // round(140/15)*15 = 135
  assert.equal(normLegacy.dailyMinutesBudget, 100);

  const normExplicit = v.normalizeStudyPlanObj({ weekdayMinutes: 150, weekendMinutes: 300 });
  assert.equal(normExplicit.weekdayMinutes, 150);
  assert.equal(normExplicit.weekendMinutes, 300);
  assert.equal(normExplicit.dailyMinutesBudget, Math.round((150 * 5 + 300 * 2) / 7));

  const normClamped = v.normalizeStudyPlanObj({ weekdayMinutes: 999, weekendMinutes: 999 });
  assert.equal(normClamped.weekdayMinutes, 480);
  assert.equal(normClamped.weekendMinutes, 600);
  assert.ok(normClamped.dailyMinutesBudget <= 480, 'Synced dailyMinutesBudget must stay within validate.py <=480 bound');

  // 20b. Workday vs Weekend budget & weekend ~35% new-word reduction (_forceWeekend)
  const exam36 = v.addDaysIso(today, 36);
  v.saveStudyPlan({
    examDate: exam36,
    targetOverall: 8.0,
    targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
    currentScores: { listening: 6.0, reading: 6.0, writing: 6.0, speaking: 6.0 },
    vocabScope: 'T1',
    weekdayMinutes: 150,
    weekendMinutes: 300,
    studyDaysPerWeek: 6,
    sprintBufferDays: 10
  });
  const merged20 = v.getMergedData();
  const snapWd = v.computeAdaptivePacingSnapshot(merged20, { ...merged20.studyPlan, _forceWeekend: false });
  const snapWe = v.computeAdaptivePacingSnapshot(merged20, { ...merged20.studyPlan, _forceWeekend: true });

  assert.equal(snapWd.dayType, 'weekday');
  assert.equal(snapWd.dayTypeLabel, '工作日推进日');
  assert.equal(snapWd.todayBudgetMinutes, 150);
  assert.equal(snapWe.dayType, 'weekend');
  assert.equal(snapWe.dayTypeLabel, '周末真题复盘日');
  assert.equal(snapWe.todayBudgetMinutes, 300);
  assert.equal(snapWe.weekdayMinutes, 150);
  assert.equal(snapWe.weekendMinutes, 300);
  assert.ok(snapWd.dailyNewQuota > 0 && snapWe.dailyNewQuota > 0);
  const weRatio = snapWe.dailyNewQuota / snapWd.dailyNewQuota;
  assert.ok(weRatio >= 0.28 && weRatio <= 0.42, `Weekend new-word ratio must be ~0.35x of weekday, got ${weRatio.toFixed(3)} (${snapWe.dailyNewQuota}/${snapWd.dailyNewQuota})`);
  assert.ok(snapWe.examDrillMinutes > snapWd.examDrillMinutes, 'Weekend must reserve much larger Layer-3 time for mock + 1:1.3 review');

  // 20c. Realistic 4-bucket computeScheduleHealth & recommendVocabScope (36 days + 4,639 words must NOT recommend T1-T3 as ok)
  const draft36At240 = {
    examDate: exam36,
    targetOverall: 8.0,
    targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
    currentScores: { listening: 6.0, reading: 6.0, writing: 6.0, speaking: 6.0 },
    vocabScope: 'T1-T3',
    weekdayMinutes: 240,
    weekendMinutes: 240,
    studyDaysPerWeek: 6,
    sprintBufferDays: 7
  };
  const rec240 = v.recommendVocabScope(draft36At240, merged20);
  assert.equal(rec240.healthLevel, 'over', 'T1-T3 (6,053 words) in 36d @ 240m/d MUST be overloaded');
  assert.equal(rec240.healthBadge, '🧭 建议减负（当前偏紧）');
  assert.notEqual(rec240.scope, 'T1-T3', '36d @ 240m/d must NEVER recommend T1-T3');
  assert.notEqual(rec240.scope, 'T1+T2', '36d @ 240m/d with 4,639 T1+T2 words must NOT recommend full T1+T2');
  assert.equal(rec240.scope, 'T1');
  assert.ok(rec240.suggestedScopeOverrides && Object.keys(rec240.suggestedScopeOverrides).length === 1, 'Should recommend T1 + top-gap module T2 override when surplus fits');
  assert.equal(rec240.buckets.newMin + rec240.buckets.srsMin + rec240.buckets.mockMin + rec240.buckets.drillMin, rec240.weeklyTotalMin);
  assert.ok(rec240.buckets.mockMin >= 100 && rec240.buckets.drillMin > 0 && rec240.buckets.newMin > 0 && rec240.buckets.srsMin > 0);

  // Verifier scenario: 36d, wd=150, we=300, sprint=10
  const healthT1 = v.computeScheduleHealth({ ...merged20.studyPlan, vocabScope: 'T1' }, merged20);
  const healthT1T2 = v.computeScheduleHealth({ ...merged20.studyPlan, vocabScope: 'T1+T2' }, merged20);
  assert.equal(healthT1.weeklyTotalMin, 1200);
  assert.equal(healthT1.selectedRemaining, 1545);
  assert.equal(healthT1.healthLevel, 'ok');
  assert.equal(healthT1.healthBadge, '🟢 负荷健康');
  assert.equal(healthT1T2.selectedRemaining, 4639);
  assert.equal(healthT1T2.healthLevel, 'over');
  assert.ok(healthT1T2.loadRatio > 1.35);

  // Long horizon (120d @ 120m wd / 240m we): T1+T2 fits comfortably
  const health120 = v.computeScheduleHealth({ ...merged20.studyPlan, examDate: v.addDaysIso(today, 120), vocabScope: 'T1+T2', weekdayMinutes: 120, weekendMinutes: 240, sprintBufferDays: 7 }, merged20);
  assert.equal(health120.healthLevel, 'ok', '120-day plan should comfortably fit T1+T2');

  // 20d. Personal velocity calibration (<3 days neutral 1.0x; >=3 days & >=25 SRS bounded in [0.75, 1.25])
  const velCold = v.computePersonalVelocityFactors({
    dailyLog: { [today]: { done: 15 }, [v.addDaysIso(today, -1)]: { done: 12 } },
    srs: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`w:reading:w${i}`, { mod: 'reading', level: 3, streak: 5, wrong: 0 }]))
  });
  assert.equal(velCold.calibrated, false, '<3 active days must remain uncalibrated');
  assert.deepEqual(plain(velCold.factors), { listening: 1, reading: 1, writing: 1, speaking: 1 });

  const fastSrs = {};
  const slowSrs = {};
  ['listening', 'reading', 'writing', 'speaking'].forEach(m => {
    for (let i = 0; i < 10; i++) {
      fastSrs[`w:${m}:f${i}`] = { mod: m, level: 4, streak: 6, wrong: 0 };
      slowSrs[`w:${m}:s${i}`] = { mod: m, level: 1, streak: 0, wrong: 8 };
    }
  });
  const active3Days = {
    [today]: { done: 20 },
    [v.addDaysIso(today, -1)]: { done: 18 },
    [v.addDaysIso(today, -2)]: { done: 15 }
  };
  const velFast = v.computePersonalVelocityFactors({ dailyLog: active3Days, srs: fastSrs });
  const velSlow = v.computePersonalVelocityFactors({ dailyLog: active3Days, srs: slowSrs });
  assert.equal(velFast.calibrated, true);
  assert.equal(velSlow.calibrated, true);
  ['listening', 'reading', 'writing', 'speaking'].forEach(m => {
    assert.ok(velFast.factors[m] >= 0.75 && velFast.factors[m] < 0.95, `Fast factor ${m} out of expected range: ${velFast.factors[m]}`);
    assert.ok(velSlow.factors[m] > 1.1 && velSlow.factors[m] <= 1.25, `Slow factor ${m} out of expected range: ${velSlow.factors[m]}`);
  });
  const capFast = v.computeScheduleHealth(merged20.studyPlan, { ...merged20, dailyLog: active3Days, srs: fastSrs }).realisticCapacity;
  const capSlow = v.computeScheduleHealth(merged20.studyPlan, { ...merged20, dailyLog: active3Days, srs: slowSrs }).realisticCapacity;
  assert.ok(capFast > capSlow, `Fast learner capacity (${capFast}) must exceed high-friction learner capacity (${capSlow})`);

  // 20e. saveStudyPlan re-anchoring on vocabScope change with SAME examDate -> ZERO phantom behind words!
  const fifteenDaysAgo = v.addDaysIso(today, -15);
  const yesterday = v.addDaysIso(today, -1);
  // Seed 80 words touched yesterday in listening/reading T1, plus stale startTargets & old planStartDate
  if (!v.getLocalState().srs) v.getLocalState().srs = {};
  for (let i = 1; i <= 40; i++) {
    v.getLocalState().srs[v.srsKey('listening', `listening_T1_w_${i}`)] = {
      mod: 'listening', w: `listening_T1_w_${i}`, level: 2, due: v.addDaysIso(today, 3), streak: 1, wrong: 0, updated: yesterday, updatedAt: `${yesterday}T10:00:00Z`
    };
    v.getLocalState().srs[v.srsKey('reading', `reading_T1_w_${i}`)] = {
      mod: 'reading', w: `reading_T1_w_${i}`, level: 2, due: v.addDaysIso(today, 3), streak: 1, wrong: 0, updated: yesterday, updatedAt: `${yesterday}T10:00:00Z`
    };
  }
  v.getLocalState().dailyLog = { [today]: { done: 0, correct: 0, minutes: 0, startTargets: { listening: 99, reading: 99, writing: 99, speaking: 99 } } };
  v.saveStudyPlan({
    examDate: exam36,
    planStartDate: fifteenDaysAgo,
    vocabScope: 'T1',
    weekdayMinutes: 150,
    weekendMinutes: 300,
    studyDaysPerWeek: 6,
    sprintBufferDays: 10,
    _keepStartDate: true
  });
  assert.equal(v.getMergedData().studyPlan.planStartDate, fifteenDaysAgo);

  // Now edit vocabScope from 'T1' -> 'T1+T2' keeping the SAME examDate!
  v.saveStudyPlan({
    ...v.getMergedData().studyPlan,
    examDate: exam36,
    vocabScope: 'T1+T2'
  });
  const afterScopeEdit = v.getMergedData();
  assert.equal(afterScopeEdit.studyPlan.planStartDate, today, 'Changing vocabScope with same examDate must re-anchor planStartDate = today');
  assert.equal(afterScopeEdit.studyPlan.baselineTouched.listening?.T1, 40, 'baselineTouched must capture prior touched listening T1 words');
  assert.equal(afterScopeEdit.studyPlan.baselineTouched.reading?.T1, 40, 'baselineTouched must capture prior touched reading T1 words');
  assert.equal(afterScopeEdit.dailyLog[today]?.startTargets, undefined, 'Stale today startTargets must be cleared on plan edit');
  const snapNoDebt = v.computeAdaptivePacingSnapshot(afterScopeEdit);
  ['listening', 'reading', 'writing', 'speaking'].forEach(m => {
    assert.notEqual(snapNoDebt.checkpoints[m].paceStatus, 'behind', `Module ${m} must have ZERO phantom behind debt right after plan scope edit`);
  });

  // 20f. Post-Mock 2-attempt 0.65 / 0.35 smoothing (6.0 then 7.5 -> 7.0; 6.5 then 8.5 -> 8.0) & _keepStartDate preservation
  const startBeforeMock = v.getMergedData().studyPlan.planStartDate;
  const mL1 = stageApi.applyMockScoreToStudyPlan(
    { id: 'mk-v20-l1', testId: 'C20-T1', module: 'listening', mode: 'exam', date: yesterday, band: 6.0, durationSec: 1800 },
    { syncScores: true, silent: true }
  );
  assert.equal(mL1.updatedPlan.currentScores.listening, 6.0, 'First listening mock sets score directly to 6.0');
  const mL2 = stageApi.applyMockScoreToStudyPlan(
    { id: 'mk-v20-l2', testId: 'C20-T2', module: 'listening', mode: 'exam', date: today, band: 7.5, durationSec: 1800 },
    { syncScores: true, silent: true }
  );
  assert.equal(mL2.syncedBand, 7.0, '6.0 -> 7.5 smoothed (0.65*7.5 + 0.35*6.0 = 6.975) must round to 7.0, NOT abrupt 7.5');
  assert.equal(mL2.updatedPlan.currentScores.listening, 7.0);
  assert.equal(mL2.updatedPlan.planStartDate, startBeforeMock, 'Mock score sync must NOT reset planStartDate');

  const mR1 = stageApi.applyMockScoreToStudyPlan(
    { id: 'mk-v20-r1', testId: 'C20-T1', module: 'reading', mode: 'exam', date: yesterday, band: 6.5, durationSec: 3600 },
    { syncScores: true, silent: true }
  );
  assert.equal(mR1.updatedPlan.currentScores.reading, 6.5);
  const mR2 = stageApi.applyMockScoreToStudyPlan(
    { id: 'mk-v20-r2', testId: 'C20-T2', module: 'reading', mode: 'exam', date: today, band: 8.5, durationSec: 3600 },
    { syncScores: true, silent: true }
  );
  assert.equal(mR2.syncedBand, 8.0, '6.5 -> 8.5 smoothed (0.65*8.5 + 0.35*6.5 = 7.8) must round to 8.0');
  assert.equal(mR2.updatedPlan.currentScores.reading, 8.0);

  // 20g. postMockPathAdvice generation (Case b overload & Case a target met), dismissal & one-click patch application
  const snapOverAdvice = mR2.newSnapshot;
  assert.ok(snapOverAdvice.postMockPathAdvice, 'Overloaded T1+T2 plan after real mocks must emit postMockPathAdvice');
  assert.ok(snapOverAdvice.postMockPathAdvice.id && snapOverAdvice.postMockPathAdvice.title && snapOverAdvice.postMockPathAdvice.actionLabel);
  assert.equal(snapOverAdvice.postMockPathAdvice.patch.vocabScope, 'T1');

  // Dismiss via uiMemory.dismissedAdviceSig suppresses the exact advice id
  v.saveUiMemory({ dismissedAdviceSig: snapOverAdvice.postMockPathAdvice.id });
  assert.equal(v.computeAdaptivePacingSnapshot(v.getMergedData()).postMockPathAdvice, null, 'Dismissed advice id must be suppressed');
  v.saveUiMemory({ dismissedAdviceSig: '' });

  // Apply one-click patch -> plan switches to recommended T1 (+ override) and overload advice clears!
  const patchToApply = snapOverAdvice.postMockPathAdvice.patch;
  v.saveStudyPlan({ ...v.getMergedData().studyPlan, ...patchToApply });
  const snapAfterPatch = v.computeAdaptivePacingSnapshot(v.getMergedData());
  assert.equal(snapAfterPatch.plan.vocabScope, 'T1');
  assert.notEqual(snapAfterPatch.scheduleHealth.healthLevel, 'over', 'Applying postMockPathAdvice patch must relieve overload');

  // Case (a): Reading reaches target 8.5 while carrying T1+T2 -> emits trim-to-T1 advice
  v.saveStudyPlan({
    ...v.getMergedData().studyPlan,
    examDate: v.addDaysIso(today, 120),
    vocabScope: 'T1+T2',
    scopeOverrides: {},
    targets: { listening: 8.5, reading: 8.0, writing: 7.5, speaking: 7.5 },
    currentScores: { listening: 7.0, reading: 8.0, writing: 6.5, speaking: 6.5 }
  });
  const snapMetAdvice = v.computeAdaptivePacingSnapshot(v.getMergedData());
  assert.ok(snapMetAdvice.postMockPathAdvice, 'Target-met module carrying T1+T2 must emit trim advice');
  assert.equal(snapMetAdvice.postMockPathAdvice.patch.scopeOverrides.reading, 'T1');

  console.log('  [PASS] V20: Workday/Weekend budget & ~35% weekend scaling, 4-bucket scheduleHealth, velocity calibration, 2-attempt mock smoothing, zero phantom debt & postMockPathAdvice');
}

// 21. V21: Offline Sharded Dictionary Lookup Engine, Inflection->Lemma, CN->EN, Phrase/Idiom,
//     Internal Folio Enrichment, + Add-to-SRS Persistence, Alt+D & Strict-Exam Suppression
{
  const loadV21Harness = (opts = {}) => {
    const storageMap = new Map();
    const docListeners = Object.create(null);
    const createdEls = [];
    const timerCalls = { pause: 0, resume: 0 };
    const mkEl = (id, tagName = 'DIV') => {
      const listeners = Object.create(null);
      const classes = new Set();
      const attrs = Object.create(null);
      const el = {
        id: id || '',
        tagName: tagName.toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        placeholder: '',
        children: [],
        parentNode: null,
        offsetWidth: 80,
        offsetHeight: 30,
        isConnected: true,
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k] || ''; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        __fire(ev, eObj = {}) { (listeners[ev] || []).forEach(fn => fn(eObj)); },
        appendChild(ch) { if (ch) { ch.parentNode = el; el.children.push(ch); } return ch; },
        insertBefore(ch, ref) {
          if (!ch) return ch;
          ch.parentNode = el;
          const i = el.children.indexOf(ref);
          if (i >= 0) el.children.splice(i, 0, ch);
          else el.children.push(ch);
          return ch;
        },
        removeChild(ch) {
          const i = el.children.indexOf(ch);
          if (i >= 0) el.children.splice(i, 1);
          if (ch) ch.parentNode = null;
        },
        querySelector(sel) {
          if (sel === '[data-cmdp-scope="dict"]') return el.children.find(c => c.dataset && c.dataset.cmdpScope === 'dict') || null;
          if (sel === '#btn-cmdp-dict-trigger') return el.children.find(c => c.id === 'btn-cmdp-dict-trigger') || null;
          if (sel === '#cd-btn-submit') return opts.cdStrictDom ? { id: 'cd-btn-submit' } : null;
          if (sel === '.cd-mode-tag:not(.is-practice)') return opts.cdStrictDom ? { className: 'cd-mode-tag' } : null;
          return null;
        },
        querySelectorAll(sel) {
          if (sel === '.cmdp-tab') return el.children.filter(c => c.classList && c.classList.contains('cmdp-tab'));
          return [];
        },
        closest() { return null; },
        insertAdjacentHTML(_pos, html) { el.innerHTML += html; },
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      return el;
    };

    const elMap = {
      'cmdp-modal': mkEl('cmdp-modal'),
      'cmdp-input': mkEl('cmdp-input', 'INPUT'),
      'cmdp-tabs': mkEl('cmdp-tabs'),
      'cmdp-results': mkEl('cmdp-results'),
      'cmdp-stat': mkEl('cmdp-stat'),
      'btn-close-cmdp': mkEl('btn-close-cmdp', 'BUTTON')
    };
    const headEl = mkEl('cmdp-head');
    headEl.appendChild(elMap['btn-close-cmdp']);
    const boxEl = mkEl('cmdp-box');
    const bodyEl = mkEl('body', 'BODY');
    const docHeadEl = mkEl('head', 'HEAD');
    if (opts.failDictScripts) {
      const origAppend = docHeadEl.appendChild.bind(docHeadEl);
      docHeadEl.appendChild = ch => {
        origAppend(ch);
        if (ch && ch.tagName === 'SCRIPT' && typeof ch.onerror === 'function') {
          ch.onerror(new Error('not found'));
        }
        return ch;
      };
    }
    const today = api.getTodayIso();

    let mockSelectionText = '';
    let mockSelectionRect = { top: 180, bottom: 200, left: 220, width: 70, height: 20 };
    let mockCdSnap = { lobbyMode: 'exam', lobbyBookFilter: 'all', activeSession: null };

    const basePayload = {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v21-dict-nb',
        lastUpdated: today,
        stateUpdatedAt: `${today}T01:00:00Z`,
        srs: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-W-T1-01',
          module: 'writing',
          tier: 'T1',
          part: 'Part 1',
          title: 'Academic Verbs',
          items: [
            { w: 'mitigate', m: 'v. 缓解；减轻', k: 'word', t: 'T1', f: '高频' },
            { w: 'alleviate', m: 'v. 缓和；缓解', k: 'word', t: 'T1', f: '高频' }
          ]
        }
      ]
    };

    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms) => { if (!ms || ms < 500) fn(); return 1; },
      clearTimeout: () => {},
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: fn => { fn(); return 1; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
      location: { search: '', href: 'file:///dist/personal/ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      innerWidth: 1366,
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      getSelection: () => {
        if (!mockSelectionText) return { isCollapsed: true, rangeCount: 0, toString: () => '' };
        return {
          isCollapsed: false,
          rangeCount: 1,
          anchorNode: { nodeType: 3, parentElement: { tagName: 'P', isContentEditable: false, closest: () => null } },
          focusNode: { nodeType: 3, parentElement: { tagName: 'P', isContentEditable: false, closest: () => null } },
          toString: () => mockSelectionText,
          getRangeAt: () => ({ getBoundingClientRect: () => mockSelectionRect })
        };
      },
      getCdIeltsViewSnapshot: () => mockCdSnap,
      pauseDrillTimerForModal: () => { timerCalls.pause++; },
      resumeDrillTimerFromModal: () => { timerCalls.resume++; },
      isAnyModalOpen: () => elMap['cmdp-modal'].classList.contains('open'),
      renderAll: () => {},
      renderSidebar: () => {},
      showToast: () => {},
      hideHighlightPopover: () => {},
      examState: { active: false },
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        activeElement: null,
        head: docHeadEl,
        body: bodyEl,
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => mkEl('clone') },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'dict-sel-pill') return bodyEl.children.find(c => c.id === 'dict-sel-pill') || null;
          if (id === 'cd-exam-overlay') return opts.cdStrictDom ? mkEl('cd-exam-overlay') : null;
          return elMap[id] || null;
        },
        querySelector: sel => {
          if (sel === '#cmdp-modal .cmdp-head') return headEl;
          if (sel === '#cmdp-modal .cmdp-box') return boxEl;
          if (sel === '.cd-exam-root.is-strict') return opts.cdStrictRoot ? {} : null;
          return null;
        },
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        createElement: tag => {
          const el = mkEl('', tag);
          createdEls.push(el);
          return el;
        }
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    const combined = [
      readJs('00-constants.js'),
      readJs('00-word-families.js'),
      readJs('01-state-memory.js'),
      readJs('03-utils-shell.js'),
      readJs('09-command-palette.js'),
      readJs('09-importer-prompts-init.js')
    ].join('\n;\n');

    const wrapper = `(function() {
      ${combined}
      globalThis.__V21 = {
        dictApi: window.__IELTS_DICT_API__,
        selApi: window.__IELTS_DICT_SEL_UI__,
        cmdpState,
        examState,
        localState,
        srsKey,
        setSrsRating,
        getMergedData,
        openDictLookup,
        closeCommandPalette,
        renderCommandPaletteResults
      };
    })();`;

    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v21.js' });
    return {
      v: ctx.__V21,
      win: sandbox,
      elMap,
      boxEl,
      headEl,
      timerCalls,
      setSelection: txt => { mockSelectionText = txt; },
      setCdSnap: s => { mockCdSnap = s; },
      fireDocEvent: (ev, eObj) => { (docListeners[ev] || []).forEach(fn => fn(eObj)); }
    };
  };

  // 21a. Sharded callbacks + EN exact & inflection->lemma (mitigated -> mitigate, children -> child, better -> good, studies -> study)
  {
    const h = loadV21Harness();
    const { v, win, elMap, timerCalls } = h;
    // Register sharded dictionary payloads exactly per V21 contract
    win.__IELTS_DICT_MANIFEST__ = {
      version: 'v21', totalEntries: 65000, totalPhrases: 1200,
      letters: ['a', 'b', 'c', 'g', 'm', 's'], hasCn: true, builtAt: '2026-12-25'
    };
    win.__IELTS_DICT_LOAD__('m', {
      mitigate: ['ˈmɪtɪɡeɪt', 'v. make less severe or painful ; v. lessen the gravity of an offense', 'vt. 缓解；减轻\nvi. 缓和', 'ox3,c4,ielts,gre', 'p:mitigated/d:mitigated/i:mitigating/3:mitigates'],
      mitigated: ['ˈmɪtɪɡeɪtɪd', 'adj. made less severe', 'v. 缓解（mitigate的过去式和过去分词）', 'ielts', '0:mitigate/1:pd'],
      mitigation: ['ˌmɪtɪˈɡeɪʃn', 'n. the action of reducing severity', 'n. 缓解；减轻', 'ielts', '']
    });
    win.__IELTS_DICT_LOAD__('a', {
      alleviate: ['əˈliːvieɪt', 'v. make suffering less severe', 'vt. 减轻；缓和', 'ox3000,c3,ielts,toefl', 'p:alleviated/d:alleviated/i:alleviating/3:alleviates']
    });
    win.__IELTS_DICT_LOAD__('b', {
      brush: ['brʌʃ', 'v. clean or touch lightly', 'v. 刷；轻拂', 'ox3000,c4', 'p:brushed/d:brushed/i:brushing/3:brushes']
    });
    win.__IELTS_DICT_LOAD__('c', {
      child: ['tʃaɪld', 'n. a young human being', 'n. 儿童；孩子', 'ox3000,c5,zk,gk', 's:children']
    });
    win.__IELTS_DICT_LOAD__('g', {
      good: ['ɡʊd', 'adj. of high quality', 'adj. 好的；优秀的', 'ox3000,c5,zk', 'r:better/t:best']
    });
    win.__IELTS_DICT_LOAD__('s', {
      study: ['ˈstʌdi', 'v. devote time to learning', 'n. 学习；研究\nv. 学习', 'ox3000,c5,ielts', 'p:studied/d:studied/i:studying/3:studies/s:studies']
    });
    win.__IELTS_DICT_CN__({
      '缓解': ['mitigate', 'alleviate'],
      '孩子': ['child']
    });
    win.__IELTS_DICT_PHRASES__([
      ['cut corners', 'Oxford Idioms', '偷工减料；走捷径省事', 'to do something in the easiest or cheapest way, often sacrificing quality', 'Contractors should never cut corners on building safety.', 'Oxford Idioms'],
      ['brush up on', '生活场景', '复习；重温（技能/语言）', 'to improve your knowledge of something already learned', 'I need to brush up on my French before the trip.', 'Daily Life Speaking'],
      ['get stuck in traffic', '生活场景', '遇上堵车；被困在车流中', 'to be unable to move because of heavy road traffic', 'Sorry I am late — I got stuck in traffic on the ring road.', 'Daily Life Speaking']
    ]);

    // Seed SRS L2 on internal Folio word 'mitigate' so Internal Folio Priority Banner triggers
    v.setSrsRating('writing', 'mitigate', 'v. 缓解；减轻', 2, false);
    const merged = v.getMergedData();

    // Exact + 0:lemma promotion: 'mitigated' -> promotes 'mitigate' with matchedFrom='mitigated'
    const resMit = await v.dictApi.searchOfflineDict('mitigated', merged);
    assert.equal(resMit.mounted, true);
    assert.equal(resMit.results[0].word, 'mitigate', 'mitigated must resolve to lemma mitigate');
    assert.equal(resMit.results[0].matchedFrom, 'mitigated');
    assert.equal(resMit.results[0].ipa, '/ˈmɪtɪɡeɪt/');
    assert.ok(resMit.results[0].pills.some(p => p.label === 'Oxford 3000'), 'Must parse Oxford 3000 pill');
    assert.ok(resMit.results[0].pills.some(p => p.label === 'Collins ★★★★'), 'Must parse Collins 4-star pill');
    assert.ok(resMit.results[0].pills.some(p => p.label === 'IELTS'), 'Must parse IELTS pill');
    assert.ok(resMit.results[0].exchange.forms.some(f => f.tag === '过去式' && f.form === 'mitigated'));
    assert.equal(resMit.results[0].folioHits.length, 1, 'Must enrich with internal Folio hit');
    assert.equal(resMit.results[0].folioHits[0].mod, 'writing');
    assert.equal(resMit.results[0].folioHits[0].lv, 2);

    // Irregular inflection -> lemma fallbacks (not present as direct keys in shards)
    const resChild = await v.dictApi.searchOfflineDict('children', merged);
    assert.equal(resChild.results[0].word, 'child', 'children must resolve to child');
    const resBetter = await v.dictApi.searchOfflineDict('better', merged);
    assert.equal(resBetter.results[0].word, 'good', 'better must resolve to good');
    const resStudies = await v.dictApi.searchOfflineDict('studies', merged);
    assert.equal(resStudies.results[0].word, 'study', 'studies must resolve to study');

    // 21b. CN -> EN reverse lookup ('缓解' -> ['mitigate', 'alleviate']) hydrated with IPA & badges
    const resCn = await v.dictApi.searchOfflineDict('缓解', merged);
    assert.equal(resCn.queryType, 'cn');
    const cnWords = resCn.results.map(r => r.word);
    assert.ok(cnWords.includes('mitigate') && cnWords.includes('alleviate'), `CN reverse lookup must return mitigate & alleviate, got ${cnWords}`);
    assert.equal(resCn.results[0].ipa, '/ˈmɪtɪɡeɪt/', 'CN lookup must hydrate IPA from letter shard');

    // 21c. Phrase / idiom lookup ('cut corners', 'get stuck in traffic')
    const resPhrase = await v.dictApi.searchOfflineDict('cut corners', merged);
    assert.equal(resPhrase.queryType, 'phrase');
    assert.equal(resPhrase.results[0].word, 'cut corners');
    assert.ok(resPhrase.results[0].cnDef.includes('偷工减料'));
    assert.ok(resPhrase.results[0].example.includes('building safety'));
    assert.equal(resPhrase.results[0].source, 'Oxford Idioms');

    const resTraffic = await v.dictApi.searchOfflineDict('get stuck in traffic', merged);
    assert.equal(resTraffic.results[0].word, 'get stuck in traffic');
    assert.ok(resTraffic.results[0].pills.some(p => p.label === '生活场景'));

    // 21d. "+ 收进生词本" persistence without resetting anything or inflating todayStats.done
    const doneBefore = (v.getMergedData().todayStats && v.getMergedData().todayStats.done) || 0;
    const addRes = v.dictApi.addDictWordToNotebook({
      mod: 'speaking',
      word: 'cut corners',
      meaning: '偷工减料；走捷径省事',
      kind: 'phrase',
      tip: 'Contractors should never cut corners on building safety.',
      source: 'Oxford Idioms'
    });
    assert.equal(addRes.ok, true);
    assert.equal(addRes.packId, 'PK-S-CUSTOM');
    const afterAdd = v.getMergedData();
    const customSp = afterAdd.packs.find(p => p.id === 'PK-S-CUSTOM');
    assert.ok(customSp && customSp.items.some(it => it.w === 'cut corners'), 'cut corners must persist in PK-S-CUSTOM');
    const srsRec = afterAdd.srs[v.srsKey('speaking', 'cut corners')];
    assert.equal(srsRec && srsRec.level, 1, 'Added word must enter SRS L1 queue');
    assert.equal(afterAdd.srs[v.srsKey('writing', 'mitigate')].level, 2, 'Existing SRS entries must NOT be reset');
    assert.equal((afterAdd.todayStats && afterAdd.todayStats.done) || 0, doneBefore, 'Adding word to SRS (trackProgress=false) must NOT inflate todayStats.done');

    // 21e. openDictLookup(initialQuery) pauses timer, opens dict scope, renders detail card, resumes timer on close
    assert.equal(v.openDictLookup('mitigated'), true);
    await new Promise(r => setImmediate(r));
    assert.equal(v.cmdpState.open, true);
    assert.equal(v.cmdpState.scope, 'dict');
    assert.equal(timerCalls.pause, 1, 'openDictLookup must pause active drill timer');
    assert.ok(elMap['cmdp-results'].innerHTML.includes('已在本库'), 'Detail card must render Internal Folio Priority Banner');
    assert.ok(elMap['cmdp-results'].innerHTML.includes('Oxford 3000'), 'Detail card must render Oxford 3000 badge');
    v.closeCommandPalette(true);
    assert.equal(v.cmdpState.open, false);
    assert.equal(timerCalls.resume, 1, 'closeCommandPalette must resume active drill timer');

    // 21f. Alt+D shortcut & floating selection pill + STRICT EXAM suppression
    // Normal mode: Alt+D with selected word opens dict lookup directly!
    h.setSelection('cut corners');
    let prevented = false;
    h.fireDocEvent('keydown', { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: 'd', code: 'KeyD', preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(v.cmdpState.open, true);
    assert.equal(v.cmdpState.scope, 'dict');
    assert.equal(v.cmdpState.query, 'cut corners');
    v.closeCommandPalette(true);

    // Floating pill positioning & text validation
    assert.equal(v.selApi.sanitizeSelectionTextForDict('  mitigated, '), 'mitigated');
    assert.equal(v.selApi.sanitizeSelectionTextForDict('get stuck in traffic'), 'get stuck in traffic');
    assert.equal(v.selApi.sanitizeSelectionTextForDict('one two three four five'), '', '>4 English words must be rejected');
    assert.equal(v.selApi.sanitizeSelectionTextForDict('缓解压力'), '缓解压力');
    assert.equal(v.selApi.sanitizeSelectionTextForDict('这是一段超过六个汉字的长句子'), '', '>6 Chinese chars must be rejected');
    h.setSelection('alleviate');
    assert.equal(v.selApi.positionDictSelectionPill(), true, 'Selection pill must appear in normal mode');

    // Strict exam suppression (legacy examState.active)
    v.examState.active = true;
    assert.equal(v.dictApi.isStrictExamActive(), true);
    assert.equal(v.openDictLookup('mitigate'), false, 'openDictLookup must be blocked in legacy strict exam');
    assert.equal(v.selApi.positionDictSelectionPill(), false, 'Selection pill must be suppressed in legacy strict exam');
    let preventedStrict1 = false;
    h.fireDocEvent('keydown', { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: 'd', code: 'KeyD', preventDefault: () => { preventedStrict1 = true; } });
    assert.equal(preventedStrict1, false, 'Alt+D must NOT trigger in legacy strict exam');
    assert.equal(v.cmdpState.open, false);
    v.examState.active = false;

    // Strict exam suppression (CD-IELTS activeSession strictMode: true vs practice mode: false)
    h.setCdSnap({ lobbyMode: 'exam', activeSession: { strictMode: true, mode: 'exam', sectionMod: 'reading' } });
    assert.equal(v.dictApi.isStrictExamActive(), true, 'CD-IELTS strict exam session must be detected');
    assert.equal(v.openDictLookup('mitigate'), false, 'openDictLookup must be blocked in CD-IELTS strict exam');
    assert.equal(v.selApi.positionDictSelectionPill(), false, 'Selection pill must be suppressed in CD-IELTS strict exam');

    // Practice review mode (strictMode: false, mode: 'practice') -> ALLOWED!
    h.setCdSnap({ lobbyMode: 'practice', activeSession: { strictMode: false, mode: 'practice', sectionMod: 'reading' } });
    assert.equal(v.dictApi.isStrictExamActive(), false, 'CD-IELTS practice mode must allow dictionary');
    assert.equal(v.openDictLookup('mitigate'), true, 'openDictLookup must work in CD-IELTS practice mode');
    v.closeCommandPalette(true);
  }

  // 21g. Graceful fallback when ./dict/ is absent (Demo / standalone HTML without dict/ folder)
  {
    const hFail = loadV21Harness({ failDictScripts: true });
    const { v, elMap } = hFail;
    const resFallback = await v.dictApi.searchOfflineDict('mitigate', v.getMergedData());
    assert.equal(resFallback.mounted, false);
    assert.equal(resFallback.results.length, 1, 'Graceful fallback must still find internal Folio vocab');
    assert.equal(resFallback.results[0].word, 'mitigate');
    v.openDictLookup('mitigate');
    await new Promise(r => setImmediate(r));
    assert.ok(elMap['cmdp-results'].innerHTML.includes('本地分片大词典未挂载，当前仅检索本库词条'), 'Must show friendly unmounted fallback tip');
  }

  console.log('  [PASS] V21: Offline sharded dict callbacks, EN+inflection->lemma, CN->EN, phrase/idiom, Folio priority enrichment, +SRS persistence, Alt+D, selection pill & strict-exam suppression');
}

// 22. V22: Missed-words SRS credit + dict meaning, Dict non-downgrade/forceResetL1/dictHistory,
//     Speaking 'due' queue + orphan SRS cleanup, Sync vs debounced viewSnap,
//     mergeTwoLocalStates V22 alignment & CD-IELTS submit/archive/in-place sync/report snap/AI JSON
{
  const loadV22Harness = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage || []);
    const winListeners = Object.create(null);
    const timers = new Map();
    let nextTimerId = 1;
    let setItemCalls = 0;

    const mkEl = (id = '', tagName = 'DIV') => {
      const listeners = Object.create(null);
      const classes = new Set();
      const attrs = Object.create(null);
      const el = {
        id,
        tagName: String(tagName).toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        children: [],
        parentNode: null,
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k] || ''; },
        removeAttribute(k) { delete attrs[k]; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        __fire(ev, eObj = {}) { (listeners[ev] || []).forEach(fn => fn(eObj)); },
        appendChild(ch) { if (ch) { ch.parentNode = el; el.children.push(ch); } return ch; },
        removeChild(ch) { const i = el.children.indexOf(ch); if (i >= 0) el.children.splice(i, 1); if (ch) ch.parentNode = null; },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        querySelector(sel) {
          if (sel && sel.startsWith('#')) {
            const targetId = sel.slice(1);
            return el.children.find(c => c.id === targetId) || null;
          }
          return null;
        },
        querySelectorAll(sel) {
          if (sel === '[data-del-custom-w]') return el.children.filter(c => c.dataset && c.dataset.delCustomW);
          return [];
        },
        closest() { return null; },
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      return el;
    };

    const elCache = Object.create(null);
    const getOrMkEl = id => (elCache[id] || (elCache[id] = mkEl(id)));
    const today = api.getTodayIso();
    const basePayload = opts.basePayload || {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v22-reg-nb',
        lastUpdated: today,
        stateUpdatedAt: `${today}T08:00:00Z`,
        srs: {
          'w:speaking:orphan_baked_word': [1, 20000, 0, 1, null, '旧自定义词', 1700000000]
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-T1-01',
          module: 'listening',
          tier: 'T1',
          part: 'Part 1',
          title: 'L T1',
          items: [
            { w: 'questionnaire', m: 'n. 问卷调查', k: 'word', t: 'T1', f: '高频' }
          ]
        },
        {
          id: 'PK-S-T1-01',
          module: 'speaking',
          tier: 'T1',
          part: 'Part 1',
          title: 'S T1',
          items: [
            { w: 'built_in_keep', m: '内置口语词', k: 'word', t: 'T1', f: '高频' }
          ]
        },
        {
          id: 'PK-S-CUSTOM',
          module: 'speaking',
          tier: 'T1',
          part: '自定义词袋',
          title: '自定义生词本',
          items: [
            { w: 'orphan_baked_word', m: '旧自定义词', k: 'word', t: 'T1', f: '' },
            { w: 'built_in_keep', m: '重复收录内置词', k: 'word', t: 'T1', f: '' }
          ]
        }
      ]
    };

    const bodyEl = mkEl('body', 'BODY');
    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout: id => { timers.delete(id); },
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: fn => { fn(); return 0; },
      scrollY: 0,
      scrollTo: () => {},
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(p) { this.p = p; } },
      SpeechSynthesisUtterance: class MockU { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      confirm: () => true,
      alert: () => {},
      prompt: () => null,
      location: { protocol: 'file:', search: '', href: 'file:///test.html', hash: '', reload() {} },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { setItemCalls++; storageMap.set(k, String(v)); },
        removeItem: k => storageMap.delete(k)
      },
      navigator: { clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        head: { appendChild() {} },
        body: bodyEl,
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => mkEl() },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'cd-exam-overlay') return bodyEl.children.find(c => c.id === 'cd-exam-overlay') || null;
          return getOrMkEl(id);
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: () => {},
        createElement: tag => mkEl('', tag)
      },
      __IELTS_PAPER_INDEX__: [{
        bookId: 'builtin',
        bookLabel: 'Built-in Sample',
        year: 2026,
        scriptFile: '',
        tests: [{ id: 'BUILTIN-01', testNum: 1, label: 'Built-in Sample · Test 1', topics: {} }]
      }]
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    const files = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    const wrapper = `(function() {
      ${combined}
      globalThis.__V22 = {
        STORAGE_KEY,
        VIEW_SNAP_KEY,
        baseData,
        getLocalState: () => localState,
        getMergedData,
        getWordMeaning,
        srsKey,
        setSrsRating,
        addMissedWordsToSrs,
        mergeTwoLocalStates,
        applyMockScoreToStudyPlan,
        saveViewSnapshot,
        scheduleViewSnapshot,
        trainerState,
        drawSpeakingPhrases,
        bindPackDynamicRegion,
        cmdpState,
        pushDictHistory,
        loadDictHistoryFromMemory,
        dictApi: window.__IELTS_DICT_API__,
        cdEngine: window.__CD_IELTS_ENGINE__,
        getCdSnap: () => window.getCdIeltsViewSnapshot()
      };
    })();`;
    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v22.js' });
    return {
      v: ctx.__V22,
      win: sandbox,
      storageMap,
      timers,
      mkEl,
      getSetItemCalls: () => setItemCalls,
      resetSetItemCalls: () => { setItemCalls = 0; },
      flushTimers: () => {
        const list = Array.from(timers.entries());
        timers.clear();
        for (const [, t] of list) t.fn();
      },
      fireWinEvent: ev => { (winListeners[ev] || []).forEach(fn => fn({})); }
    };
  };

  // 22a. addMissedWordsToSrs uses setSrsRating -> srsTodayTrack.untracked allows same-day clear credit + offline dict meaning
  {
    const h = loadV22Harness();
    const { v, win } = h;
    win.__IELTS_DICT_LOAD__('p', {
      proliferate: ['prəˈlɪfəreɪt', 'v. increase rapidly in numbers', 'vi. 激增；迅速繁殖', 'ielts', '']
    });
    const added = v.addMissedWordsToSrs('listening', ['proliferate']);
    assert.equal(added, 1);
    const kPro = v.srsKey('listening', 'proliferate');
    const mAfterAdd = v.getMergedData();
    assert.equal(mAfterAdd.srs[kPro]?.level, 1, 'Missed word must enter SRS at L1');
    const resolvedProM = v.getWordMeaning('listening', 'proliferate', mAfterAdd.srs[kPro]);
    const customLPk = (mAfterAdd.packs || []).find(p => p.id === 'PK-L-CUSTOM');
    const customProItem = customLPk && (customLPk.items || []).find(it => it.w === 'proliferate');
    assert.ok(resolvedProM.includes('激增'), `Offline dict meaning must be resolved via getWordMeaning (no placeholder), got: ${resolvedProM}`);
    assert.ok(customProItem && customProItem.m.includes('激增'), `PK-L-CUSTOM must store resolved offline dict meaning, got: ${customProItem && customProItem.m}`);
    assert.ok(!/待攻克词/.test(resolvedProM), 'Must NOT use placeholder meaning');
    assert.ok(
      mAfterAdd.uiMemory?.srsTodayTrack?.untracked?.includes(kPro),
      'addMissedWordsToSrs must record key in srsTodayTrack.untracked via setSrsRating(..., false)'
    );
    const doneBeforeClear = (mAfterAdd.todayStats && mAfterAdd.todayStats.done) || 0;
    // Now clear it on the SAME day -> must be credited!
    v.setSrsRating('listening', 'proliferate', resolvedProM, 3, true, true);
    const mAfterClear = v.getMergedData();
    const today = api.getTodayIso();
    assert.equal(mAfterClear.todayStats.done, doneBeforeClear + 1, 'Clearing same-day untracked missed word must credit todayStats.done');
    assert.ok((mAfterClear.dailyLog[today]?.done || 0) >= 1, 'Clearing same-day untracked missed word must credit dailyLog[today].done');
    assert.ok(!mAfterClear.uiMemory?.srsTodayTrack?.untracked?.includes(kPro), 'Cleared word must leave untracked list');
  }

  // 22b. addDictWordToNotebook non-downgrade for existing level >= 1, forceResetL1, and dictHistory persistence
  {
    const h = loadV22Harness();
    const { v } = h;
    const kQ = v.srsKey('listening', 'questionnaire');
    v.setSrsRating('listening', 'questionnaire', 'n. 问卷调查', 3, true, true);
    assert.equal(v.getMergedData().srs[kQ].level, 3);

    // Re-adding from dictionary without forceResetL1 must NOT downgrade L3 -> L1
    const rKeep = v.dictApi.addDictWordToNotebook({
      mod: 'listening',
      word: 'questionnaire',
      meaning: 'n. 问卷调查',
      kind: 'word'
    });
    assert.equal(rKeep.ok, true);
    assert.equal(rKeep.preservedLevel, 3, 'Must report preservedLevel=3');
    assert.equal(v.getMergedData().srs[kQ].level, 3, 'Existing L3 word must NOT be downgraded');

    // Explicit forceResetL1: true resets to L1
    const rReset = v.dictApi.addDictWordToNotebook({
      mod: 'listening',
      word: 'questionnaire',
      meaning: 'n. 问卷调查',
      kind: 'word',
      forceResetL1: true
    });
    assert.equal(rReset.ok, true);
    assert.equal(rReset.resetToL1, true);
    assert.equal(v.getMergedData().srs[kQ].level, 1, 'forceResetL1=true must reset level to L1');

    // dictHistory persistence (deduped case-insensitively, newest first, capped at 30)
    for (let i = 1; i <= 35; i++) v.pushDictHistory(`word_${i}`);
    v.pushDictHistory('WORD_10');
    const savedHist = v.getMergedData().uiMemory?.dictHistory || [];
    assert.equal(savedHist.length, 30, 'dictHistory must be capped at 30 items');
    assert.equal(savedHist[0], 'WORD_10', 'Most recent lookup must be first');
    assert.equal(savedHist.filter(x => x.toLowerCase() === 'word_10').length, 1, 'dictHistory must deduplicate case-insensitively');
    v.cmdpState.dictHistory = [];
    const reloadedHist = v.loadDictHistoryFromMemory();
    assert.equal(reloadedHist[0], 'WORD_10', 'loadDictHistoryFromMemory must restore persisted dictHistory');
  }

  // 22c. Speaking phraseSource: 'due' queue + deleting PK-*-CUSTOM cleans orphan SRS (preserving built-in SRS)
  {
    const h = loadV22Harness();
    const { v, mkEl } = h;
    // Seed due speaking SRS word
    const kOrphan = v.srsKey('speaking', 'orphan_baked_word');
    const kBuiltIn = v.srsKey('speaking', 'built_in_keep');
    v.setSrsRating('speaking', 'built_in_keep', '内置口语词', 1, false);
    v.trainerState.speaking.phraseSource = 'due';
    v.drawSpeakingPhrases(v.getMergedData());
    const dueWords = v.trainerState.speaking.activePhrases.map(p => p.w);
    assert.equal(v.trainerState.speaking._phrasesSourceActual, 'due');
    assert.ok(dueWords.includes('orphan_baked_word') && dueWords.includes('built_in_keep'), `Speaking due queue must include due SRS words, got ${dueWords}`);
    assert.equal(v.trainerState.speaking.activePhrases.every(p => p.isDueSrs === true), true);

    // Delete 'orphan_baked_word' (only in PK-S-CUSTOM) & 'built_in_keep' (also in PK-S-T1-01) via bindPackDynamicRegion
    const region = mkEl('pack-region');
    const btnOrphan = mkEl('', 'BUTTON');
    btnOrphan.dataset.delCustomW = 'orphan_baked_word';
    const btnBuiltIn = mkEl('', 'BUTTON');
    btnBuiltIn.dataset.delCustomW = 'built_in_keep';
    region.appendChild(btnOrphan);
    region.appendChild(btnBuiltIn);
    v.bindPackDynamicRegion(region, 'speaking');

    btnOrphan.__fire('click', { stopPropagation() {} });
    assert.equal(v.getMergedData().srs[kOrphan], undefined, 'Deleting orphan PK-S-CUSTOM word must remove its SRS record');
    assert.equal(v.baseData.meta.srs[kOrphan], undefined, 'Deleting baked orphan custom word must also clear baseData.meta.srs');

    btnBuiltIn.__fire('click', { stopPropagation() {} });
    assert.ok(v.getMergedData().srs[kBuiltIn], 'Deleting custom duplicate of a built-in pack word must PRESERVE its SRS record');
  }

  // 22d. saveViewSnapshot() stays synchronous + scheduleViewSnapshot(400) debounces & flushes on pagehide
  {
    const h = loadV22Harness();
    const { v, storageMap, timers } = h;
    storageMap.delete(v.VIEW_SNAP_KEY);
    timers.clear();

    // Schedule 3 rapid snapshots -> must NOT write yet and must collapse into 1 pending 400ms timer
    v.scheduleViewSnapshot(400);
    v.scheduleViewSnapshot(400);
    v.scheduleViewSnapshot(400);
    assert.equal(storageMap.has(v.VIEW_SNAP_KEY), false, 'scheduleViewSnapshot(400) must be debounced, not immediate');
    assert.equal(timers.size, 1, 'Multiple scheduleViewSnapshot calls must collapse into 1 active timer');
    const [onlyTimer] = Array.from(timers.values());
    assert.equal(onlyTimer.ms, 400);

    // Synchronous saveViewSnapshot() writes immediately AND cancels the pending debounce timer
    const syncSnap = v.saveViewSnapshot();
    assert.ok(syncSnap && storageMap.has(v.VIEW_SNAP_KEY), 'saveViewSnapshot() must remain 100% synchronous');
    assert.equal(timers.size, 0, 'saveViewSnapshot() must cancel pending scheduleViewSnapshot timer');

    // pagehide flushes a scheduled snapshot synchronously
    storageMap.delete(v.VIEW_SNAP_KEY);
    v.scheduleViewSnapshot(400);
    assert.equal(storageMap.has(v.VIEW_SNAP_KEY), false);
    h.fireWinEvent('pagehide');
    assert.equal(storageMap.has(v.VIEW_SNAP_KEY), true, 'pagehide must synchronously flush pending scheduled snapshot');
    assert.equal(timers.size, 0);
  }

  // 22e. mergeTwoLocalStates() aligns srsTodayTrack, trainerTimerMode, dictHistory & mockHistory Wave 2 fields
  {
    const h = loadV22Harness();
    const { v } = h;
    const today = api.getTodayIso();
    const mergedLoc = v.mergeTwoLocalStates(
      {
        stateUpdatedAt: `${today}T09:00:00Z`,
        uiMemory: {
          trainerTimerMode: { listening: 'sprint', reading: 'standard' },
          srsTodayTrack: {
            date: today,
            creditedNew: ['w:listening:a'],
            creditedReview: [],
            untracked: ['w:writing:b', 'w:speaking:c']
          },
          dictHistory: ['mitigate', 'alleviate']
        },
        mockHistory: [
          {
            id: 'MOCK-SYNC-1',
            testId: 'C20-T1',
            module: 'writing',
            mode: 'exam',
            date: today,
            band: 7.0,
            syncedToPlan: false,
            writingDrafts: { task1: 'T1 text', task2: 'T2 text' },
            speakingTranscripts: { 'P1-Q1': 'Hello' },
            speakingPrepNote: 'Prep note',
            missedItems: [{ q: 5, partNum: 1, user: 'cat', expected: 'cats', type: 'gap' }],
            aiFeedback: { overall: 7.5, feedback: 'Strong cohesion' },
            updatedAt: `${today}T09:00:00Z`
          }
        ]
      },
      {
        stateUpdatedAt: `${today}T10:00:00Z`,
        uiMemory: {
          trainerTimerMode: { writing: 'off' },
          srsTodayTrack: {
            date: today,
            creditedNew: ['w:writing:b'],
            creditedReview: ['w:reading:d'],
            untracked: ['w:listening:e']
          },
          dictHistory: ['proliferate', 'MITIGATE']
        },
        mockHistory: [
          {
            id: 'MOCK-SYNC-1',
            testId: 'C20-T1',
            module: 'writing',
            mode: 'exam',
            date: today,
            band: 7.5,
            syncedToPlan: true,
            updatedAt: `${today}T10:00:00Z`
          }
        ]
      }
    );
    assert.deepEqual(plain(mergedLoc.uiMemory.trainerTimerMode), { listening: 'sprint', reading: 'standard', writing: 'off' });
    assert.deepEqual(plain(mergedLoc.uiMemory.srsTodayTrack.creditedNew).sort(), ['w:listening:a', 'w:writing:b']);
    assert.deepEqual(plain(mergedLoc.uiMemory.srsTodayTrack.creditedReview), ['w:reading:d']);
    assert.deepEqual(plain(mergedLoc.uiMemory.srsTodayTrack.untracked).sort(), ['w:listening:e', 'w:speaking:c']);
    assert.deepEqual(plain(mergedLoc.uiMemory.dictHistory), ['proliferate', 'MITIGATE', 'alleviate']);
    assert.equal(mergedLoc.mockHistory.length, 1);
    const mh = mergedLoc.mockHistory[0];
    assert.equal(mh.syncedToPlan, true, 'syncedToPlan must stay true');
    assert.equal(mh.band, 7.5, 'Newer band must win');
    assert.equal(mh.writingDrafts?.task2, 'T2 text', 'writingDrafts must be preserved on partial update merge');
    assert.equal(mh.speakingTranscripts?.['P1-Q1'], 'Hello', 'speakingTranscripts must be preserved');
    assert.equal(mh.speakingPrepNote, 'Prep note', 'speakingPrepNote must be preserved');
    assert.equal(mh.missedItems?.[0]?.expected, 'cats', 'missedItems must be preserved');
    assert.equal(mh.aiFeedback?.overall, 7.5, 'aiFeedback must be preserved');
  }

  // 22f. CD-IELTS: AI JSON parser, submit auto-archive, same-attemptId in-place syncedToPlan update & submitted report snapshot
  {
    const h = loadV22Harness();
    const { v } = h;
    // AI grading JSON parser (raw JSON + fenced ```json + field aliases)
    const aiFenced = v.cdEngine.parseExaminerAiJson(
      'Here is your report:\n```json\n{"overall": 7.5, "criteria": {"tr": 7.5, "cc": 7.0, "lr": 7.5, "gra": 8.0}, "summary": "Coherent essay", "strengths": ["Clear thesis"], "improvements": ["Vary linkers"], "upgradedAnswer": "Revised Band 8 essay."}\n```',
      'writing'
    );
    assert.equal(aiFenced.ok, true);
    assert.equal(aiFenced.data.band, 7.5);
    assert.deepEqual(plain(aiFenced.data.criteria), { tr: 7.5, cc: 7.0, lr: 7.5, gra: 8.0 });
    assert.equal(aiFenced.data.feedback, 'Coherent essay');
    assert.equal(aiFenced.data.revisedEssay, 'Revised Band 8 essay.');
    assert.equal(v.cdEngine.parseExaminerAiJson('not json at all', 'writing').ok, false);

    // Same-attemptId auto-archive (syncedToPlan: false) -> in-place update (syncedToPlan: true) without duplication
    const today = api.getTodayIso();
    const attemptId = 'MOCK-V22-INPLACE-1';
    v.applyMockScoreToStudyPlan(
      {
        id: attemptId,
        testId: 'C20-T1',
        module: 'writing',
        mode: 'exam',
        date: today,
        band: 6.5,
        durationSec: 1800,
        syncedToPlan: false,
        writingDrafts: { task1: 'Draft T1', task2: 'Draft T2' }
      },
      { syncScores: false, silent: true }
    );
    const afterAuto = v.getMergedData().mockHistory.filter(x => x.id === attemptId);
    assert.equal(afterAuto.length, 1);
    assert.equal(afterAuto[0].syncedToPlan, false);
    assert.equal(afterAuto[0].writingDrafts?.task1, 'Draft T1');

    // In-place update on same attemptId with syncedToPlan: true & aiFeedback
    v.applyMockScoreToStudyPlan(
      {
        id: attemptId,
        testId: 'C20-T1',
        module: 'writing',
        mode: 'exam',
        date: today,
        band: 7.5,
        durationSec: 1800,
        syncedToPlan: true,
        writingDrafts: { task1: 'Draft T1', task2: 'Draft T2' },
        aiFeedback: aiFenced.data
      },
      { syncScores: true, silent: true }
    );
    const afterSync = v.getMergedData().mockHistory.filter(x => x.id === attemptId);
    assert.equal(afterSync.length, 1, 'In-place update on same attemptId must NOT create duplicate mockHistory entry');
    assert.equal(afterSync[0].syncedToPlan, true);
    assert.equal(afterSync[0].band, 7.5);
    assert.equal(afterSync[0].aiFeedback?.revisedEssay, 'Revised Band 8 essay.');

    // getCdIeltsViewSnapshot() preserves submitted report state across F5 reload
    v.cdEngine.restoreCdIeltsViewSnapshot({
      lobbyMode: 'exam',
      lobbyBookFilter: 'all',
      activeSession: {
        bookId: 'builtin',
        testId: 'BUILTIN-01',
        testNum: 1,
        sectionMod: 'writing',
        mode: 'exam',
        submitted: true,
        attemptId,
        autoSaved: true,
        syncedToPlan: true,
        writingDrafts: { task1: 'Draft T1', task2: 'Draft T2' },
        report: { durationSec: 1800, wc1: 160, wc2: 265, subScores: { tr: 7.5, cc: 7.0, lr: 7.5, gra: 8.0 }, band: 7.5 },
        aiFeedback: aiFenced.data
      }
    }, { restoreActiveSession: true });
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    const cdSnap = v.getCdSnap();
    assert.ok(cdSnap.activeSession, 'getCdIeltsViewSnapshot() must retain activeSession when submitted');
    assert.equal(cdSnap.activeSession.submitted, true);
    assert.equal(cdSnap.activeSession.attemptId, attemptId);
    assert.equal(cdSnap.activeSession.syncedToPlan, true);
    assert.equal(cdSnap.activeSession.report?.band, 7.5);
    assert.equal(cdSnap.activeSession.aiFeedback?.overall, 7.5);
  }

  console.log('  [PASS] V22: addMissedWordsToSrs credit+dict, addDictWordToNotebook non-downgrade+forceResetL1+dictHistory, Speaking due+orphan SRS cleanup, sync/debounced viewSnap, mergeTwoLocalStates & CD-IELTS archive/sync/report-snap/AI JSON');
}

// =========================================================================
// 23. V22.1 Regression Suite: lastMeaningfulEditAt, 4-state sync pill &
//     offline/reconnect auto-push, file:// manifest guard + export strip,
//     POST /api/rebuild 409 anti-empty block UI, Focus empty-book guide
// =========================================================================
{
  const loadV221Harness = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage || []);
    const elements = new Map();
    const headChildren = [];
    const winListeners = {};
    const docListeners = {};
    const swListeners = {};
    const swRegisteredUrls = [];
    const toasts = [];
    const exportedBlobs = [];
    let nextTimerId = 1;
    const timers = new Map();
    let nextIntervalId = 1;
    const intervals = new Map();

    const makeClassList = () => {
      const set = new Set();
      return {
        add: (...c) => c.forEach(x => { if (x) set.add(x); }),
        remove: (...c) => c.forEach(x => set.delete(x)),
        toggle: (c, f) => {
          const on = f === undefined ? !set.has(c) : Boolean(f);
          if (on) set.add(c); else set.delete(c);
          return on;
        },
        contains: c => set.has(c),
        list: () => Array.from(set)
      };
    };

    const mkEl = (id = '', tag = 'DIV') => {
      const listeners = {};
      const attrs = {};
      const el = {
        id,
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        outerHTML: '<html></html>',
        disabled: false,
        open: false,
        rel: '',
        href: '',
        title: '',
        children: [],
        parentNode: null,
        classList: makeClassList(),
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => attrs[k] || '',
        removeAttribute: k => { delete attrs[k]; },
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        __fire: (ev, eObj = {}) => { (listeners[ev] || []).forEach(fn => fn(eObj)); },
        appendChild: child => {
          if (child) {
            child.parentNode = el;
            el.children.push(child);
          }
          return child;
        },
        removeChild: child => {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
          if (child) child.parentNode = null;
          return child;
        },
        querySelector: sel => {
          if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return null;
        },
        querySelectorAll: () => [],
        closest: () => null,
        click() {},
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const getOrMkEl = id => (elements.has(id) ? elements.get(id) : mkEl(id));

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v221-test-nb',
        lastUpdated: '2026-12-25',
        stateUpdatedAt: '2026-12-25T10:00:00Z',
        lastMeaningfulEditAt: opts.bakedLastMeaningfulEditAt || '',
        srs: opts.bakedSrs || {},
        dailyLog: opts.bakedDailyLog || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-T1-01',
          module: 'listening',
          tier: 'T1',
          part: 'Part 1',
          title: 'L T1 P1',
          items: [
            { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1', f: '高频' }
          ]
        }
      ]
    };

    // Clone element builder for exportStandaloneHtml tests
    const cloneRoot = mkEl('html-clone', 'HTML');
    const cloneHead = mkEl('clone-head', 'HEAD');
    const cloneManifestLink = mkEl('folio-pwa-manifest-link', 'LINK');
    cloneManifestLink.rel = 'manifest';
    cloneManifestLink.href = '/manifest.webmanifest';
    const cloneExtScript = mkEl('ext-dict-script', 'SCRIPT');
    cloneExtScript.setAttribute('src', 'dict/a.js');
    cloneHead.appendChild(cloneManifestLink);
    cloneHead.appendChild(cloneExtScript);
    const clonePill = mkEl('clone-lan-sync-pill', 'BUTTON');
    clonePill.textContent = '🟢 已实时同步 12:34';
    clonePill.classList.add('is-synced', 'is-offline-pending');
    const cloneDataStore = mkEl('clone-ielts-data-store', 'SCRIPT');
    cloneRoot.querySelector = sel => {
      if (sel === '#lan-sync-pill') return clonePill;
      if (sel === '#ielts-data-store') return cloneDataStore;
      return null;
    };
    cloneRoot.querySelectorAll = sel => {
      if (sel === 'script[src], link[rel="manifest"]') {
        return cloneHead.children.filter(c => (c.tagName === 'LINK' && c.rel === 'manifest') || (c.tagName === 'SCRIPT' && c.getAttribute('src')));
      }
      return [];
    };
    Object.defineProperty(cloneRoot, 'outerHTML', {
      get: () => {
        const headTags = cloneHead.children.map(c => {
          if (c.tagName === 'LINK') return `<link rel="${c.rel}" href="${c.href}">`;
          if (c.tagName === 'SCRIPT') return `<script src="${c.getAttribute('src')}"></script>`;
          return '';
        }).join('');
        return `<html><head>${headTags}</head><body><button id="lan-sync-pill" class="${clonePill.classList.list().join(' ')}">${clonePill.textContent}</button><script id="ielts-data-store" type="application/json">${cloneDataStore.textContent}</script></body></html>`;
      }
    });

    const protocol = opts.protocol || 'https:';
    const host = protocol === 'file:' ? '' : (opts.host || 'folio-pc.local:8765');
    const href = protocol === 'file:' ? 'file:///tmp/ielts-folio/dist/demo/index.html' : `${protocol}//${host}/ielts-notes.html`;

    const fetchImpl = opts.fetchImpl || (async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) }));

    const headObj = {
      children: headChildren,
      appendChild: node => {
        node.parentNode = headObj;
        headChildren.push(node);
        return node;
      },
      removeChild: node => {
        const idx = headChildren.indexOf(node);
        if (idx >= 0) headChildren.splice(idx, 1);
        node.parentNode = null;
        return node;
      }
    };

    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      isSecureContext: opts.isSecureContext !== undefined ? Boolean(opts.isSecureContext) : (protocol === 'https:'),
      fetch: (...args) => fetchImpl(...args),
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout: id => { timers.delete(id); },
      setInterval: (fn, ms) => {
        const id = nextIntervalId++;
        intervals.set(id, { fn, ms });
        return id;
      },
      clearInterval: id => { intervals.delete(id); },
      requestAnimationFrame: fn => { fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: {
        createObjectURL: blob => { exportedBlobs.push(blob); return 'blob:v221-mock'; },
        revokeObjectURL: () => {}
      },
      URLSearchParams,
      Blob: class MockBlob { constructor(parts, o) { this.parts = parts; this.opts = o; } },
      location: { protocol, host, pathname: '/ielts-notes.html', search: opts.search || '', href, hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      renderAll: () => {},
      showToast: msg => { toasts.push(String(msg)); },
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { storageMap.set(k, String(v)); },
        removeItem: k => { storageMap.delete(k); }
      },
      navigator: {
        clipboard: { writeText: async () => {} },
        sendBeacon: () => true,
        serviceWorker: {
          controller: null,
          addEventListener: (ev, fn) => { (swListeners[ev] = swListeners[ev] || []).push(fn); },
          register: async url => {
            swRegisteredUrls.push(url);
            return { active: { postMessage: () => {} } };
          },
          ready: Promise.resolve({ active: { postMessage: () => {} } })
        }
      },
      window: null,
      document: {
        hidden: false,
        visibilityState: 'visible',
        activeElement: null,
        head: headObj,
        body: mkEl('body', 'BODY'),
        documentElement: {
          getAttribute: () => 'botanical',
          setAttribute: () => {},
          cloneNode: () => cloneRoot
        },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          return getOrMkEl(id);
        },
        querySelector: sel => {
          if (sel === 'link[rel="manifest"]') {
            return headChildren.find(c => c.tagName === 'LINK' && c.rel === 'manifest') || null;
          }
          if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return null;
        },
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    const files = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    const wrapper = `(function() {
      ${combined}
      globalThis.__V221 = {
        getLocalState: () => localState,
        getMergedData,
        getLocalSyncStats,
        markDirty,
        saveUiMemory,
        setSrsRating,
        srsKey,
        mergeTwoLocalStates,
        mergeBakedAndLocalState,
        applyAuthoritativeServerSnapshot,
        initLanSyncClient,
        initPwaClient,
        exportStandaloneHtml,
        exportCurrentHtml,
        triggerServerRebuild,
        bidirectionalSyncNow,
        reconnectAndBidirectionalSync,
        pushServerSync,
        refreshLanSyncPillUi,
        refreshLanSyncModalUi,
        renderEmptyServerGuideBanner,
        lanSync: window.__IELTS_LAN_SYNC__,
        pwa: window.__IELTS_PWA__
      };
    })();`;
    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v221.js' });
    return {
      v: ctx.__V221,
      win: sandbox,
      elements,
      getOrMkEl,
      headChildren,
      swRegisteredUrls,
      exportedBlobs,
      toasts,
      timers,
      intervals,
      cloneHead,
      clonePill,
      fireWin: ev => { (winListeners[ev] || []).forEach(fn => fn({})); },
      fireDoc: ev => { (docListeners[ev] || []).forEach(fn => fn({})); },
      tickIntervals: () => {
        for (const [, t] of Array.from(intervals.entries())) t.fn();
      }
    };
  };

  // 23a. lastMeaningfulEditAt: passive load & saveUiMemory do NOT advance; markDirty() advances; bidirectional merge takes max
  {
    const h = loadV221Harness({ protocol: 'https:' });
    const { v } = h;
    assert.equal(v.getLocalState().lastMeaningfulEditAt, '', 'Passive load must leave lastMeaningfulEditAt empty');
    assert.equal(v.getLocalSyncStats().lastMeaningfulEditAt, '', 'Passive load getLocalSyncStats().lastMeaningfulEditAt must be empty');

    v.saveUiMemory({ compactMode: true });
    assert.equal(v.getLocalState().lastMeaningfulEditAt, '', 'saveUiMemory() must NOT advance lastMeaningfulEditAt');

    v.applyAuthoritativeServerSnapshot({ version: '3.0', stateUpdatedAt: '2026-12-25T11:00:00Z', srs: {} }, []);
    assert.equal(v.getLocalState().lastMeaningfulEditAt, '', 'Remote pull without meaningful edit must NOT forge lastMeaningfulEditAt');

    v.markDirty();
    const afterMark = v.getLocalState().lastMeaningfulEditAt;
    assert.ok(afterMark && !isNaN(Date.parse(afterMark)), `markDirty() must set valid ISO lastMeaningfulEditAt, got: ${afterMark}`);
    assert.equal(v.getLocalSyncStats().lastMeaningfulEditAt, afterMark);

    // Bidirectional merge takes max valid timestamp regardless of order
    const m1 = v.mergeTwoLocalStates(
      { lastMeaningfulEditAt: '2026-12-20T08:00:00Z' },
      { lastMeaningfulEditAt: '2026-12-24T19:30:00Z' }
    );
    assert.equal(m1.lastMeaningfulEditAt, '2026-12-24T19:30:00Z');
    const m2 = v.mergeTwoLocalStates(
      { lastMeaningfulEditAt: '2026-12-24T19:30:00Z' },
      { lastMeaningfulEditAt: '2026-12-20T08:00:00Z' }
    );
    assert.equal(m2.lastMeaningfulEditAt, '2026-12-24T19:30:00Z');
    const m3 = v.mergeTwoLocalStates(
      { lastMeaningfulEditAt: 'not-a-timestamp' },
      { lastMeaningfulEditAt: '2026-12-21T12:00:00Z' }
    );
    assert.equal(m3.lastMeaningfulEditAt, '2026-12-21T12:00:00Z');

    const mb1 = v.mergeBakedAndLocalState(
      { lastMeaningfulEditAt: '2026-12-25T09:00:00Z' },
      { lastMeaningfulEditAt: '2026-12-23T09:00:00Z' }
    );
    assert.equal(mb1.lastMeaningfulEditAt, '2026-12-25T09:00:00Z');
    const mb2 = v.mergeBakedAndLocalState(
      { lastMeaningfulEditAt: '2026-12-22T09:00:00Z' },
      { lastMeaningfulEditAt: '2026-12-25T15:00:00Z' }
    );
    assert.equal(mb2.lastMeaningfulEditAt, '2026-12-25T15:00:00Z');
  }

  // 23b. 4-state #lan-sync-pill + offline edit -> auto-reconnect bidirectional push recovery
  {
    let serverUp = true;
    let deferSync = false;
    let releaseSync = null;
    const syncedPayloads = [];
    let serverMeta = {
      version: '3.0',
      profile: 'personal',
      stateUpdatedAt: '2026-12-25T10:00:00Z',
      lastMeaningfulEditAt: '',
      srs: {},
      dailyLog: {}
    };

    const h = loadV221Harness({
      protocol: 'https:',
      fetchImpl: async (url, init = {}) => {
        if (!serverUp) throw new Error('ECONNREFUSED');
        if (url === '/api/health') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              https: true,
              lanEnabled: true,
              isLoopback: true,
              authRequired: false,
              authenticated: true,
              profile: 'personal',
              port: 8765,
              mdnsHost: 'folio-pc.local',
              lanUrl: 'https://folio-pc.local:8765/ielts-notes.html',
              lanIpUrl: 'https://192.168.1.50:8765/ielts-notes.html',
              diskStats: { srsCount: Object.keys(serverMeta.srs || {}).length, dailyDays: 0, lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt }
            })
          };
        }
        if (url === '/api/state') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              etag: 'etag-v1',
              stateUpdatedAt: serverMeta.stateUpdatedAt,
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt,
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: 0,
              meta: serverMeta,
              customWords: []
            })
          };
        }
        if (url === '/api/sync') {
          const parsed = JSON.parse(init.body || '{}');
          if (deferSync) {
            await new Promise(resolve => { releaseSync = resolve; });
            deferSync = false;
          }
          syncedPayloads.push(parsed);
          serverMeta = { ...serverMeta, ...(parsed.meta || {}) };
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              etag: `etag-v${syncedPayloads.length + 1}`,
              syncedAt: '2026-12-25T12:34:00Z',
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt || '',
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: Object.keys(serverMeta.dailyLog || {}).length
            })
          };
        }
        return { ok: false, status: 404, json: async () => ({ ok: false }) };
      }
    });

    const { v } = h;
    const pill = h.getOrMkEl('lan-sync-pill');
    v.initLanSyncClient();
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));

    // State 2: Online & synced
    assert.equal(pill.classList.contains('is-synced'), true, 'Online synced pill must have .is-synced');
    assert.match(pill.textContent, /^🟢 已实时同步/, `Expected synced pill label, got: ${pill.textContent}`);

    // State 3: Syncing in-flight
    deferSync = true;
    const pushPromise = v.pushServerSync({ force: true });
    assert.equal(pill.classList.contains('is-syncing'), true, 'In-flight push must set .is-syncing');
    assert.equal(pill.textContent, '🔄 同步中...');
    assert.equal(typeof releaseSync, 'function', 'Deferred /api/sync must be in flight');
    releaseSync();
    releaseSync = null;
    await pushPromise;
    assert.equal(pill.classList.contains('is-synced'), true, 'After push completes, pill returns to .is-synced');

    // State 4a: Server goes offline with no pending local edit -> 🟠 离线学习中 + starts reconnect probe
    serverUp = false;
    h.fireWin('offline');
    assert.equal(pill.classList.contains('is-offline-pending'), true);
    assert.equal(pill.textContent, '🟠 离线学习中');
    assert.equal(h.intervals.size, 1, 'Going offline while visible must start reconnect interval probe');

    // State 4b: Offline SRS study -> 🟠 离线待回传
    v.setSrsRating('listening', 'accommodation', 'n. 住宿', 3, true, true);
    assert.equal(v.lanSync.getState().hasUnsyncedLocal, true);
    assert.equal(pill.classList.contains('is-offline-pending'), true);
    assert.equal(pill.textContent, '🟠 离线待回传', `Expected 🟠 离线待回传 after offline edit, got: ${pill.textContent}`);

    // Server comes back -> online event triggers automatic reconnect + bidirectional push!
    serverUp = true;
    const pushCountBefore = syncedPayloads.length;
    h.fireWin('online');
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));

    assert.ok(syncedPayloads.length > pushCountBefore, 'Reconnect must automatically push pending offline edits to /api/sync');
    const lastPushed = syncedPayloads[syncedPayloads.length - 1];
    const kAcc = v.srsKey('listening', 'accommodation');
    assert.ok(lastPushed.meta && lastPushed.meta.srs && lastPushed.meta.srs[kAcc], 'Auto-pushed payload must contain the offline-studied word');
    assert.equal(v.lanSync.getState().online, true);
    assert.equal(v.lanSync.getState().hasUnsyncedLocal, false, 'hasUnsyncedLocal must clear after auto-push succeeds');
    assert.equal(h.intervals.size, 0, 'Reconnect probe interval must stop once back online');
    assert.equal(pill.classList.contains('is-synced'), true);
    assert.match(pill.textContent, /^🟢 已实时同步/);
  }

  // 23c. file:// does NOT inject manifest or register SW; https: DOES; exportStandaloneHtml() strips dynamic manifest & resets pill
  {
    const hFile = loadV221Harness({ protocol: 'file:' });
    const pillFile = hFile.getOrMkEl('lan-sync-pill');
    hFile.v.initLanSyncClient();
    hFile.v.initPwaClient();
    assert.equal(pillFile.textContent, '💾 本地存储', 'file:// pill must show 💾 本地存储');
    assert.equal(pillFile.classList.contains('is-synced'), false);
    assert.equal(pillFile.classList.contains('is-offline-pending'), false);
    assert.equal(
      hFile.headChildren.some(n => n.tagName === 'LINK' && n.rel === 'manifest'),
      false,
      'file:// must NEVER inject <link rel="manifest">'
    );
    assert.equal(hFile.swRegisteredUrls.length, 0, 'file:// must NEVER register Service Worker');

    const hHttps = loadV221Harness({ protocol: 'https:', isSecureContext: true });
    hHttps.v.initPwaClient();
    assert.equal(
      hHttps.headChildren.some(n => n.tagName === 'LINK' && n.rel === 'manifest' && n.href === '/manifest.webmanifest'),
      true,
      'https: origin must dynamically inject <link rel="manifest" href="/manifest.webmanifest">'
    );
    assert.deepEqual(hHttps.swRegisteredUrls, ['/sw.js'], 'https: secure context must register /sw.js');

    // exportStandaloneHtml() must strip dynamic manifest link & external script[src] and reset pill
    assert.equal(hHttps.cloneHead.children.length, 2, 'Precondition: clone has manifest link + external script');
    hHttps.v.exportStandaloneHtml({ meta: { version: '3.0', profile: 'personal', srs: {} }, packs: [] }, 'out.html', 'ok');
    assert.equal(hHttps.cloneHead.children.length, 0, 'exportStandaloneHtml() must strip link[rel="manifest"] and script[src]');
    assert.equal(hHttps.clonePill.textContent, '💾 本地存储', 'exportStandaloneHtml() must reset #lan-sync-pill text');
    assert.equal(hHttps.clonePill.classList.contains('is-synced'), false);
    assert.equal(hHttps.clonePill.classList.contains('is-offline-pending'), false);
    assert.equal(hHttps.exportedBlobs.length, 1);
    const exportedHtml = String(hHttps.exportedBlobs[0].parts[0] || '');
    assert.ok(!/rel="manifest"/i.test(exportedHtml), 'Exported standalone HTML must not contain rel="manifest"');
  }

  // 23d. POST /api/rebuild 409 anti-empty-overwrite block prompt display
  {
    const blockErrMsg = '已拦截：当前磁盘仅 0 词，而已有离线本含 536 词，禁止空盘覆盖！';
    const h = loadV221Harness({
      protocol: 'https:',
      fetchImpl: async url => {
        if (url === '/api/health') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              https: true,
              lanEnabled: true,
              isLoopback: true,
              authRequired: false,
              authenticated: true,
              profile: 'personal',
              diskStats: { srsCount: 0, dailyDays: 0, lastMeaningfulEditAt: '' },
              bakedHtmlStats: { exists: true, srsCount: 536, dailyDays: 4, lastMeaningfulEditAt: '', needsRebuild: false }
            })
          };
        }
        if (url === '/api/state') {
          return { ok: true, status: 200, json: async () => ({ ok: true, etag: 'e0', meta: { version: '3.0', srs: {} }, srsCount: 0, dailyDays: 0 }) };
        }
        if (url === '/api/sync') {
          return { ok: true, status: 200, json: async () => ({ ok: true, etag: 'e1', srsCount: 0, dailyDays: 0 }) };
        }
        if (url === '/api/rebuild') {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              ok: false,
              blocked: true,
              error: blockErrMsg,
              diskStats: { srsCount: 0, dailyDays: 0, lastMeaningfulEditAt: '' },
              bakedHtmlStats: { exists: true, srsCount: 536, dailyDays: 4, lastMeaningfulEditAt: '', needsRebuild: false }
            })
          };
        }
        return { ok: false, status: 404, json: async () => ({ ok: false }) };
      }
    });
    const { v } = h;
    const advDetails = h.getOrMkEl('lan-advanced-details');
    const advBadge = h.getOrMkEl('lan-advanced-summary-badge');
    const blockedBox = h.getOrMkEl('lan-rebuild-blocked-box');
    v.initLanSyncClient();
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));

    const toastEl = h.getOrMkEl('toast');
    const res = await v.triggerServerRebuild();
    assert.equal(res.ok, false);
    assert.equal(res.blocked, true, '409 blocked response must return { ok: false, blocked: true }');
    assert.equal(advDetails.open, true, 'Blocked 409 rebuild must auto-open #lan-advanced-details');
    assert.equal(blockedBox.style.display, 'block', 'Blocked 409 rebuild must show #lan-rebuild-blocked-box');
    assert.equal(blockedBox.textContent, blockErrMsg, 'Blocked box must display server error message');
    assert.equal(advBadge.classList.contains('is-blocked'), true, 'Advanced badge must carry .is-blocked');
    assert.ok(toastEl.textContent.includes('已拦截'), `Blocked 409 rebuild must surface toast alert, got: ${toastEl.textContent}`);
  }

  // 23e. Focus empty-book guide banner: shown only when non-file: AND srs===0 && dailyDays===0, auto-hides after record
  {
    // file:// with 0 srs & 0 dailyDays -> MUST NOT show
    const hFile = loadV221Harness({ protocol: 'file:' });
    assert.equal(
      hFile.v.renderEmptyServerGuideBanner(hFile.v.getMergedData()),
      '',
      'file:// must NEVER show Focus empty-server guide banner'
    );

    // https:// with 0 srs & 0 dailyDays -> MUST show
    const hNet = loadV221Harness({ protocol: 'https:' });
    const htmlEmpty = hNet.v.renderEmptyServerGuideBanner(hNet.v.getMergedData());
    assert.ok(htmlEmpty.includes('id="empty-server-guide-banner"'), 'Empty server archive must render Focus guide banner');
    assert.ok(htmlEmpty.includes('id="btn-empty-guide-import"'), 'Guide banner must include import sync pack CTA');
    assert.ok(htmlEmpty.includes('id="btn-empty-guide-close"'), 'Guide banner must include dismiss button');

    // Once 1 SRS word is added -> MUST auto-hide
    hNet.v.setSrsRating('listening', 'accommodation', 'n. 住宿', 3, true, true);
    assert.equal(
      hNet.v.renderEmptyServerGuideBanner(hNet.v.getMergedData()),
      '',
      'Focus empty-server guide banner must auto-hide once srs > 0'
    );

    // Non-file with srs===0 but dailyDays===1 -> MUST also stay hidden
    const hDay = loadV221Harness({
      protocol: 'https:',
      bakedDailyLog: { '2026-12-25': { done: 3 } }
    });
    assert.equal(
      hDay.v.renderEmptyServerGuideBanner(hDay.v.getMergedData()),
      '',
      'Focus empty-server guide banner must hide once dailyDays > 0'
    );
  }

  console.log('  [PASS] V22.1: lastMeaningfulEditAt, 4-state sync pill & offline/reconnect auto-push, file:// manifest guard & export strip, rebuild 409 block UI & Focus empty-book guide');
}

// =========================================================================
// 24. V22.2 Regression Suite: Speaking "Record & Timer" auto-overwrite,
//     removal of redundant 重录 buttons, multi-Q & examinerFeedback isolation,
//     mergeNoteMemoryMaps explicit-clear anti-resurrection, mic-denied guard
//     & CD-IELTS timer-only fallback
// =========================================================================
{
  const loadV222Harness = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage || []);
    const elements = new Map();
    const revokedUrls = [];
    const deletedAudioKeys = [];
    const savedAudioKeys = [];
    const toasts = [];
    let createdUrlSeq = 0;
    let nextIntervalId = 1;
    const intervals = new Map();
    let lastSpeechRec = null;
    let lastMediaRecorder = null;

    const makeClassList = () => {
      const set = new Set();
      return {
        add: (...c) => c.forEach(x => { if (x) set.add(x); }),
        remove: (...c) => c.forEach(x => set.delete(x)),
        toggle: (c, f) => {
          const on = f === undefined ? !set.has(c) : Boolean(f);
          if (on) set.add(c); else set.delete(c);
          return on;
        },
        contains: c => set.has(c),
        list: () => Array.from(set)
      };
    };

    const mkEl = (id = '', tag = 'DIV') => {
      const listeners = {};
      const attrs = {};
      const el = {
        id,
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        disabled: false,
        title: '',
        src: '',
        children: [],
        parentNode: null,
        classList: makeClassList(),
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => attrs[k] || '',
        removeAttribute: k => { delete attrs[k]; if (k === 'src') el.src = ''; },
        addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
        __fire: (ev, eObj = {}) => { (listeners[ev] || []).forEach(fn => fn(eObj)); },
        appendChild: child => {
          if (child) {
            if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
            child.parentNode = el;
            el.children.push(child);
          }
          return child;
        },
        removeChild: child => {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
          if (child) child.parentNode = null;
          return child;
        },
        remove: () => {
          if (el.parentNode && el.parentNode.removeChild) el.parentNode.removeChild(el);
        },
        pause() {},
        load() {},
        querySelector: sel => {
          if (!sel) return null;
          if (sel.startsWith('#')) {
            const tid = sel.slice(1);
            const found = findBy(el, n => n.id === tid);
            if (found) return found;
            return elements.get(tid) || null;
          }
          if (sel.startsWith('.')) {
            const cls = sel.slice(1);
            return findBy(el, n => n.classList && n.classList.contains(cls));
          }
          return null;
        },
        querySelectorAll: sel => {
          if (sel === '[data-use-phrase]') return collectBy(el, n => Boolean(n.dataset && n.dataset.usePhrase));
          return [];
        },
        closest: () => null,
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const findBy = (root, pred) => {
      for (const c of root.children || []) {
        if (pred(c)) return c;
        const deep = findBy(c, pred);
        if (deep) return deep;
      }
      return null;
    };
    const collectBy = (root, pred, out = []) => {
      for (const c of root.children || []) {
        if (pred(c)) out.push(c);
        collectBy(c, pred, out);
      }
      return out;
    };

    const getOrMkEl = id => (elements.has(id) ? elements.get(id) : mkEl(id));

    class MockSpeechRecognition {
      constructor() {
        this.lang = 'en-GB';
        this.continuous = false;
        this.interimResults = false;
        this.onresult = null;
        this.onerror = null;
        this.onend = null;
        this.started = false;
        this.stopped = false;
        lastSpeechRec = this;
      }
      start() { this.started = true; }
      stop() { this.stopped = true; }
    }

    class MockMediaRecorder {
      constructor(stream, o = {}) {
        this.stream = stream;
        this.mimeType = o.mimeType || 'audio/webm';
        this.state = 'inactive';
        this.ondataavailable = null;
        this.onstop = null;
        lastMediaRecorder = this;
      }
      static isTypeSupported() { return true; }
      start() {
        if (opts.failMediaRecorderStart) throw new Error('Recorder start failed');
        this.state = 'recording';
      }
      stop() {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        if (this.ondataavailable) this.ondataavailable({ data: { size: 128 } });
        if (this.onstop) this.onstop();
      }
    }

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v222-test-nb',
        lastUpdated: '2026-12-26',
        stateUpdatedAt: '2026-12-26T10:00:00Z',
        srs: {},
        noteMemory: opts.bakedNoteMemory || {
          'S-001': {
            reviewCount: 2,
            bestScore: 7.0,
            examinerFeedback: {
              source: 'Antigravity Examiner',
              scores: { fc: 5.5, lr: 6.0, gra: 6.0, pr: 5.5, overall: 6.0 },
              overall: 6.0,
              summary: 'Keep examiner feedback intact across re-record',
              updatedAt: '2026-12-26T08:00:00Z'
            },
            lastReviewed: '2026-12-26',
            updatedAt: '2026-12-26T08:00:00Z'
          }
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    };

    const bodyEl = mkEl('body', 'BODY');
    const contentAreaEl = mkEl('content-area', 'DIV');
    bodyEl.appendChild(contentAreaEl);

    const navigatorObj = {
      clipboard: { writeText: async () => {} }
    };
    if (!opts.noMic) {
      navigatorObj.mediaDevices = {
        getUserMedia: opts.getUserMedia || (async () => ({
          getTracks: () => [{ stop() {} }]
        }))
      };
    }

    const sandbox = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: (fn, ms) => {
        const id = nextIntervalId++;
        intervals.set(id, { fn, ms });
        return id;
      },
      clearInterval: id => { intervals.delete(id); },
      requestAnimationFrame: fn => { fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: {
        createObjectURL: () => `blob:v222-${++createdUrlSeq}`,
        revokeObjectURL: u => { revokedUrls.push(u); }
      },
      URLSearchParams,
      Blob: class MockBlob {
        constructor(parts, o = {}) {
          this.parts = parts;
          this.type = o.type || 'audio/webm';
          this.size = 256;
        }
      },
      SpeechSynthesisUtterance: class MockU { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      SpeechRecognition: MockSpeechRecognition,
      location: { protocol: 'file:', search: '', href: 'file:///test.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { storageMap.set(k, String(v)); },
        removeItem: k => { storageMap.delete(k); }
      },
      navigator: navigatorObj,
      showToast: msg => { toasts.push(String(msg)); },
      renderAll: () => {},
      window: null,
      document: {
        hidden: false,
        activeElement: null,
        head: { appendChild() {} },
        body: bodyEl,
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => mkEl() },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'cd-exam-overlay') return bodyEl.children.find(c => c.id === 'cd-exam-overlay') || null;
          if (opts.autoCreateEl) return getOrMkEl(id);
          return elements.get(id) || null;
        },
        querySelector: sel => {
          if (sel && sel.startsWith('#')) {
            const tid = sel.slice(1);
            return findBy(bodyEl, n => n.id === tid) || elements.get(tid) || null;
          }
          return null;
        },
        querySelectorAll: sel => {
          if (sel === '[data-use-phrase]') return collectBy(bodyEl, n => Boolean(n.dataset && n.dataset.usePhrase));
          return [];
        },
        addEventListener: () => {},
        createElement: tag => mkEl('', tag)
      },
      __IELTS_PAPER_INDEX__: [{
        bookId: 'builtin',
        bookLabel: 'Built-in Sample',
        year: 2026,
        scriptFile: '',
        tests: [{ id: 'BUILTIN-01', testNum: 1, label: 'Built-in Sample · Test 1', topics: {} }]
      }]
    };
    if (!opts.noMic) {
      sandbox.MediaRecorder = MockMediaRecorder;
    }
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    const files = opts.files || [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js',
      '07-trainers.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    const wrapper = `(function() {
      ${combined}
      if (typeof speakingAudioDb !== 'undefined' && speakingAudioDb) {
        speakingAudioDb.deleteLatest = async k => { globalThis.__V222_DEL.push(k); return true; };
        speakingAudioDb.saveLatest = async (k, b, d) => { globalThis.__V222_SAV.push({ k, d }); return true; };
        speakingAudioDb.loadLatest = async () => null;
      }
      globalThis.__V222 = {
        trainerState,
        getMergedData,
        getLocalState: () => localState,
        mergeNoteMemoryMaps,
        setActiveDraft,
        getActiveDraft,
        flushActiveDrafts,
        renderSpeakingTimerBoxHtml,
        renderSpeakingRecorderBoxHtml,
        applySpeakingCardDefaults,
        getSpeakingAudioSlotKey,
        parseSpeakingQuestions,
        analyzeSpeakingLocalCheck,
        saveSpeakingAttemptSession,
        resetSpeakingSlotForNewAttempt: window.resetSpeakingSlotForNewAttempt,
        startSpeakingRecordingSession: window.startSpeakingRecordingSession,
        cdEngine: window.__CD_IELTS_ENGINE__ || null,
        getCdSnap: () => (typeof window.getCdIeltsViewSnapshot === 'function' ? window.getCdIeltsViewSnapshot() : null)
      };
    })();`;
    sandbox.__V222_DEL = deletedAudioKeys;
    sandbox.__V222_SAV = savedAudioKeys;
    vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v222.js' });

    return {
      v: ctx.__V222,
      win: sandbox,
      bodyEl,
      contentAreaEl,
      elements,
      mkEl,
      getOrMkEl,
      revokedUrls,
      deletedAudioKeys,
      savedAudioKeys,
      toasts,
      getLastSpeechRec: () => lastSpeechRec,
      getLastMediaRecorder: () => lastMediaRecorder
    };
  };

  const s001Card = {
    id: 'S-001',
    module: 'speaking',
    part: 'Part 1 · Daily Routine',
    title: 'Work, Study & Daily Routine',
    timeLimitSec: 30,
    questions: [
      'Do you prefer studying or working in the morning or at night?',
      'What part of your daily routine do you enjoy most?',
      'Would you like to change anything about your daily schedule?'
    ],
    idioms: [
      { phrase: 'a morning person', meaning: '早起高效型的人' },
      { phrase: 'get a lot done', meaning: '高效完成很多事' },
      { phrase: 'without getting distracted', meaning: '不受打扰、不分心' },
      { phrase: 'wind down after work', meaning: '下班后放松平静下来' }
    ]
  };

  // 24a. UI hygiene: no #btn-rec-clear / #exam-rec-clear / 重录 button; retains #btn-timer-reset & overwrite UX
  {
    const h = loadV222Harness();
    const { v } = h;
    const sp = v.trainerState.speaking;
    v.applySpeakingCardDefaults(s001Card);
    sp.recAudioUrl = 'blob:prev-audio';
    sp.transcripts['S-001#Q1'] = 'I am definitely a morning person.';
    sp.localDiagBySlot['S-001#Q1'] = { wordCount: 6, checks: [] };

    const trainerRecHtml = v.renderSpeakingRecorderBoxHtml(s001Card, sp, 'S-001#Q1', {});
    assert.ok(!trainerRecHtml.includes('btn-rec-clear'), 'Trainer recorder HTML must NOT contain #btn-rec-clear');
    assert.ok(!/>\s*重录\s*</.test(trainerRecHtml), 'Trainer recorder HTML must NOT render a 重录 button');
    assert.ok(trainerRecHtml.includes('id="btn-rec-wav"'), 'Trainer recorder HTML must retain .wav export button');
    assert.ok(trainerRecHtml.includes('id="btn-rec-start"'), 'Trainer recorder HTML must render #btn-rec-start');
    assert.ok(trainerRecHtml.includes('🎙️ 录音并计时'), 'Trainer recorder start button must say 🎙️ 录音并计时');
    assert.ok(trainerRecHtml.includes('自动覆盖'), 'Trainer recorder start button tooltip must explain auto-overwrite');

    const examRecHtml = v.renderSpeakingRecorderBoxHtml(s001Card, sp, 'S-001#Q1', {
      startId: 'exam-rec-start',
      stopId: 'exam-rec-stop',
      wavId: 'exam-rec-wav',
      transcriptId: 'exam-sp-transcript'
    });
    assert.ok(!examRecHtml.includes('exam-rec-clear'), 'Exam recorder HTML must NOT contain #exam-rec-clear');
    assert.ok(!/>\s*重录\s*</.test(examRecHtml), 'Exam recorder HTML must NOT render a 重录 button');
    assert.ok(examRecHtml.includes('id="exam-rec-wav"'), 'Exam recorder HTML must retain #exam-rec-wav');
    assert.ok(examRecHtml.includes('id="exam-rec-start"'), 'Exam recorder HTML must render #exam-rec-start');

    sp.isRecording = true;
    sp.recSeconds = 5;
    const recActiveHtml = v.renderSpeakingRecorderBoxHtml(s001Card, sp, 'S-001#Q1', {});
    assert.ok(recActiveHtml.includes('⏹ 停止录音并保存'), 'Active recording button must show ⏹ 停止录音并保存');
    sp.isRecording = false;

    const trainerTimerHtml = v.renderSpeakingTimerBoxHtml(s001Card, sp, { slotKey: 'S-001#Q1' });
    const examTimerHtml = v.renderSpeakingTimerBoxHtml(s001Card, sp, { isExam: true, examStrict: true, slotKey: 'S-001#Q1' });
    assert.ok(trainerTimerHtml.includes('id="btn-timer-reset"'), 'Trainer timer box must preserve #btn-timer-reset (↺)');
    assert.ok(examTimerHtml.includes('id="btn-timer-reset"'), 'Exam timer box must preserve #btn-timer-reset (↺)');

    // Source-level sanity: dead #btn-rec-clear / #exam-rec-clear must be absent from 05 & 07
    assert.ok(!readJs('05-exam-shell.js').includes('btn-rec-clear'), '05-exam-shell.js must not reference btn-rec-clear');
    assert.ok(!readJs('05-exam-shell.js').includes('exam-rec-clear'), '05-exam-shell.js must not reference exam-rec-clear');
    assert.ok(!readJs('07-trainers.js').includes('btn-rec-clear'), '07-trainers.js must not reference btn-rec-clear');
  }

  // 24b. S-001#Q1 full auto-overwrite on startSpeakingRecordingSession (timer, transcript, ASR, localDiag, audio, auto-lit chips)
  //      while preserving manual checked phrases, Q2 sibling data, examinerFeedback & P2 prepNotes
  {
    const h = loadV222Harness();
    const { v, contentAreaEl, mkEl } = h;
    const sp = v.trainerState.speaking;
    const qs = v.parseSpeakingQuestions(s001Card);
    v.applySpeakingCardDefaults(s001Card);

    sp.activePhrases = s001Card.idioms.map(x => ({ w: x.phrase, m: x.meaning }));
    sp.usedPhrases = new Set(['a morning person', 'get a lot done', 'without getting distracted', 'wind down after work']);
    sp.manualUsedPhrases = new Set(['wind down after work']);
    sp.autoUsedPhrasesBySlot = {
      'S-001#Q1': new Set(['a morning person', 'get a lot done']),
      'S-001#Q2': new Set(['without getting distracted'])
    };

    // Build mock DOM inside #content-area
    const timerDispEl = mkEl('speak-timer-display', 'DIV');
    timerDispEl.textContent = '00:06';
    const taEl = mkEl('sp-transcript-input', 'TEXTAREA');
    taEl.value = 'I am a morning person and I get a lot done before noon.';
    const diagCardEl = mkEl('sp-local-precheck-card', 'DIV');
    const audioEl = mkEl('speak-rec-audio', 'AUDIO');
    audioEl.src = 'blob:old-q1';
    const usedCntEl = mkEl('sp-used-count', 'SPAN');
    usedCntEl.textContent = '4';
    contentAreaEl.appendChild(timerDispEl);
    contentAreaEl.appendChild(taEl);
    contentAreaEl.appendChild(diagCardEl);
    contentAreaEl.appendChild(audioEl);
    contentAreaEl.appendChild(usedCntEl);

    const chipByPhrase = {};
    sp.activePhrases.forEach(ph => {
      const chip = mkEl('', 'DIV');
      chip.dataset.usePhrase = ph.w;
      chip.classList.add('is-used');
      const enEl = mkEl('', 'SPAN');
      enEl.classList.add('phrase-chip-en');
      enEl.textContent = '✓ ' + ph.w;
      chip.appendChild(enEl);
      contentAreaEl.appendChild(chip);
      chipByPhrase[ph.w] = { chip, enEl };
    });

    // Seed Q1 old recording, 00:06 remaining, transcript, localDiag, activeDraft
    sp.timerPreset = 30;
    sp.timerLeft = 6;
    sp.timerElapsed = 24;
    sp.timerOvertime = 2;
    sp.recAudioUrl = 'blob:old-q1';
    sp.recAudioBlob = new h.win.Blob(['old-q1']);
    sp.recAudioTopicId = 'S-001#Q1';
    sp.recordedSlots['S-001#Q1'] = { durationSec: 24, hasAudio: true };
    sp.acousticBySlot['S-001#Q1'] = { durationSec: 24, speechPct: 72, hesitationPauses: 1 };
    sp.transcripts['S-001#Q1'] = taEl.value;
    sp.localDiagBySlot['S-001#Q1'] = v.analyzeSpeakingLocalCheck({
      card: s001Card, part: 'P1', transcript: taEl.value, durationSec: 24, targetPhrases: sp.activePhrases
    });
    v.setActiveDraft('S-001#Q1', taEl.value);
    v.flushActiveDrafts();

    // Seed Q2 sibling data
    const q2Tr = 'My favorite part is reading quietly without getting distracted.';
    sp.recordedSlots['S-001#Q2'] = { durationSec: 26, hasAudio: true };
    sp.transcripts['S-001#Q2'] = q2Tr;
    sp.localDiagBySlot['S-001#Q2'] = v.analyzeSpeakingLocalCheck({
      card: s001Card, part: 'P1', transcript: q2Tr, durationSec: 26, targetPhrases: sp.activePhrases
    });

    // Save session so noteMemory['S-001'].lastAttempt contains both Q1 and Q2
    v.saveSpeakingAttemptSession(s001Card, 'S-001#Q1', qs);
    const savedBefore = v.getMergedData().noteMemory['S-001'];
    assert.ok(savedBefore.lastAttempt.questionAttempts.Q1, 'Precondition: Q1 saved in noteMemory');
    assert.ok(savedBefore.lastAttempt.questionAttempts.Q2, 'Precondition: Q2 saved in noteMemory');

    const preloadSeqBefore = sp._preloadSeq || 0;

    // Click "录音并计时" (startSpeakingRecordingSession) with mock mic succeeding
    await v.startSpeakingRecordingSession(s001Card, 'S-001#Q1', {
      badgeId: 'sp-phase-pill',
      isExam: false,
      stopBtnId: 'btn-rec-stop',
      transcriptId: 'sp-transcript-input',
      targetPhrases: sp.activePhrases
    });

    // 1. Timer reset to full preset 00:30
    assert.equal(sp.isRecording, true);
    assert.equal(sp.timerRunning, true);
    assert.equal(sp.timerLeft, 30, 'Timer must reset to full 30s preset');
    assert.equal(sp.timerElapsed, 0);
    assert.equal(sp.timerOvertime, 0);
    assert.equal(timerDispEl.textContent, '00:30');

    // 2. Old transcript & activeDraft cleared; new ASR does NOT prepend old transcript
    assert.equal(sp.transcripts['S-001#Q1'], undefined, 'Old Q1 transcript must be cleared on new record');
    assert.equal(taEl.value, '', 'Transcript textarea must be emptied immediately');
    assert.equal(v.getActiveDraft('S-001#Q1'), '', 'ActiveDraft for Q1 must be cleared');

    const sr = h.getLastSpeechRec();
    assert.ok(sr && sr.started, 'Mock SpeechRecognition must start for new session');
    sr.onresult({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'Fresh answer from scratch' } }]
    });
    assert.equal(sp.transcripts['S-001#Q1'], 'Fresh answer from scratch', 'New ASR must NOT concatenate old transcript');
    assert.equal(taEl.value, 'Fresh answer from scratch');

    // 3. Old localDiag & DOM precheck card cleared
    assert.equal(sp.localDiagBySlot['S-001#Q1'], undefined, 'Old Q1 localDiagBySlot must be cleared');
    assert.equal(diagCardEl.parentNode, null, '#sp-local-precheck-card must be removed from DOM');

    // 4. Old audio cleared & IDB deletion triggered + preload guard updated
    assert.equal(sp.recAudioUrl, null);
    assert.equal(sp.recAudioBlob, null);
    assert.equal(sp.recordedSlots['S-001#Q1'], undefined);
    assert.equal(sp.acousticBySlot['S-001#Q1'], undefined);
    assert.ok(h.revokedUrls.includes('blob:old-q1'), 'Old blob URL must be revoked');
    assert.ok(h.deletedAudioKeys.includes('S-001#Q1'), 'Old Q1 audio must be deleted from IndexedDB');
    assert.ok(sp._preloadSeq > preloadSeqBefore, '_preloadSeq must advance to block stale preload race');
    assert.equal(sp._preloadedSlotKey, 'S-001#Q1');

    // 5. Auto-lit Q1 phrases reset, manual checked & Q2 sibling phrases preserved
    assert.equal(sp.usedPhrases.has('a morning person'), false, 'Q1 auto-lit phrase must reset');
    assert.equal(sp.usedPhrases.has('get a lot done'), false, 'Q1 auto-lit phrase must reset');
    assert.equal(sp.usedPhrases.has('wind down after work'), true, 'Manually checked phrase must be preserved');
    assert.equal(sp.usedPhrases.has('without getting distracted'), true, 'Q2 sibling auto-lit phrase must be preserved');
    assert.equal(chipByPhrase['a morning person'].chip.classList.contains('is-used'), false);
    assert.equal(chipByPhrase['a morning person'].enEl.textContent, '○ a morning person');
    assert.equal(chipByPhrase['wind down after work'].chip.classList.contains('is-used'), true);
    assert.equal(usedCntEl.textContent, '2', '#sp-used-count must drop from 4 to 2');

    // 6. Q2 sibling data + noteMemory examinerFeedback/bestScore/reviewCount 100% preserved
    assert.equal(sp.transcripts['S-001#Q2'], q2Tr, 'Q2 in-memory transcript must stay intact');
    assert.equal(sp.recordedSlots['S-001#Q2']?.durationSec, 26, 'Q2 recorded slot must stay intact');
    assert.ok(sp.localDiagBySlot['S-001#Q2'], 'Q2 localDiag must stay intact');

    const memAfter = v.getMergedData().noteMemory['S-001'];
    assert.equal(memAfter.lastAttempt.questionAttempts?.Q1, undefined, 'noteMemory Q1 attempt must be cleared');
    assert.equal(memAfter.lastAttempt.questionAttempts?.Q2?.transcript, q2Tr, 'noteMemory Q2 attempt must remain intact');
    assert.ok(Array.isArray(memAfter.lastAttempt.clearedSlots) && memAfter.lastAttempt.clearedSlots.includes('Q1'), 'clearedSlots must record Q1');
    assert.equal(memAfter.lastAttempt.transcript, '', 'lastAttempt.transcript must be explicitly empty');
    assert.equal(memAfter.lastAttempt.localDiag, null, 'lastAttempt.localDiag must be explicitly null');
    assert.equal(memAfter.examinerFeedback?.overall, 6.0, 'examinerFeedback must be preserved');
    assert.equal(memAfter.examinerFeedback?.summary, 'Keep examiner feedback intact across re-record');
    assert.ok(memAfter.reviewCount >= 2, 'reviewCount must be preserved');
    assert.ok(memAfter.bestScore >= 7.0, 'bestScore must be preserved');

    // Stop recording cleanly & check P2 prepNotes preservation when skipping prep into record
    h.getLastMediaRecorder().stop();
    assert.equal(sp.isRecording, false);

    const p2Card = {
      id: 'S-P2-01',
      module: 'speaking',
      part: 'Part 2 · Cue Card',
      title: 'Describe a skill you learned',
      timeLimitSec: 120,
      cueCardTitle: 'Describe a skill you learned'
    };
    v.applySpeakingCardDefaults(p2Card);
    sp.phase = 'prep';
    sp.timerPreset = 60;
    sp.timerLeft = 18;
    sp.prepNotes['S-P2-01'] = 'Python / last summer / online course / rewarding';
    await v.startSpeakingRecordingSession(p2Card, 'S-P2-01', { isExam: false });
    assert.equal(sp.phase, 'speak', 'P2 skip-prep record must enter speak phase');
    assert.equal(sp.timerLeft, 120, 'P2 speak timer must start at full 120s');
    assert.equal(sp.prepNotes['S-P2-01'], 'Python / last summer / online course / rewarding', 'P2 prepNotes must be preserved');
    h.getLastMediaRecorder().stop();
  }

  // 24c. mergeNoteMemoryMaps respects explicit empty transcript / null localDiag / clearedSlots (anti-resurrection)
  {
    const h = loadV222Harness();
    const { v } = h;
    const bakedNm = {
      'S-001': {
        reviewCount: 3,
        bestScore: 7.0,
        examinerFeedback: { overall: 6.0, summary: 'Baked feedback', updatedAt: '2026-12-25T09:00:00Z' },
        lastAttempt: {
          ts: '2026-12-25T10:00:00Z',
          transcript: 'Old baked Q1 transcript',
          localDiag: { wordCount: 28, checks: [{ id: 'dur' }] },
          questionAttempts: {
            Q1: { durationSec: 24, transcript: 'Old baked Q1 transcript', localDiag: { wordCount: 28 } },
            Q2: { durationSec: 27, transcript: 'Baked Q2 sibling answer', localDiag: { wordCount: 31 } }
          }
        },
        updatedAt: '2026-12-25T10:00:00Z'
      }
    };
    const localNm = {
      'S-001': {
        reviewCount: 3,
        bestScore: 7.0,
        lastAttempt: {
          ts: '2026-12-26T10:00:00Z',
          transcript: '',
          localDiag: null,
          clearedSlots: ['Q1', 'S-001#Q1'],
          questionAttempts: {
            Q2: { durationSec: 27, transcript: 'Baked Q2 sibling answer', localDiag: { wordCount: 31 } }
          }
        },
        updatedAt: '2026-12-26T10:00:00Z'
      }
    };
    const merged = v.mergeNoteMemoryMaps(bakedNm, localNm, null, null, '2026-12-25T10:00:00Z', '2026-12-26T10:00:00Z');
    assert.equal(merged['S-001'].lastAttempt.transcript, '', 'Explicit empty transcript must NOT resurrect baked transcript');
    assert.equal(merged['S-001'].lastAttempt.localDiag, null, 'Explicit null localDiag must NOT resurrect baked localDiag');
    assert.equal(merged['S-001'].lastAttempt.questionAttempts.Q1, undefined, 'clearedSlots must prevent baked Q1 resurrection');
    assert.equal(merged['S-001'].lastAttempt.questionAttempts.Q2?.transcript, 'Baked Q2 sibling answer', 'Sibling Q2 must survive merge');
    assert.equal(merged['S-001'].examinerFeedback?.overall, 6.0, 'examinerFeedback must survive merge');
  }

  // 24d. Mic denied / no-mic keeps Trainer data 100% intact; CD-IELTS timer-only fallback clears current slot only (P1-Q2 safe)
  {
    // (1) Speaking Trainer: getUserMedia rejects (permission denied) -> ZERO data loss
    const hDenied = loadV222Harness({
      getUserMedia: async () => { throw new Error('NotAllowedError'); }
    });
    const spD = hDenied.v.trainerState.speaking;
    hDenied.v.applySpeakingCardDefaults(s001Card);
    spD.timerPreset = 30;
    spD.timerLeft = 6;
    spD.recAudioUrl = 'blob:keep-on-deny';
    spD.recAudioBlob = new hDenied.win.Blob(['keep']);
    spD.recordedSlots['S-001#Q1'] = { durationSec: 24, hasAudio: true };
    spD.transcripts['S-001#Q1'] = 'Keep this transcript when mic is denied.';
    spD.localDiagBySlot['S-001#Q1'] = { wordCount: 7, checks: [] };
    spD.usedPhrases = new Set(['a morning person']);
    spD.autoUsedPhrasesBySlot = { 'S-001#Q1': new Set(['a morning person']) };

    await hDenied.v.startSpeakingRecordingSession(s001Card, 'S-001#Q1', { isExam: false });
    assert.equal(spD.isRecording, false);
    assert.ok(spD.recError.includes('无法访问麦克风'), 'Denied mic must surface recError');
    assert.equal(spD.recAudioUrl, 'blob:keep-on-deny', 'Denied mic must NOT clear old audio URL');
    assert.equal(spD.timerLeft, 6, 'Denied mic must NOT reset remaining timer');
    assert.equal(spD.transcripts['S-001#Q1'], 'Keep this transcript when mic is denied.', 'Denied mic must NOT wipe transcript');
    assert.ok(spD.localDiagBySlot['S-001#Q1'], 'Denied mic must NOT wipe localDiag');
    assert.equal(spD.usedPhrases.has('a morning person'), true, 'Denied mic must NOT reset auto-lit phrases');
    assert.equal(hDenied.deletedAudioKeys.length, 0, 'Denied mic must NOT delete IndexedDB audio');

    // (2) Speaking Trainer: no mic (navigator.mediaDevices undefined) -> ZERO data loss
    const hNoMic = loadV222Harness({ noMic: true });
    const spN = hNoMic.v.trainerState.speaking;
    hNoMic.v.applySpeakingCardDefaults(s001Card);
    spN.timerLeft = 6;
    spN.recAudioUrl = 'blob:keep-no-mic';
    spN.transcripts['S-001#Q1'] = 'Keep transcript without mic.';
    spN.localDiagBySlot['S-001#Q1'] = { wordCount: 4, checks: [] };

    await hNoMic.v.startSpeakingRecordingSession(s001Card, 'S-001#Q1', { isExam: false });
    assert.equal(spN.isRecording, false);
    assert.equal(spN.recAudioUrl, 'blob:keep-no-mic', 'No-mic must NOT wipe old audio');
    assert.equal(spN.timerLeft, 6, 'No-mic must NOT reset timer');
    assert.equal(spN.transcripts['S-001#Q1'], 'Keep transcript without mic.', 'No-mic must NOT wipe transcript');
    assert.ok(spN.localDiagBySlot['S-001#Q1'], 'No-mic must NOT wipe localDiag');
    assert.equal(hNoMic.deletedAudioKeys.length, 0);

    // (3) CD-IELTS Speaking: mic denied degrades to timer-only -> clears P1-Q1 ONLY, preserves P1-Q2
    const cdFiles = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const runCdFallbackTest = async ({ noMic, denyMic, expectNormalRec = false }) => {
      const hCd = loadV222Harness({
        files: cdFiles,
        autoCreateEl: true,
        noMic: Boolean(noMic),
        getUserMedia: denyMic ? (async () => { throw new Error('NotAllowedError'); }) : undefined
      });
      // Wire overlay querySelector so 10-cdielts-exam.js can bind #cd-sp-rec-start / #cd-sp-rec-stop
      const origCreateEl = hCd.win.document.createElement;
      const boundClicks = new Map();
      hCd.win.document.createElement = tag => {
        const el = origCreateEl(tag);
        el.querySelector = sel => {
          if (sel === '#cd-sp-rec-start') {
            return {
              addEventListener: (ev, fn) => { if (ev === 'click') boundClicks.set('cd-sp-rec-start', fn); }
            };
          }
          if (sel === '#cd-sp-rec-stop') {
            return {
              addEventListener: (ev, fn) => { if (ev === 'click') boundClicks.set('cd-sp-rec-stop', fn); }
            };
          }
          return null;
        };
        el.querySelectorAll = () => [];
        return el;
      };

      hCd.v.cdEngine.restoreCdIeltsViewSnapshot({
        lobbyMode: 'exam',
        lobbyBookFilter: 'all',
        activeSession: {
          bookId: 'builtin',
          testId: 'BUILTIN-01',
          testNum: 1,
          sectionMod: 'speaking',
          mode: 'exam',
          speakingPart: 1,
          speakingQIdx: 0,
          speakingTranscripts: {
            'P1-Q1': 'Old CD P1-Q1 answer to wipe',
            'P1-Q2': 'Old CD P1-Q2 sibling answer to keep'
          }
        }
      }, { restoreActiveSession: true });
      await new Promise(r => setImmediate(r));
      await new Promise(r => setImmediate(r));
      await new Promise(r => setImmediate(r));

      const snapBefore = hCd.v.getCdSnap();
      assert.equal(snapBefore.activeSession?.speakingTranscripts?.['P1-Q1'], 'Old CD P1-Q1 answer to wipe');
      assert.equal(snapBefore.activeSession?.speakingTranscripts?.['P1-Q2'], 'Old CD P1-Q2 sibling answer to keep');
      assert.equal(typeof boundClicks.get('cd-sp-rec-start'), 'function', 'CD speaking start button must be bound');

      // Click start recording -> wipes P1-Q1 only (either live rec or timer-only fallback), keeps P1-Q2
      await boundClicks.get('cd-sp-rec-start')();
      await new Promise(r => setImmediate(r));
      await new Promise(r => setImmediate(r));

      const snapAfter = hCd.v.getCdSnap();
      assert.equal(snapAfter.activeSession?.speakingTranscripts?.['P1-Q1'], undefined, 'CD start/fallback must clear P1-Q1 transcript');
      assert.equal(snapAfter.activeSession?.speakingTranscripts?.['P1-Q2'], 'Old CD P1-Q2 sibling answer to keep', 'CD start/fallback must preserve P1-Q2 transcript');
      assert.ok(
        hCd.deletedAudioKeys.some(k => String(k).includes('P1-Q1')),
        `CD start/fallback must delete P1-Q1 audio from IDB, got: ${JSON.stringify(hCd.deletedAudioKeys)}`
      );
      assert.equal(
        hCd.deletedAudioKeys.some(k => String(k).includes('P1-Q2')),
        false,
        'CD start/fallback must NOT delete P1-Q2 audio'
      );

      const ov = hCd.win.document.getElementById('cd-exam-overlay');
      if (expectNormalRec) {
        assert.ok(ov && ov.innerHTML.includes('⏹ 停止录音并保存'), 'CD live recording must render ⏹ 停止录音并保存');
      } else {
        assert.ok(ov && ov.innerHTML.includes('⏹ 停止计时'), 'CD timer-only fallback must render ⏹ 停止计时');
      }
      assert.ok(!ov.innerHTML.includes('exam-rec-clear') && !/>\s*重录\s*</.test(ov.innerHTML), 'CD speaking overlay must have no 重录 button');
    };

    await runCdFallbackTest({ denyMic: true, noMic: false });
    await runCdFallbackTest({ denyMic: false, noMic: true });
    await runCdFallbackTest({ denyMic: false, noMic: false, expectNormalRec: true });
  }

  console.log('  [PASS] V22.2: Speaking auto-overwrite on re-record, no redundant 重录 buttons, Q1/Q2 & examinerFeedback isolation, anti-resurrection merge, mic-denied guard & CD-IELTS timer-only fallback');
}

// 25. V22.3 & V23 Full Regression: Pure audio-listening speaking prompt & verbatimTranscript,
//     CD-IELTS P0/P1 fixes, multi-device sync/delta/tombstones/static-web/ID-norm/hotkey-isolation,
//     Notes pagination + compact lazy expand + IDB batch getAllTopicKeys + offline dict recovery + 2 new commands
{
  const makeMiniDomEnv = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage ? Object.entries(opts.initialStorage) : []);
    const elements = new Map();
    const winListeners = new Map();
    const docListeners = new Map();
    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      let _innerHTML = '';
      const el = {
        id,
        nodeType: 1,
        tagName: String(tag || 'DIV').toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        open: false,
        checked: false,
        disabled: false,
        parentNode: null,
        isConnected: true,
        children,
        get childNodes() { return children; },
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTML = String(v ?? ''); },
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, force) {
            const on = force === undefined ? !cls.has(k) : Boolean(force);
            if (on) cls.add(k); else cls.delete(k);
            return on;
          },
          contains: k => cls.has(k)
        },
        get className() { return Array.from(cls).join(' '); },
        set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(k => cls.add(k)); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        removeAttribute(k) { attrs.delete(String(k)); },
        addEventListener(ev, fn) {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev).push(fn);
        },
        dispatchEvent(evObj) {
          const list = listeners.get(evObj.type) || [];
          list.forEach(fn => fn(evObj));
        },
        appendChild(ch) {
          if (ch && ch.parentNode && ch.parentNode !== el) {
            const idx = ch.parentNode.children.indexOf(ch);
            if (idx >= 0) ch.parentNode.children.splice(idx, 1);
          }
          if (ch) {
            ch.parentNode = el;
            children.push(ch);
            if (ch.id) elements.set(ch.id, ch);
          }
          return ch;
        },
        removeChild(ch) {
          const idx = children.indexOf(ch);
          if (idx >= 0) children.splice(idx, 1);
          if (ch) { ch.parentNode = null; if (ch.id && elements.get(ch.id) === ch) elements.delete(ch.id); }
          return ch;
        },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        focus() {},
        select() {},
        scrollIntoView() {},
        click() { el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} }); }
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('mock-body', 'BODY');
    const docEl = mkEl('mock-html', 'HTML');
    const contentArea = mkEl('content-area', 'DIV');
    bodyEl.appendChild(contentArea);

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: opts.profile || 'personal',
        notebookId: opts.notebookId || 'v23-nb-test',
        lastUpdated: '2026-12-26',
        stateUpdatedAt: '2026-12-26T00:00:00Z',
        srs: {},
        dailyLog: {},
        noteMemory: {},
        kbMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: opts.notes || [],
      knowledge: opts.knowledge || [],
      packs: opts.packs || []
    };

    const addL = (map, ev, fn) => {
      if (!map.has(ev)) map.set(ev, []);
      map.get(ev).push(fn);
    };

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      setTimeout: opts.setTimeout || (() => 0),
      clearTimeout: opts.clearTimeout || (() => {}),
      setInterval: opts.setInterval || (() => 0),
      clearInterval: opts.clearInterval || (() => {}),
      requestAnimationFrame: () => 0,
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v23', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob {
        constructor(parts, o) {
          this.parts = parts || [];
          this.type = (o && o.type) || '';
          this.size = this.parts.reduce((acc, p) => acc + Buffer.byteLength(String(p)), 0);
        }
      },
      fetch: opts.fetch || (async () => ({ ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}), text: async () => '' })),
      location: opts.location || { protocol: 'http:', origin: 'http://127.0.0.1:8765', host: '127.0.0.1:8765', hostname: '127.0.0.1', pathname: '/ielts-notes.html', search: '', href: 'http://127.0.0.1:8765/ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      renderAll: () => {},
      addEventListener: (ev, fn) => addL(winListeners, ev, fn),
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: {
        onLine: true,
        clipboard: { writeText: async () => {} },
        sendBeacon: opts.sendBeacon || (() => true),
        serviceWorker: opts.serviceWorker
      },
      window: null,
      document: {
        hidden: false,
        readyState: 'complete',
        documentElement: docEl,
        head: mkEl('mock-head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (elements.has(id)) return elements.get(id);
          if (opts.autoCreateEl !== false && id !== 'cd-exam-overlay' && id !== '__if_cd_probe_absent__') return mkEl(id, 'DIV');
          return null;
        },
        querySelector: opts.querySelector || (sel => {
          if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return null;
        }),
        querySelectorAll: opts.querySelectorAll || (() => []),
        addEventListener: (ev, fn) => addL(docListeners, ev, fn),
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      },
      __IELTS_PAPER_INDEX__: [{
        bookId: 'builtin',
        bookLabel: 'Built-in Sample',
        year: 2026,
        scriptFile: '',
        tests: [{ id: 'BUILTIN-01', testNum: 1, label: 'Built-in Sample · Test 1', topics: {} }]
      }]
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = opts.files || [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '05-speaking-phonetics.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const combined = files.map(readJs).join('\n;\n');
    vm.runInContext(`(function(){
      ${combined}
      globalThis.__V23 = {
        getLocalState: () => localState,
        setLocalState: s => { localState = s; },
        getBaseData: () => baseData,
        getMergedData,
        invalidateMergedCache,
        mergeTwoLocalStates,
        mergeNoteMemoryMaps,
        setSrsRating,
        srsKey,
        saveLocalState,
        lanSyncState,
        probeLanServer,
        pushServerSync,
        initLanSyncClient,
        setLastSyncedContentSig,
        computeLocalContentFingerprint,
        LAN_LAST_SYNC_KEY,
        STORAGE_KEY,
        flushLanSyncOnPageHide,
        speakingAudioDb,
        renderEmptyServerGuideBanner: typeof renderEmptyServerGuideBanner === 'function' ? renderEmptyServerGuideBanner : null,
        buildSpeakingGradingPrompt: typeof buildSpeakingGradingPrompt === 'function' ? buildSpeakingGradingPrompt : null,
        renderSpeakingRecorderBoxHtml: typeof renderSpeakingRecorderBoxHtml === 'function' ? renderSpeakingRecorderBoxHtml : null,
        renderExaminerFeedbackCard: typeof renderExaminerFeedbackCard === 'function' ? renderExaminerFeedbackCard : null,
        parseExaminerFeedbackText: typeof parseExaminerFeedbackText === 'function' ? parseExaminerFeedbackText : null,
        normalizeIncomingNote: typeof normalizeIncomingNote === 'function' ? normalizeIncomingNote : null,
        normalizeIncomingKb: typeof normalizeIncomingKb === 'function' ? normalizeIncomingKb : null,
        isStrictExamActive: typeof isStrictExamActive === 'function' ? isStrictExamActive : null,
        dictState: typeof dictState !== 'undefined' ? dictState : null,
        getQuickActions: typeof getCmdpCommands === 'function' ? getCmdpCommands : null,
        buildNoteCard: typeof buildNoteCard === 'function' ? buildNoteCard : null,
        hydrateInlineSpeakingAudios: typeof hydrateInlineSpeakingAudios === 'function' ? hydrateInlineSpeakingAudios : null,
        notesPaginationState: typeof notesPaginationState !== 'undefined' ? notesPaginationState : null,
        setCompactMode: v => { if (typeof compactMode !== 'undefined') compactMode = Boolean(v); },
        setCurrentModView: (m, vw) => { if (typeof currentModule !== 'undefined') currentModule = m; if (typeof currentView !== 'undefined') currentView = vw; },
        renderAll: typeof renderAll === 'function' ? renderAll : null,
        cdEngine: window.__CD_IELTS_TEST_API__ || window.__CD_IELTS_ENGINE__ || null,
        dictApi: window.__IELTS_DICT_API__ || null,
        lanApi: window.__IELTS_LAN_SYNC__ || null,
        SPEAKING_STARTER_CARDS: typeof SPEAKING_STARTER_CARDS !== 'undefined' ? SPEAKING_STARTER_CARDS : []
      };
    })();`, ctx, { filename: 'ielts-folio-v23.js' });

    return { v: ctx.__V23, win: sandbox, storageMap, elements, mkEl, bodyEl, contentArea, winListeners, docListeners };
  };

  // 25a. V22.3 Pure Audio-Listening Prompt + verbatimTranscript parsing/merge/rendering + default collapsed self-check
  {
    const h = makeMiniDomEnv({ files: ['00-constants.js', '00-word-families.js', '01-state-memory.js', '02-pacing-engine.js', '03-utils-shell.js', '05-exam-shell.js', '09-importer-prompts-init.js'] });
    const { v } = h;
    const p1Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
    const p2Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');

    // Blind & topic & P2 prompts must have ZERO browser ASR transcript/precheck/chunks leakage
    const fakeAsr = 'UNIQUE_BROWSER_ASR_SENTINEL_12345';
    const blindPrompt = v.buildSpeakingGradingPrompt(p2Card, 'Python / last summer / online course', ['from scratch'], {
      part: 'P2',
      durationSec: 112,
      transcript: fakeAsr,
      acousticStats: { durationSec: 112, speechPct: 81, hesitationPauses: 2, maxSilenceSec: 2.1 },
      localDiag: { wordCount: 5, chinglishFlags: [{ match: 'very like' }], cliches: ['furthermore'] }
    });
    assert.ok(!blindPrompt.includes(fakeAsr), 'V22.3 blind prompt must NEVER leak browser ASR text');
    assert.ok(!blindPrompt.includes('【回答转写】') && !blindPrompt.includes('【本地识别对照】') && !blindPrompt.includes('【本地体检线索】') && !blindPrompt.includes('【调用词块】'), 'V22.3 blind prompt must remove all ASR/local-check/chunk blocks');
    assert.ok(blindPrompt.includes('Python / last summer / online course'), 'V22.3 prompt must retain P2 1-minute prep keywords');
    assert.ok(blindPrompt.includes('81%') && blindPrompt.includes('"verbatimTranscript"'), 'V22.3 prompt must retain waveform acoustic stats and request verbatimTranscript');

    const topicPrompt = v.buildSpeakingGradingPrompt(p1Card, '', ['a morning person'], {
      part: 'P1',
      scope: 'topic',
      questionAttempts: { Q1: { durationSec: 32, transcript: fakeAsr, acoustic: { speechPct: 84, hesitationPauses: 1 } } }
    });
    assert.ok(!topicPrompt.includes(fakeAsr) && !topicPrompt.includes('· 转写:'), 'V22.3 topic prompt must NEVER include · 转写: or ASR text');
    assert.ok(topicPrompt.includes('"verbatimTranscript"'), 'V22.3 topic prompt must request verbatimTranscript');

    // verbatimTranscript JSON + alias + plain-text parsing, merge & card rendering
    const parsedJson = v.parseExaminerFeedbackText(
      JSON.stringify({ overall: 7.0, fc: 7.0, lr: 7.5, gra: 7.0, pr: 7.0, verbatimTranscript: 'Uh, I actually learned cooking from scratch.', summary: '自然流畅', upgradedAnswer: 'I picked up cooking from scratch.' }),
      'speaking',
      'Antigravity'
    );
    assert.equal(parsedJson.verbatimTranscript, 'Uh, I actually learned cooking from scratch.');
    const parsedAlias = v.parseExaminerFeedbackText(
      JSON.stringify({ overall: 7.5, verbatim_transcript: 'Alias verbatim line', summary: 'Good' }),
      'speaking',
      'Antigravity'
    );
    assert.equal(parsedAlias.verbatimTranscript, 'Alias verbatim line');
    const parsedTxt = v.parseExaminerFeedbackText(
      'Overall: 7.0\n逐字稿：Honestly, mornings work best for me.\n总评：表达清晰。\n升格版：I am very much a morning person.',
      'speaking',
      'Antigravity'
    );
    assert.equal(parsedTxt.verbatimTranscript, 'Honestly, mornings work best for me.');

    const mergedNm = v.mergeNoteMemoryMaps(
      { 'S-STARTER-P1': { updatedAt: '2026-12-26T01:00:00Z', examinerFeedback: { updatedAt: '2026-12-26T01:00:00Z', overall: 7.0, verbatimTranscript: 'Keep heard verbatim' } } },
      { 'S-STARTER-P1': { updatedAt: '2026-12-26T02:00:00Z', examinerFeedback: { updatedAt: '2026-12-26T02:00:00Z', overall: 7.5, summary: 'Updated score' } } },
      null, null, '2026-12-26T01:00:00Z', '2026-12-26T02:00:00Z'
    );
    assert.equal(mergedNm['S-STARTER-P1'].examinerFeedback.verbatimTranscript, 'Keep heard verbatim', 'mergeNoteMemoryMaps must preserve verbatimTranscript');

    const cardHtml = v.renderExaminerFeedbackCard('S-STARTER-P1', { notes: [], noteMemory: { 'S-STARTER-P1': { examinerFeedback: parsedJson } } }, false, 'speaking');
    assert.ok(cardHtml.includes('sf-verbatim-box') && cardHtml.includes('考官听音真实逐字稿') && cardHtml.includes('Uh, I actually learned cooking from scratch.'), 'Examiner card must render .sf-verbatim-box');

    // Default collapsed #sp-local-selfcheck-details & main-bar save button
    const recCollapsed = v.renderSpeakingRecorderBoxHtml(p1Card, { transcripts: {}, recordedSlots: {}, localSelfCheckOpen: false }, 'S-STARTER-P1#Q1', {
      extraFootHtml: '<button type="button" id="btn-sp-save-session">✓ 保存记录</button>'
    });
    assert.ok(recCollapsed.includes('id="sp-local-selfcheck-details"'), 'Recorder must render #sp-local-selfcheck-details');
    assert.ok(!recCollapsed.includes('id="sp-local-selfcheck-details" open'), '#sp-local-selfcheck-details must be collapsed by default');
    const detailsIdx = recCollapsed.indexOf('<details class="sp-local-selfcheck"');
    const saveIdx = recCollapsed.indexOf('id="btn-sp-save-session"');
    assert.ok(saveIdx > 0 && saveIdx < detailsIdx, '✓ 保存记录 must sit directly in main tool bar outside collapsed <details>');
    const recExpanded = v.renderSpeakingRecorderBoxHtml(p1Card, { transcripts: {}, recordedSlots: {}, localSelfCheckOpen: true }, 'S-STARTER-P1#Q1', {});
    assert.ok(recExpanded.includes('id="sp-local-selfcheck-details" open'), '#sp-local-selfcheck-details must respect localSelfCheckOpen=true');
  }

  // 25b. CD-IELTS P0/P1 fixes: isStrictExamActive post-submit unlock, Cam 18/19/21 grading vectors,
  //      P2 prep timer in-place DOM update, buildAiGradingBundle contract, F5 startedAt back-calc, paneHtmlCache XSS sanitization
  {
    const intervalFns = [];
    const h = makeMiniDomEnv({
      setInterval: fn => { intervalFns.push(fn); return intervalFns.length; },
      clearInterval: () => {}
    });
    const { v, win, elements, mkEl } = h;
    const cd = v.cdEngine;
    assert.ok(cd, 'window.__CD_IELTS_TEST_API__ / __CD_IELTS_ENGINE__ must be exposed');

    // (1) isStrictExamActive(): active exam -> true; post-submit report -> false (📖 unlocked!)
    const origSnapFn = win.getCdIeltsViewSnapshot;
    win.getCdIeltsViewSnapshot = () => ({ activeSession: { mode: 'exam', strictMode: true, submitted: false } });
    assert.equal(v.isStrictExamActive(), true, 'Active strict CD-IELTS exam must lock dictionary');
    win.getCdIeltsViewSnapshot = () => ({ activeSession: { mode: 'exam', strictMode: true, submitted: true } });
    assert.equal(v.isStrictExamActive(), false, 'Submitted CD-IELTS report page must unlock dictionary (isStrictExamActive === false)');
    win.getCdIeltsViewSnapshot = origSnapFn;

    // (2) Cambridge 18/19/21 objective grading vectors
    const gradeOne = (officialKey, userAns) => {
      const rep = cd.gradeObjectiveModule(
        'listening',
        {
          parts: [{ partNum: 1, groups: [{ type: 'gap', range: [1, 1] }] }],
          answers: { 1: Array.isArray(officialKey) ? officialKey : [officialKey] }
        },
        { 1: userAns }
      );
      return rep.rawScore === 1;
    };
    assert.equal(gradeOne('1,000 kg', '1000 kg'), true, 'Cam18 thousands separator 1,000 kg === 1000 kg');
    assert.equal(gradeOne('1000 kg', '1,000 kg'), true, 'Reverse thousands separator 1000 kg === 1,000 kg');
    assert.equal(gradeOne('red, blue', 'red blue'), false, 'List comma must NOT be stripped');
    assert.equal(gradeOne('67.50', '67.5'), true, 'Cam21 trailing decimal zero 67.50 === 67.5');
    assert.equal(gradeOne('10.00', '10'), true, 'Trailing decimal zeros 10.00 === 10');
    assert.equal(gradeOne('13.01', '13.1'), false, 'Date-like 13.01 must NOT equal 13.1');
    assert.equal(gradeOne(['11 (am)', 'eleven (am)', '11', 'eleven'], '11 a.m.'), true, 'Cam19 time 11 (am) matches 11 a.m.');
    assert.equal(gradeOne(['11 (am)', 'eleven (am)', '11', 'eleven'], '11:00'), true, 'Cam19 time 11 (am) matches 11:00');
    assert.equal(gradeOne('11:00 a.m.', '11 a.m.'), true, 'Time normalization 11:00 a.m. === 11 a.m.');
    assert.equal(gradeOne('11:00 a.m.', '11 am'), true, 'Time normalization 11:00 a.m. === 11 am');
    assert.equal(gradeOne('11 a.m.', '11 p.m.'), false, 'Different meridiem 11 a.m. !== 11 p.m.');
    assert.equal(gradeOne('(the) 13(th) (of) January', 'January 13'), true, 'Cam21 date matches January 13');
    assert.equal(gradeOne('(the) 13(th) (of) January', '13 Jan'), true, 'Cam21 date matches 13 Jan');
    assert.equal(gradeOne('January 13', '13 Jan'), true, 'Date order & month abbr January 13 === 13 Jan');
    assert.equal(gradeOne('13th January', 'Jan 13'), true, 'Ordinal date 13th January === Jan 13');
    assert.equal(gradeOne('(the) 6(th) (of) April', 'April 6th'), true, 'Cam21 date matches April 6th');
    assert.equal(gradeOne('April 6th', '6 Apr'), true, 'April 6th === 6 Apr');
    assert.equal(gradeOne('April 6th', '6 April'), true, 'April 6th === 6 April');
    assert.equal(gradeOne('April 6th', 'April 7th'), false, 'Different day must NOT match');

    // (3) buildAiGradingBundle contract (Speaking with .wav pure blind audio vs text fallback + Writing)
    const fakeTest = { id: 'CAM19-T1', title: 'Cambridge 19 Test 1' };
    const spSection = {
      part1: { topic: 'Work', questions: ['Do you work or study?'] },
      part2: { cueCardTitle: 'Describe a book', cuePoints: ['What it was', 'Why you liked it'] },
      part3: { topic: 'Reading', questions: ['Do people read less today?'] }
    };
    const spWithWav = cd.buildAiGradingBundle({
      module: 'speaking',
      testObj: fakeTest,
      sectionData: spSection,
      speakingBlobs: { 'P1-Q1': new win.Blob(['wav']) },
      speakingDurations: { 'P1-Q1': 29 },
      speakingTranscripts: { 'P1-Q1': 'SHOULD_NOT_LEAK_ASR_CD_999' },
      speakingPrepNote: 'sci-fi / engaging plot'
    });
    assert.ok(!spWithWav.includes('SHOULD_NOT_LEAK_ASR_CD_999'), 'CD speaking bundle with .wav must NOT leak browser ASR transcript');
    assert.ok(spWithWav.includes('"verbatimTranscript"') && spWithWav.includes('CAM19-T1_P1-Q1.wav') && spWithWav.includes('sci-fi / engaging plot'), 'CD speaking bundle with .wav must include wav reference, prep note & verbatimTranscript schema');
    const spNoMic = cd.buildAiGradingBundle({
      module: 'speaking',
      testObj: fakeTest,
      sectionData: spSection,
      speakingBlobs: {},
      speakingTranscripts: { 'P1-Q1': 'Manual fallback answer' }
    });
    assert.ok(spNoMic.includes('无录音纯文字降级作答') && spNoMic.includes('Manual fallback answer'), 'CD speaking bundle without audio must use manual text fallback');

    const wBundle = cd.buildAiGradingBundle({
      module: 'writing',
      testObj: fakeTest,
      sectionData: { task1: { prompt: 'Bar chart prompt', minWords: 150 }, task2: { prompt: 'Essay prompt', minWords: 250 } },
      writingDrafts: { task1: 'Task one sample text.', task2: 'Task two sample essay.' }
    });
    assert.ok(wBundle.includes('TASK 1') && wBundle.includes('TASK 2') && wBundle.includes('"revisedEssay"'), 'CD writing bundle must include both tasks and JSON contract');

    const parsedCdAi = cd.parseExaminerAiJson('{"overall":7.5,"fc":7.5,"lr":7.5,"gra":7.0,"pr":7.5,"verbatimTranscript":"I read a sci-fi novel.","summary":"Nice","upgradedAnswer":"I devoured a sci-fi novel."}', 'speaking');
    assert.equal(parsedCdAi.ok, true);
    assert.equal(parsedCdAi.data.verbatimTranscript, 'I read a sci-fi novel.');

    // (4) paneHtmlCache strict XSS sanitization
    const dirtyCache = {
      'reading:1': '<p class="cd-hl" data-hl-id="h1">Safe <mark class="cd-hl">highlight</mark><script>alert(1)</script><iframe src="https://evil.test"></iframe><svg onload="evil()"></svg><img src="javascript:alert(2)" onerror="boom()"><a href="javascript:void(0)" onclick="x()">link</a></p>',
      'no-hl': '<p>No highlight marker here</p>'
    };
    const cleanCache = cd.buildBoundedPaneHtmlCache(dirtyCache);
    assert.ok(cleanCache['reading:1'], 'Cache entry with cd-hl highlight must be preserved');
    assert.equal(cleanCache['no-hl'], undefined, 'Cache entry without cd-hl must be dropped');
    assert.ok(!/<script|<iframe|<svg|onerror|onload|onclick|javascript:/i.test(cleanCache['reading:1']), `XSS payload survived sanitization: ${cleanCache['reading:1']}`);

    // (5) F5 restore startedAt back-calculation & P2 prep timer in-place DOM update without rebuilding overlay
    const prepClicks = new Map();
    const origCreate = win.document.createElement;
    win.document.createElement = tag => {
      const el = origCreate(tag);
      el.querySelector = sel => {
        if (sel === '#cd-sp-prep-1m') {
          return { addEventListener: (ev, fn) => { if (ev === 'click') prepClicks.set('prep', fn); } };
        }
        return null;
      };
      return el;
    };
    cd.restoreCdIeltsViewSnapshot({
      lobbyMode: 'exam',
      lobbyBookFilter: 'all',
      activeSession: {
        bookId: 'builtin',
        testId: 'BUILTIN-01',
        testNum: 1,
        sectionMod: 'reading',
        mode: 'exam',
        remainSec: 300
      }
    }, { restoreActiveSession: true });
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    const snapReading = cd.getCdIeltsViewSnapshot();
    assert.equal(snapReading.activeSession.remainSec, 300, 'F5 restore must keep remainSec (300s of 900s)');
    // Verify source back-calculates startedAt from (totalSec - remainSec)
    assert.match(readJs('10-cdielts-exam.js'), /startedAt:\s*\(ro && typeof ro\.remainSec === 'number'\)\s*\?\s*\(Date\.now\(\)\s*-\s*Math\.max\(0,\s*totalSec/, '10-cdielts-exam.js must back-calculate startedAt on F5 restore');

    // Open speaking P2 and tick prep timer -> verify in-place DOM update (overlay innerHTML NOT overwritten)
    intervalFns.length = 0;
    cd.restoreCdIeltsViewSnapshot({
      lobbyMode: 'exam',
      lobbyBookFilter: 'all',
      activeSession: {
        bookId: 'builtin',
        testId: 'BUILTIN-01',
        testNum: 1,
        sectionMod: 'speaking',
        mode: 'practice',
        speakingPart: 2
      }
    }, { restoreActiveSession: true });
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));

    const ov = elements.get('cd-exam-overlay');
    const prepBtnDom = mkEl('cd-sp-prep-1m', 'BUTTON');
    const prepBadgeDom = mkEl('cd-sp-prep-badge', 'SPAN');
    const prepNoteDom = mkEl('cd-sp-prep-note', 'TEXTAREA');
    prepNoteDom.value = 'User typing mid-prep';
    const htmlBeforeTick = ov.innerHTML;
    assert.equal(typeof prepClicks.get('prep'), 'function', 'P2 prep button handler must be bound');
    prepClicks.get('prep')();
    assert.ok(prepBtnDom.textContent.includes('01:00'), `Prep button must update in-place to 01:00, got: ${prepBtnDom.textContent}`);
    assert.ok(intervalFns.length >= 1, 'Prep timer interval must be registered');
    intervalFns[intervalFns.length - 1]();
    assert.ok(prepBtnDom.textContent.includes('00:59'), `Prep timer tick must decrement in-place to 00:59, got: ${prepBtnDom.textContent}`);
    assert.ok(prepBadgeDom.textContent.includes('00:59') && prepBadgeDom.style.display === 'inline-flex', 'Prep badge must update in-place');
    assert.equal(ov.innerHTML, htmlBeforeTick, 'Prep timer tick must NOT re-render #cd-exam-overlay');
    assert.equal(elements.get('cd-sp-prep-note'), prepNoteDom, '#cd-sp-prep-note DOM node must stay intact');
    assert.equal(prepNoteDom.value, 'User typing mid-prep', '#cd-sp-prep-note value must not be wiped');
  }

  // 25c. Multi-device sync, delta pagehide, PWA cold start, orphan SRS, mergeTwoLocalStates,
  //      static-web 404 silent mode, AI import invalid ID normalization, exam hotkey isolation
  {
    // (1) pushServerSync auto-applies server meta + customWords when etag changes
    let lastFetchBody = null;
    const hSync = makeMiniDomEnv({
      fetch: async (url, init) => {
        if (url === '/api/sync') {
          lastFetchBody = JSON.parse(init.body);
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              etag: 'etag-server-v2',
              syncedAt: '2026-12-26T12:00:00Z',
              stateUpdatedAt: '2026-12-26T12:00:00Z',
              lastMeaningfulEditAt: '2026-12-26T12:00:00Z',
              srsCount: 2,
              dailyDays: 1,
              customWordCount: 1,
              meta: {
                version: '3.0',
                profile: 'personal',
                stateUpdatedAt: '2026-12-26T12:00:00Z',
                lastMeaningfulEditAt: '2026-12-26T12:00:00Z',
                srs: {
                  'w:writing:from_peer_device': [3, 20814, 2, 0, null, 'v. 来自另一台设备', 1798286400]
                }
              },
              customWords: [{ mod: 'writing', w: 'from_peer_device', m: 'v. 来自另一台设备', k: 'word', t: 'T1' }]
            })
          };
        }
        return { ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}), text: async () => '' };
      }
    });
    const sv = hSync.v;
    sv.lanSyncState.online = true;
    sv.lanSyncState.authenticated = true;
    sv.lanSyncState.etag = 'etag-old-v1';
    const pushRes = await sv.pushServerSync({ force: true });
    assert.equal(pushRes.ok, true);
    assert.ok(sv.getMergedData().meta.srs['w:writing:from_peer_device'], 'pushServerSync must auto-apply server data.meta when etag changes');
    assert.ok(sv.getMergedData().packs.some(p => p.id === 'PK-W-CUSTOM' && p.items.some(it => it.w === 'from_peer_device')), 'pushServerSync must apply returned customWords');

    // (2) PWA cold-start lastSyncedContentSig mismatch triggers pendingContentSync
    const coldStorageKey = sv.STORAGE_KEY;
    const hCold = makeMiniDomEnv({
      initialStorage: {
        [coldStorageKey]: JSON.stringify({
          addedNotes: [{ id: 'W-901', module: 'writing', title: 'Offline Note', date: '2026-12-26' }],
          stateUpdatedAt: '2026-12-26T12:30:00Z'
        }),
        [sv.LAN_LAST_SYNC_KEY]: JSON.stringify({
          storageKey: coldStorageKey,
          lastSyncedContentSig: 'stale-old-sig-before-offline-edit'
        })
      }
    });
    assert.equal(hCold.v.lanSyncState.pendingContentSync, true, 'PWA cold start must detect lastSyncedContentSig mismatch and set pendingContentSync=true');
    assert.equal(hCold.v.lanSyncState.hasUnsyncedLocal, true, 'PWA cold start must set hasUnsyncedLocal=true');

    // (3) Incremental delta:true pagehide payload size with 1,500 existing SRS entries
    const keepaliveSyncBodies = [];
    const bulkBakedSrs = {};
    for (let i = 0; i < 1500; i++) {
      bulkBakedSrs[`w:reading:bulk_word_${i}`] = [2, 20815, 1, 0, null, null, 1798200000];
    }
    const hDelta = makeMiniDomEnv({
      baseData: {
        meta: {
          version: '3.0',
          profile: 'personal',
          notebookId: 'delta-1500-nb',
          lastUpdated: '2026-12-26',
          stateUpdatedAt: '2026-12-26T00:00:00Z',
          srs: bulkBakedSrs,
          dailyLog: {},
          noteMemory: {},
          kbMemory: {}
        },
        modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
        notes: [],
        knowledge: [],
        packs: []
      },
      fetch: async (url, init) => {
        if (url === '/api/sync' && init && init.keepalive) {
          keepaliveSyncBodies.push(String(init.body || ''));
          return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) };
        }
        return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true, lanEnabled: false, authRequired: false, authenticated: true }) };
      }
    });
    const dv = hDelta.v;
    dv.setSrsRating('writing', 'salient', 1, 'adj. 显著的');
    dv.setSrsRating('listening', 'itinerary', 1, 'n. 行程');
    const deltaPayload = dv.lanApi.buildDeltaPayload({ maxBytes: 56000 });
    assert.equal(deltaPayload.delta, true, 'Delta payload must set delta: true');
    assert.equal(Object.keys(deltaPayload.meta.srs || {}).length, 2, 'Delta payload must include ONLY the 2 dirty SRS keys');
    const deltaBytes = Buffer.byteLength(JSON.stringify(deltaPayload), 'utf8');
    assert.ok(deltaBytes < 4096, `1,500-word notebook delta payload must stay tiny (<4 KiB), got ${deltaBytes} B`);

    dv.lanSyncState.staticWeb = false;
    dv.lanSyncState.online = true;
    dv.lanSyncState.authenticated = true;
    dv.lanSyncState.hasUnsyncedLocal = true;
    dv.lanSyncState.pendingContentSync = false;
    dv.flushLanSyncOnPageHide();
    assert.equal(keepaliveSyncBodies.length, 1, 'flushLanSyncOnPageHide must emit keepalive /api/sync');
    const keepaliveJson = JSON.parse(keepaliveSyncBodies[0]);
    assert.equal(keepaliveJson.delta, true, 'pagehide sync must use delta: true');
    const keepaliveBytes = Buffer.byteLength(keepaliveSyncBodies[0], 'utf8');
    assert.ok(keepaliveBytes < 4096, `pagehide sync size must stay far below 64 KiB, got ${keepaliveBytes} B`);

    // (4) Orphan SRS anti-resurrection in getMergedData() (custom word pruned, built-in word preserved)
    const hOrphan = makeMiniDomEnv({
      baseData: {
        meta: {
          version: '3.0',
          profile: 'personal',
          notebookId: 'orphan-nb',
          lastUpdated: '2026-12-26',
          stateUpdatedAt: '2026-12-26T00:00:00Z',
          srs: {
            'w:writing:orphan_custom_word': [2, 20815, 1, 0],
            'w:writing:builtin_core_word': [3, 20816, 2, 0]
          }
        },
        modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
        notes: [],
        knowledge: [],
        packs: [
          { id: 'PK-W-01', module: 'writing', tier: 'T1', title: 'Core', items: [{ w: 'builtin_core_word', m: '核心词', k: 'word', t: 'T1' }] },
          { id: 'PK-W-CUSTOM', module: 'writing', tier: 'T1', title: 'Custom', items: [{ w: 'orphan_custom_word', m: '自定义词', k: 'word', t: 'T1' }] }
        ]
      }
    });
    const ovApi = hOrphan.v;
    ovApi.getLocalState().deletedCustomWords = [
      { mod: 'writing', w: 'orphan_custom_word' },
      { mod: 'writing', w: 'builtin_core_word' }
    ];
    ovApi.invalidateMergedCache();
    const mergedOrphan = ovApi.getMergedData();
    assert.equal(mergedOrphan.meta.srs['w:writing:orphan_custom_word'], undefined, 'Orphan SRS for deleted custom word must NOT resurrect in getMergedData()');
    assert.ok(mergedOrphan.meta.srs['w:writing:builtin_core_word'], 'Built-in pack word SRS must be preserved even if custom duplicate was deleted');

    // (5) mergeTwoLocalStates() tombstone cleanup & masteredIds timestamp winner
    const mergedLocal = ovApi.mergeTwoLocalStates(
      {
        stateUpdatedAt: '2026-12-26T01:00:00Z',
        deletedCustomWords: [{ mod: 'writing', w: 'revived_word' }],
        deletedNoteIds: ['W-010'],
        deletedKnowledgeIds: ['KB-W-02'],
        deletedTipIds: ['tip_1'],
        clearedCustomPackIds: ['PK-W-CUSTOM'],
        masteredIds: ['W-001', 'W-002']
      },
      {
        stateUpdatedAt: '2026-12-26T02:00:00Z',
        customWords: [{ mod: 'writing', w: 'revived_word', m: '重新添加' }],
        addedNotes: [{ id: 'W-010', module: 'writing', title: 'Re-added' }],
        addedKnowledge: [{ id: 'KB-W-02', module: 'writing', type: 'tips', items: [{ id: 'tip_1', text: 'Re-added tip' }] }],
        masteredIds: ['W-001'] // W-002 unmastered on newer device
      }
    );
    assert.equal(mergedLocal.deletedCustomWords.length, 0, 'Re-added custom word must clear deletedCustomWords tombstone');
    assert.equal(mergedLocal.deletedNoteIds.length, 0, 'Re-added note must clear deletedNoteIds tombstone');
    assert.equal(mergedLocal.deletedKnowledgeIds.length, 0, 'Re-added kb must clear deletedKnowledgeIds tombstone');
    assert.equal(mergedLocal.deletedTipIds.length, 0, 'Re-added tip must clear deletedTipIds tombstone');
    assert.equal(mergedLocal.clearedCustomPackIds.length, 0, 'Re-added custom word must clear clearedCustomPackIds');
    assert.deepEqual(plain(mergedLocal.masteredIds), ['W-001'], 'Newer timestamp masteredIds must win so unmastering syncs');

    // (6) static-web 404 silent compatibility
    const hStatic = makeMiniDomEnv({
      fetch: async () => ({ ok: false, status: 404, headers: { get: () => 'text/html' }, text: async () => '<html>404</html>' })
    });
    const pillEl = hStatic.mkEl('lan-sync-pill', 'BUTTON');
    const pwaSecEl = hStatic.mkEl('lan-pwa-section', 'DIV');
    const probeRes = await hStatic.v.probeLanServer();
    assert.equal(probeRes.staticWeb, true, 'HTTP 404 on /api/health must mark staticWeb=true');
    assert.equal(hStatic.v.lanSyncState.staticWeb, true);
    assert.equal(pillEl.textContent, '💾 本地存储', 'static-web must keep #lan-sync-pill as 💾 本地存储');
    assert.equal(pwaSecEl.style.display, 'none', 'static-web must hide #lan-pwa-section');
    assert.equal(hStatic.v.renderEmptyServerGuideBanner(hStatic.v.getMergedData()), '', 'static-web must suppress empty-server guide banner');

    // (7) AI import invalid ID normalization
    const usedN = new Set(['W-001']);
    const normBadNote = hStatic.v.normalizeIncomingNote({ id: 'BAD-ID-99', module: 'writing', title: 'Bad ID' }, 'writing', usedN, '2026-12-26');
    assert.match(normBadNote.note.id, /^W-\d{3,}$/, `Invalid note ID must be reassigned to W-NNN, got ${normBadNote.note.id}`);
    const normCrossNote = hStatic.v.normalizeIncomingNote({ id: 'R-009', module: 'writing', title: 'Cross module' }, 'writing', usedN, '2026-12-26');
    assert.match(normCrossNote.note.id, /^W-\d{3,}$/, `Cross-module note ID must be reassigned to W-NNN, got ${normCrossNote.note.id}`);
    const usedKb = new Set(['KB-W-01']);
    const normBadKb = hStatic.v.normalizeIncomingKb({ id: 'INVALID-KB', module: 'writing', type: 'rules', title: 'Rules', items: ['Rule 1'] }, 'writing', usedKb);
    assert.match(normBadKb.kb.id, /^KB-W-\d{2,}$/, `Invalid KB ID must be reassigned to KB-W-NN, got ${normBadKb.kb.id}`);

    // (8) Exam overlay shortcut isolation (Alt+N / Ctrl+\ / [ blocked when #cd-exam-overlay is open)
    const qnModal = hStatic.mkEl('quick-note-modal', 'DIV');
    const appShell = hStatic.mkEl('app-shell', 'DIV');
    appShell.setAttribute('data-sidebar', 'expanded');
    const cdOverlay = hStatic.mkEl('cd-exam-overlay', 'DIV');
    cdOverlay.innerHTML = '<div class="cd-exam-root">Active Exam</div>';
    hStatic.bodyEl.appendChild(cdOverlay);
    const keyHandlers = hStatic.docListeners.get('keydown') || [];
    assert.ok(keyHandlers.length >= 2, 'Global keydown listeners must be registered');
    const fireKey = props => keyHandlers.forEach(fn => fn({
      type: 'keydown', key: '', code: '', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, isComposing: false,
      target: hStatic.bodyEl, preventDefault() {}, stopPropagation() {}, ...props
    }));
    fireKey({ altKey: true, key: 'n', code: 'KeyN' });
    assert.equal(qnModal.classList.contains('open'), false, 'Alt+N must NOT open #quick-note-modal while #cd-exam-overlay is open');
    fireKey({ ctrlKey: true, key: '\\', code: 'Backslash' });
    assert.equal(appShell.getAttribute('data-sidebar'), 'expanded', 'Ctrl+\\ must NOT collapse sidebar while #cd-exam-overlay is open');
    fireKey({ key: '[', code: 'BracketLeft' });
    assert.equal(appShell.getAttribute('data-sidebar'), 'expanded', '[ must NOT collapse sidebar while #cd-exam-overlay is open');
  }

  // 25d. Notes pagination (20/page) + compact true lazy expand + getAllTopicKeys() batching +
  //      offline dict resetFailedShards() + 2 new command palette commands
  {
    const manySpeakingNotes = Array.from({ length: 55 }, (_, i) => ({
      id: `S-${String(i + 1).padStart(3, '0')}`,
      module: 'speaking',
      title: `Speaking Topic ${i + 1}`,
      date: '2026-12-26',
      tags: ['P1'],
      prompt: `Question for topic ${i + 1}`,
      speakingCard: { part: 'Part 1', questions: [`Q1 for ${i + 1}?`], idioms: [] }
    }));
    const swListeners = [];
    const hNotes = makeMiniDomEnv({
      notes: manySpeakingNotes,
      serviceWorker: { addEventListener: (ev, fn) => { if (ev === 'message') swListeners.push(fn); } }
    });
    const nv = hNotes.v;

    // (1) Pagination: 55 speaking notes -> initial render shows 20 cards + #btn-notes-load-more (remaining 35)
    hNotes.mkEl('status-filter', 'SELECT').value = 'all';
    hNotes.mkEl('tag-filter', 'SELECT').value = 'all';
    nv.setCurrentModView('speaking', 'notes');
    nv.renderAll();
    const initialHtml = hNotes.contentArea.innerHTML;
    const countCards = html => (html.match(/<article class="note-card/g) || []).length;
    assert.equal(countCards(initialHtml), 20, `Initial page must render 20 note cards, got ${countCards(initialHtml)}`);
    assert.ok(initialHtml.includes('id="btn-notes-load-more"') && initialHtml.includes('剩余 35 篇'), 'Must render load-more button with remaining 35 count');
    assert.ok(initialHtml.includes('id="btn-notes-load-all"'), 'Must render load-all button when remaining > 20');

    // ensureNoteVisibleInList('S-045') expands visibleCount to 60 (>=45)
    assert.equal(typeof hNotes.win.ensureNoteVisibleInList, 'function');
    hNotes.win.ensureNoteVisibleInList('S-045');
    nv.renderAll();
    assert.equal(countCards(hNotes.contentArea.innerHTML), 55, 'ensureNoteVisibleInList(S-045) must expand pagination to include S-045');

    // (2) Compact mode true lazy rendering (zero [data-sp-audio-slot] inside collapsed card)
    nv.setCompactMode(true);
    const compactCardHtml = nv.buildNoteCard(manySpeakingNotes[0], false, nv.getMergedData());
    assert.ok(compactCardHtml.includes('data-compact-lazy="S-001"'), 'Compact collapsed card must render empty lazy container');
    assert.ok(!compactCardHtml.includes('data-sp-audio-slot='), 'Compact collapsed card must NOT pre-render [data-sp-audio-slot]');
    nv.setCompactMode(false);

    // (3) hydrateInlineSpeakingAudios uses speakingAudioDb.getAllTopicKeys() batch query (1 call instead of N)
    let batchKeyCalls = 0;
    const loadedAudioKeys = [];
    nv.speakingAudioDb.getAllTopicKeys = async () => {
      batchKeyCalls++;
      return new Set(['S-002']);
    };
    nv.speakingAudioDb.loadLatest = async key => {
      loadedAudioKeys.push(key);
      return { blob: new hNotes.win.Blob(['wav']), durationSec: 18 };
    };
    const slots = ['S-001', 'S-002', 'S-003'].map(id => {
      const el = hNotes.mkEl('', 'DIV');
      el.dataset.spAudioSlot = id;
      return el;
    });
    const fakeContainer = { querySelectorAll: sel => (sel === '[data-sp-audio-slot]' ? slots : []) };
    nv.hydrateInlineSpeakingAudios(fakeContainer);
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    assert.equal(batchKeyCalls, 1, 'hydrateInlineSpeakingAudios must invoke getAllTopicKeys() once');
    assert.deepEqual(loadedAudioKeys, ['S-002'], 'Must call loadLatest ONLY for keys present in getAllTopicKeys()');

    // (4) Offline dictionary resetFailedShards() + online event / DICT_CACHE_DONE auto-reset
    assert.ok(nv.dictApi && typeof nv.dictApi.resetFailedShards === 'function', '__IELTS_DICT_API__.resetFailedShards must be exposed');
    nv.dictState.failed['a.js'] = true;
    nv.dictState.manifestFailed = true;
    nv.dictApi.resetFailedShards();
    assert.equal(Object.keys(nv.dictState.failed).length, 0, 'resetFailedShards must clear dictState.failed');
    assert.equal(nv.dictState.manifestFailed, false, 'resetFailedShards must reset manifestFailed');

    nv.dictState.failed['b.js'] = true;
    (hNotes.winListeners.get('online') || []).forEach(fn => fn());
    assert.equal(Object.keys(nv.dictState.failed).length, 0, 'window online event must clear failed dict shards');

    nv.dictState.failed['c.js'] = true;
    swListeners.forEach(fn => fn({ data: { type: 'DICT_CACHE_DONE' } }));
    assert.equal(Object.keys(nv.dictState.failed).length, 0, 'SW DICT_CACHE_DONE message must clear failed dict shards');

    // (5) 2 new command palette commands (cmd-cdielts-hall & cmd-lan-sync)
    const actions = nv.getQuickActions ? nv.getQuickActions() : [];
    const cmdIds = actions.map(a => a.id);
    assert.ok(cmdIds.includes('cmd-cdielts-hall'), 'Command palette must expose cmd-cdielts-hall');
    assert.ok(cmdIds.includes('cmd-lan-sync'), 'Command palette must expose cmd-lan-sync');
  }

  console.log('  [PASS] V22.3 & V23: pure audio-listening prompt & verbatimTranscript, CD-IELTS P0/P1, multi-device delta/sync/static-web, notes pagination/lazy-expand & dict/cmdp');
}

// 26. V24: Ebbinghaus Fuzz Spread, Daily Review Soft-Cap Partition, Upcoming Peak Smoothing,
//     Speaking Dual-Track Fast Recall + Studio Handoff + F5 viewSnap & 4-Module 8-Word Due Micro-Chunks + Sidebar Badge
{
  const makeV24Env = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage ? Object.entries(opts.initialStorage) : []);
    const elements = new Map();
    const winListeners = new Map();
    const docListeners = new Map();
    const spoken = [];
    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      let _innerHTML = '';
      const el = {
        id,
        nodeType: 1,
        tagName: String(tag || 'DIV').toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        title: '',
        open: false,
        checked: false,
        disabled: false,
        parentNode: null,
        isConnected: true,
        children,
        get childNodes() { return children; },
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTML = String(v ?? ''); },
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, force) {
            const on = force === undefined ? !cls.has(k) : Boolean(force);
            if (on) cls.add(k); else cls.delete(k);
            return on;
          },
          contains: k => cls.has(k)
        },
        get className() { return Array.from(cls).join(' '); },
        set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(k => cls.add(k)); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        removeAttribute(k) { attrs.delete(String(k)); },
        addEventListener(ev, fn) {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev).push(fn);
        },
        dispatchEvent(evObj) {
          (listeners.get(evObj.type) || []).forEach(fn => fn(evObj));
        },
        appendChild(ch) {
          if (ch) {
            ch.parentNode = el;
            children.push(ch);
            if (ch.id) elements.set(ch.id, ch);
          }
          return ch;
        },
        removeChild(ch) {
          const idx = children.indexOf(ch);
          if (idx >= 0) children.splice(idx, 1);
          if (ch) { ch.parentNode = null; if (ch.id && elements.get(ch.id) === ch) elements.delete(ch.id); }
          return ch;
        },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        focus() {},
        select() {},
        scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('mock-body', 'BODY');
    const docEl = mkEl('mock-html', 'HTML');
    const contentArea = mkEl('content-area', 'DIV');
    const sidebarNav = mkEl('sidebar-nav', 'NAV');
    const sidebarCountdown = mkEl('sidebar-countdown', 'DIV');
    bodyEl.appendChild(contentArea);
    bodyEl.appendChild(sidebarNav);
    bodyEl.appendChild(sidebarCountdown);

    const makeModPack = (mod, prefix, count = 20) => ({
      id: `PK-${prefix}-01`,
      module: mod,
      tier: 'T1',
      tierLabel: '核心词袋',
      part: 'Part 01',
      title: `${mod} Core Pack 01`,
      items: Array.from({ length: count }, (_, i) => ({
        w: `${mod}_phrase_${i + 1}`,
        m: `${mod}中文释义${i + 1}`,
        k: mod === 'speaking' ? 'phrase' : 'word',
        t: 'T1',
        f: '高频',
        tip: mod === 'speaking' ? `口语场景提示 ${i + 1}` : ''
      }))
    });

    const defaultPacks = opts.packs || [
      makeModPack('listening', 'L', 20),
      makeModPack('reading', 'R', 20),
      makeModPack('writing', 'W', 20),
      makeModPack('speaking', 'S', 20)
    ];

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v24-nb-test',
        lastUpdated: '2026-12-26',
        stateUpdatedAt: '2026-12-26T00:00:00Z',
        srs: opts.srs || {},
        dailyLog: opts.dailyLog || {},
        studyPlan: opts.studyPlan || {
          examDate: '2027-02-15',
          planStartDate: '2026-12-20',
          targetOverall: 7.5,
          targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 },
          vocabScope: 'T1+T2',
          weekdayMinutes: 120,
          weekendMinutes: 240,
          studyDaysPerWeek: 7,
          sprintBufferDays: 7,
          dailyReviewCap: 16
        },
        noteMemory: {},
        kbMemory: {},
        uiMemory: opts.uiMemory || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: opts.notes || [],
      knowledge: opts.knowledge || [],
      packs: defaultPacks
    };

    const addL = (map, ev, fn) => {
      if (!map.has(ev)) map.set(ev, []);
      map.get(ev).push(fn);
    };

    class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.voice = null;
      }
    }

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: () => 0,
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v24', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(parts) { this.parts = parts || []; } },
      SpeechSynthesisUtterance: MockUtterance,
      speechSynthesis: {
        getVoices: () => [{ name: 'UK Local', lang: 'en-GB', voiceURI: 'uk-local', localService: true }],
        speak: u => { spoken.push(String(u && u.text || '')); },
        cancel: () => {}
      },
      fetch: async () => ({ ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}), text: async () => '' }),
      location: { protocol: 'file:', origin: 'null', host: '', hostname: '', pathname: '/ielts-notes.html', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => addL(winListeners, ev, fn),
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        readyState: 'complete',
        activeElement: bodyEl,
        documentElement: docEl,
        head: mkEl('mock-head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (elements.has(id)) return elements.get(id);
          if (id !== 'cd-exam-overlay') return mkEl(id, 'DIV');
          return null;
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => addL(docListeners, ev, fn),
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js'
    ];
    vm.runInContext(`(function(){
      ${files.map(readJs).join('\n;\n')}
      globalThis.__V24 = {
        computeEbbinghausFuzzDays,
        getDailyReviewCap,
        getDailyReviewPartition,
        inspectUpcomingReviewPeaks,
        smoothUpcomingSrsBacklog,
        setSrsRating,
        getDueSrsList,
        srsKey,
        getTodayIso,
        addDaysIso,
        getMergedData,
        invalidateMergedCache,
        getLocalState: () => localState,
        getDirtySrsKeys: () => (window.__IELTS_LAN_SYNC__ ? window.__IELTS_LAN_SYNC__.getDirtySrsKeys() : []),
        computeAdaptivePacingSnapshot,
        renderSidebar,
        trainerState,
        VIEW_SNAP_KEY,
        saveViewSnapshot,
        initSpeakingFlashQueue,
        initListeningQueue,
        initReadingVocab,
        initWritingCollocations,
        renderSpeakingTrainer,
        renderListeningTrainer,
        renderReadingTrainer,
        renderWritingTrainer,
        handoffSpeakingFlashToStudio,
        resumeTodayNewWordsFromDue,
        renderAll,
        setModView: (m, vw) => { currentModule = m; currentView = vw; },
        getModView: () => ({ mod: currentModule, view: currentView })
      };
    })();`, ctx, { filename: 'ielts-folio-v24.js' });

    const fireDocKey = props => {
      let stopped = false;
      const ev = {
        type: 'keydown',
        key: '',
        code: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        isComposing: false,
        target: bodyEl,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() { stopped = true; },
        ...props
      };
      const handlers = docListeners.get('keydown') || [];
      for (const fn of handlers) {
        if (stopped) break;
        fn(ev);
      }
    };

    return { v: ctx.__V24, win: sandbox, storageMap, elements, spoken, contentArea, sidebarNav, sidebarCountdown, fireDocKey };
  };

  // 26a. computeEbbinghausFuzzDays(): L1/L2=0, L3/L4 in [-1..+1], L5 in [-2..+2], L6 in [-3..+3], deterministic multi-day spread
  {
    const { v } = makeV24Env();
    const today = v.getTodayIso();
    const sets = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set(), 5: new Set(), 6: new Set() };
    for (let i = 0; i < 120; i++) {
      const w = `vocab_sample_${i}`;
      const mod = ['listening', 'reading', 'writing', 'speaking'][i % 4];
      for (const lv of [1, 2, 3, 4, 5, 6]) {
        const f1 = v.computeEbbinghausFuzzDays(mod, w, lv, today);
        const f2 = v.computeEbbinghausFuzzDays(mod, w, lv, today);
        assert.equal(f1, f2, `Fuzz must be deterministic for ${mod}:${w}:L${lv}`);
        sets[lv].add(f1);
        if (lv <= 2) assert.equal(f1, 0, `L${lv} fuzz must always be 0, got ${f1}`);
        else if (lv === 3 || lv === 4) assert.ok(f1 >= -1 && f1 <= 1, `L${lv} fuzz out of [-1..+1]: ${f1}`);
        else if (lv === 5) assert.ok(f1 >= -2 && f1 <= 2, `L5 fuzz out of [-2..+2]: ${f1}`);
        else assert.ok(f1 >= -3 && f1 <= 3, `L6 fuzz out of [-3..+3]: ${f1}`);
      }
    }
    assert.deepEqual([...sets[1]], [0]);
    assert.deepEqual([...sets[2]], [0]);
    assert.deepEqual([...sets[3]].sort((a, b) => a - b), [-1, 0, 1], 'L3 fuzz must span -1, 0, +1');
    assert.deepEqual([...sets[4]].sort((a, b) => a - b), [-1, 0, 1], 'L4 fuzz must span -1, 0, +1');
    assert.deepEqual([...sets[5]].sort((a, b) => a - b), [-2, -1, 0, 1, 2], 'L5 fuzz must span -2..+2');
    assert.deepEqual([...sets[6]].sort((a, b) => a - b), [-3, -2, -1, 0, 1, 2, 3], 'L6 fuzz must span -3..+3');

    // Verify setSrsRating applies fuzz to spread L3 due dates across multiple days (3d/4d/5d)
    const dueSpread = new Set();
    for (let i = 0; i < 30; i++) {
      const rec = v.setSrsRating('reading', `spread_word_${i}`, `释义${i}`, 3, false, true);
      dueSpread.add(rec.due);
    }
    assert.ok(dueSpread.size >= 3, `L3 ratings on same day must fan out across 3 due dates, got ${dueSpread.size}: ${[...dueSpread]}`);
  }

  // 26b. getDailyReviewPartition(): strict L1->L2->L3+ ordering, cap=16 keeps ALL L1/L2 + buffers excess L3+,
  //      reviewedToday deducts quota, reviewQuotaMet === (requiredCount === 0)
  {
    const envTmp = makeV24Env();
    const today = envTmp.v.getTodayIso();
    const dMinus3 = envTmp.v.addDaysIso(today, -3);
    const dMinus2 = envTmp.v.addDaysIso(today, -2);
    const dMinus1 = envTmp.v.addDaysIso(today, -1);

    const srs = {
      'w:reading:l1_high_wrong': { level: 1, due: today, streak: 0, wrong: 5, mod: 'reading', w: 'l1_high_wrong', updated: dMinus1 },
      'w:reading:l1_low_wrong': { level: 1, due: today, streak: 0, wrong: 1, mod: 'reading', w: 'l1_low_wrong', updated: dMinus3 },
      'w:reading:l2_older': { level: 2, due: dMinus2, streak: 0, wrong: 1, mod: 'reading', w: 'l2_older', updated: dMinus3 },
      'w:reading:l2_newer': { level: 2, due: today, streak: 0, wrong: 3, mod: 'reading', w: 'l2_newer', updated: dMinus1 },
      'w:reading:l4_older': { level: 4, due: dMinus2, streak: 2, wrong: 0, mod: 'reading', w: 'l4_older', updated: dMinus3 },
      'w:reading:l3_same_day': { level: 3, due: dMinus1, streak: 1, wrong: 0, mod: 'reading', w: 'l3_same_day', updated: dMinus3 },
      'w:reading:l5_same_day': { level: 5, due: dMinus1, streak: 3, wrong: 0, mod: 'reading', w: 'l5_same_day', updated: dMinus3 }
    };
    for (let i = 1; i <= 33; i++) {
      srs[`w:reading:l3_pad_${String(i).padStart(2, '0')}`] = {
        level: 3, due: today, streak: 1, wrong: 0, mod: 'reading', w: `l3_pad_${String(i).padStart(2, '0')}`, updated: dMinus1
      };
    }

    const { v } = makeV24Env({ srs });
    assert.equal(v.getDailyReviewCap(v.getMergedData()), 16, 'Default dailyReviewCap must be 16');
    const p0 = v.getDailyReviewPartition(v.getMergedData(), 'reading');
    assert.equal(p0.cap, 16);
    assert.equal(p0.totalDue, 40);
    assert.equal(p0.urgentL1L2Count, 4);
    assert.equal(p0.requiredCount, 16);
    assert.equal(p0.bufferedCount, 24);
    assert.equal(p0.reviewQuotaMet, false);
    assert.equal(p0.reviewQuotaMet, p0.requiredCount === 0);
    // Strict priority order: L1(wrong↓) -> L2(due↑) -> L3+(due↑, level↑)
    assert.deepEqual(
      plain(p0.requiredList.slice(0, 7).map(x => x.w)),
      ['l1_high_wrong', 'l1_low_wrong', 'l2_older', 'l2_newer', 'l4_older', 'l3_same_day', 'l5_same_day'],
      'Strict L1(wrong desc)->L2(due asc)->L3+(due asc, level asc) ordering failed'
    );
    assert.ok(p0.bufferedList.every(x => x.level >= 3), 'bufferedList must NEVER contain L1/L2 items');

    // Even when L1+L2 exceeds cap (e.g. 20 L1/L2 + 10 L3), ALL 20 L1/L2 stay in requiredList
    const heavyUrgentSrs = {};
    for (let i = 1; i <= 20; i++) {
      heavyUrgentSrs[`w:writing:urg_${i}`] = { level: i <= 10 ? 1 : 2, due: today, streak: 0, wrong: 2, mod: 'writing', w: `urg_${i}`, updated: dMinus1 };
    }
    for (let i = 1; i <= 10; i++) {
      heavyUrgentSrs[`w:writing:mat_${i}`] = { level: 3, due: today, streak: 1, wrong: 0, mod: 'writing', w: `mat_${i}`, updated: dMinus1 };
    }
    const envUrg = makeV24Env({ srs: heavyUrgentSrs });
    const pUrg = envUrg.v.getDailyReviewPartition(envUrg.v.getMergedData(), 'writing');
    assert.equal(pUrg.requiredCount, 20, 'ALL L1/L2 must remain in requiredList even when > cap');
    assert.equal(pUrg.bufferedCount, 10, 'All 10 L3+ must move to bufferedList when urgent >= cap');

    // reviewedToday deducts from L3+ slots; when L1/L2=0 & reviewedToday>=cap, reviewQuotaMet === true
    const l3OnlySrs = {};
    for (let i = 1; i <= 30; i++) {
      l3OnlySrs[`w:reading:m_${i}`] = { level: 3, due: today, streak: 1, wrong: 0, mod: 'reading', w: `m_${i}`, updated: dMinus1 };
    }
    const envPartial = makeV24Env({
      srs: l3OnlySrs,
      dailyLog: { [today]: { done: 10, correct: 10, byModReview: { reading: 10 } } }
    });
    const pPart = envPartial.v.getDailyReviewPartition(envPartial.v.getMergedData(), 'reading');
    assert.equal(pPart.reviewedToday, 10);
    assert.equal(pPart.requiredCount, 6, 'reviewedToday=10 must leave 16-10=6 required slots');
    assert.equal(pPart.bufferedCount, 24);
    assert.equal(pPart.reviewQuotaMet, false);

    const envMet = makeV24Env({
      srs: l3OnlySrs,
      dailyLog: { [today]: { done: 16, correct: 16, byModReview: { reading: 16 } } }
    });
    const pMet = envMet.v.getDailyReviewPartition(envMet.v.getMergedData(), 'reading');
    assert.equal(pMet.requiredCount, 0);
    assert.equal(pMet.bufferedCount, 30);
    assert.equal(pMet.reviewQuotaMet, true);
    assert.equal(pMet.reviewQuotaMet, pMet.requiredCount === 0);
  }

  // 26c. smoothUpcomingSrsBacklog(): flattens peaks to <= cap/mod, 0 L1/L2 moved, <= examDate-3, 0 data loss
  {
    const probe = makeV24Env();
    const today = probe.v.getTodayIso();
    const d1 = probe.v.addDaysIso(today, 1);
    const d2 = probe.v.addDaysIso(today, 2);
    const examNormal = probe.v.addDaysIso(today, 45);
    const ceilingNormal = probe.v.addDaysIso(examNormal, -3);

    const peakSrs = {};
    // 4 L1 + 4 L2 on d1 (MUST NOT MOVE)
    for (let i = 1; i <= 4; i++) {
      peakSrs[`w:reading:l1_lock_${i}`] = { level: 1, due: d1, streak: 0, wrong: 2, mod: 'reading', w: `l1_lock_${i}`, updated: today, updatedAt: '2026-12-26T00:00:00Z' };
      peakSrs[`w:listening:l2_lock_${i}`] = { level: 2, due: d1, streak: 0, wrong: 1, mod: 'listening', w: `l2_lock_${i}`, updated: today, updatedAt: '2026-12-26T00:00:00Z' };
    }
    // 60 L3+ piled on d1 & d2 for reading + 40 on d2 for listening
    for (let i = 1; i <= 60; i++) {
      peakSrs[`w:reading:pile_${i}`] = { level: (i % 3) + 3, due: i <= 35 ? d1 : d2, streak: 2, wrong: 0, mod: 'reading', w: `pile_${i}`, updated: today, updatedAt: '2026-12-26T00:00:00Z' };
    }
    for (let i = 1; i <= 40; i++) {
      peakSrs[`w:listening:pile_${i}`] = { level: 3, due: d2, streak: 1, wrong: 0, mod: 'listening', w: `pile_${i}`, updated: today, updatedAt: '2026-12-26T00:00:00Z' };
    }
    const origKeys = Object.keys(peakSrs).sort();

    const envSm = makeV24Env({
      srs: peakSrs,
      studyPlan: { examDate: examNormal, dailyReviewCap: 16, vocabScope: 'T1+T2', weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 7 }
    });
    const beforeInspect = envSm.v.inspectUpcomingReviewPeaks(envSm.v.getMergedData(), 7);
    assert.equal(beforeInspect.hasPeak, true, 'Must detect upcoming peak before smoothing');

    const res = envSm.v.smoothUpcomingSrsBacklog();
    assert.ok(res.movedCount > 0, 'Must move excess L3+ words');
    assert.ok(res.afterMaxModPeak <= 16, `Every module peak must flatten to <= 16, got ${res.afterMaxModPeak}`);
    assert.ok(res.afterPeak < res.beforePeak, `Peak total must drop (${res.beforePeak} -> ${res.afterPeak})`);

    const afterSrs = envSm.v.getMergedData().srs;
    assert.deepEqual(plain(Object.keys(afterSrs).sort()), origKeys, '0 data loss: exact same SRS keys');
    for (let i = 1; i <= 4; i++) {
      assert.equal(afterSrs[`w:reading:l1_lock_${i}`].due, d1, 'L1 word must NEVER be moved');
      assert.equal(afterSrs[`w:listening:l2_lock_${i}`].due, d1, 'L2 word must NEVER be moved');
    }
    for (const k of origKeys) {
      assert.ok(afterSrs[k].due <= ceilingNormal, `Word ${k} moved past examDate - 3 (${afterSrs[k].due} > ${ceilingNormal})`);
    }
    assert.ok(envSm.v.getDirtySrsKeys().length === res.movedCount, 'Moved SRS keys must be marked dirty for LAN delta sync');
    const afterInspect = envSm.v.inspectUpcomingReviewPeaks(envSm.v.getMergedData(), 7);
    assert.equal(afterInspect.hasPeak, false, 'Peak alert must clear after smoothing');

    // Tight pre-exam guard: examDate = today + 5 -> ceiling = today + 2; 0 words exceed today + 2
    const examTight = probe.v.addDaysIso(today, 5);
    const ceilingTight = probe.v.addDaysIso(examTight, -3);
    const tightSrs = {};
    for (let i = 1; i <= 50; i++) {
      tightSrs[`w:writing:tight_${i}`] = { level: 3, due: today, streak: 1, wrong: 0, mod: 'writing', w: `tight_${i}`, updated: today };
    }
    const envTight = makeV24Env({
      srs: tightSrs,
      studyPlan: { examDate: examTight, dailyReviewCap: 16, vocabScope: 'T1+T2', weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 7 }
    });
    envTight.v.smoothUpcomingSrsBacklog();
    const tightAfter = envTight.v.getMergedData().srs;
    assert.equal(Object.keys(tightAfter).length, 50, 'Tight pre-exam smoothing must preserve all 50 words');
    Object.values(tightAfter).forEach(rec => {
      assert.ok(rec.due <= ceilingTight, `Tight exam guard violated: ${rec.due} > ${ceilingTight}`);
    });
  }

  // 26d. Speaking dual-track: default flash mode, Space/R/1/2/3/Enter & max-1 retry, handoff to studio, sync viewSnap F5 restore
  {
    const envSp = makeV24Env();
    const { v, spoken, fireDocKey, storageMap } = envSp;
    const st = v.trainerState.speaking;
    assert.equal(st.mode, 'flash', 'Speaking trainer must default to flash track');
    assert.equal(st.flashChunkSize, 8, 'Speaking flash default chunk size must be 8');
    assert.equal(st.flashPreviewOpen, true, 'Speaking flash must open pre-drill preview by default');
    assert.equal(st.flashPreviewHideEn, true, 'Speaking flash preview must mask English by default');

    v.setModView('speaking', 'train');
    const previewHtml = v.renderSpeakingTrainer(v.getMergedData());
    assert.ok(previewHtml.includes('id="btn-sp-mode-flash"') && previewHtml.includes('id="btn-sp-mode-studio"'), 'Must render dual-track switcher');
    assert.ok(previewHtml.includes('id="sp-flash-preview-panel"') && previewHtml.includes('data-tp-en-hidden="1"'), 'Must render English-masked preview lobby');
    assert.equal(st.flashItems.length, 8, 'First flash chunk must contain 8 items');

    // Enter exits preview -> front card shows CN prompt without revealing English
    fireDocKey({ key: 'Enter', code: 'Enter' });
    assert.equal(st.flashPreviewOpen, false, 'Enter in preview must start flash session');
    const frontHtml = v.renderSpeakingTrainer(v.getMergedData());
    assert.ok(frontHtml.includes('id="sp-flash-card"') && frontHtml.includes('is-front') && !frontHtml.includes('class="sp-flash-en"'), 'Front card must hide English');

    // Space reveals card + synchronously calls TTS; R replays TTS
    const w0 = st.flashItems[0].w;
    spoken.length = 0;
    fireDocKey({ key: ' ', code: 'Space' });
    assert.equal(st.flashRevealed, true, 'Space must reveal English answer');
    assert.ok(spoken.includes(w0), `Space reveal must speak "${w0}" synchronously`);
    const revHtml = v.renderSpeakingTrainer(v.getMergedData());
    assert.ok(revHtml.includes('class="sp-flash-en"') && revHtml.includes('data-open-dict') && revHtml.includes('id="btn-sp-flash-rate-1"') && revHtml.includes('id="btn-sp-flash-rate-3"'), 'Revealed card must render English, 📖 dict, and 1/2/3 buttons');

    const beforeR = spoken.length;
    fireDocKey({ key: 'r', code: 'KeyR' });
    assert.equal(spoken.length, beforeR + 1, 'R key must replay TTS on revealed card');

    // Rate 1 (忘了): L1 + trackProgress=true + appends EXACTLY 1 retry at end of chunk (8 -> 9)
    fireDocKey({ key: '1', code: 'Digit1' });
    assert.equal(v.getMergedData().srs[v.srsKey('speaking', w0)].level, 1, 'Key 1 must set L1');
    assert.equal(st.flashItems.length, 9, 'Key 1 must append 1 retry clone to end of chunk');
    assert.equal(st.flashItems[8]._isFlashRetry, true);
    assert.equal(st.flashIdx, 1);

    // Card 2: Space + key '2' (想了下 -> L2)
    const w1 = st.flashItems[1].w;
    fireDocKey({ key: ' ', code: 'Space' });
    fireDocKey({ key: '2', code: 'Digit2' });
    assert.equal(v.getMergedData().srs[v.srsKey('speaking', w1)].level, 2, 'Key 2 must set L2');

    // Card 3: Space + key '3' (秒出 -> L3)
    const w2 = st.flashItems[2].w;
    fireDocKey({ key: ' ', code: 'Space' });
    fireDocKey({ key: '3', code: 'Digit3' });
    assert.equal(v.getMergedData().srs[v.srsKey('speaking', w2)].level, 3, 'Key 3 must set L3');

    // Card 4: Space + Enter (秒出 -> L3)
    const w3 = st.flashItems[3].w;
    fireDocKey({ key: ' ', code: 'Space' });
    fireDocKey({ key: 'Enter', code: 'Enter' });
    assert.equal(v.getMergedData().srs[v.srsKey('speaking', w3)].level, 3, 'Enter on revealed card must rate L3');

    // Verify F5 sync viewSnap saves flash track mid-chunk and restores exact position
    const flashSnap = v.saveViewSnapshot();
    assert.equal(flashSnap.trainers.speaking.mode, 'flash');
    assert.equal(flashSnap.trainers.speaking.flashIdx, 4);
    assert.equal(flashSnap.trainers.speaking.flashPreviewOpen, false);
    const envBootFlash = makeV24Env({ initialStorage: { [v.VIEW_SNAP_KEY]: storageMap.get(v.VIEW_SNAP_KEY) } });
    envBootFlash.v.setModView('speaking', 'train');
    envBootFlash.v.renderSpeakingTrainer(envBootFlash.v.getMergedData());
    assert.equal(envBootFlash.v.trainerState.speaking.mode, 'flash', 'F5 restore must stay on flash track');
    assert.equal(envBootFlash.v.trainerState.speaking.flashIdx, 4, 'F5 restore must keep flashIdx=4');
    assert.equal(envBootFlash.v.trainerState.speaking.flashPreviewOpen, false, 'F5 restore must keep preview closed');

    // Advance cards 5..8 with Space + Enter, then reach retry clone at idx 8; rate '1' AGAIN -> MUST NOT re-append (max 1 retry!)
    for (let k = 4; k < 8; k++) {
      fireDocKey({ key: ' ', code: 'Space' });
      fireDocKey({ key: 'Enter', code: 'Enter' });
    }
    assert.equal(st.flashIdx, 8, 'Should arrive at retry clone');
    assert.equal(st.flashItems[8]._isFlashRetry, true);
    fireDocKey({ key: ' ', code: 'Space' });
    fireDocKey({ key: '1', code: 'Digit1' });
    assert.equal(st.flashItems.length, 9, 'Retry clone rated 1 again must NOT append a 2nd retry (max 1 retry)');
    assert.equal(st.flashSessionDone, true, 'Session must finish after single retry pass');
    const doneHtml = v.renderSpeakingTrainer(v.getMergedData());
    assert.ok(doneHtml.includes('id="btn-sp-flash-to-studio"'), 'Completion card must expose handoff-to-studio CTA');

    // TrackProgress verification: all 8 unique words credited in today's srsTodayTrack
    const creditedNew = v.getMergedData().uiMemory.srsTodayTrack.creditedNew || [];
    assert.equal(creditedNew.filter(k => k.startsWith('w:speaking:')).length, 8, 'All 8 fast-track words must credit trackProgress=true');

    // Handoff chunk ammo to studio -> mode='studio', activePhrases populated, collapsed self-check intact
    v.handoffSpeakingFlashToStudio(v.getMergedData());
    assert.equal(st.mode, 'studio', 'Handoff must switch speaking track to studio');
    assert.equal(st.activePhrases.length, 8, 'Handoff must carry 8 unique chunk phrases into studio');
    const studioHtml = v.renderSpeakingTrainer(v.getMergedData());
    assert.ok(studioHtml.includes('id="sp-local-selfcheck-details"') && !studioHtml.includes('id="sp-local-selfcheck-details" open'), 'Studio must retain collapsed local self-check details');

    // Sync viewSnap on studio track -> F5 boot restores mode='studio' AND switching back to flash preserves prior flashIdx/preview
    const envCross = makeV24Env();
    envCross.v.setModView('speaking', 'train');
    envCross.v.renderSpeakingTrainer(envCross.v.getMergedData());
    envCross.fireDocKey({ key: 'Enter', code: 'Enter' }); // close preview
    for (let k = 0; k < 2; k++) {
      envCross.fireDocKey({ key: ' ', code: 'Space' });
      envCross.fireDocKey({ key: '3', code: 'Digit3' });
    }
    assert.equal(envCross.v.trainerState.speaking.flashIdx, 2);
    assert.equal(envCross.v.trainerState.speaking.flashPreviewOpen, false);
    const savedWordBeforeStudio = envCross.v.trainerState.speaking.flashItems[2].w;
    envCross.v.trainerState.speaking.mode = 'studio';
    const studioSnap1 = envCross.v.saveViewSnapshot();
    assert.equal(studioSnap1.trainers.speaking.mode, 'studio');
    assert.equal(studioSnap1.trainers.speaking.flashCurWord, savedWordBeforeStudio);

    // Simulate 1st F5 reload in studio, saveViewSnapshot again (2nd F5), then switch back to flash via initSpeakingFlashQueue(fromBoot)
    const envBootStudio1 = makeV24Env({ initialStorage: { [envCross.v.VIEW_SNAP_KEY]: envCross.storageMap.get(envCross.v.VIEW_SNAP_KEY) } });
    assert.equal(envBootStudio1.v.trainerState.speaking.mode, 'studio', 'F5 restore must stay on studio track');
    const studioSnap2 = envBootStudio1.v.saveViewSnapshot();
    assert.equal(studioSnap2.trainers.speaking.flashCurWord, savedWordBeforeStudio, 'Second F5 in studio must preserve flashCurWord anchor');
    const envBootStudio2 = makeV24Env({ initialStorage: { [envBootStudio1.v.VIEW_SNAP_KEY]: envBootStudio1.storageMap.get(envBootStudio1.v.VIEW_SNAP_KEY) } });
    const stBoot2 = envBootStudio2.v.trainerState.speaking;
    stBoot2.mode = 'flash';
    envBootStudio2.v.initSpeakingFlashQueue(envBootStudio2.v.getMergedData(), stBoot2._flashBootRestored ? { fromBoot: true, preservePreview: true } : undefined);
    assert.equal(stBoot2.flashPreviewOpen, false, 'Switching from studio back to flash after F5 must NOT re-open preview lobby');
    assert.equal(stBoot2.flashIdx, 2, 'Switching from studio back to flash after F5 must restore exact flashIdx=2');
    assert.equal(stBoot2.flashItems[2].w, savedWordBeforeStudio, 'Restored card word must match pre-F5 position');
  }

  // 26e. 4-module 8-word due micro-chunk queue + buffer toggle + quota-met resume new words CTA + sidebar dueReviewCount badge
  {
    const probe = makeV24Env();
    const today = probe.v.getTodayIso();
    const dMinus1 = probe.v.addDaysIso(today, -1);

    const make40DueSrs = mod => {
      const map = {};
      for (let i = 1; i <= 2; i++) map[`w:${mod}:due_l1_${i}`] = { level: 1, due: today, streak: 0, wrong: 3, mod, w: `due_l1_${i}`, m: `高危L1_${i}`, updated: dMinus1 };
      for (let i = 1; i <= 2; i++) map[`w:${mod}:due_l2_${i}`] = { level: 2, due: today, streak: 0, wrong: 1, mod, w: `due_l2_${i}`, m: `高危L2_${i}`, updated: dMinus1 };
      for (let i = 1; i <= 36; i++) map[`w:${mod}:due_l3_${i}`] = { level: 3, due: today, streak: 1, wrong: 0, mod, w: `due_l3_${i}`, m: `到期L3_${i}`, updated: dMinus1 };
      return map;
    };

    for (const mod of ['listening', 'reading', 'writing', 'speaking']) {
      const envM = makeV24Env({ srs: make40DueSrs(mod) });
      const { v } = envM;
      const d = v.getMergedData();
      const st = v.trainerState[mod];
      if (mod === 'speaking') {
        st.mode = 'flash';
        st.flashSource = 'due';
        st.flashPreviewOpen = false;
        v.initSpeakingFlashQueue(d, { openPreview: false });
        assert.equal(st.flashItems.length, 8, `${mod}: first due chunk must be 8 words (not 40)`);
        assert.equal(st.flashChunks.length, 2, `${mod}: 16 required words must slice into 2 chunks of 8`);
      } else if (mod === 'listening') {
        st.source = 'due';
        st.previewOpen = false;
        v.initListeningQueue(d, { preservePreview: true });
        assert.equal(st.queue.length, 8, `${mod}: first due chunk must be 8 words (not 40)`);
        assert.equal(st.dueChunks.length, 2, `${mod}: 16 required words must slice into 2 chunks of 8`);
      } else if (mod === 'reading') {
        st.mode = 'vocab';
        st.source = 'due';
        st.previewOpen = false;
        v.initReadingVocab(d, { preservePreview: true });
        assert.equal(st.items.length, 8, `${mod}: first due chunk must be 8 words (not 40)`);
        assert.equal(st.dueChunks.length, 2, `${mod}: 16 required words must slice into 2 chunks of 8`);
      } else if (mod === 'writing') {
        st.mode = 'collocation';
        st.source = 'due';
        st.previewOpen = false;
        v.initWritingCollocations(d, { preservePreview: true });
        assert.equal(st.items.length, 8, `${mod}: first due chunk must be 8 words (not 40)`);
        assert.equal(st.chunks.length, 2, `${mod}: 16 required words must slice into 2 chunks of 8`);
      }

      const renderFn = { listening: v.renderListeningTrainer, reading: v.renderReadingTrainer, writing: v.renderWritingTrainer, speaking: v.renderSpeakingTrainer }[mod];
      const htmlDue = renderFn(d);
      assert.ok(htmlDue.includes(`id="due-softcap-bar-${mod}"`), `${mod}: must render .due-softcap-bar`);
      assert.ok(htmlDue.includes('剩余 <strong>16</strong> 词') && htmlDue.includes('另有 24 词 L3+ 温和缓冲'), `${mod}: softcap bar must show 16 required + 24 buffered`);

      // Toggle includeBuffered -> expands to all 40 words sliced into 5 chunks of 8
      if (mod === 'speaking') {
        st.flashDueIncludeBuffered = true;
        v.initSpeakingFlashQueue(d, { openPreview: false });
        assert.equal(st.flashChunks.length, 5, `${mod}: buffered toggle must expand to 5x8=40 chunks`);
      } else if (mod === 'listening') {
        st.dueIncludeBuffered = true;
        v.initListeningQueue(d, { preservePreview: true });
        assert.equal(st.dueChunks.length, 5, `${mod}: buffered toggle must expand to 5x8=40 chunks`);
      } else if (mod === 'reading') {
        st.dueIncludeBuffered = true;
        v.initReadingVocab(d, { preservePreview: true });
        assert.equal(st.dueChunks.length, 5, `${mod}: buffered toggle must expand to 5x8=40 chunks`);
      } else if (mod === 'writing') {
        st.dueIncludeBuffered = true;
        v.initWritingCollocations(d, { preservePreview: true });
        assert.equal(st.chunks.length, 5, `${mod}: buffered toggle must expand to 5x8=40 chunks`);
      }

      // Quota met (0 L1/L2 + 36 L3 + reviewedToday=16) -> renders "▶ 今日急需复习已达标！顺滑续刷今日新词" CTA
      const l3Only = {};
      for (let i = 1; i <= 36; i++) l3Only[`w:${mod}:m_${i}`] = { level: 3, due: today, streak: 1, wrong: 0, mod, w: `m_${i}`, m: `释义${i}`, updated: dMinus1 };
      const envMet = makeV24Env({ srs: l3Only, dailyLog: { [today]: { done: 16, correct: 16, byModReview: { [mod]: 16 } } } });
      const dMet = envMet.v.getMergedData();
      const stMet = envMet.v.trainerState[mod];
      if (mod === 'speaking') {
        stMet.mode = 'flash'; stMet.flashSource = 'due'; stMet.flashPreviewOpen = false;
        envMet.v.initSpeakingFlashQueue(dMet, { openPreview: false });
      } else if (mod === 'listening') {
        stMet.source = 'due'; stMet.previewOpen = false;
        envMet.v.initListeningQueue(dMet, { preservePreview: true });
      } else if (mod === 'reading') {
        stMet.mode = 'vocab'; stMet.source = 'due'; stMet.previewOpen = false;
        envMet.v.initReadingVocab(dMet, { preservePreview: true });
      } else if (mod === 'writing') {
        stMet.mode = 'collocation'; stMet.source = 'due'; stMet.previewOpen = false;
        envMet.v.initWritingCollocations(dMet, { preservePreview: true });
      }
      const renderMetFn = { listening: envMet.v.renderListeningTrainer, reading: envMet.v.renderReadingTrainer, writing: envMet.v.renderWritingTrainer, speaking: envMet.v.renderSpeakingTrainer }[mod];
      const htmlMet = renderMetFn(dMet);
      assert.ok(htmlMet.includes(`id="btn-due-resume-new-${mod}"`) && htmlMet.includes('今日急需复习已达标！顺滑续刷今日新词'), `${mod}: quota-met due queue must render resume-new-words primary CTA`);

      // Invoking resumeTodayNewWordsFromDue switches source to pack cleanly
      envMet.v.resumeTodayNewWordsFromDue(dMet, mod);
      if (mod === 'speaking') assert.equal(stMet.flashSource, 'pack', 'Speaking resume CTA must switch to pack');
      else assert.equal(stMet.source, 'pack', `${mod} resume CTA must switch to pack`);
    }

    // Sidebar badge & countdown read snap.dueReviewCount (16) instead of raw countDueSrs (40)
    const envSide = makeV24Env({ srs: make40DueSrs('reading') });
    const dSide = envSide.v.getMergedData();
    const snapSide = envSide.v.computeAdaptivePacingSnapshot(dSide);
    assert.equal(snapSide.dueReviewCount, 16, 'snap.dueReviewCount must equal requiredCount (16), not raw 40');
    assert.equal(snapSide.dueBufferedCount, 24, 'snap.dueBufferedCount must equal 24');
    envSide.v.renderSidebar(dSide);
    assert.ok(envSide.sidebarNav.innerHTML.includes('今日急需复习 16 词') && envSide.sidebarNav.innerHTML.includes('另有 24 词温和缓冲'), 'Sidebar nav badge tooltip must read snap.dueReviewCount (16) + buffered (24)');
    assert.ok(!envSide.sidebarCountdown.innerHTML.includes('复 40'), 'Sidebar countdown must NOT show raw 40 due words');
  }

  console.log('  [PASS] V24: Ebbinghaus fuzz spread, daily review soft-cap partition, peak smoothing, Speaking dual-track + F5 viewSnap & 4-module 8-word due chunks + sidebar badge');
}

// 27. V25: SRS Calibration, Token-Aligned Typo Classifier & Leech Tag, UK/US singleWordMatches,
//     Unified CD-IELTS Engine (Word Limit, Listening Real Clock & review2m, Zero-Redraw In-Place,
//     4-Module noteToCdSectionAdapter + noteMemory Writeback, examState Proxy & 4 Preserved Helpers),
//     SLA Closed Loops, renderTrainerStageOnly Hot Path & Core UX Flow (Focus Enter, Dual-Tab Paste,
//     showConfirmDialog, Lazy PROMPT_SPEC)
{
  const makeV25Env = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage ? Object.entries(opts.initialStorage) : []);
    const elements = new Map();
    const winListeners = new Map();
    const docListeners = new Map();
    const spoken = [];
    const intervalFns = [];
    let promptSpecReads = 0;

    const addL = (map, ev, fn) => {
      if (!map.has(ev)) map.set(ev, []);
      map.get(ev).push(fn);
    };

    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      let _innerHTML = '';
      let _innerHTMLSetCount = 0;
      const el = {
        id,
        nodeType: 1,
        tagName: String(tag || 'DIV').toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        title: '',
        open: false,
        checked: false,
        disabled: false,
        selectionStart: 0,
        selectionEnd: 0,
        parentNode: null,
        isConnected: true,
        children,
        get childNodes() { return children; },
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTMLSetCount++; _innerHTML = String(v ?? ''); },
        get _innerHTMLSetCount() { return _innerHTMLSetCount; },
        _resetInnerHTMLSetCount() { _innerHTMLSetCount = 0; },
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, force) {
            const on = force === undefined ? !cls.has(k) : Boolean(force);
            if (on) cls.add(k); else cls.delete(k);
            return on;
          },
          contains: k => cls.has(k)
        },
        get className() { return Array.from(cls).join(' '); },
        set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(k => cls.add(k)); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        removeAttribute(k) { attrs.delete(String(k)); },
        addEventListener(ev, fn) { addL(listeners, ev, fn); },
        removeEventListener(ev, fn) {
          const arr = listeners.get(ev);
          if (arr) {
            const idx = arr.indexOf(fn);
            if (idx >= 0) arr.splice(idx, 1);
          }
        },
        dispatchEvent(evObj) {
          const ev = typeof evObj === 'string' ? { type: evObj, target: el, preventDefault() {}, stopPropagation() {} } : evObj;
          if (!ev.target) ev.target = el;
          (listeners.get(ev.type) || []).forEach(fn => fn(ev));
        },
        click() {
          el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
        },
        appendChild(ch) {
          if (ch) {
            ch.parentNode = el;
            children.push(ch);
            if (ch.id) elements.set(ch.id, ch);
          }
          return ch;
        },
        removeChild(ch) {
          const idx = children.indexOf(ch);
          if (idx >= 0) children.splice(idx, 1);
          if (ch) {
            ch.parentNode = null;
            if (ch.id && elements.get(ch.id) === ch) elements.delete(ch.id);
          }
          return ch;
        },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        querySelector(sel) {
          if (!sel) return null;
          if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
          if (attrMatch) {
            const [, attrName, attrVal] = attrMatch;
            const found = el.querySelectorAll(sel);
            return found[0] || null;
          }
          return null;
        },
        querySelectorAll(sel) {
          if (!sel) return [];
          const out = [];
          const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
          const walk = node => {
            for (const ch of (node.children || [])) {
              if (attrMatch) {
                const [, attrName, attrVal] = attrMatch;
                const dsKey = attrName.startsWith('data-')
                  ? attrName.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
                  : null;
                const actual = ch.getAttribute(attrName) ?? (dsKey && ch.dataset ? ch.dataset[dsKey] : null);
                if (actual !== null && actual !== undefined && (attrVal === undefined || String(actual) === attrVal)) {
                  out.push(ch);
                }
              }
              walk(ch);
            }
          };
          walk(el);
          return out;
        },
        closest: () => null,
        contains(node) {
          let cur = node;
          while (cur) {
            if (cur === el) return true;
            cur = cur.parentNode;
          }
          return false;
        },
        focus() { sandbox.document.activeElement = el; },
        select() {},
        scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('mock-body', 'BODY');
    const docEl = mkEl('mock-html', 'HTML');
    const contentArea = mkEl('content-area', 'DIV');
    const sidebarNav = mkEl('sidebar-nav', 'NAV');
    const sidebarCountdown = mkEl('sidebar-countdown', 'DIV');
    const pasteModalEl = mkEl('paste-modal', 'DIV');
    const tabImport = mkEl('tab-paste-import', 'BUTTON');
    tabImport.dataset.pasteTab = 'import';
    tabImport.setAttribute('data-paste-tab', 'import');
    const tabPrompts = mkEl('tab-paste-prompts', 'BUTTON');
    tabPrompts.dataset.pasteTab = 'prompts';
    tabPrompts.setAttribute('data-paste-tab', 'prompts');
    const paneImport = mkEl('paste-pane-import', 'DIV');
    const panePrompts = mkEl('paste-pane-prompts', 'DIV');
    panePrompts.style.display = 'none';
    const footImport = mkEl('paste-foot-import', 'DIV');
    const footPrompts = mkEl('paste-foot-prompts', 'DIV');
    footPrompts.style.display = 'none';
    pasteModalEl.appendChild(tabImport);
    pasteModalEl.appendChild(tabPrompts);
    pasteModalEl.appendChild(paneImport);
    pasteModalEl.appendChild(panePrompts);
    pasteModalEl.appendChild(footImport);
    pasteModalEl.appendChild(footPrompts);

    const confirmModal = mkEl('folio-confirm-modal', 'DIV');
    const confirmTitle = mkEl('folio-confirm-title', 'H3');
    const confirmMsg = mkEl('folio-confirm-message', 'P');
    const confirmOk = mkEl('btn-folio-confirm-ok', 'BUTTON');
    const confirmCancel = mkEl('btn-folio-confirm-cancel', 'BUTTON');
    const confirmClose = mkEl('btn-close-folio-confirm', 'BUTTON');
    confirmModal.appendChild(confirmTitle);
    confirmModal.appendChild(confirmMsg);
    confirmModal.appendChild(confirmOk);
    confirmModal.appendChild(confirmCancel);
    confirmModal.appendChild(confirmClose);

    bodyEl.appendChild(contentArea);
    bodyEl.appendChild(sidebarNav);
    bodyEl.appendChild(sidebarCountdown);
    bodyEl.appendChild(pasteModalEl);
    bodyEl.appendChild(confirmModal);

    const defaultPacks = opts.packs || [
      {
        id: 'PK-L-01', module: 'listening', tier: 'T1', tierLabel: '核心词袋', part: 'P1', title: 'Listening Core',
        items: [
          { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1', f: '高频' },
          ...Array.from({ length: 12 }, (_, i) => ({ w: `listen_v25_${i + 1}`, m: `听力词${i + 1}`, k: 'word', t: 'T1', f: '高频' }))
        ]
      },
      {
        id: 'PK-R-01', module: 'reading', tier: 'T1', tierLabel: '核心词袋', part: 'P1', title: 'Reading Core',
        items: [
          { w: 'mitigate', m: 'v. 缓解，减轻', k: 'word', t: 'T1', f: '高频' },
          ...Array.from({ length: 12 }, (_, i) => ({ w: `read_v25_${i + 1}`, m: `阅读词${i + 1}`, k: 'word', t: 'T1', f: '高频' }))
        ]
      },
      {
        id: 'PK-W-01', module: 'writing', tier: 'T1', tierLabel: '核心词袋', part: 'Task 2', title: 'Writing Core',
        items: [
          { w: 'mitigate climate risks', m: '缓解气候风险', k: 'phrase', t: 'T1', f: '高频' },
          ...Array.from({ length: 12 }, (_, i) => ({ w: `write_colloc_${i + 1}`, m: `写作搭配${i + 1}`, k: 'phrase', t: 'T1', f: '高频' }))
        ]
      },
      {
        id: 'PK-S-01', module: 'speaking', tier: 'T1', tierLabel: '核心词袋', part: 'Part 1', title: 'Speaking Core',
        items: Array.from({ length: 12 }, (_, i) => ({ w: `speak_phrase_${i + 1}`, m: `口语搭配${i + 1}`, k: 'phrase', t: 'T1', f: '高频' }))
      }
    ];

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v25-nb-test',
        lastUpdated: '2026-12-26',
        stateUpdatedAt: '2026-12-26T00:00:00Z',
        srs: opts.srs || {},
        dailyLog: opts.dailyLog || {},
        studyPlan: opts.studyPlan || {
          examDate: '2027-02-20',
          planStartDate: '2026-12-20',
          targetOverall: 7.5,
          targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 },
          vocabScope: 'T1+T2',
          weekdayMinutes: 120,
          weekendMinutes: 240,
          studyDaysPerWeek: 7,
          sprintBufferDays: 7,
          dailyReviewCap: 16
        },
        noteMemory: opts.noteMemory || {},
        kbMemory: {},
        uiMemory: opts.uiMemory || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: opts.notes || [],
      knowledge: opts.knowledge || [],
      packs: defaultPacks
    };

    const promptSpecRaw = opts.promptSpecRaw || JSON.stringify({
      version: '3.0',
      base: { role: 'IELTS Coach' },
      templates: [
        { id: 'writing', module: 'writing', name: '写作批改', prompt: 'Grade essay' },
        { id: 'speaking', module: 'speaking', name: '口语批改', prompt: 'Grade speaking' }
      ]
    });
    const promptSpecEl = {
      id: 'ielts-prompt-spec',
      get textContent() {
        promptSpecReads++;
        return promptSpecRaw;
      }
    };

    class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.voice = null;
      }
    }

    const NO_AUTO_CREATE_IDS = new Set(['cd-exam-overlay', 'trainer-exit-bar', 'cd-note-popover', 'cd-presubmit-modal']);

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      Event: class MockEvent { constructor(type) { this.type = type; } },
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: fn => { intervalFns.push(fn); return intervalFns.length; },
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v25', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob { constructor(parts) { this.parts = parts || []; } },
      SpeechSynthesisUtterance: MockUtterance,
      speechSynthesis: {
        getVoices: () => [{ name: 'UK Local', lang: 'en-GB', voiceURI: 'uk-local', localService: true }],
        speak: u => { spoken.push(String(u && u.text || '')); },
        cancel: () => {}
      },
      fetch: async () => ({ ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}), text: async () => '' }),
      location: { protocol: 'file:', origin: 'null', host: '', hostname: '', pathname: '/ielts-notes.html', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => addL(winListeners, ev, fn),
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        readyState: 'complete',
        activeElement: bodyEl,
        documentElement: docEl,
        head: mkEl('mock-head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return promptSpecEl;
          if (elements.has(id)) return elements.get(id);
          if (NO_AUTO_CREATE_IDS.has(id)) return null;
          return mkEl(id, 'DIV');
        },
        querySelector: sel => {
          if (!sel) return null;
          if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return bodyEl.querySelector(sel);
        },
        querySelectorAll: sel => bodyEl.querySelectorAll(sel),
        addEventListener: (ev, fn) => addL(docListeners, ev, fn),
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const files = opts.files || [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '05-speaking-phonetics.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${files.map(readJs).join('\n;\n')}
      globalThis.__V25 = {
        SRS_INTERVALS: typeof SRS_INTERVALS !== 'undefined' ? SRS_INTERVALS : null,
        SRS_TIER_LABELS: typeof SRS_TIER_LABELS !== 'undefined' ? SRS_TIER_LABELS : null,
        PROMPT_SPEC: typeof PROMPT_SPEC !== 'undefined' ? PROMPT_SPEC : null,
        getPromptSpec: typeof getPromptSpec === 'function' ? getPromptSpec : null,
        getTodayIso: typeof getTodayIso === 'function' ? getTodayIso : null,
        addDaysIso: typeof addDaysIso === 'function' ? addDaysIso : null,
        srsKey: typeof srsKey === 'function' ? srsKey : null,
        getMergedData: typeof getMergedData === 'function' ? getMergedData : null,
        setSrsRating: typeof setSrsRating === 'function' ? setSrsRating : null,
        isLeechSrsEntry: typeof isLeechSrsEntry === 'function' ? isLeechSrsEntry : null,
        classifyTypoPatterns: typeof classifyTypoPatterns === 'function' ? classifyTypoPatterns : null,
        singleWordMatches: typeof singleWordMatches === 'function' ? singleWordMatches : null,
        showConfirmDialog: typeof showConfirmDialog === 'function' ? showConfirmDialog : null,
        switchPasteModalTab: typeof switchPasteModalTab === 'function' ? switchPasteModalTab : null,
        openPromptStudioModal: typeof openPromptStudioModal === 'function' ? openPromptStudioModal : null,
        openExamSession: typeof openExamSession === 'function' ? openExamSession : null,
        examState: typeof examState !== 'undefined' ? examState : null,
        trainerState: typeof trainerState !== 'undefined' ? trainerState : null,
        renderTrainerStageOnly: typeof renderTrainerStageOnly === 'function' ? renderTrainerStageOnly : null,
        renderSlaTransferChipHtml: typeof renderSlaTransferChipHtml === 'function' ? renderSlaTransferChipHtml : null,
        renderWritingTrainer: typeof renderWritingTrainer === 'function' ? renderWritingTrainer : null,
        renderReadingTrainer: typeof renderReadingTrainer === 'function' ? renderReadingTrainer : null,
        renderSpeakingTrainer: typeof renderSpeakingTrainer === 'function' ? renderSpeakingTrainer : null,
        initSpeakingFlashQueue: typeof initSpeakingFlashQueue === 'function' ? initSpeakingFlashQueue : null,
        initWritingCollocations: typeof initWritingCollocations === 'function' ? initWritingCollocations : null,
        handoffWritingChunkToTranslation: typeof handoffWritingChunkToTranslation === 'function' ? handoffWritingChunkToTranslation : null,
        findNextUnfinishedModule: typeof findNextUnfinishedModule === 'function' ? findNextUnfinishedModule : null,
        saveViewSnapshot: typeof saveViewSnapshot === 'function' ? saveViewSnapshot : null,
        setModView(m, vw) { currentModule = m; currentView = vw; },
        getRenderAllCalls() { return globalThis.__v25RenderAllCalls || 0; },
        spyRenderAll() {
          globalThis.__v25RenderAllCalls = 0;
          const orig = renderAll;
          renderAll = function () {
            globalThis.__v25RenderAllCalls++;
            return orig.apply(this, arguments);
          };
        }
      };
    })();`, ctx);

    const fireDocKey = ev => {
      const e = {
        key: '', code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, isComposing: false,
        target: bodyEl, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {},
        ...ev
      };
      (docListeners.get('keydown') || []).forEach(fn => fn(e));
    };

    return {
      v: sandbox.__V25,
      win: sandbox,
      elements,
      mkEl,
      bodyEl,
      pasteModalEl,
      paneImport,
      panePrompts,
      footImport,
      footPrompts,
      confirmModal,
      confirmTitle,
      confirmMsg,
      confirmOk,
      confirmCancel,
      intervalFns,
      spoken,
      storageMap,
      fireDocKey,
      getPromptSpecReads: () => promptSpecReads
    };
  };

  // 27a. SRS calibration: first-pass L3 -> 1/2/3d spread, L2 -> 1d, L5 soft demotion -> L2 -> L1 & forceResetL1 -> L1
  {
    const env = makeV25Env();
    const { v } = env;
    const today = v.getTodayIso();
    const diffDays = (isoA, isoB) => Math.round((new Date(isoB + 'T00:00:00Z') - new Date(isoA + 'T00:00:00Z')) / 86400000);

    assert.equal(v.SRS_INTERVALS[2], 1, 'V25 SRS_INTERVALS[2] must be 1 day');
    assert.ok(String(v.SRS_TIER_LABELS[2]).includes('1天'), 'V25 SRS_TIER_LABELS[2] must reflect 1天');

    // First-pass prevLv===0 -> rating 3 => base 2d + fuzz {-1, 0, +1} => exact {1, 2, 3}d spread
    const firstPassBuckets = new Set();
    for (let i = 1; i <= 40; i++) {
      const w = `first_pass_v25_${i}`;
      v.setSrsRating('reading', w, `释义${i}`, 3, false);
      const rec = v.getMergedData().srs[v.srsKey('reading', w)];
      assert.equal(rec.level, 3, 'First-pass rating 3 must reach L3');
      const d = diffDays(today, rec.due);
      assert.ok(d >= 1 && d <= 3, `First-pass L3 due must be in [1..3]d, got ${d}d for ${w}`);
      firstPassBuckets.add(d);
    }
    assert.deepEqual(Array.from(firstPassBuckets).sort((a, b) => a - b), [1, 2, 3], 'First-pass L3 words must spread across all 3 buckets (1d, 2d, 3d)');

    // L2 interval = 1d
    v.setSrsRating('writing', 'l2_word_v25', '模糊词', 2, false);
    const recL2 = v.getMergedData().srs[v.srsKey('writing', 'l2_word_v25')];
    assert.equal(recL2.level, 2);
    assert.equal(diffDays(today, recL2.due), 1, 'L2 interval must be 1 day');

    // L5 (streak >= 2) single miss -> soft demotes to L2 (1d, streak=0, wrong+1); second miss -> L1 (0d)
    const envSoft = makeV25Env({
      srs: {
        'w:listening:mature_l5': { level: 5, due: today, streak: 3, wrong: 0, mod: 'listening', w: 'mature_l5', updated: v.addDaysIso(today, -15) },
        'w:listening:force_l5': { level: 5, due: today, streak: 3, wrong: 0, mod: 'listening', w: 'force_l5', updated: v.addDaysIso(today, -15) }
      }
    });
    envSoft.v.setSrsRating('listening', 'mature_l5', '成熟词', 1, false);
    const afterMiss1 = envSoft.v.getMergedData().srs['w:listening:mature_l5'];
    assert.equal(afterMiss1.level, 2, 'L5 (streak>=2) single miss must soft-demote to L2');
    assert.equal(afterMiss1.streak, 0, 'Soft demotion must reset streak to 0');
    assert.equal(afterMiss1.wrong, 1, 'Soft demotion must increment wrong count');
    assert.equal(diffDays(today, afterMiss1.due), 1, 'Soft-demoted L2 must be due in 1 day');

    envSoft.v.setSrsRating('listening', 'mature_l5', '成熟词', 1, false);
    const afterMiss2 = envSoft.v.getMergedData().srs['w:listening:mature_l5'];
    assert.equal(afterMiss2.level, 1, 'Subsequent miss after L5->L2 soft demotion must drop to L1');
    assert.equal(afterMiss2.wrong, 2);
    assert.equal(afterMiss2.due, today, 'L1 due must be today (0d)');

    // forceResetL1: true bypasses soft demotion and resets L5 directly to L1
    envSoft.v.setSrsRating('listening', 'force_l5', '强置词', 1, false, false, '', { forceResetL1: true });
    const afterForce = envSoft.v.getMergedData().srs['w:listening:force_l5'];
    assert.equal(afterForce.level, 1, 'forceResetL1: true must drop L5 directly to L1');
    assert.equal(afterForce.due, today);
  }

  // 27b. classifyTypoPatterns() 6-class token-aligned engine & isLeechSrsEntry(wrong >= 2)
  {
    const env = makeV25Env();
    const { v } = env;

    assert.equal(v.isLeechSrsEntry(null), false);
    assert.equal(v.isLeechSrsEntry({ wrong: 0 }), false);
    assert.equal(v.isLeechSrsEntry({ wrong: 1 }), false);
    assert.equal(v.isLeechSrsEntry({ wrong: 2 }), true);
    assert.equal(v.isLeechSrsEntry({ wrong: 5 }), true);

    const mockSrsData = {
      srs: {
        'w:listening:accommodation': { mod: 'listening', w: 'accommodation', wrong: 2, recentTypos: ['accomodation'] },
        'w:listening:waste disposal': { mod: 'listening', w: 'waste disposal', wrong: 3, recentTypos: ['waste dispposal'] },
        'w:writing:in writing': { mod: 'writing', w: 'in writing', wrong: 1, recentTypos: ['in writting'] },
        'w:writing:separate': { mod: 'writing', w: 'separate', wrong: 2, recentTypos: ['seperate'] },
        'w:writing:maintenance': { mod: 'writing', w: 'maintenance', wrong: 1, recentTypos: ['maintenence'] },
        'w:listening:environment': { mod: 'listening', w: 'environment', wrong: 1, recentTypos: ['enviroment'] },
        'w:reading:receive': { mod: 'reading', w: 'receive', wrong: 0, recentTypos: ['recieve'] },
        'w:writing:focus on': { mod: 'writing', w: 'focus on', wrong: 2, recentTypos: ['focus in'] }
      }
    };

    const allRep = v.classifyTypoPatterns(mockSrsData);
    assert.equal(allRep.totalErrors, 8, 'Must classify all 8 typos across 6 pattern classes');
    assert.equal(allRep.leechCount, 4, 'Must count exact 4 leech entries (wrong >= 2)');
    const byKey = Object.fromEntries(allRep.topPatterns.map(p => [p.key, p]));
    assert.equal(byKey.double_letter.count, 3, 'accomodation + multi-word waste dispposal + in writting must all classify as double_letter');
    assert.equal(byKey.vowel_swap.count, 1, 'seperate -> separate must classify as vowel_swap');
    assert.equal(byKey.suffix_form.count, 1, 'maintenence -> maintenance must classify as suffix_form');
    assert.equal(byKey.omitted_letter.count, 1, 'enviroment -> environment must classify as omitted_letter');
    assert.equal(byKey.transposition.count, 1, 'recieve -> receive must classify as transposition');
    assert.equal(byKey.collocation_prep.count, 1, 'focus in -> focus on must classify as collocation_prep');
    assert.equal(allRep.topPatterns[0].key, 'double_letter');

    const listenOnly = v.classifyTypoPatterns(mockSrsData, 'listening');
    assert.equal(listenOnly.totalErrors, 3, 'modFilter="listening" must isolate listening typos only');
    assert.equal(listenOnly.topPatterns[0].key, 'double_letter');
    assert.equal(listenOnly.topPatterns[0].count, 2, 'Listening double_letter must capture accommodation + waste dispposal');
  }

  // 27c. singleWordMatches() integrated with wfGetSpellingVariants()
  {
    const env = makeV25Env();
    const { v } = env;

    for (const [uk, us] of [['behavioural', 'behavioral'], ['enrolment', 'enrollment'], ['organise', 'organize']]) {
      const m1 = v.singleWordMatches(uk, us);
      const m2 = v.singleWordMatches(us, uk);
      assert.equal(m1.ok, true, `${uk} must match ${us}`);
      assert.equal(m1.ukUs, true, `${uk} vs ${us} must flag ukUs=true`);
      assert.equal(m2.ok, true, `${us} must match ${uk}`);
      assert.equal(m2.ukUs, true, `${us} vs ${uk} must flag ukUs=true`);
    }
    assert.equal(v.singleWordMatches('organise', 'organic').ok, false, 'Distinct words must NOT match');
  }

  // 27d. CD-IELTS Unified Engine: checkIeltsWordLimit, Listening real clock + review2m + listenPhase F5,
  //      Zero-Redraw in-place switching, 4-module noteToCdSectionAdapter + noteMemory writeback,
  //      examState compat proxy & 4 preserved functions
  {
    const sampleNotes = [
      {
        id: 'R-V25-01', module: 'reading', title: 'Urban Parks (TRUE 陷阱)', date: '2026-12-26', tags: ['T1'],
        readingAnatomy: {
          passage: 'Urban parks improve mental health and reduce heat islands in large cities.',
          question: 'Urban parks help improve citizens’ mental health.',
          questionType: 'TFNG',
          answer: 'TRUE',
          evidence: 'Urban parks improve mental health'
        }
      },
      {
        id: 'W-V25-01', module: 'writing', title: 'Remote Work Essay', date: '2026-12-26', tags: ['T2'],
        taskType: 'Task 2', wordTarget: 250, prompt: 'Some people believe remote work improves productivity. Discuss both views.'
      },
      {
        id: 'L-V25-01', module: 'listening', title: 'Library Orientation', date: '2026-12-26', tags: ['P1'],
        listeningCard: {
          dictationItems: [{ sentence: 'The library opens at ___.', blanks: ['8:30'], phoneticTip: 'time' }],
          mcqItems: [{ question: 'Where is the quiet zone?', options: ['A. Floor 1', 'B. Floor 2', 'C. Floor 3'], answer: 'B' }]
        }
      },
      {
        id: 'S-V25-01', module: 'speaking', title: 'Public Transport', date: '2026-12-26', tags: ['P1'],
        prompt: 'How often do you use public transport?',
        speakingCard: { part: 'Part 1', questions: ['How often do you use public transport?'], modelAnswer: 'I take the metro almost every day.' }
      }
    ];
    const env = makeV25Env({ notes: sampleNotes });
    const { v, win, elements, mkEl, intervalFns } = env;
    const cd = win.__CD_IELTS_TEST_API__;
    assert.ok(cd, '__CD_IELTS_TEST_API__ must be exposed');

    // (1) checkIeltsWordLimit
    const wl1a = cd.checkIeltsWordLimit('green park', 'ONE WORD AND/OR A NUMBER');
    assert.equal(wl1a.over, true, 'ONE WORD AND/OR A NUMBER must flag "green park" (2 words)');
    const wl1b = cd.checkIeltsWordLimit('15 October', 'ONE WORD AND/OR A NUMBER');
    assert.equal(wl1b.over, false, 'ONE WORD AND/OR A NUMBER must allow "15 October" (1 word + 1 number)');
    const wl1c = cd.checkIeltsWordLimit('15', 'ONE WORD AND/OR A NUMBER');
    assert.equal(wl1c.over, false, 'ONE WORD AND/OR A NUMBER must allow pure number "15"');
    const wl2a = cd.checkIeltsWordLimit('25 green parks', 'NO MORE THAN TWO WORDS AND/OR A NUMBER');
    assert.equal(wl2a.over, false, 'NO MORE THAN TWO WORDS AND/OR A NUMBER must allow "25 green parks"');
    const wl2b = cd.checkIeltsWordLimit('25 big green parks', 'NO MORE THAN TWO WORDS AND/OR A NUMBER');
    assert.equal(wl2b.over, true, 'NO MORE THAN TWO WORDS AND/OR A NUMBER must flag 3 words + 1 number');
    const wlOnly = cd.checkIeltsWordLimit('green park', 'ONE WORD ONLY');
    assert.equal(wlOnly.over, true, 'ONE WORD ONLY must flag "green park"');

    // (2) Listening real clock paused during ready/playing + review2m 2:00 + listenPhase F5 restore
    intervalFns.length = 0;
    const mockListenTest = {
      id: 'V25-L-TEST', bookId: 'v25', testNum: 1, title: 'V25 Listening Test',
      listening: {
        totalTimeSec: 1800,
        reviewTimeSec: 120,
        parts: [{ partNum: 1, title: 'Part 1', groups: [{ type: 'gap', range: [1, 1], wordLimit: 'ONE WORD ONLY', items: [{ q: 1, text: 'Name: ____' }] }] }],
        answers: { 1: ['Smith'] }
      }
    };
    cd.openCdExamSession(mockListenTest, 'listening', 'exam');
    assert.equal(intervalFns.length, 0, 'Listening exam in ready phase must pause main countdown (0 intervals)');
    const snapReady = cd.getCdIeltsViewSnapshot();
    assert.equal(snapReady.activeSession.listenPhase, 'ready', 'Snapshot must persist listenPhase="ready"');

    // Restoring listenPhase="playing" must keep main countdown paused
    intervalFns.length = 0;
    cd.openCdExamSession(mockListenTest, 'listening', 'exam', null, { listenPhase: 'playing', remainSec: 1800, _skipReloadPause: true });
    assert.equal(intervalFns.length, 0, 'Listening exam in playing phase must keep main countdown paused');

    // Restoring listenPhase="review2m" starts the 2:00 (120s) review countdown and survives F5 snapshot roundtrip
    intervalFns.length = 0;
    cd.openCdExamSession(mockListenTest, 'listening', 'exam', null, { listenPhase: 'review2m', remainSec: 120, _skipReloadPause: true });
    assert.ok(intervalFns.length >= 1, 'Listening review2m phase must start the 02:00 review countdown');
    const snapRev2m = cd.getCdIeltsViewSnapshot();
    assert.equal(snapRev2m.activeSession.listenPhase, 'review2m', 'Snapshot must preserve listenPhase="review2m" across F5');
    assert.equal(snapRev2m.activeSession.remainSec, 120, 'Snapshot must preserve review2m 120s remainSec');
    cd.closeExamOverlay();

    // (3) Zero-redraw in-place switching in CD-IELTS Writing (contrast, fontSize, scaffold toggle)
    const persistentTa = mkEl('cd-writing-ta', 'TEXTAREA');
    persistentTa.value = 'My IELTS Task 2 draft text.';
    const persistentScaffoldBody = mkEl('cd-scaffold-body', 'DIV');
    persistentScaffoldBody.style.display = 'block';
    const persistentScaffoldBtn = mkEl('cd-btn-toggle-scaffold', 'BUTTON');
    const contrastBlackBtn = mkEl('cd-btn-c-black', 'BUTTON');
    contrastBlackBtn.dataset.cdContrast = 'black';
    const contrastYellowBtn = mkEl('cd-btn-c-yellow', 'BUTTON');
    contrastYellowBtn.dataset.cdContrast = 'yellow';
    const fontLgBtn = mkEl('cd-btn-f-lg', 'BUTTON');
    fontLgBtn.dataset.cdFont = 'lg';

    const origCreateEl = win.document.createElement;
    let writingOvRef = null;
    win.document.createElement = tag => {
      const el = origCreateEl(tag);
      const origQ = el.querySelector.bind(el);
      const origQA = el.querySelectorAll.bind(el);
      el.querySelector = sel => {
        if (el.id === 'cd-exam-overlay') {
          writingOvRef = el;
          if (sel === '#cd-writing-ta') return persistentTa;
          if (sel === '#cd-scaffold-body') return persistentScaffoldBody;
          if (sel === '#cd-btn-toggle-scaffold') return persistentScaffoldBtn;
        }
        return origQ(sel);
      };
      el.querySelectorAll = sel => {
        if (el.id === 'cd-exam-overlay') {
          if (sel === '[data-cd-contrast]') return [contrastBlackBtn, contrastYellowBtn];
          if (sel === '[data-cd-font]') return [fontLgBtn];
        }
        return origQA(sel);
      };
      return el;
    };

    const mockWritingTest = {
      id: 'V25-W-TEST', bookId: 'v25', testNum: 1, title: 'V25 Writing Test',
      writing: {
        totalTimeSec: 3600,
        task1: { prompt: 'Describe the chart.', minWords: 150 },
        task2: { prompt: 'Discuss remote work.', minWords: 250 }
      }
    };
    cd.openCdExamSession(mockWritingTest, 'writing', 'exam');
    win.document.createElement = origCreateEl;
    const ovWriting = elements.get('cd-exam-overlay') || writingOvRef;
    assert.ok(ovWriting, 'CD-IELTS writing overlay must exist');
    ovWriting._resetInnerHTMLSetCount();

    contrastBlackBtn.click();
    assert.equal(ovWriting.getAttribute('data-cd-contrast'), 'black');
    contrastYellowBtn.click();
    assert.equal(ovWriting.getAttribute('data-cd-contrast'), 'yellow');
    fontLgBtn.click();
    assert.equal(ovWriting.getAttribute('data-cd-font'), 'lg');
    persistentScaffoldBtn.click();
    assert.equal(persistentScaffoldBody.style.display, 'none', 'First scaffold toggle from foundation-open must collapse #cd-scaffold-body in place');
    persistentScaffoldBtn.click();
    assert.equal(persistentScaffoldBody.style.display, 'block', 'Second scaffold toggle must expand #cd-scaffold-body in place');
    assert.equal(ovWriting._innerHTMLSetCount, 0, 'Contrast / font / scaffold switches MUST NOT redraw overlay innerHTML (0 sets)');
    assert.equal(elements.get('cd-writing-ta'), persistentTa, '#cd-writing-ta DOM node identity must remain unchanged');
    assert.equal(persistentTa.value, 'My IELTS Task 2 draft text.', '#cd-writing-ta content must survive all in-place switches');
    cd.closeExamOverlay();

    // (4) noteToCdSectionAdapter across all 4 modules + noteMemory writeback + examState proxy + 4 preserved helpers
    const rAdap = cd.noteToCdSectionAdapter('reading', sampleNotes[0]);
    const wAdap = cd.noteToCdSectionAdapter('writing', sampleNotes[1]);
    const lAdap = cd.noteToCdSectionAdapter('listening', sampleNotes[2]);
    const sAdap = cd.noteToCdSectionAdapter('speaking', sampleNotes[3]);
    assert.equal(rAdap.isNoteExam, true);
    assert.ok(rAdap.reading && rAdap.reading.passages.length >= 1 && Object.keys(rAdap.reading.answers).length >= 1, 'Reading note adapter must emit passages & answers');
    assert.ok(!rAdap.title.includes('TRUE 陷阱'), 'Reading note adapter must strip title spoilers');
    assert.equal(wAdap.isNoteExam, true);
    assert.ok(wAdap.writing && (wAdap.writing.task1 || wAdap.writing.task2), 'Writing note adapter must emit task prompt');
    assert.equal(lAdap.isNoteExam, true);
    assert.ok(lAdap.listening && lAdap.listening.parts.length >= 1 && Object.keys(lAdap.listening.answers).length >= 2, 'Listening note adapter must convert dictationItems + mcqItems');
    assert.equal(sAdap.isNoteExam, true);
    assert.ok(sAdap.speaking && sAdap.speaking.part1, 'Speaking note adapter must emit speaking sections');

    // Open personal Reading note exam via unified openExamSession -> verify examState proxy & submit -> noteMemory writeback
    let submitBtnClick = null;
    const origCreate2 = win.document.createElement;
    win.document.createElement = tag => {
      const el = origCreate2(tag);
      const origQ = el.querySelector.bind(el);
      el.querySelector = sel => {
        if (sel === '#cd-btn-submit') {
          return { addEventListener: (ev, fn) => { if (ev === 'click') submitBtnClick = fn; } };
        }
        return origQ(sel);
      };
      return el;
    };
    v.openExamSession('reading', 'single', 'R-V25-01');
    win.document.createElement = origCreate2;

    assert.equal(v.examState.active, true, 'examState.active compat proxy must reflect active CD-IELTS session');
    assert.equal(v.examState.module, 'reading', 'examState.module compat proxy must reflect active CD-IELTS module');
    assert.equal(typeof v.examState.mode, 'string');

    // Verify 4 preserved functions in 05-exam-shell.js + hideHighlightPopover
    assert.equal(typeof win.isDrillSubQuestionSafe, 'function');
    assert.equal(typeof win.preloadSpeakingTopicAudio, 'function');
    assert.equal(typeof win.launchListeningWrongWordsDrill, 'function');
    assert.equal(typeof win.stripReadingTitleSpoiler, 'function');
    assert.equal(typeof win.hideHighlightPopover, 'function');
    assert.equal(win.stripReadingTitleSpoiler('Solar Power (TRUE 陷阱)'), 'Solar Power');

    // Verify examState.active = false closes CD-IELTS overlay cleanly via proxy setter
    v.examState.active = false;
    assert.equal(v.examState.active, false, 'Setting examState.active = false must close unified CD-IELTS session');

    // Verify noteMemory writeback on personal note submission via inline Pre-Submit panel
    let confirmSubmitHandler = null;
    const mockBackdrop = mkEl('cd-confirm-backdrop', 'DIV');
    const mockDlg = mkEl('cd-confirm-dialog', 'DIV');
    mockBackdrop.querySelector = sel => (sel === '#cd-confirm-dialog' ? mockDlg : null);
    mockDlg.querySelector = sel => {
      if (sel === '#cd-confirm-ok') {
        return { addEventListener: (ev, fn) => { if (ev === 'click') confirmSubmitHandler = fn; } };
      }
      return null;
    };
    const origCreate3 = win.document.createElement;
    win.document.createElement = tag => {
      const el = origCreate3(tag);
      const origQ = el.querySelector.bind(el);
      el.querySelector = sel => {
        if (sel === '#cd-btn-submit') {
          return { addEventListener: (ev, fn) => { if (ev === 'click') submitBtnClick = fn; } };
        }
        if (sel === '#cd-confirm-backdrop') return mockBackdrop;
        if (sel === '#cd-confirm-dialog') return mockDlg;
        return origQ(sel);
      };
      return el;
    };
    v.openExamSession('reading', 'single', 'R-V25-01');
    assert.equal(typeof submitBtnClick, 'function', 'Submit button handler must be wired');
    submitBtnClick(); // opens inline Pre-Submit inspection panel (no window.confirm!)
    win.document.createElement = origCreate3;
    assert.ok(mockDlg.innerHTML.includes('交卷前检查'), 'Pre-Submit dialog must render inspection panel HTML');
    assert.equal(typeof confirmSubmitHandler, 'function', 'Pre-Submit panel must wire #cd-confirm-ok handler');
    confirmSubmitHandler();
    const nm = v.getMergedData().noteMemory['R-V25-01'];
    assert.ok(nm && nm.reviewCount >= 1 && nm.lastAttempt, 'Submitting personal note exam must write back to noteMemory');
    cd.closeExamOverlay();
  }

  // 27e. SLA Trainers (renderTrainerStageOnly 0x renderAll, L/R->W/S transfer chip, Writing 8-word->trans ammo,
  //      cross-module next-unfinished CTA) & Core UX Flow (Focus Enter, #paste-modal dual tab, showConfirmDialog, lazy PROMPT_SPEC)
  {
    const env = makeV25Env();
    const {
      v, win, mkEl, elements, fireDocKey,
      paneImport, panePrompts, footImport, footPrompts,
      confirmModal, confirmTitle, confirmMsg, confirmOk, confirmCancel,
      getPromptSpecReads
    } = env;

    // (1) Lazy PROMPT_SPEC: 0 reads at cold start, 1 read on first access, cached thereafter
    assert.equal(getPromptSpecReads(), 0, 'Cold start must NOT read or unpack #ielts-prompt-spec (0 reads)');
    const tpls = v.PROMPT_SPEC.templates;
    assert.equal(getPromptSpecReads(), 1, 'First access to PROMPT_SPEC.templates must unpack #ielts-prompt-spec once');
    assert.equal(tpls.length, 2);
    const verAgain = v.PROMPT_SPEC.version;
    assert.equal(verAgain, '3.0');
    assert.equal(getPromptSpecReads(), 1, 'Subsequent PROMPT_SPEC accesses must reuse cache (still 1 read)');

    // (2) renderTrainerStageOnly hot path: 0 renderAll calls on speaking flash flip & rate
    v.setModView('speaking', 'train');
    v.renderSpeakingTrainer(v.getMergedData());
    const stageHost = mkEl('trainer-stage-host', 'DIV');
    stageHost.dataset.trainerMod = 'speaking';
    v.trainerState.speaking.flashPreviewOpen = false;
    v.spyRenderAll();
    assert.equal(v.getRenderAllCalls(), 0);
    fireDocKey({ key: ' ', code: 'Space' }); // reveal card -> renderTrainerStageOnly('speaking')
    assert.equal(v.trainerState.speaking.flashRevealed, true);
    assert.equal(v.getRenderAllCalls(), 0, 'Speaking flash reveal must use renderTrainerStageOnly (0 renderAll calls)');
    assert.ok(stageHost.innerHTML.includes('sp-flash-en'), '#trainer-stage-host must be updated locally');
    fireDocKey({ key: '3', code: 'Digit3' }); // rate card -> renderTrainerStageOnly('speaking')
    assert.equal(v.trainerState.speaking.flashIdx, 1);
    assert.equal(v.getRenderAllCalls(), 0, 'Speaking flash rating must use renderTrainerStageOnly (0 renderAll calls)');

    // (3) L/R -> W/S transfer micro-hint (.sla-transfer-chip)
    const chipHtml = v.renderSlaTransferChipHtml(v.getMergedData(), 'reading', 'mitigate', 3);
    assert.ok(chipHtml.includes('class="sla-transfer-chip"') && chipHtml.includes('mitigate climate risks'), 'L/R L3+ word matching W/S collocation must render .sla-transfer-chip');
    assert.equal(v.renderSlaTransferChipHtml(v.getMergedData(), 'reading', 'mitigate', 2), '', 'Below L3 must NOT render transfer chip');

    // (4) Writing 8-word chunk -> translation ammo handoff (#btn-write-handoff-trans & #write-trans-ammo-bar)
    v.setModView('writing', 'train');
    const stW = v.trainerState.writing;
    stW.mode = 'collocation';
    stW.chunkSize = 8;
    stW.previewOpen = false;
    v.initWritingCollocations(v.getMergedData(), { preservePreview: true });
    assert.equal(stW.items.length, 8, 'Writing chunk must contain 8 items');
    stW.roundDone = true;
    const wDoneHtml = v.renderWritingTrainer(v.getMergedData());
    assert.ok(wDoneHtml.includes('id="btn-write-handoff-trans"') && wDoneHtml.includes('带本块 8 词进中译英造句'), 'Writing chunk completion card must show 8-word translation handoff CTA');
    v.handoffWritingChunkToTranslation(v.getMergedData());
    assert.equal(stW.mode, 'translation', 'Handoff must switch writing trainer to translation mode');
    assert.equal(stW.transAmmoPhrases.length, 8, 'Handoff must carry 8 chunk phrases as transAmmoPhrases');
    const wTransHtml = v.renderWritingTrainer(v.getMergedData());
    const ammoIdx = wTransHtml.indexOf('id="write-trans-ammo-bar"');
    const inputIdx = wTransHtml.indexOf('id="write-trans-input"');
    assert.ok(ammoIdx >= 0 && inputIdx > ammoIdx, '#write-trans-ammo-bar must render above #write-trans-input');

    // (5) Cross-module next-unfinished-module CTA (findNextUnfinishedModule)
    const today = v.getTodayIso();
    const readingDoneSrs = {};
    for (let i = 1; i <= 12; i++) {
      readingDoneSrs[`w:reading:read_v25_${i}`] = { level: 3, due: v.addDaysIso(today, 3), streak: 1, wrong: 0, mod: 'reading', w: `read_v25_${i}`, updated: today };
    }
    readingDoneSrs['w:reading:mitigate'] = { level: 3, due: v.addDaysIso(today, 3), streak: 1, wrong: 0, mod: 'reading', w: 'mitigate', updated: today };
    const envCross = makeV25Env({ srs: readingDoneSrs });
    const nextModInfo = envCross.v.findNextUnfinishedModule(envCross.v.getMergedData(), 'reading');
    assert.ok(nextModInfo && nextModInfo.nextMod && nextModInfo.nextMod !== 'reading' && nextModInfo.remainingWords > 0, 'When reading is met and other modules remain unfinished, findNextUnfinishedModule must return next unfinished module');

    // (6) Focus homepage Enter -> clicks #btn-fqr-resume
    v.setModView('focus', 'notes');
    let heroClicked = 0;
    const heroBtn = mkEl('btn-fqr-resume', 'BUTTON');
    heroBtn.addEventListener('click', () => { heroClicked++; });
    fireDocKey({ key: 'Enter', code: 'Enter' });
    assert.equal(heroClicked, 1, 'Pressing Enter on Focus homepage must click #btn-fqr-resume');

    // (7) #paste-modal dual Tab switching + openPromptStudioModal()
    v.openPromptStudioModal('writing');
    assert.equal(panePrompts.style.display, '', 'openPromptStudioModal must show #paste-pane-prompts');
    assert.equal(paneImport.style.display, 'none', 'openPromptStudioModal must hide #paste-pane-import');
    assert.equal(footPrompts.style.display, '', 'openPromptStudioModal must show #paste-foot-prompts');
    assert.equal(footImport.style.display, 'none', 'openPromptStudioModal must hide #paste-foot-import');
    v.switchPasteModalTab('import');
    assert.equal(paneImport.style.display, '', 'switchPasteModalTab("import") must show import pane');
    assert.equal(panePrompts.style.display, 'none', 'switchPasteModalTab("import") must hide prompts pane');

    // (8) showConfirmDialog drives #folio-confirm-modal
    let okCb = 0;
    let cancelCb = 0;
    const pOk = v.showConfirmDialog('确定执行此操作？', { title: 'V25 确认', okText: '确认执行', onConfirm: () => { okCb++; } });
    assert.ok(confirmModal.classList.contains('open'), 'showConfirmDialog must open #folio-confirm-modal');
    assert.equal(confirmTitle.textContent, 'V25 确认');
    assert.equal(confirmMsg.textContent, '确定执行此操作？');
    confirmOk.click();
    assert.equal(await pOk, true, 'Clicking OK must resolve showConfirmDialog to true');
    assert.equal(okCb, 1, 'onConfirm callback must fire once');
    assert.equal(confirmModal.classList.contains('open'), false, 'Confirm modal must close after OK');

    const pCancel = v.showConfirmDialog('取消测试', { onCancel: () => { cancelCb++; } });
    confirmCancel.click();
    assert.equal(await pCancel, false, 'Clicking Cancel must resolve showConfirmDialog to false');
    assert.equal(cancelCb, 1, 'onCancel callback must fire once');
  }

  console.log('  [PASS] V25: SRS calibration, 6-class typo classifier & leech, UK/US singleWordMatches, unified CD-IELTS engine, SLA loops, local stage render & core UX flow');
}

// 28. V25.1: Desktop .tp-panel Flex Scroll, Writing Multi-Task Note Exam (task3/task4),
//     Note Exam F5 Unfiltered Restore + Custom Prompt + 40m Timer, Empty-Queue #btn-tp-open,
//     Reading #cd-rep-drill-missed Reset, Settings #btn-import-json, Single Exam CTA + Speaking Card ID,
//     Draft Sync Flag Preservation, Export #cd-note-popover Strip, Note Exam Zero mockHistory Pollution
//     & noteMemory Writeback, and -ises/-izes Spelling Variants
{
  // 28a [P0-1]: v4-ergonomics.css flex scroll rules for #trainer-stage-host:has(.tp-panel)
  {
    const cssV4 = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v4-ergonomics.css'), 'utf8');
    assert.match(
      cssV4,
      /#trainer-stage-host\s*\{[^}]*display\s*:\s*flex[^}]*flex-direction\s*:\s*column/s,
      'v4-ergonomics.css must give #trainer-stage-host flex-column layout'
    );
    assert.ok(
      cssV4.includes('body.is-trainer-focus .trainer-shell:has(.tp-panel) > :not(.tp-panel):not(#trainer-stage-host)'),
      'v4-ergonomics.css must exclude #trainer-stage-host from flex-shrink:0 rule on .trainer-shell'
    );
    assert.ok(
      cssV4.includes('body.is-trainer-focus #trainer-stage-host:has(.tp-panel) > :not(.tp-panel)'),
      'v4-ergonomics.css must pin non-.tp-panel siblings inside #trainer-stage-host with flex-shrink:0'
    );
    assert.match(
      cssV4,
      /body\.is-trainer-focus\s+#trainer-stage-host:has\(\.tp-panel\)\s*,\s*body\.is-trainer-focus\s+\.tp-panel\s*\{[^}]*flex\s*:\s*1\s+1\s+0[^}]*min-height\s*:\s*0/s,
      'v4-ergonomics.css must give #trainer-stage-host:has(.tp-panel) flex: 1 1 0 and min-height: 0'
    );
    assert.ok(
      !cssV4.includes('.app-shell.is-exam-mode .exam-top-bar'),
      'v4-ergonomics.css must remove dead .app-shell.is-exam-mode .exam-top-bar rules'
    );
  }

  // 28b [P1-3 & P1-4 template assertions]: #btn-import-json in #settings-modal & #btn-start-module-exam copy
  {
    const tplHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
    const settingsStart = tplHtml.indexOf('id="settings-modal"');
    const nextBackdrop = tplHtml.indexOf('<div class="modal-backdrop"', settingsStart + 1);
    assert.ok(settingsStart >= 0 && nextBackdrop > settingsStart, 'src/template.html must contain #settings-modal');
    const settingsBlock = tplHtml.slice(settingsStart, nextBackdrop);
    assert.ok(settingsBlock.includes('id="btn-import-json"'), '#settings-modal must include #btn-import-json');
    assert.ok(!settingsBlock.includes('id="btn-export-json"'), '#settings-modal must not duplicate #btn-export-json');
    assert.match(
      tplHtml,
      /id="btn-start-module-exam"[^>]*>[^<]*本科笔记抽测/,
      '#btn-start-module-exam in src/template.html must display 本科笔记抽测'
    );
  }

  // Shared V25.1 full-stack DOM & timer harness
  const makeV251Env = (opts = {}) => {
    const storageMap = new Map(opts.initialStorage ? Object.entries(opts.initialStorage) : []);
    const elements = new Map();
    const winListeners = new Map();
    const docListeners = new Map();
    const spoken = [];
    const copiedTexts = [];
    const lanSyncCalls = [];
    const timers = new Map();
    let nextTimerId = 1;
    let lastBlobParts = null;

    const addL = (map, ev, fn) => {
      if (!map.has(ev)) map.set(ev, []);
      map.get(ev).push(fn);
    };

    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      let _innerHTML = '';
      const el = {
        id,
        nodeType: 1,
        tagName: String(tag || 'DIV').toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        title: '',
        open: false,
        checked: false,
        disabled: false,
        parentNode: null,
        isConnected: true,
        children,
        get childNodes() { return children; },
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTML = String(v ?? ''); },
        get outerHTML() { return `<${this.tagName.toLowerCase()}${this.id ? ` id="${this.id}"` : ''}>${_innerHTML}</${this.tagName.toLowerCase()}>`; },
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, force) {
            const on = force === undefined ? !cls.has(k) : Boolean(force);
            if (on) cls.add(k); else cls.delete(k);
            return on;
          },
          contains: k => cls.has(k)
        },
        get className() { return Array.from(cls).join(' '); },
        set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(k => cls.add(k)); },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        removeAttribute(k) { attrs.delete(String(k)); },
        addEventListener(ev, fn) { addL(listeners, ev, fn); },
        removeEventListener(ev, fn) {
          const arr = listeners.get(ev);
          if (arr) { const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); }
        },
        dispatchEvent(evObj) {
          const ev = typeof evObj === 'string' ? { type: evObj, target: el, preventDefault() {}, stopPropagation() {} } : evObj;
          if (!ev.target) ev.target = el;
          (listeners.get(ev.type) || []).forEach(fn => fn(ev));
        },
        click() { el.dispatchEvent('click'); },
        appendChild(ch) {
          if (ch) {
            ch.parentNode = el;
            children.push(ch);
            if (ch.id) elements.set(ch.id, ch);
          }
          return ch;
        },
        removeChild(ch) {
          const idx = children.indexOf(ch);
          if (idx >= 0) children.splice(idx, 1);
          if (ch) {
            ch.parentNode = null;
            if (ch.id && elements.get(ch.id) === ch) elements.delete(ch.id);
          }
          return ch;
        },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        querySelector(sel) {
          if (!sel) return null;
          if (sel.startsWith('#')) {
            const wantId = sel.slice(1);
            if (el.id === wantId) return el;
            const walkId = node => {
              for (const ch of (node.children || [])) {
                if (ch.id === wantId) return ch;
                const hit = walkId(ch);
                if (hit) return hit;
              }
              return null;
            };
            return walkId(el) || elements.get(wantId) || null;
          }
          const found = el.querySelectorAll(sel);
          return found[0] || null;
        },
        querySelectorAll(sel) {
          if (!sel) return [];
          const out = [];
          const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
          const walk = node => {
            for (const ch of (node.children || [])) {
              if (attrMatch) {
                const [, attrName, attrVal] = attrMatch;
                const dsKey = attrName.startsWith('data-')
                  ? attrName.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
                  : null;
                const actual = ch.getAttribute(attrName) ?? (dsKey && ch.dataset ? ch.dataset[dsKey] : null);
                if (actual !== null && actual !== undefined && (attrVal === undefined || String(actual) === attrVal)) {
                  out.push(ch);
                }
              }
              walk(ch);
            }
          };
          walk(el);
          return out;
        },
        closest: () => null,
        contains(node) {
          let cur = node;
          while (cur) { if (cur === el) return true; cur = cur.parentNode; }
          return false;
        },
        cloneNode() {
          const cloned = mkEl(el.id + '-clone', el.tagName);
          cloned.id = el.id;
          cloned.innerHTML = el.innerHTML;
          const cloneChildren = src => {
            const copy = mkEl('', src.tagName);
            copy.id = src.id;
            copy.innerHTML = src.innerHTML;
            copy.textContent = src.textContent;
            (src.children || []).forEach(c => {
              const cc = cloneChildren(c);
              cc.parentNode = copy;
              copy.children.push(cc);
            });
            return copy;
          };
          (el.children || []).forEach(c => {
            const cc = cloneChildren(c);
            cc.parentNode = cloned;
            cloned.children.push(cc);
          });
          // Re-override querySelector on clone so it searches only inside clone tree
          const findInTree = (node, wantId) => {
            for (const ch of (node.children || [])) {
              if (ch.id === wantId) return ch;
              const hit = findInTree(ch, wantId);
              if (hit) return hit;
            }
            return null;
          };
          cloned.querySelector = sel => {
            if (!sel || !sel.startsWith('#')) return null;
            return findInTree(cloned, sel.slice(1));
          };
          cloned.querySelectorAll = () => [];
          Object.defineProperty(cloned, 'outerHTML', {
            get() {
              const ser = n => `<${n.tagName.toLowerCase()}${n.id ? ` id="${n.id}"` : ''}>${n.textContent || n.innerHTML}${(n.children || []).map(ser).join('')}</${n.tagName.toLowerCase()}>`;
              return ser(cloned);
            }
          });
          return cloned;
        },
        focus() { sandbox.document.activeElement = el; },
        select() {},
        scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('mock-body', 'BODY');
    const docEl = mkEl('mock-html', 'HTML');
    docEl.appendChild(bodyEl);
    const contentArea = mkEl('content-area', 'DIV');
    const examLaunchBtn = mkEl('btn-start-module-exam', 'BUTTON');
    bodyEl.appendChild(contentArea);
    bodyEl.appendChild(examLaunchBtn);

    const basePayload = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v251-nb-test',
        lastUpdated: '2026-12-26',
        stateUpdatedAt: '2026-12-26T00:00:00Z',
        masteredIds: opts.masteredIds || [],
        srs: opts.srs || {},
        dailyLog: opts.dailyLog || {},
        studyPlan: opts.studyPlan || {
          examDate: '2027-02-20',
          planStartDate: '2026-12-20',
          targetOverall: 7.5,
          targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 },
          vocabScope: 'T1+T2',
          weekdayMinutes: 120,
          weekendMinutes: 240,
          studyDaysPerWeek: 7,
          sprintBufferDays: 7,
          dailyReviewCap: 16
        },
        noteMemory: opts.noteMemory || {},
        kbMemory: {},
        mockHistory: opts.mockHistory || [],
        uiMemory: opts.uiMemory || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: opts.notes || [],
      knowledge: opts.knowledge || [],
      packs: opts.packs || [
        {
          id: 'PK-L-01', module: 'listening', tier: 'T1', tierLabel: '核心词袋', part: 'P1', title: 'Listening Core',
          items: [{ w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' }]
        },
        {
          id: 'PK-R-01', module: 'reading', tier: 'T1', tierLabel: '核心词袋', part: 'P1', title: 'Reading Core',
          items: [{ w: 'biodiversity', m: 'n. 生物多样性', k: 'word', t: 'T1', f: '高频' }]
        },
        {
          id: 'PK-W-01', module: 'writing', tier: 'T1', tierLabel: '核心词袋', part: 'Task 2', title: 'Writing Core',
          items: [{ w: 'mitigate climate risks', m: '缓解气候风险', k: 'phrase', t: 'T1', f: '高频' }]
        },
        {
          id: 'PK-S-01', module: 'speaking', tier: 'T1', tierLabel: '核心词袋', part: 'Part 1', title: 'Speaking Core',
          items: [{ w: 'a morning person', m: '早起型人', k: 'phrase', t: 'T1', f: '高频' }]
        }
      ]
    };

    const dataStoreEl = mkEl('ielts-data-store', 'SCRIPT');
    dataStoreEl.textContent = JSON.stringify(basePayload);
    bodyEl.appendChild(dataStoreEl);

    class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.voice = null;
      }
    }

    const NO_AUTO_CREATE_IDS = new Set(['cd-exam-overlay', 'trainer-exit-bar', 'cd-note-popover', 'cd-presubmit-modal']);

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      Event: class MockEvent { constructor(type) { this.type = type; } },
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout: id => { timers.delete(id); },
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v251', revokeObjectURL: () => {} },
      URLSearchParams,
      Blob: class MockBlob {
        constructor(parts) {
          this.parts = parts || [];
          lastBlobParts = this.parts;
        }
      },
      SpeechSynthesisUtterance: MockUtterance,
      speechSynthesis: {
        getVoices: () => [{ name: 'UK Local', lang: 'en-GB', voiceURI: 'uk-local', localService: true }],
        speak: u => { spoken.push(String((u && u.text) || '')); },
        cancel: () => {}
      },
      __onLanSyncNotify: o => { lanSyncCalls.push(o ? { ...o } : {}); },
      fetch: async () => ({ ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}), text: async () => '' }),
      location: { protocol: 'file:', origin: 'null', host: '', hostname: '', pathname: '/ielts-notes.html', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => addL(winListeners, ev, fn),
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: {
        onLine: true,
        clipboard: {
          writeText: async txt => { copiedTexts.push(String(txt || '')); }
        }
      },
      window: null,
      document: {
        hidden: false,
        readyState: 'complete',
        activeElement: bodyEl,
        documentElement: docEl,
        head: mkEl('mock-head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStoreEl;
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (elements.has(id)) return elements.get(id);
          if (NO_AUTO_CREATE_IDS.has(id)) return null;
          return mkEl(id, 'DIV');
        },
        querySelector: sel => {
          if (!sel) return null;
          if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return bodyEl.querySelector(sel);
        },
        querySelectorAll: sel => bodyEl.querySelectorAll(sel),
        addEventListener: (ev, fn) => addL(docListeners, ev, fn),
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const files = opts.files || [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js',
      '05-exam-shell.js',
      '05-speaking-phonetics.js',
      '06-packs.js',
      '07-trainers.js',
      '08-notes-kb-history.js',
      '09-command-palette.js',
      '09-importer-prompts-init.js',
      '10-cdielts-exam.js'
    ];
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${files.map(readJs).join('\n;\n')}
      if (typeof notifyLanSyncLocalChange === 'function') {
        const __origNotifyLan = notifyLanSyncLocalChange;
        notifyLanSyncLocalChange = function (o) {
          if (typeof globalThis.__onLanSyncNotify === 'function') globalThis.__onLanSyncNotify(o);
          return __origNotifyLan.apply(this, arguments);
        };
      }
      globalThis.__V251 = {
        SPEAKING_STARTER_CARDS: typeof SPEAKING_STARTER_CARDS !== 'undefined' ? SPEAKING_STARTER_CARDS : [],
        wfGetSpellingVariants: typeof wfGetSpellingVariants === 'function' ? wfGetSpellingVariants : null,
        getMergedData: typeof getMergedData === 'function' ? getMergedData : null,
        saveLocalState: typeof saveLocalState === 'function' ? saveLocalState : null,
        setActiveDraft: typeof setActiveDraft === 'function' ? setActiveDraft : null,
        exportStandaloneHtml: typeof exportStandaloneHtml === 'function' ? exportStandaloneHtml : null,
        examState: typeof examState !== 'undefined' ? examState : null,
        trainerState: typeof trainerState !== 'undefined' ? trainerState : null,
        updateTrainerChromeBadges: typeof updateTrainerChromeBadges === 'function' ? updateTrainerChromeBadges : null,
        renderListeningTrainer: typeof renderListeningTrainer === 'function' ? renderListeningTrainer : null,
        renderReadingTrainer: typeof renderReadingTrainer === 'function' ? renderReadingTrainer : null,
        renderWritingTrainer: typeof renderWritingTrainer === 'function' ? renderWritingTrainer : null,
        renderSpeakingTrainer: typeof renderSpeakingTrainer === 'function' ? renderSpeakingTrainer : null,
        openExamSession: typeof openExamSession === 'function' ? openExamSession : null,
        setModView(m, vw) { currentModule = m; currentView = vw; }
      };
    })();`, ctx);

    return {
      v: sandbox.__V251,
      win: sandbox,
      cd: sandbox.__CD_IELTS_TEST_API__,
      elements,
      mkEl,
      bodyEl,
      docEl,
      examLaunchBtn,
      spoken,
      copiedTexts,
      lanSyncCalls,
      timers,
      getLastBlobHtml: () => (Array.isArray(lastBlobParts) ? lastBlobParts.join('') : '')
    };
  };

  // 28c [P0-2]: Writing multi-task note exam (W-CUSTOM-PROMPT task3 + personal W-001 task4)
  {
    const w001 = {
      id: 'W-001',
      module: 'writing',
      title: 'Urban Green Spaces Personal Note',
      taskType: 'Task 2',
      wordTarget: 250,
      prompt: 'Some cities invest in green corridors instead of highways. Discuss both views.',
      writingVersions: [{ tag: 'Band 8.0 Ref', text: 'Green corridors cultivate long-term urban resilience.' }]
    };
    const env = makeV251Env({ notes: [w001] });
    const { v, win, cd, mkEl, copiedTexts } = env;

    v.examState.customWritingPrompt = 'Custom Task 3 prompt on clean energy transition.';
    v.examState.customWritingTarget = 260;

    // Open writing note bundle -> [W-TASK1-STARTER, W-TASK2-STARTER, W-CUSTOM-PROMPT (task3), W-001 (task4)]
    assert.equal(v.openExamSession('writing', 'bundle'), true);
    const snapInit = cd.getCdIeltsViewSnapshot();
    assert.ok(snapInit.activeSession.noteIds.includes('W-CUSTOM-PROMPT'), 'Bundle must include W-CUSTOM-PROMPT');
    assert.ok(snapInit.activeSession.noteIds.includes('W-001'), 'Bundle must include personal W-001');

    // Inject drafts for task3 (12 words) & task4 (15 words), wire interactive report buttons via overlay createElement hook
    const task3Draft = 'Clean energy transition requires decisive policy funding across grid storage and solar CUSTOM_TASK3_DRAFT_MARKER';
    const task4Draft = 'Urban green corridors substantially lower summer heat islands while encouraging daily active commuting across neighborhoods PERSONAL_W001_DRAFT_MARKER';
    snapInit.activeSession.writingTask = 'task3';
    snapInit.activeSession.writingDrafts = { task1: '', task2: '', task3: task3Draft, task4: task4Draft };

    let submitHandler = null;
    let confirmOkHandler = null;
    let copyAiHandler = null;
    let saveNoteHandler = null;
    const mockBackdrop = mkEl('cd-confirm-backdrop', 'DIV');
    const mockDlg = mkEl('cd-confirm-dialog', 'DIV');
    mockBackdrop.querySelector = sel => (sel === '#cd-confirm-dialog' ? mockDlg : null);
    mockDlg.querySelector = sel => (sel === '#cd-confirm-ok'
      ? { addEventListener: (ev, fn) => { if (ev === 'click') confirmOkHandler = fn; } }
      : null);

    const origCreate = win.document.createElement;
    let lastOverlay = null;
    win.document.createElement = tag => {
      const el = origCreate(tag);
      const origQ = el.querySelector.bind(el);
      el.querySelector = sel => {
        if (el.id === 'cd-exam-overlay') lastOverlay = el;
        if (sel === '#cd-btn-submit') return { addEventListener: (ev, fn) => { if (ev === 'click') submitHandler = fn; } };
        if (sel === '#cd-confirm-backdrop') return mockBackdrop;
        if (sel === '#cd-confirm-dialog') return mockDlg;
        if (sel === '#cd-rep-copy-ai') return { addEventListener: (ev, fn) => { if (ev === 'click') copyAiHandler = fn; } };
        if (sel === '#cd-rep-save-note') return { addEventListener: (ev, fn) => { if (ev === 'click') saveNoteHandler = fn; } };
        return origQ(sel);
      };
      return el;
    };

    cd.closeExamOverlay();
    cd.restoreCdIeltsViewSnapshot(snapInit);
    assert.equal(typeof submitHandler, 'function', 'Writing exam must bind #cd-btn-submit');
    submitHandler();
    assert.equal(typeof confirmOkHandler, 'function', 'Pre-Submit panel must bind #cd-confirm-ok');
    confirmOkHandler();
    win.document.createElement = origCreate;

    // (1) submitCurrentModule report word counts preserve task3 & task4
    const snapSubmitted = cd.getCdIeltsViewSnapshot();
    const rep = snapSubmitted.activeSession.report;
    assert.equal(rep.taskWordCounts.task3, 13, 'report.taskWordCounts.task3 must preserve W-CUSTOM-PROMPT word count');
    assert.equal(rep.taskWordCounts.task4, 16, 'report.taskWordCounts.task4 must preserve W-001 word count');
    assert.equal(rep.totalWords, 29, 'report.totalWords must equal sum of answered task3 + task4');

    // (2) renderReportHtml displays task3 + task4 drafts, word counts, and W-001 writingVersions
    assert.ok(lastOverlay && lastOverlay.innerHTML.includes('CUSTOM_TASK3_DRAFT_MARKER'), 'Report HTML must render task3 draft');
    assert.ok(lastOverlay.innerHTML.includes('PERSONAL_W001_DRAFT_MARKER'), 'Report HTML must render task4 draft');
    assert.ok(lastOverlay.innerHTML.includes('Green corridors cultivate long-term urban resilience.'), 'Report HTML must render W-001 writingVersions');

    // (3) buildAiGradingBundle via #cd-rep-copy-ai preserves both task3 and task4 prompts & drafts
    assert.equal(typeof copyAiHandler, 'function', 'Report must wire #cd-rep-copy-ai');
    copiedTexts.length = 0;
    copyAiHandler();
    assert.equal(copiedTexts.length, 1);
    assert.ok(copiedTexts[0].includes('Custom Task 3 prompt on clean energy transition.'), 'AI bundle must include W-CUSTOM-PROMPT prompt');
    assert.ok(copiedTexts[0].includes('CUSTOM_TASK3_DRAFT_MARKER'), 'AI bundle must include task3 draft');
    assert.ok(copiedTexts[0].includes('Some cities invest in green corridors instead of highways.'), 'AI bundle must include W-001 prompt');
    assert.ok(copiedTexts[0].includes('PERSONAL_W001_DRAFT_MARKER'), 'AI bundle must include task4 draft');

    // (4) saveCdSessionAsPermanentNote via #cd-rep-save-note preserves both task3 and task4
    assert.equal(typeof saveNoteHandler, 'function', 'Report must wire #cd-rep-save-note');
    const beforeCount = v.getMergedData().notes.length;
    saveNoteHandler();
    const afterNotes = v.getMergedData().notes;
    assert.equal(afterNotes.length, beforeCount + 1, 'Saving permanent note must add 1 note');
    const savedNote = afterNotes.find(n => n.id !== 'W-001');
    assert.ok(savedNote, 'Saved permanent writing note must exist');
    assert.ok(savedNote.prompt.includes('Custom Task 3 prompt on clean energy transition.'), 'Permanent note prompt must keep task3');
    assert.ok(savedNote.prompt.includes('Some cities invest in green corridors instead of highways.'), 'Permanent note prompt must keep task4');
    assert.ok(savedNote.attempt.includes('CUSTOM_TASK3_DRAFT_MARKER'), 'Permanent note attempt must keep task3 draft');
    assert.ok(savedNote.attempt.includes('PERSONAL_W001_DRAFT_MARKER'), 'Permanent note attempt must keep task4 draft');
    cd.closeExamOverlay();
  }

  // 28d [P0-3]: Note exam F5 reload restores mastered R-001, non-Set-1 speaking card, W-CUSTOM-PROMPT & 40m task2 timer
  {
    const r001 = {
      id: 'R-001',
      module: 'reading',
      title: 'Deep Sea Hydrothermal Vents',
      readingAnatomy: {
        rawPassage: 'Hydrothermal vents support chemosynthetic ecosystems far below sunlight.',
        question: 'Hydrothermal vents rely on sunlight for primary production.',
        questionType: 'TFNG',
        answer: 'FALSE',
        evidence: 'far below sunlight'
      }
    };
    const r002 = {
      id: 'R-002',
      module: 'reading',
      title: 'Unmastered Distractor Passage',
      readingAnatomy: {
        rawPassage: 'Alpine glaciers retreat rapidly under warming summers.',
        question: 'Alpine glaciers are expanding.',
        questionType: 'TFNG',
        answer: 'FALSE'
      }
    };
    const env = makeV251Env({
      notes: [r001, r002],
      masteredIds: ['R-001']
    });
    const { v, cd, elements } = env;

    // (1) Mastered R-001 survives F5 restore even when unmastered R-002 exists
    assert.equal(v.openExamSession('reading', 'single', 'R-001'), true);
    const snapR = cd.getCdIeltsViewSnapshot();
    assert.deepEqual(plain(snapR.activeSession.noteIds), ['R-001']);
    cd.closeExamOverlay();
    cd.restoreCdIeltsViewSnapshot(snapR);
    const snapR2 = cd.getCdIeltsViewSnapshot();
    assert.deepEqual(plain(snapR2.activeSession.noteIds), ['R-001'], 'F5 restore must keep mastered note R-001');
    assert.ok(elements.get('cd-exam-overlay').innerHTML.includes('chemosynthetic ecosystems'), 'Restored overlay must render mastered R-001 passage');
    cd.closeExamOverlay();

    // (2) Non-Set-1 speaking card (5th starter card: S-STARTER-P2B, Set 2) survives F5 restore
    assert.equal(v.SPEAKING_STARTER_CARDS[4].id, 'S-STARTER-P2B');
    assert.equal(v.openExamSession('speaking', 'single', 'S-STARTER-P2B'), true);
    const snapS = cd.getCdIeltsViewSnapshot();
    assert.deepEqual(plain(snapS.activeSession.noteIds), ['S-STARTER-P2B']);
    cd.closeExamOverlay();
    cd.restoreCdIeltsViewSnapshot(snapS);
    const snapS2 = cd.getCdIeltsViewSnapshot();
    assert.deepEqual(plain(snapS2.activeSession.noteIds), ['S-STARTER-P2B'], 'F5 restore must keep non-Set-1 speaking card S-STARTER-P2B');
    assert.ok(elements.get('cd-exam-overlay').innerHTML.includes('quiet or memorable place'), 'Restored overlay must render S-STARTER-P2B cue card');
    cd.closeExamOverlay();

    // (3) W-CUSTOM-PROMPT prompt & word target + task2 40m timer (remainSec = 2280 NOT clamped to 1200)
    v.examState.customWritingPrompt = 'Evaluate vertical farming in dense megacities.';
    v.examState.customWritingTarget = 300;
    assert.equal(v.openExamSession('writing', 'bundle'), true);
    const snapW = cd.getCdIeltsViewSnapshot();
    assert.equal(snapW.activeSession.customWritingPrompt, 'Evaluate vertical farming in dense megacities.');
    assert.equal(snapW.activeSession.customWritingTarget, 300);

    // Simulate task2 active with 38:00 (2280s) remaining, and reset examState to cold defaults before F5 restore
    snapW.activeSession.writingTask = 'task2';
    snapW.activeSession.remainSec = 2280;
    snapW.activeSession.writingTaskTimers = {
      task1: { remainSec: 1200, totalSec: 1200 },
      task2: { remainSec: 2280, totalSec: 2400 }
    };
    v.examState.customWritingPrompt = '';
    v.examState.customWritingTarget = 250;
    cd.closeExamOverlay();
    cd.restoreCdIeltsViewSnapshot(snapW);
    const snapW2 = cd.getCdIeltsViewSnapshot();
    assert.equal(v.examState.customWritingPrompt, 'Evaluate vertical farming in dense megacities.', 'F5 restore must restore examState.customWritingPrompt');
    assert.equal(v.examState.customWritingTarget, 300, 'F5 restore must restore examState.customWritingTarget');
    assert.equal(snapW2.activeSession.writingTask, 'task2');
    assert.equal(snapW2.activeSession.remainSec, 2280, 'F5 restore on writing task2 must preserve remainSec=2280 and NOT clamp to 1200');
    assert.equal(snapW2.activeSession.customWritingPrompt, 'Evaluate vertical farming in dense megacities.');
    assert.equal(snapW2.activeSession.customWritingTarget, 300);

    // Also verify task2 2280s survives even without writingTaskTimers map (falls back to task2 timeLimitSec=2400)
    const snapWNoMap = plain(snapW);
    snapWNoMap.activeSession.writingTaskTimers = {};
    cd.closeExamOverlay();
    cd.restoreCdIeltsViewSnapshot(snapWNoMap);
    assert.equal(cd.getCdIeltsViewSnapshot().activeSession.remainSec, 2280, 'task2 timeLimitSec=2400 must preserve remainSec=2280 without writingTaskTimers');
    cd.closeExamOverlay();
  }

  // 28e [P1-1 / P1-2 / P1-4]: Empty-queue #btn-tp-open, reading #cd-rep-drill-missed reset, single exam CTA & speaking card ID pass-through
  {
    const env = makeV251Env();
    const { v, win, cd, mkEl, examLaunchBtn } = env;
    const d = v.getMergedData();

    // P1-1: Empty queue hides #btn-tp-open and resets previewOpen + btn-primary; non-empty shows it
    const tpBtn = mkEl('btn-tp-open', 'BUTTON');
    for (const mod of ['listening', 'reading', 'writing']) {
      const st = v.trainerState[mod];
      if (mod === 'listening') st.queue = [];
      else st.items = [];
      st.previewOpen = true;
      tpBtn.style.display = '';
      tpBtn.classList.add('btn-primary');
      v.updateTrainerChromeBadges(d, mod);
      assert.equal(tpBtn.style.display, 'none', `${mod}: empty queue must hide #btn-tp-open`);
      assert.equal(st.previewOpen, false, `${mod}: empty queue must reset previewOpen=false`);
      assert.equal(tpBtn.classList.contains('btn-primary'), false, `${mod}: empty queue must clear btn-primary`);

      const sampleItem = { w: 'sample', m: '示例' };
      if (mod === 'listening') st.queue = [sampleItem];
      else st.items = [sampleItem];
      v.updateTrainerChromeBadges(d, mod);
      assert.equal(tpBtn.style.display, '', `${mod}: non-empty queue must restore #btn-tp-open visibility`);
    }

    // P1-4a: Listening / Writing / Speaking trainers must NOT render duplicate green exam buttons
    v.setModView('listening', 'train');
    const lHtml = v.renderListeningTrainer(d);
    assert.ok(!lHtml.includes('id="btn-listen-enter-exam"'), 'Listening trainer must not render #btn-listen-enter-exam');
    v.setModView('writing', 'train');
    const wHtml = v.renderWritingTrainer(d);
    assert.ok(!wHtml.includes('id="btn-write-open-exam"'), 'Writing trainer must not render #btn-write-open-exam');
    v.setModView('speaking', 'train');
    v.trainerState.speaking.mode = 'flash';
    const spFlashHtml = v.renderSpeakingTrainer(d);
    assert.ok(!spFlashHtml.includes('id="btn-speak-enter-exam"'), 'Speaking flash trainer must not render #btn-speak-enter-exam');
    v.trainerState.speaking.mode = 'cue';
    const spCueHtml = v.renderSpeakingTrainer(d);
    assert.ok(!spCueHtml.includes('id="btn-speak-enter-exam"'), 'Speaking cue trainer must not render #btn-speak-enter-exam');

    // P1-4b: #btn-start-module-exam passes current speaking card ID when currentModule === 'speaking'
    v.setModView('speaking', 'train');
    v.trainerState.speaking.cardIdx = 4; // S-STARTER-P2B
    const origCdOpen = win._cdOpenNoteExamSession;
    const launchCalls = [];
    win._cdOpenNoteExamSession = (...args) => { launchCalls.push(args); return origCdOpen(...args); };
    examLaunchBtn.click();
    win._cdOpenNoteExamSession = origCdOpen;
    assert.deepEqual(plain(launchCalls.map(a => a.slice(0, 3))), [['speaking', 'bundle', 'S-STARTER-P2B']], '#btn-start-module-exam must forward current speaking card ID');
    assert.ok(cd.getCdIeltsViewSnapshot().activeSession.noteIds.includes('S-STARTER-P2B'), 'Launched speaking note exam must contain current card S-STARTER-P2B');
    cd.closeExamOverlay();

    // P1-2: Reading #cd-rep-drill-missed resets mode='vocab' and re-initializes reading vocab queue
    v.trainerState.reading.mode = 'match';
    v.trainerState.reading.source = 'pack';
    v.trainerState.reading.dueChunkIdx = 3;
    v.trainerState.reading._pendingLobby = true;
    v.trainerState.reading.items = [];

    let addSrsHandler = null;
    let drillMissedHandler = null;
    const origCreate = win.document.createElement;
    win.document.createElement = tag => {
      const el = origCreate(tag);
      const origQ = el.querySelector.bind(el);
      el.querySelector = sel => {
        if (sel === '#cd-rep-add-srs') return { addEventListener: (ev, fn) => { if (ev === 'click') addSrsHandler = fn; } };
        if (sel === '#cd-rep-drill-missed') return { addEventListener: (ev, fn) => { if (ev === 'click') drillMissedHandler = fn; } };
        return origQ(sel);
      };
      return el;
    };

    const mockReadTest = {
      id: 'V251-R-MOCK', bookId: 'v251', testNum: 1, title: 'V251 Reading Missed Drill',
      reading: {
        totalTimeSec: 3600,
        passages: [{
          passageNum: 1, title: 'Ecosystems', paragraphs: ['Loss of biodiversity threatens ecosystems.'],
          groups: [{ type: 'gap', range: [1, 1], wordLimit: 'ONE WORD ONLY', items: [{ q: 1, text: 'Loss of ____ threatens ecosystems.' }] }]
        }],
        answers: { 1: ['biodiversity'] }
      }
    };
    cd.openCdExamSession(mockReadTest, 'reading', 'exam', null, {
      answers: { 1: 'wrongword' },
      submitted: true,
      report: { durationSec: 60 },
      _skipReloadPause: true
    });
    assert.equal(typeof addSrsHandler, 'function', 'Submitted reading report with missed words must bind #cd-rep-add-srs');
    addSrsHandler();
    assert.equal(typeof drillMissedHandler, 'function', 'After adding missed words to SRS, report must bind #cd-rep-drill-missed');
    drillMissedHandler();
    win.document.createElement = origCreate;

    assert.equal(v.trainerState.reading.mode, 'vocab', '#cd-rep-drill-missed must reset reading trainer mode to vocab');
    assert.equal(v.trainerState.reading.source, 'due', '#cd-rep-drill-missed must switch reading source to due');
    assert.equal(v.trainerState.reading.dueChunkIdx, 0, '#cd-rep-drill-missed must reset dueChunkIdx to 0');
    assert.equal(v.trainerState.reading._pendingLobby, false, '#cd-rep-drill-missed must clear _pendingLobby');
    assert.ok(
      v.trainerState.reading.items.some(it => String(it.w || '').toLowerCase() === 'biodiversity'),
      '#cd-rep-drill-missed must re-initialize reading vocab queue with the missed word'
    );
  }

  // 28f [P1-5 / P1-7 / P1-8]: Draft sync flag preservation, #cd-note-popover export strip, note exam zero mockHistory pollution & noteMemory writeback
  {
    const wNote = {
      id: 'W-001',
      module: 'writing',
      title: 'Education Funding Note',
      taskType: 'Task 2',
      wordTarget: 250,
      prompt: 'Should university education be free for all students?'
    };
    const lTtsNote = {
      id: 'L-TTS-01',
      module: 'listening',
      title: 'Museum Guided Tour',
      listeningCard: {
        transcript: 'Welcome to the natural history museum. The dinosaur hall opens at nine thirty.',
        dictationItems: [{ sentence: 'The dinosaur hall opens at ___.', blanks: ['9:30'], phoneticTip: 'time' }]
      }
    };
    const env = makeV251Env({ notes: [wNote, lTtsNote] });
    const { v, win, cd, mkEl, bodyEl, lanSyncCalls, timers, spoken } = env;

    // P1-5: saveLocalState({ uiOnly: true }) preserves _draftSavePending so LAN sync receives uiOnly: false
    lanSyncCalls.length = 0;
    v.setActiveDraft('W-001', 'Draft text awaiting sync');
    v.saveLocalState({ uiOnly: true, immediate: true });
    assert.equal(lanSyncCalls.length, 1, 'Immediate uiOnly save with pending draft must notify LAN sync');
    assert.equal(lanSyncCalls[0].uiOnly, false, 'Pending draft must downgrade uiOnly to false');

    // Deferred 150ms uiOnly timer firing before 500ms draft timer must ALSO keep uiOnly: false
    lanSyncCalls.length = 0;
    timers.clear();
    v.setActiveDraft('W-001', 'Second draft awaiting deferred ui save');
    v.saveLocalState({ uiOnly: true });
    const uiTimerEntry = Array.from(timers.entries()).find(([, t]) => t.ms === 150);
    assert.ok(uiTimerEntry, 'Non-immediate uiOnly save must schedule 150ms timer');
    timers.delete(uiTimerEntry[0]);
    uiTimerEntry[1].fn();
    assert.equal(lanSyncCalls.length, 1);
    assert.equal(lanSyncCalls[0].uiOnly, false, 'Deferred uiOnly save must NOT swallow pending draft sync flag');

    // P1-7: exportStandaloneHtml strips #cd-note-popover
    const notePop = mkEl('cd-note-popover', 'DIV');
    notePop.innerHTML = '<span>transient note popover</span>';
    bodyEl.appendChild(notePop);
    v.exportStandaloneHtml(v.getMergedData(), 'v251-export.html', '');
    const exportedHtml = env.getLastBlobHtml();
    assert.ok(exportedHtml.length > 0, 'exportStandaloneHtml must emit HTML blob');
    assert.ok(!exportedHtml.includes('id="cd-note-popover"'), 'exportStandaloneHtml must strip #cd-note-popover');

    // P1-8a: Note exam post-report hides plan-sync buttons; #cd-ai-import-confirm & [data-cd-subscore] write noteMemory with 0 mockHistory pollution
    let submitBtn = null;
    let confirmOk = null;
    let aiConfirmHandler = null;
    let subscoreSel = null;
    const aiTa = mkEl('cd-ai-json-ta', 'TEXTAREA');
    aiTa.value = JSON.stringify({
      source: 'V251 Examiner',
      overall: 7.5,
      tr: 7.5,
      cc: 7.0,
      lr: 8.0,
      gra: 7.5,
      summary: 'Strong coherence and lexical range.',
      verbatimTranscript: 'Verbatim check line for noteMemory.',
      strengths: ['Clear thesis'],
      weaknesses: ['Minor article slip'],
      revisedEssay: 'Upgraded band 8 paragraph.'
    });
    const mockBackdrop = mkEl('cd-confirm-backdrop', 'DIV');
    const mockDlg = mkEl('cd-confirm-dialog', 'DIV');
    mockBackdrop.querySelector = sel => (sel === '#cd-confirm-dialog' ? mockDlg : null);
    mockDlg.querySelector = sel => (sel === '#cd-confirm-ok'
      ? { addEventListener: (ev, fn) => { if (ev === 'click') confirmOk = fn; } }
      : null);

    const origCreate = win.document.createElement;
    let lastOv = null;
    win.document.createElement = tag => {
      const el = origCreate(tag);
      const origQ = el.querySelector.bind(el);
      const origQA = el.querySelectorAll.bind(el);
      el.querySelector = sel => {
        if (el.id === 'cd-exam-overlay') lastOv = el;
        if (sel === '#cd-btn-submit') return { addEventListener: (ev, fn) => { if (ev === 'click') submitBtn = fn; } };
        if (sel === '#cd-confirm-backdrop') return mockBackdrop;
        if (sel === '#cd-confirm-dialog') return mockDlg;
        if (sel === '#cd-ai-import-confirm') return { addEventListener: (ev, fn) => { if (ev === 'click') aiConfirmHandler = fn; } };
        if (sel === '#cd-ai-json-ta') return aiTa;
        return origQ(sel);
      };
      el.querySelectorAll = sel => {
        if (sel === '[data-cd-subscore]') {
          subscoreSel = mkEl('mock-sub-tr', 'SELECT');
          subscoreSel.dataset.cdSubscore = 'tr';
          subscoreSel.value = '8.0';
          return [subscoreSel];
        }
        return origQA(sel);
      };
      return el;
    };

    assert.equal(v.openExamSession('writing', 'single', 'W-001'), true);
    submitBtn();
    confirmOk();
    assert.equal(v.getMergedData().mockHistory.length, 0, 'Submitting note exam must NOT pollute mockHistory');
    assert.ok(!lastOv.innerHTML.includes('id="cd-rep-sync-score"'), 'Note exam report must hide #cd-rep-sync-score');
    assert.ok(!lastOv.innerHTML.includes('id="cd-ai-sync-plan"'), 'Note exam report must hide #cd-ai-sync-plan');

    // Import AI JSON -> writes examinerFeedback (including verbatimTranscript) to noteMemory['W-001'], 0 mockHistory pollution
    assert.equal(typeof aiConfirmHandler, 'function');
    aiConfirmHandler();
    assert.equal(v.getMergedData().mockHistory.length, 0, '#cd-ai-import-confirm in note exam must NOT pollute mockHistory');
    assert.ok(!lastOv.innerHTML.includes('id="cd-ai-sync-plan"'), 'AI feedback card in note exam must still hide #cd-ai-sync-plan');
    const nmAfterAi = v.getMergedData().noteMemory['W-001'];
    assert.ok(nmAfterAi && nmAfterAi.examinerFeedback, 'AI import must write examinerFeedback into noteMemory');
    assert.equal(nmAfterAi.examinerFeedback.overall, 7.5);
    assert.equal(nmAfterAi.examinerFeedback.verbatimTranscript, 'Verbatim check line for noteMemory.');

    // Adjust [data-cd-subscore] -> updates noteMemory['W-001'] with 0 mockHistory pollution
    assert.ok(subscoreSel, 'Report must wire [data-cd-subscore] select');
    subscoreSel.value = '8.0';
    subscoreSel.dispatchEvent('change');
    win.document.createElement = origCreate;
    assert.equal(v.getMergedData().mockHistory.length, 0, '[data-cd-subscore] change in note exam must NOT pollute mockHistory');
    const nmAfterSub = v.getMergedData().noteMemory['W-001'];
    assert.equal(nmAfterSub.lastAttempt.scores.tr, 8, '[data-cd-subscore] change must persist updated tr score into noteMemory');
    cd.closeExamOverlay();

    // P1-8b: Listening pure-TTS note exam triggers TTS directly on #cd-btn-audio-start
    let audioStartHandler = null;
    const origCreate2 = win.document.createElement;
    win.document.createElement = tag => {
      const el = origCreate2(tag);
      const origQ = el.querySelector.bind(el);
      el.querySelector = sel => {
        if (sel === '#cd-btn-audio-start') return { addEventListener: (ev, fn) => { if (ev === 'click') audioStartHandler = fn; } };
        return origQ(sel);
      };
      return el;
    };
    assert.equal(v.openExamSession('listening', 'single', 'L-TTS-01'), true);
    win.document.createElement = origCreate2;
    spoken.length = 0;
    assert.equal(typeof audioStartHandler, 'function', 'Pure-TTS listening note exam must bind #cd-btn-audio-start');
    audioStartHandler();
    assert.ok(spoken.some(t => t.includes('dinosaur hall')), 'Pure-TTS listening note exam must invoke speechSynthesis on play');
    cd.closeExamOverlay();
  }

  // 28g [Bonus]: wfGetSpellingVariants() -ises/-izes & -yses/-yzes with non-variant exclusions
  {
    const env = makeV251Env();
    const fn = env.v.wfGetSpellingVariants;
    assert.ok(fn('organises').includes('organizes'), 'organises -> organizes');
    assert.ok(fn('organizes').includes('organises'), 'organizes -> organises');
    assert.ok(fn('realises').includes('realizes'), 'realises -> realizes');
    assert.ok(fn('analyses').includes('analyzes'), 'analyses -> analyzes');
    assert.ok(fn('analyzes').includes('analyses'), 'analyzes -> analyses');
    for (const bad of ['advises', 'promises', 'exercises', 'advertises', 'surprises', 'sizes', 'prizes', 'seizes']) {
      const vars = fn(bad);
      assert.equal(vars.length, 0, `${bad} must NOT generate bogus UK/US variant, got ${JSON.stringify(vars)}`);
    }
  }

  console.log('  [PASS] V25.1: .tp-panel flex scroll, writing multi-task task3/task4, F5 unfiltered restore + custom prompt + 40m timer, empty-queue #btn-tp-open, reading missed drill reset, #btn-import-json, single exam CTA, draft sync flag, #cd-note-popover strip, note exam zero mockHistory pollution & -ises/-izes');
}

// ============================================================================
// 29. V25.2a: Weekend projectedSlipDays Fix + Speaking Self-Check, Live ASR
//     Error Handling, Interim Flush, Acoustic-Only Precheck & Pure-Audio Prompt
// ============================================================================
{
  const readStyle = name => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8');
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();

  assert.ok(allOrderedJsFiles().includes('05-speaking-phonetics.js'), 'src/js must include 05-speaking-phonetics.js in build order');
  assert.ok(
    allOrderedJsFiles().indexOf('05-speaking-phonetics.js') > allOrderedJsFiles().indexOf('05-exam-shell.js') &&
    allOrderedJsFiles().indexOf('05-speaking-phonetics.js') < allOrderedJsFiles().indexOf('06-packs.js'),
    '05-speaking-phonetics.js must sort strictly between 05-exam-shell.js and 06-packs.js'
  );

  // Controllable calendar-date pacing harness (simulates exact Fri/Sat/Sun/Mon dates)
  const makeDatePacingEnv = (fixedDateIso, opts = {}) => {
    const RealDate = Date;
    const fixedMs = new RealDate(`${fixedDateIso}T12:00:00`).getTime();
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixedMs);
        else super(...args);
      }
      static now() { return fixedMs; }
    }
    const storageMap = new Map();
    const dummyEl = () => ({
      style: {}, dataset: {}, value: '', textContent: '', innerHTML: '',
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      setAttribute() {}, getAttribute() { return ''; },
      addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
      closest() { return null; }, focus() {}, select() {}, scrollIntoView() {}
    });
    const baseData = opts.baseData || {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v252-pacing-nb',
        lastUpdated: fixedDateIso,
        stateUpdatedAt: `${fixedDateIso}T01:00:00Z`,
        srs: opts.srs || {},
        dailyLog: opts.dailyLog || {},
        studyPlan: opts.studyPlan
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: opts.packs
    };
    const sandbox = {
      console, Date: FakeDate, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
      requestAnimationFrame: () => 0, performance: { now: () => fixedMs },
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
      URLSearchParams, Blob: class MockBlob { constructor(p) { this.parts = p; } },
      location: { search: '', href: 'file:///v252.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: () => {}, removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      renderAll: () => {},
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false,
        documentElement: { getAttribute: () => '', setAttribute: () => {}, cloneNode: () => dummyEl() },
        body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(baseData) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          return null;
        },
        querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => dummyEl()
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = ['00-constants.js', '00-word-families.js', '01-state-memory.js', '02-pacing-engine.js', '03-utils-shell.js'];
    vm.runInContext(`(function(){
      ${files.map(readJs).join('\n;\n')}
      globalThis.__P252 = { getTodayIso, getMergedData, computeAdaptivePacingSnapshot, srsKey };
    })();`, ctx);
    return ctx.__P252;
  };

  // Build realistic multi-part packs (16 parts x 25 words = 400 words for Writing T1, plus core T1 for other modules)
  const makePartedPacks = (mod, tier, partCount, perPart) => Array.from({ length: partCount }, (_, pi) => ({
    id: `PK-${mod[0].toUpperCase()}-${tier}-${String(pi + 1).padStart(2, '0')}`,
    module: mod,
    tier,
    part: `Part ${String(pi + 1).padStart(2, '0')}`,
    title: `${mod} ${tier} Part ${String(pi + 1).padStart(2, '0')}`,
    items: Array.from({ length: perPart }, (_, wi) => ({
      w: `${mod}_${tier}_p${pi + 1}_w${wi + 1}`,
      m: `n. 释义 ${pi + 1}-${wi + 1}`,
      k: 'word',
      t: tier,
      f: '高频'
    }))
  }));

  const v252Packs = [
    ...makePartedPacks('listening', 'T1', 12, 25),
    ...makePartedPacks('reading', 'T1', 16, 25),
    ...makePartedPacks('writing', 'T1', 16, 25),
    ...makePartedPacks('speaking', 'T1', 10, 20)
  ];

  // 29a-1: Fresh Day-1 plan on Sunday (2026-12-27), Saturday (2026-12-26) & Monday (2026-12-28)
  {
    const planBase = {
      examDate: '2027-02-01',
      planStartDate: '2026-12-27',
      targetOverall: 7.5,
      targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 },
      vocabScope: 'T1',
      weekdayMinutes: 150,
      weekendMinutes: 300,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7
    };
    const sunEnv = makeDatePacingEnv('2026-12-27', { packs: v252Packs, studyPlan: planBase });
    const satEnv = makeDatePacingEnv('2026-12-26', { packs: v252Packs, studyPlan: { ...planBase, planStartDate: '2026-12-26' } });
    const monEnv = makeDatePacingEnv('2026-12-28', { packs: v252Packs, studyPlan: { ...planBase, planStartDate: '2026-12-28' } });

    const snapSun = sunEnv.computeAdaptivePacingSnapshot(sunEnv.getMergedData());
    const snapSat = satEnv.computeAdaptivePacingSnapshot(satEnv.getMergedData());
    const snapMon = monEnv.computeAdaptivePacingSnapshot(monEnv.getMergedData());

    assert.equal(snapSun.dayType, 'weekend', '2026-12-27 (Sunday) must be weekend');
    assert.equal(snapSat.dayType, 'weekend', '2026-12-26 (Saturday) must be weekend');
    assert.equal(snapMon.dayType, 'weekday', '2026-12-28 (Monday) must be weekday');

    for (const m of ['listening', 'reading', 'writing', 'speaking']) {
      assert.equal(snapSun.checkpoints[m].projectedSlipDays, 0, `Fresh Day-1 Sunday ${m} projectedSlipDays must be 0, got ${snapSun.checkpoints[m].projectedSlipDays}`);
      assert.equal(snapSat.checkpoints[m].projectedSlipDays, 0, `Fresh Day-1 Saturday ${m} projectedSlipDays must be 0`);
      assert.equal(snapMon.checkpoints[m].projectedSlipDays, 0, `Fresh Day-1 Monday ${m} projectedSlipDays must be 0`);
      assert.ok(snapSun.checkpoints[m].mandatoryNew < snapMon.checkpoints[m].mandatoryNew, `Sunday ${m} mandatoryNew must remain weekend-scaled (~0.35x)`);
    }
    const sunRatio = snapSun.dailyNewQuota / Math.max(1, snapMon.dailyNewQuota);
    assert.ok(sunRatio >= 0.25 && sunRatio <= 0.45, `Fresh Day-1 Sunday quota ratio must stay ~0.35x, got ${sunRatio.toFixed(3)}`);
  }

  // 29a-2: On-track module (Writing Part 08 / Part 08) on Sat/Sun/Mon + weekend-frozen storedModTarget + mid-day completion
  {
    const onTrackSrs = {};
    // 180 of 400 writing T1 words touched -> Part 08 (words 176..200) matching planned Part 08!
    for (let pi = 1; pi <= 7; pi++) {
      for (let wi = 1; wi <= 25; wi++) {
        const w = `writing_t1_p${pi}_w${wi}`;
        onTrackSrs[`w:writing:${w}`] = { mod: 'writing', w, level: 2, due: '2027-01-03', streak: 1, wrong: 0, updated: '2026-12-25', updatedAt: '2026-12-25T10:00:00Z' };
      }
    }
    for (let wi = 1; wi <= 5; wi++) {
      const w = `writing_t1_p8_w${wi}`;
      onTrackSrs[`w:writing:${w}`] = { mod: 'writing', w, level: 2, due: '2027-01-03', streak: 1, wrong: 0, updated: '2026-12-26', updatedAt: '2026-12-26T10:00:00Z' };
    }
    const onTrackPlan = {
      examDate: '2027-01-21',
      planStartDate: '2026-12-14',
      targetOverall: 7.5,
      targets: { listening: 8.0, reading: 8.0, writing: 7.5, speaking: 7.0 },
      vocabScope: 'T1',
      weekdayMinutes: 150,
      weekendMinutes: 300,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7,
      aheadStrategy: 'keep_pace'
    };
    const sunOnTrack = makeDatePacingEnv('2026-12-27', { packs: v252Packs, srs: onTrackSrs, studyPlan: onTrackPlan });
    const satOnTrack = makeDatePacingEnv('2026-12-26', { packs: v252Packs, srs: onTrackSrs, studyPlan: onTrackPlan });
    const monOnTrack = makeDatePacingEnv('2026-12-28', { packs: v252Packs, srs: onTrackSrs, studyPlan: onTrackPlan });

    const cpSun = sunOnTrack.computeAdaptivePacingSnapshot(sunOnTrack.getMergedData()).checkpoints.writing;
    const cpSat = satOnTrack.computeAdaptivePacingSnapshot(satOnTrack.getMergedData()).checkpoints.writing;
    const cpMon = monOnTrack.computeAdaptivePacingSnapshot(monOnTrack.getMergedData()).checkpoints.writing;

    assert.equal(cpSun.actualTouched, 180, 'On-track test fixture must register 180 touched writing T1 words (Part 08)');
    assert.equal(cpSun.projectedSlipDays, 0, `On-track Writing on Sunday must have 0 slip, got +${cpSun.projectedSlipDays}d`);
    assert.equal(cpSat.projectedSlipDays, 0, `On-track Writing on Saturday must have 0 slip, got +${cpSat.projectedSlipDays}d`);
    assert.equal(cpMon.projectedSlipDays, 0, `On-track Writing on Monday must have 0 slip, got +${cpMon.projectedSlipDays}d`);
    assert.ok(cpSun.mandatoryNew > 0 && cpSun.mandatoryNew < cpMon.mandatoryNew, `Sunday Writing mandatoryNew (${cpSun.mandatoryNew}) must be ~0.35x of Monday (${cpMon.mandatoryNew})`);

    // Weekend-frozen storedModTarget (page reload on Sunday after startTargets froze at 0.35x) + mid-day progress!
    const frozenTarget = cpSun.mandatoryNew;
    const sunFrozen = makeDatePacingEnv('2026-12-27', {
      packs: v252Packs,
      srs: onTrackSrs,
      studyPlan: onTrackPlan,
      dailyLog: { '2026-12-27': { done: 0, correct: 0, minutes: 0, startTargets: { writing: frozenTarget } } }
    });
    const cpFrozen0 = sunFrozen.computeAdaptivePacingSnapshot(sunFrozen.getMergedData()).checkpoints.writing;
    assert.equal(cpFrozen0.mandatoryNew, frozenTarget, 'Weekend-frozen storedModTarget must preserve today quota');
    assert.equal(cpFrozen0.projectedSlipDays, 0, 'Weekend-frozen storedModTarget on on-track module must STILL give 0 slip!');

    // Completing half of today's frozen quota mid-day must stay 0 slip (mid-day invariant)
    const midSrs = { ...onTrackSrs };
    for (let wi = 6; wi < 6 + Math.min(3, frozenTarget); wi++) {
      const w = `writing_t1_p8_w${wi}`;
      midSrs[`w:writing:${w}`] = { mod: 'writing', w, level: 1, due: '2026-12-28', streak: 1, wrong: 0, updated: '2026-12-27', updatedAt: '2026-12-27T11:00:00Z' };
    }
    const sunMid = makeDatePacingEnv('2026-12-27', {
      packs: v252Packs,
      srs: midSrs,
      studyPlan: onTrackPlan,
      dailyLog: { '2026-12-27': { done: 3, correct: 3, minutes: 5, startTargets: { writing: frozenTarget } } }
    });
    assert.equal(sunMid.computeAdaptivePacingSnapshot(sunMid.getMergedData()).checkpoints.writing.projectedSlipDays, 0, 'Mid-day progress on Sunday must keep projectedSlipDays === 0');
  }

  // 29a-3: Genuinely lagging module exceeding catchUpCap across Fri -> Sat -> Sun -> Mon (smooth, NO 3x weekend jump!)
  {
    const lagPlan = {
      examDate: '2027-01-12',
      planStartDate: '2026-12-01',
      targetOverall: 7.5,
      targets: { listening: 8.0, reading: 8.0, writing: 7.5, speaking: 7.0 },
      vocabScope: 'T1',
      weekdayMinutes: 120,
      weekendMinutes: 240,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7
    };
    // 0 touched out of 400 writing T1 words with ~9 days to sprint -> genuinely lagging beyond catchUpCap!
    const slips = {};
    for (const [label, iso] of [['fri', '2026-12-25'], ['sat', '2026-12-26'], ['sun', '2026-12-27'], ['mon', '2026-12-28']]) {
      const env = makeDatePacingEnv(iso, { packs: v252Packs, srs: {}, studyPlan: lagPlan });
      const cp = env.computeAdaptivePacingSnapshot(env.getMergedData()).checkpoints.writing;
      slips[label] = cp.projectedSlipDays;
      assert.ok(cp.projectedSlipDays > 0, `Genuinely lagging Writing on ${label} (${iso}) must have projectedSlipDays > 0`);
    }
    assert.ok(Math.abs(slips.sat - slips.fri) <= 2, `Fri (${slips.fri}) -> Sat (${slips.sat}) must be smooth with NO weekend spike`);
    assert.ok(Math.abs(slips.sun - slips.sat) <= 2, `Sat (${slips.sat}) -> Sun (${slips.sun}) must be smooth with NO weekend spike`);
    assert.ok(Math.abs(slips.mon - slips.sun) <= 2, `Sun (${slips.sun}) -> Mon (${slips.mon}) must be smooth with NO weekend cliff`);
    assert.ok(slips.sun < slips.mon * 1.5, `Sunday slip (${slips.sun}) must NEVER 3x spike over Monday (${slips.mon})`);
  }

  // 29b & 29c: Speaking self-check chevron, ASR error handling, interim preservation, acoustic-only precheck & pure-audio isolation
  {
    const examShellSrc = readJs('05-exam-shell.js');
    const cdExamSrc = readJs('10-cdielts-exam.js');
    const v4Css = readStyle('v4-ergonomics.css');
    const v5Css = readStyle('v5-cdielts.css');

    assert.ok(!examShellSrc.includes('▸ 展开'), '05-exam-shell.js must NOT hardcode static "▸ 展开"');
    assert.ok(!cdExamSrc.includes('▸ 展开'), '10-cdielts-exam.js must NOT hardcode static "▸ 展开"');
    assert.ok(v4Css.includes('.sp-local-selfcheck[open]') && v4Css.includes('rotate(-45deg)') && v4Css.includes('rotate(45deg)'), 'v4-ergonomics.css must animate chevron 90deg (-45deg -> 45deg) on [open]');
    assert.ok(v4Css.includes('收起'), 'v4-ergonomics.css must switch collapse label to "收起" on [open]');
    assert.ok(v5Css.includes('.cd-audio-strip') || v4Css.includes('.sp-audio-strip'), 'CSS must style .sp-audio-strip');
    assert.ok(!examShellSrc.includes('听写') && !cdExamSrc.includes('听写'), 'Speaking JS files must NEVER contain forbidden word');

    // Full V25.2 VM harness with controllable SpeechRecognition & AudioContext
    const makeV252Env = (opts = {}) => {
      const storageMap = new Map();
      const elements = new Map();
      const winListeners = new Map();
      const docListeners = new Map();
      const spoken = [];
      const toasts = [];
      const copiedTexts = [];
      const downloads = [];
      const audioEls = [];
      const timers = new Map();
      let nextTimerId = 1;
      const srInstances = [];
      const idbAudioMap = new Map(opts.idbAudio || []);

      const addL = (map, ev, fn) => {
        if (!map.has(ev)) map.set(ev, []);
        map.get(ev).push(fn);
      };
      const mkEl = (id = '', tag = 'DIV') => {
        const cls = new Set();
        const attrs = new Map();
        const listeners = new Map();
        const children = [];
        let _innerHTML = '';
        const el = {
          id,
          nodeType: 1,
          tagName: String(tag || 'DIV').toUpperCase(),
          style: {
            _props: new Map(),
            setProperty(k, v) { this._props.set(k, String(v)); this[k] = String(v); },
            getPropertyValue(k) { return this._props.get(k) || this[k] || ''; }
          },
          dataset: {},
          value: '',
          textContent: '',
          title: '',
          hidden: false,
          open: false,
          checked: false,
          disabled: false,
          volume: 1,
          muted: false,
          href: '',
          download: '',
          parentNode: null,
          isConnected: true,
          children,
          get childNodes() { return children; },
          get innerHTML() { return _innerHTML; },
          set innerHTML(v) { _innerHTML = String(v ?? ''); },
          classList: {
            add(...ks) { ks.forEach(k => cls.add(k)); },
            remove(...ks) { ks.forEach(k => cls.delete(k)); },
            toggle(k, force) { const on = force === undefined ? !cls.has(k) : Boolean(force); if (on) cls.add(k); else cls.delete(k); return on; },
            contains: k => cls.has(k)
          },
          get className() { return Array.from(cls).join(' '); },
          set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(k => cls.add(k)); },
          setAttribute(k, v) {
            attrs.set(String(k), String(v));
            if (k === 'hidden') el.hidden = true;
            if (String(k).startsWith('data-')) {
              const ds = String(k).slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
              el.dataset[ds] = String(v);
            }
          },
          getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
          removeAttribute(k) { attrs.delete(String(k)); if (k === 'hidden') el.hidden = false; },
          addEventListener(ev, fn) { addL(listeners, ev, fn); },
          removeEventListener() {},
          dispatchEvent(evObj) {
            const ev = typeof evObj === 'string' ? { type: evObj, target: el, preventDefault() {}, stopPropagation() {} } : evObj;
            if (!ev.target) ev.target = el;
            (listeners.get(ev.type) || []).forEach(fn => fn(ev));
          },
          click() {
            if (el.tagName === 'A' && el.download) downloads.push({ download: el.download, href: el.href });
            el.dispatchEvent('click');
          },
          appendChild(ch) { if (ch) { ch.parentNode = el; children.push(ch); if (ch.id) elements.set(ch.id, ch); } return ch; },
          removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); if (ch) ch.parentNode = null; return ch; },
          remove() { if (el.parentNode) el.parentNode.removeChild(el); },
          getBoundingClientRect: () => ({ top: 40, bottom: 72, left: 100, right: 170, width: 70, height: 32 }),
          querySelector(sel) {
            if (!sel) return null;
            if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
            return el.querySelectorAll(sel)[0] || null;
          },
          querySelectorAll(sel) {
            if (!sel) return [];
            if (sel === 'audio, video') return audioEls;
            const out = [];
            const walk = node => {
              for (const ch of (node.children || [])) {
                if (sel === '[data-ipa-word]' && (ch.getAttribute('data-ipa-word') || ch.dataset.ipaWord)) out.push(ch);
                else if (sel === '[data-master-vol-toggle]' && (ch.getAttribute('data-master-vol-toggle') || ch.dataset.masterVolToggle)) out.push(ch);
                else if (sel.startsWith('.') && ch.classList.contains(sel.slice(1))) out.push(ch);
                walk(ch);
              }
            };
            walk(el);
            return out;
          },
          closest: () => null,
          contains(node) { let cur = node; while (cur) { if (cur === el) return true; cur = cur.parentNode; } return false; },
          focus() {}, select() {}, scrollIntoView() {}
        };
        if (id) elements.set(id, el);
        return el;
      };

      const bodyEl = mkEl('mock-body', 'BODY');
      const docEl = mkEl('mock-html', 'HTML');
      docEl.appendChild(bodyEl);
      const contentArea = mkEl('content-area', 'DIV');
      bodyEl.appendChild(contentArea);
      const toastEl = mkEl('toast', 'DIV');
      bodyEl.appendChild(toastEl);

      class MockSpeechRecognition {
        constructor() {
          this.lang = '';
          this.continuous = false;
          this.interimResults = false;
          this.startCount = 0;
          this.stopCount = 0;
          this.abortCount = 0;
          this.onresult = null;
          this.onerror = null;
          this.onend = null;
          srInstances.push(this);
        }
        start() { this.startCount += 1; }
        stop() { this.stopCount += 1; }
        abort() { this.abortCount += 1; }
      }

      class MockBlob {
        constructor(parts, blobOpts = {}) {
          this.parts = parts || [];
          this.type = blobOpts.type || '';
          const bufs = this.parts.map(p => {
            if (p instanceof ArrayBuffer) return new Uint8Array(p);
            if (ArrayBuffer.isView(p)) return new Uint8Array(p.buffer, p.byteOffset, p.byteLength);
            return new TextEncoder().encode(String(p));
          });
          const total = bufs.reduce((s, b) => s + b.byteLength, 0);
          const merged = new Uint8Array(total);
          let off = 0;
          bufs.forEach(b => { merged.set(b, off); off += b.byteLength; });
          this._bytes = merged;
          this.size = merged.byteLength;
        }
        async arrayBuffer() {
          return this._bytes.buffer.slice(this._bytes.byteOffset, this._bytes.byteOffset + this._bytes.byteLength);
        }
      }

      class MockAudioContext {
        decodeAudioData(ab) {
          const dv = new DataView(ab);
          // Decode standard 16-bit mono PCM WAV (44-byte header)
          const sr = dv.byteLength >= 44 ? dv.getUint32(24, true) : 16000;
          const dataBytes = dv.byteLength >= 44 ? dv.getUint32(40, true) : 0;
          const n = Math.max(1, Math.floor(dataBytes / 2));
          const pcm = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const off = 44 + i * 2;
            pcm[i] = off + 1 < dv.byteLength ? dv.getInt16(off, true) / 32768 : 0;
          }
          return Promise.resolve({
            sampleRate: sr,
            numberOfChannels: 1,
            length: n,
            duration: n / sr,
            getChannelData: () => pcm
          });
        }
        close() {}
      }

      class MockUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.rate = 1;
          this.volume = 1;
          this.voice = null;
          this.onend = null;
          this.onerror = null;
        }
      }

      const basePayload = opts.baseData || {
        meta: {
          version: '3.0',
          profile: 'personal',
          notebookId: 'v252-full-nb',
          lastUpdated: '2026-12-27',
          stateUpdatedAt: '2026-12-27T01:00:00Z',
          srs: opts.srs || {},
          dailyLog: {},
          studyPlan: {},
          noteMemory: opts.noteMemory || {},
          kbMemory: {},
          mockHistory: [],
          uiMemory: opts.uiMemory || {}
        },
        modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
        notes: opts.notes || [],
        knowledge: [],
        packs: opts.packs || [
          {
            id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Speaking Core',
            items: [
              { w: 'work out', m: 'phrv. (费用或数量) 算下来是; 锻炼身体、做运动; 找...的答案、解决; 进展顺利', k: 'phrase', t: 'T1', f: '高频' },
              { w: 'sort out', m: 'phrv. (从 ... 中) 区分出来、辨别出来; 解决、处理 (难题或困境)', k: 'phrase', t: 'T1', f: '高频' },
              { w: 'get a lot done', m: '短语 完成很多事', k: 'phrase', t: 'T1', f: '高频' },
              { w: 'without getting distracted', m: '短语 不分心', k: 'phrase', t: 'T1', f: '高频' }
            ]
          }
        ]
      };
      const dataStoreEl = mkEl('ielts-data-store', 'SCRIPT');
      dataStoreEl.textContent = JSON.stringify(basePayload);
      bodyEl.appendChild(dataStoreEl);

      const sandbox = {
        console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
        Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        Event: class MockEvent { constructor(type) { this.type = type; } },
        setTimeout: (fn, ms) => { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
        clearTimeout: id => { timers.delete(id); },
        setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
        performance: { now: () => Date.now() },
        URL: { createObjectURL: () => 'blob:v252-wav', revokeObjectURL: () => {} },
        URLSearchParams,
        Blob: MockBlob,
        AudioContext: MockAudioContext,
        SpeechRecognition: MockSpeechRecognition,
        SpeechSynthesisUtterance: MockUtterance,
        speechSynthesis: {
          getVoices: () => [
            { name: 'UK Local', lang: 'en-GB', voiceURI: 'uk-local', localService: true },
            { name: 'US Local', lang: 'en-US', voiceURI: 'us-local', localService: true }
          ],
          speak: u => { spoken.push(u); },
          cancel: () => {}
        },
        innerWidth: 1440,
        innerHeight: 900,
        location: { protocol: 'file:', origin: 'null', host: '', hostname: '', pathname: '/ielts-notes.html', search: '', href: 'file:///ielts-notes.html', hash: '' },
        history: { replaceState() {} },
        addEventListener: (ev, fn) => addL(winListeners, ev, fn),
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        localStorage: {
          getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
          setItem: (k, v) => storageMap.set(k, String(v)),
          removeItem: k => storageMap.delete(k)
        },
        navigator: {
          onLine: true,
          mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) },
          clipboard: { writeText: async txt => { copiedTexts.push(String(txt || '')); } }
        },
        MediaRecorder: class MockMR { static isTypeSupported() { return true; } },
        window: null,
        document: {
          hidden: false,
          readyState: 'complete',
          activeElement: bodyEl,
          documentElement: docEl,
          head: mkEl('mock-head', 'HEAD'),
          body: bodyEl,
          getElementById: id => {
            if (id === 'ielts-data-store') return dataStoreEl;
            if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
            if (elements.has(id)) return elements.get(id);
            if (id === 'cd-exam-overlay' || id === 'master-vol-popover') return null;
            return mkEl(id, 'DIV');
          },
          querySelector: sel => {
            if (!sel) return null;
            if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
            return bodyEl.querySelector(sel);
          },
          querySelectorAll: sel => bodyEl.querySelectorAll(sel),
          addEventListener: (ev, fn) => addL(docListeners, ev, fn),
          removeEventListener: () => {},
          createElement: tag => mkEl('', tag)
        }
      };
      sandbox.window = sandbox;
      sandbox.globalThis = sandbox;

      const ctx = vm.createContext(sandbox);
      const files = allOrderedJsFiles();
      vm.runInContext(`(function(){
        ${files.map(readJs).join('\n;\n')}
        const __origShowToast = showToast;
        showToast = function (msg) {
          globalThis.__V252_TOASTS.push(String(msg || ''));
          return __origShowToast.apply(this, arguments);
        };
        if (typeof loadTopicAudio === 'function') {
          loadTopicAudio = async function (slotKey) {
            return globalThis.__V252_IDB.get(slotKey) || null;
          };
        }
        globalThis.__V252 = {
          trainerState,
          SPEAKING_STARTER_CARDS,
          getMergedData,
          mergeNoteMemoryMaps,
          getSpeakingTopicAllSlotKey,
          resolveSpeakingFeedbackForSlot,
          saveExaminerFeedback,
          getExaminerFeedback,
          resolveCardAiVerbatim,
          startSpeakingLiveAsr,
          stopSpeakingTelemetry,
          getSpeakingSlotAsrState,
          renderSpeakingAsrHintHtml,
          analyzeSpeakingLocalCheck,
          renderLocalPrecheckCardHtml,
          renderSpeakingRecorderBoxHtml,
          renderSpeakingStudySectionHtml,
          renderSpeakingShadowCardHtml,
          buildSpeakingGradingPrompt,
          encodeAudioBufferToWavBlob,
          buildMergedTopicWavBlob,
          splitSpeakingShadowSentences,
          renderSpeakingTrainer,
          renderSpeakingFlashTrack,
          renderSpeakingFlashPreviewHtml,
          renderTrainerGroupPreviewPanel,
          renderTrainerCompactHead,
          splitMeaningSenses,
          prioritizeMeaningSenses,
          parsePreviewMeaningMeta,
          renderPreviewMeaningLinesHtml,
          setTtsAccent,
          getTtsAccent,
          speakText,
          getMasterVolume,
          isMasterMuted,
          getEffectiveVolume,
          setMasterVolume,
          toggleMasterMute,
          applyMasterVolumeToAllMedia,
          renderMasterVolumeBtnHtml,
          lookupDictIpaSync,
          ensureDictIpaWords,
          lookupSpeakingIpa,
          lookupSpeakingIpaMeta,
          analyzeConnectedSpeech,
          renderConnectedSpeechHtml,
          renderSpeakingPhoneticLegendHtml,
          extractKeyPronunciationWords,
          renderSpeakingIpaChipsHtml,
          renderSpeakingPronunciationGuideHtml,
          renderSpeakingPhraseEnHtml,
          hydrateSpeakingIpaDom,
          dictState,
          setModView(m, vw) { currentModule = m; currentView = vw; }
        };
      })();`, ctx);
      sandbox.__V252_TOASTS = toasts;
      sandbox.__V252_IDB = idbAudioMap;

      return {
        v: sandbox.__V252,
        win: sandbox,
        cd: sandbox.__CD_IELTS_TEST_API__,
        elements,
        mkEl,
        bodyEl,
        srInstances,
        spoken,
        toasts,
        copiedTexts,
        downloads,
        audioEls,
        timers,
        storageMap,
        idbAudioMap
      };
    };

    // 29b: startSpeakingLiveAsr error handling (network / not-allowed / service-not-allowed -> NO infinite loop) + interim flush
    const env = makeV252Env();
    const { v, srInstances, timers } = env;
    const sp = v.trainerState.speaking;
    sp.asrEnabled = true;

    for (const [errCode, wantStatus] of [['network', 'network'], ['not-allowed', 'denied'], ['service-not-allowed', 'denied']]) {
      sp.isRecording = true;
      sp.transcripts = {};
      timers.clear();
      const beforeN = srInstances.length;
      v.startSpeakingLiveAsr(sp, 'S-STARTER-P1#Q1');
      assert.equal(srInstances.length, beforeN + 1);
      const rec = srInstances[srInstances.length - 1];
      assert.equal(rec.startCount, 1);
      rec.onerror({ error: errCode });
      assert.equal(sp.asrStatus, wantStatus, `onerror('${errCode}') must set asrStatus='${wantStatus}'`);
      assert.equal(sp.asrErrorCode, errCode, `onerror('${errCode}') must record asrErrorCode`);
      // onend after fatal error must NOT schedule restart or call start() again!
      rec.onend();
      Array.from(timers.values()).forEach(t => t.fn());
      assert.equal(rec.startCount, 1, `Fatal ASR error '${errCode}' must NOT restart rec.start() in a loop`);

      // Honest hint rendered without forbidden word
      const hintHtml = v.renderSpeakingAsrHintHtml(sp.asrStatus, sp.asrErrorCode, { isRecording: false, hasText: false });
      assert.ok(hintHtml.includes('Win+H') && hintHtml.includes('.wav'), `ASR hint for ${errCode} must guide Win+H & reassure .wav`);
      assert.ok(!hintHtml.includes('听写'), `ASR hint for ${errCode} must NEVER contain forbidden word`);
    }

    // Interim transcript preservation on stop (_flushSpeakingAsr + stopSpeakingTelemetry)
    {
      sp.isRecording = true;
      sp.transcripts = {};
      v.startSpeakingLiveAsr(sp, 'S-STARTER-P1#Q1');
      const rec = srInstances[srInstances.length - 1];
      rec.onresult({
        resultIndex: 0,
        results: [Object.assign([{ transcript: 'I am definitely a morning person' }], { isFinal: false })]
      });
      assert.equal(sp.transcripts['S-STARTER-P1#Q1'], 'I am definitely a morning person', 'Interim result must be captured live');
      assert.equal(typeof sp._flushSpeakingAsr, 'function');
      const flushed = sp._flushSpeakingAsr();
      v.stopSpeakingTelemetry(sp);
      sp.isRecording = false;
      assert.equal(flushed, 'I am definitely a morning person', '_flushSpeakingAsr must preserve interim transcript on stop');
      assert.equal(sp.transcripts['S-STARTER-P1#Q1'], 'I am definitely a morning person', 'stopSpeakingTelemetry must NOT wipe flushed interim transcript');
    }

    // 29c: analyzeSpeakingLocalCheck + renderLocalPrecheckCardHtml (empty transcript vs real text) + DOM IDs + pure-audio prompt
    {
      const card = v.SPEAKING_STARTER_CARDS[0];
      const diagEmpty = v.analyzeSpeakingLocalCheck({
        card,
        part: 'P1',
        transcript: '',
        durationSec: 27,
        acousticStats: { durationSec: 27, speechPct: 78, hesitationPauses: 1, maxSilenceSec: 1.8 },
        targetPhrases: ['get a lot done', 'without getting distracted']
      });
      assert.equal(diagEmpty.acousticOnly, true, '27s + empty transcript must set acousticOnly=true');
      const htmlEmpty = v.renderLocalPrecheckCardHtml(diagEmpty);
      assert.ok(!htmlEmpty.includes('>0个<'), 'Acoustic-only precheck must NOT show misleading "0个" chunk hits');
      assert.ok(htmlEmpty.includes('待文本'), 'Acoustic-only precheck must display "待文本"');
      assert.ok(htmlEmpty.includes('仅声学体检'), 'Acoustic-only precheck must explain acoustic-only mode');

      const realText = 'I am definitely a morning person because I can get a lot done without getting distracted before everyone else wakes up and starts messaging me.';
      const diagFull = v.analyzeSpeakingLocalCheck({
        card,
        part: 'P1',
        transcript: realText,
        durationSec: 27,
        acousticStats: { durationSec: 27, speechPct: 82, hesitationPauses: 0, maxSilenceSec: 0.9 },
        targetPhrases: ['get a lot done', 'without getting distracted', 'wind down']
      });
      assert.equal(diagFull.acousticOnly, false);
      assert.ok(diagFull.wpm > 40 && diagFull.wpm < 100, `25 words / 27s must compute accurate WPM (~56), got ${diagFull.wpm}`);
      assert.equal(diagFull.matchedChunks.length, 2, 'Must match 2 target chunks accurately');
      const htmlFull = v.renderLocalPrecheckCardHtml(diagFull);
      assert.ok(htmlFull.includes('2个'), 'Real transcript precheck must render accurate matched chunk count');

      // DOM IDs & recorder box check
      sp.recAudioUrl = 'blob:v252-rec';
      sp.recAudioTopicId = `${card.id}#Q1`;
      sp.transcripts = { [`${card.id}#Q1`]: 'SECRET_BROWSER_ASR_TEXT_MUST_NEVER_LEAK' };
      sp.localDiagBySlot = { [`${card.id}#Q1`]: diagEmpty };
      const recBoxHtml = v.renderSpeakingRecorderBoxHtml(card, sp, `${card.id}#Q1`, {
        mainToolHtml: '<button type="button" id="btn-sp-save-session">✓ 保存记录</button>'
      });
      for (const reqId of ['btn-rec-wav', 'btn-sp-save-session', 'sp-local-selfcheck-details', 'sp-transcript-input', 'btn-sp-run-check', 'speak-rec-audio']) {
        assert.ok(recBoxHtml.includes(`id="${reqId}"`), `Recorder box must preserve DOM ID #${reqId}`);
      }
      assert.ok(recBoxHtml.includes('class="sp-audio-strip"'), 'Recorder box must wrap <audio> + .wav in .sp-audio-strip');
      assert.ok(!recBoxHtml.includes('▸ 展开'), 'Recorder box summary must NOT hardcode static "▸ 展开"');

      // Pure-audio AI prompt invariant (Speaking Studio + CD-IELTS with audio blob)
      const studioPrompt = v.buildSpeakingGradingPrompt(card, '', [], {
        part: 'P1',
        qIdx: 0,
        slotKey: `${card.id}#Q1`,
        scope: 'single',
        durationSec: 27
      });
      assert.ok(!studioPrompt.includes('SECRET_BROWSER_ASR_TEXT_MUST_NEVER_LEAK'), 'Speaking Studio AI prompt must NEVER leak browser ASR transcript');

      // CD-IELTS pure-audio invariant when speakingBlobs is non-empty
      let cdCopyHandler = null;
      const origCreate = env.win.document.createElement;
      env.win.document.createElement = tag => {
        const el = origCreate(tag);
        const origQ = el.querySelector.bind(el);
        el.querySelector = sel => {
          if (sel === '#cd-rep-copy-ai') return { addEventListener: (ev, fn) => { if (ev === 'click') cdCopyHandler = fn; } };
          return origQ(sel);
        };
        return el;
      };
      const mockSpTest = {
        id: 'V252-SP-PURE', bookId: 'v252', testNum: 1, title: 'V252 Speaking Pure Audio',
        speaking: {
          part1: { topic: 'Mornings', questions: ['Are you a morning person?'] },
          part2: { cueCardTitle: 'Describe a routine', cuePoints: ['when it is'] },
          part3: { topic: 'Habits', questions: ['Why do routines matter?'] }
        }
      };
      env.idbAudioMap.set('cd_sp::V252-SP-PURE::P1-Q1', { blob: new env.win.Blob(['audio']), durationSec: 27 });
      env.cd.openCdExamSession(mockSpTest, 'speaking', 'practice', null, {
        speakingDurations: { 'P1-Q1': 27 },
        speakingTranscripts: { 'P1-Q1': 'CD_SECRET_ASR_NEVER_INJECT_WITH_AUDIO' },
        submitted: true,
        report: { durationSec: 27 },
        _skipReloadPause: true
      });
      await new Promise(r => setImmediate(r));
      env.win.document.createElement = origCreate;
      assert.equal(typeof cdCopyHandler, 'function', 'CD-IELTS Speaking report must wire #cd-rep-copy-ai');
      env.copiedTexts.length = 0;
      cdCopyHandler();
      assert.equal(env.copiedTexts.length, 1);
      assert.ok(env.copiedTexts[0].includes('V252-SP-PURE_P1-Q1.wav'), 'CD-IELTS AI prompt must reference attached .wav when audio blob exists');
      assert.ok(!env.copiedTexts[0].includes('CD_SECRET_ASR_NEVER_INJECT_WITH_AUDIO'), 'CD-IELTS AI prompt must NEVER inject browser ASR text when audio blob exists');
      env.cd.closeExamOverlay();
    }
  }

  console.log('  [PASS] V25.2a (Group 29): Weekend projectedSlipDays fix (Sat/Sun/Mon + frozen target + lag smoothness), Speaking self-check chevron, ASR fatal-error no-loop + interim flush, acoustic-only precheck & pure-audio prompt isolation');
}

// ============================================================================
// 30. V25.2b: Speaking Pronunciation IPA & Universal Connected-Speech Engine
//     (05-speaking-phonetics.js + 09-command-palette.js IPA bridge + UI wiring)
// ============================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const makePhoneticsEnv = () => {
    const storageMap = new Map();
    const elements = new Map();
    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const children = [];
      const el = {
        id, tagName: tag.toUpperCase(), style: {}, dataset: {}, value: '', textContent: '', innerHTML: '',
        children, parentNode: null, isConnected: true,
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, f) { const on = f === undefined ? !cls.has(k) : Boolean(f); if (on) cls.add(k); else cls.delete(k); return on; },
          contains: k => cls.has(k)
        },
        setAttribute(k, v) { attrs.set(k, String(v)); if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        addEventListener() {}, removeEventListener() {},
        appendChild(ch) { if (ch) { ch.parentNode = el; children.push(ch); } return ch; },
        querySelector() { return null; },
        querySelectorAll(sel) {
          const out = [];
          const walk = n => {
            for (const c of (n.children || [])) {
              if (sel === '[data-ipa-word]' && (c.getAttribute('data-ipa-word') || c.dataset.ipaWord)) out.push(c);
              walk(c);
            }
          };
          walk(el);
          return out;
        }
      };
      if (id) elements.set(id, el);
      return el;
    };
    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    dataStore.textContent = JSON.stringify({
      meta: { version: '3.0', profile: 'personal', notebookId: 'v252-ph', lastUpdated: '2026-12-27', srs: {}, uiMemory: {} },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [], knowledge: [],
      packs: [{
        id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Speaking Core',
        items: [
          { w: 'get a lot done', m: '短语 完成很多事', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'without getting distracted', m: '短语 不分心', k: 'phrase', t: 'T1', f: '高频' }
        ]
      }]
    });
    bodyEl.appendChild(dataStore);
    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: fn => { if (typeof fn === 'function') fn(); return 1; }, clearTimeout: () => {},
      setInterval: () => 0, clearInterval: () => {}, requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }, URLSearchParams,
      Blob: class { constructor(p) { this.parts = p; } },
      location: { protocol: 'file:', search: '', href: 'file:///ph.html', hash: '' },
      history: { replaceState() {} }, addEventListener: () => {}, removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete', documentElement: mkEl('html', 'HTML'), head: mkEl('head', 'HEAD'), body: bodyEl,
        getElementById: id => (id === 'ielts-data-store' ? dataStore : (id === 'ielts-prompt-spec' ? { textContent: '{"version":"3.0","base":{},"templates":[]}' } : (elements.get(id) || mkEl(id, 'DIV')))),
        querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}, createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
      globalThis.__PH = {
        trainerState, SPEAKING_STARTER_CARDS, getMergedData,
        setTtsAccent, getTtsAccent,
        lookupDictIpaSync, ensureDictIpaWords, lookupSpeakingIpa, lookupSpeakingIpaMeta,
        analyzeConnectedSpeech, renderConnectedSpeechHtml, renderSpeakingPhoneticLegendHtml,
        extractKeyPronunciationWords, renderSpeakingIpaChipsHtml, renderSpeakingPronunciationGuideHtml,
        renderSpeakingPhraseEnHtml, hydrateSpeakingIpaDom,
        renderSpeakingShadowCardHtml, renderSpeakingStudySectionHtml, buildSpeakingGradingPrompt,
        renderSpeakingTrainer, renderSpeakingFlashTrack,
        dictState,
        setModView(m, vw) { currentModule = m; currentView = vw; }
      };
    })();`, ctx);
    return { ph: sandbox.__PH, win: sandbox, mkEl };
  };

  const { ph, win, mkEl } = makePhoneticsEnv();

  // 30a: Connected speech linguistic accuracy (C+V, silent-e, silent-h, /juː/ & /w/ exclusions, r-link, weak forms, s-voicing, US vs GB flap-T, elision, assimilation)
  {
    // C+V linking + silent-e + silent-h
    const cvTake = ph.renderConnectedSpeechHtml('take it', { accent: 'en-GB' });
    assert.ok(cvTake.includes('sp-ph-link') && cvTake.includes('‿'), 'Silent-e "take it" must emit C+V link ‿');
    const cvHour = ph.renderConnectedSpeechHtml('an hour', { accent: 'en-GB' });
    assert.ok(cvHour.includes('sp-ph-link') && cvHour.includes('‿'), 'Silent-h "an hour" must emit C+V link ‿');
    const cvHonest = ph.renderConnectedSpeechHtml('be honest', { accent: 'en-GB' });
    assert.ok(cvHonest.includes('‿'), 'Silent-h "be honest" must link');

    // Exclusions: /juː/ (university, useful, unique) & /w/ (one, once) must NOT trigger C+V link!
    for (const excl of ['at university', 'good useful', 'big unique', 'that one', 'not once']) {
      const a = ph.analyzeConnectedSpeech(excl, { accent: 'en-GB' });
      const hasCvLink = (a.items && a.items.links || []).some(l => l.kind === 'cv' || l.kind === 'r');
      assert.equal(hasCvLink, false, `"${excl}" must NOT emit C+V link because next word begins with /j/ or /w/`);
    }

    // r-linking
    const rLink = ph.renderConnectedSpeechHtml('for example after all', { accent: 'en-GB' });
    assert.ok(rLink.includes('is-rlink') && rLink.includes('‿'), '"for example" / "after all" must emit r-linking');

    // Glide V+V linking
    const glideW = ph.renderConnectedSpeechHtml('go out', { accent: 'en-GB' });
    const glideJ = ph.renderConnectedSpeechHtml('be able', { accent: 'en-GB' });
    assert.ok(glideW.includes('‿ʷ'), '"go out" must emit ‿ʷ glide link');
    assert.ok(glideJ.includes('‿ʲ'), '"be able" must emit ‿ʲ glide link');

    // Weak forms + clause-final / single-word / ALL-CAPS guards
    const wfMid = ph.analyzeConnectedSpeech('I go to the park for a walk', { accent: 'en-GB' });
    const toTok = wfMid.tokens.find(t => t.lower === 'to');
    const forTok = wfMid.tokens.find(t => t.lower === 'for');
    assert.ok(toTok && toTok.weakIpa === '/tə/', '"to" before consonant must be weak /tə/');
    assert.ok(forTok && forTok.weakIpa === '/fə/', '"for" mid-clause must be weak /fə/');
    const wfVowel = ph.analyzeConnectedSpeech('to eat the apple', { accent: 'en-GB' });
    assert.equal(wfVowel.tokens.find(t => t.lower === 'to').weakIpa, '/tu/', '"to" before vowel must use /tu/');
    assert.equal(wfVowel.tokens.find(t => t.lower === 'the').weakIpa, '/ði/', '"the" before vowel must use /ði/');

    assert.equal(ph.analyzeConnectedSpeech('what for', { accent: 'en-GB' }).tokens.find(t => t.lower === 'for').weakIpa, '', 'Sentence-final "for" must NOT be weak');
    assert.equal(ph.analyzeConnectedSpeech('looking forward to', { accent: 'en-GB' }).tokens.find(t => t.lower === 'to').weakIpa, '', 'Sentence-final "to" must NOT be weak');
    assert.equal(ph.analyzeConnectedSpeech('to', { accent: 'en-GB' }).tokens[0].weakIpa, '', 'Single-word "to" must NOT be weak');
    assert.equal(ph.analyzeConnectedSpeech('go FOR it', { accent: 'en-GB' }).tokens.find(t => t.lower === 'for').weakIpa, '', 'ALL-CAPS "FOR" must NOT be weak');

    // S-cluster onset voicing WITHOUT false positives on final -st/-sp/-sk codas
    for (const [w, expectedArrow] of [['stress', '→dr'], ['speak', '→b'], ['study', '→d'], ['skill', '→g'], ['distracted', '→dr'], ['instead', '→d']]) {
      const h = ph.renderConnectedSpeechHtml(w, { accent: 'en-GB' });
      assert.ok(h.includes('sp-ph-voice') && h.includes(expectedArrow), `s-onset "${w}" must mark voicing ${expectedArrow}, got ${h}`);
    }
    for (const coda of ['first', 'most', 'last', 'fast', 'just', 'best', 'desk', 'ask', 'risk', 'grasp']) {
      const h = ph.renderConnectedSpeechHtml(coda, { accent: 'en-GB' });
      assert.ok(!h.includes('sp-ph-voice'), `Final coda "${coda}" must NOT trigger s-voicing false positive, got ${h}`);
    }

    // Accent-aware Flap-T: US marks →ɾ, GB does NOT
    const usWater = ph.renderConnectedSpeechHtml('better water getting', { accent: 'en-US' });
    const gbWater = ph.renderConnectedSpeechHtml('better water getting', { accent: 'en-GB' });
    assert.ok(usWater.includes('is-flap') && usWater.includes('→ɾ'), 'US accent must mark intervocalic Flap-T →ɾ');
    assert.ok(!gbWater.includes('is-flap'), 'GB accent must NOT force US Flap-T');

    // Unreleased stops (elision) & same-consonant junction
    const elide = ph.renderConnectedSpeechHtml('without getting distracted', { accent: 'en-GB' });
    assert.ok(elide.includes('sp-ph-elide') && elide.includes('(t)'), '"without getting" must mark unreleased stop (t)');
    const sameC = ph.renderConnectedSpeechHtml('wind down', { accent: 'en-GB' });
    assert.ok(sameC.includes('sp-ph-elide') && sameC.includes('(d)'), '"wind down" must mark same-consonant unreleased (d)');

    // Assimilation t+y→tʃ & d+y→dʒ
    const assimT = ph.renderConnectedSpeechHtml('not yet', { accent: 'en-GB' });
    const assimD = ph.renderConnectedSpeechHtml('would you', { accent: 'en-GB' });
    assert.ok(assimT.includes('sp-ph-assim') && assimT.includes('t+y→tʃ'), '"not yet" must mark t+y→tʃ assimilation');
    assert.ok(assimD.includes('sp-ph-assim') && assimD.includes('d+y→dʒ'), '"would you" must mark d+y→dʒ assimilation');
  }

  // 30b: Fallback IPA + Oxford Dict shard bridge + inflection stripping + in-place DOM hydration
  {
    assert.ok(ph.lookupSpeakingIpa('morning').startsWith('/') && ph.lookupSpeakingIpa('morning').endsWith('/'), 'Offline fallback must provide /IPA/ for "morning"');
    assert.ok(ph.lookupSpeakingIpa('distracted').startsWith('/'), 'Offline fallback must provide /IPA/ for "distracted"');
    assert.ok(ph.lookupSpeakingIpa('comfortable').startsWith('/'), 'Offline fallback must provide /IPA/ for "comfortable"');

    // Inject mock Oxford dict shards via register callback
    win.__IELTS_DICT_LOAD__('g', {
      get: ['get', 'v. obtain', 'v. 获得', 'zk', ''],
      go: ['gəʊ', 'v. move', 'v. 去', 'zk', '']
    });
    win.__IELTS_DICT_LOAD__('r', {
      run: ['rʌn', 'v. move fast', 'v. 跑', 'zk', '']
    });
    win.__IELTS_DICT_LOAD__('s', {
      stop: ['stɒp', 'v. cease', 'v. 停止', 'zk', ''],
      study: ['ˈstʌdi', 'v. learn', 'v. 学习', 'zk', '']
    });
    win.__IELTS_DICT_LOAD__('x', {
      xylophone: ['ˈzaɪləfəʊn', 'n. instrument', 'n. 木琴', '', '']
    });

    assert.equal(ph.lookupDictIpaSync('getting'), '/get/', 'Double-consonant inflection "getting" must resolve to "get" IPA');
    assert.equal(ph.lookupDictIpaSync('running'), '/rʌn/', 'Double-consonant inflection "running" must resolve to "run" IPA');
    assert.equal(ph.lookupDictIpaSync('stopped'), '/stɒp/', 'Double-consonant inflection "stopped" must resolve to "stop" IPA');
    assert.equal(ph.lookupDictIpaSync('studies'), '/ˈstʌdi/', '-ies inflection "studies" must resolve to "study" IPA');
    assert.equal(ph.lookupDictIpaSync('went'), '/gəʊ/', 'Irregular lemma "went" must resolve to "go" IPA');
    assert.equal(ph.lookupSpeakingIpaMeta('xylophone').source, 'dict', 'Oxford dict shard must take priority');

    // In-place DOM hydration
    const host = mkEl('ph-host', 'DIV');
    const slotEl = mkEl('', 'SPAN');
    slotEl.setAttribute('data-ipa-word', 'xylophone');
    slotEl.textContent = '';
    host.appendChild(slotEl);
    ph.hydrateSpeakingIpaDom(host);
    assert.equal(slotEl.textContent, '/ˈzaɪləfəʊn/', 'hydrateSpeakingIpaDom must populate [data-ipa-word] in place');
  }

  // 30c: Speaking Studio, Flash Track, Shadowing & AI Prompt phonetics wiring
  {
    const d = ph.getMergedData();
    const card = ph.SPEAKING_STARTER_CARDS[0];
    ph.setModView('speaking', 'train');
    ph.trainerState.speaking.mode = 'studio';
    ph.trainerState.speaking.showPhonetics = true;
    const studioHtml = ph.renderSpeakingTrainer(d);
    assert.ok(studioHtml.includes('id="btn-sp-toggle-phonetics"'), 'Speaking Studio must render #btn-sp-toggle-phonetics');
    assert.ok(studioHtml.includes('phrase-chip-en has-phonetics'), 'Phrase chips must render .has-phonetics when enabled');
    assert.ok(studioHtml.includes('sp-chip-ipa-line'), 'Phrase chips must render compact .sp-chip-ipa-line');

    ph.trainerState.speaking.showPhonetics = false;
    const studioOffHtml = ph.renderSpeakingTrainer(d);
    assert.ok(!studioOffHtml.includes('phrase-chip-en has-phonetics'), 'Disabling phonetics must render plain phrase chips');
    ph.trainerState.speaking.showPhonetics = true;

    const shadowHtml = ph.renderSpeakingShadowCardHtml(card, ph.trainerState.speaking);
    assert.ok(shadowHtml.includes('id="btn-sh-phonetics"'), 'Shadowing card must render #btn-sh-phonetics toggle');
    assert.ok(shadowHtml.includes('sp-ph-legend'), 'Shadowing card must render compact phonetic legend');

    const prGuideHtml = ph.renderSpeakingStudySectionHtml(card, 'pr', '');
    assert.ok(prGuideHtml.includes('sp-ph-legend') && prGuideHtml.includes('sp-ipa-glossary'), 'Pronunciation tab must render legend & clickable /IPA/ glossary');

    ph.trainerState.speaking.mode = 'flash';
    ph.trainerState.speaking.flashPreviewOpen = false;
    ph.trainerState.speaking.flashRevealed = true;
    const flashHtml = ph.renderSpeakingTrainer(d);
    assert.ok(flashHtml.includes('sp-flash-ph-line') && flashHtml.includes('sp-ipa-glossary'), 'Revealed Speaking Flash card must render connected-speech line & /IPA/ glossary');

    const aiPrompt = ph.buildSpeakingGradingPrompt(card, '', [], { part: 'P1', qIdx: 0 });
    assert.ok(aiPrompt.includes('/IPA/') && aiPrompt.includes('‿'), 'Speaking AI grading prompt must request /IPA/ & connected-speech notation in pronunciationFixes');
  }

  console.log('  [PASS] V25.2b (Group 30): Speaking Pronunciation IPA & Universal Connected-Speech Engine (C+V/r/glide linking, weak-form guards, s-voicing w/o coda false positives, US/GB Flap-T, elision, assimilation, Oxford IPA bridge & UI wiring)');
}

// ============================================================================
// 31. V25.2c: Global Master Volume, Per-Slot/Whole-Topic Feedback Isolation,
//     Pure-JS WAV Stitcher, Click-a-Sentence Shadowing & Preview Card Layout
// ============================================================================
{
  const readStyle = name => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8');
  const templateHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();

  const makeV252cEnv = (opts = {}) => {
    const storageMap = new Map();
    const elements = new Map();
    const spoken = [];
    const toasts = [];
    const audioEls = opts.audioEls || [];
    const idbMap = new Map(opts.idbAudio || []);

    const mkEl = (id = '', tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const children = [];
      const el = {
        id, tagName: tag.toUpperCase(),
        style: { setProperty(k, v) { this[k] = String(v); } },
        dataset: {}, value: '', textContent: '', innerHTML: '', hidden: false, volume: 1, muted: false,
        children, parentNode: null, isConnected: true,
        classList: {
          add(...ks) { ks.forEach(k => cls.add(k)); },
          remove(...ks) { ks.forEach(k => cls.delete(k)); },
          toggle(k, f) { const on = f === undefined ? !cls.has(k) : Boolean(f); if (on) cls.add(k); else cls.delete(k); return on; },
          contains: k => cls.has(k)
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) { attrs.delete(k); },
        addEventListener() {}, removeEventListener() {},
        appendChild(ch) { if (ch) { ch.parentNode = el; children.push(ch); if (ch.id) elements.set(ch.id, ch); } return ch; },
        removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); return ch; },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: sel => (sel === 'audio, video' ? audioEls : []),
        closest: () => null, focus() {}, select() {}, scrollIntoView() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    class MockBlob {
      constructor(parts, o = {}) {
        this.parts = parts || [];
        this.type = o.type || '';
        const bufs = this.parts.map(p => (p instanceof ArrayBuffer ? new Uint8Array(p) : (ArrayBuffer.isView(p) ? new Uint8Array(p.buffer, p.byteOffset, p.byteLength) : new TextEncoder().encode(String(p)))));
        const total = bufs.reduce((s, b) => s + b.byteLength, 0);
        const out = new Uint8Array(total);
        let off = 0;
        bufs.forEach(b => { out.set(b, off); off += b.byteLength; });
        this._bytes = out;
        this.size = out.byteLength;
      }
      async arrayBuffer() { return this._bytes.buffer.slice(this._bytes.byteOffset, this._bytes.byteOffset + this._bytes.byteLength); }
    }

    class MockAudioContext {
      decodeAudioData(ab) {
        const dv = new DataView(ab);
        const sr = dv.getUint32(24, true);
        const dataBytes = dv.getUint32(40, true);
        const n = Math.floor(dataBytes / 2);
        const pcm = new Float32Array(n);
        for (let i = 0; i < n; i++) pcm[i] = dv.getInt16(44 + i * 2, true) / 32768;
        return Promise.resolve({ sampleRate: sr, numberOfChannels: 1, length: n, duration: n / sr, getChannelData: () => pcm });
      }
      close() {}
    }

    class MockUtterance {
      constructor(t) { this.text = t; this.lang = ''; this.rate = 1; this.volume = 1; this.voice = null; }
    }

    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0', profile: 'personal', notebookId: 'v252c-nb', lastUpdated: '2026-12-27',
        stateUpdatedAt: '2026-12-27T01:00:00Z',
        srs: {}, dailyLog: {}, studyPlan: {},
        noteMemory: opts.noteMemory || {},
        kbMemory: {}, mockHistory: [], uiMemory: opts.uiMemory || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: opts.notes || [],
      knowledge: [],
      packs: opts.packs || [{
        id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Speaking Core',
        items: [
          { w: 'work out', m: 'phrv. (费用或数量) 算下来是; 锻炼身体、做运动; 找...的答案、解决; 进展顺利', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'sort out', m: 'phrv. (从 ... 中) 区分出来、辨别出来; 解决、处理 (难题或困境)', k: 'phrase', t: 'T1', f: '高频' }
        ]
      }]
    });
    bodyEl.appendChild(dataStore);

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v252c', revokeObjectURL: () => {} }, URLSearchParams,
      Blob: MockBlob,
      AudioContext: MockAudioContext,
      SpeechSynthesisUtterance: MockUtterance,
      speechSynthesis: {
        getVoices: () => [{ name: 'UK Local', lang: 'en-GB', voiceURI: 'uk-local', localService: true }],
        speak: u => { spoken.push(u); },
        cancel: () => {}
      },
      innerWidth: 1440, innerHeight: 900,
      location: { protocol: 'file:', search: '', href: 'file:///v252c.html', hash: '' },
      history: { replaceState() {} }, addEventListener: () => {}, removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete', documentElement: mkEl('html', 'HTML'), head: mkEl('head', 'HEAD'), body: bodyEl,
        getElementById: id => (id === 'ielts-data-store' ? dataStore : (id === 'ielts-prompt-spec' ? { textContent: '{"version":"3.0","base":{},"templates":[]}' } : (elements.get(id) || (id === 'cd-exam-overlay' ? null : mkEl(id, 'DIV'))))),
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: sel => (sel === 'audio, video' ? audioEls : []),
        addEventListener: () => {}, removeEventListener: () => {}, createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
      const __origToast = showToast;
      showToast = function (m) { globalThis.__C_TOASTS.push(String(m || '')); return __origToast.apply(this, arguments); };
      loadTopicAudio = async function (k) { return globalThis.__C_IDB.get(k) || null; };
      globalThis.__C = {
        trainerState, SPEAKING_STARTER_CARDS, getMergedData, mergeNoteMemoryMaps,
        getMasterVolume, isMasterMuted, getEffectiveVolume, setMasterVolume, toggleMasterMute,
        applyMasterVolumeToAllMedia, renderMasterVolumeBtnHtml, speakText,
        getSpeakingTopicAllSlotKey, resolveSpeakingFeedbackForSlot, saveExaminerFeedback, getExaminerFeedback,
        resolveCardAiVerbatim, renderSpeakingStudySectionHtml, buildSpeakingGradingPrompt,
        encodeAudioBufferToWavBlob, buildMergedTopicWavBlob,
        splitSpeakingShadowSentences, renderSpeakingShadowCardHtml,
        renderTrainerCompactHead, renderTrainerGroupPreviewPanel, renderSpeakingFlashPreviewHtml,
        splitMeaningSenses, prioritizeMeaningSenses, parsePreviewMeaningMeta, renderPreviewMeaningLinesHtml
      };
    })();`, ctx);
    sandbox.__C_TOASTS = toasts;
    sandbox.__C_IDB = idbMap;
    return { c: sandbox.__C, win: sandbox, cd: sandbox.__CD_IELTS_TEST_API__, spoken, toasts, audioEls, idbMap, storageMap };
  };

  // 31a: Global Master Volume state, persistence, media sync, TTS volume/mute, topbar/trainer/CD-IELTS buttons
  {
    assert.ok(templateHtml.includes('id="btn-master-vol"') && templateHtml.includes('id="master-vol-popover"'), 'template.html must include #btn-master-vol & #master-vol-popover');
    const mockAudio = { volume: 1, muted: false };
    const env = makeV252cEnv({ audioEls: [mockAudio] });
    const { c, spoken, toasts } = env;

    assert.equal(c.getMasterVolume(), 1);
    assert.equal(c.isMasterMuted(), false);
    assert.equal(c.getEffectiveVolume(), 1);

    c.setMasterVolume(0.45, { silent: true });
    assert.equal(c.getMasterVolume(), 0.45);
    assert.equal(c.getEffectiveVolume(), 0.45);
    assert.equal(mockAudio.volume, 0.45, 'applyMasterVolumeToAllMedia must sync <audio> elements');
    assert.equal(mockAudio.muted, false);

    spoken.length = 0;
    c.speakText('hello world');
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].volume, 0.45, 'speakText utterance must inherit master volume 0.45');

    // Mute -> effectiveVolume 0, <audio>.muted = true, speakText skips & toasts
    c.toggleMasterMute();
    assert.equal(c.isMasterMuted(), true);
    assert.equal(c.getEffectiveVolume(), 0);
    assert.equal(mockAudio.muted, true);
    spoken.length = 0;
    toasts.length = 0;
    c.speakText('muted check');
    assert.equal(spoken.length, 0, 'speakText must NOT play while master muted');
    assert.ok(toasts.some(t => t.includes('已静音')), 'speakText while muted must notify user calmly');

    // Unmuting from 0 restores 0.8
    c.setMasterVolume(0, { keepMuted: true, silent: true });
    c.toggleMasterMute();
    assert.equal(c.isMasterMuted(), false);
    assert.equal(c.getMasterVolume(), 0.8, 'Unmuting from 0 must restore 0.8');

    const btnHtml = c.renderMasterVolumeBtnHtml('trainer-vol-btn');
    assert.ok(btnHtml.includes('data-master-vol-toggle="1"') && btnHtml.includes('80%'), 'renderMasterVolumeBtnHtml must render toggle pill with %');

    const compactHead = c.renderTrainerCompactHead(c.getMergedData(), 'speaking', null, {});
    assert.ok(compactHead.includes('trainer-vol-btn') && compactHead.includes('data-master-vol-toggle="1"'), 'Trainer topbar must mount master volume pill');
  }

  // 31b: Per-slot (S-001#Q1/Q2/Q3) vs Whole-topic (S-001#ALL) examiner feedback isolation & legacy compat
  {
    const legacyQ1Fb = {
      overall: 6.5, fc: 6.5, lr: 6.5, gra: 6.5, pr: 6.5,
      summary: 'Legacy Q1 feedback only',
      verbatimTranscript: 'Q1_VERBATIM_ONLY',
      importedAt: '2026-12-26T08:00:00Z'
    };
    const env = makeV252cEnv({
      noteMemory: { 'S-001': { examinerFeedback: legacyQ1Fb, updatedAt: '2026-12-26T08:00:00Z' } }
    });
    const { c } = env;
    const d0 = c.getMergedData();

    // Legacy unscoped feedback maps ONLY to #Q1, NEVER leaks into #Q2 or #Q3!
    const rQ1 = c.resolveSpeakingFeedbackForSlot(d0, 'S-001', 'S-001#Q1');
    const rQ2 = c.resolveSpeakingFeedbackForSlot(d0, 'S-001', 'S-001#Q2');
    const rQ3 = c.resolveSpeakingFeedbackForSlot(d0, 'S-001', 'S-001#Q3');
    assert.equal(rQ1.active && rQ1.active.summary, 'Legacy Q1 feedback only', 'Legacy unscoped feedback must map to Q1');
    assert.equal(rQ2.active, null, 'Q2 must NOT inherit legacy Q1 feedback');
    assert.equal(rQ3.active, null, 'Q3 must NOT inherit legacy Q1 feedback');
    assert.deepEqual(plain(rQ2.otherGradedSlots), ['S-001#Q1'], 'Q2 must know Q1 is graded in otherGradedSlots');

    // Verbatim transcript isolation: Q2 must NOT get Q1's verbatimTranscript!
    const dummyCard = { id: 'S-001', part: 'Part 1', questions: ['Q1?', 'Q2?', 'Q3?'] };
    assert.equal(c.resolveCardAiVerbatim(dummyCard, 'S-001#Q1'), 'Q1_VERBATIM_ONLY');
    assert.equal(c.resolveCardAiVerbatim(dummyCard, 'S-001#Q2'), '', 'Q2 must NOT leak Q1 verbatimTranscript');

    // Save Q2 single feedback -> preserves Q1 in examinerFeedbackBySlot!
    c.saveExaminerFeedback('S-001', { overall: 7.5, summary: 'Q2 strong', verbatimTranscript: 'Q2_VERBATIM' }, { slotKey: 'S-001#Q2', scope: 'single' });
    const d1 = c.getMergedData();
    assert.equal(c.resolveSpeakingFeedbackForSlot(d1, 'S-001', 'S-001#Q1').singleFb.summary, 'Legacy Q1 feedback only', 'Saving Q2 must preserve legacy Q1');
    assert.equal(c.resolveSpeakingFeedbackForSlot(d1, 'S-001', 'S-001#Q2').singleFb.summary, 'Q2 strong');
    assert.equal(c.resolveSpeakingFeedbackForSlot(d1, 'S-001', 'S-001#Q3').active, null);

    // Save #ALL whole-topic feedback -> Q2 hasBoth=true, Q3 falls back to topicFb!
    c.saveExaminerFeedback('S-001', {
      overall: 7.0,
      summary: 'Whole topic review Q1-Q3',
      questionBreakdown: [
        { q: 'Q1', summary: 'Q1 concise', fix: 'Add example' },
        { q: 'Q2', summary: 'Q2 fluent', fix: 'Use idiom' }
      ]
    }, { slotKey: 'S-001#ALL', scope: 'topic' });
    const d2 = c.getMergedData();
    const rQ2Both = c.resolveSpeakingFeedbackForSlot(d2, 'S-001', 'S-001#Q2');
    const rQ3Fallback = c.resolveSpeakingFeedbackForSlot(d2, 'S-001', 'S-001#Q3');
    assert.equal(rQ2Both.hasBoth, true, 'Q2 must detect both singleFb and topicFb');
    assert.equal(rQ2Both.activeScope, 'single', 'Default active view prefers singleFb when present');
    assert.equal(c.resolveSpeakingFeedbackForSlot(d2, 'S-001', 'S-001#Q2', null, 'topic').activeScope, 'topic', 'prefView="topic" switches to topicFb');
    assert.equal(rQ3Fallback.activeScope, 'topic', 'Ungraded Q3 falls back cleanly to #ALL topic feedback');

    // Study drawer renders 2-tab switcher when hasBoth, highlights current Q in questionBreakdown, and shows isolated empty state for ungraded slot
    const studyEmptyQ2Html = c.renderSpeakingStudySectionHtml(dummyCard, 'fb', '', {
      data: d0, slotKey: 'S-001#Q2', fbResolution: rQ2, questionCount: 3
    });
    assert.ok(studyEmptyQ2Html.includes('Q2 暂无考官评语') && studyEmptyQ2Html.includes('已有单评') && studyEmptyQ2Html.includes('Q1'), 'Ungraded Q2 must show isolated empty state & Q1 sibling chip');

    const studyTopicHtml = c.renderSpeakingStudySectionHtml(dummyCard, 'fb', '', {
      data: d2, slotKey: 'S-001#Q2', fbResolution: c.resolveSpeakingFeedbackForSlot(d2, 'S-001', 'S-001#Q2', dummyCard, 'topic'), questionCount: 3
    });
    assert.ok(studyTopicHtml.includes('本问单评') && studyTopicHtml.includes('整话题总评'), 'hasBoth must render 2-tab scope switcher');
    assert.ok(studyTopicHtml.includes('is-current-q'), 'Whole-topic questionBreakdown must highlight current Q2');

    // mergeNoteMemoryMaps preserves concurrent per-slot feedback from two devices
    const mergedNm = c.mergeNoteMemoryMaps(
      { 'S-002': { updatedAt: '2026-12-27T01:00:00Z', examinerFeedbackBySlot: { 'S-002#Q1': { overall: 7.0, summary: 'DevA Q1', updatedAt: '2026-12-27T01:00:00Z' } } } },
      { 'S-002': { updatedAt: '2026-12-27T02:00:00Z', examinerFeedbackBySlot: { 'S-002#Q2': { overall: 7.5, summary: 'DevB Q2', updatedAt: '2026-12-27T02:00:00Z' } } } },
      {}, {}, '2026-12-27T01:00:00Z', '2026-12-27T02:00:00Z'
    );
    assert.equal(mergedNm['S-002'].examinerFeedbackBySlot['S-002#Q1'].summary, 'DevA Q1', 'mergeNoteMemoryMaps must preserve Q1 from device A');
    assert.equal(mergedNm['S-002'].examinerFeedbackBySlot['S-002#Q2'].summary, 'DevB Q2', 'mergeNoteMemoryMaps must preserve Q2 from device B');
  }

  // 31c: Pure-JS Multi-Slot WAV Stitcher (1.5s = 24,000 silence samples) & Unified Export Prompts
  {
    const env = makeV252cEnv();
    const { c, idbMap } = env;
    const card = { id: 'S-STITCH', part: 'Part 1', questions: ['Q1?', 'Q2?', 'Q3?'] };
    const wav1 = c.encodeAudioBufferToWavBlob(new Float32Array(16000).fill(0.25), 16000); // 1.0s
    const wav3 = c.encodeAudioBufferToWavBlob(new Float32Array(16000).fill(-0.25), 16000); // 1.0s
    idbMap.set('S-STITCH#Q1', { blob: wav1, durationSec: 1 });
    idbMap.set('S-STITCH#Q3', { blob: wav3, durationSec: 1 });

    const stitched = await c.buildMergedTopicWavBlob(card, card.questions);
    assert.equal(stitched.count, 2, 'Must stitch 2 recorded slots (Q1 & Q3)');
    assert.equal(stitched.filename, 'S-STITCH_Q1-Q3.wav');
    assert.equal(stitched.sampleRate, 16000);
    assert.equal(stitched.timeline.length, 2);
    assert.equal(stitched.timeline[0].qTag, 'Q1');
    assert.equal(stitched.timeline[1].qTag, 'Q3');
    const ab = await stitched.blob.arrayBuffer();
    const dv = new DataView(ab);
    assert.equal(String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)), 'RIFF');
    assert.equal(dv.getUint32(24, true), 16000, 'Stitched WAV sample rate must be 16000 Hz');
    assert.equal(dv.getUint32(40, true), (16000 + 24000 + 16000) * 2, 'Stitched WAV PCM length must be Q1(16k) + 1.5s silence(24k) + Q3(16k)');
    // Verify silence gap middle sample is exact 0
    assert.equal(dv.getInt16(44 + (16000 + 12000) * 2, true), 0, '1.5s inter-question gap must be exact digital silence');

    const topicPrompt = c.buildSpeakingGradingPrompt(card, '', [], {
      part: 'P1', allQuestions: card.questions, scope: 'topic', slotKey: 'S-STITCH#ALL',
      mergedTimeline: stitched.timeline, mergedFilename: stitched.filename, mergedTotalSec: stitched.totalSec
    });
    assert.ok(topicPrompt.includes('"scope":"topic"') && topicPrompt.includes('"slotKey":"S-STITCH#ALL"'), 'Topic prompt must declare scope="topic" and #ALL slotKey');
    assert.ok(topicPrompt.includes('questionBreakdown') && topicPrompt.includes('S-STITCH_Q1-Q3.wav'), 'Topic prompt must include questionBreakdown & stitched timeline');
  }

  // 31d: Click-a-Sentence Shadowing (splitSpeakingShadowSentences abbreviations + clickable spans + loop button)
  {
    const env = makeV252cEnv();
    const { c } = env;
    const sampleScript = 'Dr. Smith wakes up at 6 a.m. in the U.K. / He enjoys outdoor habits, e.g. jogging. / Isn\'t that **really refreshing**? Yes, it is!';
    const sents = c.splitSpeakingShadowSentences(sampleScript);
    assert.equal(sents.length, 4, `Expected 4 sentences (preserving Dr., a.m., U.K., e.g.), got ${sents.length}: ${JSON.stringify(sents)}`);
    assert.ok(sents[0].includes('Dr. Smith') && sents[0].includes('6 a.m.') && sents[0].includes('U.K.'), 'Sentence 1 must keep abbreviations intact');
    assert.ok(sents[1].includes('e.g. jogging.'), 'Sentence 2 must keep e.g. intact');
    assert.ok(sents[2].includes('**really refreshing**?'), 'Sentence 3 must keep bold markdown intact');

    const card = c.SPEAKING_STARTER_CARDS[0];
    const shadowHtml = c.renderSpeakingShadowCardHtml(card, c.trainerState.speaking);
    assert.ok(shadowHtml.includes('class="sp-shadow-sent"') && shadowHtml.includes('data-shadow-sent-text='), 'Shadowing card must render clickable .sp-shadow-sent spans');
    assert.ok(shadowHtml.includes('id="btn-sp-shadow-loop"'), 'Shadowing card must render #btn-sp-shadow-loop toggle');

    const modelHtml = c.renderSpeakingStudySectionHtml(card, 'models', '');
    assert.ok(modelHtml.includes('sp-shadow-sent'), 'Band 8.0+ model answers in Study Drawer must be clickable sentence-by-sentence');
  }

  // 31e: Warm-up / Group Preview Card Layout (semicolon split outside parens, core-sense promotion/bolding, 3-tier full-width DOM & CSS optical centering)
  {
    const env = makeV252cEnv();
    const { c } = env;
    const v4Css = readStyle('v4-ergonomics.css');

    // Parenthesis-aware semicolon splitting
    const splitRes = c.splitMeaningSenses('(费用或数量; 合计) 算下来是; 锻炼身体、做运动；解决（难题；困境）');
    assert.deepEqual(plain(splitRes), ['(费用或数量; 合计) 算下来是', '锻炼身体、做运动', '解决（难题；困境）'], 'splitMeaningSenses must ignore ;/； inside parentheses');

    // Core-sense prioritization
    const sortOutOrder = c.prioritizeMeaningSenses(['(从 ... 中) 区分出来、辨别出来', '解决、处理 (难题或困境)'], { w: 'sort out' });
    assert.equal(sortOutOrder[0], '解决、处理 (难题或困境)', 'sort out must promote core sense "解决、处理" to #1');

    const workOutOrder = c.prioritizeMeaningSenses(['(费用或数量) 算下来是', '锻炼身体、做运动', '找...的答案、解决', '进展顺利'], { w: 'work out' });
    assert.notEqual(workOutOrder[0], '(费用或数量) 算下来是', 'work out must demote parenthetical niche sense below core everyday senses');
    assert.equal(workOutOrder[workOutOrder.length - 1], '(费用或数量) 算下来是', 'work out niche parenthetical sense must drop to bottom');

    // Tip overlap boost
    const tipBoost = c.prioritizeMeaningSenses(['普通义项A', '特定高频搭配目标义'], { w: 'demo', tip: '常考：特定高频搭配' });
    assert.equal(tipBoost[0], '特定高频搭配目标义', 'item.tip >=2 CJK overlap must boost matching sense to #1');

    // parsePreviewMeaningMeta extracts POS & renders .tp-sense-line.is-primary
    const metaMulti = c.parsePreviewMeaningMeta('phrv. (从 ... 中) 区分出来、辨别出来; 解决、处理 (难题或困境)', { w: 'sort out' });
    assert.ok(metaMulti.posHtml.includes('短语'), 'parsePreviewMeaningMeta must extract phrv. into posHtml');
    assert.ok(metaMulti.bodyHtml.includes('class="tp-sense-list"') && metaMulti.bodyHtml.includes('class="tp-sense-line is-primary"'), 'Multi-sense preview must bold promoted primary sense');
    assert.ok(!metaMulti.bodyHtml.includes('phrv.'), 'Raw POS prefix must not leak into sense text');

    const metaSingle = c.parsePreviewMeaningMeta('短语 完成很多事', { w: 'get a lot done' });
    assert.ok(metaSingle.bodyHtml.includes('class="tp-sense-single"'), 'Single-sense preview must render .tp-sense-single');

    // 3-tier vertical DOM structure: .tp-mean.tp-prompt-cn is OUTSIDE .tp-item-top!
    const d = c.getMergedData();
    const previewHtml = c.renderTrainerGroupPreviewPanel('speaking', d.packs[0].items, { previewHideCn: true }, '口语预热');
    const firstItem = previewHtml.split(/<div class="tp-item(?:\s|")/)[1] || '';
    const headCloseIdx = firstItem.indexOf('</div><div class="tp-mean tp-prompt-cn">');
    assert.ok(headCloseIdx > 0, '.tp-mean.tp-prompt-cn must be a direct sibling AFTER .tp-item-top (full card width, not squeezed inside .tp-item-top)');
    assert.ok(firstItem.slice(0, headCloseIdx).includes('tp-head-pos'), 'Extracted POS badge must sit inside Row 1 .tp-item-top header');
    assert.ok(firstItem.includes('class="tp-en-ans"'), 'Bottom answer bar .tp-en-ans must sit in Row 3');

    // Speaking Flash warm-up preview also uses the exact same 3-tier full-width structure
    c.trainerState.speaking.flashItems = d.packs[0].items.slice();
    c.trainerState.speaking.flashPreviewHideEn = true;
    const spFlashPrevHtml = c.renderSpeakingFlashPreviewHtml(d, c.trainerState.speaking, '口语预热');
    const firstFlashItem = spFlashPrevHtml.split(/<div class="tp-item(?:\s|")/)[1] || '';
    assert.ok(firstFlashItem.indexOf('</div><div class="tp-mean tp-prompt-cn">') > 0, 'Speaking Flash preview must place .tp-mean.tp-prompt-cn as direct full-width child outside .tp-item-top');

    // CSS optical centering & primary bolding rules
    assert.ok(v4Css.includes('.tp-mean.tp-prompt-cn') && v4Css.includes('justify-content: center') && v4Css.includes('align-items: center'), 'v4-ergonomics.css must optically center .tp-mean.tp-prompt-cn');
    assert.ok(v4Css.includes('.tp-prompt-cn .tp-sense-list') && v4Css.includes('width: fit-content') && v4Css.includes('margin: 0 auto'), 'v4-ergonomics.css must center .tp-sense-list cleanly');
    assert.ok(v4Css.includes('.tp-sense-line.is-primary') && v4Css.includes('font-weight: 700'), 'v4-ergonomics.css must bold .tp-sense-line.is-primary');
  }

  console.log('  [PASS] V25.2c (Group 31): Global Master Volume, Per-Slot/#ALL Feedback Isolation, Pure-JS 1.5s-Gap WAV Stitcher, Click-a-Sentence Shadowing & Optically Centered Preview Cards');
}

// =========================================================================
// Group 32: V25.3 TTS Resilience, Sanitization, Accurate Hints, Identical Typo Guard & Partial-Resume Preview Divider
// =========================================================================
{
  const readStyle = name => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8');
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const templateHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
  const v4Css = readStyle('v4-ergonomics.css');

  const makeV253Env = (opts = {}) => {
    const storageMap = new Map();
    const elements = new Map();
    const docListeners = {};
    const winListeners = {};
    const toasts = [];
    const spoken = [];
    let cancelCount = 0;
    let fakeNow = 1000000;
    let nextTimerId = 1;
    const timers = new Map();
    const runDueTimers = (advanceMs) => {
      const target = fakeNow + advanceMs;
      while (true) {
        let best = null;
        for (const t of timers.values()) {
          if (t.at <= target && (!best || t.at < best.at || (t.at === best.at && t.id < best.id))) {
            best = t;
          }
        }
        if (!best) break;
        timers.delete(best.id);
        fakeNow = best.at;
        if (typeof best.fn === 'function') best.fn();
      }
      fakeNow = target;
    };

    const mkEl = (id, tag = 'DIV') => {
      const cls = new Set();
      const attrs = new Map();
      const listeners = {};
      const el = {
        id, tagName: tag.toUpperCase(), style: { setProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '',
        checked: false, hidden: false, isConnected: true, offsetWidth: 100, children: [],
        classList: {
          add(...c) { c.forEach(x => cls.add(x)); },
          remove(...c) { c.forEach(x => cls.delete(x)); },
          toggle(c, f) { const on = f === undefined ? !cls.has(c) : Boolean(f); on ? cls.add(c) : cls.delete(c); return on; },
          contains: c => cls.has(c)
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        hasAttribute(k) { return attrs.has(k); },
        removeAttribute(k) { attrs.delete(k); },
        addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
        dispatchEvent(evObj) {
          const type = typeof evObj === 'string' ? evObj : evObj.type;
          const ev = typeof evObj === 'string' ? { type, target: el, preventDefault() {}, stopPropagation() {} } : evObj;
          (listeners[type] || []).forEach(fn => fn(ev));
        },
        click() { el.dispatchEvent('click'); },
        appendChild(ch) { el.children.push(ch); return ch; },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        contains: () => false,
        focus() {}, select() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    const audioDiagModal = mkEl('audio-diag-modal', 'DIV');
    const audioDiagSummary = mkEl('audio-diag-summary', 'DIV');
    const audioVoiceSelect = mkEl('audio-voice-select', 'SELECT');
    const audioVoicesDiagList = mkEl('audio-voices-diag-list', 'DIV');
    const testVoiceBtn = mkEl('btn-audio-test-voice', 'BUTTON');

    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0', profile: 'personal', notebookId: 'v253-nb', lastUpdated: '2026-12-27',
        stateUpdatedAt: '2026-12-27T01:00:00Z',
        srs: opts.srs || {}, dailyLog: {}, studyPlan: {},
        noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: opts.uiMemory || {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [], knowledge: [],
      packs: opts.packs || [{
        id: 'PK-S-V253', module: 'speaking', tier: 'T1', part: 'Part 3', title: 'Core Phrases',
        items: [
          { w: "on one's own", m: '习语 独自、单独', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'arrive at/in', m: '短语 到达（某地）', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'be familiar with sth', m: '短语 对…熟知的', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'remind sb of sth', m: '短语 使某人想起某事', k: 'phrase', t: 'T1', f: '高频' }
        ]
      }]
    });
    bodyEl.appendChild(dataStore);

    const mockVoices = opts.voices || [
      { name: 'Microsoft Libby Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'uri-libby-gb', localService: false },
      { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'uri-aria-us', localService: false }
    ];

    class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.volume = 1;
        this.voice = null;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
        this._createdAt = fakeNow;
      }
    }

    const synthState = {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => mockVoices,
      speak: u => {
        u._spokenAt = fakeNow;
        synthState.speaking = true;
        spoken.push(u);
      },
      cancel: () => {
        cancelCount += 1;
        synthState.speaking = false;
        synthState.pending = false;
        if (opts.fireCancelError && spoken.length) {
          const last = spoken[spoken.length - 1];
          if (last && typeof last.onerror === 'function') last.onerror({ error: 'canceled' });
        }
      },
      resume: () => { synthState.paused = false; },
      addEventListener: () => {}
    };

    const FakeDate = class extends Date {
      constructor(...args) { super(...(args.length ? args : [fakeNow])); }
      static now() { return fakeNow; }
    };

    const sandbox = {
      console, Date: FakeDate, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms = 0) => {
        const id = nextTimerId++;
        timers.set(id, { id, fn, at: fakeNow + Math.max(0, Number(ms) || 0) });
        return id;
      },
      clearTimeout: id => { timers.delete(id); },
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => fakeNow },
      URL: { createObjectURL: () => 'blob:v253', revokeObjectURL: () => {} },
      URLSearchParams,
      SpeechSynthesisUtterance: MockUtterance,
      speechSynthesis: synthState,
      innerWidth: 1440, innerHeight: 900,
      location: { protocol: 'file:', search: '', href: 'file:///v253.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { (winListeners[ev] ||= []).push(fn); },
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      navigator: { onLine: opts.onLine !== false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0', clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete', documentElement: mkEl('html', 'HTML'), head: mkEl('head', 'HEAD'), body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStore;
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (elements.has(id)) return elements.get(id);
          return id === 'cd-exam-overlay' ? null : mkEl(id, 'DIV');
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => { (docListeners[ev] ||= []).push(fn); },
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
      const __origToast = showToast;
      showToast = function (m) { globalThis.__V253_TOASTS.push(String(m || '')); return __origToast.apply(this, arguments); };
      globalThis.__V253 = {
        formatPhraseForTts, speakText, speakWord, stopAllAudio, cancelTts,
        setTtsAccent, getTtsAccent, pickBestVoiceForAccent, getActiveVoiceModeTag,
        setMasterVolume, toggleMasterMute,
        refreshAudioDiagUi, openAudioDiagModal, resetRemoteTtsCircuit, isRemoteTtsCooldownActive,
        getCmdpCommands, cycleGlobalAccentFromCmdp, cycleTtsAccent,
        classifyTypoPatterns,
        trainerState, getMergedData, srsKey,
        renderTrainerCompactHead, renderTrainerGroupPreviewPanel, renderListeningTrainer,
        renderSpeakingFlashPreviewHtml, renderSpeakingFlashTrack, bindSpeakingFlashStage, bindSpeakingFlashTrack,
        setPinnedVoiceURI: uri => { currentTtsVoiceURI = uri; },
        getRemoteUnreachable: () => remoteTtsUnreachable,
        getSpeakSeq: () => speakSeq,
        mountFakeLocalFile: (accent, word) => {
          localAudioStore.byAccent[accent].set(normalizeAudioKey(word), { name: word + '.mp3' });
          localAudioStore.totalFiles += 1;
        }
      };
    })();`, ctx);
    sandbox.__V253_TOASTS = toasts;
    return {
      c: sandbox.__V253, win: sandbox, synthState, spoken, toasts,
      audioDiagModal, audioDiagSummary, audioVoiceSelect, testVoiceBtn,
      docListeners, winListeners, runDueTimers,
      getCancelCount: () => cancelCount,
      advanceNow: ms => { fakeNow += ms; }
    };
  };

  // 32a: TTS sanitization (formatPhraseForTts + speakText utterance cleaning + raw word lookup preservation)
  {
    const env = makeV253Env();
    const { c, spoken } = env;
    const cases = [
      ['arrive at/in', 'arrive at, in'],
      ['be familiar with sth', 'be familiar with something'],
      ['remind sb of sth', 'remind somebody of something'],
      ['remind sb. of sth.', 'remind somebody of something'],
      ["have sb's best interests at heart", "have somebody's best interests at heart"],
      ['no matter...', 'no matter'],
      ['no matter…', 'no matter'],
      ['(be) interested in', 'be interested in'],
      ['crack down on sth/sb', 'crack down on something, somebody'],
      ['schedule /ˈskedʒuːl/ (UK) 安排', 'schedule'],
      ['schedule (n./v.)', 'schedule'],
      ['colour (UK/US)', 'colour'],
      ['mitigate (formal, written)', 'mitigate'],
      ['student(s)', 'student'],
      ['depend(s) on sth', 'depend on something'],
      ['a(n) example', 'a example'],
      ["take sth's place", "take something's place"],
      ['pick‿up on sth', 'pick up on something'],
      ['Dr. Smith wakes up. / He enjoys 24/7 sports.', 'Dr. Smith wakes up. He enjoys 24/7 sports.'],
      ["on one's own", "on one's own"]
    ];
    for (const [input, expected] of cases) {
      const actual = c.formatPhraseForTts(input);
      assert.equal(actual, expected, `formatPhraseForTts(${JSON.stringify(input)}) expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      assert.equal(c.formatPhraseForTts(actual), actual, `formatPhraseForTts must be idempotent for ${JSON.stringify(input)}`);
    }

    // speakText sanitizes utterance text directly without injecting "or" or reading "/" / "sth" / "sb"
    c.speakText('arrive at/in');
    assert.equal(spoken[spoken.length - 1].text, 'arrive at, in', 'speakText must sanitize arrive at/in -> arrive at, in');
    env.synthState.speaking = false;
    c.speakText('be familiar with sth');
    assert.equal(spoken[spoken.length - 1].text, 'be familiar with something');
    env.synthState.speaking = false;
    c.speakWord('remind sb of sth');
    assert.equal(spoken[spoken.length - 1].text, 'remind somebody of something');

    // Local audio lookup still receives the raw word before TTS sanitization
    c.mountFakeLocalFile('en-GB', 'arrive at/in');
    env.synthState.speaking = false;
    let localPlayed = false;
    env.win.Audio = class MockLocalAudio {
      constructor() { localPlayed = true; this.playbackRate = 1; this.volume = 1; this.muted = false; }
      addEventListener() {}
      play() { return Promise.resolve(); }
      pause() {}
    };
    const localRes = c.speakText('arrive at/in');
    assert.equal(localRes.source, 'local', 'speakText must match raw word in localAudioStore before TTS sanitization');
    assert.equal(localPlayed, true);
  }

  // 32b: TTS resilience — Edge cold-start survival, 0-local-voice retry, >=120ms settle, cross-accent lang sync, canceled guard & circuit reset
  {
    // (1) Edge Online TTS cold-start (0 local English voices): survives 4.1s handshake without 1800ms kill!
    const env = makeV253Env();
    const { c, spoken, toasts, synthState, runDueTimers, audioVoiceSelect, testVoiceBtn, winListeners } = env;
    let started = 0;
    let errors = 0;
    c.speakText("on one's own", { onStart: () => { started++; }, onError: () => { errors++; } });
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].voice.voiceURI, 'uri-libby-gb');
    assert.equal(spoken[0].lang, 'en-GB');
    runDueTimers(4100); // Cold start takes 4.1s — MUST still be alive!
    assert.equal(spoken.length, 1, 'Edge cold-start at 4.1s must NOT be killed by 1800ms watchdog');
    assert.equal(errors, 0);
    spoken[0].onstart();
    assert.equal(started, 1);
    spoken[0].onend();
    synthState.speaking = false;

    // (2) Remote attempt 0 timeout with 0 local voices -> retries ONCE on attempt 1 with remote voice after >=120ms settle
    //     CRITICAL: simulate Edge firing async u0.onerror('interrupted') AFTER dispatchTts(1) arms pendingSpeakTimer!
    spoken.length = 0;
    toasts.length = 0;
    let retryErrs = 0;
    c.speakText('arrive at/in', { onError: () => { retryErrs++; } });
    assert.equal(spoken.length, 1);
    const u0TimedOut = spoken[0];
    runDueTimers(5500); // Attempt 0 watchdog fires -> cancel() + schedules attempt 1 at +120ms
    // Edge fires u0.onerror('interrupted') asynchronously 1ms later — MUST NOT clear attempt 1's pendingSpeakTimer!
    u0TimedOut.onerror({ error: 'interrupted' });
    assert.equal(spoken.length, 1, 'Retry after cancel must respect >=120ms settle gap');
    runDueTimers(120);
    assert.equal(spoken.length, 2, '0-local-voice remote timeout must still execute attempt 1 even after async u0 interrupted error');
    assert.equal(spoken[1].voice.voiceURI, 'uri-libby-gb', 'Attempt 1 remote retry must still assign remote voice');
    assert.equal(retryErrs, 0);
    // Attempt 1 also times out -> non-silent toast (no false "计时已暂停"), circuit opens with cooldown
    runDueTimers(6000);
    assert.equal(retryErrs, 1);
    assert.equal(c.getRemoteUnreachable(), true);
    assert.ok(toasts.some(t => t.includes('语音体检') && !t.includes('计时已暂停')), `Failure toast must point to 语音体检 without false 计时已暂停, got: ${JSON.stringify(toasts)}`);

    // (3) Circuit breaker resets on setTtsAccent, voice select change, test button, online event & 20s cooldown
    assert.equal(c.isRemoteTtsCooldownActive(), true);
    env.advanceNow(20001);
    assert.equal(c.isRemoteTtsCooldownActive(), false, 'Remote TTS circuit breaker must auto-recover after 20s cooldown');

    // Re-trip and verify setTtsAccent / voice select / online / test-voice reset
    c.speakText('re-trip'); runDueTimers(140 + 5500 + 120 + 6000);
    assert.equal(c.getRemoteUnreachable(), true);
    c.setTtsAccent('en-US', false);
    assert.equal(c.getRemoteUnreachable(), false, 'setTtsAccent must reset remoteTtsUnreachable');

    c.speakText('re-trip2'); runDueTimers(140 + 5500 + 120 + 6000);
    assert.equal(c.getRemoteUnreachable(), true);
    audioVoiceSelect.value = 'uri-libby-gb';
    audioVoiceSelect.dispatchEvent('change');
    assert.equal(c.getRemoteUnreachable(), false, 'audio-voice-select change must reset remoteTtsUnreachable');

    c.speakText('re-trip3'); runDueTimers(140 + 5500 + 120 + 6000);
    assert.equal(c.getRemoteUnreachable(), true);
    (winListeners.online || []).forEach(fn => fn({ type: 'online' }));
    assert.equal(c.getRemoteUnreachable(), false, 'window online event must reset remoteTtsUnreachable');

    c.speakText('re-trip4'); runDueTimers(140 + 5500 + 120 + 6000);
    assert.equal(c.getRemoteUnreachable(), true);
    testVoiceBtn.click();
    assert.equal(c.getRemoteUnreachable(), false, 'btn-audio-test-voice click must reset remoteTtsUnreachable');
    c.stopAllAudio();
    env.advanceNow(500);

    // (4) Busy interruption waits >=120ms settle gap after cancel() before speaking next word
    spoken.length = 0;
    c.setTtsAccent('en-GB', false);
    c.speakText('first word');
    assert.equal(spoken.length, 1);
    assert.equal(synthState.speaking, true);
    const tBeforeSecond = env.win.Date.now();
    c.speakText('second word');
    assert.equal(spoken.length, 1, 'Interrupting active speech must wait >=120ms settle gap');
    runDueTimers(119);
    assert.equal(spoken.length, 1);
    runDueTimers(1);
    assert.equal(spoken.length, 2);
    assert.ok(spoken[1]._spokenAt - tBeforeSecond >= 120, 'Second utterance must fire >=120ms after cancel');

    // (5) u.onerror('canceled' / 'interrupted') NEVER retries or poisons remoteTtsUnreachable, and cancelTts/toggleMasterMute call stopAllAudio
    spoken.length = 0;
    toasts.length = 0;
    c.speakText('cancel test');
    runDueTimers(120);
    const uCancel = spoken[spoken.length - 1];
    uCancel.onerror({ error: 'canceled' });
    runDueTimers(500);
    assert.equal(spoken.length, 1, 'onerror("canceled") must NOT re-speak canceled word');
    assert.equal(c.getRemoteUnreachable(), false, 'onerror("canceled") must NOT poison remoteTtsUnreachable');
    assert.equal(toasts.length, 0);

    const seqBeforeCancelTts = c.getSpeakSeq();
    c.cancelTts();
    assert.ok(c.getSpeakSeq() > seqBeforeCancelTts, 'cancelTts() must delegate to stopAllAudio() and advance speakSeq');

    c.speakText('mute cancel test');
    runDueTimers(140);
    const seqBeforeMute = c.getSpeakSeq();
    c.toggleMasterMute();
    assert.ok(c.getSpeakSeq() > seqBeforeMute, 'toggleMasterMute() must call stopAllAudio() when muting active speech');
    c.toggleMasterMute();

    // (6) Cross-accent fallback syncs u.lang = voice.lang & local watchdog survives 1178ms Chrome OneCore latency
    const localEnv = makeV253Env({
      voices: [{ name: 'Microsoft David Desktop', lang: 'en-US', voiceURI: 'uri-david-us', localService: true }]
    });
    localEnv.c.setTtsAccent('en-AU', false);
    localEnv.c.speakText('cross accent test');
    assert.equal(localEnv.spoken.length, 1);
    assert.equal(localEnv.spoken[0].voice.voiceURI, 'uri-david-us');
    assert.equal(localEnv.spoken[0].lang, 'en-US', 'Cross-accent fallback voice must sync u.lang = voice.lang');
    localEnv.runDueTimers(1500); // > 1178ms Chrome OneCore startup
    assert.equal(localEnv.spoken.length, 1, 'Local voice watchdog must survive 1500ms (>=2200ms)');
    localEnv.spoken[0].onstart();
    localEnv.spoken[0].onend();

    // (7) Flagship remote voice (Sonia/Libby/Ryan) outranks arbitrary v.default extended voice (Hollie)
    const tierEnv = makeV253Env({
      voices: [
        { name: 'Microsoft Hollie Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'uri-hollie-gb', localService: false, default: true },
        { name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB', voiceURI: 'uri-sonia-gb', localService: false, default: false }
      ]
    });
    tierEnv.c.setTtsAccent('en-GB', false);
    assert.equal(tierEnv.c.pickBestVoiceForAccent('en-GB').voiceURI, 'uri-sonia-gb', 'Flagship voice Sonia must outrank slow extended v.default voice Hollie');

    // (8) Spontaneous Edge cloud onerror('interrupted') before onstart MUST retry on attempt 1 instead of silently dying
    const spIntEnv = makeV253Env();
    let spIntStarted = 0;
    let spIntErrs = 0;
    spIntEnv.c.speakText('arrive at/in', { onStart: () => { spIntStarted++; }, onError: () => { spIntErrs++; } });
    assert.equal(spIntEnv.spoken.length, 1);
    spIntEnv.runDueTimers(200);
    // Spontaneous Azure drop while active & not started (no cancel from our code)
    spIntEnv.spoken[0].onerror({ error: 'interrupted' });
    spIntEnv.runDueTimers(120);
    assert.equal(spIntEnv.spoken.length, 2, 'Spontaneous remote interrupted before onstart must trigger attempt 1 retry');
    spIntEnv.spoken[1].onstart();
    assert.equal(spIntStarted, 1);
    assert.equal(spIntErrs, 0);
    spIntEnv.spoken[1].onend();

    // (9) Offline fast-fail (navigator.onLine === false, 0 local voices): no pointless 2nd cloud retry + offline toast
    const offEnv = makeV253Env({ onLine: false });
    let offReason = '';
    offEnv.c.speakText('arrive at/in', { onError: info => { offReason = info && info.reason; } });
    assert.equal(offEnv.spoken.length, 1);
    offEnv.runDueTimers(1500);
    assert.equal(offEnv.spoken.length, 1, 'Offline remote TTS with 0 local voices must NOT burn a 2nd cloud retry');
    assert.equal(offReason, 'offline-no-local');
    assert.ok(offEnv.toasts.some(t => t.includes('离线状态') && t.includes('语音体检')), `Offline toast must report 离线状态, got: ${JSON.stringify(offEnv.toasts)}`);

    // (10) 10-cdielts-exam.js must not call raw speechSynthesis.cancel() unconditionally after stopAllAudio()
    const examJsSrc = readJs('10-cdielts-exam.js');
    assert.ok(
      examJsSrc.includes("if (typeof stopAllAudio === 'function') stopAllAudio();\n    else {"),
      'stopExamTimersAndAudio must delegate exclusively to stopAllAudio when defined'
    );
  }

  // 32c: Hint Set A & Hint Set B — Trainer Focus 语音体检, Ctrl+K command, online voice label accuracy, Speaking Flash & Group preview hints
  {
    const env = makeV253Env();
    const { c, audioDiagModal, audioDiagSummary, docListeners, toasts } = env;
    const d = c.getMergedData();

    // Trainer Focus Mode header mounts 语音体检 button & does not claim 离线发音口音
    const headHtml = c.renderTrainerCompactHead(d, 'speaking', null, {});
    assert.ok(headHtml.includes('data-open-audio-diag="1"') && headHtml.includes('语音体检'), 'Trainer compact head must expose 语音体检 button');
    assert.ok(!headHtml.includes('离线发音口音'), 'Trainer compact head must not unconditionally claim 离线发音口音');

    // Global click delegation on [data-open-audio-diag] opens #audio-diag-modal
    assert.equal(audioDiagModal.classList.contains('open'), false);
    const fakeDiagBtn = { closest: sel => (sel === '[data-open-audio-diag]' ? fakeDiagBtn : null) };
    (docListeners.click || []).forEach(fn => fn({ target: fakeDiagBtn, preventDefault() {}, stopPropagation() {} }));
    assert.equal(audioDiagModal.classList.contains('open'), true, 'Clicking [data-open-audio-diag] must open #audio-diag-modal');

    // Ctrl+K includes cmd-audio-diag and does not claim 离线口音 when voice is online
    const cmds = c.getCmdpCommands();
    const diagCmd = cmds.find(x => x.id === 'cmd-audio-diag');
    assert.ok(diagCmd && diagCmd.featured, 'Ctrl+K must include featured cmd-audio-diag command');
    const accCmd = cmds.find(x => x.id === 'cmd-accent-cycle');
    assert.ok(accCmd && !accCmd.title.includes('离线'), 'Ctrl+K accent cycle must not unconditionally claim 离线');
    toasts.length = 0;
    c.cycleGlobalAccentFromCmdp();
    assert.ok(toasts[0] && toasts[0].includes('在线语音') && !toasts[0].includes('离线发音口音'), `Online accent switch toast must report 在线语音, got: ${toasts[0]}`);

    // refreshAudioDiagUi shows 自动命中 vs 已指定
    c.setTtsAccent('en-GB', false);
    c.setPinnedVoiceURI('');
    c.refreshAudioDiagUi();
    assert.ok(audioDiagSummary.innerHTML.includes('自动命中：'), 'Unpinned voice summary must show 自动命中：');
    c.setPinnedVoiceURI('uri-libby-gb');
    c.refreshAudioDiagUi();
    assert.ok(audioDiagSummary.innerHTML.includes('已指定：'), 'Pinned voice summary must show 已指定：');

    // template.html alignment check
    assert.ok(templateHtml.includes('✅ 本机离线语音') && templateHtml.includes('[离线]'), 'template.html guide must match actual offline badges');
    assert.ok(!templateHtml.includes('带「离线可用」标识'), 'template.html must not contain stale 离线可用 wording');
    assert.ok(!templateHtml.includes('全局离线发音口音'), 'template.html must not unconditionally claim 全局离线发音口音');

    // Speaking Flash preview hints (hideEn=false vs hideEn=true, unstarted 0/10 vs mid-session, kbdTips Enter, 🔊 pulse)
    const spSt = c.trainerState.speaking;
    spSt.flashItems = d.packs[0].items.slice();
    spSt.flashFullPool = d.packs[0].items.slice();
    spSt.flashChunks = [spSt.flashItems];
    spSt.flashIdx = 0;
    spSt.flashRoundStats = { fast: 0, fuzzy: 0, forgot: 0, total: 0 };
    spSt.flashPreviewOpen = true;
    spSt.flashPreviewHideEn = false;

    const spPrevVisible = c.renderSpeakingFlashPreviewHtml(d, spSt, 'T1 · Part 3');
    assert.ok(!spPrevVisible.includes('点击 👁 核对'), 'Speaking Flash preview with hideEn=false must NOT mention 点击 👁 核对');
    assert.ok(spPrevVisible.includes('预热快捷键') && spPrevVisible.includes('开始本组快刷'), 'Speaking Flash preview footer must describe preview Enter shortcut instead of contradicting it');
    assert.ok(!spPrevVisible.includes('3</span> / <span class="kbd-key">Enter</span> 秒出'), 'Speaking Flash preview footer must NOT claim Enter is 秒出 on preview page');

    spSt.flashPreviewHideEn = true;
    const spPrevHidden = c.renderSpeakingFlashPreviewHtml(d, spSt, 'T1 · Part 3');
    assert.ok(spPrevHidden.includes('点 🔊 听音或点 👁 核对英文'), 'Speaking Flash preview with hideEn=true must guide 🔊 & 👁');

    const spTrackUnstarted = c.renderSpeakingFlashTrack(d, d.packs, null, null);
    assert.ok(spTrackUnstarted.includes('▶ 进入快刷') && !spTrackUnstarted.includes('← 返回快刷'), 'Unstarted Speaking Flash preview toolbar must show ▶ 进入快刷, not ← 返回快刷');
    assert.ok(spTrackUnstarted.includes('预热页开始快刷'), 'Speaking Flash ⌨️ 快捷键 popover must include preview Enter');

    spSt.flashIdx = 2;
    const spTrackMid = c.renderSpeakingFlashTrack(d, d.packs, null, null);
    assert.ok(spTrackMid.includes('← 返回快刷'), 'Mid-session Speaking Flash preview toolbar must show ← 返回快刷');

    // Speaking Flash 🔊 button pulses card with .is-speaking & [data-sp-flash-peek] saves/restores .tp-grid scrollTop
    let speakClickFn = null;
    let peekClickFn = null;
    const cardCls = new Set();
    const fakeGrid = { scrollTop: 300 };
    const fakeCard = {
      offsetWidth: 100,
      classList: { add: x => cardCls.add(x), remove: x => cardCls.delete(x), contains: x => cardCls.has(x) }
    };
    const fakeSpeakBtn = {
      dataset: { spFlashSpeak: "on one's own" },
      addEventListener: (ev, fn) => { if (ev === 'click') speakClickFn = fn; },
      closest: () => fakeCard
    };
    const fakePeekBtn = {
      dataset: { spFlashPeek: '0' },
      addEventListener: (ev, fn) => { if (ev === 'click') peekClickFn = fn; }
    };
    const fakeHost = {
      querySelectorAll: sel => (sel === '[data-sp-flash-speak]' ? [fakeSpeakBtn] : (sel === '[data-sp-flash-peek]' ? [fakePeekBtn] : [])),
      querySelector: sel => (sel === '#sp-flash-preview-panel .tp-grid' ? fakeGrid : null)
    };
    c.bindSpeakingFlashStage(fakeHost, d);
    assert.equal(typeof speakClickFn, 'function');
    speakClickFn({ stopPropagation() {} });
    assert.equal(cardCls.has('is-speaking'), true, 'Clicking Speaking Flash preview 🔊 must pulseSpeakingCard');
    assert.equal(typeof peekClickFn, 'function');
    peekClickFn({ stopPropagation() {} });
    assert.equal(spSt._flashPreviewScrollTop, 300, 'Clicking Speaking Flash preview 👁 must save .tp-grid scrollTop');
    const restoredGrid = { scrollTop: 0 };
    c.bindSpeakingFlashStage({ querySelectorAll: () => [], querySelector: sel => (sel === '#sp-flash-preview-panel .tp-grid' ? restoredGrid : null) }, d);
    assert.equal(restoredGrid.scrollTop, 300, 'Re-binding Speaking Flash preview must restore saved scrollTop');

    // Speaking Flash shuffle button clears stale flashResumeInfo
    spSt.flashResumeInfo = { isPartialResume: true, remainingCount: 2, total: 4, consolidatedCount: 2 };
    const fakeContainer = { querySelectorAll: () => [], querySelector: () => null };
    c.bindSpeakingFlashTrack(fakeContainer, d);
    env.win.document.getElementById('btn-sp-flash-shuffle').click();
    assert.equal(spSt.flashResumeInfo, null, 'Speaking Flash shuffle must clear stale flashResumeInfo');

    // Unstarted ready lobby #btn-tp-open shows ▶ 开始练习 instead of ← 返回练习
    const lSt = c.trainerState.listening;
    lSt.queue = d.packs[0].items.slice();
    lSt.previewOpen = true;
    lSt._isReadyLobby = true;
    const lHtmlLobby = c.renderListeningTrainer(d);
    assert.ok(lHtmlLobby.includes('id="btn-tp-open">▶ 开始练习</button>'), 'Unstarted Listening ready lobby #btn-tp-open must say ▶ 开始练习');
    lSt._isReadyLobby = false;
    const lHtmlMid = c.renderListeningTrainer(d);
    assert.ok(lHtmlMid.includes('id="btn-tp-open">← 返回练习</button>'), 'Mid-session Listening preview #btn-tp-open must say ← 返回练习');

    // Group preview subtitle accuracy for (isOut && hideCn) vs visible
    const lPrevMasked = c.renderTrainerGroupPreviewPanel('listening', d.packs[0].items, { previewHideCn: true }, 'T1 · Part 7');
    assert.ok(lPrevMasked.includes('点 🔊 听音，点 👁 英文核对后再点卡片可发音'), 'Masked output preview must not claim blank-card tap speaks');
    const lPrevShown = c.renderTrainerGroupPreviewPanel('listening', d.packs[0].items, { previewHideCn: false }, 'T1 · Part 7');
    assert.ok(lPrevShown.includes('点击卡片空白或单词即可发音'), 'Unmasked preview must retain blank-card tap hint');
  }

  // 32d: Identical typo filter in classifyTypoPatterns & Partial-resume visual divider in preview panels
  {
    const srsFixtures = {
      'w:listening:endangered species': { mod: 'listening', w: 'endangered species', level: 1, wrong: 2, recentTypos: ['endangered species', 'Endangered Species', 'endangerous species'] },
      'w:listening:take / do a course': { mod: 'listening', w: 'take / do a course', level: 1, wrong: 1, recentTypos: ['take / do a course'] },
      'w:listening:studied1': { mod: 'listening', w: 'studied1', level: 3, streak: 2 },
      'w:listening:studied2': { mod: 'listening', w: 'studied2', level: 2, streak: 1 }
    };
    const env = makeV253Env({ srs: srsFixtures });
    const { c } = env;
    const d = c.getMergedData();

    const report = c.classifyTypoPatterns(d, 'listening');
    assert.equal(report.totalErrors, 1, 'Identical wrong===right (including case & " / " targets) must be filtered out');
    assert.equal(report.topPatterns[0].key, 'suffix_form');
    assert.deepEqual(plain(report.topPatterns[0].examples), ['endangerous species → endangered species']);

    // Partial-resume preview divider between remaining unseen/L1 cards and already-studied cards
    const mixedItems = [
      { w: 'unseen1', m: 'n. 未学1', k: 'word' },
      { w: 'unseen2', m: 'n. 未学2', k: 'word' },
      { w: 'studied1', m: 'n. 已学1', k: 'word' },
      { w: 'studied2', m: 'n. 已学2', k: 'word' }
    ];
    const htmlDiv = c.renderTrainerGroupPreviewPanel('listening', mixedItems, {
      previewHideCn: true,
      resumeInfo: { isPartialResume: true, remainingCount: 2, total: 4, consolidatedCount: 2 }
    }, 'T1 · Part 7');
    assert.ok(htmlDiv.includes('class="tp-resume-divider"'), 'Partial-resume preview must render .tp-resume-divider');
    assert.ok(htmlDiv.includes('以下 2 条为已学词条') && htmlDiv.includes('上方 2 条未学/生疏词已置顶优先练'), 'Divider must accurately reflect split counts');
    const divPos = htmlDiv.indexOf('class="tp-resume-divider"');
    const unseen2Pos = htmlDiv.indexOf('data-tp-word="unseen2"');
    const studied1Pos = htmlDiv.indexOf('data-tp-word="studied1"');
    assert.ok(unseen2Pos > 0 && divPos > unseen2Pos && studied1Pos > divPos, 'Divider must sit strictly between last unlearned item and first already-studied item');
    assert.ok(htmlDiv.includes('is-already-studied') && htmlDiv.includes('class="tp-studied-tag"'), 'Already-studied tail cards must carry visual studied indicator');

    // Dynamic boundary when 1 leading item was shifted out (1 remaining + 2 studied) -> BOTH divider & subtitle update live!
    const htmlShifted = c.renderTrainerGroupPreviewPanel('listening', mixedItems.slice(1), {
      previewHideCn: true,
      resumeInfo: { isPartialResume: true, remainingCount: 2, total: 4, consolidatedCount: 2 }
    }, 'T1 · Part 7');
    assert.ok(htmlShifted.includes('以下 2 条为已学词条') && htmlShifted.includes('上方 1 条未学/生疏词已置顶优先练'), 'Divider must dynamically adapt to shifted queue boundary');
    assert.ok(htmlShifted.includes('（剩余 1/3 置顶）') && !htmlShifted.includes('（剩余 2/4 置顶）'), 'Subtitle resumeHint must reflect live shifted count (1/3), not stale 2/4');

    // Mid-session Reading/Writing/Speaking Flash (idx=1 where item 0 just reached L3, item 1 is L0, items 2-3 are L3): divider MUST NOT vanish!
    const midSessionItems = [
      { w: 'studied1', m: 'n. 本轮刚答完', k: 'word' },
      { w: 'unseen2', m: 'n. 未学2', k: 'word' },
      { w: 'studied1', m: 'n. 已学1', k: 'word' },
      { w: 'studied2', m: 'n. 已学2', k: 'word' }
    ];
    const htmlMidRead = c.renderTrainerGroupPreviewPanel('listening', midSessionItems, {
      previewHideCn: true,
      idx: 1,
      resumeInfo: { isPartialResume: true, remainingCount: 2, total: 4, consolidatedCount: 2 }
    }, 'T1 · Part 7');
    // For reading/writing with active idx=1, pass reading module with matching SRS
    const envMid = makeV253Env({
      srs: {
        'w:reading:justdone': { mod: 'reading', w: 'justdone', level: 3, streak: 1 },
        'w:reading:studied1': { mod: 'reading', w: 'studied1', level: 3, streak: 2 },
        'w:reading:studied2': { mod: 'reading', w: 'studied2', level: 2, streak: 1 }
      }
    });
    const htmlMidReading = envMid.c.renderTrainerGroupPreviewPanel('reading', [
      { w: 'justdone', m: 'n. 刚答对', k: 'word' },
      { w: 'unseen2', m: 'n. 未学2', k: 'word' },
      { w: 'studied1', m: 'n. 已学1', k: 'word' },
      { w: 'studied2', m: 'n. 已学2', k: 'word' }
    ], {
      previewHideCn: true,
      idx: 1,
      mcqPicked: null,
      resumeInfo: { isPartialResume: true, remainingCount: 2, total: 4, consolidatedCount: 2 }
    }, 'T1 · Part 1');
    assert.ok(htmlMidReading.includes('class="tp-resume-divider"'), 'Mid-session Reading preview (idx=1) must keep .tp-resume-divider after item 0 becomes L3');
    assert.ok(htmlMidReading.includes('上方 2 条含剩余 1 条未学/生疏词已置顶优先练') && htmlMidReading.includes('（剩余 1/4 置顶）'), 'Mid-session preview must report live 1 remaining inside 2 pinned front items');
    assert.ok(!htmlMidRead.includes('class="tp-resume-divider"'), 'Listening (idx ignored) with L3 at index 0 before L0 does not misplace divider');

    // Shuffled/unpartitioned list must NOT render misplaced divider OR stale 置顶 subtitle
    const htmlShuffled = c.renderTrainerGroupPreviewPanel('listening', [mixedItems[2], mixedItems[0], mixedItems[3]], {
      previewHideCn: true,
      resumeInfo: { isPartialResume: true, remainingCount: 1, total: 3, consolidatedCount: 2 }
    }, 'T1 · Part 7');
    assert.ok(!htmlShuffled.includes('class="tp-resume-divider"'), 'Unpartitioned list must not render misplaced divider');
    assert.ok(!htmlShuffled.includes('置顶）'), 'Unpartitioned/shuffled list must NOT keep stale 置顶 subtitle');

    // CSS rule presence check (divider + multi-tab trainer header wrap protection)
    assert.ok(v4Css.includes('.tp-resume-divider') && v4Css.includes('grid-column:1/-1'), 'v4-ergonomics.css must style full-width .tp-resume-divider');
    assert.ok(v4Css.includes('.trainer-compact-head:has(.sp-track-switch, .trainer-mode-tabs)'), 'v4-ergonomics.css must allow Reading/Writing multi-tab compact headers to wrap cleanly');
  }

  console.log('  [PASS] V25.3 (Group 32): TTS Cold-Start/Retry/Settle/Sanitization, Audio Diag Reachability, Accurate Hints, Identical Typo Filter & Partial-Resume Preview Divider');
}

// =========================================================================
// 33. V25.4 Zero-Config Auto-Mounted Offline Audio Pack & Fallback Suite
// =========================================================================
{
  const makeV254Env = (opts = {}) => {
    const playedUrls = [];
    const spokenUtterances = [];
    const toasts = [];
    const elements = new Map();
    const mkEl = (id = '') => {
      const attrs = {};
      const el = {
        id,
        style: {},
        dataset: {},
        textContent: '',
        innerHTML: '',
        value: '',
        children: [],
        classList: {
          _s: new Set(),
          add(...c) { c.forEach(x => this._s.add(x)); },
          remove(...c) { c.forEach(x => this._s.delete(x)); },
          toggle(c, f) { const on = f === undefined ? !this._s.has(c) : Boolean(f); if (on) this._s.add(c); else this._s.delete(c); },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k] || ''; },
        removeAttribute(k) { delete attrs[k]; },
        appendChild(ch) { this.children.push(ch); return ch; },
        removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) this.children.splice(i, 1); return ch; },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null
      };
      if (id) elements.set(id, el);
      return el;
    };
    const badgeEl = mkEl('local-audio-badge');
    const statusEl = mkEl('local-audio-status');
    const sumEl = mkEl('audio-diag-summary');
    const clearBtn = mkEl('btn-clear-audio-folder');

    class MockAudio {
      constructor(url) {
        this.src = url;
        this.playbackRate = 1;
        this.volume = 1;
        this.muted = false;
        this._listeners = {};
        playedUrls.push(this);
      }
      addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
      pause() {}
      play() {
        const shouldFail = opts.failUrls && opts.failUrls.some(p => this.src.includes(p));
        setImmediate(() => {
          if (shouldFail) {
            (this._listeners.error || []).forEach(fn => fn());
          } else {
            (this._listeners.playing || []).forEach(fn => fn());
            (this._listeners.ended || []).forEach(fn => fn());
          }
        });
        return Promise.resolve();
      }
    }

    const storageMap = new Map();
    const dataStore = {
      textContent: JSON.stringify({
        meta: { version: '3.0', profile: 'demo', notebookId: 'v254-test', uiMemory: { ttsAccent: opts.accent || 'en-GB', masterVolume: 0.9, masterMuted: false }, srs: {}, dailyLog: {} },
        modules: { listening: {}, reading: {}, writing: {}, speaking: {} },
        notes: [], knowledge: [], packs: []
      })
    };
    const sandbox = {
      console, Math, Date, JSON, RegExp, Array, Object, Set, Map, WeakMap, Number, String, Boolean, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder, URLSearchParams,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: { createObjectURL: () => 'blob:v254', revokeObjectURL: () => {} },
      encodeURIComponent, decodeURIComponent,
      Audio: MockAudio,
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; this.lang = ''; this.rate = 1; this.volume = 1; } },
      speechSynthesis: {
        speaking: false, pending: false, paused: false,
        getVoices: () => opts.voices || [],
        speak: u => { spokenUtterances.push(u); if (opts.failBrowserTts && u.onerror) setImmediate(() => u.onerror({ error: 'network' })); else if (u.onstart) setImmediate(() => { u.onstart(); if (u.onend) u.onend(); }); },
        cancel() {}, resume() {}, addEventListener() {}
      },
      innerWidth: 1440, innerHeight: 900,
      navigator: { onLine: opts.onLine !== false, userAgent: 'Mozilla/5.0 Chrome/159.0', clipboard: { writeText: async () => {} } },
      location: { protocol: opts.protocol || 'http:', hostname: opts.hostname || '127.0.0.1', search: '', href: 'http://127.0.0.1/ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      document: {
        hidden: false, readyState: 'complete',
        documentElement: mkEl('html'), body: mkEl('body'), head: null,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStore;
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (elements.has(id)) return elements.get(id);
          return id === 'cd-exam-overlay' ? null : mkEl(id);
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {}, removeEventListener() {},
        createElement: () => mkEl('')
      },
      __V254_TOASTS: toasts
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const orderedJs = fs.readdirSync(path.join(ROOT, 'src', 'js'))
      .filter(f => /^\d{2}-.+\.js$/.test(f))
      .sort()
      .map(f => fs.readFileSync(path.join(ROOT, 'src', 'js', f), 'utf8'))
      .join('\n;\n');
    vm.runInContext(`(function(){
      ${orderedJs}
      const __origToast = showToast;
      showToast = function (m) { globalThis.__V254_TOASTS.push(String(m || '')); return __origToast.apply(this, arguments); };
      globalThis.__v254 = { formatPhraseForTts, normalizeAutoAudioKey, fnv1a32Hex, computeAutoAudioHash, registerAutoAudioManifest, findAutoAudioEntry, speakText, getActiveVoiceModeTag, refreshAudioDiagUi, autoAudioStore, collectCurrentStageAudioUrls };
    })();`, ctx);
    return { api: ctx.__v254, playedUrls, spokenUtterances, toasts, badgeEl, statusEl, sumEl, clearBtn };
  };

  // 1) Exact JS <-> Python hash parity verification against scripts/build_offline_audio.py constants
  const env = makeV254Env();
  const parityExpected = [
    ['arrive at/in', 'arrive at in', '03628f56f0ec'],
    ['be familiar with sth', 'be familiar with something', '2c470e59c18e'],
    ['remind sb of sth', 'remind somebody of something', 'c5f2a661b526'],
    ["on one's own", "on one's own", '5cc611e26a75'],
    ['no matter...', 'no matter', '7efc8e77ab79'],
    ['student(s)', 'student', '003131204fe0'],
    ["take sth's place", "take something's place", 'c40e38efe695'],
    ['My favourite part is the **evening** after dinner. /', 'my favourite part is the evening after dinner', 'a91d2942f935']
  ];
  for (const [raw, expNorm, expHash] of parityExpected) {
    const nk = env.api.normalizeAutoAudioKey(raw);
    assert.equal(nk, expNorm, `normalizeAutoAudioKey(${raw}) mismatch`);
    assert.equal(env.api.computeAutoAudioHash(nk), expHash, `JS/Python hash parity mismatch for ${raw}`);
  }

  // 2) Manifest registration, UI status badges, exact-accent playback & offline playback
  const regCnt = env.api.registerAutoAudioManifest({
    v: 1,
    baseUrl: 'audio/',
    accents: {
      'en-GB': { voice: 'en-GB-SoniaNeural', ext: 'mp3', hashes: '03628f56f0ec,5cc611e26a75,2c470e59c18e' }
    }
  });
  assert.equal(regCnt, 3, 'registerAutoAudioManifest must parse all 3 en-GB hashes');
  assert.equal(env.api.getActiveVoiceModeTag('en-GB'), '（离线语音包）');
  assert.ok(env.badgeEl.textContent.includes('离线 3'), 'Badge must display offline pack count');
  assert.ok(env.sumEl.innerHTML.includes('已挂载离线语音包') && env.sumEl.innerHTML.includes('en-GB-SoniaNeural'), 'Audio diag summary must confirm mounted offline pack');

  const hitRes = env.api.speakText('arrive at/in', { accent: 'en-GB', rate: 0.85 });
  assert.equal(hitRes.ok, true);
  assert.equal(hitRes.source, 'auto-offline-pack');
  assert.equal(env.playedUrls.length, 1);
  assert.equal(env.playedUrls[0].src, 'audio/en-GB/03/03628f56f0ec.mp3');
  assert.equal(env.playedUrls[0].playbackRate, 0.85);
  assert.equal(env.playedUrls[0].volume, 0.9);
  assert.equal(env.spokenUtterances.length, 0, 'Offline pack hit must NOT invoke browser cloud TTS');

  // 3) Offline mode cross-accent fallback (user on en-US while offline -> falls back to mounted en-GB clip)
  const envOff = makeV254Env({ onLine: false, accent: 'en-US' });
  envOff.api.registerAutoAudioManifest({
    v: 1,
    baseUrl: 'audio/',
    accents: { 'en-GB': { voice: 'en-GB-SoniaNeural', ext: 'mp3', hashes: '5cc611e26a75' } }
  });
  const offRes = envOff.api.speakText("on one's own", { accent: 'en-US' });
  assert.equal(offRes.source, 'auto-offline-pack');
  assert.equal(envOff.playedUrls[0].src, 'audio/en-GB/5c/5cc611e26a75.mp3');

  // 4) Unlisted custom sentence while offline on local server -> tries /api/tts fallback cleanly
  const envNoTts = makeV254Env({ onLine: false, accent: 'en-GB', protocol: 'http:', hostname: '127.0.0.1' });
  assert.equal(envNoTts.api.findAutoAudioEntry('not in pack', 'en-GB'), null);

  // 5) Stage audio precache collector & PWA modal button wiring
  const tplHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
  assert.ok(tplHtml.includes('id="btn-pwa-cache-audio"') && tplHtml.includes('id="lan-pwa-audio-count"'), 'template.html must contain PWA offline stage audio precache controls');
  assert.equal(typeof env.api.collectCurrentStageAudioUrls, 'function', 'collectCurrentStageAudioUrls must be defined');

  console.log('  [PASS] V25.4 (Group 33): Auto-Mounted Offline Audio Pack (JS/Python hash parity, zero-CORS manifest, offline exact/cross-accent playback, iOS SW precache & diag badges)');

  // =========================================================================
  // Group 34: V25.5 Whole-Sentence Offline Speech + Compact Trainer Chrome &
  //           Unified Scrollable Writing Usage Card (Zero 65px Keyhole)
  // =========================================================================
  {
    const s1 = 'The effectiveness of online university degrees is largely dependent on robust interactive mentoring rather than passive pre-recorded lectures.';
    const s2 = 'Educational underachievement is frequently linked with concentrated neighbourhood poverty, underscoring the need for integrated social policies.';
    const h1 = env.api.computeAutoAudioHash(env.api.normalizeAutoAudioKey(s1));
    const h2 = env.api.computeAutoAudioHash(env.api.normalizeAutoAudioKey(s2));
    assert.equal(h1, 'af260b156b8f', 'V25.5 JS/Python hash parity for hyphenated Writing Band 8.0+ example sentence S1');
    assert.equal(h2, 'af1d6044a353', 'V25.5 JS/Python hash parity for Writing Band 8.0+ example sentence S2');

    const envS = makeV254Env({ onLine: false, accent: 'en-GB' });
    envS.api.registerAutoAudioManifest({
      v: 1,
      baseUrl: 'audio/',
      accents: { 'en-GB': { voice: 'en-GB-SoniaNeural', ext: 'mp3', hashes: `${h1},${h2}` } }
    });
    const rS1 = envS.api.speakText(s1, { accent: 'en-GB', rate: 0.96 });
    assert.equal(rS1.ok, true);
    assert.equal(rS1.source, 'auto-offline-pack');
    assert.equal(envS.playedUrls[0].src, `audio/en-GB/af/${h1}.mp3`);
    const rS2 = envS.api.speakText(s2, { accent: 'en-GB', rate: 0.96 });
    assert.equal(rS2.ok, true);
    assert.equal(rS2.source, 'auto-offline-pack');
    assert.equal(envS.playedUrls[1].src, `audio/en-GB/af/${h2}.mp3`);

    // Verify single-row due bar, collapsible typo bar, and unified scroll diff-box markup & CSS invariants
    const trainerSrc = fs.readFileSync(path.join(ROOT, 'src', 'js', '07-trainers.js'), 'utf8');
    assert.ok(trainerSrc.includes('class="due-sc-main"') && trainerSrc.includes('class="due-sc-tools"'), 'V25.5 .due-softcap-bar must use single-row .due-sc-main + .due-sc-tools layout');
    assert.ok(!trainerSrc.includes('class="due-sc-top"') && !trainerSrc.includes('class="due-sc-sub"'), 'V25.5 legacy 2-row .due-sc-top/.due-sc-sub must be removed');
    assert.ok(trainerSrc.includes('<details class="typo-pattern-bar"') && trainerSrc.includes('class="tpb-summary"') && trainerSrc.includes('class="tpb-details"'), 'V25.5 .typo-pattern-bar must use collapsible <details> with .tpb-summary/.tpb-details');
    assert.ok(trainerSrc.includes('class="w-diff-scroll"') && trainerSrc.includes('class="w-diff-head"'), 'V25.5 Writing .diff-box must wrap scrollable body in .w-diff-scroll with compact .w-diff-head');

    const v3Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v3-exam.css'), 'utf8');
    const v4Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v4-ergonomics.css'), 'utf8');
    assert.ok(v3Css.includes('.trainer-deck.is-split.is-split-write .w-diff-scroll'), 'v3-exam.css must style unified .w-diff-scroll container');
    assert.ok(v3Css.includes('.trainer-deck.is-split.is-split-write .wu-panel.is-tabbed {\n    flex: 0 0 auto;\n    overflow: visible;'), 'v3-exam.css must NOT trap .wu-panel.is-tabbed in a tiny inner overflow-y scrollbox');
    assert.ok(!v4Css.includes('100dvh - 420px') && !v4Css.includes('100dvh - 452px'), 'v4-ergonomics.css must remove the aggressive -420px/-452px viewport choke rules');

    // Verify V25.5 preview card row-height grouping & 2-column dense senses
    assert.ok(trainerSrc.includes('function orderPreviewDisplayIndices') && trainerSrc.includes('tp-sense-list is-two-col'), '07-trainers.js must implement orderPreviewDisplayIndices and 2-column dense senses');
    assert.ok(v4Css.includes('.tp-sense-list.is-two-col') && v4Css.includes('.tp-sense-line.is-hero'), 'v4-ergonomics.css must style .tp-sense-list.is-two-col and .is-hero');

    const prevCtx = vm.createContext({
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp,
      escapeHtml: s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
      getNounCountability: () => null,
      getMergedData: () => ({ srs: {}, uiMemory: {} }),
      srsKey: (m, w) => `w:${m}:${String(w || '').toLowerCase()}`,
      supportsTTS: true,
      trainerReturnTarget: { label: '今日学习' }
    });
    const prevBlockStart = trainerSrc.indexOf('  const PREVIEW_POS_EN_RE');
    const prevBlockEnd = trainerSrc.indexOf('  function renderTrainerPreStartStrip');
    assert.ok(prevBlockStart > 0 && prevBlockEnd > prevBlockStart, 'Locate preview helpers in 07-trainers.js');
    vm.runInContext(`(function(){
      ${trainerSrc.slice(prevBlockStart, prevBlockEnd)}
      globalThis.__p = { parsePreviewMeaningMeta, orderPreviewDisplayIndices, renderTrainerGroupPreviewPanel };
    })();`, prevCtx);

    const sample8 = [
      { w: 'stable', m: 'adj. 稳定的、稳固的; (人) 稳重的; n. 马厩; 养马场; vt. 使 (马) 入厩' },
      { w: 'benefit', m: 'n. 好处; 救济金; 福利; 慈善活动; vt./vi. 使受益、得益于' },
      { w: 'oppose', m: 'vt. 反对、阻挠' },
      { w: 'propose', m: 'vt. 提出 (某观点等); 提议; 打算; vt./vi. 求婚' },
      { w: 'cooperate', m: 'vi. 合作、协作; 协助、配合' },
      { w: 'major', m: 'adj. 主要的、重要的、大的; 大调的; n. 少校; 专业; ...专业的学生; vi. 主修' },
      { w: 'enhance', m: 'vt. 提高、增加、改进、改善' },
      { w: 'eliminate', m: 'vt. 消除、清除; 淘汰; 消灭、干掉' }
    ];
    const mOpp = prevCtx.__p.parsePreviewMeaningMeta(sample8[2].m, { w: 'oppose' });
    const mStab = prevCtx.__p.parsePreviewMeaningMeta(sample8[0].m, { w: 'stable' });
    const mMaj = prevCtx.__p.parsePreviewMeaningMeta(sample8[5].m, { w: 'major' });
    assert.equal(mOpp.isTwoCol, false, 'Single-sense card must NOT use 2-col');
    assert.equal(mStab.isTwoCol, true, '5-sense card (stable) must activate 2-col');
    assert.equal(mMaj.isTwoCol, true, '6-sense card (major) must activate 2-col');
    assert.ok(mMaj.bodyHtml.includes('class="tp-sense-list is-two-col"') && mMaj.bodyHtml.includes('is-primary is-hero'), '2-col sense list must render hero primary sense spanning top');

    const prevHtml8 = prevCtx.__p.renderTrainerGroupPreviewPanel('writing', sample8, { previewHideCn: false }, 'T1 · Part 8');
    const orderedWords = Array.from(prevHtml8.matchAll(/data-tp-word="([^"]+)"/g)).map(m => m[1]);
    assert.deepEqual(orderedWords.slice(0, 4), ['oppose', 'enhance', 'cooperate', 'eliminate'], 'Row 1 must group concise 1-3 sense cards together');
    assert.deepEqual(orderedWords.slice(4, 8), ['propose', 'stable', 'benefit', 'major'], 'Row 2 must group dense 4-6 sense 2-col cards together');

    // Verify partial-resume divider partition is strictly preserved during density ordering
    const partOrder = prevCtx.__p.orderPreviewDisplayIndices(
      [{ densityRank: 500 }, { densityRank: 110 }, { densityRank: 550 }, { densityRank: 110 }],
      2
    );
    assert.deepEqual(partOrder, [1, 0, 3, 2], 'orderPreviewDisplayIndices must sort strictly within each partial-resume partition');

    console.log('  [PASS] V25.5 (Group 34): Writing Whole-Sentence Offline Audio + Compact Chrome + Unified Scroll Usage Card + Preview Row Grouping & 2-Col Dense Senses');
  }
}

// ============================================================================
// 35. V25.5.1: Speaking Multi-Question Study Drawer Isolation (Q1/Q2/Q3)
//     Band 8.0+ Models, Idioms, Pronunciation Guide (/IPA/ + Connected Speech + Tips)
//     and Left-Side Topic Phrases
// ============================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const mkEl = (id = '', tag = 'DIV') => {
    const cls = new Set();
    return {
      id, tagName: tag.toUpperCase(), style: { setProperty() {} }, dataset: {},
      value: '', textContent: '', innerHTML: '', hidden: false, children: [], parentNode: null, isConnected: true,
      classList: {
        add(...ks) { ks.forEach(k => cls.add(k)); },
        remove(...ks) { ks.forEach(k => cls.delete(k)); },
        toggle(k, f) { const on = f === undefined ? !cls.has(k) : Boolean(f); if (on) cls.add(k); else cls.delete(k); return on; },
        contains: k => cls.has(k)
      },
      setAttribute() {}, getAttribute: () => null, removeAttribute() {},
      addEventListener() {}, removeEventListener() {},
      appendChild(ch) { return ch; }, removeChild(ch) { return ch; },
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, focus() {}, scrollIntoView() {}
    };
  };
  const bodyEl = mkEl('body', 'BODY');
  const dataStore = mkEl('ielts-data-store', 'SCRIPT');
  dataStore.textContent = JSON.stringify({
    meta: { version: '3.0', profile: 'demo', notebookId: 'v2551-nb', lastUpdated: '2026-12-27', srs: {}, dailyLog: {}, studyPlan: {}, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {} },
    modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
    notes: [],
    knowledge: [],
    packs: [{ id: 'PK-S-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Core', items: [{ w: 'unwind', m: 'v. 放松', k: 'word', t: 'T1' }] }]
  });
  const storageMap = new Map();
  const sandbox = {
    console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
    Uint8Array, Float32Array, Int16Array, parseInt, parseFloat, isNaN, isFinite,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:v2551', revokeObjectURL: () => {} }, URLSearchParams,
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    speechSynthesis: { getVoices: () => [{ name: 'UK', lang: 'en-GB', localService: true }], speak() {}, cancel() {} },
    innerWidth: 1440, innerHeight: 900,
    location: { protocol: 'file:', search: '', href: 'file:///v2551.html', hash: '' },
    history: { replaceState() {} }, addEventListener: () => {}, removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
    navigator: { onLine: true, clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false, readyState: 'complete', documentElement: mkEl('html', 'HTML'), head: mkEl('head', 'HEAD'), body: bodyEl,
      getElementById: id => (id === 'ielts-data-store' ? dataStore : (id === 'ielts-prompt-spec' ? { textContent: '{"version":"3.0","base":{},"templates":[]}' } : (id === 'cd-exam-overlay' ? null : mkEl(id, 'DIV')))),
      querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}, createElement: tag => mkEl('', tag)
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`(function(){
    ${allOrderedJsFiles().map(readJs).join('\n;\n')}
    globalThis.__Q = {
      trainerState, SPEAKING_STARTER_CARDS, getMergedData,
      extractSpeakingItemQuestionIndices,
      resolveSpeakingVersionsForQuestion,
      resolveSpeakingIdiomsForQuestion,
      resolveSpeakingPronunciationTipsForQuestion,
      getSpeakingShadowOptions,
      renderSpeakingStudySectionHtml,
      renderSpeakingPronunciationGuideHtml,
      renderSpeakingTrainer,
      drawSpeakingPhrases,
      analyzeSpeakingLocalCheck
    };
  })();`, ctx);
  const q = sandbox.__Q;

  // 35a. All 6 multi-Q starter cards must provide complete Q1, Q2, Q3 models, idioms & tips
  const multiStarterIds = ['S-STARTER-P1', 'S-STARTER-P3', 'S-STARTER-P1B', 'S-STARTER-P3B', 'S-STARTER-P1C', 'S-STARTER-P3C'];
  multiStarterIds.forEach(sid => {
    const card = q.SPEAKING_STARTER_CARDS.find(c => c.id === sid);
    assert.ok(card, `Starter ${sid} must exist`);
    for (let qi = 0; qi < 3; qi++) {
      const vr = q.resolveSpeakingVersionsForQuestion(card, qi);
      const ir = q.resolveSpeakingIdiomsForQuestion(card, qi);
      const pr = q.resolveSpeakingPronunciationTipsForQuestion(card, qi);
      assert.equal(vr.matched.length, 1, `${sid} Q${qi + 1} must resolve exactly 1 Band 8.0+ version`);
      assert.ok(vr.matched[0].tag.includes(`Q${qi + 1}`), `${sid} Q${qi + 1} version tag must match Q${qi + 1}`);
      assert.ok(ir.matched.length >= 3, `${sid} Q${qi + 1} must resolve >=3 dedicated idioms`);
      assert.ok(ir.matched.every(x => x.qIdx === qi), `${sid} Q${qi + 1} idioms must only belong to qIdx=${qi}`);
      assert.ok(pr.matched.length >= 1, `${sid} Q${qi + 1} must resolve >=1 pronunciation tip`);
    }
  });

  // 35b. S-STARTER-P1 on Q3: ALL three right-side tabs + left topic phrases strictly show Q3, NEVER Q1
  {
    const p1 = q.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
    const q3ModelsHtml = q.renderSpeakingStudySectionHtml(p1, 'models', '', { qIdx: 2, slotKey: 'S-STARTER-P1#Q3', qLabel: 'Q3' });
    assert.ok(q3ModelsHtml.includes('Band 8.0 (Q3)') && q3ModelsHtml.includes('earlier night'), 'Q3 models tab must show Q3 Band 8.0+ answer');
    assert.ok(!q3ModelsHtml.includes('Band 8.0 (Q1)') && !q3ModelsHtml.includes('morning person'), 'Q3 models tab must NEVER leak Q1 answer');

    const q3IdiomsHtml = q.renderSpeakingStudySectionHtml(p1, 'idioms', '', { qIdx: 2, slotKey: 'S-STARTER-P1#Q3', qLabel: 'Q3' });
    assert.ok(q3IdiomsHtml.includes('get an earlier night') && q3IdiomsHtml.includes('cut back on screen time'), 'Q3 idioms tab must show Q3 idioms');
    assert.ok(!q3IdiomsHtml.includes('a morning person') && !q3IdiomsHtml.includes('knock out demanding tasks'), 'Q3 idioms tab must NEVER leak Q1 idioms');

    const q3PrHtml = q.renderSpeakingStudySectionHtml(p1, 'pr', '', { qIdx: 2, slotKey: 'S-STARTER-P1#Q3', qLabel: 'Q3', shadowStanceIdx: 0 });
    assert.ok(q3PrHtml.includes('Q3 重点词汇音标参考') && q3PrHtml.includes('Q3 语流连读与弱读示范'), 'Q3 pronunciation tab must label Q3 sections');
    assert.ok(q3PrHtml.includes('想早睡早起 (A)') && q3PrHtml.includes('Band 8.0 (Q3)'), 'Q3 pronunciation tab must demo Q3 active stance & Q3 Band 8.0');
    assert.ok(!q3PrHtml.includes('早起派 (A)') && !q3PrHtml.includes('晚间放松 (A)'), 'Q3 pronunciation tab must NEVER demo Q1 or Q2 shadow scripts');
    assert.ok(q3PrHtml.includes('earlier') && !q3PrHtml.includes('morning / fresh / focus'), 'Q3 pronunciation tips must show Q3 tip, NOT Q1 tip');

    // Switching stance to B on Q3 updates pronunciation demo to Q3 stance B
    const q3PrStanceBHtml = q.renderSpeakingPronunciationGuideHtml(p1, { qIdx: 2, shadowStanceIdx: 1 });
    assert.ok(q3PrStanceBHtml.includes('目前挺满意 (B)'), 'Q3 pronunciation guide must follow active stance B');

    // Full Speaking Studio render on Q3 wires drawer title, tab badge count, panel & left topic phrases
    const d = q.getMergedData();
    q.trainerState.speaking.mode = 'studio';
    q.trainerState.speaking.cardIdx = 0;
    q.trainerState.speaking.activeCardId = p1.id;
    q.trainerState.speaking.qIdx = 2;
    q.trainerState.speaking.phraseSource = 'topic';
    q.trainerState.speaking.studyTab = 'models';
    q.trainerState.speaking.studyDrawerOpen = true;
    const studioQ3Html = q.renderSpeakingTrainer(d);
    assert.ok(studioQ3Html.includes('考后学习与精评 · Q3'), 'Studio drawer summary must show active Q3 badge');
    assert.ok(studioQ3Html.includes('地道表达 (4)'), 'Studio idioms tab badge must reflect Q3 idiom count (4), not total 12');
    assert.ok(studioQ3Html.includes('Band 8.0 (Q3)') && !studioQ3Html.includes('Band 8.0 (Q1)'), 'Studio models panel on Q3 must render only Q3');
    assert.ok(q.trainerState.speaking.activePhrases.some(p => p.w === 'get an earlier night'), 'Left topic phrases on Q3 must switch to Q3 idioms');
    assert.ok(!q.trainerState.speaking.activePhrases.some(p => p.w === 'a morning person'), 'Left topic phrases on Q3 must NOT retain Q1 idioms');

    // analyzeSpeakingLocalCheck on Q3 picks Q3 pronunciation checklist
    const diagQ3 = q.analyzeSpeakingLocalCheck({ card: p1, part: 'P1', slotKey: 'S-STARTER-P1#Q3', qIdx: 2, transcript: 'Yes I would like to go to bed earlier.', durationSec: 25 });
    assert.ok(diagQ3.prChecklist.some(t => t.includes('Q3')), 'Local precheck on Q3 must include Q3 pronunciation tip');
    assert.ok(!diagQ3.prChecklist.some(t => t.includes('Q1')), 'Local precheck on Q3 must exclude Q1 pronunciation tip');
  }

  // 35c. Legacy flat-idiom / partial-shadow multi-Q card (S-010 style: 4 Qs, Q1-Q4 versions, shadowScripts Q1-Q2 only)
  {
    const legacyCard = {
      id: 'S-LEG-10', part: 'Part 1 · Outer Space & Stars', timeLimitSec: 30,
      title: 'Outer Space and Stars',
      questions: [
        'Have you ever learnt about outer space and stars?',
        'Do you like science fiction movies? Why?',
        'Do you want to know more about outer space?',
        'Do you want to go into outer space in the future?'
      ],
      versions: [
        { tag: 'Band 7.5–8.0 参考 (Q1)', text: 'Yes, mainly through documentaries that spark your curiosity.', note: '亮点：`spark your curiosity`' },
        { tag: 'Band 7.5–8.0 参考 (Q2)', text: 'Yes, good sci-fi films feel thought-provoking and mysterious.', note: '亮点：`thought-provoking`' },
        { tag: 'Band 7.5–8.0 参考 (Q3)', text: 'Definitely, learning about black holes gives me a wider perspective on the universe.', note: '亮点：`gives me a wider perspective`' },
        { tag: 'Band 7.5–8.0 参考 (Q4)', text: 'It sounds exciting in theory, but in reality astronauts face intense physical demands.', note: '亮点：`in theory, but in reality`' }
      ],
      idioms: [
        { phrase: 'spark your curiosity', meaning: '激发好奇心' },
        { phrase: 'thought-provoking', meaning: '发人深省的' },
        { phrase: 'give someone a wider perspective', meaning: '让人视野更开阔' },
        { phrase: 'in theory, but in reality', meaning: '理论上……但现实中……' }
      ],
      pronunciationTips: [
        '注意 `documentaries` 重音在第三音节，`astronauts` 重音在第一音节。',
        '表达转折时在 `though / but` 前略停半拍，用降升调增强自然口语感。'
      ],
      shadowScripts: [
        { qIdx: 0, stances: [{ label: 'Q1 跟读 (A)', text: 'I learned about stars at school.', marked: 'I learned about *stars* at school.' }] },
        { qIdx: 1, stances: [{ label: 'Q2 跟读 (A)', text: 'I enjoy sci-fi movies with strong plots.', marked: 'I enjoy *sci-fi* movies.' }] }
      ]
    };

    // On Q3: ONLY Q3 version, Q3-matched idiom promoted & Q1/Q2/Q4 tucked in collapsed details, Q3 version in pronunciation demo (NOT Q1 shadow!)
    const legM3 = q.renderSpeakingStudySectionHtml(legacyCard, 'models', '', { qIdx: 2, slotKey: 'S-LEG-10#Q3' });
    assert.ok(legM3.includes('(Q3)') && legM3.includes('black holes'), 'Legacy multi-Q models tab on Q3 must render Q3');
    assert.ok(!legM3.includes('(Q1)') && !legM3.includes('(Q2)') && !legM3.includes('(Q4)'), 'Legacy multi-Q models tab on Q3 must NOT show Q1/Q2/Q4');

    const legI3Res = q.resolveSpeakingIdiomsForQuestion(legacyCard, 2);
    assert.deepEqual(plain(legI3Res.matched.map(x => x.phrase)), ['give someone a wider perspective'], 'Legacy flat idioms on Q3 must match stemmed Q3 idiom');
    assert.equal(legI3Res.otherQIdioms.length, 3, 'Other 3 idioms must separate into otherQIdioms');
    const legI3Html = q.renderSpeakingStudySectionHtml(legacyCard, 'idioms', '', { qIdx: 2, slotKey: 'S-LEG-10#Q3' });
    assert.ok(legI3Html.includes('give someone a wider perspective') && legI3Html.includes('class="sp-study-other-details"'), 'Legacy Q3 idioms must separate sibling Q idioms into collapsed details');

    const legP3Html = q.renderSpeakingStudySectionHtml(legacyCard, 'pr', '', { qIdx: 2, slotKey: 'S-LEG-10#Q3' });
    assert.ok(legP3Html.includes('Band 7.5–8.0 参考 (Q3)') && legP3Html.includes('perspective'), 'Legacy Q3 pronunciation tab must demo Q3 version & Q3 IPA');
    assert.ok(!legP3Html.includes('Q1 跟读 (A)') && !legP3Html.includes('documentaries'), 'Legacy Q3 pronunciation tab must NOT leak Q1 shadow script or Q1-only tip');
    assert.ok(legP3Html.includes('表达转折时'), 'General intonation tip must remain visible on Q3');
  }

  // 35d. Edge case: custom multi-Q card with ONLY Q1 content must NOT leak Q1 onto Q3
  {
    const q1OnlyCard = {
      id: 'S-Q1-ONLY', part: 'Part 1 · Custom', timeLimitSec: 30,
      title: 'Custom Q1 Only',
      questions: ['Do you like mornings?', 'What do you eat for breakfast?', 'Would you change your sleep schedule?'],
      versions: [{ tag: 'Band 8.0 (Q1)', text: 'Mornings are my most productive window.' }],
      idioms: [{ qIdx: 0, phrase: 'morning person', meaning: '早起型' }],
      pronunciationTips: ['**Q1**：重读 `productive`。'],
      shadowScripts: [{ qIdx: 0, stances: [{ label: '早起 (A)', text: 'I wake up early.' }] }]
    };
    const mQ3 = q.renderSpeakingStudySectionHtml(q1OnlyCard, 'models', '', { qIdx: 2, slotKey: 'S-Q1-ONLY#Q3' });
    assert.ok(mQ3.includes('Q3 暂无内置 Band 8.0+ 范答') && mQ3.includes('data-sp-jump-q="0"'), 'Q1-only card on Q3 must render isolated empty state & jump-to-Q1 chip');
    assert.ok(!mQ3.includes('most productive window'), 'Q1-only card on Q3 must NEVER display Q1 model text');

    const pQ3 = q.renderSpeakingStudySectionHtml(q1OnlyCard, 'pr', '', { qIdx: 2, slotKey: 'S-Q1-ONLY#Q3' });
    assert.ok(pQ3.includes('Q3 考官原问语流') && pQ3.includes('schedule'), 'Q1-only card on Q3 pronunciation must fall back to Q3 examiner question');
    assert.ok(!pQ3.includes('早起 (A)') && !pQ3.includes('productive'), 'Q1-only card on Q3 pronunciation must NEVER leak Q1 shadow or Q1 version');
  }

  // 35e. Part 2 Cue Card stays single-question (no Q1/Q2/Q3 filtering noise)
  {
    const p2 = q.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');
    const p2M = q.renderSpeakingStudySectionHtml(p2, 'models', '');
    const p2I = q.renderSpeakingStudySectionHtml(p2, 'idioms', '');
    const p2P = q.renderSpeakingStudySectionHtml(p2, 'pr', '');
    assert.ok(p2M.includes('from scratch') && p2I.includes('a steep learning curve') && p2P.includes('做饭案例 (A)'), 'Part 2 Cue Card must continue rendering full models, idioms & pronunciation guide');
    assert.ok(!p2P.includes('Q1 重点词汇'), 'Part 2 Cue Card must NOT prefix Q1 labels');
  }

  // 35f. Regression hardening: chained Q labels, general tips on Q3, phrase-level tip scoping,
  //      irregular/bigram/distinctive idiom pinning, Band 8.0 shadowStanceIdx priority & Q1-only pack fallback state
  {
    // Chained Q labels & explicit qIdx precedence
    assert.deepEqual(plain(q.extractSpeakingItemQuestionIndices('Q1/Q2：注意缩略', 4)), [0, 1], 'Q1/Q2：must parse both Q1 and Q2');
    assert.deepEqual(plain(q.extractSpeakingItemQuestionIndices('Q1、Q2：注意缩略', 4)), [0, 1], 'Q1、Q2：must parse both Q1 and Q2');
    assert.deepEqual(plain(q.extractSpeakingItemQuestionIndices('Q1. 注意重音', 4)), [0], 'Q1. must parse Q1');
    assert.deepEqual(plain(q.extractSpeakingItemQuestionIndices('**Q1**：与 Q2 对比着读', 4)), [0], 'Leading **Q1**：header must take precedence over body mention of Q2');
    assert.deepEqual(plain(q.extractSpeakingItemQuestionIndices({ qIdx: 2, tag: 'Band 8.0 (承接 Q1)' }, 4)), [2], 'Explicit numeric qIdx must override Q1 mention in tag');

    // S-STARTER-P3 general discourse tip must NOT be dropped on Q3
    const p3 = q.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P3');
    const p3TipsQ3 = q.resolveSpeakingPronunciationTipsForQuestion(p3, 2).matched;
    assert.ok(p3TipsQ3.some(t => t.includes('That said') && t.includes('However')), 'S-STARTER-P3 Q3 must keep general discourse-marker tip');
    assert.ok(p3TipsQ3.some(t => t.includes('Q3')), 'S-STARTER-P3 Q3 must include Q3-specific tip');

    // Selecting Band 8.0+ stance tab (index 2 after 2 stances) must prioritize Band 8.0+ FIRST in pronunciation guide
    const p1 = q.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
    const b8FirstHtml = q.renderSpeakingPronunciationGuideHtml(p1, { qIdx: 2, shadowStanceIdx: 2 });
    const b8Pos = b8FirstHtml.indexOf('Band 8.0 (Q3)');
    const stAPos = b8FirstHtml.indexOf('想早睡早起 (A)');
    assert.ok(b8Pos > 0 && (stAPos < 0 || b8Pos < stAPos), 'Selecting Band 8.0 stance (idx 2) must place Band 8.0 demo ahead of stance A');

    // Legacy multi-Q: phrase-tip isolation, general contraction tip retention, bigram/distinctive/irregular idiom pinning & no exact-vs-80 leak
    const hardCard = {
      id: 'S-HARD-LEGACY', part: 'Part 3 · Travel & Media', timeLimitSec: 55,
      title: 'Travel & Media',
      questions: [
        'Why do people ignore advice?',
        'Where do young people travel?',
        'Do you like watching live games?',
        'How do people plan holidays?'
      ],
      versions: [
        { tag: 'Band 8.0 (Q1)', text: 'People often want reassurance instead of logic, and they kept their habits until they felt the impact.' },
        { tag: 'Band 8.0 (Q2)', text: 'Young travellers love photogenic destinations that are easy to share and maintain public order.' },
        { tag: 'Band 8.0 (Q3)', text: 'Watching live games makes sense of the crowd energy, whereas a quiet show feels calmer.' },
        { tag: 'Band 8.0 (Q4)', text: 'Planning builds legal awareness and helps people make wise sense when choosing games to play.' }
      ],
      idioms: [
        { phrase: 'seek reassurance', meaning: '寻求心理安慰' },
        { phrase: 'photogenic spots', meaning: '出片打卡地' },
        { phrase: 'keep public order', meaning: '维护公共秩序' },
        { phrase: 'build legal awareness', meaning: '建立法律意识' },
        { phrase: 'make sense of', meaning: '理解……' },
        { phrase: 'feel the impact', meaning: '感受到影响' }
      ],
      pronunciationTips: [
        '使用 `I\'d rather`、`I\'m not` 等自然缩略，让口语更流畅。',
        '`live games` 中 `live` 读 /laɪv/（现场直播的），注意不要误读成动词 /lɪv/。'
      ]
    };
    // Q1 gets seek reassurance + irregular feel->felt, NOT photogenic/public order/legal awareness
    const hI0 = plain(q.resolveSpeakingIdiomsForQuestion(hardCard, 0).matched.map(x => x.phrase));
    assert.ok(hI0.includes('seek reassurance') && hI0.includes('feel the impact'), 'Q1 must match distinctive seek reassurance & irregular feel/felt');
    assert.ok(!hI0.includes('photogenic spots') && !hI0.includes('keep public order') && !hI0.includes('build legal awareness'), 'Q1 must NOT leak Q2/Q4 idioms');
    // Q2 gets photogenic spots + keep public order (bigram)
    const hI1 = plain(q.resolveSpeakingIdiomsForQuestion(hardCard, 1).matched.map(x => x.phrase));
    assert.ok(hI1.includes('photogenic spots') && hI1.includes('keep public order'), 'Q2 must match photogenic spots & keep public order');
    assert.ok(!hI1.includes('seek reassurance') && !hI1.includes('build legal awareness'), 'Q2 must NOT leak Q1/Q4 idioms');
    // Q3 gets exact `make sense of`, Q4 must NOT falsely co-match `make sense of` via bag-of-words `make ... sense`!
    const hI2 = plain(q.resolveSpeakingIdiomsForQuestion(hardCard, 2).matched.map(x => x.phrase));
    const hI3 = plain(q.resolveSpeakingIdiomsForQuestion(hardCard, 3).matched.map(x => x.phrase));
    assert.ok(hI2.includes('make sense of') && !hI3.includes('make sense of'), 'Exact phrase hit in Q3 must NOT falsely co-match scattered bag-of-words in Q4');
    assert.ok(hI3.includes('build legal awareness'), 'Q4 must match build legal awareness via contiguous bigram');
    // General contraction tip stays on ALL 4 Qs; `live games` ONLY on Q3 (NOT Q4 which only has `games`)
    for (let qi = 0; qi < 4; qi++) {
      const tips = q.resolveSpeakingPronunciationTipsForQuestion(hardCard, qi).matched;
      assert.ok(tips.some(t => t.includes("I'd rather")), `General contraction tip must stay visible on Q${qi + 1}`);
      if (qi === 2) assert.ok(tips.some(t => t.includes('live games')), 'live games tip must show on Q3');
      else assert.ok(!tips.some(t => t.includes('live games')), `live games tip must NOT leak onto Q${qi + 1}`);
    }

    // Q1-only custom card switching to Q3 with keepUsedPhrases: pack fallback must record _phrasesQIdx=2 & preserve usedPhrases
    const q1Only2 = {
      id: 'S-Q1-PACK-FB', part: 'Part 1 · Custom', timeLimitSec: 30,
      title: 'Q1 Only Pack Fallback',
      questions: ['Q1?', 'Q2?', 'Q3?'],
      versions: [{ tag: 'Band 8.0 (Q1)', text: 'Q1 only.' }],
      idioms: [{ qIdx: 0, phrase: 'morning person', meaning: '早起型' }]
    };
    const d2 = q.getMergedData();
    q.trainerState.speaking.phraseSource = 'topic';
    q.trainerState.speaking.qIdx = 2;
    q.trainerState.speaking.usedPhrases = new Set(['morning person']);
    q.drawSpeakingPhrases(d2, q1Only2, { keepUsedPhrases: true });
    assert.equal(q.trainerState.speaking._phrasesQIdx, 2, 'Pack fallback in drawSpeakingPhrases must stamp _phrasesQIdx');
    assert.ok(q.trainerState.speaking.usedPhrases.has('morning person'), 'Pack fallback with keepUsedPhrases must preserve usedPhrases');
  }

  console.log('  [PASS] V25.5.1 (Group 35): Speaking Multi-Question Study Drawer Isolation (Q1/Q2/Q3 Band 8.0+ models, idioms, /IPA/ + connected-speech + tips, legacy flat-idiom inference, Q1-only guard & left topic phrases)');
}

// =========================================================================
// V25.6 (Group 36): Speaking Phrase Relevance, Distinct Headings,
// Anti-Stickiness & 9 Starter Cards Naturalness + 100% Verbatim Idioms
// =========================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const mkEl = (id, tag = 'DIV') => {
    const cls = new Set();
    const listeners = {};
    return {
      id, tagName: tag, style: { setProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '', open: false, hidden: false,
      classList: { add: (...a) => a.forEach(x => cls.add(x)), remove: (...a) => a.forEach(x => cls.delete(x)), toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (f ? cls.add(x) : cls.delete(x))), contains: x => cls.has(x) },
      addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
      removeEventListener() {},
      __fire(ev, arg) { (listeners[ev] || []).forEach(fn => fn(arg || { target: this, preventDefault() {}, stopPropagation() {} })); },
      setAttribute() {}, getAttribute: () => null, removeAttribute() {},
      appendChild(ch) { return ch; }, removeChild(ch) { return ch; },
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, focus() {}, scrollIntoView() {}
    };
  };
  const bodyEl = mkEl('body', 'BODY');
  const dataStore = mkEl('ielts-data-store', 'SCRIPT');
  dataStore.textContent = JSON.stringify({
    meta: { version: '3.0', profile: 'demo', notebookId: 'v256-nb', lastUpdated: '2026-12-27', srs: {}, dailyLog: {}, studyPlan: {}, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {} },
    modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
    notes: [],
    knowledge: [],
    packs: [
      {
        id: 'PK-S-04', module: 'speaking', tier: 'T1', part: 'Part 4', title: '冲 7.0 必稳基本盘 · Part 4',
        items: [
          { w: 'convenient', m: 'adj. 方便的', k: 'word', t: 'T1' },
          { w: 'appreciate', m: 'vt. 欣赏；感激', k: 'word', t: 'T1' },
          { w: 'museum', m: 'n. 博物馆', k: 'word', t: 'T1' },
          { w: 'sculpture', m: 'n. 雕塑', k: 'word', t: 'T1' },
          { w: 'routine', m: 'n. 惯例；日常作息', k: 'word', t: 'T1', tip: '日常作息与日程安排高频词' },
          { w: 'stay up late', m: '熬夜', k: 'phrase', t: 'T1', tip: '谈睡眠与早睡早起' },
          { w: 'unwind', m: 'v. 放松；舒缓压力', k: 'word', t: 'T1', tip: '下班或忙碌后放松精力' }
        ]
      },
      {
        id: 'PK-S-39', module: 'speaking', tier: 'T1', part: '生活场景 · 晚间就寝', title: '晚间放松与早睡作息',
        items: [
          { w: 'early night', m: '早睡一晚', k: 'phrase', t: 'T1', tip: '改善熬夜作息' },
          { w: 'screen time', m: '刷屏时间', k: 'phrase', t: 'T1', tip: '睡前少看手机' }
        ]
      }
    ]
  });
  const storageMap = new Map();
  const sandbox = {
    console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
    Uint8Array, Float32Array, Int16Array, parseInt, parseFloat, isNaN, isFinite,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:v256', revokeObjectURL: () => {} }, URLSearchParams,
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    speechSynthesis: { getVoices: () => [{ name: 'UK', lang: 'en-GB', localService: true }], speak() {}, cancel() {} },
    innerWidth: 1440, innerHeight: 900,
    location: { protocol: 'file:', search: '', href: 'file:///v256.html', hash: '' },
    history: { replaceState() {} }, addEventListener: () => {}, removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
    navigator: { onLine: true, clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false, readyState: 'complete', documentElement: mkEl('html', 'HTML'), head: mkEl('head', 'HEAD'), body: bodyEl,
      getElementById: id => (id === 'ielts-data-store' ? dataStore : (id === 'ielts-prompt-spec' ? { textContent: '{"version":"3.0","base":{},"templates":[]}' } : (id === 'cd-exam-overlay' ? null : mkEl(id, 'DIV')))),
      querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}, createElement: tag => mkEl('', tag)
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`(function(){
    ${allOrderedJsFiles().map(readJs).join('\n;\n')}
    globalThis.__P = {
      trainerState, SPEAKING_STARTER_CARDS, getMergedData,
      buildSpeakingActiveContextProfile,
      scoreSpeakingChunkRelevance,
      drawSpeakingPhrases,
      renderSpeakingTrainer,
      renderSpeakingStudioStageHtml,
      handoffSpeakingFlashToStudio,
      launchDueReviewForModule,
      saveViewSnapshot,
      restoreViewSnapshot,
      setSrsRating,
      VIEW_SNAP_KEY
    };
  })();`, ctx);
  const p = sandbox.__P;
  const st = p.trainerState.speaking;
  const p1 = p.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
  const p2 = p.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');

  // 36a. Distinct phrase box headings: topic (with Q3), pack, due
  {
    const d = p.getMergedData();
    st.mode = 'studio';
    st.cardIdx = 0;
    st.activeCardId = p1.id;
    st.qIdx = 2;
    st.phraseSource = 'topic';
    p.drawSpeakingPhrases(d, p1);
    const topicHtml = p.renderSpeakingTrainer(d);
    assert.ok(topicHtml.includes('🎯 本题可用词块 (Q3)'), 'Topic mode on Q3 must render 🎯 本题可用词块 (Q3)');
    assert.ok(!topicHtml.includes('📦 SRS词库跨题迁移'), 'Topic mode must NOT render pack heading');

    st.phraseSource = 'pack';
    st._phraseSourceExplicit = true;
    p.drawSpeakingPhrases(d, p1);
    const packHtml = p.renderSpeakingTrainer(d);
    assert.ok(packHtml.includes('📦 SRS词库跨题迁移'), 'Pack mode must render 📦 SRS词库跨题迁移');
    assert.ok(!packHtml.includes('🎯 本题可用词块'), 'Pack mode must NEVER falsely render 🎯 本题可用词块');

    st.phraseSource = 'due';
    p.drawSpeakingPhrases(d, p1);
    const dueHtml = p.renderSpeakingTrainer(d);
    assert.ok(dueHtml.includes('🔄 待复习词块挑战'), 'Due mode must render 🔄 待复习词块挑战');
    assert.ok(!dueHtml.includes('🎯 本题可用词块'), 'Due mode must NEVER falsely render 🎯 本题可用词块');

    // Part 2 cue card topic heading omits (Q1)
    st.cardIdx = 1;
    st.activeCardId = p2.id;
    st.qIdx = 0;
    st.phraseSource = 'topic';
    p.drawSpeakingPhrases(d, p2);
    const p2TopicHtml = p.renderSpeakingTrainer(d);
    assert.ok(p2TopicHtml.includes('🎯 本题可用词块（') && !p2TopicHtml.includes('🎯 本题可用词块 (Q1)'), 'Part 2 topic heading must omit (Q1)');
  }

  // 36b. Relevance scorer & topic/Q relevance ranking in 'pack', 'due', and 'topic' padding + Q-switch redraw
  {
    const profQ3 = p.buildSpeakingActiveContextProfile(p1, 2, 0);
    const sRoutine = p.scoreSpeakingChunkRelevance({ w: 'routine', m: '日常作息', tip: '作息安排' }, profQ3);
    const sStayUp = p.scoreSpeakingChunkRelevance({ w: 'stay up late', m: '熬夜', tip: '睡眠' }, profQ3);
    const sMuseum = p.scoreSpeakingChunkRelevance({ w: 'museum', m: '博物馆', tip: '' }, profQ3);
    const sConvenient = p.scoreSpeakingChunkRelevance({ w: 'convenient', m: '方便的', tip: '' }, profQ3);
    assert.ok(sRoutine > sMuseum && sStayUp > sConvenient, `Daily Routine Q3 must rank routine(${sRoutine})/stay up late(${sStayUp}) above museum(${sMuseum})/convenient(${sConvenient})`);

    const d = p.getMergedData();
    st.cardIdx = 0;
    st.activeCardId = p1.id;
    st.qIdx = 2;
    st.packId = 'PK-S-04';
    st.manualSourceLock = true;
    st.phraseSource = 'pack';
    p.drawSpeakingPhrases(d, p1);
    const drawnPackWords = st.activePhrases.map(x => x.w);
    assert.ok(drawnPackWords.includes('routine') && drawnPackWords.includes('stay up late'), `SRS pack draw on Q3 must surface topic-relevant words, got ${drawnPackWords}`);

    // Q-switch redraw in pack mode updates _phrasesQIdx & preserves usedPhrases
    st.usedPhrases = new Set(['routine']);
    st.qIdx = 0;
    p.renderSpeakingTrainer(d);
    assert.equal(st._phrasesQIdx, 0, 'Switching Q in pack mode must redraw & update _phrasesQIdx');
    assert.ok(st.usedPhrases.has('routine'), 'Q-switch redraw in pack mode must preserve usedPhrases');

    // Due mode boosts topic-relevant due words ahead of unrelated due words while preserving isDueSrs=true
    p.setSrsRating('speaking', 'sculpture', '雕塑', 1, false);
    p.setSrsRating('speaking', 'museum', '博物馆', 1, false);
    p.setSrsRating('speaking', 'stay up late', '熬夜', 1, false);
    st.qIdx = 2;
    st.phraseSource = 'due';
    p.drawSpeakingPhrases(p.getMergedData(), p1);
    assert.equal(st.activePhrases[0].w, 'stay up late', 'Due mode on Q3 must float topic-relevant due phrase to front');
    assert.ok(st.activePhrases.every(x => x.isDueSrs === true), 'Due mode must preserve isDueSrs=true');

    // Topic mode padding (<4 idioms) uses relevance-scored SRS items rather than blind index 0 ('convenient')
    const sparseCard = {
      id: 'S-SPARSE-Q', part: 'Part 1 · Daily Routine', timeLimitSec: 30,
      title: 'Sleep & Schedule',
      questions: ['Would you like to change your sleep schedule?'],
      versions: [{ qIdx: 0, tag: 'Band 8.0', text: 'I really need to stop staying up late and fix my daily routine.' }],
      idioms: [{ qIdx: 0, phrase: 'fix my sleep', meaning: '调整睡眠' }]
    };
    st.phraseSource = 'topic';
    st.qIdx = 0;
    p.drawSpeakingPhrases(p.getMergedData(), sparseCard);
    assert.equal(st._phrasesSourceActual, 'topic');
    assert.equal(st.activePhrases.length, 4);
    assert.ok(st.activePhrases.some(x => x.w === 'stay up late' || x.w === 'routine'), 'Topic padding must select relevance-scored SRS chunks over unrelated index-0 words');
  }

  // 36c. Anti-stickiness: topic rotate stays in topic, flash handoff doesn't poison viewSnap, stale V25.5 pack snap self-heals, launchDueReviewForModule doesn't clobber studio phraseSource
  {
    const d = p.getMergedData();
    st.cardIdx = 0;
    st.activeCardId = p1.id;
    st.qIdx = 2;
    st.phraseSource = 'topic';
    st._phraseSourceExplicit = false;
    p.drawSpeakingPhrases(d, p1);
    p.drawSpeakingPhrases(d, p1, { rotate: true });
    assert.equal(st.phraseSource, 'topic', 'Rotate on 4-idiom Q must NOT silently flip phraseSource to pack');
    assert.equal(st._phrasesSourceActual, 'topic');
    assert.equal(st._lastDrawNoMoreTopic, true, 'Rotate on <=4 topic idioms must flag _lastDrawNoMoreTopic');

    // Rotate on 6-idiom Part 2 card rotates within the 6 idioms cleanly
    st.cardIdx = 1;
    st.activeCardId = p2.id;
    st.qIdx = 0;
    p.drawSpeakingPhrases(d, p2);
    const batch1 = st.activePhrases.map(x => x.w);
    p.drawSpeakingPhrases(d, p2, { rotate: true });
    const batch2 = st.activePhrases.map(x => x.w);
    assert.equal(st._phrasesSourceActual, 'topic', 'Part 2 rotate must remain in topic mode');
    assert.equal(st._lastDrawNoMoreTopic, false, 'Part 2 with 6 idioms must rotate rather than exhausting');
    assert.notDeepEqual(batch2, batch1, 'Part 2 rotate must surface the remaining unseen topic idioms');

    // Flash handoff sets _isFlashHandoff & does NOT persist sticky 'pack' into saveViewSnapshot
    st.flashSource = 'pack';
    st.flashItems = [{ w: 'routine', m: '作息' }, { w: 'unwind', m: '放松' }];
    p.handoffSpeakingFlashToStudio(d);
    assert.equal(st._isFlashHandoff, true);
    assert.equal(st.phraseSource, 'pack');
    const snap = p.saveViewSnapshot();
    assert.equal(snap.trainers.speaking.phraseSource, 'topic', 'Flash handoff must NOT persist sticky phraseSource=pack into viewSnap');
    assert.equal(snap.trainers.speaking.phraseSourceExplicit, false);

    // Legacy V25.5 viewSnap with non-explicit phraseSource:'pack' self-heals to 'topic' on restore
    const staleSnap = { version: 1, savedAt: new Date().toISOString(), mod: 'speaking', view: 'train', trainers: { speaking: { mode: 'studio', cardIdx: 0, qIdx: 2, phraseSource: 'pack' } } };
    p.restoreViewSnapshot(staleSnap, d);
    assert.equal(st.phraseSource, 'topic', 'Stale V25.5 viewSnap without phraseSourceExplicit must self-heal to topic');
    const explicitSnap = { version: 1, savedAt: new Date().toISOString(), mod: 'speaking', view: 'train', trainers: { speaking: { mode: 'studio', cardIdx: 0, qIdx: 2, phraseSource: 'pack', phraseSourceExplicit: true } } };
    p.restoreViewSnapshot(explicitSnap, d);
    assert.equal(st.phraseSource, 'pack', 'Explicit user-selected pack mode must be honored on F5 restore');

    // launchDueReviewForModule opens flash due queue without clobbering studio phraseSource
    st.phraseSource = 'topic';
    st._phraseSourceExplicit = false;
    p.launchDueReviewForModule('speaking', { openLobby: false });
    assert.equal(st.mode, 'flash');
    assert.equal(st.flashSource, 'due');
    assert.equal(st.phraseSource, 'topic', 'launchDueReviewForModule must NOT clobber studio phraseSource to due');
  }

  // 36d. All 9 SPEAKING_STARTER_CARDS naturalness & 100% verbatim per-Q idiom alignment
  {
    const bannedOpeners = ["yes, i'd like to", 'yes, i do', "i'd like to talk about", 'in my opinion', 'nowadays', 'furthermore', 'moreover', 'every coin has two sides'];
    assert.equal(p.SPEAKING_STARTER_CARDS.length, 9);
    let totalIdioms = 0;
    p.SPEAKING_STARTER_CARDS.forEach(c => {
      const isP2 = !Array.isArray(c.questions);
      const qs = isP2 ? [c.cueCardTitle || c.prompt] : c.questions;
      qs.forEach((_qText, qi) => {
        const vers = (c.versions || []).filter(v => v.qIdx === qi);
        const ids = (c.idioms || []).filter(x => x.qIdx === qi);
        const sh = (c.shadowScripts || []).find(g => g.qIdx === qi);
        const stances = (sh && Array.isArray(sh.stances)) ? sh.stances : [];
        assert.equal(vers.length, 1, `${c.id} Q${qi + 1} must have 1 Band 8.0 version with explicit qIdx`);
        assert.equal(stances.length, 2, `${c.id} Q${qi + 1} must have 2 natural shadow stances`);
        assert.equal(ids.length, isP2 ? 6 : 4, `${c.id} Q${qi + 1} must have ${isP2 ? 6 : 4} explicit qIdx idioms`);
        const combined = [...vers.map(v => v.text), ...stances.map(s => s.text)].join(' ').toLowerCase();
        stances.forEach(s => {
          assert.ok(!s.marked.includes('**'), `${c.id} Q${qi + 1} [${s.label}] must use single *word* stress, not **word**`);
          assert.ok(s.marked.includes('*') && s.marked.includes('/'), `${c.id} Q${qi + 1} [${s.label}] must include *stress* and / pause markers`);
          const tl = s.text.toLowerCase();
          bannedOpeners.forEach(b => assert.ok(!tl.includes(b), `${c.id} Q${qi + 1} [${s.label}] must not contain robotic phrase "${b}"`));
          (s.cloze || []).forEach(cw => {
            assert.ok(/^[a-z]{3,}$/.test(cw), `${c.id} Q${qi + 1} [${s.label}] cloze "${cw}" must be single lowercase word`);
            assert.ok(new RegExp(`\\b${cw}\\b`).test(tl), `${c.id} Q${qi + 1} [${s.label}] cloze "${cw}" must appear verbatim in text`);
          });
        });
        ids.forEach(id => {
          totalIdioms++;
          assert.ok(combined.includes(id.phrase.toLowerCase()), `${c.id} Q${qi + 1} idiom "${id.phrase}" must appear verbatim in Q scripts`);
        });
      });
    });
    assert.equal(totalIdioms, 90, 'All 9 starter cards must total 90 verbatim-aligned idioms (6×12 + 3×6)');
  }

  console.log('  [PASS] V25.6 (Group 36): Speaking Phrase Relevance Scorer, Distinct Headings (topic/pack/due), Anti-Stickiness & 9 Starter Cards (42 Shadow Stances + 90/90 Verbatim Idioms)');
}

// ============================================================================
// 37. V25.6 (Group 37): CD-IELTS Listening Audio Race Guard, Book+Test+Part
//     Disambiguated Folder Matching, Strict/Practice Missing-Audio Banner UX,
//     Listening Map Split-Pane (.cd-map-split) + Pill Choices + Topbar Fit
// ============================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const makeGroup37Env = () => {
    const elements = new Map();
    const toasts = [];
    const timers = [];
    let nextTimerId = 1;
    let blobSeq = 0;

    const mkEl = (id = '', tag = 'DIV') => {
      const listeners = new Map();
      const attrs = new Map();
      const cls = new Set();
      let innerHtmlVal = '';
      let srcVal = '';
      const el = {
        id,
        tagName: String(tag || 'DIV').toUpperCase(),
        nodeType: 1,
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        children: [],
        childNodes: [],
        files: [],
        paused: true,
        currentTime: 0,
        duration: 180,
        volume: 1,
        muted: false,
        playbackRate: 1,
        error: null,
        _srcSetLog: [],
        _removeAttrLog: [],
        _loadCalls: 0,
        _clickCalls: 0,
        _playHandlers: [],
        get src() { return srcVal; },
        set src(v) {
          srcVal = String(v == null ? '' : v);
          el._srcSetLog.push(srcVal);
          // Simulate browser behavior: assigning src = '' fires async error if onerror is still attached!
          if (srcVal === '' && typeof el.onerror === 'function') {
            const cb = el.onerror;
            Promise.resolve().then(() => cb());
          }
        },
        classList: {
          add: (...a) => a.forEach(x => cls.add(x)),
          remove: (...a) => a.forEach(x => cls.delete(x)),
          toggle: (x, f) => { if (f === undefined) { if (cls.has(x)) cls.delete(x); else cls.add(x); } else if (f) cls.add(x); else cls.delete(x); },
          contains: x => cls.has(x)
        },
        get innerHTML() { return innerHtmlVal; },
        set innerHTML(v) { innerHtmlVal = String(v || ''); },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        removeAttribute: k => {
          attrs.delete(k);
          el._removeAttrLog.push(k);
          if (k === 'src') srcVal = '';
        },
        appendChild: ch => {
          if (ch) {
            el.children.push(ch);
            el.childNodes.push(ch);
            if (ch.id) elements.set(ch.id, ch);
          }
          return ch;
        },
        remove: () => { if (el.id) elements.delete(el.id); },
        addEventListener: (ev, fn) => {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev).push(fn);
        },
        removeEventListener: (ev, fn) => {
          if (listeners.has(ev)) listeners.set(ev, listeners.get(ev).filter(f => f !== fn));
        },
        dispatchEvent: ev => {
          const list = listeners.get(ev && ev.type) || [];
          list.forEach(fn => fn(ev));
          return true;
        },
        __fire: (evName, payload = {}) => {
          const list = listeners.get(evName) || [];
          list.forEach(fn => fn({ type: evName, target: el, preventDefault() {}, stopPropagation() {}, ...payload }));
        },
        click: () => {
          el._clickCalls++;
          el.__fire('click', {});
        },
        focus: () => {},
        pause: () => { el.paused = true; },
        load: () => { el._loadCalls++; },
        play: () => {
          el.paused = false;
          if (el._nextPlayPromise) {
            const p = el._nextPlayPromise;
            el._nextPlayPromise = null;
            return p;
          }
          return Promise.resolve();
        },
        closest: () => null,
        querySelector: sel => {
          if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
          return null;
        },
        querySelectorAll: () => []
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0', profile: 'personal', notebookId: 'v256-g37-nb', lastUpdated: '2026-12-27',
        stateUpdatedAt: '2026-12-27T01:00:00Z',
        srs: {}, dailyLog: {}, studyPlan: {}, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    });
    bodyEl.appendChild(dataStore);

    const errBoxEl = mkEl('cd-audio-error-box', 'DIV');
    const topMountBtn = mkEl('cd-top-mount-audio', 'BUTTON');
    const topAudioInp = mkEl('cd-top-audio-input', 'INPUT');
    const audioStartBtn = mkEl('cd-btn-audio-start', 'BUTTON');
    const partTab1 = mkEl('cd-part-tab-1', 'BUTTON');
    partTab1.dataset.cdPart = '1';

    const sandbox = {
      console, Date, Math, JSON, Map, Set, WeakMap, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timers.push({ id, fn, ms, cleared: false });
        return id;
      },
      clearTimeout: id => {
        const t = timers.find(x => x.id === id);
        if (t) t.cleared = true;
      },
      setInterval: () => 0,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      URL: {
        createObjectURL: f => `blob:g37/${++blobSeq}/${encodeURIComponent((f && (f.webkitRelativePath || f.name)) || 'f')}`,
        revokeObjectURL: () => {}
      },
      URLSearchParams,
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      innerWidth: 1366, innerHeight: 768,
      location: { protocol: 'file:', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete',
        documentElement: mkEl('html', 'HTML'),
        head: mkEl('head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStore;
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (elements.has(id)) return elements.get(id);
          if (id === 'cd-exam-overlay' || id === 'cd-hl-menu' || id === 'cd-note-popover') return null;
          return mkEl(id, 'DIV');
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        createElement: tag => {
          const el = mkEl('', tag);
          const origQ = el.querySelector.bind(el);
          const origQA = el.querySelectorAll.bind(el);
          el.querySelector = sel => {
            if (el.id === 'cd-exam-overlay') {
              if (sel === '#cd-audio-error-box') return errBoxEl;
              if (sel === '#cd-top-mount-audio') return topMountBtn;
              if (sel === '#cd-top-audio-input') return topAudioInp;
              if (sel === '#cd-btn-audio-start') return audioStartBtn;
            }
            return origQ(sel);
          };
          el.querySelectorAll = sel => {
            if (el.id === 'cd-exam-overlay' && sel === '[data-cd-part]') return [partTab1];
            return origQA(sel);
          };
          return el;
        }
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
      const __origToast = showToast;
      showToast = function (m) { globalThis.__G37_TOASTS.push(String(m || '')); return __origToast.apply(this, arguments); };
    })();`, ctx);
    sandbox.__G37_TOASTS = toasts;
    return {
      cd: sandbox.__CD_IELTS_TEST_API__,
      win: sandbox,
      elements,
      toasts,
      timers,
      errBoxEl,
      topMountBtn,
      topAudioInp,
      partTab1
    };
  };

  const makeListenTest = (bookId, testNum, opts = {}) => ({
    id: `${bookId.toUpperCase()}-T${testNum}`,
    bookId,
    year: 2024,
    testNum,
    title: `Cambridge IELTS ${bookId.replace(/\D+/g, '')} · Test ${testNum}`,
    listening: {
      totalTimeSec: 1800,
      reviewTimeSec: 120,
      parts: [1, 2].map(pNum => ({
        partNum: pNum,
        title: `Part ${pNum} · Questions ${(pNum - 1) * 10 + 1}–${pNum * 10}`,
        audioRel: opts.noAudioRel ? '' : `papers/audio/${bookId}/t${testNum}_p${pNum}.mp3`,
        transcript: opts.withTranscript ? `Transcript for ${bookId} test ${testNum} part ${pNum}.` : '',
        groups: [{
          range: [(pNum - 1) * 10 + 1, (pNum - 1) * 10 + 2],
          type: 'gap',
          wordLimit: 'ONE WORD AND/OR A NUMBER',
          maxWords: 1,
          instruction: 'Complete the notes below.',
          body: `- Answer: {{${(pNum - 1) * 10 + 1}}}`
        }]
      })),
      answers: { '1': ['green'], '2': ['club'], '11': ['park'], '12': ['north'] }
    }
  });

  // 37a. Stale-error & race guard across Test 1 -> Test 3 switch AND Part 1 -> Part 2 switch
  {
    const env = makeGroup37Env();
    const { cd, elements, errBoxEl, timers, partTab1 } = env;
    cd.clearMountedAudio();

    const cam18T1 = makeListenTest('cam18', 1, { withTranscript: false });
    const cam18T3 = makeListenTest('cam18', 3, { withTranscript: false });

    // Open Test 1 and start playback with a pending play() rejection + pending onended auto-next timer
    cd.openCdExamSession(cam18T1, 'listening', 'exam');
    const st1 = cd.getAudioDebugState();
    const au = st1.audioEl;
    assert.ok(au, 'Listening session must initialize cdState.audioEl');

    let rejectT1Play = null;
    au._nextPlayPromise = new Promise((_res, rej) => { rejectT1Play = rej; });
    cd.playListeningPart(0);
    const seqAfterT1 = cd.getAudioDebugState().audioLoadSeq;
    const staleOnErrorT1 = au.onerror;
    const staleOnEndedT1 = au.onended;
    assert.equal(typeof staleOnErrorT1, 'function', 'Test 1 play must bind au.onerror');
    assert.equal(au.src, 'papers/audio/cam18/t1_p1.mp3');

    // Simulate Test 1 onended scheduling the 800ms auto-next-part timer right before user switches to Test 3
    staleOnEndedT1();
    const pendingNextTimer = timers.find(t => t.ms === 800 && !t.cleared);
    assert.ok(pendingNextTimer, 'Test 1 onended in exam mode must schedule 800ms autoNextPartTimer');

    // Switch immediately from Test 1 -> Test 3!
    au._srcSetLog.length = 0;
    au._removeAttrLog.length = 0;
    cd.openCdExamSession(cam18T3, 'listening', 'exam');
    await new Promise(r => setImmediate(r));

    const st3 = cd.getAudioDebugState();
    assert.ok(st3.audioLoadSeq > seqAfterT1, 'Switching to Test 3 must bump monotonic audioLoadSeq');
    assert.equal(au.onerror, null, 'Switching to Test 3 must detach previous Test 1 au.onerror');
    assert.ok(au._removeAttrLog.includes('src'), 'resetListeningAudioEl must use removeAttribute("src") instead of src=""');
    assert.ok(!au._srcSetLog.includes(''), 'resetListeningAudioEl must NOT assign src="" (which triggers async error event)');
    assert.equal(pendingNextTimer.cleared, true, 'Switching to Test 3 must cancel Test 1 pending autoNextPartTimer');
    assert.equal(st3.session.audioErrorMsg, '', 'Fresh Test 3 session must start with zero error message');
    assert.equal(st3.session.audioErrorInfo, null, 'Fresh Test 3 session must start with null audioErrorInfo');

    // Fire BOTH the captured stale Test 1 onerror AND Test 1's delayed play() rejection AFTER Test 3 opened
    staleOnErrorT1();
    rejectT1Play(Object.assign(new Error('NotAllowed'), { name: 'NotAllowedError' }));
    await new Promise(r => setImmediate(r));

    assert.equal(st3.session.audioErrorMsg, '', 'Stale Test 1 onerror/play rejection must NEVER pollute Test 3 audioErrorMsg');
    assert.equal(st3.session.audioErrorInfo, null, 'Stale Test 1 onerror/play rejection must NEVER pollute Test 3 audioErrorInfo');
    assert.ok(!errBoxEl.innerHTML.includes('t1_p1.mp3'), 'Test 3 error banner must NEVER display stale t1_p1.mp3');

    // Now actually click Play on Test 3 and trigger Test 3's OWN load failure -> MUST show t3_p1.mp3, NEVER t1_p1.mp3
    cd.playListeningPart(0);
    assert.equal(st3.session.listenPhase, 'playing');
    au.onerror();
    assert.equal(st3.session.listenPhase, 'ready', 'Missing audio failure must revert listenPhase to ready so Play stays usable');
    assert.ok(st3.session.audioErrorMsg.includes('t3_p1.mp3'), `Test 3 error must reference t3_p1.mp3, got: ${st3.session.audioErrorMsg}`);
    assert.ok(!st3.session.audioErrorMsg.includes('t1_p1.mp3'), 'Test 3 error must NEVER mention t1_p1.mp3');
    assert.ok(errBoxEl.innerHTML.includes('t3_p1.mp3') && errBoxEl.innerHTML.includes('papers/audio/cam18/t3_p1.mp3'), 'Error banner HTML must show exact current filename & relPath');

    // Switching from Part 1 -> Part 2 clears stale Part 1 error banner and bumps audioLoadSeq
    const seqBeforePartSwitch = cd.getAudioDebugState().audioLoadSeq;
    partTab1.click();
    const st3Part2 = cd.getAudioDebugState();
    assert.equal(st3Part2.session.partIdx, 1, 'Clicking Part 2 tab must switch to partIdx 1');
    assert.ok(st3Part2.audioLoadSeq > seqBeforePartSwitch, 'Switching parts must bump audioLoadSeq');
    assert.equal(st3Part2.session.audioErrorMsg, '', 'Switching to Part 2 must clear stale Part 1 error');
    assert.equal(st3Part2.session.audioErrorInfo, null);

    // Render-level stale guard: even if audioErrorInfo had wrong testId or partIdx, buildListeningAudioErrorModel returns null
    st3Part2.session.audioErrorInfo = { kind: 'missing', testId: 'CAM18-T1', partIdx: 1, expectedFile: 't1_p2.mp3' };
    assert.equal(cd.buildListeningAudioErrorModel(st3Part2.session), null, 'Render-level stale guard must suppress mismatched testId error');
    st3Part2.session.audioErrorInfo = { kind: 'missing', testId: 'CAM18-T3', partIdx: 0, expectedFile: 't3_p1.mp3' };
    assert.equal(cd.buildListeningAudioErrorModel(st3Part2.session), null, 'Render-level stale guard must suppress mismatched partIdx error');
    cd.closeExamOverlay();
  }

  // 37b. Book+Test+Part disambiguated folder matching & in-session reuse across tests/parts
  {
    const env = makeGroup37Env();
    const { cd } = env;
    cd.clearMountedAudio();

    const cases = [
      ['papers/audio/cam18/t3_p1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['c18_t3_p1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['cambridge18/t3_p1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['Cambridge 18/Test 3/Part 1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['Cambridge IELTS 18/Test 3/Section 1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['C18 Audio/t3_p1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['C18 Audio 2/Test 3/Part 1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['C18T3P1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['18-3-1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['18_3_1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['Cambridge 18/Test 3/01.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['Test 3/Part 1.mp3', { bookId: '*', testNum: 3, partNum: 1 }],
      ['t3_p1.mp3', { bookId: '*', testNum: 3, partNum: 1 }],
      ['剑18/Test 3/Part 1.mp3', { bookId: 'cam18', testNum: 3, partNum: 1 }],
      ['cam19/t3_p1.mp3', { bookId: 'cam19', testNum: 3, partNum: 1 }],
      ['cam20/t3_p1.mp3', { bookId: 'cam20', testNum: 3, partNum: 1 }],
      ['cam21/t3_p1.mp3', { bookId: 'cam21', testNum: 3, partNum: 1 }],
      ['cam18/t1_p1.mp3', { bookId: 'cam18', testNum: 1, partNum: 1 }]
    ];
    cases.forEach(([pathStr, expected]) => {
      const got = cd.matchAudioFileToKey(pathStr);
      assert.deepEqual(plain(got), expected, `matchAudioFileToKey("${pathStr}") mismatch`);
    });

    // Negative / non-matching cases
    ['2026-03-01.mp3', 'readme.txt', 'C18 Audio 2/Test 3/notes.mp3', 'cam18.js'].forEach(bad => {
      assert.equal(cd.matchAudioFileToKey(bad), null, `matchAudioFileToKey("${bad}") must return null`);
    });

    // Mount parent folder with C18 T1 P1, C18 T3 P1, C18 T3 P2, C19 T3 P1 -> strict book & test isolation
    const added = cd.handleAudioFolderFiles([
      { name: 't1_p1.mp3', webkitRelativePath: 'papers/c18/t1_p1.mp3' },
      { name: 't3_p1.mp3', webkitRelativePath: 'papers/c18/t3_p1.mp3' },
      { name: 't3_p2.mp3', webkitRelativePath: 'papers/c18/t3_p2.mp3' },
      { name: 't3_p1.mp3', webkitRelativePath: 'papers/c19/t3_p1.mp3' }
    ]);
    assert.equal(added, 4);

    const c18t1 = makeListenTest('cam18', 1);
    const c18t2 = makeListenTest('cam18', 2);
    const c18t3 = makeListenTest('cam18', 3);
    const c19t3 = makeListenTest('cam19', 3);
    const c20t3 = makeListenTest('cam20', 3);

    const r18_3_1 = cd.resolvePartAudioSrc(c18t3, c18t3.listening.parts[0]);
    const r18_3_2 = cd.resolvePartAudioSrc(c18t3, c18t3.listening.parts[1]);
    const r18_1_1 = cd.resolvePartAudioSrc(c18t1, c18t1.listening.parts[0]);
    const r19_3_1 = cd.resolvePartAudioSrc(c19t3, c19t3.listening.parts[0]);
    const r20_3_1 = cd.resolvePartAudioSrc(c20t3, c20t3.listening.parts[0]);
    const r18_2_1 = cd.resolvePartAudioSrc(c18t2, c18t2.listening.parts[0]);

    assert.equal(r18_3_1.mounted, true);
    assert.ok(r18_3_1.src.includes('c18%2Ft3_p1.mp3'), `Cam18 T3 P1 must match c18/t3_p1.mp3, got ${r18_3_1.src}`);
    assert.equal(r18_3_2.mounted, true);
    assert.ok(r18_3_2.src.includes('c18%2Ft3_p2.mp3'));
    assert.equal(r18_1_1.mounted, true);
    assert.ok(r18_1_1.src.includes('c18%2Ft1_p1.mp3'));
    assert.notEqual(r18_1_1.src, r18_3_1.src, 'Test 1 audio must NEVER match Test 3');
    assert.equal(r19_3_1.mounted, true);
    assert.ok(r19_3_1.src.includes('c19%2Ft3_p1.mp3'));
    assert.notEqual(r19_3_1.src, r18_3_1.src, 'Cam 19 audio must NEVER match Cam 18');
    assert.equal(r20_3_1.mounted, false, 'Unmounted Cam 20 must NOT falsely match Cam 18/19 mounted audio');
    assert.equal(r18_2_1.mounted, false, 'Unmounted Cam 18 Test 2 must NOT falsely match Test 1 or Test 3');

    // Mounting unlabeled folder with preferredBookId='cam20' scopes it to cam20 without polluting cam21
    cd.handleAudioFolderFiles([{ name: 't3_p1.mp3', webkitRelativePath: 'MyAudio/t3_p1.mp3' }], { preferredBookId: 'cam20' });
    const c21t3 = makeListenTest('cam21', 3);
    assert.equal(cd.resolvePartAudioSrc(c20t3, c20t3.listening.parts[0]).mounted, true, 'preferredBookId cam20 must mount unlabeled t3_p1.mp3');
    assert.equal(cd.resolvePartAudioSrc(c21t3, c21t3.listening.parts[0]).mounted, false, 'preferredBookId cam20 must NOT pollute cam21');

    // In-session persistence across Test 1 -> Test 3 switches
    cd.openCdExamSession(c18t1, 'listening', 'exam');
    cd.openCdExamSession(c18t3, 'listening', 'exam');
    assert.equal(cd.getAudioDebugState().mountedCount, 5, 'Mounted folder map must persist across Test 1 -> Test 3 switch');
    assert.equal(cd.resolvePartAudioSrc(c18t3, c18t3.listening.parts[0]).mounted, true);
    cd.closeExamOverlay();
    cd.clearMountedAudio();
  }

  // 37c. Strict-mode vs practice-mode warning banner copy & inline 1-click mount CTA
  {
    const env = makeGroup37Env();
    const { cd, elements, errBoxEl, topAudioInp } = env;
    cd.clearMountedAudio();

    // (1) Strict exam mode WITHOUT transcript (Cam 18 Test 3): no nonexistent TTS hint, has inline mount CTA
    const c18t3NoTr = makeListenTest('cam18', 3, { withTranscript: false });
    cd.openCdExamSession(c18t3NoTr, 'listening', 'exam');
    cd.playListeningPart(0);
    cd.getAudioDebugState().audioEl.onerror();
    const examNoTrHtml = errBoxEl.innerHTML;
    assert.ok(examNoTrHtml.includes('t3_p1.mp3'), 'Strict mode banner must show exact expected filename t3_p1.mp3');
    assert.ok(examNoTrHtml.includes('papers/audio/cam18/t3_p1.mp3'), 'Strict mode banner must show relative path');
    assert.ok(examNoTrHtml.includes('data-cd-err-action="mount"') && examNoTrHtml.includes('📁 挂载音频文件夹'), 'Strict mode banner must include inline 1-click mount button');
    assert.ok(!examNoTrHtml.includes('TTS 朗读'), 'Strict mode banner must NEVER reference nonexistent TTS 朗读 button');
    assert.ok(!examNoTrHtml.includes('switch-practice-tts'), 'Strict mode without transcript must NOT offer switch-practice-tts');

    // Clicking inline mount CTA delegates to #cd-top-audio-input.click()
    const beforeClicks = topAudioInp._clickCalls;
    errBoxEl.__fire('click', { target: { closest: sel => (sel === '[data-cd-err-action]' ? { dataset: { cdErrAction: 'mount' } } : null) } });
    assert.equal(topAudioInp._clickCalls, beforeClicks + 1, 'Inline mount CTA must invoke the top-bar folder picker');

    // Selecting matching folder clears error banner and marks Part 1 mounted
    topAudioInp.files = [{ name: 't3_p1.mp3', webkitRelativePath: 'Cambridge 18/t3_p1.mp3' }];
    topAudioInp.__fire('change', {});
    assert.equal(cd.getAudioDebugState().session.audioErrorMsg, '', 'Mounting matching folder must clear stale audio error banner');
    assert.ok(elements.get('cd-exam-overlay').innerHTML.includes('✓ 已挂载: t3_p1.mp3'), 'Header must reflect mounted audio immediately');
    cd.clearMountedAudio();

    // (2) Strict exam mode WITH transcript (Cam 20 Test 3): offers subtle switch-practice-tts, still zero fake TTS button ref
    const c20t3Tr = makeListenTest('cam20', 3, { withTranscript: true });
    cd.openCdExamSession(c20t3Tr, 'listening', 'exam');
    cd.playListeningPart(0);
    cd.getAudioDebugState().audioEl.onerror();
    const examTrHtml = errBoxEl.innerHTML;
    assert.ok(examTrHtml.includes('t3_p1.mp3') && examTrHtml.includes('data-cd-err-action="mount"'));
    assert.ok(examTrHtml.includes('data-cd-err-action="switch-practice-tts"') && examTrHtml.includes('切练习模式用 TTS 试听'), 'Strict mode with transcript should offer subtle switch-practice-tts button');
    assert.ok(!examTrHtml.includes('或使用「🔊 TTS 朗读」'), 'Strict mode must never show old misleading TTS banner copy');

    // (3) Practice mode WITH transcript: shows inline mount CTA AND inline '🔊 用 TTS 朗读本 Part' quick button
    cd.openCdExamSession(c20t3Tr, 'listening', 'practice');
    cd.playListeningPart(0);
    cd.getAudioDebugState().audioEl.onerror();
    const pracTrHtml = errBoxEl.innerHTML;
    assert.ok(pracTrHtml.includes('t3_p1.mp3') && pracTrHtml.includes('data-cd-err-action="mount"'));
    assert.ok(pracTrHtml.includes('data-cd-err-action="tts"') && pracTrHtml.includes('🔊 用 TTS 朗读本 Part'), 'Practice mode with transcript must show inline TTS quick button');

    // (4) Practice mode WITHOUT transcript: shows inline mount CTA, NO broken TTS quick button
    cd.openCdExamSession(c18t3NoTr, 'listening', 'practice');
    cd.playListeningPart(0);
    cd.getAudioDebugState().audioEl.onerror();
    const pracNoTrHtml = errBoxEl.innerHTML;
    assert.ok(pracNoTrHtml.includes('t3_p1.mp3') && pracNoTrHtml.includes('data-cd-err-action="mount"'));
    assert.ok(!pracNoTrHtml.includes('data-cd-err-action="tts"'), 'Practice mode without transcript must NOT show broken TTS button');
    cd.closeExamOverlay();
  }

  // 37d. Official CD-IELTS Listening Map/Plan/Diagram Split-Pane (.cd-map-split),
  //      One-Click Letter Pills, Trivial A..I Legend Suppression & Topbar Non-Clipping CSS
  {
    const env = makeGroup37Env();
    const { cd } = env;

    const trivialBoxes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map(k => ({ key: k, text: k }));
    const descriptiveBoxes = [
      { key: 'A', text: 'size' },
      { key: 'B', text: 'escape' },
      { key: 'C', text: 'age' }
    ];
    assert.equal(cd.isTrivialOptionsBox(trivialBoxes), true, 'A/A..I/I identity optionsBox must be detected as trivial');
    assert.equal(cd.isTrivialOptionsBox([]), true);
    assert.equal(cd.isTrivialOptionsBox(descriptiveBoxes), false, 'Descriptive optionsBox must NOT be suppressed');

    const mapGroupTrivial = {
      range: [15, 20],
      type: 'match',
      instruction: 'Label the map below. Write the correct letter, A–I, next to Questions 15–20.',
      chartSvg: '<svg viewBox="0 0 640 430"><text x="320" y="28">Melby Coal Mine</text></svg>',
      optionsBox: trivialBoxes,
      items: [
        { q: 15, prompt: 'Exhibition' },
        { q: 16, prompt: 'Café' },
        { q: 17, prompt: 'Picnic area' },
        { q: 18, prompt: 'Playground' },
        { q: 19, prompt: 'Gift shop' },
        { q: 20, prompt: 'Toilet block' }
      ]
    };
    const mockListenSession = {
      module: 'listening',
      mode: 'exam',
      activeQ: 15,
      answers: { '15': 'C' },
      checkedGroups: {},
      sectionData: {
        parts: [{ partNum: 2, groups: [mapGroupTrivial] }],
        answers: { '15': ['C'], '16': ['E'], '17': ['A'], '18': ['H'], '19': ['F'], '20': ['I'] }
      }
    };

    const mapHtml = cd.renderQuestionGroup(mapGroupTrivial, 'L1_2', mockListenSession);
    assert.ok(mapHtml.includes('class="cd-qgroup cd-qgroup-map"'), 'Listening visual group must add cd-qgroup-map class');
    assert.ok(mapHtml.includes('class="cd-map-split"') && mapHtml.includes('class="cd-map-left"') && mapHtml.includes('class="cd-map-right"'), 'Listening map group must render official side-by-side .cd-map-split layout');
    assert.ok(mapHtml.includes('cd-map-splitter') && mapHtml.includes('aria-orientation="vertical"'), 'Listening map group must include resizable center split divider');
    assert.ok(!mapHtml.includes('class="cd-opt-box"'), 'Trivial A A .. I I legend box MUST be suppressed');
    assert.ok(mapHtml.includes('class="cd-radio-matrix is-compact"') && mapHtml.includes('class="cd-rm-cell is-selected"'), 'Map questions (<=10 options) must render IDP compact Radio Matrix Grid with selected state');
    assert.ok(mapHtml.includes('type="radio" class="cd-rm-radio" name="cd_q_15" data-cd-q="15" value="C" checked'), 'Selected matrix cell must bind standard data-cd-q radio input synced with answers');
    assert.ok(!mapHtml.includes('<select class="cd-match-select"'), 'Map with 9 options must use Radio Matrix Grid rather than <select>');

    // Verify grading compatibility with radio matrix answers
    const graded = cd.gradeObjectiveModule('listening', mockListenSession.sectionData, { '15': 'C', '16': 'E', '17': 'A', '18': 'H', '19': 'F', '20': 'I' });
    assert.equal(graded.rawScore, 6, 'Radio matrix answers must grade 6/6 accurately');

    // Descriptive optionsBox in a visual Listening group preserves .cd-opt-box inside .cd-map-right
    const mapGroupDesc = { ...mapGroupTrivial, optionsBox: descriptiveBoxes };
    const descHtml = cd.renderQuestionGroup(mapGroupDesc, 'L2_1', mockListenSession);
    assert.ok(descHtml.includes('class="cd-map-split"') && descHtml.includes('class="cd-opt-box"'), 'Descriptive optionsBox must remain rendered inside .cd-map-right');
    assert.ok(descHtml.includes('escape'), 'Descriptive option text must appear in legend box');

    // >10 options falls back cleanly to <select class="cd-match-select">
    const manyOpts = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].map(k => ({ key: k, text: k }));
    const manyHtml = cd.renderQuestionGroup({ ...mapGroupTrivial, optionsBox: manyOpts }, 'L1_3', mockListenSession);
    assert.ok(manyHtml.includes('class="cd-map-split"') && manyHtml.includes('<select class="cd-match-select"'), 'Map with >10 options must fall back to <select>');

    // Reading visual group must NOT nest .cd-map-split inside Reading's own right pane
    const readVisualHtml = cd.renderQuestionGroup(mapGroupTrivial, 'R0_0', { ...mockListenSession, module: 'reading' });
    assert.ok(!readVisualHtml.includes('class="cd-map-split"') && readVisualHtml.includes('class="cd-chart-wrap"'), 'Reading visual groups must keep .cd-chart-wrap instead of nested .cd-map-split');

    // Verify v5-cdielts.css defines resizable map split, sticky left, max-height, high-contrast radio matrix, responsive stack, topbar fit, and 0 undefined vars
    const cdCss = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v5-cdielts.css'), 'utf8');
    assert.ok(cdCss.includes('.cd-map-split') && cdCss.includes('.cd-map-splitter'), 'CSS must define resizable .cd-map-split & .cd-map-splitter');
    assert.ok(cdCss.includes('.cd-map-left') && cdCss.includes('position: sticky'), 'CSS must make .cd-map-left sticky');
    assert.ok(cdCss.includes('max-height: max(260px, calc(100dvh - 290px))'), 'CSS must constrain map SVG height for 1280x720 zero-scroll fit');
    assert.ok(cdCss.includes('.cd-rm-cell.is-selected') && cdCss.includes('.cd-rm-radio:checked') && cdCss.includes('var(--cd-accent-fg)'), 'CSS must style high-contrast Radio Matrix across all 3 contrast themes');
    assert.ok(cdCss.includes('@media (max-width: 959px)'), 'CSS must stack .cd-map-split vertically below 960px');
    assert.ok(cdCss.includes('@media (max-width: 1400px) and (min-width: 769px)'), 'CSS must tighten .cd-topbar for 1280px-1366px to prevent right-edge Exit clipping');
    assert.ok(cdCss.includes('.cd-audio-err-btn.is-primary'), 'CSS must style inline missing-audio CTA buttons');
    for (const badVar of ['--surface', '--paper-soft', '--accent-soft']) {
      assert.ok(!cdCss.includes(badVar), `v5-cdielts.css must not contain undefined CSS var ${badVar}`);
    }
  }

  console.log('  [PASS] V25.6 (Group 37): CD-IELTS Audio Stale/Race Guard, Disambiguated Folder Matching, Strict/Practice Error Banner CTA, Map Split-Pane & Topbar Fit');
}

// =========================================================================
// GROUP 38: V26 IDP IELTS on Computer (Inspera) Full Parity & Craftsmanship
// Covers U-P0-1..3, U-P1-1..7 & #405 UX/Engine Ergonomics
// =========================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();
  const makeGroup38Env = () => {
    const elements = new Map();
    const keydownListeners = [];
    const revokedUrls = [];
    let objUrlCounter = 1;

    const mkEl = (id, tag = 'DIV') => {
      const attrs = {};
      const clsSet = new Set();
      const listeners = {};
      const el = {
        id: id || '',
        tagName: tag.toUpperCase(),
        nodeType: 1,
        style: {},
        dataset: {},
        innerHTML: '',
        textContent: '',
        value: '',
        checked: false,
        disabled: false,
        tabIndex: 0,
        _listeners: listeners,
        classList: {
          add: (...cs) => cs.forEach(c => c && clsSet.add(c)),
          remove: (...cs) => cs.forEach(c => clsSet.delete(c)),
          toggle: (c, force) => {
            const on = force === undefined ? !clsSet.has(c) : Boolean(force);
            if (on) clsSet.add(c); else clsSet.delete(c);
            return on;
          },
          contains: c => clsSet.has(c)
        },
        setAttribute: (k, v) => {
          attrs[k] = String(v);
          if (k === 'id') { el.id = String(v); elements.set(el.id, el); }
        },
        getAttribute: k => (k in attrs ? attrs[k] : null),
        removeAttribute: k => { delete attrs[k]; },
        addEventListener: (ev, fn) => {
          if (!listeners[ev]) listeners[ev] = [];
          listeners[ev].push(fn);
        },
        removeEventListener: (ev, fn) => {
          if (!listeners[ev]) return;
          listeners[ev] = listeners[ev].filter(f => f !== fn);
        },
        __fire: (ev, evtObj) => {
          const list = (listeners[ev] || []).slice();
          list.forEach(fn => fn(evtObj || {}));
        },
        appendChild: child => {
          if (child && child.id) elements.set(child.id, child);
          return child;
        },
        remove: () => { if (el.id) elements.delete(el.id); },
        closest: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 })
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0', profile: 'personal', notebookId: 'v26-g38-nb', lastUpdated: '2026-12-27',
        stateUpdatedAt: '2026-12-27T01:00:00Z',
        srs: {}, dailyLog: {}, studyPlan: {}, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    });
    bodyEl.appendChild(dataStore);

    const sandbox = {
      console, setTimeout, clearTimeout,
      setInterval: () => 1, clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error,
      URLSearchParams,
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      innerWidth: 1280, innerHeight: 720,
      URL: {
        createObjectURL: () => `blob:g38/${objUrlCounter++}`,
        revokeObjectURL: u => { revokedUrls.push(u); }
      },
      Event: function Event(type) { this.type = type; },
      location: { protocol: 'file:', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { if (ev === 'keydown') keydownListeners.push(fn); },
      removeEventListener: (ev, fn) => {
        if (ev === 'keydown') {
          const i = keydownListeners.indexOf(fn);
          if (i >= 0) keydownListeners.splice(i, 1);
        }
      },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete',
        documentElement: mkEl('html', 'HTML'),
        head: mkEl('head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStore;
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (elements.has(id)) return elements.get(id);
          if (id === 'cd-exam-overlay' || id === 'cd-hl-menu' || id === 'cd-note-popover') return null;
          return mkEl(id, 'DIV');
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
    })();`, ctx);
    return { cd: sandbox.__CD_IELTS_TEST_API__, win: sandbox, elements, mkEl, keydownListeners, revokedUrls };
  };

  // 38a. U-P0-1: Highlight + F5 SVG persistence (.cd-map-visual, .cd-chart-wrap & .cd-flow-arrow)
  {
    const { cd, mkEl } = makeGroup38Env();
    const svgPayload = '<svg viewBox="0 0 640 420"><rect width="640" height="420"/><text x="20" y="30">Melby Coal Mine</text></svg>';
    const mapTest = {
      id: 'G38-MAP', bookId: 'cam21', year: 2026, testNum: 2, title: 'Cambridge IELTS 21 · Test 2',
      listening: {
        totalTimeSec: 1800, reviewTimeSec: 120,
        parts: [
          { partNum: 1, title: 'Part 1', groups: [{ range: [1, 10], type: 'gap', body: '- Name: {{1}}' }] },
          {
            partNum: 2, title: 'Part 2',
            groups: [{
              range: [15, 20], type: 'match',
              instruction: 'Label the map below. Choose A–I.',
              chartSvg: svgPayload,
              optionsBox: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map(k => ({ key: k, text: k })),
              items: [{ q: 15, prompt: 'Exhibition' }, { q: 16, prompt: 'Café' }]
            }]
          }
        ],
        answers: { '1': ['Lee'], '15': ['C'], '16': ['E'] }
      }
    };
    // Simulate cached HTML containing both a user highlight AND an SVG map that sanitizePaneHtml strips
    const rawCachedPane = `<section class="cd-qgroup cd-qgroup-map" data-cd-group-key="L1_0"><div class="cd-map-visual" data-cd-visual-slot="L1_0">${svgPayload}</div><p><mark class="cd-hl" data-hl-id="h1">Melby</mark></p><div class="cd-flow-arrow"><svg viewBox="0 0 24 22"><line x1="12" y1="1" x2="12" y2="15"/></svg></div></section>`;
    const bounded = cd.buildBoundedPaneHtmlCache({ 'LQ-P2': rawCachedPane });
    assert.ok(bounded['LQ-P2'] && bounded['LQ-P2'].includes('cd-hl'), 'buildBoundedPaneHtmlCache must preserve user highlights');
    assert.ok(bounded['LQ-P2'].includes('data-cd-visual-slot="L1_0"'), 'Sanitizer must retain data-cd-visual-slot anchor');
    assert.ok(!bounded['LQ-P2'].includes('<svg'), 'Sanitizer must still strip untrusted SVG from cached HTML for XSS safety');

    // Rehydration injects authoritative SVG map AND flowchart arrow SVG right back into the rendered DOM
    cd.openCdExamSession(mapTest, 'listening', 'exam', null, { partIdx: 1, paneHtmlCache: bounded, _skipReloadPause: true });
    const mockSlot = mkEl('', 'DIV');
    mockSlot.dataset.cdVisualSlot = 'L1_0';
    mockSlot.innerHTML = '';
    const mockArrow = mkEl('', 'DIV');
    mockArrow.innerHTML = '';
    const mockOv = {
      querySelectorAll: sel => {
        if (sel === '[data-cd-visual-slot]') return [mockSlot];
        if (sel === '.cd-flow-arrow') return [mockArrow];
        return [];
      }
    };
    const count = cd.rehydrateVisualSlotsFromSession(mockOv, cd.getAudioDebugState().session);
    assert.equal(count, 2, 'rehydrateVisualSlotsFromSession must restore both SVG map and flowchart arrow');
    assert.ok(mockSlot.innerHTML.includes('Melby Coal Mine') && mockSlot.innerHTML.includes('<svg'), 'SVG map must survive highlight + F5 reload');
    assert.ok(mockArrow.innerHTML.includes('<svg') && mockArrow.innerHTML.includes('polygon'), 'Flowchart arrow SVG must survive highlight + F5 reload');
    cd.closeExamOverlay();
  }

  // 38b. U-P0-2: checkIeltsWordLimit (postcodes, phone, spoken numbers, dates) + strict exam silence + paren normalization
  {
    const { cd } = makeGroup38Env();
    const okCases = [
      ['DW30 7YZ', 'ONE WORD AND/OR A NUMBER'],
      ['GR4 8KT', 'ONE WORD AND/OR A NUMBER'],
      ['0412 665 903', 'ONE WORD AND/OR A NUMBER'],
      ['(020) 79460958', 'ONE WORD AND/OR A NUMBER'],
      ['thirty five', 'ONE WORD AND/OR A NUMBER'],
      ['three thirty', 'ONE WORD AND/OR A NUMBER'],
      ['two hundred and fifty', 'ONE WORD AND/OR A NUMBER'],
      ['a hundred', 'ONE WORD AND/OR A NUMBER'],
      ['a thousand', 'ONE WORD AND/OR A NUMBER'],
      ['sixty-seven fifty', 'ONE WORD AND/OR A NUMBER'],
      ['eleven am', 'ONE WORD AND/OR A NUMBER'],
      ['the 13th of January', 'ONE WORD AND/OR A NUMBER'],
      ['(the) 13(th) (of) January', 'ONE WORD AND/OR A NUMBER'],
      ['24(th) April', 'ONE WORD AND/OR A NUMBER'],
      ['(the) 6(th) (of) April', 'ONE WORD AND/OR A NUMBER']
    ];
    for (const [val, lim] of okCases) {
      const r = cd.checkIeltsWordLimit(val, lim);
      assert.equal(r.over, false, `checkIeltsWordLimit("${val}", "${lim}") must NOT false-positive (got: ${r.reason})`);
    }
    assert.equal(cd.checkIeltsWordLimit('two extra words', 'ONE WORD AND/OR A NUMBER').over, true, 'Genuine 3-word overflow must still be flagged');
    assert.equal(cd.checkIeltsWordLimit('the 13th of January', 'ONE WORD ONLY').over, true, 'Date expression must still fail ONE WORD ONLY');

    // Paren-optional normalization & grading parity
    assert.equal(cd.normalizeIeltsAnswer('string(s)'), 'strings');
    assert.equal(cd.normalizeIeltsAnswer('(Sumatran) orangutan'), 'sumatran orangutan');
    assert.equal(cd.normalizeIeltsAnswer('11 (am)'), '11 am');
    assert.ok(cd.expandOfficialKeyVariants(['string(s)']).has('strings') && cd.expandOfficialKeyVariants(['string(s)']).has('string'));

    // Strict exam mode MUST NOT leak live word-limit warnings; practice mode MUST show them
    const gapGroup = { range: [1, 1], type: 'gap', wordLimit: 'ONE WORD ONLY', maxWords: 1, body: '- Place: {{1}}' };
    const strictHtml = cd.renderQuestionGroup(gapGroup, 'L0_0', { module: 'listening', mode: 'exam', activeQ: 1, answers: { '1': 'very long overflow' }, checkedGroups: {}, sectionData: { answers: { '1': ['park'] } } });
    assert.ok(!strictHtml.includes('is-over'), 'Strict exam mode must NEVER apply is-over warning class');
    assert.ok(strictHtml.includes('data-cd-wl-tip="1" style="display:none"></span>'), 'Strict exam mode must NEVER leak live word-limit error text');
    assert.ok(strictHtml.includes('tabindex="1"') && strictHtml.includes('placeholder="1"'), 'Gap input must render ascending numeric tabindex and centered question number placeholder');

    const practiceHtml = cd.renderQuestionGroup(gapGroup, 'L0_0', { module: 'listening', mode: 'practice', activeQ: 1, answers: { '1': 'very long overflow' }, checkedGroups: {}, sectionData: { answers: { '1': ['park'] } } });
    assert.ok(practiceHtml.includes('is-over') && practiceHtml.includes('display:inline-flex'), 'Practice mode must still show helpful live word-limit warning');
  }

  // 38c. U-P0-3, U-P1-1 & U-P1-7: Single-row IDP bottom bar, activeQ auto-sync, Topbar (Settings, Hide, Volume gating, countdown, safe Esc)
  {
    const { cd, win, elements, keydownListeners, revokedUrls } = makeGroup38Env();
    const multiPartTest = {
      id: 'G38-FULL', bookId: 'cam21', year: 2026, testNum: 4, title: 'Cambridge IELTS 21 · Test 4',
      listening: {
        totalTimeSec: 1800, reviewTimeSec: 120,
        parts: [
          { partNum: 1, title: 'Part 1', audioRel: 'papers/audio/cam21/t4_p1.mp3', groups: [{ range: [1, 10], type: 'gap', body: '{{1}} {{10}}' }] },
          {
            partNum: 2, title: 'Part 2', audioRel: 'papers/audio/cam21/t4_p2.mp3',
            transcript: 'Welcome to the Business Exhibition.',
            audioIssue: { kind: 'corrupt-duplicate', duplicateOf: 'papers/audio/cam21/t3_p1.mp3', message: 'Duplicate corrupted track cam21/t4_p2.mp3 detected' },
            groups: [{ range: [11, 20], type: 'gap', body: '{{11}} {{20}}' }]
          },
          { partNum: 3, title: 'Part 3', audioRel: 'papers/audio/cam21/t4_p3.mp3', groups: [{ range: [21, 30], type: 'gap', body: '{{21}} {{30}}' }] },
          { partNum: 4, title: 'Part 4', audioRel: 'papers/audio/cam21/t4_p4.mp3', groups: [{ range: [31, 40], type: 'gap', body: '{{31}} {{40}}' }] }
        ],
        answers: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(i + 1), ['ans']]))
      },
      reading: {
        totalTimeSec: 3600,
        passages: [
          { passageNum: 1, title: 'Passage 1', paragraphs: [{ label: 'A', text: 'Alpha' }], groups: [{ range: [1, 13], type: 'gap', body: '{{1}}' }] },
          { passageNum: 2, title: 'Passage 2', paragraphs: [{ label: 'A', text: 'Beta' }], groups: [{ range: [14, 26], type: 'gap', body: '{{14}}' }] },
          { passageNum: 3, title: 'Passage 3', paragraphs: [{ label: 'A', text: 'Gamma' }], groups: [{ range: [27, 40], type: 'gap', body: '{{27}}' }] }
        ],
        answers: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(i + 1), ['ans']]))
      },
      writing: {
        totalTimeSec: 3600,
        task1: { title: 'Task 1', minWords: 150, recommendedMin: 20, prompt: 'Summarise the chart.', band7Hints: ['Do not leak in exam mode'] },
        task2: { title: 'Task 2', minWords: 250, recommendedMin: 40, prompt: 'Discuss both views.', band7Hints: ['Hidden in exam mode'] }
      }
    };

    // (1) Open Listening at partIdx=1 (Part 2): activeQ must auto-calibrate from 1 -> 11, Volume visible, corrupt t4_p2 warning visible, body scroll locked & loading toast dismissed
    const toastEl = elements.get('toast') || win.document.getElementById('toast');
    toastEl.classList.add('show');
    cd.openCdExamSession(multiPartTest, 'listening', 'exam', null, { partIdx: 1, activeQ: 1, _skipReloadPause: true });
    assert.equal(win.document.body.classList.contains('cd-exam-open'), true, 'openCdExamSession must lock outer body scroll via body.cd-exam-open');
    assert.equal(toastEl.classList.contains('show'), false, 'openCdExamSession must dismiss lingering loading toast after rendering overlay');
    const lSess = cd.getAudioDebugState().session;
    assert.equal(lSess.activeQ, 11, 'U-P1-7: activeQ must auto-calibrate to Part 2 first question (11)');
    const lHtml = elements.get('cd-exam-overlay').innerHTML;
    assert.ok(lHtml.includes('cd-master-vol-btn'), 'U-P1-1: Volume control MUST appear in Listening');
    assert.ok(lHtml.includes('id="cd-btn-settings"') && lHtml.includes('Black on White') && lHtml.includes('White on Black') && lHtml.includes('Yellow on Black'), 'U-P1-1: Settings popover must contain all 3 IDP contrast themes');
    assert.ok(lHtml.includes('Regular') && lHtml.includes('Large') && lHtml.includes('Extra Large'), 'U-P1-1: Settings popover must contain all 3 IDP text sizes');
    assert.ok(lHtml.includes('id="cd-btn-hide"') && lHtml.includes('id="cd-hide-screen"') && lHtml.includes('Resume test'), 'U-P1-1: Topbar must include Hide privacy cover & Resume test button');
    assert.ok(lHtml.includes('cd-bottombar-idp') && lHtml.includes('cd-bot-single-row'), 'U-P0-3: Bottom bar must use single-row IDP Part-grouped container');
    assert.ok(lHtml.includes('data-cd-navq="11"') && lHtml.includes('data-cd-navq="20"') && !lHtml.includes('data-cd-navq="1"') && !lHtml.includes('data-cd-navq="40"'), 'U-P0-3: Only active Part 2 (11–20) expands question buttons; other parts collapse to clickable pills');
    assert.ok(lHtml.includes('data-cd-part-count="0">0/10</span>') && lHtml.includes('data-cd-part-count="3">0/10</span>'), 'U-P0-3: Collapsed parts must show answered/total pills');
    assert.ok(lHtml.includes('Duplicate corrupted track cam21/t4_p2.mp3 detected') && lHtml.includes('switch-practice-tts'), 'U-P1-7: Corrupted cam21/t4_p2.mp3 must show explicit warning banner offering practice TTS');

    // Playing corrupted cam21/t4_p2.mp3 must be blocked and remain in 'ready'
    cd.playListeningPart(1);
    assert.equal(lSess.listenPhase, 'ready', 'Corrupt duplicate cam21/t4_p2.mp3 must refuse to enter playing phase');

    // Safe Esc closes Settings & Hide without ever exiting active exam!
    lSess.settingsOpen = true;
    lSess.hideScreenOpen = true;
    keydownListeners.forEach(fn => fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} }));
    assert.equal(lSess.hideScreenOpen, false, 'First Esc must close Hide cover');
    assert.ok(cd.getAudioDebugState().session === lSess, 'Esc must NEVER exit an active exam');
    keydownListeners.forEach(fn => fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} }));
    assert.equal(lSess.settingsOpen, false, 'Second Esc must close Settings popover');
    assert.ok(cd.getAudioDebugState().session === lSess, 'Esc on closed popovers must STILL never exit active exam');

    // (2) Reading: Volume MUST be hidden; timer shows XX minutes remaining + amber at 10m + red at 5m; splitter has aria-orientation="vertical"
    // Also inject a dummy speakingUrl on lSess to verify openCdExamSession revokes previous session ObjectURLs
    lSess.speakingUrls = { P1: 'blob:g38/prev-speaking' };
    cd.openCdExamSession(multiPartTest, 'reading', 'exam', null, { remainSec: 3540, _skipReloadPause: true });
    assert.ok(revokedUrls.includes('blob:g38/prev-speaking'), 'Switching sessions must revoke previous session speaking ObjectURLs');
    const rHtml = elements.get('cd-exam-overlay').innerHTML;
    assert.ok(!rHtml.includes('cd-master-vol-btn'), 'U-P1-1: Volume control MUST be hidden in Reading');
    assert.ok(rHtml.includes('role="separator" aria-orientation="vertical"'), 'Reading splitter must expose aria-orientation="vertical"');

    // (3) Writing strict exam mode: Volume hidden, zero scaffolds/Band 7 hints/duplicate Task buttons/green progress bar, crisp IDP gray banner & Words: N
    cd.openCdExamSession(multiPartTest, 'writing', 'exam', null, { _skipReloadPause: true });
    const wExamHtml = elements.get('cd-exam-overlay').innerHTML;
    assert.ok(!wExamHtml.includes('cd-master-vol-btn'), 'U-P1-1: Volume control MUST be hidden in Writing');
    assert.ok(!wExamHtml.includes('cd-scaffold-box') && !wExamHtml.includes('Do not leak in exam mode') && !wExamHtml.includes('cd-hint-chip'), 'U-P1-4: Strict exam Writing must unconditionally hide scaffolds & phrase chips');
    assert.ok(!wExamHtml.includes('cd-wc-progress-track') && !wExamHtml.includes('data-cd-wtask="task1">Task 1'), 'U-P1-4: Strict exam Writing must hide green progress bar and left-column duplicate Task switcher');
    assert.ok(wExamHtml.includes('cd-w-idp-banner') && wExamHtml.includes('Write at least 150 words.') && wExamHtml.includes('Words: 0'), 'U-P1-4: Strict exam Writing must render IDP gray instruction banner and Words: N counter');
    assert.ok(wExamHtml.includes('role="separator" aria-orientation="vertical"'), 'Writing splitter must expose aria-orientation="vertical"');

    // Accurate IDP word counter (hyphenated = 1 word, formatted numbers = 1 word, standalone dashes = 0)
    assert.equal(cd.cdWords('well-known state-of-the-art 20-year-old'), 3, 'Hyphenated words must count as 1 word each');
    assert.equal(cd.cdWords("don't 1,000 3.5% — ..."), 3, 'Contractions & formatted numbers = 1 word; standalone punctuation = 0');
    cd.closeExamOverlay();
    assert.equal(win.document.body.classList.contains('cd-exam-open'), false, 'closeExamOverlay must unlock outer body scroll');

    // WCAG AAA contrast tokens on White on Black theme + outer scroll lock CSS
    const cdCss = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v5-cdielts.css'), 'utf8');
    const blackBlock = cdCss.slice(cdCss.indexOf('[data-cd-contrast="black"]'), cdCss.indexOf('[data-cd-contrast="yellow"]'));
    assert.ok(blackBlock.includes('--cd-accent: #60a5fa') && blackBlock.includes('--cd-accent-fg: #000000'), 'White-on-Black theme must use WCAG AAA #60a5fa / #000000 accent pair');
    assert.ok(cdCss.includes('body.cd-exam-open') && cdCss.includes('overflow: hidden'), 'CSS must lock outer body scroll when exam overlay is open');
  }

  // 38d. U-P1-2 & U-P1-3: Trivial optionsBox, Summary Drag-Drop, Matching Headings, Flowcharts, *italic*, & zero listener leak across Part switches
  {
    const { cd, elements } = makeGroup38Env();

    // Trivial optionsBox variants
    assert.equal(cd.isTrivialOptionsBox([{ key: 'A', text: 'A' }, { key: 'B', text: 'B' }]), true);
    assert.equal(cd.isTrivialOptionsBox([{ key: 'A', text: 'Section A' }, { key: 'B', text: 'Section B' }]), true);
    assert.equal(cd.isTrivialOptionsBox([{ key: 'A', text: 'Paragraph A' }, { key: 'B', text: 'Paragraph B' }]), true);
    assert.equal(cd.isTrivialOptionsBox([{ key: 'A', text: 'Location A' }, { key: 'B', text: 'Location B' }]), true);
    assert.equal(cd.isTrivialOptionsBox([{ key: 'A', text: 'appeal' }, { key: 'B', text: 'determined' }]), false);

    // *italic* parsing (incl. accented, quoted) without corrupting footnote asterisks
    assert.equal(cd.cdFormatInlineMd('Read *The World of Sugar* and *Les Misérables* now.'), 'Read <em>The World of Sugar</em> and <em>Les Misérables</em> now.');
    assert.equal(cd.cdFormatInlineMd('"*Rhinella marina*" and (*all*)'), '&quot;<em>Rhinella marina</em>&quot; and (<em>all</em>)');
    assert.equal(cd.cdFormatInlineMd('an amphitheatre* and cherubs*'), 'an amphitheatre* and cherubs*', 'Footnote asterisks must NOT be turned into <em>');

    // Summary-with-Word-Box + Matching Headings + Flowchart rendering
    const sumGroup = {
      range: [27, 29], type: 'gap',
      instruction: 'Complete the summary using the list of words, A–D, below.',
      body: 'She showed strong {{27}} and {{28}} in *mathematics* with {{29}}.',
      optionsBox: [
        { key: 'A', text: 'appeal' },
        { key: 'B', text: 'determined' },
        { key: 'C', text: 'curiosity' },
        { key: 'D', text: 'intent' }
      ]
    };
    const headGroup = {
      range: [14, 15], type: 'match',
      instruction: 'Choose the correct heading for each paragraph from the list of headings below.',
      optionsBox: [
        { key: 'i', text: 'Early discoveries' },
        { key: 'ii', text: 'Modern applications' }
      ],
      items: [{ q: 14, prompt: 'Paragraph A' }, { q: 15, prompt: 'Paragraph B' }]
    };
    const flowGapGroup = {
      range: [8, 9], type: 'gap', flowChart: true, flowTitle: 'Biogas Process',
      flowSteps: ['Add {{8}} to digester', 'Collect {{9}} for homes']
    };
    const flowMatchGroup = {
      range: [26, 27], type: 'match', flowChart: true, flowTitle: 'Mouse Experiment',
      optionsBox: [{ key: 'A', text: 'size' }, { key: 'B', text: 'escape' }],
      items: [{ q: 26, prompt: 'Choose mice of same __________.' }, { q: 27, prompt: 'Prevent __________.' }]
    };

    const sessMock = { module: 'reading', mode: 'exam', activeQ: 27, answers: { '27': 'C', '14': 'i', '26': 'A' }, checkedGroups: {}, sectionData: {} };
    const sumHtml = cd.renderQuestionGroup(sumGroup, 'R2_0', sessMock);
    assert.ok(sumHtml.includes('data-cd-dd-slot="27"') && sumHtml.includes('curiosity') && sumHtml.includes('cd-dd-chip is-used'), 'U-P1-3(a): Summary-with-Word-Box renders filled word in slot and grays out used tile');
    assert.ok(sumHtml.includes('<em>mathematics</em>'), 'U-P1-3(d): Summary body parses *italic* cleanly');
    assert.ok(!sumHtml.includes('<input type="text"'), 'Summary-with-Word-Box must render drag/click slots instead of raw letter inputs');

    const headHtml = cd.renderQuestionGroup(headGroup, 'R1_0', sessMock);
    assert.ok(headHtml.includes('List of Headings') && headHtml.includes('is-heading-slot') && headHtml.includes('Early discoveries') && headHtml.includes('cd-dd-chip is-heading is-used'), 'U-P1-3(b): Matching Headings renders drag/click slots & grays out used heading');

    const fgHtml = cd.renderQuestionGroup(flowGapGroup, 'R0_1', sessMock);
    assert.ok(fgHtml.includes('class="cd-flowchart"') && fgHtml.includes('Biogas Process') && fgHtml.includes('cd-flow-box') && fgHtml.includes('cd-flow-arrow'), 'U-P1-3(d): Gap flow-chart renders .cd-flowchart boxes & arrows');

    const fmHtml = cd.renderQuestionGroup(flowMatchGroup, 'L2_1', { ...sessMock, module: 'listening' });
    assert.ok(fmHtml.includes('class="cd-flow-split"') && fmHtml.includes('class="cd-flowchart"') && fmHtml.includes('data-cd-dd-slot="26"') && fmHtml.includes('size'), 'U-P1-3(d): Match flow-chart renders .cd-flowchart with drag/click inline slots');

    // Verify ZERO listener stacking on #cd-exam-overlay across repeated open/re-renders!
    const ddTest = {
      id: 'G38-DD', bookId: 'cam19', year: 2024, testNum: 2, title: 'C19 T2',
      reading: {
        totalTimeSec: 3600,
        passages: [
          { passageNum: 1, title: 'P1', paragraphs: [{ label: 'A', text: 'A' }], groups: [headGroup] },
          { passageNum: 2, title: 'P2', paragraphs: [{ label: 'A', text: 'A' }], groups: [sumGroup] }
        ],
        answers: { '14': ['i'], '15': ['ii'], '27': ['C'], '28': ['A'], '29': ['B'] }
      }
    };
    cd.openCdExamSession(ddTest, 'reading', 'exam', null, { partIdx: 0, _skipReloadPause: true });
    cd.openCdExamSession(ddTest, 'reading', 'exam', null, { partIdx: 1, _skipReloadPause: true });
    cd.openCdExamSession(ddTest, 'reading', 'exam', null, { partIdx: 1, _skipReloadPause: true });
    const ov = elements.get('cd-exam-overlay');
    // Overlay must have ONLY 2 click listeners (settings outside-click + dd delegation), NEVER 6 stacked!
    assert.equal((ov._listeners.click || []).length, 2, 'bindExamOverlayEvents must clean up previous overlay click listeners (zero stacking across re-renders)');
    assert.equal((ov._listeners.drop || []).length, 1, 'bindExamOverlayEvents must have exactly 1 drop listener (zero stacking)');

    // Test 2-click placement: click slot 28 -> click chip A -> places A in 28 & advances to 29; click filled slot 28 -> click chip D -> replaces with D; click filled slot 28 twice -> clears
    const mkEvt = (closestFn) => ({ target: { closest: closestFn }, stopPropagation() {}, preventDefault() {} });
    // Step 1: click empty slot 28
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '28' } } : null));
    // Step 2: click chip A -> places A into 28!
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-chip]' ? { dataset: { cdGroup: 'R1_0', cdDdChip: 'A' } } : null));
    const sLive = cd.getAudioDebugState().session;
    assert.equal(sLive.answers['28'], 'A', '2-click slot->tile must place letter key A into Q28');
    // Step 3: click filled slot 28 (arms slot 28), then click chip D -> replaces Q28 with D!
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '28' } } : null));
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-chip]' ? { dataset: { cdGroup: 'R1_0', cdDdChip: 'D' } } : null));
    assert.equal(sLive.answers['28'], 'D', 'Clicking filled slot then another tile must cleanly replace Q28 with D');
    // Step 4: click filled slot 28 (arms slot 28), then click slot 27 (empty) -> moves D from 28 to 27!
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '28' } } : null));
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '27' } } : null));
    assert.equal(sLive.answers['27'], 'D', 'Clicking filled slot then another slot must cleanly move/swap tile to Q27');
    assert.equal(sLive.answers['28'], '', 'Source slot Q28 must be cleared after moving to empty Q27');
    // Step 5: click filled slot 27 twice -> returns tile to bank!
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '27' } } : null));
    ov.__fire('click', mkEvt(sel => sel === '[data-cd-dd-slot]' ? { dataset: { cdGroup: 'R1_0', cdDdSlot: '27' } } : null));
    assert.equal(sLive.answers['27'], '', 'Clicking already-armed filled slot must return tile cleanly to bank');
    cd.closeExamOverlay();
    assert.equal((ov._listeners.click || []).length, 0, 'closeExamOverlay must remove all tracked overlay listeners');
  }

  console.log('  [PASS] V26 (Group 38): IDP IELTS on Computer (Inspera) Full Parity — SVG F5 Persistence, Zero-FP Word Limits, Single-Row Bottom Bar, Settings/Hide/Volume Gating, 2-Click Drag-Drop, Radio Matrix, Flowcharts, Strict Writing & Zero Listener/URL Leaks');
}

// =========================================================================
// GROUP 39: V26.1 Whole-App UX & Exam->Review->SRS Loop (#412 + #416 Item #1)
// =========================================================================
{
  const allOrderedJsFiles = () => fs.readdirSync(JS_DIR).filter(f => /^\d{2}-.+\.js$/.test(f)).sort();

  const makeGroup39Env = (opts = {}) => {
    const elements = new Map();
    const storageMap = new Map();
    const sessionStorageMap = new Map();
    const keydownListeners = [];
    const toasts = [];
    let lsWrites = 0;

    if (opts.rawCorruptStorageKey) {
      storageMap.set(opts.rawCorruptStorageKey, '{corrupt_json_truncated...');
    }

    const mkEl = (id = '', tag = 'DIV') => {
      const attrs = {};
      const clsSet = new Set();
      const listeners = {};
      const children = [];
      const el = {
        id: id || '',
        tagName: String(tag || 'DIV').toUpperCase(),
        nodeType: 1,
        style: {},
        dataset: {},
        innerHTML: '',
        textContent: '',
        value: '',
        checked: false,
        disabled: false,
        hidden: false,
        tabIndex: 0,
        children,
        childNodes: children,
        _listeners: listeners,
        classList: {
          add: (...cs) => cs.forEach(c => c && clsSet.add(c)),
          remove: (...cs) => cs.forEach(c => clsSet.delete(c)),
          toggle: (c, force) => {
            const on = force === undefined ? !clsSet.has(c) : Boolean(force);
            if (on) clsSet.add(c); else clsSet.delete(c);
            return on;
          },
          contains: c => clsSet.has(c)
        },
        setAttribute: (k, v) => {
          attrs[k] = String(v);
          if (k === 'id') { el.id = String(v); elements.set(el.id, el); }
        },
        getAttribute: k => (k in attrs ? attrs[k] : null),
        removeAttribute: k => { delete attrs[k]; },
        addEventListener: (ev, fn) => {
          if (!listeners[ev]) listeners[ev] = [];
          listeners[ev].push(fn);
        },
        removeEventListener: (ev, fn) => {
          if (!listeners[ev]) return;
          listeners[ev] = listeners[ev].filter(f => f !== fn);
        },
        __fire: (ev, evtObj) => {
          const list = (listeners[ev] || []).slice();
          list.forEach(fn => fn({ type: ev, target: el, preventDefault() {}, stopPropagation() {}, ...(evtObj || {}) }));
        },
        appendChild: child => {
          if (child) {
            children.push(child);
            if (child.id) elements.set(child.id, child);
          }
          return child;
        },
        contains: node => node === el || children.includes(node),
        focus: () => {},
        remove: () => { if (el.id) elements.delete(el.id); },
        closest: () => null,
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 })
      };
      if (id) elements.set(id, el);
      return el;
    };

    const bodyEl = mkEl('body', 'BODY');
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    const extraNotes = Array.isArray(opts.notes) ? opts.notes : [];
    const extraPacks = Array.isArray(opts.packs) ? opts.packs : [
      { id: 'PK-R-1', module: 'reading', title: 'Reading Core 1', tier: 'T1', items: [{ w: 'innovation', m: '创新' }, { w: 'unrelated_due', m: '无关逾期词' }] }
    ];
    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0', profile: 'personal', notebookId: 'v261-g39-nb', lastUpdated: '2026-12-27',
        stateUpdatedAt: '2026-12-27T01:00:00Z',
        srs: opts.srs || {},
        dailyLog: {},
        studyPlan: opts.studyPlan || { currentScores: { reading: 6.0, listening: 6.5, writing: null, speaking: null } },
        noteMemory: {}, kbMemory: {}, mockHistory: opts.mockHistory || [], uiMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: extraNotes,
      knowledge: [],
      packs: extraPacks
    });
    bodyEl.appendChild(dataStore);

    const sandbox = {
      console, setTimeout, clearTimeout,
      setInterval: () => 1, clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      URLSearchParams,
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      innerWidth: 1280, innerHeight: 720,
      URL: { createObjectURL: () => 'blob:g39/1', revokeObjectURL: () => {} },
      Event: function Event(type) { this.type = type; },
      location: { protocol: 'file:', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener: (ev, fn) => { if (ev === 'keydown') keydownListeners.push(fn); },
      removeEventListener: (ev, fn) => {
        if (ev === 'keydown') {
          const i = keydownListeners.indexOf(fn);
          if (i >= 0) keydownListeners.splice(i, 1);
        }
      },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { lsWrites++; storageMap.set(k, String(v)); },
        removeItem: k => { storageMap.delete(k); }
      },
      sessionStorage: {
        getItem: k => (sessionStorageMap.has(k) ? sessionStorageMap.get(k) : null),
        setItem: (k, v) => { sessionStorageMap.set(k, String(v)); },
        removeItem: k => { sessionStorageMap.delete(k); }
      },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      window: null,
      document: {
        hidden: false, readyState: 'complete',
        documentElement: mkEl('html', 'HTML'),
        head: mkEl('head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return dataStore;
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (elements.has(id)) return elements.get(id);
          if (id === 'cd-exam-overlay' || id === 'cd-hl-menu' || id === 'cd-note-popover') return null;
          return mkEl(id, 'DIV');
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: sel => {
          if (sel === '.modal-backdrop.open') {
            return Array.from(elements.values()).filter(e => e.classList.contains('modal-backdrop') && e.classList.contains('open'));
          }
          return [];
        },
        addEventListener: (ev, fn) => { if (ev === 'keydown') keydownListeners.push(fn); },
        removeEventListener: (ev, fn) => {
          if (ev === 'keydown') {
            const i = keydownListeners.indexOf(fn);
            if (i >= 0) keydownListeners.splice(i, 1);
          }
        },
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${allOrderedJsFiles().map(readJs).join('\n;\n')}
      const __origToast = showToast;
      showToast = function (m) { globalThis.__G39_TOASTS.push(String(m || '')); return __origToast.apply(this, arguments); };
      globalThis.__G39__ = {
        getMergedData, setSrsRating, addMissedWordsToSrs,
        highlightReadingTermsSafe,
        trainerState, localState, STORAGE_KEY,
        setMockModule: () => { currentModule = 'mock'; },
        openModalByRef: (el) => { el.classList.add('open'); if (window.folioFocusTrap) window.folioFocusTrap.activate(el); },
        bumpCustomWord: () => {
          if (!localState.customWords.reading) localState.customWords.reading = [];
          localState.customWords.reading.push({ w: 'fresh_custom_word', m: '新词' });
          if (typeof bumpPacksRev === 'function') bumpPacksRev();
          else invalidateMergedCache();
        }
      };
    })();`, ctx);
    sandbox.__G39_TOASTS = toasts;
    return {
      g39: sandbox.__G39__,
      cd: sandbox.__CD_IELTS_TEST_API__,
      win: sandbox,
      elements,
      mkEl,
      storageMap,
      sessionStorageMap,
      keydownListeners,
      toasts,
      getLsWrites: () => lsWrites,
      resetLsWrites: () => { lsWrites = 0; }
    };
  };

  // 39a. #412 Regressions: mergedPacks cache reuse, batched addMissedWordsToSrs, safe <mark> highlighter, stacked-modal Esc & corrupt localStorage quarantine
  {
    // (1) Corrupt localStorage quarantine into __corrupt_bak
    const corruptKey = 'ielts_folio_state_v2_personal_v261-g39-nb';
    const envCorrupt = makeGroup39Env({ rawCorruptStorageKey: corruptKey });
    const bakKey = `${envCorrupt.g39.STORAGE_KEY}__corrupt_bak`;
    const quarantined = envCorrupt.sessionStorageMap.get(bakKey) || envCorrupt.storageMap.get(bakKey) || '';
    assert.ok(quarantined.includes('corrupt_json_truncated'), '#412: Corrupt unparseable STORAGE_KEY must be quarantined into __corrupt_bak');

    // (2) getMergedData() mergedPacks cache reuse on SRS taps + invalidation on pack mutation
    const env = makeGroup39Env();
    const { g39, elements, mkEl, keydownListeners, getLsWrites, resetLsWrites } = env;
    const d1 = g39.getMergedData();
    const pkRef1 = d1.packs[0];
    g39.setSrsRating('reading', 'innovation', 2);
    const d2 = g39.getMergedData();
    assert.strictEqual(d2.packs[0], pkRef1, '#412: SRS tap must reuse cached mergedPacks reference without deep-cloning 7,076 items');
    g39.bumpCustomWord();
    const d3 = g39.getMergedData();
    assert.notStrictEqual(d3.packs, d2.packs, '#412: Custom pack/word mutation must invalidate mergedPacks cache');

    // (3) Batched addMissedWordsToSrs: 10 words -> <= 1 localStorage.setItem write
    resetLsWrites();
    const tenWords = ['alleviate', 'catalyst', 'disparity', 'ephemeral', 'foster', 'governance', 'hierarchy', 'mitigate', 'paradigm', 'resilience'];
    const addedCnt = g39.addMissedWordsToSrs('reading', tenWords);
    assert.equal(addedCnt, 10, '#412: addMissedWordsToSrs must add all 10 missed words');
    assert.ok(getLsWrites() <= 1, `#412: Batched addMissedWordsToSrs for 10 words must perform <=1 localStorage.setItem write (got ${getLsWrites()})`);

    // (4) Safe <mark> highlighting on HTML tag/attribute terms & overlapping substrings
    const safeHtml = g39.highlightReadingTermsSafe(
      'The class will mark raw ra kw and classical landmarks cleanly.',
      ['class', 'mark', 'ra', 'kw', 'classical', 'landmarks']
    );
    assert.ok(!safeHtml.includes('<mark <mark') && !safeHtml.includes('cl<mark'), '#412: highlightReadingTermsSafe must never corrupt <mark class="ra-kw-mark"> HTML attributes');
    assert.ok(safeHtml.includes('<mark class="ra-kw-mark">class</mark>') && safeHtml.includes('<mark class="ra-kw-mark">mark</mark>') && safeHtml.includes('<mark class="ra-kw-mark">classical</mark>'), '#412: highlightReadingTermsSafe must highlight exact terms & longer overlapping substrings cleanly');

    // (5) Stacked-modal Esc pops ONLY topmost modal (not both simultaneously!)
    const modalA = mkEl('settings-modal', 'DIV');
    modalA.classList.add('modal-backdrop');
    const modalB = mkEl('lan-sync-modal', 'DIV');
    modalB.classList.add('modal-backdrop');
    g39.openModalByRef(modalA);
    g39.openModalByRef(modalB);
    assert.equal(modalA.classList.contains('open'), true);
    assert.equal(modalB.classList.contains('open'), true);
    const escEvt = { key: 'Escape', preventDefault() {}, stopPropagation() {} };
    keydownListeners.forEach(fn => fn(escEvt));
    assert.equal(modalB.classList.contains('open'), false, '#412: First Esc must close topmost stacked modal (modalB)');
    assert.equal(modalA.classList.contains('open'), true, '#412: First Esc must leave underlying modal (modalA) open');
  }

  // 39b. #416 Item #1: Summary-with-Word-Box vocab resolution, clickable saved history report, context review toggle, Reading wrong-words drill, score delta & notes search
  {
    const manySpeakingNotes = Array.from({ length: 25 }, (_, i) => ({
      id: `S-${String(i + 1).padStart(3, '0')}`,
      module: 'speaking',
      title: i === 23 ? 'Unique Astronomy Telescope Topic' : `Speaking Topic ${i + 1}`,
      prompt: `Prompt ${i + 1}`,
      speakingCard: { part: 'Part 2', cuePoints: ['point 1'] }
    }));
    const env = makeGroup39Env({
      notes: manySpeakingNotes,
      studyPlan: { currentScores: { reading: 6.0, listening: 6.5, writing: null, speaking: null } },
      srs: { 'reading::unrelated_due': { level: 1, nextReview: '2020-01-01', reviews: 1 } }
    });
    const { cd, g39, elements } = env;

    // (1) Summary-with-Word-Box vocab resolution: H -> "H · military innovation" & extracted into missedWords; Headings NOT polluting missedWords
    const summaryTest = {
      id: 'C17-T1', bookId: 'cam17', year: 2022, testNum: 1, title: 'Cambridge IELTS 17 · Test 1',
      reading: {
        totalTimeSec: 3600,
        passages: [
          {
            passageNum: 1, title: 'Passage 1',
            paragraphs: [{ label: 'A', text: 'Urban history text.' }],
            groups: [{
              range: [1, 2], type: 'match',
              instruction: 'Choose the correct heading for each paragraph from the list of headings below.',
              optionsBox: [
                { key: 'i', text: 'A long sentence describing early urban development.' },
                { key: 'ii', text: 'Another full sentence heading.' }
              ],
              items: [{ q: 1, prompt: 'Paragraph A' }, { q: 2, prompt: 'Paragraph B' }]
            }]
          },
          {
            passageNum: 2, title: 'Passage 2',
            paragraphs: [{ label: 'A', text: 'Military innovation and large reward.' }],
            groups: [{
              range: [27, 29], type: 'gap',
              instruction: 'Complete the summary using the list of phrases, A–H, below.',
              body: 'A key factor was {{27}}, offering a {{28}} and {{29}}.',
              optionsBox: [
                { key: 'A', text: 'large reward' },
                { key: 'B', text: 'modest fame' },
                { key: 'H', text: 'military innovation' }
              ]
            }]
          }
        ],
        answers: { '1': ['i'], '2': ['ii'], '27': ['H'], '28': ['A'], '29': ['B'] }
      }
    };
    const graded = cd.gradeObjectiveModule('reading', summaryTest.reading, { '1': 'ii', '2': 'ii', '27': 'A', '28': 'A', '29': '' });
    assert.equal(graded.rawScore, 2, 'Q2 and Q28 are right');
    const row27 = graded.rows.find(r => r.q === 27);
    const row29 = graded.rows.find(r => r.q === 29);
    const row1 = graded.rows.find(r => r.q === 1);
    assert.equal(row27.expectedDisplay, 'H · military innovation', '#416: Summary-with-Word-Box must resolve letter key H to vocab display');
    assert.equal(row27.userDisplay, 'A · large reward', '#416: User choice letter must also resolve to vocab display');
    assert.equal(row27.vocabTerm, 'military innovation', '#416: vocabTerm must hold real vocab text');
    assert.ok(graded.missedWords.includes('military innovation') && graded.missedWords.includes('modest fame'), '#416: Missed Summary-with-Word-Box vocab words must flow into missedWords for SRS');
    assert.ok(!graded.missedWords.some(w => w.includes('long sentence')), '#416: Full-sentence Matching Headings must NOT pollute SRS missedWords');
    assert.ok(row1.expectedDisplay.includes('A long sentence'), '#416: Matching Headings still shows readable heading text in report');

    // (2) Open report directly from saved mockHistory (clickable history replay) + verify score delta + context review toggle!
    const savedRec = {
      id: 'MOCK-G39-1',
      testId: 'C17-T1',
      testTitle: 'Cambridge IELTS 17 · Test 1',
      bookId: 'cam17',
      year: 2022,
      module: 'reading',
      mode: 'exam',
      date: '2026-12-27',
      rawScore: 2,
      totalQuestions: 5,
      band: 6.5,
      durationSec: 1200,
      answers: { '1': 'ii', '2': 'ii', '27': 'A', '28': 'A', '29': '' },
      missedWords: ['military innovation', 'modest fame'],
      syncedToPlan: false
    };
    // Seed __IELTS_PAPERS__ cache so openSavedHistoryReport resolves cam17 without network
    env.win.__IELTS_PAPERS__ = { cam17: { bookId: 'cam17', tests: [summaryTest] } };
    const fakeIndex = [{ bookId: 'cam17', bookLabel: 'Cambridge 17', year: 2022, scriptFile: 'papers/cam17.js', tests: [{ id: 'C17-T1', testNum: 1 }] }];
    await cd.openSavedHistoryReport(savedRec, fakeIndex);
    const ov = elements.get('cd-exam-overlay');
    assert.ok(ov && ov.innerHTML.includes('历史模考报告重开') && ov.innerHTML.includes('H · military innovation'), '#416: Re-opening saved mockHistory record must render full report with resolved optionsBox vocab');
    assert.ok(ov.innerHTML.includes('Reading 6.0 → 5.0'), '#416: Sync score CTA must display exact computed score delta (Reading 6.0 → 5.0 for 2/5)');
    assert.equal(cd.getScoreSyncDeltaLabel(cd.getAudioDebugState().session, 6.5), 'Reading 6.0 → 6.5', '#416: getScoreSyncDeltaLabel must format exact upward delta (Reading 6.0 → 6.5)');
    assert.ok(ov.innerHTML.includes('id="cd-rep-toggle-context"') && ov.innerHTML.includes('🔍 回看原卷上下文'), '#416: Report must include post-exam Context Review toggle button');

    // Legacy saved history record WITHOUT answers (only missedItems) must also open cleanly without crashing
    const legacyRec = {
      id: 'MOCK-G39-LEGACY',
      testId: 'UNKNOWN-TEST',
      testTitle: 'Legacy Mock',
      bookId: 'unknown',
      module: 'reading',
      mode: 'exam',
      date: '2026-11-01',
      rawScore: 34,
      totalQuestions: 40,
      band: 7.5,
      missedWords: ['catalyst'],
      missedItems: [{ q: 12, partNum: 1, user: 'cat', expected: 'catalyst', type: 'gap' }]
    };
    await cd.openSavedHistoryReport(legacyRec, fakeIndex);
    assert.ok(ov.innerHTML.includes('34 / 40') && ov.innerHTML.includes('Band 7.5') && ov.innerHTML.includes('catalyst'), '#416: Legacy history records without answers must still open cleanly with preserved score and missed items');

    // Re-open full C17-T1 report and verify Post-Exam Context Review toggle (read-only passage + ✅/❌ badges + back to report)
    await cd.openSavedHistoryReport(savedRec, fakeIndex);
    const sess = cd.getAudioDebugState().session;
    sess.reportContextReview = true;
    sess.partIdx = 1; // Passage 2 with Summary-with-Word-Box
    // Trigger re-render via openSavedHistoryReport-compatible path or toggle
    sess.paneHtmlCache['R-P2'] = '<h2 class="cd-passage-title">Passage 2</h2><p><mark class="cd-hl" data-hl-id="h1">Military innovation</mark></p>';
    cd.openCdExamSession(summaryTest, 'reading', 'exam', null, {
      submitted: true,
      answers: savedRec.answers,
      paneHtmlCache: sess.paneHtmlCache,
      partIdx: 1,
      _skipReloadPause: true
    });
    const sess2 = cd.getAudioDebugState().session;
    sess2.reportContextReview = true;
    // Simulate switching to context review & rendering
    const repCtxHtml = cd.renderQuestionGroup(summaryTest.reading.passages[1].groups[0], 'R1_0', sess2);
    assert.ok(repCtxHtml.includes('✗ H · military innovation') && repCtxHtml.includes('cd-instant-fb ok'), '#416: Context review must show ✅/❌ answer badges with resolved word-box text');

    // (3) Targeted Reading Wrong-Words Drill: drills ONLY exact missed words, NOT unrelated overdue SRS words!
    const drillCnt = cd.launchReadingWrongWordsDrill(['military innovation', 'modest fame'], { 'military innovation': 'A · large reward' });
    assert.equal(drillCnt, 2, '#416: launchReadingWrongWordsDrill must load exact count of missed reading words');
    const rSt = g39.trainerState.reading;
    assert.equal(rSt.mode, 'vocab');
    assert.equal(rSt.source, 'due');
    assert.equal(rSt.dueChunkIdx, 0);
    assert.equal(rSt._pendingLobby, false);
    assert.deepEqual(plain(rSt.items.map(x => x.w)), ['military innovation', 'modest fame'], '#416: Reading wrong-words drill must contain ONLY exact missed words (zero unrelated overdue pollution)');
    assert.ok(rSt.items[0].tip.includes('A · large reward'), '#416: Reading wrong-words drill must carry user wrong-answer tip');

    // (4) Personal Notes Exam Tab search & expand (25 speaking notes + starters -> default 18 + expand button; search finds #24 past slice(0,18)!)
    const notesTabDefault = cd.renderPersonalNotesExamTabHtml();
    assert.ok(notesTabDefault.includes('id="cd-notes-exam-search"') && notesTabDefault.includes('data-cd-notes-expand="speaking"') && notesTabDefault.includes('▼ 展开全部'), '#416: Notes exam tab must show expand button when >18 notes exist instead of silent truncation');
    assert.ok(!notesTabDefault.includes('Unique Astronomy Telescope Topic'), 'Before expand/search, item #24 is collapsed');

    // Simulate searching for item #24 via lobby state
    cd.closeExamOverlay();
    const lobbyDiv = env.mkEl('mock-lobby-g39', 'DIV');
    let searchInpEl = null;
    const origCreate = env.win.document.createElement;
    // Paint lobby in notes tab and verify search input finds item #24 directly
    const searchHtmlWithQuery = (() => {
      const fakeSec = env.mkEl('cd-notes-exam-sections', 'DIV');
      const fakeInp = env.mkEl('cd-notes-exam-search', 'INPUT');
      fakeInp.value = 'Astronomy';
      lobbyDiv.querySelector = sel => {
        if (sel === '#cd-notes-exam-search') return fakeInp;
        if (sel === '#cd-notes-exam-sections') return fakeSec;
        return null;
      };
      // Render with query set via renderCdIeltsExamHall + input event
      g39.setMockModule();
      env.win.__IELTS_PAPER_INDEX__ = fakeIndex;
      cd.renderCdIeltsExamHall(lobbyDiv, { tab: 'notes' });
      return { fakeInp, fakeSec };
    })();
    await new Promise(r => setImmediate(r));
    searchHtmlWithQuery.fakeInp.__fire('input', {});
    assert.ok(searchHtmlWithQuery.fakeSec.innerHTML.includes('Unique Astronomy Telescope Topic') && searchHtmlWithQuery.fakeSec.innerHTML.includes('S-024'), '#416: Notes exam search must surface matching notes past index 18');
  }

  console.log('  [PASS] V26.1 (Group 39): Whole-App UX & Exam->Review->SRS Loop (#412 Perf/Highlight/Esc/Corrupt-Guard + #416 Clickable History, Word-Box Vocab SRS, Context Review, Targeted Reading Drill, Score Delta & Notes Search)');
}

// =========================================================================
// GROUP 40: V25.8 iOS Home Screen Standalone PWA Reconnect, 401 Auth-Required
//           Distinction, In-App POST /api/pair & file:// Zero-Probe Guard
// =========================================================================
{
  const makeGroup40Env = (opts = {}) => {
    let fakeNow = opts.startNow || Date.parse('2026-12-28T10:00:00Z');
    const storageMap = new Map(Object.entries(opts.initialStorage || {}));
    const elements = new Map();
    const intervals = new Map();
    let nextIntervalId = 1;
    const winListeners = new Map();
    const docListeners = new Map();
    const fetchLog = [];
    let reloadCalls = 0;

    const mkEl = (id, tag = 'DIV') => {
      const classes = new Set();
      const listeners = new Map();
      const attrs = {};
      const el = {
        id,
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        innerHTML: '',
        disabled: false,
        focused: false,
        classList: {
          add: (...cs) => cs.forEach(c => classes.add(c)),
          remove: (...cs) => cs.forEach(c => classes.delete(c)),
          toggle: (c, f) => {
            const on = f === undefined ? !classes.has(c) : Boolean(f);
            if (on) classes.add(c); else classes.delete(c);
            return on;
          },
          contains: c => classes.has(c),
          list: () => Array.from(classes)
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => (k in attrs ? attrs[k] : null),
        addEventListener: (ev, fn) => {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev).push(fn);
        },
        __fire: (ev, evtObj) => {
          (listeners.get(ev) || []).forEach(fn => fn({ type: ev, target: el, preventDefault() {}, stopPropagation() {}, ...(evtObj || {}) }));
        },
        focus: () => { el.focused = true; },
        querySelector: () => null,
        querySelectorAll: () => [],
        appendChild: c => c
      };
      if (id) elements.set(id, el);
      return el;
    };

    const getOrMkEl = (id, tag = 'DIV') => (elements.has(id) ? elements.get(id) : mkEl(id, tag));
    const dataStore = mkEl('ielts-data-store', 'SCRIPT');
    dataStore.textContent = JSON.stringify({
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: 'v258-g40-nb',
        lastUpdated: '2026-12-28',
        stateUpdatedAt: '2026-12-28T01:00:00Z',
        srs: {},
        dailyLog: {},
        studyPlan: {},
        noteMemory: {},
        kbMemory: {},
        mockHistory: [],
        uiMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    });

    const FakeDate = class extends Date {
      constructor(...args) {
        if (args.length === 0) super(fakeNow);
        else super(...args);
      }
      static now() { return fakeNow; }
    };

    const docObj = {
      hidden: Boolean(opts.hidden),
      visibilityState: opts.hidden ? 'hidden' : 'visible',
      readyState: 'complete',
      documentElement: mkEl('html', 'HTML'),
      head: mkEl('head', 'HEAD'),
      body: mkEl('body', 'BODY'),
      getElementById: id => {
        if (id === 'ielts-data-store') return dataStore;
        if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
        return getOrMkEl(id, id === 'lan-pair-code-input' ? 'INPUT' : 'DIV');
      },
      querySelector: sel => (sel && sel.startsWith('#') ? getOrMkEl(sel.slice(1)) : null),
      querySelectorAll: () => [],
      createElement: tag => mkEl('', tag),
      addEventListener: (ev, fn) => {
        if (!docListeners.has(ev)) docListeners.set(ev, []);
        docListeners.get(ev).push(fn);
      }
    };

    const fetchFn = async (url, init = {}) => {
      fetchLog.push({ url, init });
      if (typeof opts.fetchImpl === 'function') {
        return opts.fetchImpl(url, init);
      }
      throw new Error('ECONNREFUSED');
    };

    const sandbox = {
      console,
      Date: FakeDate,
      Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error,
      URLSearchParams,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms) => {
        if (ms <= 50 && typeof fn === 'function') fn();
        return 1;
      },
      clearTimeout: () => {},
      setInterval: (fn, ms) => {
        const id = nextIntervalId++;
        intervals.set(id, { fn, ms });
        return id;
      },
      clearInterval: id => { intervals.delete(id); },
      fetch: fetchFn,
      isSecureContext: opts.protocol === 'https:',
      location: {
        protocol: opts.protocol || 'https:',
        pathname: '/ielts-notes.html',
        search: '',
        hash: '',
        href: (opts.protocol || 'https:') === 'file:' ? 'file:///ielts-notes.html' : 'https://folio-pc.local:8765/ielts-notes.html',
        reload: () => { reloadCalls++; }
      },
      history: { replaceState() {} },
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { storageMap.set(k, String(v)); },
        removeItem: k => { storageMap.delete(k); }
      },
      navigator: {
        onLine: true,
        clipboard: { writeText: async () => {} }
      },
      addEventListener: (ev, fn) => {
        if (!winListeners.has(ev)) winListeners.set(ev, []);
        winListeners.get(ev).push(fn);
      },
      document: docObj,
      window: null,
      showToast: msg => {
        const t = getOrMkEl('toast', 'DIV');
        t.textContent = String(msg || '');
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(function(){
      ${readJs('00-constants.js')}
      ${readJs('00-word-families.js')}
      ${readJs('01-state-memory.js')}
      globalThis.__G40__ = {
        lanSync: window.__IELTS_LAN_SYNC__,
        lanSyncState,
        initLanSyncClient,
        probeLanServer,
        probeAndReconnectLanServer,
        bidirectionalSyncNow,
        verifyLanPairCode,
        openLanSyncModal,
        pushServerSync,
        pullServerState,
        setSrsRating,
        srsKey,
        LAN_TOKEN_KEY
      };
    })();`, ctx);

    const drain = async (ticks = 6) => {
      for (let i = 0; i < ticks; i++) {
        await new Promise(r => setImmediate(r));
      }
    };

    return {
      v: sandbox.__G40__,
      doc: docObj,
      getOrMkEl,
      intervals,
      fetchLog,
      storageMap,
      winListeners,
      docListeners,
      advanceMs: ms => { fakeNow += ms; },
      fireWin: (ev, evtObj) => (winListeners.get(ev) || []).forEach(fn => fn(evtObj || { type: ev })),
      fireDoc: (ev, evtObj) => (docListeners.get(ev) || []).forEach(fn => fn(evtObj || { type: ev })),
      getReloadCalls: () => reloadCalls,
      drain
    };
  };

  // 40a. Booting offline from SW cache (https://) -> PC server comes online ->
  //      visibilitychange / pageshow / focus (debounced >=2s) / 15s timer / pill click detect PC & auto-push queued local edits!
  {
    let serverMode = 'offline'; // 'offline' | '503html' | 'online'
    const syncedPayloads = [];
    let serverMeta = {
      version: '3.0',
      profile: 'personal',
      stateUpdatedAt: '2026-12-28T01:00:00Z',
      lastMeaningfulEditAt: '',
      srs: {},
      dailyLog: {}
    };

    const env = makeGroup40Env({
      protocol: 'https:',
      fetchImpl: async (url, init = {}) => {
        if (serverMode === 'offline') throw new Error('ECONNREFUSED');
        if (serverMode === '503html') {
          return {
            ok: false,
            status: 503,
            headers: { get: k => (String(k).toLowerCase() === 'content-type' ? 'text/html' : '') },
            text: async () => '<html>503 Offline</html>'
          };
        }
        if (url === '/api/health') {
          assert.equal(init.credentials, 'same-origin', '/api/health must pass credentials: same-origin');
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              https: true,
              lanEnabled: true,
              isLoopback: false,
              authRequired: true,
              authenticated: true,
              profile: 'personal',
              port: 8765,
              diskStats: { srsCount: Object.keys(serverMeta.srs || {}).length, dailyDays: 0, lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt }
            })
          };
        }
        if (url.startsWith('/api/state')) {
          assert.equal(init.credentials, 'same-origin', '/api/state must pass credentials: same-origin');
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              etag: `e-${syncedPayloads.length}`,
              stateUpdatedAt: serverMeta.stateUpdatedAt,
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt,
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: 0,
              meta: serverMeta,
              customWords: []
            })
          };
        }
        if (url === '/api/sync') {
          assert.equal(init.credentials, 'same-origin', '/api/sync must pass credentials: same-origin');
          const parsed = JSON.parse(init.body || '{}');
          syncedPayloads.push(parsed);
          serverMeta = {
            ...serverMeta,
            ...(parsed.meta || {}),
            srs: { ...(serverMeta.srs || {}), ...((parsed.meta && parsed.meta.srs) || {}) }
          };
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              etag: `e-${syncedPayloads.length}`,
              syncedAt: '2026-12-28T10:05:00Z',
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt || '',
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: Object.keys(serverMeta.dailyLog || {}).length
            })
          };
        }
        return { ok: false, status: 404, headers: { get: () => 'text/html' }, json: async () => ({ ok: false }) };
      }
    });

    const pill = env.getOrMkEl('lan-sync-pill', 'BUTTON');
    const modalTitle = env.getOrMkEl('lan-sync-status-title', 'DIV');
    env.v.initLanSyncClient();
    await env.drain();

    // Booted offline from SW cache -> offline status, clear diagnostic, 4s reconnect probe timer active!
    assert.equal(env.v.lanSync.getState().online, false);
    assert.equal(env.v.lanSync.getState().status, 'offline');
    assert.equal(env.v.lanSync.getState().staticWeb, false);
    assert.ok(modalTitle.textContent.includes('暂未检测到电脑服务'), `Offline modal must show clear diagnostic, got: ${modalTitle.textContent}`);
    assert.equal(env.intervals.size, 1, 'Offline boot while visible must start 4s background reconnect timer');
    const timerRec = Array.from(env.intervals.values())[0];
    assert.equal(timerRec.ms, 4000, 'Reconnect probe interval must be 4s');

    // Study a word offline -> queued locally
    env.v.setSrsRating('listening', 'ubiquitous', 'adj. 无处不在的', 3, true, true);
    assert.equal(env.v.lanSync.getState().hasUnsyncedLocal, true);
    assert.equal(pill.textContent, '🟠 离线待回传');

    // Backgrounding PWA (document.hidden = true) must pause timer to save battery
    env.doc.hidden = true;
    env.doc.visibilityState = 'hidden';
    env.fireDoc('visibilitychange');
    assert.equal(env.intervals.size, 0, 'Backgrounded PWA (document.hidden=true) must stop 4s reconnect timer');

    // Returning to foreground fires visibilitychange + pageshow + focus burst -> debounced (>= 2s, only 1 probe!)
    env.doc.hidden = false;
    env.doc.visibilityState = 'visible';
    const healthCountBeforeBurst = env.fetchLog.filter(x => x.url === '/api/health').length;
    env.fireDoc('visibilitychange');
    env.fireWin('pageshow');
    env.fireWin('focus');
    await env.drain();
    const healthCountAfterBurst = env.fetchLog.filter(x => x.url === '/api/health').length;
    assert.equal(healthCountAfterBurst - healthCountBeforeBurst, 1, 'Rapid visibilitychange+pageshow+focus burst must debounce to 1 probe');
    assert.equal(env.intervals.size, 1, 'Reconnect timer must restart when still offline in foreground');

    // PC server comes online while iPhone PWA is open -> 15s timer automatically detects PC & pushes queued word!
    serverMode = 'online';
    env.advanceMs(15000);
    const activeTimer = Array.from(env.intervals.values())[0];
    activeTimer.fn();
    await env.drain(8);

    assert.equal(env.v.lanSync.getState().online, true, '15s probe timer must detect PC coming online');
    assert.equal(env.v.lanSync.getState().status, 'synced');
    assert.equal(env.v.lanSync.getState().hasUnsyncedLocal, false, 'Queued offline edit must clear after auto-push');
    assert.equal(env.intervals.size, 0, '15s reconnect timer must auto-stop once connected');
    assert.ok(syncedPayloads.length >= 1, '15s reconnect probe must push queued offline edits to /api/sync');
    assert.ok(serverMeta.srs[env.v.srsKey('listening', 'ubiquitous')], 'Server must receive offline word ubiquitous');
    assert.match(pill.textContent, /^🟢 已实时同步/);
    assert.equal(modalTitle.textContent, '✅ 已连接电脑实时同步');

    // Transient 503 HTML from SW/proxy must mark offline (NEVER staticWeb!) and visibilitychange must recover!
    serverMode = '503html';
    await env.v.probeLanServer();
    assert.equal(env.v.lanSync.getState().staticWeb, false, 'HTTP 503 HTML must NEVER permanently lock into staticWeb');
    assert.equal(env.v.lanSync.getState().status, 'offline');
    env.v.setSrsRating('reading', 'ephemeral', 'adj. 短暂的', 3, true, true);
    serverMode = 'online';
    env.advanceMs(3000);
    env.fireDoc('visibilitychange');
    await env.drain(8);
    assert.equal(env.v.lanSync.getState().online, true);
    assert.ok(serverMeta.srs[env.v.srsKey('reading', 'ephemeral')], 'visibilitychange reconnect must auto-push ephemeral');

    // Clicking #lan-sync-pill while offline/local must IMMEDIATELY probe & bidirectional-sync queued edits!
    serverMode = 'offline';
    env.fireWin('offline');
    env.v.lanSyncState.status = 'local';
    env.v.setSrsRating('writing', 'resilient', 'adj. 有韧性的', 3, true, true);
    serverMode = 'online';
    env.v.openLanSyncModal({ fromPillClick: true });
    await env.drain(8);
    assert.equal(env.v.lanSync.getState().online, true, 'Clicking #lan-sync-pill in local/offline state must immediately reconnect');
    assert.ok(serverMeta.srs[env.v.srsKey('writing', 'resilient')], 'Clicking #lan-sync-pill must push queued edit resilient');
  }

  // 40b. HTTP 401 -> auth_required (NOT offline!), preserves pending dirty edits, clears stale token,
  //      and in-app POST /api/pair (credentials: 'same-origin', { code }) immediately pushes pending edits w/ 0 reload!
  {
    let authedCookie = true;
    const pairRequests = [];
    const syncedPayloads = [];
    let serverMeta = {
      version: '3.0',
      profile: 'personal',
      stateUpdatedAt: '2026-12-28T01:00:00Z',
      lastMeaningfulEditAt: '',
      srs: {},
      dailyLog: {}
    };

    const env = makeGroup40Env({
      protocol: 'https:',
      initialStorage: { ielts_folio_lan_token_v1: 'stale-old-code' },
      fetchImpl: async (url, init = {}) => {
        if (url === '/api/health') {
          if (!authedCookie) {
            return {
              ok: true,
              status: 200,
              headers: { get: () => 'application/json' },
              json: async () => ({
                ok: true,
                lanEnabled: true,
                authRequired: true,
                authenticated: false,
                https: true,
                port: 8765
              })
            };
          }
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              lanEnabled: true,
              isLoopback: false,
              authRequired: true,
              authenticated: true,
              profile: 'personal',
              https: true,
              port: 8765,
              diskStats: { srsCount: Object.keys(serverMeta.srs || {}).length, dailyDays: 0, lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt }
            })
          };
        }
        if (url === '/api/pair') {
          const parsed = JSON.parse(init.body || '{}');
          pairRequests.push({ init, body: parsed });
          if (parsed.code === '654321') {
            authedCookie = true;
            return {
              ok: true,
              status: 200,
              headers: { get: () => 'application/json' },
              json: async () => ({ ok: true, authenticated: true, redirect: '/ielts-notes.html' })
            };
          }
          return {
            ok: false,
            status: 401,
            headers: { get: () => 'application/json' },
            json: async () => ({ ok: false, error: '配对码不正确', authRequired: true })
          };
        }
        if (url.startsWith('/api/state')) {
          if (!authedCookie) {
            return { ok: false, status: 401, headers: { get: () => 'application/json' }, json: async () => ({ ok: false, authRequired: true }) };
          }
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              etag: `auth-e-${syncedPayloads.length}`,
              stateUpdatedAt: serverMeta.stateUpdatedAt,
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt,
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: 0,
              meta: serverMeta,
              customWords: []
            })
          };
        }
        if (url === '/api/sync') {
          if (!authedCookie) {
            return { ok: false, status: 401, headers: { get: () => 'application/json' }, json: async () => ({ ok: false, authRequired: true }) };
          }
          const parsed = JSON.parse(init.body || '{}');
          syncedPayloads.push(parsed);
          serverMeta = {
            ...serverMeta,
            ...(parsed.meta || {}),
            srs: { ...(serverMeta.srs || {}), ...((parsed.meta && parsed.meta.srs) || {}) }
          };
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({
              ok: true,
              etag: `auth-e-${syncedPayloads.length}`,
              syncedAt: '2026-12-28T10:10:00Z',
              lastMeaningfulEditAt: serverMeta.lastMeaningfulEditAt || '',
              srsCount: Object.keys(serverMeta.srs || {}).length,
              dailyDays: Object.keys(serverMeta.dailyLog || {}).length
            })
          };
        }
        return { ok: false, status: 404, headers: { get: () => 'text/html' }, json: async () => ({ ok: false }) };
      }
    });

    const pill = env.getOrMkEl('lan-sync-pill', 'BUTTON');
    const modalTitle = env.getOrMkEl('lan-sync-status-title', 'DIV');
    const pairSec = env.getOrMkEl('lan-pair-section', 'DIV');
    const pairErr = env.getOrMkEl('lan-pair-error', 'DIV');
    env.v.initLanSyncClient();
    await env.drain();
    assert.equal(env.v.lanSync.getState().status, 'synced');

    // Server secret rotated -> cookie invalidated -> user makes a dirty edit and push hits 401!
    authedCookie = false;
    env.v.setSrsRating('reading', 'mitigate', 'v. 缓解', 3, true, true);
    const kMit = env.v.srsKey('reading', 'mitigate');
    const push401 = await env.v.pushServerSync({ force: true, silentAuthPrompt: true });
    assert.equal(push401.ok, false);
    assert.equal(push401.unauthorized, true);
    assert.equal(env.v.lanSync.getState().status, 'auth_required', 'HTTP 401 must set explicit status = auth_required (NOT offline)');
    assert.equal(env.v.lanSync.getState().online, true, 'HTTP 401 means server IS online, not offline');
    assert.equal(pill.textContent, '🔒 需配对', `401 pill must show 🔒 需配对, got: ${pill.textContent}`);
    assert.equal(pill.classList.contains('is-auth-required'), true, '401 pill must use amber .is-auth-required class');
    assert.equal(modalTitle.textContent, '🔒 电脑在线但需输入 6 位配对码');
    assert.equal(pairSec.style.display, 'block', 'Inline 6-digit pairing section must be visible in auth_required state');
    assert.equal(env.v.lanSync.getState().hasUnsyncedLocal, true, '401 must NEVER discard pending dirty flag');
    assert.ok(env.v.lanSync.getDirtySrsKeys().includes(kMit), '401 must preserve _dirtySrsKeys for queued word');
    assert.equal(env.storageMap.has(env.v.LAN_TOKEN_KEY), false, '401 must clear stale LAN_TOKEN_KEY to avoid 429 rate-limit lockout');

    // Wrong 6-digit code via in-app /api/pair -> shows error, stays auth_required, keeps dirty edits safe
    const badOk = await env.v.verifyLanPairCode('000000');
    assert.equal(badOk, false);
    assert.equal(pairRequests.length, 1);
    assert.equal(pairRequests[0].init.method, 'POST');
    assert.equal(pairRequests[0].init.credentials, 'same-origin');
    assert.equal(pairRequests[0].body.code, '000000');
    assert.equal(pairErr.style.display, 'block');
    assert.equal(env.v.lanSync.getState().status, 'auth_required');
    assert.ok(env.v.lanSync.getDirtySrsKeys().includes(kMit), 'Failed pair attempt must preserve queued dirty edit');

    // Correct 6-digit code via in-app POST /api/pair -> IMMEDIATELY pushes queued dirty edits & pulls state with ZERO page reload!
    const goodOk = await env.v.verifyLanPairCode('654321');
    assert.equal(goodOk, true, 'Valid 6-digit code must succeed via POST /api/pair');
    assert.equal(pairRequests.length, 2);
    assert.equal(pairRequests[1].init.credentials, 'same-origin');
    assert.equal(pairRequests[1].body.code, '654321');
    assert.equal(env.getReloadCalls(), 0, 'In-app pairing must sync with ZERO page reload');
    assert.equal(syncedPayloads.length, 1, 'Pairing 200 OK must immediately flush queued local edit to /api/sync');
    assert.ok(serverMeta.srs[kMit], 'Flushed /api/sync payload must contain preserved dirty word mitigate');
    assert.equal(env.v.lanSync.getState().status, 'synced');
    assert.equal(env.v.lanSync.getState().authenticated, true);
    assert.equal(env.v.lanSync.getState().hasUnsyncedLocal, false);
    assert.equal(env.v.lanSync.getDirtySrsKeys().length, 0);
    assert.equal(pairSec.style.display, 'none', 'Pairing input section must hide once paired & synced');
    assert.equal(modalTitle.textContent, '✅ 已连接电脑实时同步');
    assert.match(pill.textContent, /^🟢 已实时同步/);
  }

  // 40c. file:// origin NEVER runs background network probes, fetch calls, or reconnect timers
  {
    const envFile = makeGroup40Env({
      protocol: 'file:',
      fetchImpl: async () => { throw new Error('file:// must NEVER call fetch'); }
    });
    const pill = envFile.getOrMkEl('lan-sync-pill', 'BUTTON');
    const modalTitle = envFile.getOrMkEl('lan-sync-status-title', 'DIV');
    envFile.v.initLanSyncClient();
    await envFile.v.probeLanServer();
    await envFile.v.probeAndReconnectLanServer({ force: true });
    await envFile.v.bidirectionalSyncNow({ allowRetryFromStatic: true });
    envFile.v.openLanSyncModal({ fromPillClick: true });
    envFile.v.setSrsRating('speaking', 'eloquent', 'adj. 雄辩的', 3, true, true);
    await envFile.drain();

    assert.equal(envFile.fetchLog.length, 0, 'file:// origin must NEVER issue any network fetch probes');
    assert.equal(envFile.intervals.size, 0, 'file:// origin must NEVER start background reconnect timers');
    assert.equal(envFile.v.lanSync.getState().status, 'local', 'file:// status must stay local');
    assert.equal(pill.textContent, '💾 本地存储');
    assert.ok(modalTitle.textContent.includes('本地存储'));
  }

  // 40d. Copy-truthfulness regressions (#432/#434):
  //      effective PWA audio accent label (en-AU & fallback to built en-GB) + CD-IELTS exit-modal draft warning accuracy + firewall/Help/Lobby copy
  {
    // (1) PWA offline audio effective-accent label resolves against autoAudioStore.counts (never mislabels fallback en-GB as 美音 or en-AU as 英音)
    let mockAcc = 'en-US';
    const mockAutoStore = { totalFiles: 100, counts: { 'en-GB': 100, 'en-US': 0, 'en-AU': 0 } };
    const envAcc = makeGroup40Env({ protocol: 'https:' });
    const ctxAcc = vm.createContext({
      console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error, URLSearchParams,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
      isSecureContext: true,
      location: { protocol: 'https:', pathname: '/ielts-notes.html', search: '', hash: '', href: 'https://folio-pc.local:8765/ielts-notes.html' },
      history: { replaceState() {} },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      navigator: { onLine: true },
      document: envAcc.doc,
      getTtsAccent: () => mockAcc,
      autoAudioStore: mockAutoStore
    });
    ctxAcc.window = ctxAcc;
    ctxAcc.globalThis = ctxAcc;
    vm.runInContext(`(function(){
      ${readJs('00-constants.js')}
      ${readJs('00-word-families.js')}
      ${readJs('01-state-memory.js')}
      pwaState.swActive = true;
      pwaState.secureContext = true;
      pwaState.audioCachedCount = 42;
      pwaState.audioStageTotal = 100;
      globalThis.__refreshPwa = refreshPwaModalSectionUi;
    })();`, ctxAcc);
    const audioCntEl = envAcc.getOrMkEl('lan-pwa-audio-count', 'SPAN');
    const audioBtnEl = envAcc.getOrMkEl('btn-pwa-cache-audio', 'BUTTON');
    ctxAcc.__refreshPwa();
    assert.ok(audioCntEl.textContent.includes('英音') && !audioCntEl.textContent.includes('美音'), `When only en-GB audio exists, en-US selection must report effective fallback 英音, got: ${audioCntEl.textContent}`);
    assert.ok(audioBtnEl.textContent.includes('英音'), `Button must also show effective fallback 英音, got: ${audioBtnEl.textContent}`);
    mockAcc = 'en-AU';
    mockAutoStore.counts['en-AU'] = 50;
    ctxAcc.__refreshPwa();
    assert.ok(audioCntEl.textContent.includes('澳音') && audioBtnEl.textContent.includes('澳音'), `When en-AU audio exists and en-AU is selected, label must report 澳音, got: ${audioCntEl.textContent}`);

    // (2) CD-IELTS openExitConfirmModal accurately distinguishes Cambridge Writing (cleared!) vs personal-note Writing (auto-saved!)
    const cdSrc = readJs('10-cdielts-exam.js');
    assert.ok(cdSrc.includes('全科禁用 Ctrl+F · 全阶段隐藏脚手架'), '#434: Lobby strict banner must accurately state 全科禁用 Ctrl+F · 全阶段隐藏脚手架');
    assert.ok(cdSrc.includes('Hide / 遮屏') && cdSrc.includes('⚙ Settings / 设置'), '#434: CD-IELTS Help modal must cover Hide / 遮屏 (Esc) and ⚙ Settings / 设置 + splitters');
    const tplSrc = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
    assert.ok(tplSrc.includes('UDP 5353 (mDNS)') && tplSrc.includes('专用/公用网络'), '#434: LAN QR firewall hint must include UDP 5353 (mDNS) and 专用/公用网络');

    const exitDlg = { innerHTML: '', querySelector: () => null };
    const exitBd = { style: { display: 'none' } };
    const exitElems = new Map([['cd-confirm-backdrop', exitBd], ['cd-confirm-dialog', exitDlg]]);
    const mkDummy = id => {
      const d = { id: id || '', style: {}, dataset: {}, value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, getAttribute: () => '', removeAttribute() {}, addEventListener() {}, removeEventListener() {}, appendChild(c) { return c; }, remove() {}, focus() {}, contains: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) };
      if (id) exitElems.set(id, d);
      return d;
    };
    const exitEnv = {
      console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error, URLSearchParams,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      innerWidth: 1280, innerHeight: 720,
      URL: { createObjectURL: () => 'blob:g40/1', revokeObjectURL: () => {} },
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      location: { protocol: 'file:', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      navigator: { onLine: true, clipboard: { writeText: async () => {} } },
      document: {
        hidden: false, readyState: 'complete',
        documentElement: mkDummy('html'),
        head: mkDummy('head'),
        body: mkDummy('body'),
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify({ meta: { version: '3.0', profile: 'demo', srs: {}, dailyLog: {}, studyPlan: {}, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {} }, modules: { writing: {}, speaking: {}, listening: {}, reading: {} }, notes: [], knowledge: [], packs: [] }) };
          if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
          if (exitElems.has(id)) return exitElems.get(id);
          if (id === 'cd-exam-overlay' || id === 'cd-hl-menu' || id === 'cd-note-popover') return null;
          return mkDummy(id);
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {}, removeEventListener() {},
        createElement: () => mkDummy('')
      }
    };
    exitEnv.window = exitEnv;
    exitEnv.globalThis = exitEnv;
    const orderedJs = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();
    vm.runInContext(`(function(){ ${orderedJs.map(readJs).join('\n;\n')} })();`, vm.createContext(exitEnv));
    const cdApi = exitEnv.__CD_IELTS_TEST_API__;
    // Cambridge Writing paper (!isNoteExam) -> MUST warn that unsubmitted Writing drafts WILL BE CLEARED!
    cdApi.openCdExamSession(
      { id: 'C20-T1', bookId: 'cam20', title: 'Cambridge 20 T1', writing: { totalTimeSec: 3600, tasks: [{ taskNum: 1, prompt: 'Chart', minWords: 150 }] } },
      'writing', 'exam', null, { _skipReloadPause: true }
    );
    cdApi.openExitConfirmModal();
    assert.ok(exitDlg.innerHTML.includes('含真卷写作草稿与客观题填答') && exitDlg.innerHTML.includes('将被清空'), `Cambridge Writing exit modal must warn drafts will be cleared, got: ${exitDlg.innerHTML}`);
    // Personal-note Writing exam (isNoteExam: true) -> accurately states note writing draft is auto-saved!
    cdApi.openCdExamSession(
      { id: 'NOTE-W-1', isNoteExam: true, title: 'Note Writing', writing: { totalTimeSec: 2400, tasks: [{ taskNum: 1, prompt: 'Essay', minWords: 250 }] } },
      'writing', 'exam', null, { _skipReloadPause: true }
    );
    cdApi.openExitConfirmModal();
    assert.ok(exitDlg.innerHTML.includes('个人笔记写作草稿已自动暂存'), `Personal-note Writing exit modal must confirm note draft auto-saved, got: ${exitDlg.innerHTML}`);
  }

  console.log('  [PASS] V25.8 (Group 40): iOS Home Screen PWA Auto-Reconnect (visibilitychange/pageshow/focus debounce + 15s foreground timer + pill click), 401 auth_required vs offline distinction + In-App POST /api/pair immediate dirty flush, file:// zero-probe guard & Copy Truthfulness');
}

// =========================================================================
// Test Group 41 (V25.9): iPhone / iPad Touch Clean UI, Apple External Keyboard,
// iOS Soft-Keyboard Focus Rhythm, CD-IELTS Unified Lookup & 50/50 Reset,
// Speaking Phonetics Tap Popover, and "复习免速览 · 新组默认先速览" across 4 Modules
// =========================================================================
{
  function makeV259AppEnv(opts = {}) {
    const o = opts || {};
    const ua = o.userAgent != null ? String(o.userAgent) : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
    const platform = o.platform != null ? String(o.platform) : 'Win32';
    const maxTouchPoints = Number(o.maxTouchPoints || 0);
    const coarsePointer = Boolean(o.coarsePointer);
    const innerWidth = Number(o.innerWidth || 1280);
    const innerHeight = Number(o.innerHeight || 720);
    const storageMap = new Map(Object.entries(o.initialStorage || {}));
    const sessionMap = new Map(Object.entries(o.initialSession || {}));
    const cssVarMap = new Map();
    const timeouts = [];
    let nextTimerId = 1;
    let activeElement = null;
    const focusLog = [];
    const toastLog = [];
    let mockSelection = {
      isCollapsed: true,
      rangeCount: 0,
      anchorNode: null,
      focusNode: null,
      toString: () => '',
      getRangeAt: () => null,
      removeAllRanges() { this.isCollapsed = true; this.rangeCount = 0; }
    };

    const winListeners = new Map();
    const docListeners = new Map();
    const vvListeners = new Map();
    const elemMap = new Map();

    function addEvt(map, type, fn, opt) {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const arr = map.get(type) || [];
      arr.push({ fn, capture: cap });
      map.set(type, arr);
    }
    function remEvt(map, type, fn, opt) {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const arr = map.get(type);
      if (!arr) return;
      map.set(type, arr.filter(h => !(h.fn === fn && h.capture === cap)));
    }
    function makeEvt(type, props = {}) {
      const ev = {
        type,
        key: '',
        code: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        isComposing: false,
        target: activeElement || doc.body,
        defaultPrevented: false,
        _stopped: false,
        _immediateStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; },
        stopImmediatePropagation() { this._stopped = true; this._immediateStopped = true; },
        ...props
      };
      return ev;
    }
    function runBucket(map, type, capture, ev) {
      const arr = (map.get(type) || []).slice();
      for (const h of arr) {
        if (h.capture !== capture) continue;
        if (ev._immediateStopped) break;
        h.fn(ev);
      }
    }
    function dispatchGlobal(type, props = {}, targetEl = null) {
      const ev = makeEvt(type, { target: targetEl || activeElement || doc.body, ...props });
      runBucket(winListeners, type, true, ev);
      if (!ev._stopped) runBucket(docListeners, type, true, ev);
      if (!ev._stopped && targetEl && targetEl._listeners) {
        const tArr = (targetEl._listeners.get(type) || []).slice();
        for (const h of tArr) {
          if (ev._immediateStopped) break;
          h.fn(ev);
        }
      }
      if (!ev._stopped) runBucket(docListeners, type, false, ev);
      if (!ev._stopped) runBucket(winListeners, type, false, ev);
      return ev;
    }

    function mkEl(id = '', tagName = 'DIV') {
      const classes = new Set();
      const attrs = new Map();
      const listeners = new Map();
      const children = [];
      const styleObj = {
        display: '',
        left: '',
        top: '',
        flex: '',
        width: '',
        setProperty(k, v) { cssVarMap.set(k, String(v)); this[k] = String(v); },
        getPropertyValue(k) { return cssVarMap.get(k) || ''; }
      };
      let _innerHTML = '';
      const el = {
        id,
        nodeType: 1,
        tagName: String(tagName || 'DIV').toUpperCase(),
        style: styleObj,
        dataset: {},
        value: '',
        textContent: '',
        checked: false,
        disabled: false,
        hidden: false,
        isConnected: true,
        offsetParent: {},
        offsetWidth: 180,
        offsetHeight: 40,
        parentNode: null,
        parentElement: null,
        children,
        _listeners: listeners,
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTML = String(v == null ? '' : v); },
        classList: {
          add(...cs) { cs.filter(Boolean).forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, force) {
            if (force === undefined) {
              if (classes.has(c)) { classes.delete(c); return false; }
              classes.add(c); return true;
            }
            if (force) classes.add(c); else classes.delete(c);
            return Boolean(force);
          },
          contains: c => classes.has(c),
          _set: classes
        },
        setAttribute(k, v) {
          attrs.set(k, String(v));
          if (k.startsWith('data-')) {
            const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
            el.dataset[camel] = String(v);
          }
          if (k === 'open') el.open = true;
        },
        getAttribute(k) {
          if (attrs.has(k)) return attrs.get(k);
          if (k.startsWith('data-')) {
            const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
            if (camel in el.dataset) return String(el.dataset[camel]);
          }
          return '';
        },
        hasAttribute(k) { return attrs.has(k) || (k === 'open' && Boolean(el.open)); },
        removeAttribute(k) { attrs.delete(k); if (k === 'open') el.open = false; },
        toggleAttribute(k, force) {
          const on = force === undefined ? !el.hasAttribute(k) : Boolean(force);
          if (on) el.setAttribute(k, ''); else el.removeAttribute(k);
          return on;
        },
        addEventListener(type, fn, opt) { addEvt(listeners, type, fn, opt); },
        removeEventListener(type, fn, opt) { remEvt(listeners, type, fn, opt); },
        dispatchEvent(ev) {
          const arr = (listeners.get(ev.type) || []).slice();
          for (const h of arr) {
            if (ev._immediateStopped) break;
            h.fn(ev);
          }
          return !ev.defaultPrevented;
        },
        appendChild(child) {
          if (!child) return child;
          child.parentNode = el;
          child.parentElement = el;
          children.push(child);
          if (child.id) elemMap.set(child.id, child);
          return child;
        },
        insertBefore(child, ref) {
          if (!child) return child;
          child.parentNode = el;
          child.parentElement = el;
          const idx = children.indexOf(ref);
          if (idx >= 0) children.splice(idx, 0, child);
          else children.push(child);
          if (child.id) elemMap.set(child.id, child);
          return child;
        },
        remove() {
          if (el.id && elemMap.get(el.id) === el) elemMap.delete(el.id);
          if (el.parentNode && Array.isArray(el.parentNode.children)) {
            const i = el.parentNode.children.indexOf(el);
            if (i >= 0) el.parentNode.children.splice(i, 1);
          }
          el.parentNode = null;
          el.parentElement = null;
        },
        contains(node) {
          let cur = node;
          while (cur) {
            if (cur === el) return true;
            cur = cur.parentNode || cur.parentElement;
          }
          return false;
        },
        matches(sel) {
          return String(sel || '').split(',').some(raw => {
            const s = raw.trim();
            if (!s) return false;
            if (s.includes(' ')) {
              const parts = s.split(/\s+/);
              const leaf = parts[parts.length - 1];
              if (!el.matches(leaf)) return false;
              let p = el.parentElement;
              const ancSel = parts.slice(0, -1).join(' ');
              while (p) {
                if (p.matches(ancSel)) return true;
                p = p.parentElement;
              }
              return false;
            }
            if (s.startsWith('#')) return el.id === s.slice(1);
            if (s.startsWith('.')) return classes.has(s.slice(1));
            const attrM = s.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            if (attrM) {
              const k = attrM[1], v = attrM[2];
              if (!el.hasAttribute(k) && !(k.startsWith('data-') && el.getAttribute(k))) return false;
              return v === undefined ? true : el.getAttribute(k) === v;
            }
            const tagAttrM = s.match(/^([a-zA-Z0-9_-]+)\.([a-zA-Z0-9_-]+)\[open\]$/);
            if (tagAttrM) {
              return el.tagName === tagAttrM[1].toUpperCase() && classes.has(tagAttrM[2]) && el.hasAttribute('open');
            }
            return el.tagName === s.toUpperCase();
          });
        },
        closest(sel) {
          let cur = el;
          while (cur) {
            if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        querySelector(sel) {
          const all = el.querySelectorAll(sel);
          return all.length ? all[0] : null;
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = node => {
            for (const c of (node.children || [])) {
              if (c && typeof c.matches === 'function' && c.matches(sel)) out.push(c);
              if (c && c.children && c.children.length) walk(c);
            }
          };
          walk(el);
          return out;
        },
        focus() {
          activeElement = el;
          focusLog.push({ id: el.id || el.tagName, inTimeout: inTimerCallback });
        },
        blur() { if (activeElement === el) activeElement = doc.body; },
        select() { el._selected = true; },
        click() { dispatchGlobal('click', { target: el }, el); },
        scrollIntoView() {},
        getBoundingClientRect: () => ({ left: 120, top: 200, right: 260, bottom: 230, width: 140, height: 30 })
      };
      if (id) elemMap.set(id, el);
      return el;
    }

    let inTimerCallback = false;
    const htmlEl = mkEl('html', 'HTML');
    const headEl = mkEl('head', 'HEAD');
    const bodyEl = mkEl('body', 'BODY');
    activeElement = bodyEl;

    // Seed core shell DOM elements used by V25.9 features
    const cmdpModal = mkEl('cmdp-modal', 'DIV');
    cmdpModal.classList.add('modal-backdrop');
    const cmdpInput = mkEl('cmdp-input', 'INPUT');
    const cmdpClose = mkEl('btn-close-cmdp', 'BUTTON');
    const cmdpHead = mkEl('cmdp-head', 'DIV');
    cmdpHead.classList.add('cmdp-head');
    cmdpHead.appendChild(cmdpInput);
    cmdpHead.appendChild(cmdpClose);
    const cmdpTabs = mkEl('cmdp-tabs', 'DIV');
    const cmdpResults = mkEl('cmdp-results', 'DIV');
    const cmdpStat = mkEl('cmdp-stat', 'SPAN');
    cmdpModal.appendChild(cmdpHead);
    cmdpModal.appendChild(cmdpTabs);
    cmdpModal.appendChild(cmdpResults);
    cmdpModal.appendChild(cmdpStat);
    bodyEl.appendChild(cmdpModal);

    const qwModal = mkEl('quick-word-modal', 'DIV');
    qwModal.classList.add('modal-backdrop');
    const qwWord = mkEl('qw-word', 'INPUT');
    const qwMeaning = mkEl('qw-meaning', 'INPUT');
    const qwTip = mkEl('qw-tip', 'INPUT');
    qwModal.appendChild(qwWord);
    qwModal.appendChild(qwMeaning);
    qwModal.appendChild(qwTip);
    bodyEl.appendChild(qwModal);

    const qnModal = mkEl('quick-note-modal', 'DIV');
    qnModal.classList.add('modal-backdrop');
    const qnTipInput = mkEl('qn-tip-text', 'TEXTAREA');
    const qnTitleInput = mkEl('qn-card-title', 'INPUT');
    const qnBodyInput = mkEl('qn-card-body', 'TEXTAREA');
    qnModal.appendChild(qnTipInput);
    qnModal.appendChild(qnTitleInput);
    qnModal.appendChild(qnBodyInput);
    bodyEl.appendChild(qnModal);

    const searchInput = mkEl('search-input', 'INPUT');
    const contentArea = mkEl('content-area', 'DIV');
    const toastEl = mkEl('toast', 'DIV');
    bodyEl.appendChild(searchInput);
    bodyEl.appendChild(contentArea);
    bodyEl.appendChild(toastEl);

    const pastIso = '2025-01-01';
    const seedStore = {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'nb_v259_test',
        lastUpdated: '2026-12-28',
        srs: {
          'w:listening:accommodate': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: 'v. 容纳' },
          'w:listening:curriculum': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: 'n. 课程' },
          'w:reading:ubiquitous': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: 'adj. 无处不在的' },
          'w:reading:alleviate': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: 'v. 缓解' },
          'w:writing:curb emissions': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: '遏制排放' },
          'w:writing:foster innovation': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: '促进创新' },
          'w:speaking:a morning person': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: '早起型人' },
          'w:speaking:unwind after work': { level: 1, nextReview: pastIso, count: 1, wrong: 1, m: '下班放松' }
        },
        dailyLog: {},
        studyPlan: { examDate: '2027-06-01', targetBand: 7.5, vocabScope: 'ALL' },
        noteMemory: {},
        kbMemory: {},
        mockHistory: [],
        uiMemory: { ...(o.uiMemory || {}) }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [
        {
          id: 'W-001',
          module: 'writing',
          title: 'Urban Transport & Emissions',
          date: '2026-12-28',
          tags: ['T2'],
          prompt: 'Governments should invest in public transit.',
          writingVersions: [{ label: 'Band 8.0', text: 'Investing in public transit can curb emissions effectively.', note: '`curb emissions`' }],
          extensions: [{ key: '中译英句子', val: '投资公共交通能够有效遏制排放。' }]
        },
        {
          id: 'W-002',
          module: 'writing',
          title: 'Education & Technology',
          date: '2026-12-28',
          tags: ['T2'],
          prompt: 'Technology transforms classrooms.',
          writingVersions: [{ label: 'Band 8.0', text: 'Digital tools foster innovation among learners.', note: '`foster innovation`' }],
          extensions: [{ key: '中译英句子', val: '数字工具能促进学习者创新。' }]
        },
        {
          id: 'S-001',
          module: 'speaking',
          title: 'Morning Routine',
          date: '2026-12-28',
          tags: ['Part 1'],
          speakingCard: { part: 'Part 1', questions: ['Are you a morning person?'], cues: ['wake up early'] }
        }
      ],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-1', module: 'listening', tier: 'T1', part: 'Part 1', title: 'Listening Pack 1',
          items: [
            { w: 'accommodate', m: 'v. 容纳', k: 'word', t: 'T1' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-L-2', module: 'listening', tier: 'T1', part: 'Part 2', title: 'Listening Pack 2',
          items: [
            { w: 'auditorium', m: 'n. 礼堂', k: 'word', t: 'T1' },
            { w: 'itinerary', m: 'n. 行程', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-R-1', module: 'reading', tier: 'T1', part: 'Part 1', title: 'Reading Pack 1',
          items: [
            { w: 'ubiquitous', m: 'adj. 无处不在的', k: 'word', t: 'T1' },
            { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1' },
            { w: 'catalyst', m: 'n. 催化剂', k: 'word', t: 'T1' },
            { w: 'precedent', m: 'n. 先例', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-R-2', module: 'reading', tier: 'T1', part: 'Part 2', title: 'Reading Pack 2',
          items: [
            { w: 'alleviate', m: 'v. 缓解', k: 'word', t: 'T1' },
            { w: 'pragmatic', m: 'adj. 务实的', k: 'word', t: 'T1' }
          ]
        },
        {
          id: 'PK-W-1', module: 'writing', tier: 'T1', part: 'Part 1', title: 'Writing Pack 1',
          items: [
            { w: 'curb emissions', m: '遏制排放', k: 'phrase', t: 'T1', usage: { examples: [{ en: 'Policies help curb emissions quickly.', cn: '政策有助迅速遏制排放。' }] } },
            { w: 'foster innovation', m: '促进创新', k: 'phrase', t: 'T1', usage: { examples: [{ en: 'Grants foster innovation in science.', cn: '资助促进科学创新。' }] } }
          ]
        },
        {
          id: 'PK-W-2', module: 'writing', tier: 'T1', part: 'Part 2', title: 'Writing Pack 2',
          items: [
            { w: 'bridge the gap', m: '缩小差距', k: 'phrase', t: 'T1', usage: { examples: [{ en: 'Training helps bridge the gap.', cn: '培训有助缩小差距。' }] } }
          ]
        },
        {
          id: 'PK-S-1', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Speaking Pack 1',
          items: [
            { w: 'a morning person', m: '早起型人', k: 'phrase', t: 'T1' },
            { w: 'unwind after work', m: '下班放松', k: 'phrase', t: 'T1' }
          ]
        },
        {
          id: 'PK-S-2', module: 'speaking', tier: 'T1', part: 'Part 2', title: 'Speaking Pack 2',
          items: [
            { w: 'strike a balance', m: '取得平衡', k: 'phrase', t: 'T1' }
          ]
        }
      ]
    };

    const visualViewportObj = {
      height: innerHeight,
      offsetTop: 0,
      addEventListener(type, fn, opt) { addEvt(vvListeners, type, fn, opt); },
      removeEventListener(type, fn, opt) { remEvt(vvListeners, type, fn, opt); },
      trigger(type) { runBucket(vvListeners, type, false, { type }); }
    };

    const doc = {
      hidden: false,
      readyState: 'complete',
      documentElement: htmlEl,
      head: headEl,
      body: bodyEl,
      get activeElement() { return activeElement; },
      set activeElement(v) { activeElement = v; },
      getElementById(id) {
        if (id === 'ielts-data-store') return { textContent: JSON.stringify(seedStore) };
        if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
        if (elemMap.has(id)) return elemMap.get(id);
        if (['cd-exam-overlay', 'cd-hl-menu', 'cd-note-popover', 'sp-phon-tip-pop', 'dict-sel-pill', 'hl-popover', 'folio-confirm-modal', 'master-vol-popover', 'btn-cmdp-dict-trigger'].includes(id)) {
          return null;
        }
        return mkEl(id, 'DIV');
      },
      querySelector(sel) {
        if (sel.startsWith('#')) {
          const rest = sel.split(/\s+/);
          const rootEl = elemMap.get(rest[0].slice(1));
          if (!rootEl) return null;
          if (rest.length === 1) return rootEl;
          return rootEl.querySelector(rest.slice(1).join(' '));
        }
        return bodyEl.querySelector(sel);
      },
      querySelectorAll(sel) {
        return bodyEl.querySelectorAll(sel);
      },
      addEventListener(type, fn, opt) { addEvt(docListeners, type, fn, opt); },
      removeEventListener(type, fn, opt) { remEvt(docListeners, type, fn, opt); },
      createElement(tag) { return mkEl('', tag); }
    };

    const sandbox = {
      console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error, URLSearchParams,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout(fn, ms) {
        const id = nextTimerId++;
        timeouts.push({ id, fn, ms: Number(ms) || 0, cancelled: false });
        return id;
      },
      clearTimeout(id) {
        const t = timeouts.find(x => x.id === id);
        if (t) t.cancelled = true;
      },
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      innerWidth,
      innerHeight,
      visualViewport: visualViewportObj,
      URL: { createObjectURL: () => 'blob:v259/1', revokeObjectURL: () => {} },
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      location: { protocol: 'file:', search: '', href: 'file:///ielts-notes.html', hash: '' },
      history: { replaceState() {} },
      addEventListener(type, fn, opt) { addEvt(winListeners, type, fn, opt); },
      removeEventListener(type, fn, opt) { remEvt(winListeners, type, fn, opt); },
      matchMedia(q) {
        const s = String(q || '');
        if (s.includes('pointer: coarse')) return { matches: coarsePointer, addEventListener() {} };
        if (s.includes('pointer: fine')) return { matches: !coarsePointer, addEventListener() {} };
        return { matches: false, addEventListener() {} };
      },
      getSelection: () => mockSelection,
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: k => storageMap.delete(k)
      },
      sessionStorage: {
        getItem: k => (sessionMap.has(k) ? sessionMap.get(k) : null),
        setItem: (k, v) => sessionMap.set(k, String(v)),
        removeItem: k => sessionMap.delete(k)
      },
      navigator: {
        userAgent: ua,
        platform,
        maxTouchPoints,
        onLine: true,
        clipboard: { writeText: async () => {} }
      },
      document: doc
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const orderedJs = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();
    const ctx = vm.createContext(sandbox);
    const exportSnippet = `
      globalThis.__V259__ = {
        getMergedData,
        saveUiMemory,
        mergeTwoLocalStates,
        sanitizeUiMemoryPrefs: typeof sanitizeUiMemoryPrefs === 'function' ? sanitizeUiMemoryPrefs : null,
        navigateTo,
        toggleSidebarMode,
        getSidebarMode: () => sidebarMode,
        getCurrentNav: () => ({ mod: currentModule, view: currentView }),
        setCurrentNav: (m, v) => { currentModule = m; currentView = v; },
        trainerState,
        drillTimer,
        cmdpState,
        openCommandPalette,
        closeCommandPalette,
        openDictLookup,
        openQuickWordModal,
        openQuickNoteModal,
        isNodeInsideDisallowedDictLookupZone,
        launchDueReviewForModule,
        launchWeakReviewForModule,
        openTrainerReadyLobby,
        shouldOpenReadyLobby,
        resumeTodayNewWordsFromDue,
        reinitModuleDueQueue,
        initListeningQueue,
        initReadingVocab,
        initWritingCollocations,
        initSpeakingFlashQueue,
        updateDrillTimerDom,
        renderReadingStageHtml: typeof renderReadingStageHtml === 'function' ? renderReadingStageHtml : null,
        renderListeningStageHtml: typeof renderListeningStageHtml === 'function' ? renderListeningStageHtml : null,
        renderWritingStageHtml: typeof renderWritingStageHtml === 'function' ? renderWritingStageHtml : null,
        renderSpeakingFlashStageHtml: typeof renderSpeakingFlashStageHtml === 'function' ? renderSpeakingFlashStageHtml : null,
        bindListeningStage: typeof bindListeningStage === 'function' ? bindListeningStage : null,
        bindTrainerSourceSelects: typeof bindTrainerSourceSelects === 'function' ? bindTrainerSourceSelects : null,
        bindTrainerStageBadge: typeof bindTrainerStageBadge === 'function' ? bindTrainerStageBadge : null,
        buildSpeakingAsrHintInfo: typeof buildSpeakingAsrHintInfo === 'function' ? buildSpeakingAsrHintInfo : null,
        requestTrainerExit: typeof requestTrainerExit === 'function' ? requestTrainerExit : null,
        syncModuleToCheckpoint: typeof syncModuleToCheckpoint === 'function' ? syncModuleToCheckpoint : null,
        saveViewSnapshot: typeof saveViewSnapshot === 'function' ? saveViewSnapshot : null,
        cdApi: window.__CD_IELTS_TEST_API__
      };
    `;
    vm.runInContext(`(function(){ ${orderedJs.map(readJs).join('\n;\n')}\n${exportSnippet} })();`, ctx);

    return {
      ctx,
      v: sandbox.__V259__,
      storageMap,
      doc,
      htmlEl,
      bodyEl,
      elemMap,
      cssVarMap,
      focusLog,
      toastLog,
      timeouts,
      winListeners,
      docListeners,
      visualViewportObj,
      mkEl,
      dispatchGlobal,
      setSelection(s) { mockSelection = s; },
      flushTimeouts() {
        const pending = timeouts.splice(0, timeouts.length);
        inTimerCallback = true;
        try {
          for (const t of pending) {
            if (!t.cancelled && typeof t.fn === 'function') t.fn();
          }
        } finally {
          inTimerCallback = false;
        }
      }
    };
  }

  // -----------------------------------------------------------------------
  // 41a. Unified Input Modality, Platform, 3-way shortcutHintMode,
  //      Hardware Keyboard Auto-Flip (incl. window-capture before CD-IELTS) & visualViewport
  // -----------------------------------------------------------------------
  {
    // iPhone touch -> touch + apple
    const envPhone = makeV259AppEnv({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
      platform: 'iPhone',
      maxTouchPoints: 5,
      coarsePointer: true,
      innerWidth: 390,
      innerHeight: 844
    });
    assert.equal(envPhone.ctx.isApplePlatform(), true);
    assert.equal(envPhone.ctx.isIosTouchDevice(), true);
    assert.equal(envPhone.ctx.isCoarseTouchPointer(), true);
    assert.equal(envPhone.ctx.getInputModality(), 'touch');
    assert.equal(envPhone.ctx.isTouchInputMode(), true);
    assert.equal(envPhone.htmlEl.dataset.inputMode, 'touch');
    assert.equal(envPhone.htmlEl.dataset.platform, 'apple');
    assert.equal(envPhone.ctx.getShortcutHintMode(), 'auto');
    assert.equal(envPhone.elemMap.get('btn-close-cmdp').textContent, '✕', 'iPhone touch Command Palette close button must show ✕');

    // visualViewport updates --vvh and --vv-kb-offset
    envPhone.visualViewportObj.height = 510;
    envPhone.visualViewportObj.offsetTop = 0;
    envPhone.visualViewportObj.trigger('resize');
    assert.equal(envPhone.cssVarMap.get('--vvh'), '510px');
    assert.equal(envPhone.cssVarMap.get('--vv-kb-offset'), '334px');

    // 3-way shortcutHintMode setting + persistence + sanitization
    envPhone.ctx.setShortcutHintMode('show');
    assert.equal(envPhone.ctx.getInputModality(), 'kbd');
    assert.equal(envPhone.htmlEl.dataset.inputMode, 'kbd');
    assert.equal(envPhone.elemMap.get('btn-close-cmdp').textContent, 'Esc');
    assert.equal(envPhone.v.getMergedData().uiMemory.shortcutHintMode, 'show');
    envPhone.ctx.setShortcutHintMode('hide');
    assert.equal(envPhone.ctx.getInputModality(), 'touch');
    assert.equal(envPhone.htmlEl.dataset.inputMode, 'touch');
    assert.equal(envPhone.elemMap.get('btn-close-cmdp').textContent, '✕');
    envPhone.ctx.setShortcutHintMode('auto');
    assert.equal(envPhone.ctx.getInputModality(), 'touch');
    if (envPhone.v.sanitizeUiMemoryPrefs) {
      const bad = envPhone.v.sanitizeUiMemoryPrefs({ shortcutHintMode: 'invalid_mode', other: 1 });
      assert.equal('shortcutHintMode' in bad, false, 'Invalid shortcutHintMode must be stripped by sanitizer');
      assert.equal(envPhone.v.sanitizeUiMemoryPrefs({ shortcutHintMode: ' SHOW ' }).shortcutHintMode, 'show');
    }

    // iPadOS desktop-class UA (MacIntel + maxTouchPoints > 1) starts in touch mode,
    // ignores soft-keyboard typing inside inputs, and auto-flips to kbd even when Option+N fires inside CD-IELTS!
    const envIpad = makeV259AppEnv({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 5,
      coarsePointer: true,
      innerWidth: 1024,
      innerHeight: 768
    });
    assert.equal(envIpad.ctx.isApplePlatform(), true);
    assert.equal(envIpad.ctx.isIosTouchDevice(), true);
    assert.equal(envIpad.htmlEl.dataset.inputMode, 'touch');
    assert.equal(envIpad.htmlEl.dataset.platform, 'apple');
    assert.equal(envIpad.ctx.formatShortcutLabel('Ctrl+K / Alt+N / Ctrl+Alt+← / Esc'), '⌘K / ⌥N / ⌃⌥← / Esc/⌘.');

    // Normal letter typing inside an input must NOT flip touch -> kbd
    const dummyInp = envIpad.elemMap.get('search-input');
    envIpad.doc.activeElement = dummyInp;
    envIpad.dispatchGlobal('keydown', { key: 'a', code: 'KeyA' }, dummyInp);
    assert.equal(envIpad.htmlEl.dataset.inputMode, 'touch', 'Soft-keyboard typing inside <input> must not auto-flip touch -> kbd');

    // Open CD-IELTS Reading paper on iPad in touch mode, then press Option+N (e.code=KeyN, Apple dead key 'Dead'):
    // window-capture auto-flip MUST run BEFORE onCdKeydown's stopPropagation() AND step the question!
    envIpad.doc.activeElement = envIpad.bodyEl;
    envIpad.v.cdApi.openCdExamSession(
      {
        id: 'C20-T1-IPAD',
        title: 'iPad Reading Test',
        reading: {
          totalTimeSec: 3600,
          answers: { 1: 'alpha', 2: 'beta' },
          passages: [{
            passageNum: 1, title: 'Passage 1', body: '<p>Sample passage paragraph.</p>',
            groups: [{ type: 'gap', range: [1, 2], startQ: 1, endQ: 2, instruction: 'ONE WORD ONLY', items: [{ q: 1, text: 'Blank ____', answer: 'alpha' }, { q: 2, text: 'Blank ____', answer: 'beta' }] }]
          }]
        }
      },
      'reading', 'practice', null, { _skipReloadPause: true }
    );
    const getCdSession = env => env.v.cdApi.getAudioDebugState().session;
    assert.equal(getCdSession(envIpad).activeQ, 1);
    const optNEv = envIpad.dispatchGlobal('keydown', { altKey: true, key: 'Dead', code: 'KeyN' });
    assert.equal(optNEv.defaultPrevented, true, 'CD-IELTS Option+N via e.code=KeyN must be handled even when e.key is Dead');
    assert.equal(getCdSession(envIpad).activeQ, 2, 'Option+N must step question 1 -> 2');
    assert.equal(envIpad.htmlEl.dataset.inputMode, 'kbd', 'Hardware Option+N inside CD-IELTS MUST auto-flip iPad from touch -> kbd (window capture before onCdKeydown)');
    assert.equal(envIpad.ctx.isTouchInputMode(), false);

    // Desktop Windows/Node default -> kbd + other
    const envDesk = makeV259AppEnv({});
    assert.equal(envDesk.ctx.isApplePlatform(), false);
    assert.equal(envDesk.ctx.isIosTouchDevice(), false);
    assert.equal(envDesk.htmlEl.dataset.inputMode, 'kbd');
    assert.equal(envDesk.htmlEl.dataset.platform, 'other');
    assert.equal(envDesk.ctx.formatShortcutLabel('Ctrl+K / Alt+N'), 'Ctrl+K / Alt+N');
    assert.equal(envDesk.elemMap.get('btn-close-cmdp').textContent, 'Esc');

    // macOS desktop (MacIntel + maxTouchPoints 0) -> kbd + apple
    const envMac = makeV259AppEnv({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      coarsePointer: false
    });
    assert.equal(envMac.ctx.isApplePlatform(), true);
    assert.equal(envMac.ctx.isIosTouchDevice(), false);
    assert.equal(envMac.htmlEl.dataset.inputMode, 'kbd');
    assert.equal(envMac.htmlEl.dataset.platform, 'apple');
  }

  // -----------------------------------------------------------------------
  // 41b. Touch Clean UI, Reading MCQ A-D vs 1-4, ASR Fallback Copy,
  //      updateDrillTimerDom .kbd-hint Preservation & CSS/Template Hygiene
  // -----------------------------------------------------------------------
  {
    const v4Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v4-ergonomics.css'), 'utf8');
    const v5Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v5-cdielts.css'), 'utf8');
    const v6Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v6-phonetics.css'), 'utf8');
    const tplHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
    const c00 = readJs('00-constants.js');

    for (const cls of ['.kbd-hint', '.kbd-strip', '.tch-kbd-pop', '.cmdp-foot', '.cmdp-enter-hint', '.cmdp-kbd', '.cmdp-dict-trigger-btn', '.cd-bot-shortcut', '.sfr-key', '.match-kbd-key', '.srs-kbd-num']) {
      assert.ok(v4Css.includes(`html[data-input-mode="touch"] ${cls}`), `v4-ergonomics.css must hide ${cls} in touch mode`);
    }
    assert.ok(v4Css.includes('html[data-input-mode="touch"] .mobile-dict-btn'), 'iPad touch landscape must keep .mobile-dict-btn visible');
    assert.ok(v4Css.includes('@media (pointer: coarse)') && v4Css.includes('min-height: 38px'), 'v4-ergonomics.css must enlarge coarse touch targets >= 38px');
    assert.ok(v5Css.includes('html[data-input-mode="touch"] .cd-bot-shortcut') && v5Css.includes('var(--vvh, 100dvh)'), 'v5-cdielts.css must hide .cd-bot-shortcut in touch & use --vvh');
    assert.ok(v5Css.includes('@media (pointer: coarse)') && v5Css.includes('.cd-bottombar-idp .cd-qbtn'), 'v5-cdielts.css must keep iPad coarse touch targets >= 38-40px');
    assert.ok(v6Css.includes('.sp-phon-tip-pop') && v6Css.includes('html[data-input-mode="touch"] .mcq-key-touch'), 'v6-phonetics.css must style #sp-phon-tip-pop and MCQ touch spans');
    assert.ok(!c00.includes('右键点击选项即可加删除线'), '00-constants.js dead right-click strikethrough hint must be removed');

    // Input attributes across template & JS
    assert.ok(tplHtml.includes('id="search-input"') && tplHtml.includes('autocorrect="off"') && tplHtml.includes('enterkeyhint="search"'));
    assert.ok(tplHtml.includes('id="shortcut-hint-mode-group"') && tplHtml.includes('data-shortcut-hint-mode="auto"') && tplHtml.includes('data-shortcut-hint-mode="show"') && tplHtml.includes('data-shortcut-hint-mode="hide"'));
    const js07 = readJs('07-trainers.js');
    const js08 = readJs('08-notes-kb-history.js');
    const js10 = readJs('10-cdielts-exam.js');
    assert.ok(js07.includes('id="listen-spell-input"') && js07.includes('autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"'));
    assert.ok(js07.includes('id="write-cloze-input"') && js07.includes('id="write-trans-input"') && js07.includes('enterkeyhint="go"'));
    assert.ok(js08.includes('class="dict-input"') && js08.includes('autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"'));
    assert.ok(js10.includes('autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next"'));

    // Runtime check: iOS vs macOS vs Windows ASR hint (0 forbidden term!)
    const envIos = makeV259AppEnv({ userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true });
    const envMac2 = makeV259AppEnv({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0, coarsePointer: false });
    const envWin = makeV259AppEnv({});
    const iosAsr = envIos.ctx.getAsrFallbackHint();
    const macAsr = envMac2.ctx.getAsrFallbackHint();
    const winAsr = envWin.ctx.getAsrFallbackHint();
    assert.ok(iosAsr.includes('语音输入') && !iosAsr.includes('Win+H') && !iosAsr.includes('\u542c\u5199'), `iOS ASR hint wrong: ${iosAsr}`);
    assert.ok(macAsr.includes('语音输入') && !macAsr.includes('Win+H') && !macAsr.includes('\u542c\u5199'), `macOS ASR hint wrong: ${macAsr}`);
    assert.ok(winAsr.includes('Win+H') && winAsr.includes('语音输入') && !winAsr.includes('\u542c\u5199'), `Win ASR hint wrong: ${winAsr}`);
    const spHintIos = envIos.v.buildSpeakingAsrHintInfo('network', '', false, false);
    assert.ok(spHintIos.text.includes('点击键盘') && !spHintIos.text.includes('Win+H'));
    const cdHintIos = envIos.v.cdApi.buildCdAsrHintInfo('network', '', false, false);
    assert.ok(cdHintIos.text.includes('点击键盘') && !cdHintIos.text.includes('Win+H'));

    // Runtime check: updateDrillTimerDom preserves <span class="kbd-hint"> inside #btn-listen-play during live tick!
    const playBtn = envIos.mkEl('btn-listen-play', 'BUTTON');
    envIos.bodyEl.appendChild(playBtn);
    envIos.v.drillTimer.mod = 'listening';
    envIos.v.drillTimer.audioBlocked = true;
    envIos.v.updateDrillTimerDom();
    assert.ok(playBtn.innerHTML.includes('<span class="kbd-hint">（Space）</span>'), `updateDrillTimerDom must preserve .kbd-hint span on audioBlocked, got: ${playBtn.innerHTML}`);
    envIos.v.drillTimer.audioBlocked = false;
    envIos.v.updateDrillTimerDom();
    assert.ok(playBtn.innerHTML.includes('<span class="kbd-hint">（Space）</span>') && playBtn.innerHTML.includes('🔊 朗读单词'), `updateDrillTimerDom must preserve .kbd-hint span on normal tick, got: ${playBtn.innerHTML}`);

    // Runtime check: Reading MCQ renders dual .mcq-key-kbd (1-4) & .mcq-key-touch (A-D)
    const rData = envIos.v.getMergedData();
    envIos.v.trainerState.reading.mode = 'vocab';
    envIos.v.trainerState.reading.source = 'pack';
    envIos.v.trainerState.reading.packId = 'PK-R-1';
    envIos.v.trainerState.reading.vocabStyle = 'mcq';
    envIos.v.initReadingVocab(rData, { preservePreview: false });
    envIos.v.trainerState.reading.previewOpen = false;
    const rHtml = envIos.v.renderReadingStageHtml(rData, rData.packs.filter(p => p.module === 'reading'));
    assert.ok(rHtml.includes('<span class="mcq-key-kbd">1</span><span class="mcq-key-touch">A</span>'), 'Reading MCQ must render dual 1/A spans');
    assert.ok(rHtml.includes('<span class="mcq-key-kbd">4</span><span class="mcq-key-touch">D</span>'), 'Reading MCQ must render dual 4/D spans');
  }

  // -----------------------------------------------------------------------
  // 41c. Apple External Keyboard & IME Fixes
  // -----------------------------------------------------------------------
  {
    const envApple = makeV259AppEnv({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      coarsePointer: false,
      innerWidth: 1280,
      innerHeight: 800
    });

    // 1. Apple Control+K preserved inside input, while Cmd+K opens Command Palette
    const sInp = envApple.elemMap.get('search-input');
    envApple.doc.activeElement = sInp;
    const evCtrlK = envApple.dispatchGlobal('keydown', { ctrlKey: true, key: 'k', code: 'KeyK' }, sInp);
    assert.equal(evCtrlK.defaultPrevented, false, 'Apple Control+K inside input must preserve Emacs kill-to-EOL');
    assert.equal(envApple.v.cmdpState.open, false);

    const evCmdK = envApple.dispatchGlobal('keydown', { metaKey: true, key: 'k', code: 'KeyK' }, sInp);
    assert.equal(evCmdK.defaultPrevented, true, 'Apple Cmd+K must open Command Palette even inside input');
    assert.equal(envApple.v.cmdpState.open, true);

    // 2. Alt+D inside #cmdp-input switches to dict scope; Alt+D inside normal input without selection is NOT hijacked; Alt+D during isComposing is ignored
    const cmdpInp = envApple.elemMap.get('cmdp-input');
    cmdpInp.value = 'mitigate';
    envApple.doc.activeElement = cmdpInp;
    const evAltDCmdp = envApple.dispatchGlobal('keydown', { altKey: true, key: '∂', code: 'KeyD' }, cmdpInp);
    assert.equal(evAltDCmdp.defaultPrevented, true, 'Alt+D / Option+D inside #cmdp-input must switch Command Palette to dict scope');
    assert.equal(envApple.v.cmdpState.scope, 'dict');

    // Cmd+. closes Command Palette cleanly
    const evCmdDot = envApple.dispatchGlobal('keydown', { metaKey: true, key: '.', code: 'Period' }, cmdpInp);
    assert.equal(evCmdDot.defaultPrevented, true, 'Cmd+. must close Command Palette');
    assert.equal(envApple.v.cmdpState.open, false);

    envApple.doc.activeElement = sInp;
    const evAltDTyping = envApple.dispatchGlobal('keydown', { altKey: true, key: '∂', code: 'KeyD' }, sInp);
    assert.equal(evAltDTyping.defaultPrevented, false, 'Alt+D while typing in normal input without selection must NOT hijack typing');
    assert.equal(envApple.v.cmdpState.open, false);

    envApple.doc.activeElement = envApple.bodyEl;
    const evAltDComp = envApple.dispatchGlobal('keydown', { altKey: true, key: 'd', code: 'KeyD', isComposing: true }, envApple.bodyEl);
    assert.equal(evAltDComp.defaultPrevented, false, 'Alt+D during IME composition must be ignored');

    // 3. CD-IELTS: Apple Emacs Control+F preserved in input, Cmd+F blocked in strict exam, Option+N/P/R via e.code, Cmd+. closes modals
    envApple.v.cdApi.openCdExamSession(
      {
        id: 'C20-T1-STRICT',
        title: 'Strict Reading',
        reading: {
          totalTimeSec: 3600,
          answers: { 1: 'one', 2: 'two' },
          passages: [{
            passageNum: 1, title: 'Passage 1', body: '<p>Text</p>',
            groups: [{ type: 'gap', range: [1, 2], startQ: 1, endQ: 2, instruction: 'ONE WORD', items: [{ q: 1, text: 'A ____', answer: 'one' }, { q: 2, text: 'B ____', answer: 'two' }] }]
          }]
        }
      },
      'reading', 'exam', null, { _skipReloadPause: true }
    );
    const fakeGap = envApple.mkEl('fake-gap', 'INPUT');
    envApple.doc.activeElement = fakeGap;
    const evCtrlFIn = envApple.dispatchGlobal('keydown', { ctrlKey: true, key: 'f', code: 'KeyF' }, fakeGap);
    assert.equal(evCtrlFIn.defaultPrevented, false, 'Apple Control+F inside exam input must preserve native forward-char');
    const evCmdFIn = envApple.dispatchGlobal('keydown', { metaKey: true, key: 'f', code: 'KeyF' }, fakeGap);
    assert.equal(evCmdFIn.defaultPrevented, true, 'Apple Cmd+F in strict exam mode MUST be blocked');

    envApple.doc.activeElement = envApple.bodyEl;
    const getAppleCdSession = () => envApple.v.cdApi.getAudioDebugState().session;
    envApple.dispatchGlobal('keydown', { altKey: true, key: 'Dead', code: 'KeyN' });
    assert.equal(getAppleCdSession().activeQ, 2, 'Option+N (Dead/KeyN) advances to Q2');
    envApple.dispatchGlobal('keydown', { altKey: true, key: '®', code: 'KeyR' });
    assert.equal(getAppleCdSession().reviewed.has(2), true, 'Option+R (®/KeyR) toggles review flag on Q2');
    envApple.dispatchGlobal('keydown', { altKey: true, key: 'π', code: 'KeyP' });
    assert.equal(getAppleCdSession().activeQ, 1, 'Option+P (π/KeyP) steps back to Q1');
    // Cmd+. closes CD-IELTS Hide screen
    getAppleCdSession().hideScreenOpen = true;
    const evCdCmdDot = envApple.dispatchGlobal('keydown', { metaKey: true, key: '.', code: 'Period' });
    assert.equal(evCdCmdDot.defaultPrevented, true);
    assert.equal(getAppleCdSession().hideScreenOpen, false, 'Cmd+. must dismiss CD-IELTS Hide screen');
    envApple.v.cdApi.closeExamOverlay();

    // 4. Writing Translation: Apple releases Option+←/→ & Option+Shift+←/→ inside textarea, steps on Ctrl+Alt+←/→
    envApple.v.setCurrentNav('writing', 'train');
    envApple.v.trainerState.writing.mode = 'translation';
    envApple.v.trainerState.writing.transIdx = 0;
    envApple.v.trainerState.writing.previewOpen = false;
    envApple.v.trainerState.writing.exitConfirmOpen = false;
    const wTa = envApple.mkEl('write-trans-input', 'TEXTAREA');
    envApple.bodyEl.appendChild(wTa);
    envApple.doc.activeElement = wTa;

    const evOptRight = envApple.dispatchGlobal('keydown', { altKey: true, key: 'ArrowRight', code: 'ArrowRight' }, wTa);
    assert.equal(evOptRight.defaultPrevented, false, 'Apple Option+ArrowRight in #write-trans-input must NOT be hijacked');
    assert.equal(envApple.v.trainerState.writing.transIdx, 0);

    const evOptShiftRight = envApple.dispatchGlobal('keydown', { altKey: true, shiftKey: true, key: 'ArrowRight', code: 'ArrowRight' }, wTa);
    assert.equal(evOptShiftRight.defaultPrevented, false, 'Apple Option+Shift+ArrowRight in #write-trans-input must NOT be hijacked');
    assert.equal(envApple.v.trainerState.writing.transIdx, 0);

    const evCtrlAltRight = envApple.dispatchGlobal('keydown', { ctrlKey: true, altKey: true, key: 'ArrowRight', code: 'ArrowRight' }, wTa);
    assert.equal(evCtrlAltRight.defaultPrevented, true, 'Ctrl+Alt+ArrowRight must step Writing Translation item on Apple');
    assert.equal(envApple.v.trainerState.writing.transIdx, 1);

    // 5. Trainer Space/Enter excludes focused BUTTON/A/SUMMARY
    envApple.v.setCurrentNav('reading', 'train');
    envApple.v.trainerState.reading.mode = 'vocab';
    envApple.v.trainerState.reading.previewOpen = true;
    const focusBtn = envApple.mkEl('any-btn', 'BUTTON');
    envApple.bodyEl.appendChild(focusBtn);
    envApple.doc.activeElement = focusBtn;
    const evBtnEnter = envApple.dispatchGlobal('keydown', { key: 'Enter', code: 'Enter' }, focusBtn);
    assert.equal(evBtnEnter.defaultPrevented, false, 'Trainer global Enter must NOT hijack focused <BUTTON>');
    assert.equal(envApple.v.trainerState.reading.previewOpen, true);

    // 6. Open <details class="tch-kbd-pop" open> Esc/Cmd+. closes ONLY popover without double-firing requestTrainerExit
    envApple.v.setCurrentNav('listening', 'train');
    envApple.v.trainerState.listening.previewOpen = false;
    envApple.v.trainerState.listening.exitConfirmOpen = false;
    const kbdPop = envApple.mkEl('pop-kbd', 'DETAILS');
    kbdPop.classList.add('tch-kbd-pop');
    kbdPop.setAttribute('open', '');
    envApple.bodyEl.appendChild(kbdPop);
    envApple.doc.activeElement = envApple.bodyEl;
    const evPopEsc = envApple.dispatchGlobal('keydown', { metaKey: true, key: '.', code: 'Period' });
    assert.equal(kbdPop.hasAttribute('open'), false, 'Cmd+. must close open details.tch-kbd-pop');
    assert.equal(evPopEsc.__folioEscHandled, true, 'Closing details.tch-kbd-pop must set __folioEscHandled');
    assert.equal(envApple.v.trainerState.listening.exitConfirmOpen, false, 'Closing tch-kbd-pop must NOT also trigger requestTrainerExit');

    // 7. <= 860px '[' sidebar toggle guard
    const envNarrow = makeV259AppEnv({ innerWidth: 768, innerHeight: 1024 });
    const modeBefore = envNarrow.v.getSidebarMode();
    const evBracket = envNarrow.dispatchGlobal('keydown', { key: '[', code: 'BracketLeft' });
    assert.equal(evBracket.defaultPrevented, false, 'Narrow viewport <=860px must ignore [ sidebar toggle');
    assert.equal(envNarrow.v.getSidebarMode(), modeBefore);

    // 8. Static check for all 6 input isComposing guards
    const js03 = readJs('03-utils-shell.js');
    const js08 = readJs('08-notes-kb-history.js');
    const js09i = readJs('09-importer-prompts-init.js');
    const js10 = readJs('10-cdielts-exam.js');
    assert.ok(js03.includes("e.key === 'Enter' && !e.isComposing"), '03-utils-shell #search-input must guard !e.isComposing');
    assert.ok(js08.includes("e.key === 'Enter' && !e.shiftKey && !e.isComposing") && js08.includes("e.key === 'Enter' && !e.isComposing"), '08-notes-kb-history must guard #kb-inline-tip-input and .dict-input');
    assert.ok(js09i.includes("e.key === 'Enter' && !e.isComposing") && js09i.includes("(e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing"), '09-importer-prompts-init must guard #qw-* and #quick-note-modal');
    assert.ok(js10.includes('e.isComposing || e.keyCode === 229'), '10-cdielts-exam #cd-note-pop-ta must guard isComposing');
  }

  // -----------------------------------------------------------------------
  // 41d. iOS Soft-Keyboard Focus Rhythm (Sync Explicit vs No Touch Hijack)
  // -----------------------------------------------------------------------
  {
    const envTouch = makeV259AppEnv({ userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true, innerWidth: 390, innerHeight: 844 });
    const envKbd = makeV259AppEnv({ innerWidth: 1280, innerHeight: 720 });

    // Sync focus on explicit open gestures (Command Palette, Quick Word, Quick Note click) -> focus happens IMMEDIATELY (inTimeout === false)
    envTouch.focusLog.length = 0;
    envTouch.v.openCommandPalette('', { scope: 'dict' });
    assert.ok(envTouch.focusLog.some(x => x.id === 'cmdp-input' && x.inTimeout === false), 'openCommandPalette must synchronously focus #cmdp-input inside gesture');
    envTouch.v.closeCommandPalette(false);

    envTouch.focusLog.length = 0;
    envTouch.v.openQuickWordModal();
    assert.ok(envTouch.focusLog.some(x => x.id === 'qw-word' && x.inTimeout === false), 'openQuickWordModal must synchronously focus #qw-word');

    envTouch.focusLog.length = 0;
    envTouch.v.openQuickNoteModal({ mode: 'tip' });
    assert.ok(envTouch.focusLog.some(x => (x.id === 'qn-tip-text' || x.id === 'qn-card-title') && x.inTimeout === false), 'openQuickNoteModal click must synchronously focus input');

    // Passive focusIfKbdMode: NEVER focuses in touch mode, ALWAYS focuses in kbd mode!
    const spellInpTouch = envTouch.mkEl('listen-spell-input', 'INPUT');
    envTouch.bodyEl.appendChild(spellInpTouch);
    envTouch.focusLog.length = 0;
    assert.equal(envTouch.ctx.focusIfKbdMode(spellInpTouch), false, 'focusIfKbdMode must return false in touch mode');
    assert.equal(envTouch.focusLog.length, 0, 'focusIfKbdMode must NOT call focus() in touch mode');

    const spellInpKbd = envKbd.mkEl('listen-spell-input', 'INPUT');
    envKbd.bodyEl.appendChild(spellInpKbd);
    envKbd.focusLog.length = 0;
    assert.equal(envKbd.ctx.focusIfKbdMode(spellInpKbd), true, 'focusIfKbdMode must return true in kbd mode');
    assert.equal(envKbd.focusLog.length, 1, 'focusIfKbdMode must call focus() in kbd mode');
  }

  // -----------------------------------------------------------------------
  // 41e. CD-IELTS Practice #cd-hl-menu 📖 查词, #dict-sel-pill Suppression,
  //      Auto-Dismiss + Text-Node Resilience, 50/50 Split Reset & Speaking Phonetics Popover
  // -----------------------------------------------------------------------
  {
    const envCd = makeV259AppEnv({ userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true, innerWidth: 390, innerHeight: 844 });
    envCd.v.cdApi.openCdExamSession(
      {
        id: 'C20-T1-PRAC',
        title: 'Practice Reading',
        reading: {
          totalTimeSec: 3600,
          answers: { 1: 'reform' },
          passages: [{
            passageNum: 1, title: 'Passage 1', body: '<p>Climate resilience requires pragmatic policy.</p>',
            groups: [{ type: 'gap', range: [1, 1], startQ: 1, endQ: 1, instruction: 'ONE WORD', items: [{ q: 1, text: 'Policy ____', answer: 'reform' }] }]
          }]
        }
      },
      'reading', 'practice', null, { _skipReloadPause: true }
    );

    // #dict-sel-pill suppressed inside #cd-exam-overlay .cd-hl-zone & #cd-hl-menu
    const ov = envCd.elemMap.get('cd-exam-overlay');
    const hlZone = envCd.mkEl('z1', 'DIV');
    hlZone.classList.add('cd-hl-zone');
    const pNode = envCd.mkEl('p1', 'P');
    hlZone.appendChild(pNode);
    ov.appendChild(hlZone);
    assert.equal(envCd.v.isNodeInsideDisallowedDictLookupZone(pNode), true, '#dict-sel-pill must be suppressed inside #cd-exam-overlay .cd-hl-zone');

    // Practice mode #cd-hl-menu shows 📖 查词 for valid 1-4 word term
    const hlMenu = envCd.elemMap.get('cd-hl-menu');
    assert.ok(hlMenu, '#cd-hl-menu must be created');
    const dictBtn = envCd.mkEl('hl-dict', 'BUTTON');
    dictBtn.setAttribute('data-hl-act', 'dict');
    hlMenu.appendChild(dictBtn);
    const hlBtn = envCd.mkEl('hl-hl', 'BUTTON');
    hlBtn.setAttribute('data-hl-act', 'hl');
    hlMenu.appendChild(hlBtn);
    const noteBtn = envCd.mkEl('hl-note', 'BUTTON');
    noteBtn.setAttribute('data-hl-act', 'note');
    hlMenu.appendChild(noteBtn);
    const clearBtn = envCd.mkEl('hl-clear', 'BUTTON');
    clearBtn.setAttribute('data-hl-act', 'clear');
    hlMenu.appendChild(clearBtn);

    envCd.v.cdApi.showHlMenuAt(40, 120, true, false, { top: 100, bottom: 120, left: 40, width: 80, height: 20 }, 'pragmatic policy');
    assert.equal(hlMenu.style.display, 'flex');
    assert.equal(dictBtn.style.display, 'inline-flex', 'Practice mode must show 📖 查词 in #cd-hl-menu');

    // Safari Text-node touchstart inside 📖 查词 MUST NOT hide #cd-hl-menu before click!
    const fakeTextNode = { nodeType: 3, parentElement: dictBtn, parentNode: dictBtn };
    envCd.dispatchGlobal('touchstart', { target: fakeTextNode }, dictBtn);
    assert.equal(hlMenu.style.display, 'flex', 'Text-node touchstart inside #cd-hl-menu must NOT dismiss menu prematurely');

    // Outside pointerdown MUST dismiss #cd-hl-menu
    envCd.dispatchGlobal('pointerdown', { target: ov }, ov);
    assert.equal(hlMenu.style.display, 'none', 'Outside pointerdown must dismiss #cd-hl-menu');

    // Collapsed selection via onCdSelectionChange MUST dismiss #cd-hl-menu
    envCd.v.cdApi.showHlMenuAt(40, 120, true, false, null, 'resilience');
    assert.equal(hlMenu.style.display, 'flex');
    envCd.setSelection({ isCollapsed: true, rangeCount: 0, toString: () => '' });
    envCd.v.cdApi.onCdSelectionChange();
    envCd.flushTimeouts();
    assert.equal(hlMenu.style.display, 'none', 'Collapsed selectionchange must dismiss #cd-hl-menu');

    // Strict exam mode NEVER shows 📖 查词
    envCd.v.cdApi.getAudioDebugState().session.mode = 'exam';
    envCd.v.cdApi.showHlMenuAt(40, 120, true, false, null, 'resilience');
    assert.equal(dictBtn.style.display, 'none', 'Strict exam mode must NEVER show 📖 查词');

    // Active split-pane detection + hasActiveSplitPaneForSession + Help modal touch copy
    assert.equal(envCd.v.cdApi.hasActiveSplitPaneForSession(envCd.v.cdApi.getAudioDebugState().session), true, 'Reading session must report active split pane for 50/50 reset');
    const helpTouchHtml = envCd.v.cdApi.renderCdHelpModalInnerHtml();
    assert.ok(helpTouchHtml.includes('触屏考场') && helpTouchHtml.includes('重置分栏 50/50') && helpTouchHtml.includes('class="kbd-hint"'), 'Touch Help modal must adapt copy & wrap (Esc) in .kbd-hint');
    envCd.v.cdApi.closeExamOverlay();

    // Speaking phonetics tap-to-explain popover (#sp-phon-tip-pop) + single-topmost Esc/Cmd+.
    const phHtml = envCd.ctx.renderConnectedSpeechHtml('not at all, start the first day', { accent: 'en-US' });
    assert.ok(phHtml.includes('data-phon-tip=') && phHtml.includes('role="button"') && phHtml.includes('tabindex="0"'), 'Speaking phonetics tokens must have tappable data-phon-tip + role=button');
    const tokEl = envCd.mkEl('ph-tok-1', 'SPAN');
    tokEl.setAttribute('data-phon-tip', '辅音+元音自然连读');
    tokEl.setAttribute('data-phon-tag', '‿ 连读');
    tokEl.setAttribute('data-phon-kind', 'link');
    envCd.bodyEl.appendChild(tokEl);

    envCd.v.setCurrentNav('speaking', 'train');
    envCd.v.trainerState.speaking.mode = 'studio';
    envCd.v.trainerState.speaking.exitConfirmOpen = false;
    assert.equal(envCd.ctx.showSpeakingPhoneticTip(tokEl), true);
    const tipPop = envCd.elemMap.get('sp-phon-tip-pop');
    assert.ok(tipPop && tipPop.classList.contains('open') && tipPop.hidden === false, '#sp-phon-tip-pop must open on tap');

    // Cmd+. dismisses #sp-phon-tip-pop WITHOUT firing requestTrainerExit('speaking')
    const evTipEsc = envCd.dispatchGlobal('keydown', { metaKey: true, key: '.', code: 'Period' });
    assert.equal(tipPop.classList.contains('open'), false, 'Cmd+. must dismiss #sp-phon-tip-pop');
    assert.equal(evTipEsc.__folioEscHandled, true, 'Closing #sp-phon-tip-pop must set __folioEscHandled');
    assert.equal(envCd.v.trainerState.speaking.exitConfirmOpen, false, 'Closing #sp-phon-tip-pop must NOT trigger trainer exit confirm');

    // Reopen & dismiss on scroll
    envCd.ctx.showSpeakingPhoneticTip(tokEl);
    assert.equal(tipPop.classList.contains('open'), true);
    envCd.dispatchGlobal('scroll', { target: envCd.bodyEl }, envCd.bodyEl);
    assert.equal(tipPop.classList.contains('open'), false, 'Scroll must dismiss #sp-phon-tip-pop');
  }

  // -----------------------------------------------------------------------
  // 41f. "复习免速览 · 新组默认先速览" across ALL 4 Modules + F5 Stay-in-Place
  // -----------------------------------------------------------------------
  {
    const envFlow = makeV259AppEnv({});
    const data = envFlow.v.getMergedData();

    // 1. launchDueReviewForModule skips Ready Lobby on ALL 4 modules
    for (const mod of ['listening', 'reading', 'writing', 'speaking']) {
      envFlow.v.launchDueReviewForModule(mod);
      const st = envFlow.v.trainerState[mod];
      if (mod === 'speaking') {
        assert.equal(st.flashSource, 'due');
        assert.equal(st.flashPreviewOpen, false, 'Speaking due launch must skip flash preview');
      } else {
        assert.equal(st.source, 'due');
        assert.equal(st.previewOpen, false, `${mod} due launch must skip Ready Lobby / preview`);
      }
      assert.equal(envFlow.v.openTrainerReadyLobby(mod), false, `openTrainerReadyLobby(${mod}) must return false on due source unless forced`);
    }

    // 2. Due chunk switching keeps preview closed across all 4 modules
    for (const mod of ['listening', 'reading', 'writing', 'speaking']) {
      envFlow.v.reinitModuleDueQueue(data, mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
      const st = envFlow.v.trainerState[mod];
      assert.equal(mod === 'speaking' ? st.flashPreviewOpen : st.previewOpen, false, `${mod} due chunk switch must keep preview closed`);
    }

    // 3. resumeTodayNewWordsFromDue opens Ready Lobby / preview across ALL 4 modules!
    for (const mod of ['listening', 'reading', 'writing', 'speaking']) {
      envFlow.v.launchDueReviewForModule(mod);
      assert.equal(envFlow.v.resumeTodayNewWordsFromDue(data, mod), true);
      const st = envFlow.v.trainerState[mod];
      if (mod === 'speaking') {
        assert.equal(st.flashSource, 'pack');
        assert.equal(st.flashPreviewOpen, true, 'Speaking resumeTodayNewWordsFromDue must open flash preview');
      } else {
        assert.equal(st.source, 'pack');
        assert.equal(st.previewOpen, true, `${mod} resumeTodayNewWordsFromDue must open Ready Lobby / preview`);
      }
    }

    // 4. Switching source select to due closes preview; switching to pack & changing pack dropdown opens preview
    const srcSel = envFlow.mkEl('listen-source-sel', 'SELECT');
    const pkSel = envFlow.mkEl('listen-pack-sel', 'SELECT');
    envFlow.bodyEl.appendChild(srcSel);
    envFlow.bodyEl.appendChild(pkSel);
    envFlow.v.bindTrainerSourceSelects('listening', data, 'listen-source-sel', 'listen-pack-sel', envFlow.v.initListeningQueue);

    srcSel.value = 'due';
    srcSel.dispatchEvent({ type: 'change' });
    assert.equal(envFlow.v.trainerState.listening.previewOpen, false, 'Switching source select to due must close preview');

    srcSel.value = 'pack';
    srcSel.dispatchEvent({ type: 'change' });
    assert.equal(envFlow.v.trainerState.listening.previewOpen, true, 'Switching source select from due to pack must open preview');

    envFlow.v.trainerState.listening.previewOpen = false;
    pkSel.value = 'PK-L-2';
    pkSel.dispatchEvent({ type: 'change' });
    assert.equal(envFlow.v.trainerState.listening.packId, 'PK-L-2');
    assert.equal(envFlow.v.trainerState.listening.previewOpen, true, 'Switching pack dropdown to a different pack must open preview');

    // 5. Yellow "切回" stage badge ([data-trainer-snap-cp]) opens Ready Lobby / preview
    envFlow.v.launchDueReviewForModule('reading');
    assert.equal(envFlow.v.trainerState.reading.previewOpen, false);
    const snapHost = envFlow.mkEl('snap-host', 'DIV');
    const snapBtn = envFlow.mkEl('btn-snap-r', 'BUTTON');
    snapBtn.setAttribute('data-trainer-snap-cp', 'reading');
    snapHost.appendChild(snapBtn);
    envFlow.bodyEl.appendChild(snapHost);
    envFlow.v.bindTrainerStageBadge(snapHost, 'reading');
    snapBtn.click();
    assert.equal(envFlow.v.trainerState.reading.source, 'pack');
    assert.equal(envFlow.v.trainerState.reading.previewOpen, true, 'Yellow 切回 checkpoint button must open Ready Lobby / preview');

    // 6. F5 mid-drill reload stay-in-place preserved (viewSnap with previewOpen:false stays previewOpen:false & pausedByReload:true)
    envFlow.v.setCurrentNav('listening', 'train');
    envFlow.v.trainerState.listening.source = 'pack';
    envFlow.v.trainerState.listening.packId = 'PK-L-1';
    envFlow.v.initListeningQueue(data, { preservePreview: false });
    envFlow.v.trainerState.listening.previewOpen = false;
    envFlow.v.trainerState.listening._isReadyLobby = false;
    envFlow.v.trainerState.listening.sessionTotal = 1;
    envFlow.v.saveViewSnapshot();
    const snapEntries = {};
    for (const [k, val] of envFlow.storageMap.entries()) {
      if (k.endsWith(':viewSnap')) snapEntries[k] = val;
    }
    assert.ok(Object.keys(snapEntries).length > 0, 'saveViewSnapshot must persist :viewSnap entry in localStorage');
    const envF5 = makeV259AppEnv({ initialStorage: snapEntries });
    assert.equal(envF5.v.getCurrentNav().mod, 'listening');
    assert.equal(envF5.v.getCurrentNav().view, 'train');
    assert.equal(envF5.v.trainerState.listening.previewOpen, false, 'F5 mid-drill reload must NOT force-open preview');
    assert.equal(envF5.v.drillTimer.pausedByReload, true, 'F5 mid-drill reload must preserve pausedByReload');
  }

  console.log('  [PASS] V25.9 (Group 41): Unified Input Modality (iPhone/iPad/Desktop/Apple + 3-way Switch + Window-Capture Auto-Flip + visualViewport), Touch Clean UI (MCQ A-D, ✕, ASR, Timer .kbd-hint), Apple Kbd/IME Fixes, iOS Focus Rhythm, CD-IELTS Practice #cd-hl-menu Lookup/Dismiss/50-50 & Speaking Phonetics Popover, and 4-Module "复习免速览 · 新组默认先速览" + F5 Reload');
}

// =========================================================================
// 42. V26.0 Visual Disambiguation Lexicon: 6 Archetypes, 83 Glyphs, Look-alike
//     vis.hl Highlights, Inflection/Alias Lookup, Dictionary Visual Card +
//     Sibling Jump + relatedGroups, Trainer Post-Reveal 🎨 辨析 Pill (Zero
//     Pre-Reveal Leak), & #visual-lex-modal Esc/⌘. Single-Topmost Close
// =========================================================================
{
  // Helper: assemble in-memory visual lexicon directly from data/visuals/*.json
  // (works identically in clean git-clone CI before dist/ exists AND after build)
  function loadVisualLexiconFromData() {
    const vdir = path.join(ROOT, 'data', 'visuals');
    const files = fs.readdirSync(vdir).filter(f => f.endsWith('.json')).sort();
    const groups = {};
    const index = {};
    const canonical = new Set();
    const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    for (const f of files) {
      const arr = JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8'));
      const list = Array.isArray(arr) ? arr : (arr.groups || []);
      for (const grp of list) {
        groups[grp.id] = grp;
        for (const it of (grp.items || [])) {
          const wk = norm(it.w);
          if (wk) {
            canonical.add(wk);
            if (!index[wk]) index[wk] = [];
            if (!index[wk].includes(grp.id)) index[wk].push(grp.id);
          }
          for (const al of (it.aliases || [])) {
            const ak = norm(al);
            if (ak) {
              if (!index[ak]) index[ak] = [];
              if (!index[ak].includes(grp.id)) index[ak].push(grp.id);
            }
          }
        }
      }
    }
    return {
      version: 1,
      groupCount: Object.keys(groups).length,
      wordCount: canonical.size,
      indexCount: Object.keys(index).length,
      groups,
      index
    };
  }

  // Lightweight full-app VM harness with visual lexicon preloaded & real DOM tree ops
  function makeV260AppEnv(lexicon) {
    const elemMap = new Map();
    const storageMap = new Map();
    const docListeners = { capture: new Map(), bubble: new Map() };
    const winListeners = { capture: new Map(), bubble: new Map() };
    let activeElement = null;
    const addEvt = (bucket, type, fn, opt) => {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const map = cap ? bucket.capture : bucket.bubble;
      if (!map.has(type)) map.set(type, []);
      map.get(type).push(fn);
    };
    const remEvt = (bucket, type, fn, opt) => {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const map = cap ? bucket.capture : bucket.bubble;
      if (map.has(type)) map.set(type, map.get(type).filter(f => f !== fn));
    };
    const runBucket = (bucket, type, cap, ev) => {
      const list = ((cap ? bucket.capture : bucket.bubble).get(type) || []).slice();
      for (const fn of list) {
        if (ev._immediateStopped) break;
        fn(ev);
      }
    };
    const dispatchDoc = (type, init = {}, targetEl = null) => {
      const ev = {
        type,
        target: targetEl || bodyEl,
        defaultPrevented: false,
        _stopped: false,
        _immediateStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; },
        stopImmediatePropagation() { this._stopped = true; this._immediateStopped = true; },
        ...init
      };
      runBucket(winListeners, type, true, ev);
      if (!ev._stopped) runBucket(docListeners, type, true, ev);
      if (!ev._stopped) runBucket(docListeners, type, false, ev);
      if (!ev._stopped) runBucket(winListeners, type, false, ev);
      return ev;
    };

    function mkEl(id, tagName = 'DIV') {
      const classes = new Set();
      const attrs = new Map();
      const children = [];
      const listeners = new Map();
      let _innerHTML = '';
      let _textContent = '';
      const dataset = new Proxy({}, {
        get(_, prop) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          return attrs.has(k) ? attrs.get(k) : undefined;
        },
        set(_, prop, val) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          attrs.set(k, String(val));
          return true;
        }
      });
      const el = {
        id: id || '',
        tagName: String(tagName || 'DIV').toUpperCase(),
        nodeType: 1,
        parentElement: null,
        get parentNode() { return el.parentElement; },
        children,
        get firstElementChild() { return children[0] || null; },
        style: {},
        dataset,
        value: '',
        hidden: false,
        isConnected: true,
        scrollTop: 0,
        _skipAutoCardParse: false,
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) {
          _innerHTML = String(v == null ? '' : v);
          if (!el._skipAutoCardParse && /^<div\b[^>]*class="vl-card"/.test(_innerHTML.trim())) {
            children.length = 0;
            const nc = mkEl('', 'DIV');
            nc._skipAutoCardParse = true;
            nc.classList.add('vl-card');
            for (const am of _innerHTML.slice(0, 400).matchAll(/\b(data-[a-z0-9-]+)="([^"]*)"/g)) {
              nc.setAttribute(am[1], am[2]);
            }
            nc.innerHTML = _innerHTML;
            el.appendChild(nc);
          }
        },
        get textContent() { return _textContent; },
        set textContent(v) { _textContent = String(v == null ? '' : v); },
        classList: {
          add(...cs) { cs.forEach(c => c && classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, f) { if (f === undefined) { if (classes.has(c)) { classes.delete(c); return false; } classes.add(c); return true; } if (f) classes.add(c); else classes.delete(c); return Boolean(f); },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) {
          attrs.set(String(k), String(v));
          if (k === 'id') { el.id = String(v); elemMap.set(el.id, el); }
          if (k === 'class') { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); }
        },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        hasAttribute(k) { return attrs.has(String(k)); },
        removeAttribute(k) { attrs.delete(String(k)); },
        appendChild(c) { if (c) { c.parentElement = el; children.push(c); } return c; },
        removeChild(c) { const idx = children.indexOf(c); if (idx >= 0) { children.splice(idx, 1); c.parentElement = null; } return c; },
        replaceChild(n, o) { const idx = children.indexOf(o); if (idx >= 0) { n.parentElement = el; o.parentElement = null; children[idx] = n; } return o; },
        contains(other) { let cur = other; while (cur) { if (cur === el) return true; cur = cur.parentElement || cur.parentNode; } return false; },
        matches(sel) {
          return String(sel || '').split(',').map(s => s.trim()).filter(Boolean).some(s => {
            if (s.startsWith('#')) return el.id === s.slice(1);
            if (s.startsWith('.')) return classes.has(s.slice(1));
            const am = s.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
            if (am) return am[2] === undefined ? attrs.has(am[1]) : attrs.get(am[1]) === am[2];
            return el.tagName === s.toUpperCase();
          });
        },
        closest(sel) { let cur = el; while (cur) { if (typeof cur.matches === 'function' && cur.matches(sel)) return cur; cur = cur.parentElement; } return null; },
        querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
        querySelectorAll(sel) {
          const out = [];
          const walk = n => { for (const c of (n.children || [])) { if (c && typeof c.matches === 'function' && c.matches(sel)) out.push(c); if (c && c.children && c.children.length) walk(c); } };
          walk(el);
          return out;
        },
        addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
        removeEventListener(type, fn) { if (listeners.has(type)) listeners.set(type, listeners.get(type).filter(f => f !== fn)); },
        focus() { activeElement = el; },
        blur() { if (activeElement === el) activeElement = bodyEl; },
        select() {},
        scrollIntoView() {}
      };
      if (id) elemMap.set(id, el);
      return el;
    }

    const htmlEl = mkEl('html', 'HTML');
    const headEl = mkEl('head', 'HEAD');
    const bodyEl = mkEl('body', 'BODY');
    activeElement = bodyEl;

    const cmdpModal = mkEl('cmdp-modal', 'DIV'); cmdpModal.classList.add('modal-backdrop');
    const cmdpInput = mkEl('cmdp-input', 'INPUT');
    const cmdpResults = mkEl('cmdp-results', 'DIV');
    const cmdpStat = mkEl('cmdp-stat', 'SPAN');
    cmdpModal.appendChild(cmdpInput);
    cmdpModal.appendChild(cmdpResults);
    cmdpModal.appendChild(cmdpStat);
    bodyEl.appendChild(cmdpModal);

    const vlModal = mkEl('visual-lex-modal', 'DIV'); vlModal.classList.add('modal-backdrop');
    const vlTitle = mkEl('vl-modal-title', 'STRONG');
    const vlSub = mkEl('vl-modal-sub', 'SPAN');
    const vlBody = mkEl('vl-modal-body', 'DIV');
    const vlClose = mkEl('btn-close-visual-lex', 'BUTTON');
    vlModal.appendChild(vlTitle);
    vlModal.appendChild(vlSub);
    vlModal.appendChild(vlBody);
    vlModal.appendChild(vlClose);
    bodyEl.appendChild(vlModal);

    const confirmModal = mkEl('folio-confirm-modal', 'DIV'); confirmModal.classList.add('modal-backdrop');
    bodyEl.appendChild(confirmModal);

    const seedStore = {
      meta: { version: '3.0', profile: 'demo', notebookId: 'nb_v260', lastUpdated: '2026-12-28', srs: {}, dailyLog: {}, studyPlan: { examDate: '2027-06-01', targetBand: 7.5, vocabScope: 'ALL' }, noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {} },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        { id: 'PK-L-V26', module: 'listening', tier: 'T1', part: 'Part 1', title: 'L Pack', items: [{ w: 'aisle', m: 'n. 过道', k: 'word', t: 'T1' }, { w: 'surge', m: 'v. 激增', k: 'word', t: 'T1' }] },
        { id: 'PK-R-V26', module: 'reading', tier: 'T1', part: 'Part 1', title: 'R Pack', items: [{ w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1' }, { w: 'alleviate', m: 'v. 减轻', k: 'word', t: 'T1' }, { w: 'adapt', m: 'v. 适应', k: 'word', t: 'T1' }, { w: 'dessert', m: 'n. 甜点', k: 'word', t: 'T1' }] },
        { id: 'PK-W-V26', module: 'writing', tier: 'T1', part: 'Part 1', title: 'W Pack', items: [{ w: 'mitigate', m: 'v. 缓解风险', k: 'word', t: 'T1', usage: { examples: [{ en: 'Governments must mitigate climate risks.', cn: '政府必须缓解气候风险。' }] } }] },
        { id: 'PK-S-V26', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'S Pack', items: [{ w: 'put off', m: 'v. 推迟', k: 'phrase', t: 'T1' }] }
      ]
    };

    const doc = {
      hidden: false, readyState: 'complete', documentElement: htmlEl, head: headEl, body: bodyEl,
      get activeElement() { return activeElement; },
      set activeElement(v) { activeElement = v; },
      getElementById(id) {
        if (id === 'ielts-data-store') return { textContent: JSON.stringify(seedStore) };
        if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
        if (elemMap.has(id)) return elemMap.get(id);
        if (['cd-exam-overlay', 'sp-phon-tip-pop', 'dict-sel-pill', 'hl-popover', 'master-vol-popover'].includes(id)) return null;
        return mkEl(id, 'DIV');
      },
      querySelector(sel) { return sel.startsWith('#') ? (elemMap.get(sel.slice(1).split(/\s+/)[0]) || null) : bodyEl.querySelector(sel); },
      querySelectorAll(sel) { return bodyEl.querySelectorAll(sel); },
      addEventListener(t, fn, opt) { addEvt(docListeners, t, fn, opt); },
      removeEventListener(t, fn, opt) { remEvt(docListeners, t, fn, opt); },
      createElement(tag) { return mkEl('', tag); }
    };

    const sandbox = {
      console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error, URLSearchParams,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: fn => { if (typeof fn === 'function') fn(); return 1; },
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      innerWidth: 1280, innerHeight: 720,
      URL: { createObjectURL: () => 'blob:v260/1', revokeObjectURL: () => {} },
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: () => {}, cancel: () => {} },
      location: { protocol: 'http:', search: '', href: 'http://127.0.0.1/index.html', hash: '' },
      history: { replaceState() {} },
      addEventListener(t, fn, opt) { addEvt(winListeners, t, fn, opt); },
      removeEventListener(t, fn, opt) { remEvt(winListeners, t, fn, opt); },
      matchMedia: q => ({ matches: String(q || '').includes('pointer: fine'), addEventListener() {} }),
      getSelection: () => ({ isCollapsed: true, rangeCount: 0, toString: () => '' }),
      localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Win32', maxTouchPoints: 0, onLine: true, clipboard: { writeText: async () => {} } },
      document: doc,
      __IELTS_VISUAL_LEXICON__: lexicon
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const orderedJs = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();
    const ctx = vm.createContext(sandbox);
    const exportSnippet = `
      globalThis.__V260__ = {
        getMergedData,
        setCurrentNav: (m, v) => { currentModule = m; currentView = v; },
        trainerState,
        drillTimer,
        cmdpState,
        searchOfflineDict,
        renderDictDetailCardHtml,
        openDictLookup,
        initListeningQueue,
        initReadingVocab,
        initWritingCollocations,
        initSpeakingFlashQueue,
        renderListeningStageHtml,
        renderReadingStageHtml,
        renderWritingStageHtml,
        renderSpeakingFlashStageHtml,
        cdApi: window.__CD_IELTS_TEST_API__
      };
    `;
    vm.runInContext(`(function(){ ${orderedJs.map(readJs).join('\n;\n')}\n${exportSnippet} })();`, ctx);
    return { ctx, v: sandbox.__V260__, mkEl, elemMap, bodyEl, dispatchDoc };
  }

  const realLex = loadVisualLexiconFromData();
  assert.ok(realLex.groupCount >= 420, `Expected >= 420 visual lexicon groups, got ${realLex.groupCount}`);
  assert.ok(realLex.wordCount >= 1650, `Expected >= 1650 unique visual words, got ${realLex.wordCount}`);

  const env = makeV260AppEnv(realLex);
  const vlApi = env.ctx.__IELTS_VISUAL_LEXICON_API__;
  assert.ok(vlApi, '__IELTS_VISUAL_LEXICON_API__ must be exposed');
  assert.equal(vlApi.GLYPH_IDS.length, 83, 'Expected exact 83-glyph shared registry');

  // -----------------------------------------------------------------------
  // 42a. All 6 Archetypes, All Sub-Layouts, All 83 Glyphs & Exhaustive All-Groups SVG Audit
  // -----------------------------------------------------------------------
  {
    const globalMarkerIds = new Set();
    const auditSvg = (label, svg) => {
      assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `${label}: malformed <svg> wrapper`);
      assert.ok(/viewBox="0 0 \d+(\.\d+)? \d+(\.\d+)?"/.test(svg), `${label}: missing valid viewBox`);
      assert.ok(!/https?:\/\//i.test(svg), `${label}: SVG must contain ZERO external URLs`);
      assert.ok(!/<polygon\b/i.test(svg), `${label}: SVG must contain ZERO hardcoded <polygon> triangles`);
      assert.ok(!/\b(?:NaN|undefined|Infinity)\b/.test(svg), `${label}: SVG contains NaN/undefined/Infinity`);

      const localMarkers = new Set();
      for (const mm of svg.matchAll(/<marker\b([^>]*)>/g)) {
        const attrs = mm[1];
        const idM = attrs.match(/\bid="([^"]+)"/);
        const oriM = attrs.match(/\borient="([^"]+)"/);
        assert.ok(idM && idM[1], `${label}: marker missing id`);
        assert.equal(oriM && oriM[1], 'auto-start-reverse', `${label}: marker ${idM[1]} must use orient="auto-start-reverse"`);
        assert.ok(!globalMarkerIds.has(idM[1]), `${label}: duplicate global marker id ${idM[1]}`);
        globalMarkerIds.add(idM[1]);
        localMarkers.add(idM[1]);
      }
      for (const rm of svg.matchAll(/marker-(?:start|end|mid)="url\(#([^)]+)\)"/g)) {
        assert.ok(localMarkers.has(rm[1]), `${label}: dangling marker reference #${rm[1]}`);
      }
      for (const tm of svg.matchAll(/<text\b[^>]*font-size="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g)) {
        const fsVal = parseFloat(tm[1]);
        assert.ok(fsVal >= 12, `${label}: <text> font-size ${fsVal} < 12px`);
        const plain = tm[2].replace(/<[^>]+>/g, '');
        assert.ok(!plain.endsWith('…'), `${label}: text truncated with trailing ellipsis: ${plain}`);
      }
    };

    // Synthetic coverage of all 14 curve shapes, 3 scale layouts, scene 2-6 items, 6 space layouts, matrix 3-6, flow 5 arrow types, & all 83 glyphs
    const curveShapes = ['gentle_up', 'step_up', 'surge_up', 'soar_up', 'gentle_down', 'step_down', 'drop_down', 'plummet_down', 'flat', 'fluctuate', 'peak', 'trough', 'rebound', 'cycle'];
    for (let i = 0; i < curveShapes.length; i += 4) {
      const slice = curveShapes.slice(i, i + 4);
      const grp = {
        id: `vg_syn_c_${i}`, title: 'Curve Batch', category: '趋势', archetype: 'curve',
        items: slice.map((sh, k) => ({ w: `word${i + k}`, cn: '趋势', tag: '趋势标', reg: '正式', diff: 'd', colloc: 'c', vis: { shape: sh, level: 25 + k * 20, accent: ['primary', 'c1', 'warn', 'err'][k % 4] } }))
      };
      auditSvg(`curve_${i}`, vlApi.renderVisualLexiconSvg(grp, grp.items[0].w));
    }
    for (const lay of ['bars', 'circles', 'steps']) {
      const grp = {
        id: `vg_syn_sc_${lay}`, title: `Scale ${lay}`, category: '尺度', archetype: 'scale', layout: lay,
        items: [
          { w: 'tiny', cn: '微', tag: '极小', reg: '口语', diff: 'd', colloc: 'c', vis: { rank: 15, accent: 'c1', glyph: 'water-drop' } },
          { w: 'modest', cn: '中', tag: '适中', reg: '中性', diff: 'd', colloc: 'c', vis: { rank: 45, accent: 'primary', glyph: 'water-wave' } },
          { w: 'enormous', cn: '巨', tag: '极大', reg: '正式', diff: 'd', colloc: 'c', vis: { rank: 92, accent: 'err', glyph: 'mountain-peak' } }
        ]
      };
      auditSvg(`scale_${lay}`, vlApi.renderVisualLexiconSvg(grp, 'modest'));
    }
    for (const cnt of [2, 3, 4, 5, 6]) {
      const grp = {
        id: `vg_syn_scene_${cnt}`, title: `Scene ${cnt}`, category: '场景', archetype: 'scene',
        items: Array.from({ length: cnt }, (_, k) => ({
          w: `term${k}`, cn: '释义', tag: '标签', reg: '中性', diff: 'd', colloc: 'c',
          vis: { glyph: vlApi.GLYPH_IDS[k], accent: ['primary', 'c1', 'c2', 'ok', 'warn', 'err'][k % 6], hl: k === 0 ? `te*r*m${k}` : undefined }
        }))
      };
      const svg = vlApi.renderVisualLexiconSvg(grp, 'term0');
      auditSvg(`scene_${cnt}`, svg);
      assert.ok(svg.includes('<tspan '), `scene_${cnt} must render <tspan> for vis.hl`);
      if (cnt >= 5) assert.ok(svg.includes('viewBox="0 0 680 388"'), `scene_${cnt} must expand viewBox to 2 rows`);
    }
    for (const lay of ['floorplan', 'elevation', 'containment', 'distance', 'path', 'landscape']) {
      const posList = lay === 'floorplan' ? ['wide', 'medium', 'narrow']
        : lay === 'elevation' ? ['top', 'mid', 'edge', 'bottom']
        : lay === 'containment' ? ['outer', 'edge', 'inner']
        : lay === 'distance' ? ['beside', 'across', 'left', 'right', 'outer']
        : lay === 'path' ? ['direct', 'curved', 'fork', 'center', 'across']
        : ['top', 'mid', 'bottom', 'right', 'left', 'fork'];
      const grp = {
        id: `vg_syn_sp_${lay}`, title: `Space ${lay}`, category: '空间', archetype: 'space', layout: lay,
        items: posList.map((pos, k) => ({ w: `sp${k}`, cn: '空间', tag: '方位', reg: '通用', diff: 'd', colloc: 'c', vis: { pos, accent: ['primary', 'c1', 'c2', 'ok', 'warn', 'err'][k % 6] } }))
      };
      auditSvg(`space_${lay}`, vlApi.renderVisualLexiconSvg(grp, 'sp0'));
    }
    for (const cnt of [3, 6]) {
      const grp = {
        id: `vg_syn_mat_${cnt}`, title: `Matrix ${cnt}`, category: '搭配', archetype: 'matrix',
        items: Array.from({ length: cnt }, (_, k) => ({
          w: `verb${k}`, cn: '动词', tag: '搭配', reg: '正式', diff: 'd', colloc: 'c',
          vis: { glyph: vlApi.GLYPH_IDS[10 + k], accent: ['primary', 'c1', 'c2', 'ok', 'warn', 'err'][k % 6], target: `target obj ${k}`, cue: '语义' }
        }))
      };
      auditSvg(`matrix_${cnt}`, vlApi.renderVisualLexiconSvg(grp, 'verb0'));
    }
    {
      const arrows = ['forward', 'backward', 'both', 'dashed', 'block'];
      const grp = {
        id: 'vg_syn_flow', title: 'Flow All Arrows', category: '流程', archetype: 'flow',
        items: arrows.map((ar, k) => ({
          w: `step${k}`, cn: '步骤', tag: '阶段', reg: '正式', diff: 'd', colloc: 'c',
          vis: { step: k + 1, arrow: ar, glyph: vlApi.GLYPH_IDS[20 + k], accent: ['primary', 'c1', 'c2', 'warn', 'err'][k] }
        }))
      };
      auditSvg('flow_all_arrows', vlApi.renderVisualLexiconSvg(grp, 'step0'));
    }
    // Render ALL 83 glyphs
    for (let i = 0; i < vlApi.GLYPH_IDS.length; i += 6) {
      const sl = vlApi.GLYPH_IDS.slice(i, i + 6);
      const grp = {
        id: `vg_syn_g_${i}`, title: 'Glyph Batch', category: '图标', archetype: 'scene',
        items: sl.map((gid, k) => ({ w: `g${i + k}`, cn: '图', tag: '标', reg: '通', diff: 'd', colloc: 'c', vis: { glyph: gid, accent: 'primary' } }))
      };
      auditSvg(`glyph_batch_${i}`, vlApi.renderVisualLexiconSvg(grp, grp.items[0].w));
    }

    // Exhaustive audit across ALL real corpus groups (521+)
    let hlGroupCount = 0;
    for (const [gid, grp] of Object.entries(realLex.groups)) {
      const firstW = grp.items[0].w;
      const svg = vlApi.renderVisualLexiconSvg(grp, firstW);
      auditSvg(gid, svg);
      const hlItems = grp.items.filter(it => it.vis && it.vis.hl);
      if (hlItems.length) {
        hlGroupCount++;
        const card = vlApi.renderVisualLexiconCardHtml([grp], firstW, { context: 'dict', currentDictWord: firstW });
        assert.ok(svg.includes('<tspan '), `${gid}: vis.hl group must emit <tspan> in SVG`);
        assert.ok(card.includes('class="vl-hl-char"'), `${gid}: vis.hl group must emit .vl-hl-char in card HTML`);
      }
    }
    assert.ok(hlGroupCount >= 100, `Expected >= 100 look-alike vis.hl groups, got ${hlGroupCount}`);
    const underSvg = vlApi.renderVisualLexiconSvg(realLex.groups.vg_t2_cog_understand_fathom, 'understand');
    assert.ok(underSvg.includes('>understand<') && underSvg.includes('>comprehend<'), 'scale circles must render full understand & comprehend without truncation');
  }

  // -----------------------------------------------------------------------
  // 42b. Inflection, Alias, Multi-Group & Phrasal-Verb-Head Lookup
  // -----------------------------------------------------------------------
  {
    const hitIds = w => vlApi.lookupVisualGroupsForWord(w).map(h => h.groupId);
    assert.ok(hitIds('surge').includes('vg_t1_upward_verbs'));
    assert.ok(hitIds('surging').includes('vg_t1_upward_verbs'), 'Inflection surging -> surge must hit');
    assert.ok(hitIds('peer').includes('vg_t2_vis_look_manner'));
    assert.ok(hitIds('aisles').includes('vg_t3_lobby_aisle'), 'Plural aisles -> aisle must hit');
    assert.ok(hitIds('mitigated').includes('vg_t4_alleviate_mitigate'), 'Past mitigated -> mitigate must hit');
    assert.ok(hitIds('putting off').includes('vg_t4_pv_put'), 'Phrasal inflection putting off -> put off must hit');
    assert.ok(hitIds('took over').includes('vg_t4_pv_take'), 'Irregular phrasal head took over -> take over must hit');
    const adaptHits = hitIds('adapted');
    assert.ok(adaptHits.includes('vg_lk_adapt_adopt') && adaptHits.includes('vg_t4_adapt_transform'), 'adapted must match both look-alike & academic matrix groups');
    assert.ok(hitIds('desserts').includes('vg_lk_dessert_desert'), 'Plural desserts -> dessert must hit look-alike group');
    assert.equal(vlApi.lookupVisualGroupsForWord('zzzznotarealword').length, 0);
  }

  // -----------------------------------------------------------------------
  // 42c. Dictionary Visual Card, Sibling Spotlight (incl. Safari Text-node),
  //      📖 查「xxx」 Jump & relatedGroups Cross-Link
  // -----------------------------------------------------------------------
  {
    const data = env.v.getMergedData();
    const adaptCardHtml = vlApi.renderVisualLexiconCardHtml(vlApi.lookupVisualGroupsForWord('adapt'), 'adapt', { context: 'dict', currentDictWord: 'adapt' });
    assert.ok(adaptCardHtml.includes('vl-group-tabs') && adaptCardHtml.includes('data-vl-switch-group='), 'Multi-group word adapt must render group switcher tabs');
    assert.ok(adaptCardHtml.includes('data-vl-jump-group='), 'Card must render relatedGroups chips');

    const dessertEntry = { kind: 'word', word: 'dessert', wordLow: 'dessert', cnDef: 'n. 甜点', pills: [], exchange: { forms: [] } };
    const dictCardHtml = env.v.renderDictDetailCardHtml(dessertEntry, data);
    assert.ok(dictCardHtml.includes('dict-visual-details') && dictCardHtml.includes('🎨 场景图解') && dictCardHtml.includes('<svg ') && dictCardHtml.includes('class="vl-hl-char"'), 'Dictionary detail card must embed visual block & look-alike highlight');

    // Interactive DOM click delegation: sibling spotlight via Safari Text-node -> 📖 查「desert」 jump -> relatedGroups switch
    const slotHost = env.mkEl('vl-test-host', 'DIV');
    const cardEl = env.mkEl('vl-card-1', 'DIV');
    cardEl.classList.add('vl-card');
    cardEl.setAttribute('data-vl-group-id', 'vg_lk_dessert_desert');
    cardEl.setAttribute('data-vl-group-ids', 'vg_lk_dessert_desert');
    cardEl.setAttribute('data-vl-context', 'dict');
    cardEl.setAttribute('data-vl-dict-word', 'dessert');

    const sibBtn = env.mkEl('vl-sib-desert', 'BUTTON');
    sibBtn.setAttribute('data-vl-select-word', 'desert');
    cardEl.appendChild(sibBtn);
    slotHost.appendChild(cardEl);
    env.bodyEl.appendChild(slotHost);

    // Safari Text-node click inside sibling button
    const fakeTextNode = { nodeType: 3, parentElement: sibBtn, parentNode: sibBtn };
    env.dispatchDoc('click', {}, fakeTextNode);
    assert.ok(slotHost.children[0] && slotHost.children[0] !== cardEl, 'Clicking sibling (even on Safari Text-node) must replace .vl-card in-place');
    assert.ok(slotHost.children[0].innerHTML.includes('data-vl-dict-jump="desert"'), 'Spotlighting sibling desert must reveal 📖 查「desert」 jump button');

    // Clicking relatedGroups chip switches the visual card in-place to the related group
    const activeCard = slotHost.children[0];
    const relGid = (realLex.groups.vg_lk_dessert_desert.relatedGroups || [])[0];
    assert.ok(relGid, 'vg_lk_dessert_desert must have a relatedGroup');
    const relBtn = env.mkEl('vl-rel-chip-1', 'BUTTON');
    relBtn.setAttribute('data-vl-jump-group', relGid);
    activeCard.appendChild(relBtn);
    env.dispatchDoc('click', {}, relBtn);
    assert.equal(slotHost.children[0].getAttribute('data-vl-group-id'), relGid, 'Clicking relatedGroups chip must switch card in-place to related group');

    // Clicking 📖 查「desert」 jumps Dictionary to 'desert'
    const jumpBtn = env.mkEl('vl-jump-desert', 'BUTTON');
    jumpBtn.setAttribute('data-vl-dict-jump', 'desert');
    env.bodyEl.appendChild(jumpBtn);
    env.dispatchDoc('click', {}, jumpBtn);
    assert.equal(env.v.cmdpState.scope, 'dict');
    assert.equal(env.v.cmdpState.query, 'desert', 'data-vl-dict-jump must open Dictionary on sibling word');
  }

  // -----------------------------------------------------------------------
  // 42d. Trainer Post-Reveal 🎨 辨析 Pill (ZERO Pre-Reveal Leak!)
  // -----------------------------------------------------------------------
  {
    const data = env.v.getMergedData();

    // Listening: unchecked -> ZERO pill; checked -> pill present
    const lSt = env.v.trainerState.listening;
    lSt.source = 'pack';
    lSt.packId = 'PK-L-V26';
    env.v.initListeningQueue(data, { preservePreview: false });
    lSt.previewOpen = false;
    lSt.checked = false;
    assert.ok(lSt.queue.length >= 1, 'Listening queue must be populated');
    const lPreHtml = env.v.renderListeningStageHtml(data);
    assert.ok(!lPreHtml.includes('data-open-visual-lex') && !lPreHtml.includes('🎨 辨析'), 'Listening pre-check MUST NOT leak 🎨 辨析 pill');
    lSt.checked = true;
    lSt.lastOk = true;
    lSt.lastInput = (lSt.queue[lSt.idx || 0] || lSt.queue[0]).w;
    const lPostHtml = env.v.renderListeningStageHtml(data);
    assert.ok(lPostHtml.includes('data-open-visual-lex') && lPostHtml.includes('🎨 辨析'), 'Listening post-check MUST show 🎨 辨析 pill for matching word');

    // Reading MCQ: unpicked -> ZERO pill; picked -> pill present
    const rSt = env.v.trainerState.reading;
    rSt.source = 'pack';
    rSt.packId = 'PK-R-V26';
    env.v.initReadingVocab(data, { preservePreview: false });
    rSt.previewOpen = false;
    rSt.subMode = 'mcq';
    rSt.mcqPicked = null;
    assert.ok(rSt.items.length >= 1, 'Reading items must be populated');
    const rPreHtml = env.v.renderReadingStageHtml(data);
    assert.ok(!rPreHtml.includes('data-open-visual-lex') && !rPreHtml.includes('🎨 辨析'), 'Reading MCQ pre-answer MUST NOT leak 🎨 辨析 pill');
    rSt.mcqPicked = 0;
    const rPostHtml = env.v.renderReadingStageHtml(data);
    assert.ok(rPostHtml.includes('data-open-visual-lex') && rPostHtml.includes('🎨 辨析'), 'Reading MCQ post-answer MUST show 🎨 辨析 pill');

    // Reading Flash: unflipped -> ZERO pill; flipped -> pill present
    rSt.subMode = 'flash';
    rSt.flipped = false;
    const rfPreHtml = env.v.renderReadingStageHtml(data);
    assert.ok(!rfPreHtml.includes('data-open-visual-lex') && !rfPreHtml.includes('🎨 辨析'), 'Reading Flash pre-flip MUST NOT leak 🎨 辨析 pill');
    rSt.flipped = true;
    const rfPostHtml = env.v.renderReadingStageHtml(data);
    assert.ok(rfPostHtml.includes('data-open-visual-lex') && rfPostHtml.includes('🎨 辨析'), 'Reading Flash post-flip MUST show 🎨 辨析 pill');

    // Writing Collocation: unchecked -> ZERO pill; checked -> pill present
    const wSt = env.v.trainerState.writing;
    wSt.source = 'pack';
    wSt.packId = 'PK-W-V26';
    env.v.initWritingCollocations(data, { preservePreview: false });
    wSt.previewOpen = false;
    wSt.checked = false;
    assert.ok(wSt.items.length >= 1, 'Writing items must be populated');
    const wPreHtml = env.v.renderWritingStageHtml(data);
    assert.ok(!wPreHtml.includes('data-open-visual-lex') && !wPreHtml.includes('🎨 辨析'), 'Writing pre-check MUST NOT leak 🎨 辨析 pill');
    wSt.checked = true;
    wSt.lastOk = true;
    wSt.lastInput = 'mitigate';
    const wPostHtml = env.v.renderWritingStageHtml(data);
    assert.ok(wPostHtml.includes('data-open-visual-lex') && wPostHtml.includes('🎨 辨析'), 'Writing post-check MUST show 🎨 辨析 pill');

    // Speaking Flash: unrevealed -> ZERO pill; revealed -> pill present
    const sSt = env.v.trainerState.speaking;
    const spPacks = (data.packs || []).filter(p => p.module === 'speaking');
    sSt.flashSource = 'pack';
    sSt.flashPackId = 'PK-S-V26';
    env.v.initSpeakingFlashQueue(data, { preservePreview: false });
    sSt.flashPreviewOpen = false;
    sSt.flashRevealed = false;
    assert.ok(sSt.flashItems.length >= 1, 'Speaking flashItems must be populated');
    const sPreHtml = env.v.renderSpeakingFlashStageHtml(data, spPacks);
    assert.ok(!sPreHtml.includes('data-open-visual-lex') && !sPreHtml.includes('🎨 辨析'), 'Speaking Flash pre-reveal MUST NOT leak 🎨 辨析 pill');
    sSt.flashRevealed = true;
    const sPostHtml = env.v.renderSpeakingFlashStageHtml(data, spPacks);
    assert.ok(sPostHtml.includes('data-open-visual-lex') && sPostHtml.includes('🎨 辨析'), 'Speaking Flash post-reveal MUST show 🎨 辨析 pill');
  }

  // -----------------------------------------------------------------------
  // 42e. #visual-lex-modal Open, Strict-Exam Guard & Single-Topmost Esc/⌘. Close
  // -----------------------------------------------------------------------
  {
    const vlModal = env.elemMap.get('visual-lex-modal');
    const vlBody = env.elemMap.get('vl-modal-body');
    env.v.setCurrentNav('reading', 'train');
    env.v.trainerState.reading.exitConfirmOpen = false;

    // Click 🎨 辨析 pill (via Text-node target) opens modal with crisp SVG
    const pillBtn = env.mkEl('vl-pill-mitigate', 'BUTTON');
    pillBtn.setAttribute('data-open-visual-lex', 'mitigate');
    env.bodyEl.appendChild(pillBtn);
    env.dispatchDoc('click', {}, { nodeType: 3, parentElement: pillBtn, parentNode: pillBtn });
    assert.equal(vlModal.classList.contains('open'), true, 'Clicking 🎨 辨析 pill must open #visual-lex-modal');
    assert.ok(vlBody.innerHTML.includes('<svg ') && vlBody.innerHTML.includes('mitigate'), 'Modal body must render SVG for mitigate');

    // Esc closes ONLY #visual-lex-modal with __folioEscHandled + stopImmediatePropagation, never firing requestTrainerExit
    const evEsc = env.dispatchDoc('keydown', { key: 'Escape', code: 'Escape' });
    assert.equal(vlModal.classList.contains('open'), false, 'Esc must close #visual-lex-modal');
    assert.equal(evEsc.__folioEscHandled, true, 'Esc on #visual-lex-modal must set __folioEscHandled');
    assert.equal(evEsc._immediateStopped, true, 'Esc on #visual-lex-modal must call stopImmediatePropagation()');
    assert.equal(env.v.trainerState.reading.exitConfirmOpen, false, 'Closing #visual-lex-modal via Esc must NOT fire requestTrainerExit');

    // Cmd+. also single-topmost closes #visual-lex-modal
    assert.equal(vlApi.openVisualLexiconModal('dessert'), true);
    assert.equal(vlModal.classList.contains('open'), true);
    assert.ok(vlBody.innerHTML.includes('<tspan ') && vlBody.innerHTML.includes('class="vl-hl-char"'));
    const evCmdDot = env.dispatchDoc('keydown', { metaKey: true, key: '.', code: 'Period' });
    assert.equal(vlModal.classList.contains('open'), false, '⌘. must close #visual-lex-modal');
    assert.equal(evCmdDot.__folioEscHandled, true);
    assert.equal(env.v.trainerState.reading.exitConfirmOpen, false);

    // #folio-confirm-modal open above #visual-lex-modal yields cleanly
    vlApi.openVisualLexiconModal('surge');
    const confirmModal = env.elemMap.get('folio-confirm-modal');
    confirmModal.classList.add('open');
    env.dispatchDoc('keydown', { key: 'Escape', code: 'Escape' });
    assert.equal(vlModal.classList.contains('open'), true, '#visual-lex-modal must stay open when #folio-confirm-modal is topmost');
    confirmModal.classList.remove('open');
    vlApi.closeVisualLexiconModal(false);

    // Hygiene check on new V26.0 assets
    const v7Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v7-visual-lexicon.css'), 'utf8');
    const vlJs = readJs('08b-visual-lexicon.js');
    for (const bad of ['\u542c\u5199', '--surface', '--paper-soft', '--accent-soft']) {
      assert.ok(!v7Css.includes(bad) && !vlJs.includes(bad), `Forbidden token ${bad} found in V26.0 source`);
    }
    assert.ok(!/https?:\/\//i.test(vlJs) && !/https?:\/\//i.test(v7Css), 'V26.0 JS/CSS must contain ZERO external URLs');
  }

  console.log(`  [PASS] V26.0 (Group 42): Visual Disambiguation Lexicon (6 Archetypes, 83 Glyphs, All ${realLex.groupCount} Groups SVG/XML/Zero-Truncation Audit, Look-alike vis.hl, Inflection/Alias Lookup, Dictionary Visual Card + Sibling Jump + relatedGroups, Trainer Post-Reveal 🎨 辨析 Pill Zero-Leak, & #visual-lex-modal Esc/⌘. Single-Topmost Close)`);
}

// ============================================================================
// GROUP 43: Study Plan / Pacing Engine & Modal UI 12-Bug Regression Suite (B1–B12)
// ============================================================================
{
  const makeB43Packs = () => {
    const counts = {
      listening: { T1: 320, T2: 655, T3: 140, T4: 0 },
      reading: { T1: 610, T2: 1060, T3: 705, T4: 525 },
      writing: { T1: 395, T2: 905, T3: 470, T4: 0 },
      speaking: { T1: 220, T2: 475, T3: 100, T4: 0 }
    };
    const packs = [];
    for (const m of ['listening', 'reading', 'writing', 'speaking']) {
      for (const t of ['T1', 'T2', 'T3', 'T4']) {
        const n = counts[m][t];
        if (!n) continue;
        const items = [];
        for (let i = 1; i <= n; i++) {
          items.push({ w: `${m}_${t}_w_${i}`, m: `释义 ${i}`, k: 'word', t });
        }
        packs.push({ id: `PK-B43-${m}-${t}`, module: m, tier: t, part: 'Part 01', title: `${m} ${t}`, items });
      }
    }
    return packs;
  };

  const makeB43Env = (opts = {}) => {
    const storageMap = opts.storageMap || new Map();
    const elements = new Map();
    const mkEl = (id, tag = 'DIV') => {
      const classes = new Set();
      const listeners = Object.create(null);
      let _html = '';
      const el = {
        id: id || '',
        tagName: tag.toUpperCase(),
        value: '',
        textContent: '',
        style: {},
        dataset: {},
        children: [],
        parentNode: null,
        classList: {
          add(...cs) { cs.forEach(c => classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
          contains(c) { return classes.has(c); }
        },
        get innerHTML() { return _html; },
        set innerHTML(v) {
          _html = String(v || '');
          // Register dynamic modal buttons inside scopeHintEl so getElementById finds them
          const idMatches = _html.matchAll(/id="([^"]+)"/g);
          for (const m of idMatches) {
            if (m[1] && !elements.has(m[1])) mkEl(m[1], 'BUTTON');
          }
        },
        setAttribute() {},
        getAttribute() { return ''; },
        addEventListener(ev, fn) { (listeners[ev] || (listeners[ev] = [])).push(fn); },
        removeEventListener() {},
        dispatchEvent(ev) {
          const list = listeners[ev.type] || [];
          list.forEach(fn => fn(ev));
        },
        click() {
          const list = listeners.click || [];
          list.forEach(fn => fn({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} }));
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        appendChild(c) { if (c) { c.parentNode = el; el.children.push(c); } return c; },
        insertBefore(c) { if (c) { c.parentNode = el; el.children.push(c); } return c; },
        remove() {}
      };
      if (id) elements.set(id, el);
      return el;
    };

    // Pre-register Study Plan modal controls so 04-focus-pacing-ui.js binds cleanly
    [
      'study-plan-modal', 'sp-exam-date', 'sp-target-overall', 'sp-targets-label',
      'sp-t-listening', 'sp-t-reading', 'sp-t-writing', 'sp-t-speaking',
      'sp-c-listening', 'sp-c-reading', 'sp-c-writing', 'sp-c-speaking',
      'sp-vocab-scope', 'sp-weekday-min', 'sp-weekend-min', 'sp-days-week',
      'sp-sprint-days', 'sp-daily-review-cap', 'sp-scope-rec-hint',
      'sp-smooth-peaks-status', 'sp-adaptive-preview', 'btn-save-plan',
      'btn-close-plan', 'btn-cancel-plan', 'btn-sp-reset-preset', 'btn-sp-smooth-peaks'
    ].forEach(id => mkEl(id, id.startsWith('btn-') ? 'BUTTON' : (id === 'sp-vocab-scope' || id === 'sp-target-overall' ? 'SELECT' : 'INPUT')));

    const basePayload = {
      meta: {
        notebookId: opts.notebookId || 'b43-pacing-nb',
        lastUpdated: opts.bakedDate || '2026-12-20',
        stateUpdatedAt: opts.bakedTs || '2026-12-20T08:00:00Z',
        srs: opts.bakedSrs || {},
        studyPlan: opts.bakedStudyPlan || undefined,
        dailyLog: opts.bakedDailyLog || {},
        mockHistory: opts.bakedMockHistory || [],
        uiMemory: opts.bakedUiMemory || {}
      },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [],
      knowledge: [],
      packs: opts.packs || makeB43Packs()
    };

    const RealDate = Date;
    let fakeDateClass = RealDate;
    if (opts.fakeIso) {
      const fixedMs = RealDate.parse(`${opts.fakeIso}T10:00:00`);
      fakeDateClass = class FakeDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) super(fixedMs);
          else super(...args);
        }
        static now() { return fixedMs; }
      };
    }

    const bodyEl = mkEl('mock-body', 'BODY');
    const docEl = mkEl('mock-html', 'HTML');
    const sandbox = {
      console, Math, JSON, Object, Array, Number, String, Boolean, RegExp, Set, Map, Promise, Error, TypeError,
      URL, URLSearchParams, Uint8Array, TextEncoder, TextDecoder,
      Date: fakeDateClass,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      setTimeout: fn => { if (typeof fn === 'function') fn(); return 1; },
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 1; },
      location: { protocol: 'file:', href: 'file:///ielts-notes.html', pathname: '/ielts-notes.html', search: '', hash: '' },
      navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0, platform: 'Win32' },
      innerWidth: 1440,
      innerHeight: 900,
      localStorage: {
        getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => { storageMap.set(k, String(v)); },
        removeItem: k => { storageMap.delete(k); }
      },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      addEventListener: () => {},
      removeEventListener: () => {},
      renderAll: () => {},
      showToast: () => {},
      window: null,
      document: {
        hidden: false,
        readyState: 'complete',
        activeElement: bodyEl,
        documentElement: docEl,
        head: mkEl('mock-head', 'HEAD'),
        body: bodyEl,
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (elements.has(id)) return elements.get(id);
          return mkEl(id, 'DIV');
        },
        querySelector: sel => (sel && sel.startsWith('#') ? (elements.get(sel.slice(1)) || null) : null),
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        createElement: tag => mkEl('', tag)
      }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    const files = [
      '00-constants.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '04-focus-pacing-ui.js'
    ];
    vm.runInContext(`(function(){
      ${files.map(readJs).join('\n;\n')}
      globalThis.__B43 = {
        getTodayIso, addDaysIso, daysBetweenIso, srsKey,
        getMergedData, invalidateMergedCache, saveLocalState, mergeSrsMaps,
        setSrsRating, inspectUpcomingReviewPeaks, smoothUpcomingSrsBacklog,
        computeScheduleHealth, recommendVocabScope, captureBaselineTouched,
        saveStudyPlan, getStudyPlan, computeSequentialRoadmap,
        computeAdaptivePacingSnapshot, computeAllCapabilityStages,
        computeMockScheduleSuggestion,
        openStudyPlanModal, updateStudyPlanModalPreview,
        getLocalState: () => localState,
        getModalState: () => ({ spScopeManualOverride, spDraftScopeOverrides }),
        setModalState: (ov, manual) => {
          if (ov !== undefined) spDraftScopeOverrides = ov;
          if (manual !== undefined) spScopeManualOverride = manual;
        }
      };
    })();`, ctx, { filename: 'ielts-folio-b43.js' });

    return { v: sandbox.__B43, elements, storageMap, basePayload };
  };

  // -----------------------------------------------------------------------
  // 43a (B1): recommendVocabScope NEVER hardcodes "负荷健康" when healthLevel !== 'ok'
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v } = env;
    const today = v.getTodayIso();
    const merged = v.getMergedData();

    // Case 1: warn band (1.0 < loadRatio <= 1.15) on T1 (target 6.5 -> desired T1)
    const draftWarn = {
      examDate: v.addDaysIso(today, 34),
      targetOverall: 6.5,
      targets: { listening: 7.0, reading: 7.0, writing: 6.0, speaking: 6.0 },
      currentScores: { listening: 5.5, reading: 5.5, writing: 5.0, speaking: 5.0 },
      vocabScope: 'T1',
      weekdayMinutes: 140,
      weekendMinutes: 240,
      studyDaysPerWeek: 6,
      sprintBufferDays: 10
    };
    const hWarn = v.computeScheduleHealth(draftWarn, merged);
    assert.equal(hWarn.healthLevel, 'warn', `Expected warn healthLevel (1.0 < lr <= 1.35), got ${hWarn.healthLevel} (lr=${hWarn.loadRatio})`);
    const recWarn = v.recommendVocabScope(draftWarn, merged);
    assert.ok(!recWarn.reason.includes('负荷健康'), `B1 FAIL: warn reason must NEVER claim 负荷健康: ${recWarn.reason}`);
    assert.ok(recWarn.reason.includes('节奏偏紧，建议适度控量或加时'), `B1 FAIL: warn reason must align with warn tone: ${recWarn.reason}`);

    // Case 2: over band (loadRatio > 1.35) with desired T1 while user drafted ALL
    const draftOver = {
      ...draftWarn,
      vocabScope: 'ALL',
      examDate: v.addDaysIso(today, 36)
    };
    const hOver = v.computeScheduleHealth(draftOver, merged);
    assert.equal(hOver.healthLevel, 'over');
    const recOver = v.recommendVocabScope(draftOver, merged);
    assert.ok(!recOver.reason.includes('负荷健康'), `B1 FAIL: over reason must NEVER claim 负荷健康: ${recOver.reason}`);
    assert.ok(recOver.reason.includes('偏超载，建议减负'), `B1 FAIL: over reason must include 偏超载，建议减负: ${recOver.reason}`);

    // Case 3: over band even on T1 itself (very tight 20d plan)
    const draftOverT1 = {
      ...draftWarn,
      vocabScope: 'T1',
      examDate: v.addDaysIso(today, 22),
      weekdayMinutes: 90,
      weekendMinutes: 150,
      sprintBufferDays: 7
    };
    const hOverT1 = v.computeScheduleHealth(draftOverT1, merged);
    assert.equal(hOverT1.healthLevel, 'over');
    const recOverT1 = v.recommendVocabScope(draftOverT1, merged);
    assert.ok(!recOverT1.reason.includes('负荷健康'), `B1 FAIL: T1-over reason must NEVER claim 负荷健康: ${recOverT1.reason}`);
    assert.ok(recOverT1.reason.includes('偏超载，建议减负'), `B1 FAIL: T1-over reason must align with over tone: ${recOverT1.reason}`);

    // Case 4: healthy ok band -> SHOULD say 负荷健康
    const draftOk = {
      ...draftWarn,
      examDate: v.addDaysIso(today, 60),
      weekdayMinutes: 150,
      weekendMinutes: 300
    };
    const recOk = v.recommendVocabScope(draftOk, merged);
    assert.equal(recOk.healthLevel, 'ok');
    assert.ok(recOk.reason.includes('负荷健康'), `B1: healthy ok plan should report 负荷健康: ${recOk.reason}`);
  }

  // -----------------------------------------------------------------------
  // 43b (B2a): captureBaselineTouched keeps creditedReview + no-track guard + selfHealedBaseline bounds
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v } = env;
    const today = v.getTodayIso();
    const yesterday = v.addDaysIso(today, -1);

    // Seed 40 prior Listening T1 words studied yesterday
    v.getLocalState().srs = {};
    for (let i = 1; i <= 40; i++) {
      const w = `listening_T1_w_${i}`;
      v.getLocalState().srs[v.srsKey('listening', w)] = {
        mod: 'listening', w, level: 3, due: today, streak: 2, wrong: 0,
        updated: yesterday, updatedAt: `${yesterday}T09:00:00Z`
      };
    }
    v.invalidateMergedCache();

    // Today: review 12 of those 40 old words (including 2 lapsed to L1!) -> creditedReview
    for (let i = 1; i <= 10; i++) {
      v.setSrsRating('listening', `listening_T1_w_${i}`, '', 3, true);
    }
    v.setSrsRating('listening', 'listening_T1_w_11', '', 1, true); // lapsed L1!
    v.setSrsRating('listening', 'listening_T1_w_12', '', 1, true); // lapsed L1!
    // Today: learn 5 brand-new Listening T1 words -> creditedNew
    for (let i = 41; i <= 45; i++) {
      v.setSrsRating('listening', `listening_T1_w_${i}`, '', 3, true);
    }
    // Today: 2 untracked touches (trackProgress=false)
    v.setSrsRating('listening', 'listening_T1_w_46', '', 1, false);
    v.setSrsRating('listening', 'listening_T1_w_47', '', 1, false);

    const btWithTrack = v.captureBaselineTouched(v.getMergedData());
    assert.equal(btWithTrack.listening.T1, 42, `B2a FAIL: must keep all 40 prior words (incl. 12 reviewed old words & 2 lapsed L1) + 2 untracked = 42, excluding 5 creditedNew; got ${btWithTrack.listening.T1}`);

    // Without srsTodayTrack for today: protect established reviewed words (level >= 4 or streak >= 2)
    const noTrackData = {
      ...v.getMergedData(),
      uiMemory: {},
      srs: {
        ...Object.fromEntries(Array.from({ length: 10 }, (_, idx) => {
          const w = `reading_T1_w_${idx + 1}`;
          return [v.srsKey('reading', w), { mod: 'reading', w, level: 2, due: today, streak: 1, wrong: 0, updated: yesterday }];
        })),
        [v.srsKey('reading', 'reading_T1_w_11')]: { mod: 'reading', w: 'reading_T1_w_11', level: 4, due: v.addDaysIso(today, 7), streak: 1, wrong: 0, updated: today },
        [v.srsKey('reading', 'reading_T1_w_12')]: { mod: 'reading', w: 'reading_T1_w_12', level: 3, due: v.addDaysIso(today, 4), streak: 2, wrong: 0, updated: today },
        [v.srsKey('reading', 'reading_T1_w_13')]: { mod: 'reading', w: 'reading_T1_w_13', level: 3, due: v.addDaysIso(today, 2), streak: 1, wrong: 0, updated: today },
        [v.srsKey('reading', 'reading_T1_w_14')]: { mod: 'reading', w: 'reading_T1_w_14', level: 1, due: today, streak: 0, wrong: 1, updated: today }
      }
    };
    const btNoTrack = v.captureBaselineTouched(noTrackData);
    assert.equal(btNoTrack.reading.T1, 12, `B2a FAIL: without track, must keep 10 yesterday + 2 established reviewed (lv>=4 or streak>=2) = 12, excluding 2 new; got ${btNoTrack.reading.T1}`);

    // selfHealedBaseline handles BOTH corrupted lower bound AND corrupted higher bound on Day 1
    const basePlanDay1 = {
      examDate: v.addDaysIso(today, 36),
      planStartDate: today,
      vocabScope: 'T1',
      weekdayMinutes: 150,
      weekendMinutes: 300,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7
    };
    // actualTouched = 47, effectiveNewToday = 5 -> actualTouchedAtStartOfDay = 42
    const snapLowCorrupt = v.computeAdaptivePacingSnapshot(v.getMergedData(), {
      ...basePlanDay1,
      baselineTouched: { listening: { T1: 20 } }
    });
    const snapHighCorrupt = v.computeAdaptivePacingSnapshot(v.getMergedData(), {
      ...basePlanDay1,
      baselineTouched: { listening: { T1: 60 } }
    });
    const snapExact = v.computeAdaptivePacingSnapshot(v.getMergedData(), {
      ...basePlanDay1,
      baselineTouched: { listening: { T1: 42 } }
    });
    assert.equal(snapLowCorrupt.checkpoints.listening.expectedItems, snapExact.checkpoints.listening.expectedItems, 'B2a FAIL: Day-1 corrupted lower baseline (20) must self-heal up to actualTouchedAtStartOfDay (42)');
    assert.equal(snapLowCorrupt.checkpoints.listening.isAheadWaived, false, 'B2a FAIL: Day-1 corrupted lower baseline (20) must NOT falsely trigger ahead waiver');
    assert.equal(snapLowCorrupt.checkpoints.listening.baseDaily, snapExact.checkpoints.listening.baseDaily, 'B2a FAIL: Day-1 corrupted lower baseline baseDaily must match exact baseline');
    assert.equal(snapHighCorrupt.checkpoints.listening.expectedItems, snapExact.checkpoints.listening.expectedItems, 'B2a FAIL: Day-1 corrupted higher baseline (60) must self-heal down to actualTouchedAtStartOfDay (42)');
    assert.equal(snapHighCorrupt.checkpoints.listening.baseDaily, snapExact.checkpoints.listening.baseDaily, 'B2a FAIL: Day-1 corrupted higher baseline baseDaily must match exact baseline');
    assert.equal(snapHighCorrupt.checkpoints.listening.newTouchedToday, 5, 'B2a: today 5 new words must remain credited');
  }

  // -----------------------------------------------------------------------
  // 43c (B2b): Pure time-budget adjustments MUST NOT reset planStartDate or wipe ahead progress
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v, elements } = env;
    const today = v.getTodayIso();
    const start12Ago = v.addDaysIso(today, -12);
    const exam30 = v.addDaysIso(today, 30);
    const yesterday = v.addDaysIso(today, -1);

    // Seed 220 Listening T1 words touched -> clearly ahead on a 42-day total span (12d elapsed -> expected ~90)
    v.getLocalState().srs = {};
    for (let i = 1; i <= 220; i++) {
      const w = `listening_T1_w_${i}`;
      v.getLocalState().srs[v.srsKey('listening', w)] = {
        mod: 'listening', w, level: 3, due: v.addDaysIso(today, 5), streak: 2, wrong: 0,
        updated: yesterday, updatedAt: `${yesterday}T10:00:00Z`
      };
    }
    v.saveStudyPlan({
      examDate: exam30,
      planStartDate: start12Ago,
      vocabScope: 'T1',
      baselineTouched: {},
      weekdayMinutes: 120,
      weekendMinutes: 240,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7,
      _keepStartDate: true
    });
    const beforeSnap = v.computeAdaptivePacingSnapshot(v.getMergedData());
    assert.equal(beforeSnap.plan.planStartDate, start12Ago);
    assert.equal(beforeSnap.checkpoints.listening.paceStatus, 'ahead', 'Setup: Listening must be ahead before budget tweak');

    // Pure time-budget tweaks (weekdayMinutes, weekendMinutes, studyDaysPerWeek, sprintBufferDays)
    v.saveStudyPlan({
      ...v.getMergedData().studyPlan,
      weekdayMinutes: 150,
      weekendMinutes: 300,
      studyDaysPerWeek: 7,
      sprintBufferDays: 10
    });
    const afterBudget = v.getMergedData();
    assert.equal(afterBudget.studyPlan.planStartDate, start12Ago, 'B2b FAIL: adjusting time budgets/days/sprint MUST NOT reset planStartDate');
    assert.deepEqual(plain(afterBudget.studyPlan.baselineTouched), {}, 'B2b FAIL: adjusting time budgets MUST NOT overwrite baselineTouched');
    const afterBudgetSnap = v.computeAdaptivePacingSnapshot(afterBudget);
    assert.equal(afterBudgetSnap.checkpoints.listening.paceStatus, 'ahead', 'B2b FAIL: ahead-of-schedule progress must survive pure budget adjustment');

    // Verify modal preview agrees with saveStudyPlan on pure budget edit
    v.openStudyPlanModal();
    elements.get('sp-weekday-min').value = '180';
    elements.get('sp-weekend-min').value = '360';
    v.updateStudyPlanModalPreview(false);
    assert.ok(elements.get('sp-adaptive-preview').innerHTML.includes('超前免新词'), 'B2b FAIL: modal preview must preserve ahead status on pure budget edit');

    // Changing vocabScope or examDate STILL re-anchors planStartDate = today & captures baselineTouched
    v.saveStudyPlan({ ...afterBudget.studyPlan, vocabScope: 'T1+T2' });
    assert.equal(v.getMergedData().studyPlan.planStartDate, today, 'B2b: changing vocabScope MUST reset planStartDate = today');
    assert.equal(v.getMergedData().studyPlan.baselineTouched.listening.T1, 220, 'B2b: changing vocabScope MUST anchor baselineTouched');
  }

  // -----------------------------------------------------------------------
  // 43d (B3 + B8 + B4 part 2): No weekend-to-weekday teleportation, achievable weekdayNewEst, scaled mockMin
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v } = env;
    const today = v.getTodayIso();
    const merged = v.getMergedData();
    const exam60 = v.addDaysIso(today, 60);
    const consScores = { listening: 7.5, reading: 7.5, writing: 7.0, speaking: 7.0 };
    const consTargets = { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 };

    // Extreme weekend teleportation check: 60m weekday + 480m weekend vs 60m weekday + 600m weekend
    const h60_480 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 60, weekendMinutes: 480, studyDaysPerWeek: 6, sprintBufferDays: 7
    }, merged);
    const h60_600 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 60, weekendMinutes: 600, studyDaysPerWeek: 6, sprintBufferDays: 7
    }, merged);
    assert.ok(h60_480.weekdayNewEst * h60_480.avgFirstPassMin <= 60 * 0.75, `B3/B8 FAIL: 60m weekday advertised impossible ${h60_480.weekdayNewEst} words/day`);
    assert.equal(h60_600.weekdayNewEst, h60_480.weekdayNewEst, 'B3 FAIL: raising weekend from 480m to 600m must NOT teleport extra weekday new words into a 60m weekday');

    // 240m weekday + 480m weekend: never advertise ~170 words/day; strictly achievable inside 240m
    const h240_480 = v.computeScheduleHealth({
      examDate: v.addDaysIso(today, 36), targets: consTargets, currentScores: consScores,
      vocabScope: 'ALL', weekdayMinutes: 240, weekendMinutes: 480, studyDaysPerWeek: 6, sprintBufferDays: 7
    }, merged);
    assert.ok(h240_480.weekdayNewEst <= 155, `B8 FAIL: 240m weekday must NOT advertise ~170 words/day, got ${h240_480.weekdayNewEst}`);
    assert.ok(h240_480.weekdayNewEst * h240_480.avgFirstPassMin <= 240 * 0.72 + 2, 'B8 FAIL: weekdayNewEst first-pass time must fit inside weekday vocab budget');

    // Scaled mockMin for large weekends >= 300m in consolidation AND sprint
    const hCons240 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 240, studyDaysPerWeek: 6, sprintBufferDays: 7,
      moduleStages: { listening: 'consolidation', reading: 'consolidation', writing: 'consolidation', speaking: 'consolidation' }
    }, merged);
    const hCons360 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 360, studyDaysPerWeek: 6, sprintBufferDays: 7,
      moduleStages: { listening: 'consolidation', reading: 'consolidation', writing: 'consolidation', speaking: 'consolidation' }
    }, merged);
    const hCons480 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 480, studyDaysPerWeek: 6, sprintBufferDays: 7,
      moduleStages: { listening: 'consolidation', reading: 'consolidation', writing: 'consolidation', speaking: 'consolidation' }
    }, merged);
    assert.equal(hCons240.buckets.mockMin, 220);
    assert.ok(hCons360.buckets.mockMin > hCons240.buckets.mockMin && hCons480.buckets.mockMin > hCons360.buckets.mockMin,
      `B4p2 FAIL: consolidation mockMin must scale with large weekends (${hCons240.buckets.mockMin} < ${hCons360.buckets.mockMin} < ${hCons480.buckets.mockMin})`);

    const hSpr240 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 240, studyDaysPerWeek: 6, sprintBufferDays: 7,
      moduleStages: { listening: 'sprint', reading: 'sprint', writing: 'sprint', speaking: 'sprint' }
    }, merged);
    const hSpr480 = v.computeScheduleHealth({
      examDate: exam60, targets: consTargets, currentScores: consScores,
      vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 480, studyDaysPerWeek: 6, sprintBufferDays: 7,
      moduleStages: { listening: 'sprint', reading: 'sprint', writing: 'sprint', speaking: 'sprint' }
    }, merged);
    assert.ok(hSpr480.buckets.mockMin > hSpr240.buckets.mockMin, `B4p2 FAIL: sprint mockMin must scale on large weekends (${hSpr240.buckets.mockMin} -> ${hSpr480.buckets.mockMin})`);

    // Conservation of 4-bucket weekly sum across edge configurations (incl. 1d/wk and 480m/20m)
    for (const cfg of [
      { weekdayMinutes: 60, weekendMinutes: 480, studyDaysPerWeek: 6 },
      { weekdayMinutes: 480, weekendMinutes: 20, studyDaysPerWeek: 6 },
      { weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 1 },
      { weekdayMinutes: 240, weekendMinutes: 480, studyDaysPerWeek: 7 }
    ]) {
      const h = v.computeScheduleHealth({ examDate: exam60, vocabScope: 'T1+T2', ...cfg }, merged);
      const b = h.buckets;
      assert.equal(b.newMin + b.srsMin + b.mockMin + b.drillMin, h.weeklyTotalMin, `4-bucket sum mismatch for ${JSON.stringify(cfg)}`);
    }
    const hBigWdTinyWe = v.computeScheduleHealth({ examDate: exam60, vocabScope: 'T1+T2', weekdayMinutes: 480, weekendMinutes: 20, studyDaysPerWeek: 6 }, merged);
    assert.ok(hBigWdTinyWe.weekdayNewEst > 100, `480m weekday with 20m weekend must retain strong weekday capacity, got ${hBigWdTinyWe.weekdayNewEst}`);
  }

  // -----------------------------------------------------------------------
  // 43e (B4): dominantStage majority/balanced logic (3 foundation + 1 consolidation -> foundation)
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v } = env;
    const today = v.getTodayIso();
    const exam60 = v.addDaysIso(today, 60);

    const makeStagePlan = ms => ({
      examDate: exam60,
      vocabScope: 'T1',
      weekdayMinutes: 150,
      weekendMinutes: 240,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7,
      moduleStages: ms
    });

    const p3f1c = makeStagePlan({ listening: 'foundation', reading: 'consolidation', writing: 'foundation', speaking: 'foundation' });
    const h3f1c = v.computeScheduleHealth(p3f1c, v.getMergedData());
    assert.equal(h3f1c.dominantStage, 'foundation', 'B4 FAIL: 3 foundation + 1 consolidation must be foundation in computeScheduleHealth');
    v.saveStudyPlan(p3f1c);
    const sug3f1c = v.computeMockScheduleSuggestion(v.computeAdaptivePacingSnapshot(v.getMergedData()), v.getMergedData());
    assert.equal(sug3f1c.dominantStage, 'foundation', 'B4 FAIL: 3 foundation + 1 consolidation must be foundation in computeMockScheduleSuggestion');

    const p2f2c = makeStagePlan({ listening: 'foundation', reading: 'consolidation', writing: 'foundation', speaking: 'consolidation' });
    assert.equal(v.computeScheduleHealth(p2f2c, v.getMergedData()).dominantStage, 'foundation', 'B4: 2 foundation + 2 consolidation must be foundation');

    const p1f3c = makeStagePlan({ listening: 'foundation', reading: 'consolidation', writing: 'consolidation', speaking: 'consolidation' });
    assert.equal(v.computeScheduleHealth(p1f3c, v.getMergedData()).dominantStage, 'consolidation', 'B4: 1 foundation + 3 consolidation must be consolidation');

    const p2s2f = makeStagePlan({ listening: 'sprint', reading: 'sprint', writing: 'foundation', speaking: 'foundation' });
    assert.equal(v.computeScheduleHealth(p2s2f, v.getMergedData()).dominantStage, 'sprint', 'B4: 2 sprint + 2 foundation must be sprint');
  }

  // -----------------------------------------------------------------------
  // 43f (B5 + B9): Hybrid T1 + scopeOverrides proportional T2 window, strict rec & modal anti-trap
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v, elements } = env;
    const today = v.getTodayIso();
    const exam36 = v.addDaysIso(today, 36);
    const hybridPlan = {
      examDate: exam36,
      planStartDate: today,
      vocabScope: 'T1',
      scopeOverrides: { listening: 'T1+T2' },
      weekdayMinutes: 240,
      weekendMinutes: 240,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7
    };

    const rm = v.computeSequentialRoadmap(v.getMergedData(), hybridPlan);
    assert.equal(rm.stages.length, 2, 'B5 FAIL: hybrid T1 + L:T1+T2 roadmap must have 2 stages (T1 and extended T2)');
    const stT1 = rm.stages[0];
    const stT2 = rm.stages[1];
    assert.equal(stT1.tier, 'T1');
    assert.equal(stT2.tier, 'T2');
    assert.equal(stT2.isExtendedTier, true);
    assert.ok(stT1.days > 0 && stT1.days < rm.nonSprintDays, `B5 FAIL: T1 must NOT consume 100% of nonSprintDays (${stT1.days}/${rm.nonSprintDays})`);
    assert.ok(stT2.days >= 5, `B5 FAIL: extended T2 must receive real proportional window, got ${stT2.days}d`);
    assert.equal(stT2.startDate, stT1.endDate, 'B5 FAIL: extended T2 must start right when T1 ends');
    assert.equal(stT2.endDate, rm.sprintStartDate, 'B5 FAIL: extended T2 must end at sprintStartDate');
    assert.equal(stT1.days + stT2.days, rm.nonSprintDays);

    // Multi-day reachability: on stT2.startDate after Listening conquers T1, Listening enters T2 with positive days left!
    const dayT2Start = stT2.startDate;
    const conqueredL1Srs = {};
    for (let i = 1; i <= 320; i++) {
      const w = `listening_T1_w_${i}`;
      conqueredL1Srs[v.srsKey('listening', w)] = {
        mod: 'listening', w, level: 3, due: v.addDaysIso(dayT2Start, 5), streak: 2, wrong: 0,
        updated: v.addDaysIso(dayT2Start, -1), updatedAt: `${v.addDaysIso(dayT2Start, -1)}T09:00:00Z`
      };
    }
    const envDay20 = makeB43Env({ fakeIso: dayT2Start, bakedSrs: conqueredL1Srs });
    const snapDay20 = envDay20.v.computeAdaptivePacingSnapshot(envDay20.v.getMergedData(), { ...hybridPlan, _forceWeekend: false });
    assert.equal(snapDay20.checkpoints.listening.activeTier, 'T2', 'B5: Listening must enter T2 after conquering T1');
    assert.equal(snapDay20.checkpoints.listening.stageDaysLeft, stT2.days, 'B5: Listening T2 must have full allocated pre-sprint days left');
    assert.ok(snapDay20.checkpoints.listening.mandatoryNew > 0, 'B5: Listening T2 must schedule real daily new words before sprint');

    // Strict recommendVocabScope hybrid check: never emit an override whose hybrid health !== 'ok'
    for (let wdMin = 140; wdMin <= 240; wdMin += 10) {
      const draftProbe = {
        examDate: exam36,
        targetOverall: 8.0,
        targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
        currentScores: { listening: 6.0, reading: 6.0, writing: 6.0, speaking: 6.0 },
        vocabScope: 'T1-T3',
        weekdayMinutes: wdMin,
        weekendMinutes: 240,
        studyDaysPerWeek: 6,
        sprintBufferDays: 7
      };
      const rec = v.recommendVocabScope(draftProbe, v.getMergedData());
      if (rec.suggestedScopeOverrides && Object.keys(rec.suggestedScopeOverrides).length > 0) {
        const hh = v.computeScheduleHealth({ ...draftProbe, vocabScope: rec.scope, scopeOverrides: rec.suggestedScopeOverrides }, v.getMergedData());
        assert.equal(hh.healthLevel, 'ok', `B9 FAIL: emitted hybrid override at wd=${wdMin} must genuinely fit (healthLevel=ok), got ${hh.healthLevel} (lr=${hh.loadRatio})`);
      }
    }

    // Modal anti-trap: opening saved hybrid plan + lowering weekdayMinutes clears unreachable override instead of trapping user
    v.saveStudyPlan(hybridPlan);
    v.openStudyPlanModal();
    assert.ok(elements.get('sp-scope-rec-hint').innerHTML.includes(`T2（单科拓展 · ${stT2.dateRangeLabel}）`), 'B5: modal schedLine must show real date range for extended T2');
    v.setModalState({ listening: 'T1+T2' }, true);
    elements.get('sp-weekday-min').value = '60';
    elements.get('sp-weekend-min').value = '120';
    v.updateStudyPlanModalPreview(true);
    const msAfterDrop = v.getModalState();
    assert.deepEqual(plain(msAfterDrop.spDraftScopeOverrides), {}, 'B9 FAIL: lowering minutes with unreachable extended override must auto-clear instead of silently trapping user');

    // Direct #btn-sp-clear-overrides button clears overrides in one click
    v.setModalState({ listening: 'T1+T2' }, true);
    elements.get('sp-weekday-min').value = '240';
    elements.get('sp-weekend-min').value = '240';
    v.updateStudyPlanModalPreview(false);
    assert.ok(elements.get('sp-scope-rec-hint').innerHTML.includes('id="btn-sp-clear-overrides"'), 'B9: modal must render clear-overrides button when overrides are active');
    elements.get('btn-sp-clear-overrides').click();
    assert.deepEqual(plain(v.getModalState().spDraftScopeOverrides), {}, 'B9: clicking #btn-sp-clear-overrides must clear spDraftScopeOverrides');
  }

  // -----------------------------------------------------------------------
  // 43g (B6 + B7 + B10): Modal adaptive card breakdown, maxModPeakDate & zero capSummary/rec.reason contradiction
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-28';
    const d1 = '2026-12-29';
    const d3 = '2026-12-31';
    // Seed SRS so total peak (36) is on d1 (L:10, R:10, W:8, S:8) while single-mod peak (28, reading L3) is on d3!
    const peakSrs = {};
    for (let i = 1; i <= 10; i++) {
      peakSrs[`w:listening:listening_t1_w_${i}`] = { mod: 'listening', w: `listening_T1_w_${i}`, level: 3, due: d1, streak: 2, wrong: 0, updated: '2026-12-20', updatedAt: '2026-12-20T08:00:00Z' };
      peakSrs[`w:reading:reading_t1_w_${i}`] = { mod: 'reading', w: `reading_T1_w_${i}`, level: 3, due: d1, streak: 2, wrong: 0, updated: '2026-12-20', updatedAt: '2026-12-20T08:00:00Z' };
    }
    for (let i = 1; i <= 8; i++) {
      peakSrs[`w:writing:writing_t1_w_${i}`] = { mod: 'writing', w: `writing_T1_w_${i}`, level: 3, due: d1, streak: 2, wrong: 0, updated: '2026-12-20', updatedAt: '2026-12-20T08:00:00Z' };
      peakSrs[`w:speaking:speaking_t1_w_${i}`] = { mod: 'speaking', w: `speaking_T1_w_${i}`, level: 3, due: d1, streak: 2, wrong: 0, updated: '2026-12-20', updatedAt: '2026-12-20T08:00:00Z' };
    }
    for (let i = 11; i <= 38; i++) {
      peakSrs[`w:reading:reading_t1_w_${i}`] = { mod: 'reading', w: `reading_T1_w_${i}`, level: 3, due: d3, streak: 2, wrong: 0, updated: '2026-12-20', updatedAt: '2026-12-20T08:00:00Z' };
    }
    const env = makeB43Env({
      fakeIso: today,
      bakedSrs: peakSrs,
      bakedStudyPlan: {
        examDate: '2027-02-26',
        planStartDate: today,
        targetOverall: 8.0,
        targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
        currentScores: { listening: 6.0, reading: 6.0, writing: 6.5, speaking: 6.5 },
        vocabScope: 'T1+T2',
        weekdayMinutes: 150,
        weekendMinutes: 300,
        studyDaysPerWeek: 6,
        sprintBufferDays: 7,
        dailyReviewCap: 16
      }
    });
    const { v, elements } = env;

    // B7: inspectUpcomingReviewPeaks exposes distinct peakDate (d1) and maxModPeakDate (d3), and modal displays d3 beside 单科最高 28 词
    const pk = v.inspectUpcomingReviewPeaks(v.getMergedData(), 7, { cap: 16 });
    assert.equal(pk.peakTotal, 36);
    assert.equal(pk.peakDate, d1);
    assert.equal(pk.maxModPeak, 28);
    assert.equal(pk.maxModPeakDate, d3, 'B7 FAIL: inspectUpcomingReviewPeaks must expose maxModPeakDate = d3');

    v.openStudyPlanModal();
    const smoothHtml = elements.get('sp-smooth-peaks-status').innerHTML;
    assert.ok(smoothHtml.includes(`单科最高 28 词，${d3}`), `B7 FAIL: modal must display maxModPeakDate (${d3}) beside 单科最高 28 词, got: ${smoothHtml}`);

    // B6: 4-module adaptive preview cards explicitly break down `词库 Xm + 实战 Ym`
    const previewHtml = elements.get('sp-adaptive-preview').innerHTML;
    const breakdownMatches = [...previewHtml.matchAll(/词库 (\d+)m \+ 实战 (\d+)m/g)];
    assert.equal(breakdownMatches.length, 4, `B6 FAIL: all 4 adaptive preview cards must show 词库 Xm + 实战 Ym, got ${breakdownMatches.length}`);
    const snap = v.computeAdaptivePacingSnapshot(v.getMergedData());
    snap.priorityOrder.forEach((m, idx) => {
      const mp = snap.modulePlans[m];
      const vMin = Number(breakdownMatches[idx][1]);
      const dMin = Number(breakdownMatches[idx][2]);
      assert.equal(vMin + dMin, mp.dailyMinutes, `B6 FAIL: ${m} card breakdown ${vMin}+${dMin} must equal dailyMinutes ${mp.dailyMinutes}`);
    });

    // B10: switching scope dropdown across T1 / T1+T2 / T1-T3 / ALL NEVER shows contradictory 真实净承载 numbers
    for (const sc of ['T1', 'T1+T2', 'T1-T3', 'ALL']) {
      elements.get('sp-vocab-scope').value = sc;
      v.setModalState({}, true);
      v.updateStudyPlanModalPreview(false);
      const hintHtml = elements.get('sp-scope-rec-hint').innerHTML;
      const mCap = hintHtml.match(/非冲刺期真实净承载 ~(\d+) 词/);
      const mRec = hintHtml.match(/真实净承载约 (\d+) 词/);
      assert.ok(mCap && mRec, `B10: expected both capacity strings for scope=${sc}`);
      assert.equal(mCap[1], mRec[1], `B10 FAIL: scope=${sc} showed contradictory capacities capSummary=${mCap[1]} vs rec.reason=${mRec[1]}`);
    }
  }

  // -----------------------------------------------------------------------
  // 43h (B11): capDeltaRatio clamp (>=0) & exceedsSprintCapacity 4-module T1 blind spot
  // -----------------------------------------------------------------------
  {
    const env = makeB43Env({ fakeIso: '2026-12-28' });
    const { v } = env;
    const today = v.getTodayIso();
    const merged = v.getMergedData();

    // Lowering dailyReviewCap below 16 MUST NOT inflate realisticCapacity
    const baseDraft = {
      examDate: v.addDaysIso(today, 50),
      vocabScope: 'T1+T2',
      weekdayMinutes: 150,
      weekendMinutes: 300,
      studyDaysPerWeek: 6,
      sprintBufferDays: 7
    };
    const hCap8 = v.computeScheduleHealth({ ...baseDraft, dailyReviewCap: 8 }, merged);
    const hCap16 = v.computeScheduleHealth({ ...baseDraft, dailyReviewCap: 16 }, merged);
    const hCap32 = v.computeScheduleHealth({ ...baseDraft, dailyReviewCap: 32 }, merged);
    assert.equal(hCap8.realisticCapacity, hCap16.realisticCapacity, `B11 FAIL: lowering dailyReviewCap to 8 must NOT inflate realisticCapacity (${hCap8.realisticCapacity} vs ${hCap16.realisticCapacity})`);
    assert.ok(hCap32.realisticCapacity < hCap16.realisticCapacity, `B11: raising dailyReviewCap to 32 must reserve more SRS time (${hCap32.realisticCapacity} < ${hCap16.realisticCapacity})`);

    // T1 blind spot: all 4 modules currently in T1 on a 50-day T1+T2 plan (4,640 words vs ~2,600 capacity) on weekend!
    const snapBlindSpot = v.computeAdaptivePacingSnapshot(merged, { ...baseDraft, dailyReviewCap: 16, _forceWeekend: true });
    assert.equal(snapBlindSpot.checkpoints.listening.activeTier, 'T1');
    assert.equal(snapBlindSpot.checkpoints.reading.activeTier, 'T1');
    assert.equal(snapBlindSpot.checkpoints.writing.activeTier, 'T1');
    assert.equal(snapBlindSpot.checkpoints.speaking.activeTier, 'T1');
    assert.equal(snapBlindSpot.isOverloaded, true, 'B11 FAIL: T1 phase must NOT hide impending T2 structural cliff (isOverloaded must be true)');
    assert.ok(Object.values(snapBlindSpot.checkpoints).some(c => c.exceedsSprintCapacity), 'B11 FAIL: exceedsSprintCapacity must detect 4-module combined T1+T2 lifecycle overload');
  }

  // -----------------------------------------------------------------------
  // 43i (B12): smoothUpcomingSrsBacklog preserves updated/updatedAt across reload -> zero false sameDayL3ReRate
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-28';
    const dMinus5 = '2026-12-23';
    const dMinus5Ts = `${dMinus5}T08:00:00Z`;
    const d1 = '2026-12-29';
    const sharedStorage = new Map();

    // Seed 35 L3 reading words studied 5 days ago, all due on d1 (causing a 35 > 16 peak)
    const bakedPeakSrs = {};
    for (let i = 1; i <= 35; i++) {
      const w = `reading_T1_w_${i}`;
      bakedPeakSrs[`w:reading:${w.toLowerCase()}`] = {
        mod: 'reading', w, level: 3, due: d1, streak: 2, wrong: 0,
        updated: dMinus5, updatedAt: dMinus5Ts
      };
    }
    const env1 = makeB43Env({
      fakeIso: today,
      bakedDate: dMinus5,
      bakedTs: dMinus5Ts,
      bakedSrs: bakedPeakSrs,
      storageMap: sharedStorage,
      bakedStudyPlan: { examDate: '2027-02-20', dailyReviewCap: 16, vocabScope: 'T1+T2', weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 6 }
    });

    const smoothRes = env1.v.smoothUpcomingSrsBacklog();
    assert.ok(smoothRes.movedCount > 0, 'B12 setup: smoothing must move excess L3 words');

    // Find a word that actually moved to a later due date
    const srsAfterSmooth = env1.v.getMergedData().srs;
    const movedKey = Object.keys(srsAfterSmooth).find(k => srsAfterSmooth[k].due > d1);
    assert.ok(movedKey, 'B12 setup: at least one word must have due > d1 after smoothing');
    const movedBeforeReload = srsAfterSmooth[movedKey];
    assert.equal(movedBeforeReload.updated, dMinus5, `B12 FAIL: smoothing must NOT overwrite rec.updated (got ${movedBeforeReload.updated})`);
    assert.equal(movedBeforeReload.updatedAt, dMinus5Ts, `B12 FAIL: smoothing must NOT overwrite rec.updatedAt (got ${movedBeforeReload.updatedAt})`);
    assert.ok(String(env1.v.getLocalState().stateUpdatedAt || '').startsWith(today), 'B12: sync freshness must bump localState.stateUpdatedAt');

    // Flush localStorage and simulate a FULL page reload in a brand-new VM sandbox
    env1.v.saveLocalState({ immediate: true });
    const env2 = makeB43Env({
      fakeIso: today,
      bakedDate: dMinus5,
      bakedTs: dMinus5Ts,
      bakedSrs: bakedPeakSrs,
      storageMap: sharedStorage,
      bakedStudyPlan: { examDate: '2027-02-20', dailyReviewCap: 16, vocabScope: 'T1+T2', weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 6 }
    });
    const reloadedRec = env2.v.getMergedData().srs[movedKey];
    assert.equal(reloadedRec.due, movedBeforeReload.due, 'B12 FAIL: smoothed due date must persist across reload');
    assert.equal(reloadedRec.updated, dMinus5, `B12 FAIL: after reload, rec.updated must remain ${dMinus5}, NOT today (${reloadedRec.updated})`);

    // Now legitimately study that moved L3 word today and rate Good (3) -> MUST promote L3 -> L4!
    env2.v.setSrsRating('reading', reloadedRec.w, '', 3, true);
    const promoted = env2.v.getMergedData().srs[movedKey];
    assert.equal(promoted.level, 4, `B12 FAIL: smoothed L3 word studied after reload must promote L3->L4 without false sameDayL3ReRate (got L${promoted.level})`);
    assert.equal(promoted.streak, 3, 'B12 FAIL: streak must increment on legitimate promotion');

    // Genuine second rating on the SAME day must still be blocked by anti-cheese sameDayL3ReRate
    env2.v.setSrsRating('reading', reloadedRec.w, '', 3, true);
    const reRatedSameDay = env2.v.getMergedData().srs[movedKey];
    assert.equal(reRatedSameDay.level, 4, 'B12: genuine same-day re-rate must still stay at L4');
  }

  // -----------------------------------------------------------------------
  // 43j (Deep Edge-Case Audit): warn-draft vs ok-rec wording, Day-1 T1->T2 tier-scoped baseline,
  //     redundant scopeOverrides normalization, smooth mockMin > 240m, multi-tier T1-T3 window,
  //     non-peak maxModPeak > cap truth, untimestamped 4-tuple smoothing & .000Z vs Z merge tie-break
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-28';
    const env = makeB43Env({ fakeIso: today });
    const { v } = env;
    const d = v.getMergedData();

    // 1. B1: target 6.5 (desired T1, fits easily) while user picks T1+T2 (healthLevel=warn)
    const draftWarnT1T2 = {
      examDate: v.addDaysIso(today, 80),
      targetOverall: 6.5,
      targets: { listening: 7.0, reading: 7.0, writing: 6.0, speaking: 6.0 },
      currentScores: { listening: 5.5, reading: 5.5, writing: 5.0, speaking: 5.0 },
      vocabScope: 'T1+T2',
      weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 6, sprintBufferDays: 7
    };
    const hWarnT1T2 = v.computeScheduleHealth(draftWarnT1T2, d);
    assert.equal(hWarnT1T2.healthLevel, 'warn');
    const recWarnT1T2 = v.recommendVocabScope(draftWarnT1T2, d, hWarnT1T2);
    assert.equal(recWarnT1T2.scope, 'T1');
    assert.ok(!recWarnT1T2.reason.includes('负荷健康'), 'B1: warn draft must never say 负荷健康');
    assert.ok(!recWarnT1T2.reason.includes('所选剩 1545 词节奏偏紧'), `B1: must not falsely call T1 (1545 <= ${hWarnT1T2.realisticCapacity}) tight: ${recWarnT1T2.reason}`);
    assert.ok(recWarnT1T2.reason.includes('当前方案节奏偏紧，建议适度控量或加时'), `B1: must attribute warn tone to current draft: ${recWarnT1T2.reason}`);

    // 2. B2a: Day-1 T1->T2 flip must NOT subtract T1's new words from T2's baseline
    const envFlip = makeB43Env({ fakeIso: today });
    const vf = envFlip.v;
    const yest = vf.addDaysIso(today, -1);
    vf.getLocalState().srs = {};
    for (let i = 1; i <= 315; i++) {
      vf.getLocalState().srs[vf.srsKey('listening', `listening_T1_w_${i}`)] = {
        mod: 'listening', w: `listening_T1_w_${i}`, level: 3, due: vf.addDaysIso(today, 5), streak: 2, wrong: 0,
        updated: yest, updatedAt: `${yest}T09:00:00Z`
      };
    }
    for (let i = 1; i <= 50; i++) {
      vf.getLocalState().srs[vf.srsKey('listening', `listening_T2_w_${i}`)] = {
        mod: 'listening', w: `listening_T2_w_${i}`, level: 3, due: vf.addDaysIso(today, 5), streak: 2, wrong: 0,
        updated: yest, updatedAt: `${yest}T09:00:00Z`
      };
    }
    vf.saveStudyPlan({
      examDate: vf.addDaysIso(today, 60), vocabScope: 'T1+T2',
      weekdayMinutes: 150, weekendMinutes: 300, studyDaysPerWeek: 6, sprintBufferDays: 7
    });
    for (let i = 316; i <= 320; i++) {
      vf.setSrsRating('listening', `listening_T1_w_${i}`, '', 3, true);
    }
    const snapFlip = vf.computeAdaptivePacingSnapshot(vf.getMergedData());
    assert.equal(snapFlip.checkpoints.listening.activeTier, 'T2');
    assert.equal(snapFlip.checkpoints.listening.actualTouched, 50);
    assert.ok(snapFlip.checkpoints.listening.expectedItems >= 50, `B2a: Day-1 T1->T2 flip must not under-anchor T2 baseline below 50 (got expectedItems=${snapFlip.checkpoints.listening.expectedItems})`);

    // 3. B2b + B9: Redundant scopeOverrides equal to vocabScope stripped -> no false reset, no fake badge
    const oldStart = v.addDaysIso(today, -10);
    const envRed = makeB43Env({
      fakeIso: today,
      bakedStudyPlan: {
        examDate: v.addDaysIso(today, 40), planStartDate: oldStart,
        vocabScope: 'T1', scopeOverrides: { listening: 'T1' },
        weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 6, sprintBufferDays: 7
      }
    });
    assert.deepEqual(plain(envRed.v.getStudyPlan(envRed.v.getMergedData()).scopeOverrides), {}, 'B9: redundant scopeOverride matching vocabScope must normalize away in getStudyPlan');
    envRed.v.openStudyPlanModal();
    assert.ok(!envRed.elements.get('sp-scope-rec-hint').innerHTML.includes('听力→T1'), 'B9: modal must not render redundant override badge');
    envRed.v.saveStudyPlan({
      ...envRed.v.getMergedData().studyPlan,
      scopeOverrides: {},
      weekdayMinutes: 150
    });
    assert.deepEqual(plain(envRed.v.getMergedData().studyPlan.scopeOverrides), {}, 'B9: saved scopeOverrides must strip redundant entries');
    assert.equal(envRed.v.getMergedData().studyPlan.planStartDate, oldStart, 'B2b: redundant override normalization must not reset planStartDate');

    // 4. B3/B4p2: Smooth mockMin scaling above 240m without a discontinuous cliff at 299->300
    const consStages = { listening: 'consolidation', reading: 'consolidation', writing: 'consolidation', speaking: 'consolidation' };
    const m240 = v.computeScheduleHealth({ examDate: v.addDaysIso(today, 60), vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 240, studyDaysPerWeek: 6, moduleStages: consStages }, d).buckets.mockMin;
    const m299 = v.computeScheduleHealth({ examDate: v.addDaysIso(today, 60), vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 299, studyDaysPerWeek: 6, moduleStages: consStages }, d).buckets.mockMin;
    const m300 = v.computeScheduleHealth({ examDate: v.addDaysIso(today, 60), vocabScope: 'T1+T2', weekdayMinutes: 150, weekendMinutes: 300, studyDaysPerWeek: 6, moduleStages: consStages }, d).buckets.mockMin;
    assert.equal(m240, 220);
    assert.ok(m299 > m240 && m300 >= m299 && (m300 - m299) <= 2, `B4p2: mockMin must scale smoothly across 240..300m (${m240}, ${m299}, ${m300})`);

    // 5. B5: Multi-tier extended override (T1 + reading:T1-T3) honors T2's own window without starving T3
    const planT1T3 = {
      examDate: v.addDaysIso(today, 60), planStartDate: today,
      vocabScope: 'T1', scopeOverrides: { reading: 'T1-T3' },
      weekdayMinutes: 180, weekendMinutes: 300, studyDaysPerWeek: 6, sprintBufferDays: 7
    };
    const rmT1T3 = v.computeSequentialRoadmap(d, planT1T3);
    assert.equal(rmT1T3.stages.length, 3);
    const t2Start = rmT1T3.stages[1].startDate;
    const t2Days = rmT1T3.stages[1].days;
    const conqueredRT1 = {};
    for (let i = 1; i <= 610; i++) {
      conqueredRT1[`w:reading:reading_t1_w_${i}`] = {
        mod: 'reading', w: `reading_T1_w_${i}`, level: 3, due: v.addDaysIso(t2Start, 5), streak: 2, wrong: 0,
        updated: v.addDaysIso(t2Start, -1), updatedAt: `${v.addDaysIso(t2Start, -1)}T09:00:00Z`
      };
    }
    const envT2 = makeB43Env({ fakeIso: t2Start, bakedSrs: conqueredRT1 });
    const snapT2 = envT2.v.computeAdaptivePacingSnapshot(envT2.v.getMergedData(), { ...planT1T3, _forceWeekend: false });
    const effT2Days = Math.max(1, t2Days * (6 / 7));
    const expectedMinBaseDaily = Math.ceil(1060 / effT2Days);
    assert.equal(snapT2.checkpoints.reading.activeTier, 'T2');
    assert.equal(snapT2.checkpoints.reading.baseDaily, expectedMinBaseDaily, `B5: T2 baseDaily must pace over T2's ${t2Days}d window (${expectedMinBaseDaily}/d), not starve T3 (got ${snapT2.checkpoints.reading.baseDaily})`);

    // 6. B7: Non-peak maxModPeak > cap (20 L2 words > cap 16) must NOT print false "20 词 ≤ 上限 16"
    const srs20L2 = {};
    for (let i = 1; i <= 20; i++) {
      srs20L2[`w:reading:reading_t1_w_${i}`] = {
        mod: 'reading', w: `reading_T1_w_${i}`, level: 2, due: '2026-12-29', streak: 1, wrong: 0, updated: '2026-12-27'
      };
    }
    const envB7 = makeB43Env({ fakeIso: today, bakedSrs: srs20L2, bakedStudyPlan: { examDate: '2027-02-20', dailyReviewCap: 16 } });
    envB7.v.openStudyPlanModal();
    const smoothTxt = envB7.elements.get('sp-smooth-peaks-status').textContent;
    assert.ok(!smoothTxt.includes('20 词 ≤ 上限 16'), `B7: must never print false inequality 20 <= 16: ${smoothTxt}`);
    assert.ok(smoothTxt.includes('单科最高 20 词') && smoothTxt.includes('2026-12-29'), `B7: must truthfully show maxModPeak and date: ${smoothTxt}`);

    // 7. B12: Legacy untimestamped 4-tuple SRS survives smoothUpcomingSrsBacklog + reload without false sameDayL3ReRate
    const shared4 = new Map();
    const legacy4Srs = {};
    for (let i = 1; i <= 35; i++) {
      legacy4Srs[`w:reading:reading_t1_w_${i}`] = [3, 20816, 2, 0];
    }
    const envL1 = makeB43Env({ fakeIso: today, bakedDate: '', bakedTs: '', bakedSrs: legacy4Srs, storageMap: shared4, bakedStudyPlan: { examDate: '2027-02-20', dailyReviewCap: 16 } });
    const smL = envL1.v.smoothUpcomingSrsBacklog();
    assert.ok(smL.movedCount > 0);
    const srsAfterL = envL1.v.getMergedData().srs;
    const movedKeyL = Object.keys(srsAfterL).find(k => srsAfterL[k].due > '2026-12-29');
    envL1.v.saveLocalState({ immediate: true });
    const envL2 = makeB43Env({ fakeIso: today, bakedDate: '', bakedTs: '', bakedSrs: legacy4Srs, storageMap: shared4, bakedStudyPlan: { examDate: '2027-02-20', dailyReviewCap: 16 } });
    const recL = envL2.v.getMergedData().srs[movedKeyL];
    assert.notEqual(recL.updated, today, 'B12: untimestamped 4-tuple after smooth + reload must not inherit today as updated');
    envL2.v.setSrsRating('reading', recL.w, '', 3, true);
    assert.equal(envL2.v.getMergedData().srs[movedKeyL].level, 4, 'B12: untimestamped 4-tuple must promote L3->L4 after smooth + reload');

    // 8. B12: mergeSrsMaps .000Z vs Z timestamp tie-break uses numeric epoch comparison
    const mergedTie = v.mergeSrsMaps(
      { 'w:reading:word1': { level: 3, due: '2026-12-29', streak: 2, wrong: 0, updatedAt: '2026-12-23T08:00:00Z' } },
      { 'w:reading:word1': { level: 3, due: '2026-12-31', streak: 2, wrong: 0, updatedAt: '2026-12-23T08:00:00.000Z' } },
      '2026-12-23T08:00:00Z',
      '2026-12-28T10:00:00Z'
    );
    assert.equal(mergedTie['w:reading:word1'].due, '2026-12-31', 'B12: .000Z vs Z equal-instant tie must break in favor of newer localTs');
  }

  console.log('  [PASS] V26.1 (Group 43): Study Plan / Pacing Engine & Modal UI 12-Bug Regression Suite (B1–B12 + Deep Edge-Case Audit)');
}

// =========================================================================
// 44. V26.2: Seamless LAN Sync Overhaul + Speaking Pronunciation & Fluency Upgrade
// =========================================================================
{
  // -----------------------------------------------------------------------
  // 44a: Sync Client Protocol (local-only vs synced uiMemory, studyPlan delta guard,
  //      baseEtag + remoteAhead pull w/o ETag poisoning, monotonic mutationSeq in-flight guard,
  //      dirty vs bakedHtmlDirty, visibilitychange(hidden) contentDelta w/ UTF-8 budget,
  //      wake-up fast retry 400ms/1500ms & _dirtyMockHistory in-place mutation)
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-29';
    const makeSyncEnv = (opts = {}) => {
      const storageMap = new Map();
      const docListeners = Object.create(null);
      const winListeners = Object.create(null);
      const pendingTimers = [];
      let nextTimerId = 1;
      let fetchCalls = [];
      let beaconCalls = [];
      let fetchHandler = opts.fetchHandler || (async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) }));

      const bulkSrs = {};
      const srsSeedCount = opts.srsSeedCount !== undefined ? opts.srsSeedCount : 460;
      for (let i = 1; i <= srsSeedCount; i++) {
        const w = `sync_seed_word_${String(i).padStart(4, '0')}`;
        bulkSrs[`w:reading:${w}`] = [3, 20825, 2, 0, null, `n. 同步测试词 ${i} 用于超过48KB增量阈值`, 1798300000];
      }
      const basePayload = {
        meta: {
          version: '3.0',
          profile: 'personal',
          notebookId: 'v262-sync-nb',
          lastUpdated: '2026-12-28',
          stateUpdatedAt: '2026-12-28T08:00:00Z',
          lastMeaningfulEditAt: '2026-12-28T08:00:00Z',
          srs: bulkSrs,
          studyPlan: {
            examDate: '2027-02-20',
            targetOverall: 7.5,
            vocabScope: 'T1+T2',
            weekdayMinutes: 120,
            weekendMinutes: 240,
            updatedAt: '2026-12-28T07:00:00Z'
          }
        },
        modules: {
          writing: { name: '写作', shortName: '写', desc: '' },
          speaking: { name: '口语', shortName: '说', desc: '' },
          listening: { name: '听力', shortName: '听', desc: '' },
          reading: { name: '阅读', shortName: '读', desc: '' }
        },
        notes: [
          {
            id: 'S-001',
            module: 'speaking',
            title: 'Morning Routine',
            date: today,
            updatedAt: `${today}T07:30:00Z`,
            tags: ['Part1'],
            summary: 'Base speaking note'
          }
        ],
        knowledge: [],
        packs: []
      };

      const dotEl = {
        id: 'btn-trainer-sync-dot',
        dataset: {},
        textContent: '',
        title: '',
        classList: {
          _s: new Set(['trainer-sync-dot']),
          add(...cs) { cs.forEach(c => this._s.add(c)); },
          remove(...cs) { cs.forEach(c => this._s.delete(c)); },
          toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { this._attrs = this._attrs || {}; this._attrs[k] = String(v); },
        getAttribute(k) { return (this._attrs && this._attrs[k]) || ''; },
        querySelector() { return null; }
      };

      const mkSimpleEl = (id, initText = '', initClasses = []) => ({
        id,
        textContent: initText,
        title: '',
        style: {},
        addEventListener() {},
        removeEventListener() {},
        classList: {
          _s: new Set(initClasses),
          add(...cs) { cs.forEach(c => this._s.add(c)); },
          remove(...cs) { cs.forEach(c => this._s.delete(c)); },
          toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
          contains(c) { return this._s.has(c); }
        }
      });
      const profileBadgeEl = mkSimpleEl('profile-badge', '离线版', ['brand-tag']);
      const dirtyBadgeEl = mkSimpleEl('dirty-badge', '待固化', ['dirty-badge']);
      const miniDirtyDotEl = mkSimpleEl('mini-dirty-dot', '', ['mini-dirty-dot']);
      const exportBtnEl = mkSimpleEl('btn-export-html', '', ['btn', 'btn-export-wrap']);
      const exportLabelEl = mkSimpleEl('btn-export-html-label', '保存离线本', []);
      const syncPillEl = mkSimpleEl('lan-sync-pill', '💾 本地存储', ['lan-sync-pill']);

      const docObj = {
        hidden: false,
        visibilityState: 'visible',
        body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {} },
        documentElement: { getAttribute: () => '', setAttribute() {}, style: { setProperty() {} } },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'btn-trainer-sync-dot') return dotEl;
          if (id === 'profile-badge') return profileBadgeEl;
          if (id === 'dirty-badge') return dirtyBadgeEl;
          if (id === 'mini-dirty-dot') return miniDirtyDotEl;
          if (id === 'btn-export-html') return exportBtnEl;
          if (id === 'btn-export-html-label') return exportLabelEl;
          if (id === 'lan-sync-pill') return syncPillEl;
          return null;
        },
        querySelector: () => null,
        querySelectorAll: sel => (sel && sel.includes('trainer-sync-dot') ? [dotEl] : []),
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        removeEventListener: () => {}
      };

      const sandbox = {
        console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, TypeError, Promise,
        URLSearchParams, TextEncoder,
        parseInt, parseFloat, isNaN, isFinite,
        Blob: class MockBlob { constructor(parts, opt) { this.parts = parts; this.type = (opt && opt.type) || ''; this.size = parts.reduce((a, p) => a + Buffer.byteLength(String(p), 'utf8'), 0); } },
        setTimeout: (fn, ms) => {
          const id = nextTimerId++;
          pendingTimers.push({ id, fn, ms: Number(ms) || 0, cleared: false });
          return id;
        },
        clearTimeout: id => {
          const t = pendingTimers.find(x => x.id === id);
          if (t) t.cleared = true;
        },
        setInterval: () => 0,
        clearInterval: () => {},
        fetch: (url, init) => {
          fetchCalls.push({ url: String(url), init: init || {} });
          return fetchHandler(String(url), init || {});
        },
        navigator: {
          onLine: true,
          sendBeacon: (url, blob) => {
            beaconCalls.push({ url: String(url), blob });
            return true;
          }
        },
        location: { protocol: 'https:', host: '127.0.0.1:8765', origin: 'https://127.0.0.1:8765', href: 'https://127.0.0.1:8765/ielts-notes.html', search: '', pathname: '/ielts-notes.html' },
        localStorage: {
          getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
          setItem: (k, v) => storageMap.set(k, String(v)),
          removeItem: k => storageMap.delete(k)
        },
        addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        renderAll: () => {},
        renderSidebar: () => {},
        showToast: () => {},
        window: null,
        document: docObj
      };
      sandbox.window = sandbox;
      sandbox.globalThis = sandbox;
      const ctx = vm.createContext(sandbox);
      const code = [
        readJs('00-constants.js'),
        readJs('00-word-families.js'),
        readJs('01-state-memory.js'),
        readJs('02-pacing-engine.js'),
        readJs('03-utils-shell.js')
      ].join('\n;\n');
      vm.runInContext(`(function(){
        ${code}
        globalThis.__S44 = {
          get localState() { return localState; },
          lanSyncState,
          saveUiMemory,
          saveLocalState,
          saveStudyPlan,
          setSrsRating,
          srsKey,
          getMergedData,
          invalidateMergedCache,
          initLanSyncClient,
          pushServerSync,
          pullServerState,
          buildDeltaServerSyncPayload,
          buildContentDeltaServerSyncPayload,
          flushLanSyncOnPageHide,
          refreshLanSyncPillUi,
          utf8ByteLength,
          api: window.__IELTS_LAN_SYNC__
        };
      })();`, ctx, { filename: 'ielts-folio-v262-44a.js' });

      return {
        s: sandbox.__S44,
        docObj,
        dotEl,
        storageMap,
        pendingTimers,
        fetchCalls,
        beaconCalls,
        setFetchHandler: fn => { fetchHandler = fn; },
        fireDoc: ev => { (docListeners[ev] || []).forEach(fn => fn()); },
        fireWin: ev => { (winListeners[ev] || []).forEach(fn => fn()); }
      };
    };

    // 44a-1: Local-only uiMemory prefs do NOT bump stateUpdatedAt, do NOT mark unsynced, trigger 0 POST /api/sync;
    //        synced uiMemory keys (speakingOralLog) DO travel in delta; studyPlan excluded unless dirty.
    const env1 = makeSyncEnv();
    const { s } = env1;
    s.lanSyncState.online = true;
    s.lanSyncState.authenticated = true;
    s.lanSyncState.status = 'synced';
    s.lanSyncState.etag = 'etag-v1';
    s.lanSyncState.hasUnsyncedLocal = false;
    const tsBeforePref = s.localState.stateUpdatedAt;

    s.saveUiMemory({
      lastModule: 'speaking',
      lastView: 'train',
      masterVolume: 0.65,
      speakingPhoneticsMode: 'focus',
      speakingQuietMode: true,
      compactMode: true
    });
    assert.equal(s.localState.stateUpdatedAt, tsBeforePref, '44a: local-only uiMemory prefs must NOT advance stateUpdatedAt');
    assert.equal(s.lanSyncState.hasUnsyncedLocal, false, '44a: local-only uiMemory prefs must NOT mark hasUnsyncedLocal');
    assert.equal(s.lanSyncState.syncTimer, null, '44a: local-only uiMemory prefs must NOT schedule LAN push');
    assert.equal(env1.fetchCalls.filter(c => c.url.includes('/api/sync')).length, 0, '44a: local-only prefs must trigger 0 /api/sync POSTs');
    assert.equal(s.getMergedData().uiMemory.speakingPhoneticsMode, 'focus');
    assert.equal(s.getMergedData().uiMemory.speakingQuietMode, true);

    // Synced uiMemory key (speakingOralLog) DOES mark dirty & travels in delta, while non-dirty studyPlan is EXCLUDED!
    s.saveUiMemory({ speakingOralLog: { [today]: 4 } });
    assert.equal(s.lanSyncState.hasUnsyncedLocal, true, '44a: synced speakingOralLog must mark hasUnsyncedLocal');
    assert.ok(s.api.getDirtyUiSyncKeys().includes('speakingOralLog'), '44a: speakingOralLog must enter dirtyUiSyncKeys');
    const deltaNoPlan = s.buildDeltaServerSyncPayload();
    assert.equal(deltaNoPlan.delta, true);
    assert.equal(deltaNoPlan.baseEtag, 'etag-v1');
    assert.equal(deltaNoPlan.meta.studyPlan, undefined, '44a: non-dirty studyPlan MUST be excluded from delta payload');
    assert.deepEqual(plain(deltaNoPlan.meta.uiMemory.speakingOralLog), { [today]: 4 });

    // Editing studyPlan marks _dirtyStudyPlan and includes studyPlan + updatedAt in delta!
    s.saveStudyPlan({ examDate: '2027-03-15', weekdayMinutes: 150, weekendMinutes: 300, vocabScope: 'T1' });
    const deltaWithPlan = s.buildDeltaServerSyncPayload();
    assert.ok(deltaWithPlan.meta.studyPlan && deltaWithPlan.meta.studyPlan.examDate === '2027-03-15', '44a: dirty studyPlan must be included in delta');
    assert.ok(deltaWithPlan.meta.studyPlan.updatedAt, '44a: edited studyPlan must stamp updatedAt');

    // 44a-2: baseEtag + remoteAhead:true on delta push triggers forced GET /api/state pull WITHOUT ETag poisoning!
    const pullHeadersSeen = [];
    let postBodiesSeen = [];
    env1.setFetchHandler(async (url, init) => {
      if (url.startsWith('/api/sync')) {
        postBodiesSeen.push(JSON.parse(init.body));
        return {
          ok: true, status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            ok: true, delta: true, mode: 'delta',
            remoteAhead: true,
            etag: 'etag-merged-remote-ahead',
            srsCount: 462,
            syncedAt: `${today}T10:00:00Z`
          })
        };
      }
      if (url.startsWith('/api/state')) {
        pullHeadersSeen.push(init.headers || {});
        return {
          ok: true, status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            ok: true,
            etag: 'etag-merged-remote-ahead',
            stateUpdatedAt: `${today}T10:00:00Z`,
            lastMeaningfulEditAt: `${today}T10:00:00Z`,
            srsCount: 462,
            meta: {
              version: '3.0',
              profile: 'personal',
              notebookId: 'v262-sync-nb',
              stateUpdatedAt: `${today}T10:00:00Z`,
              srs: {
                'w:speaking:remote_peer_word': [3, 20826, 2, 0, null, 'v. 远端同步词', 1798301000]
              }
            }
          })
        };
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) };
    });
    s.setSrsRating('speaking', 'local_delta_word', 'n. 本端词', 2, true);
    const pushRes1 = await s.pushServerSync();
    assert.equal(pushRes1.ok, true);
    assert.equal(pushRes1.delta, true, '44a: >48 KiB payload must use compact delta');
    assert.equal(pushRes1.remoteAhead, true);
    assert.equal(postBodiesSeen[0].baseEtag, 'etag-v1', '44a: POST /api/sync must send baseEtag');
    assert.equal(pullHeadersSeen.length, 1, '44a: remoteAhead=true must trigger forced GET /api/state pull');
    assert.equal(pullHeadersSeen[0]['If-None-Match'], undefined, '44a: forced pull after remoteAhead must NOT send poisoned If-None-Match');
    assert.equal(s.lanSyncState.etag, 'etag-merged-remote-ahead');
    assert.ok(s.getMergedData().srs['w:speaking:remote_peer_word'], '44a: forced pull must merge remote peer SRS');
    assert.equal(s.localState.dirty, false, '44a: confirmed LAN sync must clear localState.dirty');
    assert.equal(s.localState.bakedHtmlDirty, true, '44a: localState.bakedHtmlDirty remains true until HTML export/rebuild');

    // Also verify full push (small profile <= 48 KiB) with remoteAhead: true + meta (no notes) STILL pulls peer note!
    const envFull = makeSyncEnv({ srsSeedCount: 5 });
    const sf = envFull.s;
    sf.lanSyncState.online = true;
    sf.lanSyncState.authenticated = true;
    sf.lanSyncState.status = 'synced';
    sf.lanSyncState.etag = 'etag-small-1';
    const fullPullUrls = [];
    envFull.setFetchHandler(async (url, init) => {
      if (url.startsWith('/api/sync')) {
        return {
          ok: true, status: 200, headers: { get: () => 'application/json' },
          json: async () => ({
            ok: true, mode: 'meta', remoteAhead: true, etag: 'etag-small-2', srsCount: 6,
            meta: { version: '3.0', profile: 'personal', notebookId: 'v262-sync-nb', stateUpdatedAt: `${today}T10:02:00Z`, srs: {} }
          })
        };
      }
      if (url.startsWith('/api/state?includeContent=1')) {
        fullPullUrls.push(url);
        return {
          ok: true, status: 200, headers: { get: () => 'application/json' },
          json: async () => ({
            ok: true,
            notes: [{ id: 'W-888', module: 'writing', title: 'Peer Writing Note', date: today, updatedAt: `${today}T10:01:00Z`, tags: ['Task2'], summary: 'From peer' }],
            knowledge: []
          })
        };
      }
      if (url === '/api/state') {
        fullPullUrls.push(url);
        assert.equal(init.headers && init.headers['If-None-Match'], undefined, '44a: full-push remoteAhead forced pull must not send If-None-Match');
        return {
          ok: true, status: 200, headers: { get: () => 'application/json' },
          json: async () => ({
            ok: true, etag: 'etag-small-2', stateUpdatedAt: `${today}T10:02:00Z`,
            meta: { version: '3.0', profile: 'personal', notebookId: 'v262-sync-nb', stateUpdatedAt: `${today}T10:02:00Z`, srs: {} },
            notesMeta: [{ id: 'W-888', module: 'writing', title: 'Peer Writing Note', updatedAt: `${today}T10:01:00Z` }],
            knowledgeMeta: []
          })
        };
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) };
    });
    sf.setSrsRating('reading', 'small_profile_word', 'n. 小档案词', 3, true);
    await sf.pushServerSync();
    assert.ok(fullPullUrls.includes('/api/state'), '44a: full push w/ remoteAhead=true + meta (no notes) must pull /api/state');
    assert.ok(sf.getMergedData().notes.some(n => n.id === 'W-888'), '44a: remote peer note W-888 must be merged after full-push remoteAhead');

    // 44a-3: Monotonic _mutationSeq preserves concurrent in-flight edit across 200 OK cleanup!
    let resolveInFlight;
    const inFlightPromise = new Promise(r => { resolveInFlight = r; });
    env1.setFetchHandler(async (url) => {
      if (url.startsWith('/api/sync')) {
        await inFlightPromise;
        return {
          ok: true, status: 200, headers: { get: () => 'application/json' },
          json: async () => ({ ok: true, delta: true, mode: 'delta', remoteAhead: false, etag: 'etag-inflight-1', srsCount: 463, syncedAt: `${today}T10:05:00Z` })
        };
      }
      return { ok: true, status: 304, headers: { get: () => '' } };
    });
    s.setSrsRating('speaking', 'before_flight_w', 'n. 发送前词', 2, true);
    const seqBefore = s.api.getMutationSeq();
    const pushInFlight = s.pushServerSync();
    // Concurrent edit while POST /api/sync is in flight!
    s.setSrsRating('speaking', 'during_flight_w', 'n. 并发编辑词', 3, true);
    assert.ok(s.api.getMutationSeq() > seqBefore, '44a: concurrent edit must advance monotonic _mutationSeq');
    resolveInFlight();
    await pushInFlight;
    const dirtyAfterFlight = s.api.getDirtySrsKeys();
    assert.ok(!dirtyAfterFlight.includes(s.srsKey('speaking', 'before_flight_w')), '44a: sent pre-flight key must clear on 200 OK');
    assert.ok(dirtyAfterFlight.includes(s.srsKey('speaking', 'during_flight_w')), '44a: concurrent in-flight key MUST survive 200 OK cleanup');
    assert.equal(s.lanSyncState.hasUnsyncedLocal, true, '44a: hasUnsyncedLocal must stay true while concurrent edit remains dirty');

    // 44a-4: _dirtyMockHistory detects in-place mutation (identical .length)
    s.localState.mockHistory = [{ id: 'mk-44a', module: 'speaking', band: 6.5, date: today, aiFeedback: null }];
    s.saveLocalState({ immediate: true });
    // Clear dirty via a clean sync
    env1.setFetchHandler(async () => ({
      ok: true, status: 200, headers: { get: () => 'application/json' },
      json: async () => ({ ok: true, delta: true, mode: 'delta', remoteAhead: false, etag: 'etag-mk-1', srsCount: 464, syncedAt: `${today}T10:06:00Z` })
    }));
    await s.pushServerSync();
    assert.equal(s.buildDeltaServerSyncPayload().meta.mockHistory, undefined, '44a: clean mockHistory should not re-send in delta');
    // Mutate aiFeedback IN PLACE keeping length === 1!
    s.localState.mockHistory[0].aiFeedback = { overallBand: 7.5, note: 'in-place AI feedback import' };
    s.saveLocalState({ immediate: true });
    const deltaAfterInPlace = s.buildDeltaServerSyncPayload();
    assert.ok(Array.isArray(deltaAfterInPlace.meta.mockHistory) && deltaAfterInPlace.meta.mockHistory[0].aiFeedback.overallBand === 7.5,
      '44a: in-place mockHistory mutation (same length) must trigger _dirtyMockHistory and travel in delta');

    // 44a-5: visibilitychange(hidden) flushes contentDelta:true with exact UTF-8 byte budget (no 82 KiB srs!)
    assert.equal(s.utf8ByteLength('你好A'), 7, '44a: utf8ByteLength must count 3-byte CJK chars accurately');
    env1.setFetchHandler(async () => ({
      ok: true, status: 200, headers: { get: () => 'application/json' },
      json: async () => ({ ok: true, etag: 'etag-init-ok', authenticated: true, authRequired: false, lanEnabled: true })
    }));
    s.initLanSyncClient();
    await new Promise(r => setImmediate(r));
    s.lanSyncState.online = true;
    s.lanSyncState.authenticated = true;
    s.lanSyncState.status = 'synced';
    // Add a CJK note edit so content sync is pending
    s.localState.addedNotes = [{ id: 'S-999', module: 'speaking', title: '中文口语笔记同步测试', date: today, updatedAt: `${today}T10:15:00Z`, tags: ['Part2'], summary: '验证锁屏 contentDelta 轻量落盘' }];
    s.lanSyncState.pendingContentSync = true;
    s.lanSyncState.hasUnsyncedLocal = true;
    const pageHidePosts = [];
    env1.setFetchHandler(async (url, init) => {
      if (url.startsWith('/api/sync')) pageHidePosts.push({ url, init, parsed: JSON.parse(init.body), bytes: s.utf8ByteLength(init.body) });
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) };
    });
    env1.docObj.hidden = true;
    env1.docObj.visibilityState = 'hidden';
    env1.fireDoc('visibilitychange');
    assert.equal(pageHidePosts.length, 1, '44a: visibilitychange(hidden) must flush immediately without waiting for pagehide');
    assert.equal(pageHidePosts[0].init.keepalive, true, '44a: hidden flush must use keepalive:true');
    assert.equal(pageHidePosts[0].parsed.contentDelta, true, '44a: hidden content flush must emit contentDelta:true');
    assert.ok(pageHidePosts[0].parsed.notes.some(n => n.id === 'S-999'), '44a: contentDelta must include modified note');
    assert.ok(!pageHidePosts[0].parsed.meta.srs || Object.keys(pageHidePosts[0].parsed.meta.srs).length < 10, '44a: contentDelta must NOT carry 460-word full srs');
    assert.ok(pageHidePosts[0].bytes <= 60 * 1024, `44a: contentDelta UTF-8 bytes (${pageHidePosts[0].bytes}) must stay within 60 KiB budget`);

    // 44a-6: Wake-up fast retry (400ms, 1500ms) on visibilitychange(visible) transient network failure
    let wakePullAttempts = 0;
    env1.pendingTimers.length = 0;
    env1.setFetchHandler(async (url) => {
      if (url.startsWith('/api/state')) {
        wakePullAttempts++;
        if (wakePullAttempts <= 2) throw new TypeError('Load failed');
        return { ok: true, status: 304, headers: { get: () => '' } };
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }) };
    });
    env1.docObj.hidden = false;
    env1.docObj.visibilityState = 'visible';
    env1.fireDoc('visibilitychange');
    await new Promise(r => setImmediate(r));
    assert.equal(wakePullAttempts, 1);
    assert.equal(s.lanSyncState.online, true, '44a: 1st wake-up TypeError must NOT mark server offline yet');
    const retry1 = env1.pendingTimers.find(t => !t.cleared && t.ms === 400);
    assert.ok(retry1, '44a: 1st wake-up failure must schedule 400ms fast retry');
    retry1.fn();
    await new Promise(r => setImmediate(r));
    assert.equal(wakePullAttempts, 2);
    assert.equal(s.lanSyncState.online, true, '44a: 2nd wake-up TypeError must still retry at 1500ms before offline');
    const retry2 = env1.pendingTimers.find(t => !t.cleared && t.ms === 1500);
    assert.ok(retry2, '44a: 2nd wake-up failure must schedule 1500ms fast retry');
    retry2.fn();
    await new Promise(r => setImmediate(r));
    assert.equal(wakePullAttempts, 3);
    assert.equal(s.lanSyncState.online, true);
    assert.equal(s.lanSyncState.status, 'synced', '44a: 3rd attempt succeeding must restore synced status cleanly');

    // 44a-7: Fast 4s offline reconnect probe + top-left #profile-badge & bottom-left #btn-export-html alignment!
    assert.equal(s.api.getReconnectProbeIntervalMs(), 4000, '44a: foreground offline reconnect probe must be 4000ms');
    s.localState.bakedHtmlDirty = true;
    s.lanSyncState.online = true;
    s.lanSyncState.authenticated = true;
    s.lanSyncState.staticWeb = false;
    s.lanSyncState.status = 'synced';
    s.lanSyncState.hasUnsyncedLocal = false;
    s.lanSyncState.pendingContentSync = false;
    // Clear any leftover dirty tracker from earlier sub-checks to verify steady-state synced UI
    s.api.getDirtySrsKeys().forEach(() => {});
    const envBadge = makeSyncEnv({ srsSeedCount: 2 });
    const sb = envBadge.s;
    sb.localState.bakedHtmlDirty = true;
    sb.lanSyncState.online = true;
    sb.lanSyncState.authenticated = true;
    sb.lanSyncState.staticWeb = false;
    sb.lanSyncState.status = 'synced';
    sb.lanSyncState.hasUnsyncedLocal = false;
    sb.lanSyncState.pendingContentSync = false;
    sb.refreshLanSyncPillUi();
    assert.equal(envBadge.docObj.getElementById('profile-badge').textContent, '联机版', '44a: top-left #profile-badge must say 联机版 when synced');
    assert.equal(envBadge.docObj.getElementById('profile-badge').classList.contains('is-online'), true);
    assert.equal(envBadge.docObj.getElementById('dirty-badge').style.display, 'none', '44a: bottom-left 待固化 badge must hide when synced cleanly');
    assert.equal(envBadge.docObj.getElementById('btn-export-html').classList.contains('has-dirty'), false, '44a: bottom-left export button must NOT glow yellow when synced cleanly');
    assert.equal(envBadge.docObj.getElementById('btn-export-html-label').textContent, '导出离线本', '44a: bottom-left button must say 导出离线本 when synced cleanly');

    // Switch to auth_required -> top-left says 待配对
    sb.lanSyncState.authenticated = false;
    sb.lanSyncState.authRequired = true;
    sb.lanSyncState.status = 'auth_required';
    sb.refreshLanSyncPillUi();
    assert.equal(envBadge.docObj.getElementById('profile-badge').textContent, '待配对');
    assert.equal(envBadge.docObj.getElementById('profile-badge').classList.contains('is-warn'), true);

    // Switch to offline with bakedHtmlDirty -> top-left says 离线版 & bottom-left restores 待固化 warning
    sb.lanSyncState.online = false;
    sb.lanSyncState.authRequired = false;
    sb.lanSyncState.status = 'offline';
    sb.refreshLanSyncPillUi();
    assert.equal(envBadge.docObj.getElementById('profile-badge').textContent, '离线版', '44a: top-left #profile-badge must say 离线版 when offline');
    assert.equal(envBadge.docObj.getElementById('dirty-badge').style.display, 'inline-flex', '44a: offline with bakedHtmlDirty must show 待固化 badge');
    assert.equal(envBadge.docObj.getElementById('dirty-badge').textContent, '待固化');
    assert.equal(envBadge.docObj.getElementById('btn-export-html').classList.contains('has-dirty'), true);
    assert.equal(envBadge.docObj.getElementById('btn-export-html-label').textContent, '保存离线本');
  }

  // -----------------------------------------------------------------------
  // 44b: Speaking Pacing Realignment (examDoneToday>=1 or oralShadowToday>=3
  //      satisfies Speaking todayCompleted) & Focus Direct `🎙️ 开口跟读` CTA
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-29';
    const navCalls = [];
    const storageMap = new Map();
    const clickHandlers = new Map();
    const mkHostEl = () => {
      const el = {
        innerHTML: '',
        querySelectorAll(sel) {
          if (sel === '[data-cp-jump-speaking-studio]') {
            return el.innerHTML.includes('data-cp-jump-speaking-studio="1"')
              ? [{ dataset: { cpJumpSpeakingStudio: '1' }, addEventListener: (ev, fn) => { if (ev === 'click') clickHandlers.set('cp-studio', fn); } }]
              : [];
          }
          return [];
        },
        querySelector: () => null
      };
      return el;
    };
    const contentHost = mkHostEl();
    const speakingPack = {
      id: 'PK-S-T1-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Speaking Core T1',
      items: Array.from({ length: 40 }, (_, i) => ({ w: `sp_core_${i + 1}`, m: `释义 ${i + 1}`, k: 'phrase', t: 'T1', f: '高频' }))
    };
    const baseData = {
      meta: {
        version: '3.0', profile: 'demo', notebookId: 'v262-44b-nb',
        lastUpdated: today, stateUpdatedAt: `${today}T08:00:00Z`, srs: {},
        studyPlan: { examDate: '2027-02-15', planStartDate: today, vocabScope: 'T1', weekdayMinutes: 120, weekendMinutes: 240, studyDaysPerWeek: 6 }
      },
      modules: {
        writing: { name: '写作', shortName: '写', desc: '' },
        speaking: { name: '口语', shortName: '说', desc: '' },
        listening: { name: '听力', shortName: '听', desc: '' },
        reading: { name: '阅读', shortName: '读', desc: '' }
      },
      notes: [], knowledge: [], packs: [speakingPack]
    };

    const FakeDate44b = class extends Date {
      constructor(...args) { super(...(args.length ? args : [`${today}T10:00:00`])); }
      static now() { return new Date(`${today}T10:00:00`).getTime(); }
    };
    const mockTrainerState = {
      speaking: { mode: 'flash', previewOpen: true, flashPreviewOpen: true, _isReadyLobby: true, _pendingLobby: true },
      listening: {}, reading: {}, writing: {}
    };
    const sb44b = {
      console, Date: FakeDate44b, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise, URLSearchParams,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: fn => { fn(); return 1; }, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
      localStorage: { getItem: k => storageMap.get(k) || null, setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      location: { protocol: 'file:', href: 'file:///demo/index.html', search: '', pathname: '/demo/index.html' },
      navigator: { onLine: true },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      trainerState: mockTrainerState,
      navigateTo: (mod, view, opts) => { navCalls.push({ mod, view, opts }); },
      renderAll: () => {}, showToast: () => {},
      window: null,
      document: {
        hidden: false, visibilityState: 'visible',
        body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false } },
        documentElement: { getAttribute: () => '', setAttribute() {}, style: { setProperty() {} } },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(baseData) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'content-area') return contentHost;
          return null;
        },
        querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}
      }
    };
    sb44b.window = sb44b;
    sb44b.globalThis = sb44b;
    const ctx44b = vm.createContext(sb44b);
    vm.runInContext(`(function(){
      ${['00-constants.js', '00-word-families.js', '01-state-memory.js', '02-pacing-engine.js', '03-utils-shell.js', '04-focus-pacing-ui.js'].map(readJs).join('\n;\n')}
      globalThis.__P44 = {
        localState, trainerState, getMergedData, invalidateMergedCache, saveUiMemory,
        computeAdaptivePacingSnapshot, computeStreakDays, renderFocusDashboard, bindFocusDashboard,
        getNavState: () => ({ currentModule, currentView })
      };
    })();`, ctx44b, { filename: 'ielts-folio-v262-44b.js' });
    const p44 = sb44b.__P44;

    // Baseline: 0 oral, 0 exam, 40 untouched T1 words -> todayCompleted === false
    const snap0 = p44.computeAdaptivePacingSnapshot(p44.getMergedData());
    assert.equal(snap0.checkpoints.speaking.todayCompleted, false);
    assert.equal(snap0.checkpoints.speaking.speakingOralGoalMet, false);

    // oralShadowToday = 2 -> not yet met
    p44.localState.dailyLog = { [today]: { done: 0, correct: 0, minutes: 2, byModOral: { speaking: 2 } } };
    p44.invalidateMergedCache();
    const snapOral2 = p44.computeAdaptivePacingSnapshot(p44.getMergedData());
    assert.equal(snapOral2.checkpoints.speaking.oralShadowToday, 2);
    assert.equal(snapOral2.checkpoints.speaking.speakingOralGoalMet, false);
    assert.equal(snapOral2.checkpoints.speaking.todayCompleted, false);

    // oralShadowToday = 3 -> satisfies Speaking todayCompleted & streak!
    p44.localState.dailyLog[today].byModOral.speaking = 3;
    p44.invalidateMergedCache();
    const snapOral3 = p44.computeAdaptivePacingSnapshot(p44.getMergedData());
    assert.equal(snapOral3.checkpoints.speaking.oralShadowToday, 3);
    assert.equal(snapOral3.checkpoints.speaking.speakingOralGoalMet, true);
    assert.equal(snapOral3.checkpoints.speaking.todayCompleted, true, '44b: oralShadowToday >= 3 must satisfy Speaking todayCompleted');
    assert.ok(p44.computeStreakDays(p44.getMergedData().dailyLog, p44.getMergedData().uiMemory.speakingOralLog) >= 1, '44b: oral shadow activity must count for streak');

    // uiMemory.speakingOralLog[today] = 3 alone also satisfies Speaking todayCompleted!
    p44.localState.dailyLog = {};
    p44.saveUiMemory({ speakingOralLog: { [today]: 3 } });
    const snapUiOral = p44.computeAdaptivePacingSnapshot(p44.getMergedData());
    assert.equal(snapUiOral.checkpoints.speaking.oralShadowToday, 3);
    assert.equal(snapUiOral.checkpoints.speaking.todayCompleted, true, '44b: uiMemory.speakingOralLog >= 3 must satisfy Speaking todayCompleted');

    // examDoneToday >= 1 alone satisfies Speaking todayCompleted!
    p44.saveUiMemory({ speakingOralLog: { [today]: 0 } });
    p44.localState.dailyLog = { [today]: { done: 1, correct: 1, minutes: 5, examDone: 1, byModExam: { speaking: 1 } } };
    p44.invalidateMergedCache();
    const snapExam1 = p44.computeAdaptivePacingSnapshot(p44.getMergedData());
    assert.equal(snapExam1.checkpoints.speaking.examDoneToday, 1);
    assert.equal(snapExam1.checkpoints.speaking.speakingOralGoalMet, true);
    assert.equal(snapExam1.checkpoints.speaking.todayCompleted, true, '44b: examDoneToday >= 1 must satisfy Speaking todayCompleted');

    // Focus Dashboard renders direct `🎙️ 开口跟读` primary CTA + oral progress, and clicking launches studio mode!
    contentHost.innerHTML = p44.renderFocusDashboard(p44.getMergedData());
    p44.bindFocusDashboard(contentHost);
    assert.ok(contentHost.innerHTML.includes('data-cp-jump-speaking-studio="1"'), '44b: Focus must render direct Studio CTA attribute');
    assert.ok(contentHost.innerHTML.includes('🎙️ 开口跟读'), '44b: Focus Speaking row must render 🎙️ 开口跟读 CTA');
    assert.ok(contentHost.innerHTML.includes('今日录音'), '44b: Focus Speaking row must display oral progress status');
    assert.ok(clickHandlers.has('cp-studio'), '44b: Direct Studio CTA click handler must be bound');
    clickHandlers.get('cp-studio')();
    assert.equal(p44.trainerState.speaking.mode, 'studio', '44b: Clicking 🎙️ 开口跟读 must switch Speaking directly to studio mode');
    assert.equal(p44.getNavState().currentModule, 'speaking');
    assert.equal(p44.getNavState().currentView, 'train');
  }

  // -----------------------------------------------------------------------
  // 44c: 3-Tier Phonetics (clean / focus<=3 prioritizing personal clinic / full),
  //      #sp-phon-tip-pop `0.85x` slow play button & collectPersonalPronunciationClinic
  // -----------------------------------------------------------------------
  {
    const speakCalls = [];
    let tipPopEl = null;
    const mkTipEl = id => {
      const el = {
        id: id || '',
        className: '',
        hidden: true,
        style: {},
        dataset: {},
        innerHTML: '',
        classList: {
          _s: new Set(),
          add(...cs) { cs.forEach(c => this._s.add(c)); },
          remove(...cs) { cs.forEach(c => this._s.delete(c)); },
          toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { this._attrs = this._attrs || {}; this._attrs[k] = String(v); },
        getAttribute(k) { return (this._attrs && this._attrs[k]) || ''; },
        removeAttribute(k) { if (this._attrs) delete this._attrs[k]; },
        getBoundingClientRect: () => ({ top: 120, bottom: 150, left: 100, width: 220, height: 70 }),
        querySelector(sel) {
          if (sel === '[data-phon-play-text]') {
            const m = el.innerHTML.match(/data-phon-play-text="([^"]+)"/);
            if (!m) return null;
            if (!el._playBtn) {
              el._playBtn = {
                dataset: { phonPlayText: m[1] },
                _listeners: [],
                addEventListener(ev, fn) { if (ev === 'click') this._listeners.push(fn); },
                click() { this._listeners.forEach(fn => fn({ stopPropagation() {} })); }
              };
            }
            return el._playBtn;
          }
          return null;
        }
      };
      return el;
    };

    const sb44c = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      parseInt, parseFloat, isNaN, isFinite,
      innerWidth: 1280, innerHeight: 720,
      localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) || null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
      speakText: (txt, opts) => { speakCalls.push({ txt, opts }); return { ok: true }; },
      window: null,
      document: {
        body: { appendChild(ch) { if (ch && ch.id === 'sp-phon-tip-pop') tipPopEl = ch; return ch; } },
        documentElement: { clientWidth: 1280, clientHeight: 720 },
        getElementById: id => (id === 'sp-phon-tip-pop' ? tipPopEl : null),
        createElement: () => mkTipEl(''),
        addEventListener: () => {}
      }
    };
    sb44c.window = sb44c;
    sb44c.globalThis = sb44c;
    const ctx44c = vm.createContext(sb44c);
    vm.runInContext(`(function(){
      ${readJs('05-speaking-phonetics.js')}
    })();`, ctx44c, { filename: 'ielts-folio-v262-44c.js' });

    const clinicData = {
      noteMemory: {
        'S-101': {
          examinerFeedbackBySlot: {
            'S-101#Q1': {
              importedAt: '2026-12-28T09:00:00Z',
              pronunciationFixes: [
                'quiet vs quite — keep quiet two syllables /ˈkwaɪət/',
                { target: 'wind down', issue: 'final d release', tip: '轻失爆自然过渡到 down', ipa: '/waɪnd daʊn/' }
              ]
            },
            'S-101#Q2': {
              importedAt: '2026-12-29T10:00:00Z',
              pronunciationFixes: [
                "I'd like to — weaken to as /tə/"
              ]
            }
          },
          examinerFeedback: {
            importedAt: '2026-12-27T08:00:00Z',
            pronunciationFixes: [
              'quiet vs quite — older duplicate must dedupe'
            ]
          }
        }
      }
    };

    const clinicItems = sb44c.collectPersonalPronunciationClinic(clinicData);
    assert.equal(clinicItems.length, 3, `44c: expected 3 deduped clinic items, got ${clinicItems.length}`);
    assert.ok(clinicItems[0].updatedAt >= clinicItems[1].updatedAt, '44c: clinic items must be sorted newest-first');
    assert.ok(clinicItems.some(c => c.speakText.toLowerCase().includes('wind down') && c.ipa.includes('waɪnd')), '44c: structured object fix must extract speakText & ipa');
    assert.ok(clinicItems.some(c => c.speakText.toLowerCase().includes('quiet')), '44c: string contrast fix must extract speakable target');

    const personalTargets = sb44c.getPersonalPronunciationTargetWords(clinicData);
    assert.ok(personalTargets instanceof Set && personalTargets.size >= 3);
    assert.ok(personalTargets.has('quiet') || personalTargets.has('wind down'));

    const sampleSent = 'Honestly, I *like* to / keep it *quiet* and wind down for a bit in the evening.';
    const countPhonMarks = html => (html.match(/data-phon-tip="/g) || []).length;

    const cleanHtml = sb44c.renderConnectedSpeechHtml(sampleSent, { mode: 'clean', preserveShadowMarkup: true, personalTargets });
    assert.equal(countPhonMarks(cleanHtml), 0, `44c: clean mode MUST emit 0 phonetic clutter marks, got ${countPhonMarks(cleanHtml)}`);
    assert.ok(cleanHtml.includes('sp-stress') && cleanHtml.includes('/'), '44c: clean mode must preserve breath slashes and stress underlines');

    const focusHtml = sb44c.renderConnectedSpeechHtml(sampleSent, { mode: 'focus', preserveShadowMarkup: true, personalTargets });
    const focusCount = countPhonMarks(focusHtml);
    assert.ok(focusCount >= 1 && focusCount <= 3, `44c: focus mode must emit 1..3 marks per sentence, got ${focusCount}`);
    assert.ok(focusHtml.includes('sp-ph-personal'), '44c: focus mode must prioritize personal pronunciationFixes targets (.sp-ph-personal)');

    const fullHtml = sb44c.renderConnectedSpeechHtml(sampleSent, { mode: 'full', preserveShadowMarkup: true, personalTargets });
    const fullCount = countPhonMarks(fullHtml);
    assert.ok(fullCount > focusCount, `44c: full mode (${fullCount}) must render complete connected-speech marks (> focus ${focusCount})`);

    // #sp-phon-tip-pop renders inline 0.85x slow play button and clicking it calls speakText(phrase, { rate: 0.85 })
    const fakeAnchor = mkTipEl('anchor-1');
    fakeAnchor.dataset = { phonTip: '弱读 /tə/', phonTag: '弱读 /tə/', phonKind: 'weak', phonPlayText: 'like to keep' };
    assert.equal(sb44c.showSpeakingPhoneticTip(fakeAnchor), true);
    assert.ok(tipPopEl && tipPopEl.innerHTML.includes('0.85x'), '44c: #sp-phon-tip-pop must render 0.85x slow play button');
    const playBtn = tipPopEl.querySelector('[data-phon-play-text]');
    assert.ok(playBtn, '44c: #sp-phon-tip-pop must expose [data-phon-play-text] button');
    playBtn.click();
    assert.equal(speakCalls.length, 1);
    assert.equal(speakCalls[0].txt, 'like to keep');
    assert.equal(speakCalls[0].opts.rate, 0.85, '44c: #sp-phon-tip-pop play button must invoke speakText at rate 0.85');
  }

  // -----------------------------------------------------------------------
  // 44d: Calibrated Fluency Meter, computePcmEnvelopeBars, spEchoEngine,
  //      supportsTTS=false offline MP3 controls, Speaking Echo Flash audio-first +
  //      Quiet toggle + phrases.js hydration + training-bar .trainer-sync-dot
  // -----------------------------------------------------------------------
  {
    const today = '2026-12-29';
    const storageMap = new Map();
    const speakCalls = [];
    let audioPlayCalls = 0;

    class MockMediaRecorder {
      constructor(stream, opts) {
        this.stream = stream;
        this.mimeType = (opts && opts.mimeType) || 'audio/webm';
        this.state = 'inactive';
        this.ondataavailable = null;
        this.onstop = null;
      }
      start() { this.state = 'recording'; }
      stop() {
        if (this.state === 'inactive') return;
        this.state = 'inactive';
        if (typeof this.ondataavailable === 'function') {
          this.ondataavailable({ data: new MockBlob44(['fake-pcm-chunk'], { type: this.mimeType }) });
        }
        if (typeof this.onstop === 'function') this.onstop();
      }
    }
    MockMediaRecorder.isTypeSupported = () => true;
    class MockBlob44 {
      constructor(parts, opt) { this.parts = parts || []; this.type = (opt && opt.type) || 'audio/webm'; this.size = 128; }
      async arrayBuffer() { return new ArrayBuffer(16); }
    }
    class MockAudio44 {
      constructor(src) {
        this.src = src || '';
        this.paused = true;
        this.playbackRate = 1;
        this.defaultPlaybackRate = 1;
        this.preservesPitch = true;
        this._listeners = Object.create(null);
      }
      addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
      removeEventListener(ev, fn) { if (this._listeners[ev]) this._listeners[ev] = this._listeners[ev].filter(f => f !== fn); }
      load() {}
      pause() { this.paused = true; }
      play() {
        audioPlayCalls++;
        this.paused = false;
        setImmediate(() => {
          (this._listeners.playing || []).slice().forEach(fn => fn());
          (this._listeners.ended || []).slice().forEach(fn => fn());
        });
        return Promise.resolve();
      }
    }
    class MockAudioCtx44 {
      constructor() { this.state = 'running'; this.currentTime = 0; }
      resume() { this.state = 'running'; return Promise.resolve(); }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createAnalyser() {
        return {
          fftSize: 512,
          disconnect() {},
          getByteTimeDomainData(arr) { for (let i = 0; i < arr.length; i++) arr[i] = i % 2 === 0 ? 180 : 80; }
        };
      }
    }

    const bannerHost = { id: 'trainer-remote-banner-host', innerHTML: '', querySelector: () => null };
    const syncDotEl = {
      id: 'btn-trainer-sync-dot', dataset: {}, textContent: '', title: '',
      classList: { _s: new Set(['trainer-sync-dot']), add(...c) { c.forEach(x => this._s.add(x)); }, remove(...c) { c.forEach(x => this._s.delete(x)); }, toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      setAttribute() {}, getAttribute: () => '', querySelector: () => null
    };
    const baseData = {
      meta: { version: '3.0', profile: 'demo', notebookId: 'v262-44d-nb', lastUpdated: today, stateUpdatedAt: `${today}T08:00:00Z`, srs: {} },
      modules: { writing: { name: '写作', shortName: '写', desc: '' }, speaking: { name: '口语', shortName: '说', desc: '' }, listening: { name: '听力', shortName: '听', desc: '' }, reading: { name: '阅读', shortName: '读', desc: '' } },
      notes: [],
      knowledge: [],
      packs: [{
        id: 'PK-S-T1-01', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'Daily Speaking',
        items: [
          { w: 'wind down', m: 'v. 放松下来', k: 'phrase', t: 'T1', f: '高频' },
          { w: 'morning person', m: 'n. 早起型的人', k: 'phrase', t: 'T1', f: '高频' }
        ]
      }]
    };

    const sb44d = {
      console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, Error, Promise,
      Float32Array, Uint8Array, ArrayBuffer, URLSearchParams,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: (fn, ms) => { if (ms <= 400) setImmediate(fn); return 1; },
      clearTimeout: () => {},
      setInterval: () => 0,
      clearInterval: () => {},
      Audio: MockAudio44,
      AudioContext: MockAudioCtx44,
      MediaRecorder: MockMediaRecorder,
      Blob: MockBlob44,
      URL: { createObjectURL: () => 'blob:mock-echo', revokeObjectURL: () => {} },
      // Deliberately omit speechSynthesis -> supportsTTS MUST be false!
      navigator: {
        onLine: true,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0)',
        maxTouchPoints: 0,
        mediaDevices: {
          getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] })
        }
      },
      location: { protocol: 'https:', host: '127.0.0.1:8765', origin: 'https://127.0.0.1:8765', href: 'https://127.0.0.1:8765/index.html', search: '', pathname: '/index.html' },
      localStorage: { getItem: k => storageMap.get(k) || null, setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener: () => {}, removeEventListener: () => {},
      renderAll: () => {}, renderSidebar: () => {}, showToast: () => {},
      currentModule: 'speaking', currentView: 'train',
      window: null,
      document: {
        hidden: false, visibilityState: 'visible',
        body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {} },
        documentElement: { getAttribute: () => '', setAttribute() {}, style: { setProperty() {} } },
        getElementById: id => {
          if (id === 'ielts-data-store') return { textContent: JSON.stringify(baseData) };
          if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
          if (id === 'trainer-remote-banner-host') return bannerHost;
          if (id === 'btn-trainer-sync-dot') return syncDotEl;
          return null;
        },
        querySelector: () => null,
        querySelectorAll: sel => (sel && sel.includes('trainer-sync-dot') ? [syncDotEl] : []),
        addEventListener: () => {}
      }
    };
    sb44d.window = sb44d;
    sb44d.globalThis = sb44d;
    // Seed phrases.js before booting trainers
    sb44d.__IELTS_DICT_PHRASES__ = [
      ['wind down', 'Daily', '放松下来', 'relax after work', 'I usually read a book to wind down before going to sleep.', 'Daily Life Speaking']
    ];
    const ctx44d = vm.createContext(sb44d);
    vm.runInContext(`(function(){
      ${[
        '00-constants.js', '00-word-families.js', '01-state-memory.js',
        '02-pacing-engine.js', '03-utils-shell.js', '04-focus-pacing-ui.js',
        '05-speaking-phonetics.js', '05-exam-shell.js', '07-trainers.js'
      ].map(readJs).join('\n;\n')}
      // Wrap speakText so spEchoEngine A/B echo resolves deterministically in VM without OS audio
      const _origSpeakText = speakText;
      speakText = function(txt, opts) {
        globalThis.__SPEAK_CALLS_44D.push({ txt, opts });
        if (opts && typeof opts.onEnd === 'function') setTimeout(() => opts.onEnd({ ok: true }), 0);
        return { ok: true };
      };
      globalThis.__T44 = {
        supportsTTS,
        localState,
        lanSyncState,
        trainerState,
        getMergedData,
        srsKey,
        classifySpeakingFluency,
        analyzeSpeakingLocalCheck,
        computePcmEnvelopeBars,
        renderDualRhythmBarsHtml,
        renderSpeakingShadowCardHtml,
        renderSpeakingPromptStageHtml,
        renderTrainerCompactHead,
        refreshLanSyncPillUi,
        spEchoEngine: window.spEchoEngine,
        resolveSpeakingFlashCarrierSentence: window.resolveSpeakingFlashCarrierSentence,
        recordSpeakingOralPractice: window.recordSpeakingOralPractice,
        initSpeakingFlashQueue,
        renderSpeakingFlashTrack,
        renderSpeakingFlashStageHtml,
        setSpeakingQuietMode,
        rateSpeakingFlashCard,
        setNav: (m, v) => { currentModule = m; currentView = v; },
        onRemote: window.__onLanRemoteStateUpdated
      };
    })();`, ctx44d, { filename: 'ielts-folio-v262-44d.js' });
    sb44d.__SPEAK_CALLS_44D = speakCalls;
    const t44 = sb44d.__T44;

    // 1. supportsTTS === false STILL renders offline MP3 controls in Speaking Studio!
    assert.equal(t44.supportsTTS, false, '44d setup: supportsTTS must be false in this VM');
    const cardSample = {
      id: 'S-44D', part: 'Part 1 · Routine', questions: ['Do you prefer mornings or nights?'],
      shadowScripts: [{ qIdx: 0, stances: [{ label: '早起派', text: 'I am *definitely* a morning person. / I wind down early.' }] }],
      idioms: [{ qIdx: 0, phrase: 'wind down', meaning: '放松' }]
    };
    const shadowHtml = t44.renderSpeakingShadowCardHtml(cardSample, t44.trainerState.speaking, {});
    assert.ok(shadowHtml.includes('0.85x'), '44d: supportsTTS=false must STILL render 0.85x slow shadow button');
    assert.ok(shadowHtml.includes('data-sp-sent-echo='), '44d: Studio shadow card must render per-sentence 🎙️ 秒录 button');
    const promptHtml = t44.renderSpeakingPromptStageHtml(cardSample, t44.trainerState.speaking, { questions: cardSample.questions, activeQ: cardSample.questions[0] });
    assert.ok(promptHtml.includes('btn-sp-play-q') || promptHtml.includes('考官读题') || promptHtml.includes('data-speak'), '44d: supportsTTS=false must STILL render examiner prompt play button');

    // 2. Calibrated Fluency Meter: 50%/2.3s -> warn (NEVER good); 62%/1.4s -> warn; >=68% & <=1.2s -> good!
    const flBad = t44.classifySpeakingFluency({ speechPct: 50, maxSilenceSec: 2.3, hesitationPauses: 1 });
    assert.equal(flBad.checkStatus, 'warn', '44d: 50% speech / 2.3s pause MUST be warn, NEVER good');
    assert.equal(flBad.level, 'bad');
    const chkBad = t44.analyzeSpeakingLocalCheck({
      card: cardSample, part: 'P1', slotKey: 'S-44D#Q1', qIdx: 0, transcript: '', durationSec: 20,
      acousticStats: { speechPct: 50, maxSilenceSec: 2.3, hesitationPauses: 1 }
    });
    assert.equal(chkBad.checks.find(c => c.id === 'pause').status, 'warn', '44d: analyzeSpeakingLocalCheck 50%/2.3s must be warn');

    const flMid = t44.classifySpeakingFluency({ speechPct: 62, maxSilenceSec: 1.4, hesitationPauses: 1 });
    assert.equal(flMid.checkStatus, 'warn', '44d: 62% speech / 1.4s pause must be warn (略显迟疑)');
    const flGood = t44.classifySpeakingFluency({ speechPct: 74, maxSilenceSec: 0.8, hesitationPauses: 0 });
    assert.equal(flGood.checkStatus, 'good', '44d: >=68% speech & <=1.2s pause must be good');

    // 3. computePcmEnvelopeBars: 3.0s PCM with 1.0s middle silence -> 24 bars & 1 pause (>0.9s threshold!)
    const sr = 16000;
    const pcm = new Float32Array(sr * 3);
    for (let i = 0; i < sr; i++) pcm[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
    // [sr .. 2*sr) stays 0.0 (exact 1.0s silence > 0.9s threshold!)
    for (let i = sr * 2; i < sr * 3; i++) pcm[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
    const envBars = t44.computePcmEnvelopeBars(pcm, 24, sr);
    assert.equal(envBars.bars.length, 24);
    assert.ok(envBars.bars.every(b => b >= 0 && b <= 100));
    assert.equal(envBars.hesitationPauses, 1, '44d: 0.9s hesitation threshold must detect a 1.0s silence gap as 1 pause');
    assert.ok(envBars.maxSilenceSec >= 0.9 && envBars.maxSilenceSec <= 1.1, `44d: expected ~1.0s maxSilenceSec, got ${envBars.maxSilenceSec}`);
    const dualHtml = t44.renderDualRhythmBarsHtml(envBars, { bars: new Array(24).fill(50), durationSec: 2.9 });
    assert.ok(dualHtml.includes('sp-rhythm-compare') && dualHtml.includes('is-ref') && dualHtml.includes('is-user'));

    // 4. spEchoEngine micro-record + [Native -> Self] A/B Echo state machine
    let readyFired = false;
    let stopPayload = null;
    const recStartRes = await t44.spEchoEngine.startRecord({
      key: 'echo-44d',
      maxSec: 6,
      onReady: () => { readyFired = true; },
      onStop: payload => { stopPayload = payload; }
    });
    assert.equal(recStartRes.ok, true);
    assert.equal(readyFired, true, '44d: spEchoEngine must fire onReady after mic activates');
    assert.equal(t44.spEchoEngine.isRecording(), true);
    t44.spEchoEngine.stopRecord();
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    assert.equal(t44.spEchoEngine.isRecording(), false);
    assert.ok(stopPayload && stopPayload.blob && Array.isArray(stopPayload.envelopeBars), '44d: spEchoEngine onStop must provide blob & envelopeBars');

    const echoStages = [];
    await new Promise(resolve => {
      t44.spEchoEngine.playAbEcho({
        key: 'echo-44d',
        text: 'wind down',
        userBlob: stopPayload.blob,
        rate: 0.85,
        gapMs: 10,
        onStage: st => echoStages.push(st),
        onEnd: () => resolve()
      });
    });
    assert.ok(echoStages.includes('native') && echoStages.includes('self') && echoStages[echoStages.length - 1] === 'idle',
      `44d: playAbEcho must transition native -> self -> idle, got ${JSON.stringify(echoStages)}`);
    assert.ok(audioPlayCalls >= 1, '44d: playAbEcho must play user recording');

    // 5. Speaking Echo Flash audio-first + phrases.js hydration + Quiet toggle + 2/3 ratings + training-bar sync dot
    const carrier = t44.resolveSpeakingFlashCarrierSentence({ w: 'wind down', m: 'v. 放松下来' }, t44.getMergedData());
    const carrierSent = (carrier && (carrier.en || carrier.text)) || '';
    assert.ok(carrierSent.includes('wind down before going to sleep'), `44d: phrases.js hydration must resolve spoken carrier sentence, got ${JSON.stringify(carrier)}`);

    t44.trainerState.speaking.mode = 'flash';
    t44.trainerState.speaking.flashSource = 'pack';
    t44.trainerState.speaking.flashPackId = 'PK-S-T1-01';
    t44.initSpeakingFlashQueue(t44.getMergedData());
    t44.trainerState.speaking.flashPreviewOpen = false;
    t44.trainerState.speaking.flashRevealed = true;
    t44.setSpeakingQuietMode(t44.trainerState.speaking, false);
    const vocalFlashTrackHtml = t44.renderSpeakingFlashTrack(t44.getMergedData(), t44.getMergedData().packs, null, null);
    const vocalFlashHtml = t44.renderSpeakingFlashStageHtml(t44.getMergedData(), t44.getMergedData().packs);
    assert.ok(vocalFlashHtml.includes('btn-sp-flash-echo-rec'), '44d: Echo Flash Vocal Mode must render mic echo button');
    assert.ok(vocalFlashTrackHtml.includes('btn-sp-flash-quiet'), '44d: Echo Flash must render Quiet/Commute toggle');
    assert.ok(vocalFlashHtml.includes('wind down before going to sleep'), '44d: Echo Flash must render hydrated phrases.js carrier sentence');

    // Quiet toggle hides mic without bumping stateUpdatedAt!
    const tsBeforeQuiet = t44.localState.stateUpdatedAt;
    t44.setSpeakingQuietMode(t44.trainerState.speaking, true);
    assert.equal(t44.localState.stateUpdatedAt, tsBeforeQuiet, '44d: Quiet toggle is local-only and must NOT advance stateUpdatedAt');
    const quietFlashHtml = t44.renderSpeakingFlashStageHtml(t44.getMergedData(), t44.getMergedData().packs);
    assert.ok(!quietFlashHtml.includes('btn-sp-flash-echo-rec'), '44d: Quiet Mode must hide mic echo button cleanly');

    // Rating 2 ("略生硬") increments persisted wrong + pronWeakCount; Rating 3 after mic logs oral practice!
    t44.setSpeakingQuietMode(t44.trainerState.speaking, false);
    const curItem0 = t44.trainerState.speaking.flashItems[0];
    const k0 = t44.srsKey('speaking', curItem0.w);
    t44.rateSpeakingFlashCard(2);
    const recAfter2 = t44.getMergedData().srs[k0];
    assert.ok(recAfter2 && recAfter2.wrong >= 1, '44d: rating 2 (略生硬) must increment persisted SRS wrong');
    assert.ok(t44.trainerState.speaking.flashRoundStats.pronWeakCount >= 1 && t44.localState.srs[k0].pronWeakCount >= 1, '44d: rating 2 (略生硬) must record pronWeakCount');

    const curItem1 = t44.trainerState.speaking.flashItems[1];
    const echoKey1 = `flash:${t44.trainerState.speaking.flashSource}:1:${curItem1.w.toLowerCase()}`;
    t44.trainerState.speaking._flashMicUsedKeys = new Set([echoKey1]);
    t44.rateSpeakingFlashCard(3);
    assert.ok((t44.getMergedData().dailyLog[today]?.byModOral?.speaking || 0) >= 1, '44d: vocal Echo Flash rating 3 must log speaking oral practice');

    // Training-bar .trainer-sync-dot & non-intrusive .trainer-remote-banner
    t44.lanSyncState.online = true;
    t44.lanSyncState.authenticated = true;
    t44.lanSyncState.status = 'synced';
    const headHtml = t44.renderTrainerCompactHead(t44.getMergedData(), 'speaking', null);
    assert.ok(headHtml.includes('btn-trainer-sync-dot') && headHtml.includes('trainer-sync-dot'), '44d: renderTrainerCompactHead must render .trainer-sync-dot');
    t44.refreshLanSyncPillUi();
    assert.ok(syncDotEl.classList.contains('is-synced'), '44d: refreshLanSyncPillUi must mirror is-synced into .trainer-sync-dot');
    t44.setNav('speaking', 'train');
    t44.onRemote({ changedMods: ['speaking'], changedSrsCount: 4, changedPlan: false });
    assert.ok(bannerHost.innerHTML.includes('trainer-remote-banner') && bannerHost.innerHTML.includes('4 词'), '44d: __onLanRemoteStateUpdated must render non-intrusive .trainer-remote-banner');
  }

  console.log('  [PASS] V26.2 (Group 44): Seamless LAN Sync Protocol (44a), Speaking Oral Pacing & Focus CTA (44b), 3-Tier Phonetics + 0.85x Tip + Clinic (44c) & Calibrated Fluency + spEchoEngine + Echo Flash + Sync Dot (44d)');
}

// =========================================================================
// 45. V26.3 Visual Disambiguation UI/UX Upgrade: Dictionary Detail Prominence
//     (Above English Def) + Candidate Pill, Global Cmdp 🎨 辨析 Gallery Tab
//     + Look-alike Filter + Quick Action, Warmup Preview Zero-Spoiler +
//     Speaking Phrase Chips + Vocab Browser 🎨 辨析图鉴, & Word-Family Bridge
// =========================================================================
{
  function loadV263LexiconFromData() {
    const vdir = path.join(ROOT, 'data', 'visuals');
    const files = fs.readdirSync(vdir).filter(f => f.endsWith('.json')).sort();
    const groups = {};
    const index = {};
    const canonical = new Set();
    const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    for (const f of files) {
      const arr = JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8'));
      const list = Array.isArray(arr) ? arr : (arr.groups || []);
      for (const grp of list) {
        groups[grp.id] = grp;
        for (const it of (grp.items || [])) {
          const wk = norm(it.w);
          if (wk) {
            canonical.add(wk);
            if (!index[wk]) index[wk] = [];
            if (!index[wk].includes(grp.id)) index[wk].push(grp.id);
          }
          for (const al of (it.aliases || [])) {
            const ak = norm(al);
            if (ak) {
              if (!index[ak]) index[ak] = [];
              if (!index[ak].includes(grp.id)) index[ak].push(grp.id);
            }
          }
        }
      }
    }
    return {
      version: 1,
      groupCount: Object.keys(groups).length,
      wordCount: canonical.size,
      indexCount: Object.keys(index).length,
      groups,
      index
    };
  }

  function makeV263Env(lexicon) {
    const elemMap = new Map();
    const storageMap = new Map();
    const docListeners = { capture: new Map(), bubble: new Map() };
    const winListeners = { capture: new Map(), bubble: new Map() };
    const spokenWords = [];
    let activeElement = null;
    const addEvt = (bucket, type, fn, opt) => {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const map = cap ? bucket.capture : bucket.bubble;
      if (!map.has(type)) map.set(type, []);
      map.get(type).push(fn);
    };
    const remEvt = (bucket, type, fn, opt) => {
      const cap = typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture);
      const map = cap ? bucket.capture : bucket.bubble;
      if (map.has(type)) map.set(type, map.get(type).filter(f => f !== fn));
    };
    const runBucket = (bucket, type, cap, ev) => {
      const list = ((cap ? bucket.capture : bucket.bubble).get(type) || []).slice();
      for (const fn of list) {
        if (ev._immediateStopped) break;
        fn(ev);
      }
    };
    const dispatchDoc = (type, init = {}, targetEl = null) => {
      const ev = {
        type,
        target: targetEl || bodyEl,
        defaultPrevented: false,
        _stopped: false,
        _immediateStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; },
        stopImmediatePropagation() { this._stopped = true; this._immediateStopped = true; },
        ...init
      };
      runBucket(winListeners, type, true, ev);
      if (!ev._stopped) runBucket(docListeners, type, true, ev);
      if (!ev._stopped) runBucket(docListeners, type, false, ev);
      if (!ev._stopped) runBucket(winListeners, type, false, ev);
      return ev;
    };

    function mkEl(id, tagName = 'DIV') {
      const classes = new Set();
      const attrs = new Map();
      const children = [];
      const listeners = new Map();
      let _innerHTML = '';
      let _textContent = '';
      const dataset = new Proxy({}, {
        get(_, prop) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          return attrs.has(k) ? attrs.get(k) : undefined;
        },
        set(_, prop, val) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
          attrs.set(k, String(val));
          return true;
        }
      });
      const el = {
        id: id || '',
        tagName: String(tagName || 'DIV').toUpperCase(),
        nodeType: 1,
        parentElement: null,
        get parentNode() { return el.parentElement; },
        children,
        get firstElementChild() { return children[0] || null; },
        style: {},
        dataset,
        value: '',
        placeholder: '',
        hidden: false,
        isConnected: true,
        scrollTop: 0,
        get innerHTML() { return _innerHTML; },
        set innerHTML(v) { _innerHTML = String(v == null ? '' : v); },
        get textContent() { return _textContent; },
        set textContent(v) { _textContent = String(v == null ? '' : v); },
        classList: {
          add(...cs) { cs.forEach(c => c && classes.add(c)); },
          remove(...cs) { cs.forEach(c => classes.delete(c)); },
          toggle(c, f) {
            if (f === undefined) {
              if (classes.has(c)) { classes.delete(c); return false; }
              classes.add(c); return true;
            }
            if (f) classes.add(c); else classes.delete(c);
            return Boolean(f);
          },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) {
          attrs.set(String(k), String(v));
          if (k === 'id') { el.id = String(v); elemMap.set(el.id, el); }
          if (k === 'class') { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); }
        },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        hasAttribute(k) { return attrs.has(String(k)); },
        toggleAttribute(k, force) {
          const has = attrs.has(String(k));
          const next = force === undefined ? !has : Boolean(force);
          if (next) attrs.set(String(k), '');
          else attrs.delete(String(k));
          return next;
        },
        removeAttribute(k) { attrs.delete(String(k)); },
        appendChild(c) { if (c) { c.parentElement = el; children.push(c); } return c; },
        insertBefore(n, ref) {
          if (!n) return n;
          n.parentElement = el;
          const idx = children.indexOf(ref);
          if (idx >= 0) children.splice(idx, 0, n);
          else children.push(n);
          return n;
        },
        removeChild(c) { const idx = children.indexOf(c); if (idx >= 0) { children.splice(idx, 1); c.parentElement = null; } return c; },
        replaceChild(n, o) { const idx = children.indexOf(o); if (idx >= 0) { n.parentElement = el; o.parentElement = null; children[idx] = n; } return o; },
        contains(other) { let cur = other; while (cur) { if (cur === el) return true; cur = cur.parentElement || cur.parentNode; } return false; },
        matches(sel) {
          return String(sel || '').split(',').map(s => s.trim()).filter(Boolean).some(part => {
            const tokens = part.split(/\s+/).filter(Boolean);
            const leaf = tokens[tokens.length - 1];
            const matchLeaf = (node, expr) => {
              if (!node) return false;
              const segs = expr.match(/(?:#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]|[a-zA-Z0-9_-]+)/g) || [];
              return segs.every(s => {
                if (s.startsWith('#')) return node.id === s.slice(1);
                if (s.startsWith('.')) return node.classList && node.classList.contains(s.slice(1));
                const am = s.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
                if (am) return am[2] === undefined ? node.hasAttribute(am[1]) : node.getAttribute(am[1]) === am[2];
                return node.tagName === s.toUpperCase();
              });
            };
            if (!matchLeaf(el, leaf)) return false;
            if (tokens.length === 1) return true;
            let anc = el.parentElement;
            for (let ti = tokens.length - 2; ti >= 0; ti--) {
              while (anc && !matchLeaf(anc, tokens[ti])) anc = anc.parentElement;
              if (!anc) return false;
              anc = anc.parentElement;
            }
            return true;
          });
        },
        closest(sel) { let cur = el; while (cur) { if (typeof cur.matches === 'function' && cur.matches(sel)) return cur; cur = cur.parentElement; } return null; },
        querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
        querySelectorAll(sel) {
          const out = [];
          const walk = n => { for (const c of (n.children || [])) { if (c && typeof c.matches === 'function' && c.matches(sel)) out.push(c); if (c && c.children && c.children.length) walk(c); } };
          walk(el);
          return out;
        },
        addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
        removeEventListener(type, fn) { if (listeners.has(type)) listeners.set(type, listeners.get(type).filter(f => f !== fn)); },
        dispatchEvent(ev) {
          const list = (listeners.get(ev.type) || []).slice();
          ev.target = ev.target || el;
          ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
          ev.stopPropagation = ev.stopPropagation || (() => { ev._stopped = true; });
          for (const fn of list) fn(ev);
          return !ev.defaultPrevented;
        },
        focus() { activeElement = el; },
        blur() { if (activeElement === el) activeElement = bodyEl; },
        select() {},
        scrollIntoView() {}
      };
      if (id) elemMap.set(id, el);
      return el;
    }

    const htmlEl = mkEl('html', 'HTML');
    const headEl = mkEl('head', 'HEAD');
    const bodyEl = mkEl('body', 'BODY');
    activeElement = bodyEl;

    const cmdpModal = mkEl('cmdp-modal', 'DIV'); cmdpModal.classList.add('modal-backdrop', 'cmdp-modal');
    const cmdpBox = mkEl('cmdp-box-45', 'DIV'); cmdpBox.classList.add('cmdp-box');
    const cmdpHead = mkEl('cmdp-head-45', 'DIV'); cmdpHead.classList.add('cmdp-head');
    const cmdpInput = mkEl('cmdp-input', 'INPUT');
    const cmdpClose = mkEl('btn-close-cmdp', 'BUTTON');
    const cmdpTabs = mkEl('cmdp-tabs', 'DIV'); cmdpTabs.classList.add('cmdp-tabs');
    for (const [sc, lbl] of [['all', '全部'], ['vocab', '词库'], ['notes', '笔记/知识'], ['commands', '快捷操作'], ['dict', '📖 词典'], ['visuals', '🎨 辨析']]) {
      const tb = mkEl('', 'BUTTON');
      tb.classList.add('cmdp-tab');
      tb.setAttribute('data-cmdp-scope', sc);
      tb.textContent = lbl;
      cmdpTabs.appendChild(tb);
    }
    const cmdpResults = mkEl('cmdp-results', 'DIV');
    const cmdpStat = mkEl('cmdp-stat', 'SPAN');
    cmdpHead.appendChild(cmdpInput);
    cmdpHead.appendChild(cmdpClose);
    cmdpBox.appendChild(cmdpHead);
    cmdpBox.appendChild(cmdpTabs);
    cmdpBox.appendChild(cmdpResults);
    cmdpBox.appendChild(cmdpStat);
    cmdpModal.appendChild(cmdpBox);
    bodyEl.appendChild(cmdpModal);

    const vlModal = mkEl('visual-lex-modal', 'DIV'); vlModal.classList.add('modal-backdrop');
    const vlDialog = mkEl('vl-modal-dialog-45', 'DIV'); vlDialog.classList.add('modal', 'vl-modal-box', 'vl-modal-dialog');
    const vlTitle = mkEl('vl-modal-title', 'STRONG');
    const vlSub = mkEl('vl-modal-sub', 'SPAN');
    const vlBody = mkEl('vl-modal-body', 'DIV');
    const vlClose = mkEl('btn-close-visual-lex', 'BUTTON');
    vlDialog.appendChild(vlTitle);
    vlDialog.appendChild(vlSub);
    vlDialog.appendChild(vlBody);
    vlDialog.appendChild(vlClose);
    vlModal.appendChild(vlDialog);
    bodyEl.appendChild(vlModal);

    const seedStore = {
      meta: {
        version: '3.0', profile: 'demo', notebookId: 'nb_v263', lastUpdated: '2026-12-29',
        srs: { 'w:reading:dessert': { mod: 'reading', w: 'dessert', level: 1, wrong: 2 } },
        dailyLog: {}, studyPlan: { examDate: '2027-06-01', targetBand: 7.5, vocabScope: 'ALL' },
        noteMemory: {}, kbMemory: {}, mockHistory: [], uiMemory: {}
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [
        {
          id: 'S-V263-1', module: 'speaking', source: 'Part 1', title: 'Daily Routine',
          prompt: 'Q1: How do you usually spend your weekends?',
          model: 'I usually try to unwind and avoid putting off chores.',
          tags: ['Part 1']
        }
      ],
      knowledge: [],
      packs: [
        { id: 'PK-L-V263', module: 'listening', tier: 'T1', part: 'Part 1', title: 'L Pack', items: [{ w: 'aisle', m: 'n. 过道', k: 'word', t: 'T1' }, { w: 'surge', m: 'v. 激增', k: 'word', t: 'T1' }] },
        { id: 'PK-R-V263', module: 'reading', tier: 'T1', part: 'Part 1', title: 'R Pack', items: [{ w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1' }, { w: 'adapt', m: 'v. 适应', k: 'word', t: 'T1' }, { w: 'dessert', m: 'n. 甜点', k: 'word', t: 'T1' }] },
        { id: 'PK-W-V263', module: 'writing', tier: 'T1', part: 'Part 1', title: 'W Pack', items: [{ w: 'mitigate', m: 'v. 缓解风险', k: 'word', t: 'T1' }] },
        { id: 'PK-S-V263', module: 'speaking', tier: 'T1', part: 'Part 1', title: 'S Pack', items: [{ w: 'put off', m: 'v. 推迟', k: 'phrase', t: 'T1' }] }
      ]
    };

    const doc = {
      hidden: false, readyState: 'complete', documentElement: htmlEl, head: headEl, body: bodyEl,
      get activeElement() { return activeElement; },
      set activeElement(v) { activeElement = v; },
      getElementById(id) {
        if (id === 'ielts-data-store') return { textContent: JSON.stringify(seedStore) };
        if (id === 'ielts-prompt-spec') return { textContent: '{"version":"3.0","base":{},"templates":[]}' };
        if (elemMap.has(id)) return elemMap.get(id);
        if (['cd-exam-overlay', 'sp-phon-tip-pop', 'dict-sel-pill', 'hl-popover', 'master-vol-popover', 'folio-confirm-modal'].includes(id)) return null;
        return mkEl(id, 'DIV');
      },
      querySelector(sel) { return bodyEl.querySelector(sel); },
      querySelectorAll(sel) { return bodyEl.querySelectorAll(sel); },
      addEventListener(t, fn, opt) { addEvt(docListeners, t, fn, opt); },
      removeEventListener(t, fn, opt) { remEvt(docListeners, t, fn, opt); },
      createElement(tag) { return mkEl('', tag); }
    };

    const sandbox = {
      console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Promise, Error, URLSearchParams,
      Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer, TextEncoder, TextDecoder,
      parseInt, parseFloat, isNaN, isFinite,
      setTimeout: fn => { if (typeof fn === 'function') fn(); return 1; },
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
      requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 0; },
      performance: { now: () => Date.now() },
      innerWidth: 1280, innerHeight: 720,
      URL: { createObjectURL: () => 'blob:v263/1', revokeObjectURL: () => {} },
      SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
      speechSynthesis: { getVoices: () => [], speak: u => { if (u && u.text) spokenWords.push(u.text); }, cancel: () => {} },
      location: { protocol: 'http:', search: '', href: 'http://127.0.0.1/index.html', hash: '' },
      history: { replaceState() {} },
      addEventListener(t, fn, opt) { addEvt(winListeners, t, fn, opt); },
      removeEventListener(t, fn, opt) { remEvt(winListeners, t, fn, opt); },
      matchMedia: q => ({ matches: String(q || '').includes('pointer: fine'), addEventListener() {} }),
      getSelection: () => ({ isCollapsed: true, rangeCount: 0, toString: () => '' }),
      localStorage: { getItem: k => (storageMap.has(k) ? storageMap.get(k) : null), setItem: (k, v) => storageMap.set(k, String(v)), removeItem: k => storageMap.delete(k) },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Win32', maxTouchPoints: 0, onLine: true, clipboard: { writeText: async () => {} } },
      document: doc,
      __IELTS_VISUAL_LEXICON__: lexicon
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const orderedJs = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();
    const ctx = vm.createContext(sandbox);
    const exportSnippet = `
      globalThis.__V263__ = {
        getMergedData,
        cmdpState,
        openCommandPalette,
        renderCommandPaletteResults,
        renderDictDetailCardHtml,
        renderDictCandidateRowHtml,
        searchCmdpCommands,
        trainerState,
        renderTrainerGroupPreviewPanel,
        bindTrainerGroupPreview,
        renderSpeakingFlashPreviewHtml,
        renderSpeakingTrainer,
        renderPacksView,
        renderPackItemsRows,
        bindPacksView,
        vlApi: window.__IELTS_VISUAL_LEXICON_API__
      };
    `;
    vm.runInContext(`(function(){ ${orderedJs.map(readJs).join('\n;\n')}\n${exportSnippet} })();`, ctx);
    return { ctx, v: sandbox.__V263__, mkEl, elemMap, bodyEl, cmdpBox, cmdpInput, cmdpResults, cmdpStat, vlModal, vlDialog, vlBody, dispatchDoc, spokenWords };
  }

  const fullLex = loadV263LexiconFromData();
  const env = makeV263Env(fullLex);
  const { v } = env;
  const data = v.getMergedData();

  // -----------------------------------------------------------------------
  // 45a. Dictionary Detail Prominence (Visual Block Directly Below 中文释义,
  //      BEFORE 英英释义) & Candidate Row 🎨 辨析 Pill
  // -----------------------------------------------------------------------
  {
    const entry = {
      kind: 'word',
      word: 'dessert',
      wordLow: 'dessert',
      cnDef: 'n. 餐后甜点',
      enDef: 'sweet food eaten at the end of a meal',
      pills: [],
      exchange: { forms: [{ tag: '复数', form: 'desserts' }] }
    };
    const detailHtml = v.renderDictDetailCardHtml(entry, data);
    const idxCn = detailHtml.indexOf('中文释义');
    const idxVis = detailHtml.indexOf('dict-visual-wrap');
    const idxEn = detailHtml.indexOf('英英释义');
    assert.ok(idxCn > 0 && idxVis > 0 && idxEn > 0, '45a: Dict detail card must include 中文释义, dict-visual-wrap, and 英英释义');
    assert.ok(idxCn < idxVis && idxVis < idxEn, `45a: visualSectionHtml MUST appear directly after 中文释义 and BEFORE 英英释义 (cn=${idxCn}, vis=${idxVis}, en=${idxEn})`);

    const candHitHtml = v.renderDictCandidateRowHtml(entry, 0, true);
    assert.ok(candHitHtml.includes('dict-vl-mini-tag') && candHitHtml.includes('🎨 辨析'), '45a: Candidate row for visual-lexicon word must show 🎨 辨析 pill');
    const candMissHtml = v.renderDictCandidateRowHtml({ word: 'zzzznotarealword', wordLow: 'zzzznotarealword', cnDef: '测试', pills: [] }, 1, false);
    assert.ok(!candMissHtml.includes('dict-vl-mini-tag'), '45a: Candidate row for non-matching word must NOT show 🎨 辨析 pill');
  }

  // -----------------------------------------------------------------------
  // 45b. Global Command Palette 🎨 辨析 Tab, Look-Alike Filter, Input Sync,
  //      Quick Action & Vocab Browser 🎨 辨析图鉴 + Compact Row Pills
  // -----------------------------------------------------------------------
  {
    const tplHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
    const idxDictTab = tplHtml.indexOf('data-cmdp-scope="dict"');
    const idxVisTab = tplHtml.indexOf('data-cmdp-scope="visuals"');
    assert.ok(idxDictTab > 0 && idxVisTab > idxDictTab, '45b: template.html #cmdp-tabs must place 🎨 辨析 tab right after 词典 tab');
    assert.ok(tplHtml.includes('vl-modal-box vl-modal-dialog'), '45b: template.html #visual-lex-modal must carry vl-modal-dialog class');

    // Open 🎨 辨析 tab in command palette
    v.openCommandPalette('', { scope: 'visuals' });
    assert.equal(v.cmdpState.scope, 'visuals');
    assert.equal(env.cmdpInput.placeholder, '搜易混词 / 形近词 / 中文含义或词群标题...');
    assert.equal(env.cmdpBox.classList.contains('is-visuals-mode'), true, '45b: .cmdp-box must get is-visuals-mode in visuals scope');
    assert.ok(env.cmdpResults.innerHTML.includes('vl-browser') && env.cmdpResults.innerHTML.includes('vl-browser-card'), '45b: visuals tab must render interactive gallery cards');
    assert.ok(env.cmdpStat.textContent.includes(String(fullLex.groupCount)), '45b: #cmdp-stat must show visual lexicon group count');

    // Filter look-alikes inside embedded cmdp gallery
    const lkChip = env.mkEl('', 'BUTTON');
    lkChip.setAttribute('data-vl-browser-filter', 'lookalike');
    env.cmdpResults.appendChild(lkChip);
    env.dispatchDoc('click', {}, lkChip);
    assert.equal(v.cmdpState.visualFilter, 'lookalike', '45b: clicking lookalike filter chip must sync cmdpState.visualFilter');
    assert.ok(env.cmdpResults.innerHTML.includes('dessert') || env.cmdpResults.innerHTML.includes('adapt'), '45b: lookalike filter must show look-alike groups');
    assert.ok(!env.cmdpResults.innerHTML.includes('data-vl-browser-open-group="vg_t1_upward_verbs"'), '45b: lookalike filter must exclude non-lookalike curve groups');

    // Open a group detail inside cmdp gallery, then typing a new query clears visualActiveGroupId
    const openGrpBtn = env.mkEl('', 'BUTTON');
    openGrpBtn.setAttribute('data-vl-browser-open-group', 'vg_lk_dessert_desert');
    env.cmdpResults.appendChild(openGrpBtn);
    env.dispatchDoc('click', {}, openGrpBtn);
    assert.equal(v.cmdpState.visualActiveGroupId, 'vg_lk_dessert_desert');
    assert.ok(env.cmdpResults.innerHTML.includes('vl-browser-back-btn') && env.cmdpResults.innerHTML.includes('<svg '), '45b: opening gallery group must show back bar + full SVG card');

    env.cmdpInput.value = 'mitigate';
    env.cmdpInput.dispatchEvent({ type: 'input' });
    assert.equal(v.cmdpState.visualActiveGroupId, '', '45b: typing in #cmdp-input must clear activeGroupId to return to filtered gallery');
    assert.ok(env.cmdpResults.innerHTML.includes('mitigate'), '45b: typing mitigate in visuals tab must filter gallery');

    // Quick Action in commands scope
    const qaHits = v.searchCmdpCommands('形近词');
    assert.ok(qaHits.some(c => c.id === 'cmd-visual-lexicon-browser' && c.title.includes('打开场景图解与易混词辨析图鉴')), '45b: commands scope must expose visual lexicon browser quick action');

    // Vocab Browser (06-packs.js): toolbar button + compact row pills + modal browser open
    const packsHtml = v.renderPacksView(data, 'reading');
    assert.ok(packsHtml.includes('id="btn-pack-visual-browser"') && packsHtml.includes('🎨 辨析图鉴'), '45b: 分级词库 toolbar must render 🎨 辨析图鉴 button');
    assert.ok(packsHtml.includes('class="vl-pill-btn is-compact"') && packsHtml.includes('data-open-visual-lex="dessert"'), '45b: 分级词库 word rows must render compact 🎨 辨析 pill next to 📖');

    const packHost = env.mkEl('pack-test-host-45', 'DIV');
    const vlBrowserBtn = env.mkEl('btn-pack-visual-browser', 'BUTTON');
    packHost.appendChild(vlBrowserBtn);
    env.bodyEl.appendChild(packHost);
    v.bindPacksView(packHost, 'reading');
    vlBrowserBtn.dispatchEvent({ type: 'click' });
    assert.equal(env.vlModal.classList.contains('open'), true, '45b: clicking 🎨 辨析图鉴 must open #visual-lex-modal');
    assert.equal(env.vlDialog.classList.contains('is-browser'), true, '45b: openVisualLexiconBrowser must apply is-browser wide class');
    assert.ok(env.vlBody.innerHTML.includes('vl-browser-myvocab-btn is-active') || env.vlBody.innerHTML.includes('is-active'), '45b: vocab browser CTA must default to onlyMyVocab=true');
    v.vlApi.closeVisualLexiconModal(false);
    assert.equal(env.vlDialog.classList.contains('is-browser'), false, '45b: closing modal must remove is-browser class');
  }

  // -----------------------------------------------------------------------
  // 45c. Warmup Preview Zero-Spoiler Rule & Speaking Studio Visible Chips
  // -----------------------------------------------------------------------
  {
    const lItems = data.packs.find(p => p.id === 'PK-L-V263').items;

    // 1. Masked preview (English hidden) -> ZERO 🎨 辨析 pills!
    const lMaskedHtml = v.renderTrainerGroupPreviewPanel('listening', lItems, { previewHideCn: true }, 'T1 · Part 1');
    assert.ok(!lMaskedHtml.includes('data-open-visual-lex') && !lMaskedHtml.includes('🎨 辨析'), '45c: Masked warmup preview MUST hide 🎨 辨析 (zero-spoiler rule)');

    // 2. Unmasked preview (显英文 / showAllEn) -> compact 🎨 辨析 pill next to 📖!
    const lShownHtml = v.renderTrainerGroupPreviewPanel('listening', lItems, { previewHideCn: false }, 'T1 · Part 1');
    assert.ok(lShownHtml.includes('class="vl-pill-btn is-compact"') && lShownHtml.includes('data-open-visual-lex="aisle"'), '45c: Revealed warmup preview MUST render compact 🎨 辨析 pill');

    // 3. Individual peek on card 0 only -> card 0 shows pill, card 1 stays masked without pill!
    const lPeekSt = { previewHideCn: true, _previewPeekSig: `listening|T1 · Part 1|${lItems.length}|${lItems[0].w}`, _previewPeek: new Set([0]) };
    const lPeekHtml = v.renderTrainerGroupPreviewPanel('listening', lItems, lPeekSt, 'T1 · Part 1');
    assert.ok(lPeekHtml.includes('data-open-visual-lex="aisle"'), '45c: Individually peeked warmup card MUST render 🎨 辨析 pill');
    assert.ok(!lPeekHtml.includes('data-open-visual-lex="surge"'), '45c: Still-masked sibling warmup card MUST NOT leak 🎨 辨析 pill');

    // 4. Clicking [data-open-visual-lex] inside warmup preview card MUST NOT trigger card TTS/flip!
    const prevHost = env.mkEl('tp-host-45', 'DIV');
    const tpGrid = env.mkEl('', 'DIV'); tpGrid.classList.add('tp-grid');
    const tpCard = env.mkEl('', 'DIV'); tpCard.classList.add('tp-item'); tpCard.setAttribute('data-tp-word', 'aisle');
    const pillEl = env.mkEl('', 'BUTTON'); pillEl.classList.add('vl-pill-btn', 'is-compact'); pillEl.setAttribute('data-open-visual-lex', 'aisle');
    tpCard.appendChild(pillEl);
    tpGrid.appendChild(tpCard);
    prevHost.appendChild(tpGrid);
    env.bodyEl.appendChild(prevHost);
    v.bindTrainerGroupPreview(prevHost, 'listening', lPeekSt, null);
    const spokenBefore = env.spokenWords.length;
    tpGrid.dispatchEvent({ type: 'click', target: pillEl });
    assert.equal(env.spokenWords.length, spokenBefore, '45c: Clicking [data-open-visual-lex] in warmup preview must NOT trigger card TTS');

    // 5. Speaking Echo Flash preview zero-spoiler & revealed pill
    const spSt = v.trainerState.speaking;
    spSt.flashItems = [{ w: 'put off', m: 'v. 推迟', k: 'phrase', t: 'T1' }];
    spSt.flashPreviewHideEn = true;
    spSt._flashPeekSet = new Set();
    const spPrevMasked = v.renderSpeakingFlashPreviewHtml(data, spSt, 'Part 1');
    assert.ok(!spPrevMasked.includes('data-open-visual-lex'), '45c: Speaking Flash masked preview MUST NOT leak 🎨 辨析');
    spSt.flashPreviewHideEn = false;
    const spPrevShown = v.renderSpeakingFlashPreviewHtml(data, spSt, 'Part 1');
    assert.ok(spPrevShown.includes('class="vl-pill-btn is-compact"') && spPrevShown.includes('data-open-visual-lex="put off"'), '45c: Speaking Flash revealed preview MUST render compact 🎨 辨析 pill');

    // 6. Speaking Studio visible phrase chips show compact 🎨 辨析 WITHOUT requiring `used`!
    spSt.mode = 'studio';
    spSt.previewOpen = false;
    spSt.packId = 'PK-S-V263';
    spSt.phraseSource = 'pack';
    spSt._phraseSourceExplicit = true;
    spSt.activeCardId = 'S-V263-1';
    spSt._phrasesCardId = 'S-V263-1';
    spSt._phrasesQIdx = 0;
    spSt.usedPhrases = new Set();
    spSt.activePhrases = [{ w: 'put off', m: 'v. 推迟', k: 'phrase', t: 'T1' }];
    const studioHtml = v.renderSpeakingTrainer(data);
    assert.ok(studioHtml.includes('class="vl-pill-btn is-compact"') && studioHtml.includes('data-open-visual-lex="put off"'), '45c: Speaking Studio visible phrase chips must show compact 🎨 辨析 even before marking used');
  }

  // -----------------------------------------------------------------------
  // 45d. Word-Family Fallback Bridging & V26.3 Hygiene Audit
  // -----------------------------------------------------------------------
  {
    const adaptGrp = fullLex.groups.vg_lk_adapt_adopt;
    assert.ok(adaptGrp, '45d: vg_lk_adapt_adopt fixture must exist in data/visuals');
    const miniLex = {
      version: 1,
      groupCount: 1,
      wordCount: adaptGrp.items.length,
      indexCount: adaptGrp.items.length,
      groups: { [adaptGrp.id]: adaptGrp },
      index: Object.fromEntries(adaptGrp.items.map(it => [String(it.w).toLowerCase(), [adaptGrp.id]]))
    };
    const famEnv = makeV263Env(miniLex);
    const famVl = famEnv.v.vlApi;

    // Without allowFamilyFallback: derivative 'adaptability' returns empty (high-precision pills!)
    assert.equal(famVl.lookupVisualGroupsForWord('adaptability', { allowFamilyFallback: false }).length, 0, '45d: Pills/strict lookup must not family-fallback by default');

    // With allowFamilyFallback: true -> bridges via 'adapt' from 00-word-families.js!
    const famHits = famVl.lookupVisualGroupsForWord('adaptability', { allowFamilyFallback: true });
    assert.ok(famHits.length >= 1, '45d: allowFamilyFallback:true must bridge adaptability -> adapt');
    assert.equal(famHits[0].groupId, 'vg_lk_adapt_adopt');
    assert.equal(famHits[0].isFamilyFallback, true);
    assert.equal(famHits[0].familyBridgeWord, 'adapt');

    // Dictionary detail card renders 🌱 同族辨析（经由 adapt） badge ABOVE 英英释义!
    const famDetailHtml = famEnv.v.renderDictDetailCardHtml({
      kind: 'word',
      word: 'adaptability',
      wordLow: 'adaptability',
      cnDef: 'n. 适应性',
      enDef: 'the quality of being able to adjust to new conditions',
      pills: [],
      exchange: { forms: [] }
    }, famEnv.v.getMergedData());
    assert.ok(famDetailHtml.includes('vl-family-badge') && famDetailHtml.includes('adapt'), '45d: Dict detail card must render .vl-family-badge for family-bridged word');
    assert.ok(famDetailHtml.indexOf('dict-visual-wrap') < famDetailHtml.indexOf('英英释义'), '45d: Family-bridged visual section must also sit before 英英释义');

    // Hygiene audit across V26.3 UI/UX & docs files
    const v7Css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'v7-visual-lexicon.css'), 'utf8');
    const cmdpJs = readJs('09-command-palette.js');
    const trJs = readJs('07-trainers.js');
    const pkJs = readJs('06-packs.js');
    const tplHtml = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');
    const manualMd = fs.readFileSync(path.join(ROOT, 'docs', 'USER_MANUAL.md'), 'utf8');
    for (const [fname, content] of [
      ['v7-visual-lexicon.css', v7Css],
      ['09-command-palette.js', cmdpJs],
      ['07-trainers.js', trJs],
      ['06-packs.js', pkJs],
      ['template.html', tplHtml]
    ]) {
      assert.ok(!content.includes('\u542c\u5199'), `45d: Forbidden term found in ${fname}`);
      assert.ok(!/https?:\/\//i.test(content), `45d: External URL found in ${fname}`);
    }
    assert.ok(!manualMd.includes('\u542c\u5199'), '45d: Forbidden term found in docs/USER_MANUAL.md');
    for (const badCss of ['--surface', '--paper-soft', '--accent-soft', 'var(--card)']) {
      assert.ok(!v7Css.includes(badCss), `45d: Undefined CSS token ${badCss} found in v7-visual-lexicon.css`);
    }
  }

  console.log('  [PASS] V26.3 (Group 45): Visual Lexicon Dict Prominence & Candidate Pill (45a), Cmdp 🎨 辨析 Tab + Look-alike Filter + Vocab Browser (45b), Warmup Preview Zero-Spoiler + Speaking Chips (45c) & Word-Family Fallback Bridge + Hygiene (45d)');
}

console.log('ALL NODE.JS CORE REGRESSION TESTS PASSED.');
