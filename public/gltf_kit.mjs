// LuminaTown GLTF/GLB 精品微缩资产管线（KayKit City Builder Bits + Quaternius Nature CC0）
// 全部使用 InstancedMesh 合批渲染，自动将 Y-up 模型烘焙归一化为 Z-up 贴地几何体，稳跑 60 FPS。
import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/addons/loaders/GLTFLoader.js';
import { mainIsland, islandAt } from './geography.mjs';

const KAYKIT_BASE = './vendor/assets/kaykit/';
const NATURE_BASE = './vendor/assets/nature/';

const BUILDING_KEYS = [
  'building_A', 'building_B', 'building_C', 'building_D',
  'building_E', 'building_F', 'building_G', 'building_H',
];
const CAR_KEYS = [
  'car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi', 'car_police',
];
const NATURE_KEYS = [
  'CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'BirchTree_1',
  'BirchTree_Autumn_2', 'PineTree_1', 'Bush_1', 'BushBerries_1',
  'Rock_1', 'Rock_3',
];

// 保留为户外/定制场景的建筑 ID（公园、墓园、广场、松风森林、南北农场）
export const SKIP_GLTF_BUILDING_IDS = new Set([4, 5, 7, 10, 11, 43]);

export function usesGltfBuilding(b, room, plots) {
  if (!b || b.id === room || SKIP_GLTF_BUILDING_IDS.has(b.id)) return false;
  if (b.kind === -1) return false;
  if (b.id >= 55 && plots) {
    const lot = plots[b.id - 55];
    if (lot && !lot.open) return false;
  }
  return true;
}

// 从 GLTF 场景提取所有网格，烘焙矩阵并旋转为 Z-up + 底面贴 z=0 + 水平居中 + 宽度归一化为 1
function extractParts(gltfRoot) {
  gltfRoot.updateMatrixWorld(true);
  const raw = [];
  const box = new THREE.Box3();
  const rotZUp = new THREE.Matrix4().makeRotationX(Math.PI / 2);

  gltfRoot.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry.clone();
    const m = new THREE.Matrix4().multiplyMatrices(rotZUp, obj.matrixWorld);
    g.applyMatrix4(m);
    g.computeBoundingBox();
    if (g.boundingBox) box.union(g.boundingBox);
    const mat = Array.isArray(obj.material) ? obj.material[0].clone() : obj.material.clone();
    if (mat.isMeshStandardMaterial) {
      mat.roughness = Math.max(0.68, mat.roughness ?? 0.82);
      mat.metalness = Math.min(0.10, mat.metalness ?? 0.04);
      mat.envMapIntensity = 0.24;
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    }
    raw.push({ geo: g, mat });
  });

  if (!raw.length || box.isEmpty()) return [];
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const horizSpan = Math.max(size.x, size.y, 0.001);
  const normScale = 1 / horizSpan;

  const normMat = new THREE.Matrix4()
    .makeScale(normScale, normScale, normScale)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -box.min.z));

  for (const part of raw) {
    part.geo.applyMatrix4(normMat);
    part.geo.computeVertexNormals();
  }
  return raw;
}

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// 为每栋建筑挑选最契合功能区的 KayKit 楼型与体量（高低错落）
function pickBuildingModel(b) {
  // 按建筑语义分配：D/E/F 偏高层写字楼与商住，A/B/C 偏温馨临街店铺与公寓，G/H 偏宽体公共/社区楼
  if (b.id === 53 || b.id === 54 || b.id === 8 || b.id === 9 || b.id === 1) {
    // 政务厅、监察局、银行、公安局、医院 → 稳重高体量
    const keys = ['building_D', 'building_E', 'building_H', 'building_G'];
    return { key: keys[b.id % keys.length], scaleXY: 94, scaleZ: 98 };
  }
  if (b.id === 2 || b.id === 50 || b.id === 51 || b.id === 52 || b.id === 44) {
    // 学校与图书馆
    return { key: b.id % 2 ? 'building_G' : 'building_F', scaleXY: 92, scaleZ: 88 };
  }
  if (b.id === 0 || b.id === 3 || b.id === 42 || b.id === 45 || b.id === 46 || b.id === 47 || b.id === 48 || b.id === 49) {
    // 超市、餐厅、酒吧、咖啡馆、酒店、健身房等核心商业
    const keys = ['building_A', 'building_B', 'building_C', 'building_F'];
    return { key: keys[b.id % keys.length], scaleXY: 88, scaleZ: 92 };
  }
  if (b.id >= 12 && b.id < 42) {
    // 30 栋居民住宅：高低错落、色彩丰富
    const keys = ['building_A', 'building_B', 'building_C', 'building_E', 'building_G'];
    const v = hash01(b.id * 19 + 7);
    return { key: keys[b.id % keys.length], scaleXY: 74 + v * 14, scaleZ: 72 + v * 26 };
  }
  // NPC 自建新店/新住宅/工厂
  const v = hash01((b.id || 1) * 31 + 3);
  const idx = Math.floor(v * BUILDING_KEYS.length) % BUILDING_KEYS.length;
  const tall = b.zone === 'cbd' || b.zone === 'commercial' ? 1.12 : 0.96;
  return { key: BUILDING_KEYS[idx], scaleXY: (78 + v * 16) * tall, scaleZ: (78 + v * 28) * tall };
}

export function createGltfKit(scene, onReady) {
  const loader = new GLTFLoader();
  const root = new THREE.Group();
  root.name = 'gltf_kit_root';
  scene.add(root);

  const buildingGroup = new THREE.Group();
  const natureGroup = new THREE.Group();
  const vehicleGroup = new THREE.Group();
  root.add(buildingGroup, natureGroup, vehicleGroup);

  const templates = new Map();
  let ready = false;
  let lastBuildSig = '';
  let lastNatureSig = '';

  const vehiclePools = new Map();
  const _dummy = new THREE.Object3D();

  function clearGroup(grp) {
    while (grp.children.length) {
      const ch = grp.children.pop();
      if (ch.isInstancedMesh) ch.dispose();
    }
  }

  function buildInstancedGroup(targetGroup, placementsByKey, castShadow = true) {
    clearGroup(targetGroup);
    for (const [key, list] of placementsByKey.entries()) {
      if (!list.length) continue;
      const parts = templates.get(key);
      if (!parts || !parts.length) continue;
      for (const part of parts) {
        const inst = new THREE.InstancedMesh(part.geo, part.mat, list.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          _dummy.position.set(item.x, -item.y, item.z || 0);
          _dummy.rotation.set(0, 0, -(item.yaw || 0));
          _dummy.scale.set(item.sx, item.sy, item.sz);
          _dummy.updateMatrix();
          inst.setMatrixAt(i, _dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        targetGroup.add(inst);
      }
    }
  }

  function initVehiclePools() {
    clearGroup(vehicleGroup);
    vehiclePools.clear();
    const MAX_CARS = 96;
    for (const key of CAR_KEYS) {
      const parts = templates.get(key);
      if (!parts || !parts.length) continue;
      const meshes = parts.map(part => {
        const inst = new THREE.InstancedMesh(part.geo, part.mat, MAX_CARS);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        inst.count = 0;
        vehicleGroup.add(inst);
        return inst;
      });
      vehiclePools.set(key, { meshes, max: MAX_CARS });
    }
  }

  // 异步并行加载全部本地 CC0 GLTF/GLB 模型
  const jobs = [
    ...BUILDING_KEYS.map(k => ({ key: k, url: KAYKIT_BASE + k + '.gltf' })),
    ...CAR_KEYS.map(k => ({ key: k, url: KAYKIT_BASE + k + '.gltf' })),
    ...NATURE_KEYS.map(k => ({ key: k, url: NATURE_BASE + k + '.glb' })),
  ];

  Promise.allSettled(
    jobs.map(
      ({ key, url }) =>
        new Promise((resolve, reject) => {
          loader.load(
            url,
            gltf => {
              const parts = extractParts(gltf.scene);
              if (parts.length) templates.set(key, parts);
              resolve(key);
            },
            undefined,
            err => reject(err)
          );
        })
    )
  ).then(() => {
    ready = templates.has('building_A') && templates.has('CommonTree_1');
    if (ready) {
      initVehiclePools();
      if (typeof onReady === 'function') onReady();
    }
  });

  function syncBuildings(buildingsList, plots, room) {
    if (!ready) return false;
    const sig = JSON.stringify([room, buildingsList.length, plots?.map(p => [p.slot, p.open, p.kind])]);
    if (sig === lastBuildSig) return true;
    lastBuildSig = sig;

    const map = new Map();
    for (const b of buildingsList) {
      if (!usesGltfBuilding(b, room, plots)) continue;
      const spec = pickBuildingModel(b);
      if (!templates.has(spec.key)) continue;
      if (!map.has(spec.key)) map.set(spec.key, []);
      // 让住宅与商铺带有轻度左右朝向微变，打破一字排开机械感，同时正面仍临街
      const yawJitter = b.id >= 12 && b.id < 42 ? (hash01(b.id * 7.3) - 0.5) * 0.14 : 0;
      map.get(spec.key).push({
        x: b.x,
        y: b.y,
        z: 0,
        yaw: (b.yaw || 0) + yawJitter,
        sx: spec.scaleXY,
        sy: spec.scaleXY,
        sz: spec.scaleZ,
      });
    }
    buildInstancedGroup(buildingGroup, map, true);
    return true;
  }

  function syncNature(islandCount, buildingsList, roadsList, routesList, instList, season = 0) {
    if (!ready) return false;
    const sig = JSON.stringify([islandCount, buildingsList.length, roadsList.length, season]);
    if (sig === lastNatureSig) return true;
    lastNatureSig = sig;

    // 仅大树投射阴影，灌木与岩石关闭阴影投射以大幅减轻 GPU 阴影绘制开销
    const shadowMap = new Map();
    const noShadowMap = new Map();
    const pushItem = (key, item, isTree = true) => {
      if (!templates.has(key)) return;
      const target = isTree ? shadowMap : noShadowMap;
      if (!target.has(key)) target.set(key, []);
      target.get(key).push(item);
    };

    // 判断点是否与道路/建筑/站点/水体保持安全距离
    const tooCloseToRoad = (px, py, pad) => {
      for (const rd of roadsList) {
        for (let i = 1; i < rd.length; i++) {
          const a = rd[i - 1], b = rd[i];
          const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
          const cx = a.x + dx * t, cy = a.y + dy * t;
          if (Math.hypot(px - cx, py - cy) < pad) return true;
        }
      }
      return false;
    };

    const tooCloseToPlace = (px, py, pad) => {
      for (const b of buildingsList) {
        if (b && Math.hypot(px - b.x, py - b.y) < pad) return true;
      }
      for (const it of instList || []) {
        if (Math.hypot(px - it.x, py - it.y) < pad + 20) return true;
      }
      for (const r of routesList || []) {
        for (const s of r.stops || []) {
          if (Math.hypot(px - s.x, py - s.y) < pad + 70) return true;
        }
      }
      return false;
    };

    const treeKeys = season === 2
      ? ['BirchTree_Autumn_2', 'CommonTree_1', 'BirchTree_1', 'PineTree_1', 'CommonTree_2']
      : ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'BirchTree_1', 'PineTree_1', 'BirchTree_Autumn_2'];

    // 在宏大单一浮空主岛上生成 24 个自然森林团簇（共 ~220 棵高颜值立体树/灌木/岩石，丝滑 60FPS）
    const clusters = [];
    for (let c = 0; c < 24; c++) {
      const ang = (c / 24) * Math.PI * 2 + hash01(c * 17 + 3) * 0.4;
      const rad = 750 + hash01(c * 31 + 7) * 2350;
      clusters.push([mainIsland.x + Math.cos(ang) * rad, mainIsland.y + Math.sin(ang) * rad * 0.78]);
    }

    const placed = [];
    let attempts = 0;
    const targetCount = 220;
    const lk = mainIsland.lake;
    while (placed.length < targetCount && attempts < 1400) {
      attempts++;
      const s0 = attempts * 37 + 19;
      const cl = clusters[attempts % clusters.length];
      const rOff = (hash01(s0 + 1) ** 0.72) * 420;
      const aOff = hash01(s0 + 2) * Math.PI * 2;
      const px = cl[0] + Math.cos(aOff) * rOff;
      const py = cl[1] + Math.sin(aOff) * rOff;

      if (!islandAt(px, py)) continue;
      if (!islandAt(px + 65, py) || !islandAt(px - 65, py) || !islandAt(px, py + 65) || !islandAt(px, py - 65)) continue;
      // 避开主湖泊与东南溪流
      if (Math.hypot((px - lk.x) / (lk.rx + 90), (py - lk.y) / (lk.ry + 90)) < 1) continue;
      if (px > 1050 && py > 1100 && Math.abs((py - 1220) - (px - 1120) * 0.44) < 160) continue;
      if (tooCloseToRoad(px, py, 72)) continue;
      if (tooCloseToPlace(px, py, 98)) continue;
      if (placed.some(q => Math.hypot(q[0] - px, q[1] - py) < 62)) continue;

      placed.push([px, py]);
      const rType = hash01(s0 + 3);
      const yaw = hash01(s0 + 4) * Math.PI * 2;
      if (rType < 0.72) {
        const tk = treeKeys[Math.floor(hash01(s0 + 5) * treeKeys.length)];
        const sc = 50 + hash01(s0 + 6) * 38;
        pushItem(tk, { x: px, y: py, z: 0, yaw, sx: sc, sy: sc, sz: sc * (0.95 + hash01(s0 + 7) * 0.25) }, true);
      } else if (rType < 0.88) {
        const bk = hash01(s0 + 8) < 0.6 ? 'Bush_1' : 'BushBerries_1';
        const sc = 26 + hash01(s0 + 9) * 18;
        pushItem(bk, { x: px, y: py, z: 0, yaw, sx: sc, sy: sc, sz: sc }, false);
      } else {
        const rk = hash01(s0 + 10) < 0.5 ? 'Rock_1' : 'Rock_3';
        const sc = 28 + hash01(s0 + 11) * 28;
        pushItem(rk, { x: px, y: py, z: -2, yaw, sx: sc, sy: sc, sz: sc * 0.78 }, false);
      }
    }

    clearGroup(natureGroup);
    for (const [m, cast] of [[shadowMap, true], [noShadowMap, false]]) {
      for (const [key, list] of m.entries()) {
        if (!list.length) continue;
        const parts = templates.get(key);
        if (!parts || !parts.length) continue;
        for (const part of parts) {
          const inst = new THREE.InstancedMesh(part.geo, part.mat, list.length);
          inst.castShadow = cast;
          inst.receiveShadow = true;
          inst.frustumCulled = false;
          for (let i = 0; i < list.length; i++) {
            const item = list[i];
            _dummy.position.set(item.x, -item.y, item.z || 0);
            _dummy.rotation.set(0, 0, -(item.yaw || 0));
            _dummy.scale.set(item.sx, item.sy, item.sz);
            _dummy.updateMatrix();
            inst.setMatrixAt(i, _dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          natureGroup.add(inst);
        }
      }
    }
    return true;
  }

  function syncVehicles(carList) {
    if (!ready) return false;
    const counters = new Map();
    for (const k of CAR_KEYS) counters.set(k, 0);

    for (const c of carList || []) {
      const key = vehiclePools.has(c.key) ? c.key : 'car_sedan';
      const pool = vehiclePools.get(key);
      if (!pool) continue;
      const idx = counters.get(key);
      if (idx >= pool.max) continue;
      const sc = c.scale || 30;
      _dummy.position.set(c.x, -c.y, c.z || 0.3);
      // KayKit 车头朝向 +Z/-Z 经 rotateX(PI/2) 后对齐行驶航向 yaw
      _dummy.rotation.set(0, 0, -(c.yaw || 0) + Math.PI / 2);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      for (const m of pool.meshes) m.setMatrixAt(idx, _dummy.matrix);
      counters.set(key, idx + 1);
    }

    for (const [key, pool] of vehiclePools.entries()) {
      const count = counters.get(key) || 0;
      for (const m of pool.meshes) {
        m.count = count;
        if (count > 0) m.instanceMatrix.needsUpdate = true;
      }
    }
    return true;
  }

  return {
    isReady: () => ready,
    syncBuildings,
    syncNature,
    syncVehicles,
  };
}
