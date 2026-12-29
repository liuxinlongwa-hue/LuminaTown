// 拾光镇街景：低多边形车、宠物与公园设施（零依赖 ES module）
const cos = Math.cos, sin = Math.sin;
// 2D/3D 共用车辆外观库：同一居民或过境车辆始终得到同一车型与车色。
export const VEHICLE_PAINTS = Object.freeze([
  '#d95f4b', '#c84335', '#8a3045', '#e795a0', '#e58a45', '#e9bd3f',
  '#f4eedc', '#e7edf0', '#78cbb5', '#3d8b67', '#7d9655', '#4f9fc4',
  '#75b8e8', '#36558f', '#6d65b8', '#a88bd4', '#8b654c', '#aeb8c2',
  '#3f4852',
]);
// 圆顶迷你车占三席，其余覆盖意式超跑、豪华行政车、长轴豪华车、旅行车、紧凑 SUV 与掀背车。
export const VEHICLE_KINDS = Object.freeze([
  'dome', 'dome', 'dome',
  'dolphin', 'ferrari', 'audi_wagon', 'benz', 'rolls',
  'chery_suv', 'kia_hatch', 'pickup', 'suv', 'sedan', 'wagon',
]);
const CAR_COLORS = VEHICLE_PAINTS;
function mixVehicleHash(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
export function vehicleLook(seed, kindOverride = '') {
  const str = String(seed ?? 0);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  const kind = kindOverride || VEHICLE_KINDS[h % VEHICLE_KINDS.length];
  const colorIndex = mixVehicleHash(h ^ 0x9e3779b9) % VEHICLE_PAINTS.length;
  return { kind, color: VEHICLE_PAINTS[colorIndex], colorIndex };
}
// 局部坐标绕 z 旋转 a 并平移到世界坐标
function pt(x, y, a, lx, ly) {
  const c = cos(a), s = sin(a);
  return [x + lx * c - ly * s, y + lx * s + ly * c];
}
function place(pen, x, y, z, w, d, h, c, a, lx = 0, ly = 0) {
  const [px, py] = pt(x, y, a, lx, ly);
  pen.box(px, py, z, w, d, h, c, a);
}
function rodAt(pen, x, y, a, lx1, ly1, z1, lx2, ly2, z2, r, c) {
  const [x1, y1] = pt(x, y, a, lx1, ly1), [x2, y2] = pt(x, y, a, lx2, ly2);
  pen.rod(x1, y1, z1, x2, y2, z2, r, c);
}
function wheel(pen, x, y, a, lx, ly) {
  rodAt(pen, x, y, a, lx, ly - 0.85, 3, lx, ly + 0.85, 3, 3, '#22262c');
  rodAt(pen, x, y, a, lx, ly - 0.92, 3, lx, ly + 0.92, 3, 1.35, '#b9c2cc');
}
export function car(pen, x, y, angle, type, color, t, night = false, bodyStyle = 'sedan') {
  const draw=pen,s=1.28
  pen={
    box:(u,v,z,w,d,h,...args)=>draw.box(x+(u-x)*s,y+(v-y)*s,z*s,w*s,d*s,h*s,...args),
    ball:(u,v,z,w,d,h,...args)=>draw.ball(x+(u-x)*s,y+(v-y)*s,z*s,w*s,d*s,h*s,...args),
    rod:(u,v,z,a,b,c,r,...args)=>draw.rod(x+(u-x)*s,y+(v-y)*s,z*s,x+(a-x)*s,y+(b-y)*s,c*s,r*s,...args)
  }
  const a = angle || 0, ti = (((color | 0) % CAR_COLORS.length) + CAR_COLORS.length) % CAR_COLORS.length;
  const kind = type === 'ambulance' || type === 'police' || type === 'fire' ? type : 'auto';
  const isDome = kind === 'auto' && bodyStyle === 'dome';
  const isSports = kind === 'auto' && bodyStyle === 'ferrari';
  const isTall = kind === 'auto' && ['chery_suv', 'suv', 'pickup'].includes(bodyStyle);
  const isLuxury = kind === 'auto' && ['benz', 'rolls'].includes(bodyStyle);
  const isLongRoof = kind === 'auto' && ['audi_wagon', 'wagon', 'dolphin', 'kia_hatch'].includes(bodyStyle);
  const base = kind === 'ambulance' ? '#f7f8fa' : kind === 'police' ? '#eef3f8' : kind === 'fire' ? '#dc453c' : CAR_COLORS[ti];
  const stripe = kind === 'ambulance' ? '#df433a' : kind === 'police' ? '#2c5da1' : kind === 'fire' ? '#f5cf4c' : null;
  const ballAt = (lx, ly, z, rx, ry, rz, c, mat = 'gloss') => {
    const [px, py] = pt(x, y, a, lx, ly);
    pen.ball(px, py, z, rx, ry, rz, c, mat);
  };
  // 四轮与亮银轮毂
  for (const lx of [8.2, -8.2]) for (const ly of [6.0, -6.0]) wheel(pen, x, y, a, lx, ly);
  // 圆润底盘与前后保险杠（告别尖锐方盒）
  place(pen, x, y, 2.5, 25.5, 12.2, 1.0, '#363c44', a);
  place(pen, x, y, 4.7, 22.5, 12.6, 4.2, base, a);
  // 圆弧车头与圆润车尾（椭圆体倒角，侧面看呈 Q 萌微缩模型轮廓）
  ballAt(11.2, 0, 4.7, 4.2, 6.2, 2.3, base, 'gloss');
  ballAt(-11.2, 0, 4.7, 3.8, 6.2, 2.3, base, 'gloss');
  // 金属镀铬小保险杠
  place(pen, x, y, 3.3, 1.1, 10.6, 1.1, '#d6dce2', a, 14.4, 0);
  place(pen, x, y, 3.3, 1.1, 10.6, 1.1, '#d6dce2', a, -14.0, 0);

  if (kind === 'ambulance' || kind === 'fire') {
    // 微缩圆顶厢式救护车 / 消防车
    place(pen, x, y, 8.6, 18.5, 11.4, 4.6, base, a, -2.4, 0);
    ballAt(-2.4, 0, 10.8, 9.6, 5.7, 1.2, base, 'gloss');
    ballAt(7.2, 0, 7.6, 2.6, 5.4, 2.6, '#9cd2f0', 'glass'); // 圆弧前风挡
    for (const sy of [5.75, -5.75]) place(pen, x, y, 8.6, 12.5, 0.3, 2.2, '#9cd2f0', a, -2.6, sy);
  } else if (isDome) {
    // MINI 风格圆角小车：直立座舱配整块平顶，不再画出椭圆/圆盘状车顶。
    place(pen, x, y, 7.8, 11.2, 10.5, 2.8, base, a, -1.5, 0);
    place(pen, x, y, 9.28, 10.4, 10.0, .36, '#39444c', a, -1.5, 0);
    place(pen, x, y, 7.95, .42, 5.0, 1.9, '#9cd2f0', a, 4.1, 0);
    place(pen, x, y, 7.95, .42, 4.8, 1.85, '#9cd2f0', a, -7.2, 0);
    for (const sy of [5.38, -5.38]) for (const wx of [1.4, -3.8])
      place(pen, x, y, 7.95, 4.2, .34, 1.8, '#9cd2f0', a, wx, sy);
  } else if (isSports) {
    // 低趴楔形超跑：短而低的座舱、长车头、尾部固定翼。
    ballAt(-1.7, 0, 6.4, 8.2, 5.5, 2.35, base, 'gloss');
    place(pen, x, y, 6.8, 11.8, 10.4, 1.8, base, a, -1.6, 0);
    ballAt(4.3, 0, 6.5, 2.4, 4.8, 1.6, '#9cd2f0', 'glass');
    ballAt(-8.4, 0, 6.5, 1.9, 4.6, 1.45, '#9cd2f0', 'glass');
    for (const sy of [5.38, -5.38]) place(pen, x, y, 6.9, 5.2, 0.35, 1.35, '#24343f', a, -2.6, sy);
    place(pen, x, y, 7.25, 1.3, 11.2, 0.5, '#333a42', a, -10.5, 0);
    for (const sy of [4.1, -4.1]) place(pen, x, y, 6.0, 0.4, 0.8, 1.6, '#252d34', a, -6.2, sy);
  } else if (isTall) {
    // 直立 SUV / 皮卡座舱：更高的车顶、更方正的侧窗与车顶架。
    ballAt(-2.0, 0, 8.35, 8.1, 5.5, 3.25, base, 'gloss');
    place(pen, x, y, 8.5, 10.8, 10.5, 2.5, base, a, -2.1, 0);
    ballAt(4.9, 0, 8.0, 2.3, 4.8, 1.8, '#9cd2f0', 'glass');
    ballAt(-8.1, 0, 8.0, 1.8, 4.7, 1.7, '#9cd2f0', 'glass');
    for (const sy of [5.45, -5.45]) for (const wx of [1.4, -4.3]) place(pen, x, y, 8.25, 4.4, 0.35, 1.75, '#9cd2f0', a, wx, sy);
    for (const sy of [3.7, -3.7]) place(pen, x, y, 10.75, 11.8, 0.36, 0.35, '#b8c0c8', a, -2.1, sy);
  } else if (isLuxury) {
    // 长轴行政/豪华车：修长平顶、较直的后窗与大面积镀铬格栅。
    ballAt(-2.2, 0, 7.9, 8.8, 5.6, 2.9, base, 'gloss');
    place(pen, x, y, 8.05, 11.4, 10.3, 2.0, base, a, -2.4, 0);
    ballAt(5.1, 0, 7.75, 2.2, 4.8, 1.55, '#9cd2f0', 'glass');
    ballAt(-8.7, 0, 7.75, 1.7, 4.7, 1.5, '#9cd2f0', 'glass');
    for (const sy of [5.42, -5.42]) for (const wx of [1.7, -4.4]) place(pen, x, y, 7.9, 4.5, 0.35, 1.45, '#9cd2f0', a, wx, sy);
    place(pen, x, y, 4.9, 0.6, 5.2, 2.2, '#cbd2d8', a, 13.8, 0);
  } else if (isLongRoof) {
    // 旅行/海豚/掀背长车顶：后舱延伸、车顶线条更修长。
    ballAt(-2.2, 0, 7.55, 8.9, 5.65, 3.05, base, 'gloss');
    place(pen, x, y, 7.9, 12.1, 10.5, 2.2, base, a, -2.0, 0);
    ballAt(4.7, 0, 7.8, 2.3, 4.8, 1.75, '#9cd2f0', 'glass');
    ballAt(-8.5, 0, 7.8, 1.9, 4.75, 1.65, '#9cd2f0', 'glass');
    for (const sy of [5.44, -5.44]) for (const wx of [1.5, -4.2]) place(pen, x, y, 7.95, 4.3, 0.35, 1.65, '#9cd2f0', a, wx, sy);
    for (const sy of [3.3, -3.3]) place(pen, x, y, 10.15, 11.6, 0.32, 0.28, '#b8c0c8', a, -2.2, sy);
  } else {
    // 圆润流线型马卡龙小车座舱（椭圆弧顶 + 倾斜高反光玻璃）
    ballAt(-1.2, 0, 7.6, 8.6, 5.7, 3.4, base, 'gloss');
    place(pen, x, y, 7.9, 10.8, 10.6, 2.6, base, a, -1.2, 0);
    place(pen, x, y, 8.48, 6.2, 4.9, .28, '#36424b', a, -1.2, 0);
    // 圆润前/后挡风玻璃与侧窗（自动命中 glass 高反光 PBR 材质）
    ballAt(4.9, 0, 7.8, 2.4, 4.9, 1.9, '#9cd2f0', 'glass');
    ballAt(-7.2, 0, 7.8, 2.2, 4.9, 1.8, '#9cd2f0', 'glass');
    for (const sy of [5.45, -5.45]) for (const wx of [1.4, -4.0])
      place(pen, x, y, 7.9, 4.2, 0.35, 1.8, '#9cd2f0', a, wx, sy);
  }

  // 精致圆形前大灯与红尾灯（夜间扇形前照灯光锥已在 map.mjs 氛围光层以柔和渐变绘制）
  for (const sy of [4.1, -4.1]) {
    ballAt(14.5, sy, 5.1, 0.9, 1.25, 1.15, night ? '#fff7c2' : '#ffe9a6', night ? 'emissive' : 'gloss');
    ballAt(-14.2, sy, 5.1, 0.85, 1.2, 1.05, night ? '#ff3b30' : '#e44b42', night ? 'emissive' : 'gloss');
  }
  if (kind === 'auto' && ti === 2) {
    // 黄色出租车圆润 TAXI 顶灯
    place(pen, x, y, 10.6, 2.2, 4.4, 1.2, night ? '#ffe666' : '#f2c94c', a, -1.2, 0);
  }
  if (stripe) for (const sy of [6.42, -6.42]) place(pen, x, y, 5.0, 20.5, 0.28, 1.5, stripe, a, 0, sy);
  if (kind !== 'auto') {
    const zTop = (kind === 'ambulance' || kind === 'fire') ? 11.7 : 10.3;
    place(pen, x, y, zTop, 2.1, 8.6, 0.4, '#2f333a', a, -1.0, 0);
    const ph = sin((t || 0) * 14) > 0;
    const red = ph ? '#ff3830' : '#6b2420';
    const blue = ph ? '#1e2d6b' : '#388bff';
    place(pen, x, y, zTop + 0.4, 2.4, 2.9, 0.7, red, a, -1.0, -2.5);
    place(pen, x, y, zTop + 0.4, 2.4, 2.9, 0.7, kind === 'police' ? blue : (kind === 'ambulance' ? blue : red), a, -1.0, 2.5);
  }
  if (kind === 'ambulance') {
    place(pen, x, y, 11.8, 3.0, 0.75, 0.22, '#df433a', a, -4.5, 0);
    place(pen, x, y, 11.8, 0.75, 2.6, 0.22, '#df433a', a, -4.5, 0);
  }
}

// 精致 3D 工程采石自卸车 / 原木运输卡车（6 轮大胎 + 工程明黄驾驶室 + 闪烁警示灯 + 满载石料/原木货斗）
export function workTruck(pen, x, y, angle, cargo = 'stone', t = 0, night = false) {
  const a = angle || 0;
  const ballAt = (lx, ly, z, rx, ry, rz, c, mat = 'gloss') => {
    const [px, py] = pt(x, y, a, lx, ly);
    pen.ball(px, py, z, rx, ry, rz, c, mat);
  };
  // 6 个厚重工程大轮胎与亮银轮毂
  for (const lx of [10.5, -4.2, -11.5]) for (const ly of [6.8, -6.8]) {
    rodAt(pen, x, y, a, lx, ly - 1.1, 3.8, lx, ly + 1.1, 3.8, 3.8, '#20242a');
    rodAt(pen, x, y, a, lx, ly - 1.18, 3.8, lx, ly + 1.18, 3.8, 1.75, '#cfd6de');
  }
  // 重型钢制底盘 + 前防撞钢梁
  place(pen, x, y, 3.6, 31, 13.6, 1.8, '#343a42', a);
  place(pen, x, y, 4.0, 1.8, 13.2, 2.2, '#2a2f36', a, 16.0, 0);
  // 工程明黄驾驶室（带圆润车顶 + 高反光前挡风玻璃 + 侧窗）
  const cabCol = cargo === 'wood' ? '#d97834' : '#f2b938';
  place(pen, x, y, 8.2, 9.8, 12.6, 7.6, cabCol, a, 10.6, 0);
  ballAt(10.6, 0, 12.0, 4.9, 6.2, 1.1, cabCol, 'gloss');
  place(pen, x, y, 9.2, 0.5, 10.6, 3.6, '#9cd2f0', a, 15.6, 0); // 前风挡
  for (const sy of [6.35, -6.35]) place(pen, x, y, 9.2, 5.4, 0.35, 3.2, '#9cd2f0', a, 11.4, sy);
  // 车顶闪烁橙色工程警示灯
  const blink = sin((t || 0) * 10) > 0;
  ballAt(11.0, 0, 13.6, 1.2, 1.2, 1.1, blink ? '#ff9f2e' : '#b86a18', blink ? 'emissive' : 'gloss');
  // 前大灯与尾灯
  for (const sy of [4.8, -4.8]) {
    ballAt(16.1, sy, 5.4, 0.85, 1.2, 1.1, night ? '#fff7c2' : '#ffe9a6', night ? 'emissive' : 'gloss');
    ballAt(-15.8, sy, 5.4, 0.8, 1.15, 1.0, night ? '#ff3b30' : '#d6453a', night ? 'emissive' : 'gloss');
  }
  // 后方重型自卸货斗 / 原木托架
  place(pen, x, y, 7.6, 19.8, 13.4, 5.8, '#535a64', a, -5.2, 0);
  place(pen, x, y, 10.7, 20.4, 13.8, 0.8, cabCol, a, -5.2, 0);
  if (cargo === 'wood') {
    // 满载整齐堆叠的伐木原木！
    for (const [ly, z] of [[-3.4, 11.6], [0, 11.6], [3.4, 11.6], [-1.7, 13.8], [1.7, 13.8]]) {
      rodAt(pen, x, y, a, -14.2, ly, z, 3.8, ly, z, 1.45, '#7c5336');
    }
  } else {
    // 满载棱面花岗岩采石矿块！
    for (const [lx, ly, z, r, c] of [[-10, -2.5, 11.5, 3.2, '#8b9096'], [-5, 2.2, 12.2, 3.6, '#767c84'], [-1, -2.0, 11.8, 3.0, '#9fa5ab'], [-7, 0.2, 13.2, 3.1, '#a6875c']]) {
      ballAt(lx, ly, z, r, r * 0.9, r * 0.85, c, 'matte');
    }
  }
}
export function pet(pen, x, y, angle, cat, t) {
  const a = angle || 0, tt = t || 0, fur = cat ? '#e29b52' : '#b57f4f';
  const dark = cat ? '#c27d38' : '#8a5c36', muzzle = cat ? '#f6e4c7' : '#e9d4b4';
  const paw = cat ? '#f0d4ae' : '#e3c8a2', legY = cat ? 1.3 : 1.75, eyeY = cat ? 1 : 1.15;
  place(pen, x, y, 4.3, cat ? 9.6 : 10.4, cat ? 3.8 : 4.8, 3.4, fur, a);
  if (cat) for (const lx of [-2.4, 0, 2.4]) place(pen, x, y, 6.03, 0.9, 3.4, 0.16, dark, a, lx, 0);
  place(pen, x, y, cat ? 5.8 : 5.9, cat ? 3.7 : 4, cat ? 3.7 : 4.4, cat ? 3.2 : 3.4, fur, a, 5.4, 0);
  place(pen, x, y, cat ? 5.3 : 5.25, cat ? 1.4 : 2, cat ? 2 : 2.6, cat ? 1.1 : 1.5, muzzle, a, cat ? 7.1 : 7.2, 0);
  place(pen, x, y, cat ? 5.5 : 5.55, 0.45, cat ? 0.7 : 0.9, 0.5, '#2f2b28', a, cat ? 7.85 : 8.25, 0);
  for (const sy of [eyeY, -eyeY]) place(pen, x, y, 6.35, 0.28, 0.6, 0.65, '#2f2b28', a, cat ? 7.32 : 7.45, sy);
  if (cat) for (const sy of [1.45, -1.45]) place(pen, x, y, 7.35, 1.2, 1.35, 1.3, fur, a, 4.8, sy);
  else for (const sy of [2.3, -2.3]) place(pen, x, y, 6.4, 2, 0.8, 3.2, dark, a, 4.7, sy);
  const wag = sin(tt * (cat ? 4 : 9)) * (cat ? 0.7 : 1.1);
  if (cat) {
    rodAt(pen, x, y, a, -4.6, 0, 5.3, -6.6, wag * 0.6, 6.9, 0.48, fur);
    rodAt(pen, x, y, a, -6.6, wag * 0.6, 6.9, -6.1, wag, 7.5, 0.4, fur);
  } else {
    rodAt(pen, x, y, a, -4.9, 0, 5.5, -6.6, wag, 7.1, 0.55, fur);
    const [tx, ty] = pt(x, y, a, -6.6, wag);
    pen.ball(tx, ty, 7.1, 0.8, 0.8, 0.8, fur);
  }
  const legColor = cat ? '#d38f4a' : '#9f6c40';
  for (const [lx, sy, ph] of [[3.2, legY, 0], [3.2, -legY, Math.PI], [-3.2, legY, Math.PI], [-3.2, -legY, 0]]) {
    const sw = sin(tt * 9 + ph) * 1.4;
    rodAt(pen, x, y, a, lx, sy, 3, lx + sw, sy, 0.45, 0.6, legColor);
    const [px, py] = pt(x, y, a, lx + sw, sy);
    pen.ball(px, py, 0.45, 0.85, 0.7, 0.45, paw);
  }
}
export function park(pen, x, y) {
  const boxL = (lx, ly, z, w, d, h, c) => pen.box(x + lx, y + ly, z, w, d, h, c);
  const ballL = (lx, ly, z, rx, ry, rz, c) => pen.ball(x + lx, y + ly, z, rx, ry, rz, c);
  const rodL = (ax, ay, az, bx, by, bz, r, c) => pen.rod(x + ax, y + ay, az, x + bx, y + by, bz, r, c);
  // 右侧椭圆湖：水面顶 z=0.25；荷叶、芦苇避开钓位 (+14,±12) 及 +x 前方
  ballL(38, 0, 0.05, 37, 38, 0.2, '#4fa9cf');
  for (const [lx, ly, fl] of [[50, -24, 0], [58, 26, 1], [28, 26, 0], [62, -24, 0], [42, 0, 1], [22, -28, 0]]) {
    ballL(lx, ly, 0.33, 2.3, 1.7, 0.1, '#5fae6b');
    if (fl) ballL(lx, ly, 0.72, 0.6, 0.6, 0.5, '#f2a7c3');
  }
  const reed = (lx, ly) => {
    for (const [ox, oy, h, tip] of [[0, 0, 4.2, 1], [1.3, 0.7, 3.4, 0], [-1, 0.9, 3.8, 1], [0.6, -1, 3, 0]]) {
      rodL(lx + ox, ly + oy, 0.1, lx + ox, ly + oy, h, 0.22, '#69944b');
      if (tip) ballL(lx + ox, ly + oy, h + 0.35, 0.34, 0.34, 0.75, '#7b4e2b');
    }
  };
  for (const [lx, ly] of [[12.5, -27], [12.5, 27], [70, 0], [68, 22], [40, 36], [40, -36]]) reed(lx, ly);
  for (const sy of [-12, 12]) {
    boxL(10.2, sy, 0.19, 15.6, 4.6, 0.38, '#b58557');
    for (const lx of [4.8, 16.4]) for (const ly of [-1.8, 1.8]) boxL(lx, sy + ly, 0.2, 0.8, 0.8, 0.6, '#7a5232');
  }
  // 秋千架：中心 (-46,-18)，宽 20 高 28，仅画支架与顶杆，不画座位绳索
  rodL(-56, -18, 27.2, -36, -18, 27.2, 0.8, '#e0604a');
  for (const ex of [-56, -36]) {
    for (const ey of [-25.5, -10.5]) rodL(ex, ey, 0, ex, -18, 27.2, 0.62, '#b9c3cf');
    rodL(ex, -22.74, 10, ex, -13.26, 10, 0.4, '#b9c3cf');
  }
  // 长椅：中心 (-14,-24)，面朝 +y，座高 5
  boxL(-14, -24, 4.5, 18, 5.2, 1, '#b98255');
  for (const lx of [-8.3, 8.3]) boxL(-14 + lx, -26.55, 7.4, 1, 0.9, 5.2, '#7d5a3d');
  for (const lx of [-7.2, 7.2]) for (const ly of [-1.8, 1.8])
    boxL(-14 + lx, -24 + ly, 2, 1.2, 1.2, 4, '#6f5138');
  boxL(-14, -26.55, 6.6, 15.6, 0.7, 1.6, '#a26e46');
  boxL(-14, -26.55, 8.5, 15.6, 0.7, 1.6, '#a26e46');
  // 边缘绿植（避开左侧 y>=0 儿童活动区）
  const tree = (lx, ly, s) => {
    boxL(lx, ly, 5 * s, 1.8 * s, 1.8 * s, 10 * s, '#7a5a3d');
    ballL(lx, ly, 12 * s, 5.4 * s, 5.4 * s, 4.6 * s, '#4f8f5c');
    ballL(lx - 2.4 * s, ly + 1.8 * s, 14.5 * s, 3.8 * s, 3.8 * s, 3.4 * s, '#68ad72');
    ballL(lx + 2.2 * s, ly - 1.6 * s, 15 * s, 3.2 * s, 3.2 * s, 3 * s, '#5aa066');
  };
  const bush = (lx, ly, s) => {
    ballL(lx, ly, 1.8 * s, 3.6 * s, 3 * s, 2.2 * s, '#5a9e63');
    ballL(lx + 2.2 * s, ly + 0.6 * s, 1.5 * s, 2.6 * s, 2.2 * s, 1.8 * s, '#6fb878');
  };
  for (const [lx, ly, s] of [[-70, -38, 0.85], [-42, -41, 0.9], [-12, -41, 0.8], [12, -41, 0.85], [52, -41, 0.85], [72, -40, 0.75], [71, 30, 0.8], [54, 40, 0.85], [30, 42, 0.7]]) tree(lx, ly, s);
  for (const [lx, ly, s] of [[-72, -20, 1], [-58, -38, 0.9], [-26, -42, 0.8], [24, -43, 0.9], [64, -43, 0.8], [73, 40, 0.9], [20, 43, 0.8], [44, 43, 0.8], [64, 43, 0.7]]) bush(lx, ly, s);
}
