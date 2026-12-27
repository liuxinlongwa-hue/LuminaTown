import {islandAt,islands,station,slots,bridges,nearestRoadInfo,isInWater,MAX_LAND_EXPANSIONS} from './public/geography.mjs'
// 拾光镇数据驱动世界引擎：ECS 组件存储 + 声明式线路/站点引擎 + 工作流图 + Utility AI 评分器
import { east, south, buildings as B, roads as R, townMap, walkRoute, clearFootpath, stamp, prisonClearance, baseCount } from './public/world.mjs';

export const WORKFLOWS = {
  commute: ['walk_to_stop', 'board', 'travel', 'alight', 'work'],
  air_trip: ['taxi_or_walk', 'check_in', 'board', 'fly', 'land', 'alight'],
  build_site: ['clear_trees', 'level_ground', 'deliver_materials', 'construct', 'open'],
  sanitation: ['sweep_litter', 'load_cart', 'haul_truck', 'dump_depot', 'recycle'],
  repair: ['take_call', 'dispatch_vehicle', 'alight', 'fix', 'return'],
};

const WORLD_BOUNDS = { minX: -7200, maxX: 8000, minY: -5200, maxY: 5200 };
export function footprintOfBuilding(b, pad = 0) {
  const w=(b.id===10?126:109)+pad,h=94+pad
  return {x1:b.x-w,x2:b.x+w,y1:b.y-h,y2:b.y+h}
}

export function footprintOfRouteStop(kind, st, pad = 0) {
  if (kind === 'air') {
    // 覆盖 420×62 跑道 + 158×54 航站楼(y-72) + 廊桥 + 塔台(x+92,y-72)
    return { x1: st.x - 240 - pad, x2: st.x + 240 + pad, y1: st.y - 122 - pad, y2: st.y + 52 + pad };
  }
  if (kind === 'hsr') {
    return { x1: st.x - 42 - pad, x2: st.x + 76 + pad, y1: st.y - 58 - pad, y2: st.y + 58 + pad };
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
  // 参数区间裁剪，包含仅接触角点的线段。
  let lo=0,hi=1
  for(const [a,b,l,h] of [[ax,bx,r.x1,r.x2],[ay,by,r.y1,r.y2]]){
    if(a===b){if(a<l||a>h)return false;continue}
    const u=(l-a)/(b-a),v=(h-a)/(b-a)
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v))
  }
  return lo<=hi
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
  return islands.some(({stream})=>{
    const [x,y]=stream[0],m=margin+42
    return boxOverlapsBox(box,{x1:x-145,x2:x+145,y1:y-90,y2:y+90},margin)||
      stream.some(([u,v],i)=>i&&segIntersectsRect(...stream[i-1],u,v,{x1:box.x1-m,x2:box.x2+m,y1:box.y1-m,y2:box.y2+m}))
  })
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
  if (!inWorldBounds(box)||![box.x1,box.x2].every(x=>[box.y1,box.y2].every(y=>insideIsland(x,y,0,opts.w)))) return false;
  if (!allowRiver && boxHitsRiver(box, riverMargin)) return false;
  if (boxHitsRoad(box, roads, roadMargin)) return false;
  for (const b of buildings) {
    if (b && boxOverlapsBox(box, footprintOfBuilding(b), pad)) return false;
  }
  for (const pb of placedBoxes) {
    if (boxOverlapsBox(box, pb, pad)) return false;
  }
  return true;
}

// 供新建建筑/工厂选址调用：检查候选地块是否与任何机场、站点或未开垦规划区重叠
export function hitsWorldInfra(box, w, pad = 24, districtId = null) {
  if (!w) return false;
  for (const rt of w.routes || []) {
    for (const st of rt.stops || []) {
      if (boxOverlapsBox(box, footprintOfRouteStop(rt.kind, st), pad)) return true;
    }
  }
  for (const ds of w.districts || []) {
    if (ds.developed || ds.id===districtId) continue;
    if (boxOverlapsBox(box, footprintOfDistrict(ds), pad)) return true;
  }
  return false;
}

// 政府动态开拓的新浮空岛蓝图（第 5 岛、第 6 岛，自带同材质跨空高架桥接通主岛！）
export const EXTRA_ISLAND_BLUEPRINTS=islands.slice(4).map(({id,x,y,name},i)=>({
 id:'isl'+(id+1),x,y,name,cost:650+i*70,bridge:bridges[id].points.flat()
}))
export function insideIsland(x,y,margin=0,w=null){
 const island=islandAt(x,y,4+(w?.skyIslands?.length||0))
 return !!island&&island.poly.every(([a,b],i,p)=>pointToSegDist(x,y,a,b,...p[(i+1)%p.length])>=margin)
}

export function classifyZone(kind, industryKey = '', name = '') {
  if (kind < 3) return 'residential';
  const ik = String(industryKey || '');
  const nm = String(name || '');
  if (['coal_mine', 'steel_mill', 'chemical_plant', 'lumber_mill', 'cement_plant', 'power_plant', 'pet_food', 'food_factory'].includes(ik) || /煤矿|钢铁|化工|水泥|建材|木器|木业|宠粮|加工厂|材料厂|煤业|特钢/.test(nm)) return 'industrial';
  if (['office_tower', 'tech_studio', 'law_firm', 'accounting', 'media_agency', 'real_estate', 'design_studio', 'vehicle_dealer'].includes(ik) || /大厦|写字楼|商务|科技|律所|法律|会计|传媒|设计|售楼|车行|车业|出行/.test(nm)) return 'cbd';
  if (['ktv', 'bar', 'private_cinema', 'livehouse', 'esports_hub', 'script_kill', 'spa_bath', 'boutique_hotel', 'bnb'].includes(ik) || /KTV|酒吧|影院|影咖|Livehouse|电竞|玩家|剧本杀|汤泉|洗浴|民宿|酒店/.test(nm)) return 'nightlife';
  if (['clinic', 'tcm_wellness', 'yoga_studio', 'gym', 'coding_school', 'optometry'].includes(ik) || /诊所|口腔|眼科|视光|中医|推拿|养生|瑜伽|形体|健身|编程/.test(nm)) return 'edu_med';
  return 'commercial';
}

// 真实店铺地段与客流评估引擎（所有人与 AI 均知晓：黄金地段=高客流，偏僻/同质化扎堆=低客流）
export function policyFactor(w,zone){
 const active=(w?.policies||[]).filter(p=>p.active&&p.since<=w.t&&(p.until==null||p.until>w.t))
 return active.some(p=>zone==='nightlife'&&['init-night','night-eco'].includes(p.id)||p.zone===zone)?1.25:1
}
export function evaluateLocationScore(x, y, industryKey = '', w = null, name = '') {
  const zoneKey = classifyZone(3, industryKey, name);
  const island=islandAt(x,y,4+(w?.skyIslands?.length||0))
  const cell=island?.slots.find(c=>c.x===x&&c.y===y)
  const zoneMul=cell?.zone===zoneKey?1.36:island?.zone===zoneKey?1.16:1
  const nearby=p=>Math.hypot(p.x-x,p.y-y)<610
  const flow=(w?.people||[]).filter(p=>!p.dead&&nearby(p)).length+
   (w?.plots||[]).reduce((n,l)=>n+(nearby(l)&&!l.closed?l.visitorsToday||0:0),0)+
   (w?.routes||[]).reduce((n,r)=>n+(r.closed?0:r.stops.filter(s=>!s.closed&&nearby(s)).length*8),0)
  const rent=(cell?.zone==='commercial'?14:8)+(island?.id>=4?-4:0)+Math.floor(flow/12)
  const tax=w?.tax?.bizRate??.1
  const trafficMul=(1+Math.min(flow,60)/(zoneKey==='industrial'?400:100))*(1-tax)-rent/100
  // 3) 周边同类竞争拥挤度惩罚（800px 内同业扎堆越多越分流）
  let sameNear = 0;
  for (const l of w?.plots || []) {
    if (!l || !l.open || l.closed || l.kind < 3) continue;
    if (l.industryKey === industryKey && Math.hypot(l.x - x, l.y - y) < 820 && Math.hypot(l.x - x, l.y - y) > 10) sameNear++;
  }
  const compMul = Math.max(0.68, 1 - sameNear * 0.14);
  const score = Math.round(Math.max(0.55, Math.min(1.55, zoneMul * trafficMul * compMul)) * 100) / 100;
  const grade = score >= 1.25 ? 'S级黄金旺铺' : score >= 1.05 ? 'A级优质地段' : score >= 0.85 ? 'B级常规地段' : 'C级偏僻/内卷地段';
  return { policy:policyFactor(w,zoneKey),score, grade, zoneLabel: (island?.name||"")+ (cell?.zone||zoneKey),flow,rent,tax,utility:zoneMul*trafficMul*compMul, sameNear };
}

// 高铁、航班占用各自的东西向专用走廊。地铁从地下串联四岛。
const DEFAULT_ROUTES=()=>[
 ['hsr',[0,1]],['air',[2,3]],['metro',[0,2,3,1]]
].map(([kind,ids])=>({
 id:kind+'-1',kind,name:({air:'云海南线 SG101',hsr:'云海北线 G202',metro:'群岛地铁 1 号线'})[kind],
 color:'#2c679c',speed:kind==='air'?.045:.035,pos:0,dir:1,dwell:8,stopIdx:0,
 stops:ids.map(id=>station(kind,id)),timetable:[]
}))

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

// 自动核验与迁移旧存档坐标：回归单一宏大浮空主岛，去重并均衡分散各类公共机构
export function repairWorldLayout(w){
 w.skyIslands=(w.skyIslands||[]).filter(x=>x?.type==='land-expansion')
 townMap(w.plots||[],w.skyIslands)
 w.routes=DEFAULT_ROUTES()
 // 清理历史重复扩建的同类机构（如扎堆的派出所/消防站/急救站），保持每种应急机构至多 2 座，均衡分布全岛 4 片区
 const limits={fire:2,police_sub:2,clinic_sub:2,court:1,prison:1,army:1}
 const seen={}
 w.institutions=(w.institutions||DEFAULT_INSTITUTIONS()).filter(inst=>{
  const k=inst.kind||'other'
  seen[k]=(seen[k]||0)+1
  return seen[k]<=(limits[k]??1)
 })
 // 监狱专门安置在最偏远的西北角外围，其余机构按 4 片区均衡分散
 const farSlots = [...slots].sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y));
 const usedInstSlots = new Set();
 for (const [i, b] of w.institutions.entries()) {
  let cell = null;
  if (b.kind === 'prison') {
   cell = farSlots.find(s => s.x < -800 && s.y < -400 && !usedInstSlots.has(s.slot) && !B.some(x => x && x.slot === s.slot)) || farSlots[0];
  } else {
   cell = islands[i % 4]?.slots.find(s => !usedInstSlots.has(s.slot) && !B.some(x => x && x.slot === s.slot)) || islands[i % 4]?.slots[Math.floor(i / 4)];
  }
  if (cell) { usedInstSlots.add(cell.slot); Object.assign(b, { x: cell.x, y: cell.y }); }
 }
 const districtSites=[[-1500,-1250],[-180,1990]]
 for(const [i,d] of w.districts.entries())if(!d.developed){
  const site=districtSites[i%districtSites.length]
  Object.assign(d,{x:site[0],y:site[1],w:198,h:154,island:i%4})
 }
 if(w.layoutVersion!=null){
  for(const p of w.people||[]){
   const b=B[p.inside??p.at]||B[11]
   p.x=b.x;p.y=b.y+45;p.path=null;delete p.journey
  }
  for(const v of [w.car,w.rescue,w.rescue2,...w.cars||[]])if(v){
   const n=(B[v.at]||B[9]).road
   v.x=n.x;v.y=n.y;v.path=[]
  }
 }
 w.layoutVersion=20
}
// 旧存档的默认站点坐标迁移到新路网的安全选址（自定义站点/名称/候车乘客保持不动）
export function refreshStationGeo(w){
 if(w.routeGeoVersion===2)return
 for(const r of w.routes||[])for(const st of r.stops||[]){
  const m=/^(air|hsr|metro)(\d+)$/.exec(String(st.id||''))
  if(m&&m[1]===r.kind){const fresh=station(r.kind,Number(m[2]));st.x=fresh.x;st.y=fresh.y;st.gateY=fresh.gateY}
 }
 for(const [i,d] of (w.districts||[]).entries())if(!d.developed){
  const site=[[-1500,-1250],[-180,1990]][i%2]
  d.x=site[0];d.y=site[1];d.w=198;d.h=154;d.island=i%4
 }
 w.routeGeoVersion=2
}
const prisonSiteChecks=new WeakMap()
function placePrison(w){
 const prison=w.institutions.find(i=>i.kind==='prison')
 if(!prison)return
 const others=w.institutions.filter(i=>i!==prison)
 const inputs=()=>JSON.stringify([
  B.map(b=>[b.x,b.y,prisonClearance(b)]),
  w.routes.map(r=>r.stops.map(s=>[s.x,s.y])),
  w.institutions.map(b=>[b.x,b.y])
 ])
 if(prisonSiteChecks.get(w)===inputs())return
 const valid=pt=>{
  const road=nearestRoadInfo(pt.x,pt.y)
  const yaw=Math.atan2(pt.x-road.pt[0],road.pt[1]-pt.y)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  for(const u of [-138,-69,0,69,138])for(const v of [-91,-45,0,45,91]){
   const x=pt.x+u*c-v*s,y=pt.y+u*s+v*c
   if(!islandAt(x,y,15)||isInWater(x,y,10)||nearestRoadInfo(x,y).dist<38)return null
  }
  if(B.some(b=>Math.hypot(b.x-pt.x,b.y-pt.y)<prisonClearance(b))||
     others.some(b=>Math.hypot(b.x-pt.x,b.y-pt.y)<244))return null
  const box={x1:pt.x-168,x2:pt.x+168,y1:pt.y-168,y2:pt.y+168}
  if(hitsWorldInfra(box,w,0))return null
  return yaw
 }
 const northwest=slots.filter(s=>s.x<-800&&s.y<-400).sort((a,b)=>Math.hypot(b.x,b.y)-Math.hypot(a.x,a.y))
 const candidates=[prison,...northwest,...slots]
 if(!candidates.some(pt=>valid(pt)!=null)){
  for(let x=-2950;x<=2800;x+=145)for(let y=-2050;y<=1940;y+=145)candidates.push({x,y})
 }
 for(const pt of candidates){
  const yaw=valid(pt)
  if(yaw==null)continue
  Object.assign(prison,{x:pt.x,y:pt.y,yaw})
  w.prisonSiteVersion=2
  prisonSiteChecks.set(w,inputs())
  break
 }
}

export function ensureWorldEngine(w){
 w.ecs??={nextId:1,entities:{}}
 w.districts??=DEFAULT_DISTRICTS()
 w.institutions??=DEFAULT_INSTITUTIONS()
 if(w.layoutVersion!==20)repairWorldLayout(w)
 refreshStationGeo(w)
 placePrison(w)
 ensureInstitutionStaff(w)
 return w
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

// 线路车辆与候车时刻共用同一套运行规则。
function advanceRoute(r) {
  if (r.closed && r.dwell || r.stops.length < 2) return;
  if (r.dwell > 0) { r.dwell--; return; }
  const next=r.stopIdx+r.dir;
  r.pos+=r.speed*r.dir;
  if((r.pos-next)*r.dir>=0){
    r.pos=r.stopIdx=next;r.dwell=8;
    if(next===0||next===r.stops.length-1)r.dir*=-1;
  }
}

export function stationGate(st) {
  const x=st.gateX??st.x,y=st.gateY??st.y;
  const road=[...new Set(R.flat())].sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))
    .find(n=>clearFootpath([n.x,n.y],[x,y]));
  return {...st,x,y,gate:true,road};
}

// ponytail: 线路只有一车往返。多列车上线时，再按列车分别预测。
export function routeDepartures(route,t,horizon=240){
  if(route.closed||!route.speed||route.stops.length<2)return [];
  const r={...route},departures=[];
  for(let elapsed=0;elapsed<horizon;elapsed++){
    const stop=r.stopIdx,dir=r.dir;
    if(!r.dwell&&r.pos===stop&&!r.stops[stop].closed)departures.push({stop,dir,t:t+elapsed+1});
    advanceRoute(r);
  }
  return departures;
}

const RAIL_COST=540,RAIL_RESERVE=900,RAIL_COVERAGE=670;

function railSite(w,r){
  const people=(w.people||[]).filter(p=>!p.dead);
  const homes=people.map(p=>B[p.home]).filter(Boolean);
  const jobs=people.map(p=>B[p.site]).filter(Boolean);
  const tail=r.stops.at(-1),previous=r.stops.at(-2);
  if(!tail||!previous)return null;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const nearExisting=p=>r.stops.some(st=>!st.closed&&distance(st,p)<RAIL_COVERAGE);
  const uncoveredHomes=homes.filter(p=>!nearExisting(p)),uncoveredJobs=jobs.filter(p=>!nearExisting(p));
  const institutions=(w.institutions||[]).map(b=>footprintOfBuilding(b,b.kind==='prison'?72:14));
  const existingAccess=r.stops.map(st=>{
    const x=st.gateX??st.x,y=st.gateY??st.y;
    return [x,y,...nearestRoadInfo(x,y).pt];
  });
  let best=null;
  for(const cell of slots){
    if(r.stops.some(st=>distance(cell,st)<900))continue;
    const box=footprintOfRouteStop('hsr',cell);
    if(!isClearBox(box,{w,placedBoxes:institutions,roadMargin:32,pad:12})||hitsWorldInfra(box,w,22))continue;
    if([box.x1,cell.x,box.x2].some(x=>[box.y1,cell.y,box.y2].some(y=>isInWater(x,y,15))))continue;
    const approach=nearestRoadInfo(cell.x,cell.y);
    if(approach.dist>285)continue;
    const gate=stationGate({...cell,gateY:cell.y+39});
    if(!gate.road||Math.hypot(gate.x-gate.road.x,gate.y-gate.road.y)>380)continue;
    if(existingAccess.some(([x,y,u,v])=>segIntersectsRect(x,y,u,v,box)))continue;
    const coveredHomes=uncoveredHomes.filter(p=>distance(p,gate)<RAIL_COVERAGE).length;
    const coveredJobs=uncoveredJobs.filter(p=>distance(p,gate)<RAIL_COVERAGE).length;
    const commuters=people.filter(p=>{
      const home=B[p.home],job=B[p.site];
      return home&&job&&distance(home,job)>1200&&
        ((distance(home,gate)<RAIL_COVERAGE&&nearExisting(job))||
         (distance(job,gate)<RAIL_COVERAGE&&nearExisting(home)));
    }).length;
    const ax=tail.x-previous.x,ay=tail.y-previous.y,bx=cell.x-tail.x,by=cell.y-tail.y;
    // 新段向外延伸或大半径折向，避免原站上演折返重轨。
    if((ax*bx+ay*by)/(Math.hypot(ax,ay)*Math.hypot(bx,by))<-.72)continue;
    const score=coveredHomes+coveredJobs+commuters*2-approach.dist/25-distance(tail,cell)/440;
    if(!best||score>best.score){
      const district=islands.find(i=>i.id===cell.island);
      best={x:cell.x,y:cell.y,gateY:gate.y,island:cell.island,
        name:(district?.name.replace(/区$|中心$/,'')||'拾光')+'高铁站',
        coveredHomes,coveredJobs,commuters,accessDistance:Math.round(approach.dist),score:Math.round(score*10)/10};
    }
  }
  return best;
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
  const z = route.kind === 'air' ? 8 + Math.sin(f * Math.PI) * 165 : route.kind === 'hsr' ? 22.8 : 1;
  const yaw = Math.atan2(b.y - a.y, b.x - a.x) + (route.dir < 0 ? Math.PI : 0);
  return { x, y, z, yaw, f, idx };
}

export function worldEngine(w, log, hooks = {}) {
  const { city } = hooks;
  ensureWorldEngine(w);

  function planRail(r){
    const candidate=r?.stops.length<5?railSite(w,r):null;
    const status=!candidate?'暂无合适站址':(w.shops?.[53]?.cash||0)<RAIL_COST+RAIL_RESERVE?'财政待筹':'待市政批准';
    w.railPlan={...w.railPlan,t:w.t,status,cost:RAIL_COST,reserve:RAIL_RESERVE,candidate};
    return w.railPlan;
  }

  function updateTimetable(r){
    const departures=routeDepartures(r,w.t,360);
    const code=r.name.match(/\b[A-Z]+\d+\b/)?.[0]||r.id;
    r.timetable=departures.map(({t,stop,dir})=>{
      const end=dir>0?r.stops.length-1:0;
      return {t,stopId:r.stops[stop].id,code,dep:stamp(t),
        destination:r.stops[end].name,arr:stamp(t+(Math.ceil(1/r.speed)+8)*Math.abs(end-stop)-9)};
    });
  }
  planRail(w.routes.find(r=>r.kind==='hsr'));
  for(const r of w.routes)if(r.kind==='hsr')updateTimetable(r);

  function addStation(routeId,name){
    const r=w.routes.find(r=>r.id===routeId)
    if(r?.kind==='hsr'&&name){
      if(r.closed||r.stops.some(s=>s.name===name))return null;
      const plan=planRail(r);
      if(plan.status!=='待市政批准')return null;
      const {x,y,gateY,island,coveredHomes,coveredJobs,commuters,accessDistance}=plan.candidate;
      const st={id:'hsr-city-'+r.stops.length,name,x,y,gateY,island,waiting:0,
        openedAt:w.t,coveredHomes,coveredJobs,commuters,accessDistance};
      r.stops.push(st);
      w.shops[53].cash-=RAIL_COST;
      Object.assign(w.railPlan,{status:'已开通',candidate:null,builtAt:w.t,lastStationId:st.id});
      updateTimetable(r);
      log?.('政务',`市政投入 ¥${RAIL_COST} 开通「${name}」，步行范围新增覆盖 ${coveredHomes} 人的居住地、${coveredJobs} 人的工作地。`,null,null,53);
      return st;
    }
    if(!r||!name||r.kind!=='metro')return null
    for(const i of islands.slice(0,4+w.skyIslands.length)){
      const st=station('metro',i.id)
      if(r.stops.some(s=>s.id===st.id)){
        st.id+='west';st.x=i.x+150
      }
      if(r.stops.some(s=>s.id===st.id)||hitsWorldInfra(footprintOfRouteStop('metro',st),w))continue
      st.name=name;r.stops.push(st)
      return st
    }
    return null
  }

  function tick() {
    const expansions=(w.skyIslands||[]).filter(x=>x?.type==='land-expansion').length;
    if(expansions<MAX_LAND_EXPANSIONS&&(w.shops?.[53]?.cash||0)>=50000){
      const occupied=new Set(B.slice(0,baseCount).filter(Boolean).map(b=>b.slot));
      const validPlots=(w.plots||[]).every(plot=>{
        const cell=slots[plot.slot];
        if(!cell||cell.x!==plot.x||cell.y!==plot.y||occupied.has(plot.slot))return false;
        occupied.add(plot.slot);return true;
      });
      if(validPlots){
        w.skyIslands??=[];
        const originalPlots=structuredClone(w.plots||[]);
        w.skyIslands.push({type:'land-expansion',builtAt:w.t,cost:45000});
        let built=false;
        try{townMap(w.plots||[],w.skyIslands);built=true}catch{
          w.skyIslands.pop();
          for(const [i,plot] of (w.plots||[]).entries()){
            for(const key of Object.keys(plot))delete plot[key];
            Object.assign(plot,originalPlots[i]);
          }
          townMap(w.plots||[],w.skyIslands);
        }
        if(built){
          w.shops[53].cash-=45000;
          log?.('政务',`市政府投入 ¥45000 扩建悬空城市地面，第 ${expansions+1} 期新区与道路开放。`,null,null,53);
        }
      }
    }
    if(w.t%360===181)planRail(w.routes.find(r=>r.kind==='hsr'));
    // 每 6 游戏小时（360 分钟）执行一次全城 AI 自主规划大脑评估（含政府自动开拓第 5/6 座浮空岛 + 跨空高架桥！）
    if (w.t % 360 === 180) {

      w.skyIslands ??= [];
      const nextIsl = EXTRA_ISLAND_BLUEPRINTS[w.skyIslands.length];
      if (nextIsl && (w.shops?.[53]?.cash || 0) >= nextIsl.cost + 900 && (w.plots || []).length >= 24 + w.skyIslands.length * 14) {
        const owner=w.people.find(p=>!p.dead&&p.age>=18)
        if(!city?.build||!owner)return
        w.skyIslands.push({ ...nextIsl, builtAt: w.t });
        // 新区住宅、路网与财政一起进入服务器的世界事务。
        if(!city.build(owner,1,true,null,null,3+w.skyIslands.length)){w.skyIslands.pop();return}
        w.shops[53].cash -= nextIsl.cost
        if (log) log('政务', `🏝 市政浮空大基建：市政府斥资 ¥${nextIsl.cost} 正式开拓第 ${4 + w.skyIslands.length} 座浮空岛「${nextIsl.name}」并建成跨空高架大桥，即日起向全城开放建设！`, null, null, 53);
      }
    }
    for(const r of w.routes){
      advanceRoute(r);
      if(r.kind==='hsr'&&w.t%30===0)updateTimetable(r);
    }
  }

  return { tick, addStation, scoreTasks, createEntity, queryEntities };
}
