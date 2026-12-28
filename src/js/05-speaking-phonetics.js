  // =========================================================================
  // 05-speaking-phonetics.js · Speaking IPA & Universal Connected-Speech Engine
  // Universal Oxford/Cambridge/BBC notation:
  //   /IPA/ · ‿ Linking (C+V, r-link, V+V glide) · Weak Forms (/ə/)
  //   s-Cluster Unaspirated Voicing · Accent-Aware US Flap-T (t→ɾ)
  //   Unreleased Stops (t)/(d)/(p)/(b)/(k)/(g) · Assimilation (t+y→tʃ, d+y→dʒ)
  // =========================================================================

  const SP_PHONETICS_LS_KEY = 'ielts_folio_sp_phonetics_v1';

  // Compact offline fallback IPA table (~260 high-frequency IELTS Speaking words)
  // Used seamlessly when ./dict/ shards are absent or still hydrating.
  const SP_FALLBACK_IPA_MAP = Object.freeze({
    // High-frequency IELTS Speaking core & tricky words
    morning: 'ˈmɔːnɪŋ',
    person: 'ˈpɜːsn',
    people: 'ˈpiːpl',
    distracted: 'dɪˈstræktɪd',
    necessarily: 'ˌnesəˈserəli',
    necessary: 'ˈnesəsəri',
    environment: 'ɪnˈvaɪrənmənt',
    government: 'ˈɡʌvənmənt',
    comfortable: 'ˈkʌmftəbl',
    schedule: 'ˈʃedjuːl',
    colleague: 'ˈkɒliːɡ',
    routine: 'ruːˈtiːn',
    efficiency: 'ɪˈfɪʃnsi',
    concentrate: 'ˈkɒnsntreɪt',
    relax: 'rɪˈlæks',
    stress: 'stres',
    exhausted: 'ɪɡˈzɔːstɪd',
    overwhelmed: 'ˌəʊvəˈwelmd',
    meaningful: 'ˈmiːnɪŋfl',
    worthwhile: 'ˌwɜːθˈwaɪl',
    beneficial: 'ˌbenɪˈfɪʃl',
    convenient: 'kənˈviːniənt',
    convenience: 'kənˈviːniəns',
    accessible: 'əkˈsesəbl',
    sustainable: 'səˈsteɪnəbl',
    technology: 'tekˈnɒlədʒi',
    opportunity: 'ˌɒpəˈtjuːnəti',
    experience: 'ɪkˈspɪəriəns',
    especially: 'ɪˈspeʃəli',
    actually: 'ˈæktʃuəli',
    definitely: 'ˈdefɪnətli',
    probably: 'ˈprɒbəbli',
    generally: 'ˈdʒenrəli',
    basically: 'ˈbeɪsɪkli',
    honestly: 'ˈɒnɪstli',
    personally: 'ˈpɜːsənəli',
    recently: 'ˈriːsntli',
    usually: 'ˈjuːʒuəli',
    often: 'ˈɒfn',
    particular: 'pəˈtɪkjələ',
    significant: 'sɪɡˈnɪfɪkənt',
    essential: 'ɪˈsenʃl',
    crucial: 'ˈkruːʃl',
    grateful: 'ˈɡreɪtfl',
    motivated: 'ˈməʊtɪveɪtɪd',
    productive: 'prəˈdʌktɪv',
    creative: 'kriˈeɪtɪv',
    curious: 'ˈkjʊəriəs',
    flexible: 'ˈfleksəbl',
    reliable: 'rɪˈlaɪəbl',
    ambitious: 'æmˈbɪʃəs',
    balanced: 'ˈbælənst',
    hectic: 'ˈhektɪk',
    tedious: 'ˈtiːdiəs',
    rewarding: 'rɪˈwɔːdɪŋ',
    challenging: 'ˈtʃælɪndʒɪŋ',
    fascinating: 'ˈfæsɪneɪtɪŋ',
    memorable: 'ˈmemərəbl',
    traditional: 'trəˈdɪʃənl',
    modern: 'ˈmɒdn',
    urban: 'ˈɜːbən',
    rural: 'ˈrʊərəl',
    local: 'ˈləʊkl',
    global: 'ˈɡləʊbl',
    cultural: 'ˈkʌltʃərəl',
    social: 'ˈsəʊʃl',
    financial: 'faɪˈnænʃl',
    mental: 'ˈmentl',
    physical: 'ˈfɪzɪkl',
    academic: 'ˌækəˈdemɪk',
    professional: 'prəˈfeʃənl',
    personal: 'ˈpɜːsənl',
    individual: 'ˌɪndɪˈvɪdʒuəl',
    community: 'kəˈmjuːnəti',
    society: 'səˈsaɪəti',
    generation: 'ˌdʒenəˈreɪʃn',
    atmosphere: 'ˈætməsfɪə',
    neighbourhood: 'ˈneɪbəhʊd',
    neighborhood: 'ˈneɪbəhʊd',
    architecture: 'ˈɑːkɪtektʃə',
    infrastructure: 'ˈɪnfrəstrʌktʃə',
    commute: 'kəˈmjuːt',
    transport: 'ˈtrænspɔːt',
    restaurant: 'ˈrestrɒnt',
    cuisine: 'kwɪˈziːn',
    ingredient: 'ɪnˈɡriːdiənt',
    recipe: 'ˈresəpi',
    hobby: 'ˈhɒbi',
    leisure: 'ˈleʒə',
    exercise: 'ˈeksəsaɪz',
    fitness: 'ˈfɪtnəs',
    outdoor: 'ˈaʊtdɔː',
    indoor: 'ˈɪndɔː',
    weather: 'ˈweðə',
    climate: 'ˈklaɪmət',
    season: 'ˈsiːzn',
    vacation: 'vəˈkeɪʃn',
    destination: 'ˌdestɪˈneɪʃn',
    scenery: 'ˈsiːnəri',
    accommodation: 'əˌkɒməˈdeɪʃn',
    budget: 'ˈbʌdʒɪt',
    afford: 'əˈfɔːd',
    expense: 'ɪkˈspens',
    invest: 'ɪnˈvest',
    career: 'kəˈrɪə',
    deadline: 'ˈdedlaɪn',
    pressure: 'ˈpreʃə',
    achieve: 'əˈtʃiːv',
    improve: 'ɪmˈpruːv',
    develop: 'dɪˈveləp',
    maintain: 'meɪnˈteɪn',
    manage: 'ˈmænɪdʒ',
    handle: 'ˈhændl',
    struggle: 'ˈstrʌɡl',
    overcome: 'ˌəʊvəˈkʌm',
    adapt: 'əˈdæpt',
    focus: 'ˈfəʊkəs',
    avoid: 'əˈvɔɪd',
    prefer: 'prɪˈfɜː',
    recommend: 'ˌrekəˈmend',
    appreciate: 'əˈpriːʃieɪt',
    consider: 'kənˈsɪdə',
    realize: 'ˈrɪəlaɪz',
    realise: 'ˈrɪəlaɪz',
    recognize: 'ˈrekəɡnaɪz',
    recognise: 'ˈrekəɡnaɪz',
    remember: 'rɪˈmembə',
    imagine: 'ɪˈmædʒɪn',
    describe: 'dɪˈskraɪb',
    explain: 'ɪkˈspleɪn',
    express: 'ɪkˈspres',
    communicate: 'kəˈmjuːnɪkeɪt',
    interact: 'ˌɪntərˈækt',
    connect: 'kəˈnekt',
    influence: 'ˈɪnfluəns',
    impact: 'ˈɪmpækt',
    benefit: 'ˈbenɪfɪt',
    drawback: 'ˈdrɔːbæk',
    advantage: 'ədˈvɑːntɪdʒ',
    disadvantage: 'ˌdɪsədˈvɑːntɪdʒ',
    challenge: 'ˈtʃælɪndʒ',
    solution: 'səˈluːʃn',
    attitude: 'ˈætɪtjuːd',
    perspective: 'pəˈspektɪv',
    opinion: 'əˈpɪnjən',
    habit: 'ˈhæbɪt',
    memory: 'ˈmeməri',
    quality: 'ˈkwɒləti',
    variety: 'vəˈraɪəti',
    balance: 'ˈbæləns',
    detail: 'ˈdiːteɪl',
    effort: 'ˈefət',
    energy: 'ˈenədʒi',
    health: 'helθ',
    healthy: 'ˈhelθi',
    wealth: 'welθ',
    growth: 'ɡrəʊθ',
    value: 'ˈvæljuː',
    issue: 'ˈɪʃuː',
    problem: 'ˈprɒbləm',
    reason: 'ˈriːzn',
    result: 'rɪˈzʌlt',
    effect: 'ɪˈfekt',
    change: 'tʃeɪndʒ',
    trend: 'trend',
    future: 'ˈfjuːtʃə',
    without: 'wɪˈðaʊt',
    getting: 'ˈɡetɪŋ',
    after: 'ˈɑːftə',
    before: 'bɪˈfɔː',
    during: 'ˈdjʊərɪŋ',
    through: 'θruː',
    though: 'ðəʊ',
    although: 'ɔːlˈðəʊ',
    however: 'haʊˈevə',
    moreover: 'mɔːrˈəʊvə',
    therefore: 'ˈðeəfɔː',
    instead: 'ɪnˈsted',
    between: 'bɪˈtwiːn',
    among: 'əˈmʌŋ',
    around: 'əˈraʊnd',
    across: 'əˈkrɒs',
    toward: 'təˈwɔːd',
    towards: 'təˈwɔːdz',
    against: 'əˈɡenst',
    every: 'ˈevri',
    either: 'ˈaɪðə',
    neither: 'ˈnaɪðə',
    another: 'əˈnʌðə',
    several: 'ˈsevrəl',
    various: 'ˈveəriəs',
    enough: 'ɪˈnʌf',
    already: 'ɔːlˈredi',
    almost: 'ˈɔːlməʊst',
    always: 'ˈɔːlweɪz',
    sometimes: 'ˈsʌmtaɪmz',
    seldom: 'ˈseldəm',
    rarely: 'ˈreəli',
    barely: 'ˈbeəli',
    hardly: 'ˈhɑːdli',
    merely: 'ˈmɪəli',
    simply: 'ˈsɪmpli',
    truly: 'ˈtruːli',
    directly: 'dəˈrektli',
    quickly: 'ˈkwɪkli',
    slowly: 'ˈsləʊli',
    easily: 'ˈiːzəli',
    carefully: 'ˈkeəfəli',
    regularly: 'ˈreɡjələli',
    frequently: 'ˈfriːkwəntli',
    gradually: 'ˈɡrædʒuəli',
    eventually: 'ɪˈventʃuəli',
    immediately: 'ɪˈmiːdiətli',
    unfortunately: 'ʌnˈfɔːtʃənətli',
    surprisingly: 'səˈpraɪzɪŋli',
    fortunately: 'ˈfɔːtʃənətli',
    obviously: 'ˈɒbviəsli',
    certainly: 'ˈsɜːtnli',
    absolutely: 'ˈæbsəluːtli',
    completely: 'kəmˈpliːtli',
    extremely: 'ɪkˈstriːmli',
    particularly: 'pəˈtɪkjələli',
    relatively: 'ˈrelətɪvli',
    slightly: 'ˈslaɪtli',
    fairly: 'ˈfeəli',
    quite: 'kwaɪt',
    rather: 'ˈrɑːðə',
    pretty: 'ˈprɪti',
    really: 'ˈrɪəli',
    totally: 'ˈtəʊtəli',
    literally: 'ˈlɪtərəli',
    virtually: 'ˈvɜːtʃuəli',
    essentially: 'ɪˈsenʃəli',
    fundamentally: 'ˌfʌndəˈmentəli',
    ultimately: 'ˈʌltɪmətli',
    increasingly: 'ɪnˈkriːsɪŋli',
    significantly: 'sɪɡˈnɪfɪkəntli',
    considerably: 'kənˈsɪdərəbli',
    dramatically: 'drəˈmætɪkli',
    tremendously: 'trəˈmendəsli',
    // Extra Speaking demo/topic essentials & pronunciation traps
    quiet: 'ˈkwaɪət',
    botanical: 'bəˈtænɪkl',
    garden: 'ˈɡɑːdn',
    sanctuary: 'ˈsæŋktʃuəri',
    tranquil: 'ˈtræŋkwɪl',
    beaten: 'ˈbiːtn',
    track: 'træk',
    breath: 'breθ',
    fresh: 'freʃ',
    recharge: 'ˌriːˈtʃɑːdʒ',
    batteries: 'ˈbætəriz',
    battery: 'ˈbætəri',
    sword: 'sɔːd',
    double: 'ˈdʌbl',
    strike: 'straɪk',
    stumbled: 'ˈstʌmbld',
    tucked: 'tʌkt',
    rustling: 'ˈrʌslɪŋ',
    fountain: 'ˈfaʊntən',
    pedestrian: 'pəˈdestriən',
    courtyard: 'ˈkɔːtjɑːd',
    liveability: 'ˌlɪvəˈbɪləti',
    overcrowded: 'ˌəʊvəˈkraʊdɪd',
    residents: 'ˈrezɪdənts',
    downtown: 'ˌdaʊnˈtaʊn',
    unwind: 'ˌʌnˈwaɪnd',
    wind: 'waɪnd',
    work: 'wɜːk',
    done: 'dʌn',
    study: 'ˈstʌdi',
    student: 'ˈstjuːdnt',
    speak: 'spiːk',
    special: 'ˈspeʃl',
    specific: 'spəˈsɪfɪk',
    spontaneous: 'spɒnˈteɪniəs',
    lifestyle: 'ˈlaɪfstaɪl',
    responsible: 'rɪˈspɒnsəbl',
    respect: 'rɪˈspekt',
    respond: 'rɪˈspɒnd',
    mistake: 'mɪˈsteɪk',
    discuss: 'dɪˈskʌs',
    discover: 'dɪˈskʌvə',
    escape: 'ɪˈskeɪp',
    establish: 'ɪˈstæblɪʃ',
    strategy: 'ˈstrætədʒi',
    structure: 'ˈstrʌktʃə',
    university: 'ˌjuːnɪˈvɜːsəti',
    activity: 'ækˈtɪvəti',
    priority: 'praɪˈɒrəti',
    reality: 'riˈæləti',
    ability: 'əˈbɪləti',
    beautiful: 'ˈbjuːtɪfl',
    computer: 'kəmˈpjuːtə',
    hospital: 'ˈhɒspɪtl',
    capital: 'ˈkæpɪtl',
    digital: 'ˈdɪdʒɪtl',
    vital: 'ˈvaɪtl',
    water: 'ˈwɔːtə',
    better: 'ˈbetə',
    matter: 'ˈmætə',
    little: 'ˈlɪtl',
    city: 'ˈsɪti',
    different: 'ˈdɪfrənt',
    important: 'ɪmˈpɔːtnt',
    interesting: 'ˈɪntrəstɪŋ',
    available: 'əˈveɪləbl',
    possible: 'ˈpɒsəbl',
    vegetable: 'ˈvedʒtəbl',
    chocolate: 'ˈtʃɒklət',
    temperature: 'ˈtemprətʃə',
    literature: 'ˈlɪtrətʃə',
    library: 'ˈlaɪbrəri',
    clothes: 'kləʊðz',
    island: 'ˈaɪlənd',
    receipt: 'rɪˈsiːt',
    subtle: 'ˈsʌtl',
    queue: 'kjuː',
    genre: 'ˈʒɒnrə',
    chaos: 'ˈkeɪɒs',
    entrepreneur: 'ˌɒntrəprəˈnɜː',
    phenomenon: 'fəˈnɒmɪnən',
    hour: 'ˈaʊə',
    honest: 'ˈɒnɪst',
    honour: 'ˈɒnə',
    honor: 'ˈɒnə'
  });

  // Closed-class weak forms with exact standard weak IPA
  const SP_WEAK_FORMS = Object.freeze({
    a: '/ə/',
    an: '/ən/',
    the: '/ðə/',
    to: '/tə/',
    of: '/əv/',
    for: '/fə/',
    and: '/ən/',
    at: '/ət/',
    from: '/frəm/',
    as: '/əz/',
    than: '/ðən/',
    that: '/ðət/',
    but: '/bət/',
    or: '/ə/',
    can: '/kən/',
    could: '/kəd/',
    would: '/wəd/',
    should: '/ʃəd/',
    have: '/əv/',
    has: '/əz/',
    had: '/əd/',
    are: '/ə/',
    was: '/wəz/',
    were: '/wə/',
    some: '/səm/',
    them: '/ðəm/',
    us: '/əs/',
    your: '/jə/',
    her: '/ə/',
    him: '/ɪm/',
    his: '/ɪz/',
    must: '/məst/',
    do: '/də/',
    does: '/dəz/'
  });

  // Vowel-initial silent-h words
  const SP_SILENT_H_WORDS = new Set([
    'hour', 'hours', 'hourly', 'honest', 'honestly', 'honesty',
    'honour', 'honours', 'honourable', 'honor', 'honors', 'honorable',
    'heir', 'heirs', 'heiress', 'heirloom'
  ]);

  // Vowel-letter words that actually begin with consonant /j/ or /w/
  const SP_NON_VOWEL_ONSET_EXACT = new Set([
    'one', 'ones', 'once', 'oneself',
    'use', 'used', 'useful', 'usefully', 'useless', 'user', 'users', 'using',
    'usual', 'usually', 'university', 'universities', 'unique', 'uniquely',
    'unit', 'units', 'unite', 'united', 'uniting', 'union', 'unions',
    'uniform', 'uniforms', 'universe', 'universal', 'universally',
    'ubiquitous', 'utility', 'utilities', 'utilize', 'utilise', 'utopia',
    'ukulele', 'uranium', 'unilateral', 'unison', 'unicorn',
    'europe', 'european', 'europeans', 'euphoria', 'euphoric',
    'euphemism', 'eulogy', 'euro', 'euros', 'eucalyptus', 'euthanasia'
  ]);

  // Words ending in -e that actually end in a VOWEL sound (not silent-e + consonant)
  const SP_VOWEL_ENDING_E = new Set([
    'the', 'be', 'he', 'she', 'we', 'me', 'see', 'free', 'three', 'tree',
    'agree', 'degree', 'coffee', 'fee', 'knee', 'bee', 'flee', 'guarantee',
    'employee', 'committee', 'refugee', 'interviewee', 'maybe', 'recipe',
    'catastrophe', 'apostrophe', 'epitome', 'cafe', 'resume', 'cliche',
    'fiance', 'karate', 'acne', 'adobe', 'true', 'blue', 'due', 'clue',
    'glue', 'cue', 'hue', 'sue', 'value', 'issue', 'continue', 'venue',
    'revenue', 'avenue', 'rescue', 'argue', 'tissue', 'virtue', 'statue',
    'queue', 'die', 'lie', 'tie', 'pie', 'vie', 'movie', 'cookie', 'auntie',
    'calorie', 'zombie', 'selfie', 'veggie', 'toe', 'foe', 'hoe', 'woe',
    'shoe', 'canoe', 'eye', 'bye', 'dye', 'rye'
  ]);

  // Words ending in pronounced /f/ from -gh
  const SP_GH_F_WORDS = new Set(['enough', 'tough', 'rough', 'laugh', 'cough', 'draught']);

  // Silent-t French loanwords (never stop /t/)
  const SP_SILENT_T_WORDS = new Set([
    'ballet', 'buffet', 'gourmet', 'rapport', 'debut', 'depot',
    'bouquet', 'crochet', 'ricochet', 'beret', 'cabaret', 'chalet', 'valet'
  ]);

  // Silent-b words (-mb)
  const SP_SILENT_B_WORDS = new Set([
    'climb', 'comb', 'bomb', 'thumb', 'dumb', 'numb', 'crumb', 'lamb', 'limb', 'tomb', 'womb', 'plumb'
  ]);

  // High-confidence V+V glide sets
  const SP_GLIDE_W_WORDS = new Set([
    'go', 'so', 'do', 'too', 'who', 'no', 'know', 'grow', 'show', 'throw',
    'new', 'few', 'two', 'you', 'to', 'into', 'onto', 'through', 'though',
    'although', 'now', 'how', 'slow', 'low', 'blue', 'true', 'also'
  ]);
  const SP_GLIDE_J_WORDS = new Set([
    'be', 'see', 'we', 'he', 'she', 'me', 'free', 'three', 'the',
    'very', 'really', 'pretty', 'day', 'say', 'stay', 'play', 'pay', 'way',
    'away', 'today', 'they', 'my', 'try', 'buy', 'high', 'by', 'i',
    'every', 'only', 'any', 'many', 'enjoy'
  ]);

  // Words with silent t in -st- (never voice!)
  const SP_SILENT_ST_WORDS = new Set([
    'listen', 'listens', 'listened', 'listening', 'listener',
    'castle', 'castles', 'whistle', 'wrestle', 'rustle', 'rustling', 'rustled',
    'hustle', 'bustle', 'jostle', 'nestle', 'fasten', 'hasten', 'moisten',
    'christmas', 'chestnut', 'mortgage'
  ]);

  // Assimilation y-initial target words
  const SP_ASSIM_Y_WORDS = new Set([
    'you', 'your', 'yourself', 'yourselves', 'yours', 'yet', 'year', 'years', 'young', 'yes', 'yesterday'
  ]);

  // Internal stressed s-cluster patterns: [regex matching prefix + s + target, group index of target, targetSound]
  const SP_INTERNAL_S_VOICING_RULES = [
    // s + tr -> dr
    [/^(?:di|in|con|re|ab|sub|fru)s(tr)(?=[aeiouy])/i, 'dr', 'tr'],
    [/^(?:main|down|up|mid)s(tr)(?=eam)/i, 'dr', 'tr'],
    // s + cr -> gr
    [/^(?:de|pre|sub|in|tran|manu|post)s(cr)(?=[aeiouy])/i, 'gr', 'kr'],
    [/^(?:sky)s(cr)(?=ap)/i, 'gr', 'kr'],
    // s + p -> b
    [/^(?:in|de|re|e|a|pro|per|su|di|tran|con|out)s(p)(?=[aeiouyl])/i, 'b', 'p'],
    // s + t -> d
    [/^(?:in|con|di|re|mi|e|su|sub|un|co|life|under|out|with|up|down|over|back|mile|book|work|non|hair|free|home|my)s(t)(?=[aeiouy])/i, 'd', 't'],
    // s + c/k -> g (only before a/o/u/l/r or k!)
    [/^(?:di|e|land|city|sea|micro|tele|horo)s(c)(?=[aou])/i, 'g', 'k'],
    [/^(?:un|re|up|out)s(k)(?=[aeiouy])/i, 'g', 'k']
  ];

  // Exclusions for internal s-voicing where stress is NOT on the post-s syllable
  const SP_INTERNAL_S_EXCLUDE = new Set([
    'estimate', 'estimated', 'estimates', 'estimating', 'estimation',
    'restaurant', 'restaurants', 'restless', 'restroom', 'desperate', 'desperately',
    'disappear', 'disappeared', 'disappearing', 'disappoint', 'disappointed', 'disappointing',
    'aspectual', 'esoteric', 'costly', 'custom', 'customs', 'customer', 'customers',
    'history', 'historic', 'historical', 'mystery', 'system', 'systems', 'systematic',
    'sister', 'master', 'faster', 'poster', 'foster', 'cluster', 'blister', 'register',
    'minister', 'sinister', 'semester', 'ancestor', 'protester', 'western', 'eastern',
    'hospital', 'desktop', 'bookstore', 'contest', 'protest'
  ]);

  // High-confidence US Flap-T / Flap-D dictionary: word -> exact flap substring index [start, end]
  const SP_FLAP_T_INDEX = Object.freeze({
    water: [2, 3], better: [2, 4], matter: [2, 4], little: [2, 4], pretty: [3, 5],
    city: [2, 3], cities: [2, 3], getting: [2, 4], putting: [2, 4], sitting: [2, 4],
    cutting: [2, 4], setting: [2, 4], hitting: [2, 4], writing: [3, 4], meeting: [3, 4],
    eating: [2, 3], waiting: [3, 4], visiting: [4, 5], beautiful: [4, 5],
    computer: [5, 6], computers: [5, 6], ability: [5, 6], abilities: [5, 6],
    quality: [5, 6], qualities: [5, 6], society: [5, 6], university: [8, 9],
    universities: [8, 9], opportunity: [9, 10], opportunities: [9, 10],
    activity: [6, 7], activities: [6, 7], community: [7, 8], communities: [7, 8],
    reality: [5, 6], priority: [6, 7], priorities: [6, 7], hospital: [5, 6],
    capital: [4, 5], digital: [4, 5], vital: [2, 3], total: [2, 3], totally: [2, 3],
    mental: [3, 4], mentally: [3, 4], later: [2, 3], data: [2, 3],
    photo: [3, 4], photos: [3, 4], auto: [2, 3], notice: [2, 3], noticed: [2, 3],
    native: [2, 3], creative: [4, 5], positive: [4, 5], negative: [4, 5],
    relative: [4, 5], relatively: [4, 5], motivated: [6, 7], excited: [4, 5],
    united: [3, 4], started: [4, 5], wanted: [3, 4], needed: [3, 4], decided: [4, 5],
    battery: [2, 4], batteries: [2, 4], letter: [2, 4], butter: [2, 4],
    bottle: [2, 4], settle: [2, 4], battle: [2, 4], pattern: [2, 4],
    thirty: [4, 5], forty: [3, 4], party: [3, 4], dirty: [3, 4],
    daughter: [5, 6], quarter: [4, 5], shorter: [4, 5], greater: [4, 5],
    writer: [3, 4], critical: [3, 4], political: [4, 5], automatic: [2, 3],
    authority: [7, 8], security: [6, 7], majority: [6, 7], minority: [6, 7],
    facility: [6, 7], facilities: [6, 7], variety: [5, 6], identity: [6, 7],
    quantity: [6, 7], difficulty: [8, 9], attitude: [1, 3], duty: [2, 3],
    beauty: [4, 5], item: [1, 2], items: [1, 2], autumn: [2, 3],
    status: [3, 4], suitable: [3, 4], portable: [3, 4], hospitality: [9, 10],
    productivity: [10, 11], creativity: [8, 9], personality: [9, 10],
    sustainability: [12, 13], flexibility: [9, 10], reliability: [9, 10],
    responsibility: [12, 13], availability: [10, 11], liveability: [9, 10],
    creating: [4, 5], dating: [2, 3], rating: [2, 3], stating: [3, 4],
    operating: [5, 6], celebrating: [6, 7], concentrating: [8, 9],
    communicating: [8, 9], appreciating: [7, 8], motivating: [6, 7],
    created: [4, 5], related: [4, 5], located: [4, 5], educated: [5, 6],
    dedicated: [6, 7], complicated: [7, 8], isolated: [5, 6], frustrated: [7, 8],
    invited: [4, 5], limited: [4, 5], visited: [4, 5], waited: [3, 4]
  });

  // Notoriously mispronounced or Band 7+ priority words for IPA glossary extraction
  const SP_TRICKY_IPA_SET = new Set([
    'comfortable', 'vegetable', 'chocolate', 'schedule', 'colleague', 'environment',
    'government', 'necessarily', 'atmosphere', 'neighbourhood', 'neighborhood',
    'architecture', 'infrastructure', 'cuisine', 'recipe', 'restaurant', 'leisure',
    'exhausted', 'overwhelmed', 'distracted', 'efficiency', 'concentrate', 'scenery',
    'accommodation', 'perspective', 'definitely', 'actually', 'especially', 'usually',
    'particular', 'significant', 'essential', 'crucial', 'hectic', 'tedious',
    'fascinating', 'traditional', 'financial', 'professional', 'individual', 'society',
    'generation', 'commute', 'ingredient', 'subtle', 'queue', 'genre', 'chaos',
    'rural', 'urban', 'routine', 'variety', 'priority', 'opportunity', 'university',
    'sustainable', 'accessible', 'convenient', 'beneficial', 'worthwhile', 'spontaneous',
    'tranquil', 'sanctuary', 'pedestrian', 'courtyard', 'liveability', 'expense',
    'batteries', 'recharge', 'stumbled', 'rustling', 'fountain', 'beaten', 'sword',
    'entrepreneur', 'phenomenon', 'temperature', 'literature', 'library', 'clothes',
    'island', 'receipt', 'honestly', 'actually', 'personally', 'unfortunately',
    'dramatically', 'tremendously', 'significantly', 'considerably', 'increasingly',
    'fundamentally', 'ultimately', 'virtually', 'literally', 'absolutely', 'immediately',
    'eventually', 'gradually', 'frequently', 'regularly', 'immediately', 'overcrowded',
    'botanical', 'meaningful', 'motivated', 'productive', 'ambitious', 'reliable',
    'flexible', 'memorable', 'challenging', 'rewarding', 'appreciate', 'communicate',
    'recommend', 'recognize', 'recognise', 'determine', 'influence', 'advantage',
    'disadvantage', 'attitude', 'strategy', 'structure', 'struggle', 'pressure'
  ]);

  // Basic stop words skipped in key-word IPA extraction
  const SP_IPA_STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
    'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as', 'and', 'or',
    'but', 'if', 'so', 'it', 'its', 'my', 'your', 'his', 'her', 'our', 'their',
    'i', 'we', 'you', 'he', 'she', 'they', 'me', 'him', 'us', 'them', 'this',
    'that', 'these', 'those', 'do', 'does', 'did', 'have', 'has', 'had', 'can',
    'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'not',
    'no', 'yes', 'up', 'out', 'off', 'all', 'one', 'two', 'get', 'got', 'go',
    'going', 'went', 'make', 'made', 'take', 'took', 'come', 'came', 'see', 'saw',
    'say', 'said', 'just', 'very', 'too', 'also', 'then', 'than', 'when', 'where',
    'who', 'what', 'which', 'how', 'why', 'there', 'here', 'into', 'onto', 'over',
    'under', 'about', 'more', 'most', 'some', 'any', 'many', 'much', 'few', 'own',
    'same', 'such', 'even', 'still', 'well', 'now', 'way', 'day', 'new', 'old',
    'big', 'good', 'bad', 'lot', 'lots', 'bit', 'thing', 'things', 'like', 'back',
    'down', 'time', 'only', 'than', 'then', 'been', 'from', 'with', 'that', 'this',
    "i'm", "i'd", "i've", "i'll", "it's", "that's", "don't", "doesn't", "didn't",
    "can't", "won't", "isn't", "aren't", "we're", "they're", "you're", "there's"
  ]);

  const SP_PURE_FUNC_WORDS = new Set([
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but',
    'is', 'am', 'are', 'was', 'were', 'be', 'it', 'my', 'your', 'his', 'her',
    'our', 'their', 'i', 'we', 'you', 'he', 'she', 'they', 'me', 'him', 'us', 'them'
  ]);

  function _spEscHtml(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getActivePhoneticAccent(opts) {
    if (opts && opts.accent) return String(opts.accent);
    if (typeof getTtsAccent === 'function') {
      try { return String(getTtsAccent() || 'en-GB'); } catch (e) {}
    }
    return 'en-GB';
  }

  function isUsAccent(accent) {
    return /^en-us/i.test(String(accent || ''));
  }

  function _lookupFallbackIpa(rawWord, accent) {
    const w = String(rawWord || '').trim().toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
    if (!w) return '';
    if (w === 'schedule' && isUsAccent(accent)) return '/ˈskedʒuːl/';
    if (SP_FALLBACK_IPA_MAP[w]) return `/${SP_FALLBACK_IPA_MAP[w]}/`;
    const isDouble = s => s.length >= 3 && s[s.length - 1] === s[s.length - 2] && /[bcdfghjklmnpqrstvwxz]/.test(s[s.length - 1]);
    const cands = [];
    const add = c => { if (c && c !== w && !cands.includes(c)) cands.push(c); };
    if (w.endsWith("'s") && w.length >= 3) add(w.slice(0, -2));
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[w]) add(UK_US_EQUIV[w]);
    if (w.length >= 5 && w.endsWith('ies')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ied')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ing')) {
      const st = w.slice(0, -3);
      if (isDouble(st)) add(st.slice(0, -1));
      add(st);
      add(st + 'e');
    }
    if (w.length >= 4 && w.endsWith('ed')) {
      const st = w.slice(0, -2);
      if (isDouble(st)) add(st.slice(0, -1));
      add(st);
      add(st + 'e');
    }
    if (w.length >= 4 && w.endsWith('es')) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
    if (w.length >= 5 && w.endsWith('ly')) {
      if (w.endsWith('ily')) add(w.slice(0, -3) + 'y');
      add(w.slice(0, -2));
      add(w.slice(0, -2) + 'e');
    }
    for (let i = 0; i < cands.length; i++) {
      if (SP_FALLBACK_IPA_MAP[cands[i]]) return `/${SP_FALLBACK_IPA_MAP[cands[i]]}/`;
    }
    return '';
  }

  function lookupSpeakingIpaMeta(word, opts) {
    const accent = getActivePhoneticAccent(opts);
    if (typeof lookupDictIpaSync === 'function') {
      const fromDict = lookupDictIpaSync(word);
      if (fromDict) return { ipa: fromDict, source: 'dict' };
    }
    const fb = _lookupFallbackIpa(word, accent);
    if (fb) return { ipa: fb, source: 'fallback' };
    return { ipa: '', source: 'none' };
  }

  function lookupSpeakingIpa(word, opts) {
    return lookupSpeakingIpaMeta(word, opts).ipa;
  }

  // ---- Phonological Sound Classifiers ----

  function startsWithVowelSound(wordLow, accent) {
    const w = String(wordLow || '').trim().toLowerCase().replace(/^[^a-z]+/, '');
    if (!w) return false;
    if (SP_SILENT_H_WORDS.has(w)) return true;
    if (isUsAccent(accent) && /^herbs?$/.test(w)) return true;
    if (SP_NON_VOWEL_ONSET_EXACT.has(w)) return false;
    if (/^(?:uni(?:vers|qu|t|on|form|fy|fi|lateral|son|corn)|use[drs]?|using|usual|util|ubiq|utop|eu(?:rop|phor|phem|log|ro|cal|than))/.test(w)) {
      return false;
    }
    return /^[aeiou]/.test(w);
  }

  function classifyFinalSound(wordLow) {
    const w = String(wordLow || '').trim().toLowerCase().replace(/[^a-z']+$/g, '');
    if (!w) return { kind: 'other', stopChar: '', consonantChar: '' };
    const clean = w.replace(/'/g, '');
    if (!clean) return { kind: 'other', stopChar: '', consonantChar: '' };

    // 1. r-linking endings (-r / -re)
    if (clean.length >= 2 && (clean.endsWith('r') || clean.endsWith('re'))) {
      return { kind: 'r', stopChar: '', consonantChar: 'r' };
    }

    // 2. Glide V+V high-confidence vowel endings
    if (SP_GLIDE_W_WORDS.has(clean)) {
      return { kind: 'glide-w', stopChar: '', consonantChar: '' };
    }
    if (SP_GLIDE_J_WORDS.has(clean)) {
      return { kind: 'glide-j', stopChar: '', consonantChar: '' };
    }

    // 3. Explicit vowel-ending -e words
    if (SP_VOWEL_ENDING_E.has(clean)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 4. Silent-t French loanwords -> vowel ending
    if (SP_SILENT_T_WORDS.has(clean)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 5. Silent-gh vowel words (through, high, though, weigh, etc.) vs /f/ -gh (enough, laugh)
    if (clean.endsWith('gh')) {
      if (SP_GH_F_WORDS.has(clean)) return { kind: 'consonant', stopChar: '', consonantChar: 'f' };
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 6. Plain final stop consonant letters (t, d, p, b, k, g) for C+V linking & unreleased stop
    const last = clean[clean.length - 1];
    const last2 = clean.slice(-2);
    if (last === 't' && last2 !== 'th') {
      return { kind: 'stop', stopChar: 't', consonantChar: 't' };
    }
    if (last === 'd') {
      return { kind: 'stop', stopChar: 'd', consonantChar: 'd' };
    }
    if (last === 'p' && last2 !== 'ph') {
      return { kind: 'stop', stopChar: 'p', consonantChar: 'p' };
    }
    if (last === 'b') {
      if (SP_SILENT_B_WORDS.has(clean)) return { kind: 'consonant', stopChar: '', consonantChar: 'm' };
      return { kind: 'stop', stopChar: 'b', consonantChar: 'b' };
    }
    if (last === 'k') {
      return { kind: 'stop', stopChar: 'k', consonantChar: 'k' };
    }
    if (last === 'g') {
      if (last2 === 'ng') return { kind: 'consonant', stopChar: '', consonantChar: 'ng' };
      return { kind: 'stop', stopChar: 'g', consonantChar: 'g' };
    }

    // 7. Silent final -e after a consonant (take, make, have, time, come, live, wide, give, line, etc.)
    if (last === 'e' && clean.length >= 3) {
      if (clean.endsWith('que')) return { kind: 'consonant', stopChar: '', consonantChar: 'k' };
      if (clean.endsWith('gue')) return { kind: 'consonant', stopChar: '', consonantChar: 'g' };
      const prev = clean[clean.length - 2];
      if (/[bcdfghjklmnpqrstvwxz]/.test(prev)) {
        return { kind: 'consonant', stopChar: '', consonantChar: prev };
      }
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 8. Vowel-digraph -w / -y endings (now, day, city, busy, happy) -> vowel sound
    if (last === 'w' || last === 'y' || /[aeiou]/.test(last)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 9. All other consonant endings (f, l, m, n, s, v, x, z, ch, sh, th, ph, etc.)
    return { kind: 'consonant', stopChar: '', consonantChar: last };
  }

  function detectWordVoicing(rawWord, accent) {
    const w = String(rawWord || '').trim();
    const low = w.toLowerCase();
    if (low.length < 3 || !/^[a-z]+(?:'[a-z]+)?$/.test(low)) return null;
    if (SP_SILENT_ST_WORDS.has(low)) return null;

    // 1. Word-initial stressed s-cluster onset voicing
    if (low.startsWith('s')) {
      if (/^str(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'tr', to: 'dr', label: 'tr→dr', title: '清辅音浊化：s后重读音节不送气，tr 听感近 dr' };
      }
      if (/^spr(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'pr', to: 'br', label: 'pr→br', title: '清辅音浊化：s后重读音节不送气，pr 听感近 br' };
      }
      if (/^scr(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'kr', to: 'gr', label: 'kr→gr', title: '清辅音浊化：s后重读音节不送气，cr 听感近 gr' };
      }
      if (/^squ(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，qu 中 k 听感近 g' };
      }
      if (/^sp(?=[aeiouyl])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'p', to: 'b', label: 'p→b', title: '清辅音浊化：s后重读音节不送气，p 听感近 b' };
      }
      if (/^st(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 't', to: 'd', label: 't→d', title: '清辅音浊化：s后重读音节不送气，t 听感近 d' };
      }
      if (/^sk(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，k 听感近 g' };
      }
      if (/^sch(?:ool|olar|em)/.test(low) || (isUsAccent(accent) && /^schedul/.test(low))) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，ch(/k/) 听感近 g' };
      }
      if (/^sc(?=[aou])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，c(/k/) 听感近 g' };
      }
    }

    // 2. Internal stressed s-cluster onset after prefixes/compounds (never word-final -st/-sp/-sk!)
    if (!SP_INTERNAL_S_EXCLUDE.has(low)) {
      for (let i = 0; i < SP_INTERNAL_S_VOICING_RULES.length; i++) {
        const [re, toSound, fromSound] = SP_INTERNAL_S_VOICING_RULES[i];
        const m = low.match(re);
        if (m && m[1]) {
          const targetStart = m[0].length - m[1].length;
          const targetEnd = m[0].length;
          // Guard: must NOT be word-final coda
          if (targetEnd < low.length) {
            return {
              kind: 's-cluster',
              start: targetStart,
              end: targetEnd,
              from: fromSound,
              to: toSound,
              label: `${fromSound}→${toSound}`,
              title: `清辅音浊化：s后重读音节不送气，${fromSound} 听感近 ${toSound}`
            };
          }
        }
      }
    }

    // 3. Accent-aware Flap-T (US English only)
    if (isUsAccent(accent) && Object.prototype.hasOwnProperty.call(SP_FLAP_T_INDEX, low)) {
      const span = SP_FLAP_T_INDEX[low];
      if (Array.isArray(span) && span[1] <= low.length) {
        return {
          kind: 'flap-t',
          start: span[0],
          end: span[1],
          from: low.slice(span[0], span[1]),
          to: 'ɾ',
          label: 't→ɾ',
          title: '美音闪音浊化：元音间轻读 t/d 轻弹近似 d (/ɾ/)'
        };
      }
    }

    return null;
  }

  function _canCrossWordFlapT(wordLow) {
    const w = String(wordLow || '').toLowerCase();
    if (w.length < 2 || !w.endsWith('t')) return false;
    if (SP_SILENT_T_WORDS.has(w)) return false;
    // Preceded by vowel, r (part/sort/start), or silent gh (right/night/light)
    return /(?:[aeiouy]|r|gh)t$/.test(w);
  }

  // ---- Core Connected-Speech Analyzer ----

  function analyzeConnectedSpeech(text, opts) {
    const o = opts || {};
    const rawText = String(text || '');
    const accent = getActivePhoneticAccent(o);
    const usMode = isUsAccent(accent);
    const preserveShadow = Boolean(o.preserveShadowMarkup);

    const tokens = [];
    // Tokenize preserving *stress* markers when preserveShadowMarkup is true
    const re = preserveShadow
      ? /(\*[^*]+\*|[a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z*]+)/g
      : /([a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z]+)/g;

    let match;
    while ((match = re.exec(rawText)) !== null) {
      const seg = match[0];
      if (!seg) continue;
      if (preserveShadow && seg.startsWith('*') && seg.endsWith('*') && seg.length >= 3) {
        const inner = seg.slice(1, -1);
        const subRe = /([a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z]+)/g;
        let sm;
        while ((sm = subRe.exec(inner)) !== null) {
          const s = sm[0];
          if (/^[a-zA-Z]/.test(s)) {
            tokens.push({
              type: 'word',
              raw: s,
              lower: s.replace(/’/g, "'").toLowerCase(),
              stressed: true,
              weakIpa: '',
              voicing: null,
              elidedFinal: null,
              crossFlapEnd: false,
              assimRole: ''
            });
          } else {
            tokens.push({
              type: 'sep',
              raw: s,
              hasPunct: /[.,!?;:—–\-\n/()[\]"]/.test(s),
              isSlash: /\//.test(s),
              junction: null
            });
          }
        }
      } else if (/^[a-zA-Z]/.test(seg)) {
        tokens.push({
          type: 'word',
          raw: seg,
          lower: seg.replace(/’/g, "'").toLowerCase(),
          stressed: false,
          weakIpa: '',
          voicing: null,
          elidedFinal: null,
          crossFlapEnd: false,
          assimRole: ''
        });
      } else {
        tokens.push({
          type: 'sep',
          raw: seg,
          hasPunct: /[.,!?;:—–\n/()[\]"]/.test(seg) || /--/.test(seg),
          isSlash: /\//.test(seg),
          junction: null
        });
      }
    }

    const wordIndices = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'word') wordIndices.push(i);
    }

    const items = {
      links: [],
      weaks: [],
      voicings: [],
      elisions: [],
      assimilations: []
    };

    const summary = {
      linkCount: 0,
      rLinkCount: 0,
      glideCount: 0,
      weakCount: 0,
      voicingCount: 0,
      flapCount: 0,
      elisionCount: 0,
      assimilationCount: 0,
      totalMarks: 0
    };

    // Pass 1: Word-internal voicing (s-cluster + US intervocalic flap-T)
    for (let wi = 0; wi < wordIndices.length; wi++) {
      const tok = tokens[wordIndices[wi]];
      const v = detectWordVoicing(tok.raw, accent);
      if (v) {
        tok.voicing = v;
        if (v.kind === 'flap-t') summary.flapCount++;
        else summary.voicingCount++;
        items.voicings.push({ word: tok.raw, match: tok.raw.slice(v.start, v.end), to: v.to, kind: v.kind });
      }
    }

    // Pass 2: Adjacent word-pair junctions (linking, assimilation, unreleased stops, cross-word US flap-T)
    for (let wi = 0; wi < wordIndices.length - 1; wi++) {
      const idxA = wordIndices[wi];
      const idxB = wordIndices[wi + 1];
      if (idxB !== idxA + 2) continue;
      const sep = tokens[idxA + 1];
      if (!sep || sep.type !== 'sep' || sep.hasPunct || !/^\s+$/.test(sep.raw)) continue;

      const tokA = tokens[idxA];
      const tokB = tokens[idxB];
      const lowA = tokA.lower;
      const lowB = tokB.lower;
      const finA = classifyFinalSound(lowA);
      const nextVowel = startsWithVowelSound(lowB, accent);

      // 2a. Assimilation (t + y -> tʃ, d + y -> dʒ)
      if ((finA.stopChar === 't' || finA.stopChar === 'd') && SP_ASSIM_Y_WORDS.has(lowB)) {
        const isT = finA.stopChar === 't';
        const rule = isT ? 't+y→tʃ' : 'd+y→dʒ';
        sep.junction = {
          kind: isT ? 'assim-ty' : 'assim-dy',
          symbol: '‿',
          label: rule,
          title: isT ? '同化：t + y 自然连读近 /tʃ/' : '同化：d + y 自然连读近 /dʒ/'
        };
        tokA.assimRole = 'end';
        tokB.assimRole = 'start';
        summary.assimilationCount++;
        items.assimilations.push({ from: tokA.raw, to: tokB.raw, rule });
        continue;
      }

      // 2b. Vowel-initial next word -> r-linking, C+V linking (with optional US cross-word flap-T), or V+V glide
      if (nextVowel) {
        if (finA.kind === 'r') {
          sep.junction = {
            kind: 'rlink',
            symbol: '‿',
            label: 'r-连读',
            title: 'r-连读 (词尾 r 与下词元音平滑连读)'
          };
          summary.linkCount++;
          summary.rLinkCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: 'rlink', symbol: '‿' });
          continue;
        }
        if (finA.kind === 'stop' || finA.kind === 'consonant') {
          const isCrossFlap = _canCrossWordFlapT(lowA);
          if (isCrossFlap && usMode) {
            tokA.crossFlapEnd = true;
            summary.flapCount++;
            items.voicings.push({ word: tokA.raw, match: tokA.raw.slice(-1), to: 'ɾ', kind: 'flap-cross' });
          }
          sep.junction = {
            kind: 'cv',
            symbol: '‿',
            label: '连读',
            title: isCrossFlap && !usMode
              ? '连读 (辅音+元音平滑拼读；美音中此 t 常轻弹为闪音 /ɾ/)'
              : '连读 (辅音+元音平滑拼读)'
          };
          summary.linkCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: 'cv', symbol: '‿' });
          continue;
        }
        if (finA.kind === 'glide-w' || finA.kind === 'glide-j') {
          const isW = finA.kind === 'glide-w';
          const sym = isW ? '‿ʷ' : '‿ʲ';
          sep.junction = {
            kind: finA.kind,
            symbol: sym,
            label: isW ? 'w-滑音' : 'j-滑音',
            title: isW ? '元音间滑音连读 (微弱 /w/ 过渡)' : '元音间滑音连读 (微弱 /j/ 过渡)'
          };
          summary.linkCount++;
          summary.glideCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: finA.kind, symbol: sym });
          continue;
        }
      } else {
        // 2c. Consonant-initial next word + Stop-ending word A -> Unreleased Stop / Elision
        if (finA.kind === 'stop' && finA.stopChar && tokA.raw.length >= 2) {
          const nextFirst = lowB[0] || '';
          const sameCons = nextFirst === finA.stopChar ||
            (finA.stopChar === 'k' && nextFirst === 'c' && /^c[aourl]/.test(lowB));
          tokA.elidedFinal = {
            letter: tokA.raw.slice(-1),
            sameConsonant: sameCons,
            title: sameCons
              ? '同辅音合并失爆（前音蓄势、后音合一发出）'
              : '不完全爆破/失爆：舌位到位只做口型不送气'
          };
          summary.elisionCount++;
          items.elisions.push({ word: tokA.raw, letter: tokA.raw.slice(-1), next: tokB.raw, sameConsonant: sameCons });
        }
      }
    }

    // Pass 3: Weak Forms (skip single-word texts, clause/sentence-final positions, ALL-CAPS emphasis, *stressed*)
    if (wordIndices.length > 1) {
      for (let wi = 0; wi < wordIndices.length; wi++) {
        const idx = wordIndices[wi];
        const tok = tokens[idx];
        const low = tok.lower;
        if (!Object.prototype.hasOwnProperty.call(SP_WEAK_FORMS, low)) continue;
        if (tok.stressed) continue;
        // Skip ALL-CAPS emphasis (length >= 2 so sentence-initial "A" is still weak!)
        if (tok.raw.length >= 2 && tok.raw === tok.raw.toUpperCase()) continue;
        // Skip sentence/clause-final position (last word or followed immediately by punctuation / slash)
        if (wi === wordIndices.length - 1) continue;
        const nextSep = tokens[idx + 1];
        if (!nextSep || nextSep.type !== 'sep' || nextSep.hasPunct || nextSep.isSlash) continue;

        let weakIpa = SP_WEAK_FORMS[low];
        const nextTok = tokens[wordIndices[wi + 1]];
        if (nextTok && startsWithVowelSound(nextTok.lower, accent)) {
          if (low === 'the') weakIpa = '/ði/';
          else if (low === 'to') weakIpa = '/tu/';
        }
        tok.weakIpa = weakIpa;
        summary.weakCount++;
        items.weaks.push({ word: tok.raw, ipa: weakIpa });
      }
    }

    summary.totalMarks =
      summary.linkCount +
      summary.weakCount +
      summary.voicingCount +
      summary.flapCount +
      summary.elisionCount +
      summary.assimilationCount;

    return { text: rawText, accent, tokens, summary, items };
  }

  function _renderWordTokenHtml(tok, opts) {
    const raw = tok.raw;
    const len = raw.length;
    const compact = Boolean(opts && opts.compact);
    const showWeakIpa = Boolean(opts && opts.showWeakIpa && !compact);

    // Build character-level spans safely without overlapping ranges
    let innerHtml = '';
    const hasElide = Boolean(tok.elidedFinal && len >= 2);
    const hasCrossFlap = Boolean(tok.crossFlapEnd && len >= 2 && !hasElide);
    const tailReserved = (hasElide || hasCrossFlap) ? 1 : 0;
    const bodyEnd = len - tailReserved;

    if (tok.voicing && tok.voicing.end <= bodyEnd) {
      const v = tok.voicing;
      const before = _spEscHtml(raw.slice(0, v.start));
      const mid = _spEscHtml(raw.slice(v.start, v.end));
      const after = _spEscHtml(raw.slice(v.end, bodyEnd));
      const isFlap = v.kind === 'flap-t';
      const vTag = v.label || (isFlap ? 't→ɾ' : '浊化');
      const vHtml = `<span class="sp-ph-voice${isFlap ? ' is-flap' : ''}" role="button" tabindex="0" data-phon-tip="${_spEscHtml(v.title)}" data-phon-tag="${_spEscHtml(vTag)}" data-phon-kind="${isFlap ? 'flap' : 'voice'}" title="${_spEscHtml(v.title)}">${mid}<sub class="sp-ph-sub${isFlap ? ' is-flap' : ''}">→${_spEscHtml(v.to)}</sub></span>`;
      innerHtml = before + vHtml + after;
    } else {
      innerHtml = _spEscHtml(raw.slice(0, bodyEnd));
    }

    if (hasElide) {
      const el = tok.elidedFinal;
      innerHtml += `<span class="sp-ph-elide${el.sameConsonant ? ' is-same' : ''}" role="button" tabindex="0" data-phon-tip="${_spEscHtml(el.title)}" data-phon-tag="失爆 (${_spEscHtml(el.letter)})" data-phon-kind="elide" title="${_spEscHtml(el.title)}">(${_spEscHtml(el.letter)})</span>`;
    } else if (hasCrossFlap) {
      const ch = _spEscHtml(raw.slice(-1));
      const flapTitle = `美音跨词闪音：元音间 t 连读轻弹近似 d (${raw}→ɾ)`;
      innerHtml += `<span class="sp-ph-voice is-flap" role="button" tabindex="0" data-phon-tip="${_spEscHtml(flapTitle)}" data-phon-tag="t→ɾ" data-phon-kind="flap" title="${_spEscHtml(flapTitle)}">${ch}<sub class="sp-ph-sub is-flap">→ɾ</sub></span>`;
    }

    if (tok.assimRole === 'end' && !hasElide && !hasCrossFlap) {
      innerHtml = `<span class="sp-ph-assim-word">${innerHtml}</span>`;
    }

    if (tok.weakIpa) {
      const tip = `弱读 ${tok.weakIpa}（轻快带过，不重读）`;
      const subIpa = showWeakIpa ? `<sub class="sp-ph-weak-ipa">${_spEscHtml(tok.weakIpa)}</sub>` : '';
      innerHtml = `<span class="sp-ph-weak" role="button" tabindex="0" data-phon-tip="${_spEscHtml(tip)}" data-phon-tag="弱读 ${_spEscHtml(tok.weakIpa)}" data-phon-kind="weak" title="${_spEscHtml(tip)}">${innerHtml}${subIpa}</span>`;
    }

    if (tok.stressed && opts && opts.preserveShadowMarkup) {
      innerHtml = `<u class="sp-stress">${innerHtml}</u>`;
    }

    return innerHtml;
  }

  function renderConnectedSpeechHtml(text, opts) {
    const o = opts || {};
    const analysis = analyzeConnectedSpeech(text, o);
    const parts = [];
    for (let i = 0; i < analysis.tokens.length; i++) {
      const tok = analysis.tokens[i];
      if (tok.type === 'word') {
        parts.push(_renderWordTokenHtml(tok, o));
      } else if (tok.junction) {
        const j = tok.junction;
        if (j.kind === 'assim-ty' || j.kind === 'assim-dy') {
          parts.push(`<span class="sp-ph-assim" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="同化 ${_spEscHtml(j.label)}" data-phon-kind="assim" title="${_spEscHtml(j.title)}">‿<sub class="sp-ph-sub is-assim">${_spEscHtml(j.label)}</sub></span><wbr>`);
        } else if (j.kind === 'glide-w' || j.kind === 'glide-j') {
          parts.push(`<span class="sp-ph-link is-glide" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="glide" title="${_spEscHtml(j.title)}">${_spEscHtml(j.symbol)}</span><wbr>`);
        } else if (j.kind === 'rlink') {
          parts.push(`<span class="sp-ph-link is-rlink" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="link" title="${_spEscHtml(j.title)}">‿</span><wbr>`);
        } else {
          parts.push(`<span class="sp-ph-link" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="link" title="${_spEscHtml(j.title)}">‿</span><wbr>`);
        }
      } else if (o.preserveShadowMarkup && tok.isSlash) {
        parts.push(_spEscHtml(tok.raw).replace(/\s*\/\s*/g, ' <span class="sp-slash">/</span> '));
      } else {
        parts.push(_spEscHtml(tok.raw));
      }
    }
    return parts.join('');
  }

  // ---- Universal Legend Bar ----

  function renderSpeakingPhoneticLegendHtml(opts) {
    const o = opts || {};
    const accent = getActivePhoneticAccent(o);
    const us = isUsAccent(accent);
    const compactCls = o.compact ? ' is-compact' : '';
    const mkLeg = (tip, tag, kind, symCls, symTxt, labelTxt) =>
      `<span class="sp-leg-item" role="button" tabindex="0" data-phon-tip="${_spEscHtml(tip)}" data-phon-tag="${_spEscHtml(tag)}" data-phon-kind="${_spEscHtml(kind)}" title="${_spEscHtml(tip)}"><span class="sp-leg-sym ${symCls}">${symTxt}</span>${labelTxt}</span>`;
    const items = [
      mkLeg('主重音符号', 'ˈ 重音', 'ipa', 'is-ipa', 'ˈ', '重音'),
      mkLeg('国际音标（牛津离线词典优先）', '/IPA/ 音标', 'ipa', 'is-ipa', '/IPA/', '音标'),
      mkLeg('辅音+元音 / r-连读 / 滑音连读', '‿ 连读', 'link', 'is-link', '‿', '连读'),
      mkLeg('功能词轻快带过不重读', '弱读 /ə/', 'weak', 'is-weak', '灰字', '弱读/ə/'),
      mkLeg(us ? 's后清辅音不送气浊化 + 美音元音间闪音 t→ɾ' : 's后重读清辅音不送气浊化（如 st→sd, sp→sb, sk→sg）', us ? 't→d/ɾ 浊化/闪音' : 't→d 浊化', 'voice', 'is-voice', us ? 't→d/ɾ' : 't→d', us ? '浊化/闪音' : '浊化'),
      mkLeg('爆破音遇辅音只做口型不送气', '(t) 失爆', 'elide', 'is-elide', '(t)', '失爆'),
      mkLeg('t+y→tʃ / d+y→dʒ 自然同化', 't+y→tʃ 同化', 'assim', 'is-assim', 't+y→tʃ', '同化')
    ];
    if (o.includePause !== false) {
      items.push(mkLeg('意群自然换气停顿', '/ 停顿', 'link', 'is-slash', '/', '停顿'));
    }
    return `<div class="sp-ph-legend${compactCls}" role="note" aria-label="通识语音标注图例">${items.join('<span class="sp-leg-dot">·</span>')}</div>`;
  }

  // ---- Key Pronunciation Word Extractor & Clickable IPA Chips ----

  function _collectRawStrings(textOrItems) {
    const out = [];
    const walk = x => {
      if (!x) return;
      if (typeof x === 'string') {
        out.push(x);
      } else if (Array.isArray(x)) {
        for (let i = 0; i < x.length; i++) walk(x[i]);
      } else if (typeof x === 'object') {
        if (typeof x.phrase === 'string') out.push(x.phrase);
        if (typeof x.w === 'string') out.push(x.w);
        if (typeof x.text === 'string') out.push(x.text);
      }
    };
    walk(textOrItems);
    return out;
  }

  function extractKeyPronunciationWords(textOrItems, maxCount, opts) {
    const limit = Math.max(1, Number(maxCount) || 6);
    const accent = getActivePhoneticAccent(opts);
    const texts = _collectRawStrings(textOrItems);
    if (!texts.length) return [];

    const full = texts.join(' ');
    const rawWords = full.match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || [];
    if (!rawWords.length) return [];

    const buildCandidates = strictStop => {
      const seen = new Map();
      let order = 0;
      for (let i = 0; i < rawWords.length; i++) {
        const wRaw = rawWords[i];
        const low = wRaw.replace(/’/g, "'").toLowerCase();
        if (low.length < 2) continue;
        if (strictStop && SP_IPA_STOP_WORDS.has(low)) continue;
        if (!strictStop && SP_PURE_FUNC_WORDS.has(low)) continue;
        if (low.includes("'")) continue;
        if (seen.has(low)) continue;

        const ipaMeta = lookupSpeakingIpaMeta(low, { accent });
        const voicing = detectWordVoicing(wRaw, accent);
        let score = 0;
        if (voicing && voicing.kind === 's-cluster') score += 4;
        else if (voicing && voicing.kind === 'flap-t') score += 2;
        if (SP_TRICKY_IPA_SET.has(low)) score += 3;
        if (low.length >= 8) score += 3;
        else if (low.length >= 6) score += 2;
        else if (low.length >= 4) score += 1;
        if (ipaMeta.ipa) score += 1;

        seen.set(low, {
          word: low,
          lower: low,
          ipa: ipaMeta.ipa,
          source: ipaMeta.source,
          voicing,
          score,
          order: order++
        });
      }
      const arr = Array.from(seen.values());
      arr.sort((a, b) => (b.score - a.score) || (a.order - b.order));
      return arr.slice(0, limit);
    };

    const primary = buildCandidates(true);
    if (primary.length > 0) return primary;
    return buildCandidates(false);
  }

  function renderSpeakingIpaChipsHtml(textOrItems, opts) {
    const o = opts || {};
    const variant = o.variant || 'glossary'; // 'glossary' | 'inline' | 'flash' | 'preview'
    const maxCount = Number(o.maxCount) || (variant === 'glossary' ? 10 : (variant === 'flash' ? 4 : 3));
    const accent = getActivePhoneticAccent(o);
    const words = extractKeyPronunciationWords(textOrItems, maxCount, { accent });
    if (!words.length) return '';

    const hasVisible = words.some(it => Boolean(it.ipa));

    if (variant === 'inline' || variant === 'preview') {
      const tokensHtml = words.map(it => {
        const pendingCls = it.ipa ? '' : ' is-pending';
        return `<span class="sp-ipa-token${pendingCls}" data-ipa-word="${_spEscHtml(it.lower)}" data-ipa-src="${_spEscHtml(it.source)}" data-speak-word="${_spEscHtml(it.lower)}" title="点击朗读 ${_spEscHtml(it.lower)}"><span class="sp-ipa-w">${_spEscHtml(it.word)}</span> <span class="sp-ipa-val">${_spEscHtml(it.ipa)}</span></span>`;
      }).join('');
      const cls = variant === 'preview' ? 'sp-preview-ipa-line' : 'sp-chip-ipa-line';
      return `<div class="${cls}${hasVisible ? '' : ' is-empty'}">${tokensHtml}</div>`;
    }

    const chipsHtml = words.map(it => {
      const pendingCls = it.ipa ? '' : ' is-pending';
      const vBadge = it.voicing ? `<span class="sp-ipa-vbadge${it.voicing.kind === 'flap-t' ? ' is-flap' : ''}" title="${_spEscHtml(it.voicing.title)}">${_spEscHtml(it.voicing.label)}</span>` : '';
      return `<button type="button" class="sp-ipa-chip${pendingCls}" data-ipa-word="${_spEscHtml(it.lower)}" data-ipa-src="${_spEscHtml(it.source)}" data-speak-word="${_spEscHtml(it.lower)}" title="点击朗读 ${_spEscHtml(it.lower)}${it.voicing ? ` · ${it.voicing.title}` : ''}"><span class="sp-ipa-chip-w">${_spEscHtml(it.word)}</span><span class="sp-ipa-val">${_spEscHtml(it.ipa)}</span>${vBadge}</button>`;
    }).join('');
    const wrapCls = variant === 'flash' ? 'sp-ipa-glossary is-flash' : 'sp-ipa-glossary';
    return `<div class="${wrapCls}${hasVisible ? '' : ' is-empty'}">${chipsHtml}</div>`;
  }

  // ---- Phrase Chip Helper (preserves markup on click/ASR toggle!) ----

  function renderSpeakingPhraseEnHtml(phrase, used, showPhonetics, opts) {
    const mark = used ? '✓' : '○';
    if (showPhonetics === false) {
      return `<span class="sp-chip-mark">${mark}</span><span class="sp-ph-inline">${_spEscHtml(phrase)}</span>`;
    }
    const annotated = renderConnectedSpeechHtml(phrase, Object.assign({ compact: true }, opts || {}));
    return `<span class="sp-chip-mark">${mark}</span><span class="sp-ph-inline">${annotated}</span>`;
  }

  function updateSpeakingPhraseChipEnEl(enEl, phrase, used, showPhonetics, opts) {
    if (!enEl) return;
    enEl.innerHTML = renderSpeakingPhraseEnHtml(phrase, used, showPhonetics, opts);
  }

  // ---- Asynchronous Oxford Shard DOM Hydration (Zero Re-Render!) ----

  function _applyIpaToNode(el, ipa, src) {
    if (!el || !ipa) return;
    const valEl = (typeof el.querySelector === 'function' ? el.querySelector('.sp-ipa-val') : null) || el;
    valEl.textContent = ipa;
    if (el.setAttribute) el.setAttribute('data-ipa-src', src || 'dict');
    if (el.classList) el.classList.remove('is-pending');
    const parent = el.parentElement || el.parentNode;
    if (parent && parent.classList) parent.classList.remove('is-empty');
  }

  function hydrateSpeakingIpaDom(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return;
    const nodes = rootEl.querySelectorAll('[data-ipa-word]');
    if (!nodes || !nodes.length) return;

    const pendingWords = new Set();
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const w = (el.dataset && el.dataset.ipaWord) || (el.getAttribute && el.getAttribute('data-ipa-word')) || '';
      const src = (el.dataset && el.dataset.ipaSrc) || (el.getAttribute && el.getAttribute('data-ipa-src')) || '';
      if (!w || src === 'dict') continue;
      if (typeof lookupDictIpaSync === 'function') {
        const hit = lookupDictIpaSync(w);
        if (hit) {
          _applyIpaToNode(el, hit, 'dict');
          continue;
        }
      }
      pendingWords.add(w);
    }

    if (!pendingWords.size || typeof ensureDictIpaWords !== 'function') return;
    ensureDictIpaWords(Array.from(pendingWords), loaded => {
      if (!loaded) return;
      if (rootEl.isConnected === false) return;
      const freshNodes = rootEl.querySelectorAll('[data-ipa-word]');
      for (let i = 0; i < freshNodes.length; i++) {
        const el = freshNodes[i];
        const w = (el.dataset && el.dataset.ipaWord) || (el.getAttribute && el.getAttribute('data-ipa-word')) || '';
        const src = (el.dataset && el.dataset.ipaSrc) || (el.getAttribute && el.getAttribute('data-ipa-src')) || '';
        if (!w || src === 'dict') continue;
        const hit = lookupDictIpaSync(w);
        if (hit) _applyIpaToNode(el, hit, 'dict');
      }
    });
  }

  // ---- Speaking Phonetics Preference Persistence ----

  function _readSpPhoneticsLs() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const raw = localStorage.getItem(SP_PHONETICS_LS_KEY);
        if (raw) {
          const obj = JSON.parse(raw);
          if (obj && typeof obj === 'object') return obj;
        }
      }
    } catch (e) {}
    return {};
  }

  function getSpeakingPhoneticsEnabled(st, key) {
    const k = key === 'shadowPhonetics' ? 'shadowPhonetics' : 'showPhonetics';
    if (st && typeof st[k] === 'boolean') return st[k];
    const memKey = k === 'shadowPhonetics' ? 'spShadowPhonetics' : 'spShowPhonetics';
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && typeof localState.uiMemory[memKey] === 'boolean') {
      if (st) st[k] = localState.uiMemory[memKey];
      return localState.uiMemory[memKey];
    }
    const ls = _readSpPhoneticsLs();
    if (typeof ls[k] === 'boolean') {
      if (st) st[k] = ls[k];
      return ls[k];
    }
    if (st) st[k] = true;
    return true;
  }

  function setSpeakingPhoneticsEnabled(st, key, val) {
    const k = key === 'shadowPhonetics' ? 'shadowPhonetics' : 'showPhonetics';
    const b = Boolean(val);
    if (st) st[k] = b;
    const memKey = k === 'shadowPhonetics' ? 'spShadowPhonetics' : 'spShowPhonetics';
    try {
      if (typeof saveUiMemory === 'function') saveUiMemory({ [memKey]: b });
    } catch (e) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const cur = _readSpPhoneticsLs();
        cur[k] = b;
        localStorage.setItem(SP_PHONETICS_LS_KEY, JSON.stringify(cur));
      }
    } catch (e) {}
    return b;
  }

  // ---- Pronunciation Study Section Composer (for 05-exam-shell.js) ----

  function renderSpeakingPronunciationGuideHtml(card, opts) {
    if (!card || typeof card !== 'object') return '';
    const o = opts || {};
    const accent = getActivePhoneticAccent(o);

    const questions = typeof parseSpeakingQuestions === 'function'
      ? parseSpeakingQuestions(card)
      : (Array.isArray(card.questions) ? card.questions.filter(Boolean) : []);
    const part = typeof detectSpeakingPart === 'function'
      ? detectSpeakingPart(card)
      : (questions.length > 1 ? 'P1' : 'P2');
    const isMultiQ = typeof o.isMultiQ === 'boolean'
      ? o.isMultiQ
      : (part !== 'P2' && questions.length > 1);
    const qi = isMultiQ
      ? Math.min(Math.max(0, questions.length - 1), Math.max(0, Number(o.qIdx) || 0))
      : 0;
    const qLabel = o.qLabel || (isMultiQ ? `Q${qi + 1}` : '');

    // 1. Universal Legend Bar
    const legendHtml = renderSpeakingPhoneticLegendHtml({ accent, compact: false, includePause: true });

    // 2. Key-word IPA Glossary & Connected-Speech Demos strictly scoped to the active question
    const textPool = [];
    const matchedIdioms = typeof resolveSpeakingIdiomsForQuestion === 'function'
      ? resolveSpeakingIdiomsForQuestion(card, qi).matched
      : (Array.isArray(card.idioms) ? card.idioms : []);
    matchedIdioms.forEach(it => { if (it && it.phrase) textPool.push(it.phrase); });

    const stances = [];
    if (Array.isArray(card.shadowScripts)) {
      const targetGrp = card.shadowScripts.find(grp => grp && Number(grp.qIdx) === qi)
        || (!isMultiQ ? card.shadowScripts[0] : null);
      if (targetGrp && Array.isArray(targetGrp.stances) && targetGrp.stances.length) {
        targetGrp.stances.forEach(st => {
          if (st && (st.marked || st.text)) stances.push(st);
        });
      }
    }

    const matchedVers = typeof resolveSpeakingVersionsForQuestion === 'function'
      ? resolveSpeakingVersionsForQuestion(card, qi).matched
      : (Array.isArray(card.versions) ? card.versions.filter(v => v && v.text) : []);

    const makeStanceDemo = st => {
      const txt = st.marked || st.text || '';
      const rawLbl = st.label || '跟读示范';
      const demoLbl = (qLabel && !new RegExp(`\\b${qLabel}\\b`, 'i').test(rawLbl))
        ? `${qLabel} · ${rawLbl}`
        : rawLbl;
      return { label: demoLbl, text: txt, poolText: st.text || txt, isShadow: true };
    };
    const makeVerDemo = v => {
      const sents = typeof splitSpeakingShadowSentences === 'function'
        ? splitSpeakingShadowSentences(v.text)
        : String(v.text).split(/(?<=[.!?])\s+/);
      const firstSentences = sents.slice(0, 2).join(' ');
      return {
        label: v.tag || (qLabel ? `${qLabel} 范答语流示范` : '范答语流示范'),
        text: firstSentences,
        poolText: v.text,
        isShadow: false
      };
    };

    const rawStIdx = Number(o.shadowStanceIdx);
    const totalShadowOpts = stances.length + matchedVers.length;
    const clampedOptIdx = (!isNaN(rawStIdx) && rawStIdx >= 0 && rawStIdx < totalShadowOpts) ? Math.floor(rawStIdx) : 0;
    const isBand8Selected = stances.length > 0 && clampedOptIdx >= stances.length;

    const shadowDemoTexts = [];
    const fallbackDemos = [];

    if (isBand8Selected) {
      // User selected a Band 8.0+ option in the shadowing stance bar: prioritize it first in demos & IPA glossary
      const selVerIdx = clampedOptIdx - stances.length;
      const orderedVers = [matchedVers[selVerIdx], ...matchedVers.filter((_, idx) => idx !== selVerIdx)];
      orderedVers.forEach((v, idx) => {
        const d = makeVerDemo(v);
        textPool.push(d.poolText);
        if (idx === 0 || shadowDemoTexts.length < 2) shadowDemoTexts.push(d);
      });
      if (stances.length) {
        const s0 = makeStanceDemo(stances[0]);
        if (shadowDemoTexts.length < 2) {
          shadowDemoTexts.push(s0);
          textPool.push(s0.poolText);
        }
      }
    } else {
      if (stances.length) {
        const activeStIdx = clampedOptIdx < stances.length ? clampedOptIdx : 0;
        const activeDemo = makeStanceDemo(stances[activeStIdx]);
        textPool.push(activeDemo.poolText);
        shadowDemoTexts.push(activeDemo);
        stances.forEach((st, idx) => {
          if (idx === activeStIdx) return;
          fallbackDemos.push(makeStanceDemo(st));
        });
      }
      matchedVers.forEach(v => {
        const d = makeVerDemo(v);
        textPool.push(d.poolText);
        if (shadowDemoTexts.length < 2) shadowDemoTexts.push(d);
      });
      while (shadowDemoTexts.length < 2 && fallbackDemos.length) {
        const extra = fallbackDemos.shift();
        shadowDemoTexts.push(extra);
        textPool.push(extra.poolText);
      }
    }

    const activeQText = (questions[qi] && String(questions[qi]).trim()) || '';
    if (!textPool.length && activeQText) textPool.push(activeQText);
    if (!shadowDemoTexts.length && activeQText) {
      shadowDemoTexts.push({
        label: qLabel ? `${qLabel} 考官原问语流` : '考官原问语流',
        text: activeQText,
        isShadow: false
      });
    }

    const glossaryHtml = renderSpeakingIpaChipsHtml(textPool, { variant: 'glossary', maxCount: 12, accent });
    const demoHtml = shadowDemoTexts.length
      ? `<div class="sp-ph-demo-list">${shadowDemoTexts.map(d => {
          const cleanMarked = d.isShadow && typeof normalizeShadowStressCase === 'function' ? normalizeShadowStressCase(d.text) : d.text;
          const annotated = renderConnectedSpeechHtml(cleanMarked, { accent, preserveShadowMarkup: d.isShadow, compact: false, showWeakIpa: true });
          const rawSpeak = String(d.text).replace(/\*([^*]+)\*/g, '$1').replace(/\s*\/\s*/g, ' ').replace(/\s+/g, ' ').trim();
          return `<div class="sp-ph-demo-card"><div class="sp-ph-demo-head"><span class="sp-ph-demo-tag">${_spEscHtml(d.label)}</span>${typeof supportsTTS !== 'undefined' && supportsTTS ? `<button type="button" class="btn btn-sm" data-speak-text="${_spEscHtml(rawSpeak)}">🔊 试听</button>` : ''}</div><div class="sp-ph-demo-text">${annotated}</div></div>`;
        }).join('')}</div>`
      : '';

    const qPrefix = qLabel ? `${_spEscHtml(qLabel)} ` : '';
    return [
      legendHtml,
      glossaryHtml ? `<div class="sp-ph-sec"><div class="sp-ph-sec-title">🔤 ${qPrefix}重点词汇音标参考（点击单词发音）</div>${glossaryHtml}</div>` : '',
      demoHtml ? `<div class="sp-ph-sec"><div class="sp-ph-sec-title">〰️ ${qPrefix}语流连读与弱读示范</div>${demoHtml}</div>` : ''
    ].filter(Boolean).join('');
  }

  // ---- Touch-Friendly Anchored Phonetic Explanation Popover ([data-phon-tip]) ----

  let _spPhonTipEl = null;
  let _spPhonTipAnchor = null;

  function hideSpeakingPhoneticTip() {
    if (_spPhonTipAnchor) {
      if (_spPhonTipAnchor.classList) _spPhonTipAnchor.classList.remove('is-tip-active');
      if (typeof _spPhonTipAnchor.removeAttribute === 'function') _spPhonTipAnchor.removeAttribute('aria-expanded');
      _spPhonTipAnchor = null;
    }
    if (_spPhonTipEl) {
      _spPhonTipEl.classList.remove('open');
      _spPhonTipEl.hidden = true;
    }
  }

  function showSpeakingPhoneticTip(anchorEl) {
    if (typeof document === 'undefined' || !anchorEl) return false;
    const tip = (anchorEl.dataset && anchorEl.dataset.phonTip)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-tip') : '')
      || '';
    if (!tip) return false;

    if (_spPhonTipAnchor === anchorEl && _spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
      hideSpeakingPhoneticTip();
      return false;
    }

    hideSpeakingPhoneticTip();
    if (!_spPhonTipEl && document.body && typeof document.createElement === 'function') {
      _spPhonTipEl = document.getElementById('sp-phon-tip-pop');
      if (!_spPhonTipEl) {
        _spPhonTipEl = document.createElement('div');
        _spPhonTipEl.id = 'sp-phon-tip-pop';
        _spPhonTipEl.className = 'sp-phon-tip-pop';
        _spPhonTipEl.setAttribute('role', 'tooltip');
        _spPhonTipEl.setAttribute('aria-live', 'polite');
        _spPhonTipEl.hidden = true;
        document.body.appendChild(_spPhonTipEl);
      }
    }
    if (!_spPhonTipEl) return false;

    const tag = (anchorEl.dataset && anchorEl.dataset.phonTag)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-tag') : '')
      || '语音标注';
    const kind = (anchorEl.dataset && anchorEl.dataset.phonKind)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-kind') : '')
      || 'link';

    _spPhonTipEl.innerHTML = `<div class="sp-phon-tip-head"><span class="sp-phon-tip-tag is-${_spEscHtml(kind)}">${_spEscHtml(tag)}</span><button type="button" class="sp-phon-tip-close" aria-label="关闭语音解释">✕</button></div><div class="sp-phon-tip-body">${_spEscHtml(tip)}</div>`;
    _spPhonTipEl.hidden = false;
    _spPhonTipEl.classList.add('open');

    _spPhonTipAnchor = anchorEl;
    if (anchorEl.classList) anchorEl.classList.add('is-tip-active');
    if (typeof anchorEl.setAttribute === 'function') anchorEl.setAttribute('aria-expanded', 'true');

    if (typeof anchorEl.getBoundingClientRect === 'function' && typeof _spPhonTipEl.getBoundingClientRect === 'function') {
      const rect = anchorEl.getBoundingClientRect();
      const vw = (typeof window !== 'undefined' && window.innerWidth) || (document.documentElement && document.documentElement.clientWidth) || 390;
      const vh = (typeof window !== 'undefined' && window.innerHeight) || (document.documentElement && document.documentElement.clientHeight) || 844;
      const popRect = _spPhonTipEl.getBoundingClientRect();
      const popW = popRect.width || 240;
      const popH = popRect.height || 72;
      const margin = 10;
      const left = Math.max(margin, Math.min(vw - popW - margin, rect.left + rect.width / 2 - popW / 2));
      const placeAbove = rect.top >= popH + 14;
      const top = placeAbove
        ? Math.max(margin, rect.top - popH - 8)
        : Math.min(vh - popH - margin, rect.bottom + 8);
      _spPhonTipEl.style.left = `${Math.round(left)}px`;
      _spPhonTipEl.style.top = `${Math.round(top)}px`;
      _spPhonTipEl.classList.toggle('is-below', !placeAbove);
    }
    return true;
  }

  // ---- Delegated Click-to-Pronounce & Tap-to-Explain Listeners ----

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !document.__spPhoneticsWordSpeakBound) {
    document.__spPhoneticsWordSpeakBound = true;
    document.addEventListener('click', e => {
      const target = e.target;
      const targetEl = target && target.nodeType === 1 ? target : (target && target.parentElement);
      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        const closeBtn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('.sp-phon-tip-close') : null;
        if (closeBtn) {
          e.stopPropagation();
          hideSpeakingPhoneticTip();
          return;
        }
        if (target && _spPhonTipEl.contains && _spPhonTipEl.contains(target)) {
          return;
        }
      }

      const phonEl = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('[data-phon-tip]') : null;
      if (phonEl) {
        e.stopPropagation();
        showSpeakingPhoneticTip(phonEl);
        return;
      }

      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        hideSpeakingPhoneticTip();
      }

      const btn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('[data-speak-word]') : null;
      if (!btn) return;
      const w = (btn.dataset && btn.dataset.speakWord) || (btn.getAttribute && btn.getAttribute('data-speak-word')) || '';
      if (!w) return;
      e.stopPropagation();
      if (typeof speakWord === 'function') speakWord(w, { rate: 0.95 });
      else if (typeof speakText === 'function') speakText(w, { rate: 0.95 });
    });

    document.addEventListener('keydown', e => {
      if (!e || e.__folioEscHandled) return;
      const isEsc = typeof isEscapeLikeKey === 'function'
        ? isEscapeLikeKey(e)
        : Boolean(e.key === 'Escape' || (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period')));
      if (isEsc && _spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        e.__folioEscHandled = true;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        else if (typeof e.stopPropagation === 'function') e.stopPropagation();
        hideSpeakingPhoneticTip();
        return;
      }
      const targetEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
      if ((e.key === 'Enter' || e.key === ' ' || e.code === 'Space') && targetEl && typeof targetEl.closest === 'function') {
        const phonEl = targetEl.closest('[data-phon-tip]');
        if (phonEl && phonEl === targetEl) {
          e.preventDefault();
          e.stopPropagation();
          showSpeakingPhoneticTip(phonEl);
        }
      }
    });

    document.addEventListener('scroll', () => {
      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) hideSpeakingPhoneticTip();
    }, true);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', () => {
        if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) hideSpeakingPhoneticTip();
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.analyzeConnectedSpeech = analyzeConnectedSpeech;
    window.renderConnectedSpeechHtml = renderConnectedSpeechHtml;
    window.renderSpeakingPhoneticLegendHtml = renderSpeakingPhoneticLegendHtml;
    window.extractKeyPronunciationWords = extractKeyPronunciationWords;
    window.renderSpeakingIpaChipsHtml = renderSpeakingIpaChipsHtml;
    window.hydrateSpeakingIpaDom = hydrateSpeakingIpaDom;
    window.lookupSpeakingIpa = lookupSpeakingIpa;
    window.showSpeakingPhoneticTip = showSpeakingPhoneticTip;
    window.hideSpeakingPhoneticTip = hideSpeakingPhoneticTip;
  }
