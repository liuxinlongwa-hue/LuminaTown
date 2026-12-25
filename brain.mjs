import {circle,outlook,reserve,progress,stamp,buildings,weather,seasonOf,weekdayOf} from './public/world.mjs'
const rules='你是小镇中一个普通人。只依据亲历与听闻做决定，不知道幕后原因。梦和传闻不是事实。用中文输出JSON，只有存在交往对象时才可输出speech，限自己的一句自然口语（不超过32字），不写姓名前缀或旁白，不代替对方回答。避免套话和反复问候。结合自己的目标和对这个人的印象决定是否继续聊。不要把数值或标签说出口。结合刚刚听见的原话、两人经历、当下行动谈一件具体的事，接住对方的问题。可以不说话，聊完时finish为true。独处时省略speech。thought可填写一句不说出口的个人感受，不写推理过程，dream仅做梦时填写，go仅需要行动时填地点编号。可以自由创造合理的个人活动，附activity短语及reason动机，如在树下画一幅画。不要假定交易成功或替他人作决定。熟人间可以邀请未来三天一起活动，speech须明确说出时间地点，并附invite对象，day为今天0明天1后天2，minute为从零点起算的分钟数，place可选7公园、11广场、43森林、44图书馆。只有接受待确认邀约时才填accept:true。无关字段省略。地点：'+buildings.map(b=>b.id+b.name).join(' ')
export function messages(p,w,history,task,target,dialogue){
 const q=w.people[target],r=p.rel[target]
 const other=q&&{姓名:dialogue?.reason?undefined:q.name,来意:dialogue?.reason,可见行动:q.action,关系:r&&{我的印象:outlook(p,q,w.t),信任:r.trust,好感:r.like,交谈次数:r.talks},刚听到的原话:dialogue?.last,共同经历:p.memory.filter(e=>e.kind!=='心声'&&e.msg.includes(q.name)&&e.msg.includes(p.name)).slice(-5)}
 // 本轮只取少量与对方相关或最近的重要经历，控制长期运行的输入长度。
 const important=p.memories||[]
 const relevant=q?important.filter(e=>e.peer===q.id).slice(-2):[]
 const recall=[...new Set([...relevant,...important.slice(-4).reverse()])].slice(0,4)
 const plans=w.agenda?.filter(a=>a.ids.includes(p.id)).sort((a,b)=>a.time-b.time).slice(0,4).map(a=>[stamp(a.time),buildings[a.place].name,a.action,w.people[a.ids.find(id=>id!==p.id)]?.name])
 const focus=p.aim&&{目标:p.aim.title,进展:progress(p,w.people,w.t),需要:p.aim.target,原因:p.aim.why}
 const divine=['回应神谕','感受托梦','梦醒回想'].includes(task)
 const activeEmo=p.emotions?Object.entries(p.emotions).filter(([,v])=>v>=20).map(([k,v])=>k+v).join('、'):''
 const heardNews=(w.rumors||[]).filter(u=>u.knownBy.includes(p.id)).slice(0,2).map(u=>u.msg)
 let now={季节:seasonOf(w.t).name,星期:weekdayOf(w.t).name,听说的近事:heardNews.length?heardNews:undefined,刚才的感受:divine?p.reaction:undefined,情绪状态:activeEmo||undefined,孕期:p.pregnancy?(p.pregnancy.checked?'怀孕中（已产检，预产期'+stamp(p.pregnancy.dueAt)+'）':'怀孕中（待产检，预产期'+stamp(p.pregnancy.dueAt)+'）'):undefined,生命剩余分钟:p.deathAt==null?undefined:p.deathAt-w.t,价值取向:p.values,近期目标:focus,希望留存的生活费:reserve(p),相熟的朋友:circle(p,w.people,w.t).slice(0,4).map(x=>x.name),近期变化:p.changes?.[0]?.msg,待确认邀约:dialogue?.offer&&[stamp(dialogue.offer.time),buildings[dialogue.offer.place].name],日程:plans,长期记忆:recall.map(e=>stamp(e.t)+e.msg),时间:stamp(w.t),地点:buildings[p.inside??p.at].name,行动:p.action,年龄:p.age,职业:p.job,技能:p.skills,学段:p.level,住所:p.home==null?'无固定住所':buildings[p.home].name,身体情况:p.ill,兴趣:p.interests,体力:p.energy,动机:p.reason,目标:p.goal,余额:p.cash,心情:p.mood,饱腹:p.food,天气:p.inside==null?weather[w.weather]:undefined,感觉异常:p.odd,重要经历:p.key,近期:p.memory.slice(-5),交往对象:other,任务:divine?task+'。上面的经历仅作情境，结合性格补充一句新的内心感受 thought，不说话，不重复发放奖励或改变寿命，梦境不是事实。':task}
 return [{role:'system',content:rules},{role:'user',content:p.prompt},...history,{role:'user',content:JSON.stringify(now)}]
}
export function cost(hit,miss,out){return (hit*.04+miss*2+out*8)/1e6}
export function brain(db,w,apply,token=process.env.DEEPSEEK_API_KEY,request=fetch){
 db.exec('CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS usage(day TEXT,person INTEGER,hit INTEGER,miss INTEGER,out INTEGER,fee REAL)')
 const date=()=>new Date().toLocaleDateString('sv-SE')
 const budget=Math.max(0,Number(process.env.TOWN_BUDGET||2)||0)
 let busy=false,error='',last=0,generation=0
 function stats(){
  return {enabled:!!token,budget,busy,error,...db.prepare('SELECT count(*) calls,total(hit) hit,total(miss) miss,total(out) output,total(fee) fee FROM usage WHERE day=?').get(date())}
 }
 function available(){return !!token&&!busy&&w.speed<=5&&Date.now()-last>=8000}
 async function ask(p,task,target,dialogue){
  if(!available())return
  const old=JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id)?.data||'[]')
  let m=messages(p,w,old,task,target,dialogue)
  if(Buffer.byteLength(JSON.stringify(m))>36000){
   let highlights=db.prepare("SELECT msg FROM events WHERE (a=? OR b=?) AND kind IN ('家庭','生死','神谕','日记','异常') ORDER BY id DESC LIMIT 12").all(p.id,p.id).reverse()
   m=messages(p,w,[{role:'user',content:'往事摘录'+JSON.stringify(highlights)},...old.slice(-4)],task,target,dialogue)
  }
  const max=cost(0,Buffer.byteLength(JSON.stringify(m))+2048,256)
  if(stats().fee+max>budget){error='预算不足，已暂停 AI 对话';return}
  const current=generation
  busy=true;last=Date.now()
  const start=w.t,epoch=w.epoch,revision=p.revision,reaction=p.reaction,day=date()
  const reserve=db.prepare('INSERT INTO usage VALUES(?,?,0,0,0,?)').run(day,p.id,max)
  try{
   let r=await request('https://api.deepseek.com/chat/completions',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({model:'deepseek-flash',messages:m,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:256})})
   if(!r.ok){if(current!==generation)return false;error='DeepSeek 返回 HTTP '+r.status+'，已暂停请求';last=Date.now()+52000;return}
   let data=await r.json(),u=data.usage,hit=u.prompt_cache_hit_tokens||0,miss=u.prompt_tokens-hit,out=u.completion_tokens
   if(![hit,miss,out].every(n=>Number.isInteger(n)&&n>=0))throw Error()
   db.prepare('UPDATE usage SET hit=?,miss=?,out=?,fee=? WHERE rowid=?').run(hit,miss,out,cost(hit,miss,out),reserve.lastInsertRowid)
   if(current!==generation)return false
   let content=data.choices[0].message.content,obj=JSON.parse(content)
   if(!obj||typeof obj!=='object')throw Error()
   error=''
   if(p.dead||(!dialogue&&reaction!==p.reaction)||epoch!==w.epoch||revision!==p.revision||w.t-start>Math.max(30,16*w.speed))return false
   const accepted=apply(p,obj,target,task,dialogue)
   // 已离场或被打断的回复不能在下一次对话中变成既成事实。
   if(accepted!==false)db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?)').run(p.id,JSON.stringify([...m.slice(2),{role:'assistant',content}]))
   return accepted
  }catch{if(current!==generation)return false;error='请求失败，已暂停 AI 对话。未知用量按预留额统计';last=Date.now()+52000}
  finally{busy=false}
 }
 // 旧请求仍须计费，但不应使新连接进入冷却或发出旧回复。
 function replaceKey(next){token=next;generation++;error='';last=0}
 return {stats,ask,available,replaceKey}
}
