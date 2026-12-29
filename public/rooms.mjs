import { generateBlueprint } from './blueprint.mjs';
import { houseId, outdoors, baseCount } from './world.mjs';
// public/rooms.mjs — 拾光镇室内家具布景（ES module，接入 blueprint.mjs 实现 2D/3D 100% 同源）
const PI = Math.PI;
const C = {
  floor: '#d9c7a6', wall: '#efe6d5', frame: '#f8f4ea', glass: '#a8d8f0', wood: '#9b6b43', dark: '#5f4630',
  cloth: '#c96f5a', white: '#f5f1e8', steel: '#b9c2c8', ink: '#3a3f45', leaf: '#4f8a5b', pot: '#b8674a',
  gold: '#d5aa4e', red: '#c94f4f', blue: '#5f8fc9', green: '#3f6f5a', paper: '#f7e6b8', rug: '#d98f6c',
};
const BY_ID = { 0: 'market', 1: 'hospital', 2: 'school', 3: 'diner', 6: 'factory', 9: 'police', 45: 'cafe', 50: 'school', 51: 'school', 52: 'school' };
const BY_KIND = { 0:'home', 1:'home', 2:'home', 3:'factory', 4:'factory', 5:'factory' };
const POSES = [
  [/看电视/, 'tv'], [/手机|刷视频|打游戏/, 'phone'], [/睡|躺/, 'sleep'], [/洗澡|洗漱/, 'wash'], [/大扫除|扫地/, 'sweep'], [/拖地/, 'mop'],
  [/织毛衣|织/, 'knit'], [/缝补|缝/, 'sew'], [/做晚饭|备餐|煮/, 'cook'],
  [/看书|看报|阅读|读书|学习|读|阅/, 'read'], [/笔记|备课|值班记录|核对账目|写/, 'write'],
  [/吃|餐|饭/, 'eat'], [/喝|咖啡|饮/, 'drink'],
  [/聊|谈|说|交流|招呼/, 'talk'], [/伸|懒腰|舒展|锻|练|运动/, 'stretch'],
  [/整理货架/, 'lift'], [/打磨家具/, 'hammer'], [/调酒/, 'shake'],
  [/工作|办公|忙|护|医|诊|收银|整理|理|打扫|清洁|扫|教|课|巡|值|写|做|煮|照|售/, 'work'], [/坐|休|发呆/, 'sit'],
];
const FIT = {
  tv: ['tv', 'tv-floor'], phone: ['sofa', 'tv', 'chair', 'desk'], sleep: ['sleep', 'sofa'], wash: ['work', 'open'], cook: ['work', 'chair'],
  sweep: ['open', 'any'], mop: ['open', 'any'], knit: ['sofa', 'chair'], sew: ['sofa', 'chair'],
  read: ['read', 'desk', 'sleep', 'sofa', 'chair'], write: ['desk', 'work', 'chair'],
  sit: ['sofa', 'chair', 'desk'], eat: ['chair', 'sofa'], drink: ['chair', 'sofa'],
  work: ['work', 'desk', 'chair'], lift: ['open', 'work'], hammer: ['work', 'open'], shake: ['work'],
  talk: ['sofa', 'tv', 'chair', 'open', 'desk'], stretch: ['open', 'any'], idle: ['open', 'any', 'chair'],
};
const S = (x, y, yaw, k) => ({ x, y, yaw, k });
function roomType(b) { const id = Number(b.id), k = Number(b.kind); return id >= 12 && id <= 41 ? 'home' : BY_ID[id] || BY_KIND[k] || 'office'; }
function poseOf(action) { const s = String(action || ''); for (const [re, p] of POSES) if (re.test(s)) return p; return 'idle'; }
function arrange(ps, slots, bx, by) {
  const used = new Array(slots.length).fill(false), out = [];
  for (const p of ps || []) {
    const pose = poseOf(p && p.action), want = FIT[pose] || [];
    let idx = -1;
    for (let j = 0; j < want.length && idx < 0; j++) for (let i = 0; i < slots.length; i++) {
      if (!used[i] && slots[i].k === want[j]) { idx = i; break; }
    }
    if (idx < 0) for (let i = 0; i < slots.length; i++) if (!used[i] && (slots[i].k === 'any' || slots[i].k === 'open')) { idx = i; break; }
    if (idx < 0) for (let i = 0; i < slots.length; i++) if (!used[i]) { idx = i; break; }
    if (idx < 0) {
      const n = out.length - slots.length;
      out.push({ x: bx - 56 + n % 9 * 14, y: by + 10 + Math.floor(n / 9) % 4 * 9, yaw: 0, z: 0, pose: 'idle', furniture: 'open' });
      continue;
    }
    used[idx] = true;
    const s = slots[idx];
    const isSofaSleep = pose === 'sleep' && s.k === 'sofa';
    const seated = ['sofa', 'tv', 'chair', 'desk', 'read'].includes(s.k);
    const sleeping = pose === 'sleep' && ['sleep', 'sofa'].includes(s.k);
    const zPos = sleeping ? (s.k === 'sleep' ? 12.5 : 8) : seated ? 7 : 0;
    const syOff = isSofaSleep ? 3.5 : (s.k === 'sofa' ? 2.5 : (pose === 'sleep' && s.k === 'sleep' ? 2.5 : 0));
    out.push({ x: bx + s.x, y: by + s.y + syOff, yaw: isSofaSleep ? PI / 2 : s.yaw, z: zPos, seated, pose, furniture: s.k });
  }
  return out;
}
export function canOpenRoom(w, b) {
  return !!b && !outdoors.includes(b.id) && b.kind !== -1 &&
    (b.id < baseCount || !!w.plots?.[b.id - baseCount]?.open);
}
export const roomOccupants = (w, id) => w.people.filter(p => !p.dead && p.inside === id);

export function roomScene(pen, b, ps, items = ['bed'], minBeds = 0) {
  const bx = Number(b.x) || 0, by = Number(b.y) || 0;
  const box = (x, y, z, w, d, h, c, yaw = 0) => pen.box(bx + x, by + y, z, w, d, h, c, yaw);
  const ball = (x, y, z, rx, ry, rz, c) => pen.ball(bx + x, by + y, z, rx, ry, rz, c);
  const T = houseId(b.id) ? 'home' : roomType(b);
  // 地板与半剖面墙体（无前墙、无屋顶）
  box(0, 0, -0.5, 136, 92, 1, C.floor);
  box(0, -45, 15, 136, 2, 30, C.wall);
  box(-67, -18, 15, 2, 56, 30, C.wall); box(67, -18, 15, 2, 56, 30, C.wall);
  for (const wx of [-32, 32]) {
    box(wx, -44, 19, 22, 1, 15, C.frame); box(wx, -43.7, 19, 19, 1, 12, C.glass);
    box(wx, -43.4, 19, 1.4, 1.2, 12, C.frame); box(wx, -43.4, 19, 19, 1.2, 1.2, C.frame);
  }
  // 后墙装饰
  if (T === 'school') { box(0, -43.4, 20, 34, 1.2, 13, C.dark); box(0, -42.7, 20, 32, 0.8, 11, C.green); box(0, -42.2, 13, 34, 1.2, 1, C.frame); }
  else if (T === 'hospital') { box(0, -43.4, 20, 10, 1.2, 10, C.white); box(0, -42.7, 20, 3, 1, 8, C.red); box(0, -42.7, 20, 8, 1, 3, C.red); }
  else if (T === 'market') { box(0, -43.4, 20, 28, 1.2, 10, C.paper); box(-8, -42.7, 20, 6, 0.8, 4, C.red); box(0, -42.7, 20, 6, 0.8, 4, C.blue); box(8, -42.7, 20, 6, 0.8, 4, C.gold); }
  else if (T === 'diner' || T === 'cafe') { box(0, -43.4, 20, 26, 1.2, 11, C.dark); box(0, -42.7, 21, 22, 0.8, 7, C.paper); }
  else if (T === 'office') { box(0, -43.4, 20, 30, 1.2, 12, C.frame); box(0, -42.7, 20, 27, 0.8, 9, C.white); box(-8, -42.2, 21, 9, 0.6, 1, C.blue); box(2, -42.2, 22.5, 11, 0.6, 1, C.steel); }
  else { box(0, -43.4, 20, 12, 1.2, 13, C.gold); box(0, -42.7, 20, 9, 0.8, 10, C.cloth); }
  const table = (x, y, w, d, h, c = C.wood) => { box(x, y, h, w, d, 2, c); for (const sx of [-1, 1]) for (const sy of [-1, 1]) box(x + sx * (w / 2 - 2), y + sy * (d / 2 - 2), (h - 2) / 2, 2, 2, h - 2, C.dark); };
  const chair = (x, y, yaw, c = C.wood) => { box(x, y, 7, 9, 9, 1.5, c, yaw); box(x + Math.sin(yaw) * 4.5, y - Math.cos(yaw) * 4.5, 11, 9, 1.5, 10, c, yaw); box(x, y, 3.5, 1.5, 1.5, 7, C.dark, yaw); };
  const sofa = (x, y, w, c = C.cloth) => { box(x, y + 1, 4, w, 14, 8, c); box(x, y - 6, 10, w, 4, 12, c); for (const s of [-1, 1]) box(x + s * (w / 2 - 2), y + 1, 7, 4, 14, 14, c); };
  const bed = (x, y, w, d, c = C.cloth) => { box(x, y, 4, w, d, 8, C.wood); box(x, y + 2, 9, w - 4, d - 8, 3, C.white); box(x, y - d / 2 + 5, 10.5, w - 8, 7, 2, C.white); box(x, y + 5, 10.5, w - 4, d - 20, 1.2, c); };
  const counter = (x, y, w, d, h = 9, c = C.steel) => { box(x, y, h / 2, w, d, h, c); box(x, y, h + 0.6, w + 1, d + 1, 1.2, C.wood); };
  const plant = (x, y, s = 1) => { box(x, y, 4 * s, 6 * s, 6 * s, 8 * s, C.pot); ball(x, y, 12 * s, 6 * s, 6 * s, 7 * s, C.leaf); ball(x + 3 * s, y - 2 * s, 16 * s, 4 * s, 4 * s, 5 * s, C.green); };
  let slots;
  if (T === 'home') {
    const has = key => items.includes(key);
    const sleeperCount = (ps || []).filter(p => /睡/.test(p?.action || '')).length;
    const needBeds = Math.max(2, minBeds || 0, sleeperCount);
    const bedCols = ['#8baebd', '#c98a7a', '#8aa88b', '#b89f6d', '#9e91ba', '#d09b72', '#7da2a8', '#c48f9b'];
    if (needBeds >= 3) {
      // 多人合住/大家庭自适应无重叠床位布局（最多支持 8+ 独立床位，绝不出现无床站着睡/躺地板）
      box(0, 0, .05, 130, 86, .12, '#e1c8a3');
      slots = [];
      const cols = 4, xs = [-49, -16, 17, 50], ys = [-24, 24];
      for (let i = 0; i < Math.min(8, needBeds); i++) {
        const bx0 = xs[i % cols], by0 = ys[Math.floor(i / cols)];
        bed(bx0, by0, 22, 32, bedCols[i % bedCols.length]);
        slots.push(S(bx0, by0 + 2, 0, 'sleep'));
      }
      slots.push(S(-33, 0, 0, 'open'), S(0, 0, 0, 'open'), S(33, 0, 0, 'open'), S(-56, 0, 0, 'open'));
    } else {
      box(-28, -24, 6, 2, 39, 12, C.wall);
      box(-50, -1, 6, 34, 2, 12, C.wall);
      box(28, -25, 6, 2, 38, 12, C.wall);
      box(32, 3, .05, 68, 70, .12, '#e1c8a3');
      bed(-50, -25, 24, 34, '#8baebd');
      bed(40, 20, 22, 34, '#c98a7a');
      slots = [S(-50, -23, 0, 'sleep'), S(40, 22, 0, 'sleep'), S(-48, 37, 0, 'open'), S(-20, 37, 0, 'open'),
        S(8, 37, 0, 'open'), S(36, 37, 0, 'open'), S(54, 19, 0, 'open'), S(35, -16, PI / 2, 'work')];
    }
    if (needBeds < 3) {
      if (has('wardrobe')) box(-33.5, -26, 13, 7, 22, 26, C.wood);
      if (has('rug')) box(-34, 18, .22, 52, 31, .4, C.rug);
      if (has('sofa')) {
        sofa(-38, 13, 32);
        slots.push(S(-44, 14, 0, has('tv') ? 'tv' : 'sofa'), S(-32, 14, 0, has('tv') ? 'tv' : 'sofa'));
      } else if (has('tv')) slots.push(S(-38, 13, 0, 'tv-floor'));
      if (has('tv')) {
        box(-38, 29, 3, 24, 7, 6, C.wood);
        box(-38, 29, 12, 20, 1.6, 11, C.ink);
        box(-38, 28, 12, 18, .45, 9, '#57909e');
      }
      if (has('table')) {
        table(9, -16, 22, 15, 12);
        chair(9, -30, 0); chair(9, -2, PI);
        slots.push(S(9, -30, 0, 'chair'), S(9, -2, PI, 'chair'));
      }
      if (has('desk')) {
        table(-10, -35, 24, 11, 12); chair(-10, -23, PI);
        slots.push(S(-10, -23, PI, 'desk'));
      }
      if (has('bookshelf')) {
        box(-12, -41, 11, 22, 6, 22, C.wood);
        for (const z of [7, 15]) for (const x of [-19, -14, -9, -4]) box(x, -37.5, z, 3, 3, 5, x % 2 ? C.blue : C.cloth);
      }
      if (has('stove')) { counter(53, -23, 18, 20); box(53, -23, 10.4, 13, 12, 1, C.ink); }
      if (has('fridge')) { box(59, -39, 13, 13, 11, 26, C.white); box(55, -33, 13, 1, 1, 7, C.steel); }
      if (has('washer')) { box(59, 33, 6, 12, 14, 12, C.white); ball(59, 25.8, 6, 4.5, .5, 4.5, C.glass); }
      if (has('lamp')) { box(-58, 9, 10, 1, 1, 20, C.steel); ball(-58, 9, 21, 4.5, 4.5, 3.5, C.paper); }
      if (has('plant')) plant(62, 10);
      if (has('piano')) { box(19, 16, 7, 19, 8, 14, C.ink); box(19, 20, 9, 17, 5, 1, C.white); }
    } else if (has('rug')) {
      box(0, 0, .22, 92, 14, .4, C.rug);
    }
  } else if (T === 'hospital') {
    bed(-40, -22, 24, 34, '#9fc6d8'); bed(8, -22, 24, 34, '#9fc6d8');
    counter(50, -32, 22, 16, 9, C.white); box(50, -32, 10.8, 10, 8, 1.4, C.blue);
    table(48, 30, 24, 10, 12, C.white); box(48, 30, 13.2, 8, 4, 2, C.ink); chair(29, 30, PI / 2, C.steel);
    sofa(-44, 26, 30, C.blue); box(-44, 26, 0.2, 42, 22, 0.4, C.rug); plant(-62, 40, 0.8); plant(59, 8, 0.8);
    slots = [
      S(-40, -18, 0, 'sleep'), S(8, -18, 0, 'sleep'), S(31, -32, PI / 2, 'work'), S(48, 18, 0, 'work'),
      S(-50, 27, 0, 'sofa'), S(-38, 27, 0, 'sofa'), S(29, 30, PI / 2, 'chair'), S(-20, 12, 0, 'open'),
      S(-14, 39, 0, 'open'), S(12, 39, 0, 'open'),
    ];
  } else if (T === 'school') {
    table(0, -12, 36, 12, 13); box(0, -12, 14.2, 8, 5, 2, C.ink);
    for (const x of [-40, 0, 40]) for (const y of [6, 28]) { table(x, y, 22, 12, 11); box(x, y, 12.2, 6, 4, 1, C.white); chair(x, y + 9.5, PI); }
    box(59, -22, 10, 14, 38, 20, C.wood);
    for (const z of [5, 10, 15]) for (const y of [-34, -22, -10]) box(51.4, y, z, 1.4, 6, 4, z === 5 ? C.cloth : z === 10 ? C.gold : C.blue);
    plant(-62, 40); plant(62, 40);
    slots = [
      S(0, -24, 0, 'work'), S(44, -12, PI / 2, 'read'), S(-40, 15.5, PI, 'desk'), S(0, 15.5, PI, 'desk'),
      S(40, 15.5, PI, 'desk'), S(-40, 37.5, PI, 'desk'), S(0, 37.5, PI, 'desk'), S(40, 37.5, PI, 'desk'),
      S(-60, 14, 0, 'open'), S(60, 14, 0, 'open'),
    ];
  } else if (T === 'diner' || T === 'cafe') {
    const acc = T === 'cafe' ? '#7a9a6a' : '#b5533f';
    counter(52, -22, 20, 36, 10); box(52, -34, 11.2, 10, 10, 2, T === 'cafe' ? C.ink : C.gold); box(52, -10, 11.2, 12, 8, 2, C.white);
    box(0, 12, 0.2, 42, 32, 0.4, acc); table(-38, -20, 24, 18, 13); table(0, 12, 24, 18, 13);
    chair(-38, -35, 0); chair(-38, -5, PI); chair(-56, -20, PI / 2); chair(-20, -20, -PI / 2);
    chair(0, -3, 0); chair(0, 27, PI); chair(-18, 12, PI / 2); chair(18, 12, -PI / 2);
    sofa(46, 26, 30, acc); plant(-62, 38);
    slots = [
      S(-38, -35, 0, 'chair'), S(-38, -5, PI, 'chair'), S(-56, -20, PI / 2, 'chair'), S(-20, -20, -PI / 2, 'chair'),
      S(0, -3, 0, 'chair'), S(0, 27, PI, 'chair'), S(-18, 12, PI / 2, 'chair'), S(18, 12, -PI / 2, 'chair'),
      S(34, -30, PI / 2, 'work'), S(34, -14, PI / 2, 'work'), S(40, 27, 0, 'sofa'), S(52, 27, 0, 'sofa'),
      S(-42, 36, 0, 'open'), S(20, 38, 0, 'open'),
    ];
  } else if (T === 'library' || b.id === 44) {
    // 图书馆内部：北墙/东墙通顶实木书架（满排彩书）+ 长条静读桌与台灯 + 借阅台 + 舒适地毯（与右侧 2D 布局一致）
    for (const sx of [-42, 0, 42]) {
      box(sx, -34, 15, 28, 10, 30, '#6e472c');
      for (const z of [7, 15, 23]) {
        for (let k = -9; k <= 9; k += 4.5) {
          box(sx + k, -28.6, z, 3.4, 1.4, 5.2, ['#c4514b', '#4d7ea8', '#689f68', '#d9a441', '#8d649e'][Math.abs(Math.round(k + z)) % 5]);
        }
      }
    }
    // 借阅台
    counter(46, 12, 22, 34, 10, '#8a5c3c'); box(46, 6, 11.4, 8, 6, 2.2, C.ink);
    // 中央静读长桌与地毯
    box(-10, 6, 0.25, 68, 42, 0.4, C.rug);
    table(-10, 6, 48, 18, 12, C.wood);
    for (const dx of [-24, 4]) { box(dx, 6, 14.5, 4.2, 4.2, 3.8, '#f0d98c'); }
    for (const dx of [-24, -10, 4]) { chair(dx, -7, 0, C.wood); chair(dx, 19, PI, C.wood); }
    plant(-60, 36);
    slots = [S(-24, -7, 0, 'read'), S(-10, -7, 0, 'read'), S(4, -7, 0, 'read'), S(-24, 19, PI, 'read'), S(4, 19, PI, 'read'), S(34, 12, PI / 2, 'work')];
  } else if (T === 'gym' || b.id === 46) {
    // 健身房内部：跑步机排、深蹲杠铃架、哑铃架、瑜伽垫与镜面墙（告别桌子沙发！）
    box(0, -43.2, 18, 96, 1.0, 22, '#9ec4d4'); // 镜面墙
    for (const tx of [-44, -18, 8]) {
      box(tx, -24, 3, 18, 28, 6, '#363d42');
      box(tx, -10, 11, 16, 4, 16, '#4c565e');
      box(tx, -10, 18, 12, 3, 4, '#242b30');
    }
    // 深蹲杠铃架
    box(46, -24, 14, 24, 16, 28, '#4a555e');
    box(46, -24, 18, 28, 2.0, 2.0, '#cfd6dc');
    for (const sx of [32, 60]) box(sx, -24, 18, 2.8, 8.2, 8.2, '#222629');
    // 哑铃架与瑜伽垫
    box(46, 18, 5, 28, 10, 10, '#3a4248');
    for (const [mx, mc] of [[-42, '#5a9e8c'], [-14, '#d97a6b'], [14, '#6b8cd9']]) {
      box(mx, 22, 0.35, 16, 30, 0.7, mc);
    }
    slots = [S(-44, -22, 0, 'run'), S(-18, -22, 0, 'run'), S(8, -22, 0, 'run'), S(-42, 22, 0, 'yoga'), S(-14, 22, 0, 'yoga'), S(46, -12, PI, 'work')];
  } else if (T === 'inn' || b.id === 47) {
    // 松风酒店多层/多房间隔断布局：大堂前台 + 中央走廊 + 4 间独立隔断客房（201–204，含床、电视、茶几、卫生间）
    // 中央横向走廊隔墙与门洞
    box(-44, 0, 11, 46, 1.4, 22, C.wall);
    box(44, 0, 11, 46, 1.4, 22, C.wall);
    box(0, -24, 11, 1.6, 42, 22, C.wall);
    box(0, 24, 11, 1.6, 42, 22, C.wall);
    // 4 间独立客房家具：床、电视机柜、床头柜、小茶几
    const roomBeds = [[-40, -26], [40, -26], [-40, 24], [40, 24]];
    for (const [rx, ry] of roomBeds) {
      box(rx, ry, 3.2, 28, 22, 6.4, '#e9e2d4');
      box(rx, ry - 7, 5.2, 26, 7, 2.6, '#d98c84');
      box(rx - 18, ry, 4, 8, 12, 8, C.wood); // 床头柜
      box(rx + 18, ry + 6, 6, 4, 16, 12, '#2d3338'); // 电视机
    }
    // 一层前台登记台（居中靠近入口）
    counter(0, 38, 26, 10, 9, '#7a5236');
    box(0, 38, 10.6, 10, 5, 2, C.ink);
    slots = [
      S(-40, -22, 0, 'sleep'), S(-28, -22, 0, 'sit'),
      S(40, -22, 0, 'sleep'), S(28, -22, 0, 'sit'),
      S(-40, 24, PI, 'sleep'), S(-28, 24, PI, 'sit'),
      S(40, 24, PI, 'sleep'), S(28, 24, PI, 'sit'),
      S(0, 28, 0, 'work'),
    ];
  } else if (T === 'police') {
    // 警局内部：接警台、证物档案柜与隔离留置栅栏
    counter(-36, -24, 38, 12, 10, C.blue); box(-36, -24, 11.4, 10, 6, 2.2, C.ink);
    box(38, -24, 12, 40, 26, 24, '#cbd2d6');
    for (let u = 22; u <= 54; u += 6) box(u, -10.6, 12, 1.0, 1.0, 22, '#3a454f');
    table(-10, 16, 36, 16, 13, C.wood); chair(-10, 2, 0, C.steel); chair(-10, 30, PI, C.steel);
    box(-58, 10, 10, 10, 30, 20, C.steel);
    slots = [S(-36, -34, 0, 'work'), S(-10, 2, 0, 'work'), S(-10, 30, PI, 'chair'), S(38, -24, PI, 'sit'), S(-40, 34, 0, 'open'), S(26, 34, 0, 'open')];
  } else if (T === 'factory') {
    const nm = String(b.name || '');
    if (b.blueprint || /娱乐|影院|游乐|夜市|KTV|商业街|商城|大厦|公司|科技|电子|信息|中心|售楼|车行|4S|花|茶|甜品|奶茶|书店|琴行|画廊|猫咖/.test(nm)) {
      // 通用 JSON 蓝图 3D 渲染器：与右侧 2D 详情图（blueprint.mjs）100% 同源！
      const bp = generateBlueprint(b);
      for (const it of bp?.items || []) {
        const hz = (it.h || 10) / 2;
        box(it.x, it.y, hz, it.w, it.d, it.h || 10, it.color || '#9c7d5e');
        if (it.type === 'bed') box(it.x, it.y - it.d * 0.25, hz + 2.2, it.w * 0.9, it.d * 0.35, 2.5, '#f2ece1');
        else if (it.type === 'arcade') box(it.x, it.y + it.d * 0.52, hz + 3, it.w * 0.72, 0.8, 7, '#a8e6ff');
        else if (it.type === 'billiard') box(it.x, it.y, (it.h || 12) + 0.5, it.w * 0.85, it.d * 0.8, 1, '#58a877');
        else if (it.type === 'counter') box(it.x, it.y, (it.h || 10) + 1.2, Math.min(10, it.w * 0.35), Math.min(6, it.d * 0.5), 2, C.ink);
      }
      slots = [S(-42, 16, 0, 'work'), S(0, 18, PI, 'sit'), S(38, 16, 0, 'open'), S(-20, -10, 0, 'open'), S(22, -10, 0, 'open')];
    } else {
      // 工厂/饲料厂内部：双传送带、原料货箱、控制台与成品堆垛
      for (const sy of [-20, 14]) {
        box(-10, sy, 5, 76, 12, 10, '#5a6369');
        box(-10, sy, 10.6, 72, 10, 1.2, '#3d454a');
        for (const bx0 of [-32, -8, 16]) box(bx0, sy, 13.5, 10, 8, 5, '#c49354');
      }
      counter(48, -4, 18, 42, 11, C.steel); box(48, -14, 12.6, 9, 8, 2.4, C.blue);
      for (let i = 0; i < 3; i++) box(-54, -20 + i * 16, 6, 12, 12, 12, i % 2 ? '#b88848' : '#7b9c6e');
      slots = [S(32, -16, PI / 2, 'work'), S(32, 12, PI / 2, 'work'), S(-18, -4, 0, 'open'), S(10, -4, 0, 'open'), S(-28, 34, 0, 'open'), S(16, 34, 0, 'open')];
    }
  } else if (T === 'market') {
    for (const sy of [-26, -2, 22]) { box(-28, sy, 8, 44, 10, 16, C.steel); [-42, -28, -14].forEach((sx, j) => box(sx, sy, 17, 10, 8, 2, [C.cloth, C.gold, C.leaf][j])); }
    box(58, -10, 10, 14, 40, 20, C.white); box(50.4, -10, 10, 1.2, 32, 15, C.glass);
    counter(44, 28, 28, 12, 10); box(44, 28, 11.2, 8, 6, 2, C.ink);
    box(18, 12, 5, 16, 14, 10, C.wood);
    for (const [fx, fy, fc] of [[13, 9, C.red], [18, 13, C.gold], [23, 10, C.leaf]]) ball(fx, fy, 12.5, 2.4, 2.4, 2.4, fc);
    plant(-62, 40);
    slots = [
      S(-44, -14, PI, 'open'), S(-28, -14, PI, 'open'), S(-12, -14, PI, 'open'), S(-44, 10, 0, 'open'),
      S(-28, 10, 0, 'open'), S(-12, 10, 0, 'open'), S(44, 15, 0, 'work'), S(43, -10, PI / 2, 'work'),
      S(44, 41, PI, 'open'),
    ];
  } else {
    table(-38, -18, 30, 14, 13); table(0, -16, 30, 14, 13); table(38, -18, 30, 14, 13);
    for (const [dx, dy] of [[-38, -18], [0, -16], [38, -18]]) { box(dx, dy - 2, 15.2, 8, 2, 4, C.ink); box(dx, dy + 3, 14.2, 6, 2, 0.8, C.white); }
    chair(-38, -31, 0); chair(0, -29, 0); chair(38, -31, 0); chair(-38, -4, PI); chair(0, -2, PI); chair(38, -4, PI);
    table(0, 24, 40, 16, 13); chair(0, 10, 0); chair(0, 38, PI);
    sofa(-46, 27, 32); box(-46, 27, 0.2, 44, 24, 0.4, C.rug);
    box(60, 4, 10, 12, 24, 20, C.steel); plant(62, 40);
    slots = [
      S(-38, -31, 0, 'work'), S(0, -29, 0, 'work'), S(38, -31, 0, 'work'), S(47, 10, PI / 2, 'work'),
      S(-38, -4, PI, 'chair'), S(0, -2, PI, 'chair'), S(38, -4, PI, 'chair'), S(0, 10, 0, 'chair'),
      S(0, 38, PI, 'chair'), S(-52, 28, 0, 'sofa'), S(-40, 28, 0, 'sofa'), S(-22, 40, 0, 'open'),
      S(24, 40, 0, 'open'),
    ];
  }
  return arrange(ps, slots, bx, by);
}


export function drawRoomPreview(c, b, people, items, drawPerson, W = 280, H = 186) {
  const scale = Math.min(W / 165, H / 110);
  const project = (x, y, z) => [W / 2 + (x + y * .22) * scale, H * .63 + (y * .64 - z) * scale];
  const layers = [];
  const face = (pts, color, shade) => {
    c.beginPath();
    pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.closePath(); c.fillStyle = color; c.fill();
    if (shade) { c.fillStyle = shade; c.fill(); }
  };
  const pen = {
    box(x, y, z, w, d, h, color, yaw = 0) {
      const corners = [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
        .map(([dx, dy]) => [x + dx*Math.cos(yaw) - dy*Math.sin(yaw), y + dx*Math.sin(yaw) + dy*Math.cos(yaw)]);
      const bottom = corners.map(([x0,y0]) => project(x0,y0,z-h/2));
      const top = corners.map(([x0,y0]) => project(x0,y0,z+h/2));
      layers.push({ depth: z < .8 ? -100 + z : y + d/2 + z*.06, draw() {
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if ((top[j][0] - top[i][0]) < 0) face([bottom[i], bottom[j], top[j], top[i]], color, i % 2 ? '#271b1626' : '#271b1644');
        }
        face(top, color);
      } });
    },
    ball(x, y, z, rx, ry, rz, color) {
      const [sx, sy] = project(x, y, z);
      layers.push({ depth: y + ry + z*.06, draw() {
        c.beginPath(); c.ellipse(sx, sy, rx*scale, Math.hypot(ry*.64,rz)*scale, 0, 0, Math.PI*2);
        c.fillStyle = color; c.fill();
      } });
    },
  };
  const seats = roomScene(pen, { ...b, x: 0, y: 0 }, people, items);
  const hits = seats.map((seat, i) => {
    const [x, y] = project(seat.x, seat.y, seat.z);
    const p = people[i];
    layers.push({ depth: seat.y + 5, draw: () => drawPerson(p, seat, x, y, scale) });
    return { x, y: y-(seat.pose === 'sleep' ? 5 : 12)*scale/1.7, p };
  });
  c.fillStyle = '#e5e9e1'; c.fillRect(0, 0, W, H);
  for (const layer of layers.sort((a,b) => a.depth-b.depth)) layer.draw();
  return hits;
}
