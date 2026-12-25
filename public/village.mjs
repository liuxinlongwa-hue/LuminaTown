const palette = {
  grass: '#879870', shadow: '#6b7b5d', stone: '#c7bca6',
  trim: '#eee0c7', wood: '#785943', soil: '#765747',
  glass: '#77939a', lit: '#ffc77f', leaf: '#627e4c', tip: '#8a9f62',
};
const skipped = new Set([4, 5, 7, 10, 11, 43, 48]);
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
    const type = kind >= 3 ? factory : landmarks[id] ?? ((id >= 12 && id <= 41) || (kind >= 0 && kind <= 2) ? home : undefined);
    if (!type) continue;
    const [style, wall, accent] = type === home && /桂花/.test(`${b.district ?? ''} ${b.name ?? ''}`) ? flats : type;
    const glass = night ? palette.lit : palette.glass;
    const box = (u, v, z, w, d, h, color) => pen.box(x + u, y + v, z, w, d, h, color);
    const ball = (u, v, z, rx, ry, rz, color) => pen.ball(x + u, y + v, z, rx, ry, rz, color);
    const rod = (a, c, r, color) => pen.rod(x + a[0], y + a[1], a[2], x + c[0], y + c[1], c[2], r, color);
    const tri = (a, c, d, color) => pen.tri(...[a, c, d].map(([u, v, z]) => [x + u, y + v, z]), color);
    const quad = (a, c, d, e, color) => {
      tri(a, c, d, color);
      tri(a, d, e, color);
    };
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
        box(0, 24.55, 23, 10, 0.85, 2.3, accent);
        box(0, 24.58, 23, 2.3, 0.9, 10, accent);
        break;
      case 'school':
        box(0, 18, height + 2.3, 12, 11, 4.5, wall);
        rod([0, 18, 33], [0, 18, 44], 0.42, palette.wood);
        tri([0, 18, 44], [0, 18, 39], [8, 18, 42], accent);
        break;
      case 'factory':
        for (const u of [15, 25]) {
          rod([u, -11, 29], [u, -11, 49], 2.7, '#846759');
          rod([u, -11, 48], [u, -11, 50], 3.1, accent);
        }
        box(-16, -5, 32, 21, 13, 5, '#bbab91');
        break;
      case 'bank':
      case 'civic':
        tri([-18, 24.9, 21], [0, 24.9, 28], [18, 24.9, 21], palette.stone);
        for (const u of [-15, -8, 8, 15]) box(u, 24.9, 11.5, 2, 1.6, 19, palette.trim);
        break;
      case 'police':
        box(0, 23.5, 31.5, 10, 2.5, 2.2, '#456581');
        box(0, 24.81, 31.5, 4, 0.2, 1.6, '#bfd6df');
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
