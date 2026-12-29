import {seedEconomy} from './economy.mjs'
// 开发内循环用的快速稳定回归：不等待网络、不启动服务、全部内存与固定种子。
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {create,engine,eligible,relation,go} from './sim.mjs'
import {feel} from './life.mjs'
import {settleHousehold,planHouseholdGroceries} from './household.mjs'
import {createWish,driveCreationSociety,normalizeModelBlueprint,validateBlueprint} from './creation.mjs'
import {reviewPopulationPolicy,activePopulationPolicy} from './demography.mjs'
import {ensureFamilyLife,runFamilyFormation,FAMILY_MIXER_MINUTE} from './family_formation.mjs'
import {buildings as B} from './public/world.mjs'
import {lifeEvents} from './life_events.mjs'
import {calendar} from './agenda.mjs'

// 外层硬超时看门狗：即使未来回归引入同步死循环，也会在 15 秒内终止并失败，绝不悬住终端。
if(!process.env.TOWN_FAST_TEST_CHILD){
 const run=spawnSync(process.execPath,[fileURLToPath(import.meta.url)],{stdio:'inherit',timeout:15000,killSignal:'SIGKILL',env:{...process.env,TOWN_FAST_TEST_CHILD:'1'}})
 if(run.error?.code==='ETIMEDOUT')console.error('快速回归超时（15 秒），已强制终止')
 process.exit(run.status??1)
}

const seeded=n=>{let seed=n;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
const readyPair=P=>{
 const pool=P.filter(p=>!p.dead&&p.age>=20&&p.age<=45&&p.home!=null&&(p.partner==null||!P[p.partner]||P[p.partner].dead))
 for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++)if(Math.abs(pool[i].age-pool[j].age)<=8&&eligible(pool[i],pool[j],P))return [pool[i],pool[j]]
 throw new Error('测试世界缺少可配对的适婚单身居民')
}
const isolatePair=(P,pair)=>{
 for(const p of P)if(!pair.includes(p))p.hold=1e9
 for(const p of pair){
  Object.assign(p,{path:null,inside:p.home,at:p.home,hold:0,chat:0,privateUntil:0,meeting:null,energy:100,food:100,action:'在家休息',prison:null,duty:null,emergency:null,escortRole:null,commandTrip:null,activity:null,journey:null,plan:null})
  Object.assign(p.values,{进取:50,节俭:50,交往:50,互助:50,冒险:50});p.hobby='读书写作'
  delete p.socialDate;delete p.travelMode
 }
}

seeded(20261227)
{
 const family=[{id:1,age:38,home:20,cash:450},{id:2,age:9,home:20,cash:0},{id:3,age:66,job:'退休居民',home:20,cash:5}]
 const total=family.reduce((s,p)=>s+p.cash,0);settleHousehold(family,480)
 assert.equal(family.reduce((s,p)=>s+p.cash,0),total,'家庭转移必须守恒')
 const plan=planHouseholdGroceries(family,{鸡蛋:4,蔬菜:4,面包:4},{鸡蛋:3,蔬菜:4,面包:8});assert.ok(plan.items.length)
}

{
 const world=create(),sim=engine(world,()=>{}),p=world.people.find(x=>!x.dead&&x.age>=18&&!x.duty)
 p.bag={木材:2};p.skills={...(p.skills||{}),木工:80}
 assert.throws(()=>sim.control({op:'creation_propose',id:p.id,v:{name:'非法蓝图',summary:'测试拦截',visual:{kit:'box',color:'#123456',scale:[1,1,1]},materials:{constructor:1},recipe:{minutes:10,skill:'木工'},capabilities:[{type:'seat',comfort:10,mood:2}]}}))
 assert.throws(()=>sim.control({op:'creation_propose',id:p.id,v:{name:'非法能力',summary:'测试拦截',visual:{kit:'box',color:'#123456',scale:[1,1,1]},materials:{木材:1},recipe:{minutes:10,skill:'木工'},capabilities:[{type:'toString'}]}}))
 const modelShape=normalizeModelBlueprint({name:'模型夜灯',summary:'兼容模型常见字段形状',visual:{kit:'composite',color:'#ffe0aa',scale:[.7,.9,.7]},materials:[{'木材':2},{'玻璃':1}],recipe:{minutes:30,skill:'手作'},capabilities:{type:'light',brightness:35}})
 const checked=validateBlueprint(modelShape);assert.ok(checked.ok);assert.equal(checked.blueprint.capabilities[0].brightness,10,'模型超范围参数应夹取到白名单上限')
 assert.equal(validateBlueprint({...modelShape,materials:{未知材料:1}}).ok,false,'归一化不能放行未知材料')
}

{
 const world=create(),p=world.people.find(x=>!x.dead&&x.age>=18);createWish(world,p,'想研究一份暖胃的家常热汤','热汤');world.t=512;let asked=0
 driveCreationSociety(world,world.people,{live:true,ask:()=>{asked++;return true},log:()=>{}});assert.equal(asked,1);assert.equal(world.creation.blueprints.length,0)
 world.t=572;driveCreationSociety(world,world.people,{live:true,ask:()=>true,log:()=>{}});assert.equal(world.creation.blueprints.length,1,'模型超时后本地蓝图必须接管')
}

{
 const world=create(),events=[]
 seedEconomy(world)
 const sim=engine(world,e=>events.push(e))
 for(let i=0;i<1050;i++)sim.step()
 assert.ok(world.creation.wishes.length&&world.creation.blueprints.length,'居民应自发愿望并生成蓝图')
 assert.ok(world.creation.prototypes.length,'蓝图应自动购置材料并试制')
 assert.ok(world.familyLife.events>=1&&world.familyLife.participants>=2,'主循环应在傍晚自动举办青年联谊')
 const mixer=world.familyLife.history.at(-1)
 assert.ok(mixer.pairs.some(([a,b])=>{const r=world.people[a].rel?.[b];return r?.contact>=mixer.t&&r.contact<=mixer.t+240}),'至少一对居民应实际赶到联谊场地并完成交谈')
 assert.ok(events.every(e=>e.kind!=='创造'||!/undefined|NaN/.test(e.msg)))
 const bp=world.creation.blueprints[0],totalMoney=()=>world.people.reduce((s,p)=>s+(p.cash||0),0)+world.shops.reduce((s,q)=>s+(q.cash||0),0)
 assert.ok(Number.isFinite(totalMoney())&&bp.materials&&world.creationMarketSeeded,'材料市场和货币账本必须可结算')
}

{
 const world=create(),sim=engine(world,()=>{}),baby=world.people.find(p=>p.age<6&&p.parents?.length),parent=world.people[baby.parents[0]]
 Object.assign(baby,{inside:baby.home,at:baby.home,path:null,food:1,energy:80,health:100});Object.assign(parent,{inside:baby.home,at:baby.home,path:null,bag:{面包:1},action:'睡觉'})
 world.t=14;sim.step();assert.ok(baby.food>60,'同住储备必须在婴幼儿饥饿时自动供餐，不能依赖家长清醒')
 Object.assign(baby,{food:1,bag:{},communityMealDay:undefined,starved:0});parent.bag={};world.t=29;sim.step();assert.ok(baby.food>60,'家庭储备为空时社区营养兜底也必须覆盖婴幼儿')
}

{
 const world=create(),sim=engine(world,()=>{}),P=world.people
 const [a,b]=readyPair(P);isolatePair(P,[a,b])
 for(const p of [a,b])Object.assign(p,{inside:45,at:45,x:B[45].x,y:B[45].y+26,path:null})
 world.demography.level=1;world.demography.policy={...world.demography.policy,key:'family'}
 ensureFamilyLife(world)
 const logs=[],ctl={eligible,relation,feel,go,log:(...args)=>logs.push(args),available:()=>true}
 const totalMoney=()=>P.reduce((s,p)=>s+(p.cash||0),0)+world.shops.reduce((s,q)=>s+(q.cash||0),0)
 const beforeMoney=totalMoney()
 for(let round=0;round<3;round++){
  world.t=FAMILY_MIXER_MINUTE+round*3*1440
  runFamilyFormation(world,ctl)
  assert.ok(a.socialDate&&b.socialDate,'联谊必须同时给双方建立赴约状态')
  assert.ok(a.hold>world.t&&b.hold>world.t,'赴约期间必须锁住原日程')
  world.t++
  for(const p of [a,b]){p.inside=45;p.at=45;p.path=null;delete p.journey;delete p.travelMode}
  runFamilyFormation(world,ctl)
  assert.equal(relation(a,b).talks,round+1,'每轮联谊只能结算一次')
  assert.equal(totalMoney(),beforeMoney,'联谊补贴、饮品消费和家庭形成都必须货币守恒')
 }
 assert.equal(relation(a,b).like,30);assert.equal(relation(a,b).love,30)
 assert.equal(a.partner,b.id);assert.equal(b.partner,a.id)
 assert.equal(a.home,b.home,'正式成为伴侣后应共同生活')
 assert.equal(world.familyLife.matches,1)
 assert.equal(world.familyLife.events,3);assert.equal(world.familyLife.participants,6)
 assert.equal(world.lifeStats.subsidiesPaid,60,'三场双人联谊应各使用 ¥20 公共交友券')
 assert.ok(logs.some(x=>x[0]==='家庭')&&logs.some(x=>x[0]==='情感'))
}

{
 const world=create(),sim=engine(world,()=>{}),P=world.people
 const [a,b]=readyPair(P);isolatePair(P,[a,b])
 for(const p of [a,b])Object.assign(p,{inside:45,at:45,x:B[45].x,y:B[45].y+26,path:null})
 world.demography.level=0;world.demography.policy={...world.demography.policy,key:'balanced'}
 world.shops[53].cash=0;a.cash=20;b.cash=2
 const logs=[],ctl={eligible,relation,feel,go,log:(...args)=>logs.push(args),available:()=>true}
 const totalMoney=()=>P.reduce((s,p)=>s+(p.cash||0),0)+world.shops.reduce((s,q)=>s+(q.cash||0),0)
 const before=totalMoney(),venueBefore=world.shops[45].cash||0
 world.t=FAMILY_MIXER_MINUTE;runFamilyFormation(world,ctl)
 assert.equal(world.familyLife.events,1,'财政不能补贴时仍应允许居民自费联谊')
 world.t++;for(const p of [a,b]){p.inside=45;p.at=45;p.path=null;delete p.journey;delete p.travelMode}
 runFamilyFormation(world,ctl)
 assert.equal(a.cash,12,'有支付能力的居民应真实购买联谊饮品')
 assert.equal(b.cash,2,'现金不足的居民不应被扣成负数')
 assert.equal(world.shops[45].cash,venueBefore+8)
 assert.equal(totalMoney(),before,'无补贴联谊的消费也只能转移货币')
 assert.equal(world.lifeStats?.subsidiesPaid||0,0)

 const beforeEvents=world.familyLife.events
 world.demography.policy={...world.demography.policy,key:'restraint'}
 for(const p of [a,b]){delete p.socialDate;p.hold=0;p.inside=p.home;p.at=p.home;p.path=null}
 world.t+=7*1440
 runFamilyFormation(world,ctl)
 assert.equal(world.familyLife.events,beforeEvents,'承载保护期应暂停联谊与公共补贴')
 assert.equal(a.socialDate,undefined)
}

{
 const world=create(),sim=engine(world,()=>{});world.t=540;let r=reviewPopulationPolicy(world);assert.equal(r.policy.key,'family','出生不足首轮应出台育儿激励')
 world.t+=7*1440;r=reviewPopulationPolicy(world);assert.equal(r.policy.key,'care','持续出生不足应升级托育与津贴')
 world.t+=7*1440;r=reviewPopulationPolicy(world);assert.equal(r.policy.key,'settlement');assert.equal(r.policy.migrationQuota,6)
 world.t+=7*1440;world.shops[53].cash=0;r=reviewPopulationPolicy(world);assert.equal(r.policy.key,'restraint','财政压力上升应暂停迁入和现金奖励')
 assert.equal(activePopulationPolicy(world).migrationQuota,0);assert.equal(world.policies.find(p=>p.category==='population'&&p.active).title,r.policy.title)
}

{
 const world=create(),p=world.people[0];world.people=[p];let dispatched=0
 const t0=112;world.t=t0+10
 Object.assign(p,{emergency:true,awaitingHelp:{since:t0,deadline:t0+90,ill:'测试急症',seenBy:[]}})
 const life=lifeEvents(world,()=>{},{go(){},die(){},call120(){},dispatch120:()=>{dispatched++;delete p.awaitingHelp}})
 life.tick();assert.equal(dispatched,0,'路人施救窗口内不应抢先自动派车')
 world.t=t0+30;life.tick();assert.equal(dispatched,1,'倒地30分钟无人处理时必须自动调度120')
}

{
 const world=create();world.t=510
 const schedule=calendar(world,()=>{},()=>{},relation)
 const solo=world.people.find(p=>world.agenda.some(a=>a.ids.length===1&&a.ids[0]===p.id))
 assert.ok(solo,'日程系统应生成可协商调整的单独安排')
 const beforeCount=world.agenda.filter(a=>a.ids.length===1&&a.ids[0]===solo.id).length
 assert.equal(schedule.canRelease(solo),true)
 assert.equal(schedule.release(solo,'测试临时改约'),true)
 assert.equal(world.agenda.filter(a=>a.ids.length===1&&a.ids[0]===solo.id).length,beforeCount-1,'临时赴约必须真正撤销一条旧的单独日程')
}

{
 const world=create(),sim=engine(world,()=>{})
 const mother=world.people.find(p=>!p.dead&&p.sex==='女'&&p.age>=20&&p.age<45&&p.home!=null)
 const father=world.people.find(p=>!p.dead&&p.sex==='男'&&p.age>=20&&p.age<46&&p.id!==mother.id)
 mother.pregnancy={father:father.id,start:world.t,dueAt:world.t,checked:true}
 const baby=sim.deliverBaby(mother)
 const birthBanner=world.banners.find(b=>b.action?.kind==='person'&&b.action.id===baby.id)
 assert.equal(birthBanner?.theme,'birth','出生必须生成可跟随居民的新生横幅')
 const victim=world.people.find(p=>!p.dead&&p.id!==mother.id&&p.id!==father.id)
 sim.control({op:'kill',id:victim.id})
 const deathBanner=[...world.banners].reverse().find(b=>b.action?.kind==='person'&&b.action.id===victim.id)
 assert.equal(deathBanner?.theme,'death','死亡必须生成可跟随居民的讣告横幅')
}

{
 const world=create(),sim=engine(world,()=>{}),P=world.people
 const [a,b]=readyPair(P);isolatePair(P,[a,b])
 for(const p of [a,b])Object.assign(p,{inside:45,at:45,x:B[45].x,y:B[45].y+26,path:null})
 world.demography.level=1;world.demography.policy={...world.demography.policy,key:'family'}
 const ctl={eligible,relation,feel,go,log:()=>{},available:()=>true}
 world.t=FAMILY_MIXER_MINUTE;runFamilyFormation(world,ctl)
 world.t++;runFamilyFormation(world,ctl)
 assert.equal(a.courting,b.id,'首次到场约会应进入稳定交往')
 const ra=relation(a,b),rb=relation(b,a)
 ra.misses=rb.misses=2;ra.avoidUntil=rb.avoidUntil=world.t+200
 world.t=(Math.floor(world.t/1440)+1)*1440+720
 runFamilyFormation(world,ctl)
 assert.equal(a.courting,undefined,'多次失约后应主动分手')
 assert.equal(b.courting,undefined)
 assert.equal(world.familyLife.breakups,1)
 const c=P.find(x=>x!==a&&x!==b&&!x.dead&&x.age>=20&&x.age<=45&&Math.abs(a.age-x.age)<=8&&x.home!=null&&(x.partner==null||!P[x.partner]||P[x.partner].dead)&&eligible(a,x,P))
 isolatePair(P,[a,c])
 for(const p of [a,c])Object.assign(p,{inside:45,at:45,x:B[45].x,y:B[45].y+26,path:null})
 world.t=Math.ceil((ra.avoidUntil+1-FAMILY_MIXER_MINUTE)/1440)*1440+FAMILY_MIXER_MINUTE
 runFamilyFormation(world,ctl)
 assert.equal(a.socialDate?.with,c.id,'分手冷静期结束后应重新进入联谊并匹配新对象')
}

{
 const world=create(),sim=engine(world,()=>{}),P=world.people
 const a=P.find(p=>!p.dead&&p.partner!=null&&!P[p.partner].dead&&p.id<p.partner&&p.home!=null&&p.home===P[p.partner].home)
 const b=P[a.partner],shared=a.home
 a.cash=101;b.cash=50
 for(const [x,y] of [[a,b],[b,a]]){
  const r=relation(x,y);Object.assign(r,{like:15,trust:5,relationshipStrain:11,avoidUntil:0,misses:0})
 }
 const life=lifeEvents(world,()=>{},{go(){},die(){},call120(){},dispatch120(){}})
 world.t=890;life.tick()
 assert.equal(a.partner,null,'持续不睦的伴侣应主动提出离婚')
 assert.equal(b.partner,null)
 assert.equal(a.cash+b.cash,151,'离婚分产必须货币守恒且不丢失奇数余额')
 assert.ok(b.home!==shared,'离开共同住所的一方应搬到独立住处或进入待安置状态')
 assert.equal(world.lifeStats.divorces,1)
 const c=P.find(x=>x!==a&&x!==b&&!x.dead&&x.age>=20&&x.age<=45&&x.home!=null&&x.partner==null&&eligible(b,x,P))
 isolatePair(P,[b,c])
 for(const p of [b,c])Object.assign(p,{inside:45,at:45,x:B[45].x,y:B[45].y+26,path:null})
 world.t=(Math.floor(world.t/1440)+1)*1440+FAMILY_MIXER_MINUTE
 world.demography.level=1;world.demography.policy={...world.demography.policy,key:'family'}
 runFamilyFormation(world,{eligible,relation,feel,go,log:()=>{},available:()=>true})
 assert.equal(b.socialDate?.with,c.id,'离婚居民冷却后应能自主匹配新伴侣')
}

console.log('快速回归通过：家庭经济守恒、蓝图安全、自主创造、婚恋成家与人口治理（无网络/固定种子）')
