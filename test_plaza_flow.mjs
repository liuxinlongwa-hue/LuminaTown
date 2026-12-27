import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'
import {buildings as B,walkable} from './public/world.mjs'

let seed=20261227
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const w=create(),sim=engine(w,()=>{}),plaza=B[11],group=w.people.slice(0,32)
w.cars=[]
for(let i=0;i<group.length;i++){
 const p=group[i],a=i*Math.PI*2/group.length,x=plaza.road.x+Math.cos(a)*24,y=plaza.road.y+Math.sin(a)*24
 if(['car','ev','moto'].includes(p.mobility))p.mobility=null;delete p.parkingSpot;delete p.parkedAt
 assert.ok(walkable(x,y))
 Object.assign(p,{x,y,at:11,inside:null,dest:11,path:[[x,y]],action:'受命前往 · 广场',due:w.t+999,food:100,energy:100,health:100,emergency:false,job:'待业',commandTrip:true})
 delete p.duty;delete p.plan;delete p.activity;delete p.meeting;delete p.journey
}
for(let i=0;i<45;i++)sim.step()
const outdoors=group.filter(p=>p.at===11&&p.inside==null),moving=outdoors.filter(p=>p.path)
const maxWithin30=Math.max(...outdoors.map(p=>outdoors.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<30).length))
assert.ok(outdoors.length>=24,'大部分同时到访者应留在广场活动区')
assert.ok(maxWithin30<=6,`广场访客应分散站立，30px 内最多 6 人，实测 ${maxWithin30}`)
const next=plaza.road.links[0],car={x:plaza.road.x,y:plaza.road.y,path:[[next.x,next.y]],kindLabel:'私家轿车',speed:34}
w.cars.push(car)
assert.ok(sim.road.advanceVehicle(car,80,true),'广场访客分散后车辆应能通过路口')
assert.ok(car.x!==plaza.road.x||car.y!==plaza.road.y,'车辆应继续前进')
console.log(`通过 · 32 人同时到访广场，30px 局部最多 ${maxWithin30} 人，${moving.length} 人继续步行，车辆通过路口`)
