// city_life_plus.mjs — 拾光镇全城生态扩展引擎
// 集成：1) 财政收支透明账本  2) 部门负载监测  3) 停业空铺折价转让
//       4) 民间社团与协会    5) 本地企业股市  6) 《拾光晚报》每日头版
//       7) 极端天气应急救灾  8) 重点追踪人物人生时间轴

const rand = n => Math.floor(Math.random() * n);
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function ensureCityLifePlus(w) {
  w.treasuryLedger = w.treasuryLedger || {
    income: { tax: 0, lottery: 0, fine: 0, rent: 0, other: 0 },
    expense: { subsidy: 0, wage: 0, relief: 0, disaster: 0, other: 0 },
    daily: [],
  };
  w.clubs = Array.isArray(w.clubs) ? w.clubs : [
    { id: 'chamber', name: '拾光商会', icon: '🤝', desc: '商户老板联合议价、建言市政与互助', members: [], lastEvent: '筹备成立中' },
    { id: 'volunteer', name: '社区义工团', icon: '💚', desc: '雨雪天帮独居老人送餐、义务环卫巡查', members: [], lastEvent: '筹备成立中' },
    { id: 'angling', name: '湖畔垂钓协会', icon: '🎣', desc: '切磋钓技、保护湖畔生态与举办钓鱼赛', members: [], lastEvent: '筹备成立中' },
    { id: 'dance', name: '广场舞与乐活队', icon: '💃', desc: '傍晚广场联谊健身，提升邻里幸福感', members: [], lastEvent: '筹备成立中' },
  ];
  w.stocks = Array.isArray(w.stocks) ? w.stocks : [];
  w.eveningNews = Array.isArray(w.eveningNews) ? w.eveningNews : [];
  w.disasterState = w.disasterState || { active: null, history: [] };
  return w;
}

export function createCityLifePlus(w, { log, financeFx, aiAuto, B = [], pushBanner }) {
  ensureCityLifePlus(w);
  const P = w.people || [];

  // 1) 财政透明账本统计（根据当前世界实时汇总，不重复造数）
  function refreshTreasuryLedger() {
    ensureCityLifePlus(w);
    const led = w.treasuryLedger;
    const taxTotal = Math.round(w.tax?.collected || 0);
    const lotGov = Math.round(w.society?.lotteryStats?.totalGovFee || 0);
    const subTotal = Math.round((w.tenders || []).reduce((s, t) => s + (t.winningBid?.subsidy || 0), 0));
    led.income.tax = taxTotal;
    led.income.lottery = lotGov;
    led.expense.subsidy = subTotal;
    const day = Math.floor((w.t || 0) / 1440) + 1;
    const snap = {
      day,
      balance: Math.round(w.shops?.[53]?.cash || 0),
      incomeTotal: led.income.tax + led.income.lottery + led.income.fine + led.income.rent + led.income.other,
      expenseTotal: led.expense.subsidy + led.expense.wage + led.expense.relief + led.expense.disaster + led.expense.other,
    };
    const prev = led.daily[0];
    if (prev && prev.day === day) Object.assign(prev, snap);
    else {
      led.daily.unshift(snap);
      if (led.daily.length > 14) led.daily.length = 14;
    }
    return led;
  }

  // 2) 部门业务负载监测（反馈给市长 AI 与数据看板）
  function computeDeptLoads() {
    const alive = P.filter(p => !p.dead);
    const sick = alive.filter(p => p.ill || p.emergency).length;
    const docs = alive.filter(p => !p.prison && p.site === 1 && /医|护/.test(p.job || '')).length;
    const openCases = (w.cases || []).length;
    const cops = alive.filter(p => !p.prison && (p.site === 9 || p.instId === 'substation' || p.instId === 'substation_north') && /警/.test(p.job || '')).length;
    const students = alive.filter(p => p.job === '学生').length;
    const teachers = alive.filter(p => !p.prison && /教师/.test(p.job || '')).length;
    const hospLoad = docs ? Math.min(100, Math.round((sick / Math.max(1, docs * 2)) * 100)) : 100;
    const policeLoad = cops ? Math.min(100, Math.round(((openCases + alive.filter(p => p.prison?.until > w.t).length * 0.25) / Math.max(1, cops)) * 100)) : 100;
    const schoolLoad = teachers ? Math.min(100, Math.round((students / Math.max(1, teachers * 5)) * 100)) : 100;
    const loads = {
      hospital: { label: '医疗接诊', pct: hospLoad, status: hospLoad >= 75 ? '繁忙' : hospLoad >= 40 ? '正常' : '空闲', detail: `病患${sick} / 医护${docs}` },
      police: { label: '治安警力', pct: policeLoad, status: policeLoad >= 75 ? '紧张' : policeLoad >= 40 ? '正常' : '充足', detail: `待办案${openCases} / 警力${cops}` },
      school: { label: '教育师生比', pct: schoolLoad, status: schoolLoad >= 80 ? '偏满' : '均衡', detail: `学生${students} / 教师${teachers}` },
    };
    w.deptLoads = loads;
    return loads;
  }

  // 3) 停业空铺折价转让闭环
  function tickShopTransfer() {
    const closedPlots = (w.plots || []).filter(pl => pl && pl.open && pl.closed && pl.kind >= 3);
    if (!closedPlots.length) return 0;
    let transferred = 0;
    for (const pl of closedPlots.slice(0, 2)) {
      const sh = w.shops?.[pl.id];
      const askPrice = Math.max(8000, Math.round((pl.decoCost || 18000) * 0.55));
      const buyer = P.filter(p =>
        !p.dead && !p.prison && p.age >= 20 && !p.instId &&
        (p.cash || 0) >= askPrice + 4000 &&
        p.id !== sh?.boss &&
        !(w.shops || []).some(s => s && s.boss === p.id)
      ).sort((a, b) => (b.cash || 0) - (a.cash || 0))[0];
      if (!buyer) continue;
      const oldBoss = sh?.boss != null ? P[sh.boss] : null;
      buyer.cash -= askPrice;
      if (oldBoss && !oldBoss.dead) {
        oldBoss.cash = (oldBoss.cash || 0) + askPrice;
        financeFx?.(buyer, oldBoss, askPrice, '空铺转让费');
      } else if (w.shops?.[53]) {
        w.shops[53].cash = (w.shops[53].cash || 0) + askPrice;
        financeFx?.(buyer, 53, askPrice, '公有空铺盘让费');
      }
      pl.closed = false;
      pl.owner = buyer.id;
      if (B[pl.id]) B[pl.id].closed = false;
      if (sh) {
        sh.boss = buyer.id;
        sh.cash = (sh.cash || 0) + 3000;
        buyer.cash -= 3000;
        sh.lossStreak = 0;
        sh.priceMult = 0.95;
      }
      transferred++;
      const shopName = B[pl.id]?.name || `商铺${pl.id}`;
      aiAuto?.emitInteraction(buyer, oldBoss, {
        aBubble: `¥${askPrice.toLocaleString()} 盘下「${shopName}」，重新装修开业！`,
        bBubble: oldBoss ? '交给你经营我放心，祝你生意兴隆！' : '',
        aAction: `盘下空铺并重装开业 · ${shopName}`,
        bAction: oldBoss ? `完成商铺转让 · ${shopName}` : null,
        kind: '经营',
        msg: `🏪 空铺盘活：${buyer.name} 以折价 ¥${askPrice.toLocaleString()} 盘下停业的「${shopName}」，注入 ¥3,000 启动金重新开业！`,
        place: pl.id,
        duration: 18,
        trustDelta: 3,
      });
      aiAuto?.seedRumor({ kind: '经济', msg: `${buyer.name} 折价盘下了停业的「${shopName}」，准备重装开业`, place: pl.id, seedIds: [buyer.id, oldBoss?.id].filter(x => x != null), moodDelta: 2, aiReact: false });
    }
    return transferred;
  }

  // 4) 民间社团与协会（自发吸纳成员 + 真实社会活动与气泡）
  function tickClubs() {
    ensureCityLifePlus(w);
    const alive = P.filter(p => !p.dead && !p.prison && p.age >= 18);
    // 吸纳合适成员
    const assign = (clubId, pred, maxN = 10) => {
      const c = w.clubs.find(x => x.id === clubId);
      if (!c) return null;
      c.members = (c.members || []).filter(id => P[id] && !P[id].dead && !P[id].prison);
      if (c.members.length < maxN) {
        for (const p of alive) {
          if (c.members.length >= maxN) break;
          if (!c.members.includes(p.id) && pred(p)) c.members.push(p.id);
        }
      }
      return c;
    };
    const chamber = assign('chamber', p => /老板|店主|农场主/.test(p.job || '') || (w.shops || []).some(s => s && s.boss === p.id), 10);
    const volunteer = assign('volunteer', p => p.trait === '热心' || (p.moral ?? 70) >= 85, 10);
    const angling = assign('angling', p => (p.angling?.count || 0) > 0 || (p.interests?.钓鱼 || 0) >= 6, 8);
    const dance = assign('dance', p => p.age >= 45 || (p.interests?.社交 || 0) >= 7, 10);

    // 每日挑 1 个社团开展真实活动并弹出双人互动气泡
    const isBadWeather = [2, 3, 4, 5, 7, 8].includes(w.weather);
    if (isBadWeather && volunteer?.members.length >= 2) {
      const v1 = P[volunteer.members[0]];
      const elder = alive.find(x => x.age >= 65 && x.id !== v1.id) || P[volunteer.members[1]];
      if (v1 && elder) {
        elder.mood = clamp((elder.mood ?? 60) + 10);
        elder.food = clamp((elder.food ?? 60) + 15);
        w.governance && (w.governance.approval = clamp((w.governance.approval ?? 72) + 2, 15, 98));
        volunteer.lastEvent = `雨雪天慰问 ${elder.name} 并送餐`;
        aiAuto?.emitInteraction(v1, elder, {
          aBubble: '天气不好，我们社区义工团给您送热饭来啦！',
          bBubble: '真是太暖心了，谢谢你们这些好孩子！',
          aAction: '社区义工团送暖服务',
          kind: '社区',
          msg: `💚 社区义工团：${v1.name} 等义工冒雨雪为高龄居民 ${elder.name} 送去热餐，社区温暖度提升！`,
          place: elder.home ?? 11,
          trustDelta: 4,
          likeDelta: 5,
        });
      }
    } else if (chamber?.members.length >= 2) {
      const a = P[chamber.members[rand(chamber.members.length)]];
      const b = P[chamber.members.find(id => id !== a.id)];
      if (a && b) {
        chamber.lastEvent = `${a.name} 与 ${b.name} 研讨商铺联合促销`;
        aiAuto?.emitInteraction(a, b, {
          aBubble: '咱们拾光商会联合搞波优惠，把客流都拉起来！',
          bBubble: '好主意！一起抱团才能把生意做大！',
          aAction: '参加拾光商会例会',
          bAction: '参加拾光商会例会',
          kind: '社区',
          msg: `🤝 拾光商会：${a.name}、${b.name} 等 ${chamber.members.length} 位商户代表召开经营沙龙，探讨联合促销与营商建议。`,
          place: 11,
          trustDelta: 2,
          likeDelta: 2,
        });
      }
    } else if (dance?.members.length >= 2) {
      const a = P[dance.members[0]], b = P[dance.members[1]];
      if (a && b) {
        a.mood = clamp((a.mood ?? 60) + 6); b.mood = clamp((b.mood ?? 60) + 6);
        dance.lastEvent = `广场联谊健身活动（${dance.members.length} 人）`;
        aiAuto?.emitInteraction(a, b, {
          aBubble: '今晚广场音乐起，大家一起跳起来！',
          bBubble: '跳完浑身舒坦，邻里感情越来越好！',
          kind: '日常',
          msg: `💃 广场舞与乐活队：${a.name} 等 ${dance.members.length} 人在广场热舞联谊，心情大好！`,
          place: 11,
          likeDelta: 3,
        });
      }
    }
    return w.clubs;
  }

  // 5) 拾光证券 / 本地企业股（股价跟随真实店铺账面现金波动 + 分红 + 居民买卖）
  function tickStockMarket() {
    ensureCityLifePlus(w);
    const listedSites = [
      { site: 0, code: 'SG01', name: '拾光超市' },
      { site: 8, code: 'SG02', name: '拾光银行' },
      { site: 3, code: 'SG03', name: '拾光餐厅' },
      { site: 6, code: 'SG04', name: '拾光工坊' },
      { site: 42, code: 'SG05', name: '月光酒吧' },
    ];
    for (const pl of (w.plots || [])) {
      if (pl?.open && !pl.closed && pl.kind >= 3 && listedSites.length < 8) {
        listedSites.push({ site: pl.id, code: `SG${10 + pl.id}`, name: B[pl.id]?.name || `企业${pl.id}` });
      }
    }
    for (const item of listedSites) {
      let st = w.stocks.find(x => x.site === item.site);
      const sh = w.shops?.[item.site];
      if (!sh) continue;
      if (!st) {
        const initPrice = Math.max(12, Math.min(120, Math.round(20 + (sh.cash || 10000) / 800)));
        st = { code: item.code, site: item.site, name: item.name, price: initPrice, prevPrice: initPrice, changePct: 0, holders: {}, lastCash: sh.cash || 0 };
        w.stocks.push(st);
      }
      const boss = sh.boss != null ? P[sh.boss] : null;
      const bossJailed = !!(boss?.prison?.until > w.t);
      const cashDelta = (sh.cash || 0) - (st.lastCash ?? (sh.cash || 0));
      let pct = (cashDelta / Math.max(4000, sh.cash || 4000)) * 0.4 + ((Math.random() - 0.48) * 0.06);
      if (bossJailed) pct -= 0.14;
      if (B[item.site]?.closed) pct -= 0.18;
      pct = Math.max(-0.15, Math.min(0.15, pct));
      st.prevPrice = st.price;
      st.price = Math.max(5, Math.round(st.price * (1 + pct) * 10) / 10);
      st.changePct = Math.round(((st.price - st.prevPrice) / Math.max(1, st.prevPrice)) * 1000) / 10;
      st.lastCash = sh.cash || 0;

      // 盈利企业派发小额现金分红
      if (st.changePct > 2 && (sh.cash || 0) >= 8000) {
        for (const [pid, shares] of Object.entries(st.holders || {})) {
          const holder = P[Number(pid)];
          if (!holder || holder.dead || shares <= 0) continue;
          const div = Math.max(5, Math.round(shares * st.price * 0.015));
          if ((sh.cash || 0) >= div) {
            sh.cash -= div;
            holder.cash = (holder.cash || 0) + div;
          }
        }
      }
      if (bossJailed && st.changePct <= -8) {
        aiAuto?.seedRumor({ kind: '股市', msg: `「${st.name}」因老板入狱股价大跌 ${st.changePct}%（现价 ¥${st.price}）！`, place: item.site, seedIds: [boss?.id].filter(x => x != null), moodDelta: -2, aiReact: false });
      }
    }

    // 每日 2~4 位有闲钱的居民自主买卖本地股票
    const investors = P.filter(p => !p.dead && !p.prison && p.age >= 20 && (p.cash || 0) >= 4000 && (p.values?.进取 || 50) >= 48)
      .sort(() => Math.random() - 0.5).slice(0, 3);
    for (const inv of investors) {
      const target = w.stocks[rand(w.stocks.length)];
      if (!target) continue;
      const owned = target.holders[inv.id] || 0;
      if (owned > 0 && (target.changePct >= 5 || target.changePct <= -6)) {
        const proceeds = Math.round(owned * target.price);
        inv.cash += proceeds;
        delete target.holders[inv.id];
        aiAuto?.emitInteraction(inv, null, {
          aBubble: target.changePct > 0 ? `「${target.name}」涨了 ${target.changePct}%，落袋为安卖出 ¥${proceeds}！` : `「${target.name}」跌了，先止损卖出 ¥${proceeds}。`,
          aAction: `卖出本地股 · ${target.name}`,
          kind: '股市',
          msg: `📈 股市交易：${inv.name} 卖出 ${owned} 股「${target.name}」（¥${target.price}/股），回笼 ¥${proceeds}。`,
          place: 8,
          duration: 12,
        });
      } else if ((inv.cash || 0) >= target.price * 10) {
        const shares = Math.min(30, Math.max(5, Math.floor((inv.cash * 0.12) / target.price)));
        const cost = Math.round(shares * target.price);
        if (cost > 0 && inv.cash >= cost) {
          inv.cash -= cost;
          target.holders[inv.id] = owned + shares;
          aiAuto?.emitInteraction(inv, null, {
            aBubble: `看好「${target.name}」，买进 ${shares} 股（¥${cost}）当股东！`,
            aAction: `买入本地股 · ${target.name}`,
            kind: '股市',
            msg: `📈 股市交易：${inv.name} 买入 ${shares} 股「${target.name}」（¥${target.price}/股，共 ¥${cost}）。`,
            place: 8,
            duration: 12,
          });
        }
      }
    }
    return w.stocks;
  }

  // 6) 季节性极端天气应急救灾闭环
  function tickSeasonalDisaster() {
    ensureCityLifePlus(w);
    const isStorm = w.weather === 7 || w.weather === 8 || w.weather === 5;
    if (!isStorm) {
      w.disasterState.active = null;
      return null;
    }
    const curDay = Math.floor((w.t || 0) / 1440);
    if (w.disasterState.active?.day === curDay) return w.disasterState.active;
    const kind = w.weather === 5 ? '寒潮暴雪清障' : '暴雨内涝抢险';
    const army = (w.institutions || []).find(i => i.kind === 'army');
    const fire = (w.institutions || []).find(i => i.kind === 'fire');
    const heroId = army?.staffIds?.[0] ?? fire?.staffIds?.[0] ?? null;
    const hero = heroId != null ? P[heroId] : null;
    const cost = Math.min(3000, Math.floor((w.shops?.[53]?.cash || 0) * 0.03));
    if (cost > 0 && w.shops?.[53]) {
      w.shops[53].cash -= cost;
      w.treasuryLedger.expense.disaster += cost;
    }
    w.disasterState.active = { day: curDay, kind, heroName: hero?.name || '应急分队', cost, t: w.t };
    w.disasterState.history.unshift(w.disasterState.active);
    if (w.disasterState.history.length > 10) w.disasterState.history.length = 10;
    if (hero) {
      aiAuto?.emitInteraction(hero, null, {
        aBubble: `${kind}一级响应！官兵与消防立刻奔赴一线！`,
        aAction: `执行${kind}任务`,
        kind: '应急',
        msg: `🚨 极端天气应急：因天气恶劣启动「${kind}」，${hero.name} 带队抢险，市政府拨付应急款 ¥${cost}！`,
        place: 11,
        duration: 20,
      });
    }
    pushBanner?.('law', `🚨 拾光镇启动「${kind}」应急响应`, `${hero?.name || '卫戍营与消防队'} 联合出动抢险，市政府拨付 ¥${cost} 应急保障金`);
    aiAuto?.seedRumor({ kind: '应急', msg: `全镇启动「${kind}」，卫戍营与消防队一线抢险`, place: 11, seedIds: [hero?.id].filter(x => x != null), moodDelta: 2, aiReact: false });
    return w.disasterState.active;
  }

  // 7) 《拾光晚报》每日 21:30 自动编发今日头版摘要
  function publishEveningNews() {
    ensureCityLifePlus(w);
    refreshTreasuryLedger();
    computeDeptLoads();
    const day = Math.floor((w.t || 0) / 1440) + 1;
    const items = [];
    const lot = w.society?.lotteryHistory?.[0];
    if (lot) {
      items.push({
        tag: '福彩',
        text: lot.tiers?.grand
          ? `第 ${lot.issue} 期头奖诞生！${lot.tiers.grand.name} 凭「${lot.winningNumbers}」独中 ¥${lot.tiers.grand.prize.toLocaleString()}！`
          : `第 ${lot.issue} 期开奖（${lot.buyerCount} 人购彩），号码 ${lot.winningNumbers}，奖池滚存至 ¥${(lot.jackpotAfter || 0).toLocaleString()}。`,
        page: 'inst', id: 'lottery',
      });
    }
    const td = (w.tenders || [])[0];
    if (td) {
      items.push({
        tag: '市政',
        text: `招标「${td.title}」当前状态：${td.status}${td.winnerName ? `（中标人：${td.winnerName}）` : ''}，预算 ¥${(td.budget || 0).toLocaleString()}。`,
        page: 'dashboard', id: null,
      });
    }
    if (w.governance?.mayorName) {
      items.push({
        tag: '民意',
        text: `现任市长 ${w.governance.mayorName}（风格「${w.governance.style}」），当前全城民意满意度 ${w.governance.approval}%。`,
        page: 'person', id: w.governance.mayorId,
      });
    }
    const topStock = [...(w.stocks || [])].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];
    if (topStock) {
      items.push({
        tag: '股市',
        text: `拾光股市焦点：「${topStock.name}」报 ¥${topStock.price}（${topStock.changePct >= 0 ? '+' : ''}${topStock.changePct}%）。`,
        page: 'dashboard', id: null,
      });
    }
    const inmate = P.find(p => !p.dead && p.prison?.until > w.t);
    if (inmate) {
      items.push({
        tag: '法治',
        text: `拾光监狱动态：${inmate.name} 因「${inmate.prison.crime}」正在服刑改造（${Math.round(inmate.prison.reform || 0)}%）。`,
        page: 'person', id: inmate.id,
      });
    }
    const rumor = (w.rumors || [])[0];
    if (rumor) {
      items.push({
        tag: '热议',
        text: `街头最热话题（${rumor.knownBy?.length || 1} 人知晓）：${rumor.msg}`,
        page: 'dashboard', id: null,
      });
    }
    const edition = {
      day,
      t: w.t,
      headline: items[0]?.text || `拾光镇第 ${day} 天平稳运行，全城 ${P.filter(p => !p.dead).length} 位居民安居乐业。`,
      items,
    };
    const idx = w.eveningNews.findIndex(e => e.day === day);
    if (idx >= 0) w.eveningNews[idx] = edition;
    else w.eveningNews.unshift(edition);
    if (w.eveningNews.length > 14) w.eveningNews.length = 14;
    log?.('新闻', `📰 《拾光晚报》第 ${day} 期发刊：${edition.headline}`, null, null, 11);
    return edition;
  }

  return {
    refreshTreasuryLedger,
    computeDeptLoads,
    tickShopTransfer,
    tickClubs,
    tickStockMarket,
    tickSeasonalDisaster,
    publishEveningNews,
  };
}
