// ============================================================================
// 拾光城 · 高精 3D 人物 / 载具 / 宠物资产与动作模块（three_actors.mjs）
// ----------------------------------------------------------------------------
// 设计目标：
//   1) 人物：分层高精（鞋 / 腿 / 躯干 / 肩臂 / 手 / 颈 / 头 / 五官 / 24 种发型 /
//      职业配饰 / 眼镜围巾耳环项链 / 老人拐杖 / 儿童比例 / 婴儿车+婴儿）。
//   2) 动作：直接读取后端的 p.action / p.activity / p.journey 状态，覆盖行走奔跑、
//      骑车、坐姿、钓鱼（竿+线+浮漂）、伐木采石施工、急救晕厥、约会聊天、祈祷跪拜
//      鞠躬献花、哭、秋千、蹦跳、踢球、伸展、跳舞唱歌拍手、阅读书写工作、打伞……
//   3) 性能：角色所有刚性部件都用「顶点色合并」成 1 个 Mesh，全城共用 1 个
//      MeshStandardMaterial（PAINT_MAT），普通成人约 14 个 draw call，远少于逐件建模。
//      180 人同屏时几何顶点数也只有十几万级。
//   4) 约束：模块顶层不访问 document / window；只有 THREE 与 resident.lookFrame 两个 import。
//      渲染器负责 group.position / group.rotation.y 的移动与转向，本模块只管姿态。
// ----------------------------------------------------------------------------
// 坐标约定：原点在脚底，面朝 local +z，+y 向上；成人身高约 46（约 40~46）。
// 关节符号：人物面朝 +z 时，四肢（自然下垂）rotation.x 为负 = 向前摆，为正 = 向后摆；
//           右臂(+x) rotation.z 为正 = 向外抬，左臂(-x) rotation.z 为负 = 向外抬；
//           躯干 / 头部（朝上）rotation.x 为正 = 向前俯 / 点头。
// ============================================================================

import * as THREE from './vendor/three/three.module.js';
import { lookFrame } from './resident.mjs';

const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

// ---------------------------------------------------------------------------
// 小工具：确定性随机 / 颜色
// ---------------------------------------------------------------------------
function hashSeed(v) {
  let s = typeof v === 'number' ? (v | 0) : 0;
  if (typeof v !== 'number') {
    const str = String(v ?? 'lumima');
    s = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { s ^= str.charCodeAt(i); s = Math.imul(s, 16777619); }
  }
  s = (Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0;
  return s || 1;
}
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const _COLOR_WHITE = new THREE.Color('#ffffff');
const _COLOR_BLACK = new THREE.Color('#000000');
function colorOf(c) { return c instanceof THREE.Color ? c : new THREE.Color(c); }
/** 提亮 / 压暗一个颜色（k>0 向白靠，k<0 向黑靠），用于同色系高光与暗部层次 */
function shade(c, k) {
  const out = colorOf(c).clone();
  if (k >= 0) out.lerp(_COLOR_WHITE, clamp(k, 0, 1));
  else out.lerp(_COLOR_BLACK, clamp(-k, 0, 1));
  return out;
}
function hexOf(c) { return '#' + colorOf(c).getHexString(); }

// ---------------------------------------------------------------------------
// 材质与几何：全城共享。注意：角色/载具/道具的顶点色材质永不改色，
// 只有车灯、警灯、光束、涟漪这类需要逐车/逐帧调 emissive/opacity 的材质才单独 new。
// ---------------------------------------------------------------------------
const PAINT_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.72, metalness: 0.02,
});
const VEHICLE_MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: 0.30, metalness: 0.22,
  clearcoat: 0.85, clearcoatRoughness: 0.16,
});
const PROP_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.78, metalness: 0.02,
});
let _aoTex = null, _aoGeo = null;
function contactShadowMesh(rx = 12, rz = 22, opacity = 0.36) {
  if (!_aoTex && typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const cx = cv.getContext('2d');
    const gr = cx.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, 'rgba(18,24,20,0.85)');
    gr.addColorStop(0.55, 'rgba(18,24,20,0.38)');
    gr.addColorStop(1, 'rgba(18,24,20,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    _aoTex = new THREE.CanvasTexture(cv);
  }
  if (!_aoGeo) { _aoGeo = new THREE.PlaneGeometry(2, 2); _aoGeo.rotateX(-PI / 2); }
  const mat = new THREE.MeshBasicMaterial({ map: _aoTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const m = new THREE.Mesh(_aoGeo, mat);
  m.scale.set(rx, 1, rz); m.position.y = 0.28; m.renderOrder = 1;
  return m;
}

// 通用基础几何缓存（只缓存「单位」件；变换在 applyMatrix4 前 clone，不会污染缓存）
const GEO_BANK = new Map();
function unitGeo(key, make) {
  let g = GEO_BANK.get(key);
  if (!g) { g = make(); GEO_BANK.set(key, g); }
  return g;
}
const UNIT_SPHERE = (seg = 12, rings = 7) => unitGeo(`s${seg}_${rings}`, () => new THREE.SphereGeometry(1, seg, rings));
const UNIT_BOX = () => unitGeo('b', () => new THREE.BoxGeometry(1, 1, 1));
const ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** 组合平移 / 旋转(XYZ 欧拉) / 缩放矩阵 */
function M4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')),
    new THREE.Vector3(sx, sy, sz),
  );
}

// ---------------------------------------------------------------------------
// PaintPart：把一个刚性部件需要的所有几何 + 顶点色合并成 1 个 BufferGeometry。
// 好处：一个人物 14 个左右 Mesh（而不是 40~60 个），180 人同屏也能 60 FPS。
// 同时记录 slot 顶点区间（上衣 / 裤子 / 鞋），运行时 outfit 变化可以重刷顶点色。
// ---------------------------------------------------------------------------
class PaintPart {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.idx = [];
    this.count = 0;
    this.ranges = [];
  }

  _add(geo, color, matrix, slot) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const pos = g.attributes.position, nor = g.attributes.normal;
    if (!nor) g.computeVertexNormals();
    const n = pos.count;
    const c = colorOf(color);
    const start = this.count;
    for (let i = 0; i < n; i++) {
      this.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.col.push(c.r, c.g, c.b);
    }
    const index = g.index;
    if (index) { for (let i = 0; i < index.count; i++) this.idx.push(index.getX(i) + start); }
    else { for (let i = 0; i < n; i++) this.idx.push(start + i); }
    this.count += n;
    if (slot) this.ranges.push({ slot, start, end: this.count });
    g.dispose();
    return this;
  }

  /** 椭球体（rx/ry/rz 为半轴） */
  ell(color, x, y, z, rx, ry, rz, o = {}) {
    const g = UNIT_SPHERE(o.seg ?? 12, o.rings ?? 7);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, rx, ry, rz), o.slot);
  }

  /** 胶囊（圆头圆柱；len 为中间圆柱段长度，总高 = len + 2r，中心在 x,y,z） */
  cap(color, x, y, z, r, len, o = {}) {
    const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), o.capSeg ?? 3, o.seg ?? 9);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, 1, 1, 1), o.slot);
  }

  /** 半球壳（发盖、头盔、伞面等）：thetaLen 为极角占比（0.5 = 半球） */
  dome(color, x, y, z, rx, ry, rz, thetaLen = 0.5, o = {}) {
    const key = `d${Math.round(thetaLen * 100)}_${o.seg ?? 12}_${o.rings ?? 6}`;
    const g = unitGeo(key, () => new THREE.SphereGeometry(1, o.seg ?? 12, o.rings ?? 6, 0, TAU, 0, PI * thetaLen));
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, rx, ry, rz), o.slot);
  }

  box(color, x, y, z, w, h, d, o = {}) {
    const g = UNIT_BOX();
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, w, h, d), o.slot);
  }

  /** 车顶/座舱梯形棱柱：底宽大、顶宽小，可带前后偏移，生成真实倾斜的 A/C 柱与平直车顶面。 */
  prism(color, x, y, z, w, h, d, topW = w, topD = d, o = {}) {
    const k = [w, h, d, topW, topD, o.topShift || 0].map(v => Math.round(v * 100) / 100).join('_');
    const g = unitGeo('pr_' + k, () => {
      const bx = w / 2, tX = topW / 2, bz = d / 2, tz = topD / 2, hy = h / 2, sh = o.topShift || 0;
      const p = [
        -bx, -hy, -bz,  bx, -hy, -bz,  bx, -hy, bz,  -bx, -hy, bz,
        -tX,  hy, sh - tz,  tX,  hy, sh - tz,  tX,  hy, sh + tz,  -tX,  hy, sh + tz,
      ];
      const idx = [
        0, 1, 2, 0, 2, 3,       // 底面
        4, 7, 6, 4, 6, 5,       // 顶面
        3, 2, 6, 3, 6, 7,       // 车头斜面 +z
        1, 0, 4, 1, 4, 5,       // 车尾斜面 -z
        0, 3, 7, 0, 7, 4,       // 左侧 -x
        2, 1, 5, 2, 5, 6,       // 右侧 +x
      ];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geo.setIndex(idx);
      // 每个面独立顶点，保持车顶/Pillar 折线清晰，不产生跨面的怪异圆滑高光。
      const flat = geo.toNonIndexed();
      flat.computeVertexNormals();
      geo.dispose();
      return flat;
    });
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, 1, 1, 1), o.slot);
  }

  /** 竖直圆柱（中心在 x,y,z；rt 顶半径 rb 底半径） */
  cyl(color, x, y, z, rt, rb, h, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 8, 1, !!o.open);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.sx ?? 1, 1, o.sz ?? 1), o.slot);
  }

  /** 任意两点间的圆台 / 细管（自行车架、鱼竿、拐杖、四肢均可） */
  tube(color, a, b, r1, r2 = r1, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return this;
    const g = new THREE.CylinderGeometry(r2, r1, len, o.seg ?? 8, 1, !!o.open);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(dx / len, dy / len, dz / len));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, ONE,
    );
    return this._add(g, color, m, o.slot);
  }

  cone(color, x, y, z, r, h, o = {}) {
    const g = new THREE.ConeGeometry(r, h, o.seg ?? 8, 1, !!o.open);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, 1, 1, 1), o.slot);
  }

  /** 圆环 / 圆弧（默认躺在 XY 平面，绕 Z 轴；rx=PI/2 后水平放置） */
  torus(color, x, y, z, R, tube, o = {}) {
    const key = `t${R}_${tube}_${o.radial ?? 5}_${o.tubular ?? 10}_${(o.arc ?? TAU).toFixed(2)}`;
    const g = unitGeo(key, () => new THREE.TorusGeometry(R, tube, o.radial ?? 5, o.tubular ?? 10, o.arc ?? TAU));
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, 1, 1, 1), o.slot);
  }

  /** 车削体：pts = [[半径, y], ...] 从下到上；sx/sz 可压扁成椭圆截面（躯干、裙摆、围裙） */
  lathe(color, pts, x = 0, y = 0, z = 0, o = {}) {
    const vec = pts.map(([r, py]) => new THREE.Vector2(Math.max(0.001, r), py));
    const g = new THREE.LatheGeometry(vec, o.seg ?? 12);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.sx ?? 1, 1, o.sz ?? 1), o.slot);
  }

  /** 取一段圆柱弧面（围裙 / 白大褂前襟）：围绕 +z 方向的一段圆筒 */
  arc(color, x, y, z, rt, rb, h, arcLen, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 12, 1, true, -arcLen / 2, arcLen);
    return this._add(g, color, M4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.sx ?? 1, 1, o.sz ?? 0.7), o.slot);
  }

  mesh(material = PAINT_MAT, o = {}) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = o.shadow !== false;
    mesh.receiveShadow = !!o.receive;
    if (this.ranges.length) mesh.userData.ranges = this.ranges;
    return mesh;
  }
}

// ---------------------------------------------------------------------------
// 可复用的简单材质（仅用于「从不改色」的道具 / 灯光外壳）
// ---------------------------------------------------------------------------
const SOLID_MATS = new Map();
function solid(color, o = {}) {
  const key = `${colorOf(color).getHexString()}|${o.rough ?? 0.7}|${o.metal ?? 0}|${o.emissive ?? ''}|${o.ei ?? 0}`;
  let m = SOLID_MATS.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: colorOf(color), roughness: o.rough ?? 0.7, metalness: o.metal ?? 0,
      emissive: o.emissive != null ? colorOf(o.emissive) : 0x000000, emissiveIntensity: o.ei ?? 0,
    });
    SOLID_MATS.set(key, m);
  }
  return m;
}

const UNIT_CYL_GEO = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);

// 夜间车灯光束贴图（首次调用时生成，顶层绝不碰 document）
let _beamTex;
function getBeamTexture() {
  if (_beamTex !== undefined) return _beamTex;
  _beamTex = null;
  try {
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 128;
      const ctx = cv.getContext('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, 'rgba(255,242,186,0.62)');
        g.addColorStop(0.55, 'rgba(255,238,170,0.24)');
        g.addColorStop(1, 'rgba(255,236,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(25, 0); ctx.lineTo(39, 0); ctx.lineTo(63, 128); ctx.lineTo(1, 128);
        ctx.closePath(); ctx.fill();
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        _beamTex = tex;
      }
    }
  } catch { _beamTex = null; }
  return _beamTex;
}

// ============================================================================
// 一、人物外观：服装风格解析
// ============================================================================
function uniformTop(job) {
  const j = String(job || '');
  if (/消防|救火/.test(j)) return '#c8452f';
  if (/警|民警|交警|公安|狱警/.test(j)) return '#244266';
  if (/医|护士|大夫|药剂/.test(j)) return '#fff9ec';
  if (/厨|烘焙|面点|营养师/.test(j)) return '#eee6ce';
  if (/学生/.test(j)) return '#38558f';
  if (/教师|老师|教授|教练/.test(j)) return '#976052';
  return '#546e79';
}

/** 与 resident.outfit 保持一致的穿着类型推断（仅在调用方没有传 wear 时使用） */
function resolveWear(p) {
  const provided = typeof p.wear === 'string' && p.wear ? p.wear : '';
  if (provided) return provided;
  const a = String(p.action || '');
  if (/睡觉|午睡/.test(a)) return '睡衣';
  if (p.activity?.type === 'fish' || /钓鱼/.test(a)) return '钓鱼马甲';
  if (/工作中|出警|上课|值班|巡逻|灭火|执勤/.test(a)) return '制服';
  return '便装';
}

/** 由 wear + look.top 计算上衣主色；下雨天居民已打伞，保留各自丰富衣着（不再全城清一色黄雨衣！） */
function resolveTopColor(p, wear) {
  const raw = /^#[0-9a-f]{6}$/i.test(p.look?.top ?? '') ? p.look.top : '#4c7780';
  switch (wear) {
    case '制服': return uniformTop(p.job);
    case '睡衣': return '#b0c8d6';
    case '钓鱼马甲': return '#79804e';
    case '雨衣': {
      // 仅极少数儿童穿多样淡彩防雨风衣，绝大多数人打伞并保持各自真实丰富衣着
      if ((p.age ?? 25) < 12) {
        const kidsRain = ['#7bc4b2', '#82b6e0', '#f0a6b8', '#e6c56c', '#9ea8d8'];
        return kidsRain[(p.id || 0) % kidsRain.length];
      }
      return raw;
    }
    case '素服': return '#384048';
    default: return raw;
  }
}

// 人物骨架尺寸（成人基准，单位 = 世界单位；组内整体按 ageFrame.size 缩放）
const HIP_Y = 20.2;        // 髋关节高度
const THIGH = 9.3;         // 大腿长（髋 → 膝）
const SHIN = 9.1;          // 小腿长（膝 → 踝）
const TORSO_H = 12.6;      // 髋 → 肩顶
const NECK_Y = 14.2;       // 头组枢轴（颈根）在躯干局部的高度
const SHOULDER_Y = 11.25;  // 肩关节在躯干局部的高度
const UPPER_ARM = 6.1;
const FOREARM = 5.5;
const HEAD_CY = 5.3;       // 头部中心在头组局部的高度

// 躯干车削轮廓：[半径, 高度]（从下到上；再乘 sx / tz 压成椭圆截面）
const TORSO_PROFILE = [
  [0.35, -1.05], [2.2, -0.95], [3.9, -0.55], [4.55, 0.35], [4.42, 1.8], [4.08, 3.3],
  [4.22, 4.8], [4.62, 6.4], [5.02, 8.3], [5.3, 10.2], [5.2, 11.45], [4.35, 12.4],
  [2.7, 12.82], [1.45, 12.88],
];
function profileRadius(pts, y) {
  if (y <= pts[0][1]) return pts[0][1] === pts[1][1] ? pts[0][0] : pts[0][0];
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i][1]) {
      const t = (y - pts[i - 1][1]) / Math.max(1e-6, pts[i][1] - pts[i - 1][1]);
      return lerp(pts[i - 1][0], pts[i][0], t);
    }
  }
  return pts[pts.length - 1][0];
}

// 道具/配件颜色小调色板
const SCARF_COLS = ['#e5d7bb', '#d3695c', '#6d8db0', '#d9a15b', '#9d8bc4', '#7ba58d'];
const TIE_COLS = ['#26364d', '#7a2c2c', '#3f5c48', '#5a3d63', '#4c4a46'];
const BAG_COLS = ['#e2764f', '#3f76c4', '#d96588', '#3f9c8a', '#e5a63c'];
const UMBRELLA_COLS = ['#e2574c', '#f2c94c', '#4a9bd6', '#4caf8a', '#8f6bd3', '#e884a8', '#f3ede0', '#e98a4a'];
const APRON_COLS = ['#f2eadb', '#d9a066', '#7c9db4', '#c86f62', '#d9c08a'];
const HAIR_TIE_COLS = ['#e9b24c', '#e8798a', '#6fb0d9', '#7bc49a'];

// ============================================================================
// 二、人物构建：createPerson3D(p)
// ============================================================================
export function createPerson3D(p) {
  p = p && typeof p === 'object' ? p : {};
  const lf = lookFrame(p);
  if (lf.age < 3) return buildStroller(p, lf);

  const group = new THREE.Group();
  group.name = 'person';
  const seed = hashSeed(p.id ?? p.name ?? 7);
  const rng = makeRng(seed);
  const female = p.sex === '女';
  const job = String(p.job || '');
  const hasWear = typeof p.wear === 'string' && !!p.wear;
  const wear = resolveWear(p);
  const top = resolveTopColor(p, wear);
  const pants = lf.pants;
  const shoes = lf.shoes;
  const skin = lf.skin;
  const hair = lf.hair;
  const age = lf.age;
  const elder = lf.elder;
  const child = lf.child;
  const isElder = age >= 65;
  const size = clamp(lf.size, 0.5, 1.04);
  const sx = (1 + (lf.width - 1) * 0.45) * (female ? 0.94 : 1.03);
  const tz = 0.7 * (female ? 0.96 : 1.0);
  const hipHalf = 2.85 * (0.92 + 0.08 * lf.width) * (female ? 0.97 : 1.02);
  const shoulderX = 5.7 * sx;

  // 职业 / 穿着标记（综合年龄、性别、职业、季节与性格显著提升外观多样性）
  const jobActive = wear === '制服' || (!hasWear && /警|消防|医生|护士|厨师|学生|教师/.test(job));
  const police = jobActive && /警|民警|交警|公安|狱警/.test(job);
  const fire = jobActive && /消防|救火/.test(job);
  const medical = jobActive && /医|护士|大夫|药剂/.test(job);
  const chef = jobActive && /厨|烘焙|面点|营养/.test(job);
  const student = /学生/.test(job) || (age >= 6 && age < 14);
  const teacher = jobActive && /教师|老师|教授/.test(job);
  const whiteCoat = medical;
  const skirtMode = female && !police && !fire && !medical && !chef && (lf.accessory === 5 || (age >= 4 && age < 58 && seed % 5 < 2));
  const shortSleeve = !['制服', '睡衣', '雨衣', '冬装', '外套', '素服', '钓鱼马甲'].includes(wear) && (age < 35 ? seed % 3 === 0 : seed % 5 === 0);
  const apronMode = chef || (wear === '便装' && !jobActive && seed % 9 === 0 && !childLikeAge(age));
  const tieMode = !apronMode && (police || teacher || (jobActive && /银行|职员|专员|经理|老板|律师|法官|审批|监察|调酒|店长|前台|销售/.test(job)))
    || (!apronMode && wear === '便装' && age >= 22 && age < 62 && seed % 4 === 1);
  const openJacket = !whiteCoat && !police && !fire && (wear === '外套' || wear === '冬装' || (wear === '便装' && age >= 18 && seed % 3 === 0));
  const scarfAcc = lf.accessory === 4 || wear === '冬装' || (isElder && seed % 2 === 0);
  const glasses = lf.accessory === 1 || (isElder && seed % 3 !== 0) || (teacher && seed % 2 === 0) ? 'thin'
    : (lf.accessory === 7 || (age >= 18 && age < 42 && seed % 11 === 0)) ? 'sun' : null;
  const necklace = lf.accessory === 9 || (female && age >= 20 && seed % 6 === 0);
  const earrings = (lf.accessory === 8 || (female && age >= 18 && seed % 4 === 0));
  const satchel = lf.accessory === 3 || (jobActive && /邮|快递|派送|旅/.test(job)) || (age >= 16 && age < 45 && seed % 7 === 0);
  const sunhat = lf.accessory === 6 || (jobActive && /农|园丁|环卫|渔/.test(job)) || (isElder && !female && seed % 5 === 0);
  const hairClip = lf.accessory === 2 || (female && age < 26 && seed % 3 === 1);
  const tieCol = police ? '#1c2f46' : TIE_COLS[seed % TIE_COLS.length];
  const beltCol = police ? '#1d222b' : shade(pants, -0.32);
  const scarfCol = SCARF_COLS[seed % SCARF_COLS.length];
  const apronCol = chef ? '#f2eadb' : APRON_COLS[seed % APRON_COLS.length];
  const bagCol = BAG_COLS[seed % BAG_COLS.length];
  const sockCol = '#f4efe2';
  const legSlot = skirtMode ? 'skin' : 'pants';
  const legColor = skirtMode ? skin : pants;
  const shoeSole = shade(shoes, -0.35);

  // 大小两层容器：bodyWrap 负责按年龄等比缩放；rig 负责弹跳 / 下蹲 / 躺倒等整体位移
  const bodyWrap = new THREE.Group();
  bodyWrap.name = 'bodyWrap';
  bodyWrap.scale.setScalar(size);
  group.add(bodyWrap);
  const rig = new THREE.Group();
  rig.name = 'rig';
  bodyWrap.add(rig);

  const paintables = [];
  const prop0 = new PaintPart();
  const addPaintable = (mesh) => { if (mesh.userData.ranges) paintables.push(mesh); return mesh; };

  // ---------- 双腿（独立鞋 + 大腿 / 小腿 + 膝、踝的圆润过渡） ----------
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * hipHalf, HIP_Y, 0);
    hip.name = side < 0 ? 'legL' : 'legR';
    rig.add(hip);

    // 大腿（枢轴在髋关节，向下延伸 THIGH）
    const tb = new PaintPart();
    tb.ell(legColor, 0, -0.05, 0, 2.66, 2.62, 2.66, { seg: 12, rings: 8, slot: legSlot });
    tb.cyl(legColor, 0, -THIGH / 2 + 0.15, 0, 2.44, 2.0, THIGH - 0.25, { seg: 12, slot: legSlot });
    const thighMesh = tb.mesh(PAINT_MAT);
    hip.add(addPaintable(thighMesh));

    // 膝 → 小腿 + 袜 + 鞋（整只鞋合并进小腿，随膝盖旋转，跑步摆腿自然）
    const knee = new THREE.Group();
    knee.position.set(0, -THIGH, 0);
    knee.name = side < 0 ? 'kneeL' : 'kneeR';
    hip.add(knee);
    const sb = new PaintPart();
    sb.ell(legColor, 0, 0.02, 0, 2.24, 2.12, 2.24, { seg: 12, rings: 7, slot: legSlot });
    sb.cyl(legColor, 0, -(SHIN - 0.35) / 2, 0, 1.86, 1.74, SHIN - 0.35, { seg: 12, slot: legSlot });
    if (skirtMode) {
      // 白袜 + 袜口
      sb.cyl(sockCol, 0, -SHIN + 1.55, 0, 1.86, 1.78, 2.1, { seg: 12 });
      sb.cyl(shade(sockCol, -0.08), 0, -SHIN + 2.62, 0, 1.95, 1.95, 0.42, { seg: 12 });
    } else {
      sb.cyl(shade(pants, -0.06), 0, -SHIN + 1.05, 0, 1.88, 1.82, 0.72, { seg: 12, slot: 'pants' });
    }
    // 鞋：脚跟 + 鞋面 + 鞋头 + 加厚鞋底（底面严格落在 y = 0）
    const footY = -SHIN; // 踝关节局部 y = -9.1（世界 1.8）
    sb.ell(shoes, 0, footY - 0.68, 0.95, 2.12, 1.22, 3.2, { seg: 12, rings: 6, slot: 'shoes' });
    sb.ell(shoes, 0, footY - 0.92, 2.82, 2.0, 1.0, 1.75, { seg: 12, rings: 6, slot: 'shoes' });
    sb.ell(shade(shoes, -0.12), 0, footY - 0.55, -1.05, 1.92, 1.22, 1.45, { seg: 12, rings: 5, slot: 'shoes' });
    sb.ell(shade(shoes, 0.16), 0, footY - 0.45, 2.3, 1.72, 0.62, 1.5, { seg: 12, rings: 5, slot: 'shoes' });
    sb.box(shoeSole, 0, -10.56, 1.05, 4.16, 0.68, 6.62, { slot: 'shoes' });
    sb.box(shade(shoeSole, 0.12), 0, -10.2, 1.05, 4.2, 0.18, 6.68, { slot: 'shoes' });
    if (seed % 4 === 0) {
      // 魔术贴鞋带
      sb.box(shade(shoes, 0.35), 0, footY - 0.34, 2.25, 2.5, 0.22, 0.48, { slot: 'shoes' });
    }
    const shinMesh = sb.mesh(PAINT_MAT);
    knee.add(addPaintable(shinMesh));
    return { hip, knee, thighMesh, shinMesh, side };
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // ---------- 躯干（车削体 + 领口 + 外套 / 白大褂 / 制服 / 围裙 / 领带 / 书包……） ----------
  const torso = new THREE.Group();
  torso.position.set(0, HIP_Y, 0);
  torso.name = 'torso';
  rig.add(torso);

  const torsoR = (y) => profileRadius(TORSO_PROFILE, y);
  const frontZ = (y) => torsoR(y) * tz + 0.12;
  const b = new PaintPart();

  // 裤子包住胯部（车削体，和上衣下摆衔接成一条干净弧线；裙装时也保留安全裤底）
  b.lathe(skirtMode ? shade(pants, -0.1) : pants,
    [[0.45, -3.2], [2.6, -3.05], [3.85, -2.45], [4.3, -1.45], [4.45, -0.4], [4.35, 0.7]],
    0, 0, 0, { sx, sz: tz, seg: 12, slot: 'pants' });

  // 主衣身
  b.lathe(top, TORSO_PROFILE, 0, 0, 0, { sx, sz: tz, seg: 12, slot: 'top' });

  // 脖子（与头组衔接；头组转动时脖子跟随，根部始终埋在衣领里）
  b.cyl(skin, 0, TORSO_H + 0.35, 0.15, 1.86, 2.05, 2.3, { seg: 16, slot: 'skin' });
  b.ell(shade(skin, -0.04), 0, TORSO_H + 0.55, 0.1, 2.1, 0.9, 2.0, { seg: 16, rings: 6 });

  // 领口：V 形露肤 + 一圈衣领
  b.ell(skin, 0, 11.95, frontZ(11.95) - 0.42, 1.45, 1.72, 0.78, { seg: 12, rings: 6, slot: 'skin' });
  b.cyl(shade(top, 0.08), 0, 12.58, 0.12, 2.72, 3.02, 1.02, { seg: 12, sz: 0.84 });
  b.ell(shade(top, 0.14), 0, 12.72, 2.72, 1.0, 0.55, 0.55, { seg: 8, rings: 5 }); // 领口前扣

  // 腰带（儿童不系；围裙 / 白大褂另有细节）
  if (age >= 6) {
    b.cyl(beltCol, 0, 3.34, 0, 4.24 * sx, 4.3 * sx, 0.95, { seg: 12, sz: tz });
    b.box(police ? '#e9c45c' : shade(beltCol, 0.22), 0, 3.34, frontZ(3.4) + 0.1, 1.55, 1.12, 0.42);
    b.box('#3a3229', 0, 3.34, frontZ(3.4) + 0.3, 0.7, 0.62, 0.16);
  }

  // 素色上衣的小纽扣
  if (!tieMode && !apronMode && !openJacket && !whiteCoat && !police && !fire && !chef && wear !== '睡衣') {
    for (let i = 0; i < 3; i++) {
      const y = 8.4 - i * 1.85;
      b.ell(shade(top, 0.3), 0.15, y, frontZ(y) + 0.04, 0.32, 0.32, 0.2, { seg: 7, rings: 4 });
    }
  }

  // 领带
  if (tieMode) {
    b.ell(tieCol, 0, 11.95, frontZ(11.95) + 0.28, 1.02, 0.78, 0.42, { seg: 8, rings: 5 });
    b.box(tieCol, 0, 10.0, frontZ(10.0) + 0.33, 1.1, 2.7, 0.34, { rx: -0.07 });
    b.box(tieCol, 0, 8.0, frontZ(8.0) + 0.28, 1.28, 2.7, 0.34, { rx: -0.08 });
    b.cone(tieCol, 0, 6.52, frontZ(6.5) + 0.2, 0.92, 1.45, { rz: PI, seg: 6 });
    b.ell(shade(tieCol, 0.2), 0, 9.2, frontZ(9.2) + 0.52, 0.22, 0.55, 0.14, { seg: 6, rings: 4 });
  }

  // 敞开的外套 / 冬装：内搭 + 翻领 + 拉链
  if (openJacket) {
    b.ell('#f1e8d5', 0, 9.15, frontZ(9.15) - 0.24, 2.35, 3.5, 0.6, { seg: 10, rings: 6 });
    b.box(shade(top, -0.15), -2.15 * sx, 9.75, frontZ(9.75) - 0.02, 1.95, 4.7, 0.42, { rz: -0.22, rx: -0.05 });
    b.box(shade(top, -0.15), 2.15 * sx, 9.75, frontZ(9.75) - 0.02, 1.95, 4.7, 0.42, { rz: 0.22, rx: -0.05 });
    b.box(shade(top, -0.05), 0, 6.6, frontZ(6.6) + 0.16, 0.28, 6.0, 0.22, { rx: -0.16 });
    if (wear === '冬装') {
      // 羽绒服绗缝线
      b.cyl(shade(top, -0.16), 0, 6.0, 0, torsoR(6.0) * sx + 0.06, torsoR(6.0) * sx + 0.06, 0.26, { seg: 12, sz: tz, open: true });
      b.cyl(shade(top, -0.16), 0, 9.1, 0, torsoR(9.1) * sx + 0.06, torsoR(9.1) * sx + 0.06, 0.26, { seg: 12, sz: tz, open: true });
    }
  }

  // 睡衣：白滚边 + 小扣子
  if (wear === '睡衣') {
    b.box('#f6f1e4', 0.9 * sx, 8.2, frontZ(8.2) + 0.06, 0.34, 8.4, 0.24, { rx: -0.12 });
    for (let i = 0; i < 3; i++) {
      const y = 10.2 - i * 2.4;
      b.ell('#f6f1e4', 0.9 * sx, y, frontZ(y) + 0.2, 0.36, 0.36, 0.2, { seg: 7, rings: 4 });
    }
  }

  // 雨衣：连帽 + 门襟 + 下摆
  if (wear === '雨衣') {
    b.ell(shade(top, -0.12), 0, 11.9, -2.5, 3.4, 2.0, 2.5, { seg: 10, rings: 6 });
    b.box(shade(top, 0.35), 0, 7.4, frontZ(7.4) + 0.16, 0.5, 10.6, 0.22, { rx: -0.12 });
    for (let i = 0; i < 3; i++) b.ell('#f3ead0', 0, 10.0 - i * 2.6, frontZ(10.0 - i * 2.6) + 0.28, 0.42, 0.42, 0.22, { seg: 7, rings: 4 });
    b.lathe(shade(top, -0.06), [[6.1, -4.6], [5.6, -2.4], [4.9, 0.6], [4.45, 1.6]], 0, 0, 0, { sx, sz: tz, seg: 12, slot: 'top' });
  }

  // 钓鱼马甲：多口袋
  if (wear === '钓鱼马甲') {
    b.box(shade(top, -0.16), -2.4 * sx, 8.0, frontZ(8.0) + 0.05, 2.5, 5.2, 0.52, { rx: -0.08 });
    b.box(shade(top, -0.16), 2.4 * sx, 8.0, frontZ(8.0) + 0.05, 2.5, 5.2, 0.52, { rx: -0.08 });
    for (const s of [-1, 1]) {
      b.box(shade(top, -0.28), s * 2.4 * sx, 7.3, frontZ(7.5) + 0.36, 1.85, 1.6, 0.3);
      b.box(shade(top, -0.28), s * 2.4 * sx, 5.25, frontZ(5.3) + 0.36, 1.85, 1.4, 0.3);
      b.ell('#e9c45c', s * 2.4 * sx, 8.55, frontZ(8.6) + 0.4, 0.28, 0.28, 0.18, { seg: 6, rings: 4 });
    }
  }

  // 白大褂（医生 / 护士）：长衣摆 + 翻领 + 双排扣 + 听诊器
  if (whiteCoat) {
    b.lathe(top, [[5.25, -7.45], [6.65, -7.25], [6.6, -7.0], [6.3, -4.6], [5.7, -1.6], [5.2, 1.0], [4.95, 2.8]], 0, 0, 0, { sx, sz: tz, seg: 12, slot: 'top' });
    b.box(shade(top, -0.16), -1.9 * sx, 10.0, frontZ(10.0) + 0.14, 1.55, 3.7, 0.4, { rz: -0.25, rx: -0.04 });
    b.box(shade(top, -0.16), 1.9 * sx, 10.0, frontZ(10.0) + 0.14, 1.55, 3.7, 0.4, { rz: 0.25, rx: -0.04 });
    b.box(shade(top, -0.1), 0, -2.6, 4.0 * sx * 0.94, 0.34, 9.2, 0.3, { rx: -0.06 });
    for (let i = 0; i < 4; i++) {
      const y = 8.4 - i * 1.85;
      b.ell('#9aa6b2', 1.62 * sx, y, frontZ(y) + 0.18, 0.34, 0.34, 0.2, { seg: 7, rings: 4 });
    }
    // 听诊器：两侧胶管 + 胸前听诊头
    b.tube('#2c3a46', [-2.15 * sx, 12.3, 2.55], [-2.1 * sx, 9.2, 3.5], 0.2, 0.2, { seg: 6 });
    b.tube('#2c3a46', [-2.1 * sx, 9.2, 3.5], [0.55, 7.85, 3.72], 0.2, 0.2, { seg: 6 });
    b.tube('#2c3a46', [2.15 * sx, 12.3, 2.55], [2.1 * sx, 9.2, 3.5], 0.2, 0.2, { seg: 6 });
    b.tube('#2c3a46', [2.1 * sx, 9.2, 3.5], [0.55, 8.15, 3.72], 0.2, 0.2, { seg: 6 });
    b.cyl('#cfd6dc', 0.55, 7.75, 3.82, 0.86, 0.86, 0.34, { rx: PI / 2, seg: 10 });
    b.cyl('#8d99a5', 0.55, 7.75, 4.0, 0.42, 0.42, 0.16, { rx: PI / 2, seg: 8 });
    b.ell('#cfd6dc', -2.2 * sx, 12.35, 2.62, 0.34, 0.34, 0.34, { seg: 6, rings: 4 });
    b.ell('#cfd6dc', 2.2 * sx, 12.35, 2.62, 0.34, 0.34, 0.34, { seg: 6, rings: 4 });
  }

  // 警服：肩章 + 胸徽 + 腰带扣 + 对讲机
  if (police) {
    for (const s of [-1, 1]) {
      b.box('#1c3350', s * 4.75 * sx, 12.28, 0.0, 2.65, 0.48, 1.7);
      b.box('#e9c45c', s * 4.75 * sx, 12.53, 0.0, 1.95, 0.16, 1.1);
      b.ell('#e9c45c', s * 4.75 * sx, 12.62, 0.0, 0.34, 0.2, 0.34, { seg: 7, rings: 4 });
    }
    b.ell('#e9c45c', -2.35 * sx, 9.7, frontZ(9.7) + 0.16, 0.74, 0.88, 0.32, { seg: 9, rings: 5 });
    b.ell('#b98a35', -2.35 * sx, 9.7, frontZ(9.7) + 0.42, 0.44, 0.5, 0.16, { seg: 8, rings: 4 });
    for (let i = 0; i < 3; i++) {
      const y = 10.4 - i * 1.8;
      b.ell('#d8dde3', 0, y, frontZ(y) + 0.26, 0.32, 0.32, 0.2, { seg: 7, rings: 4 });
    }
    // 对讲机
    b.box('#222a33', 3.25 * sx, 10.55, frontZ(10.5) + 0.16, 1.05, 1.7, 0.62);
    b.cyl('#222a33', 3.5 * sx, 11.75, frontZ(10.5) + 0.16, 0.16, 0.16, 1.9, { seg: 5 });
    b.box('#e9c45c', 3.25 * sx, 10.9, frontZ(10.5) + 0.5, 0.55, 0.28, 0.12);
  }

  // 消防服：荧光反光条 + 胸前搭扣
  if (fire) {
    b.cyl('#f2e35c', 0, 5.7, 0, torsoR(5.7) * sx * 1.035, torsoR(5.7) * sx * 1.04, 1.0, { seg: 12, sz: tz, open: true });
    b.cyl('#e9e4d4', 0, 5.7, 0, torsoR(5.7) * sx * 1.05, torsoR(5.7) * sx * 1.055, 0.3, { seg: 12, sz: tz, open: true });
    b.cyl('#f2e35c', 0, 8.8, 0, torsoR(8.8) * sx * 1.035, torsoR(8.8) * sx * 1.04, 0.95, { seg: 12, sz: tz, open: true });
    b.box('#e9e4d4', 0, 10.8, frontZ(10.8) + 0.1, 0.5, 2.5, 0.24, { rx: -0.08 });
    b.ell('#2e3c48', 0, 11.9, frontZ(11.9) + 0.16, 1.0, 0.9, 0.35, { seg: 8, rings: 5 });
  }

  // 厨师：双排扣 + 红领巾 + 围裙
  if (chef) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = 9.9 - i * 1.7;
        b.ell('#6c5a4a', s * 1.55 * sx, y, frontZ(y) + 0.2, 0.32, 0.32, 0.2, { seg: 7, rings: 4 });
      }
    }
    b.ell('#c84b42', 0, 12.25, 3.05, 2.45, 1.0, 1.25, { seg: 10, rings: 6 });
    b.cone('#c84b42', 0.8, 10.6, frontZ(10.6) + 0.22, 1.15, 2.6, { rz: PI, seg: 6 });
  }
  if (apronMode) {
    b.arc(apronCol, 0, 2.35, 0, 5.22 * sx, 6.35 * sx, 13.4, 2.05, { seg: 12, sz: tz * 1.02 });
    b.box(apronCol, 0, 11.1, frontZ(11.1) - 0.08, 1.7, 3.3, 0.42, { rx: -0.12 });
    b.box(shade(apronCol, -0.1), 0, 1.55, 5.92 * sx * tz + 0.22, 2.7, 2.05, 0.36, { rx: -0.05 });
    b.box(shade(apronCol, 0.1), 0, 2.3, 5.9 * sx * tz + 0.38, 2.3, 0.26, 0.16);
    // 围裙腰带在背后打个结
    b.ell(shade(apronCol, -0.08), 0, 3.6, -3.0 * sx * tz, 1.15, 0.85, 0.65, { seg: 8, rings: 5 });
  }

  // 学生：红领巾 + 书包（小学 / 中学生都会背）
  if (student && age < 14) {
    b.ell('#cc4d42', 0, 11.85, frontZ(11.85) + 0.12, 2.3, 0.9, 1.9, { seg: 10, rings: 6 });
    b.ell('#cc4d42', 0.4, 11.35, frontZ(11.4) + 0.5, 0.72, 0.62, 0.48, { seg: 7, rings: 5 });
    b.cone('#cc4d42', 0.85, 9.8, frontZ(9.8) + 0.3, 1.25, 3.2, { rz: PI, rx: -0.06, seg: 6 });
  }
  if (student) {
    // 书包背在身后：主袋 + 前袋 + 提手 + 拉链 + 双肩带
    b.ell(bagCol, 0, 8.2, -5.25, 3.9, 4.7, 2.5, { seg: 12, rings: 7 });
    b.box(bagCol, 0, 8.0, -5.6, 6.2, 7.0, 2.8);
    b.ell(shade(bagCol, -0.12), 0, 6.55, -7.25, 2.45, 2.0, 0.95, { seg: 10, rings: 6 });
    b.box(shade(bagCol, 0.35), 0, 9.55, -7.08, 4.6, 0.26, 0.25);
    b.cyl(shade(bagCol, -0.2), 0, 12.1, -5.5, 1.15, 1.15, 0.36, { rx: PI / 2, seg: 10, open: true });
    for (const s of [-1, 1]) {
      b.box(shade(bagCol, -0.06), s * 2.55 * sx, 9.6, frontZ(9.6) + 0.2, 1.0, 5.2, 0.4, { rx: -0.05 });
      b.ell(shade(bagCol, -0.06), s * 2.55 * sx, 12.05, 0.9, 0.6, 0.95, 2.3, { seg: 8, rings: 5 });
    }
    // 挂个小挂件
    b.ell(HAIR_TIE_COLS[seed % HAIR_TIE_COLS.length], 2.9, 10.3, -6.75, 0.62, 0.62, 0.42, { seg: 8, rings: 5 });
  }

  // 斜挎包（accessory 3 / 邮递、快递、旅行职业）
  if (satchel) {
    const bagC = '#946348';
    b.tube(bagC, [3.5 * sx, 11.7, 2.75], [-4.35 * sx, 3.5, 2.6], 0.34, 0.34, { seg: 6 });
    b.ell(bagC, -5.2 * sx, 2.5, 0.8, 2.1, 2.7, 2.6, { seg: 10, rings: 6 });
    b.box(shade(bagC, -0.12), -5.2 * sx, 3.35, 1.3, 3.4, 1.5, 3.3, { rx: 0.12 });
    b.ell('#e9c45c', -5.2 * sx, 2.9, 3.0, 0.42, 0.5, 0.28, { seg: 7, rings: 4 });
  }

  // 围巾（accessory 4 / 冬装）
  if (scarfAcc) {
    b.ell(scarfCol, 0, 12.62, 0.1, 3.55, 1.45, 3.05, { seg: 12, rings: 7 });
    b.ell(shade(scarfCol, -0.14), 0, 12.62, 0.1, 3.62, 1.0, 3.1, { seg: 12, rings: 6 });
    b.box(scarfCol, 2.15 * sx, 9.1, frontZ(9.1) + 0.5, 1.75, 5.7, 0.6, { rz: 0.08, rx: -0.05 });
    b.box(shade(scarfCol, -0.14), 2.15 * sx, 6.35, frontZ(6.35) + 0.42, 1.85, 0.75, 0.52, { rz: 0.08 });
    b.box(scarfCol, -1.9 * sx, 10.0, frontZ(10.0) + 0.48, 1.6, 4.6, 0.58, { rz: -0.08, rx: -0.06 });
    b.box(shade(scarfCol, -0.14), -1.9 * sx, 7.85, frontZ(7.85) + 0.4, 1.7, 0.7, 0.5, { rz: -0.08 });
  }

  // 项链（accessory 9）
  if (necklace) {
    b.tube('#e3c264', [-1.6 * sx, 12.25, 2.75], [0, 9.95, frontZ(9.95) + 0.3], 0.17, 0.17, { seg: 5 });
    b.tube('#e3c264', [1.6 * sx, 12.25, 2.75], [0, 9.95, frontZ(9.95) + 0.3], 0.17, 0.17, { seg: 5 });
    b.ell('#e3c264', 0, 10.25, frontZ(10.25) + 0.38, 0.56, 0.52, 0.28, { seg: 9, rings: 5 });
    b.ell('#8fd0e8', 0, 10.22, frontZ(10.25) + 0.6, 0.3, 0.34, 0.16, { seg: 8, rings: 4 });
  }

  // 工装小腰带包（工匠 / 维修工）
  if (jobActive && /工匠|维修|技工|建筑/.test(job)) {
    b.box('#8b6840', 3.9 * sx, 3.1, 1.2, 1.6, 2.1, 2.1);
    b.box('#8b6840', -3.9 * sx, 3.1, 1.2, 1.6, 2.1, 2.1);
    b.box('#c4ccd3', 4.15 * sx, 4.3, 1.2, 0.45, 1.9, 0.9, { rz: 0.18 });
    b.ell('#6a4c2f', 4.15 * sx, 5.15, 1.2, 0.52, 0.42, 0.55, { seg: 7, rings: 4 });
  }

  // 裙装：A 字裙摆 + 深色裙边 + 腰间细带
  if (skirtMode) {
    b.lathe(top, [[7.5, -6.4], [7.8, -6.0], [6.9, -3.4], [5.9, -0.4], [4.95, 2.4], [4.45, 3.6]], 0, 0, 0, { sx, sz: tz * 1.04, seg: 12, slot: 'top' });
    b.cyl(shade(top, -0.18), 0, -6.1, 0, 7.45 * sx, 7.72 * sx, 0.8, { seg: 12, sz: tz * 1.04, open: true });
    b.cyl(shade(top, 0.2), 0, 3.45, 0, 4.46 * sx, 4.52 * sx, 0.55, { seg: 12, sz: tz });
    // 裙摆压褶（几条更暗的竖向饰条）
    for (let i = 0; i < 8; i++) {
      const a = -0.95 + i * 0.27;
      b.ell(shade(top, -0.12), Math.sin(a) * 6.9 * sx, -4.3, Math.cos(a) * 6.9 * sx * tz, 0.34, 2.0, 0.28, { rz: a * 0.35, seg: 6, rings: 4 });
    }
  }

  const torsoMesh = b.mesh(PAINT_MAT);
  torso.add(addPaintable(torsoMesh));

  // ---------- 双臂：肩球 → 上臂 → 肘球 → 前臂 / 手（可挂工具） ----------
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderX, SHOULDER_Y, 0);
    shoulder.name = side < 0 ? 'armL' : 'armR';
    torso.add(shoulder);

    const ub = new PaintPart();
    // 上臂：长袖用一枚圆头胶囊（肩头 → 肘部一整片，无球柱接缝）；短袖 = 肤色手臂 + 盖在上面的短袖球筒
    if (shortSleeve) {
      ub.cap(skin, 0, -UPPER_ARM / 2, 0, 1.92, UPPER_ARM - 3.84, { seg: 12, slot: 'skin' });
      ub.ell(top, 0, -1.52, 0, 2.25, 2.2, 2.27, { seg: 12, rings: 8, slot: 'top' });
      ub.ell(shade(top, 0.08), 0, -1.35, 0.75, 1.6, 0.62, 1.2, { seg: 12, rings: 5, slot: 'top' });
    } else {
      ub.cap(top, 0, -UPPER_ARM / 2, 0, 2.12, UPPER_ARM - 4.24, { seg: 12, slot: 'top' });
    }
    if (fire && !shortSleeve) {
      ub.cyl('#f2e35c', 0, -3.4, 0, 2.14, 2.14, 0.9, { seg: 12, open: true });
      ub.cyl('#e9e4d4', 0, -3.4, 0, 2.18, 2.18, 0.28, { seg: 12, open: true });
    }
    if (police) {
      // 臂章
      ub.ell('#e9c45c', side * 2.02, -3.0, 0.35, 0.3, 0.85, 0.85, { seg: 7, rings: 5 });
      ub.ell('#2b4a70', side * 2.16, -3.0, 0.35, 0.28, 0.62, 0.62, { seg: 7, rings: 5 });
    }
    if (whiteCoat && !shortSleeve) {
      ub.ell('#9aa6b2', side * 2.0, -3.8, 0.5, 0.3, 0.3, 0.3, { seg: 6, rings: 4 });
    }
    const upperMesh = ub.mesh(PAINT_MAT);
    shoulder.add(addPaintable(upperMesh));

    const elbow = new THREE.Group();
    elbow.position.set(0, -UPPER_ARM, 0);
    elbow.name = side < 0 ? 'elbowL' : 'elbowR';
    shoulder.add(elbow);

    const fb = new PaintPart();
    fb.ell(shortSleeve ? skin : top, 0, 0.04, 0, 2.08, 1.98, 2.1, { seg: 12, rings: 7, slot: shortSleeve ? 'skin' : 'top' });
    if (shortSleeve) {
      fb.cyl(skin, 0, -1.98, 0, 1.9, 1.66, 3.86, { seg: 12, slot: 'skin' });
      fb.ell(skin, 0, -4.05, 0, 1.58, 0.92, 1.58, { seg: 12, rings: 6, slot: 'skin' });
      fb.cyl(skin, 0, -4.98, 0, 1.58, 1.44, 1.85, { seg: 12, slot: 'skin' });
    } else {
      fb.cyl(top, 0, -1.98, 0, 1.92, 1.68, 3.84, { seg: 12, slot: 'top' });
      // 袖口 + 手腕露肤（同分段圆筒衔接，避免球柱相交的波浪边）
      fb.cyl(shade(top, whiteCoat ? 0.08 : -0.12), 0, -3.8, 0, 1.86, 1.79, 0.62, { seg: 12, slot: 'top' });
      fb.cyl(skin, 0, -4.96, 0, 1.58, 1.44, 1.85, { seg: 12, slot: 'skin' });
    }
    // 手：掌心 + 拇指（朝身体内侧）
    const handY = -FOREARM - 0.5;
    fb.ell(skin, 0, handY, 0.12, 1.52, 1.46, 1.42, { seg: 12, rings: 6 });
    fb.ell(shade(skin, -0.05), -side * 1.15, handY + 0.28, 1.02, 0.58, 0.78, 0.62, { seg: 10, rings: 5 });
    fb.ell(shade(skin, 0.06), 0, handY - 0.2, 1.18, 1.05, 0.72, 0.72, { seg: 10, rings: 5 });
    // 手表（左腕 / 部分人）
    if (side < 0 && seed % 4 === 1 && !shortSleeve) {
      fb.cyl('#3a3a42', 0, -4.05, 0, 1.8, 1.8, 0.5, { seg: 12 });
      fb.ell('#e9c45c', 0, -4.05, 1.72, 0.52, 0.56, 0.24, { seg: 8, rings: 5 });
    }
    const forearmMesh = fb.mesh(PAINT_MAT);
    elbow.add(addPaintable(forearmMesh));

    const hand = new THREE.Object3D();
    hand.position.set(0, handY, 0.1);
    hand.name = side < 0 ? 'handL' : 'handR';
    elbow.add(hand);
    return { shoulder, elbow, hand, side };
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // ---------- 头部：圆润脸 + 耳朵 + 腮红 + 发型（crown 0..3 × fringe 0..5）+ 职业帽 ----------
  const head = new THREE.Group();
  head.position.set(0, NECK_Y, 0);
  head.name = 'head';
  torso.add(head);

  const hb = new PaintPart();
  const headCY = HEAD_CY;
  // 头颅 + 脸颊（更圆润可爱）
  hb.ell(skin, 0, headCY, 0.12, 5.55, 5.95, 5.45, { seg: 16, rings: 11 });
  hb.ell(skin, 0, 3.55, 0.9, 4.86, 4.35, 4.9, { seg: 14, rings: 9 });
  // 耳朵
  for (const s of [-1, 1]) {
    hb.ell(skin, s * 5.5, 5.0, 0.5, 0.86, 1.42, 1.02, { seg: 9, rings: 6 });
    hb.ell(shade(skin, -0.12), s * 5.82, 5.0, 0.86, 0.42, 0.82, 0.52, { seg: 8, rings: 5 });
  }
  // 鼻子
  hb.ell(shade(skin, -0.035), 0, 4.25, 5.78, 0.62, 0.72, 0.72, { seg: 9, rings: 6 });
  hb.ell(shade(skin, 0.08), -0.18, 4.48, 6.25, 0.24, 0.26, 0.22, { seg: 7, rings: 4 });
  // 腮红
  for (const s of [-1, 1]) hb.ell('#e89a86', s * 3.35, 3.72, 3.98, 0.88, 0.5, 0.28, { seg: 8, rings: 5 });

  // ----- 发型（24 种：crown 0 短发 / 1 中长齐肩 / 2 丸子头 / 3 长发·双马尾·卷发） -----
  const crown = lf.crown;
  const fringe = lf.fringe;
  const hairHi = shade(hair, 0.1);
  const hairLo = shade(hair, -0.16);
  const isCurly = (crown === 1 || crown === 3) && fringe >= 4 && crown !== 2;
  const twinTails = crown === 3 && (fringe === 2 || fringe === 3);
  const longHair = crown === 3 && fringe <= 1;
  const bunUp = crown === 2;
  const midHair = crown === 1 && !isCurly;

  // 发盖（半球壳，发际线在眉毛上方）
  hb.dome(hair, 0, 6.1, -0.22, 5.96, 5.82, 6.02, 0.44, { seg: 16, rings: 7 });
  // 后脑勺头发 / 发量
  if (crown === 0) {
    hb.ell(hair, 0, 5.35, -3.1, 5.42, 4.7, 2.7, { seg: 14, rings: 8 });
    hb.ell(hair, 0, 2.55, -3.9, 3.9, 2.45, 1.7, { seg: 10, rings: 6 });
    for (const s of [-1, 1]) hb.ell(hair, s * 5.12, 5.75, 1.35, 0.62, 1.45, 1.3, { seg: 8, rings: 5 });
  } else if (crown === 1) {
    hb.ell(hair, 0, 3.7, -3.1, 5.62, 5.0, 3.15, { seg: 14, rings: 8 });
    for (const s of [-1, 1]) hb.ell(hair, s * 5.16, 4.2, 0.5, 1.65, 4.05, 3.1, { seg: 11, rings: 7 });
    if (isCurly) {
      for (const s of [-1, 1]) {
        hb.ell(hair, s * 5.72, 2.75, 0.9, 1.6, 1.95, 1.75, { seg: 9, rings: 6 });
        hb.ell(hair, s * 4.6, 1.35, 1.6, 1.42, 1.42, 1.55, { seg: 9, rings: 6 });
        hb.ell(hairLo, s * 5.85, 4.0, 1.2, 1.0, 1.15, 1.0, { seg: 8, rings: 5 });
      }
      hb.ell(hair, 0, 1.8, -3.4, 4.7, 2.3, 2.5, { seg: 10, rings: 6 });
    }
  } else if (crown === 2) {
    // 丸子头：后脑 + 高丸子 + 发圈 + 鬓角碎发
    hb.ell(hair, 0, 4.8, -2.7, 5.5, 4.9, 3.0, { seg: 14, rings: 8 });
    hb.ell(hair, 0, 11.85, -2.45, 2.95, 2.75, 2.95, { seg: 12, rings: 8 });
    hb.ell(hairHi, 0.9, 12.7, -1.9, 1.5, 1.35, 1.4, { seg: 9, rings: 6 });
    hb.torus(HAIR_TIE_COLS[seed % HAIR_TIE_COLS.length], 0, 10.45, -2.45, 2.05, 0.34, { rx: PI / 2, radial: 5, tubular: 10 });
    for (const s of [-1, 1]) {
      hb.ell(hair, s * 4.95, 5.9, 2.05, 0.98, 2.25, 1.35, { seg: 9, rings: 6 });
      hb.ell(hair, s * 4.0, 8.65, 4.25, 0.85, 1.05, 0.7, { sz: 1, seg: 8, rings: 5 });
    }
  } else if (twinTails) {
    // 双马尾：后脑 + 两侧发束 + 发圈
    hb.ell(hair, 0, 5.05, -2.9, 5.62, 5.1, 3.0, { seg: 14, rings: 8 });
    for (const s of [-1, 1]) {
      hb.ell(hair, s * 5.15, 4.35, 0.45, 1.65, 3.9, 2.9, { seg: 11, rings: 7 });
      hb.ell(hair, s * 6.15, 7.1, -1.6, 2.0, 2.35, 2.1, { seg: 10, rings: 6 });
      hb.ell(hair, s * 7.1, 4.55, -1.85, 2.05, 2.9, 2.1, { seg: 10, rings: 6 });
      hb.ell(hair, s * 7.35, 1.65, -1.95, 1.72, 2.55, 1.8, { seg: 10, rings: 6 });
      hb.ell(hairLo, s * 7.6, 3.4, -1.9, 0.72, 2.3, 1.1, { seg: 8, rings: 5 });
      hb.torus(HAIR_TIE_COLS[(seed + (s > 0 ? 1 : 0)) % HAIR_TIE_COLS.length], s * 5.75, 7.45, -1.35, 1.18, 0.36, { rx: PI / 2, ry: s * 0.25, radial: 5, tubular: 10 });
    }
  } else if (longHair) {
    // 长直发：背后的长发帘 + 两侧发束 + 高光
    hb.ell(hair, 0, 2.4, -3.55, 5.85, 7.2, 2.75, { seg: 14, rings: 9 });
    for (const s of [-1, 1]) {
      hb.ell(hair, s * 5.25, 2.15, -0.35, 1.48, 6.5, 2.65, { seg: 11, rings: 7 });
      hb.ell(hair, s * 5.05, 6.8, 2.5, 0.95, 1.9, 1.25, { seg: 9, rings: 6 });
    }
    hb.ell(hairHi, 0.4, 4.6, -6.02, 1.05, 3.7, 0.36, { seg: 8, rings: 6 });
    hb.ell(hairLo, 1.6, 0.2, -5.3, 1.9, 2.3, 0.7, { seg: 8, rings: 5 });
  } else {
    // 卷发（crown 3 · fringe 4/5 之外的兜底，等同长卷发）
    hb.ell(hair, 0, 3.0, -3.2, 5.65, 4.6, 3.0, { seg: 14, rings: 8 });
    for (const s of [-1, 1]) {
      hb.ell(hair, s * 5.55, 5.0, 0.15, 2.25, 2.65, 2.65, { seg: 11, rings: 7 });
      hb.ell(hair, s * 5.1, 2.6, 0.95, 2.05, 2.25, 2.3, { seg: 10, rings: 6 });
      hb.ell(hairLo, s * 5.9, 4.5, 1.15, 0.95, 1.1, 0.95, { seg: 8, rings: 5 });
    }
  }

  // 刘海（fringe 0..5 的形态变化；发丝略高于眉毛不挡眼）
  if (fringe === 0) {
    hb.ell(hair, -2.55, 7.62, 5.02, 1.8, 1.12, 1.38, { rz: -0.22, seg: 10, rings: 6 });
    hb.ell(hair, 0.25, 7.7, 5.2, 1.95, 1.16, 1.4, { seg: 10, rings: 6 });
    hb.ell(hair, 2.62, 7.58, 5.0, 1.62, 1.06, 1.32, { rz: 0.25, seg: 10, rings: 6 });
    hb.ell(hairHi, 0.6, 8.25, 5.22, 1.35, 0.5, 1.0, { seg: 8, rings: 5 });
  } else if (fringe === 1) {
    hb.ell(hair, 1.75, 7.72, 5.0, 3.25, 1.55, 1.55, { rz: 0.28, seg: 12, rings: 7 });
    hb.ell(hair, -2.75, 7.55, 4.85, 1.7, 1.2, 1.35, { rz: -0.15, seg: 10, rings: 6 });
    hb.ell(hair, -1.55, 7.85, 5.18, 1.4, 1.1, 1.25, { rz: -0.3, seg: 9, rings: 6 });
    hb.ell(hairHi, 2.1, 8.25, 5.05, 2.1, 0.48, 1.05, { rz: 0.32, seg: 8, rings: 5 });
  } else if (fringe === 2) {
    hb.ell(hair, -2.2, 7.65, 5.0, 2.35, 1.48, 1.48, { rz: -0.34, seg: 11, rings: 7 });
    hb.ell(hair, 2.2, 7.65, 5.0, 2.35, 1.48, 1.48, { rz: 0.34, seg: 11, rings: 7 });
    hb.ell(hair, 0, 8.35, 4.9, 1.7, 1.35, 1.4, { seg: 10, rings: 6 });
    hb.ell(hairLo, 0, 7.5, 5.55, 0.26, 1.25, 0.5, { seg: 6, rings: 4 });
  } else if (fringe === 3) {
    for (const x of [-3.0, -1.02, 1.02, 3.0]) hb.ell(hair, x, 7.78, 5.08, 1.48, 1.26, 1.4, { seg: 10, rings: 6 });
    hb.ell(hairHi, 0, 8.3, 5.35, 3.6, 0.48, 0.95, { seg: 10, rings: 5 });
  } else if (fringe === 4) {
    hb.ell(hair, -2.65, 7.58, 4.95, 1.85, 1.25, 1.42, { rz: -0.26, seg: 10, rings: 6 });
    hb.ell(hair, -0.45, 7.8, 5.15, 1.9, 1.28, 1.45, { rz: -0.12, seg: 10, rings: 6 });
    hb.ell(hair, 2.05, 7.72, 5.08, 1.98, 1.36, 1.46, { rz: 0.22, seg: 11, rings: 6 });
    hb.ell(hairHi, 1.2, 8.32, 5.26, 2.5, 0.46, 0.9, { rz: 0.18, seg: 9, rings: 5 });
  } else {
    for (const [x, y, z, r] of [[-3.25, 7.68, 4.98, 1.06], [-1.65, 7.86, 5.2, 1.12], [0.02, 7.95, 5.28, 1.14], [1.68, 7.88, 5.2, 1.12], [3.28, 7.7, 4.98, 1.06]]) {
      hb.ell(hair, x, y, z, r, r * 0.92, r * 1.1, { seg: 9, rings: 6 });
    }
    hb.ell(hairHi, 0.4, 8.55, 5.2, 2.35, 0.5, 0.9, { seg: 8, rings: 5 });
  }

  // 发夹 / 小头花（accessory 2）
  if (hairClip) {
    const clipC = HAIR_TIE_COLS[seed % HAIR_TIE_COLS.length];
    const cx = 4.05, cy = 8.1, cz = 4.45;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      hb.ell(i % 2 ? clipC : shade(clipC, 0.25), cx + Math.cos(a) * 0.72, cy + Math.sin(a) * 0.72, cz, 0.52, 0.52, 0.28, { seg: 8, rings: 5 });
    }
    hb.ell('#f4e7a5', cx, cy, cz + 0.22, 0.4, 0.4, 0.28, { seg: 8, rings: 5 });
  }

  // 眼镜（accessory 1 细框 / 7 墨镜）
  if (glasses) {
    const frameC = glasses === 'sun' ? '#1d232b' : '#c9a95a';
    for (const s of [-1, 1]) {
      hb.torus(frameC, s * 2.08, 4.86, 5.92, 1.42, 0.17, { radial: 5, tubular: 14 });
      hb.box(frameC, s * 3.42, 4.98, 3.6, 0.17, 0.2, 4.7);
      if (glasses === 'sun') hb.ell('#1b2632', s * 2.08, 4.86, 5.9, 1.34, 1.12, 0.22, { seg: 10, rings: 6 });
      else hb.ell('#e8f5fd', s * 2.08, 4.86, 5.86, 1.28, 1.06, 0.1, { seg: 10, rings: 6 });
    }
    hb.box(frameC, 0, 5.0, 5.9, 1.6, 0.2, 0.22);
    if (glasses === 'thin') hb.ell('#ffffff', 1.45, 5.32, 6.02, 0.38, 0.2, 0.09, { seg: 6, rings: 4 });
  }

  // 耳环（accessory 8）
  if (earrings) {
    for (const s of [-1, 1]) {
      hb.ell('#e9c45c', s * 5.82, 3.85, 0.95, 0.46, 0.46, 0.46, { seg: 8, rings: 5 });
      hb.torus('#e9c45c', s * 5.82, 3.2, 0.95, 0.42, 0.13, { radial: 4, tubular: 8 });
    }
  }

  // ----- 职业帽饰：警帽 / 消防盔 / 厨师帽 / 草帽 -----
  if (police) {
    // 大檐警帽
    hb.ell('#1d3a5c', 0, 11.4, 0.35, 6.45, 2.45, 6.35, { seg: 16, rings: 8 });
    hb.cyl('#17304f', 0, 10.05, 0.3, 6.0, 6.2, 1.5, { seg: 16, sz: 0.98 });
    hb.cyl('#e9c45c', 0, 10.85, 0.3, 6.32, 6.32, 0.34, { seg: 16, sz: 0.98, open: true });
    hb.ell('#162a44', 0, 9.75, 5.5, 4.0, 0.52, 2.55, { rx: 0.16, seg: 12, rings: 6 });
    hb.ell('#e9c45c', 0, 11.15, 6.35, 1.15, 1.24, 0.4, { seg: 9, rings: 6 });
    hb.ell('#f5f0dc', 0, 11.15, 6.62, 0.62, 0.68, 0.22, { seg: 8, rings: 5 });
  } else if (fire) {
    // 消防盔：红盔 + 宽帽檐 + 金色盾徽 + 盔脊
    hb.dome('#cf3f2e', 0, 10.35, 0.1, 6.75, 5.7, 6.65, 0.52, { seg: 16, rings: 8 });
    hb.cyl('#b63225', 0, 10.15, 0.35, 8.15, 8.35, 0.62, { seg: 16, sz: 1.0 });
    hb.cyl('#f1d568', 0, 10.45, 0.35, 8.1, 8.1, 0.2, { seg: 16, sz: 1.0, open: true });
    hb.box('#b63225', 0, 15.3, -0.1, 1.4, 1.1, 8.8, { rx: 0.0 });
    hb.ell('#e9c45c', 0, 11.55, 6.42, 1.42, 1.62, 0.44, { seg: 10, rings: 6 });
    hb.ell('#f7efd8', 0, 11.55, 6.72, 0.72, 0.85, 0.22, { seg: 8, rings: 5 });
  } else if (chef) {
    // 厨师高帽：帽箍 + 云朵帽顶
    hb.cyl('#fbf8f0', 0, 11.05, 0, 4.55, 4.78, 2.05, { seg: 16 });
    hb.cyl('#e8e1d2', 0, 10.05, 0, 4.8, 4.86, 0.42, { seg: 16, open: true });
    hb.ell('#fffdf8', 0, 14.1, 0, 4.55, 3.05, 4.55, { seg: 14, rings: 8 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      hb.ell('#fffdf8', Math.cos(a) * 3.0, 13.2, Math.sin(a) * 3.0, 2.45, 2.1, 2.45, { seg: 10, rings: 6 });
    }
    hb.ell('#fffdf8', 0, 15.6, 0, 2.95, 1.85, 2.95, { seg: 12, rings: 6 });
  }
  if (sunhat && !police && !fire && !chef) {
    // 草帽（accessory 6 / 农夫·园丁·渔夫）
    hb.cyl('#ead6a2', 0, 10.35, 0, 7.85, 8.35, 0.52, { seg: 18, sz: 1.02 });
    hb.ell('#ead6a2', 0, 11.25, 0, 4.65, 2.55, 4.65, { seg: 14, rings: 8 });
    hb.cyl('#b4674b', 0, 10.95, 0, 4.82, 4.9, 0.7, { seg: 16, sz: 1.0, open: true });
    hb.ell('#c9b077', 0.5, 10.55, 7.6, 1.4, 0.28, 1.45, { rz: 0.08, seg: 8, rings: 4 });
  }

  const headMesh = hb.mesh(PAINT_MAT);
  head.add(headMesh);

  // ----- 五官：眼睛（可眨眼）、眉毛（可皱眉）、嘴（微笑 / 撇嘴 / 张嘴） -----
  const eyes = new THREE.Group();
  eyes.position.set(0, 4.86, 0);
  eyes.name = 'eyes';
  head.add(eyes);
  const eb = new PaintPart();
  for (const s of [-1, 1]) {
    const ex = s * 2.13;
    eb.ell('#fffaf1', ex, 0, 5.07, 1.06, 1.12, 0.58, { seg: 12, rings: 8 });
    eb.ell('#2c2523', ex - 0.04, -0.02, 5.5, 0.63, 0.72, 0.38, { seg: 10, rings: 7 });
    eb.ell('#7a5a3f', ex - 0.04, -0.08, 5.68, 0.3, 0.36, 0.2, { seg: 8, rings: 5 });
    eb.ell('#ffffff', ex - 0.24, 0.28, 5.84, 0.22, 0.24, 0.16, { seg: 7, rings: 4 });
    // 上睫毛线
    eb.ell('#3a2c27', ex, 0.98, 5.34, 1.12, 0.2, 0.4, { seg: 10, rings: 5 });
    if (female) eb.ell('#3a2c27', ex + s * 0.95, 0.85, 5.28, 0.5, 0.2, 0.34, { rz: s * 0.36, seg: 7, rings: 4 });
  }
  const eyesMesh = eb.mesh(PAINT_MAT, { shadow: false });
  eyes.add(eyesMesh);

  const browParts = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 2.15, 6.28, 5.35);
    const bb = new PaintPart();
    bb.ell(shade(hair, -0.12), 0, 0, 0.12, 1.32, 0.34, 0.42, { seg: 10, rings: 5 });
    g.add(bb.mesh(PAINT_MAT, { shadow: false }));
    head.add(g);
    browParts.push(g);
  }
  const [browL, browR] = browParts;

  // 嘴：微笑弧 / 撇嘴弧 / 张嘴（三个小 mesh 同组切换显隐）
  const mouth = new THREE.Group();
  mouth.position.set(0, 2.86, 5.02);
  mouth.name = 'mouth';
  head.add(mouth);
  const mSmile = new PaintPart();
  mSmile.torus('#8b4a43', 0, 0.94, 0.06, 0.92, 0.17, { arc: 2.25, rz: -PI / 2 - 1.125, radial: 5, tubular: 12 });
  mSmile.ell('#b4655a', 0, 0.04, 0.12, 0.36, 0.16, 0.16, { seg: 7, rings: 4 });
  const mouthSmile = mSmile.mesh(PAINT_MAT, { shadow: false });
  const mFrown = new PaintPart();
  mFrown.torus('#8b4a43', 0, 0.1, 0.06, 0.82, 0.17, { arc: 2.1, rz: PI / 2 + 1.05, radial: 5, tubular: 12 });
  const mouthFrown = mFrown.mesh(PAINT_MAT, { shadow: false });
  const mOpen = new PaintPart();
  mOpen.ell('#7b3e3a', 0, 0.02, 0.14, 1.0, 0.78, 0.5, { seg: 12, rings: 7 });
  mOpen.ell('#d98984', 0, -0.34, 0.38, 0.62, 0.34, 0.32, { seg: 9, rings: 5 });
  mOpen.ell('#fffaf1', 0, 0.42, 0.46, 0.78, 0.2, 0.24, { seg: 9, rings: 4 });
  const mouthOpen = mOpen.mesh(PAINT_MAT, { shadow: false });
  mouth.add(mouthSmile, mouthFrown, mouthOpen);
  mouthFrown.visible = false;
  mouthOpen.visible = false;

  // ---------- 老人拐杖（≥65 岁；挂在 rig 上，站立/行走时握持，坐下/躺倒自动隐藏） ----------
  let cane = null;
  if (isElder) {
    cane = new THREE.Group();
    cane.position.set(7.15, 0, 0.6);
    cane.name = 'cane';
    const cb = new PaintPart();
    cb.tube('#7a5438', [0, 0.55, 0], [0, 21.1, 0], 0.52, 0.46, { seg: 7 });
    cb.cyl('#33343a', 0, 0.5, 0, 0.62, 0.66, 0.8, { seg: 7 });
    cb.ell('#8c623f', 0, 21.45, 0.35, 0.68, 0.72, 1.45, { seg: 9, rings: 6 });
    cb.ell('#e9c45c', 0, 20.2, 0, 0.56, 0.32, 0.56, { seg: 8, rings: 4 });
    cb.ell('#8c623f', 0, 21.4, 1.78, 0.58, 0.62, 0.6, { seg: 8, rings: 5 });
    cane.add(cb.mesh(PROP_MAT));
    rig.add(cane);
  }

  // ---------- accessory / groundProps：道具容器（按需懒创建，避免每人堆满隐藏网格） ----------
  const accessory = new THREE.Group();
  accessory.name = 'accessory';
  rig.add(accessory);
  const groundProps = new THREE.Group();
  groundProps.name = 'groundProps';
  group.add(groundProps);

  // 头部轻微放大：儿童更显圆润可爱
  if (child > 0.05) head.scale.setScalar(1 + child * 0.13);

  // ---------- 动画引用与运行时状态 ----------
  const ud = group.userData;
  ud.kind = 'person';
  ud.root = group;
  ud.age = age;
  ud.elder = isElder;
  ud.child = child;
  ud.height = 46.2 * size;
  ud.legL = legL.hip; ud.legR = legR.hip;
  ud.kneeL = legL.knee; ud.kneeR = legR.knee;
  ud.armL = armL.shoulder; ud.armR = armR.shoulder;
  ud.elbowL = armL.elbow; ud.elbowR = armR.elbow;
  ud.handL = armL.hand; ud.handR = armR.hand;
  ud.torso = torso;
  ud.head = head;
  ud.body = rig;
  ud.bodyWrap = bodyWrap;
  ud.cane = cane;
  ud.accessory = accessory;
  ud.groundProps = groundProps;
  ud.eyes = eyes;
  ud.eyesMesh = eyesMesh;
  ud.browL = browL; ud.browR = browR;
  ud.mouth = mouth;
  ud.mouthParts = { smile: mouthSmile, frown: mouthFrown, open: mouthOpen };
  ud.paintables = paintables;
  ud.props = {};
  ud.cloth = { top: hexOf(top), pants: hexOf(pants), shoes: hexOf(shoes), wear };
  ud.state = 'idle';
  ud.umbrella = null;
  ud.seed = seed;
  ud.hair = hexOf(hair);
  ud.anim = freshAnimState(seed);
  return group;
}

function childLikeAge(age) { return age < 13; }

// ============================================================================
// 三、婴儿车（age < 3）：带篷婴儿车 + 小宝宝 + 四轮 + 挂饰
// ============================================================================
function buildStroller(p, lf) {
  const group = new THREE.Group();
  group.name = 'stroller';
  const seed = hashSeed(p.id ?? p.name ?? 3);
  const female = p.sex === '女';
  const skin = lf.skin, hair = lf.hair;
  const theme = female ? '#e892a9' : '#6fb6dd';
  const themeDark = shade(theme, -0.18);
  const themeHi = shade(theme, 0.28);
  const cream = '#f6efe0';
  const frameC = '#d9d4c9', frameD = '#8e8a82', tireC = '#2f3237';

  const rig = new THREE.Group();
  rig.name = 'rig';
  group.add(rig);

  // 车轮：轮面在 XY 平面（绕局部 Z 自转），外层 wrapper 转 -90° 使轮轴朝向左右
  function makeWheel(x, y, z, r, w) {
    const wrap = new THREE.Group();
    wrap.position.set(x, y, z);
    wrap.rotation.y = -PI / 2;
    rig.add(wrap);
    const spin = new THREE.Group();
    wrap.add(spin);
    const b = new PaintPart();
    b.torus(tireC, 0, 0, 0, r - w * 0.42, w * 0.42, { radial: 6, tubular: 18 });
    b.cyl('#d3d7db', 0, 0, 0, r * 0.62, r * 0.62, w * 0.7, { rx: PI / 2, seg: 12 });
    b.cyl('#8c939b', 0, 0, 0, r * 0.25, r * 0.25, w * 0.92, { rx: PI / 2, seg: 8 });
    for (let i = 0; i < 4; i++) b.box('#eef1f3', 0, 0, 0, r * 1.02, w * 0.28, 0.3, { rz: i * PI / 4 });
    spin.add(b.mesh(PROP_MAT, { shadow: false }));
    return spin;
  }
  const wheelRL = makeWheel(-7.2, 3.7, -6.8, 3.7, 1.35);
  const wheelRR = makeWheel(7.2, 3.7, -6.8, 3.7, 1.35);
  const wheelFL = makeWheel(-5.9, 2.7, 8.8, 2.7, 1.1);
  const wheelFR = makeWheel(5.9, 2.7, 8.8, 2.7, 1.1);

  // ---- 车架 + 座舱 + 遮阳篷 + 底篮 ----
  const cb = new PaintPart();
  for (const s of [-1, 1]) {
    // 推手立管（后轮轴 → 推把）
    cb.tube(frameC, [s * 7.05, 3.7, -6.8], [s * 5.4, 27.0, -7.7], 0.44, 0.42, { seg: 7 });
    cb.ell(frameD, s * 7.05, 3.7, -6.8, 0.68, 0.68, 0.68, { seg: 7, rings: 5 });
    // 前叉
    cb.tube(frameC, [s * 5.9, 2.7, 8.8], [s * 5.3, 14.8, 2.7], 0.44, 0.42, { seg: 7 });
    cb.ell(frameD, s * 5.9, 2.7, 8.8, 0.62, 0.62, 0.62, { seg: 7, rings: 5 });
    // 侧围加强管
    cb.tube(frameD, [s * 5.9, 8.4, 5.0], [s * 5.6, 12.6, 0.5], 0.32, 0.32, { seg: 6 });
    // 推把海绵套
    cb.tube('#4a4540', [s * 4.5, 28.34, -8.4], [s * 6.5, 28.34, -8.4], 0.62, 0.62, { seg: 7 });
  }
  cb.tube(frameC, [-5.4, 28.3, -8.4], [5.4, 28.3, -8.4], 0.55, 0.55, { seg: 8 });
  cb.tube(frameD, [-5.7, 8.3, 4.6], [5.7, 8.3, 4.6], 0.32, 0.32, { seg: 6 });
  // 底篮
  cb.ell('#cbb68f', 0, 7.7, -0.7, 4.5, 2.05, 5.0, { seg: 12, rings: 7 });
  cb.box(shade('#cbb68f', -0.14), 0, 8.85, -0.7, 8.4, 0.34, 9.2);
  // 座舱（提篮）
  cb.ell(theme, 0, 15.4, 0.25, 6.45, 4.45, 8.75, { seg: 16, rings: 9 });
  cb.ell(themeDark, 0, 12.6, 8.05, 5.6, 2.1, 1.9, { seg: 12, rings: 6 });
  cb.ell(cream, 0, 18.35, 0.55, 5.35, 1.65, 7.25, { seg: 16, rings: 7 });
  cb.ell(shade(theme, 0.1), 0, 18.9, 5.9, 4.5, 1.35, 2.05, { seg: 12, rings: 6 });
  // 脚踏板
  cb.box(themeDark, 0, 10.1, 9.5, 8.8, 0.8, 3.8, { rx: 0.42 });
  cb.box(shade(theme, 0.15), 0, 10.45, 10.2, 7.6, 0.28, 2.6, { rx: 0.42 });

  // 遮阳篷：半圆顶 + 后帘 + 滚边 + 3 根篷骨
  cb.dome(theme, 0, 20.9, -4.4, 7.18, 5.8, 6.9, 0.48, { seg: 18, rings: 8 });
  cb.ell(themeDark, 0, 18.3, -7.45, 6.62, 5.0, 2.6, { seg: 14, rings: 8 });
  cb.torus(themeHi, 0, 21.28, -4.4, 7.04, 0.34, { rx: PI / 2, radial: 5, tubular: 22 });
  for (const x of [-4.4, 0, 4.4]) {
    cb.tube(shade(theme, -0.24), [x, 21.3, 2.3], [x * 0.55, 26.6, -4.4], 0.18, 0.16, { seg: 5 });
    cb.tube(shade(theme, -0.24), [x * 0.55, 26.6, -4.4], [x * 0.82, 21.3, -11.1], 0.16, 0.18, { seg: 5 });
  }
  // 小蝴蝶结（篷顶装饰）
  cb.ell(themeHi, 0, 26.9, -4.4, 1.35, 0.62, 0.82, { seg: 8, rings: 5 });
  cb.ell(shade(themeHi, 0.25), 0, 26.9, -4.4, 0.5, 0.55, 0.55, { seg: 7, rings: 4 });

  const cartMesh = cb.mesh(PROP_MAT);
  rig.add(cartMesh);

  // ---- 车里的小宝宝（圆脸 + 小发卷 + 奶嘴 + 小被子）----
  const baby = new THREE.Group();
  baby.name = 'baby';
  baby.position.set(0, 15.9, 0.45);
  rig.add(baby);
  const bb = new PaintPart();
  // 小被子 / 包被 + 花纹
  bb.ell(cream, 0, 2.0, 1.5, 4.55, 2.6, 4.1, { seg: 14, rings: 8 });
  bb.ell(theme, 0, 2.5, 3.2, 4.05, 1.55, 2.2, { seg: 12, rings: 6 });
  bb.ell(themeHi, 0, 3.15, 4.2, 2.4, 0.55, 0.8, { seg: 9, rings: 5 });
  // 两只小手
  for (const s of [-1, 1]) bb.ell(skin, s * 3.65, 2.3, 2.7, 0.88, 0.82, 0.88, { seg: 9, rings: 6 });
  // 大圆头 + 小发卷
  bb.ell(skin, 0, 5.5, 2.3, 3.22, 3.12, 3.05, { seg: 14, rings: 9 });
  bb.dome(hair, 0, 6.15, 2.15, 3.32, 2.9, 3.18, 0.44, { seg: 12, rings: 6 });
  bb.ell(hair, 0.4, 8.85, 2.1, 1.1, 0.95, 1.05, { seg: 9, rings: 6 });
  bb.ell(hair, -0.9, 8.5, 2.4, 0.8, 0.72, 0.8, { seg: 8, rings: 5 });
  // 眼睛（大而圆）、高光、腮红
  for (const s of [-1, 1]) {
    bb.ell('#2c2523', s * 1.08, 5.55, 5.02, 0.42, 0.5, 0.26, { seg: 9, rings: 6 });
    bb.ell('#ffffff', s * 1.08 - 0.14, 5.72, 5.24, 0.16, 0.18, 0.12, { seg: 7, rings: 4 });
    bb.ell('#e89a86', s * 2.05, 4.6, 4.62, 0.68, 0.45, 0.26, { seg: 8, rings: 5 });
    bb.ell(skin, s * 3.05, 5.45, 2.5, 0.55, 0.8, 0.65, { seg: 8, rings: 5 });
  }
  // 小嘴 + 奶嘴
  bb.ell('#b45a50', 0, 4.2, 5.25, 0.4, 0.27, 0.2, { seg: 8, rings: 5 });
  bb.torus('#f4cc58', 0, 4.05, 5.38, 0.6, 0.22, { radial: 5, tubular: 12 });
  bb.ell('#f4cc58', 0, 4.05, 5.42, 0.36, 0.36, 0.24, { seg: 8, rings: 5 });
  baby.add(bb.mesh(PROP_MAT));

  // ---- 篷前挂饰（小星星 + 小球，会轻轻晃动）----
  const toy = new THREE.Group();
  toy.name = 'toy';
  toy.position.set(3.15, 24.3, 2.45);
  rig.add(toy);
  const tb = new PaintPart();
  tb.tube('#efe8d7', [0, 0, 0], [0, -4.5, 1.05], 0.12, 0.12, { seg: 4 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + PI / 2;
    tb.ell('#f4cc58', Math.cos(a) * 0.98, -5.25 + Math.sin(a) * 0.98, 1.35, 0.62, 0.62, 0.34, { seg: 8, rings: 5 });
  }
  tb.ell('#f7e7a8', 0, -5.25, 1.42, 0.52, 0.52, 0.36, { seg: 8, rings: 5 });
  tb.tube('#efe8d7', [-1.8, -5.6, 1.35], [-1.8, -7.2, 1.35], 0.1, 0.1, { seg: 4 });
  tb.ell(themeHi, -1.8, -7.7, 1.35, 0.58, 0.58, 0.58, { seg: 9, rings: 6 });
  toy.add(tb.mesh(PROP_MAT, { shadow: false }));

  const ud = group.userData;
  ud.kind = 'stroller';
  ud.root = group;
  ud.age = lf.age;
  ud.legL = wheelRL; ud.legR = wheelRR;
  ud.armL = null; ud.armR = null;
  ud.head = baby; ud.torso = rig; ud.body = rig;
  ud.cane = null; ud.accessory = toy;
  ud.wheels = [wheelRL, wheelRR, wheelFL, wheelFR];
  ud.toy = toy; ud.baby = baby;
  ud.state = 'stroller';
  ud.seed = seed;
  ud.height = 29.4;
  ud.anim = { state: '', t: 0, phase: seed * 0.01, cur: {}, face: {} };
  return group;
}

// ============================================================================
// 四、可挂载道具（按需懒创建）：鱼竿 / 斧 / 镐 / 锤 / 花 / 书 / 相机 / 扫把 / 球 / 雨伞…
// ============================================================================
function ensureProp(ud, name, make) {
  let p = ud.props[name];
  if (!p) { p = make(ud); ud.props[name] = p; }
  return p;
}

// 伞（挂在 rig 的 accessory 上，由 animate 决定显隐与微摆）
function makeUmbrella(ud) {
  const g = new THREE.Group();
  g.name = 'umbrella';
  const col = UMBRELLA_COLS[(ud.seed >>> 3) % UMBRELLA_COLS.length];
  const b = new PaintPart();
  // 伞杆 + 握把 + 伞面 + 滚边 + 8 根伞骨 + 伞尖
  b.cyl('#3c3943', 0, 15.8, 0, 0.33, 0.33, 31.6, { seg: 6 });
  b.ell('#6a4a33', 0, -0.6, 0.55, 0.55, 0.95, 1.35, { seg: 8, rings: 5 });
  b.torus('#6a4a33', 0, 0.45, 0, 1.05, 0.34, { arc: PI, ry: 0, rz: PI, radial: 5, tubular: 10 });
  b.dome(col, 0, 25.0, 0, 13.2, 8.2, 13.2, 0.42, { seg: 20, rings: 7 });
  b.torus(shade(col, -0.16), 0, 27.05, 0, 13.02, 0.32, { rx: PI / 2, radial: 5, tubular: 26 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.tube(shade(col, -0.22), [0, 32.9, 0], [Math.cos(a) * 12.85, 27.05, Math.sin(a) * 12.85], 0.17, 0.22, { seg: 5 });
    b.ell(shade(col, -0.1), Math.cos(a) * 13.05, 27.0, Math.sin(a) * 13.05, 0.5, 0.42, 0.5, { seg: 7, rings: 4 });
  }
  b.cone('#cfd4da', 0, 34.2, 0, 0.45, 2.0, { seg: 7 });
  g.add(b.mesh(PROP_MAT));
  g.position.set(4.75, 20.75, 2.9);
  g.rotation.z = 0.14;
  g.visible = false;
  ud.accessory.add(g);
  return { g };
}

// 鱼竿（挂在右手，竿稍朝手部局部 -Y 方向延伸）
function makeRod(ud) {
  const g = new THREE.Group();
  g.name = 'rod';
  const b = new PaintPart();
  b.tube('#b88a52', [0, 2.6, 0], [0, -3.2, 0], 0.78, 0.72, { seg: 7 });
  b.cyl('#4a3f36', 0, -2.3, 0.86, 0.9, 0.9, 0.62, { rx: PI / 2, seg: 10 });
  b.ell('#d9b25e', 0.98, -2.3, 0.86, 0.32, 0.32, 0.42, { seg: 7, rings: 4 });
  b.tube('#7d5937', [0, -3.0, 0], [0, -10.5, 0.35], 0.52, 0.42, { seg: 6 });
  b.tube('#96703f', [0, -10.5, 0.35], [0, -18.5, 1.1], 0.42, 0.32, { seg: 6 });
  b.tube('#b08a55', [0, -18.5, 1.1], [0, -26.2, 2.5], 0.32, 0.19, { seg: 6 });
  b.ell('#d9b25e', 0, -26.5, 2.55, 0.28, 0.28, 0.28, { seg: 6, rings: 4 });
  for (const [yy, zz] of [[-9.0, 0.3], [-16.0, 0.9], [-22.5, 1.85]]) {
    b.torus('#cfd6da', 0, yy, zz + 0.42, 0.52, 0.12, { radial: 4, tubular: 8 });
  }
  g.add(b.mesh(PROP_MAT));
  const tip = new THREE.Object3D();
  tip.position.set(0, -26.9, 2.62);
  g.add(tip);
  g.userData.tip = tip;
  g.rotation.x = -0.12;
  g.visible = false;
  ud.handR.add(g);
  return { g, tip };
}

// 斧头（伐木）
function makeAxe(ud) {
  const g = new THREE.Group();
  g.name = 'axe';
  const b = new PaintPart();
  b.tube('#8a5c34', [0, 2.2, 0], [0, -13.2, 0], 0.62, 0.52, { seg: 7 });
  b.tube('#4a3c30', [0, 1.2, 0], [0, -2.6, 0], 0.68, 0.66, { seg: 7 });
  b.ell('#6e4a2d', 0, -13.3, 0, 0.72, 0.65, 0.72, { seg: 8, rings: 5 });
  // 斧头钢块 + 月牙斧刃
  b.box('#8e9aa5', 0, -10.8, 0.0, 1.25, 3.3, 2.7);
  b.ell('#b9c4cd', 0, -10.8, 2.2, 0.52, 2.15, 1.95, { seg: 12, rings: 7 });
  b.ell('#e7edf2', 0, -10.8, 3.5, 0.28, 2.0, 0.78, { seg: 10, rings: 6 });
  b.ell('#b9c4cd', 0, -10.8, -1.5, 0.38, 1.3, 1.0, { seg: 9, rings: 5 });
  b.ell('#8e9aa5', 0, -9.1, 0, 0.85, 0.7, 1.2, { seg: 8, rings: 5 });
  g.add(b.mesh(PROP_MAT));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 矿镐（采石）
function makePick(ud) {
  const g = new THREE.Group();
  g.name = 'pick';
  const b = new PaintPart();
  b.tube('#8a5c34', [0, 2.4, 0], [0, -14.6, 0], 0.62, 0.52, { seg: 7 });
  b.tube('#3f3d3b', [0, 1.2, 0], [0, -3.4, 0], 0.68, 0.66, { seg: 7 });
  b.ell('#8e9aa5', 0, -14.2, 0, 0.95, 0.95, 1.35, { seg: 9, rings: 5 });
  // 两端弯尖的镐头
  b.tube('#8e9aa5', [0, -14.2, -3.0], [0, -14.2, 3.0], 0.62, 0.62, { seg: 7 });
  b.cone('#c6d0d8', 0, -14.2, 4.6, 0.62, 2.4, { rx: PI / 2, seg: 7 });
  b.cone('#c6d0d8', 0, -14.2, -4.6, 0.62, 2.4, { rx: -PI / 2, seg: 7 });
  g.add(b.mesh(PROP_MAT));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 锤子（施工 / 建造）
function makeHammer(ud) {
  const g = new THREE.Group();
  g.name = 'hammer';
  const b = new PaintPart();
  b.tube('#a06c3c', [0, 2.0, 0], [0, -11.0, 0], 0.52, 0.46, { seg: 7 });
  b.tube('#2f3338', [0, 1.4, 0], [0, -2.4, 0], 0.58, 0.58, { seg: 7 });
  b.box('#8e9aa5', 0, -11.0, 0, 2.3, 2.45, 2.9, { ry: 0.0 });
  b.box('#c6d0d8', 0, -11.0, 1.72, 2.55, 2.6, 0.6);
  b.box('#c6d0d8', 0, -11.0, -1.6, 1.8, 1.9, 0.5);
  b.ell('#6d7883', 0, -11.0, 0, 1.35, 1.25, 1.35, { seg: 8, rings: 5 });
  g.add(b.mesh(PROP_MAT));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 花束（扫墓献花）
function makeFlower(ud) {
  const g = new THREE.Group();
  g.name = 'flower';
  const b = new PaintPart();
  const petalC = ['#e77b9b', '#f4e6b0', '#e991b4', '#f0c261'][ud.seed % 4];
  b.tube('#4f7f4a', [0, -1.0, 0], [0, 5.4, 0.2], 0.22, 0.18, { seg: 6 });
  b.ell('#5d9255', 0.85, 2.0, 0.15, 1.0, 0.44, 0.32, { rz: -0.5, seg: 8, rings: 5 });
  b.ell('#5d9255', -0.75, 3.1, 0.15, 0.9, 0.4, 0.3, { rz: 0.55, seg: 8, rings: 5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.ell(petalC, Math.cos(a) * 1.05, 6.1 + Math.sin(a) * 1.05, 0.3, 0.78, 0.78, 0.4, { seg: 8, rings: 5 });
  }
  b.ell('#f6d55e', 0, 6.1, 0.42, 0.72, 0.72, 0.5, { seg: 9, rings: 6 });
  g.add(b.mesh(PROP_MAT, { shadow: false }));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 打开的书 / 本子（阅读 / 书写 / 写生共用，由 animate 摆到胸前不同角度）
function makeWheelchair(ud) {
  const g = new THREE.Group(), b = new PaintPart(), rims = new PaintPart();
  b.box('#29435a',0,10,0,14,1.6,14);
  b.box('#354f65',0,17,-6,14,14,1.6);
  for (const side of [-1,1]) {
    rims.torus('#29323a',side*8,0,0,6.5,.7,{ry:PI/2});
    for(let i=0;i<4;i++)rims.box('#9dafbd',side*8,0,0,.38,12,.38,{rx:i*PI/4});
    b.tube('#88a3af',[side*6,10,0],[side*6,2,10],.6,.6);
    b.torus('#29323a',side*6,2,10,1.6,.45,{ry:PI/2});
  }
  const wheels=rims.mesh(PROP_MAT);
  wheels.position.y=7; g.add(b.mesh(PROP_MAT),wheels); ud.bodyWrap.add(g);
  return {g,wheels};
}

function makePhone(ud) {
  const b = new PaintPart();
  b.box('#232b38',0,0,0,2.9,5.2,.48);
  b.box('#8fe0e8',0,0,-.26,2.5,4.6,.08);
  const g = b.mesh(PROP_MAT);
  g.position.set(-.65,-1,0);
  g.rotation.x = 1.8;
  ud.handR.add(g);
  return { g };
}

function makeRoomDish(ud, cup) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(cup ? 1.25 : 2.7, cup ? 1.05 : 1.6, cup ? 2.8 : 1.25, 10),
    new THREE.MeshStandardMaterial({ color: cup ? '#548fa8' : '#eee8da', roughness: .65 })
  );
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(cup ? 1.04 : 2.35, cup ? 1.04 : 2.35, .16, 10),
    new THREE.MeshStandardMaterial({ color: cup ? '#9ed3dc' : '#b08251', roughness: .75 })
  );
  top.position.y = cup ? 1.28 : .58;
  g.add(body, top);g.position.set(0,-1,0);g.rotation.x = -1.1;
  (cup ? ud.handR : ud.handL).add(g);
  return { g };
}

function makeBook(ud) {
  const g = new THREE.Group();
  g.name = 'book';
  const coverC = ['#c65d4e', '#3f6f9e', '#4f8a66', '#8a5aa0', '#c99a3f'][ud.seed % 5];
  const b = new PaintPart();
  for (const s of [-1, 1]) {
    b.box(coverC, s * 2.35, 0, -0.15, 4.55, 6.3, 0.34, { ry: -s * 0.2 });
    b.box('#f7f0dd', s * 2.25, 0.05, 0.12, 4.2, 5.9, 0.34, { ry: -s * 0.2 });
    // 书页上的几行“字”
    for (let k = 0; k < 5; k++) {
      const y = 1.95 - k * 0.92;
      b.box('#9b968a', s * 2.25 + s * 0.1, y, 0.33, 2.7 - (k === 4 ? 1.2 : 0) - (k === 0 ? 0.6 : 0), 0.17, 0.06, { ry: -s * 0.2 });
    }
  }
  b.box(shade(coverC, -0.25), 0, 0, -0.42, 0.52, 6.32, 0.5);
  b.box('#e9c45c', 2.6, -2.3, -0.5, 0.4, 1.5, 0.18);
  b.box('#d9655a', 0.35, -2.9, 0.36, 0.42, 1.3, 0.12, { rz: 0.18 });
  g.add(b.mesh(PROP_MAT, { shadow: false }));
  g.visible = false;
  ud.accessory.add(g);
  return { g };
}

// 相机（拍照）
function makeCamera(ud) {
  const g = new THREE.Group();
  g.name = 'camera';
  const b = new PaintPart();
  b.box('#333940', 0, 0, 0, 4.0, 2.6, 2.1);
  b.box('#4a525b', 0, 1.38, -0.2, 2.0, 0.7, 1.7);
  b.cyl('#22272c', 0.2, 0, 1.5, 1.35, 1.35, 1.7, { rx: PI / 2, seg: 14 });
  b.cyl('#7fc2dd', 0.2, 0, 2.32, 0.95, 0.95, 0.28, { rx: PI / 2, seg: 14 });
  b.cyl('#c7d6de', 0.2, 0.24, 2.48, 0.34, 0.34, 0.12, { rx: PI / 2, seg: 8 });
  b.box('#f2d06a', -1.55, 1.05, 0.9, 0.6, 0.42, 0.24);
  b.box('#e9e2d2', 1.35, 0.1, -1.06, 2.2, 1.55, 0.14);
  b.box('#d86b5c', 1.9, 1.3, -0.2, 0.5, 0.5, 0.5);
  g.add(b.mesh(PROP_MAT, { shadow: false }));
  g.visible = false;
  ud.accessory.add(g);
  return { g };
}

// 扫把 / 拖把（挂在 rig 上，由 animate 摆放 + 摆动）
function makeSwab(ud, isMop) {
  const g = new THREE.Group();
  g.name = isMop ? 'mop' : 'broom';
  const b = new PaintPart();
  b.tube(isMop ? '#7d8993' : '#a9753f', [0, 0.8, 0], [0, -24.5, 0], 0.42, 0.38, { seg: 6 });
  b.tube('#3d3a36', [0, 1.1, 0], [0, -1.6, 0], 0.5, 0.5, { seg: 6 });
  if (isMop) {
    b.ell('#9aa8b4', 0, -25.9, 0.4, 3.5, 1.6, 2.9, { seg: 12, rings: 6 });
    for (let i = 0; i < 7; i++) {
      const x = -2.7 + i * 0.9;
      b.ell('#b7c3ce', x, -27.1, 0.4 + (i % 2 ? 0.5 : -0.3), 0.7, 1.35, 0.72, { seg: 7, rings: 5 });
    }
  } else {
    b.box('#a87c45', 0, -25.2, 0.35, 4.2, 1.5, 2.4, { rx: 0.12 });
    b.ell('#d9b45e', 0, -26.6, 0.72, 4.55, 2.2, 2.5, { seg: 12, rings: 6 });
    for (let i = 0; i < 9; i++) {
      const x = -3.7 + i * 0.92;
      b.ell(i % 2 ? '#e8c878' : '#cfa552', x, -27.7, 0.72 + (i % 3 - 1) * 0.3, 0.48, 1.35, 0.56, { seg: 7, rings: 5 });
    }
  }
  g.add(b.mesh(PROP_MAT));
  g.visible = false;
  ud.accessory.add(g);
  return { g };
}

// 足球（踢球）
function makeBall(ud) {
  const g = new THREE.Group();
  g.name = 'ball';
  const b = new PaintPart();
  b.ell('#f4f1e8', 0, 0, 0, 2.35, 2.35, 2.35, { seg: 16, rings: 10 });
  const patches = [[0, 2.3, 0], [1.5, 1.55, 1.5], [-1.5, 1.55, 1.5], [1.5, 1.55, -1.5], [-1.5, 1.55, -1.5], [0, 0.9, -2.05], [0, 0.9, 2.05], [2.2, 0.4, 0], [-2.2, 0.4, 0]];
  for (const [x, y, z] of patches) {
    const l = Math.hypot(x, y, z) || 1;
    b.ell('#2e353c', x * 0.985, y * 0.985, z * 0.985, 0.62, 0.62, 0.62, { seg: 8, rings: 5 });
  }
  b.torus('#3a4148', 0, 0, 0, 2.2, 0.1, { rx: PI / 2, radial: 4, tubular: 18 });
  g.add(b.mesh(PROP_MAT));
  g.visible = false;
  g.position.set(1.7, 2.3, 6.5);
  ud.groundProps.add(g);
  return { g };
}

// 小麦克风（唱歌）
function makeMic(ud) {
  const g = new THREE.Group();
  g.name = 'mic';
  const b = new PaintPart();
  b.tube('#2f3237', [0, 1.1, 0], [0, -1.1, 0], 0.52, 0.44, { seg: 7 });
  b.torus('#e9c45c', 0, 0.4, 0, 0.55, 0.14, { rx: PI / 2, radial: 4, tubular: 10 });
  b.ell('#c9d1d8', 0, -1.95, 0.1, 1.02, 1.12, 1.02, { seg: 11, rings: 7 });
  b.ell('#9aa4ad', 0, -2.25, 0.25, 0.62, 0.62, 0.62, { seg: 8, rings: 5 });
  g.add(b.mesh(PROP_MAT, { shadow: false }));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 钢笔（书写）
function makePen(ud) {
  const g = new THREE.Group();
  g.name = 'pen';
  const b = new PaintPart();
  b.tube('#343b46', [0, 0.6, 0], [0, -1.9, 0], 0.25, 0.22, { seg: 6 });
  b.cone('#e9c45c', 0, -2.4, 0, 0.24, 0.85, { seg: 6 });
  b.torus('#e9c45c', 0, 0.3, 0, 0.3, 0.09, { radial: 4, tubular: 8 });
  g.add(b.mesh(PROP_MAT, { shadow: false }));
  g.visible = false;
  ud.handR.add(g);
  return { g };
}

// 鱼线 / 浮漂 / 涟漪 / 跃起的鱼（挂在 group 根节点，由 animate 用鱼竿尖端的实际位置驱动）
let _rippleMat = null;
let _lineMat = null;
function makeFishRig(ud) {
  const root = ud.groundProps;
  if (!_rippleMat) {
    _rippleMat = new THREE.MeshBasicMaterial({ color: 0xd9f6ff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    _lineMat = new THREE.MeshBasicMaterial({ color: 0xeef6f5, transparent: true, opacity: 0.82 });
  }
  const line = new THREE.Mesh(UNIT_CYL_GEO, _lineMat);
  line.frustumCulled = false;
  line.visible = false;
  root.add(line);

  const bob = new THREE.Group();
  const bb = new PaintPart();
  bb.ell('#f6f3ea', 0, 0, 0, 0.82, 0.86, 0.82, { seg: 10, rings: 6 });
  bb.ell('#e45548', 0, 0.42, 0, 0.76, 0.5, 0.76, { seg: 10, rings: 5 });
  bb.cyl('#e45548', 0, 1.3, 0, 0.16, 0.16, 1.3, { seg: 5 });
  bb.ell('#f6f3ea', 0, 1.95, 0, 0.24, 0.24, 0.24, { seg: 6, rings: 4 });
  bob.add(bb.mesh(PROP_MAT, { shadow: false }));
  bob.visible = false;
  root.add(bob);

  const ripple = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.13, 4, 20), _rippleMat);
  ripple.rotation.x = PI / 2;
  ripple.visible = false;
  root.add(ripple);

  const fish = new THREE.Group();
  const fb = new PaintPart();
  fb.ell('#8fbccd', 0, 0, 0, 2.15, 1.0, 0.72, { seg: 12, rings: 7 });
  fb.ell('#d7e8ed', 0, -0.36, 0, 1.7, 0.5, 0.62, { seg: 10, rings: 5 });
  fb.cone('#6f9eb4', 0, 0, -2.5, 0.9, 1.8, { rx: -PI / 2, seg: 7 });
  fb.ell('#7ba9bc', 0.5, 0.65, 0, 0.9, 0.55, 0.28, { rz: -0.4, seg: 8, rings: 5 });
  fb.ell('#27323a', 1.45, 0.2, 0.42, 0.22, 0.22, 0.18, { seg: 6, rings: 4 });
  fish.add(fb.mesh(PROP_MAT, { shadow: false }));
  fish.visible = false;
  root.add(fish);
  return { line, bob, ripple, fish };
}

// 伞 / 书 / 相机 / 扫把 等 rig 道具的统一隐藏
function hideAllProps(ud) {
  for (const k in ud.props) {
    const p = ud.props[k];
    if (p && p.isObject3D) p.visible = false;
    else if (p && p.g) p.g.visible = false;
  }
}

// ============================================================================
// 五、动作系统：姿态状态解析 + 关节目标 + 平滑趋近
// ============================================================================
// 关节通道（全部是数值，dt 平滑趋近；状态切换时不会硬跳）
const ANIM_KEYS = [
  'rigX', 'rigY', 'rigZ', 'rigRX', 'rigRY', 'rigRZ',
  'torsoRX', 'torsoRY', 'torsoRZ', 'headRX', 'headRY', 'headRZ',
  'armLX', 'armLY', 'armLZ', 'elbowLX', 'elbowLZ',
  'armRX', 'armRY', 'armRZ', 'elbowRX', 'elbowRZ',
  'legLX', 'legLZ', 'kneeLX', 'legRX', 'legRZ', 'kneeRX',
];
const DEFAULT_TARGETS = {
  rigX: 0, rigY: 0.1, rigZ: 0, rigRX: 0, rigRY: 0, rigRZ: 0,
  torsoRX: 0.035, torsoRY: 0, torsoRZ: 0,
  headRX: 0, headRY: 0, headRZ: 0,
  armLX: 0.03, armLY: 0, armLZ: -0.11, elbowLX: -0.22, elbowLZ: 0,
  armRX: 0.03, armRY: 0, armRZ: 0.11, elbowRX: -0.22, elbowRZ: 0,
  legLX: 0, legLZ: -0.035, kneeLX: 0.06, legRX: 0, legRZ: 0.035, kneeRX: 0.06,
};

// 各状态的关节跟随速度（周期快的动作需要更硬的跟随，静态动作用柔和的缓动）
const ANIM_LAMBDA = {
  walk: 95, run: 115, bike: 95, dance: 55, swing: 48, jump: 58, kick: 68,
  clap: 105, chop: 58, mine: 62, build: 66, sweep: 50, mop: 50,
  talk: 24, date: 22, wave: 26, cry: 28, sing: 32, music: 34, eat: 26, drink: 26,
  knit: 30, sew: 30, cpr: 30, tai: 18, stretch: 20, squat: 30, yoga: 18,
  faint: 8, sleep: 8, kneel: 12, bow: 16, pray: 14, flower: 14,
  read: 14, write: 16, draw: 18, work: 22, duty: 16, photo: 16,
};

// 这些状态不拿拐杖；其余状态下老人都会拄着拐杖
const CANE_STATES = new Set(['idle', 'wait', 'walk', 'talk']);
// 这些状态允许打伞（右手要拿工具/做手势的动作则自动收伞）
const UMBRELLA_STATES = new Set(['idle', 'wait', 'walk', 'run', 'talk', 'date', 'sit']);

function freshAnimState(seed) {
  const cur = {};
  for (const k of ANIM_KEYS) cur[k] = DEFAULT_TARGETS[k];
  return {
    state: '', t: 0, lastT: null,
    walkPhase: ((seed || 1) % 100) * 0.0628,
    bikePhase: 0,
    cur,
    face: { smile: 0.4, frown: 0, open: 0, browFrown: 0, browSad: 0, browLift: 0 },
    eyeY: 1,
  };
}

// 运行时换装：只把「上衣 / 裤子 / 鞋」槽位的顶点色重刷一遍（无需重建几何）
function paintSlot(ud, slot, color) {
  const c = colorOf(color);
  for (const m of ud.paintables || []) {
    const ranges = m.userData && m.userData.ranges;
    if (!ranges) continue;
    const attr = m.geometry.attributes.color;
    if (!attr) continue;
    let dirty = false;
    for (const r of ranges) {
      if (r.slot !== slot) continue;
      for (let i = r.start; i < r.end; i++) attr.setXYZ(i, c.r, c.g, c.b);
      dirty = true;
    }
    if (dirty) attr.needsUpdate = true;
  }
}

/**
 * 由 p.action / p.activity / p.journey / opts.moving 推断姿态状态。
 * 返回 { state, phaseTag, moving }。
 */
function resolvePoseState(p, opts) {
  const action = String(p.action || '');
  const act = p.activity && typeof p.activity === 'object' ? p.activity : null;
  const type = act?.type || '';
  const phase = act?.phase || '';
  const job = String(p.job || '');
  const explicitMoving = opts && opts.moving != null ? !!opts.moving : null;
  let inferredMove = ((!!p.path && !p.wait) || phase === 'walk' || /走向|前往|赶往|赶去/.test(action)) && p.inside == null;
  let moving = explicitMoving != null ? explicitMoving : inferredMove;
  let state = 'idle';
  let phaseTag = '';

  // —— 最高优先级：骑车 / 晕厥 / 急救 ——
  if (p.emergency) return { state: 'faint', phaseTag: '', moving: false };
  const bikeLike = p.journey?.mode === 'bike' || p.journey?.vehicle === 'bike'
    || /骑车|骑行|自行车|单车/.test(action) || opts?.ride === 'bike' || opts?.mode === 'bike';
  if (bikeLike) return { state: 'bike', phaseTag: '', moving: true };
  if (/晕厥|晕倒|昏迷|倒地|不省人事|失去意识/.test(action)) return { state: 'faint', phaseTag: '', moving: false };
  if (/急救|抢救|心肺复苏/.test(action)) {
    return { state: /医|护士|急救/.test(job) ? 'cpr' : 'faint', phaseTag: '', moving: false };
  }
  if (/睡觉|午睡|熟睡|准备睡觉/.test(action) && !moving && !(opts?.inside && opts?.canSleep === false)) return { state: 'sleep', phaseTag: '', moving: false };
  // —— AI 动作词表：更多生活动作（轮椅/如厕/小便/开车/蹲下/理货）映射到已有骨骼姿态 ——
  if (p.mobility==='wheelchair' && p.path || /轮椅/.test(action)) return { state: 'sit', phaseTag: 'wheelchair', moving: false };
  if (/蹲下|蹲着|蹲厕|蹲马桶|如厕|上厕所/.test(action)) return { state: 'squat', phaseTag: 'toilet', moving: false };
  if (/尿尿|小便|解手/.test(action)) return { state: 'idle', phaseTag: 'urinate', moving: false };
  if (p.journey?.phase === 'drive' || /开车|驾驶|驾车/.test(action)) return { state: 'sit', phaseTag: 'drive', moving: false };
  if (/整理货架|理货|补货|上架/.test(action)) return { state: 'work', phaseTag: 'restock', moving: false };

  // —— 1) p.activity：公园 / 湖边的固定活动 ——
  if (type === 'fish') {
    if (phase === 'cast' || phase === 'wait' || phase === 'reel' || phase === 'catch') {
      state = 'fish'; phaseTag = phase;
    } else if (phase === 'walk') state = 'walk';
    else if (phase === 'waiting') state = 'wait';
    else state = /走向/.test(action) ? 'walk' : 'fish', phaseTag = 'wait';
  } else if (type === 'swing') {
    state = phase === 'waiting' ? 'wait' : 'swing';
  } else if (type === 'jump') {
    state = phase === 'waiting' ? 'wait' : 'jump';
  } else if (type === 'kick') {
    state = phase === 'waiting' ? 'wait' : 'kick';
  } else if (type === 'sit') {
    state = phase === 'waiting' ? 'wait' : 'sit';
  } else if (type === 'stretch') {
    state = phase === 'waiting' ? 'wait' : 'stretch';
  } else if (type === 'visit') {
    if (phase === 'flower' || phase === 'kneel' || phase === 'bow' || phase === 'pray' || phase === 'cry') {
      state = phase; phaseTag = phase;
    } else if (phase === 'idle') {
      state = 'idle'; phaseTag = 'visit';
    } else state = 'idle';
  } else if (type === 'sell') {
    state = 'idle';
  } else {
    // —— 2) action 文案正则（按动作语义优先级） ——
    if (/打太极|太极/.test(action)) state = 'tai';
    else if (/瑜伽/.test(action)) state = 'yoga';
    else if (/深蹲/.test(action)) state = 'squat';
    else if (/跳舞|广场舞/.test(action)) state = 'dance';
    else if (/唱歌/.test(action)) state = 'sing';
    else if (/拍手歌|拍手/.test(action)) state = 'clap';
    else if (/拉琴|演奏|弹琴|吉他|吹口哨|哼/.test(action)) state = 'music';
    else if (/拍照/.test(action)) state = 'photo';
    else if (/写生|画画|绘画/.test(action)) state = 'draw';
    else if (/看书|阅读|读书|读报/.test(action)) state = 'read';
    else if (/书写|写字|记笔记|做笔记|写作业/.test(action)) state = 'write';
    else if (/伐木|砍树|挥斧/.test(action)) state = 'chop';
    else if (/采石|挥镐/.test(action)) state = 'mine';
    else if (/施工|建工|建造|工地|砌|装修|抡锤|搭建|修路/.test(action)) state = 'build';
    else if (/聊天|交谈|搭话|谈心|聊聊|闲聊|讲笑话|说笑/.test(action) || opts?.chatting) state = 'talk';
    else if (/约会|依偎|亲密|共度|伴侣|双人约会|拉帘/.test(action) || p.date != null) state = 'date';
    else if (/挥手|招手|打招呼|送别|告别/.test(action)) state = 'wave';
    else if (/祈祷|合十|祷告/.test(action)) state = 'pray';
    else if (/跪拜|跪/.test(action)) state = 'kneel';
    else if (/鞠躬/.test(action)) state = 'bow';
    else if (/献花/.test(action)) state = 'flower';
    else if (/哭泣|大哭|痛哭|落泪|悲伤|哀悼|怀念/.test(action)) state = 'cry';
    else if (/吃饭|聚餐|吃夜宵|吃早餐|吃午餐|吃晚餐|食堂|吃$/.test(action)) state = 'eat';
    else if (/喝咖啡|喝水|喝茶|小酌|饮料|喝$/.test(action)) state = 'drink';
    else if (/大扫除|扫地|打扫|清扫/.test(action)) state = 'sweep';
    else if (/拖地/.test(action)) state = 'mop';
    else if (/织毛衣/.test(action)) state = 'knit';
    else if (/缝补/.test(action)) state = 'sew';
    else if (/赛车|开黑|打游戏|下棋|打牌|看电视|手机|刷视频|坐下|歇一会|小憩/.test(action)) state = 'sit';
    else if (/坐着|坐在|歇息|小憩|休息片刻|打盹/.test(action)) state = 'sit';
    else if (/巡逻|站岗|出警|执勤|追捕|抓捕|灭火|救火|勘查|调查/.test(action)) state = 'duty';
    else if (/工作|上班|上课|值班|看诊|诊病|煮|做饭|烘焙|烹|制作|收银|理货|摆摊|卖|播种|采摘|挤奶|喂|浇|耕|训练|健身|锻炼/.test(action)) state = 'work';
    else if (/欢呼|加油|跳跃|蹦跳|跳绳|跳皮筋/.test(action)) state = 'jump';
    else if (/踢球|踢毽/.test(action)) state = 'kick';
    else if (/候车|候机|等候|排队|等车/.test(action)) state = 'wait';
    else if (/散步|慢走|漫步|闲逛|街头|走走|游荡|巡街|逛/.test(action)) state = 'walk';
    else if (/跑|奔/.test(action)) state = 'run';
    else if (/徒步|出发|走向|前往|赶往|去往/.test(action)) state = 'walk';
    else state = 'idle';
  }

  // —— 3) 行走优先：只要真的在移动，除特殊状态外一律切行走 / 奔跑（慢速移动绝不播跑步姿态！） ——
  const runLike = ((opts?.speed || 0) > 1.05 && /跑|奔|冲刺/.test(action)) || opts?.run === true;
  if (moving && !['faint', 'sleep', 'cpr'].includes(state)) {
    state = runLike ? 'run' : 'walk';
  } else if (explicitMoving === false && (state === 'walk' || state === 'run') && !(act && act.phase === 'walk')) {
    state = 'idle';
  }
  return { state, phaseTag, moving };
}

/** 两段式腿部 IK：把脚踝放到给定的世界高度 / 前后位置（用于骑车踩踏板、下蹲、太极） */
function solveLegIK(tg, side, targetWorldY, targetWorldZ, rigY, rigZ) {
  const ty = targetWorldY - rigY;       // rig 局部目标
  const tz = targetWorldZ - rigZ;
  const dy = ty - HIP_Y, dz = tz;
  const L = clamp(Math.hypot(dy, dz), Math.abs(THIGH - SHIN) + 0.04, THIGH + SHIN - 0.04);
  const phi = Math.atan2(dz, -dy);
  const cosG = clamp((THIGH * THIGH + L * L - SHIN * SHIN) / (2 * THIGH * L), -1, 1);
  const gamma = Math.acos(cosG);
  const phi1 = phi + gamma;             // 大腿向前抬（膝盖朝前）
  const kneeY = HIP_Y - THIGH * Math.cos(phi1);
  const kneeZ = Math.sin(phi1) * THIGH;
  const phi2 = Math.atan2(tz - kneeZ, -(ty - kneeY));
  const k = side < 0 ? 'L' : 'R';
  tg['leg' + k + 'X'] = -phi1;
  tg['knee' + k + 'X'] = phi1 - phi2;
}

function setArm(tg, side, x, z, elbowX, elbowZ = 0, y = 0) {
  if (side < 0) {
    tg.armLX = x; tg.armLY = y; tg.armLZ = z; tg.elbowLX = elbowX; tg.elbowLZ = elbowZ;
  } else {
    tg.armRX = x; tg.armRY = y; tg.armRZ = z; tg.elbowRX = elbowX; tg.elbowRZ = elbowZ;
  }
}

/** 表情目标：由心情 + 动作决定（微笑 / 皱眉 / 张嘴 / 闭眼） */
function faceFor(state, p, t, ud) {
  const mood = clamp(Number(p.mood ?? 55), 0, 100);
  let smile = clamp((mood - 50) / 42, 0, 1);
  let frown = clamp((44 - mood) / 26, 0, 1);
  let open = 0, browFrown = 0, browSad = 0, browLift = 0;
  let closed = false, squint = false;
  switch (state) {
    case 'sleep': case 'faint': closed = true; break;
    case 'cry':
      frown = 1; browSad = 1; squint = true;
      open = 0.42 + 0.2 * (0.5 + 0.5 * Math.sin(t * 9));
      break;
    case 'talk':
      smile = Math.max(smile, 0.55); open = 0.18 + 0.32 * Math.abs(Math.sin(t * 3.4));
      break;
    case 'date':
      smile = Math.max(smile, 0.85); browLift = 0.3;
      open = 0.1 + 0.2 * Math.max(0, Math.sin(t * 2.2));
      break;
    case 'wave':
      smile = Math.max(smile, 0.9); open = 0.22 + 0.22 * Math.abs(Math.sin(t * 4.2));
      break;
    case 'sing':
      smile = Math.max(smile, 0.55); browLift = 0.2;
      open = 0.55 + 0.34 * Math.sin(t * 6.0);
      break;
    case 'clap':
      smile = Math.max(smile, 0.9); open = 0.22 + 0.2 * Math.abs(Math.sin(t * 6.2));
      break;
    case 'dance':
      smile = Math.max(smile, 0.9); open = 0.22 + 0.2 * Math.abs(Math.sin(t * 4.4));
      break;
    case 'jump':
      smile = 1; browLift = 0.35; open = 0.38 + 0.2 * Math.abs(Math.sin(t * 3.2));
      break;
    case 'kick': smile = Math.max(smile, 0.6); open = 0.14; break;
    case 'music': smile = Math.max(smile, 0.65); open = 0.22 + 0.22 * Math.max(0, Math.sin(t * 2.3)); break;
    case 'chop': case 'mine': case 'build': case 'work': case 'duty':
      browFrown = 0.35; browLift = 0.1; break;
    case 'cpr': browFrown = 0.6; open = 0.1; break;
    case 'read': case 'write': case 'draw': smile = Math.max(smile * 0.7, 0.25); break;
    case 'eat': smile = Math.max(smile, 0.5); open = 0.12 + 0.35 * Math.max(0, Math.sin(t * 3.4)); break;
    case 'drink': open = 0.1 + 0.3 * Math.max(0, Math.sin(t * 2.6)); break;
    case 'pray': case 'kneel': case 'bow': case 'flower':
      smile = 0.3; squint = true; browSad = 0.2; break;
    case 'stretch': smile = Math.max(smile, 0.45); open = 0.16; break;
    case 'yoga': smile = 0.35; closed = true; break;
    case 'swing':
      smile = Math.max(smile, 0.85); open = 0.32 + 0.2 * Math.abs(Math.sin(t * 2.25));
      break;
  }
  if (ud.elder) smile *= 0.9;
  return { smile, frown, open: clamp(open, 0, 1), browFrown, browSad, browLift, closed, squint };
}

/** 为每种状态写入关节目标（写入 tg；随后由 animate 用 damp 平滑趋近） */
function computePoseTargets(tg, state, r, p, ud, t, timeSec, opts, anim) {
  const seed = ud.seed || 1;
  const elder = ud.elder ? 1 : 0;
  const child = ud.child || 0;
  const job = String(p.job || '');
  const action = String(p.action || '');
  const phaseTag = r.phaseTag || '';
  const sp = Math.max(0, Number(opts.speed) || 0);

  switch (state) {
    // ------------------------------------------------------------------ 站 / 等
    case 'idle':
    case 'wait': {
      const br = Math.sin(t * 1.55 + seed * 0.13);
      const sw = Math.sin(t * 0.62 + seed * 0.37);
      tg.rigX = sw * 0.35;
      tg.rigY = 0.12 + br * 0.16;
      tg.rigRZ = -sw * 0.016;
      tg.torsoRX = 0.035 + br * 0.012 + elder * 0.1;
      tg.torsoRZ = sw * 0.022;
      tg.headRY = Math.sin(t * 0.45 + seed * 1.3) * 0.22;
      tg.headRZ = Math.sin(t * 0.37 + seed) * 0.035;
      tg.headRX = 0.02 + br * 0.02 + elder * 0.1;
      tg.armLX = 0.03 + Math.sin(t * 1.15 + seed) * 0.06;
      tg.armRX = 0.03 - Math.sin(t * 1.15 + seed) * 0.06;
      tg.armLZ = -0.11 - br * 0.015;
      tg.armRZ = 0.11 + br * 0.015;
      tg.elbowLX = -0.22 - 0.05 * (0.5 + 0.5 * br);
      tg.elbowRX = -0.22 - 0.05 * (0.5 + 0.5 * br);
      tg.kneeLX = 0.06 + sw * 0.02;
      tg.kneeRX = 0.06 - sw * 0.02;
      if (child > 0.2 && state === 'idle') tg.rigY += Math.abs(Math.sin(t * 3.0 + seed)) * 0.3 * child;
      if (state === 'wait') {
        // 等车：抬手搭凉棚张望 + 小步挪动
        tg.armRX = -1.45 + Math.sin(t * 1.2) * 0.06;
        tg.armRZ = 0.55;
        tg.elbowRX = -1.75;
        tg.elbowRZ = 0.72;
        tg.headRY = Math.sin(t * 0.9 + seed) * 0.45;
        tg.torsoRY = Math.sin(t * 0.9) * 0.12;
        tg.rigX = Math.sin(t * 0.7) * 0.6;
      }
      break;
    }

    // ------------------------------------------------------------------ 行走
    case 'walk': {
      const ph = anim.walkPhase;
      const s = Math.sin(ph);
      // 支撑脚随身体前移等距后撤，摆动脚离地后再落下。
      tg.rigY = -1.05 + .47 * Math.sin(ph)**2;
      const armSwing = 0.46 * (1 - elder * 0.45);
      for (const side of [-1,1]) {
        const u = (ph / PI + (side > 0 ? 1 : 0)) % 2;
        const swing = u > 1;
        const z = swing ? -5.5 * Math.cos((u-1)*PI) : 5.5 - 11*u;
        solveLegIK(tg,side,1.9 + (swing ? 3.4*Math.sin((u-1)*PI) : 0),z,tg.rigY,0);
        const arm = z / 5.5 * armSwing;
        setArm(tg,side,arm,side*.13,-.28-.42*Math.max(0,-arm/armSwing));
      }
      tg.rigRZ = s * 0.024;
      tg.torsoRX = 0.07 + elder * 0.06;
      tg.torsoRY = s * 0.1;
      tg.torsoRZ = -s * 0.032;
      tg.headRY = -s * 0.06;
      tg.headRX = 0.02 + Math.sin(ph * 2) * 0.018 + elder * 0.07;
      tg.headRZ = s * 0.018;
      if (child > 0.2) tg.rigY += Math.abs(Math.sin(ph * 2)) * 0.16 * child;
      break;
    }

    // ------------------------------------------------------------------ 奔跑
    case 'run': {
      const ph = anim.walkPhase;
      const s = Math.sin(ph);
      const A = 0.96 * (1 - elder * 0.35) * (0.9 + child * 0.16);
      tg.legLX = -s * A; tg.legRX = s * A;
      tg.kneeLX = 0.22 + 1.32 * Math.max(0, -Math.sin(ph - 0.5));
      tg.kneeRX = 0.22 + 1.32 * Math.max(0, -Math.sin(ph + PI - 0.5));
      tg.rigY = 0.25 + 0.6 * Math.abs(Math.sin(ph + 0.3));
      tg.torsoRX = 0.22 + 0.05 * Math.abs(s);
      tg.torsoRY = s * 0.16; tg.torsoRZ = -s * 0.04;
      tg.headRX = -0.06; tg.headRY = -s * 0.05;
      tg.armLX = 0.25 + s * 0.82; tg.armRX = 0.25 - s * 0.82;
      tg.armLZ = -0.2; tg.armRZ = 0.2;
      tg.elbowLX = -1.35 - 0.25 * Math.max(0, -s);
      tg.elbowRX = -1.35 - 0.25 * Math.max(0, s);
      break;
    }

    // ------------------------------------------------------------------ 骑自行车（真实踩踏 IK）
    case 'bike': {
      const ph = anim.bikePhase;
      tg.rigY = 1.0; tg.rigZ = -5.2;
      tg.torsoRX = 0.42; tg.torsoRY = Math.sin(ph) * 0.03; tg.torsoRZ = Math.sin(ph) * 0.02;
      tg.headRX = -0.36; tg.headRY = Math.sin(ph * 0.5) * 0.05; tg.headRZ = -Math.sin(ph) * 0.02;
      tg.armLX = tg.armRX = -0.93;
      tg.armLZ = 0.05; tg.armRZ = -0.05;
      tg.elbowLX = tg.elbowRX = -0.51;
      const pedalR = 3.6, bbY = 7.0, bbZ = 0;
      for (const side of [-1, 1]) {
        const a = ph + (side > 0 ? 0 : PI);
        const py = bbY + Math.cos(a) * pedalR + 1.8;
        const pz = bbZ + Math.sin(a) * pedalR - 0.35;
        solveLegIK(tg, side, py, pz, tg.rigY, tg.rigZ);
        if (side < 0) tg.legLZ = -0.07; else tg.legRZ = 0.07;
      }
      break;
    }

    // ------------------------------------------------------------------ 坐姿（长椅 / 下棋 / 休息）
    case 'sit': {
      tg.rigY = -8.2; tg.rigZ = -0.4;
      tg.legLX = tg.legRX = -1.42;
      tg.kneeLX = tg.kneeRX = 1.42;
      tg.legLZ = -0.09; tg.legRZ = 0.09;
      tg.torsoRX = -0.04; tg.torsoRY = Math.sin(t * 0.5 + seed) * 0.08;
      tg.headRX = 0.04 + Math.sin(t * 0.8 + seed) * 0.04;
      tg.headRY = Math.sin(t * 0.5 + seed * 1.3) * 0.25;
      tg.armLX = tg.armRX = -0.2;
      tg.armLZ = -0.07; tg.armRZ = 0.07;
      tg.elbowLX = tg.elbowRX = -0.62;
      if (/棋|游戏|开黑/.test(action)) {
        // 下棋 / 打游戏：双手前伸
        setArm(tg, -1, -0.82, 0.22, -1.25, 0.3);
        setArm(tg, 1, -0.86 + 0.06 * Math.sin(t * 2.2), -0.22, -1.25 - 0.06 * Math.sin(t * 2.2), -0.3);
        tg.torsoRX = 0.16; tg.headRX = 0.28 + Math.sin(t * 1.1) * 0.03;
      }
      break;
    }

    // ------------------------------------------------------------------ 钓鱼（抛投 / 等待 / 收线 / 中鱼）
    case 'fish': {
      const ph = phaseTag || 'wait';
      tg.rigY = 0.1;
      tg.legLX = -0.08; tg.legRX = 0.06; tg.legLZ = -0.1; tg.legRZ = 0.1;
      tg.kneeLX = 0.16; tg.kneeRX = 0.14;
      tg.torsoRY = -0.16;
      if (ph === 'cast') {
        // 0~0.45s 举竿后引；0.45~0.85s 甩竿向前；之后保持
        let ax, ex, tx;
        if (t < 0.45) { const k = smooth(t / 0.45); ax = -0.8 + k * 1.35; ex = -0.9 - k * 0.2; tx = 0.16 - k * 0.12; }
        else if (t < 0.85) { const k = smooth((t - 0.45) / 0.4); ax = 0.55 - k * 1.85; ex = -1.1 + k * 0.45; tx = 0.04 + k * 0.2; }
        else { ax = -1.3; ex = -0.65; tx = 0.24; }
        tg.torsoRX = tx; tg.torsoRY = -0.06;
        tg.headRX = 0.04;
        setArm(tg, 1, ax, 0.02, ex, 0);
        setArm(tg, -1, -0.8 - 0.3 * Math.min(1, t / 0.6), 0.38, -1.0, 0.34);
      } else if (ph === 'reel') {
        tg.torsoRX = 0.2 + Math.sin(t * 8) * 0.02;
        tg.torsoRY = -0.12;
        tg.headRX = 0.08;
        setArm(tg, 1, -1.3 + 0.05 * Math.sin(t * 11), 0.02, -0.68 + 0.1 * Math.cos(t * 11), 0);
        setArm(tg, -1, -0.95 + 0.16 * Math.sin(t * 8), 0.4, -1.08, 0.34);
      } else if (ph === 'catch') {
        const u = clamp(t / 0.55, 0, 1);
        const lift = Math.sin(smooth(u) * PI);
        tg.torsoRX = 0.12 - lift * 0.2;
        tg.torsoRY = 0.06;
        tg.headRX = 0.04 - lift * 0.12;
        tg.rigY = 0.1 + lift * 0.5;
        setArm(tg, 1, -1.32 - lift * 0.55, 0.04, -0.68 - lift * 0.55, 0);
        setArm(tg, -1, -0.98 - lift * 0.4, 0.42, -1.08 - lift * 0.3, 0.34);
        tg.kneeLX = 0.16 + lift * 0.2; tg.kneeRX = 0.14 + lift * 0.2;
      } else {
        // wait：安静持竿，偶有轻微起伏
        tg.torsoRX = 0.15 + Math.sin(t * 1.1) * 0.012;
        tg.torsoRY = -0.12;
        tg.headRX = 0.1 + Math.sin(t * 0.8) * 0.025;
        tg.headRY = Math.sin(t * 0.4 + seed) * 0.14;
        setArm(tg, 1, -1.3 + Math.sin(t * 1.1) * 0.03, 0.02, -0.65, 0);
        setArm(tg, -1, -0.9 + Math.sin(t * 1.1 + 0.5) * 0.02, 0.38, -1.05, 0.34);
      }
      break;
    }

    // ------------------------------------------------------------------ 公园：秋千 / 蹦跳 / 踢球 / 伸展 / 瑜伽 / 太极 / 深蹲
    case 'swing': {
      const s = Math.sin(t * 2.25);
      tg.rigY = -5.9 + Math.abs(s) * 0.6;
      tg.rigZ = s * 2.6;
      tg.torsoRX = 0.05 - s * 0.06; tg.torsoRZ = s * 0.03;
      tg.headRX = -0.03 - s * 0.04; tg.headRY = s * 0.08;
      tg.armLX = tg.armRX = -1.9;
      tg.armLZ = -0.2; tg.armRZ = 0.2;
      tg.elbowLX = tg.elbowRX = -0.35;
      tg.legLX = tg.legRX = -0.62 + s * 0.5;
      tg.kneeLX = tg.kneeRX = 0.9 + Math.max(0, -s) * 0.35;
      tg.legLZ = -0.08; tg.legRZ = 0.08;
      break;
    }
    case 'jump': {
      const u = t * 3.2;
      const hop = Math.abs(Math.sin(u));
      tg.rigY = Math.pow(hop, 0.85) * (3.8 + child * 1.8);
      tg.rigX = Math.sin(t * 1.6) * 0.6;
      tg.torsoRX = -0.06; tg.headRX = -0.1 - hop * 0.08;
      tg.legLX = -0.28 * hop; tg.legRX = -0.2 * hop;
      tg.legLZ = -0.14 - 0.14 * hop; tg.legRZ = 0.14 + 0.14 * hop;
      tg.kneeLX = 0.12 + 0.62 * hop; tg.kneeRX = 0.12 + 0.66 * hop;
      tg.armLX = tg.armRX = -0.2;
      tg.armLZ = -2.15 - 0.35 * hop; tg.armRZ = 2.15 + 0.35 * hop;
      tg.elbowLX = -0.4 - 0.3 * hop; tg.elbowRX = -0.4 - 0.3 * hop;
      break;
    }
    case 'kick': {
      const u = (t * 0.95) % 1;
      let swing;
      if (u < 0.32) {
        const k = smooth(u / 0.32);
        tg.legRX = 0.52 * k; tg.kneeRX = 0.1 + 0.62 * k; swing = -0.35 * k;
      } else if (u < 0.58) {
        const k = smooth((u - 0.32) / 0.26);
        tg.legRX = 0.52 - 2.25 * k; tg.kneeRX = 0.72 - 0.56 * k; swing = -0.35 + 0.95 * k;
      } else {
        const k = smooth((u - 0.58) / 0.42);
        tg.legRX = -1.73 + 1.73 * k; tg.kneeRX = 0.16 + 0.1 * (1 - k); swing = 0.6 - 0.95 * k;
      }
      tg.torsoRX = 0.12 + swing * 0.22; tg.torsoRY = swing * 0.25; tg.torsoRZ = swing * 0.05;
      tg.headRX = 0.1; tg.rigY = 0.1 + Math.abs(swing) * 0.35;
      tg.legLX = 0.1; tg.legLZ = -0.06; tg.kneeLX = 0.22;
      tg.armLX = -0.55; tg.armLZ = -0.6 - swing * 0.3; tg.elbowLX = -0.9;
      tg.armRX = 0.35 + swing * 0.4; tg.armRZ = 0.52; tg.elbowRX = -0.55;
      break;
    }
    case 'stretch': {
      const s = Math.sin(t * 1.25);
      tg.rigY = 0.25 + 0.22 * Math.max(0, s);
      tg.torsoRX = -0.13 - 0.07 * s; tg.torsoRZ = s * 0.1; tg.torsoRY = s * 0.06;
      tg.headRX = -0.16; tg.headRZ = s * 0.05;
      tg.armLZ = -2.72 - 0.2 * s; tg.armRZ = 2.72 - 0.2 * s;
      tg.armLX = tg.armRX = -0.16;
      tg.elbowLX = tg.elbowRX = -0.2;
      tg.legLZ = -0.1; tg.legRZ = 0.1;
      break;
    }
    case 'yoga': {
      const s = Math.sin(t * 1.05);
      tg.rigY = -0.9; tg.rigX = s * 0.5;
      solveLegIK(tg, -1, 1.8, 0.25, tg.rigY, 0);
      solveLegIK(tg, 1, 1.8, 0.25, tg.rigY, 0);
      tg.legLZ = -0.18; tg.legRZ = 0.18;
      tg.torsoRZ = s * 0.13; tg.torsoRX = 0.03;
      tg.headRZ = -s * 0.06;
      tg.armLZ = -2.6 - 0.1 * s; tg.armRZ = 2.6 - 0.1 * s;
      tg.armLX = -0.28; tg.armRX = -0.28;
      tg.elbowLX = -0.28; tg.elbowRX = -0.28;
      tg.elbowLZ = 0.22; tg.elbowRZ = -0.22;
      break;
    }
    case 'tai': {
      const u = t * 1.1; const s = Math.sin(u), c = Math.cos(u);
      tg.rigY = -0.85 + Math.sin(u * 2) * 0.25;
      tg.rigX = s * 0.9;
      solveLegIK(tg, -1, 1.8, 0.25, tg.rigY, 0);
      solveLegIK(tg, 1, 1.8, 0.25, tg.rigY, 0);
      tg.legLZ = -0.14; tg.legRZ = 0.14;
      tg.torsoRZ = -s * 0.14; tg.torsoRX = 0.08; tg.torsoRY = s * 0.1;
      tg.headRY = s * 0.2; tg.headRX = 0.02;
      tg.armLX = -0.5 + s * 0.3; tg.armLZ = -0.95 - c * 0.5; tg.elbowLX = -1.1 + s * 0.3; tg.elbowLZ = 0.35;
      tg.armRX = -0.5 - s * 0.3; tg.armRZ = 0.95 - c * 0.5; tg.elbowRX = -1.1 - s * 0.3; tg.elbowRZ = -0.35;
      break;
    }
    case 'squat': {
      const u = 0.5 - 0.5 * Math.cos(t * 2.4);
      tg.rigY = -5.4 * u; tg.rigZ = -1.2 * u;
      tg.torsoRX = 0.12 + 0.3 * u; tg.headRX = -0.02 + 0.12 * u;
      solveLegIK(tg, -1, 1.8, 0.9, tg.rigY, tg.rigZ);
      solveLegIK(tg, 1, 1.8, 0.9, tg.rigY, tg.rigZ);
      tg.legLZ = -0.13; tg.legRZ = 0.13;
      tg.armLX = tg.armRX = -1.0 - 0.15 * u;
      tg.armLZ = -0.1; tg.armRZ = 0.1;
      tg.elbowLX = tg.elbowRX = -0.35;
      break;
    }

    // ------------------------------------------------------------------ 广场：跳舞 / 唱歌 / 拍手 / 演奏
    case 'dance': {
      const u = t * 4.4; const s = Math.sin(u);
      tg.rigX = s * 1.5;
      tg.rigY = 0.15 + Math.abs(Math.sin(u)) * 0.9;
      tg.rigRZ = s * 0.075;
      tg.torsoRZ = -s * 0.12; tg.torsoRY = Math.sin(u * 0.5) * 0.22; tg.torsoRX = 0.05;
      tg.headRZ = s * 0.12; tg.headRY = Math.sin(u * 0.5) * 0.2; tg.headRX = -0.02;
      tg.armLZ = -2.2 - 0.45 * Math.sin(u); tg.armLX = -0.25;
      tg.elbowLX = -0.8 - 0.4 * Math.sin(u + 0.6); tg.elbowLZ = 0.3;
      tg.armRZ = 2.2 + 0.45 * Math.sin(u + PI); tg.armRX = -0.25;
      tg.elbowRX = -0.8 - 0.4 * Math.sin(u + PI + 0.6); tg.elbowRZ = -0.3;
      tg.legLZ = -0.16 - Math.max(0, s) * 0.16; tg.legRZ = 0.16 + Math.max(0, -s) * 0.16;
      tg.kneeLX = 0.25 + Math.max(0, -s) * 0.35; tg.kneeRX = 0.25 + Math.max(0, s) * 0.35;
      break;
    }
    case 'sing': {
      const sw = Math.sin(t * 2.1);
      tg.rigRZ = sw * 0.04; tg.rigX = sw * 0.5; tg.rigY = 0.12 + Math.abs(Math.sin(t * 2.1)) * 0.15;
      tg.torsoRZ = -sw * 0.05; tg.torsoRX = 0.02; tg.torsoRY = sw * 0.08;
      tg.headRX = -0.06 + Math.sin(t * 2.1) * 0.05;
      tg.headRZ = sw * 0.09; tg.headRY = Math.sin(t * 1.05) * 0.15;
      // 右手拿麦靠近嘴边
      setArm(tg, 1, -1.32 + Math.sin(t * 2.1) * 0.05, -0.5, -1.95, -0.5);
      // 左手张开摆动
      setArm(tg, -1, -0.45 + Math.sin(t * 2.1) * 0.2, -0.85 - sw * 0.25, -0.95, 0.15);
      tg.legRZ = 0.08 + Math.max(0, sw) * 0.06;
      break;
    }
    case 'clap': {
      const c = 0.5 + 0.5 * Math.sin(t * 12.5);
      tg.armLX = tg.armRX = -1.02;
      tg.armLZ = 0.12 + 0.3 * c; tg.armRZ = -0.12 - 0.3 * c;
      tg.elbowLX = tg.elbowRX = -1.5;
      tg.elbowLZ = 0.55; tg.elbowRZ = -0.55;
      tg.rigY = 0.12 + c * 0.28;
      tg.headRX = -0.04; tg.headRZ = Math.sin(t * 6.2) * 0.04;
      tg.torsoRX = 0.05; tg.torsoRZ = Math.sin(t * 6.2) * 0.02;
      break;
    }
    case 'music': {
      const sw = Math.sin(t * 3.1);
      tg.rigX = sw * 0.6; tg.rigY = 0.12 + Math.abs(sw) * 0.2; tg.rigRZ = sw * 0.04;
      tg.torsoRX = 0.1; tg.torsoRZ = -sw * 0.05; tg.headRX = 0.06 + Math.sin(t * 2.5) * 0.07; tg.headRZ = 0.1;
      setArm(tg, -1, -1.15, 0.5, -1.5, 0.55);
      setArm(tg, 1, -0.78 + 0.18 * Math.sin(t * 6.2), -0.25, -1.5 + 0.22 * Math.sin(t * 6.2 + 0.6), -0.4);
      tg.legRZ = 0.1 + Math.abs(sw) * 0.08;
      tg.kneeRX = 0.12 + Math.abs(sw) * 0.16;
      break;
    }

    // ------------------------------------------------------------------ 劳动：伐木 / 采石 / 施工
    case 'chop': {
      const cyc = 1.75, u = (t % cyc) / cyc;
      let lift;
      if (u < 0.52) lift = smooth(u / 0.52);
      else if (u < 0.7) lift = 1 - smooth((u - 0.52) / 0.18);
      else lift = 0;
      const s = lift;
      tg.rigY = -0.35 - s * 0.15; tg.rigZ = -0.8 * s;
      tg.torsoRX = 0.52 - s * 0.44; tg.torsoRY = 0.16 - s * 0.2;
      tg.headRX = 0.22 - s * 0.14;
      tg.legLX = -0.13; tg.legRX = 0.16; tg.legLZ = -0.14; tg.legRZ = 0.14;
      tg.kneeLX = 0.28; tg.kneeRX = 0.24;
      setArm(tg, 1, -1.0 - s * 1.9, 0.06, -0.25 - s * 0.85, 0);
      setArm(tg, -1, -1.05 - s * 1.55, 0.5 - s * 0.25, -0.75 - s * 0.3, 0.4);
      break;
    }
    case 'mine': {
      const cyc = 1.5, u = (t % cyc) / cyc;
      let lift;
      if (u < 0.5) lift = smooth(u / 0.5);
      else if (u < 0.68) lift = 1 - smooth((u - 0.5) / 0.18);
      else lift = 0;
      const s = lift;
      tg.rigY = -0.5 - s * 0.15; tg.rigZ = -0.7 * s;
      tg.torsoRX = 0.58 - s * 0.46; tg.torsoRY = 0.1 - s * 0.14;
      tg.headRX = 0.25 - s * 0.16;
      tg.legLX = -0.16; tg.legRX = 0.2; tg.legLZ = -0.18; tg.legRZ = 0.18;
      tg.kneeLX = 0.34; tg.kneeRX = 0.28;
      setArm(tg, 1, -0.95 - s * 2.0, 0.06, -0.22 - s * 0.8, 0);
      setArm(tg, -1, -1.0 - s * 1.62, 0.5 - s * 0.25, -0.72 - s * 0.3, 0.4);
      break;
    }
    case 'build': {
      const u = (t * 0.95) % 1;
      const s = u < 0.42 ? smooth(u / 0.42) : 1 - smooth((u - 0.42) / 0.3);
      tg.rigY = 0.08; tg.torsoRX = 0.32 - s * 0.16; tg.torsoRY = -0.18 + s * 0.1;
      tg.headRX = 0.28 - s * 0.08;
      setArm(tg, 1, -1.0 - s * 1.3, 0.1, -1.1 - s * 0.5, 0);
      setArm(tg, -1, -0.8, 0.35, -1.25, 0.45);
      tg.legLX = -0.05; tg.legRX = 0.1; tg.legLZ = -0.1; tg.legRZ = 0.1;
      tg.kneeLX = 0.2; tg.kneeRX = 0.2;
      break;
    }

    // ------------------------------------------------------------------ 晕厥 / 睡觉 / 心肺复苏
    case 'faint': {
      // 仰面平躺：rig 绕 X 轴 -90°，头朝 -z，面朝 +y；位置抬高让后背贴地
      tg.rigRX = -PI / 2 + 0.02;
      tg.rigY = 5.3 + Math.sin(timeSec * 1.4) * 0.06;
      tg.rigZ = 19.6; tg.rigX = 0.2;
      tg.torsoRX = -0.02; tg.headRX = -0.12; tg.headRZ = 0.22; tg.headRY = 0.12;
      setArm(tg, -1, 0.25, -1.02, -0.22, 0);
      setArm(tg, 1, 0.1, 1.12, -0.38, 0);
      tg.legLX = -0.06; tg.legLZ = -0.16; tg.kneeLX = 0.3;
      tg.legRX = 0.08; tg.legRZ = 0.1; tg.kneeRX = 0.12;
      break;
    }
    case 'sleep': {
      tg.rigRX = -PI / 2 + 0.02;
      tg.rigY = 5.3 + Math.sin(timeSec * 1.15) * 0.07;
      tg.rigZ = 19.2; tg.rigX = 0.1;
      tg.torsoRX = 0.02; tg.headRX = -0.06; tg.headRZ = 0.26; tg.headRY = 0.1;
      setArm(tg, -1, -0.5, 0.55, -1.4, 0.55);
      setArm(tg, 1, -0.35, -0.45, -1.25, -0.5);
      tg.legLX = -0.22; tg.legLZ = -0.08; tg.kneeLX = 0.55;
      tg.legRX = 0.05; tg.legRZ = 0.08; tg.kneeRX = 0.25;
      break;
    }
    case 'cpr': {
      const pz = 0.5 + 0.5 * Math.sin(t * 6.5);
      tg.rigY = -9.2; tg.rigZ = 2.4;
      tg.legLX = tg.legRX = 0.2;
      tg.kneeLX = tg.kneeRX = 1.68;
      tg.legLZ = -0.22; tg.legRZ = 0.22;
      tg.torsoRX = 0.78 + pz * 0.12;
      tg.headRX = 0.25;
      setArm(tg, -1, -1.05 - pz * 0.1, 0.22, -0.25, 0.1);
      setArm(tg, 1, -1.05 - pz * 0.1, -0.22, -0.25, -0.1);
      break;
    }

    // ------------------------------------------------------------------ 祭扫：献花 / 跪拜 / 鞠躬 / 祈祷 / 哭泣
    case 'flower': {
      tg.rigY = -0.12;
      tg.torsoRX = 0.32 + Math.sin(t * 1.2) * 0.03; tg.headRX = 0.36;
      setArm(tg, 1, -1.1, -0.28, -0.9, -0.3);
      setArm(tg, -1, -1.0, 0.32, -1.0, 0.45);
      tg.legLX = -0.06; tg.legRX = 0.05; tg.legLZ = -0.07; tg.legRZ = 0.07;
      tg.kneeLX = 0.16; tg.kneeRX = 0.14;
      break;
    }
    case 'kneel': {
      const bow = 0.5 + 0.5 * Math.sin(t * 1.35 - 0.6);
      tg.rigY = -9.0; tg.rigZ = 0.8;
      tg.legLX = tg.legRX = 0.18; tg.kneeLX = tg.kneeRX = 1.66;
      tg.legLZ = -0.14; tg.legRZ = 0.14;
      tg.torsoRX = 0.48 + bow * 0.5;
      tg.headRX = 0.3 + bow * 0.25;
      setArm(tg, -1, -0.75 - bow * 0.2, 0.32, -1.15, 0.55);
      setArm(tg, 1, -0.75 - bow * 0.2, -0.32, -1.15, -0.55);
      break;
    }
    case 'bow': {
      const cyc = 2.8, u = (t % cyc) / cyc;
      const k = u < 0.28 ? smooth(u / 0.28) : u < 0.62 ? 1 : 1 - smooth((u - 0.62) / 0.28);
      tg.torsoRX = 0.08 + k * 0.95;
      tg.rigZ = -k * 1.8; tg.rigY = -k * 0.25;
      tg.headRX = 0.05 + k * 0.25;
      setArm(tg, -1, -0.35 - k * 0.45, 0.28, -0.7 - k * 0.5, 0.35);
      setArm(tg, 1, -0.35 - k * 0.45, -0.28, -0.7 - k * 0.5, -0.35);
      break;
    }
    case 'pray': {
      const br = Math.sin(t * 1.2);
      tg.torsoRX = 0.14 + br * 0.02; tg.headRX = 0.2 + br * 0.04;
      tg.headRZ = Math.sin(t * 0.5) * 0.03;
      setArm(tg, -1, -0.72, 0.55, -1.85, 0.9);
      setArm(tg, 1, -0.72, -0.55, -1.85, -0.9);
      tg.elbowLX = -1.85; tg.elbowRX = -1.85;
      break;
    }
    case 'cry': {
      const sob = Math.sin(t * 10.5);
      tg.torsoRX = 0.24 + sob * 0.035; tg.headRX = 0.32 + sob * 0.03; tg.headRZ = Math.sin(t * 1.3) * 0.05;
      tg.rigY = 0.05 + Math.abs(sob) * 0.12;
      setArm(tg, -1, -1.3, 0.55, -2.0, 0.8);
      setArm(tg, 1, -1.3, -0.55, -2.0, -0.8);
      tg.legLZ = -0.05; tg.legRZ = 0.05; tg.kneeLX = 0.1; tg.kneeRX = 0.1;
      break;
    }

    // ------------------------------------------------------------------ 社交：聊天 / 约会 / 挥手
    case 'talk': {
      const g = Math.sin(t * 2.3);
      const h = Math.sin(t * 0.9 + seed);
      tg.torsoRY = h * 0.12; tg.torsoRX = 0.05 + Math.sin(t * 1.7) * 0.02;
      tg.headRX = 0.09 + Math.sin(t * 2.0) * 0.1;
      tg.headRY = Math.sin(t * 1.1 + seed) * 0.25;
      tg.headRZ = Math.sin(t * 1.5) * 0.06;
      tg.armRX = -0.55 - Math.max(0, g) * 0.5;
      tg.armRZ = 0.3 + Math.max(0, g) * 0.35;
      tg.elbowRX = -1.2 - Math.max(0, g) * 0.45; tg.elbowRZ = -0.25;
      tg.armLX = 0.02 + Math.sin(t * 1.2) * 0.05; tg.armLZ = -0.13; tg.elbowLX = -0.3;
      tg.rigX = h * 0.4; tg.rigY = 0.12 + Math.abs(Math.sin(t * 1.55)) * 0.1;
      // 每隔几秒轻轻举手挥一下
      const wv = Math.pow(Math.max(0, Math.sin(t * 0.6 + 1.2)), 10);
      if (wv > 0.02) {
        tg.armRX = -0.35;
        tg.armRZ = 0.3 + wv * 1.55;
        tg.elbowRX = -1.2;
        tg.elbowRZ = 0.35 + Math.sin(t * 11) * 0.32 * wv;
      }
      break;
    }
    case 'date': {
      const g = Math.sin(t * 1.6);
      tg.torsoRY = Math.sin(t * 0.7) * 0.1; tg.torsoRZ = Math.sin(t * 0.8) * 0.05;
      tg.headRX = 0.1 + Math.sin(t * 1.3) * 0.08;
      tg.headRY = Math.sin(t * 0.9) * 0.2;
      tg.headRZ = 0.13 + Math.sin(t * 1.3) * 0.06;
      tg.rigX = Math.sin(t * 0.8) * 0.5; tg.rigY = 0.1 + Math.abs(Math.sin(t * 1.5)) * 0.12;
      setArm(tg, -1, -0.75 + g * 0.12, 0.42, -0.8 - g * 0.1, 0.22);
      setArm(tg, 1, -0.75 - g * 0.12, -0.42, -0.8 + g * 0.12, -0.22);
      break;
    }
    case 'wave': {
      const w = Math.sin(t * 9.5);
      tg.armRX = -0.35; tg.armRZ = 2.28 + Math.sin(t * 2) * 0.06; tg.elbowRX = -0.35;
      tg.elbowRZ = 0.32 + w * 0.36;
      tg.armLX = 0.03; tg.armLZ = -0.11; tg.elbowLX = -0.22;
      tg.torsoRZ = 0.06; tg.headRZ = 0.1; tg.headRX = -0.02;
      tg.rigY = 0.12 + Math.abs(Math.sin(t * 3.2)) * 0.25;
      tg.torsoRX = 0.02;
      break;
    }

    // ------------------------------------------------------------------ 阅读 / 书写 / 写生 / 工作 / 执勤 / 拍照
    case 'read': {
      tg.rigY = 0.1 + Math.sin(t * 1.3) * 0.05;
      tg.torsoRX = 0.12 + Math.sin(t * 1.1) * 0.015;
      tg.headRX = 0.36 + Math.sin(t * 0.9) * 0.035;
      tg.headRY = Math.sin(t * 0.45 + seed) * 0.12; tg.headRZ = Math.sin(t * 0.6) * 0.03;
      setArm(tg, -1, -0.66, 0.34, -1.48, 0.38);
      setArm(tg, 1, -0.66, -0.34, -1.48, -0.38);
      tg.legLZ = -0.04; tg.legRZ = 0.04;
      break;
    }
    case 'write': {
      tg.torsoRX = 0.22; tg.rigY = 0.1;
      tg.headRX = 0.4 + Math.sin(t * 1.2) * 0.03; tg.headRY = -0.05;
      setArm(tg, -1, -0.72, 0.36, -1.5, 0.42);
      setArm(tg, 1, -0.86 - 0.05 * Math.sin(t * 6.2), -0.24, -1.55 + 0.07 * Math.sin(t * 6.2 + 0.8), -0.52);
      break;
    }
    case 'draw': {
      tg.torsoRX = 0.12; tg.rigY = 0.1;
      tg.headRX = 0.2; tg.headRY = -0.12 + Math.sin(t * 0.7) * 0.08;
      setArm(tg, -1, -0.82, 0.42, -1.5, 0.44);
      setArm(tg, 1, -0.9 + 0.1 * Math.sin(t * 3.4), -0.28, -1.38 + 0.12 * Math.sin(t * 3.4 + 1.0), -0.42);
      break;
    }
    case 'work': {
      const style = /教师|老师|教授/.test(job) ? 'teach' : /医|护士|大夫/.test(job) ? 'medical' : /厨|烘焙|面点/.test(job) ? 'chef' : 'generic';
      tg.rigY = 0.12;
      if (style === 'teach') {
        tg.torsoRY = -0.1 + Math.sin(t * 0.8) * 0.08; tg.torsoRX = 0.06;
        tg.headRX = 0.02; tg.headRY = -0.15 + Math.sin(t * 0.7) * 0.15;
        setArm(tg, 1, -1.25 + Math.sin(t * 1.6) * 0.12, 0.32, -1.1 + Math.sin(t * 1.9) * 0.2, 0.2);
        setArm(tg, -1, -0.58, 0.3, -1.38, 0.36);
      } else if (style === 'medical') {
        tg.torsoRX = 0.14; tg.headRX = 0.24;
        setArm(tg, -1, -0.78, 0.28, -1.28, 0.36);
        setArm(tg, 1, -0.82 + 0.05 * Math.sin(t * 2.2), -0.28, -1.32 + 0.06 * Math.sin(t * 2.2), -0.36);
      } else if (style === 'chef') {
        tg.torsoRX = 0.24; tg.headRX = 0.28;
        setArm(tg, -1, -0.86 + 0.12 * Math.sin(t * 5.4), 0.16, -1.2 + 0.15 * Math.sin(t * 5.4 + 0.4), 0.3);
        setArm(tg, 1, -0.86 - 0.12 * Math.sin(t * 5.4), -0.16, -1.2 - 0.15 * Math.sin(t * 5.4 + 0.4), -0.3);
      } else {
        tg.torsoRX = 0.24 + Math.sin(t * 1.8) * 0.02;
        tg.headRX = 0.28 + Math.sin(t * 1.1) * 0.03;
        setArm(tg, -1, -0.65, 0.28, -1.2, 0.3);
        setArm(tg, 1, -0.75 + 0.12 * Math.sin(t * 4.2), -0.15, -1.25 + 0.2 * Math.sin(t * 4.2 + 0.4), -0.25);
      }
      break;
    }
    case 'duty': {
      if (/消防|救火|灭火/.test(job) || /灭火|救火/.test(action)) {
        // 端水枪扑救
        const rec = Math.sin(t * 13);
        tg.rigX = rec * 0.18; tg.rigZ = -0.5; tg.torsoRX = 0.22;
        tg.headRX = 0.04;
        setArm(tg, -1, -0.9, 0.24, -0.5, 0.18);
        setArm(tg, 1, -0.86, -0.24, -0.45, -0.18);
        tg.legLX = -0.14; tg.legRX = 0.16; tg.legLZ = -0.12; tg.legRZ = 0.12;
        tg.kneeLX = 0.26; tg.kneeRX = 0.24;
      } else {
        const look = Math.sin(t * 0.55);
        tg.torsoRY = look * 0.25; tg.headRY = Math.sin(t * 0.7) * 0.5; tg.headRX = -0.02;
        tg.rigX = Math.sin(t * 0.5) * 0.4; tg.rigY = 0.12 + Math.sin(t * 1.5) * 0.1;
        setArm(tg, 1, -0.18, 0.2, -1.35, 0.25);
        setArm(tg, -1, 0.04, -0.12, -0.25, 0);
      }
      break;
    }
    case 'photo': {
      tg.torsoRX = 0.03; tg.headRX = 0.05; tg.rigY = 0.12;
      setArm(tg, -1, -1.32, 0.34, -1.78, 0.72);
      setArm(tg, 1, -1.32, -0.34, -1.78, -0.72);
      break;
    }

    // ------------------------------------------------------------------ 生活：吃 / 喝 / 扫地 / 拖地 / 织补
    case 'eat': {
      const m = Math.max(0, Math.sin(t * 3.4));
      tg.rigY = 0.12; tg.torsoRX = 0.14; tg.headRX = 0.22 + m * 0.06;
      setArm(tg, 1, -0.9 - m * 0.65, -0.3, -1.55 - m * 0.45, -0.45 - m * 0.2);
      setArm(tg, -1, -0.66, 0.34, -1.35, 0.42);
      break;
    }
    case 'drink': {
      const m = Math.max(0, Math.sin(t * 2.6));
      tg.rigY = 0.12;
      tg.torsoRX = 0.05 - m * 0.05; tg.headRX = 0.02 - m * 0.14;
      setArm(tg, 1, -1.0 - m * 0.55, -0.38, -1.6 - m * 0.5, -0.55);
      setArm(tg, -1, 0.02, -0.12, -0.22, 0);
      break;
    }
    case 'sweep':
    case 'mop': {
      const u = t * 4.4; const s = Math.sin(u);
      tg.rigY = 0.12;
      tg.torsoRX = 0.24 + 0.05 * Math.abs(s); tg.torsoRY = s * 0.24; tg.torsoRZ = s * 0.04;
      tg.headRX = 0.28; tg.headRY = -s * 0.14;
      tg.armLX = -0.95 + s * 0.12; tg.armLZ = 0.36; tg.elbowLX = -0.95; tg.elbowLZ = 0.32;
      tg.armRX = -0.72 + s * 0.18; tg.armRZ = 0.1; tg.elbowRX = -0.72; tg.elbowRZ = 0;
      tg.legLX = -0.08; tg.legRX = 0.06; tg.kneeLX = 0.16; tg.kneeRX = 0.16;
      break;
    }
    case 'knit': {
      const s = Math.sin(t * 7);
      tg.torsoRX = 0.1; tg.headRX = 0.34; tg.headRZ = 0.05; tg.rigY = 0.1;
      setArm(tg, -1, -0.6, 0.36, -1.5, 0.5);
      setArm(tg, 1, -0.6, -0.36, -1.5, -0.5);
      tg.elbowLX += s * 0.12; tg.elbowRX -= s * 0.12;
      break;
    }
    case 'sew': {
      const s = Math.sin(t * 8.5);
      tg.torsoRX = 0.2; tg.headRX = 0.36; tg.rigY = 0.1;
      setArm(tg, -1, -0.66, 0.34, -1.45, 0.45);
      setArm(tg, 1, -0.8 + s * 0.08, -0.28, -1.5 + s * 0.12, -0.5);
      break;
    }
    default:
      break;
  }
}

// ============================================================================
// 六、animatePerson3D：状态机 + 平滑关节 + 道具 / 钓鱼线 / 自行车驱动
// ============================================================================
const _av1 = new THREE.Vector3();
const _av2 = new THREE.Vector3();

const BIKE_COLS = ['#3b7fbf', '#c4553f', '#4a9b7d', '#d5a13c', '#7d6bc4'];

/** 给正在骑车的人懒挂一辆 3D 自行车（也用于 p.journey.mode === 'bike'） */
function makeBikeMount(ud) {
  const bike = createVehicle3D('bike', BIKE_COLS[(ud.seed || 1) % BIKE_COLS.length]);
  bike.name = 'personBike';
  bike.visible = true;
  const root = ud.root || (ud.bodyWrap && ud.bodyWrap.parent) || ud.groundProps;
  if (root) root.add(bike);
  return bike;
}

/**
 * 人物每帧动画入口。
 * @param {THREE.Group} group createPerson3D 返回的对象
 * @param {object} p 后端居民对象（读 p.action / p.activity / p.journey / p.mood …）
 * @param {number} timeSec 全局时间（秒）
 * @param {number} dt 帧间隔（秒）
 * @param {object} [opts] { moving, speed, night, weather, umbrella, inside, run, ride }
 */
export function animatePerson3D(group, p, timeSec, dt, opts) {
  if (!group || !group.userData) return;
  const ud = group.userData;
  opts = opts && typeof opts === 'object' ? opts : {};
  p = p && typeof p === 'object' ? p : {};
  timeSec = Number.isFinite(timeSec) ? timeSec : 0;
  dt = Number.isFinite(dt) ? clamp(dt, 0.0005, 0.05) : 1 / 60;
  if (!ud.anim) ud.anim = freshAnimState(ud.seed || 1);
  if (ud.kind === 'stroller') { animateStroller(group, p, timeSec, dt, opts); return; }
  if (!ud.body || !ud.torso) return;

  const anim = ud.anim;
  const sp = Math.max(0, Number(opts.speed) || 0);

  // 换装（仅当渲染器传来带 wear 的新 outfit 结果时）：只重刷上衣主色，不重建几何
  if (typeof p.wear === 'string' && p.wear) {
    const want = resolveTopColor(p, p.wear);
    const wantHex = hexOf(want);
    if (wantHex !== ud.cloth.top) {
      paintSlot(ud, 'top', want);
      ud.cloth.top = wantHex;
      ud.cloth.wear = p.wear;
    }
  }

  // ---------- 状态解析（只在状态改变时重置本地计时，不重置关节 → 平滑过渡） ----------
  const r = resolvePoseState(p, opts);
  let state = r.state;
  if (r.phaseTag !== 'wheelchair') {
    if (opts.transfer) state = opts.transfer;
    else if (!opts.moving && opts.listening) state = 'idle';
    else if (!opts.moving && opts.speech && (opts.chatting || ['talk','wait','idle'].includes(state))) {
      state = /你好|再见|回见|拜拜|招呼|早安|晚安/.test(opts.speech) ? 'wave' : 'talk';
    }
  }
  if (opts.seated && state === 'idle') state = 'sit';
  const key = state + (r.phaseTag ? ':' + r.phaseTag : '');
  if (anim.state !== key) { anim.state = key; anim.t = 0; } else anim.t += dt;
  const t = anim.t;
  ud.state = state;

  // 步态 / 踩踏相位连续累积，速度变化时不会跳帧
  // 每圈是两步。用脚底实际走过的模型距离驱动相位，停下时不原地踏步。
  const travel = (opts.distance ?? sp * dt * 18) / (group.scale.x * ud.bodyWrap.scale.x);
  if (state === 'walk' || state === 'run') anim.walkPhase += TAU * travel / (state === 'run' ? 40 : 22);
  if (state === 'bike') anim.bikePhase += TAU * travel / 52;

  // ---------- 1) 计算关节目标 ----------
  const tg = Object.assign({}, DEFAULT_TARGETS);
  computePoseTargets(tg, state, r, p, ud, t, timeSec, opts, anim);

  if (state==='talk' && opts.speech) {
    if (/谢谢|感谢|抱歉|对不起/.test(opts.speech)) {
      tg.torsoRX=.19; tg.headRX=.21+.13*Math.sin(t*4);
    } else if (/不行|不对|不是|别这样|不要/.test(opts.speech)) tg.headRY=.32*Math.sin(t*6);
    else if (/[?？]/.test(opts.speech)) { tg.headRZ=.18; tg.elbowLX=-1.45; tg.armLZ=-.56; }
    else if (/[！!]|太好|开心/.test(opts.speech)) { tg.armLX=-1.1; tg.armLZ=-.72; tg.elbowLX=-.9; }
  }
  if (opts.seated && ['eat', 'drink', 'read', 'write', 'talk', 'wave', 'knit', 'sew'].includes(state)) {
    tg.rigY = -8.2; tg.legLX = tg.legRX = -1.42; tg.kneeLX = tg.kneeRX = 1.42;
  }
  hideAllProps(ud);
  if (state === 'eat') ensureProp(ud,'bowl',u=>makeRoomDish(u,false)).g.visible = true;
  if (state === 'drink') ensureProp(ud,'cup',u=>makeRoomDish(u,true)).g.visible = true;
  if (state === 'sit' && /手机|刷视频/.test(p.action || '')) {
    ensureProp(ud, 'phone', makePhone).g.visible = true;
    tg.headRX = .43;
    tg.armRX = -.72; tg.armRZ = -.21; tg.elbowRX = -1.46;
  }
  if(opts.listening&&!opts.moving)tg.headRX=.08+.09*Math.sin(t*4);
  if(opts.carrying && r.phaseTag!=='wheelchair'){
    const bag=ensureProp(ud,'shoppingBag',u=>{
      const b=new PaintPart();
      b.box('#c39154',0,-5,0,4.4,6,5);
      for(const z of [-1.4,1.4])b.box('#815c39',0,-1,z,.48,2.8,.52);
      const mesh=b.mesh(PROP_MAT);
      u.handL.add(mesh);
      return mesh;
    });
    bag.visible=true;
    tg.armLX=.09;tg.armLZ=-.28;tg.elbowLX=-.26;
    bag.rotation.set(.17,0,.28);
  }
  if(state==='board' || state==='exit'){
    const progress=opts.transferProgress;
    const seated=state==='board'?progress:1-progress;
    const step=Math.sin(progress*Math.PI);
    tg.torsoRX=.42*seated;
    tg.rigY=-3.2*seated;
    tg.legLX=-.64*seated;tg.kneeLX=.95*seated;
    tg.legRX=-.64*seated;tg.kneeRX=.95*seated;
    if(state==='board'){tg.legLX-=.55*step;tg.kneeLX+=.45*step}
    else {tg.legRX-=.55*step;tg.kneeRX+=.45*step}
    setArm(tg,1,-.85*seated,.48*seated,-.58*seated);
  }
  if (r.phaseTag==='wheelchair') {
    const chair=ensureProp(ud,'chair',makeWheelchair);
    chair.g.visible=true;
    chair.wheels.rotation.x+=travel/7;
    tg.armLX=tg.armRX=-.38; tg.elbowLX=tg.elbowRX=-.87;
  }

  // ---------- 2) 道具显隐 + 专属目标姿态 ----------
  const job = String(p.job || '');
  const teacher = /教师|老师|教授/.test(job);
  let bookPose = null;
  let wantBook = false;
  switch (state) {
    case 'chop': ensureProp(ud, 'axe', makeAxe).g.visible = true; break;
    case 'mine': ensureProp(ud, 'pick', makePick).g.visible = true; break;
    case 'build': ensureProp(ud, 'hammer', makeHammer).g.visible = true; break;
    case 'flower': ensureProp(ud, 'flower', makeFlower).g.visible = true; break;
    case 'read': wantBook = true; bookPose = [0, 29.75, 8.05, -0.95, 0, 0, 1.0]; break;
    case 'write': wantBook = true; bookPose = [-2.3, 28.7, 7.3, -0.72, 0.2, 0.06, 0.95]; ensureProp(ud, 'pen', makePen).g.visible = true; break;
    case 'draw': wantBook = true; bookPose = [0.2, 30.5, 8.7, -0.36, -0.16, 0, 1.08]; ensureProp(ud, 'pen', makePen).g.visible = true; break;
    case 'photo': ensureProp(ud, 'camera', makeCamera).g.visible = true; break;
    case 'sweep': ensureProp(ud, 'broom', u => makeSwab(u, false)).g.visible = true; break;
    case 'mop': ensureProp(ud, 'mop', u => makeSwab(u, true)).g.visible = true; break;
    case 'kick': ensureProp(ud, 'ball', makeBall).g.visible = true; break;
    case 'sing': ensureProp(ud, 'mic', makeMic).g.visible = true; break;
    case 'work':
      if (teacher) { wantBook = true; bookPose = [-3.5, 29.1, 7.0, -0.82, 0.32, 0.14, 0.95]; }
      break;
  }
  if (wantBook && bookPose) {
    const bk = ensureProp(ud, 'book', makeBook).g;
    bk.visible = true;
    bk.position.set(bookPose[0], bookPose[1], bookPose[2]);
    bk.rotation.set(bookPose[3], bookPose[4], bookPose[5]);
    bk.scale.setScalar(bookPose[6]);
  }

  // ---------- 3) 雨伞 / 拐杖（会覆盖右臂目标，必须放在 damp 之前） ----------
  const rainW = [2, 3, 7].includes(Number(opts.weather));
  let umbOn = p.umbrella != null ? !!p.umbrella : (opts.umbrella != null ? !!opts.umbrella : rainW);
  if (!UMBRELLA_STATES.has(state)) umbOn = false;
  let umb = null;
  if (umbOn) {
    umb = ensureProp(ud, 'umbrella', makeUmbrella).g;
    umb.visible = true;
    ud.umbrella = umb;
    // 右手举伞（手臂自然下垂略前伸，手正好在伞柄位置）
    tg.armRX = -.34; tg.armRY = 0; tg.armRZ = .14; tg.elbowRX = -1.32; tg.elbowRZ = 0;
    if (state === 'walk') tg.armRX += Math.sin(anim.walkPhase) * 0.025;
  }
  const cane = ud.cane;
  const caneOn = !!cane && CANE_STATES.has(state) && !umbOn;
  if (cane) cane.visible = caneOn;
  if (caneOn) {
    // 右手拄拐：微屈肘，拐杖顶端贴住手心
    tg.armRX = -0.11; tg.armRY = 0; tg.armRZ = 0.11; tg.elbowRX = -0.27; tg.elbowRZ = 0;
  }

  if (state === 'walk' && !umbOn && !caneOn) {
    if (p.usingPhone && p.path && !p.duty) {
      ensureProp(ud,'phone',makePhone).g.visible = true;
      tg.headRX = .44; tg.headRY = .15;
      tg.armRX = -.72; tg.armRZ = -.21; tg.elbowRX = -1.46;
      tg.torsoRX = .13;
    } else if (p.energy < 30) {
      tg.torsoRX += .14; tg.headRX += .19; tg.armRX *= .58; tg.armLX *= .58;
    } else if ((p.id + Math.floor(timeSec / 4)) % 5 === 0) {
      tg.headRY += .46 * Math.sin(timeSec * 1.6);
      tg.torsoRY += tg.headRY * .22;
    }
  }

  // ---------- 4) 平滑趋近 + 写回关节 ----------
  const lambda = ANIM_LAMBDA[state] || 16;
  const k = anim.t < 0.28 ? 16 : lambda;
  const cur = anim.cur;
  for (let i = 0; i < ANIM_KEYS.length; i++) {
    const kk = ANIM_KEYS[i];
    const target = Number.isFinite(tg[kk]) ? tg[kk] : DEFAULT_TARGETS[kk];
    cur[kk] = damp(cur[kk], target, k, dt);
  }
  const rig = ud.body, torso = ud.torso, head = ud.head;
  rig.position.set(cur.rigX, cur.rigY, cur.rigZ);
  rig.rotation.set(cur.rigRX, cur.rigRY, cur.rigRZ);
  torso.rotation.set(cur.torsoRX, cur.torsoRY, cur.torsoRZ);
  head.rotation.set(cur.headRX, cur.headRY, cur.headRZ);
  ud.armL.rotation.set(cur.armLX, cur.armLY, cur.armLZ);
  ud.armR.rotation.set(cur.armRX, cur.armRY, cur.armRZ);
  ud.elbowL.rotation.set(cur.elbowLX, 0, cur.elbowLZ);
  ud.elbowR.rotation.set(cur.elbowRX, 0, cur.elbowRZ);
  ud.legL.rotation.set(cur.legLX, 0, cur.legLZ);
  ud.legR.rotation.set(cur.legRX, 0, cur.legRZ);
  ud.kneeL.rotation.x = cur.kneeLX;
  ud.kneeR.rotation.x = cur.kneeRX;

  if(state==='walk'){
    // 以较低鞋底为支撑，抵消关节平滑带来的垂直漂移。
    const sole=(hip,knee)=>HIP_Y-THIGH*Math.cos(hip)-10.9*Math.cos(hip+knee)-3.25*Math.abs(Math.sin(hip+knee));
    rig.position.y=-Math.min(sole(cur.legLX,cur.kneeLX),sole(cur.legRX,cur.kneeRX));
  }
  // ---------- 5) 表情：眨眼 / 眉毛 / 嘴型 ----------
  const f = faceFor(state, p, t, ud);
  const af = anim.face;
  af.smile = damp(af.smile, f.smile, 14, dt);
  af.frown = damp(af.frown, f.frown, 14, dt);
  af.open = damp(af.open, f.open, 26, dt);
  af.browFrown = damp(af.browFrown, f.browFrown, 14, dt);
  af.browSad = damp(af.browSad, f.browSad, 14, dt);
  af.browLift = damp(af.browLift, f.browLift, 14, dt);

  let eyeTarget = 1;
  if (f.closed) eyeTarget = 0.08;
  else if (f.squint) eyeTarget = 0.56;
  else {
    const bt = (timeSec * 0.82 + (ud.seed % 53) * 0.117) % 3.6;
    eyeTarget = bt < 0.13 ? 0.1 : 1;
  }
  anim.eyeY = damp(anim.eyeY, eyeTarget, 34, dt);
  ud.eyes.scale.y = anim.eyeY;

  const browL = ud.browL, browR = ud.browR;
  browL.rotation.z = -0.36 * af.frown + 0.3 * af.browSad - 0.05 * af.smile;
  browR.rotation.z = 0.36 * af.frown - 0.3 * af.browSad + 0.05 * af.smile;
  browL.position.y = 6.28 + 0.24 * af.browLift + 0.07 * af.smile;
  browR.position.y = 6.28 + 0.24 * af.browLift + 0.07 * af.smile;

  const mp = ud.mouthParts;
  if (mp) {
    if (af.open > 0.12) {
      mp.open.visible = true; mp.smile.visible = false; mp.frown.visible = false;
      const o = Math.min(1, af.open);
      mp.open.scale.set(0.84 + 0.28 * o, 0.4 + 1.0 * o, 1);
    } else if (af.frown > 0.32) {
      mp.open.visible = false; mp.smile.visible = false; mp.frown.visible = true;
      mp.frown.scale.set(0.85 + 0.25 * af.frown, 1, 1);
    } else {
      mp.open.visible = false; mp.smile.visible = true; mp.frown.visible = false;
      const sm = clamp(af.smile, 0, 1);
      mp.smile.scale.set(0.66 + 0.46 * sm, 0.7 + 0.42 * sm, 1);
    }
  }

  // ---------- 6) 雨伞 / 拐杖微摆 ----------
  if (umb) {
    ud.handR.getWorldPosition(umb.position);
    ud.accessory.worldToLocal(umb.position);
    umb.rotation.x = -.18 + (state === 'walk' ? Math.sin(anim.walkPhase) * 0.032 : Math.sin(timeSec * 1.1) * 0.02);
    umb.rotation.z = .19 + Math.sin(timeSec * 0.8) * 0.018;
  }
  if (cane && caneOn) {
    cane.rotation.x = -0.1 + (state === 'walk' ? Math.sin(anim.walkPhase) * 0.07 : Math.sin(timeSec * 1.2) * 0.014);
    cane.rotation.z = 0.02;
  }

  // ---------- 7) 自行车：懒挂载 + 车轮 / 曲柄转动 ----------
  let bike = null;
  if (state === 'bike') {
    bike = ud.bike;
    if (!bike) { bike = makeBikeMount(ud); ud.bike = bike; }
    bike.visible = true;
    const wr = dt * clamp(5.2 + sp * 0.28, 5.5, 9.5) * 1.35;
    const whs = bike.userData.wheels;
    if (whs) for (const w of whs) w.rotation.z -= wr;
    const crank = bike.userData.crank;
    if (crank) crank.rotation.x = anim.bikePhase;
  } else if (ud.bike) {
    ud.bike.visible = false;
  }

  // ---------- 8) 踢球：足球的抛物线轨迹 ----------
  if (state === 'kick') {
    const pr = ud.props.ball;
    if (pr && pr.g) {
      const u = (t * 0.95) % 1;
      let bz = 6.2, by = 2.3, spin = 0;
      if (u >= 0.32) {
        if (u < 0.7) {
          const kk2 = smooth((u - 0.32) / 0.38);
          bz = 6.2 + kk2 * 19; by = 2.3 + Math.sin(kk2 * PI) * 4.2; spin = kk2 * 13;
        } else { bz = 25.2; by = 2.3; spin = 13; }
      }
      pr.g.position.set(1.9, by, bz);
      pr.g.rotation.x = -spin;
    }
  }

  // ---------- 9) 扫把 / 拖把：贴着双手，左右来回摆 ----------
  const swab = state === 'sweep' ? ud.props.broom : state === 'mop' ? ud.props.mop : null;
  if (swab && swab.g) {
    const s = Math.sin(t * 4.4);
    swab.g.position.set(5.3, 28.2, 8.0);
    swab.g.rotation.set(-0.16 + s * 0.1, s * 0.34, -0.08);
  }

  // ---------- 10) 钓鱼：鱼线 / 浮漂 / 涟漪 / 跃鱼（由鱼竿尖端的真实位置驱动） ----------
  if (state === 'fish') {
    const rodP = ensureProp(ud, 'rod', makeRod);
    rodP.g.visible = true;
    const fr = ensureProp(ud, 'fishRig', makeFishRig);
    group.updateMatrixWorld(true);
    rodP.tip.getWorldPosition(_av1);
    group.worldToLocal(_av1);
    const tx = _av1.x, ty = _av1.y, tz = _av1.z;
    const baseZ = Math.max(tz + 10, 22);
    const bx = tx * 0.55;
    let bobX = bx, bobY = 0.85, bobZ = baseZ, castU = 1;
    if (r.phaseTag === 'cast') {
      const u = smooth(clamp(t / 1.05, 0, 1));
      castU = u;
      bobX = lerp(tx * 0.7, bx, u);
      bobZ = lerp(tz * 0.55 + 3, baseZ, u);
      bobY = lerp(ty * 0.55, 0.85, u) + Math.sin(u * PI) * 8.0;
    } else if (r.phaseTag === 'reel') {
      const u = clamp(t / 2.6, 0, 1);
      bobZ = baseZ - u * 9;
      bobY = 0.85 + Math.sin(t * 9) * 0.35;
      bobX = bx - u * 2;
    } else if (r.phaseTag === 'catch') {
      const u = clamp(t / 0.9, 0, 1);
      bobY = 0.85 + Math.sin(u * PI) * 6.2;
      bobZ = baseZ - u * 2.5;
    } else {
      bobY = 0.85 + Math.sin(timeSec * 2.6 + bx) * 0.22;
    }
    // 鱼线：单位圆柱按两端点拉伸 + 朝向
    const dx = bobX - tx, dy = bobY - ty, dz = bobZ - tz;
    const len = Math.hypot(dx, dy, dz) || 1;
    fr.line.visible = true;
    fr.line.position.set((tx + bobX) / 2, (ty + bobY) / 2, (tz + bobZ) / 2);
    fr.line.scale.set(0.055, len, 0.055);
    fr.line.quaternion.setFromUnitVectors(UP, _av2.set(dx / len, dy / len, dz / len));
    // 浮漂
    fr.bob.visible = true;
    fr.bob.position.set(bobX, bobY, bobZ);
    fr.bob.rotation.z = Math.sin(timeSec * 3.1) * 0.12;
    // 水面涟漪（抛竿落水后出现）
    const onWater = r.phaseTag !== 'cast' || castU > 0.82;
    fr.ripple.visible = onWater;
    if (onWater) {
      const rr = (timeSec * 0.9) % 1;
      const sc = 0.55 + rr * 1.7;
      fr.ripple.position.set(bobX, 0.32, bobZ);
      fr.ripple.scale.set(sc, sc, 1);
      fr.ripple.rotation.z = timeSec * 0.4;
    }
    // 中鱼：浮漂被拖起 + 小鱼跃出水面
    const fishOn = r.phaseTag === 'catch' && t < 1.5;
    fr.fish.visible = fishOn;
    if (fishOn) {
      const u = clamp(t / 0.9, 0, 1);
      fr.fish.position.set(bobX + Math.sin(t * 11) * 1.2, 1.0 + Math.sin(u * PI) * 7.2, bobZ + 0.6);
      fr.fish.rotation.set(0, Math.sin(t * 9) * 0.25, Math.sin(t * 12) * 0.45);
    }
  } else if (ud.props.fishRig) {
    const fr = ud.props.fishRig;
    fr.line.visible = false; fr.bob.visible = false; fr.ripple.visible = false; fr.fish.visible = false;
  }

  anim.lastT = timeSec;
  return;
}

/** 婴儿车动画：推车时车轮滚动、车身轻颠、挂饰摇摆、宝宝点头 */
function animateStroller(group, p, timeSec, dt, opts) {
  const ud = group.userData;
  const anim = ud.anim;
  const sp = Math.max(0, Number(opts.speed) || 0);
  const moving = !!opts.moving;
  anim.walk = anim.walk == null ? (moving ? 1 : 0) : damp(anim.walk, moving ? 1 : 0, 6, dt);
  const w = anim.walk;
  const freq = clamp(5.2 + sp * 0.22, 5.5, 9.5);
  anim.phase = (anim.phase || 0) + dt * freq * w;
  const ph = anim.phase;
  const ang = dt * freq * w;
  for (const wh of ud.wheels) wh.rotation.z -= ang * 1.55;
  ud.body.position.y = w * Math.abs(Math.sin(ph * 1.9)) * 0.55 + Math.sin(timeSec * 1.7) * 0.12;
  ud.body.rotation.z = Math.sin(ph) * 0.025 * w;
  ud.baby.position.y = 15.9 + Math.abs(Math.sin(ph * 1.9 + 0.6)) * 0.22 * w + Math.sin(timeSec * 1.5) * 0.08;
  ud.baby.rotation.x = 0.04 + Math.sin(timeSec * 1.3) * 0.03 + w * 0.03 * Math.sin(ph * 2);
  ud.toy.rotation.z = Math.sin(timeSec * 2.8 + ph * 0.8) * (0.22 + 0.28 * w);
  ud.toy.rotation.x = Math.sin(timeSec * 2.1) * 0.14;
  ud.state = 'stroller';
  anim.lastT = timeSec;
}

// ============================================================================
// 七、车辆：12 类乘用车（含圆顶迷你、海豚流线、超跑、旅行、行政、豪华、SUV、掀背、皮卡）/ 警车 / 救护车 / 消防车 / 货车 / 公交 / 出租 / 自行车
//    createVehicle3D(kind, color) → THREE.Group（车头朝 +z，原点在车底中心）
//    userData.wheels: 可绕 rotation.z 自转的车轮组；crank 供自行车踩踏
// ============================================================================
export function createVehicle3D(kind = 'sedan', color = '#c4553f') {
  const g = new THREE.Group();
  g.name = 'vehicle-' + kind;
  const wheels = [], frontWheels = [];
  const bodyColor = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#c4553f';
  const dark = '#25292e', chrome = '#b8c0c8', pane = '#6f9db5';
  const part = new PaintPart();

  /** 车轮：外层 wrap 旋转 -90° 让轮轴朝向左右；spin 绕局部 Z 自转（wheels 数组就是 spin） */
  const addWheel = (x, y, z, r, thick) => {
    const wrap = new THREE.Group(); wrap.position.set(x, y, z); wrap.rotation.y = -PI / 2;
    g.add(wrap);
    const spin = new THREE.Group(); wrap.add(spin);
    const b = new PaintPart();
    b.torus(dark, 0, 0, 0, r - thick * .42, thick * .42, { radial: 6, tubular: 18 });
    b.cyl(chrome, 0, 0, 0, r * .58, r * .58, thick * .72, { rx: PI / 2, seg: 12 });
    b.cyl('#7a838b', 0, 0, 0, r * .25, r * .25, thick * .9, { rx: PI / 2, seg: 8 });
    for (let i = 0; i < 4; i++) b.box('#eef2f4', 0, 0, 0, r * 1.05, thick * .26, .3, { rz: i * PI / 4 });
    spin.add(b.mesh(PROP_MAT, { shadow: false }));
    wheels.push(spin);
    if (z > 0) frontWheels.push(wrap);
    return spin;
  };

  const glass = (b, x, y, z, w, h, d) => b.box(pane, x, y, z, w, h, d, {});
  const lamps = (frontZ, y, halfW, backZ) => {
    const fm = new THREE.MeshStandardMaterial({ color: '#fff8d6', roughness: 0.35, emissive: '#ffe99c', emissiveIntensity: .9 });
    const tm = new THREE.MeshStandardMaterial({ color: '#ff3b30', roughness: 0.35, emissive: '#ff281e', emissiveIntensity: .55 });
    // 柔光渐变车灯地面光锥（夜晚自动点亮，绝不生硬发黄）
    if (!createVehicle3D._beamTex) {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
      const cx = cv.getContext('2d');
      const gr = cx.createLinearGradient(32, 0, 32, 128);
      gr.addColorStop(0, 'rgba(255,248,214,0.68)');
      gr.addColorStop(0.45, 'rgba(255,244,200,0.24)');
      gr.addColorStop(1, 'rgba(255,240,190,0)');
      cx.fillStyle = gr;
      cx.beginPath(); cx.moveTo(22, 0); cx.lineTo(42, 0); cx.lineTo(62, 128); cx.lineTo(2, 128); cx.closePath(); cx.fill();
      createVehicle3D._beamTex = new THREE.CanvasTexture(cv);
    }
    const beamMat = new THREE.MeshBasicMaterial({
      map: createVehicle3D._beamTex, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.PlaneGeometry(13, 38);
    beamGeo.rotateX(-PI / 2);
    for (const sx of [-halfW, halfW]) {
      const hl = new THREE.Mesh(UNIT_BOX(), fm); hl.scale.set(3.6, 2.2, 1.1); hl.position.set(sx, y, frontZ); g.add(hl);
      const tl = new THREE.Mesh(UNIT_BOX(), tm); tl.scale.set(3.8, 1.9, 1.1); tl.position.set(sx, y, backZ); g.add(tl);
      const bm = new THREE.Mesh(beamGeo, beamMat); bm.position.set(sx * 0.85, 0.95, frontZ + 19); bm.renderOrder = 3; g.add(bm);
    }
    g.headMat = fm; g.tailMat = tm; g.headBeamMat = beamMat;
    return { fm, tm, beamMat };
  };

  if (kind === 'bike') {
    const c = bodyColor;
    const rear = addWheel(0, 5.15, -9.4, 5.1, 1.15); rear.parent.position.x = 0;
    // 后轮放在 z=-9.4、前轮 z=9.4；但车轮 wrap 的 x 为 0（自行车轮在中间平面）
    addWheel(0, 5.15, 9.4, 5.1, 1.15);
    // 车架三角
    part.tube(c, [0, 5.2, -9.4], [0, 13.8, -4.3], 0.55, 0.5, { seg: 7 });
    part.tube(c, [0, 5.2, -9.4], [0, 7.0, 0], 0.5, 0.5, { seg: 7 });
    part.tube(c, [0, 13.8, -4.3], [0, 7.0, 0], 0.6, 0.55, { seg: 7 });
    part.tube(c, [0, 13.8, -4.3], [0, 14.6, 4.7], 0.5, 0.46, { seg: 7 });
    part.tube(c, [0, 7.0, 0], [0, 14.6, 4.7], 0.58, 0.5, { seg: 7 });
    part.tube('#aeb8c2', [0, 5.2, 9.4], [0, 14.6, 4.7], 0.42, 0.42, { seg: 6 });
    // 车把 / 座垫 / 货架
    part.tube('#40464d', [-6.4, 16.8, 5.0], [6.4, 16.8, 5.0], 0.42, 0.42, { seg: 6 });
    part.box('#2f3237', 0, 15.5, -4.3, 5.6, 1.4, 8.2, { rx: -0.08 });
    part.box('#7f8a94', 0, 15.0, -9.8, 7.2, .55, 5.0, {});
    // 挡泥板（弧形小段）
    part.torus(c, 0, 5.15, -9.4, 5.65, .5, { arc: Math.PI * .72, rx: 0, rz: .2, radial: 4, tubular: 12 });
    // 链罩 / 脚踏曲柄
    const crank = new THREE.Group(); crank.position.set(0, 7.0, 0); g.add(crank);
    const armB = new PaintPart();
    armB.box('#9aa5af', 0, 2.2, 0, 1.1, 4.4, .7); armB.box('#9aa5af', 0, -2.2, 0, 1.1, 4.4, .7);
    armB.box('#3c4248', 3.0, 4.4, 1.0, 4.4, .7, 2.2); armB.box('#3c4248', -3.0, -4.4, -1.0, 4.4, .7, 2.2);
    crank.add(armB.mesh(PROP_MAT, { shadow: false }));
    const chain = new THREE.Group(); chain.position.set(0, 7.0, 0); g.add(chain);
    const cb = new PaintPart();
    cb.torus('#5f6a73', 0, 0, 0, 2.5, .35, { radial: 5, tubular: 16 });
    cb.cyl('#7c8792', 0, 0, 0, 1.5, 1.5, 1.4, { rx: PI / 2, seg: 8 });
    chain.add(cb.mesh(PROP_MAT, { shadow: false }));
    // 车灯 / 车铃
    const bl = new THREE.Mesh(UNIT_SPHERE(8, 6), solid('#ffe7a4', { emissive: '#ffd56e', ei: .75 }));
    bl.scale.set(1.25, 1.25, 1.0); bl.position.set(0, 13.4, 10.9); g.add(bl);
    g.userData = { wheels, frontWheels, crank, kind, headMats: [], beacons: [] };
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  if (kind === 'police' || kind === 'taxi') {
    const body = kind === 'taxi' ? '#f3c74a' : '#f5f7fa';
    part.box(body, 0, 9.7, 0, 20, 6.8, 38);
    part.box(body, 0, 14.6, -2.6, 17.4, 7.2, 19);
    part.box(kind === 'taxi' ? '#2b3d49' : '#2f5f8f', 0, 17.6, -2.5, 15.6, 1.0, 16.4);
    glass(part, 0, 14.6, 7.1, 13.6, 5.2, 1.2);
    glass(part, 0, 14.6, -12.1, 13.8, 5.0, 1.2);
    for (const sx of [-8.3, 8.3]) glass(part, sx, 14.7, -2.6, 1.0, 4.6, 15.4);
    for (const sx of [-8.6, 8.6]) part.box(kind === 'taxi' ? '#2c3d45' : '#2b537a', sx, 8.4, 0, .55, 1.8, 34);
    addWheel(-9.2, 4.3, -11.5, 4.2, 2.5); addWheel(9.2, 4.3, -11.5, 4.2, 2.5);
    addWheel(-9.2, 4.3, 11.5, 4.2, 2.5); addWheel(9.2, 4.3, 11.5, 4.2, 2.5);
    if (kind === 'police') {
      const red = new THREE.MeshStandardMaterial({ color: '#ff3b30', roughness: 0.35, emissive: '#ff3b30', emissiveIntensity: .9 });
      const blue = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35, emissive: '#3b82f6', emissiveIntensity: .9 });
      const b1 = new THREE.Mesh(UNIT_BOX(), red); b1.scale.set(5.2, 2.2, 3.4); b1.position.set(-3.1, 19.7, -3.4); g.add(b1);
      const b2 = new THREE.Mesh(UNIT_BOX(), blue); b2.scale.set(5.2, 2.2, 3.4); b2.position.set(3.1, 19.7, -3.4); g.add(b2);
      part.box('#244266', 0, 11.0, 0, 20.4, 1.6, 33);
      g.userData = { wheels, frontWheels, kind, beacons: [red, blue], headMats: [] };
    } else {
      part.box('#f9f0c5', 0, 20.1, -2.6, 8.5, 2.6, 4.2);
      g.userData = { wheels, frontWheels, kind, beacons: [], headMats: [] };
    }
    lamps(19.1, 9.8, 7.2, -19.1);
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  if (kind === 'ambulance') {
    part.box('#fafbfc', 0, 12.0, -2.0, 22, 15.5, 32);
    part.box('#fafbfc', 0, 9.7, 16.0, 20.4, 8.4, 12);
    glass(part, 0, 11.0, 22.2, 16.6, 4.2, .9);
    for (const sx of [-11.05, 11.05]) {
      part.box('#e1453a', sx, 13.8, -2, .35, 3.0, 11);   // 红十字横条
      part.box('#e1453a', sx, 13.8, -2, .35, 9.0, 3.2);  // 红十字竖条
      glass(part, sx, 16.5, 6.6, .7, 4.6, 6.0);
    }
    part.box('#3974a8', 0, 19.5, 12.0, 18, 1.2, 12);
    addWheel(-9.8, 4.5, -12.5, 4.4, 2.6); addWheel(9.8, 4.5, -12.5, 4.4, 2.6);
    addWheel(-9.8, 4.5, 12.5, 4.4, 2.6); addWheel(9.8, 4.5, 12.5, 4.4, 2.6);
    const red = new THREE.MeshStandardMaterial({ color: '#ff3b30', roughness: 0.35, emissive: '#ff3b30', emissiveIntensity: .9 });
    const blue = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35, emissive: '#3b82f6', emissiveIntensity: .9 });
    const b1 = new THREE.Mesh(UNIT_BOX(), red); b1.scale.set(4.6, 2.4, 3.6); b1.position.set(-3, 21.0, 6); g.add(b1);
    const b2 = new THREE.Mesh(UNIT_BOX(), blue); b2.scale.set(4.6, 2.4, 3.6); b2.position.set(3, 21.0, 6); g.add(b2);
    lamps(22.3, 8.8, 7.2, -18.4);
    g.userData = { wheels, frontWheels, kind, beacons: [red, blue] };
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  if (kind === 'firetruck') {
    part.box('#cc382d', 0, 14.0, -2, 24, 16, 44);
    part.box('#b52f26', 0, 15.0, 20, 23, 12, 14);
    glass(part, 0, 17.4, 27.05, 18.6, 5.4, .9);
    for (const sx of [-12.1, 12.1]) part.box('#f2d34f', sx, 11.3, -4, .4, 2.4, 40);
    // 云梯（两轨 + 横档）
    for (const sx of [-2.6, 2.6]) part.box('#d1d7dc', sx, 25.6, -4, 1.0, 1.0, 34);
    for (let i = -6; i <= 6; i++) part.box('#aeb6bd', 0, 25.6, -4 + i * 2.5, 6.2, .5, .8);
    part.box('#8d959b', 0, 23.9, -4, 7.4, 1.2, 40);
    // 水罐 + 警灯
    part.cyl('#9a2a24', 0, 22.5, -16, 5.0, 5.0, 16, { rz: PI / 2, seg: 12 });
    addWheel(-10.6, 5.0, -15, 5.0, 2.8); addWheel(10.6, 5.0, -15, 5.0, 2.8);
    addWheel(-10.6, 5.0, -3, 5.0, 2.8); addWheel(10.6, 5.0, -3, 5.0, 2.8);
    addWheel(-10.6, 5.0, 22, 4.6, 2.8); addWheel(10.6, 5.0, 22, 4.6, 2.8);
    const red = new THREE.MeshStandardMaterial({ color: '#ff3b30', roughness: 0.35, emissive: '#ff3b30', emissiveIntensity: .9 });
    const blue = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35, emissive: '#3b82f6', emissiveIntensity: .9 });
    const b1 = new THREE.Mesh(UNIT_BOX(), red); b1.scale.set(4.8, 2.4, 3.6); b1.position.set(-3.2, 22.2, 11); g.add(b1);
    const b2 = new THREE.Mesh(UNIT_BOX(), blue); b2.scale.set(4.8, 2.4, 3.6); b2.position.set(3.2, 22.2, 11); g.add(b2);
    lamps(27.15, 11.5, 8.4, -24.15);
    g.userData = { wheels, frontWheels, kind, beacons: [red, blue] };
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  if (kind === 'bus') {
    part.box('#3f86b6', 0, 14.5, 0, 23, 19, 54);
    part.box('#eef3f5', 0, 21.2, 0, 23.4, 3.8, 54.5);
    for (let i = -4; i <= 4; i++) for (const sx of [-11.6, 11.6]) glass(part, sx, 15.7, i * 5.1, .5, 5.4, 4.0);
    glass(part, 0, 16, 27.1, 20.0, 6.2, .8); glass(part, 0, 16, -27.1, 20.0, 5.6, .8);
    part.box('#285173', 0, 5.0, 0, 23.2, 3.0, 52);
    addWheel(-10.4, 4.8, -17, 4.8, 2.8); addWheel(10.4, 4.8, -17, 4.8, 2.8);
    addWheel(-10.4, 4.8, 17, 4.8, 2.8); addWheel(10.4, 4.8, 17, 4.8, 2.8);
    lamps(27.2, 7.2, 8.3, -27.2);
    g.userData = { wheels, frontWheels, kind, beacons: [] };
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  if (kind === 'truck') {
    part.box('#e8edf1', 0, 11.0, 15.5, 21, 14, 16);
    glass(part, 0, 14.8, 23.6, 17.2, 5.4, .8);
    part.box('#3d6e92', 0, 7.8, 15.5, 21.3, 2.2, 15);
    part.box('#a87a4b', 0, 14.5, -11, 22.5, 16.5, 30);
    part.box('#8d623a', 0, 22.8, -11, 22.8, 1.3, 30.4);
    for (const sx of [-11.4, 11.4]) part.box('#7d552f', sx, 14.0, -11, .5, 3.2, 28);
    addWheel(-9.9, 4.7, -18, 4.6, 2.7); addWheel(9.9, 4.7, -18, 4.6, 2.7);
    addWheel(-9.9, 4.7, -7.5, 4.6, 2.7); addWheel(9.9, 4.7, -7.5, 4.6, 2.7);
    addWheel(-9.9, 4.5, 16.5, 4.4, 2.5); addWheel(9.9, 4.5, 16.5, 4.4, 2.5);
    lamps(23.6, 9.2, 7.2, -26.1);
    g.userData = { wheels, frontWheels, kind, beacons: [] };
    g.add(part.mesh(VEHICLE_MAT));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  const style = ['dome', 'dolphin', 'ferrari', 'audi_wagon', 'benz', 'rolls', 'chery_suv', 'kia_hatch', 'pickup', 'suv', 'wagon', 'sedan'].includes(kind) ? kind : 'sedan';
  const shadowBody = shadeHex(bodyColor, -.16), deepBody = shadeHex(bodyColor, -.34), lightBody = shadeHex(bodyColor, .42);
  const addFour = (frontZ, rearZ, r = 4.2, thick = 2.45, halfW = 9.0) => {
    addWheel(-halfW, r, rearZ, r, thick); addWheel(halfW, r, rearZ, r, thick);
    addWheel(-halfW, r, frontZ, r, thick); addWheel(halfW, r, frontZ, r, thick);
  };
  const belt = (sx, y, z, len, color = chrome) => part.box(color, sx, y, z, .24, .28, len, {});

  if (style === 'dome') {
    // MINI 风格紧凑圆角车：短机舱、直立梯形座舱与整块对比车顶；车顶是完整平面，不再出现圆形补片。
    part.prism(bodyColor, 0, 9.0, 0, 19.6, 6.0, 35.8, 19.0, 33.8, {});
    part.ell(bodyColor, 0, 9.0, 17.0, 8.9, 3.0, .92, { seg: 16, rings: 8 });
    part.ell(bodyColor, 0, 9.0, -17.0, 8.9, 3.0, .92, { seg: 16, rings: 8 });
    part.box(shadowBody, 0, 5.95, 0, 18.6, 1.0, 33.4, {});
    part.prism(bodyColor, 0, 14.1, -1.8, 17.2, 5.9, 22.4, 14.6, 16.6, { topShift: -.25 });
    part.prism(shadowBody, 0, 17.2, -2.0, 14.8, .42, 17.0, 14.2, 16.0, {});
    part.box(pane, 0, 14.55, 9.22, 13.2, 4.05, .72, { rx: -.22 });
    part.box(pane, 0, 14.45, -12.95, 13.3, 3.9, .72, { rx: .18 });
    for (const sx of [-8.25, 8.25]) {
      part.box(pane, sx, 14.5, 2.5, .68, 3.9, 5.45, {});
      part.box(pane, sx, 14.5, -4.35, .68, 3.9, 5.45, {});
      part.box(bodyColor, sx * 1.01, 14.5, -.9, .72, 4.05, .55, {});
      part.box(bodyColor, sx * 1.11, 13.45, 5.5, 1.8, 1.0, 1.2, {});
      belt(sx < 0 ? -9.86 : 9.86, 11.65, -.1, 26.0);
    }
    // 圆角小格栅、三横条与圆形灯组位置，保留 MINI 的紧凑表情但不放真实车标。
    part.box('#27343b', 0, 9.15, 17.7, 8.2, 3.15, .34, {});
    for (const y of [8.25, 9.15, 10.05]) part.box(chrome, 0, y, 17.9, 7.2, .2, .16, {});
    part.box(chrome, 0, 6.3, 17.75, 13.2, .9, .9, {});
    part.box(chrome, 0, 6.3, -17.75, 13.2, .9, .9, {});
    addFour(11.25, -11.15, 4.2, 2.5, 8.85);
    lamps(18.1, 9.3, 7.0, -18.1);
  } else if (style === 'dolphin') {
    // 海豚式流线两厢：海洋美学曲面、悬浮深色车顶和短前后悬。
    part.prism(bodyColor, 0, 9.2, -.2, 19.8, 6.0, 37.5, 19.2, 35.4, { topShift: -.2 });
    part.ell(bodyColor, 0, 9.2, 18.45, 9.0, 2.95, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.2, -18.55, 9.0, 2.95, 1.0, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 14.3, -3.2, 16.4, 5.8, 25.5, 12.8, 17.4, { topShift: -1.8 });
    part.prism(shadeHex(bodyColor, -.42), 0, 17.22, -5.0, 11.7, .28, 13.6, 10.9, 11.8, {});
    part.box(pane, 0, 14.55, 6.9, 13.1, 4.4, .95, { rx: -.55 });
    part.box(pane, 0, 14.45, -14.0, 13.4, 4.1, .95, { rx: .50 });
    for (const sx of [-8.25, 8.25]) {
      part.box(pane, sx, 14.55, -3.2, .7, 4.1, 16.2, {});
      part.box(dark, sx * 1.012, 14.55, -3.5, .75, 4.2, .48, {});
      belt(sx < 0 ? -9.75 : 9.75, 11.15, -.2, 30.5);
    }
    part.box(chrome, 0, 6.3, 18.95, 13.2, .65, 1.0, {});
    part.box(chrome, 0, 6.3, -19.0, 13.2, .65, 1.0, {});
    addFour(12.1, -12.2, 4.15, 2.4, 8.9);
    lamps(18.95, 9.75, 7.05, -18.9);
  } else if (style === 'ferrari') {
    // 意式低趴超跑：楔形长车头、低矮溜背座舱、侧进气口与固定尾翼。
    part.prism(bodyColor, 0, 8.0, -.2, 20.3, 4.5, 41.5, 19.4, 38.8, { topShift: -.1 });
    part.ell(bodyColor, 0, 7.45, 19.45, 8.8, 2.35, .95, { seg: 16, rings: 7 });
    part.ell(bodyColor, 0, 8.05, -19.7, 9.2, 2.75, .85, { seg: 16, rings: 7 });
    part.prism(bodyColor, 0, 11.5, -1.8, 15.0, 3.8, 16.8, 10.6, 10.2, { topShift: -2.0 });
    part.prism('#273741', 0, 13.44, -3.8, 9.9, .22, 9.2, 9.2, 8.2, {});
    part.box(pane, 0, 11.75, 5.15, 12.8, 2.85, .82, { rx: -.72 });
    part.box(pane, 0, 11.7, -8.35, 11.4, 2.45, .78, { rx: .62 });
    for (const sx of [-7.35, 7.35]) {
      part.box(pane, sx, 11.65, -1.7, .55, 2.15, 8.0, {});
      part.box(dark, sx * 1.36, 8.35, -7.1, .35, 1.95, 5.3, {});
    }
    for (const sx of [-6.4, 6.4]) part.box(dark, sx, 10.9, -19.25, .62, 1.9, 1.25, {});
    part.box(deepBody, 0, 12.05, -19.65, 17.5, .5, 2.15, {});
    part.box(dark, 0, 5.68, 20.35, 17.6, .42, 1.6, {});
    part.box('#8f2926', 0, 8.0, -20.42, 11.0, .42, .25, {});
    // 后轮更宽，形成超跑常见的前小后大姿态。
    addWheel(-9.18, 4.25, 12.7, 4.25, 2.65); addWheel(9.18, 4.25, 12.7, 4.25, 2.65);
    addWheel(-9.25, 4.52, -12.4, 4.52, 2.78); addWheel(9.25, 4.52, -12.4, 4.52, 2.78);
    lamps(20.55, 8.1, 7.25, -20.55);
  } else if (style === 'audi_wagon') {
    // 德系运动旅行车：修长平直车顶、三段侧窗、车顶行李架与低矮宽体。
    part.prism(bodyColor, 0, 9.15, -.2, 20.0, 6.2, 41.5, 19.4, 39.5, {});
    part.ell(bodyColor, 0, 9.15, 19.25, 8.9, 2.95, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.15, -20.35, 9.0, 2.95, .85, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 14.0, -4.6, 16.8, 6.2, 32.0, 14.4, 27.0, { topShift: -1.1 });
    part.prism(shadowBody, 0, 17.12, -5.7, 13.2, .26, 23.0, 12.4, 21.4, {});
    for (const sx of [-6.0, 6.0]) part.box(chrome, sx, 17.45, -5.6, .52, .44, 22.0, {});
    part.box(pane, 0, 14.2, 8.55, 13.8, 4.3, .95, { rx: -.45 });
    part.box(pane, 0, 14.15, -18.35, 13.5, 4.1, .9, { rx: .25 });
    for (const sx of [-8.32, 8.32]) {
      for (const z of [2.45, -4.95, -12.15]) part.box(pane, sx, 14.1, z, .7, 4.0, 6.2, {});
      for (const z of [-1.25, -8.6]) part.box(shadowBody, sx * 1.015, 14.1, z, .74, 4.05, .55, {});
      belt(sx < 0 ? -9.95 : 9.95, 11.8, -4.6, 26.0);
      part.box(dark, sx * 1.175, 4.78, -.2, .42, 1.25, 28.0, {});
    }
    addFour(12.8, -12.8, 4.25, 2.5, 9.0);
    lamps(20.6, 9.55, 7.1, -20.8);
  } else if (style === 'benz') {
    // 德系行政轿车：长机舱、直瀑镀铬格栅、平直车顶与全景天窗。
    part.prism(bodyColor, 0, 9.25, -.2, 19.9, 6.2, 42.0, 19.3, 41.0, {});
    part.ell(bodyColor, 0, 9.25, 19.4, 8.9, 2.95, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.25, -20.5, 8.95, 2.95, .85, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 13.75, -3.0, 16.5, 5.95, 21.0, 13.8, 14.6, { topShift: -.5 });
    part.prism(shadowBody, 0, 16.78, -3.45, 13.4, .24, 13.4, 12.8, 12.4, {});
    part.prism('#273640', 0, 16.93, -3.45, 5.7, .16, 6.5, 5.2, 5.8, {});
    part.box(pane, 0, 14.0, 6.25, 13.5, 4.2, 1.0, { rx: -.34 });
    part.box(pane, 0, 14.0, -11.65, 13.5, 4.05, .95, { rx: .30 });
    for (const sx of [-8.15, 8.15]) {
      part.box(pane, sx, 14.05, -2.8, .74, 3.95, 14.5, {});
      part.box(shadowBody, sx * 1.012, 14.05, -2.8, .78, 4.0, .55, {});
      belt(sx < 0 ? -9.96 : 9.96, 11.85, -3.0, 16.5);
      part.box(chrome, sx * 1.235, 10.25, -.2, .26, .28, 34.0, {});
      part.box(dark, sx * 1.195, 4.85, -.2, .4, 1.25, 28.5, {});
    }
    // 直瀑式进气格栅：保留行政车辨识度，不使用真实车标。
    part.box(chrome, 0, 9.35, 21.0, 7.4, 4.1, .48, {});
    part.box('#1d282d', 0, 9.35, 21.28, 6.2, 3.15, .25, {});
    for (let i = -2; i <= 2; i++) part.box(chrome, i * 1.08, 9.35, 21.45, .27, 2.68, .16, {});
    part.ell(chrome, 0, 12.65, 20.25, .34, .34, 1.1, { seg: 10, rings: 6 });
    addFour(12.8, -12.8, 4.3, 2.5, 9.05);
    lamps(21.05, 9.55, 7.35, -21.15);
  } else if (style === 'rolls') {
    // 英式长轴豪华轿车：长车头、高直瀑格栅、对开门腰线与双色正式车顶。
    part.prism(bodyColor, 0, 9.4, -.3, 20.2, 6.5, 43.2, 19.5, 42.0, {});
    part.ell(bodyColor, 0, 9.4, 20.0, 9.0, 3.05, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.4, -21.1, 9.05, 3.05, .85, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 14.3, -4.2, 17.0, 6.3, 31.5, 14.8, 26.0, { topShift: -.6 });
    part.prism(lightBody, 0, 17.49, -4.8, 14.2, .30, 23.0, 13.4, 22.0, {});
    part.box(pane, 0, 14.45, 8.25, 13.7, 4.3, 1.0, { rx: -.32 });
    part.box(pane, 0, 14.4, -18.55, 13.6, 4.15, .95, { rx: .22 });
    for (const sx of [-8.45, 8.45]) {
      part.box(pane, sx, 14.45, -4.4, .72, 4.15, 25.5, {});
      part.box(bodyColor, sx * 1.012, 14.45, -5.0, .76, 4.2, .65, {});
      belt(sx < 0 ? -10.05 : 10.05, 12.15, -4.4, 25.8);
      part.box(chrome, sx * 1.24, 10.35, -.5, .25, .32, 36.0, {});
      part.box(shadowBody, sx * 1.012, 13.9, -6.0, .18, 4.8, .22, {});
      part.box(dark, sx * 1.22, 4.95, -.3, .38, 1.2, 29.0, {});
    }
    // 高耸的镀铬格栅与立式银色饰条。
    part.box(chrome, 0, 10.0, 21.62, 7.6, 5.3, .5, {});
    part.box('#1b282e', 0, 10.0, 21.92, 6.3, 4.2, .25, {});
    for (let i = -3; i <= 3; i++) part.box(chrome, i * .86, 10.0, 22.08, .23, 3.85, .14, {});
    part.box(chrome, 0, 6.35, 21.72, 14.4, .58, 1.0, {});
    part.box(chrome, 0, 6.35, -21.85, 14.4, .58, 1.0, {});
    addFour(13.3, -13.2, 4.45, 2.6, 9.1);
    lamps(21.98, 9.35, 7.25, -22.0);
  } else if (style === 'chery_suv') {
    // 紧凑型城市 SUV：直立车头、大嘴横条格栅、车顶行李架与前后护板。
    part.prism(bodyColor, 0, 9.85, 0, 20.0, 7.4, 39.4, 19.3, 38.0, {});
    part.box(dark, 0, 6.3, 0, 20.5, 2.0, 39.8, {});
    part.ell(bodyColor, 0, 9.85, 19.35, 9.0, 3.2, .95, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.85, -19.55, 9.0, 3.2, .85, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 15.0, -3.0, 18.1, 7.8, 27.0, 16.0, 23.0, { topShift: -.6 });
    part.prism(shadowBody, 0, 18.96, -3.6, 16.0, .26, 22.5, 15.2, 21.3, {});
    for (const sx of [-6.2, 6.2]) part.box(chrome, sx, 19.3, -3.6, .55, .48, 22.0, {});
    for (const z of [-10.2, 2.2]) part.box(chrome, 0, 19.32, z, 12.8, .26, .5, {});
    part.box(pane, 0, 15.35, 10.15, 14.7, 4.85, .95, { rx: -.22 });
    part.box(pane, 0, 15.3, -16.35, 14.8, 4.45, .95, { rx: .18 });
    for (const sx of [-9.03, 9.03]) {
      part.box(pane, sx, 15.4, -3.0, .76, 4.65, 20.5, {});
      part.box(shadowBody, sx * 1.015, 15.4, -3.0, .8, 4.7, .58, {});
      part.box(chrome, sx < 0 ? -9.95 : 9.95, 11.7, -.2, .24, .28, 29.0, {});
    }
    part.box(dark, 0, 9.75, 19.78, 9.2, 3.45, .35, {});
    for (const y of [8.85, 9.75, 10.65]) part.box(chrome, 0, y, 19.99, 8.6, .27, .16, {});
    part.box(chrome, 0, 6.25, 20.0, 13.6, 1.1, 1.0, {});
    part.box(chrome, 0, 6.25, -19.95, 13.6, 1.1, 1.0, {});
    addFour(12.4, -12.4, 4.75, 2.78, 9.0);
    lamps(20.05, 10.9, 7.25, -20.0);
  } else if (style === 'kia_hatch') {
    // 运动掀背车：短尾溜背顶、宽幅虎啸式格栅与上翘尾翼。
    part.prism(bodyColor, 0, 9.0, -.2, 19.7, 6.0, 37.4, 19.0, 35.8, {});
    part.ell(bodyColor, 0, 9.0, 18.7, 8.85, 2.9, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.0, -19.05, 8.9, 2.9, .9, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 13.55, -4.2, 16.4, 5.8, 24.5, 13.2, 17.6, { topShift: -2.0 });
    part.prism(shadowBody, 0, 16.49, -6.2, 12.0, .23, 15.6, 11.4, 14.2, {});
    part.box(pane, 0, 13.85, 5.3, 13.1, 4.0, .9, { rx: -.62 });
    part.box(pane, 0, 13.85, -14.65, 13.0, 3.75, .88, { rx: .56 });
    for (const sx of [-8.15, 8.15]) {
      part.box(pane, sx, 13.7, -3.6, .68, 3.75, 15.2, {});
      part.box(shadowBody, sx * 1.015, 13.7, -3.7, .72, 3.8, .55, {});
      belt(sx < 0 ? -9.8 : 9.8, 11.3, -.2, 29.0);
      part.box(dark, sx * 1.18, 4.72, -.2, .4, 1.2, 26.5, {});
    }
    part.box(dark, 0, 8.75, 18.86, 10.0, 2.15, .34, {});
    part.box(chrome, 0, 9.9, 18.98, 10.3, .26, .16, {});
    part.box(chrome, 0, 7.58, 18.98, 10.3, .26, .16, {});
    part.box(shadowBody, 0, 12.3, -18.85, 14.6, .45, 1.85, { rx: .10 });
    for (const sx of [-6.2, 6.2]) part.box(dark, sx, 11.5, -18.7, .55, 1.4, 1.2, {});
    addFour(11.5, -11.4, 4.15, 2.42, 8.9);
    lamps(19.0, 9.15, 6.95, -19.0);
  } else if (style === 'pickup') {
    // 皮卡：独立梯形驾驶室与开放货斗，车顶为连续梯形面，无圆形补丁。
    part.box(bodyColor, 0, 8.7, 0, 20, 6.4, 40);
    part.ell(bodyColor, 0, 9.2, 19.35, 8.9, 3.1, 1.05, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 13.55, 5.0, 17.8, 7.2, 16.2, 15.0, 12.6, { topShift: -.35 });
    part.box(pane, 0, 14.5, 13.08, 14.3, 4.2, .92, { rx: -.16 });
    part.box(pane, 0, 14.45, -3.2, 13.8, 3.65, .88, {});
    for (const sx of [-8.02, 8.02]) glass(part, sx, 14.5, 4.75, .72, 4.0, 11.1);
    part.box('#3b4046', 0, 9.2, -11.2, 16.8, .8, 19.4, {});
    for (const sx of [-8.5, 8.5]) part.box(bodyColor, sx, 11.0, -11.2, 1.45, 3.6, 21.0, {});
    part.box(bodyColor, 0, 11.0, -21.05, 17.9, 3.6, 1.35, {});
    part.box(chrome, 0, 9.5, -21.78, 4.8, .32, .2, {});
    part.box(chrome, 0, 13.7, -3.35, 15.4, .48, .5, {});
    for (const sx of [-7.4, 7.4]) part.box(chrome, sx, 11.8, -3.35, .45, 3.4, .45, {});
    part.box(chrome, 0, 8.1, 19.9, 15.0, 1.2, 1.15, {});
    part.box(chrome, 0, 8.1, -20.9, 15.0, 1.2, 1.15, {});
    addFour(12.6, -11.3, 4.45, 2.65, 8.95);
    lamps(20.2, 9.45, 7.1, -20.2);
  } else if (style === 'suv') {
    // 高底盘 SUV：高座舱梯形顶、深色护板、车顶行李架。
    part.box(bodyColor, 0, 9.9, 0, 20.2, 7.0, 39);
    part.box(dark, 0, 6.45, 0, 20.5, 2.0, 39.8);
    part.prism(bodyColor, 0, 15.0, -3.0, 18.1, 8.1, 27.0, 15.6, 22.5, { topShift: -.5 });
    part.prism(shadowBody, 0, 18.96, -3.5, 15.6, .26, 22.1, 14.8, 20.9, {});
    for (const sx of [-6.1, 6.1]) part.box(chrome, sx, 19.3, -3.5, .55, .48, 22.0, {});
    part.box(pane, 0, 15.45, 10.45, 14.8, 4.9, .95, { rx: -.18 });
    part.box(pane, 0, 15.3, -16.5, 14.9, 4.5, .95, { rx: .15 });
    for (const sx of [-9.08, 9.08]) glass(part, sx, 15.45, -3.0, .75, 4.7, 20.6);
    part.box(chrome, 0, 6.2, 19.85, 13.2, 1.2, 1.1);
    part.box(chrome, 0, 6.2, -19.85, 13.2, 1.2, 1.1);
    addFour(12.4, -12.3, 4.75, 2.75, 9.0);
    lamps(19.9, 10.6, 7.25, -19.9);
  } else if (style === 'wagon') {
    // 长顶旅行车：大平直车顶、连续三段侧窗、实用车顶架。
    part.box(bodyColor, 0, 9.0, -.3, 20, 6.3, 40.5);
    part.ell(bodyColor, 0, 8.9, 19.45, 8.8, 2.9, 1.0, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 13.75, -4.4, 16.7, 6.25, 28.5, 14.8, 24.8, { topShift: -.5 });
    part.prism(shadowBody, 0, 16.9, -4.9, 13.6, .25, 21.6, 13.0, 20.6, {});
    for (const sx of [-6.0, 6.0]) part.box(chrome, sx, 17.22, -4.9, .48, .42, 21.5, {});
    part.box(pane, 0, 14.1, 9.6, 13.5, 4.1, .95, { rx: -.22 });
    part.box(pane, 0, 14.1, -18.45, 13.7, 3.9, .9, {});
    for (const sx of [-8.4, 8.4]) for (const z of [3.3, -4.0, -11.2]) glass(part, sx, 14.1, z, .7, 3.9, 6.1);
    for (const sx of [-9.8, 9.8]) part.box(dark, sx, 4.75, -.2, .42, 1.25, 28);
    addFour(12.2, -12.8, 4.2, 2.45, 8.95);
    lamps(20.25, 9.3, 7.1, -20.6);
  } else {
    // 经典三厢：平直轿车顶与前后倾斜玻璃，车顶保留完整漆面，不用圆形装饰盖。
    part.box(bodyColor, 0, 9.3, 0, 20, 6.3, 37.5);
    part.ell(bodyColor, 0, 9.2, 18.15, 8.7, 2.95, 1.0, { seg: 14, rings: 7 });
    part.ell(bodyColor, 0, 9.2, -18.15, 8.7, 2.95, 1.0, { seg: 14, rings: 7 });
    part.prism(bodyColor, 0, 13.8, -2.6, 16.5, 6.15, 18.4, 14.4, 15.8, { topShift: -.25 });
    part.prism(shadowBody, 0, 16.9, -2.85, 14.2, .24, 14.6, 13.6, 13.8, {});
    part.prism('#273640', 0, 17.03, -2.85, 4.9, .14, 5.8, 4.5, 5.1, {});
    part.box(pane, 0, 14.0, 6.15, 13.4, 4.2, .98, { rx: -.22 });
    part.box(pane, 0, 14.0, -11.35, 13.5, 4.1, .96, { rx: .20 });
    for (const sx of [-8.15, 8.15]) glass(part, sx, 14.05, -2.6, .78, 3.95, 14.2);
    for (const sx of [-9.75, 9.75]) part.box(dark, sx, 4.8, 0, .44, 1.3, 28);
    part.box(chrome, 0, 6.25, 19.15, 12.8, 1.0, 1.0);
    part.box(chrome, 0, 6.25, -19.15, 12.8, 1.0, 1.0);
    addFour(11.6, -11.6, 4.2, 2.45, 9.05);
    lamps(19.15, 9.55, 7.05, -19.15);
  }
  g.userData = { wheels, frontWheels, kind: style, beacons: [] };
  g.add(contactShadowMesh(11.8, 22.5, 0.34));
  g.add(part.mesh(VEHICLE_MAT));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function shadeHex(hex, k) {
  try { return '#' + shade(hex, k).getHexString(); } catch { return hex; }
}

// ============================================================================
// 八、宠物：狗 / 猫（createPet3D + animatePet3D）
// ============================================================================
export function createPet3D(type = '狗') {
  const g = new THREE.Group(); g.name = 'pet';
  const isCat = String(type).includes('猫');
  const base = isCat ? '#d9b98f' : '#b98c5c';
  const light = isCat ? '#f3e6ca' : '#e0bf92';
  const b = new PaintPart();
  const s = isCat ? .68 : 1.0;
  // 身体 / 项圈 / 头 / 口鼻 / 耳朵
  b.ell(base, 0, 9.0 * s, 0, 5.2 * s, 4.2 * s, 8.4 * s, {});
  b.ell(light, 0, 8.0 * s, 3.8 * s, 3.4 * s, 2.8 * s, 3.6 * s, {});
  b.ell(base, 0, 13.4 * s, 6.2 * s, 3.6 * s, 3.5 * s, 3.7 * s, {});
  b.ell(light, 0, 12.3 * s, 9.1 * s, 2.2 * s, 1.7 * s, 2.0 * s, {});
  b.ell('#2d2420', 0, 12.8 * s, 11.0 * s, 0.7 * s, 0.6 * s, .7 * s, {});
  for (const sx of [-1, 1]) {
    b.ell('#2d2420', sx * 1.6 * s, 14.4 * s, 9.0 * s, .45 * s, .5 * s, .45 * s, {});
    if (isCat) b.cone(base, sx * 2.6 * s, 17.0 * s, 6.0 * s, 1.5 * s, 3.5 * s, { rz: -sx * .15 });
    else b.ell(shade(base, -.2), sx * 3.0 * s, 13.3 * s, 5.8 * s, 1.2 * s, 2.8 * s, 1.8 * s, { rz: sx * .28 });
  }
  b.torus('#ad3341', 0, 11.3 * s, 4.0 * s, 3.0 * s, .55 * s, { rx: PI / 2, radial: 4, tubular: 14 });
  // 四腿（独立组，方便摆动）
  const legs = [];
  for (const [lx, lz] of [[-2.9, -4.5], [2.9, -4.5], [-2.9, 4.3], [2.9, 4.3]]) {
    const lg = new THREE.Group(); lg.position.set(lx * s, 5.4 * s, lz * s); g.add(lg);
    const lb = new PaintPart(); lb.cyl(base, 0, -2.4 * s, 0, 1.25 * s, 1.45 * s, 5.0 * s, { seg: 8 });
    lb.ell(light, 0, -4.9 * s, .4 * s, 1.6 * s, .8 * s, 2.0 * s, {});
    lg.add(lb.mesh(PROP_MAT)); legs.push(lg);
  }
  // 尾巴（独立组）
  const tail = new THREE.Group(); tail.position.set(0, 10.4 * s, -7.2 * s); g.add(tail);
  const tb = new PaintPart();
  if (isCat) tb.tube(base, [0, 0, 0], [0, 5 * s, -4 * s], .8 * s, .6 * s, { seg: 6 });
  else tb.tube(base, [0, 0, 0], [0, 3.5 * s, -5 * s], 1.0 * s, .7 * s, { seg: 6 });
  tb.ell(light, 0, 5.2 * s, -4.3 * s, 1.1 * s, 1.1 * s, 1.1 * s, {});
  tail.add(tb.mesh(PROP_MAT));
  g.add(b.mesh(PROP_MAT, { shadow: true }));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, tail, isCat, kind: 'pet' };
  return g;
}

export function animatePet3D(group, timeSec, moving) {
  const ud = group?.userData; if (!ud?.legs) return;
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  const w = moving ? 1 : .25;
  for (let i = 0; i < ud.legs.length; i++) ud.legs[i].rotation.x = Math.sin(t * 8 * w + (i % 2 ? PI : 0) + (i > 1 ? PI : 0)) * .46 * w;
  if (ud.tail) { ud.tail.rotation.y = Math.sin(t * 3.4) * .35; ud.tail.rotation.x = -0.25 + Math.sin(t * 2.2) * .12; }
}
