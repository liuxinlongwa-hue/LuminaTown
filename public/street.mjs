// 拾光镇街景：低多边形车、宠物与公园设施（零依赖 ES module）
const cos = Math.cos, sin = Math.sin;
const CAR_COLORS = ['#e46458', '#6ba8de', '#f3c84c', '#f5f2ea', '#72c79f', '#ec8f4e'];
const CAR_ACCENT = ['#e46458', '#6ba8de', '#f3c84c', '#c7ced6', '#72c79f', '#ec8f4e'];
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
export function car(pen, x, y, angle, type, color, t, night = false) {
  const a = angle || 0, ti = (((color | 0) % CAR_COLORS.length) + CAR_COLORS.length) % CAR_COLORS.length;
  const kind = type === 'ambulance' || type === 'police' || type === 'fire' ? type : 'auto';
  const base = kind === 'ambulance' ? '#fbfcfd' : kind === 'police' ? '#f4f7fb' : kind === 'fire' ? '#e34b42' : CAR_COLORS[ti];
  const stripe = kind === 'ambulance' ? '#e0483e' : kind === 'police' ? '#2c5da1' : kind === 'fire' ? '#f7d859' : null;
  // 车底柔和阴影
  place(pen, x, y, 0.18, 31.2, 14.0, 0.12, '#4a524e', a);
  for (const lx of [9.5, -9.5]) for (const ly of [6.1, -6.1]) wheel(pen, x, y, a, lx, ly);
  place(pen, x, y, 4.7, 30, 12.8, 4.6, base, a);
  place(pen, x, y, 2.3, 29, 12.4, 0.7, '#3b424a', a);
  place(pen, x, y, 8.1, 15.2, 11.2, 2.5, base, a, -1.5, 0);
  place(pen, x, y, 9.5, 13.4, 9.6, 0.65, base, a, -1.5, 0);
  place(pen, x, y, 8.1, 0.5, 9.5, 1.9, '#b2ddf5', a, 5.9, 0);
  place(pen, x, y, 8.1, 0.5, 9.5, 1.9, '#b2ddf5', a, -8.9, 0);
  for (const sy of [5.62, -5.62]) for (const wx of [1.6, -4.8])
    place(pen, x, y, 8.1, 4.6, 0.3, 1.8, '#b2ddf5', a, wx, sy);
  for (const sy of [4.3, -4.3]) {
    place(pen, x, y, 5.9, 0.6, 2.4, 1.3, night ? '#fff7c2' : '#ffe9a6', a, 14.8, sy);
    place(pen, x, y, 5.9, 0.6, 2.4, 1.3, night ? '#ff3b30' : '#e8453c', a, -14.8, sy);
    if (night) {
      // 夜间柔和车头前照光束带
      place(pen, x, y, 0.38, 18, 4.4, 0.12, '#f5e8a8', a, 24.5, sy * 1.05);
    }
  }
  place(pen, x, y, 4.7, 0.4, 5.2, 1.2, '#2e323a', a, 14.82, 0);
  if (kind === 'auto' && ti === 2) {
    // 黄色出租车顶部 TAXI 灯箱
    place(pen, x, y, 10.1, 2.2, 4.8, 1.2, night ? '#ffe666' : '#f2c94c', a, -1.2, 0);
  }
  if (stripe) for (const sy of [6.44, -6.44]) place(pen, x, y, 5.3, 22, 0.28, 1.5, stripe, a, 0, sy);
  if (kind !== 'auto') {
    place(pen, x, y, 9.72, 2.1, 9, 0.36, '#2f333a', a, -1.4, 0);
    const ph = sin((t || 0) * 14) > 0;
    const red = ph ? '#ff3830' : '#6b2420';
    const blue = ph ? '#1e2d6b' : '#388bff';
    place(pen, x, y, 9.95, 2.5, 3.0, 0.65, red, a, -1.4, -2.65);
    place(pen, x, y, 9.95, 2.5, 3.0, 0.65, kind === 'police' ? blue : (kind === 'ambulance' ? blue : red), a, -1.4, 2.65);
  }
  if (kind === 'ambulance') {
    place(pen, x, y, 9.58, 2.8, 0.7, 0.18, '#d9413a', a, 2.7, 0);
    place(pen, x, y, 9.58, 0.7, 2.4, 0.18, '#d9413a', a, 2.7, 0);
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
