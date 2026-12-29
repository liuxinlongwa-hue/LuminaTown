
const pick = a => a[Math.floor(Math.random() * a.length)];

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

const TOPIC_BUCKETS = [
  ['饮食琐事', /饿|便当|面包|热饭|热菜|先吃|吃饱|早餐|晚饭|食堂|下厨|做饭/],
  ['疲劳休息', /太累|发软|硬撑|腿沉|歇一会|休息|熬夜|困|没劲/],
  ['商业合作', /合作|推广|商单|探店|投流|欢迎.*来|回馈|正常营业/],
  ['治安事件', /嫌疑|失窃|偷窃|报警|曝光|通缉|抓现行|判刑/],
  ['情感家庭', /约会|恋爱|心动|伴侣|分手|离婚|相亲|家人|孩子/],
  ['医疗健康', /医院|挂号|看病|生病|受伤|康复|医生|发烧|头晕/],
  ['工作手艺', /上班|加班|项目|手艺|维修|编程|创作|订单|顾客|店里|账本/],
  ['休闲运动', /公园|散步|跑步|健身|电竞|钓鱼|电影|音乐|读书|图书馆|骑行/],
];
function normalizeText(s){return String(s||'').toLowerCase().replace(/[\s，。、！？：；,.!?:;（）()【】\[\]“”"'《》—\-…]/g,'')}
function bigramSet(s){const chars=[...normalizeText(s)],out=new Set();for(let i=0;i+1<chars.length;i++)out.add(chars[i]+chars[i+1]);return out}
function similarText(a,b){
  const na=normalizeText(a),nb=normalizeText(b);if(!na||!nb)return false;if(na===nb)return true;
  const A=bigramSet(a),B=bigramSet(b);if(!A.size||!B.size)return false;
  let hit=0;for(const x of A)if(B.has(x))hit++;
  return 2*hit/(A.size+B.size)>=(Math.min(na.length,nb.length)<=8?.72:.76);
}
function topicBuckets(text){return TOPIC_BUCKETS.filter(([,re])=>re.test(String(text||''))).map(([k])=>k)}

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
  if (w.videos.some(v => v.source !== 'deepseek')) {
    w.legacyVideos = [...(w.legacyVideos || []), ...w.videos.filter(v => v.source !== 'deepseek')];
    w.videos = w.videos.filter(v => v.source === 'deepseek');
  }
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
  w.videoPlatform.blockedDrafts ??= [];
  w.videoPlatform.saturatedTopics ??= [];
  w.onlineRomances ??= [];
  w._vidSeq ??= w.videos.length + 1;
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
    const isSat = item.count >= 3 && ratio >= 0.26;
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
  const topicCounts=new Map();
  for(const v of recent.filter(v=>(w.t-(v.t||0))<=1440))for(const key of topicBuckets(`${v.title||''} ${v.caption||''}`))topicCounts.set(key,(topicCounts.get(key)||0)+1);
  vp.saturatedTopics=[...topicCounts].filter(([,count])=>count>=2).map(([topic])=>topic);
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
  }
}

// 购买政府平台商业化投流包（真金白银划入市政财政 S[53]）
export function purchaseVideoBoost(w, v, payer, amount, target = 'all', log = null, payerName=payer?.name) {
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
  if(payer.id!=null){
    ensureCreatorProfile(payer);
    payer.creatorStats.adSpent += cost;
  }
  if (log) {
    log('政务', `📣 平台商业投流：${payerName||'商户'} 支付 ¥${cost}（定向：${v.boostTargetLabel}，加权曝光 +${extraViews}）`, payer.id!=null?payer:null, null, v.placeId ?? 53);
  }
  return true;
}

export function publishVideo(w, {
  authorId = null, authorName, authorJob = '', city = '拾光城',
  title, caption, tag = '生活切片', intent = 'life', placeId = null,
  shopId = null, sponsorShopId = null, boostBudget = 0, boostTarget = 'all',
  subjectId = null, exposureTone = null, eventId = null,
}, log = null) {
  ensureVideos(w);
  const cleanTitle=String(title||'').trim(),cleanCaption=String(caption||'').trim();
  if(!cleanTitle||!cleanCaption)return null;
  const recent=w.videos.filter(v=>w.t-(v.t||0)<=3*1440).slice(0,30);
  const buckets=topicBuckets(cleanTitle+' '+cleanCaption);
  let blocked=null;
  if(recent.some(v=>similarText(cleanTitle,v.title)||similarText(cleanCaption,v.caption)))blocked='标题或正文与近期帖子过于相似';
  else if(!eventId&&buckets.some(k=>recent.filter(v=>w.t-(v.t||0)<=1440&&topicBuckets(`${v.title||''} ${v.caption||''}`).includes(k)).length>=2))blocked='同一题材近24小时已发布2条，自动拦截重复内容';
  if(blocked){
    w.videoPlatform.blockedDrafts.push({t:w.t,title:cleanTitle.slice(0,40),reason:blocked});
    if(w.videoPlatform.blockedDrafts.length>8)w.videoPlatform.blockedDrafts.splice(0,w.videoPlatform.blockedDrafts.length-8);
    return null;
  }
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
    title: cleanTitle.slice(0, 40),
    caption: cleanCaption.slice(0, 110),
    tag,
    intent: (/突然.*变|严重不符|天气预报|反常|异常|起死回生|神秘|虚拟|真人|上帝|世界真相|怪事|抓现行|头奖/.test(`${title} ${caption}`) && !['business', 'recruit', 'sponsored', 'rescue', 'compete'].includes(intent)) ? 'mystery' : intent,
    intentLabel: INTENT_LABELS[intent] || '生活记录',
    placeId,
    shopId,
    sponsorShopId,
    source: 'deepseek',
    views: 0,
    likes: 0,
    favorites: 0,
    shares: 0,
    likedBy: [],
    favedBy: [],
    sharedTo: [],
    comments: [],
    outcomes: [],
    hotScore: 0,
    isHot: false,
    throttled: false,
    recScore: 0,
    recommended: 0,
    viewedBy: [],
    boostBudget: 0,
    boostLeft: 0,
    boostTarget: 'all',
    boostTargetLabel: '全城通用',
    directRevenue: 0,
    subjectId,
    eventId,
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

const leads = new WeakMap();

// 城市事件只进入选题队列，发布与互动统一由 DeepSeek 返回。
export function suggestVideo(w, topic) {
  const queue = leads.get(w);
  if (!queue || queue.some(item => item.title === topic.title)) return;
  queue.push(topic);
  if (queue.length > 12) queue.shift();
}

export function addPostComment(w, v, p, text, log) {
  if (!v || !p || p.dead || p.prison?.until > w.t || p.id === v.authorId ||
      typeof text !== 'string' || !text.trim() || v.comments.some(c => c.id === p.id)) return false;
  const body = text.trim().slice(0, 80);
  const recentComments=w.videos.flatMap(x=>(x.comments||[]).filter(c=>w.t-(c.t||0)<=2880));
  if(recentComments.some(c=>similarText(body,c.text)))return false;
  v.comments.push({id:p.id,name:p.name,job:p.job,text:body,ai:true,t:w.t});
  log('短视频', p.name + ' 评论了《' + v.title + '》', p, null, v.placeId);
  return true;
}

function follow(a,b){
  if (!a.following.includes(b.id)) a.following.push(b.id);
  if (!b.followers.includes(a.id)) b.followers.push(a.id);
}
function scheduleOnlineMeeting(w,a,b,schedule,log){
  const ar=a.rel[b.id], br=b.rel[a.id];
  if(a.age<18||b.age<18||!ar?.meetIntent||!br?.meetIntent||!a.following.includes(b.id)||!b.following.includes(a.id)||
     ar.onlineMeeting||br.onlineMeeting||ar.lastChat||br.lastChat)return;
  const time=schedule?.onlineMeeting(a,b);
  if(time){
    ar.onlineMeeting=br.onlineMeeting=time;
    log('情感',a.name+' 与 '+b.name+' 在线上互相认识，约好到广场见面。',a,b,11);
  }
}
function connectThroughPost(w,viewer,author,v,row,log,schedule){
  if(!viewer||!author||author.dead||viewer.id===author.id)return;
  ensureCreatorProfile(viewer);ensureCreatorProfile(author);
  const romantic=v.intent==='romance'&&row.romanceIntent===true&&viewer.age>=18&&author.age>=18;
  const followIntent=row.follow===true||romantic||row.useful===true||row.wantMore===true||row.meetIntent===true;
  if(followIntent)follow(viewer,author);
  const interacted=row.like===true||row.favorite===true||row.share===true||typeof row.comment==='string'&&row.comment.trim();
  if(!followIntent&&!interacted)return;
  const vr=viewer.rel[author.id]??={like:0,trust:0,love:0,talks:0};
  const ar=author.rel[viewer.id]??={like:0,trust:0,love:0,talks:0};
  vr.contact??=w.t;ar.contact??=w.t;
  if(!v.viewedBy.includes(viewer.id)){
    vr.like=Math.min(100,vr.like+(row.like===true?3:1));
    if(row.comment)vr.trust=Math.min(100,vr.trust+1);
  }
  if(row.meetIntent===true||romantic)vr.meetIntent=true;
  if(romantic){
    viewer.onlineCrush=author.id;
    w.onlineRomances??=[];
    if(!w.onlineRomances.some(x=>x.a===viewer.id&&x.b===author.id)){
      w.onlineRomances.push({a:viewer.id,b:author.id,t:w.t,source:v.id});
      if(author.onlineCrush===viewer.id&&author.following.includes(viewer.id)){
        vr.love=Math.min(100,vr.love+8);ar.love=Math.min(100,ar.love+8);
        log('情感',viewer.name+' 与 '+author.name+' 在线上互相心动。',viewer,author,viewer.inside??viewer.at);
      }
    }
  }
  scheduleOnlineMeeting(w,viewer,author,schedule,log);
}

export function videoSystem(w, log, {ask,observe,schedule}) {
  ensureVideos(w);
  const queue = [];
  leads.set(w, queue);
  let pending = false, nextAt, lastPostAt;
  function tick() {
    const aiPosts=!!ask?.posts&&ask.postsEnabled?.()!==false
    if(!aiPosts&&queue.length&&w.t%24===6&&!w.network?.outage){
      const index=queue.findIndex(topic=>topic.eventId);
      if(index>=0){
        const topic=queue.splice(index,1)[0];
        const published=publishVideo(w,topic,log);
        const event=observe?.eventById.get(topic.eventId);
        if(published&&event)observe.record(event,w.people[topic.authorId],'公开发布现场记录');
      }
    }
    const interval=Math.max(24,Math.round(Number(w.aiPostIntervalMinutes??72)||72))
    const routineDue=nextAt==null?(w.videos.length===0||w.t%interval===6):w.t>=nextAt
    const eventReady=(lastPostAt==null||w.t>=lastPostAt+24)&&(w.videos.length===0||w.t%24===6)
    const eventTopic=eventReady?queue.find(topic=>topic.eventId):undefined
    if (pending || w.speed>5 || w.network?.outage || !aiPosts || !(eventTopic||routineDue)) return;
    const topic=eventTopic||queue.find(topic=>!topic.eventId)
    const candidates = w.people.filter(p => !p.dead && !(p.prison?.until > w.t) &&
      !p.emergency && p.age >= 13 && !['睡觉','午睡'].includes(p.action));
    if (!candidates.length) return;
    const start = Math.floor(w.t / 24) * 6 % candidates.length;
    const viewers = [...candidates.slice(start), ...candidates.slice(0,start)].slice(0,6);
    const author = topic?.authorId == null ? null : candidates.find(p => p.id === topic.authorId);
    if (author && !viewers.includes(author)) viewers.unshift(author);
    const posts = w.videos.slice(0,10);
    const boost=(AD_TIERS[w.videoPlatform.adTier]||AD_TIERS.affordable).basic, fee=20;
    const shopId=[0,3,45,46,47,49,...(w.plots||[]).filter(l=>l.kind>=3&&l.open&&!l.closed).map(l=>l.id)]
      .find(id=>w.shops[id]?.cash>=boost+fee+90&&
        !w.videos.some(v=>v.sponsorShopId===id&&w.t-v.t<1440));
    const shop=w.shops[shopId], owner=shop?.boss;
    const creators=viewers.filter(p=>p.age>=18&&p.id!==owner).map(p=>p.id);
    const offer=shop&&creators.length?{shopId,shopName:(w.plots||[]).find(l=>l.id===shopId)?.name||({0:'超市',3:'餐厅',45:'咖啡馆',46:'健身房',47:'旅店',49:'宠物店'})[shopId],fee,boost,creators}:null;
    pending = true;
    const accepted = ask.posts(topic, viewers, posts, result => {
      pending = false;
      if (!result || typeof result !== 'object') return;
      const index=queue.indexOf(topic);if(index>=0)queue.splice(index,1);
      const post = result.post, campaign=result.campaign;
      const writer = viewers.find(p => p.id === post?.authorId && !p.dead && !(p.prison?.until > w.t));
      if (writer && post.intent!=='sponsored' && typeof post.title === 'string' && typeof post.caption === 'string') {
        const shopId = w.plots.find(l => l.owner === writer.id && l.open && !l.closed)?.id;
        const published = publishVideo(w, {
          authorId:writer.id, authorName:writer.name, authorJob:writer.job,
          title:post.title.trim().slice(0,40),caption:post.caption.trim().slice(0,180),
          tag:typeof post.tag === 'string' ? post.tag.trim().slice(0,12) : '生活记录',
          intent:Object.hasOwn(INTENT_LABELS,post.intent) ? post.intent : 'life',
          placeId:writer.inside ?? writer.at, shopId:post.intent === 'business' ? shopId : null,
          boostBudget:Number.isInteger(post.boostBudget)?Math.max(0,Math.min(80,post.boostBudget)):0,
          boostTarget:post.boostTarget,
          eventId:topic?.authorId===writer.id&&post.eventId===topic.eventId?topic.eventId:null,
        },log);
        if(published){
          const event=observe?.eventById.get(published.eventId);
          if(event)observe.record(event,writer,'公开发布现场记录');
          log('短视频',writer.name+' 发布了 AI 帖子《'+published.title+'》',writer,null,published.placeId);
        }
      }
      if(offer&&campaign?.shopId===offer.shopId&&offer.creators.includes(campaign.authorId)&&
        shop.cash>=fee+boost+90&&typeof campaign.title==='string'&&typeof campaign.caption==='string'){
        const creator=w.people[campaign.authorId];
        const lot=(w.plots||[]).find(l=>l.id===offer.shopId);
        const tier=AD_TIERS[w.videoPlatform.adTier]||AD_TIERS.affordable;
        if(creator&&!creator.dead&&!(creator.prison?.until>w.t)&&shop.boss!==creator.id&&
          (offer.shopId<55||lot?.open&&!lot.closed)&&boost>=tier.basic){
          const published=publishVideo(w,{authorId:creator.id,authorName:creator.name,authorJob:creator.job,
            title:campaign.title.trim().slice(0,40),caption:campaign.caption.trim().slice(0,180),tag:'本地合作',
            intent:'sponsored',placeId:offer.shopId,shopId:offer.shopId,sponsorShopId:offer.shopId},log);
          if(published){
            purchaseVideoBoost(w,published,shop,boost,campaign.boostTarget,log,offer.shopName);
            const tax=Math.round(fee*w.videoPlatform.taxRate);
            shop.cash-=fee;
            creator.cash+=fee-tax;
            w.shops[53].cash+=tax;
            w.videoPlatform.taxRevenue+=tax;
            published.sponsorName=offer.shopName;
            published.sponsorFee=fee;
            log('短视频',`${creator.name} 完成「${offer.shopName}」商单，报酬 ¥${fee}，个税 ¥${tax}`,creator,null,offer.shopId);
          }
        }
      }
      if (Array.isArray(result.recommendations)) {
        const recommended = [...new Set(result.recommendations)].filter(id => posts.some(v => v.id === id));
        posts.forEach(v => {
          const rank = recommended.indexOf(v.id);
          v.recScore = rank < 0 ? 0 : 100 - rank;
          v.recommended = w.t;
        });
      }
      for (const row of Array.isArray(result.reactions) ? result.reactions.slice(0,viewers.length) : []) {
        if (!row || !Number.isInteger(row.personId)) continue;
        const p = viewers.find(x => x.id === row.personId && !x.dead && !(x.prison?.until > w.t));
        const v = posts.find(x => x.id === row.postId && w.videos.includes(x));
        if (!p || !v || v.authorId === p.id || row.view !== true) continue;
        const author = v.authorId != null ? w.people?.[v.authorId] : null;
        connectThroughPost(w,p,author,v,row,log,schedule);
        observe?.media(p,v,row.share===true);
        if (!v.viewedBy.includes(p.id)) {
          v.viewedBy.push(p.id);
          v.views++;
          if (v.boostLeft > 0) v.boostLeft--;
        }
        if (row.like === true && !v.likedBy.includes(p.id)) { v.likedBy.push(p.id); v.likes++; }
        if (row.favorite === true && !v.favedBy.includes(p.id)) { v.favedBy.push(p.id); v.favorites++; }
        if (row.share === true && !v.sharedTo.includes(p.name)) { v.sharedTo.push(p.name); v.shares++; }
        addPostComment(w,v,p,row.comment,log);
        v.hotScore = v.likes * 2 + v.favorites * 3 + v.shares * 4 + v.comments.length * 3;
        v.isHot = v.views >= 6 && v.hotScore >= 20;
      }
      for (const row of Array.isArray(result.followBacks) ? result.followBacks : []) {
        if (!Number.isInteger(row?.authorId) || !Number.isInteger(row?.viewerId)) continue;
        const author=w.people[row.authorId],viewer=w.people[row.viewerId];
        if (!author||!viewer||author===viewer||author.dead||viewer.dead||row.follow!==true||!viewer.following?.includes(author.id)) continue;
        ensureCreatorProfile(author);ensureCreatorProfile(viewer);
        follow(author,viewer);
        const ar=author.rel[viewer.id]??={like:0,trust:0,love:0,talks:0};
        const vr=viewer.rel[author.id]??={like:0,trust:0,love:0,talks:0};
        ar.contact??=w.t;vr.contact??=w.t;
        if(row.meetIntent===true&&author.age>=18&&viewer.age>=18)ar.meetIntent=true;
        scheduleOnlineMeeting(w,author,viewer,schedule,log);
      }
      refreshPlatformTrends(w);
    },offer);
    if (accepted === true) {lastPostAt=w.t;nextAt=w.t+interval;}
    else {pending = false;if(!eventTopic)nextAt=w.t+(accepted==='wait'?1:4);}
  }
  return {tick};
}
