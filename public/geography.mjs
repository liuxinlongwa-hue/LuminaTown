import {CatmullRomCurve3,Vector3} from './vendor/three/three.module.js'
// 坐标统一为游戏平面。
// 单一宏大不规则海湾浮空主岛 + 有机弯曲主干道 + 自动跨湖拱桥/高架桥 + 严格避水防压路地块。

const CX = 0, CY = 0;
const RX = 3380, RY = 2520;

// 120 顶点自然海湾轮廓（非规则矩形/圆角方）
const MAIN_POLY = Array.from({ length: 120 }, (_, i) => {
  const a = (i * Math.PI * 2) / 120;
  const r = 1
    + 0.095 * Math.sin(3 * a + 0.65)
    + 0.062 * Math.cos(5 * a - 1.05)
    + 0.036 * Math.sin(7 * a + 2.3)
    + 0.018 * Math.cos(11 * a + 0.4);
  return [
    Math.round(CX + RX * r * Math.cos(a)),
    Math.round(CY + RY * r * Math.sin(a)),
  ];
});
const BASE_POLY = MAIN_POLY.map(point => [...point]);

// 岛屿唯一自然湖泊与蜿蜒溪流（从东北偏中流向东南崖口瀑布）
const FALL_PT = MAIN_POLY[17];
const FDX = FALL_PT[0] - CX, FDY = FALL_PT[1] - CY, FLEN = Math.hypot(FDX, FDY) || 1;
export const mainIsland = {
  id: 0,
  x: CX,
  y: CY,
  name: '拾光浮空岛',
  poly: MAIN_POLY,
  lake: { x: 820, y: 520, rx: 430, ry: 235, rot: -0.24 },
  stream: [
    [820, 520],
    [1260, 790],
    [1720, 990],
    [2240, 1290],
    FALL_PT,
  ],
  fallNormal: [FDX / FLEN, FDY / FLEN],
};

// 点是否在岛屿内部（含安全内缩 margin）
export function islandAt(x, y, margin = 0) {
  let hit = false;
  for (let i = 0, j = MAIN_POLY.length - 1; i < MAIN_POLY.length; j = i++) {
    const [a, b] = MAIN_POLY[i], [c, d] = MAIN_POLY[j];
    if ((b > y) !== (d > y) && x < a + ((y - b) * (c - a)) / (d - b)) hit = !hit;
  }
  if (!hit) return undefined;
  if (margin > 0) {
    for (const [dx, dy] of [[margin, 0], [-margin, 0], [0, margin], [0, -margin]]) {
      if (!islandAt(x + dx, y + dy, 0)) return undefined;
    }
  }
  return mainIsland;
}

// 点到线段最短距离
export function distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// 判断点是否落在湖泊或蜿蜒溪流水体（含缓冲垫 pad）
function isInLegacyWater(x, y, pad = 0) {
  const lk = mainIsland.lake;
  const dx = x - lk.x, dy = y - lk.y;
  const cr = Math.cos(-lk.rot), sr = Math.sin(-lk.rot);
  const lx = dx * cr - dy * sr, ly = dx * sr + dy * cr;
  if ((lx * lx) / ((lk.rx + pad) ** 2) + (ly * ly) / ((lk.ry + pad) ** 2) <= 1) return true;
  const s = mainIsland.stream;
  for (let i = 1; i < s.length; i++) {
    if (distToSeg(x, y, s[i - 1][0], s[i - 1][1], s[i][0], s[i][1]) < 72 + pad) return true;
  }
  return false;
}

// 河面的中心线与半宽同时给渲染和通行判定使用。
const streamCurve=new CatmullRomCurve3(mainIsland.stream.map(([x,y])=>new Vector3(x,0,y)),false,'centripetal')
const streamPoints=streamCurve.getSpacedPoints(108)
const lake=mainIsland.lake
const lakeC=Math.cos(lake.rot),lakeS=Math.sin(lake.rot)
let riverStart=streamPoints.findIndex(({x,z})=>{
 const dx=x-lake.x,dy=z-lake.y
 return ((dx*lakeC+dy*lakeS)/(lake.rx+5))**2+((dy*lakeC-dx*lakeS)/(lake.ry+5))**2>1
})
riverStart=Math.max(0,riverStart-6)
export const riverProfile=streamPoints.slice(riverStart).map(({x,z},i,all)=>{
 const t=i/(all.length-1)
 return {x,z,halfWidth:68+Math.sin(t*17)*4+Math.sin(t*39)*2-17*t**8}
})
const riverBounds=riverProfile.slice(1).map((p,i)=>{
 const q=riverProfile[i]
 const radius=Math.max(p.halfWidth,q.halfWidth)
 return {p,q,radius,minX:Math.min(p.x,q.x)-radius,maxX:Math.max(p.x,q.x)+radius,minY:Math.min(p.z,q.z)-radius,maxY:Math.max(p.z,q.z)+radius}
})
export function isInWater(x,y,pad=0){
 if(isInLegacyWater(x,y,pad))return true
 if(x<lake.x-100-pad||x>2400+pad||y<lake.y-200-pad||y>1930+pad)return false
 return riverBounds.some(b=>x>=b.minX-pad&&x<=b.maxX+pad&&y>=b.minY-pad&&y<=b.maxY+pad&&
  distToSeg(x,y,b.q.x,b.q.z,b.p.x,b.p.z)<b.radius+pad)
}

// 平滑 Catmull-Rom 样条采样：把控制点变成自然流畅的弯曲道路
function sampleSpline(ctrl, stepsPerSeg = 6) {
  const pts = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      pts.push([Math.round(x), Math.round(y)]);
    }
  }
  pts.push([Math.round(ctrl.at(-1)[0]), Math.round(ctrl.at(-1)[1])]);
  return pts;
}

// 有机弯曲主干道骨架（完全告别方方正正井字格！）
// 所有路口共用真实锚点，保证路网 100% 连通且车辆/行人顺滑拐弯。
const HUB_N  = [-220, -1380];
const HUB_NW = [-1720, -820];
const HUB_W  = [-2220, 320];
const HUB_SW = [-1440, 1480];
const HUB_S  = [120, 1780];
const HUB_SE = [1740, 1380];
const HUB_E  = [2380, 120];
const HUB_NE = [1480, -1120];
const HUB_C  = [-280, -120];   // 中心拾光广场枢纽
const HUB_CW = [-1120, 360];   // 西商业街枢纽
const HUB_CE = [1080, -480];   // 东科创枢纽
const HUB_CS = [220, 960];     // 滨湖大桥南枢纽

export const CURVED_ROADS = [
  // 外环滨海景观大道（优雅弧形环抱全岛，东南段跨溪流为拱桥）
  { id: 'ring_nw', kind: 'avenue', pts: sampleSpline([HUB_NW, [-1080, -1320], HUB_N], 5) },
  { id: 'ring_ne', kind: 'avenue', pts: sampleSpline([HUB_N, [680, -1480], HUB_NE], 5) },
  { id: 'ring_e',  kind: 'avenue', pts: sampleSpline([HUB_NE, [2180, -560], HUB_E], 5) },
  { id: 'ring_se', kind: 'avenue', pts: sampleSpline([HUB_E, [2240, 820], HUB_SE], 5) },
  { id: 'ring_s',  kind: 'avenue', pts: sampleSpline([HUB_SE, [980, 1820], HUB_S], 5) },
  { id: 'ring_sw', kind: 'avenue', pts: sampleSpline([HUB_S, [-760, 1860], HUB_SW], 5) },
  { id: 'ring_w',  kind: 'avenue', pts: sampleSpline([HUB_SW, [-2140, 1020], HUB_W], 5) },
  { id: 'ring_ww', kind: 'avenue', pts: sampleSpline([HUB_W, [-2160, -340], HUB_NW], 5) },
  // 内部斜向林荫主干道（自然穿插连接四大片区）
  { id: 'in_nw', kind: 'street', pts: sampleSpline([HUB_NW, [-1020, -580], HUB_C], 5) },
  { id: 'in_n',  kind: 'street', pts: sampleSpline([HUB_N, [-460, -760], HUB_C], 5) },
  { id: 'in_ne', kind: 'street', pts: sampleSpline([HUB_NE, [1360, -820], HUB_CE], 5) },
  { id: 'in_ce', kind: 'street', pts: sampleSpline([HUB_C, [420, -420], HUB_CE], 5) },
  { id: 'in_e',  kind: 'street', pts: sampleSpline([HUB_CE, [1780, -240], HUB_E], 5) },
  { id: 'in_w',  kind: 'street', pts: sampleSpline([HUB_W, [-1680, 420], HUB_CW], 5) },
  { id: 'in_cw', kind: 'street', pts: sampleSpline([HUB_CW, [-720, 180], HUB_C], 5) },
  { id: 'in_sw', kind: 'street', pts: sampleSpline([HUB_SW, [-1280, 960], HUB_CW], 5) },
  { id: 'in_cs', kind: 'street', pts: sampleSpline([HUB_CW, [-480, 740], HUB_CS], 5) },
  { id: 'in_s',  kind: 'street', pts: sampleSpline([HUB_CS, [200, 1380], HUB_S], 5) },
  // 跨湖景观拱桥/高架桥（连接中心商业区与东岸科创区、滨湖南岸，自动标识 bridge）
  { id: 'bridge_lake', kind: 'bridge', pts: sampleSpline([HUB_CE, [980, 80], [660, 560], HUB_CS], 6) },
  { id: 'bridge_east', kind: 'bridge', pts: sampleSpline([HUB_CS, [1020, 1080], HUB_SE], 6) },
];

// 判断点到全城任意弯路的最短距离及最近路点
export function nearestRoadInfo(x, y) {
  let bestD = Infinity, bestPt = [x, y], bestYaw = 0;
  for (const r of CURVED_ROADS) {
    const p = r.pts;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1][0], ay = p[i - 1][1], bx = p[i][0], by = p[i][1];
      const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2));
      const cx = ax + vx * t, cy = ay + vy * t;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestD) {
        bestD = d;
        bestPt = [cx, cy];
        bestYaw = Math.atan2(vy, vx);
      }
    }
  }
  return { dist: bestD, pt: bestPt, yaw: bestYaw };
}

export const vehicleParked = (v, t) => v.parkUntil > t ||
  ['待命', '现场调查', '现场救援', '返回警局取车'].includes(v.state)

// 模拟碰撞和地图使用同一个车道中心。x/y 本身仍是存档中的道路中心线坐标。
export function vehiclePose(v, t, x = v.x, y = v.y, yaw) {
  const parked = vehicleParked(v, t) && v.state !== '现场救援'
  if (parked) yaw = Number.isFinite(v.parkingYaw) ? v.parkingYaw : nearestRoadInfo(v.x, v.y).yaw
  if (!Number.isFinite(yaw)) {
    const next = Array.isArray(v.path) ? v.path.find(([nx,ny]) => Math.hypot(nx-v.x,ny-v.y)>.01) : null
    yaw = v.dirX || v.dirY ? Math.atan2(v.dirY || 0, v.dirX || 0) :
      next ? Math.atan2(next[1]-v.y,next[0]-v.x) : v.vertical ? Math.PI / 2 : 0
  }
  const lane = parked ? (v.parkingSide || (v.kindLabel === '120二号救护车' ? 1 : -1)) * 42 : 16
  return { x: x - Math.sin(yaw) * lane, y: y + Math.cos(yaw) * lane, yaw }
}

// 兼容下游代码引用的 4 大有机片区中心
const DISTRICT_SPECS = [
  { id: 0, x: -1160, y: -740, name: '青岚文教区', zone: 'edu_med' },
  { id: 1, x: 1380,  y: -760, name: '星港科创区', zone: 'industrial' },
  { id: 2, x: -640,  y: 420,  name: '拾光商业中心', zone: 'commercial' },
  { id: 3, x: 1320,  y: 1220, name: '南汐滨湖区', zone: 'residential' },
];

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// 沿每条弯路两侧法线方向自动生成“绝对不压路、绝对不压水、彼此不重叠”的有机建筑槽位！
export const SLOTS_PER_ZONE = 52;
const ALL_SLOTS = [];
const MIN_ROAD_CLEAR = 86;   // 距弯路中心线 ≥ 86（路半宽 26 + 退界 60，100% 零压路！）
const MIN_WATER_CLEAR = 78;  // 距湖泊/溪流 ≥ 78（100% 零压水！）
const MIN_SLOT_GAP = 148;    // 相邻建筑最小中心距（保留呼吸感，偶有双拼院落）

function nearestDistrictId(x, y) {
  let best = 0, bd = Infinity;
  for (const d of DISTRICT_SPECS) {
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist < bd) { bd = dist; best = d.id; }
  }
  return best;
}

// 第一轮：沿所有非桥道路两侧偏移采样有机候选点
const candidates = [];
CURVED_ROADS.forEach((rd, ri) => {
  if (rd.kind === 'bridge') return;
  const p = rd.pts;
  for (let i = 1; i < p.length - 1; i++) {
    const ax = p[i - 1][0], ay = p[i - 1][1], bx = p[i + 1][0], by = p[i + 1][1];
    const tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl;
    const px = p[i][0], py = p[i][1];
    for (const side of [-1, 1]) {
      // 有机退界变化：有的临街紧密，有的带小前院
      const offset = 104 + Math.round(hash01(ri * 97 + i * 31 + (side > 0 ? 7 : 13)) * 56);
      const cx = Math.round(px + nx * side * offset);
      const cy = Math.round(py + ny * side * offset);
      // 让 +z（正门方向）朝向道路：局部 +z 经 rotation.y=-yaw 映射为 (-sin yaw, cos yaw)。
      const yaw = Math.atan2(-(px - cx), py - cy);
      candidates.push({ x: cx, y: cy, roadX: px, roadY: py, yaw });
    }
  }
});
// 第二轮：在岛内空地补充花园住宅/林间小院候选点（更自由松弛）
for (let k = 0; k < 240; k++) {
  const ang = hash01(k * 23 + 11) * Math.PI * 2;
  const rad = 320 + hash01(k * 41 + 3) * 2450;
  const cx = Math.round(Math.cos(ang) * rad * 1.16);
  const cy = Math.round(Math.sin(ang) * rad * 0.86);
  const nr = nearestRoadInfo(cx, cy);
  if (nr.dist < MIN_ROAD_CLEAR || nr.dist > 460) continue;
  candidates.push({ x: cx, y: cy, roadX: Math.round(nr.pt[0]), roadY: Math.round(nr.pt[1]), yaw: Math.atan2(-(nr.pt[0] - cx), nr.pt[1] - cy) });
}

// 严格过滤并按片区归类
const accepted = [];
for (const c of candidates) {
  if (!islandAt(c.x, c.y, 145)) continue;
  if (isInLegacyWater(c.x, c.y, MIN_WATER_CLEAR)) continue;
  if (nearestRoadInfo(c.x, c.y).dist < MIN_ROAD_CLEAR) continue;
  if (accepted.some(q => Math.hypot(q.x - c.x, q.y - c.y) < MIN_SLOT_GAP)) continue;
  const did = nearestDistrictId(c.x, c.y);
  const spec = DISTRICT_SPECS[did];
  accepted.push({
    ...c,
    island: did,
    slot: accepted.length,
    zone: accepted.length % 5 === 0 ? 'gov' : accepted.length % 3 === 0 ? 'commercial' : spec.zone,
  });
  if (accepted.length >= 208) break;
}

// 按片区聚类排序：同一片区的槽位连续编号，核心区（离片区中心更近）优先，
// 这样世界初始化的基础地标会自然形成“多核心紧凑城区 + 郊野院落”的疏密层次。
// 旧存档保存的旧 slot 编号由 world.townMap 按 (x,y) 坐标反查重映射，不会位移。
accepted.sort((a, b) => {
  if (a.island !== b.island) return a.island - b.island;
  const da = Math.hypot(a.x - DISTRICT_SPECS[a.island].x, a.y - DISTRICT_SPECS[a.island].y);
  const db = Math.hypot(b.x - DISTRICT_SPECS[b.island].x, b.y - DISTRICT_SPECS[b.island].y);
  return da - db;
});
accepted.forEach((s, i) => { s.slot = i; });
export const slots = accepted;

// ponytail: 选址边界为 x=8000，继续向外拓展时须同步扩大世界边界与地图视野。
export const MAX_LAND_EXPANSIONS = Math.floor((8000 / BASE_POLY[0][0] - 1) / .12);
const BASE_ROAD_COUNT = CURVED_ROADS.length;
const BASE_SLOT_COUNT = slots.length;
let landExpansionCount = 0;
export function setLandExpansion(extra = []) {
  const count = Math.min(MAX_LAND_EXPANSIONS, extra.filter(x => x?.type === 'land-expansion').length);
  if (count === landExpansionCount) return false;
  landExpansionCount = count;
  const scale = 1 + count * .12;
  MAIN_POLY.splice(0, MAIN_POLY.length, ...BASE_POLY.map(([x, y]) =>
    [Math.round(x + Math.max(0,x) * (scale - 1) * Math.max(0,1-Math.abs(y)/1400)), y]));
  CURVED_ROADS.splice(BASE_ROAD_COUNT);
  slots.splice(BASE_SLOT_COUNT);
  if (!count) {
    for (const district of islands) district.slots = slots.filter(s => s.island === district.id);
    return true;
  }
  const maxX = Math.floor((BASE_POLY[0][0] * scale - 220 - 2380) / 120) * 120 + 2380;
  const pts = [];
  for (let x = 2380; x <= maxX; x += 120) pts.push([x, 120]);
  CURVED_ROADS.push({id:'east_expansion',kind:'street',pts});
  for (let x = 3940; x <= maxX - 120; x += 240) {
    for (const y of [-40, 280]) {
      const yaw = y < 120 ? 0 : Math.PI;
      if (!islandAt(x, y, 150) || !isFootprintClear(x, y, yaw) || slots.some(s => Math.hypot(s.x-x,s.y-y) < MIN_SLOT_GAP)) continue;
      const island = nearestDistrictId(x,y);
      slots.push({x,y,roadX:x,roadY:120,yaw,island,slot:slots.length,zone:DISTRICT_SPECS[island].zone});
    }
  }
  for (const district of islands) district.slots = slots.filter(s => s.island === district.id);
  return true;
}

// 按片区分组导出 islands（完全兼容下游 world.mjs / world_engine.mjs / brain.mjs）
export const islands = DISTRICT_SPECS.map(spec => ({
  id: spec.id,
  x: spec.x,
  y: spec.y,
  name: spec.name,
  zone: spec.zone,
  poly: MAIN_POLY,
  slots: slots.filter(s => s.island === spec.id),
  stream: mainIsland.stream,
  lake: mainIsland.lake,
  fallNormal: mainIsland.fallNormal,
}));
mainIsland.slots = slots;

export function isFootprintClear(x, y, yaw = 0, hw = 54, hd = 38, roadMin = 30, waterPad = 4, islandMargin = 14) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const lx of [-hw, 0, hw]) {
    for (const lz of [-hd, 0, hd]) {
      const px = x + lx * c - lz * s, py = y + lx * s + lz * c;
      if (!islandAt(px, py, islandMargin) || isInWater(px, py, waterPad) || nearestRoadInfo(px, py).dist < roadMin) return false;
    }
  }
  return true;
}

// 兼容导出 bridges（对应跨湖拱桥两端）
export const bridges = CURVED_ROADS.filter(r => r.kind === 'bridge').map((r, i) => ({
  a: i === 0 ? 1 : 2,
  b: i === 0 ? 3 : 3,
  points: [r.pts[0], r.pts.at(-1)],
}));

// 机场 / 高铁站 / 地铁站坐标：严格落在岛内非水非路平地
export function station(kind, id) {
  // 每个站点的占地块（机场 480×174 / 高铁 104×116 / 地铁 76×60）经零压路、零压水、
  // 零压楼、零压新区验证后选址；四个片区各有独立地铁站，两机场两高铁站分布南北。
  const presets = {
    air: [{x:-1680,y:1090,gateY:1040,island:0},{x:1860,y:790,gateY:740,island:1},{x:-1680,y:1090,gateY:1040,island:2},{x:1860,y:790,gateY:740,island:3}],
    // 8 座高铁站分内外两环：内环贴近四城区生活/就业点，外环负责跨区与空港方向联络。
    hsr: [
      {x:-620,y:-502,gateY:-463,island:0,name:'青岚文教站'},
      {x:1273,y:-276,gateY:-237,island:1,name:'星港科创站'},
      {x:-214,y:992,gateY:1031,island:2,name:'拾光商业站'},
      {x:794,y:1692,gateY:1731,island:3,name:'南汐滨湖站'},
      {x:-1619,y:-1111,gateY:-1072,island:0,name:'青岚北站'},
      {x:1663,y:-1160,gateY:-1121,island:1,name:'星港北站'},
      {x:-1446,y:277,gateY:316,island:2,name:'拾光西站'},
      {x:2259,y:1029,gateY:1068,island:3,name:'南汐东站'},
    ],
    metro: [{x:-960,y:-830,gateY:-780,island:0},{x:960,y:-770,gateY:-720,island:1},{x:-1260,y:550,gateY:500,island:2},{x:120,y:1150,gateY:1100,island:3}],
  };
  const list = presets[kind] || presets.metro;
  const j = ((id % list.length) + list.length) % list.length;
  const p = list[j];
  const i = islands[p.island ?? (j % 4)];
  return {
    id: kind + id,
    island: i.id,
    name: p.name || i.name.replace(/区$|中心$/, '') + ({ air: '机场', hsr: '高铁站', metro: '地铁站' })[kind],
    x: p.x ?? p[0],
    y: p.y ?? p[1],
    gateY: p.gateY ?? p[3],
    waiting: 0,
  };
}

// —— 湖岸钓鱼栈桥：从西岸水陆交界伸入湖面的木质栈桥，两个钓位落在水里 ——
export const lakePier = (() => {
  const lk = mainIsland.lake;
  const t = 4.65; // 西岸（湖心偏西北的岸线）
  const cr = Math.cos(lk.rot), sr = Math.sin(lk.rot);
  const ex = lk.rx * Math.cos(t), ey = lk.ry * Math.sin(t);
  const edge = [Math.round(lk.x + ex * cr - ey * sr), Math.round(lk.y + ex * sr + ey * cr)];
  const vx = lk.x - edge[0], vy = lk.y - edge[1], vl = Math.hypot(vx, vy) || 1;
  const dir = [vx / vl, vy / vl];
  const at = (d) => [Math.round(edge[0] + dir[0] * d), Math.round(edge[1] + dir[1] * d)];
  return {
    edge, dir, land: at(-20), end: at(76), width: 13, height: 1.38,
    spots: [at(30), at(56)],
    visitor: at(4),
  };
})();

export function onLakePier(x,y){
  const [a,b]=lakePier.land,[u,v]=lakePier.end
  return distToSeg(x,y,a,b,u,v)<=lakePier.width/2-1 &&
    (x-a)*(u-a)+(y-b)*(v-b)>=0 &&
    (x-u)*(u-a)+(y-v)*(v-b)<=0
}
