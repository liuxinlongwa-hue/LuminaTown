import {payWage} from './economy.mjs'
import {ECONOMY,salaryFor} from './public/economy.mjs'
import {canWitness,witnessChoice,budgetEntry} from './observation.mjs'
// 拾光城真实人生百态、生死意外、经济活水与 AI 全能生存工具箱引擎
// 1. 宏观财政活水回流（防通缩：低保/租房补贴/公职津贴）+ 僵尸空铺法拍盘活
// 2. 真实意外、职业工伤、过劳晕倒、危重疾病与自然/意外死亡 + 亲友探病 + 遗产继承
// 3. 人生轨迹分化（安稳平凡 / 野心逐梦 / 逆境挣扎 / 危险暗面）+ 离婚分产 + 债务起诉失信 + 见义勇为表彰
// 4. AI 全能生存工具箱 executeAgentTool()：让 DeepSeek 大脑真正自由调用这个世界的一切工具！
import { buildings as B, townMap, homeCapacity, houseId } from './public/world.mjs';
import { getIndustry, pickScarceIndustry, generateBrandName } from './industries.mjs';
import { suggestVideo } from './videos.mjs';

const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);
const chance = p => Math.random() < p;

export function ensureLifeState(w) {
  w.debts ??= [];          // 个人借贷/欠薪记录 [{id, from, to, amount, dueAt, status}]
  w.blacklist ??= [];      // 法院失信被执行人 ID 列表
  w.lifeStats ??= {
    subsidiesPaid: 0,
    auctionsRevived: 0,
    accidents: 0,
    workInjuries: 0,
    divorces: 0,
    heroicActs: 0,
    inheritances: 0,
  };
  for (const p of (w.people || [])) {
    if (!p.lifePath) {
      if (p.badSeed || (p.moral ?? 80) < 38) p.lifePath = '危险暗面';
      else if ((p.values?.进取 || 50) >= 68 || /老板/.test(p.job || '')) p.lifePath = '野心逐梦';
      else if ((p.cash || 0) <= 15 && p.age >= 18) p.lifePath = '逆境挣扎';
      else p.lifePath = '安稳平凡';
    }
  }
  return w;
}

// 遗产继承闭环：居民离世时自动结算存款、房产与名下店铺，防止资产蒸发或变僵尸
export function settleInheritance(w, deadPerson, log, aiAuto = null) {
  ensureLifeState(w);
  const P = w.people || [];
  const S = w.shops || [];

  if (!deadPerson) return;

  // 继承顺位：伴侣 -> 成年子女 -> 父母 -> 信任度最高的挚友 -> 市政公益基金
  const partner = deadPerson.partner != null ? P[deadPerson.partner] : null;
  const kids = P.filter(x => !x.dead && (x.parents || []).includes(deadPerson.id)).sort((a, b) => b.age - a.age);
  const parents = (deadPerson.parents || []).map(i => P[i]).filter(x => x && !x.dead);
  const bestFriend = P.filter(x => !x.dead && x.age >= 18 && x.id !== deadPerson.id && (deadPerson.rel?.[x.id]?.trust || 0) >= 20)
    .sort((a, b) => (deadPerson.rel?.[b.id]?.trust || 0) - (deadPerson.rel?.[a.id]?.trust || 0))[0];
  const heir = (partner && !partner.dead) ? partner : (kids[0] || parents[0] || bestFriend || null);

  const cashAmt = Math.max(0, Math.floor(deadPerson.cash || 0));
  const ownedHomes = Object.entries(w.owners || {}).filter(([, oid]) => oid === deadPerson.id).map(([hid]) => +hid);
  const ownedPlots = (w.plots || []).filter(l => l.owner === deadPerson.id);

  if (cashAmt === 0 && !ownedHomes.length && !ownedPlots.length) return;

  if (heir) {
    if (cashAmt > 0) {
      heir.cash = (heir.cash || 0) + cashAmt;
      deadPerson.cash = 0;
    }
    for (const hid of ownedHomes) {
      w.owners[hid] = heir.id;
      if (heir.home == null) heir.home = hid;
    }
    for (const l of ownedPlots) {
      l.owner = heir.id;
      if (S[l.id]) S[l.id].boss = heir.id;
    }
    w.lifeStats.inheritances += 1;
    const summary = [
      cashAmt > 0 ? `存款 ¥${cashAmt}` : '',
      ownedHomes.length ? `${ownedHomes.length} 套房产` : '',
      ownedPlots.length ? `${ownedPlots.length} 处店铺` : '',
    ].filter(Boolean).join('、');
    log('生死', `📜 遗产继承：${deadPerson.name} 离世后，由 ${heir.name} 依法继承了 ${summary}。`, heir, deadPerson, 53);
    heir.memory?.push({ t: w.t, kind: '生死', msg: `继承了已故亲友 ${deadPerson.name} 留下的 ${summary}` });
    aiAuto?.emitInteraction(heir, null, { aBubble: `一定会珍惜 ${deadPerson.name} 留下的 ${summary}…`, aAction: '办理遗产继承', kind: '生死', msg: '', place: 53, duration: 16 });
    aiAuto?.triggerReflection(heir, `亲友 ${deadPerson.name} 离世，我依法继承了 ${summary}`, '继承遗产');
  } else {
    if (cashAmt > 0 && S[53]) {
      S[53].cash = (S[53].cash || 0) + cashAmt;
      deadPerson.cash = 0;
    }
    for (const l of ownedPlots) l.closed = true;
    log('生死', `📜 遗产归公：${deadPerson.name} 无直系继承人，遗留资产（¥${cashAmt}）已纳入拾光城公益基金。`, deadPerson, null, 53);
  }
}

// 1) 政府有限低保救急：每人终生最多只发 3 次少量生活补贴（每次 ¥25），领满 3 次后政府不再发放，必须自力更生！
function fiscalRebalance(w, log, financeFx) {
  const S = w.shops || [];
  const P = w.people || [];
  const treasury = S[53];
  if (!treasury || (treasury.cash || 0) < ECONOMY.relief) return;

  // A) 对贫困成年居民（cash < 10 且饥饿或赤贫）直接发放现金扶持 ¥100，每人严格最多 3 次；满 3 次仍贫困不再扶持！
  const needy = P.filter(p => !p.dead && p.age >= 18 && !p.prison && (p.cash || 0) < 10 && ((p.food || 100) <= 40 || (p.cash || 0) <= 2));
  let paidSum = 0;
  let helpedCount = 0;
  for (const p of needy) {
    const used = p.reliefCount || 0;
    if (used >= 3) {
      if (!p.reliefExhausted) {
        p.reliefExhausted = true;
        p.memory?.push({ t: w.t, kind: '政务', msg: '已领满 3 次现金扶持，政府不再发钱，必须自己想办法活下去' });
        log('政务', `⛔ 扶持停发：${p.name} 已领满 3 次政府现金扶持，现仍贫困市政府不再扶持，需靠自己谋生！`, p, null, 53);
      }
      continue;
    }
    if (helpedCount >= 10) break;
    const grant = ECONOMY.relief;
    if (treasury.cash < grant) break;
    treasury.cash -= grant;
    p.cash = (p.cash || 0) + grant;
    financeFx?.(53,p,grant,'政府现金扶持');
    p.reliefCount = used + 1;
    paidSum += grant;
    helpedCount++;
    p.memory?.push({ t: w.t, kind: '政务', msg: `领到政府第 ${p.reliefCount}/3 次现金扶持 ¥${grant}（仅剩 ${3 - p.reliefCount} 次机会）` });
    log('政务', `💰 政府现金扶持：向贫困居民 ${p.name} 直接发放第 ${p.reliefCount}/3 次现金扶持 ¥${grant}（剩余可领 ${3 - p.reliefCount} 次）。`, p, null, 53);
  }

  // B) 仅当财政宽裕（>= 2500）时给公职人员发津贴
  if (treasury.cash >= 2*ECONOMY.publicReserve) {
    const staff = P.filter(p => !p.dead && /警察|民警|消防员|医生|教师|审批员|监察员/.test(p.job || '')).slice(0, 15);
    for (const s of staff) {
      if (treasury.cash < ECONOMY.publicReserve) break;
      const stipend = ECONOMY.publicStipend;
      treasury.cash -= stipend;
      s.cash = (s.cash || 0) + stipend;
      financeFx?.(53,s,stipend,'公职津贴');
      paidSum += stipend;
    }
  }

  if (paidSum > 0) w.lifeStats.subsidiesPaid += paidSum;
}

const IS_PUBLIC_ROLE = job => /警察|民警|消防员|法官|审批员|监察员/.test(String(job || ''));

// 2) 僵尸空铺法拍与低价盘活（彻底消灭永久倒闭死店！严格遵守公私分离，公职不得竞拍）
function reviveClosedShops(w, log) {
  const P = w.people || [];
  const S = w.shops || [];
  const closedList = (w.plots || []).filter(l => l.closed && l.open && l.kind >= 3);
  if (!closedList.length) return;

  const usedNames = new Set((w.plots || []).map(x => x.name));
  let revived = 0;
  for (const l of closedList.slice(0, 3)) {
    const buyer = P.find(p =>
      !p.dead && p.age >= 20 && !p.prison && !IS_PUBLIC_ROLE(p.job) &&
      !(w.blacklist || []).includes(p.id) &&
      (p.cash || 0) >= 160 &&
      (w.plots || []).filter(x => x.owner === p.id && !x.closed).length < 2
    );
    if (!buyer) break;
    const auctionPrice = 135;
    buyer.cash -= auctionPrice;
    if (S[53]) S[53].cash = (S[53].cash || 0) + auctionPrice;

    const oldName = l.name;
    const nextIk = pickScarceIndustry(w,getIndustry(l.industryKey).mode);
    const ind = getIndustry(nextIk);
    const newName = generateBrandName(nextIk, usedNames);

    l.closed = false;
    l.owner = buyer.id;
    l.industryKey = nextIk;
    l.name = newName;
    l.rating = 78;
    l.complaints = [];
    l.profit = 0;
    l.salesDay = null;
    l.supplyDay = null;
    l.visitorsToday = 0;
    l.source = ind.mode === 'service' ? `${ind.label} · ${ind.services[0]}` : `${ind.label} · 生产${ind.product}`;
    l.buyer = ind.audienceLabel;
    if (B[l.id]) B[l.id].name = newName;
    if (S[l.id]) {
      S[l.id].boss = buyer.id;
      S[l.id].cash = 110;
      S[l.id].stock = {};
      S[l.id].price = ind.defaultPrice;
    }
    buyer.lifePath = '野心逐梦';
    const ownCnt = (w.plots || []).filter(x => x.owner === buyer.id && !x.closed && x.kind >= 3).length;
    buyer.job = ownCnt >= 2 ? '商业大亨' : newName.slice(0, 6) + '老板';
    w.lifeStats.auctionsRevived += 1;
    revived++;
    log('经营', `🔨 法拍盘活空铺：${buyer.name} 以 ¥${auctionPrice} 拍下停业旧址「${oldName}」，翻新重启为「${newName}」（${ind.label}）！`, buyer, null, l.id);
  }
  if(revived)townMap(w.plots,w.skyIslands);
}

// 3) 真实意外、工伤、过劳、重病探病与死亡闭环（晕厥/重伤/急症一律原地倒地呼叫真 120 救护车，绝不自己走或骑车！）
function lifeRisksAndMortality(w, log, go, die, call120) {
  const P = w.people || [];
  const alive = P.filter(p => !p.dead);
  if (alive.length < 30) return; // 极端低人口保护

  // A) 过劳晕倒与高危工伤（严格收紧阈值：仅极端透支 energy<=4 且饥饿才偶发晕厥，避免满大街频发晕倒！）
  const working = alive.filter(p => p.age >= 18 && !p.prison && !p.ill && !p.emergency && !['睡觉', '午睡'].includes(p.action));
  const faintingNow = alive.filter(p => p.awaitingHelp || p.ill === '过劳晕厥').length;
  const exhausted = faintingNow < 1 ? working.find(p => !p.resting&&p.overworkMinutes>=60&&p.energy<=4&&p.food<30&&chance(0.035)) : null;
  if (exhausted) {
    w.lifeStats.accidents += 1;
    if (call120) call120(exhausted, '过劳晕厥', 30, false);
    else { exhausted.ill = '过劳晕厥'; exhausted.health = Math.max(18, (exhausted.health || 70) - 30); }
    log('健康', `⚠️ 过劳晕倒：${exhausted.name} 连续透支体力倒在路边，亟待路人发现并拨打 120 施救！`, exhausted, null, exhausted.at ?? 1);
  }

  const highRiskWorkers = working.filter(p => /煤矿|钢铁|建材|维修|消防|工匠/.test(p.job || ''));
  if (faintingNow < 1 && highRiskWorkers.length && chance(0.006)) {
    const worker = pick(highRiskWorkers);
    const severe = chance(0.25);
    w.lifeStats.workInjuries += 1;
    if (severe && chance(0.22)) {
      log('生死', `💔 重大工伤意外：${worker.name}（${worker.job}）在作业中遭遇严重事故，经急救无效不幸离世。`, worker, null, worker.inside ?? worker.at);
      suggestVideo(w, {
        authorId: null, authorName: '拾光城民生播报', authorJob: '媒体', city: '拾光城',
        title: `哀悼！${worker.job}${worker.name}遭遇工伤意外不幸离世`,
        caption: `安全生产警钟长鸣！${worker.name}在岗位上发生意外离世，市政已介入核查安全隐患并发放抚恤金。`,
        tag: '现场直击', intent: 'news', placeId: worker.inside ?? worker.at,
      });
      die(worker, '作业工伤意外');
      return;
    } else {
      const comp = Math.min(w.insurancePool || 0, severe ? 160 : 70);
      if (comp > 0) { w.insurancePool -= comp; worker.cash = (worker.cash || 0) + comp; }
      if (severe && call120) {
        call120(worker, '重度工伤', 46);
      } else {
        worker.ill = '轻度工伤';
        worker.health = Math.max(25, (worker.health || 80) - 24);
        if (go) go(worker, 1, w.t, '🩹 轻伤就医 · ');
      }
      log('健康', `🩹 职业工伤：${worker.name}（${worker.job}）作业时发生${severe ? '重度工伤，已呼叫 120 急救' : '轻度工伤，前往医院包扎'}${comp ? `（医保/工伤险赔付 ¥${comp}）` : ''}。`, worker, null, 1);
    }
  }

  // B) 真实生活意外（突发急症 / 严重车祸 / 老年自然衰老）：让城市里有真实的生老病死
  if (chance(0.006)) {
    // 高龄居民（>= 68 岁）自然衰老或突发心脑血管急症
    const elders = alive.filter(p => p.age >= 68 && !p.emergency);
    if (elders.length && chance(0.55)) {
      const old = pick(elders);
      if (old.health < 45 || chance(0.32)) {
        log('生死', `🕯️ 自然离世：${old.age} 岁的 ${old.name} 因突发心脑血管急症，经抢救无效安详离世。`, old, null, 1);
        die(old, '高龄突发急症');
        return;
      } else {
        if (call120) call120(old, '心脑血管急症', 42, false);
        else { old.ill = '心脑血管急症'; old.health = Math.max(12, (old.health || 60) - 42); }
        log('健康', `🚨 突发急症：${old.age} 岁的 ${old.name} 突发心脑血管急症倒地，急需路人帮忙拨打 120！`, old, null, old.at ?? 1);
      }
    } else {
      // 极小概率普通市民突发致命意外（严重车祸 / 失足坠落 / 突发急症）
      const unlucky = pick(alive.filter(p => p.age >= 18 && !p.prison && !p.emergency));
      if (unlucky) {
        w.lifeStats.accidents += 1;
        const fatal = chance(0.28);
        const cause = pick(['严重交通事故', '突发急性心梗', '意外高空坠物']);
        if (fatal) {
          log('生死', `💔 意外离世：${unlucky.age} 岁的 ${unlucky.name}（${unlucky.job}）不幸遭遇「${cause}」，抢救无效离世。`, unlucky, null, unlucky.inside ?? unlucky.at);
          suggestVideo(w, {
            authorId: null, authorName: '拾光城民生播报', authorJob: '媒体', city: '拾光城',
            title: `突发哀讯：市民${unlucky.name}因「${cause}」不幸离世`,
            caption: `人生无常，${unlucky.age}岁的${unlucky.job}${unlucky.name}今日遭遇${cause}离世，提醒全城居民注意出行与身体健康。`,
            tag: '平安播报', intent: 'news', placeId: 1,
          });
          die(unlucky, cause);
          return;
        } else {
          if (call120) call120(unlucky, cause + '重伤', 50, false);
          else { unlucky.ill = cause + '重伤'; unlucky.health = Math.max(14, (unlucky.health || 80) - 50); }
          log('健康', `🚑 突发意外：${unlucky.name} 遭遇「${cause}」倒在路边，等待过路市民发现并呼叫 120！`, unlucky, null, unlucky.at ?? 1);
        }
      }
    }
  }

  // C) 亲友探病闭环：住院重病居民的伴侣或好友主动去医院探望
  const inHospital = alive.filter(p => p.inside === 1 && p.ill && (p.health || 100) < 60);
  if (inHospital.length && chance(0.4)) {
    const patient = pick(inHospital);
    const visitor = (patient.partner != null && P[patient.partner] && !P[patient.partner].dead)
      ? P[patient.partner]
      : alive.find(x => x.id !== patient.id && x.age >= 16 && !x.duty && !x.emergency && (patient.rel?.[x.id]?.like || 0) >= 18);
    if (visitor && visitor.inside !== 1 && go) {
      go(visitor, 1, w.t, `💐 去医院探望 ${patient.name} · `);
      patient.mood = Math.min(100, (patient.mood || 50) + 12);
      log('日常', `💐 医院探病：${visitor.name} 得知 ${patient.name} 因「${patient.ill}」住院，专程赶往拾光医院探望照料。`, visitor, patient, 1);
    }
  }
}

// 4) 人性冲突闭环：感情裂痕离婚分产 + 债务逾期法院强执 + 见义勇为表彰
function socialDramaTick(w, log, go, financeFx) {
  const P = w.people || [];
  const S = w.shops || [];

  // A) 伴侣感情裂痕 -> 主动提出分手/离婚，平分共同存款并妥善安排住处
  const couples = P.filter(p => !p.dead && p.partner != null && p.id < p.partner);
  const dayReview = w.t % 1440 === 890;
  for (const a of couples) {
    const b = P[a.partner];
    if (!b || b.dead) continue;
    a.rel ??= {}; b.rel ??= {};
    // 开局夫妻可能只有婚姻关系而没有初始化双向好感，按稳定伴侣基线补齐，避免误判为感情破裂。
    const ra = a.rel[b.id] ??= {like: 45, trust: 40, love: 45, talks: 1 };
    const rb = b.rel[a.id] ??= {like: 45, trust: 40, love: 45, talks: 1 };
    const trust = ((ra.trust ?? 30) + (rb.trust ?? 30)) / 2, like = ((ra.like ?? 0) + (rb.like ?? 0)) / 2;
    const jailed = (a.prison?.until > w.t) || (b.prison?.until > w.t);
    let reason = null;
    if (dayReview) {
      const missed = (ra.misses || 0) + (rb.misses || 0);
      const avoid = (ra.avoidUntil || 0) > w.t || (rb.avoidUntil || 0) > w.t;
      const stressed = jailed || trust < 8 || like < 12 || missed >= 2 || avoid;
      const happy = !jailed && !avoid && like >= 32 && trust >= 24;
      let strain = Math.max(ra.relationshipStrain || 0, rb.relationshipStrain || 0);
      if (happy) strain = Math.max(0, strain - 2);
      else if (stressed || like < 20 || trust < 10) strain += 2;
      else strain = Math.max(0, strain - 1);
      ra.relationshipStrain = rb.relationshipStrain = strain;
      if (strain >= 12 || strain >= 8 && chance(0.25)) reason = jailed ? '一方违法入狱导致感情破裂' : missed >= 2 ? '多次失约与矛盾让彼此失去信任' : '长期相处不睦，双方决定主动结束这段关系';
    }
    if (!reason && trust <= -12 && chance(0.35)) reason = '长期缺乏信任与矛盾激化';
    if (reason) {
      const total = Math.max(0, Math.floor(a.cash || 0)) + Math.max(0, Math.floor(b.cash || 0));
      const half = Math.floor(total / 2);
      a.cash = half + total % 2; b.cash = half;
      const sharedHome = a.home === b.home ? a.home : null;
      let leaving = b;
      if (sharedHome != null) {
        const owner = P[w.owners?.[sharedHome]];
        const hasMinor = x => P.some(c => !c.dead && c.age < 18 && (c.parents || []).includes(x.id) && c.home === sharedHome);
        if (owner === b || owner !== a && (hasMinor(b) && !hasMinor(a) || !hasMinor(a) && !hasMinor(b) && (b.cash || 0) > (a.cash || 0))) leaving = a;
        const homes = Object.keys(w.owners || {}).map(Number).filter(id => id !== sharedHome && B[id] && houseId(id));
        const occupancy = id => P.filter(p => !p.dead && p.home === id).length;
        const ownAlt = homes.filter(id => w.owners[id] === leaving.id).sort((x, y) => occupancy(x) - occupancy(y))[0];
        const rentable = homes.filter(id => occupancy(id) < Math.max(1, homeCapacity(B[id]))).sort((x, y) => occupancy(x) - occupancy(y))[0];
        leaving.home = ownAlt ?? rentable ?? null;
      }
      a.partner = null; b.partner = null;
      delete a.since; delete b.since; delete a.courting; delete b.courting; delete a.courtingSince; delete b.courtingSince; delete a.lastDateAt; delete b.lastDateAt;
      ra.relationshipStrain = rb.relationshipStrain = 0;
      ra.avoidUntil = rb.avoidUntil = w.t + 7 * 1440;
      a.mood = Math.max(0, (a.mood || 50) - 12); b.mood = Math.max(0, (b.mood || 50) - 12);
      w.lifeStats.divorces += 1;
      log('家庭', `💔 主动离婚：${a.name} 与 ${b.name} 因${reason}在政务大厅办理离婚，共同存款 ¥${total} 平分（各得约 ¥${half}），${leaving.name}${leaving.home != null ? '搬入' + B[leaving.home].name : '暂时另寻住处'}。`, a, b, 53);
      log('情感', `💔 ${a.name} 与 ${b.name} 正式分开，未来仍可各自重新择偶组建新家庭。`, a, b, 53);
      break;
    }
  }

  // B) 私人债务逾期 -> 法院强制执行或列入失信黑名单
  for (let i = w.debts.length - 1; i >= 0; i--) {
    const d = w.debts[i];
    if (w.t < d.dueAt) continue;
    const debtor = P[d.to], creditor = P[d.from];
    if (!debtor || debtor.dead || !creditor || creditor.dead) { w.debts.splice(i, 1); continue; }
    if ((debtor.cash || 0) >= d.amount) {
      debtor.cash -= d.amount;
      creditor.cash = (creditor.cash || 0) + d.amount;
      financeFx?.(debtor, creditor, d.amount, '到期归还私人借款');
      log('法治', `✅ 债务清偿：${debtor.name} 按期归还 ${creditor.name} 借款 ¥${d.amount}。`, debtor, creditor, 8);
      w.debts.splice(i, 1);
    } else {
      // 起诉到法院强制执行
      const seized = Math.min(debtor.cash || 0, d.amount);
      debtor.cash -= seized;
      creditor.cash = (creditor.cash || 0) + seized;
      const newlyBlacklisted = !w.blacklist.includes(debtor.id);
      if (newlyBlacklisted) w.blacklist.push(debtor.id);
      financeFx?.(debtor, creditor, seized, '法院划扣私人欠款');
      d.amount -= seized;
      if (seized || newlyBlacklisted) {
        log('法治', `⚖ 法院强制执行：${debtor.name} 向 ${creditor.name} 偿还 ¥${seized}，仍欠 ¥${d.amount}，已列为失信被执行人。`, debtor, creditor, 53);
      }
      d.dueAt = w.t + 1440;
    }
  }

  // C) 见义勇为闭环：遇到正在进行的治安/火灾事件时，勇敢热心市民出手相助
  const activeDanger = (w.incidents || []).find(inc => inc.stage !== 'resolved' && ['fire', 'crime'].includes(inc.kind) && !inc.heroDone);
  if (activeDanger && chance(0.45)) {
    const hero = P.find(p => !p.dead && p.age >= 18 && !p.duty && !p.prison && ['热心', '开朗'].includes(p.trait) && (p.moral ?? 80) >= 70);
    if (hero) {
      activeDanger.heroDone = true;
      w.lifeStats.heroicActs += 1;
      const hurt = chance(0.3);
      const reward = 120;
      if (S[53] && S[53].cash >= reward) { S[53].cash -= reward; hero.cash = (hero.cash || 0) + reward; }
      hero.mood = Math.min(100, (hero.mood || 70) + 18);
      if (hurt) {
        hero.ill = '见义勇为轻伤';
        hero.health = Math.max(30, (hero.health || 90) - 25);
        if (go) go(hero, 1, w.t, '🚑 见义勇为负伤就医 · ');
      }
      log('政务', `🏅 见义勇为表彰：市民 ${hero.name} 在「${activeDanger.kind === 'fire' ? '火场救援' : '制止歹徒'}」中挺身而出${hurt ? '（轻微负伤已送医）' : ''}，市政府奖励 ¥${reward} 并全城通报表扬！`, hero, null, activeDanger.placeId ?? 53);
      suggestVideo(w, {
        authorId: null, authorName: '拾光城官微', authorJob: '政务', city: '拾光城',
        title: `点赞城市英雄！${hero.name}见义勇为获市政府奖励 ¥${reward}`,
        caption: `危急时刻挺身而出！热心市民${hero.name}勇敢协助处置突发险情，向拾光城的正能量致敬！`,
        tag: '城市新政', intent: 'news', placeId: activeDanger.placeId ?? 53,
      });
    }
  }

  // D) 动态更新人生轨迹标签
  for (const p of P) {
    if (p.dead || p.age < 18) continue;
    if (p.prison?.until > w.t || (p.moral ?? 80) < 35) p.lifePath = '危险暗面';
    else if ((p.cash || 0) >= 500 || (w.plots || []).some(l => l.owner === p.id && !l.closed && l.kind >= 3)) p.lifePath = '野心逐梦';
    else if ((p.cash || 0) <= 20 || p.home == null || w.blacklist.includes(p.id)) p.lifePath = '逆境挣扎';
    else p.lifePath = '安稳平凡';
  }
}

// 5) AI 全能生存工具箱执行器：DeepSeek 大脑通过 JSON 返回 actionTool:{tool, ...} 直接调用真实世界！
export function executeAgentTool(w, p, toolObj, { log, go, city, relation, financeFx }) {
  if (!toolObj || typeof toolObj !== 'object' || !p || p.dead) return false;
  const tName = String(toolObj.tool || '').trim();
  if (p.prison?.until > w.t && !(tName === 'escape_prison' && p.prison?.escort)) return false;
  ensureLifeState(w);
  const P = w.people || [];
  const S = w.shops || [];
  if (tName === 'set_state') {
    const n = key => Number.isFinite(Number(toolObj[key])) ? Number(toolObj[key]) : null;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const before = { cash: p.cash || 0, debt: typeof p.loan === 'object' && p.loan ? p.loan.balance || 0 : Number(p.loan) || 0 };
    const cashDelta = n('cashDelta');
    if (cashDelta != null) p.cash = Math.max(0, (p.cash || 0) + Math.trunc(cashDelta));
    const debt = n('debt');
    if (debt != null && debt >= 0) p.loan = debt ? { principal: debt, balance: debt, missed: 0, since: w.t } : undefined;
    for (const key of ['food', 'energy', 'mood', 'health', 'moral']) {
      const value = n(key);
      if (value != null) p[key] = clamp(Math.trunc(value), 0, 100);
    }
    if (typeof toolObj.ill === 'string' && toolObj.ill.trim()) p.ill = toolObj.ill.trim().slice(0, 30);
    else if (toolObj.ill === null || toolObj.ill === false) delete p.ill;
    for (const key of ['goal', 'trait', 'hobby', 'job', 'reason']) {
      if (typeof toolObj[key] === 'string' && toolObj[key].trim()) p[key] = toolObj[key].trim().slice(0, 40);
    }
    const afterDebt = typeof p.loan === 'object' && p.loan ? p.loan.balance || 0 : Number(p.loan) || 0;
    log('神谕', `✨ 神谕改变了 ${p.name} 的现实状态：现金 ¥${Math.round(before.cash)}→¥${Math.round(p.cash || 0)}，债务 ¥${Math.round(before.debt)}→¥${Math.round(afterDebt)}。`, p, null, p.inside ?? p.at);
    return true;
  }
  if (tName === 'escape_prison') {
    if (!p.prison || !p.prison.escort) return false;
    const remain = Math.max(120, (p.prison.until || w.t + 360) - w.t);
    p.prison.escaped = true;
    p.prison.escort = null;
    p.prison.remainWhenEscaped = remain;
    p.action = '🏃 趁就医押送越狱潜逃';
    w.wanted ??= [];
    if (!w.wanted.some(x => x.id === p.id && x.active)) {
      w.wanted.push({ id: p.id, name: p.name, crime: '押送就医途中越狱潜逃', reward: 50, since: w.t, active: true });
    }
    if (go) go(p, pick([11, 42, 43]), w.t, '🏃 越狱潜逃 · ');
    p.memory?.push({ t: w.t, kind: '法治', msg: '趁押送就医机会挣脱逃跑，已被全城通缉（若被抓回刑期直接翻倍！）' });
    log('治安', `🚨 重大越狱通缉！在押人员 ${p.name} 趁押送就医离开高墙伺机挣脱逃跑！警方已发布全城通缉令（悬赏 ¥50，抓获后剩余刑期翻倍）！`, p, null, 9);
    if (!w.network?.outage) {
      suggestVideo(w, {
        authorId: null, authorName: '拾光警方官微', authorJob: '警方通报', city: '拾光城',
        title: `【全城通缉】越狱逃犯 ${p.name} 就医途中脱逃，见者速报警！`,
        caption: `犯罪嫌疑人 ${p.name} 趁押送就医逃脱监管，已启动全城布控，提供有效线索奖 ¥50，抓获后刑期翻倍！`,
        tag: '警方通缉', intent: 'news', placeId: 9, subjectId: p.id, exposureTone: 'negative',
      }, log);
    }
    return true;
  }

  if (tName === 'beg_money') {
    const candidates = P.filter(x => x && x.id !== p.id && !x.dead && x.age >= 18 && !(x.prison?.until > w.t) && ((x.cash || 0) >= 18 || (x.bag?.面包 || 0) > 0 || (x.bag?.便当 || 0) > 0));
    const target = (Number.isInteger(toolObj.targetId) && P[toolObj.targetId] && !P[toolObj.targetId].dead) ? P[toolObj.targetId] : (candidates.length ? pick(candidates) : null);
    if (!target) return false;
    const [rP, rT] = [relation(p, target), relation(target, p)];
    const softHeart = target.trait === '热心' || target.trait === '温和' || (rT.like || 0) >= 10 || chance(0.42);
    if (softHeart) {
      const give = Math.min(target.cash || 0, 6 + rand(12));
      if (give > 0) {
        target.cash -= give;
        p.cash = (p.cash || 0) + give;
        p.mood = Math.min(100, (p.mood || 50) + 6);
        rT.trust = Math.max(-50, (rT.trust || 0) - 2);
        p.action = '向人要钱度日';
        log('民生', `🙏 讨钱蹭饭：${p.name} 向 ${target.name} 开口要生活费，${target.name} 心软给了 ¥${give}。`, p, target, p.inside ?? p.at);
        return true;
      }
      const foodKey = ['便当', '面包', '蔬菜', '水果'].find(k => (target.bag?.[k] || 0) > 0);
      if (foodKey) {
        target.bag[foodKey] -= 1;
        p.food = Math.min(100, (p.food || 30) + 55);
        p.starved = 0;
        log('民生', `🍚 蹭饭充饥：${p.name} 向 ${target.name} 讨了份${foodKey}吃下，总算垫了肚子。`, p, target, p.inside ?? p.at);
        return true;
      }
    }
    p.mood = Math.max(0, (p.mood || 50) - 5);
    rT.like = Math.max(-50, (rT.like || 0) - 4);
    log('日常', `🙅 要钱被拒：${p.name} 找 ${target.name} 要钱，被 ${target.name} 拒绝了：「好手好脚的自己去打工啊！」`, p, target, p.inside ?? p.at);
    return true;
  }

  if (tName === 'part_time') {
    if (p.age < 18 || (p.energy ?? 60) <= 30) return false;
    const pay = Math.max(90,Math.round(salaryFor({...p,job:'临时工'}).day*.75))+rand(35);
    const receipt=payWage(w,p,'临时雇主',pay,financeFx,'零工劳务报酬');
    p.energy = Math.max(0, (p.energy ?? 60) - 18);
    p.action = '打零工赚钱';
    log('经营', `💪 AI 自主求生：${p.name} 主动去打零工实收 ¥${receipt.net}（余额 ¥${Math.round(p.cash)}）。`, p, null, p.inside ?? p.at);
    return true;
  }

  if (tName === 'find_job') {
    if (p.age < 18) return false;
    const openBiz = (w.plots || []).filter(l => l.open && !l.closed && l.kind >= 3 && l.owner !== p.id);
    if (openBiz.length) {
      const target = pick(openBiz);
      const ind = getIndustry(target.industryKey);
      p.job = ind.label + '专员';
      p.site = target.id;
      if (go) go(p, target.id, w.t, '💼 主动入职新工作 · ');
      log('招工', `💼 AI 自主求职：${p.name} 主动应聘进入「${target.name}」担任${p.job}！`, p, P[target.owner], target.id);
      return true;
    }
    return false;
  }

  if (tName === 'quit_job') {
    if (p.job === '待业' || p.job === '学生') return false;
    const oldJob = p.job;
    p.job = '待业';
    p.site = 11;
    log('日常', `🚪 AI 自主辞职：${p.name} 决定辞去「${oldJob}」工作，重新寻找人生方向。`, p, null, p.inside ?? p.at);
    return true;
  }

  if (tName === 'rent_home') {
    if (p.home != null || (p.cash || 0) < ECONOMY.rent[0]) return false;
    const openHomes = Object.keys(w.owners || {}).map(Number).filter(id => B[id] && P.filter(x => !x.dead && x.home === id).length < (B[id].kind === 2 ? 6 : 3));
    if (!openHomes.length) return false;
    const hid = pick(openHomes);
    const owner=P[w.owners[hid]];
    if(!owner||owner.dead)return false;
    const rent=ECONOMY.rent[B[hid].kind]??ECONOMY.rent[0];
    if(p.cash<rent)return false;
    p.cash-=rent;owner.cash+=rent;
    financeFx?.({name:p.name,placeId:hid},{name:owner.name,placeId:hid},rent,'首月房租');
    budgetEntry(p,w.t,'rent',rent);budgetEntry(owner,w.t,'income',rent);
    p.home=hid;p.lease={home:hid,rent,due:w.t+30*1440};
    log('住房', `🏠 ${p.name} 支付首月租金 ¥${rent}，搬进「${B[hid].name}」。`,p,owner,hid);
    return true;
  }

  if (tName === 'bank_loan') {
    if (p.age<18 || !S[8]) return false;
    if (w.blacklist.includes(p.id)) {
      log('法治', `🚫 贷款被拒：${p.name} 因在法院失信名单中，银行拒绝放款！`, p, null, 8);
      return false;
    }
    const amt = Math.min(ECONOMY.bankLoanMax,Math.max(ECONOMY.bankLoanMin,Math.round(Number(toolObj.amount)||ECONOMY.bankLoanDefault)));
    if ((S[8]?.cash || 0) < amt) return false;
    S[8].cash -= amt;
    p.cash = (p.cash || 0) + amt;
    const addBal=Math.round(amt*(1+ECONOMY.loanInterest));
    if (p.loan && typeof p.loan === 'object') {
      p.loan.principal = (p.loan.principal || 0) + amt;
      p.loan.balance = (p.loan.balance || 0) + addBal;
      if(p.loan.nextDueAt!=null)p.loan.installment=(p.loan.installment||0)+Math.ceil(addBal/12);
    } else {
      const previous = Math.max(0,Number(p.loan)||0);
      p.loan = { principal: previous+amt, balance: previous+addBal, missed: 0, since: w.t, nextDueAt:w.t+30*1440, installment:Math.ceil((previous+addBal)/12) };
    }
    financeFx?.(8,p,amt,'银行贷款放款');
    log('交易', `🏦 银行贷款：${p.name} 向银行申请创业/周转贷款 ¥${amt}（当前待还 ¥${p.loan.balance}）。`, p, null, 8);
    return true;
  }

  if (tName === 'bank_repay') {
    const due = typeof p.loan === 'object' && p.loan ? (p.loan.balance || 0) : (Number(p.loan) || 0);
    if (!S[8] || p.age<18 || due<=0) return false;
    const pay=toolObj.amount??Math.min(due,Math.floor(p.cash*.6));
    if (!Number.isFinite(pay)||pay<=0||pay>due||pay>p.cash||(toolObj.amount==null&&p.cash<30)) return false;
    p.cash -= pay;
    const left = Math.max(0, due - pay);
    if (left <= 0) delete p.loan;
    else if (typeof p.loan === 'object') { p.loan.balance = left; p.loan.missed = 0; }
    else p.loan = { principal: left, balance: left, missed: 0, since: w.t };
    S[8].cash += pay;
    financeFx?.(p,8,pay,'归还银行贷款');
    log('交易', `🏦 归还银行贷款：${p.name} 向银行偿还贷款 ¥${pay}（剩余 ¥${left}）。`, p, null, 8);
    return true;
  }

  if (tName === 'open_shop') {
    if (IS_PUBLIC_ROLE(p.job) || w.blacklist.includes(p.id) || (p.cash || 0) < 150) return false;
    const decision=city?.chooseSite(p,null,toolObj.industryKey||null)
    if(!decision)return false
    const closedPlot=decision.cell.closed?decision.cell:null
    const ik=decision.ik
    const ind = getIndustry(ik);
    if (closedPlot) {
      const fee = 135;
      p.cash -= fee;
      if (S[53]) S[53].cash += fee;
      const used = new Set((w.plots || []).map(x => x.name));
      const newName = generateBrandName(ik, used);
      closedPlot.closed = false; closedPlot.owner = p.id; closedPlot.industryKey = ik;
      closedPlot.name = newName; closedPlot.rating = 80; closedPlot.complaints = [];
      Object.assign(B[closedPlot.id],{name:newName,industryKey:ik,closed:false})
      closedPlot.kind=ind.baseKind;B[closedPlot.id].kind=ind.baseKind
      if (S[closedPlot.id]) { S[closedPlot.id].boss = p.id; S[closedPlot.id].cash = 100; S[closedPlot.id].stock = {}; S[closedPlot.id].price = ind.defaultPrice; }
      log('经营', `🚀 AI 自主创业：${p.name} 拍下空铺并亲自创办「${newName}」（${ind.label}）！`, p, null, closedPlot.id);
      return true;
    }
    if (city?.build) {
      return city.build(p, ind.baseKind, false, null, ik);
    }
    return false;
  }

  if (tName === 'see_doctor') {
    if (go) go(p, 1, w.t, '🏥 主动去医院就医 · ');
    log('健康', `🏥 AI 自主就医：${p.name} 感到身体不适，主动前往拾光医院挂号看病。`, p, null, 1);
    return true;
  }

  if (['lend_money','transfer_money','repay_personal'].includes(tName)) {
    const rawId=toolObj.targetId;
    const targetId=typeof rawId==='string'&&/^\d+$/.test(rawId)?Number(rawId):rawId;
    const q=Number.isInteger(targetId)?P[targetId]:undefined;
    if (p.age<18||!q||q.dead||q.id===p.id||(q.prison?.until>w.t&&!q.prison.escaped)) return false;
    const lending=tName==='lend_money',repayment=tName==='repay_personal';
    const amt=lending?Math.min(ECONOMY.privateLoanMax,Math.max(ECONOMY.privateLoanMin,Math.round(Number(toolObj.amount)||ECONOMY.privateLoanDefault))):toolObj.amount;
    if (!Number.isSafeInteger(amt)||amt<=0||(p.cash||0)<amt+(lending?20:0)||(lending&&q.age<18)) return false;
    if (repayment) {
      const debts=w.debts.filter(d=>d.to===p.id&&d.from===q.id&&d.amount>0);
      if (debts.reduce((total,d)=>total+d.amount,0)<amt) return false;
      let left=amt;
      for (const debt of debts) {
        const paid=Math.min(left,debt.amount);
        debt.amount-=paid;left-=paid;
        if (!left) break;
      }
      w.debts=w.debts.filter(d=>d.amount>0);
    }
    p.cash-=amt;q.cash=(q.cash||0)+amt;
    if (lending) {
      w.debtSeq=(w.debtSeq||0)+1;
      w.debts.push({id:'d'+w.t+'-'+p.id+'-'+w.debtSeq,from:p.id,to:q.id,amount:amt,dueAt:w.t+1440*(amt<=500?3:30)});
      if (relation) {
        const r=relation(q,p);
        r.trust=Math.min(100,(r.trust||0)+12);r.like=Math.min(100,(r.like||0)+10);
      }
    }
    const label=lending?'私人借款':repayment?'归还私人借款':'居民转账';
    financeFx?.(p,q,amt,label);
    log('交易',`${label}：${p.name} 向 ${q.name} 支付 ¥${amt}${lending?`（${amt<=500?3:30} 天后到期）`:''}。`,p,q,p.inside??p.at);
    return true;
  }

  if (tName === 'call_police') {
    const suspect = Number.isInteger(Number(toolObj.targetId)) ? P[Number(toolObj.targetId)] : null;
    w.cases ??= [];
    w.cases.push({ kind: '市民举报', site: p.inside ?? p.at ?? 11, t: w.t, suspect: suspect?.id ?? p.id, victim: p.id, amount: 0, seen: true, caller: p.id });
    log('报警', `📞 AI 自主报警：${p.name} 主动向拾光警局报案${suspect ? `，举报 ${suspect.name} 涉嫌违法` : ''}！`, p, suspect, 9);
    return true;
  }

  if (tName === 'dark_act') {
    // 当 AI 基于极度贫困/仇恨/贪婪自主决定走歪路 -> 完整接入治安/报警/通缉/判刑闭环！
    const target = Number.isInteger(Number(toolObj.targetId)) && P[Number(toolObj.targetId)] && !P[Number(toolObj.targetId)].dead && Number(toolObj.targetId) !== p.id
      ? P[Number(toolObj.targetId)]
      : P.find(x => !x.dead && x.id !== p.id && x.age >= 18 && (x.cash || 0) >= 30);
    if (!target) return false;
    p.moral = Math.max(0, (p.moral ?? 60) - 18);
    p.lifePath = '危险暗面';
    const actType = pick(['偷窃', '恶意勒索', '冲突伤人']);
    const amt = actType === '冲突伤人' ? 0 : Math.min(target.cash || 0, 25 + rand(45));
    if (actType === '冲突伤人') {
      target.health = Math.max(10, (target.health || 90) - 30);
      target.ill = '暴力外伤';
    }
    if (city?.report) city.report(actType, p, target, target.inside ?? target.at ?? 11, amt, true);
    log('治安', `🌑 AI 自主铤而走险：${p.name} 因内心失衡对 ${target.name} 实施「${actType}」${amt ? `（涉案 ¥${amt}）` : ''}，已触发警情！`, p, target, target.inside ?? target.at);
    return true;
  }

  return false;
}

  // 路人目击抉择（打120救人 vs 冷漠围观拍视频 vs 超时无人救死亡）+ 街头犯罪目击曝光闭环！
  function bystanderRescueAndExposeTick(w, log, die, dispatch120, observe) {
    const P = w.people || [];
    // 1) 处理所有倒地等待路人施救的患者
    for (const p of P) {
      if (p.dead || !p.emergency || !p.awaitingHelp) continue;
      const ah = p.awaitingHelp;
      const event = observe?.eventById.get(ah.eventId);
      // 黄金抢救窗口超时且没人打 120 -> 真实死亡！
      if (w.t >= ah.deadline) {
        observe?.record(event,p,'超时未获救');
        delete p.awaitingHelp;
        log('生死', `💔 延误抢救离世：${p.name} 因「${ah.ill}」倒地超过 90 分钟无人拨打 120，错过黄金抢救期不幸离世！`, p, null, p.at ?? 1);
        suggestVideo(w, {
          authorId: null, authorName: '拾光城民生播报', authorJob: '媒体', city: '拾光城',
          title: `痛心！${p.name}街头晕倒无人打120，延误抢救不幸离世`,
          caption: `全城反思！${p.name}因${ah.ill}倒地后未能及时获得路人施救离世，请大家遇到倒地路人务必第一时间拨打120！`,
          tag: '现场直击', intent: 'news', placeId: p.at ?? 1, eventId: event?.id,
        });
        die(p, ah.ill + '无人施救离世');
        continue;
      }
      // 现代城市应急感知兜底：路人前 30 分钟可选择施救、拍摄或离开，超时后街面求助系统自动定位派车。
      if (dispatch120 && w.t - ah.since >= 30) {
        dispatch120(p, null);
        log('急救', `📡 城市应急求助系统定位到倒地的 ${p.name}，自动联系急救中心派出 120。`, p, null, p.at ?? 1);
        continue;
      }
      // 寻找附近 240px 内的活人目击者
      const witnesses = P.filter(x =>
        !x.dead && x.id !== p.id && x.age >= 14 && !x.prison && !x.emergency &&
        !ah.seenBy.includes(x.id) && canWitness(x,p,150)
      );
      if (!witnesses.length) continue;
      const wit = pick(witnesses);
      ah.seenBy.push(wit.id);
      if(event)observe.evidence(wit,event,'目击')
      const choice=witnessChoice(wit,p)
      observe?.record(event,wit,choice==='施救'?'选择施救':choice==='拍摄'?'拍摄记录':'离开现场')
      if (choice==='施救') {
        // 路人选择施救：立刻拨打 120！
        if (dispatch120) dispatch120(p, wit);
        if (chance(0.62)) {
          // 顺手拍视频发声：正向曝光好心人或为晕倒打工人发声！
          const praiseHelper = chance(0.5);
          suggestVideo(w, {
            authorId: wit.id, authorName: wit.name, authorJob: wit.job, city: '拾光城',
            title: praiseHelper ? `正能量！刚刚在街上帮晕倒的${p.name}打了120` : `亲眼看到${p.name}过劳晕倒！大家打工千万别硬撑身体`,
            caption: praiseHelper
              ? `路过看到${p.name}因为「${ah.ill}」倒在地上，我第一时间打了120守在旁边等救护车，希望能平安无事！`
              : `就在刚才，${p.name}在街头突然${ah.ill}倒下，还好及时叫了120！赚钱再重要也没命重要，大家怎么看？`,
            tag: '现场直击', intent: 'news', placeId: p.at ?? 1, eventId: event?.id,
            subjectId: praiseHelper ? wit.id : p.id,
            exposureTone: 'positive',
          }, log);
        }
      } else {
        // 路人选择冷漠走开或只拍视频博流量不打 120！
        const onlyFilm = choice==='拍摄';
        log('日常', `😶 街头冷漠：${wit.name} 路过看到倒地的 ${p.name}，却${onlyFilm ? '只顾着拍视频博流量、没有拨打 120 就走了' : '犹豫了一下转身冷漠离开，没有帮忙叫救护车'}。`, wit, p, p.at ?? 1);
        if (onlyFilm) {
          suggestVideo(w, {
            authorId: wit.id, authorName: wit.name, authorJob: wit.job, city: '拾光城',
            title: `吓人！街上有人突然倒地一动不动（实拍）`,
            caption: `路过看到${p.name}倒在路边好像晕过去了，我也赶时间没敢管，发出来大家看看怎么回事！`,
            tag: '奇闻热议', intent: 'curiosity', placeId: p.at ?? 1, eventId: event?.id,
            subjectId: wit.id,
            exposureTone: 'negative', // 网友看到只拍不救会直接反噬负向曝光该博主！
          }, log);
        }
      }
    }

    // 2) 街头抢劫/偷窃/暴力事件目击曝光：把坏人拍上网负向曝光！
    const activeCase = (w.cases || []).find(c => !c.exposed && c.suspect != null && P[c.suspect] && !P[c.suspect].dead && (w.t - (c.t || 0)) < 120);
    if (activeCase && chance(0.45)) {
      const suspect = P[activeCase.suspect];
      const event=observe?.eventById.get(activeCase.eventId);
      const reporter=event?.steps.find(step=>step.action==='目击'&&step.person!==suspect.id&&P[step.person]?.age>=16);
      const observer=reporter&&P[reporter.person];
      if(!observer||observer.dead)return;
      activeCase.exposed = true;
      if (observer && suspect) {
        suggestVideo(w, {
          eventId:event.id, authorId: observer.id, authorName: observer.name, authorJob: observer.job, city: '拾光城',
          title: `【全城曝光】亲眼目击${suspect.name}涉嫌「${activeCase.kind}」！大家注意防范`,
          caption: `就在刚才亲眼看到${suspect.name}实施${activeCase.kind}，太嚣张了！发到网上曝光让大家认清此人，支持警局严惩！`,
          tag: '现场直击', intent: 'news', placeId: activeCase.site ?? 11,
          subjectId: suspect.id,
          exposureTone: 'negative',
        }, log);
      }
    }
  }

export function lifeEvents(w, log, deps = {}) {
  ensureLifeState(w);
  const { go, die, call120, dispatch120, observe, financeFx } = deps;
  function tick() {
    const t = w.t;
    if (t % 5 === 2) bystanderRescueAndExposeTick(w, log, die, dispatch120, observe);
    if (t % 360 === 60) fiscalRebalance(w, log, financeFx);
    if (t % 1440 === 660) reviveClosedShops(w, log);
    if (t % 60 === 35) lifeRisksAndMortality(w, log, go, die, call120);
    if (t % 120 === 50) socialDramaTick(w, log, go, financeFx);
  }
  return { tick };
}
