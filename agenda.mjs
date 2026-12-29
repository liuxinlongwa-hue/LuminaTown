import {salaryFor} from './public/economy.mjs'
import {outcome} from './life.mjs'
import {distant,buildings as B,stamp,walkRoute,outdoors,isWeekend} from './public/world.mjs'

const day=1440,travel=135,grace=30,duration=35
// 两个日程不能共用同一段出发、等候或活动时间。
const conflicts=(a,time)=>Math.abs(a.time-time)<travel+grace+duration
const cap=n=>Math.max(0,Math.min(100,n))
const priority={成长:3,家庭:5,生死:5,急救:4,神谕:4,交通:4,约定:3,求助:3,互助:3,异常:3,住房:3,招工:3,健康:2,教育:1}
// 只保留有限的关键记忆。完整记录仍由 SQLite 存档，普通流水不会挤掉家庭大事。
export function remember(p,e){
 if(!priority[e.kind])return
 const peer=e.a===p.id?e.b:e.a
 const memories=p.memories??=[]
 if(memories.some(x=>x.t===e.t&&x.msg===e.msg))return
 memories.push({t:e.t,kind:e.kind,msg:e.msg,peer})
 if(memories.length>20){
  const weight=x=>priority[x.kind]-Math.floor((e.t-x.t)/(7*day))
  const oldest=memories.reduce((a,b)=>weight(a)<=weight(b)?a:b)
  memories.splice(memories.indexOf(oldest),1)
 }
}
const ESSENTIAL_JOBS=/医生|警察|厨师|餐厅|超市|农场|调酒|酒吧/
const ROUND_CLOCK=/医生|护士|急救|警察|民警|消防/
const BAR_JOB=/调酒|酒吧/
const inShift=(m,start,duration)=>((m-start+day)%day)<duration
// 同一职业保留稳定班型；轮班按居民 id 固定，读档、换日和随机扰动都不会让人物忽早忽晚。
export function shiftInfo(p){
 const job=String(p?.job||'')
 const id=Number.isInteger(p?.id)?Math.abs(p.id):0
 const hasId=Number.isInteger(p?.id)
 const jitter=Math.max(-43,Math.min(43,Number(p?.shift)||0))
 if(BAR_JOB.test(job)||p?.site===42){
  const late=hasId&&id%3===0
  return late?{kind:'night',start:1200+Math.round(jitter/3),duration:360}:{kind:'evening',start:1020+jitter,duration:300}
 }
 if(ROUND_CLOCK.test(job))return hasId&&id%3===0?{kind:'night',start:1200+Math.round(jitter/3),duration:720}:{kind:'day',start:540+jitter,duration:480}
 return {kind:'day',start:(['学生','教师'].includes(job)?465:540)+jitter,duration:480}
}
export function working(p,m,t=0){
 const job=String(p?.job||'')
 if(p?.site===11)return false
 if(t&&isWeekend(t)&&!ESSENTIAL_JOBS.test(job))return false
 const s=shiftInfo(p)
 return s.kind==='day'?m>=s.start&&m<s.start+s.duration:inShift(m,s.start,s.duration)
}
export function paySchedule(p,t,industry){
 const first=Math.floor(t/(30*day))*30*day
 const workdays=ESSENTIAL_JOBS.test(String(p.job||''))?30:
  Array.from({length:30},(_,i)=>first+i*day).filter(t=>!isWeekend(t)).length
 return salaryFor(p,industry,workdays)
}
const outings={7:'散步',11:'逛广场',43:'观鸟',44:'读书'}
// 用当前位置到家的直线距离估算步行时间，并给拐路、过街和提前量留余量。
export function returnHomeLead(p){
 const home=B[p?.home]
 if(!home)return 45
 const x=Number.isFinite(p?.x)?p.x:Number.isFinite(p?.road?.x)?p.road.x:home.x
 const y=Number.isFinite(p?.y)?p.y:Number.isFinite(p?.road?.y)?p.road.y:home.y
 const pace=Math.max(3,Number(p?.pace)||10)
 const errandPace=Math.max(14,pace*1.55)
 const fatigue=p?.energy<35?1.25:1
 const age=p?.age>=70?1.2:1
 const extra=(p?.ill?30:0)+(p?.escortRole?15:0)
 return Math.max(60,Math.min(360,Math.ceil(Math.hypot(x-home.x,y-home.y)*1.45*fatigue*age/errandPace)+35+extra))
}
function available(p,t){
 const m=t%day
 const finish=m+duration
 if(finish+returnHomeLead(p)>p.bed)return false
 return !p.dead&&p.age>=9&&m>=p.wake&&finish<p.bed&&!working(p,m,t)&&!working(p,finish%day,t+duration)
}
export function calendar(w,log,go,relation){
 const tasks=w.agenda??=[],P=w.people
 function add(ids,time,place,action,why){
  const a={ids,time,place,action,steps:[{t:w.t,msg:why}],arrivals:{}}
  tasks.push(a)
  return a
 }
 function prepare(){
  // 滚动安排今天和明天，各留足工作、吃饭和休息时间。
  const today=Math.floor(w.t/day)*day
  for(let p of P){
   if(p.dead||p.age<9)continue
   for(let date of [today,today+day]){
    if(p.plannedThrough>=date)continue
    p.plannedThrough=date
    const time=date+(p.site===42?800:1080)+Math.floor(Math.random()*70)
    if(time<w.t+60||!available(p,time)||tasks.some(a=>a.ids.includes(p.id)&&conflicts(a,time)))continue
    const recent=p.memories?.findLast(x=>w.t-x.t<day*3&&['急救','健康','约定','家庭'].includes(x.kind))
    const study=p.aim?.kind==='study'||p.job==='学生'||p.goal.includes('手艺')||p.interests.阅读>p.interests.运动
    const subject=p.aim?.subject||p.major
    let place=study?44:p.interests.自然>p.interests.运动?43:7
    let why=study?'想提高'+subject+'水平':place===43?'喜欢观察自然':'想活动一下身体'
    if(recent&&['急救','健康'].includes(recent.kind)){place=7;why=recent.msg+'，打算散步恢复体力'}
    else if(p.mood<40){place=7;why='心情低落，想出去透透气'}
    else if(p.aim?.kind==='friends'||p.aim?.kind==='help'){place=11;why=p.aim.why}
    else if(p.lastOuting===place&&p.aim?.kind!=='study'){place=11;why='上次去了'+B[p.lastOuting].name+'，这回想换个地方'}
    const task=add([p.id],time,place,place===44?'自学'+subject:outings[place],why)
    if(place===44)task.subject=subject
   }
  }
 }
 function eligible(p,q,time,place){
  return !distant(p,q,w.t)&&Number.isInteger(time)&&time>w.t&&time<=w.t+3*day&&Number.isInteger(place)&&Object.hasOwn(outings,place)&&
   [p,q].every(x=>available(x,time)&&!tasks.some(a=>a.ids.length===2&&a.ids.includes(x.id)&&conflicts(a,time)))
 }
 function proposal(p,q,invite){
  if(!invite||!Number.isInteger(invite.day)||!Number.isInteger(invite.minute)||invite.minute<0||invite.minute>=day)return
  const time=(Math.floor(w.t/day)+invite.day)*day+invite.minute,place=invite.place
  if(time>=w.t+30&&eligible(p,q,time,place))return {from:p.id,to:q.id,time,place}
 }
 function accept(p,q,offer,answer){
  if(!offer||offer.from!==q.id||offer.to!==p.id||!eligible(p,q,offer.time,offer.place))return
  const {time,place}=offer
  const a=add([q.id,p.id],time,place,outings[place],q.name+'：“'+offer.line+'”')
  a.steps.push({t:w.t,msg:p.name+'：“'+answer+'”'})
  log('约定',q.name+' 和 '+p.name+' 约好'+stamp(time)+'在'+B[place].name+'见面',q,p)
  for(const other of tasks.slice())if(other.ids.length===1&&a.ids.includes(other.ids[0])&&conflicts(other,time))
   finish(other,'取消原安排，优先赴约')
 }
 function onlineMeeting(p,q){
  for(const minute of [1160,1210,1020]){
   const offer=proposal(p,q,{day:1,minute,place:11})
   if(!offer)continue
   offer.line='想在广场当面聊聊'
   accept(q,p,offer,'我到时会来')
   return offer.time
  }
 }
 function finish(a,msg){
  const [p,q]=a.ids.map(id=>P[id])
  a.steps.push({t:w.t,msg})
  tasks.splice(tasks.indexOf(a),1)
  for(let x of [p,q])if(x){
   if(x.meeting===a.time){
    if(x.path&&x.dest===a.place&&!x.emergency&&!x.duty&&!(x.hold>w.t)){
     x.path=null;x.wait=false;x.due=w.t;x.action='行程结束'
    }
    delete x.meeting
    if(!x.dead&&!x.path&&x.action.startsWith('等待')){x.due=w.t;x.action='结束等待'}
   }
   const past=x.traces??=[]
   past.unshift(a);past.length=Math.min(6,past.length)
  }
  if(p&&q)log('约定',p.name+' 和 '+q.name+' · '+B[a.place].name+' · '+msg,p,q,a.place)
 }
 function cancel(p){
  for(const a of tasks.slice())if(a.ids.includes(p.id))finish(a,p.name+' 离世，安排取消')
 }
 function canRelease(p){
  return tasks.some(a=>a.ids.length===1&&a.ids[0]===p.id)
 }
 function release(p,msg='临时取消原安排'){
  const a=tasks.find(a=>a.ids.length===1&&a.ids[0]===p.id)
  if(!a)return false
  finish(a,msg)
  return true
 }
 function blocked(p){
  if(p.emergency||p.ill||p.health<65)return '身体不适'
  if(p.hold>w.t||p.escortRole||p.journey||p.path&&p.plan?.cost)return '另有安排'
  if(p.duty||p.mourning||p.date!=null||working(p,w.t%day,w.t))return '有事在身'
  if(p.resting||p.food<25||p.energy<12||p.action==='睡觉'||p.action==='午睡')return '需要吃饭或休息'
  if(p.stay>w.t||p.order||p.forced!=null||p.chat>w.t)return '正在忙'
 }
 function tick(){
  if(w.t%day===0)prepare()
  for(const a of tasks.slice()){
   if(w.t<a.time-travel)continue
   const people=a.ids.map(id=>P[id]),[p,q]=people
   if(people.some(x=>!x||x.dead)){finish(a,'安排取消');continue}
   const ready=[]
   for(const x of people){
    const reason=blocked(x)
    if(reason){
     if(w.t>=a.time&&!a.steps.some(s=>s.delay===x.id))a.steps.push({t:w.t,msg:x.name+' '+reason+'，暂时抽不开身',delay:x.id})
     continue
    }
    const at=!x.path&&(x.inside===a.place||x.inside==null&&outdoors.includes(a.place)&&x.at===a.place&&Math.hypot(x.x-B[a.place].x,x.y-B[a.place].y-26)<45)
    if(!at){
     if(w.t>=a.time+grace||x.path&&(x.dest===a.place||!x.plan))continue
     if(w.t<a.time-10&&w.t%10!==0)continue
     // 按真实路程、步速预留时间，过街等灯可能造成迟到。
     let length=0,last=x
     const path=walkRoute(x,B[a.place])
     if(!path.length)continue
     for(const [x1,y1] of path){length+=Math.hypot(last.x-x1,last.y-y1);last={x:x1,y:y1}}
     if(w.t<a.time-Math.ceil(length/x.pace)-18)continue
     delete x.plan
     go(x,a.place,w.t,q?'赴约 · ':'按计划前往 · ')
     x.meeting=a.time
     if(!a.steps.some(s=>s.depart===x.id))a.steps.push({t:w.t,msg:x.name+' 出发',depart:x.id})
     continue
    }
    if(w.t<a.time-15&&x.meeting!==a.time)continue
    if(a.arrivals[x.id]==null){
     a.arrivals[x.id]=w.t
     a.steps.push({t:w.t,msg:x.name+' 到达'+B[a.place].name})
    }
    x.meeting=a.time;x.due=w.t+2;x.action=q?'等待'+(x===p?q:p).name:'等待开始'+a.action
    ready.push(x)
   }
   if(w.t<a.time)continue
   if(ready.length===people.length){
    for(const x of people){
     x.action=q?'和'+(x===p?q:p).name+'一起'+a.action:a.action
     x.due=w.t+duration;x.mood=cap(x.mood+(q?6:3));x.lastOuting=a.place
     if(a.place===44){let subject=a.subject||x.major;x.skills[subject]=cap((x.skills[subject]||0)+1)}
     if(q){let other=x===p?q:p,r=relation(x,other);r.trust++;r.like=cap(r.like+2);outcome(x,other,r,w.t,true)}
    }
    finish(a,q?'两人见面，一起'+a.action+'，彼此信任 +1':'完成'+a.action+(a.place===44?'，'+(a.subject||p.major)+' +1':'，心情好转'))
   }else if(w.t>=a.time+grace){
    const absent=people.filter(x=>!ready.includes(x))
    let msg=absent.map(x=>x.name+' '+(blocked(x)||'未能及时到达')).join('，')
    if(q&&ready.length){
     const x=ready[0],y=absent[0]
     if(!y.emergency&&!y.ill&&y.health>=65){
      const r=relation(x,y);r.trust-=3;x.mood=cap(x.mood-5);outcome(x,y,r,w.t,false)
      msg+='，'+x.name+' 等到超时，信任 −3'+(r.misses>=2?'，接下来三天先不联系':'')
     }else msg+='，因病取消，不扣信任'
    }
    finish(a,msg)
   }
  }
 }
 prepare()
 return {tick,proposal,accept,cancel,onlineMeeting,canRelease,release}
}
