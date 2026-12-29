// test_autonomy.mjs — 全自主 AI 城市底座核心不变量与闭环回归测试
import assert from 'node:assert/strict';
import { create, engine } from './sim.mjs';
import { itemPrice } from './observation.mjs';
import { buildings as B, homeCapacity } from './public/world.mjs';
import { roomScene } from './public/rooms.mjs';

const w = create();
const logs = [];
const asked = [];
const sim = engine(w, (k, m) => logs.push([k, m]), (p, task) => { asked.push([p.name, task]); return true; });

// 1) 民意满意度 + 市长选举闭环（带实时气泡与施政风格）
const gov = sim.aiAuto.tickCivicGovernance();
assert.ok(gov.approval >= 15 && gov.approval <= 98, '满意度应在合理区间');
assert.ok(gov.mayorId != null, '应选举出正式市长');
const mayor = w.people[gov.mayorId];
assert.equal(mayor.job, '市长');
assert.ok(mayor.bubble && mayor.until > w.t, '当选市长应有实时气泡');

// 2) 市长审查：skip_tender & post_job，且无提案时 09:00 不强行发标
assert.equal(sim.runTool(mayor, { tool: 'skip_tender', reason: '供需平稳，暂缓新建' }), true);
assert.equal(sim.runTool(mayor, { tool: 'post_job', site: 9, role: '民警', need: 2, pay: 6800, reason: '补齐警力' }), true);
const beforeTenders = w.tenders.length;
w.t = 539;
delete w.tenderProposal;
for (const p of w.people) if (p.home == null) p.home = 12;
sim.step();
assert.equal(w.tenders.length, beforeTenders, '无市长提案且无严重无房危机时，09:00 不得强行发标');

// 3) 自由租房议价闭环（无房者主动找房东签约 + 双方实时气泡 + 货币守恒）
const tenant = w.people.find(p => !p.dead && p.age >= 18 && !p.prison && p.id !== mayor.id);
tenant.home = null;
tenant.cash = 5000;
const prevCashSum = w.people.reduce((s, p) => s + (p.cash || 0), 0) + (w.shops[53]?.cash || 0);
const rented = sim.aiAuto.tickRentalMarket();
assert.equal(rented, 1, '有存款的无房者应成功签约租房');
assert.ok(tenant.home != null, '签约后应拥有住处');
assert.ok(tenant.bubble && tenant.until > w.t, '租房签约应有实时沟通气泡');
const afterCashSum = w.people.reduce((s, p) => s + (p.cash || 0), 0) + (w.shops[53]?.cash || 0);
assert.equal(Math.round(prevCashSum), Math.round(afterCashSum), '租房资金流转应严格守恒');

// 4) 老板调价 + 涨薪 + 市民辞职（均带实时气泡）
const shopId = w.shops.findIndex((s, i) => s && s.boss != null && i !== 53 && i !== 8);
const boss = w.people[w.shops[shopId].boss];
const pBefore = itemPrice(w, shopId, '面包');
assert.equal(sim.runTool(boss, { tool: 'set_price', site: shopId, mult: 0.9, reason: '促销' }), true);
assert.ok(itemPrice(w, shopId, '面包') < pBefore, '调价倍率应实时生效于商品价格');
assert.ok(boss.bubble && boss.until > w.t, '老板调价应有实时气泡');
assert.equal(sim.runTool(boss, { tool: 'raise_wage', site: shopId, delta: 300, reason: '奖励团队' }), true);

// 5) 分层长期记忆压缩（超过 24 条自动压缩进 lifeSummary，防爆上下文）
tenant.memories = Array.from({ length: 26 }, (_, i) => ({ t: i * 10, kind: '交易', msg: `第${i}次重大租房与中标经历` }));
sim.aiAuto.compressLongTermMemory(tenant);
assert.ok(tenant.memories.length <= 14, '短期记忆应被压缩');
assert.ok(tenant.lifeSummary?.length >= 1, '应生成长期履历摘要');

// 6) 室内多床位自适应不变量（6 人同时睡觉零人躺地板）
const h28 = B.find(b => b.id === 39);
assert.ok(homeCapacity(h28) >= 6, '公寓容量应满足多人居住');
const sixSleepers = Array.from({ length: 6 }, () => ({ action: '睡觉' }));
const seats = roomScene({ box() {}, ball() {} }, h28, sixSleepers, ['bed'], 6);
assert.equal(seats.filter(s => s.furniture === 'sleep').length, 6, '6 名就寝居民应 100% 分配到独立床位');

console.log('✅ 通过 · 全自主 AI 城市底座回归测试（民意换届、按需招标、自由租房议价、调价涨薪、记忆压缩、多床位不变量全部通过）');
