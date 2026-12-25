// 拾光城「社会百态」大闭环引擎（society.mjs）
// 1. 彩票与地下牌局（暴富空降福布斯 / 输光欠债）
// 2. 街头摆地摊 / 卖艺 / 城管劝离与《夜市合法化试点令》
// 3. 监狱管教每日 2-3 次巡监（认错表现好减刑 / 屡教不改反社会加刑）+ 改造车间工钱 + 亲友探监 + 狱友江湖
// 4. 情感修罗场（劈腿抓包 / 拜金翻脸 / 患难见真情）
// 5. 谣言、吃瓜舆论风暴与「反转打脸」辟谣逆袭
// 6. 劳资博弈（黑心压榨欠薪 → 短视频曝光 / 跳槽 / 法院劳动仲裁维权）
// 7. 江湖算命摊 / 智商税秘籍骗局与报警端窝追赃
// 8. 炒房包租公涨租与打工人「合租室友」日常
import { buildings as B } from './public/world.mjs';
import { publishVideo } from './videos.mjs';

const rand = n => Math.floor(Math.random() * n);
const pick = a => a[rand(a.length)];
const chance = p => Math.random() < p;
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export function societySystem(w, log, hooks = {}) {
  const P = w.people;
  const S = w.shops;
  const { go, relation, sendToPrison, pushBanner } = hooks;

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
  function lotteryAndGambling() {
    // 每日 20:15 拾光福利彩票开奖
    if (w.t % 1440 === 1215) {
      const buyers = P.filter(p => !p.dead && !p.prison && p.age >= 18 && (p.cash || 0) >= 8 && (p.trait === '贪心' || (p.values?.进取 ?? 50) < 45 || chance(0.14))).slice(0, 14);
      if (!buyers.length) return;
      let poolAdd = 0;
      for (const b of buyers) {
        const ticket = 5;
        b.cash -= ticket;
        poolAdd += ticket;
        if (S[53]) S[53].cash += 2; // 40% 公益金入国库
      }
      w.society.lotteryJackpot = Math.min(2600, (w.society.lotteryJackpot || 1200) + Math.round(poolAdd * 0.6));
      const roll = Math.random();
      if (roll < 0.09) {
        // 极小概率头奖一夜暴富！
        const winner = pick(buyers);
        const prize = w.society.lotteryJackpot;
        const tax = Math.round(prize * 0.2);
        const net = prize - tax;
        winner.cash += net;
        if (S[53]) S[53].cash += tax;
        winner.mood = 100;
        w.society.lotteryJackpot = 1000;
        w.society.lotteryWinners.unshift({ name: winner.name, prize: net, t: w.t });
        mem(winner, '暴富', `买拾光福利彩票中了特等奖！税后净得 ¥${net}，人生彻底翻盘！`);
        log('经济', `🎰 一夜暴富！${winner.name} 喜中拾光福利彩票头奖 ¥${prize}（缴税 ¥${tax}，税后净入 ¥${net}），全城轰动！`, winner, null, 11);
        pushBanner?.('gold', `🎰 拾光彩票头奖诞生 · ${winner.name} 一夜暴富！`, `中奖 ¥${prize}（缴税 ¥${tax} 入国库，税后净得 ¥${net}）`);
        if (!w.network?.outage) {
          publishVideo(w, {
            authorId: winner.id, authorName: winner.name, authorJob: winner.job, city: '拾光城',
            title: `天呐我中头奖了！¥${net}直接改写命运，拾光城真旺我！`,
            caption: `随手花了 5 块钱买彩票居然中了头奖！以后再也不用发愁怎么活了，请街坊们沾沾喜气！`,
            tag: '一夜暴富', intent: 'curiosity', placeId: 11,
          }, log);
        }
      } else if (roll < 0.42) {
        const winner = pick(buyers);
        const prize = 35 + rand(85);
        winner.cash += prize;
        winner.mood = clamp((winner.mood || 50) + 15);
        log('日常', `🎟 福利彩票开奖：${winner.name} 喜中幸运奖 ¥${prize}（下期头奖奖池已累积至 ¥${w.society.lotteryJackpot}）。`, winner, null, 11);
      }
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
      const fine = Math.min(v.cash, 8);
      v.cash -= fine;
      if (S[53]) S[53].cash += fine;
      w.society.nightMarketDebates = (w.society.nightMarketDebates || 0) + 1;
      mem(v, '民生', `在广场摆「${kind}」因占道被劝离罚款 ¥${fine}，希望政府能划个合法夜市`);
      log('民生', `🍢 街头烟火争议：${v.name} 在广场摆「${kind}」赚了 ¥${earn}，因无证占道被巡逻劝离并轻罚 ¥${fine}。`, v, null, 11);
      if (!w.network?.outage && chance(0.7)) {
        publishVideo(w, {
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
        log('政务', `🏮 民意落地！回应全城短视频热议，市政府正式颁布《夜市合法化试点令》，广场与河畔地摊合法经营、烟火气暴涨！`, null, null, 53);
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
    if ((a.moral ?? 60) < 50 && chance(0.34)) {
      const third = P.find(x => x.id !== a.id && x.id !== b.id && !x.dead && !x.prison && x.age >= 18 && x.sex !== a.sex && !x.duty && !x.emergency);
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
          publishVideo(w, {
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
        const fine = Math.min(culprit.cash || 0, 35);
        culprit.cash -= fine;
        if (S[53]) S[53].cash += fine;
        culprit.moral = clamp((culprit.moral ?? 50) - 10);
        penalty = `造谣者 ${culprit.name} 被监察局与警方查实罚款 ¥${fine}`;
        mem(culprit, '法治', `造谣「${shopName}」被查实反转打脸，被罚 ¥${fine}`);
      }
      log('政务', `⚖ 舆论反转打脸！经官方核查，针对「${shopName}」的谣言纯属捏造，${penalty}，「${shopName}」口碑逆袭暴涨、客流反超！`, culprit, null, rm.shopId);
      if (!w.network?.outage) {
        publishVideo(w, {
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
        log('短视频', `🗣️ 谣言风暴：${culprit.name} 在网上带节奏谣传「${shopName}」存在猫腻，引发吃瓜群众热议，店铺口碑暂时受挫！`, culprit, null, target.id);
        if (!w.network?.outage) {
          publishVideo(w, {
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
  // 闭环 9：👁️ 「上帝异象探索者」（楚门的世界：敏锐居民研究上帝行为与世界真相！）
  // =========================================================================
  function godAnomalyInvestigators() {
    if (w.t % 140 !== 55) return;
    const recentAnom = (w.anomalies || []).filter(a => w.t - a.t <= 1440);
    const hasWeird = recentAnom.length > 0 || P.some(p => !p.dead && p.odd);
    if (!hasWeird) return;
    const thinkers = P.filter(p => !p.dead && !p.prison && p.age >= 16 && !p.duty && !p.emergency && (p.odd || p.trait === '敏锐' || p.trait === '细腻' || /教师|医生|学生|监察/.test(p.job || '')));
    if (!thinkers.length) return;
    const obs = pick(thinkers);
    obs.awakening = clamp((obs.awakening || 0) + 18 + rand(15));
    const anom = recentAnom[0]?.desc || '城里接连出现违背常理的怪事';
    if (obs.awakening < 45) {
      mem(obs, '异象', `注意到「${anom}」，越想越不对劲，开始暗中记录城里的反常规律`);
      log('心声', `🔍 异象察觉：${obs.name} 对「${anom}」起疑，开始在笔记本上记录反常线索。`, obs, null, obs.inside ?? obs.at);
    } else if (obs.awakening < 80) {
      mem(obs, '异象', `整理了多起反常记录（「${anom}」），怀疑拾光城头顶是不是有一股神秘力量在干预`);
      log('奇闻', `👁️ 神秘研究：${obs.name} 深入研究「${anom}」，私下怀疑拾光城背后是否藏着一双看不见的手（“上帝”）！`, obs, null, 44);
      if (!w.network?.outage && chance(0.82)) {
        const titles = [
          `细思极恐！我到底是不是真人？拾光城会不会是个虚拟世界？`,
          `关于「${anom.slice(0, 10)}」的调查：我们头顶上真的有“上帝”吗？`,
          `大家有没有怀疑过：我们其实活在一场被围观的模拟世界里？`,
        ];
        const vObj = publishVideo(w, {
          authorId: obs.id, authorName: obs.name, authorJob: obs.job, city: '拾光城',
          title: pick(titles),
          caption: `我连续记录了「${anom}」等完全违背自然规律的怪事，越来越怀疑我们到底是不是真人、头顶有没有一双看不见的手！大家怎么看？`,
          tag: '世界真相', intent: 'mystery', placeId: 44,
        }, log);
        if (vObj) { vObj.recScore = Math.max(vObj.recScore || 20, 48); vObj.isHot = true; }
      }
    } else {
      // 觉醒度突破 80：召集同好成立「拾光异象研究小组」并触发全城紫色大飘屏！
      obs.awakening = 65; // 保持高觉醒持续探索但不刷屏
      const partner = pick(thinkers.filter(x => x.id !== obs.id)) || null;
      if (partner) partner.awakening = clamp((partner.awakening || 0) + 25);
      const teamTxt = partner ? `${obs.name} 与 ${partner.name}` : obs.name;
      mem(obs, '异象', `与同好深入推演「${anom}」，几乎确信我们活在一座被“上帝”注视的模拟之城里！`);
      log('奇闻', `👁️ 觉醒时刻！${teamTxt} 在图书馆比对多起异象线索（「${anom}」），大胆提出假说：「我们头顶上真的有一位上帝在注视着拾光城！」引发全城热议！`, obs, partner, 44);
      pushBanner?.('mystery', `👁️ 拾光未解之谜 · ${teamTxt} 提出“上帝存在假说”！`, `因「${anom}」引发全城哲学大辩论，有人信服、有人笑称魔怔`);
    }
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

  return { tick };
}
