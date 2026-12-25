// 拾光镇水域生态与钓鱼模拟：纯逻辑、零依赖
const ROD_PRICE = 30, BAIT_PRICE = 5, BAIT_PACK = 5, FISH_PRICE = 12, DAILY_STOCK = 20, MAX_STOCK = 30, PARK_ID = 7;
export const FISH = [
  { name: '鲫鱼', w: 6.0, min: 0.15, max: 0.65, rare: false, hint: '常见，浅水全天活跃' },
  { name: '鲤鱼', w: 4.0, min: 0.60, max: 2.50, rare: false, hint: '常见，偏好清晨与黄昏' },
  { name: '草鱼', w: 2.6, min: 1.20, max: 4.50, rare: false, hint: '常见，温暖晴天较活跃' },
  { name: '银鲴', w: 2.2, min: 0.25, max: 0.90, rare: false, hint: '温和，晴朗白天成群' },
  { name: '鲶鱼', w: 1.8, min: 0.80, max: 3.40, rare: false, hint: '夜行，阴雨或夜间易上钩' },
  { name: '鲈鱼', w: 1.3, min: 0.40, max: 1.60, rare: false, hint: '略稀有，黄昏最活跃' },
  { name: '青鱼', w: 1.0, min: 2.00, max: 6.50, rare: false, hint: '大体型，生态丰沛时现身' },
  { name: '虹鳟', w: 0.8, min: 0.50, max: 2.10, rare: true, hint: '稀有，偏爱凉爽清澈水面' },
  { name: '雪鳟', w: 0.6, min: 0.30, max: 1.20, rare: true, hint: '稀有，雪天或低温概率大增' },
  { name: '金鳞鲤', w: 0.22, min: 1.50, max: 3.80, rare: true, hint: '珍稀，仅在水域生态健康时出现' },
];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const say = (log, kind, msg, p) => { if (typeof log === 'function') log(kind, msg, p, null, PARK_ID); };
const dayOf = (w) => Math.floor((Number(w.t) || 0) / 1440);
const bag = (p) => (p.bag && typeof p.bag === 'object' ? p.bag : (p.bag = {}));

export function syncLake(w) {
  const day = dayOf(w);
  if (!w.lake || typeof w.lake !== 'object') {
    w.lake = { stock: DAILY_STOCK, maxStock: MAX_STOCK, day, health: 85, regen: 0 };
  }
  if (!Number.isFinite(w.lake.stock)) w.lake.stock = DAILY_STOCK;
  if (!Number.isFinite(w.lake.maxStock)) w.lake.maxStock = MAX_STOCK;
  if (!Number.isFinite(w.lake.health)) w.lake.health = 85;
  if (w.lake.day !== day) {
    const temp = Number.isFinite(w.temp) ? w.temp : 20;
    const prev = clamp(w.lake.stock, 0, w.lake.maxStock);
    const overfished = prev < 6;
    // 自然繁殖：生态良好时恢复快，过度捕捞或极端气温时恢复放缓。
    let regen = Math.round((overfished ? 6 : 9 + (prev / w.lake.maxStock) * 5) * (temp < 0 || temp > 34 ? 0.65 : 1));
    if (prev <= 2) regen = Math.max(regen, 8);
    // 兼容既有每日保底补充，同时体现生态波动上限。
    w.lake.stock = clamp(Math.max(DAILY_STOCK, prev + regen), 0, w.lake.maxStock);
    w.lake.regen = regen;
    w.lake.day = day;
    w.lake.health = clamp(Math.round(w.lake.health + (overfished ? -10 : 6)), 20, 100);
  }
  return w.lake;
}
export function lakeStatus(w) {
  const lake = syncLake(w);
  const ratio = lake.stock / (lake.maxStock || MAX_STOCK);
  const label = ratio >= 0.7 && lake.health >= 70 ? '生态丰沛' : ratio >= 0.45 ? '生态良好' : ratio >= 0.25 ? '轻度捕捞' : '资源紧张';
  return { stock: lake.stock, maxStock: lake.maxStock, health: lake.health, label };
}
function ensureAngling(p) {
  const s = p.angling && typeof p.angling === 'object' ? p.angling : {};
  const skill = clamp(Number(s.skill ?? p.interests?.钓鱼) || 0, 0, 10);
  const species = s.species && typeof s.species === 'object' ? { ...s.species } : {};
  if (typeof s.last === 'string' && s.last && !species[s.last]) species[s.last] = Math.max(1, Number(s.count) || 1);
  p.angling = {
    skill,
    count: Math.max(0, Math.floor(Number(s.count) || 0)),
    best: Math.max(0, Number(s.best) || 0),
    last: typeof s.last === 'string' ? s.last : '',
    species,
  };
  return p.angling;
}
export function prepare(w, p, log) {
  if (!w || !p) return false;
  const age = Number(p.age);
  if (w.weather === 3 || (Number.isFinite(age) && age < 12)) return false;
  const inv = bag(p), shop = Array.isArray(w.shops) ? w.shops[0] : null;
  const needRod = !(Number(inv.鱼竿) > 0), needBait = !(Number(inv.鱼饵) > 0);
  const cost = (needRod ? ROD_PRICE : 0) + (needBait ? BAIT_PRICE : 0);
  const cash = Number(p.cash) || 0;
  if (cash < cost) return false;
  if (cost > 0 && !shop) return false;
  if (needRod && shop?.stock && Number.isFinite(shop.stock.鱼竿) && shop.stock.鱼竿 < 1) return false;
  if (needBait && shop?.stock && Number.isFinite(shop.stock.鱼饵) && shop.stock.鱼饵 < 1) return false;
  if (cost > 0) {
    p.cash = cash - cost;
    shop.cash = (Number(shop.cash) || 0) + cost;
    if (shop.stock) {
      if (needRod && Number.isFinite(shop.stock.鱼竿)) shop.stock.鱼竿 -= 1;
      if (needBait && Number.isFinite(shop.stock.鱼饵)) shop.stock.鱼饵 -= 1;
    }
    if (needRod) inv.鱼竿 = 1;
    if (needBait) inv.鱼饵 = BAIT_PACK;
    const parts = [needRod && '鱼竿', needBait && '鱼饵'].filter(Boolean).join('和');
    say(log, '交易', `${p.name} 购买${parts}，花费${cost}元`, p);
  }
  inv.鱼饵 = Number(inv.鱼饵) - 1;
  return true;
}
export function land(w, p, log) {
  if (!w || !p) return '';
  const ang = ensureAngling(p), lake = syncLake(w);
  const t = ((Number(w.t) || 0) % 1440 + 1440) % 1440;
  const hour = t / 60;
  const temp = Number.isFinite(w.temp) ? w.temp : 20;
  if (w.weather === 3 || lake.stock <= 0) return '';
  const period = hour >= 5 && hour < 9 ? '晨' : hour >= 9 && hour < 17 ? '昼' : hour >= 17 && hour < 21 ? '暮' : '夜';
  const ratio = lake.stock / (lake.maxStock || MAX_STOCK);
  let chance = { 晨: 0.5, 昼: 0.38, 暮: 0.56, 夜: 0.44 }[period] + ang.skill * 0.035;
  if (w.weather === 4) chance *= 0.75;
  if (w.weather === 2) chance *= 1.08;
  if (temp < 2 || temp > 34) chance *= 0.82;
  if (ratio < 0.3) chance *= 0.65;
  chance = clamp(chance, 0.05, 0.92);
  if (Math.random() >= chance) {
    say(log, '钓鱼', `${p.name || '居民'}${period}${w.weather === 4 ? '雪中' : ''}收线，空竿`, p);
    return '';
  }
  const pool = FISH.map((f) => {
    let mult = 1;
    if (f.name === '雪鳟' && (w.weather === 4 || temp <= 6)) mult *= 2.5;
    if (f.name === '虹鳟' && temp >= 4 && temp <= 18) mult *= 1.9;
    if (f.name === '鲈鱼' && period === '暮') mult *= 1.8;
    if (f.name === '鲶鱼' && (period === '夜' || w.weather === 2)) mult *= 2.1;
    if (f.name === '草鱼' && temp >= 20 && w.weather === 0) mult *= 1.6;
    if (f.name === '银鲴' && period === '昼' && w.weather === 0) mult *= 1.5;
    if (f.name === '青鱼' && ratio < 0.45) mult *= 0.25;
    if (f.name === '金鳞鲤') mult = (ratio >= 0.55 && lake.health >= 70) ? 1 + ang.skill * 0.12 : 0;
    return { ...f, w: f.w * mult };
  }).filter((f) => f.w > 0);
  const total = pool.reduce((a, f) => a + f.w, 0);
  let r = Math.random() * total, fish = pool[pool.length - 1];
  for (const f of pool) { r -= f.w; if (r <= 0) { fish = f; break; } }
  const weight = Number((fish.min + Math.random() * (fish.max - fish.min)).toFixed(2));
  lake.stock -= 1;
  if (lake.stock < 6) lake.health = clamp(lake.health - 2, 20, 100);
  const isNew = !ang.species[fish.name];
  ang.species[fish.name] = (ang.species[fish.name] || 0) + 1;
  ang.count += 1;
  ang.best = Math.max(ang.best, weight);
  ang.skill = Math.min(10, ang.skill + 1);
  ang.last = fish.name;
  const inv = bag(p);
  inv.鲜鱼 = Math.max(0, Math.floor(Number(inv.鲜鱼) || 0)) + 1;
  const tag = isNew ? ' · 新图鉴' : fish.rare ? ' · 稀有' : '';
  say(log, '钓鱼', `${p.name || '居民'}钓到${fish.name}（${weight}kg${tag}，餐厅收购价${FISH_PRICE}元）`, p);
  return fish.name;
}
export function sell(w, p, log) {
  if (!w || !p) return 0;
  const inv = bag(p);
  const fishCount = Math.max(0, Math.floor(Number(inv.鲜鱼) || 0));
  const shop = Array.isArray(w.shops) ? w.shops[3] : null;
  if (!shop || fishCount <= 0) return 0;
  const cash = Math.max(0, Number(shop.cash) || 0);
  const n = Math.min(fishCount, Math.floor(cash / FISH_PRICE));
  if (n <= 0) return 0;
  const money = n * FISH_PRICE;
  p.cash = (Number(p.cash) || 0) + money;
  shop.cash = cash - money;
  inv.鲜鱼 = fishCount - n;
  if (!shop.stock || typeof shop.stock !== 'object') shop.stock = {};
  shop.stock.鲜鱼 = (Number(shop.stock.鲜鱼) || 0) + n;
  log('交易', p.name + ' 向餐厅出售' + n + '条鲜鱼，收入' + money + '元', p, null, 3);
  return n;
}
