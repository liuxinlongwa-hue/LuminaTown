import {GOODS_PRICES} from './public/economy.mjs'
// 拾光城 360 行垂直行业蓝图引擎
// 铁律：名称、原料、产出、库存、客群画像、结算公式 100% 同源强绑定，杜绝“开烘焙店卖木材 / 开画廊做面包”！

const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);

const PREFIXES = [
  '拾光', '星河', '清风', '云溪', '南岸', '青禾', '北辰', '望山',
  '揽月', '沐阳', '松风', '远航', '锦程', '明澈', '素禾', '景澜',
  '云端', '天际', '朝露', '晚风', '青杉', '白鹭', '江畔', '山海',
  '宏远', '北山', '鲁班', '兴旺', '华茂', '金石',
];

function restaurant(key, label, inputs, defaultPrice, hours) {
  return {
    key, label, category:'食品餐饮', mode:'service', baseKind:3, inputs, product:label,
    defaultPrice, hours, upkeep:10, capacity:8, job:'小吃厨师', skill:'烹饪', retail:'meal',
    audienceLabel:'有用餐需求的居民', services:[label], suffixes:[label],
    matchScore:p=>p.food<65?2.4:0.65,
  };
}

function clothing(key,label,sex,styles) {
  return {
    key, label, category:'时尚穿搭', mode:'service', baseKind:3, inputs:['衣物'], product:label+'成衣',
    defaultPrice:GOODS_PRICES.衣物, hours:[540,1230], upkeep:8, capacity:6, job:'服装店员', skill:'社交', retail:'clothing', styles,
    audienceLabel:sex==='男'?'男装顾客':'女装顾客', services:['选购'+label], suffixes:[label+'店'],
    matchScore:p=>p.age>=12&&p.sex===sex ? ((p.wardrobe?.length||0)<5?2.6:1.1) : .3,
  };
}

export const INDUSTRY_CATALOG = {
  // === 一、真实工业供应链（B2B 强绑定，原煤 → 钢材 → 建材/基建，木材 → 家具） ===
  coal_mine: {
    key: 'coal_mine', label: '煤炭采选业', category: '基础工业', mode: 'factory', baseKind: 4,
    inputs: [], product: '原煤', defaultPrice: 14, upkeep: 16, capacity: 8, job:'矿工', skill:'机械',
    audienceLabel: '钢铁厂、建材厂等工业下游客户',
    services: ['原煤开采', '精煤洗选', '工业燃料直供'],
    suffixes: ['煤矿', '煤业基地', '矿业公司', '能源煤厂'],
    matchScore: () => 0.1,
  },
  hardware_store: {
    key:'hardware_store', label:'五金工具', category:'轻工制造', mode:'factory', baseKind:5,
    inputs:['钢材','木材'], product:'五金工具', defaultPrice:GOODS_PRICES.五金工具, upkeep:8, capacity:6,
    hours:[510,1120], job:'五金技工', skill:'机械', retail:'tool',
    audienceLabel:'工匠、维修工与农林矿业从业者', services:['锤、斧、镐与农用工具'], suffixes:['五金工具铺'],
    matchScore:p=>p.age>=18&&!p.bag?.五金工具 ? (/工匠|维修|农场|矿工|技工|伐木/.test(p.job)?3.2:.9) : .1,
  },
  menswear:clothing('menswear','男装','男',[['工装夹克','#526555'],['深灰西装','#323f57'],['牛仔外套','#4073a3'],['条纹衬衫','#76958c'],['立领外套','#876a54']]),
  womenswear:clothing('womenswear','女装','女',[['针织开衫','#b46681'],['浅色风衣','#c19d78'],['深紫外套','#795c88'],['碎花裙','#d88d99'],['湖蓝衬衫','#5391a5']]),
  shaxian:restaurant('shaxian','沙县小吃',['面粉','蔬菜','猪肉'],18,[570,1320]),
  hulatang:restaurant('hulatang','洛阳胡辣汤',['面粉','蔬菜','牛肉'],12,[420,710]),
  beef_soup:restaurant('beef_soup','洛阳牛肉汤',['面粉','牛肉'],18,[420,840]),
  barbecue:restaurant('barbecue','东北大腰子烤串',['猪肉','蔬菜'],35,[990,1410]),
  steel_mill: {
    key: 'steel_mill', label: '钢铁冶炼业', category: '基础工业', mode: 'factory', baseKind: 5,
    inputs: ['原煤'], product: '钢材', defaultPrice: 28, upkeep: 22, capacity: 8,
    audienceLabel: '建材厂、工坊、市政基建项目',
    services: ['特钢冶炼', '建筑螺纹钢', '工业型材定制'],
    suffixes: ['钢铁厂', '特钢厂', '冶金制造厂', '重工钢厂'],
    matchScore: () => 0.1,
  },
  building_mat: {
    key: 'building_mat', label: '新型建材制造', category: '基础工业', mode: 'factory', baseKind: 5,
    inputs: ['钢材', '木材'], product: '建材', defaultPrice: 34, upkeep: 18, capacity: 8,
    audienceLabel: '市政基建、房产开发商、维修工程',
    services: ['装配式建材', '环保混凝土', '建筑门窗型材'],
    suffixes: ['建材厂', '新型材料厂', '建筑构件厂', '玻璃建材厂'],
    matchScore: () => 0.1,
  },
  woodwork: {
    key: 'woodwork', label: '木器家具制造', category: '轻工制造', mode: 'factory', baseKind: 5,
    inputs: ['木材'], product: '家具', defaultPrice: GOODS_PRICES.家具, upkeep: 12, capacity: 6,
    audienceLabel: '新房业主、超市、民宿与办公楼',
    services: ['实木家具定制', '原木家居', '榫卯工艺木器'],
    suffixes: ['木器厂', '实木家具坊', '木业工坊', '家居制造厂'],
    matchScore: () => 0.2,
  },
  bakery: {
    key: 'bakery', label: '手工烘焙业', category: '食品餐饮', mode: 'factory', baseKind: 3,
    inputs: ['面粉', '鸡蛋'], product: '面包', defaultPrice: 12, upkeep: 10, capacity: 10,
    audienceLabel: '全年龄段居民早餐、下午茶、超市供货',
    services: ['现烤欧包', '生日蛋糕定制', '早安吐司'],
    suffixes: ['烘焙美学馆', '现烤面包房', '手工烘焙坊', '麦香烘焙店'],
    matchScore: p => (p.food < 65 ? 2.2 : 1.0),
  },
  vehicle_dealer: {
    key: 'vehicle_dealer', label: '综合车行与出行馆', category: '出行交通', mode: 'service', baseKind: 4,
    inputs: [], product: '车辆与童车', defaultPrice: 48, upkeep: 16, capacity: 10,
    audienceLabel: '通勤上班族、有娃家庭（婴儿车）、机车与汽车买家',
    services: ['汽车/电动车选购', '摩托与三轮车', '城市自行车', '婴儿推车专柜'],
    suffixes: ['综合车行', '出行生活馆', '汽摩与童车城', '智行车业中心'],
    matchScore: (p, w) => {
      const hasBaby = (w?.people || []).some(c => !c.dead && c.age < 3 && c.parents?.includes(p.id));
      return (hasBaby ? 2.1 : 0) + ((p.cash || 0) >= 160 ? 1.5 : 0.7);
    },
  },
  fashion_store: {
    key: 'fashion_store', label: '潮流服装与穿搭馆', category: '时尚穿搭', mode: 'service', baseKind: 3,
    inputs: [], product: '时装成衣', defaultPrice: 36, upkeep: 12, capacity: 10,
    audienceLabel: '注重形象穿搭、约会相亲、商务通勤的全城居民',
    services: ['商务西装定制', '法式碎花裙', '质感风衣大衣', '潮流卫衣与运动装'],
    suffixes: ['服装买手馆', '穿搭美学店', '衣橱精品店', '时髦制衣坊'],
    matchScore: p => ((p.wardrobe?.length || 1) < 5 ? 1.9 : 1.1) + (p.date ? 0.8 : 0) + ((p.cash || 0) >= 80 ? 0.6 : 0),
  },
  dried_fruit: {
    key: 'dried_fruit', label: '果干零食加工', category: '食品餐饮', mode: 'factory', baseKind: 4,
    inputs: ['水果'], product: '果干', defaultPrice: 10, upkeep: 10, capacity: 6,
    audienceLabel: '超市、零食爱好者、伴手礼买家',
    services: ['低温冻干果脯', '手工蜜饯', '礼盒零食'],
    suffixes: ['果干工坊', '鲜果零食屋', '手作果脯厂'],
    matchScore: () => 0.6,
  },
  pet_feed: {
    key: 'pet_feed', label: '宠物营养食品', category: '宠物经济', mode: 'factory', baseKind: 6,
    inputs: ['面粉', '蔬菜'], product: '宠物粮', defaultPrice: GOODS_PRICES.宠物粮, upkeep: 10, capacity: 6,
    audienceLabel: '宠物店与全城养宠居民',
    services: ['天然犬猫粮', '宠物冻干零食'],
    suffixes: ['宠粮工坊', '宠物营养厂'],
    matchScore: () => 0.2,
  },

  // === 二、浪漫休闲娱乐（强客群定位） ===
  private_cinema: {
    key: 'private_cinema', label: '私人影院', category: '浪漫休闲', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 36, upkeep: 14, capacity: 6,
    audienceLabel: '情侣约会、网恋奔现、年轻人观影',
    services: ['情侣包厢观影', '经典老片点播', '浪漫零食套餐'],
    suffixes: ['私人影院', '点播影咖', '星空影院', '光影包厢馆'],
    matchScore: p => (p.partner != null ? 3.2 : (p.age >= 18 && p.age <= 36 ? 1.8 : 0.4)),
  },
  ktv: {
    key: 'ktv', label: '量贩 KTV', category: '浪漫休闲', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 34, upkeep: 16, capacity: 10,
    audienceLabel: '朋友聚会、下班解压、年轻人团建',
    services: ['欢唱包厢', '聚会果盘酒水', '夜场嗨唱'],
    suffixes: ['量贩KTV', '音乐欢唱会所', '派对KTV'],
    matchScore: p => (p.age >= 18 && p.age <= 42 ? 2.0 : 0.6) * (p.mood < 65 ? 1.5 : 1.0),
  },
  script_kill: {
    key: 'script_kill', label: '剧本杀 / 桌游馆', category: '浪漫休闲', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 30, upkeep: 11, capacity: 8,
    audienceLabel: '年轻社交、单身破冰、推理爱好者',
    services: ['实景推理本', '情感沉浸本', '桌游社交局'],
    suffixes: ['剧本杀体验馆', '实景推理社', '桌游社交空间'],
    matchScore: p => (p.age >= 16 && p.age <= 34 ? 2.4 : 0.3),
  },
  livehouse: {
    key: 'livehouse', label: 'Livehouse / 精酿酒馆', category: '浪漫休闲', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 38, upkeep: 15, capacity: 12,
    audienceLabel: '音乐爱好者、夜间微醺社交人群',
    services: ['现场乐队演出', '精酿鲜啤', '深夜微醺小食'],
    suffixes: ['Livehouse', '精酿小酒馆', '音乐酒馆'],
    matchScore: (p, w) => (p.age >= 20 ? 1.6 : 0) * ((w.t % 1440) >= 1080 || (w.t % 1440) < 120 ? 2.2 : 0.7),
  },

  // === 三、丽人美业与健康养生（性别/年龄强画像） ===
  nail_salon: {
    key: 'nail_salon', label: '美甲美睫沙龙', category: '丽人美业', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 32, upkeep: 10, capacity: 5,
    audienceLabel: '爱美女性居民、约会前精致装扮',
    services: ['精致穿戴甲', '日式美睫', '手部护理SPA'],
    suffixes: ['美甲美睫沙龙', '指尖美学馆', '轻奢美甲屋'],
    matchScore: p => (p.sex === '女' && p.age >= 18 ? 3.5 : 0.15),
  },
  yoga_studio: {
    key: 'yoga_studio', label: '瑜伽普拉提馆', category: '丽人健康', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 28, upkeep: 11, capacity: 8,
    audienceLabel: '女性白领、健身与塑形爱好者',
    services: ['普拉提私教', '空中瑜伽', '肩颈拉伸课'],
    suffixes: ['瑜伽普拉提馆', '形体美学空间', '女子健身会所'],
    matchScore: p => (p.sex === '女' ? 2.5 : 0.5) * (p.hobby === '健身运动' ? 2.0 : 1.0),
  },
  spa_bath: {
    key: 'spa_bath', label: '汤泉洗浴 / 中医养生', category: '健康养生', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 40, upkeep: 16, capacity: 12,
    audienceLabel: '工作疲惫者、中老年养生与周末放松人群',
    services: ['温泉汤池', '中医推拿理疗', '足道舒缓'],
    suffixes: ['汤泉洗浴中心', '中医推拿养生馆', '静心温泉会馆'],
    matchScore: p => (p.energy < 55 ? 2.8 : 1.0) * (p.age >= 26 ? 1.5 : 0.6),
  },
  clinic_dental: {
    key: 'clinic_dental', label: '眼科口腔专科诊所', category: '医疗健康', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 45, upkeep: 16, capacity: 6,
    audienceLabel: '口腔护理、视力检查与健康体检人群',
    services: ['超声波洁牙', '视力矫正检查', '基础牙科护理'],
    suffixes: ['眼科口腔诊所', '齿科美学中心', '视光健康馆'],
    matchScore: p => (p.health < 75 ? 2.5 : 0.8),
  },

  // === 四、餐饮与商务社交空间 ===
  coffee_shop: {
    key: 'coffee_shop', label: '精品手冲咖啡馆', category: '餐饮社交', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 22, upkeep: 10, capacity: 10,
    audienceLabel: '商务洽谈、创业聊合作、自由职业与学生自习',
    services: ['单品手冲咖啡', '商务洽谈雅座', '轻食简餐'],
    suffixes: ['手冲咖啡馆', '咖啡烘焙空间', '商务咖啡厅'],
    matchScore: p => (p.age >= 18 ? 1.8 : 0.8) * (/老板|职员|工程师|教师|学生/.test(p.job || '') ? 1.6 : 1.0),
  },
  tea_house: {
    key: 'tea_house', label: '新中式茶室', category: '餐饮社交', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 28, upkeep: 10, capacity: 8,
    audienceLabel: '谈生意、老友品茗、静心会客人群',
    services: ['古树普洱品鉴', '安静棋牌茶室', '围炉煮茶'],
    suffixes: ['茶室', '茶空间', '茗茶雅座'],
    matchScore: p => (p.age >= 28 ? 2.2 : 0.7) * ((p.cash || 0) >= 120 ? 1.4 : 0.8),
  },
  private_kitchen: {
    key: 'private_kitchen', label: '私房菜 / 特色饭店', category: '食品餐饮', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 32, upkeep: 14, capacity: 12,
    audienceLabel: '家庭聚餐、朋友请客、吃货探店',
    services: ['招牌私房菜', '炭火火锅', '特色风味套餐'],
    suffixes: ['私房菜', '特色饭店', '火锅酒馆', '生态餐厅'],
    matchScore: p => (p.food < 70 ? 2.4 : 1.2),
  },

  // === 五、文化艺术与兴趣圈层 ===
  art_gallery: {
    key: 'art_gallery', label: '当代画廊 / 艺术空间', category: '文化艺术', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 30, upkeep: 12, capacity: 8,
    audienceLabel: '文艺青年、高学历、摄影与艺术鉴赏人群',
    services: ['当代油画展', '艺术品鉴赏与收藏', '美学沙龙'],
    suffixes: ['当代画廊', '艺术美术馆', '策展空间'],
    matchScore: p => ((p.interests?.阅读 || 0) >= 3 || p.hobby === '摄影探店' || p.hobby === '读书写作' ? 3.2 : 0.5),
  },
  bookstore: {
    key: 'bookstore', label: '独立书吧 / 花艺琴行', category: '文化艺术', mode: 'service', baseKind: 4,
    inputs: [], product: null, defaultPrice: 20, upkeep: 9, capacity: 10,
    audienceLabel: '学生、读书写作爱好者、文艺消费者',
    services: ['独立精选图书', '静读自习席', '手作花艺与音乐课'],
    suffixes: ['独立书吧', '花艺甜品屋', '琴行与排练室', '买手集合店'],
    matchScore: p => (p.hobby === '读书写作' || p.job === '学生' || p.job === '教师' ? 2.8 : 0.9),
  },

  // === 六、写字楼与现代商务专业服务 ===
  office_tower: {
    key: 'office_tower', label: '商务大厦 / 写字楼', category: '商务办公', mode: 'service', baseKind: 5,
    inputs: [], product: null, defaultPrice: 58, upkeep: 20, capacity: 20,
    audienceLabel: '入驻企业、白领通勤、商务合作方',
    services: ['甲级办公租赁', '共享会议中心', '企业商务物业'],
    suffixes: ['商务大厦', '写字楼', '创投大厦', '商业中心'],
    matchScore: p => (/老板|职员|工程师|审批|监察/.test(p.job || '') ? 2.0 : 0.5),
  },
  tech_studio: {
    key: 'tech_studio', label: '科技 / 传媒 / 设计工作室', category: '专业服务', mode: 'service', baseKind: 5,
    inputs: [], product: null, defaultPrice: 44, upkeep: 15, capacity: 10,
    audienceLabel: '需要宣传、装修、软件或法律财税的企业与创业者',
    services: ['数字传媒策划', '品牌软装设计', '软件开发与咨询'],
    suffixes: ['科技工作室', '数字传媒中心', '设计工作室', '法律咨询所', '会计事务所', '房产售楼部'],
    matchScore: p => ((p.cash || 0) >= 180 ? 1.8 : 0.5),
  },

  // === 七、垂直生活服务 ===
  esports_hub: {
    key: 'esports_hub', label: '电竞潮玩馆', category: '兴趣服务', mode: 'service', baseKind: 3,
    inputs: [], product: null, defaultPrice: 24, upkeep: 12, capacity: 12,
    audienceLabel: '电竞开黑爱好者、年轻玩家组队',
    services: ['高刷电竞五连坐', '同城水友赛', '潮玩手办区'],
    suffixes: ['电竞潮玩馆', '电竞网咖', '玩家俱乐部'],
    matchScore: p => (p.hobby === '电竞开黑' ? 4.0 : (p.age >= 16 && p.age <= 30 ? 1.5 : 0.2)),
  },
  pet_park: {
    key: 'pet_park', label: '宠物乐园 / 汽车精洗', category: '生活服务', mode: 'service', baseKind: 6,
    inputs: [], product: null, defaultPrice: 26, upkeep: 10, capacity: 8,
    audienceLabel: '养宠家庭、有车一族与品质生活居民',
    services: ['宠物洗护寄养', '撸猫互动乐园', '汽车精洗保养'],
    suffixes: ['宠物乐园', '汽车精洗中心', '精品民宿'],
    matchScore: p => (p.age >= 20 ? 1.3 : 0.7),
  },
};

// 营业与消费画像：时段、建议停留、同行方式和结算效果与行业本身同源。
// close 可大于 1440，表示夜场跨过午夜；判断营业请统一走 industryOpen()。
const INDUSTRY_META = {
  vehicle_dealer: { hours:[540,1140], stay:24, companion:'single', effectKey:'vehicle_shop' },
  fashion_store: { hours:[600,1260], stay:30, companion:'single', effectKey:'wardrobe' },
  private_cinema: { hours:[720,1380], stay:70, companion:'couple', effectKey:'cinema', nightlife:true },
  ktv: { hours:[660,1410], stay:80, companion:'friends', effectKey:'karaoke', nightlife:true },
  script_kill: { hours:[660,1380], stay:90, companion:'friends', effectKey:'tabletop', nightlife:true },
  livehouse: { hours:[1020,1410], stay:70, companion:'friends', effectKey:'nightlife', nightlife:true },
  nail_salon: { hours:[570,1170], stay:45, companion:'single', effectKey:'beauty' },
  yoga_studio: { hours:[480,1200], stay:50, companion:'single', effectKey:'wellness' },
  spa_bath: { hours:[600,1320], stay:75, companion:'single', effectKey:'relax' },
  clinic_dental: { hours:[510,1140], stay:35, companion:'single', effectKey:'dental' },
  coffee_shop: { hours:[420,1140], stay:35, companion:'any', effectKey:'cafe' },
  tea_house: { hours:[540,1260], stay:50, companion:'friends', effectKey:'tea' },
  private_kitchen: { hours:[660,1320], stay:60, companion:'family', effectKey:'meal' },
  art_gallery: { hours:[600,1140], stay:45, companion:'couple', effectKey:'culture' },
  bookstore: { hours:[540,1260], stay:45, companion:'any', effectKey:'reading' },
  office_tower: { hours:[540,1080], stay:30, companion:'single', effectKey:'business' },
  tech_studio: { hours:[540,1140], stay:30, companion:'single', effectKey:'consult' },
  esports_hub: { hours:[600,1410], stay:65, companion:'friends', effectKey:'esports', nightlife:true },
  pet_park: { hours:[540,1200], stay:40, companion:'family', effectKey:'pet_care' },
  bakery: { hours:[390,1140], stay:20, companion:'any', effectKey:'meal' },
  dried_fruit: { hours:[540,1200], stay:20, companion:'any', effectKey:'meal' },

  hardware_store: { hours:[510,1120], stay:15, companion:'single', effectKey:'tool' },
  menswear: { hours:[540,1230], stay:25, companion:'single', effectKey:'wardrobe' },
  womenswear: { hours:[540,1230], stay:25, companion:'single', effectKey:'wardrobe' },
  shaxian: { hours:[570,1320], stay:30, companion:'any', effectKey:'meal' },
  hulatang: { hours:[420,710], stay:25, companion:'any', effectKey:'meal' },
  beef_soup: { hours:[420,840], stay:25, companion:'any', effectKey:'meal' },
  barbecue: { hours:[990,1410], stay:45, companion:'friends', effectKey:'meal', nightlife:false },
};

for (const ind of Object.values(INDUSTRY_CATALOG)) {
  const meta = INDUSTRY_META[ind.key];
  if (meta) {
    Object.assign(ind, meta, { customerFacing: true });
    continue;
  }
  // 工厂不接待散客；保留运营时段，避免被误当作购物目的地。
  Object.assign(ind, { hours:[540,1020], stay:0, companion:'none', effectKey:'none', nightlife:false, customerFacing:false });
}

export function industryHours(w, industry) {
  const ind = typeof industry === 'string' ? getIndustry(industry) : industry || getIndustry('coffee_shop');
  let [open, close] = ind.hours || [540, 1020];
  if (ind.nightlife) {
    const active = (w?.policies || []).some(p => p.active && p.since <= w.t && (p.until == null || p.until > w.t) && ['init-night', 'night-eco'].includes(p.id));
    if (active) close += 60;
  }
  return [open, close];
}

export function industryOpen(w, minute, industry) {
  const [open, close] = industryHours(w, industry);
  return close <= 1440 ? minute >= open && minute < close : minute >= open || minute < close - 1440;
}

export const INDUSTRY_KEYS = Object.keys(INDUSTRY_CATALOG);
export const SERVICE_INDUSTRY_KEYS = INDUSTRY_KEYS.filter(k => INDUSTRY_CATALOG[k].mode === 'service');
export const FACTORY_INDUSTRY_KEYS = INDUSTRY_KEYS.filter(k => INDUSTRY_CATALOG[k].mode === 'factory');

export function getIndustry(key) {
  return INDUSTRY_CATALOG[key] || INDUSTRY_CATALOG.coffee_shop;
}

// 根据现有店名精准推断 industryKey（100% 保证“名副其实”）
export function inferIndustryKey(name, kind = 3) {
  const nm = String(name || '');
  if (/五金|工具铺/.test(nm)) return 'hardware_store';
  if (/男装/.test(nm)) return 'menswear';
  if (/女装/.test(nm)) return 'womenswear';
  if (/沙县/.test(nm)) return 'shaxian';
  if (/胡辣汤/.test(nm)) return 'hulatang';
  if (/牛肉汤/.test(nm)) return 'beef_soup';
  if (/大腰子|烤串/.test(nm)) return 'barbecue';
  if (/煤矿|煤业|矿业/.test(nm)) return 'coal_mine';
  if (/钢铁|特钢|冶金/.test(nm)) return 'steel_mill';
  if (/建材|玻璃|混凝土|构件/.test(nm)) return 'building_mat';
  if (/木器|木业|家具|木材/.test(nm)) return 'woodwork';
  if (/烘焙|面包|蛋糕/.test(nm)) return 'bakery';
  if (/果干|果脯|零食/.test(nm)) return 'dried_fruit';
  if (/饲料|宠粮/.test(nm)) return 'pet_feed';
  if (/影院|影咖|光影/.test(nm)) return 'private_cinema';
  if (/KTV|欢唱/.test(nm)) return 'ktv';
  if (/剧本杀|推理|桌游/.test(nm)) return 'script_kill';
  if (/Livehouse|酒馆|精酿|酒吧/.test(nm)) return 'livehouse';
  if (/美甲|美睫|指尖/.test(nm)) return 'nail_salon';
  if (/瑜伽|普拉提|健身|形体/.test(nm)) return 'yoga_studio';
  if (/汤泉|洗浴|养生|推拿|温泉/.test(nm)) return 'spa_bath';
  if (/口腔|眼科|齿科|诊所/.test(nm)) return 'clinic_dental';
  if (/咖啡/.test(nm)) return 'coffee_shop';
  if (/茶室|茶空间|茗茶/.test(nm)) return 'tea_house';
  if (/私房|饭店|火锅|餐厅/.test(nm)) return 'private_kitchen';
  if (/画廊|美术|策展/.test(nm)) return 'art_gallery';
  if (/书吧|书店|花艺|甜品|琴行|买手|编程/.test(nm)) return 'bookstore';
  if (/大厦|写字楼|商务|创投|商业中心/.test(nm)) return 'office_tower';
  if (/科技|传媒|设计|法律|会计|售楼|公司|工作室|数据/.test(nm)) return 'tech_studio';
  if (/电竞|网咖|玩家/.test(nm)) return 'esports_hub';
  if (/宠物|汽车|洗车|民宿|酒店/.test(nm)) return 'pet_park';
  // 兜底按旧 kind 映射
  if (kind === 3) return 'coffee_shop';
  if (kind === 4) return 'nail_salon';
  if (kind === 5) return 'office_tower';
  if (kind === 6) return 'pet_park';
  return 'coffee_shop';
}

// 按指定 industryKey 生成 100% 名副其实且全城不重复的品牌名
export function generateBrandName(industryKey, usedSet = new Set(), flavor = '') {
  const ind = getIndustry(industryKey);
  const tagWord = flavor ? String(flavor).slice(0, 4) : '';
  for (let i = 0; i < 40; i++) {
    const pre = tagWord && i < 6 ? tagWord : pick(PREFIXES);
    const sfx = pick(ind.suffixes);
    const sep = (pre.length <= 2 && sfx.length <= 4 && Math.random() < 0.4) ? '' : '·';
    const name = `${pre}${sep}${sfx}`;
    if (!usedSet.has(name)) { usedSet.add(name); return name; }
  }
  const fallback = `${pick(PREFIXES)}${ind.suffixes[0]}${usedSet.size + 1}号`;
  usedSet.add(fallback);
  return fallback;
}

// 为新开店或转型智能挑选城里最稀缺、或能补齐工业链的行业
export function pickScarceIndustry(w, preferMode = null) {
  const counts = {};
  for (const k of INDUSTRY_KEYS) counts[k] = 0;
  for (const l of (w.plots || [])) {
    if (l.kind < 3 || l.closed) continue;
    const k = l.industryKey || inferIndustryKey(l.name, l.kind);
    counts[k] = (counts[k] || 0) + 1;
  }
  const pool = preferMode === 'factory' ? FACTORY_INDUSTRY_KEYS : preferMode === 'service' ? SERVICE_INDUSTRY_KEYS : INDUSTRY_KEYS;
  // 工业链保底：若全城没有煤矿或钢铁厂，高概率优先补齐
  if (!preferMode || preferMode === 'factory') {
    if ((counts.coal_mine || 0) === 0 && Math.random() < 0.35) return 'coal_mine';
    if ((counts.steel_mill || 0) === 0 && Math.random() < 0.35) return 'steel_mill';
  }
  const sorted = [...pool].sort((a, b) => (counts[a] || 0) - (counts[b] || 0));
  return pick(sorted.slice(0, Math.min(6, sorted.length)));
}

// 计算某居民对某店铺行业的真实契合度（用于客流导向、约会选址、探店推荐）
export function scoreCustomerFit(p, industryKey, w) {
  const ind = getIndustry(industryKey);
  try {
    return Math.max(0.05, Number(ind.matchScore(p, w)) || 0.5);
  } catch {
    return 0.5;
  }
}
