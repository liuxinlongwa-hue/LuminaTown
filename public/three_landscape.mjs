// 拾光城 · 纯 GPU 3D 地形 / 矢量弯路 / 拱桥 / GLSL 水体 / 植被 / 路灯信号
// 重点：1024 无缝草地贴图 + 3D 矢量道路（不再是低位图） + CatmullRom 连续拱桥 + ShaderMaterial 动态水
import * as THREE from './vendor/three/three.module.js';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';
import { mainIsland, CURVED_ROADS, islandAt, isInWater, nearestRoadInfo, lakePier, riverProfile } from './geography.mjs';
import { lights as trafficLights, horizontalGreen } from './world.mjs';

const TAU = Math.PI * 2;
const TEX_X0 = -4000, TEX_Y0 = -3100, TEX_W = 12400, TEX_H = 6200;
export const WATER_Y = 0.28;
const BRIDGE_DECKS = new Map();
// Chaikin 切角把多边形直边变成连续圆角，同时留在原轮廓内部，不改变碰撞与选址边界。
function smoothClosedPoly(points, rounds = 1) {
  let out = points.map(p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z]);
  for (let r = 0; r < rounds; r++) {
    const next = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      next.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]);
      next.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
    }
    out = next;
  }
  return out;
}
function groundShape(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z));
  shape.closePath();
  return shape;
}
function groundFanGeometry(points, cx, cz, y) {
  const pos = [cx, y, cz], idx = [];
  for (const [x, z] of points) pos.push(x, y, z);
  let sign = 0;
  for (let i = 1; i < points.length - 1 && !sign; i++) {
    const [bx, bz] = points[i], [dx, dz] = points[i + 1];
    sign = (bz - cz) * (dx - cx) - (bx - cx) * (dz - cz);
  }
  for (let i = 0; i < points.length; i++) {
    const a = 1 + i, b = 1 + (i + 1) % points.length;
    if (sign >= 0) idx.push(0, a, b); else idx.push(0, b, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function indexDeck(samples, half) {
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const seg = { a, b, half };
    for (let x = Math.floor((Math.min(a.x,b.x)-half)/96); x <= Math.floor((Math.max(a.x,b.x)+half)/96); x++)
      for (let z = Math.floor((Math.min(a.z,b.z)-half)/96); z <= Math.floor((Math.max(a.z,b.z)+half)/96); z++) {
        const k = x*1024+z;
        if (!BRIDGE_DECKS.has(k)) BRIDGE_DECKS.set(k, []);
        BRIDGE_DECKS.get(k).push(seg);
      }
  }
}
export function bridgeElevationAt(x, z) {
  const segments = BRIDGE_DECKS.get(Math.floor(x/96)*1024+Math.floor(z/96));
  if (!segments) return 0;
  let best = Infinity, height = 0;
  for (const {a,b,half} of segments) {
    const dx=b.x-a.x, dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    const d=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2;
    if (d<half*half && d<best) { best=d; height=a.y+(b.y-a.y)*t; }
  }
  return height;
}

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function mulberry32(a) {
  a >>>= 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------------------
// 1. 1024×1024 无缝手绘水彩草地（RepeatWrapping，可平铺，近看仍是细腻草叶）
// ---------------------------------------------------------------------------
export function buildGrassTexture(season = 0, maxAniso = 4) {
  const S = 1024;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const bases = ['#70b95d', '#5ba95a', '#b59b4f', '#b8ced3'];
  const light = ['#a8df7b', '#93d471', '#dfbe68', '#e0ede8'];
  const dark = ['#3f8747', '#397e46', '#746c32', '#71908d'];
  const base = bases[season] || bases[0];
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const rnd = mulberry32(9187 + season * 131);

  // 所有绘制的元素在边缘附近都补画 8 个环绕副本 → 平铺绝对无缝
  const wrapped = (x, y, r, fn) => {
    for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
      const px = x + ix * S, py = y + iy * S;
      if (px + r < 0 || px - r > S || py + r < 0 || py - r > S) continue;
      fn(px, py);
    }
  };

  // 大块水彩晕染
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S, y = rnd() * S, r = 70 + rnd() * 180;
    const c = i % 3 === 0 ? light[season] : dark[season];
    wrapped(x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, r * .08, px, py, r);
      gr.addColorStop(0, c + '44'); gr.addColorStop(.6, c + '18'); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    });
  }
  // 修剪草皮后的小色块 / 干草片区
  for (let i = 0; i < 240; i++) {
    const x = rnd() * S, y = rnd() * S, w = 10 + rnd() * 46, h = 4 + rnd() * 14;
    g.save(); g.translate(x, y); g.rotate((rnd() - .5) * .6);
    g.fillStyle = (i % 3 ? light[season] : dark[season]) + (i % 2 ? '2e' : '20');
    g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.fill(); g.restore();
  }
  // 细密草叶：一根根画，近景放大后仍有叶脉层次
  for (let i = 0; i < 9200; i++) {
    const x = rnd() * S, y = rnd() * S;
    const len = 4 + rnd() * 9, ang = -Math.PI / 2 + (rnd() - .5) * 1.0;
    const col = i % 5 === 0 ? light[season] : i % 3 === 0 ? dark[season] : (season === 2 ? '#96924a' : '#57995a');
    wrapped(x, y, len, (px, py) => {
      g.strokeStyle = col + (i % 4 === 0 ? '77' : '55');
      g.lineWidth = .8 + rnd() * .9;
      g.beginPath(); g.moveTo(px, py);
      g.quadraticCurveTo(px + Math.cos(ang) * len * .5 + 2, py + Math.sin(ang) * len * .5, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      g.stroke();
    });
  }
  // 微花斑
  for (let i = 0; i < 430; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1.2 + rnd() * 2.2;
    const col = i % 4 === 0 ? '#fff6c9' : i % 4 === 1 ? '#ffc3d9' : i % 4 === 2 ? '#fffbee' : '#acd4ff';
    wrapped(x, y, r * 3, (px, py) => {
      g.fillStyle = col;
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * TAU;
        g.beginPath(); g.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, r * .75, 0, TAU); g.fill();
      }
      g.fillStyle = '#f2c34b'; g.beginPath(); g.arc(px, py, r * .7, 0, TAU); g.fill();
    });
  }
  // 小石子/落花
  for (let i = 0; i < 220; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1 + rnd() * 1.6;
    g.fillStyle = i % 2 ? 'rgba(242,238,215,.55)' : 'rgba(101,114,85,.32)';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(TEX_W / 286, TEX_H / 286);
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 2. GLSL 精品风格化水体：柔和浅滩透明渐变 + 天空菲涅尔光泽 + 无接缝自然波光
// ---------------------------------------------------------------------------
const waterVertex = /* glsl */`
  attribute float aEdge;
  attribute float aFade;
  attribute vec2 aFlow;
  varying vec3 vW;
  varying float vEdge;
  varying float vFade;
  varying vec2 vFlow;
  void main(){
    vW = position;
    vEdge = aEdge;
    vFade = aFade;
    vFlow = aFlow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const waterFragment = /* glsl */`
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uFoam;
  uniform float uCurrent;
  varying vec3 vW;
  varying float vEdge;
  varying float vFade;
  varying vec2 vFlow;
  void main(){
    float t = uTime * 0.36;
    // 柔和双层自然涟漪（彻底移除塑料斜条纹）
    float w1 = sin(vW.x * 0.015 + t + cos(vW.z * 0.012 - t * 0.6) * 1.4);
    float w2 = cos(vW.z * 0.019 - t * 0.85 + sin(vW.x * 0.014 + t * 0.4) * 1.3);
    float w3 = sin((vW.x * 0.7 - vW.z * 0.7) * 0.026 + t * 1.1);
    float wave = (w1 + w2 + w3) / 3.0;
    float downstream = vFlow.y - uTime * 23.0;
    float ripples = sin(downstream * 0.23 + sin(vFlow.x * 33.0) * 2.2);
    float streak = sin(vFlow.x * 35.0 + sin(downstream * 0.021) * 1.8)
      * cos(downstream * 0.057 + vFlow.x * 71.0);
    wave = mix(wave, wave * 0.44 + ripples * 0.29 + streak * 0.27, uCurrent);

    // 湖心深碧 → 浅滩清透薄荷蓝的平滑过渡
    float depthT = smoothstep(0.05, 0.88, vEdge);
    vec3 baseCol = mix(uDeep, uShallow, clamp(depthT * 0.78 + wave * 0.14 + 0.12, 0.0, 1.0));

    // 视线菲涅尔天空镜面反光（斜看水面有通透高级光泽）
    vec3 V = normalize(cameraPosition - vW);
    vec3 N = normalize(vec3(wave * 0.08, 1.0, (w2 - w1) * 0.06));
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 col = mix(baseCol, uSky, fresnel * 0.27);

    // 柔和日光/月光细碎波点高光
    float spark = pow(max(0.0, wave * 0.5 + 0.5), 18.0);
    col += mix(vec3(0.95, 0.98, 1.0), vec3(0.62, 0.78, 1.0), uNight) * spark * 0.36;

    // 岸边柔和白沫（仅贴近水岸极细一层，自然不生硬）
    float foam = smoothstep(0.84, 0.98, vEdge) * (0.35 + 0.32 * sin(t * 1.7 + vW.x * 0.04 + vW.z * 0.035));
    col = mix(col, uFoam, foam * 0.32);

    col *= mix(1.0, 0.62, uNight);
    // 最外圈柔化透明过渡到鹅卵石浅滩 + 溪流湖口平滑渐隐防双层叠色
    float alpha = (0.97 - smoothstep(0.71, 1.0, vEdge) * 0.62) * vFade;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeWaterMaterial(kind = 'lake') {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uCurrent: { value: kind === 'stream' ? 1 : 0 },
      uDeep: { value: new THREE.Color(0x236878) },
      uShallow: { value: new THREE.Color(0x72b5ad) },
      uSky: { value: new THREE.Color(0xbde4f8) },
      uFoam: { value: new THREE.Color(0xeefcf9) },
    },
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// 湖面：放射状网格，aEdge 0=湖心 1=岸边（用于浅滩渐变与岸边白沫）
function lakeGeometry() {
  const lk = mainIsland.lake;
  const RING = 18, SEG = 96;
  const pos = [], edge = [], idx = [];
  const cr = Math.cos(lk.rot), sr = Math.sin(lk.rot);
  const put = (f, a) => {
    const ex = lk.rx * Math.cos(a), ey = lk.ry * Math.sin(a);
    pos.push(lk.x + ex * cr * f - ey * sr * f, WATER_Y, lk.y + ex * sr * f + ey * cr * f);
    edge.push(f);
  };
  put(0, 0);
  for (let r = 1; r <= RING; r++) for (let s = 0; s < SEG; s++) put(r / RING, s / SEG * TAU);
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + s, 1 + (s + 1) % SEG);
  for (let r = 1; r < RING; r++) {
    for (let s = 0; s < SEG; s++) {
      const a = 1 + (r - 1) * SEG + s, b = 1 + (r - 1) * SEG + (s + 1) % SEG;
      const c = a + SEG, d = b + SEG;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setAttribute('aFade', new THREE.Float32BufferAttribute(new Float32Array(edge.length).fill(1), 1));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Float32Array(edge.length * 2), 2));
  geo.setIndex(idx);
  return geo;
}

// 通用曲线采样（CatmullRom 样条），使用 getSpacedPoints 让路宽、虚线节奏均匀
export function sampleCurve(points, spacing = 14, lift = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, lift, y)), false, 'centripetal');
  const len = curve.getLength();
  const count = Math.max(20, Math.ceil(len / spacing));
  return curve.getSpacedPoints(count);
}

// 溪流：沿 mainIsland.stream 的带边属性水带
// 在崖边让每列顶点落到真实岛边。瀑布复用同一排顶点。
function streamFlow() {
  const pts = riverProfile, n=pts.length;
  const widths=pts.map(p=>p.halfWidth);
  const frames = pts.map((p, i) => {
    const before = pts[Math.max(0, i - 1)], after = pts[Math.min(n - 1, i + 1)];
    const tx = after.x - before.x, tz = after.z - before.z, length = Math.hypot(tx, tz) || 1;
    return {x:p.x, z:p.z, nx:tz / length, nz:-tx / length, tx:tx / length, tz:tz / length};
  });
  // ponytail: 岛固定且只有一条河，出口每列用二分求岸线交点。
  function lip(offset) {
    const f = frames.at(-1), x = f.x + f.nx * offset, z = f.z + f.nz * offset;
    let inside = -128, outside = 128;
    for (let k = 0; k < 16; k++) {
      const d = (inside + outside) * .5;
      if (islandAt(x + f.tx * d, z + f.tz * d)) inside = d;
      else outside = d;
    }
    return [x + f.tx * inside, z + f.tz * inside];
  }
  function point(row, offset) {
    const f = frames[row], x = f.x + f.nx * offset, z = f.z + f.nz * offset;
    const blend = Math.max(0, 1 - (n - 1 - row) / 5);
    if (!blend) return [x,z];
    const fEnd = frames.at(-1), [lx,lz] = lip(offset);
    return [x + (lx - fEnd.x - fEnd.nx * offset) * blend, z + (lz - fEnd.z - fEnd.nz * offset) * blend];
  }
  return { pts, widths, point, lip, outlet:frames.at(-1) };
}
const STREAM_COLUMNS = [-1,-.82,-.52,0,.52,.82,1];
function streamGeometry({pts,widths,point}, bank = false, season = 0) {
  const pos = [], edge = [], fade = [], flow = [], idx = [], colors = [];
  const wetSand = new THREE.Color(season === 3 ? 0x9caeaa : 0x93866c);
  const drySand = new THREE.Color(season === 3 ? 0xc2cec4 : 0xb8ac89);
  let distance = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) distance += Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
    for (const u of STREAM_COLUMNS) {
      const width = widths[i] + (bank ? 13 + 3 * Math.sin(i * .52) : 0);
      const [x,z] = point(i, width * u);
      pos.push(x, bank ? .09 : WATER_Y, z);
      edge.push(Math.abs(u));
      fade.push(Math.min(1, i / 4));
      flow.push(u, distance);
      if (bank) {
        const color = wetSand.clone().lerp(drySand, Math.abs(u) ** 1.45);
        const taper = Math.min(1, (pts.length - 1 - i) / 3);
        colors.push(color.r, color.g, color.b, Math.min(1, i / 5) * (1 - Math.abs(u) ** 14) * taper);
      }
    }
  }
  const cols = STREAM_COLUMNS.length;
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + cols;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  if (bank) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(idx);
  if (bank) geo.computeVertexNormals();
  return geo;
}

const waterfallVert = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const waterfallFrag = /* glsl */`
  uniform float uTime; uniform float uNight;
  varying vec2 vUv;
  void main(){
    float x = vUv.x, y = vUv.y;
    float flow = y * 35.0 - uTime * 8.0;
    float strand = sin(x * 61.0 + sin(flow * .24 + x * 13.0) * 1.8);
    float spray = sin(x * 127.0 - flow) * cos(x * 49.0 + flow * .52);
    float eddies = sin(x * 18.0 + sin(flow * .18) + flow * .31);
    float foam = smoothstep(-.12, .91, strand * .38 + spray * .36 + eddies * .26);
    vec3 col = mix(vec3(.15,.43,.50), vec3(.76,.89,.91), foam * .78 + y * .22);
    float side = smoothstep(0.0, .13, min(x, 1.0 - x));
    float fade = 1.0 - smoothstep(.77, 1.0, y + spray * .025);
    col *= mix(1.0, .58, uNight);
    gl_FragColor = vec4(col, (.61 + foam * .29) * side * fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function waterfallGeometry(stream) {
  const { outlet, widths, lip } = stream, rows = 29, cols = 17;
  const pos = [], uv = [], idx = [];
  for (let r = 0; r < rows; r++) {
    const depth = r / (rows - 1);
    for (let c = 0; c < cols; c++) {
      const across = c / (cols - 1), offset = (across * 2 - 1) * widths.at(-1);
      const [x,z] = lip(offset);
      const forward = 28 * Math.sqrt(depth) + 47 * depth;
      const spread = offset * .38 * depth;
      pos.push(x + outlet.tx * forward + outlet.nx * spread, WATER_Y - 575 * depth,
        z + outlet.tz * forward + outlet.nz * spread);
      uv.push(across, depth);
      if (r && c) {
        const d = r * cols + c, a = d - cols - 1;
        idx.push(a, a + 1, d - 1, a + 1, d, d - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// ---------------------------------------------------------------------------
// 3. 地面 / 悬崖 / 水 / 瀑布
// ---------------------------------------------------------------------------
export function createGround(season, maxAniso) {
  const group = new THREE.Group();
  group.userData.kind = 'ground';
  const waterMat = makeWaterMaterial('lake');
  const streamMat = makeWaterMaterial('stream');
  const waterMats = [waterMat, streamMat];
  const fallMats = [];

  // 岛顶草地
  const poly = smoothClosedPoly(mainIsland.poly, 1);
  const shape = groundShape(poly);
  const topGeo = new THREE.ShapeGeometry(shape);
  topGeo.rotateX(-Math.PI / 2);
  const pos = topGeo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) - TEX_X0) / TEX_W;
    uvs[i * 2 + 1] = 1 - (pos.getZ(i) - TEX_Y0) / TEX_H;
  }
  topGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const grassTex = buildGrassTexture(season, maxAniso);
  const bumpCv = document.createElement('canvas'); bumpCv.width = 256; bumpCv.height = 256;
  const bctx = bumpCv.getContext('2d');
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 96 + ((i * 73) % 64);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect((i * 197) % 256, (i * 131 + ((i >> 4) * 17)) % 256, 2, 2);
  }
  const grassBump = new THREE.CanvasTexture(bumpCv);
  grassBump.wrapS = grassBump.wrapT = THREE.RepeatWrapping; grassBump.repeat.set(18, 18);
  const topMat = new THREE.MeshStandardMaterial({ map: grassTex, bumpMap: grassBump, bumpScale: 1.4, roughness: .94, metalness: 0 });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.name = 'ground-top';
  group.add(topMesh);

  // 湖岸沙地 + 溪流岸边（明确分层高度 y=0.08/0.09 < WATER_Y=0.28，彻底消除 Z-fighting 闪烁与马赛克边缘）
  {
    const lk = mainIsland.lake;
    const sandPoints = [];
    const cr = Math.cos(lk.rot), sr = Math.sin(lk.rot);
    const n = 96;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, rim = 24 + Math.sin(a * 5 + 1) * 8 + Math.sin(a * 9) * 4;
      const ex = (lk.rx + rim) * Math.cos(a), ey = (lk.ry + rim) * Math.sin(a);
      const px = lk.x + ex * cr - ey * sr, pz = lk.y + ex * sr + ey * cr;
      sandPoints.push([px, pz]);
    }
    const sandShape = groundShape(smoothClosedPoly(sandPoints, 1));
    const sg = new THREE.ShapeGeometry(sandShape); sg.rotateX(-Math.PI / 2);
    const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: season === 3 ? 0xc2cec4 : 0xb8ac89, roughness: 1 }));
    sm.position.y = .08; sm.receiveShadow = true; group.add(sm);
  }

  // 分层浮空岩壁（修正 extrude 朝向，之前的 z 镜像会让崖壁错位）
  const strata = [
    { depth: 64, scale: 1.006, yTop: -3, color: 0x4f8b52 },
    { depth: 112, scale: .985, yTop: -62, color: 0xc1a78a },
    { depth: 152, scale: .932, yTop: -168, color: 0x9c8674 },
    { depth: 172, scale: .845, yTop: -308, color: 0x7e6f6c },
    { depth: 142, scale: .69, yTop: -468, color: 0x625b68 },
  ];
  for (const [i,s] of strata.entries()) {
    // 崖顶岩层在出水口内退，水帘紧贴草皮边缘翻下。
    const cliffShape = i === 0 ? new THREE.Shape(poly.map(([x,z]) => {
      const [fx,fz] = mainIsland.stream.at(-1), d = Math.hypot(x - fx, z - fz), [nx,nz] = mainIsland.fallNormal;
      const recess = 32 * Math.max(0, 1 - d / 240);
      return new THREE.Vector2(x - nx * recess, -z + nz * recess);
    })) : shape;
    const ext = new THREE.ExtrudeGeometry(cliffShape, { depth: s.depth, bevelEnabled: false });
    ext.rotateX(-Math.PI / 2);           // shape y(-z) → 世界 z；深度落在 y 轴上
    ext.scale(s.scale, 1, s.scale);
    ext.translate(0, s.yTop - s.depth, 0);
    const m = new THREE.Mesh(ext, new THREE.MeshStandardMaterial({ color: s.color, roughness: .97, metalness: 0 }));
    m.receiveShadow = false; m.castShadow = false; group.add(m);
  }

  // 湖面与溪流
  const stream = streamFlow();
  const sb = new THREE.Mesh(streamGeometry(stream, true, season), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  sb.receiveShadow = true; sb.renderOrder = 2; group.add(sb);
  const lakeMesh = new THREE.Mesh(lakeGeometry(), waterMat);
  lakeMesh.renderOrder = 3; lakeMesh.name = 'lake-water'; group.add(lakeMesh);
  const streamMesh = new THREE.Mesh(streamGeometry(stream), streamMat);
  streamMesh.renderOrder = 4; streamMesh.name = 'stream-water'; group.add(streamMesh);

  // 东南崖口 3D 瀑布水帘
  {
    const fm = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: waterfallVert, fragmentShader: waterfallFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    fallMats.push(fm);
    const fall = new THREE.Mesh(waterfallGeometry(stream), fm);
    fall.name = 'waterfall'; fall.renderOrder = 5;
    group.add(fall);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d'), glow = ctx.createRadialGradient(32,32,3,32,32,32);
    glow.addColorStop(0,'rgba(222,246,248,.39)');
    glow.addColorStop(.56,'rgba(214,239,244,.17)');
    glow.addColorStop(1,'rgba(205,234,243,0)');
    ctx.fillStyle = glow; ctx.fillRect(0,0,64,64);
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthWrite:false }));
    const [x,z] = stream.lip(0), {tx,tz} = stream.outlet;
    mist.position.set(x + tx * 77, -534, z + tz * 77);
    mist.scale.set(208, 112, 1); mist.renderOrder = 6; group.add(mist);
  }

  return { group, waterMats, fallMats };
}

// ---------------------------------------------------------------------------
// 4. 纯 3D 矢量弯路：路缘石 0.12 → 暖米人行道 0.22 → 沥青 0.32 → 标线 0.42
// ---------------------------------------------------------------------------
const ROAD_STYLE = {
  avenue: { half: 31.0, walk: 12.0, curb: 2.2 },
  street: { half: 25.0, walk: 10.5, curb: 2.0 },
  bridge: { half: 31.0, walk: 10.0, curb: 2.0 },
};

function roadNormal(samples, i) {
  const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1;
  return [dz / length, -dx / length];
}

function stripGeo(samples, offA, offB, yAdd = 0) {
  const n = samples.length;
  const pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const [nx, nz] = s.roadNormal || roadNormal(samples, i);
    pos[i * 6] = s.x + nx * offA; pos[i * 6 + 1] = s.y + yAdd; pos[i * 6 + 2] = s.z + nz * offA;
    pos[i * 6 + 3] = s.x + nx * offB; pos[i * 6 + 4] = s.y + yAdd; pos[i * 6 + 5] = s.z + nz * offB;
  }
  const idx = new Uint32Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.set([a, c, b, b, c, d], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

function vstripGeo(samples, offset, yBottom, yTop) {
  const n = samples.length;
  const pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const p0 = samples[Math.max(0, i - 1)], p1 = samples[Math.min(n - 1, i + 1)];
    const dx = p1.x - p0.x, dz = p1.z - p0.z, l = Math.hypot(dx, dz) || 1;
    const nx = dz / l, nz = -dx / l, s = samples[i];
    pos[i * 6] = s.x + nx * offset; pos[i * 6 + 1] = s.y + yBottom; pos[i * 6 + 2] = s.z + nz * offset;
    pos[i * 6 + 3] = s.x + nx * offset; pos[i * 6 + 4] = s.y + yTop; pos[i * 6 + 5] = s.z + nz * offset;
  }
  const idx = new Uint32Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

// 一段曲线上的虚线（每隔几个采样取一段）
function dashGeos(samples, halfW, yAdd, onEvery = 3) {
  const list = [];
  for (let i = 0; i + 1 < samples.length; i++) {
    if (Math.floor(i / onEvery) % 2 === 1) continue;
    const sub = [samples[i], samples[i + 1]];
    list.push(stripGeo(sub, -halfW, halfW, yAdd));
  }
  return list;
}

function roadApproaches() {
  const junctions = new Map();
  const roads = CURVED_ROADS.map(road => {
    const points = sampleCurve(road.pts, 11, .55);
    for (let i = 0; i < points.length; i++) points[i].roadNormal = roadNormal(points, i);
    const style = ROAD_STYLE[road.kind] || ROAD_STYLE.street;
    const approaches = [false, true].map(end => {
      const [x, z] = end ? road.pts.at(-1) : road.pts[0];
      const probe = end ? points.at(-2) : points[1];
      const approach = { end, angle: Math.atan2(probe.z - z, probe.x - x), style, points, x, z };
      const key = [x, z].join(',');
      if (!junctions.has(key)) junctions.set(key, []);
      junctions.get(key).push(approach);
      return approach;
    });
    return { road, style, points, approaches };
  });
  for (const arms of junctions.values()){
    for (const arm of arms) {
      let endClearance = 46;
      for (const other of arms) {
        if (other === arm) continue;
        const angle = Math.acos(Math.cos(arm.angle - other.angle));
        const full = Math.max(
          arm.style.half + arm.style.walk + arm.style.curb,
          other.style.half + other.style.walk + other.style.curb
        );
        endClearance = Math.max(endClearance, (full + 5) / Math.max(.21, Math.tan(angle * .5)));
      }
      const count = arm.points.length - 1;
      const steps = Math.min(Math.floor(count / 3), Math.ceil(endClearance / 11));
      arm.cut = arm.end ? count - steps : steps;
    }
  }
  return { roads, junctions };
}

export function createRoadNetwork() {
  const group = new THREE.Group();
  const batches = new Map();
  const add = (key, geo, mat, opts = {}) => {
    if (!batches.has(key)) batches.set(key, { list: [], mat: mat });
    batches.get(key).list.push(geo);
  };
  const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, metalness: 0, ...opts });
  const asphaltMat = M(0x4b5159, { roughness: .94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const sidewalkMat = M(0xdfd0ad, { roughness: .97, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const curbMat = M(0xbfb39c, { roughness: .95, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  const yellowMat = M(0xe7c255, { roughness: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const whiteMat = M(0xf2f1e6, { roughness: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const bridgeBaseMat = M(0x5b6068, { roughness: .95 });
  const bridgeStoneMat = M(0xd8cfbb, { roughness: .9 });
  const bridgeUnderMat = M(0x6e6a61, { roughness: .96 });

  // 每种路 = 独立缓存采样（高于水面 0.55；遇溪流自动拱起为过水石桥并写入 BRIDGE_DECKS）
  BRIDGE_DECKS.clear();
  // 路口和各支路使用同一组端点。夹角越小，越早收起人行道。
  const { roads, junctions } = roadApproaches();
  for (const { road:rd, style:st, points:samples, approaches:[start,end] } of roads) {
    if (rd.kind === 'bridge') continue;
    // 检测哪些采样点跨过溪流/水岸，做平滑 5 格高斯平滑拱起，确保任何马路绝不在水下！
    const wet = samples.map(s => isInWater(s.x, s.z, 18) ? 1 : 0);
    let hasWet = wet.some(v => v > 0);
    for (let i = 0; i < samples.length; i++) {
      let lift = 0;
      if (hasWet) {
        let acc = 0, wt = 0;
        for (let k = -5; k <= 5; k++) {
          const j = i + k;
          if (j >= 0 && j < samples.length) {
            const w0 = 1 - Math.abs(k) / 6;
            acc += wet[j] * w0; wt += w0;
          }
        }
        lift = (acc / Math.max(1, wt)) * 6.5;
      }
      samples[i].y = .55 + lift * Math.min(1,Math.max(0,Math.min(i-start.cut,end.cut-i)-1)/4);
    }
    indexDeck(samples, st.half + st.walk + st.curb);
    const lane = samples.slice(start.cut,end.cut+1), marks = lane.slice(4,-4);
    add('asphalt', stripGeo(lane, -st.half, st.half), asphaltMat);
    add('sidewalk', stripGeo(lane, -st.half - st.walk, -st.half), sidewalkMat);
    add('sidewalk', stripGeo(lane, st.half, st.half + st.walk), sidewalkMat);
    add('curb', stripGeo(lane, -st.half - st.walk - st.curb, -st.half - st.walk), curbMat);
    add('curb', stripGeo(lane, st.half + st.walk, st.half + st.walk + st.curb), curbMat);
    if (hasWet) {
      add('bridgeUnder', stripGeo(samples, -st.half - st.walk, st.half + st.walk, -2.6), bridgeUnderMat);
    }
    if (rd.kind === 'avenue') {
      // 双黄线沿中心连续
      add('yellow', stripGeo(marks, -1.9, -.6, .105), yellowMat);
      add('yellow', stripGeo(marks, .6, 1.9, .105), yellowMat);
    } else {
      for (const g of dashGeos(marks, 1.25, .105, 2)) add('white', g, whiteMat);
    }

  }

  // —— 跨湖石拱桥 / 高架桥：CatmullRomCurve3 3D 中心曲线（连续，不再有阶梯）——
  for (const { road:rd, style, points:base, approaches:[start,end] } of roads) {
    if (rd.kind !== 'bridge') continue;
    const N = base.length - 1;
    const samples = base.map((p, i) => {
      const t = Math.max(0,Math.min(1,(i-start.cut)/(end.cut-start.cut)));
      p.y = .55 + Math.pow(Math.sin(Math.PI * t), 1.25) * 26;
      return p;
    });
    const {half,walk,curb} = style;
    const top = half + walk, full = top + curb;
    const lane = samples.slice(start.cut,end.cut+1), marks = lane.slice(4,-4);
    // 桥面、桥腹、侧梁
    add('bridgeAsphalt', stripGeo(lane, -half, half), bridgeBaseMat);
    add('bridgeWalk', stripGeo(lane, -top, -half), bridgeStoneMat);
    add('bridgeWalk', stripGeo(lane, half, top), bridgeStoneMat);
    add('bridgeCurb', stripGeo(lane, -full, -top), bridgeStoneMat);
    add('bridgeCurb', stripGeo(lane, top, full), bridgeStoneMat);
    add('bridgeUnder', stripGeo(lane, -full, full, -5.5), bridgeUnderMat);
    add('bridgeUnder', vstripGeo(lane, -full, -5.5, 0), bridgeUnderMat);
    add('bridgeUnder', vstripGeo(lane, full, -5.5, 0), bridgeUnderMat);
    // 双黄线在斑马线前终止
    add('bridgeYellow', stripGeo(marks, -1.9, -.6, .105), yellowMat);
    add('bridgeYellow', stripGeo(marks, .6, 1.9, .105), yellowMat);

    // 弧形石护栏：起止两端各回缩 5 格采样（~55 单位），绝不伸进环岛斑马线与交叉路口！
    const railSamples = lane.slice(4, -4);
    for (const sgn of [-1, 1]) {
      const o = sgn * (full - 1.3);
      add('bridgeRail', vstripGeo(railSamples, o, 0.6, 11.5), bridgeStoneMat);
      add('bridgeRail', vstripGeo(railSamples, o - sgn * 1.6, 0, 11.5), bridgeStoneMat);
      const cap = railSamples.map(p => { const c = p.clone(); c.y += 11.5; return c; });
      add('bridgeRail', stripGeo(cap, o - 1.6 * sgn, o, 0), bridgeStoneMat);
    }
    // 缓存桥体 3D 采样供桥上行人/车辆/宠物实时抬升高度（彻底防穿模掉水里！）
    indexDeck(samples, full);
    // 流线拱形桥墩
    for (const frac of [.26, .5, .74]) {
      const i = Math.round(frac * N), p = samples[i];
      if (p.y < 3) continue;
      const p0 = samples[Math.max(0, i - 1)], p1 = samples[Math.min(N, i + 1)];
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const h = Math.max(4, p.y - 5.5);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(full * 1.55, h, 14), bridgeStoneMat);
      pier.position.set(p.x, h / 2 - .2, p.z); pier.rotation.y = yaw; pier.castShadow = true;
      pier.userData.tmp = true; group.add(pier);
    }
    // 栏板望柱：严格落在回缩后的护栏范围内
    const dummies = [];
    for (let i = start.cut + 4; i < end.cut - 4; i += 5) {
      for (const sgn of [-1, 1]) {
        const p0 = samples[i - 1], p1 = samples[i + 1], dx = p1.x - p0.x, dz = p1.z - p0.z, l = Math.hypot(dx, dz) || 1;
        const nx = dz / l, nz = -dx / l, s = samples[i], off = sgn * (full - .6);
        dummies.push([s.x + nx * off, s.y + 12.4, s.z + nz * off]);
      }
    }
    if (dummies.length) {
      const pg = new THREE.CylinderGeometry(1.3, 1.6, 5.2, 5);
      const pm = new THREE.MeshStandardMaterial({ color: 0xe6ddc9, roughness: .9 });
      const posts = new THREE.InstancedMesh(pg, pm, dummies.length);
      const dm = new THREE.Object3D();
      dummies.forEach((d, i) => { dm.position.set(d[0], d[1], d[2]); dm.updateMatrix(); posts.setMatrixAt(i, dm.matrix); });
      posts.castShadow = true; group.add(posts);
    }
  }

  for (const arms of junctions.values()) {
    const {x,z}=arms[0];
    const mouths=arms.map(({ points, cut, style }) => {
      const p=points[cut],[nx,nz]=p.roadNormal,heading=Math.atan2(p.z-z,p.x-x);
      const sidesAt=extent=>[-1,1].map(side=>{
        const px=p.x+nx*extent*side,pz=p.z+nz*extent*side,angle=Math.atan2(pz-z,px-x)-heading;
        return {x:px,z:pz,angle:heading+Math.atan2(Math.sin(angle),Math.cos(angle))};
      }).sort((a,b)=>a.angle-b.angle);
      return {heading,half:sidesAt(style.half),walk:sidesAt(style.half+style.walk),curb:sidesAt(style.half+style.walk+style.curb),full:style.half+style.walk+style.curb};
    }).sort((a,b)=>a.heading-b.heading);
    const perimeterFor=key=>{
      const out=[],extra=key==='curb'?10:key==='walk'?6:0;
      for(let i=0;i<mouths.length;i++){
        const m=mouths[i],[left,right]=m[key],nm=mouths[(i+1)%mouths.length],next=nm[key][0],nextA=next.angle+(i+1===mouths.length?TAU:0);
        out.push([left.x,left.z],[right.x,right.z]);
        const gap=nextA-right.angle;
        if(gap>.25){
          const midA=right.angle+gap*.5,r0=Math.hypot(right.x-x,right.z-z),r1=Math.hypot(next.x-x,next.z-z);
          const cr=Math.max(r0,r1,44+extra)+2,cx=x+Math.cos(midA)*cr,cz=z+Math.sin(midA)*cr;
          for(let k=1;k<=7;k++){const t=k/8,u=1-t;out.push([u*u*right.x+2*u*t*cx+t*t*next.x,u*u*right.z+2*u*t*cz+t*t*next.z])}
        }
      }
      return out;
    };
    // 端点精确落在道路切面上，拉大层高并配合 polygonOffset 彻底杜绝远景 Z-fighting 闪烁。
    for(const [key,y,mat,cls] of [['curb',.58,curbMat,'junction-curb'],['walk',.78,sidewalkMat,'junction-sidewalk'],['half',.98,asphaltMat,'junction']]){
      add(cls,groundFanGeometry(perimeterFor(key),x,z,y),mat);
    }
  }
  for (const {style,approaches} of roads) {
    for(const {end,cut,points,x,z} of approaches){
      if(!trafficLights.some(l=>l.x===x&&l.y===z)) continue;
      const p=points[cut+(end?-2:2)], [nx,nz]=p.roadNormal;
      const yaw=Math.atan2(-nz,nx);
      for(let k=-2;k<=2;k++){
        const stripe=new THREE.PlaneGeometry(style.half*2-3,1.75);
        stripe.rotateX(-Math.PI/2);stripe.rotateY(yaw);
        stripe.translate(p.x+Math.sin(yaw)*k*3,p.y+.12,p.z+Math.cos(yaw)*k*3);
        add('crosswalk',stripe,whiteMat);
      }
    }
  }

  // 合并：每类材质 1 个 Mesh（原本上百次 draw call → ~10）
  for (const [key, b] of batches) {
    if (!b.list.length) continue;
    const merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    if (!merged) { for (const g of b.list) { const m = new THREE.Mesh(g, b.mat); m.receiveShadow = true; group.add(m); } continue; }
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.receiveShadow = true; mesh.name = 'road-' + key;
    if (key.includes('yellow') || key.includes('white')) mesh.renderOrder = 2;
    group.add(mesh);
  }

  return group;
}

// ---------------------------------------------------------------------------
// 5. 路灯 / 信号灯 / 植被（InstancedMesh 合批）
// ---------------------------------------------------------------------------
export function streetFurnitureSites(roads) {
  const roadSurfaces = roads.children.filter(m => ['road-asphalt','road-bridgeAsphalt','road-junction'].includes(m.name));
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
  const clear = (x,z) => !isInWater(x,z,30) && !!islandAt(x,z,35) &&
    [[0,0],[-3,0],[3,0],[0,-3],[0,3]].every(([dx,dz])=>{
      ray.ray.origin.set(x+dx,100,z+dz);
      return ray.intersectObjects(roadSurfaces,false).length===0;
    });
  const lampPts = [];
  const used = new Set();
  for (const rd of CURVED_ROADS) {
    if (rd.kind === 'bridge') continue;
    const ss = sampleCurve(rd.pts, 11, 0);
    const st = ROAD_STYLE[rd.kind] || ROAD_STYLE.street;
    let acc = 0;
    for (let i = 1; i < ss.length; i++) {
      acc += Math.hypot(ss[i].x - ss[i - 1].x, ss[i].z - ss[i - 1].z);
      if (acc < 190) continue; acc = 0;
      const p0 = ss[i - 1], p1 = ss[i];
      const dx = p1.x - p0.x, dz = p1.z - p0.z, l = Math.hypot(dx, dz) || 1;
      const nx = dz / l, nz = -dx / l;
      const off = st.half + st.walk * .55;
      for (const side of i%2?[1,-1]:[-1,1]){
        const lx = ss[i].x + nx * side * off, lz = ss[i].z + nz * side * off;
        const key = Math.round(lx / 70) + ',' + Math.round(lz / 70);
        if (used.has(key) || !clear(lx,lz)) continue;
        used.add(key);
        lampPts.push([lx, lz, nx * -side, nz * -side]);
        break;
      }
    }
  }
  const sigPts = [];
  for(const light of trafficLights){
    for(const r of [54,68,82,96,110]){
      let choice=null, best=Infinity;
      for(let k=0;k<24;k++){
        const a=k*TAU/24, x=light.x+Math.cos(a)*r, z=light.y+Math.sin(a)*r;
        const distance=nearestRoadInfo(x,z).dist;
        if(distance<26 || distance>=best || !clear(x,z) ||
           lampPts.some(([u,v])=>Math.hypot(u-x,v-z)<12)) continue;
        best=distance; choice={...light,mountX:x,mountZ:z};
      }
      if(choice){sigPts.push(choice);break;}
    }
  }
  return {lampPts,sigPts};
}

export function createNightStreet(roads) {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3c3936, roughness: .85, metalness: .15 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xaab3b5 });
  const {lampPts,sigPts}=streetFurnitureSites(roads);
  // 灯杆 (InstancedMesh)
  const poleGeo = new THREE.CylinderGeometry(1.15, 2.0, 48, 6);
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPts.length);
  poles.castShadow = true;
  const armGeo = new THREE.BoxGeometry(1.1, 1.1, 12);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, lampPts.length);
  const bulbGeo = new THREE.SphereGeometry(4.6, 8, 8);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPts.length);
  const dm = new THREE.Object3D();
  lampPts.forEach(([x, z, dx, dz], i) => {
    dm.position.set(x, 24, z); dm.rotation.set(0, 0, 0); dm.updateMatrix(); poles.setMatrixAt(i, dm.matrix);
    dm.position.set(x + dx * 5, 46.4, z + dz * 5); dm.rotation.set(0, Math.atan2(dx, dz), 0); dm.updateMatrix(); arms.setMatrixAt(i, dm.matrix);
    dm.position.set(x + dx * 10, 44.4, z + dz * 10); dm.updateMatrix(); bulbs.setMatrixAt(i, dm.matrix);
  });
  group.add(poles, arms, bulbs);

  // 地面暖光池（叠在地面上，夜晚亮起）
  const poolCv = document.createElement('canvas'); poolCv.width = poolCv.height = 128;
  const pc = poolCv.getContext('2d');
  const pg = pc.createRadialGradient(64, 64, 2, 64, 64, 62);
  pg.addColorStop(0, 'rgba(255,222,132,.50)'); pg.addColorStop(.5, 'rgba(255,202,102,.20)'); pg.addColorStop(1, 'rgba(255,190,90,0)');
  pc.fillStyle = pg; pc.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCv);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolGeo = new THREE.PlaneGeometry(120, 120); poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampPts.length);
  lampPts.forEach(([x, z], i) => { dm.position.set(x, .43, z); dm.rotation.set(0, 0, 0); dm.updateMatrix(); pools.setMatrixAt(i, dm.matrix); });
  pools.renderOrder = 4; group.add(pools);

  // 红绿灯：每灯一组三色球（InstancedMesh 用 instanceColor 动态切换）
  const sigPoleGeo = new THREE.CylinderGeometry(1.0, 1.4, 32, 5);
  const sigPole = new THREE.InstancedMesh(sigPoleGeo, poleMat, sigPts.length);
  const sigBoxGeo = new THREE.BoxGeometry(5.5, 13, 4.5);
  const sigBox = new THREE.InstancedMesh(sigBoxGeo, new THREE.MeshStandardMaterial({ color: 0x252b30, roughness: .6 }), sigPts.length);
  const ballGeo = new THREE.SphereGeometry(1.85, 6, 6);
  const ballMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sigBalls = new THREE.InstancedMesh(ballGeo, ballMat, sigPts.length * 3);
  sigPts.forEach((l, i) => {
    const x=l.mountX,z=l.mountZ;
    dm.rotation.set(0,0,0);
    dm.position.set(x, 16, z); dm.updateMatrix(); sigPole.setMatrixAt(i, dm.matrix);
    dm.position.set(x, 35, z); dm.updateMatrix(); sigBox.setMatrixAt(i, dm.matrix);
    dm.rotation.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      dm.position.set(x, 39.4 - k * 4.3, z + 2.5); dm.updateMatrix();
      sigBalls.setMatrixAt(i * 3 + k, dm.matrix);
    }
  });
  sigBalls.instanceMatrix.needsUpdate = true;
  group.add(sigPole, sigBox, sigBalls);

  return { group, lampPts, bulbMat, poolMat, sigPts, sigBalls, poolCv };
}

export function createVegetation(season, blockers = []) {
  const group = new THREE.Group();
  const blockedAt = (x,z,margin) => blockers.some(b =>
    Math.hypot(Math.max(b.min.x-x,0,x-b.max.x), Math.max(b.min.z-z,0,z-b.max.z)) < margin
  );
  // 森林、公园、湖岸是额外成簇区
  const clusters = [
    [-1905, -487, 340, 70], // 松风森林
    [mainIsland.lake.x, mainIsland.lake.y, 560, 30],
    [587, -300, 300, 40],   // 公园
    [-272, 18, 270, 20],    // 广场
    [1990, -934, 340, 26],
  ];
  for (let c = 0; c < 26; c++) {
    const a = hash01(c * 19 + 5) * TAU, r = 560 + hash01(c * 31 + 11) * 2500;
    clusters.push([Math.cos(a) * r * 1.1, Math.sin(a) * r * .82, 300, 10]);
  }
  const placements = [];
  for (let k = 0; k < 2600 && placements.length < 390; k++) {
    const cl = clusters[k % clusters.length];
    const ang = hash01(k * 29 + 3) * TAU, dist = hash01(k * 37 + 7) ** .72 * cl[2];
    const tx = Math.round(cl[0] + Math.cos(ang) * dist), tz = Math.round(cl[1] + Math.sin(ang) * dist);
    if (!islandAt(tx, tz, 80) || isInWater(tx, tz, 70)) continue;
    if (nearestRoadInfo(tx, tz).dist < 74) continue;
    if (placements.some(p => Math.hypot(p[0] - tx, p[1] - tz) < 56)) continue;
    const scale=.72+hash01(k*43)*.62, pine=k%7===3;
    // 复合树冠最外侧由偏心叶簇决定，保留 3 单位净距。
    if (blockedAt(tx,tz,(pine?18*1.2:14+17*1.15)*scale+3)) continue;
    placements.push([tx,tz,scale,pine]);
  }

  const trunkGeo = new THREE.CylinderGeometry(2.5, 4.8, 34, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x76543c, roughness: .95 });
  const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);
  trunk.castShadow = true; trunk.name='tree-trunks';
  const roundGeo = new THREE.IcosahedronGeometry(25, 1);
  const roundMat = new THREE.MeshStandardMaterial({ roughness: .86, flatShading: true });
  const pineGeo = new THREE.ConeGeometry(18, 50, 7);
  const pineMat = new THREE.MeshStandardMaterial({ roughness: .86, flatShading: true });
  const lobe = new THREE.DodecahedronGeometry(17, 0);
  const lobes = new THREE.InstancedMesh(lobe, roundMat, placements.length * 3);
  let li = 0;
  const crownA = new THREE.InstancedMesh(roundGeo, roundMat, placements.length);
  const crownB = new THREE.InstancedMesh(pineGeo, pineMat, placements.length * 3);
  crownA.castShadow = crownB.castShadow = true;
  crownA.name='tree-crown';crownB.name='pine-crowns';lobes.name='tree-lobes';
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  const pal = season === 2
    ? [0xd88a45, 0xc4653e, 0xb5783b, 0x7b8d45]
    : season === 3
      ? [0xd5e6e3, 0x9cb9b2, 0xe5f0ed, 0x7f9a94]
      : [0x5aa955, 0x478d55, 0x6cb75e, 0xa3c86a, 0xe8a0b8];
  const pinePal = season === 3 ? [0x6f9387, 0x88a79c] : season === 2 ? [0x7a8242, 0x8e7b3c] : [0x3e7c53, 0x4f8a58, 0x558e60];
  let ai = 0, bi = 0;
  placements.forEach(([x, z, s, isPine], i) => {
    dummy.position.set(x, 17 * s, z); dummy.scale.setScalar(s); dummy.rotation.set(0, i * 1.3, 0); dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
    if (isPine) {
      for (let k=0;k<3;k++) {
        dummy.position.set(x,(35+k*14)*s,z);
        dummy.scale.setScalar(s*(1.2-k*.21)); dummy.updateMatrix();
        crownB.setMatrixAt(bi,dummy.matrix);
        crownB.setColorAt(bi++,col.setHex(pinePal[i%pinePal.length]).multiplyScalar(.76+k*.17));
      }
    } else {
      const color = pal[i%pal.length];
      dummy.position.set(x,49*s,z); dummy.scale.set(.9*s,(.82+hash01(i)*.38)*s,.86*s); dummy.updateMatrix();
      crownA.setMatrixAt(ai,dummy.matrix);
      crownA.setColorAt(ai++,col.setHex(color).multiplyScalar(.8));
      for (let k=0;k<3;k++) {
        const a=i*1.73+k*2.094, r=(k===2?7:14)*s;
        dummy.position.set(x+Math.cos(a)*r,(47+k*8)*s,z+Math.sin(a)*r);
        dummy.scale.setScalar(s*(.83+hash01(3*i+k)*.32));dummy.updateMatrix();
        lobes.setMatrixAt(li,dummy.matrix);
        lobes.setColorAt(li++,col.setHex(color).multiplyScalar(.91+k*.14));
      }
    }
  });
  crownA.count = ai; crownB.count = bi;
  trunk.instanceMatrix.needsUpdate = true;
  crownA.instanceMatrix.needsUpdate = true; crownB.instanceMatrix.needsUpdate = true;
  if (crownA.instanceColor) crownA.instanceColor.needsUpdate = true;
  if (crownB.instanceColor) crownB.instanceColor.needsUpdate = true;
  lobes.count = li;
  group.add(trunk, crownA, crownB, lobes);

  // 草野微花（InstancedMesh，很低的面数）
  const flowerGeo = new THREE.OctahedronGeometry(1.5, 0);
  const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flowerN = 560;
  const flower = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerN);
  let fi = 0;
  for (let k = 0; k < 3000 && fi < flowerN; k++) {
    const x = Math.round((hash01(k * 71 + 3) - .5) * 5600), z = Math.round((hash01(k * 43 + 9) - .5) * 4000);
    if (!islandAt(x, z, 100) || isInWater(x, z, 75) || nearestRoadInfo(x, z).dist < 34) continue;
    if (blockedAt(x,z,72)) continue;
    dummy.position.set(x, 2.2, z); dummy.scale.setScalar(.8 + hash01(k * 13) * .6); dummy.rotation.set(0, k, 0); dummy.updateMatrix();
    flower.setMatrixAt(fi, dummy.matrix);
    flower.setColorAt(fi, col.setHex([0xfff1a8, 0xffb4d0, 0xffffff, 0xbbddff][k % 4])); fi++;
  }
  flower.count = fi; flower.instanceMatrix.needsUpdate = true; if (flower.instanceColor) flower.instanceColor.needsUpdate = true;
  group.add(flower);

  // 高草丛（细高锥形，近看有“风吹草低”的层次）+ 花丛灌木
  {
    const tuftGeo = new THREE.ConeGeometry(3.0, 15, 4);
    const tuftMesh = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), 520);
    let ti = 0;
    for (let k = 0; k < 6000 && ti < 520; k++) {
      const x = Math.round((hash01(k * 57 + 13) - .5) * 5900), z = Math.round((hash01(k * 53 + 23) - .5) * 4300);
      if (!islandAt(x, z, 100) || isInWater(x, z, 45) || nearestRoadInfo(x, z).dist < 38) continue;
      if (blockedAt(x,z,6)) continue;
      dummy.position.set(x, 7.2, z); dummy.scale.set(.7 + hash01(k * 19) * .8, .7 + hash01(k * 17) * .6, .7 + hash01(k * 29) * .8); dummy.rotation.set(0, k * 1.7, 0); dummy.updateMatrix();
      tuftMesh.setMatrixAt(ti, dummy.matrix); tuftMesh.setColorAt(ti, col.setHex(season === 2 ? 0xa99a4f : season === 3 ? 0x9db3ab : [0x4f9658, 0x67a55c, 0x77ae60][k % 3])); ti++;
    }
    tuftMesh.count = ti; tuftMesh.instanceMatrix.needsUpdate = true; if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
    group.add(tuftMesh);

    const bushGeo = new THREE.IcosahedronGeometry(5, 0);
    const bushMesh = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true }), 160);
    let bi = 0;
    for (let k = 0; k < 2500 && bi < 160; k++) {
      const x = Math.round((hash01(k * 67 + 7) - .5) * 5600), z = Math.round((hash01(k * 47 + 19) - .5) * 4000);
      if (!islandAt(x, z, 100) || isInWater(x, z, 50) || nearestRoadInfo(x, z).dist < 42) continue;
      if (blockedAt(x,z,72)) continue;
      dummy.position.set(x, 4.4, z); dummy.scale.setScalar(.55 + hash01(k * 31) * .7); dummy.rotation.set(0, k * .7, 0); dummy.updateMatrix();
      bushMesh.setMatrixAt(bi, dummy.matrix); bushMesh.setColorAt(bi, col.setHex(k % 3 === 0 ? 0x4f9057 : k % 3 === 1 ? 0x5d9f5c : 0xd3919d)); bi++;
    }
    bushMesh.count = bi; bushMesh.instanceMatrix.needsUpdate = true; if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
    group.add(bushMesh);
  }

  // 溪岸岩石与芦苇（打破水面“平铺一条路”的机械感）
  {
    const sf = streamFlow();
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x8e9188, roughness: .96, flatShading: true }), 90);
    const reedGeo = new THREE.ConeGeometry(1.4, 13, 4);
    const reedMesh = new THREE.InstancedMesh(reedGeo, new THREE.MeshStandardMaterial({ color: 0x4f8651, roughness: .95 }), 160);
    let rki = 0, rdi = 0;
    for (let i = 2; i < sf.pts.length - 1 && rki < 90; i += 2) {
      const p0 = sf.pts[i - 1], p1 = sf.pts[i + 1], dx = p1.x - p0.x, dz = p1.z - p0.z, l = Math.hypot(dx, dz) || 1;
      const nx = dz / l, nz = -dx / l;
      for (const side of [-1, 1]) {
        const bx = sf.pts[i].x + nx * side * (sf.widths[i] + 5), bz = sf.pts[i].z + nz * side * (sf.widths[i] + 5);
        if (nearestRoadInfo(bx,bz).dist < 52 || isInWater(bx, bz, 0) || !islandAt(bx, bz, 20)) continue;
        dummy.position.set(bx, 3.2, bz); dummy.scale.set(2.5 + hash01(i * 9 + side) * 4, 2.2 + hash01(i * 7) * 2.6, 2.5 + hash01(i * 13) * 3.8); dummy.rotation.set(hash01(i) * .4, i * 1.3, 0); dummy.updateMatrix();
        if (rki < 90) { rockMesh.setMatrixAt(rki++, dummy.matrix); }
        if (rdi < 160 && i % 3 === 0) {
          const rx = bx + nx * side * (3 + hash01(i * 21) * 5), rz = bz + nz * side * (3 + hash01(i * 23) * 5);
          if (islandAt(rx, rz, 20)) {
            dummy.position.set(rx, 6.5, rz); dummy.scale.set(.8 + hash01(i * 33) * .6, .8 + hash01(i * 37) * .9, .8); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
            reedMesh.setMatrixAt(rdi++, dummy.matrix);
          }
        }
      }
    }
    rockMesh.count = rki; reedMesh.count = rdi;
    rockMesh.instanceMatrix.needsUpdate = true; reedMesh.instanceMatrix.needsUpdate = true;
    group.add(rockMesh, reedMesh);
  }

  // 湖岸钓鱼栈桥：木板面 + 桩 + 护栏 + 两钓位座椅
  group.add(buildPier());
  return group;
}

function buildPier() {
  const g = new THREE.Group();
  const [ex, ez] = lakePier.edge, [dx, dz] = lakePier.dir;
  const len = 112, width = lakePier.width;
  const yaw = Math.atan2(dx, dz); // 桥沿 dir（由岸向湖心）
  const wood = new THREE.MeshStandardMaterial({ color: 0xa6784b, roughness: .92 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x7e5a39, roughness: .94 });
  // 桥面木板
  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 1.8, len), wood);
  const mid = [ex + dx * 38, ez + dz * 38];
  deck.position.set(mid[0], .48, mid[1]); deck.rotation.y = yaw; deck.receiveShadow = true; deck.castShadow = true; g.add(deck);
  // 木板接缝（细深色条）
  for (let i = -5; i <= 5; i++) {
    const q = new THREE.Mesh(new THREE.BoxGeometry(width, .15, .6), woodDark);
    q.position.set(mid[0] + dx * i * 10, .92, mid[1] + dz * i * 10); q.rotation.y = yaw; g.add(q);
  }
  // 木桩：两侧每隔一段
  for (let i = 0; i < 6; i++) {
    for (const sgn of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.7, 16, 6), woodDark);
      const ox = dz / 1 * (width / 2 - 1.8) * sgn, oz = -dx * (width / 2 - 1.8) * sgn;
      const d = i * 19 - 10;
      st.position.set(ex + dx * (20 + d) + ox, 3.5, ez + dz * (20 + d) + oz); g.add(st);
    }
  }
  // 栏杆 + 座椅
  for (const sgn of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, len * .7), wood);
    const ox = (dz) * (width / 2 - 1.2) * sgn, oz = (-dx) * (width / 2 - 1.2) * sgn;
    rail.position.set(mid[0] + dx * 16 + ox, 12, mid[1] + dz * 16 + oz); rail.rotation.y = yaw; g.add(rail);
  }
  for (const sp of lakePier.spots) {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(7, 1.3, 6), woodDark);
    chair.position.set(sp[0] + dz * 5, 3.4, sp[1] - dx * 5); g.add(chair);
    // 钓竿支架 + 小水桶
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 4.5, 8), new THREE.MeshStandardMaterial({ color: 0xdbcfc3, roughness: .8 }));
    pail.position.set(sp[0] - dz * 5, 3.2, sp[1] + dx * 5); g.add(pail);
  }
  g.userData.pier = true;
  return g;
}

// ---------------------------------------------------------------------------
// 6. 汇总：createLandscape 返回统一的 group + update
// ---------------------------------------------------------------------------
export function createLandscape(season, maxAniso, blockers = []) {
  const group = new THREE.Group();
  const ground = createGround(season, maxAniso);
  const roads = createRoadNetwork();
  const street = createNightStreet(roads);
  const veg = createVegetation(season, blockers);
  group.add(ground.group, roads, street.group, veg);

  const state = {
    group,
    lampPts: street.lampPts || [],
    sigPts: street.sigPts || [],
    waterMats: ground.waterMats,
    fallMats: ground.fallMats,
    street,
    update(timeSec, nightF, w) {
      for (const m of ground.waterMats) { m.uniforms.uTime.value = timeSec; m.uniforms.uNight.value = nightF; }
      for (const m of ground.fallMats) { m.uniforms.uTime.value = timeSec; m.uniforms.uNight.value = nightF; }
      const lit = nightF > .3;
      street.bulbMat.color.setHex(lit ? 0xffe9a8 : 0xaab3b5);
      street.poolMat.opacity = nightF * .82;
      // 红绿灯三色球实例颜色（每帧只写颜色，几何已合批）
      if (w) {
        for (let i = 0; i < street.sigPts.length; i++) {
          const l = street.sigPts[i];
          const phase = (w.t + l.offset) % 18;
          const yellow = phase === 8 || phase === 17;
          const hg = horizontalGreen(l, w.t);
          const cR = new THREE.Color(yellow ? 0x352b17 : hg ? 0x3d251f : 0xff4a3a);
          const cY = new THREE.Color(yellow ? 0xffcb45 : 0x3a331e);
          const cG = new THREE.Color(!yellow && !hg ? 0x4dff86 : 0x1f3b28);
          street.sigBalls.setColorAt(i * 3, cR);
          street.sigBalls.setColorAt(i * 3 + 1, cY);
          street.sigBalls.setColorAt(i * 3 + 2, cG);
        }
        if (street.sigBalls.instanceColor) street.sigBalls.instanceColor.needsUpdate = true;
      }
    },
  };
  return state;
}
