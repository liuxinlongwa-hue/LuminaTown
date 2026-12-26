// 拾光镇数据驱动世界引擎：ECS 组件存储 + 声明式线路/站点引擎 + 工作流图 + Utility AI 评分器
import { east, south, buildings as B, roads as R, townMap } from './public/world.mjs';

export const WORKFLOWS = {
  commute: ['walk_to_stop', 'board', 'travel', 'alight', 'work'],
  air_trip: ['taxi_or_walk', 'check_in', 'board', 'fly', 'land', 'alight'],
  build_site: ['clear_trees', 'level_ground', 'deliver_materials', 'construct', 'open'],
  sanitation: ['sweep_litter', 'load_cart', 'haul_truck', 'dump_depot', 'recycle'],
  repair: ['take_call', 'dispatch_vehicle', 'alight', 'fix', 'return'],
};

const WORLD_BOUNDS = { minX: -7200, maxX: 8000, minY: -5200, maxY: 5200 };
const RIVER_X = 740;
const RIVER_HALF_W = 64;

// --- 统一几何占地与防重叠校验算法（所有机场/高铁/地铁/未开垦区/新建工厂共用） ---
export function footprintOfBuilding(b, pad = 0) {
  if (b.id === 10) {
    // 扩大版墓园真实占地（224×144 + 护栏退让）
    return { x1: b.x - 126 - pad, x2: b.x + 126 + pad, y1: b.y - 96 - pad, y2: (b.road ? b.road.y : b.y) + 72 + pad };
  }
  if (b.id === 43) {
    return { x1: b.x - 108 - pad, x2: b.x + 108 + pad, y1: b.y - 84 - pad, y2: (b.road ? b.road.y : b.y) + 52 + pad };
  }
  const top = Math.min(b.y - 72, b.road ? b.road.y - 86 : b.y - 72);
  const bot = (b.road ? b.road.y : b.y) + 46;
  return { x1: b.x - 88 - pad, x2: b.x + 88 + pad, y1: top - pad, y2: bot + pad };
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

// 浮空岛安全建设红线（严格落在草坪地皮内部，距离悬崖边缘留足安全缓冲，绝不越界悬空）
export function insideIsland(x, y, margin = 320) {
  const rx = 3900 - margin;
  const ry = 2800 - margin;
  const dx = Math.abs(x - 700) / rx;
  const dy = Math.abs(y - 600) / ry;
  return Math.pow(dx, 5.5) + Math.pow(dy, 5.5) <= 1.0;
}

// 螺旋外扩搜索最近合法空地（严格在浮空岛安全范围内 + 零重合 + 零压路 + 40px 规整网格对齐）
export function findClearSpot(idealX, idealY, makeBox, opts = {}) {
  const step = opts.step || 80;
  const maxRadius = opts.maxRadius || 3400;
  const margin = opts.islandMargin ?? 320;
  // 若理想点本身在岛外，先拉回岛内边界附近再螺旋找最近的规整净空地块
  let sx = idealX, sy = idealY;
  if (!insideIsland(sx, sy, margin)) {
    const scaleX = (3900 - margin - 80) / Math.max(1, Math.abs(sx - 700));
    const scaleY = (2800 - margin - 80) / Math.max(1, Math.abs(sy - 600));
    const k = Math.min(1, scaleX, scaleY) * 0.92;
    sx = Math.round((700 + (sx - 700) * k) / 40) * 40;
    sy = Math.round((600 + (sy - 600) * k) / 40) * 40;
  }
  const candidates = [[Math.round(sx / 40) * 40, Math.round(sy / 40) * 40]];
  for (let r = step; r <= maxRadius; r += step) {
    const segs = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const cx = Math.round((sx + Math.cos(ang) * r) / 40) * 40;
      const cy = Math.round((sy + Math.sin(ang) * r) / 40) * 40;
      candidates.push([cx, cy]);
    }
  }
  for (const [cx, cy] of candidates) {
    if (!insideIsland(cx, cy, margin)) continue;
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
  { id: 'east-new', name: '拾光东区', x: east(1520), y: south(200), w: 340, h: 240, developed: false, progress: 0, desc: '拾光镇东翼未开垦地块 · 可招标开发商业与住宅' },
  { id: 'bay-new', name: '拾光南岸新区', x: east(1460), y: south(940), w: 340, h: 240, developed: false, progress: 0, desc: '拾光镇南岸未开垦滨水区 · 预留物流与文旅用地' },
];

// 公共安全、司法、急救与国防应急机构（河西+河东双片区全覆盖，独立坐标不占用 baseCount 编号，100% 兼容既有存档！）
const DEFAULT_INSTITUTIONS = () => [
  { id: 'fire', kind: 'fire', name: '河东消防救援大队', zone: '河东', role: '消防员', quota: 4, staffIds: [], x: east(1120), y: south(460), desc: '河东工业与住宅片区火灾扑救与应急抢险 · 配备消防车' },
  { id: 'fire_west', kind: 'fire', name: '城西消防特勤站', zone: '河西', role: '消防员', quota: 4, staffIds: [], x: east(-760), y: south(-120), desc: '河西学校、商业街与居民区快速灭火与急救破拆' },
  { id: 'substation', kind: 'police_sub', name: '南岸派出所', zone: '河东', role: '民警', quota: 3, staffIds: [], x: east(760), y: south(960), desc: '河东社区治安巡防、纠纷调解与酒店实名抽查' },
  { id: 'substation_north', kind: 'police_sub', name: '学府路派出所', zone: '河西', role: '民警', quota: 3, staffIds: [], x: east(-620), y: south(-540), desc: '河西学校、商业街及居民小区治安巡防与反诈' },
  { id: 'clinic_east', kind: 'clinic_sub', name: '河东社区急救站', zone: '河东', role: '急救医生', quota: 3, staffIds: [], x: east(1180), y: south(160), desc: '河东片区 24 小时院前急救与火场伤员救治' },
  { id: 'court', kind: 'court', name: '拾光人民法院', zone: '全镇', role: '法官', quota: 2, staffIds: [], x: east(1280), y: south(580), desc: '依法审理偷漏税、治安及民事纠纷案件' },
  { id: 'prison', kind: 'prison', name: '拾光监狱', zone: '全镇', role: '狱警', quota: 3, staffIds: [], x: east(1680), y: south(-560), desc: '依法关押与教育改造经法院判决的服刑人员' },
  { id: 'army', kind: 'army', name: '驻镇卫戍营', zone: '全镇', role: '官兵', quota: 4, staffIds: [], x: east(-420), y: south(920), desc: '国防巡防与极端天气抢险救灾支援部队' },
];

// 为每个公共机构补齐真实活人编制（支持本城居民与跨城招录的消防员/民警/急救医生/法官）
export function ensureInstitutionStaff(w) {
  if (!Array.isArray(w.institutions) || !Array.isArray(w.people)) return;
  const P = w.people;
  const used = new Set();
  for (const inst of w.institutions) {
    inst.staffIds = (inst.staffIds || []).filter(id => {
      const p = P[id];
      if (!p || p.dead || used.has(id)) return false;
      used.add(id);
      return true;
    });
  }
  const outerOrigins = ['南湾港城', '东岭山城', '云溪古镇'];
  for (const inst of w.institutions) {
    const need = (inst.quota || 3) - inst.staffIds.length;
    if (need <= 0) continue;
    const bizOwners = new Set((w.plots || []).filter(l => !l.closed && l.kind >= 3).map(l => l.owner));
    for (const s of (w.shops || []).slice(0, 55)) if (s?.boss != null) bizOwners.add(s.boss);
    const cands = P.filter(p => !p.dead && p.age >= 20 && p.age <= 52 && !used.has(p.id) && !bizOwners.has(p.id) && !['学生', '市长'].includes(p.job) && !/老板|董事长|大亨|农场主/.test(p.job || ''));
    // 优先选已从事相近职业或待业/普通职员的活人居民
    cands.sort((a, b) => ((b.job === inst.role || b.job === '警察' || b.job === '待业') ? 1 : 0) - ((a.job === inst.role || a.job === '警察' || a.job === '待业') ? 1 : 0));
    for (let i = 0; i < Math.min(need, cands.length); i++) {
      const p = cands[i];
      p.job = inst.role || '公务员';
      p.instId = inst.id;
      p.originCity = '拾光城';
      inst.staffIds.push(p.id);
      used.add(p.id);
    }
  }
}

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

  // 3) 自动巡检并迁移旧存档里压马路/交叉口或与墓园/垃圾站/其他建筑重叠的 plot（按旋转外接包络盒 ±96px 检测）
  const baseBoxes = B.filter(b => b && b.id < 55).map(b => footprintOfBuilding(b, 12));
  baseBoxes.push({ x1: 1880 - 66, x2: 1880 + 66, y1: -153 - 52, y2: -153 + 52 }); // 固定净空垃圾站
  for (const plot of w.plots || []) {
    if (plot.kind < 0) continue;
    const pBox = { x1: plot.x - 96, x2: plot.x + 96, y1: plot.y - 162, y2: plot.y + 52 };
    const hitsBase = baseBoxes.some(bx => boxOverlapsBox(pBox, bx, 10));
    const hitsPlaced = placedBoxes.some(bx => boxOverlapsBox(pBox, bx, 16));
    const otherRoads = R.filter(rd => !rd.some(n => n.x === plot.x && n.y === plot.y));
    const hitsRoad = boxHitsRoad(pBox, otherRoads, 58);
    // 同步检测 plot 自身连接父节点的支路线段是否斜穿了松风森林/广场/监察局/住宅等无关建筑！
    const fromB = B[plot.from];
    const segHitsAny = (fx, fy, tx, ty) => B.some(b => {
      // 关键修复：绝对不跳过 b.id === plot.from！否则从广场(11)/松风酒店(47)/食品加工厂(61)往北拉路会直接压穿它们自己！
      if (!b || b.id === plot.id) return false;
      const rx = b.id === 11 ? 74 : b.id === 43 ? 92 : b.id === 10 ? 120 : 58;
      const ry = b.id === 11 ? 64 : b.id === 43 ? 76 : b.id === 10 ? 96 : 44;
      return boxHitsRoad({ x1: b.x - rx, x2: b.x + rx, y1: b.y - ry, y2: b.y + ry }, [[{ x: fx, y: fy }, { x: tx, y: ty }]], 22);
    });
    const outOfIsland = !insideIsland(plot.x, plot.y, 320);
    const hitsBranch = !fromB?.road || segHitsAny(fromB.road.x, fromB.road.y, plot.x, plot.y);
    if (!outOfIsland && !hitsBase && !hitsPlaced && !hitsRoad && !hitsBranch) {
      placedBoxes.push(pBox);
      continue;
    }
    // 优先尝试换一个不穿任何建筑的最近直通父节点（仅当建筑本身已在岛内时）
    if (!outOfIsland && !hitsBase && !hitsPlaced && !hitsRoad && hitsBranch) {
      const cleanParent = B.filter(b => b && b.id < 55 && b.road && !segHitsAny(b.road.x, b.road.y, plot.x, plot.y))
        .sort((a, b) => Math.hypot(a.road.x - plot.x, a.road.y - plot.y) - Math.hypot(b.road.x - plot.x, b.road.y - plot.y))[0];
      if (cleanParent) {
        plot.from = cleanParent.id;
        moved++;
        placedBoxes.push(pBox);
        if (log) log('政务', `规划局改线：「${plot.name}」连接支路原穿占建筑/绿地，已重新接入「${cleanParent.name}」旁道路。`, null, null, plot.id);
        continue;
      }
    }
    const found = findClearSpot(
      plot.x,
      plot.y,
      (x, y) => ({ x1: x - 96, x2: x + 96, y1: y - 162, y2: y + 52 }),
      { buildings: B.filter(b => b && b.id < 55), roads: otherRoads, placedBoxes: [...placedBoxes, { x1: 1880 - 66, x2: 1880 + 66, y1: -153 - 52, y2: -153 + 52 }], roadMargin: 60, pad: 22, step: 96, islandMargin: 320 },
    );
    if (found) {
      plot.x = found.x;
      plot.y = found.y;
      const bestParent = B.filter(b => b && b.id < 55 && b.road)
        .sort((a, b) => Math.hypot(a.road.x - found.x, a.road.y - found.y) - Math.hypot(b.road.x - found.x, b.road.y - found.y))[0];
      if (bestParent) plot.from = bestParent.id;
      placedBoxes.push(found.box);
      moved++;
      if (log) log('政务', `规划局红线整改：「${plot.name}」原址超出浮空岛范围或冲突，已规整迁至岛内地块 (${found.x}, ${found.y})。`, null, null, plot.id);
    } else {
      placedBoxes.push(pBox);
    }
  }

  // 3.5) 统一主城内部片区命名，避免与独立大世界外城（东岭山城/南湾港城）混淆
  for (const ds of w.districts || []) {
    if (ds.id === 'east-new' && ds.name === '东岭新城') ds.name = '拾光东区';
    if (ds.id === 'bay-new' && ds.name === '南湾新区') ds.name = '拾光南岸新区';
  }

  // 4) 确保河西/河东双消防站、多派出所、急救站、法院、卫戍营全部补齐并落在绝对净空地块（零压路、零重叠）
  const defInsts = DEFAULT_INSTITUTIONS();
  if (!Array.isArray(w.institutions) || !w.institutions.length) {
    w.institutions = defInsts;
  } else {
    for (const def of defInsts) {
      const existing = w.institutions.find(x => x.id === def.id);
      if (!existing) w.institutions.push(def);
      else {
        existing.zone ||= def.zone;
        existing.role ||= def.role;
        existing.quota ||= def.quota;
        existing.staffIds ??= [];
        if (def.id === 'fire' && existing.name === '消防救援大队') existing.name = def.name;
      }
    }
  }
  for (const inst of w.institutions) {
    const mk = (x, y) => ({ x1: x - 92, x2: x + 92, y1: y - 72, y2: y + 72 });
    const box = mk(inst.x, inst.y);
    if (insideIsland(inst.x, inst.y, 340) && isClearBox(box, { buildings: B, roads: R, placedBoxes, roadMargin: 56, pad: 22 })) {
      placedBoxes.push(box);
      continue;
    }
    const found = findClearSpot(inst.x, inst.y, mk, { buildings: B, roads: R, placedBoxes, roadMargin: 56, pad: 22, step: 90, islandMargin: 340 });
    if (found) {
      inst.x = found.x; inst.y = found.y;
      placedBoxes.push(found.box);
      moved++;
    } else {
      placedBoxes.push(box);
    }
  }
  // 5) 确保所有高铁站/地铁站/机场均严格落在浮空岛地皮内部
  for (const rt of w.routes || []) {
    const isAir = rt.kind === 'air';
    const margin = isAir ? 420 : 340;
    for (const st of rt.stops || []) {
      if (insideIsland(st.x, st.y, margin)) continue;
      const mk = (x, y) => isAir ? ({ x1: x - 180, x2: x + 180, y1: y - 90, y2: y + 90 }) : ({ x1: x - 75, x2: x + 75, y1: y - 55, y2: y + 55 });
      const found = findClearSpot(st.x, st.y, mk, { buildings: B, roads: R, placedBoxes, roadMargin: 48, pad: 20, step: 100, islandMargin: margin });
      if (found) {
        st.x = found.x; st.y = found.y;
        placedBoxes.push(found.box);
        moved++;
      }
    }
  }
  ensureInstitutionStaff(w);

  w.layoutVersion = 14;
  if (moved > 0) townMap(w.plots || []);
  return moved;
}

export function ensureWorldEngine(w) {
  w.ecs ??= { nextId: 1, entities: {} };
  if (!Array.isArray(w.routes) || !w.routes.length) w.routes = DEFAULT_ROUTES();
  if (!Array.isArray(w.districts) || !w.districts.length) w.districts = DEFAULT_DISTRICTS();
  if (!Array.isArray(w.institutions) || !w.institutions.length) w.institutions = DEFAULT_INSTITUTIONS();
  if (w.layoutVersion !== 13) repairWorldLayout(w);
  else ensureInstitutionStaff(w);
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
  const z = route.kind === 'air' ? 3.5 + Math.sin(f * Math.PI) * 145 : route.kind === 'hsr' ? 22.8 : 1;
  const yaw = Math.atan2(b.y - a.y, b.x - a.x) + (route.dir < 0 ? Math.PI : 0);
  return { x, y, z, yaw, f, idx };
}

export function worldEngine(w, log, hooks = {}) {
  const { city } = hooks;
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

  // 全城 AI 自主空间规划大脑：根据向外扩展的建筑分布，自主评估哪里缺消防站、派出所、急救站与地铁站，自己立项选址并配齐活人编制！
  function dirNameOf(x, y) {
    const dx = x - 520, dy = y - 330;
    const ns = dy < -450 ? '北' : dy > 450 ? '南' : '';
    const ew = dx < -450 ? '西' : dx > 450 ? '东' : '';
    return (ew + ns) ? (ew + ns + '郊') : '城心';
  }

  function autonomousCityBrain() {
    const S53 = w.shops?.[53];
    if (!S53 || !Array.isArray(w.institutions)) return;
    const placedBoxes = [
      ...(w.institutions || []).map(i => ({ x1: i.x - 92, x2: i.x + 92, y1: i.y - 72, y2: i.y + 72 })),
      ...(w.routes || []).flatMap(rt => (rt.stops || []).map(st => footprintOfRouteStop(rt.kind, st))),
    ];

    const findGap = (anchors) => {
      let worst = null, worstD = 0;
      for (const b of B) {
        if (!b) continue;
        let md = Infinity;
        for (const a of anchors) md = Math.min(md, Math.hypot(b.x - a.x, b.y - a.y));
        if (md > worstD) { worstD = md; worst = b; }
      }
      return { building: worst, dist: worstD };
    };

    const spawnInst = (kind, baseTitle, role, quota, cost, targetB, reason) => {
      const mk = (x, y) => ({ x1: x - 92, x2: x + 92, y1: y - 72, y2: y + 72 });
      const spot = findClearSpot(targetB.x, targetB.y, mk, { buildings: B, roads: R, placedBoxes, roadMargin: 56, pad: 24, step: 110, maxRing: 24 });
      if (!spot) return false;
      const zone = dirNameOf(spot.x, spot.y);
      const countSame = w.institutions.filter(i => i.kind === kind).length + 1;
      const name = `${zone}${baseTitle}${countSame > 2 ? countSame + '号' : ''}`;
      S53.cash = Math.max(0, S53.cash - cost);
      w.institutions.push({ id: `${kind}-${w.t}`, kind, name, zone, role, quota, staffIds: [], x: spot.x, y: spot.y, desc: `${zone}AI自主规划新建 · ${reason}` });
      ensureInstitutionStaff(w);
      log('政务', `🧠 AI市政规划局自主决策：监测到「${targetB.name}」一带${reason}，已拨款 ¥${cost} 在${zone}新建「${name}」并同步招录在编${role}！`, null, null, targetB.id);
      return true;
    };

    // 1) 消防响应盲区自主判断（距最近消防站 > 1550px）
    const fires = w.institutions.filter(i => i.kind === 'fire');
    if (fires.length < 8 && S53.cash >= 260) {
      const gap = findGap(fires);
      if (gap.building && gap.dist > 1550) {
        if (spawnInst('fire', '消防救援站', '消防员', 4, 220, gap.building, `距最近消防站达 ${Math.round(gap.dist)}m，存在灭火响应盲区`)) return;
      }
    }

    // 2) 治安巡防盲区自主判断（距最近公安局/派出所 > 1650px）
    const polices = [B[9], ...w.institutions.filter(i => i.kind === 'police_sub')].filter(Boolean);
    if (polices.length < 9 && S53.cash >= 240) {
      const gap = findGap(polices);
      if (gap.building && gap.dist > 1650) {
        if (spawnInst('police_sub', '派出所', '民警', 3, 200, gap.building, `距最近派出所达 ${Math.round(gap.dist)}m，急需加密社区警务`)) return;
      }
    }

    // 3) 急救医疗盲区自主判断（距医院/急救站 > 1850px）
    const clinics = [B[1], ...w.institutions.filter(i => i.kind === 'clinic_sub')].filter(Boolean);
    if (clinics.length < 6 && S53.cash >= 240) {
      const gap = findGap(clinics);
      if (gap.building && gap.dist > 1850) {
        if (spawnInst('clinic_sub', '社区急救站', '急救医生', 3, 200, gap.building, `距最近急救点达 ${Math.round(gap.dist)}m，需补强院前急救`)) return;
      }
    }

    // 4) 外围新街区轨道交通盲区自主延伸（距最近地铁/高铁站 > 1950px）
    const railStops = (w.routes || []).filter(r => r.kind === 'metro' || r.kind === 'hsr').flatMap(r => r.stops || []);
    const metro = (w.routes || []).find(r => r.kind === 'metro');
    if (metro && metro.stops.length < 12 && S53.cash >= 320 && railStops.length) {
      const gap = findGap(railStops);
      if (gap.building && gap.dist > 1950) {
        S53.cash -= 260;
        const zone = dirNameOf(gap.building.x, gap.building.y);
        addStation(metro.id, `${zone}新城站`, gap.building.x + 120, gap.building.y + 80);
        log('政务', `🧠 AI交通规划自主决策：监测到「${gap.building.name}」新片区距最近轨交站 ${Math.round(gap.dist)}m，已自动延伸地铁线并新建「${zone}新城站」！`, null, null, gap.building.id);
      }
    }
  }

  function tick() {
    // 每 6 游戏小时（360 分钟）执行一次全城 AI 自主规划大脑评估（消防/治安/急救/轨交盲区自主建站）
    if (w.t % 360 === 180) autonomousCityBrain();
    // 每日 08:00 市政规划局 AI 自动全城布局巡检、责令整改与扩建评估
    if (w.t % 1440 === 480) {
      const fixed = repairWorldLayout(w, log);
      if (fixed > 0) {
        log('政务', `规划局今日巡检完毕：已责令整改并迁移 ${fixed} 处占路/重叠地块，全镇道路与建筑已重新对齐。`, null, null, 53);
      } else {
        const undeveloped = (w.districts || []).filter(d => !d.developed).length;
        log('政务', `规划局今日巡检正常：全镇建筑零重叠、道路畅通${undeveloped ? `，尚有 ${undeveloped} 片预留新区可供后续开路扩建。` : '。'}`, null, null, 53);
      }
    }
    // 规划片区无限滚动外扩与真实建设闭环：只要市政国库钱够，就一直招标 → 真实调用 city.build() 修路建可交互实体楼 → 自动向外划出下一期新片区！
    if (w.t % 90 === 45) {
      const S53 = w.shops?.[53];
      const treasury = S53?.cash || 0;
      const alivePop = (w.people || []).filter(p => !p.dead).length;
      w.districts ??= [];
      for (const ds of w.districts) {
        if (ds.developed) continue;
        if (!ds.bidding && (treasury >= 900 || alivePop >= 100)) {
          ds.bidding = true;
          ds.progress = Math.max(ds.progress || 0, 15);
          log('招标', `政务厅正式启动「${ds.name}」土地出让招标（${ds.desc}），施工队已进场破土动工！`, null, null, 53);
        } else if (ds.bidding) {
          ds.progress = Math.min(100, (ds.progress || 0) + 22);
          if (ds.progress >= 100) {
            ds.developed = true;
            ds.bidding = false;
            ds.plotIds ??= [];
            // 真正落地可进出、可点击、有居民有经营的实体建筑与圆角道路；按名下产业最少优先分配，绝不全部堆给同一个人！
            const ownerCounts = new Map();
            for (const pl of w.plots || []) ownerCounts.set(pl.owner, (ownerCounts.get(pl.owner) || 0) + 1);
            const builders = (w.people || []).filter(p => !p.dead && p.age >= 18 && !p.prison && !/警察|民警|消防员|法官|审批员|监察员/.test(p.job || ''))
              .sort((a, b) => (ownerCounts.get(a.id) || 0) - (ownerCounts.get(b.id) || 0) || (b.cash || 0) - (a.cash || 0));
            if (city?.build && builders.length) {
              const kinds = [3, 4, 0, 5];
              for (let k = 0; k < 2; k++) {
                if (S53 && S53.cash < 180) break;
                const pickOwner = builders[k % builders.length];
                const ok = city.build(pickOwner, kinds[(w.districts.indexOf(ds) + k) % kinds.length], true);
                if (ok) {
                  const np = w.plots?.at(-1);
                  if (np) {
                    ds.plotIds.push(np.id);
                    if (S53) S53.cash = Math.max(0, S53.cash - 120);
                  }
                }
              }
            }
            log('建设', `「${ds.name}」土地开发竣工！已真实修路落成 ${ds.plotIds.length} 处可进出经营的新地块并投入使用！`, null, null, ds.plotIds[0] ?? 53);
          }
        }
      }
      // 无限外扩：所有现有片区竣工且市政财政充盈（>= ¥1000）时，自动向更外围净空草地划出下一期新规划片区！
      const pendingCount = w.districts.filter(d => !d.developed).length;
      if (pendingCount === 0 && treasury >= 1000 && w.districts.length < 24) {
        const phase = w.districts.length + 1;
        const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        const [dx, dy] = dirs[(phase - 1) % dirs.length];
        const ring = 1750 + Math.floor((phase - 1) / 4) * 580;
        const mk = (x, y) => ({ x1: x - 170, x2: x + 170, y1: y - 120, y2: y + 120 });
        const placedBoxes = w.districts.map(d => footprintOfDistrict(d));
        const spot = findClearSpot(520 + dx * ring, 330 + dy * ring, mk, { buildings: B, roads: R, placedBoxes, roadMargin: 80, pad: 60, step: 140, maxRing: 18 });
        if (spot) {
          const dirLabel = `${dx > 0 ? '东' : dx < 0 ? '西' : ''}${dy > 0 ? '南' : dy < 0 ? '北' : ''}` || '外环';
          const newDs = {
            id: `ext-${phase}`,
            name: `拾光${dirLabel}${phase}期新区`,
            x: spot.x,
            y: spot.y,
            w: 340,
            h: 240,
            developed: false,
            bidding: false,
            progress: 0,
            plotIds: [],
            desc: `财政充盈自主外扩地块 · 第 ${phase} 期市政综合开发`,
          };
          w.districts.push(newDs);
          log('政务', `🧠 市政规划局检测到国库充盈（¥${Math.round(treasury)}），已向${dirLabel}外围自动划出「${newDs.name}」，准备新一轮招标扩建！`, null, null, 53);
        }
      }
    }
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
