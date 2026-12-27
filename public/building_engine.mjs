// ============================================================================
// 拾光城（LuminaTown）高精度可扩展 3D 建筑引擎
// ----------------------------------------------------------------------------
// 对外契约（保持兼容）：
//   resolveArch(spec)         -> 解析建筑类型字符串
//   buildArchitecture3D(spec) -> null（outdoor）| { group, arch, winMats, nightMats,
//                                height, labelY, footprint:{w,d}, ... }
// 设计要点：
//   1. 每个 primitive（box/cylinder/cone/sphere/extrude/torus）都写入顶点色，再按
//      matte / trim / metal 三个材质桶用 mergeGeometries 合并 —— 整栋楼最多 3 个
//      实体 Mesh；窗户按「玻璃材质」合并；霓虹/警灯/灯串按「发光颜色」合并；
//      文字招牌 / 钟面 / 国旗各自 1 个 Mesh。每栋建筑总 draw call 控制在 ~12 内。
//   2. winMats 只放「玻璃窗」材质（主渲染器按夜晚 + 屋内有人控制亮灭）；
//      nightMats 只放「霓虹 / 警灯 / 招牌 / 地面光池 / 灯串」等夜间常亮材质。
//   3. 所有文字牌都用 CanvasTexture 大字绘制（透明画布只在 build 时创建，
//      模块顶层绝不访问 document）。
//   4. 坐标：建筑落在槽位中心，正门朝 local +z；宽度 x ≤ 约 118、纵深 z ≤ 约 72；
//      门点在 local z = +41 附近，故台阶/雨棚/招牌只在 z ≤ +41 左右收口。
//   5. 每种 arch 都由「体块 + 屋顶 + 门窗 + 招牌 + 环境小品」自动装配，AI 扩建新楼
//      只需传 name/industryKey/instKind，resolveArch 自动判别并生成对应造型。
// ============================================================================
import * as THREE from './vendor/three/three.module.js';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const FONT_SANS = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Micro Hei",system-ui,sans-serif';
const FONT_SERIF = '"Songti SC","STSong","SimSun","Noto Serif CJK SC",Georgia,"Times New Roman",serif';

// ----------------------------------------------------------------------------
// 一、建筑类型解析
// ----------------------------------------------------------------------------
export const ARCH_TYPES = [
  'house', 'apartment', 'hotel', 'bar', 'cafe', 'shop', 'dealer', 'gym', 'factory', 'office',
  'civic', 'police', 'hospital', 'school', 'fire', 'court', 'prison', 'military',
  'clinic', 'library', 'bank', 'outdoor',
];

// 兼容外部传入的各种别名（显式 spec.arch 优先）
const ARCH_ALIASES = {
  home: 'house', residence: 'house', villa: 'house', cabin: 'house', cottage: 'house', residential: 'house',
  apartments: 'apartment', apartment_building: 'apartment', condo: 'apartment', flat: 'apartment',
  hostel: 'hotel', resort: 'hotel', inn: 'hotel', guesthouse: 'hotel',
  pub: 'bar', ktv: 'bar', livehouse: 'bar', live_house: 'bar', nightclub: 'bar', club: 'bar',
  restaurant: 'cafe', bakery: 'cafe', coffee: 'cafe', bistro: 'cafe', teahouse: 'cafe',
  store: 'shop', supermarket: 'shop', retail: 'shop', mall: 'shop', shop_house: 'shop',
  fire_station: 'fire', firestation: 'fire',
  courtroom: 'court', courthouse: 'court', tribunal: 'court',
  jail: 'prison', penitentiary: 'prison',
  army: 'military', garrison: 'military', barracks: 'military', army_barracks: 'military', camp: 'military',
  first_aid: 'clinic', health_station: 'clinic', clinic_sub: 'clinic',
  library_building: 'library',
  bank_building: 'bank', finance: 'bank',
  office_building: 'office', office_tower: 'office', officetower: 'office', tech_office: 'office', company: 'office',
  showroom: 'dealer', car_dealer: 'dealer', auto_dealer: 'dealer', vehicle_dealer: 'dealer', '4s': 'dealer',
  fitness: 'gym', sports_hall: 'gym', gymnasium: 'gym',
  townhall: 'civic', town_hall: 'civic', city_hall: 'civic', government: 'civic', civic_hall: 'civic',
  police_station: 'police', police_office: 'police',
  school_campus: 'school', campus: 'school', academy: 'school',
  workshop: 'factory', plant: 'factory', warehouse: 'factory', mill: 'factory',
  outdoor_place: 'outdoor', park: 'outdoor', plaza: 'outdoor',
  military_base: 'military', garrison_hq: 'military', fire_department: 'fire', police_bureau: 'police',
  district_court: 'court', town_court: 'court', hospital_building: 'hospital', school_building: 'school',
  community_clinic: 'clinic', civic_center: 'civic', public_library: 'library', bank_hall: 'bank',
};

// 机构类型（spec.instKind / 字符串 spec.kind）→ arch
const INST_KIND_ARCH = {
  fire: 'fire', fire_station: 'fire',
  police_sub: 'police', police: 'police', police_station: 'police',
  clinic_sub: 'clinic', clinic: 'clinic', first_aid: 'clinic',
  court: 'court', courthouse: 'court', tribunal: 'court',
  prison: 'prison', jail: 'prison',
  army: 'military', military: 'military', garrison: 'military', barracks: 'military',
  library: 'library', bank: 'bank', school: 'school', hospital: 'hospital', civic: 'civic',
};

// 行业关键词（spec.industryKey）→ arch
const INDUSTRY_KEY_ARCH = {
  ktv: 'bar', bar: 'bar', livehouse: 'bar', nightclub: 'bar', pub: 'bar',
  hotel: 'hotel', motel: 'hotel', resort: 'hotel', homestay: 'hotel',
  cafe: 'cafe', coffee: 'cafe', restaurant: 'cafe', bakery: 'cafe', food: 'cafe', dessert: 'cafe',
  tea: 'cafe', snack: 'cafe',
  supermarket: 'shop', retail: 'shop', fashion_store: 'shop', fashion: 'shop', clothing: 'shop',
  menswear: 'shop', womenswear: 'shop', hardware_store: 'shop',
  shaxian: 'cafe', hulatang: 'cafe', beef_soup: 'cafe', barbecue: 'cafe',
  bookstore: 'shop', book: 'shop', pet_store: 'shop', pet: 'shop', florist: 'shop', flower_shop: 'shop',
  beauty: 'shop', salon: 'shop', nail: 'shop', convenience: 'shop', grocery: 'shop', shop: 'shop',
  vehicle_dealer: 'dealer', car_dealer: 'dealer', auto_dealer: 'dealer', auto: 'dealer',
  factory: 'factory', manufacturing: 'factory', workshop: 'factory', agriculture: 'factory', mining: 'factory',
  gym: 'gym', fitness: 'gym', sports: 'gym',
  school: 'school', education: 'school', training: 'school',
  hospital: 'hospital', healthcare: 'hospital', medical: 'hospital',
  clinic: 'clinic', pharmacy: 'shop',
  bank: 'bank', finance: 'bank',
  library: 'library',
  office: 'office', tech: 'office', technology: 'office', software: 'office', company: 'office',
  civic: 'civic', government: 'civic', police: 'police', fire: 'fire', court: 'court',
  prison: 'prison', military: 'military', army: 'military',
  // 360 行业目录（industries.mjs）中的全部 key
  coffee_shop: 'cafe', tea_house: 'cafe', private_kitchen: 'cafe', bakery: 'cafe',
  private_cinema: 'shop', script_kill: 'shop', esports_hub: 'shop', art_gallery: 'shop', bookstore: 'shop',
  nail_salon: 'shop', pet_park: 'shop', spa_bath: 'gym', yoga_studio: 'gym',
  clinic_dental: 'clinic', office_tower: 'office', tech_studio: 'office',
  coal_mine: 'factory', steel_mill: 'factory', building_mat: 'factory', woodwork: 'factory',
  dried_fruit: 'factory', pet_feed: 'factory',
};

/**
 * 解析建筑类型。优先级：显式 spec.arch → 机构类型 → 强机构名 → 行业词 → 名称关键词 → 旧存档 ID → kind/住宅规则。
 * @param {object} spec 建筑描述 { arch, instKind, kind, name, industryKey, id, capacity, ... }
 * @returns {string} arch 字符串（outdoor 表示不渲染 3D 建筑）
 */
export function resolveArch(spec = {}) {
  const s = spec && typeof spec === 'object' ? spec : {};
  // 0) 显式 arch 最优先
  const rawArch = typeof s.arch === 'string' ? s.arch.trim().toLowerCase() : '';
  if (rawArch && rawArch !== 'auto' && rawArch !== 'default') {
    return ARCH_ALIASES[rawArch] || rawArch;
  }

  const nm = String(s.name || '').trim();
  const ik = String(s.industryKey || '').trim().toLowerCase();
  const instRaw = String(s.instKind || '').trim().toLowerCase();
  const kindStr = typeof s.kind === 'string' ? s.kind.trim().toLowerCase() : '';
  const idNum = Number(s.id);
  const id = Number.isFinite(idNum) ? idNum : NaN;
  const kindNum = (typeof s.kind === 'number' && Number.isFinite(s.kind)) ? s.kind
    : (typeof s.kind === 'string' && s.kind.trim() !== '' && Number.isFinite(Number(s.kind))) ? Number(s.kind) : NaN;

  // 1) 机构类型（权威）
  for (const raw of [instRaw, kindStr]) {
    if (!raw) continue;
    const a = INST_KIND_ARCH[raw] || ARCH_ALIASES[raw];
    if (a) return a;
  }
  // 明确指定户外地块（旧存档 kind === -1）
  if (kindNum === -1 || kindStr === 'outdoor' || s.outdoor === true) return 'outdoor';

  // 2) 名称里的强机构特征（消防 / 法院 / 监狱 / 卫戍 / 急救站 / 图书馆 / 银行 …）
  if (nm) {
    if (/消防|火警|灭火/.test(nm)) return 'fire';
    if (/法院|法庭|审判/.test(nm)) return 'court';
    if (/监狱|看守所|拘留所|劳改/.test(nm)) return 'prison';
    if (/卫戍|军营|部队|军区|武装部|营房|兵营|驻军/.test(nm)) return 'military';
    if (/急救站|诊所|卫生室|医务室|社区卫生|卫生服务|卫生院/.test(nm)) return 'clinic';
    if (/图书馆|图书室|阅览室|藏书楼/.test(nm)) return 'library';
    if (/银行|信用社|储蓄所|金融中心/.test(nm)) return 'bank';
    if (/医院|卫生院|医疗中心|急救中心|妇幼保健|康复医院|宠物医院/.test(nm)) return 'hospital';
    if (/公安|派出所|警察局|警局|警务|交警|巡警|报警/.test(nm)) return 'police';
    if (/学校|小学|初中|高中|大学|学院|幼儿园|中学|校区|书院|学府|培训班|编程|少儿/.test(nm)) return 'school';
    if (/政务|监察|镇政府|镇府|市政府|区政府|政府|居委会|街道办|办事大厅|行政服务|市民中心|市政厅/.test(nm)) return 'civic';
    if (/公园|广场|墓园|公墓|农场|牧场|森林|景区|湿地|林地|果园|营地|露营地|码头|沙滩/.test(nm)) return 'outdoor';
    if (/酒店|宾馆|旅店|民宿|客栈|度假村|度假酒店|旅馆|青旅/.test(nm)) return 'hotel';
    if (/酒吧|酒馆|KTV|Livehouse|LIVE\s*HOUSE|清吧|夜店|夜总会|迪厅|演艺吧|演艺中心/i.test(nm)) return 'bar';
    if (/车行|汽车|汽修|4S店|4S|二手车|电动车|车辆|汽车展厅|车展|展厅/.test(nm)) return 'dealer';
    if (/健身|体育|泳池|瑜伽|普拉提|运动馆|球馆|拳馆|武馆|舞蹈室|健康管理|健身房|汤泉|洗浴|温泉|推拿|养生|形体/.test(nm)) return 'gym';
    // 烘焙 / 咖啡 / 餐饮类：带「厂 / 加工 / 制造」的走工厂，其余走咖啡馆
    if (/咖啡|面包|烘焙|蛋糕|甜品|茶|餐厅|小吃|火锅|酒家|饭馆|饭店|私房菜|餐饮|料理|烧烤|奶茶|早点|早餐|面馆|茶楼|茶室/.test(nm) && !/厂|工厂|加工|制造/.test(nm)) return 'cafe';
    if (/厂|工坊|厂房|加工|制造|冶炼|冶金|煤|钢|建材|矿|机械|印刷|木材|木业|木器|果干|饲料|宠粮|酒厂|车间|仓库|装配|家具坊|实木家具|制药|化工厂|纺织/.test(nm)) return 'factory';
    if (/咖啡|面包|餐厅|茶|小吃|烘焙|甜品|蛋糕|酒家|火锅|食堂|餐饮|料理|烧烤|奶茶|早点|早餐|面馆|饭馆|饭店|私房菜|茶楼|茶室/.test(nm)) return 'cafe';
    if (/超市|早市|便利店|便利|买手|服装|衣橱|穿搭|制衣|书店|书吧|宠物|花店|花艺|美甲|美睫|美容|美发|理发|影咖|影院|百货|商店|商城|商场|市场|菜市|药店|药房|母婴|文具|数码|手机|眼镜|珠宝|饰品|杂货|烟酒|水果|生鲜|茶叶|茶庄|画廊|琴行|艺术馆|美术馆|策展|电竞|网咖|潮玩|玩家俱乐部|剧本|桌游|集合店|轻奢/.test(nm)) return 'shop';
    if (/科创|写字楼|总部|研发|软件|网络科技|人工智能|孵化|创业|公司|集团|事务所|设计院|数据中心|办公|工作室|传媒|广告|设计|商务大厦|创投大厦|商业中心|法律咨询|会计|售楼|科技(大厦|园|楼|中心|城)/.test(nm)) return 'office';
    if (/公寓|大厦|大楼|美居|美寓|花苑|华府|公馆|小区|住宅楼|单元楼|人才公寓|合租|楼房|高层|雅居|名邸|新居|雅苑|洋房|花园宅|复式/.test(nm)) return 'apartment';
  }

  // 3) 行业关键词
  if (ik && INDUSTRY_KEY_ARCH[ik]) return INDUSTRY_KEY_ARCH[ik];

  // 4) 旧存档 ID 兜底（名称被改掉时仍能正确辨认地标）
  if (id === 47) return 'hotel';
  if (id === 42) return 'bar';
  if (id === 1) return 'hospital';
  if (id === 9) return 'police';
  if (id === 2 || id === 50 || id === 51 || id === 52) return 'school';
  if (id === 53 || id === 54) return 'civic';
  if (id === 44) return 'library';
  if (id === 8) return 'bank';
  if (id === 6) return 'factory';
  if (id === 45 || id === 3) return 'cafe';
  if (id === 46) return 'gym';
  if (id === 0 || id === 48 || id === 49) return 'shop';
  if (id === 4 || id === 5 || id === 7 || id === 11 || id === 43) return 'outdoor';

  // 5) 地块 kind / 住宅规则
  if (kindNum === 2) return 'apartment';
  if (id >= 12 && id < 42 && id % 3 === 0) return 'apartment';
  if (kindNum === 0 || kindNum === 1) {
    // 0/1 号为普通住宅地块；若带行业词则按行业生成
    if (!ik) return 'house';
  }
  if (/^\d+\s*号住宅$/.test(nm)) return 'house';
  if (Number.isFinite(s.capacity) && s.capacity >= 8) return 'hotel';
  if (Number.isFinite(s.capacity) && s.capacity >= 4 && s.capacity < 8 && !nm) return 'apartment';
  return 'house';
}

// ----------------------------------------------------------------------------
// 二、通用数学 / 颜色 / 画布工具
// ----------------------------------------------------------------------------
const COLOR_CACHE = new Map();
function colorOf(hex) {
  if (hex && hex.isColor) return hex;
  let c = COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex ?? 0xffffff);
    if (COLOR_CACHE.size < 1024) COLOR_CACHE.set(hex, c);
  }
  return c;
}

/** 提亮/压暗颜色（amt: -1..1），返回 #rrggbb 字符串 */
function tintColor(hex, amt) {
  const c = new THREE.Color(hex);
  if (amt >= 0) c.lerp(new THREE.Color(0xffffff), Math.min(1, amt));
  else c.lerp(new THREE.Color(0x000000), Math.min(1, -amt));
  return '#' + c.getHexString();
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 从 seed 里稳定取一个变体下标（spec.variant / spec.style 可显式覆盖） */
function pickIndex(seed, n, override) {
  const o = Number(override);
  if (Number.isFinite(o)) return ((Math.abs(Math.trunc(o)) % n) + n) % n;
  return ((seed % n) + n) % n;
}

// 可复用单位几何体（模块顶层只构造纯数据，不触碰 DOM）
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 8, 6),
  sphereLo: new THREE.SphereGeometry(1, 6, 4),
  ico: new THREE.IcosahedronGeometry(1, 1),
  icoLo: new THREE.IcosahedronGeometry(1, 0),
  circle: new THREE.CircleGeometry(1, 28),
  // 上半圆（拱窗顶）：先绕 X 轴转 90°，再缩放 (w/2, 厚度, w/2)
  halfCyl: new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, Math.PI / 2, Math.PI),
  // 弧形屋顶：半径 1、长 1 的半圆柱（轴沿 Y）；绕 Z 轴转 90° 后轴沿 X，半圆朝上
  vault: new THREE.CylinderGeometry(1, 1, 1, 18, 1, false, 0, Math.PI),
  cyl: {
    6: new THREE.CylinderGeometry(1, 1, 1, 6),
    8: new THREE.CylinderGeometry(1, 1, 1, 8),
    10: new THREE.CylinderGeometry(1, 1, 1, 10),
    12: new THREE.CylinderGeometry(1, 1, 1, 12),
    16: new THREE.CylinderGeometry(1, 1, 1, 16),
    20: new THREE.CylinderGeometry(1, 1, 1, 20),
  },
  cone: {
    4: new THREE.ConeGeometry(1, 1, 4),
    6: new THREE.ConeGeometry(1, 1, 6),
    8: new THREE.ConeGeometry(1, 1, 8),
    10: new THREE.ConeGeometry(1, 1, 10),
    12: new THREE.ConeGeometry(1, 1, 12),
  },
};

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

/** 把任意来源几何体统一成「无索引 + 仅 position/normal/uv」以便安全 merge */
function cleanGeometry(src) {
  let g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

// ----------------------------------------------------------------------------
// 三、招牌 / 国旗 / 钟面 CanvasTexture 绘制（只在 build 时调用）
// ----------------------------------------------------------------------------
const SIGN_STYLES = {
  wood: { bg: ['#6b482b', '#4a2f1b'], fg: '#ffedcd', border: '#e0b474', accent: '#f6d39a', glow: 0.42, serif: true },
  darkwood: { bg: ['#3f2a1c', '#25170f'], fg: '#ffe9be', border: '#d8a45a', accent: '#f4cc8c', glow: 0.5, serif: true },
  cream: { bg: ['#fbf2dd', '#efe0c2'], fg: '#3b2b1e', border: '#9c7a50', accent: '#9a5a36', glow: 0.26, serif: true },
  marble: { bg: ['#f6f0df', '#e7dcc3'], fg: '#27384c', border: '#b79655', accent: '#b48a3e', glow: 0.32, serif: true },
  gov: { bg: ['#20395a', '#14263e'], fg: '#fff3cd', border: '#e4bd6a', accent: '#f6d88f', glow: 0.78, serif: true },
  court: { bg: ['#1e2a39', '#111a26'], fg: '#f8e8bd', border: '#d6b263', accent: '#e8c97c', glow: 0.72, serif: true },
  police: { bg: ['#1c4476', '#102d52'], fg: '#ffffff', border: '#a9cdf0', accent: '#ffd56b', glow: 0.82, serif: false },
  hospital: { bg: ['#ffffff', '#e7f5f6'], fg: '#14666f', border: '#1f8a93', accent: '#d9382e', glow: 0.58, serif: false },
  clinic: { bg: ['#f6fdfd', '#def4f4'], fg: '#155f66', border: '#2f9ba4', accent: '#d9382e', glow: 0.58, serif: false },
  school: { bg: ['#7d2f24', '#5c1f18'], fg: '#ffe9b8', border: '#e8c474', accent: '#ffd98a', glow: 0.5, serif: true },
  library: { bg: ['#40301f', '#281b10'], fg: '#ffe8bc', border: '#d3a964', accent: '#f2cd8e', glow: 0.52, serif: true },
  bank: { bg: ['#22382f', '#12241d'], fg: '#ffe29a', border: '#e2b95a', accent: '#ffd573', glow: 0.76, serif: true },
  hotel: { bg: ['#3a1d13', '#24100a'], fg: '#ffe3a1', border: '#f2bc62', accent: '#ffd98a', glow: 1.22, serif: true },
  gold: { bg: ['#4a2416', '#2a130b'], fg: '#ffe19a', border: '#e8b45a', accent: '#ffdb8a', glow: 0.92, serif: true },
  cafe: { bg: ['#3c2a20', '#241710'], fg: '#ffedcb', border: '#e2b877', accent: '#f6d6a2', glow: 0.46, serif: true },
  shop: { bg: ['#fdf7e9', '#f1e4c8'], fg: '#2c3e4a', border: '#d96a4f', accent: '#b84e39', glow: 0.34, serif: false },
  dealer: { bg: ['#11283b', '#081826'], fg: '#eef7ff', border: '#62c9e8', accent: '#ffd166', glow: 0.78, serif: false },
  gym: { bg: ['#123a3b', '#0a2526'], fg: '#ecfff8', border: '#ffc857', accent: '#7ef0d2', glow: 0.7, serif: false },
  factory: { bg: ['#2c373d', '#1a2226'], fg: '#f3e9cd', border: '#c8a45e', accent: '#e6c987', glow: 0.4, serif: false },
  military: { bg: ['#3c432b', '#252b19'], fg: '#f5efd0', border: '#cfbc72', accent: '#ffd76a', glow: 0.42, serif: true },
  fire: { bg: ['#8e241d', '#5a1410'], fg: '#fff2d0', border: '#ffcd5e', accent: '#ffd980', glow: 0.68, serif: false },
  prison: { bg: ['#2b3036', '#181c20'], fg: '#e9edf0', border: '#9aa4ad', accent: '#c9d2d9', glow: 0.36, serif: false },
  neon: { bg: ['#1a0b2e', '#08040f'], fg: '#ff69d8', border: '#54e8ff', accent: '#ffe27a', glow: 1.35, serif: false, neon: true },
  neonCyan: { bg: ['#061a24', '#030b10'], fg: '#6ff2ff', border: '#ff6bd6', accent: '#ffe27a', glow: 1.35, serif: false, neon: true },
  neonGold: { bg: ['#251305', '#120801'], fg: '#ffd166', border: '#ff6bd6', accent: '#7ff4ff', glow: 1.3, serif: false, neon: true },
  modern: { bg: ['#1d3042', '#0e1b28'], fg: '#f3f9fd', border: '#72c8da', accent: '#ffd166', glow: 0.62, serif: false },
};

// 中英文字号自适应：把文字压进 maxW × maxH
function fitFont(ctx, text, maxW, maxH, weight, family, maxPx) {
  let size = Math.max(10, Math.floor(maxPx));
  ctx.font = `${weight} ${size}px ${family}`;
  let w = ctx.measureText(text).width;
  if (w > maxW) {
    size = Math.max(10, Math.floor(size * (maxW / w)));
    ctx.font = `${weight} ${size}px ${family}`;
  }
  // 有些字符偏高，再按高度收一次
  if (size > maxH) {
    size = Math.max(10, Math.floor(maxH));
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function paintBoard(ctx, cw, ch, st, radius) {
  const pad = Math.max(4, Math.round(ch * 0.04));
  const grad = ctx.createLinearGradient(0, 0, 0, ch);
  grad.addColorStop(0, Array.isArray(st.bg) ? st.bg[0] : st.bg);
  grad.addColorStop(1, Array.isArray(st.bg) ? st.bg[1] : st.bg);
  roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius);
  ctx.fillStyle = grad;
  ctx.fill();
  // 霓虹板：外沿发光描边
  if (st.neon) {
    ctx.save();
    ctx.shadowColor = st.border;
    ctx.shadowBlur = Math.max(8, ch * 0.13);
    ctx.lineWidth = Math.max(3, ch * 0.045);
    ctx.strokeStyle = st.border;
    roundRectPath(ctx, pad + 3, pad + 3, cw - pad * 2 - 6, ch - pad * 2 - 6, radius * 0.82);
    ctx.stroke();
    ctx.restore();
    // 四角小灯点
    ctx.fillStyle = st.accent;
    for (const [dx, dy] of [[pad + 14, pad + 14], [cw - pad - 14, pad + 14], [pad + 14, ch - pad - 14], [cw - pad - 14, ch - pad - 14]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(2, ch * 0.022), 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.lineWidth = Math.max(3, ch * 0.036);
    ctx.strokeStyle = st.border;
    roundRectPath(ctx, pad + 2, pad + 2, cw - pad * 2 - 4, ch - pad * 2 - 4, radius * 0.88);
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(1, ch * 0.012);
    roundRectPath(ctx, pad + Math.max(7, ch * 0.06), pad + Math.max(7, ch * 0.06), cw - pad * 2 - Math.max(14, ch * 0.12), ch - pad * 2 - Math.max(14, ch * 0.12), radius * 0.7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/**
 * 生成可读的招牌材质：深色/渐变底板 + 大号主标题 + 可选副标题 + 霓虹发光字。
 * 仅在 build 调用时访问 document。
 */
const SIGN_TEX_CACHE = new Map();

function buildSignTexture(text, w, h, styleName, o = {}) {
  const st = SIGN_STYLES[styleName] || SIGN_STYLES.wood;
  const aspect = Math.max(0.5, w / Math.max(0.01, h));
  let cw = o.res || (aspect >= 3.2 ? 768 : aspect >= 1.5 ? 640 : 512);
  let ch = Math.round(cw / aspect);
  if (ch < 96) { ch = 96; cw = Math.round(ch * aspect); }
  if (ch > 640) { ch = 640; cw = Math.round(ch * aspect); }
  cw = Math.max(256, cw);
  ch = Math.max(96, ch);

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const family = st.serif ? FONT_SERIF : FONT_SANS;
  const main = String(text);
  const sub = o.sub ? String(o.sub) : '';

  if (ctx) {
    ctx.clearRect(0, 0, cw, ch);
    paintBoard(ctx, cw, ch, st, Math.round(ch * 0.14));
    const padX = cw * 0.09;
    const maxW = cw - padX * 2;
    let mainCy, mainH, subH = 0, subCy = 0;
    if (sub) {
      mainH = ch * 0.46;
      subH = ch * 0.2;
      mainCy = ch * 0.425;
      subCy = ch * 0.785;
    } else {
      mainH = ch * 0.58;
      mainCy = ch * 0.52;
    }
    const mainPx = fitFont(ctx, main, maxW, mainH, 900, family, ch * 0.78);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (st.neon) {
      // 霓虹字：多重外发光 + 亮芯
      ctx.save();
      ctx.shadowColor = o.glowColor || st.fg;
      ctx.shadowBlur = ch * 0.2;
      ctx.fillStyle = st.fg;
      ctx.fillText(main, cw / 2, mainCy + ch * 0.01);
      ctx.fillText(main, cw / 2, mainCy + ch * 0.01);
      ctx.restore();
      ctx.lineWidth = Math.max(1.5, mainPx * 0.03);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.6;
      ctx.strokeText(main, cw / 2, mainCy);
      ctx.globalAlpha = 1;
      ctx.fillStyle = tintColor(st.fg, 0.55);
      ctx.fillText(main, cw / 2, mainCy);
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = ch * 0.03;
      ctx.shadowOffsetY = Math.max(1, ch * 0.012);
      ctx.fillStyle = st.fg;
      ctx.fillText(main, cw / 2, mainCy);
      ctx.restore();
    }
    if (sub) {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = st.accent;
      const subPx = fitFont(ctx, sub, maxW * 0.96, subH, 700, FONT_SANS, ch * 0.3);
      ctx.globalAlpha = 0.96;
      ctx.fillText(sub, cw / 2, subCy);
      ctx.globalAlpha = 1;
      ctx.restore();
      // 副标题两侧短横线
      ctx.strokeStyle = st.accent;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(1.5, ch * 0.015);
      const lineW = Math.min(cw * 0.11, 90);
      const gapW = Math.max(subPx * sub.length * 0.5 + 20, 60);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        const x0 = cw / 2 + s * (gapW + lineW / 2);
        ctx.moveTo(cw / 2 + s * gapW, subCy);
        ctx.lineTo(cw / 2 + s * (gapW + lineW), subCy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 取（并缓存）招牌纹理；每次 build 仍返回独立材质，
 * 既避免重建世界时重复绘制/上传同一块招牌，又便于主循环按建筑控制夜间亮度。
 */
function makeSignMaterial(text, w, h, styleName, o = {}) {
  const st = SIGN_STYLES[styleName] || SIGN_STYLES.wood;
  const key = `${styleName}|${text}|${o.sub || ''}|${Math.round(w * 10)}x${Math.round(h * 10)}|${o.res || 0}`;
  let tex = SIGN_TEX_CACHE.get(key);
  if (!tex) {
    tex = buildSignTexture(text, w, h, styleName, o);
    if (SIGN_TEX_CACHE.size < 320) SIGN_TEX_CACHE.set(key, tex);
  }
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: o.glow ?? st.glow ?? 0.45,
    roughness: 0.58,
    metalness: 0.0,
  });
  mat.userData.night = true;
  mat.userData.sign = true;
  mat.userData.sharedMap = true; // 纹理走模块级缓存，renderer.disposeTree 不应销毁共享贴图
  return mat;
}

// 共享纹理（只在首次 build 时创建，重建建筑时复用，避免反复占用显存）
const SHARED_TEX = { flag: null, clock: null };

function makeStar(ctx, cx, cy, R, r, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function getFlagTexture() {
  if (SHARED_TEX.flag) return SHARED_TEX.flag;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 384, 256);
    g.addColorStop(0, '#e3352a');
    g.addColorStop(1, '#b8201a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 384, 256);
    // 轻微布面折光
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) ctx.fillRect(30 + i * 96, 0, 24, 256);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe04d';
    makeStar(ctx, 72, 66, 40, 16);
    ctx.fill();
    for (const [x, y, a] of [[142, 26, -0.35], [162, 60, 0.12], [160, 100, -0.12], [140, 128, 0.35]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      makeStar(ctx, 0, 0, 14, 5.6, -Math.PI / 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,235,200,0.34)';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, 380, 252);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  SHARED_TEX.flag = tex;
  return tex;
}

function getClockTexture() {
  if (SHARED_TEX.clock) return SHARED_TEX.clock;
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // 深蓝钟楼底板
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#233a52');
    bg.addColorStop(1, '#0f1e2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#d8b25c';
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, S - 28, S - 28);
    ctx.strokeStyle = 'rgba(255,230,170,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(34, 34, S - 68, S - 68);
    // 表盘
    const cx = S / 2, cy = S / 2, R = 186;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 12, 0, TAU);
    ctx.fillStyle = '#c9a14e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    const face = ctx.createRadialGradient(cx - 60, cy - 70, 20, cx, cy, R);
    face.addColorStop(0, '#fffaf0');
    face.addColorStop(1, '#eadfc4');
    ctx.fillStyle = face;
    ctx.fill();
    ctx.strokeStyle = '#7a5c2c';
    ctx.lineWidth = 6;
    ctx.stroke();
    // 刻度
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU - Math.PI / 2;
      const major = i % 5 === 0;
      const r1 = R - (major ? 34 : 16);
      const r2 = R - 9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.strokeStyle = major ? '#2c2a27' : '#8d8068';
      ctx.lineWidth = major ? 8 : 3;
      ctx.stroke();
    }
    // 12/3/6/9 数字
    ctx.fillStyle = '#2c2a27';
    ctx.font = `700 46px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [n, a] of [[12, -Math.PI / 2], [3, 0], [6, Math.PI / 2], [9, Math.PI]]) {
      ctx.fillText(String(n), cx + Math.cos(a) * (R - 68), cy + Math.sin(a) * (R - 68));
    }
    // 10:10 指针
    const drawHand = (angle, len, width, col) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-width * 0.6, 0);
      ctx.lineTo(-width * 0.25, -len);
      ctx.lineTo(0, -len - width);
      ctx.lineTo(width * 0.25, -len);
      ctx.lineTo(width * 0.6, 0);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    };
    drawHand(((10 + 10 / 60) / 12) * TAU - Math.PI * 0.5 - Math.PI * 0.5, 92, 17, '#1e2a36');
    drawHand((10 / 60) * TAU - Math.PI, 142, 12, '#1e2a36');
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, TAU);
    ctx.fillStyle = '#c9a14e';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  SHARED_TEX.clock = tex;
  return tex;
}

// ----------------------------------------------------------------------------
// 四、建筑装配器 Kit：顶点色 + 分桶合并 + 窗户 / 霓虹 / 招牌 / 环境小品
// ----------------------------------------------------------------------------
class Kit {
  constructor(spec, arch) {
    this.spec = spec;
    this.arch = arch;
    this.root = new THREE.Group();
    this.root.name = `building:${arch}`;
    const rawSeed = spec.id ?? spec.slot ?? null;
    const baseSeed = rawSeed != null && Number.isFinite(Number(rawSeed))
      ? Math.abs(Math.trunc(Number(rawSeed)))
      : hashStr(`${spec.name || ''}|${arch}`);
    this.seed = baseSeed;
    this.solidGeos = { matte: [], trim: [], metal: [] };
    this.winGeos = new Map();      // 玻璃材质 key -> BufferGeometry[]
    this.neonGeos = new Map();     // 发光颜色 hex -> BufferGeometry[]
    this.glowGeos = [];            // 地面霓虹光池（半透明叠加，单独 Mesh）
    this.winMats = [];
    this.nightMats = [];
    this.signMeshes = [];
    this.solidMats = null;
    this.poolMat = null;
    this.drawCalls = 0;
  }

  pick(arr, offset = 0) {
    return arr[((this.seed + offset) % arr.length + arr.length) % arr.length];
  }

  // ---- 底层入桶 ----
  _emit(kind, key, geo, col, x = 0, y = 0, z = 0, o = {}) {
    const g = cleanGeometry(geo);
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'XYZ');
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m4.compose(_v, _q, _s);
    g.applyMatrix4(_m4);
    if (kind === 'solid' || kind === 'glow') {
      const c = colorOf(col);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    if (kind === 'solid') this.solidGeos[key].push(g);
    else if (kind === 'win') {
      let a = this.winGeos.get(key); if (!a) { a = []; this.winGeos.set(key, a); }
      a.push(g);
    } else if (kind === 'neon') {
      let a = this.neonGeos.get(key); if (!a) { a = []; this.neonGeos.set(key, a); }
      a.push(g);
    } else if (kind === 'glow') this.glowGeos.push(g);
    return g;
  }

  // ---- 实体体块（顶点色） ----
  box(w, h, d, col, x = 0, y = 0, z = 0, o = {}) {
    return this._emit('solid', o.b || 'matte', UNIT.box, col, x, y, z, { sx: w, sy: h, sz: d, rx: o.rx, ry: o.ry, rz: o.rz });
  }

  cyl(rt, rb, h, seg, col, x = 0, y = 0, z = 0, o = {}) {
    const kind = o.b || 'matte';
    if (Math.abs(rt - rb) < 1e-6 && UNIT.cyl[seg]) {
      return this._emit('solid', kind, UNIT.cyl[seg], col, x, y, z, { sx: rt, sy: h, sz: rt, rx: o.rx, ry: o.ry, rz: o.rz });
    }
    return this._emit('solid', kind, new THREE.CylinderGeometry(rt, rb, h, seg, 1, false), col, x, y, z, { rx: o.rx, ry: o.ry, rz: o.rz });
  }

  cone(r, h, seg, col, x = 0, y = 0, z = 0, o = {}) {
    const u = UNIT.cone[seg] || new THREE.ConeGeometry(1, 1, seg);
    return this._emit('solid', o.b || 'matte', u, col, x, y, z,
      { sx: r * (o.sx ?? 1), sy: h * (o.sy ?? 1), sz: r * (o.sz ?? 1), rx: o.rx, ry: o.ry, rz: o.rz });
  }

  sphere(r, col, x = 0, y = 0, z = 0, o = {}) {
    const u = o.lo ? UNIT.sphereLo : UNIT.sphere;
    return this._emit('solid', o.b || 'matte', u, col, x, y, z,
      { sx: r * (o.sx ?? 1), sy: r * (o.sy ?? 1), sz: r * (o.sz ?? 1), rx: o.rx, ry: o.ry, rz: o.rz });
  }

  ico(r, col, x = 0, y = 0, z = 0, o = {}) {
    const u = o.lo ? UNIT.icoLo : UNIT.ico;
    return this._emit('solid', o.b || 'matte', u, col, x, y, z,
      { sx: r * (o.sx ?? 1), sy: r * (o.sy ?? 1), sz: r * (o.sz ?? 1), rx: o.rx, ry: o.ry, rz: o.rz });
  }

  torus(R, tube, col, x = 0, y = 0, z = 0, o = {}) {
    const g = new THREE.TorusGeometry(R, tube, 6, o.seg || 16, o.arc || TAU);
    return this._emit('solid', o.b || 'metal', g, col, x, y, z, { rx: o.rx, ry: o.ry, rz: o.rz });
  }

  /** 挤出多边形（XY 平面，沿 Z 居中挤出）。points 需逆时针。 */
  extrude(points, depth, col, x = 0, y = 0, z = 0, o = {}) {
    const shape = new THREE.Shape();
    points.forEach(([px, py], i) => { if (i) shape.lineTo(px, py); else shape.moveTo(px, py); });
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
    g.translate(0, 0, -depth / 2);
    return this._emit('solid', o.b || 'matte', g, col, x, y, z, { rx: o.rx, ry: o.ry, rz: o.rz });
  }

  // ---- 玻璃（只进 winMats；主渲染器按夜晚 + 是否有人点亮） ----
  winBox(w, h, d, key, x = 0, y = 0, z = 0, o = {}) {
    return this._emit('win', key, UNIT.box, 0, x, y, z, { sx: w, sy: h, sz: d, rx: o.rx, ry: o.ry, rz: o.rz });
  }

  winPart(key, geo, x = 0, y = 0, z = 0, o = {}) {
    return this._emit('win', key, geo, 0, x, y, z, o);
  }

  // ---- 夜间常亮霓虹 / 灯串 / 警灯（进 nightMats，按颜色合并） ----
  neonBox(w, h, d, hex, x = 0, y = 0, z = 0, o = {}) {
    return this._emit('neon', hex, UNIT.box, 0, x, y, z, { sx: w, sy: h, sz: d, rx: o.rx, ry: o.ry, rz: o.rz });
  }

  neonSphere(r, hex, x = 0, y = 0, z = 0, o = {}) {
    const u = o.lo ? UNIT.sphereLo : UNIT.sphere;
    return this._emit('neon', hex, u, 0, x, y, z, { sx: r, sy: r, sz: r, rx: o.rx, ry: o.ry, rz: o.rz });
  }

  neonCyl(rt, rb, h, seg, hex, x = 0, y = 0, z = 0, o = {}) {
    if (Math.abs(rt - rb) < 1e-6 && UNIT.cyl[seg]) {
      return this._emit('neon', hex, UNIT.cyl[seg], 0, x, y, z, { sx: rt, sy: h, sz: rt, rx: o.rx, ry: o.ry, rz: o.rz });
    }
    return this._emit('neon', hex, new THREE.CylinderGeometry(rt, rb, h, seg, 1, false), 0, x, y, z, { rx: o.rx, ry: o.ry, rz: o.rz });
  }

  neonTorus(R, tube, hex, x = 0, y = 0, z = 0, o = {}) {
    const g = new THREE.TorusGeometry(R, tube, 6, o.seg || 18, o.arc || TAU);
    return this._emit('neon', hex, g, 0, x, y, z, { rx: o.rx, ry: o.ry, rz: o.rz });
  }

  /** 地面半透明霓虹光池（叠加混合，1 个 Mesh 合并多色圆盘） */
  glowDisc(x, z, r, hex, y = 0.62) {
    return this._emit('glow', 'pool', UNIT.circle, hex, x, y, z, { sx: r, sy: r, sz: 1, rx: -Math.PI / 2 });
  }

  // ---- 文字招牌 / 钟面 / 国旗 ----
  sign(text, w, h, x, y, z, o = {}) {
    const txt = String(text ?? '').trim();
    if (!txt) return null;
    const mat = makeSignMaterial(txt, w, h, o.style || 'wood', o);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.name = 'sign';
    mesh.position.set(x, y, z);
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.rz) mesh.rotation.z = o.rz;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    this.root.add(mesh);
    this.signMeshes.push(mesh);
    this.nightMats.push(mat);
    return mesh;
  }

  clock(x, y, z, size = 12) {
    const tex = getClockTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.68, roughness: 0.5, metalness: 0.05,
    });
    mat.userData.night = true;
    mat.userData.sharedMap = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.name = 'clock';
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    this.root.add(mesh);
    this.nightMats.push(mat);
    // 金色外环
    this.torus(size * 0.505, size * 0.045, '#d8b15a', x, y, z + 0.15, { b: 'metal', seg: 28 });
    return mesh;
  }

  flag(x, y, z, w = 15, h = 9.5, o = {}) {
    const mat = new THREE.MeshStandardMaterial({
      map: getFlagTexture(), roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide,
      emissive: 0x3a0d0a, emissiveIntensity: 0.12,
    });
    mat.userData.sharedMap = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.name = 'flag';
    mesh.position.set(x, y, z);
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.root.add(mesh);
    return mesh;
  }

  // ---- 建筑构件 ----
  /** 正立面窗（朝 +z）；x/y 为窗心，zw 为墙面 z。带立体窗框、中梃、窗台、可选花箱/百叶/拱顶 */
  frontWindow(x, y, zw, w, h, o = {}) {
    const mat = o.mat || 'warm';
    const frame = o.frame || '#f3ead8';
    const fw = o.frameW ?? 2.0;
    const zG = zw + 0.7;
    this.winBox(w, h, 1.2, mat, x, y, zG);
    const zF = zw + 1.0;
    const fd = 2.6;
    this.box(w + fw * 2, fw, fd, frame, x, y + h / 2 + fw / 2, zF, { b: 'trim' });
    if (!o.arch) this.box(w + fw * 2, fw, fd, frame, x, y - h / 2 - fw / 2, zF, { b: 'trim' });
    this.box(fw, h, fd, frame, x - w / 2 - fw / 2, y, zF, { b: 'trim' });
    this.box(fw, h, fd, frame, x + w / 2 + fw / 2, y, zF, { b: 'trim' });
    const cols = o.cols ?? 1;
    const rows = o.rows ?? 1;
    for (let c = 1; c < cols; c++) this.box(fw * 0.55, h, 2.4, frame, x - w / 2 + (w * c) / cols, y, zF + 0.35, { b: 'trim' });
    for (let r = 1; r < rows; r++) this.box(w, fw * 0.55, 2.4, frame, x, y - h / 2 + (h * r) / rows, zF + 0.35, { b: 'trim' });
    if (o.sill !== false) this.box(w + fw * 2 + 3, 1.8, 4.2, o.sillCol || frame, x, y - h / 2 - fw - 0.9, zw + 1.6, { b: 'trim' });
    if (o.arch) {
      const r = w / 2;
      this._emit('solid', 'trim', UNIT.halfCyl, frame, x, y + h / 2, zw + 0.35, { sx: r + fw, sy: 1.4, sz: r + fw, rx: Math.PI / 2 });
      this.winPart(mat, UNIT.halfCyl, x, y + h / 2, zw + 0.8, { sx: r, sy: 1.2, sz: r, rx: Math.PI / 2 });
      this.box(1.3, 1.8, 2.4, frame, x, y + h / 2 + r + fw * 0.4, zw + 1.0, { b: 'trim' });
    }
    if (o.flower) this.flowerBox(x, y - h / 2 - fw - 0.9, zw + 2.6, Math.min(w * 0.86, w - 1), o.flowers || 5);
    if (o.shutters) {
      for (const s of [-1, 1]) this.box(3.4, h * 0.94, 1.2, o.shutters, x + s * (w / 2 + fw + 2.3), y, zw + 0.9, { b: 'trim' });
    }
    return y + h / 2;
  }

  /** 侧立面窗；side=-1 朝 -x（左墙），side=+1 朝 +x（右墙） */
  sideWindow(side, xWall, y, z, w, h, o = {}) {
    const mat = o.mat || 'warm';
    const frame = o.frame || '#f3ead8';
    const fw = o.frameW ?? 2.0;
    const sx = side < 0 ? -1 : 1;
    this.winBox(1.2, h, w, mat, xWall + sx * 0.7, y, z);
    const xF = xWall + sx * 1.0;
    this.box(2.6, fw, w + fw * 2, frame, xF, y + h / 2 + fw / 2, z, { b: 'trim' });
    this.box(2.6, fw, w + fw * 2, frame, xF, y - h / 2 - fw / 2, z, { b: 'trim' });
    this.box(2.6, h, fw, frame, xF, y, z - w / 2 - fw / 2, { b: 'trim' });
    this.box(2.6, h, fw, frame, xF, y, z + w / 2 + fw / 2, { b: 'trim' });
    const cols = o.cols ?? 1;
    const rows = o.rows ?? 1;
    for (let c = 1; c < cols; c++) this.box(2.4, h, fw * 0.55, frame, xF + sx * 0.35, y, z - w / 2 + (w * c) / cols, { b: 'trim' });
    for (let r = 1; r < rows; r++) this.box(2.4, fw * 0.55, w, frame, xF + sx * 0.35, y - h / 2 + (h * r) / rows, z, { b: 'trim' });
    if (o.sill !== false) this.box(4.2, 1.8, w + fw * 2 + 3, o.sillCol || frame, xWall + sx * 1.6, y - h / 2 - fw - 0.9, z, { b: 'trim' });
    return y + h / 2;
  }

  /** 圆形/椭圆窗（正面）；r 为半径 */
  roundWindow(x, y, zw, r, o = {}) {
    const mat = o.mat || 'warm';
    const frame = o.frame || '#f3ead8';
    this.cyl(r + 1.7, r + 1.7, 1.6, 16, frame, x, y, zw + 0.25, { rx: Math.PI / 2, b: 'trim' });
    this._emit('win', mat, UNIT.cyl[16], 0, x, y, zw + 0.85, { sx: r, sy: 1.2, sz: r, rx: Math.PI / 2 });
    this.box(r * 0.22, r * 2, 0.8, frame, x, y, zw + 1.45, { b: 'trim' });
    this.box(r * 2, r * 0.22, 0.8, frame, x, y, zw + 1.45, { b: 'trim' });
    return y + r;
  }

  /** 正门（框、玻璃门扇、中梃、把手、门槛全部立体）；返回门顶 y */
  door(x, zw, w = 12, h = 20, o = {}) {
    const y0 = o.y0 ?? 0.9;
    const frame = o.frame || '#f2e8d5';
    const fw = o.frameW ?? 2.0;
    const mat = o.mat || 'warm';
    const glass = o.glass !== false;
    const zF = zw + 1.0;
    this.box(w + fw * 2, fw, 3.0, frame, x, y0 + h + fw / 2, zF, { b: 'trim' });
    this.box(fw, h, 3.0, frame, x - w / 2 - fw / 2, y0 + h / 2, zF, { b: 'trim' });
    this.box(fw, h, 3.0, frame, x + w / 2 + fw / 2, y0 + h / 2, zF, { b: 'trim' });
    if (glass) {
      this.winBox(w - 1.2, h - 1.0, 1.2, mat, x, y0 + h / 2 + 0.2, zw + 0.8);
      this.box(w * 0.1, h - 1.0, 1.6, frame, x, y0 + h / 2 + 0.2, zw + 1.6, { b: 'trim' });
      const rows = o.rows ?? 2;
      for (let i = 1; i < rows; i++) this.box(w - 1.4, 0.9, 1.6, frame, x, y0 + 1.0 + ((h - 1.6) * i) / rows, zw + 1.6, { b: 'trim' });
    } else {
      this.box(w - 1.0, h - 0.8, 1.4, o.col || '#6a4a34', x, y0 + h / 2 + 0.2, zw + 0.8, { b: 'trim' });
    }
    const hc = o.handle || '#e8c16b';
    this.box(1.22, 4.0, 1.4, hc, x - 1.6, y0 + h * 0.44, zw + 2.1, { b: 'metal' });
    if (o.double !== false) this.box(1.22, 4.0, 1.4, hc, x + 1.6, y0 + h * 0.44, zw + 2.1, { b: 'metal' });
    this.box(w + 2, 0.8, 3.0, o.stepCol || '#b8ae9c', x, y0 - 0.34, zw + 2.0, { b: 'trim' });
    return y0 + h + fw;
  }

  /** 台阶（从 zEdge 处的平台顶高度 height 向下、往 +z 延伸到 depth） */
  stairs(x, zEdge, width, height, o = {}) {
    const steps = o.steps ?? 4;
    const depth = o.depth ?? 9;
    const col = o.col || '#d8cdb8';
    const run = depth / steps;
    for (let i = 0; i < steps; i++) {
      const top = (height * (i + 1)) / steps;
      const zc = zEdge + (steps - 1 - i + 0.5) * run;
      this.box(width, top, run + 0.18, i % 2 ? col : tintColor(col, 0.08), x, top / 2, zc, { b: 'trim' });
    }
    if (o.cheeks) {
      const cw = o.cheekW ?? 4.5;
      for (const s of [-1, 1]) {
        this.box(cw, height + 2.2, depth + 1.2, o.cheekCol || tintColor(col, -0.1), x + s * (width / 2 + cw / 2), (height + 2.2) / 2, zEdge + depth / 2, { b: 'trim' });
        this.sphere(cw * 0.62, o.ballCol || '#e8c16b', x + s * (width / 2 + cw / 2), height + 3.2, zEdge + depth + 0.2, { lo: true, b: 'metal' });
      }
    }
    return zEdge + depth;
  }

  /** 罗马柱 / 门廊立柱：柱础 + 锥度柱身 + 柱头（可选金箍） */
  column(x, yBase, z, h, r = 2.8, col = '#f6f0e2', o = {}) {
    const b = o.b || 'matte';
    const cap = o.capCol || tintColor(col, 0.06);
    this.box(r * 2.8, 2.2, r * 2.8, o.baseCol || cap, x, yBase + 1.1, z, { b });
    this.cyl(r * 0.88, r, Math.max(2, h - 4.4), 12, col, x, yBase + 2.2 + (h - 4.4) / 2, z, { b });
    this.box(r * 2.9, 2.0, r * 2.9, cap, x, yBase + h - 1.0, z, { b });
    if (o.gold) {
      this.box(r * 3.06, 1.0, r * 3.06, o.gold, x, yBase + h - 2.4, z, { b: 'metal' });
      this.box(r * 2.5, 0.7, r * 2.5, o.gold, x, yBase + 2.7, z, { b: 'metal' });
    }
  }

  /** 外挑阳台：混凝土挑板 + 立体金属栏杆 + 斜撑 + 可选花槽 */
  balcony(x, topY, zw, w, o = {}) {
    const depth = o.depth ?? 7.2;
    const railH = o.railH ?? 9.0;
    const slabCol = o.slabCol || '#d8cec0';
    const railCol = o.railCol || '#3d4a54';
    this.box(w, 1.6, depth, slabCol, x, topY - 0.8, zw + depth / 2 - 0.3, { b: 'trim' });
    for (const s of [-1, 1]) this.box(1.2, 4.4, 5.4, slabCol, x + s * (w / 2 - 2.4), topY - 3.3, zw + 2.3, { b: 'trim' });
    const zr = zw + depth - 0.35;
    this.box(w, 1.0, 1.3, railCol, x, topY + railH, zr, { b: 'metal' });
    this.box(w, 0.7, 0.8, railCol, x, topY + 2.5, zr, { b: 'metal' });
    const n = Math.max(3, Math.round(w / 4.2));
    for (let i = 0; i <= n; i++) {
      const px = x - w / 2 + (w * i) / n;
      this.box(0.75, railH - 1.3, 0.75, railCol, px, topY + railH / 2 + 0.5, zr, { b: 'metal' });
    }
    for (const s of [-1, 1]) {
      const px = x + s * (w / 2 - 0.35);
      this.box(0.9, 0.9, depth - 0.6, railCol, px, topY + railH, zw + depth / 2 - 0.25, { b: 'metal' });
      this.box(0.75, railH - 1.3, 0.75, railCol, px, topY + railH / 2 + 0.5, zr, { b: 'metal' });
      this.box(0.75, railH - 1.3, 0.75, railCol, px, topY + railH / 2 + 0.5, zw + 0.5, { b: 'metal' });
    }
    if (o.plant) {
      this.box(w * 0.34, 2.6, 2.4, '#7a9a66', x + w * 0.23, topY + 1.3, zr - 1.6, { b: 'trim' });
      this.ico(2.0, '#5c8a52', x + w * 0.23, topY + 3.3, zr - 1.6, { lo: true });
    }
  }

  /** 窗台花箱：y 为花箱底部高度，z 为花箱中心 */
  flowerBox(x, y, z, w, count = 5) {
    this.box(w, 3.2, 3.6, '#7a5639', x, y + 1.6, z, { b: 'trim' });
    this.box(w * 0.96, 0.7, 3.9, '#5e4028', x, y + 3.45, z, { b: 'trim' });
    const n = Math.max(2, count);
    for (let i = 0; i < n; i++) {
      const px = x - w * 0.36 + (w * 0.72 * i) / Math.max(1, n - 1);
      const c = FLOWER_COLORS[(this.seed + i) % FLOWER_COLORS.length];
      this.ico(1.55, i % 2 ? '#4f7d47' : '#5f8f50', px, y + 4.0, z + (i % 2 ? 0.5 : -0.5), { lo: true, sy: 0.85 });
      this.sphere(1.05, c, px, y + 5.05, z + ((i % 3) - 1) * 0.65, { lo: true });
    }
    this.ico(1.5, '#5f8f50', x - w * 0.48, y + 3.6, z + 0.8, { lo: true });
    this.ico(1.5, '#4f7d47', x + w * 0.48, y + 3.5, z - 0.6, { lo: true });
  }

  /** 地面花坛（带石沿、绿植和一排花） */
  planter(x, z, w, d, o = {}) {
    const y = o.y ?? 0;
    const col = o.col || '#cdbfa8';
    this.box(w, 3.2, d, col, x, y + 1.6, z, { b: 'trim' });
    this.box(w + 1.6, 0.8, d + 1.6, tintColor(col, 0.14), x, y + 3.4, z, { b: 'trim' });
    this.box(w - 2.0, 0.8, d - 2.0, '#5b7a4a', x, y + 3.9, z, { b: 'matte' });
    const n = Math.max(2, Math.round(w / 5));
    for (let i = 0; i < n; i++) {
      const px = x - w * 0.36 + (w * 0.72 * i) / Math.max(1, n - 1);
      const c = FLOWER_COLORS[(this.seed + i * 3) % FLOWER_COLORS.length];
      this.ico(2.5, i % 2 ? '#4c7c48' : '#639357', px, y + 5.2, z + (i % 2 ? 0.9 : -0.6), { lo: true, sy: 0.85 });
      this.sphere(1.1, c, px + 0.8, y + 6.9, z + 0.7, { lo: true });
      this.sphere(0.95, c, px - 0.9, y + 6.6, z - 0.5, { lo: true });
    }
  }

  /** 灌木球 */
  shrub(x, z, r = 5, o = {}) {
    const y = o.y ?? 0;
    this.cyl(r * 0.16, r * 0.24, r * 0.95, 6, '#6d5138', x, y + r * 0.47, z);
    this.ico(r, o.col || '#4e7f4b', x, y + r * 1.26, z, { sx: 1.08, sy: 0.94, sz: 1.08 });
    this.ico(r * 0.7, '#5f9354', x + r * 0.6, y + r * 1.02, z + r * 0.25, { lo: true });
    this.ico(r * 0.66, '#447342', x - r * 0.58, y + r * 1.2, z - r * 0.2, { lo: true });
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + (this.seed % 7) * 0.4;
      this.sphere(r * 0.17, FLOWER_COLORS[(this.seed + i) % FLOWER_COLORS.length], x + Math.cos(a) * r * 0.62, y + r * 1.62, z + Math.sin(a) * r * 0.62, { lo: true });
    }
  }

  /** 树：kind='pine' 松树 / 'round' 阔叶树 / 'cypress' 塔柏 */
  tree(x, z, h = 22, o = {}) {
    const y = o.y ?? 0;
    const kind = o.kind || 'round';
    if (kind === 'pine') {
      this.cyl(h * 0.045, h * 0.075, h * 0.42, 7, '#6a4b33', x, y + h * 0.21, z);
      const g1 = o.col || '#2f5d43';
      this.cone(h * 0.43, h * 0.46, 8, g1, x, y + h * 0.42, z);
      this.cone(h * 0.35, h * 0.4, 8, tintColor(g1, 0.08), x, y + h * 0.63, z);
      this.cone(h * 0.26, h * 0.36, 8, tintColor(g1, 0.15), x, y + h * 0.83, z);
    } else if (kind === 'cypress') {
      this.cyl(h * 0.04, h * 0.06, h * 0.22, 6, '#6a4b33', x, y + h * 0.11, z);
      this.cone(h * 0.2, h * 0.9, 8, o.col || '#3a6b4c', x, y + h * 0.52, z);
    } else {
      this.cyl(h * 0.06, h * 0.095, h * 0.52, 7, '#735338', x, y + h * 0.26, z);
      this.ico(h * 0.29, o.col || '#4f8250', x, y + h * 0.7, z, { sx: 1.06, sy: 0.96, sz: 1.06 });
      this.ico(h * 0.22, '#5e9659', x + h * 0.2, y + h * 0.58, z + h * 0.08, { lo: true });
      this.ico(h * 0.21, '#42744a', x - h * 0.2, y + h * 0.76, z - h * 0.12, { lo: true });
      this.ico(h * 0.16, '#6aa35f', x + h * 0.04, y + h * 0.92, z - h * 0.06, { lo: true });
    }
  }

  /** 木栅栏（尖头栅栏板 + 上下横档 + 立柱球帽）；线段端点即围栏中心线 */
  fence(x1, z1, x2, z2, o = {}) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const h = o.h ?? 9;
    const col = o.col || '#d9bb91';
    const capCol = o.capCol || '#f1ddbd';
    const n = Math.max(1, Math.floor(len / (o.gap ?? 3.0)));
    const at = (t) => [x1 + dx * t, z1 + dz * t];
    const [mx, mz] = at(0.5);
    if (alongX) {
      this.box(len, 1.3, 1.4, tintColor(col, -0.18), mx, h * 0.72, mz, { b: 'trim' });
      this.box(len, 1.1, 1.3, tintColor(col, -0.1), mx, h * 0.3, mz, { b: 'trim' });
    } else {
      this.box(1.4, 1.3, len, tintColor(col, -0.18), mx, h * 0.72, mz, { b: 'trim' });
      this.box(1.3, 1.1, len, tintColor(col, -0.1), mx, h * 0.3, mz, { b: 'trim' });
    }
    for (let i = 0; i <= n; i++) {
      const [px, pz] = at(i / n);
      if (alongX) this.box(1.9, h, 1.3, col, px, h / 2 + 0.3, pz, { b: 'trim' });
      else this.box(1.3, h, 1.9, col, px, h / 2 + 0.3, pz, { b: 'trim' });
      this.cone(1.75, 2.3, 4, capCol, px, h + 1.55, pz, { ry: Math.PI / 4, b: 'trim' });
    }
    const posts = Math.max(1, Math.round(len / (o.postEvery ?? 12)));
    for (let i = 0; i <= posts; i++) {
      const [px, pz] = at(i / posts);
      this.box(3.2, h + 2.6, 3.2, tintColor(col, -0.22), px, (h + 2.6) / 2 + 0.3, pz, { b: 'trim' });
      this.sphere(2.1, capCol, px, h + 3.9, pz, { lo: true });
    }
  }

  /** 门口立式门牌：两根木柱 + 小横梁 + 顶板 + 清晰文字牌 */
  standingSign(text, x, z, o = {}) {
    const w = o.w ?? 19, h = o.h ?? 6.8;
    const postH = o.postH ?? 13;
    const y0 = o.y ?? 0;
    const postCol = o.postCol || '#6b4a30';
    const cy = y0 + postH - h / 2 + 1.0;
    for (const s of [-1, 1]) {
      this.box(1.9, postH, 1.9, postCol, x + s * w * 0.34, y0 + postH / 2, z, { b: 'trim' });
      this.box(3.2, 1.2, 3.2, tintColor(postCol, -0.2), x + s * w * 0.34, y0 + 0.6, z, { b: 'trim' });
    }
    this.box(w + 5, 1.6, 2.8, tintColor(postCol, -0.12), x, y0 + postH + 0.9, z, { b: 'trim' });
    this.box(w + 2.2, h + 2.4, 2.0, '#3e2b1c', x, cy + 0.2, z - 0.1, { b: 'trim' });
    this.sign(text, w, h, x, cy + 0.2, z + 0.95, { style: o.style || 'wood', res: 640 });
    return y0 + postH + 1.7;
  }

  /** 空调外机（带风扇盘、百叶、支架）；face: front / left / right */
  acUnit(x, y, z, face = 'front', o = {}) {
    const body = o.col || '#e9e6df';
    const l = (lx, lz) => {
      if (face === 'right') return [x + lz, z - lx, Math.PI / 2];
      if (face === 'left') return [x - lz, z + lx, -Math.PI / 2];
      if (face === 'back') return [x - lx, z - lz, Math.PI];
      return [x + lx, z + lz, 0];
    };
    const put = (w, h, d, col, lx, ly, lz, b = 'trim') => {
      const [wx, wz, ry] = l(lx, lz);
      this.box(w, h, d, col, wx, y + ly, wz, { ry, b });
    };
    put(8.8, 6.2, 4.4, body, 0, 3.5, 0);
    // 百叶
    for (let i = 0; i < 4; i++) put(3.6, 0.55, 0.5, '#6c7a80', -1.8, 1.6 + i * 1.15, 2.35);
    // 风扇盘
    const [fx, fz, fry] = l(1.7, 2.45);
    this.cyl(2.35, 2.35, 0.9, 10, '#7b868b', fx, y + 3.5, fz, { rx: Math.PI / 2, ry: fry, b: 'trim' });
    this.cyl(0.7, 0.7, 1.2, 8, '#4c565b', fx, y + 3.5, fz, { rx: Math.PI / 2, ry: fry, b: 'metal' });
    // 支架
    put(0.9, 1.6, 5.4, '#586268', -2.8, 0.1, 0.3, 'metal');
    put(0.9, 1.6, 5.4, '#586268', 2.8, 0.1, 0.3, 'metal');
  }

  /** 条纹遮阳棚（法式/商业），带垂边和端头支杆；zWall 为墙面，向 +z 下斜 */
  stripedAwning(x, zWall, w, depth, yWall, drop, colA, colB, stripes = 12) {
    const a = Math.atan2(drop, depth);
    const len = Math.hypot(depth, drop);
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      const cx = x - w / 2 + sw * (i + 0.5);
      const col = i % 2 ? colB : colA;
      this.box(sw + 0.08, 0.85, len, col, cx, yWall - drop / 2, zWall + depth / 2, { b: 'trim', rx: a });
      // 波浪垂边（小矩形 + 倒锥）
      const vz = zWall + depth + 0.28;
      const vy = yWall - drop - 1.05;
      this.box(sw * 0.92, 2.7, 0.75, col, cx, vy, vz, { b: 'trim' });
      this.cone(sw * 0.46, 1.7, 6, col, cx, vy - 2.1, vz, { b: 'trim', rx: Math.PI });
    }
    for (const s of [-1, 1]) {
      this.cyl(0.34, 0.34, len * 0.98, 6, '#4a3a30', x + s * (w / 2 - 0.35), yWall - drop / 2, zWall + depth / 2, { rx: a, b: 'metal' });
    }
  }

  /** 小圆桌 + 凳子/靠背椅 + 可选遮阳伞 */
  tableSet(x, z, o = {}) {
    const y = o.y ?? 0;
    const topR = o.topR ?? 4.6;
    const tableCol = o.tableCol || '#c99d6e';
    const seatCol = o.seatCol || '#5b4a44';
    const n = o.chairs ?? 2;
    const umbrella = o.umbrella || null;
    this.cyl(topR, topR, 0.95, 14, tableCol, x, y + 8.2, z, { b: 'trim' });
    this.cyl(topR * 0.86, topR * 0.86, 0.35, 14, tintColor(tableCol, 0.18), x, y + 8.75, z, { b: 'trim' });
    this.cyl(0.85, 0.85, 7.4, 8, '#6e6258', x, y + 4.2, z, { b: 'metal' });
    this.cyl(2.7, 3.1, 0.8, 10, '#6e6258', x, y + 0.4, z, { b: 'metal' });
    const R = topR + 3.2;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + (o.angle ?? 0.5);
      const sx = x + Math.cos(ang) * R;
      const sz = z + Math.sin(ang) * R;
      if (o.chair) {
        // 靠背椅：面向桌心
        const ry = Math.atan2(-Math.cos(ang), -Math.sin(ang));
        const L = (lx, lz) => [sx + lx * Math.cos(ry) + lz * Math.sin(ry), sz - lx * Math.sin(ry) + lz * Math.cos(ry)];
        const put = (w, h, d, col, lx, ly, lz, b = 'trim') => {
          const [wx, wz] = L(lx, lz);
          this.box(w, h, d, col, wx, y + ly, wz, { b, ry });
        };
        put(4.4, 0.9, 4.4, seatCol, 0, 4.5, 0);
        for (const ux of [-1.7, 1.7]) for (const uz of [-1.7, 1.7]) put(0.6, 4.1, 0.6, tintColor(seatCol, -0.2), ux, 2.05, uz, 'metal');
        put(4.4, 4.5, 0.8, seatCol, 0, 6.8, -2.05);
        for (const ux of [-1.75, 1.75]) put(0.55, 4.7, 0.6, tintColor(seatCol, -0.2), ux, 4.7, -2.05, 'metal');
      } else {
        this.cyl(2.0, 2.0, 0.9, 10, seatCol, sx, y + 4.7, sz, { b: 'trim' });
        this.cyl(0.55, 0.65, 4.1, 6, tintColor(seatCol, -0.2), sx, y + 2.2, sz, { b: 'metal' });
        this.cyl(1.55, 1.85, 0.5, 8, tintColor(seatCol, -0.2), sx, y + 0.3, sz, { b: 'metal' });
      }
    }
    if (umbrella) {
      const poleH = o.umbPole ?? 23.5;
      const r = o.umbR ?? 8.6;
      this.cyl(0.42, 0.42, poleH, 8, '#e9ddc6', x, y + poleH / 2, z, { b: 'metal' });
      this.cone(r, 4.0, 8, umbrella, x, y + poleH + 0.9, z, { b: 'trim' });
      this.cyl(r * 0.97, r * 0.97, 0.9, 8, tintColor(umbrella, 0.4), x, y + poleH - 0.6, z, { b: 'trim' });
      this.sphere(0.85, '#e8c16b', x, y + poleH + 3.1, z, { lo: true, b: 'metal' });
      // 伞骨（8 根细杆，放射）
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        this.box(r * 1.72, 0.35, 0.35, tintColor(umbrella, -0.22), x, y + poleH + 1.0, z, { b: 'trim', ry: a });
      }
    }
    return y + (umbrella ? 28 : 9.2);
  }

  /** 小汽车（轿车 / 厢式救护车、警车）；ry 为车头朝向（0 = 车头朝 +z） */
  car(x, z, color, o = {}) {
    const ry = o.ry ?? 0;
    const y = o.y ?? 0;
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const P = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
    const put = (w, h, d, col, lx, ly, lz, b = 'trim') => {
      const [wx, wz] = P(lx, lz);
      this.box(w, h, d, col, wx, y + ly, wz, { ry, b });
    };
    const van = o.type === 'van';
    const glassCol = '#263642';
    const dark = '#20252a';
    // 底盘 / 车身
    put(8.8, 1.8, 16.6, tintColor(color, -0.35), 0, 2.4, 0, 'matte');
    if (van) {
      put(8.8, 5.2, 17.0, color, 0, 4.9, 0);
      put(8.4, 2.4, 15.6, color, 0, 9.0, -0.4);
      // 前挡风
      put(7.2, 2.3, 0.7, glassCol, 0, 8.9, 7.55, 'trim');
      put(7.2, 2.1, 0.7, glassCol, 0, 8.9, -8.1, 'trim');
      for (const s of [-1, 1]) put(0.5, 2.0, 6.0, glassCol, s * 4.28, 8.9, 1.0, 'trim');
    } else {
      put(8.8, 4.0, 16.8, color, 0, 4.6, 0);
      put(7.4, 3.3, 9.0, color, 0, 7.95, -1.2);
      put(6.4, 0.8, 6.4, tintColor(color, 0.12), 0, 9.75, -1.4);
      // 车窗
      put(6.8, 2.0, 0.7, glassCol, 0, 8.1, 3.28, 'trim');
      put(6.8, 2.0, 0.7, glassCol, 0, 8.1, -5.72, 'trim');
      for (const s of [-1, 1]) put(0.48, 1.95, 7.0, glassCol, s * 3.74, 8.1, -1.2, 'trim');
    }
    // 车轮
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [wx, wz] = P(sx * 4.3, sz * (van ? 5.4 : 5.2));
      this.cyl(2.25, 2.25, 1.75, 10, dark, wx, y + 2.25, wz, { rz: Math.PI / 2, ry, b: 'matte' });
      this.cyl(1.05, 1.05, 1.95, 8, '#aab2b6', wx, y + 2.25, wz, { rz: Math.PI / 2, ry, b: 'metal' });
    }
    // 保险杠 / 灯
    put(9.1, 1.1, 0.9, '#5a6065', 0, 2.7, van ? 8.5 : 8.45, 'metal');
    put(9.1, 1.1, 0.9, '#5a6065', 0, 2.7, van ? -8.5 : -8.45, 'metal');
    for (const s of [-1, 1]) {
      put(1.9, 1.2, 0.5, '#fff1c4', s * 2.9, van ? 4.8 : 4.9, van ? 8.55 : 8.48, 'trim');
      put(1.9, 1.1, 0.5, '#e64236', s * 2.9, van ? 4.8 : 4.9, van ? -8.55 : -8.48, 'trim');
    }
    // 车身饰条
    if (o.stripe) {
      for (const s of [-1, 1]) put(0.32, 1.3, van ? 15.6 : 14.6, o.stripe, s * 4.46, van ? 5.2 : 4.7, 0);
      put(8.9, 1.3, 0.4, o.stripe, 0, van ? 5.2 : 4.7, van ? 8.5 : 8.5);
    }
    // 警灯 / 救护灯
    if (o.lightbar) {
      put(5.4, 0.9, 1.9, '#25313b', 0, van ? 10.6 : 10.6, van ? 2.2 : -0.8, 'trim');
      const [rx, rz] = P(-1.5, van ? 2.2 : -0.8);
      const [bx, bz] = P(1.5, van ? 2.2 : -0.8);
      this.neonBox(2.1, 1.25, 1.7, o.lightRed || 0xff3b3b, rx, y + 11.6, rz, { ry });
      this.neonBox(2.1, 1.25, 1.7, o.lightBlue || 0x3b8bff, bx, y + 11.6, bz, { ry });
    }
    // 救护车红十字（两侧 + 车顶）
    if (o.cross) {
      for (const s of [-1, 1]) {
        put(0.35, 4.6, 1.3, '#d9382e', s * 4.46, 7.2, -2.0);
        put(0.35, 1.3, 4.6, '#d9382e', s * 4.46, 7.2, -2.0);
      }
      put(2.8, 0.35, 1.0, '#d9382e', 0, van ? 10.35 : 10.35, -3.2);
      put(1.0, 0.35, 2.8, '#d9382e', 0, van ? 10.35 : 10.35, -3.2);
    }
    return y + (van ? 12 : 10.2);
  }

  // ---- 收尾：合并几何体、生成材质与 Mesh ----
  finalize() {
    // 1) 实体桶：matte / trim / metal 各一个 Mesh
    this.solidMats = {
      matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 }),
      trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.42 }),
    };
    for (const key of ['matte', 'trim', 'metal']) {
      const geos = this.solidGeos[key];
      if (!geos || !geos.length) continue;
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.solidMats[key]);
      mesh.name = `solid:${key}`;
      mesh.castShadow = key !== 'metal';
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.drawCalls++;
    }
    // 2) 玻璃窗：按材质合并
    const WIN_DEF = {
      warm: { emissive: 0xffc266, color: 0x5d6f7d },
      cool: { emissive: 0xa8dbff, color: 0x536b7c },
      rose: { emissive: 0xff5ccf, color: 0x6a526c },
      cyan: { emissive: 0x46e3ff, color: 0x4e6b73 },
      amber: { emissive: 0xffa53d, color: 0x6c5d49 },
    };
    for (const [key, geos] of this.winGeos) {
      if (!geos.length) continue;
      const d = WIN_DEF[key] || WIN_DEF.warm;
      const mat = new THREE.MeshStandardMaterial({
        color: d.color, emissive: d.emissive, emissiveIntensity: 0,
        roughness: 0.22, metalness: 0.2,
      });
      mat.userData.win = true;
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `windows:${key}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.winMats.push(mat);
      this.drawCalls++;
    }
    // 3) 霓虹 / 警灯 / 灯串：按颜色合并；全部进 nightMats
    for (const [hex, geos] of this.neonGeos) {
      if (!geos.length) continue;
      const mat = new THREE.MeshStandardMaterial({
        color: hex, emissive: hex, emissiveIntensity: 1.55, roughness: 0.35, metalness: 0.0,
      });
      mat.userData.night = true;
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `neon:${hex.toString(16)}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.nightMats.push(mat);
      this.drawCalls++;
    }
    // 4) 地面霓虹光池：叠加半透明（按顶点色做多色），单独 1 个 Mesh
    if (this.glowGeos.length) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, emissive: 0xff5ccf, emissiveIntensity: 1.0,
        transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, roughness: 1, metalness: 0,
      });
      mat.userData.night = true;
      mat.userData.glow = true;
      const merged = mergeGeometries(this.glowGeos, false);
      if (merged) {
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, mat);
        mesh.name = 'neon:ground-glow';
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 2;
        this.root.add(mesh);
        this.nightMats.push(mat);
        this.drawCalls++;
      }
    }
    // 5) 招牌 Mesh 已在创建时加入 root；补全计数
    this.drawCalls += this.signMeshes.length;
    // 统计时钟 / 国旗等额外平面 Mesh
    this.root.traverse((o) => {
      if (o.isMesh && !o.name.startsWith('solid:') && !o.name.startsWith('windows:') && !o.name.startsWith('neon:') && !o.name.startsWith('sign') && o.name !== 'clock' && o.name !== 'flag') {
        this.drawCalls++;
      }
    });
    return this.root;
  }
}

const FLOWER_COLORS = ['#ec6a7c', '#f4b84c', '#f8ead0', '#d477d8', '#ff8758', '#ffe066'];

// 建筑类型 → 构建器注册表（各 builder 在定义后自行登记，便于继续扩展新 arch）
const BUILDERS = Object.create(null);

// ----------------------------------------------------------------------------
// 五、共用屋顶 / 门楣招牌构件
// ----------------------------------------------------------------------------
/** 四坡屋顶几何体（矩形底 + 四条斜脊，法线朝外） */
function hipRoofGeometry(hw, hd, h) {
  const p = new Float32Array([
    // 前坡（+z）
    -hw, 0, hd, hw, 0, hd, 0, h, 0,
    // 右坡（+x）
    hw, 0, hd, hw, 0, -hd, 0, h, 0,
    // 后坡（-z）
    hw, 0, -hd, -hw, 0, -hd, 0, h, 0,
    // 左坡（-x）
    -hw, 0, -hd, -hw, 0, hd, 0, h, 0,
    // 底面
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd,
    -hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** 四坡屋顶（可加金色宝顶） */
function hipRoof(k, hw, hd, rise, col, x, yBase, z, o = {}) {
  k._emit('solid', o.b || 'trim', hipRoofGeometry(hw, hd, rise), col, x, yBase, z);
  if (o.eave !== false) {
    k.box(hw * 2 + 2.2, 1.6, hd * 2 + 2.2, o.eaveCol || tintColor(col, 0.16), x, yBase + 0.35, z, { b: 'trim' });
  }
  if (o.finial) {
    k.cyl(0.65, 0.65, 3.0, 6, o.finial, x, yBase + rise + 1.3, z, { b: 'metal' });
    k.sphere(1.9, o.finial, x, yBase + rise + 3.2, z, { b: 'metal' });
  }
}

/** 双坡屋顶（屋脊沿 Z 轴，山墙朝前 +z）；带瓦垄 + 屋脊 + 檐口 */
function gableRoofZ(k, spanX, spanZ, rise, col, x, yBase, z, o = {}) {
  k.extrude([[-spanX / 2, 0], [spanX / 2, 0], [0, rise]], spanZ, col, x, yBase, z, { b: o.b || 'trim' });
  const half = spanX / 2;
  const ang = Math.atan2(rise, half);
  const sl = Math.hypot(half, rise);
  const stripCol = o.stripCol || tintColor(col, -0.16);
  const n = o.strips ?? 5;
  const stripW = (spanZ * 0.82) / Math.max(1, n);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const zz = z + (i - (n - 1) / 2) * (spanZ * 0.82 / Math.max(1, n - 1));
      k.box(sl * 0.94, 1.05, stripW * 0.62, stripCol, x + s * (half / 2), yBase + rise / 2 + 0.82, zz, { rz: s > 0 ? -ang : ang, b: 'trim' });
    }
    k.box(1.6, 1.6, spanZ + 1.0, o.eaveCol || tintColor(col, -0.25), x + s * (half + 0.3), yBase + 0.1, z, { b: 'trim' });
  }
  k.cyl(1.5, 1.5, spanZ + 1.2, 8, o.ridgeCol || tintColor(col, -0.22), x, yBase + rise + 0.35, z, { rx: Math.PI / 2, b: 'trim' });
  for (const s of [-1, 1]) k.sphere(1.8, o.ridgeCol || tintColor(col, -0.22), x, yBase + rise + 0.35, z + s * (spanZ / 2 + 0.6), { lo: true, b: 'trim' });
}

/** 双坡屋顶（屋脊沿 X 轴，檐口朝前 +z）；带瓦垄 + 屋脊 + 檐口 */
function gableRoofX(k, spanX, spanZ, rise, col, x, yBase, z, o = {}) {
  k.extrude([[-spanZ / 2, 0], [spanZ / 2, 0], [0, rise]], spanX, col, x, yBase, z, { ry: -Math.PI / 2, b: o.b || 'trim' });
  const half = spanZ / 2;
  const ang = Math.atan2(rise, half);
  const sl = Math.hypot(half, rise);
  const stripCol = o.stripCol || tintColor(col, -0.16);
  const n = o.strips ?? 5;
  const stripW = (spanX * 0.84) / Math.max(1, n);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const xx = x + (i - (n - 1) / 2) * (spanX * 0.84 / Math.max(1, n - 1));
      k.box(stripW * 0.62, 1.05, sl * 0.94, stripCol, xx, yBase + rise / 2 + 0.82, z + s * (half / 2), { rx: s > 0 ? ang : -ang, b: 'trim' });
    }
    k.box(spanX + 1.0, 1.6, 1.6, o.eaveCol || tintColor(col, -0.25), x, yBase + 0.1, z + s * (half + 0.3), { b: 'trim' });
  }
  k.cyl(1.5, 1.5, spanX + 1.2, 8, o.ridgeCol || tintColor(col, -0.22), x, yBase + rise + 0.35, z, { rz: Math.PI / 2, b: 'trim' });
  for (const s of [-1, 1]) k.sphere(1.8, o.ridgeCol || tintColor(col, -0.22), x + s * (spanX / 2 + 0.6), yBase + rise + 0.35, z, { lo: true, b: 'trim' });
}

/** 门楣/檐口招牌：立体背板 + 金边小檐 + 清晰 CanvasTexture 文字牌 */
function facadeSign(k, text, w, h, x, y, zFront, style, o = {}) {
  const depth = o.depth ?? 1.8;
  const frameCol = o.frameCol || '#3e2b1c';
  k.box(w + 3.0, h + 3.0, depth, frameCol, x, y, zFront - depth / 2 - 0.05, { b: 'trim' });
  k.box(w + 4.6, 1.0, depth + 1.1, o.capCol || tintColor(frameCol, 0.32), x, y + h / 2 + 1.9, zFront - 0.08, { b: 'metal' });
  k.box(w + 4.6, 0.9, depth + 1.0, o.capCol || tintColor(frameCol, 0.32), x, y - h / 2 - 1.9, zFront - 0.08, { b: 'metal' });
  return k.sign(text, w, h, x, y, zFront + 0.14, { style, ...o });
}

// ----------------------------------------------------------------------------
// 六、住宅：house（1 人）—— 红瓦尖顶 / 青瓦坡顶 / 平顶小院 / 林间木屋
// ----------------------------------------------------------------------------
function buildHouse(k, spec, seed) {
  const variant = pickIndex(seed, 4, spec.variant ?? spec.style);
  const defaultNames = ['拾光小筑', '青瓦小院', '晴窗别院', '林间木屋'];
  const rawName = String(spec.name || '').trim();
  const name = (rawName || defaultNames[variant]).slice(0, 12);
  const walls = ['#f8edd9', '#eef0e4', '#f2eadb', '#a8734a'];
  const roofs = ['#c4503c', '#4f858c', '#6c6862', '#3f5a45'];
  const trims = ['#8a5b3d', '#7c5a42', '#6a6258', '#5d4937'];
  const wall = walls[variant], roofCol = roofs[variant], trim = trims[variant];
  const fenceCol = variant === 3 ? '#b78a5c' : '#e2c69e';
  const fenceCap = variant === 3 ? '#d4aa76' : '#f5e5c8';
  const baseCol = variant === 3 ? '#8b8d88' : '#cbbda6';
  const W = 44, D = 34, zc = -7, front = zc + D / 2; // front = +10
  const gateZ = 38.5;

  // ---- 共用：地基、门前小径、木栅栏（留出 1 户院门）、立式门牌 ----
  k.box(W + 8, 2.2, D + 8, baseCol, 0, 1.1, zc);
  k.box(W + 4, 0.8, D + 4, tintColor(baseCol, 0.14), 0, 2.3, zc, { b: 'trim' });

  // 前院木栅栏（两段留出院门）+ 两侧围栏
  k.fence(-31, gateZ, -9.2, gateZ, { h: 8.4, col: fenceCol, capCol: fenceCap, gap: 3.2, postEvery: 10 });
  k.fence(9.2, gateZ, 31, gateZ, { h: 8.4, col: fenceCol, capCol: fenceCap, gap: 3.2, postEvery: 10 });
  k.fence(-31, 15, -31, gateZ, { h: 8.4, col: fenceCol, capCol: fenceCap, gap: 3.4, postEvery: 12 });
  k.fence(31, 15, 31, gateZ, { h: 8.4, col: fenceCol, capCol: fenceCap, gap: 3.4, postEvery: 12 });
  // 院门柱（球帽）
  for (const s of [-1, 1]) {
    k.box(4.0, 12.5, 4.0, trim, s * 9.2, 6.3, gateZ, { b: 'trim' });
    k.box(5.0, 1.2, 5.0, tintColor(trim, 0.25), s * 9.2, 13.0, gateZ, { b: 'trim' });
    k.sphere(2.6, '#e8c16b', s * 9.2, 15.4, gateZ, { b: 'metal' });
  }
  // 汀步小径
  for (let i = 0; i < 5; i++) {
    k.box(7.6 + (i % 2) * 1.6, 0.55, 3.0, i % 2 ? '#d8cdb8' : '#cdc0a8', (i % 2 ? 0.9 : -0.7), 0.35, 19.2 + i * 3.9, { b: 'trim' });
  }
  // 小树、花坛、灌木
  k.planter(-23, 34.8, 12, 4.6);
  k.planter(26, 22.5, 9, 4.2);
  k.shrub(-26, 25, 5.2, { col: '#558753' });
  k.shrub(-18.5, 29, 3.6, { col: '#4e7f4b' });
  k.shrub(17.5, 29.5, 3.8, { col: '#5a8c55' });
  k.shrub(9.2, 22, 2.6, { col: '#4d7d49' });

  if (variant === 0) {
    // ---------- 红瓦尖顶：山墙朝街、红瓦、小门廊、砖烟囱 ----------
    const bodyTop = 29.4;
    k.box(W, 27, D, wall, 0, 2.4 + 13.5, zc);
    k.box(W + 1.2, 4.4, D + 1.2, '#c9bba4', 0, 4.8, zc, { b: 'trim' });
    // 红瓦双坡（山墙朝前）
    gableRoofZ(k, 53, 43, 20, roofCol, 0, bodyTop, zc, { strips: 5 });
    // 前山墙（略小于屋面，露出红瓦边框）+ 阁楼圆窗
    k.extrude([[-20.2, 0], [20.2, 0], [0, 15.4]], 0.9, wall, 0, bodyTop + 0.4, zc + 21.2);
    k.roundWindow(0, bodyTop + 8.9, zc + 21.6, 3.0, { mat: 'warm', frame: trim });
    // 山墙木饰条
    k.box(40.6, 1.3, 1.4, trim, 0, bodyTop + 1.2, zc + 21.9, { b: 'trim' });
    k.box(1.3, 14.4, 1.2, trim, 0, bodyTop + 7.4, zc + 21.6, { b: 'trim' });
    // 砖烟囱
    k.box(7.2, 26, 7.2, '#9c5645', 13, 43, -15);
    for (const y of [34, 40, 46, 52]) k.box(7.8, 0.9, 7.8, '#7e4135', 13, y, -15, { b: 'trim' });
    k.box(9.2, 2.0, 9.2, '#6f6a66', 13, 56.6, -15, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', 11.6, 58.4, -15, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', 14.4, 58.4, -15, { b: 'trim' });
    // 前窗 × 2 + 窗台花箱 + 侧窗
    for (const s of [-1, 1]) {
      k.frontWindow(s * 14.6, 17.4, front, 10.4, 11.8, { frame: '#f7efe0', cols: 2, rows: 2, flower: true });
    }
    k.sideWindow(-1, -W / 2, 17.4, -2.5, 10.4, 10.8, { frame: '#f7efe0', cols: 2 });
    k.sideWindow(1, W / 2, 17.4, -2.5, 10.4, 10.8, { frame: '#f7efe0', cols: 2 });
    // 门 + 立柱门廊小雨棚
    k.door(0, front, 10.5, 20.2, { y0: 2.4, frame: '#f5ecda', mat: 'warm' });
    k.stairs(0, front + 0.1, 16, 2.4, { steps: 2, depth: 5.4, col: '#cdbfa8' });
    for (const s of [-1, 1]) {
      k.box(2.2, 22.2, 2.2, trim, s * 20.2, 13.5, front + 7.2, { b: 'trim' });
      k.sphere(2.1, '#e8c16b', s * 20.2, 25.1, front + 7.2, { lo: true, b: 'metal' });
    }
    k.box(46.4, 1.8, 10.2, roofCol, 0, 25.7, front + 3.7, { rx: 0.16, b: 'trim' });
    k.box(46.8, 1.4, 1.8, trim, 0, 24.9, front + 8.0, { b: 'trim' });
    k.box(42, 1.6, 1.6, tintColor(roofCol, -0.2), 0, 26.6, front + 1.2, { b: 'trim' });
    // 门边盆栽 + 邮箱
    k.shrub(-8.9, front + 2.2, 2.7, { col: '#4f7d49' });
    k.shrub(8.9, front + 2.2, 2.7, { col: '#5a8c55' });
    k.box(1.6, 8.6, 1.6, trim, 11.4, 4.3, 35.4, { b: 'trim' });
    k.box(4.2, 3.4, 5.2, '#3e6b6a', 11.4, 10.2, 35.4, { b: 'trim' });
    k.box(0.6, 2.4, 1.6, '#d24d3b', 13.2, 11.4, 35.4, { b: 'trim' });
    k.tree(-27, 31.5, 20, { kind: 'pine', col: '#35674a' });
  } else if (variant === 1) {
    // ---------- 青瓦坡顶：四坡青瓦、白色廊柱、青灰墙裙、金顶 ----------
    const bodyTop = 29.4;
    k.box(W, 27, D, wall, 0, 2.4 + 13.5, zc);
    k.box(W + 1.4, 5.2, D + 1.4, '#b6c7c0', 0, 5.2, zc, { b: 'trim' });
    k.box(W + 2, 1.6, D + 2, trim, 0, 28.6, zc, { b: 'trim' });
    hipRoof(k, 27.6, 21.6, 17.5, roofCol, 0, 29.6, zc, { finial: '#e6bc63', eaveCol: '#d7dfd7' });
    // 斜脊装饰小瓦条（沿四条脊线）
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const len = Math.hypot(27.6, 17.5);
      const ang = Math.atan2(17.5, 27.6);
      // 沿对角线方向的脊瓦以细长盒近似（旋转 Z 再旋转 Y）
      k.box(len * 0.84, 1.0, 1.3, tintColor(roofCol, -0.20), sx * 11.2, 37.7, zc + sz * 7.3, { rz: sx * sz > 0 ? ang : -ang, ry: sx * sz > 0 ? 0.56 : -0.56, b: 'trim' });
    }
    // 砖烟囱
    k.box(7.0, 25, 7.0, '#9c5645', -13, 43, -15);
    for (const y of [34, 40, 46, 51]) k.box(7.6, 0.9, 7.6, '#7e4135', -13, y, -15, { b: 'trim' });
    k.box(9.0, 2.0, 9.0, '#6f6a66', -13, 55.6, -15, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', -14.4, 57.4, -15, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', -11.6, 57.4, -15, { b: 'trim' });
    // 前窗 + 花箱
    for (const s of [-1, 1]) {
      k.frontWindow(s * 14.5, 17.5, front, 10.4, 12.4, { frame: '#f7f3e8', cols: 2, rows: 2, flower: true });
    }
    k.sideWindow(-1, -W / 2, 17.5, -2.5, 10.4, 10.8, { frame: '#f7f3e8', cols: 2 });
    k.sideWindow(1, W / 2, 17.5, -2.5, 10.4, 10.8, { frame: '#f7f3e8', cols: 2 });
    // 门 + 开放门廊
    k.door(0, front, 10.4, 20.2, { y0: 2.4, frame: '#f7f3e8', mat: 'warm' });
    k.stairs(0, front + 0.1, 17, 2.4, { steps: 2, depth: 5.6, col: '#c9c1b1' });
    for (const s of [-1, 1]) {
      k.box(2.2, 22.0, 2.2, '#f7f3e8', s * 21, 13.4, front + 7.4, { b: 'trim' });
      k.box(3.0, 1.4, 3.0, '#e6bc63', s * 21, 24.8, front + 7.4, { b: 'metal' });
      k.box(2.6, 1.2, 2.6, '#e0d8c8', s * 21, 2.4, front + 7.4, { b: 'trim' });
      k.box(1.4, 8.4, 1.4, '#f7f3e8', s * 14.2, 6.6, front + 7.4, { b: 'trim' });
    }
    k.box(46.8, 1.8, 11, roofCol, 0, 24.9, front + 3.8, { rx: 0.16, b: 'trim' });
    k.box(47.4, 1.4, 1.8, '#f7f3e8', 0, 24.1, front + 8.1, { b: 'trim' });
    k.shrub(-8.9, front + 2.2, 2.7, { col: '#4f7d49' });
    k.shrub(8.9, front + 2.2, 2.7, { col: '#5a8c55' });
    k.tree(-27, 32, 21, { kind: 'cypress', col: '#3d6d50' });
    k.tree(26.5, 31, 16, { kind: 'round', col: '#548955' });
  } else if (variant === 2) {
    // ---------- 平顶小院：现代平屋顶、屋顶花架、外置砖烟囱、木格栅门廊 ----------
    const bodyTop = 38.4;
    k.box(W, 36, D, wall, 0, 2.4 + 18, zc);
    k.box(W + 1.6, 2.6, D + 1.6, '#a8734a', 0, 30.2, zc, { b: 'trim' });
    k.box(W + 1.2, 4.2, D + 1.2, '#b8a890', 0, 4.6, zc, { b: 'trim' });
    // 转角木饰柱
    for (const s of [-1, 1]) k.box(2.4, 35.4, 2.4, '#a8734a', s * 22.2, 20.4, front + 0.4, { b: 'trim' });
    // 平屋顶板 + 女儿墙 + 压顶
    const roofY = bodyTop;
    k.box(W + 4, 2.6, D + 4, '#6c6862', 0, roofY + 1.3, zc, { b: 'trim' });
    for (const s of [-1, 1]) {
      k.box(W + 4, 5.0, 2.2, '#e8dfcc', 0, roofY + 5.1, zc + s * (D / 2 + 1.3), { b: 'trim' });
      k.box(2.2, 5.0, D + 4, '#e8dfcc', s * (W / 2 + 1.3), roofY + 5.1, zc, { b: 'trim' });
    }
    k.box(W + 5.2, 1.0, 3.0, '#8f8576', 0, roofY + 8.0, zc + D / 2 + 1.3, { b: 'trim' });
    k.box(W + 5.2, 1.0, 3.0, '#8f8576', 0, roofY + 8.0, zc - D / 2 - 1.3, { b: 'trim' });
    for (const s of [-1, 1]) k.box(3.0, 1.0, D + 5.2, '#8f8576', s * (W / 2 + 1.4), roofY + 8.0, zc, { b: 'trim' });
    // 屋顶木花架（pergola）：4 柱 + 纵梁 + 横条 + 藤蔓
    for (const px of [-17, -5]) for (const pz of [-14, -2]) k.box(2.6, 11.4, 2.6, '#8a5f3c', px, roofY + 4.6 + 5.7, pz, { b: 'trim' });
    for (const px of [-17, -5]) k.box(2.4, 1.9, 15.6, '#8a5f3c', px, roofY + 16.8, -8, { b: 'trim' });
    for (let i = 0; i < 6; i++) k.box(16.4, 1.2, 1.7, '#a8734a', -11, roofY + 18.3, -15 + i * 2.7, { b: 'trim' });
    k.ico(4.4, '#5c8a52', -14.5, roofY + 19.4, -6, { lo: true, sy: 0.7 });
    k.ico(3.2, '#6a9a5a', -8.5, roofY + 19.0, -12.5, { lo: true, sy: 0.7 });
    // 屋顶花箱、太阳能板
    k.planter(10, -15, 15, 6.4, { y: roofY + 2.6 });
    k.box(11.5, 0.8, 8.2, '#2b4f6e', 13.5, roofY + 4.4, 0.5, { rx: -0.34, b: 'metal' });
    for (let i = 0; i < 3; i++) k.box(0.42, 0.18, 8.2, '#a9c7d8', 10.2 + i * 3.3, roofY + 5.0, 0.1, { rx: -0.34, b: 'metal' });
    k.box(1.2, 3.8, 1.2, '#586268', 9, roofY + 3.0, 3.2, { b: 'metal' });
    k.box(1.2, 3.8, 1.2, '#586268', 18, roofY + 3.0, 3.2, { b: 'metal' });
    // 外置砖烟囱（右侧）
    k.box(6.8, 51, 6.8, '#9c5645', 26.2, 25.5, -13);
    for (const y of [9, 18, 27, 36, 45]) k.box(7.4, 0.9, 7.4, '#7e4135', 26.2, y, -13, { b: 'trim' });
    k.box(8.8, 2.0, 8.8, '#6f6a66', 26.2, 51.8, -13, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', 26.2, 53.8, -13, { b: 'trim' });
    // 前窗 + 花箱 + 侧窗
    for (const s of [-1, 1]) k.frontWindow(s * 14.4, 18.2, front, 11.2, 12.4, { frame: '#5b4a3c', frameW: 1.8, cols: 2, rows: 2, flower: true });
    k.sideWindow(-1, -W / 2, 18.2, -2, 10.6, 11, { frame: '#5b4a3c' });
    k.sideWindow(1, W / 2, 18.2, -2, 10.6, 11, { frame: '#5b4a3c' });
    k.door(0, front, 9.6, 20.6, { y0: 2.4, frame: '#5b4a3c', mat: 'warm' });
    // 平顶木格栅门廊
    k.stairs(0, front + 0.1, 16, 2.4, { steps: 2, depth: 5.2, col: '#c6c0b3' });
    k.box(35.6, 1.6, 10.4, '#6c6862', 0, 27.6, front + 4.6, { b: 'trim' });
    for (let i = 0; i < 8; i++) k.box(1.7, 1.0, 9.8, '#a8734a', -15.4 + i * 4.4, 28.8, front + 4.6, { b: 'trim' });
    for (const s of [-1, 1]) {
      k.box(2.4, 25.2, 2.4, '#8a5f3c', s * 15.4, 13.2, front + 8.8, { b: 'trim' });
      k.cyl(0.55, 0.55, 24, 8, '#e8c16b', s * 15.4, 13.2, front + 8.8, { b: 'metal' });
    }
    // 门前木平台 + 庭院铺装
    k.box(38, 0.9, 11, '#d0c5b0', 0, 0.52, front + 5.8, { b: 'trim' });
    k.box(28, 0.4, 12, '#bfb39e', 0, 0.5, 24.4, { b: 'trim' });
    // 院门木拱架（葡萄架）
    k.box(2.6, 16.5, 2.6, trim, -9.2, 8.4, gateZ + 0.3, { b: 'trim' });
    k.box(2.6, 16.5, 2.6, trim, 9.2, 8.4, gateZ + 0.3, { b: 'trim' });
    k.box(22.8, 2.2, 2.8, trim, 0, 17.8, gateZ + 0.3, { b: 'trim' });
    k.ico(4.0, '#5c8a52', -6, 20.2, gateZ + 0.3, { lo: true, sy: 0.7 });
    k.ico(3.4, '#6a9a5a', 5, 19.8, gateZ, { lo: true, sy: 0.7 });
    k.shrub(-26.5, 25, 4.4, { col: '#558753' });
    k.shrub(27.2, 26, 4.0, { col: '#5a8c55' });
    k.tree(-26, 33.5, 15, { kind: 'round', col: '#5b9058' });
  } else {
    // ---------- 林间木屋：原木叠墙、陡坡深绿屋顶、石基、砖石烟囱、木平台、柴垛 ----------
    const floorY = 3.0;
    const bodyTop = 27.0;
    k.box(W + 8, 3.0, D + 6, '#8a8c87', 0, 1.5, zc);
    k.box(W, bodyTop - floorY, D, '#a8734a', 0, floorY + (bodyTop - floorY) / 2, zc);
    // 原木叠层（正面 / 两侧）+ 转角立柱
    const logYs = [7.2, 11.7, 16.2, 20.7, 25.2];
    logYs.forEach((y, i) => {
      const col = i % 2 ? '#b57d4f' : '#9a673d';
      k.cyl(2.15, 2.15, W + 3.2, 10, col, 0, y, front + 0.9, { rz: Math.PI / 2, b: 'trim' });
      k.cyl(2.15, 2.15, D + 2.6, 10, col, -W / 2 - 0.9, y, zc, { rx: Math.PI / 2, b: 'trim' });
      k.cyl(2.15, 2.15, D + 2.6, 10, col, W / 2 + 0.9, y, zc, { rx: Math.PI / 2, b: 'trim' });
    });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box(4.8, 25.6, 4.8, '#6f4c30', sx * 21.4, floorY + 12.4, zc + sz * 16.4, { b: 'trim' });
    }
    // 陡坡深绿屋顶（山墙朝前）+ 原木山墙 + 阁楼圆窗
    gableRoofZ(k, 55, 45, 24, roofCol, 0, bodyTop, zc, { strips: 5 });
    k.extrude([[-21, 0], [21, 0], [0, 18.2]], 1.0, '#a8734a', 0, bodyTop + 0.4, zc + 22.2);
    for (const y of [bodyTop + 3.4, bodyTop + 7.4, bodyTop + 11.4]) k.box(39 - (y - bodyTop) * 1.2, 1.2, 1.2, '#8a5c39', 0, y, zc + 22.85, { b: 'trim' });
    k.roundWindow(0, bodyTop + 11.2, zc + 23.0, 2.9, { mat: 'warm', frame: '#dcc39c' });
    // 砖石烟囱
    k.box(8.6, 8, 8.6, '#8a8c87', 12, 31, -13);
    k.box(7.2, 31, 7.2, '#9c5645', 12, 45.5, -13);
    for (const y of [38, 45, 52]) k.box(7.8, 0.9, 7.8, '#7e4135', 12, y, -13, { b: 'trim' });
    k.box(9.2, 2.0, 9.2, '#6f6a66', 12, 61.6, -13, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', 10.5, 63.3, -13, { b: 'trim' });
    k.cyl(1.5, 1.5, 2.4, 8, '#b56e57', 13.5, 63.3, -13, { b: 'trim' });
    // 前窗（凸出原木面）+ 花箱；门；侧窗
    const winZ = front + 2.3;
    for (const s of [-1, 1]) k.frontWindow(s * 14.4, 18.4, winZ, 10.0, 11.4, { frame: '#e8d2ac', frameW: 2.1, cols: 2, rows: 2, flower: true });
    k.sideWindow(-1, -W / 2 - 2.9, 18.4, -2.2, 10, 10.4, { frame: '#e8d2ac' });
    k.sideWindow(1, W / 2 + 2.9, 18.4, -2.2, 10, 10.4, { frame: '#e8d2ac' });
    k.door(0, winZ, 10.2, 19.8, { y0: floorY, frame: '#dcc39c', mat: 'warm', handle: '#d6b270' });
    // 木平台 + 台阶 + 廊柱 + 坡顶檐廊
    k.box(35, 2.8, 10.8, '#8a5c3c', 0, 1.6, front + 5.0, { b: 'trim' });
    for (let i = 0; i < 11; i++) k.box(35.2, 0.7, 0.45, '#6f482d', 0, 3.02, front + 0.4 + i * 0.98, { b: 'trim' });
    k.stairs(0, front + 10.4, 16, floorY, { steps: 2, depth: 4.4, col: '#a98a63' });
    for (const s of [-1, 1]) {
      k.box(2.8, 23.0, 2.8, '#6f4c30', s * 15.8, 14.5, front + 9.6, { b: 'trim' });
      k.box(1.2, 1.2, 9.6, '#6f4c30', s * 15.8, 8.0, front + 5.2, { b: 'trim' });
      for (let i = 0; i < 4; i++) k.box(1.0, 5.4, 1.0, '#6f4c30', s * 15.8, 5.6, front + 2.2 + i * 2.4, { b: 'trim' });
    }
    k.box(37, 1.8, 11.8, roofCol, 0, 27.7, front + 4.8, { rx: 0.28, b: 'trim' });
    k.box(37.4, 1.5, 1.8, '#5d4937', 0, 26.2, front + 10.2, { b: 'trim' });
    k.box(1.8, 1.8, 10.6, '#5d4937', 15.8, 26.9, front + 5.1, { b: 'trim' });
    k.box(1.8, 1.8, 10.6, '#5d4937', -15.8, 26.9, front + 5.1, { b: 'trim' });
    // 柴垛（原木）+ 劈柴墩与斧头
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
      k.cyl(1.75, 1.75, 8.4, 8, (row + i) % 2 ? '#b98a5b' : '#9f6f45', -27 + i * 3.4, 1.9 + row * 3.0, 34.8, { rx: Math.PI / 2, b: 'trim' });
    }
    k.box(1.4, 10.6, 1.4, '#6b4a30', -29, 5.2, 34.8, { b: 'trim' });
    k.box(1.4, 10.6, 1.4, '#6b4a30', -15.6, 5.2, 34.8, { b: 'trim' });
    k.cyl(3.2, 3.6, 5.4, 10, '#8a6a48', -17.5, 2.7, 30.2, { b: 'trim' });
    k.box(1.2, 8.0, 1.2, '#d0b082', -17.5, 8.0, 30.2, { rz: 0.4, b: 'trim' });
    k.box(4.4, 2.6, 1.0, '#7f8a8f', -16.2, 11.2, 30.2, { rz: 0.4, b: 'metal' });
    // 松树、灌木
    k.tree(-27.5, 26.5, 25, { kind: 'pine', col: '#2f5d43' });
    k.tree(27.5, 25.5, 27, { kind: 'pine', col: '#35674a' });
    k.shrub(-11.6, 24.5, 3.4, { col: '#4d7d49' });
    k.shrub(19.8, 29.5, 4.0, { col: '#558753' });
    k.shrub(9.5, 22.2, 2.6, { col: '#4d7d49' });
  }

  // 门口立式木门牌（每户都有清晰可读门牌，写 spec.name）
  k.standingSign(name, 21.2, 35.6, { style: variant === 2 ? 'cream' : variant === 3 ? 'darkwood' : 'wood', w: 19.5, h: 6.8, postH: 13.6, postCol: variant === 2 ? '#7a5a3c' : '#6b4a30' });
  return name;
}
BUILDERS.house = buildHouse;

// ----------------------------------------------------------------------------
// 七、多层公寓：apartment（4 人）—— 5 层楼体 + 错落阳台 + 空调外机 + 楼梯间 + 水塔 + 单元牌 + 楼名
// ----------------------------------------------------------------------------
function buildApartment(k, spec, seed) {
  const variant = pickIndex(seed, 5, spec.variant ?? spec.style);
  const facades = ['#e9cba8', '#cbdccf', '#e3c2b8', '#c9d8e4', '#e5d6b8'];
  const trims = ['#6f5b4c', '#4d6b5f', '#7c5149', '#4e657c', '#7a6a52'];
  const accents = ['#a8553f', '#42736a', '#9b5c55', '#3f6486', '#9a7b48'];
  const wall = facades[variant], trim = trims[variant], accent = accents[variant];
  const wallLight = tintColor(wall, 0.2);
  const frameCol = '#f5eee0';
  const floors = 5, floorH = 18;
  const W = 58, D = 32, zc = -9, front = zc + D / 2; // front = +7
  const y0 = 2.4;
  const bodyTop = y0 + floors * floorH; // 92.4
  const name = (String(spec.name || '').trim() || ['松风花苑', '青禾公寓', '拾光美居', '星河雅居', '晴川花苑'][variant]).slice(0, 12);
  const unitNo = Number.isFinite(Number(spec.unit)) && Number(spec.unit) > 0 ? Math.trunc(Number(spec.unit)) : (seed % 4) + 1;
  const blockNo = Number.isFinite(Number(spec.block)) && Number(spec.block) > 0 ? Math.trunc(Number(spec.block)) : (seed % 3) + 1;
  const gateZ = 38.2;

  // 台基、台阶、门廊
  k.box(W + 6, 3.2, D + 6, '#cfc6b5', 0, 1.6, zc);           // z -28..+10
  k.box(W + 7, 1.0, D + 7, '#e2d9c8', 0, 3.2, zc, { b: 'trim' });
  k.stairs(0, 10.0, 18, 3.2, { steps: 3, depth: 6.6, col: '#cfc6b5' });

  // 楼体
  k.box(W, bodyTop - 2.4, D, wall, 0, 2.4 + (bodyTop - 2.4) / 2, zc);
  // 底层墙裙 + 楼层线脚
  k.box(W + 1.4, 14.6, D + 1.4, tintColor(accent, 0.55), 0, 3.2 + 7.3, zc, { b: 'trim' });
  for (let f = 1; f <= floors; f++) {
    const yLine = y0 + f * floorH;
    k.box(W + 2.4, 1.8, D + 2.4, tintColor(trim, 0.28), 0, yLine, zc, { b: 'trim' });
    if (f < floors) k.box(W + 2.8, 0.5, D + 2.8, accent, 0, yLine - 1.25, zc, { b: 'trim' });
  }
  // 两侧竖向装饰壁柱 + 角部墙垛
  for (const s of [-1, 1]) {
    k.box(2.6, bodyTop - 6, 1.4, accent, s * 27.6, 2.4 + (bodyTop - 6) / 2, front + 0.6, { b: 'trim' });
    k.box(2.6, 6.0, D + 1.2, tintColor(trim, 0.35), s * (W / 2 + 0.2), 3.2 + 3.8, zc, { b: 'trim' });
  }

  // 窗与阳台（错落分布：1 层右、2 层左、3 层右、4 层左+中）
  const balconyPlan = { 1: [20], 2: [-20], 3: [20], 4: [-20, 0] };
  for (let f = 0; f < floors; f++) {
    const yc = y0 + f * floorH + 10.6;
    for (const bx of [-20, 0, 20]) {
      if (f === 0 && bx === 0) continue;       // 一层中间留给入户门
      if (f === 1 && bx === 0) continue;       // 二层中间留给单元牌
      const hasBalcony = (balconyPlan[f] || []).includes(bx);
      k.frontWindow(bx, yc, front, 12.6, 10.4, {
        frame: frameCol, frameW: 2.0, mat: (f + (bx > 0 ? 1 : 0)) % 3 === 0 ? 'cool' : 'warm',
        cols: 2, rows: 1, sill: true,
        flower: f === 0 || (f === 2 && bx === 20),
      });
      if (hasBalcony) {
        k.balcony(bx, yc - 5.5, front, 15.6, {
          depth: 7.4, railH: 9.4, slabCol: tintColor(wall, -0.12), railCol: tintColor(trim, -0.25),
          plant: f === 4 && bx !== 0,
        });
      }
    }
    // 侧窗：每层每面两扇
    for (const z of [-5.6, -16.6]) {
      k.sideWindow(-1, -W / 2, yc, z, 9.4, 10.2, { frame: frameCol, mat: f % 2 ? 'warm' : 'cool' });
      k.sideWindow(1, W / 2, yc, z, 9.4, 10.2, { frame: frameCol, mat: f % 2 ? 'cool' : 'warm' });
    }
  }
  // 空调外机（侧面；带支架风扇百叶）
  for (const f of [0, 2, 4]) k.acUnit(W / 2 + 2.4, y0 + f * floorH + 7.4, 2.4, 'right', { col: '#ece8df' });
  for (const f of [1, 3]) k.acUnit(-W / 2 - 2.4, y0 + f * floorH + 7.4, 2.4, 'left', { col: '#e7e3d9' });

  // 入户门 + 雨棚 + 立柱
  k.door(0, front, 10.8, 15.3, { y0: 3.2, frame: frameCol, mat: 'warm', rows: 2 });
  k.box(26, 2.2, 9.6, tintColor(trim, 0.45), 0, 21.9, front + 4.4, { b: 'trim' });
  k.box(27, 3.0, 1.6, accent, 0, 21.8, front + 9.0, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(1.8, 18.6, 1.8, accent, s * 11.4, 12.4, front + 8.2, { b: 'trim' });
    k.box(2.4, 1.0, 2.4, '#e8c16b', s * 11.4, 22.1, front + 8.2, { b: 'metal' });
  }
  // 门前花坛、灌木
  k.planter(-19.5, 12.2, 9, 4.4);
  k.planter(19.5, 12.2, 9, 4.4);
  k.shrub(-27, 13.0, 4.0, { col: '#558753' });
  k.shrub(27, 13.0, 4.0, { col: '#5a8c55' });

  // 立体单元牌（“1单元 / 2栋”+ 楼名顶部大字）
  facadeSign(k, `${unitNo}单元`, 15, 9.0, 0, 29.2, front + 0.9, 'modern', {
    sub: `${blockNo}栋`, res: 640, frameCol: tintColor(accent, -0.45), capCol: '#e8c16b',
  });
  // 屋顶：压顶 + 女儿墙 + 楼梯间 + 水塔
  k.box(W + 4, 2.4, D + 4, trim, 0, bodyTop + 1.2, zc, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(W + 2, 4.6, 2.0, wallLight, 0, bodyTop + 4.7, zc + s * (D / 2 + 1.0), { b: 'trim' });
    k.box(2.0, 4.6, D + 4, wallLight, s * (W / 2 + 1.0), bodyTop + 4.7, zc, { b: 'trim' });
    k.box(W + 3, 1.0, 2.8, trim, 0, bodyTop + 7.4, zc + s * (D / 2 + 1.0), { b: 'trim' });
    k.box(2.8, 1.0, D + 5, trim, s * (W / 2 + 1.0), bodyTop + 7.4, zc, { b: 'trim' });
  }
  k.box(W + 1, 1.2, D + 1, '#8f948f', 0, bodyTop + 2.6, zc, { b: 'trim' });
  // 楼梯间（左后）
  k.box(16, 12.6, 12, tintColor(wall, 0.08), -14, bodyTop + 2.6 + 6.3, -12);
  k.frontWindow(-14, bodyTop + 7.2, -6.0, 5.6, 6.2, { frame: frameCol, frameW: 1.6, mat: 'warm', cols: 2, rows: 1, sill: false });
  k.box(18.6, 1.6, 14.6, trim, -14, bodyTop + 15.8, -12, { b: 'trim' });
  hipRoof(k, 8.8, 6.8, 3.8, accent, -14, bodyTop + 16.2, -12, { eave: false });
  // 水塔（右后）：支架 + 平台 + 水箱 + 锥顶 + 爬梯
  for (const sx of [-4.2, 4.2]) for (const sz of [-4.2, 4.2]) {
    k.cyl(0.95, 0.95, 9.4, 8, '#586268', 14 + sx, bodyTop + 2.6 + 4.7, -14 + sz, { b: 'metal' });
  }
  k.box(1.2, 0.8, 10.4, '#586268', 14, bodyTop + 8.2, -14, { b: 'metal' });
  k.box(10.4, 0.8, 1.2, '#586268', 14, bodyTop + 8.2, -14, { b: 'metal' });
  k.box(12.8, 1.4, 12.8, trim, 14, bodyTop + 10.2, -14, { b: 'trim' });
  k.cyl(6.8, 6.8, 11.2, 16, '#9aa8ad', 14, bodyTop + 16.5, -14);
  for (const yy of [bodyTop + 13.2, bodyTop + 18.2]) k.torus(7.0, 0.55, '#7d8a8f', 14, yy, -14, { rx: Math.PI / 2, b: 'metal', seg: 20 });
  k.cone(7.4, 4.2, 12, accent, 14, bodyTop + 24.2, -14);
  k.sphere(1.4, '#e8c16b', 14, bodyTop + 26.2, -14, { b: 'metal' });
  k.cyl(0.55, 0.55, 18, 6, '#7d8a8f', 20.6, bodyTop + 8.5, -14, { b: 'metal' });
  for (let i = 0; i < 7; i++) k.box(3.4, 0.45, 0.45, '#586268', 14, bodyTop + 4.2 + i * 2.2, -20.7, { b: 'metal' });
  for (const s of [-1, 1]) k.box(0.5, 16, 0.5, '#586268', 14 + s * 1.7, bodyTop + 10.6, -20.7, { b: 'metal' });

  // 屋顶楼名大字牌（顶部女儿墙，远看清晰）
  facadeSign(k, name, 33, 6.6, 0, bodyTop + 4.8, front + 2.8, variant === 2 ? 'cream' : 'modern', {
    res: 768, frameCol: variant === 2 ? '#6a4a34' : tintColor(accent, -0.4), capCol: '#e8c16b',
  });

  // 前院：矮栅栏 + 绿篱 + 院门柱
  k.fence(-31, gateZ, -12, gateZ, { h: 6.4, col: '#d7c3a3', capCol: '#efe0c4', gap: 3.2, postEvery: 12 });
  k.fence(12, gateZ, 31, gateZ, { h: 6.4, col: '#d7c3a3', capCol: '#efe0c4', gap: 3.2, postEvery: 12 });
  for (const s of [-1, 1]) {
    k.box(3.8, 11.5, 3.8, trim, s * 12, 5.8, gateZ, { b: 'trim' });
    k.box(4.8, 1.2, 4.8, tintColor(trim, 0.28), s * 12, 12.1, gateZ, { b: 'trim' });
    k.sphere(2.2, '#e8c16b', s * 12, 14.0, gateZ, { b: 'metal' });
  }
  // 汀步
  for (let i = 0; i < 4; i++) k.box(8.2, 0.5, 2.8, i % 2 ? '#d6cbb6' : '#cbbfa8', (i % 2 ? 0.8 : -0.8), 0.3, 20.0 + i * 4.0, { b: 'trim' });
  return name;
}
BUILDERS.apartment = buildApartment;

// ----------------------------------------------------------------------------
// 八、松风酒店：hotel（8 人）—— 宽体度假酒店：8 扇独立客窗、红顶门廊、旋转门、屋顶暖金大招牌、水景花坛
// ----------------------------------------------------------------------------
function buildHotel(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '松风酒店').slice(0, 12);
  const red = '#b6473a', redDark = '#8e342b', redLight = '#cf6a55';
  const cream = '#f5ecd8', creamDark = '#e4d5b9', gold = '#e7bd6c', goldDark = '#b98a3c';
  const W = 104, D = 36, zc = -8, front = 10; // 后 -26，前 +10
  const bodyTop = 82;
  const gateZ = 38.4;

  // 台基（z -29..+25）+ 大台阶 + 红毯
  k.box(W + 8, 8, 54, '#e4d7bd', 0, 4, -2);
  k.box(W + 8.8, 1.6, 54.8, '#d3c5a8', 0, 8.0, -2, { b: 'trim' });
  k.box(112, 2.6, 2.8, creamDark, 0, 7.0, 24.0, { b: 'trim' });
  k.stairs(0, 25.0, 48, 8, { steps: 4, depth: 11, col: '#d8ccb3' });
  for (let i = 0; i < 4; i++) {
    const top = (8 * (i + 1)) / 4;
    const zcS = 25.0 + (4 - 1 - i + 0.5) * (11 / 4);
    k.box(10.5, 0.34, (11 / 4) * 0.92, '#b63d33', 0, top + 0.17, zcS, { b: 'trim' });
  }
  k.box(10.5, 0.34, 8.0, '#b63d33', 0, 8.22, 20.8, { b: 'trim' });

  // 宽体主楼
  k.box(W, bodyTop - 8, D, cream, 0, 8 + (bodyTop - 8) / 2, zc);
  k.box(W + 1.4, 5.0, D + 1.4, tintColor(cream, -0.12), 0, 10.6, zc, { b: 'trim' });
  // 金色腰线、角柱与窗间壁柱
  for (const y of [44.2, 80.6]) k.box(W + 1.6, 1.7, D + 1.6, gold, 0, y, zc, { b: 'metal' });
  for (const x of [-50.5, -26.5, 26.5, 50.5]) k.box(2.8, bodyTop - 8, 1.6, goldDark, x, 8 + (bodyTop - 8) / 2, front + 0.7, { b: 'metal' });
  for (const s of [-1, 1]) k.box(2.8, bodyTop - 8, 1.6, goldDark, s * 50.5, 8 + (bodyTop - 8) / 2, zc - D / 2 - 0.7, { b: 'metal' });

  // 红瓦大屋顶（屋脊沿 X）+ 金色脊饰
  gableRoofX(k, 112, 46, 11.2, red, 0, bodyTop, zc, { strips: 7, ridgeCol: redDark, eaveCol: '#f0e3ca' });

  // 客房灯窗：两排 × 4 扇（每扇独立窗框、百叶、窗台；上排带小阳台）
  const guestRows = [60.0, 74.2];
  const guestXs = [-39, -13, 13, 39];
  for (let r = 0; r < guestRows.length; r++) {
    const gy = guestRows[r];
    for (let i = 0; i < guestXs.length; i++) {
      const gx = guestXs[i];
      k.frontWindow(gx, gy, front, 13.2, 10.4, {
        frame: '#f7f0df', frameW: 2.2, mat: (r + i) % 2 ? 'cool' : 'warm', cols: 2, rows: 1,
        shutters: '#3d6b6a', flower: r === 1 && i % 2 === 0, sill: r === 1,
      });
      if (r === 0) {
        k.balcony(gx, gy - 5.7, front, 15.2, { depth: 4.8, railH: 6.2, slabCol: gold, railCol: goldDark });
      } else {
        k.box(15.6, 1.5, 3.2, '#f7f0df', gx, gy + 5.2 + 1.3, front + 1.3, { b: 'trim' });
        k.box(16.4, 0.9, 3.8, gold, gx, gy + 5.2 + 2.3, front + 1.5, { b: 'metal' });
      }
    }
  }
  // 侧立面客窗，让两侧也有灯火
  for (const s of [-1, 1]) {
    for (const gy of guestRows) for (const gz of [-18, -8, 2]) {
      k.sideWindow(s, s * (W / 2), gy, gz, 9.2, 10.2, { frame: '#f7f0df', mat: gy > 65 ? 'warm' : 'cool' });
    }
  }
  // 一层大堂两侧大窗
  for (const s of [-1, 1]) {
    k.frontWindow(s * 37.5, 20.6, front, 17.5, 14.0, { frame: '#f7f0df', frameW: 2.6, mat: 'warm', cols: 3, rows: 2, sill: true, flower: true });
  }

  // 门廊：4 根白色罗马柱 + 檐部 + 三角山花 + 金色圆徽
  for (const cx of [-21, -11, 11, 21]) {
    k.column(cx, 8, 23.0, 30, 2.7, '#f8f1e2', { capCol: '#f1e6ce', gold });
  }
  k.box(58, 4.8, 13, '#f4ebd9', 0, 40.4, 22.5, { b: 'trim' });
  k.box(58.8, 1.0, 13.6, gold, 0, 38.9, 22.5, { b: 'metal' });
  k.box(58.8, 1.0, 13.6, gold, 0, 42.0, 22.5, { b: 'metal' });
  k.extrude([[-29, 0], [29, 0], [0, 12]], 11, '#f4ebd9', 0, 42.8, 22.5, { b: 'trim' });
  // 山花斜檐金边
  {
    const len = Math.hypot(29, 12), ang = Math.atan2(12, 29);
    k.box(len + 1.6, 1.5, 12.2, gold, -14.5, 42.8 + 6.0 + 0.7, 28.0, { rz: ang, b: 'metal' });
    k.box(len + 1.6, 1.5, 12.2, gold, 14.5, 42.8 + 6.0 + 0.7, 28.0, { rz: -ang, b: 'metal' });
  }
  // 山花中央太阳徽章
  k.cyl(4.9, 4.9, 1.7, 20, gold, 0, 48.6, 28.6, { rx: Math.PI / 2, b: 'metal' });
  k.cyl(3.4, 3.4, 1.9, 20, red, 0, 48.6, 28.8, { rx: Math.PI / 2, b: 'trim' });
  k.sphere(1.6, gold, 0, 48.6, 29.9, { b: 'metal' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.box(1.1, 3.2, 0.8, gold, Math.cos(a) * 7.0, 48.6 + Math.sin(a) * 7.0, 28.7, { rz: a + Math.PI / 2, b: 'metal' });
  }
  // 门廊檐下暖金灯球
  for (const lx of [-21, -11, 11, 21]) {
    k.cyl(0.35, 0.35, 2.2, 6, goldDark, lx, 36.8, 21.0, { b: 'metal' });
    k.neonSphere(1.35, 0xffc857, lx, 35.3, 21.0, { lo: true });
  }

  // 旋转门廊（圆形玻璃旋转门 + 金框 + 顶环）
  k.cyl(8.2, 8.2, 1.4, 20, '#d9c9a8', 0, 8.7, 18.6, { b: 'trim' });
  k.cyl(8.8, 8.8, 0.8, 20, gold, 0, 9.7, 18.6, { b: 'metal' });
  k.box(1.2, 18.0, 15.6, '#f4ecd9', 0, 18.4, 18.6, { b: 'trim' });
  k.box(15.6, 18.0, 1.2, '#f4ecd9', 0, 18.4, 18.6, { b: 'trim' });
  k.winBox(1.5, 17.4, 15.0, 'warm', 0, 18.4, 18.6);
  k.winBox(15.0, 17.4, 1.5, 'warm', 0, 18.4, 18.6);
  k.cyl(8.4, 8.4, 1.6, 20, gold, 0, 27.8, 18.6, { b: 'metal' });
  k.cyl(1.2, 1.2, 18.6, 8, gold, 0, 18.5, 18.6, { b: 'metal' });
  for (const [hx, hz] of [[-7.6, 0], [7.6, 0], [0, -7.6], [0, 7.6]]) {
    k.cyl(0.68, 0.68, 19.0, 8, gold, hx, 18.4, 18.6 + hz, { b: 'metal' });
  }

  // 入口门楣招牌（金底深红，与屋顶大招牌呼应）
  facadeSign(k, name, 36, 4.7, 0, 40.4, 29.5, 'gold', { sub: 'SUNWIND RESORT', res: 768, frameCol: '#3a1d13', capCol: gold });

  // 屋顶暖金发光大招牌（“松风酒店”）
  k.box(62, 16.2, 2.6, '#3a1d13', 0, 99.0, 5.8, { b: 'trim' });
  k.box(66, 1.8, 3.6, goldDark, 0, 107.6, 5.8, { b: 'metal' });
  k.box(66, 1.8, 3.6, goldDark, 0, 90.4, 5.8, { b: 'metal' });
  for (const s of [-1, 1]) {
    k.box(2.8, 20.5, 2.8, goldDark, s * 28.0, 96.0, 5.8, { b: 'metal' });
    k.box(3.6, 2.0, 3.6, gold, s * 28.0, 107.4, 5.8, { b: 'metal' });
    k.box(1.4, 16.4, 1.4, gold, s * 31.0, 99.0, 7.0, { b: 'metal' });
  }
  k.sign(name, 58, 14.0, 0, 99.0, 7.25, { style: 'hotel', sub: 'SUNWIND RESORT', res: 1024 });
  k.sphere(2.1, gold, 0, 109.6, 5.8, { b: 'metal' });
  k.cyl(0.6, 0.6, 4.2, 6, gold, 0, 112.2, 5.8, { b: 'metal' });
  k.sphere(0.95, gold, 0, 114.7, 5.8, { b: 'metal' });

  // 前庭：喷泉 + 花坛 + 柏树盆栽 + 旗杆（国旗）
  // 喷泉（左侧）
  {
    const fx = -36, fz = 30;
    k.cyl(9.2, 9.6, 3.0, 18, '#d8cdb8', fx, 1.5, fz, { b: 'trim' });
    k.cyl(7.5, 7.5, 0.6, 18, '#4d9bb5', fx, 3.05, fz, { b: 'metal' });
    k.torus(8.4, 0.7, '#e6dcc6', fx, 3.2, fz, { rx: Math.PI / 2, b: 'trim', seg: 24 });
    k.cyl(1.6, 2.0, 7.0, 8, '#e4d9c0', fx, 6.5, fz, { b: 'trim' });
    k.cyl(4.4, 2.2, 1.2, 14, '#d8cdb8', fx, 10.3, fz, { b: 'trim' });
    k.cyl(3.8, 3.8, 0.4, 14, '#63b5cc', fx, 10.95, fz, { b: 'metal' });
    k.cyl(0.5, 0.95, 5.0, 8, '#bfe7f1', fx, 14.0, fz, { b: 'metal' });
    for (const [dx, dy, dz] of [[-1.6, 16.2, 0.4], [1.4, 16.8, -0.6], [0.2, 17.6, 0.2]]) k.sphere(0.8, '#d7f4fb', fx + dx, dy, fz + dz, { lo: true, b: 'metal' });
  }
  // 花坛（右侧）+ 柏树盆栽
  k.planter(34, 32.0, 25, 6.4);
  k.planter(-48.8, 31.2, 5.2, 5.2);
  k.planter(48.8, 31.2, 5.2, 5.2);
  k.tree(-48.8, 31.2, 16, { kind: 'cypress', col: '#3d6b52', y: 5 });
  k.tree(48.8, 31.2, 16, { kind: 'cypress', col: '#3d6b52', y: 5 });
  // 旗杆（红顶酒店门前的国旗）
  for (const s of [-1, 1]) {
    const fx = s * 44.0, fz = 36.0;
    k.cyl(2.0, 2.4, 1.6, 10, goldDark, fx, 0.8, fz, { b: 'metal' });
    k.cyl(0.62, 0.72, 33, 8, '#e8e2d3', fx, 17.8, fz, { b: 'metal' });
    k.sphere(1.3, gold, fx, 34.6, fz, { b: 'metal' });
    k.flag(fx + s * 7.0, 29.6, fz, 13.2, 9.2);
  }
  // 入口两侧落地花钵
  for (const s of [-1, 1]) {
    k.cyl(3.0, 2.2, 4.6, 10, '#d6c8ad', s * 28.0, 2.3, 29.5, { b: 'trim' });
    k.ico(3.7, '#4e7f4b', s * 28.0, 7.8, 29.5, { lo: true, sy: 0.9 });
    k.ico(2.6, '#5f9354', s * 28.0 + 1.2, 9.0, 29.5, { lo: true });
    k.sphere(1.0, '#f4b84c', s * 28.0 - 1.0, 8.2, 30.5, { lo: true });
    k.sphere(1.0, '#ec6a7c', s * 28.0 + 1.6, 9.6, 28.8, { lo: true });
  }
  // 低矮绿篱围合
  k.box(24, 3.0, 2.6, '#4e7f4b', 0, 1.5, 38.2, { b: 'trim' });
  for (const s of [-1, 1]) k.box(2.6, 4.4, 10, '#4e7f4b', s * 16.0, 2.2, 32.6, { b: 'trim' });
  return name;
}
BUILDERS.hotel = buildHotel;

// ----------------------------------------------------------------------------
// 九、月光酒吧 / KTV / Livehouse：bar —— 低矮双层娱乐建筑 + 霓虹大字 + LED 灯串 + 光池 + 露天酒桌
// ----------------------------------------------------------------------------
function buildBar(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '月光酒吧').slice(0, 12);
  const word = /KTV/i.test(name) ? 'KTV' : /live|livehouse|演艺/i.test(name) ? 'LIVE' : 'BAR';
  const variant = pickIndex(seed, 3, spec.variant ?? spec.style);
  const walls = ['#3b2342', '#2d2a4a', '#3d2638'];
  const wall = walls[variant];
  const wallDark = tintColor(wall, -0.35);
  const wallLight = tintColor(wall, 0.22);
  const PINK = 0xff4fa8, CYAN = 0x45e8ff, GOLD = 0xffc857;
  const W = 76, D = 32, zc = -8, front = 8; // 后 -24，前 +8
  const baseY = 0.8, bodyTop = 33;
  const gateZ = 38.2;

  // 深色石基 + 主体
  k.box(W + 6, 2.2, D + 8, '#1c1424', 0, 1.1, zc);
  k.box(W + 7, 1.0, D + 9, '#38243f', 0, 2.4, zc, { b: 'trim' });
  k.box(W, bodyTop - baseY, D, wall, 0, baseY + (bodyTop - baseY) / 2, zc);
  k.box(W + 1.2, 6.2, D + 1.2, wallDark, 0, 3.1 + 1.0, zc, { b: 'trim' });
  // 深色木饰竖条 + 砖缝横线
  for (const x of [-37.2, -12.2, 12.2, 37.2]) k.box(2.0, 31, 1.5, wallDark, x, 16.0, front + 0.6, { b: 'trim' });
  for (const y of [19.2, 33.0]) k.box(W + 2.4, 1.6, D + 2.4, '#241329', 0, y, zc, { b: 'trim' });

  // 屋顶板 + 女儿墙
  k.box(W + 6, 2.8, D + 6, '#1a1022', 0, 34.4, zc, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(W + 6, 5.0, 2.4, '#241329', 0, 38.3, zc + s * (D / 2 + 1.8), { b: 'trim' });
    k.box(2.4, 5.0, D + 6, '#241329', s * (W / 2 + 1.8), 38.3, zc, { b: 'trim' });
    k.box(W + 7, 0.9, 3.0, '#3a2442', 0, 41.0, zc + s * (D / 2 + 1.8), { b: 'trim' });
    k.box(3.0, 0.9, D + 6, '#3a2442', s * (W / 2 + 1.8), 41.0, zc, { b: 'trim' });
  }

  // 一层橱窗（左玫红 / 右青蓝）+ 霓虹描边
  const winDefs = [
    { x: -23, mat: 'rose', hex: PINK },
    { x: 23, mat: 'cyan', hex: CYAN },
  ];
  for (const wd of winDefs) {
    k.frontWindow(wd.x, 11.8, front, 22, 12.8, { frame: '#24162e', frameW: 2.4, mat: wd.mat, cols: 3, rows: 1, sill: true });
    for (const yy of [11.8 - 6.4 - 1.7, 11.8 + 6.4 + 1.7]) k.neonBox(24.6, 0.75, 0.75, wd.hex, wd.x, yy, front + 2.4);
    for (const xx of [wd.x - 12.2, wd.x + 12.2]) k.neonBox(0.75, 14.2, 0.75, wd.hex, xx, 11.8, front + 2.4);
  }
  // 入户门 + 门上彩玻条 + 霓虹门框
  k.door(0, front, 12, 17.6, { y0: 0.9, frame: '#2a1a33', mat: 'rose', handle: '#ffd166' });
  {
    const cols = [PINK, CYAN, GOLD, PINK, CYAN];
    for (let i = 0; i < 5; i++) {
      const px = -4.4 + i * 2.2;
      k.neonBox(1.9, 2.0, 0.7, cols[i], px, 21.8, front + 1.5);
    }
    k.neonBox(14.4, 0.65, 0.7, CYAN, 0, 23.1, front + 1.5);
    for (const s of [-1, 1]) k.neonBox(0.7, 19.6, 0.7, PINK, s * 7.9, 11.2, front + 2.2);
  }
  // 雨棚（平顶 + 粉色霓虹边 + 筒灯 + 立柱）
  k.box(46, 2.2, 10, '#1b0f23', 0, 23.5, front + 4.9, { b: 'trim' });
  k.box(46.8, 0.8, 1.0, '#2f1c36', 0, 24.8, front + 9.7, { b: 'trim' });
  k.neonBox(46.6, 0.72, 0.72, PINK, 0, 25.5, front + 9.9);
  for (const s of [-1, 1]) {
    k.box(1.9, 22.2, 1.9, '#38243f', s * 21.2, 11.8, front + 9.0, { b: 'trim' });
    k.box(2.7, 1.1, 2.7, GOLD, s * 21.2, 23.0, front + 9.0, { b: 'metal' });
    k.neonBox(0.6, 20.2, 0.6, CYAN, s * 21.2, 11.8, front + 10.0);
  }
  const underCols = [PINK, CYAN, GOLD, CYAN, PINK];
  for (let i = 0; i < 5; i++) k.neonSphere(0.95, underCols[i], -16 + i * 8, 22.0, front + 8.4, { lo: true });

  // 二层窗 + 霓虹圆环
  k.frontWindow(-22, 28.0, front, 16, 7.8, { frame: '#24162e', frameW: 2.2, mat: 'rose', cols: 2, rows: 1, sill: true });
  k.frontWindow(22, 28.0, front, 16, 7.8, { frame: '#24162e', frameW: 2.2, mat: 'cyan', cols: 2, rows: 1, sill: true });
  for (const yy of [28.0 - 3.9 - 1.5, 28.0 + 3.9 + 1.5]) {
    k.neonBox(18.0, 0.65, 0.65, PINK, -22, yy, front + 2.2);
    k.neonBox(18.0, 0.65, 0.65, CYAN, 22, yy, front + 2.2);
  }
  for (const xx of [-22 - 9.2, -22 + 9.2]) k.neonBox(0.65, 9.4, 0.65, PINK, xx, 28.0, front + 2.2);
  for (const xx of [22 - 9.2, 22 + 9.2]) k.neonBox(0.65, 9.4, 0.65, CYAN, xx, 28.0, front + 2.2);
  k.neonTorus(4.8, 0.72, PINK, 0, 28.0, front + 1.5, { seg: 24 });
  k.neonTorus(3.0, 0.5, CYAN, 0, 28.0, front + 1.6, { seg: 20 });
  k.neonSphere(0.95, GOLD, 0, 28.0, front + 1.7, { lo: true });

  // 入口招牌（门楣）：“月光酒吧”清晰可读
  facadeSign(k, name, 23, 4.6, 0, 23.4, front + 9.9, 'neonGold', { res: 640, frameCol: '#160b24', capCol: '#ffc857', sub: 'COCKTAIL · MUSIC · NIGHT' });

  // 屋顶霓虹大字招牌（KTV / BAR / LIVE）+ 立体灯管边框
  k.box(56, 14.0, 2.4, '#140a20', 0, 47.4, 3.2, { b: 'trim' });
  for (const s of [-1, 1]) k.box(2.6, 16.0, 2.6, '#2a1830', s * 25.4, 45.8, 3.2, { b: 'trim' });
  k.box(58, 1.4, 3.4, '#2a1830', 0, 39.6, 3.2, { b: 'trim' });
  k.sign(word, 51, 11.4, 0, 47.4, 4.55, { style: variant === 1 ? 'neonCyan' : 'neon', sub: name, res: 1024 });
  // 立体霓虹灯管：招牌外框 + 角点星灯
  k.neonBox(56.5, 0.75, 0.75, PINK, 0, 54.6, 4.9);
  k.neonBox(56.5, 0.75, 0.75, CYAN, 0, 41.7, 4.9);
  for (const s of [-1, 1]) k.neonBox(0.75, 13.4, 0.75, s < 0 ? PINK : CYAN, s * 28.0, 47.4, 4.9);
  for (const s of [-1, 1]) k.neonSphere(1.25, GOLD, s * 28.0, 55.8, 4.9, { lo: true });
  k.neonSphere(1.35, PINK, 0, 56.0, 4.9, { lo: true });
  for (const s of [-1, 1]) k.box(0.9, 2.4, 0.9, '#2a1830', s * 25.4, 54.9, 3.2, { b: 'metal' });

  // 屋檐 LED 灯串（小球 + 短条；全部按颜色并入 nightMats，主循环可统一微闪）
  const ledCols = [PINK, CYAN, GOLD];
  for (let i = 0; i < 15; i++) {
    k.neonSphere(1.15, ledCols[i % 3], -35 + i * 5, 41.8, front + 3.4 + (i % 2) * 0.25, { lo: true });
  }
  for (let i = 0; i < 8; i++) {
    k.neonBox(3.4, 0.72, 0.72, ledCols[(i + 1) % 3], -31.5 + i * 9, 40.2, front + 3.7);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) k.neonSphere(1.0, ledCols[(i + (s > 0 ? 1 : 0)) % 3], s * (W / 2 + 3.1), 41.8, -21 + i * 4.4, { lo: true });
  }
  // 侧墙霓虹圆环 + 竖向灯带
  k.neonTorus(6.0, 0.78, PINK, W / 2 + 1.4, 23.0, -6.0, { ry: Math.PI / 2, seg: 26 });
  k.neonTorus(3.5, 0.52, CYAN, W / 2 + 1.5, 23.0, -6.0, { ry: Math.PI / 2, seg: 22 });
  k.neonSphere(0.9, GOLD, W / 2 + 1.5, 23.0, -6.0, { lo: true });
  for (const z of [-16.5, 1.5]) k.neonBox(0.7, 15.0, 0.7, CYAN, -W / 2 - 1.2, 23.0, z);
  for (const z of [-17.0, 2.0]) k.neonBox(0.6, 10.5, 0.6, PINK, W / 2 + 1.2, 12.5, z);

  // 地面霓虹光池（多个半透明加色圆盘，合并为 1 个 Mesh）
  k.glowDisc(-24, 30.0, 9.8, PINK, 0.64);
  k.glowDisc(-8, 32.0, 7.8, CYAN, 0.64);
  k.glowDisc(9, 32.0, 8.4, 0xb07bff, 0.64);
  k.glowDisc(24, 30.0, 9.8, GOLD, 0.64);
  k.glowDisc(0, 33.6, 6.4, PINK, 0.62);

  // 露天酒桌 + 遮阳伞（左右各一组，中间留门路）；霓虹矮灯柱
  k.tableSet(-26, 30.4, { umbrella: '#e8508f', chairs: 3, angle: 0.5, tableCol: '#8a4a6e', seatCol: '#e058a0', topR: 4.2, umbR: 8.4, umbPole: 23.0 });
  k.tableSet(26, 30.4, { umbrella: '#38b8cc', chairs: 3, angle: 1.1, tableCol: '#3f6c7c', seatCol: '#4db9cb', topR: 4.2, umbR: 8.4, umbPole: 23.0 });
  k.tableSet(-14.2, 32.6, { umbrella: '#ffc857', chairs: 2, angle: 0.2, tableCol: '#6e4a5a', seatCol: '#c04b78', topR: 3.4, umbR: 6.0, umbPole: 19.0 });
  for (const [px, pz, hex] of [[-12.2, gateZ, PINK], [12.2, gateZ, CYAN], [-34.5, gateZ - 1, GOLD], [34.5, gateZ - 1, PINK]]) {
    k.cyl(1.15, 1.45, 8.2, 8, '#2a1830', px, 4.1, pz, { b: 'metal' });
    k.neonSphere(1.55, hex, px, 9.6, pz);
  }
  return name;
}
BUILDERS.bar = buildBar;

// ----------------------------------------------------------------------------
// 十、街角咖啡馆 / 烘焙店 / 餐厅：cafe —— 法式条纹雨棚 + 落地橱窗 + 户外桌椅 + 屋顶咖啡杯
// ----------------------------------------------------------------------------
function buildCafe(k, spec, seed) {
  const variant = pickIndex(seed, 4, spec.variant ?? spec.style);
  const walls = ['#f8ecd8', '#eef0e3', '#f7e7dc', '#f3ead0'];
  const awnings = ['#d6544a', '#3c9a83', '#e08a3a', '#4c7fb5'];
  const roofs = ['#5a6c78', '#7a5a4a', '#7b5c54', '#5c6f82'];
  const wall = walls[variant], awn = awnings[variant], roofCol = roofs[variant];
  const dark = '#4b3d34', cream = '#fdf4e3';
  const name = (String(spec.name || '').trim() || ['河岸咖啡馆', '麦香面包房', '拾光茶餐厅', '晨光烘焙坊'][variant]).slice(0, 12);
  const W = 64, D = 34, zc = -8, front = 9; // z -25..+9
  const bodyTop = 31.5;

  // 基座 + 屋身 + 墙裙
  k.box(W + 4, 1.0, D + 4, '#c9b8a0', 0, 0.5, zc);
  k.box(W, bodyTop - 0.8, D, wall, 0, 0.8 + (bodyTop - 0.8) / 2, zc);
  k.box(W + 2.2, 5.0, D + 2.2, '#c9b8a0', 0, 2.5, zc, { b: 'trim' });
  k.box(W + 1.2, 1.4, D + 1.2, tintColor(awn, -0.18), 0, 6.2, zc, { b: 'trim' });
  // 转角壁柱
  for (const s of [-1, 1]) k.box(2.6, bodyTop - 0.8, 2.6, dark, s * 31.2, 0.8 + (bodyTop - 0.8) / 2, front + 0.3, { b: 'trim' });

  // 屋顶（四坡）+ 咖啡杯雕塑
  hipRoof(k, 34, 20, 7.6, roofCol, 0, bodyTop, zc, { eaveCol: '#efe4cf' });
  {
    const cx = 0, cz = zc;
    k.cyl(6.8, 6.8, 1.0, 18, '#f5efe2', cx, 40.1, cz, { b: 'trim' });
    k.cyl(4.8, 3.6, 6.2, 18, '#fbf7ee', cx, 43.7, cz);
    k.cyl(4.35, 4.35, 0.45, 18, '#6b4530', cx, 46.9, cz, { b: 'trim' });
    k.torus(2.25, 0.62, '#fbf7ee', cx + 5.15, 43.9, cz, { seg: 16 });
    k.cyl(1.5, 2.1, 0.7, 12, '#f5efe2', cx, 47.45, cz, { b: 'trim' });
    for (const [dx, dy, dz, r] of [[-1.6, 49.1, 0.3, 1.0], [0.4, 50.4, -0.3, 1.2], [1.9, 51.5, 0.2, 0.9]]) {
      k.cyl(r * 0.5, r * 0.9, 2.2, 8, '#f8f5ee', cx + dx, dy, cz + dz, { b: 'trim' });
    }
  }

  // 落地橱窗 × 2 + 窗台花箱
  for (const s of [-1, 1]) {
    k.frontWindow(s * 20.0, 12.6, front, 18.8, 15.4, {
      frame: dark, frameW: 2.2, mat: 'warm', cols: 3, rows: 2, sill: true, flower: true, flowers: 6,
    });
  }
  k.door(0, front, 11, 19.2, { y0: 0.9, frame: dark, mat: 'warm', handle: '#e8c16b' });
  // 门前踏步 + 门垫
  k.box(17, 1.2, 5.4, '#c9b8a0', 0, 0.6, front + 3.0, { b: 'trim' });
  k.box(9.5, 0.3, 4.2, '#8f3a32', 0, 1.25, front + 3.4, { b: 'trim' });
  // 门边挂灯
  for (const s of [-1, 1]) {
    k.box(0.55, 0.55, 2.4, '#3e322a', s * 8.6, 22.4, front + 1.4, { b: 'metal' });
    k.neonSphere(1.15, 0xffc857, s * 8.6, 21.7, front + 2.6, { lo: true });
  }

  // 法式条纹雨棚（14 道条纹 + 垂边 + 支杆）
  k.stripedAwning(0, front, 57, 13.6, 23.6, 4.9, awn, cream, 14);
  for (const s of [-1, 1]) {
    k.box(1.3, 18.2, 1.3, dark, s * 27.2, 9.7, front + 12.6, { b: 'metal' });
    k.sphere(1.3, '#e8c16b', s * 27.2, 19.2, front + 12.6, { lo: true, b: 'metal' });
  }

  // 门楣橱窗底下的暖光底、招牌大字
  facadeSign(k, name, 34, 5.4, 0, 27.9, front + 0.9, 'cafe', {
    sub: 'CAFÉ · BAKERY · BRUNCH', res: 768, frameCol: '#3f2e22', capCol: '#e8c16b',
  });

  // 侧窗（每侧两扇）
  for (const s of [-1, 1]) for (const z of [-5, -16]) k.sideWindow(s, s * (W / 2), 14.4, z, 10.6, 11.2, { frame: dark, mat: 'warm' });

  // 屋面通风帽 + 小盆栽
  k.cyl(1.2, 1.5, 4.6, 8, '#8b918f', 22, 38.4, -17, { b: 'metal' });
  k.cone(2.0, 1.4, 8, roofCol, 22, 41.4, -17, { b: 'trim' });

  // 户外桌椅（带靠背椅 + 遮阳伞）
  k.tableSet(-23, 30.0, {
    umbrella: awn, chairs: 2, chair: true, angle: 0.5, tableCol: '#c99d6e', seatCol: '#5b4a44',
    topR: 4.0, umbR: 7.6, umbPole: 22.6,
  });
  k.tableSet(23, 30.0, {
    umbrella: variant === 1 ? '#d6544a' : '#3c9a83', chairs: 2, chair: true, angle: 1.0, tableCol: '#c99d6e', seatCol: '#5b4a44',
    topR: 4.0, umbR: 7.6, umbPole: 22.6,
  });

  // 门口立牌 MENU（A 字黑板，第二块小招牌）
  {
    const mx = 8.6, mz = 34.8;
    k.box(9.2, 11.4, 1.1, '#3a2f27', mx, 6.4, mz, { b: 'trim', rx: -0.18 });
    k.sign('MENU', 7.6, 8.8, mx, 6.4, mz + 0.62, { style: 'darkwood', sub: '今日手冲', res: 512, rx: -0.18 });
    k.box(9.2, 11.4, 1.1, '#3a2f27', mx, 6.4, mz + 3.0, { b: 'trim', rx: 0.18 });
    k.box(9.6, 0.9, 1.0, '#6b4a30', mx, 12.1, mz + 1.5, { b: 'trim' });
  }

  // 门口两侧小花钵 + 侧边绿植、树
  for (const s of [-1, 1]) {
    k.cyl(2.6, 2.0, 4.0, 10, '#b78a62', s * 8.9, 2.0, front + 4.6, { b: 'trim' });
    k.ico(3.2, '#4f7d49', s * 8.9, 6.6, front + 4.6, { lo: true });
    k.sphere(0.95, FLOWER_COLORS[(seed + (s > 0 ? 1 : 2)) % FLOWER_COLORS.length], s * 8.9, 8.3, front + 5.2, { lo: true });
  }
  k.planter(-30.5, 23.2, 6.4, 6.4);
  k.shrub(30.6, 22.6, 3.8, { col: '#558753' });
  k.tree(-30.5, 31.5, 17, { kind: 'round', col: '#5b9058' });
  return name;
}
BUILDERS.cafe = buildCafe;

// ----------------------------------------------------------------------------
// 十一、超市 / 买手店 / 便利店 / 花店 / 书店 / 宠物店：shop —— 大玻璃橱窗 + 条纹遮阳棚 + 临街陈列
// ----------------------------------------------------------------------------
function buildShop(k, spec, seed) {
  const variant = pickIndex(seed, 4, spec.variant ?? spec.style);
  const walls = ['#f4efe4', '#eef2ed', '#f6eee2', '#e9eef2'];
  const accents = ['#3f8e7e', '#d9654f', '#e3a13e', '#5c78ad'];
  const wall = walls[variant], accent = accents[variant];
  const dark = '#3f3d39';
  const name = (String(spec.name || '').trim() || ['拾光超市', '青禾买手店', '晨光便利店', '晴川生活馆'][variant]).slice(0, 12);
  const W = 78, D = 36, zc = -9, front = 9; // z -27..+9
  const bodyTop = 30.5;

  // 基座 + 屋身 + 墙裙 + 檐口招牌带
  k.box(W + 4, 1.0, D + 4, '#c9c2b2', 0, 0.5, zc);
  k.box(W, bodyTop - 0.8, D, wall, 0, 0.8 + (bodyTop - 0.8) / 2, zc);
  k.box(W + 1.6, 5.0, D + 1.6, tintColor(accent, -0.32), 0, 3.0, zc, { b: 'trim' });
  k.box(W + 3.6, 7.6, D + 3.6, tintColor(accent, -0.08), 0, bodyTop + 3.4, zc, { b: 'trim' });
  k.box(W + 5.2, 1.4, D + 5.2, '#46504e', 0, bodyTop + 7.6, zc, { b: 'trim' });
  k.box(W + 4.2, 1.0, D + 4.2, '#e8c16b', 0, bodyTop + 6.55, zc, { b: 'metal' });
  k.box(W + 1.4, 1.4, D + 1.4, tintColor(accent, -0.2), 0, 6.4, zc, { b: 'trim' });

  // 大玻璃橱窗 × 2 + 玻璃门
  for (const s of [-1, 1]) {
    k.frontWindow(s * 23.2, 13.6, front, 22.4, 15.4, {
      frame: dark, frameW: 2.4, mat: 'warm', cols: 3, rows: 2, sill: true, flower: false,
    });
  }
  k.door(0, front, 13, 18.6, { y0: 0.9, frame: dark, mat: 'warm', handle: '#e8c16b' });
  // 橱窗内暖色陈列剪影（贴在玻璃前的多层展示块）
  for (const s of [-1, 1]) {
    const bx = s * 23.2;
    k.box(16, 1.4, 1.2, '#6e5a45', bx, 7.4, front + 1.5, { b: 'trim' });
    for (let i = 0; i < 5; i++) {
      const col = ['#e86a58', '#f0b84a', '#5fae9a', '#8a7bc4', '#f4e7cf'][(i + variant) % 5];
      k.box(2.5, 3.6 + (i % 2) * 1.6, 1.0, col, bx - 6.2 + i * 3.0, 9.8 + (i % 2) * 0.9, front + 1.8, { b: 'trim' });
    }
  }
  k.box(10, 0.3, 4.4, '#7a4a3e', 0, 1.25, front + 4.0, { b: 'trim' });
  // 门边购物篮叠放
  for (let i = 0; i < 3; i++) k.box(4.6, 1.3, 3.2, '#d95a4a', -9.6, 1.5 + i * 1.4, front + 3.2, { b: 'trim' });

  // 条纹遮阳棚（17 道）
  k.stripedAwning(0, front, 69, 8.8, 24.4, 3.3, accent, '#fbf5e8', 17);
  for (const s of [-1, 1]) {
    k.box(1.1, 21.0, 1.1, '#6b6158', s * 32.8, 11.0, front + 8.0, { b: 'metal' });
  }

  // 招牌（大字 + 副标题）
  facadeSign(k, name, 48, 7.0, 0, 33.6, front + 2.2, 'shop', {
    sub: 'OPEN DAILY · 09:00 — 22:00', res: 768, frameCol: tintColor(accent, -0.48), capCol: '#e8c16b',
  });

  // 侧窗
  for (const s of [-1, 1]) for (const z of [-5, -17]) k.sideWindow(s, s * (W / 2), 14.2, z, 11, 11.2, { frame: dark, mat: 'warm' });

  // 屋顶：空调箱 + 天窗 + 花槽
  k.acUnit(-22, bodyTop + 8.2, -12, 'front', { col: '#e9e6df' });
  k.acUnit(16, bodyTop + 8.2, -19, 'front', { col: '#e3e0d8' });
  k.box(18, 1.0, 11, '#8fc1d4', 0, bodyTop + 9.4, -13, { rx: -0.14, b: 'metal' });
  for (const dx of [-8.6, 0, 8.6]) k.box(0.7, 0.9, 11, '#607a87', dx, bodyTop + 9.55, -13, { rx: -0.14, b: 'metal' });
  k.planter(31, -12, 8, 5, { y: bodyTop + 8.2 });

  // 临街陈列（根据店名自动切换）
  const kind = /超市|早市|生鲜|水果|菜市|市场/.test(name) ? 'produce'
    : /服装|男装|女装|买手|衣橱|鞋|包|精品/.test(name) ? 'fashion'
      : /书店|书吧/.test(name) ? 'books'
        : /花店|花艺/.test(name) ? 'flowers'
          : /宠物/.test(name) ? 'pet' : 'produce';
  const displayCols = ['#e86a58', '#f0b84a', '#5fae9a', '#8a7bc4', '#f4e7cf', '#e0527a'];
  if (kind === 'produce') {
    for (const s of [-1, 1]) {
      const x = s * 25, z = 31.2;
      k.box(18.4, 7.0, 9.6, '#b8895a', x, 4.2, z, { b: 'trim' });
      k.box(19.4, 1.1, 10.6, '#8a6239', x, 8.0, z, { b: 'trim' });
      k.box(17.4, 1.0, 8.8, '#6f8f4f', x, 8.7, z, { b: 'trim' });
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
        const col = ['#f08a3c', '#e0443a', '#8fbf4b', '#f4cf4a', '#c56b3e', '#d64f7a'][(r * 2 + i + variant) % 6];
        k.sphere(1.55, col, x - 6.4 + i * 3.2, 9.9 + (i % 2) * 0.35, z - 2.7 + r * 2.7, { lo: true });
      }
      // 小价签
      k.box(5.4, 2.6, 0.6, '#f8f1dc', x + s * 4.8, 6.0, z + 5.1, { b: 'trim' });
      k.box(3.6, 0.6, 0.5, '#c9503e', x + s * 4.8, 6.4, z + 5.5, { b: 'trim' });
      for (const cx of [x - 8.2, x + 8.2]) k.cyl(0.8, 0.8, 8.0, 6, '#75552f', cx, 4.0, z, { b: 'trim' });
    }
    for (let i = 0; i < 3; i++) k.box(11, 5.4, 8, '#c99b68', -11.0 - i * 0.4, 3.2, 35.2 + i * 0.2, { ry: 0.12 * i, b: 'trim' });
    k.box(9, 1.2, 6.6, '#7fa24f', -11.0, 6.5, 35.3, { b: 'trim' });
    for (let i = 0; i < 4; i++) k.sphere(1.3, ['#e0443a', '#f08a3c', '#8fbf4b', '#f4cf4a'][i], -13.2 + i * 1.8, 7.6, 35.2 + (i % 2) * 1.6, { lo: true });
  } else if (kind === 'fashion') {
    // 左侧两具模特，右侧挂衣架
    for (const [mx, col, pant] of [[-29.2, displayCols[variant], '#2f3a47'], [-21.0, displayCols[(variant + 2) % 6], '#6b5a4c']]) {
      k.cyl(4.6, 5.0, 1.0, 16, '#d9d2c4', mx, 0.5, 29.6, { b: 'trim' });
      k.cyl(0.9, 0.9, 4.8, 8, '#60686e', mx, 3.2, 29.6, { b: 'metal' });
      k.cyl(2.2, 3.2, 7.6, 12, col, mx, 8.0, 29.6);
      k.cyl(3.6, 2.4, 2.6, 12, col, mx, 12.0, 29.6);
      k.cyl(1.1, 1.1, 2.0, 8, '#ebcdb5', mx, 13.8, 29.6);
      k.sphere(2.05, '#f0d2b8', mx, 15.6, 29.6, { lo: true });
      k.cyl(3.3, 3.1, 1.3, 12, '#f3e9d7', mx, 17.0, 29.6);
      k.cyl(2.6, 3.6, 8.2, 12, pant, mx, 5.9, 29.6);
    }
    for (const x of [20.2, 30.0]) k.cyl(0.55, 0.7, 12.6, 8, '#c5ccd0', x, 6.7, 31.0, { b: 'metal' });
    k.cyl(0.42, 0.42, 10.2, 6, '#c5ccd0', 25.1, 13.0, 31.0, { rz: Math.PI / 2, b: 'metal' });
    for (let i = 0; i < 4; i++) {
      const col = displayCols[(i + variant) % 5];
      k.box(2.0, 8.2, 1.6, col, 21.6 + i * 2.2, 8.4, 31.0, { b: 'trim' });
      k.box(1.2, 1.0, 0.8, '#e8e2d4', 21.6 + i * 2.2, 12.8, 31.0, { b: 'metal' });
    }
  } else if (kind === 'books') {
    for (const s of [-1, 1]) {
      const x = s * 25, z = 31;
      k.box(17, 6.6, 9.6, '#8a5a3c', x, 4.0, z, { b: 'trim' });
      for (let i = 0; i < 5; i++) k.box(10.5 - i * 0.5, 1.2, 7.2, displayCols[(i + variant) % 6], x + (i % 2 ? 0.7 : -0.5), 7.8 + i * 1.35, z, { ry: (i - 2) * 0.05, b: 'trim' });
      k.box(14, 1.2, 8.6, '#6b462c', x, 14.2, z, { b: 'trim' });
      for (let i = 0; i < 6; i++) k.box(1.7, 4.8 + (i % 2) * 1.0, 5.6, displayCols[(i * 2 + variant) % 6], x - 5.6 + i * 2.25, 16.9, z, { b: 'trim' });
    }
  } else if (kind === 'flowers') {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = s * 25 + (i - 1) * 6.2, z = 31.0 + (i % 2) * 2.0;
      k.cyl(2.7, 2.1, 5.6, 10, '#8a9aa0', x, 2.9, z, { b: 'metal' });
      for (let j = 0; j < 4; j++) k.cyl(0.32, 0.4, 7.2, 6, '#4f7d49', x + (j - 1.5) * 0.85, 8.6, z + (j % 2 ? 0.6 : -0.5), { b: 'trim', rz: (j - 1.5) * 0.12 });
      for (let j = 0; j < 6; j++) k.sphere(1.35, FLOWER_COLORS[(i * 2 + j + variant) % 6], x + (j - 2.5) * 0.95, 12.2 + (j % 2) * 1.4, z + ((j % 3) - 1) * 0.95, { lo: true });
      k.ico(2.2, '#5f9354', x, 11.0, z, { lo: true, sy: 0.8 });
    }
    k.box(14, 3.2, 4.4, '#8a5a3c', 0 + 8.8, 1.7, 33.2, { b: 'trim' });
    for (let i = 0; i < 4; i++) {
      k.cyl(1.5, 1.1, 3.4, 8, '#b78a62', 4.6 + i * 2.7, 5.0, 33.2, { b: 'trim' });
      k.sphere(1.55, FLOWER_COLORS[(i + 2) % 6], 4.6 + i * 2.7, 8.2, 33.2, { lo: true });
      k.ico(1.4, '#5f9354', 4.6 + i * 2.7, 7.0, 33.2, { lo: true });
    }
  } else if (kind === 'pet') {
    // 宠物小窝 + 食盆 + 玩具球
    {
      const x = 25.5, z = 31.5;
      k.box(12.4, 9.2, 12.6, '#d8a25c', x, 5.1, z, { b: 'trim' });
      k.box(7.0, 7.2, 1.2, '#3a2a22', x, 4.4, z + 6.6, { b: 'trim' });
      k.box(8.4, 1.2, 9.0, '#8a5a3c', x, 9.8, z, { b: 'trim' });
      k.box(15.0, 1.2, 6.6, '#a85a3e', x, 11.6, z - 3.0, { rx: 0.62, b: 'trim' });
      k.box(15.0, 1.2, 6.6, '#a85a3e', x, 11.6, z + 3.0, { rx: -0.62, b: 'trim' });
      k.box(15.6, 1.3, 1.8, '#8a4a32', x, 13.6, z, { b: 'trim' });
      k.cyl(2.6, 2.0, 1.4, 10, '#d24d3b', x + 9.2, 1.1, z - 1.0, { b: 'trim' });
      k.cyl(2.6, 2.0, 1.4, 10, '#3f8e7e', x + 9.2, 1.1, z + 3.4, { b: 'trim' });
      k.sphere(2.2, '#f0b84a', x - 8.6, 2.2, z + 1.0, { lo: true });
      k.sphere(1.7, '#e86a58', x - 8.2, 2.0, z - 2.2, { lo: true });
    }
    for (const s of [-1, 1]) {
      const x = -25 + s * 6;
      k.box(12.4, 6.6, 9.4, '#b8895a', x, 4.0, 31.2, { b: 'trim' });
      k.box(13.2, 1.0, 10.2, '#8a6239', x, 7.6, 31.2, { b: 'trim' });
      for (let i = 0; i < 4; i++) k.sphere(1.9, ['#f08a3c', '#e86a58', '#5fae9a', '#f4cf4a'][i], x - 3.4 + i * 2.3, 9.4, 31.2 + (i % 2 ? 1.2 : -1.1), { lo: true });
    }
  }

  // 门侧花钵、侧边绿植
  for (const s of [-1, 1]) {
    k.cyl(2.5, 1.9, 4.2, 10, '#c9b8a0', s * 9.0, 2.1, front + 5.6, { b: 'trim' });
    k.ico(3.1, '#4f7d49', s * 9.0, 6.9, front + 5.6, { lo: true });
    k.sphere(0.95, FLOWER_COLORS[(seed + (s > 0 ? 2 : 4)) % FLOWER_COLORS.length], s * 9.0, 8.6, front + 6.2, { lo: true });
  }
  k.planter(-35.0, 15.0, 4.6, 10.5);
  k.planter(35.0, 15.0, 4.6, 10.5);
  k.planter(-35.0, 22.0, 4.6, 8.2);
  k.planter(35.0, 22.0, 4.6, 8.2);
  return name;
}
BUILDERS.shop = buildShop;

// ----------------------------------------------------------------------------
// 十二、汽车展厅 / 车行：dealer —— 落地玻璃展厅 + 圆形展台展车 + 车顶展旗
// ----------------------------------------------------------------------------
function buildDealer(k, spec, seed) {
  const variant = pickIndex(seed, 4, spec.variant ?? spec.style);
  const accents = ['#2f6fa8', '#b6473a', '#3b7f78', '#6a5c9a'];
  const accent = accents[variant];
  const carCols = ['#d9483b', '#2f6fa8', '#e5b93c', '#3a8d78', '#d6d9dc'];
  const dark = '#263640';
  const name = (String(spec.name || '').trim() || ['极速车行', '驰远汽车展厅', '拾光新能源车行', '星耀名车馆'][variant]).slice(0, 12);
  const W = 86, D = 40, zc = -10, front = 10; // z -30..+10
  const bodyTop = 27.0;

  // 展示场硬化地坪 + 展厅主体
  k.box(W + 4, 2.2, D + 4, '#3f4952', 0, 1.1, zc);
  k.box(W + 5, 0.7, D + 5, '#59646d', 0, 2.35, zc, { b: 'trim' });
  k.box(W, bodyTop - 0.8, D, '#e9eff3', 0, 0.8 + (bodyTop - 0.8) / 2, zc);
  k.box(W + 1.0, 4.0, D + 1.0, '#c9d3d9', 0, 2.0, zc, { b: 'trim' });

  // 超大落地玻璃（5 开间 + 玻璃门）+ 深色幕墙框
  for (const x of [-33.9, -17.1, 17.1, 33.9]) {
    k.frontWindow(x, 14.0, front, 12.8, 20.2, { frame: dark, frameW: 2.0, mat: 'cool', cols: 2, rows: 2, sill: true });
  }
  k.door(0, front, 12.4, 19.0, { y0: 0.9, frame: dark, mat: 'cool', handle: '#e8c16b' });
  // 玻璃幕墙竖梃（贯穿檐口）
  for (const x of [-42.3, -25.5, -8.7, 8.7, 25.5, 42.3]) k.box(1.5, 24.0, 1.6, '#e8eef0', x, 13.2, front + 1.5, { b: 'metal' });
  k.box(W + 1.4, 1.6, 1.8, '#e8eef0', 0, 24.6, front + 1.5, { b: 'metal' });

  // 檐口立面 + 主招牌 + 品牌色横带
  k.box(W + 4, 8.4, D + 4, '#20303c', 0, bodyTop + 3.9, zc, { b: 'trim' });
  k.box(W + 4.6, 1.3, D + 4.6, accent, 0, bodyTop + 0.7, zc, { b: 'metal' });
  k.box(W + 5.4, 1.4, D + 5.4, '#3a4a56', 0, 35.8, zc, { b: 'trim' });
  k.box(W + 4.6, 0.9, D + 4.6, '#e8c16b', 0, 35.1, zc, { b: 'metal' });
  facadeSign(k, name, 46, 6.6, 0, 31.3, front + 2.3, 'dealer', {
    sub: 'AUTO GALLERY · 汽车展厅', res: 768, frameCol: '#0c1822', capCol: '#62c9e8',
  });

  // 侧立面玻璃
  for (const s of [-1, 1]) for (const z of [-8, -21]) k.sideWindow(s, s * (W / 2), 14.6, z, 13.6, 15.6, { frame: dark, mat: 'cool', cols: 2, rows: 2 });

  // 门前中轴步道 + 迎宾台阶
  k.box(16, 0.6, 13, '#c9c2b2', 0, 0.7, 17.5, { b: 'trim' });
  k.stairs(0, front + 0.2, 15, 0.8, { steps: 1, depth: 3.2, col: '#c9c2b2' });
  k.box(9.6, 0.3, 4.4, '#7a4a3e', 0, 1.3, front + 4.8, { b: 'trim' });

  // 两台圆形展台上的展车
  const carColors = [carCols[variant % 5], carCols[(variant + 2) % 5]];
  [-1, 1].forEach((s, i) => {
    const x = s * 25, z = 29.2;
    k.cyl(10.7, 11.2, 1.0, 24, '#c9d0d4', x, 0.55, z, { b: 'trim' });
    k.torus(10.7, 0.42, accent, x, 1.2, z, { rx: Math.PI / 2, b: 'metal', seg: 28 });
    k.torus(7.4, 0.28, '#dfe5e8', x, 1.2, z, { rx: Math.PI / 2, b: 'metal', seg: 24 });
    k.car(x, z, carColors[i], { ry: (i ? -1 : 1) * 0.12, y: 1.08, stripe: i ? '#ffffff' : null });
    // 展车旁的小立牌柱
    k.cyl(0.7, 0.9, 8.4, 8, '#e8edf0', x + s * 12.0, 4.2, z + 1.0, { b: 'metal' });
    k.box(5.2, 3.4, 0.8, '#16242e', x + s * 12.0, 9.6, z + 1.0, { b: 'trim' });
    k.box(4.2, 0.45, 0.5, accent, x + s * 12.0, 9.8, z + 1.5, { b: 'metal' });
  });

  // 屋顶：空调机组 + 采光顶 + 双面品牌展旗
  k.acUnit(-20, 35.6, -14, 'front', { col: '#e6e9ea' });
  k.acUnit(18, 35.6, -21, 'front', { col: '#dfe3e5' });
  k.box(15, 0.9, 10, '#8fc1d4', 0, 38.3, -16, { rx: -0.15, b: 'metal' });
  for (const dx of [-7.2, 0, 7.2]) k.box(0.65, 0.8, 10, '#607a87', dx, 38.45, -16, { rx: -0.15, b: 'metal' });
  for (const s of [-1, 1]) {
    const px = s * 38.5, pz = 3.0;
    k.cyl(0.55, 0.7, 16.2, 8, '#e8edf0', px, 43.8, pz, { b: 'metal' });
    k.sphere(1.05, '#e8c16b', px, 52.2, pz, { lo: true, b: 'metal' });
    k.box(10.6, 6.8, 0.7, '#f5f8fa', px + s * 6.0, 48.6, pz, { b: 'trim' });
    k.box(10.6, 1.7, 0.85, accent, px + s * 6.0, 46.9, pz, { b: 'trim' });
    k.box(10.6, 0.8, 0.85, accent, px + s * 6.0, 52.0, pz, { b: 'trim' });
    k.box(2.5, 2.5, 0.95, accent, px + s * 9.0, 49.4, pz, { b: 'trim' });
  }

  // 门侧大花钵与塔柏
  for (const s of [-1, 1]) {
    k.cyl(3.4, 2.7, 5.2, 12, '#cfd6da', s * 41.2, 2.6, 34.0, { b: 'trim' });
    k.tree(s * 41.2, 34.0, 15, { kind: 'cypress', col: '#3d6b52', y: 5.2 });
  }
  // 门前小迎宾柱
  for (const s of [-1, 1]) {
    k.cyl(0.8, 1.0, 8.6, 8, '#e8c16b', s * 9.6, 5.2, front + 5.2, { b: 'metal' });
    k.sphere(1.25, '#e8c16b', s * 9.6, 10.0, front + 5.2, { b: 'metal' });
  }
  return name;
}
BUILDERS.dealer = buildDealer;

// ----------------------------------------------------------------------------
// 十三、弧顶健身馆：gym —— 桶形拱顶 + 采光玻璃 + 屋顶哑铃雕塑 + 门前健身架
// ----------------------------------------------------------------------------
function buildGym(k, spec, seed) {
  const variants = [
    { wall: '#e3ede8', accent: '#3f7f84', roof: '#3f7f84', frame: '#2c4f52' },
    { wall: '#eef0e4', accent: '#d27a3e', roof: '#6b7f83', frame: '#3f4b4f' },
    { wall: '#e4e9f1', accent: '#395f8a', roof: '#3f6a82', frame: '#263c52' },
  ];
  const v = variants[pickIndex(seed, variants.length, spec.variant ?? spec.style)];
  const name = (String(spec.name || '').trim() || ['悦动健身房', '拾光体育中心', '风行者运动馆'][pickIndex(seed, 3)]).slice(0, 12);
  const W = 86, D = 42, zc = -10, front = 11; // z -31..+11
  const baseY = 0.8, wallTop = 28.2;

  k.box(W + 4, 1.4, D + 4, '#c9d3ce', 0, 0.7, zc);
  k.box(W, wallTop - baseY, D, v.wall, 0, baseY + (wallTop - baseY) / 2, zc);
  k.box(W + 1.6, 5.6, D + 1.6, v.accent, 0, 3.4, zc, { b: 'trim' });
  k.box(W + 1.4, 1.3, D + 1.4, '#e8c16b', 0, 6.5, zc, { b: 'metal' });

  // 桶形拱顶（半圆柱，轴向 X）+ 5 道弧形肋
  k._emit('solid', 'trim', UNIT.vault, v.roof, 0, wallTop, zc, { sx: 22.6, sy: 90, sz: 22.6, rz: Math.PI / 2 });
  for (const x of [-36, -18, 0, 18, 36]) {
    k._emit('solid', 'trim', UNIT.vault, tintColor(v.roof, 0.18), x, wallTop, zc, { sx: 23.4, sy: 2.2, sz: 23.4, rz: Math.PI / 2 });
  }
  // 前后拱脚压条
  for (const zz of [zc + 22.4, zc - 22.4]) k.box(W + 2.6, 2.0, 2.0, v.accent, 0, wallTop + 0.3, zz, { b: 'trim' });

  // 正立面：玻璃门 + 两扇大窗 + 高侧圆窗
  k.frontWindow(-20.3, 13.8, front, 17.0, 13.4, { frame: v.frame, frameW: 2.4, mat: 'cool', cols: 2, rows: 2, sill: true });
  k.frontWindow(20.3, 13.8, front, 17.0, 13.4, { frame: v.frame, frameW: 2.4, mat: 'cool', cols: 2, rows: 2, sill: true });
  k.door(0, front, 13, 18.6, { y0: 0.9, frame: v.frame, mat: 'warm', handle: '#e8c16b' });
  // 门框两侧的金属装饰条
  for (const s of [-1, 1]) {
    k.box(1.6, 20.6, 1.8, '#e8c16b', s * 8.2, 11.2, front + 1.6, { b: 'metal' });
    k.cyl(0.5, 0.5, 14.0, 6, '#e8c16b', s * 31.5, 15.2, front + 1.0, { b: 'metal' });
  }

  // 入口雨棚 + 立柱 + 暖色灯带
  k.box(38, 1.8, 8.8, '#28585c', 0, 22.6, front + 4.4, { b: 'trim' });
  k.box(39.2, 0.5, 1.2, '#e8c16b', 0, 23.6, front + 8.8, { b: 'metal' });
  k.neonBox(39.0, 0.55, 0.55, 0xffc857, 0, 24.1, front + 9.1, { rx: 0 });
  for (const s of [-1, 1]) {
    k.box(1.7, 21.2, 1.7, '#2c6668', s * 16.6, 11.4, front + 8.4, { b: 'trim' });
    k.box(2.4, 1.0, 2.4, '#e8c16b', s * 16.6, 22.3, front + 8.4, { b: 'metal' });
  }

  // 主招牌（拱脚之下，白字墨绿）
  facadeSign(k, name, 34, 4.4, 0, 26.4, front + 1.0, 'gym', {
    sub: 'FITNESS · YOGA · GYM', res: 768, frameCol: '#123a3b', capCol: '#ffc857',
  });

  // 侧窗
  for (const s of [-1, 1]) for (const z of [-7, -22]) k.sideWindow(s, s * (W / 2), 14.4, z, 12.4, 11.6, { frame: v.frame, mat: 'cool', cols: 2 });

  // 屋顶大哑铃雕塑（金色杠铃片 + 深色握杆）
  {
    const y = 54.0, z = zc;
    k.box(2.0, 6.4, 2.0, '#2c4f52', -4.6, 51.0, z, { b: 'metal' });
    k.box(2.0, 6.4, 2.0, '#2c4f52', 4.6, 51.0, z, { b: 'metal' });
    k.cyl(1.0, 1.0, 22, 10, '#e8c16b', 0, y, z, { rz: Math.PI / 2, b: 'metal' });
    for (const s of [-1, 1]) {
      k.cyl(4.3, 4.3, 2.8, 14, '#2c5e62', s * 7.4, y, z, { rz: Math.PI / 2, b: 'metal' });
      k.cyl(5.1, 5.1, 1.8, 14, '#e8c16b', s * 10.2, y, z, { rz: Math.PI / 2, b: 'metal' });
      k.cyl(1.8, 1.8, 1.6, 10, '#f5efe0', s * 12.2, y, z, { rz: Math.PI / 2, b: 'metal' });
    }
    k.sphere(1.3, '#e8c16b', 0, y + 4.9, z, { lo: true, b: 'metal' });
  }

  // 门前场地：室外单杠、瑜伽球、花槽
  {
    const bx = 30, bz = 33.0;
    for (const s of [-1, 1]) k.cyl(0.68, 0.82, 17.4, 8, v.accent, bx + s * 5.6, 8.7, bz, { b: 'metal' });
    k.cyl(0.52, 0.52, 13.4, 8, '#d8dfe2', bx, 17.2, bz, { rz: Math.PI / 2, b: 'metal' });
    for (const s of [-1, 1]) {
      k.cyl(0.28, 0.28, 3.4, 6, '#d8dfe2', bx + s * 2.8, 15.3, bz, { b: 'metal' });
      k.torus(1.65, 0.32, '#e8c16b', bx + s * 2.8, 11.8, bz, { b: 'metal', seg: 18 });
    }
    k.sphere(2.9, '#e46b5a', -31.5, 3.7, 31.0, {});
    k.sphere(2.5, '#f4c04c', -26.0, 3.3, 34.0, {});
    k.sphere(2.2, '#5fae9a', -36.0, 3.0, 34.5, {});
  }
  k.planter(-30.0, 20.0, 7.0, 5.0);
  k.planter(30.0, 20.0, 7.0, 5.0);
  k.tree(-38.5, 26.5, 16, { kind: 'round', col: '#5b9058' });
  k.tree(38.5, 27.0, 16, { kind: 'round', col: '#548955' });
  return name;
}
BUILDERS.gym = buildGym;

// ----------------------------------------------------------------------------
// 十四、锯齿钢构厂房：factory —— 4 联锯齿采光顶 + 砖烟囱 + 卷帘货门 + 货箱管道
// ----------------------------------------------------------------------------
function buildFactory(k, spec, seed) {
  const variant = pickIndex(seed, 3, spec.variant ?? spec.style);
  const brick = ['#9c5646', '#8f4f44', '#a35c47'][variant];
  const steel = ['#5d6c75', '#59656f', '#647078'][variant];
  const wall = ['#b8bdbd', '#b3b9b8', '#bdc2be'][variant];
  const dark = '#3c464c';
  const name = (String(spec.name || '').trim() || ['拾光工坊', '松风制造厂', '青禾加工厂'][variant]).slice(0, 12);
  const W = 94, D = 44, zc = -10, front = 12; // z -32..+12
  const baseY = 0.8, wallTop = 28.0;

  // 厂区硬化地坪 + 厂房主体
  k.box(W + 6, 0.8, 48, '#6d7472', 0, 0.4, -9);
  k.box(W, wallTop - baseY, D, wall, 0, baseY + (wallTop - baseY) / 2, zc);
  k.box(W + 1.2, 9.0, D + 1.2, brick, 0, 4.9, zc, { b: 'trim' });
  k.box(W + 1.6, 1.3, D + 1.6, tintColor(brick, -0.2), 0, 9.6, zc, { b: 'trim' });
  k.box(W + 1.2, 1.4, D + 1.2, '#8c9496', 0, 21.2, zc, { b: 'trim' });
  // 压型钢板竖纹
  for (let x = -42; x <= 42; x += 6) k.box(0.9, 17.0, 0.7, tintColor(wall, -0.12), x, 17.4, front + 0.55, { b: 'trim' });

  // 锯齿屋顶：4 联（竖向玻璃朝前 + 斜屋面）
  const toothW = 22.5, zBack = -30, zFront = 12, rise = 11.5;
  for (const xc of [-33.75, -11.25, 11.25, 33.75]) {
    k.extrude([[zBack, 0], [zFront, 0], [zFront, rise]], toothW - 0.25, steel, xc, wallTop, 0, { ry: -Math.PI / 2, b: 'trim' });
    k.frontWindow(xc, wallTop + rise * 0.54, 12.0, toothW - 4.4, rise - 4.4, {
      frame: dark, frameW: 1.8, mat: 'cool', cols: 3, rows: 1, sill: false,
    });
  }
  k.box(W + 1.0, 1.6, 2.2, dark, 0, wallTop + rise + 0.5, 12.1, { b: 'metal' });
  for (const xx of [-22.5, 0, 22.5]) k.box(1.4, rise + 0.6, 1.8, dark, xx, wallTop + rise / 2 + 0.2, 12.1, { b: 'metal' });
  // 斜屋面采光带（后排小窗）
  for (const xc of [-33.75, -11.25, 11.25, 33.75]) {
    k.box(toothW - 8, 0.8, 5.2, '#6c96a8', xc, wallTop + rise * 0.56, -6.5, { rx: 0.51, b: 'metal' });
  }

  // 正立面：两扇高窗 + 人员门 + 卷帘货门 + 落水管
  k.frontWindow(-33, 17.2, front, 15, 9.0, { frame: dark, frameW: 2.0, mat: 'cool', cols: 2, rows: 1, sill: true });
  k.frontWindow(-13.5, 17.2, front, 15, 9.0, { frame: dark, frameW: 2.0, mat: 'cool', cols: 2, rows: 1, sill: true });
  k.door(4.5, front, 8.4, 15.2, { y0: 0.9, frame: dark, mat: 'warm', glass: false, col: '#6f7c83', double: false });
  k.box(12.4, 1.2, 5.2, dark, 4.5, 17.6, front + 2.5, { b: 'metal' });
  for (const s of [-1, 1]) k.cyl(0.32, 0.32, 5.0, 6, '#8a959a', 4.5 + s * 5.4, 17.0, front + 3.0, { b: 'metal' });
  // 卷帘货门（右侧）+ 装卸台 + 雨棚
  {
    const dx = 29.5, dw = 22, dh = 19.2, dy0 = 3.0;
    k.box(30, 3.0, 10, '#a7a59a', dx, 1.5, 17.2, { b: 'trim' });
    k.box(30.8, 0.8, 10.8, '#8e8c82', dx, 3.2, 17.2, { b: 'trim' });
    k.box(dw + 2.4, dh + 2.4, 2.2, dark, dx, dy0 + dh / 2, front + 0.8, { b: 'trim' });
    k.box(dw, dh, 1.3, '#86939a', dx, dy0 + dh / 2, front + 1.4, { b: 'metal' });
    for (let i = 0; i < 7; i++) k.box(dw - 0.6, 0.55, 0.9, '#6c7a81', dx, dy0 + 1.6 + i * 2.6, front + 2.1, { b: 'metal' });
    for (let i = 0; i < 5; i++) k.box(2.1, 2.2, 0.8, i % 2 ? '#2b2f32' : '#f0c94a', dx - 8 + i * 4, dy0 + 1.1, front + 2.7, { b: 'trim' });
    k.box(26, 1.4, 9.4, dark, dx, 24.0, 17.4, { rx: 0.1, b: 'metal' });
    for (const s of [-1, 1]) k.cyl(0.68, 0.78, 20.8, 8, dark, dx + s * 12.2, 13.4, 21.0, { b: 'metal' });
    // 货台护栏
    for (const s of [-1, 1]) k.box(0.8, 4.0, 9.6, '#7a7e76', dx + s * 14.4, 5.2, 17.2, { b: 'metal' });
    k.box(29.4, 0.9, 0.9, '#7a7e76', dx, 7.2, 21.8, { b: 'metal' });
  }
  // 管道、落水管、配电箱
  k.cyl(0.82, 0.82, 36, 8, '#9aa5a8', -28, 9.0, front + 1.5, { rz: Math.PI / 2, b: 'metal' });
  for (const x of [-46, -10]) k.cyl(0.82, 0.82, 8.0, 8, '#9aa5a8', x, 4.4, front + 1.5, { b: 'metal' });
  for (const x of [-46.4, 46.4]) k.cyl(0.7, 0.7, 25.0, 8, '#7f8b90', x, 13.0, front + 1.4, { b: 'metal' });
  for (const x of [-22, -40]) k.box(3.6, 5.0, 1.8, '#7b878c', x, 13.8, front + 1.2, { b: 'metal' });

  // 厂名招牌（檐口下方）
  facadeSign(k, name, 38, 5.2, 0, 25.3, front + 1.1, 'factory', {
    sub: 'WORKSHOP · EST. 2024', res: 768, frameCol: '#263137', capCol: '#c8a45e',
  });

  // 砖烟囱（右后）+ 奶油色箍带 + 爬梯 + 烟团
  {
    const cx = 37, cz = -24;
    k.cyl(8.2, 9.0, 18, 14, brick, cx, 9, cz);
    k.cyl(6.6, 7.6, 32, 14, tintColor(brick, 0.08), cx, 34, cz);
    k.cyl(5.6, 6.2, 18, 14, tintColor(brick, 0.14), cx, 59, cz);
    for (const [yy, rr] of [[17, 7.9], [34, 7.1], [50, 6.0], [62, 5.7]]) k.cyl(rr, rr, 1.6, 14, '#e2d6c0', cx, yy, cz, { b: 'trim' });
    k.cyl(6.3, 5.9, 2.6, 14, '#d8cbb4', cx, 69.3, cz, { b: 'trim' });
    k.cyl(6.6, 6.2, 1.8, 14, '#6f6a66', cx, 71.5, cz, { b: 'trim' });
    // 爬梯（面向正面的两条竖轨 + 9 级横档）
    for (const s of [-1, 1]) k.box(0.45, 46, 0.45, '#59646a', cx + s * 1.9, 40, cz + 8.6, { b: 'metal' });
    for (let i = 0; i < 9; i++) k.box(4.2, 0.42, 0.42, '#59646a', cx, 21 + i * 5.0, cz + 8.6, { b: 'metal' });
    // 烟团（低模浅灰，向上飘散）
    k.ico(3.4, '#d9d7d0', cx - 0.6, 76.6, cz, { lo: true, sy: 0.86 });
    k.ico(4.2, '#e2e0da', cx + 2.0, 81.2, cz, { lo: true, sy: 0.86 });
    k.ico(4.6, '#d9d7d0', cx - 1.8, 86.0, cz, { lo: true, sy: 0.86 });
    k.ico(3.8, '#e6e4de', cx + 1.2, 90.0, cz, { lo: true, sy: 0.86 });
  }

  // 货箱、托盘、油桶、小树
  {
    const crateCols = ['#c99b68', '#b8895a', '#d0a672'];
    const crates = [
      [-40.5, 33.0, 9.2, 0.0], [-30.2, 33.6, 9.2, 0.12], [-35.2, 32.9, 8.4, -0.15, 9.0],
      [-38.0, 26.5, 8.8, 0.2], [-28.0, 26.2, 8.8, -0.1], [44.2, 27.0, 8.4, 0.05],
    ];
    crates.forEach(([cx, cz, s, ry, liftY], i) => {
      const yb = liftY ?? 0.7;
      k.box(s, s * 0.86, s, crateCols[i % 3], cx, yb + s * 0.43, cz, { ry, b: 'trim' });
      k.box(s + 0.5, 0.7, s + 0.5, '#7c5a36', cx, yb + s * 0.86 - 0.5, cz, { ry, b: 'trim' });
      for (const e of [-1, 1]) k.box(0.85, s * 0.9, s + 0.5, '#7c5a36', cx + e * (s * 0.42), yb + s * 0.44, cz, { ry, b: 'trim' });
    });
    k.box(25, 0.9, 12, '#b58a5b', -35.0, 0.9, 29.5, { b: 'trim' });
    for (let i = 0; i < 3; i++) {
      const bx = -22.5 + i * 6.2, bz = 34.8 + (i % 2) * 1.4;
      k.cyl(2.7, 2.7, 7.2, 12, i % 2 ? '#486c7a' : '#506f6a', bx, 4.0, bz, { b: 'metal' });
      k.cyl(2.86, 2.86, 0.7, 12, '#8a989d', bx, 2.2, bz, { b: 'metal' });
      k.cyl(2.86, 2.86, 0.7, 12, '#8a989d', bx, 5.8, bz, { b: 'metal' });
    }
    k.tree(46.0, 33.5, 15, { kind: 'round', col: '#557f54' });
  }
  return name;
}
BUILDERS.factory = buildFactory;

// ----------------------------------------------------------------------------
// 十五、科创写字楼：office —— 现代玻璃幕墙塔楼 + 架空大堂 + 屋顶天线航标灯
// ----------------------------------------------------------------------------
function buildOffice(k, spec, seed) {
  const variant = pickIndex(seed, 3, spec.variant ?? spec.style);
  const accents = ['#3f8a8f', '#3f6f9a', '#8a6a3f'];
  const accent = accents[variant];
  const dark = '#2f4658';
  const name = (String(spec.name || '').trim() || ['拾光科创楼', '云帆科技中心', '未来数字港'][variant]).slice(0, 12);
  const TW = 50, TD = 36, tz = -10, tfront = 8; // 塔楼 z -28..+8
  const PW = 68, PD = 42, pz = -9, pfront = 12; // 裙楼 z -30..+12
  const top = 90;

  // 裙楼 + 大堂玻璃
  k.box(PW + 2, 1.0, PD + 2, '#b9c2c8', 0, 0.5, pz);
  k.box(PW, 12.2, PD, '#dce6ea', 0, 0.8 + 6.1, pz);
  k.box(PW + 1.2, 4.6, PD + 1.2, '#40566a', 0, 2.4, pz, { b: 'trim' });
  for (const s of [-1, 1]) k.frontWindow(s * 21, 8.3, pfront, 21, 8.4, { frame: dark, frameW: 2.2, mat: 'cool', cols: 3, rows: 1, sill: true });
  k.door(0, pfront, 12, 8.8, { y0: 0.9, frame: dark, mat: 'cool', handle: '#e8c16b' });
  k.box(10, 0.4, 4.6, '#7a4a3e', 0, 1.25, pfront + 4.4, { b: 'trim' });
  // 裙楼檐口压顶
  k.box(PW + 2.4, 1.6, PD + 2.4, '#eef3f5', 0, 13.7, pz, { b: 'trim' });
  k.box(PW + 3.2, 0.7, PD + 3.2, accent, 0, 14.4, pz, { b: 'metal' });

  // 入口雨棚 + 立柱
  k.box(36, 1.8, 11.2, dark, 0, 13.2, 17.6, { b: 'trim' });
  k.box(36.8, 0.6, 1.2, '#e8c16b', 0, 14.1, 23.2, { b: 'metal' });
  for (const s of [-1, 1]) k.box(1.4, 11.4, 1.4, dark, s * 16.0, 7.0, 22.4, { b: 'metal' });
  k.box(10, 0.45, 11, '#c7c2b4', 0, 0.62, 18.0, { b: 'trim' });
  k.stairs(0, pfront + 0.1, 16, 0.8, { steps: 1, depth: 3.0, col: '#c7c2b4' });

  // 塔楼玻璃幕墙：4 道通高玻璃 + 每层金属横梁 + 竖梃
  k.box(TW, top - 13, TD, '#c9d8e0', 0, 13 + (top - 13) / 2, tz);
  for (const x of [-18.2, -6.1, 6.1, 18.2]) {
    k.winBox(10.6, 70.6, 1.2, 'cool', x, 13 + 4.0 + 70.6 / 2, tfront + 0.7);
  }
  const floorH = 7.7;
  for (let f = 1; f <= 9; f++) {
    const y = 13 + f * floorH;
    k.box(TW + 1.2, 1.5, 1.8, '#e8eef0', 0, y, tfront + 1.2, { b: 'metal' });
    for (const s of [-1, 1]) k.box(1.8, 1.5, TD + 2.2, '#e8eef0', s * (TW / 2 + 0.7), y, tz, { b: 'metal' });
  }
  for (const x of [-24.0, -12.2, 0, 12.2, 24.0]) {
    k.box(1.3, 70.6, 1.9, '#eef3f5', x, 13 + 4.0 + 70.6 / 2, tfront + 1.3, { b: 'metal' });
  }
  for (const s of [-1, 1]) {
    k.box(2.6, 76.8, 3.0, dark, s * 25.2, 13 + 38.4, tfront + 0.6, { b: 'trim' });
    k.box(1.2, 70.0, 2.0, accent, s * 23.2, 48.4, tfront + 1.6, { b: 'metal' });
    // 侧立面玻璃带
    k.winBox(1.2, 70.6, 9.4, 'cool', s * (TW / 2 + 0.65), 48.3, -4);
    k.winBox(1.2, 70.6, 9.4, 'cool', s * (TW / 2 + 0.65), 48.3, -16.5);
    for (const z of [-22.0, -10.4, 1.4]) k.box(1.9, 70.6, 1.3, '#eef3f5', s * (TW / 2 + 1.2), 48.3, z, { b: 'metal' });
  }

  // 顶部冠部 + 设备间 + 航空障碍灯
  k.box(TW + 4.4, 3.8, TD + 4.4, dark, 0, top + 1.9, tz, { b: 'trim' });
  k.box(TW + 5.2, 0.8, TD + 5.2, accent, 0, top + 4.1, tz, { b: 'metal' });
  k.box(26, 5.0, 17, '#c9d8e0', 0, top + 3.8 + 2.5, -12);
  k.box(28, 1.3, 19, dark, 0, top + 9.4, -12, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.cyl(0.45, 0.65, 8.0, 6, '#d8e0e4', s * 8.0, top + 9.8 + 4.0, -12, { b: 'metal' });
    k.neonSphere(1.1, 0xff4a4a, s * 8.0, top + 18.3, -12, { lo: true });
  }
  k.cyl(0.35, 0.5, 4.0, 6, '#d8e0e4', 0, top + 11.6, -12, { b: 'metal' });

  // 屋顶绿化 + 裙楼屋顶花园
  k.planter(29.5, -10, 6.0, 20.0, { y: 13.6 });
  k.planter(-29.5, -10, 6.0, 20.0, { y: 13.6 });
  k.planter(27.5, 5.5, 7.0, 5.0, { y: 13.6 });
  k.planter(-27.5, 5.5, 7.0, 5.0, { y: 13.6 });

  // 主招牌（裙楼屋顶前缘立牌）
  facadeSign(k, name, 34, 4.8, 0, 17.4, 12.9, 'modern', {
    sub: 'TECH · INNOVATION CENTER', res: 768, frameCol: '#132433', capCol: '#72c8da',
  });

  // 前广场：花坛、树、草坪
  k.planter(-27.5, 27.6, 10.5, 4.8);
  k.planter(27.5, 27.6, 10.5, 4.8);
  k.tree(-35.5, 29.5, 17, { kind: 'round', col: '#5b9058' });
  k.tree(35.5, 29.5, 17, { kind: 'round', col: '#548955' });
  k.box(40, 0.35, 8.0, '#6f9a64', 0, 0.9, 30.5, { b: 'trim' });
  for (let i = 0; i < 6; i++) k.sphere(0.8, FLOWER_COLORS[i % FLOWER_COLORS.length], -15 + i * 6, 1.35, 31.4 + (i % 2 ? 1.4 : -0.8), { lo: true });
  // 入口侧花钵
  for (const s of [-1, 1]) {
    k.cyl(3.0, 2.2, 4.6, 12, '#cfd6da', s * 17.8, 2.3, 26.2, { b: 'trim' });
    k.ico(3.6, '#4f7d49', s * 17.8, 7.8, 26.2, { lo: true });
    k.ico(2.4, '#5f9354', s * 17.8 + 0.8, 9.0, 26.2, { lo: true });
  }
  return name;
}
BUILDERS.office = buildOffice;

// ----------------------------------------------------------------------------
// 十六、镇政务厅：civic —— 大台阶 + 八柱罗马柱廊 + 三角山花 + 钟面 + 铜绿穹顶 + 国旗
// ----------------------------------------------------------------------------
function buildCivic(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '镇政务厅').slice(0, 12);
  const stone = '#efe4cc', stoneLight = '#f7f0df', stoneDark = '#d6c7aa', gold = '#e2b65c', goldDark = '#b88c3e';
  const domeCol = '#5b8f84';
  const front = 8, hallZ = -11;

  // 台基（z -32..+24）+ 压顶石线
  k.box(112, 8, 55, stoneDark, 0, 4, -3.5);
  k.box(113.4, 1.2, 56.4, stone, 0, 8.1, -3.5, { b: 'trim' });
  k.box(104, 1.0, 2.0, stoneLight, 0, 8.4, 23.0, { b: 'trim' });

  // 九级大台阶（带垂带石 + 金球）+ 红毯
  k.stairs(0, 24.0, 62, 8, { steps: 5, depth: 12, col: '#d8ccb6', cheeks: true, cheekW: 4.4, cheekCol: '#d0c2a7', ballCol: gold });
  for (let i = 0; i < 5; i++) {
    const top = (8 * (i + 1)) / 5;
    k.box(12, 0.32, 2.26, '#a6352e', 0, top + 0.16, 24.0 + (4 - i + 0.5) * (12 / 5), { b: 'trim' });
  }
  k.box(12, 0.32, 14.0, '#a6352e', 0, 8.16, 17.2, { b: 'trim' });

  // 主楼（96 × 38 × 52）+ 石带 + 角墙垛
  k.box(96, 52, 38, stone, 0, 8 + 26, hallZ);
  k.box(97.4, 1.4, 39.4, stoneDark, 0, 59.2, hallZ, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(3.2, 52, 2.2, stoneLight, s * 46.4, 34, front + 0.7, { b: 'trim' });
    k.box(3.2, 52, 2.2, stoneLight, s * 46.4, 34, hallZ - 19.6, { b: 'trim' });
  }
  // 两侧高窗
  for (const s of [-1, 1]) for (const z of [-23, -11, 0]) k.sideWindow(s, s * 48, 32, z, 9.4, 18.0, { frame: stoneLight, frameW: 2.0, mat: 'warm', cols: 2, rows: 3 });

  // 正立面：拱形高窗 × 6 + 中央大门 + 门上亮子
  for (const wx of [-38.5, -26, -15, 15, 26, 38.5]) {
    k.frontWindow(wx, 30, front, 7.6, 21, { frame: stoneLight, frameW: 1.8, mat: 'warm', arch: true, cols: 2, rows: 3, sill: true });
  }
  k.door(0, front, 11.4, 25.0, { y0: 8, frame: stoneLight, mat: 'warm', rows: 3, handle: gold });
  k.winBox(10.0, 5.0, 1.2, 'warm', 0, 38.6, 8.7);
  k.box(12.6, 1.3, 2.4, gold, 0, 41.2, 8.9, { b: 'metal' });
  for (const s of [-1, 1]) k.box(1.6, 22.0, 2.0, stoneLight, s * 6.8, 24.0, 8.9, { b: 'trim' });

  // 八柱罗马柱廊（z = +20）
  for (const cx of [-44, -32, -20, -10, 10, 20, 32, 44]) {
    k.column(cx, 8, 20, 38, 3.0, stoneLight, { capCol: stone, baseCol: stoneDark, gold, b: 'matte' });
  }
  // 檐部（46..51.2）+ 金线
  k.box(106, 5.2, 13, stoneLight, 0, 48.6, 20, { b: 'trim' });
  k.box(106.8, 1.0, 13.6, gold, 0, 46.3, 20, { b: 'metal' });
  k.box(106.8, 1.0, 13.6, gold, 0, 50.7, 20, { b: 'metal' });
  for (const bx of [-40, -28, -14, 0, 14, 28, 40]) k.box(4.4, 3.2, 1.2, stoneDark, bx, 48.6, 26.8, { b: 'trim' });

  // 三角山花（51.2..66.2）+ 斜檐 + 时钟
  k.extrude([[-52, 0], [52, 0], [0, 15]], 12, stoneLight, 0, 51.2, 20, { b: 'trim' });
  {
    const len = Math.hypot(52, 15), ang = Math.atan2(15, 52);
    k.box(len + 1.6, 1.7, 12.8, stoneDark, -26, 51.2 + 7.5 + 0.85, 20, { rz: ang, b: 'trim' });
    k.box(len + 1.6, 1.7, 12.8, stoneDark, 26, 51.2 + 7.5 + 0.85, 20, { rz: -ang, b: 'trim' });
    k.box(107, 1.8, 13.6, stone, 0, 51.3, 20, { b: 'trim' });
  }
  k.clock(0, 59.2, 26.9, 12.2);

  // 山花前的国徽金盘（星形浮雕）
  k.cyl(3.2, 3.2, 1.0, 18, gold, -20.5, 57.8, 26.7, { rx: Math.PI / 2, b: 'metal' });
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    k.box(1.3, 3.2, 0.7, gold, -20.5 + Math.cos(a) * 1.9, 57.8 + Math.sin(a) * 1.9, 27.4, { rz: a + Math.PI / 2, b: 'metal' });
  }
  k.cyl(3.2, 3.2, 1.0, 18, gold, 20.5, 57.8, 26.7, { rx: Math.PI / 2, b: 'metal' });
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    k.box(1.3, 3.2, 0.7, gold, 20.5 + Math.cos(a) * 1.9, 57.8 + Math.sin(a) * 1.9, 27.4, { rz: a + Math.PI / 2, b: 'metal' });
  }

  // 铜绿穹顶（鼓座 + 半圆穹顶 + 金肋环 + 采光亭 + 金顶尖）
  k.cyl(17.2, 17.8, 12, 20, stone, 0, 66, hallZ);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    k.box(2.4, 10.8, 2.4, stoneLight, Math.cos(a) * 17.4, 66, hallZ + Math.sin(a) * 17.4, { ry: -a, b: 'trim' });
  }
  k.torus(18.0, 0.7, gold, 0, 60.6, hallZ, { rx: Math.PI / 2, seg: 34 });
  k.torus(18.0, 0.7, gold, 0, 71.8, hallZ, { rx: Math.PI / 2, seg: 34 });
  k._emit('solid', 'trim', new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), domeCol, 0, 72, hallZ, { sx: 17.4, sy: 20.5, sz: 17.4 });
  k.cyl(4.6, 5.0, 5.6, 12, stone, 0, 95.6, hallZ);
  k.cone(5.8, 5.2, 12, domeCol, 0, 101.0, hallZ);
  k.sphere(1.9, gold, 0, 105.4, hallZ, { b: 'metal' });
  k.cyl(0.5, 0.5, 4.2, 6, gold, 0, 109.0, hallZ, { b: 'metal' });
  k.sphere(0.85, gold, 0, 111.4, hallZ, { b: 'metal' });

  // 檐下四盏暖金吊灯（夜间常亮）
  for (const lx of [-34, -22, 22, 34]) {
    k.cyl(0.32, 0.32, 3.4, 6, goldDark, lx, 44.4, 21.5, { b: 'metal' });
    k.neonSphere(1.25, 0xffc857, lx, 42.2, 21.5, { lo: true });
  }

  // 檐部主招牌
  facadeSign(k, name, 44, 6.6, 0, 48.6, 27.0, 'gov', {
    sub: 'LUMINA TOWN CIVIC HALL', res: 768, frameCol: '#2a2620', capCol: gold,
  });

  // 前广场：红毯尽头 + 两根国旗旗杆 + 球灯柱 + 柏树花钵
  k.box(112, 0.5, 5.0, '#d8ccb6', 0, 0.25, 38.0, { b: 'trim' });
  for (const s of [-1, 1]) {
    const fx = s * 43, fz = 37.8;
    k.cyl(2.4, 2.8, 1.8, 10, stoneDark, fx, 0.9, fz, { b: 'trim' });
    k.cyl(0.55, 0.72, 46, 8, '#efe9db', fx, 24.8, fz, { b: 'metal' });
    k.sphere(1.3, gold, fx, 48.6, fz, { b: 'metal' });
    k.flag(fx + s * 7.0, 42.0, fz, 13.0, 8.8);
    // 球灯柱
    k.box(3.0, 1.8, 3.0, stoneDark, s * 52.0, 0.9, 37.6, { b: 'trim' });
    k.cyl(0.5, 0.62, 9.0, 8, '#3c3632', s * 52.0, 6.1, 37.6, { b: 'metal' });
    k.neonSphere(1.7, 0xffc857, s * 52.0, 11.0, 37.6, { lo: true });
    // 柏树花钵
    k.cyl(3.2, 2.4, 4.6, 12, '#d8ccb6', s * 37.5, 2.3, 32.6, { b: 'trim' });
    k.tree(s * 37.5, 32.6, 15, { kind: 'cypress', col: '#3d6b52', y: 4.2 });
  }
  // 台阶两侧大花坛
  for (const s of [-1, 1]) k.planter(s * 44.5, 29.5, 8.0, 5.4);
  return name;
}
BUILDERS.civic = buildCivic;

// ----------------------------------------------------------------------------
// 十七、法院：court —— 柱廊 + 山花 + 屋顶金色天平徽标 + 小穹顶
// ----------------------------------------------------------------------------
function buildCourt(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光市人民法院').slice(0, 12);
  const stone = '#e9e2d2', stoneLight = '#f5f0e4', stoneDark = '#cfc6b4', gold = '#d8b15a', goldDark = '#ae8838';
  const front = 6, hallZ = -11;

  // 台基 + 台阶（带垂带石）+ 红毯
  k.box(100, 6, 50, stoneDark, 0, 3, -4);
  k.box(101.2, 1.0, 51.2, stone, 0, 6.1, -4, { b: 'trim' });
  k.stairs(0, 21, 42, 6, { steps: 3, depth: 11, col: '#d4c9b3', cheeks: true, cheekW: 3.8, cheekCol: '#c9bca3', ballCol: gold });
  for (let i = 0; i < 3; i++) {
    const top = (6 * (i + 1)) / 3;
    k.box(9, 0.3, 3.4, '#7a2e28', 0, top + 0.15, 21 + (2 - i + 0.5) * (11 / 3), { b: 'trim' });
  }
  k.box(9, 0.3, 13.0, '#7a2e28', 0, 6.15, 14.6, { b: 'trim' });

  // 主楼（88 × 34 × 46，y 6..52）
  k.box(88, 46, 34, stone, 0, 6 + 23, hallZ);
  k.box(89.2, 1.4, 35.2, stoneDark, 0, 51.0, hallZ, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(3.0, 46, 2.0, stoneLight, s * 42.6, 29, front + 0.6, { b: 'trim' });
    k.box(3.0, 46, 2.0, stoneLight, s * 42.6, 29, hallZ - 17.6, { b: 'trim' });
  }
  for (const s of [-1, 1]) for (const z of [-21, -10, 1]) k.sideWindow(s, s * 44, 28, z, 8.4, 16.0, { frame: stoneLight, frameW: 1.8, mat: 'warm', cols: 2, rows: 3 });

  // 正立面：拱窗 × 4 + 中央门
  for (const wx of [-28.8, -14.4, 14.4, 28.8]) {
    k.frontWindow(wx, 28.5, front, 8.0, 18.4, { frame: stoneLight, frameW: 1.8, mat: 'warm', arch: true, cols: 2, rows: 3, sill: true });
  }
  k.door(0, front, 11.6, 23.4, { y0: 6, frame: stoneLight, mat: 'warm', rows: 3, handle: gold });
  k.winBox(10.2, 4.2, 1.2, 'warm', 0, 34.0, 6.7);
  k.box(12.8, 1.2, 2.4, gold, 0, 36.6, 6.9, { b: 'metal' });

  // 六柱柱廊
  for (const cx of [-36, -21.6, -7.2, 7.2, 21.6, 36]) k.column(cx, 6, 18, 36, 2.9, stoneLight, { capCol: stone, baseCol: stoneDark, gold });
  // 檐部 + 金线 + 主招牌
  k.box(92, 5.2, 12, stoneLight, 0, 44.6, 18, { b: 'trim' });
  k.box(92.8, 1.0, 12.6, gold, 0, 42.3, 18, { b: 'metal' });
  k.box(92.8, 1.0, 12.6, gold, 0, 46.8, 18, { b: 'metal' });
  facadeSign(k, name, 38, 5.8, 0, 44.6, 24.9, 'court', {
    sub: "PEOPLE'S COURT · 公平公正", res: 768, frameCol: '#161d26', capCol: gold,
  });
  // 山花 + 斜檐
  k.extrude([[-46, 0], [46, 0], [0, 12]], 11, stoneLight, 0, 47.2, 18, { b: 'trim' });
  {
    const len = Math.hypot(46, 12), ang = Math.atan2(12, 46);
    k.box(len + 1.4, 1.6, 11.8, stoneDark, -23, 47.2 + 6.0 + 0.8, 18, { rz: ang, b: 'trim' });
    k.box(len + 1.4, 1.6, 11.8, stoneDark, 23, 47.2 + 6.0 + 0.8, 18, { rz: -ang, b: 'trim' });
    k.box(94, 1.6, 12.6, stone, 0, 47.3, 18, { b: 'trim' });
  }

  // 屋顶金色天平徽标（独立雕塑）
  {
    const ex = 0, ez = 15.6, baseY = 59.2;
    k.box(18, 3.6, 10, stoneDark, ex, baseY + 1.8, ez, { b: 'trim' });
    k.box(20, 1.0, 11.4, gold, ex, baseY + 0.6, ez, { b: 'metal' });
    k.cyl(1.35, 1.7, 3.2, 10, goldDark, ex, baseY + 5.0, ez, { b: 'metal' });
    k.cyl(1.0, 1.25, 22.0, 10, gold, ex, baseY + 17.0, ez, { b: 'metal' });
    k.sphere(2.1, gold, ex, baseY + 28.4, ez, { b: 'metal' });
    k.cyl(0.55, 0.55, 3.6, 6, gold, ex, baseY + 31.4, ez, { b: 'metal' });
    k.sphere(0.9, gold, ex, baseY + 33.4, ez, { b: 'metal' });
    // 横梁
    k.box(26, 1.5, 1.7, gold, ex, baseY + 25.0, ez, { b: 'metal' });
    for (const s of [-1, 1]) {
      k.sphere(1.7, gold, ex + s * 12.6, baseY + 25.0, ez, { b: 'metal' });
      // 吊链（细杆）+ 秤盘（浅锥碗 + 金环）
      k.cyl(0.36, 0.36, 8.2, 6, goldDark, ex + s * 10.7, baseY + 20.9, ez, { b: 'metal' });
      k.cyl(5.6, 2.3, 2.6, 14, gold, ex + s * 10.7, baseY + 15.7, ez, { b: 'metal' });
      k.torus(5.4, 0.36, gold, ex + s * 10.7, baseY + 17.0, ez, { rx: Math.PI / 2, b: 'metal', seg: 22 });
      k.sphere(0.9, goldDark, ex + s * 10.7, baseY + 17.0, ez, { lo: true, b: 'metal' });
    }
  }

  // 主楼后的低穹顶（增加层次）
  k.box(92, 2.4, 38, stoneDark, 0, 53.2, hallZ, { b: 'trim' });
  k.cyl(9.0, 9.4, 6.2, 16, stone, 0, 57.5, hallZ);
  k._emit('solid', 'trim', new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), '#4f7d78', 0, 60.6, hallZ, { sx: 9.3, sy: 10.2, sz: 9.3 });
  k.sphere(1.35, gold, 0, 71.9, hallZ, { b: 'metal' });
  k.cyl(0.45, 0.45, 3.8, 6, gold, 0, 74.6, hallZ, { b: 'metal' });
  k.sphere(0.75, gold, 0, 76.7, hallZ, { b: 'metal' });

  // 台阶两侧灯柱 + 柏树 + 花坛
  for (const s of [-1, 1]) {
    k.box(3.4, 9.0, 3.4, stoneDark, s * 24.2, 4.5, 32.6, { b: 'trim' });
    k.box(4.4, 1.0, 4.4, stone, s * 24.2, 9.4, 32.6, { b: 'trim' });
    k.cyl(0.42, 0.55, 5.2, 8, '#3c3632', s * 24.2, 12.2, 32.6, { b: 'metal' });
    k.neonSphere(1.65, 0xffc857, s * 24.2, 15.7, 32.6, { lo: true });
    k.sphere(0.7, goldDark, s * 24.2, 17.6, 32.6, { lo: true, b: 'metal' });
    k.cyl(3.0, 2.2, 4.4, 12, '#cfc6b4', s * 36.0, 2.2, 29.5, { b: 'trim' });
    k.tree(s * 36.0, 29.5, 16, { kind: 'cypress', col: '#3d6b52', y: 4.2 });
    k.planter(s * 43.0, 27.0, 8.0, 5.4);
  }
  k.box(100, 0.5, 6.0, '#d4c9b3', 0, 0.25, 35.6, { b: 'trim' });
  return name;
}
BUILDERS.court = buildCourt;

// ----------------------------------------------------------------------------
// 十八、图书馆：library —— 柱廊 + 通高大玻璃 + 彩色书脊列 + 屋顶巨幅打开的书
// ----------------------------------------------------------------------------
function buildLibrary(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光图书馆').slice(0, 12);
  const stone = '#eadfc9', stoneLight = '#f5eedf', stoneDark = '#d3c5ab', wood = '#6e4c31', gold = '#d8b15a';
  const front = 8, hallZ = -9;

  // 台基 + 台阶 + 红毯
  k.box(88, 4, 56, stoneDark, 0, 2, -3);
  k.box(89.2, 0.9, 57.2, stone, 0, 4.05, -3, { b: 'trim' });
  k.stairs(0, 25, 48, 4, { steps: 3, depth: 9, col: '#d5c9b3', cheeks: true, cheekW: 3.6, cheekCol: '#c9bca2', ballCol: gold });
  for (let i = 0; i < 3; i++) {
    const top = (4 * (i + 1)) / 3;
    k.box(9, 0.28, 2.7, '#7c2f28', 0, top + 0.14, 25 + (2 - i + 0.5) * 3, { b: 'trim' });
  }
  k.box(9, 0.28, 9.0, '#7c2f28', 0, 4.15, 19.6, { b: 'trim' });

  // 主楼（76 × 34 × 50，y 4..54）
  k.box(76, 50, 34, stone, 0, 4 + 25, hallZ);
  k.box(77.2, 1.4, 35.2, stoneDark, 0, 52.8, hallZ, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(2.8, 50, 1.8, stoneLight, s * 36.8, 29, front + 0.6, { b: 'trim' });
    k.box(2.8, 50, 1.8, stoneLight, s * 36.8, 29, hallZ - 17.6, { b: 'trim' });
  }
  for (const s of [-1, 1]) for (const z of [-20, -9, 1]) k.sideWindow(s, s * 38, 24, z, 8.2, 17.5, { frame: stoneLight, frameW: 1.8, mat: 'warm', cols: 2, rows: 3 });

  // 一层大玻璃（暖光）+ 拱形顶 + 木门
  for (const s of [-1, 1]) {
    k.frontWindow(s * 24, 21.5, front, 21.5, 19.5, { frame: wood, frameW: 2.8, mat: 'warm', cols: 3, rows: 3, sill: true, arch: true });
  }
  k.door(0, front, 12.0, 20.6, { y0: 4, frame: wood, mat: 'warm', rows: 3, handle: gold });
  k.winBox(10.6, 4.4, 1.2, 'warm', 0, 29.2, 8.7);
  k.box(13.0, 1.2, 2.4, wood, 0, 31.8, 8.9, { b: 'trim' });

  // 六柱柱廊（z=+19）
  for (const cx of [-33, -20, -7, 7, 20, 33]) k.column(cx, 4, 19, 34, 2.7, stoneLight, { capCol: stone, baseCol: stoneDark, gold });
  // 檐部 + 金线
  k.box(84, 4.6, 12, stoneLight, 0, 40.3, 19, { b: 'trim' });
  k.box(84.8, 0.9, 12.6, gold, 0, 38.2, 19, { b: 'metal' });
  k.box(84.8, 0.9, 12.6, gold, 0, 42.4, 19, { b: 'metal' });

  // 二层玻璃带（5 扇）
  for (let i = 0; i < 5; i++) {
    const wx = -28 + i * 14;
    k.frontWindow(wx, 49.0, front, 10.6, 7.0, { frame: wood, frameW: 1.8, mat: i % 2 ? 'cool' : 'warm', cols: 2, rows: 1, sill: true });
  }

  // 檐部主招牌
  facadeSign(k, name, 42, 6.2, 0, 40.3, 25.7, 'library', {
    sub: 'LIBRARY · READING ROOM', res: 768, frameCol: '#332415', capCol: gold,
  });

  // 檐口 + 屋顶平台
  k.box(84, 3.0, 40, stoneDark, 0, 55.5, hallZ, { b: 'trim' });
  k.box(85.0, 0.8, 41.0, gold, 0, 57.1, hallZ, { b: 'metal' });
  k.box(80, 1.2, 36, '#6e6252', 0, 58.0, hallZ, { b: 'trim' });

  // 屋顶彩色“书脊”装饰列 + 书架底座
  {
    const spineCols = ['#b6463b', '#3f8a8a', '#e0a33c', '#40688f', '#6a8f4d', '#8a5ba0', '#d66a48', '#e8d5a8'];
    k.box(64, 1.4, 3.8, '#5b4630', 0, 58.8, 7.2, { b: 'trim' });
    for (let i = 0; i < 17; i++) {
      const sx = -28 + i * 3.5;
      const h = 4.0 + ((i * 5 + seed) % 4) * 0.95;
      const col = spineCols[(i + seed) % spineCols.length];
      k.box(2.6, h, 2.8, col, sx, 59.5 + h / 2, 7.2, { b: 'trim' });
      k.box(1.6, 1.1, 0.5, '#f8f0dc', sx, 59.5 + h * 0.66, 8.72, { b: 'trim' });
      k.box(2.7, 0.35, 2.9, tintColor(col, -0.25), sx, 59.5 + h, 7.2, { b: 'trim' });
    }
    k.box(1.4, 9.6, 4.0, '#5b4630', -31.4, 64.4, 7.2, { b: 'trim' });
    k.box(1.4, 9.6, 4.0, '#5b4630', 31.4, 64.4, 7.2, { b: 'trim' });
  }

  // 屋顶巨幅打开的书（书封 + 两页 + 书脊 + 页线）
  {
    const by = 68.4, bz = -8;
    k.box(24, 4.0, 16, stoneDark, 0, 60.5, bz, { b: 'trim' });
    k.box(25.4, 0.9, 17.4, gold, 0, 62.8, bz, { b: 'metal' });
    for (const s of [-1, 1]) {
      k.box(19.6, 1.1, 14.6, '#3f6b6a', s * 9.3, by - 0.8, bz, { rz: s * 0.24, b: 'trim' });
      k.box(18.4, 1.5, 13.6, '#f8f1df', s * 9.2, by + 0.2, bz, { rz: s * 0.24, b: 'trim' });
      for (let i = 0; i < 3; i++) {
        k.box(14.2, 0.28, 0.6, '#c9bda4', s * 9.4, by + 0.2 + (i - 1) * 2.0, bz + 6.95, { rz: s * 0.24, b: 'trim' });
      }
      k.box(2.0, 1.2, 15.0, '#c9a45c', s * 18.0, by - 2.9, bz, { rz: s * 0.24, b: 'metal' });
    }
    k.cyl(1.5, 1.5, 15.4, 10, '#f8f1df', 0, by - 1.3, bz, { rx: Math.PI / 2, b: 'trim' });
    k.cyl(2.0, 2.0, 15.8, 10, gold, 0, by - 2.6, bz, { rx: Math.PI / 2, b: 'metal' });
  }

  // 门廊暖灯 × 2 + 灯柱
  for (const s of [-1, 1]) {
    k.cyl(0.32, 0.32, 3.0, 6, '#3c3632', s * 12.5, 37.4, 18.0, { b: 'metal' });
    k.neonSphere(1.15, 0xffc857, s * 12.5, 35.5, 18.0, { lo: true });
    k.box(3.2, 8.4, 3.2, stoneDark, s * 27.6, 4.2, 32.0, { b: 'trim' });
    k.box(4.2, 1.0, 4.2, stone, s * 27.6, 8.8, 32.0, { b: 'trim' });
    k.cyl(0.42, 0.55, 5.0, 8, '#3c3632', s * 27.6, 11.6, 32.0, { b: 'metal' });
    k.neonSphere(1.65, 0xffc857, s * 27.6, 15.0, 32.0, { lo: true });
    k.sphere(0.7, gold, s * 27.6, 16.9, 32.0, { lo: true, b: 'metal' });
    k.cyl(3.2, 2.4, 4.8, 12, '#d3c5ab', s * 37.0, 2.4, 29.5, { b: 'trim' });
    k.tree(s * 37.0, 29.5, 16, { kind: 'cypress', col: '#3d6b52', y: 4.4 });
  }
  // 门前读书长椅 × 2
  for (const s of [-1, 1]) {
    k.box(12, 1.4, 4.2, '#8a5a3c', s * 18.5, 3.8, 31.0, { b: 'trim' });
    k.box(12, 0.9, 1.0, '#6e4c31', s * 18.5, 6.3, 33.0, { b: 'trim' });
    for (const ux of [-4.6, 4.6]) k.box(1.2, 4.0, 3.6, '#5b3d29', s * 18.5 + ux, 1.9, 31.0, { b: 'metal' });
  }
  k.box(88, 0.5, 5.4, '#d5c9b3', 0, 0.25, 35.6, { b: 'trim' });
  return name;
}
BUILDERS.library = buildLibrary;

// ----------------------------------------------------------------------------
// 十九、拾光银行：bank —— 柱廊 + 金币浮雕山花 + 金库圆门 + 金元宝雕塑
// ----------------------------------------------------------------------------
function buildBank(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光银行').slice(0, 12);
  const stone = '#efe6d2', stoneLight = '#f8f2e4', stoneDark = '#d4c7ad', gold = '#e0b856', goldDark = '#b48a36', steel = '#566b75';
  const front = 8, hallZ = -9;

  // 台基 + 台阶 + 红毯
  k.box(88, 4, 54, stoneDark, 0, 2, -3);
  k.box(89.2, 0.9, 55.2, stone, 0, 4.05, -3, { b: 'trim' });
  k.stairs(0, 24, 42, 4, { steps: 3, depth: 10, col: '#d4c8b1', cheeks: true, cheekW: 3.6, cheekCol: '#c9bca2', ballCol: gold });
  for (let i = 0; i < 3; i++) {
    const top = (4 * (i + 1)) / 3;
    k.box(9.4, 0.28, 3.0, '#8a2f28', 0, top + 0.14, 24 + (2 - i + 0.5) * (10 / 3), { b: 'trim' });
  }
  k.box(9.4, 0.28, 12.6, '#8a2f28', 0, 4.15, 17.8, { b: 'trim' });

  // 主楼（78 × 34 × 40，y 4..44）
  k.box(78, 40, 34, stone, 0, 4 + 20, hallZ);
  k.box(79.2, 1.4, 35.2, stoneDark, 0, 42.8, hallZ, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.box(2.8, 40, 1.8, stoneLight, s * 37.8, 24, front + 0.6, { b: 'trim' });
    k.box(2.8, 40, 1.8, stoneLight, s * 37.8, 24, hallZ - 17.6, { b: 'trim' });
  }
  for (const s of [-1, 1]) for (const z of [-19, -8, 2]) k.sideWindow(s, s * 39, 23, z, 8.2, 15.2, { frame: stoneLight, frameW: 1.8, mat: 'warm', cols: 2, rows: 3 });

  // 正立面：拱窗 × 4 + 金库圆门
  for (const wx of [-29.0, -16.8, 16.8, 29.0]) {
    k.frontWindow(wx, 27.0, front, 7.6, 17.2, { frame: stoneLight, frameW: 1.8, mat: 'warm', arch: true, cols: 2, rows: 3, sill: true });
  }
  {
    // 金库门：钢盘 + 金环 + 辐条转轮 + 8 颗铆钉 + 中心轴
    const dy = 21.0;
    k.cyl(9.0, 9.0, 2.0, 24, steel, 0, dy, 8.8, { rx: Math.PI / 2, b: 'metal' });
    k.torus(9.5, 1.0, gold, 0, dy, 9.6, { seg: 30 });
    k.torus(6.5, 0.5, goldDark, 0, dy, 10.0, { seg: 26 });
    k.torus(3.1, 0.62, gold, 0, dy, 11.6, { seg: 22 });
    for (let i = 0; i < 3; i++) k.box(9.0, 1.0, 1.3, gold, 0, dy, 11.4, { rz: (i * Math.PI) / 3, b: 'metal' });
    k.cyl(1.4, 1.4, 2.4, 10, gold, 0, dy, 11.8, { rx: Math.PI / 2, b: 'metal' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      k.sphere(0.85, gold, Math.cos(a) * 8.0, dy + Math.sin(a) * 8.0, 10.3, { lo: true, b: 'metal' });
    }
    k.box(3.8, 1.0, 1.6, goldDark, 0, dy - 10.7, 9.9, { b: 'metal' });
  }

  // 六柱柱廊
  for (const cx of [-34, -22, -11, 11, 22, 34]) k.column(cx, 4, 19, 32, 2.7, stoneLight, { capCol: stone, baseCol: stoneDark, gold });
  // 檐部 + 金线
  k.box(86, 5.0, 12, stoneLight, 0, 38.5, 19, { b: 'trim' });
  k.box(86.8, 0.95, 12.6, gold, 0, 36.35, 19, { b: 'metal' });
  k.box(86.8, 0.95, 12.6, gold, 0, 40.65, 19, { b: 'metal' });

  // 山花 + 金币浮雕（金币 + 金环 + ¥ 符号）
  k.extrude([[-44, 0], [44, 0], [0, 13]], 11, stoneLight, 0, 41, 19, { b: 'trim' });
  {
    const len = Math.hypot(44, 13), ang = Math.atan2(13, 44);
    k.box(len + 1.4, 1.6, 11.8, stoneDark, -22, 41 + 6.5 + 0.8, 19, { rz: ang, b: 'trim' });
    k.box(len + 1.4, 1.6, 11.8, stoneDark, 22, 41 + 6.5 + 0.8, 19, { rz: -ang, b: 'trim' });
    k.box(90, 1.6, 12.6, stone, 0, 41.2, 19, { b: 'trim' });
  }
  {
    const cy = 47.6, cz = 25.7;
    k.cyl(6.1, 6.1, 2.3, 24, gold, 0, cy, cz, { rx: Math.PI / 2, b: 'metal' });
    k.torus(6.25, 0.72, goldDark, 0, cy, cz + 1.2, { seg: 28 });
    k.torus(5.1, 0.26, '#fff2c4', 0, cy, cz + 1.6, { seg: 26 });
    // ¥ 符号浮雕（深色金属）
    const ink = '#33473e';
    k.box(1.15, 6.6, 0.9, ink, 0, cy - 0.2, cz + 1.9, { b: 'metal' });
    k.box(5.4, 1.0, 0.9, ink, 0, cy - 1.35, cz + 1.9, { b: 'metal' });
    k.box(5.4, 1.0, 0.9, ink, 0, cy + 0.1, cz + 1.9, { b: 'metal' });
    k.box(1.0, 3.9, 0.9, ink, -1.45, cy + 2.5, cz + 1.9, { rz: -0.68, b: 'metal' });
    k.box(1.0, 3.9, 0.9, ink, 1.45, cy + 2.5, cz + 1.9, { rz: 0.68, b: 'metal' });
  }
  // 山花主招牌
  facadeSign(k, name, 38, 5.9, 0, 38.5, 25.7, 'bank', {
    sub: 'LUMINA TOWN BANK · 稳健理财', res: 768, frameCol: '#12241d', capCol: gold,
  });

  // 铜绿屋顶 + 金顶球
  hipRoof(k, 42, 20, 9, '#3e6a62', 0, 44, hallZ, { finial: gold, eave: false });
  k.sphere(1.2, gold, 0, 57.8, hallZ, { b: 'metal' });
  k.cyl(0.38, 0.52, 10.0, 6, gold, 0, 62.0, hallZ, { b: 'metal' });
  k.sphere(1.05, gold, 0, 67.6, hallZ, { b: 'metal' });

  // 门前金元宝雕塑 × 2 + 灯柱 + 柏树花钵
  for (const s of [-1, 1]) {
    k.box(8.4, 4.2, 8.4, stoneDark, s * 38.6, 2.1, 32.2, { b: 'trim' });
    k.box(9.6, 1.0, 9.6, stone, s * 38.6, 4.7, 32.2, { b: 'trim' });
    k.sphere(5.6, gold, s * 38.6, 7.7, 32.2, { sx: 1.0, sy: 0.5, sz: 0.62, b: 'metal' });
    k.sphere(1.9, gold, s * 38.6 - 4.4, 8.6, 32.2, { b: 'metal' });
    k.sphere(1.9, gold, s * 38.6 + 4.4, 8.6, 32.2, { b: 'metal' });
    k.sphere(1.5, '#fff2c4', s * 38.6, 9.7, 32.2, { b: 'metal' });
    k.box(9.8, 6.8, 1.2, goldDark, s * 38.6, 10.4, 36.7, { b: 'metal' });
    k.box(8.0, 4.8, 0.8, '#fff2c4', s * 38.6, 10.4, 37.4, { b: 'metal' });
    // 灯柱
    k.box(3.2, 8.6, 3.2, stoneDark, s * 25.2, 4.3, 32.8, { b: 'trim' });
    k.box(4.2, 1.0, 4.2, stone, s * 25.2, 9.0, 32.8, { b: 'trim' });
    k.cyl(0.42, 0.55, 5.0, 8, '#3c3632', s * 25.2, 11.8, 32.8, { b: 'metal' });
    k.neonSphere(1.65, 0xffc857, s * 25.2, 15.2, 32.8, { lo: true });
    k.sphere(0.7, gold, s * 25.2, 17.1, 32.8, { lo: true, b: 'metal' });
    // 柏树
    k.cyl(3.0, 2.2, 4.4, 12, '#d4c7ad', s * 30.2, 2.2, 29.2, { b: 'trim' });
    k.tree(s * 30.2, 29.2, 15, { kind: 'cypress', col: '#3d6b52', y: 4.2 });
  }
  k.box(88, 0.5, 7.0, '#d4c8b1', 0, 0.25, 36.2, { b: 'trim' });
  return name;
}
BUILDERS.bank = buildBank;

// ----------------------------------------------------------------------------
// 二十、拾光医院：hospital —— 双翼主楼 + 急诊雨棚 + 立体红十字 + 救护车道 + 停机坪
// ----------------------------------------------------------------------------
function buildHospital(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光医院').slice(0, 12);
  const wall = '#f2f8f9', wallShade = '#dbe7ea', teal = '#2f8c93', tealDark = '#1d6970', frame = '#f7fbfb';
  const frontC = 10, frontW = 8;

  // 地基
  k.box(116, 2.6, 42, '#cbd5d8', 0, 1.3, -10);
  k.box(117.2, 0.8, 43.2, '#e4ecee', 0, 2.7, -10, { b: 'trim' });
  // 双翼 + 连廊 + 中央主楼
  for (const s of [-1, 1]) {
    k.box(28, 56, 34, wall, s * 42, 0.8 + 28, -9);
    k.box(29, 6.0, 35, '#d5e5e7', s * 42, 3.8, -9, { b: 'trim' });
    k.box(29.2, 2.4, 35.2, teal, s * 42, 55.2, -9, { b: 'trim' });
    k.box(29.6, 1.4, 35.6, '#eef5f6', s * 42, 57.0, -9, { b: 'trim' });
    k.box(7.5, 30, 28, wallShade, s * 24.25, 0.8 + 15, -10);
  }
  k.box(44, 82, 38, wall, 0, 0.8 + 41, -9);
  k.box(45, 7.0, 39, '#d5e5e7', 0, 4.3, -9, { b: 'trim' });
  k.box(45.2, 2.2, 39.2, teal, 0, 80.6, -9, { b: 'trim' });
  k.box(46, 1.6, 40, '#eef5f6', 0, 82.2, -9, { b: 'trim' });

  // 中央立面：竖向玻璃带 + 4 排窗（两侧）+ 门 + 招牌
  for (const y of [26, 42, 58, 72]) {
    for (const s of [-1, 1]) {
      k.frontWindow(s * 17.0, y, frontC, 6.8, 8.4, { frame, frameW: 1.6, mat: (y / 2) % 3 ? 'cool' : 'warm', cols: 2, rows: 1, sill: true });
    }
    if (y >= 58) k.frontWindow(0, y, frontC, 6.8, 8.4, { frame, frameW: 1.6, mat: 'warm', cols: 2, rows: 1, sill: true });
  }
  k.box(2.8, 24.0, 1.4, teal, 0, 20.0, frontC + 0.8, { b: 'trim' });
  k.box(3.6, 1.0, 2.0, '#e8c16b', 0, 9.0, frontC + 1.0, { b: 'metal' });
  // 两翼窗：每翼 3 排 × 2
  for (const s of [-1, 1]) {
    for (const y of [19, 32, 45]) {
      for (const ax of [36.5, 47.5]) {
        if (s > 0 && y === 19 && ax === 36.5) continue; // 让位给急诊门
        k.frontWindow(s * ax, y, frontW, 8.4, 8.2, { frame, frameW: 1.8, mat: (y + ax) % 3 ? 'cool' : 'warm', cols: 2, rows: 1, sill: true });
      }
    }
    for (const z of [-6, -17]) k.sideWindow(s, s * 56, 28, z, 10.6, 30.0, { frame, frameW: 2.2, mat: 'cool', cols: 2, rows: 4 });
  }
  // 连廊小窗
  for (const s of [-1, 1]) for (const y of [18, 26]) k.frontWindow(s * 24.25, y, 4, 5.0, 5.6, { frame, frameW: 1.4, mat: 'cool', cols: 2, rows: 1, sill: true });

  // 主入口：玻璃门 + 雨棚 + 立柱 + 台阶
  k.door(0, frontC, 12.6, 17.6, { y0: 0.9, frame: tealDark, mat: 'warm', rows: 2, handle: '#e8c16b' });
  k.box(30, 2.0, 11.0, '#eff6f6', 0, 21.8, frontC + 5.5, { b: 'trim' });
  k.box(30.6, 2.8, 1.4, teal, 0, 21.8, frontC + 11.2, { b: 'trim' });
  k.box(31.4, 0.7, 1.8, '#e8c16b', 0, 23.0, frontC + 11.3, { b: 'metal' });
  for (const s of [-1, 1]) {
    k.cyl(0.72, 0.85, 19.8, 10, frame, s * 13.6, 10.8, frontC + 9.8, { b: 'trim' });
    k.box(2.8, 1.2, 2.8, teal, s * 13.6, 20.6, frontC + 9.8, { b: 'trim' });
  }
  k.box(20, 1.0, 4.6, '#d4dde0', 0, 0.4, frontC + 3.2, { b: 'trim' });
  k.box(13, 0.4, 7.0, '#cbd5d8', 0, 0.4, 19.5, { b: 'trim' });
  k.box(9.8, 0.25, 4.0, '#6f9a94', 0, 1.25, frontC + 3.4, { b: 'trim' });

  // 医院大招牌（两排窗之间）
  facadeSign(k, name, 18.4, 7.0, 0, 34.2, frontC + 0.9, 'hospital', {
    sub: 'LUMINA TOWN HOSPITAL', res: 768, frameCol: '#14555c', capCol: '#e8c16b',
  });

  // 屋顶立体红十字（白色圆盘 + 红色发光十字 + 支架）
  k.box(12, 8.6, 3.6, teal, 0, 87.0, 3.2, { b: 'trim' });
  k.cyl(8.0, 8.0, 1.4, 22, '#f7fbfb', 0, 91.6, 3.0, { rx: Math.PI / 2, b: 'trim' });
  k.neonBox(4.2, 12.8, 1.6, 0xd9382e, 0, 91.6, 4.7);
  k.neonBox(12.8, 4.2, 1.6, 0xd9382e, 0, 91.6, 4.7);
  k.box(13.4, 1.2, 2.8, tealDark, 0, 83.6, 3.0, { b: 'trim' });

  // 两翼屋面：左翼停机坪（圆盘 + H）+ 右翼设备间
  k.box(30, 1.2, 36, '#d6e0e3', -42, 57.9, -9, { b: 'trim' });
  k.cyl(8.6, 8.6, 0.6, 22, '#4f7f6f', -42, 58.9, -10, { b: 'trim' });
  k.torus(7.3, 0.45, '#f4f1e6', -42, 59.3, -10, { rx: Math.PI / 2, b: 'trim', seg: 26 });
  for (const dx of [-3.4, 3.4]) k.box(1.8, 8.6, 0.8, '#f4f1e6', -42 + dx, 59.6, -10, { b: 'trim' });
  k.box(5.2, 1.8, 0.8, '#f4f1e6', -42, 59.6, -10, { b: 'trim' });
  k.box(30, 1.2, 36, '#d6e0e3', 42, 57.9, -9, { b: 'trim' });
  k.box(13, 5.6, 11, '#cddbde', 42, 61.6, -14, { b: 'trim' });
  k.box(14.2, 1.0, 12.2, teal, 42, 64.7, -14, { b: 'trim' });
  k.neonSphere(1.2, 0xff4a4a, 42, 66.2, -14, { lo: true });

  // 急诊入口（右翼前）+ 红白雨棚 + “急诊”招牌
  {
    const ex = 34;
    k.door(ex, frontW, 11.4, 16.8, { y0: 0.9, frame: '#b62f27', mat: 'warm', rows: 2, handle: '#e8c16b' });
    k.box(24, 2.2, 13.2, '#f4f8f8', ex, 19.3, 15.0, { b: 'trim' });
    k.box(24.6, 2.6, 1.5, '#d9382e', ex, 19.3, 21.8, { b: 'trim' });
    for (const s of [-1, 1]) {
      k.cyl(0.62, 0.72, 17.6, 8, '#f4f8f8', ex + s * 10.5, 9.8, 20.8, { b: 'trim' });
      k.box(2.4, 1.2, 2.4, '#d9382e', ex + s * 10.5, 18.6, 20.8, { b: 'trim' });
    }
    facadeSign(k, '急诊', 15.4, 4.2, ex, 19.3, 22.7, 'hospital', {
      sub: 'EMERGENCY · 24H', res: 640, frameCol: '#8e241d', capCol: '#ffffff',
    });
    k.box(23, 1.0, 4.2, '#d4dde0', ex, 0.45, frontW + 2.6, { b: 'trim' });
  }

  // 救护车道 + 地面红十字 + 白色标线 + 救护车
  k.box(23, 0.5, 18.6, '#4c5660', 33.8, 0.35, 30.6, { b: 'trim' });
  for (const x of [23.4, 44.4]) k.box(0.5, 0.1, 17.4, '#f1eee4', x, 0.66, 30.8, { b: 'trim' });
  k.box(7.4, 0.12, 1.8, '#d9382e', 26.0, 0.68, 35.4, { b: 'trim' });
  k.box(1.8, 0.12, 7.4, '#d9382e', 26.0, 0.68, 35.4, { b: 'trim' });
  for (let i = 0; i < 4; i++) k.box(2.4, 0.1, 0.5, '#f1eee4', 27.6, 0.66, 25.0 + i * 2.2, { b: 'trim' });
  k.car(36.6, 30.2, '#f7f8f6', {
    type: 'van', ry: 0, y: 0.58, stripe: '#d9382e', cross: true, lightbar: true,
    lightRed: 0xd9382e, lightBlue: 0x3b8bff,
  });

  // 左侧花园：花坛、树、灌木
  k.planter(-33, 25.6, 24, 7.2);
  k.tree(-47, 28.5, 16, { kind: 'round', col: '#5b9058' });
  k.tree(-23, 29.5, 13, { kind: 'round', col: '#548955' });
  k.shrub(-45, 36.0, 4.2, { col: '#558753' });
  k.shrub(-37.5, 37.5, 3.4, { col: '#5a8c55' });
  // 主入口两侧花钵
  for (const s of [-1, 1]) {
    k.cyl(3.0, 2.3, 4.6, 12, '#e4ecee', s * 16.6, 2.3, 17.6, { b: 'trim' });
    k.ico(3.6, '#4f7d49', s * 16.6, 7.8, 17.6, { lo: true });
    k.ico(2.5, '#5f9354', s * 16.6 + 0.9, 9.0, 17.6, { lo: true });
    k.sphere(0.95, FLOWER_COLORS[(seed + (s > 0 ? 1 : 3)) % FLOWER_COLORS.length], s * 16.6 - 0.9, 8.0, 18.8, { lo: true });
  }
  return name;
}
BUILDERS.hospital = buildHospital;

// ----------------------------------------------------------------------------
// 二十一、公安局 / 派出所：police —— 蓝白大楼 + 立体警徽 + 红蓝警灯 + 警车泊位
// ----------------------------------------------------------------------------
function buildPolice(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光市公安局').slice(0, 12);
  const blue = '#244b7a', blueLight = '#3b6ea5', white = '#eef3f7', steel = '#d6dfe6', gold = '#e8c16b', goldDark = '#b48a36';
  const front = 8;

  // 主楼（76 × 34 × 38，y 0.8..38.8）+ 蓝裙 + 檐口 + 女儿墙
  k.box(76, 38, 34, white, 0, 0.8 + 19, -9);
  k.box(77, 7.0, 35, blue, 0, 4.3, -9, { b: 'trim' });
  k.box(80, 3.6, 38, blue, 0, 40.6, -9, { b: 'trim' });
  k.box(79.4, 0.9, 39.4, '#9cc1e8', 0, 38.95, -9, { b: 'metal' });
  k.box(80.6, 0.9, 38.6, '#9cc1e8', 0, 42.35, -9, { b: 'metal' });
  // 女儿墙
  for (const s of [-1, 1]) {
    k.box(78, 4.4, 2.2, blue, 0, 44.6, -9 + s * 17.5, { b: 'trim' });
    k.box(79, 0.9, 2.8, '#eef3f7', 0, 47.2, -9 + s * 17.5, { b: 'trim' });
    k.box(2.2, 4.4, 34, blue, s * 38.6, 44.6, -9, { b: 'trim' });
    k.box(2.8, 0.9, 35, '#eef3f7', s * 38.6, 47.2, -9, { b: 'trim' });
  }
  k.box(75, 1.2, 33, steel, 0, 42.6, -9, { b: 'trim' });

  // 立面蓝色壁柱 + 窗（3 排 × 2 侧）
  for (const s of [-1, 1]) {
    k.box(2.6, 30.8, 1.6, blue, s * 35.0, 23.4, front + 0.7, { b: 'trim' });
    k.box(2.2, 30.8, 1.4, blueLight, s * 11.4, 23.4, front + 0.7, { b: 'trim' });
    for (const y of [13.0, 23.5, 33.5]) {
      k.frontWindow(s * 23.0, y, front, 15.0, y === 33.5 ? 7.4 : 9.8, {
        frame: '#dbe6f0', frameW: 2.2, mat: y === 13 ? 'warm' : 'cool', cols: 3, rows: 1, sill: true,
      });
    }
    for (const z of [-5.5, -16.5]) for (const y of [18, 29.5]) k.sideWindow(s, s * 38, y, z, 9.6, 9.0, { frame: '#dbe6f0', frameW: 1.8, mat: 'cool', cols: 2 });
  }

  // 中央门楼（30 × 8，z 7.5..15.5，y 0.8..44.8）
  k.box(30, 44, 8, '#f7fafc', 0, 0.8 + 22, 11.5);
  k.box(31, 7.0, 9, blue, 0, 4.3, 11.5, { b: 'trim' });
  k.box(33, 2.8, 10, blue, 0, 45.8, 11.5, { b: 'trim' });
  k.box(34.4, 1.0, 11.4, '#9cc1e8', 0, 47.4, 11.5, { b: 'metal' });
  k.box(26, 1.4, 8, steel, 0, 48.4, 11.5, { b: 'trim' });

  // 门廊：门 + 双柱 + 雨棚横梁
  k.door(0, 15.5, 11.2, 16.8, { y0: 0.9, frame: blue, mat: 'cool', rows: 2, handle: gold });
  for (const s of [-1, 1]) {
    k.column(s * 10.2, 0.9, 19.2, 20.2, 1.7, '#f7fafc', { capCol: '#dfe9f2', baseCol: blue, gold });
  }
  k.box(26.4, 2.6, 7.6, '#f7fafc', 0, 22.2, 17.2, { b: 'trim' });
  k.box(27.2, 0.8, 8.0, gold, 0, 21.2, 17.2, { b: 'metal' });
  k.box(27.2, 0.8, 8.0, gold, 0, 23.3, 17.2, { b: 'metal' });
  k.box(18.6, 0.9, 5.4, '#c5d1da', 0, 0.45, 17.3, { b: 'trim' });
  k.box(17.0, 0.22, 3.6, '#1f4a78', 0, 0.95, 17.4, { b: 'trim' });

  // 主招牌
  facadeSign(k, name, 26, 7.0, 0, 30.8, 16.0, 'police', {
    sub: 'PUBLIC SECURITY · 110', res: 768, frameCol: '#0f2a49', capCol: gold,
  });

  // 立体警徽（金盾 + 蓝芯 + 金星）
  {
    const cy = 42.0, zc = 17.2;
    const shield = [[-6.2, 5.2], [6.2, 5.2], [6.2, 0.4], [5.0, -3.8], [0, -7.4], [-5.0, -3.8], [-6.2, 0.4]];
    k.extrude(shield.slice().reverse(), 2.2, gold, 0, cy, zc, { b: 'metal' });
    const inner = shield.map(([x, y]) => [x * 0.78, y * 0.78]);
    k.extrude(inner.slice().reverse(), 1.2, '#1f4a80', 0, cy, zc + 1.5, { b: 'trim' });
    const star = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 1.55 : 3.5;
      star.push([Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    k.extrude(star, 1.0, gold, 0, 0, zc + 2.4, { b: 'metal' });
    // 警徽下的蓝色托架
    k.box(15, 1.6, 3.0, blue, 0, cy - 8.0, 16.2, { b: 'trim' });
  }

  // 顶部红蓝警灯 + 蓝色灯带
  k.box(18, 1.8, 3.6, '#1b2a38', 0, 50.4, 11.5, { b: 'metal' });
  k.cyl(0.7, 0.7, 3.2, 8, '#aab6c0', 0, 49.6, 11.5, { b: 'metal' });
  k.neonSphere(2.1, 0xff3b3b, -4.8, 52.6, 11.5);
  k.neonSphere(2.1, 0x3b8bff, 4.8, 52.6, 11.5);
  k.neonBox(74, 0.68, 0.68, 0x3b8bff, 0, 40.6, 10.6);
  k.neonBox(12, 0.55, 0.55, 0xff3b3b, 0, 48.0, 16.2);

  // 警车泊位：沥青场地 + 白线 + 警车 + 空位
  k.box(29, 0.45, 16.2, '#4b5560', 28, 0.32, 31.6, { b: 'trim' });
  for (const x of [13.8, 18.6, 23.4, 28.2, 33.0, 37.8, 42.2]) k.box(0.45, 0.08, 14.6, '#f1f0e8', x, 0.58, 32.0, { b: 'trim' });
  k.box(28.6, 0.08, 0.45, '#f1f0e8', 28, 0.58, 24.8, { b: 'trim' });
  k.box(28.6, 0.08, 0.45, '#f1f0e8', 28, 0.58, 39.2, { b: 'trim' });
  k.car(22.8, 31.8, '#f4f7f9', {
    ry: 0, y: 0.58, stripe: blue, lightbar: true, lightRed: 0xff3b3b, lightBlue: 0x3b8bff,
  });
  // 泊位指示灯箱
  k.cyl(0.55, 0.65, 6.4, 8, '#aab6c0', 39.6, 3.8, 25.2, { b: 'metal' });
  k.box(4.6, 3.0, 1.4, blue, 39.6, 8.0, 25.2, { b: 'trim' });
  k.neonBox(3.4, 0.6, 1.6, 0x3b8bff, 39.6, 8.2, 25.5);

  // 屋顶旗杆（拉高警务大楼天际线）
  k.cyl(0.42, 0.58, 20.0, 8, '#d6dfe6', -30, 52.8, -10, { b: 'metal' });
  k.sphere(1.25, gold, -30, 63.2, -10, { b: 'metal' });
  k.box(6.8, 4.4, 0.5, '#244b7a', -26.4, 59.4, -10, { b: 'trim' });
  k.box(2.0, 2.0, 0.6, gold, -25.6, 59.8, -10, { b: 'trim' });
  // 左侧：蓝白展旗 × 2 + 花坛 + 树
  for (const [fx, fz] of [[-29.0, 30.5], [-20.5, 35.2]]) {
    k.cyl(1.5, 1.9, 1.4, 10, blue, fx, 0.7, fz, { b: 'trim' });
    k.cyl(0.45, 0.58, 27.0, 8, '#e8edf0', fx, 14.4, fz, { b: 'metal' });
    k.sphere(1.05, gold, fx, 28.4, fz, { lo: true, b: 'metal' });
    k.box(8.6, 5.8, 0.5, '#f4f7f9', fx + 4.8, 24.6, fz, { b: 'trim' });
    k.box(8.6, 2.2, 0.62, blue, fx + 4.8, 23.0, fz, { b: 'trim' });
    k.box(2.2, 2.2, 0.7, gold, fx + 7.6, 25.2, fz, { b: 'trim' });
  }
  k.planter(-33.0, 24.0, 12, 4.6);
  k.tree(-41.0, 26.5, 15, { kind: 'round', col: '#5b9058' });
  k.shrub(-28.5, 24.0, 3.4, { col: '#558753' });
  return name;
}
BUILDERS.police = buildPolice;

// ----------------------------------------------------------------------------
// 二十二、学校：school —— U 型红砖教学楼 + 操场跑道 + 篮球架 + 旗台 + 校门
// ----------------------------------------------------------------------------
function buildSchool(k, spec, seed) {
  const name = (String(spec.name || '').trim() || ['拾光小学', '溪畔初中', '青禾高中', '松风大学'][pickIndex(seed, 4)]).slice(0, 12);
  const brick = '#b6553f', brickDark = '#8f3d2c', cream = '#f2e2c6', creamLight = '#f8efdd', roofCol = '#8f3d2c', gold = '#e8c16b', blue = '#3e6f9e';

  // ===== 主楼（104 × 16，z -26..-10，y 0.8..48.8）=====
  k.box(104, 48, 16, brick, 0, 0.8 + 24, -18);
  k.box(105, 5.2, 17, brickDark, 0, 3.4, -18, { b: 'trim' });
  for (const yLine of [16.9, 32.9, 47.6]) k.box(105.2, 1.5, 17.2, cream, 0, yLine, -18, { b: 'trim' });
  for (const x of [-52, -32, -12, 12, 32, 52]) k.box(2.4, 46, 1.6, cream, x * 0.98, 24.4, -9.7, { b: 'trim' });
  // 主楼窗 6 开间 × 3 排
  for (let f = 0; f < 3; f++) {
    const wy = 10.3 + f * 16;
    for (const wx of [-44.8, -33.4, -22, 22, 33.4, 44.8]) {
      k.frontWindow(wx, wy, -10, 7.2, 8.0, {
        frame: creamLight, frameW: 1.6, mat: (f + (wx > 0 ? 1 : 0)) % 3 === 0 ? 'cool' : 'warm', cols: 2, rows: 1, sill: true,
      });
    }
  }
  // 主楼红瓦屋顶（屋脊沿 X）
  gableRoofX(k, 108, 22, 8.5, roofCol, 0, 48.8, -18, { strips: 6, ridgeCol: brickDark, eaveCol: cream });

  // ===== 两翼（22 × 46，z -20..+26，x=±43，y 0.8..42.8）=====
  for (const s of [-1, 1]) {
    k.box(22, 42, 46, brick, s * 43, 0.8 + 21, 3);
    k.box(23, 5.0, 47, brickDark, s * 43, 3.3, 3, { b: 'trim' });
    for (const yLine of [16.9, 32.9, 42.2]) k.box(23.2, 1.5, 47.2, cream, s * 43, yLine, 3, { b: 'trim' });
    for (const cx of [31.8, 43, 54.2]) k.box(2.4, 40.6, 1.6, cream, s * cx, 21.8, 25.8, { b: 'trim' });
    // 翼楼正面窗（每层 1 扇）
    for (let f = 0; f < 3; f++) k.frontWindow(s * 43, 11.5 + f * 13.2, 26, 10.4, 7.0, { frame: creamLight, frameW: 1.8, mat: f % 2 ? 'warm' : 'cool', cols: 2, rows: 1, sill: true });
    // 内侧窗（面向操场）
    for (let f = 0; f < 3; f++) {
      for (const z of [-8, 6, 18]) {
        k.sideWindow(s, s * 32, 11.5 + f * 13.2, z, 8.2, 7.0, { frame: creamLight, frameW: 1.6, mat: (f + z) % 3 ? 'warm' : 'cool', cols: 2 });
      }
    }
    // 翼楼双坡屋顶（屋脊沿 Z）+ 山墙 + 圆窗
    gableRoofZ(k, 27, 50, 7.5, roofCol, s * 43, 42.8, 3, { strips: 5, ridgeCol: brickDark, eaveCol: cream });
    k.extrude([[-11.5, 0], [11.5, 0], [0, 6.2]], 0.9, brick, s * 43, 43.2, 28.3);
    k.roundWindow(s * 43, 46.0, 28.7, 1.7, { mat: 'warm', frame: creamLight });
  }

  // ===== 中央塔楼（26 × 8，z -10..-2，y 0.8..62.8）=====
  k.box(26, 62, 8, brick, 0, 0.8 + 31, -6);
  k.box(27, 5.4, 9, brickDark, 0, 3.5, -6, { b: 'trim' });
  for (const yLine of [16.9, 32.9, 48.8]) k.box(27.2, 1.5, 9.2, cream, 0, yLine, -6, { b: 'trim' });
  for (const s of [-1, 1]) k.box(2.6, 61.0, 2.0, cream, s * 12.2, 32.0, -2.2, { b: 'trim' });

  // 塔楼入口 + 雨棚 + 台阶 + 校徽 + 塔窗
  k.door(0, -2, 13.0, 17.0, { y0: 0.9, frame: creamLight, mat: 'warm', rows: 2, handle: gold });
  k.stairs(0, -2.0, 18, 0.8, { steps: 1, depth: 5.0, col: '#d4c8b1' });
  k.box(20, 1.8, 7.2, creamLight, 0, 22.2, 0.6, { b: 'trim' });
  k.box(21.2, 0.7, 8.0, brickDark, 0, 21.2, 0.6, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.cyl(0.6, 0.72, 20.2, 8, creamLight, s * 8.6, 10.7, 3.0, { b: 'trim' });
    k.box(2.8, 1.0, 2.8, cream, s * 8.6, 21.3, 3.0, { b: 'trim' });
  }
  // 校徽：金环 + 红底金星
  k.cyl(4.3, 4.3, 1.2, 20, gold, 0, 27.0, -2.0, { rx: Math.PI / 2, b: 'metal' });
  k.cyl(3.4, 3.4, 1.4, 20, '#a43a2e', 0, 27.0, -1.6, { rx: Math.PI / 2, b: 'trim' });
  {
    const star = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 0.95 : 2.2;
      star.push([Math.cos(a) * rr, 27.0 + Math.sin(a) * rr]);
    }
    k.extrude(star, 0.8, gold, 0, 0, -0.8, { b: 'metal' });
  }
  for (const wy of [36.2, 44.4]) k.frontWindow(0, wy, -2, 9.2, 6.0, { frame: creamLight, frameW: 1.6, mat: 'warm', cols: 2, rows: 1, sill: true });
  // 塔楼四坡顶 + 金顶球
  hipRoof(k, 14.8, 6.0, 8.6, roofCol, 0, 62.8, -6, { eaveCol: cream, finial: gold });
  // 塔楼主招牌
  facadeSign(k, name, 22, 6.8, 0, 56.2, -1.2, 'school', {
    sub: 'LUMINA TOWN SCHOOL', res: 768, frameCol: '#4a1a14', capCol: gold,
  });

  // ===== U 型院落操场 =====
  k.box(59, 0.5, 30, '#6f9d62', 0, 0.55, 10, { b: 'trim' });
  // 环形跑道
  k.box(44, 0.32, 3.8, '#b85b45', 0, 0.85, 1.2, { b: 'trim' });
  k.box(44, 0.32, 3.8, '#b85b45', 0, 0.85, 18.8, { b: 'trim' });
  k.box(3.8, 0.32, 15.2, '#b85b45', -20.1, 0.85, 10, { b: 'trim' });
  k.box(3.8, 0.32, 15.2, '#b85b45', 20.1, 0.85, 10, { b: 'trim' });
  k.box(36.6, 0.3, 14.8, '#6a9d63', 0, 0.9, 10, { b: 'trim' });
  // 白色道线
  for (const z of [4.5, 7.0, 13.0, 15.5]) k.box(42.0, 0.07, 0.32, '#f5f0e2', 0, 1.1, z, { b: 'trim' });
  for (const x of [-19.0, 19.0]) k.box(0.32, 0.07, 17.0, '#f5f0e2', x, 1.1, 10, { b: 'trim' });
  k.torus(3.3, 0.24, '#f5f0e2', 0, 1.12, 10, { rx: Math.PI / 2, b: 'trim', seg: 26 });
  k.box(38.0, 0.07, 0.32, '#f5f0e2', 0, 1.1, 10, { b: 'trim' });
  // 篮球架（院子前缘）
  k.cyl(0.55, 0.7, 13.0, 8, '#3b4247', 0, 7.5, 23.0, { b: 'metal' });
  k.box(8.0, 5.2, 0.8, '#e9e5da', 0, 14.4, 23.4, { b: 'trim' });
  k.box(3.6, 2.8, 0.9, '#e9e5da', 0, 14.4, 23.6, { b: 'trim' });
  k.torus(1.75, 0.3, '#d9822b', 0, 12.5, 24.6, { rx: Math.PI / 2, b: 'metal', seg: 18 });
  k.cyl(0.16, 0.16, 5.8, 6, '#e9e5da', 0, 10.0, 23.5, { b: 'metal' });

  // ===== 旗台（U 型院口，z=+30.5）=====
  k.box(15, 1.2, 10, '#d4c8b1', 0, 0.6, 30.5, { b: 'trim' });
  k.box(11, 1.2, 7.6, '#e0d5bf', 0, 1.8, 30.5, { b: 'trim' });
  k.box(8, 1.2, 5.6, '#ebe2cf', 0, 3.0, 30.5, { b: 'trim' });
  k.cyl(0.5, 0.66, 42.3, 8, '#e8e2d3', 0, 24.7, 30.5, { b: 'metal' });
  k.sphere(1.25, gold, 0, 46.1, 30.5, { b: 'metal' });
  k.flag(6.8, 39.8, 30.5, 13.2, 9.0);
  // 旗台前方铺装
  k.box(10, 0.4, 6.2, '#d9cfbb', 0, 0.6, 38.4, { b: 'trim' });

  // ===== 校门：红砖门柱 + 暖金球灯 + 两侧花坛 + 树 =====
  for (const s of [-1, 1]) {
    k.box(5.2, 16, 5.2, brick, s * 26, 8.4, 34, { b: 'trim' });
    k.box(6.2, 1.4, 6.2, cream, s * 26, 17.1, 34, { b: 'trim' });
    k.box(2.6, 2.6, 2.6, '#f4e6b8', s * 26, 18.9, 34, { b: 'trim' });
    k.neonSphere(1.55, 0xffc857, s * 26, 19.4, 34, { lo: true });
    k.planter(s * 40.0, 37.2, 10, 4.2);
    k.tree(s * 49.5, 31.5, 17, { kind: 'round', col: s > 0 ? '#5b9058' : '#548955' });
    k.box(2.0, 8.0, 2.0, '#cdbfa8', s * 32.2, 4.0, 33.6, { b: 'trim' });
    k.sphere(1.2, gold, s * 32.2, 8.7, 33.6, { lo: true, b: 'metal' });
  }
  // 门前跑道入口斑马线
  for (let i = 0; i < 4; i++) k.box(1.2, 0.08, 4.2, '#f5f0e2', -3.6 + i * 2.4, 0.82, 39.0, { b: 'trim' });
  return name;
}
BUILDERS.school = buildSchool;

// ----------------------------------------------------------------------------
// 二十三、消防站：fire —— 双红车库门 + 训练瞭望塔 + 屋顶火焰徽标 + 训练锥桶
// ----------------------------------------------------------------------------
function buildFire(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '拾光消防站').slice(0, 12);
  const red = '#b83a2e', redDark = '#7c2a21', redLight = '#d24a38', cream = '#eadfc8', creamDark = '#cbbd9f', gold = '#e8c16b', steel = '#8f989c';
  const front = 9;

  // 主楼（76 × 36，z -27..+9，y 0.8..26.8）
  k.box(76, 26, 36, cream, 0, 0.8 + 13, -9);
  k.box(77, 6.0, 37, red, 0, 3.8, -9, { b: 'trim' });
  k.box(77.2, 1.2, 37.2, '#f3e8d4', 0, 7.2, -9, { b: 'trim' });
  k.box(78, 2.2, 38, creamDark, 0, 27.6, -9, { b: 'trim' });
  k.box(75, 1.0, 35, '#8a867d', 0, 28.4, -9, { b: 'trim' });

  // 两樘红色车库门（含卷帘横条、上排小窗、金边）
  for (const gx of [-18, 18]) {
    k.box(25.8, 20.6, 2.4, redDark, gx, 11.2, front + 0.9, { b: 'trim' });
    k.box(23.0, 17.6, 1.4, red, gx, 10.2, front + 1.7, { b: 'trim' });
    for (let i = 0; i < 5; i++) k.box(22.2, 0.62, 0.9, redDark, gx, 3.5 + i * 2.8, front + 2.5, { b: 'trim' });
    for (let i = 0; i < 4; i++) k.winBox(3.0, 2.0, 0.8, 'warm', gx - 6.6 + i * 4.4, 16.2, front + 2.5);
    for (let i = 0; i < 4; i++) k.box(3.6, 0.35, 1.1, redDark, gx - 6.6 + i * 4.4, 16.2, front + 2.7, { b: 'trim' });
    k.box(23.6, 0.65, 1.2, gold, gx, 19.2, front + 2.2, { b: 'metal' });
    k.box(23.6, 0.65, 1.2, gold, gx, 1.3, front + 2.2, { b: 'metal' });
    // 门号牌
    k.cyl(2.2, 2.2, 0.9, 16, '#f7efd8', gx + 10.0, 22.0, front + 2.4, { rx: Math.PI / 2, b: 'trim' });
    k.box(1.0, 2.6, 0.6, redDark, gx + 10.0, 22.0, front + 2.9, { b: 'trim' });
  }
  // 檐口大招牌（车库上方，红底金边）
  facadeSign(k, name, 46, 5.4, 0, 24.2, front + 2.0, 'fire', {
    sub: 'FIRE & RESCUE · 119', res: 768, frameCol: '#561410', capCol: '#ffcd5e',
  });

  // 出警地坪 + 双黄线
  k.box(62, 0.85, 13, '#c8c2b6', 0, 0.43, 15.6, { b: 'trim' });
  for (const x of [-30.2, 30.2]) k.box(0.8, 0.12, 12.2, '#e8c16b', x, 0.94, 15.6, { b: 'trim' });
  for (const gx of [-18, 18]) {
    k.box(22.6, 0.1, 0.5, '#e8c16b', gx, 0.94, 10.6, { b: 'trim' });
    k.box(2.6, 0.1, 9.4, '#e8c16b', gx - 9.6, 0.94, 15.0, { b: 'trim' });
    k.box(2.6, 0.1, 9.4, '#e8c16b', gx + 9.6, 0.94, 15.0, { b: 'trim' });
  }
  // 屋顶火焰徽标（红/橙/金三层锥形火焰）
  k.box(22, 3.2, 9, '#3a3530', 0, 30.0, -6, { b: 'trim' });
  k.box(24, 1.0, 10.4, gold, 0, 28.7, -6, { b: 'metal' });
  k.cone(5.2, 10.6, 10, redLight, 0, 37.0, -6, { b: 'trim' });
  k.cone(4.0, 8.6, 10, '#f08a3c', -4.3, 36.0, -6, { b: 'trim' });
  k.cone(3.7, 8.0, 10, '#f0a33c', 4.4, 35.8, -6, { b: 'trim' });
  k.cone(2.5, 5.4, 8, '#ffd76a', 0, 34.6, -6.2, { b: 'trim' });

  // 训练瞭望塔（右后 x=36, z=-18）：塔身 + 平台 + 观察室 + 四坡顶 + 灯
  {
    const tx = 36, tz = -18;
    k.box(14.6, 34, 14.6, '#e6d9c2', tx, 17.0, tz);
    k.box(15.4, 6.0, 15.4, red, tx, 3.8, tz, { b: 'trim' });
    for (const y of [11, 21, 30]) k.box(15.0, 1.3, 15.0, '#c9b99c', tx, y, tz, { b: 'trim' });
    for (const y of [16, 25, 31]) k.frontWindow(tx, y, tz + 7.3, 3.4, 4.6, { frame: '#7c2a21', frameW: 1.4, mat: y === 31 ? 'warm' : 'cool', cols: 1, rows: 1, sill: false });
    // 爬梯
    for (const s of [-1, 1]) k.box(0.5, 33, 0.5, '#59646a', tx + 4.4 + s * 1.0, 16.8, tz + 7.8, { b: 'metal' });
    for (let i = 0; i < 10; i++) k.box(2.6, 0.42, 0.42, '#59646a', tx + 4.4, 2.6 + i * 3.0, tz + 7.8, { b: 'metal' });
    // 瞭望平台 + 栏杆 + 观察室
    k.box(16.6, 1.6, 16.6, '#6f6a63', tx, 34.8, tz, { b: 'trim' });
    for (const [dx, dz, w, d] of [[0, 8.0, 16.2, 0.8], [0, -8.0, 16.2, 0.8], [8.0, 0, 0.8, 16.2], [-8.0, 0, 0.8, 16.2]]) {
      k.box(w, 0.8, d, '#7a4a33', tx + dx, 38.3, tz + dz, { b: 'trim' });
    }
    for (const [dx, dz] of [[-7.9, -7.9], [7.9, -7.9], [-7.9, 7.9], [7.9, 7.9], [0, 7.9], [0, -7.9], [-7.9, 0], [7.9, 0]]) {
      k.box(0.85, 3.4, 0.85, '#7a4a33', tx + dx, 36.5, tz + dz, { b: 'trim' });
    }
    k.box(11.6, 7.6, 11.6, '#f2e9d6', tx, 39.8, tz);
    k.frontWindow(tx, 40.4, tz + 5.85, 8.4, 4.6, { frame: '#7c2a21', frameW: 1.4, mat: 'warm', cols: 3, rows: 1, sill: false });
    k.sideWindow(1, tx + 5.8, 40.4, tz, 8.2, 4.6, { frame: '#7c2a21', frameW: 1.4, mat: 'warm', cols: 2 });
    k.sideWindow(-1, tx - 5.8, 40.4, tz, 8.2, 4.6, { frame: '#7c2a21', frameW: 1.4, mat: 'warm', cols: 2 });
    hipRoof(k, 7.6, 7.6, 5.0, red, tx, 43.6, tz, { eaveCol: '#e9ddc8', finial: gold });
    // 瞭望塔顶旗杆（拉高天际线）
    k.cyl(0.38, 0.5, 13.0, 6, '#59646a', tx, 60.2, tz, { b: 'metal' });
    k.sphere(1.0, gold, tx, 66.9, tz, { b: 'metal' });
    k.box(5.0, 3.2, 0.5, '#fff2d0', tx + 3.4, 62.4, tz, { b: 'trim' });
    k.box(1.4, 1.4, 0.6, '#c23c2e', tx + 5.2, 62.8, tz, { b: 'trim' });
    // 平台探照灯（暖金）
    for (const s of [-1, 1]) {
      k.box(2.8, 2.0, 2.2, '#3a3530', tx + s * 5.6, 36.1, tz + 8.0, { b: 'metal' });
      k.neonSphere(1.2, 0xffc857, tx + s * 5.6, 36.2, tz + 9.2, { lo: true });
    }
  }

  // 左侧：消防栓 + 水带卷盘 + 训练场（锥桶、刻度线）
  {
    const hx = -38.5, hz = 15.2;
    k.cyl(2.2, 2.4, 0.9, 10, '#8f989c', hx, 0.45, hz, { b: 'metal' });
    k.cyl(1.65, 1.85, 5.2, 10, red, hx, 3.3, hz);
    k.sphere(1.85, redLight, hx, 6.3, hz);
    k.cyl(0.85, 0.85, 2.2, 10, '#8f989c', hx, 7.9, hz, { b: 'metal' });
    for (const s of [-1, 1]) k.cyl(0.9, 0.9, 1.8, 10, red, hx + s * 2.4, 4.2, hz, { rz: Math.PI / 2, b: 'metal' });
    k.cyl(4.1, 4.1, 1.3, 16, red, -38.9, 12.0, -4.0, { rz: Math.PI / 2, b: 'metal' });
    k.cyl(1.5, 1.5, 1.8, 10, gold, -39.1, 12.0, -4.0, { rz: Math.PI / 2, b: 'metal' });
  }
  // 训练场标线 + 5 个锥桶
  for (const [lx, lz, w, d] of [[-28.5, 28.5, 24, 0.45], [-28.5, 36.0, 24, 0.45], [-40.5, 32.2, 0.45, 7.5], [-16.5, 32.2, 0.45, 7.5]]) {
    k.box(w, 0.1, d, '#f4d35e', lx, 0.86, lz, { b: 'trim' });
  }
  for (const [cxp, czp] of [[-35.0, 31.0], [-29.5, 33.8], [-24.0, 31.0], [-29.5, 29.4], [-21.0, 35.0]]) {
    k.cone(1.7, 4.0, 8, '#f08a3c', cxp, 2.9, czp, { b: 'trim' });
    k.cyl(1.18, 1.18, 0.7, 8, '#f8f4e8', cxp, 2.7, czp, { b: 'trim' });
    k.box(3.4, 0.35, 3.4, '#3a3530', cxp, 0.95, czp, { b: 'trim' });
  }
  // 侧边花坛、树
  k.planter(-42.5, 21.5, 8, 4.4);
  k.tree(45.0, 30.5, 15, { kind: 'round', col: '#5b9058' });
  k.shrub(-43.0, 33.5, 3.8, { col: '#558753' });
  return name;
}
BUILDERS.fire = buildFire;

// ----------------------------------------------------------------------------
// 二十四、监狱：prison —— 灰石高墙 + 四角哨塔 + 铁栅门 + 放风场 + 监舍楼
// ----------------------------------------------------------------------------
function buildPrison(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '松风监狱').slice(0, 12);
  const stone = '#7e858a', stoneLight = '#8f969b', stoneDark = '#5c6369', iron = '#23282c', ironLight = '#30363b', roofCol = '#3c4348', gold = '#e8c16b';
  const wallZ = 27, backZ = -30, sideX = 52, wallH = 18;

  // 院内硬化地面
  k.box(112, 0.8, 64, '#9aa1a6', 0, 0.4, -1, { b: 'trim' });

  // ===== 四周灰石高墙 =====
  // 正面（中间留大门）
  k.box(41, wallH, 4, stone, -31.5, wallH / 2 + 0.8, wallZ);
  k.box(41, wallH, 4, stone, 31.5, wallH / 2 + 0.8, wallZ);
  // 背面 + 两侧
  k.box(108, wallH, 4, stone, 0, wallH / 2 + 0.8, backZ);
  k.box(4, wallH, 60, stone, -sideX, wallH / 2 + 0.8, (wallZ + backZ) / 2);
  k.box(4, wallH, 60, stone, sideX, wallH / 2 + 0.8, (wallZ + backZ) / 2);
  // 墙基 + 石带 + 壁柱
  k.box(108.6, 3.0, 4.8, stoneDark, 0, 1.9, wallZ, { b: 'trim' });
  k.box(108.6, 3.0, 4.8, stoneDark, 0, 1.9, backZ, { b: 'trim' });
  for (const s of [-1, 1]) k.box(4.8, 3.0, 60.8, stoneDark, s * sideX, 1.9, (wallZ + backZ) / 2, { b: 'trim' });
  for (const y of [7.0, 13.0]) {
    k.box(42, 0.9, 4.4, stoneLight, -31.5, y, wallZ, { b: 'trim' });
    k.box(42, 0.9, 4.4, stoneLight, 31.5, y, wallZ, { b: 'trim' });
    k.box(108.4, 0.9, 4.4, stoneLight, 0, y, backZ, { b: 'trim' });
    for (const s of [-1, 1]) k.box(4.4, 0.9, 60.4, stoneLight, s * sideX, y, (wallZ + backZ) / 2, { b: 'trim' });
  }
  for (const x of [-46, -35, -18, 18, 35, 46]) k.box(3.2, wallH, 5.2, stoneLight, x, wallH / 2 + 0.8, wallZ, { b: 'trim' });
  for (const s of [-1, 1]) for (const z of [-22, -10, 2, 14]) k.box(5.2, wallH, 3.2, stoneLight, s * sideX, wallH / 2 + 0.8, z, { b: 'trim' });
  // 垛口（merlons）
  for (let x = -48; x <= 48; x += 8) {
    if (Math.abs(x) < 11) continue;
    k.box(4.4, 3.4, 4.8, stoneLight, x, wallH + 2.5, wallZ, { b: 'trim' });
    k.box(4.4, 3.4, 4.8, stoneLight, x, wallH + 2.5, backZ, { b: 'trim' });
  }
  for (let z = -26; z <= 26; z += 8) {
    for (const s of [-1, 1]) k.box(4.8, 3.4, 4.4, stoneLight, s * sideX, wallH + 2.5, z, { b: 'trim' });
  }
  // 墙顶巡道压顶
  for (const s of [-1, 1]) k.box(42, 0.7, 4.6, stoneDark, s * 31.5, wallH + 0.5, wallZ, { b: 'trim' });

  // ===== 正面大门：双石柱 + 门楣 + 黑铁栅门 + 探照灯 + 监狱名牌 =====
  for (const s of [-1, 1]) {
    k.box(11, 25, 9, '#6d747a', s * 11.5, 13.3, 27, { b: 'trim' });
    k.box(12.2, 2.0, 10.2, stoneDark, s * 11.5, 26.6, 27, { b: 'trim' });
    k.box(13.0, 0.8, 11.0, stoneLight, s * 11.5, 27.9, 27, { b: 'trim' });
    k.neonSphere(1.7, 0xffc857, s * 11.5, 29.6, 30.6, { lo: true });
    k.box(2.6, 1.8, 2.4, '#30363b', s * 11.5, 29.4, 30.2, { b: 'metal' });
  }
  k.box(34, 6.2, 9, '#5c6369', 0, 25.2, 27, { b: 'trim' });
  k.box(36, 1.0, 10.2, stoneLight, 0, 28.8, 27, { b: 'trim' });
  // 铁栅门：竖栅 + 横档 + 尖头 + 锁盘
  for (let i = 0; i < 7; i++) {
    const bx = -5.4 + i * 1.8;
    k.box(0.95, 16.4, 1.2, iron, bx, 9.3, 29.2, { b: 'metal' });
    k.cone(0.95, 2.2, 4, ironLight, bx, 18.6, 29.2, { ry: Math.PI / 4, b: 'metal' });
  }
  for (const y of [3.4, 9.4, 15.2]) k.box(12.8, 1.5, 1.6, ironLight, 0, y, 29.2, { b: 'metal' });
  k.box(3.6, 3.6, 1.8, '#8a9399', 0.4, 9.4, 30.1, { b: 'metal' });
  k.box(1.0, 3.0, 0.8, iron, 0.4, 9.4, 31.1, { b: 'metal' });
  // 监狱大招牌
  facadeSign(k, name, 28, 5.6, 0, 25.4, 32.0, 'prison', {
    sub: 'LUMINA TOWN PRISON · 监区重地', res: 768, frameCol: '#14181c', capCol: '#9aa4ad',
  });
  // 门前水泥路
  k.box(12, 0.5, 8.0, '#4a5258', 0, 0.55, 35.0, { b: 'trim' });
  for (let i = 0; i < 4; i++) k.box(1.2, 0.1, 3.0, '#e8c16b', 0, 0.82, 32.2 + i * 1.9, { b: 'trim' });

  // ===== 四角哨塔 =====
  const towers = [[-48.5, 25.0], [48.5, 25.0], [-48.5, -25.5], [48.5, -25.5]];
  for (const [tx, tz] of towers) {
    k.box(14.6, 12, 14.6, '#6f767c', tx, 6.8, tz, { b: 'trim' });
    k.box(12.2, 24, 12.2, stone, tx, 24.0, tz);
    for (const y of [16.4, 26.0, 34.0]) k.box(13.0, 1.2, 13.0, stoneLight, tx, y, tz, { b: 'trim' });
    // 瞭望缝窗
    for (const y of [21.5, 30.4]) {
      k.box(2.4, 4.8, 0.8, '#1f262b', tx, y, tz + 6.25, { b: 'trim' });
      k.box(0.8, 4.8, 2.4, '#1f262b', tx + 6.25, y, tz, { b: 'trim' });
    }
    // 平台 + 栏杆 + 观察室
    k.box(14.8, 1.6, 14.8, stoneDark, tx, 37.0, tz, { b: 'trim' });
    for (const [dx, dz, w, d] of [[0, 6.8, 14.2, 0.8], [0, -6.8, 14.2, 0.8], [6.8, 0, 0.8, 14.2], [-6.8, 0, 0.8, 14.2]]) {
      k.box(w, 0.8, d, ironLight, tx + dx, 41.8, tz + dz, { b: 'metal' });
    }
    for (const [dx, dz] of [[-6.8, -6.8], [6.8, -6.8], [-6.8, 6.8], [6.8, 6.8], [0, 6.8], [0, -6.8], [-6.8, 0], [6.8, 0]]) {
      k.box(0.8, 4.2, 0.8, ironLight, tx + dx, 39.8, tz + dz, { b: 'metal' });
    }
    k.box(10.8, 7.8, 10.8, '#8b9297', tx, 41.6, tz);
    k.frontWindow(tx, 42.2, tz + 5.4, 7.6, 4.0, { frame: '#31383d', frameW: 1.4, mat: 'cool', cols: 3, rows: 1, sill: false });
    k.sideWindow(1, tx + 5.4, 42.2, tz, 7.6, 4.0, { frame: '#31383d', frameW: 1.4, mat: 'cool', cols: 2 });
    k.sideWindow(-1, tx - 5.4, 42.2, tz, 7.6, 4.0, { frame: '#31383d', frameW: 1.4, mat: 'cool', cols: 2 });
    hipRoof(k, 7.2, 7.2, 5.2, roofCol, tx, 45.6, tz, { eaveCol: '#5c6369' });
    k.cyl(0.42, 0.5, 3.2, 6, ironLight, tx, 51.8, tz, { b: 'metal' });
    k.neonSphere(1.55, 0xffc857, tx, 53.8, tz, { lo: true });
    // 塔顶天线桅杆
    k.cyl(0.36, 0.46, 9.6, 6, ironLight, tx, 58.8, tz, { b: 'metal' });
    k.neonSphere(1.0, 0xffc857, tx, 64.2, tz, { lo: true });
    k.box(2.8, 2.2, 2.4, '#30363b', tx, 37.8, tz + 7.0, { b: 'metal' });
    k.neonSphere(1.15, 0xffc857, tx, 37.8, tz + 8.2, { lo: true });
  }

  // 前哨塔爬梯
  for (const tx of [-48.5, 48.5]) {
    for (const s of [-1, 1]) k.box(0.5, 26, 0.5, ironLight, tx + 4.6 + s * 1.0, 18.0, 31.9, { b: 'metal' });
    for (let i = 0; i < 7; i++) k.box(2.6, 0.42, 0.42, ironLight, tx + 4.6, 7.0 + i * 4.0, 31.9, { b: 'metal' });
  }

  // ===== 院内：监舍主楼 + 食堂/工场 + 放风场 =====
  k.box(64, 24, 16, '#858c90', 0, 0.8 + 12, -15);
  k.box(66, 1.4, 18, stoneDark, 0, 25.4, -15, { b: 'trim' });
  k.box(66.4, 1.0, 18.4, stoneLight, 0, 24.7, -15, { b: 'trim' });
  for (const wx of [-24, -16, -8, 0, 8, 16, 24]) {
    k.frontWindow(wx, 16.0, -7, 4.2, 5.6, { frame: '#4b5257', frameW: 1.2, mat: 'cool', cols: 1, rows: 1, sill: false });
    for (const dx of [-1.2, 0, 1.2]) k.box(0.42, 5.4, 0.42, iron, wx + dx, 16.0, -6.2, { b: 'metal' });
    k.box(4.6, 0.42, 0.5, iron, wx, 18.6, -6.2, { b: 'metal' });
    k.box(4.6, 0.42, 0.5, iron, wx, 13.4, -6.2, { b: 'metal' });
  }
  k.box(6.4, 12.4, 1.2, ironLight, 0, 7.0, -6.9, { b: 'metal' });
  k.box(7.4, 0.8, 2.4, stoneLight, 0, 13.4, -6.6, { b: 'trim' });
  // 食堂 / 工场
  k.box(22, 16, 14, '#7e858a', 31, 8.8, -14);
  k.box(23.4, 1.2, 15.4, stoneDark, 31, 17.4, -14, { b: 'trim' });
  for (const wx of [25, 31, 37]) k.frontWindow(wx, 11.0, -7, 4.0, 4.4, { frame: '#4b5257', frameW: 1.2, mat: 'cool', cols: 1, rows: 1, sill: false });
  k.box(4.4, 7.6, 1.0, ironLight, 31, 4.8, -6.8, { b: 'metal' });

  // 放风场（院子中央）
  k.box(54, 0.6, 28, '#8f979b', 0, 1.1, 9, { b: 'trim' });
  for (const z of [1.5, 16.5]) k.box(42, 0.08, 0.35, '#ecebe4', 0, 1.48, z, { b: 'trim' });
  for (const x of [-21, 21]) k.box(0.35, 0.08, 15.4, '#ecebe4', x, 1.48, 9, { b: 'trim' });
  k.box(0.35, 0.08, 15.0, '#ecebe4', 0, 1.48, 9, { b: 'trim' });
  k.torus(4.2, 0.3, '#ecebe4', 0, 1.5, 9, { rx: Math.PI / 2, b: 'trim', seg: 26 });
  // 篮球架
  k.cyl(0.58, 0.72, 12.0, 8, '#3b4247', 0, 6.8, 22.0, { b: 'metal' });
  k.box(7.6, 5.0, 0.8, '#e7e4db', 0, 13.4, 22.4, { b: 'trim' });
  k.torus(1.7, 0.3, '#d9822b', 0, 11.8, 23.5, { rx: Math.PI / 2, b: 'metal', seg: 18 });
  // 场内高杆灯 × 2
  for (const s of [-1, 1]) {
    k.cyl(0.55, 0.7, 22.0, 8, '#3b4247', s * 29.0, 12.0, 20.0, { b: 'metal' });
    k.box(3.0, 1.8, 2.0, '#30363b', s * 29.0, 23.0, 20.0, { b: 'metal' });
    k.neonSphere(1.45, 0xffc857, s * 29.0, 23.0, 21.2, { lo: true });
  }
  return name;
}
BUILDERS.prison = buildPrison;

// ----------------------------------------------------------------------------
// 二十五、军营 / 卫戍区：military —— 营房 + 旗台 + 岗亭 + 营门 + 哨塔 + 沙袋
// ----------------------------------------------------------------------------
function buildMilitary(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '北境卫戍区').slice(0, 12);
  const olive = '#8d8b5f', oliveLight = '#9a9673', oliveDark = '#5d5537', roofCol = '#4d5a3f', cream = '#d8cfae', gold = '#e8c16b', sand = '#b8a57a';
  // 营区地面
  k.box(104, 0.8, 66, '#8c917a', 0, 0.4, 2, { b: 'trim' });
  k.box(52, 0.6, 24, '#b5b1a0', 0, 0.55, 15, { b: 'trim' });
  for (const x of [-10, 10]) k.box(0.35, 0.08, 22, '#e9e5d4', x, 0.98, 15, { b: 'trim' });
  k.torus(4.2, 0.3, '#e9e5d4', 0, 1.0, 15, { rx: Math.PI / 2, b: 'trim', seg: 24 });
  k.box(20, 0.08, 0.35, '#e9e5d4', 0, 0.98, 15, { b: 'trim' });

  // ===== 主营房（66 × 22，z -22..0，y 0.8..28.8）=====
  k.box(66, 28, 22, olive, 0, 0.8 + 14, -11);
  k.box(67, 5.4, 23, oliveDark, 0, 3.6, -11, { b: 'trim' });
  k.box(67.2, 1.2, 23.2, cream, 0, 7.2, -11, { b: 'trim' });
  for (const yLine of [18.0]) k.box(67.2, 1.2, 23.2, cream, 0, yLine, -11, { b: 'trim' });
  for (const cx of [-32.8, -22, -11, 11, 22, 32.8]) k.box(2.0, 27.4, 1.4, cream, cx, 14.4, 0.5, { b: 'trim' });
  // 两排营房窗
  for (const y of [13.0, 22.3]) {
    for (const wx of [-26.9, -18.4, -9.9, 9.9, 18.4, 26.9]) {
      k.frontWindow(wx, y, 0, 5.6, 5.6, { frame: cream, frameW: 1.4, mat: (wx + y) % 3 ? 'warm' : 'cool', cols: 2, rows: 1, sill: true });
    }
  }
  // 营房大门 + 门廊 + 星徽
  k.door(0, 0, 7.4, 14.4, { y0: 0.9, frame: cream, mat: 'warm', rows: 2, handle: gold });
  k.box(15, 1.4, 5.4, oliveDark, 0, 18.0, 2.2, { b: 'trim' });
  for (const s of [-1, 1]) k.box(1.3, 16.4, 1.3, oliveDark, s * 5.8, 9.6, 3.8, { b: 'trim' });
  k.box(18.6, 0.8, 5.8, cream, 0, 18.8, 2.2, { b: 'trim' });
  k.cyl(2.5, 2.5, 1.0, 16, oliveDark, 0, 20.6, 0.6, { rx: Math.PI / 2, b: 'trim' });
  {
    const star = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? 0.62 : 1.65;
      star.push([Math.cos(a) * rr, 20.6 + Math.sin(a) * rr]);
    }
    k.extrude(star, 0.7, '#c9392d', 0, 0, 1.0, { b: 'trim' });
  }
  // 屋顶（屋脊沿 X）+ 山墙
  gableRoofX(k, 70, 28, 8.5, roofCol, 0, 28.8, -11, { strips: 6, ridgeCol: '#3c4832', eaveCol: cream });

  // ===== 军械库 / 附属营房（x=33..51，z -20..0）=====
  k.box(18, 18, 20, oliveLight, 42, 9.8, -10);
  k.box(19.4, 1.4, 21.4, roofCol, 42, 19.4, -10, { b: 'trim' });
  k.box(19.8, 2.2, 21.8, cream, 42, 21.0, -10, { b: 'trim' });
  k.box(19.8, 0.8, 21.8, oliveDark, 42, 22.2, -10, { b: 'trim' });
  k.door(44, 0, 7.4, 12.4, { y0: 0.9, frame: cream, mat: 'warm', glass: false, col: oliveDark, double: false });
  k.frontWindow(37, 11, 0, 5.2, 5.0, { frame: cream, frameW: 1.6, mat: 'warm', cols: 2, rows: 1, sill: true });

  // ===== 哨塔（左后 x=-42, z=-18）=====
  {
    const tx = -42, tz = -18;
    k.box(9.5, 30, 9.5, olive, tx, 15, tz);
    for (const y of [10, 20, 29]) k.box(10.1, 1.1, 10.1, cream, tx, y, tz, { b: 'trim' });
    k.box(11.4, 1.4, 11.4, oliveDark, tx, 30.7, tz, { b: 'trim' });
    for (const y of [19, 25]) k.frontWindow(tx, y, tz + 4.78, 2.6, 3.8, { frame: oliveDark, frameW: 1.0, mat: 'cool', cols: 1, rows: 1, sill: false });
    k.box(10.8, 8.0, 10.8, oliveLight, tx, 34.0, tz);
    k.frontWindow(tx, 34.6, tz + 5.43, 7.6, 4.2, { frame: oliveDark, frameW: 1.4, mat: 'cool', cols: 2, rows: 1, sill: false });
    k.sideWindow(1, tx + 5.4, 34.6, tz, 7.2, 4.2, { frame: oliveDark, frameW: 1.4, mat: 'cool', cols: 2 });
    hipRoof(k, 7.4, 7.4, 4.4, roofCol, tx, 38.0, tz, { eaveCol: cream, finial: gold });
    for (const s of [-1, 1]) k.box(0.45, 30, 0.45, oliveDark, tx + 4.8 + s * 0.9, 16.0, tz + 4.9, { b: 'metal' });
    for (let i = 0; i < 8; i++) k.box(2.4, 0.4, 0.4, oliveDark, tx + 4.8, 3.0 + i * 3.6, tz + 4.9, { b: 'metal' });
  }

  // ===== 旗台（操场中央 z=+23）=====
  k.box(14, 1.6, 10, '#cfc8b0', 0, 0.8, 23, { b: 'trim' });
  k.box(10.4, 1.4, 7.2, '#dcd5bf', 0, 2.0, 23, { b: 'trim' });
  k.cyl(0.5, 0.68, 50.0, 8, '#e8e2d3', 0, 27.7, 23, { b: 'metal' });
  k.sphere(1.25, gold, 0, 53.5, 23, { b: 'metal' });
  k.flag(7.0, 46.8, 23, 13.4, 9.2);

  // ===== 营门：矮墙 + 砖柱 + 门柱 + 门楣招牌 + 岗亭 × 2 =====
  for (const s of [-1, 1]) {
    k.box(39, 7.5, 3.0, olive, s * 28.5, 4.25, 32, { b: 'trim' });
    k.box(39.4, 0.9, 3.6, cream, s * 28.5, 8.4, 32, { b: 'trim' });
    for (const px of [21, 33, 45]) {
      k.box(3.6, 11.5, 4.2, oliveLight, s * px, 6.25, 32, { b: 'trim' });
      k.box(4.4, 1.0, 5.0, cream, s * px, 12.4, 32, { b: 'trim' });
      k.sphere(1.45, gold, s * px, 14.0, 32, { b: 'metal' });
    }
    // 门柱
    k.box(6.2, 14, 6.2, oliveLight, s * 9.5, 7.4, 32, { b: 'trim' });
    k.box(7.2, 1.2, 7.2, cream, s * 9.5, 15.2, 32, { b: 'trim' });
    // 岗亭
    const gx = s * 16.6;
    k.box(6.8, 8.8, 6.8, oliveLight, gx, 5.2, 33.6, { b: 'trim' });
    k.box(7.8, 1.0, 7.8, roofCol, gx, 9.9, 33.6, { b: 'trim' });
    k.box(8.4, 0.7, 8.4, cream, gx, 10.6, 33.6, { b: 'trim' });
    k.winBox(3.2, 2.6, 0.7, 'cool', gx, 6.3, 36.95);
    k.box(4.0, 0.6, 1.0, oliveDark, gx, 7.8, 37.0, { b: 'trim' });
    k.box(1.0, 8.8, 0.9, cream, gx - s * 2.8, 5.2, 37.04, { b: 'trim' });
    k.cyl(0.24, 0.32, 1.8, 6, oliveDark, gx, 11.6, 33.6, { b: 'metal' });
    k.neonSphere(1.15, 0xffc857, gx, 12.75, 33.6, { lo: true });
  }
  // 门楣招牌（横跨营门）
  facadeSign(k, name, 26, 5.4, 0, 20.2, 33.4, 'military', {
    sub: 'GARRISON · 卫戍区', res: 768, frameCol: '#232815', capCol: '#cfbc72',
  });
  for (const s of [-1, 1]) k.box(2.2, 4.2, 2.2, oliveDark, s * 11.0, 14.2, 32.4, { b: 'trim' });

  // ===== 军用吉普 + 沙袋堆 + 补给箱 =====
  k.car(27.5, 18.5, '#777a4e', { ry: -0.12, y: 0.68, stripe: '#d6cf9f' });
  {
    // 沙袋墙
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
      k.box(6.0, 2.2, 3.2, i % 2 ? sand : '#c2af82', 30.0 + i * 1.8 + row * 0.9, 1.2 + row * 2.1, 29.6, { ry: 0.06 * (i - 1.5), b: 'trim' });
    }
    for (let i = 0; i < 3; i++) k.box(7.6, 3.0, 5.0, i % 2 ? '#b8895a' : '#c99b68', -32.0 + i * 2.0, 2.3 + (i === 1 ? 3.1 : 0), 30.2, { ry: 0.08 * i, b: 'trim' });
    k.box(3.6, 2.2, 3.0, '#d8a25c', -24.0, 1.8, 30.8, { b: 'trim' });
  }
  // 两棵松树 + 灌木
  k.tree(-28.0, 28.8, 20, { kind: 'pine', col: '#35674a' });
  k.tree(28.5, 28.8, 19, { kind: 'pine', col: '#2f5d43' });
  k.shrub(-42, 30.0, 4.0, { col: '#557a52' });
  k.shrub(43, 29.5, 4.0, { col: '#5a8055' });
  return name;
}
BUILDERS.military = buildMilitary;

// ----------------------------------------------------------------------------
// 二十六、社区急救站：clinic —— 小而全：玻璃窗 + 红白雨棚 + 立体红十字 + 救护车
// ----------------------------------------------------------------------------
function buildClinic(k, spec, seed) {
  const name = (String(spec.name || '').trim() || '社区急救站').slice(0, 12);
  const white = '#f4faf9', teal = '#2c8c93', tealDark = '#1d6970', red = '#d9382e', gold = '#e8c16b', frame = '#f7fbfb';
  const front = 7;

  // 主体（58 × 32，z -25..+7，y 0.8..24.8）
  k.box(58, 24, 32, white, 0, 0.8 + 12, -9);
  k.box(59, 4.8, 33, teal, 0, 3.2, -9, { b: 'trim' });
  k.box(59.4, 1.0, 33.4, '#e8f5f5', 0, 5.9, -9, { b: 'trim' });
  k.box(62, 3.4, 36, teal, 0, 26.5, -9, { b: 'trim' });
  k.box(62.8, 0.8, 36.8, '#e8f5f5', 0, 28.5, -9, { b: 'trim' });
  k.box(59, 1.4, 33, '#cfe1e3', 0, 28.0, -9, { b: 'trim' });
  for (const s of [-1, 1]) k.box(2.2, 22, 1.4, teal, s * 27.4, 14.0, front + 0.6, { b: 'trim' });

  // 落地窗 × 2 + 窗台花箱 + 侧窗
  for (const s of [-1, 1]) {
    k.frontWindow(s * 16.6, 12.4, front, 13.6, 12.4, {
      frame, frameW: 2.2, mat: 'cool', cols: 2, rows: 2, sill: true, flower: true, flowers: 5,
    });
    for (const z of [-4, -15]) k.sideWindow(s, s * 29, 13.0, z, 9.4, 10.6, { frame, frameW: 1.8, mat: 'cool', cols: 2 });
  }

  // 入口门 + 雨棚（白板 + 红色檐边 + 小十字）+ 立柱 + 台阶
  k.door(0, front, 10.6, 16.8, { y0: 0.9, frame: tealDark, mat: 'warm', rows: 2, handle: gold });
  k.box(25, 1.8, 9.6, '#f4faf9', 0, 20.8, front + 4.8, { b: 'trim' });
  k.box(25.6, 2.4, 1.3, red, 0, 20.8, front + 9.7, { b: 'trim' });
  k.box(25.6, 0.6, 1.5, '#ffffff', 0, 22.1, front + 9.7, { b: 'trim' });
  for (const s of [-1, 1]) {
    k.cyl(0.62, 0.74, 19.8, 8, frame, s * 10.6, 10.8, front + 8.8, { b: 'trim' });
    k.box(2.6, 1.1, 2.6, red, s * 10.6, 20.2, front + 8.8, { b: 'trim' });
  }
  // 雨棚正面的小红十字
  k.box(4.2, 1.4, 0.8, '#ffffff', 0, 20.8, front + 10.45, { b: 'trim' });
  k.box(1.4, 4.2, 0.8, '#ffffff', 0, 20.8, front + 10.45, { b: 'trim' });
  k.stairs(0, front + 0.1, 14, 0.8, { steps: 1, depth: 3.2, col: '#cfdfe1' });
  k.box(8.8, 0.22, 3.2, '#5f9a94', 0, 1.16, front + 3.4, { b: 'trim' });

  // 主招牌（檐口上）
  facadeSign(k, name, 36, 5.2, 0, 26.7, front + 2.7, 'clinic', {
    sub: 'COMMUNITY FIRST-AID · 24H', res: 768, frameCol: '#15565c', capCol: gold,
  });

  // 屋顶立体红十字 + 白盘
  k.box(10, 9.4, 3.2, tealDark, 0, 33.2, 2.6, { b: 'trim' });
  k.cyl(7.8, 7.8, 1.3, 22, '#f7fbfb', 0, 44.6, 2.4, { rx: Math.PI / 2, b: 'trim' });
  k.neonBox(4.0, 12.4, 1.5, red, 0, 44.6, 4.0);
  k.neonBox(12.4, 4.0, 1.5, red, 0, 44.6, 4.0);
  // 屋顶空调 + 通风帽
  k.acUnit(-18, 28.6, -13, 'front', { col: '#e9e6df' });
  k.cyl(1.0, 1.3, 3.4, 8, '#8b918f', 15, 30.4, -16, { b: 'metal' });
  k.cone(1.8, 1.2, 8, teal, 15, 32.7, -16, { b: 'trim' });

  // 救护车泊位 + 救护车 + 车道
  k.box(21, 0.5, 18.6, '#4c5660', 19.0, 0.35, 31.0, { b: 'trim' });
  for (const x of [8.8, 29.2]) k.box(0.5, 0.1, 17.6, '#f1eee4', x, 0.66, 31.0, { b: 'trim' });
  k.car(19.0, 30.6, '#f7f8f6', {
    type: 'van', ry: 0, y: 0.58, stripe: red, cross: true, lightbar: true,
    lightRed: red, lightBlue: 0x3b8bff,
  });

  // 花园 / 长椅 / 树
  k.planter(-20.5, 28.0, 15, 5.6);
  k.box(9.0, 0.9, 3.4, '#b98a5c', -20.5, 4.4, 33.0, { b: 'trim' });
  k.box(9.0, 0.8, 1.0, '#8a5a3c', -20.5, 6.7, 34.5, { b: 'trim' });
  for (const ux of [-3.4, 3.4]) k.box(1.0, 4.0, 3.2, '#5b3d29', -20.5 + ux, 2.1, 33.0, { b: 'metal' });
  k.tree(-27.0, 29.0, 14, { kind: 'round', col: '#5b9058' });
  k.shrub(-29.0, 35.0, 3.6, { col: '#558753' });
  k.shrub(-12.0, 36.0, 2.8, { col: '#5a8c55' });
  // 门侧花钵
  for (const s of [-1, 1]) {
    k.cyl(2.6, 2.0, 4.2, 10, '#d6e7e8', s * 8.6, 2.1, front + 4.2, { b: 'trim' });
    k.ico(3.1, '#4f7d49', s * 8.6, 6.9, front + 4.2, { lo: true });
    k.sphere(0.95, FLOWER_COLORS[(seed + (s > 0 ? 1 : 4)) % FLOWER_COLORS.length], s * 8.6, 8.7, front + 4.9, { lo: true });
  }
  return name;
}
BUILDERS.clinic = buildClinic;


// ----------------------------------------------------------------------------
// 七、统一构建入口
// ----------------------------------------------------------------------------
// 后续新增建筑类型：实现 buildXxx 后执行 BUILDERS.xxx = buildXxx 即可被自动调度

/**
 * 构建一栋 3D 建筑。
 * @param {object} spec { arch, instKind, kind, name, industryKey, id, x, y, yaw, variant/style, ... }
 * @returns {null | { group, arch, winMats, nightMats, height, labelY, footprint: {w,d}, drawCalls, meshes }}
 */
export function buildArchitecture3D(spec = {}) {
  const s = spec && typeof spec === 'object' ? spec : {};
  const resolved = resolveArch(s);
  if (resolved === 'outdoor') return null;
  const builder = BUILDERS[resolved];
  const arch = builder ? resolved : 'house';
  const kit = new Kit(s, arch);
  (builder || buildHouse)(kit, s, kit.seed);
  const group = kit.finalize();
  if (arch === 'prison') group.scale.set(2.25, 1.35, 2.25);
  group.updateMatrixWorld(true);

  // 在设置 group.position / rotation 之前量取本地包围盒（x 宽 / z 深 / y 高）
  const box = new THREE.Box3().setFromObject(group);
  const round2 = (v) => Math.round(v * 100) / 100;
  const height = round2(Math.max(0.01, box.max.y));
  const footprint = { w: round2(Math.max(1, box.max.x - box.min.x)), d: round2(Math.max(1, box.max.z - box.min.z)) };
  const labelY = round2(height + 10);

  group.position.set(Number(s.x) || 0, 0, Number(s.y) || 0);
  group.rotation.y = -(Number(s.yaw) || 0);
  group.updateMatrixWorld(true);
  group.userData = { arch, buildingId: s.id ?? null, height, labelY, footprint, bounds: { min: box.min.toArray(), max: box.max.toArray() } };

  let drawCalls = 0;
  group.traverse((o) => { if (o.isMesh) drawCalls++; });

  return {
    group,
    arch,
    winMats: kit.winMats,
    nightMats: kit.nightMats,
    height,
    labelY,
    footprint,
    drawCalls,
    meshes: drawCalls,
  };
}

