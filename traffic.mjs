import {buildings as B,route,redLight} from './public/world.mjs'
const pick=a=>a[Math.floor(Math.random()*a.length)]
function parked(at){return {at,x:B[at].x,y:B[at].road.y,path:[]}}
export function traffic(w,log,die,go){
 const P=w.people
 w.cars??=[0,4,8,44,45,52,49].map((id,i)=>({...parked(id),color:i%4,speed:9+i%5}))
 w.rescue??={...parked(1),state:'待命',queue:[]}
 w.rescue2??={...parked(1),state:'待命'}
 const van=w.rescue,van2=w.rescue2
 function send(v,id){
  v.origin=v.at
  v.dest=id
  const driver=P.find(p=>!p.dead&&p.age>=18&&p.inside==null)
  v.driver=driver?driver.name:'镇民司机'
  v.purpose=pick(['通勤上班','采购配送','探亲访友','办事出行','跨区送货'])
  v.path=route(v,B[id]);v.path.pop()
 }
 function drive(v,emergency=false){
  if(!v.driver){
   const drv=P.find(p=>!p.dead&&p.age>=18&&p.inside==null)
   v.driver=drv?drv.name:'镇民司机'
   if(v.origin==null)v.origin=v.at??0
   if(!v.purpose)v.purpose=pick(['通勤上班','采购配送','探亲访友','办事出行','跨区送货'])
  }
  // 河道防坠水硬保护：如果车辆偏离桥面进入无桥河水，立即吸附到最近跨河大桥并重新规划路径。
  const bridgeYs=[B[3]?.road?.y,B[33]?.road?.y].filter(Number.isFinite)
  const nearBridge=bridgeYs.some(by=>Math.abs(v.y-by)<48)
  if(Math.abs(v.x-740)<62&&!nearBridge&&bridgeYs.length){
   const by=bridgeYs.reduce((a,b)=>Math.abs(v.y-a)<Math.abs(v.y-b)?a:b)
   v.y=by;v.x=v.x<740?740-72:740+72
   if(v.dest!=null&&B[v.dest])send(v,v.dest)
  }
  if(!v.path.length)return
  let [x,y]=v.path[0],dx=x-v.x,dy=y-v.y,d=Math.hypot(dx,dy)
  v.wait=!emergency&&d>0&&redLight(v.x,v.y,dx,dy,w.t)&&Math.random()>.012
  // 同车道防追尾：仅对正前方 10–38px 且未处于等待死锁中的同向车辆减速（防止两车头尾互等卡死）。
  if(!emergency&&d&&!v.wait&&w.cars.some(o=>{
   if(o===v||Boolean(o.vertical)!==Boolean(v.vertical))return false
   const ox=o.x-v.x,oy=o.y-v.y,ahead=(ox*dx+oy*dy)/d
   return ahead>10&&ahead<38&&Math.abs(ox*dy-oy*dx)<12*d&&(!o.wait||(o.waitTicks||0)<6)
  }))v.wait=true
  // 仅对前方正在横穿车道的行人让行，避免平行走在人行道上的人堵车。
  if(!emergency&&d&&!v.wait&&P.some(p=>{
   if(!p.path||p.dead||p.duty||p.inside!=null||p.wait)return false
   const x=p.x-v.x,y=p.y-v.y,ahead=(x*dx+y*dy)/d
   return ahead>0&&ahead<23+v.speed&&Math.abs(x*dy-y*dx)<14*d
  }))v.wait=Math.random()>.012
  // 死锁兜底：连续礼让/等灯超过 8 个 tick 强制缓慢起步脱困，彻底告别永久卡死。
  if(v.wait){
   v.waitTicks=(v.waitTicks||0)+1
   if(v.waitTicks>=8){v.wait=false;v.waitTicks=0}
   else return
  }else v.waitTicks=0
  if(d>0)v.vertical=Math.abs(dx)<Math.abs(dy)
  // 防重叠分离：若与另一辆车距离过近（< 28px），略微加速拉开间距避免叠成“双色连体车”
  const crowding=w.cars.some(o=>o!==v&&Math.hypot(o.x-v.x,o.y-v.y)<28)
  let s=emergency?29:(crowding?v.speed+8:v.speed)
  if(d<=s){v.x=x;v.y=y;v.path.shift()}else{v.x+=s*dx/d;v.y+=s*dy/d}
  if(!v.path.length){
   v.at=v.dest
   // 到店/抵达目的地后，在门前路边停靠办事 15–38 分钟再开走，不再一秒不停地盲目瞎转
   if(!emergency)v.parkUntil=w.t+15+Math.floor(Math.random()*24)
  }
 }
 function accident(p,v,severity=Math.random()){
  if(p.dead||p.emergency||p.inside!=null||p.duty)return
  v.stop=w.t+6;v.wait=true
  p.path=null;delete p.chat;delete p.reply;delete p.plan;delete p.order
  log('交通',p.name+' 遭遇交通事故，路人拨打了120。',p)
  if(severity<.055){die(p,'因交通事故离世')}
  else{
   p.ill=severity<.28?'重伤':severity<.63?'骨折':'擦伤'
   p.emergency=true;p.action='等待120 · '+p.ill;p.health=severity<.28?12:severity<.63?38:62
  }
  van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t})
 }
 // 通用 120 急救派车接口：autoDispatch=false 时患者先原地倒地求助，必须由经过的路人发现并选择帮忙拨打 120 才会派车，否则超时可能离世！
 function call120(p,ill,healthDrop=32,autoDispatch=true){
  if(!p||p.dead||p.emergency)return false
  if(p.inside!=null&&B[p.inside]){
   const b=B[p.inside]
   p.x=b.x;p.y=b.road.y+10;p.at=p.inside;p.inside=null
  }
  p.path=null;delete p.duty;delete p.chat;delete p.chatWith;delete p.reply;delete p.plan;delete p.order;delete p.forced
  p.ill=ill
  p.health=Math.max(12,(p.health||75)-healthDrop)
  p.emergency=true
  if(autoDispatch){
   delete p.awaitingHelp
   p.action='倒地等待120 · '+ill
   if(!van.queue.some(j=>j.id===p.id))van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t})
  }else{
   p.awaitingHelp={since:w.t,deadline:w.t+90,ill,seenBy:[]}
   p.action='倒地求助（等待路人打120）· '+ill
  }
  return true
 }
 function dispatch120(p,caller=null){
  if(!p||p.dead||!p.emergency)return false
  delete p.awaitingHelp
  p.action='已拨打120等待救护车 · '+(p.ill||'急救')
  if(!van.queue.some(j=>j.id===p.id))van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t})
  if(caller)log('急救',`📞 路人施救：${caller.name} 发现倒地的 ${p.name}，毫不犹豫拨打 120 呼叫救护车！`,caller,p,p.at??1)
  return true
 }
 function stepAmbulance(amb,label){
  if(amb.state==='待命'){
   if(!van.queue.length)return
   const job=van.queue.shift();amb.job=job
   amb.state='赶往现场'
   let near=B.reduce((a,b)=>Math.hypot(b.x-job.x,b.road.y-job.y)<Math.hypot(a.x-job.x,a.road.y-job.y)?b:a)
   send(amb,near.id);amb.path.push([job.x,job.y])
   log('急救',label+' 从急救站出发，闪灯赶往现场',P[job.id],null,1)
  }
  let p=P[amb.job.id]
  if(amb.path.length){
   drive(amb,true)
   if(p.emergency&&amb.state==='送医中'){p.x=amb.x;p.y=amb.y}
   return
  }
  if(amb.state==='赶往现场'){
   amb.state='现场救援';amb.until=w.t+6
   log('急救',label+' 到达现场，'+p.name+(p.dead?' 已离世':' 正接受急救'),p)
  }else if(amb.state==='现场救援'&&w.t>=amb.until){
   if(p.emergency&&!p.dead){
    p.action='乘救护车前往医院'
    if(p.ill==='重伤'&&Math.random()<.08)die(p,'因交通事故重伤离世')
   }
   amb.state='送医中';send(amb,1)
  }else if(amb.state==='送医中'){
   if(p.emergency&&!p.dead){
    p.inside=p.at=1;p.action='住院 · '+p.ill;p.due=w.t+(p.ill==='擦伤'?45:240);p.hold=p.due
    log('急救',p.name+' 已由'+label+'送达医院，因'+p.ill+'住院治疗',p,null,1)
   }
   delete p.emergency;amb.state='待命';delete amb.job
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
   drive(v)
   if(v.wait||v.safe>w.t)continue
   let near=P.find(p=>!p.dead&&p.path&&!p.emergency&&!p.duty&&p.inside==null&&Math.hypot(p.x-v.x,p.y-v.y)<9)
   if(near&&Math.random()<(w.weather===5?.0045:[2,3,4].includes(w.weather)?.0025:.00075)){
    accident(near,v);v.safe=w.t+360
   }
  }
  // 两车道路碰擦/轻微追尾真闭环（雨雾天概率略升 -> 停车处置、保险/现金赔付、调度交警到场）
  for(let i=0;i<w.cars.length;i++)for(let j=i+1;j<w.cars.length;j++){
   const a=w.cars[i],b=w.cars[j]
   if(a.stop>w.t||b.stop>w.t||a.parkUntil>w.t||b.parkUntil>w.t||a.safe>w.t||b.safe>w.t)continue
   if(Math.hypot(a.x-b.x,a.y-b.y)<18&&Math.random()<(w.weather===5?.008:[2,3,4,7].includes(w.weather)?.0045:.0012)){
    a.stop=b.stop=w.t+14;a.safe=b.safe=w.t+480;a.wait=b.wait=true
    const driverA=P.find(x=>!x.dead&&x.age>=18&&x.cash>=20)
    const driverB=P.find(x=>!x.dead&&x!==driverA&&x.age>=18)
    const pay=driverA?Math.min(driverA.cash,18+Math.floor(Math.random()*25)):0
    if(driverA&&driverB&&pay>0){driverA.cash-=pay;driverB.cash+=pay}
    const nearB=B.reduce((x,y)=>Math.hypot(x.x-a.x,x.y-a.y)<Math.hypot(y.x-a.x,y.y-a.y)?x:y)
    log('交通',`🚗 道路追尾：两辆汽车在「${nearB?.name||'主干道'}」附近发生轻微碰擦事故，交警已到场疏导并达成赔付 ¥${pay}！`,driverA||null,driverB||null,nearB?.id??null)
   }
  }
  rescue()
  for(let p of P)if(p.dead&&p.burial<=w.t){
   let count=P.filter(x=>x.mourning?.id===p.id&&x.at===10&&!x.path&&!x.dead).length
   delete p.burial;p.buried=w.t
   log('葬礼',p.name+' 已在静园安葬，'+count+' 位亲友到场。',p,null,10)
  }
 }
 return {tick,mourn,funeral,accident,call120,dispatch120}
}
