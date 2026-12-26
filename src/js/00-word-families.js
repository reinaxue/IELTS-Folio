  // =========================================================================
  // IELTS Folio V7 — Word Inflections & Academic Word Family Engine
  // Curated OALD / Collins COBUILD morphology data (zero external deps)
  // Loaded inside main IIFE directly after 00-constants.js
  // =========================================================================

  // Additional UK/US spelling pairs supplementing UK_US_EQUIV in 00-constants.js (deduplicated)
  const WF_UK_US_RAW =
    'paralyse:paralyze|catalyse:catalyze|behavioural:behavioral|colourful:colorful|' +
    'colourless:colorless|favourable:favorable|unfavourable:unfavorable|favourite:favorite|' +
    'harbour:harbor|honourable:honorable|labourer:laborer|neighbourhood:neighborhood|odour:odor|' +
    'rumour:rumor|savour:savor|vapour:vapor|vigour:vigor|rigour:rigor|candour:candor|' +
    'splendour:splendor|glamour:glamor|litre:liter|calibre:caliber|meagre:meager|sombre:somber|' +
    'pretence:pretense|analogue:analog|enquire:inquire|enquiry:inquiry|enrolment:enrollment|' +
    'fulfilment:fulfillment|wilful:willful|instalment:installment|distil:distill|instil:instill|' +
    'cosy:cozy|archaeologist:archeologist|archaeological:archeological|aesthetic:esthetic|' +
    'anaesthesia:anesthesia|foetus:fetus|artefact:artifact|manoeuvre:maneuver|mould:mold|plough:plow|' +
    'scepticism:skepticism|sceptic:skeptic|tranquility:tranquillity|tranquilise:tranquilize|' +
    'marvellous:marvelous|counsellor:counselor|councillor:councilor|storey:story|tyre:tire|kerb:curb|' +
    'orientate:orient|preventative:preventive|speciality:specialty';

  let _wfUkUsMap = null;
  function getWfUkUsMap() {
    if (_wfUkUsMap) return _wfUkUsMap;
    _wfUkUsMap = new Map();
    const addPair = (a, b) => {
      if (!a || !b || a === b) return;
      if (!_wfUkUsMap.has(a)) _wfUkUsMap.set(a, new Set());
      if (!_wfUkUsMap.has(b)) _wfUkUsMap.set(b, new Set());
      _wfUkUsMap.get(a).add(b);
      _wfUkUsMap.get(b).add(a);
    };
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV) {
      Object.keys(UK_US_EQUIV).forEach(k => addPair(k, UK_US_EQUIV[k]));
    }
    const pairs = WF_UK_US_RAW.split('|');
    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i].split(':');
      if (p.length === 2) addPair(p[0], p[1]);
    }
    return _wfUkUsMap;
  }

  function wfGetSpellingVariants(wLow) {
    const out = new Set();
    const m = getWfUkUsMap();
    const direct = m.get(wLow);
    if (direct) direct.forEach(v => out.add(v));
    // Systematic -ise/-ize, -isation/-ization, -iser/-izer, -yse/-yze lookup variants
    if (/isation$/.test(wLow)) out.add(wLow.replace(/isation$/, 'ization'));
    else if (/ization$/.test(wLow)) out.add(wLow.replace(/ization$/, 'isation'));
    else if (/isations$/.test(wLow)) out.add(wLow.replace(/isations$/, 'izations'));
    else if (/izations$/.test(wLow)) out.add(wLow.replace(/izations$/, 'isations'));
    else if (/ised$/.test(wLow) && wLow.length >= 6) out.add(wLow.replace(/ised$/, 'ized'));
    else if (/ized$/.test(wLow) && wLow.length >= 6) out.add(wLow.replace(/ized$/, 'ised'));
    else if (/ising$/.test(wLow) && wLow.length >= 7) out.add(wLow.replace(/ising$/, 'izing'));
    else if (/izing$/.test(wLow) && wLow.length >= 7) out.add(wLow.replace(/izing$/, 'ising'));
    else if (/iser$/.test(wLow) && wLow.length >= 6) out.add(wLow.replace(/iser$/, 'izer'));
    else if (/izer$/.test(wLow) && wLow.length >= 6) out.add(wLow.replace(/izer$/, 'iser'));
    else if (/ises$/.test(wLow) && wLow.length >= 7 && !/(?:advise|advertise|arise|bruise|chastise|comprise|compromise|cruise|despise|devise|disguise|enterprise|exercise|franchise|improvise|incise|merchandise|paradise|praise|premise|promise|revise|supervise|surprise|televise|treatise)s$/.test(wLow)) {
      out.add(wLow.replace(/ises$/, 'izes'));
    } else if (/izes$/.test(wLow) && wLow.length >= 7 && !/(?:size|prize|seize|capsize)s$/.test(wLow)) {
      out.add(wLow.replace(/izes$/, 'ises'));
    } else if (/ise$/.test(wLow) && wLow.length >= 6 && !/(?:advise|arise|comprise|compromise|despise|devise|disguise|enterprise|exercise|franchise|improvise|incise|merchandise|premise|promise|revise|supervise|surprise|televise)$/.test(wLow)) {
      out.add(wLow.replace(/ise$/, 'ize'));
    } else if (/ize$/.test(wLow) && wLow.length >= 6) {
      out.add(wLow.replace(/ize$/, 'ise'));
    } else if (/yses$/.test(wLow) && wLow.length >= 7) out.add(wLow.replace(/yses$/, 'yzes'));
    else if (/yzes$/.test(wLow) && wLow.length >= 7) out.add(wLow.replace(/yzes$/, 'yses'));
    else if (/yse$/.test(wLow)) out.add(wLow.replace(/yse$/, 'yze'));
    else if (/yze$/.test(wLow)) out.add(wLow.replace(/yze$/, 'yse'));
    out.delete(wLow);
    return Array.from(out);
  }

  // Curated Academic Word Family Clusters (OALD / Collins COBUILD verified)
  // Format: 'word:pos:cn|word2:pos:cn|...' (zero fabricated forms)
  const WORD_FAMILY_CLUSTERS = `
abandon:v:放弃；遗弃|abandonment:n:放弃；放任|abandoned:adj:被遗弃的
able:adj:能够的|ability:n:能力；才能|unable:adj:不能的|inability:n:无能；无力|enable:v:使能够|disable:v:使残废|disabled:adj:残障的|disability:n:残障
abound:v:大量存在|abundance:n:丰富；充裕|abundant:adj:丰富的；充裕的|abundantly:adv:大量地
absent:adj:缺席的|absence:n:缺席；缺乏|absentee:n:缺席者|absenteeism:n:长期旷工/旷课
absolute:adj:绝对的|absolutely:adv:绝对地
absorb:v:吸收；理解|absorption:n:吸收；专注|absorbent:adj:吸水的|absorbing:adj:引人入胜的
abstract:adj:抽象的|abstraction:n:抽象概念|abstracted:adj:心不在焉的
academy:n:学院|academic:adj:学术的|academically:adv:在学术上|academia:n:学术界
accept:v:接受；认可|acceptable:adj:可接受的|unacceptable:adj:不可接受的|acceptance:n:接受；认可
access:n:通道|accessible:adj:易到达的|inaccessible:adj:难以到达的|accessibility:n:无障碍性
acclaim:v:赞誉；喝彩|acclaimed:adj:备受赞誉的|acclamation:n:热烈赞同
accommodate:v:容纳；适应|accommodation:n:住宿；调解|accommodating:adj:乐于助人的
account:n:账户；解释|accountant:n:会计师|accountancy:n:会计学|accountable:adj:负有责任的|accountability:n:问责制
accredit:v:授权；认可|accreditation:n:资格认证|accredited:adj:经认可的
accumulate:v:积累；积聚|accumulation:n:积累；积聚|accumulative:adj:累积的
accurate:adj:准确的|accuracy:n:准确性|accurately:adv:准确地|inaccurate:adj:不准确的|inaccuracy:n:不准确之处
accustom:v:使习惯于|accustomed:adj:习惯的|unaccustomed:adj:不习惯的
achieve:v:实现；达到|achievement:n:成就；达成|achievable:adj:可实现的|achiever:n:成功者
acid:n:酸；酸性的|acidity:n:酸度|acidic:adj:酸性的|acidification:n:酸化
acquaint:v:使熟悉|acquaintance:n:熟人；了解|acquainted:adj:熟悉的
acquire:v:获得；习得|acquisition:n:获得；收购|acquisitive:adj:贪得的
act:v:行动；表演|action:n:行动；举措|active:adj:积极的|inactive:adj:不活跃的|activity:n:活动|activate:v:激活|activator:n:活化剂|activist:n:活动家
adapt:v:适应；改编|adaptation:n:适应；改编本|adaptable:adj:适应力强的|adaptability:n:适应性|adaptive:adj:适应性的
add:v:增加；补充|addition:n:增加；加法|additional:adj:额外的|additionally:adv:此外|additive:n:添加剂
addict:n:上瘾者|addiction:n:上瘾；沉溺|addictive:adj:令人上瘾的|addicted:adj:成瘾的
adequate:adj:足够的|adequacy:n:充分性|adequately:adv:充分地|inadequate:adj:不足的|inadequacy:n:不足；缺陷
adjacent:adj:邻近的|adjacency:n:邻近
adjust:v:调整；适应|adjustment:n:调整；调节|adjustable:adj:可调节的
administer:v:管理；执行|administration:n:行政|administrative:adj:行政的|administrator:n:管理员
admit:v:承认；准入|admission:n:承认；入场费|admittance:n:准入权|admittedly:adv:诚然
adolescent:n:青少年|adolescence:n:青春期
adopt:v:采纳；收养|adoption:n:采纳；收养|adoptive:adj:收养的
advance:v:前进；推进|advanced:adj:先进的|advancement:n:进步；晋升
advantage:n:优势|advantageous:adj:有利的|disadvantage:n:缺点|disadvantaged:adj:弱势的
adventure:n:冒险；奇遇|adventurous:adj:爱冒险的|adventurer:n:冒险家
adverse:adj:不利的|adversity:n:逆境；困境|adversary:n:对手|adversely:adv:不利地
advertise:v:做广告|advertisement:n:广告|advertiser:n:广告商|advertising:n:广告业
advise:v:建议；忠告|advice:n:建议|adviser:n:顾问|advisory:adj:咨询的|advisable:adj:明智的
aeronautics:n:航空学|aeronautical:adj:航空的|aerospace:n:航空航天
affect:v:影响；打动|affection:n:喜爱；感情|affectionate:adj:深情的|unaffected:adj:未受影响的
afford:v:负担得起|affordable:adj:负担得起的|affordability:n:可负担性|unaffordable:adj:负担不起的
agent:n:代理人|agency:n:代理机构
aggravate:v:加重；激怒|aggravation:n:恶化；恼怒|aggravating:adj:恼人的
aggression:n:侵略|aggressive:adj:好斗的|aggressively:adv:猛烈地|aggressiveness:n:攻击性|aggressor:n:侵略者
agitate:v:鼓动|agitation:n:焦虑；鼓动|agitator:n:煽动者
agree:v:同意；一致|agreement:n:协议；一致|agreeable:adj:令人愉快的|disagree:v:不同意|disagreement:n:分歧
agriculture:n:农业；农学|agricultural:adj:农业的
alien:adj:外国的|alienate:v:疏远|alienation:n:疏离感|alienated:adj:疏离的
allergy:n:过敏症|allergic:adj:过敏的|allergen:n:过敏原
alleviate:v:缓解；减轻|alleviation:n:缓解；缓和
allocate:v:分配；划拨|allocation:n:分配；拨款|reallocate:v:重新分配
allow:v:允许；给予|allowance:n:津贴；限额|allowable:adj:允许的
alter:v:改变；改动|alteration:n:变更；改造|unaltered:adj:未改变的|inalterable:adj:不可改变的
alternate:v:交替；轮流|alternative:n:替代方案|alternatively:adv:或者；要不|alternation:n:交替
amaze:v:使惊奇|amazement:n:惊愕|amazing:adj:令人惊叹的|amazed:adj:大为惊奇的
ambiguous:adj:模棱两可的|ambiguity:n:歧义；含糊|ambiguously:adv:含糊地|unambiguous:adj:明确无误的
ambition:n:抱负；野心|ambitious:adj:有雄心的|ambitiously:adv:有雄心地
analogy:n:类比；比喻|analogous:adj:类似的|analogue:n:类似物
analyse:v:分析；剖析|analysis:n:分析|analyst:n:分析师|analytical:adj:分析的|analytically:adv:分析地
anatomy:n:解剖学|anatomical:adj:解剖学的|anatomist:n:解剖学家
anecdote:n:趣闻；轶事|anecdotal:adj:轶事的
angle:n:角；角度|angular:adj:有尖角的|triangle:n:三角形
animate:v:使生动|animated:adj:热烈的|animation:n:动画；活力|inanimate:adj:无生命的
announce:v:宣布；通报|announcement:n:公告；声明|announcer:n:播音员
annoy:v:使烦恼|annoyance:n:烦恼|annoying:adj:烦人的|annoyed:adj:恼怒的
annual:adj:每年的|annually:adv:每年地
anticipate:v:预期；预料|anticipation:n:预期；期盼|anticipated:adj:预期的|unanticipated:adj:意料之外的
antique:n:古董|antiquity:n:古代；古迹|antiquated:adj:过时的
anxious:adj:焦虑的|anxiety:n:焦虑；忧虑|anxiously:adv:焦急地
apparent:adj:明显的|apparently:adv:显然；据称
appear:v:出现；似乎|appearance:n:外观；出现|disappear:v:消失|disappearance:n:消失
apply:v:申请；应用|application:n:申请；应用|applicant:n:申请人|applicable:adj:适用的|appliance:n:家用电器
appoint:v:任命；约定|appointment:n:预约；任命|appointee:n:被任命者
appreciate:v:欣赏；感激|appreciation:n:欣赏；感激|appreciative:adj:赞赏的|appreciable:adj:显著的
approach:v:接近；处理|approachable:adj:平易近人的|unapproachable:adj:难以接近的
appropriate:adj:适当的|appropriately:adv:适当地|inappropriate:adj:不恰当的|appropriation:n:拨款；挪用
approve:v:批准；赞成|approval:n:批准；赞成|disapprove:v:不赞成|disapproval:n:反对；不满
approximate:adj:大约的|approximately:adv:大约|approximation:n:近似值
apt:adj:恰当的|aptitude:n:天资；潜能|aptly:adv:恰当地
arbitrary:adj:武断的|arbitrarily:adv:任意地|arbitrate:v:仲裁|arbitration:n:仲裁
archaeology:n:考古学|archaeologist:n:考古学家|archaeological:adj:考古学的
architect:n:建筑师|architecture:n:建筑学|architectural:adj:建筑学的
argue:v:争论；论证|argument:n:争论；论点|arguable:adj:可论证的|arguably:adv:可以说|argumentative:adj:爱争辩的
arrange:v:安排；整理|arrangement:n:安排；约定|arranged:adj:事先安排的|rearrange:v:重新安排
art:n:艺术；技艺|artist:n:艺术家|artistic:adj:艺术的|artistry:n:艺术技巧|artefact:n:人工制品
artificial:adj:人造的|artificially:adv:人为地|artificiality:n:人为性
aspire:v:渴望；追求|aspiration:n:志向；抱负|aspirational:adj:有抱负的
assemble:v:集合；组装|assembly:n:集会；装配|disassemble:v:拆卸
assert:v:断言；维护|assertion:n:主张；断言|assertive:adj:坚定自信的|assertiveness:n:果断自信
assess:v:评估；估算|assessment:n:评估；评价|assessor:n:评估员|reassess:v:重新评估
assign:v:分配；指派|assignment:n:作业；任务
assimilate:v:同化；吸收|assimilation:n:同化；吸收
assist:v:帮助；协助|assistance:n:援助；帮助|assistant:n:助手|assistantship:n:助教职位
associate:v:联想；交往|association:n:协会；关联|associated:adj:相关的
assume:v:假定；承担|assumption:n:假设；承担|unassuming:adj:谦逊低调的
assure:v:向…保证|assurance:n:保证；自信|assured:adj:有把握的|reassure:v:使安心|reassurance:n:安慰
astonish:v:使十分惊讶|astonishment:n:惊讶|astonishing:adj:令人震惊的|astonished:adj:吃惊的
astound:v:使震惊|astounding:adj:令人震惊的|astounded:adj:大为震惊的
astronomy:n:天文学|astronomer:n:天文学家|astronomical:adj:天文学的|astronaut:n:宇航员
athlete:n:运动员|athletic:adj:运动的|athletics:n:田径运动
atmosphere:n:大气层|atmospheric:adj:大气的
attach:v:附上；依恋|attachment:n:附件；依恋|attached:adj:附着的|detach:v:分离；拆卸|detached:adj:超然的|detachment:n:超然；分离
attain:v:达到；获得|attainment:n:成就；达到|attainable:adj:可达到的|unattainable:adj:难以企及的
attend:v:出席；照料|attendance:n:出席|attendant:n:服务员|attention:n:注意；关注|attentive:adj:专注的|inattentive:adj:心不在焉的
attract:v:吸引；引起|attraction:n:吸引力|attractive:adj:有吸引力的|unattractive:adj:无吸引力的|attractively:adv:迷人地|attractiveness:n:吸引力|attractant:n:引诱剂
attribute:v:归因于|attribution:n:归因|attributable:adj:可归因于…的
audible:adj:听得见的|inaudible:adj:听不见的|audio:n:音频|auditory:adj:听觉的|audience:n:观众；听众|auditorium:n:礼堂|audition:n:试镜；试音
augment:v:增加；扩大|augmentation:n:增加；扩大
authentic:adj:真实的|authenticity:n:真实性|authenticate:v:鉴定|authentically:adv:真实地
author:n:作者|authorship:n:作者身份|authorise:v:授权；批准|authorisation:n:授权|unauthorised:adj:未经授权的
authority:n:权威；官方|authoritative:adj:权威的|authoritarian:adj:专制的
auto:n:汽车|automatic:adj:自动的|automatically:adv:自动地|automate:v:使自动化|automation:n:自动化
autonomous:adj:自治的|autonomy:n:自治
avail:v:有益于|available:adj:可获得的|unavailable:adj:不可用的|availability:n:可用性
avoid:v:避免；回避|avoidance:n:避免；逃避|avoidable:adj:可避免的|unavoidable:adj:不可避免的
aware:adj:意识到的|awareness:n:意识；认知|unaware:adj:未意识到的
awe:n:敬畏|awesome:adj:令人惊叹的|awful:adj:极坏的|awfully:adv:非常；极其
balance:n:平衡；余额|balanced:adj:均衡的|imbalance:n:失衡|unbalanced:adj:不平衡的
bank:n:银行；岸|banker:n:银行家|banking:n:银行业|bankrupt:adj:破产的|bankruptcy:n:破产
bare:adj:赤裸的|barely:adv:勉强
base:n:基础；基地|basic:adj:基本的|basically:adv:基本上|basis:n:基础；依据
behave:v:表现|behaviour:n:行为；举止|behavioural:adj:行为的|misbehave:v:举止不当
believe:v:相信；认为|belief:n:信念；信仰|believable:adj:可信的|unbelievable:adj:难以置信的|believer:n:信徒|disbelief:n:怀疑；不信
benefit:n:益处；福利|beneficial:adj:有益的|beneficiary:n:受益人
bewilder:v:使迷惑|bewilderment:n:困惑|bewildering:adj:令人眼花缭乱的
bias:n:偏见；倾向|biased:adj:有偏见的|unbiased:adj:公正无偏见的
biography:n:传记|biographical:adj:传记的|biographer:n:传记作家|autobiography:n:自传
biology:n:生物学|biological:adj:生物学的|biologist:n:生物学家|biodiversity:n:生物多样性|biometrics:n:生物特征识别
blame:v:责备|blameless:adj:无可指责的
block:v:阻挡；街区|blockage:n:堵塞；障碍|blockade:n:封锁
boost:v:推动；提高|booster:n:助推器
bother:v:打扰；费心|bothersome:adj:讨厌的
bound:n:界限|boundary:n:边界|boundless:adj:无限的|unbounded:adj:无边无际的
break:v:打破；中断|breakage:n:破损|breakdown:n:故障；崩溃|breakthrough:n:突破|broken:adj:破损的|unbreakable:adj:牢不可破的
brew:v:酿造；泡茶|brewery:n:啤酒厂|brewer:n:酿酒师
brief:adj:简短的|briefly:adv:简要地|brevity:n:简短；简洁|briefing:n:简报会
bright:adj:明亮的|brighten:v:使明亮|brightness:n:亮度|brightly:adv:明亮地
brilliant:adj:杰出的|brilliance:n:才华；光辉|brilliantly:adv:出色地
brittle:adj:易碎的|brittleness:n:脆性
brutal:adj:残忍的|brutality:n:残暴|brutally:adv:残酷地
budget:n:预算|budgetary:adj:预算的
bully:v:欺凌；恶霸|bullying:n:欺凌行为
bureau:n:局；办事处|bureaucracy:n:官僚体制|bureaucratic:adj:官僚的|bureaucrat:n:官僚
bury:v:埋葬；掩藏|burial:n:埋葬；葬礼
calculate:v:计算；估算|calculation:n:计算|calculator:n:计算器|calculated:adj:蓄意的|incalculable:adj:不可估量的
calm:adj:平静的|calmly:adv:平静地|calmness:n:冷静；宁静
cancel:v:取消；撤销|cancellation:n:取消
candidate:n:候选人|candidacy:n:候选人资格
capable:adj:有能力的|capability:n:能力；才能|incapable:adj:无能力的
capacity:n:容量；能力|capacitate:v:使能够|incapacitate:v:使丧失能力
captive:n:俘虏|captivity:n:囚禁；圈养|captivate:v:迷住；吸引|capture:v:捕获；夺取|recapture:v:夺回；重温
care:v:关心；照料|careful:adj:小心的|careless:adj:粗心的|carelessness:n:粗心|caring:adj:体贴的
casual:adj:随意的|casually:adv:随意地|casualness:n:随意|casualty:n:伤亡人员
catastrophe:n:大灾难|catastrophic:adj:灾难性的|catastrophically:adv:灾难性地
category:n:类别；种类|categorise:v:分类|categorisation:n:分类|categorical:adj:明确的
cater:v:迎合|catering:n:餐饮服务|caterer:n:餐饮承办商
cause:n:原因；导致|causal:adj:因果关系的|causality:n:因果关系|causation:n:因果作用
caution:n:谨慎；警告|cautious:adj:谨慎的|cautiously:adv:谨慎地|cautionary:adj:告诫的|precaution:n:预防措施
celebrate:v:庆祝；颂扬|celebration:n:庆祝活动|celebrity:n:名人|celebrated:adj:著名的
cell:n:细胞；单间|cellular:adj:细胞的
censor:v:审查|censorship:n:审查制度
ceremony:n:仪式；典礼|ceremonial:adj:仪式的
certain:adj:确定的|certainty:n:确定性|certainly:adv:当然|uncertain:adj:不确定的|uncertainty:n:不确定性|ascertain:v:查明；弄清
certify:v:证明|certificate:n:证书|certification:n:认证
challenge:n:挑战；质疑|challenging:adj:有挑战性的|challenger:n:挑战者
champion:n:冠军|championship:n:锦标赛
change:v:改变；变化|changeable:adj:易变的|unchanged:adj:未改变的|interchangeable:adj:可互换的
chaos:n:混乱；无序|chaotic:adj:混乱的
character:n:性格；角色|characteristic:n:特征|characterise:v:具有…特征|characterisation:n:刻画；定性
charity:n:慈善机构|charitable:adj:慈善的
cheer:v:欢呼；鼓舞|cheerful:adj:愉快的|cheerless:adj:沉闷的
child:n:儿童|childhood:n:童年|childish:adj:幼稚的|childlike:adj:童真的
chronic:adj:慢性的|chronically:adv:长期地|chronicle:n:编年史|chronological:adj:按时间顺序的|chronology:n:年代学
circle:n:圆；圈子|circular:adj:圆形的|circulate:v:循环；流通|circulation:n:循环
circumstance:n:情况；环境|circumstantial:adj:间接的
civil:adj:公民的|civilise:v:使文明|civilisation:n:文明|civilian:n:平民|civility:n:礼貌
claim:v:声称；索赔|claimant:n:索赔人|reclaim:v:回收；开垦|reclamation:n:开垦；回收
clarify:v:澄清；阐明|clarification:n:澄清|clarity:n:清晰；明晰
class:n:类别；阶级|classify:v:分类；归类|classification:n:分类|classic:adj:经典的|classical:adj:古典的
clean:adj:干净的|cleanse:v:彻底清洗|cleanliness:n:清洁|cleaner:n:清洁工
clear:adj:清楚的|clearly:adv:清楚地|clearance:n:清理；许可
client:n:客户|clientele:n:全体客户
climate:n:气候；风气|climatic:adj:气候的
code:n:代码；准则|encode:v:编码|decode:v:解码|codify:v:编纂成法典
coexist:v:共存|coexistence:n:共存
cognition:n:认知|cognitive:adj:认知的
cohere:v:连贯；黏合|coherent:adj:连贯的|coherence:n:连贯性|coherently:adv:连贯地|incoherent:adj:语无伦次的|cohesion:n:凝聚力|cohesive:adj:有凝聚力的
coincide:v:同时发生|coincidence:n:巧合；一致|coincidental:adj:巧合的
collaborate:v:合作；协作|collaboration:n:合作|collaborative:adj:协作的|collaborator:n:合作者
collect:v:收集；采集|collection:n:收藏品|collective:adj:集体的|collector:n:收藏家
colony:n:殖民地|colonial:adj:殖民地的|colonise:v:殖民；定居|colonisation:n:殖民|colonist:n:殖民者
combat:v:战斗；搏斗|combatant:n:战斗人员|combative:adj:好斗的
combine:v:结合；合并|combination:n:组合|combined:adj:联合的
comedy:n:喜剧|comedian:n:喜剧演员|comic:adj:滑稽的
commence:v:开始；着手|commencement:n:开始
comment:n:评论|commentary:n:解说；评论|commentator:n:评论员
commerce:n:商业；贸易|commercial:adj:商业的|commercialise:v:使商业化|commercialisation:n:商业化
commit:v:犯(罪)；承诺|commitment:n:承诺；投入|committed:adj:坚定的|committee:n:委员会|subcommittee:n:小组委员会
common:adj:常见的|commonly:adv:通常地|uncommon:adj:罕见的|commonplace:adj:司空见惯的|commonwealth:n:联邦
commune:n:公社；交谈|communal:adj:公共的|community:n:社区；群落
communicate:v:交流；传达|communication:n:交流；通信|communicative:adj:爱交际的|communicator:n:沟通者
commute:v:通勤；减刑|commuter:n:通勤者|commuting:n:上下班往返
compact:adj:紧凑的|compaction:n:压实|compactness:n:紧凑
company:n:公司；陪伴|companion:n:同伴|companionship:n:陪伴；友谊
compare:v:比较；对比|comparison:n:比较|comparable:adj:可比较的|comparative:adj:比较的|comparatively:adv:相对地|incomparable:adj:无与伦比的
compatible:adj:兼容的|compatibility:n:兼容性|incompatible:adj:不兼容的
compel:v:强迫；迫使|compelling:adj:引人入胜的|compulsion:n:强迫；冲动|compulsive:adj:强迫性的|compulsively:adv:强迫性地|compulsory:adj:强制的
compensate:v:补偿；弥补|compensation:n:赔偿；补偿|compensatory:adj:补偿性的
compete:v:竞争；比赛|competition:n:竞争；比赛|competitive:adj:竞争的|competitor:n:竞争对手|competitiveness:n:竞争力
competent:adj:胜任的|competence:n:能力；胜任|competency:n:核心能力|incompetent:adj:不胜任的
complain:v:抱怨；投诉|complaint:n:抱怨；投诉
complete:adj:完全的|completely:adv:完全地|completion:n:完成；结束|incomplete:adj:不完整的
complex:adj:复杂的|complexity:n:复杂性
complicate:v:使复杂化|complicated:adj:复杂的|complication:n:并发症
compose:v:组成；作曲|composition:n:构成；作文|composer:n:作曲家|component:n:组成部分|composure:n:镇静|decompose:v:分解；腐烂
comprehend:v:理解；领会|comprehension:n:理解力|comprehensive:adj:全面的|comprehensible:adj:可理解的|incomprehensible:adj:难以理解的
compress:v:压缩；精简|compression:n:压缩|decompression:n:减压
compute:v:计算|computer:n:计算机|computation:n:计算|computerise:v:使计算机化|computerisation:n:计算机化
conceal:v:隐藏；隐瞒|concealment:n:隐藏；隐瞒
concede:v:承认；让步|concession:n:让步
conceive:v:构想；怀孕|conception:n:构想；概念|concept:n:概念|conceptual:adj:概念上的|conceptualise:v:概念化|misconception:n:误解|conceivable:adj:可想象的
concentrate:v:专注；浓缩|concentration:n:专注；浓度|concentrated:adj:集中的
concern:n:关心；担忧|concerned:adj:担心的|unconcerned:adj:漠不关心的|concerning:prep:关于
conclude:v:得出结论|conclusion:n:结论；结束|conclusive:adj:决定性的|inconclusive:adj:无定论的
condemn:v:谴责；判刑|condemnation:n:谴责
condense:v:冷凝；浓缩|condensation:n:凝结；浓缩
condition:n:条件；状况|conditional:adj:有条件的|unconditional:adj:无条件的|conditioner:n:调节剂
conduct:v:实施；传导|conductor:n:指挥；导体|conductive:adj:导电的|conductivity:n:导电性
confer:v:商议；授予|conference:n:会议
confide:v:倾诉；信赖|confidence:n:信心；信任|confident:adj:自信的|confidential:adj:机密的|confidentiality:n:保密性
confirm:v:证实；确认|confirmation:n:确认；证明|confirmed:adj:证实的|unconfirmed:adj:未经证实的
conflict:n:冲突；矛盾|conflicting:adj:相冲突的
conform:v:遵守；顺应|conformity:n:遵从；一致|conformist:n:墨守成规者|nonconformist:n:不墨守成规者
confuse:v:使困惑|confusion:n:困惑；混乱|confusing:adj:令人困惑的|confused:adj:感到困惑的
congest:v:使拥挤|congestion:n:拥堵；充血|congested:adj:拥堵的
congratulate:v:祝贺|congratulation:n:祝贺
congress:n:国会|congressional:adj:国会的
connect:v:连接；联系|connection:n:联系；连接|connected:adj:相连的|disconnect:v:断开|interconnect:v:互联
conquer:v:征服；克服|conquest:n:征服|conqueror:n:征服者|unconquerable:adj:不可征服的
conscious:adj:意识到的|consciousness:n:意识|unconscious:adj:无意识的|subconscious:adj:潜意识的|conscientious:adj:认真尽责的
consequence:n:后果|consequent:adj:随之发生的|consequently:adv:因此|consequential:adj:重大的
conserve:v:保护；节约|conservation:n:保护；节约|conservative:adj:保守的|conservatory:n:温室|conservationist:n:自然保护主义者
consider:v:考虑；认为|consideration:n:考虑；体谅|considerable:adj:相当大的|considerably:adv:相当大地|considerate:adj:体贴的|inconsiderate:adj:不体贴的
consist:v:由…组成|consistent:adj:一致的|consistency:n:一致性|consistently:adv:一贯地|inconsistent:adj:不一致的
constant:adj:不断的|constantly:adv:不断地|constancy:n:恒久；忠贞
constitute:v:构成；设立|constitution:n:宪法；体质|constitutional:adj:宪法的|constituent:n:选民；成分|constituency:n:选区
constrain:v:限制；约束|constraint:n:限制；约束|constrained:adj:拘束的
construct:v:建造；构建|construction:n:建造|constructive:adj:建设性的|reconstruct:v:重建|reconstruction:n:重建
consult:v:咨询；查阅|consultation:n:咨询；磋商|consultant:n:顾问|consultancy:n:咨询公司
consume:v:消费；消耗|consumer:n:消费者|consumption:n:消费|consumerism:n:消费主义
contain:v:包含；遏制|container:n:容器|containment:n:遏制
contaminate:v:污染；毒害|contamination:n:污染|contaminant:n:污染物
content:adj:满意的|contentment:n:满足|discontent:n:不满
context:n:语境；背景|contextual:adj:语境的|contextualise:v:置于背景中
continent:n:大陆；大洲|continental:adj:大陆的
continue:v:继续；持续|continuous:adj:连续不断的|continuously:adv:持续地|continual:adj:频繁的|continually:adv:不断地|continuity:n:连续性|continuum:n:连续统一体|discontinue:v:终止
contract:n:合同；收缩|contraction:n:收缩；缩写|contractor:n:承包商|subcontract:v:分包
contradict:v:反驳；矛盾|contradiction:n:矛盾；反驳|contradictory:adj:相互矛盾的
contrary:adj:相反的|contrarily:adv:相反地|contrast:n:对比；差异|contrasting:adj:对比鲜明的
contribute:v:贡献；捐助|contribution:n:贡献；捐款|contributor:n:贡献者|contributory:adj:起促成作用的
contrive:v:图谋|contrived:adj:做作的|contrivance:n:发明；计谋
controversy:n:争议；论战|controversial:adj:有争议的|controversially:adv:有争议地|uncontroversial:adj:无争议的
convene:v:召集；集合|convention:n:惯例；大会|conventional:adj:传统的|conventionally:adv:按惯例|unconventional:adj:非传统的
convenient:adj:方便的|convenience:n:便利|inconvenient:adj:不便的|inconvenience:n:不便；打扰
converse:v:交谈|conversation:n:对话；交谈|conversational:adj:口语的|conversely:adv:相反地
convert:v:转变；改装|conversion:n:转变；改装|convertible:adj:可转换的
convict:v:宣判有罪|conviction:n:定罪
convince:v:使信服|convincing:adj:令人信服的|convinced:adj:确信的|unconvinced:adj:不相信的
cooperate:v:合作；协作|cooperation:n:合作|cooperative:adj:合作的|uncooperative:adj:不合作的
coordinate:v:协调；配合|coordination:n:协调|coordinator:n:协调员|coordinated:adj:协调一致的
copy:v:复制；副本|copyright:n:版权|photocopy:v:复印
corporate:adj:企业的|corporation:n:大公司|incorporate:v:合并；包含|incorporation:n:合并
correspond:v:相符；通信|correspondence:n:通信；一致|corresponding:adj:相应的|correspondent:n:记者
corroborate:v:证实；佐证|corroboration:n:佐证|corroborative:adj:佐证的
corrode:v:腐蚀；侵蚀|corrosion:n:腐蚀|corrosive:adj:腐蚀性的
cosmos:n:宇宙|cosmic:adj:宇宙的|cosmopolitan:adj:国际化的
cosy:adj:温暖舒适的|cosiness:n:舒适惬意
council:n:议会|councillor:n:议员
counsel:v:提供咨询|counsellor:n:顾问|counselling:n:咨询服务
count:v:计算；重要|countable:adj:可数的|countless:adj:数不清的|discount:n:折扣|recount:v:详细叙述
courage:n:勇气|courageous:adj:勇敢的|encourage:v:鼓励；促进|encouragement:n:鼓励|discourage:v:劝阻|discouragement:n:气馁
court:n:法庭；球场|courtesy:n:礼貌；好意|courteous:adj:有礼貌的|discourteous:adj:无礼的|courtship:n:求爱期
cover:v:覆盖；报道|coverage:n:新闻报道|uncover:v:揭露；发现|discover:v:发现|discovery:n:发现|recover:v:恢复；收回|recovery:n:恢复；复苏
craft:n:工艺；船只|craftsman:n:工匠|craftsmanship:n:精湛工艺|crafty:adj:狡猾的
create:v:创造；创建|creation:n:创造；作品|creative:adj:有创造力的|creativity:n:创造力|creator:n:创造者|recreate:v:再现；消遣|recreation:n:娱乐；休闲|recreational:adj:休闲娱乐的
credit:n:信用；学分|credible:adj:可信的|credibility:n:可信度|incredible:adj:难以置信的|credential:n:资历；证明|discredit:v:使丧失信誉
crime:n:罪行；犯罪|criminal:n:罪犯|criminality:n:犯罪行为|criminology:n:犯罪学
crisis:n:危机|critical:adj:关键的|critically:adv:严重地|critic:n:评论家|criticise:v:批评；评价|criticism:n:批评；评论|uncritical:adj:盲从的
crowd:n:人群；挤满|crowded:adj:拥挤的|overcrowded:adj:过度拥挤的|overcrowding:n:过度拥挤
cultivate:v:耕作；培养|cultivation:n:耕作；培育|cultivated:adj:有教养的
culture:n:文化；培养|cultural:adj:文化的|culturally:adv:在文化上|multicultural:adj:多元文化的
curious:adj:好奇的|curiosity:n:好奇心|curiously:adv:好奇地
current:adj:当前的|currently:adv:当前；目前|currency:n:货币；流行
curriculum:n:课程体系|curricular:adj:课程的|extracurricular:adj:课外的
custom:n:习俗；惯例|customary:adj:习惯的|customer:n:顾客|customise:v:定制
cycle:n:周期|cyclist:n:骑行者|cyclical:adj:周期性的|recycle:v:回收利用|recyclable:adj:可回收的
damage:v:损害；破坏|damaging:adj:有害的|undamaged:adj:完好无损的
danger:n:危险|dangerous:adj:危险的|endanger:v:危及|endangered:adj:濒危的
daunt:v:使胆怯|daunting:adj:令人生畏的|undaunted:adj:无所畏惧的
dead:adj:死的|death:n:死亡|deadly:adj:致命的|die:v:死亡|dying:adj:垂死的
deal:v:处理；交易|dealer:n:经销商|dealing:n:往来；交易
debate:n:辩论；讨论|debatable:adj:有争议的
deceive:v:欺骗；误导|deception:n:欺骗；诡计|deceptive:adj:具有欺骗性的|deceit:n:欺诈|deceitful:adj:狡诈的
decent:adj:得体的|decency:n:体面；礼貌|indecent:adj:不得体的
declare:v:宣布；声明|declaration:n:声明；宣言|declarative:adj:陈述的
decline:v:下降；婉拒|declining:adj:衰退中的
decorate:v:装饰；装潢|decoration:n:装饰品|decorative:adj:装饰性的|decorator:n:装潢师
decouple:v:脱钩；解耦|couple:n:一对；连接
dedicate:v:致力于|dedication:n:奉献；敬业|dedicated:adj:专心致志的
deduce:v:推断；演绎|deduction:n:推论；扣除|deductive:adj:演绎的
defect:n:缺陷；瑕疵|defective:adj:有缺陷的|defection:n:叛逃
defend:v:保卫；辩护|defence:n:防御；辩护|defensive:adj:防御性的|defender:n:捍卫者|defendant:n:被告|indefensible:adj:站不住脚的
deficient:adj:缺乏的|deficiency:n:缺乏；缺陷|deficit:n:赤字；逆差
define:v:下定义|definition:n:定义|definite:adj:明确的|definitely:adv:肯定地|indefinite:adj:不确定的|definitive:adj:权威的
degrade:v:退化；贬低|degradation:n:退化；恶化|degrading:adj:屈辱的|biodegradable:adj:可生物降解的
delight:n:高兴|delightful:adj:令人愉快的|delighted:adj:高兴的
deliver:v:递送；发表|delivery:n:递送；分娩|deliverable:n:可交付成果
demand:n:需求；要求|demanding:adj:要求高的|undemanding:adj:轻松的
democracy:n:民主|democratic:adj:民主的|democrat:n:民主主义者|democratise:v:使民主化
demolish:v:拆除；推翻|demolition:n:拆除；毁坏
demonstrate:v:证明；示范|demonstration:n:示范；证明|demonstrative:adj:直率表露的|demonstrator:n:示威者
dense:adj:密集的|density:n:密度|densely:adv:密集地
deny:v:否认|denial:n:否认；拒绝|undeniable:adj:不可否认的|undeniably:adv:不可否认地
depart:v:离开；背离|departure:n:出发；背离|department:n:部门；院系|departmental:adj:部门的
depend:v:依靠|dependent:adj:依赖的|dependence:n:依赖|dependency:n:依赖性|dependable:adj:可靠的|independent:adj:独立的|independently:adv:独立地|independence:n:独立|interdependent:adj:相互依存的
depict:v:描绘；刻画|depiction:n:描绘；描写
deplete:v:耗尽；枯竭|depletion:n:消耗；枯竭
depress:v:使沮丧|depression:n:抑郁|depressing:adj:令人沮丧的|depressed:adj:抑郁的
describe:v:描述；形容|description:n:描述；类型|descriptive:adj:描述性的|indescribable:adj:难以形容的
desert:n:沙漠；遗弃|desertion:n:遗弃|deserted:adj:荒无人烟的|desertification:n:荒漠化
deserve:v:应得；值得|deserved:adj:应得的|deserving:adj:值得帮助的|undeserved:adj:不应得的
design:v:设计；方案|designer:n:设计师|designed:adj:特制的|designate:v:指定；委派|designation:n:指定；称号
desire:n:渴望；欲望|desirable:adj:令人向往的|undesirable:adj:不受欢迎的|desirous:adj:渴望的
despair:n:绝望|desperate:adj:绝望的|desperation:n:绝望|desperately:adv:拼命地
destiny:n:命运|destined:adj:注定的|destination:n:目的地
destroy:v:摧毁；破坏|destruction:n:毁灭；破坏|destructive:adj:破坏性的|indestructible:adj:坚不可摧的
detail:n:细节；详述|detailed:adj:详细的
detect:v:察觉；检测|detection:n:探测；察觉|detective:n:侦探|detector:n:探测器|undetected:adj:未被发现的
deteriorate:v:恶化；退化|deterioration:n:恶化；退化
determine:v:决定；查明|determination:n:决心；测定|determined:adj:坚决的|determinant:n:决定因素
detriment:n:损害；危害|detrimental:adj:有害的；不利的
devastate:v:彻底毁坏|devastation:n:惨重破坏|devastating:adj:毁灭性的|devastated:adj:悲痛欲绝的
develop:v:发展；开发|development:n:发展；研发|developer:n:开发者|developing:adj:发展中的|developed:adj:发达的|undeveloped:adj:欠发达的|redevelopment:n:重新开发
deviate:v:偏离；违背|deviation:n:偏差；偏离|deviant:adj:异常的|deviance:n:越轨行为
devise:v:设计；发明|device:n:装置；策略
devote:v:奉献|devotion:n:奉献；挚爱|devoted:adj:忠实的
dictate:v:口授；支配|dictation:n:口述记录|dictator:n:独裁者|dictatorship:n:独裁统治
differ:v:不同|difference:n:差异；分歧|different:adj:不同的|differently:adv:不同地|differentiate:v:区分|differentiation:n:区分；分化|indifferent:adj:漠不关心的|indifference:n:冷漠
diffuse:v:扩散；传播|diffusion:n:扩散；传播|diffuser:n:扩散器|diffused:adj:分散的
digest:v:消化；领会|digestion:n:消化|digestive:adj:消化的|indigestion:n:消化不良
digit:n:数字；手指|digital:adj:数字的|digitise:v:数字化|digitisation:n:数字化
dimension:n:维度；尺寸|dimensional:adj:维度的
direct:v:指导|direction:n:方向；指导|director:n:导演；主管|directory:n:名录；目录|directly:adv:直接地|indirect:adj:间接的|directive:n:指令
disappoint:v:使失望|disappointment:n:失望|disappointing:adj:令人失望的|disappointed:adj:感到失望的
disaster:n:灾难|disastrous:adj:灾难性的|disastrously:adv:灾难性地
discern:v:辨别；觉察|discerning:adj:有眼光的|discernible:adj:可辨别的|discernment:n:洞察力
discipline:n:纪律；学科|disciplinary:adj:纪律的|disciplined:adj:自律的|interdisciplinary:adj:跨学科的
disclose:v:揭露；公开|disclosure:n:披露；公开
discriminate:v:歧视；辨别|discrimination:n:歧视|discriminatory:adj:歧视性的|discriminating:adj:有辨别力的
disgust:n:厌恶|disgusting:adj:令人作呕的|disgusted:adj:感到厌恶的
disillusion:v:使醒悟|disillusionment:n:幻灭|disillusioned:adj:大失所望的
disparity:n:差距；不平等|disparate:adj:迥然不同的|parity:n:平等；平价
dispense:v:分发；配药|dispenser:n:分配器|dispensable:adj:非必需的|indispensable:adj:不可或缺的
dispose:v:处理|disposal:n:处理；清除|disposable:adj:一次性的|disposition:n:性情；倾向|predispose:v:使易于|predisposition:n:倾向
disrupt:v:扰乱；中断|disruption:n:中断；扰乱|disruptive:adj:破坏性的
distant:adj:遥远的|distance:n:距离；疏远|distantly:adv:遥远地
distinct:adj:明显的|distinction:n:区别；卓越|distinctive:adj:独特的|distinctly:adv:清楚地|distinguish:v:区分；辨别|distinguished:adj:杰出的|indistinguishable:adj:难以区分的
distort:v:扭曲；曲解|distortion:n:扭曲；失真
distract:v:分散注意力|distraction:n:分心的事|distracted:adj:心烦意乱的
distribute:v:分发；分布|distribution:n:分布；分配|distributor:n:经销商|redistribute:v:重新分配
disturb:v:打扰；扰乱|disturbance:n:骚乱；干扰|disturbing:adj:令人不安的|undisturbed:adj:未受打扰的
diverge:v:分叉|divergence:n:分歧；偏离|divergent:adj:分歧的
diverse:adj:多样的|diversity:n:多样性|diversify:v:使多样化|diversification:n:多元化
divert:v:转移|diversion:n:绕行；消遣
divide:v:划分；除以|division:n:分配；部门|divisional:adj:部门的|divisive:adj:引起分裂的|dividend:n:股息；红利
dizzy:adj:头晕的|dizziness:n:眩晕
document:n:文件；记录|documentation:n:文献资料|documentary:n:纪录片
domestic:adj:国内的|domesticate:v:驯化；栽培|domestication:n:驯化
dominate:v:支配|dominant:adj:占主导的|dominance:n:主导地位|domination:n:统治；控制|predominate:v:占主导|predominant:adj:占主导的|predominantly:adv:主要地
donate:v:捐赠；献血|donation:n:捐赠物|donor:n:捐赠者|donator:n:捐助人
doubt:n:怀疑；疑惑|doubtful:adj:怀疑的|doubtless:adv:无疑地|undoubtedly:adv:毫无疑问地
drama:n:戏剧|dramatic:adj:急剧的|dramatically:adv:急剧地|dramatise:v:改编为戏剧
draw:v:画；吸引|drawing:n:素描；图画|drawback:n:缺点|withdraw:v:撤回；取款|withdrawal:n:撤回；戒断
duplicate:v:复制；副本|duplication:n:复制；重复
durable:adj:耐用的|durability:n:耐用性|duration:n:持续时间|endure:v:忍受；持久|endurance:n:耐力|enduring:adj:持久的
dwell:v:居住；细想|dweller:n:居民|dwelling:n:住所
eager:adj:渴望的|eagerness:n:渴望|eagerly:adv:热切地
eat:v:吃|edible:adj:可食用的|inedible:adj:不可食用的|eatable:adj:还能吃的
eccentric:adj:古怪的|eccentricity:n:古怪行为|eccentrically:adv:古怪地
ecology:n:生态学|ecological:adj:生态的|ecologist:n:生态学家|ecosystem:n:生态系统
economy:n:经济；节约|economic:adj:经济的|economical:adj:省钱的|economically:adv:在经济上|economics:n:经济学|economist:n:经济学家
educate:v:教育；培养|education:n:教育|educational:adj:教育的|educator:n:教育家|educated:adj:受过教育的
effect:n:影响；效果|effective:adj:有效的|effectively:adv:有效地|effectiveness:n:有效性|ineffective:adj:无效的
efficient:adj:效率高的|efficiency:n:效率；效能|efficiently:adv:高效地|inefficient:adj:低效的|inefficiency:n:低效
eject:v:弹出；驱逐|ejection:n:喷射；逐出
elaborate:adj:精心制作的|elaboration:n:详尽阐述|elaborately:adv:精心地
electric:adj:电的|electrical:adj:与电有关的|electrically:adv:用电力|electricity:n:电力|electronic:adj:电子的|electronics:n:电子设备|electrify:v:使通电|electrification:n:电气化
element:n:要素；元素|elementary:adj:初级的|elemental:adj:自然的
eliminate:v:消除；淘汰|elimination:n:消除；淘汰
embark:v:登船；着手|embarkation:n:登船|disembark:v:下船
embed:v:嵌入；植入|embedment:n:嵌入|embedded:adj:嵌入式的
embryo:n:胚胎；萌芽|embryonic:adj:胚胎的
emerge:v:出现；浮现|emergence:n:出现；兴起|emergent:adj:新兴的|emergency:n:紧急情况
emit:v:排放；发出|emission:n:排放物|emitter:n:发射器
emotion:n:情感；情绪|emotional:adj:情感的|emotionally:adv:在情感上
emphasis:n:强调；重点|emphasise:v:强调；重视|emphatic:adj:坚决的
empirical:adj:实证的；经验的|empirically:adv:实证地|empiricism:n:经验主义
employ:v:雇用；运用|employment:n:就业；雇用|employee:n:雇员|employer:n:雇主|employable:adj:具备就业能力的|unemployed:adj:失业的|unemployment:n:失业
enclose:v:围住|enclosure:n:围场；附件
end:n:结束；末端|ending:n:结局|endless:adj:无止境的
energy:n:能量；精力|energetic:adj:精力充沛的|energise:v:使充满活力
enforce:v:执行|enforcement:n:执法|enforced:adj:被迫的|enforceable:adj:可强制执行的
engage:v:参与；吸引|engagement:n:参与；订婚|engaging:adj:迷人的|engaged:adj:忙碌的
enhance:v:提高；增强|enhancement:n:增强；提升|enhancer:n:增强剂
enjoy:v:享受；喜爱|enjoyable:adj:愉快的|enjoyment:n:乐趣；享受
enormous:adj:巨大的|enormously:adv:极大地|enormity:n:巨大
enrol:v:注册；招收|enrolment:n:登记
enterprise:n:企业|enterprising:adj:有进取心的
entertain:v:娱乐；款待|entertainment:n:娱乐活动|entertainer:n:艺人|entertaining:adj:有趣的
enthusiasm:n:热情；热忱|enthusiastic:adj:热情的|enthusiastically:adv:热情地|enthusiast:n:爱好者
entire:adj:整个的|entirely:adv:完全地|entirety:n:全部
entrepreneur:n:创业者|entrepreneurial:adj:创业的|entrepreneurship:n:企业家精神
environment:n:环境|environmental:adj:环境的|environmentalist:n:环保主义者|environmentally:adv:在环境方面
equal:adj:相等的|equality:n:平等|equally:adv:平等地|inequality:n:不平等|unequal:adj:不平等的|equate:v:等同|equation:n:方程式|equator:n:赤道|equivalent:adj:等价的|equivalence:n:等价|equity:n:公平；股权|equitable:adj:公平公正的
equip:v:配备；装备|equipment:n:设备；装备
erode:v:侵蚀；削弱|erosion:n:侵蚀|erosive:adj:侵蚀性的
err:v:犯错|error:n:错误|erroneous:adj:错误的|erratic:adj:不稳定的
essence:n:本质；精华|essential:adj:必不可少的|essentially:adv:本质上
establish:v:建立；确立|establishment:n:建立；机构|established:adj:既定的
esteem:n:尊重；敬重|esteemed:adj:受尊敬的|disesteem:n:轻视
estimate:v:估计；估算|estimation:n:估计；评价|overestimate:v:高估|underestimate:v:低估
ethic:n:道德准则|ethical:adj:道德的|ethics:n:伦理学|unethical:adj:不道德的
evacuate:v:疏散；撤离|evacuation:n:疏散；撤离|evacuee:n:撤离人员
evaluate:v:评估；评价|evaluation:n:评估|evaluative:adj:评估性的
evident:adj:明显的|evidence:n:证据；表明|evidently:adv:显然
evolve:v:进化；演变|evolution:n:进化；演变|evolutionary:adj:进化的
exacerbate:v:加剧；恶化|exacerbation:n:加剧；恶化
exact:adj:精确的|exactly:adv:确切地|exacting:adj:苛刻的
exaggerate:v:夸大；夸张|exaggeration:n:夸张|exaggerated:adj:夸大的
examine:v:检查；审查|examination:n:考试；检查|examiner:n:考官
excavate:v:挖掘；发掘|excavation:n:发掘；挖掘
exceed:v:超过；超越|excess:n:过量；超额|excessive:adj:过度的|exceedingly:adv:极其
excel:v:擅长；胜过|excellence:n:卓越|excellent:adj:极好的
except:prep:除…之外|exception:n:例外|exceptional:adj:杰出的|exceptionally:adv:异常地
exchange:v:交换；交流|exchangeable:adj:可交换的
excite:v:使兴奋|excitement:n:兴奋；激动|exciting:adj:令人兴奋的|excited:adj:感到兴奋的
exclude:v:排除；排斥|exclusion:n:排除；排斥|exclusive:adj:独有的|exclusively:adv:专门地
execute:v:执行；处决|execution:n:执行；实施|executive:n:高管|executioner:n:刽子手
exhaust:v:耗尽|exhaustion:n:精疲力竭|exhaustive:adj:详尽彻底的|exhaustible:adj:可耗尽的|inexhaustible:adj:取之不尽的|exhausted:adj:筋疲力尽的
exhibit:v:展览；表现|exhibition:n:展览会|exhibitor:n:参展商
exist:v:存在；生存|existence:n:存在；生活|existing:adj:现有的|existent:adj:存在的|nonexistent:adj:不存在的
expand:v:扩大；扩展|expansion:n:扩张；扩充|expanse:n:广阔区域|expansive:adj:广阔的|expanding:adj:不断扩张的
expect:v:预料；期望|expectation:n:预期；期望|expectancy:n:预期|unexpected:adj:出乎意料的|unexpectedly:adv:意外地
expedite:v:加快；促进|expedition:n:探险；远征|expedient:adj:权宜的
expend:v:花费；消耗|expenditure:n:支出；经费|expense:n:费用；开支|expensive:adj:昂贵的|inexpensive:adj:廉价的
experience:n:经验；经历|experienced:adj:经验丰富的|inexperienced:adj:缺乏经验的|experiential:adj:体验式的
expire:v:到期；期满|expiry:n:期满；到期|expiration:n:到期
explicit:adj:明确的|explicitly:adv:明确地|implicit:adj:含蓄的|implicitly:adv:含蓄地
explode:v:爆炸；激增|explosion:n:爆炸；激增|explosive:adj:爆炸性的
exploit:v:开发利用|exploitation:n:开发；剥削|exploitative:adj:剥削性的|overexploit:v:过度开发
explore:v:探索；探讨|exploration:n:探索；勘探|explorer:n:探险家|exploratory:adj:探索性的
export:v:出口；输出|exporter:n:出口商|exportation:n:出口
expose:v:暴露；揭露|exposure:n:暴露；接触
express:v:表达；快车|expression:n:表达；神情|expressive:adj:富有表现力的|expressionless:adj:面无表情的
extend:v:延长；扩大|extension:n:延伸；延期|extensive:adj:广泛的|extensively:adv:广泛地|extendable:adj:可延长的|extent:n:程度；范围
external:adj:外部的|externally:adv:在外部|exterior:n:外部；外观
extinct:adj:灭绝的|extinction:n:灭绝；消亡
extinguish:v:熄灭；扑灭|extinguisher:n:灭火器
extravagant:adj:奢侈的|extravagance:n:奢侈；铺张|extravagantly:adv:奢侈地
extreme:adj:极端的|extremely:adv:极其；非常|extremity:n:末端|extremist:n:极端分子
extrinsic:adj:外在的|intrinsic:adj:内在的|intrinsically:adv:本质上
extrovert:n:外向者|introvert:n:内向者
face:n:脸；面对|facial:adj:面部的|facade:n:正面；假象
facilitate:v:促进|facility:n:设施；天赋|facilitator:n:协调人
fact:n:事实|factual:adj:事实的|factually:adv:按事实
fair:adj:公平的|fairly:adv:相当地|fairness:n:公平|unfair:adj:不公平的
faith:n:信心；信仰|faithful:adj:忠实的|faithfully:adv:忠实地|unfaithful:adj:不忠的
fantasy:n:幻想；想象|fantastic:adj:极好的|fantastically:adv:极好地|fantasise:v:幻想
far:adj:远的|farther:adv:更远|further:adv:进一步|furthermore:adv:此外
fascinate:v:深深吸引|fascination:n:入迷；魅力|fascinating:adj:迷人的|fascinated:adj:入迷的
fashion:n:时尚；方式|fashionable:adj:时尚的|unfashionable:adj:过时的
fatal:adj:致命的|fatality:n:死亡事故|fatally:adv:致命地|fate:n:命运|fateful:adj:决定命运的
fault:n:过错；故障|faulty:adj:有故障的|faultless:adj:无瑕的
favour:n:赞同；帮助|favourable:adj:有利的|unfavourable:adj:不利的|favourite:adj:最喜爱的
feasible:adj:可行的；行得通的|feasibility:n:可行性|infeasible:adj:不可行的
feature:n:特征；专题|featured:adj:作为特色的
federal:adj:联邦制的|federation:n:联邦
feed:v:喂养；供给|feedback:n:反馈
fertile:adj:肥沃的|fertility:n:肥沃|fertilise:v:施肥；受精|fertiliser:n:化肥|infertile:adj:贫瘠的
figure:n:数字；人物|figurative:adj:比喻的
filter:n:过滤器|filtration:n:过滤|infiltrate:v:渗透；潜入|infiltration:n:渗透|infiltrator:n:渗透者
finance:n:金融；资助|financial:adj:金融的|financially:adv:在财政上|financier:n:金融家
fine:adj:精细的|finely:adv:精细地|refine:v:提炼；改进|refinement:n:改进；精炼|refinery:n:精炼厂
finish:v:完成；结束|finished:adj:完成的|unfinished:adj:未完成的
finite:adj:有限的|infinite:adj:无限的|finitude:n:有限性|infinity:n:无穷大
fit:v:适合；安装|fitness:n:健康；合适|fitting:n:配件|unfit:adj:不健康的
fix:v:修理；固定|fixed:adj:固定的|fixture:n:固定装置
flame:n:火焰|flammable:adj:易燃的|inflammable:adj:易燃的|inflammation:n:炎症
flat:adj:平的；公寓|flatten:v:变平；夷平
flavour:n:风味；调味|flavouring:n:调味品|flavourless:adj:淡而无味的
flaw:n:瑕疵；缺陷|flawed:adj:有缺陷的|flawless:adj:完美无瑕的
flexible:adj:灵活的|flexibility:n:灵活性|inflexible:adj:死板的
flora:n:植物群|floral:adj:花卉的
flow:v:流动；流量|overflow:v:溢出；充溢
fluctuate:v:波动；起伏|fluctuation:n:波动；起伏
focus:v:集中；焦点|focused:adj:专注的|refocus:v:重新聚焦
fold:v:折叠；褶|folding:adj:可折叠的|unfold:v:展开；呈现|manifold:adj:多种多样的|twofold:adj:两倍的
forbid:v:禁止|forbidden:adj:被禁止的|forbidding:adj:令人生畏的
force:n:力量；强迫|forceful:adj:强有力的|forcible:adj:强行的|reinforce:v:加强；加固|reinforcement:n:加强；增援
foreign:adj:外国的|foreigner:n:外国人
form:n:形式；形成|formal:adj:正式的|informal:adj:非正式的|formality:n:正式手续|format:n:格式；版式|formation:n:形成；构成|formative:adj:形成期的|formability:n:可成形性
former:adj:以前的|formerly:adv:从前；原来
formula:n:公式；方案|formulate:v:制定；构想|formulation:n:制定；配方
fortune:n:财富；运气|fortunate:adj:幸运的|fortunately:adv:幸运地|unfortunate:adj:不幸的|unfortunately:adv:不幸地
foster:v:促进；收养|fosterer:n:培养者|fosterling:n:养子/女
found:v:创立；建立|foundation:n:基础|founder:n:创始人|unfounded:adj:毫无根据的
fraction:n:小部分|fractional:adj:微小的|fracture:n:骨折；破裂
frame:n:框架；构陷|framework:n:框架；体系
free:adj:自由的|freedom:n:自由|freely:adv:自由地
frequent:adj:频繁的|frequently:adv:频繁地|frequency:n:频率；频繁|infrequent:adj:罕见的
fresh:adj:新鲜的|freshen:v:使清新|freshness:n:新鲜|refresh:v:使恢复精力|refreshment:n:茶点；提神|refresher:n:复习课程
fright:n:惊吓|frighten:v:使惊吓|frightened:adj:受惊的|frightening:adj:可怕的
fruit:n:水果；成果|fruitful:adj:富有成效的|fruitless:adj:徒劳无功的
frustrate:v:使沮丧|frustration:n:挫折；沮丧|frustrating:adj:令人沮丧的|frustrated:adj:感到沮丧的
function:n:功能；运转|functional:adj:实用的|malfunction:n:故障|dysfunctional:adj:功能失调的
fund:n:基金；资助|funding:n:资金；拨款|fundamental:adj:根本的|fundamentally:adv:从根本上|refund:v:退款|refundable:adj:可退还的
furnish:v:配备家具|furniture:n:家具|unfurnished:adj:未配家具的|refurbish:v:翻新；整修|refurbishment:n:翻新工程
fuse:v:融合；熔断|fusion:n:融合
gadget:n:小器具|gadgetry:n:小器具总称
gene:n:基因|genetic:adj:基因的|genetical:adj:遗传的|genetics:n:遗传学|geneticist:n:遗传学家|genome:n:基因组
general:adj:普遍的|generally:adv:通常地|generalise:v:概括；推广|generalisation:n:概括；泛化
generate:v:产生；发电|generation:n:一代人|generative:adj:生成的|generator:n:发电机|regenerate:v:再生；复兴|regeneration:n:再生|degenerate:v:退化；堕落|degeneration:n:退化
generous:adj:慷慨的|generosity:n:慷慨；宽宏|generously:adv:慷慨地
geology:n:地质学|geological:adj:地质的|geologist:n:地质学家
geometry:n:几何学|geometric:adj:几何的
glacier:n:冰川|glacial:adj:冰川的|glaciation:n:冰川作用
global:adj:全球的|globally:adv:在全球范围内|globe:n:地球；球体|globalise:v:使全球化|globalisation:n:全球化
govern:v:统治；治理|government:n:政府；政体|governmental:adj:政府的|governor:n:州长；主管|governance:n:治理；管治
grade:n:等级；分数|gradual:adj:逐渐的|gradually:adv:逐渐地|graduate:v:毕业|graduation:n:毕业|undergraduate:n:本科生|postgraduate:n:研究生|upgrade:v:升级|downgrade:v:降级
grass:n:草|grassy:adj:长满草的|grassland:n:草原
grateful:adj:感激的|gratitude:n:感激之情|ingratitude:n:忘恩负义|gratify:v:使满足|gratification:n:满足感
great:adj:伟大的|greatly:adv:极大地|greatness:n:伟大
grip:v:紧握；吸引|gripping:adj:扣人心弦的
ground:n:地面；依据|groundless:adj:毫无根据的|underground:adj:地下的|background:n:背景
guarantee:v:保证；保修|guarantor:n:担保人
guide:v:指导；向导|guidance:n:指导；引导|guideline:n:指导方针
habitat:n:栖息地；生长环境|inhabit:v:居住于|inhabitant:n:居民|habitable:adj:适于居住的|uninhabitable:adj:不适于居住的|habitation:n:居住；住所
half:n:一半|halve:v:减半；平分
hand:n:手；递给|handy:adj:方便的|handle:v:处理；把手|mishandle:v:处理不当|handout:n:讲义|handicap:n:障碍；残障|handicapped:adj:残障的
harm:n:伤害；损害|harmful:adj:有害的|harmless:adj:无害的
harmony:n:和谐；融洽|harmonious:adj:和谐的|harmoniously:adv:和谐地|harmonise:v:使协调|disharmony:n:不和谐
harsh:adj:严厉的|harshly:adv:严厉地|harshness:n:严酷
hazard:n:危险；隐患|hazardous:adj:有危险的
heal:v:治愈；愈合|healing:n:治疗；愈合|healer:n:治疗师
health:n:健康|healthy:adj:健康的|unhealthy:adj:不健康的
hectic:adj:忙碌不堪的|hectically:adv:紧张忙碌地
heir:n:继承人|heiress:n:女继承人|inherit:v:继承；遗传|inheritance:n:遗产；遗传|hereditary:adj:遗传的|heritage:n:遗产；传统
herb:n:草本植物|herbal:adj:草药的|herbivore:n:食草动物
hesitate:v:犹豫；迟疑|hesitation:n:犹豫|hesitant:adj:犹豫的
hide:v:隐藏；隐瞒|hidden:adj:隐藏的
high:adj:高的|height:n:高度；顶点|heighten:v:提高；加剧|highly:adv:高度地
hinder:v:阻碍；妨碍|hindrance:n:障碍；妨碍
history:n:历史|historic:adj:有历史意义的|historical:adj:历史上的|historian:n:历史学家
home:n:家；本国|homeless:adj:无家可归的|homesick:adj:想家的|homestay:n:家庭寄宿
honour:n:荣誉；尊敬|honourable:adj:可敬的|honorary:adj:荣誉的|dishonour:n:耻辱
hope:n:希望|hopeful:adj:满怀希望的|hopefully:adv:有希望地|hopeless:adj:绝望的
horizon:n:地平线|horizontal:adj:水平的|horizontally:adv:水平地
horror:n:恐惧；震惊|horrify:v:使震惊|horrible:adj:可怕的|horrific:adj:骇人听闻的
hospitable:adj:好客的|hospitality:n:款待|inhospitable:adj:荒凉的
host:n:主人；主办|hostess:n:女主人
hostile:adj:敌对的|hostility:n:敌意；冲突
hot:adj:热的|hotly:adv:激烈地
human:adj:人类的；人|humanity:n:人类；人性|humane:adj:人道的|inhumane:adj:不人道的|inhumanity:n:残忍|humanitarian:adj:人道主义的|humanistic:adj:人文主义的|humankind:n:人类
humble:adj:谦逊的|humility:n:谦逊|humiliate:v:羞辱|humiliation:n:屈辱
humid:adj:潮湿的|humidity:n:湿度
hypothesis:n:假说；假设|hypothetical:adj:假设的|hypothesise:v:假定；推测
ideal:adj:理想的|ideally:adv:理想情况下|idealism:n:理想主义|idealistic:adj:理想主义的
identical:adj:完全相同的|identify:v:识别；确认|identifiable:adj:可辨认的|identification:n:身份证明|identity:n:身份；特征
ignore:v:忽视|ignorance:n:无知|ignorant:adj:无知的
illustrate:v:说明|illustration:n:例证；插图|illustrator:n:插画师|illustrative:adj:说明性的
image:n:图像；形象|imagery:n:意象；影像|imagine:v:想象|imagination:n:想象力|imaginative:adj:富有想象力的|imaginary:adj:虚构的|imaginable:adj:可想象的
imitate:v:模仿；仿效|imitation:n:模仿|imitative:adj:模仿的
immediate:adj:立即的|immediately:adv:立即；紧接
immigrate:v:移入；移民|immigration:n:移民入境|immigrant:n:外来移民
immune:adj:免疫的|immunity:n:免疫力|immunise:v:使免疫|immunisation:n:免疫接种|autoimmune:adj:自身免疫的
impact:n:影响；撞击|impactful:adj:有深远影响的
impartial:adj:公正的|impartiality:n:公正；中立|partial:adj:部分的|partially:adv:部分地
impel:v:推动；迫使|impulse:n:冲动；脉冲|impulsive:adj:冲动的
implement:v:实施；执行|implementation:n:实施；落实
important:adj:重要的|importance:n:重要性|unimportant:adj:不重要的
impose:v:强加；推行|imposition:n:强加；负担|imposing:adj:宏伟的
impress:v:使印象深刻|impression:n:印象；模仿|impressive:adj:令人印象深刻的|impressively:adv:令人赞叹地
improve:v:改进；提高|improvement:n:改善；进步
improvise:v:即兴创作|improvisation:n:即兴发挥
inaugurate:v:为…举行就职/开幕典礼|inauguration:n:就职典礼|inaugural:adj:就职的
incentive:n:激励|incentivise:v:激励；鼓励
incident:n:事件；插曲|incidence:n:发生率|incidental:adj:附带的|incidentally:adv:顺便提一下
include:v:包含；计入|inclusion:n:包含|inclusive:adj:包容的|inclusively:adv:包括在内地
increase:v:增加；增长|increasingly:adv:越来越
indicate:v:表明；指示|indication:n:迹象；指示|indicator:n:指标|indicative:adj:表明的
individual:n:个人|individually:adv:个别地|individualism:n:个人主义|individualistic:adj:个人主义的|individuality:n:个性
induce:v:诱发；劝说|inducement:n:诱因；奖励|inducible:adj:可诱发的|induction:n:入职培训|inductive:adj:归纳的
industry:n:工业；行业|industrial:adj:工业的|industrialise:v:使工业化|industrialisation:n:工业化|industrious:adj:勤奋的
inevitable:adj:不可避免的|inevitably:adv:不可避免地|inevitability:n:必然性
infer:v:推断；推理|inference:n:推论；推理|inferential:adj:推理的
inflate:v:充气|inflation:n:通货膨胀|inflationary:adj:通胀的
influence:n:影响|influential:adj:有影响力的
inform:v:通知；告知|information:n:信息；资料|informative:adj:提供有用信息的|informant:n:线人|informed:adj:见多识广的
inhale:v:吸入|inhalation:n:吸入
initial:adj:最初的|initially:adv:最初|initiate:v:发起；启动|initiation:n:开始|initiative:n:倡议
inject:v:注射；注入|injection:n:注射
injure:v:使受伤|injury:n:伤害；损伤|injured:adj:受伤的|injurious:adj:有害的
innovate:v:创新；革新|innovation:n:创新|innovative:adj:创新性的|innovator:n:创新者
inquire:v:询问；调查|inquiry:n:调查；询问|inquisitive:adj:好奇的
insane:adj:精神失常的|insanity:n:疯狂|sane:adj:神志清醒的|sanity:n:理智
insight:n:洞察力|insightful:adj:有洞察力的
insist:v:坚持|insistence:n:坚持|insistent:adj:坚持不懈的
inspect:v:检查；视察|inspection:n:检查；视察|inspector:n:检查员
inspire:v:激励|inspiration:n:灵感|inspirational:adj:鼓舞人心的|inspiring:adj:激励人心的
install:v:安装；就职|installation:n:安装|instalment:n:分期付款
instinct:n:本能；直觉|instinctive:adj:本能的|instinctual:adj:本能的
institute:n:研究所|institution:n:机构；制度|institutional:adj:机构的
instruct:v:指示；教授|instruction:n:指令；指导|instructor:n:教练；导师|instructive:adj:富有教育意义的
instrument:n:仪器；乐器|instrumental:adj:起重要作用的
insulate:v:隔热；绝缘|insulation:n:隔热材料|insulator:n:绝缘体
insure:v:投保；承保|insurance:n:保险|insurer:n:保险公司
integrate:v:合并；融入|integration:n:融合|integral:adj:不可或缺的|integrity:n:诚实正直
intellect:n:智力；才智|intellectual:adj:智力的|intelligence:n:智力；情报|intelligent:adj:聪明的|intelligible:adj:可理解的|unintelligible:adj:晦涩难懂的
intend:v:打算；意指|intention:n:意图；打算|intentional:adj:故意的|unintentional:adj:无意的|unintended:adj:非预期的|intent:n:意图
intense:adj:强烈的|intensify:v:加剧；增强|intensity:n:强度；烈度|intensive:adj:密集的|intensely:adv:强烈地
interact:v:互动|interaction:n:互动；交互|interactive:adj:互动的
interest:n:兴趣；利益|interesting:adj:有趣的|interested:adj:感兴趣的|disinterested:adj:公正无私的
intern:n:实习生|internship:n:实习期|internist:n:内科医生
internal:adj:内部的|internally:adv:在内部|interior:n:内部；内地|internalise:v:内化
interpret:v:解释；口译|interpretation:n:解读；演绎|interpreter:n:口译员|misinterpret:v:误解
interrupt:v:打断；中断|interruption:n:打断；中断
intersect:v:相交；横穿|intersection:n:十字路口
intervene:v:干预；介入|intervention:n:干预；介入
interview:n:面试；采访|interviewer:n:面试官|interviewee:n:受访者
intrigue:v:激起兴趣|intriguing:adj:引人入胜的
introduce:v:介绍；引入|introduction:n:介绍；引进|introductory:adj:入门的
intrude:v:闯入；打扰|intrusion:n:侵入；干扰|intrusive:adj:打扰的|unobtrusive:adj:不引人注目的
invade:v:入侵；侵犯|invasion:n:入侵；侵袭|invasive:adj:入侵性的|invader:n:入侵者
invent:v:发明；编造|invention:n:发明|inventive:adj:有创意的|inventor:n:发明家
invert:v:使倒置|inversion:n:倒置；反转|inverse:adj:相反的
invest:v:投资；投入|investment:n:投资；投入|investor:n:投资者
investigate:v:调查；研究|investigation:n:调查；调研|investigator:n:调查员|investigative:adj:调查性的
involve:v:涉及；需要|involvement:n:参与；投入|involved:adj:卷入的
irony:n:讽刺；反话|ironic:adj:讽刺的|ironically:adv:讽刺的是
irrigate:v:灌溉|irrigation:n:灌溉
irritate:v:激怒；刺激|irritation:n:恼怒；刺激|irritating:adj:令人恼火的|irritable:adj:易怒的|irritant:n:刺激物
isolate:v:隔离；孤立|isolation:n:孤立；隔离|isolated:adj:偏僻的
itinerary:n:行程表|itinerant:adj:巡回的
jealous:adj:嫉妒的|jealousy:n:嫉妒
join:v:加入；连接|joint:adj:联合的|jointly:adv:共同地|junction:n:交汇处|conjunction:n:连词；结合|adjunct:n:附属物
journal:n:期刊；日志|journalism:n:新闻业|journalist:n:记者|journalese:n:新闻体文风
judge:v:判断；法官|judgement:n:判断力|judicial:adj:司法的|judicious:adj:明智审慎的|misjudge:v:误判
just:adj:公正的|justice:n:正义；司法|injustice:n:不公正|justify:v:证明…合理|justification:n:正当理由|justifiable:adj:情有可原的|unjustified:adj:毫无道理的
keen:adj:热切的|keenly:adv:强烈地|keenness:n:热情；敏锐
labour:n:劳动；劳力|labourer:n:体力劳动者|laborious:adj:艰苦费力的|laboured:adj:吃力的|laboratory:n:实验室
lack:v:缺乏；不足|lacking:adj:缺乏的
land:n:陆地；着陆|landing:n:着陆|landlord:n:房东|landscape:n:风景|landform:n:地貌|landmark:n:地标|landfill:n:垃圾填埋场|inland:adj:内陆的|landward:adv:向陆地
language:n:语言|linguistic:adj:语言的|linguistics:n:语言学|linguist:n:语言学家|bilingual:adj:双语的|multilingual:adj:多语种的
lateral:adj:侧面的|laterality:n:偏侧性|lateralize:v:侧化|bilateral:adj:双边的
latitude:n:纬度|longitude:n:经度|longitudinal:adj:纵向的
launch:v:发射；发起|launcher:n:发射器
law:n:法律；规律|lawyer:n:律师|lawful:adj:合法的|unlawful:adj:非法的|lawsuit:n:诉讼|outlaw:v:宣布非法
lay:v:放置；产卵|layer:n:层；层次|layout:n:布局；设计
lead:v:领导；导致|leader:n:领导者|leadership:n:领导力|leading:adj:领先的|mislead:v:误导|misleading:adj:误导性的
lease:n:租约；租借|leaseholder:n:承租人
lecture:n:讲座；讲课|lecturer:n:大学讲师
legal:adj:法律的|legally:adv:合法地|legality:n:合法性|illegal:adj:非法的|illegally:adv:非法地|illegality:n:违法行为|legalise:v:使合法化
legislate:v:立法|legislation:n:立法；法规|legislative:adj:立法的|legislator:n:立法者|legislature:n:立法机关
legitimate:adj:合法的|legitimacy:n:合法性|legitimately:adv:合理地|legitimise:v:使合法化
leisure:n:闲暇；空闲|leisurely:adj:悠闲的
liable:adj:负有责任的|liability:n:责任；负债
liberal:adj:自由的|liberty:n:自由；许可|liberate:v:解放|liberation:n:解放
licence:n:许可证|licensed:adj:持证的
life:n:生命；生活|lifetime:n:一生|lifelike:adj:栩栩如生的|lifeless:adj:无生命的|lively:adj:活泼的|livelihood:n:生计
light:n:光；轻的|lighten:v:减轻；照亮|lighting:n:照明|lightweight:adj:轻量级的|highlight:v:突出；亮点
like:v:喜欢；像|likely:adj:可能的|likelihood:n:可能性|unlikely:adj:不太可能的|alike:adj:相似的|likeness:n:相像；肖像
limit:n:限制；限度|limitation:n:局限；限制|limited:adj:有限的|unlimited:adj:无限的|limitless:adj:无限的
line:n:线；行业|linear:adj:线性的|outline:n:提纲；概述|underline:v:画下划线|headline:n:标题|deadline:n:截止日期
literal:adj:字面上的|literally:adv:字面上地|literature:n:文学；文献|literary:adj:文学的
literate:adj:识字的|literacy:n:读写能力|illiterate:adj:文盲的|illiteracy:n:文盲
load:n:负载；装载|unload:v:卸载|overload:v:超载|download:v:下载|upload:v:上传
local:adj:当地的|locally:adv:在当地|locality:n:地区；位置|localise:v:使本地化|locate:v:定位；坐落|location:n:地点；位置|relocate:v:搬迁
lodge:v:寄宿；提出|lodger:n:房客|lodging:n:临时住所|dislodge:v:驱逐
logic:n:逻辑|logical:adj:合乎逻辑的|logically:adv:合逻辑地|illogical:adj:不合逻辑的
long:adj:长的；渴望|length:n:长度|lengthen:v:加长|lengthy:adj:冗长的|prolong:v:延长|prolonged:adj:长期的|prolongable:adj:可延长的|prolongation:n:延长
look:v:看；外表|outlook:n:前景；观点|overlook:v:忽略；俯瞰
loose:adj:松动的|loosen:v:放松；解开|loosely:adv:松散地
low:adj:低的|lower:v:降低|lowland:n:低地
luxury:n:奢侈|luxurious:adj:奢华的|luxuriant:adj:茂盛的
machine:n:机器|machinery:n:机械(总称)|mechanic:n:技工；力学|mechanical:adj:机械的|mechanism:n:机制；装置|mechanise:v:使机械化|mechanisation:n:机械化
magnify:v:放大；夸大|magnification:n:放大倍率|magnificent:adj:壮丽的|magnificence:n:宏伟；壮丽|magnificently:adv:壮丽地|magnitude:n:巨大；震级
main:adj:主要的|mainly:adv:主要地|mainstream:n:主流
maintain:v:维持；保养|maintenance:n:维护；保养|maintainable:adj:可维持的
major:adj:主要的|majority:n:大多数
manage:v:管理|management:n:管理|manager:n:经理|managerial:adj:管理的|manageable:adj:易管理的|unmanageable:adj:难以应付的
mandate:n:授权；命令|mandatory:adj:强制性的
manipulate:v:操纵；操作|manipulation:n:操纵；处理|manipulative:adj:善于操纵他人的
manual:adj:手工的|manually:adv:手动地
manufacture:v:大规模制造|manufacturer:n:制造商|manufacturing:n:制造业
margin:n:边缘；差额|marginal:adj:微小的|marginally:adv:略微地|marginalise:v:使边缘化|marginalisation:n:边缘化
marine:adj:海洋的|maritime:adj:海事的|submarine:n:潜艇
mark:v:标记；评分|marked:adj:显著的|markedly:adv:明显地|marker:n:标记
marvel:n:奇迹；惊叹|marvellous:adj:极好的
mass:n:大量；团块|massive:adj:巨大的|massively:adv:极大地|amass:v:积聚；积累
master:n:大师；精通|mastery:n:精通；掌控|masterpiece:n:杰作
match:v:匹配；比赛|matchless:adj:无与伦比的|unmatched:adj:无与伦比的
material:n:材料|materialise:v:实现|materialism:n:物质主义|materialistic:adj:物质主义的
mature:adj:成熟的|maturity:n:成熟|immature:adj:不成熟的|immaturity:n:不成熟
maximum:n:最大值|maximise:v:最大化
mean:v:意思是|meaning:n:意义；含义|meaningful:adj:有意义的|meaningless:adj:毫无意义的
measure:v:测量；措施|measurement:n:测量；尺寸|measurable:adj:可衡量的|immeasurable:adj:不可估量的
media:n:媒体|medium:n:媒介|mediate:v:调解；斡旋|mediation:n:调解|mediator:n:调解人|intermediate:adj:中级的
medicine:n:医学；药|medical:adj:医学的|medication:n:药物治疗|medicinal:adj:药用的
melt:v:融化|melting:adj:正在融化的|molten:adj:熔融的
member:n:成员；会员|membership:n:会员身份
memory:n:记忆；回忆|memorise:v:熟记；背诵|memorable:adj:难忘的|memorial:n:纪念碑|memoir:n:回忆录|memorandum:n:备忘录|commemorate:v:纪念
mental:adj:精神的|mentally:adv:在精神上|mentality:n:心态
mention:v:提及；说起|unmentioned:adj:未提及的
mere:adj:仅仅的|merely:adv:仅仅
metaphor:n:隐喻；暗喻|metaphorical:adj:隐喻的
microscope:n:显微镜|microscopic:adj:微观的|microcosm:n:缩影
migrate:v:迁徙；移居|migration:n:迁徙；迁移|migrant:n:候鸟；移民|migratory:adj:迁徙的
mild:adj:温和的|mildly:adv:温和地
militant:adj:激进好斗的|military:adj:军事的|militia:n:民兵组织
mime:v:演哑剧|mimic:v:模仿；戏仿|mimicry:n:拟态；模仿
mind:n:头脑；介意|mindful:adj:留心的|mindfulness:n:正念|mindless:adj:盲目的|remind:v:提醒|reminder:n:提醒物
mine:n:矿井；开采|miner:n:矿工|mining:n:采矿业|mineral:n:矿物|undermine:v:逐渐削弱|underminer:n:破坏者
minimum:n:最小值|minimal:adj:极小的|minimise:v:使最小化|minimalist:n:极简主义者
minister:n:部长；牧师|ministry:n:政府部门|ministerial:adj:部长的
minor:adj:较小的|minority:n:少数
mitigate:v:减轻；缓和|mitigation:n:缓解；减轻|mitigating:adj:减轻罪责的
mix:v:混合|mixture:n:混合物|intermix:v:混合
mobile:adj:可移动的|mobility:n:流动性|mobilise:v:动员；调动|immobile:adj:固定不动的
moderate:adj:适度的|moderately:adv:适度地|moderation:n:适度；节制|moderator:n:主持人
modern:adj:现代的|modernise:v:使现代化|modernisation:n:现代化|modernism:n:现代主义|modernist:n:现代派|modernity:n:现代性
modify:v:修改；改进|modification:n:修改；改进|unmodified:adj:未改动的
moist:adj:潮湿的|moisture:n:水分；湿气|moisturise:v:保湿
moment:n:片刻；时刻|momentary:adj:短暂的|momentous:adj:极其重大的|momentum:n:动力；势头
moral:adj:道德的|morality:n:道德；品德|moralistic:adj:爱说教的|immoral:adj:不道德的|morale:n:士气
mortal:adj:凡人的|mortality:n:死亡率|immortal:adj:不朽的
motion:n:运动；提议|motionless:adj:静止不动的
motive:n:动机；诱因|motivate:v:激励；激发|motivation:n:动力；动机|motivational:adj:励志的|demotivate:v:使失去动力
mount:v:登上；组织|mountain:n:山|mountainous:adj:多山的|surmount:v:克服；越过|insurmountable:adj:难以逾越的
move:v:移动；搬家|movement:n:运动；活动|movable:adj:可移动的|moving:adj:感人的|remove:v:移除；去除|removal:n:移除；搬迁|remover:n:清除剂
multiple:adj:多个的|multiply:v:乘；繁殖|multiplication:n:乘法；激增
municipality:n:自治市|municipal:adj:市政的
mystery:n:神秘；谜|mysterious:adj:神秘的|mystify:v:使困惑不解
narrate:v:叙述；解说|narrative:n:叙事；故事|narrator:n:叙述者|narration:n:旁白；叙述
nation:n:国家；民族|national:adj:国家的|nationality:n:国籍|international:adj:国际的|internationalist:n:国际主义者|multinational:adj:跨国的|nationalism:n:民族主义
native:adj:本地的|nativity:n:出生
nature:n:自然；本性|natural:adj:自然的|naturally:adv:自然地|unnatural:adj:反常的|supernatural:adj:超自然的
navigate:v:导航；航行|navigation:n:导航；航行|navigator:n:领航员|navigable:adj:可通航的
necessary:adj:必要的|necessarily:adv:必然地|unnecessary:adj:不必要的|necessity:n:必需品|necessitate:v:使成为必需|necessitous:adj:贫困的
negate:v:否定；取消|negative:adj:消极的|negatively:adv:消极地|negativity:n:消极情绪
neglect:v:忽视|negligence:n:疏忽；失职|negligent:adj:疏忽大意的|negligible:adj:微不足道的
negotiate:v:谈判；协商|negotiation:n:谈判；协商|negotiator:n:谈判代表|negotiable:adj:可协商的
nerve:n:神经；勇气|nervous:adj:紧张的|neural:adj:神经的|neurology:n:神经学
new:adj:新的|newly:adv:最近|renew:v:更新；续订|renewable:adj:可再生的|renewal:n:更新；复兴
nominal:adj:名义上的|nominally:adv:名义上|nominate:v:提名；任命|nomination:n:提名|nominee:n:被提名人
norm:n:规范；常态|normal:adj:正常的|normally:adv:通常地|abnormal:adj:异常的|abnormality:n:异常|normalise:v:使正常化
nostalgia:n:怀旧|nostalgic:adj:怀旧的|nostalgically:adv:怀旧地
note:n:笔记；注意|notable:adj:显著的|notably:adv:尤其|noteworthy:adj:值得注意的|notation:n:记号；乐谱
notice:v:注意到|noticeable:adj:显而易见的|noticeably:adv:明显地|unnoticed:adj:未被注意的
notify:v:正式通知|notification:n:通知；通告
notorious:adj:臭名昭著的|notoriety:n:恶名|notoriously:adv:众所周知地(贬)
nourish:v:滋养；怀有|nourishment:n:营养；食物|nourishing:adj:有营养的|malnutrition:n:营养不良
number:n:数字；数量|numerous:adj:众多的|numerical:adj:数字的|numeracy:n:计算能力|innumerable:adj:数不清的
nurse:n:护士；照料|nursery:n:托儿所|nurture:v:养育；培养
nutrition:n:营养|nutritional:adj:营养的|nutritionally:adv:在营养方面|nutritious:adj:有营养的|nutrient:n:营养物质|nutritionist:n:营养学家
obey:v:服从；遵守|obedience:n:服从|obedient:adj:顺从的|disobey:v:违抗|disobedient:adj:不顺从的
object:v:反对；物体|objection:n:反对；异议|objectionable:adj:令人反感的|objectify:v:物化
objective:adj:客观的|objectively:adv:客观地|objectivity:n:客观性
oblige:v:迫使；帮忙|obligation:n:义务；责任|obligatory:adj:强制性的|obliged:adj:感激的
observe:v:观察；遵守|observation:n:观察；评论|observer:n:观察者|observant:adj:敏锐的|observable:adj:可观察的|observatory:n:天文台
obsess:v:使痴迷|obsession:n:痴迷；执念|obsessive:adj:着迷的|obsessional:adj:强迫性的
obtain:v:获得；存在|obtainable:adj:可获得的
occasion:n:场合；时机|occasional:adj:偶尔的|occasionally:adv:偶尔
occupy:v:占用；占领|occupation:n:职业；占领|occupational:adj:职业的|occupant:n:居住者|preoccupy:v:使全神贯注
occur:v:发生；出现|occurrence:n:发生；事件|recur:v:再次发生|recurring:adj:反复出现的|recurrence:n:复发；重现
odd:adj:奇怪的|oddly:adv:奇怪地|odds:n:几率
offend:v:冒犯；犯罪|offence:n:罪行；冒犯|offensive:adj:冒犯的|offensiveness:n:冒犯性|offender:n:违法者|inoffensive:adj:无害的
opaque:adj:不透明的|opaquely:adv:晦涩地|opaqueness:n:不透明|opacity:n:不透明度
operate:v:操作；运转|operation:n:手术；运作|operational:adj:运作的|operator:n:操作员
opinion:n:观点；看法|opinionated:adj:固执己见的
oppose:v:反对；对抗|opposition:n:反对|opponent:n:对手|opposite:adj:相反的
optic:adj:视觉的|optical:adj:光学的|optics:n:光学|optometrist:n:验光师
optimism:n:乐观主义|optimistic:adj:乐观的|optimist:n:乐观者
optimum:n:最佳状态|optimal:adj:最优的|optimise:v:优化|optimisation:n:优化
option:n:选择|optional:adj:可选择的
order:n:顺序；命令|orderly:adj:有序的|disorder:n:混乱；失调|disorderly:adj:混乱的
ordinary:adj:普通的|ordinarily:adv:通常|extraordinary:adj:非凡的
organ:n:器官；机构|organic:adj:有机的|organism:n:生物|organise:v:组织；筹备|organisation:n:组织；机构|organiser:n:组织者|organised:adj:有条理的
orient:v:确定方向|orientate:v:使适应|orientation:n:方向|reorient:v:重新定位|disorientate:v:使迷失方向
origin:n:起源；出身|original:adj:最初的|originally:adv:起初|originality:n:独创性|originate:v:起源；发起|origination:n:起源|originator:n:创始人|originative:adj:有独创性的|aboriginal:adj:土著的
ornament:n:装饰品|ornamental:adj:装饰性的|ornamenter:n:装饰工
orthodox:adj:正统的|orthodoxy:n:正统观念|unorthodox:adj:非正统的
out:adv:在外面|outer:adj:外表的|outward:adj:向外的|outskirts:n:郊区|outcome:n:结果|output:n:产量|outset:n:开端|outpost:n:前哨站
overwhelm:v:压倒|overwhelming:adj:压倒性的|overwhelmingly:adv:压倒性地
oxygen:n:氧气|oxide:n:氧化物|oxidise:v:氧化|oxidation:n:氧化作用
pack:v:打包；包装|package:n:包裹|packaging:n:包装材料|repack:v:重新包装|unpack:v:打开包裹
parallel:adj:平行的|unparalleled:adj:无与伦比的
parameter:n:参数；界限|parametric:adj:参数的
part:n:部分；参与|partly:adv:部分地|particle:n:微粒；粒子|particulate:n:微粒物|particular:adj:特定的|particularly:adv:尤其|particularity:n:独特性|compartment:n:隔间；车厢|counterpart:n:对应的人或物
participate:v:参与；参加|participation:n:参与|participant:n:参与者|participatory:adj:参与式的
pass:v:通过；传递|passage:n:通道；段落|passenger:n:乘客|passing:adj:短暂的|surpass:v:超越；胜过|bypass:v:绕过；旁路
passion:n:激情；热爱|passionate:adj:热情的|passionately:adv:热情地
pasture:n:牧场；草场|pasturage:n:放牧；牧草
pay:v:支付；报酬|payment:n:付款；报酬|payable:adj:应付的|repay:v:偿还；报答|repayment:n:还款|payroll:n:工资单
pedestrian:n:行人|pedestrianise:v:划为步行区
penal:adj:刑罚的|penalise:v:处罚|penalty:n:惩罚；罚款
penetrate:v:穿透；渗透|penetration:n:渗透|penetrating:adj:尖锐的
people:n:人民；民众|populate:v:居住于|population:n:人口；种群|populace:n:大众；平民|popular:adj:受欢迎的|popularity:n:普及；人气|popularise:v:普及；推广|popularisation:n:普及|unpopular:adj:不受欢迎的
perceive:v:察觉；看待|perception:n:感知；看法|perceptive:adj:有洞察力的|perceptual:adj:感知的|perceptible:adj:可察觉的|imperceptible:adj:难以察觉的
percent:n:百分之…|percentage:n:百分比
perform:v:表演；执行|performance:n:表演；性能|performer:n:表演者|outperform:v:表现优于
period:n:时期；句号|periodic:adj:周期性的|periodical:n:期刊|periodically:adv:定期地
permanent:adj:永久的|permanently:adv:永久地|permanence:n:永久性|permanency:n:永久性
permeate:v:渗透；弥漫|permeation:n:渗透|permeable:adj:可渗透的|permeant:adj:渗透的
permit:v:允许；许可证|permission:n:许可；批准|permissible:adj:允许的|permissive:adj:宽容的
perpetual:adj:永久的|perpetuate:v:使长存|perpetually:adv:持续不断地
perplex:v:使困惑|perplexity:n:困惑|perplexing:adj:令人费解的
persist:v:坚持|persistence:n:坚持；持续|persistent:adj:执着的|persistently:adv:持续地
person:n:人|personal:adj:个人的|personally:adv:就个人而言|personality:n:性格；名人|personalise:v:使个性化|personnel:n:全体员工|impersonal:adj:冷漠的
persuade:v:说服；劝说|persuasion:n:说服力|persuasive:adj:有说服力的
phenomenon:n:现象；奇才|phenomenal:adj:非凡的
philosophy:n:哲学；信条|philosopher:n:哲学家|philosophical:adj:哲学的
physics:n:物理学|physical:adj:身体的|physically:adv:身体上|physicist:n:物理学家|physician:n:内科医生
picture:n:图画；描绘|pictorial:adj:图画的|picturesque:adj:风景如画的
plagiarise:v:抄袭；剽窃|plagiarism:n:抄袭；剽窃
plan:n:计划；规划|planner:n:规划师|planning:n:规划
plant:n:植物；工厂|plantation:n:种植园|implant:v:植入|transplant:v:移植|transplantation:n:移植|transplantable:adj:可移植的
plausible:adj:貌似有理的|plausibility:n:合理性|plausibly:adv:貌似合理地|implausible:adj:难以置信的
point:n:观点；要点|pointed:adj:尖锐的|pointer:n:指示物|pointless:adj:毫无意义的|pinpoint:v:精确定位
policy:n:政策；方针|politics:n:政治|political:adj:政治的|politician:n:政治家|politically:adv:在政治上
polish:v:抛光；润色|polished:adj:精湛的
poll:n:民意调查|polling:n:投票；民调
pollute:v:污染|pollution:n:污染|pollutant:n:污染物|polluted:adj:受污染的
poor:adj:贫穷的|poorly:adv:糟糕地|poverty:n:贫困；缺乏
portable:adj:便携式的|portability:n:便携性|transport:v:运输|transportation:n:交通运输
portion:n:部分；一份|proportion:n:比例；份额|proportional:adj:成比例的|disproportionate:adj:不成比例的
pose:v:提出；造成|position:n:位置；立场|posture:n:姿势；态度|interpose:v:插入；干预
positive:adj:积极的|positively:adv:积极地
possess:v:拥有；具备|possession:n:所有权|possessive:adj:占有欲强的
postpone:v:推迟；延期|postponement:n:延期
potent:adj:强效的|potential:adj:潜在的|potentially:adv:潜在地|impotent:adj:无力的
practise:v:练习；实践|practice:n:实践；惯例|practical:adj:实际的|practically:adv:几乎|practicality:n:实用性|impractical:adj:不切实际的|practitioner:n:从业者
precede:v:先于；领先|precedent:n:先例|preceding:adj:在前的|unprecedented:adj:史无前例的|precedable:adj:可先于的
precise:adj:精确的|precisely:adv:精确地|precision:n:精确度|imprecise:adj:不精确的
predator:n:捕食者|predatory:adj:捕食性的
predict:v:预测；预言|prediction:n:预测|predictable:adj:可预测的|unpredictable:adj:不可预测的|predictive:adj:预测性的
prefer:v:更喜欢|preference:n:偏好|preferable:adj:更可取的|preferably:adv:最好是|preferential:adj:优惠的
pregnant:adj:怀孕的|pregnancy:n:怀孕
prepare:v:准备；配制|preparation:n:准备；制剂|prepared:adj:有准备的|unprepared:adj:毫无准备的
prescribe:v:开处方|prescription:n:处方；对策|prescriptive:adj:规定性的
present:adj:当前的|presence:n:在场；存在|presentation:n:演示；报告|presenter:n:主持人|presently:adv:目前；不久
preserve:v:保护；保存|preservation:n:保护；保存|preservative:n:防腐剂
preside:v:主持；掌管|president:n:总统；校长|presidential:adj:总统的|presidency:n:总统任期
press:v:按压|pressure:n:压力；气压|pressing:adj:紧迫的
presume:v:假定；推测|presumption:n:假定；推定|presumably:adv:大概
pretend:v:假装；佯称|pretence:n:假装；借口|pretension:n:自命不凡|pretentious:adj:炫耀的
prevail:v:盛行|prevalent:adj:普遍的|prevalence:n:流行度
prevent:v:防止；阻止|prevention:n:预防|preventive:adj:预防性的|preventable:adj:可预防的
previous:adj:先前的|previously:adv:先前
prime:adj:首要的|primary:adj:首要的|primarily:adv:主要地|primitive:adj:原始的|premier:adj:首要的
principle:n:原则；原理|principled:adj:有原则的
print:v:印刷；打印|printer:n:打印机|footprint:n:足迹|blueprint:n:蓝图
prior:adj:先前的|priority:n:当务之急|prioritise:v:优先处理
private:adj:私人的|privacy:n:隐私；独处|privately:adv:私下地|privatise:v:私有化|privatisation:n:私有化
privilege:n:特权；荣幸|privileged:adj:享有特权的
probable:adj:很可能的|probably:adv:大概|probability:n:可能性|improbable:adj:不大可能的
probation:n:试用期|probationary:adj:试用的
proceed:v:继续进行|procedure:n:步骤；程序|procedural:adj:程序上的|process:n:过程；加工|procession:n:队列；行列|processor:n:处理器
produce:v:生产；引起|product:n:产品；产物|production:n:生产；产量|productive:adj:多产的|productivity:n:生产力|producer:n:生产商|reproduce:v:复制；繁殖|reproduction:n:繁殖；复制|counterproductive:adj:适得其反的
profess:v:声称|profession:n:职业；行业|professional:adj:专业的|professor:n:教授
profit:n:利润；获益|profitable:adj:有利可图的|unprofitable:adj:无利可图的
programme:n:计划；节目|programmer:n:程序员|programming:n:编程
prohibit:v:禁止|prohibition:n:禁令；禁止|prohibitive:adj:高昂得令人望而却步的
project:n:项目；投射|projection:n:预测；投影|projector:n:投影仪
prominent:adj:著名的|prominence:n:显赫；突出
promise:n:承诺；预示|promising:adj:有前途的
promote:v:促进；晋升|promotion:n:晋升；促销|promoter:n:发起人
prompt:v:促使|promptly:adv:立即
proof:n:证据；证明|prove:v:证明|proven:adj:经证实的|disprove:v:反驳；证伪
propagate:v:繁殖；传播|propagation:n:传播；繁殖|propaganda:n:政治宣传
propel:v:推动；推进|propellant:n:推进剂|propeller:n:螺旋桨
property:n:财产；房产|proprietor:n:业主
propose:v:提议；求婚|proposal:n:提议；方案|proposition:n:主张；命题
prospect:n:前景；展望|prospective:adj:预期的|prospectus:n:招生简章
prosper:v:繁荣；兴旺|prosperity:n:繁荣；昌盛|prosperous:adj:繁荣的
protect:v:保护；防护|protection:n:保护|protective:adj:保护的|protector:n:保护者
provide:v:提供；规定|provision:n:供给；条款|provisional:adj:临时的|provider:n:供应方|provided:conj:假如；只要
psychology:n:心理学|psychological:adj:心理的|psychologist:n:心理学家|psychotherapy:n:心理治疗
public:adj:公众的|publicly:adv:公开地|publicity:n:宣传|publicise:v:宣传|publication:n:出版物|publish:v:出版；发表|publisher:n:出版商
punctual:adj:准时的|punctuality:n:守时|punctually:adv:准时地
purchase:v:购买；采购|purchaser:n:购买者
pure:adj:纯粹的|purely:adv:纯粹地|purity:n:纯度；纯洁|purify:v:净化；提纯|purification:n:净化|purist:n:纯粹主义者
purpose:n:目的；意图|purposeful:adj:有明确目标的|purposely:adv:故意地
puzzle:n:谜；使困惑|puzzling:adj:令人费解的|puzzled:adj:困惑的
qualify:v:取得资格|qualification:n:资格证|qualified:adj:合格的|disqualify:v:取消资格|unqualified:adj:不合格的
quality:n:质量；品质|qualitative:adj:定性的
quantity:n:数量；大量|quantitative:adj:定量的|quantify:v:量化
question:n:问题；质疑|questionnaire:n:调查问卷|questionable:adj:可疑的|unquestionable:adj:无可置疑的
quote:v:引用；报价|quotation:n:引语|unquote:n:引语结束
radiate:v:辐射；散发|radiation:n:辐射|radiant:adj:光芒四射的|radiator:n:暖气片|radius:n:半径
range:n:范围|ranger:n:护林员
rare:adj:稀有的|rarely:adv:很少；罕见|rarity:n:罕见；珍品
rate:n:比率；速度|rating:n:评级|ratio:n:比率；比例|ration:n:定量配给|overrate:v:高估|underrate:v:低估
rational:adj:理性的|rationally:adv:理性地|rationale:n:基本原理|rationalise:v:合理化|irrational:adj:不理性的
real:adj:真实的|really:adv:真正地|reality:n:现实|realise:v:意识到|realisation:n:认识；实现|realistic:adj:现实的|realistically:adv:现实地|unrealistic:adj:不切实际的|realism:n:现实主义
reason:n:原因；理性|reasonable:adj:合理的|unreasonable:adj:不合理的|reasoning:n:推理
receive:v:收到；接待|receipt:n:收据；收到|reception:n:接待处|receptionist:n:前台接待员|receiver:n:接收器|recipient:n:接受者|receptive:adj:乐于接受的
recognise:v:认出；承认|recognition:n:识别；认可|recognisable:adj:可辨认的
recommend:v:推荐；建议|recommendation:n:建议
recruit:v:招聘；征募|recruitment:n:招聘；招募|recruiter:n:招聘人员
rectangle:n:长方形|rectangular:adj:矩形的
reduce:v:减少；降低|reduction:n:减少；降价
refer:v:提及；参考|reference:n:参考；提及|referee:n:裁判|referendum:n:全民公投
reflect:v:反映；反射|reflection:n:反思；倒影|reflective:adj:反光的
regard:v:认为；看待|regarding:prep:关于|regardless:adv:不管；不顾|disregard:v:漠视；无视
region:n:地区；区域|regional:adj:地区的
register:v:注册；登记|registration:n:登记；注册|registry:n:登记处|unregistered:adj:未注册的
regular:adj:定期的|regularly:adv:定期地|regularity:n:规律性|irregular:adj:不规则的|irregularity:n:不规律|regulate:v:监管；调节|regulation:n:规章；调控|regulator:n:监管机构|regulatory:adj:监管的|deregulate:v:放松管制|deregulation:n:放松管制
rehearse:v:排练；预演|rehearsal:n:排练；彩排
reject:v:拒绝；排斥|rejection:n:拒绝；排斥
relate:v:联系；讲述|relation:n:关系；亲戚|relationship:n:关系；联系|relative:adj:相对的|relatively:adv:相对地|related:adj:相关的|unrelated:adj:无关的|interrelationship:n:相互关系
relax:v:放松；放宽|relaxation:n:放松；消遣|relaxing:adj:令人放松的|relaxed:adj:放松的
relevant:adj:相关的|relevance:n:相关性|irrelevant:adj:无关的
relieve:v:缓解；减轻|relief:n:宽慰；缓解
religion:n:宗教；信仰|religious:adj:宗教的
rely:v:依靠；信赖|reliable:adj:可靠的|reliability:n:可靠性|unreliable:adj:不可靠的|reliance:n:依赖；依靠|reliant:adj:依赖的
remain:v:保持；剩余|remainder:n:剩余部分|remains:n:遗迹；残骸|remnant:n:残余；遗迹
remark:v:评论；谈到|remarkable:adj:非凡的|remarkably:adv:异常地
remote:adj:偏远的|remotely:adv:遥远地
render:v:致使；提供|rendering:n:呈现；演绎|rendition:n:演唱
rent:v:租用；租金|rental:n:租赁；租金
repel:v:击退；排斥|repellent:n:驱虫剂|repulse:v:击退|repulsive:adj:令人厌恶的
replace:v:替换；取代|replacement:n:替代品|irreplaceable:adj:不可替代的
represent:v:代表；描绘|representation:n:代表；描绘|representative:n:代表
reptile:n:爬行动物|reptilian:adj:爬行动物的
reputation:n:名声；信誉|reputable:adj:声誉良好的|disreputable:adj:名声不好的|reputed:adj:普遍认为的
require:v:需要；要求|requirement:n:要求|requisite:adj:必需的|prerequisite:n:先决条件|requisition:n:征用
resemble:v:看起来像|resemblance:n:相似之处
reserve:v:预订；保留|reservation:n:预订|reserved:adj:内向矜持的
reside:v:居住；存在|residence:n:住处；居住|resident:n:居民|residential:adj:住宅区的
resign:v:辞职；顺从|resignation:n:辞职；顺从
resist:v:抵抗；抵制|resistance:n:抵制；阻力|resistant:adj:有抵抗力的|irresistible:adj:难以抗拒的
resolve:v:解决；决心|resolution:n:决心；决议|resolute:adj:坚决的|unresolved:adj:未解决的|resoluble:adj:可解决的
resource:n:资源；机敏|resourceful:adj:足智多谋的
respect:n:尊重；方面|respectful:adj:恭敬的|respectable:adj:体面的|respective:adj:各自的|respectively:adv:各自地|disrespectful:adj:无礼的|irrespective:adv:不顾；不论
respond:v:回应|response:n:回应；反应|respondent:n:受访者|responsive:adj:反应积极的|responsible:adj:负责的|responsibility:n:责任|irresponsible:adj:不负责任的
restore:v:恢复；修复|restoration:n:修复；恢复
restrain:v:抑制；克制|restraint:n:克制；约束
restrict:v:限制；约束|restriction:n:限制；规定|restrictive:adj:限制性的|unrestricted:adj:不受限制的
retail:n:零售|retailer:n:零售商|retailing:n:零售业
retain:v:保留；保持|retention:n:保留
reveal:v:揭露；显示|revelation:n:揭露
reverse:v:颠倒；逆转|reversal:n:逆转；反转|reversible:adj:可逆的|irreversible:adj:不可逆的
review:v:审查；复习|reviewer:n:审稿人
revive:v:复兴；苏醒|revival:n:复兴；重振
revoke:v:撤销；废除|revocation:n:撤销|irrevocable:adj:不可撤销的
revolve:v:旋转；围绕|revolution:n:革命；巨变|revolutionary:adj:革命性的|revolutionise:v:彻底变革
reward:n:奖励；回报|rewarding:adj:有成就感的；值得的|unrewarding:adj:无回报的
rigour:n:严谨；严酷|rigorous:adj:严谨的|rigorously:adv:严格地
robust:adj:强健的|robustness:n:稳健性|robustly:adv:强劲地
round:adj:圆的；回合|surround:v:包围；环绕|surroundings:n:周围环境
routine:n:常规|routinely:adv:例行地
rude:adj:粗鲁的|rudeness:n:无礼|rudely:adv:粗鲁地
ruin:v:毁坏；废墟|ruinous:adj:毁灭性的
sacred:adj:神圣的|sacrifice:n:牺牲；献祭|sacrificial:adj:牺牲的
sad:adj:悲伤的|sadden:v:使难过|sadness:n:悲伤|sadly:adv:令人遗憾地
saline:adj:含盐的|salinity:n:盐度|salinisation:n:盐碱化
sanitary:adj:卫生的|sanitation:n:卫生设施|unsanitary:adj:不卫生的
satisfy:v:使满意|satisfaction:n:满足；满意|satisfactory:adj:令人满意的|unsatisfactory:adj:不令人满意的|satisfied:adj:满意的|dissatisfied:adj:不满意的
scan:v:扫描；浏览|scanner:n:扫描仪
scandal:n:丑闻|scandalous:adj:令人愤慨的|scandalise:v:使震惊愤慨
scarce:adj:稀缺的；匮乏的|scarcity:n:稀缺；短缺|scarcely:adv:几乎不
scene:n:场景；现场|scenery:n:风景|scenic:adj:风景优美的
scholar:n:学者|scholarship:n:奖学金|scholarly:adj:学术的
science:n:科学|scientific:adj:科学的|scientist:n:科学家|scientifically:adv:科学地
seal:v:密封；海豹|sealed:adj:密封的
season:n:季节；调味|seasonal:adj:季节性的|seasoning:n:调味品
seclude:v:使隔绝|secluded:adj:幽静的|seclusion:n:隐居；隔绝
second:num:第二；秒|secondary:adj:次要的|secondarily:adv:其次
secret:adj:秘密的|secretly:adv:秘密地|secrecy:n:保密；隐秘|secrete:v:分泌；藏匿|secretion:n:分泌物|secretary:n:秘书；部长
section:n:部分；章节|sector:n:行业；部门|sectional:adj:局部的
secure:adj:安全的|security:n:安全；安保|securely:adv:牢固地|securable:adj:可获得的|insecure:adj:缺乏安全感的|insecurity:n:不安全感
sediment:n:沉积物|sedimentary:adj:沉积岩的|sedimentation:n:沉积作用
see:v:看见；理解|sight:n:视力；景象|oversee:v:监督；监管
segment:n:部分；分割|segmented:adj:分段的|segmentation:n:细分；分割
segregate:v:隔离；分开|segregation:n:隔离|segregated:adj:隔离的
select:v:选择|selection:n:挑选|selective:adj:有选择性的
senior:adj:高级的|seniority:n:资历；年长
sense:n:感觉；意义|sensation:n:感觉；轰动|sensational:adj:轰动的|sensible:adj:明智的|sensitive:adj:敏感的|sensitivity:n:敏感度|sensory:adj:感官的|sentient:adj:有感知能力的|senseless:adj:无意义的
separate:adj:分开的|separation:n:分离；分居|separately:adv:分别地|inseparable:adj:密不可分的
sequence:n:顺序|sequential:adj:按顺序的|consecutive:adj:连续的
series:n:系列；连续|serial:n:连载
serve:v:服务；担任|service:n:服务；保养|servant:n:仆人|server:n:服务器
settle:v:定居；解决|settlement:n:定居点|settler:n:移民|setting:n:环境；背景
severe:adj:严重的|severely:adv:严重地|severity:n:严重程度
shade:n:阴凉；色度|shady:adj:阴凉的|shadow:n:阴影|overshadow:v:使相形见绌
shake:v:摇动；动摇|shaky:adj:摇晃的
ship:n:船；运送|shipment:n:运输|shipping:n:航运
short:adj:短的|shorten:v:缩短|shortage:n:短缺|shortly:adv:不久|shortcoming:n:缺点|shorthand:n:速记
show:v:展示；演出|showcase:n:展示柜
shrink:v:缩小；退缩|shrinkage:n:收缩；缩水
shy:adj:害羞的|shyness:n:害羞
sign:n:标志；迹象|signal:n:信号；示意|signature:n:签名|signify:v:意味着|significant:adj:显著的|significantly:adv:显著地|significance:n:重要性|insignificant:adj:微不足道的|signpost:n:路标
similar:adj:相似的|similarly:adv:同样地|similarity:n:相似点|dissimilar:adj:不同的
simple:adj:简单的|simply:adv:仅仅|simplicity:n:简洁；朴素|simplify:v:简化|simplification:n:简化|simplistic:adj:过于简单化的
simulate:v:模拟；假装|simulation:n:模拟；仿真|simulator:n:模拟器
simultaneous:adj:同时发生的|simultaneously:adv:同时地
sincere:adj:真诚的|sincerity:n:真诚|sincerely:adv:真诚地
site:n:地点；遗址|situate:v:使位于|situated:adj:坐落于…的|situation:n:形势；处境
slight:adj:轻微的|slightly:adv:略微
smart:adj:聪明的|smartly:adv:机敏地
smooth:adj:光滑的|smoothly:adv:顺利地
social:adj:社会的|society:n:社会；协会|sociable:adj:好交际的|socialise:v:社交|sociology:n:社会学|sociologist:n:社会学家
solar:adj:太阳的|sun:n:太阳|sunny:adj:晴朗的|sunshine:n:阳光
sole:adj:唯一的|solely:adv:仅仅
solid:adj:固体的|solidify:v:凝固；巩固|solidarity:n:团结一致|solidity:n:坚固性
solve:v:解决；解答|solution:n:解决办法|soluble:adj:可溶的|solvable:adj:可解决的|unsolvable:adj:无解的|solvent:n:溶剂|solvency:n:偿付能力
sophisticated:adj:精密的|sophistication:n:精密；老练|unsophisticated:adj:简朴的|sophisticate:n:世故老练的人
sound:n:声音|soundly:adv:彻底地
source:n:来源；根源|outsource:v:外包
space:n:空间；太空|spacious:adj:宽敞的|spatial:adj:空间的|spacecraft:n:航天器
special:adj:特别的|specially:adv:专门地|especially:adv:尤其|specialist:n:专家|specialise:v:专攻|specialisation:n:专业化|specialized:adj:专业的|specialty:n:特产；专长
species:n:物种|specific:adj:具体的|specifically:adv:明确地|specify:v:具体说明|specification:n:规格|specimen:n:样本；标本
spectacle:n:奇观；景象|spectacular:adj:壮观的|spectator:n:观众|spectacles:n:眼镜
speculate:v:推测；投机|speculation:n:猜测；投机|speculative:adj:推测性的
speed:n:速度；加速|speedy:adj:迅速的
sphere:n:球体；领域|spherical:adj:球形的|hemisphere:n:半球
spine:n:脊柱；书脊|spinal:adj:脊柱的|spindle:n:纺锤；轴
stable:adj:稳定的|stability:n:稳定性|stabilise:v:使稳定|unstable:adj:不稳定的|instability:n:不稳定
stagnate:v:停滞|stagnant:adj:停滞的|stagnation:n:停滞
stain:n:污渍；染色|stainless:adj:不锈的
stand:v:站立；忍受|standing:n:地位|standpoint:n:立场；观点|standstill:n:停顿|standard:n:标准；规范|standardise:v:标准化|outstanding:adj:杰出的|withstand:v:抵御
state:n:状态；国家|statement:n:声明；报表|status:n:地位；状况|static:adj:静态的|stationary:adj:静止的|statue:n:雕像|statute:n:成文法|statutory:adj:法定的|estate:n:地产；庄园
statistic:n:统计数据|statistics:n:统计学|statistical:adj:统计的|statistically:adv:在统计上
steady:adj:稳步的|steadily:adv:稳步地
steep:adj:陡峭的|steeply:adv:急剧地
stereo:n:立体声|stereoscopic:adj:立体视觉的
stimulate:v:刺激；激励|stimulation:n:刺激；激励|stimulus:n:刺激物
strain:n:压力；拉伤|strained:adj:紧张的
strand:n:股；线|stranded:adj:滞留的|stranding:n:搁浅
strap:n:带子；捆扎|strapless:adj:无肩带的|strapped:adj:拮据的
strategy:n:战略；策略|strategic:adj:战略性的|strategist:n:战略家
stress:n:压力；强调|stressful:adj:压力大的|stressed:adj:焦虑紧张的
strike:v:撞击；罢工|striking:adj:引人注目的
strong:adj:强壮的|strength:n:力量；优势|strengthen:v:加强；巩固|strongly:adv:强烈地
structure:n:结构；建筑|structural:adj:结构性的|infrastructure:n:基础设施|restructure:v:重组|structured:adj:有条理的
stubborn:adj:固执的|stubbornly:adv:固执地|stubbornness:n:固执
study:v:学习；研究|student:n:学生|studio:n:工作室|studious:adj:勤奋好学的
subject:n:主题；学科|subjective:adj:主观的|subjectivism:n:主观主义|subjectivity:n:主观性
submerge:v:淹没|submerged:adj:水下的
submit:v:提交；屈服|submission:n:提交；服从|submissive:adj:顺从的
subscribe:v:订阅；赞同|subscription:n:订阅；捐款|subscriber:n:订阅者
subsequent:adj:随后的|subsequently:adv:随后；后来
subsidy:n:补贴；财政补助|subsidise:v:资助；补贴|subsidiary:adj:附属的
substance:n:物质；实质|substantial:adj:大量的|substantially:adv:大幅度地
substitute:v:替代；代替品|substitution:n:替代；替换
suburb:n:郊区|suburban:adj:郊区的
succeed:v:成功；继承|success:n:成功|successful:adj:成功的|successfully:adv:成功地|unsuccessful:adj:不成功的|succession:n:连续；继承|successive:adj:连续的|successor:n:继任者
suffer:v:遭受；受苦|suffering:n:痛苦；苦难|sufferer:n:患者
suffice:v:足够|sufficient:adj:充足的|sufficiently:adv:充分地|sufficiency:n:充足|insufficient:adj:不足的
suggest:v:建议；表明|suggestion:n:建议；迹象|suggestive:adj:引起联想的
suit:v:适合；套装|suitable:adj:合适的|suitably:adv:恰当地|suitability:n:适用性|unsuitable:adj:不合适的
sum:n:总和；金额|summary:n:总结；概要|summarise:v:总结；概括|summarisation:n:总结归纳
supervise:v:监督；指导|supervision:n:监督；管理|supervisor:n:主管；导师|supervisory:adj:监督的
supplement:n:补充物|supplementary:adj:补充的|supplementation:n:补充
supply:v:供应；供给|supplier:n:供应商
suppose:v:假设；认为|supposedly:adv:据称|supposition:n:推测；假定
suppress:v:镇压；抑制|suppression:n:压制；镇压|suppressant:n:抑制剂
sure:adj:确信的|surely:adv:想必；无疑|ensure:v:确保
surgeon:n:外科医生|surgery:n:外科手术|surgical:adj:外科的
survive:v:幸存|survival:n:幸存；生存|survivor:n:幸存者
susceptible:adj:易受影响的|susceptibility:n:易感性
suspect:v:怀疑|suspicion:n:怀疑；猜疑|suspicious:adj:可疑的
suspend:v:暂停；悬挂|suspension:n:暂停；悬架|suspended:adj:暂停的|suspender:n:吊带
sustain:v:维持；支撑|sustainable:adj:可持续的|sustainability:n:可持续性|unsustainable:adj:不可持续的|sustenance:n:食物；生计
symbol:n:象征；符号|symbolic:adj:象征性的|symbolise:v:象征|symbolism:n:象征主义
sympathy:n:同情；赞同|sympathetic:adj:同情的|sympathise:v:同情；理解
symptom:n:症状；征兆|symptomatic:adj:作为症状的
synthesis:n:综合；合成|synthesise:v:合成；综合|synthetic:adj:合成的|synthetically:adv:人工合成地
tackle:v:处理；抢断|tackler:n:擒抱防守队员
take:v:拿；采取|intake:n:摄入量|uptake:n:吸收|undertake:v:承担；着手|undertaking:n:艰巨任务|overtake:v:超过；追上|retake:v:重考；重拍
tech:n:技术|technical:adj:技术的|technician:n:技术员|technique:n:技巧；工艺|technology:n:科技；技术|technological:adj:科技的
temporary:adj:暂时的|temporarily:adv:暂时地
tempt:v:诱惑；吸引|temptation:n:诱惑|tempting:adj:诱人的
tend:v:倾向于|tendency:n:倾向；趋势
tense:adj:紧张的|tension:n:紧张局势|tensile:adj:抗拉的
term:n:术语；学期|terminology:n:专业术语
terminate:v:终止；结束|termination:n:终止|terminal:n:终点站
terrain:n:地形；地势|terrestrial:adj:陆地的|territory:n:领土；领域|territorial:adj:领土的
terror:n:恐怖；惊恐|terrify:v:使极度恐惧|terrifying:adj:令人恐惧的|terrific:adj:极好的|terrorism:n:恐怖主义|terrorist:n:恐怖分子
text:n:文本；课文|textbook:n:教科书|texture:n:质地；口感|textile:n:纺织品
theory:n:理论；学说|theoretical:adj:理论上的|theoretically:adv:在理论上|theorist:n:理论家
therapy:n:疗法；治疗|therapist:n:治疗师|therapeutic:adj:有疗效的
think:v:思考；认为|thought:n:想法；思想|thoughtful:adj:深思熟虑的|thoughtless:adj:欠考虑的|thinker:n:思想家
threat:n:威胁；隐患|threaten:v:威胁；危及|threatening:adj:具威胁性的
thrill:n:激动|thrilling:adj:扣人心弦的|thrilled:adj:非常兴奋的|thriller:n:惊悚片
thrive:v:繁荣|thriving:adj:蓬勃发展的
time:n:时间；时代|timely:adj:及时的|timeless:adj:永恒的|timetable:n:时刻表|meantime:n:其间|flexitime:n:弹性工作制
timid:adj:胆怯的|timidity:n:胆怯|timidly:adv:胆怯地
tolerate:v:容忍；耐受|tolerance:n:宽容|tolerant:adj:宽容的|intolerant:adj:不宽容的|tolerable:adj:可忍受的|intolerable:adj:无法忍受的
tool:n:工具；手段|toolkit:n:工具箱
tough:adj:艰难的|toughness:n:韧性；强硬
toxic:adj:有毒的|toxicity:n:毒性|toxin:n:毒素
trace:v:追踪；痕迹|traceable:adj:可追溯的|untraceable:adj:无迹可寻的
track:n:轨道；踪迹|tracker:n:追踪器
trade:n:贸易；行业|trader:n:交易员|trading:n:交易
tradition:n:传统；惯例|traditional:adj:传统的|traditionally:adv:传统上
tranquil:adj:宁静的；平静的|tranquility:n:宁静；安宁|tranquilise:v:使镇静
transcribe:v:抄录；转录|transcription:n:抄本；转录|transcript:n:成绩单
transfer:v:转移；转账|transferable:adj:可转移的|transference:n:转移；移情
transform:v:彻底改变|transformation:n:转型；变革|transformative:adj:具变革性的
transit:n:运输；过境|transition:n:过渡；转型|transitional:adj:过渡期的|transient:adj:短暂的
translate:v:翻译；转化|translation:n:翻译；译文|translator:n:笔译员
transmit:v:传输；传播|transmission:n:传播|transmitter:n:发射机
transparent:adj:透明的|transparency:n:透明度|transparently:adv:显而易见地
travel:v:旅行；传播|traveller:n:旅行者
treat:v:对待；治疗|treatment:n:治疗；对待|treaty:n:条约；协定|treatise:n:学术专著
trend:n:趋势；时尚|trendy:adj:时髦的
trick:n:诡计；诀窍|tricky:adj:棘手的
triumph:n:伟大胜利|triumphant:adj:得胜的
trivial:adj:琐碎的|trivialise:v:轻描淡写|triviality:n:琐事
tropic:n:回归线|tropical:adj:热带的|subtropical:adj:亚热带的
trust:n:信任；信托|trustworthy:adj:值得信赖的|untrustworthy:adj:不可信的|distrust:n:不信任|entrust:v:委托；托付
try:v:尝试；审理|trial:n:试验；审判
tube:n:管；地铁|tubular:adj:管状的
turn:v:转动；转变|turnover:n:营业额|upturn:n:好转|downturn:n:经济低迷|return:v:返回；回报
tutor:n:导师；辅导|tutorial:n:辅导课
type:n:类型；打字|typical:adj:典型的|typically:adv:通常|archetype:n:原型；典范|prototype:n:原型|stereotype:n:刻板印象
ubiquitous:adj:无处不在的|ubiquity:n:普遍存在
ultimate:adj:最终的|ultimately:adv:最终
unanimous:adj:全体一致的|unanimously:adv:一致地|unanimity:n:全体一致
understand:v:理解；明白|understanding:n:理解；协议|understandable:adj:合情合理的|misunderstand:v:误解|misunderstanding:n:误会
uniform:adj:统一的|uniformity:n:一致性|uniformly:adv:一律地
unite:v:团结；联合|united:adj:联合的|union:n:工会；联盟|unity:n:团结；统一|reunite:v:重聚|reunion:n:重逢；聚会
universe:n:宇宙；领域|universal:adj:普遍的|universally:adv:普遍地|university:n:大学
urban:adj:城市的|urbanise:v:使城市化|urbanisation:n:城市化
urge:v:敦促|urgent:adj:紧急的|urgently:adv:迫切地|urgency:n:紧迫性
use:v:使用；用途|useful:adj:有用的|useless:adj:无用的|usage:n:用法|user:n:用户|usable:adj:可用的|misuse:v:滥用；误用|reuse:v:再利用|reusable:adj:可重复使用的|utilise:v:利用|utilisation:n:利用|utility:n:实用性|utilitarian:adj:实用主义的
usual:adj:通常的|usually:adv:通常|unusual:adj:不寻常的
vacant:adj:空的|vacancy:n:空缺；空房|vacate:v:腾出；辞去|vacation:n:假期|vacuum:n:真空
valid:adj:有效的|validity:n:有效性|validate:v:验证；证实|validation:n:验证|invalid:adj:无效的
value:n:价值；重视|valuable:adj:贵重的|invaluable:adj:无价的|valueless:adj:毫无价值的|devalue:v:贬值|devaluation:n:贬值
vary:v:变化；不同|various:adj:各种各样的|variety:n:多样性|variation:n:变化；变体|variable:adj:易变的|variability:n:可变性|variant:n:变体；变种|invariable:adj:不变的|invariably:adv:总是
vast:adj:广阔的|vastly:adv:极大地
vegetable:n:蔬菜|vegetarian:n:素食者；素食的|vegetation:n:植被|revegetate:v:恢复植被
veil:n:面纱；遮掩|unveil:v:揭幕；公布
ventilate:v:使通风|ventilation:n:通风系统|ventilator:n:通风设备
verb:n:动词|verbal:adj:口头的|verbalise:v:用言语表达|verbatim:adv:逐字地|adverb:n:副词
verify:v:核实；查证|verification:n:核查；验证|verifiable:adj:可核实的
versatile:adj:多才多艺的|versatility:n:多功能性|versatilely:adv:灵活多变地
verse:n:诗节；韵文|version:n:版本；说法
vertical:adj:垂直的|vertically:adv:垂直地
veterinarian:n:兽医|veterinary:adj:兽医的|vet:n:兽医；审查
viable:adj:可行的|viability:n:可行性
vibrant:adj:充满活力的|vibrate:v:振动|vibration:n:振动；颤动
vicious:adj:恶毒的|viciously:adv:恶毒地|viciousness:n:凶残
victim:n:受害者|victimise:v:迫害
view:n:观点；视野|viewer:n:观众|viewpoint:n:观点；视角|overview:n:概述|preview:n:预览
vigour:n:活力；精力|vigorous:adj:充满活力的|reinvigorate:v:使重振活力
vile:adj:卑鄙的|vileness:n:恶劣
violate:v:违反；侵犯|violation:n:违背；侵犯|inviolable:adj:不可侵犯的|inviolability:n:不可侵犯性
violent:adj:暴力的|violence:n:暴力；激烈|violently:adv:猛烈地
virtue:n:美德；优点|virtuous:adj:品德高尚的
visible:adj:可见的|visibility:n:能见度|visibly:adv:明显地|invisible:adj:看不见的|vision:n:视力；愿景|visual:adj:视觉的|visualise:v:想象|envision:v:展望；设想
vital:adj:至关重要的|vitality:n:活力|revitalise:v:振兴
vocabulary:n:词汇量|vocal:adj:声音的|vocation:n:职业；使命|vocational:adj:职业技术的
volume:n:体积；音量|voluminous:adj:大量的
volunteer:n:志愿者|voluntary:adj:自愿的|voluntarily:adv:自愿地|involuntary:adj:无意识的
vulgar:adj:粗俗的|vulgarity:n:粗俗|vulgarly:adv:粗俗地
vulnerable:adj:脆弱的|vulnerability:n:脆弱性|vulnerably:adv:脆弱地|invulnerable:adj:无懈可击的
warm:adj:温暖的|warmth:n:温暖；热情|warmly:adv:热情地
water:n:水；浇水|watery:adj:多水的|waterproof:adj:防水的|underwater:adj:水下的|waterfront:n:滨水区|waterborne:adj:水运的
weak:adj:虚弱的|weaken:v:削弱；变弱|weakness:n:弱点；虚弱
wealth:n:财富；大量|wealthy:adj:富裕的
weigh:v:称重；权衡|weight:n:重量；分量|overweight:adj:超重的|outweigh:v:比…更重要|weightless:adj:失重的
well:adv:好地；健康|welfare:n:福利；幸福|well-being:n:身心健康
wide:adj:宽的|widen:v:拓宽；扩大|widely:adv:广泛地|width:n:宽度|widespread:adj:普遍的|worldwide:adj:全世界的
will:n:意志；遗嘱|willing:adj:乐意的|willingness:n:意愿|unwilling:adj:不情愿的|goodwill:n:善意；商誉
wind:n:风|windy:adj:多风的
unwind:v:放松；解开|rewind:v:倒带
wit:n:机智；风趣|witty:adj:风趣机智的|witness:n:目击者|outwit:v:智胜
wonder:v:想知道|wonderful:adj:极好的
work:v:工作；奏效|worker:n:工人|workforce:n:劳动力|workaholic:n:工作狂|workshop:n:研讨会|overwork:v:过度劳累|teamwork:n:团队合作|fieldwork:n:实地考察
worth:adj:值得的|worthy:adj:值得的|unworthy:adj:不值得的|worthless:adj:毫无价值的|worthwhile:adj:值得花时间的
wrap:v:包裹；缠绕|wrapper:n:包装纸|unwrap:v:拆开包装
yield:v:产出；屈服|unyielding:adj:不屈的
young:adj:年轻的|youth:n:青春；青年|youthful:adj:年轻有活力的|youngster:n:年轻人
zone:n:区域；地带|zoning:n:土地分区规划
`.trim().split('\n');

  // =========================================================================
  // Bidirectional Lazy Word-Family Index (supports raw source & build LCP+POS)
  // =========================================================================
  const WF_POS_DECODE = ['n', 'adj', 'v', 'adv', 'prep', 'conj', 'num'];
  let _wfIndex = null;
  function getWordFamilyIndex() {
    if (_wfIndex) return _wfIndex;
    _wfIndex = new Map();
    const isLcp = WORD_FAMILY_CLUSTERS.length > 0 && /^[0-9A-Z]/.test(WORD_FAMILY_CLUSTERS[0]);
    let prevFirst = '';
    for (let i = 0; i < WORD_FAMILY_CLUSTERS.length; i++) {
      const raw = WORD_FAMILY_CLUSTERS[i];
      if (!raw) continue;
      const parts = raw.split('|');
      const entries = [];
      let prevW = '';
      for (let j = 0; j < parts.length; j++) {
        let w, pos, cn;
        if (isLcp) {
          const m = /^([0-9A-Z])([a-z-]*)([0-6])([\s\S]+)$/.exec(parts[j]);
          if (!m) continue;
          w = (j === 0 ? prevFirst : prevW).slice(0, parseInt(m[1], 36)) + m[2];
          pos = WF_POS_DECODE[+m[3]];
          cn = m[4];
          if (j === 0) prevFirst = w;
          prevW = w;
        } else {
          const seg = parts[j].split(':');
          if (seg.length < 3) continue;
          w = seg[0].trim().toLowerCase();
          pos = seg[1].trim();
          cn = seg.slice(2).join(':').trim();
        }
        if (w && pos && cn) entries.push({ w, pos, cn });
      }
      if (entries.length < 2) continue;
      for (let j = 0; j < entries.length; j++) {
        const cur = entries[j];
        const prev = _wfIndex.get(cur.w);
        if (!prev) {
          _wfIndex.set(cur.w, { selfPos: cur.pos, clusters: [entries] });
        } else {
          prev.clusters.push(entries);
        }
      }
    }
    return _wfIndex;
  }

  function lookupWordFamily(word) {
    const wLow = String(word || '').trim().toLowerCase();
    if (!wLow || /\s/.test(wLow)) return { selfPos: '', derivatives: [] };
    const idx = getWordFamilyIndex();
    let rec = idx.get(wLow);
    const exclude = new Set([wLow]);
    const variants = wfGetSpellingVariants(wLow);
    for (let i = 0; i < variants.length; i++) exclude.add(variants[i]);
    if (!rec) {
      for (let i = 0; i < variants.length; i++) {
        const hit = idx.get(variants[i]);
        if (hit) {
          rec = hit;
          break;
        }
      }
    }
    if (!rec) return { selfPos: '', derivatives: [] };
    const seen = new Set(exclude);
    const derivatives = [];
    for (let c = 0; c < rec.clusters.length; c++) {
      const list = rec.clusters[c];
      for (let j = 0; j < list.length; j++) {
        const item = list[j];
        if (seen.has(item.w)) continue;
        seen.add(item.w);
        derivatives.push({ w: item.w, pos: item.pos, cn: item.cn });
      }
    }
    return { selfPos: rec.selfPos || '', derivatives };
  }

  // =========================================================================
  // Precision Inflection Engine (Verbs, Nouns, Adjectives)
  // =========================================================================

  // ~215 Irregular Verbs: 'base:past:pp' (pipe-delimited, lazily indexed)
  const WF_IRREG_VERBS_RAW =
    'abide:abode / abided:abode / abided|arise:arose:arisen|awake:awoke:awoken|' +
    'babysit:babysat:babysat|be:was / were:been|bear:bore:borne|beat:beat:beaten|become:became:become|' +
    'befall:befell:befallen|begin:began:begun|behold:beheld:beheld|bend:bent:bent|bereave:bereft / bereaved:bereft / bereaved|' +
    'beset:beset:beset|bet:bet:bet|bid:bid:bid|bind:bound:bound|bite:bit:bitten|' +
    'bleed:bled:bled|blow:blew:blown|break:broke:broken|breed:bred:bred|' +
    'bring:brought:brought|broadcast:broadcast:broadcast|build:built:built|' +
    'burn:burnt / burned:burnt / burned|burst:burst:burst|buy:bought:bought|' +
    'cast:cast:cast|catch:caught:caught|choose:chose:chosen|cling:clung:clung|' +
    'come:came:come|cost:cost:cost|creep:crept:crept|cut:cut:cut|' +
    'deal:dealt:dealt|dig:dug:dug|do:did:done|draw:drew:drawn|' +
    'dream:dreamt / dreamed:dreamt / dreamed|drink:drank:drunk|drive:drove:driven|' +
    'dwell:dwelt / dwelled:dwelt / dwelled|eat:ate:eaten|fall:fell:fallen|' +
    'feed:fed:fed|feel:felt:felt|fight:fought:fought|find:found:found|' +
    'flee:fled:fled|fling:flung:flung|fly:flew:flown|forbid:forbade:forbidden|' +
    'forecast:forecast / forecasted:forecast / forecasted|foresee:foresaw:foreseen|' +
    'foretell:foretold:foretold|forget:forgot:forgotten|forgive:forgave:forgiven|' +
    'forgo:forwent:forgone|forsake:forsook:forsaken|freeze:froze:frozen|' +
    'get:got:got / gotten|give:gave:given|go:went:gone|grind:ground:ground|' +
    'grow:grew:grown|hang:hung:hung|have:had:had|hear:heard:heard|hide:hid:hidden|' +
    'hit:hit:hit|hold:held:held|hurt:hurt:hurt|input:input / inputted:input / inputted|' +
    'interweave:interwove:interwoven|keep:kept:kept|kneel:knelt / kneeled:knelt / kneeled|' +
    'knit:knitted / knit:knitted / knit|know:knew:known|lay:laid:laid|lead:led:led|' +
    'lean:leant / leaned:leant / leaned|leap:leapt / leaped:leapt / leaped|' +
    'learn:learnt / learned:learnt / learned|leave:left:left|lend:lent:lent|let:let:let|' +
    'lie:lay:lain|light:lit / lighted:lit / lighted|lose:lost:lost|make:made:made|' +
    'mean:meant:meant|meet:met:met|mislead:misled:misled|misread:misread:misread|mistake:mistook:mistaken|' +
    'misunderstand:misunderstood:misunderstood|mow:mowed:mown / mowed|offset:offset:offset|' +
    'outbid:outbid:outbid|outdo:outdid:outdone|outgrow:outgrew:outgrown|output:output / outputted:output / outputted|' +
    'outsell:outsold:outsold|overcome:overcame:overcome|overdo:overdid:overdone|' +
    'overhear:overheard:overheard|overlie:overlay:overlain|override:overrode:overridden|' +
    'overrun:overran:overrun|oversee:oversaw:overseen|overshoot:overshot:overshot|oversleep:overslept:overslept|overtake:overtook:overtaken|' +
    'overthrow:overthrew:overthrown|partake:partook:partaken|pay:paid:paid|' +
    'plead:pleaded / pled:pleaded / pled|proofread:proofread:proofread|prove:proved:proven / proved|put:put:put|' +
    'quit:quit:quit|read:read:read|rebuild:rebuilt:rebuilt|redo:redid:redone|remake:remade:remade|repay:repaid:repaid|' +
    'reset:reset:reset|resit:resat:resat|retake:retook:retaken|retell:retold:retold|rethink:rethought:rethought|' +
    'rewind:rewound:rewound|rewrite:rewrote:rewritten|rid:rid:rid|ride:rode:ridden|' +
    'ring:rang:rung|rise:rose:risen|run:ran:run|saw:sawed:sawn / sawed|say:said:said|' +
    'see:saw:seen|seek:sought:sought|sell:sold:sold|send:sent:sent|set:set:set|' +
    'sew:sewed:sewn / sewed|shake:shook:shaken|shed:shed:shed|shine:shone:shone|' +
    'shoot:shot:shot|show:showed:shown|shrink:shrank:shrunk|shut:shut:shut|' +
    'sing:sang:sung|sink:sank:sunk|sit:sat:sat|slay:slew:slain|sleep:slept:slept|' +
    'slide:slid:slid|sling:slung:slung|slink:slunk:slunk|slit:slit:slit|' +
    'smell:smelt / smelled:smelt / smelled|sow:sowed:sown / sowed|speak:spoke:spoken|' +
    'speed:sped / speeded:sped / speeded|spell:spelt / spelled:spelt / spelled|' +
    'spend:spent:spent|spill:spilt / spilled:spilt / spilled|spin:spun:spun|' +
    'spit:spat:spat|split:split:split|spoil:spoilt / spoiled:spoilt / spoiled|' +
    'spread:spread:spread|spring:sprang:sprung|stand:stood:stood|steal:stole:stolen|' +
    'stick:stuck:stuck|sting:stung:stung|stink:stank:stunk|stride:strode:stridden|' +
    'strike:struck:struck|string:strung:strung|strive:strove:striven|sublet:sublet:sublet|swear:swore:sworn|' +
    'sweep:swept:swept|swell:swelled:swollen|swim:swam:swum|swing:swung:swung|' +
    'take:took:taken|teach:taught:taught|tear:tore:torn|tell:told:told|' +
    'think:thought:thought|thrive:thrived / throve:thrived|throw:threw:thrown|' +
    'thrust:thrust:thrust|tread:trod:trodden|undercut:undercut:undercut|undergo:underwent:undergone|' +
    'underlie:underlay:underlain|understand:understood:understood|' +
    'undertake:undertook:undertaken|underwrite:underwrote:underwritten|undo:undid:undone|unwind:unwound:unwound|' +
    'uphold:upheld:upheld|upset:upset:upset|wake:woke:woken|wear:wore:worn|' +
    'weave:wove:woven|wed:wedded / wed:wedded / wed|weep:wept:wept|' +
    'wet:wet / wetted:wet / wetted|win:won:won|wind:wound:wound|' +
    'withdraw:withdrew:withdrawn|withhold:withheld:withheld|withstand:withstood:withstood|' +
    'wring:wrung:wrung|write:wrote:written';

  let _wfIrregVerbMap = null;
  function getWfIrregVerbMap() {
    if (_wfIrregVerbMap) return _wfIrregVerbMap;
    _wfIrregVerbMap = new Map();
    const parts = WF_IRREG_VERBS_RAW.split('|');
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i].split(':');
      if (seg.length === 3) _wfIrregVerbMap.set(seg[0], { past: seg[1], pp: seg[2] });
    }
    return _wfIrregVerbMap;
  }

  // Explicit stressed-CVC final consonant doubling whitelist (zero false doubling!)
  const WF_VERB_DOUBLE_FINAL = new Set((
    'bag ban bar bat beg bet bid bin blot blur brag brim bud cap chat chip chop clap ' +
    'clip clog clot club cram crop cut dab dam dig dim dip dot drag drip drop drug ' +
    'drum dub fan fit flag flap flip flog flop fret get grab grin grip hit hop hug ' +
    'hum jam jog jot kid knit knot lag lap let log lop map mat mob mop mug nab nag ' +
    'nap net nod pad pat peg pen pet pin pit plan plot plug pop prod prop put quit quiz ' +
    'ram rap rid rig rim rip rob rot rub run sag scar scan scrap scrub set shed shin ' +
    'ship shop shrug shut sin sip sit skid skim skip slam slap slim slip slit slog ' +
    'slop slot slum slur snap snip sob span spin spit split spot spur stab star stem ' +
    'step stir stop strap strip stun sub sum swap swim tag tan tap thin throb thud ' +
    'tin tip top trap trek trim trot tub tug vet wad wag wed wet whip whir win wrap ' +
    'zap zip ' +
    'acquit admit allot annul appal babysit backstab befit begin beset commit compel concur ' +
    'confer control defer demur deter dispel distil embed emit enrol equip excel ' +
    'expel extol forbid forget format fulfil handicap impel incur infer input instil ' +
    'inter kidnap occur offset omit outbid output overlap overrun outstrip outwit patrol ' +
    'permit prefer propel rebel rebut recap recommit recur refer refit regret remit ' +
    'repel reset resit resubmit retrofit rewrap sidestep sublet submit transfer ' +
    'transmit undercut underpin unfit unplug unpin unwrap unzip upset'
  ).split(/\s+/));

  // UK doubles final consonant while US keeps single (cancel->cancelled/canceled, etc.)
  const WF_VERB_UK_US_DBL = new Set((
    'cancel travel label model level rival panel channel signal fuel counsel equal ' +
    'imperil libel marvel pedal spiral swivel tunnel unravel worship quarrel shovel ' +
    'total dial marshal enamel pencil snorkel'
  ).split(/\s+/));

  const WF_VERB_IC_CK = new Set(['mimic', 'panic', 'traffic', 'picnic', 'frolic', 'magic']);
  const WF_VERB_KEEP_E_ING = new Set([
    'be', 'see', 'flee', 'free', 'agree', 'disagree', 'guarantee', 'decree', 'referee',
    'foresee', 'oversee', 'knee', 'dye', 'eye', 'singe', 'binge', 'tinge', 'canoe', 'tiptoe', 'hoe', 'shoe'
  ]);

  function getUkUsVerbForms(w) {
    if (w === 'focus') return { past: 'focused / focussed', ing: 'focusing / focussing' };
    if (w === 'program' || w === 'programme') return { past: 'programmed', ing: 'programming' };
    if (WF_VERB_UK_US_DBL.has(w)) {
      const ch = w[w.length - 1];
      return {
        past: `${w}${ch}ed (UK) / ${w}ed (US)`,
        ing: `${w}${ch}ing / ${w}ing`
      };
    }
    return null;
  }

  function makeVerbIng(w) {
    const ukus = getUkUsVerbForms(w);
    if (ukus) return ukus.ing;
    if (w === 'age') return 'ageing / aging';
    if (WF_VERB_IC_CK.has(w)) return w + 'king';
    if (WF_VERB_KEEP_E_ING.has(w)) return w + 'ing';
    if (/ie$/.test(w)) return w.slice(0, -2) + 'ying';
    if (WF_VERB_DOUBLE_FINAL.has(w)) return w + w[w.length - 1] + 'ing';
    if (/e$/.test(w)) return w.slice(0, -1) + 'ing';
    return w + 'ing';
  }

  function makeVerbRegularPast(w) {
    if (WF_VERB_IC_CK.has(w)) return w + 'ked';
    if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ied';
    if (WF_VERB_DOUBLE_FINAL.has(w)) return w + w[w.length - 1] + 'ed';
    if (/e$/.test(w)) return w + 'd';
    return w + 'ed';
  }

  function makeVerbThirdPersonSpecial(w) {
    if (w === 'be') return 'is';
    if (w === 'have') return 'has';
    if (w === 'quiz') return 'quizzes';
    if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
    if (/(?:s|sh|ch|x|z)$/.test(w)) return w + 'es';
    if (/[^aeiou]o$/.test(w)) return w + 'es';
    return '';
  }

  // Additional Irregular / Latin-Greek / -ves / -oes Noun Plurals supplementing VOCAB_IRREG_PL
  const WF_NOUN_IRREG_PL = Object.fromEntries((
    'automaton:automata|ellipsis:ellipses|synthesis:syntheses|metamorphosis:metamorphoses|' +
    'memorandum:memoranda / memorandums|millennium:millennia / millenniums|' +
    'referendum:referenda / referendums|spectrum:spectra / spectrums|aquarium:aquaria / aquariums|' +
    'auditorium:auditoria / auditoriums|consortium:consortia|continuum:continua|' +
    'compendium:compendia / compendiums|terminus:termini / terminuses|corpus:corpora|genus:genera|' +
    'vortex:vortices|helix:helices / helixes|antenna:antennae / antennas|nebula:nebulae|' +
    'bureau:bureaux / bureaus|plateau:plateaux / plateaus|louse:lice|businessman:businessmen|' +
    'businesswoman:businesswomen|spokesman:spokesmen|spokeswoman:spokeswomen|craftsman:craftsmen|' +
    'chairman:chairmen|fisherman:fishermen|policeman:policemen|fireman:firemen|gentleman:gentlemen|' +
    'salesman:salesmen|workman:workmen|freshman:freshmen|passerby:passersby|elf:elves|sheaf:sheaves|' +
    'scarf:scarves / scarfs|hoof:hooves / hoofs|wharf:wharves / wharfs|dwarf:dwarfs / dwarves|' +
    'torpedo:torpedoes|embargo:embargoes|veto:vetoes|domino:dominoes|buffalo:buffaloes|' +
    'cargo:cargoes / cargos|motto:mottoes / mottos|tornado:tornadoes / tornados|zero:zeroes / zeros|' +
    'mango:mangoes / mangos'
  ).split('|').map(s => s.split(':')));

  // Additional uncountable / singular-only -y nouns supplementing VOCAB_NOUN_U (deduplicated)
  const WF_NOUN_NO_PLURAL_Y = new Set((
    'accountancy anatomy ancestry anthropology aridity astrology botany bribery brutality captivity ' +
    'cavalry cinematography combustibility constancy cruelty crusty curiosity delinquency density ' +
    'dentistry disharmony dishonesty dormancy durability dystrophy ecology elasticity eligibility ' +
    'equality equity eternity expectancy expiry familiarity flattery forestry formability frequency ' +
    'gentry geology geometry glossy harmony heredity hostility hypocrisy illegality illiteracy ' +
    'imagery inclusivity infantry inferiority infinity insularity intensity inviolability irony ' +
    'laterality laundry leniency longevity loyalty lucidity mastery military morality notoriety ' +
    'novelty obscurity opacity orthodoxy parity passivity pathology paternity peasantry permanency ' +
    'permeability perplexity plasticity plausibility polarity popularity positivity poultry ' +
    'predictability probability proximity punctuality purity rapidity rationality rigidity safety ' +
    'salinity sanity scarcity secrecy security sensitivity serenity severity similarity sincerity ' +
    'sobriety specificity sterility stupidity subjectivity suitability superiority susceptibility ' +
    'symmetry timidity tranquility tranquillity unanimity uniformity variability velocity versatility ' +
    'viability vicinity vulgarity vulnerability weaponry worthy'
  ).split(/\s+/));

  // Common -y adjectives that should never be guessed as countable -ies nouns when POS is absent
  const WF_ADJ_Y_NO_NOUN = new Set((
    'necessary temporary primary secondary ordinary voluntary mandatory compulsory contemporary ' +
    'extraordinary elementary preliminary stationary monetary budgetary dietary sedentary ' +
    'sanitary arbitrary contrary military literary solitary supplementary complementary ' +
    'empty ready steady angry hungry sleepy noisy messy shiny crazy lazy lucky risky clumsy ' +
    'shabby bloody muddy cloudy sunny rainy windy snowy icy spicy salty tasty juicy greasy ' +
    'crispy smoky dusty rusty fussy bossy pretty hearty mighty naughty lengthy filthy earthy ' +
    'scary weary dreary wary airy hairy hazy fuzzy rosy nosy lousy stingy dingy flimsy prickly'
  ).split(/\s+/));

  // Curated Gradable Adjectives (irregular + explicit mono/disyllabic whitelist)
  // Zero heuristic guessing on polysyllabic/non-gradable adjectives (e.g. extinct, economic)!
  const WF_ADJ_IRREG = {
    good: 'better · best', well: 'better · best',
    bad: 'worse · worst', ill: 'worse · worst',
    far: 'farther / further · farthest / furthest',
    little: 'less · least', many: 'more · most', much: 'more · most',
    old: 'older / elder · oldest / eldest',
    shy: 'shyer · shyest'
  };
  const WF_ADJ_DBL_CVC = new Set(['big', 'hot', 'thin', 'fat', 'sad', 'wet', 'flat', 'slim', 'dim', 'grim', 'cruel']);
  const WF_ADJ_GRADABLE = new Set((
    'early easy heavy healthy wealthy happy busy dirty dry narrow simple gentle clever ' +
    'quiet big hot thin fat sad wet flat slim dim wide large safe close late fine pure ' +
    'rare rude wise brave pale strange fierce scarce dense tense loose vague crude harsh ' +
    'sharp broad deep high low long short fast slow hard soft warm cold cool dark bright ' +
    'light strong weak rich poor young small tall loud clean clear plain cheap fresh ' +
    'sweet bitter rough smooth tough strict brief swift steep vast bleak blunt bold calm ' +
    'coarse cosy cozy cruel damp dizzy dull feeble foul frail frank grand grim gross ' +
    'guilty handy hasty hollow humble keen lively mild moist nasty noble odd petty polite ' +
    'ripe scanty shallow shrewd shy sleek slender slight smart sore sparse stark steady ' +
    'sticky stiff stout sturdy subtle thirsty tidy tight tiny tricky ugly worthy'
  ).split(/\s+/));

  function getAdjGrade(w) {
    if (WF_ADJ_IRREG[w]) return WF_ADJ_IRREG[w];
    if (!WF_ADJ_GRADABLE.has(w)) return '';
    if (WF_ADJ_DBL_CVC.has(w)) {
      const ch = w[w.length - 1];
      return `${w}${ch}er · ${w}${ch}est`;
    }
    if (/[^aeiou]y$/.test(w)) {
      const stem = w.slice(0, -1);
      return `${stem}ier · ${stem}iest`;
    }
    if (/e$/.test(w)) return `${w}r · ${w}st`;
    return `${w}er · ${w}est`;
  }

  function isNounUncountableOrPluralOnly(wLow, rawMeaning) {
    if (/不可数|常复数/.test(String(rawMeaning || ''))) return true;
    if (typeof VOCAB_NOUN_U !== 'undefined' && VOCAB_NOUN_U.has(wLow)) return true;
    if (typeof VOCAB_NOUN_PL_ONLY !== 'undefined' && VOCAB_NOUN_PL_ONLY.has(wLow)) return true;
    if (typeof VOCAB_NOUN_U_SING !== 'undefined' && VOCAB_NOUN_U_SING.has(wLow)) return true;
    return false;
  }

  function getWordInflections(word, rawMeaning, kind) {
    if (kind === 'phrase') return [];
    const wLow = String(word || '').trim().toLowerCase();
    if (!wLow || !/^[a-z]+$/.test(wLow)) return [];

    const m = String(rawMeaning || '');
    const hasVerbPos = /(?:^|[\s;；,/（(])(?:v|vt|vi|vlink)\./i.test(m);
    const hasNounPos = /(?:^|[\s;；,/（(])n\./i.test(m);
    const hasAdjPos = /(?:^|[\s;；,/（(])adj\./i.test(m);
    const hasAnyPos = /(?:^|[\s;；,/（(])(?:v|vt|vi|vlink|n|adj|adv|prep|conj|pron|int|num|art|phr|phrv|idm|pref|suff)\./i.test(m);

    const fam = lookupWordFamily(wLow);
    const clusterIsVerb = fam.selfPos === 'v';
    const clusterIsNoun = fam.selfPos === 'n';
    const irregMap = getWfIrregVerbMap();
    const wantVerb = hasVerbPos || clusterIsVerb || (!hasAnyPos && irregMap.has(wLow));

    const out = [];
    const add = (tag, form) => {
      if (!tag || !form) return;
      if (out.some(x => x.tag === tag && x.form === form)) return;
      out.push({ tag, form });
    };

    // 1. Verb inflections
    if (wantVerb) {
      const irr = irregMap.get(wLow);
      const ukus = getUkUsVerbForms(wLow);
      if (irr) {
        add('过去/分词', irr.past !== irr.pp ? (irr.past + ' · ' + irr.pp) : irr.past);
        add('现在分词', makeVerbIng(wLow));
      } else if (ukus) {
        add('过去/分词', ukus.past);
        add('现在分词', ukus.ing);
      } else {
        add('过去/分词', makeVerbRegularPast(wLow));
        add('现在分词', makeVerbIng(wLow));
      }
      const third = makeVerbThirdPersonSpecial(wLow);
      if (third) add('三单', third);
    }

    // 2. Noun inflections (high-value non-trivial plurals only)
    const isSamePl = typeof VOCAB_NOUN_SAME_PL !== 'undefined' && VOCAB_NOUN_SAME_PL.has(wLow);
    const irregPl = WF_NOUN_IRREG_PL[wLow] || (typeof VOCAB_IRREG_PL !== 'undefined' && VOCAB_IRREG_PL[wLow]) || '';
    const adjGrade = getAdjGrade(wLow);
    const isLikelyAdvOrAdjY = /ly$/.test(wLow) || fam.selfPos === 'adv' || fam.selfPos === 'adj' || WF_ADJ_Y_NO_NOUN.has(wLow);
    const wantNoun = hasNounPos || (!hasAnyPos && (isSamePl || !!irregPl || clusterIsNoun || (/[^aeiou]y$/.test(wLow) && !isLikelyAdvOrAdjY && !adjGrade && !wantVerb)));

    if (wantNoun && !isNounUncountableOrPluralOnly(wLow, m)) {
      if (isSamePl) {
        add('复数', wLow + ' (单复同形)');
      } else if (irregPl) {
        add('复数', irregPl);
      } else if (/[^aeiou]y$/.test(wLow) && !WF_NOUN_NO_PLURAL_Y.has(wLow)) {
        add('复数', wLow.slice(0, -1) + 'ies');
      }
    }

    // 3. Adjective inflections (curated gradable whitelist only)
    const wantAdj = hasAdjPos || (!hasAnyPos && !!adjGrade && !clusterIsVerb && !clusterIsNoun);
    if (wantAdj && adjGrade) {
      add('比较/最高', adjGrade);
    }

    return out;
  }

  // =========================================================================
  // Unified Public API & Exact DOM Renderer
  // =========================================================================
  function getWordMorphology(word, rawMeaning, kind) {
    const wRaw = String(word || '').trim();
    if (!wRaw || kind === 'phrase' || /\s/.test(wRaw)) {
      return { inflections: [], derivatives: [] };
    }
    return {
      inflections: getWordInflections(wRaw, rawMeaning, kind),
      derivatives: lookupWordFamily(wRaw).derivatives
    };
  }

  function renderWordMorphologyStrip(word, rawMeaning, kind, opts) {
    const morph = getWordMorphology(word, rawMeaning, kind);
    if (!morph.inflections.length && !morph.derivatives.length) return '';

    const options = (opts && typeof opts === 'object') ? opts : {};
    const compact = !!options.compact;
    const maxDerivs = typeof options.maxDerivs === 'number' && options.maxDerivs > 0
      ? options.maxDerivs
      : (compact ? 4 : 5);

    const esc = typeof escapeHtml === 'function'
      ? escapeHtml
      : s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

    const rows = [];

    if (morph.inflections.length) {
      const pills = morph.inflections.map(inf =>
        `<span class="wf-inflect-pill"><span class="wf-inflect-tag">${esc(inf.tag)}</span><span class="wf-inflect-form">${esc(inf.form)}</span></span>`
      ).join('');
      rows.push(
        `<div class="wf-row wf-inflect-row">` +
          `<span class="wf-label">🔤 变形</span>` +
          `<div class="wf-pills">${pills}</div>` +
        `</div>`
      );
    }

    if (morph.derivatives.length) {
      const chips = [];
      const total = morph.derivatives.length;
      const extraCount = total > maxDerivs ? (total - maxDerivs) : 0;
      for (let i = 0; i < total; i++) {
        const d = morph.derivatives[i];
        const isExtra = i >= maxDerivs;
        const wSafe = esc(d.w);
        chips.push(
          `<button type="button" class="wf-deriv-chip${isExtra ? ' wf-deriv-extra' : ''}"${isExtra ? ' style="display:none"' : ''} data-speak="${wSafe}" title="点击朗读 ${wSafe}">` +
            `<span class="wf-deriv-w">${wSafe}</span>` +
            `<span class="wf-deriv-pos">${esc(d.pos)}</span>` +
            `<span class="wf-deriv-cn">${esc(d.cn)}</span>` +
          `</button>`
        );
      }
      if (extraCount > 0) {
        chips.push(
          `<button type="button" class="wf-more-btn" data-wf-more="1" data-wf-count="${extraCount}" title="展开全部派生词">+${extraCount}</button>`
        );
      }
      rows.push(
        `<div class="wf-row wf-deriv-row">` +
          `<span class="wf-label">🌱 派生</span>` +
          `<div class="wf-pills">${chips.join('')}</div>` +
        `</div>`
      );
    }

    return `<div class="wf-strip${compact ? ' is-compact' : ''}">${rows.join('')}</div>`;
  }

  // Global event delegation for expanding/collapsing overflow derivative chips in-place
  if (typeof document !== 'undefined' && !document.__ieltsWfMoreBound) {
    document.__ieltsWfMoreBound = true;
    document.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-wf-more]') : null;
      if (!btn) return;
      e.stopPropagation();
      const container = btn.closest('.wf-pills') || btn.parentElement;
      if (!container) return;
      const expanded = btn.getAttribute('data-wf-expanded') === '1';
      const extras = container.querySelectorAll('.wf-deriv-extra');
      for (let i = 0; i < extras.length; i++) {
        extras[i].style.display = expanded ? 'none' : '';
      }
      if (expanded) {
        btn.setAttribute('data-wf-expanded', '0');
        const cnt = btn.getAttribute('data-wf-count') || String(extras.length);
        btn.textContent = '+' + cnt;
        btn.title = '展开全部派生词';
      } else {
        btn.setAttribute('data-wf-expanded', '1');
        btn.textContent = '收起';
        btn.title = '收起派生词';
      }
    });
  }
