// 拾光城短视频与自媒体商业闭环引擎 v2
// 1. 真实推荐算法（质量分 × 互动率 × 时间衰减 × 同质化疲劳限流 + 投流定向加权 + 粉丝推送）
// 2. 流量密码检测 -> 跟风模仿 -> 赛道饱和限流 -> 创作者自主破局换赛道
// 3. 创作者人设、真实粉丝/关注社交图谱、线上网恋 -> 线下私人影院/咖啡馆奔现
// 4. 市政府主管「拾光短视频平台」：商业化投流竞价（含 ROI 理性止损）、广告费与抽成税入财政、优质原创激励回流、大 V 探店商单与踩雷塌房监管罚款
import { buildings as B, weather } from './public/world.mjs';
import { getIndustry, inferIndustryKey, scoreCustomerFit } from './industries.mjs';

const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);
const chance = p => Math.random() < p;

const INTENT_LABELS = {
  business: '招商引流',
  rescue: '自救引流',
  compete: '同行商战',
  sponsored: '大V探店',
  romance: '情感交友',
  comedy: '搞笑分享',
  curiosity: '奇闻热议',
  life: '生活记录',
  news: '现场播报',
};

const TARGET_LABELS = {
  all: '全城通用',
  female: '女性丽人',
  couple: '情侣约会',
  single: '单身交友',
  business: '商务/高消费',
  youth: '年轻潮玩',
};

const PERSONAS = [
  '本地探店官', '幽默整活王', '情感树洞', '硬核实业家',
  '艺术策展人', '市井观察员', '生活美学博主', '创业实干派',
];

export const AD_TIERS = {
  affordable: { label: '亲民阶梯', basic: 15, targeted: 45, viewsPerYuan: 4.5 },
  standard:   { label: '标准竞价', basic: 30, targeted: 85, viewsPerYuan: 3.0 },
  premium:    { label: '昂贵稀缺', basic: 60, targeted: 150, viewsPerYuan: 2.0 },
};

export function ensureCreatorProfile(p) {
  if (!p) return;
  p.followers ??= [];
  p.following ??= [];
  if (!p.creatorPersona) {
    if (/老板|农场主/.test(p.job || '')) p.creatorPersona = '创业实干派';
    else if (/工匠|工人|维修/.test(p.job || '')) p.creatorPersona = '硬核实业家';
    else if (/教师|学生/.test(p.job || '') || p.hobby === '读书写作') p.creatorPersona = '艺术策展人';
    else if (p.hobby === '摄影探店') p.creatorPersona = '本地探店官';
    else p.creatorPersona = pick(PERSONAS);
  }
  p.creatorStats ??= { posts: 0, totalViews: 0, throttledCount: 0, adSpent: 0, adReturn: 0, scandals: 0 };
}

export function ensureVideos(w) {
  if (!Array.isArray(w.videos)) w.videos = [];
  for (const v of w.videos) {
    v.favorites ??= 0;
    v.favedBy ??= [];
    v.sharedTo ??= [];
    v.likedBy ??= [];
    v.comments ??= [];
    v.outcomes ??= [];
    v.intent ??= 'life';
    v.boostBudget ??= 0;
    v.boostLeft ??= 0;
    v.boostTarget ??= 'all';
    v.directRevenue ??= 0;
    v.throttled ??= false;
    v.recScore ??= 10;
  }
  w.videoPlatform ??= {
    name: '拾光短视频平台（市政监管）',
    adTier: 'affordable',
    dupPenalty: 0.35,
    taxRate: 0.05,
    adRevenue: 0,
    taxRevenue: 0,
    incentivePaid: 0,
    finesCollected: 0,
    trendingTopics: [],
    saturatedTags: [],
    hotTopicOverride: null,
  };
  w.onlineRomances ??= [];
  w._vidSeq ??= w.videos.length + 1;
  w._vidLastEvId ??= 0;
  return w;
}

// 计算近 24 游戏小时内各赛道拥挤度，输出「今日流量密码」与「同质化限流赛道」
export function refreshPlatformTrends(w) {
  ensureVideos(w);
  const vp = w.videoPlatform;
  const recent = w.videos.filter(v => (w.t - (v.t || 0)) <= 1440);
  const total = Math.max(1, recent.length);
  const tagMap = new Map();

  for (const v of recent) {
    const key = v.tag || v.intentLabel || '生活切片';
    const cur = tagMap.get(key) || { tag: key, count: 0, score: 0, intent: v.intent };
    cur.count += 1;
    cur.score += (v.likes * 3 + v.favorites * 4 + v.shares * 5 + v.comments.length * 4) / Math.max(1, v.views) * 20 + (v.isHot ? 12 : 0);
    tagMap.set(key, cur);
  }

  const saturated = [];
  const trends = [];
  for (const item of tagMap.values()) {
    const ratio = item.count / total;
    const isSat = item.count >= 4 && ratio >= 0.28;
    if (isSat) saturated.push(item.tag);
    trends.push({
      tag: item.tag,
      intent: item.intent,
      count: item.count,
      ratio: Math.round(ratio * 100),
      avgScore: Math.round(item.score / item.count),
      saturated: isSat,
    });
  }
  trends.sort((a, b) => (a.saturated === b.saturated ? b.avgScore - a.avgScore : (a.saturated ? 1 : -1)));
  vp.saturatedTags = saturated;
  vp.trendingTopics = trends.slice(0, 6);

  // 更新每条视频的同质化限流标志与基础推荐分
  const dupSet = new Set(saturated);
  for (const v of w.videos) {
    const isDup = dupSet.has(v.tag) && (v.boostLeft || 0) <= 0;
    if (isDup && !v.throttled) {
      v.throttled = true;
      const author = v.authorId != null ? w.people?.[v.authorId] : null;
      if (author) {
        ensureCreatorProfile(author);
        author.creatorStats.throttledCount += 1;
      }
    } else if (!isDup && v.throttled && (w.t - v.t) < 720) {
      v.throttled = false;
    }
    const ageH = Math.max(0.2, (w.t - (v.t || 0)) / 60);
    const decay = 1 / (1 + ageH / 6);
    const eng = (v.likes * 2.5 + v.favorites * 3.5 + v.shares * 5 + v.comments.length * 3 + 4) / Math.max(3, v.views);
    const author = v.authorId != null ? w.people?.[v.authorId] : null;
    const skillQ = 0.7 + ((author?.mediaSkill ?? 15) / 100) * 0.9;
    const hotOverride = vp.hotTopicOverride && (v.tag === vp.hotTopicOverride || v.title.includes(vp.hotTopicOverride)) ? 1.85 : 1.0;
    const linkedPlot = v.shopId != null ? (w.plots || []).find(l => l.id === v.shopId) : null;
    const isNewShopVid = linkedPlot && (w.t - (linkedPlot.ready || 0)) >= 0 && (w.t - (linkedPlot.ready || 0)) < 2880;
    const newShopBoost = isNewShopVid ? 1.55 : 1.0;
    const dupMul = (v.throttled && !isNewShopVid) ? Math.max(0.15, Math.min(0.8, vp.dupPenalty ?? 0.35)) : 1.0;
    const boostBonus = (v.boostLeft || 0) > 0 ? 18 + Math.min(35, (v.boostLeft || 0) * 0.6) : 0;
    v.recScore = Math.round((18 * skillQ * Math.min(3.5, eng) * decay * dupMul * hotOverride * newShopBoost + boostBonus) * 10) / 10;
  }
}

// 购买政府平台商业化投流包（真金白银划入市政财政 S[53]）
export function purchaseVideoBoost(w, v, payer, amount, target = 'all', log = null) {
  ensureVideos(w);
  const vp = w.videoPlatform;
  const tier = AD_TIERS[vp.adTier] || AD_TIERS.affordable;
  const cost = Math.max(tier.basic, Math.round(amount || tier.basic));
  if (!payer || (payer.cash || 0) < cost) return false;
  payer.cash -= cost;
  if (w.shops?.[53]) w.shops[53].cash = (w.shops[53].cash || 0) + cost;
  vp.adRevenue = (vp.adRevenue || 0) + cost;
  const extraViews = Math.round(cost * tier.viewsPerYuan);
  v.boostBudget = (v.boostBudget || 0) + cost;
  v.boostLeft = (v.boostLeft || 0) + extraViews;
  v.boostTarget = TARGET_LABELS[target] ? target : 'all';
  v.boostTargetLabel = TARGET_LABELS[v.boostTarget] || '全城通用';
  v.throttled = false;
  ensureCreatorProfile(payer);
  payer.creatorStats.adSpent += cost;
  if (log) {
    log('政务', `📣 平台商业投流：${payer.name} 向「拾光短视频平台」支付 ¥${cost} 投流（定向：${v.boostTargetLabel}，预计加权曝光 +${extraViews}），广告费已入市政财政！`, payer, null, v.placeId ?? 53);
  }
  return true;
}

export function publishVideo(w, {
  authorId = null, authorName, authorJob = '', city = '拾光城',
  title, caption, tag = '生活切片', intent = 'life', placeId = null,
  shopId = null, sponsorShopId = null, boostBudget = 0, boostTarget = 'all',
  subjectId = null, exposureTone = null,
}, log = null) {
  ensureVideos(w);
  if (w.videos.some(v => v.title === title && w.t - v.t < 360)) return null;
  const author = authorId != null ? w.people?.[authorId] : null;
  if (author) {
    ensureCreatorProfile(author);
    author.creatorStats.posts += 1;
  }
  const v = {
    id: 'v' + (w._vidSeq++),
    t: w.t,
    authorId,
    authorName,
    authorJob,
    authorPersona: author?.creatorPersona || '市井观察员',
    authorFollowers: author?.followers?.length || 0,
    city,
    title: String(title).slice(0, 40),
    caption: String(caption || title).slice(0, 110),
    tag,
    intent: (/突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) && !['business', 'recruit', 'sponsored', 'rescue', 'compete'].includes(intent)) ? 'mystery' : intent,
    intentLabel: INTENT_LABELS[intent] || '生活记录',
    placeId,
    shopId,
    sponsorShopId,
    views: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? (12 + rand(16)) : (1 + rand(2)),
    likes: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? (4 + rand(6)) : 0,
    favorites: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? (2 + rand(3)) : 0,
    shares: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? (1 + rand(3)) : 0,
    likedBy: [],
    favedBy: [],
    sharedTo: [],
    comments: [],
    outcomes: [],
    hotScore: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? 36 : 2,
    isHot: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`),
    throttled: (w.videoPlatform?.saturatedTags || []).includes(tag),
    recScore: /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) ? 64 : 18,
    boostBudget: 0,
    boostLeft: 0,
    boostTarget: 'all',
    boostTargetLabel: '全城通用',
    directRevenue: 0,
    subjectId,
    exposureTone, // 'positive' 正向曝光 | 'negative' 负向曝光 | null
    exposureLevel: 0,
  };
  if (w.network) w.network.videoTraffic = (w.network.videoTraffic || 0) + 3.5;
  w.videos.unshift(v);
  if (w.videos.length > 60) w.videos.length = 60;
  if (boostBudget > 0 && author) {
    purchaseVideoBoost(w, v, author, boostBudget, boostTarget, log);
  }
  return v;
}

function matchesAudienceTarget(p, target) {
  if (!target || target === 'all') return true;
  if (target === 'female') return p.sex === '女' && p.age >= 18;
  if (target === 'couple') return p.partner != null && p.age >= 18;
  if (target === 'single') return p.partner == null && p.age >= 18;
  if (target === 'business') return (p.cash || 0) >= 140 || /老板|职员|工程师/.test(p.job || '');
  if (target === 'youth') return p.age >= 16 && p.age <= 34;
  return true;
}

function buildComment(p, v, w) {
  const used = new Set((v.comments || []).map(c => c.text));
  const pool = [];
  let matchesIntent = false;
  let isScandal = false;

  // 同质化疲劳：观众会直接吐槽看腻了
  if (v.throttled && chance(0.55)) {
    pool.push(
      `最近刷到太多「${v.tag}」同款套路了，有点审美疲劳，换点新花样吧！`,
      `这赛道已经卷烂了，平台都在限流，建议博主换个角度拍！`
    );
  } else if (v.intent === 'sponsored') {
    const sid = v.sponsorShopId ?? v.shopId;
    const plot = sid != null ? (w.plots || []).find(l => l.id === sid) : null;
    const rating = plot?.rating ?? (w.shops?.[sid]?.rating ?? 78);
    if (rating < 48 && chance(0.65)) {
      isScandal = true;
      pool.push(
        `避雷！我刚去过「${B[sid]?.name || '这家店'}」，又贵体验又差，博主为了恰商单昧良心吹！取关了！`,
        `塌房现场！大V收钱硬夸低口碑店，实地踩雷血亏，举报平台核查！`
      );
    } else if ((p.cash || 0) >= 24) {
      matchesIntent = true;
      pool.push(
        `被大V种草了！「${B[sid]?.name || '这家店'}」看着真不错，马上去打卡体验！`,
        `跟着${v.authorName}探店从来没踩过雷，已收藏定位，下班就过去！`
      );
    } else {
      pool.push(`大V拍得很有质感，等发了工资一定去捧场！`);
    }
  } else if (v.intent === 'rescue') {
    if (p.trait === '热心' || (p.cash || 0) >= 40) {
      matchesIntent = true;
      pool.push(
        `老板别灰心！都在拾光城生活不容易，我这就过来消费支持一单！`,
        `看你挺真诚的，已转发给街坊群，一会儿下班带朋友去捧场！`,
        `价格降得这么实在，先收藏定位，马上过去帮你冲冲人气！`
      );
    } else {
      pool.push(`做生意确实不容易，帮点个赞顶上去让更多人看到！`, `加油老板，熬过这阵就好了！`);
    }
  } else if (v.intent === 'compete') {
    if ((p.cash || 0) >= 30 || p.values?.节俭 > 50) {
      matchesIntent = true;
      pool.push(
        `哇你家比同行还便宜还送福利？我这就过去对比体验一下！`,
        `哈哈卷起来对咱们顾客太友好了，已收藏，马上到店！`,
        `这个文案比之前那家更有诚意，一会儿去你店里打卡！`
      );
    } else {
      pool.push(`同行商战太精彩了，先围观收藏！`, `这波活动力度真大，赞一个！`);
    }
  } else if (v.intent === 'recruit') {
    if (v.shopId != null && (p.job === '自由职业' || p.job === '无业' || (p.cash || 0) < 60) && p.age >= 18) {
      matchesIntent = true;
      pool.push(
        `老板看我！我手脚麻利踏实肯干，正想找份稳定工作，现在就能来「${B[v.shopId]?.name || '店里'}」报到！`,
        `太及时了，我刚好在找活干！请问还缺人吗？我干活特别认真，随时可以上岗！`,
        `已点赞关注！我对「${B[v.shopId]?.name || '贵店'}」这行挺感兴趣，希望能给个面试机会！`
      );
    } else if ((p.cash || 0) >= 95 || p.values?.进取 > 55) {
      matchesIntent = true;
      pool.push(
        `你这个招募点子太有眼光了！我手头有点本钱也想一起折腾，咱们聊聊合伙怎么分？`,
        `正好想找靠谱搭档创业！已点赞私信，咱俩碰个面把这事干起来！`,
        `看好这个方向！我可以出钱出力一起干，算我一个！`
      );
    } else {
      pool.push(`帮顶一下让找工作的街坊看到！`, `拾光城机会越来越多了，点个赞支持！`);
    }
  } else if (v.intent === 'business') {
    if ((p.cash || 0) >= 120 || p.trait === '贪心' || p.values?.进取 > 55) {
      matchesIntent = true;
      pool.push(
        `老板，你这家店定位很准！我手头有点积蓄，能不能聊聊合伙或者供货合作？`,
        `种草了！已收藏定位，一会儿忙完我就去店里消费体验一下！`,
        `请问合作门槛和分成怎么算？我在城里干${p.job}，人脉挺广可以帮着引流！`
      );
    } else {
      pool.push(`看着挺红火的，等发了工资一定去捧场！`, `祝生意兴隆，拾光城越来越热闹了！`);
    }
  } else if (v.intent === 'romance') {
    const auth = v.authorId != null ? w.people?.[v.authorId] : null;
    if (p.age >= 18 && p.partner == null && (!auth || p.sex !== auth.sex) && chance(0.68)) {
      matchesIntent = true;
      pool.push(
        `你聊的这个感情观我太赞同了！我也是单身，方便互关私信聊聊吗？`,
        `感觉咱俩三观特别同频！有空约去城里的咖啡馆或者私人影院聊聊？`,
        `刷到你这条突然有点心动，同在拾光城，先互关交个朋友呀！`
      );
    } else {
      pool.push(`两性相处确实门道很多，真诚沟通最重要！`, `哈哈评论区都在蹲后续，祝早日脱单！`);
    }
  } else if (v.intent === 'comedy') {
    matchesIntent = chance(0.55);
    pool.push(
      `笑死我了，这不就是昨天上班摸鱼的我本人吗！已关注，交个朋友吧！`,
      `你这嘴太能说了，已点赞关注，下回一起去广场唠嗑！`,
      `本来今天心情一般，刷到你这段子直接笑出声，太解压了！`
    );
  } else if (v.intent === 'mystery') {
    // 悬疑/世界真相贴不自动刷写死假辩论，只把视频深刻记入观众个人记忆与觉醒度，供 DeepSeek 在真实聊天与独处时自主展开探讨！
    if (p.trait === '敏锐' || p.trait === '细腻' || chance(0.45)) {
      p.awakening = Math.min(100, (p.awakening || 0) + 10 + rand(8));
      p.memory ??= [];
      p.memory.push({ t: w.t, kind: '异象', msg: `刷到 ${v.authorName} 的热帖《${v.title}》，心里不禁泛起嘀咕` });
    }
    return null;
  } else if (v.intent === 'curiosity') {
    matchesIntent = chance(0.5);
    pool.push(
      `我也一直好奇这件事！昨天路过那边还琢磨了半天，咱们碰个头聊聊？`,
      `居然还有这种冷知识，涨见识了，已收藏转给朋友看！`,
      `说到这个我也有一手八卦，私信跟你细说！`
    );
  } else if (v.intent === 'news') {
    if (p.job === '消防员' || p.job === '民警') pool.push(`刚值完班刷到这条，提醒大家平时一定排查电路和燃气隐患！`, `战友们反应真迅速，辛苦了！`);
    else pool.push(`现场画面太真实了，多亏咱们各片区都配齐了消防站和派出所。`, `平安就好，转发给家里人提个醒！`);
  } else {
    matchesIntent = chance(0.45);
    const titleShort = String(v.title || '').replace(/[《》【】！!？?]/g, '').slice(0, 14);
    const rel = v.authorId != null ? p.rel?.[v.authorId] : null;
    const isFriend = rel && (rel.like >= 12 || rel.trust >= 12);
    if (isFriend) {
      pool.push(
        `${v.authorName}你小子偷偷拍这个也不喊我一起出镜！已赞！`,
        `哈哈刚刷到你这条「${titleShort}」，回头见面细聊！`,
        `熟人必须支持一波，${v.authorName}最近状态看着真不错呀！`
      );
    }
    if (p.job && v.authorJob && p.job === v.authorJob) {
      pool.push(
        `同为${p.job}太有共鸣了，干咱们这行的酸甜苦辣只有自己懂！`,
        `同行路过点个赞！有空切磋一下${p.job}的门道呀。`
      );
    }
    if (/加班|打工|赚钱|房租|物价|穷|省钱|账/.test(v.title + v.caption)) {
      pool.push(
        `说进心坎里了，我最近也在算着每一块钱怎么花，共勉！`,
        `打工人都不容易，看完决定明天继续努力多挣点！`,
        `太真实了，拾光城生活节奏一快确实压力不小，加油！`
      );
    }
    if (/雨|雪|风|雾|晴|天|云|河|夕阳|风景/.test(v.title + v.caption)) {
      pool.push(
        `今天这天气确实绝，我刚才在路边也忍不住多看了两眼！`,
        `拍得太治愈了，拾光河边这光影怎么拍都好看！`,
        `本来窝在家里没出门，看你拍的我也想去河边溜达一圈了。`
      );
    }
    if (/吃|饭|咖啡|茶|面包|店|美食|夜宵/.test(v.title + v.caption)) {
      pool.push(
        `半夜刷到这个太犯规了，口水都流下来了！求定位！`,
        `看起来好香啊，我明天中午也去尝尝鲜！`,
        `作为吃货先收藏了，周末带朋友一起去打卡！`
      );
    }
    if (p.trait === '挑剔' || p.trait === '毒舌') {
      pool.push(
        `画面还行，就是镜头稍微有点晃，下次稳一点会更出片。`,
        `想法挺有意思的，不过我倒觉得换个角度看也不一定全是这样。`
      );
    } else if (p.trait === '热心' || p.trait === '开朗') {
      pool.push(
        `好喜欢这种真实不装的分享，给你点个大大的赞！`,
        `看到你这么认真记录生活，我今天心情都跟着变好了！`,
        `普通人的日常才最有烟火气，已关注，期待你多发点！`
      );
    }
    pool.push(
      `刷到「${titleShort}」停下来看完了，确实挺有意思的！`,
      `作为干${p.job || '普通工作'}的街坊，觉得你分享得很接地气。`,
      `同在拾光城生活，居然第一次注意到这个细节，涨见识了！`,
      `收藏了！回头跟家里人也聊聊你说的这个事。`,
      `真实感拉满，比那些千篇一律的套路视频好看多了！`
    );
  }

  const fresh = pool.filter(s => !used.has(s));
  if (!fresh.length) return null;
  return { text: pick(fresh), matchesIntent, isScandal };
}

export function videoSystem(w, log, hooks = {}) {
  ensureVideos(w);
  const P = w.people;
  const { go, city, ask } = hooks;

  function ensureRel(a, b) {
    a.rel ??= {};
    b.rel ??= {};
    a.rel[b.id] ??= { like: 0, trust: 0, love: 0, talks: 0 };
    b.rel[a.id] ??= { like: 0, trust: 0, love: 0, talks: 0 };
    return [a.rel[b.id], b.rel[a.id]];
  }

  function follow(viewer, author) {
    if (!viewer || !author || viewer.id === author.id) return false;
    ensureCreatorProfile(viewer);
    ensureCreatorProfile(author);
    if (author.followers.includes(viewer.id)) return false;
    author.followers.push(viewer.id);
    if (!viewer.following.includes(author.id)) viewer.following.push(author.id);
    return true;
  }

  function unfollow(viewer, author) {
    if (!viewer || !author) return;
    ensureCreatorProfile(viewer);
    ensureCreatorProfile(author);
    author.followers = author.followers.filter(id => id !== viewer.id);
    viewer.following = viewer.following.filter(id => id !== author.id);
  }

  // 为约会挑一个高契合度的真实浪漫场所（私人影院 / 咖啡馆 / 茶室 / 公园）
  function pickDatePlace() {
    const romanticPlots = (w.plots || []).filter(l => l.open && !l.closed && ['private_cinema', 'coffee_shop', 'tea_house', 'art_gallery'].includes(l.industryKey || inferIndustryKey(l.name, l.kind)));
    if (romanticPlots.length && chance(0.75)) return pick(romanticPlots).id;
    return pick([7, 11, 45]);
  }

  function captureWorldEvents() {
    const recent = (w.events || []).filter(e => e.id > (w._vidLastEvId || 0)).slice(0, 6);
    if (!recent.length) return;
    w._vidLastEvId = Math.max(w._vidLastEvId || 0, ...recent.map(e => e.id || 0));
    const hotKinds = new Set(['消防', '治安', '法治', '政务', '异常', '神谕', '家庭', '建设', '招标']);
    for (const ev of recent) {
      if (!hotKinds.has(ev.kind) || !chance(0.42)) continue;
      const witness = (ev.a != null && P[ev.a] && !P[ev.a].dead && !(P[ev.a].prison?.until > w.t))
        ? P[ev.a]
        : pick(P.filter(x => !x.dead && x.age >= 16 && !(x.prison?.until > w.t)));
      if (!witness) continue;
      const clean = String(ev.msg || '').replace(/^[🔥🚒🚓🚑⚖🪖🎉💰💘⚡🚆🏠💕✨🚨✅📣🔄📉\s]+/, '');
      const tagMap = { 消防: '现场直击', 治安: '平安播报', 法治: '法治现场', 政务: '城市新政', 异常: '奇闻速报', 神谕: '全城奇观', 家庭: '幸福时刻', 建设: '城市基建', 招标: '商业风向' };
      publishVideo(w, {
        authorId: witness.id,
        authorName: witness.name,
        authorJob: witness.job,
        city: '拾光城',
        title: clean.slice(0, 34),
        caption: `【${witness.name}现场实拍】${clean}`,
        tag: tagMap[ev.kind] || ev.kind,
        intent: ['异常', '神谕'].includes(ev.kind) ? 'curiosity' : ['招标', '建设'].includes(ev.kind) ? 'business' : 'news',
        placeId: ev.place ?? null,
      }, log);
    }
  }

  // 智能发片：感知「今日流量密码」跟风 OR 感知「同质化限流」主动切赛道 + 理性投流
  function publishLifeVlog() {
    const alive = P.filter(p => !p.dead && p.age >= 16 && !(p.prison?.until > w.t) && !p.emergency && !['睡觉', '午睡'].includes(p.action));
    if (!alive.length) return;
    const p = pick(alive);
    ensureCreatorProfile(p);
    const placeName = B[p.inside ?? p.at]?.name || '拾光城街头';
    const wx = weather[w.weather] || '晴天';
    const vp = w.videoPlatform;
    const saturated = new Set(vp.saturatedTags || []);
    const tier = AD_TIERS[vp.adTier] || AD_TIERS.affordable;

    // 0) 上帝模式热点或今日流量密码跟风（如果还没饱和）
    const hotTopic = vp.hotTopicOverride || vp.trendingTopics.find(x => !x.saturated && x.avgScore >= 14)?.tag;
    if (hotTopic && !saturated.has(hotTopic) && chance(p.values?.进取 > 55 ? 0.35 : 0.18)) {
      const title = `蹭波全城热度！聊聊「${hotTopic}」：${p.name}的真实看法`;
      const caption = `看大家都在聊「${hotTopic}」，作为${p.creatorPersona}（${p.job}），我结合在${placeName}的亲身经历聊聊不一样的视角！`;
      const v = publishVideo(w, {
        authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
        title, caption, tag: hotTopic, intent: hotTopic.includes('情感') ? 'romance' : hotTopic.includes('招商') ? 'business' : 'curiosity',
        placeId: p.inside ?? p.at,
      }, log);
      if (v) v.followedTrend = hotTopic;
      return;
    }

    // 1) 真实实体店老板引流（按店铺行业自动定向投流：美甲→女性，私人影院→情侣，咖啡馆→商务）
    const S = w.shops || [];
    const ownedShopId = S.findIndex((s, sid) => s && s.boss === p.id && B[sid]);
    if (ownedShopId >= 0 && chance(0.32) && !saturated.has('招商引流')) {
      const sName = B[ownedShopId].name;
      const plot = (w.plots || []).find(l => l.id === ownedShopId);
      const ik = plot?.industryKey || inferIndustryKey(sName, plot?.kind ?? 3);
      const ind = getIndustry(ik);
      const target = ik === 'nail_salon' || ik === 'yoga_studio' ? 'female'
        : ik === 'private_cinema' ? 'couple'
        : ['coffee_shop', 'tea_house', 'office_tower', 'tech_studio'].includes(ik) ? 'business'
        : ['esports_hub', 'script_kill', 'ktv', 'livehouse'].includes(ik) ? 'youth'
        : 'all';
      // 理性投流止损检查：账上有安全垫且历史上投流没严重亏本才买定向包
      const roiOk = p.creatorStats.adSpent < 60 || (p.creatorStats.adReturn / Math.max(1, p.creatorStats.adSpent)) >= 0.7;
      const wantBoost = roiOk && (p.cash || 0) >= 160 && chance(0.45);
      const boostAmt = wantBoost ? ((p.cash || 0) >= 320 ? tier.targeted : tier.basic) : 0;
      const v = publishVideo(w, {
        authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
        title: `【${ind.label}】${sName}主推「${pick(ind.services)}」，欢迎体验！`,
        caption: `我是「${sName}」主理人${p.name}，主打${ind.services.join('、')}，专为${ind.audienceLabel}打造！到店享贴心服务，欢迎评论区预约！`,
        tag: ind.category || '招商引流', intent: 'business', placeId: ownedShopId, shopId: ownedShopId,
        boostBudget: boostAmt, boostTarget: target,
      }, log);
      return;
    }

    // 2) 创作者自主破局换赛道：按非饱和赛道智能选择
    const candidates = [
      { tag: '两性情感', intent: 'romance', ok: p.age >= 18 },
      { tag: '搞笑日常', intent: 'comedy', ok: true },
      { tag: '奇闻热议', intent: 'curiosity', ok: true },
      { tag: '生活切片', intent: 'life', ok: true },
      { tag: '探店测评', intent: 'curiosity', ok: true },
    ].filter(c => c.ok);
    const freshCands = candidates.filter(c => !saturated.has(c.tag));
    const chosen = pick(freshCands.length ? freshCands : candidates);
    const pivotedTrack = p.creatorStats.throttledCount > 0 && freshCands.length > 0 && freshCands.length < candidates.length;

    if (chosen.intent === 'romance') {
      const single = p.partner == null;
      const topics = single
        ? [
            [`认真问一句：男女约会第一次去私人影院还是咖啡馆？`, `我是${p.age}岁的${p.job}${p.name}（${p.creatorPersona}），目前单身，想找个三观合拍的人先网上聊起，同频的评论区互关呀！`],
            [`拾光城脱单打卡：下班后想找个人一起散步看电影`, `白天忙工作，晚上路灯亮起来总觉得少个人说话。喜欢真诚幽默的成年朋友，互关私信都会认真回！`],
          ]
        : [
            [`两性相处小好奇：伴侣之间怎么保持新鲜感？`, `跟另一半生活久了发现偶尔去私人影院、茶室约会特别加分！大家平时怎么经营感情的？`],
          ];
      const [title, caption] = pick(topics);
      const wantBoost = single && (p.cash || 0) >= 180 && chance(0.2);
      publishVideo(w, {
        authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
        title, caption, tag: chosen.tag, intent: 'romance', placeId: p.inside ?? p.at,
        boostBudget: wantBoost ? tier.basic : 0, boostTarget: 'single',
      }, log);
      return;
    }

    if (chosen.intent === 'comedy') {
      const gags = [
        [`笑死！今天在${placeName}差点把盐当糖放进汤里`, `本来想展示厨艺，结果自己尝了一口表情当场失控哈哈！有没有同款厨房杀手，评论区让我心理平衡一下！`],
        [`${p.job}上班摸鱼被抓包名场面（纯属整活）`, `今天${wx}犯困，刚在${placeName}打了个哈欠就被熟人撞见！大家上班都是怎么提神的？`],
        [`路边偶遇一只超有戏的小狗，盯着我手里的面包走不动道`, `最后实在没忍住分了它半块，结果一路护送我回街口，拾光城的宠物都成精了吧！`],
      ];
      const [title, caption] = pick(gags);
      publishVideo(w, {
        authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
        title, caption, tag: chosen.tag, intent: 'comedy', placeId: p.inside ?? p.at,
      }, log);
      return;
    }

    if (chosen.tag === '探店测评') {
      const openBiz = (w.plots || []).filter(l => l.open && !l.closed && l.kind >= 3);
      const sample = openBiz.length ? pick(openBiz) : null;
      const rating = sample?.rating ?? 75;
      const title = sample
        ? (rating < 55 ? `实测避雷？「${sample.name}」排队久价格贵，老板该改进了` : `真实探店！「${sample.name}」体验不错，值回票价`)
        : `实测拾光城哪家店性价比最高？今天替大家探探路`;
      const caption = sample
        ? `今天以${p.creatorPersona}视角实测「${sample.name}」（当前口碑 ${rating} 分）。${rating < 55 ? '说实话体验一般，如果有人在旁边开家改良版我第一个去！' : '服务挺到位，推荐给同城朋友！'}`
        : `跑了好几家新开的茶室、咖啡馆和私人影院，大家最推荐哪一家？`;
      publishVideo(w, {
        authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
        title, caption, tag: '探店测评', intent: 'curiosity', placeId: sample?.id ?? (p.inside ?? p.at),
      }, log);
      return;
    }

    const recentMemObj = (p.memory || []).slice().reverse().find(e => e && typeof e.msg === 'string' && !['规划', '短视频', '交易'].includes(e.kind) && !/^[🧭💰🔥📉📣🚨⚖🏥💬📱🤖]/.test(e.msg.trim()));
    const recentMem = recentMemObj?.msg?.replace(/^[🧭💰🔥📉📣🚨⚖🏥💬📱🤖\s]+/, '').trim();
    const isWeirdMem = recentMem && /突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|怪事/.test(recentMem);
    const title = pivotedTrack
      ? `【换赛道首秀】${p.name}不拍旧套路了，聊聊${placeName}的真实日常`
      : recentMem ? `${p.name}随手拍：${recentMem.slice(0, 24)}` : `${placeName}实时${wx}（${Math.round(w.temp)}℃）· ${p.action}`;
    const caption = recentMem
      ? (isWeirdMem ? `刚刚在${placeName}亲眼撞见：${recentMem}，这也太反常了吧，有人知道怎么回事吗？` : `刚刚在${placeName}的真实经历：${recentMem}。`)
      : `我是${p.age}岁的${p.job}${p.name}（${p.creatorPersona}），正在${placeName}${p.action}，记录拾光城真实烟火气。`;
    publishVideo(w, {
      authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
      title, caption, tag: isWeirdMem ? '异象热议' : chosen.tag, intent: isWeirdMem ? 'mystery' : chosen.intent, placeId: p.inside ?? p.at,
    }, log);
  }

  // 亏损自救 + 同行商战 + 大 V 探店接商单闭环
  function shopTurnaroundAndCompete() {
    const S = w.shops || [];
    const vp = w.videoPlatform;
    const tier = AD_TIERS[vp.adTier] || AD_TIERS.affordable;
    const bizIds = [0, 3, 6, 42, 45, 46, 47, 49, ...(w.plots || []).filter(l => l.open && !l.closed && l.kind >= 3).map(l => l.id)];
    const struggling = [];
    const activeShops = [];
    for (const sid of bizIds) {
      const s = S[sid], b = B[sid];
      if (!s || !b || s.boss == null) continue;
      const boss = P[s.boss];
      if (!boss || boss.dead) continue;
      const plot = sid >= 55 ? (w.plots || []).find(l => l.id === sid) : null;
      const isLosing = (plot && (plot.profit || 0) <= 0) || (s.cash || 0) < 120;
      activeShops.push({ sid, s, b, boss, plot, isLosing });
      if (isLosing) struggling.push({ sid, s, b, boss, plot });
    }

    // 清理过期促销并恢复原价，避免店铺价格被连环打折压死
    for (const s of S) {
      if (s?.promo && s.promo.until <= w.t) {
        if (s.promo.origPrice && s.price < s.promo.origPrice) s.price = s.promo.origPrice;
        delete s.promo;
      }
    }

    // A) 大 V 探店商单闭环：排除煤矿/钢铁/化工等重工业，只探消费/餐饮/休闲类实体店
    const isHeavyInd = (bName, plot) => {
      const ik = plot?.industryKey || inferIndustryKey(bName || '', plot?.kind ?? 3);
      return ['coal_mine', 'steel_mill', 'chemical_plant', 'lumber_mill', 'cement_plant', 'power_plant'].includes(ik) || /煤矿|钢铁|化工|水泥|发电|采石|木材|建材厂|工坊/.test(bName || '');
    };
    const consumerShops = activeShops.filter(x => !isHeavyInd(x.b.name, x.plot));
    const influencers = P.filter(x => !x.dead && x.age >= 18 && (x.followers?.length || 0) >= 6);
    if (influencers.length && consumerShops.length && chance(0.32)) {
      const shopObj = pick(consumerShops);
      const { sid, s, b, boss, plot } = shopObj;
      const kol = pick(influencers.filter(k => k.id !== boss.id));
      const fee = Math.min(80, 28 + (kol?.followers?.length || 6) * 2);
      if (kol && s.cash >= fee + 30) {
        const tax = Math.max(1, Math.round(fee * (vp.taxRate || 0.05)));
        s.cash -= fee;
        kol.cash = (kol.cash || 0) + (fee - tax);
        if (S[53]) S[53].cash = (S[53].cash || 0) + tax;
        vp.taxRevenue = (vp.taxRevenue || 0) + tax;
        const ik = plot?.industryKey || inferIndustryKey(b.name, plot?.kind ?? 3);
        const ind = getIndustry(ik);
        const target = ik === 'nail_salon' ? 'female' : ik === 'private_cinema' ? 'couple' : ik === 'coffee_shop' ? 'business' : 'all';
        const v = publishVideo(w, {
          authorId: kol.id, authorName: kol.name, authorJob: kol.job, city: '拾光城',
          title: `【大V探店】${kol.name}实探「${b.name}」：${pick(ind.services)}值不值？`,
          caption: `受「${b.name}」老板${boss.name}邀请来探店！主打${ind.services.join('、')}，适合${ind.audienceLabel}，粉丝报我名字到店享优先接待！`,
          tag: '大V探店', intent: 'sponsored', placeId: sid, shopId: sid, sponsorShopId: sid,
          boostBudget: s.cash >= 140 ? tier.basic : 0, boostTarget: target,
        }, log);
        if (v) {
          v.sponsorFee = fee;
          log('经营', `🤝 大V商单合作：「${b.name}」老板 ${boss.name} 支付 ¥${fee}（含平台税 ¥${tax}）邀请拥有 ${kol.followers.length} 粉丝的 ${kol.name} 拍摄探店视频！`, kol, boss, sid);
        }
        return;
      }
    }

    // B) 亏损店铺降价自救 + 理性投流
    if (struggling.length && chance(0.6)) {
      const { sid, s, b, boss } = pick(struggling);
      const oldPrice = s.promo?.origPrice || s.price || 20;
      const newPrice = Math.max(10, Math.round(oldPrice * 0.8));
      s.price = newPrice;
      s.promo = { label: `自救特惠 ¥${newPrice}`, until: w.t + 720, discount: 0.8, origPrice: oldPrice };
      const sympathy = chance(0.55);
      const title = sympathy
        ? `撑不住了！${b.name}连亏几天，今日降价至 ¥${newPrice} 求街坊帮一把`
        : `【限时特惠】${b.name}大促活动（¥${oldPrice}→¥${newPrice}），只求回本聚人气！`;
      const caption = `我是${b.name}老板${boss.name}，账上只剩 ¥${Math.round(s.cash)} 了实在难扛，今天咬牙降到 ¥${newPrice}，路过的街坊进来坐坐就是帮大忙！`;
      const v = publishVideo(w, {
        authorId: boss.id, authorName: boss.name, authorJob: boss.job, city: '拾光城',
        title, caption, tag: sympathy ? '卖惨自救' : '降价促销', intent: 'rescue', placeId: sid, shopId: sid,
        boostBudget: boss.cash >= 140 ? tier.basic : 0, boostTarget: 'all',
      }, log);
      if (v) {
        v.promoTag = `¥${oldPrice}→¥${newPrice}`;
        log('经营', `📉 「${b.name}」老板 ${boss.name} 降价至 ¥${newPrice} 并发布短视频引流自救！`, boss, null, sid);
      }
      return;
    }

    // C) 同行刷到爆款后借鉴优化文案 + 优惠抢客
    const hotRef = (w.videos || []).find(v => (v.isHot || v.likes >= 3) && v.authorId != null && !v.throttled);
    if (hotRef && activeShops.length && chance(0.55)) {
      const rival = pick(activeShops.filter(x => x.boss.id !== hotRef.authorId));
      if (!rival) return;
      const { sid, s, b, boss } = rival;
      const oldPrice = s.promo?.origPrice || s.price || 20;
      const cutPrice = Math.max(10, Math.round(oldPrice * 0.85));
      s.price = cutPrice;
      s.promo = { label: `同行对标特惠 ¥${cutPrice}`, until: w.t + 720, discount: 0.85, origPrice: oldPrice };
      const perk = pick(['进店立减+送小食', '两人同行第二份半价', '会员体验价直降', '老客带新客双倍优惠']);
      const v = publishVideo(w, {
        authorId: boss.id, authorName: boss.name, authorJob: boss.job, city: '拾光城',
        title: `看完爆款我连夜升级！${b.name}「${perk}」只要 ¥${cutPrice}`,
        caption: `刚刷到${hotRef.authorName}那条爆款很有启发！我们${b.name}直接降到 ¥${cutPrice} 再加「${perk}」，欢迎全城来对比！`,
        tag: '商战促销', intent: 'compete', placeId: sid, shopId: sid,
      }, log);
      if (v) {
        v.inspiredBy = `${hotRef.authorName}《${hotRef.title.slice(0, 16)}》`;
        v.promoTag = `${perk} · ¥${cutPrice}`;
        log('经营', `🔥 商业竞争：${b.name}老板 ${boss.name} 借鉴「${hotRef.authorName}」的爆款视频，推出「${perk}（¥${cutPrice}）」抢客！`, boss, null, sid);
      }
    }
  }

  // 线上网恋升温 -> 线下私人影院/咖啡馆奔现推进
  function progressOnlineRomances() {
    if (!w.onlineRomances.length) return;
    for (let i = w.onlineRomances.length - 1; i >= 0; i--) {
      const r = w.onlineRomances[i];
      const a = P[r.a], b = P[r.b];
      if (!a || !b || a.dead || b.dead || a.partner != null || b.partner != null) {
        w.onlineRomances.splice(i, 1);
        continue;
      }
      if (w.t - r.since >= 180 && !r.scheduled) {
        r.scheduled = true;
        const meetPlace = pickDatePlace();
        const meetTime = w.t + 60 + rand(90);
        w.agenda ??= [];
        w.agenda.push({
          ids: [a.id, b.id],
          time: meetTime,
          place: meetPlace,
          action: '网恋奔现线下约会',
          steps: [{ t: w.t, msg: `${a.name} 与 ${b.name} 线上网恋升温，约好在「${B[meetPlace]?.name || '咖啡馆'}」正式奔现！` }],
          arrivals: {},
        });
        log('约定', `💘 网恋奔现！${a.name} 与 ${b.name} 在短视频互关网聊升温，已正式约定前往「${B[meetPlace]?.name || '咖啡馆'}」线下约会！`, a, b, meetPlace);
        w.onlineRomances.splice(i, 1);
      }
    }
  }

  // 市政府平台每日财政反哺：用投流广告费发「优质原创创作激励基金」给非同质化、高口碑原创作者
  function payCreatorIncentives() {
    const vp = w.videoPlatform;
    const S = w.shops || [];
    if (!S[53] || S[53].cash < 200) return;
    const goodVids = w.videos.filter(v => !v.throttled && (w.t - v.t) <= 1440 && v.views >= 6 && v.likes >= 3 && v.authorId != null);
    if (!goodVids.length) return;
    const top = [...goodVids].sort((a, b) => b.recScore - a.recScore).slice(0, 3);
    for (const v of top) {
      const author = P[v.authorId];
      if (!author || author.dead) continue;
      const bonus = Math.min(35, 12 + Math.round(v.likes * 1.5));
      if (S[53].cash < bonus + 120) break;
      S[53].cash -= bonus;
      author.cash = (author.cash || 0) + bonus;
      vp.incentivePaid = (vp.incentivePaid || 0) + bonus;
      v.outcomes.unshift(`🏆 获市政府「拾光短视频」原创激励金 ¥${bonus}`);
      log('政务', `🏆 平台创作激励：市政府向优质非同质化创作者 ${author.name}（《${v.title.slice(0, 14)}》）发放原创激励金 ¥${bonus}！`, author, null, 53);
    }
  }

  function authorReplyAndConnect(v, commenter, commentObj) {
    if (v.authorId == null) return;
    const author = P[v.authorId];
    if (!author || author.dead || author.id === commenter.id) return;
    const [rA, rC] = ensureRel(author, commenter);

    // 大V踩雷塌房闭环：真实掉粉 + 信任下滑 + 监察局罚款！
    if (commentObj.isScandal) {
      ensureCreatorProfile(author);
      author.creatorStats.scandals += 1;
      unfollow(commenter, author);
      // 连锁掉粉 1~3 人
      const dropN = Math.min(author.followers.length, 1 + rand(3));
      for (let k = 0; k < dropN; k++) {
        const fid = author.followers.pop();
        if (P[fid]?.following) P[fid].following = P[fid].following.filter(x => x !== author.id);
      }
      rC.trust = Math.max(-50, rC.trust - 18);
      const fine = Math.min(author.cash || 0, 25);
      if (fine > 0) {
        author.cash -= fine;
        if (w.shops?.[53]) w.shops[53].cash = (w.shops[53].cash || 0) + fine;
        w.videoPlatform.finesCollected = (w.videoPlatform.finesCollected || 0) + fine;
      }
      v.throttled = true;
      const badge = `⚠️ 探店翻车！${commenter.name} 实地踩雷吐槽，大V ${author.name} 掉粉 ${dropN + 1} 人并被平台限流罚款 ¥${fine}`;
      v.outcomes.unshift(badge);
      log('政务', `🚨 自媒体监管：${badge}`, author, commenter, v.shopId ?? 54);
      return;
    }

    if (!commentObj.matchesIntent) return;
    const S = w.shops || [];

    // 招工 / 合伙招募真闭环：刷视频直接应聘入职，或合伙出资开新店！
    if (v.intent === 'recruit') {
      if (v.shopId != null && B[v.shopId] && S[v.shopId] && commenter.age >= 18 && commenter.site !== v.shopId) {
        const shopName = B[v.shopId].name;
        commenter.site = v.shopId;
        commenter.job = `${shopName}店员`;
        rA.like = Math.min(100, rA.like + 10); rC.like = Math.min(100, rC.like + 10);
        rA.trust = Math.min(100, rA.trust + 10); rC.trust = Math.min(100, rC.trust + 10);
        commentObj.reply = { name: author.name, text: `欢迎 ${commenter.name} 加入「${shopName}」！已经给你办好入职，快来上班一起干！`, t: w.t };
        const badge = `💼 ${commenter.name} 刷招募视频成功应聘入职「${shopName}」`;
        v.outcomes.unshift(badge);
        author.memory?.push({ t: w.t, kind: '招工', msg: badge });
        commenter.memory?.push({ t: w.t, kind: '求职', msg: badge });
        if (go && !commenter.duty && !commenter.emergency && !['睡觉', '午睡'].includes(commenter.action)) {
          go(commenter, v.shopId, w.t, '💼 刷视频应聘报到 · ');
        }
        log('招工', `📱 ${badge}（老板：${author.name}）！`, commenter, author, v.shopId);
        if (v.outcomes.length > 5) v.outcomes.length = 5;
        return;
      }
      if ((commenter.cash || 0) >= 85) {
        const fee = Math.min(90, Math.round(commenter.cash * 0.45));
        commenter.cash -= fee;
        author.cash = (author.cash || 0) + fee;
        rA.like = Math.min(100, rA.like + 12); rC.like = Math.min(100, rC.like + 12);
        rA.trust = Math.min(100, rA.trust + 12); rC.trust = Math.min(100, rC.trust + 12);
        let builtMsg = '';
        if (city && author.cash >= 165 && chance(0.65)) {
          const ok = city.build(author, 3 + rand(4));
          if (ok) builtMsg = '，新项目已正式落地开工';
        }
        commentObj.reply = { name: author.name, text: `成交 ${commenter.name}！合伙资金 ¥${fee} 已到位${builtMsg}，咱们一起把拾光城这单生意做大！`, t: w.t };
        const badge = `🤝 ${commenter.name} 响应招募与 ${author.name} 合伙出资 ¥${fee}${builtMsg}`;
        v.outcomes.unshift(badge);
        author.memory?.push({ t: w.t, kind: '合作', msg: badge });
        commenter.memory?.push({ t: w.t, kind: '合作', msg: badge });
        log('合作', `📱 ${badge}！`, commenter, author, author.inside ?? author.at);
        if (v.outcomes.length > 5) v.outcomes.length = 5;
        return;
      }
    }

    if (['rescue', 'compete', 'sponsored', 'business'].includes(v.intent) && v.shopId != null && B[v.shopId] && S[v.shopId]) {
      const baseP = S[v.shopId].price || 18;
      const fee = (commenter.cash || 0) >= baseP ? baseP : 0;
      if (fee > 0) {
        commenter.cash -= fee;
        S[v.shopId].cash = (S[v.shopId].cash || 0) + fee;
        v.directRevenue = (v.directRevenue || 0) + fee;
        ensureCreatorProfile(author);
        author.creatorStats.adReturn += fee;
        const plot = (w.plots || []).find(l => l.id === v.shopId);
        if (plot) {
          plot.visitorsToday = (plot.visitorsToday || 0) + 1;
          plot.hotBuzz = (plot.hotBuzz || 0) + 1;
        }
        rA.like = Math.min(100, rA.like + 8); rC.like = Math.min(100, rC.like + 8);
        rA.trust = Math.min(100, rA.trust + 8); rC.trust = Math.min(100, rC.trust + 8);
        if (go && !commenter.duty && !commenter.emergency && !['睡觉', '午睡'].includes(commenter.action)) {
          go(commenter, v.shopId, w.t, v.intent === 'sponsored' ? '🌟 跟着大V探店打卡 · ' : '📱 刷视频慕名到店 · ');
        }
        commentObj.reply = { name: author.name, text: `谢谢 ${commenter.name} 捧场！已给「${B[v.shopId].name}」留好位（消费 ¥${fee}），欢迎常来！`, t: w.t };
        const badge = `🛍 ${commenter.name} 刷片转化到「${B[v.shopId].name}」消费 ¥${fee}`;
        v.outcomes.unshift(badge);
        author.memory?.push({ t: w.t, kind: '短视频', msg: badge });
        commenter.memory?.push({ t: w.t, kind: '短视频', msg: badge });
        log('交易', `📱 ${badge}（店铺余额 ¥${Math.round(S[v.shopId].cash)}）`, commenter, author, v.shopId);
      }
      if (v.outcomes.length > 5) v.outcomes.length = 5;
      return;
    }

    if (v.intent === 'business' && v.shopId == null) {
      const deal = (commenter.cash || 0) >= 90 && chance(0.65);
      const fee = deal ? 45 + rand(45) : 0;
      if (deal) {
        commenter.cash -= fee;
        author.cash = (author.cash || 0) + fee;
        rA.trust = Math.min(100, rA.trust + 12); rC.trust = Math.min(100, rC.trust + 12);
        let builtMsg = '';
        if (city?.build && author.cash >= 320 && !v.builtRealShop) {
          const ok = city.build(author, pick([3, 4, 5]));
          if (ok) {
            v.builtRealShop = true;
            const newPlot = w.plots?.at(-1);
            builtMsg = newPlot ? `，资金到位已破土开建「${newPlot.name}」` : '，资金到位已破土建店';
          }
        }
        commentObj.reply = { name: author.name, text: `太好了 ${commenter.name}！合伙款 ¥${fee} 已到账${builtMsg}，咱们一起干！`, t: w.t };
        const badge = `🤝 ${author.name} 与 ${commenter.name} 合伙出资 ¥${fee}${builtMsg}`;
        v.outcomes.unshift(badge);
        log('交易', `📱 ${badge}！`, author, commenter, v.placeId);
      }
    } else if (v.intent === 'romance' && !v.matchedRomance && author.age >= 18 && commenter.age >= 18 && author.sex !== commenter.sex && author.partner == null && commenter.partner == null) {
      v.matchedRomance = commenter.id;
      follow(commenter, author);
      follow(author, commenter);
      rA.like = Math.min(100, rA.like + 16); rC.like = Math.min(100, rC.like + 16);
      rA.love = Math.min(100, rA.love + 16); rC.love = Math.min(100, rC.love + 16);
      rA.trust = Math.min(100, rA.trust + 10); rC.trust = Math.min(100, rC.trust + 10);
      rA.contact = rC.contact = w.t;
      w.onlineRomances.push({ a: author.id, b: commenter.id, since: w.t, scheduled: false });
      commentObj.reply = { name: author.name, text: `我也觉得你很真诚 ${commenter.name}！咱俩已互关，先私信聊聊，熟了一起去私人影院或咖啡馆奔现！`, t: w.t };
      const badge = `💕 ${author.name} 与 ${commenter.name} 互关开启线上网恋，即将约定奔现`;
      v.outcomes.unshift(badge);
      author.memory?.push({ t: w.t, kind: '约定', msg: badge });
      commenter.memory?.push({ t: w.t, kind: '约定', msg: badge });
      log('约定', `📱 ${badge}！`, author, commenter, v.placeId);
    } else {
      follow(commenter, author);
      rA.like = Math.min(100, rA.like + 8); rC.like = Math.min(100, rC.like + 8);
      commentObj.reply = { name: author.name, text: `谢谢 ${commenter.name} 支持和关注！同在拾光城，以后常交流！`, t: w.t };
      const badge = `👋 ${author.name} 与 ${commenter.name} 互动互关`;
      v.outcomes.unshift(badge);
    }
    if (v.outcomes.length > 5) v.outcomes.length = 5;
  }

  // 按「雨露均沾」推荐算法选择视频刷片：压低头部/大V垄断，强力扶持普通人零评/低播新视频，让每个人都有机会火！
  function pickRecommendedVideo(p) {
    const pool = w.videos.slice(0, 32).filter(v => v.authorId !== p.id);
    if (!pool.length) return null;
    ensureCreatorProfile(p);
    const followingSet = new Set(p.following);
    const weights = pool.map(v => {
      // 基础权重压平（sqrt 压缩），避免大V或爆款一家独大吸干全城流量
      let wt = 6 + Math.sqrt(Math.max(1, v.recScore || 10)) * 2.2;
      // 雨露均沾冷启动扶持：0评论/少评论/低播放的普通人视频获得显著曝光倾斜！
      const cmts = v.comments?.length || 0;
      if (cmts === 0 && !v.throttled) wt *= 2.6;
      else if (cmts < 3 && !v.throttled) wt *= 1.75;
      if ((v.views || 0) < 10 && !v.throttled) wt *= 1.65;
      // 头部曝光阻尼：播放超过 30 后逐步让出自然流量给新人
      wt /= (1 + (v.views || 0) / 36);
      // 异象贴适度加权，不再 4.2x 垄断全站
      if (v.intent === 'mystery') wt *= 1.55;
      // 大V关注权重轻微加成（1.15x），不再垄断推荐流
      if (followingSet.has(v.authorId)) wt *= 1.15;
      if ((v.boostLeft || 0) > 0) {
        wt *= matchesAudienceTarget(p, v.boostTarget) ? 1.8 : 0.85;
      }
      if (v.shopId != null) {
        const plot = (w.plots || []).find(l => l.id === v.shopId);
        const ik = plot?.industryKey || inferIndustryKey(B[v.shopId]?.name || '', plot?.kind ?? 3);
        wt *= (0.7 + 0.4 * scoreCustomerFit(p, ik, w));
      }
      return Math.max(0.5, wt);
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[0];
  }

  // 待生成真人 AI 评论的观众缓冲队列（按 videoId 分组，避免同步循环撞上全局节流锁）
  const pendingComments = new Map();

  function makeCommentHint(p, v) {
    const isMystery = v.intent === 'mystery';
    const hintGod = isMystery && ((p.awakening || 0) >= 20 || p.trait === '敏锐' || p.trait === '细腻' || chance(0.22)) && chance(0.32);
    if (isMystery) p.awakening = Math.min(100, (p.awakening || 0) + (hintGod ? 10 : 4));
    const rel = v.authorId != null ? p.rel?.[v.authorId] : null;
    const relDesc = rel && (rel.like >= 12 || rel.trust >= 12) ? '熟人/朋友' : p.partner === v.authorId ? '伴侣' : '';
    const hint = hintGod
      ? '你觉得这事太反常了，可隐约联想到“头顶是不是有人操控/像楚门的世界/咱们是不是虚拟的”，语气像真人随口一说、不要浮夸。'
      : isMystery
        ? '像普通街坊自然反应（惊讶、吐槽天气或怪事、怀疑预报坏了、互相提醒安全等），不要提上帝或虚拟世界。'
        : v.throttled
          ? '觉得这类套路最近刷太多有点看腻，可以委婉吐槽或建议换点新花样。'
          : `结合你的职业「${p.job}」和当下处境，像真人刷短视频一样自然评论（种草、问价、应聘、调侃、共鸣或接楼上梗）。`;
    return { p, hint, relDesc };
  }

  function queueAiCommenter(v, p) {
    const cap = (v.isHot || v.intent === 'mystery') ? 24 : 18;
    if ((v.comments?.length || 0) >= cap) return;
    if (v.comments.some(c => c.name === p.name)) return;
    let q = pendingComments.get(v.id);
    if (!q) { q = []; pendingComments.set(v.id, q); }
    if (q.some(x => x.p.id === p.id)) return;
    q.push(makeCommentHint(p, v));
    if (q.length > 8) q.shift();
  }

  function flushCommentBatches() {
    if (!ask?.comments || w.speed > 5 || w.network?.outage) return;
    // 清理已下架/已满视频的队列
    const vidMap = new Map((w.videos || []).map(v => [v.id, v]));
    for (const vid of [...pendingComments.keys()]) {
      const v = vidMap.get(vid);
      const cap = v && (v.isHot || v.intent === 'mystery') ? 24 : 18;
      if (!v || (v.comments?.length || 0) >= cap) pendingComments.delete(vid);
    }
    // 挑出最值得立刻盖楼的视频：雨露均沾！优先照顾 0~2 条评论的普通人视频，避免大V/热门视频把所有评论额度吸干
    const candidates = [...pendingComments.entries()]
      .map(([vid, list]) => ({ v: vidMap.get(vid), list }))
      .filter(({ v, list }) => {
        if (!v || !list.length) return false;
        const cd = (v.comments?.length || 0) < 3 ? 2 : (v.isHot || v.intent === 'mystery') ? 4 : 6;
        return !v.lastAiCommentAt || (w.t - v.lastAiCommentAt) >= cd;
      })
      .sort((a, b) => {
        const ca = a.v.comments?.length || 0, cb = b.v.comments?.length || 0;
        const sa = (ca === 0 ? 32 : ca < 3 ? 18 : 0) - ca * 2.2 + (a.v.intent === 'mystery' ? 10 : 0) + (a.v.isHot ? 4 : 0) + a.list.length * 3;
        const sb = (cb === 0 ? 32 : cb < 3 ? 18 : 0) - cb * 2.2 + (b.v.intent === 'mystery' ? 10 : 0) + (b.v.isHot ? 4 : 0) + b.list.length * 3;
        return sb - sa;
      });
    if (!candidates.length) return;

    const { v, list } = candidates[0];
    const cap = (v.isHot || v.intent === 'mystery') ? 24 : 18;
    const room = Math.max(0, cap - (v.comments?.length || 0));
    if (room <= 0) { pendingComments.delete(v.id); return; }

    // 凑齐 3~5 位观众一次批量生成，让评论区像真人盖楼一样热闹且省 Token
    const targetBatch = Math.min(room, (v.isHot || v.intent === 'mystery') ? 5 : 4);
    const batch = list.filter(x => x.p && !x.p.dead && !(x.p.prison?.until > w.t) && !v.comments.some(c => c.name === x.p.name)).slice(0, targetBatch);
    if (batch.length < Math.min(3, targetBatch)) {
      const taken = new Set([v.authorId, ...batch.map(x => x.p.id), ...(v.comments || []).map(c => c.id)]);
      const extras = P.filter(x => !x.dead && x.age >= 14 && !(x.prison?.until > w.t) && !taken.has(x.id) && !['睡觉', '午睡'].includes(x.action));
      while (batch.length < Math.min(3, targetBatch) && extras.length) {
        const idx = rand(extras.length);
        const ep = extras.splice(idx, 1)[0];
        batch.push(makeCommentHint(ep, v));
      }
    }
    if (!batch.length) { pendingComments.delete(v.id); return; }

    const sent = ask.comments(v, batch, results => {
      const author = v.authorId != null ? P[v.authorId] : null;
      const byId = new Map(batch.map(x => [x.p.id, x.p]));
      let added = 0;
      for (const item of results) {
        const viewer = byId.get(Number(item?.id));
        const txt = typeof item?.text === 'string' ? item.text.trim().slice(0, 48) : '';
        if (!viewer || !txt || v.comments.some(c => c.name === viewer.name)) continue;
        const cObj = { name: viewer.name, id: viewer.id, job: viewer.job, city: '拾光城', text: txt, ai: true, matchesIntent: !!item.intent, t: w.t };
        if (typeof item.authorReply === 'string' && item.authorReply.trim() && author && !author.dead && author.id !== viewer.id) {
          cObj.reply = { name: author.name, text: item.authorReply.trim().slice(0, 48), t: w.t };
        }
        v.comments.push(cObj);
        added++;
        v.hotScore = (v.hotScore || 0) + 5;
        viewer.memory?.push({ t: w.t, kind: '短视频', msg: `在《${v.title.slice(0, 14)}》下评论：「${txt}」` });
        if (item.intent && !cObj.reply && chance(0.75)) authorReplyAndConnect(v, viewer, cObj);
      }
      if (added > 0) {
        const first = v.comments[v.comments.length - added];
        log('短视频', `💬 评论区热议：《${v.title.slice(0, 14)}》新增 ${added} 条评论（${first.name}：「${first.text.slice(0, 22)}」等）`, P[first.id] || null, author, v.placeId);
      }
    });
    if (sent === true) {
      v.lastAiCommentAt = w.t;
      const sentIds = new Set(batch.map(x => x.p.id));
      const rest = list.filter(x => !sentIds.has(x.p.id));
      if (rest.length) pendingComments.set(v.id, rest);
      else pendingComments.delete(v.id);
    }
  }

  function watchAndShare() {
    if (!w.videos.length) return;
    // 断网时无法上网刷短视频与发评论；宽带拥堵瓶颈时加载变慢、互动吞吐减半
    if (w.network?.outage) return;
    const viewers = P.filter(p => !p.dead && p.age >= 12 && !(p.prison?.until > w.t) && !p.duty && !p.emergency && !['睡觉', '午睡'].includes(p.action));
    if (!viewers.length) return;
    const rawCount = Math.min(viewers.length, 10 + rand(8));
    const count = w.network?.congested ? Math.max(3, Math.floor(rawCount * 0.5)) : rawCount;
    if (w.network) w.network.videoTraffic = (w.network.videoTraffic || 0) + count * 1.1;
    for (let i = 0; i < count; i++) {
      const p = pick(viewers);
      const v = pickRecommendedVideo(p);
      if (!v) continue;
      v.views += 1;
      if ((v.boostLeft || 0) > 0) v.boostLeft = Math.max(0, v.boostLeft - 1);
      const author = v.authorId != null ? P[v.authorId] : null;
      if (author) {
        ensureCreatorProfile(author);
        author.creatorStats.totalViews += 1;
        v.authorFollowers = author.followers.length;
      }
      p.mediaSkill = Math.min(100, (p.mediaSkill ?? 10) + (chance(0.32) ? 1 : 0));
      p.lastVideo = { id: v.id, title: v.title, authorName: v.authorName, city: v.city, isHot: v.isHot, throttled: v.throttled, t: w.t };

      // 同质化限流视频互动率大幅下降；悬疑真相贴自带超高讨论度
      const fatigue = v.throttled ? 0.35 : 1.0;
      const interested = !v.throttled && (v.isHot || ['comedy', 'rescue', 'compete', 'sponsored', 'recruit', 'mystery'].includes(v.intent) || (v.intent === 'business' && (p.cash || 0) >= 120) || (v.intent === 'romance' && p.age >= 18) || chance(0.45));

      if ((interested || v.intent === 'mystery' || chance(0.26 * fatigue)) && !v.likedBy.includes(p.id)) {
        v.likes = Math.min(v.views, v.likes + 1);
        v.likedBy.push(p.id);
        if (v.likedBy.length > 80) v.likedBy.shift();
        // 优质内容自然涨粉（普通人也有更高概率涨粉）
        if (author && chance((v.authorFollowers || 0) < 5 ? 0.35 : v.isHot ? 0.28 : 0.18)) {
          if (follow(p, author)) v.authorFollowers = author.followers.length;
        }
      }

      if ((interested || v.intent === 'mystery') && !v.favedBy.includes(p.id) && chance(v.intent === 'mystery' ? 0.55 : 0.28)) {
        v.favorites += 1;
        v.favedBy.push(p.id);
        if (v.favedBy.length > 60) v.favedBy.shift();
      }

      const cmtCap = (v.isHot || v.intent === 'mystery') ? 24 : 18;
      if ((interested || v.throttled) && v.comments.length < cmtCap && !v.comments.some(c => c.name === p.name) && chance(v.intent === 'mystery' ? 0.72 : v.isHot ? 0.58 : v.throttled ? 0.28 : 0.48)) {
        if (ask?.comments && w.speed <= 5) {
          queueAiCommenter(v, p);
        } else if (w.speed > 5) {
          // 仅在 10×/20× 极速挂机跳过 AI 时用轻量兜底
          const built = buildComment(p, v, w);
          if (built) {
            const cObj = { name: p.name, id: p.id, job: p.job, city: '拾光城', text: built.text, matchesIntent: built.matchesIntent, isScandal: built.isScandal, t: w.t };
            v.comments.push(cObj);
            if ((built.matchesIntent || built.isScandal) && chance(0.78)) authorReplyAndConnect(v, p, cObj);
          }
        }
      }

      // 💡 灵感捕手：过滤天气/怪事/通缉等无关闲聊，只从真正的生活需求/消费/探店/吐槽里挖掘商机
      if (['life', 'curiosity', 'comedy'].includes(v.intent) && !/天气|晴天|下雨|冰雹|随手拍|怎么了|死人|通缉|异象|奇事/.test(v.title || '') && p.age >= 18 && (p.cash || 0) >= 115 && ((p.values?.进取 || 50) >= 52 || p.trait === '贪心') && (!p.lastSparkAt || w.t - p.lastSparkAt > 720) && chance(0.06)) {
        p.lastSparkAt = w.t;
        const topic = String(v.title || '').replace(/[《》【】！!？?]/g, '').slice(0, 12);
        if (v.comments.length < 8 && !v.comments.some(c => c.name === p.name)) {
          v.comments.push({ name: p.name, id: p.id, job: p.job, city: '拾光城', text: `你这条「${topic}」直接点醒我了！这在拾光城就是现成的商机，我来琢磨干起来！`, matchesIntent: false, t: w.t });
        }
        p.survivalPlan = `受${v.authorName}启发，顺着「${topic}」做生意`;
        p.memory?.push({ t: w.t, kind: '商机', msg: `刷到 ${v.authorName} 的视频《${v.title}》突然发现商机，决定顺势创业/招募合伙人！` });
        if (city && p.cash >= 185 && chance(0.45)) {
          const opened = city.build(p, 3 + rand(4));
          if (opened) {
            const msg = `💡 商机落地：${p.name} 刷到 ${v.authorName} 的《${topic}》灵光一闪，立刻出资在拾光城开了新店！`;
            v.outcomes.unshift(msg);
            log('经济', msg, p, author, p.inside ?? p.at);
          }
        } else if (!w.network?.outage) {
          publishVideo(w, {
            authorId: p.id, authorName: p.name, authorJob: p.job, city: '拾光城',
            title: `【寻合伙人】受${v.authorName}启发！看中「${topic}」商机一起干吗`,
            caption: `刚才刷到 ${v.authorName} 聊起「${topic}」突然开窍了！城里这块需求很旺，我先出启动金，诚招有眼光的朋友合伙把店开起来！`,
            tag: '商机招募', intent: 'recruit', placeId: p.inside ?? p.at,
          }, log);
          log('短视频', `💡 灵感变商机：${p.name} 受 ${v.authorName} 视频启发，立即发布合伙招募视频寻找创业搭档！`, p, author, p.inside ?? p.at);
        }
      }

      if (interested && chance(v.isHot ? 0.3 : 0.14)) {
        const friendIds = Object.keys(p.rel || {}).map(Number).filter(fid => P[fid] && !P[fid].dead && P[fid].age >= 12 && ((p.rel[fid]?.like || 0) >= 8 || p.partner === fid));
        const fid = friendIds.length ? pick(friendIds) : null;
        if (fid != null) {
          const fr = P[fid];
          v.shares += 1;
          v.sharedTo.unshift(`${p.name}→${fr.name}`);
          if (v.sharedTo.length > 6) v.sharedTo.length = 6;
          fr.sharedVideo = { id: v.id, title: v.title, authorName: v.authorName, city: v.city, fromName: p.name, t: w.t };
          fr.memory ??= [];
          fr.memory.push({ t: w.t, kind: '短视频', msg: `${p.name} 转发给我一条短视频《${v.title}》（作者：${v.authorName}）` });
          if (fr.memory.length > 60) fr.memory.shift();
        }
      }

      v.hotScore = v.views + v.likes * 3 + v.favorites * 4 + v.shares * 6 + v.comments.length * 4;
      // 街头曝光舆情闭环：曝光程度越高，对被曝光当事人的正向/负向真实影响越大！
      if (v.subjectId != null && v.exposureTone && P[v.subjectId] && !P[v.subjectId].dead) {
        const subj = P[v.subjectId];
        const tierNow = v.hotScore >= 55 ? 3 : v.hotScore >= 30 ? 2 : v.hotScore >= 14 ? 1 : 0;
        if (tierNow > (v.exposureLevel || 0)) {
          v.exposureLevel = tierNow;
          ensureCreatorProfile(subj);
          if (v.exposureTone === 'positive') {
            const aid = 18 * tierNow + rand(15);
            subj.cash = (subj.cash || 0) + aid;
            subj.mood = Math.min(100, (subj.mood || 70) + 10 * tierNow);
            if (!subj.followers.includes(p.id) && p.id !== subj.id) follow(p, subj);
            const [rS, rV] = ensureRel(subj, p);
            rV.like = Math.min(100, rV.like + 8 * tierNow);
            rV.trust = Math.min(100, rV.trust + 10 * tierNow);
            const myShop = (w.plots || []).find(l => l.owner === subj.id && !l.closed && l.kind >= 3);
            if (myShop) { myShop.rating = Math.min(98, (myShop.rating || 76) + 4 * tierNow); myShop.hotBuzz = (myShop.hotBuzz || 0) + 3 * tierNow; }
            const msg = `✨ 正向高曝光（Lv.${tierNow}）：${subj.name} 因《${v.title.slice(0, 14)}》获全城点赞与热心慰问 ¥${aid}，好感与人气大涨！`;
            v.outcomes.unshift(msg);
            log('短视频', `📢 ${msg}`, subj, author, v.placeId);
          } else if (v.exposureTone === 'negative') {
            subj.mood = Math.max(5, (subj.mood || 60) - 12 * tierNow);
            subj.moral = Math.max(0, (subj.moral ?? 60) - 4 * tierNow);
            const dropN = Math.min(subj.followers.length, tierNow);
            for (let k = 0; k < dropN; k++) subj.followers.pop();
            const [rS, rV] = ensureRel(subj, p);
            rV.trust = Math.max(-80, rV.trust - 12 * tierNow);
            const myShop = (w.plots || []).find(l => l.owner === subj.id && !l.closed && l.kind >= 3);
            if (myShop) { myShop.rating = Math.max(20, (myShop.rating || 76) - 6 * tierNow); myShop.complaints?.unshift('因网络负向曝光口碑受挫'); }
            const wt = (w.wanted || []).find(x => x.id === subj.id && x.active);
            const tipMsg = wt ? '，热心网友已锁定行踪加速警方缉捕' : '';
            const msg = `⚡ 负向高曝光（Lv.${tierNow}）：${subj.name} 因《${v.title.slice(0, 14)}》遭全城舆论谴责，信任暴跌${dropN ? `、掉粉 ${dropN}` : ''}${tipMsg}！`;
            v.outcomes.unshift(msg);
            log('短视频', `🚨 ${msg}`, subj, author, v.placeId);
          }
          if (v.outcomes.length > 5) v.outcomes.length = 5;
        }
      }
      if (!v.isHot && !v.throttled && (v.hotScore >= 46 || v.likes >= 6)) {
        v.isHot = true;
        log('短视频', `🔥 全城爆款短视频！${v.authorName}（${v.authorFollowers}粉）发布的《${v.title}》登上热门（${v.views}播 / ${v.likes}赞）！`, author, null, v.placeId);
      }
    }
  }

  // 生意红火的老板发招工视频 / 有想法的居民发合伙招募视频
  function publishRecruitVideo() {
    if (w.network?.outage) return;
    const S = w.shops || [];
    const hiring = [];
    for (const [sid, shop] of S.entries()) {
      if (!shop || shop.boss == null || shop.cash < 80 || sid === 53 || sid === 54) continue;
      const boss = P[shop.boss];
      if (!boss || boss.dead || (boss.prison?.until > w.t)) continue;
      const staffN = P.filter(x => !x.dead && x.site === sid).length;
      if (staffN < 3) hiring.push([sid, shop, boss]);
    }
    if (hiring.length && chance(0.65)) {
      const [sid, , boss] = pick(hiring);
      const bName = B[sid]?.name || '小店';
      if (w.videos.slice(0, 10).some(v => v.intent === 'recruit' && v.shopId === sid)) return;
      publishVideo(w, {
        authorId: boss.id, authorName: boss.name, authorJob: boss.job, city: '拾光城',
        title: `【诚聘帮手】「${bName}」生意太忙急招人，待遇稳当速来！`,
        caption: `店里最近客流涨得快实在忙不过来，招踏实肯干的街坊来「${bName}」一起干，工资准时还有绩效，评论区直接留言！`,
        tag: '招工求职', intent: 'recruit', placeId: sid, shopId: sid,
      }, log);
      log('短视频', `📢 招工招募：${boss.name} 发布短视频为「${bName}」公开招人！`, boss, null, sid);
    }
  }

  function tick() {
    const t = w.t;
    if (t % 12 === 1) refreshPlatformTrends(w);
    if (t % 6 === 2) captureWorldEvents();
    if (t % 30 === 15) shopTurnaroundAndCompete();
    if (t % 48 === 18) publishRecruitVideo();
    if (t % 24 === 10 || w.videos.length < 5) publishLifeVlog();
    if (t % 6 === 4) { watchAndShare(); flushCommentBatches(); }
    else if (t % 3 === 1) flushCommentBatches();
    if (t % 20 === 5) progressOnlineRomances();
    if (t % 1440 === 960) payCreatorIncentives();
  }

  return { tick, refreshPlatformTrends, purchaseVideoBoost };
}
