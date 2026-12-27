// 只构造内存路网和 Three.js 场景，不启动游戏或读取存档。
import assert from 'node:assert/strict'
import {Scene,MeshBasicMaterial,Vector3,Triangle} from './public/vendor/three/three.module.js'
import {buildings,roads,route,walkRoute,doorPoint} from './public/world.mjs'
import {createSkyIsland} from './public/sky_island.mjs'
import {islands,islandAt,mainIsland} from './public/geography.mjs'
import {assignParking} from './parking_state.mjs'

assert.equal(islands.length,4)
for(const district of islands){
  assert.equal(islandAt(district.x,district.y,8),mainIsland)
  assert.ok(district.slots.length)
}
const scene=new Scene()
createSkyIsland(scene,new MeshBasicMaterial())
assert.equal(scene.getObjectsByProperty('name','grass').length,1)
assert.ok(scene.getObjectsByProperty('name','cliff').length)
let tops=0,walls=0
scene.updateMatrixWorld()
const grass=new Set(),cliffs=new Set()
scene.traverse(mesh=>{
  if(!['grass','cliff'].includes(mesh.name))return
  const {index,attributes:{position}}=mesh.geometry
  const vertex=i=>new Vector3().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
  // 崖檐可略宽于草皮，用整圈顶点的包围盒中心识别所属岛。
  mesh.geometry.computeBoundingBox()
  const origin=mesh.geometry.boundingBox.getCenter(new Vector3()).applyMatrix4(mesh.matrixWorld)
  const island=islandAt(origin.x,-origin.y,6)
  assert.ok(island,`${mesh.name} 未对应岛屿`)
  // 按实际三角面绕序验算，双面材质和手工法线都不能掩盖反面。
  for(let i=0;i<(index?.count??position.count);i+=3){
    const tri=new Triangle(vertex(i),vertex(i+1),vertex(i+2))
    const center=tri.getMidpoint(new Vector3()),normal=tri.getNormal(new Vector3())
    if(mesh.name==='grass'){
      assert.ok(normal.z>0.999,`${island.id} 草面朝向错误 #${i/3}`)
      assert.equal(islandAt(center.x,-center.y,6),island)
      grass.add(island);tops++
    }else{
      assert.ok(normal.x*(center.x-island.x)+normal.y*(center.y+island.y)>0,`${island.id} 崖面朝内 #${i/3}`)
      cliffs.add(island);walls++
    }
  }
})
assert.equal(grass.size,1)
assert.equal(cliffs.size,1)

for(const line of roads)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i]
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>0,`零长路段 ${a.x},${a.y} → ${b.x},${b.y}`)
  assert.ok(a.links.includes(b)&&b.links.includes(a))
}
const start=buildings[0].road
for(const b of buildings){
  const island=islandAt(b.x,b.y)
  assert.ok(island,`${b.name} 悬空`)
  assert.equal(islandAt(...doorPoint(b)),island,`${b.name} 门口越界`)
  const path=route(start,b)
  assert.deepEqual(path.at(-1),doorPoint(b),`${b.name} 不可达`)
  assert.deepEqual(path.at(-2),[b.road.x,b.road.y])
  let node=start
  for(const [x,y] of path.slice(0,-1)){
    if(node.x===x&&node.y===y)continue
    node=node.links.find(n=>n.x===x&&n.y===y)
    assert.ok(node,`${b.name} 路径跳过路网 ${x},${y}`)
  }
}
// 使用未注册的孤立节点，防止寻路失败时直接拼接终点。
const isolated={...buildings[0],id:-1,road:{x:12345,y:67890,links:[]}}
assert.deepEqual(route(isolated.road,buildings[0]),[])
assert.deepEqual(route(start,isolated),[])
assert.deepEqual(walkRoute(start,isolated),[])
console.log(`空间检查通过，顶面 ${tops}，崖面 ${walls}，${grass.size} 座岛，${roads.length} 条道路，${buildings.length} 个地点`)

import {create,engine} from './sim.mjs'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {footprintOfRouteStop,footprintOfDistrict,boxHitsRoad,boxOverlapsBox,boxHitsRiver,routePoint} from './world_engine.mjs'

function validate(w){
 const boxes=[]
 function check(name,box){
  const island=islandAt(box.x1,box.y1)
  assert.ok(island,name+' 越界')
  for(const x of [box.x1,box.x2])for(const y of [box.y1,box.y2])assert.equal(islandAt(x,y),island,name+' 角点悬空')
  assert.ok(!boxHitsRoad(box,roads,20),name+' 压路')
  assert.ok(!boxHitsRiver(box),name+' 压水')
  for(const [other,b] of boxes)assert.ok(!boxOverlapsBox(box,b),name+' 重叠 '+other)
  boxes.push([name,box])
 }
 for(const b of buildings){
  // 建筑形体和朝向由 test_layout.mjs 采样，这里的规划预留框大于实际建筑。
  assert.equal(islandAt(b.x,b.y),mainIsland,b.name+' 越界')
  assert.ok(route(buildings[0].road,b).length,b.name+' 不可达')
 }
 for(const b of w.institutions)assert.equal(islandAt(b.x,b.y),mainIsland,b.name+' 越界')
 for(const r of w.routes)for(const s of r.stops)check(s.name,footprintOfRouteStop(r.kind,s))
 for(const d of w.districts)if(!d.developed)check(d.name,footprintOfDistrict(d))
 assert.ok(roads.some(r=>r.bridge))
 for(const r of roads)if(r.bridge)for(const n of r)assert.ok(n.links.length>=2)
}
let w=create(),g=engine(w,()=>{})
validate(w)
const treasury=w.shops[53],owner=w.people.find(p=>p.age>=20)
while(w.plots.length<24)assert.ok(g.city.build(owner,0,true))
treasury.cash=1550
w.t=180;g.we.tick()
assert.equal(treasury.cash,1550)
assert.equal(w.plots.length,24)
assert.deepEqual(w.skyIslands,[])
validate(w)
const dir=mkdtempSync(join(tmpdir(),'town-'))
try{
 const file=join(dir,'world.sqlite')
 let db=new DatabaseSync(file)
 db.exec('CREATE TABLE world(id INTEGER PRIMARY KEY,data TEXT)')
 db.prepare('INSERT INTO world VALUES(1,?)').run(JSON.stringify(w));db.close()
 create()
 db=new DatabaseSync(file)
 const restored=JSON.parse(db.prepare('SELECT data FROM world WHERE id=1').get().data)
 db.close()
 engine(restored,()=>{}).we.tick()
 assert.deepEqual(restored.skyIslands,w.skyIslands)
 assert.deepEqual(restored.plots.map(l=>l.slot),w.plots.map(l=>l.slot))
 assert.equal(restored.shops[53].cash,1550)
 validate(restored)
}finally{rmSync(dir,{recursive:true})}
console.log('同岛扩建、财政、完整占地与临时 SQLite 关闭重开通过',buildings.length)

// 让四位居民同时走完整条路线，逐帧核对上车、扣款、位置、下车与抵达。
let seed=730
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
w=create()
const events=[]
g=engine(w,e=>events.push(e))
w.cars.length=0
const trips=[['hsr',2,6],['air',0,33],['metro',2,0],['drive',33,2]]
const boarded=new Set(),arrived=new Set()
for(const [id,[to,at,v]] of trips.entries()){
 const b=buildings[at],p=w.people[id]
 for(const inst of w.institutions)inst.staffIds=inst.staffIds.filter(i=>i!==id)
 Object.assign(p,{age:30,job:'待业',site:11,instId:null,moral:95,badSeed:false,trait:'热心',
  at,inside:at,x:b.x,y:b.y,cash:500,pace:22,food:100,energy:100})
 if(to==='drive'){p.mobility='car';assignParking(w,p,at,{x:p.x,y:p.y,angle:0})}
 g.control({op:'go',id,v,to})
}
for(let tick=0;tick<600&&arrived.size<4;tick++){
 g.step()
 for(const [id,[mode,,v]] of trips.entries()){
  if(arrived.has(id))continue
  const p=w.people[id],j=p.journey
  if(j?.phase==='drive')boarded.add(id)
  if(j?.phase==='ride'){
   boarded.add(id)
   const pt=routePoint(w.routes.find(r=>r.kind===mode))
   assert.equal(p.x,pt.x);assert.equal(p.y,pt.y)
   const manifests=['hsr','flight','metro'].filter(k=>w.transit[k].passengers.includes(p.name))
   assert.deepEqual(manifests,[mode==='air'?'flight':mode])
  }
  if(!p.path&&p.at===v)arrived.add(id)
 }
}
assert.equal(boarded.size,4)
assert.equal(arrived.size,4)
for(let id=0;id<3;id++)assert.equal(events.filter(e=>e.msg.startsWith(w.people[id].name+' 登乘')).length,1)
const founder=w.people.find(p=>p.age>=18&&!p.dead&&!p.instId&&p.site===11)
founder.job='待业'
founder.cash=900
w.policies=[{id:'night-eco',active:true,since:w.t}]
const choice=g.city.chooseSite(founder,null,'ktv')
assert.equal(choice.policy,1.25)
w.policies[0].active=false
assert.equal(g.city.chooseSite(founder,null,'ktv').policy,1)
assert.equal(g.runTool(founder,{tool:'open_shop',industryKey:'ktv'}),true)
assert.ok(w.plots.some(l=>l.owner===founder.id&&l.industryKey==='ktv'))
validate(w)
console.log('四种市内行程、乘客位置、单次扣票、政策和开店通过')
