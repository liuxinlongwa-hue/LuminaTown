// autonomous_biz.mjs — 区域地价 + 实时装修建材成本 + AI 自由评估选址开店闭环
import { INDUSTRY_CATALOG, getIndustry } from './industries.mjs';
import { ECONOMY } from './public/economy.mjs';

export const ZONE_PROFILES = Object.freeze([
  { id: 0, name: '青岚文教区', landPrice: 22000, prefer: ['bakery', 'shaxian', 'hulatang', 'beef_soup', 'fashion_store', 'dried_fruit'] },
  { id: 1, name: '星港科创区', landPrice: 18000, prefer: ['hardware_store', 'woodwork', 'building_mat', 'steel_mill', 'vehicle_dealer', 'bakery'] },
  { id: 2, name: '拾光商业中心', landPrice: 38000, prefer: ['menswear', 'womenswear', 'fashion_store', 'barbecue', 'shaxian', 'bakery', 'vehicle_dealer'] },
  { id: 3, name: '南汐滨湖区', landPrice: 26000, prefer: ['barbecue', 'beef_soup', 'bakery', 'dried_fruit', 'fashion_store', 'womenswear'] },
]);

export function materialMultiplier(w) {
  const m = w.materials || {};
  const core = ['木材', '混凝土', '玻璃', '灯具'];
  const scarce = core.filter(k => (m[k] || 0) < 2).length;
  const abundant = core.filter(k => (m[k] || 0) >= 10).length;
  if (scarce >= 2) return { mul: 1.22, tag: '建材紧缺 +22%' };
  if (scarce === 1) return { mul: 1.10, tag: '建材偏紧 +10%' };
  if (abundant >= 3) return { mul: 0.90, tag: '建材充足 -10%' };
  return { mul: 1.0, tag: '建材价格平稳' };
}

export function quoteShopPlan(w, industryKey, zoneId) {
  const ind = getIndustry(industryKey);
  const zone = ZONE_PROFILES[zoneId] || ZONE_PROFILES[0];
  if (!ind) return null;
  const mat = materialMultiplier(w);
  const baseDeco = ind.mode === 'factory' ? 24000 : 14000;
  const decoCost = Math.round(baseDeco * mat.mul / 100) * 100;
  const workingCap = 8000;
  const existing = (w.plots || []).filter(p => !p.closed && p.industryKey === industryKey).length;
  const totalCost = zone.landPrice + decoCost + workingCap;
  return {
    industryKey, label: ind.label, baseKind: ind.baseKind, mode: ind.mode,
    zoneId: zone.id, zoneName: zone.name,
    landPrice: zone.landPrice, decoCost, workingCap, matTag: mat.tag,
    existing, totalCost,
  };
}

export function evaluateBestPlan(w, person) {
  if (!person || person.dead || person.prison || person.age < 20) return null;
  if ((w.plots || []).some(l => l.owner === person.id && !l.open && !l.reclaimed)) return null;
  const cash = person.cash || 0;
  const bankCash = Math.floor(w.shops?.[8]?.cash || 0);
  const canLoan = !person.loan && bankCash >= 5000 ? Math.min(ECONOMY.bankLoanMax, bankCash) : 0;
  const maxBudget = cash + canLoan;
  if (maxBudget < 35000) return null;

  const keys = Object.keys(INDUSTRY_CATALOG).filter(k => !['coal_mine', 'steel_mill'].includes(k));
  let best = null, bestScore = -Infinity;
  for (const zone of ZONE_PROFILES) {
    for (const k of keys) {
      const q = quoteShopPlan(w, k, zone.id);
      if (!q || q.totalCost > maxBudget) continue;
      const loanNeed = Math.max(0, q.totalCost - cash);
      const fit = zone.prefer.includes(k) ? 18 : 0;
      const niche = Math.max(0, 14 - q.existing * 8);
      const traffic = zone.id === 2 ? 12 : zone.id === 3 ? 6 : 3;
      const loanPenalty = loanNeed * 0.0005;
      const score = fit + niche + traffic - loanPenalty + ((person.id * 7 + k.length * 3 + zone.id * 5) % 9);
      if (score > bestScore) {
        bestScore = score;
        best = { ...q, loanNeed, score: Math.round(score) };
      }
    }
  }
  return best;
}

export function runAutonomousBusiness(w, { city, financeFx, log, aiAuto = null, chance = p => Math.random() < p }) {
  const people = w.people || [];
  const bank = w.shops?.[8];
  const candidates = people
    .filter(p => !p.dead && !p.prison && p.age >= 20 && (p.values?.进取 || 50) >= 48 && (p.cash || 0) >= 28000)
    .sort((a, b) => (b.cash || 0) - (a.cash || 0));
  for (const p of candidates) {
    const plan = evaluateBestPlan(w, p);
    if (!plan) continue;
    if (!chance(0.45)) continue;
    const loan = plan.loanNeed || 0;
    if (loan > 0) {
      if (!bank || bank.cash < loan) continue;
      bank.cash -= loan;
      p.cash = (p.cash || 0) + loan;
      const balance = Math.round(loan * (1 + ECONOMY.loanInterest));
      p.loan = { principal: loan, balance, missed: 0, since: w.t || 0, nextDueAt: (w.t || 0) + 30 * 1440, installment: Math.ceil(balance / 12) };
      financeFx?.(8, { name: p.name, placeId: 8 }, loan, '自主开店贷款');
    }
    const ok = city.build(p, plan.baseKind, true, 11, plan.industryKey, plan.zoneId);
    if (!ok) {
      // 回滚贷款避免凭空多钱
      if (loan > 0 && bank) { p.cash -= loan; bank.cash += loan; delete p.loan; }
      continue;
    }
    const plot = w.plots.at(-1);
    if (plot) {
      plot.landPrice = plan.landPrice;
      plot.decoCost = plan.decoCost;
      plot.matTag = plan.matTag;
      plot.zoneName = plan.zoneName;
    }
    const msg = `🏪 自主创业：${p.name} 评估地价与成本后，选址「${plan.zoneName}」（地价 ¥${plan.landPrice.toLocaleString()}）开办「${plan.label}」，装修建材 ¥${plan.decoCost.toLocaleString()}（${plan.matTag}）+ 启动金 ¥${plan.workingCap.toLocaleString()}${loan ? `（含银行贷款 ¥${loan.toLocaleString()}）` : ''}。`;
    if (aiAuto) {
      aiAuto.emitInteraction(p, null, { aBubble: `看好${plan.zoneName}，我决定开一家「${plan.label}」！`, aAction: `筹备开业 · ${plan.label}`, kind: '经营', msg, place: plot?.id, duration: 18 });
      aiAuto.seedRumor({ kind: '经济', msg: `${p.name} 在${plan.zoneName}新开了「${plan.label}」`, place: plot?.id, seedIds: [p.id], moodDelta: 2, aiReact: true });
      aiAuto.triggerReflection(p, `我在${plan.zoneName}自主开办了「${plan.label}」`, '自主创业');
    } else {
      log('经营', msg, p, null, plot?.id);
    }
    return plan;
  }
  return null;
}
