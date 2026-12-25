// 拾光镇数据驱动世界引擎：ECS 组件存储 + 声明式线路/站点引擎 + 工作流图 + Utility AI 评分器
import { east, south, buildings as B, roads as R } from './public/world.mjs';

export const WORKFLOWS = {
  commute: ['walk_to_stop', 'board', 'travel', 'alight', 'work'],
  air_trip: ['taxi_or_walk', 'check_in', 'board', 'fly', 'land', 'alight'],
  build_site: ['clear_trees', 'level_ground', 'deliver_materials', 'construct', 'open'],
  sanitation: ['sweep_litter', 'load_cart', 'haul_truck', 'dump_depot', 'recycle'],
  repair: ['take_call', 'dispatch_vehicle', 'alight', 'fix', 'return'],
};

const WORLD_BOUNDS = { minX: -3000, maxX: 4400, minY: -2000, maxY: 3000 };
const RIVER_X = 740;
const RIVER_HALF_W = 64;

// --- 统一几何占地与防重叠校验算法（所有机场/高铁/地铁/未开垦区/新建工厂共用） ---
export function footprintOfBuilding(b, pad = 0) {
  const top = Math.min(b.y - 68, b.road ? b.road.y - 80 : b.y - 68);
  const bot = (b.road ? b.road.y : b.y) + 40;
  return { x1: b.x - 84 - pad, x2: b.x + 84 + pad, y1: top - pad, y2: bot + pad };
}

export function footprintOfRouteStop(kind, st, pad = 0) {
  if (kind === 'air') {
    // 覆盖 420×62 跑道 + 158×54 航站楼(y-72) + 廊桥 + 塔台(x+92,y-72)
    return { x1: st.x - 240 - pad, x2: st.x + 240 + pad, y1: st.y - 122 - pad, y2: st.y + 52 + pad };
  }
  if (kind === 'hsr') {
    // 覆盖主站房(x+26,y,42×80) + 进出站口(x+46,y±18)
    return { x1: st.x - 28 - pad, x2: st.x + 76 + pad, y1: st.y - 58 - pad, y2: st.y + 58 + pad };
  }
  // metro 地下站双进出站口(x±15,y)
  return { x1: st.x - 38 - pad, x2: st.x + 38 + pad, y1: st.y - 30 - pad, y2: st.y + 30 + pad };
}

export function footprintOfDistrict(ds, pad = 0) {
  const hw = (ds.w || 320) / 2;
  const hh = (ds.h || 220) / 2;
  return { x1: ds.x - hw - pad, x2: ds.x + hw + pad, y1: ds.y - hh - pad, y2: ds.y + hh + pad };
}

export function boxOverlapsBox(a, b, pad = 0) {
  return !(a.x2 + pad <= b.x1 || a.x1 - pad >= b.x2 || a.y2 + pad <= b.y1 || a.y1 - pad >= b.y2);
}

function pointToSegDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

function segIntersectsRect(ax, ay, bx, by, r) {
  // Cohen-Sutherland 风格采样 + 边界相交检测（足够快且精确）
  if (Math.max(ax, bx) < r.x1 || Math.min(ax, bx) > r.x2 || Math.max(ay, by) < r.y1 || Math.min(ay, by) > r.y2) {
    return false;
  }
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 28));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
    if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return true;
  }
  return false;
}

export function boxHitsRoad(box, roads = R, margin = 38) {
  const r = { x1: box.x1 - margin, x2: box.x2 + margin, y1: box.y1 - margin, y2: box.y2 + margin };
  for (const rd of roads) {
    for (let i = 1; i < rd.length; i++) {
      const a = rd[i - 1], b = rd[i];
      if (segIntersectsRect(a.x, a.y, b.x, b.y, r)) return true;
      // 防止细长边缘擦过路口
      if (pointToSegDist((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2, a.x, a.y, b.x, b.y) < margin) return true;
    }
  }
  return false;
}

export function boxHitsRiver(box, margin = 12) {
  return box.x1 < RIVER_X + RIVER_HALF_W + margin && box.x2 > RIVER_X - RIVER_HALF_W - margin;
}

export function inWorldBounds(box) {
  return box.x1 >= WORLD_BOUNDS.minX && box.x2 <= WORLD_BOUNDS.maxX && box.y1 >= WORLD_BOUNDS.minY && box.y2 <= WORLD_BOUNDS.maxY;
}

export function isClearBox(box, opts = {}) {
  const {
    buildings = B,
    roads = R,
    placedBoxes = [],
    roadMargin = 38,
    riverMargin = 14,
    pad = 16,
    allowRiver = false,
  } = opts;
  if (!inWorldBounds(box)) return false;
  if (!allowRiver && boxHitsRiver(box, riverMargin)) return false;
  if (boxHitsRoad(box, roads, roadMargin)) return false;
  for (const b of buildings) {
    if (boxOverlapsBox(box, footprintOfBuilding(b), pad)) return false;
  }
  for (const pb of placedBoxes) {
    if (boxOverlapsBox(box, pb, pad)) return false;
  }
  return true;
}

// 供新建建筑/工厂选址调用：检查候选地块是否与任何机场、站点或未开垦规划区重叠
export function hitsWorldInfra(box, w, pad = 24) {
  if (!w) return false;
  for (const rt of w.routes || []) {
    for (const st of rt.stops || []) {
      if (boxOverlapsBox(box, footprintOfRouteStop(rt.kind, st), pad)) return true;
    }
  }
  for (const ds of w.districts || []) {
    if (ds.developed) continue;
    if (boxOverlapsBox(box, footprintOfDistrict(ds), pad)) return true;
  }
  return false;
}

// 螺旋外扩搜索最近合法空地
export function findClearSpot(idealX, idealY, makeBox, opts = {}) {
  const step = opts.step || 80;
  const maxRadius = opts.maxRadius || 2800;
  const candidates = [[idealX, idealY]];
  for (let r = step; r <= maxRadius; r += step) {
    const segs = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      candidates.push([Math.round(idealX + Math.cos(ang) * r), Math.round(idealY + Math.sin(ang) * r)]);
    }
  }
  for (const [cx, cy] of candidates) {
    const box = makeBox(cx, cy);
    if (isClearBox(box, opts)) return { x: cx, y: cy, box };
  }
  return null;
}

const DEFAULT_ROUTES = () => [
  {
    id: 'hsr-1',
    kind: 'hsr',
    name: '京拾跨城高铁 G202',
    color: '#2c679c',
    speed: 0.014,
    pos: 0,
    dir: 1,
    dwell: 0,
    stopIdx: 0,
    timetable: [
      { code: 'G202', dep: '07:20', arr: '07:58', from: '拾光南站', to: '北郊物流站' },
      { code: 'G208', dep: '12:15', arr: '12:52', from: '北郊物流站', to: '拾光南站' },
      { code: 'G216', dep: '18:30', arr: '19:08', from: '拾光南站', to: '东岭新城站' },
    ],
    stops: [
      { id: 'hsr-south', name: '拾光南站', x: east(520), y: south(1160), waiting: 3 },
      { id: 'hsr-bay', name: '南湾新区站', x: east(1460), y: south(1160), waiting: 2 },
      { id: 'hsr-east', name: '东岭新城站', x: east(1680), y: south(460), waiting: 2 },
      { id: 'hsr-north', name: '北郊物流站', x: east(1560), y: south(-60), waiting: 1 },
    ],
  },
  {
    id: 'metro-1',
    kind: 'metro',
    name: '地铁 1 号环城线',
    color: '#2e8b6a',
    speed: 0.022,
    pos: 0,
    dir: 1,
    dwell: 0,
    stopIdx: 0,
    timetable: [
      { code: 'M1-01', dep: '06:00', arr: '23:30', interval: '每6分钟一班' },
    ],
    stops: [
      { id: 'm-guihua', name: '桂花小区站', x: east(60), y: south(280), waiting: 3 },
      { id: 'm-hosp', name: '医院站', x: east(340), y: south(110), waiting: 2 },
      { id: 'm-plaza', name: '中央广场站', x: east(340), y: south(690), waiting: 4 },
      { id: 'm-tech', name: '科技园站', x: east(920), y: south(240), waiting: 2 },
      { id: 'm-east', name: '东岭新城站', x: east(1420), y: south(280), waiting: 1 },
      { id: 'm-south', name: '南湾站', x: east(1180), y: south(860), waiting: 2 },
      { id: 'm-hsr', name: '高铁枢纽站', x: east(580), y: south(1010), waiting: 3 },
    ],
  },
  {
    id: 'air-1',
    kind: 'air',
    name: 'SG101 跨城航线',
    color: '#3b73a5',
    speed: 0.015,
    pos: 0,
    dir: 1,
    dwell: 0,
    stopIdx: 0,
    timetable: [
      { code: 'SG101', dep: '08:10', arr: '08:45', from: '拾光主机场', to: '南湖通用机场' },
      { code: 'SG102', dep: '11:30', arr: '12:08', from: '南湖通用机场', to: '东岭国际机场' },
      { code: 'SG103', dep: '16:20', arr: '17:00', from: '东岭国际机场', to: '拾光主机场' },
      { code: 'SG104', dep: '20:05', arr: '20:40', from: '拾光主机场', to: '东岭国际机场' },
    ],
    stops: [
      { id: 'ap-nw', name: '拾光主机场', x: east(-560), y: south(-300), waiting: 4 },
      { id: 'ap-se', name: '南湖通用机场', x: east(1720), y: south(1180), waiting: 2 },
      { id: 'ap-ne', name: '东岭国际机场', x: east(1980), y: south(-260), waiting: 3 },
    ],
  },
];

const DEFAULT_DISTRICTS = () => [
  { id: 'east-new', name: '东岭新城', x: east(1520), y: south(200), w: 340, h: 240, developed: false, progress: 0, desc: '未开垦空地 · 可招标开发商业与住宅' },
  { id: 'bay-new', name: '南湾新区', x: east(1460), y: south(940), w: 340, h: 240, developed: false, progress: 0, desc: '未开垦滨水区 · 预留物流与文旅用地' },
];

// 自动核验与迁移旧存档坐标：保证所有机场、高铁站、地铁站、未开垦新区零重叠
export function repairWorldLayout(w, log) {
  const defStops = new Map();
  for (const rt of DEFAULT_ROUTES()) {
    for (const st of rt.stops) defStops.set(st.id, st);
  }
  const defDistricts = new Map(DEFAULT_DISTRICTS().map(d => [d.id, d]));

  const placedBoxes = [];
  let moved = 0;

  // 1) 优先锁定占地最大的机场，再高铁，再地铁，保证大设施永远有开阔净空
  const orderedRoutes = [...(w.routes || [])].sort((a, b) => {
    const rank = { air: 0, hsr: 1, metro: 2 };
    return (rank[a.kind] ?? 3) - (rank[b.kind] ?? 3);
  });

  for (const rt of orderedRoutes) {
    const roadMargin = rt.kind === 'air' ? 90 : rt.kind === 'hsr' ? 50 : 34;
    const pad = rt.kind === 'air' ? 40 : 22;
    for (const st of rt.stops || []) {
      const box = footprintOfRouteStop(rt.kind, st);
      if (isClearBox(box, { buildings: B, roads: R, placedBoxes, roadMargin, pad })) {
        placedBoxes.push(box);
        continue;
      }
      const def = defStops.get(st.id);
      const targetX = def ? def.x : st.x;
      const targetY = def ? def.y : st.y;
      const found = findClearSpot(
        targetX,
        targetY,
        (x, y) => footprintOfRouteStop(rt.kind, { x, y }),
        { buildings: B, roads: R, placedBoxes, roadMargin, pad, step: rt.kind === 'air' ? 120 : 60 },
      );
      if (found) {
        st.x = found.x;
        st.y = found.y;
        placedBoxes.push(found.box);
        moved++;
        if (log) log('规划', `空间防重叠引擎已将「${st.name}」迁移至开阔净空地块 (${found.x}, ${found.y})。`, null, null, 53);
      } else {
        placedBoxes.push(box);
      }
    }
  }

  // 2) 未开垦新区地块必须是大片纯净空地，不能框住任何建筑、道路、河流或机场
  for (const ds of w.districts || []) {
    ds.w = Math.max(ds.w || 340, 320);
    ds.h = Math.max(ds.h || 240, 220);
    if (ds.developed) continue;
    const box = footprintOfDistrict(ds);
    if (isClearBox(box, { buildings: B, roads: R, placedBoxes, roadMargin: 60, pad: 30 })) {
      placedBoxes.push(box);
      continue;
    }
    const def = defDistricts.get(ds.id);
    const targetX = def ? def.x : ds.x;
    const targetY = def ? def.y : ds.y;
    const found = findClearSpot(
      targetX,
      targetY,
      (x, y) => footprintOfDistrict({ x, y, w: ds.w, h: ds.h }),
      { buildings: B, roads: R, placedBoxes, roadMargin: 60, pad: 30, step: 80 },
    );
    if (found) {
      ds.x = found.x;
      ds.y = found.y;
      placedBoxes.push(found.box);
      moved++;
      if (log) log('规划', `空间防重叠引擎已将未开垦规划区「${ds.name}」重新划定至净空区域 (${found.x}, ${found.y})。`, null, null, 53);
    } else {
      placedBoxes.push(box);
    }
  }

  w.layoutVersion = 2;
  return moved;
}

export function ensureWorldEngine(w) {
  w.ecs ??= { nextId: 1, entities: {} };
  if (!Array.isArray(w.routes) || !w.routes.length) w.routes = DEFAULT_ROUTES();
  if (!Array.isArray(w.districts) || !w.districts.length) w.districts = DEFAULT_DISTRICTS();
  if (w.layoutVersion !== 2) repairWorldLayout(w);
  return w;
}

export function createEntity(w, kind, components = {}) {
  ensureWorldEngine(w);
  const id = 'e' + (w.ecs.nextId++);
  w.ecs.entities[id] = { id, kind, ...components };
  return w.ecs.entities[id];
}

export function queryEntities(w, ...comps) {
  ensureWorldEngine(w);
  return Object.values(w.ecs.entities).filter(e => comps.every(c => c in e));
}

// Utility AI 效用评分调度：按状态、情绪、资产与城市需求为候选动作打分
export function scoreTasks(p, w) {
  const candidates = [
    { id: 'rest', action: '在家休息', score: Math.max(0, (45 - (p.energy ?? 80)) * 2) },
    { id: 'eat', action: '找吃的', score: Math.max(0, (50 - (p.food ?? 80)) * 2.2) },
    { id: 'heal', action: '去医院看病', score: p.ill || (p.health ?? 100) < 55 ? 95 : 0 },
    { id: 'work', action: '上班干活', score: p.job && p.job !== '待业' ? 40 : 0 },
    { id: 'lumber', action: '去森林伐木', score: p.age >= 18 && (p.cash ?? 0) < 150 ? 46 : 8 },
    { id: 'game', action: '在家打游戏', score: p.age < 35 && !w.network?.outage ? 26 : 4 },
    { id: 'transit', action: '乘地铁/高铁出行', score: (p.emotions?.孤独 || 0) >= 25 || (p.mood ?? 50) > 65 ? 32 : 12 },
    { id: 'bid', action: '参与政府招标', score: p.age >= 18 && (p.cash ?? 0) >= 180 ? 38 + (p.values?.进取 || 0) * 0.4 : 0 },
  ];
  return candidates.sort((a, b) => b.score - a.score);
}

// 线路车辆沿 stops 往返运行（支持动态追加新站点，无需改代码）
export function routePoint(route) {
  const stops = route.stops || [];
  if (stops.length < 2) return stops[0] || { x: 0, y: 0, z: 0 };
  const idx = Math.max(0, Math.min(stops.length - 2, Math.floor(route.pos)));
  const f = route.pos - idx;
  const a = stops[idx], b = stops[idx + 1];
  const x = a.x + (b.x - a.x) * f;
  const y = a.y + (b.y - a.y) * f;
  const z = route.kind === 'air' ? 3.5 + Math.sin(f * Math.PI) * 145 : route.kind === 'hsr' ? 6.5 : 1;
  const yaw = Math.atan2(b.y - a.y, b.x - a.x) + (route.dir < 0 ? Math.PI : 0);
  return { x, y, z, yaw, f, idx };
}

export function worldEngine(w, log) {
  ensureWorldEngine(w);

  function addStation(routeId, name, x, y) {
    const r = w.routes.find(rt => rt.id === routeId);
    if (!r || !name) return null;
    const placedBoxes = [];
    for (const rt of w.routes || []) {
      for (const st of rt.stops || []) placedBoxes.push(footprintOfRouteStop(rt.kind, st));
    }
    for (const ds of w.districts || []) {
      if (!ds.developed) placedBoxes.push(footprintOfDistrict(ds));
    }
    const roadMargin = r.kind === 'air' ? 90 : r.kind === 'hsr' ? 50 : 34;
    const pad = r.kind === 'air' ? 40 : 22;
    const found = findClearSpot(
      x,
      y,
      (cx, cy) => footprintOfRouteStop(r.kind, { x: cx, y: cy }),
      { buildings: B, roads: R, placedBoxes, roadMargin, pad, step: r.kind === 'air' ? 120 : 60 },
    );
    const sx = found ? found.x : x;
    const sy = found ? found.y : y;
    const st = { id: 'st-' + Date.now().toString(36) + '-' + r.stops.length, name, x: sx, y: sy, waiting: 1 };
    r.stops.push(st);
    createEntity(w, 'station', { routeId, name, x: sx, y: sy, waiting: 1 });
    log('建设', `线路「${r.name}」新增站点「${name}」(${sx}, ${sy})，已接入实时调度引擎。`, null, null, 53);
    return st;
  }

  function tick() {
    for (const r of w.routes) {
      const n = r.stops.length;
      if (n < 2) continue;
      if (r.dwell > 0) { r.dwell -= 1; continue; }
      r.pos += r.speed * r.dir;
      const maxPos = n - 1;
      if (r.pos >= maxPos) { r.pos = maxPos; r.dir = -1; r.dwell = 12; }
      else if (r.pos <= 0) { r.pos = 0; r.dir = 1; r.dwell = 12; }
      // 到站检测与实名客流更新
      const nearIdx = Math.round(r.pos);
      if (Math.abs(r.pos - nearIdx) < r.speed * 0.6 && r.stopIdx !== nearIdx) {
        r.stopIdx = nearIdx;
        r.dwell = 10;
        const st = r.stops[nearIdx];
        st.waiting = Math.max(0, Math.min(8, st.waiting + Math.floor(Math.random() * 4) - 1));
        const pool = (w.people || []).filter(p => !p.dead && p.age >= 12);
        st.passengers = [];
        for (let k = 0; k < Math.min(st.waiting, pool.length); k++) {
          const p = pool[(nearIdx * 7 + k * 5 + Math.floor(w.t / 30)) % pool.length];
          if (p && !st.passengers.includes(p.name)) st.passengers.push(p.name);
        }
        if (w.t % 60 === 0 || r.kind === 'air') {
          log('交通', `${r.name} 抵达「${st.name}」，候车/候机 ${st.waiting} 人${st.passengers.length ? '（' + st.passengers.slice(0, 3).join('、') + '）' : ''}。`, null, null, 53);
        }
      }
    }
  }

  return { tick, addStation, scoreTasks, createEntity, queryEntities };
}
