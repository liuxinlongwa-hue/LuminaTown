const palette = {
  grass: '#9ec07c', shadow: '#7b9868', stone: '#dfd8c8',
  trim: '#f7f1e3', wood: '#87644b', soil: '#80614e',
  glass: '#7ec0cc', lit: '#ffd787', leaf: '#75b060', tip: '#9fd07d',
};
const skipped = new Set([7]);
const home = ['home', '#f4e6cf', '#c96f53'];
const flats = ['flats', '#eee3cf', '#8c867c'];
const factory = ['factory', '#d9d3c5', '#76827c'];

const landmarks = {
  0: ['market', '#f5e7c4', '#6d9468'], 1: ['clinic', '#f7f4ec', '#d16258'],
  2: ['school', '#f0d2a8', '#b86c54'], 3: ['restaurant', '#ecc39f', '#c2614d'],
  6: factory, 8: ['bank', '#e8dfd0', '#7e867c'],
  9: ['police', '#dce4e8', '#527394'], 42: ['bar', '#c49d90', '#7b5563'],
  44: ['library', '#e0bea8', '#8a725d'], 45: ['cafe', '#f0dcc5', '#689184'],
  46: ['gym', '#dcd6c6', '#5e7e7a'], 47: ['inn', '#f0d4b2', '#b57b60'],
  49: ['pet', '#f0dcc7', '#9481a3'], 50: ['school', '#f0d7b2', '#b06d58'], 51: ['school', '#f0d7b2', '#b06d58'],
  52: ['school', '#f0d7b2', '#b06d58'], 53: ['civic', '#f5ebd6', '#868f7c'], 54: ['civic', '#f5ebd6', '#868f7c'],
};

export function village(pen, B, night, season = 0) {
  // 确定性哈希：让每栋建筑的模块化拼装风格稳定不闪烁
  const hashOf = (b, salt = 0) => {
    const s = String(b.id) + ':' + String(b.industryKey || '') + ':' + String(b.name || '') + ':' + salt;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  };
  for (const b of B) {
    if (skipped.has(b.id) || b.kind === -1) continue;
    const { x, y, id, kind, yaw = 0 } = b;
    const scale=[4,5,10,11,43].includes(id)?1:1.42
    const cy = Math.cos(yaw)*scale, sy = Math.sin(yaw)*scale;
    const rotXY = (u, v) => [x + u * cy - v * sy, y + u * sy + v * cy];
    const box = (u, v, z, w, d, h, color) => { const [px, py] = rotXY(u, v); pen.box(px, py, z*scale, w*scale, d*scale, h*scale, color, yaw); };
    const ball = (u, v, z, rx, ry, rz, color) => { const [px, py] = rotXY(u, v); pen.ball(px, py, z*scale, rx*scale, ry*scale, rz*scale, color); };
    const rod = (a, c, r, color) => { const [ax, ay] = rotXY(a[0], a[1]), [cx, cy2] = rotXY(c[0], c[1]); pen.rod(ax, ay, a[2]*scale, cx, cy2, c[2]*scale, r*scale, color); };
    const tri = (a, c, d, color) => pen.tri(...[a, c, d].map(([u, v, z]) => { const [px, py] = rotXY(u, v); return [px, py, z*scale]; }), color);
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
      // 3D 扩大版墓园（位于偏远东北郊）：宽阔石墙、步道、铁艺门柱与四周苍翠柏树林
      box(0, -8, 0.2, 224, 144, 0.3, '#84985a');
      box(0, -8, 0.45, 16, 132, 0.25, '#c7c197');
      box(0, -8, 0.45, 186, 12, 0.25, '#c7c197');
      for (const sx of [-1, 1]) {
        box(sx * 22, 48, 11, 7.5, 7.5, 22, '#626b64');
        box(sx * 22, 48, 23, 9.5, 9.5, 2.8, '#cfd0be');
        tree3D(sx * 96, -54, 1.15, true);
        tree3D(sx * 96, -8, 1.05, true);
        tree3D(sx * 96, 36, 0.98, true);
        tree3D(sx * 54, -64, 1.0, true);
        box(sx * 64, 58, 5, 76, 1.6, 10, '#3e4742');
      }
      box(0, 48, 23, 48, 3.0, 3.6, '#4e5650');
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
    const homeStyles = [
      ['home', '#f4e6cf', '#c96f53'], // 奶油陶土小屋
      ['home', '#d88b74', '#8e5144'], // 暖红砖房
      ['home', '#faf6ee', '#5b8291'], // 象牙白小洋楼
      ['flats', '#eee3cf', '#8c867c'], // 暖沙色多层公寓
    ];
    const dynHome = ((id >= 12 && id <= 41) || (kind >= 0 && kind <= 2))
      ? (/桂花/.test(`${b.district ?? ''} ${b.name ?? ''}`) ? flats : homeStyles[id % homeStyles.length])
      : undefined;
    const type = kind >= 3 ? factory : landmarks[id] ?? dynHome;
    if (!type) continue;
    const [style, wall, accent] = type;
    // 静态窗户保持通透玻璃；夜间亮灯由 map.mjs 按“家里有人且未睡着 / 商铺营业中 / 医院警局值守”实时动态开关！
    const glass = palette.glass;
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
    const lushTree = (u, v, s = 1, side = 1, seed = id) => {
      // 低多边形几何切面树（饱满二十面体粉樱云团 / 高大水滴形抹茶树）
      box(u, v, 1.2 * s, 3.6 * s, 3.6 * s, 2.4 * s, '#5b4230');
      rod([u, v, 0.4], [u + side * 0.5 * s, v, 13 * s], 1.5 * s, '#664733');
      const springCherry = season === 0 && (seed % 3 === 0);
      const autumnMaple = season === 2 && (seed % 3 === 0);
      if (springCherry) {
        rod([u, v, 8.2 * s], [u - 4.2 * s, v + 1.8 * s, 15.2 * s], 0.9 * s, '#664336');
        rod([u, v, 8.8 * s], [u + 4.2 * s, v - 1.8 * s, 15.8 * s], 0.9 * s, '#664336');
        ball(u, v, 18.8 * s, 9.8 * s, 9.6 * s, 8.8 * s, '#e87ca0');
        ball(u - 5.2 * s, v + 2.4 * s, 17.5 * s, 7.0 * s, 6.8 * s, 6.4 * s, '#f59eb9');
        ball(u + 5.0 * s, v - 2.2 * s, 18.2 * s, 6.6 * s, 6.4 * s, 6.0 * s, '#ffc2d6');
        ball(u - 0.8 * s, v - 1.2 * s, 24.0 * s, 6.2 * s, 6.0 * s, 5.6 * s, '#ffc2d6');
      } else {
        const c1 = season === 2 ? (autumnMaple ? '#c95a44' : '#d6a042') : season === 3 ? '#6d877c' : '#5c9944';
        const c2 = season === 2 ? (autumnMaple ? '#e67652' : '#ebc058') : season === 3 ? '#98b0a7' : '#78b556';
        ball(u, v, 20.5 * s, 9.2 * s, 9.0 * s, 12.2 * s, c1);
        ball(u - 3.6 * s, v + 2.0 * s, 17.2 * s, 6.4 * s, 6.2 * s, 7.6 * s, c2);
        ball(u + 3.4 * s, v - 1.8 * s, 22.8 * s, 5.4 * s, 5.2 * s, 6.2 * s, c2);
      }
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

    // 真实微缩城市比例：住宅/公寓/公共建筑按真实层高比例拔高，告别“房子和人一样高”的玩具感
    const height = style === 'flats' ? 78 : style === 'home' ? 32 : 36;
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
        // 活体模块化 3D 建筑拼装引擎：按 industryKey + name + 确定性种子动态组合【体量 × 材质 × 屋顶 × 门头 × 夜景 × 门前小品】，360 行绝不重样！
        const nm = String(b.name || '');
        const ik = String(b.industryKey || '');
        const h1 = hashOf(b, 1), h2 = hashOf(b, 2), h3 = hashOf(b, 3);
        const closed = !!b.closed;

        // 停业空铺状态：自动拉下灰暗金属卷帘门 + 门前红底「法拍招租」牌
        if (closed) {
          box(0, 24.7, 9.5, 28, 1.2, 16, '#6e767d');
          for (const z of [4, 7, 10, 13, 16]) box(0, 25.4, z, 26, 0.3, 0.5, '#96a0a8');
          box(19, 27.5, 5.2, 8.5, 1.4, 7.2, '#b83c34'); // 法拍招租立牌
          box(19, 28.3, 5.4, 6.6, 0.4, 3.4, '#fff2cf');
          break;
        }

        // 1) 现代青绿反光玻璃幕墙摩天大厦 / 写字楼 / 创投中心（6–11 层错落 + 斜切玻璃顶冠 + 空中花园）
        if (ik === 'office_tower' || /大厦|写字楼|创投|商业中心/.test(nm)) {
          const towerFloors = 5 + (h1 % 6); // 5~10 层错落天际线
          const towerH = 24 + towerFloors * 13;
          const glassPal = [['#568b94', '#8ed0d6', '#eef3f5'], ['#4d7b8c', '#8acbe0', '#f2f5f7'], ['#6c7f8c', '#b4d6e0', '#f4f0e8']][h2 % 3];
          box(0, 1, 11, 66, 50, 22, '#ebe7de'); // 奶油石材挑高裙房
          box(0, 26.4, 10, 26, 2.2, 15, night ? '#ffe5a8' : glassPal[1]);
          box(0, 1, 22 + (towerH - 22) / 2, 54, 42, towerH - 22, glassPal[0]);
          for (let f = 0; f < towerFloors; f++) {
            const zf = 29 + f * 13;
            const lit = night && ((f + id) % 3 !== 0);
            const colF = lit ? ((f + h1) % 2 ? '#ffe4a3' : '#c8ecff') : glassPal[1];
            box(0, 22.3, zf, 48, 0.8, 7.6, colF);
            box(0, -20.3, zf, 48, 0.8, 7.6, lit ? '#ffd88a' : glassPal[1]);
            box(-27.3, 1, zf, 0.8, 34, 7.6, colF);
            box(27.3, 1, zf, 0.8, 34, 7.6, colF);
            box(0, 1, zf - 5.2, 55.8, 43.8, 1.3, glassPal[2]);
          }
          box(0, 1, towerH + 1.6, 56, 44, 3.0, glassPal[2]);
          if (h3 % 3 === 0) {
            // 现代微缩建筑标志性斜切玻璃顶冠（Angled Crown）
            quad([-26, -20, towerH + 3], [26, -20, towerH + 3], [26, 22, towerH + 3], [-26, 22, towerH + 17], glassPal[1]);
            tri([-26, -20, towerH + 3], [-26, 22, towerH + 17], [-26, 22, towerH + 3], glassPal[2]);
            tri([26, -20, towerH + 3], [-26, 22, towerH + 17], [26, 22, towerH + 3], glassPal[0]);
          } else if (h3 % 3 === 1) {
            box(0, 1, towerH + 3.5, 42, 30, 0.8, '#7ab562'); // 空中屋顶花园
            ball(-12, 6, towerH + 7, 5.5, 5.5, 4.5, '#f5b0c6');
            ball(12, -5, towerH + 7, 5.0, 5.0, 4.2, '#95cc76');
          } else {
            box(-10, -5, towerH + 6.5, 22, 16, 9, glassPal[1]); // 玻璃退台顶阁
            box(-10, -5, towerH + 11.4, 24, 18, 1.2, glassPal[2]);
          }
          rod([0, 1, towerH + 3], [0, 1, towerH + 22], 0.95, '#e8eef2');
          ball(0, 1, towerH + 23, 1.8, 1.8, 1.8, '#ff4d45');
          box(0, 27, 21, 42, 7.2, 2.0, glassPal[2]);
          break;
        }

        // 2) 真实煤矿：高耸矿井提升架 + 倾斜传送带 + 露天黑煤山
        if (ik === 'coal_mine' || /煤矿|煤业|矿业/.test(nm)) {
          box(0, 1, height + 1.8, half * 2 + 2, 46, 3.0, '#464a4f');
          for (const s of [-10, 10]) {
            rod([s, -8, 1], [s * 0.5, -8, 56], 1.3, '#5c636b');
            rod([s, 6, 1], [s * 0.5, -4, 56], 1.3, '#5c636b');
          }
          box(0, -6, 56, 14, 8, 2.4, '#e09b2d'); // 矿井天轮支架
          ball(0, -6, 59, 4.5, 1.5, 4.5, '#30363d');
          rod([-26, 26, 3], [-6, 10, 22], 2.2, '#5a6066'); // 煤炭传送带
          ball(-24, 27, 3.6, 11, 8, 5.5, '#25282c'); // 露天原煤堆
          ball(-16, 29, 2.6, 7, 6, 3.8, '#1e2124');
          break;
        }

        // 3) 真实钢铁厂：双高炉反应塔 + 红白警示高烟囱 + 银灰钢材堆
        if (ik === 'steel_mill' || /钢铁|特钢|冶金/.test(nm)) {
          box(0, 1, height + 2, half * 2 + 4, 48, 3.2, '#4e5861');
          for (const u of [14, 26]) {
            rod([u, -10, 1], [u, -10, 58], 3.4, '#6d7882');
            rod([u, -10, 48], [u, -10, 54], 3.6, '#d6453a'); // 航空红白警示环
          }
          for (const u of [-18, -4]) {
            rod([u, -8, 1], [u, -8, 44], 6.2, '#7d8994'); // 高炉主体
            ball(u, -8, 44, 6.2, 6.2, 3.2, '#46525c');
          }
          for (let r = 0; r < 3; r++) box(-20, 27.5, 1.8 + r * 2.2, 22, 4.5, 1.6, '#9aa6b2'); // 成品钢材堆
          break;
        }

        // 4) 娱乐夜生活（私人影院 / KTV / Livehouse / 剧本杀 / 电竞馆）：浅灰/绛紫潮酷立面 + 明亮粉青霓虹边框
        if (['private_cinema', 'ktv', 'livehouse', 'script_kill', 'esports_hub'].includes(ik) || /影院|KTV|Livehouse|酒馆|剧本杀|电竞|娱乐/.test(nm)) {
          const neonCols = [['#ff6bb5', '#5ce6ff'], ['#b572ff', '#ffd257'], ['#54ccff', '#ff647f'], ['#4de3ad', '#ff7cc2']][h1 % 4];
          const bodyCol = ['#464e63', '#524660', '#3d5161'][h2 % 3];
          const extraH = 42 + (h3 % 3) * 10;
          box(0, 1, extraH / 2, half * 2 + 4, 48, extraH, bodyCol);
          box(0, 1, extraH + 1.6, half * 2 + 8, 52, 2.8, neonCols[0]);
          box(0, 27, 1.0, 26, 7.5, 2.0, ik === 'private_cinema' ? '#d95757' : '#535e73'); // 迎宾台阶
          box(0, 25.8, extraH - 9, 44, 1.6, 8.8, neonCols[0]); // 全天候明快霓虹灯箱
          box(0, 26.8, extraH - 9, 36, 0.7, 3.8, night ? '#fff9db' : neonCols[1]);
          for (const s of [-24, 24]) box(s, 25.4, extraH / 2, 1.5, 1.5, extraH - 4, neonCols[1]); // 竖向霓虹光带
          if (h2 % 2 === 0) ball(0, 0, extraH + 7, 14, 12, 8, night ? neonCols[1] : '#76c7de');
          break;
        }

        // 5) 新中式茶室：青瓦坡顶 + 暖木格栅 + 红灯笼
        if (ik === 'tea_house' || /茶室|茶空间|茗茶/.test(nm)) {
          box(0, 1, 20, half * 2 + 2, 46, 40, '#ece3d0');
          quad([-38, -24, 41], [38, -24, 41], [34, 0, 52], [-34, 0, 52], '#3f4c52');
          quad([-34, 0, 52], [34, 0, 52], [38, 26, 41], [-38, 26, 41], '#4d5c63');
          for (const u of [-14, -7, 7, 14]) box(u, 24.8, 12, 1.2, 0.8, 18, '#7a5133'); // 木格栅
          for (const s of [-12, 12]) ball(s, 27.5, 19, 2.2, 2.2, 2.8, night ? '#ff6347' : '#c94136'); // 门前红灯笼
          break;
        }

        // 6) 餐饮咖啡烘焙（咖啡馆 / 私房菜 / 烘焙）：莫兰迪外墙 + 条纹布艺遮阳篷 + 露天伞座
        if (['coffee_shop', 'private_kitchen', 'bakery', 'dried_fruit'].includes(ik) || /咖啡|私房|饭店|火锅|餐厅|烘焙|面包|果干/.test(nm)) {
          const wallC = ['#f4ead8', '#e6d3bd', '#dce6d8', '#ead7cc'][h1 % 4];
          const awnC = ['#c85a48', '#467a5e', '#3b6d8c', '#c98838'][h2 % 4];
          const hStore = 36 + (h3 % 2) * 14;
          box(0, 1, hStore / 2, half * 2, 46, hStore, wallC);
          box(0, 1, hStore + 1.2, half * 2 + 3, 49, 2.2, awnC);
          box(0, 26.8, 18.5, half * 1.65, 6.2, 1.4, awnC);
          for (const u of [-20, -10, 0, 10, 20]) box(u, 26.8, 19.3, 3.2, 6.2, 0.3, '#fffaf0');
          // 门前露天咖啡伞与圆桌
          for (const s of [-22, 22]) {
            rod([s, 29, 0.2], [s, 29, 12], 0.55, '#6e4f35');
            ball(s, 29, 12.2, 5.5, 5.5, 1.6, awnC);
            ball(s, 29, 5.5, 3.4, 3.4, 0.5, '#b88b5a');
          }
          break;
        }

        // 7) 丽人美业 / 文化艺术 / 书吧画廊 / 诊所 / 科技传媒工作室：极简奶油/艺术拱门/退台露台自由拼装
        const artWalls = ['#f7f2e8', '#f2e4e4', '#e4eef0', '#eae6f2', '#e8eee4'][h1 % 5];
        const artTrim = ['#d48a94', '#5c8c8a', '#7c6da8', '#c9975b', '#4d7a64'][h2 % 5];
        const modFloors = 2 + (h3 % 3); // 2~4 层灵活变化
        const modH = 16 + modFloors * 13;
        box(0, 1, modH / 2, half * 2, 46, modH, artWalls);
        box(0, 1, modH + 1.2, half * 2 + 2.4, 48, 2.2, artTrim);
        // 退台露台或玻璃艺术展窗
        box(0, 24.6, 12, 34, 1.0, 15, night ? '#ffe8b0' : '#9ccbe0');
        box(0, 25.4, 21, 38, 1.8, 3.6, artTrim); // 现代极简招牌条
        if (modFloors >= 3) {
          box(0, 24.4, 33, 38, 0.8, 10, night ? '#ffdf9e' : '#8ec1d6');
        }
        if (h1 % 2 === 0) {
          // 门前双花箱绿植
          for (const s of [-22, 22]) {
            box(s, 27.5, 2.0, 7.5, 4.2, 4.0, '#c7bca6');
            ball(s, 27.5, 5.4, 3.4, 2.8, 2.8, '#5a9155');
          }
        } else {
          // 屋顶艺术采光玻璃穹顶
          ball(0, 0, modH + 5, 12, 10, 6.5, night ? '#ffe49e' : '#9ad0e6');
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
        // 松风星级酒店：大堂迎宾雨棚 + 暖金屋顶星级灯牌 + 两侧法式小阳台
        box(0, 29, 13.5, 22, 10, 1.6, '#b86a4c');
        for (const s of [-9, 9]) rod([s, 33, 0.2], [s, 33, 13], 0.65, '#e8ddc8');
        box(0, 26.5, 0.9, 24, 9, 1.8, '#d95757'); // 红毯迎宾阶
        box(0, 20, height + 5.5, 24, 2.2, 5.2, '#2d3948');
        box(0, 21.3, height + 5.5, 20, 0.6, 3.0, night ? '#ffd787' : '#f2c868');
        for (const u of [-22, 22]) {
          box(u, 24.7, 23.6, 8, 0.6, 3, glass);
          box(u, 26.2, 16.5, 10, 3.2, 0.8, '#e8dfc8');
        }
        break;
      case 'pet':
        for (const u of [-3, 0, 3]) ball(u, 24.65, 25, 1.12, 0.45, 1.25, accent);
        ball(0, 24.65, 22.4, 2.2, 0.5, 1.5, accent);
        break;
      case 'bar':
        // 月光酒吧：潮流霓虹招牌 + 暖光雨棚
        box(0, 25.0, 23.8, 20, 1.2, 4.2, '#222836');
        box(0, 25.8, 23.8, 17, 0.6, 2.2, night ? '#ff6bb5' : '#d65d8f');
        box(0, 26.5, 15.2, 22, 5.2, 1.0, '#384152');
        for (const s of [-11, 11]) ball(s, 26.5, 14.4, 1.2, 1.2, 1.2, night ? '#5ce6ff' : '#7ec2db');
        break;
      case 'cafe':
        // 河岸咖啡馆：红白条纹遮阳篷 + 露天咖啡阳伞双人座
        for (let i = -3; i <= 3; i++) box(i * 4.2, 27.5, 14.5, 4.0, 6.2, 1.1, i % 2 ? '#fff8eb' : '#d96858');
        for (const sx of [-22, 22]) {
          rod([sx, 25, 0.2], [sx, 25, 10.5], 0.5, '#6e4e35');
          ball(sx, 25, 11.2, 5.2, 5.2, 1.6, sx < 0 ? '#f0866e' : '#f4d37c');
          box(sx, 25, 3.2, 4.2, 4.2, 0.6, '#d9c5a3');
        }
        break;
      case 'restaurant':
        // 拾光餐厅：门前暖红灯笼 + 绿白遮阳篷 + 户外餐座
        for (let i = -2; i <= 2; i++) box(i * 4.8, 27.0, 14.8, 4.6, 5.2, 1.0, i % 2 ? '#fff8eb' : '#4a8c62');
        for (const s of [-13, 13]) ball(s, 27.2, 19.5, 2.2, 2.2, 2.8, night ? '#ff6347' : '#c94136');
        box(-24, 22, 1.9, 6, 5, 3.5, palette.wood);
        box(24, 22, 1.9, 6, 5, 3.5, palette.wood);
        break;
    }
  }
}
