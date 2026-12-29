import {buildings as B,roads,route,sceneRoute,walkRoute,redLight,privateTrafficBan as privateBan,clearFootpath,doorPoint} from './public/world.mjs'
import {distToSeg,nearestRoadInfo,vehicleParked,vehiclePose} from './public/geography.mjs'
const pick=a=>a[Math.floor(Math.random()*a.length)]
function parked(at){return {at,x:B[at].road.x,y:B[at].road.y,path:[]}}
export function traffic(w,log,die,go,observe){
 const P=w.people
 w.cars??=[0,4,8,44,45,52,49].map((id,i)=>({...parked(id),color:i%4,speed:32+(i%5)*2,plate:'拾A·'+(1024+i*137)}))
 w.cars.forEach((c,i)=>{
  if(!c)return
  if(!c.plate)c.plate='拾A·'+(1024+i*137)
  if(!c.kindLabel)c.kindLabel=i<2?'厢式货车':'私家轿车'
  if((c.speed||0)<28)c.speed=32+(i%5)*2
  if(!c.driver||c.driver==='过境驾驶员'||c.driverId==null){
   const roleWanted=c.kindLabel==='厢式货车'
   const usedIds=new Set(w.cars.map(x=>x?.driverId).filter(x=>x!=null))
   const pool=P.filter(p=>p&&!p.dead&&p.age>=18&&p.age<=66&&!(p.prison?.until>w.t)&&!usedIds.has(p.id))
   const match=pool.find(p=>roleWanted?/货车|配送|物流|司机|快递/.test(p.job||''):/司机|车|出租|跑腿/.test(p.job||''))
    ||pool.find(p=>roleWanted?(p.job==='待业'||p.site===0||p.site===6):(p.site!=null&&p.site!==11&&!p.instId))
    ||pool[0]
   if(match){
    c.driverId=match.id;c.driver=match.name
    if(roleWanted&&!/货车|配送|物流/.test(match.job||'')){match.job='货车司机';if(match.site==null||match.site===11)match.site=i===0?0:6}
    else if(!roleWanted&&match.job==='待业'){match.job='专职驾驶员';if(match.site==null||match.site===11)match.site=c.at??11}
   }
  }
 })
 w.rescue??={...parked(1),state:'待命',queue:[],plate:'拾A·1201',kindLabel:'120一号救护车'}
 w.rescue2??={...parked(1),state:'待命',plate:'拾A·1202',kindLabel:'120二号救护车'}
 const van=w.rescue,van2=w.rescue2
 w.trafficCalmingVersion??=1
 if(w.trafficCalmingVersion<2){
  // 旧档里已经挤进广场路口的私家车，清掉旧路线后从当前路段重新绕行；应急车辆不受影响。
  for(const v of w.cars){
   const onPath=v.path?.some(([x,y])=>privateBan({x,y}))
   const jammed=v.wait&&roads.flat().some(n=>privateBan(n)&&Math.hypot(v.x-n.x,v.y-n.y)<190)
   if(onPath||jammed){v.path=[];delete v.wait;delete v.waitReason;delete v.waitSince;delete v.lastEdge;delete v.yieldUntil;delete v.rerouteAfter}
  }
  for(const p of P)if(p.journey?.phase==='drive'&&p.path?.some(([x,y])=>privateBan({x,y}))){
   const fresh=route(p,B[p.dest],true,null,privateBan).slice(0,-1)
   if(fresh[0]&&Math.hypot(fresh[0][0]-p.x,fresh[0][1]-p.y)<1)fresh.shift()
   if(fresh.length){p.path=fresh;if(fresh[0])p.journey.yaw=Math.atan2(fresh[0][1]-p.y,fresh[0][0]-p.x)}
  }
  w.trafficCalmingVersion=2
 }
 function bay(v,place) {
  const b=B[place]
  if(!b)return
  const angle=nearestRoadInfo(v.x,v.y).yaw
  const [dx,dy]=doorPoint(b)
  v.parkingYaw=angle
  v.parkingSide=(dx-v.x)*(-Math.sin(angle))+(dy-v.y)*Math.cos(angle)<0?-1:1
 }
 if(w.car)bay(w.car,9)
 function send(v,id,job){
  const emergency=v===van||v===van2
  const path=job?sceneRoute(v,job.x,job.y):route(v,B[id],true,null,emergency?null:privateBan).slice(0,-1)
  if(!path.length)return false
  v.origin=v.at;v.dest=id
  v.path=path
  if(v===van||v===van2){
   v.driver='急救中心驾驶员';v.driverId=null;v.passengers=[]
   v.purpose=job?'120 现场急救':'送返医院'
  }else{
   // 所有车辆一律由城内真实居民担任司机（货车为货车/配送司机，绝不再出现虚构的「过境驾驶员」）
   const cur=v.driverId!=null?P[v.driverId]:null
   if(!cur||cur.dead||cur.prison?.until>w.t||v.driver==='过境驾驶员'){
    const isTruck=v.kindLabel==='厢式货车'
    const usedIds=new Set(w.cars.map(x=>x!==v&&x?.driverId).filter(x=>x!=null&&x!==false))
    const pool=P.filter(p=>p&&!p.dead&&p.age>=18&&p.age<=66&&!(p.prison?.until>w.t)&&!usedIds.has(p.id))
    const real=pool.find(p=>isTruck?/货车|配送|物流|司机/.test(p.job||''):/司机|出租/.test(p.job||''))
     ||pool.find(p=>isTruck?(p.job==='待业'||p.site===0||p.site===6):(p.site!=null&&p.site!==11&&!p.instId))
     ||pool[0]
    if(real){
     v.driverId=real.id;v.driver=real.name
     if(isTruck&&!/货车|配送|物流/.test(real.job||'')){real.job='货车司机';if(real.site==null||real.site===11)real.site=0}
    }
   }
   v.passengers=[]
   v.purpose=v.kindLabel==='厢式货车'?'城内采购与货运配送':pick(['通勤上班','城内办事','采购采买','拜访亲友'])
   delete v.alight
  }
  return true
 }
 function park(amb){
  const {x,y}=B[1].road,angle=nearestRoadInfo(x,y).yaw,k=amb===van?24:-24
  Object.assign(amb,{x:x+k*Math.cos(angle),y:y+k*Math.sin(angle),at:1,dest:1,state:'待命',path:[],wait:false,waitReason:'',purpose:'医院待命'})
  bay(amb,1)
  delete amb.job;delete amb.until;delete amb.care;delete amb.waitSince;delete amb.yieldUntil;delete amb.lastEdge
 }
 van.queue=Array.isArray(van.queue)?van.queue.filter(j=>P[j?.id]):[]
 for(const v of [...w.cars,van,van2]){
  const n=nearestRoadInfo(v.x,v.y)
  if(n.dist>1){[v.x,v.y]=n.pt}
  if(v!==van&&v!==van2)continue
  if(v.state==='待命'){park(v);continue}
  const patient=P[v.job?.id]
  if(!patient||!['赶往现场','现场救援','送医中'].includes(v.state)){
   delete v.job;v.state='返院';send(v,1)
  }else if(v.state==='送医中')send(v,1)
  else if(v.state==='现场救援'){v.path=[];v.until=Math.min(v.until||w.t,w.t+6)}
  else {Object.assign(v.job,{x:patient.x,y:patient.y});send(v,v.job.at,v.job)}
 }
 for(const p of P)if(p.emergency&&!p.awaitingHelp&&![van,van2].some(v=>v.job?.id===p.id)&&!van.queue.some(j=>j.id===p.id))dispatch120(p)
 const vehicles = () => [...w.cars, w.car, van, van2, ...P.filter(p => !p.dead && p.journey?.phase === 'drive')].filter(Boolean)
 const aboard = p => [van,van2].some(v => v.state==='送医中'&&v.job?.id===p.id) ||
  w.car?.officer===p.id&&w.car.path?.length&&Math.hypot(w.car.x-p.x,w.car.y-p.y)<.05
 const halfLength = v => v.kindLabel === '厢式货车' ? 22 : 17
 const reachable = (v, t) => !!(v.path?.length || vehicleParked(v,t) || v.stop > t)
 const roadNodes=new Map(roads.flat().map(node=>[node.x+','+node.y,node]))
 const roadNode=(x,y)=>roadNodes.get(Math.round(x)+','+Math.round(y))
 const reservations=new Map()
 const recoveryAt=new Map()
 let firstRoadNode=roads[0]?.[0]
 function reroute(v){
  if(w.t-(v.waitSince??w.t)<24||v.rerouteAfter>w.t||!B[v.dest]||v.state==='赶往现场')return false
  const at=roadNode(v.x,v.y)
  if(!at||at.links.length<3||Math.hypot(at.x-v.x,at.y-v.y)>.05)return false
  const next=at?.links.find(n=>n.x===v.path[0][0]&&n.y===v.path[0][1])
  if(!next)return false
  v.rerouteAfter=w.t+40
  const emergency=v===van||v===van2
  const path=route(at,B[v.dest],true,[at,next],emergency?null:privateBan).slice(1,-1)
  if(!path.length)return false
  v.path=path
  return true
 }
 // 在拥堵路段前一个节点重新规划：车辆先沿原路退回最近节点，再走真实替代道路，不瞬移。
 function smoothDetour(v,{allowDestinationChange=false,force=false}={}){
  if(!v||v.state==='赶往现场')return false
  if(v.detourFailedUntil>w.t)return false
  if(!force&&(v.detourUntil>w.t||v.rerouteAfter>w.t))return false
  if(!force&&w.t-(v.waitSince??w.t)<28)return false
  const prev=v.lastEdge?roadNode(v.lastEdge[0],v.lastEdge[1]):null
  if(!prev)return false
  const next=v.path?.[0],blockedNode=next?roadNode(next[0],next[1]):null
  const blocked=blockedNode?n=>n===blockedNode&&n!==B[v.dest]?.road:null
  const build=b=>{
   if(!b?.road)return null
   const coords=route(prev,b,true,null,blocked).slice(0,-1)
   if(coords.length<2||Math.hypot(coords[0][0]-prev.x,coords[0][1]-prev.y)>.01)return null
   return coords
  }
  let dest=B[v.dest],path=build(dest)
  if(!path&&allowDestinationChange){
   const candidates=Object.values(B).filter(b=>b?.road&&b.id!==v.dest&&b.id!==v.at&&!w.plots?.some(l=>l.id===b.id&&!l.open))
   candidates.sort((a,b)=>Math.hypot(a.x-prev.x,a.y-prev.y)-Math.hypot(b.x-prev.x,b.y-prev.y))
   for(const b of candidates){const p=build(b);if(p){dest=b;path=p;break}}
  }
  if(!path){v.detourFailedUntil=w.t+12;return false}
  v.path=path
  if(dest&&dest.id!==v.dest)v.dest=dest.id
  v.detourUntil=w.t+180;v.rerouteAfter=w.t+90
  v.wait=false;v.waitReason='';delete v.waitSince
  v.detours=(v.detours||0)+1;v.lastDetourAt=w.t
  return true
 }
 // 多车叠在路口中心时，按路口冷却逐个把一辆车导向空闲相邻道路，逐步解开死结。
 function escapeJunction(v){
  if(!v?.path?.length)return false
  if(v.clearingUntil>w.t)return false
  let here=null,hd=140
  for(const node of roadNodes.values())if(node.links.length>=3){const d=Math.hypot(node.x-v.x,node.y-v.y);if(d<hd){hd=d;here=node}}
  if(!here||w.t<(recoveryAt.get(here.x+','+here.y)||0))return false
  const near=vehicles().filter(o=>o!==v&&reachable(o,w.t))
  const next=v.path[0],personal=Boolean(v.journey?.phase==='drive'),ambient=!v.id&&!v.state&&v!==w.car&&v!==van&&v!==van2
  const candidates=[...here.links].filter(n=>!next||Math.hypot(n.x-next[0],n.y-next[1])>1).map(n=>{
   let clear=Infinity
   for(const o of near){
    if(Math.hypot(o.x-v.x,o.y-v.y)<18)continue
    clear=Math.min(clear,distToSeg(o.x,o.y,v.x,v.y,n.x,n.y))
   }
   return {n,clear}
  }).sort((a,b)=>b.clear-a.clear)
  for(const {n} of candidates){
   for(const target of [B[v.dest],...(ambient?Object.values(B).filter(b=>b?.road):[])].filter(Boolean)){
    const routeNodes=route(n,target,true,[n,here],isEmergencyVehicle(v)?null:privateBan).slice(0,-1)
    if(routeNodes.length<1)continue
    if(personal&&target.id!==v.dest)continue
    v.path=routeNodes
    if(target.id!==v.dest)v.dest=target.id
    v.detourUntil=w.t+120;v.rerouteAfter=w.t+60
    v.wait=false;v.waitReason='';delete v.waitSince;delete v.yieldUntil
    v.jamSince=w.t;v.clearingUntil=w.t+12
    v.jamEscapes=(v.jamEscapes||0)+1
    recoveryAt.set(here.x+','+here.y,w.t+6)
    return true
   }
  }
  return false
 }
 function axis(v, t, pose = vehiclePose(v,t)) {
  const inner = halfLength(v) - 8
  const dx = Math.cos(pose.yaw) * inner, dy = Math.sin(pose.yaw) * inner
  return [[pose.x-dx,pose.y-dy],[pose.x+dx,pose.y+dy]]
 }
 // 世界每分钟步进较大，检查整段移动，包含红灯/事故停下的车。
 function sweepGap(sx,sy,ex,ey,ax,ay,bx,by) {
  const length = Math.hypot(ex-sx,ey-sy)
  const samples = Math.max(1,Math.ceil(length/4))
  let closest = Infinity
  for(let i=0;i<=samples;i++){
   const f=i/samples
   closest=Math.min(closest,distToSeg(sx+(ex-sx)*f,sy+(ey-sy)*f,ax,ay,bx,by))
  }
  return closest
 }
 function walkObstacle(p, x, y, ignoreVehicle = null){
  for(const v of vehicles()){
   if(v===p || v===ignoreVehicle || !reachable(v,w.t) || Math.hypot(v.x-p.x,v.y-p.y)>100)continue
   const [[ax,ay],[bx,by]]=axis(v,w.t)
   const gap=distToSeg(p.x,p.y,ax,ay,bx,by)
   const after=distToSeg(x,y,ax,ay,bx,by)
   const swept=sweepGap(p.x,p.y,x,y,ax,ay,bx,by)
   if(swept<13 && !(gap<13 && after>gap && swept>=gap-.1))return v
  }
  return null
 }
 function blocksWalk(p,x,y){return Boolean(walkObstacle(p,x,y))}
 function walkDetour(p,x,y){
  const v=walkObstacle(p,x,y)
  if(!v)return null
  const pose=vehiclePose(v,w.t),sin=Math.sin(pose.yaw),cos=Math.cos(pose.yaw)
  const side=(p.x-pose.x)*(-sin)+(p.y-pose.y)*cos<0?-1:1
  const along=(x-p.x)*cos+(y-p.y)*sin<0?-1:1
  for(const sign of [side,-side]){
   const near=[p.x-sin*sign*20,p.y+cos*sign*20]
   if(!clearFootpath([p.x,p.y],near)||blocksWalk(p,...near))continue
   const end=[near[0]+cos*along*32,near[1]+sin*along*32]
   if(clearFootpath(near,end)&&!blocksWalk({x:near[0],y:near[1]},...end))return [near,end]
  }
  return null
 }
 const isEmergencyVehicle=v=>Boolean(v&&(v===van||v===van2||v===w.car||['赶往现场','送医中','出警中'].includes(v.state)))
 // 应急车辆通过时主动把挡在车身走廊内的行人平稳推向路侧；让行状态会暂停其原路线数分钟，避免刚让开又走回来。
 function clearPedestriansFor(v){
  if(!v?.path?.length)return 0
  const pose=vehiclePose(v,w.t),rx=-Math.sin(pose.yaw),ry=Math.cos(pose.yaw)
  const [[ax,ay],[bx,by]]=axis(v,w.t,pose)
  let moved=0
  for(const p of P){
   if(p.dead||p.emergency||p.duty||p.inside!=null||p.officer===v.officer||['ride','drive'].includes(p.journey?.phase)||aboard(p)||p.crowdYieldAt===w.t)continue
   if(Math.hypot(p.x-v.x,p.y-v.y)>92)continue
   const dist=distToSeg(p.x,p.y,ax,ay,bx,by)
   if(dist>=16)continue
   const cross=(p.x-pose.x)*rx+(p.y-pose.y)*ry
   const first=cross<0?-1:cross>0?1:(p.id%2?1:-1)
   for(const side of [first,-first])for(const step of [16,26,36]){
    const nx=p.x+rx*side*step,ny=p.y+ry*side*step
    if(distToSeg(nx,ny,ax,ay,bx,by)<=dist+.5||!clearFootpath([p.x,p.y],[nx,ny])||walkObstacle(p,nx,ny,v))continue
    p.x=nx;p.y=ny;p.yieldedAt=w.t;p.crowdYieldAt=w.t;p.trafficYieldUntil=Math.max(p.trafficYieldUntil||0,w.t+6)
    moved++;break
   }
  }
  return moved
 }
 // 应急车辆鸣笛通行时，普通行驶车辆向路侧靠边让行几分钟；让行结束后会沿原路径自然归位。
 function clearVehiclesFor(v){
  if(!v?.path?.length)return 0
  const pose=vehiclePose(v,w.t),ux=Math.cos(pose.yaw),uy=Math.sin(pose.yaw),rx=-uy,ry=ux
  const back=halfLength(v)+8,front=halfLength(v)+58
  const ax=pose.x-ux*back,ay=pose.y-uy*back,bx=pose.x+ux*front,by=pose.y+uy*front
  let moved=0
  for(const o of vehicles()){
   const taxiDrive=o?.journey?.phase==='drive'&&o.journey.taxi
   if(o===v||isEmergencyVehicle(o)||(!taxiDrive&&(!o?.path?.length||vehicleParked(o,w.t)))||Math.hypot(o.x-v.x,o.y-v.y)>145)continue
   if(distToSeg(o.x,o.y,ax,ay,bx,by)>48)continue
   const cross=(o.x-pose.x)*rx+(o.y-pose.y)*ry,first=cross<0?-1:cross>0?1:(Number(o.id)||0)%2?1:-1
   let movedOne=false
   for(const side of [first,-first])for(const step of [18,28,38]){
    const nx=o.x+rx*side*step,ny=o.y+ry*side*step
    if(nearestRoadInfo(nx,ny).dist>34||!clearFootpath([o.x,o.y],[nx,ny]))continue
    if(vehicles().some(q=>q!==o&&Math.hypot(q.x-nx,q.y-ny)<44))continue
    o.x=nx;o.y=ny;o.yieldUntil=Math.max(o.yieldUntil||0,w.t+5);moved++;movedOne=true;break
   }
   // 出租车在路口被围死且无法侧移时，让乘客在路边安全下车步行，出租车不再占道。
   if(!movedOne&&taxiDrive){
    const b=B[o.dest],walk=b?walkRoute(o,b):[]
    delete o.journey;delete o.taxiBooking;delete o.wait;delete o.waitReason;delete o.waitSince;delete o.yieldUntil;delete o.lastEdge;delete o.rerouteAfter;delete o.detourUntil;delete o.detourFailedUntil
    o.path=walk.length?walk:null;o.due=w.t;o.action='因拥堵提前下车，步行至'+(b?.name||'目的地');o.trafficYieldUntil=w.t+2
    log('交通',`🚕 ${o.name} 乘坐的出租车被堵在路口，已在路边下车改为步行。`,o,null,o.at??11)
    moved++
   }
  }
  return moved
 }
 function wait(v,reason) {
  v.wait=true;v.waitReason=reason;v.waitSince??=w.t;v.jamSince??=w.t
  return false
 }
 function backOff(v, near) {
  // 旧档或同时进入狭窄转角时，在原车道内倒开一小段，给交叉车辆让出空间。
  if(w.t-(v.waitSince??w.t)<12||!v.lastEdge)return false
  let [x,y,ux,uy]=v.lastEdge
  if(Math.hypot(v.x-x,v.y-y)<.05){
   const node=roadNode(x,y)
   let alignment=.94,previous
   for(const link of node?.links||[]){
    const gap=Math.hypot(x-link.x,y-link.y)
    const score=((x-link.x)*ux+(y-link.y)*uy)/gap
    if(score>alignment){previous=link;alignment=score}
   }
   if(!previous)return false
   const gap=Math.hypot(x-previous.x,y-previous.y)
   ux=(x-previous.x)/gap;uy=(y-previous.y)/gap
   x=previous.x;y=previous.y
  }
  const remaining=(v.x-x)*ux+(v.y-y)*uy
  const length=Math.min(18,remaining)
  if(length<.05)return false
  const origin=vehiclePose(v,w.t)
  const nx=length===remaining?x:v.x-ux*length,ny=length===remaining?y:v.y-uy*length
  const target=vehiclePose(v,w.t,nx,ny,Math.atan2(uy,ux))
  const [[rearX,rearY],[frontX,frontY]]=axis(v,w.t,origin)
  const [[targetRearX,targetRearY],[targetFrontX,targetFrontY]]=axis(v,w.t,target)
  for(const o of near){
   if(o===v||!reachable(o,w.t)||Math.hypot(o.x-v.x,o.y-v.y)>90)continue
   const [[ax,ay],[bx,by]]=axis(o,w.t)
   const start=sweepGap(frontX,frontY,rearX,rearY,ax,ay,bx,by)
   const end=sweepGap(targetFrontX,targetFrontY,targetRearX,targetRearY,ax,ay,bx,by)
   const swept=Math.min(start,end,sweepGap(rearX,rearY,targetRearX,targetRearY,ax,ay,bx,by),
    sweepGap(frontX,frontY,targetFrontX,targetFrontY,ax,ay,bx,by))
   const stacked=Math.hypot(origin.x-(ax+bx)/2,origin.y-(ay+by)/2)<.05
   if(swept<19&&!stacked&&!(end>start&&swept>=start-.1))return false
  }
  for(const p of P){
   if(p===v||p.id===v.officer||p.dead||p.inside!=null||['ride','drive'].includes(p.journey?.phase)||aboard(p))continue
   const start=distToSeg(p.x,p.y,frontX,frontY,rearX,rearY)
   const end=distToSeg(p.x,p.y,targetFrontX,targetFrontY,targetRearX,targetRearY)
   const swept=Math.min(start,end,distToSeg(p.x,p.y,rearX,rearY,targetRearX,targetRearY),
    distToSeg(p.x,p.y,frontX,frontY,targetFrontX,targetFrontY))
   if(swept<13&&!(end>start&&swept>=start-.1))return false
  }
  // 车尾退回上一段时，下一次前进仍须先到转角，不能斜切进下一条道路。
  const turn=v.path[0]
  const dx=turn[0]-v.x,dy=turn[1]-v.y
  if(dx*ux+dy*uy<=0||Math.abs(dx*uy-dy*ux)>.05){
   const node=roadNode(v.x,v.y)
   v.path.unshift(node&&Math.hypot(node.x-v.x,node.y-v.y)<.05?[node.x,node.y]:[v.x,v.y])
  }
  Object.assign(v,{x:nx,y:ny,dirX:ux,dirY:uy,lastEdge:[x,y,ux,uy],yieldUntil:w.t+6})
  wait(v,'倒车让行')
  for(const [point,vehicle] of reservations)if(vehicle===v&&Math.hypot(nx-point.x,ny-point.y)>32)reservations.delete(point)
  return true
 }
 function advanceVehicle(v,speed,priority=false){
  if(firstRoadNode!==roads[0]?.[0]){
   firstRoadNode=roads[0]?.[0];roadNodes.clear();reservations.clear()
   for(const node of roads.flat())roadNodes.set(node.x+','+node.y,node)
  }
  const next=v.path?.[0]
  if(!next)return false
  if(isEmergencyVehicle(v)){clearPedestriansFor(v);clearVehiclesFor(v)}
  const clearing=v.clearingUntil>w.t
  if(clearing)clearPedestriansFor(v)
  if(!clearing&&v.jamSince&&w.t-v.jamSince>=28&&escapeJunction(v))return true
  const [x,y]=next,dx=x-v.x,dy=y-v.y,d=Math.hypot(dx,dy)
  if(d<.05){v.x=x;v.y=y;v.path.shift();delete v.jamSince;return true}
  if(v.stop>w.t)return wait(v,'交通事故现场停车处置')
  if(!clearing&&v.yieldUntil>w.t)return wait(v,'让出转角空间')
  const ux=dx/d,uy=dy/d,yaw=Math.atan2(uy,ux),near=vehicles()
  const flooded=w.cityRhythm?.pondingUntil>w.t&&Math.hypot(v.x-B[11].x,v.y-B[11].y)<120
  let step=Math.min(d,flooded?speed*.65:speed)
  for(const [node,holder] of reservations){
   if(!holder.path?.length||Math.hypot(node.x-holder.x,node.y-holder.y)>73||w.t-(holder.waitSince??w.t)>16)reservations.delete(node)
  }
  const node=roadNodes.get(x+','+y),junction=node?.links.length>=3?node:null
  // 提前一个车身速度判断是否将进入路口，避免车速跨过 92px 判断线后停在路口中央。
  const boxDistance=72
  if(junction&&d-step<boxDistance){
   const holder=reservations.get(junction)
   const occupied=holder&&holder!==v
   // 只有已实际拿到该路口预约的车辆才在盒内继续驶离；不能仅凭距离把正在接近的车误判为已进入。
   const insideBox=holder===v
   const red=!priority&&!clearing&&!insideBox&&redLight(junction.x-ux*55,junction.y-uy*55,ux*55,uy*55,w.t)
   if(!insideBox&&!clearing&&(occupied||red)){
    step=Math.min(step,d-boxDistance)
    if(step<.05){
     if(occupied&&holder.waitReason==='等候前车或路口清空'&&d<=boxDistance+1&&backOff(v,near))return true
     return wait(v,occupied?'等候路口车辆驶离':'等待红绿灯')
    }
   }
  }
  const origin=vehiclePose(v,w.t,v.x,v.y,yaw)
  function available(length){
   const target=vehiclePose(v,w.t,v.x+ux*length,v.y+uy*length,yaw)
   const front=halfLength(v)-8
   const fromX=origin.x-ux*front,fromY=origin.y-uy*front,toX=target.x+ux*front,toY=target.y+uy*front
   for(const o of near){
    if(o===v || !reachable(o,w.t) || Math.hypot(o.x-v.x,o.y-v.y)>length+100)continue
    if(clearing&&!isEmergencyVehicle(o))continue
    // 若前方私家车/出租车在路上异常卡停 >= 10 分钟，自动将其引导驶入公共停车场/路边车位并转为步行，杜绝整条街死锁
    if(o.journey?.phase==='drive'&&o.wait&&w.t-(o.waitSince??w.t)>=10){
     const lot=(w.institutions||[]).find(i=>i.id==='parking_lot');
     delete o.journey;delete o.wait;delete o.waitReason;delete o.waitSince;delete o.lotteryTrip;
     o.parkedAt=lot?'parking_lot':(o.at??11);
     o.path=o.dest!=null&&B[o.dest]?walkRoute(o,B[o.dest]):null;
     o.action='已将车停入公共停车场，改为步行';
     continue
    }
    // 后车等待前方停靠/卡停车辆 >= 4 分钟后主动借道绕行，不再死堵
    if(w.t-(v.waitSince??w.t)>=4&&(vehicleParked(o,w.t)||(o.wait&&w.t-(o.waitSince??w.t)>=5)))continue
    const [[ax,ay],[bx,by]]=axis(o,w.t)
    const now=sweepGap(fromX,fromY,origin.x+ux*front,origin.y+uy*front,ax,ay,bx,by)
    const after=sweepGap(target.x-ux*front,target.y-uy*front,toX,toY,ax,ay,bx,by)
    const swept=sweepGap(fromX,fromY,toX,toY,ax,ay,bx,by)
    const sameLane=!vehicleParked(o,w.t)&&Math.cos(vehiclePose(o,w.t).yaw-yaw)>.86
    const clearance=sameLane?28:19
    // 同点复车可先由一辆驶离，否则彼此都没有可用的分离方向。
    if(swept<clearance && !(now<clearance && after>now+.05 && swept>=now-.1 &&
     (target.x-origin.x)*(origin.x-(ax+bx)/2)+(target.y-origin.y)*(origin.y-(ay+by)/2)>=-.05))return '等候前车或路口清空'
   }
   // 1) 行人前瞻主动避让：提前 115 单位看到来车，立刻小跑闪避到路侧人行道，减少车辆生硬卡停
   const rx=-uy, ry=ux
   if(!clearing){
    for(const p of P){
     if(p===v || p.id===v.officer || p.dead || p.emergency || p.inside!=null || ['ride','drive'].includes(p.journey?.phase) || aboard(p) || p.yieldedAt===w.t)continue
     if(v.job?.id===p.id && v.state==='赶往现场')continue
     const relX=p.x-origin.x, relY=p.y-origin.y
     const ahead=relX*ux+relY*uy
     if(ahead<8 || ahead>115)continue
     const lat=relX*rx+relY*ry
     if(Math.abs(lat)>=22)continue
     const side=lat<0?-1:lat>0?1:(p.id%2?1:-1)
     for(const sDir of [side,-side]){
      let dodged=false
      for(const distStep of [22,16,28]){
       const nx=p.x+rx*sDir*distStep, ny=p.y+ry*sDir*distStep
       if(Math.abs((nx-origin.x)*rx+(ny-origin.y)*ry)<=Math.abs(lat)+4)continue
       if(!clearFootpath([p.x,p.y],[nx,ny])||blocksWalk(p,nx,ny))continue
       p.x=nx;p.y=ny;p.yieldedAt=w.t;p.dodged=w.t;p.trafficYieldUntil=w.t+2
       p.velocity=Math.max(p.velocity||18,22)
       if(!p.bubble && (w.t+p.id)%23===0){p.bubble='来车了，快让一让！';p.until=w.t+5}
       dodged=true;break
      }
      if(dodged)break
     }
    }
   }
   // 2) 近身安全校验：若仍有行人挡道，当帧立即侧步让开；成功让出安全距离则车辆丝滑通行不再卡停
   let pedestrianBlocked=false
   for(const p of P){
    if(p===v || p.id===v.officer || p.dead || p.inside!=null || ['ride','drive'].includes(p.journey?.phase) || Math.hypot(p.x-v.x,p.y-v.y)>length+60 || aboard(p))continue
    if(v.job?.id===p.id && v.state==='赶往现场')continue
    const now=distToSeg(p.x,p.y,fromX,fromY,origin.x+ux*front,origin.y+uy*front)
    const after=distToSeg(p.x,p.y,target.x-ux*front,target.y-uy*front,toX,toY)
    const swept=distToSeg(p.x,p.y,fromX,fromY,toX,toY)
    if(swept<13 && !(now<13 && after>now+.05 && swept>=now-.1)){
     if(clearing)continue
     let clearedNow=false
     if(!p.emergency && p.yieldedAt!==w.t){
      const side=(p.x-origin.x)*(-uy)+(p.y-origin.y)*ux<0?-1:1
      for(const distStep of [18,24,14]){
       for(const [a,b] of [[0,side],[0,-side],[1,side],[-1,side],[1,-side],[-1,-side]]){
        const nx=p.x+(ux*a-uy*b)*distStep,ny=p.y+(uy*a+ux*b)*distStep
        const newDist=distToSeg(nx,ny,fromX,fromY,toX,toY)
        if(newDist<=swept||!clearFootpath([p.x,p.y],[nx,ny])||blocksWalk(p,nx,ny))continue
        p.x=nx;p.y=ny;p.yieldedAt=w.t;p.dodged=w.t;p.trafficYieldUntil=w.t+2
        p.velocity=Math.max(p.velocity||18,22)
        if(newDist>=13)clearedNow=true
        break
       }
       if(clearedNow)break
      }
     }
     if(!clearedNow)pedestrianBlocked=true
    }
   }
   return pedestrianBlocked?'礼让行人':''
  }
  let reason=available(step)
  if(reason){
   while(step>4 && reason){step=Math.max(4,step-4);reason=available(step)}
   if(reason){
    if(w.t-(v.jamSince??w.t)>=28&&escapeJunction(v))return true
    const urgent=isEmergencyVehicle(v)
    if(!urgent&&!clearing&&reroute(v))return wait(v,reason)
    if(!urgent&&!clearing&&smoothDetour(v)){
     log('交通',`↪️ ${v.plate||v.name||'车辆'} 遇阻，退回上一节点后改走绕行路线`,null,null,v.dest)
     return true
    }
    if(!urgent&&!clearing&&reason==='等候前车或路口清空'&&backOff(v,near))return true
    return wait(v,reason)
   }
  }
  if(!v.lastEdge||Math.abs(v.lastEdge[2]-ux)+Math.abs(v.lastEdge[3]-uy)>.02)v.lastEdge=[v.x,v.y,ux,uy]
  v.dirX=ux;v.dirY=uy;v.vertical=Math.abs(dx)<Math.abs(dy)
  v.wait=false;v.waitReason='';delete v.waitSince
  delete v.jamSince
  if(junction&&d-step<72&&!reservations.has(junction))reservations.set(junction,v)
  v.x+=step*ux;v.y+=step*uy
  if(step>=d-.001){v.x=x;v.y=y;v.path.shift()}
  return true
 }
 function drive(v,emergency=false){
  const hadPath=v.path.length>0
  advanceVehicle(v,emergency?52:(v.speed||34),emergency)
  if(hadPath&&!v.path.length){
   v.at=v.dest
   if(!emergency){
    v.parkUntil=w.t+15+Math.floor(Math.random()*24)
    bay(v,v.dest)
    v.alight={t:w.t,driver:v.driver,passengers:(v.passengers||[]).map(p=>typeof p==='string'?p:p.name)}
    v.passengers=[]
   }
  }
 }
 function accident(p,v,severity=Math.random()){
  if(p.dead||p.emergency||p.inside!=null||p.duty)return
  v.stop=w.t+10;v.wait=true;v.waitReason='交通事故现场停车处置'
  const causeLabel=p.jaywalking?'横穿马路遭遇严重车祸身亡':'因交通事故离世'
  const caller=P.find(q=>q!==p&&!q.duty&&!q.dead&&!q.emergency&&q.inside==null&&!q.journey&&q.age>=12&&Math.hypot(q.x-p.x,q.y-p.y)<110)
  log('交通',p.name+(p.usingPhone?' 低头看手机时':'')+' 被 '+v.plate+' 撞倒，'+(caller?.name||v.driver||'肇事司机')+' 报警并拨打 120',p,caller)
  const event=observe?.start('交通事故',p.name+'遭遇交通事故',p.at??11,p,[p])
  observe?.record(event,caller,'报警并拨打 120')
  w.cases.push({eventId:event?.id,kind:'交通事故',site:p.at??11,t:w.t,victim:p.id,x:p.x,y:p.y,plate:v.plate})
  p.path=null;p.ridingBike=false;p.usingPhone=false
  for(const k of ['chat','reply','plan','order','jaywalking','journey','activity','queueFor','commandTrip','travelMode'])delete p[k]
  if(severity<.14){die(p,causeLabel)}
  else{
   p.ill=severity<.38?'重伤':severity<.76?'骨折':'擦伤'
   p.emergency=true;p.action='倒地等待120 · '+p.ill;p.health=severity<.38?12:severity<.76?38:62
  }
  van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t,eventId:event?.id})
 }
 // 通用 120 急救派车接口：autoDispatch=false 时患者先原地倒地求助，必须由经过的路人发现并选择帮忙拨打 120 才会派车，否则超时可能离世！
 function call120(p,ill,healthDrop=32,autoDispatch=true){
  if(!p||p.dead||p.emergency)return false
  if(p.inside!=null&&B[p.inside]){
   const b=B[p.inside]
   p.x=b.road.x;p.y=b.road.y;p.at=p.inside;p.inside=null
  }
  p.path=null;delete p.duty;delete p.chat;delete p.chatWith;delete p.reply;delete p.plan;delete p.order;delete p.forced
  p.ill=ill
  p.health=Math.max(12,(p.health||75)-healthDrop)
  p.emergency=true
  const event=observe?.start('救助',p.name+'因'+ill+'倒地求助',p.at??1,null,[p])
  if(autoDispatch){
   delete p.awaitingHelp
   p.action='倒地等待120 · '+ill
   if(!van.queue.some(j=>j.id===p.id))van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t,eventId:event?.id})
  }else{
   p.awaitingHelp={since:w.t,deadline:w.t+90,ill,seenBy:[],eventId:event?.id}
   p.action='倒地求助（等待路人打120）· '+ill
  }
  return true
 }
 function dispatch120(p,caller=null){
  if(!p||p.dead||!p.emergency)return false
  const event=observe?.eventById.get(p.awaitingHelp?.eventId)
  delete p.awaitingHelp
  p.action='已拨打120等待救护车 · '+(p.ill||'急救')
  if(!van.queue.some(j=>j.id===p.id))van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t,eventId:event?.id})
  observe?.record(event,caller,'拨打 120')
  if(caller)log('急救',`📞 路人施救：${caller.name} 发现倒地的 ${p.name}，毫不犹豫拨打 120 呼叫救护车！`,caller,p,p.at??1)
  return true
 }
 function stepAmbulance(amb,label){
  if(amb.state==='待命'){
   if(!van.queue.length||[van,van2].some(o=>o!==amb&&o.state!=='待命'&&
    (Math.hypot(o.x-amb.x,o.y-amb.y)<70||o.job&&Math.hypot(o.job.x-van.queue[0].x,o.job.y-van.queue[0].y)<35)))return
   const job=van.queue.shift();amb.job=job
   amb.state='赶往现场'
   if(!send(amb,job.at,job)){amb.state='待命';delete amb.job;van.queue.push(job);return}
   log('急救',label+' 从急救站出发，闪灯赶往现场',P[job.id],null,1)
  }
  if(amb.state==='返院'){
   if(amb.path.length)drive(amb,true)
   else park(amb)
   return
  }
  let p=P[amb.job.id]
  const event=observe?.eventById.get(amb.job.eventId)
  if(amb.path.length){
   drive(amb,true)
   if(p.emergency&&amb.state==='送医中'){p.x=amb.x;p.y=amb.y}
   // 车在近处受阻时，急救员从车边步行接诊。
   const [x,y]=[amb.job.x,amb.job.y]
   const gap=Math.hypot(amb.x-x,amb.y-y)
   if(amb.state==='赶往现场'&&gap<=96&&clearFootpath([amb.x,amb.y],[x,y])&&
      (!amb.path.length||amb.path.length===1&&gap<=40||w.t-(amb.waitSince??w.t)>=4)){
    amb.path=[];amb.wait=false;amb.waitReason='';delete amb.waitSince
   }else return
  }
  if(amb.state==='赶往现场'){
   const pose=vehiclePose(amb,w.t)
   amb.state='现场救援';amb.until=w.t+8
   amb.care={x:pose.x,y:pose.y,start:w.t}
   if(p.emergency&&!p.dead)p.action='现场急救 · '+p.ill
   observe?.record(event,null,'急救到达现场')
   log('急救',label+' 到达现场，'+p.name+(p.dead?' 已离世':' 正接受急救'),p)
  }else if(amb.state==='现场救援'&&w.t>=amb.until){
   if(p.emergency&&!p.dead){
    p.action='乘救护车前往医院'
    if(p.ill==='重伤'&&Math.random()<.08)die(p,'因交通事故重伤离世')
   }
   if(send(amb,1)){
    amb.state='送医中'
    delete amb.care
    observe?.record(event,p,'上车送医')
    log('急救',label+' 接诊完毕，送 '+p.name+' 返回医院',p)
    if(p.emergency&&!p.dead){p.x=amb.x;p.y=amb.y}
   }
  }else if(amb.state==='送医中'){
   if(p.emergency&&!p.dead){
    p.inside=p.at=1;p.action='住院 · '+p.ill;p.due=w.t+(p.ill==='擦伤'?45:240);p.hold=p.due
    p.motion={kind:'exit',until:w.t+2}
    observe?.record(event,p,'送达医院')
    w.rescueStats??={count:0,minutes:0}
    w.rescueStats.count++;w.rescueStats.minutes+=Math.max(0,w.t-amb.job.t)
    log('急救',p.name+' 已由'+label+'送达医院，因'+p.ill+'住院治疗',p,null,1)
   }
   delete p.emergency;park(amb)
  }
 }
 function rescue(){
  stepAmbulance(van,'120一号救护车')
  if(van2.state!=='待命'||van.queue.length>0)stepAmbulance(van2,'120二号救护车')
 }
 function funeral(p){
  let delay=60+Math.floor(Math.random()*90)
  p.burial=w.t+delay+240
  let family=P.filter(x=>x!==p&&!x.dead&&x.age>=6&&!x.duty&&!x.emergency&&!(x.hold>w.t)&&!x.mourning)
  function closeness(x){return x.partner===p.id||x.parents.includes(p.id)||p.parents.includes(x.id)?200:x.home!=null&&x.home===p.home?80:(x.rel[p.id]?.like||0)+Math.random()*8}
  let ranked=family.map(x=>[x,closeness(x)]).sort((a,b)=>b[1]-a[1])
  for(let [x,score] of ranked.slice(0,6)){
   if(score>=60||Math.random()<.55)x.mourning={id:p.id,leave:w.t+delay+Math.floor(Math.random()*45)}
  }
  log('葬礼','亲友正在为 '+p.name+' 筹备葬礼。',p,null,10)
 }
 function mourn(p){
  let m=p.mourning,q=P[m.id]
  if(!q?.dead||!q.burial){delete p.mourning;return false}
  if(p.duty||p.emergency||p.hold>w.t||w.t<m.leave)return false
  if(!m.started){m.started=true;go(p,10,w.t,'参加葬礼 · ');return false}
  if(p.path)return false
  if(p.at!==10){delete p.mourning;return false}
  if(p.action!=='参加葬礼'){
   p.action='参加葬礼';log('葬礼',p.name+' 来到墓园送别 '+q.name,p,q,10)
  }
  return true
 }
 function tick(){
  for(let v of w.cars){
   const drv=v.driverId!=null?P[v.driverId]:null
   const drvUnavailable=!drv||drv.dead||drv.prison?.until>w.t||drv.ill||drv.emergency||drv.inside===1||
    ['睡觉','午睡'].includes(drv.action)||drv.journey?.phase==='drive'||drv.journey?.phase==='ride'||
    (drv.drivingTraffic&&drv.drivingTraffic!==v.plate)
   if(drvUnavailable){
    if(drv?.drivingTraffic===v.plate)delete drv.drivingTraffic
    if(v.stop>w.t)continue
    // 真实人车合一：驾驶员正在睡觉、生病住院、服刑或乘车时，车辆必须停靠等待，绝不允许“分身幽灵驾驶”！
    v.wait=true;v.waitReason=drv&&!drv.dead?(drv.ill||drv.inside===1?'驾驶员就医中':['睡觉','午睡'].includes(drv.action)?'驾驶员休息中':'驾驶员暂离'):'暂无驾驶员'
    v.state='停靠';v.parkUntil=Math.max(v.parkUntil||0,w.t+5)
    continue
   }
   if(v.stop>w.t||v.parkUntil>w.t){
    if(drv.drivingTraffic===v.plate)delete drv.drivingTraffic
    continue
   }
   v.state='行驶中';v.waitReason=''
  // 普通通勤车超过一小时仍未脱困时，允许改去更近的开放目的地并走真实道路绕行，绝不瞬移。
  if(v.wait&&!(v.clearingUntil>w.t)&&w.t-(v.waitSince??w.t)>60){
   if(escapeJunction(v))log('交通',`🧭 路口疏导：${v.plate} 已从拥堵节点改道驶离`,null,null,9)
   else if(smoothDetour(v,{allowDestinationChange:true,force:true}))
    log('交通',`🚦 交通疏导：${v.plate} 长时间拥堵，改走绕行路线前往${B[v.dest]?.name||'下一站'}`,null,null,9)
  }
   if(!v.path.length){
    if(drv.drivingTraffic===v.plate)delete drv.drivingTraffic
    let id=pick(B).id
    if(id===v.at||w.plots.some(l=>l.id===id&&!l.open))continue
    if(send(v,id)){
     drv.drivingTraffic=v.plate;drv.path=null;drv.inside=null
     drv.action=v.kindLabel==='厢式货车'?'驾驶货车 · 城内配送':'驾车 · '+(v.purpose||'城内出行')
    }else continue
   }
   const x=v.x,y=v.y
   drive(v)
   // 同步真实驾驶员本人位置到车内（人车合一，不再床上睡觉/街上分身）
   if(v.path.length){
    drv.drivingTraffic=v.plate;drv.x=v.x;drv.y=v.y;drv.at=v.at;drv.inside=null;drv.path=null
    drv.action=v.kindLabel==='厢式货车'?'驾驶货车 · 城内配送':'驾车 · '+(v.purpose||'城内出行')
   }else{
    delete drv.drivingTraffic;v.state='停靠'
   }
   if(v.wait||v.safe>w.t||x===v.x&&y===v.y)continue
   // 正常行人在人行道通行；但偶发急躁/赶时间横穿马路（靠近机动车道中心）时，若遇车极可能酿成车祸或身亡
   let near=P.find(p=>!p.dead&&(p.path||p.dodged===w.t)&&!p.journey&&!p.emergency&&!p.duty&&p.inside==null&&distToSeg(p.x,p.y,x,y,v.x,v.y)<11)
   if(near){
    const reckless=['冲动','粗心','急躁','冒险'].includes(near.trait)||near.ill||near.food<25
    const prob=(near.usingPhone?3:1)*(reckless?2.2:1)*(w.weather===5?.007:[2,3,4,7].includes(w.weather)?.005:.0018)
    if(Math.random()<prob){
     near.jaywalking=true
     accident(near,v);v.safe=w.t+240
    }
   }
  }
  rescue()
  for(let p of P)if(p.dead&&p.burial<=w.t){
   let count=P.filter(x=>x.mourning?.id===p.id&&x.at===10&&!x.path&&!x.dead).length
   delete p.burial;p.buried=w.t
   log('葬礼',p.name+' 已在静园安葬，'+count+' 位亲友到场。',p,null,10)
  }
 }
 return {tick,vehicles,blocksWalk,walkDetour,advanceVehicle,mourn,funeral,accident,call120,dispatch120,privateBan}
}
