import {ECONOMY} from './public/economy.mjs'
import assert from 'node:assert/strict'
import {create, engine} from './sim.mjs'
import {buildings, freeLots, route, walkRoute, doorPoint, townMap} from './public/world.mjs'
import {islandAt, islands, mainIsland, MAX_LAND_EXPANSIONS, slots} from './public/geography.mjs'
import {footprintOfBuilding, isClearBox, hitsWorldInfra} from './world_engine.mjs'

const world=create(), events=[], game=engine(world,e=>events.push(e))
const initialSlots=slots.length
const initialBuildings=buildings.map(b=>[b.x,b.y])
const initialEdge=mainIsland.poly.map(p=>[...p])
const treasury=world.shops[53],threshold=ECONOMY.expansionReserve+ECONOMY.landExpansion
treasury.cash=threshold-1
game.we.tick()
assert.equal(treasury.cash,threshold-1)
assert.deepEqual(world.skyIslands,[])
treasury.cash=threshold
game.we.tick()
assert.equal(treasury.cash,ECONOMY.expansionReserve)
assert.equal(world.skyIslands.length,1)
assert.ok(mainIsland.poly[0][0]>initialEdge[0][0])
assert.deepEqual(mainIsland.poly[17],initialEdge[17],'瀑布岸线不移动')
assert.deepEqual(buildings.map(b=>[b.x,b.y]),initialBuildings)
const newSlots=freeLots(world.plots).filter(s=>s.slot>=initialSlots)
assert.ok(newSlots.length>0)
assert.ok(islands[newSlots[0].island].slots.some(s=>s.slot===newSlots[0].slot))
const cell=newSlots.find(s=>isClearBox(footprintOfBuilding(s),{w:world, buildings,roads:[]})&&!hitsWorldInfra(footprintOfBuilding(s),world))
assert.ok(cell,'新区有可建设、不占基础设施的地块')
const id=buildings.length
world.plots.push({...cell,id,name:'新区测试住宅',kind:0,open:true,owner:0})
world.shops.push({cash:0,stock:{}})
townMap(world.plots,world.skyIslands)
assert.ok(islandAt(cell.x,cell.y,100))
const newRoute=route(buildings[0].road,buildings[id])
assert.deepEqual(newRoute.at(-1),doorPoint(buildings[id]))
assert.deepEqual(newRoute.at(-2),[buildings[id].road.x,buildings[id].road.y])
let roadNode=buildings[0].road
for(const [x,y] of newRoute.slice(0,-1)){
 if(roadNode.x===x&&roadNode.y===y)continue
 roadNode=roadNode.links.find(n=>n.x===x&&n.y===y)
 assert.ok(roadNode,'新区道路应与原路网连通')
}
assert.deepEqual(walkRoute(buildings[0].road,buildings[id]).at(-1),doorPoint(buildings[id]))
const saved=JSON.stringify(world)
create()
const restored=JSON.parse(saved)
engine(restored,()=>{})
assert.equal(buildings[id].x,cell.x)
assert.ok(route(buildings[0].road,buildings[id]).some(([x])=>x>=3800))
restored.shops[53].cash=(MAX_LAND_EXPANSIONS-1)*ECONOMY.landExpansion+ECONOMY.expansionReserve
const loaded=engine(restored,()=>{})
loaded.we.tick()
assert.equal(restored.skyIslands.length,1,'一天内不得连续耗尽财政')
for(let n=1;n<MAX_LAND_EXPANSIONS;n++){restored.t+=1440;loaded.we.tick()}
assert.equal(restored.skyIslands.length,MAX_LAND_EXPANSIONS)
const remaining=restored.shops[53].cash
loaded.we.tick()
assert.equal(restored.shops[53].cash,remaining,'无可用规划时不扣款')
assert.ok(events.some(e=>e.kind==='政务'&&e.msg.includes('45000')))
const bad=create(),badEngine=engine(bad,()=>{})
bad.shops[53].cash=threshold
bad.plots=Array.from({length:slots.length+2},(_,i)=>({id:i+55,slot:0,x:1,y:2,name:'旧地块'}))
Object.assign(bad.routes[0],{pos:0,stopIdx:0,dir:1,dwell:0,closed:false,speed:.1})
const original=JSON.stringify(bad.plots),oldEdge=JSON.stringify(mainIsland.poly),routeBefore=bad.routes[0].pos
badEngine.we.tick()
assert.equal(JSON.stringify(bad.plots),original,'失败不能改写任何既有地块')
assert.equal(JSON.stringify(mainIsland.poly),oldEdge)
assert.deepEqual(bad.skyIslands,[])
assert.equal(bad.shops[53].cash,threshold)
assert.notEqual(bad.routes[0].pos,routeBefore,'规划失败后交通仍继续')
console.log('通过 · 资金阈值、固定扣款、连续扩建、可建设路网、旧楼及重启恢复')
