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
export const items={蔬菜:4,面粉:5,鸡蛋:3,面包:8,便当:10,药品:18,婴儿用品:16,木材:8,家具:36,水果:4,衣物:24}
export function stamp(t){return '第'+(1+Math.floor(t/1440))+'天 '+[Math.floor(t/60)%24,t%60].map(x=>String(x).padStart(2,'0')).join(':')}
export const buildings=[],roads=[],outdoors=[4,5,7,10,11,43,48]
// 每个点依次为路口横纵坐标、地点编号、进门距离。绘图和寻路共用。
const nodes=new Map()
function street(...points){
 const line=points.map(([x,y,id,depth=48])=>{
  const key=x+','+y
  if(!nodes.has(key))nodes.set(key,{x,y,links:[]})
  let n=nodes.get(key)
  if(id!=null){
   let district=[18,19,22,25].includes(id)?'桂花小区':id>=33&&id<=41?'南岸里':''
   let name=sites[id]||({42:'月光酒吧',43:'松风森林',44:'图书馆',45:'河岸咖啡馆',46:'健身房',47:'松风旅店',48:'早市'})[id]||district+String(id-11).padStart(2,'0')+' 号住宅'
   buildings[id]={id,name,x,y:y-depth,road:n,district}
  }
  return n
 })
 line.slice(1).forEach((n,i)=>{n.links.push(line[i]);line[i].links.push(n)})
 roads.push(line)
}
street([46,99,12],[164,115,5,54],[256,111],[331,96,13],[475,106,14,64],[570,96],[637,89,15])
street([59,251,18],[178,239,19],[251,235],[338,221,2],[481,234,20],[557,230],[624,212,1,51])
street([65,383,22,51],[181,366,8],[255,357],[350,369,0,54],[484,350,11],[563,343],[629,354,3],[683,354],[805,354],[873,352,23,55],[955,362],[1045,377,24])
street([95,498,25],[187,487,9],[267,479],[352,475,26],[466,491,7,56],[560,482],[632,472,42])
street([52,622,29],[159,606,30],[245,604],[338,613,4,59],[490,608,31],[573,593],[637,612,32],[684,613],[804,613],[877,598,33],[954,602],[1054,626,34,54])
street([69,747,35],[200,736,36],[272,731],[369,750,37,61],[489,738,38],[568,743],[629,750,39])
street([256,111],[251,235],[255,357],[267,479],[245,604],[272,731])
street([570,96],[557,230],[563,343],[560,482],[573,593],[568,743],[570,849,27])
street([822,109,16],[945,113,43,53],[1073,91,17])
street([832,247,21],[955,251],[1180,145],[1295,-45,10,68])
street([945,113],[955,251],[955,362],[967,477],[954,602],[979,756])
street([865,490,6],[967,477],[1057,497,28])
street([860,734,40],[979,756],[1060,741,41])
street([70,874,48],[225,882,44],[272,878],[412,884,46],[570,849])
street([272,731],[272,878])
street([866,865,45],[974,882],[1065,877,47])
street([979,756],[974,882])
const paths=new Map()
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function near(p,q,w){
  return p&&q&&p!==q&&[p,q].every(x=>!x.dead&&!x.emergency&&!x.duty&&x.action!=='睡觉'&&x.action!=='午睡')&&p.inside===q.inside&&(p.inside!=null||Math.hypot(p.x-q.x,p.y-q.y)<(w.weather===5?22:46))
 }
// 行人沿路北侧、东侧通行，最后一步仍走到真实门口。车辆继续走中心线。
export const walkX=25,walkY=-24
// 按建筑实际朝向 b.yaw 计算正门入口点（village.mjs 门在局部 (0, +25)，再向外 4px 落在门前台阶上，绝不穿墙！）
export function doorPoint(b,dist=29){
 if(!b)return [0,0]
 const y=b.yaw||0
 return [Math.round(b.x-dist*Math.sin(y)),Math.round(b.y+dist*Math.cos(y))]
}
export function walkRoute(p,b){
 const start={x:p.x-walkX,y:p.y-walkY}
 return sidewalk(route(start,b),b)
}
export function sidewalk(path,b){
 const [dx,dy]=doorPoint(b,29)
 const [ax,ay]=doorPoint(b,40)
 const pts=path.map(([x,y],i)=>i===path.length-1?[dx,dy]:[x+walkX,y+walkY])
 if(pts.length>=2){
  // 在进入正门前插入门前小径对准点，避免斜向穿过建筑侧墙
  pts.splice(pts.length-1,0,[ax,ay])
 }
 return pts
}
export function route(p,b){
 if(!b||!b.road)return []
 let start=null,best=Infinity
 for(let n of nodes.values()){
  let d=distance(n,p)
  if(d<best){best=d;start=n}
 }
 if(!start)return [doorPoint(b,29)]
 let key=start.x+','+start.y+':'+b.id
 if(paths.has(key))return paths.get(key).slice()
 let pending=new Set(nodes.values()),dist=new Map([[start,0]]),prev=new Map()
 while(pending.size){
  let a=null
  for(let n of pending)if(dist.has(n)&&(!a||dist.get(n)<dist.get(a)))a=n
  if(!a||a===b.road)break
  pending.delete(a)
  for(let n of a.links){
   let d=dist.get(a)+distance(a,n)
   if(d<(dist.get(n)??Infinity)){dist.set(n,d);prev.set(n,a)}
  }
 }
 let path=[doorPoint(b,29)]
 for(let n=b.road;n;n=prev.get(n))path.unshift([n.x,n.y])
 paths.set(key,path.slice())
 return path
}
export const graves=people=>people.filter(p=>p.dead&&!p.burial).sort((a,b)=>(a.died??0)-(b.died??0)||a.id-b.id)
street([95,498],[-56,510,49,55])
buildings[49].name='爪印宠物店'
street([256,111],[250,-32,50,57],[104,-55,51,60])
street([250,-32],[398,-50,52,62])
street([1045,377],[1190,350,53,55],[1212,494,54,53])
// 城市外环闭环公路：将西侧与东侧外围断头路首尾相连，消除死胡同感，同时改善跨区通勤分流
street([46,99],[59,251],[65,383],[95,498],[52,622],[69,747],[70,874])
street([1073,91],[1045,377],[1057,497],[1054,626],[1060,741],[1065,877])
street([637,89],[624,212],[629,354],[632,472],[637,612],[629,750],[570,849])
street([822,109],[832,247],[873,352],[865,490],[877,598],[860,734],[866,865])
buildings[2].name='拾光小学'
buildings[9].name='拾光市公安局'
;['溪畔初中','青禾高中','松风大学','镇政务厅','监察局'].forEach((name,i)=>buildings[50+i].name=name)
// 保留河道中心，扩大街区间距，并给支路留出建设用地。
export const east=x=>Math.round(740+(x-740)*2.72)
export const south=y=>Math.round(430+(y-430)*2.72)
const baseNodes=[...nodes.values()]
nodes.clear()
for(let n of baseNodes){
 n.x=east(n.x);n.y=south(n.y)
 nodes.set(n.x+','+n.y,n)
}
// 通用最小安全距离检查：确保建筑中心（含广场/森林/住宅）绝对远离所有无关道路，彻底消灭“建在马路正中央”！
const segDist=(px,py,ax,ay,bx,by)=>{
 const vx=bx-ax,vy=by-ay,l2=vx*vx+vy*vy||1
 const t=Math.max(0,Math.min(1,((px-ax)*vx+(py-ay)*vy)/l2))
 return Math.hypot(px-(ax+vx*t),py-(ay+vy*t))
}
const minRoadDist=(x,y)=>{
 let m=Infinity
 for(const rd of roads)for(let i=1;i<rd.length;i++)m=Math.min(m,segDist(x,y,rd[i-1].x,rd[i-1].y,rd[i].x,rd[i].y))
 return m
}
 // 通用 8 方位避路摆放函数：保证无论基础建筑还是动态新建地块，永远零压路、零穿心！
 function placeAwayFromRoads(b, minSetback=96){
  const rad=b.id===11?68:b.id===43?84:b.id===10?115:58
  b.x=b.road.x;b.y=b.road.y-minSetback
  if(minRoadDist(b.x,b.y)<rad+36){
   let best=null,bestD=-1
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[0.8,-0.6],[-0.8,-0.6],[0.8,0.6],[-0.8,0.6]]){
    for(const r of [118,142,168]){
     const cx=Math.round(b.road.x+dx*r),cy=Math.round(b.road.y+dy*r)
     const d=minRoadDist(cx,cy)
     if(d>bestD){bestD=d;best=[cx,cy]}
     if(d>=rad+42)break
    }
    if(bestD>=rad+42)break
   }
   if(best){b.x=best[0];b.y=best[1]}
  }
 }
 for(let b of buildings){
  if(!b)continue
  const baseSetback=24+Math.max(72,Math.round((b.road.y-south(b.y))/1.28))
  placeAwayFromRoads(b,baseSetback)
  // 让房子朝向既真实又多样：位于道路哪一侧，就自然朝向马路，叠加部分街区左右/南北错落
  const dxR=b.road.x-b.x,dyR=b.road.y-b.y
  const faceRoad=Math.atan2(dyR,dxR)-Math.PI/2
  if(Math.hypot(dxR,dyR)>20&&Math.abs(dxR)>20){
   b.yaw=faceRoad
  }else if(b.id>=12){
   const cardinals=[0,-Math.PI/2,Math.PI/2,Math.PI]
   b.yaw=cardinals[b.id%4]
  }else{
   b.yaw=[1,3,8,9].includes(b.id)?(b.id%2?-Math.PI/2:Math.PI/2):0
  }
 }
buildings[47].name='松风酒店'
export const baseCount=buildings.length
export const levels=['小学','初中','高中','专科','本科','硕士研究生','博士研究生']
export const campuses=[2,50,51,52,52,52,52]
export const projects=[
 {title:'林间木屋',price:260},{title:'花园洋房',price:410},{title:'合租公寓',price:530},
 {title:'烘焙厂',price:350,inputs:['面粉','鸡蛋'],product:'面包'},
 {title:'果干厂',price:320,inputs:['水果'],product:'果干'},
 {title:'木器厂',price:380,inputs:['木材'],product:'家具'},
 {title:'饲料厂',price:330,inputs:['面粉','蔬菜'],product:'宠物粮'}
]
Object.assign(items,{果干:9,宠物粮:10,原煤:14,钢材:28,建材:34})
const baseRoads=roads.length
let plotted=''
export function townMap(plots){
 const key=JSON.stringify(plots.map(p=>[p.x,p.y,p.from,p.kind,p.name,p.industryKey,!!p.closed]))
 if(key===plotted)return
 plotted=key
 for(let line of roads.splice(baseRoads)){
  const [a,b]=line
  a.links.splice(a.links.indexOf(b),1)
  nodes.delete(b.x+','+b.y)
 }
 buildings.length=baseCount;outdoors.splice(7);paths.clear()
 for(let lot of plots){
  let a=buildings[lot.from].road
  street([a.x,a.y],[lot.x,lot.y,lot.id,Math.max(84,(lot.depth||48)+26)])
  if(lot.kind===-1)outdoors.push(lot.id)
  Object.assign(buildings[lot.id],{name:lot.name,kind:lot.kind,industryKey:lot.industryKey,closed:!!lot.closed})
 }
 // 全部道路就绪后，统一对动态地块执行 8 方位防压路摆放 + 面向真实马路的自然多样朝向！
 for(let lot of plots){
  const b=buildings[lot.id];if(!b||lot.kind===-1)continue
  placeAwayFromRoads(b,Math.max(96,(lot.depth||48)+36))
  const dxR=b.road.x-b.x,dyR=b.road.y-b.y
  b.yaw=Math.hypot(dxR,dyR)>20?Math.atan2(dyR,dxR)-Math.PI/2:[0,-Math.PI/2,Math.PI/2,Math.PI][lot.id%4]
 }
}
export const houseId=id=>id>=12&&id<42||id>=baseCount&&buildings[id]?.kind>=0&&buildings[id]?.kind<3
export const lights=Array.from(new Set(roads.flat())).filter(n=>n.links.length>=3&&n.x>east(150)&&n.x<east(1020)).map((n,i)=>({x:n.x,y:n.y,offset:i*7}))
export const horizontalGreen=(n,t)=>(t+n.offset)%18<9
// 在进入横道前等灯，已经进入路口就继续通过。
export function crossing(x,y,dx,dy,t){
 const horizontal=Math.abs(dx)>Math.abs(dy)
 return lights.some(l=>{
  const ahead=horizontal?(l.x-x)*Math.sign(dx):(l.y-y)*Math.sign(dy)
  const side=horizontal?l.y+walkY-y:l.x+walkX-x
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
 const base=10+Math.round(v.节俭*.65)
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
 const i=index%8,b=buildings[10]
 return {x:b.x+[-43,-19,19,43][i%4],y:b.y+(i<4?-20:9)}
}
