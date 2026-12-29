// ai_autonomy.mjs — 拾光镇真实 AI 自主演化与通用互动底座引擎
// 统一底座能力（任何未来新玩法复用即可自动适应）：
//   0) emitInteraction()        — 统一双人/单人实时互动气泡 + 姿态 + 记忆 + 日志原语
//   1) compressLongTermMemory() — 分层长期记忆压缩（短期 memories -> lifeSummary 人生画像）
//   2) seedRumor() / tickRumors() — 全城流言发酵 + 街头传播实时气泡
//   3) triggerReflection() / tickDailyReflections() — 重大事件 & 每日复盘
//   4) askPoliceInquiry() / askTenderProposal() — 真实 AI 警察问询 & 招标策划书
//   5) buildCityDailyBrief() / askMayorDailyReview() — 每日市政体检审查
//   6) tickOwnerBusinessReview() / tickShopLifecycle() — 老板调价涨薪 + 商铺亏损清算闭环
//   7) tickRentalMarket()       — 自由租房议价（无房者主动找房东谈租金、双方实时气泡）
//   8) tickCivicGovernance()    — 民意满意度统计 + 市长选举/换届 + 施政风格演化

import { nearestRoadInfo } from './public/geography.mjs';
const RUMOR_CAP = 24;
const REFLECT_COOLDOWN = 720;

const DEPT_QUOTAS = [
  { site: 1, name: '医院', role: '医生', min: 4, pay: 8500 },
  { site: 9, name: '拾光市公安局', role: '民警', min: 3, pay: 6500 },
  { site: 0, name: '超市', role: '超市员工', min: 5, pay: 3200 },
  { site: 3, name: '餐厅', role: '厨师', min: 4, pay: 5200 },
  { site: 8, name: '银行', role: '银行职员', min: 4, pay: 6200 },
  { site: 2, name: '拾光小学', role: '教师', min: 4, pay: 5600 },
  { site: 50, name: '溪畔初中', role: '教师', min: 3, pay: 5600 },
  { site: 51, name: '青禾高中', role: '教师', min: 3, pay: 5600 },
  { site: 6, name: '工坊', role: '工匠', min: 4, pay: 5000 },
];

export function safeLoanBalance(p) {
  if (!p) return 0;
  if (typeof p.loan === 'object' && p.loan) return Math.max(0, Number(p.loan.balance || 0));
  return Math.max(0, Number(p.bankDebt || p.loan || 0));
}

export function createAiAutonomy(w, { ask, log, relation, financeFx, go, B = [], homeCapacity }) {
  const P = w.people || [];
  w.rumors = Array.isArray(w.rumors) ? w.rumors : [];
  w.governance = w.governance || {
    approval: 72,
    mayorId: null,
    mayorName: null,
    style: '稳健均衡',
    lastElectionDay: -99,
    budgetFocus: { infra: 0.35, welfare: 0.25, safety: 0.25, education: 0.15 },
    history: [],
  };

  // =========================================================================
  // 0) 通用实时互动气泡底座原语：任何互动/谈判/沟通调用它，自动呈现气泡+状态+记忆
  // =========================================================================
  function emitInteraction(a, b, {
    aBubble = '',
    bBubble = '',
    aAction = null,
    bAction = null,
    kind = '日常',
    msg = '',
    place = null,
    duration = 14,
    trustDelta = 0,
    likeDelta = 0,
    recordMemory = true,
  } = {}) {
    const dur = Math.max(6, Math.min(30, duration));
    if (a && !a.dead) {
      if (aBubble) { a.bubble = String(aBubble).slice(0, 64); a.until = Math.max(a.until || 0, w.t + dur); }
      if (aAction && !a.duty && !a.emergency) a.action = aAction;
      if (b && !b.dead && a !== b) { a.chat = Math.max(a.chat || 0, w.t + dur); a.chatWith = b.id; }
      if (recordMemory && msg) {
        a.memories = Array.isArray(a.memories) ? a.memories : [];
        a.memories.push({ t: w.t, kind, msg: String(msg).slice(0, 100) });
        if (a.memories.length > 32) compressLongTermMemory(a);
      }
    }
    if (b && !b.dead && b !== a) {
      if (bBubble) { b.bubble = String(bBubble).slice(0, 64); b.until = Math.max(b.until || 0, w.t + dur); }
      if (bAction && !b.duty && !b.emergency) b.action = bAction;
      if (a && !a.dead) { b.chat = Math.max(b.chat || 0, w.t + dur); b.chatWith = a.id; }
      if (recordMemory && msg) {
        b.memories = Array.isArray(b.memories) ? b.memories : [];
        b.memories.push({ t: w.t, kind, msg: String(msg).slice(0, 100) });
        if (b.memories.length > 32) compressLongTermMemory(b);
      }
    }
    if (relation && a && b && a !== b && !a.dead && !b.dead && (trustDelta || likeDelta)) {
      const ra = relation(a, b), rb = relation(b, a);
      if (ra) {
        ra.trust = Math.max(-50, Math.min(100, (ra.trust || 0) + trustDelta));
        ra.like = Math.max(-50, Math.min(100, (ra.like || 0) + likeDelta));
      }
      if (rb) {
        rb.trust = Math.max(-50, Math.min(100, (rb.trust || 0) + trustDelta));
        rb.like = Math.max(-50, Math.min(100, (rb.like || 0) + likeDelta));
      }
    }
    if (msg && log) log(kind, msg, a || null, b || null, place ?? a?.inside ?? a?.at ?? 11);
  }

  // =========================================================================
  // 1) 分层长期记忆压缩（短期 memories > 24 时自动提炼进 lifeSummary，防忘事又省 Token）
  // =========================================================================
  function compressLongTermMemory(p) {
    if (!p || !Array.isArray(p.memories) || p.memories.length < 20) return;
    const oldChunk = p.memories.splice(0, p.memories.length - 12);
    const counts = {};
    const highlights = [];
    for (const m of oldChunk) {
      const k = m.kind || '日常';
      counts[k] = (counts[k] || 0) + 1;
      if (/中标|入狱|被抢|租|加薪|辞职|破产|停业|结婚|当选|追回|贷款/.test(m.msg || '') && highlights.length < 3) {
        highlights.push(m.msg.slice(0, 36));
      }
    }
    const statTag = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k}${n}次`).join('、');
    const digest = highlights.length ? highlights.join('；') : `经历${statTag}`;
    p.lifeSummary = Array.isArray(p.lifeSummary) ? p.lifeSummary : [];
    p.lifeSummary.push(`D${Math.floor((w.t || 0) / 1440) + 1}:${digest}`);
    if (p.lifeSummary.length > 6) p.lifeSummary.shift();
  }

  function memoryContextOf(p) {
    const longPart = p.lifeSummary?.length ? `长期履历[${p.lifeSummary.slice(-3).join(' | ')}]` : '';
    const shortPart = (p.memories || []).slice(-4).map(m => m.msg).join('；');
    return [longPart, shortPart ? `近期[${shortPart}]` : ''].filter(Boolean).join('；') || '暂无';
  }

  // =========================================================================
  // 2) 全城流言发酵与街头传播（带实时聊天双方气泡！）
  // =========================================================================
  function seedRumor({ kind = '传闻', msg, place = null, seedIds = [], moodDelta = 0, aiReact = true }) {
    if (!msg) return null;
    const text = String(msg).slice(0, 120);
    if (w.rumors.some(r => r.msg === text && w.t - (r.t || 0) < 180)) return null;
    const known = new Set(seedIds.filter(id => id != null && P[id] && !P[id].dead));
    if (place != null) {
      for (const p of P) {
        if (!p.dead && p.inside === place && known.size < 6) known.add(p.id);
      }
    }
    const rumor = {
      id: `rm-${w.t}-${Math.floor(Math.random() * 9999)}`,
      t: w.t,
      kind,
      msg: text,
      place,
      knownBy: [...known],
      spreads: 0,
      moodDelta,
    };
    w.rumors.unshift(rumor);
    if (w.rumors.length > RUMOR_CAP) w.rumors.length = RUMOR_CAP;

    if (aiReact && known.size && typeof ask === 'function') {
      const talker = P[[...known][0]];
      if (talker && !talker.dead && !talker.prison && talker.age >= 18 && (w.t - (talker.lastRumorAiAt || -9999) > 360)) {
        talker.lastRumorAiAt = w.t;
        ask(
          talker,
          `【镇上最新传闻·${kind}】你刚听说：「${text}」。你的履历：${memoryContextOf(talker)}。请结合你的职业（${talker.job}）、性格（${talker.trait}）给出真实想法 thought，若值得讨论可自己决定是否用 postVideo 发短视频表达观点。`
        );
      }
    }
    return rumor;
  }

  function tickRumors() {
    if (!w.rumors.length) return 0;
    let spreads = 0;
    const active = w.rumors.filter(r => w.t - (r.t || 0) < 3 * 1440);
    if (!active.length) return 0;
    for (const p of P) {
      if (p.dead || p.age < 14 || !(p.chat > w.t) || p.chatWith == null) continue;
      const q = P[p.chatWith];
      if (!q || q.dead || q.age < 14) continue;
      const r = active.find(u => u.knownBy.includes(p.id) && !u.knownBy.includes(q.id));
      if (!r) continue;
      r.knownBy.push(q.id);
      r.spreads = (r.spreads || 0) + 1;
      spreads++;
      if (r.moodDelta) q.mood = Math.max(0, Math.min(100, (q.mood ?? 60) + r.moodDelta));
      emitInteraction(p, q, {
        aBubble: `听说了吗？${r.msg.slice(0, 26)}…`,
        bBubble: r.moodDelta < 0 ? '啊？真的假的，这可让人担心！' : '真的呀？这消息挺新鲜！',
        kind: '听闻',
        msg: r.spreads === 3 || r.spreads === 8 ? `🗣 街头热议（${r.knownBy.length} 人知晓）：「${r.msg}」` : '',
        place: r.place ?? p.at,
        duration: 10,
        trustDelta: 1,
        recordMemory: false,
      });
      q.memories = Array.isArray(q.memories) ? q.memories : [];
      q.memories.push({ t: w.t, kind: '听闻', msg: `听 ${p.name} 说：「${r.msg}」` });
      if (q.memories.length > 32) compressLongTermMemory(q);
      if (spreads >= 6) break;
    }
    return spreads;
  }

  // =========================================================================
  // 3) 重大事件 & 每日记忆反思
  // =========================================================================
  function triggerReflection(p, eventSummary, eventKind = '经历') {
    if (!p || p.dead || p.age < 16 || typeof ask !== 'function') return false;
    if (w.t - (p.lastReflectAt || -9999) < REFLECT_COOLDOWN) return false;
    p.lastReflectAt = w.t;
    if (p.memories?.length >= 24) compressLongTermMemory(p);
    const debt = safeLoanBalance(p);
    const task = `【人生反思·${eventKind}】刚刚发生：「${eventSummary}」。你的记忆：${memoryContextOf(p)}。当前状态：${p.age}岁、${p.job}、现金¥${Math.round(p.cash || 0)}、贷款¥${Math.round(debt)}、道德${Math.round(p.moral ?? 70)}、心情${Math.round(p.mood ?? 60)}、目标「${p.goal || '安稳生活'}」。请基于你的性格（${p.trait}）真实反思，给出新的 thought；如确想改变现状，可在 actionTool 中选择 part_time / find_job / rent_home / resign_job。`;
    return ask(p, task) === true;
  }

  function tickDailyReflections() {
    for (const p of P) if (!p.dead && p.memories?.length >= 24) compressLongTermMemory(p);
    const candidates = P.filter(p =>
      !p.dead && p.age >= 18 && !p.prison && !p.emergency &&
      (w.t - (p.lastReflectAt || -9999) >= 2 * 1440) &&
      ((p.memories || []).length >= 2 || safeLoanBalance(p) > 0 || (p.mood ?? 70) < 42 || (p.cash ?? 0) > 25000)
    );
    if (!candidates.length) return 0;
    let sent = 0;
    for (const p of candidates.sort(() => Math.random() - 0.5).slice(0, 2)) {
      const latest = p.memories?.[p.memories.length - 1]?.msg || `目前存款 ¥${Math.round(p.cash || 0)}，职业 ${p.job}`;
      if (triggerReflection(p, latest, '阶段复盘')) sent++;
    }
    return sent;
  }

  // =========================================================================
  // 4) 真实 AI 警察问询 + 招标策划书
  // =========================================================================
  function askPoliceInquiry(officer, victim, suspect, job, phase = 'arrive') {
    if (typeof ask !== 'function') return;
    if (phase === 'arrive') {
      if (officer && !officer.dead) {
        ask(
          officer,
          `【出警现场问询】你刚抵达${job.kind}案发现场，准备向当事人${victim?.name || '报案人'}做笔录。案情：${job.seen ? '有目击证人报警' : '暂无目击证人'}，涉案金额约 ¥${job.amount || 0}${suspect ? `，怀疑对象：${suspect.name}` : ''}。请以民警身份说出一句简短专业的现场问询开场（say）并写出判断（thought）。`,
          victim?.id
        );
      }
      if (victim && !victim.dead && !victim.prison) {
        ask(
          victim,
          `【配合警察作笔录】你刚刚遭遇了${job.kind}（损失约 ¥${job.amount || 0}），民警${officer?.name || ''}正在询问经过。请结合你的性格（${victim.trait}）和心情（${Math.round(victim.mood ?? 50)}），用一句自然真实的话描述当时的惊慌与诉求（say），并给出内心想法（thought）。`,
          officer?.id
        );
      }
    } else if (phase === 'resolved') {
      const desc = job._resolvedMsg || `${job.kind}案已结案处理`;
      seedRumor({
        kind: '治安',
        msg: desc,
        place: job.site,
        seedIds: [officer?.id, victim?.id, suspect?.id, job.caller].filter(x => x != null),
        moodDelta: job._found ? 3 : -4,
        aiReact: true,
      });
      if (victim && !victim.dead) triggerReflection(victim, desc, job._found ? '案件追回' : '案件待查');
    }
  }

  function askTenderProposal(bidder, tender, bid) {
    if (!bidder || bidder.dead || typeof ask !== 'function') return false;
    if (w.t - (bidder.lastTenderAiAt || -9999) < 180) return false;
    bidder.lastTenderAiAt = w.t;
    const matSummary = Object.entries(w.materials || {}).map(([k, v]) => `${k}${v}`).join('、');
    const partnerNote = bid.partners?.length ? `（联合出资伙伴：${bid.partners.map(x => x.name).join('、')}）` : '';
    if (bid.partners?.length) {
      const co = P[bid.partners[0].id];
      emitInteraction(bidder, co, {
        aBubble: `一起合伙投「${tender.title}」吧，你出 ¥${bid.partners[0].share}！`,
        bBubble: '行！我看好这个项目，咱们联合体拿下它！',
        aAction: `筹备联合体竞标 · ${tender.title}`,
        bAction: `商议合伙出资 · ${tender.title}`,
        kind: '交易',
        msg: `🤝 联合体洽谈：${bidder.name} 与 ${bid.partners.map(x => x.name).join('、')} 商定共同出资参与「${tender.title}」竞标！`,
        place: bidder.at,
        trustDelta: 3,
        likeDelta: 2,
      });
    }
    const task = `【政府公开竞标·撰写策划书】你决定参与「${tender.title}」（预算 ¥${tender.budget}，定价依据：${tender.priceReason || '市场基准'}）竞标${partnerNote}。当前建材库存：${matSummary || '正常'}。你的情况：${bidder.job}、现金 ¥${Math.round(bidder.cash || 0)}、报价 ¥${bid.quote}、自费 ¥${bid.selfPay}${bid.loanNeed > 0 ? `（拟贷款 ¥${bid.loanNeed}）` : ''}${bid.subsidy > 0 ? `、申请补贴 ¥${bid.subsidy}` : ''}。请给出商业考量 thought 和一句策划陈述 say。`;
    return ask(bidder, task) === true;
  }

  // =========================================================================
  // 5) 自由租房与议价市场（无房者主动找有空位的房东谈租金、产生实时沟通气泡！）
  // =========================================================================
  function tickRentalMarket() {
    const homelessList = P.filter(p => !p.dead && p.age >= 18 && !p.prison && !p.emergency && p.home == null && (p.cash || 0) >= 450);
    if (!homelessList.length) return 0;
    let signed = 0;
    const houseIds = [];
    for (let id = 12; id < B.length; id++) {
      const b = B[id];
      if (!b || b.closed) continue;
      const isHome = (id >= 12 && id < 42) || (b.kind >= 0 && b.kind < 3);
      if (!isHome) continue;
      const cap = typeof homeCapacity === 'function' ? homeCapacity(b) : 6;
      const cur = P.filter(x => !x.dead && x.home === id).length;
      if (cur < cap) houseIds.push({ id, b, cur, cap });
    }
    if (!houseIds.length) return 0;

    for (const tenant of homelessList.slice(0, 3)) {
      const pickHouse = houseIds.find(h => h.cur < h.cap);
      if (!pickHouse) break;
      const ownerId = w.owners?.[pickHouse.id];
      const landlord = ownerId != null && P[ownerId] && !P[ownerId].dead ? P[ownerId] : null;
      // 自由定价：根据空置率与房东性格上下浮动，租客议价压低 5%~12%
      const baseRent = 600 + (pickHouse.cur * 60);
      const landlordAsk = Math.round(baseRent * (landlord?.trait === '贪心' ? 1.15 : landlord?.trait === '热心' ? 0.88 : 1));
      const offer = Math.max(400, Math.round(landlordAsk * (tenant.trait === '节俭' ? 0.88 : 0.94)));
      if ((tenant.cash || 0) < offer) continue;

      const agreed = Math.round((landlordAsk + offer) / 2);
      tenant.cash -= agreed;
      if (landlord) {
        landlord.cash = (landlord.cash || 0) + agreed;
        financeFx?.(tenant, landlord, agreed, '租房首月租金');
      } else if (w.shops?.[53]) {
        w.shops[53].cash = (w.shops[53].cash || 0) + agreed;
        financeFx?.(tenant, 53, agreed, '公租房首月租金');
      }
      tenant.home = pickHouse.id;
      tenant.rentFee = agreed;
      pickHouse.cur++;
      signed++;

      emitInteraction(tenant, landlord, {
        aBubble: landlord ? `房东您好，${pickHouse.b.name} ¥${agreed}/月我租下了！` : `终于租到 ${pickHouse.b.name}（¥${agreed}/月），不用露宿公园啦！`,
        bBubble: landlord ? `爽快！钥匙给你，住得舒心就好。` : '',
        aAction: `签约租房 · ${pickHouse.b.name}`,
        bAction: landlord ? `出租房屋 · ${pickHouse.b.name}` : null,
        kind: '住房',
        msg: `🔑 自由租房成交：${tenant.name} 与 ${landlord ? `房东 ${landlord.name}` : '公租房管理处'} 议价成交，以 ¥${agreed}/月 租下「${pickHouse.b.name}」！`,
        place: pickHouse.id,
        duration: 16,
        trustDelta: 3,
        likeDelta: 3,
      });

      if (typeof ask === 'function' && (w.t - (tenant.lastRentAiAt || -9999) > 720)) {
        tenant.lastRentAiAt = w.t;
        ask(tenant, `【租房签约】你刚通过议价以 ¥${agreed}/月 租下了「${pickHouse.b.name}」，结束了无房状态。请结合你的性格（${tenant.trait}）和存款 ¥${Math.round(tenant.cash)}，给出你的真实喜悦或打算（thought / say）。`, landlord?.id);
      }
    }
    return signed;
  }

  // =========================================================================
  // 6) 商铺生命周期（真实盈亏、连续亏损停业清算与员工离岗沟通气泡）
  // =========================================================================
  function tickShopLifecycle() {
    let closedCount = 0;
    const plots = w.plots || [];
    for (const pl of plots) {
      if (!pl || !pl.open || pl.closed || pl.kind < 3) continue;
      const sh = w.shops?.[pl.id];
      if (!sh) continue;
      if ((sh.cash || 0) < 200) {
        sh.lossStreak = (sh.lossStreak || 0) + 1;
      } else {
        sh.lossStreak = 0;
      }
      // 连续 4 天账面不足 ¥200 且老板也无力注资 -> 自主停业清算
      if (sh.lossStreak >= 4) {
        const boss = sh.boss != null ? P[sh.boss] : null;
        if (boss && !boss.dead && !boss.prison && (boss.cash || 0) >= 2500) {
          boss.cash -= 2000;
          sh.cash = (sh.cash || 0) + 2000;
          sh.lossStreak = 0;
          financeFx?.(boss, pl.id, 2000, '老板追加运营资金');
          emitInteraction(boss, null, {
            aBubble: '店里周转紧张，我先自掏 ¥2000 扛过这阵！',
            aAction: `注资救店 · ${B[pl.id]?.name || '商铺'}`,
            kind: '经营',
            msg: `💸 老板自救：${boss.name} 向亏损的「${B[pl.id]?.name || ('商铺' + pl.id)}」追加 ¥2,000 运营周转金。`,
            place: pl.id,
          });
          continue;
        }
        pl.closed = true;
        if (B[pl.id]) B[pl.id].closed = true;
        closedCount++;
        const staff = P.filter(x => !x.dead && !x.prison && x.site === pl.id && x.id !== boss?.id);
        for (const st of staff) {
          st.job = '待业';
          st.site = 11;
          emitInteraction(boss, st, {
            aBubble: '实在撑不住了，店要停业清算，对不住大家…',
            bBubble: '唉，理解老板，我这就去看看别的工作。',
            bAction: '因店铺停业离职，准备找新工作',
            kind: '职场',
            msg: `📉 店铺停业：${B[pl.id]?.name || ('商铺' + pl.id)} 因连续亏损停业清算，员工 ${st.name} 离岗进入人才市场。`,
            place: pl.id,
            trustDelta: -2,
          });
        }
        seedRumor({
          kind: '经济',
          msg: `「${B[pl.id]?.name || ('商铺' + pl.id)}」因连续经营亏损正式停业清算`,
          place: pl.id,
          seedIds: [boss?.id, ...staff.map(s => s.id)].filter(x => x != null),
          moodDelta: -3,
          aiReact: true,
        });
      }
    }
    return closedCount;
  }

  // =========================================================================
  // 7) 民意满意度统计 + 市长民选换届与施政风格演化
  // =========================================================================
  function tickCivicGovernance() {
    const alive = P.filter(p => !p.dead && p.age >= 18);
    if (!alive.length) return w.governance;
    const avgMood = alive.reduce((s, p) => s + (p.mood ?? 60), 0) / alive.length;
    const homelessRatio = alive.filter(p => p.home == null && !p.prison).length / alive.length;
    const crimeRecent = (w.cases || []).length + alive.filter(p => p.prison?.until > w.t).length;
    const approval = Math.max(15, Math.min(98, Math.round(avgMood * 0.75 + 28 - homelessRatio * 55 - Math.min(18, crimeRecent * 2.2))));
    w.governance.approval = approval;

    const curDay = Math.floor((w.t || 0) / 1440);
    const curMayor = P.find(p => !p.dead && !p.prison && p.job === '市长');
    if (curMayor) {
      w.governance.mayorId = curMayor.id;
      w.governance.mayorName = curMayor.name;
    }

    // 每 7 天例行民意检视，或无正式市长 / 满意度跌破 48 时触发换届选举
    const needElection = !curMayor || (curDay - (w.governance.lastElectionDay ?? -99) >= 7 && approval < 58) || approval < 45;
    if (needElection && (!curMayor || curDay - (w.governance.lastElectionDay ?? -99) >= 3)) {
      const cands = P.filter(p =>
        !p.dead && !p.prison && p.age >= 25 && p.age <= 65 && !p.instId &&
        (p.moral ?? 70) >= 65 && p.id !== curMayor?.id
      ).sort((a, b) => ((b.values?.进取 || 50) + (b.moral || 70) + (b.followers?.length || 0) * 3) - ((a.values?.进取 || 50) + (a.moral || 70) + (a.followers?.length || 0) * 3)).slice(0, 3);

      if (cands.length) {
        const winner = cands[0];
        if (curMayor && curMayor !== winner) {
          curMayor.job = '审批员';
          curMayor.site = 53;
        }
        winner.job = '市长';
        winner.site = 53;
        delete winner.instId;
        const style = winner.trait === '热心' ? '民生福利优先' : winner.trait === '节俭' ? '稳健财政控债' : (winner.values?.进取 || 50) >= 65 ? '积极基建扩张' : '稳健均衡';
        w.governance.mayorId = winner.id;
        w.governance.mayorName = winner.name;
        w.governance.style = style;
        w.governance.lastElectionDay = curDay;
        w.governance.history = Array.isArray(w.governance.history) ? w.governance.history : [];
        w.governance.history.unshift({ day: curDay + 1, mayorId: winner.id, mayorName: winner.name, style, approval });
        if (w.governance.history.length > 10) w.governance.history.length = 10;

        const voter = P.find(x => !x.dead && x.age >= 18 && x.id !== winner.id && x.id !== curMayor?.id);
        emitInteraction(winner, voter, {
          aBubble: `感谢乡亲信任！我当选市长后将推行「${style}」！`,
          bBubble: `恭喜 ${winner.name} 市长，希望镇上越来越好！`,
          aAction: '宣誓就任拾光镇市长',
          kind: '政务',
          msg: `🗳 民意换届选举：${winner.name} 当选新任拾光镇市长（施政风格「${style}」，当前民意满意度 ${approval}%）！`,
          place: 53,
          duration: 20,
          trustDelta: 5,
          likeDelta: 4,
        });
        seedRumor({
          kind: '政务',
          msg: `${winner.name} 当选拾光镇新任市长，主打「${style}」`,
          place: 53,
          seedIds: [winner.id, voter?.id].filter(x => x != null),
          moodDelta: 3,
          aiReact: true,
        });
      }
    }
    return w.governance;
  }

  // =========================================================================
  // 8) 城市每日体检简报 + 市长 AI 自主决策审查
  // =========================================================================
  function buildCityDailyBrief() {
    const alive = P.filter(p => !p.dead);
    const homeless = alive.filter(p => p.home == null && !p.prison).length;
    const unemployed = alive.filter(p => p.age >= 18 && !p.prison && /^(?:待业|无业|失业)$/.test(p.job || '')).length;
    const inmates = alive.filter(p => p.prison?.until > w.t).length;
    const plots = (w.plots || []).filter(Boolean);
    const buildingNow = plots.filter(l => !l.open).length;
    const openPlots = plots.filter(l => l.open && !l.closed).length;
    const pendingTenders = (w.tenders || []).filter(x => x.status === '招标中').length;
    const recentFailed = (w.tenders || []).filter(x => x.status === '流标' && (w.t - (x.t || 0)) < 3 * 1440).length;
    const treasury = Math.round(w.shops?.[53]?.cash || 0);
    const bankCash = Math.round(w.shops?.[8]?.cash || 0);
    const mats = Object.entries(w.materials || {}).map(([k, v]) => `${k}${v}`).join('、');
    const vacancies = [];
    for (const d of DEPT_QUOTAS) {
      const cur = alive.filter(p => !p.prison && p.site === d.site && !/^(?:待业|学生|退休居民|婴儿|幼儿)$/.test(p.job || '')).length;
      if (cur < d.min) vacancies.push(`${d.name}(site:${d.site},缺${d.min - cur}名${d.role},现${cur}/${d.min})`);
    }
    const recentRumors = (w.rumors || []).slice(0, 3).map(r => r.msg).join('；');
    const loadTxt = w.deptLoads ? Object.values(w.deptLoads).map(d => `${d.label}:${d.status}(${d.detail})`).join('，') : '';
    const brief = {
      day: Math.floor((w.t || 0) / 1440) + 1,
      alive: alive.length,
      homeless,
      unemployed,
      inmates,
      openPlots,
      buildingNow,
      pendingTenders,
      recentFailed,
      treasury,
      bankCash,
      mats,
      vacancies,
      recentRumors,
      approval: w.governance?.approval ?? 72,
      style: w.governance?.style || '稳健均衡',
      summary: `第${Math.floor((w.t || 0) / 1440) + 1}天(民意${w.governance?.approval ?? 72}%·风格「${w.governance?.style || '稳健均衡'}」)：存活${alive.length}人、无房${homeless}人、待业${unemployed}人、在押${inmates}人；已建地块${openPlots}、在建${buildingNow}、招标中${pendingTenders}、近3日流标${recentFailed}；城市金库¥${treasury}、银行¥${bankCash}；建材(${mats || '正常'})；缺编部门：${vacancies.join('，') || '无'}${loadTxt ? `；业务负载：${loadTxt}` : ''}。`,
    };
    if (w.cityDailyBrief?.summary && w.cityDailyBrief.day !== brief.day) {
      w.cityDailyBriefPrev = w.cityDailyBrief.summary;
    }
    w.cityDailyBrief = brief;
    return brief;
  }

  function askMayorDailyReview() {
    const brief = buildCityDailyBrief();
    if (typeof ask !== 'function') return false;
    const mayor = P.find(p => !p.dead && !p.prison && p.job === '市长') || P.find(p => !p.dead && !p.prison && (p.site === 53 || p.job === '审批员'));
    if (!mayor) return false;
    const prev = w.cityDailyBriefPrev ? `昨日简报：${w.cityDailyBriefPrev}\n` : '';
    const builtKeys = new Set((w.plots || []).filter(l => l && !l.closed && l.industryKey).map(l => l.industryKey));
    const missingBiz = ['ktv', 'bar', 'coffee_shop', 'private_kitchen', 'bookstore', 'spa_bath', 'private_cinema', 'vehicle_dealer', 'fashion_store', 'gym', 'building_mat', 'woodwork', 'office_tower'].filter(k => !builtKeys.has(k)).slice(0, 6);
    const task = `【每日市政例会审查】\n${prev}今日城市体检：${brief.summary}\n当前城内稀缺商业/工业业态：${missingBiz.join(', ') || '已较齐全'}\n近期舆情：${brief.recentRumors || '平稳'}\n请作为${mayor.job}（履历：${memoryContextOf(mayor)}）完全自主判断今日市政动作（请兼顾民生住房与城市商业活力，不要连续只建安居住所！）：\n1) 若确需新建商业娱乐、工业或住房项目，返回 actionTool:{tool:"city_tender", kind:3(商业/工业优先)或0(仅在明显缺房时), industryKey:"从稀缺业态中任选其一，如ktv/coffee_shop/vehicle_dealer/bookstore/spa_bath/building_mat等", zone:0~3, reason:"一句话理由"}\n2) 若有部门明显缺编且财政允许，返回 actionTool:{tool:"post_job", site:部门编号, role:"职位名", need:1~3, pay:参考月薪, reason:"理由"}\n3) 若今日工地已够、流标偏多、金库紧张或无迫切需求，返回 actionTool:{tool:"skip_tender", reason:"暂缓招标的一句话理由"}\n请给出施政思考 thought 及一句对外表态 say。`;
    return ask(mayor, task) === true;
  }

  function tickOwnerBusinessReview() {
    if (typeof ask !== 'function') return 0;
    const shops = [];
    for (let sid = 0; sid < (w.shops?.length || 0); sid++) {
      const sh = w.shops[sid];
      if (!sh || sh.boss == null || sid === 53 || sid === 8) continue;
      const boss = P[sh.boss];
      if (!boss || boss.dead || boss.prison || boss.age < 18) continue;
      if (w.t - (boss.lastBizReviewAt || -9999) < 2 * 1440) continue;
      shops.push({ sid, sh, boss });
    }
    if (!shops.length) return 0;
    let sent = 0;
    for (const { sid, sh, boss } of shops.sort(() => Math.random() - 0.5).slice(0, 2)) {
      boss.lastBizReviewAt = w.t;
      const staff = P.filter(p => !p.dead && !p.prison && p.id !== boss.id && p.site === sid);
      const curMult = Number(sh.priceMult || 1).toFixed(2);
      const stockCnt = Object.values(sh.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0);
      const task = `【每日商户经营复盘】你是店铺(site:${sid})的老板，账面现金 ¥${Math.round(sh.cash || 0)}，库存总量 ${stockCnt} 件，当前定价倍率 ${curMult}x，在职员工 ${staff.length} 人。你的履历：${memoryContextOf(boss)}。请自主评估经营状况，给出 thought 与 say，并可选择调用：\n- actionTool:{tool:"set_price", site:${sid}, mult:0.85~1.20, reason:"促销或提价理由"}\n- actionTool:{tool:"raise_wage", site:${sid}, delta:-300~500, reason:"涨薪激励或降本理由"}\n若经营平稳也可不调用工具。`;
      if (ask(boss, task) === true) sent++;
    }
    return sent;
  }

  // 9) AI 意念/神谕 → 真实身体行动桥接：告别“嘴上说挪车/回家/看病、身体原地不动”
  function applyIntentFromThought(p, text, explicitTool = null) {
    if (!p || p.dead || p.emergency || (p.prison?.until > w.t) || explicitTool?.tool) return false;
    const s = String(text || '').trim();
    if (!s) return false;
    // A) 挪车 / 移车 / 停车 / 让路
    if (/挪车|移车|把车挪|把车移|把车开走|停到停车场|靠边停|让开路/.test(s)) {
      const lot = (w.institutions || []).find(i => i.id === 'parking_lot');
      delete p.journey; delete p.wait; delete p.waitReason; delete p.waitSince; delete p.lotteryTrip;
      p.parkedAt = lot ? 'parking_lot' : (p.home ?? 11);
      p.path = null; p.inside = null;
      if (lot) { const nr = nearestRoadInfo(lot.x, lot.y); p.x = Math.round(nr.pt[0]); p.y = Math.round(nr.pt[1]); }
      emitInteraction(p, null, {
        aBubble: '这就把车挪去停车场，绝不挡道！',
        aAction: '已把车挪到公共停车场',
        kind: '交通',
        msg: `🅿️ ${p.name} 立即把车辆挪离车道停入「拾光公共停车场」，道路恢复畅通。`,
        place: 11,
        duration: 14,
      });
      return true;
    }
    // B) 回家 / 睡觉 / 休息
    if (/回家|回去睡|去睡觉|早点睡|躺下睡/.test(s) && p.home != null && typeof go === 'function') {
      delete p.lotteryTrip; delete p.journey;
      go(p, p.home, w.t, '听从想法回家 · ');
      p.bubble = '不折腾了，这就回家休息！'; p.until = w.t + 10;
      return true;
    }
    // C) 去医院 / 看病
    if (/去医院|看医生|看病|治病|检查身体/.test(s) && typeof go === 'function') {
      delete p.lotteryTrip;
      go(p, 1, w.t, '前往医院 · ');
      p.bubble = '身体要紧，马上去医院看看！'; p.until = w.t + 10;
      return true;
    }
    // D) 去吃饭 / 餐厅 / 超市
    if (/去吃饭|吃顿饭|去餐厅|买点吃的|去超市/.test(s) && typeof go === 'function') {
      delete p.lotteryTrip;
      const dest = /超市|买/.test(s) ? 0 : 3;
      go(p, dest, w.t, dest === 0 ? '去超市采购 · ' : '去餐厅吃饭 · ');
      p.bubble = dest === 0 ? '去超市买点东西！' : '先去餐厅吃顿好的！'; p.until = w.t + 10;
      return true;
    }
    // E) 去上班 / 工作
    if (/去上班|回去工作|赶紧干活/.test(s) && p.site != null && B[p.site] && typeof go === 'function') {
      delete p.lotteryTrip;
      go(p, p.site, w.t, '赶去上班 · ');
      p.bubble = '得赶紧回岗位干活去！'; p.until = w.t + 10;
      return true;
    }
    return false;
  }

  return {
    applyIntentFromThought,
    emitInteraction,
    compressLongTermMemory,
    memoryContextOf,
    seedRumor,
    tickRumors,
    triggerReflection,
    tickDailyReflections,
    askPoliceInquiry,
    askTenderProposal,
    tickRentalMarket,
    tickShopLifecycle,
    tickCivicGovernance,
    buildCityDailyBrief,
    askMayorDailyReview,
    tickOwnerBusinessReview,
    safeLoanBalance,
  };
}
