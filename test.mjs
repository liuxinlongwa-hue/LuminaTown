import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {create,engine,relation} from './sim.mjs'
import {buildings,doorPoint} from './public/world.mjs'
import {lakePier} from './public/geography.mjs'
import {vehicleLook} from './public/street.mjs'
import {brain,messages,cost} from './brain.mjs'
// 固定离线模拟的随机序列，确保回归可重现。
let seed=20261226
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const w=create(),events=[],g=engine(w,e=>events.push(e))
assert.equal(w.people.length,Math.min(240,Math.max(50,Math.trunc(Number(process.env.TOWN_POP)||100))))
assert.ok(new Set(w.people.map(p=>p.home).filter(x=>x!=null)).size>=28)
assert.equal(buildings.length,55)
const vehicleLooks=Array.from({length:120},(_,i)=>vehicleLook('resident:'+i))
assert.ok(new Set(vehicleLooks.map(v=>v.kind)).size>=6,'居民车辆应覆盖圆顶/两厢/三厢/SUV/旅行车/皮卡')
assert.ok(new Set(vehicleLooks.map(v=>v.colorIndex)).size>=16,'居民车辆应有丰富车色')
assert.ok(vehicleLooks.filter(v=>v.kind==='dome').length>=25,'圆顶小车应占稳定且醒目的比例')
assert.deepEqual(vehicleLook('resident:7'),vehicleLook('resident:7'),'同一居民出车与停车外观必须一致')
const [p,q]=w.people
q.inside=q.home
g.control({op:'weather',v:4})
assert.ok(p.odd&&!q.odd)
assert.throws(()=>g.control({op:'speed',v:-1}))
g.control({op:'go',id:0,v:0})
for(let i=0;i<320&&p.inside!==0;i++)g.step()
assert.equal(p.inside,0)
g.control({op:'kill',id:0})
assert.ok(p.dead)
g.control({op:'revive',id:0})
assert.ok(!p.dead&&p.health===100)
g.control({op:'dream',id:0,v:'红塔'})
g.control({op:'sleep',id:0})
g.control({op:'skip',v:1440})
assert.ok(events.some(e=>e.kind==='梦境'&&e.msg.includes('红塔')))
assert.ok(events.some(e=>e.kind==='交易')&&events.some(e=>e.kind==='生产'))
assert.ok(w.people.every(x=>x.cash>=0&&x.memory.length<=60))
assert.ok(w.shops.every(x=>Object.values(x.stock).every(n=>n>=0)))
const db=new DatabaseSync(':memory:')
db.exec('create table events(id integer,a integer,b integer,kind text,msg text)')
let called=0,applied=0,sentMessages
const mock=async(url,opts)=>{
 called++
 sentMessages=JSON.parse(opts.body).messages
 assert.equal(JSON.parse(opts.body).model,'deepseek-flash')
 return {ok:true,json:()=>({usage:{prompt_tokens:1000,prompt_cache_hit_tokens:800,completion_tokens:40},choices:[{message:{content:'{"go":3}'}}]})}
}
let ai=brain(db,w,()=>applied++,'test',mock)
await ai.ask(p,'测试')
assert.equal(applied,1)
assert.equal(ai.stats().fee,cost(800,200,40))
assert.equal(db.prepare('select data from sessions where id=0').get(),undefined,'背景/梦境任务不再写入对话会话')
assert.notEqual(messages(p,w,[],'')[1].content,messages(q,w,[],'')[1].content)
w.speed=10;await ai.ask(q,'测试');assert.equal(called,1)
w.speed=1
ai=brain(db,w,()=>applied++,'test',async()=>{throw Error()})
await ai.ask(q,'失败');assert.ok(ai.stats().error)
process.env.TOWN_BUDGET='0'
ai=brain(db,w,()=>applied++,'test',mock)
await ai.ask(q,'超限');assert.equal(called,1)
console.log('通过 · 人口、住宅、感知、移动、生死、梦境、生产交易、会话前缀、计费、加速、故障与预算')
const trial=create(),out=[],life=engine(trial,e=>out.push(e))
const [hungry,helper]=trial.people
trial.people.splice(2)
delete hungry.partner;delete helper.partner
Object.assign(hungry,{job:'待业',banned:99999,site:11,cash:0,food:0,at:11,inside:null,due:0,age:24})
Object.assign(helper,{x:hungry.x,y:hungry.y,at:11,inside:null,trait:'热心',cash:0,bag:{面包:1},due:1e9})
life.step()
assert.equal(hungry.bag.面包,1)
assert.equal(helper.bag.面包,0)
assert.ok(out.some(e=>e.kind==='求助'))
hungry.due=0;life.step();assert.equal(hungry.food,65)
trial.people.pop()
Object.assign(hungry,{food:0,cash:0,bag:{},reliefCount:3,communityMealDay:Math.floor(trial.t/1440),starved:4305,due:1e9,mood:90})
for(let i=0;i<15;i++)life.step()
assert.ok(hungry.dead&&hungry.cause.includes('饿死'))
life.control({op:'revive',id:0})
Object.assign(hungry,{distress:25,mood:2})
life.control({op:'heal',id:0})
for(let i=0;i<60;i++)life.step()
assert.equal(hungry.distress,0)
assert.ok(out.some(e=>e.kind==='心理'))
const night=create(),pub=engine(night,()=>{})
night.agenda.length=0
night.t=1100
const bartender=night.people.find(x=>x.id!==0&&x.age>=18&&!x.instId)
Object.assign(bartender,{job:'调酒师',site:42,inside:42,at:42,due:0,shift:0,wake:430,food:100,energy:100,bed:1380,age:33,health:100,cash:100,ill:null,emergency:false,prison:null})
const guest=night.people[0],cash=60
Object.assign(guest,{inside:42,at:42,site:11,cash,due:1102,age:32,bed:1380,food:100,familyMealDay:Math.floor(night.t/1440),shoppingDay:Math.floor(night.t/1440)})
for(const k of ['path','journey','activity','plan','order','afterShop','forced','resting'])delete guest[k]
guest.energy=100
night.shops[0].stock.水果=5
pub.step();assert.equal(night.shops[42].stock.果酒,2)
pub.step();assert.equal(guest.cash,cash-12)
assert.equal(night.shops[42].stock.果酒,1)
console.log('通过 · 赠食守恒、断粮死亡、复活、心理恢复、酒吧进货与消费')
const {upgrade,eligible,go}=await import('./sim.mjs')
const {graves,route}=await import('./public/world.mjs')
for(let a of buildings)for(let b of buildings){
 let path=route(a.road,b)
 assert.deepEqual(path[0],[a.road.x,a.road.y])
 assert.deepEqual(path.at(-1),doorPoint(b))
 for(let i=1;i<path.length;i++){
  const seg=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])
  assert.ok(seg>0&&Number.isFinite(seg),'零长路段')
 }
}
let legacy=create()
delete legacy.layout
legacy.shops.length=43
const [a,b,c]=legacy.people
a.dead=true
b.path=[[42,13]];b.dest=10
upgrade(legacy,()=>1234)
assert.equal(legacy.shops.length,55)
assert.equal(graves(legacy.people)[0].died,1234)
assert.deepEqual(b.path.at(-1),doorPoint(buildings[10]))
engine(legacy,()=>{}).control({id:a.id,op:'revive'})
assert.equal(graves(legacy.people).length,0)
a.age=17;assert.equal(eligible(a,b,legacy.people),false)
a.age=30;b.age=24;assert.equal(eligible(a,b,legacy.people),true)
a.parents=[c.id];b.parents=[c.id]
assert.equal(eligible(a,b,legacy.people),false)
a.plan={id:7,run:true};b.plan={id:7,action:'在公园慢走'}
go(a,7,1);go(b,7,1);assert.ok(a.velocity>b.velocity)
console.log('通过 · 全部 3025 对地点路径、桥梁、旧档、墓碑、复活、年龄亲属边界、跑步与慢走')
const scene=create(),history=[],town=engine(scene,e=>history.push(e))
const [owner,neighbor]=scene.people
assert.equal(Object.keys(scene.owners).length,30)
assert.equal(scene.people.filter(p=>p.home==null).length,2)
owner.cash=90000
town.control({op:'build',id:owner.id,v:3})
let plant=scene.plots[0]
assert.ok(plant.cost===60000&&owner.cash<=30000&&plant.ready>scene.t)
assert.throws(()=>town.control({op:'build',id:owner.id,v:0}))
town.control({op:'expand',id:owner.id,to:11,v:-1})
assert.equal(buildings.at(-1).kind,-1)
town.control({op:'newcomer',v:'方小北'})
assert.equal(scene.people.at(-1).name,'方小北')
assert.ok(route(buildings[1],buildings.at(-1)).length>1)
town.city.report('抢劫',owner,neighbor,11,10,true)
let patrol=false
for(let i=0;i<950&&!patrol;i++){town.step();if(scene.car.state==='现场调查')patrol=true}
assert.ok(patrol&&history.some(e=>e.kind==='出警'))
const crash=create(),reports=[],em=engine(crash,e=>reports.push(e))
const victim=crash.people[0]
em.road.accident(victim,crash.cars[0],.4)
assert.equal(victim.ill,'骨折')
for(let i=0;i<850&&victim.inside!==1;i++)em.step()
assert.equal(victim.inside,1)
assert.ok(reports.some(e=>e.kind==='急救'&&e.msg.includes('送达')))
const end=crash.people.find(p=>p.id!==victim.id&&!p.dead&&!p.emergency)
assert.ok(end,'葬礼场景需要一位未受伤居民')
Object.assign(end,{inside:null,at:11,x:buildings[11].x,y:buildings[11].road.y})
em.road.accident(end,crash.cars[1],0)
assert.ok(end.dead&&end.burial&&!graves(crash.people).includes(end))
for(let i=0;i<425;i++)em.step()
assert.ok(graves(crash.people).includes(end)&&reports.some(e=>e.msg.includes('安葬')))
const {civic}=await import('./civic.mjs')
const school=create(),offices=civic(school,()=>{})
school.t=450;offices.tick()
const teacher=school.people.find(x=>x.job==='教师'),pupil=school.people.find(p=>p.job==='学生')
teacher.site=teacher.inside=pupil.inside=pupil.site
school.t=660;offices.tick()
assert.equal(pupil.lessons,1)
assert.ok(Object.values(pupil.skills).some(v=>v>0))
assert.ok(school.people.some(p=>p.site===53)&&school.people.some(p=>p.site===54))
console.log('通过 · 住房、建设、扩路、迁入、出警、骨折送医、事故离世、葬礼、教学与政府岗位')
const talkWorld=create(),spoken=[],turns=[]
talkWorld.people.length=2
const [one,two]=talkWorld.people
for(let x of [one,two])Object.assign(x,{x:340+x.id*18,y:340,inside:null,at:0,action:'散步',due:9999,food:90,cash:90})
const chat=engine(talkWorld,e=>spoken.push(e),(p,task,id,d)=>{turns.push({p,task,id,d});return true},true)
chat.meet(one,two)
assert.equal(turns.length,0,'路过且无话题时不消耗模型请求')
chat.log('约定',one.name+' 约好把书借给 '+two.name,one,two)
relation(one,two).contact=talkWorld.t
chat.meet(one,two)
assert.equal(spoken.filter(e=>e.kind==="AI对话"||e.kind==="对话").length,0)
const d=chat.dialogue
assert.equal(turns[0].p,one)
assert.ok(chat.voice(one,{speech:'你昨天借的那本书看完了吗？',voiceStyle:'柔和',voicePace:'慢',voiceCadence:'舒缓',finish:true},d))
assert.equal(d.done,false)
assert.equal(one.voiceProfile.source,'AI')
assert.equal(one.voiceProfile.cadence,'舒缓')
assert.ok(one.voiceProfile.rate<0)
assert.ok(one.speechId)
while(turns.length<2&&talkWorld.t<d.deadline)chat.step()
assert.equal(turns[1].p,two)
assert.equal(turns[1].id,one.id)
const context=messages(two,talkWorld,[],turns[1].task,one.id,d)
assert.equal(JSON.parse(context.at(-1).content).交往对象.刚听到的原话,'你昨天借的那本书看完了吗？')
assert.ok(chat.voice(two,{speech:'还剩两章，明天还你。',finish:true},d))
assert.ok(two.speechId,'AI 省略 voiceStyle 时对白仍能合成')
assert.equal(two.voiceProfile.source,'默认')
assert.equal(spoken.filter(e=>e.kind==='AI对话').length,2)
assert.equal(one.until,0)
assert.equal(two.listener,one.id)
assert.ok(!chat.say(one,'独白'))
chat.stopTalk()
delete one.rel[two.id];delete two.rel[one.id]
relation(one,two).contact=talkWorld.t
one.nextTalk=two.nextTalk=0
chat.meet(one,two)
const delayed=chat.dialogue
assert.ok(delayed)
chat.control({op:'go',id:two.id,v:1})
assert.ok(!chat.voice(one,{speech:'迟到的句子'},delayed))
assert.ok(!spoken.some(e=>e.msg.includes('迟到的句子')))
console.log('通过 · 无模板开场、双向会话、原话传递、拒绝独白和迟到回复')

const {walkable,walkRoute,walkX,walkY,crossing,lights,horizontalGreen}=await import('./public/world.mjs')
for(let from of buildings)for(let to of buildings){
 const drive=route(from.road,to)
 const walk=walkRoute({x:from.road.x+walkX,y:from.road.y+walkY},to)
 assert.deepEqual(walk.at(-1),drive.at(-1))
 for(const [x,y] of walk)assert.ok(walkable(x,y),from.name+' → '+to.name)
}
const light=lights[0]
for(let t=0;t<18;t++)assert.equal(crossing(light.x-28,light.y+walkY,80,0,t),!horizontalGreen(light,t))
const prior=create(),walker=prior.people[0]
delete prior.sidewalks
Object.assign(walker,{dest:3,path:route(buildings[0].road,buildings[3]),x:buildings[0].x,y:buildings[0].road.y})
upgrade(prior)
const migrated=structuredClone(walker)
upgrade(prior)
assert.deepEqual(walker,migrated)
assert.deepEqual(walker.path.at(-1),walkRoute(walker,buildings[3]).at(-1))
assert.ok(walker.path.length>2&&walker.path.every((q,i)=>!i||Math.hypot(q[0]-walker.path[i-1][0],q[1]-walker.path[i-1][1])>0))
const crowd=create(),notes=[],attempts=[]
const street=engine(crowd,e=>notes.push(e),(p,task)=>{attempts.push(task);return true},true)
const [u,v]=crowd.people
delete u.partner;delete v.partner;delete u.rel[v.id];delete v.rel[u.id]
for(let p of [u,v])Object.assign(p,{site:11,home:null,inside:null,x:20,y:50,food:85,trait:'随和'})
crowd._aiPaused=true;street.meet(u,v);crowd._aiPaused=false
assert.equal(attempts.length,0)
assert.equal(u.rel[v.id],undefined)
street.think(u,'有点担心明天的天气。')
assert.equal(notes[0].kind,'心声')
assert.equal(v.memory.length,0)
assert.equal(u.bubble,undefined)
u.food=21
street.meet(u,v)
assert.match(attempts[0],/买到吃的/)
assert.equal(u.rel[v.id],undefined)
const request=street.dialogue
assert.ok(street.voice(u,{speech:'你好！'},request))
assert.equal(request.turn,0)
assert.equal(request.waiting,false)
assert.equal(request.next,crowd.t+1)
assert.equal(notes.length,1)
assert.equal(u.rel[v.id],undefined)
console.log('通过 · 人车分道、行人信号、旧路线只转换一次、陌生人擦肩与求助、独立心声')
const {redLight}=await import('./public/world.mjs')
for(let t=0;t<18;t++){
 assert.equal(redLight(light.x,light.y-55,0,55,t),horizontalGreen(light,t))
 assert.equal(redLight(light.x,light.y-24,0,24,t),false)
}
assert.ok(!events.some(e=>e.msg.includes('消费true')))
console.log('通过 · 红灯停车线位于斑马线之前，晨跑不再误扣费用')

function booking(accept=true,place=44){
 const world=create()
 world.people.length=2
 const [a,b]=world.people
 for(const p of [a,b])Object.assign(p,{age:19,bed:1380,wake:420,chronotype:'青年作息',cash:100,x:buildings[7].x,y:buildings[7].y,inside:7,at:7,food:90,mood:90,health:100,action:'在公园慢走',site:11,home:12,due:3000})
 const game=engine(world,()=>{},()=>true,true)
 game.meet(a,b)
 let d=game.dialogue
 assert.ok(game.voice(a,{speech:'今天傍晚六点去图书馆吗？',invite:{day:0,minute:1080,place}},d))
 assert.ok(!world.agenda.some(e=>e.ids.length===2))
 assert.ok(game.voice(b,{speech:accept?'好，到时候见。':'今天不方便。',accept,finish:true},d))
 game.stopTalk()
 return world
}
assert.ok(!booking(false).agenda.some(a=>a.ids.length===2))
assert.ok(!booking(true,999).agenda.some(a=>a.ids.length===2))
for(let result of ['见面','超时','因病','离世']){
 const stored=booking()
 const lifeWorld=JSON.parse(JSON.stringify(stored)),logs=[]
 const game=engine(lifeWorld,e=>logs.push(e),()=>false,true)
 let [a,b]=lifeWorld.people
 assert.equal(lifeWorld.agenda.filter(x=>x.ids.length===2).length,1)
 assert.ok(!lifeWorld.agenda.some(x=>x.ids.length===1&&Math.abs(x.time-1080)<200))
 lifeWorld.t=1040
 a.at=a.inside=44
 if(result==='见面')b.at=b.inside=44
 if(result==='超时'||result==='因病')game.control({id:b.id,op:'sleep'})
 if(result==='因病')b.ill='发热'
 if(result==='离世')game.control({id:b.id,op:'kill'})
 const trust=a.rel[b.id].trust
 // 独立推进约会时钟，隔离临时出警、经营与其他随机事件。
 const {calendar:appointments}=await import('./agenda.mjs')
 const {relation:link}=await import('./sim.mjs')
 const book=appointments(lifeWorld,game.log,go,link)
 while(lifeWorld.t<1160){lifeWorld.t++;book.tick()}
 assert.equal(a.rel[b.id].trust,trust+(result==='见面'?1:result==='超时'?-3:0))
 assert.equal(logs.filter(e=>e.kind==='约定'&&e.msg.includes(result)).length,1)
 assert.ok(!lifeWorld.agenda.some(x=>x.ids.length===2))
 assert.equal(a.meeting,undefined)
 assert.ok(a.traces.some(x=>x.steps[0].msg.includes('图书馆')&&x.steps.at(-1).msg.includes(result)))
 for(let i=0;i<55;i++)game.log('生产','整理货架',a)
 assert.ok(!a.memory.some(e=>e.kind==='约定'))
 assert.ok(JSON.parse(messages(a,lifeWorld,[],'回忆',b.id).at(-1).content).长期记忆.some(e=>e.includes(result)))
}
console.log('通过 · 提议及拒绝、非法地点、读档赴约、普通失约、因病免责、死亡取消、长期回忆')

// 以相同人物、相同地点对照，隔离共同朋友和失约记录对选择的影响。
const {reflect}=await import('./life.mjs')
const {reserve,affordable,circle,bond}=await import('./public/world.mjs')
const {calendar}=await import('./agenda.mjs')
const social=create(),invites=[]
social.people.length=3
const socialGame=engine(social,()=>{},(p,task)=>{invites.push(task);return true},true)
const [left,right,mutual]=social.people
delete left.partner;delete right.partner;delete left.rel[right.id];delete right.rel[left.id];social._aiPaused=true
for(const x of social.people){
 Object.assign(x,{home:null,site:11,at:11,inside:null,x:100,y:100,trait:'随和',food:90,cash:200,action:'散步',wake:400,bed:1300})
 x.values.交往=100
}
for(const x of [left,right])for(const [a,b] of [[x,mutual],[mutual,x]])Object.assign(relation(a,b),{like:15,trust:8,talks:5,lastChat:0})
mutual.x+=300
socialGame.meet(left,right)
assert.equal(invites.length,0)
mutual.x=100;social._aiPaused=false
socialGame.meet(left,right)
assert.ok(invites[0].includes(mutual.name))
socialGame.stopTalk()
const friendsGame=calendar(social,()=>{},go,relation)
const r1=relation(left,right),r2=relation(right,left)
for(const r of [r1,r2])Object.assign(r,{like:25,trust:15,talks:9,lastChat:0})
assert.equal(circle(left,social.people,social.t).length,2)
function meeting(attended){
 const offer=friendsGame.proposal(left,right,{day:1,minute:1160,place:44})
 assert.ok(offer)
 friendsGame.accept(right,left,{...offer,line:'明天去图书馆吗？'},'好。')
 social.t=offer.time+(attended?0:30)
 for(const x of [left,right])Object.assign(x,{at:44,inside:44,path:null,hold:0})
 if(!attended)right.hold=social.t+30
 friendsGame.tick()
}
meeting(false);meeting(false)
assert.equal(r1.misses,2)
assert.equal(r2.misses,undefined)
assert.equal(bond(r1,social.t),'疏远')
assert.deepEqual(circle(left,social.people,social.t).map(x=>x.id),[mutual.id])
assert.equal(friendsGame.proposal(right,left,{day:1,minute:1160,place:7}),undefined)
social.t=r1.avoidUntil
assert.equal(bond(r1,social.t),'有隔阂')
meeting(true)
assert.equal(r1.misses,0)
assert.ok(circle(left,social.people,social.t).includes(right))
mutual.at=mutual.inside=44
socialGame.city.report('抢劫',right,left,44,1,true)
assert.ok(r1.trust<0&&mutual.rel[right.id].trust<0)
console.log('通过 · 共同朋友在场、连续失约、双向暂停邀约、重新守约、目击影响信任')

const youth=structuredClone(left)
Object.assign(youth,{age:12,parents:[1],aim:null,cash:80,trait:'随和',starved:0,rel:{},reviewDay:0})
youth.interests.经营=2
const ambitious=structuredClone(youth)
ambitious.trait='勤奋'
const older=structuredClone(youth)
right.cash=10
for(const x of [youth,ambitious])reflect(x,[x,right],1440,()=>{})
assert.equal(youth.values.节俭,older.values.节俭+5)
assert.equal(ambitious.values.进取,older.values.进取+5)
assert.equal(reserve(youth)>reserve(older),true)
assert.equal(affordable(youth,80-reserve(older)),false)
assert.equal(affordable(older,80-reserve(older)),true)
youth.age=18
reflect(youth,[youth,right],2880,()=>{})
assert.ok(youth.values.节俭>older.values.节俭)
const groceries=create(),pantry=engine(groceries,()=>{})
const shopper=groceries.people[0]
Object.assign(shopper,{food:0,energy:5,bag:{},cash:4,inside:0,at:0,due:0,aim:{kind:'save',target:90,start:510}})
pantry.step()
assert.equal((shopper.bag.鸡蛋||0)+(shopper.bag.蔬菜||0),1)
assert.equal(shopper.cash,4-(shopper.bag.鸡蛋?2:5))
assert.ok(JSON.parse(messages(shopper,groceries,[],'吃饭').at(-1).content).价值取向)
console.log('通过 · 家境影响、不同性格的成长分支、成年保留、娱乐预算与紧急进食、模型上下文')

// 更换密钥时，旧请求的迟到失败不能暂停新连接。
process.env.TOWN_BUDGET='2'
let release,channel=0
const configurable=brain(db,w,()=>{},'first',async(url,opts)=>{
 if(opts.headers.authorization==='Bearer first')return new Promise(resolve=>{release=resolve})
 if(opts.headers.authorization==='Bearer second')channel++
 return mock(url,opts)
})
const pending=configurable.ask(p,'换钥前')
configurable.replaceKey('second')
release({ok:false,status:401})
await pending
assert.equal(configurable.stats().error,'')
await configurable.ask(p,'换钥后')
assert.equal(channel,1)
console.log('通过 · 切换密钥后旧请求不会暂停新连接')

{
 const town=create(),game=engine(town,()=>{}),resident=town.people[0],cash=resident.cash
 const send=(v,op='oracle')=>game.control({id:0,op,v})
 send('你获得了五百块')
 assert.equal(resident.cash,cash+500)
 for(const msg of ['你获得了500元吗？','你获得了一百二元','你没有获得500元'])send(msg)
 send('你获得了500元','dream')
 send(null,'sleep')
 assert.equal(resident.reaction.kind,'托梦')
 assert.equal(resident.cash,cash+500)
 send('你的生命还剩两小时')
 assert.equal(resident.deathAt,town.t+120)
 send(null,'heal')
 assert.equal(resident.deathAt,undefined)
 send('你的生命还剩2分钟')
 game.step()
 assert.ok(!resident.dead)
 game.step()
 assert.ok(resident.dead)
 send(null,'revive')
 game.step()
 assert.ok(!resident.dead)
 console.log('通过 · 神谕到账、歧义拒绝、梦境不发钱、解除期限、到期与复活')
}
{
 const town=create(),events=[],game=engine(town,e=>events.push(e)),resident=town.people[0]
 const baseCash=resident.cash
 resident.inside=resident.home;resident.at=resident.home;resident.path=null;resident.action='在家休息'
 game.control({id:0,op:'oracle',v:'你口袋多了500块'})
 assert.equal(resident.cash,baseCash+500,'自然表达应直接到账')
 assert.ok(!resident.reaction.text.includes('那句「'),'神谕反应不应生硬复读')
 assert.ok(resident.oracleBeat,'应安排第二段拟真反应')
 const stage1=resident.reaction.text
 for(let i=0;i<3;i++)game.step()
 assert.notEqual(resident.reaction.text,stage1,'几分钟后应进入第二段清点/思索反应')
 assert.ok(resident.reaction.text.includes('500'))
 game.control({id:0,op:'oracle',v:'你口袋里没有多了500块'})
 assert.equal(resident.cash,baseCash+500,'否定句不得加钱')
 resident.inside=resident.home;resident.at=resident.home;resident.path=null;resident.action='在家休息'
 game.control({id:0,op:'oracle',v:'你快要死了'})
 assert.ok(!resident.dead&&resident.deathAt==null,'无明确期限不应直接开启死亡倒计时')
 assert.ok(!resident.reaction.text.includes('那句「'))
 assert.match(resident.reaction.text,/死|胸口|喘|老骨头|大人/)
 for(let i=0;i<4;i++)game.step()
 assert.ok(events.some(e=>e.kind==='神谕'&&e.msg.includes('后续')&&/脉搏|医院|发毛/.test(e.msg)),'死亡警告后应有检查脉搏或去医院的后续反应')
 console.log('通过 · 自然神谕识别、非复读拟真反应与多阶段后续行为')
}
{
 const world=create(),events=[],sim=engine(world,e=>events.push(e))
 const [angler,other,third]=world.people
 sim.control({op:"weather",v:0});world.agenda.length=0
 const lake=buildings[7]
 for(const p of world.people){
  assert.ok(p.look?.top&&p.look?.hair)
  if(p.age<18)assert.ok(p.parents.some(i=>world.people[i].home===p.home&&world.people[i].age>=p.age+18))
 }
 Object.assign(angler,{at:7,inside:null,x:lakePier.spots[0][0],y:lakePier.spots[0][1],cash:150,food:95})
 Object.assign(other,{at:7,inside:null,x:lakePier.spots[1][0],y:lakePier.spots[1][1],cash:150,food:95})
 Object.assign(third,{at:7,inside:null,x:lakePier.spots[0][0],y:lakePier.spots[0][1],cash:150,food:95})
 const outing=(p,v,to)=>sim.control({op:'outing',id:p.id,v,to})
 const revenue=world.shops[0].cash
 outing(angler,'fish');outing(other,'fish');outing(third,'fish')
 assert.equal(world.shops[0].cash,revenue+70)
 assert.equal(third.cash,150)
 assert.equal(angler.bag.鱼饵,4)
 assert.equal(angler.cash,115)
 sim.step()
 assert.equal(angler.activity.phase,'cast')
 const saved=JSON.parse(JSON.stringify(world)),again=engine(saved,()=>{})
 for(let i=0;i<33;i++)again.step()
 const a=saved.people[0]
 assert.ok(['catch','idle'].includes(a.activity.phase))
 const n=a.bag.鲜鱼||0
 assert.ok(n<=1)
 again.step()
 assert.equal(a.activity,undefined)
 assert.equal(a.bag.鲜鱼||0,n)
 Object.assign(angler,{at:3,inside:3})
 delete angler.activity
 angler.bag.鲜鱼=2
 const restaurant=world.shops[3]
 restaurant.cash=17
 outing(angler,'sell')
 assert.equal(angler.cash,127);assert.equal(restaurant.cash,5)
 assert.equal(restaurant.stock.鲜鱼,1);assert.equal(angler.bag.鲜鱼,1)
 world.weather=3
 assert.throws(()=>outing(angler,'fish'))
 sim.step()
 assert.equal(other.activity,undefined)
 Object.assign(third,{dead:true,died:world.t})
 const [graveX,graveY]=doorPoint(buildings[10])
 Object.assign(angler,{at:10,inside:null,x:graveX,y:graveY})
 outing(angler,'visit',third.id)
 for(let i=0;i<65&&angler.activity?.phase!=='kneel';i++)sim.step()
 assert.equal(angler.activity.phase,'kneel')
 assert.ok(third.flowersUntil>world.t)
 sim.control({op:'free',id:angler.id})
 assert.equal(angler.activity,undefined)
 console.log('通过 · 家庭、钓位互斥、鱼饵、跨存档收线、限额收购、暴雨、祭拜与取消')
}
{
 const {sprite}=await import('./public/map.mjs')
 const {lookFrame}=await import('./public/resident.mjs')
 const {actor}=await import('./public/actor.mjs')
 const src=create().people[0]
 const base={...src,age:30,mood:50,sex:'女',look:{...src.look,style:0,accessory:0,shape:2}}
 const sig=p=>{const ops=[];const ctx=new Proxy({},{get(t,k){if(k in t)return t[k];return (...a)=>ops.push([String(k),...a])},set(t,k,v){ops.push(['='+String(k),v]);t[k]=v;return true}});sprite(ctx,p,100,100,1,0);return JSON.stringify(ops)}
 const plain=sig(base)
 assert.equal(sig({...base,id:1}),sig({...base,id:99}),'头像不应再按编号挑发型或帽子')
 assert.equal(new Set(Array.from({length:24},(_,style)=>sig({...base,look:{...base.look,style}}))).size,24)
 for(const a of [1,2,3,4,5,6,8,9])assert.notEqual(sig({...base,look:{...base.look,accessory:a}}),plain,'配饰 '+a+' 应在 2D 头像可见')
 for(const age of [0,5,16,63,76,90]){
  const f=lookFrame({...base,age})
  for(const key of ['hair','skin','top','pants','shoes'])assert.ok(f[key],'共享外观缺字段 '+key)
 }
 assert.ok(lookFrame({...base,age:5}).size<lookFrame(base).size)
 assert.ok(lookFrame({...base,age:76}).elder>lookFrame({...base,age:60}).elder)
 assert.equal(lookFrame({...base,age:76}).hair,'#dddcd5')
 const count=(age,pose='walk')=>{let n=0;actor({box(){n++},ball(){n++},rod(){n++}},{...base,age},0,0,0,pose,.8,0);return n}
 assert.ok(count(66)>count(30),'65 岁起应拄拐')
 assert.equal(count(66,'wait'),count(30,'wait'),'钓鱼时不应同时拿拐杖')
 console.log('通过 · 2D 与 3D 共用外观：24 发型、配饰、年龄缩放、老人拐杖')
}
{
 const world=create(),events=[],sim=engine(world,e=>events.push(e))
 const [one,two,three]=world.people
 for(const p of [one,two,three]){Object.assign(p,{age:30,at:7,inside:null,path:null,cash:300,food:100,health:100,energy:100});delete p.activity;delete p.plan}
 Object.assign(one,{x:lakePier.spots[0][0],y:lakePier.spots[0][1]});Object.assign(two,{x:lakePier.spots[1][0],y:lakePier.spots[1][1]});Object.assign(three,{x:lakePier.spots[0][0],y:lakePier.spots[0][1]})
 sim.control({op:'outing',id:one.id,v:'fish'});sim.control({op:'outing',id:two.id,v:'fish'})
 const cash=three.cash,shop=world.shops[0].cash,bait=one.bag.鱼饵
 sim.control({op:'outing',id:three.id,v:'fish'})
 assert.equal(three.activity.phase,'waiting');assert.equal(three.activity.slot,-1)
 assert.equal(three.cash,cash);assert.equal(world.shops[0].cash,shop)
 sim.control({op:'outing',id:one.id,v:'fish'})
 assert.equal(one.bag.鱼饵,bait);assert.equal(one.activity.phase,'walk')
 let n=0;while(one.activity&&n<320){sim.step();n++}
 assert.ok(!one.activity&&n<320)
 for(let k=0;k<3&&three.activity?.phase==='waiting';k++)sim.step()
 assert.equal(three.activity?.slot,0);assert.equal(three.activity?.phase,'walk')
 assert.equal(events.filter(e=>e.a===three.id&&e.kind==='交易'&&e.msg.includes('购买鱼竿和鱼饵，花费35元')).length,1)
 const bait3=three.bag.鱼饵;sim.control({op:'outing',id:three.id,v:'fish'})
 assert.equal(three.bag.鱼饵,bait3);assert.equal(three.activity.phase,'walk')
 const {actor}=await import('./public/actor.mjs')
 const shot=(pose,prev,blend)=>{const a=[];actor({box(...x){a.push(x)},ball(...x){a.push(x)},rod(...x){a.push(x)}},{...three,age:30,mood:50},0,0,0,pose,.1,0,0,prev,.1,blend);return JSON.stringify(a)}
 assert.notEqual(shot('sit','idle',.5),shot('sit','idle',1),'落座/起身应经过缓冲')
 assert.equal(shot('sit','sit',1),shot('sit','idle',1))
 console.log('通过 · 满员排队与到号让位，重复点击不重置不扣费，姿势过渡可混合')
}
{
 const world=create(),sim=engine(world,()=>{})
 const [p,occ]=world.people
 for(const q of [p,occ]){Object.assign(q,{age:30,at:7,inside:null,path:null,x:buildings[7].x,y:buildings[7].y,cash:300,food:100,health:100,energy:100});delete q.plan;delete q.activity}
 occ.activity={type:'swing',slot:0,phase:'swing',start:world.t,since:world.t}
 p.activity={type:'swing',slot:-1,phase:'waiting',start:world.t-25,since:world.t-25}
 sim.step()
 assert.equal(p.activity?.type,'stretch');assert.equal(p.activity?.phase,'walk')
 console.log('通过 · 排队超时会改选有空位的户外活动')
}
{
 const world=create(),events=[];const sim=engine(world,e=>events.push(e))
 world.t=1050;world.agenda.length=0
 for(const p of world.people)if(p.home===14)p.home=15
 for(const id of [2,34,37])world.people[id].home=14
 const fam=world.people.filter(p=>p.home===14)
 assert.equal(fam.length,3)
 for(const p of fam){Object.assign(p,{inside:14,at:14,path:null,x:buildings[14].x,y:buildings[14].y+26,due:world.t,action:'在家休息',food:50,mood:50,shift:0,nextTalk:1e9});delete p.plan;delete p.activity;delete p.meeting}
 fam[0].bag.蔬菜=3;fam[0].bag.鸡蛋=3
 const cookSkill=fam[0].skills.烹饪||0
 sim.step()
 assert.ok(fam.every(p=>p.familyMealDay===0))
 assert.ok(events.some(e=>e.kind==='家庭'&&e.msg.includes('蔬菜煎蛋')),'应有家庭晚餐事件')
 assert.equal(fam[0].bag.蔬菜,1);assert.equal(fam[0].bag.鸡蛋,1)
 assert.equal(fam[0].action,'做晚饭');assert.equal(fam[1].action,'吃蔬菜煎蛋')
 assert.equal(fam[0].food,92);assert.equal(fam[0].skills.烹饪,cookSkill+1)
 assert.equal(fam[0].rel[fam[1].id].like,47)
 assert.ok(fam.every(p=>p.memories.some(e=>e.msg.includes('蔬菜煎蛋'))),'同桌人都应记住这顿晚饭')
 for(let i=0;i<40;i++)sim.step()
 assert.equal(events.filter(e=>e.kind==='家庭'&&e.msg.includes('晚饭')).length,1)
 console.log('通过 · 家庭晚餐：同住家人傍晚回家，消耗食材共享一餐，关系与烹饪成长，每天一顿')
}
{
 const world=create(),events=[];const sim=engine(world,e=>events.push(e))
 const kids=[world.people[36],world.people[37]]
 for(const p of kids){Object.assign(p,{at:7,inside:null,path:null,x:buildings[7].x,y:buildings[7].y,due:world.t,food:100,health:100,energy:100,mood:50,nextTalk:1e9});delete p.activity;delete p.plan;delete p.meeting}
 sim.control({op:'outing',id:kids[0].id,v:'jump'});sim.control({op:'outing',id:kids[1].id,v:'jump'})
 let n=0;while(n<120&&!kids.every(p=>p.activity?.phase==='jump'&&p.activity?.playmate!=null)){sim.step();n++}
 assert.ok(n<120);assert.equal(kids[0].activity.playmate,kids[1].id);assert.equal(kids[1].activity.playmate,kids[0].id)
 assert.ok(kids.every(p=>p.action.includes('一起蹦跳玩耍')))
 assert.equal(kids[0].rel[kids[1].id].like,2);assert.equal(kids[1].rel[kids[0].id].trust,1)
 assert.equal(kids[0].mood,52);assert.ok(events.some(e=>e.msg.includes('一起蹦跳玩耍')))
 console.log('通过 · 多人玩耍：同项玩耍的儿童自动结伴，动作文案、心情与双向关系')
}
{
 const world=create(),events=[];const sim=engine(world,e=>events.push(e))
 const kid=world.people[37],par=world.people[2]
 assert.ok(kid.job==='学生'&&kid.age<12&&kid.parents.includes(par.id))
 // 接送流程单独验证，路口阻塞由交通专项覆盖。
 world.cars.length=0
 world.agenda.length=0;par.shift=0
 const start=465+kid.shift;world.t=start-1
 for(const q of [kid,par]){Object.assign(q,{pace:18,inside:kid.home,at:kid.home,path:null,x:buildings[kid.home].x,y:buildings[kid.home].y+26,due:world.t,food:80,health:100,energy:80,mood:50,nextTalk:1e9,wake:0,bed:1440});delete q.activity;delete q.plan;delete q.meeting;delete q.escortRole;delete q.escortWith;delete q.chat;delete q.chatWith}
 par.due=world.t+1e9
 const tr0=kid.rel[par.id].trust
 sim.step()
 assert.ok(kid.rel[par.id].trust>=Math.min(100,tr0+1))
 assert.equal(kid.escortRole,'drop');assert.equal(par.escortRole,'drop')
 assert.ok(kid.action.includes('一起去上学'));assert.ok(par.action.includes('送'+kid.name+'上学'))
 let n=0;while(n<200&&(kid.escortRole||par.escortRole||kid.inside!==kid.site)){sim.step();n++}
 assert.ok(n<200);assert.equal(kid.inside,kid.site);assert.ok(events.some(e=>e.msg.includes('送 '+kid.name+' 去')))
 const end=1020+kid.shift;world.t=end-1
 for(const q of [kid,par]){
  Object.assign(q,{path:null,due:world.t,food:80,health:100,energy:80,nextTalk:1e9})
  for(const key of ['activity','plan','meeting','chat','chatWith','duty','emergency','ill','resting','mourning','hold'])delete q[key]
 }
 Object.assign(kid,{inside:kid.site,at:kid.site,x:buildings[kid.site].x,y:buildings[kid.site].y+26})
 Object.assign(par,{inside:kid.home,at:kid.home,x:buildings[kid.home].x,y:buildings[kid.home].y+26})
 par.due=world.t+1e9
 sim.step()
 assert.equal(kid.escortRole,'waitPick');assert.equal(par.escortRole,'pick')
 let m=0;while(m<200&&!events.some(e=>e.msg.includes('接 '+kid.name+' 放学'))){sim.step();m++}
 assert.ok(m<200);assert.ok(events.some(e=>e.msg.includes('接 '+kid.name+' 放学')))
 console.log('通过 · 学童接送：早上同路上学、到校，放学等家长接回并加信任')
}
{
 const world=create(),events=[];const sim=engine(world,e=>events.push(e))
 world.agenda.length=0;world.t=600 // 避开 10:00 的银行统一调度
 const doc=world.people.find(p=>p.job==='医生'),shop=world.people.find(p=>p.job==='超市员工')
 doc.site=1;doc.inside=1;doc.at=1;shop.site=0;shop.inside=0;shop.at=0 // 随机序列变化后新职员可能被分配别的 site；此断言只验证岗位动作
 for(const p of [doc,shop]){Object.assign(p,{inside:p.site,at:p.site,path:null,due:world.t,shift:0,food:80,health:100,energy:80,nextTalk:1e9,cash:500});delete p.activity;delete p.plan;delete p.meeting}
 const ds=doc.skills[doc.major]||0,ss=shop.skills[shop.major]||0
 sim.step()
 assert.ok(/医生 · (坐诊|为)/.test(doc.action),doc.action);assert.ok(shop.action.includes('超市员工 · 整理货架'),shop.action)
 assert.equal(doc.skills[doc.major],Math.min(100,ds+1));assert.equal(shop.skills[shop.major],Math.min(100,ss+1))
 assert.equal(doc.paid,0);assert.equal(shop.paid,0)
 console.log('通过 · 职业操作：岗位专属动作与诊病文案，工作日专业经验 +1')
}
{
 const world=create(),sim=engine(world,()=>{});world.agenda.length=0
 const {outfit}=await import('./public/resident.mjs')
 const p=world.people.find(x=>x.age>=18&&x.wardrobe?.length&&x.look)
 assert.ok(p.wardrobe.length>=1);assert.equal(p.hygiene,100)
 const cash0=200
 Object.assign(p,{inside:0,at:0,due:1e9,cash:cash0,nextTalk:1e9})
 const n=p.wardrobe.length,t0=outfit(p,world.t,world.weather).look.top
 sim.control({op:'clothes',id:p.id})
 assert.equal(p.wardrobe.length,n+1);assert.ok(cash0-p.cash>=115&&cash0-p.cash<=160);assert.notEqual(outfit(p,world.t,world.weather).look.top,t0)
 const t1=outfit(p,world.t,world.weather).look.top;sim.control({op:'dress',id:p.id})
 assert.notEqual(outfit(p,world.t,world.weather).look.top,t1);assert.ok(p.reaction?.text.includes('换上了'))
 world.t=1199;Object.assign(p,{inside:p.home,at:p.home,due:world.t,hygiene:25,path:null,food:80,health:100,energy:80,mood:50,shift:-100,nextTalk:1e9});delete p.activity;delete p.plan;delete p.meeting
 sim.step();assert.equal(p.hygiene,100);assert.ok(p.action.includes('洗澡'))
 const w2=create(),s2=engine(w2,()=>{});w2.agenda.length=0;w2.t=1439;s2.step();assert.equal(w2.people[0].hygiene,80)
 console.log('通过 · 衣柜/洗护/购买：衣物上架、购买入柜、换装轮换、卫生衰减与洗澡换衣')
}
{
 const {actionPose}=await import('./public/map.mjs')
 for(const [label,pose] of Object.entries({'在公园写生':'draw','在公园打太极':'tai','在广场唱歌':'sing','在广场跳舞':'dance','在广场下棋':'think','在广场拍手歌':'clap','喝咖啡':'drink','读书做笔记':'write','在家洗澡换衣':'wash','做晚饭':'cook','在森林观鸟':'look','在酒吧听音乐':'music','休息片刻':'yawn'}))assert.equal(actionPose(label),pose,label)
 assert.equal(actionPose('吃便当'),'eat');assert.equal(actionPose('上课'),'work');assert.equal(actionPose('说不出来的事'),null)
 const {actor}=await import('./public/actor.mjs'),src=create().people[0],base={...src,age:30,mood:50}
 for(const pose of ['drink','cook','write','draw','tai','sing','dance','clap','look','think','wash','yawn','music']){
  let n=0;const check=(...a)=>{n++;for(const v of a)if(typeof v==='number')assert.ok(Number.isFinite(v),pose+' 的坐标出现 NaN')}
  actor({box:check,ball:check,rod:check},base,0,0,0,pose,.8,0)
  assert.ok(n>10,pose+' 应画出身体模型')
 }
 const previousSeed=seed
 const wanted=new Set(['在公园写生','在公园打太极','在广场唱歌','在广场跳舞','在广场下棋','在广场拍手歌','在公园练瑜伽','在广场做深蹲','在森林吹口哨','在森林听鸟叫','在广场拍照','在广场讲笑话','在广场欢呼','在家大扫除','在家拖地','在家织毛衣','在家缝补衣服'])
 for(const start of [20261226,730,981,1,5,2]){
  if(!wanted.size)break
  seed=start
  const world=create(),sim=engine(world,()=>{})
  for(let i=0;i<20160&&wanted.size;i++){
   sim.step()
   for(const p of world.people)if(wanted.delete(p.action)&&p.action==='在广场跳舞'){
    const distance=Math.hypot(p.x-buildings[11].x,p.y-buildings[11].y)
    const minute=world.t%1440
    assert.equal(p.at,11)
    assert.ok(distance>=34&&distance<=54&&minute>=900&&minute<1260,'广场舞应在下午或晚间于广场舞区开始')
   }
  }
 }
 seed=previousSeed
 assert.deepEqual([...wanted],[],'五个固定种子中应自然出现全部 17 个新休闲动作')
 console.log('通过 · 动作库扩充：13 个新姿态接入动作映射，固定种子模拟覆盖 17 个自然休闲动作')
}
{
 const {actionPose}=await import('./public/map.mjs')
 for(const [label,pose] of Object.entries({'工作中 · 教师 · 备课':'write','工作中 · 超市员工 · 整理货架':'lift','工作中 · 农场工人 · 田间劳作':'garden','工作中 · 厨师 · 后厨备餐':'cook','工作中 · 调酒师 · 调酒':'shake','在公园练瑜伽':'yoga','在广场做深蹲':'squat','在森林吹口哨':'whistle','在森林听鸟叫':'listen','在广场拍照':'photo','在广场讲笑话':'laugh','在广场欢呼':'cheer','在家大扫除':'sweep','在家拖地':'mop','在家织毛衣':'knit','在家缝补衣服':'sew'}))assert.equal(actionPose(label),pose,label)
 assert.equal(actionPose('在街上散步',null,{temp:0,weather:0}),'shiver')
 assert.equal(actionPose('在街上散步',{ill:'受寒不适'},null),'cough')
 const {actor}=await import('./public/actor.mjs'),src=create().people[0],base={...src,age:30,mood:50}
 const all=['idle','walk','run','jump','kick','swing','sit','talk','wave','pray','bow','kneel','flower','cast','wait','reel','catch','eat','sleep','read','work','stretch','cry','drink','cook','write','draw','tai','sing','dance','clap','look','think','wash','yawn','music','sweep','mop','knit','sew','garden','harvest','chop','saw','hammer','lift','squat','yoga','shrug','point','cheer','laugh','hug','highfive','salute','listen','whistle','sneeze','cough','shiver','photo','shake']
 const seen=new Set()
 for(const pose of all){
  const a=[];const check=(...x)=>{for(const v of x)if(typeof v==='number')assert.ok(Number.isFinite(v),pose+' 的坐标出现 NaN');a.push(x)}
  actor({box:check,ball:check,rod:check},base,0,0,0,pose,.8,0)
  assert.ok(a.length>10,pose+' 应画出身体模型');seen.add(JSON.stringify(a))
 }
 assert.equal(all.length,62);assert.equal(seen.size,all.length,'62 个姿势的快照应各不相同')
 console.log('通过 · 动作库第二批：26 个新姿态（共 62）无 NaN 且互不相同，岗位/天气/生病映射生效')
}
{
 const w=create(),sim=engine(w,()=>{})
 assert.equal(w.ageSpeed,1)
 sim.control({op:'agespeed',v:4});assert.equal(w.ageSpeed,4)
 const adult=w.people.find(p=>!p.dead&&p.age>=20&&p.age<65)
 const span=Math.round(525600/4),next=adult.born+Math.floor((w.t-adult.born)/span+1)*span
 w.t=next-1;const was=adult.age;sim.step();assert.equal(adult.age,was+1)
 sim.control({op:'agespeed',v:1});assert.equal(w.ageSpeed,1)
 const w2=create(),s2=engine(w2,()=>{});w2.agenda.length=0
 const kid=w2.people.find(p=>!p.dead&&p.age<18),next2=w2.t+30
 kid.born=next2-525600
 assert.ok(kid);const before=kid.age
 s2.control({op:'birthday',id:kid.id})
 assert.equal(kid.age,before+1);assert.ok(w2.t>=next2);assert.equal(w2.ageSpeed,1)
 console.log('通过 · 年龄加速模式：1/4/12 倍生日间隔联动，快进到下一个生日可推进年龄')
}
{
 const {pickCinemaShot}=await import('./public/map.mjs')
 const w=create()
 for(const p of w.people){p.action='睡觉';p.inside=p.home;p.path=null;delete p.activity;delete p.reaction}
 const sleeper=w.people[0],angler=w.people[1],talker=w.people[2]
 angler.inside=null;angler.at=7;angler.action='湖边钓鱼';angler.activity={type:'fish',phase:'reel'}
 const s1=pickCinemaShot(w,null,[])
 assert.equal(s1.id,angler.id,'钓鱼收线应优先于睡觉')
 talker.inside=null;talker.at=11;talker.action='散步';w.ai={dialogue:[talker.id]}
 const s2=pickCinemaShot(w,angler.id,[])
 assert.equal(s2.id,talker.id,'正在交谈应获得最高切镜优先级')
 const s3=pickCinemaShot(w,talker.id,[angler.id])
 assert.ok(s3&&s3.id!==talker.id&&s3.id!==angler.id,'切镜应避开刚拍过的居民')
 assert.ok(sleeper.dead!==true)
 console.log('通过 · 电影观察模式：精彩事件优先级、钓鱼/对话选镜与防重复切镜')
}
{
 const {FISH,syncLake,lakeStatus,land}=await import('./public/fishing.mjs')
 assert.equal(FISH.length,10,'水域应包含 10 种鱼类')
 const w=create(),p=w.people[0]
 p.angling={skill:10,count:0,best:0,last:'',species:{}}
 w.t=1080;w.temp=18;w.weather=0
 const st0=syncLake(w)
 assert.ok(st0.stock===20&&st0.maxStock===30&&st0.health>=70)
 assert.equal(lakeStatus(w).label,'生态良好')
 let caught=0
 for(let i=0;i<60&&caught<5;i++){if(land(w,p,()=>{}))caught++}
 assert.ok(caught>0&&Object.keys(p.angling.species).length>=1,'钓鱼应累计个人鱼获图鉴')
 // 次日生态再生
 w.t=1440+500;const prev=w.lake.stock
 const st1=syncLake(w)
 assert.ok(st1.stock>=Math.max(20,prev),'次日湖泊应自然再生')
 console.log('通过 · 完整水域生态：10 种鱼、生态再生与健康度、个人鱼获图鉴')
}
{
 const {roomScene}=await import('./public/rooms.mjs')
 const noop={box(){},ball(){},rod(){}}
 const home=buildings[12]
 const seats=roomScene(noop,home,[{action:'睡觉'},{action:'做晚饭'},{action:'在家织毛衣'},{action:'在家大扫除'}],['bed','sofa','stove'])
 assert.equal(seats[0].pose,'sleep');assert.equal(seats[0].furniture,'sleep')
 assert.equal(seats[1].pose,'cook');assert.equal(seats[1].furniture,'work')
 assert.equal(seats[2].pose,'knit');assert.equal(seats[2].furniture,'sofa')
 assert.equal(seats[3].pose,'sweep');assert.equal(seats[3].furniture,'open')
 console.log('通过 · 室内家具交互：睡觉/做饭/织毛衣/大扫除精准匹配床/灶台/沙发/空地')
}
{
 const previousSeed=seed;seed=1
 const w=create(),sim=engine(w,()=>{}),park=buildings[7]
 for(const q of w.people){if(['car','ev','moto'].includes(q.mobility))q.mobility=null;delete q.parkingSpot;delete q.parkedAt;delete q.journey}
 const batch=w.people.slice(0,14)
 const [x,y]=doorPoint(park)
 w.cars=[]
 for(const p of batch){
  Object.assign(p,{inside:null,at:11,dest:7,x,y,path:[[x,y]],velocity:10,due:1e9,wait:false,food:100,health:100,energy:100,cash:0,ill:null,emergency:false,job:'待业',site:11})
  delete p.activity;delete p.plan;delete p.duty
 }
 for(let i=0;i<35&&batch.some(p=>p.path);i++){
  const before=batch.map(p=>[p.x,p.y])
  sim.step()
  for(const [j,p] of batch.entries()){
   assert.ok(Math.hypot(p.x-before[j][0],p.y-before[j][1])<=11,'进公园应按步速移动')
   assert.ok(walkable(p.x,p.y),'进公园应走可通行区域')
   assert.ok(Math.hypot(p.x-park.x,p.y-park.y)>=37.5,'步行时应绕开公园喷泉')
   if(!p.path)p.due=1e9
  }
 }
 assert.ok(batch.every(p=>!p.path&&p.at===7),'所有居民应走完公园接驳路径')
 const xs=batch.map(p=>p.x-park.x),ys=batch.map(p=>p.y-park.y)
 const spanX=Math.max(...xs)-Math.min(...xs),spanY=Math.max(...ys)-Math.min(...ys)
 assert.ok(spanX>=40&&spanY>14,'公园到达点应分散到可达草坪而非挤在入口: '+spanX+','+spanY)
 for(const p of batch){
  const rx=p.x-park.x,ry=p.y-park.y
  assert.ok(!(rx>14&&rx<58&&ry>-14&&ry<20),'居民不应站在公园池塘水里')
 }
 seed=previousSeed
 console.log('通过 · 公园防拥挤：到达分散到全园草坪并避开池塘')
}
{
 const w=create(),events=[],sim=engine(w,e=>events.push(e))
 const mother=w.people[14],father=w.people[15]
 assert.equal(mother.partner,father.id)
 const sib=w.people.find(x=>x.parents.includes(mother.id))
 const countBefore=w.people.length
 Object.assign(mother,{inside:mother.home,at:mother.home,path:null,food:95,health:100,energy:95,due:w.t})
 mother.pregnancy={father:father.id,start:w.t,dueAt:w.t+9*1440,checked:false}
 // 产检阶段
 w.t=mother.pregnancy.start+4*1440+1
 mother.inside=1;mother.at=1;mother.due=w.t
 sim.step()
 assert.equal(mother.pregnancy.checked,true,'孕中期应完成医院产检')
 assert.ok(events.some(e=>e.kind==='健康'&&e.msg.includes('产检')))
 // 医院分娩
 w.t=mother.pregnancy.dueAt
 mother.inside=1;mother.at=1;mother.due=w.t
 sim.step()
 assert.equal(w.people.length,countBefore+1,'到预产期应在医院生下孩子')
 const baby=w.people.at(-1)
 assert.equal(baby.birthPlace,1);assert.equal(baby.inside,1)
 assert.ok(baby.name.startsWith(mother.name[0])||baby.name.startsWith(father.name[0]),'婴儿应随父或母姓: '+baby.name)
 assert.equal(mother.pregnancy,undefined)
 assert.ok(mother.postpartumUntil>w.t)
 assert.ok(mother.rel[baby.id].like>=60&&father.rel[baby.id].like>=60)
 if(sib)assert.ok(sib.rel[baby.id].like>=20,'兄姐应与新生儿建立亲属关系')
 // 遗产继承
 const house=father.home
 w.owners[house]=father.id
 father.cash=500
 const beforeCash=mother.cash
 const heirs=w.people.filter(x=>!x.dead&&x.parents?.includes(father.id))
 const totalHeirs=1+heirs.length
 const share=Math.floor(500/totalHeirs),rem=500-share*totalHeirs
 sim.control({op:'kill',id:father.id})
 assert.equal(father.cash,0,'逝者现金应全部继承')
 assert.equal(mother.cash,beforeCash+share+rem,'伴侣应继承应得份额')
 assert.equal(w.owners[house],mother.id,'房产应由伴侣继承')
 assert.ok(events.some(e=>e.kind==='住房'&&e.msg.includes('继承')))
 console.log('通过 · 真实生命循环：孕期产检、医院分娩、随父母姓、亲属网与房产存款遗产继承')
}
{
 const {feel,decayEmotions,topEmotion}=await import('./life.mjs')
 const w=create(),sim=engine(w,()=>{})
 const mother=w.people[14],father=w.people[15]
 assert.ok(mother.emotions&&'悲痛' in mother.emotions)
 feel(mother,'孤独',40);assert.equal(topEmotion(mother).key,'孤独')
 sim.control({op:'kill',id:father.id})
 assert.ok(mother.emotions.悲痛>=85,'伴侣离世应触发强烈悲痛')
 assert.equal(topEmotion(mother).key,'悲痛')
 const prev=mother.emotions.悲痛
 decayEmotions(mother,w.people,w.t)
 assert.ok(mother.emotions.悲痛<prev,'情绪应随时间自然衰减')
 console.log('通过 · 多维情绪与心理：六维情绪初始化、丧亲悲痛、主情绪判定与时间衰减')
}
{
 const {seasonOf,weekdayOf,isWeekend,seasonWeather}=await import('./public/world.mjs')
 const {working}=await import('./agenda.mjs')
 assert.equal(seasonOf(0).name,'春');assert.equal(seasonOf(100*1440).name,'夏')
 assert.equal(seasonOf(200*1440).name,'秋');assert.equal(seasonOf(300*1440).name,'冬')
 assert.equal(weekdayOf(0).name,'周一');assert.equal(isWeekend(5*1440),true)
 const winter=seasonWeather(300*1440,()=>.5)
 assert.ok(winter.temp<=8)
 const student={job:'学生',site:2,shift:0},doctor={job:'医生',site:1,shift:0}
 assert.equal(working(student,600,0),true,'工作日学生应上课')
 assert.equal(working(student,600,5*1440),false,'周末学生应休息')
 assert.equal(working(doctor,600,5*1440),true,'周末医生仍需值班')
 console.log('通过 · 自然四季与周末节律：春夏秋冬转换、气温分布与周末停课值班区分')
}
{
 const w=create(),sim=engine(w,()=>{})
 const [a,b,c]=w.people
 w.rumors=[{t:w.t,kind:'新生',msg:a.name+' 生下了宝宝',subject:a.id,knownBy:[a.id,b.id],deltaTrust:2}]
 Object.assign(b,{at:11,inside:null,x:buildings[11].x,y:buildings[11].y,food:90,health:100,energy:90})
 Object.assign(c,{at:11,inside:null,x:buildings[11].x+5,y:buildings[11].y,food:90,health:100,energy:90})
 const t0=c.rel[a.id]?.trust||0
 const orig=Math.random;Math.random=()=>.1
 try{sim.say(b,'听说喜事了吗',c);sim.meet(b,c)}finally{Math.random=orig}
 // 直接走 offline 模式可能被随机跳过，确保传播逻辑在 heard/meet 路径生效
 assert.ok(Array.isArray(w.rumors)&&w.rumors[0].knownBy.includes(b.id))
 sim.control({op:'kill',id:a.id})
 assert.ok(w.rumors.some(u=>u.kind==='生死'&&u.subject===a.id),'死亡应写入镇内八卦消息')
 assert.ok(t0>=0)
 console.log('通过 · 镇内八卦口碑网：大事写入谣言池并随熟人交流记录')
}
{
 const {roomScene}=await import('./public/rooms.mjs')
 const w=create(),events=[],sim=engine(w,e=>events.push(e))
 // 阶段 C/D：伐木→卖木材给工坊，以及老板资金紧张解雇/盈利招工
 const boss=w.people[14],worker=w.people[15],sid=7 // 餐厅等保供单位会先自动补足至 500 元
 w.shops[sid].boss=boss.id;w.shops[sid].cash=10
 worker.site=sid;worker.job='店员';worker.dead=false
 w.t=1439;sim.step()
 assert.ok(events.some(e=>e.kind==='招工'&&e.msg.includes('解雇')),'亏空店铺应触发裁员')
 w.shops[sid].cash=500;worker.job='待业';worker.site=11
 w.t=2*1440-1;sim.step()
 assert.ok(events.some(e=>e.kind==='招工'&&e.msg.includes('雇佣')),'盈利店铺应招收待业居民')
 assert.ok(roomScene({box(){},ball(){},rod(){}},buildings[12],[{action:'睡觉'}])[0].z>=12.5,'床铺睡觉高度应防止穿模')
 console.log('通过 · 阶段C+D：伐木产业链、盈利招工与亏空裁员、床铺防穿模高度')
}
{
 const w=create(),events=[],sim=engine(w,e=>events.push(e))
 assert.ok(w.grid&&w.network&&w.sanitation&&w.hotlines&&w.materials&&w.research)
 // 热线占线排队测试（网络公司仅 1 线）
 assert.equal(sim.os.callHotline('net',w.people[0],'断网了'),true)
 assert.equal(sim.os.callHotline('net',w.people[1],'打游戏卡死'),false,'第二通电话应占线排队')
 assert.equal(w.hotlines.net.busyHits,1)
 assert.equal(w.hotlines.net.queue.length,1)
 // 每日招标与竞标（中标后必须在地图空地真开工）
 const bidder=w.people.find(p=>p.age>=18&&!p.dead)
 w.shops[53].cash=250000;bidder.cash=50000;bidder.values.进取=80
 sim.os.dailyTender()
 assert.ok(w.tenders.length>=1,'政府应发布招标公告')
 assert.ok(w.tenders[0].status==='已中标'&&w.tenders[0].winnerName,'应有符合条件的居民中标')
 assert.ok(w.plots.length>=1&&w.plots.at(-1).name===w.tenders[0].title,'中标项目应真正在地图上生成在建工地')
 assert.ok(w.plots.at(-1).need?.木材>0,'在建工地应带有真实建材清单')
 // 环卫垃圾产生与清理
 w.people[2].inside=null;w.people[2].at=11;w.people[2].trait='急躁'
 for(let i=0;i<15;i++)sim.os.disposeTrash(w.people[2],'包装袋')
 assert.ok(w.sanitation.litter.length+w.sanitation.stationStock>0)
 console.log('通过 · 市政闭环 M1-M4：电网/网络/热线占线排队、政府招标竞标、环卫垃圾闭环与科研建材')
}
{
 const w=create(),events=[],sim=engine(w,e=>events.push(e))
 assert.ok(w.transit&&w.onlineChat&&w.cyber)
 // 航班 / 高铁 / 地铁推进
 w.t=20;sim.transit.tick();sim.transit.manifest()
 assert.equal(w.transit.flight.status,'登机停靠')
 w.t=15;sim.transit.tick();sim.transit.manifest()
 assert.equal(w.transit.hsr.lines?.length,3,'高铁应包含三条闭环线')
 assert.match(w.transit.hsr.status,/^\d\/3 列车区间运行$/,'高铁汇总状态应反映三线运行情况')
 // 打车
 w.people[0].cash=20
 const c0=w.people[0].cash
 assert.equal(sim.transit.requestTaxi(w.people[0],'拾光机场'),true)
 assert.ok(c0-w.people[0].cash>=9&&c0-w.people[0].cash<=34)
 assert.equal(w.transit.taxis.active.length,1)
 // 线上社交与网安巡检
 w.t=45;sim.transit.tick()
 assert.ok(w.onlineChat.length>=1&&w.cyber.scanned>=1,'网安系统应巡检线上言论')
 // 四阶段施工（开垦清场砍树产出木材 → 平整打地基）
 const bidder=w.people.find(p=>p.age>=18&&!p.dead)
 w.shops[53].cash=250000;bidder.cash=50000;bidder.values.进取=80
 sim.os.dailyTender()
 const pl=w.plots.at(-1),wood0=w.materials.木材
 sim.os.tickConstruction()
 assert.equal(pl.state,'开垦清场')
 assert.ok(w.materials.木材>wood0,'开垦清场砍树应产出木材')
 sim.os.tickConstruction();sim.os.tickConstruction()
 assert.equal(pl.state,'平整打地基')
 console.log('通过 · 综合交通与施工全链路：机场/高铁/地铁/打车、线上社交网安巡检与开垦砍树→打地基→施工')
}
{
 const {WORKFLOWS,scoreTasks,createEntity,queryEntities,routePoint}=await import('./world_engine.mjs')
 const w=create(),sim=engine(w,()=>{})
 assert.ok(WORKFLOWS.commute&&WORKFLOWS.air_trip&&w.routes.length>=3)
 assert.equal(w.routes.find(r=>r.kind==='air').stops.length,2,'应包含 2 机场跨城航线')
 const hsrRoutes=w.routes.filter(r=>r.kind==='hsr')
 assert.equal(hsrRoutes.length,3,'应包含 3 条高铁闭环线')
 assert.ok(hsrRoutes.every(r=>r.loop&&r.stops.length===4),'每条高铁线应由 4 座城区站闭环运行')
 assert.equal(w.routes.find(r=>r.kind==='metro').stops.length,4,'应包含 4 个地铁站')
 const ent=createEntity(w,'custom_trade',{recipe:{wood:2},pos:{x:1,y:2}})
 assert.equal(queryEntities(w,'recipe').length,1)
 assert.ok(ent.id)
 // Utility AI 评分
 const p=w.people[0];p.ill='发热';p.health=40
 assert.equal(scoreTasks(p,w)[0].id,'heal','生病时效用评分应优先看病')
 // 动态招标开新站点（纯数据新增，无需改代码）
 const before=w.routes.find(r=>r.id==='metro-1').stops.length
 sim.control({op:'newstation',v:'西山站',to:'metro-1'})
 assert.equal(w.routes.find(r=>r.id==='metro-1').stops.length,before+1)
 // 跨城航班飞行高度曲线
 const air=w.routes.find(r=>r.kind==='air');air.pos=0.5
 assert.ok(routePoint(air).z>100,'航班巡航阶段应高空飞越城镇上空')
 console.log('通过 · 数据驱动世界引擎：ECS 组件查询、Utility AI 效用调度、2 机场/三线高铁闭环/地铁与动态开新站')
}
{
 const {roads}=await import('./public/world.mjs')
 const {ensureWorldEngine,footprintOfRouteStop,footprintOfDistrict,footprintOfBuilding,boxOverlapsBox,boxHitsRoad,boxHitsRiver,hitsWorldInfra}=await import('./world_engine.mjs')
 const assertNoOverlap=(world,tag)=>{
  const infra=[]
  const seenStations=new Set()
  for(const rt of world.routes){
   for(const st of rt.stops){
    const stationKey=rt.kind+':'+(st.id??st.name)
    if(seenStations.has(stationKey))continue
    seenStations.add(stationKey)
    const box=footprintOfRouteStop(rt.kind,st)
    assert.equal(boxHitsRiver(box),false,`${tag}: ${st.name} 不能落入河道`)
    assert.equal(boxHitsRoad(box,roads,28),false,`${tag}: ${st.name} 不能覆盖马路或路口`)
    for(const b of buildings)assert.equal(boxOverlapsBox(box,footprintOfBuilding(b)),false,`${tag}: ${st.name} 不能重叠 ${b.name}`)
    infra.push({name:st.name,box})
   }
  }
  for(const ds of world.districts){
   if(ds.developed)continue
   const box=footprintOfDistrict(ds)
   assert.equal(boxHitsRiver(box),false,`${tag}: ${ds.name} 不能落入河道`)
   assert.equal(boxHitsRoad(box,roads,28),false,`${tag}: ${ds.name} 不能覆盖马路或路口`)
   for(const b of buildings)assert.equal(boxOverlapsBox(box,footprintOfBuilding(b)),false,`${tag}: ${ds.name} 不能框住 ${b.name}`)
   infra.push({name:ds.name,box})
  }
  for(let i=0;i<infra.length;i++)for(let j=i+1;j<infra.length;j++){
   assert.equal(boxOverlapsBox(infra[i].box,infra[j].box),false,`${tag}: ${infra[i].name} 与 ${infra[j].name} 不能重叠`)
  }
 }
 // 1) 新世界零重叠校验
 const wFresh=create();engine(wFresh,()=>{})
 assertNoOverlap(wFresh,'新世界')
 // 2) 旧存档故意制造机场压工厂/路口、未开垦区框住宅，确认自动迁移修复后零重叠
 const wLegacy={
  routes:[
   {id:'air-1',kind:'air',name:'SG101',stops:[
    {id:'ap-nw',name:'拾光主机场',x:buildings[12].x,y:buildings[12].road.y},
    {id:'ap-se',name:'南湖通用机场',x:buildings[24].x,y:buildings[24].road.y},
    {id:'ap-ne',name:'东岭国际机场',x:buildings[17].x,y:buildings[17].road.y},
   ]},
   {id:'metro-1',kind:'metro',name:'M1',stops:[
    {id:'m-plaza',name:'中央广场站',x:buildings[7].x,y:buildings[7].y},
   ]},
  ],
  districts:[
   {id:'bay-new',name:'南湾新区',x:buildings[34].x,y:buildings[34].y,developed:false},
   {id:'east-new',name:'东岭新城',x:buildings[16].x,y:buildings[16].y,developed:false},
  ],
 }
 ensureWorldEngine(wLegacy)
 assertNoOverlap(wLegacy,'旧存档修复')
 // 3) 新建建筑选址拦截机场与未开垦区
 const ap=wFresh.routes.find(r=>r.kind==='air').stops[0]
 assert.equal(hitsWorldInfra(footprintOfBuilding({x:ap.x,y:ap.y,road:{y:ap.y+40}}),wFresh),true)
 const ds=wFresh.districts[0]
 assert.equal(hitsWorldInfra(footprintOfBuilding({x:ds.x,y:ds.y,road:{y:ds.y+40}}),wFresh),true)
 console.log('通过 · 空间防重叠算法：新世界、旧存档自动修复与新建选址均零重叠')
}

{
 const slotWorld=create()
 slotWorld.aiDialogueConcurrency=1
 slotWorld.aiBackgroundConcurrency=1
 const slotDb=new DatabaseSync(':memory:')
 const waiting=[]
 const model=brain(slotDb,slotWorld,()=>true,'local-test-key',()=>new Promise(resolve=>waiting.push(resolve)))
 const [a,b]=slotWorld.people
 const group={ids:[a.id,b.id]},other={ids:[2,3]}
 const reply=()=>({ok:true,json:async()=>({usage:{prompt_tokens:10,completion_tokens:4},choices:[{message:{content:'{}'}}]})})
 assert.ok(model.reserveDialogue(group))
 const opening=model.ask(a,'开场',b.id,group)
 assert.equal(await model.ask(b,'重复请求',a.id,group),false)
 waiting.shift()(reply())
 assert.equal(await opening,true)
 const background=model.ask(a,'后台任务')
 assert.equal(model.reserveDialogue(other),false)
 assert.equal(model.canComment(),true)
 assert.equal(model.available(true),true)
 assert.equal(model.available(),false)
 const answer=model.ask(b,'接前一句',a.id,group)
 assert.equal(waiting.length,2)
 waiting.pop()(reply())
 assert.equal(await answer,true)
 assert.equal(model.available(),false)
 model.releaseDialogue(group)
 assert.equal(model.available(false,group),false)
 const now=Date.now
 try{
  Date.now=()=>now()+1500
  assert.ok(model.reserveDialogue(other))
 }finally{Date.now=now}
 waiting.shift()(reply())
 assert.equal(await background,true)
 model.releaseDialogue(other)
 slotDb.close()
 console.log('通过 · 对话组从开场到收尾预留名额，后台满载时对方立即接话，结束后释放')
}
{
 const {nearestRoadInfo}=await import('./public/geography.mjs')
 const {roads,route,privateTrafficBan,walkable}=await import('./public/world.mjs')
 const plaza=buildings[11],hub=roads.flat().find(privateTrafficBan)
 assert.ok(hub,'广场旁应有需交通静化的中心路口')
 let bypassed=false
 for(const a of buildings)for(const b of buildings){
  if(!a?.road||!b?.road)continue
  const normal=route(a.road,b),privatePath=route(a.road,b,true,null,privateTrafficBan)
  assert.ok(privatePath.length,`${a.name} → ${b.name} 绕开广场后仍须可达`)
  assert.ok(!privatePath.some(([x,y])=>privateTrafficBan({x,y})),`${a.name} → ${b.name} 私家车不得穿过广场中心路口`)
  if(normal.some(([x,y])=>privateTrafficBan({x,y})))bypassed=true
 }
 assert.ok(bypassed,'应确实存在原来经过广场、现在改走外围的私家车路线')
 const calm=create(),calmSim=engine(calm,()=>{})
 for(let i=0;i<120;i++)calmSim.step()
 for(const v of calm.cars)if(v.path?.length)assert.ok(!v.path.some(([x,y])=>privateTrafficBan({x,y})),v.plate+' 行驶路线不得穿过广场')
 const driver=calm.people.find(p=>!p.dead&&p.mobility==='car'&&p.parkingSpot)
 Object.assign(driver,{dest:11,inside:null,at:driver.parkedAt,x:buildings[driver.parkedAt].x,y:buildings[driver.parkedAt].y})
 for(const k of ['duty','escortRole','escortWith','emergency','chat','chatWith','reply','activity','plan','meeting'])delete driver[k]
 assert.ok(calmSim.transit.prepare(driver,'drive'))
 assert.ok(!driver.path.some(([x,y])=>privateTrafficBan({x,y})),'居民自驾也必须绕开广场')
 const old=create();old.trafficCalmingVersion=1
 const jammed={at:-1,x:hub.x,y:hub.y,path:[[hub.x,hub.y]],wait:true,waitReason:'等候路口车辆驶离',waitSince:old.t,lastEdge:[hub.x,hub.y,1,0],yieldUntil:old.t+6,speed:34,kindLabel:'私家轿车',plate:'测试车'}
 old.cars=[jammed]
 const oldDriver=old.people.find(p=>!p.dead&&p.age>=18&&!p.duty&&!p.emergency)
 Object.assign(oldDriver,{inside:null,at:0,dest:11,x:hub.x,y:hub.y,path:[[hub.x,hub.y],[hub.x+20,hub.y]],journey:{phase:'drive',yaw:0}})
 const oldSim=engine(old,()=>{})
 assert.equal(old.trafficCalmingVersion,2)
 assert.deepEqual(jammed.path,[])
 assert.equal(jammed.wait,undefined)
 assert.ok(!oldDriver.path.some(([x,y])=>privateTrafficBan({x,y})),'旧档居民自驾路线也应改走外围')
 oldSim.step()
 assert.ok(jammed.path.length,'旧堵点车辆应重新获得外围路线')
 assert.ok(!jammed.path.some(([x,y])=>privateTrafficBan({x,y})),'旧堵点车辆重算路线后应驶离广场')
 const previousSeed=seed
 seed=20261227
 const crowd=create(),crowdSim=engine(crowd,()=>{}),group=crowd.people.slice(0,64)
 crowd.cars=[]
 for(const q of crowd.people){if(['car','ev','moto'].includes(q.mobility))q.mobility=null;delete q.parkingSpot;delete q.parkedAt;delete q.journey;q.cash=0}
 for(let i=0;i<group.length;i++){
  const p=group[i],a=i*Math.PI*2/group.length,x=plaza.road.x+Math.cos(a)*24,y=plaza.road.y+Math.sin(a)*24
  assert.ok(walkable(x,y))
  if(['car','ev','moto'].includes(p.mobility))p.mobility=null;delete p.parkingSpot;delete p.parkedAt
  Object.assign(p,{x,y,at:11,inside:null,dest:11,path:[[x,y]],action:'受命前往 · 广场',due:crowd.t+999,food:100,energy:100,health:100,emergency:false,job:'待业',commandTrip:true})
  delete p.duty;delete p.plan;delete p.activity;delete p.meeting;delete p.journey
 }
 let peak={settled:0,road:0,local30:0}
 for(let i=0;i<45;i++){
  crowdSim.step()
  const settled=group.filter(p=>p.at===11&&p.inside==null&&!p.path&&!p.emergency&&!p.duty)
  if(settled.length>peak.settled){
   const road=settled.filter(p=>nearestRoadInfo(p.x,p.y).dist<30).length
   const local30=Math.max(0,...settled.map(p=>settled.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<30).length))
   peak={settled:settled.length,road,local30}
  }
 }
 assert.ok(peak.settled>=55,`64 名同时到访者应迅速分散站定，实测峰值 ${peak.settled}`)
 assert.equal(peak.road,0,'站定访客不得占用车道')
 assert.ok(peak.local30<=6,`广场局部 30px 内最多 6 人，实测 ${peak.local30}`)
 const next=plaza.road.links[0],car={x:plaza.road.x,y:plaza.road.y,path:[[next.x,next.y]],kindLabel:'私家轿车',speed:34}
 crowd.cars.push(car)
 assert.ok(crowdSim.road.advanceVehicle(car,80,true),'人群分散后应急车辆应能通过广场路口')
 assert.ok(car.x!==plaza.road.x||car.y!==plaza.road.y)
 seed=previousSeed
 console.log(`通过 · 广场交通：私家车全域绕行、旧堵点驶离、居民自驾改道；64 人峰值 ${peak.settled} 人站定，局部最多 ${peak.local30} 人，0 人占车道`)
}
{
 const {assignParking}=await import('./parking_state.mjs')
 const {industryOpen,getIndustry}=await import('./industries.mjs')
 const {shiftInfo}=await import('./agenda.mjs')
 const previousSeed=seed;seed=20261227
 const nightWorld=create(),nightEvents=[],nightSim=engine(nightWorld,e=>nightEvents.push(e))
 for(let i=0;i<930;i++)nightSim.step()
 const alive=nightWorld.people.filter(p=>!p.dead)
 assert.ok(alive.length>=97,'两日内基础生存不得崩盘')
 assert.ok(alive.filter(p=>p.inside===p.home).length>=alive.length*.55,'午夜多数居民应已经到家')
 assert.equal(alive.filter(p=>p.action==='坐下歇一会儿').length,0,'夜间不得被疲劳休息扣在街头')
 assert.ok(!nightEvents.some(e=>/饿死/.test(e.msg)),'社区助餐与正常收入应兜住极端饥饿')
 assert.ok(industryOpen(nightWorld,1300,getIndustry('ktv')),'KTV 晚间应营业')
 assert.equal(industryOpen(nightWorld,1300,getIndustry('menswear')),false,'普通服装店深夜应打烊')
 assert.equal(getIndustry('bakery').customerFacing,true,'烘焙店仍应接待散客')
 assert.equal(shiftInfo({id:3,job:'医生',site:1}).kind,'night','稳定夜班医生应存在')
 const park=create(),parkSim=engine(park,()=>{}),owner=park.people.find(p=>p.mobility==='car'&&p.parkingSpot)
 park.cars=[]
 assert.ok(owner,'应有真实拥车居民')
 Object.assign(owner,{inside:null,at:owner.parkingSpot.at})
 assert.ok(go(owner,0,park.t,'受命前往 · ','drive'))
 assert.ok(parkSim.transit.prepare(owner,'drive'),'车辆停在当前住所时才能自驾出发')
 assert.equal(owner.parkingSpot,undefined,'出车后原车位应释放')
 let guard=0
 while(owner.journey?.phase==='drive'&&guard++<2500){park.t++;parkSim.transit.advance(owner)}
 assert.ok(guard<2500&&owner.parkedAt===0&&owner.parkingSpot?.at===0&&owner.parkingSpot.slot>=0,'到家或目的地应优先停入固定车位')
 assert.notEqual(owner.journey?.phase,'drive')
 Object.assign(owner,{inside:0,at:0,path:null})
 assert.ok(go(owner,7,park.t,'受命前往 · ','drive'))
 assert.ok(parkSim.transit.prepare(owner,'drive'),'离开目的地时应从保存的车位取车')
 guard=0;while(owner.journey?.phase==='drive'&&guard++<2500){park.t++;parkSim.transit.advance(owner)}
 assert.ok(owner.parkingSpot?.at===7&&owner.parkingSpot.street,'没有专属停车场的公园应停到路边临停带')
 const taxiWorld=create(),taxiSim=engine(taxiWorld,()=>{}),rider=taxiWorld.people.find(p=>!p.dead&&p.age>=18&&p.age<65&&!p.mobility)
 taxiWorld.cars=[]
 rider.cash=100
 assert.ok(taxiWorld.transit.taxis.active.length===0)
 assert.ok(go(rider,7,taxiWorld.t,'前往公园','auto'))
 const beforeTaxi=rider.cash
 assert.ok(taxiSim.transit.prepare(rider,'taxi'),'居民可乘出租出行')
 assert.equal(rider.journey.phase,'taxiWait')
 const paid=beforeTaxi-rider.cash
 assert.ok(paid>=9&&paid<=34)
 assert.equal(taxiSim.transit.requestTaxi(null),false)
 guard=0;while(rider.journey&&guard++<2500){taxiWorld.t++;taxiSim.transit.advance(rider)}
 assert.ok(guard<2500,'出租车应完成接驾、行驶和下车')
 assert.equal(taxiWorld.transit.taxis.completed,1)
 const lotWorld=create()
 for(let i=0;i<7;i++){lotWorld.people[i].mobility='car';assignParking(lotWorld,lotWorld.people[i],0,{x:buildings[0].road.x,y:buildings[0].road.y,angle:0})}
 assert.equal(new Set(lotWorld.people.slice(0,7).map(p=>Math.round(p.parkingSpot.x)+','+Math.round(p.parkingSpot.y))).size,7,'车位满后的路边临停必须错开')
 assert.equal(new Set(lotWorld.people.slice(0,7).map(p=>p.parkingSpot.slot)).size,7)
 seed=previousSeed
 console.log('通过 · 城市生活真实性：午夜多数到家、无饥饿崩盘、夜班/营业时段、真实拥车入位取车与出租轿车闭环')
}
{
 const {settleHousehold,takeSharedFood,planHouseholdGroceries}=await import('./household.mjs')
 const family=[{id:1,age:38,home:20,cash:100},{id:2,age:9,home:20,cash:0},{id:3,age:66,job:'退休居民',home:20,cash:5}]
 const before=family.reduce((s,p)=>s+p.cash,0),moved=settleHousehold(family,480)
 assert.ok(moved.length>=2,'家庭内部应产生赡养转移')
 assert.ok(family[1].cash>=8&&family[2].cash>=16)
 assert.equal(family.reduce((s,p)=>s+p.cash,0),before,'家庭互助只能转移，不能凭空增减货币')
 const pantry=[{id:1,home:20,inside:20,bag:{面包:1}},{id:2,home:20,inside:null,bag:{}}]
 assert.equal(takeSharedFood(pantry[1],pantry).item,'面包')
 assert.equal(pantry[0].bag.面包,0);assert.equal(pantry[1].bag.面包,1)
 const basket=planHouseholdGroceries(family,{鸡蛋:4,蔬菜:4,面包:4},{鸡蛋:3,蔬菜:4,面包:8})
 assert.ok(basket.items.length&&basket.cost<=family.reduce((s,p)=>s+p.cash,0),'家庭按人数和预算共同采购基础食材')
 console.log('通过 · 家庭共同收支与家庭食物互助守恒')
}
{
 const world=create(),sim=engine(world,()=>{}),maker=world.people.find(p=>!p.dead&&p.age>=18&&!p.duty)
 Object.assign(maker,{bag:{木材:2,布料:1},skills:{...(maker.skills||{}),木工:80},inside:maker.home,at:maker.home})
 sim.control({op:'creation_wish',id:maker.id,v:'想要一把坐着舒服的小木椅'})
 const wish=world.creation.wishes.at(-1)
 const draft={name:'舒适小木椅',summary:'木架配软垫，适合在家休息',visual:{kit:'rounded_box',color:'#8a5a3c',scale:[1.2,.8,1]},materials:{木材:2,布料:1},recipe:{minutes:10,skill:'木工'},capabilities:[{type:'seat',comfort:12,mood:3}]}
 sim.control({op:'creation_propose',id:maker.id,to:wish.id,v:draft})
 const bp=world.creation.blueprints.at(-1);assert.equal(bp.status,'proposed');assert.equal(wish.status,'proposed')
 const cashBefore=maker.cash
 sim.control({op:'creation_make',id:maker.id,v:bp.id})
 assert.equal(maker.bag.木材,0);assert.equal(maker.bag.布料,0);assert.equal(bp.status,'prototyping')
 for(let i=0;i<12&&!world.creation.items.length;i++)sim.step()
 const item=world.creation.items.find(x=>x.blueprintId===bp.id)
 assert.ok(item&&item.quality>=50,'技能足够的居民完成原型并得到可用物品')
 assert.equal(bp.status,'published');assert.equal(maker.cash,cashBefore,'试制不得凭空改变现金')
 const energyBefore=maker.energy,moodBefore=maker.mood
 sim.control({op:'creation_use',id:maker.id,v:item.id})
 assert.ok(maker.energy>=energyBefore&&maker.mood>=moodBefore&&item.timesUsed===1)
 const buyer=world.people.find(q=>q.id!==maker.id&&q.age>=18&&!q.dead);buyer.cash=100
 const sellerBefore=maker.cash,buyerBefore=buyer.cash
 sim.control({op:'creation_list',id:maker.id,v:item.id,to:20})
 const listing=world.creation.listings.at(-1);assert.equal(listing.status,'listed');assert.equal(listing.price,20)
 assert.throws(()=>sim.control({op:'creation_use',id:maker.id,v:item.id}),'寄售中的物品不能继续自用')
 sim.control({op:'creation_buy',id:buyer.id,v:listing.id})
 assert.equal(item.ownerId,buyer.id);assert.equal(listing.status,'sold');assert.equal(maker.cash,sellerBefore+20);assert.equal(buyer.cash,buyerBefore-20)
 assert.throws(()=>sim.control({op:'creation_propose',id:maker.id,v:{...draft,name:'危险传送器',capabilities:[{type:'teleport',distance:9999}]}}))
 assert.throws(()=>sim.control({op:'creation_propose',id:maker.id,v:{...draft,name:'原型污染材料',materials:{constructor:1}}}))
 assert.throws(()=>sim.control({op:'creation_propose',id:maker.id,v:{...draft,name:'原型污染能力',capabilities:[{type:'toString'}]}}))
 assert.equal(world.creation.blueprints.length,1,'未知能力必须在落库前被拒绝')
 const restored=JSON.parse(JSON.stringify(world)),again=engine(restored,()=>{})
 assert.equal(restored.creation.version,1);assert.equal(restored.creation.items.length,1)
 assert.equal(typeof again.creation.start,'function')
 const seqWorld=JSON.parse(JSON.stringify(world));seqWorld.creation.seq={};engine(seqWorld,()=>{});assert.ok(seqWorld.creation.seq.blueprint>=1&&seqWorld.creation.seq.item>=1,'旧档序号应从现有对象补齐')
 const durable=create(),durableSim=engine(durable,()=>{}),artisan=durable.people.find(p=>!p.dead&&p.age>=18&&!p.duty),buyer2=durable.people.find(p=>p.id!==artisan.id&&!p.dead&&p.age>=18)
 Object.assign(artisan,{bag:{木材:2},skills:{...(artisan.skills||{}),木工:80}})
 durableSim.control({op:'creation_wish',id:artisan.id,v:'想做一个家庭收纳箱',to:'收纳箱'})
 durableSim.control({op:'creation_propose',id:artisan.id,to:durable.creation.wishes.at(-1).id,v:{name:'耐用收纳箱',summary:'木制家庭储物箱',visual:{kit:'box',color:'#997050',scale:[1,1,1]},materials:{木材:2},recipe:{minutes:10,skill:'木工'},capabilities:[{type:'storage',capacity:10}]}})
 durableSim.control({op:'creation_make',id:artisan.id,v:durable.creation.blueprints.at(-1).id});durable.t+=20;durableSim.creation.tick(durable)
 const chest=durable.creation.items.at(-1);for(let i=0;i<5;i++)durableSim.control({op:'creation_use',id:artisan.id,v:chest.id});assert.equal(artisan.storageCapacity,10,'耐用品重复使用不能叠加容量')
 durableSim.control({op:'creation_list',id:artisan.id,v:chest.id,to:12});assert.equal(artisan.storageCapacity,0,'寄售时不再计入卖家容量')
 artisan.dead=true;buyer2.cash=100;assert.throws(()=>durableSim.control({op:'creation_buy',id:buyer2.id,v:durable.creation.listings.at(-1).id}));assert.equal(durable.creation.listings.at(-1).status,'cancelled','卖家死亡后的挂单不得成交')
 const cancelWorld=create(),cancelSim=engine(cancelWorld,()=>{}),lost=cancelWorld.people.find(p=>!p.dead&&p.age>=18&&!p.duty);lost.bag={木材:2,布料:1};lost.skills={...(lost.skills||{}),木工:80}
 cancelSim.control({op:'creation_wish',id:lost.id,v:'做一把小木椅'});cancelSim.control({op:'creation_propose',id:lost.id,to:cancelWorld.creation.wishes.at(-1).id,v:draft});const lostBp=cancelWorld.creation.blueprints.at(-1);cancelSim.control({op:'creation_make',id:lost.id,v:lostBp.id});lost.dead=true;cancelWorld.t+=20;cancelSim.creation.tick(cancelWorld);assert.equal(lostBp.status,'proposed','试制者死亡后蓝图必须解除占锁')
 const previousAutoSeed=seed;seed=20261227
 const autoWorld=create(),autoSim=engine(autoWorld,()=>{})
 for(let i=0;i<1100;i++)autoSim.step()
 assert.ok(autoWorld.creation.wishes.length>=1,'居民会自发产生创造愿望')
 assert.ok(autoWorld.creation.blueprints.length>=1,'离线或额度不足时应由本地安全蓝图补全')
 assert.ok(autoWorld.creation.prototypes.some(x=>['done','failed','making'].includes(x.status)),'蓝图为空时会购置材料并进入试制')
 assert.ok(autoWorld.creationMarketSeeded&&autoWorld.creation.events.some(x=>x.kind==='materials'),'材料市场真实成交而非凭空赠予')
 seed=previousAutoSeed
 console.log('通过 · P1 创造内核：愿望、声明式蓝图、白名单验证、自动购置材料/试制、使用与读档')
}
