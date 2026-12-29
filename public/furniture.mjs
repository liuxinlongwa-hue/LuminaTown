// 家居与室内装修：默认每户仅一张木床；可在网上或家具店购买，配送到达后摆进房间，住房评分上升。
export const FURNITURE = {
 bed:       { name:'木床',       price:0,   score:0, zone:'卧室', icon:'🛏️' },
 wardrobe:  { name:'衣柜',       price:1290,  score:5, zone:'卧室', icon:'🪟' },
 sofa:      { name:'布艺沙发',   price:2190,  score:6, zone:'客厅', icon:'🛋️' },
 table:     { name:'原木餐桌',   price:1090,  score:5, zone:'餐厅', icon:'🍽️' },
 tv:        { name:'液晶电视',   price:1990,  score:6, zone:'客厅', icon:'📺' },
 bookshelf: { name:'书架',       price:499,  score:4, zone:'书房', icon:'📚' },
 desk:      { name:'书桌',       price:449,  score:4, zone:'书房', icon:'🪑' },
 stove:     { name:'灶台',       price:699,  score:6, zone:'厨房', icon:'🍳' },
 fridge:    { name:'冰箱',       price:1690,  score:5, zone:'厨房', icon:'🧊' },
 washer:    { name:'洗衣机',     price:1490,  score:4, zone:'阳台', icon:'🧺' },
 rug:       { name:'地毯',       price:259,  score:3, zone:'客厅', icon:'🧶' },
 plant:     { name:'盆栽',       price:49,  score:2, zone:'阳台', icon:'🪴' },
 lamp:      { name:'落地灯',     price:139,  score:3, zone:'客厅', icon:'💡' },
 piano:     { name:'钢琴',       price:8800, score:8, zone:'客厅', icon:'🎹' },
}
export const FURNITURE_KEYS = Object.keys(FURNITURE)
export const FURNITURE_STORE_ID = 6     // 工坊/家具店
export const FURNITURE_CHANNELS = { online:{ label:'网上订购', time:45, fee:6, discount:.9 }, store:{ label:'家具店自提', time:15, fee:0, discount:1 } }

export function furniturePrice(key, channel='store') {
  const f=FURNITURE[key]; if(!f) return Infinity
  const ch=FURNITURE_CHANNELS[channel]||FURNITURE_CHANNELS.store
  return Math.round(f.price*ch.discount)+ch.fee
}

/** 取得（必要时初始化）某栋建筑的装修单。旧存档无字段时自动补：默认只有一张床。 */
export function getDeco(w, id) {
  w.homeDeco ??= {}
  let d=w.homeDeco[id]
  if(!d){ d={ items:['bed'], pending:[] }; w.homeDeco[id]=d }
  if(!Array.isArray(d.items)) d.items=['bed']
  if(!d.items.includes('bed')) d.items.unshift('bed')
  if(!Array.isArray(d.pending)) d.pending=[]
  return d
}

/** 住房评分：40 分起步，家具分值累加，封顶 100。 */
export function homeRating(w, id) {
  const d=w.homeDeco?.[id]; let s=40
  for(const k of (d?.items||['bed'])) s+=FURNITURE[k]?.score||0
  if(d?.pending?.length) s += Math.min(4,d.pending.length) // 已下单尚未送达的期待值
  return Math.min(100, s)
}

export function pendingDelivery(w,id){ return getDeco(w,id).pending }
