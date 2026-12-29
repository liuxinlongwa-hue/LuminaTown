import { buildings, houseId, items, weather, lights, isWeekend } from './public/world.mjs'
import { vehiclePose } from './public/geography.mjs'

const day = 1440
const limit = value => Math.round(Math.max(0, Math.min(100, value)))
const awake = p => !p.dead && !p.emergency && !['睡觉', '午睡'].includes(p.action)
const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)
const strength = { 亲历: 100, 目击: 92, 亲耳: 76, 熟人转述: 64, 短视频: 54, 传闻: 32, 推测: 22 }

export function personality(p) {
 const moral = p.moral ?? 65, values = p.values ?? {}, interests = p.interests ?? {}
 const lean = (key, base, spread = 20) => {
  let seed = Math.imul(p.id + 1, 2654435761)
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  return limit(base + ((seed >>> 0) % (2 * spread + 1)) - spread)
 }
 const bold = ['冒险', '冲动', '急躁'].includes(p.trait)
 const kind = p.trait === '热心', selfish = p.trait === '贪心'
 return {
  善意: lean('善意', kind ? 87 : moral),
  同理心: lean('同理心', values.互助 ?? moral),
  道德底线: moral, 冲动: lean('冲动', bold ? 77 : 42),
  欺骗倾向: lean('欺骗', selfish ? 78 : 95 - moral),
  嫉妒: lean('嫉妒', p.emotions?.羡慕 > 45 ? 77 : 46),
  占有欲: lean('占有欲', p.openRelationship ? 22 : 55),
  冒险: lean('冒险', bold ? 78 : p.trait === '胆小' ? 22 : 50),
  责任感: lean('责任感', p.trait === '勤奋' ? 88 : .55 * moral + .45 * (values.进取 ?? 50)),
  野心: lean('野心', values.进取 ?? 50), 懒惰: lean('懒惰', p.trait === '懒散' ? 88 : 95 - (values.进取 ?? 50)),
  自尊: lean('自尊', 55), 宽容: lean('宽容', p.trait === '温和' ? 80 : 52),
  报复心: lean('报复心', bold ? 64 : 35), 社交能力: lean('社交', values.交往 ?? 50),
  耐独处: lean('耐独处', 95 - (values.交往 ?? 50)), 节俭: values.节俭 ?? 50,
  规则意识: lean('规则', moral), 亲密关系开放度: p.age < 18 ? 0 : lean('开放', p.openRelationship ? 82 : 33),
  权威信赖: lean('权威', 60), 陌生人信任: lean('信任', 50 + (interests.社交 ?? 5) * 2)
 }
}

export function canWitness(p, scene, radius = 120) {
 return awake(p) && visible(p,scene,radius)
}

function visible(p, scene, radius) {
 return !p.dead && !['ride', 'drive'].includes(p.journey?.phase) &&
  (p.inside ?? null) === (scene.inside ?? null) && distance(p, scene) <= radius
}

export function witnessChoice(p, subject, roll = Math.random()) {
 if (p.partner === subject.id || subject.parents?.includes(p.id) || /医生|警察|民警|消防/.test(p.job)) return '施救'
 const traits = personality(p)
 const trust = p.rel?.[subject.id]?.trust ?? 0
 const help = Math.max(.08, Math.min(.88, (traits.善意 + traits.同理心 + traits.责任感) / 270 + trust / 250 - .15))
 return roll < help ? '施救' : roll < help + (1 - help) * (traits.社交能力 + traits.野心) / 250 ? '拍摄' : '离开'
}

export function perceive(w, p, cars) {
 const inside = p.inside != null
 const minute = w.t % day
 const dark = !inside && (minute < 360 || minute >= 1140)
 const people = w.people.filter(q => q !== p && visible(q, p, dark ? 70 : 130))
  .sort((a, b) => distance(p, a) - distance(p, b))
 const vehicles = inside ? [] : cars.filter(v => distance(p, v) < 150)
 const shops = inside ? [buildings[p.inside]].filter(Boolean) : buildings.filter(b => distance(p, b) < 150)
 const sounds = []
 if (people.some(q => q.bubble && q.until > w.t && distance(p, q) < 48)) sounds.push('附近有人说话')
 if (people.some(q => /吵|争执/.test(q.action) && distance(p, q) < 75)) sounds.push('争执声')
 if (vehicles.some(v => /救护|警车/.test(v.kindLabel ?? v.purpose ?? '') && v.path?.length)) sounds.push('紧急车辆警笛')
 if (!inside && w.plots?.some(l => !l.open && distance(p, l) < 100)) sounds.push('施工声')
 if (people.some(q => /表演|唱歌|听音乐|拉琴/.test(q.action))) sounds.push('音乐或表演')
 return {
  t: w.t,
  body: { 体力: limit(p.energy ?? 100), 饱腹: limit(p.food ?? 100), 饮水: limit(p.hydration ?? 100),
   健康: limit(p.health ?? 100), 卫生: limit(p.hygiene ?? 100), 心情: limit(p.mood ?? 60),
   休息: p.resting ? '正在休息' : (p.energy ?? 100) <= 30 ? '需要休息' : '充足',
   症状: p.ill || '无', 疼痛: /重伤|骨折|疼|烧伤/.test(p.ill || '') ? '明显' : '无明显疼痛' },
  environment: { 温度: inside ? 22 : w.temp, 天气: inside ? '室内' : weather[w.weather],
   光线: dark ? '昏暗' : '明亮', 附近人群: people.length, 交通风险: vehicles.some(v => distance(p, v) < 70) ? '注意车辆' : '常规',
   最近车辆距离: vehicles.length ? Math.round(Math.min(...vehicles.map(v => distance(p, v)))) : null,
   气味: people.some(q => q.hygiene < 30 && distance(p, q) < 22) ? '有异味' : '普通', 噪声: sounds.length ? '有声响' : '安静' },
  people: people.slice(0, 6).map(q => ({ id: q.id, action: q.action })),
  vehicles: vehicles.slice(0, 4).map(v => v.plate ?? v.kindLabel ?? '车辆'),
  places: shops.slice(0, 5).map(b => ({ id: b.id, stock: houseId(b.id) ? [] : Object.entries(w.shops[b.id]?.stock ?? {})
   .filter(([, n]) => n > 0).slice(0, 3).map(([item]) => item) })),
  sounds
 }
}

export function cityObservation(w, relation) {
 const events = w.observedEvents ??= []
 const eventById = new Map(events.map(e => [e.id, e]))
 const evidence = (p, event, source, from, action) => {
  if (!p || p.dead) return false
  const observations = p.observations ??= []
  const existing = observations.find(m => m.event === event.id)
  const trusted = from == null ? 0 : Math.round(Math.max(-25, Math.min(25, p.rel?.[from]?.trust || 0)) / 3)
  const confidence = limit(strength[source] + trusted)
  if (existing && existing.confidence >= confidence) return false
  if (existing) observations.splice(observations.indexOf(existing), 1)
  const clue = { event: event.id, t: w.t, source, from, confidence, msg: event.msg }
  observations.unshift(clue)
  if (observations.length > 20) observations.length = 20
  record(event, p, action ?? source, from)
  return true
 }
 function record(event, p, action, from) {
  if (!event?.steps || event.steps.length >= 48) return
  if (event.steps.some(s => s.person === p?.id && s.action === action && s.from === from)) return
  event.steps.push({ t: w.t, person: p?.id, action, from })
 }
 function start(kind, msg, place, scene, participants = [], key) {
  if (key && eventById.has(key)) return eventById.get(key)
  const id = key || `scene-${w.t}-${w.observationSequence = (w.observationSequence ?? 0) + 1}`
  const event = { id, t: w.t, kind, msg, place, actors: participants.map(p => p.id), steps: [{ t: w.t, action: '事件发生' }] }
  events.unshift(event)
  eventById.set(id, event)
  if (events.length > 120) eventById.delete(events.pop().id)
  for (const p of participants) evidence(p, event, '亲历')
  if (scene) {
   const dark = scene.inside == null && (w.t % day >= 1140 || w.t % day < 360)
   const possible = w.people.filter(p => !participants.includes(p) && canWitness(p, scene, dark ? 85 : 150))
   possible.sort((a, b) => distance(scene, a) - distance(scene, b))
   for (const p of possible.slice(0, 8)) evidence(p, event, distance(scene, p) < 100 ? '目击' : '亲耳')
  }
  return event
 }
 function pass(a, b) {
  if (!awake(a) || !awake(b)) return
  const traits = personality(a)
  if (traits.社交能力 < 35 || (b.rel?.[a.id]?.trust ?? 0) < -20) return
  const clue = a.observations?.find(m => m.confidence >= 50 && w.t > m.t && w.t - m.t < 2 * day &&
   !b.observations?.some(other => other.event === m.event && other.confidence >= m.confidence - 12))
  const event = eventById.get(clue?.event)
  if (!event || event.actors.includes(b.id)) return
  const source = clue.confidence < 67 ? '传闻' : '熟人转述'
  if (evidence(b, event, source, a.id, '听熟人转述') && source === '熟人转述' && event.kind === '救助') {
   const helper = event.steps.find(s => s.action === '拨打 120')?.person
   if (helper != null && helper !== b.id && w.people[helper]) {
    const bond = relation(b, w.people[helper])
    bond.trust = Math.min(100, bond.trust + 1)
    bond.admiration = Math.min(100, (bond.admiration ?? 0) + 3)
    bond.contact = w.t
   }
  }
 }
 function media(p, post, shared) {
  const event = eventById.get(post.eventId)
  if (!event) return
  evidence(p, event, '短视频', post.authorId, '观看短视频')
  if (shared) record(event, p, '转发短视频', post.authorId)
 }
 function related(p, kinds, until = 240) {
  if (!p) return
  return events.find(e => kinds.includes(e.kind) && w.t - e.t <= until && e.actors.includes(p.id))
 }
 return { events, eventById, evidence, start, record, pass, media, related }
}

const unemployed = p => p.age >= 18 && p.age < 65 && ['待业','无业','失业'].includes(p.job)
const mean = values => values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length) : 0
const foodItems = ['蔬菜','鸡蛋','面包','便当','水果']

export function itemPrice(w, shop, item) {
 const base = items[item]
 if (base == null) return base
 const mult = Number(w?.shops?.[shop]?.priceMult) || 1
 if (shop !== 0 || !foodItems.includes(item)) return Math.max(1, Math.round(base * mult))
 const factor = w.cityRhythm?.foodPrice ?? 1
 const discount = w.cityRhythm?.saleUntil > w.t ? .8 : 1
 return Math.max(1, Math.round(base * factor * discount * mult))
}

export function budgetEntry(p,t,kind,amount) {
 if (!amount) return
 const period=Math.floor(t/(30*day))
 if(p.budget?.period!==period)p.budget={period,income:0,food:0,rent:0,medical:0,education:0}
 p.budget[kind]=(p.budget[kind]||0)+amount
}

export function cityRhythm(w, log, observe) {
 if(w.t%15!==0)return
 const people=w.people.filter(p=>!p.dead), minute=w.t%day
 const pulse=w.cityRhythm??={}
 const jobs=people.filter(p=>p.age>=18&&p.age<65)
 const stock=foodItems.reduce((n,item)=>n+(w.shops[0]?.stock[item]??0),0)
 const show=(kind,place,msg)=>{
  const b=buildings[place]
  const event=observe.start(kind,msg,place,{x:b.x,y:b.road?.y??b.y,inside:null})
  log(kind,msg,null,null,place)
  return event
 }
 if(minute===480){
  pulse.foodPrice=stock<24?1.18:stock>92?.92:1
  if(stock<24)show('民生',0,'早间超市食品供应偏紧，补货前食品价格上调。')
 }
 if(minute===1050 && stock>=48){
  pulse.saleUntil=w.t+120
  show('民生',0,'超市晚间食品促销，食品实际结算价下调，持续两小时。')
 }
 if(minute===540){
  const queue=people.filter(p=>p.queueFor===1).length
  if(queue)show('医疗',1,'医院早间有 '+queue+' 名居民等候入院。')
 }
 if(minute===960&&isWeekend(w.t)){
  const count=people.filter(p=>!p.path&&p.at===7).length
  if(count>=5)show('民生',7,'周末下午公园迎来 '+count+' 名居民。')
 }
 if(minute===360){
  const vacancy=jobs.filter(unemployed).length
  if(vacancy>=Math.max(3,jobs.length*.12))show('招工',11,'市政公布求职信息，当前有 '+vacancy+' 名待业居民。')
  for(const p of people){
   const lease=p.lease
   if(!lease||lease.due>w.t)continue
   if(p.home!==lease.home){delete p.lease;continue}
   const owner=w.people[w.owners[lease.home]]
   if(!owner||owner.dead||owner===p){delete p.lease;continue}
   if(p.cash<lease.rent){
    lease.arrears=(lease.arrears??0)+1;lease.due=w.t+day
    log('住房',p.name+' 手头不足，向房东申请延期缴租。',p,owner,lease.home)
   }else{
    p.cash-=lease.rent;owner.cash+=lease.rent
    budgetEntry(p,w.t,'rent',lease.rent);budgetEntry(owner,w.t,'income',lease.rent)
    lease.due+=30*day
    if(lease.due<=w.t)lease.due=w.t+30*day
    delete lease.arrears
    log('住房',p.name+' 支付本期房租 ¥'+lease.rent,p,owner,lease.home)
   }
  }
 }
 if([3,7,8].includes(w.weather)&&!(pulse.pondingUntil>w.t)&&!(pulse.drainedUntil>w.t)){
  pulse.pondingUntil=w.t+90
  pulse.drainedUntil=w.t+180
  pulse.pondingEvent=show('民生',11,'强降雨导致广场路口积水，经过这里的居民和车辆会减速。').id
 }
 if(pulse.pondingEvent&&pulse.pondingUntil<=w.t){
  observe.record(observe.eventById.get(pulse.pondingEvent),null,'道路排水完成')
  delete pulse.pondingEvent
 }
}

export function cityDashboard(w, observe, cars) {
 const people=w.people.filter(p=>!p.dead), adults=people.filter(p=>p.age>=18&&p.age<65)
 const groups={
  饥饿: people.filter(p=>p.food<30), 就医: people.filter(p=>p.ill||p.health<65),
  孤独: people.filter(p=>p.emotions?.孤独>=60), 待业: adults.filter(unemployed),
  等待救助: people.filter(p=>p.awaitingHelp), 状态思考: people.filter(p=>p.needDecision?.status==='思考中'),
  亲密关系:people.filter(p=>p.partner!=null&&p.rel[p.partner]?.love>=65)
 }
 const sites=Object.fromEntries(Object.entries(groups).map(([name,members])=>{
  const groups=new Map()
  for(const p of members){
   const place=p.inside??p.at
   const list=groups.get(place)??[]
   list.push(p.id);groups.set(place,list)
  }
  return [name,[...groups].sort((a,b)=>b[1].length-a[1].length).slice(0,6).map(([place,ids])=>({place,count:ids.length,people:ids.slice(0,8)}))]
 }))
 const waiting=cars.filter(v=>v.path?.length&&v.wait)
 const junctions=lights.map(l=>({x:l.x,y:l.y,count:waiting.filter(v=>Math.hypot(v.x-l.x,v.y-l.y)<86).length}))
  .filter(l=>l.count).sort((a,b)=>b.count-a.count).slice(0,8)
 const firms=(w.plots??[]).filter(l=>l.open&&l.kind>=3)
 const summary={
  人口:people.length, 平均健康:mean(people.map(p=>p.health??100)), 平均体力:mean(people.map(p=>p.energy??100)),
  平均心情:mean(people.map(p=>p.mood??60)), 平均日工资:mean(adults.filter(p=>p.career?.paidAt>=w.t-day).map(p=>p.career.lastPay)),
  失业率:adults.length?Math.round(100*groups.待业.length/adults.length):0,
  医院等候:people.filter(p=>p.queueFor===1).length, 医院在院:people.filter(p=>p.inside===1&&p.ill).length,
  车辆等待:waiting.length, 平均通勤分钟:mean(people.map(p=>p.lastCommute).filter(Number.isFinite)), 在营扩建商户:firms.filter(l=>!l.closed).length, 已开业商户:firms.length,
  国库:w.shops[53]?.cash??0, 近日报案:observe.events.filter(e=>e.kind==='治安'&&w.t-e.t<day).length,
  近日报警救助:observe.events.filter(e=>e.kind==='救助'&&e.steps.some(s=>s.action==='拨打 120')&&w.t-e.t<day).length,
  平均送医分钟:w.rescueStats?.count?Math.round(w.rescueStats.minutes/w.rescueStats.count):null,
  今日新帖:(w.videos??[]).filter(v=>Math.floor(v.t/day)===Math.floor(w.t/day)).length,
  食品价格系数:w.cityRhythm?.foodPrice??1, 食品促销:w.cityRhythm?.saleUntil>w.t
 }
 return {summary,sites,junctions,events:observe.events.slice(0,16),
  accidents:(w.cases??[]).filter(c=>c.plate).map(c=>({x:c.x,y:c.y,place:c.site})).slice(0,8),
  transit:(w.routes??[]).map(r=>({name:r.name,mode:r.mode??r.kind,state:r.status??r.state,waiting:r.stops?.reduce((n,s)=>n+(s.waiting??0),0)??0})).slice(0,12),
  trends:w.cityTrends??[], traffic:cars.filter(v=>v.path?.length&&v.wait).slice(0,20).map(v=>({...vehiclePose(v,w.t),reason:v.waitReason}))}
}
