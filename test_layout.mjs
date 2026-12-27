// 全量建筑可达 / 零压路 / 零压水 / 零出界 / 零重叠 验证（纯内存，不读取任何存档）
import assert from 'node:assert/strict'
import {buildings,outdoors,baseCount,townMap,freeLots,sceneRoute,route,doorPoint,walkRoute} from './public/world.mjs'
import {islandAt,isInWater,nearestRoadInfo,CURVED_ROADS,islands} from './public/geography.mjs'
import {createRoadNetwork,bridgeElevationAt,WATER_Y,streetFurnitureSites,createVegetation} from './public/three_landscape.mjs'
import {resolveArch} from './public/building_engine.mjs'
import {Box3,Matrix4,Raycaster,Vector3} from './public/vendor/three/three.module.js'

// 与 building_engine 对外契约一致的占地估计（建筑实际占地均小于该占位包络）
const DIM={house:[79,75],apartment:[74,71],hotel:[119,74],bar:[86,71],cafe:[75,70],shop:[87,72],
 hospital:[121,75],police:[91,71],school:[117,74],civic:[115,74],dealer:[110,72],gym:[95,72],
 factory:[104,74],library:[91,72],bank:[92,72],clinic:[86,68],fire:[106,74],court:[106,72],
 prison:[106,74],military:[102,72],office:[96,70]}
const MARGIN_ROAD=30 // 最宽大道路缘外沿约 29.6
let n=0, outdoor=0, minRoadGap=Infinity, minShoreGap=Infinity
const boxes=[]
for(const b of buildings){
 if(!b)continue
 n++
 const arch=resolveArch({...b,arch:undefined})
 if(arch==='outdoor'||outdoors.includes(b.id)){outdoor++;continue}
 const [w,d]=DIM[arch]||DIM.house
 const c=Math.cos(b.yaw||0), s=Math.sin(b.yaw||0)
 const samples=[[0,0],[w/2,d/2],[w/2,-d/2],[-w/2,d/2],[-w/2,-d/2],[w/2,0],[-w/2,0],[0,d/2],[0,-d/2]]
 let nearRoad=Infinity
 for(const [lx,lz] of samples){
  const x=b.x+lx*c-lz*s, y=b.y+lx*s+lz*c
  const nr=nearestRoadInfo(x,y).dist
  nearRoad=Math.min(nearRoad,nr)
  assert.ok(islandAt(x,y,8),`${b.name} 占地出界 (${Math.round(x)},${Math.round(y)})`)
  assert.ok(!isInWater(x,y,0),`${b.name} 压水 (${Math.round(x)},${Math.round(y)})`)
 }
 assert.ok(nearRoad>=MARGIN_ROAD,`${b.name} 压路：占地距路心仅 ${nearRoad.toFixed(1)}`)
 minRoadGap=Math.min(minRoadGap,nearRoad)
 // 可达：任意起点中心都能走到真实门口，且路径有效
 const p=route({x:0,y:0},b)
 assert.ok(p.length>=2,`${b.name} 不可达`)
 assert.deepEqual(p.at(-1),doorPoint(b),`${b.name} 路径未到门口`)
 let len=0
 for(let i=1;i<p.length;i++){const dd=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);assert.ok(dd>0&&Number.isFinite(dd),`${b.name} 路径含零长/NaN`);len+=dd}
 assert.ok(len<9000,`${b.name} 路径异常过长`)
 const wr=walkRoute({x:b.road.x,y:b.road.y},b)
 assert.ok(wr.length>=2,`${b.name} 步行路径不可达`)
 // 建筑包围盒之间不重叠（圆半径近似）
 boxes.push({b,r:Math.hypot(w,d)/2})
}
for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
 const A=boxes[i],B=boxes[j]
 assert.ok(Math.hypot(A.b.x-B.b.x,A.b.y-B.b.y)>=A.r+B.r-30,`${A.b.name} 与 ${B.b.name} 占地过近`)
}
assert.equal(n,55,`应有 55 栋基础建筑，实际 ${n}`)
assert.equal(55-outdoor,boxes.length)
// 桥：每个桥样条点都位于岛内、桥中段抬升（不是离散阶梯）；水面段高于水面
for(const rd of CURVED_ROADS.filter(r=>r.kind==='bridge')){
 assert.ok(rd.pts.length>8,`${rd.id} 桥采样过稀`)
 for(const [x,y] of rd.pts) assert.ok(islandAt(x,y,10),`桥 ${rd.id} 越界`)
 assert.ok(rd.pts.some(([x,y])=>isInWater(x,y,0))||rd.id==='bridge_east',`桥 ${rd.id} 未跨水`)
}
assert.ok(CURVED_ROADS.some(r=>r.kind==='bridge'&&r.pts.some(([x,y])=>isInWater(x,y,0))),'至少一座拱桥跨湖')
console.log(`通过 · 全量建筑可达/零压路/零压水/零出界：建筑 ${n}（户外 ${outdoor}，实体 ${boxes.length}）· 最小路缘净距 ${minRoadGap.toFixed(1)}`)


// 临湖扩建地块曾挂到桥中央，双向行程都会斜切湖面。
townMap(freeLots([]).map((lot,i)=>({...lot,id:i+baseCount,name:'扩建',kind:0})))
const shore=buildings.find(b=>b.slot===146)
assert.ok(shore)
const checked=new Set()
function checkLegs([x,y],path,limit){
 assert.ok(path.length)
 for(const [u,v] of path){
  const key=[x,y,u,v,limit].join()
  if(!checked.has(key)){
   const n=Math.ceil(Math.hypot(u-x,v-y)/3)
   for(let i=1;i<=n;i++){
    const a=x+(u-x)*i/n,b=y+(v-y)*i/n
    if(isInWater(a,b))assert.ok(nearestRoadInfo(a,b).dist<=limit,'桥外穿水 '+key)
   }
   checked.add(key)
  }
  x=u;y=v
 }
}
for(const other of buildings){
 for(const [a,b] of [[shore,other],[other,shore]]){
  const [x,y]=doorPoint(a)
  checkLegs([x,y],walkRoute({x,y,id:b.id,at:a.id},b),27)
 }
}
for(const {pts} of CURVED_ROADS)for(let i=1;i<pts.length;i++){
 const x=(pts[i-1][0]+pts[i][0])/2,y=(pts[i-1][1]+pts[i][1])/2
 if(!isInWater(x,y))continue
 for(const id of [1,9]){
  const a=buildings[id].road,path=sceneRoute(a,x,y)
  checkLegs([a.x,a.y],path,.01)
  assert.ok(Math.hypot(path.at(-1)[0]-x,path.at(-1)[1]-y)<.01)
 }
}
console.log('通过 · 临湖扩建往返、警车与救护车桥面接驳')

const roadMesh=createRoadNetwork()
let wetSamples=0
for(const {pts} of CURVED_ROADS)for(let i=1;i<pts.length;i++){
 const [x,y]=pts[i-1],dx=pts[i][0]-x,dy=pts[i][1]-y,len=Math.hypot(dx,dy)
 for(let d=0;d<len;d+=2)for(const lateral of [-25,-7.5,0,7.5,25]){
  const a=x+(dx*d-dy*lateral)/len,b=y+(dy*d+dx*lateral)/len
  if(!isInWater(a,b))continue
  wetSamples++
  assert.ok(bridgeElevationAt(a,b)>=.55&&bridgeElevationAt(a,b)>WATER_Y,'桥面高程缺失 '+[a,b])
 }
}
assert.ok(wetSamples>0)
console.log('通过 · 双车道及步行带跨水高程采样',wetSamples)

const surfaces=roadMesh.children.filter(mesh=>/^road-(junction|asphalt|bridgeAsphalt|sidewalk|curb|bridgeWalk|bridgeCurb)$/.test(mesh.name))
const asphalt=surfaces.filter(mesh=>/^road-(junction|asphalt|bridgeAsphalt)$/.test(mesh.name))
const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
function hits(x,z,meshes){
 ray.ray.origin.set(x,100,z)
 return ray.intersectObjects(meshes,false).length
}
const {lampPts,sigPts}=streetFurnitureSites(roadMesh)
assert.ok(lampPts.length>0&&sigPts.length>0)
for(const [x,z] of [...lampPts,...sigPts.map(s=>[s.mountX,s.mountZ])])assert.equal(hits(x,z,asphalt),0)
const junctionCenters=new Set(CURVED_ROADS.flatMap(r=>[r.pts[0].join(),r.pts.at(-1).join()]))
for(const center of junctionCenters){
 const [x,z]=center.split(',').map(Number)
 for(let dx=-120;dx<120;dx+=10)for(let dz=-120;dz<120;dz+=10){
  assert.ok(hits(x+dx+.31,z+dz+.71,surfaces)<=1,'路口出现重叠的铺装面')
 }
}
const bounds = buildings.slice(0,55).map(b=>new Box3(new Vector3(b.x-60,0,b.y-45),new Vector3(b.x+60,100,b.y+45)))
const trees=createVegetation(0,bounds)
const matrix=new Matrix4()
for(const crown of trees.children.filter(m=>m.name.includes('crown')||m.name==='tree-lobes')){
 crown.geometry.computeBoundingBox()
 for(let i=0;i<crown.count;i++){
  crown.getMatrixAt(i,matrix)
  const box=crown.geometry.boundingBox.clone().applyMatrix4(matrix)
  // 圆形树冠的 AABB 四角会高估体积，只验实体几何顶点。
  const candidates=bounds.filter(b=>b.intersectsBox(box))
  for(const b of candidates){
   const positions=crown.geometry.attributes.position
   const point=new Vector3()
   for(let j=0;j<positions.count;j++){
    assert.ok(!b.containsPoint(point.fromBufferAttribute(positions,j).applyMatrix4(matrix)),'叶簇穿入建筑')
   }
  }
 }
}
console.log('通过 · 路灯与信号杆远离车道、路口铺装无叠面、树冠避开整栋建筑')
