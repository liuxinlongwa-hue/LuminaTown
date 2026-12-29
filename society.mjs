import {ECONOMY} from './public/economy.mjs'
// 拾光城「社会百态」大闭环引擎（society.mjs）
// 1. 彩票与地下牌局（暴富空降福布斯 / 输光欠债）
// 2. 街头摆地摊 / 卖艺 / 城管劝离与《夜市合法化试点令》
// 3. 监狱管教每日 2-3 次巡监（认错表现好减刑 / 屡教不改反社会加刑）+ 改造车间工钱 + 亲友探监 + 狱友江湖
// 4. 情感修罗场（劈腿抓包 / 拜金翻脸 / 患难见真情）
// 5. 谣言、吃瓜舆论风暴与「反转打脸」辟谣逆袭
// 6. 劳资博弈（黑心压榨欠薪 → 短视频曝光 / 跳槽 / 法院劳动仲裁维权）
// 7. 江湖算命摊 / 智商税秘籍骗局与报警端窝追赃
// 8. 炒房包租公涨租与打工人「合租室友」日常
import { buildings as B, walkRoute } from './public/world.mjs';
import { suggestVideo } from './videos.mjs';

const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];
const chance = p => Math.random() < p;
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function societySystem(w, log, hooks = {}) {
  const P = w.people;
  const S = w.shops;
  const { go, relation, sendToPrison, pushBanner, ask } = hooks;

  w.society ??= {
    nightMarketLegal: false,
    nightMarketDebates: 0,
    lotteryJackpot: 1200,
    lotteryWinners: [],
    rumors: [],
    activeGuardVisit: null, // { guardId, guardName, until, prisonId }
    stalls: [],             // 广场/河边活跃地摊与卖艺 { ownerId, kind, x, y, until }
    scammer: null,          // 当前江湖骗子 { id, name, victims: [], until }
  };

  function mem(p, kind, msg) {
    if (!p) return;
    p.memory ??= [];
    p.memory.push({ t: w.t, kind, msg });
    if (p.memory.length > 60) p.memory.shift();
  }

  // =========================================================================
  // 闭环 3：监狱管教每日 3 次巡监（09:30 / 15:00 / 20:00）+ 减刑/加刑 + 探监 + 狱友江湖
  // =========================================================================
  function prisonGuardRounds() {
    const m = w.t % 1440;
    const prisonInst = (w.institutions || []).find(x => x.kind === 'prison');
    if (!prisonInst) return;
    const inmates = P.filter(p => !p.dead && p.prison && p.prison.until > w.t);
    if (!inmates.length) {
      w.society.activeGuardVisit = null;
      return;
    }

    // 每日 09:30(570)、15:00(900)、20:00(1200) 管教民警前往拾光监狱巡监谈话评估
    if (m === 570 || m === 900 || m === 1200) {
      const guards = P.filter(p => !p.dead && !p.prison && /民警|警察|法警|政务/.test(p.job || ''));
      const guard = guards.length ? pick(guards) : null;
      const gName = guard ? guard.name : '值班管教';
      w.society.activeGuardVisit = {
        guardId: guard?.id ?? null,
        guardName: gName,
        until: w.t + 55,
        x: prisonInst.x,
        y: prisonInst.y - 4,
      };
      let reduced = 0, extended = 0;
      const reviewed = inmates.slice(0, 6);
      for (const p of reviewed) {
        p.prison.reviews ??= [];
        const moral = p.moral ?? 55;
        const antisocial = !!p.badSeed || moral < 34 || p.trait === '急躁' || p.trait === '贪心';
        const remorseful = !antisocial && (moral >= 52 || p.trait === '温和' || p.trait === '热心' || chance(0.45));

        if (remorseful && chance(0.68)) {
          // 积极认错 + 改造车间干活赚微薄工钱 + 真实减刑！
          const cutMin = 120 + rand(180); // 减刑 2~5 小时
          const wage = 5 + rand(6);
          p.prison.until = Math.max(w.t + 30, p.prison.until - cutMin);
          p.cash = (p.cash || 0) + wage;
          p.moral = clamp(moral + 5);
          p.mood = clamp((p.mood || 50) + 8);
          const hrs = (cutMin / 60).toFixed(1);
          const note = `管教 ${gName} 巡监评估：认错态度诚恳、改造表现积极，获减刑 ${hrs} 小时并发车间工钱 ¥${wage}`;
          p.prison.reviews.unshift({ t: w.t, kind: '减刑', msg: note });
          if (p.prison.reviews.length > 5) p.prison.reviews.length = 5;
          mem(p, '改造', note);
          reduced++;
          log('法治', `👮 监狱管教巡监（减刑）：管教 ${gName} 评估在押人员 ${p.name} 积极认错并反映表现良好，核准减刑 ${hrs} 小时、发放改造工钱 ¥${wage}！`, p, guard, 53);
        } else if ((antisocial && chance(0.55)) || chance(0.14)) {
          // 屡教不改 / 反社会倾向 / 顶撞管教 / 拒不认错 → 真实加刑！
          const addMin = 180 + rand(240); // 加刑 3~7 小时
          p.prison.until += addMin;
          p.moral = clamp(moral - 4);
          p.mood = clamp((p.mood || 50) - 10);
          const hrs = (addMin / 60).toFixed(1);
          const reason = pick(['拒不认错并顶撞管教', '反社会倾向明显、宣称出狱后还要报复', '在放风操场挑衅狱友引发冲突', '屡教不改、消极抗拒劳动改造']);
          const note = `管教 ${gName} 巡监记过：因「${reason}」，依法加刑 ${hrs} 小时`;
          p.prison.reviews.unshift({ t: w.t, kind: '加刑', msg: note });
          if (p.prison.reviews.length > 5) p.prison.reviews.length = 5;
          mem(p, '改造', note);
          extended++;
          log('法治', `⛓ 监狱管教巡监（加刑）：${p.name} 在狱中「${reason}」，管教 ${gName} 记过并依法加刑 ${hrs} 小时！`, p, guard, 53);
        } else {
          // 常规谈话与反映情况
          const note = `管教 ${gName} 巡监谈话：${p.name} 反映了狱中生活与思想近况，继续观察改造表现`;
          p.prison.reviews.unshift({ t: w.t, kind: '谈话', msg: note });
          if (p.prison.reviews.length > 5) p.prison.reviews.length = 5;
          p.moral = clamp(moral + 2);
        }
      }
      if (!reduced && !extended) {
        log('法治', `👮 管教 ${gName} 完成例行巡监（查看在押 ${inmates.length} 人），狱内秩序总体平稳。`, guard, null, 53);
      }
    }

    // 狱友操场放风互动 + 亲友探监（每 95 分钟）
    if (w.t % 95 === 22) {
      // 1) 亲友探监
      const inmate = pick(inmates);
      const visitors = P.filter(x => !x.dead && !x.prison && x.age >= 18 && !x.duty && !x.emergency && !['睡觉', '午睡'].includes(x.action) && ((x.rel?.[inmate.id]?.like || 0) >= 12 || x.partner === inmate.id));
      if (visitors.length && chance(0.5)) {
        const vis = pick(visitors);
        inmate.mood = clamp((inmate.mood || 45) + 14);
        inmate.moral = clamp((inmate.moral ?? 55) + 5);
        const gift = Math.min(vis.cash || 0, 15);
        if (gift > 0) { vis.cash -= gift; inmate.cash = (inmate.cash || 0) + gift; }
        mem(inmate, '探监', `${vis.name} 提着水果来拾光监狱探监${gift ? `并留下 ¥${gift}` : ''}，心里很触动`);
        mem(vis, '探监', `去拾光监狱探望了 ${inmate.name}，劝 TA 好好改造早点出来`);
        log('民生', `🍊 亲友探监：${vis.name} 前往拾光监狱探望在押的 ${inmate.name}${gift ? `（送去水果与生活费 ¥${gift}）` : ''}，${inmate.name} 情绪明显好转、悔改度提升！`, vis, inmate, 53);
      } else if (inmates.length >= 2 && chance(0.55)) {
        // 2) 狱友江湖：互相感化 vs 结成暗面同盟
        const a = pick(inmates), b = pick(inmates.filter(x => x !== a));
        const [rA, rB] = [relation(a, b), relation(b, a)];
        rA.trust = clamp((rA.trust || 0) + 6); rB.trust = clamp((rB.trust || 0) + 6);
        rA.like = clamp((rA.like || 0) + 6); rB.like = clamp((rB.like || 0) + 6);
        if ((a.moral ?? 50) < 42 && (b.moral ?? 50) < 42) {
          mem(a, '狱友', `在放风操场和 ${b.name} 臭味相投，暗暗约好出狱后合伙干票大的`);
          mem(b, '狱友', `在放风操场和 ${a.name} 结成狱友同盟`);
          log('法治', `🕶 狱中江湖：在押人员 ${a.name} 与 ${b.name} 在放风操场密谈结交，彼此信任大增。`, a, b, 53);
        } else {
          a.moral = clamp((a.moral ?? 50) + 3); b.moral = clamp((b.moral ?? 50) + 3);
          mem(a, '狱友', `和狱友 ${b.name} 在操场聊起出狱后的打算，决定出去踏实做人`);
          log('日常', `💬 狱中互勉：${a.name} 与 ${b.name} 在监狱放风操场促膝长谈，互相打气争取早日减刑出狱。`, a, b, 53);
        }
      }
    }
  }

  // =========================================================================
  // 闭环 1：拾光福利彩票 & 地下牌局（暴富空降福布斯 vs 输光欠债）
  // =========================================================================
  function pad2(n) { return String(n).padStart(2, '0'); }
  function genTicket() {
    const set = new Set();
    while (set.size < 5) set.add(1 + rand(33));
    const reds = [...set].sort((a, b) => a - b).map(pad2);
    const blue = pad2(1 + rand(16));
    return { reds, blue, text: `${reds.join(' ')} + ${blue}` };
  }
  function makeNearTicket(win, matchReds, matchBlue) {
    const set = new Set(win.reds.slice(0, matchReds).map(Number));
    while (set.size < 5) {
      const n = 1 + rand(33);
      if (!win.reds.includes(pad2(n))) set.add(n);
    }
    const reds = [...set].sort((a, b) => a - b).map(pad2);
    let blue = win.blue;
    if (!matchBlue) {
      let b = 1 + rand(16);
      if (pad2(b) === win.blue) b = (b % 16) + 1;
      blue = pad2(b);
    }
    return { reds, blue, text: `${reds.join(' ')} + ${blue}` };
  }

  function ensureCurrentPool() {
    w.society.lotteryHistory = Array.isArray(w.society.lotteryHistory) ? w.society.lotteryHistory : [];
    w.society.lotteryAnnouncements = Array.isArray(w.society.lotteryAnnouncements) ? w.society.lotteryAnnouncements : [];
    w.society.lotteryStats = w.society.lotteryStats || { totalIssues: 0, totalTickets: 0, totalSales: 0, totalGovFee: 0, totalPaidOut: 0 };
    w.society.currentPool = w.society.currentPool || { buyers: [], tickets: 0, sales: 0, govFee: 0, regPool: 0 };
    if (w.society.lotteryJackpot == null || w.society.lotteryJackpot < 3000) w.society.lotteryJackpot = 5000;
    return w.society.currentPool;
  }

  function pushLotteryNotice(title, body, kind = '公告') {
    ensureCurrentPool();
    w.society.lotteryAnnouncements.unshift({ t: w.t, kind, title, body });
    if (w.society.lotteryAnnouncements.length > 15) w.society.lotteryAnnouncements.length = 15;
  }

  function isLotteryDrawDay(t) {
    // 每周二、四、日开奖（day 0=周一? 按模7：1,3,6 => 每2~3天一期，每周3期）
    const dow = Math.floor((t || 0) / 1440) % 7;
    return dow === 1 || dow === 3 || dow === 6;
  }

  function buyLotteryTicket(p, pool, ticket = 10, silent = false) {
    const jackpot = w.society.lotteryJackpot || 5000;
    const hyped = (w.society.lotteryHypeUntil || 0) > w.t;
    const maxBets = p.trait === '贪心' || (p.cash || 0) >= 12000 ? 5 : (hyped || jackpot >= 15000 ? 4 : 2);
    const bets = Math.max(1, Math.min(maxBets, 1 + rand(maxBets), Math.floor((p.cash || 0) / ticket)));
    if (bets <= 0) return 0;
    const cost = bets * ticket;
    const fee = Math.round(cost * 0.35);     // 35% 公益金直接入城市金库
    const toJackpot = Math.round(cost * 0.50); // 50% 滚入特等头奖奖池
    const toReg = cost - fee - toJackpot;      // 15% 常规奖池
    p.cash -= cost;
    if (S[53]) S[53].cash += fee;
    w.society.lotteryJackpot = Math.min(100000, (w.society.lotteryJackpot || 5000) + toJackpot);
    hooks.financeFx?.({ name: p.name, placeId: p.at ?? 11, x: p.x, y: p.y }, 53, cost, `购彩 ${bets} 注（公益金 +¥${fee}）`);
    const tickets = Array.from({ length: bets }, () => genTicket().text);
    pool.buyers.push({ id: p.id, name: p.name, bets, cost, tickets });
    pool.tickets += bets;
    pool.sales += cost;
    pool.govFee += fee;
    pool.regPool = (pool.regPool || 0) + toReg;
    if (!silent) {
      const msg = hyped
        ? `听说上期有人中大奖了！我也来买 ${bets} 注沾沾喜气！`
        : jackpot >= 15000
          ? `这期福彩奖池都 ¥${jackpot} 了，来 ${bets} 注碰碰运气！`
          : `老板，机选 ${bets} 注这期的拾光福彩！`;
      hooks.aiAuto?.emitInteraction(p, null, { aBubble: msg, aAction: `购买福彩 ${bets} 注（¥${cost}）`, kind: '日常', msg: '', place: 11, duration: 10, recordMemory: false });
    }
    return bets;
  }

  function weightedPick(entries, excludeIds) {
    const list = entries.filter(e => !excludeIds.has(e.id));
    if (!list.length) return null;
    const total = list.reduce((s, e) => s + (e.bets || 1), 0);
    let r = Math.random() * total;
    for (const e of list) {
      r -= (e.bets || 1);
      if (r <= 0) return e;
    }
    return list[list.length - 1];
  }

  function runLotteryDraw() {
    const pool = ensureCurrentPool();
    const ticket = 10;
    const jackpot = w.society.lotteryJackpot || 5000;
    const hyped = (w.society.lotteryHypeUntil || 0) > w.t;
    // 动态目标购彩人数：平时 40~65 人，高奖池或中大奖热潮期可达 65~95 人
    const targetBuyers = hyped ? 65 + rand(31) : jackpot >= 15000 ? 55 + rand(26) : 40 + rand(26);
    const already = new Set(pool.buyers.map(b => b.id));
    if (pool.buyers.length < targetBuyers) {
      const cands = P.filter(p => !p.dead && !p.prison && p.age >= 18 && (p.cash || 0) >= ticket && !already.has(p.id))
        .sort(() => Math.random() - 0.5);
      let bubbleShown = 0;
      for (const p of cands) {
        if (pool.buyers.length >= targetBuyers) break;
        const baseRate = p.trait === '贪心' ? 0.88 : (p.values?.进取 ?? 50) < 48 ? 0.72 : 0.52;
        const rate = Math.min(0.95, baseRate + (hyped ? 0.25 : 0) + (jackpot >= 15000 ? 0.12 : 0));
        if (!chance(rate)) continue;
        buyLotteryTicket(p, pool, ticket, bubbleShown >= 2);
        bubbleShown++;
      }
    }
    if (!pool.buyers.length) return null;

    const issue = (w.society.lotteryStats.totalIssues || 0) + 1;
    const winObj = genTicket();
    const wonIds = new Set();
    let grandWinner = null, grandPrize = 0, grandTax = 0, grandNet = 0;
    const secondWinners = [], luckyWinners = [];
    let totalPaidOut = 0, extraTax = 0;

    // 1) 特等头奖（6% ~ 10%，按注数加权抽取，奖池越高概率略升）
    const grandChance = (w.society.lotteryJackpot || 5000) >= 25000 ? 0.10 : (w.society.lotteryJackpot || 5000) >= 12000 ? 0.08 : 0.06;
    if (Math.random() < grandChance) {
      const pickEntry = weightedPick(pool.buyers, wonIds);
      const winner = pickEntry ? P[pickEntry.id] : null;
      if (winner && !winner.dead) {
        wonIds.add(winner.id);
        if (Array.isArray(pickEntry.tickets) && pickEntry.tickets.length) pickEntry.tickets[0] = winObj.text;
        grandWinner = winner;
        grandPrize = w.society.lotteryJackpot;
        grandTax = Math.round(grandPrize * 0.2);
        grandNet = grandPrize - grandTax;
        winner.cash += grandNet;
        if (S[53]) S[53].cash += grandTax;
        extraTax += grandTax;
        totalPaidOut += grandNet;
        winner.mood = 100;
        w.society.lotteryJackpot = 5000;
        w.society.lotteryHypeUntil = w.t + 3 * 1440; // 中大奖触发 3 天全城购彩热潮！
        w.society.lotteryWinners.unshift({ id: winner.id, name: winner.name, prize: grandNet, gross: grandPrize, tax: grandTax, issue, t: w.t });
        mem(winner, '暴富', `买拾光福利彩票第 ${issue} 期中了特等奖！税后净得 ¥${grandNet}，人生彻底翻盘！`);
        hooks.aiAuto?.emitInteraction(winner, null, { aBubble: `天呐！我中了福彩头奖 ¥${grandNet}！！`, aAction: '中得彩票头奖，喜出望外', kind: '经济', msg: '', place: 11, duration: 24 });
        hooks.aiAuto?.seedRumor({ kind: '热议', msg: `${winner.name} 喜中拾光福利彩票第 ${issue} 期头奖 ¥${grandPrize}，全城轰动！`, place: 11, seedIds: [winner.id], moodDelta: 3, aiReact: true });
        hooks.aiAuto?.triggerReflection(winner, `我喜中彩票头奖税后净得 ¥${grandNet}`, '一夜暴富');
        pushLotteryNotice(`🎉 喜报！第 ${issue} 期诞生特等头奖 ¥${grandPrize.toLocaleString()}`, `恭喜 ${winner.name} 凭号码「${winObj.text}」独中头奖 ¥${grandPrize.toLocaleString()}（缴税 ¥${grandTax.toLocaleString()} 入城市金库，税后净得 ¥${grandNet.toLocaleString()}）！下期保底奖池 ¥5,000，欢迎市民踊跃购彩！`, '头奖喜报');
        pushBanner?.('gold', `🎰 拾光彩票特等头奖诞生 · ${winner.name} 喜中 ¥${grandPrize.toLocaleString()}！`, `第 ${issue} 期开奖号 ${winObj.text} · 缴税 ¥${grandTax.toLocaleString()} 入城市金库，全城掀起购彩热潮！`);
        if (!w.network?.outage) {
          suggestVideo(w, {
            authorId: winner.id, authorName: winner.name, authorJob: winner.job, city: '拾光城',
            title: `天呐我中头奖了！¥${grandNet.toLocaleString()}直接改写命运，拾光城真旺我！`,
            caption: `在政府福彩中心买了 ${pickEntry.bets} 注居然中了头奖（${winObj.text}）！请全镇街坊沾沾喜气！`,
            tag: '一夜暴富', intent: 'curiosity', placeId: 11,
          }, log);
          // 围观街坊也发一条短视频热议，带动更多人去买彩票
          const bystander = P.find(x => !x.dead && !x.prison && x.age >= 18 && x.id !== winner.id);
          if (bystander) {
            suggestVideo(w, {
              authorId: bystander.id, authorName: bystander.name, authorJob: bystander.job, city: '拾光城',
              title: `真的有人中头奖！刚刚 ${winner.name} 在福彩中心拿走 ¥${grandPrize.toLocaleString()}！`,
              caption: `亲眼看到福彩中心贴出大红喜报了，下期我也要去机选两注碰碰运气！`,
              tag: '全城热议', intent: 'curiosity', placeId: 11,
            }, log);
          }
        }
      }
    }

    // 2) 二等奖（1 名，按当期销售额 12% 动态派发，约 ¥120~¥320，严格控预算不超发）
    const regBudget = Math.max(180, pool.regPool || Math.round(pool.sales * 0.15));
    {
      const e = weightedPick(pool.buyers, wonIds);
      const wp = e ? P[e.id] : null;
      if (wp && !wp.dead) {
        wonIds.add(wp.id);
        const prize = Math.max(100, Math.min(350, Math.round(regBudget * 0.55)));
        wp.cash += prize;
        wp.mood = clamp((wp.mood || 50) + 16);
        totalPaidOut += prize;
        const secTicket = makeNearTicket(winObj, 4, true).text;
        if (Array.isArray(e.tickets) && e.tickets.length) e.tickets[0] = secTicket;
        secondWinners.push({ id: wp.id, name: wp.name, prize, ticket: secTicket });
        hooks.aiAuto?.emitInteraction(wp, null, { aBubble: `哈哈！福彩中了二等奖 ¥${prize}！`, aAction: '中得福彩二等奖', kind: '日常', msg: '', place: 11, duration: 14, recordMemory: false });
      }
    }

    // 3) 幸运小奖（3~5 名，从剩余常规奖池均分，约 ¥15~¥40/人）
    const luckyCount = Math.min(5, Math.max(3, Math.floor(pool.buyers.length / 15)));
    const eachLucky = Math.max(15, Math.min(45, Math.round((regBudget * 0.45) / luckyCount)));
    for (let i = 0; i < luckyCount; i++) {
      const e = weightedPick(pool.buyers, wonIds);
      const wp = e ? P[e.id] : null;
      if (!wp || wp.dead) break;
      wonIds.add(wp.id);
      const prize = eachLucky;
      wp.cash += prize;
      wp.mood = clamp((wp.mood || 50) + 8);
      totalPaidOut += prize;
      const lucTicket = makeNearTicket(winObj, 2, true).text;
      if (Array.isArray(e.tickets) && e.tickets.length) e.tickets[0] = lucTicket;
      luckyWinners.push({ id: wp.id, name: wp.name, prize, ticket: lucTicket });
    }

    const result = grandWinner ? '头奖' : '常规开奖';
    const totalGovFee = pool.govFee + extraTax;
    const rec = {
      issue, t: w.t, ticketPrice: ticket,
      winningNumbers: winObj.text,
      buyerCount: pool.buyers.length,
      ticketCount: pool.tickets,
      buyers: pool.buyers.slice(),
      sales: pool.sales,
      govFee: totalGovFee,
      jackpotAfter: w.society.lotteryJackpot,
      result,
      winnerId: grandWinner?.id ?? secondWinners[0]?.id ?? null,
      winnerName: grandWinner?.name ?? secondWinners[0]?.name ?? null,
      prize: grandWinner ? grandPrize : (secondWinners[0]?.prize || 0),
      tax: grandTax,
      net: grandWinner ? grandNet : (secondWinners[0]?.prize || 0),
      tiers: {
        grand: grandWinner ? { id: grandWinner.id, name: grandWinner.name, prize: grandPrize, tax: grandTax, net: grandNet, ticket: winObj.text } : null,
        second: secondWinners,
        lucky: luckyWinners,
      },
    };
    w.society.lotteryHistory.unshift(rec);
    if (w.society.lotteryHistory.length > 30) w.society.lotteryHistory.length = 30;
    w.society.lotteryStats.totalIssues = issue;
    w.society.lotteryStats.totalTickets += pool.tickets;
    w.society.lotteryStats.totalSales += pool.sales;
    w.society.lotteryStats.totalGovFee += totalGovFee;
    w.society.lotteryStats.totalPaidOut += totalPaidOut;

    const secTxt = secondWinners.map(x => `${x.name}(¥${x.prize})`).join('、');
    if (grandWinner) {
      log('经济', `🎰 第 ${issue} 期福彩开奖（${pool.buyers.length} 人共买 ${pool.tickets} 注，销售额 ¥${pool.sales}）：${grandWinner.name} 独中头奖 ¥${grandPrize}！二等奖：${secTxt}，另有 ${luckyWinners.length} 人获幸运奖。`, grandWinner, null, 11);
    } else {
      pushLotteryNotice(`🎟 第 ${issue} 期开奖公告 · 号码 ${winObj.text}`, `本期共 ${pool.buyers.length} 人购买 ${pool.tickets} 注（销售额 ¥${pool.sales}），头奖轮空，奖池已滚存至 ¥${w.society.lotteryJackpot.toLocaleString()}！二等奖：${secTxt}，${luckyWinners.length} 人中幸运小奖。`, '开奖公告');
      pushBanner?.('gov', `🎟 拾光福利彩票第 ${issue} 期开奖 · 号码 ${winObj.text}`, `${pool.buyers.length} 人购彩 · 头奖轮空奖池滚存至 ¥${w.society.lotteryJackpot.toLocaleString()} · 二等奖：${secTxt}`);
      log('日常', `🎟 第 ${issue} 期福彩开奖（${pool.buyers.length} 人共买 ${pool.tickets} 注，销售额 ¥${pool.sales}）：头奖轮空（奖池滚存至 ¥${w.society.lotteryJackpot}），二等奖 ${secTxt}，${luckyWinners.length} 人中幸运小奖。`, secondWinners[0] ? P[secondWinners[0].id] : null, null, 11);
    }

    w.society.currentPool = { buyers: [], tickets: 0, sales: 0, govFee: 0, regPool: 0 };
    return rec;
  }

  function lotteryAndGambling() {
    const m = w.t % 1440;
    const drawDay = isLotteryDrawDay(w.t);
    const lotInst = (w.institutions || []).find(i => i.id === 'lottery');
    // 1) 彩票店室内购彩闭环：店内容纳上限 5 人、每人购彩约 5 秒（2 游戏分钟）、超出者在门口有序排队
    if (lotInst) {
      const pool = ensureCurrentPool();
      const already = new Set(pool.buyers.map(b => b.id));
      // 1a) 店里正在买票的人：时间到 -> 扣款+飘字+气泡+走出店门
      for (const p of P) {
        if (p.inside !== 'lottery') continue;
        if (p.dead || p.prison || p.emergency) { p.inside = null; delete p.lotteryShopUntil; continue; }
        if (w.t >= (p.lotteryShopUntil || 0)) {
          p.inside = null;
          delete p.lotteryShopUntil;
          p.x = Math.round(lotInst.x + (rand(21) - 10));
          p.y = Math.round(lotInst.y + 34);
          if (!already.has(p.id) && (p.cash || 0) >= 10) {
            buyLotteryTicket(p, pool, 10, false);
            already.add(p.id);
          }
          p.action = '刚买完彩票走出福彩中心';
        }
      }
      let inShopCount = P.filter(x => !x.dead && x.inside === 'lottery').length;
      const queued = [];
      // 1b) 正在前往或门口排队的居民：严禁劫持开车中(!p.journey)的居民
      for (const p of P) {
        if (!p.lotteryTrip) continue;
        if (p.dead || p.prison || p.emergency || p.journey || w.t > p.lotteryTrip.until || already.has(p.id)) {
          delete p.lotteryTrip;
          continue;
        }
        const dist = Math.hypot((p.x || 0) - lotInst.x, (p.y || 0) - lotInst.y);
        if (dist <= 88) {
          if (inShopCount < 5) {
            delete p.lotteryTrip;
            p.path = null;
            p.inside = 'lottery';
            p.x = lotInst.x; p.y = lotInst.y;
            p.lotteryShopUntil = w.t + 2; // 约 5 秒完成选号购彩
            p.action = '在拾光福利彩票中心选号买彩票';
            inShopCount++;
          } else {
            queued.push(p);
          }
        } else if (!p.path?.length) {
          const nearB = B.filter(b => b && b.road).sort((a, b) => Math.hypot(a.x - lotInst.x, a.y - lotInst.y) - Math.hypot(b.x - lotInst.x, b.y - lotInst.y))[0];
          const wp = nearB ? walkRoute(p, { id: -99, x: lotInst.x, y: lotInst.y, yaw: lotInst.yaw || 0, road: nearB.road }) : [];
          if (wp.length) {
            p.inside = null;
            p.path = wp;
            p.action = '步行前往拾光福利彩票中心买彩票';
          } else {
            delete p.lotteryTrip;
          }
        }
      }
      // 1c) 店满 5 人时，门外整齐排成一列等候
      queued.forEach((p, idx) => {
        p.path = null;
        p.inside = null;
        p.x = Math.round(lotInst.x - 24 + (idx % 6) * 12);
        p.y = Math.round(lotInst.y + 38 + Math.floor(idx / 6) * 14);
        p.action = `在福彩中心门外排队买彩票（第 ${idx + 1} 位）`;
      });
    }
    // 2) 白天 08:00 ~ 20:00 每 10 分钟分批派出空闲步行居民去彩票店（排除开车中的人，确保全天持续有人气）
    if (lotInst && m >= 480 && m <= 1200 && m % 10 === 0) {
      const pool = ensureCurrentPool();
      const jackpot = w.society.lotteryJackpot || 5000;
      const hyped = (w.society.lotteryHypeUntil || 0) > w.t;
      const cap = hyped ? 95 : jackpot >= 15000 ? 80 : 65;
      const onWay = P.filter(p => p.lotteryTrip || p.inside === 'lottery').length;
      if (pool.buyers.length + onWay < cap && onWay < 10) {
        const already = new Set(pool.buyers.map(b => b.id));
        const wave = hyped ? 4 + rand(2) : drawDay ? 3 + rand(2) : 2 + rand(2);
        const cands = P.filter(p =>
          !p.dead && !p.prison && !p.emergency && !p.duty && !p.journey && !p.drivingTraffic && !p.lotteryTrip && p.inside !== 'lottery' && !p.escortRole &&
          p.age >= 18 && (p.cash || 0) >= 20 && !already.has(p.id) &&
          !['睡觉', '午睡'].includes(p.action) && !/工作中|上课|驾车|出租车/.test(p.action || '')
        ).sort((a, b) => Math.hypot((a.x || 0) - lotInst.x, (a.y || 0) - lotInst.y) - Math.hypot((b.x || 0) - lotInst.x, (b.y || 0) - lotInst.y))
         .slice(0, wave);
        const nearB = B.filter(b => b && b.road).sort((a, b) => Math.hypot(a.x - lotInst.x, a.y - lotInst.y) - Math.hypot(b.x - lotInst.x, b.y - lotInst.y))[0];
        for (const p of cands) {
          const wp = nearB ? walkRoute(p, { id: -99, x: lotInst.x, y: lotInst.y, yaw: lotInst.yaw || 0, road: nearB.road }) : [];
          if (!wp.length) continue;
          p.inside = null;
          p.dest = null;
          p.lotteryTrip = { x: lotInst.x, y: lotInst.y, until: w.t + 240 };
          p.path = wp;
          p.action = '前往拾光福利彩票中心买彩票';
        }
      }
    }
    // 每周 3 期开奖日 20:00 开奖前 15 分钟全城预告横幅 + 彩票中心公告
    if (drawDay && m === 1200) {
      const pool = ensureCurrentPool();
      const nextIssue = (w.society.lotteryStats.totalIssues || 0) + 1;
      const jp = w.society.lotteryJackpot || 5000;
      pushLotteryNotice(`📢 今晚 20:15 第 ${nextIssue} 期福彩公开摇奖！`, `当前头奖奖池已累积至 ¥${jp.toLocaleString()}，本期已有 ${pool.buyers.length} 人购买 ${pool.tickets} 注，距离停售还剩 15 分钟！`, '开奖预告');
      pushBanner?.('gov', `📢 今晚 20:15 拾光福彩第 ${nextIssue} 期即将开奖！`, `当前头奖奖池 ¥${jp.toLocaleString()} · 已有 ${pool.buyers.length} 人购彩（${pool.tickets} 注）`);
    }
    // 每周 3 期开奖日 20:15 公开摇奖
    if (drawDay && m === 1215) {
      runLotteryDraw();
    }

    // 地下牌局（每 220 分钟，贪心/摆烂居民私下赌牌，有人暴赚有人输光欠债）
    if (w.t % 220 === 65) {
      const gamblers = P.filter(p => !p.dead && !p.prison && p.age >= 18 && !p.duty && !p.emergency && (p.cash || 0) >= 20 && (p.trait === '贪心' || (p.moral ?? 60) < 48 || (p.values?.进取 ?? 50) < 40));
      if (gamblers.length >= 2 && chance(0.45)) {
        const a = pick(gamblers), b = pick(gamblers.filter(x => x !== a));
        const stake = Math.min(Math.min(a.cash, b.cash), 18 + rand(42));
        if (stake >= 10) {
          const [win, lose] = chance(0.5) ? [a, b] : [b, a];
          lose.cash -= stake;
          win.cash += stake;
          win.mood = clamp((win.mood || 50) + 12);
          lose.mood = clamp((lose.mood || 50) - 18);
          mem(lose, '牌局', `在地下牌局输给 ${win.name} ¥${stake}，肠子都悔青了`);
          mem(win, '牌局', `在地下牌局赢了 ${lose.name} ¥${stake}`);
          log('治安', `🃏 地下牌局：${lose.name} 与 ${win.name} 私下赌牌，${lose.name} 惨输 ¥${stake}（仅剩 ¥${Math.round(lose.cash)}）！`, lose, win, 42);
        }
      }
    }
  }

  // =========================================================================
  // 闭环 2：街头摆地摊 / 拉琴卖艺 / 城管劝离 & 倒逼《夜市合法化试点令》
  // =========================================================================
  function streetStallsAndNightMarket() {
    w.society.stalls = (w.society.stalls || []).filter(st => st.until > w.t);
    const m = w.t % 1440;
    if (w.t % 70 !== 18 || m < 480 || m > 1320) return;

    const vendors = P.filter(p => !p.dead && !p.prison && p.age >= 16 && !p.duty && !p.emergency && (p.cash || 0) < 95 && !['睡觉', '午睡'].includes(p.action));
    if (!vendors.length) return;
    const v = pick(vendors);
    const isBusk = v.hobby === '音乐艺术' || v.trait === '开朗' || chance(0.35);
    const kind = isBusk ? '街头拉琴卖艺' : pick(['河边烤串地摊', '广场手作地摊', '平价冰粉小摊', '旧书杂货地摊']);
    const earn = (w.society.nightMarketLegal ? 20 : 12) + rand(18);
    v.cash = (v.cash || 0) + earn;
    v.mood = clamp((v.mood || 50) + 6);
    v.action = kind;
    const basePlace = B[11] || { x: 400, y: 400 };
    w.society.stalls.push({ ownerId: v.id, name: v.name, kind, x: basePlace.x + (rand(84) - 42), y: basePlace.y + 34 + rand(18), until: w.t + 65 });
    if (w.society.stalls.length > 5) w.society.stalls.shift();

    if (!w.society.nightMarketLegal && !isBusk && chance(0.38)) {
      // 无证占道摆摊被劝离轻罚 + 路人拍视频引发全城讨论 → 累积后倒逼市政府颁布《夜市合法化试点令》！
      const fine = Math.min(v.cash,ECONOMY.minorFine);
      v.cash -= fine;
      if (S[53]) S[53].cash += fine;
      hooks.financeFx?.(v,53,fine,'占道经营处罚');
      w.society.nightMarketDebates = (w.society.nightMarketDebates || 0) + 1;
      mem(v, '民生', `在广场摆「${kind}」因占道被劝离罚款 ¥${fine}，希望政府能划个合法夜市`);
      log('民生', `🍢 街头烟火争议：${v.name} 在广场摆「${kind}」赚了 ¥${earn}，因无证占道被巡逻劝离并轻罚 ¥${fine}。`, v, null, 11);
      if (!w.network?.outage && chance(0.7)) {
        suggestVideo(w, {
          authorId: v.id, authorName: v.name, authorJob: v.job, city: '拾光城',
          title: `普通人摆个「${kind}」谋生容易吗？希望城里开放合法夜市！`,
          caption: `没本钱租大店面，靠摆地摊赚点辛苦钱却被劝离，大家觉得拾光城该不该开放夜市？`,
          tag: '夜市烟火', intent: 'curiosity', placeId: 11,
        }, log);
      }
      if (w.society.nightMarketDebates >= 3) {
        w.society.nightMarketLegal = true;
        w.policies ??= [];
        w.policies.unshift({ id: 'night-market', title: '夜市合法化试点令', desc: '正式开放广场与拾光河畔夜间地摊与街头演艺，免收摊位费助力底层增收！', t: w.t });
        log('政务', `🏮 民意落地！回应摆摊经营诉求，市政府正式颁布《夜市合法化试点令》，广场与河畔地摊合法经营、烟火气暴涨！`, null, null, 53);
        pushBanner?.('gov', `🏮 市政府重磅发布 · 《夜市合法化试点令》`, `广场与拾光河畔地摊正式合法化，免摊位费助力全民增收！`);
      }
    } else {
      log('民生', `🎸 街头谋生：${v.name} 在广场「${kind}」吸引路人打赏消费，实赚 ¥${earn}${w.society.nightMarketLegal ? '（合法夜市免罚）' : ''}！`, v, null, 11);
    }
  }

  // =========================================================================
  // 闭环 4：情感修罗场（劈腿抓包 / 拜金翻脸 / 患难见真情）
  // =========================================================================
  function loveDrama() {
    if (w.t % 165 !== 42) return;
    const coupled = P.filter(p => !p.dead && !p.prison && p.age >= 18 && p.partner != null && P[p.partner] && !P[p.partner].dead);
    if (!coupled.length) return;
    const a = pick(coupled), b = P[a.partner];
    const [rA, rB] = [relation(a, b), relation(b, a)];

    // A) 拜金翻脸 vs 患难见真情
    if ((a.cash || 0) < 15 && (b.trait === '贪心' || (b.values?.进取 ?? 50) > 68) && chance(0.32)) {
      a.partner = null; b.partner = null;
      rA.love = Math.max(0, (rA.love || 0) - 40); rB.love = Math.max(0, (rB.love || 0) - 40);
      a.mood = clamp((a.mood || 50) - 25);
      mem(a, '情感', `手头落魄时 ${b.name} 嫌贫爱富提出分手，彻底看清了人心`);
      mem(b, '情感', `觉得 ${a.name} 没前途太穷，果断分手另寻富豪`);
      log('情感', `💔 现实分手：${a.name} 陷入经济低谷，${b.name} 嫌贫爱富当场提出分手！`, a, b, a.inside ?? a.at);
      return;
    }
    if ((a.cash || 0) < 20 && (b.cash || 0) >= 60 && (b.trait === '热心' || b.trait === '温和') && chance(0.38)) {
      const help = Math.min(35, Math.round(b.cash * 0.25));
      b.cash -= help; a.cash += help;
      rA.love = clamp((rA.love || 0) + 15); rB.love = clamp((rB.love || 0) + 15);
      a.mood = clamp((a.mood || 50) + 20);
      mem(a, '情感', `最穷的时候 ${b.name} 不离不弃塞给我 ¥${help}，这辈子认定 TA 了`);
      log('情感', `💞 患难见真情：${a.name} 手头拮据，伴侣 ${b.name} 不离不弃主动转账 ¥${help} 共渡难关，感动全城！`, b, a, a.inside ?? a.at);
      return;
    }

    // B) 已婚男女偷情出轨（甚至“这个老公跟那个老婆”）偷偷去松风旅店(47)开房 → 被查房/熟人撞见/原配追踪抓现行！
    const freeToLeave=x=>!x.path&&!x.activity&&!x.escortRole&&!x.emergency&&!x.duty&&!x.journey&&x.meeting==null&&!(x.chat>w.t)&&!(x.hold>w.t);
    if ((a.moral ?? 60) < 50 && chance(0.34) && freeToLeave(a)) {
      const third = P.find(x => x.id !== a.id && x.id !== b.id && !x.dead && !x.prison && x.age >= 18 && freeToLeave(x));
      if (third) {
        const thirdSpouse = third.partner != null && P[third.partner] && !P[third.partner].dead ? P[third.partner] : null;
        // 安排两人偷偷前往松风旅店开房
        if (go && !a.duty && !a.emergency) go(a, 47, w.t, '🤫 偷偷私会开房 · ');
        if (go && !third.duty && !third.emergency) go(third, 47, w.t, '🤫 偷偷私会开房 · ');
        const caughtBy = pick(['民警例行查房核验身份', `${b.name} 起疑一路追到松风旅店`, '熟人在松风旅店走廊撞个正着']);
        a.partner = null; b.partner = null;
        rB.trust = Math.max(-80, (rB.trust || 0) - 55);
        rB.love = 0;
        b.mood = clamp((b.mood || 50) - 32);
        a.moral = clamp((a.moral ?? 50) - 12);
        third.moral = clamp((third.moral ?? 50) - 12);
        let doubleBreak = '';
        if (thirdSpouse && thirdSpouse.id !== a.id && thirdSpouse.id !== b.id) {
          third.partner = null; thirdSpouse.partner = null;
          const rTS = relation(thirdSpouse, third);
          rTS.trust = Math.max(-80, (rTS.trust || 0) - 55);
          rTS.love = 0;
          thirdSpouse.mood = clamp((thirdSpouse.mood || 50) - 32);
          mem(thirdSpouse, '情感', `惊天晴天霹雳！伴侣 ${third.name} 居然和 ${a.name} 在松风旅店开房被查，当场离婚！`);
          doubleBreak = `，${third.name} 的原配 ${thirdSpouse.name} 得知后也当场决裂离婚`;
        }
        mem(b, '情感', `通过「${caughtBy}」抓到伴侣 ${a.name} 与 ${third.name} 在松风旅店开房出轨，当场爆发修罗场彻底决裂！`);
        mem(a, '情感', `与 ${third.name} 在松风旅店偷偷开房出轨被查现行，身败名裂、惨遭离婚`);
        log('情感', `🚨 出轨开房被查！已婚的 ${a.name} 与${thirdSpouse ? `有配偶的 ` : ''}${third.name} 偷偷去松风旅店开房，因「${caughtBy}」被抓个正着！${b.name} 当场怒而分手${doubleBreak}！`, b, a, 47);
        if (!w.network?.outage && chance(0.75)) {
          suggestVideo(w, {
            authorId: b.id, authorName: b.name, authorJob: b.job, city: '拾光城',
            title: `松风旅店抓现行！已婚出轨开房被查，全城评评理`,
            caption: `辛辛苦苦过日子，居然背着我在松风旅店和别人开房！今天曝光出来彻底断干净！`,
            tag: '吃瓜修罗场', intent: 'curiosity', placeId: 47,
          }, log);
        }
      }
    }
  }

  // =========================================================================
  // 闭环 5：谣言、吃瓜舆论风暴与「反转打脸」辟谣逆袭
  // =========================================================================
  function rumorAndReversal() {
    // 检查已有谣言是否迎来「反转打脸辟谣」
    for (const rm of w.society.rumors || []) {
      if (rm.resolved || w.t < rm.resolveAt) continue;
      rm.resolved = true;
      const culprit = P[rm.culpritId];
      const plot = (w.plots || []).find(l => l.id === rm.shopId);
      const shopName = B[rm.shopId]?.name || '涉事店铺';
      if (plot) {
        plot.rating = clamp((plot.rating || 72) + 18);
        plot.hotBuzz = (plot.hotBuzz || 0) + 4;
      }
      if (S[rm.shopId]) S[rm.shopId].cash += 45; // 网友同情支持回流消费
      let penalty = '';
      if (culprit && !culprit.dead) {
        const fine = Math.min(culprit.cash || 0,ECONOMY.ordinaryFine);
        culprit.cash -= fine;
        if (S[53]) S[53].cash += fine;
        hooks.financeFx?.(culprit,53,fine,'造谣处罚');
        culprit.moral = clamp((culprit.moral ?? 50) - 10);
        penalty = `造谣者 ${culprit.name} 被监察局与警方查实罚款 ¥${fine}`;
        mem(culprit, '法治', `造谣「${shopName}」被查实反转打脸，被罚 ¥${fine}`);
      }
      log('政务', `⚖ 舆论反转打脸！经官方核查，针对「${shopName}」的谣言纯属捏造，${penalty}，「${shopName}」口碑逆袭暴涨、客流反超！`, culprit, null, rm.shopId);
      if (!w.network?.outage) {
        suggestVideo(w, {
          authorId: plot?.owner ?? null, authorName: B[rm.shopId]?.owner || shopName, authorJob: '店主', city: '拾光城',
          title: `【真相反转】谣言彻底辟谣！造谣者被罚，感谢街坊信任「${shopName}」！`,
          caption: `监控和进货单全部公开，清者自清！今天全店感恩回馈，欢迎大家监督！`,
          tag: '反转打脸', intent: 'news', placeId: rm.shopId, shopId: rm.shopId,
        }, log);
      }
    }
    w.society.rumors = (w.society.rumors || []).filter(r => !r.resolved || w.t - r.t < 1440);

    // 每 260 分钟偶发一次新谣言风暴
    if (w.t % 260 === 95 && chance(0.5)) {
      const gossips = P.filter(p => !p.dead && !p.prison && p.age >= 18 && (p.trait === '挑剔' || p.trait === '急躁' || (p.moral ?? 60) < 52));
      const shops = (w.plots || []).filter(l => l.open && !l.closed && l.kind >= 3 && B[l.id]);
      if (gossips.length && shops.length) {
        const culprit = pick(gossips), target = pick(shops);
        const shopName = B[target.id].name;
        target.rating = clamp((target.rating || 76) - 14);
        w.society.rumors.push({ culpritId: culprit.id, shopId: target.id, t: w.t, resolveAt: w.t + 180 + rand(120), resolved: false });
        log('日常', `🗣️ 谣言风暴：${culprit.name} 散播传言称「${shopName}」存在猫腻，引发吃瓜群众热议，店铺口碑暂时受挫！`, culprit, null, target.id);
        if (!w.network?.outage) {
          suggestVideo(w, {
            authorId: culprit.id, authorName: culprit.name, authorJob: culprit.job, city: '拾光城',
            title: `大瓜爆料！听说「${shopName}」背后有点问题，真的假的？`,
            caption: `听路人说的不知道真假，先发出来让大家避避雷，蹲一个后续！`,
            tag: '全城吃瓜', intent: 'curiosity', placeId: target.id,
          }, log);
        }
      }
    }
  }

  // =========================================================================
  // 闭环 6：阶层跃迁与劳资博弈（黑心老板压榨欠薪 → 曝光/跳槽/法院劳动仲裁）
  // =========================================================================
  function laborDisputes() {
    if (w.t % 210 !== 110) return;
    const workers = P.filter(p => !p.dead && !p.prison && p.age >= 18 && p.site != null && S[p.site]?.boss != null && S[p.site].boss !== p.id);
    if (!workers.length) return;
    const emp = pick(workers);
    const boss = P[S[emp.site].boss];
    if (!boss || boss.dead || boss.prison) return;
    const shopName = B[emp.site]?.name || '店铺';
    if ((boss.trait === '贪心' || (boss.moral ?? 60) < 55) && chance(0.38)) {
      const owed = 24 + rand(28);
      // 员工发起法院劳动仲裁维权！
      const comp = Math.min((boss.cash || 0) + (S[emp.site].cash || 0), owed + 12);
      if (S[emp.site].cash >= comp) S[emp.site].cash -= comp;
      else {
        const fromShop = Math.max(0, S[emp.site].cash);
        S[emp.site].cash -= fromShop;
        boss.cash = Math.max(0, (boss.cash || 0) - (comp - fromShop));
      }
      emp.cash = (emp.cash || 0) + comp;
      emp.mood = clamp((emp.mood || 50) + 12);
      boss.mood = clamp((boss.mood || 50) - 16);
      const [rE, rB] = [relation(emp, boss), relation(boss, emp)];
      rE.trust = Math.max(-60, (rE.trust || 0) - 25);
      // 维权后可能直接跳槽辞职
      if (chance(0.55)) { emp.job = '自由职业'; emp.site = 11; }
      mem(emp, '维权', `老板 ${boss.name} 拖欠加班费，向拾光法院申请劳动仲裁胜诉，追回赔偿 ¥${comp}！`);
      mem(boss, '经营', `因克扣员工 ${emp.name} 工资被劳动仲裁败诉，赔付 ¥${comp}`);
      log('法治', `⚖ 劳动仲裁胜诉：${emp.name} 曝光「${shopName}」老板 ${boss.name} 压榨欠薪，拾光法院裁决强制赔付 ¥${comp}${emp.job === '自由职业' ? '，员工当场霸气辞职！' : '！'}`, emp, boss, 53);
    }
  }

  // =========================================================================
  // 闭环 7：江湖算命摊 / 暴富秘籍智商税骗局 & 报警端窝
  // =========================================================================
  function scammerLoop() {
    if (w.t % 190 !== 80) return;
    if (!w.society.scammer) {
      const cand = P.find(p => !p.dead && !p.prison && p.age >= 20 && !p.duty && (p.moral ?? 60) < 46 && (p.cash || 0) < 80);
      if (!cand || !chance(0.45)) return;
      w.society.scammer = { id: cand.id, name: cand.name, victims: [], loot: 0, since: w.t };
      log('治安', `🔮 江湖大师现身：${cand.name} 在广场支起「玄学算命/暴富秘籍」小摊，开始忽悠焦虑的街坊！`, cand, null, 11);
      return;
    }
    const sc = w.society.scammer;
    const guru = P[sc.id];
    if (!guru || guru.dead || guru.prison) { w.society.scammer = null; return; }

    // 收割一位焦虑/想暴富的街坊
    const marks = P.filter(p => !p.dead && !p.prison && p.id !== guru.id && p.age >= 18 && (p.cash || 0) >= 22 && !sc.victims.includes(p.id) && ((p.mood || 60) < 58 || p.trait === '贪心' || chance(0.2)));
    if (marks.length) {
      const mk = pick(marks);
      const fee = 18 + rand(22);
      mk.cash -= fee;
      guru.cash = (guru.cash || 0) + fee;
      sc.victims.push(mk.id);
      sc.loot += fee;
      if (chance(0.35)) {
        // 居然觉得心理安慰挺管用
        mk.mood = clamp((mk.mood || 50) + 12);
        log('日常', `🔮 智商税安慰：${mk.name} 花 ¥${fee} 买了 ${guru.name} 的「转运算命/暴富秘籍」，居然觉得心里舒坦了不少！`, mk, guru, 11);
      } else {
        mk.mood = clamp((mk.mood || 50) - 12);
        mem(mk, '受骗', `花了 ¥${fee} 买 ${guru.name} 的假暴富秘籍，回过味来发现被骗了！`);
        log('治安', `💸 疑似骗局：${mk.name} 花 ¥${fee} 买了 ${guru.name} 兜售的「神仙养生茶/秘籍」，事后越想越不对劲！`, mk, guru, 11);
      }
    }
    // 受害者超过 2 人后报警端掉骗子窝点！
    if (sc.victims.length >= 2 && chance(0.65)) {
      const reporter = P[sc.victims[sc.victims.length - 1]];
      const recover = Math.min(guru.cash || 0, Math.round(sc.loot * 0.6));
      if (recover > 0 && reporter && !reporter.dead) {
        guru.cash -= recover;
        reporter.cash = (reporter.cash || 0) + recover;
      }
      if (sendToPrison) sendToPrison(guru, '江湖算命/虚假秘籍诈骗', 10 + rand(8));
      log('治安', `🚓 端掉骗子窝点！${reporter?.name || '受害街坊'} 报警举报，民警将江湖骗子 ${guru.name} 当场抓获送入拾光监狱，追回赃款 ¥${recover}！`, reporter, guru, 9);
      w.society.scammer = null;
    }
  }

  // =========================================================================
  // 闭环 8：炒房包租公涨租 & 打工人「合租室友」日常
  // =========================================================================
  function housingAndRoommates() {
    if (w.t % 240 !== 145) return;
    // A) 富豪买房当包租公涨租
    const landlords = Object.entries(w.owners || {}).reduce((acc, [hid, oid]) => {
      if (P[oid] && !P[oid].dead) (acc[oid] ??= []).push(Number(hid));
      return acc;
    }, {});
    const rich = P.filter(p => !p.dead && !p.prison && p.age >= 22 && (p.cash || 0) >= 320);
    if (rich.length && chance(0.35)) {
      const buyer = pick(rich);
      const homes = B.filter(b => b && b.id >= 12 && b.id <= 41 && w.owners?.[b.id] !== buyer.id);
      if (homes.length) {
        const targetH = pick(homes);
        const price = 240;
        const oldOwner = w.owners?.[targetH.id] != null ? P[w.owners[targetH.id]] : null;
        buyer.cash -= price;
        if (oldOwner && !oldOwner.dead) oldOwner.cash += price;
        else if (S[53]) S[53].cash += price;
        w.owners ??= {};
        w.owners[targetH.id] = buyer.id;
        mem(buyer, '房产', `斥资 ¥${price} 购入「${targetH.name}」成为包租公/房东，准备收租增收`);
        log('房产', `🏠 房东扫楼：富豪 ${buyer.name} 豪掷 ¥${price} 购入「${targetH.name}」当起包租房东！`, buyer, oldOwner, targetH.id);
      }
    }

    // B) 穷打工人合租配对 & 室友日常（暖心处成死党 vs 卫生作息吵架闹掰）
    const homeless = P.filter(p => !p.dead && !p.prison && p.age >= 18 && p.home == null && (p.cash || 0) >= 15);
    const renters = P.filter(p => !p.dead && !p.prison && p.age >= 18 && p.home != null && p.roommate == null && (p.cash || 0) < 90);
    if (homeless.length && renters.length && chance(0.55)) {
      const a = pick(homeless), b = pick(renters);
      const splitRent = 12;
      a.cash -= splitRent; b.cash += splitRent;
      a.home = b.home;
      a.roommate = b.id; b.roommate = a.id;
      const [rA, rB] = [relation(a, b), relation(b, a)];
      rA.like = clamp((rA.like || 0) + 10); rB.like = clamp((rB.like || 0) + 10);
      mem(a, '合租', `和 ${b.name} 在「${B[b.home]?.name || '公寓'}」合租平摊房租（¥${splitRent}），总算有了遮风挡雨的家`);
      mem(b, '合租', `招到合租室友 ${a.name} 分摊房租 ¥${splitRent}，压力小多了`);
      log('民生', `🔑 拼房合租：${a.name} 与 ${b.name} 拼租「${B[b.home]?.name || '住宅'}」分摊房租 ¥${splitRent}，开启合租室友日常！`, a, b, b.home);
    } else {
      const paired = P.filter(p => !p.dead && !p.prison && p.roommate != null && P[p.roommate] && !P[p.roommate].dead && P[p.roommate].home === p.home);
      if (paired.length && chance(0.5)) {
        const a = pick(paired), b = P[a.roommate];
        const [rA, rB] = [relation(a, b), relation(b, a)];
        if (chance(0.62)) {
          rA.like = clamp((rA.like || 0) + 8); rB.like = clamp((rB.like || 0) + 8);
          a.mood = clamp((a.mood || 50) + 8); b.mood = clamp((b.mood || 50) + 8);
          log('日常', `🍲 合租暖心夜：合租室友 ${a.name} 和 ${b.name} 拼单做晚饭聊天，关系越来越铁！`, a, b, a.home);
        } else {
          rA.like = Math.max(-40, (rA.like || 0) - 12); rB.like = Math.max(-40, (rB.like || 0) - 12);
          a.mood = clamp((a.mood || 50) - 10); b.mood = clamp((b.mood || 50) - 10);
          log('日常', `💢 合租矛盾：${a.name} 和室友 ${b.name} 因为半夜打游戏和谁洗碗大吵一架！`, a, b, a.home);
        }
      }
    }
  }

  // =========================================================================
  // 闭环 9：👁️ 客观异常感知 → 纯 DeepSeek AI 自主思考、自主决定发帖或聊天（零写死模板！）
  // =========================================================================
  function godAnomalyInvestigators() {
    if (w.t % 90 !== 35 || w.speed > 5 || !ask) return;
    const recentAnom = (w.anomalies || []).filter(a => w.t - a.t <= 720 && !a.notified);
    if (!recentAnom.length) return;
    const anom = recentAnom[0];
    anom.notified = true;
    const thinkers = P.filter(p => !p.dead && !p.prison && p.age >= 16 && !p.duty && !p.emergency && !['睡觉', '午睡'].includes(p.action) && (p.odd || p.trait === '敏锐' || p.trait === '细腻' || /教师|医生|学生|监察/.test(p.job || '')));
    if (!thinkers.length) return;
    const obs = pick(thinkers);
    obs.awakening = clamp((obs.awakening || 0) + 15 + rand(12));
    mem(obs, '异象', `亲历异常现象：${anom.desc}`);
    ask(obs, `你刚刚亲眼感知到一件极不寻常的事：${anom.desc}。请完全按你自己的性格与认知自由思考（thought）：这只是巧合，还是这个世界本身有什么不对劲（比如天气/命运背后是不是有人在操控、自己到底是不是真人）？如果你真想表达，可以自己决定要不要用 postVideo 发一条原创帖子问问大家，不想发就省略。`);
  }

  function tick() {
    prisonGuardRounds();
    lotteryAndGambling();
    streetStallsAndNightMarket();
    loveDrama();
    rumorAndReversal();
    laborDisputes();
    scammerLoop();
    housingAndRoommates();
    godAnomalyInvestigators();
  }

  return { tick, runLotteryDraw };
}
