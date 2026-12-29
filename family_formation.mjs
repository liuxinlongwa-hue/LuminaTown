// AI 居民自主相识与家庭形成：单身居民参加社区联谊，多次见面后自然成为伴侣。
import {buildings as B, walkRoute, outdoors} from './public/world.mjs'

const DAY = 1440
export const FAMILY_MIXER_MINUTE = 1080 // 18:00 开始，白班散工后出发，公共场地留 3 小时到场时间
const DATE_MINUTES = 45
const DRINK_PRICE = 8
const MAX_HISTORY = 20
const VENUES = [45, 11, 7, 44] // 河岸咖啡馆、广场、公园、图书馆

export function ensureFamilyLife(w) {
 const life = w.familyLife ??= {}
 life.lastEventAt ??= -1e9
 life.lastVenue ??= 45
 life.events ??= 0
 life.participants ??= 0
 life.matches ??= 0
 life.breakups ??= 0
 life.lastAt ??= null
 if (!Array.isArray(life.history)) life.history = []
 if (life.history.length > MAX_HISTORY) life.history.splice(0, life.history.length - MAX_HISTORY)
 return life
}

function similarity(a, b) {
 const pa = a.values || {}, pb = b.values || {}
 const keys = ['进取', '节俭', '交往', '互助', '冒险']
 const diff = keys.reduce((s, k) => s + Math.abs((pa[k] ?? 50) - (pb[k] ?? 50)), 0) / 500
 let score = 18 * (1 - diff)
 if (a.hobby && a.hobby === b.hobby) score += 6
 const shared = Object.keys(a.interests || {}).filter(k => (a.interests[k] || 0) >= 6 && (b.interests[k] || 0) >= 6).length
 score += Math.min(7, shared * 2.5)
 const gap = Math.abs(a.age - b.age)
 score -= Math.max(0, gap - 5) * 1.5
 if (['热心', '温和', '随和', '开朗'].includes(a.trait)) score += 2
 if (['热心', '温和', '随和', '开朗'].includes(b.trait)) score += 2
 return score
}

function noLivingPartner(p, P) {
 return p.partner == null || !P[p.partner] || P[p.partner].dead
}

function venueClose(venue) {
 return venue === 45 ? 1140 : 1260 // 咖啡馆 19:00 打烊，公共场地活动到 21:00
}

function atVenue(p, venue) {
 return p.inside === venue || (outdoors.includes(venue) && p.inside == null && !p.path && p.at === venue)
}

function pathLength(p, venue) {
 if (atVenue(p, venue)) return 0
 const b = B[venue]
 if (!b?.road) return Infinity
 const path = walkRoute(p, b)
 if (!path.length) return Infinity
 let length = p.inside != null ? 60 : 0
 let x = p.x ?? b.road.x, y = p.y ?? b.road.y
 for (const [nx, ny] of path) {
  length += Math.hypot(nx - x, ny - y)
  x = nx; y = ny
 }
 return length
}

// 从可用公共场地里选大家总体最方便到达的一处，避免西南居民每次都被约到城东。
function selectVenue(w, chosen) {
 const attendees = new Set()
 for (const [a, b] of chosen) { attendees.add(a); attendees.add(b) }
 let best = null
 for (const venue of VENUES) {
  if (!w.shops?.[venue]) continue
  const lengths = [...attendees].map(p => pathLength(p, venue))
  if (lengths.some(x => !Number.isFinite(x))) continue
  const max = Math.max(...lengths), sum = lengths.reduce((s, x) => s + x, 0)
  const reachable = max / 15 <= venueClose(venue) - FAMILY_MIXER_MINUTE
  if (!reachable) continue
  const score = max * 100000 + sum - (venue === 45 ? 1 : 0)
  if (!best || score < best.score) best = { venue, score }
 }
 return best?.venue ?? null
}

function clearDate(p) {
 const date = p.socialDate
 if (!date) return
 if (p.hold === date.until) p.hold = 0
 delete p.socialDate
}

// 咖啡馆无补贴时按消费能力买饮品；公园广场等公共场地不强制消费。
function chargeDrink(w, p, date, venue, log) {
 if (venue !== 45 || date.grant || (p.cash || 0) < DRINK_PRICE || !w.shops?.[venue]) return
 p.cash -= DRINK_PRICE
 w.shops[venue].cash = (w.shops[venue].cash || 0) + DRINK_PRICE
 log('交易', `☕ ${p.name} 在${B[venue]?.name || '河岸咖啡馆'}花 ¥${DRINK_PRICE} 买了一杯饮品`, p, null, venue)
}

function chooseSharedHome(w, p, q, P) {
 const hasMinorAt = x => P.some(c => !c.dead && c.age < 18 && (c.parents || []).includes(x.id) && c.home === x.home)
 if (hasMinorAt(p) && p.home != null) return p.home
 if (hasMinorAt(q) && q.home != null) return q.home
 if (w.owners?.[p.home] === p.id) return p.home
 if (w.owners?.[q.home] === q.id) return q.home
 return p.home ?? q.home
}

export function runFamilyFormation(w, { eligible, relation, feel, go, log, aiAuto = null, available = () => true, canRelease = () => false, release = null }) {
 const life = ensureFamilyLife(w), P = w.people, t = w.t, m = t % DAY, dayStart = t - m

 // 先结算已到场的联谊，再清理超时或单边失效的安排。
 for (const p of P) {
  const date = p.socialDate
  if (!date) continue
  const q = P[date.with], qDate = q?.socialDate
  if (!q || p.dead || q.dead || date.until <= t || qDate?.with !== p.id || qDate?.venue !== date.venue) {
   clearDate(p)
   continue
  }
  if (p.id > q.id || date.met) continue
  const venue = date.venue
  if (!atVenue(p, venue) || !atVenue(q, venue)) continue

  date.met = qDate.met = true
  const r = relation(p, q), s = relation(q, p)
  r.talks++; s.talks++; r.contact = s.contact = t; r.lastChat = s.lastChat = t
  r.like = Math.min(100, r.like + 10); s.like = Math.min(100, s.like + 10)
  r.trust = Math.min(100, r.trust + 5); s.trust = Math.min(100, s.trust + 5)
  r.love = Math.min(100, r.love + 10); s.love = Math.min(100, s.love + 10)
  p.lastDateAt = q.lastDateAt = t
  feel(p, '孤独', -12); feel(q, '孤独', -12)
  feel(p, '欣喜', 8); feel(q, '欣喜', 8)
  chargeDrink(w, p, date, venue, log)
  chargeDrink(w, q, qDate, venue, log)

  // 两人见面后最多相处 45 分钟，也不把活动拖过场地关闭时间。
  const closeAt = dayStart + venueClose(venue)
  const until = Math.max(t + 1, Math.min(t + DATE_MINUTES, closeAt))
  date.until = qDate.until = until
  p.hold = q.hold = until
  const icon = venue === 45 ? '☕' : '💬'
  log('情感', `${icon} ${p.name} 与 ${q.name} 在${B[venue]?.name || '社区活动点'}的青年联谊中聊得很投缘（好感 ${Math.round((r.like + s.like) / 2)}，心动 ${Math.round((r.love + s.love) / 2)}）`, p, q, venue)

  const bothSingle = noLivingPartner(p, P) && noLivingPartner(q, P) && eligible(p, q, P)
  if (bothSingle && r.like >= 18 && s.like >= 18 && r.love >= 30 && s.love >= 30) {
   const oldHomes = new Set([p.home, q.home].filter(x => x != null))
   const home = chooseSharedHome(w, p, q, P)
   p.partner = q.id; q.partner = p.id; p.since = q.since = t
   delete p.courting; delete p.courtingSince; delete q.courting; delete q.courtingSince
   p.home = q.home = home
   aiAuto?.emitInteraction(p, q, { aBubble: `以后请多指教，${q.name}，我们一起组建小家吧！`, bBubble: `好呀，${p.name}，一起把日子过红火！`, aAction: '喜结连理', bAction: '喜结连理', kind: '感情', msg: '', place: home ?? p.at, duration: 20, trustDelta: 8, likeDelta: 8 })
   aiAuto?.seedRumor({ kind: '喜事', msg: `${p.name} 与 ${q.name} 喜结连理，组建了新家庭！`, place: home ?? p.at, seedIds: [p.id, q.id], moodDelta: 3, aiReact: false })
   // 丧偶后重新组建家庭时，未成年子女随监护人迁入共同住所。
   if (home != null) for (const child of P) {
    if (!child.dead && child.age < 18 && ((child.parents || []).includes(p.id) || (child.parents || []).includes(q.id)) && oldHomes.has(child.home)) child.home = home
   }
   feel(p, '欣喜', 55); feel(q, '欣喜', 55)
   p.mood = Math.min(100, (p.mood || 50) + 16); q.mood = Math.min(100, (q.mood || 50) + 16)
   life.matches++
   log('家庭', `💍 ${p.name} 与 ${q.name} 从社区联谊相识相知，正式成为伴侣并共同生活。`, p, q, home ?? venue)
  } else if (bothSingle) {
   // 双方愿继续了解后固定约会对象，避免每次联谊都重新随机拆散，长期吊着没有结果。
   p.courting = q.id; q.courting = p.id; p.courtingSince = q.courtingSince = t
  }
 }

 // 稳定交往也允许主动分手：连续失约、明显冷落或长期没有进展时结束关系并重新进入择偶池。
 if (m === 720) {
  for (const p of P) {
   const q = p.courting != null ? P[p.courting] : null
   if (!q || p.dead || q.dead || p.id > q.id || q.courting !== p.id || !noLivingPartner(p, P) || !noLivingPartner(q, P)) continue
   const r = relation(p, q), s = relation(q, p)
   const missed = (r.misses || 0) + (s.misses || 0)
   const avoided = (r.avoidUntil || 0) > t || (s.avoidUntil || 0) > t
   const cold = (r.like + s.like) / 2 < 0 && (r.trust + s.trust) / 2 < 2
   const lastDate = Math.max(p.lastDateAt ?? 0, q.lastDateAt ?? 0, p.courtingSince ?? 0)
   const stalled = t - lastDate > 21 * DAY && (r.talks || 0) === 1
   if (!(missed >= 2 || avoided || cold || stalled)) continue
   const reason = missed >= 2 ? '多次爽约让彼此失去信任' : avoided ? '争吵后都觉得需要冷静' : cold ? '相处后发现彼此并不合适' : '长时间没有再见面，感情慢慢淡了'
   r.avoidUntil = s.avoidUntil = t + 7 * DAY
   r.misses = s.misses = 0
   delete p.courting; delete q.courting; delete p.courtingSince; delete q.courtingSince; delete p.lastDateAt; delete q.lastDateAt
   feel(p, '悲痛', 8); feel(q, '悲痛', 8)
   p.mood = Math.max(0, (p.mood || 50) - 5); q.mood = Math.max(0, (q.mood || 50) - 5)
   life.breakups++
   log('情感', `💔 主动分手：${p.name} 与 ${q.name} 因${reason}结束交往，之后各自重新寻找合适的伴侣。`, p, q, null)
  }
 }

 // 均衡期每 7 日举办一次；鼓励生育政策生效后改为每晚社区联谊；承载保护期暂停。
 if (m !== FAMILY_MIXER_MINUTE) return life
 const policy = w.demography?.policy, level = w.demography?.level || 0
 if (policy?.key === 'restraint') return life
 const interval = level > 0 ? 1 : 7
 if (t - life.lastEventAt < interval * DAY) return life

 const singles = P.filter(p => !p.dead && p.age >= 20 && p.age <= 45 && noLivingPartner(p, P) && p.home != null &&
  !p.socialDate && !(p.hold > t) && !p.prison && !p.duty && !p.emergency && !p.escortRole && !p.commandTrip &&
  !p.journey && !p.activity && (p.meeting == null || canRelease(p)) && !(p.chat > t) && !(p.privateUntil > t) &&
  p.energy >= 40 && p.food >= 30 && !['睡觉', '午睡'].includes(p.action) && available(p, t))
 const candidates = new Set(singles), reserved = new Set(), pairs = []
 for (const p of singles) {
  if (reserved.has(p.id)) continue
  const qid = p.courting, q = qid != null ? P[qid] : null
  const expired = p.courtingSince != null && t - p.courtingSince > 60 * DAY
  if (qid == null || !q || q.dead || !q.courting || q.courting !== p.id || !noLivingPartner(q, P) || q.age < 20 || q.age > 45 || q.home == null || expired) {
   delete p.courting; delete p.courtingSince
   continue
  }
  reserved.add(p.id); reserved.add(q.id)
  if (p.id < q.id && candidates.has(q)) {
   const r = relation(p, q), s = relation(q, p)
   pairs.push([p, q, 1e6 + (r.like + s.like) * 10 + (r.talks || 0)])
  }
 }
 const used = new Set(reserved)
 for (const a of singles) {
  if (used.has(a.id)) continue
  let best = null, bestScore = 0
  for (const b of singles) {
   if (b === a || used.has(b.id) || !eligible(a, b, P)) continue
   const r = relation(a, b), s = relation(b, a)
   if ((r.avoidUntil || 0) > t || (s.avoidUntil || 0) > t) continue
   const score = similarity(a, b) + (r.like + s.like) * 0.15 + (r.love + s.love) * 0.08 + (r.talks || 0) * 0.65
   if (score > bestScore) { bestScore = score; best = b }
  }
  if (best && bestScore >= 12) { pairs.push([a, best, bestScore]); used.add(a.id); used.add(best.id) }
 }
 const maxPairs = level >= 2 ? 4 : 2
 const chosen = pairs.sort((a, b) => b[2] - a[2]).slice(0, maxPairs)
 if (!chosen.length) return life
 const venue = selectVenue(w, chosen)
 if (venue == null) return life

 const deadline = dayStart + venueClose(venue)
 const treasury = w.shops[53]?.cash || 0
 let budget = level > 0 && venue === 45 ? treasury : 0, grantTotal = 0, scheduled = 0
 const scheduledPairs = []
 for (const [a, b] of chosen) {
  if ((a.meeting != null && !canRelease(a)) || (b.meeting != null && !canRelease(b))) continue
  const perPerson = budget >= 20 ? 10 : 0
  const aWasThere = atVenue(a, venue), bWasThere = atVenue(b, venue)
  if (a.meeting != null && !release(a, '社区青年联谊优先，取消原单独安排')) continue
  if (b.meeting != null && !release(b, '社区青年联谊优先，取消原单独安排')) continue
  const aOk = aWasThere || !!go(a, venue, t, `参加青年联谊 · ${b.name} · `)
  const bOk = bWasThere || !!go(b, venue, t, `参加青年联谊 · ${a.name} · `)
  if (!aOk || !bOk) {
   // 只放行任一方时立即取消出发，避免留下单边联谊状态。
   if (aOk && !bOk && !aWasThere) { a.hold = 0; if (a.home != null) go(a, a.home, t, '联谊改期，先回家 · '); else clearDate(a) }
   if (bOk && !aOk && !bWasThere) { b.hold = 0; if (b.home != null) go(b, b.home, t, '联谊改期，先回家 · '); else clearDate(b) }
   continue
  }
  const grant = perPerson > 0
  if (grant) { budget -= perPerson * 2; grantTotal += perPerson * 2 }
  for (const [p, q] of [[a, b], [b, a]]) {
   p.socialDate = { with: q.id, until: deadline, venue, met: false, grant }
   p.hold = deadline
   p.due = t + 2
  }
  scheduled++; scheduledPairs.push([a.id, b.id])
 }
 if (!scheduled) return life
 if (grantTotal) {
  w.shops[53].cash -= grantTotal; w.shops[venue].cash = (w.shops[venue].cash || 0) + grantTotal
  w.lifeStats ??= {}; w.lifeStats.subsidiesPaid = (w.lifeStats.subsidiesPaid || 0) + grantTotal
 }
 life.lastEventAt = t; life.lastVenue = venue; life.lastAt = t
 life.events++; life.participants += scheduled * 2
 life.history.push({ t, venue, participants: scheduled * 2, pairs: scheduledPairs, grant: grantTotal })
 if (life.history.length > MAX_HISTORY) life.history.splice(0, life.history.length - MAX_HISTORY)
 const place = B[venue]?.name || '社区活动点'
 if (grantTotal) log('政务', `💞 政府在${place}举办青年联谊，共 ${scheduled * 2} 名单身居民参加，使用公共交友券 ¥${grantTotal}`, null, null, 53)
 else log('情感', `💞 ${scheduled * 2} 名居民自发参加${place}青年联谊`, null, null, venue)
 return life
}
