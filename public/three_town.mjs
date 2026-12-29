import { canOpenRoom, roomScene, roomOccupants } from './rooms.mjs';
// 拾光城 · Three.js 0.172 纯 3D 渲染总调度
// 高清无缝草地 / 矢量弯曲道路 / CatmullRom 弧形拱桥 / GLSL 动态水体 / 多核心精细建筑 /
// 高精人物动作 / 恒速时间戳插值 / 全元素碰撞 / 应急·交通·宠物·气泡视觉闭环 / 月夜清透光影
import * as THREE from './vendor/three/three.module.js';
import { RoomEnvironment } from './vendor/three/addons/environments/RoomEnvironment.js';
import { mainIsland, islands, CURVED_ROADS, islandAt, isInWater, nearestRoadInfo, lakePier, onLakePier, vehiclePose, vehicleParked, distToSeg } from './geography.mjs';
import { buildings as B, doorPoint, cemetery, localPoint, outdoors, baseCount, seasonOf, homeCapacity, buildingArch, lights, horizontalGreen, gravePoint, graves, receptionCapacity, parkingLayoutFor, formatYuan } from './world.mjs';
import { buildArchitecture3D, resolveArch } from './building_engine.mjs';
import { createPerson3D, animatePerson3D, createVehicle3D, createPet3D, animatePet3D } from './three_actors.mjs';
import { createLandscape, bridgeElevationAt } from './three_landscape.mjs';
import { outfit } from './resident.mjs';
import { bindMapPointer, map as flatMap, pickCinemaShot } from './map.mjs';
import { vehicleLook } from './street.mjs';
import { dialogueGain } from './audio.mjs';
export { sprite, actionPose, pickCinemaShot } from './map.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dampAngle = (cur, target, k) => {
  let d = ((target - cur + Math.PI * 3) % TAU) - Math.PI;
  return cur + d * Math.min(1, k);
};
function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------------------
// 天空穹顶 + 月亮 + 星星 + 浮云（跟着相机/时间变色的清透月夜）
// ---------------------------------------------------------------------------
function createSky(scene) {
  const uniforms = {
    uTop: { value: new THREE.Color(0x5aa9df) },
    uHorizon: { value: new THREE.Color(0xdceefb) },
    uNight: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uHorizon; uniform float uNight; varying vec3 vDir; void main(){ float h = clamp(vDir.y * 1.3 + 0.06, 0.0, 1.0); vec3 c = mix(uHorizon, uTop, pow(h, 0.72)); c += vec3(0.035, 0.07, 0.13) * uNight * (1.0 - h) * (1.0 - h); gl_FragColor = vec4(c, 1.0); }',
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(17000, 24, 14), skyMat);
  dome.renderOrder = -1000; dome.frustumCulled = false; scene.add(dome);

  // 星星
  const starN = 620, sp = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const y = 1 - (i + .5) / starN * 2, rr = Math.sqrt(Math.max(0, 1 - y * y)), th = i * 2.399963229728653;
    sp[i * 3] = Math.cos(th) * rr * 15000; sp[i * 3 + 1] = y * 15000; sp[i * 3 + 2] = Math.sin(th) * rr * 15000;
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdbe8ff, size: 30, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  stars.frustumCulled = false; stars.renderOrder = -900; scene.add(stars);

  // 月亮 Sprite（发光月盘）
  const mc = document.createElement('canvas'); mc.width = mc.height = 256;
  const mx = mc.getContext('2d');
  const glow = mx.createRadialGradient(128,128,58,128,128,126);
  glow.addColorStop(0,'rgba(196,216,255,.25)'); glow.addColorStop(1,'rgba(196,216,255,0)');
  mx.fillStyle=glow; mx.fillRect(0,0,256,256);
  mx.save(); mx.beginPath(); mx.arc(128,128,69,0,TAU); mx.clip();
  const disk=mx.createRadialGradient(103,99,5,128,128,86);
  disk.addColorStop(0,'#fffaf0'); disk.addColorStop(1,'#c2c5c5');
  mx.fillStyle=disk; mx.fillRect(56,56,144,144);
  for(let i=0;i<24;i++){
    const x=70+hash01(i+4)*115,y=74+hash01(i+42)*112,r=3+hash01(i+66)*17;
    const crater=mx.createRadialGradient(x,y,0,x,y,r);
    crater.addColorStop(0,'rgba(101,111,125,.4)');crater.addColorStop(1,'rgba(101,111,125,0)');
    mx.fillStyle=crater;mx.fillRect(x-r,y-r,r*2,r*2);
  }
  mx.restore();
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(mc),transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false}));
  moon.position.set(-9100,2400,-14500); moon.scale.set(1540,1540,1);
  moon.renderOrder = -910; scene.add(moon);

  return {
    uniforms, stars, moon,
    update(camera, nightF) {
      uniforms.uNight.value = nightF;
      stars.material.opacity = nightF * .88;
      stars.position.copy(camera.position);
      moon.material.opacity = nightF;
      moon.visible = nightF > .02;

    },
  };
}

// 轻量 3D 文字牌（CanvasTexture）
function makeTextTexture(text, opts = {}) {
  const w = opts.w || 512, h = opts.h || 128;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.fillStyle = opts.bg || 'rgba(30,35,45,.88)'; c.fillRect(0, 0, w, h);
  if (opts.border) { c.strokeStyle = opts.border; c.lineWidth = Math.max(4, h * .05); c.strokeRect(3, 3, w - 6, h - 6); }
  c.fillStyle = opts.fg || '#fff5d6';
  c.font = `bold ${opts.font || Math.floor(h * .5)}px system-ui, "PingFang SC", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(text), w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// 进入主工厂：返回与 app.mjs 完全兼容的 map 接口
// ---------------------------------------------------------------------------
export function map(canvas, get, select, dialogueAudio, onBlank) {
  const options = { antialias: true, powerPreference: 'high-performance' };
  const context = canvas.getContext('webgl2', options);
  const fallback = surface => {
    surface.dataset.renderer = 'canvas2d';
    const hint = document.querySelector('.cam-hint');
    if (hint) hint.textContent = '2D 地图 · 左键点选 · 中键或左键拖动 · 滚轮缩放';
    for(const button of document.querySelectorAll('[data-act="rotate"],[data-act="pitch"]'))button.disabled=true;
    return flatMap(surface, get, select, dialogueAudio, onBlank, true);
  };
  if (!context) return fallback(canvas);

  let active = createThreeMap(canvas, get, select, dialogueAudio, onBlank, { ...options, context });
  canvas.dataset.renderer = 'three';
  canvas.addEventListener('webglcontextlost', () => {
    const layers = active.getLayers();
    active.destroy();
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    active = fallback(replacement);
    active.setLayers(layers);
  }, { once: true });
  return new Proxy({}, {
    get(_target, key) {
      const member = active[key];
      return typeof member === 'function' ? member.bind(active) : member;
    }
  });
}

function createThreeMap(canvas, get, select, dialogueAudio, onBlank, options) {
  const tracker = document.getElementById('tracker');
  const cinemaWrap = document.getElementById('cinema-wrap');
  const cinemaHoldBtn = document.getElementById('cinema-hold');
  const cinemaNextBtn = document.getElementById('cinema-next');

  const renderer = new THREE.WebGLRenderer({ canvas, ...options });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 8);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x5aa9df);
  scene.fog = new THREE.FogExp2(0xb9d9ec, 0.00007);
  // 挂载摄影棚 IBL 环境反射：给水面、玻璃、车漆与建筑墙面提供柔和立体冷暖高光，彻底摆脱干硬塑料感
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 14, 40000);

  // ---- 相机状态 ----
  let targetX = 0, targetZ = 160;
  let distance = 4800, distanceTarget = 4800;
  let yaw = 0.35, pitch = 0.72;
  let zoomAnchor = null;
  let povPrev = null;
  let labels = true;
  let follow = null;
  let povId = null;
  let cinemaOn = false, cinemaHold = false, cinemaReason = '', cinemaTier = 'B';
  let cinemaLast = null; const cinemaRecent = []; let cinemaSince = 0;
  const layerOpts = { gov: true, base: true, npcShop: true, home: true, inst: true, status: true, chat: true, divine: true };
  let activeCity = 'shiguang';

  // ---- 光 ----
  const sun = new THREE.DirectionalLight(0xffe9c2, 1.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 80; sun.shadow.camera.far = 9000;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xaad6f5, 0x5c8052, 0.68);
  scene.add(hemi);
  // 月光：夜晚从另一侧打亮建筑立面与人物，避免只有月光阴影的黑色剪影
  const moonLight = new THREE.DirectionalLight(0x9fbcff, 0);
  moonLight.position.set(1300, 1700, -1100);
  scene.add(moonLight);
  const sky = createSky(scene);

  // ---- 静态世界 / 动态实体容器 ----
  const worldRoot = new THREE.Group(); scene.add(worldRoot);
  const stallRoot = new THREE.Group(); scene.add(stallRoot);
  let stallKey = '';
  const peopleGroup = new THREE.Group(); const carGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(peopleGroup, carGroup, fxGroup);
  // 远景人物 LOD：满岛全景时 180 个 14-mesh 高精人物 → 2 个 InstancedMesh（省 ~2500 draw call）
  const farCap = 260;
  const farBodyGeo = new THREE.CapsuleGeometry(2.8, 17, 3, 6); farBodyGeo.translate(0, 16.5, 0);
  const farHeadGeo = new THREE.SphereGeometry(5.2, 8, 6); farHeadGeo.translate(0, 34.2, 0);
  const farBody = new THREE.InstancedMesh(farBodyGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 }), farCap);
  const farHead = new THREE.InstancedMesh(farHeadGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), farCap);
  farBody.count = 0; farHead.count = 0; farBody.frustumCulled = false; farHead.frustumCulled = false;
  farBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage); farHead.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  peopleGroup.add(farBody, farHead);
  const _lodDummy = new THREE.Object3D(); const _lodCol = new THREE.Color();
  const _lodCap = farCap;
  let land = null;
  let pickRoots = [];
  const buildingShells = new Map();
  const cutaway = new THREE.Group();
  const roomFloorHeight = 1.5;
  cutaway.position.y = roomFloorHeight;
  scene.add(cutaway);
  let selectedRoom = null, openShell = null, roomKey = '', roomSnapshot = null;
  let roomSeats = new Map();
  let litBlocks = [];
  let labelAnchors = new Map();        // id -> {h, labelY}
  let instEntries = new Map();
  let landmarkUpdaters = [];
  let blockers = [];
  let financeFxLastId = null, financeFxLive = [];

  let transitDyn = null;
  let rebuildKey = '$';

    // ---- 尾气 / 航迹云合批粒子池（单 Draw Call，60fps 丝滑渲染汽车尾气与飞机双翼凝结尾迹） ----
    const EXHAUST_MAX = 260;
    const exhaustMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }),
      EXHAUST_MAX
    );
    exhaustMesh.count = 0; exhaustMesh.frustumCulled = false; exhaustMesh.renderOrder = 4;
    exhaustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(exhaustMesh);
    const exhaustPool = [];
    const _exDummy = new THREE.Object3D();
    const _exCol = new THREE.Color();
    function spawnExhaust(x, y, z, vx, vy, vz, r0, r1, life, hex) {
      if (exhaustPool.length >= EXHAUST_MAX) exhaustPool.shift();
      exhaustPool.push({ x, y, z, vx, vy, vz, r0, r1, age: 0, life, hex });
    }
    function updateExhaust(dtSec) {
      let count = 0;
      for (let i = exhaustPool.length - 1; i >= 0; i--) {
        const p = exhaustPool[i];
        p.age += dtSec;
        if (p.age >= p.life) { exhaustPool.splice(i, 1); continue; }
        p.x += p.vx * dtSec; p.y += p.vy * dtSec; p.z += p.vz * dtSec;
        const f = p.age / p.life;
        // 先舒展后消散，视觉自然柔和
        const s = lerp(p.r0, p.r1, f) * (1 - f * f * 0.85);
        _exDummy.position.set(p.x, p.y, p.z);
        _exDummy.scale.setScalar(Math.max(0.05, s));
        _exDummy.updateMatrix();
        exhaustMesh.setMatrixAt(count, _exDummy.matrix);
        exhaustMesh.setColorAt(count, _exCol.setHex(p.hex));
        count++;
      }
      exhaustMesh.count = count;
      exhaustMesh.instanceMatrix.needsUpdate = true;
      if (exhaustMesh.instanceColor) exhaustMesh.instanceColor.needsUpdate = true;
    }

  // ---- 软粒子（云 / 雨 / 雪） ----
  const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
  {
    // 24 朵云 × 4 个云团用 1 个 InstancedMesh 合批（原来是 96 个 Mesh）
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 1, metalness: 0 });
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const puffs = new THREE.InstancedMesh(puffGeo, cloudMat, 24 * 4);
    const dm = new THREE.Object3D();
    let pi = 0;
    for (let i = 0; i < 24; i++) {
      const ang = i / 24 * TAU, rad = 3300 + hash01(i * 17) * 3000;
      const cy = -430 - hash01(i * 41) * 480;
      for (let k = 0; k < 4; k++) {
        const r = 170 + hash01(i * 31 + k) * 150;
        dm.position.set(Math.cos(ang) * rad + (k - 1.5) * 160, cy + (hash01(k * 9) - .5) * 50, Math.sin(ang) * rad * .82 + (k % 2 ? 70 : -60));
        dm.scale.set(r * 1.4, r * .6, r * 1.1); dm.rotation.set(0, 0, 0); dm.updateMatrix();
        puffs.setMatrixAt(pi++, dm.matrix);
      }
    }
    puffs.instanceMatrix.needsUpdate = true; puffs.frustumCulled = false;
    cloudGroup.add(puffs);
  }

  const rainCount = 520;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - .5) * 3600;
    rainPos[i * 3 + 1] = Math.random() * 1500;
    rainPos[i * 3 + 2] = (Math.random() - .5) * 3000;
  }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xdcecff, size: 8, transparent: true, opacity: .62, depthWrite: false });
  const rainPoints = new THREE.Points(rainGeo, rainMat); rainPoints.visible = false; rainPoints.frustumCulled = false; scene.add(rainPoints);

  // ---- 应急现场 / 街面垃圾 动态特效 ----
  const fxMap = new Map();
  function fxGlowTex(kind) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 62);
    if (kind === 'flame') { g.addColorStop(0, 'rgba(255,245,190,.98)'); g.addColorStop(.4, 'rgba(255,166,50,.82)'); g.addColorStop(1, 'rgba(255,80,15,0)'); }
    else if (kind === 'smoke') { g.addColorStop(0, 'rgba(180,186,193,.56)'); g.addColorStop(1, 'rgba(120,125,132,0)'); }
    else if (kind === 'med') { g.addColorStop(0, '#fff'); g.addColorStop(.55, '#ffdbd5'); g.addColorStop(1, 'rgba(255,70,60,0)'); }
    else { g.addColorStop(0, '#fff'); g.addColorStop(.4, 'rgba(90,160,255,.8)'); g.addColorStop(1, 'rgba(70,110,255,0)'); }
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    if (kind === 'med') { c.fillStyle = '#e03b30'; c.fillRect(52, 22, 24, 84); c.fillRect(22, 52, 84, 24); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const _fxt = { flame: fxGlowTex('flame'), smoke: fxGlowTex('smoke'), med: fxGlowTex('med'), blue: fxGlowTex('blue') };
  function makeIncidentFx(inc) {
    const group = new THREE.Group();
    const kind = inc.kind === 'fire' ? 'fire' : inc.kind === 'medical' ? 'medical' : 'crime';
    const sprites = [];
    const x = inc.tx ?? 0, z = inc.ty ?? 0;
    group.position.set(x, 0, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(20, 25, 32), new THREE.MeshBasicMaterial({ color: kind === 'fire' ? 0xff7a3a : kind === 'medical' ? 0xff4038 : 0x4a7dff, transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .6; group.add(ring);
    const n = kind === 'fire' ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: kind === 'fire' ? _fxt.flame : kind === 'medical' ? _fxt.med : _fxt.blue, transparent: true, depthWrite: false, opacity: .9, blending: kind === 'medical' ? THREE.NormalBlending : THREE.AdditiveBlending });
      const sp = new THREE.Sprite(mat); sp.position.set((i - 2) * 6, 20 + i % 2 * 7, i % 2 ? 4 : -4);
      sp.scale.setScalar(24); group.add(sp); sprites.push(sp);
    }
    if (kind === 'fire') {
      for (let i = 0; i < 5; i++) {
        const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: _fxt.smoke, transparent: true, depthWrite: false, opacity: .35 }));
        sm.position.set((i - 2) * 4, 30, 2); sm.scale.setScalar(26); group.add(sm); sm.userData.smoke = true; sprites.push(sm);
      }
    }
    return { group, sprites, ring, kind };
  }
  let fxNext = 0;
  function syncIncidentFx(w, nowSec, dtSec) {
    fxNext += dtSec;
    const active = new Map();
    for (const inc of w.incidents || []) if (inc && inc.stage !== 'resolved') active.set(inc.id, inc);
    for (const [id, f] of fxMap) if (!active.has(id)) { fxGroup.remove(f.group); disposeTree(f.group); fxMap.delete(id); }
    for (const [id, inc] of active) {
      let f = fxMap.get(id);
      if (!f) { f = makeIncidentFx(inc); fxMap.set(id, f); fxGroup.add(f.group); }
      f.group.position.set(inc.tx ?? inc.x ?? f.group.position.x, 0, inc.ty ?? inc.y ?? f.group.position.z);
      for (let i = 0; i < f.sprites.length; i++) {
        const sp = f.sprites[i];
        if (sp.userData.smoke) {
          const t = (fxNext * .16 + i * .22) % 1;
          sp.position.y = 24 + t * 70; sp.position.x = Math.sin(t * 7 + i) * 10;
          sp.scale.setScalar(20 + t * 48); sp.material.opacity = (1 - t) * .48;
        } else {
          const k = 1 + .18 * Math.sin(fxNext * 9 + i * 1.4);
          sp.scale.setScalar((f.kind === 'fire' ? 22 + i % 2 * 10 : 20) * k);
          sp.material.opacity = .68 + .25 * Math.sin(fxNext * 7 + i);
          sp.position.y = 18 + Math.sin(fxNext * 4 + i) * 3 + (f.kind === 'fire' ? i % 2 * 6 : 0);
        }
      }
      f.ring.material.opacity = .45 + .3 * Math.sin(fxNext * 4);
    }
  }
  const litterMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 1.7, 2.1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), 40);
  litterMesh.count = 0; litterMesh.frustumCulled = false; scene.add(litterMesh);
  const _litDummy = new THREE.Object3D(); const _litCol = new THREE.Color();
  function syncLitter(w) {
    const arr = w.sanitation?.litter || [];
    const n = Math.min(40, arr.length);
    for (let i = 0; i < n; i++) {
      const l = arr[i];
      _litDummy.position.set(l.x, .9, l.y); _litDummy.rotation.set(0, (l.id || i) * 1.7, 0); _litDummy.scale.setScalar(.8 + ((l.id || i) % 4) * .18); _litDummy.updateMatrix();
      litterMesh.setMatrixAt(i, _litDummy.matrix);
      litterMesh.setColorAt(i, _litCol.set(l.kind === 1 ? 0x9bc46a : l.kind === 2 ? 0xe0b659 : 0xcdd4d3));
    }
    litterMesh.count = n; litterMesh.instanceMatrix.needsUpdate = true;
    if (litterMesh.instanceColor) litterMesh.instanceColor.needsUpdate = true;
  }

  // ---- 2D 铭牌/气泡叠加层 ----
  const labelCanvas = document.createElement('canvas');
  labelCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;';
  canvas.after(labelCanvas);
  const lctx = labelCanvas.getContext('2d');
  let LW = 1, LH = 1, LDpr = 1;

  // -------------------------------------------------------------------------
  // 静态世界重建：地形/水体/道路/建筑/地标/车站/施工工地
  // -------------------------------------------------------------------------
  function limitCastShadow(root, keep = 2) {
    const list = [];
    root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      list.push([o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0, o]);
    }});
    list.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < list.length; i++) list[i][1].castShadow = i < keep;
  }
  function disposeTree(root) {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose && o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (!m) continue;
        if (m.map && !m.userData?.sharedMap) m.map.dispose?.();
        m.dispose?.();
      }
    });
    while (root.children.length) root.remove(root.children[0]);
  }
  function setPick(obj, pick) { obj.traverse(o => { o.userData.pick = pick; }); }

  function syncStalls(w) {
    const open = (w.marketStalls || []).filter(s => s.ends > w.t);
    const key = open.map(s => s.id).join(',');
    if (key === stallKey) return;
    stallKey = key;
    disposeTree(stallRoot);
    for (const s of open) {
      const stall = new THREE.Group();
      stall.position.set(s.x, .5, s.y);
      const wood = new THREE.MeshStandardMaterial({color: 0x775840});
      const cloth = new THREE.MeshStandardMaterial({color: {meal:0xcf6248,produce:0x577e51,fortune:0x4a567c}[s.kind]});
      const block = (width,height,depth,x,y,z,material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),material);
        mesh.position.set(x,y,z);
        stall.add(mesh);
      };
      block(17,1.3,9,0,6,0,wood);
      for(const x of [-7,7])for(const z of [-3.5,3.5])block(.8,12,.8,x,6,z,wood);
      block(19,1.2,11,0,12.5,0,cloth);
      stallRoot.add(stall);
    }
  }

  function buildLandmarks(w) {
    const g = new THREE.Group();
    const mm = new Map();
    const M = (c, rough = .86, em = 0) => {
      const key = c + ':' + rough + ':' + em;
      if (!mm.has(key)) mm.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: .03, emissive: em, emissiveIntensity: 0 }));
      return mm.get(key);
    };
    const box = (parent, w, h, d, x, y, z, mat, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
      parent.add(m); return m;
    };
    const cyl = (parent, rt, rb, h, seg, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
      parent.add(m); return m;
    };
    const updaters = [];
    const wood = M(0x9a734b), darkWood = M(0x6f5237), stone = M(0xcfc5ad), stoneDark = M(0x9f9685);
    const hedge = M(0x4e8e52), gold = M(0xd8b458, .5, 0x5a3c08);
    const bench = (x, z, ry) => {
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry;
      box(grp, 15, 1.5, 4.4, 0, 3.4, 0, wood);
      box(grp, 15, 5.5, 1.1, 0, 6.2, -2.1, wood);
      box(grp, 1.3, 3.1, 4.0, -5.6, 1.55, 0, darkWood); box(grp, 1.3, 3.1, 4.0, 5.6, 1.55, 0, darkWood);
      g.add(grp); return grp;
    };

    // ---- 公园：喷泉 / 四角凉亭 / 秋千 / 长椅 / 步道（与活动坐标对齐） ----
    const park = B[7];
    if (park) {
      const px = park.x, pz = park.y;
      const pav = new THREE.Mesh(new THREE.CircleGeometry(65, 44), M(0xd2c9aa, .98));
      pav.rotation.x = -Math.PI / 2; pav.position.set(px, .06, pz); pav.receiveShadow = true; g.add(pav);
      const rim = new THREE.Mesh(new THREE.RingGeometry(65, 70, 44), M(0xb9af97, .95));
      rim.rotation.x = -Math.PI / 2; rim.position.set(px, .075, pz); g.add(rim);
      // 喷泉（放大约 3 倍：池径 33，含三层水盆与 5 股喷流）
      cyl(g, 33, 37.5, 6.5, 32, px, 3.1, pz, stone);
      const fw = new THREE.Mesh(new THREE.CircleGeometry(28, 40), new THREE.MeshStandardMaterial({ color: 0x65cdd7, roughness: .25, metalness: .05, transparent: true, opacity: .88, emissive: 0x4bb3c0, emissiveIntensity: .12 }));
      fw.rotation.x = -Math.PI / 2; fw.position.set(px, 6.35, pz); g.add(fw);
      cyl(g, 6.6, 8.4, 8.5, 16, px, 10.5, pz, stone);
      const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(16.8, 9.6, 3.6, 28), stone); topBowl.position.set(px, 16.8, pz); g.add(topBowl);
      const jetMat = new THREE.MeshStandardMaterial({ color: 0xdaf9ff, transparent: true, opacity: .62, roughness: .15, emissive: 0x90dfe0, emissiveIntensity: .22 });
      const jets = [];
      for (let k = 0; k < 5; k++) {
        const j = new THREE.Mesh(new THREE.CylinderGeometry(.9, 3.4, 20 + k % 3 * 12, 8), jetMat);
        j.position.set(px + (k - 2) * 5.2, 23 + k % 3 * 6, pz); g.add(j); jets.push(j);
      }
      const topJet = new THREE.Mesh(new THREE.CylinderGeometry(.5, 2.5, 34, 8), jetMat); topJet.position.set(px, 36, pz); g.add(topJet); jets.push(topJet);
      updaters.push((t) => { for (let k = 0; k < jets.length; k++) jets[k].scale.y = .85 + .14 * Math.sin(t * 3.2 + k * 1.7); jetMat.opacity = .55 + .08 * Math.sin(t * 2.5); });
      // 四角凉亭（在公园东侧）
      const gz = new THREE.Group(); gz.position.set(px + 38, 0, pz - 10); g.add(gz);
      for (const [sx, sz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) cyl(gz, 1.5, 1.8, 25, 8, sx, 12.5, sz, wood);
      box(gz, 26, 1.6, 26, 0, 25, 0, darkWood);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(21, 12, 4), M(0x8a5550)); roof.position.set(0, 32, 0); roof.rotation.y = Math.PI / 4; gz.add(roof);
      cyl(gz, 7, 7, .5, 16, 0, 25.8, 0, stone);
      // 秋千（与活动点 -46,-18 对齐）
      const sw = new THREE.Group(); sw.position.set(px - 46, 24, pz - 18); g.add(sw);
      for (const sx of [-11, 11]) { box(g, 1.4, 24, 1.4, px - 46 + sx, 12, pz - 18 - 3, darkWood); box(g, 1.4, 24, 1.4, px - 46 + sx, 12, pz - 18 + 3, darkWood); }
      box(g, 26, 1.4, 1.4, px - 46, 24, pz - 18, darkWood);
      const seat = new THREE.Group(); seat.position.set(0, 0, 0); sw.add(seat);
      box(seat, .5, 17, .5, -3.4, -8.5, 0, darkWood); box(seat, .5, 17, .5, 3.4, -8.5, 0, darkWood);
      box(seat, 8.5, 1.3, 3.8, 0, -17, 0, wood);
      updaters.push((t) => { sw.rotation.x = Math.sin(t * 1.15) * .28; });
      // 长椅（活动 sit 点）与花圃环绕
      bench(px + 42, pz - 30, 0); bench(px - 42, pz + 22, Math.PI); bench(px + 10, pz + 52, Math.PI);
      for (const [bx0, bz0] of [[-36, -36], [35, -30], [-30, 36], [40, 36], [0, -46]]) {
        box(g, 16, 2.2, 4, px + bx0, 1.2, pz + bz0, stoneDark);
        for (let k = 0; k < 3; k++) {
          const f = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 0), M(k % 2 ? 0xe890a4 : 0xf3cc62, .8));
          f.position.set(px + bx0 - 5 + k * 5, 4.2, pz + bz0); g.add(f);
        }
      }
      // 公园路灯（带 emissive，用 updater 控制夜晚）
      const parkLampMat = new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xffc95c, emissiveIntensity: 0 });
      for (const [lx, lz] of [[-52, 20], [52, 20], [-52, -40], [52, -40], [0, 58]]) {
        cyl(g, .8, 1.3, 26, 6, px + lx, 13, pz + lz, darkWood);
        const b = new THREE.Mesh(new THREE.SphereGeometry(2.3, 8, 8), parkLampMat); b.position.set(px + lx, 27, pz + lz); g.add(b);
      }
      updaters.push((t, nightF) => { parkLampMat.emissiveIntensity = nightF * 1.8; });
    }

    // ---- 拾光广场：圆形地砖 / 中央喷泉雕塑 / 长椅 / 灯 ----
    const plaza = B[11];
    if (plaza) {
      const px = plaza.x, pz = plaza.y;
      for (const [rad, y, color] of [[55, .055, 0xd8ceb4], [35, .065, 0xcabf9f], [15, .075, 0xbcae8f]]) {
        const c = new THREE.Mesh(new THREE.CircleGeometry(rad, 48), M(color, .96));
        c.rotation.x = -Math.PI / 2; c.position.set(px, y, pz); c.receiveShadow = true; g.add(c);
      }
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU;
        const bar = box(g, 2.4, .12, 24, px + Math.cos(a) * 38, .09, pz + Math.sin(a) * 38, M(0xbcb092, .96), -a + Math.PI / 2);
      }
      // 中央雕塑
      cyl(g, 8, 10, 4, 20, px, 2, pz, stone);
      box(g, 3.2, 15, 3.2, px, 11.5, pz, gold);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 10), gold); globe.position.set(px, 22, pz); globe.castShadow = true; g.add(globe);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, .5, 6, 28), gold); ring.position.set(px, 22, pz); ring.rotation.x = Math.PI / 2.4; g.add(ring);
      updaters.push((t) => { ring.rotation.z = t * .25; globe.rotation.y = t * .22; });
      for (let k = 0; k < 4; k++) {
        const a = k / 4 * TAU + .4;
        bench(px + Math.cos(a) * 30, pz + Math.sin(a) * 30, -a + Math.PI / 2);
      }
      cyl(g, .9, 1.5, 30, 6, px + 44, 15, pz + 30, darkWood);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), parkLampMat2()); gl.position.set(px + 44, 31, pz + 30); g.add(gl);
    }
    function parkLampMat2() { const m = new THREE.MeshStandardMaterial({ color: 0xffedb0, emissive: 0xffc95c, emissiveIntensity: 0 }); updaters.push((t, n) => { m.emissiveIntensity = n * 1.7; }); return m; }

    // 墓园的石墙、南向入口和墓位与寻路共用坐标。
    const cem = B[10];
    if (cem) {
      const garden = new THREE.Group();
      garden.position.set(cem.x,0,cem.y); garden.rotation.y=-(cem.yaw||0);g.add(garden);
      const pale=M(0xa7a492,.98),cap=M(0x65766c,.91),path=M(0xc8c1a5,.95),hedge=M(0x48674d,.98);
      const {halfWidth,halfDepth}=cemetery;
      box(garden,halfWidth*2,.12,halfDepth*2,0,.07,0,M(0x77865d,.98));
      box(garden,21,.17,halfDepth*2+23,0,.13,7,path);
      for(let z=-79;z<=97;z+=17)box(garden,halfWidth*2-12,.15,5.5,0,.14,z,path);
      for(const [x,z,w,d] of cemetery.walls){
        box(garden,w*2,10,d*2,x,5,z,pale);
        box(garden,w*2+1.1,1.7,d*2+1.1,x,10.3,z,cap);
      }
      for(const x of [-17,17]){
        box(garden,7,25,7,x,12.5,halfDepth,pale);
        box(garden,9,2,9,x,25.5,halfDepth,cap);
        cyl(garden,1.1,1.4,12,7,x,12,halfDepth+11,darkWood);
        cyl(garden,3,2.2,3,8,x,19,halfDepth+11,M(0xf0c67a,.42));
      }
      box(garden,42,2.3,5,0,28,halfDepth,cap);
      const sign=new THREE.Mesh(new THREE.PlaneGeometry(28,7),new THREE.MeshBasicMaterial({
        map:makeTextTexture('静园墓园',{bg:'#42584e',fg:'#fff2d2'}),transparent:true,side:THREE.DoubleSide
      }));
      sign.position.set(0,23,halfDepth+3.6);garden.add(sign);
      const memorial = M(0xb8b9ac,.93);
      const outline=new THREE.Shape();
      outline.moveTo(-3.8,0);outline.lineTo(3.8,0);outline.lineTo(3.8,9);
      outline.absarc(0,9,3.8,0,Math.PI,false);outline.lineTo(-3.8,0);outline.closePath();
      const stoneGeo=new THREE.ExtrudeGeometry(outline,{depth:2.8,bevelEnabled:false,curveSegments:12});
      stoneGeo.translate(0,0,-1.4);
      for(const [i,p] of graves(w.people||[]).slice(0,96).entries()){
        const gp=gravePoint(i);
        const base=new THREE.Mesh(stoneGeo,memorial);
        base.position.set(gp.x,2,gp.y);base.rotation.y=-(cem.yaw||0);g.add(base);
        const nameMaterial=new THREE.MeshBasicMaterial({map:makeTextTexture(p.name,{bg:'#b8b9ac',fg:'#1f2922',h:96}),polygonOffset:true,polygonOffsetFactor:-1});
        for(const side of [-1,1]){
          const inscription=new THREE.Mesh(new THREE.PlaneGeometry(6.9,3),nameMaterial);
          inscription.rotation.y=side<0?Math.PI:0;inscription.position.set(0,6.7,side*1.42);base.add(inscription);
        }
        if(p.flowersUntil>w.t){
          const [x,z]=localPoint(cem,[ -58,-44,-30,-16,16,30,44,58 ][i%8],-83+Math.floor(i/8)*17);
          const flowers=new THREE.Mesh(new THREE.SphereGeometry(2.1,7,5),M(0xf0cad1,.88));
          flowers.position.set(x,1.7,z);g.add(flowers);
        }
      }
      for(const x of [-66,66])for(const z of [-91,-55,-18,20,57,90]){
        cyl(garden,1.2,1.7,10,6,x,5,z,darkWood);
        const tree=new THREE.Mesh(new THREE.ConeGeometry(5.7,20,8),hedge);
        tree.position.set(x,16,z);garden.add(tree);
      }
      const pickPad = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth*2,halfDepth*2),new THREE.MeshBasicMaterial({visible:false}));
      pickPad.rotation.x=-Math.PI/2;pickPad.position.y=.2; garden.add(pickPad);
      setPick(garden,{type:'room',id:10}); pickRoots.push(garden);
    }

    // ---- 南北农场：大片连绵多亩四季农田、红顶大谷仓、灌溉水渠、土路衔接主干道、木栅栏与草垛 ----
    const locOf = (b, lx, lz) => [b.x + lx * Math.cos(b.yaw || 0) - lz * Math.sin(b.yaw || 0), b.y + lx * Math.sin(b.yaw || 0) + lz * Math.cos(b.yaw || 0)];
    const curSeason = seasonOf(w.t).index;
    for (const id of [4, 5]) {
      const b = B[id]; if (!b) continue;
      const grp = new THREE.Group(); grp.position.set(b.x, 0, b.y); grp.rotation.y = -(b.yaw || 0); g.add(grp);
      // 选择最空旷且绝不压路、绝不压邻近建筑/机构的农田位置
      const dirs = [[0, -104], [0, 104], [-128, 0], [128, 0], [0, -82], [0, 82], [-78, -78], [78, -78]];
      let bestDir = null, bestClear = -1e9;
      for (const [ox, oz] of dirs) {
        const samples = [[ox, oz], [ox - 98, oz - 58], [ox + 98, oz - 58], [ox - 98, oz + 58], [ox + 98, oz + 58], [ox, oz - 58], [ox, oz + 58]];
        let minRoad = 999, minOther = 999, validLand = true;
        for (const [sx, sz] of samples) {
          const [px, pz] = locOf(b, sx, sz);
          if (!islandAt(px, pz, 24) || isInWater(px, pz, 18)) { validLand = false; break; }
          minRoad = Math.min(minRoad, nearestRoadInfo(px, pz).dist);
          for (const q of B) if (q && q.id !== id) minOther = Math.min(minOther, Math.hypot(q.x - px, q.y - pz));
          for (const ins of (w.institutions || [])) minOther = Math.min(minOther, Math.hypot((ins.x || 0) - px, (ins.y || 0) - pz));
        }
        if (!validLand || minRoad < 34 || minOther < 78) continue;
        const score = Math.min(minRoad, 110) * 3 + Math.min(minOther, 160) * 2;
        if (score > bestClear) { bestClear = score; bestDir = [ox, oz]; }
      }
      if (!bestDir) continue;
      const [fx, fz] = bestDir;
      const soil = M(curSeason === 3 ? 0xa99e90 : 0x73523a, 1);
      box(grp, 208, .48, 126, fx, .24, fz, soil);
      // 十字田埂 + 灌溉主水渠
      box(grp, 202, .52, 6, fx, .27, fz, M(0x52b6c4, .35));
      box(grp, 6, .52, 120, fx, .27, fz, M(0xb49c78, .96));
      // 12 条多亩丰茂四季作物垄（春嫩苗/夏翠绿高株/秋金黄麦浪/冬白雪覆垄）
      const cropCols = [
        [0x6cb858, 0x82cc68],
        [0x469648, 0x5cb252],
        [0xdca844, 0xe8be58],
        [0xdfe8e6, 0xcad6d4],
      ][curSeason];
      const cropH = curSeason === 0 ? 3.5 : curSeason === 1 ? 6.6 : curSeason === 2 ? 7.6 : 2.4;
      for (const side of [-1, 1]) {
        for (let r = 0; r < 6; r++) {
          const rz = fz + side * (10 + r * 8.4);
          const col = cropCols[r % 2];
          box(grp, 92, cropH, 4.4, fx - 50, .48 + cropH / 2, rz, M(col, .92));
          box(grp, 92, cropH, 4.4, fx + 50, .48 + cropH / 2, rz, M(cropCols[(r + 1) % 2], .92));
        }
      }
      // 围栏与立柱
      const fence = M(0xc8b28c, .95);
      box(grp, 212, 5.8, 1.5, fx, 2.9, fz - 63, fence); box(grp, 212, 5.8, 1.5, fx, 2.9, fz + 63, fence);
      box(grp, 1.5, 5.8, 126, fx - 106, 2.9, fz, fence); box(grp, 1.5, 5.8, 126, fx + 106, 2.9, fz, fence);
      for (let k = -104; k <= 104; k += 20) {
        box(grp, 2.0, 8.5, 2.0, fx + k, 4.2, fz - 63, fence);
        box(grp, 2.0, 8.5, 2.0, fx + k, 4.2, fz + 63, fence);
      }
      // 更大红白谷仓 + 圆草垛群
      box(grp, 32, 22, 24, fx - 76, 11, fz - 42, M(0xb84a3c, .88));
      const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(23, 13, 4), M(0x544a42, .9));
      barnRoof.position.set(fx - 76, 28.5, fz - 42); barnRoof.rotation.y = Math.PI / 4; barnRoof.castShadow = true; grp.add(barnRoof);
      box(grp, 11, 13, 1.3, fx - 76, 6.5, fz - 29.5, M(0xf5eee0, .9));
      for (const [hx, hz, hr] of [[72, -42, 7.2], [86, -38, 6.2], [78, -28, 5.5], [90, -24, 5.0]]) {
        cyl(grp, hr, hr, hr * 1.45, 10, fx + hx, hr * 0.72, fz + hz, M(0xd8bc6c, .95));
      }
      // 土石乡道直接连到最近主干道，消除农场与马路之间的悬空/割裂感
      const nr = nearestRoadInfo(b.x, b.y);
      if (nr && nr.pt && nr.dist > 14 && nr.dist < 380) {
        const dx = nr.pt[0] - b.x, dz = nr.pt[1] - b.y, len = Math.hypot(dx, dz);
        const mx = (b.x + nr.pt[0]) / 2, mz = (b.y + nr.pt[1]) / 2;
        const ang = Math.atan2(dx, dz);
        box(g, 18, .28, len, mx, .14, mz, M(0xc7b18a, .98), ang);
        // 土路两侧点缀青石缘石
        for (let s = 18; s < len - 18; s += 26) {
          const sx = b.x + dx * (s / len), sz = b.y + dz * (s / len);
          const nx = -dz / len, nz = dx / len;
          box(g, 3.2, .7, 4.8, sx + nx * 10.5, .35, sz + nz * 10.5, M(0x9a968c, .95), ang);
          box(g, 3.2, .7, 4.8, sx - nx * 10.5, .35, sz - nz * 10.5, M(0x9a968c, .95), ang);
        }
      }
    }

    // ---- 建筑门前个性化衔接（青石板/木台阶/沙土路/花篮/花丛/木栅栏）+ 每家与商超停车场 ----
    parkingSlots.clear();
    const stoneSlabMat = M(0x9ea3a6, .94), gravelMat = M(0xcab998, .98), sandMat = M(0xdac8a4, .98);
    const woodStepMat = M(0xa97b4c, .92), picketMat = M(0xede6d8, .92), shrubMat = M(0x4c8a4a, .92);
    const asphaltParkMat = M(0x434a54, .94), parkLineMat = M(0xf0ece0, .85);
    const flowerCols = [0xe86b7a, 0xf2c14e, 0xc47be8, 0xff8c5a, 0x7bc2e8];
    for (const b of B) {
      if (!b || outdoors.includes(b.id)) continue;
      const ar = effectiveArch.get(b.id) || resolveArch({ ...b, arch: undefined });
      if (ar === 'outdoor') continue;
      const yaw = b.yaw || 0;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const toW = (lx, lz) => [b.x + lx * cosY - lz * sinY, b.y + lx * sinY + lz * cosY];
      const style = b.id % 4;
      const nr = nearestRoadInfo(b.x, b.y);
      // 1) 门口至道路衔接小径（青石板 / 木台阶 / 碎石土 / 沙石）
      const pathLen = clamp((nr?.dist || 52) - 24, 18, 56);
      const [px, pz] = toW(0, 30 + pathLen / 2);
      if (!isInWater(px, pz, 8)) {
        if (style === 0) {
          // 青石板砖步石
          for (let s = 0; s < pathLen; s += 9) {
            const [sx, sz] = toW((s % 18 === 0 ? 1.2 : -1.2), 30 + s);
            box(g, 11.5, .36, 6.2, sx, .18, sz, stoneSlabMat, -yaw);
          }
        } else if (style === 1) {
          // 门前三级木台阶 + 碎石引道
          for (let st = 0; st < 3; st++) {
            const [sx, sz] = toW(0, 29 + st * 3.2);
            box(g, 14 - st * 1.2, 1.6 - st * .45, 3.0, sx, (1.6 - st * .45) / 2, sz, woodStepMat, -yaw);
          }
          box(g, 12, .26, Math.max(10, pathLen - 10), px, .13, pz, gravelMat, -yaw);
        } else if (style === 2) {
          // 细沙土小径
          box(g, 13, .24, pathLen, px, .12, pz, sandMat, -yaw);
        } else {
          // 整块石板引道
          box(g, 13.5, .28, pathLen, px, .14, pz, stoneSlabMat, -yaw);
        }
      }
      // 2) 住宅门口花篮、花丛与矮木栅栏
      if (ar === 'house' || ar === 'apartment' || ar === 'cafe' || ar === 'shop') {
        for (const side of [-1, 1]) {
          const [fx, fz] = toW(side * 16, 33);
          if (!isInWater(fx, fz, 6)) {
            // 花篮（陶盆 + 彩花簇）
            cyl(g, 2.4, 1.8, 3.2, 8, fx, 1.6, fz, M(0xb86b44, .9));
            const fl = new THREE.Mesh(new THREE.SphereGeometry(2.6, 7, 6), M(flowerCols[(b.id + (side > 0 ? 1 : 0)) % flowerCols.length], .8));
            fl.position.set(fx, 4.0, fz); g.add(fl);
            // 花丛灌木
            const [bx, bz] = toW(side * 24, 34);
            const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(3.6, 0), shrubMat);
            sh.position.set(bx, 2.6, bz); g.add(sh);
          }
        }
        if (ar === 'house' && (b.id % 2 === 0)) {
          // 住宅门前两侧白色矮栅栏
          for (const side of [-1, 1]) {
            const [fx, fz] = toW(side * 22, 40);
            if (!isInWater(fx, fz, 6)) {
              box(g, 18, 4.2, 1.0, fx, 2.1, fz, picketMat, -yaw);
              for (const k of [-7, 0, 7]) {
                const [kx, kz] = toW(side * 22 + k, 40);
                box(g, 1.3, 5.4, 1.3, kx, 2.7, kz, picketMat, -yaw);
              }
            }
          }
        }
      }
      // 3) 每家每户专属停车位 + 超市/医院/酒店/政务大停车场（与服务端共用同一布局）
      const parkLayout=parkingLayoutFor({...b,arch:ar});
      if(parkLayout){
        const {bays,width:lotW,depth:lotD,sideSign,centerLocalX,x:lx,z:lz,slots:slotsArr}=parkLayout;
        box(g, lotW, .3, lotD, lx, .15, lz, asphaltParkMat, -yaw);
        for(let k=0;k<bays;k++){
          const offX=(k-(bays-1)/2)*17;
          const [lx1,lz1]=toW(centerLocalX+offX-8.2,6);
          box(g, .7, .35, lotD-4, lx1, .18, lz1, parkLineMat, -yaw);
          const [bx1,bz1]=toW(centerLocalX+offX,-4);
          box(g, 11, 1.1, 1.4, bx1, .55, bz1, M(0xd8b24c,.85), -yaw);
        }
        parkingSlots.set(b.id,slotsArr);
      }
    }

    // ---- 快递驿站 3D 货柜亭 + 包裹堆 + 电动三轮快递车（自动避让道路、水域与邻近建筑） ----
    if (B[0]) {
      const sup = B[0];
      let exPos = null;
      for (const [ox, oz] of [[68, 14], [-68, 14], [0, -56], [56, -42], [-56, -42]]) {
        const [cx, cz] = locOf(sup, ox, oz);
        if (!islandAt(cx, cz, 22) || isInWater(cx, cz, 12) || nearestRoadInfo(cx, cz).dist < 42) continue;
        if (B.some(q => q && q.id !== 0 && Math.hypot(q.x - cx, q.y - cz) < 88)) continue;
        if ((w.institutions || []).some(ins => Math.hypot((ins.x || 0) - cx, (ins.y || 0) - cz) < 88)) continue;
        exPos = [cx, cz];
        break;
      }
      if (exPos) {
      const [ex, ez] = exPos;
      const exGrp = new THREE.Group(); exGrp.position.set(ex, 0, ez); exGrp.rotation.y = -(sup.yaw || 0); g.add(exGrp);
      box(exGrp, 40, .5, 28, 0, .25, 0, M(0xd8d1c2, .95));
      // 快递货柜亭主体 + 暖橙顶棚
      box(exGrp, 30, 18, 18, 0, 9.2, -3, M(0xf6f2e8, .86));
      box(exGrp, 34, 3.2, 22, 0, 19.6, -2, M(0xe07832, .78));
      // 蓝绿智能取件柜格
      for (const gx of [-9, 0, 9]) box(exGrp, 7.2, 11, 1.2, gx, 7.2, 6.4, M(gx === 0 ? 0xe5a23e : 0x3b8c7a, .72));
      // 门口整齐包裹纸箱堆
      for (const [px, py, pz, s] of [[-12, 2.5, 9.5, 4.5], [-7, 2.2, 10, 4], [-9.5, 6.2, 9.6, 3.6]]) {
        box(exGrp, s, s, s, px, py, pz, M(0xc89a64, .92));
      }
      // 电动三轮快递小车
      box(exGrp, 10, 7, 14, 13, 5.5, 8, M(0xe07832, .72));
      box(exGrp, 8, 5, 6, 13, 4.5, 16, M(0x3a4650, .8));
      }
    }

    // ---- 垃圾桶（按 sanitation.bins 的楼栋，放在门前一侧） ----
    for (const id of (w.sanitation?.bins || [])) {
      const b = B[id]; if (!b) continue;
      const [dx, dz] = [b.x - Math.sin(b.yaw || 0) * 47, b.y + Math.cos(b.yaw || 0) * 47];
      const side = [Math.cos(b.yaw || 0) * 14, Math.sin(b.yaw || 0) * 14];
      cyl(g, 2.6, 3.2, 7.5, 8, dx + side[0], 3.8, dz + side[1], M(0x3b6c56, .9));
      cyl(g, 3.1, 3.1, .8, 8, dx + side[0], 8.1, dz + side[1], M(0x284b3d, .9));
    }

    // ---- 待开发新区：围栏 + 木牌 ----
    for (const ds of (w.districts || [])) if (!ds.developed) {
      const hw = (ds.w || 198) / 2, hh = (ds.h || 154) / 2;
      const fm = M(0xb6a987, .95);
      for (const [w0, d0, xx, zz] of [[hw * 2, 1.6, 0, -hh], [hw * 2, 1.6, 0, hh], [1.6, hh * 2, -hw, 0], [1.6, hh * 2, hw, 0]]) box(g, w0, 5, d0, ds.x + xx, 2.5, ds.y + zz, fm);
      for (let k = 0; k < 8; k++) { const tx = ds.x - hw + k * hw / 4; cyl(g, .5, .7, 9, 5, tx, 4.5, ds.y - hh, fm); }
    }

    landmarkUpdaters = updaters;
    return g;
  }

  // 建设中工地：脚手架、围挡、塔吊残影
  function buildConstruction(b, plot) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xc7a26d, roughness: .95 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8c8f95, roughness: .7, metalness: .2 });
    const yaw = -(b.yaw || 0);
    for (const x of [-28, 0, 28]) for (const z of [-22, 22]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.8, 46, 1.8), wood); p.position.set(b.x + x * Math.cos(yaw) + z * Math.sin(yaw), 23, b.y - x * Math.sin(yaw) + z * Math.cos(yaw)); g.add(p);
    }
    for (const h of [15, 30, 44]) {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(60, 1.3, 48), wood); ring.position.set(b.x, h, b.y); ring.rotation.y = yaw; g.add(ring);
    }
    const crane = new THREE.Mesh(new THREE.BoxGeometry(2.4, 70, 2.4), steel); crane.position.set(b.x + 36, 35, b.y - 8); g.add(crane);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(60, 2, 2), steel); jib.position.set(b.x + 50, 69, b.y - 8); g.add(jib);
    for (let k = -24; k <= 24; k += 12) { const p = new THREE.Mesh(new THREE.BoxGeometry(5, 1.8, 1.8), wood); p.position.set(b.x - 32, 10 + k + 20, b.y + 30); p.rotation.y = yaw; g.add(p); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(34, 9), new THREE.MeshBasicMaterial({ map: makeTextTexture((plot.name || '施工中').slice(0, 8), { bg: '#f6edd8', fg: '#54432e', border: '#b49c6e' }) }));
    sign.position.set(b.x, 16, b.y + 31); sign.rotation.y = yaw; g.add(sign);
    g.userData.construction = true;
    return g;
  }

  // -------------------------------------------------------------------------
  // 立体交通：机场跑道/航站楼/塔台/客机、高铁高架/列车、地铁口/到站灯
  // -------------------------------------------------------------------------
  function buildTransit(w) {
    const g = new THREE.Group();
    const dyn = { planes: [], hsr: [], metro: [] };
    const grey = new THREE.MeshStandardMaterial({ color: 0x4c5259, roughness: .95 });
    const concrete = new THREE.MeshStandardMaterial({ color: 0xd8d4c7, roughness: .92 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0x6c9fb6, roughness: .25, metalness: .25, emissive: 0x5a8a9c, emissiveIntensity: .15 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xffe7a5, emissive: 0xffc65a, emissiveIntensity: 0 });
    const textMat = (txt, bg) => new THREE.MeshBasicMaterial({ map: makeTextTexture(txt, { bg: bg || 'rgba(27,41,56,.9)', fg: '#fff5da', border: '#d5b86a', h: 96 }), transparent: true });
    const routes = w.routes || [];

    const makePlane = () => {
      const p = new THREE.Group();
      const wm = new THREE.MeshStandardMaterial({ color: 0xf5f7f8, roughness: .38, metalness: .18 });
      const stripe = new THREE.MeshStandardMaterial({ color: 0x3f78ad, roughness: .45, metalness: .12 });
      const bodyG = new THREE.CylinderGeometry(3.4, 3.4, 25, 10); bodyG.rotateX(Math.PI / 2);
      p.add(new THREE.Mesh(bodyG, wm));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7, 10), wm); nose.rotation.x = Math.PI / 2; nose.position.z = 16; p.add(nose);
      const wag = new THREE.Mesh(new THREE.BoxGeometry(43, .7, 8.5), wm); wag.position.z = -1; p.add(wag);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(17, .6, 5.5), wm); tw.position.z = -12; p.add(tw);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(.7, 6.5, 5), stripe); fin.position.set(0, 3, -12.5); p.add(fin);
      for (const sx of [-12, 12]) {
        const en = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 6, 8), stripe); en.rotation.x = Math.PI / 2; en.position.set(sx, -1.8, -2); p.add(en);
      }
      const win = new THREE.Mesh(new THREE.BoxGeometry(4.8, .6, 15), glassM); win.position.y = 1.6; p.add(win);
      p.traverse(o => { if (o.isMesh) o.castShadow = true; });
      return p;
    };
    const makeTrain = () => {
      const t = new THREE.Group();
      const carM = new THREE.MeshStandardMaterial({ color: 0xeef2f5, roughness: .36, metalness: .2 });
      const band = new THREE.MeshStandardMaterial({ color: 0x2f6dba, roughness: .4, metalness: .15 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x375a70, roughness: .25, metalness: .2, emissive: 0xffd77b, emissiveIntensity: .1 });
      for (let c = 0; c < 3; c++) {
        const car = new THREE.Group(); car.position.z = (c - 1) * 30;
        const body = new THREE.Mesh(new THREE.BoxGeometry(12, 9.5, 27), carM); body.castShadow = true; car.add(body);
        for (const yy of [1.4, -2.1]) car.add(new THREE.Mesh(new THREE.BoxGeometry(12.3, 1.0, 25), band)).position.y = yy;
        const side = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 22), glass); side.position.set(6.2, 1.5, 0); car.add(side);
        const side2 = side.clone(); side2.position.x = -6.2; car.add(side2);
        const top = new THREE.Mesh(new THREE.BoxGeometry(9, .7, 24), band); top.position.y = 5.2; car.add(top);
        t.add(car);
      }
      return t;
    };

    // —— 机场 ——
    for (const rt of routes) {
      if (rt.kind !== 'air') continue;
      rt.stops.forEach((st, si) => {
        const other = rt.stops[(si + 1) % rt.stops.length] || st;
        const ddx = other.x - st.x, ddz = other.y - st.y;
        const yaw = Math.atan2(ddx, ddz) || 0;
        const stG = new THREE.Group(); stG.name='station'; stG.position.set(st.x, 0, st.y); stG.rotation.y = yaw; g.add(stG);
        const rw = new THREE.Mesh(new THREE.BoxGeometry(36, .35, 320), grey); rw.position.y = .05; rw.receiveShadow = true; stG.add(rw);
        const markM = new THREE.MeshStandardMaterial({ color: 0xf1f0e5, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        for (let k = -7; k <= 7; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, .06, 8), markM); m.position.set(0, .25, k * 20); stG.add(m); }
        for (const sx of [-15.5, 15.5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.9, .06, 300), markM); m.position.set(sx, .25, 0); stG.add(m); }
        for (const zz of [-148, 148]) for (let k = -3; k <= 3; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, .06, 14), markM); m.position.set(k * 4.2, .25, zz); stG.add(m); }
        // 航站楼（在主跑道一侧）
        const term = new THREE.Group(); term.position.set(62, 0, -18); stG.add(term);
        const tb = new THREE.Mesh(new THREE.BoxGeometry(42, 15, 30), concrete); tb.position.y = 7.5; tb.castShadow = true; term.add(tb);
        const tr = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 34), grey); tr.position.y = 16; term.add(tr);
        for (const side of [-15.5, 15.5]) { const wm = new THREE.Mesh(new THREE.BoxGeometry(34, 6, .4), glassM); wm.position.set(0, 8, side); term.add(wm); }
        const can = new THREE.Mesh(new THREE.BoxGeometry(38, .6, 12), concrete); can.position.set(0, 6.5, 20); term.add(can);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 9), textMat(st.name)); sign.position.set(0, 12, 15.4); term.add(sign);
        // 塔台
        const tower = new THREE.Group(); tower.position.set(-46, 0, -56); stG.add(tower);
        const tt = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 4.6, 30, 10), concrete); tt.position.y = 15; tower.add(tt);
        const tc = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 4.8, 5.2, 10), glassM); tc.position.y = 32; tower.add(tc);
        const troof = new THREE.Mesh(new THREE.ConeGeometry(7, 4, 10), grey); troof.position.y = 36.5; tower.add(troof);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), glowMat); beacon.position.y = 39.5; tower.add(beacon);
        // 跑道灯
        for (let k = -9; k <= 9; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.75, 6, 6), glowMat); l.position.set(18.6, .6, k * 16); stG.add(l); }
        // 待机客机（小）
        const parked = makePlane(); parked.position.set(45, 3.6, 40); parked.rotation.y = 0; parked.scale.setScalar(.62); stG.add(parked);
      });
      const plane = makePlane(); g.add(plane);
      dyn.planes.push({ routeId: rt.id, stops: rt.stops, mesh: plane, smoothPos: Number(rt.pos) || 0 });
    }

    // —— 高铁：自适应净空高架闭环（不与楼体穿插）+ 多条线路列车 ——
    const seenHsrStations = new Set();
    for (const rt of routes) {
      if (rt.kind !== 'hsr') continue;
      const segs = [];
      const occupied = p => blockers.some(b => p.x>b.min.x-9&&p.x<b.max.x+9&&p.z>b.min.z-9&&p.z<b.max.z+9) ||
        nearestRoadInfo(p.x,p.z).dist<42 || isInWater(p.x,p.z,6);
      const edgeCount = rt.loop ? rt.stops.length : Math.max(0, rt.stops.length - 1);
      for (let si = 0; si < edgeCount; si++) {
        const a = rt.stops[si], b = rt.stops[(si + 1) % rt.stops.length], N = 42;
        const pts = [];
        for (let k = 0; k <= N; k++) { const f = k / N; pts.push(new THREE.Vector3(lerp(a.x, b.x, f), 0, lerp(a.y, b.y, f))); }
        // 净空：经过楼体/机构时抬高到楼顶以上，再平滑过渡
        const ys = pts.map(p => {
          let h = 26;
          for (const [bid, an] of labelAnchors) { const bb = B[bid]; if (!bb) continue; if (Math.hypot(bb.x - p.x, bb.y - p.z) < 95) h = Math.max(h, (an.h || 70) + 12); }
          for (const ins of (w.institutions || [])) if (Math.hypot(ins.x - p.x, ins.y - p.z) < 95) h = Math.max(h, 85);
          return h;
        });
        for (let rep = 0; rep < 5; rep++) { const ny = ys.slice(); for (let i = 1; i < N; i++) ny[i] = Math.max(ys[i], ys[i - 1], ys[i + 1]); ys.splice(0, ys.length, ...ny); }
        for (let rep = 0; rep < 4; rep++) { for (let i = 1; i < N; i++) ys[i] = (ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4; }
        for (let k = 0; k <= N; k++) pts[k].y = ys[k];
        const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, 2.2, 6, false), new THREE.MeshStandardMaterial({ color: 0x94a0ad, roughness: .55, metalness: .45 }));
        tube.castShadow = true; g.add(tube);
        const tubeLow = new THREE.Mesh(new THREE.TubeGeometry(curve, 100, 1.1, 5, false).translate(0, -2.8, 0), new THREE.MeshStandardMaterial({ color: 0x78838f, roughness: .7, metalness: .3 }));
        g.add(tubeLow);
        const cols = [];
        for (let i = 2; i < N; i += 5) {
          if(!occupied(pts[i]))cols.push([pts[i].x, pts[i].y, pts[i].z]);
        }
        if (cols.length) {
          const colGeo = new THREE.CylinderGeometry(2.2, 2.8, 1, 6);
          const cm = new THREE.InstancedMesh(colGeo, concrete, cols.length);
          const dm = new THREE.Object3D();
          cols.forEach((c, i) => { dm.position.set(c[0], c[1] / 2, c[2]); dm.scale.set(1, c[1], 1); dm.updateMatrix(); cm.setMatrixAt(i, dm.matrix); });
          cm.castShadow = true; g.add(cm);
        }
        segs.push(pts);
      }
      // 高架站台
      for (let si = 0; si < rt.stops.length; si++) {
        const st = rt.stops[si];
        const stationKey = `${st.x},${st.y}`;
        if (seenHsrStations.has(stationKey)) continue;
        seenHsrStations.add(stationKey);
        const h = si === 0 && segs[0] ? segs[0][0].y : (segs[Math.min(si - 1, segs.length - 1)]?.at(-1)?.y ?? 26);
        const pg = new THREE.Group(); pg.name='station'; pg.position.set(st.x, h, st.y); g.add(pg);
        const floor = new THREE.Mesh(new THREE.BoxGeometry(78, 2, 24), concrete); floor.position.y = 0; pg.add(floor);
        for (const sx of [-30, 30]) { const col = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, 2.4), concrete); col.position.set(sx, -h / 2, 0); pg.add(col); }
        for (const sx of [-30, 30]) for (const sz of [-11, 11]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 12, 1.3), concrete); p.position.set(sx / 2, 7, sz); pg.add(p); }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(80, 1.2, 27), new THREE.MeshStandardMaterial({ color: 0x61819a, roughness: .5, metalness: .25 })); roof.position.y = 13; pg.add(roof);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(54, 9), textMat(st.name)); sign.position.set(0, 8.5, 30); sign.lookAt(new THREE.Vector3(st.x, h + 8, st.y + 30)); pg.add(sign);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(60, .5, 1), glowMat); lamp.position.set(0, 11.5, 10); pg.add(lamp);
        const gateX=st.gateX??st.x,gateZ=st.gateY??st.y;
        const entrance=new THREE.Group(); entrance.position.set(gateX,0,gateZ);g.add(entrance);
        setPick(entrance,{type:'stop',id:st.id});pickRoots.push(entrance);
        const hall=new THREE.Mesh(new THREE.BoxGeometry(27,13,18),concrete);
        hall.position.y=7;entrance.add(hall);
        const front=new THREE.Mesh(new THREE.BoxGeometry(18,8,1),glassM);
        front.position.set(0,5.5,9.2);entrance.add(front);
        const entranceSign=new THREE.Mesh(new THREE.PlaneGeometry(23,5),textMat('进站口'));
        entranceSign.position.set(0,12,9.8);entrance.add(entranceSign);
        const shaft=new THREE.Mesh(new THREE.BoxGeometry(12,h,11),glassM);
        shaft.position.set(0,h/2,-2);entrance.add(shaft);
        const dx=st.x-gateX,dz=st.y-gateZ,span=Math.hypot(dx,dz);
        const corridor=new THREE.Mesh(new THREE.BoxGeometry(12,1.4,span),concrete);
        corridor.position.set(dx/2,h,dz/2);corridor.rotation.y=Math.atan2(dx,dz);entrance.add(corridor);
      }
      const train = makeTrain(); g.add(train);
      dyn.hsr.push({ routeId: rt.id, stops: rt.stops, segs, train, smoothPos: Number(rt.pos) || 0 });
    }

    // —— 地铁口 + 到站指示灯 ——
    for (const rt of routes) {
      if (rt.kind !== 'metro') continue;
      for (const st of rt.stops) {
        const nr = nearestRoadInfo(st.x, st.y);
        const dir = [Math.cos(nr.yaw + Math.PI / 2), Math.sin(nr.yaw + Math.PI / 2)];
        const offX = st.x + dir[0] * 21, offZ = st.y + dir[1] * 21;
        const mg = new THREE.Group(); mg.name='station'; mg.position.set(offX, 0, offZ); mg.rotation.y = -nr.yaw + Math.PI / 2; g.add(mg);
        const sh = new THREE.Mesh(new THREE.BoxGeometry(13, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0x334b60, roughness: .6, metalness: .25 })); sh.position.y = 2.2; mg.add(sh);
        const rf = new THREE.Mesh(new THREE.BoxGeometry(15, .8, 10), new THREE.MeshStandardMaterial({ color: 0xbfc9d2, roughness: .6 })); rf.position.y = 4.9; mg.add(rf);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.6), textMat('M · ' + rt.name.slice(-4), 'rgba(22,59,97,.95)')); sign.position.set(0, 6.8, 0); mg.add(sign);
        const ind = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 8), new THREE.MeshStandardMaterial({ color: 0x58ffb2, emissive: 0x22e383, emissiveIntensity: .35 }));
        ind.position.set(0, 5.7, 4.2); mg.add(ind);
        dyn.metro.push({ stop: st, ind });
      }
    }
    dyn.glowMat = glowMat;
    return { group: g, dyn };
  }

  // -------------------------------------------------------------------------
  // 静态重建总装
  // -------------------------------------------------------------------------
  let instLabelAnchors = [];
  let effectiveArch = new Map();
  function rebuildStatic(w) {
    const season = seasonOf(w.t).index;
    const sig = [season, B.length, (w.plots || []).length, (w.skyIslands || []).length,
      (w.plots || []).map(p => [p.slot,p.open,p.closed,p.name,p.industryKey]).join(','),
      (w.institutions || []).map(i => [i.id,i.x,i.y]).join(','),
      (w.districts || []).map(d => [d.id,d.developed]).join(','),
      graves(w.people||[]).map(p=>[p.id,p.name,p.flowersUntil>w.t]).join(','),
      (w.routes || []).map(r => r.stops.length).join('.')].join('|');
    if (sig === rebuildKey) return;
    rebuildKey = sig;
    disposeTree(worldRoot);
    litBlocks = []; labelAnchors = new Map(); instEntries = new Map(); instLabelAnchors = []; effectiveArch = new Map();
    buildingShells.clear();
    pickRoots = []; blockers = []; transitDyn = null; landmarkUpdaters = [];

    const excludeTrees = obj => {
      const bounds = new THREE.Box3().setFromObject(obj);
      if (!bounds.isEmpty()) blockers.push(bounds);
    };

    // 基础建筑 + AI 扩建地块
    for (const b of B) {
      if (!b) continue;
      const plot = b.id >= baseCount ? (w.plots || [])[b.id - baseCount] : null;
      if (plot && plot.reclaimed) continue;
      if (plot && !plot.open) {
        const site=buildConstruction(b,plot);
        worldRoot.add(site);excludeTrees(site);
        continue;
      }
      const arch = resolveArch({ ...b, arch: undefined });
      if (arch === 'outdoor') continue;
      const entry = buildArchitecture3D({ ...b, arch });
      if (!entry) continue;
      limitCastShadow(entry.group, 2);
      worldRoot.add(entry.group);
      excludeTrees(entry.group);
      setPick(entry.group, { type: 'room', id: b.id });
      pickRoots.push(entry.group);
      buildingShells.set(b.id, entry.group);
      effectiveArch.set(b.id, entry.arch || arch);
      labelAnchors.set(b.id, { h: entry.height || 70, labelY: entry.labelY || entry.height || 70 });

      litBlocks.push({ winMats: entry.winMats || [], nightMats: entry.nightMats || [], occId: b.id, seed: b.id });
    }

    // 公安/消防/法院/监狱/急救等独立机构建筑
    const IK = { fire: 'fire', police_sub: 'police', clinic_sub: 'clinic', court: 'court', prison: 'prison', army: 'military', lottery: 'shop', parking: 'parking' };
    for (const ins of w.institutions || []) {
      try {
        const nr = nearestRoadInfo(ins.x, ins.y);
        const iyaw = ins.yaw ?? Math.atan2(-(nr.pt[0] - ins.x), nr.pt[1] - ins.y);
        const spec = { ...ins, id: 'i_' + ins.id, name: ins.name, instKind: ins.kind, arch: IK[ins.kind] || resolveArch({ name: ins.name }), x: ins.x, y: ins.y, yaw: iyaw };
        const entry = ins.kind === 'parking' ? (() => {
          const pg = new THREE.Group(); pg.position.set(ins.x, 0, ins.y); pg.rotation.y = -iyaw;
          const asphalt = new THREE.Mesh(new THREE.BoxGeometry(118, 1.2, 86), new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: .88 }));
          asphalt.position.y = 0.6; asphalt.receiveShadow = true; pg.add(asphalt);
          const curb = new THREE.Mesh(new THREE.BoxGeometry(124, 1.6, 92), new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: .9 }));
          curb.position.y = 0.3; pg.add(curb);
          const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f4ef });
          for (let k = -42; k <= 42; k += 21) {
            const l1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, .2, 26), lineMat); l1.position.set(k, 1.3, -24); pg.add(l1);
            const l2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, .2, 26), lineMat); l2.position.set(k, 1.3, 24); pg.add(l2);
          }
          const booth = new THREE.Mesh(new THREE.BoxGeometry(14, 15, 12), new THREE.MeshStandardMaterial({ color: 0x2f6ba8, roughness: .5 }));
          booth.position.set(-46, 8.5, 30); booth.castShadow = true; pg.add(booth);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 1.6, 14), new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: .4 }));
          roof.position.set(-46, 16.5, 30); pg.add(roof);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 22, 8), new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: .4 }));
          pole.position.set(48, 11, 34); pg.add(pole);
          const sign = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 1.6), new THREE.MeshStandardMaterial({ color: 0x1d68c4, roughness: .35 }));
          sign.position.set(48, 22, 34); pg.add(sign);
          const bar = new THREE.Mesh(new THREE.BoxGeometry(22, 1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0xe0483a, roughness: .4 }));
          bar.position.set(-28, 5.5, 34); pg.add(bar);
          return { group: pg, height: 28, winMats: [], nightMats: [] };
        })() : buildArchitecture3D(spec);
        if (!entry) continue;
        worldRoot.add(entry.group);
        excludeTrees(entry.group);
        setPick(entry.group, { type: 'inst', id: String(ins.id) });
        pickRoots.push(entry.group);
        instEntries.set(ins.id, { ...entry, yaw: iyaw });
        instLabelAnchors.push({ x: ins.x, y: ins.y, name: ins.name, kind: ins.kind, h: entry.height || 70 });

        litBlocks.push({ winMats: entry.winMats || [], nightMats: entry.nightMats || [], occId: null, seed: ins.id.length + (ins.x | 0) });
      } catch (e) { console.warn('institution build skipped', ins?.id, e); }
    }

    const lms = buildLandmarks(w); lms.traverse(o => { if (o.isMesh) o.castShadow = false; });
    worldRoot.add(lms);
    for (const landmark of lms.children) {
      // 路面和草坪保留树荫，屋顶、围墙、装饰物周围按实体尺寸留空。
      if (new THREE.Box3().setFromObject(landmark).max.y>3) excludeTrees(landmark);
    }
    const tr = buildTransit(w);
    tr.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
    worldRoot.add(tr.group);
    for (const station of tr.group.children) if (station.name==='station') excludeTrees(station);
    transitDyn = tr.dyn;
    land = createLandscape(season, maxAniso, blockers);
    worldRoot.add(land.group);
  }

  // -------------------------------------------------------------------------
  // 恒速时间戳插值（限制最大视觉速度，彻底消除突然加速、滑步与瞬移拉扯）
  // -------------------------------------------------------------------------
  function newSmooth(x, z) { return { x, z, sx: x, sz: z, tx: x, tz: z, start: 0, dur: 900, yaw: 0, speed: 0, lastMoveAt: 0, lastTargetAt: 0, init: false }; }
  function stepSmooth(sm, tx, tz, nowMs, dur, dtSec, maxSpeed = 68, direct = false) {
    sm.travel = 0;
    if (!sm.init) {
      sm.init = true; sm.x = sm.sx = sm.tx = tx; sm.z = sm.sz = sm.tz = tz; sm.start = nowMs; sm.dur = 900; sm.speed = 0; sm.lastMoveAt = 0; sm.lastTargetAt = nowMs;
      return;
    }
    const dx = tx - sm.tx, dz = tz - sm.tz;
        if (dx * dx + dz * dz > 0.04) {
      const jump = Math.hypot(tx - sm.x, tz - sm.z);
      const rawInt = sm.lastTargetAt ? clamp(nowMs - sm.lastTargetAt, 180, 1500) : Math.max(420, dur);
      sm.avgInt = sm.avgInt ? lerp(sm.avgInt, rawInt, 0.28) : rawInt;
      const realInterval = sm.avgInt * 1.08;
      sm.lastTargetAt = nowMs;
      if ((sm.speed || 0) < 2.2 || direct) sm.yaw = Math.atan2(tx - sm.x, tz - sm.z);
      if (jump > 420) {
        sm.x = sm.sx = sm.tx = tx; sm.z = sm.sz = sm.tz = tz; sm.start = nowMs; sm.dur = realInterval; sm.speed = 0;
      } else {
        // EMA 平滑后端快照周期 + 8% 抗抖动缓冲，行人 60fps 持续丝滑移动零停顿！
        sm.sx = sm.x; sm.sz = sm.z; sm.tx = tx; sm.tz = tz; sm.start = nowMs; sm.dur = direct ? jump/maxSpeed*1000 : realInterval;
        sm.lastMoveAt = nowMs;
      }
    }
    const f = clamp((nowMs - sm.start) / Math.max(direct?1:160, sm.dur), 0, 1.0);
    const goalX = sm.sx + (sm.tx - sm.sx) * f;
    const goalZ = sm.sz + (sm.tz - sm.sz) * f;
    const vx = goalX - sm.x, vz = goalZ - sm.z;
    const dist = Math.hypot(vx, vz);
    const maxStep = Math.max(0.4, maxSpeed * Math.max(0.008, dtSec));
    const step = Math.min(dist, maxStep);
    if (dist > 0.001) {
      sm.x += (vx / dist) * step;
      sm.z += (vz / dist) * step;
      if (step > 0.03) sm.lastMoveAt = nowMs;
    }
    sm.travel = step;
    const instSpeed = dtSec > 0.001 ? step / dtSec : 0;
    sm.speed = lerp(sm.speed || 0, instSpeed, Math.min(1, dtSec * 6));
    if (dist > 0.08) {
      const facing=Math.atan2(vx,vz);
      const snapTurn = direct || (sm.speed || 0) < 2.2 || Math.cos(sm.yaw - facing) < 0.25;
      sm.yaw = snapTurn ? facing : dampAngle(sm.yaw, facing, Math.min(1, dtSec * 22));
    }
  }

  const personNodes = new Map();
  const medics = new Map();
  const vehicleNodes = new Map();
  const parkedCarNodes = new Map();
  const alightNodes = new Map();
  const parkingSlots = new Map();
  const petNodes = new Map();
  let lastWorldRef = null, lastSnapAt = performance.now(), snapDur = 420;
  let lastUiTracker = '';

  function syncRoom(w) {
    const b = B[selectedRoom];
    const shell = canOpenRoom(w, b) && buildingShells.get(b.id);
    const items = shell ? w.homeDeco?.[b.id]?.items : undefined;
    const peopleNow = shell ? roomOccupants(w, b.id) : [];
    const bedCount = shell ? Math.max(2, peopleNow.filter(p => /睡/.test(p?.action || '')).length) : 0;
    if (roomSnapshot === w && openShell === shell) return;
    const key = shell ? JSON.stringify([b.id, b.x, b.y, b.name, b.blueprint, items, bedCount]) : '';
    if (openShell !== shell || roomKey !== key) {
      if (openShell) openShell.visible = true;
      openShell = shell;
      if (shell) shell.visible = false;
      roomKey = key;
      roomSnapshot = null;
      cutaway.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      cutaway.clear();
      if (shell) {
        const roomMats = syncRoom._mats || (syncRoom._mats = new Map());
        const getFloorTex = () => {
          if (syncRoom._floorTex) return syncRoom._floorTex;
          const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
          const cx = cv.getContext('2d');
          cx.fillStyle = '#e0cca9'; cx.fillRect(0, 0, 256, 256);
          for (let row = 0; row < 8; row++) {
            const y = row * 32;
            cx.fillStyle = row % 2 ? '#d8c29d' : '#e4d1b0';
            cx.fillRect(0, y, 256, 31);
            cx.fillStyle = 'rgba(110,82,48,0.16)';
            cx.fillRect(0, y + 31, 256, 1);
            const split = (row * 73) % 256;
            cx.fillRect(split, y, 1, 32);
          }
          const t = new THREE.CanvasTexture(cv);
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace;
          return (syncRoom._floorTex = t);
        };
        const roomMat = (col, isFloor = false) => {
          const key = (isFloor ? 'floor:' : '') + String(col);
          let m = roomMats.get(key);
          if (!m) {
            const hex = String(col).toLowerCase();
            if (isFloor) {
              m = new THREE.MeshStandardMaterial({ map: getFloorTex(), color: 0xf4ead8, roughness: .72, metalness: 0.02 });
            } else if (hex === '#a8d8f0') {
              m = new THREE.MeshStandardMaterial({ color: col, roughness: .18, metalness: .15, transparent: true, opacity: .68 });
            } else if (hex === '#b9c2c8' || hex === '#f5f1e8') {
              m = new THREE.MeshStandardMaterial({ color: col, roughness: .36, metalness: hex === '#b9c2c8' ? .55 : .08 });
            } else if (hex === '#57909e') {
              m = new THREE.MeshStandardMaterial({ color: col, roughness: .22, emissive: '#6ad1e6', emissiveIntensity: .55 });
            } else if (hex === '#f7e6b8') {
              m = new THREE.MeshStandardMaterial({ color: col, roughness: .35, emissive: '#ffdf88', emissiveIntensity: .85 });
            } else {
              m = new THREE.MeshStandardMaterial({ color: col, roughness: .82, metalness: .02 });
            }
            roomMats.set(key, m);
          }
          return m;
        };
        const add = (geometry, x, y, z, color, yaw = 0, isFloor = false) => {
          const mesh = new THREE.Mesh(geometry, roomMat(color, isFloor));
          mesh.position.set(x, z, y);
          mesh.rotation.y = -yaw;
          mesh.receiveShadow = true;
          cutaway.add(mesh);
        };
        const roomLight = new THREE.PointLight(0xffebc2, 0.95, 220, 1.3);
        roomLight.position.set(b.x, 38, b.y);
        cutaway.add(roomLight);
        roomScene({
          box(x,y,z,a,d,h,color,yaw) {
            const isFloor = z === -.5;
            const base = isFloor ? roomFloorHeight : 0;
            add(new THREE.BoxGeometry(a,h+base,d),x,y,z-base/2,color,yaw,isFloor);
          },
          ball(x,y,z,rx,ry,rz,color) {
            add(new THREE.SphereGeometry(1,8,6),x,y,z,color);
            cutaway.children.at(-1).scale.set(rx,rz,ry);
          },
        }, b, [], items, bedCount);
        setPick(cutaway, { type: 'room', id: b.id });
      }
    }
    if (roomSnapshot !== w) {
      roomSnapshot = w;
      roomSeats = new Map();
      if (shell) {
        const people = roomOccupants(w, b.id);
        const seats = roomScene({box(){}, ball(){}}, b, people, items, bedCount);
        people.forEach((p, i) => roomSeats.set(p.id, seats[i]));
      }
    }
  }

  function syncActors(w, nowMs, dtSec, nightF, nowSec) {
    const rain = [2, 3, 7].includes(w.weather);
    const occ = new Map();
    for (const p of w.people || []) if (!p.dead && p.inside != null) occ.set(p.inside, (occ.get(p.inside) || 0) + 1);
    const prisonInst = (w.institutions || []).find(i => i.kind === 'prison');
    const prisonYaw = prisonInst ? (instEntries.get(prisonInst.id)?.yaw || 0) : 0;
    const pCos = Math.cos(prisonYaw), pSin = Math.sin(prisonYaw);

    // ---- 人（含 5 倍大监狱院内可见服刑人员，统一囚服、绝不跑到墙外） ----
    const aliveOut = new Set();
    let inmateIdx = 0;
    for (const p of w.people || []) {
      const isInmate = !p.dead && (p.prison?.until > w.t) && !p.prison?.escaped && !p.prison?.escort && !!prisonInst;
      const inVehicle = (w.car?.officer === p.id && ['巡逻中','出警中','返程'].includes(w.car.state))
        || !!p.drivingTraffic
        || p.journey?.phase === 'drive' || p.action === '乘救护车前往医院' || p.journey?.phase === 'ride'
        || (w.rescue?.state === '送医中' && w.rescue?.job?.id === p.id)
        || (w.rescue2?.state === '送医中' && w.rescue2?.job?.id === p.id);
      const seat = roomSeats.get(p.id);
      // 快照已经入室时，仍把门前最后一段走完再隐藏。
      const prev=personNodes.get(p.id);
      if(prev?.inVehicle&&!inVehicle&&!p.dead&&p.inside!=null&&B[p.inside]&&p.motion?.kind==='exit'&&p.motion.until>w.t){
        prev.exitAt??=nowMs;
        if(nowMs-prev.exitAt<460){
          aliveOut.add(p.id);
          prev.g.visible=true;
          prev.g.position.set(p.x,bridgeElevationAt(p.x,p.y),p.y);
          const [x,z]=doorPoint(B[p.inside]);
          prev.g.rotation.y=Math.atan2(x-p.x,z-p.y);
          animatePerson3D(prev.g,p,nowSec,dtSec,{transfer:'exit',transferProgress:(nowMs-prev.exitAt)/460});
          continue;
        }
      }
      if (prev?.sm.init && !prev.inVehicle && inVehicle && !p.dead && prev.g.visible) {
        prev.boardAt ??= nowMs;
        if(nowMs-prev.boardAt<380){
          aliveOut.add(p.id);
          animatePerson3D(prev.g,p,nowSec,dtSec,{transfer:'board',transferProgress:(nowMs-prev.boardAt)/380,inside:false});
          continue;
        }
      }
      if (!seat && prev?.sm.init && p.inside!=null && B[p.inside] && !p.dead && !isInmate && !inVehicle && !prev.inVehicle) {
        const [x,z]=doorPoint(B[p.inside]);
        const remaining=Math.hypot(prev.sm.x-x,prev.sm.z-z);
        if (remaining>1 && remaining<68) {
          const doorYaw = Math.atan2(x - prev.sm.x, z - prev.sm.z);
          stepSmooth(prev.sm,x,z,nowMs,220,dtSec,68,true);
          prev.sm.yaw = doorYaw;
          prev.g.position.set(prev.sm.x,0,prev.sm.z);
          prev.g.rotation.y=doorYaw;
          prev.g.visible=true;aliveOut.add(p.id);
          animatePerson3D(prev.g,p,nowSec,dtSec,{moving:true,distance:prev.sm.travel,umbrella:false});
          continue;
        }
      }
      if (p.dead || inVehicle || (p.inside != null && !isInmate && !seat)) {
        const n0 = personNodes.get(p.id);
        if (n0) {
          n0.inVehicle = inVehicle; n0.g.visible = false; n0.inPrisonYard = false;
          delete n0.exitAt;
          if ((p.inside != null || inVehicle) && n0.sm) { n0.sm.init = false; n0.sm.x = n0.sm.sx = n0.sm.tx = p.x; n0.sm.z = n0.sm.sz = n0.sm.tz = p.y; }
        }
        continue;
      }
      const oe = outfit(p, w.t, w.weather);
      const lookEff = isInmate ? { ...(oe.look || {}), top: '#5f6e7c', pants: '#48535e' } : oe.look;
      const wearEff = isInmate ? '囚服' : oe.wear;
      const wearSig = `${wearEff}|${lookEff?.top || ''}|${lookEff?.pants || ''}|${p.age < 3 ? 0 : p.age < 13 ? 1 : p.age >= 65 ? 3 : 2}`;
      let node = personNodes.get(p.id);
      if (!node || node.wearSig !== wearSig) {
        let g;
        try { g = createPerson3D({ ...p, look: lookEff, wear: wearEff }); }
        catch (err) { console.warn('actor build failed', p.id, err); continue; }
        g.scale.setScalar(.69);
        g.userData.id = p.id;
        if (!syncActors._pAoMat) {
          const cv = document.createElement('canvas'); cv.width = 32; cv.height = 32;
          const cx = cv.getContext('2d');
          const gr = cx.createRadialGradient(16, 16, 2, 16, 16, 15);
          gr.addColorStop(0, 'rgba(18,24,20,0.42)'); gr.addColorStop(1, 'rgba(18,24,20,0)');
          cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
          syncActors._pAoGeo = new THREE.PlaneGeometry(18, 18); syncActors._pAoGeo.rotateX(-Math.PI / 2);
          syncActors._pAoMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
        }
        const ao = new THREE.Mesh(syncActors._pAoGeo, syncActors._pAoMat); ao.position.y = 0.25; ao.renderOrder = 1; g.add(ao);
        if (node) { peopleGroup.remove(node.g); disposeTree(node.g); }
        peopleGroup.add(g);
        if (node) Object.assign(node, {g, wearSig});
        else node = {g, sm:newSmooth(p.x,p.y), wearSig};
        personNodes.set(p.id, node);
      }
      if (seat) {
        aliveOut.add(p.id);
        node.inVehicle = false; node.inPrisonYard = false; node.sm.init = false;
        node.g.visible = true;
        node.g.scale.setScalar(.48);
        node.g.position.set(seat.x, roomFloorHeight+(seat.seated ? Math.max(0, seat.z - 4) : seat.z), seat.y);
        node.g.rotation.y = -seat.yaw;
        const peer = w.people[p.chatWith];
        const chatting = p.chat > w.t && peer?.chat > w.t && peer.inside === p.inside;
        animatePerson3D(node.g, p, nowSec, dtSec, {
          moving: false, inside: true, seated: seat.seated, chatting,
          canSleep: seat.furniture === 'sleep' || seat.furniture === 'sofa',
          speech: p.until > w.t ? p.bubble : null, umbrella: false,
        });
        continue;
      }
      node.g.scale.setScalar(.69);
      const sm = node.sm;
      if(!sm.init && B[p.leftDoor?.id] && w.t-p.leftDoor.t<=Math.max(3,w.speed)){
        const [x,z]=doorPoint(B[p.leftDoor.id]);
        if(Math.hypot(p.x-x,p.y-z)<64)stepSmooth(sm,x,z,nowMs-snapDur,420,dtSec);
      }
      aliveOut.add(p.id);
      if(node.inVehicle)node.exitAt=nowMs;
      delete node.boardAt;
      node.inVehicle = false; node.inPrisonYard = isInmate;
      node.jaywalking = !!p.jaywalking;
      if (isInmate) {
        // 严格约束在 5 倍放大监狱的高墙内部放风操场（局部 x∈[-68,68], z∈[2,42]）内活动，带自然停步与变速
        const idx = inmateIdx++;
        const phase = nowSec * (0.16 + (idx % 3) * 0.05) + idx * 1.65;
        const sway = Math.sin(nowSec * 0.13 + idx * 2.1);
        const ang = phase + sway * 0.35;
        const lx = Math.cos(ang) * (20 + (idx % 4) * 11);
        const lz = 22 + Math.sin(ang) * (9 + (idx % 3) * 5);
        const tx = prisonInst.x + lx * pCos - lz * pSin;
        const tz = prisonInst.y + lx * pSin + lz * pCos;
        stepSmooth(sm, tx, tz, nowMs, 360, dtSec, 18);
      } else {
        const isSlow = p.mobility==='wheelchair' || /轮椅/.test(p.action || '') || p.age < 3;
        const isFastBike = p.journey?.mode === 'bike' || /骑车|骑行|自行车|单车/.test(p.action || '') || p.ridingBike;
        const dynWalk = clamp((p.velocity || 18) * 3.1, 34, 72);
        stepSmooth(sm, p.x, p.y, nowMs, snapDur, dtSec, isSlow ? 30 : isFastBike ? 96 : dynWalk);
      }
      const g = node.g;
      g.visible = true;
      let gx = sm.x, gz = sm.z;
      let gy = isInmate ? 1.5 : onLakePier(gx,gz) ? lakePier.height : bridgeElevationAt(gx, gz);
      g.position.set(gx, gy, gz);
      const peer = w.people[p.chatWith];
      const chatting = p.chat > w.t && peer?.chat > w.t && (p.chatGroup!=null?peer.chatGroup===p.chatGroup:peer.chatWith===p.id) && peer.inside == null;
      const speaking = p.bubble && p.until>w.t;
      if (chatting && sm.speed<2) {
        const target=personNodes.get(peer.id)?.sm;
        const dx=(target?.init?target.x:peer.x)-gx, dz=(target?.init?target.z:peer.y)-gz;
        if (Math.hypot(dx,dz)>.1) sm.yaw=dampAngle(sm.yaw,Math.atan2(dx,dz),Math.min(1,dtSec*6));
      }
      if (node.exitAt!=null && nowMs-node.exitAt>=460) delete node.exitAt;
      g.rotation.y = sm.yaw;
      const moving = sm.travel > .002 || sm.speed > 1.2;
      const animSpeed = isInmate ? 0.52 : clamp((sm.speed || 18) / 48, 0.42, 0.96);
      // 只有真正户外淋雨的人才打伞（监狱内、屋檐下、树下躲雨、睡觉均不打伞！）
      const needUmbrella = rain && !isInmate && !p.sheltered && p.inside == null && !['睡觉', '午睡'].includes(p.action) && !/躲雨|屋檐|树下/.test(p.action || '');
      const v = _v.set(gx, gy + 24, gz).project(camera);
      node.vis = v.z < 1 && Math.abs(v.x) < 1.12 && Math.abs(v.y) < 1.15;
      if (node.vis && Math.hypot(gx - camera.position.x, gz - camera.position.z) < 1700) {
        try {
          animatePerson3D(g, p, nowSec, dtSec, { moving, distance:sm.travel,
            transfer:node.exitAt!=null?'exit':null, transferProgress:node.exitAt!=null?(nowMs-node.exitAt)/460:0,
            carrying:p.motion?.kind==='carry' && p.motion.until>w.t && !p.ridingBike,
            chatting, listening:chatting&&!speaking, speech:speaking?p.bubble:null, run:p.velocity>=19&&moving, night: nightF > .45, weather: w.weather, umbrella: needUmbrella && !p.ridingBike, speed: animSpeed, inside: false, ride: p.ridingBike && p.path && !p.duty ? 'bike' : undefined });
        } catch (err) { if (!node.warned) { console.warn('actor animate failed', p.id, err); node.warned = true; } }
      }
    }
    for (const [id, node] of personNodes) if (!aliveOut.has(id)) node.g.visible = false;
    // ---- 户外人群防重叠分离（彻底杜绝 2~3 人挤在一起合并成“连体人”） ----
    const crowd = [];
    for (const p of w.people || []) {
      const node = personNodes.get(p.id);
      if (!node || !node.g.visible || node.inVehicle || node.inPrisonYard || roomSeats.has(p.id)) continue;
      crowd.push({ id: p.id, node, x: node.g.position.x, z: node.g.position.z });
    }
    const MIN_PERSON_GAP = 11.5;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < crowd.length; i++) {
        const a = crowd[i];
        for (let j = i + 1; j < crowd.length; j++) {
          const b = crowd[j];
          let dx = b.x - a.x, dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          if (d >= MIN_PERSON_GAP) continue;
          if (d < 0.05) {
            const ang = ((a.id * 13 + b.id * 7) % 12) * (Math.PI / 6);
            dx = Math.cos(ang); dz = Math.sin(ang);
          } else {
            dx /= d; dz /= d;
          }
          const push = (MIN_PERSON_GAP - d) * 0.52;
          a.x -= dx * push; a.z -= dz * push;
          b.x += dx * push; b.z += dz * push;
        }
      }
    }
    // 额外防穿模：行人主动绕开路灯杆、红绿灯柱与所有可见车辆包围盒（绝不穿路灯、不穿车身）
    const poles = [...(land?.lampPts || []), ...(land?.sigPts || [])];
    for (const it of crowd) {
      for (const pt of poles) {
        const px = pt[0], pz = pt[1];
        const dx = it.x - px, dz = it.z - pz;
        const d = Math.hypot(dx, dz);
        if (d < 10.5 && d > 0.01) {
          const push = 10.5 - d;
          it.x += (dx / d) * push;
          it.z += (dz / d) * push;
        }
      }
      for (const [, vn] of vehicleNodes) {
        if (!vn.g.visible) continue;
        const vx0 = vn.g.position.x, vz0 = vn.g.position.z;
        if (Math.hypot(it.x - vx0, it.z - vz0) > 34) continue;
        const cy = Math.cos(vn.g.rotation.y), sy = Math.sin(vn.g.rotation.y);
        const rx = it.x - vx0, rz = it.z - vz0;
        const localF = rx * sy + rz * cy;
        const localR = rx * cy - rz * sy;
        const hw = 13.5, hl = vn.kind === 'truck' ? 28 : 23;
        if (Math.abs(localF) < hl && Math.abs(localR) < hw) {
          const sideSign = localR >= 0 ? 1 : -1;
          const pushR = (hw - Math.abs(localR) + 1.5) * sideSign;
          it.x += cy * pushR;
          it.z -= sy * pushR;
        }
      }
    }
    for (const it of crowd) {
      it.node.ox = lerp(it.node.ox || 0, it.x - it.node.g.position.x, Math.min(1, dtSec * 14));
      it.node.oz = lerp(it.node.oz || 0, it.z - it.node.g.position.z, Math.min(1, dtSec * 14));
      it.node.g.position.x += it.node.ox;
      it.node.g.position.z += it.node.oz;
    }

    for (const [key, van] of [['amb1', w.rescue], ['amb2', w.rescue2]]) {
      const patient = w.people[van?.job?.id];
      let medic = medics.get(key);
      if (van?.state !== '现场救援' || !patient?.emergency || patient.dead) {
        if (medic) medic.visible = false;
        continue;
      }
      const care = van.care ?? {...vehiclePose(van, w.t), start: van.until - 6};
      const dx = care.x - patient.x, dz = care.y - patient.y;
      const offset = 14 / Math.max(14, Math.hypot(dx, dz));
      const progress = clamp((w.t - care.start + (w.speed ? (nowMs - lastSnapAt) / snapDur : 0)) / 3, 0, 1);
      const x = lerp(care.x, patient.x + dx * offset, progress);
      const z = lerp(care.y, patient.y + dz * offset, progress);
      const clinician = {id: key === 'amb1' ? 901 : 902, age: 33, sex: '女', job: '医生', wear: '制服',
        look: {top: '#edf6f8', pants: '#468097', shoes: '#1d343f'}};
      if (!medic) {
        medic = createPerson3D(clinician);
        medic.scale.setScalar(.69);
        medics.set(key, medic); peopleGroup.add(medic);
      }
      medic.visible = true;
      medic.position.set(x, bridgeElevationAt(x, z), z);
      medic.rotation.y = Math.atan2(-dx, -dz);
      animatePerson3D(medic, {...clinician, action: progress < 1 ? '走向患者' : '蹲下检查伤情'},
        nowSec, dtSec, {moving: progress < 1, distance: progress * Math.hypot(dx, dz)});
    }

    const exposedRoom = openShell ? B[selectedRoom] : null;
    const inExposedRoom = (x, z) => !!(exposedRoom && Math.abs(x - exposedRoom.x) < 84 && Math.abs(z - exposedRoom.y) < 62);

    // 避让及绕行统一在模拟层完成，渲染不再反向推开行人。
    // ---- 车辆（双车道右侧通行 + 贴合拱桥高程 + 点击可交互查看司机/乘客/目的地） ----
    const list = [];
    (w.cars || []).forEach((c, i) => {
      if (!c) return;
      const look = i < 2 ? { kind: 'truck', color: '#e8edf1' } : vehicleLook('traffic:' + i);
      list.push({ c, key: 'car' + i, kind: look.kind, color: look.color });
    });
    for (const p of w.people) if (!p.dead && p.journey?.phase==='drive') {
      const look = p.journey.taxi ? vehicleLook('taxi:' + p.id, 'taxi') : vehicleLook('resident:' + p.id,p.vehicle?.kind||'');
      list.push({ c: p, key: 'driver' + p.id, kind: look.kind, color: look.color });
    }
    if (w.car) list.push({ c: w.car, key: 'police', kind: 'police', col: 0 });
    if (w.rescue) list.push({ c: w.rescue, key: 'amb1', kind: 'ambulance', col: 0 });
    if (w.rescue2) list.push({ c: w.rescue2, key: 'amb2', kind: 'ambulance', col: 0 });
    const activeKeys = new Set();
    for (const it of list) {
      activeKeys.add(it.key);
      let node = vehicleNodes.get(it.key);
      const lookSig = it.kind + '|' + it.color;
      if (node && node.lookSig !== lookSig) {
        carGroup.remove(node.g); disposeTree(node.g); vehicleNodes.delete(it.key); node = null;
      }
      if (!node) {
        let g; try { g = createVehicle3D(it.kind, it.color); } catch (err) { console.warn('vehicle build failed', it.kind, err); continue; }
        g.userData.id = it.key; setPick(g, { type: 'vehicle', id: it.key }); carGroup.add(g);
        node = { g, sm: newSmooth(it.c.x, it.c.y), kind: it.kind, lookSig };
        vehicleNodes.set(it.key, node);
      }
      const pose = vehiclePose(it.c, w.t);
      const parked = vehicleParked(it.c, w.t);
      const roadYaw = Math.PI / 2 - pose.yaw;
      const dt = Math.min(0.08, Math.max(0.008, dtSec));
      // 真实阿克曼运动学 + 三点式倒车掉头（零横向蟹行漂移、零原地陀螺瞬转！）
      if (!node.kinInit) {
        node.kinInit = true;
        node.sm.x = pose.x; node.sm.z = pose.y;
        node.sm._px = pose.x; node.sm._pz = pose.y;
        node.lastPoseX = pose.x; node.lastPoseZ = pose.y;
        node.lastPoseAt = nowMs; node.avgInt = 950; node.pacedSpd = 38;
        node.g.rotation.y = roadYaw;
        node.steer = 0; node.revTimer = 0; node.revDir = 1;
      }
      // 测量每辆车真实的后端快照到达间隔，按精确恒速平滑推进，彻底告别“走一步卡一下”！
      const poseMoved = Math.hypot(pose.x - (node.lastPoseX ?? pose.x), pose.y - (node.lastPoseZ ?? pose.y));
      if (poseMoved > 0.15) {
        const rawInt = clamp(nowMs - (node.lastPoseAt || nowMs - 950), 180, 1500);
        node.avgInt = lerp(node.avgInt || 950, rawInt, 0.28);
        node.lastPoseAt = nowMs;
        node.lastPoseX = pose.x; node.lastPoseZ = pose.y;
        const remainNow = Math.hypot(pose.x - node.sm.x, pose.y - node.sm.z);
        // 速度刚好在 1.06 倍快照间隔内匀速抵达下一帧目标点，丝滑衔接下一拍
        const desiredSpd = remainNow / Math.max(0.18, (node.avgInt / 1000) * 1.06);
        node.pacedSpd = lerp(node.pacedSpd || desiredSpd, clamp(desiredSpd, 10, 220), 0.45);
      }
      const dxT = pose.x - node.sm.x, dzT = pose.y - node.sm.z;
      const distT = Math.hypot(dxT, dzT);
      let isReversing = false;
      if (distT > 260) {
        // 远距切图/载入瞬移时直接归位
        node.sm.x = pose.x; node.sm.z = pose.y;
        node.g.rotation.y = roadYaw;
        node.steer = 0; node.revTimer = 0;
      } else if (distT <= 1.2 || (parked && distT < 42) || (!parked && distT < 20)) {
        // 停靠/低速/临近当前目标点：平滑阻尼入位并直接对齐道路/车位朝向 roadYaw，
        // 绝不使用 toTargetYaw，从数学上彻底消除超调 180° 翻转导致的原地打转！
        const k = Math.min(1, dt * (parked ? 5.5 : 8.5));
        node.sm.x = lerp(node.sm.x, pose.x, k);
        node.sm.z = lerp(node.sm.z, pose.y, k);
        node.g.rotation.y = dampAngle(node.g.rotation.y, roadYaw, Math.min(1, dt * 6.5));
        node.steer = lerp(node.steer || 0, 0, Math.min(1, dt * 10));
      } else {
        // 正常行驶：前轮跟随目标角度平滑转向，匀速推进
        const toTargetYaw = Math.atan2(dxT, dzT);
        let alpha = toTargetYaw - node.g.rotation.y;
        while (alpha > Math.PI) alpha -= Math.PI * 2;
        while (alpha < -Math.PI) alpha += Math.PI * 2;
        const absA = Math.abs(alpha);
        const wheelBase = it.kind === 'truck' ? 28 : 22;

        // 当目标方向与当前车头夹角 > 82°（刚掉头/发车），原地柔和转正车头再起步，绝不绕大圈
        if (absA > 1.43) {
          node.steer = lerp(node.steer || 0, (alpha >= 0 ? 1 : -1) * 0.48, Math.min(1, dt * 10));
          node.g.rotation.y = dampAngle(node.g.rotation.y, toTargetYaw, Math.min(1, dt * 5.2));
        } else {
          // 正常前进阿克曼过弯 + 沿目标方向投影限幅防超调
          const targetSteer = clamp(alpha * 1.25, -0.52, 0.52);
          node.steer = lerp(node.steer || 0, targetSteer, Math.min(1, dt * 11));
          const turnSlow = 1 - Math.min(0.45, absA * 0.42);
          const catchUp = distT > 55 ? distT / Math.max(0.25, (node.avgInt || 950) / 1000) : (node.pacedSpd || 38);
          const maxSpd = clamp(Math.max(node.pacedSpd || 32, catchUp), 10, parked ? 64 : 210) * turnSlow;
          const moveStep = Math.min(distT, maxSpd * dt);
          node.g.rotation.y = dampAngle(node.g.rotation.y, toTargetYaw, Math.min(1, dt * 6.0));
          node.sm.x += Math.sin(node.g.rotation.y) * moveStep;
          node.sm.z += Math.cos(node.g.rotation.y) * moveStep;
        }
      }
      const vx = node.sm.x, vz = node.sm.z;
      node.g.visible = !inExposedRoom(vx, vz);
      const vy = Math.max(.55,bridgeElevationAt(vx, vz));
      node.g.position.set(vx, vy, vz);
      if (node.g.userData.frontWheels?.length) {
        for (const fw of node.g.userData.frontWheels) fw.rotation.y = -Math.PI / 2 + (node.steer || 0);
      }
      const dd0 = node.sm._px != null ? Math.hypot(vx - node.sm._px, vz - node.sm._pz) : 0;
      const fwdX = Math.sin(node.g.rotation.y), fwdZ = Math.cos(node.g.rotation.y);
      const yF = Math.max(.55, bridgeElevationAt(vx + fwdX * 14, vz + fwdZ * 14));
      const yB = Math.max(.55, bridgeElevationAt(vx - fwdX * 14, vz - fwdZ * 14));
      node.g.rotation.x = clamp(Math.atan2(yB - yF, 28), -0.22, 0.22);
      node.g.rotation.z = clamp(-(node.steer || 0) * Math.min(1, dd0 * 0.45) * 0.085, -0.055, 0.055);
      const wait = !!it.c.wait;
      node.g.userData.wait = wait;
      // 车灯：夜晚柔和暖白前大灯光锥 + 等红灯/停车刹车尾灯爆亮 + 警车/救护车出勤红蓝交替爆闪
      const headOn = !parked && (nightF > .28 || [2, 3, 5, 7].includes(w.weather));
      if (node.g.headMat) node.g.headMat.emissiveIntensity = headOn ? 2.1 : .28;
      if (node.g.headBeamMat) node.g.headBeamMat.opacity = headOn ? Math.max(0.18, nightF * 0.48) : 0;
      if (node.g.tailMat) node.g.tailMat.emissiveIntensity = (wait || isReversing) ? 2.6 : (headOn ? 1.15 : .22);
      if (node.g.userData.beacons?.length >= 2) {
        const activeSirens = !parked && it.c.state !== '巡逻中';
        const pulse = Math.sin(nowSec * 12) > 0;
        node.g.userData.beacons[0].emissiveIntensity = activeSirens ? (pulse ? 3.0 : 0.15) : 0.1;
        node.g.userData.beacons[1].emissiveIntensity = activeSirens ? (!pulse ? 3.0 : 0.15) : 0.1;
      }
      if (node.g.userData.wheels && node.sm._px != null) {
        const ddx = node.sm.x - node.sm._px, ddz = node.sm.z - node.sm._pz;
        const dd = Math.hypot(ddx, ddz);
        const fwdDot = ddx * Math.sin(node.g.rotation.y) + ddz * Math.cos(node.g.rotation.y);
        const spinStep = clamp(fwdDot >= 0 ? dd : -dd, -18, 18);
        for (const wh of node.g.userData.wheels) wh.rotation.z -= spinStep * .20;
        // 汽车行驶时从车尾排气管自然冒出柔和淡灰尾气（停车/待命/室内透视隐藏时不冒）
        if (node.g.visible && !wait && !parked && dd > 0.15) {
          node._exAcc = (node._exAcc || 0) + dtSec;
          const gap = it.kind === 'truck' ? 0.11 : 0.17;
          if (node._exAcc >= gap) {
            node._exAcc = 0;
            const sinY = Math.sin(node.g.rotation.y), cosY = Math.cos(node.g.rotation.y);
            const backDist = it.kind === 'truck' ? 26 : 20;
            const ex = vx - sinY * backDist + cosY * 3.5;
            const ez = vz - cosY * backDist - sinY * 3.5;
            spawnExhaust(ex, vy + 2.4, ez, -sinY * 5 + (Math.random() - .5) * 3, 4.5 + Math.random() * 2.5, -cosY * 5 + (Math.random() - .5) * 3, it.kind === 'truck' ? 1.8 : 1.2, it.kind === 'truck' ? 4.8 : 3.2, 0.85, 0xd8dee4);
          }
        }
      }
      node.sm._px = node.sm.x; node.sm._pz = node.sm.z;
    }
    // ---- 车辆与车辆 3D 防穿模保护（同向/迎面/交叉均不得互相嵌入车身） ----
    const visCars = [];
    for (const [k, vn] of vehicleNodes) {
      if (activeKeys.has(k) && vn.g.visible) visCars.push(vn);
    }
    for (let i = 0; i < visCars.length; i++) {
      const a = visCars[i];
      const ax = a.g.position.x, az = a.g.position.z;
      const afx = Math.sin(a.g.rotation.y), afz = Math.cos(a.g.rotation.y);
      for (let j = i + 1; j < visCars.length; j++) {
        const b = visCars[j];
        const bx = b.g.position.x, bz = b.g.position.z;
        const dx = bx - ax, dz = bz - az;
        const d = Math.hypot(dx, dz);
        const sameDir = (afx * Math.sin(b.g.rotation.y) + afz * Math.cos(b.g.rotation.y)) > 0.65;
        const minSep = sameDir ? 34 : 23;
        if (d < minSep && d > 0.05) {
          const push = (minSep - d) * 0.5;
          const ux = dx / d, uz = dz / d;
          // 仅做视觉渲染偏移，绝不污染运动学状态 node.sm，杜绝与朝向跟踪形成振荡打转！
          a.g.position.x -= ux * push; a.g.position.z -= uz * push;
          b.g.position.x += ux * push; b.g.position.z += uz * push;
        }
      }
    }
    const activeExits=new Set();
    for(const [i,car] of (w.cars||[]).entries()){
      if(!car.alight||w.t-car.alight.t>5)continue;
      const vehicle=vehicleNodes.get('car'+i);
      if(!vehicle||!B[car.at])continue;
      const [tx,tz]=doorPoint(B[car.at]), ox=vehicle.g.position.x, oz=vehicle.g.position.z;
      if(Math.hypot(ox-camera.position.x,oz-camera.position.z)>1700)continue;
      for(const [n,name] of [car.alight.driver,...car.alight.passengers].entries()){
        const key=i+':'+n;
        let e=alightNodes.get(key);
        if(!e){
          const p={id:10000+i*3+n,age:30,sex:n?'女':'男',job:i<2?'配送司机':'访客',name};
          const g=createPerson3D(p);g.scale.setScalar(.69);peopleGroup.add(g);
          alightNodes.set(key,e={p,g,t:car.alight.t,start:nowMs});
        }
        if(e.t!==car.alight.t){e.t=car.alight.t;e.start=nowMs;}
        activeExits.add(key);
        const elapsed=nowMs-e.start-n*220;
        e.g.visible=elapsed>=0&&elapsed<2500;
        if(!e.g.visible)continue;
        const yaw=vehicle.g.rotation.y;
        const startX=ox+Math.cos(yaw)*(n?-16:16),startZ=oz-Math.sin(yaw)*(n?-16:16);
        const f=clamp((elapsed-460)/2000,0,1), dx=tx-startX,dz=tz-startZ;
        e.g.position.set(startX+dx*f,Math.max(0,vehicle.g.position.y*(1-f)),startZ+dz*f);
        e.g.rotation.y=Math.atan2(dx,dz);
        animatePerson3D(e.g,e.p,nowSec,dtSec,elapsed<460?
          {transfer:'exit',transferProgress:elapsed/460}:
          {moving:true,distance:Math.hypot(dx,dz)*dtSec/2});
      }
    }
    for(const [k,e] of alightNodes)if(!activeExits.has(k))e.g.visible=false;
    for (const [k, node] of vehicleNodes) if (!activeKeys.has(k)) node.g.visible = false;

    // ---- 停车场实车闭环：优先按服务端分配的稳定车位绘制；旧档才临时占位 ----
    const parkedActive = new Set();
    const usedSlots = new Map();
    for (const p of w.people || []) {
      if (p.dead || p.journey?.phase==='drive') continue;
      const saved=p.parkingSpot;
      const savedX=Number.isFinite(saved?.x)?saved.x:null,savedZ=Number.isFinite(saved?.y)?saved.y:Number.isFinite(saved?.z)?saved.z:null;
      let place=null,slot=savedX!=null&&savedZ!=null?saved:null;
      if(slot)place=saved.at;
      else {
        if(p.parkedAt==null&&(p.inside==null||!['car','ev','moto'].includes(p.mobility)))continue;
        place=p.parkedAt??p.inside;
      }
      if(place!=='parking_lot'&&!B[place])continue;
      if(!slot){
        if(place==='parking_lot'){
          const lot=(w.institutions||[]).find(i=>i.id==='parking_lot');
          if(!lot)continue;
          const idx=usedSlots.get('parking_lot')||0;
          usedSlots.set('parking_lot',idx+1);
          const nr=nearestRoadInfo(lot.x,lot.y);
          const iyaw=Number.isFinite(lot.yaw)?lot.yaw:Math.atan2(-(nr.pt[0]-lot.x),nr.pt[1]-lot.y);
          const c=Math.cos(iyaw),s=Math.sin(iyaw);
          const lx=[-31.5,-10.5,10.5,31.5][idx%4],lz=idx<4?-24:24;
          slot={x:lot.x+lx*c-lz*s,z:lot.y+lx*s+lz*c,yaw:-iyaw+(lz<0?0:Math.PI)};
        }else{
          const slotsArr=parkingSlots.get(place),idx=usedSlots.get(place)||0;
          usedSlots.set(place,idx+1);
          const [doorX,doorZ]=doorPoint(B[place],62);
          const local=localPoint(B[place],30+idx*21,70);
          slot=slotsArr?.[idx]||{x:local[0],z:local[1],yaw:Math.PI-(B[place].yaw||0)};
          if(Math.hypot(slot.x-doorX,slot.z-doorZ)>180)continue;
        }
      }
      const pkey = 'park:' + p.id;
      parkedActive.add(pkey);
      let pnode = parkedCarNodes.get(pkey);
      if (!pnode) {
        const look = vehicleLook('resident:' + p.id,p.vehicle?.kind||'');
        let g; try { g = createVehicle3D(look.kind, look.color); } catch { continue; }
        carGroup.add(g);
        pnode = { g };
        setPick(g,{type:'vehicle',id:'driver'+p.id});pickRoots.push(g);
        parkedCarNodes.set(pkey, pnode);
      }
      const sx=savedX!=null?savedX:slot.x,sz=savedZ!=null?savedZ:slot.z;
      pnode.g.visible = !inExposedRoom(sx, sz) && (!!slot.street || !isInWater(sx,sz,18));
      pnode.g.position.set(sx, slot.street ? .6 : .25, sz);
      pnode.g.rotation.y = Number.isFinite(slot.yaw)?slot.yaw:Math.PI-(B[place].yaw||0);
      if (pnode.g.headMat) pnode.g.headMat.emissiveIntensity = 0;
      if (pnode.g.tailMat) pnode.g.tailMat.emissiveIntensity = 0;
    }
    for (const [k, node] of parkedCarNodes) if (!parkedActive.has(k)) node.g.visible = false;

    // ---- 宠物（贴合桥面高程 + 防入水） ----
    const petAlive = new Set();
    for (const pet of w.animals || []) {
      if (pet.store || pet.owner!=null && w.people[pet.owner]?.inside!=null) continue;
      const key = 'pet:' + pet.name;
      let node = petNodes.get(key);
      if (!node) {
        let g; try { g = createPet3D(pet.type || '狗'); } catch (err) { console.warn('pet build failed', err); continue; }
        petNodes.set(key, node = { g, sm: newSmooth(pet.x, pet.y) }); carGroup.add(g);
      }
      stepSmooth(node.sm, pet.x, pet.y, nowMs, snapDur, dtSec, 78);
      let px = node.sm.x, pz = node.sm.z;
      let py = bridgeElevationAt(px, pz);
      if(py<.5 && isInWater(px,pz)){px=pet.x;pz=pet.y;py=bridgeElevationAt(px,pz);}
      node.g.position.set(px, py, pz);
      node.g.rotation.y = node.sm.yaw;
      node.g.visible = true;
      petAlive.add(key);
      try { animatePet3D(node.g, nowSec, node.sm.speed > 4); } catch {}
    }
    for (const [k, node] of petNodes) if (!petAlive.has(k)) node.g.visible = false;

    // ---- 建筑亮灯 ----
    for (const bl of litBlocks) {
      const n = bl.occId == null ? (nightF > .3 ? 1 : 0) : (occ.get(bl.occId) || 0);
      const on = nightF > .28 && n > 0;
      for (const m of bl.winMats) m.emissiveIntensity = on ? (1.15 + Math.min(.4, n * .05)) : 0;
      for (const m of bl.nightMats) m.emissiveIntensity = nightF * (1.05 + .14 * Math.sin(nowSec * 2.6 + bl.seed * 1.7));
    }

    // ---- 地铁到站灯 ----
    if (transitDyn) {
      const cur = w.transit?.metro?.station;
      for (const m of transitDyn.metro) m.ind.material.emissiveIntensity = (cur === m.stop.name) ? 1.2 + .5 * Math.sin(nowSec * 5) : .22;
    }
  }

  // 高铁列车 / 飞机 动态位置：自适应真实步进周期的恒速丝滑插值（彻底告别“一动一节停一下”）+ 飞机双翼凝结尾迹！
  function stepScalar(obj, target, nowMs) {
    if (!obj._sInit) {
      obj._sInit = true; obj._sx = obj._tx = obj.smoothPos = target; obj._start = nowMs; obj._dur = 950; obj._lastAt = nowMs;
      return obj.smoothPos;
    }
    if (Math.abs(target - obj._tx) > 0.0005) {
      const rawInt = obj._lastAt ? clamp(nowMs - obj._lastAt, 180, 1500) : 950;
      obj._avgInt = obj._avgInt ? lerp(obj._avgInt, rawInt, 0.28) : rawInt;
      obj._lastAt = nowMs;
      if (Math.abs(target - obj.smoothPos) > 0.5) {
        obj._sx = obj._tx = obj.smoothPos = target; obj._start = nowMs; obj._dur = obj._avgInt * 1.08;
      } else {
        obj._sx = obj.smoothPos; obj._tx = target; obj._start = nowMs; obj._dur = obj._avgInt * 1.08;
      }
    }
    const f = clamp((nowMs - obj._start) / Math.max(200, obj._dur), 0, 1);
    obj.smoothPos = lerp(obj._sx, obj._tx, f);
    return obj.smoothPos;
  }
  function updateTransitVehicles(w, nowMs, dtSec) {
    if (!transitDyn) return;
    const liveRoutes = new Map((w.routes || []).map(r => [r.id, r]));
    const routeInterp = (rt, smoothPos) => {
      const n = rt.stops.length; if (n < 2) return null;
      const u = rt.loop ? ((smoothPos % n) + n) % n : clamp(smoothPos, 0, n - 1.0001);
      const i = Math.floor(u), f = u - i;
      const a = rt.stops[i], b = rt.stops[rt.loop ? (i + 1) % n : i + 1];
      return { i, f, x: lerp(a.x, b.x, f), z: lerp(a.y, b.y, f), dx: b.x - a.x, dz: b.y - a.y };
    };
    for (const p of transitDyn.planes) {
      const rt = liveRoutes.get(p.routeId);
      if (!rt || !rt.stops || rt.stops.length < 2) { p.mesh.visible = false; continue; }
      const prevPos = p.smoothPos || 0;
      const curPos = stepScalar(p, Number(rt.pos) || 0, nowMs);
      const q = routeInterp(rt, curPos); if (!q) { p.mesh.visible = false; continue; }
      p.mesh.visible = true;
      // 真实起降曲线：跑道滑行(y=3.5) → 抬轮爬升 → 高空巡航(y=185) → 下滑着陆(y=3.5)
      const edge = Math.min(q.f, 1 - q.f);
      const climbT = clamp((edge - 0.05) / 0.22, 0, 1);
      const smoothClimb = climbT * climbT * (3 - 2 * climbT);
      const lift = 3.5 + smoothClimb * 182;
      let pitchAng = 0;
      if (q.f > 0.04 && q.f < 0.28) pitchAng = rt.dir >= 0 ? -0.22 : 0.18;
      else if (q.f > 0.72 && q.f < 0.96) pitchAng = rt.dir >= 0 ? 0.18 : -0.22;
      const heading = Math.atan2(q.dx, q.dz) + (rt.dir < 0 ? Math.PI : 0);
      p.mesh.position.set(q.x, lift, q.z);
      p.mesh.rotation.y = heading;
      p.mesh.rotation.x = pitchAng;
      p.mesh.rotation.z = Math.sin(q.f * Math.PI) * .08 * (rt.dir < 0 ? -1 : 1);
      // 飞机起飞爬升与高空巡航时，双翼发动机喷出柔和白色航迹云尾气
      if (Math.abs(curPos - prevPos) > 0.00005 && lift > 14) {
        p._exAcc = (p._exAcc || 0) + dtSec;
        if (p._exAcc >= 0.055) {
          p._exAcc = 0;
          const sinH = Math.sin(heading), cosH = Math.cos(heading);
          for (const side of [-1, 1]) {
            const wx = q.x - sinH * 14 + cosH * side * 12;
            const wz = q.z - cosH * 14 - sinH * side * 12;
            spawnExhaust(wx, lift - 1.5, wz, (Math.random() - .5) * 2, 0.8, (Math.random() - .5) * 2, 2.2, 7.5, 2.2, 0xf4f9ff);
          }
        }
      }
    }
    for (const h of transitDyn.hsr) {
      const rt = liveRoutes.get(h.routeId);
      if (!rt || !rt.stops || rt.stops.length < 2) { h.train.visible = false; continue; }
      const curPos = stepScalar(h, Number(rt.pos) || 0, nowMs);
      const q = routeInterp(rt, curPos); const train = h.train;
      if (!q || !h.segs[q.i]) { train.visible = false; continue; }
      train.visible = true;
      const pts = h.segs[q.i], idx = clamp(q.f, 0, 1) * (pts.length - 1);
      const a = Math.floor(idx), b = Math.min(pts.length - 1, a + 1), t = idx - a;
      const x = lerp(pts[a].x, pts[b].x, t), y = lerp(pts[a].y, pts[b].y, t), z = lerp(pts[a].z, pts[b].z, t);
      train.position.set(x, y + 7.8, z);
      train.rotation.y = Math.atan2(pts[b].x - pts[a].x, pts[b].z - pts[a].z) + (rt.dir < 0 ? Math.PI : 0);
    }
  }

  // -------------------------------------------------------------------------
  // 相机 / 跟随 / 电影 / POV
  // -------------------------------------------------------------------------
  function cutCinema(now, w) {
    const shot = pickCinemaShot(w, cinemaLast, cinemaRecent);
    if (!shot) return;
    cinemaLast = shot.id; follow = shot.id; cinemaReason = shot.reason || '街头纪实'; cinemaTier = shot.tier || 'B';
    cinemaSince = now; cinemaRecent.push(shot.id); if (cinemaRecent.length > 7) cinemaRecent.shift();
    distanceTarget = Math.min(distanceTarget, 880);
  }
  function setCinema(on) {
    const next = on == null ? !cinemaOn : !!on;
    if (!next) { cinemaOn = false; follow = null; return false; }
    const w = get(); if (!w) return false;
    selectedRoom = null;
    cinemaOn = true; cinemaHold = false; cinemaRecent.length = 0; cinemaLast = null;
    cutCinema(performance.now(), w);
    return true;
  }

  function updateCamera(dt, w, nowMs) {
    if (cinemaOn && !cinemaHold && nowMs - cinemaSince > 12000) cutCinema(nowMs, w);
    if (cinemaOn) yaw += dt * 0.035;
    let lookY = 0;
    const trackId = povId != null ? povId : follow;
    if (trackId != null) {
      const p = w.people?.[trackId];
      if (p?.dead) {
        const fx = p.inside != null && B[p.inside] ? B[p.inside].x : p.x
        const fz = p.inside != null && B[p.inside] ? B[p.inside].y : p.y
        targetX += (fx - targetX) * Math.min(1, dt * 6)
        targetZ += (fz - targetZ) * Math.min(1, dt * 6)
      } else if (p) {
        const node = personNodes.get(trackId);
        let fx = node ? node.sm.x : p.x, fz = node ? node.sm.z : p.y;
        // 若正在坐救护车/警车，自动追踪对应载具实时位置，不再跟丢！
        if (p.emergency && w.rescue?.job?.id === p.id && w.rescue.state === '送医中') { fx = w.rescue.x; fz = w.rescue.y; }
        else if (p.emergency && w.rescue2?.job?.id === p.id && w.rescue2.state === '送医中') { fx = w.rescue2.x; fz = w.rescue2.y; }
        else if (w.car?.officer === p.id && ['巡逻中', '出警中', '返程'].includes(w.car?.state)) { fx = w.car.x; fz = w.car.y; }
        else if (p.inside != null && B[p.inside]) { fx = B[p.inside].x; fz = B[p.inside].y; }

        const spd = povId != null ? 10 : 6;
        targetX += (fx - targetX) * Math.min(1, dt * spd);
        targetZ += (fz - targetZ) * Math.min(1, dt * spd);
        if (povId != null) {
          // 真过肩第一人称视角：自动顺着人物前进方向柔顺转头，视线平视前方街道
          lookY = 24;
          if (node && p.inside == null) {
            const desiredYaw = node.sm.yaw + Math.PI;
            yaw = dampAngle(yaw, desiredYaw, dt * 3.2);
          }
        }
      }
    }
    const oldDistance = distance;
    distance += (distanceTarget - distance) * Math.min(1, dt * 9);
    if(zoomAnchor && trackId == null){
      const fraction = 1 - distance / oldDistance;
      targetX = clamp(targetX + (zoomAnchor.x - targetX) * fraction, -5600, 8200);
      targetZ = clamp(targetZ + (zoomAnchor.z - targetZ) * fraction, -4300, 4300);
    }
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    camera.position.set(
      targetX + Math.sin(yaw) * cosP * distance,
      Math.max(18, lookY + sinP * distance),
      targetZ + Math.cos(yaw) * cosP * distance
    );
    camera.lookAt(targetX, lookY, targetZ);
    camera.updateMatrixWorld();
    // 阴影相机随视野收紧（2048 贴图，近景阴影更细）
    const span = clamp(distance * .58, 140, 2100);
    const sc = sun.shadow.camera;
    if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.updateProjectionMatrix(); }
    sun.position.set(targetX - 1100, 1800, targetZ + 800);
    sun.target.position.set(targetX, 0, targetZ);
    sun.target.updateMatrixWorld();
  }

  let voiceScanAt=0, voiceSpeaker=null;
  function syncDialogueAudio(w,now){
    if(!dialogueAudio)return;
    const config=w.voiceConfig;
    function measure(p,playing=false){
      const q=w.people[p?.listener];
      if(!p?.speechId||!q||p.dead||q.dead||!(p.until>w.t)||
        Date.now()-p.speechAt>16000||
        p.inside!==q.inside||
        cinemaOn&&follow!==p.id&&follow!==q.id)return null;
      if(!playing&&(p.volcSpeaker?!config?.custom:!config?.v3&&!config?.standard&&!(config?.custom&&config?.poolAvailable)))return null;
      const b=B[p.inside];
      const a=personNodes.get(p.id)?.sm, other=personNodes.get(q.id)?.sm;
      const x=b?.x??a?.x??p.x,z=b?.y??a?.z??p.y;
      const u=b?.x??other?.x??q.x,v=b?.y??other?.z??q.y;
      const offset=Math.max(Math.hypot(x-targetX,z-targetZ),Math.hypot(u-targetX,v-targetZ));
      const gain=dialogueGain(distance,offset);
      if(gain<.025)return null;
      _v.set(u,22,v).project(camera);
      if(_v.z>1||Math.abs(_v.x)>1.03||Math.abs(_v.y)>1.03)return null;
      _v.set(x,22,z).project(camera);
      if(_v.z>1||Math.abs(_v.x)>1.03||Math.abs(_v.y)>1.03)return null;
      const pan=clamp(_v.x*1.45+(b?(p.id<q.id?-.13:.13):0),-.85,.85);
      return {id:p.speechId,gain,offset,pan};
    }
    if(config?.available&&distance<1360&&now-voiceScanAt>110){
      voiceScanAt=now;voiceSpeaker=null;
      let best=.025;
      const subject=w.people[follow],peer=w.people[subject?.chatWith];
      const group=w.ai?.dialogues?.find(ids=>ids.includes(follow));
      for(const p of cinemaOn?(group?group.map(id=>w.people[id]):[subject,peer]):w.people){
        const shot=measure(p);
        if(shot&&shot.gain>best){best=shot.gain;voiceSpeaker=p.id;}
      }
    }
    dialogueAudio.update(config,measure(w.people[voiceSpeaker]),now,id=>measure(w.people.find(p=>p.speechId===id),true));
  }

  function syncTracker(w, nowMs) {
    const show = follow != null || cinemaOn || povId != null;
    if (cinemaWrap) cinemaWrap.hidden = !show;
    if (tracker) {
      tracker.hidden = !show;
      let txt = '';
      if (cinemaOn) {
        const nm = w.people?.[follow]?.name || '';
        txt = `🎬 正在拍摄 ${nm} · ${cinemaReason} · ${Math.max(0, Math.ceil((12000 - (nowMs - cinemaSince)) / 1000))}秒后切镜　×`;
      } else if (povId != null) {
        txt = `👀 第一人称 · ${w.people?.[povId]?.name || ''}　×`;
      } else if (follow != null) {
        const p = w.people?.[follow];
        txt = `◎ 跟随 ${p?.name || ''} · ${p?.dead ? '已离世' : p?.action || '漫步'}　×`;
      }
      if (txt !== lastUiTracker) { tracker.textContent = txt; lastUiTracker = txt; }
    }
    if (cinemaHoldBtn) { cinemaHoldBtn.hidden = !cinemaOn; cinemaHoldBtn.textContent = cinemaHold ? '已锁定' : '锁定当前'; }
    if (cinemaNextBtn) cinemaNextBtn.hidden = !cinemaOn;
  }

  // -------------------------------------------------------------------------
  // 环境：清透月夜 / 月光 / 星空 / 天气粒子 / 曝光
  // -------------------------------------------------------------------------
  const _ca = new THREE.Color(), _cb = new THREE.Color(), _cc = new THREE.Color();
  const C_DAY_TOP = new THREE.Color(0x4d9fe2), C_DAY_HOR = new THREE.Color(0xd2eafa);
  const C_NIGHT_TOP = new THREE.Color(0x0c1c3c), C_NIGHT_HOR = new THREE.Color(0x2c4874);
  const C_GOLDEN_HOR = new THREE.Color(0xf6b882), C_GOLDEN_SUN = new THREE.Color(0xffb46b);
  const C_GREY = new THREE.Color(0x8e9aa7);
  function updateEnvironment(w, nowMs, dtSec) {
    const mins = ((w.t % 1440) + 1440) % 1440;
    // 白昼 05:30–19:30（含日出 05:30–07:15 与黄昏 17:00–19:15 的金色暖光过渡）
    let dayF = clamp(Math.sin(clamp((mins - 330) / 840, 0, 1) * Math.PI), 0, 1);
    dayF = Math.pow(dayF, .55);
    const sunriseF = clamp(1 - Math.abs(mins - 385) / 65, 0, 1);
    const sunsetF = clamp(1 - Math.abs(mins - 1090) / 70, 0, 1);
    const goldenF = Math.max(sunriseF, sunsetF) * 0.72;
    const nightF = 1 - clamp(dayF / .36, 0, 1);
    const wt = w.weather ?? 0;
    const grey = wt === 2 ? .22 : wt === 3 || wt === 7 ? .46 : wt === 5 ? .40 : wt === 8 ? .28 : wt === 4 ? .24 : 0;

    _ca.copy(C_NIGHT_TOP).lerp(C_DAY_TOP, dayF).lerp(C_GREY, grey * .5);
    _cb.copy(C_NIGHT_HOR).lerp(C_DAY_HOR, dayF).lerp(C_GOLDEN_HOR, goldenF * (1 - grey * .8)).lerp(C_GREY, grey * .6);
    sky.uniforms.uTop.value.copy(_ca); sky.uniforms.uHorizon.value.copy(_cb);
    sky.update(camera, nightF);
    scene.fog.color.copy(_cb);
    scene.fog.density = (wt === 5 ? .00018 : wt === 3 || wt === 7 ? .00011 : .000052) + (1 - dayF) * .000012;

    sun.color.setHex(0x9fbdf0).lerp(_cc.setHex(0xffe8c2), dayF).lerp(C_GOLDEN_SUN, goldenF * (1 - grey * .7));
    sun.intensity = (.45 + dayF * 1.44) * (1 - grey * .28);
    hemi.color.copy(_ca).lerp(_cc.setHex(0xaad6f5), .45);
    hemi.groundColor.setHex(0x33463a).lerp(_cc.setHex(0x5c8052), dayF);
    hemi.intensity = .46 + dayF * .42;
    scene.environmentIntensity = (.26 + dayF * .28) * (1 - grey * .35);
    moonLight.intensity = nightF * .62 + Math.max(0, .3 - dayF) * .18;
    renderer.toneMappingExposure = .94 + dayF * .08;

    if (land) land.update(nowMs * .001, nightF, w);
    const tvMat = syncRoom._mats?.get('#57909e');
    if (tvMat && openShell) tvMat.emissiveIntensity = 0.48 + 0.20 * Math.sin(nowMs * 0.005) + 0.08 * Math.sin(nowMs * 0.017);
    for (const f of landmarkUpdaters) f(nowMs * .001, nightF);
    if (transitDyn?.glowMat) transitDyn.glowMat.emissiveIntensity = nightF * 1.5;

    // 雨 / 雪 / 冰雹
    const wet = wt === 2 || wt === 3 || wt === 4 || wt === 7 || wt === 8;
    rainPoints.visible = wet;
    if (wet) {
      rainMat.size = wt === 4 ? 13 : wt === 8 ? 10 : 7;
      rainMat.color.setHex(wt === 4 ? 0xffffff : 0xd8ecff);
      rainMat.opacity = wt === 2 ? .5 : .68;
      const speed = wt === 4 ? 150 : wt === 8 ? 1200 : wt === 2 ? 620 : 900;
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 3 + 1] -= speed * dtSec;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 1500;
      }
      rainGeo.attributes.position.needsUpdate = true;
      rainPoints.position.set(targetX, 0, targetZ);
    }
    cloudGroup.rotation.y += dtSec * .0035;
    cloudGroup.visible = dayF > .05;
    return nightF;
  }

  // 投影后的屏幕坐标缓存（人物点击 / 气泡 / screenOf 共用）
  const _v = new THREE.Vector3();
  const _ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let W = 1, H = 1;
  const occCounts = new Map();

  function projectActors(w) {
    occCounts.clear();
    for (const p of w.people || []) if (!p.dead && p.inside != null) occCounts.set(p.inside, (occCounts.get(p.inside) || 0) + 1);
    for (const p of w.people || []) {
      const node = personNodes.get(p.id); if (!node) continue;
      // 注意：远景 LOD 会把 node.g.visible 设为 false，绝不能因此把 node.sx 清空，否则中远景聊天气泡全部隐身！
      if (p.dead || node.inVehicle || (p.inside != null && !node.inPrisonYard && !roomSeats.has(p.id))) { node.sx = null; continue; }
      _v.copy(node.g.position); _v.y += roomSeats.has(p.id) ? 17 : 26;
      if (p.emergency && node.g.visible) node.g.userData.torso.getWorldPosition(_v);
      _v.project(camera);
      node.sx = (_v.x * .5 + .5) * W; node.sy = (-_v.y * .5 + .5) * H; node.sz = _v.z;
      node.vis = Math.abs(_v.z) <= 1 && Math.abs(_v.x) < 1.12 && Math.abs(_v.y) < 1.15;
      if (p.emergency && node.g.visible) {
        node.g.userData.head.getWorldPosition(_v).project(camera);
        node.headX = (_v.x * .5 + .5) * W; node.headY = (-_v.y * .5 + .5) * H;
        _v.copy(node.g.position).project(camera);
        node.footX = (_v.x * .5 + .5) * W; node.footY = (-_v.y * .5 + .5) * H;
      } else {
        node.headX = node.sx; node.headY = node.sy;
        _v.copy(node.g.position).project(camera);
        node.footX = (_v.x * .5 + .5) * W; node.footY = (-_v.y * .5 + .5) * H;
      }
    }
  }

  function applyPeopleLod(w) {
    let n = 0;
    for (const p of w.people || []) {
      const node = personNodes.get(p.id);
      if (!node) continue;
      node.lodDrawn = false;
      if (node.inVehicle || p.dead || p.inside != null) continue;
      const d = Math.hypot(node.sm.x - camera.position.x, node.sm.z - camera.position.z);
      const detail = d < 1700;
      node.g.visible = detail;
      if (!detail && n < _lodCap) {
        _lodDummy.position.copy(node.g.position);
        _lodDummy.rotation.set(0, node.sm.yaw, 0);
        const sc = p.age < 3 ? .46 : p.age < 12 ? .7 : p.age >= 65 ? .94 : 1;
        _lodDummy.scale.setScalar(sc * .69); _lodDummy.updateMatrix();
        farBody.setMatrixAt(n, _lodDummy.matrix); farHead.setMatrixAt(n, _lodDummy.matrix);
        farBody.setColorAt(n, _lodCol.set(p.look?.top || '#4c7780'));
        farHead.setColorAt(n, _lodCol.set(p.look?.skin || '#f0c9a8'));
        node.lodDrawn = true;
        n++;
      }
    }
    farBody.count = n; farHead.count = n;
    farBody.instanceMatrix.needsUpdate = true; farHead.instanceMatrix.needsUpdate = true;
    if (farBody.instanceColor) farBody.instanceColor.needsUpdate = true;
    if (farHead.instanceColor) farHead.instanceColor.needsUpdate = true;
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr); c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }
  function wrapLines(c, text, maxW) {
    const lines = []; let cur = '';
    for (const ch of String(text)) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      if (c.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 5);
  }
  function labelGroupOf(b) {
    const a = effectiveArch.get(b.id) || b.arch || buildingArch(b);
    if (['civic', 'police', 'school', 'hospital', 'fire', 'court', 'prison', 'military', 'clinic', 'library', 'bank'].includes(a)) return 'gov';
    if (b.id >= baseCount) return b.kind < 0 ? 'base' : b.kind < 3 ? 'home' : 'npcShop';
    if (a === 'house' || a === 'apartment') return 'home';
    if (['shop','cafe','bar','hotel','gym','dealer','factory'].includes(a) || b.id===48) return 'npcShop';
    return 'base';
  }
  function drawLabelBox(c, x, y, txt, fs, bg, fg, border) {
    c.font = `600 ${fs}px system-ui, "PingFang SC", sans-serif`;
    const tw = c.measureText(txt).width + 14;
    c.fillStyle = bg; c.strokeStyle = border || 'rgba(75,61,46,.30)'; c.lineWidth = 1.1;
    roundRect(c, x - tw / 2, y - fs * .82, tw, fs * 1.65, fs * .55); c.fill(); c.stroke();
    c.fillStyle = fg; c.fillText(txt, x, y + .5);
  }

  function syncFinanceFx(w, nowMs) {
    const list = w.financeFx || [], seq = w.financeFxSeq || 0;
    if (financeFxLastId == null || seq < financeFxLastId) {
      financeFxLastId = list.at(-1)?.id || 0;
      financeFxLive = [];
      return;
    }
    for (const fx of list) {
      if ((fx.id || 0) <= financeFxLastId) continue;
      const places = fx.from && fx.to ? new Set([fx.from.placeId, fx.to.placeId]) : [fx.placeId];
      for (const placeId of places) {
        if (B[placeId]) financeFxLive.push({ ...fx, placeId, start: nowMs });
      }
    }
    financeFxLastId = Math.max(financeFxLastId, ...list.map(x => x.id || 0));
    if (financeFxLive.length > 64) financeFxLive.splice(0, financeFxLive.length - 64);
  }

  function drawFinanceFx(nowMs) {
    if (!financeFxLive.length) return;
    lctx.save();
    lctx.textAlign = 'left'; lctx.textBaseline = 'middle';
    const placed = [], shown = new Set();
    for (let i = financeFxLive.length - 1; i >= 0; i--) {
      const fx = financeFxLive[i], b = B[fx.placeId], age = (nowMs - fx.start) / 1000;
      if (!b || age > 4.8) { financeFxLive.splice(i, 1); continue; }
      if (shown.has(fx.placeId)) continue;
      const anchor = labelAnchors.get(fx.placeId), h = (anchor?.h || 70) + 18;
      _v.set(b.x, h + age * 6, b.y).project(camera);
      if (_v.z > 1) continue;
      const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * H - age * 25;
      if (sx < -140 || sx > W + 140 || sy < -55 || sy > H + 55) continue;
      const size = clamp(18 * 1450 / Math.max(670, distance), 12, 19);
      const amount = formatYuan(fx.amount), paired = fx.from && fx.to;
      const first = paired ? fx.from.name + ' −' + amount : (fx.amount >= 0 ? '+' : '−') + amount;
      const second = paired ? fx.to.name + ' +' + amount : '';
      const title = fx.label;
      lctx.font = `750 ${size}px system-ui, "PingFang SC", sans-serif`;
      const firstW = lctx.measureText(first).width, arrowW = second ? lctx.measureText(' → ').width : 0;
      const secondW = lctx.measureText(second).width;
      lctx.font = `600 ${size-1}px system-ui, "PingFang SC", sans-serif`;
      const naturalW = Math.max(firstW + arrowW + secondW, lctx.measureText(title).width);
      const scaleX = Math.min(1, Math.max(1, W - 30) / Math.max(1, naturalW));
      const tw = naturalW * scaleX + 18, th = size * 2.65;
      const x = clamp(sx - tw/2, 6, Math.max(6, W-tw-6)), y = sy - th/2;
      if (placed.some(r=>x<r.x+r.w+5&&r.x<x+tw+5&&y<r.y+r.h+4&&r.y<y+th+4)) continue;
      placed.push({x,y,w:tw,h:th}); shown.add(fx.placeId);
      lctx.globalAlpha = Math.min(1, (4.8-age)/1.25);
      lctx.fillStyle = 'rgba(255,253,245,.94)';
      lctx.strokeStyle = 'rgba(79,93,70,.44)'; lctx.lineWidth = 1;
      roundRect(lctx, x, y, tw, th, 8); lctx.fill(); lctx.stroke();
      lctx.fillStyle = '#514839'; lctx.fillText(title, x+9, y+size*.65, tw-18);
      lctx.font = `750 ${size}px system-ui, "PingFang SC", sans-serif`;
      lctx.fillStyle = paired || fx.amount < 0 ? '#9e2e28' : '#176343';
      lctx.fillText(first, x+9, y+size*1.85, firstW*scaleX);
      if (paired) {
        lctx.fillStyle = '#63594a'; lctx.fillText(' → ', x+9+firstW*scaleX, y+size*1.85, arrowW*scaleX);
        lctx.fillStyle = '#176343'; lctx.fillText(second, x+9+(firstW+arrowW)*scaleX, y+size*1.85, secondW*scaleX);
      }
    }
    lctx.restore();
  }

  function drawOverlay(w, nowMs, nightF) {
    lctx.clearRect(0, 0, LW, LH);
    syncFinanceFx(w, nowMs);
    drawFinanceFx(nowMs);
    if (!labels) return;
    lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    const dist = distance;
    // ---- 建筑名 / 人数（字号随缩放连续平滑变化 + 严格防挤叠） ----
    if (dist < 5600) {
      const fs = clamp(19 * 1450 / Math.max(520, dist), 9.5, 22);
      const padX = Math.round(fs * 0.95);
      const placed = [];
      const fits = (x, y, w0, h0) => {
        const mx = Math.max(6, fs * 0.45), my = Math.max(4, fs * 0.32);
        for (const r of placed) if (!(x + w0 / 2 + mx < r.x1 || x - w0 / 2 - mx > r.x2 || y + h0 / 2 + my < r.y1 || y - h0 / 2 - my > r.y2)) return false;
        placed.push({ x1: x - w0 / 2, x2: x + w0 / 2, y1: y - h0 / 2, y2: y + h0 / 2 });
        return true;
      };
      const cand = [];
      const govArch = ['civic', 'police', 'school', 'hospital', 'fire', 'court', 'prison', 'military', 'clinic', 'library', 'bank'];
      for (const b of B) {
        if (!b) continue;
        const grp = labelGroupOf(b); if (!layerOpts[grp]) continue;
        const a = labelAnchors.get(b.id), ay = a ? a.labelY : 75;
        _v.set(b.x, ay, b.y).project(camera); if (_v.z > 1) continue;
        const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * H;
        if (sx < -70 || sx > W + 70 || sy < -30 || sy > H + 30) continue;
        const arch = effectiveArch.get(b.id) || b.arch || buildingArch(b);
        const gov = govArch.includes(arch);
        const cap = homeCapacity(b) || receptionCapacity(b);
        if (dist > 3600 && (grp === 'home' || grp === 'npcShop')) continue; // 远景只留地标级名牌，防重叠
        let txt = b.name;
        if (cap > 0 && dist < 2400) txt += ` ${occCounts.get(b.id) || 0}/${cap}`;
        if (b.id >= baseCount) { const pl = (w.plots || [])[b.id - baseCount]; if (pl && !pl.open) txt = '🚧 ' + b.name; }
        cand.push({ x: sx, y: sy, txt, fs: gov ? fs * 1.06 : fs, prio: gov ? 0 : grp === 'base' ? 1 : arch === 'bar' || arch === 'hotel' ? 2 : 3,
          bg: gov ? 'rgba(230,240,250,.93)' : arch === 'bar' ? 'rgba(249,228,241,.94)' : 'rgba(255,250,240,.92)',
          fg: gov ? '#2a4a68' : arch === 'bar' ? '#7f2a62' : '#3b3129',
          border: gov ? 'rgba(53,87,120,.5)' : arch === 'bar' ? 'rgba(140,61,114,.55)' : 'rgba(75,61,46,.3)' });
      }
      // 快递驿站动态待取件牌
      if (B[0] && layerOpts.npcShop && dist < 3400) {
        const sup = B[0], yw = sup.yaw || 0;
        const ex = sup.x + 68 * Math.cos(yw) - 14 * Math.sin(yw), ez = sup.y + 68 * Math.sin(yw) + 14 * Math.cos(yw);
        _v.set(ex, 28, ez).project(camera);
        if (_v.z <= 1) {
          const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * H;
          const waitN = (w.parcels || []).filter(x => x.status === '待取件').length;
          cand.push({ x: sx, y: sy, txt: '📦 快递驿站' + (waitN ? ` · ${waitN}件待取` : ''), fs: clamp(fs * 0.94, 9.5, 19), prio: 1,
            bg: 'rgba(255,244,230,.94)', fg: '#9c4914', border: 'rgba(212,116,44,.55)' });
        }
      }
      const inmateCount = (w.people || []).filter(p => !p.dead && p.prison?.until > w.t && !p.prison?.escaped && !p.prison?.escort).length;
      for (const ins of instLabelAnchors) {
        if (!layerOpts.gov) continue;
        _v.set(ins.x, ins.h + 6, ins.y).project(camera); if (_v.z > 1) continue;
        const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * H;
        if (sx < -60 || sx > W + 60 || sy < -20 || sy > H + 20) continue;
        const instIcon = ins.kind === 'lottery' ? '🎰' : ins.kind === 'parking' ? '🅿️' : ins.kind === 'court' ? '⚖️' : ins.kind === 'clinic_sub' ? '🚑' : ins.kind === 'fire' ? '🚒' : ins.kind === 'army' ? '🪖' : '🚨';
        const labelTxt = ins.kind === 'prison' ? `🔒 ${ins.name} · ${inmateCount}人` : `${instIcon} ${ins.name}`;
        cand.push({ x: sx, y: sy, txt: labelTxt, fs: clamp(fs * 0.96, 9.5, 20), prio: 0,
          bg: 'rgba(239,241,250,.93)', fg: '#2d3f5e', border: 'rgba(57,81,115,.45)' });
      }
      if (dist < 3600) for (const rt of w.routes || []) for (const st of rt.stops || []) {
        if (!layerOpts.inst) continue;
        _v.set(st.x, (rt.kind === 'air' ? 24 : rt.kind === 'hsr' ? 40 : 12), st.y).project(camera); if (_v.z > 1) continue;
        const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * H;
        if (sx < -50 || sx > W + 50 || sy < -20 || sy > H + 20) continue;
        cand.push({ x: sx, y: sy, txt: (rt.kind === 'air' ? '✈ ' : rt.kind === 'hsr' ? '🚄 ' : '🚇 ') + st.name, fs: clamp(fs * 0.9, 9.5, 18), prio: 1,
          bg: 'rgba(232,244,250,.92)', fg: '#255269', border: 'rgba(55,98,121,.4)' });
      }
      if (layerOpts.npcShop && dist < 2350) for(const s of w.marketStalls || []){
        if(s.ends<=w.t)continue;
        _v.set(s.x,29,s.y).project(camera); if(_v.z>1)continue;
        const x=(_v.x*.5+.5)*W,y=(-_v.y*.5+.5)*H;
        if(x<0||x>W||y<0||y>H)continue;
        cand.push({x,y,txt:s.name,fs,prio:.5,bg:'rgba(255,246,225,.95)',fg:'#4a3829'});
      }
      cand.sort((a, b) => a.prio - b.prio || a.y - b.y);
      for (const c of cand) {
        lctx.font = `600 ${c.fs}px system-ui, "PingFang SC", sans-serif`;
        const tw = lctx.measureText(c.txt).width + padX, th = c.fs * 1.65;
        if (!fits(c.x, c.y, tw, th)) continue;
        drawLabelBox(lctx, c.x, c.y, c.txt, c.fs, c.bg, c.fg, c.border);
      }
    }

    // ---- 人物对话气泡 / 神谕反应 / 状态微标（仅对屏幕内可见角色绘制，绝不夹到左上角；气泡可见后停留 3 秒） ----
    {
      const pending = [];
      const boxes = [];
      const bubbleOwners = new Set();
      if (!syncActors._bubbleClock) syncActors._bubbleClock = new Map();
      const bClock = syncActors._bubbleClock;
      for (const p of w.people || []) {
        if (p.dead) continue;
        const rawHasBubble = !!(layerOpts.chat && p.bubble && (p.until ?? 0) > w.t);
        const hasReact = !!(layerOpts.divine && p.reaction && typeof p.reaction === 'object' && (w.t - (p.reaction.t || 0)) < 20);
        if (!rawHasBubble && !hasReact) { bClock.delete(p.id); continue; }
        let sx = null, sy = null, indoor = false;
        const node = personNodes.get(p.id);
        if (p.inside == null && node && node.sx != null && node.sz < 1 && node.sx > 24 && node.sx < W - 24 && node.sy > 36 && node.sy < H - 24) {
          sx = node.sx; sy = node.sy; indoor = false;
        } else if (p.inside != null && B[p.inside]) {
          const b = B[p.inside];
          const anch = labelAnchors.get(b.id);
          _v.set(b.x, p.inside === selectedRoom ? 49 : (anch?.labelY || 68) + 26, b.y).project(camera);
          if (_v.z < 1) {
            const bx0 = (_v.x * .5 + .5) * W, by0 = (-_v.y * .5 + .5) * H;
            if (bx0 > 24 && bx0 < W - 24 && by0 > 36 && by0 < H - 24) {

              sx = bx0; sy = by0; indoor = true;
            }
          }
        }
        // 屏幕外直接跳过（绝不 clamp 到左上角，且不消耗 3 秒可见计时！）
        if (sx == null) continue;
        let showBubble = false;
        if (rawHasBubble) {
          const prev = bClock.get(p.id);
          if (!prev || prev.text !== p.bubble) bClock.set(p.id, { text: p.bubble, at: nowMs });
          const rec = bClock.get(p.id);
          if (nowMs - rec.at <= 3000) showBubble = true;
        }
        if (!showBubble && !hasReact) continue;
        bubbleOwners.add(p.id);
        pending.push({ p, sx, sy, hasBubble: showBubble, hasReact, indoor });
      }
      pending.sort((a, b) => b.sy - a.sy);

      for (const it of pending) {

        const { p } = it;
        const rawText = it.hasBubble ? p.bubble : (p.reaction?.text || p.reaction?.kind || '神谕');
        const text = it.indoor ? `${p.name}：${rawText}` : rawText;
        lctx.font = '600 12.5px system-ui, "PingFang SC", sans-serif';
        const lines = wrapLines(lctx, text, 176);
        const tw = Math.max(...lines.map(l => lctx.measureText(l).width)) + 18;
        const th = lines.length * 16 + 11;
        let bx = clamp(it.sx, tw / 2 + 8, W - tw / 2 - 8);
        let by = clamp(it.sy - 34, th + 16, H - 68);
        if (by - th < 320 && bx - tw / 2 < 88) bx = clamp(88 + tw / 2, tw / 2 + 8, W - tw / 2 - 8);
        for (const box of boxes) {
          if(Math.abs(bx-box.x)<(tw+box.w)/2+4 && by>box.y-box.h-5 && by-th<box.y+5)
            by=box.y-box.h-7;
        }
        if(by<th+8) by=clamp(it.sy+th+18,th+8,H-10);
        boxes.push({x:bx,y:by,w:tw,h:th});
        // 对话气泡采用独立清透薄荷青配色（与米白建筑铭牌、淡紫神谕反应明显区分）
        lctx.fillStyle = it.hasBubble ? 'rgba(226,249,242,.96)' : 'rgba(244,236,255,.96)';
        lctx.strokeStyle = it.hasBubble ? 'rgba(34,138,114,.78)' : 'rgba(110,79,160,.6)'; lctx.lineWidth = 1.4;
        roundRect(lctx, bx - tw / 2, by - th, tw, th, 9); lctx.fill(); lctx.stroke();
        lctx.beginPath(); lctx.moveTo(bx - 5, by); lctx.lineTo(bx + 5, by); lctx.lineTo(bx, by + 8); lctx.closePath();
        lctx.fillStyle = it.hasBubble ? 'rgba(226,249,242,.96)' : 'rgba(244,236,255,.96)'; lctx.fill();
        lctx.fillStyle = it.hasBubble ? '#12443a' : '#4b3771'; lctx.textAlign = 'center';
        lines.forEach((ln, i) => lctx.fillText(ln, bx, by - th + 14 + i * 16));

      }
      // 跟随对象小标签：正在弹出对话气泡时不画大名牌避免遮挡；平时显示清爽小号姓名条
      if (follow != null && !bubbleOwners.has(follow)) {
        const node = personNodes.get(follow), p = w.people?.[follow];
        if (p && !p.dead && p.inside == null && node && node.sx != null && node.sz < 1 && node.sx > 20 && node.sx < W - 20 && node.sy > 30 && node.sy < H - 20) {
          drawLabelBox(lctx, node.sx, node.sy + 18, `${p.name} · ${p.job}`, 11.5, 'rgba(255,252,244,.92)', '#2b4a3c', 'rgba(56,120,94,.45)');
        }
      }
      // 状态微标（拉近才显示，避免全景遮挡）
      if (layerOpts.status && dist < 1500) {
        for (const p of w.people || []) {
          const node = personNodes.get(p.id); if (!node || node.sx == null) continue;
          let ic = '';
          if (p.emergency) ic = '❗';
          else if (p.ill) ic = '🏥';
          else if (p.activity?.type === 'fish') ic = '🎣';
          else if (p.activity?.type === 'visit') ic = '🕯';
          else if (p.activity?.type === 'swing') ic = '🎠';
          else if (p.activity?.type === 'jump' || p.activity?.type === 'kick') ic = '⚽';
          else if (p.duty) ic = '🚨';
          if (ic) { lctx.font = '13px system-ui'; lctx.fillStyle = '#fff'; lctx.fillText(ic, node.sx + 15, node.sy - 20); }
        }
      }
    }
    const actionLabels = [];
    for (const [id, seat] of roomSeats) {
      const node = personNodes.get(id), p = w.people[id];
      if (!node?.vis || !node.g.visible || !p) continue;
      let y = node.sy + (seat.pose === 'sleep' ? 12 : 2);
      const txt = p.action || p.name;
      lctx.font = '600 10px system-ui';
      const width = lctx.measureText(txt).width + 10;
      while (actionLabels.some(a=>Math.abs(a.x-node.sx)<(a.width+width)/2 && Math.abs(a.y-y)<15)) y+=15;
      if (node.sx > 18 && node.sx < W-18 && y > 25 && y < H-15) {
        drawLabelBox(lctx, node.sx, y, txt, 10, '#fffff0e8', '#313c35', '#a3aa97');
        actionLabels.push({x:node.sx,y,width});
      }
    }
    const pct = document.getElementById('percent');
    if (pct) { const s = Math.round(2400 / dist * 100) + '%'; if (pct.textContent !== s) pct.textContent = s; }
  }

  // -------------------------------------------------------------------------
  // 主循环
  // -------------------------------------------------------------------------
  let disposed = false, rafId = 0, frameMs = performance.now();

  function frame(nowMs) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const w = get();
    if (!w) return;
    const dtSec = Math.min(.05, Math.max(.001, (nowMs - frameMs) / 1000));
    frameMs = nowMs;
    if (w !== lastWorldRef) {
      if (lastWorldRef) snapDur = clamp(nowMs - lastSnapAt, 260, 1600);
      lastSnapAt = nowMs; lastWorldRef = w;
    }

    const parent = canvas.parentElement || document.body;
    const nw = parent.clientWidth || 1280, nh = parent.clientHeight || 800;
    if (nw !== W || nh !== H) {
      W = nw; H = nh;
      camera.aspect = W / H; camera.updateProjectionMatrix();
      renderer.setSize(W, H, false);
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (labelCanvas.width !== Math.round(W * dpr) || labelCanvas.height !== Math.round(H * dpr)) {
      labelCanvas.width = Math.round(W * dpr); labelCanvas.height = Math.round(H * dpr);
      LW = W; LH = H; LDpr = dpr; lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    rebuildStatic(w);
    syncRoom(w);
    syncStalls(w);
    const nightF = updateEnvironment(w, nowMs, dtSec);
    syncActors(w, nowMs, dtSec, nightF, nowMs * .001);
    syncIncidentFx(w, nowMs * .001, dtSec);
    syncLitter(w);
    updateTransitVehicles(w, nowMs, dtSec);
    updateExhaust(dtSec);
    updateCamera(dtSec, w, nowMs);
    applyPeopleLod(w);
    projectActors(w);
    syncDialogueAudio(w,nowMs);
    syncTracker(w, nowMs);

    renderer.render(scene, camera);
    drawOverlay(w, nowMs, nightF);
  }

  // -------------------------------------------------------------------------
  // 中键平移、Shift＋中键环绕，滚轮以光标下的地面为缩放锚点。
  // -------------------------------------------------------------------------
  function groundAt({x,y}) {
    _ndc.set(x / W * 2 - 1, -(y / H * 2 - 1));
    raycaster.setFromCamera(_ndc, camera);
    if (raycaster.ray.direction.y > -.06) return null;
    return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
  }
  function orbit(dx,dy) {
    zoomAnchor = null;
    if(cinemaOn){cinemaOn=false;follow=null}
    yaw -= dx * .006;
    pitch = clamp(pitch + dy * .004, povId == null ? .16 : .12, povId == null ? 1.45 : .65);
  }
  function zoom(f,point) {
    if(povId!=null)return;
    zoomAnchor = point && follow == null ? groundAt(point) : null;
    distanceTarget = clamp(distanceTarget / f, 140, 9000);
  }
  bindMapPointer(canvas,{
    orbit,
    pan(point,last) {
      zoomAnchor = null;
      const dx = point.x-last.x, dy = point.y-last.y;
      if(povId!=null){orbit(dx,dy);return}
      const from = groundAt(last), to = groundAt(point);
      const k = 2 * distance * Math.tan(camera.fov * Math.PI / 360) / Math.max(200, H);
      // 天际线附近没有可靠的地面交点，按当前缩放倍数拖动。
      const deltaX = from&&to ? clamp(from.x-to.x,-450,450) : -(Math.cos(yaw)*dx+Math.sin(yaw)*dy)*k;
      const deltaZ = from&&to ? clamp(from.z-to.z,-450,450) : (Math.sin(yaw)*dx-Math.cos(yaw)*dy)*k;
      targetX = clamp(targetX + deltaX, -5600, 8200);
      targetZ = clamp(targetZ + deltaZ, -4300, 4300);
      follow = null; cinemaOn = false;
    },
    pick({x,y}) { pickAt(x,y); },
    wheel(e,point,delta) {
      if(e.shiftKey)orbit(delta*.7,0);
      else zoom(Math.exp(-delta*(e.ctrlKey ? .005 : .0015)),point);
    }
  });

  function pickAt(px, py) {
    const w = get(); if (!w) return;
    let best = null, bd = 24;
    for (const p of w.people || []) {
      const n = personNodes.get(p.id);
      if (!n || n.sx == null || !n.vis || (!n.g.visible && !n.lodDrawn)) continue;
      let d = n.headX == null ? Math.hypot(n.sx - px, n.sy - py) :
        distToSeg(px, py, n.headX, n.headY, n.footX, n.footY);
      if (p.emergency && layerOpts.status && distance < 1500) {
        d = Math.min(d, Math.hypot(n.sx + 19 - px, n.sy - 25 - py));
      }
      if (d < bd || d === bd && n.sz < personNodes.get(best?.id)?.sz) { bd = d; best = p; }
    }
    if (best) { select('person', best.id); return; }
    _ndc.set(px / W * 2 - 1, -(py / H * 2 - 1));
    raycaster.setFromCamera(_ndc, camera);
    // 优先检测点击车辆（警车/救护车/私家车/货车均支持点击查看详情！）
    if (carGroup.children.length) {
      const chits = raycaster.intersectObjects(carGroup.children.filter(o=>o.visible), true);
      for (const h of chits) {
        let o = h.object;
        while (o && !o.userData?.pick) o = o.parent;
        if (o?.userData?.pick) { const pk = o.userData.pick; select(pk.type, pk.id); return; }
      }
    }
    if (pickRoots.length) {
      const hits = raycaster.intersectObjects([...pickRoots.filter(o=>o.visible), cutaway], true);
      for (const h of hits) {
        let o = h.object;
        while (o && !o.userData?.pick) o = o.parent;
        if (o?.userData?.pick) { const pk = o.userData.pick; select(pk.type, pk.id); return; }
      }
    }
    const gp = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, gp)) {
      let stHit = null, sd = Infinity;
      for (const rt of w.routes || []) for (const st of rt.stops || []) {
        const rad = rt.kind === 'air' ? 170 : rt.kind === 'hsr' ? 58 : 42;
        const d = Math.hypot(gp.x - st.x, gp.z - st.y);
        if (d < rad && d < sd) { sd = d; stHit = st; }
      }
      if (stHit) { select('stop', stHit.id); return; }
      let bb = null, minD = 68;
      for (const b of B) if (b) { const d = Math.hypot(gp.x - b.x, gp.z - b.y); if (d < minD) { minD = d; bb = b; } }
      if (bb) { select('room', bb.id); return; }
    }
    selectedRoom = null;
    onBlank?.();
  }

  function screenOf(id) {
    const w = get(); if (!w) return null;
    const p = w.people?.[id];
    if (p) {
      const n = personNodes.get(id);
      if (n?.sx != null) return { x: n.sx, y: n.sy, scale: 1, pose: null };
      const x = n ? n.sm.x + (n.ox || 0) : p.x, z = n ? n.sm.z + (n.oz || 0) : p.y;
      _v.set(x, 24, z).project(camera);
      return { x: (_v.x * .5 + .5) * W, y: (-_v.y * .5 + .5) * H, scale: 1, pose: null };
    }
    const b = B[id];
    if (b) {
      const a = labelAnchors.get(id);
      _v.set(b.x, a ? a.labelY : 70, b.y).project(camera);
      return { x: (_v.x * .5 + .5) * W, y: (-_v.y * .5 + .5) * H, scale: 1, pose: null };
    }
    for (const rt of w.routes || []) for (const st of rt.stops || []) if (st.id === id) {
      _v.set(st.x, 10, st.y).project(camera);
      return { x: (_v.x * .5 + .5) * W, y: (-_v.y * .5 + .5) * H, scale: 1, pose: null };
    }
    return null;
  }

  function home() {
    selectedRoom = null;
    zoomAnchor = null;
    targetX = 0; targetZ = 160; distanceTarget = 4800; yaw = .35; pitch = .72;
    follow = null; povId = null; cinemaOn = false;
  }
  function focusBuilding(id, sector = 0) {
    const b = B[id]; if (!b) return;
    zoomAnchor = null;
    const p=id===10?gravePoint(Math.max(0,sector)*8):b;
    selectedRoom = canOpenRoom(get(), b) ? id : null;
    targetX = p.x; targetZ = p.y;
    if (selectedRoom != null) {
      distanceTarget = 280;
      yaw = .10; pitch = .95;
    } else distanceTarget = Math.min(distanceTarget, 1150);
    follow = null; povId = null; cinemaOn = false;
  }
  function flyTo(x, y, z = .75) {
    selectedRoom = null;
    zoomAnchor = null;
    targetX = x; targetZ = y; distanceTarget = clamp(1400 / Math.max(.35, z), 180, 5200);
    follow = null; povId = null; cinemaOn = false;
  }
  function locate(id) {
    if (!get()?.people?.[id]) return;
    selectedRoom = null;
    zoomAnchor = null;
    follow = id; povId = null; cinemaOn = false;
    distanceTarget = Math.min(distanceTarget, 820);
  }
  function exitPOV() {
    povId = null; follow = null;
    if (povPrev) { distanceTarget = povPrev.distanceTarget; pitch = povPrev.pitch; yaw = povPrev.yaw; povPrev = null; }
    else { distanceTarget = 1200; pitch = .68; }
  }

  const api = {
    draw() {},
    focus(id, sector = 0) { focusBuilding(id, sector); },
    flyTo(x, y, z = .75) { flyTo(x, y, z); },
    locate(id) { locate(id); },
    stop() { selectedRoom = null; follow = null; povId = null; cinemaOn = false; },
    home() { home(); },
    zoom(f) { zoom(f || 1); },
    toggle() { labels = !labels; return labels; },
    rotate() { zoomAnchor = null; yaw += Math.PI / 4; },
    cyclePitch() { zoomAnchor = null; pitch = pitch < .5 ? .72 : pitch < 1.0 ? 1.24 : .34; },
    mode() { return true; },
    cinema() { return setCinema(); },
    cinemaNext() { const w = get(); if (w) cutCinema(performance.now(), w); },
    cinemaHold() { cinemaHold = !cinemaHold; },
    cinemaState() { return { active: cinemaOn, hold: cinemaHold, target: cinemaOn ? follow : null, reason: cinemaReason, tier: cinemaTier, angle: yaw }; },
    enterPOV(id) {
      const p = get()?.people?.[id];
      if (!p) return;
      zoomAnchor = null;
      if (povId == null) povPrev = { distanceTarget, pitch, yaw };
      povId = id; follow = id; cinemaOn = false;
      distanceTarget = 125; pitch = .22;
      const node = personNodes.get(id);
      if (node && p.inside == null) yaw = node.sm.yaw + Math.PI;
    },
    exitPOV,
    povState() { return { active: povId != null, target: povId }; },
    setCity(id) { activeCity = id || 'shiguang'; follow = null; cinemaOn = false; if (id === 'all') distanceTarget = 8200; else home(); },
    getLayers() { return { ...layerOpts }; },
    setLayers(patch) { Object.assign(layerOpts, patch); },
    screenOf(id) { return screenOf(id); },
    debug() {
      let objects = 0, meshes = 0;
      scene.traverse(o => { objects++; if (o.isMesh || o.isInstancedMesh || o.isSprite || o.isPoints) meshes++; });
      const cnt = o => { let c = 0; o.traverse(q => { if (q.isMesh || q.isInstancedMesh || q.isSprite || q.isPoints) c++; }); return c; };
      return { ...renderer.info.render, memory: { ...renderer.info.memory }, objects, meshes,
        counts: { world: cnt(worldRoot), people: cnt(peopleGroup), cars: cnt(carGroup), fx: cnt(fxGroup), clouds: cnt(cloudGroup),
          medics: [...medics.values()].filter(medic => medic.visible).length },
        sky: { starOpacity: sky.stars.material.opacity, moonVisible: sky.moon.visible, moonOpacity: sky.moon.material.opacity,
          moon: sky.moon.position.toArray().map(Math.round), cam: camera.position.toArray().map(Math.round), night: sky.uniforms.uNight.value } };
    },
    destroy() {
      dialogueAudio?.stop(0);
      disposed = true; cancelAnimationFrame(rafId);
      disposeTree(worldRoot); disposeTree(peopleGroup); disposeTree(carGroup); disposeTree(fxGroup);
      try { labelCanvas.remove(); } catch {}
      cutaway.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      cutaway.clear();
      renderer.dispose();
    },
  };
  rafId = requestAnimationFrame(frame);
  return api;
}
