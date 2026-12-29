import {buildings as B,doorPoint,parkingSlotsFor} from './public/world.mjs'
import {nearestRoadInfo} from './public/geography.mjs'

const parkingWorlds=new WeakMap()

// 居民车辆与目的地车位共用世界布局。yaw 字段沿用渲染器约定（Three.js rotation.y）。
export function releaseParking(p){
 delete p.parkingSpot;delete p.parkingSlot;delete p.parkedAt
}

export function publicParkingSlots(w){
 const lot=(w?.institutions||[]).find(i=>i.id==='parking_lot')
 if(!lot)return []
 const nr=nearestRoadInfo(lot.x,lot.y)
 const yaw=Number.isFinite(lot.yaw)?lot.yaw:Math.atan2(-(nr.pt[0]-lot.x),nr.pt[1]-lot.y)
 const c=Math.cos(yaw),s=Math.sin(yaw)
 const out=[]
 let idx=0
 for(const lz of [-24,24]){
  for(const lx of [-31.5,-10.5,10.5,31.5]){
   out.push({x:lot.x+lx*c-lz*s,z:lot.y+lx*s+lz*c,yaw:-yaw+(lz<0?0:Math.PI),slot:idx++})
  }
 }
 return out
}

export function assignParking(w,p,at,fallback=null){
 if(w&&p)parkingWorlds.set(p,w)
 const pickPublic=()=>{
  const pubSlots=publicParkingSlots(w)
  if(!pubSlots.length)return null
  const usedPub=new Set(w.people.filter(q=>q!==p&&!q.dead&&q.parkingSpot?.at==='parking_lot'&&q.parkingSpot.slot>=0).map(q=>q.parkingSpot.slot))
  const free=pubSlots.find(s=>!usedPub.has(s.slot))
  if(!free)return null
  p.parkedAt='parking_lot';p.parkingSlot=free.slot
  p.parkingSpot={at:'parking_lot',slot:free.slot,x:free.x,y:free.z,yaw:free.yaw,street:false}
  return p.parkingSpot
 }
 if(at==='parking_lot')return pickPublic()
 const b=B[at];if(!b)return null
 const used=new Set(w.people.filter(q=>q!==p&&!q.dead&&q.parkingSpot?.at===at&&q.parkingSpot.slot>=0).map(q=>q.parkingSpot.slot))
 const slot=parkingSlotsFor(b).find(s=>!used.has(s.slot))
 if(slot){
  p.parkedAt=at;p.parkingSlot=slot.slot;p.parkingSpot={at,slot:slot.slot,x:slot.x,y:slot.z,yaw:slot.yaw,street:false}
  return p.parkingSpot
 }
 // 目的地自带车位满员且邻近公共停车场时，优先引导进公共停车场规范停放
 const lot=(w?.institutions||[]).find(i=>i.id==='parking_lot')
 if(lot&&Math.hypot(lot.x-b.x,lot.y-b.y)<650){
  const pub=pickPublic()
  if(pub)return pub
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
