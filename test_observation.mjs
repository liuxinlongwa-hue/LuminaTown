import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { brain } from './brain.mjs'
import { create, engine, relation } from './sim.mjs'
import { cityObservation, perceive, itemPrice, cityRhythm, witnessChoice } from './observation.mjs'
import { videoSystem, publishVideo } from './videos.mjs'
import { buildings } from './public/world.mjs'

let randomSeed=20261227
Math.random=()=>((randomSeed=Math.imul(randomSeed,1664525)+1013904223>>>0)/4294967296)

const residents=Array.from({length:5},(_,id)=>({
 id,age:30,name:'测试居民'+id,health:95,energy:80,food:60,action:'散步',x:id*5,y:0,inside:null,
 rel:{},moral:80,values:{互助:80,交往:80},parents:[]
}))
const [victim,witness,asleep,indoors,friend]=residents
Object.assign(victim,{emergency:true})
Object.assign(asleep,{action:'睡觉'})
Object.assign(indoors,{inside:0})
friend.x=600
const scene={t:540,people:residents,shops:[{stock:{}}]}
const observations=cityObservation(scene,relation)
const event=observations.start('治安','广场有居民发现纠纷',11,victim,[victim])
assert.equal(victim.observations[0].source,'亲历')
assert.equal(witness.observations[0].source,'目击')
assert.ok(!asleep.observations&&!indoors.observations&&!friend.observations)
assert.equal(perceive(scene,witness,[]).people.find(p=>p.id===victim.id)?.id,victim.id)
scene.t++
observations.pass(witness,friend)
assert.equal(friend.observations[0].source,'熟人转述')
assert.ok(friend.observations[0].confidence<witness.observations[0].confidence)
assert.equal(event.steps.filter(s=>s.action==='听熟人转述').length,1)
observations.media(friend,{eventId:event.id,authorId:witness.id},true)
assert.equal(friend.observations[0].source,'熟人转述')
assert.ok(event.steps.some(s=>s.action==='转发短视频'))
const restored=JSON.parse(JSON.stringify(scene))
assert.equal(cityObservation(restored,relation).eventById.get(event.id).msg,event.msg)
Object.assign(witness,{trait:'热心',moral:95,values:{互助:92,进取:90}})
Object.assign(friend,{trait:'贪心',moral:20,values:{互助:15,进取:35}})
assert.equal(witnessChoice(witness,victim,.45),'施救')
assert.notEqual(witnessChoice(friend,victim,.45),'施救')
console.log('通过 · 现场感知、来源置信度、熟人传播、短视频分享、人格差异与读档')

{
 const world=create(),game=engine(world,()=>{})
 world.t=1050
 world.shops[0].stock={面包:64}
 world.weather=3
 cityRhythm(world,()=>{},game.observe)
 assert.equal(itemPrice(world,0,'面包'),6)
 assert.ok(game.dashboard().events.some(e=>e.msg.includes('积水')))
 const shopper=world.people[0]
 Object.assign(shopper,{food:11,cash:6,bag:{},energy:100,due:world.t+200,inside:0,at:0,path:null,age:30})
 world.t=1064
 game.step()
 assert.equal(shopper.cash,0)
 assert.equal(shopper.budget.food,6)
 assert.ok(shopper.food>60)
 world.t=1170
 assert.equal(itemPrice(world,0,'面包'),8)
 cityRhythm(world,()=>{},game.observe)
 assert.ok(game.observe.events.some(e=>e.steps.some(s=>s.action==='道路排水完成')))
 const p=world.people[4]
 p.needDecision={t:world.t,reason:'体力不足',status:'思考中'}
 const state=JSON.parse(JSON.stringify(world))
 engine(state,()=>{})
 assert.equal(state.people[4].needDecision.status,'已中断')
 console.log('通过 · 超市促销生效和恢复、积水排水事件、重启清理状态思考')
}

{
 const world=create()
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE events(id INTEGER,a INTEGER,b INTEGER,kind TEXT,msg TEXT)')
 const requests=[]
 const ai=brain(db,world,()=>true,'mock-token',()=>new Promise(resolve=>requests.push(resolve)))
 const adults=world.people.filter(p=>p.age>=18).slice(0,3)
 ai.setNeedsConcurrency(1)
 const first=ai.ask(adults[0],'【体力不足】先停下来。')
 assert.equal(ai.stats().needsInFlight,1)
 assert.equal(ai.stats().activeRequests[0].person,adults[0].id)
 assert.equal(await ai.ask(adults[1],'【口渴】找饮水点。'),false)
 const background=ai.ask(adults[2],'日常自主判断')
 assert.equal(ai.stats().backgroundInFlight,1)
 requests[0]({ok:false,status:429})
 requests[1]({ok:true,json:async()=>({usage:{prompt_tokens:8,completion_tokens:2},
  choices:[{message:{content:'{"thought":"测试"}'}}]})})
 await Promise.all([first,background])
 assert.equal(ai.stats().inFlight,0)
 assert.equal(ai.stats().failures,1)
 assert.equal(db.prepare('SELECT count(*) n FROM usage').get().n,1)
 db.close()
 console.log('通过 · 状态思考与自治独立并发、池上限、活跃请求、失败计数和账单')
}

{
 const world=create()
 const logs=[]
 const g=engine(world,e=>logs.push(e))
 const [p,q]=world.people.filter(p=>p.age>=18&&!p.instId)
 for(const resident of [p,q])Object.assign(resident,{energy:85,food:70,inside:null,path:null,hold:0,
  job:'待业',site:11,bed:1400,wake:400,action:'散步',prison:null})
 p.health=48;p.ill='发热';p.needDecision={t:world.t,reason:'身体不适分析',status:'思考中'}
 assert.ok(g.needDecision(p,'【身体不适分析】是否就医',{go:1,thought:'应该看病。',strategy:'先去医院'}))
 assert.equal(p.dest,1)
 assert.equal(p.needDecision.status,'已采取行动')
 assert.ok(logs.some(e=>e.kind==='决策'&&e.a===p.id))
 p.path=null
 const video=publishVideo(world,{authorId:q.id,authorName:q.name,title:'我的广场日常',caption:'想认识附近的朋友。'})
 let tick=0
 const fake={posts(_topic,viewers,posts,done){
  const options={view:true,personId:p.id,postId:video.id}
  done({reactions:[tick?{...options,follow:true,meetIntent:true}:{...options,like:true}],
   followBacks:tick?[{authorId:q.id,viewerId:p.id,follow:true,meetIntent:true}]:[]})
  return true
 }}
 // 固定这两位是当前批次候选，验证关注有双向意图才进入日程。
 for(const resident of world.people)if(resident!==p&&resident!==q)resident.action='睡觉'
 const agenda=[]
 const platform=videoSystem(world,g.log,{ask:fake,observe:g.observe,schedule:{
  onlineMeeting(a,b){agenda.push([a.id,b.id]);return world.t+1440}
 }})
 world.t=510;platform.tick()
 assert.ok(!p.following.includes(q.id)&&!q.followers.includes(p.id))
 world.t+=24;tick++;platform.tick()
 assert.ok(p.following.includes(q.id)&&q.followers.includes(p.id)&&q.following.includes(p.id))
 assert.equal(agenda.length,1)
 world.t+=24;platform.tick()
 assert.equal(agenda.length,1)
 assert.ok(Number.isFinite(buildings[p.dest].x))
 console.log('通过 · 就医决策交给真实寻路、普通互动单独计量、双方确认赴约、拒绝重复预约')
}
