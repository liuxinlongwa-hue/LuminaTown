import {ECONOMY,GOODS_PRICES} from './economy.mjs'
import {islands,islandAt,slots,CURVED_ROADS,SLOTS_PER_ZONE,distToSeg,isInWater,nearestRoadInfo,lakePier,onLakePier,setLandExpansion,isFootprintClear} from './geography.mjs'
export const weather=['晴天','多云','小雨','暴雨','下雪','大雾','干旱','雷阵雨','冰雹']
export const windDirs=['北','东北','东','东南','南','西南','西','西北']
export const seasons=['春','夏','秋','冬']
export const weekdays=['周一','周二','周三','周四','周五','周六','周日']
export function seasonOf(t){
 const d=((Math.floor(t/1440)%365)+365)%365
 const index=d<91?0:d<182?1:d<273?2:3
 return {index,name:seasons[index],dayOfYear:d}
}
export function weekdayOf(t){
 const d=((Math.floor(t/1440)%7)+7)%7
 return {index:d,name:weekdays[d],weekend:d>=5}
}
export const isWeekend=t=>weekdayOf(t).weekend
// 昼夜温差曲线：凌晨 4:00 最低（-4℃），午后 14:00 最高（+4℃）
export function diurnalTemp(base,t){
 const m=((t%1440)+1440)%1440
 const wave=Math.sin(((m-480)/1440)*Math.PI*2)
 return Math.round(base+wave*4.5)
}
export function seasonWeather(t,rand=Math.random){
 const s=seasonOf(t).index,r=rand()
 if(s===0)return {temp:Math.round(13+rand()*10),weather:r<.48?0:r<.72?1:r<.9?2:r<.97?7:8}
 if(s===1)return {temp:Math.round(25+rand()*10),weather:r<.45?0:r<.62?1:r<.76?2:r<.85?3:r<.93?7:r<.97?8:6}
 if(s===2)return {temp:Math.round(10+rand()*11),weather:r<.46?0:r<.68?1:r<.84?5:r<.95?2:7}
 return {temp:Math.round(-4+rand()*11),weather:r<.36?0:r<.62?1:r<.84?4:r<.94?5:8}
}
export const sites=['超市','医院','学校','餐厅','南田农场','北坡农场','工坊','公园','银行','警局','墓园','广场']
export const jobs='超市老板:1 超市员工:4 农场主:2 农场工人:6 餐厅老板:1 厨师:4 医生:3 教师:2 警察:2 银行职员:2 工坊老板:1 工匠:5 维修工:3 学生:5 退休居民:3 酒吧老板:1 调酒师:1 待业:4'.split(' ').flatMap(s=>Array(+s.split(':')[1]).fill(s.split(':')[0]))
export const roles=['超市','农场','餐厅','厨','医','教师','警','银行','工坊','工匠','学生','酒吧','调酒']
export const work=[0,4,3,3,1,2,9,8,6,6,2,42,42]
export const items={...GOODS_PRICES}
export function stamp(t){return '第'+(1+Math.floor(t/1440))+'天 '+[Math.floor(t/60)%24,t%60].map(x=>String(x).padStart(2,'0')).join(':')}
export const buildings=[],roads=[],outdoors=[4,5,7,10,11,43,48]
const nodes=new Map()
const bridgeEdges=new Set()
const edgeKey=(a,b)=>`${a.x},${a.y}|${b.x},${b.y}`
function street(points,bridge=false){
 const line=points.map(([x,y])=>{
  const key=x+','+y
  if(!nodes.has(key))nodes.set(key,{x,y,links:[]})
  return nodes.get(key)
 })
 line.slice(1).forEach((n,i)=>{
  n.links.push(line[i]);line[i].links.push(n)
  if(bridge){bridgeEdges.add(edgeKey(n,line[i]));bridgeEdges.add(edgeKey(line[i],n))}
 })
 line.bridge=bridge
 roads.push(line)
}
const paths=new Map()
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function custodyScene(p,t){
 if(!(p?.prison?.until>t)||p.prison.escaped)return
 if(p.prison.escort)return p.inside===1?'医院（在押就医）':'押送就医途中'
 return '拾光监狱放风区'
}
export function conversationScene(p,w){
 const custody=custodyScene(p,w.t),here=buildings[p.inside??p.at]
 const place=custody||(p.inside!=null?here?.name:here?.name?here.name+'附近':'街道')
 const role=custody?'在押人员':p.inside===1?(/医生|护士/.test(p.job)?'医务人员':'就医或探望者'):
  p.inside!=null&&p.site===p.inside&&/工作|上课|诊病|教学/.test(p.action)?p.job:undefined
 return {地点:place,情境:p.action,此刻身份:role,交谈空间:custody||(
  p.inside===47?(p.hotelRoom?'同一客房':'酒店公共区'):
  p.inside==null?'户外可被近处的人听见':houseId(p.inside)?'住家室内':'建筑室内'),
  行动限制:custody?'仍在押，没有可自由使用的手机，不能自由离开。狱外生活只能按已知往事或将来打算谈。':undefined}
}
const yuanFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2})
export const formatYuan=amount=>'¥'+yuanFormat.format(Math.abs(amount))
export const dialogueGroupLimit=value=>Math.max(1,Math.min(10,Math.round(Number(value)||2)))
export function near(p,q,w){
  return p&&q&&p!==q&&[p,q].every(x=>!x.dead&&!x.emergency&&!x.duty&&x.action!=='睡觉'&&x.action!=='午睡')&&p.inside===q.inside&&(p.inside!=null||Math.hypot(p.x-q.x,p.y-q.y)<(w.weather===5?45:95))
 }
// 车辆靠左行驶；行人走行进方向右侧人行道（路中心 +26，位于路缘外、停车位内）。
export const SIDEWALK_CENTER=26
export const walkX=-SIDEWALK_CENTER,walkY=SIDEWALK_CENTER
// 按建筑实际朝向 b.yaw 计算正门入口点（village.mjs 门在局部 (0, +25)，再向外 4px 落在门前台阶上，绝不穿墙！）
export const cemetery = {
 halfWidth:73,halfDepth:106,gateWidth:32,
 walls:[[0,-106,73,2],[-73,0,2,106],[73,0,2,106],[-44.5,106,28.5,2],[44.5,106,28.5,2]],
}
export function localPoint(b,x,z){
 const c=Math.cos(b.yaw||0),s=Math.sin(b.yaw||0)
 return [b.x+x*c-z*s,b.y+x*s+z*c]
}
export function doorPoint(b,dist=41){
 if(!b)return [0,0]
 if(b.gate)return [b.x,b.y]
 return localPoint(b,0,b.id===10?dist+70:dist).map(Math.round)
}
// 与 3D 场景共用的停车位布局。slots[].yaw 是 Three.js 的 rotation.y。
export const LARGE_PARKING_IDS=[0,1,3,9,47,53]
export function parkingLayoutFor(b){
 if(!b||b.kind===-1||outdoors.includes(b.id))return null
 const arch=b.arch||buildingArch(b)
 if(arch==='outdoor'||arch==='factory')return null
 const big=LARGE_PARKING_IDS.includes(b.id)
 const home=arch==='house'||arch==='apartment'
 if(!big&&!home)return null
 const yaw=b.yaw||0,cosY=Math.cos(yaw),sinY=Math.sin(yaw)
 const toW=(lx,lz)=>[b.x+lx*cosY-lz*sinY,b.y+lx*sinY+lz*cosY]
 const candidates=big?[[4,104],[2,78]]:[[1,62]]
 const lotClear=(lx,lz,w,d)=>{
  const hw=w/2,hd=d/2
  for(const ox of [-hw,0,hw])for(const oz of [-hd,0,hd]){
   const px=lx+ox*cosY-oz*sinY,pz=lz+ox*sinY+oz*cosY
   if(!islandAt(px,pz,16)||isInWater(px,pz,10)||nearestRoadInfo(px,pz).dist<30)return false
  }
  const minDist=Math.max(88,hw+54)
  for(const other of buildings){
   if(!other||other.id===b.id)continue
   if(Math.hypot(other.x-lx,other.y-lz)<minDist)return false
  }
  for(const inst of agencies){
   if(!inst)continue
   if(Math.hypot(inst.x-lx,inst.y-lz)<minDist)return false
  }
  return true
 }
 for(const [bays,centerLocalXOffset] of candidates){
  const width=bays*17+8,depth=26
  for(const sideSign of [1,-1]){
   const [lx,lz]=toW(sideSign*centerLocalXOffset,6)
   if(!lotClear(lx,lz,width,depth))continue
   const centerLocalX=sideSign*centerLocalXOffset
   const slotsArr=Array.from({length:bays},(_,k)=>{
    const localX=centerLocalX+(k-(bays-1)/2)*17,[x,z]=toW(localX,6)
    return {x,z,yaw:-yaw,slot:k}
   })
   return {bays,width,depth,sideSign,centerLocalX,x:lx,z:lz,yaw,slots:slotsArr}
  }
 }
 return null
}
export function parkingSlotsFor(b){return parkingLayoutFor(b)?.slots||[]}
export function onBridgeCorridor(x,y){
 return nearestRoadInfo(x,y).dist<=27
}
export function walkable(x,y){
 return !isInWater(x,y,2)||onLakePier(x,y)||onBridgeCorridor(x,y)
}
function clearLeg([x,y],[u,v]){
 const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/1.5))
 for(let i=1;i<=n;i++){
  const a=x+(u-x)*i/n,b=y+(v-y)*i/n
  if(isInWater(a,b,3)&&!onLakePier(a,b)&&nearestRoadInfo(a,b).dist>26)return false
 }
 return true
}
// 统一用建筑局部坐标判定墙体。按地块分桶，只查询相邻墙角。
const walls=new Map()
let agencies=[]
function indexWalls(){
 walls.clear()
 for(const b of [...buildings,...agencies]){
  if(!b||outdoors.includes(b.id)&&b.id!==48&&b.id!==10)continue
  const prison=b.kind==='prison',agency=typeof b.id==='string'
  const yaw=b.yaw??(agency?Math.atan2(b.x-nearestRoadInfo(b.x,b.y).pt[0],nearestRoadInfo(b.x,b.y).pt[1]-b.y):0)
  const hw=prison?136:agency?58:[1,2,47,50,51,52,53,54].includes(b.id)?66:b.id>=12&&b.id<42?45:57
  const hd=prison?89:40,c=Math.cos(yaw),s=Math.sin(yaw)
  const parts=b.id===10?cemetery.walls:[[0,0,hw,hd]]
  for(const [u,v,halfWidth,halfDepth] of parts){
   const x0=b.x+u*c-v*s,y0=b.y+u*s+v*c
   const box={x:x0,y:y0,c,s,hw:halfWidth,hd:halfDepth,prison,corners:[]}
   for(const dx of [-halfWidth-6,halfWidth+6])for(const dy of [-halfDepth-6,halfDepth+6]){
    box.corners.push([x0+dx*c-dy*s,y0+dx*s+dy*c])
   }
   const r=Math.hypot(halfWidth,halfDepth)
   for(let x=Math.floor((x0-r)/128);x<=Math.floor((x0+r)/128);x++)
    for(let y=Math.floor((y0-r)/128);y<=Math.floor((y0+r)/128);y++){
     const key=x*1024+y
     if(!walls.has(key))walls.set(key,[])
     walls.get(key).push(box)
    }
  }
 }
}
export function setInstitutions(list=[]){agencies=list;indexWalls()}
export function wallAt(x,y){
 return walls.get(Math.floor(x/128)*1024+Math.floor(y/128))?.find(b=>
  Math.abs((x-b.x)*b.c+(y-b.y)*b.s)<b.hw&&Math.abs((y-b.y)*b.c-(x-b.x)*b.s)<b.hd)
}
function segmentWall([x,y],[u,v]){
 for(let col=Math.floor(Math.min(x,u)/128);col<=Math.floor(Math.max(x,u)/128);col++){
  for(let row=Math.floor(Math.min(y,v)/128);row<=Math.floor(Math.max(y,v)/128);row++){
   for(const b of walls.get(col*1024+row)||[]){
    const ax=(x-b.x)*b.c+(y-b.y)*b.s,ay=(y-b.y)*b.c-(x-b.x)*b.s
    const dx=(u-x)*b.c+(v-y)*b.s,dy=(v-y)*b.c-(u-x)*b.s
    let lo=0,hi=1
    for(const [coord,delta,half] of [[ax,dx,b.hw],[ay,dy,b.hd]]){
     if(Math.abs(delta)<1e-9){
      if(Math.abs(coord)>=half){hi=-1;break}
      continue
     }
     const t0=(-half-coord)/delta,t1=(half-coord)/delta
     lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1))
    }
    if(lo<hi&&hi>1e-6)return b
   }
  }
 }
}
export function clearFootpath(start,end){
 return walkable(...end)&&!wallAt(...end)&&clearLeg(start,end)&&!segmentWall(start,end)
}
function aroundWalls(start,end){
 const first=segmentWall(start,end)
 if(!first&&clearLeg(start,end)&&!wallAt(...end))return [end]
 if(!first||wallAt(...start)||wallAt(...end))return []
 // 视线被墙挡住时，把挡路建筑的四个外角加入候选，优先试总距离短的折线。
 const pending=[{pt:start,path:[],cost:0}],visited=new Set()
 while(pending.length&&visited.size<24){
  pending.sort((a,b)=>b.cost-a.cost)
  const {pt,path}=pending.pop()
  if(visited.has(pt))continue
  visited.add(pt)
  const b=segmentWall(pt,end)
  if(!b&&clearLeg(pt,end))return [...path,end]
  for(const q of (b||first).corners){
   if(visited.has(q)||wallAt(...q)||segmentWall(pt,q)||!clearLeg(pt,q))continue
   const next=[...path,q]
   let cost=0,prev=start
   for(const r of [...next,end]){cost+=Math.hypot(r[0]-prev[0],r[1]-prev[1]);prev=r}
   pending.push({pt:q,path:next,cost})
  }
 }
 return []
}
export function walkRoute(p,b){
 if(!b?.road)return []
 if(onLakePier(p.x,p.y)&&isInWater(p.x,p.y,3)){
  const [x,y]=lakePier.land
  const onward=walkRoute({...p,x,y},b)
  return onward.length?[[x,y],...onward]:[]
 }
 let path=route(p,b)
 if(path.length&&!aroundWalls([p.x,p.y],path[0]).length){
  const start=[...nodes.values()].sort((a,c)=>distance(p,a)-distance(p,c)).find(n=>aroundWalls([p.x,p.y],[n.x,n.y]).length)
  if(!start)return []
  path=route(start,b)
 }
 if(!path.length)return []
 const start=[p.x,p.y],door=doorPoint(b)
 // 抄近道也须经过正门外的对准点，最后一段朝向房门。
 const entry=doorPoint(b,56)
 if(p.id!=null&&Math.hypot(p.x-door[0],p.y-door[1])<320&&clearFootpath(start,entry)&&clearFootpath(entry,door))return b.gate?[entry]:[entry,door]
 for(const pts of [sidewalk(path,b,p),[...path.slice(0,-1),entry,...(b.gate?[]:[door])]]){
  const result=[]
  let prev=start
  for(const pt of pts){
   const leg=aroundWalls(prev,pt)
   if(!leg.length)break
   result.push(...leg)
   prev=pt
  }
  if(prev===pts.at(-1))return result
 }
 return []
}
export function sidewalk(path,b,p){
 const road=path.slice(0,-1),side=22+((p?.id??0)%4)
 const pts=road.map(([x,y],i)=>{
  const [a,c]=road[i-1]||road[i],[u,v]=road[i+1]||road[i]
  const k=side/(Math.hypot(u-a,v-c)||1)
  return [x-(v-c)*k,y+(u-a)*k]
 })
 // 最后一段走向门前。贴岸时沿道路中心接驳，避免斜切水面。
 const entry=doorPoint(b,56)
 if(p&&pts.length&&!clearLeg([p.x,p.y],pts[0]))pts[0]=road[0]
 if(pts.length&&!clearLeg(pts.at(-1),entry))pts[pts.length-1]=road.at(-1)
 return b.gate?[...pts,entry]:[...pts,entry,doorPoint(b)]
}
// 急救和出警停在现场投影所在的路段，最后一段也沿路行驶。
export function sceneRoute(v,x,y){
 const {pt}=nearestRoadInfo(x,y)
 for(const road of roads)for(let i=1;i<road.length;i++){
  const a=road[i-1],b=road[i]
  if(distToSeg(...pt,a.x,a.y,b.x,b.y)>1e-5)continue
  const node=distance(v,a)<distance(v,b)?a:b
  const path=route(v,{id:'stop:'+node.x+','+node.y,x:node.x,y:node.y,road:node}).slice(0,-1)
  if(path.length&&(node.x!==pt[0]||node.y!==pt[1]))path.push(pt)
  return path
 }
 return []
}
export function route(p,b,allowBridge=true,avoidEdge,blocked=null){
 if(!b?.road||p.links?.length===0&&p!==b.road)return []
 let start=null,best=Infinity
 for(let n of nodes.values()){
  let d=distance(n,p)
  if(d<best){best=d;start=n}
 }
 if(!start||!nodes.has(b.road.x+","+b.road.y))return []
 let key=start.x+','+start.y+':'+b.id+':'+(allowBridge?1:0)
 const cached=!avoidEdge&&!blocked&&paths.get(key)
 if(cached&&cached.at(-1)===b.road&&cached.every((n,i)=>!i||cached[i-1].links.includes(n)))return [...cached.map(n=>[n.x,n.y]),doorPoint(b)]
 let pending=new Set(nodes.values()),dist=new Map([[start,0]]),prev=new Map()
 while(pending.size){
  let a=null
  for(let n of pending)if(dist.has(n)&&(!a||dist.get(n)<dist.get(a)))a=n
  if(!a||a===b.road)break
  pending.delete(a)
  for(let n of a.links){
   if(!allowBridge&&bridgeEdges.has(edgeKey(a,n)))continue
   if(avoidEdge&&((a===avoidEdge[0]&&n===avoidEdge[1])||(a===avoidEdge[1]&&n===avoidEdge[0])))continue
   if(blocked&&n!==b.road&&blocked(n))continue
   let d=dist.get(a)+distance(a,n)
   if(d<(dist.get(n)??Infinity)){dist.set(n,d);prev.set(n,a)}
  }
 }
 if(!dist.has(b.road))return []
 const chain=[]
 for(let n=b.road;n;n=prev.get(n))chain.unshift(n)
 if(!avoidEdge&&!blocked)paths.set(key,chain)
 return [...chain.map(n=>[n.x,n.y]),doorPoint(b)]
}
export const graves=people=>people.filter(p=>p.dead&&!p.burial).sort((a,b)=>(a.died??0)-(b.died??0)||a.id-b.id)
export const east=x=>Math.round(740+(x-740)*2.72)
export const south=y=>Math.round(430+(y-430)*2.72)
export const baseCount=55
const names=[...sites,...Array.from({length:30},(_,i)=>String(i+1).padStart(2,'0')+' 号住宅'),
 '月光酒吧','松风森林','图书馆','河岸咖啡馆','健身房','松风酒店','早市','爪印宠物店','溪畔初中','青禾高中','松风大学','镇政务厅','监察局']
names[2]='拾光小学';names[9]='拾光市公安局'
const reserved=new Set()
const base=[]
// —— 多核心城市布局：每个公共地标选离自己的理想片区中心最近的可用地块 ——
// 文教区（西北）学校/医院/图书馆；科创产业区（东北）工坊/农场/墓园；
// 商业核心（中心偏西）政务/公安/银行/广场/商街/酒吧；滨湖（东南）酒店与森林。
// 注：只选“未预留”的槽位，绝不抢占 plots 里 AI 扩建地块（见 townMap 冲突让位）。
const BASE_ANCHORS={
 0:[-780,180], 3:[-520,420], 8:[-600,330], 9:[-400,560], 11:[-280,-120],
 42:[-820,500], 45:[-300,420], 46:[-880,120], 48:[-1080,820], 49:[-200,700],
 53:[-520,180], 54:[-700,620],
 1:[-860,-480], 2:[-1300,-800], 44:[-1160,-740], 50:[-980,-560],
 51:[-1400,-470], 52:[-900,-1060], 43:[-1800,-300],
 6:[1380,-760], 4:[320,1780], 5:[120,-1680], 10:[2550,-1450],
 7:[650,300], 47:[1050,900]
}
function nearestSlot(pool,tx,ty){
 let best=null,bd=Infinity
 for(const s of pool){const road=nearestRoadInfo(s.x,s.y).dist,penalty=road>190?1e8:0
  const d=(s.x-tx)*(s.x-tx)+(s.y-ty)*(s.y-ty)+penalty;if(d<bd){bd=d;best=s}}
 return best
}
for(let id=0;id<baseCount;id++){
 const pool=slots.filter(s=>!reserved.has(s.slot))
 if(!pool.length)break
 let lot
 const anchor=BASE_ANCHORS[id]
 if(anchor)lot=nearestSlot(pool,anchor[0],anchor[1])
 else{
  // 30 户居民按 id 均分四个片区，围绕各片区中心形成紧凑社区组团
  const z=id%4,d=islands[z]
  lot=nearestSlot(pool.filter(s=>s.island===z),d.x,d.y)||nearestSlot(pool,d.x,d.y)
 }
 if(!lot)break
 reserved.add(lot.slot)
 base[id]={...lot,id,name:names[id],district:islands[lot.island].name}
}
export function freeLots(plots,count=4){
 const used=new Set((plots||[]).map(l=>l.slot))
 const existing=[...base,...(plots||[])].filter(Boolean)
 return slots.filter(l=>
  !reserved.has(l.slot)&&
  !used.has(l.slot)&&
  isFootprintClear(l.x,l.y,l.yaw||0)&&
  !existing.some(e=>Math.hypot(e.x-l.x,e.y-l.y)<((e.id===4||e.id===5)?265:144))&&
  !agencies.some(i=>Math.hypot(i.x-l.x,i.y-l.y)<(i.kind==='prison'?340:155))
 )
}
export function prisonClearance(building){
 return [7,10].includes(building.id)||/公园|乐园|游乐|度假|娱乐城/.test(building.name||'')||building.industryKey==='pet_park'?340:244
}
export const levels=['小学','初中','高中','专科','本科','硕士研究生','博士研究生']
export const campuses=[2,50,51,52,52,52,52]
export const projects=[
 {title:'林间木屋',price:95000},{title:'花园洋房',price:220000},{title:'合租公寓',price:280000},
 {title:'烘焙厂',price:60000,inputs:['面粉','鸡蛋'],product:'面包'},
 {title:'果干厂',price:45000,inputs:['水果'],product:'果干'},
 {title:'木器厂',price:88000,inputs:['木材'],product:'家具'},
 {title:'饲料厂',price:65000,inputs:['面粉','蔬菜'],product:'宠物粮'}
]
Object.assign(items,{果干:9,宠物粮:10,原煤:14,钢材:28,建材:34})
let plotted=''
export const lights=[]
let privateHub=null
// 私家车绕开广场喷泉旁的中心路口；步行、公交和应急车辆仍可通行。
export const privateTrafficBan=node=>!!privateHub&&node?.x===privateHub.x&&node?.y===privateHub.y
export function townMap(plots,extra=[]){
 const terrainChanged=setLandExpansion(extra||[])
 // 旧存档：slot 编号是排序前的旧索引；按坐标反查当前槽位并重映射，地块位置保持不动。
 for(const l of plots){
  const cur=slots[l.slot]
  if(!cur||cur.x!==l.x||cur.y!==l.y){
   const same=slots.find(c=>c.x===l.x&&c.y===l.y)
   if(same)l.slot=same.slot
  }
 }
 const key=JSON.stringify([plots.map(l=>[l.slot,l.kind,l.name,l.industryKey,l.closed]),(extra||[]).filter(x=>x?.type==='land-expansion').length])
 if(!terrainChanged&&key===plotted&&plots.every(l=>l.x===slots[l.slot]?.x&&l.y===slots[l.slot]?.y))return
 // 旧存档里的 AI 扩建地块可能正占着新的地标锚点槽位：让基础地标让位到空槽，
 // 永远不移动玩家已经建好的楼（否则存档中的 91 个 plots 会被整体重排）。
 if(plots.some(l=>reserved.has(l.slot))){
  const plotSlots=new Set(plots.map(l=>l.slot))
  const spare=slots.filter(c=>!reserved.has(c.slot)&&!plotSlots.has(c.slot))
   .map(c=>[nearestRoadInfo(c.x,c.y).dist,c]).sort((a,b)=>b[0]-a[0])
  let fi=0
  for(let i=0;i<base.length;i++){
   const b=base[i];if(!b||!plotSlots.has(b.slot))continue
   while(fi<spare.length&&(reserved.has(spare[fi][1].slot)||plotSlots.has(spare[fi][1].slot)))fi++
   const cell=spare[fi]?.[1]
   if(!cell)throw Error('可用地块不足，原存档保留')
   reserved.delete(b.slot);reserved.add(cell.slot);Object.assign(b,cell);fi++
  }
 }
 const used=new Set(reserved)
 for(const lot of plots){
  let cell=slots[lot.slot]
  if(!cell||used.has(cell.slot))
   cell=slots.find(c=>!used.has(c.slot)&&isFootprintClear(c.x,c.y,c.yaw||0)&&!agencies.some(i=>Math.hypot(i.x-c.x,i.y-c.y)<(i.kind==='prison'?340:155)))
    ||slots.find(c=>!used.has(c.slot)&&!agencies.some(i=>Math.hypot(i.x-c.x,i.y-c.y)<140))
    ||slots.find(c=>!used.has(c.slot))
  if(!cell)throw Error('可用地块不足，原存档保留')
  Object.assign(lot,cell);used.add(cell.slot)
 }
 bridgeEdges.clear();nodes.clear();paths.clear();roads.length=0;buildings.length=0;outdoors.length=7
 // 使用真实有机弯曲道路与跨湖拱桥骨架
 for(const rd of CURVED_ROADS){
  street(rd.pts,rd.kind==='bridge')
 }
 const allLots=[...base,...plots]
 for(const lot of allLots){
  if(!lot)continue
  const {id,x,y,name,kind,industryKey,island,slot,zone,district,closed}=lot
  let roadNode=null,bestD=Infinity
  for(const n of nodes.values()){
   const d=Math.hypot(n.x-x,n.y-y)
   if(d<bestD&&clearLeg(doorPoint(lot,56),[n.x,n.y])){bestD=d;roadNode=n}
  }
  const arch=buildingArch({id,name,kind,industryKey})
  buildings[id]={id,x,y,name,kind,industryKey,island,slot,zone,district,closed,yaw:lot.yaw||0,road:roadNode,arch,cap:homeCapacity({id,name,kind,arch})}
  if(kind===-1)outdoors.push(id)
 }
 lights.length=0
 for(const n of nodes.values())if(n.links.length>=3)lights.push({x:n.x,y:n.y,offset:lights.length*7})
 privateHub=lights.reduce((best,n)=>!best||Math.hypot(n.x-buildings[11].x,n.y-buildings[11].y)<Math.hypot(best.x-buildings[11].x,best.y-buildings[11].y)?n:best,null)
 indexWalls()
 plotted=key
}
// 建筑外观分类：酒吧不再是高楼，普通小房子与多层公寓明确区分
export function buildingArch(b){
 if(!b)return 'house'
 const id=b.id,nm=String(b.name||''),ik=String(b.industryKey||'')
 if(id===47||ik==='boutique_hotel'||ik==='bnb'||/酒店|旅店|民宿/.test(nm))return 'hotel'
 if(id===42||ik==='ktv'||ik==='livehouse'||ik==='bar'||/酒吧|酒馆|Livehouse|KTV/i.test(nm))return 'bar'
 if(id===46||ik==='yoga_studio'||ik==='gym'||ik==='spa_bath'||/健身|瑜伽|形体|汤泉|洗浴/.test(nm))return 'gym'
 if(ik==='vehicle_dealer'||/车行|汽摩|4S|智行车业/.test(nm))return 'dealer'
 if(ik==='office_tower'||ik==='tech_studio'||ik==='law_firm'||ik==='accounting'||ik==='media_agency'||/写字楼|科技大厦|商务中心|传媒中心/.test(nm))return 'office'
 if(id===44||ik==='bookstore'||/图书|书吧|书店/.test(nm))return 'library'
 if(id===45||id===0||id===3||id===49||/咖啡|面包|茶|餐厅|小吃|早市|便利|超市|买手|服装|美甲|健康|影咖|烘焙|私房|甜品/.test(nm))return 'cafe'
 if(id===1||/医院|急救|诊所/.test(nm))return 'hospital'
 if(id===53||id===54||id===8||id===9||id===2||id===50||id===51||id===52||/政务|监察|公安|派出|法院|学校|小学|初中|高中|大学|银行/.test(nm))return 'civic'
 if(id===6||['steel_mill','building_mat','woodwork','coal_mine','dried_fruit','pet_feed','factory'].includes(ik)||/厂|工坊|煤|钢|建材|矿|冶金|加工|农业/.test(nm))return 'factory'
 if(outdoors.includes(id)||b.kind===-1||/公园|广场|墓园|农场|森林/.test(nm))return 'outdoor'
 // 住宅明确区分：高层/公寓楼（4-8人） vs 普通小房子
 if(b.kind===2||/公寓|美寓|大厦|大楼|华府|公馆|花苑/.test(nm)||(id>=12&&id<42&&id%3===0))return 'apartment'
 return 'house'
}
// 严格住房容量规则：酒店最多 8 人、楼房最多 4 人、普通小房子最多 1 人
// —— 接待容量：每个可进入的场所都有上限，超过就在门外排队 ——
// 超市/医院 5 人、餐厅 10 人；NPC 店按行业 capacity（与 industries.mjs 同源）或 arch 默认值。
const CAP_BY_ID = { 0:5, 1:5, 3:10, 42:8, 45:10, 46:12, 47:8, 48:8, 49:5, 44:12, 8:6 }
const CAP_BY_ARCH = { shop:5, cafe:10, hospital:5, clinic:4, bar:8, hotel:8, gym:12, dealer:8, library:12,
 bank:6, office:12, factory:8, school:20, civic:15, police:8, fire:8, court:10, prison:12, military:10 }
const CAP_BY_INDUSTRY = { coal_mine:8, steel_mill:8, building_mat:8, woodwork:6, bakery:10, vehicle_dealer:10,
 fashion_store:10, dried_fruit:6, pet_feed:6, private_cinema:6, ktv:10, script_kill:8, livehouse:12, nail_salon:5,
 yoga_studio:8, spa_bath:12, clinic_dental:6, coffee_shop:10, tea_house:8, private_kitchen:12, art_gallery:8,
 bookstore:10, office_tower:20, tech_studio:10, esports_hub:12, pet_park:8 }
export function receptionCapacity(b){
 if(!b)return 0
 if(b.id!=null&&CAP_BY_ID[b.id]!=null)return CAP_BY_ID[b.id]
 if(b.industryKey&&CAP_BY_INDUSTRY[b.industryKey])return CAP_BY_INDUSTRY[b.industryKey]
 const a=b.arch||buildingArch(b)
 return CAP_BY_ARCH[a]||0
}
export function homeCapacity(b){
 const a=b?.arch||buildingArch(b)
 if(a==='hotel')return 8
 if(a==='apartment')return 8
 if(a==='house')return 6
 return 0
}
townMap([])
export const houseId=id=>id>=12&&id<42||id>=baseCount&&buildings[id]?.kind>=0&&buildings[id]?.kind<3
export const horizontalGreen=(n,t)=>(t+n.offset)%18<9
// 在进入横道前等灯，已经进入路口就继续通过。
export function crossing(x,y,dx,dy,t){
 const horizontal=Math.abs(dx)>Math.abs(dy)
 return lights.some(l=>{
  const ahead=horizontal?(l.x-x)*Math.sign(dx):(l.y-y)*Math.sign(dy)
  const direction=horizontal?Math.sign(dx):Math.sign(dy)
  const side=horizontal?l.y+direction*walkY-y:l.x+direction*walkX-x
  return ahead>=16&&ahead<=44&&Math.abs(side)<13&&horizontalGreen(l,t)!==horizontal
 })
}
export function redLight(x,y,dx,dy,t){
 // 只看正驶向的路口。留出半个车身、斑马线及一帧行程，进线后不急停。
 const d=Math.hypot(dx,dy)
 if(d<48||d>64)return false
 const n=lights.find(l=>l.x===Math.round(x+dx)&&l.y===Math.round(y+dy))
 return !!n&&horizontalGreen(n,t)!==(Math.abs(dx)>Math.abs(dy))
}

// 预留款仍在本人钱包中。吃饭、治病、房租及照护不受娱乐预算限制。
export function reserve(p){
 const v=p.values
 if(!v||p.age<6)return 0
 const base=ECONOMY.livingReserve+Math.round((v.节俭||50)*1.5)
 return p.aim?.kind==='save'?Math.max(base,p.aim.target):base
}
export const affordable=(p,cost)=>p.cash-cost>=reserve(p)
export const distant=(p,q,t)=>p.rel[q.id]?.avoidUntil>t||q.rel[p.id]?.avoidUntil>t
export function bond(r,t){
 if(!r)return '陌生'
 if(r.avoidUntil>t||r.trust<0)return '疏远'
 if(r.misses>=2)return '有隔阂'
 if(r.like>=24&&r.trust>=9)return '挚友'
 if(r.like>=8&&r.trust>=3)return '朋友'
 if(r.trust>=6)return '信赖'
 return r.talks?'认识':'有过来往'
}
export function friends(p,q,t){
 const close=r=>['朋友','挚友'].includes(bond(r,t))
 return !p.dead&&!q.dead&&p!==q&&close(p.rel[q.id])&&close(q.rel[p.id])
}
export function circle(p,people,t){
 return Object.keys(p.rel).map(i=>people[i]).filter(q=>q&&friends(p,q,t))
}
export function outlook(p,q,t){
 const r=p.rel[q.id]
 if(!r)return ''
 return [bond(r,t),r.misses?'连续失约 '+r.misses+' 次':'',r.note].filter(Boolean).join(' · ')
}
export function progress(p,people,t){
 const a=p.aim
 if(!a)return 0
 if(a.kind==='save')return p.cash
 if(a.kind==='friends')return circle(p,people,t).length
 if(a.kind==='study')return p.skills[a.subject]||0
 return p.helped||0
}

export function gravePoint(index){
 const b=buildings[10]
 const column=index%8, row=Math.floor(index/8)
 const u=[-58,-44,-30,-16,16,30,44,58][column], v=-87+Math.min(11,row)*17
 const [x,y]=localPoint(b,u,v)
 const [visitX,visitY]=localPoint(b,u,v+8)
 return {x,y,visitX,visitY,aisle:localPoint(b,0,v+8)}
}
