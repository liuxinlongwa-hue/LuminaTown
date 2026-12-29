import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'
import {ensureGameplayPlus,toggleStar,bumpTruman,triggerFestival,maybeGenerateDilemma,resolveDilemma,buildAnnualReport} from './gameplay_plus.mjs'

const w=create()
w.shops[53].cash=50000
const events=[],sim=engine(w,e=>events.push(e))
ensureGameplayPlus(w)

const p=w.people.find(x=>!x.dead&&x.age>=18&&!x.prison)
assert.ok(p)

// 星标追踪
toggleStar(w,p.id)
assert.ok(w.starred.includes(p.id))
toggleStar(w,p.id)
assert.ok(!w.starred.includes(p.id))
sim.control({op:'star',id:p.id})
assert.ok(w.starred.includes(p.id))

// 楚门怀疑度暗线与成就解锁
bumpTruman(w,p,35,'奇怪巧合',(k,m)=>events.push({k,m}))
assert.equal(p.trumanTier,1)
bumpTruman(w,p,55,'天空异常',(k,m)=>events.push({k,m}))
assert.equal(p.trumanTier,3)
assert.ok(w.achievements.some(a=>a.key==='truman_awake'))

// 钓鱼大赛奖金严格守恒
p.angling={count:3,species:['鲫鱼','鲤鱼','金鳞鲤']}
const beforeFish=p.cash+w.shops[53].cash
const fest=triggerFestival(w,'autumn_fish',(k,m)=>events.push({k,m}))
assert.equal(fest.champion.id,p.id)
assert.equal(p.cash+w.shops[53].cash,beforeFish)

// 匿名奇遇抉择资金守恒
const dil=maybeGenerateDilemma(w,()=>{},true)
assert.ok(dil&&dil.title)
const target=w.people[dil.personId]
const beforeDil=target.cash+w.shops[53].cash
resolveDilemma(w,'a',()=>{})
assert.equal(w.dilemma,null)
assert.equal(target.cash+w.shops[53].cash,beforeDil)

// 年度简报 & 存档往返
const rpt=buildAnnualReport(w)
assert.ok(rpt.aliveCount>0&&rpt.treasury>=0&&rpt.topTruman.truman>=85)
const restored=JSON.parse(JSON.stringify(w))
ensureGameplayPlus(restored)
assert.deepEqual(restored.starred,w.starred)
assert.equal(restored.festival.key,'autumn_fish')

console.log('通过 · 楚门暗线与成就、钓鱼大赛奖金守恒、奇遇抉择守恒、星标追踪、年度简报与读档往返')
