// 拾光城超大无缝城市四大行政片区定义（同一座城市、同一张地图，持续向外围片区扩张发展！）
export const CITY_OFFSETS = {
  shiguang: { x: 0, y: 0 },
  nanwan: { x: -4700, y: 3100 },
  dongling: { x: 5600, y: -2900 },
  yunxi: { x: -4700, y: -3300 },
};

export const CITY_LIST = [
  { id: 'shiguang', name: '核心城区', badge: '主城区', terrain: 'river', ox: 0, oy: 0, desc: '拾光城河谷核心城区 · 商业、政务与交通枢纽' },
  { id: 'nanwan', name: '南湾港区', badge: '西南片区', terrain: 'coast', ox: -4700, oy: 3100, desc: '拾光城西南滨海港区 · 航运物流与海滨休闲区' },
  { id: 'dongling', name: '东岭山区', badge: '东北片区', terrain: 'mountain', ox: 5600, oy: -2900, desc: '拾光城东北生态山区 · 林木建材与温泉度假区' },
  { id: 'yunxi', name: '云溪水乡区', badge: '西北片区', terrain: 'canal', ox: -4700, oy: -3300, desc: '拾光城西北双河水乡 · 茶旅文创与老街片区' },
];

function buildGraph(streetDefs, civicExtras = []) {
  const buildings = [];
  const roads = [];
  const nodes = new Map();
  for (const pts of streetDefs) {
    const line = pts.map(([x, y, id, name, style, yaw = 0]) => {
      const key = `${x},${y}`;
      if (!nodes.has(key)) nodes.set(key, { x, y, links: [] });
      const n = nodes.get(key);
      if (id != null) {
        buildings[id] = { id, name, style: style || 'home', x, y, road: n, yaw };
      }
      return n;
    });
    for (let i = 1; i < line.length; i++) {
      line[i].links.push(line[i - 1]);
      line[i - 1].links.push(line[i]);
    }
    roads.push(line);
  }
  for (const [rx, ry, name, style, yaw = 0] of civicExtras) {
    const key = `${rx},${ry}`;
    const n = nodes.get(key) || [...nodes.values()][0];
    const id = buildings.length;
    buildings.push({ id, name, style, x: n.x, y: n.y, road: n, yaw });
  }
  // 严格把每栋建筑摆进井字街区内部草坪（斜向退让离开横纵两条马路，距所有道路 >= 112px，彻底告别建筑压在竖路上！）
  const segDist = (px, py, ax, ay, bx, by) => {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  };
  const minD = (x, y) => {
    let m = Infinity;
    for (const rd of roads) for (let i = 1; i < rd.length; i++) m = Math.min(m, segDist(x, y, rd[i - 1].x, rd[i - 1].y, rd[i].x, rd[i].y));
    return m;
  };
  const dirs = [[1, -1], [-1, -1], [1, 1], [-1, 1]];
  for (const b of buildings) {
    if (!b) continue;
    let best = null, bestScore = -1;
    for (const [dx, dy] of dirs) {
      const cx = b.road.x + dx * 138, cy = b.road.y + dy * 138;
      // 避开南湾南侧海岸线 (y > 960) 与其他已摆建筑
      if (cy > 920) continue;
      if (buildings.some(o => o && o !== b && o._placed && Math.hypot(o.x - cx, o.y - cy) < 160)) continue;
      const d = minD(cx, cy);
      if (d > bestScore) { bestScore = d; best = [cx, cy]; }
    }
    if (best) { b.x = best[0]; b.y = best[1]; b._placed = true; }
  }
  return { buildings, roads };
}

const NANWAN_STREETS = [
  [[-900, -400, 0, '南湾市政站', 'civic'], [-300, -400, 1, '海鲜大市场', 'market'], [300, -400, 2, '港湾海景酒店', 'inn'], [900, -400, 3, '渔民合作社', 'factory']],
  [[-900, 160, 4, '海风01号民居', 'home', -1.57], [-300, 160, 5, '南湾卫生院', 'clinic'], [300, 160, 6, '潮汐咖啡馆', 'cafe'], [900, 160, 7, '海风02号民居', 'home', 1.57]],
  [[-900, 720, 8, '渔人码头货仓', 'factory'], [-300, 720, 9, '南湾高铁站', 'civic'], [300, 720, 10, '港口物流中心', 'factory'], [900, 720, 11, '滨海观景广场', 'park']],
  [[-900, -400], [-900, 160], [-900, 720]],
  [[-300, -400], [-300, 160], [-300, 720]],
  [[300, -400], [300, 160], [300, 720]],
  [[900, -400], [900, 160], [900, 720]],
];

const DONGLING_STREETS = [
  [[-840, -420, 0, '东岭林场总站', 'factory'], [-240, -420, 1, '松涛温泉酒店', 'inn'], [360, -420, 2, '东岭政务站', 'civic'], [920, -420, 3, '原木加工厂', 'factory']],
  [[-840, 180, 4, '山谷01号木屋', 'home', 1.57], [-240, 180, 5, '山泉茶舍', 'cafe'], [360, 180, 6, '东岭小学', 'school'], [920, 180, 7, '山谷02号洋房', 'home', -1.57]],
  [[-840, 740, 8, '东岭高铁北站', 'civic'], [-240, 740, 9, '建材集散中心', 'market'], [360, 740, 10, '山城健身会所', 'gym'], [920, 740, 11, '云杉生态公园', 'park']],
  [[-840, -420], [-840, 180], [-840, 740]],
  [[-240, -420], [-240, 180], [-240, 740]],
  [[360, -420], [360, 180], [360, 740]],
  [[920, -420], [920, 180], [920, 740]],
];

const YUNXI_STREETS = [
  [[-820, -360, 0, '云溪古镇驿站', 'inn'], [-220, -360, 1, '明前茶馆', 'cafe'], [380, -360, 2, '手作陶瓷坊', 'factory'], [940, -360, 3, '云溪书院', 'library']],
  [[-820, 220, 4, '水乡01号小院', 'home', 3.14], [-220, 220, 5, '云溪市政厅', 'civic'], [380, 220, 6, '古街百货铺', 'market'], [940, 220, 7, '水乡02号小院', 'home', 0]],
  [[-820, 760, 8, '云溪城际站', 'civic'], [-220, 760, 9, '文创市集广场', 'park'], [380, 760, 10, '溪畔民宿', 'inn'], [940, 760, 11, '河岸画廊', 'cafe']],
  [[-820, -360], [-820, 220], [-820, 760]],
  [[-220, -360], [-220, 220], [-220, 760]],
  [[380, -360], [380, 220], [380, 760]],
  [[940, -360], [940, 220], [940, 760]],
];

const CACHE = new Map();
export function getCityMap(cityId) {
  if (CACHE.has(cityId)) return CACHE.get(cityId);
  let res = null;
  if (cityId === 'nanwan') res = { ...buildGraph(NANWAN_STREETS, [[-900, -400, '南湾消防中队', 'fire', 0], [900, -400, '南湾公安派出所', 'police_sub', 3.14]]), terrain: 'coast', name: '南湾港城' };
  else if (cityId === 'dongling') res = { ...buildGraph(DONGLING_STREETS, [[-840, -420, '东岭消防中队', 'fire', 0], [920, -420, '东岭公安派出所', 'police_sub', 3.14], [-240, 180, '东岭社区卫生院', 'clinic', 0]]), terrain: 'mountain', name: '东岭山城' };
  else if (cityId === 'yunxi') res = { ...buildGraph(YUNXI_STREETS, [[-820, -360, '云溪消防中队', 'fire', 0], [940, -360, '云溪公安派出所', 'police_sub', 3.14], [-220, 220, '云溪卫生院', 'clinic', 0]]), terrain: 'canal', name: '云溪古镇' };
  if (res) CACHE.set(cityId, res);
  return res;
}
