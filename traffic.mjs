import {buildings as B,roads,route,sceneRoute,redLight,privateTrafficBan as privateBan,clearFootpath,doorPoint} from './public/world.mjs'
import {distToSeg,nearestRoadInfo,vehicleParked,vehiclePose} from './public/geography.mjs'
const pick=a=>a[Math.floor(Math.random()*a.length)]
function parked(at){return {at,x:B[at].road.x,y:B[at].road.y,path:[]}}
export function traffic(w,log,die,go,observe){
 const P=w.people
 w.cars??=[0,4,8,44,45,52,49].map((id,i)=>({...parked(id),color:i%4,speed:32+(i%5)*2,plate:'拾A·'+(1024+i*137)}))
 w.cars.forEach((c,i)=>{if(c&&!c.plate)c.plate='拾A·'+(1024+i*137);if(c&&!c.kindLabel)c.kindLabel=i<2?'厢式货车':'私家轿车';if(c&&(c.speed||0)<28)c.speed=32+(i%5)*2})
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
  v.parkingSide=(dx-v.x)*(-Math.sin(angle))+(dy-v.y)*Math.cos(angle)<0?1:-1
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
   // 车流使用独立司机，不能把仍在家或步行的居民随机标成乘员。
   v.driver=v.kindLabel==='厢式货车'?'配送司机':'过境驾驶员';v.driverId=null;v.passengers=[]
   v.purpose=v.kindLabel==='厢式货车'?'采购配送':pick(['通勤上班','探亲访友','办事出行'])
   if(v.purpose==='探亲访友')v.passengers=[{name:'随行访客',reason:'探亲访友'}]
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
 function walkObstacle(p, x, y){
  for(const v of vehicles()){
   if(v===p || !reachable(v,w.t) || Math.hypot(v.x-p.x,v.y-p.y)>100)continue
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
 function wait(v,reason) {
  v.wait=true;v.waitReason=reason;v.waitSince??=w.t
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
  const [x,y]=next,dx=x-v.x,dy=y-v.y,d=Math.hypot(dx,dy)
  if(d<.05){v.x=x;v.y=y;v.path.shift();return true}
  if(v.stop>w.t)return wait(v,'交通事故现场停车处置')
  if(v.yieldUntil>w.t)return wait(v,'让出转角空间')
  const ux=dx/d,uy=dy/d,yaw=Math.atan2(uy,ux),near=vehicles()
  const flooded=w.cityRhythm?.pondingUntil>w.t&&Math.hypot(v.x-B[11].x,v.y-B[11].y)<120
  let step=Math.min(d,flooded?speed*.65:speed)
  for(const [node,holder] of reservations){
   if(!holder.path?.length||Math.hypot(node.x-holder.x,node.y-holder.y)>73||w.t-(holder.waitSince??w.t)>16)reservations.delete(node)
  }
  const node=roadNodes.get(x+','+y),junction=node?.links.length>=3?node:null
  if(junction&&d<=92){
   const holder=reservations.get(junction)
   const occupied=holder&&holder!==v
   const red=!priority&&redLight(junction.x-ux*55,junction.y-uy*55,ux*55,uy*55,w.t)
   if(occupied||red&&d>30){
    step=Math.min(step,d-72)
    if(step<.05){
     if(occupied&&holder.waitReason==='等候前车或路口清空'&&d<72&&backOff(v,near))return true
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
   let pedestrianBlocked=false
   for(const p of P){
    if(p===v || p.id===v.officer || p.dead || p.inside!=null || ['ride','drive'].includes(p.journey?.phase) || Math.hypot(p.x-v.x,p.y-v.y)>length+60 || aboard(p))continue
    if(v.job?.id===p.id && v.state==='赶往现场')continue
    const now=distToSeg(p.x,p.y,fromX,fromY,origin.x+ux*front,origin.y+uy*front)
    const after=distToSeg(p.x,p.y,target.x-ux*front,target.y-uy*front,toX,toY)
    const swept=distToSeg(p.x,p.y,fromX,fromY,toX,toY)
    if(swept<13 && !(now<13 && after>now+.05 && swept>=now-.1)){
     if(!p.emergency && w.t-(v.waitSince??w.t)>1 && p.yieldedAt!==w.t){
      const side=(p.x-origin.x)*(-uy)+(p.y-origin.y)*ux<0?-1:1
      for(const [a,b] of [[0,side],[0,-side],[1,side],[-1,side],[1,-side],[-1,-side],[1,0],[-1,0]]){
       const nx=p.x+(ux*a-uy*b)*12,ny=p.y+(uy*a+ux*b)*12
       if(distToSeg(nx,ny,fromX,fromY,toX,toY)<=swept||!clearFootpath([p.x,p.y],[nx,ny])||blocksWalk(p,nx,ny))continue
       p.x=nx;p.y=ny;p.yieldedAt=w.t;p.trafficYieldUntil=w.t+4
       break
      }
     }
     pedestrianBlocked=true
    }
   }
   return pedestrianBlocked?'礼让行人':''
  }
  let reason=available(step)
  if(reason){
   while(step>4 && reason){step=Math.max(4,step-4);reason=available(step)}
   if(reason){
    if(reroute(v))return wait(v,reason)
    if(reason==='等候前车或路口清空'&&backOff(v,near))return true
    return wait(v,reason)
   }
  }
  if(!v.lastEdge||Math.abs(v.lastEdge[2]-ux)+Math.abs(v.lastEdge[3]-uy)>.02)v.lastEdge=[v.x,v.y,ux,uy]
  v.dirX=ux;v.dirY=uy;v.vertical=Math.abs(dx)<Math.abs(dy)
  v.wait=false;v.waitReason='';delete v.waitSince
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
  if(severity<.22){die(p,causeLabel)}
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
   if(v.stop>w.t||v.parkUntil>w.t)continue
   if(!v.path.length){
    let id=pick(B).id
    if(id===v.at||w.plots.some(l=>l.id===id&&!l.open))continue
    send(v,id)
   }
   const x=v.x,y=v.y
   drive(v)
   if(v.wait||v.safe>w.t||x===v.x&&y===v.y)continue
   // 正常行人在人行道通行；但偶发急躁/赶时间横穿马路（靠近机动车道中心）时，若遇车极可能酿成车祸或身亡
   let near=P.find(p=>!p.dead&&(p.path||p.dodged===w.t)&&!p.journey&&!p.emergency&&!p.duty&&p.inside==null&&distToSeg(p.x,p.y,x,y,v.x,v.y)<11)
   if(near){
    const reckless=['冲动','粗心','急躁','冒险'].includes(near.trait)||near.ill||near.food<25
    const prob=(near.usingPhone?3:1)*(reckless?2.2:1)*(w.weather===5?.018:[2,3,4,7].includes(w.weather)?.012:.0045)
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
