import {ECONOMY} from './public/economy.mjs'
import {paySchedule} from './agenda.mjs'
// 本轮追加体验修复的专项验证：接待容量/排队、家具购买配送、湖中移出。
import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'
import {buildings as B,receptionCapacity,doorPoint} from './public/world.mjs'
import {getDeco,homeRating,furniturePrice,FURNITURE} from './public/furniture.mjs'
import {isInWater} from './public/geography.mjs'

let seed=20261226
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

const w=create(), sim=engine(w,()=>{})
assert.equal(receptionCapacity(B[0]),5,'超市5人')
assert.equal(receptionCapacity(B[1]),5,'医院5人')
assert.equal(receptionCapacity(B[3]),10,'餐厅10人')
assert.ok(receptionCapacity(B[42])>0,'酒吧也要接待上限')
assert.ok(receptionCapacity(B[46])>0,'健身房也要接待上限')

// 六个人同时到超市门口：只放进 5 个，第 6 个在门外排队
const d=doorPoint(B[0])
const group=w.people.slice(0,6)
for(const p of group){
 Object.assign(p,{at:0,inside:null,dest:0,path:[[d[0],d[1]]],x:d[0],y:d[1]+2,due:w.t+99,food:100,health:100,energy:100,queueFor:undefined,queueSince:undefined,plan:undefined,reason:''})
 delete p.activity; delete p.plan; delete p.meeting
}
sim.step()
assert.equal(group.filter(p=>p.inside===0).length,5,'超市应只进入 5 人')
assert.equal(group.filter(p=>p.queueFor===0).length,1,'第 6 人应在门外排队')
assert.ok(group.some(p=>p.action.includes('排队等候')),'排队文案')
// 放一个顾客出来 → 排队的人应自动进入（先冻结其余人的到期计划）
for(const p of group)p.due=w.t+9999
const inside=group.find(p=>p.inside===0); inside.inside=null; inside.at=11; inside.path=null; inside.due=w.t+99
sim.step()
assert.equal(group.filter(p=>p.inside===0).length,5,'补位后仍 5 人')
assert.ok(group.every(p=>p.queueFor==null),'排队叫号已清空')

// 家具：默认只有床 → 网购 → 45 分钟送达 → 摆进家 → 住房评分上升
const rich=w.people.find(p=>p.home!=null)
const hid=rich.home; rich.cash=3000
const before=homeRating(w,hid)
assert.deepEqual(getDeco(w,hid).items,['bed'],'默认只有床')
sim.control({op:'furnish',id:hid,v:'sofa',to:'online'})
assert.equal(getDeco(w,hid).pending.length,1,'已进入配送中')
assert.ok(rich.cash<3000,'已扣款')
for(let i=0;i<50;i++)sim.step()
assert.ok(getDeco(w,hid).items.includes('sofa'),'到货后沙发会出现')
assert.ok(homeRating(w,hid)>before,'住房评分应上涨')
assert.equal(furniturePrice('sofa','online'),Math.round(FURNITURE.sofa.price*.9)+6)
console.log('通过 · 容量排队叫号 / 家具下单配送到家评分 / 新住宅装修默认仅床')

// 湖中移出：sim 步进绝不能把人留在水里（桥面走廊除外）
{
 const ww=create(),ss=engine(ww,()=>{})
 const p=ww.people[5]
 const lk=(await import('./public/geography.mjs')).mainIsland.lake
 Object.assign(p,{inside:null,at:7,dest:7,path:[[lk.x,lk.y]],x:lk.x,y:lk.y,due:ww.t+999,wait:false,food:100,health:100,energy:100})
 delete p.activity; delete p.plan; delete p.journey
 ss.step()
 assert.equal(isInWater(p.x,p.y,0),false,'人物不能被留在湖水/溪流里')
 console.log('通过 · 湖中强制移出：人不可以在水面上行走')
}

// 同一段位移在不同帧率下应落在同一步态相位，等灯时不踏步。
{
 const {createPerson3D,animatePerson3D}=await import('./public/three_actors.mjs')
 const {Vector3}=await import('./public/vendor/three/three.module.js')
 const p={...w.people[0],age:32,path:true,inside:null,action:'行走',mobility:null,activity:null,journey:null}
 const walk=n=>{
  const g=createPerson3D(p)
  for(let i=0;i<n;i++)animatePerson3D(g,p,i/n,1/n,{moving:true,distance:12/n,umbrella:true})
  return g
 }
 const g=walk(30),u=g.userData,phase=u.anim.walkPhase
 assert.ok(Math.abs(walk(60).userData.anim.walkPhase-phase)<1e-8)
 const pos=obj=>obj.getWorldPosition(new Vector3())
 assert.ok(pos(u.umbrella).distanceTo(pos(u.handR))<.01)
 animatePerson3D(g,p,2,.02,{moving:false,distance:0})
 assert.equal(u.anim.walkPhase,phase)
 p.mobility='wheelchair'
 animatePerson3D(g,p,3,.02,{moving:true,distance:.2})
 assert.ok(u.props.chair.g.visible)
 console.log('通过 · 步态位移同步、原地停步、伞柄握持与轮椅')

 const resident={...p,mobility:null,chatWith:1,chat:5,date:null}
 const pose=opts=>{
  const actor=createPerson3D(resident)
  for(let i=0;i<30;i++)animatePerson3D(actor,resident,i/60,1/60,{moving:false,...opts})
  return actor.userData
 }
 const listener=pose({listening:true}),speaker=pose({speech:'这条路怎么走？'})
 assert.ok(listener.anim.face.open<.12)
 assert.equal(speaker.state,'talk')
 assert.ok(speaker.anim.face.open>.12 && speaker.anim.cur.headRZ>.1)
 const board=pose({transfer:'board',transferProgress:.5})
 const exit=pose({transfer:'exit',transferProgress:.5})
 assert.ok(board.anim.cur.legLX<board.anim.cur.legRX)
 assert.ok(exit.anim.cur.legRX<exit.anim.cur.legLX)
 console.log('通过 · 听者闭嘴、提问姿态、上下车换脚')
}

// 两条车道能正常会车，行人不能穿过正在等待的车，读档后继续送医。
{
 const {traffic}=await import('./traffic.mjs')
 const {vehiclePose}=await import('./public/geography.mjs')
 const {x,y}=B[11].road
 const p={id:0,inside:null,x,y,at:11,path:[[x+80,y]],health:90}
 const world={people:[p],cars:[],plots:[],t:600}
 const load=()=>traffic(world,()=>{},()=>{},()=>{})
 const road=load()
 const first={x:x-50,y,path:[[x+90,y]],speed:32,dirX:1,wait:true}
 const second={x:x+20,y,path:[[x-100,y]],speed:32,dirX:-1}
 const pose=vehiclePose(first,world.t)
 world.cars.push(first,second)
 Object.assign(p,{x:pose.x,y:pose.y-21})
 assert.equal(road.blocksWalk(p,pose.x,pose.y),true)
 Object.assign(p,{x,y:y+70})
 for(let i=0;i<12;i++){world.t++;road.advanceVehicle(first,32,true);road.advanceVehicle(second,32,true)}
 assert.equal(first.x,x+90)
 assert.equal(second.x,x-100)
 world.cars.length=0
 Object.assign(p,{x,y,emergency:true,path:null,ill:'骨折'})
 const v=world.rescue
 Object.assign(v,{x,y,job:{id:0},state:'送医中',path:[]})
 delete v.queue
 const restored=load()
 restored.tick()
 assert.notEqual(p.inside,1)
 for(let i=0;i<250&&v.state!=='待命';i++){world.t++;restored.tick()}
 assert.equal(p.inside,1)
 assert.equal(v.state,'待命')
 assert.ok(Math.hypot(v.x-world.rescue2.x,v.y-world.rescue2.y)>25)
 console.log('通过 · 双向车辆会车、等待车辆实体占用、旧档继续送医与分位待命')
}

{
 const {traffic}=await import('./traffic.mjs')
 const {clearFootpath}=await import('./public/world.mjs')
 const {x,y}=B[11].road
 const [dx,dy]=[[1,0],[-1,0],[0,1],[0,-1]].find(([a,b])=>clearFootpath([x,y],[x+64*a,y+64*b]))
 const patient={id:0,name:'测试患者',at:11,inside:null,x:x+64*dx,y:y+64*dy,emergency:true,ill:'骨折'}
 const world={people:[patient],cars:[],plots:[],t:600}
 const events=[]
 const road=traffic(world,(kind,msg)=>events.push([kind,msg]),()=>{},()=>{})
 const van=world.rescue
 Object.assign(van,{x,y,dirX:dx,dirY:dy,state:'赶往现场',job:{id:0,x:patient.x,y:patient.y,at:11,t:600},
  path:[[x+30*dx,y+30*dy],[patient.x,patient.y]]})
 van.queue.length=0
 world.cars.push({x:x+28*dx,y:y+28*dy,dirX:dx,dirY:dy,stop:660,path:[]})
 for(let i=0;i<8&&van.state!=='现场救援';i++){world.t++;road.tick()}
 assert.equal(van.state,'现场救援')
 assert.equal(van.x,x,'到场接诊时车身仍停在障碍物前')
 assert.ok(van.care&&patient.action.startsWith('现场急救'))
 world.cars.length=0
 for(let i=0;i<180&&patient.inside!==1;i++){world.t++;road.tick()}
 assert.equal(patient.inside,1)
 assert.ok(events.some(([,msg])=>msg.includes('接诊完毕')))
 assert.ok(events.some(([,msg])=>msg.includes('送达医院')))
 console.log('通过 · 救护车路口受阻时停车接诊、转入送医并入院')
}

{
 const {transitSystem}=await import('./transit.mjs')
 const world=create()
 engine(world,()=>{})
 const p=world.people[0],r=world.routes.find(r=>r.kind==='air')
 const api=transitSystem(world,()=>{})
 const st=r.stops[0],end=r.stops[1]
 Object.assign(p,{inside:null,age:25,x:st.x,y:st.gateY,dest:1,cash:100,path:[[st.x,st.gateY]]})
 p.journey={phase:'wait',route:r.id,a:0,z:1,fare:15,since:world.t}
 const before=world.shops[53].cash
 api.advance(p);api.advance(p);api.manifest()
 assert.equal(p.cash,85);assert.equal(world.shops[53].cash,before+15)
 assert.ok(world.transit.flight.passengers.includes(p.name))
 r.stopIdx=r.pos=1
 api.advance(p);api.manifest()
 assert.equal(p.journey,undefined);assert.equal(p.y,end.gateY)
 assert.ok(!world.transit.flight.passengers.includes(p.name))
 console.log('通过 · 登机只扣一次票款、机上名单、落地续行')
}

{
 const {freeLots,walkRoute,walkable}=await import('./public/world.mjs')
 const world=create(),cell=freeLots([]).find(l=>l.slot===146)
 world.plots.push({...cell,id:55,name:'湖岸工坊',kind:0,open:true,ready:0})
 world.shops.push({cash:20,stock:{}})
 const sim=engine(world,()=>{}),p=world.people[0]
 world.cars=[];world.weather=0
 Object.assign(p,{x:864,y:273,at:11,inside:null,age:40,energy:90,food:99,health:98,
  mobility:'walk',due:world.t+999,commandTrip:true,velocity:10,dest:55})
 p.path=walkRoute(p,B[55])
 assert.ok(p.path.length)
 for(let i=0;i<130&&p.path;i++){
  sim.step()
  assert.ok(walkable(p.x,p.y))
 }
 assert.equal(p.at,55)
 assert.deepEqual([p.x,p.y],doorPoint(B[55]))
 console.log('通过 · 湖岸 146 号地块原卡点可走到门口')
}

{
 const world=create(),sim=engine(world,()=>{})
 world.cars=[
  {x:0,y:0,path:[[100,0]],kindLabel:'私家轿车'},
  {x:48,y:0,path:[[100,0]],kindLabel:'私家轿车'}
 ]
 const [rear,front]=world.cars
 sim.road.advanceVehicle(rear,40,true)
 assert.ok(front.x-rear.x>=46)
 Object.assign(rear,{x:0,y:0,path:[[100,0]]})
 Object.assign(front,{path:[],parkUntil:world.t+15,parkingYaw:0,parkingSide:-1})
 assert.ok(sim.road.advanceVehicle(rear,80,true))
 assert.equal(rear.x,80,'路外泊位不占用同向车道安全距离')
 delete front.parkUntil
 const [x,y]=[200,400]
 Object.assign(rear,{x:x-40,y,path:[[x+40,y]]})
 Object.assign(front,{x,y:y-40,path:[[x,y+40]]})
 sim.road.advanceVehicle(rear,80,true)
 assert.ok(rear.x<x,'交叉车流须在扫掠碰撞前让行')
 for(const car of world.cars)Object.assign(car,{x,y,dirX:1,dirY:0,path:[[x+90,y]]})
 assert.ok(sim.road.advanceVehicle(front,48,true),'同车道重叠车辆须能驶离')
 sim.road.advanceVehicle(rear,48,true)
 assert.ok(front.x-rear.x>=46,'驶离后重新拉开车距')
 for(const car of world.cars)Object.assign(car,{x,y,dirX:1,dirY:0,path:[[x+90,y]],kindLabel:'厢式货车'})
 Object.assign(rear,{waitSince:world.t-20,lastEdge:[x-80,y,1,0]})
 world.cars.push({x:x+40,y,dirX:1,dirY:0,path:[],stop:world.t+10})
 assert.ok(sim.road.advanceVehicle(rear,48,true))
 assert.ok(rear.x<x,'前方被堵的重叠车辆可在后方安全时倒开')
 console.log('通过 · 防追尾、交叉车流制动与重叠车辆分离')
}

{
 const {traffic}=await import('./traffic.mjs')
 const {vehiclePose}=await import('./public/geography.mjs')
 const junction=[-1120,360]
 const approaching=(x,y,end)=>{
  const gap=Math.hypot(junction[0]-x,junction[1]-y)
  const dirX=(junction[0]-x)/gap,dirY=(junction[1]-y)/gap
  return {x:junction[0]-45*dirX,y:junction[1]-45*dirY,dirX,dirY,
   lastEdge:[x,y,dirX,dirY],path:[junction,end],waitSince:580}
 }
 const front=approaching(-1196,371,[-1034,414])
 const yielding=approaching(-1066,337,[-1196,371])
 const world={t:600,people:[],cars:[front,yielding]}
 const road=traffic(world,()=>{},()=>{},()=>{})
 const drive=()=>{world.t++;road.advanceVehicle(front,32,true);road.advanceVehicle(yielding,32,true)}
 drive();drive()
 const {x,y,dirX,dirY}=yielding,pose=vehiclePose(yielding,world.t)
 world.people.push({id:0,inside:null,x:pose.x-28*dirX,y:pose.y-28*dirY})
 drive()
 assert.deepEqual([yielding.x,yielding.y],[x,y],'车后有人时停止倒车')
 world.people.length=0
 drive()
 assert.equal(yielding.waitReason,'倒车让行')
 assert.ok((yielding.x-x)*dirX+(yielding.y-y)*dirY<0)
 assert.ok(Math.cos(vehiclePose(yielding,world.t).yaw-pose.yaw)>.94,'倒车时保留车头朝向')
 for(let i=0;i<40&&(front.path.length||yielding.path.length);i++)drive()
 assert.deepEqual([front.x,front.y],[-1034,414])
 assert.deepEqual([yielding.x,yielding.y],[-1196,371])
 console.log('通过 · 短路段安全倒车、后方行人保护、两车继续原行程')

 // 车速可能一帧跨过旧判断线：预约已被占用时，后车必须提前停在路口盒外。
 const holder=approaching(-1196,371,[-1034,414])
 const boxWorld={t:100,people:[],cars:[holder]}
 const boxRoad=traffic(boxWorld,()=>{},()=>{},()=>{})
 assert.ok(boxRoad.advanceVehicle(holder,32,true))
 const ux=(junction[0]+1196)/Math.hypot(junction[0]+1196,junction[1]-371)
 const uy=(junction[1]-371)/Math.hypot(junction[0]+1196,junction[1]-371)
 const follower={x:junction[0]-98*ux,y:junction[1]-98*uy,dirX:ux,dirY:uy,path:[junction,[-1034,414]]}
 boxWorld.cars.push(follower)
 boxRoad.advanceVehicle(follower,32,true)
 assert.ok(Math.hypot(follower.x-junction[0],follower.y-junction[1])>=71.5,'有预约车辆时后车不能一帧冲进路口盒内')
 console.log('通过 · 车速跨判断线时仍提前停在路口外')

 // 拥堵绕行：先沿原路退回上一节点，再走真实替代道路；切换路线时不能瞬移。
 const from=[-1196,371],to=[-1120,360],via=[-1034,414]
 const ex=to[0]-from[0],ey=to[1]-from[1],el=Math.hypot(ex,ey),duX=ex/el,duY=ey/el
 const waiting={x:from[0]+ex*.55,y:from[1]+ey*.55,dirX:duX,dirY:duY,path:[to,via],lastEdge:[from[0],from[1],duX,duY],dest:22,waitSince:60}
 const blocking={x:to[0],y:to[1],path:[],stop:200}
 const detourWorld={t:100,people:[],cars:[waiting,blocking]}
 const detourRoad=traffic(detourWorld,()=>{},()=>{},()=>{})
 const start=[waiting.x,waiting.y]
 assert.ok(detourRoad.advanceVehicle(waiting,32,true))
 assert.equal(waiting.detours,1,'持续受阻车辆应规划真实绕行')
 assert.ok(Math.hypot(waiting.x-start[0],waiting.y-start[1])<1,'切换绕行路线不能瞬移车辆')
 assert.deepEqual(waiting.path[0],from,'绕行应先平滑退回上一路口节点')
 for(let i=0;i<4;i++){
  const px=waiting.x,py=waiting.y;detourWorld.t++;detourRoad.advanceVehicle(waiting,32,true)
  assert.ok(Math.hypot(waiting.x-px,waiting.y-py)<=45,'绕行路线必须逐帧沿道路行驶')
 }
 assert.ok(Math.hypot(waiting.x-start[0],waiting.y-start[1])<140,'绕行后应真实驶离原地而非跳跃到远处')
 console.log('通过 · 拥堵车辆退回节点后平滑绕行，无瞬移')
}

{
 const {DatabaseSync}=await import('node:sqlite')
 const {brain}=await import('./brain.mjs')
 const {videoSystem}=await import('./videos.mjs')
 const w=create(),g=engine(w,()=>{})
 for(let i=0;i<80;i++)g.step()
 assert.equal(w.videos.length,0)
 const db=new DatabaseSync(':memory:')
 const denied=brain(db,w,()=>{},'mock',async()=>({ok:false,status:402}))
 assert.equal(await denied.askPosts(null,[w.people[0]],[],()=>assert.fail('余额不足时不能发帖')),false)
 assert.equal(denied.stats().fee,0)
 assert.match(denied.stats().error,/402/)
 w.t=511
 w.network.outage=false
 w.aiConcurrency=1
 for(const shop of w.shops)shop.cash=0
 const model=brain(db,w,()=>true,'mock',async(_url,{body})=>{
  const [system,user]=JSON.parse(body).messages
  assert.match(system.content,/必须从候选居民中选一位/)
  const authorId=JSON.parse(user.content).居民[0].id
  return {ok:true,json:async()=>({
   usage:{prompt_tokens:10,completion_tokens:4},
   choices:[{message:{content:JSON.stringify({post:{authorId,title:'赶早市',caption:'在早市走走，看看今天有什么。'}})}}],
  })}
 })
 const group={}
 assert.equal(model.reserveDialogue(group),true)
 let request
 const platform=videoSystem(w,()=>{},{ask:{posts(topic,viewers,posts,reply,offer){
  if(!model.canComment(true))return 'wait'
  request=model.askPosts(topic,viewers,posts,reply,offer)
  return true
 }}})
 platform.tick()
 assert.equal(model.stats().postsWaiting,false)
 assert.equal(model.canComment(),false)
 model.releaseDialogue(group)
 assert.equal(model.reserveDialogue({}),true)
 assert.equal(await request,true)
 assert.equal(w.videos.length,1)
 const [post]=w.videos
 assert.equal(post.source,'deepseek')
 assert.equal(post.title,'赶早市')
 assert.deepEqual([post.views,post.likes,post.shares],[0,0,0])
 w.network.outage=false;w.t+=(6-w.t%72+72)%72
 const mock={posts(topic,viewers,posts,reply){
  const personId=viewers.find(p=>p.id!==post.authorId).id
  reply({recommendations:[post.id,'不存在'],reactions:[{personId,postId:post.id,view:true,like:true,share:true,comment:'我也逛过。'}]})
  return true
 }}
 videoSystem(w,()=>{},{ask:mock}).tick()
 assert.deepEqual([post.views,post.likes,post.shares,post.comments.length,post.recScore],[1,1,1,1,100])
 db.close()
 console.log('通过 · 离线与 402 无发帖，名额释放后零资金开局发布首条 AI 帖子，模型驱动推荐和互动')
}

// 新档与旧档共用施工、摆摊、铁路的持久化状态。
{
 const world=create(),events=[]
 let game=engine(world,e=>events.push(e))
 const resident=world.people.find(p=>p.age>=18&&!p.dead&&!p.instId&&p.site===11)
 assert.ok(resident)
 resident.job='待业'
 resident.home=null
 resident.due=world.t+31
 resident.cash=0
 resident.skills.机械=100
 resident.values.进取=100
 world.shops[53].cash=ECONOMY.treasury
 const start=world.t
 for(let i=0;i<31;i++)game.step()
 const tender=world.tenders.find(t=>t.key==='housing')
 assert.equal(tender?.status,'已中标')
 const first=world.plots.find(p=>p.id===tender.plotId)
 assert.ok(first&&!first.open&&first.contractReserve===tender.budget&&world.t>start)
 const district=world.districts[0]
 world.shops[53].cash=250
 game.control({op:'instgod',v:'ds:'+district.id+'|bid'})
 assert.equal(world.tenders.find(t=>t.districtId===district.id).status,'招标中')
 assert.ok(!district.plotIds?.length)
 world.shops[53].cash=ECONOMY.treasury
 game.control({op:'instgod',v:'ds:'+district.id+'|bid'})
 const site=world.plots.find(p=>p.id===district.plotIds[0])
 assert.ok(site&&!site.open&&site.progress===0)
 world.materials={木材:0,混凝土:0,玻璃:0,灯具:0}
 for(let i=0;i<5;i++)game.os.tickConstruction()
 assert.ok(site.progress===40&&site.state==='备料')
 const loaded=JSON.parse(JSON.stringify(world)),savedSite=loaded.plots.find(p=>p.id===site.id)
 game=engine(loaded,e=>events.push(e))
 for(let i=0;i<10;i++){
  loaded.t=(Math.floor(loaded.t/60)+1)*60
  game.os.tick()
 }
 assert.equal(savedSite.open,true)
 assert.equal(loaded.owners[site.id],site.owner)
 assert.equal(loaded.districts[0].developed,true)
 assert.equal(savedSite.contractReserve,0)
 assert.ok(Object.entries(savedSite.need).every(([k,n])=>savedSite.delivered[k]>=n))
 const {walkRoute,clearFootpath}=await import('./public/world.mjs')
 const [startX,startY]=doorPoint(B[53],56)
 assert.ok(walkRoute({x:startX,y:startY},B[site.id]).length)
 const prison=loaded.institutions.find(i=>i.kind==='prison')
 loaded.prisonSiteVersion=1
 Object.assign(prison,{x:B[7].x,y:B[7].y})
 game=engine(loaded,e=>events.push(e))
 assert.ok(Math.hypot(prison.x-B[7].x,prison.y-B[7].y)>=340)
 assert.ok(Math.hypot(prison.x-B[10].x,prison.y-B[10].y)>=340)

 const [owner,buyer]=loaded.people.filter(p=>!p.dead&&p.age>=18&&p.id!==site.owner).slice(0,2)
 const reset=p=>Object.assign(p,{x:doorPoint(B[11])[0],y:doorPoint(B[11])[1],at:11,inside:null,cash:1000,path:null,activity:null,duty:null,emergency:null,escortRole:null,prison:null,food:35,hold:0,stallAgain:0})
 reset(owner);reset(buyer);loaded.weather=0
 const point=game.os.roadsideStallPoint(owner)
 assert.ok(point&&clearFootpath([owner.x,owner.y],point))
 ;[owner.x,owner.y]=point
 ;[buyer.x,buyer.y]=point
 const fortune=game.os.startStall(owner,'fortune')
 assert.ok(fortune?.roadside)
 assert.ok(game.os.buyStall(buyer,fortune.id))
 assert.equal(game.os.buyStall(buyer,fortune.id),false)
 assert.deepEqual([owner.cash,buyer.cash,fortune.sales,fortune.total],[1006,994,1,6])
 loaded.t=fortune.ends
 game.os.tick()
 assert.ok(fortune.closedAt)
 owner.stallAgain=0
 const farm=loaded.shops[4]
 farm.stock.蔬菜=5
 const cash=owner.cash+buyer.cash+farm.cash
 const produce=game.os.startStall(owner,'produce')
 assert.equal(produce?.stock,4)
 assert.ok(game.os.buyStall(buyer,produce.id))
 loaded.t=produce.ends
 game.os.tick()
 assert.equal(owner.bag.蔬菜,3)
 assert.equal(owner.cash+buyer.cash+farm.cash,cash)

 const railway=loaded.routes.find(r=>r.kind==='hsr')
 loaded.shops[53].cash=1439
 assert.equal(game.we.addStation(railway.id,'验收站'),null)
 loaded.shops[53].cash=1440
 const added=game.we.addStation(railway.id,'验收站')
 assert.ok(added)
 assert.equal(loaded.shops[53].cash,900)
 assert.ok(railway.timetable.some(t=>t.stopId===added.id&&t.destination===railway.stops[0].name))
 assert.ok(railway.timetable.some(t=>t.stopId===railway.stops[railway.stops.length-2].id&&t.destination===added.name))
 console.log('通过 · 新档评标、新区预算不足、备料读档续建、旧档监狱迁移、路边摊收款退货及高铁审批')
}

// 体力低时不等行程或工作排程到期，也不把 0 体力当成缺省值。
{
 const w=create(),events=[],requests=[]
 const game=engine(w,e=>events.push(e),(p,task)=>{requests.push({id:p.id,task});return true},true)
 const [tired,low]=w.people.filter(p=>p.age>=18&&!p.dead&&!p.instId)
 w.t=899
 for(const p of w.people)p.due=w.t+500
 w.agenda.splice(0,w.agenda.length,{ids:[tired.id],time:1110,place:44,action:'读书',steps:[],arrivals:{}})
 w.institutions=[]
 Object.assign(tired,{inside:3,at:3,energy:0,food:18,cash:12,action:'加班赶进度',path:null,
  emergency:false,duty:null,prison:null,journey:null,bag:{便当:1}})
 Object.assign(low,{energy:23,food:72,cash:100,inside:3,at:3,action:'工作中 · 厨师',path:null,
  emergency:false,duty:null,prison:null,journey:null})
 const cash=tired.cash
 assert.equal(game.runTool(tired,{tool:'part_time'}),false)
 assert.equal(tired.energy,0)
 assert.equal(tired.cash,cash)
 game.step()
 for(const p of [tired,low])assert.equal(p.resting,true)
 assert.equal(tired.action,'坐下歇一会儿')
 assert.ok(tired.food>60)
 assert.ok(!requests.some(r=>r.id===tired.id&&r.task.startsWith('【体力不足】')),'本地休息无需消耗模型请求')
 for(let i=0;i<14;i++){
  w.t+=14;game.step()
  if(tired.resting)assert.equal(tired.path,null)
 }
 assert.ok(tired.energy>=55&&!tired.resting,`体力 ${tired.energy}，动作 ${tired.action}`)
 assert.ok(events.some(e=>String(e.msg).includes('觉得体力不支')))
 assert.ok(!events.some(e=>e.a===tired.id&&e.msg.includes('过劳晕倒')))
 console.log('通过 · 0 体力、饥饿与加班锁定优先休息，拒绝零工并恢复体力')
}

{
 const {videoSystem}=await import('./videos.mjs')
 const world=create()
 world.shops[0].boss=null;world.shops[0].cash=150;world.shops[53].cash=0
 world.t=510
 let creator,before
 const platform=videoSystem(world,()=>{},{ask:{posts(_topic,_viewers,_posts,finish,offer){
  assert.equal(offer.shopId,0)
  creator=world.people[offer.creators[0]]
  before=creator.cash
  finish({campaign:{shopId:0,authorId:creator.id,title:'今天逛超市',caption:'与超市的本地合作。',boostTarget:'all'}})
  return true
 }}})
 platform.tick()
 const post=world.videos[0]
 assert.equal(post.intent,'sponsored')
 assert.equal(post.sponsorShopId,0)
 assert.equal(post.boostBudget,15)
 assert.equal(world.shops[0].cash,115)
 assert.equal(creator.cash-before,19)
 assert.equal(world.shops[53].cash,16)
 assert.equal(world.videoPlatform.adRevenue,15)
 assert.equal(world.videoPlatform.taxRevenue,1)
 console.log('通过 · AI 商单刊登、投流扣款、创作者报酬与税费守恒')
}

// 检查加班与救助的现金流和资金不足后恢复。
{
 const previousSeed=seed
for(const funds of [0,4,15]){
 seed=20261226
 const w=create(),g=engine(w,()=>{}),p=w.people.find(x=>x.age>=18&&x.home!=null)
 for(const q of w.people)q.due=99999
 Object.assign(p,{job:'工匠',site:6,inside:6,at:6,food:90,energy:90,health:100,hygiene:90,
  cash:10,due:0,hold:0,path:null,action:'加班赶进度',bed:1350,
  budget:{period:0,income:7,food:0,rent:0,medical:0,education:0}})
 for(const k of ['duty','activity','plan','emergency','resting','ill','meeting','mourning','escortRole','prison'])delete p[k]
 if(funds===4)delete p.budget.income
 w.t=1120;w.shops[6].cash=funds;g.step()
 const pay=Math.min(funds,Math.round(paySchedule(p,w.t).day*1.5/8))
 assert.equal(p.cash,10+pay)
 assert.equal(w.shops[6].cash,funds-pay)
 assert.equal(p.budget.income,(funds===4?0:7)+pay)
 console.log('加班资金',funds,'实付',pay)
}
for(const funds of [0,ECONOMY.relief-1,ECONOMY.relief]){
 seed=20261226
 const w=create(),g=engine(w,()=>{}),p=w.people.find(x=>x.age>=18)
 for(const q of w.people)Object.assign(q,{due:99999,food:100})
 Object.assign(p,{cash:0,food:0,energy:90,health:90,bag:{},inside:p.home,path:null,due:99999})
 delete p.emergency;delete p.reliefCount
 w.shops[53].cash=funds;w.t=14;g.step()
 assert.equal(p.cash,funds>=ECONOMY.relief?ECONOMY.relief:0)
 assert.equal(p.reliefCount||0,funds>=ECONOMY.relief?1:0)
 const meal=w.financeFx?.find(fx=>fx.label==='社区采购助餐')
 assert.equal(w.shops[53].cash,funds-(funds>=ECONOMY.relief?ECONOMY.relief:0)-(meal?.amount||0))
 if(meal)assert.deepEqual([meal.to.placeId,meal.amount],[3,ECONOMY.communityMeal])
 if(funds===0){
  w.shops[53].cash=ECONOMY.relief;p.food=0;w.t=29;g.step()
  assert.equal(p.cash,ECONOMY.relief)
  assert.equal(p.reliefCount,1)
 }
 console.log('国库救助',funds,'通过')
}
 seed=previousSeed
}
