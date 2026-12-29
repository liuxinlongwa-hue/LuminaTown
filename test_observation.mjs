import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { brain, messages } from './brain.mjs'
import { create, engine, relation } from './sim.mjs'
import { cityObservation, perceive, itemPrice, cityRhythm, witnessChoice } from './observation.mjs'
import { support, restoreFavorHistory } from './life.mjs'
import { videoSystem, publishVideo, suggestVideo } from './videos.mjs'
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
 world.t+=72;tick++;platform.tick()
 assert.ok(p.following.includes(q.id)&&q.followers.includes(p.id)&&q.following.includes(p.id))
 assert.equal(agenda.length,1)
 world.t+=24;platform.tick()
 assert.equal(agenda.length,1)
 assert.ok(Number.isFinite(buildings[p.dest].x))
 console.log('通过 · 就医决策交给真实寻路、普通互动单独计量、双方确认赴约、拒绝重复预约')
}


{
 const world=create(),logs=[]
 const [beneficiary,helper,stranger]=world.people
 world.people.length=3
 world.t=680
 for(const p of world.people){
  Object.assign(p,{dead:false,age:30,job:'自由职业',rhythmJob:'自由职业',site:11,partner:null,parents:[],
   path:null,home:null,inside:null,at:11,x:buildings[11].x,y:buildings[11].road.y+26,due:world.t+1,
   food:76,energy:85,health:100,cash:40,bag:{},hold:0,wake:360,bed:1380,hydration:100,action:'散步'})
  delete p.prison
 }
 stranger.x+=210
 beneficiary.bag.面包=2
 helper.food=34;helper.cash=5;helper.due=10000
 stranger.due=10000
 const g=engine(world,e=>logs.push(e))
 const r=relation(beneficiary,helper)
 support(beneficiary,helper,r,world.t,'在困难时给我一份饭')
 g.step()
 assert.equal(r.favorsOwed,1,'刚受过的帮助不应当场变成偿还')
 const restored=JSON.parse(JSON.stringify(world))
 const [p,q,uninformed]=restored.people
 const priorHelp=p.rel[q.id].lastFavor
 delete p.rel[q.id].lastFavor
 restoreFavorHistory(restored,(a,b)=>a===p.id&&b===q.id?{t:priorHelp.t,kind:'求助'}:undefined)
 assert.equal(p.rel[q.id].lastFavor.t,priorHelp.t)
 assert.equal(p.rel[q.id].favorsOwed,1)
 assert.ok(!uninformed.rel[q.id]?.lastFavor)
 restored.t=1440+680;p.due=restored.t+1;p.path=null;p.x=q.x;p.y=q.y;p.inside=q.inside
 const game=engine(restored,e=>logs.push(e))
 const before=p.bag.面包
 game.step()
 const returned=logs.find(e=>e.kind==='互助')
 assert.ok(returned&&returned.a===p.id&&returned.b===q.id)
 assert.equal(p.bag.面包,before-1)
 assert.equal(q.bag.面包,1)
 assert.equal(p.rel[q.id].favorsOwed,0)
 assert.ok(p.observations.some(e=>e.msg===returned.msg&&e.source==='亲历'))
 assert.ok(!JSON.stringify(messages(uninformed,restored,[],'回想近事')).includes(returned.msg))
 p.due=restored.t+1
 game.step()
 assert.equal(logs.filter(e=>e.kind==='互助').length,1)
 p.cash=5;p.energy=86;p.food=85;p.needDecision={reason:'生存绝境',status:'思考中'}
 assert.ok(game.needDecision(p,'【生存绝境】', {strategy:'明天打半天零工',nextAction:'part_time'}))
 assert.equal(p.needDecision.status,'已安排后续')
 restored.t=p.followThrough.at+680;p.due=restored.t+1;p.path=null;p.hold=0;p.action='散步'
 const cash=p.cash
 game.step()
 assert.ok(p.cash>cash&&p.followThrough==null&&logs.some(e=>e.msg.includes('落实了先前的打算')))
 console.log('通过 · 跨天读档后回馈实际发生，旁人不预知，后续计划进入真实行动')
}

{
 const w=create(),topics=[]
 const age=w.people.filter(p=>p.age>=18)
 for(const p of age)p.action='散步'
 const ask={posts(topic,_viewers,_posts,done){topics.push(topic?.title);done({});return true}}
 const platform=videoSystem(w,()=>{},{ask})
 w.t=510
 suggestVideo(w,{title:'一般店铺动态'})
 suggestVideo(w,{title:'急救现场记录',eventId:'event-test'})
 platform.tick()
 assert.deepEqual(topics,['急救现场记录'])
 w.t+=24;platform.tick()
 assert.equal(topics.length,1,'一次重大事件不触发额外的常规批次')
 w.t+=48;platform.tick()
 assert.deepEqual(topics,['急救现场记录','一般店铺动态'])
 console.log('通过 · 重大事件可越过普通候选，发帖回到常规间隔')
}
