// 拾光镇市政闭环、供应链、热线占线、环卫、科研与政府招标引擎（纯逻辑，零依赖）
const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export const TRADES = [
  { key: 'food', title: '食品加工厂', kind: 3, need: { 木材: 2, 混凝土: 3, 玻璃: 1, 灯具: 2 }, price: 320, next: '超市配送链' },
  { key: 'wood', title: '木材加工厂', kind: 5, need: { 木材: 2, 混凝土: 2, 玻璃: 1, 灯具: 1 }, price: 280, next: '家具制造坊' },
  { key: 'concrete', title: '混凝土建材厂', kind: 4, need: { 木材: 1, 混凝土: 3, 玻璃: 1, 灯具: 2 }, price: 340, next: '预制构件厂' },
  { key: 'glass', title: '玻璃制造厂', kind: 4, need: { 木材: 1, 混凝土: 2, 玻璃: 2, 灯具: 2 }, price: 330, next: '幕墙装饰公司' },
  { key: 'lamp', title: '照明灯具厂', kind: 4, need: { 木材: 1, 混凝土: 2, 玻璃: 2, 灯具: 1 }, price: 300, next: '家居安装服务' },
  { key: 'tech', title: '电子科技大厦', kind: 4, need: { 木材: 2, 混凝土: 4, 玻璃: 4, 灯具: 3 }, price: 460, next: '网络通信与科研' },
  { key: 'mall', title: '综合商业街', kind: 3, need: { 木材: 3, 混凝土: 3, 玻璃: 3, 灯具: 3 }, price: 420, next: '餐饮与娱乐门店' },
  { key: 'arcade', title: '休闲娱乐城', kind: 3, need: { 木材: 2, 混凝土: 2, 玻璃: 3, 灯具: 4 }, price: 360, next: '夜市与演出' },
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
      if (plot.open || plot.kind < 0) continue;
      if (!plot.need) {
        plot.need = { 木材: 2, 混凝土: 3, 玻璃: 1, 灯具: 2 };
        plot.delivered = { 木材: 0, 混凝土: 0, 玻璃: 0, 灯具: 0 };
        plot.progress = plot.progress || 0;
        plot.state = '开垦清场';
      }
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
      // 阶段 3：运送建材并主体施工（缺料自动订购补货）
      let missing = false;
      for (const [mat, qty] of Object.entries(plot.need)) {
        const have = plot.delivered[mat] || 0;
        if (have < qty) {
          if ((w.materials[mat] || 0) > 0) {
            w.materials[mat] -= 1;
            plot.delivered[mat] = have + 1;
            log('建设', `${plot.name || '在建工地'} 收到配送材料：${mat}（${plot.delivered[mat]}/${qty}）。`, null, null, plot.id);
          } else {
            missing = true;
            if (Math.random() < 0.25) {
              w.materials[mat] = (w.materials[mat] || 0) + 2;
              log('交易', `${plot.name || '在建工地'} 发现缺少 ${mat}，已紧急订购补货。`, null, null, plot.id);
            }
          }
        }
      }
      if (missing) { plot.state = '缺料等待'; continue; }
      plot.state = '主体施工';
      plot.progress = Math.min(100, (plot.progress || 0) + Math.round(18 * prefabBoost));
      if (plot.progress >= 100) {
        plot.state = '竣工';
        plot.open = true;
        log('建设', `${plot.name || '新建筑'} 顺利竣工开业！`, null, null, plot.id);
      }
    }
  }

  // 4) 每日城市需求分析（支持 DeepSeek 智囊自由策划）→ 政府招标 → NPC 竞标拿地
  function dailyTender(aiProposal = null) {
    const existingNames = new Set((w.plots || []).map(x => String(x.name || '')));
    const missing = TRADES.filter(tr => !existingNames.has(tr.title) && !w.tenders.some(td => td.title === tr.title && td.status === '招标中'));
    const fallback = missing.length ? pick(missing) : pick(TRADES);
    const picked = aiProposal && aiProposal.title
      ? { key: 'ai', title: String(aiProposal.title).slice(0, 14), kind: aiProposal.kind === 5 ? 5 : aiProposal.kind === 4 ? 4 : 3, need: { 木材: 2, 混凝土: 3, 玻璃: 2, 灯具: 2 }, price: 380, next: String(aiProposal.next || '配套商业服务').slice(0, 14) }
      : fallback;
    w.lastAnalysis = { t: w.t, source: aiProposal ? 'AI 智囊' : '本地分析', summary: `人口 ${P.filter(x => !x.dead).length} · 待业 ${P.filter(x => !x.dead && x.job === '待业').length} · 推荐建设「${picked.title}」` };
    const tender = {
      id: (w.tenders[0]?.id || 0) + 1,
      title: picked.title,
      key: picked.key,
      kind: picked.kind,
      need: { ...picked.need },
      budget: picked.price,
      next: picked.next,
      status: '招标中',
      winner: null,
      createdAt: w.t,
    };
    w.tenders.unshift(tender);
    if (w.tenders.length > 10) w.tenders.length = 10;
    log('政务', `政务大厅发布招标：「${tender.title}」（预算 ¥${tender.budget}），完成后可带动「${tender.next}」。`, null, null, 53);

    // 有存款且有进取心的成年人参与竞标
    const bidders = P.filter(x => !x.dead && x.age >= 18 && x.cash >= 160 && (x.values?.进取 || 0) >= 45).sort((a, b) => (b.cash + (b.values?.进取 || 0) * 2) - (a.cash + (a.values?.进取 || 0) * 2));
    if (bidders.length) {
      const winner = bidders[0];
      tender.status = '已中标';
      tender.winner = winner.id;
      tender.winnerName = winner.name;
      w.shops[53].cash = Math.max(0, (w.shops[53].cash || 0) - 60);
      winner.cash += 60;
      feel?.(winner, '欣喜', 32);
      log('建设', `${winner.name} 成功中标「${tender.title}」，获得启动补贴 ¥60，开始筹备材料施工。`, winner, null, 53);
      if (typeof onAward === 'function') {
        const plot = onAward(winner, tender);
        if (plot) {
          plot.name = tender.title;
          plot.open = false;
          plot.need = { ...tender.need };
          plot.delivered = { 木材: 0, 混凝土: 0, 玻璃: 0, 灯具: 0 };
          plot.progress = 0;
          plot.state = '开垦清场';
          tender.plotId = plot.id;
        }
      }
    }
  }

  // 5) 每分钟推进热线接听、维修工单、带宽与垃圾
  function tick() {
    const t = w.t, m = t % 1440;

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

      tickConstruction();
      dailyTender();
      marketTender();
      tickMarketStalls();
    }
  }

  // 早市小摊招标：由早市管理员/摊主老板定期发布低门槛摊位招标，形成活灵活现的小生意生态
  const MARKET_STALL_TYPES = [
    { name: '早市早餐摊', fee: 28, daily: 18 },
    { name: '早市鲜花摊', fee: 32, daily: 21 },
    { name: '早市果蔬摊', fee: 30, daily: 20 },
    { name: '早市手工艺摊', fee: 38, daily: 24 },
    { name: '早市二手书摊', fee: 25, daily: 16 },
  ];
  function marketTender() {
    if (!w.marketBoss) {
      const boss = P.find(p => !p.dead && p.age >= 24 && p.job !== '警察') || P[0];
      if (boss) w.marketBoss = { id: boss.id, name: boss.name };
    }
    const boss = w.marketBoss;
    if (!boss || w.marketStalls.length >= 6) return null;
    const spec = pick(MARKET_STALL_TYPES);
    const bidders = P.filter(p => !p.dead && p.age >= 18 && p.cash >= spec.fee && !w.marketStalls.some(s => s.ownerId === p.id));
    if (!bidders.length) return null;
    bidders.sort((a, b) => (b.interests?.经营 || 0) - (a.interests?.经营 || 0) || b.cash - a.cash);
    const winner = bidders[0];
    winner.cash -= spec.fee;
    const stall = {
      id: 'st-' + (w.marketStalls.length + 1),
      name: `${winner.name}的${spec.name}`,
      type: spec.name,
      ownerId: winner.id,
      ownerName: winner.name,
      fee: spec.fee,
      daily: spec.daily,
      total: 0,
      openedAt: w.t,
    };
    w.marketStalls.push(stall);
    w.tokenSaved += 1;
    log('招标', `早市老板 ${boss.name} 发布了「${spec.name}」小摊招标，${winner.name} 以 ¥${spec.fee} 竞得摊位开张营业。`, winner, null, 48);
    return stall;
  }

  function tickMarketStalls() {
    for (const st of w.marketStalls) {
      const owner = P[st.ownerId];
      if (!owner || owner.dead) continue;
      const earn = Math.max(8, st.daily + rand(14) - 5);
      owner.cash += earn;
      st.total += earn;
    }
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

  return { tick, callHotline, disposeTrash, tickConstruction, dailyTender, marketTender, orderOnline, tickParcels };
}
