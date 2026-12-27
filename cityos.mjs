import { getIndustry, inferIndustryKey, INDUSTRY_CATALOG } from './industries.mjs'
import { affordable, clearFootpath, wallAt } from './public/world.mjs'
import { islandAt, isInWater, nearestRoadInfo } from './public/geography.mjs'

// 拾光镇市政闭环、供应链、热线占线、环卫、科研与政府招标引擎（纯逻辑，零依赖）
const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export const TRADES = [
  { key: 'vehicle_dealer', industryKey: 'vehicle_dealer', title: '拾光综合车行（汽摩电驴与婴儿车）', kind: 4, need: { 木材: 2, 混凝土: 3, 玻璃: 3, 灯具: 2 }, price: 360, next: '全城出行与婴儿车配套' },
  { key: 'food', title: '食品加工厂', kind: 3, need: { 木材: 2, 混凝土: 3, 玻璃: 1, 灯具: 2 }, price: 320, next: '超市配送链' },
  { key: 'wood', title: '木材加工厂', kind: 5, need: { 木材: 2, 混凝土: 2, 玻璃: 1, 灯具: 1 }, price: 280, next: '家具制造坊' },
  { key: 'concrete', title: '混凝土建材厂', kind: 4, need: { 木材: 1, 混凝土: 3, 玻璃: 1, 灯具: 2 }, price: 340, next: '预制构件厂' },
  { key: 'glass', title: '玻璃制造厂', kind: 4, need: { 木材: 1, 混凝土: 2, 玻璃: 2, 灯具: 2 }, price: 330, next: '幕墙装饰公司' },
  { key: 'lamp', title: '照明灯具厂', kind: 4, need: { 木材: 1, 混凝土: 2, 玻璃: 2, 灯具: 1 }, price: 300, next: '家居安装服务' },
  { key: 'tech', title: '电子科技大厦', kind: 4, need: { 木材: 2, 混凝土: 4, 玻璃: 4, 灯具: 3 }, price: 460, next: '网络通信与科研' },
  { key: 'mall', title: '综合商业街', kind: 3, need: { 木材: 3, 混凝土: 3, 玻璃: 3, 灯具: 3 }, price: 420, next: '餐饮与娱乐门店' },
  { key: 'arcade', title: '休闲娱乐城', kind: 3, need: { 木材: 2, 混凝土: 2, 玻璃: 3, 灯具: 4 }, price: 360, next: '夜市与演出' },
  ...['coal_mine','steel_mill','hardware_store','menswear','womenswear','shaxian','hulatang','beef_soup','barbecue'].map(key=>{
    const ind=getIndustry(key);
    return {key,industryKey:key,title:key==='coal_mine'?'拾光煤矿':ind.label,kind:ind.baseKind,price:360,
      next:ind.product,need:{木材:2,混凝土:3,玻璃:2,灯具:2}};
  })
];

export const TECH_TREE = [
  { key: 'grid', name: '节能电网', desc: '降低停电概率并加快抢修', goal: 100 },
  { key: 'fiber', name: '千兆光纤', desc: '提升全镇网络带宽 +50M', goal: 100 },
  { key: 'prefab', name: '预制建材', desc: '加快在建工地施工速度 +25%', goal: 100 },
  { key: 'recycle', name: '环保回收', desc: '垃圾站废料转化为市政收入', goal: 100 },
];

export function ensureCityOS(w) {
  w.sanitation ??= {
    bins: [0, 1, 3, 7, 9, 11, 45, 48, 53],
    litter: [],
    cartLoad: 0,
    stationStock: 0,
    recycled: 0,
    truckActive: false,
    nextId: 1,
  };
  w.grid ??= {
    zones: { core: true, west: true, east: true },
    outage: null,
    stability: 92,
  };
  w.network ??= {
    bandwidth: 20,
    used: 4,
    outage: false,
    congested: false,
    onlineGamers: 0,
    videoTraffic: 0,
    bottleneckHits: 0,
    upgrades: 0,
    stability: 90,
  };
  w.network.videoTraffic ??= 0;
  w.network.bottleneckHits ??= 0;
  w.network.upgrades ??= 0;
  w.network.congested ??= false;
  w.hotlines ??= {
    power: { name: '电力局热线', lines: 2, active: [], queue: [], handled: 0, busyHits: 0 },
    net: { name: '网络公司热线', lines: 1, active: [], queue: [], handled: 0, busyHits: 0 },
    gov: { name: '政务大厅热线', lines: 2, active: [], queue: [], handled: 0, busyHits: 0 },
    repair: { name: '水电维修中心', lines: 1, active: [], queue: [], handled: 0, busyHits: 0 },
  };
  w.materials ??= { 木材: 24, 混凝土: 20, 玻璃: 14, 灯具: 16 };
  w.research ??= {
    focus: 'grid',
    progress: { grid: 18, fiber: 10, prefab: 6, recycle: 12 },
    unlocked: [],
  };
  w.tenders ??= [];
  w.marketStalls ??= [];
  w.marketBoss ??= null;
  w.parcels ??= [];
  w.onlineShops ??= [];
  w.expressHQ ??= { name: '拾光速递总部', site: 0, feeRate: 4, revenue: 0, delivered: 0 };
  w.tokenSaved ??= 0;
  w.repairs ??= [];
  return w;
}

export function cityOS(w, log, buildings, feel, relation, onAward) {
  ensureCityOS(w);
  const P = w.people;

  // 1) 拨打部门热线：有限席位，占线排队
  function callHotline(deptKey, p, topic) {
    const h = w.hotlines[deptKey];
    if (!h || !p || p.dead) return false;
    if (h.active.some(c => c.id === p.id) || h.queue.some(c => c.id === p.id)) return true;
    const entry = { id: p.id, name: p.name, topic, t: w.t, until: w.t + 10 + rand(8) };
    if (h.active.length < h.lines) {
      h.active.push(entry);
      h.handled += 1;
      w.tokenSaved += 1;
      if (deptKey === 'power' && w.grid.outage) w.repairs.push({ kind: 'power', target: w.grid.outage.zone, caller: p.id, readyAt: w.t + 35 + rand(25) });
      if (deptKey === 'net' && w.network.outage) w.repairs.push({ kind: 'net', target: 'core', caller: p.id, readyAt: w.t + 30 + rand(20) });
      if (deptKey === 'repair' && p.lampBroken) w.repairs.push({ kind: 'lamp', target: p.id, caller: p.id, readyAt: w.t + 25 + rand(20) });
      log('政务', `${p.name} 拨通了${h.name}，反映「${topic}」。`, p, null, 53);
      return true;
    }
    h.busyHits += 1;
    if (h.queue.length < 6) h.queue.push(entry);
    feel?.(p, '焦虑', 8);
    w.tokenSaved += 1;
    log('政务', `${p.name} 拨打${h.name}遇到占线，已排队等待（前有 ${h.queue.length} 人）。`, p, null, 53);
    return false;
  }

  // 2) 随手丢垃圾 / 投进垃圾桶
  function disposeTrash(p, kind = '包装袋') {
    const s = w.sanitation;
    if (!p || p.dead || p.inside != null) return;
    const tidy = ['勤奋', '敏锐', '热心', '随和'].includes(p.trait);
    const nearBin = s.bins.includes(p.at);
    if (nearBin || (tidy && Math.random() < 0.85)) {
      s.stationStock = Math.min(200, s.stationStock + 1);
      w.tokenSaved += 1;
      return;
    }
    if (s.litter.length >= 28) return;
    s.litter.push({ id: s.nextId++, x: p.x + rand(12) - 6, y: p.y + rand(8) - 4, at: p.at, kind, t: w.t });
    w.tokenSaved += 1;
  }

  // 3) 建材自动补齐与施工进度推进
  function tickConstruction() {
    const prefabBoost = w.research.unlocked.includes('prefab') ? 1.25 : 1;
    for (const plot of w.plots || []) {
      if (plot.open || plot.kind < 0 || (plot.approval ?? 0) > w.t) continue;
      if (!plot.need) {
        plot.need = { 木材: 2, 混凝土: 3, 玻璃: 1, 灯具: 2 };
        plot.delivered = { 木材: 0, 混凝土: 0, 玻璃: 0, 灯具: 0 };
        plot.progress = plot.progress || 0;
        plot.state = '开垦清场';
      }
      plot.delivered ??= {};
      // 阶段 1：开垦清场（0–20%），砍树清障并反哺可用木材
      if ((plot.progress || 0) < 20) {
        plot.state = '开垦清场';
        plot.progress = Math.min(20, (plot.progress || 0) + 10);
        w.materials.木材 = (w.materials.木材 || 0) + 1;
        log('建设', `${plot.name || '在建工地'} 正在开垦清场并砍伐场地树木（产出木材 +1）。`, null, null, plot.id);
        continue;
      }
      // 阶段 2：平整打地基（20–40%）
      if ((plot.progress || 0) < 40) {
        plot.state = '平整打地基';
        plot.progress = Math.min(40, (plot.progress || 0) + 10);
        log('建设', `${plot.name || '在建工地'} 正在平整土地并浇筑地基（${plot.progress}%）。`, null, null, plot.id);
        continue;
      }
      let missing = false;
      for (const [mat, qty] of Object.entries(plot.need)) {
        const have = plot.delivered[mat] || 0;
        if (have >= qty) continue;
        if (!(w.materials[mat] > 0)) {
          const price = ({木材:8,混凝土:12,玻璃:10,灯具:8})[mat];
          const supplier = w.shops.find(sh=>sh.stock?.[mat]>0);
          const budget = plot.contractReserve ?? w.shops[53].cash;
          if (!price || budget < price) { missing=true; continue; }
          if (plot.contractReserve != null) plot.contractReserve -= price;
          else w.shops[53].cash -= price;
          if (supplier) { supplier.stock[mat]--; supplier.cash+=price; }
          else w.materialImports = (w.materialImports||0) + price;
          log('交易', `${plot.name} 采购 1 份${mat}，支付 ¥${price}`, P[plot.owner], null, plot.id);
        } else {
          w.materials[mat]--;
        }
        plot.delivered[mat] = have + 1;
        if (plot.delivered[mat] < qty) missing = true;
        log('建设', `${plot.name} 收到${mat}（${plot.delivered[mat]}/${qty}）`, null, null, plot.id);
      }
      if (missing) { plot.state = '备料'; continue; }
      plot.state = '主体施工';
      plot.progress = Math.min(100, (plot.progress || 0) + Math.round(18 * prefabBoost));
      if (plot.progress < 100) continue;
      plot.state = '竣工';
      plot.ready = w.t;
      plot.open = true;
      const owner = P[plot.owner];
      const tender = w.tenders.find(td=>td.plotId===plot.id);
      if (tender) { tender.status='已竣工';tender.completedAt=w.t; }
      if (plot.contractReserve) {
        if(plot.kind>=3){
          const seed=Math.min(100,plot.contractReserve);
          w.shops[plot.id].cash+=seed;
          plot.contractReserve-=seed;
        }
        if (owner&&!owner.dead) owner.cash+=plot.contractReserve;
        else w.shops[53].cash+=plot.contractReserve;
        plot.contractReserve=0;
      }
      if (plot.kind<3) {
        w.owners[plot.id]=owner&&!owner.dead?owner.id:null;
        if (owner&&!owner.dead&&owner.home==null) owner.home=plot.id;
      }
      log('建设', `${plot.name} 竣工${plot.kind<3?'交付':'开业'}`, owner, null, plot.id);
    }
  }

  function award(tender) {
    if (tender.status!=='招标中'||w.shops[53].cash<tender.budget) return null;
    const eligible = P.filter(p=>!p.dead&&p.age>=18&&!p.prison&&!p.emergency&&!p.duty&&
      !/市长|警察|民警|法官|审批员|监察员/.test(p.job||'')&&
      !w.plots.some(l=>l.owner===p.id&&!l.open));
    eligible.sort((a,b)=>{
      const score=p=>(p.skills?.机械||0)+(p.values?.进取||0)+(/工匠|维修工/.test(p.job)?18:0)+(tender.kind<3&&p.home==null?60:0);
      return score(b)-score(a)||a.id-b.id;
    });
    for (const resident of eligible) {
      const plot=onAward?.(resident,tender);
      if (!plot) continue;
      w.shops[53].cash-=tender.budget;
      plot.contractReserve=tender.budget;
      tender.status='已中标';
      tender.winner=resident.id;
      tender.winnerName=resident.name;
      tender.plotId=plot.id;
      const district=w.districts?.find(d=>d.id===tender.districtId);
      if(district)Object.assign(district,{bidding:true,progress:0,plotIds:[plot.id]});
      feel?.(resident,'欣喜',32);
      log('建设', `${resident.name} 中标「${tender.title}」，工程款 ¥${tender.budget} 已预留，工地开始清场。`, resident,null,plot.id);
      return plot;
    }
    return null;
  }

  // AI 可提出已定义的行业和片区建议。实际中标仍由地块、预算和投标资格决定。
  function dailyTender(proposal = null, district = null) {
    const pending=w.tenders.find(td=>td.status==='招标中'&&(!district||td.districtId===district.id));
    if (pending) return award(pending);
    const active=w.tenders.filter(td=>td.status==='已中标').length;
    if (active>=2) return null;
    const live=P.filter(p=>!p.dead);
    const housing=w.plots.filter(l=>l.kind>=0&&l.kind<3&&!l.open).length;
    const needHousing=live.filter(p=>p.age>=18&&p.home==null).length>housing;
    const industry=Object.hasOwn(INDUSTRY_CATALOG,proposal?.industryKey)?getIndustry(proposal.industryKey):null;
    const available=TRADES.filter(tr=>!w.plots.some(l=>!l.closed&&(l.name===tr.title||l.industryKey===(tr.industryKey||inferIndustryKey(tr.title,tr.kind)))));
    const suggestedZone=Number.isInteger(proposal?.zone)&&proposal.zone>=0&&proposal.zone<4?proposal.zone:null;
    const home=proposal?.kind===0||!industry&&needHousing&&w.t%1440!==780;
    const picked=district?{
      key:district.id,title:district.name+'首期住宅',kind:0,price:260,next:'新区首期住宅交付',
      need:{木材:2,混凝土:2,玻璃:1,灯具:1}
    }:home?{
      key:'housing',title:'安居住宅 '+(w.tenders.filter(t=>t.key==='housing').length+1),kind:0,price:260,next:'无房居民安置',
      need:{木材:2,混凝土:2,玻璃:1,灯具:1}
    }:industry?{
      key:industry.key,industryKey:industry.key,title:industry.label,kind:industry.baseKind,price:360,
      next:industry.product||'社区服务',need:{木材:2,混凝土:3,玻璃:2,灯具:2}
    }:pick(available);
    if(!picked||w.tenders.some(t=>t.title===picked.title&&t.status!=='已竣工'))return null;
    const tender={
      id:(w.tenders[0]?.id||0)+1,title:picked.title,key:picked.key,kind:picked.kind,
      industryKey:picked.kind<3?null:picked.industryKey||inferIndustryKey(picked.title,picked.kind),
      zone:district?.island??suggestedZone,districtId:district?.id,need:{...picked.need},budget:picked.price,next:picked.next,status:'招标中',createdAt:w.t
    };
    w.lastAnalysis={t:w.t,source:proposal?'AI 智囊':'市政需求评估',summary:`常住 ${live.length} 人，拟招标「${picked.title}」${proposal?.reason?'。'+String(proposal.reason).slice(0,60):''}`};
    w.tenders.unshift(tender);
    if(w.tenders.length>12)w.tenders=w.tenders.filter((td,i)=>i<12||td.status==='已中标'||td.status==='招标中');
    log('政务', `政务厅发布招标「${tender.title}」，预算 ¥${tender.budget}`, null,null,53);
    award(tender);
    return tender;
  }

  function districtTender(district) {
    if(district.developed||district.plotIds?.length)return null;
    district.bidding=true;
    district.progress=0;
    return dailyTender(null,district);
  }

  // 5) 每分钟推进热线接听、维修工单、带宽与垃圾
  function tick() {
    const t = w.t, m = t % 1440;
    tickMarketStalls();
    if(t%60===0){
      tickConstruction();
      if(m>=360&&m<=1080)marketTender();
      for(const district of w.districts||[]){
        if(district.developed)continue;
        const plots=(district.plotIds||[]).map(id=>w.plots.find(p=>p.id===id)).filter(Boolean);
        if(plots.length){
          district.progress=Math.floor(plots.reduce((sum,p)=>sum+(p.open?100:p.progress||0),0)/plots.length);
          if(plots.every(p=>p.open)){
            district.developed=true;district.bidding=false;
            log('建设', district.name+' 首期住宅竣工交付', null,null,plots[0].id);
          }
        }
      }
      if(m===600&&w.shops[53].cash>=1160){
        const district=w.districts?.find(d=>!d.developed&&!d.plotIds?.length);
        if(district)districtTender(district);
      }
    }
    if(m===540||m===780){
      dailyTender(w.tenderProposal);
      delete w.tenderProposal;
    }

    // 热线席位释放与排队补位
    for (const h of Object.values(w.hotlines)) {
      h.active = h.active.filter(c => c.until > t);
      while (h.active.length < h.lines && h.queue.length > 0) {
        const next = h.queue.shift();
        next.until = t + 10 + rand(6);
        h.active.push(next);
        h.handled += 1;
        w.tokenSaved += 1;
      }
    }

    // 维修工单完成
    const pending = [];
    for (const r of w.repairs) {
      if (t >= r.readyAt) {
        if (r.kind === 'power' && w.grid.outage?.zone === r.target) {
          w.grid.zones[r.target] = true;
          w.grid.outage = null;
          log('政务', `电力维修工已抢修恢复「${r.target}」区域供电。`, P[r.caller], null, 53);
        } else if (r.kind === 'net' && w.network.outage) {
          w.network.outage = false;
          log('政务', `网络维修工已完成线路检修，全镇网络恢复畅通。`, P[r.caller], null, 53);
        } else if (r.kind === 'lamp') {
          const target = P[r.target];
          if (target) { target.lampBroken = false; feel?.(target, '欣喜', 10); }
          log('日常', `维修工上门修好了 ${target?.name || '居民'} 家的灯具。`, target, null, target?.home);
        }
      } else pending.push(r);
    }
    w.repairs = pending;

    // 每 15 分钟：实时统计全城上网带宽（刷短视频 + 发评论 + 线上开黑 + 在家学习/办公）并检测网络瓶颈，国库充足时政府自动拨款扩容 +20M！
    if (t % 15 === 0) {
      const gamers = P.filter(p => !p.dead && p.inside != null && p.action && /打游戏|上网|看视频|学习|备课/.test(p.action)).length;
      const awakeNet = P.filter(p => !p.dead && p.age >= 12 && !(p.prison?.until > t) && !['睡觉', '午睡'].includes(p.action)).length;
      const videoLoad = Math.round(w.network.videoTraffic || 0);
      w.network.videoTraffic = Math.max(0, (w.network.videoTraffic || 0) * 0.45);
      w.network.onlineGamers = gamers + Math.round(videoLoad / 2);
      const baseLoad = Math.round(awakeNet * 0.14);
      const totalUsed = Math.max(2, baseLoad + gamers * 3 + videoLoad + rand(4));
      w.network.used = Math.min(w.network.bandwidth + 16, totalUsed);
      const loadRatio = w.network.used / Math.max(20, w.network.bandwidth);
      w.network.congested = !w.network.outage && loadRatio >= 0.85;
      if (w.network.congested) {
        w.network.bottleneckHits = (w.network.bottleneckHits || 0) + 1;
        if (w.network.bottleneckHits === 2 || (w.network.bottleneckHits > 2 && w.network.bottleneckHits % 6 === 0)) {
          const complainer = pick(P.filter(p => !p.dead && p.age >= 14 && !(p.prison?.until > t) && !['睡觉', '午睡'].includes(p.action))) || P[0];
          if (complainer) {
            complainer.mood = Math.max(0, (complainer.mood || 60) - 2);
            log('网络', `📶 网络瓶颈：全城宽带负载达 ${w.network.used}/${w.network.bandwidth}M，${complainer.name} 刷短视频一直转圈，呼吁市政府扩容宽带！`, complainer, null, 53);
          }
        }
        // 政府检测持续瓶颈且国库充足 → 自动拨款升级宽带 +20M！
        const nextCost = 100 + Math.floor(w.network.bandwidth / 20) * 50;
        const S = w.shops || [];
        if (w.network.bottleneckHits >= 3 && S[53] && S[53].cash >= nextCost + 60) {
          const oldBw = w.network.bandwidth;
          S[53].cash -= nextCost;
          w.network.bandwidth += 20;
          w.network.upgrades = (w.network.upgrades || 0) + 1;
          w.network.bottleneckHits = 0;
          w.network.congested = false;
          log('政务', `📡 宽带基建升级：因全城上网与短视频流量遇瓶颈，市政府拨款 ¥${nextCost} 将全城宽带升级 +20M（${oldBw}M → ${w.network.bandwidth}M），国库余额 ¥${S[53].cash}！`, null, null, 53);
          w.banners ??= []; w.bannerSeq = (w.bannerSeq || 0) + 1;
          w.banners.push({ id: w.bannerSeq, theme: 'gov', title: `📡 市政府宽带基建升级 · ${oldBw}M → ${w.network.bandwidth}M (+20M)`, detail: `财政拨款 ¥${nextCost} 扩容全城通信网络，彻底缓解刷片卡顿！`, t });
          if (w.banners.length > 12) w.banners.shift();
        }
      } else {
        w.network.bottleneckHits = Math.max(0, (w.network.bottleneckHits || 0) - 1);
      }
    }

    // 每小时：随机小概率网络/电力故障、丢垃圾与环卫清理
    if (t % 60 === 0) {
      if (!w.network.outage && (w.network.used > w.network.bandwidth * 1.18 || Math.random() < 0.005)) {
        w.network.outage = true;
        const victim = pick(P.filter(p => !p.dead && p.inside != null)) || P[0];
        log('异常', `网络公司机房过载，全镇出现短暂断网（带宽 ${w.network.used}/${w.network.bandwidth}M）。`, victim, null, 53);
        callHotline('net', victim, '家里断网/延迟高');
      }

      const gridRisk = w.research.unlocked.includes('grid') ? 0.003 : 0.007;
      if (!w.grid.outage && (w.weather === 3 && Math.random() < 0.06 || Math.random() < gridRisk)) {
        const zone = pick(['core', 'west', 'east']);
        w.grid.zones[zone] = false;
        w.grid.outage = { zone, since: t, reason: w.weather === 3 ? '暴雨跳闸' : '设备过载' };
        const victim = P.find(p => !p.dead && p.age >= 18) || P[0];
        log('异常', `电力局通报：「${zone}」区域因${w.grid.outage.reason}停电。`, victim, null, 53);
        callHotline('power', victim, `${zone}区域停电`);
      }

      // 随机小概率居民家灯坏
      const unlucky = P.find(p => !p.dead && p.age >= 18 && p.home != null && !p.lampBroken && Math.random() < 0.002);
      if (unlucky) {
        unlucky.lampBroken = true;
        callHotline('repair', unlucky, '家里灯坏了');
      }

      // 偶发街面垃圾
      const walker = P.find(p => !p.dead && p.inside == null && p.age >= 6 && Math.random() < 0.06);
      if (walker) disposeTrash(walker, pick(['包装袋', '饮料杯', '果皮', '纸屑']));
      tickParcels();

      // 清洁工小车清扫街面 → 垃圾车 → 垃圾站
      const s = w.sanitation;
      if (m >= 420 && m <= 1080 && s.litter.length > 0) {
        const swept = s.litter.splice(0, Math.min(3, s.litter.length));
        s.cartLoad += swept.length;
        w.tokenSaved += swept.length;
        // 派一名空闲成年居民担任当班环卫工在街面推小车清扫
        const cleaner = P.find(p => !p.dead && p.age >= 18 && !p.duty && !p.emergency && !p.mourning && p.inside == null && !p.path);
        if (cleaner) { cleaner.action = '推环卫小车清扫'; cleaner.due = w.t + 15; }
        if (s.cartLoad >= 6) {
          s.truckActive = true;
          s.stationStock += s.cartLoad;
          s.cartLoad = 0;
          log('日常', `环卫清洁工将小车垃圾转运给垃圾车，送往镇郊垃圾站。`, null, null, 11);
        }
      } else {
        s.truckActive = false;
      }
    }

    // 每日：科研推进、建材施工、政府招标、环保回收
    if (t % 1440 === 0) {
      const s = w.sanitation;
      if (s.stationStock >= 10 && w.research.unlocked.includes('recycle')) {
        const gain = Math.min(40, Math.floor(s.stationStock / 2));
        s.recycled += s.stationStock;
        s.stationStock = 0;
        w.shops[53].cash = (w.shops[53].cash || 0) + gain;
        log('生产', `垃圾站通过环保回收转化废料，为市政增加 ¥${gain}。`, null, null, 53);
      } else if (s.stationStock > 80) {
        s.stationStock = Math.max(0, s.stationStock - 25);
      }

      // 科研中心推进
      const r = w.research;
      const tech = TECH_TREE.find(x => x.key === r.focus);
      if (tech && !r.unlocked.includes(tech.key)) {
        r.progress[tech.key] = Math.min(100, (r.progress[tech.key] || 0) + 12 + rand(8));
        if (r.progress[tech.key] >= 100) {
          r.unlocked.push(tech.key);
          if (tech.key === 'fiber') w.network.bandwidth += 50;
          log('成长', `科研中心攻克「${tech.name}」：${tech.desc}！`, null, null, 53);
          const next = TECH_TREE.find(x => !r.unlocked.includes(x.key));
          if (next) r.focus = next.key;
        }
      }

    }
  }

  const stallKinds = {
    meal:{label:'小吃摊',item:'便当',source:3,cost:5,fee:9,places:[11,48]},
    produce:{label:'果蔬摊',item:'蔬菜',source:4,cost:3,fee:5,places:[7,11,48]},
    fortune:{label:'算命摊',fee:6,places:[7,11,48]}
  };
  function roadsideStallPoint(owner) {
    const {pt,dist}=nearestRoadInfo(owner.x,owner.y);
    if(dist<1)return null;
    const dx=(owner.x-pt[0])/dist,dy=(owner.y-pt[1])/dist;
    for(const offset of [0,36,-36,72,-72]){
      const x=pt[0]+dx*61-dy*offset,y=pt[1]+dy*61+dx*offset;
      if([x-10,x+10].some(a=>[y-10,y+10].some(b=>!islandAt(a,b,15)||isInWater(a,b,8)||wallAt(a,b)||nearestRoadInfo(a,b).dist<39)))continue;
      if(w.marketStalls.some(s=>s.ends>w.t&&Math.hypot(x-s.x,y-s.y)<35))continue;
      if(clearFootpath([owner.x,owner.y],[x,y]))return [x,y];
    }
    return null;
  }
  function startStall(owner,kind) {
    const spec=stallKinds[kind],place=owner.at;
    if (!spec||!spec.places.includes(place)||owner.age<18||owner.dead||owner.inside!=null||
        owner.path||owner.duty||owner.emergency||owner.prison||owner.activity||owner.escortRole||
        (owner.stallAgain??0)>w.t||[2,3,7,8].includes(w.weather)) return null;
    const center=buildings[place];
    const [x,y]=[owner.x,owner.y];
    const roadDist=nearestRoadInfo(x,y).dist;
    if (!islandAt(x,y,15)||isInWater(x,y,8)||wallAt(x,y)||roadDist<39||
        (place===7&&Math.hypot(x-center.x,y-center.y)<49)) return null;
    if([x-10,x+10].some(a=>[y-10,y+10].some(b=>wallAt(a,b)||isInWater(a,b,8)||nearestRoadInfo(a,b).dist<39)))return null;
    const active=w.marketStalls.filter(s=>s.ends>w.t);
    if(active.some(s=>s.ownerId===owner.id||Math.hypot(x-s.x,y-s.y)<35)||active.length>=7)return null;
    let stock=null;
    if (spec.item) {
      const sources=kind==='produce'?[4,5,0]:[spec.source];
      const sh=w.shops[sources.find(i=>w.shops[i].stock[spec.item]>0)??spec.source];
      const own=Math.min(4,owner.bag[spec.item]||0);
      const bought=Math.min(4-own,sh.stock[spec.item]||0,Math.floor(owner.cash/spec.cost));
      if (!own&&!bought) return null;
      if (own) owner.bag[spec.item]-=own;
      if (bought) { sh.stock[spec.item]-=bought;sh.cash+=bought*spec.cost;owner.cash-=bought*spec.cost; }
      stock=own+bought;
    }
    w.marketStallSeq=(w.marketStallSeq||0)+1;
    const stall={id:'stall-'+w.marketStallSeq,name:owner.name+'的'+spec.label,kind,ownerId:owner.id,ownerName:owner.name,
      place,x,y,roadside:roadDist<=85,fee:spec.fee,item:spec.item,stock,sales:0,total:0,openedAt:w.t,ends:w.t+80,buyers:[]};
    w.marketStalls.push(stall);
    owner.due=stall.ends;owner.hold=Math.max(owner.hold||0,stall.ends);
    owner.stallAgain=w.t+360;
    owner.action='摆摊 · '+spec.label;
    log('经营', owner.name+' 在'+center.name+'支起'+spec.label,owner,null,place);
    return stall;
  }
  function marketTender() {
    const suitable=P.filter(p=>!p.dead&&p.age>=18&&p.inside==null&&!p.path&&!p.activity&&p.due<=w.t&&
      !(p.hold>w.t)&&!(p.chat>w.t)&&!p.emergency&&[7,11,48].includes(p.at));
    for(const p of suitable){
      const kind=p.age>=46&&(p.interests?.阅读||0)>=2&&Math.random()<.4?'fortune':p.at===7?'produce':pick(['meal','produce']);
      if(startStall(p,kind))return;
    }
  }
  function findStalls(p) {
    return w.marketStalls.filter(s=>s.ends>w.t&&s.ownerId!==p.id&&s.stock!==0&&
      !s.buyers?.includes(p.id)&&((s.kind==='meal'||s.kind==='produce')&&p.food<46?p.cash>=s.fee:affordable(p,s.fee)));
  }
  function buyStall(p,id) {
    const stall=findStalls(p).find(s=>s.id===id);
    if(!stall||p.at!==stall.place||p.inside!=null||Math.hypot(p.x-stall.x,p.y-stall.y)>96||
      !clearFootpath([p.x,p.y],[stall.x,stall.y]))return false;
    const owner=P[stall.ownerId];
    if(!owner||owner.dead||owner.emergency||owner.path||owner.inside!=null)return false;
    p.cash-=stall.fee;owner.cash+=stall.fee;stall.sales++;stall.total+=stall.fee;(stall.buyers??=[]).push(p.id);
    const item=stall.item;
    if(item){
      stall.stock--;
      p.food=clamp(p.food+(item==='便当'?30:18));
      p.action='在摊位吃'+item;
    }else{
      p.mood=clamp((p.mood||60)+4);
      p.action='听摊主讲解签文';
    }
    p.due=w.t+15;
    log('交易', p.name+' 在'+stall.name+(item?'购买'+item:'听签')+'，支付 ¥'+stall.fee,p,owner,stall.place);
    return true;
  }
  function tickMarketStalls() {
    for (const stall of w.marketStalls) {
      if (!stall.ends || stall.closedAt) continue;
      const owner=P[stall.ownerId];
      if (w.t<stall.ends&&stall.stock!==0&&![2,3,7,8].includes(w.weather)&&owner&&!owner.dead&&!owner.emergency&&
          !owner.path&&owner.inside==null&&Math.hypot(owner.x-stall.x,owner.y-stall.y)<24) continue;
      stall.closedAt=w.t;stall.ends=Math.min(w.t,stall.ends);
      if(owner&&!owner.dead&&stall.item&&stall.stock>0)owner.bag[stall.item]=(owner.bag[stall.item]||0)+stall.stock;
      if(owner&&!owner.dead&&owner.action?.startsWith('摆摊 ·')){
        owner.hold=w.t;owner.due=w.t;owner.action='收摊';
      }
      stall.stock=0;
      log('经营', stall.name+' 收摊，成交 '+stall.sales+' 笔，实收 ¥'+stall.total,owner,null,stall.place);
    }
    if(w.marketStalls.length>40)w.marketStalls=w.marketStalls.filter((s,i,a)=>i>=a.length-40||s.ends>w.t);
  }

  // 网购平台与快递驿站闭环：下单扣款 → 运输中 → 抵达快递站 → 居民取件并启用（轮椅/自行车/雨伞/生活用品）
  const ONLINE_CATALOG = [
    { item: '折叠雨伞', price: 18, effect: 'umbrella' },
    { item: '通勤自行车', price: 120, effect: 'bike' },
    { item: '电动轮椅', price: 180, effect: 'wheelchair' },
    { item: '蓝牙耳机', price: 65, effect: 'mood' },
    { item: '保暖外套', price: 88, effect: 'mood' },
    { item: '营养礼盒', price: 42, effect: 'health' },
  ];
  function ensureOnlineShops() {
    if (w.onlineShops.length) return;
    const sellers = P.filter(p => !p.dead && p.age >= 18).slice(0, 3);
    const templates = [
      { suffix: '百货旗舰店', items: [{ item: '折叠雨伞', price: 18, effect: 'umbrella', stock: 12 }, { item: '保暖外套', price: 88, effect: 'mood', stock: 8 }] },
      { suffix: '出行装备店', items: [{ item: '通勤自行车', price: 120, effect: 'bike', stock: 6 }, { item: '电动轮椅', price: 180, effect: 'wheelchair', stock: 4 }] },
      { suffix: '数码生活馆', items: [{ item: '蓝牙耳机', price: 65, effect: 'mood', stock: 10 }, { item: '营养礼盒', price: 42, effect: 'health', stock: 10 }] },
    ];
    sellers.forEach((s, i) => {
      const tpl = templates[i % templates.length];
      w.onlineShops.push({ id: 'shop-' + (i + 1), name: s.name + tpl.suffix, ownerId: s.id, ownerName: s.name, revenue: 0, items: tpl.items });
    });
  }
  function orderOnline(p, itemName) {
    if (!p || p.dead) return null;
    ensureOnlineShops();
    let shop = null, spec = null;
    for (const sh of w.onlineShops) {
      const hit = sh.items.find(x => (!itemName || x.item === itemName) && x.stock > 0);
      if (hit) { shop = sh; spec = hit; break; }
    }
    if (!spec) { spec = ONLINE_CATALOG.find(x => x.item === itemName) || pick(ONLINE_CATALOG); }
    const shipFee = w.expressHQ.feeRate || 4;
    if (p.cash < spec.price + shipFee) return null;
    p.cash -= spec.price + shipFee;
    w.expressHQ.revenue += shipFee;
    if (shop) {
      spec.stock = Math.max(0, spec.stock - 1);
      shop.revenue += spec.price;
      const seller = P[shop.ownerId];
      if (seller && !seller.dead) seller.cash += spec.price;
    }
    const parcel = {
      id: 'pk-' + Date.now().toString(36) + '-' + (w.parcels.length + 1),
      ownerId: p.id,
      ownerName: p.name,
      sellerName: shop?.name || '拾光自营',
      item: spec.item,
      price: spec.price,
      shipFee,
      effect: spec.effect,
      orderedAt: w.t,
      arriveAt: w.t + 120 + rand(120),
      status: '运输中',
    };
    w.parcels.push(parcel);
    if (w.parcels.length > 40) w.parcels.splice(0, w.parcels.length - 40);
    w.tokenSaved += 1;
    log('网购', `${p.name} 在「${parcel.sellerName}」花 ¥${spec.price}（运费 ¥${shipFee} 归${w.expressHQ.name}）购买「${spec.item}」。`, p, null, 0);
    return parcel;
  }

  function tickParcels() {
    for (const pk of w.parcels) {
      if (pk.status === '运输中' && w.t >= pk.arriveAt) {
        pk.status = '待取件';
        const owner = P[pk.ownerId];
        if (owner && !owner.dead) log('快递', `${owner.name} 的「${pk.item}」已到达快递驿站，等待取件。`, owner, null, 0);
      }
      if (pk.status === '待取件' && w.t >= pk.arriveAt + 30) {
        const owner = P[pk.ownerId];
        pk.status = '已签收';
        w.expressHQ.delivered += 1;
        if (!owner || owner.dead) continue;
        if (pk.effect === 'umbrella') owner.hasUmbrella = true;
        else if (pk.effect === 'bike') owner.mobility = 'bike';
        else if (pk.effect === 'wheelchair') owner.mobility = 'wheelchair';
        else if (pk.effect === 'health') owner.health = clamp((owner.health ?? 80) + 12);
        else owner.mood = clamp((owner.mood ?? 60) + 8);
        owner.action = `取回并启用「${pk.item}」`;
        log('快递', `${owner.name} 从快递驿站取回了「${pk.item}」（实付 ¥${pk.price}），已开始使用。`, owner, null, 0);
      }
    }
    // 自然触发：受伤/行动不便的老人优先网购轮椅，通勤族买自行车，其余随机购伞/生活品
    if (w.t % 180 === 0) {
      const needWheel = P.find(p => !p.dead && !p.mobility && (p.ill === '骨折' || p.ill === '重伤' || (p.age >= 74 && (p.energy ?? 80) < 55)) && p.cash >= 180);
      if (needWheel && !w.parcels.some(x => x.ownerId === needWheel.id && x.status !== '已签收')) {
        orderOnline(needWheel, '电动轮椅');
      } else {
        const buyer = P.find(p => !p.dead && p.age >= 18 && p.cash >= 130 && !p.mobility && !w.parcels.some(x => x.ownerId === p.id && x.status !== '已签收'));
        if (buyer && Math.random() < 0.35) orderOnline(buyer, Math.random() < 0.45 ? '通勤自行车' : '折叠雨伞');
      }
    }
  }

  return { tick, callHotline, disposeTrash, tickConstruction, dailyTender, districtTender, marketTender, startStall, roadsideStallPoint, findStalls, buyStall, orderOnline, tickParcels };
}
