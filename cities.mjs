// 多城镇独立大地图实时模拟引擎：南湾港城 / 东岭山城 / 云溪古镇
// 每座城市均有独立路网、18+ 初始本地居民、自主建楼扩张，并与拾光镇通过高铁/航班真实跨图运人！
import { getCityMap } from './public/world_maps.mjs';

const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);
const chance = p => Math.random() < p;

const SURNAMES = '林陈周沈顾苏李江唐陆温宋许白叶程赵夏梁韩谢齐孙方王秦杨何徐'.split('');
const GIVEN_M = '知远 明轩 星河 嘉树 望舒 景行 志远 启明 建华 博远'.split(' ');
const GIVEN_F = '晚晴 清晏 舒瑶 知夏 语汐 穗禾 静宜 婉清 秀兰 书瑶'.split(' ');
const TOPS = ['#4f7ea3', '#c96f5a', '#4d8a68', '#d4a348', '#7c629c', '#5a6d78', '#b85c6b'];

const RICH_SHOPS = [
  { name: '美甲美睫沙龙', style: 'cafe', tag: '美业' },
  { name: '汤泉洗浴中心', style: 'inn', tag: '休闲' },
  { name: '房产售楼部', style: 'civic', tag: '房产' },
  { name: '宠物撸猫咖啡馆', style: 'cafe', tag: '文创' },
  { name: '中医推拿养生馆', style: 'clinic', tag: '康养' },
  { name: '精酿微醺酒馆', style: 'cafe', tag: '夜经济' },
  { name: '理发造型沙龙', style: 'market', tag: '美业' },
  { name: '花艺甜品生活馆', style: 'market', tag: '餐饮' },
  { name: '瑜伽健身会所', style: 'gym', tag: '健康' },
  { name: '电竞潮玩网咖', style: 'gym', tag: '娱乐' },
  { name: '汽车精洗美容行', style: 'factory', tag: '汽服' },
  { name: '母婴生活体验馆', style: 'market', tag: '零售' },
];

function makeCitizens(cityId, count) {
  const cm = getCityMap(cityId);
  const bs = cm?.buildings || [];
  const jobs = cityId === 'nanwan'
    ? ['消防员', '民警', '渔民', '港口调度', '房产顾问', '美甲师', '洗浴管家', '海鲜摊主', '酒店前台', '物流司机']
    : cityId === 'dongling'
      ? ['消防员', '民警', '急救医生', '护林员', '木工师傅', '温泉管家', '房产顾问', '建材销售', '山谷导游', '教师']
      : ['消防员', '民警', '急救医生', '茶艺师', '陶艺匠人', '古街店主', '美甲师', '画师', '民宿老板', '书院讲师'];
  const origins = ['本地', '本地', '本地', '拾光镇', '南湾港城', '东岭山城', '云溪古镇'];
  const list = [];
  for (let i = 0; i < count; i++) {
    const sex = i % 2 ? '男' : '女';
    const age = 19 + rand(40);
    const name = SURNAMES[(i * 5 + cityId.length) % SURNAMES.length] + pick(sex === '男' ? GIVEN_M : GIVEN_F);
    const b = bs[i % bs.length] || { x: 0, y: 0, road: { x: 0, y: 100 } };
    list.push({
      id: `${cityId}-${i}`, name, sex, age, job: jobs[i % jobs.length],
      origin: origins[(i + cityId.length) % origins.length],
      cash: 120 + rand(380), houses: i % 4 === 0 ? 1 : 0,
      health: 86 + rand(14), mood: 68 + rand(28), energy: 72 + rand(26), food: 65 + rand(30),
      x: b.road.x + rand(40) - 20, y: b.road.y, targetId: (i + 3) % Math.max(1, bs.length),
      action: '在城里忙碌', top: TOPS[i % TOPS.length], bubble: '', until: 0,
    });
  }
  return list;
}

const DEFAULT_CITIES = () => [
  {
    id: 'nanwan', name: '南湾港城', role: '滨海渔港与物流枢纽', specialty: '海鲜与航运',
    govName: '南湾港城市政府', policy: '港务低税招商（跨城投资补贴 ¥60）', taxRate: 0.06,
    pop: 20, houses: 6, shops: 3, treasury: 720, wage: 42, housePrice: 360,
    stage: '起步渔村', weather: '海风微晴', transport: '高铁 G202 / 航班 SG101',
    citizens: makeCitizens('nanwan', 20), visitors: [], extraBuildings: [], investments: [],
    news: ['南湾港城市政府挂牌并推出港务低税招商政策，欢迎跨城投资建厂开店。'],
  },
  {
    id: 'dongling', name: '东岭山城', role: '林木建材与温泉文旅', specialty: '原木与温泉民宿',
    govName: '东岭山城管委会', policy: '林旅绿色扶持（跨城开店补贴 ¥50）', taxRate: 0.05,
    pop: 18, houses: 5, shops: 2, treasury: 620, wage: 38, housePrice: 310,
    stage: '林区小镇', weather: '山间多云', transport: '航班 SG103 / 高铁北延线',
    citizens: makeCitizens('dongling', 18), visitors: [], extraBuildings: [], investments: [],
    news: ['东岭山城管委会发布林旅绿色扶持政策，对外开放山谷商住地块。'],
  },
  {
    id: 'yunxi', name: '云溪古镇', role: '茶旅文创与慢生活社区', specialty: '明前茶与手作陶瓷',
    govName: '云溪古镇振兴局', policy: '文创低税孵化（商贸税率 4% 补贴 ¥45）', taxRate: 0.04,
    pop: 18, houses: 5, shops: 2, treasury: 560, wage: 34, housePrice: 280,
    stage: '静谧村落', weather: '微风薄雾', transport: '城际快线 / 高铁接驳',
    citizens: makeCitizens('yunxi', 18), visitors: [], extraBuildings: [], investments: [],
    news: ['云溪古镇振兴局推出文创低税孵化政策，吸引跨城手艺人入驻老街。'],
  },
];

export function ensureCities(w) {
  if (!Array.isArray(w.cities) || !w.cities.length) w.cities = DEFAULT_CITIES();
  else {
    const defs = DEFAULT_CITIES();
    for (const c of w.cities) {
      const d = defs.find(x => x.id === c.id) || defs[0];
      if (!Array.isArray(c.citizens) || !c.citizens.length) c.citizens = makeCitizens(c.id, Math.max(16, Math.min(30, c.pop || 18)));
      c.visitors ??= [];
      c.extraBuildings ??= [];
      c.investments ??= [];
      c.incidents ??= [];
      c.nextSlot ??= c.extraBuildings.length;
      c.govName ||= d.govName;
      for (const p of c.citizens) {
        p.health ??= 90; p.mood ??= 78; p.energy ??= 82; p.food ??= 76;
      }
      c.policy ||= d.policy;
      c.taxRate ??= d.taxRate;
    }
  }
  w.intercity ??= [];
  return w;
}

export function multiCitySystem(w, log) {
  ensureCities(w);
  const P = w.people;
  const pushNews = (city, text) => {
    city.news ??= [];
    city.news.unshift(text);
    if (city.news.length > 8) city.news.length = 8;
  };
  const pushIntercity = (kind, msg, a = null, place = null) => {
    w.intercity.unshift({ t: w.t, kind, msg });
    if (w.intercity.length > 30) w.intercity.length = 30;
    log(kind, msg, a, null, place);
  };

  function stepCityPeople(c, t) {
    const cm = getCityMap(c.id);
    if (!cm) return;
    const bs = cm.buildings;
    const all = [...(c.citizens || []), ...(c.visitors || [])];
    const byId = new Map(all.map(x => [x.id, x]));
    const isNight = t % 1440 < 360 || t % 1440 >= 1320;
    for (const p of all) {
      // 真实昼夜作息与状态消耗/恢复（与拾光镇同源）
      if (t % 12 === 0) {
        if (isNight) {
          p.energy = Math.min(100, (p.energy ?? 80) + 6);
          p.mood = Math.min(100, (p.mood ?? 75) + 2);
          p.food = Math.max(25, (p.food ?? 75) - 2);
        } else {
          p.energy = Math.max(22, (p.energy ?? 80) - 2);
          p.food = Math.max(20, (p.food ?? 75) - 3);
          if ((p.food ?? 75) < 35) p.food = 88;
          p.health = Math.min(100, Math.max(60, (p.health ?? 90) + (chance(0.15) ? -1 : 1)));
          p.mood = Math.min(100, Math.max(35, (p.mood ?? 75) + (chance(0.45) ? 1 : -1)));
        }
      }
      // 真实奔现见面双向奔赴：找到对方活人后停在身边多轮对话！
      if (p.meetPartnerId) {
        const peer = byId.get(p.meetPartnerId);
        if (peer && Math.hypot(peer.x - p.x, peer.y - p.y) <= 34) {
          p.action = `正与 ${peer.name} 面对面聊天`;
          if (p.isVisitor && t >= (p.nextChatAt || 0)) {
            const turn = p.chatTurn || 0;
            const script = [
              [`终于见到你本人了 ${peer.name}！比照片里还亲切！`, `哈哈欢迎来${c.name}！路上坐车累不累，先喝杯热的？`],
              [`这边街区环境真不错，你平时在${c.name}做${peer.job}忙吗？`, `挺充实的，我还想带你去逛逛新开的商街和海边呢！`],
              [`要不咱们一起去吃顿好的，顺便聊聊以后的打算？`, `好呀！聊得这么投缘，以后常来往，或者一起创业也行！`],
            ];
            const [l1, l2] = script[turn % script.length];
            p.bubble = l1; p.until = t + 8;
            peer.bubble = l2; peer.until = t + 8;
            p.chatTurn = turn + 1;
            p.nextChatAt = t + 11;
            if (turn === 1 && !p.datedLogged) {
              p.datedLogged = true;
              peer.partnerName = p.name;
              pushNews(c, `💕 奔现成功！拾光镇的 ${p.name} 与本地 ${peer.job} ${peer.name} 见面相谈甚欢。`);
            }
          }
          continue;
        }
      }
      const tb = bs[p.targetId] || bs[0];
      if (!tb) continue;
      const tx = tb.road.x, ty = tb.road.y;
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d <= 22) {
        p.x = tx; p.y = ty;
        p.action = p.isVisitor ? `在${tb.name}${p.purpose || '游览'}` : `在${tb.name}忙碌`;
        if (!p.meetPartnerId && chance(0.26)) {
          p.targetId = rand(bs.length);
          p.action = `前往${bs[p.targetId].name}`;
        }
      } else {
        const sp = 15;
        p.x += (dx / d) * sp;
        p.y += (dy / d) * sp;
      }
    }
    // 到期访客乘高铁返回拾光镇
    c.visitors = (c.visitors || []).filter(v => {
      if (t >= v.leaveAt) {
        if (v.meetPartnerId) {
          const peer = byId.get(v.meetPartnerId);
          if (peer) delete peer.meetPartnerId;
        }
        const orig = P[v.originId];
        if (orig) { delete orig.remoteCity; orig.action = `从${c.name}乘高铁返镇`; }
        return false;
      }
      return true;
    });
  }

  function stepCityIncidents(c, t) {
    const cm = getCityMap(c.id);
    if (!cm) return;
    c.incidents ??= [];
    const allB = [...cm.buildings, ...(c.extraBuildings || [])];
    for (const inc of c.incidents) {
      if (inc.stage === 'dispatched' && t >= inc.eta) {
        inc.stage = 'onsite';
      } else if (inc.stage === 'onsite' && t >= inc.resolveAt) {
        inc.stage = 'resolved';
        pushNews(c, `✅ ${inc.instName}（${inc.staffNames.join('、')}）已完成「${inc.placeName}」${inc.kind === 'fire' ? '火情扑救' : inc.kind === 'medical' ? '急救处置' : '治安处置'}！`);
      }
    }
    c.incidents = c.incidents.filter(inc => inc.stage !== 'resolved' || t - inc.resolveAt < 10);
    // 与拾光镇同源的真实应急出警闭环（每座外城独立触发火情/警情/急救，由本地消防站/派出所/卫生院在编活人出动）
    if (t % 165 === (c.id.length * 17) % 165 && c.incidents.filter(x => x.stage !== 'resolved').length < 1) {
      const r = Math.random();
      const kind = r < 0.45 ? 'fire' : r < 0.85 ? 'crime' : 'medical';
      const stStyle = kind === 'fire' ? 'fire' : kind === 'medical' ? 'clinic' : 'police_sub';
      const role = kind === 'fire' ? '消防员' : kind === 'medical' ? '急救医生' : '民警';
      const targetB = pick(allB.filter(b => !['fire', 'police_sub', 'clinic', 'court'].includes(b.style))) || allB[0];
      const stations = allB.filter(b => b.style === stStyle).sort((a, b) => Math.hypot(a.x - targetB.x, a.y - targetB.y) - Math.hypot(b.x - targetB.x, b.y - targetB.y));
      const st = stations[0];
      if (st && targetB) {
        const crew = (c.citizens || []).filter(x => x.job === role).slice(0, 2);
        for (const sp of crew) { sp.targetId = cm.buildings.indexOf(targetB) >= 0 ? cm.buildings.indexOf(targetB) : 0; sp.action = `🚨 紧急出警前往${targetB.name}`; }
        const names = crew.length ? crew.map(x => x.name) : ['值班中队'];
        c.incidents.push({ id: `${c.id}-${kind}-${t}`, kind, placeName: targetB.name, sx: st.x, sy: st.y, tx: targetB.x, ty: targetB.y + 18, instName: st.name, staffNames: names, stage: 'dispatched', startAt: t, eta: t + 9, resolveAt: t + 22 });
        pushNews(c, `${kind === 'fire' ? '🚒' : kind === 'medical' ? '🚑' : '🚓'} ${st.name}（${names.join('、')}）火速出警赶赴「${targetB.name}」！`);
      }
    }
  }

  function tick() {
    const t = w.t;
    for (const c of w.cities) { stepCityPeople(c, t); stepCityIncidents(c, t); }

    // 1) 每座城市自主成长：新增居民、在真实地图外围盖新楼/商业大厦、提升工资与城市阶段
    if (t % 720 === 300) {
      const weathers = ['晴朗微风', '海风阵阵', '山间细雨', '多云舒爽', '薄雾缭绕'];
      for (const c of w.cities) {
        c.weather = pick(weathers);
        const growth = 1 + rand(3);
        c.pop += growth;
        if (c.citizens.length < 48) {
          c.citizens.push(...makeCitizens(c.id, Math.min(2, 48 - c.citizens.length)));
        }
        const revenue = Math.round(c.pop * 5.2 + c.shops * 26);
        const upkeep = Math.round((c.citizens?.length || 18) * 2.2 + (c.extraBuildings?.length || 0) * 10);
        c.treasury = Math.max(80, c.treasury + revenue - upkeep);
        // 人口达到 32 / 55 时，当地政府自动增建第二座消防站、第二派出所与市人民法院（绝不每城只有一个！）
        const needCivic = (c.pop >= 32 && !c.extraBuildings.some(b => b.name.includes('二中队消防站')))
          ? { name: `${c.name}二中队消防站`, style: 'fire' }
          : (c.pop >= 45 && !c.extraBuildings.some(b => b.name.includes('新城派出所')))
            ? { name: `${c.name}新城派出所`, style: 'police_sub' }
            : (c.pop >= 58 && !c.extraBuildings.some(b => b.name.includes('人民法院')))
              ? { name: `${c.name}人民法院`, style: 'court' }
              : null;
        const allocSlot = () => {
          const used = new Set((c.extraBuildings || []).map(b => `${b.x},${b.y}`));
          let s = c.nextSlot ?? c.extraBuildings.length;
          while (s < 40) {
            const rx = (s % 2 ? 1 : -1) * (1350 + Math.floor(s / 4) * 320);
            const ry = -520 + (s % 4) * 380;
            if (!used.has(`${rx},${ry}`)) { c.nextSlot = s + 1; return { id: 100 + s, x: rx, y: ry, yaw: [0, 1.57, -1.57, 3.14][s % 4] }; }
            s++;
          }
          c.nextSlot = s + 1;
          return { id: 100 + s, x: 1670, y: -520, yaw: 0 };
        };
        if (needCivic && c.treasury >= 420 && c.extraBuildings.length < 20) {
          c.treasury -= 240;
          const sl = allocSlot();
          c.extraBuildings.push({ id: sl.id, name: needCivic.name, x: sl.x, y: sl.y, style: needCivic.style, yaw: sl.yaw });
          pushNews(c, `${c.govName}按人口规模增建「${needCivic.name}」并同步修通接驳道路！`);
        } else if (c.treasury >= 880 && chance(0.65) && c.extraBuildings.length < 20) {
          c.treasury -= 280;
          const sl = allocSlot();
          const spec = pick(RICH_SHOPS);
          const isTower = chance(0.32);
          const bName = isTower ? `${c.name}${sl.id - 99}号商贸大厦` : `${c.name}${spec.name}`;
          c.extraBuildings.push({ id: sl.id, name: bName, x: sl.x, y: sl.y, style: isTower ? 'tower' : spec.style, yaw: sl.yaw });
          c.shops += 1; c.wage = Math.min(86, c.wage + 2);
          pushNews(c, `通过土地招标新建「${bName}」（${isTower ? '写字楼' : spec.tag}），同步铺通支路，人口增至 ${c.pop} 人！`);
        }
        c.housePrice = Math.min(980, Math.round(240 + c.pop * 4.2 + c.shops * 18));
        const prevStage = c.stage;
        c.stage = c.pop >= 70 ? '繁荣新城' : c.pop >= 40 ? '成长小城' : c.pop >= 24 ? '活力小镇' : c.stage;
        // 各城独立政府按发展阶段动态调整税率与产业政策
        if (c.stage !== prevStage || chance(0.22)) {
          const policyPool = c.id === 'nanwan'
            ? [
                { p: '港务低税招商（跨城投资补贴 ¥60）', r: 0.05 },
                { p: '航运物流退税（跨城分红加成 +15%）', r: 0.06 },
                { p: '滨海文旅升级（酒店与商业补贴 ¥55）', r: 0.07 },
              ]
            : c.id === 'dongling'
              ? [
                  { p: '林旅绿色扶持（跨城开店补贴 ¥50）', r: 0.05 },
                  { p: '温泉度假区基建补贴（地价优惠 10%）', r: 0.06 },
                  { p: '山城人才引进（跨城务工薪资 +12%）', r: 0.06 },
                ]
              : [
                  { p: '文创低税孵化（商贸税率 4% 补贴 ¥45）', r: 0.04 },
                  { p: '古街茶旅振兴（手作工坊免租扶持）', r: 0.05 },
                  { p: '水乡慢生活消费券（商铺客流加成）', r: 0.05 },
                ];
          const chosen = pick(policyPool);
          c.policy = chosen.p;
          c.taxRate = chosen.r;
          pushNews(c, `${c.govName}发布新政：「${c.policy}」（税率 ${Math.round(c.taxRate * 100)}%）。`);
        }
      }
    }

    // 2) 真实跨地图高铁/航班运人：拾光镇居民真实抵达目标城市地图走动、奔现、打工、买房
    if (t % 85 === 40) {
      const city = pick(w.cities);
      const cm = getCityMap(city.id);
      const station = cm?.buildings?.find(b => /站/.test(b.name)) || cm?.buildings?.[0];
      const adults = P.filter(p => !p.dead && p.age >= 20 && !p.emergency && !p.duty && !p.remoteCity && !(p.hold > t));
      if (!adults.length || !station) return;
      const roll = Math.random();
      if (roll < 0.22) {
        // 1) 真实活人奔现见面：配对目标城市的真实活人居民，双方走到同一咖啡馆/广场面对面多轮聊天！
        const single = adults.find(p => p.partner == null && p.cash >= 35) || pick(adults);
        const peer = (city.citizens || []).find(x => !x.meetPartnerId && x.sex !== single?.sex) || pick(city.citizens || []);
        const meetSpot = cm.buildings.findIndex(b => b.style === 'cafe' || b.style === 'park' || b.style === 'inn');
        const spotIdx = meetSpot >= 0 ? meetSpot : 0;
        if (single && peer && single.cash >= 25) {
          single.cash -= 25;
          single.mood = Math.min(100, (single.mood || 60) + 14);
          single.remoteCity = city.id;
          single.action = `乘高铁前往${city.name}与${peer.name}奔现`;
          const via = city.id === 'dongling' ? '航班 SG103' : '高铁 G202';
          const vid = `vis-${single.id}-${t}`;
          peer.meetPartnerId = vid;
          peer.targetId = spotIdx;
          peer.action = `前往${cm.buildings[spotIdx].name}见 ${single.name}`;
          city.visitors.push({
            id: vid, originId: single.id, name: single.name, sex: single.sex, age: single.age,
            job: single.job, x: station.road.x, y: station.road.y, targetId: spotIdx, meetPartnerId: peer.id,
            action: `刚下${via}，正去${cm.buildings[spotIdx].name}见 ${peer.name}`, purpose: '约会奔现', isVisitor: true,
            top: single.look?.top || '#d9534f', bubble: `到${city.name}啦，这就去${cm.buildings[spotIdx].name}见 ${peer.name}！`, until: t + 10, leaveAt: t + 210,
          });
          pushIntercity('跨城', `${single.name} 乘 ${via} 抵达「${city.name}」与当地 ${peer.job} ${peer.name} 实地奔现见面，切换到该城可实时观看两人面对面聊天！`, single, 47);
          pushNews(city, `拾光镇的 ${single.name} 乘 ${via} 来见本地 ${peer.job} ${peer.name}。`);
        }
      } else if (roll < 0.42) {
        // 2) 市场调研与商业考察：自主思考商机，调研房价、客流与消费缺口
        const scout = pick(adults);
        if (scout) {
          const gap = pick(RICH_SHOPS);
          scout.remoteCity = city.id;
          scout.action = `在${city.name}做「${gap.name}」市场调研`;
          city.visitors.push({
            id: `scout-${scout.id}-${t}`, originId: scout.id, name: scout.name, sex: scout.sex, age: scout.age,
            job: scout.job, x: station.road.x, y: station.road.y, targetId: rand(cm.buildings.length),
            action: `实地调研${gap.tag}消费需求`, purpose: '市场调研', isVisitor: true,
            top: scout.look?.top || '#4f7ea3', bubble: `调研发现${city.name}很缺一家「${gap.name}」，回镇凑钱就来开！`, until: t + 14, leaveAt: t + 140,
          });
          pushIntercity('跨城', `${scout.name} 赴「${city.name}」开展商业调研，评估当地房价（¥${city.housePrice}）与「${gap.name}」开店前景。`, scout, 53);
          pushNews(city, `拾光镇创业者 ${scout.name} 到本地做「${gap.tag}」行业调研。`);
        }
      } else if (roll < 0.62) {
        // 3) 房产买卖闭环（售楼部买房 / 涨价卖房套现）+ 跨城打工
        const seller = adults.find(p => p.remoteHome === city.id && p.remoteBuyPrice && city.housePrice >= p.remoteBuyPrice + 25);
        if (seller) {
          const sellPrice = city.housePrice;
          const profit = sellPrice - seller.remoteBuyPrice;
          const tax = Math.max(5, Math.round(sellPrice * (city.taxRate || 0.05)));
          seller.cash += (sellPrice - tax);
          city.treasury += tax;
          delete seller.remoteHome;
          delete seller.remoteBuyPrice;
          pushIntercity('交易', `🏠 ${seller.name} 在「${city.name}售楼部」高位卖房成交 ¥${sellPrice}（净赚差价 ¥${profit - tax}，缴契税 ¥${tax}）！`, seller, 53);
          pushNews(city, `拾光镇业主 ${seller.name} 在本地售楼部完成二手房交易（¥${sellPrice}）。`);
        } else {
          const worker = adults.find(p => p.job === '待业' || p.cash < 180) || pick(adults);
          if (worker) {
            const earned = city.wage + rand(26);
            worker.cash += earned;
            worker.remoteCity = city.id;
            worker.action = `在${city.name}跨城工作`;
            city.visitors.push({
              id: `vis-${worker.id}-${t}`, originId: worker.id, name: worker.name, sex: worker.sex, age: worker.age,
              job: worker.job, x: station.road.x, y: station.road.y, targetId: rand(cm.buildings.length),
              action: `在${city.name}做短期项目`, purpose: '跨城打工', isVisitor: true,
              top: worker.look?.top || '#3f7ed8', bubble: `来${city.name}干活赚了 ¥${earned}，攒钱买房！`, until: t + 12, leaveAt: t + 155,
            });
            if (worker.cash >= city.housePrice + 120 && !worker.remoteHome) {
              worker.cash -= city.housePrice;
              worker.remoteHome = city.id;
              worker.remoteBuyPrice = city.housePrice;
              city.houses += 1;
              pushIntercity('交易', `🏠 ${worker.name} 在「${city.name}售楼部」以 ¥${city.housePrice} 购入一套商品房，正式跨城置业！`, worker, 53);
              pushNews(city, `拾光镇居民 ${worker.name} 在本地售楼部买房落户。`);
            } else {
              pushIntercity('跨城', `${worker.name} 乘高铁赴「${city.name}」承接「${city.specialty}」项目，赚取 ¥${earned}！`, worker, 53);
            }
          }
        }
      } else if (roll < 0.84) {
        // 4) 跨城自主创业开多元特色店（美甲店/洗浴中心/售楼部/养生馆/网咖等），拿政府补贴+定期分红！
        const rich = adults.filter(p => p.cash >= 200);
        const investor = rich.length ? pick(rich) : pick(adults);
        if (investor && investor.cash >= 160 && city.extraBuildings.length < 20) {
          const stake = 160;
          const subsidy = city.id === 'nanwan' ? 60 : city.id === 'dongling' ? 50 : 45;
          const taxPaid = Math.round(stake * (city.taxRate || 0.05));
          investor.cash -= (stake - subsidy);
          city.treasury += Math.round(stake * 0.5) + taxPaid;
          city.shops += 1;
          city.wage = Math.min(88, city.wage + 1);
          const usedS = new Set((city.extraBuildings || []).map(b => `${b.x},${b.y}`));
          let sIdx = city.nextSlot ?? city.extraBuildings.length;
          let ringX = 1350, ringY = -520;
          while (sIdx < 40) {
            ringX = (sIdx % 2 ? 1 : -1) * (1350 + Math.floor(sIdx / 4) * 320);
            ringY = -520 + (sIdx % 4) * 380;
            if (!usedS.has(`${ringX},${ringY}`)) break;
            sIdx++;
          }
          city.nextSlot = sIdx + 1;
          const spec = pick(RICH_SHOPS);
          const bName = `${investor.name}的${spec.name}`;
          city.extraBuildings.push({ id: 100 + sIdx, name: bName, x: ringX, y: ringY, style: spec.style, yaw: [0, 1.57, -1.57, 3.14][sIdx % 4], owner: investor.name });
          city.investments.push({ investorId: investor.id, investorName: investor.name, buildingName: bName, stake, dividendTotal: 0, t });
          if (city.investments.length > 24) city.investments.shift();
          investor.remoteCity = city.id;
          investor.action = `在${city.name}筹备「${bName}」开业`;
          city.visitors.push({
            id: `inv-${investor.id}-${t}`, originId: investor.id, name: investor.name, sex: investor.sex, age: investor.age,
            job: investor.job, x: station.road.x, y: station.road.y, targetId: rand(cm.buildings.length),
            action: `督办「${bName}」开业`, purpose: '跨城创业', isVisitor: true,
            top: investor.look?.top || '#d4a348', bubble: `我的「${spec.name}」开业啦！拿到${city.govName}补贴 ¥${subsidy}！`, until: t + 14, leaveAt: t + 150,
          });
          pushIntercity('跨城', `${investor.name} 响应「${city.govName}」政策，跨城投资 ¥${stake}（获补贴 ¥${subsidy}）在「${city.name}」开出「${bName}」（${spec.tag}）！`, investor, 53);
          pushNews(city, `拾光镇创业者 ${investor.name} 开出「${bName}」，本地特色商铺增至 ${city.shops} 家。`);
        }
      } else {
        // 5) 双向跨城流动：外城居民反向乘高铁/航班来拾光镇工作、消费、应聘消防员/警察/医生 + 商贸分红！
        const guest = pick(city.citizens || []);
        if (guest && chance(0.55)) {
          const purpose = pick(['来拾光镇应聘消防员/民警岗位', '来拾光镇调研商业与购房行情', '来拾光镇医院做深度体检', '来拾光镇谈跨城供货合作']);
          pushIntercity('跨城', `🚆 双向交流：${city.name}的 ${guest.job}「${guest.name}」乘高铁抵达拾光镇，${purpose}！`, null, 53);
          pushNews(city, `本地 ${guest.job} ${guest.name} 乘城际高铁前往拾光镇交流。`);
        }
        const tradeVal = 65 + rand(85);
        city.treasury += Math.round(tradeVal * 0.4);
        if (w.shops?.[0]) w.shops[0].cash += Math.round(tradeVal * 0.6);
        if (city.investments?.length) {
          const inv = pick(city.investments);
          const boss = P[inv.investorId];
          if (boss && !boss.dead) {
            const gross = 20 + rand(24);
            const tax = Math.max(1, Math.round(gross * (city.taxRate || 0.05)));
            const net = gross - tax;
            boss.cash += net;
            city.treasury += tax;
            inv.dividendTotal = (inv.dividendTotal || 0) + net;
            pushIntercity('跨城', `${boss.name} 收到「${city.name}·${inv.buildingName}」经营分红 ¥${net}（已向${city.govName}纳税 ¥${tax}）。`, boss, 1);
          }
        }
        pushIntercity('贸易', `城际货运专列将「${city.name}」特产（${city.specialty}）运抵拾光镇超市，互通贸易额 ¥${tradeVal}。`, null, 0);
      }
    }
  }

  return { tick };
}
