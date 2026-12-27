import {buildings as B,doorPoint,parkingSlotsFor} from './public/world.mjs'
import {nearestRoadInfo} from './public/geography.mjs'

const parkingWorlds=new WeakMap()

// 居民车辆与目的地车位共用世界布局。yaw 字段沿用渲染器约定（Three.js rotation.y）。
export function releaseParking(p){
 delete p.parkingSpot;delete p.parkingSlot;delete p.parkedAt
}

export function assignParking(w,p,at,fallback=null){
 if(w&&p)parkingWorlds.set(p,w)
 const b=B[at];if(!b)return null
 const used=new Set(w.people.filter(q=>q!==p&&!q.dead&&q.parkingSpot?.at===at&&q.parkingSpot.slot>=0).map(q=>q.parkingSpot.slot))
 const slot=parkingSlotsFor(b).find(s=>!used.has(s.slot))
 if(slot){
  p.parkedAt=at;p.parkingSlot=slot.slot;p.parkingSpot={at,slot:slot.slot,x:slot.x,y:slot.z,yaw:slot.yaw,street:false}
  return p.parkingSpot
 }
 // 车位满了才停到路边临停带；不占用别人已经保存的固定车位。
 const x=Number(fallback?.x),y=Number(fallback?.y)
 if(!Number.isFinite(x)||!Number.isFinite(y))return null
 const info=nearestRoadInfo(x,y),angle=Number.isFinite(fallback?.angle)?fallback.angle:info.yaw
 const [dx,dy]=doorPoint(b)
 const side=(dx-info.pt[0])*(-Math.sin(angle))+(dy-info.pt[1])*Math.cos(angle)<0?1:-1
 const lane=side*42
 const baseX=info.pt[0]-Math.sin(angle)*lane,baseY=info.pt[1]+Math.cos(angle)*lane
 const parked=w.people.filter(q=>q!==p&&!q.dead&&q.parkingSpot?.street&&q.parkingSpot.at===at)
 const order=Array.from({length:24},(_,i)=>i===0?0:(i%2?Math.ceil(i/2):-Math.ceil(i/2)))
 const pickIndex=order.find(i=>{
  const px=baseX+Math.cos(angle)*i*22,py=baseY+Math.sin(angle)*i*22
  return parked.every(q=>Math.hypot(q.parkingSpot.x-px,q.parkingSpot.y-py)>12)
 })??0
 p.parkedAt=at;p.parkingSlot=-10000+pickIndex
 p.parkingSpot={at,slot:p.parkingSlot,x:baseX+Math.cos(angle)*pickIndex*22,y:baseY+Math.sin(angle)*pickIndex*22,yaw:Math.PI/2-angle,street:true}
 return p.parkingSpot
}

export function restoreParking(p,at,fallback=null){
 const w=parkingWorlds.get(p)
 return w?assignParking(w,p,at,fallback):null
}

export function initResidentVehicles(w){
 if((w.residentVehiclesVersion||0)>=1)return
 for(const p of w.people){
  if(!p||p.dead)continue
  if(['car','ev','moto'].includes(p.mobility)&&!p.parkingSpot&&p.home!=null)assignParking(w,p,p.home)
 }
 for(const p of w.people){
  if(!p||p.dead||p.age<20||p.age>66||p.mobility||p.home==null)continue
  if(p.id%5!==2||w.people.some(q=>q!==p&&q.home===p.home&&['car','ev','moto'].includes(q.mobility)))continue
  p.mobility='car';p.vehicle={type:'car',color:p.id%7}
  if(!assignParking(w,p,p.home)){delete p.mobility;delete p.vehicle}
 }
 w.residentVehiclesVersion=1
}
