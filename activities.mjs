import {prepare,land,sell} from './public/fishing.mjs'
import {buildings as B,graves,gravePoint,localPoint,clearFootpath,walkRoute} from './public/world.mjs'
import {lakePier,onLakePier} from './public/geography.mjs'

// 喷泉扩大 3 倍后半径 33，活动点位外推到喷泉外圈（仍然都在公园 65 半径草坪内）
const spots={fish:[[748,327],[757,352]],swing:[[-46,-18]],jump:[[-44,22],[50,18],[-52,-22]],kick:[[-22,46],[22,46]],sit:[[42,-30]],stretch:[[-50,-8],[14,-42]]}
const names={fish:'湖边钓鱼',swing:'荡秋千',jump:'蹦跳玩耍',kick:'练习踢球',sit:'坐在长椅上',stretch:'伸展身体',visit:'扫墓',sell:'出售鲜鱼'}
export function outings(w,log,go){
 const P=w.people
 const slotFree=(p,type,i)=>!P.some(q=>q!==p&&q.activity?.type===type&&q.activity.slot===i)
 const findSlot=(p,type)=>spots[type].findIndex((_,i)=>slotFree(p,type,i))
 const waiting=type=>P.filter(q=>q.activity?.type===type&&q.activity.phase==='waiting').sort((a,b)=>a.activity.since-b.activity.since||a.id-b.id)
 function start(p,type,target){
  if(!Object.hasOwn(names,type)||p.age<6||p.dead||p.emergency||p.duty||p.mourning||type==='fish'&&(p.age<12||w.weather===3)||type==='sell'&&!p.bag.鲜鱼)return false
  // 同一活动正在走/玩/排队时重复点按钮不重置，也不再次买饵。
  if(p.activity?.type===type&&(type!=='visit'||p.activity.target===target))return true
  const id=type==='visit'?10:type==='sell'?3:7
  if(id===10&&!graves(P).some(q=>q.id===target))return false
  delete p.activity;delete p.order;delete p.forced;delete p.idea;delete p.meeting
  p.hold=0
  p.plan={id,type,target,action:names[type]}
  if(!p.path&&p.at===id&&(id!==3||p.inside===3))return arrive(p,p.plan)
  return go(p,id,w.t)!==false
 }
 function arrive(p,o){
  delete p.plan
  const {type,target}=o,b=B[o.id]
  p.due=w.t+6
  if(type==='sell'){
   const n=sell(w,p,log)
   p.action=n?'卖出鲜鱼 '+n+' 条':'餐厅暂时无法收购';return true
  }
  let x,y,zone=0,slot,approach
  if(type==='visit'){
   const idx=graves(P).findIndex(q=>q.id===target)
   if(idx<0){p.action='找不到墓位';return true}
   const g=gravePoint(idx)
   zone=Math.floor(idx/8);x=g.visitX;y=g.visitY
   if(Math.hypot(x-p.x,y-p.y)>9)approach=[localPoint(b,0,102),g.aisle,[x,y]]
  }else{
   slot=findSlot(p,type)
   if(slot<0){
    p.activity={type,target,zone,slot:-1,phase:'waiting',start:w.t,since:w.t}
    p.action='排队等'+names[type]
    return true
   }
   if(type==='fish'&&!prepare(w,p,log)){p.action='暂时无法垂钓';return true}
   if(type==='fish'){x=lakePier.spots[slot][0];y=lakePier.spots[slot][1]}
   else{x=b.x+spots[type][slot][0];y=b.y+spots[type][slot][1]}
  }
  p.activity={type,target,zone,slot,x,y,approach,start:w.t,phase:'walk',since:w.t}
  p.action='走向'+(type==='visit'?P[target].name+'的墓碑':names[type])
  return true
 }
 function tick(p){
  const a=p.activity
  if(!a)return false
  const {type,x,y,target}=a
  if(p.path||p.inside!=null||p.emergency||p.duty||p.mourning||p.food<12||p.health<30||type==='fish'&&w.weather===3||type==='visit'&&!P[target]?.dead){
   delete p.activity
   if(!p.path&&!p.emergency&&!p.duty){p.action='结束活动';p.due=w.t+1}
   return false
  }
  if(a.phase==='waiting'){
   const slot=findSlot(p,type), first=waiting(type)[0]
   if(slot>=0&&first===p){
    if(type==='fish'&&!prepare(w,p,log)){delete p.activity;p.action='暂时无法垂钓';p.due=w.t+2;return true}
    a.slot=slot;a.x=type==='fish'?lakePier.spots[slot][0]:B[7].x+spots[type][slot][0];a.y=type==='fish'?lakePier.spots[slot][1]:B[7].y+spots[type][slot][1];a.phase='walk';a.start=a.since=w.t
    p.action='走向'+names[type]
    return true
   }
   if(w.t-a.start>(type==='fish'?40:24)){
    delete p.activity
    const alt=['stretch','jump','kick','swing','sit'].find(t=>t!==type&&findSlot(p,t)>=0)
    if(alt&&start(p,alt))return true
    p.action='等不到空位，换个地方';p.due=w.t+3
    return true
   }
   return true
  }
  function pose(phase,action){
   if(a.phase!==phase){a.phase=phase;a.since=w.t;p.action=action}
  }
  if(a.phase==='walk'){
   if(type==='fish'&&!a.approach){
    const [lx,ly]=lakePier.land
    const road=B.flatMap(b=>b.road?[b.road]:[]).sort((a,b)=>Math.hypot(a.x-lx,a.y-ly)-Math.hypot(b.x-lx,b.y-ly))
    const node=road.find(n=>clearFootpath([n.x,n.y],lakePier.land))
    const land=onLakePier(p.x,p.y)?[]:clearFootpath([p.x,p.y],lakePier.land)?[lakePier.land]:
     node?walkRoute(p,{id:'pier',x:lx,y:ly,gate:true,road:node}):[]
    a.approach=[...land,[x,y]]
   }
   const [u,v]=a.approach?.[0]||[x,y], d=Math.hypot(u-p.x,v-p.y),f=Math.min(1,9/(d||1))
   const next=[p.x+(u-p.x)*f,p.y+(v-p.y)*f]
   if(!clearFootpath([p.x,p.y],next)){
    delete p.activity;p.action='活动地点暂时无法到达';p.due=w.t+3;return true
   }
   ;[p.x,p.y]=next
   if(d>9)return true
   if(a.approach){a.approach.shift();if(a.approach.length)return true}
   a.start=w.t;log(type==='visit'?'葬礼':'日常',p.name+' · '+names[type]+(type==='visit'?' · '+P[target].name:''),p,null,p.at)
  }
  const t=w.t-a.start
  if(type==='visit'){
   const q=P[target]
   const idx=graves(P).findIndex(g=>g===q)
   if(idx<0){delete p.activity;p.due=w.t;return false}
   const g=gravePoint(idx)
   if(g.visitX!==x||g.visitY!==y||Math.floor(idx/8)!==a.zone)return arrive(p,a)
   if(t<4)pose('flower','向'+q.name+'献花')
   else if(t<12){
    if(a.phase==='flower')q.flowersUntil=w.t+2880
    const ritual=p.age>=75?'pray':['kneel','bow','pray'][p.id%3]
    pose(ritual,({kneel:'跪拜',bow:'鞠躬',pray:'合十祈祷'})[ritual]+' · '+q.name)
   }else if(t<20)pose(p.mood<50?'cry':'idle','静静怀念'+q.name)
   else log('家庭',p.name+' 看望了已故的 '+q.name,p,q,10)
   if(t<20)return true
  }else if(type==='fish'){
   if(t<3)pose('cast','挂饵抛竿')
   else if(t<25)pose('wait','等待鱼儿咬钩')
   else if(t<28)pose('reel','提竿收线')
   else if(t<34){
    if(!Object.hasOwn(a,'catch'))a.catch=land(w,p,log)||''
    pose(a.catch?'catch':'idle',a.catch?'钓到了'+a.catch:'这次空竿了')
   }
   if(t<34)return true
  }else{
   pose(type,names[type])
   // 两个 6–17 岁孩子在公园做同一项玩耍时结为玩伴；一件活动只配一次对。
   if(p.age>=6&&p.age<18&&(type==='jump'||type==='kick')&&a.playmate==null){
    const mate=P.find(q=>q!==p&&!q.dead&&q.age>=6&&q.age<18&&!q.path&&q.activity?.type===type&&q.activity.phase===type&&q.activity.playmate==null)
    if(mate){
     a.playmate=mate.id;mate.activity.playmate=p.id
     p.action='和'+mate.name+'一起'+names[type];mate.action='和'+p.name+'一起'+names[type]
     p.mood=Math.min(100,p.mood+2);mate.mood=Math.min(100,mate.mood+2)
     const r1=p.rel[mate.id]??={like:0,trust:0,love:0,talks:0},r2=mate.rel[p.id]??={like:0,trust:0,love:0,talks:0}
     r1.like=Math.min(100,r1.like+2);r2.like=Math.min(100,r2.like+2);r1.trust=Math.min(100,r1.trust+1);r2.trust=Math.min(100,r2.trust+1)
     log('日常',p.name+' 和 '+mate.name+' 一起'+names[type],p,mate,7)
    }
   }
   if(t<22)return true
  }
  p.energy=Math.max(0,p.energy-(['jump','kick'].includes(type)?6:1))
  p.mood=Math.min(100,p.mood+4);p.action='休息片刻';p.due=w.t+5
  delete p.activity
  return true
 }
 return {start,arrive,tick}
}
