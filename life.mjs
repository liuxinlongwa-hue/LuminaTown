import {circle,progress} from './public/world.mjs'
const limit=n=>Math.max(0,Math.min(100,n))
const day=1440
export const EMOTION_KEYS=['悲痛','欣喜','焦虑','孤独','愧疚','羡慕']
export function ensureEmotions(p){
 if(!p.emotions||typeof p.emotions!=='object')p.emotions={}
 for(const k of EMOTION_KEYS)if(!Number.isFinite(p.emotions[k]))p.emotions[k]=0
 return p.emotions
}
export function feel(p,key,delta){
 if(!p||p.dead||!EMOTION_KEYS.includes(key))return 0
 const e=ensureEmotions(p)
 e[key]=Math.round(limit(e[key]+delta))
 return e[key]
}
export function topEmotion(p){
 if(!p?.emotions)return null
 let best=null
 for(const k of EMOTION_KEYS){
  const v=p.emotions[k]||0
  if(v>=25&&(!best||v>best.value))best={key:k,value:v}
 }
 return best
}
export function decayEmotions(p,people,t){
 if(!p||p.dead)return
 const e=ensureEmotions(p)
 if(e.悲痛>0)e.悲痛=Math.max(0,e.悲痛-1)
 if(e.愧疚>0)e.愧疚=Math.max(0,e.愧疚-1)
 if(e.欣喜>0)e.欣喜=Math.max(0,e.欣喜-2)
 if(e.焦虑>0)e.焦虑=Math.max(0,e.焦虑-(p.health>60&&!p.ill&&p.cash>=40?2:1))
 if(e.羡慕>0)e.羡慕=Math.max(0,e.羡慕-2)
 if(p.age>=12){
  const solo=p.partner==null&&!people.some(x=>x!==p&&!x.dead&&x.home!=null&&x.home===p.home)
  const hasFriend=circle(p,people,t).length>0
  const recentChat=Object.values(p.rel||{}).some(r=>r.lastChat>t-2*day)
  if(solo&&!hasFriend&&!recentChat)e.孤独=limit(e.孤独+2)
  else if(recentChat||!solo)e.孤独=Math.max(0,e.孤独-2)
  else if(e.孤独>0)e.孤独=Math.max(0,e.孤独-1)
 }
}

function change(p,t,key,amount,reason){
 const before=p.values[key],after=limit(before+amount)
 if(before===after)return
 p.values[key]=after
 p.changes.unshift({t,msg:reason+'，'+key+' '+before+' → '+after})
 p.changes.length=Math.min(6,p.changes.length)
}
export function support(p,q,r,t,what){
 r.note='在困难时帮过我';r.contact=t
 r.favorsOwed=Math.min(100,(r.favorsOwed??0)+1)
 r.lastFavor={t,what:what||'在困难时帮忙'}
 if(!(p.helpAfter>t)){
  change(p,t,'互助',4,q.name+' 在困难时伸出了援手')
  p.helpAfter=t+day
 }
}
export function restoreFavorHistory(w,findHelp){
 for(const p of w.people){
  if(p.dead)continue
  for(const [id,r] of Object.entries(p.rel||{})){
   const q=w.people[id]
   if(!r.favorsOwed||r.lastFavor||!q||q.dead)continue
   const event=findHelp(p.id,q.id,w.t-14*day)
   if(event)r.lastFavor={t:event.t,what:event.kind==='心理'?'在我难过时留下陪伴':'在我求助时伸出援手'}
  }
 }
}
export function outcome(p,q,r,t,met){
 r.contact=t
 if(met){
  r.note=r.misses?'后来如约见面，愿意重新信任':'上次如约见面'
  r.misses=0;delete r.avoidUntil
  change(p,t,'交往',2,'与'+q.name+' 一起度过了约定的时间')
 }else{
  r.misses=(r.misses||0)+1
  r.note='让我白等了一次'
  if(r.misses>=2){
   r.avoidUntil=t+3*day
   r.note='接连没来，想先保持距离'
   change(p,t,'交往',-4,q.name+' 连续失约')
  }
 }
}
function chooseAim(p,people,t){
 const v=p.values,choices=[],skill=p.goal.includes('厨师')?'烹饪':p.major
 const current=p.skills[skill]||0,count=circle(p,people,t).length
 if(p.age>=18&&(p.cash<220||p.goal.includes('店')&&p.cash<400)){
  const target=p.cash<90?90:p.cash<220?220:400
  choices.push({kind:'save',target,title:'攒到 '+target+' 元',why:p.cash<40?'手头紧，想给生活留点余地':'为以后的打算存钱',score:v.节俭+(p.cash<40?90:0)+(p.goal.includes('店')?50:0)})
 }
 if(current<100)choices.push({kind:'study',subject:skill,target:Math.min(100,current+5),title:'精进'+skill,why:p.job==='学生'?'想跟上学校的课程':'希望将来能靠这门手艺工作',score:v.进取+(p.job==='学生'||/手艺|厨师/.test(p.goal)?45:0)})
 if(count<4)choices.push({kind:'friends',title:'结交一位新朋友',target:count+1,why:count?'想扩大自己的朋友圈':'想找个能互相说心事的人',score:v.交往+(p.goal.includes('朋友')?50:0)})
 if(p.age>=18)choices.push({kind:'help',title:'再帮一个需要帮助的人',target:(p.helped||0)+1,why:'希望有人遇到困难时能搭把手',score:v.互助+(p.goal.includes('家人')?35:0)})
 return choices.sort((a,b)=>b.score-a.score)[0]
}
export function reflect(p,people,t,log){
 if(p.dead)return
 const first=!p.values
 if(first){
  const i=p.interests
  p.values={节俭:25+i.经营*4+(p.trait==='胆小'?20:0),进取:20+i.阅读*5+(p.trait==='勤奋'?20:0),互助:p.trait==='热心'?90:p.trait==='贪心'?15:30+i.社交*3,交往:limit(25+i.社交*6-(['内向','孤僻'].includes(p.trait)?20:0))}
  p.changes=[]
 }
 if(p.age<6)return
 if(!first&&p.reviewDay!==Math.floor(t/day)){
  const family=p.parents.map(i=>people[i]).filter(x=>x&&!x.dead)
  const poor=p.age<18&&family.length&&family.every(x=>x.cash<35)
  if(poor||p.cash<20&&(!family.length||p.age>=18)||p.starved>0){
   const key=p.trait==='勤奋'||p.interests.经营>6?'进取':'节俭'
   change(p,t,key,p.age<18?5:3,poor?'家里余钱不多':p.starved?'挨过饿':'手头只剩 '+p.cash+' 元')
  }
  // 长时间没有来往，好感渐淡，既往帮助和信任仍然保留。
  for(const [id,r] of Object.entries(p.rel)){
   if(people[id]?.dead||p.partner===+id||p.parents.includes(+id)||people[id]?.parents.includes(p.id))continue
   if(t-(r.contact??r.lastChat??t)>5*day&&r.like>0)r.like--
  }
 }
 p.reviewDay=Math.floor(t/day)
 if(p.aim&&progress(p,people,t)>=p.aim.target){
  log('成长',p.name+' 完成目标「'+p.aim.title+'」',p)
  if(p.aim.kind==='study')change(p,t,'进取',2,'自学达到了预期的水平')
  if(p.aim.kind==='save')change(p,t,'节俭',2,'积攒的钱达到了预期')
  delete p.aim
 }
 if(!p.aim||t-p.aim.start>=7*day||p.age>=18&&p.cash<20&&p.aim.kind!=='save'){
  const aim=chooseAim(p,people,t)
  if(aim)p.aim={...aim,start:t}
  else delete p.aim
 }
}
