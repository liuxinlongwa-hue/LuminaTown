// LuminaTown Three.js PBR 微缩景观渲染引擎（Golden-Hour Miniature Diorama Renderer）
// 特性：Three.js WebGL2 + RoomEnvironment IBL + 2048×2048 PCFSoftShadowMap + 5 类物理 PBR 自动材质分桶
//       + 3D 动态反光河流水体 + UnrealBloomPass 霓虹柔光 + ACES Filmic 电影色调映射
import * as THREE from './vendor/three/three.module.js';
import { RoomEnvironment } from './vendor/three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

// 3D 拾光河动态反光水体着色器（浅滩青绿渐变 + 双层自然波纹 + 黄金时刻暖金镜面高光）
const WATER_VS = `
varying vec2 vWorldXY;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldXY = wp.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FS = `
precision highp float;
uniform float uTime;
uniform float uLight;
varying vec2 vWorldXY;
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
  float bankDist = min(vUv.x, 1.0 - vUv.x) * 2.0; // 0=岸边, 1=河心
  float w1 = vnoise(vWorldXY * 0.042 + vec2(uTime * 0.28, uTime * 0.52));
  float w2 = vnoise(vWorldXY * 0.095 - vec2(uTime * 0.22, -uTime * 0.36));
  float w3 = vnoise(vWorldXY * 0.21 + vec2(-uTime * 0.16, uTime * 0.31));
  float wave = w1 * 0.50 + w2 * 0.34 + w3 * 0.16;

  vec3 deepCol = vec3(0.032, 0.21, 0.34);
  vec3 midCol  = vec3(0.075, 0.37, 0.49);
  vec3 edgeCol = vec3(0.16, 0.50, 0.58);
  vec3 col = mix(edgeCol, mix(deepCol, midCol, wave), smoothstep(0.0, 0.36, bankDist));

  // 柔和岸边浅浪白边（线性空间低亮度，经 OutputPass 后呈自然清透白浪）
  float foam = (1.0 - smoothstep(0.0, 0.11, bankDist)) * smoothstep(0.50, 0.78, w2);
  col = mix(col, vec3(0.58, 0.72, 0.78), foam * 0.42);

  // 黄金时刻水面暖色镜面高光
  float sunFactor = smoothstep(0.50, 0.92, uLight);
  float glint = smoothstep(0.72, 0.90, wave) * 0.16 * sunFactor;
  float sparkle = smoothstep(0.86, 0.96, w3 * 0.55 + w2 * 0.45) * 0.26 * sunFactor;
  col += vec3(0.95, 0.86, 0.65) * (glint + sparkle);

  // 昼夜亮度柔和适配
  vec3 nightTint = mix(vec3(0.26, 0.36, 0.54), vec3(1.0), smoothstep(0.45, 0.95, uLight));
  col *= nightTint * mix(0.62, 1.0, uLight);

  gl_FragColor = vec4(col, 0.96);
}`;

// 颜色识别：将几何体自动分桶到 5 种物理 PBR 材质，兼顾零侵入兼容与极致材质对比
const GLASS_HEX = new Set([
  '#7ec0cc', '#8ed0d6', '#8acbe0', '#b2ddf5', '#b4d6e0', '#9ccbe0', '#8ec1d6',
  '#9ad0e6', '#77939a', '#7bb8d6', '#88c5cf', '#9ccbe8', '#76c7de',
]);
const EMISSIVE_HEX = new Set([
  '#ff6bb5', '#5ce6ff', '#b572ff', '#ffd257', '#54ccff', '#ff647f', '#4de3ad', '#ff7cc2',
  '#ffd787', '#ffe4a3', '#ffd88a', '#ffe8b0', '#ffdf9e', '#ffe5a8', '#fff9db', '#fff6cc',
  '#fff7c2', '#ffe666', '#ff3830', '#ff3b30', '#ff4d45', '#ff2e2e', '#388bff', '#2f7cf6',
  '#ff6347', '#ffd480', '#ffc77f', '#c8ecff', '#bce6ff', '#ffe099', '#d99082',
]);
const GLOSS_HEX = new Set([
  '#e46458', '#6ba8de', '#f3c84c', '#f5f2ea', '#72c79f', '#ec8f4e',
  '#fbfcfd', '#f4f7fb', '#e34b42', '#e0483e', '#2c5da1', '#f7d859',
  '#f7f5f0', '#eef1f4', '#e5ecf0', '#f3f0e8',
]);
const FOLIAGE_HEX = new Set([
  '#e87ca0', '#f59eb9', '#ffc2d6', '#e58ca8', '#f5b0c6', '#ffd6e4', '#ea97b1', '#f7b8cc', '#ffd6e3',
  '#5c9944', '#78b556', '#92c768', '#58904e', '#75b060', '#9fd07d', '#69a358', '#8bc26c', '#a9d684',
  '#629956', '#87bf6b', '#f5afc4', '#528a49', '#7bb562', '#a2cf7e',
  '#4f8f5c', '#68ad72', '#5aa066', '#5a9e63', '#6fb878', '#456f3b', '#6b944f',
  '#c95a44', '#e67652', '#f79c6a', '#d6a042', '#ebc058', '#fae078',
  '#3c7354', '#5ca16b', '#7bc282', '#35694c', '#4d8a5b', '#6ba86e',
]);

function classifyMaterial(hex, isBall = false) {
  const c = (hex || '').toLowerCase();
  if (EMISSIVE_HEX.has(c)) return 'emissive';
  if (GLASS_HEX.has(c)) return 'glass';
  if (FOLIAGE_HEX.has(c)) return 'foliage';
  if (GLOSS_HEX.has(c)) return 'gloss';
  return isBall ? 'foliage' : 'matte';
}

const BUCKET_NAMES = ['matte', 'decal', 'glass', 'foliage', 'gloss', 'emissive'];

function createBucket(initialFloats = 4096) {
  return {
    pos: new Float32Array(initialFloats),
    nor: new Float32Array(initialFloats),
    col: new Float32Array(initialFloats),
    used: 0,
  };
}

function ensureBucket(b, add) {
  if (b.used + add <= b.pos.length) return;
  let cap = b.pos.length;
  while (cap < b.used + add) cap *= 2;
  const np = new Float32Array(cap), nn = new Float32Array(cap), nc = new Float32Array(cap);
  np.set(b.pos.subarray(0, b.used));
  nn.set(b.nor.subarray(0, b.used));
  nc.set(b.col.subarray(0, b.used));
  b.pos = np; b.nor = nn; b.col = nc;
}

const _tmpColor = new THREE.Color();
function hexToLinearRGB(hex) {
  _tmpColor.set(hex || '#cccccc');
  return [_tmpColor.r, _tmpColor.g, _tmpColor.b];
}

// 拾光河统一平滑中心线
function riverCenterX(y) {
  return 740 + 11 * Math.sin(y / 90) + 5 * Math.sin(y / 32);
}

// 构造 3D 拾光河立体弯曲水面几何体（标准右手系 X=x, Y=-y, Z=z，6px 超密采样丝滑无拼接）
function buildRiverWaterGeometry() {
  const yStart = -2200, yEnd = 3400, step = 6;
  const halfW = 39.2;
  const positions = [];
  const uvs = [];
  const indices = [];
  let row = 0;
  for (let y = yStart; y <= yEnd; y += step) {
    const cx = riverCenterX(y);
    const v = (y - yStart) / 600;
    positions.push(cx - halfW, -y, 0.03);
    uvs.push(0, v);
    positions.push(cx + halfW, -y, 0.03);
    uvs.push(1, v);
    if (row > 0) {
      const a = (row - 1) * 2, b = a + 1, c = row * 2, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    row++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 构造 100% 连续平滑弯曲的 3D 立体河堤/红砖步道/连续扶手（6px 超密采样 + 独立面法线，彻底消除拼接与锯齿）
function buildSmoothRibbonStrip(yStart, yEnd, step, side, innerOff, outerOff, zBot, zTop) {
  const pos = [];
  const idx = [];
  let row = 0;
  for (let y = yStart; y <= yEnd; y += step) {
    const cx = riverCenterX(y);
    const xIn = cx + side * innerOff;
    const xOut = cx + side * outerOff;
    const yy = -y;
    pos.push(xIn, yy, zBot, xIn, yy, zTop, xOut, yy, zTop, xOut, yy, zBot);
    if (row > 0) {
      const p = (row - 1) * 4, q = row * 4;
      if (side > 0) idx.push(p + 1, q + 1, p + 2, p + 2, q + 1, q + 2);
      else idx.push(p + 2, q + 2, p + 1, p + 1, q + 2, q + 1);
      if (side > 0) idx.push(p + 0, q + 0, p + 1, p + 1, q + 0, q + 1);
      else idx.push(p + 1, q + 1, p + 0, p + 0, q + 1, q + 0);
      if (side > 0) idx.push(p + 2, q + 2, p + 3, p + 3, q + 2, q + 3);
      else idx.push(p + 3, q + 3, p + 2, p + 2, q + 3, q + 2);
    }
    row++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildRiverEmbankmentGroup() {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.16 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9b5a4b, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.14 });
  const railMat  = new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.42, metalness: 0.12, envMapIntensity: 0.45 });
  // 精准避开两座跨河大桥（south(354)=223 与 south(613)=928，桥面总宽 ±36）——彻底消除红砖/护栏刺穿桥面！
  const segs = [[-2200, 187], [259, 892], [964, 3400]];
  for (const [ys, ye] of segs) {
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(buildSmoothRibbonStrip(ys, ye, 6, side, 38.5, 43.2, 0.0, 2.2), stoneMat);
      curb.castShadow = true; curb.receiveShadow = true;
      group.add(curb);
      const walk = new THREE.Mesh(buildSmoothRibbonStrip(ys, ye, 6, side, 43.2, 59.0, 0.0, 1.6), brickMat);
      walk.castShadow = true; walk.receiveShadow = true;
      group.add(walk);
      const outerCurb = new THREE.Mesh(buildSmoothRibbonStrip(ys, ye, 6, side, 59.0, 61.6, 0.0, 1.9), stoneMat);
      outerCurb.receiveShadow = true;
      group.add(outerCurb);
      const topBar = new THREE.Mesh(buildSmoothRibbonStrip(ys, ye, 6, side, 40.2, 41.6, 5.2, 6.0), railMat);
      topBar.castShadow = true;
      group.add(topBar);
      const midBar = new THREE.Mesh(buildSmoothRibbonStrip(ys, ye, 6, side, 40.4, 41.4, 3.4, 3.9), railMat);
      group.add(midBar);
    }
  }
  return group;
}

export function renderer(canvas) {
  const webglRenderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  webglRenderer.shadowMap.enabled = true;
  webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  webglRenderer.toneMappingExposure = 0.72;
  webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
  webglRenderer.setClearColor(0x6e914d, 1);

  const scene = new THREE.Scene();

  // 摄影棚微缩模型 IBL 环境反射光（重点服务玻璃与车漆高光，不冲淡暗部阴影）
  const pmrem = new THREE.PMREMGenerator(webglRenderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  // 黄金时刻主太阳光 + 2048×2048 柔和阴影
  const sunLight = new THREE.DirectionalLight(0xffe4b3, 1.28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.75;
  sunLight.shadow.radius = 2.6;
  sunLight.shadow.camera.near = 60;
  sunLight.shadow.camera.far = 5200;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 克制的冷蓝天空 + 草地反光双半球补光（保留清晰柔和的微缩模型阴影对比，不泛白）
  const hemiLight = new THREE.HemisphereLight(0x98c2ec, 0x4d663a, 0.32);
  hemiLight.position.set(0, 0, 1200);
  scene.add(hemiLight);

  // 轻微轮廓背光
  const rimLight = new THREE.DirectionalLight(0xc2dcfa, 0.10);
  rimLight.position.set(900, 1100, 700);
  scene.add(rimLight);

  // 相机：正交（上帝微缩沙盘视角，与 map.mjs 投影公式 100% 对齐）+ 透视（第一人称漫游）
  const orthoCam = new THREE.OrthographicCamera(-500, 500, 350, -350, 10, 9000);
  const perspCam = new THREE.PerspectiveCamera(58, 16 / 9, 4, 2400);

  // 电影级后处理管线：RenderPass + 高阈值 UnrealBloomPass（只给霓虹/灯窗加柔光）+ OutputPass
  const composer = new EffectComposer(webglRenderer);
  const renderPass = new RenderPass(scene, orthoCam);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.26, 0.48, 0.94);
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // 6 类物理 PBR 材质池（decal 专用于道路与标线：不投自阴影、完整接收建筑与车辆柔影，杜绝标线锯齿噪点）
  const materials = {
    matte: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.28,
    }),
    decal: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.06,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.08, metalness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.45,
    }),
    foliage: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.80, metalness: 0.0, flatShading: true, envMapIntensity: 0.28,
    }),
    gloss: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.26, metalness: 0.16, envMapIntensity: 0.92,
    }),
    emissive: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.25, metalness: 0.05, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.82,
    }),
  };

  // 地面底图 PBR 平面（接收全部 3D 软阴影）
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  const groundGeo = new THREE.PlaneGeometry(7800, 5600);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(700, -600, 0);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // 外围无缝扩展草地基座（避免超出 7800×5600 贴图边界时出现黑边）
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x7b9f56, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.08,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(24000, 18000), outerGroundMat);
  outerGround.position.set(700, -600, -0.35);
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  // 3D 拾光河动态反光水体 + 连续平滑弯曲护坡与砖红滨河步道
  const waterUniforms = { uTime: { value: 0 }, uLight: { value: 1.0 } };
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VS,
    fragmentShader: WATER_FS,
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waterMesh = new THREE.Mesh(buildRiverWaterGeometry(), waterMat);
  waterMesh.position.z = 0.0;
  waterMesh.renderOrder = 0;
  scene.add(waterMesh);
  scene.add(buildRiverEmbankmentGroup());

  // 静态（fixed）与动态（moving）分桶网格组
  function createLayerGroup(castShadow = true) {
    const group = new THREE.Group();
    const meshes = {};
    const buckets = {};
    for (const name of BUCKET_NAMES) {
      const geo = new THREE.BufferGeometry();
      const mesh = new THREE.Mesh(geo, materials[name]);
      mesh.castShadow = castShadow && name !== 'emissive' && name !== 'decal';
      mesh.receiveShadow = name !== 'emissive';
      mesh.frustumCulled = false;
      group.add(mesh);
      meshes[name] = mesh;
      buckets[name] = createBucket(name === 'matte' || name === 'decal' ? 32768 : 8192);
    }
    scene.add(group);
    return { group, meshes, buckets };
  }

  const fixedLayer = createLayerGroup(true);
  const movingLayer = createLayerGroup(true);
  let activeBuckets = fixedLayer.buckets;

  function resetBuckets(layer) {
    for (const name of BUCKET_NAMES) layer.buckets[name].used = 0;
  }

  function uploadLayer(layer) {
    for (const name of BUCKET_NAMES) {
      const b = layer.buckets[name];
      const mesh = layer.meshes[name];
      if (!b.used) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const geo = mesh.geometry;
      const posAttr = geo.getAttribute('position');
      if (!posAttr || posAttr.array.length < b.used) {
        geo.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.used), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.used), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(b.col.slice(0, b.used), 3));
      } else {
        posAttr.array.set(b.pos.subarray(0, b.used));
        posAttr.needsUpdate = true;
        const norAttr = geo.getAttribute('normal');
        norAttr.array.set(b.nor.subarray(0, b.used));
        norAttr.needsUpdate = true;
        const colAttr = geo.getAttribute('color');
        colAttr.array.set(b.col.subarray(0, b.used));
        colAttr.needsUpdate = true;
      }
      geo.setDrawRange(0, b.used / 3);
    }
  }

  function pushTri(bucket, a, b, c, nx, ny, nz, r, g, bl) {
    ensureBucket(bucket, 9);
    const u = bucket.used;
    const p = bucket.pos, n = bucket.nor, cl = bucket.col;
    // 左手系 (x,y,z) → 右手系 (x,-y,z)，同步交换 b/c 绕序保证正面朝外
    p[u] = a[0]; p[u + 1] = -a[1]; p[u + 2] = a[2];
    p[u + 3] = c[0]; p[u + 4] = -c[1]; p[u + 5] = c[2];
    p[u + 6] = b[0]; p[u + 7] = -b[1]; p[u + 8] = b[2];
    n[u] = nx; n[u + 1] = ny; n[u + 2] = nz;
    n[u + 3] = nx; n[u + 4] = ny; n[u + 5] = nz;
    n[u + 6] = nx; n[u + 7] = ny; n[u + 8] = nz;
    cl[u] = r; cl[u + 1] = g; cl[u + 2] = bl;
    cl[u + 3] = r; cl[u + 4] = g; cl[u + 5] = bl;
    cl[u + 6] = r; cl[u + 7] = g; cl[u + 8] = bl;
    bucket.used = u + 9;
  }

  function face(a, b, c, color, d, matOverride = null, isBall = false) {
    // 在右手系 (x, -y, z) 下按 (a, c, b) 计算真实朝外法线
    const ux = c[0] - a[0], uy = -(c[1] - a[1]), uz = c[2] - a[2];
    const vx = b[0] - a[0], vy = -(b[1] - a[1]), vz = b[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const matName = matOverride || classifyMaterial(color, isBall);
    const bucket = activeBuckets[matName];
    const [r, g, bl] = hexToLinearRGB(color);
    pushTri(bucket, a, b, c, nx, ny, nz, r, g, bl);
    if (d) pushTri(bucket, a, c, d, nx, ny, nz, r, g, bl);
  }

  function prism(bottom, top, color, matOverride = null) {
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      face(bottom[i], bottom[j], top[j], color, top[i], matOverride);
    }
    for (let i = 1; i < bottom.length - 1; i++) {
      face(bottom[0], bottom[i + 1], bottom[i], color, null, matOverride);
      face(top[0], top[i], top[i + 1], color, null, matOverride);
    }
  }

  const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const circle = Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4;
    return [Math.cos(a), Math.sin(a)];
  });
  // 标准二十面体低多边形切面球（12 顶点 20 三角面，专用于微缩景观粉樱树/抹茶树冠）
  const _phi = (1 + Math.sqrt(5)) / 2;
  const _icoNorm = Math.hypot(1, _phi);
  const _icoV = [
    [-1, _phi, 0], [1, _phi, 0], [-1, -_phi, 0], [1, -_phi, 0],
    [0, -1, _phi], [0, 1, _phi], [0, -1, -_phi], [0, 1, -_phi],
    [_phi, 0, -1], [_phi, 0, 1], [-_phi, 0, -1], [-_phi, 0, 1],
  ].map(([vx, vy, vz]) => [vx / _icoNorm, vy / _icoNorm, vz / _icoNorm]);
  const _icoF = [
    [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1],
  ];
  // 圆润球体（专用于马卡龙圆润车身/大灯/球形装饰）
  const sphereSegs = 10;
  const sphereCircle = Array.from({ length: sphereSegs }, (_, i) => {
    const a = i * Math.PI * 2 / sphereSegs;
    return [Math.cos(a), Math.sin(a)];
  });
  const sphere = Array.from({ length: 4 }, (_, i) => {
    const phi = ((i + 1) / 5 - 0.5) * Math.PI;
    return sphereCircle.map(([u, v]) => [u * Math.cos(phi), v * Math.cos(phi), Math.sin(phi)]);
  });

  const pen = {
    box(x, y, z, w, d, h, color, yaw = 0, mat = null) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const ring = height => square.map(([i, j]) => {
        const u = i * w / 2, v = j * d / 2;
        return [x + u * c - v * s, y + u * s + v * c, height];
      });
      prism(ring(z - h / 2), ring(z + h / 2), color, mat);
    },
    ball(x, y, z, rx, ry, rz, color, mat = null) {
      // 超高圆滑平面圆盘（用于路口圆角、公园湖泊、郊区湖泊，32 边形彻底无多边形拼接折角）
      if (rz <= 0.35 && Math.max(rx, ry) >= 14) {
        const segs = 32;
        const center = [x, y, z + rz];
        const ring = [];
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          ring.push([x + rx * Math.cos(a), y + ry * Math.sin(a), z + rz]);
        }
        const m = mat || (classifyMaterial(color, false) === 'glass' ? 'glass' : 'matte');
        for (let i = 0; i < segs; i++) face(center, ring[i], ring[(i + 1) % segs], color, null, m, false);
        return;
      }
      const targetMat = mat || classifyMaterial(color, true);
      if (targetMat === 'foliage' && rz >= 1.8) {
        // 树冠采用真实低多边形二十面体切面，阳光下棱面分明、微缩模型感极强
        const pts = _icoV.map(([u, v, w]) => [x + rx * u, y + ry * v, z + rz * w]);
        for (const [i0, i1, i2] of _icoF) face(pts[i0], pts[i1], pts[i2], color, null, 'foliage', true);
        return;
      }
      const rings = sphere.map(ring => ring.map(([u, v, w]) => [x + rx * u, y + ry * v, z + rz * w]));
      const bottom = [x, y, z - rz];
      const top = [x, y, z + rz];
      for (let i = 0; i < sphereSegs; i++) {
        const j = (i + 1) % sphereSegs;
        face(bottom, rings[0][j], rings[0][i], color, null, mat, true);
        for (let k = 1; k < rings.length; k++) {
          face(rings[k - 1][i], rings[k - 1][j], rings[k][j], color, rings[k][i], mat, true);
        }
        face(top, rings[3][i], rings[3][j], color, null, mat, true);
      }
    },
    rod(x1, y1, z1, x2, y2, z2, r, color, mat = null) {
      const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      const size = Math.hypot(dx, dy, dz);
      if (!size) return;
      const ax = dx / size, ay = dy / size, az = dz / size;
      const cross = Math.abs(az) < 0.9 ? [-ay, ax, 0] : [az, 0, -ax];
      const len = Math.hypot(...cross);
      const [ux, uy, uz] = cross.map(v => v / len);
      const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
      const ring = (x, y, z) => circle.map(([i, j]) => {
        const u = i * r, v = j * r;
        return [x + u * ux + v * vx, y + u * uy + v * vy, z + u * uz + v * vz];
      });
      prism(ring(x1, y1, z1), ring(x2, y2, z2), color, mat);
    },
    tri(a, b, c, color, mat = null) { face(a, b, c, color, null, mat); },
  };

  let groundTex = null;
  let lastW = 0, lastH = 0;

  return {
    bake(ground, build) {
      if (groundTex) groundTex.dispose();
      groundTex = new THREE.CanvasTexture(ground);
      groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = Math.min(8, webglRenderer.capabilities.getMaxAnisotropy());
      groundTex.minFilter = THREE.LinearMipmapLinearFilter;
      groundTex.magFilter = THREE.LinearFilter;
      groundTex.needsUpdate = true;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;

      resetBuckets(fixedLayer);
      activeBuckets = fixedLayer.buckets;
      build(pen);
      uploadLayer(fixedLayer);
    },
    draw(view, build) {
      resetBuckets(movingLayer);
      activeBuckets = movingLayer.buckets;
      build(pen);
      uploadLayer(movingLayer);

      const { cx, cy, scale, width, height, angle, persp = 0, eyeZ = 22, sky = [0.64, 0.83, 0.96] } = view;
      if (!(width > 0 && height > 0)) return;

      const cw = canvas.width, ch = canvas.height;
      if (cw !== lastW || ch !== lastH) {
        lastW = cw; lastH = ch;
        webglRenderer.setSize(cw, ch, false);
        composer.setSize(cw, ch);
        bloomPass.setSize(cw, ch);
      }

      const c = Math.cos(angle), s = Math.sin(angle);
      const L = Math.max(0.25, Math.min(1.0, view.light ?? 1.0));
      const dayFactor = Math.max(0, Math.min(1, (L - 0.54) / 0.42));
      const duskFactor = Math.sin(dayFactor * Math.PI);

      // 真实昼夜动态光照：夜晚呈现清晰柔和的「电影蓝调月光夜景」（既看清全城建筑道路，又突出暖窗与路灯光晕！）
      scene.environmentIntensity = 0.22 + dayFactor * 0.70;
      webglRenderer.toneMappingExposure = 0.62 + dayFactor * 0.14;
      sunLight.intensity = 0.36 + dayFactor * 0.94;
      sunLight.color.setRGB(
        0.52 + dayFactor * 0.48 + duskFactor * 0.10,
        0.64 + dayFactor * 0.26 - duskFactor * 0.06,
        0.92 - dayFactor * 0.16 - duskFactor * 0.22
      );
      hemiLight.intensity = 0.18 + dayFactor * 0.18;
      hemiLight.color.setRGB(0.24 + dayFactor * 0.36, 0.36 + dayFactor * 0.40, 0.58 + dayFactor * 0.34);
      hemiLight.groundColor.setRGB(0.14 + dayFactor * 0.16, 0.19 + dayFactor * 0.21, 0.27 + dayFactor * 0.02);
      rimLight.intensity = 0.08 + dayFactor * 0.06;
      bloomPass.strength = 0.14 + (1 - dayFactor) * 0.34;
      bloomPass.threshold = 0.76 + dayFactor * 0.18;

      // 太阳阴影视锥动态贴合镜头中心（支持拉远全景阴影不截断）
      const sunRange = Math.max(460, Math.min(3600, Math.max(width, height) / Math.max(0.18, scale) * 0.75));
      sunLight.position.set(cx - sunRange * 0.95, -cy + sunRange * 0.92, sunRange * 1.18);
      sunLight.target.position.set(cx, -cy, 0);
      sunLight.target.updateMatrixWorld();
      sunLight.shadow.camera.near = 40;
      sunLight.shadow.camera.far = sunRange * 4.5;
      sunLight.shadow.camera.left = -sunRange;
      sunLight.shadow.camera.right = sunRange;
      sunLight.shadow.camera.top = sunRange;
      sunLight.shadow.camera.bottom = -sunRange;
      sunLight.shadow.camera.updateProjectionMatrix();

      // 水面动画与昼夜同步
      waterUniforms.uTime.value = performance.now() * 0.001;
      waterUniforms.uLight.value = L;

      if (persp > 0.5) {
        // 第一人称过肩街道透视模式（带柔和天空雾效融合远景，街道平视视角更自然沉浸）
        const skyCol = new THREE.Color(sky[0], sky[1], sky[2]);
        scene.background = skyCol;
        if (!scene.fog) scene.fog = new THREE.FogExp2(skyCol.getHex(), 0.00072);
        else scene.fog.color.copy(skyCol);
        perspCam.fov = 56;
        perspCam.aspect = width / height;
        perspCam.near = 4;
        perspCam.far = 2600;
        perspCam.updateProjectionMatrix();
        perspCam.position.set(cx + s * 48, -(cy + c * 48), eyeZ + 2);
        perspCam.up.set(0, 0, 1);
        perspCam.lookAt(cx - s * 220, -(cy - c * 220), Math.max(8, eyeZ - 14));
        renderPass.camera = perspCam;
      } else {
        // 正交微缩沙盘模式（关闭雾效保持通透，动态拉远相机与裁剪面绝不裁切）
        scene.fog = null;
        const bgR = 0.07 + dayFactor * 0.36, bgG = 0.10 + dayFactor * 0.47, bgB = 0.17 + dayFactor * 0.13;
        scene.background = new THREE.Color(bgR, bgG, bgB);
        const hw = width / (2 * scale), hh = height / (2 * scale);
        const dist = Math.max(7500, Math.max(hw, hh) * 2.4);
        orthoCam.left = -hw;
        orthoCam.right = hw;
        orthoCam.top = hh;
        orthoCam.bottom = -hh;
        orthoCam.near = 10;
        orthoCam.far = dist * 3.5;
        orthoCam.updateProjectionMatrix();
        orthoCam.position.set(cx + 0.694 * s * dist, -(cy + 0.694 * c * dist), 0.72 * dist);
        orthoCam.up.set(-0.72 * s, 0.72 * c, 0.694);
        orthoCam.lookAt(cx, -cy, 0);
        renderPass.camera = orthoCam;
      }

      composer.render();
    },
  };
}
