// 拾光镇数据驱动世界引擎：ECS 组件存储 + 声明式线路/站点引擎 + 工作流图 + Utility AI 评分器
import { east, south } from './public/world.mjs';

export const WORKFLOWS = {
  commute: ['walk_to_stop', 'board', 'travel', 'alight', 'work'],
  air_trip: ['taxi_or_walk', 'check_in', 'board', 'fly', 'land', 'alight'],
  build_site: ['clear_trees', 'level_ground', 'deliver_materials', 'construct', 'open'],
  sanitation: ['sweep_litter', 'load_cart', 'haul_truck', 'dump_depot', 'recycle'],
  repair: ['take_call', 'dispatch_vehicle', 'alight', 'fix', 'return'],
};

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
    stops: [
      { id: 'hsr-south', name: '拾光南站', x: east(520), y: south(1060), waiting: 3 },
      { id: 'hsr-mid', name: '中心换乘站', x: east(520), y: south(560), waiting: 2 },
      { id: 'hsr-north', name: '北郊物流站', x: east(680), y: south(40), waiting: 2 },
      { id: 'hsr-east', name: '东岭新城站', x: east(1560), y: south(120), waiting: 1 },
      { id: 'hsr-bay', name: '南湾新区站', x: east(1520), y: south(1040), waiting: 1 },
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
    stops: [
      { id: 'm-guihua', name: '桂花小区站', x: east(60), y: south(280), waiting: 3 },
      { id: 'm-hosp', name: '医院站', x: east(340), y: south(110), waiting: 2 },
      { id: 'm-plaza', name: '中央广场站', x: east(450), y: south(450), waiting: 4 },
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
    stops: [
      { id: 'ap-nw', name: '拾光主机场', x: east(-560), y: south(-300), waiting: 4 },
      { id: 'ap-se', name: '南湖通用机场', x: east(1720), y: south(1180), waiting: 2 },
      { id: 'ap-ne', name: '东岭国际机场', x: east(1980), y: south(-260), waiting: 3 },
    ],
  },
];

const DEFAULT_DISTRICTS = () => [
  { id: 'east-new', name: '东岭新城', x: east(1480), y: south(220), developed: false, progress: 0, desc: '未开垦空地 · 可招标开发商业与住宅' },
  { id: 'bay-new', name: '南湾新区', x: east(1360), y: south(980), developed: false, progress: 0, desc: '未开垦滨水区 · 预留物流与文旅用地' },
];

export function ensureWorldEngine(w) {
  w.ecs ??= { nextId: 1, entities: {} };
  if (!Array.isArray(w.routes) || !w.routes.length) w.routes = DEFAULT_ROUTES();
  if (!Array.isArray(w.districts) || !w.districts.length) w.districts = DEFAULT_DISTRICTS();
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
    const st = { id: 'st-' + Date.now().toString(36) + '-' + r.stops.length, name, x, y, waiting: 1 };
    r.stops.push(st);
    createEntity(w, 'station', { routeId, name, x, y, waiting: 1 });
    log('建设', `线路「${r.name}」新增站点「${name}」，已接入实时调度引擎。`, null, null, 53);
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
      // 到站检测与客流更新
      const nearIdx = Math.round(r.pos);
      if (Math.abs(r.pos - nearIdx) < r.speed * 0.6 && r.stopIdx !== nearIdx) {
        r.stopIdx = nearIdx;
        r.dwell = 10;
        const st = r.stops[nearIdx];
        st.waiting = Math.max(0, Math.min(8, st.waiting + Math.floor(Math.random() * 4) - 1));
        if (w.t % 60 === 0 || r.kind === 'air') {
          log('交通', `${r.name} 抵达「${st.name}」，候车/候机 ${st.waiting} 人。`, null, null, 53);
        }
      }
    }
  }

  return { tick, addStation, scoreTasks, createEntity, queryEntities };
}
