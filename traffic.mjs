import {buildings as B,route,redLight} from './public/world.mjs'
const pick=a=>a[Math.floor(Math.random()*a.length)]
function parked(at){return {at,x:B[at].x,y:B[at].road.y,path:[]}}
export function traffic(w,log,die,go){
 const P=w.people
 w.cars??=[0,4,8,44,45,52,49].map((id,i)=>({...parked(id),color:i%4,speed:9+i%5}))
 w.rescue??={...parked(1),state:'待命',queue:[]}
 const van=w.rescue
 function send(v,id){
  v.dest=id;v.path=route(v,B[id]);v.path.pop()
 }
 function drive(v,emergency=false){
  if(!v.path.length)return
  let [x,y]=v.path[0],dx=x-v.x,dy=y-v.y,d=Math.hypot(dx,dy)
  v.wait=!emergency&&d>0&&redLight(v.x,v.y,dx,dy,w.t)&&Math.random()>.012
  // 同车道防追尾：前方 36px 内有同向行驶或停车的车辆时主动减速刹停。
  if(!emergency&&d&&!v.wait&&w.cars.some(o=>{
   if(o===v||Boolean(o.vertical)!==Boolean(v.vertical))return false
   const ox=o.x-v.x,oy=o.y-v.y,ahead=(ox*dx+oy*dy)/d
   return ahead>0&&ahead<36&&Math.abs(ox*dy-oy*dx)<12*d
  }))v.wait=true
  // 仅对前方正在横穿车道的行人让行，避免平行走在人行道上的人堵车。
  if(!emergency&&d&&!v.wait&&P.some(p=>{
   if(!p.path||p.dead||p.duty||p.inside!=null||p.wait)return false
   const x=p.x-v.x,y=p.y-v.y,ahead=(x*dx+y*dy)/d
   return ahead>0&&ahead<23+v.speed&&Math.abs(x*dy-y*dx)<14*d
  }))v.wait=Math.random()>.012
  if(v.wait)return
  if(d>0)v.vertical=Math.abs(dx)<Math.abs(dy)
  let s=emergency?29:v.speed
  if(d<=s){v.x=x;v.y=y;v.path.shift()}else{v.x+=s*dx/d;v.y+=s*dy/d}
  if(!v.path.length)v.at=v.dest
 }
 function accident(p,v,severity=Math.random()){
  if(p.dead||p.emergency||p.inside!=null||p.duty)return
  v.stop=w.t+24;v.wait=true
  p.path=null;delete p.chat;delete p.reply;delete p.plan;delete p.order
  log('交通',p.name+' 遭遇交通事故，路人拨打了120。',p)
  if(severity<.055){die(p,'因交通事故离世')}
  else{
   p.ill=severity<.28?'重伤':severity<.63?'骨折':'擦伤'
   p.emergency=true;p.action='等待120 · '+p.ill;p.health=severity<.28?12:severity<.63?38:62
  }
  van.queue.push({id:p.id,x:p.x,y:p.y,at:p.at,t:w.t})
 }
 function rescue(){
  if(van.state==='待命'){
   if(!van.queue.length)return
   const job=van.queue.shift();van.job=job
   van.state='赶往现场'
   let near=B.reduce((a,b)=>Math.hypot(b.x-job.x,b.road.y-job.y)<Math.hypot(a.x-job.x,a.road.y-job.y)?b:a)
   send(van,near.id);van.path.push([job.x,job.y])
   log('急救','120 从医院出发，前往事故现场',P[job.id],null,1)
  }
  let p=P[van.job.id]
  if(van.path.length){
   drive(van,true)
   if(p.emergency&&van.state==='送医中'){p.x=van.x;p.y=van.y}
   return
  }
  if(van.state==='赶往现场'){
   van.state='现场救援';van.until=w.t+6
   log('急救','120 到达现场，'+p.name+(p.dead?' 已离世':' 正接受检查'),p)
  }else if(van.state==='现场救援'&&w.t>=van.until){
   if(p.emergency&&!p.dead){
    p.action='乘救护车前往医院'
    if(p.ill==='重伤'&&Math.random()<.08)die(p,'因交通事故重伤离世')
   }
   van.state='送医中';send(van,1)
  }else if(van.state==='送医中'){
   if(p.emergency&&!p.dead){
    p.inside=p.at=1;p.action='住院 · '+p.ill;p.due=w.t+(p.ill==='擦伤'?45:240);p.hold=p.due
    log('急救',p.name+' 已送达医院，因'+p.ill+'住院',p,null,1)
   }
   delete p.emergency;van.state='待命';delete van.job
  }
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
   if(v.stop>w.t)continue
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
  rescue()
  for(let p of P)if(p.dead&&p.burial<=w.t){
   let count=P.filter(x=>x.mourning?.id===p.id&&x.at===10&&!x.path&&!x.dead).length
   delete p.burial;p.buried=w.t
   log('葬礼',p.name+' 已在静园安葬，'+count+' 位亲友到场。',p,null,10)
  }
 }
 return {tick,mourn,funeral,accident}
}
