import {personality} from './observation.mjs'
import {circle,outlook,reserve,progress,stamp,buildings,weather,seasonOf,weekdayOf,dialogueGroupLimit,conversationScene,custodyScene} from './public/world.mjs'
import {getIndustry,inferIndustryKey,scoreCustomerFit} from './industries.mjs'
import {evaluateLocationScore} from './world_engine.mjs'
import {rulesFor,maxTokensFor} from './ai_prompts.mjs'
export const isNeedsTask=task=>/^【(?:体力不足|口渴|生存绝境|饥饿求生分析|身体不适分析|状态低落分析|邻里互助|立足困境|经营告急|创业机遇)】/.test(String(task??''))
export const AI_CATEGORIES=['dialogue','oracle','posts','dreams','needs','background','creation']
const divineTask=task=>/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))
const isDreamTask=task=>/短梦|做一个梦|梦境/.test(String(task||''))
const isCreationTask=task=>/^请为居民的创造愿望设计一个 L0 蓝图/.test(String(task||''))
export function categoryFor(task,dialogue){
 if(dialogue)return 'dialogue'
 if(divineTask(task))return 'oracle'
 if(isDreamTask(task))return 'dreams'
 if(isCreationTask(task))return 'creation'
 if(isNeedsTask(task))return 'needs'
 return 'background'
}
export function messages(p,w,history,task,target,dialogue){
 const category=categoryFor(task,dialogue)
 const identity=typeof p.prompt==='string'?p.prompt.slice(0,1200):p.name
 const q=w.people[target],r=p.rel[target]
 const custody=dialogue&&custodyScene(p,w.t)
 const scene=dialogue&&conversationScene(p,w)
 if(custody||dialogue?.ids?.length>2){
  const members=dialogue.ids.filter(id=>id!==p.id).map(id=>{
   const other=w.people[id],link=p.rel[id]
   return {id,姓名:other.name,当前行动:custody?custodyScene(other,w.t):other.action,印象:link?outlook(p,other,w.t):undefined}
  })
  const lines=(dialogue.lines||[]).map(({id,line})=>({发言者:w.people[id].name,原话:line}))
  const recall=p.memories?.filter(e=>dialogue.ids.includes(e.peer)).slice(-2).map(e=>e.msg.slice(0,85))
  return [{role:'system',content:rulesFor(custody?'custody':'group')},{role:'user',content:identity},
   {role:'user',content:JSON.stringify({时间:stamp(w.t),地点:scene.地点,现场:scene,
    服刑情况:custody?{剩余小时:Math.ceil((p.prison.until-w.t)/60),本人的罪名:p.prison.crime,
     最近管教评估:p.prison.reviews?.[0]?.msg}:undefined,
    同组:members,刚才的发言:lines,共同经历:recall,任务:task})}]
 }
 if(category==='dreams'||task.startsWith('【邻里互助】')){
  const dreams=category==='dreams'
  const state=dreams?{地点:buildings[p.inside??p.at]?.name,心情:p.mood,目标:p.goal,
   亲历:(p.memories||[]).slice(-3).map(e=>e.msg.slice(0,75)),
   感知:(p.observations||[]).slice(0,2).map(e=>[e.source,e.confidence,e.msg.slice(0,75)]),任务:task}
   :{人格:personality(p),对象:q?.name,信任:r?.trust,曾受帮助:r?.lastFavor,任务:task}
  return [{role:'system',content:rulesFor(dreams?'dreams':'neighbor')},{role:'user',content:identity},{role:'user',content:JSON.stringify(state)}]
 }
 const describeAppearance=x=>{
  if(!x)return undefined
  const hyg=(x.hygiene??80)<35?'浑身邋遢有明显异味（很久没洗澡换衣）':(x.hygiene??80)<58?'衣着略显凌乱不够清爽':'干净清爽、整洁体面'
  const wear=x.outfitStyle?`身着「${x.outfitStyle}」`:'穿着日常便装'
  const look=(x.food??80)<25?'饿得面黄肌瘦有气无力':(x.energy??80)<25?'满脸疲惫黑眼圈很重':x.ill?'脸色苍白带着病容':'精神饱满气色不错'
  const cred=(w.blacklist||[]).includes(x.id)?'法院失信黑名单':x.criminalRecord?.length?'曾有服刑案底':(x.followers?.length||0)>=15?'全城知名网红达人':'信用口碑良好'
  return {卫生与气味:hyg,穿搭形象:wear,精神气色:look,社会信用:cred}
 }
 const other=q&&{姓名:dialogue?.reason?undefined:q.name,来意:dialogue?.reason,可见行动:q.action,外在印象与信用:describeAppearance(q),关系:r&&{我的印象:outlook(p,q,w.t),信任:r.trust,好感:r.like,交谈次数:r.talks},刚听到的原话:dialogue?.last,共同经历:p.memory.filter(e=>e&&e.kind!=='心声'&&typeof e.msg==='string'&&(e.peer===q.id||e.peer==null&&e.msg.includes(q.name)&&e.msg.includes(p.name))).slice(-2).map(e=>e.msg.slice(0,85))}
 // 本轮只取少量与对方相关或最近的重要经历，控制长期运行的输入长度。
 const important=p.memories||[]
 const relevant=q?important.filter(e=>e.peer===q.id).slice(-2):[]
 const recall=[...new Set([...relevant,...important.slice(-4).reverse()])].slice(0,4)
 const plans=w.agenda?.filter(a=>a.ids.includes(p.id)).sort((a,b)=>a.time-b.time).slice(0,4).map(a=>[stamp(a.time),buildings[a.place]?.name||w.institutions?.find(i=>i.id===a.place)?.name||'拾光城',a.action,w.people[a.ids.find(id=>id!==p.id)]?.name])
 const focus=p.aim&&{目标:p.aim.title,进展:progress(p,w.people,w.t),需要:p.aim.target,原因:p.aim.why}
 const divine=/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))
 const activeEmo=p.emotions?Object.entries(p.emotions).filter(([,v])=>v>=20).map(([k,v])=>k+v).join('、'):''
 const heardNews=(w.rumors||[]).filter(u=>u.knownBy.includes(p.id)).slice(0,2).map(u=>u.msg)
 const inPrison=!!(p.prison&&p.prison.until>w.t&&!p.prison.escaped)
 const hotVideos=(w.videos||[]).filter(v=>v.isHot||v.intent==='mystery'||(v.comments?.length||0)>=3).slice(0,2).map(v=>`《${v.title}》(${v.authorName}发，${(v.caption||'').slice(0,28)})`)
 const sharedVid=!inPrison&&p.sharedVideo&&w.t-p.sharedVideo.t<480?`${p.sharedVideo.fromName}转发的《${p.sharedVideo.title}》`:undefined
 const watchedVidObj=!inPrison&&p.lastVideo&&w.t-p.lastVideo.t<240?(w.videos||[]).find(v=>v.id===p.lastVideo.id):null
 const watchedVid=!inPrison&&p.lastVideo&&w.t-p.lastVideo.t<240?`《${p.lastVideo.title}》（${p.lastVideo.authorName}发${watchedVidObj?.caption?'：'+watchedVidObj.caption.slice(0,30):''}）`:undefined
 const vp=w.videoPlatform||{}
 const isCreator=!inPrison&&((p.followers?.length||0)>=5||(p.creatorStats?.posts||0)>=2)
 const showMediaCtx=!inPrison&&(isCreator||!!watchedVid||!!sharedVid)
 const trendTags=(vp.trendingTopics||[]).filter(x=>!x.saturated).slice(0,2).map(x=>x.tag)
 const myMedia=!inPrison&&isCreator?{人设:p.creatorPersona||'普通市民',粉丝:p.followers?.length||0,今日热词:vp.hotTopicOverride||trendTags.join('、')||undefined}:undefined
 const featSpots=inPrison?undefined:(w.plots||[]).filter(l=>l.open&&!l.closed&&l.kind>=3).map(l=>{
  const ik=l.industryKey||inferIndustryKey(l.name,l.kind)
  const ind=getIndustry(ik)
  return {id:l.id,name:l.name,label:ind.label,fit:scoreCustomerFit(p,ik,w)}
 }).sort((a,b)=>b.fit-a.fit).slice(0,6).map(x=>`${x.id}${x.name}(${x.label})`).join(' ')
 const closedCount=(w.plots||[]).filter(l=>l.closed&&l.open&&l.kind>=3).length
 const loanBal=typeof p.loan==='object'&&p.loan?(p.loan.balance||0):(Number(p.loan)||0)
 const recordTxt=p.criminalRecord?.length?`曾服刑 ${p.criminalRecord.length} 次（${p.criminalRecord.slice(-2).map(r=>r.crime).join('、')}，公职禁入且求职受阻）`:undefined
 const prisonInfo=inPrison?{罪名:p.prison.crime,改造进度:(p.prison.reform||0)+'%',剩余小时:Math.max(1,Math.ceil((p.prison.until-w.t)/60)),最近管教评估:p.prison.reviews?.[0]?.msg}:undefined
 const workStyle=(p.values?.进取??50)<38||p.trait==='懒散'?'偏懒散爱摆烂（不爱干重活，穷时可能想蹭饭要钱甚至动歪脑筋）':(p.values?.进取??50)>=65?'勤快有野心（喜欢搞钱/创业做生意）':'踏实过日子（倾向找工作上班）'
 const activePolicies=(w.policies||[]).slice(-4).map(pol=>`《${pol.title}》：${(pol.desc||'').slice(0,36)}`)
 const myPlot=(w.plots||[]).find(l=>l&&l.owner===p.id&&l.open&&!l.closed&&l.kind>=3)
 const myShopLoc=myPlot?evaluateLocationScore(myPlot.x,myPlot.y,myPlot.industryKey,w,myPlot.name):null
 const cityTenders=(w.tenders||[]).filter(td=>td.status==='招标中').slice(0,2).map(td=>`${td.title}(起拍¥${td.price})`)
 const financeStatus={人生轨迹:p.lifePath||'安稳平凡',勤懒习惯:workStyle,合租室友:p.roommate!=null&&w.people?.[p.roommate]?.name?w.people[p.roommate].name:undefined,财产被没收经历:p.confiscation?.text||undefined,自己店铺地段评级:myShopLoc?`${myPlot.name}·${myShopLoc.grade}(流量系数${myShopLoc.score}x，所在${myShopLoc.zoneLabel}，周边同业${myShopLoc.sameNear}家)`:undefined,现行政府政策:activePolicies.length?activePolicies:undefined,政府当前招标项目:cityTenders.length?cityTenders:undefined,世界异象探索度:(p.awakening||0)>=25?`极高（${p.awakening}%，你深感城里怪事频发，正在怀疑自己到底是不是真人、拾光城是不是虚拟世界、头顶有没有“上帝”在注视）`:undefined,当前求生策略:p.survivalPlan||undefined,已领政府救急补贴:`${p.reliefCount||0}/3次`,银行贷款:loanBal,案底记录:recordTxt,失信黑名单:(w.blacklist||[]).includes(p.id)?'是（禁止贷款/投流）':undefined,城内可拍低价空铺:inPrison?undefined:(closedCount||undefined)}
 const prisonTaskHint=inPrison?'【你在拾光监狱服刑中，失去人身自由且没有手机，严禁说自己在外面或刷短视频，也不要填 postVideo/go/invite/actionTool。请结合你的罪名与性格，真实表达狱中心境：如懊悔反思、盘算出狱后重新做人、思念家人，或心怀怨恨打算出狱报复/另作打算。】':''
 const now={现场:scene||undefined,季节:seasonOf(w.t).name,星期:weekdayOf(w.t).name,兴趣:p.hobby||p.interests,服刑状态:prisonInfo,自媒体近况:myMedia,生存与财务:financeStatus,特色消费与约会场所:featSpots||undefined,听说的近事:inPrison?undefined:(heardNews.length?heardNews:undefined),全网热议:showMediaCtx&&hotVideos.length?hotVideos:undefined,朋友转发:sharedVid,刚刷到的视频:watchedVid,刚才的感受:divine?p.reaction:undefined,情绪状态:activeEmo||undefined,孕期:p.pregnancy?(p.pregnancy.checked?'怀孕中（已产检，预产期'+stamp(p.pregnancy.dueAt)+'）':'怀孕中（待产检，预产期'+stamp(p.pregnancy.dueAt)+'）'):undefined,生命剩余分钟:p.deathAt==null?undefined:p.deathAt-w.t,价值取向:p.values,人格倾向:personality(p),最近感知:p.observations?.filter(e=>w.t-e.t<2880).slice(0,4).map(e=>({来源:e.source,可信度:e.confidence,内容:e.msg})),上一次状态决策:p.needDecision?.status!=='思考中'?p.needDecision:undefined,正在落实的计划:p.followThrough?.tool,近期目标:focus,希望留存的生活费:reserve(p),相熟的朋友:circle(p,w.people,w.t).slice(0,4).map(x=>x.name),近期变化:p.changes?.[0]?.msg,待确认邀约:inPrison?undefined:(dialogue?.offer&&[stamp(dialogue.offer.time),buildings[dialogue.offer.place]?.name||w.institutions?.find(i=>i.id===dialogue.offer.place)?.name||'约定地点']),日程:inPrison?undefined:plans,长期记忆:recall.map(e=>stamp(e.t)+e.msg),时间:stamp(w.t),地点:inPrison?'拾光监狱（在押监舍）':(buildings[p.inside??p.at]?.name||w.institutions?.find(i=>i.id===(p.inside??p.at))?.name||'街道'),行动:p.action,年龄:p.age,职业:inPrison?'在押服刑人员（原：'+p.job+'）':p.job,技能:p.skills,学段:p.level,住所:inPrison?'拾光监狱':(p.home==null?'无固定住所':(buildings[p.home]?.name||'住宅')),身体情况:p.ill,体力:p.energy,疲劳感:p.energy<=26?'腿沉、注意力涣散，需要马上歇一会儿':p.energy<=42?'有些累，想减少活动':undefined,动机:p.reason,目标:p.goal,余额:p.cash,心情:p.mood,饱腹:p.food,天气:p.inside==null&&!inPrison?weather[w.weather]:undefined,感觉异常:p.odd,重要经历:p.key,近期:p.memory.slice(-5),交往对象:other,任务:divine?`你刚刚经历了「${p.reaction?.kind||task}」——耳边/梦中清晰浮现：「${p.reaction?.raw||''}」${p.reaction?.effectSummary?'；紧接着你真切感受到现实发生了变化：'+p.reaction.effectSummary:''}。请完全结合你的性格、道德底线（${p.moral??70}/100）、野心、现有存款（¥${Math.round(p.cash||0)}）和当下处境，深度思考这句指引或异象，写出真实的内心反应 thought，并自主决定顺从还是抗拒、是否立刻付诸行动：例如调用 actionTool:{tool:"open_shop"} 创业开店、bank_repay 还贷、rent_home 租房、find_job 求职、see_doctor 看病、dark_act 铤而走险犯罪（若你本就偏激/走投无路或被蛊惑动摇），或用 go+activity 前往指引地点，或更新 strategy 人生计划，或震撼时附 postVideo 分享奇遇（不说话 speech，不重复发钱或改寿命）。`:(task+prisonTaskHint)}
 const context=category==='needs'?{
  时间:now.时间,地点:now.地点,行动:p.action,人格:now.人格倾向,余额:p.cash,体力:Math.round(p.energy),
  饱腹:Math.round(p.food),心情:Math.round(p.mood),职业:p.job,住址编号:p.home,病况:p.ill,近期目标:focus,生活费:now.希望留存的生活费,
  正在落实的计划:p.followThrough?.tool,近期决策:now.上一次状态决策,近期回忆:now.长期记忆.slice(0,2),
  经营: /经营告急|创业机遇/.test(task)?financeStatus:undefined,任务:now.任务
 }:now
 return [{role:'system',content:rulesFor(category)},{role:'user',content:identity},...history,{role:'user',content:JSON.stringify(context)}]
}
// 对话历史只保留时间、地点、行动、对方刚说的话和上一句回复，避免每轮重复发送整份约 2KB 的状态快照。
function compactHistoryMessage(m){
 if(!m||typeof m.content!=='string')return m
 let o;try{o=JSON.parse(m.content)}catch{return m}
 if(!o||typeof o!=='object'||Array.isArray(o))return m
 if(m.role==='assistant'){
  const keep={}
  if(typeof o.speech==='string'&&o.speech.trim())keep.speech=o.speech.trim().slice(0,80)
  if(typeof o.thought==='string'&&o.thought.trim())keep.thought=o.thought.trim().slice(0,60)
  if(typeof o.finish==='boolean')keep.finish=o.finish
  if(!Object.keys(keep).length)return {role:'assistant',content:'{}'}
  return {role:'assistant',content:JSON.stringify(keep)}
 }
 if(m.role==='user'&&('时间' in o||'任务' in o)){
  const keep={时间:o.时间,地点:o.地点,行动:o.行动,任务:typeof o.任务==='string'?o.任务.slice(0,64):undefined}
  const heard=o.交往对象?.刚听到的原话||o.交往对象?.来意
  if(heard)keep.对方原话=String(heard).slice(0,80)
  if(o.刚才的感受)keep.刚才的感受=String(o.刚才的感受).slice(0,80)
  return {role:'user',content:JSON.stringify(keep)}
 }
 return {role:m.role,content:JSON.stringify(o).slice(0,480)}
}
export function cost(hit,miss,out){return (hit*.04+miss*2+out*8)/1e6}
export function brain(db,w,apply,token=process.env.DEEPSEEK_API_KEY,request=fetch){
 db.exec('CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS usage(day TEXT,person INTEGER,hit INTEGER,miss INTEGER,out INTEGER,fee REAL,pool TEXT,reason TEXT)')
 const usageCols=new Set(db.prepare('PRAGMA table_info(usage)').all().map(x=>x.name))
 if(!usageCols.has('pool'))db.exec('ALTER TABLE usage ADD COLUMN pool TEXT')
 if(!usageCols.has('reason'))db.exec('ALTER TABLE usage ADD COLUMN reason TEXT')
 const date=()=>new Date().toLocaleDateString('sv-SE')
 let maxConc=dialogueGroupLimit(w.aiDialogueConcurrency??w.aiConcurrency)
 let oracleMax=Math.max(1,Math.min(10,Number(w.aiOracleConcurrency??2)||2))
 let postMax=Math.max(1,Math.min(10,Number(w.aiPostConcurrency??2)||2))
 let backgroundMax=Math.max(1,Math.min(10,Number(w.aiBackgroundConcurrency??2)||2))
 let needsMax=Math.max(1,Math.min(10,Number(w.aiNeedsConcurrency??2)||2))
 let inFlight=0,dialogueInFlight=0,oracleInFlight=0,backgroundInFlight=0,needsInFlight=0,commentInFlight=0,error='',commentLast=0,retryAt=0,generation=0
 let postWaitAt
 const groups=new Map()
 const dialogueHistory=new WeakMap()
 const active=new Map(),lastByPool={dialogue:0,background:0,needs:0}
 let failures=0
 const ensureCategories=()=>{w.aiCategories??={};for(const key of AI_CATEGORIES)if(typeof w.aiCategories[key]!=='boolean')w.aiCategories[key]=true;return w.aiCategories}
 const categoryEnabled=key=>ensureCategories()[key]!==false
 const poolFor=(task,dialogue)=>{const cat=categoryFor(task,dialogue);return cat==='dialogue'?'dialogue':cat==='oracle'?'oracle':cat==='needs'?'needs':'background'}
 const poolBusy=pool=>pool==='oracle'?oracleInFlight:pool==='needs'?needsInFlight:pool==='background'?backgroundInFlight:dialogueInFlight
 const poolLimit=pool=>pool==='oracle'?oracleMax:pool==='needs'?needsMax:pool==='background'?backgroundMax:maxConc
 const canPool=(pool,dialogue)=>dialogue?groups.get(dialogue)===false||groups.size<maxConc:poolBusy(pool)<poolLimit(pool)
 const spotlightLimit=()=>Math.max(0,Math.round(Number(w.aiSpotlightPerHour??6)))
 function spotlightState(){
  const hour=Math.floor(w.t/60)
  if(w.aiSpotlightHour!==hour){w.aiSpotlightHour=hour;w.aiSpotlightCounts={total:0}}
  return w.aiSpotlightCounts??={total:0}
 }
 function canSpotlight(p,cat){
  if(!w.aiOptimized||cat==='dialogue'||cat==='oracle')return true
  if(!categoryEnabled(cat))return false
  const limit=spotlightLimit(),used=spotlightState().total||0
  if(used>=limit)return false
  // 梦和普通背景任务给能改变生活的决策保留最后一个小时名额。
  if(cat==='dreams'||cat==='background'){
   if(used>=Math.max(0,limit-1))return false
   if(cat==='dreams')return true
   return w.aiOnePerPersonDay===false||p?.aiBackgroundDay!==Math.floor(w.t/1440)
  }
  return w.aiOnePerPersonDay===false||p?.aiAutonomyDay!==Math.floor(w.t/1440)
 }
 function reserveSpotlight(p,cat){
  if(!w.aiOptimized||cat==='dialogue'||cat==='oracle')return {ok:true,tracked:false}
  if(!canSpotlight(p,cat))return {ok:false}
  const state=spotlightState();state.total=(state.total||0)+1;state[cat]=(state[cat]||0)+1
  const field=cat==='dreams'?null:cat==='background'?'aiBackgroundDay':'aiAutonomyDay'
  const day=Math.floor(w.t/1440),prevDay=field&&p?.[field]
  const tracked=field&&w.aiOnePerPersonDay!==false&&Number.isInteger(p?.id)
  if(tracked)p[field]=day
  return {ok:true,counts:state,field:tracked?field:null,prevDay,day}
 }
 function releaseSpotlight(p,cat,reservation){
  const {counts,field,prevDay,day}=reservation
  if(counts){
   counts.total=Math.max(0,counts.total-1)
   counts[cat]=Math.max(0,counts[cat]-1)
  }
  if(field&&p?.[field]===day){
   if(prevDay==null)delete p[field];else p[field]=prevDay
  }
 }
 function usageOverview(){
  const total={calls:0,hit:0,miss:0,output:0,fee:0},byPool={}
  for(const row of db.prepare("SELECT COALESCE(pool,'legacy') pool,count(*) calls,total(hit) hit,total(miss) miss,total(out) output,total(fee) fee FROM usage WHERE day=? GROUP BY COALESCE(pool,'legacy')").all(date())){
   const {pool,...v}=row;byPool[pool]=v
   total.calls+=v.calls;total.hit+=v.hit;total.miss+=v.miss;total.output+=v.output;total.fee+=v.fee
  }
  return {...total,byPool}
 }
 function stats(){
  return {enabled:!!token,busy:inFlight>0||commentInFlight>0,inFlight:inFlight+commentInFlight,maxConcurrency:maxConc,dialogueConcurrency:maxConc,oracleConcurrency:oracleMax,postConcurrency:postMax,backgroundConcurrency:backgroundMax,needsConcurrency:needsMax,dialogueInFlight,oracleInFlight,backgroundInFlight,needsInFlight,postInFlight:commentInFlight,error,failures,retryAt,activeRequests:[...active.values()],waiting:{dialogue:[...groups.values()].filter(b=>b===false).length,oracle:w.people.filter(p=>p.oraclePending&&!p.dead).length,posts:postWaitAt===w.t?1:0},paused:isPaused(),postsPending:commentInFlight>0,postsWaiting:postWaitAt===w.t,optimized:!!w.aiOptimized,preset:w.aiPreset||'custom',categories:{...ensureCategories()},postIntervalMinutes:Math.max(24,Number(w.aiPostIntervalMinutes??72)||72),spotlightPerHour:spotlightLimit(),spotlightUsed:w.aiSpotlightHour===Math.floor(w.t/60)?(w.aiSpotlightCounts?.total||0):0,postsEnabled:categoryEnabled('posts'),...usageOverview()}
 }
 function isPaused(){return !token||process.env.TOWN_BUDGET==='0'||w.speed>5||(!!error&&Date.now()<retryAt)}
 function setConcurrency(next){
  maxConc=dialogueGroupLimit(next)
  w.aiConcurrency=maxConc;w.aiDialogueConcurrency=maxConc
 }
 function setDialogueConcurrency(next){setConcurrency(next)}
 function setOracleConcurrency(next){oracleMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiOracleConcurrency=oracleMax;w.aiPreset='custom'}
 function setPostConcurrency(next){postMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiPostConcurrency=postMax;w.aiPreset='custom'}
 function setBackgroundConcurrency(next){backgroundMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiBackgroundConcurrency=backgroundMax;w.aiPreset='custom'}
 function setNeedsConcurrency(next){needsMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiNeedsConcurrency=needsMax;w.aiPreset='custom'}
 function setBudget(){}
 function setCategory(key,on){
  if(!AI_CATEGORIES.includes(key))return false
  ensureCategories()[key]=!!on;w.aiPreset='custom';return true
 }
 function setPreset(name){
  const presets={
   balanced:{oracle:2,post:1,background:1,needs:1,postInterval:72,spotlight:6,categories:{dialogue:true,oracle:true,posts:true,dreams:true,needs:true,background:true,creation:true}},
   immersive:{oracle:2,post:1,background:1,needs:1,postInterval:72,spotlight:8,categories:{dialogue:true,oracle:true,posts:true,dreams:true,needs:true,background:true,creation:true}},
   ultra:{oracle:2,post:1,background:1,needs:1,postInterval:144,spotlight:2,categories:{dialogue:true,oracle:true,posts:false,dreams:false,needs:false,background:false,creation:false}},
  }
  const p=presets[name];if(!p)return false
  setOracleConcurrency(p.oracle);setPostConcurrency(p.post);setBackgroundConcurrency(p.background);setNeedsConcurrency(p.needs)
  Object.assign(ensureCategories(),p.categories)
  w.aiPostIntervalMinutes=p.postInterval;w.aiSpotlightPerHour=p.spotlight;w.aiOnePerPersonDay=true;w.aiPreset=name
  return true
 }
 function available(priority=false,dialogue=null,category=priority?'oracle':'background'){
  if(!token||process.env.TOWN_BUDGET==='0'||w.speed>5)return false
  const now=Date.now()
  if(retryAt>now)return false
  // 402/错误重试阶段仅放行 1 个探针请求，成功后立刻恢复满并发
  if(dialogue)return groups.get(dialogue)===false
  return canPool(category,dialogue)&&(priority||now-(lastByPool[category]||0)>=Math.max(350,Math.round(1400/poolLimit(category))))
 }
 function reserveDialogue(dialogue){
  if(!token||!categoryEnabled('dialogue')||process.env.TOWN_BUDGET==='0'||w.speed>5||Date.now()<retryAt||groups.size>=maxConc||dialogueInFlight>=maxConc||groups.has(dialogue))return false
  groups.set(dialogue,false)
  return true
 }
 function releaseDialogue(dialogue){groups.delete(dialogue)}
 function canAsk(task,dialogue=null,p=null){
  const category=categoryFor(task,dialogue)
  if(!categoryEnabled(category)||!canSpotlight(p,category))return false
  const pool=poolFor(task,dialogue)
  return available(pool==='oracle',dialogue,pool)
 }
 async function ask(p,task,target,dialogue,priority=false){
  const isDivine=divineTask(task)
  const pri=priority||isDivine
  const category=categoryFor(task,dialogue)
  if(!categoryEnabled(category))return false
  const pool=poolFor(task,dialogue)
  if(!available(pri,dialogue,pool))return false
  const spot=reserveSpotlight(p,category)
  if(!spot.ok)return false
  // 本场短历史随对话对象一起销毁，跨场回忆由两人真正的共同经历提供。
  const stateful=category==='dialogue'
  const old=stateful?(dialogueHistory.get(dialogue)?.get(p.id)||[]):[]
  const m=messages(p,w,old,task,target,dialogue)
  const maxOut=dialogue?Math.max(480,maxTokensFor(dialogue&&custodyScene(p,w.t)?'custody':dialogue?.ids?.length>2?'group':category)):maxTokensFor(category)
  const reason=task.match(/^【([^】]+)】/)?.[1]||({dialogue:'对话',dreams:'梦境',creation:'创造蓝图',oracle:divineTask(task)?String(task).slice(0,6):'神谕',background:task.slice(0,18)}[category]||task.slice(0,18))
  const max=cost(0,Buffer.byteLength(JSON.stringify(m))+2048,maxOut)
  const current=generation
  if(dialogue)groups.set(dialogue,true)
  inFlight++
  if(pool==='oracle')oracleInFlight++
  else if(pool==='dialogue')dialogueInFlight++
  else if(pool==='needs')needsInFlight++
  else backgroundInFlight++
  if(!pri)lastByPool[pool]=Date.now()
  const requestId=Symbol()
  active.set(requestId,{person:p.id,pool,reason})
  const start=w.t,epoch=w.epoch,revision=p.revision,reaction=p.reaction,day=date()
  const reserve=db.prepare('INSERT INTO usage(day,person,hit,miss,out,fee,pool,reason) VALUES(?,?,0,0,0,?,?,?)').run(day,p.id,max,category,reason)
  try{
   let r=await request('https://api.deepseek.com/chat/completions',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({model:'deepseek-flash',messages:m,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:maxOut})})
   if(!r.ok){
    db.prepare('DELETE FROM usage WHERE rowid=?').run(reserve.lastInsertRowid)
    releaseSpotlight(p,category,spot)
    if(current!==generation)return false
    failures++
    if(r.status===402){error='DeepSeek 余额不足（HTTP 402），每 10 秒自动重试中…';retryAt=Date.now()+10000}
    else{error='DeepSeek 返回 HTTP '+r.status+'，10 秒后自动重试…';retryAt=Date.now()+10000}
    return
   }
   let data=await r.json(),u=data.usage,hit=u.prompt_cache_hit_tokens||0,miss=u.prompt_tokens-hit,out=u.completion_tokens
   if(![hit,miss,out].every(n=>Number.isInteger(n)&&n>=0))throw Error()
   db.prepare('UPDATE usage SET hit=?,miss=?,out=?,fee=? WHERE rowid=?').run(hit,miss,out,cost(hit,miss,out),reserve.lastInsertRowid)
   if(current!==generation)return false
   const choice=data.choices[0]
   if(choice.finish_reason==='length')return false
   let content=choice.message.content,obj=JSON.parse(content)
   if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error()
   error='';retryAt=0
   if(p.dead||epoch!==w.epoch||(!pri&&((!dialogue&&reaction!==p.reaction)||revision!==p.revision||w.t-start>Math.max(30,16*w.speed))))return false
   const turn=dialogue?.turn
   const accepted=apply(p,obj,target,task,dialogue)
   // 已离场或被打断的回复不能在下一次对话中变成既成事实；仅连续对话写入会话。
   if(accepted!==false&&stateful&&(turn==null||dialogue.turn>turn)&&typeof obj.speech==='string'&&obj.speech.trim()){
    const last=[m.at(-1),{role:'assistant',content}]
    if(dialogue.ids?.length===2){
     let turns=dialogueHistory.get(dialogue)
     if(!turns){turns=new Map();dialogueHistory.set(dialogue,turns)}
     turns.set(p.id,[...old,...last.map(compactHistoryMessage)].slice(-4))
    }
    const latest=JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id)?.data||'[]')
    db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?)').run(p.id,JSON.stringify([...latest,...last]))
   }
   return accepted
  }catch{if(current!==generation)return false;failures++;error='网络请求异常，10 秒后自动重试…';retryAt=Date.now()+10000}
  finally{
   active.delete(requestId)
   inFlight=Math.max(0,inFlight-1)
   if(pool==='oracle')oracleInFlight=Math.max(0,oracleInFlight-1)
   else if(pool==='dialogue')dialogueInFlight=Math.max(0,dialogueInFlight-1)
   else if(pool==='needs')needsInFlight=Math.max(0,needsInFlight-1)
   else backgroundInFlight=Math.max(0,backgroundInFlight-1)
   if(groups.has(dialogue))groups.set(dialogue,false)
  }
 }
 // 到期的帖子批次等下一空位，已开场的对话组仍使用自己的名额。
 function canComment(wait=false){
  if(!token||process.env.TOWN_BUDGET==='0'||w.speed>5||!categoryEnabled('posts'))return false
  const now=Date.now()
  if(retryAt>now)return false
  if(commentInFlight>=postMax){if(wait)postWaitAt=w.t;return false}
  if(now-commentLast<450)return false
  postWaitAt=undefined;return true
 }
 async function askPosts(topic,viewers,posts,onDone,offer){
  if(!canComment()||!viewers.length)return false
  const current=generation,epoch=w.epoch,day=date()
  const recent=w.videos||[]
  const saturated=w.videoPlatform?.saturatedTags||[]
  const lanes=['职业现场','家庭日常','邻里互助','运动健康','阅读观影','游戏电竞','手作创造','城市历史','消费观察','宠物趣事','城市文化','街头见闻']
  const laneStart=Math.floor(w.t/24)%lanes.length
  const explore=[...lanes.slice(laneStart),...lanes.slice(0,laneStart)].filter(x=>!saturated.some(tag=>tag.includes(x)||x.includes(tag))).slice(0,4)
  const styles=['具体动作开场','一句对话开场','时间地点速写','短清单','反差提问','工作现场手记']
  const recentTitles=recent.slice(0,8).map(v=>v.title)
  const blockedDrafts=(w.videoPlatform?.blockedDrafts||[]).slice(-3).map(x=>x.title)
  const payload={
   城市时间:w.t,
   选题:topic?{标题:topic.title,线索:topic.caption,目击者:topic.authorId,事件编号:topic.eventId,类型:topic.intent}:null,
   商单报价:offer,
   本批建议文风:styles[Math.floor(w.t/24)%styles.length],
   建议探索方向:explore,
   近期已用标题:recentTitles,
   饱和标签:saturated,
   饱和题材:w.videoPlatform?.saturatedTopics||[],
   已被去重拦截的草稿:blockedDrafts,
   居民:viewers.map(p=>{
     const unique=[...new Set((p.memory||[]).filter(e=>e?.msg&&!/找饮水|饿了|先吃|发软|体力|起床|准备睡觉/.test(e.msg)).map(e=>e.msg))]
     return {id:p.id,姓名:p.name,年龄:p.age,职业:p.job,性格:p.trait,爱好:p.hobby,正在:p.action,近日独特经历:(unique.length?unique:(p.memory||[]).map(e=>e.msg)).slice(-3),近24小时发帖数:recent.filter(v=>v.t>w.t-1440&&v.authorId===p.id).length}
    }),
   可阅读帖子:posts.map(v=>({id:v.id,作者:v.authorName,标签:v.tag,标题:v.title,内容:v.caption,已有评论:v.comments.slice(-2).map(c=>c.text),投流余量:v.boostLeft})),
   城市热点:w.videoPlatform?.hotTopicOverride
  }
  const sys='你负责拾光城社区帖子。依据居民经历原创发帖，并按相关性、新鲜度和真实兴趣推荐互动。线索须改写成作者第一人称见闻，不照抄标题或捏造经历；不得复用近期标题、开头、核心句式或已拦截草稿，饱和标签与建议方向仅供参考，没把握就省略post。优先写具体职业现场、地点细节、人物对话或个人发现；不要“饿了先吃口热饭/累到发软先歇会儿/合作欢迎”等万能模板，只有确有新经历才写饮食、疲劳或商单。标题12-22字，正文80-160字，自然口语，不总结大道理。每位居民最多一条互动；普通赞藏转评不会自动关注，只有明确想看、有用、想交往或恋爱时才填 follow/useful/wantMore/romanceIntent=true；线下意愿可填 meetIntent:true。评论须引用该帖具体细节且不复读，只想点赞就省略comment；事件帖可在post里填eventId。只输出JSON：{"post":{"authorId":整数,"title":"标题","caption":"正文","tag":"标签","intent":"life或business等"},"recommendations":["帖子ID"],"reactions":[{"personId":整数,"postId":"帖子ID","view":true,"like":false,"favorite":false,"share":false,"comment":"可省略","follow":false,"useful":false,"wantMore":false,"romanceIntent":false}],"followBacks":[{"authorId":整数,"viewerId":整数}]}。无新鲜素材时省略post/comment，只做推荐互动。'
  const firstPost=posts.length===0?' 若可阅读帖子为空，必须从候选居民中选一位，结合其当前行动或近事写一条普通原创 post，包含 authorId、title、caption。不虚构交易、约会或其他已发生的事实。':''
  const m=[{role:'system',content:sys+firstPost+'可为普通帖子填写 boostBudget（模拟元，0～80）和 boostTarget（all、female、couple、single、business、youth）。若有商单报价，按候选居民兴趣和店铺是否相关决定是否接单。接单时额外输出 campaign:{shopId,authorId,title,caption,boostTarget}，只用报价中的商户和候选居民，正文注明合作，不声称做过未发生的体验。推荐时结合受众与投流余量。'},{role:'user',content:JSON.stringify(payload)}]
  commentInFlight++;commentLast=Date.now()
  const requestId=Symbol()
  active.set(requestId,{person:topic?.authorId??viewers[0].id,pool:'posts',reason:topic?'社区选题':'推荐与互动'})
  try{
   const r=await request('https://api.deepseek.com/chat/completions',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({model:'deepseek-flash',messages:m,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:900})})
   if(!r.ok){
    if(current!==generation)return false
    if(r.status===402){error='DeepSeek 余额不足（HTTP 402），每 10 秒自动重试中…';retryAt=Date.now()+10000}
    else{error='DeepSeek 返回 HTTP '+r.status+'，10 秒后自动重试…';retryAt=Date.now()+10000}
    return false
   }
   let data
   try{data=await r.json()}catch{throw Object.assign(Error('invalid_response_json'),{code:'BAD_RESPONSE_JSON'})}
   if(data?.choices?.[0]?.finish_reason==='length')throw Object.assign(Error('response_truncated'),{code:'TRUNCATED'})
   const content=data?.choices?.[0]?.message?.content
   if(typeof content!=='string'||!content.trim())throw Object.assign(Error('empty_response'),{code:'EMPTY_RESPONSE'})
   const u=data.usage||{},hit=u.prompt_cache_hit_tokens||0,miss=u.prompt_tokens-hit,out=u.completion_tokens
   if(![hit,miss,out].every(n=>Number.isInteger(n)&&n>=0))throw Error()
   db.prepare('INSERT INTO usage(day,person,hit,miss,out,fee,pool,reason) VALUES(?,?,?,?,?,?,?,?)').run(day,viewers[0].id,hit,miss,out,cost(hit,miss,out),'posts',topic?'社区选题':'推荐与互动')
   if(current!==generation||epoch!==w.epoch||w.speed>5||process.env.TOWN_BUDGET==='0')return false
   let obj
   try{obj=JSON.parse(content)}catch{throw Object.assign(Error('invalid_content_json'),{code:'BAD_CONTENT_JSON'})}
   error='';retryAt=0
   onDone(obj)
   return true
  }catch(err){if(current===generation){failures++;const detail=/AbortError|TimeoutError|aborted|timeout/i.test(String(err?.name||'')+' '+String(err?.message||''))?'请求超过30秒':err?.code==='TRUNCATED'?'返回内容被截断':err?.code==='EMPTY_RESPONSE'?'模型返回为空':err?.code==='BAD_RESPONSE_JSON'||err?.code==='BAD_CONTENT_JSON'||err instanceof SyntaxError?'返回内容不是有效 JSON':'网络或接口异常';error='帖子请求异常：'+detail+'，10 秒后重试';retryAt=Date.now()+10000}return false}
  finally{active.delete(requestId);commentInFlight=Math.max(0,commentInFlight-1)}
 }
 // 旧请求仍须计费，但不应使新连接进入冷却或发出旧回复。
 function replaceKey(next){token=next;generation++;error='';retryAt=0;lastByPool.dialogue=lastByPool.background=lastByPool.needs=0;commentLast=0;postWaitAt=undefined}
 return {stats,ask,available,canAsk,reserveDialogue,releaseDialogue,canComment,askPosts,replaceKey,setBudget,setConcurrency,setDialogueConcurrency,setOracleConcurrency,setPostConcurrency,setBackgroundConcurrency,setNeedsConcurrency,setCategory,setPreset,categoryEnabled,categories:ensureCategories,isPaused}
}
