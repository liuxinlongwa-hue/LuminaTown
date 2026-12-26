// 拾光城（LuminaTown）空中小岛 3D 美术引擎（融合方案：微缩黏土浮空岛 + 吉卜力暖阳云海）
// 包含：全景昼夜渐变天空球 + 三层地质剖面浮空岛 + 28块动态悬浮碎岩 + 拾光河双端动态飞瀑 + 三层暖金立体云海 + 黄金时刻斜射天光
import * as THREE from './vendor/three/three.module.js';

// 岛屿世界范围（与 map.mjs 的 GX=-3200..4600, GY=-2200..3400 1:1 对齐）
const GX = -3200, GY = -2200, GW = 7800, GH = 5600;
const CX = GX + GW / 2;   // 700
const CY = -(GY + GH / 2); // -600 (Three.js 右手系 Y = -y)
const RX = GW / 2;        // 3900
const RY = GH / 2;        // 2800

// 拾光河中心线（与 mesh.mjs 保持完全一致）
function riverCenterX(y) {
  return 740 + 11 * Math.sin(y / 90) + 5 * Math.sin(y / 32);
}

// 伪随机数（确定性，保证每次刷新岛屿岩石/云朵布局稳定美观）
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 粗犷自然浮空岛岸线轮廓点（带多频有机崖湾/岬角凹凸，告别生硬平滑直边，并在南北河口平滑收平衔接瀑布）
function islandOutline(segs = 112, inset = 0, jitterAmp = 0, seed = 42) {
  const rand = mulberry32(seed);
  const pts = [];
  const rx = RX - inset;
  const ry = RY - inset;
  // 超椭圆指数 n=5.8：保留饱满四角安全余量，同时叠加大幅度自然岬角/海湾凹凸
  const p = 2 / 5.8;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const sx = Math.sign(ca) * Math.pow(Math.abs(ca), p);
    const sy = Math.sign(sa) * Math.pow(Math.abs(sa), p);
    const rawX = CX + sx * rx;
    // 在南北河口（x ≈ 740）附近将边缘起伏平滑归零，让瀑布与河岸 100% 严丝合缝
    const riverCalm = Math.min(1, Math.abs(rawX - 740) / 290);
    const organic =
      Math.sin(a * 5 + 0.4) * 0.42 +
      Math.sin(a * 9 + 1.9) * 0.30 +
      Math.sin(a * 17 + 0.7) * 0.18 +
      (rand() - 0.5) * 0.28;
    const wave = jitterAmp * riverCalm * organic;
    pts.push([CX + sx * (rx + wave), CY + sy * (ry + wave * 0.85), a]);
  }
  return pts;
}

// 构造带顶点色的平滑分层环带（用于草皮倒角缘、焦糖土层、低多边形棕岩悬崖）
function buildStratumRing(ringTop, zTop, colTop, ringBot, zBot, colBot, flat = true) {
  const n = ringTop.length;
  const pos = [];
  const col = [];
  const cT = new THREE.Color(colTop);
  const cB = new THREE.Color(colBot);
  const cTmp = new THREE.Color();

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [x1, y1] = ringTop[i], [x2, y2] = ringTop[j];
    const [x3, y3] = ringBot[j], [x4, y4] = ringBot[i];
    // 按方位角微调冷暖色偏（向阳面偏暖焦糖，背阴面偏冷岩灰）
    const shade = 0.90 + 0.14 * Math.sin(ringTop[i][2] - 0.8);
    cTmp.copy(cT).multiplyScalar(shade);
    const rT = cTmp.r, gT = cTmp.g, bT = cTmp.b;
    cTmp.copy(cB).multiplyScalar(shade * 0.92);
    const rB = cTmp.r, gB = cTmp.g, bB = cTmp.b;

    // 两个三角面（外法线朝外）
    pos.push(
      x1, y1, zTop,  x4, y4, zBot,  x2, y2, zTop,
      x2, y2, zTop,  x4, y4, zBot,  x3, y3, zBot
    );
    col.push(
      rT, gT, bT,  rB, gB, bB,  rT, gT, bT,
      rT, gT, bT,  rB, gB, bB,  rB, gB, bB
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: flat ? 0.92 : 0.84,
    metalness: 0.02,
    flatShading: flat,
    envMapIntensity: 0.18,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// 构造厚重雕塑感岛底石壁（阶梯状外凸岩壁 + 鲜嫩草檐 + 暖焦糖土层 + 多层雕凿棕岩锥底，斜视视角下立体石壁清晰震撼！）
function buildIslandUnderside() {
  const group = new THREE.Group();
  const segs = 112;
  const r0 = islandOutline(segs, -22, 165, 101);  // 粗犷自然草皮外挑檐
  const r1 = islandOutline(segs, -40, 175, 102);  // 草皮圆润下翻外缘（略微外鼓，立体厚实！）
  const r2 = islandOutline(segs, 55, 200, 103);   // 暖焦糖土层下沿
  const r3 = islandOutline(segs, 220, 250, 104);  // 外凸粗犷上岩台
  const r4 = islandOutline(segs, 860, 280, 105);  // 中层雕凿石壁
  const r5 = islandOutline(segs, 1880, 220, 106); // 深岩倒锥

  // 1) 鲜嫩春日翠绿圆润草皮檐（与顶面草坪清新呼应）
  group.add(buildStratumRing(r0, 4.0, '#78c760', r1, -78, '#4f9e42', false));
  // 2) 暖焦糖陶土过渡层（明亮温暖，层次分明）
  group.add(buildStratumRing(r1, -78, '#d48d53', r2, -265, '#ad6838', true));
  // 3) 多层粗犷凿面棕岩悬崖（直坠云海深处）
  group.add(buildStratumRing(r2, -265, '#9d6b47', r3, -640, '#7c5239', true));
  group.add(buildStratumRing(r3, -640, '#7a5138', r4, -1120, '#5c3d2e', true));
  group.add(buildStratumRing(r4, -1120, '#5a3c2d', r5, -1580, '#412b24', true));

  // 最底端岩尖封口
  const tipPos = [];
  const tipCol = [];
  const cTip = new THREE.Color('#35231e');
  const cEdge = new THREE.Color('#442e26');
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    tipPos.push(
      r5[i][0], r5[i][1], -1580,
      CX, CY, -1860,
      r5[j][0], r5[j][1], -1580
    );
    tipCol.push(
      cEdge.r, cEdge.g, cEdge.b,
      cTip.r, cTip.g, cTip.b,
      cEdge.r, cEdge.g, cEdge.b
    );
  }
  const tipGeo = new THREE.BufferGeometry();
  tipGeo.setAttribute('position', new THREE.Float32BufferAttribute(tipPos, 3));
  tipGeo.setAttribute('color', new THREE.Float32BufferAttribute(tipCol, 3));
  tipGeo.computeVertexNormals();
  const tipMesh = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, metalness: 0.02, flatShading: true, envMapIntensity: 0.14,
  }));
  group.add(tipMesh);

  // 4) 沿悬崖四周密集点缀大型外凸雕凿岩柱、阶梯岩块与垂坠青苔藤蔓，彻底打破光滑边缘！
  const rand = mulberry32(2026);
  const rockMatA = new THREE.MeshStandardMaterial({ color: 0xa6734d, roughness: 0.90, metalness: 0.02, flatShading: true, envMapIntensity: 0.18 });
  const rockMatB = new THREE.MeshStandardMaterial({ color: 0x82563c, roughness: 0.92, metalness: 0.02, flatShading: true, envMapIntensity: 0.16 });
  const rockMatC = new THREE.MeshStandardMaterial({ color: 0x674432, roughness: 0.94, metalness: 0.02, flatShading: true, envMapIntensity: 0.14 });
  const vineMat  = new THREE.MeshStandardMaterial({ color: 0x5ab34c, roughness: 0.84, metalness: 0.0, flatShading: true, envMapIntensity: 0.20 });
  const cliffGeo = new THREE.DodecahedronGeometry(1, 0);

  for (let i = 0; i < 64; i++) {
    const idx = Math.floor((i / 64) * segs);
    const [rx, ry] = r1[idx];
    // 避开南/北瀑布口，避免岩块挡住瀑布
    if (Math.abs(rx - 740) < 170) continue;
    const mat = i % 3 === 0 ? rockMatA : i % 3 === 1 ? rockMatB : rockMatC;
    const m = new THREE.Mesh(cliffGeo, mat);
    const sx = 120 + rand() * 155;
    const sy = 105 + rand() * 135;
    const sz = 180 + rand() * 280;
    m.scale.set(sx, sy, sz);
    m.position.set(rx + (rand() - 0.5) * 90, ry + (rand() - 0.5) * 90, -210 - rand() * 340);
    m.rotation.set(rand() * 0.5, rand() * 0.5, rand() * Math.PI);
    m.receiveShadow = true;
    group.add(m);

    // 部分向阳崖壁垂落几缕清新青苔藤蔓
    if (i % 3 === 0) {
      const len = 180 + rand() * 280;
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(10, 4, len, 5), vineMat);
      vine.rotation.x = Math.PI / 2;
      vine.position.set(rx + (rand() - 0.5) * 45, ry + (rand() - 0.5) * 45, -55 - len / 2);
      group.add(vine);
    }
  }

  return group;
}

// 构造自然起伏岸线剪裁后的岛屿顶面（直接复用地面 4K 贴图，UV 1:1 精准对应，与粗犷草皮檐严丝合缝！）
export function buildIslandTopGeometry() {
  const segs = 112;
  const ring = islandOutline(segs, -22, 165, 101);
  const pos = [];
  const uvs = [];
  const idx = [];
  // 中心点
  pos.push(CX, CY, 0);
  uvs.push((CX - GX) / GW, 1 - ((-CY) - GY) / GH);
  for (let i = 0; i < segs; i++) {
    const [x, y] = ring[i];
    pos.push(x, y, 0);
    // 注意：PlaneGeometry 默认 U: (x - GX)/GW, V: 1 - (worldY - GY)/GH，而 Three.js Y = -worldY
    const u = Math.max(0, Math.min(1, (x - GX) / GW));
    const v = Math.max(0, Math.min(1, 1 - ((-y) - GY) / GH));
    uvs.push(u, v);
  }
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    idx.push(0, i + 1, next + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 28 块环绕浮空岛底与四周缓缓漂浮的碎岩块 + 迷你草帽浮空小石
function buildFloatingRocks() {
  const group = new THREE.Group();
  const items = [];
  const rand = mulberry32(7788);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const grassGeo = new THREE.CylinderGeometry(1.02, 0.88, 0.34, 7);
  grassGeo.rotateX(Math.PI / 2);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7e583f, roughness: 0.92, metalness: 0.02, flatShading: true, envMapIntensity: 0.16 });
  const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c3f30, roughness: 0.94, metalness: 0.02, flatShading: true, envMapIntensity: 0.12 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x7bb54d, roughness: 0.84, metalness: 0.0, flatShading: true, envMapIntensity: 0.22 });

  const outer = islandOutline(32, -280, 120, 303);
  for (let i = 0; i < 28; i++) {
    const holder = new THREE.Group();
    const [bx, by] = outer[i % outer.length];
    const distMul = 1.0 + rand() * 0.18;
    const px = CX + (bx - CX) * distMul + (rand() - 0.5) * 260;
    const py = CY + (by - CY) * distMul + (rand() - 0.5) * 260;
    const pz = -140 - rand() * 760;

    const s = 38 + rand() * 92;
    const rock = new THREE.Mesh(rockGeo, i % 3 === 0 ? rockDarkMat : rockMat);
    rock.scale.set(s * (0.9 + rand() * 0.4), s * (0.85 + rand() * 0.4), s * (1.05 + rand() * 0.65));
    rock.rotation.set(rand() * 1.4, rand() * 1.4, rand() * Math.PI);
    holder.add(rock);

    // 约 1/3 的大块悬浮碎石顶着可爱的小草皮，像迷你浮空岛
    if (i % 3 === 1 && s > 58 && pz > -520) {
      const cap = new THREE.Mesh(grassGeo, grassMat);
      cap.scale.set(s * 0.85, s * 0.85, s * 0.55);
      cap.position.z = s * 0.65;
      holder.add(cap);
    }

    holder.position.set(px, py, pz);
    group.add(holder);
    items.push({
      mesh: holder,
      baseZ: pz,
      amp: 14 + rand() * 24,
      speed: 0.45 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
      rotSpeed: (rand() - 0.5) * 0.08,
    });
  }
  return { group, items };
}

// 拾光河悬崖动态飞瀑着色器（清透蓝绿水幕 + 流动白沫丝带 + 底部自然淡出云雾）
const WATERFALL_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const WATERFALL_FS = `
precision highp float;
uniform float uTime;
uniform float uLight;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  // vUv.y: 0 = 崖顶出水口, 1 = 坠入云海底部
  float s1 = vnoise(vec2(vUv.x * 14.0, vUv.y * 5.0 - uTime * 2.1));
  float s2 = vnoise(vec2(vUv.x * 26.0 + 3.1, vUv.y * 9.0 - uTime * 3.4));
  float streak = smoothstep(0.42, 0.82, s1 * 0.6 + s2 * 0.4);

  vec3 waterTop = vec3(0.18, 0.58, 0.68);
  vec3 waterBot = vec3(0.32, 0.68, 0.78);
  vec3 foamCol  = vec3(0.86, 0.94, 0.98);

  vec3 col = mix(waterTop, waterBot, vUv.y);
  // 崖口白沫翻涌 + 垂直高速水丝 + 底部水雾弥漫
  float lipFoam = (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.72;
  float edgeFoam = (1.0 - smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x))) * 0.45;
  float botMist = smoothstep(0.68, 1.0, vUv.y) * 0.75;
  col = mix(col, foamCol, clamp(streak * 0.52 + lipFoam + edgeFoam + botMist, 0.0, 0.95));

  vec3 nightTint = mix(vec3(0.32, 0.44, 0.64), vec3(1.0), smoothstep(0.45, 0.95, uLight));
  col *= nightTint * mix(0.68, 1.0, uLight);

  float alpha = (1.0 - smoothstep(0.80, 1.0, vUv.y)) * smoothstep(0.0, 0.06, min(vUv.x, 1.0 - vUv.x));
  gl_FragColor = vec4(col, alpha * 0.92);
}`;

function buildWaterfallCurtain(edgeY, dirSign) {
  // edgeY 为游戏坐标 y（南崖 3395，北崖 -2195），Three.js 中 Y = -edgeY
  const cx = riverCenterX(edgeY);
  const halfW = 39.5;
  const cols = 10, rows = 18;
  const pos = [];
  const uvs = [];
  const idx = [];
  const dropH = 1120;

  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    // 顶部呈抛物线圆弧外抛，随后近垂直坠落云海
    const outward = Math.sin(Math.min(1, t * 2.8) * Math.PI * 0.5) * 95 + t * 42;
    const yWorld = edgeY + dirSign * outward;
    const z = t < 0.12 ? (0.03 - Math.pow(t / 0.12, 2) * 32) : (-32 - Math.pow((t - 0.12) / 0.88, 1.15) * dropH);
    const spread = 1 + t * 0.18;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = cx + (u - 0.5) * 2 * halfW * spread;
      pos.push(x, -yWorld, z);
      uvs.push(u, t);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, cx, edgeY };
}

function buildWaterfalls(uniforms) {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    vertexShader: WATERFALL_VS,
    fragmentShader: WATERFALL_FS,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mistPuffs = [];
  const mistGeo = new THREE.IcosahedronGeometry(1, 2);
  const mistMat = new THREE.MeshBasicMaterial({ color: 0xf4faff, transparent: true, opacity: 0.24, depthWrite: false });

  // 南崖主飞瀑（从河口内侧 3372 平滑引出，零缝隙衔接水面与红砖堤岸）+ 北崖飞瀑
  for (const [edgeY, dir] of [[3372, 1], [-2172, -1]]) {
    const { geo, cx } = buildWaterfallCurtain(edgeY, dir);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    group.add(mesh);

    // 瀑布中下部升腾柔和水雾团（去掉崖口生硬大白球）
    for (let k = 0; k < 6; k++) {
      const puff = new THREE.Mesh(mistGeo, mistMat);
      const isTop = k < 2;
      const s = isTop ? (14 + k * 5) : (64 + (k - 2) * 26);
      puff.scale.set(s * 1.3, s * 1.05, s * 0.78);
      const baseZ = isTop ? -48 : (-900 - (k - 2) * 35);
      const px = cx + (k - 2.5) * (isTop ? 16 : 34);
      const py = -(edgeY + dir * (isTop ? 74 : 155));
      puff.position.set(px, py, baseZ);
      puff.renderOrder = 3;
      group.add(puff);
      mistPuffs.push({ mesh: puff, baseZ, baseScale: s, phase: k * 1.1, isTop });
    }
  }
  return { group, mistPuffs, mistMat };
}

// 三层立体柔光云海着色器（方案 A 吉卜力暖金向阳受光 + 淡紫蓝云底 + 边缘柔光）
const CLOUD_VS = `
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const CLOUD_FS = `
precision highp float;
uniform vec3 uTopCol;
uniform vec3 uBotCol;
uniform vec3 uRimCol;
uniform float uOpacity;
uniform float uFlash;
varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  // 太阳从左上高空暖金照射
  vec3 sunDir = normalize(vec3(-0.55, 0.45, 0.72));
  float ndl = dot(vNormalW, sunDir) * 0.5 + 0.5;
  float up = clamp(vNormalW.z * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uBotCol, uTopCol, smoothstep(0.18, 0.86, up * 0.65 + ndl * 0.35));
  // 暖金边缘柔光
  float rim = pow(clamp(1.0 - abs(vNormalW.z), 0.0, 1.0), 2.2) * smoothstep(0.35, 0.9, ndl);
  col += uRimCol * rim * 0.32;
  // 雷暴闪电云内辉光
  col += vec3(0.85, 0.92, 1.0) * uFlash;
  gl_FragColor = vec4(col, uOpacity);
}`;

function buildCloudSea() {
  const group = new THREE.Group();
  const clouds = [];
  const rand = mulberry32(9901);

  const cloudUniforms = {
    uTopCol: { value: new THREE.Color('#fff9ee') },
    uBotCol: { value: new THREE.Color('#b6c8e4') },
    uRimCol: { value: new THREE.Color('#ffdca8') },
    uOpacity: { value: 0.92 },
    uFlash: { value: 0.0 },
  };
  const deepUniforms = {
    uTopCol: { value: new THREE.Color('#ffeed8') },
    uBotCol: { value: new THREE.Color('#c8d4ec') },
    uRimCol: { value: new THREE.Color('#ffd294') },
    uOpacity: { value: 0.76 },
    uFlash: { value: 0.0 },
  };

  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, uniforms: cloudUniforms,
    transparent: true, depthWrite: false,
  });
  const deepCloudMat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, uniforms: deepUniforms,
    transparent: true, depthWrite: false,
  });

  const puffGeo = new THREE.IcosahedronGeometry(1, 2);

  function makeCloudCluster(mat, baseSize, puffCount) {
    const cluster = new THREE.Group();
    // 中心饱满主云团 + 紧密重叠的蓬松侧翼云瓣，杜绝“串珠感”
    const main = new THREE.Mesh(puffGeo, mat);
    main.scale.set(baseSize * 1.35, baseSize * 1.05, baseSize * 0.78);
    main.position.set(0, 0, baseSize * 0.16);
    cluster.add(main);
    for (let k = 0; k < puffCount; k++) {
      const m = new THREE.Mesh(puffGeo, mat);
      const a = (k / puffCount) * Math.PI * 2 + rand() * 0.45;
      const dist = baseSize * (0.62 + rand() * 0.42);
      const r = baseSize * (0.68 + rand() * 0.32);
      m.scale.set(r * (1.18 + rand() * 0.22), r * (0.95 + rand() * 0.22), r * (0.60 + rand() * 0.20));
      m.position.set(
        Math.cos(a) * dist * 1.25,
        Math.sin(a) * dist * 0.85,
        (rand() - 0.3) * baseSize * 0.22
      );
      cluster.add(m);
    }
    return cluster;
  }

  // 1) 底层吉卜力大云海（铺展在浮空岛深处下方与四面远景）
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 2600 + rand() * 7600;
    const px = CX + Math.cos(angle) * dist * 1.18;
    const py = CY + Math.sin(angle) * dist * 0.92;
    const pz = -680 - rand() * 520;
    const cl = makeCloudCluster(deepCloudMat, 420 + rand() * 440, 4 + Math.floor(rand() * 3));
    cl.position.set(px, py, pz);
    cl.rotation.z = rand() * Math.PI * 2;
    cl.renderOrder = -2;
    group.add(cl);
    clouds.push({ mesh: cl, speedX: 10 + rand() * 14, speedY: -4 + rand() * 8, baseZ: pz, bobAmp: 12, phase: rand() * 6.28, span: 12000 });
  }

  // 2) 中层棉花糖球簇浮云（紧贴岛屿四周崖壁外围飘过，绝不遮挡岛面建筑！）
  const ring = islandOutline(38, -420, 180, 505);
  for (let i = 0; i < 38; i++) {
    const [bx, by] = ring[i];
    const mult = 1.04 + rand() * 0.28;
    const px = CX + (bx - CX) * mult;
    const py = CY + (by - CY) * mult;
    const pz = -90 - rand() * 360;
    const cl = makeCloudCluster(cloudMat, 165 + rand() * 165, 5 + Math.floor(rand() * 3));
    cl.position.set(px, py, pz);
    cl.rotation.z = rand() * Math.PI;
    cl.renderOrder = -1;
    group.add(cl);
    clouds.push({ mesh: cl, speedX: 18 + rand() * 20, speedY: -5 + rand() * 10, baseZ: pz, bobAmp: 18, phase: rand() * 6.28, span: 9800 });
  }

  return { group, clouds, cloudUniforms, deepUniforms };
}

// 全屏渐变天空背景（使用独立前置天空盒，确保正交上帝视角和第一人称视角都有绝美晴空/落日/星夜渐变！）
const SKY_BG_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`;

const SKY_BG_FS = `
precision highp float;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uBot;
uniform float uNight;
uniform float uDusk;
uniform float uSunGlow;
uniform float uTime;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 col = y > 0.48
    ? mix(uMid, uTop, smoothstep(0.48, 1.0, y))
    : mix(uBot, uMid, smoothstep(0.0, 0.48, y));

  // 右上角吉卜力柔和暖阳晕染 + 斜射淡金天光
  vec2 sunPos = vec2(0.84, 0.86);
  float dSun = length((vUv - sunPos) * vec2(1.4, 1.0));
  col += vec3(1.0, 0.90, 0.70) * exp(-dSun * 2.8) * 0.24 * uSunGlow;
  // 极柔和的斜射丁达尔光束（不抢镜、增加通透空气感）
  float rayCoord = (vUv.x * 0.72 + vUv.y * 0.68) * 14.0;
  float ray = pow(0.5 + 0.5 * sin(rayCoord + uTime * 0.12), 4.0) * smoothstep(0.15, 0.95, vUv.y) * smoothstep(0.25, 0.95, vUv.x);
  col += vec3(1.0, 0.93, 0.78) * ray * 0.055 * uSunGlow;

  // 夜晚柔和星点闪烁
  if (uNight > 0.05 && y > 0.30) {
    vec2 cell = floor(vUv * vec2(180.0, 110.0));
    vec2 gv = fract(vUv * vec2(180.0, 110.0)) - 0.5;
    float h = hash21(cell);
    if (h > 0.986) {
      float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + h * 90.0);
      float star = smoothstep(0.22, 0.02, length(gv)) * twinkle * uNight * smoothstep(0.30, 0.70, y);
      col += vec3(0.92, 0.95, 1.0) * star * 0.85;
    }
  }

  gl_FragColor = vec4(col, 1.0);
}`;

export function createSkyIsland(scene) {
  // 1) 独立全屏渐变天空背景（渲染在所有 3D 物体之后）
  const skyScene = new THREE.Scene();
  const skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const skyUniforms = {
    uTop: { value: new THREE.Color('#5fa9e6') },
    uMid: { value: new THREE.Color('#a4d4f4') },
    uBot: { value: new THREE.Color('#fae4cc') },
    uNight: { value: 0.0 },
    uDusk: { value: 0.0 },
    uSunGlow: { value: 1.0 },
    uTime: { value: 0.0 },
  };
  const skyQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: SKY_BG_VS, fragmentShader: SKY_BG_FS, uniforms: skyUniforms,
      depthTest: false, depthWrite: false,
    })
  );
  skyScene.add(skyQuad);

  // 2) 浮空岛三层地质基座 + 悬浮碎岩 + 拾光河双飞瀑 + 三层立体云海
  const islandGroup = new THREE.Group();
  islandGroup.add(buildIslandUnderside());

  const floating = buildFloatingRocks();
  islandGroup.add(floating.group);

  const wfUniforms = { uTime: { value: 0 }, uLight: { value: 1.0 } };
  const waterfalls = buildWaterfalls(wfUniforms);
  islandGroup.add(waterfalls.group);

  const cloudSea = buildCloudSea();
  islandGroup.add(cloudSea.group);

  scene.add(islandGroup);

  const _cDayTop = new THREE.Color('#3796e8'), _cDayMid = new THREE.Color('#8cd3fb'), _cDayBot = new THREE.Color('#ffeed8');
  const _cDuskTop = new THREE.Color('#5362b0'), _cDuskMid = new THREE.Color('#ea9480'), _cDuskBot = new THREE.Color('#ffdcb0');
  const _cNightTop = new THREE.Color('#0c1732'), _cNightMid = new THREE.Color('#192c54'), _cNightBot = new THREE.Color('#2a4270');
  const _cStormTop = new THREE.Color('#3b4a5e'), _cStormMid = new THREE.Color('#64768a'), _cStormBot = new THREE.Color('#8a9aaa');

  const _cCloudDayTop = new THREE.Color('#ffffff'), _cCloudDayBot = new THREE.Color('#c8daf2'), _cCloudDayRim = new THREE.Color('#ffe5b4');
  const _cCloudDuskTop = new THREE.Color('#ffe6cc'), _cCloudDuskBot = new THREE.Color('#a890be'), _cCloudDuskRim = new THREE.Color('#ffb27a');
  const _cCloudNightTop = new THREE.Color('#4a6088'), _cCloudNightBot = new THREE.Color('#223252'), _cCloudNightRim = new THREE.Color('#7fa0d6');
  const _cCloudStormTop = new THREE.Color('#73808f'), _cCloudStormBot = new THREE.Color('#3e4a59'), _cCloudStormRim = new THREE.Color('#99abbd');

  let lastSec = performance.now() * 0.001;

  return {
    skyScene,
    skyCam,
    update(nowSec, light, weather = 0) {
      const dt = Math.min(0.1, Math.max(0, nowSec - lastSec));
      lastSec = nowSec;

      const L = Math.max(0.25, Math.min(1.0, light ?? 1.0));
      const dayFactor = Math.max(0, Math.min(1, (L - 0.54) / 0.42));
      const nightFactor = 1 - dayFactor;
      const duskFactor = Math.sin(dayFactor * Math.PI);
      const isStorm = weather === 3;
      const isRain = weather === 2 || weather === 5 || weather === 7;
      const overcast = isStorm ? 0.85 : isRain ? 0.48 : 0.0;

      // 1) 更新渐变天空与暖阳/星光
      skyUniforms.uTime.value = nowSec;
      skyUniforms.uNight.value = nightFactor * (1 - overcast * 0.7);
      skyUniforms.uDusk.value = duskFactor;
      skyUniforms.uSunGlow.value = dayFactor * (1 - overcast * 0.85);

      skyUniforms.uTop.value.copy(_cNightTop).lerp(_cDayTop, dayFactor).lerp(_cDuskTop, duskFactor * 0.55).lerp(_cStormTop, overcast);
      skyUniforms.uMid.value.copy(_cNightMid).lerp(_cDayMid, dayFactor).lerp(_cDuskMid, duskFactor * 0.65).lerp(_cStormMid, overcast);
      skyUniforms.uBot.value.copy(_cNightBot).lerp(_cDayBot, dayFactor).lerp(_cDuskBot, duskFactor * 0.65).lerp(_cStormBot, overcast);

      // 2) 更新云海与绕岛浮云色调、雷暴云内闪电和缓慢漂移
      const flash = isStorm && Math.sin(nowSec * 3.7) * Math.sin(nowSec * 11.3) > 0.94 ? 0.45 : 0.0;
      for (const u of [cloudSea.cloudUniforms, cloudSea.deepUniforms]) {
        u.uTopCol.value.copy(_cCloudNightTop).lerp(_cCloudDayTop, dayFactor).lerp(_cCloudDuskTop, duskFactor * 0.6).lerp(_cCloudStormTop, overcast);
        u.uBotCol.value.copy(_cCloudNightBot).lerp(_cCloudDayBot, dayFactor).lerp(_cCloudDuskBot, duskFactor * 0.55).lerp(_cCloudStormBot, overcast);
        u.uRimCol.value.copy(_cCloudNightRim).lerp(_cCloudDayRim, dayFactor).lerp(_cCloudDuskRim, duskFactor * 0.7).lerp(_cCloudStormRim, overcast);
        u.uFlash.value = flash;
      }

      const windMul = isStorm ? 2.4 : isRain ? 1.5 : 1.0;
      for (const cl of cloudSea.clouds) {
        cl.mesh.position.x += cl.speedX * windMul * dt;
        cl.mesh.position.y += cl.speedY * windMul * dt;
        cl.mesh.position.z = cl.baseZ + Math.sin(nowSec * 0.35 + cl.phase) * cl.bobAmp;
        if (cl.mesh.position.x > CX + cl.span) cl.mesh.position.x = CX - cl.span;
        if (cl.mesh.position.y > CY + cl.span) cl.mesh.position.y = CY - cl.span;
        if (cl.mesh.position.y < CY - cl.span) cl.mesh.position.y = CY + cl.span;
      }

      // 3) 悬浮碎石缓慢浮沉动画
      for (const rk of floating.items) {
        rk.mesh.position.z = rk.baseZ + Math.sin(nowSec * rk.speed + rk.phase) * rk.amp;
        rk.mesh.rotation.z += rk.rotSpeed * dt;
      }

      // 4) 拾光河悬崖飞瀑流动 + 水雾呼吸感
      wfUniforms.uTime.value = nowSec;
      wfUniforms.uLight.value = L;
      waterfalls.mistMat.opacity = (0.30 + dayFactor * 0.16) * (isStorm ? 1.15 : 1.0);
      for (const pf of waterfalls.mistPuffs) {
        const wave = 0.5 + 0.5 * Math.sin(nowSec * 1.4 + pf.phase);
        const s = pf.baseScale * (0.90 + wave * 0.24);
        pf.mesh.scale.set(s * 1.25, s * 1.1, s * 0.85);
        pf.mesh.position.z = pf.baseZ + (pf.isTop ? wave * 6 : wave * 28);
      }
    },
  };
}
