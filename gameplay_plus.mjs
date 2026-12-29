// gameplay_plus.mjs — 拾光镇玩法增强模块（楚门暗线 / 节庆赛事 / 匿名奇遇 / 星标追踪 / 年度简报 / 观察成就）
// 零依赖、兼容旧存档、资金转移严格守恒。

const SEASON_FESTIVALS = [
  { key: 'spring_fair', name: '樱花庙会', season: 0, desc: '广场与公园游人如织，居民心情与社交热度上升。', mood: 6 },
  { key: 'summer_flood', name: '防汛抢险演练', season: 1, desc: '夏季雷雨多发，应急队伍巡查堤岸与排水设施。', mood: 2 },
  { key: 'autumn_fish', name: '拾光钓鱼大赛', season: 2, desc: '湖畔垂钓比拼，国库向冠军颁发奖金（资金守恒）。', mood: 5, prize: 300 },
  { key: 'winter_eve', name: '春节团圆夜', season: 3, desc: '全镇居民回家吃团圆饭，亲情与幸福感大幅提升。', mood: 8 },
];

export function ensureGameplayPlus(w) {
  if (!w) return w;
  if (!Array.isArray(w.starred)) w.starred = [];
  if (!Array.isArray(w.achievements)) w.achievements = [];
  if (!('festival' in w)) w.festival = null;
  if (!('dilemma' in w)) w.dilemma = null;
  if (!('videoBuzz' in w)) w.videoBuzz = null;
  for (const p of w.people || []) {
    if (p && typeof p.truman !== 'number') p.truman = 0;
  }
  return w;
}

export function toggleStar(w, id) {
  ensureGameplayPlus(w);
  const idx = w.starred.indexOf(id);
  if (idx >= 0) w.starred.splice(idx, 1);
  else {
    if (w.starred.length >= 10) w.starred.shift();
    w.starred.push(id);
  }
  return w.starred;
}

export function bumpTruman(w, p, delta, reason = '', log = () => {}) {
  if (!p || p.dead || p.age < 12) return 0;
  ensureGameplayPlus(w);
  const next = Math.max(0, Math.min(100, (p.truman || 0) + delta));
  p.truman = Math.round(next * 10) / 10;
  const tier = p.truman >= 85 ? 3 : p.truman >= 60 ? 2 : p.truman >= 30 ? 1 : 0;
  if (tier > (p.trumanTier || 0)) {
    p.trumanTier = tier;
    if (tier === 1) {
      log('异常', `👁 ${p.name} 对「${reason || '奇怪的巧合'}」隐约起疑，怀疑度升至 ${p.truman}%。`, p);
    } else if (tier === 2) {
      log('异常', `👁 ${p.name} 开始私下求证城镇的异常规律（怀疑度 ${p.truman}%）。`, p);
    } else if (tier === 3) {
      log('异常', `👁 ${p.name} 似乎察觉到自己生活在被观察的世界中！（怀疑度 ${p.truman}%）`, p);
      unlockAchievement(w, 'truman_awake', '楚门觉醒者', `居民 ${p.name} 怀疑度达到 85% 以上`);
    }
  }
  return p.truman;
}

function unlockAchievement(w, key, title, detail) {
  ensureGameplayPlus(w);
  if (w.achievements.some(a => a.key === key)) return false;
  w.achievements.push({ key, title, detail, t: w.t || 0 });
  return true;
}

export function triggerFestival(w, kind = null, log = () => {}) {
  ensureGameplayPlus(w);
  const day = Math.floor((w.t || 0) / 1440);
  const season = Math.floor((day % 365) / 91.25) % 4;
  const spec = SEASON_FESTIVALS.find(f => f.key === kind) || SEASON_FESTIVALS[season];
  const alive = (w.people || []).filter(p => !p.dead);
  for (const p of alive) {
    p.mood = Math.min(100, (p.mood ?? 50) + spec.mood);
  }
  let champion = null, paid = 0;
  if (spec.key === 'autumn_fish') {
    const anglers = alive
      .filter(p => (p.angling?.species?.length || p.angling?.count || 0) > 0)
      .sort((a, b) => ((b.angling?.species?.length || 0) * 10 + (b.angling?.count || 0)) - ((a.angling?.species?.length || 0) * 10 + (a.angling?.count || 0)));
    champion = anglers[0] || null;
    const treasury = w.shops?.[53];
    if (champion && treasury && treasury.cash > 0) {
      paid = Math.min(spec.prize || 300, Math.floor(treasury.cash));
      treasury.cash -= paid;
      champion.cash = (champion.cash || 0) + paid;
    }
  }
  w.festival = {
    key: spec.key, name: spec.name, desc: spec.desc,
    startAt: w.t || 0, endsAt: (w.t || 0) + 1440,
    champion: champion ? { id: champion.id, name: champion.name, prize: paid } : null,
  };
  log('政务', `🎉 拾光镇开启「${spec.name}」：${spec.desc}${champion && paid ? ` 冠军 ${champion.name} 获国库奖金 ¥${paid}。` : ''}`, champion, null, 11);
  return w.festival;
}

export function maybeGenerateDilemma(w, log = () => {}, force = false) {
  ensureGameplayPlus(w);
  if (w.dilemma && !force) return w.dilemma;
  const alive = (w.people || []).filter(p => !p.dead && p.age >= 18 && !p.prison);
  if (!alive.length) return null;
  const p = alive[Math.floor(Math.random() * alive.length)];
  const templates = [
    {
      title: '公园捡到遗失现金',
      desc: `${p.name} 在公园长椅下捡到一个装有 ¥200 的信封，四周暂时没人。`,
      a: { label: '上交城市金库', effect: 'treasury_200', mood: 6, truman: 0 },
      b: { label: '悄悄留作己用', effect: 'keep_200', mood: 2, truman: 6 },
    },
    {
      title: '匿名纸条与诡异巧合',
      desc: `${p.name} 收到一张写着“今天下午两点会下雨”的纸条，字迹像极了神秘旁白。`,
      a: { label: '当成恶作剧扔掉', effect: 'ignore_note', mood: 1, truman: 2 },
      b: { label: '认真记下并起疑', effect: 'investigate_note', mood: -2, truman: 18 },
    },
    {
      title: '社区互助募捐',
      desc: `镇里号召居民向社区助餐池捐出一份心意，由 ${p.name} 带头决定。`,
      a: { label: '自费捐出 ¥100', effect: 'donate_100', mood: 8, truman: 0 },
      b: { label: '量力而行不捐款', effect: 'skip_donate', mood: 0, truman: 0 },
    },
  ];
  const tpl = templates[Math.floor(Math.random() * templates.length)];
  w.dilemma = {
    id: (w.dilemma?.id || 0) + 1,
    personId: p.id, personName: p.name,
    title: tpl.title, desc: tpl.desc,
    a: tpl.a, b: tpl.b,
    createdAt: w.t || 0,
  };
  log('日常', `✨ 奇遇抉择：${p.name} 遇到「${tpl.title}」，等待你的引导。`, p);
  return w.dilemma;
}

export function resolveDilemma(w, choice, log = () => {}) {
  ensureGameplayPlus(w);
  const d = w.dilemma;
  if (!d) return null;
  const opt = choice === 'b' ? d.b : d.a;
  const p = w.people?.[d.personId];
  const treasury = w.shops?.[53];
  if (p && !p.dead) {
    p.mood = Math.max(0, Math.min(100, (p.mood ?? 50) + (opt.mood || 0)));
    if (opt.truman) bumpTruman(w, p, opt.truman, d.title, log);
    if (opt.effect === 'donate_100' && treasury && (p.cash || 0) >= 100) {
      p.cash -= 100; treasury.cash += 100;
    } else if (opt.effect === 'treasury_200' && treasury) {
      // 无中生有禁止：若居民现金足够则象征性交回 200，否则仅记声望
      if ((p.cash || 0) >= 200) { p.cash -= 200; treasury.cash += 200; }
    } else if (opt.effect === 'keep_200' && treasury && treasury.cash >= 200) {
      treasury.cash -= 200; p.cash = (p.cash || 0) + 200;
    }
    log('干预', `✨ 你为 ${p.name} 选择了「${opt.label}」（${d.title}）。`, p);
  }
  const done = { ...d, chosen: choice === 'b' ? 'b' : 'a', label: opt.label, resolvedAt: w.t || 0 };
  w.dilemma = null;
  return done;
}

export function buildAnnualReport(w) {
  ensureGameplayPlus(w);
  const alive = (w.people || []).filter(p => !p.dead);
  const dead = (w.people || []).filter(p => p.dead);
  const richest = [...alive].sort((a, b) => (b.cash || 0) - (a.cash || 0))[0] || null;
  const topAngler = [...alive].sort((a, b) => ((b.angling?.species?.length || 0) * 10 + (b.angling?.count || 0)) - ((a.angling?.species?.length || 0) * 10 + (a.angling?.count || 0)))[0] || null;
  const topTruman = [...alive].sort((a, b) => (b.truman || 0) - (a.truman || 0))[0] || null;
  const carOwners = alive.filter(p => p.mobility === 'car').length;
  const elders = alive.filter(p => p.age >= 80).length;
  if (carOwners >= 1) unlockAchievement(w, 'first_car', '有车一族', `已有 ${carOwners} 名居民购置私家车`);
  if ((topAngler?.angling?.species?.length || 0) >= 5) unlockAchievement(w, 'angler_pro', '钓鱼达人', `${topAngler.name} 解锁 ${topAngler.angling.species.length} 种鱼类图鉴`);
  if (elders >= 1) unlockAchievement(w, 'long_life', '长寿之乡', `镇上已有 ${elders} 位 80 岁以上长者`);
  if ((richest?.cash || 0) >= 100000) unlockAchievement(w, 'rich_100k', '拾光首富', `${richest.name} 存款突破 ¥100,000`);
  return {
    day: 1 + Math.floor((w.t || 0) / 1440),
    year: 1 + Math.floor((w.t || 0) / (365 * 1440)),
    aliveCount: alive.length,
    deadCount: dead.length,
    treasury: Math.round(w.shops?.[53]?.cash || 0),
    taxCollected: Math.round(w.tax?.collected || 0),
    carOwners,
    richest: richest ? { id: richest.id, name: richest.name, cash: Math.round(richest.cash || 0) } : null,
    topAngler: topAngler ? { id: topAngler.id, name: topAngler.name, species: topAngler.angling?.species?.length || 0 } : null,
    topTruman: topTruman ? { id: topTruman.id, name: topTruman.name, truman: topTruman.truman || 0 } : null,
    festival: w.festival,
    achievements: w.achievements,
  };
}

const STAFFING_QUOTAS = [
  { site: 1, siteName: '医院', role: '医生', min: 3, pay: 8500 },
  { site: 9, siteName: '拾光市公安局', role: '民警', min: 3, pay: 6500 },
  { site: 2, siteName: '拾光小学', role: '教师', min: 2, pay: 5600 },
  { site: 53, siteName: '镇政务厅', role: '审批员', min: 2, pay: 5100 },
  { site: 0, siteName: '超市', role: '超市员工', min: 3, pay: 3200 },
  { site: 3, siteName: '餐厅', role: '厨师', min: 3, pay: 5200 },
  { site: 4, siteName: '南田农场', role: '农场工人', min: 3, pay: 3100 },
  { site: 5, siteName: '北坡农场', role: '农场工人', min: 2, pay: 3100 },
  { site: 42, siteName: '月光酒吧', role: '调酒师', min: 2, pay: 4300 },
];

export function checkJobPostings(w, log = () => {}) {
  ensureGameplayPlus(w);
  w.jobPostings = Array.isArray(w.jobPostings) ? w.jobPostings : [];
  const people = (w.people || []).filter(p => !p.dead && !p.prison);
  for (const q of STAFFING_QUOTAS) {
    const cur = people.filter(p => p.site === q.site && !['待业', '学生', '退休居民', '婴儿', '幼儿'].includes(p.job)).length;
    const existing = w.jobPostings.find(jp => jp.site === q.site && jp.role === q.role && jp.status === '招聘中');
    if (cur < q.min && !existing) {
      const need = q.min - cur;
      const post = {
        id: (w.jobPostings[0]?.id || 0) + 1,
        site: q.site, siteName: q.siteName, role: q.role,
        need, filled: 0, pay: q.pay, status: '招聘中', createdAt: w.t || 0, hired: [],
      };
      w.jobPostings.unshift(post);
      log('招工', `📋 「${q.siteName}」发布招聘：急招 ${q.role} ${need} 名（参考月薪 ¥${q.pay}）。`, null, null, q.site);
    }
  }
  // 待业成年居民按真实意愿与面试筛选应聘（允许有人躺平不找工作、挑薪资、或面试落选）
  for (const post of w.jobPostings) {
    if (post.status !== '招聘中') continue;
    const tried = new Set();
    while (post.filled < post.need) {
      const pool = people.filter(p => p.age >= 18 && p.job === '待业' && !tried.has(p.id));
      if (!pool.length) break;
      const cand = pool[0];
      tried.add(cand.id);
      const drive = cand.values?.进取 ?? 50;
      // 佛系躺平 / 存款够花不想上班
      if (drive < 30 && (cand.cash || 0) >= 800) {
        cand.action = '在家躺平，暂不想找工作';
        continue;
      }
      // 挑薪资：眼高手低嫌工资不够高
      if (drive > 65 && (cand.education || 0) >= 3 && post.pay < 4500 && (cand.cash || 0) >= 1500) {
        cand.action = `嫌「${post.siteName}」月薪 ¥${post.pay} 偏低，继续观望`;
        continue;
      }
      // 真实面试概率（考虑案底、学历、进取心）
      const hasRecord = (cand.criminalRecord?.length || 0) > 0;
      const hireChance = Math.min(0.95, Math.max(0.28, 0.58 + (drive - 50) * 0.005 + ((cand.education || 0) >= 2 ? 0.12 : 0) - (hasRecord ? 0.25 : 0)));
      if (Math.random() > hireChance) {
        cand.action = `应聘「${post.siteName} · ${post.role}」未通过`;
        post.rejected = (post.rejected || 0) + 1;
        cand.bubble = `面试「${post.siteName}」没通过，继续找下一家吧…`;
        cand.until = Math.max(cand.until || 0, (w.t || 0) + 12);
        cand.action = `求职落选 · ${post.siteName}`;
        log('招工', `📝 ${cand.name} 应聘「${post.siteName} · ${post.role}」遗憾落选${hasRecord ? '（案底影响）' : ''}。`, cand, null, post.site);
        continue;
      }
      cand.job = post.role;
      cand.site = post.site;
      delete cand.instId;
      cand.bubble = `太好了！我被「${post.siteName}」录用为${post.role}了！`;
      cand.until = Math.max(cand.until || 0, (w.t || 0) + 14);
      cand.action = `入职报到 · ${post.siteName}`;
      post.filled += 1;
      post.hired.push(cand.name);
      log('招工', `✅ ${cand.name} 面试通过，入职「${post.siteName}」担任${post.role}！`, cand, null, post.site);
    }
    if (post.filled >= post.need) post.status = '已招满';
  }
  if (w.jobPostings.length > 16) w.jobPostings = w.jobPostings.filter((jp, i) => i < 16 || jp.status === '招聘中');
  return w.jobPostings;
}

export function tickGameplayPlus(w, log = () => {}) {
  ensureGameplayPlus(w);
  const t = w.t || 0, day = Math.floor(t / 1440), m = t % 1440;
  if (w.festival && t >= w.festival.endsAt) w.festival = null;
  if (day > 0 && day % 7 === 0 && m === 600 && !w.festival) {
    triggerFestival(w, null, log);
  }
  if (day > 0 && day % 2 === 0 && m === 840 && !w.dilemma) {
    maybeGenerateDilemma(w, log);
  }
  if (m % 60 === 0) checkJobPostings(w, log);
  if (m === 0 || !w.annualReport) {
    w.annualReport = buildAnnualReport(w);
  }
}
