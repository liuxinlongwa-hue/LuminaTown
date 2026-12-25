const palette = {
  grass: '#879870', shadow: '#6b7b5d', stone: '#c7bca6',
  trim: '#eee0c7', wood: '#785943', soil: '#765747',
  glass: '#77939a', lit: '#ffc77f', leaf: '#627e4c', tip: '#8a9f62',
};
const skipped = new Set([7]);
const home = ['home', '#e6c5a4', '#a95d46'];
const flats = ['flats', '#dcc5a9', '#7b7569'];
const factory = ['factory', '#a59e8d', '#666e68'];

const landmarks = {
  0: ['market', '#e9d9ae', '#6b815d'], 1: ['clinic', '#ebdfcb', '#a95c56'],
  2: ['school', '#dfb98b', '#98614d'], 3: ['restaurant', '#d8ab87', '#9e5443'],
  6: factory, 8: ['bank', '#d0c2aa', '#76796e'],
  9: ['police', '#c1c8c1', '#596d7a'], 42: ['bar', '#ae8779', '#694c55'],
  44: ['library', '#c9a18a', '#786453'], 45: ['cafe', '#dbc0a5', '#668277'],
  46: ['gym', '#c3bba8', '#566c68'], 47: ['inn', '#ddbb98', '#9c6c55'],
  49: ['pet', '#dfc6ad', '#81718d'], 50: ['school', '#e2c59d', '#92614e'], 51: ['school', '#e2c59d', '#92614e'],
  52: ['school', '#e2c59d', '#92614e'], 53: ['civic', '#e7d9bd', '#777e6d'], 54: ['civic', '#e7d9bd', '#777e6d'],
};

export function village(pen, B, night) {
  for (const b of B) {
    if (skipped.has(b.id) || b.kind === -1) continue;
    const { x, y, id, kind } = b;
    const box = (u, v, z, w, d, h, color) => pen.box(x + u, y + v, z, w, d, h, color);
    const ball = (u, v, z, rx, ry, rz, color) => pen.ball(x + u, y + v, z, rx, ry, rz, color);
    const rod = (a, c, r, color) => pen.rod(x + a[0], y + a[1], a[2], x + c[0], y + c[1], c[2], r, color);
    const tri = (a, c, d, color) => pen.tri(...[a, c, d].map(([u, v, z]) => [x + u, y + v, z]), color);
    const quad = (a, c, d, e, color) => { tri(a, c, d, color); tri(a, d, e, color); };
    const tree3D = (u, v, s = 1, pine = false) => {
      if (pine) {
        rod([u, v, 0.2], [u, v, 10 * s], 1.3 * s, '#6c4d35');
        for (let j = 0; j < 3; j++) {
          const z0 = (8 + j * 8.5) * s, r = (10 - j * 2.2) * s;
          ball(u, v, z0 + 3 * s, r, r, 4.2 * s, j === 2 ? '#4d8a55' : j === 1 ? '#367149' : '#26573f');
        }
      } else {
        rod([u, v, 0.2], [u, v, 11 * s], 1.25 * s, palette.wood);
        ball(u, v, 15 * s, 7.2 * s, 6.8 * s, 7.2 * s, '#456f3b');
        ball(u - 3 * s, v + 2 * s, 18.5 * s, 4.8 * s, 4.4 * s, 4.8 * s, '#6b944f');
        ball(u + 3 * s, v - 2 * s, 19.5 * s, 4.2 * s, 3.9 * s, 4.2 * s, palette.tip);
      }
    };
    if (id === 11) {
      // 3D 广场石砖、喷泉底座与四周木长椅（动态水柱在 map.mjs 逐帧渲染）
      ball(0, 0, 0.2, 62, 46, 0.2, '#e8d09a');
      ball(0, 0, 0.9, 28, 22, 1.4, '#d9d3c3');
      ball(0, 0, 2.0, 24, 18.5, 1.2, '#4ab9cc');
      rod([0, 0, 2.0], [0, 0, 14], 2.8, '#c7c2b3');
      ball(0, 0, 14, 11, 10, 1.8, '#e3dfd3');
      ball(0, 0, 15.2, 8.8, 7.8, 0.9, '#57c8d6');
      for (const s of [-1, 1]) {
        box(s * 44, 14, 3.2, 18, 5, 1.2, '#9a643b');
        box(s * 44, 16, 6.5, 18, 1.2, 5.2, '#7d4f2c');
        for (const k of [-6, 6]) box(s * 44 + k, 14, 1.6, 1.6, 4.4, 3.2, '#4a3d33');
      }
      continue;
    }
    if (id === 43) {
      // 3D 森林：多层立体松树与阔叶树 + 指示牌
      ball(0, 0, 0.15, 78, 54, 0.2, '#739a50');
      const spots = [[-52,-32,1.1,true],[-28,-38,.95,false],[4,-34,1.05,true],[36,-32,.9,false],[56,-14,1.1,true],[-54,-4,1.0,false],[-24,-10,1.08,true],[26,-8,1.0,true],[52,18,.95,false],[-46,24,1.0,true],[-14,26,.85,false],[22,26,.9,true]];
      for (const [u, v, s, p] of spots) tree3D(u, v, s, p);
      box(-4, 16, 6, 2.2, 2.2, 12, '#70492e');
      box(-4, 16, 11.5, 18, 2.4, 6.5, '#9d683b');
      continue;
    }
    if (id === 10) {
      // 3D 墓园：石墙、铁艺门柱与四周立体柏树
      box(0, -4, 0.2, 138, 82, 0.3, '#889c5f');
      box(0, -4, 0.45, 12, 74, 0.25, '#c7c197');
      box(0, -4, 0.45, 108, 9, 0.25, '#c7c197');
      for (const sx of [-1, 1]) {
        box(sx * 16, 20, 10, 6.5, 6.5, 20, '#626b64');
        box(sx * 16, 20, 21, 8.5, 8.5, 2.5, '#cfd0be');
        tree3D(sx * 60, -24, 1.05, true);
        tree3D(sx * 60, 16, 0.9, true);
        box(sx * 38, 28, 4.5, 38, 1.4, 9, '#3e4742');
      }
      box(0, 20, 21, 36, 2.8, 3.2, '#4e5650');
      continue;
    }
    if (id === 4 || id === 5) {
      // 3D 农场：立体田垄、作物丛与木栅栏
      box(0, 0, 0.3, 104, 58, 0.6, '#7a5233');
      for (let j = -2; j <= 2; j++) {
        box(0, j * 10, 1.2, 96, 6.5, 1.4, '#5a3a22');
        for (let i = -4; i <= 4; i++) ball(i * 10, j * 10, 3.2, 3.2, 2.6, 2.4, id === 4 ? '#6da847' : '#e6bd4f');
      }
      for (const s of [-1, 1]) { box(s * 34, 29, 3.5, 34, 1.4, 7, '#a86e3c'); }
      continue;
    }
    if (id === 48) {
      // 3D 早市摊位群：遮阳棚、木台与果蔬筐
      for (const u of [-34, 0, 34]) {
        box(u, 4, 4.5, 26, 16, 9, '#9f6a3c');
        for (const sx of [-11, 11]) rod([u + sx, -2, 0.5], [u + sx, -2, 21], 0.9, '#6e492e');
        for (const sx of [-11, 11]) rod([u + sx, 11, 0.5], [u + sx, 11, 18], 0.9, '#6e492e');
        box(u, 4.5, 19.5, 29, 19, 1.6, u < 0 ? '#d9693d' : u > 0 ? '#5c8f58' : '#e6ae44');
        for (const fx of [-7, 0, 7]) ball(u + fx, 4, 10.6, 2.4, 2.4, 2.0, fx < 0 ? '#e35542' : fx > 0 ? '#6bb04a' : '#f7d24b');
      }
      continue;
    }
    const type = kind >= 3 ? factory : landmarks[id] ?? ((id >= 12 && id <= 41) || (kind >= 0 && kind <= 2) ? home : undefined);
    if (!type) continue;
    const [style, wall, accent] = type === home && /桂花/.test(`${b.district ?? ''} ${b.name ?? ''}`) ? flats : type;
    const glass = night ? palette.lit : palette.glass;
    const window = (u, z, w, h, v = 24.16, rot = 0) => {
      if (rot === 0) {
        box(u, v, z, w + 2.2, 0.75, h + 2.2, palette.trim);
        box(u, v + 0.38, z, w, 0.25, h, glass);
        // 十字窗格与窗台，近景 3D 视角更有立体感
        box(u, v + 0.56, z, 0.65, 0.25, h, palette.trim);
        box(u, v + 0.56, z, w, 0.25, 0.65, palette.trim);
        box(u, v + 0.65, z - h / 2 - 1.1, w + 3.4, 1.8, 0.9, palette.stone);
      } else {
        box(u, v, z, 0.75, w + 2.2, h + 2.2, palette.trim);
        box(u + rot * 0.38, v, z, 0.25, w, h, glass);
        box(u + rot * 0.56, v, z, 0.25, 0.65, h, palette.trim);
        box(u + rot * 0.56, v, z, 0.25, w, 0.65, palette.trim);
        box(u + rot * 0.65, v, z - h / 2 - 1.1, 1.8, w + 3.4, 0.9, palette.stone);
      }
    };
    const lushTree = (u, v, s = 1, side = 1) => {
      box(u + 1.2, v - 1.2, 0.19, 16 * s, 18 * s, 0.1, palette.shadow);
      // 树根底座与分叉树干
      box(u, v, 1.2 * s, 3.6 * s, 3.6 * s, 2.4 * s, '#5b4230');
      rod([u, v, 0.4], [u + side * 0.6 * s, v, 11 * s], 1.35 * s, palette.wood);
      rod([u + side * 0.3 * s, v, 7.5 * s], [u - 4.2 * s, v + 1.6 * s, 14.5 * s], 0.85 * s, palette.wood);
      rod([u + side * 0.3 * s, v, 8.2 * s], [u + 4.4 * s, v - 1.8 * s, 15.2 * s], 0.85 * s, palette.wood);
      // 多层自然渐变树冠
      ball(u, v, 15.5 * s, 7.4 * s, 6.8 * s, 7.2 * s, '#3f6338');
      ball(u - 4.4 * s, v + 1.4 * s, 15.2 * s, 5.4 * s, 5.0 * s, 5.2 * s, palette.leaf);
      ball(u + 4.4 * s, v - 1.6 * s, 16.0 * s, 5.2 * s, 4.8 * s, 5.0 * s, '#567f47');
      ball(u - 1.5 * s, v - 2.2 * s, 20.0 * s, 5.4 * s, 4.8 * s, 5.2 * s, palette.tip);
      ball(u + 1.6 * s, v + 1.8 * s, 20.8 * s, 4.2 * s, 3.8 * s, 4.2 * s, '#8fb265');
    };

    box(0, 0, 0.06, 108, 62, 0.12, palette.grass);
    box(3, -1, 0.17, 84, 55, 0.1, palette.shadow);
    box(0, 28, 0.26, 15, 6, 0.12, palette.stone);
    box(0, 25.1, 0.8, 14, 2.6, 1.2, palette.stone);
    // 门前小雨棚与壁灯（夜晚发暖光）
    box(0, 26.8, 18.2, 14.5, 4.4, 1.1, accent);
    box(7.2, 24.75, 13.5, 1.1, 1.1, 1.8, night ? '#ffd480' : '#6c665b');
    for (const side of [-1, 1]) {
      const u = side * 45;
      lushTree(u, -15, 1.0, side);
      ball(u, 13, 3.2, 6.2, 5.2, 3.2, '#496e40');
      ball(u - side * 2, 12, 4.4, 3.8, 3.4, 2.2, palette.tip);
    }

    const height = style === 'flats' ? 59 : style === 'home' ? 23 : 29;
    const half = style === 'home' ? 27 : style === 'factory' ? 36 : 33;
    box(0, 1, height / 2, half * 2, 46, height, wall);
    box(0, 1, 1.2, half * 2 + 0.5, 46.5, 2.4, palette.stone);
    // 四角装饰柱与屋檐腰线，让建筑从侧面和背面看也极具立体感。
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      box(sx * (half - 0.6), 1 + sy * 22.6, height / 2, 2.2, 2.2, height, palette.trim);
    }
    box(0, 24.15, height - 2, half * 2, 0.65, 1.4, palette.trim);
    box(0, -22.15, height - 2, half * 2, 0.65, 1.4, palette.trim);
    box(0, 24.52, 9.4, 10.5, 0.96, 16, accent);
    box(3, 25.05, 8.5, 0.75, 0.5, 1.8, palette.trim);
    const floors = style === 'flats' ? 3 : 1;
    for (let floor = 0; floor < floors; floor++) {
      const z = 12 + floor * 17;
      for (const u of [-half * 0.61, half * 0.61]) {
        window(u, z, style === 'home' ? 10 : 17, 11, 24.16, 0);
        // 背面同样开窗，3D 第一人称绕行/回望不再是光秃秃的白墙。
        window(u, z, style === 'home' ? 9 : 14, 10, -22.5, 0);
      }
      // 左右侧墙也开窗
      window(-half - 0.16, z, 11, 9, 1, -1);
      window(half + 0.16, z, 11, 9, 1, 1);
      if (floor > 0) {
        window(0, z, 10, 11, 24.16, 0);
        for (const u of [-20, 20]) {
          box(u, 25.1, z - 7, 20, 3.4, 1.25, palette.stone);
          box(u, 26.8, z - 3.6, 20, 0.4, 5.2, '#4f5d5e');
        }
      }
    }

    if (style === 'home') {
      const eave = height + 0.5;
      const ridge = eave + 13;
      const a = [-29, -23, eave], c = [29, -23, eave];
      const d = [-29, 25, eave], e = [29, 25, eave];
      const left = [-29, 0, ridge];
      const right = [29, 0, ridge];
      quad(a, c, right, left, '#8b4b3d');
      quad(left, right, e, d, accent);
      tri(a, left, d, wall);
      tri(c, e, right, wall);
      for (const v of [5, 10, 15, 20, 24]) {
        const z = ridge - 13 * v / 25;
        rod([-29, v, z], [29, v, z], 0.23, '#874739');
      }
      quad([-7, 8, ridge - 4], [3, 8, ridge - 4], [3, 17, ridge - 8.68], [-7, 17, ridge - 8.68], glass);
      box(17, -8, 33, 4.8, 4.8, 14, '#975e4c');
      box(17, -8, 40.2, 6, 6, 1.2, '#674f46');
      for (const u of [-24, -12, 12, 24]) {
        box(u, 28, 2.5, 1.25, 1.25, 5, palette.trim);
        box(u, 21, 0.8, 7, 3.5, 1.4, palette.soil);
        ball(u, 21, 2.2, 2.8, 1.5, 1.5, u < 0 ? '#c77970' : '#d9ae60');
      }
      for (const u of [-18, 18]) box(u, 28, 3.4, 12, 0.7, 0.75, palette.trim);
      continue;
    }

    box(0, 1, height + 0.8, half * 2 + 2.4, 48, 1.6, accent);
    box(0, 24.1, height + 2.15, half * 2, 1.5, 1.8, accent);
    if (style === 'flats') {
      box(-16, -8, height + 3.2, 15, 11, 4.5, wall);
      box(-16, -8, height + 5.8, 17, 13, 1, accent);
      continue;
    }
    const awning = ['market', 'restaurant', 'bar', 'cafe', 'inn', 'pet'].includes(style);
    if (awning) {
      box(0, 26, 20, half * 1.55, 4.8, 1.4, accent);
      for (const u of [-20, -10, 0, 10, 20]) box(u, 26, 20.75, 3, 4.8, 0.2, palette.trim);
    }
    switch (style) {
      case 'market':
        box(-21, 26, 1.8, 10, 3, 3.4, palette.wood);
        break;
      case 'clinic':
        // 医院：洁白三层主楼、急救车雨棚与醒目立体红十字
        box(0, 1, height + 1.5, half * 2 + 2, 48, 3, '#f3f7f4');
        box(0, 27.5, 13.5, 30, 8, 2.2, '#e8f0ec');
        for (const s of [-13, 13]) box(s, 30.5, 6.8, 2, 2, 13.6, '#d9e3df');
        box(0, 26, 30, 18, 12, 10, '#f5f8f6');
        box(0, 32.15, 30, 10.5, 0.9, 2.6, '#d63e36');
        box(0, 32.18, 30, 2.6, 0.95, 10.5, '#d63e36');
        box(0, 24.75, 22, 10, 0.7, 2.2, '#d63e36');
        box(0, 24.78, 22, 2.2, 0.75, 10, '#d63e36');
        break;
      case 'school':
        box(0, 18, height + 2.3, 12, 11, 4.5, wall);
        rod([0, 18, 33], [0, 18, 44], 0.42, palette.wood);
        tri([0, 18, 44], [0, 18, 39], [8, 18, 42], accent);
        break;
      case 'factory': {
        // 参数化建筑蓝图引擎：优先按真实名称判断，避免“休闲娱乐城/科技大厦”误建成烘焙厂！
        const nm = String(b.name || '');
        if (/娱乐|影院|游乐|夜市|KTV|商业街|商城/.test(nm)) {
          // 豪华休闲娱乐城 / 综合商业街：金色檐口、双柱门廊、红毯台阶、巨幕霓虹招牌与发光穹顶（无烟囱无粮罐）
          box(0, 1, 24, half * 2 + 8, 50, 48, '#f0e7db');
          box(0, 1, 49.5, half * 2 + 12, 54, 4, '#c99f42');
          box(0, 29, 1.2, 30, 8, 2.4, '#c44545'); // 红毯迎宾台阶
          for (const s of [-18, 18]) {
            rod([s, 27.5, 1.5], [s, 27.5, 22], 1.8, '#f4ebd4');
            ball(s, 27.5, 22.8, 2.4, 2.4, 1.6, '#d9b152');
          }
          box(0, 27.5, 20, half * 1.85, 8, 2.6, '#d94d70');
          for (const u of [-24, -12, 0, 12, 24]) box(u, 27.5, 21.5, 5.5, 8.2, 0.5, night ? '#fff3a1' : '#ffe6b8');
          box(0, 26.2, 35, 42, 1.6, 10, night ? '#ff7ad9' : '#e87fa8');
          box(0, 27.2, 35, 36, 0.6, 4.5, '#fff6cf');
          ball(0, -1, 56, 18, 15, 12, night ? '#59d2e8' : '#4fa8c2');
          rod([0, -1, 66], [0, -1, 74], 0.8, '#d9b152');
          ball(0, -1, 75, 2.2, 2.2, 2.2, night ? '#ffe478' : '#e0ba58');
          for (const s of [-1, 1]) {
            box(s * 26, 2, 54, 13, 13, 9, s < 0 ? '#e0607c' : '#52b08a');
            box(s * 27, 26.8, 13, 12, 0.9, 14, night ? '#ffe48c' : '#8ed0eb');
          }
        } else if (/大厦|公司|科技|电子|信息|中心|售楼|车行|4S/.test(nm)) {
          // 商业大厦 / 科技写字楼 / 售楼部：玻璃幕墙高层塔楼、逐层亮灯与屋顶停机坪/天线
          box(0, 1, 56, 56, 42, 72, '#54738a');
          for (let f = 0; f < 5; f++) {
            const lit = night && ((f + id) % 3 !== 0);
            box(0, 22.3, 30 + f * 13, 50, 0.7, 8.5, lit ? '#ffe099' : '#8dc5e0');
            box(0, -20.3, 30 + f * 13, 50, 0.7, 8.5, lit ? '#ffd480' : '#7cb0cc');
          }
          box(0, 1, 94, 58, 44, 3, '#3c5568');
          box(0, 1, 99, 24, 18, 7, '#455966');
          rod([0, 1, 102], [0, 1, 122], 0.9, '#b9c6ce');
          ball(0, 1, 123, 1.8, 1.8, 1.8, '#ff4d4d');
          box(0, 26, 15, 36, 7.5, 2.2, '#2d516c');
        } else if (/食品|面包|面粉|饮料|乳/.test(nm) || kind === 3) {
          // 食品厂：洁净白绿立面、两个圆筒储粮罐与装卸雨棚
          box(0, 1, height + 1.2, half * 2 + 2, 48, 2.4, '#e9f2ea');
          for (const u of [18, 29]) {
            rod([u, -10, 0.5], [u, -10, 44], 5.6, '#d6e0dc');
            ball(u, -10, 44, 5.6, 5.6, 2.8, '#88a894');
          }
          box(-14, 27, 13, 28, 6.5, 1.8, '#6a9e79');
          box(-14, 24.5, 7, 16, 0.8, 13, '#cfd9d3');
        } else if (/木|家具|锯|建材/.test(nm) || kind === 5) {
          // 木材厂：木构斜棚、露天原木堆与高烟囱
          for (const u of [15]) { rod([u, -11, 29], [u, -11, 50], 2.7, '#846759'); rod([u, -11, 49], [u, -11, 51], 3.1, '#664a3a'); }
          box(0, 1, height + 2.2, half * 2 + 4, 48, 2.4, '#8c5e3a');
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) {
            rod([-30 + c * 4 + r * 2, 26, 2 + r * 3.4], [-14 + c * 4 + r * 2, 26, 2 + r * 3.4], 1.7, '#7c5334');
          }
        } else {
          // 通用/机械工坊：锯齿形工业屋顶、卷帘货门与双烟囱
          for (const u of [15, 25]) {
            rod([u, -11, 29], [u, -11, 49], 2.7, '#846759');
            rod([u, -11, 48], [u, -11, 50], 3.1, accent);
          }
          box(-16, -5, 32, 21, 13, 5, '#bbab91');
          box(-16, 24.5, 7.5, 18, 0.6, 14, '#7d8a91');
          for (const z of [4, 7, 10, 13]) box(-16, 24.9, z, 17, 0.25, 0.45, '#b8c3c9');
        }
        break;
      }
      case 'civic': {
        // 政务大厅 / 监察厅：宏伟台基、多级台阶、古典立柱、山花与穹顶（旗帜在 map.mjs 动态飘动）
        const isGov = id === 53;
        box(0, 2, 2.2, half * 2 + 12, 54, 4.4, '#d9d2c0');
        box(0, 30, 1.4, 34, 8, 2.8, '#e3dccb');
        box(0, 27, 2.8, 30, 4, 2.0, '#eae4d5');
        box(0, 1, height + 3.5, half * 2 + 4, 48, 2.6, isGov ? '#c8a96a' : '#4a5c73');
        for (const s of [-1, 1]) {
          box(s * (half + 4), 1, height * 0.42, 12, 34, height * 0.84, wall);
          box(s * (half + 4), 1, height * 0.85, 14, 36, 2.2, isGov ? '#a84737' : '#3a4c63');
        }
        for (const u of [-22, -13.2, -4.4, 4.4, 13.2, 22]) {
          rod([u, 26.2, 4.2], [u, 26.2, height + 1.5], 1.45, '#f4efe2');
          box(u, 26.2, 4.6, 3.8, 3.8, 1.2, '#d8d0be');
        }
        tri([-27, 26.6, height + 1.8], [0, 26.6, height + 14.5], [27, 26.6, height + 1.8], '#eae2d0');
        if (isGov) {
          ball(0, 2, height + 11, 13, 12, 10, '#d8b464');
          rod([0, 2, height + 20], [0, 2, height + 28], 0.8, '#c99c42');
          rod([-28, 32, 0.2], [-28, 32, 44], 0.65, '#dcd6c8');
          ball(-28, 32, 44.5, 1.2, 1.2, 1.2, '#e2b857');
        } else {
          box(0, 2, height + 6, 18, 14, 6, '#394b63');
          rod([28, 32, 0.2], [28, 32, 40], 0.6, '#cfd4da');
          ball(28, 32, 40.5, 1.1, 1.1, 1.1, '#c8d2de');
        }
        break;
      }
      case 'bank':
        tri([-18, 24.9, 21], [0, 24.9, 28], [18, 24.9, 21], palette.stone);
        for (const u of [-15, -8, 8, 15]) box(u, 24.9, 11.5, 2, 1.6, 19, palette.trim);
        break;
      case 'police':
        // 警察局：蓝白制式涂装、立体警徽盾牌、车库卷帘门与屋顶警灯座
        box(0, 24.4, 7.5, half * 2 + 0.6, 0.6, 15, '#2b4d78');
        box(0, 24.45, 15.6, half * 2 + 0.8, 0.7, 1.6, '#f2f5f8');
        box(0, 26.8, 18.4, 24, 6.2, 1.8, '#2b4d78');
        box(0, 25.0, 23.8, 9.5, 1.1, 8.8, '#1f3a5c');
        ball(0, 25.55, 24.0, 3.0, 0.9, 3.0, '#f2c85b');
        box(0, 14, height + 2.5, 14, 4.2, 2.4, '#243447');
        box(-20, 24.48, 8.5, 16, 0.6, 15, '#d5dde3');
        for (const z of [4, 7, 10, 13]) box(-20, 24.8, z, 15.6, 0.25, 0.45, '#8998a3');
        break;
      case 'library':
        for (const u of [-24, -16, 16, 24]) box(u, 24.7, 12, 0.95, 0.5, 12, accent);
        break;
      case 'gym':
        for (const u of [-22, 22]) box(u, 24.73, 12, 15, 0.45, 1, palette.trim);
        break;
      case 'inn':
        for (const u of [-22, 22]) box(u, 24.7, 23.6, 8, 0.6, 3, glass);
        break;
      case 'pet':
        for (const u of [-3, 0, 3]) ball(u, 24.65, 25, 1.12, 0.45, 1.25, accent);
        ball(0, 24.65, 22.4, 2.2, 0.5, 1.5, accent);
        break;
      case 'bar':
        box(0, 24.65, 23.8, 12, 0.5, 1.2, night ? '#d99082' : accent);
        break;
      case 'cafe':
        rod([24, 22, 0.2], [24, 22, 7], 0.55, palette.wood);
        ball(24, 22, 7.3, 4, 3.2, 0.6, palette.wood);
        break;
      case 'restaurant':
        box(-24, 22, 1.9, 6, 5, 3.5, palette.wood);
        box(24, 22, 1.9, 6, 5, 3.5, palette.wood);
        break;
    }
  }
}
