import {personality} from './observation.mjs'
import {circle,outlook,reserve,progress,stamp,buildings,weather,seasonOf,weekdayOf} from './public/world.mjs'
import {getIndustry,inferIndustryKey,scoreCustomerFit} from './industries.mjs'
import {evaluateLocationScore} from './world_engine.mjs'
const rules='你是拾光城中一个真实活着的普通人。只依据亲历、记忆与听闻做决定，不知道幕后原因。梦和传闻不是事实。用中文输出JSON，只有存在交往对象时才可输出speech，限自己的一句自然口语（不超过32字），不写姓名前缀或旁白，不代替对方回答。有 speech 时可附 speechTone 可直接使用火山 Inline Tag 英文标签，AI 根据语义选择 happy、excited、bored、sad、distressed、angry、nervous、fearful、panicked、surprised、disgusted、curious、puzzled、confident、commanding、pleading、indifferent、very low pitch、soft、reassuring、low pitch、shouting、high pitch、muttering、very high pitch、weak、tired、in pain、fast、slow、very slow、very quiet、stammering、quiet、sympathetic、loud、serious、hurried、sarcastic、laughing、crying、disappointed、hopeless、desperate、whispering、thoughtful、worried，也可填对应中文语气。speech 文字中可以在情绪转折处嵌入多个官方标签，系统只保留官方标签。speechBeat 可使用 laughs、chuckles、giggles、whimpers、cries、sobs、wails、screams、scoffs、inhales、inhales deeply、gasps、exhales、exhales sharply、sighs、pants、wheezing、clears throat、coughs、grunts、groans、sniffs、sneezes、smacks lips、clicks tongue、yawns、laughing hysterically、swallows，平时省略，speech 只放要说出口的话。避免套话和反复问候。聊天时先接对方说的具体一句，用这个人平常的词直接回答。可以是半句话、一个反问或简短回应。只说此刻要说的一件事，避免每句固定用称呼、感叹或反问收尾，也不播报身份、状态、计划和大道理。口语标点只放在自然换气处。日常聊天围绕眼前的人、当下处境、工作、感情、家庭、天气、生活琐事自然交流，也会真实在意自己与对方的外在形象、卫生气味、穿搭体面度、精神气色与信用口碑——如果对方不讲卫生发臭或邋遢，你可以自然嫌弃、提醒对方去洗澡换衣、甚至背后跟别人吐槽或不愿深交；如果对方穿搭讲究、干净体面，你可以夸赞并增加好感；自己觉得邋遢或衣服寒酸时也会想洗澡或去服装店买新衣。也可以像真人一样顺嘴聊起刚刷到的有趣短视频、城里热议、新开的店或八卦奇事（聊具体视频里的事和真实感受，不要动不动把“流量密码/算法/自媒体运营”这类行话挂嘴边）。不要把数值或标签说出口。拾光城的恋爱、约会与婚姻由当事人自主选择性别和关系边界，可以是一对一、开放关系或短暂心动；已婚人士出轨开房若被查实会引发信任破裂、抓奸和舆论后果。只有当你特别想发声、吐槽、招工/寻合伙人、引流或记录奇事时，才可附postVideo对象{title,caption,tag,intent,boostBudget,boostTarget}（title不超过24字，intent可选life/business/recruit/mystery/romance/comedy/curiosity，平时省略）。当任务要求你给某条短视频写评论时，附videoComment对象{videoId,text}（自然口语不超过35字）。如果别人聊天的一句话或你刷到的视频启发了你的商机或求职念头，可顺势发recruit招募视频或调用actionTool去应聘/创业。你还可以根据自己的性格、勤懒习惯与生存处境自由选择活法并调用城市工具，附actionTool对象{tool,amount,targetId,industryKey,kind,place,zone,reason}；神谕任务中还可用 set_state 对自己真实改变 cashDelta、debt、food、energy、mood、health、moral、ill，以及 goal、trait、hobby、job、reason，数值必须合理（仅确有需要时填）：city_tender(仅市长在上午评标前提出建设，kind:0 表示住房，商铺填 industryKey，zone 可填 0 至 3，reason 写原因)、open_stall(出摊，kind 为 meal 小吃、produce 果蔬或 fortune 算命，place 为 7 公园、11 广场或 48 早市，小吃选 11 或 48)、part_time(打零工赚快钱)、find_job(踏实求职上班)、quit_job(辞职)、rent_home(租房)、bank_loan(申请贷款)、bank_repay(还贷)、open_shop(低价盘活法拍空铺或自己创业做生意)、see_doctor(去医院看病)、lend_money(借钱给朋友需targetId与amount)、beg_money(懒得干活或没钱时找熟人/路人要钱蹭饭)、call_police(报警举报)、dark_act(极度绝望/道德低落，或懒散走投无路觉得“进监狱还管三餐”时铤而走险犯罪)。做生存复盘或面临困境、或准备开店/换工作/投资/借贷前，你必须综合分析「现行政府政策」（每条政策都会真实影响全城所有人）以及「地段客流评估」（地段好坏与同类竞争直接决定店铺流量与生死，选对行业与地段才能赚钱），可附strategy短语（不超过22字）记录你接下来打算怎么活下去的个人计划。结合刚刚听见的原话、两人经历、当下行动谈一件具体的事，接住对方的问题。可以不说话，聊完时finish为true。独处时省略speech。thought可填写一句不说出口的个人真实观点或推断（不写推理过程），dream仅做梦时填写，go仅需要行动时填地点编号。可以自由创造合理的个人活动，附activity短语及reason动机，如在树下画一幅画。不要假定交易成功或替他人作决定。熟人间可以邀请未来三天一起活动，speech须明确说出时间地点，并附invite对象，day为今天0明天1后天2，minute为从零点起算的分钟数，place可选7公园、11广场、43森林、44图书馆或下方特色场所中的任意地点编号。只有接受待确认邀约时才填accept:true。无关字段省略。基础地点：'+buildings.map(b=>b.id+b.name).join(' ')
export const isNeedsTask=task=>/^【(?:体力不足|口渴|生存绝境|饥饿求生分析|身体不适分析|状态低落分析|立足困境|经营告急|创业机遇)】/.test(String(task??''))
export function messages(p,w,history,task,target,dialogue){
 const q=w.people[target],r=p.rel[target]
 const describeAppearance=x=>{
  if(!x)return undefined
  const hyg=(x.hygiene??80)<35?'浑身邋遢有明显异味（很久没洗澡换衣）':(x.hygiene??80)<58?'衣着略显凌乱不够清爽':'干净清爽、整洁体面'
  const wear=x.outfitStyle?`身着「${x.outfitStyle}」`:'穿着日常便装'
  const look=(x.food??80)<25?'饿得面黄肌瘦有气无力':(x.energy??80)<25?'满脸疲惫黑眼圈很重':x.ill?'脸色苍白带着病容':'精神饱满气色不错'
  const cred=(w.blacklist||[]).includes(x.id)?'法院失信黑名单':x.criminalRecord?.length?'曾有服刑案底':(x.followers?.length||0)>=15?'全城知名网红达人':'信用口碑良好'
  return {卫生与气味:hyg,穿搭形象:wear,精神气色:look,社会信用:cred}
 }
 const other=q&&{姓名:dialogue?.reason?undefined:q.name,来意:dialogue?.reason,可见行动:q.action,外在印象与信用:describeAppearance(q),关系:r&&{我的印象:outlook(p,q,w.t),信任:r.trust,好感:r.like,交谈次数:r.talks},刚听到的原话:dialogue?.last,共同经历:p.memory.filter(e=>e&&e.kind!=='心声'&&typeof e.msg==='string'&&e.msg.includes(q.name)&&e.msg.includes(p.name)).slice(-5)}
 // 本轮只取少量与对方相关或最近的重要经历，控制长期运行的输入长度。
 const important=p.memories||[]
 const relevant=q?important.filter(e=>e.peer===q.id).slice(-2):[]
 const recall=[...new Set([...relevant,...important.slice(-4).reverse()])].slice(0,4)
 const plans=w.agenda?.filter(a=>a.ids.includes(p.id)).sort((a,b)=>a.time-b.time).slice(0,4).map(a=>[stamp(a.time),buildings[a.place].name,a.action,w.people[a.ids.find(id=>id!==p.id)]?.name])
 const focus=p.aim&&{目标:p.aim.title,进展:progress(p,w.people,w.t),需要:p.aim.target,原因:p.aim.why}
 const divine=/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))
 const activeEmo=p.emotions?Object.entries(p.emotions).filter(([,v])=>v>=20).map(([k,v])=>k+v).join('、'):''
 const heardNews=(w.rumors||[]).filter(u=>u.knownBy.includes(p.id)).slice(0,2).map(u=>u.msg)
 const inPrison=!!(p.prison&&p.prison.until>w.t)
 const hotVideos=(w.videos||[]).filter(v=>v.isHot||v.intent==='mystery'||(v.comments?.length||0)>=3).slice(0,2).map(v=>`《${v.title}》(${v.authorName}发，${(v.caption||'').slice(0,28)})`)
 const sharedVid=!inPrison&&p.sharedVideo&&w.t-p.sharedVideo.t<480?`${p.sharedVideo.fromName}转发的《${p.sharedVideo.title}》`:undefined
 const watchedVidObj=!inPrison&&p.lastVideo&&w.t-p.lastVideo.t<240?(w.videos||[]).find(v=>v.id===p.lastVideo.id):null
 const watchedVid=!inPrison&&p.lastVideo&&w.t-p.lastVideo.t<240?`《${p.lastVideo.title}》（${p.lastVideo.authorName}发${watchedVidObj?.caption?'：'+watchedVidObj.caption.slice(0,30):''}）`:undefined
 const vp=w.videoPlatform||{}
 const isCreator=!inPrison&&((p.followers?.length||0)>=5||(p.creatorStats?.posts||0)>=2)
 const showMediaCtx=!inPrison&&(isCreator||Math.random()<0.45)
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
 let now={季节:seasonOf(w.t).name,星期:weekdayOf(w.t).name,兴趣:p.hobby||p.interests,服刑状态:prisonInfo,自媒体近况:myMedia,生存与财务:financeStatus,特色消费与约会场所:featSpots||undefined,听说的近事:inPrison?undefined:(heardNews.length?heardNews:undefined),全网热议:showMediaCtx&&hotVideos.length?hotVideos:undefined,朋友转发:sharedVid,刚刷到的视频:watchedVid,刚才的感受:divine?p.reaction:undefined,情绪状态:activeEmo||undefined,孕期:p.pregnancy?(p.pregnancy.checked?'怀孕中（已产检，预产期'+stamp(p.pregnancy.dueAt)+'）':'怀孕中（待产检，预产期'+stamp(p.pregnancy.dueAt)+'）'):undefined,生命剩余分钟:p.deathAt==null?undefined:p.deathAt-w.t,价值取向:p.values,人格倾向:personality(p),最近感知:p.observations?.filter(e=>w.t-e.t<2880).slice(0,4).map(e=>({来源:e.source,可信度:e.confidence,内容:e.msg})),上一次状态决策:p.needDecision?.status!=='思考中'?p.needDecision:undefined,近期目标:focus,希望留存的生活费:reserve(p),相熟的朋友:circle(p,w.people,w.t).slice(0,4).map(x=>x.name),近期变化:p.changes?.[0]?.msg,待确认邀约:inPrison?undefined:(dialogue?.offer&&[stamp(dialogue.offer.time),buildings[dialogue.offer.place].name]),日程:inPrison?undefined:plans,长期记忆:recall.map(e=>stamp(e.t)+e.msg),时间:stamp(w.t),地点:inPrison?'拾光监狱（在押监舍）':buildings[p.inside??p.at].name,行动:p.action,年龄:p.age,职业:inPrison?'在押服刑人员（原：'+p.job+'）':p.job,技能:p.skills,学段:p.level,住所:inPrison?'拾光监狱':(p.home==null?'无固定住所':buildings[p.home].name),身体情况:p.ill,体力:p.energy,疲劳感:p.energy<=26?'腿沉、注意力涣散，需要马上歇一会儿':p.energy<=42?'有些累，想减少活动':undefined,动机:p.reason,目标:p.goal,余额:p.cash,心情:p.mood,饱腹:p.food,天气:p.inside==null&&!inPrison?weather[w.weather]:undefined,感觉异常:p.odd,重要经历:p.key,近期:p.memory.slice(-5),交往对象:other,任务:divine?`你刚刚经历了「${p.reaction?.kind||task}」——耳边/梦中清晰浮现：「${p.reaction?.raw||''}」${p.reaction?.effectSummary?'；紧接着你真切感受到现实发生了变化：'+p.reaction.effectSummary:''}。请完全结合你的性格、道德底线（${p.moral??70}/100）、野心、现有存款（¥${Math.round(p.cash||0)}）和当下处境，深度思考这句指引或异象，写出真实的内心反应 thought，并自主决定顺从还是抗拒、是否立刻付诸行动：例如调用 actionTool:{tool:"open_shop"} 创业开店、bank_repay 还贷、rent_home 租房、find_job 求职、see_doctor 看病、dark_act 铤而走险犯罪（若你本就偏激/走投无路或被蛊惑动摇），或用 go+activity 前往指引地点，或更新 strategy 人生计划，或震撼时附 postVideo 分享奇遇（不说话 speech，不重复发钱或改寿命）。`:(task+prisonTaskHint)}
 return [{role:'system',content:rules},{role:'user',content:p.prompt},...history,{role:'user',content:JSON.stringify(now)}]
}
export function cost(hit,miss,out){return (hit*.04+miss*2+out*8)/1e6}
export function brain(db,w,apply,token=process.env.DEEPSEEK_API_KEY,request=fetch){
 db.exec('CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS usage(day TEXT,person INTEGER,hit INTEGER,miss INTEGER,out INTEGER,fee REAL)')
 const date=()=>new Date().toLocaleDateString('sv-SE')
 let maxConc=Math.max(1,Math.min(10,Number(w.aiDialogueConcurrency??w.aiConcurrency??2)||2))
 let oracleMax=Math.max(1,Math.min(10,Number(w.aiOracleConcurrency??2)||2))
 let postMax=Math.max(1,Math.min(10,Number(w.aiPostConcurrency??2)||2))
 let backgroundMax=Math.max(1,Math.min(10,Number(w.aiBackgroundConcurrency??2)||2))
 let needsMax=Math.max(1,Math.min(10,Number(w.aiNeedsConcurrency??2)||2))
 let inFlight=0,dialogueInFlight=0,oracleInFlight=0,backgroundInFlight=0,needsInFlight=0,commentInFlight=0,error='',commentLast=0,retryAt=0,generation=0
 let postWaitAt
 const groups=new Map()
 const divineTask=task=>/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))
 const active=new Map(),lastByPool={dialogue:0,background:0,needs:0}
 let failures=0
 const poolFor=(task,dialogue)=>dialogue?'dialogue':divineTask(task)?'oracle':isNeedsTask(task)?'needs':'background'
 const poolBusy=pool=>pool==='oracle'?oracleInFlight:pool==='needs'?needsInFlight:pool==='background'?backgroundInFlight:dialogueInFlight
 const poolLimit=pool=>pool==='oracle'?oracleMax:pool==='needs'?needsMax:pool==='background'?backgroundMax:maxConc
 const canPool=(pool,dialogue)=>dialogue?groups.get(dialogue)===false||groups.size<maxConc:poolBusy(pool)<poolLimit(pool)
 function stats(){
  return {enabled:!!token,busy:inFlight>0||commentInFlight>0,inFlight:inFlight+commentInFlight,maxConcurrency:maxConc,dialogueConcurrency:maxConc,oracleConcurrency:oracleMax,postConcurrency:postMax,backgroundConcurrency:backgroundMax,needsConcurrency:needsMax,dialogueInFlight,oracleInFlight,backgroundInFlight,needsInFlight,postInFlight:commentInFlight,error,failures,retryAt,activeRequests:[...active.values()],waiting:{dialogue:[...groups.values()].filter(b=>b===false).length,oracle:w.people.filter(p=>p.oraclePending&&!p.dead).length,posts:postWaitAt===w.t?1:0},paused:isPaused(),postsPending:commentInFlight>0,postsWaiting:postWaitAt===w.t,...db.prepare('SELECT count(*) calls,total(hit) hit,total(miss) miss,total(out) output,total(fee) fee FROM usage WHERE day=?').get(date())}
 }
 function isPaused(){return !token||process.env.TOWN_BUDGET==='0'||w.speed>5||(!!error&&Date.now()<retryAt)}
 function setConcurrency(next){
  maxConc=Math.max(1,Math.min(10,Math.round(Number(next)||2)))
  w.aiConcurrency=maxConc;w.aiDialogueConcurrency=maxConc
 }
 function setDialogueConcurrency(next){setConcurrency(next)}
 function setOracleConcurrency(next){oracleMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiOracleConcurrency=oracleMax}
 function setPostConcurrency(next){postMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiPostConcurrency=postMax}
 function setBackgroundConcurrency(next){backgroundMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiBackgroundConcurrency=backgroundMax}
 function setNeedsConcurrency(next){needsMax=Math.max(1,Math.min(10,Math.round(Number(next)||2)));w.aiNeedsConcurrency=needsMax}
 function setBudget(){}
 function available(priority=false,dialogue=null,category=priority?'oracle':'background'){
  if(!token||process.env.TOWN_BUDGET==='0'||w.speed>5)return false
  const now=Date.now()
  if(retryAt>now)return false
  // 402/错误重试阶段仅放行 1 个探针请求，成功后立刻恢复满并发
  if(dialogue)return groups.get(dialogue)===false
  return canPool(category,dialogue)&&(priority||now-(lastByPool[category]||0)>=Math.max(350,Math.round(1400/poolLimit(category))))
 }
 function reserveDialogue(dialogue){
  if(!available(false,null,'dialogue')||groups.size>=maxConc)return false
  groups.set(dialogue,false)
  return true
 }
 function releaseDialogue(dialogue){groups.delete(dialogue)}
 function canAsk(task,dialogue=null){
  const pool=poolFor(task,dialogue)
  return available(pool==='oracle',dialogue,pool)
 }
 async function ask(p,task,target,dialogue,priority=false){
  const isDivine=divineTask(task)
  const pri=priority||isDivine
  const pool=poolFor(task,dialogue)
  if(!available(pri,dialogue,pool))return false
  // ponytail: 保留最近两轮，长期经历由居民记忆提供；若需要更长对话，可按主题摘要。
  const history=JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id)?.data||'[]')
  const old=history.slice(-4)
  let m=messages(p,w,old,task,target,dialogue)
  if(Buffer.byteLength(JSON.stringify(m))>36000){
   let highlights=db.prepare("SELECT msg FROM events WHERE (a=? OR b=?) AND kind IN ('家庭','生死','神谕','日记','异常') ORDER BY id DESC LIMIT 12").all(p.id,p.id).reverse()
   m=messages(p,w,[{role:'user',content:'往事摘录'+JSON.stringify(highlights)},...old.slice(-4)],task,target,dialogue)
  }
  const max=cost(0,Buffer.byteLength(JSON.stringify(m))+2048,256)
  const current=generation
  if(dialogue)groups.set(dialogue,true)
  inFlight++
  if(pool==='oracle')oracleInFlight++
  else if(pool==='dialogue')dialogueInFlight++
  else if(pool==='needs')needsInFlight++
  else backgroundInFlight++
  if(!pri)lastByPool[pool]=Date.now()
  const requestId=Symbol()
  active.set(requestId,{person:p.id,pool,reason:task.match(/^【([^】]+)】/)?.[1]||task.slice(0,36)})
  const start=w.t,epoch=w.epoch,revision=p.revision,reaction=p.reaction,day=date()
  const reserve=db.prepare('INSERT INTO usage VALUES(?,?,0,0,0,?)').run(day,p.id,max)
  try{
   let r=await request('https://api.deepseek.com/chat/completions',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({model:'deepseek-flash',messages:m,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:300})})
   if(!r.ok){
    db.prepare('DELETE FROM usage WHERE rowid=?').run(reserve.lastInsertRowid)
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
   let content=data.choices[0].message.content,obj=JSON.parse(content)
   if(!obj||typeof obj!=='object')throw Error()
   error='';retryAt=0
   if(p.dead||epoch!==w.epoch||(!pri&&((!dialogue&&reaction!==p.reaction)||revision!==p.revision||w.t-start>Math.max(30,16*w.speed))))return false
   const accepted=apply(p,obj,target,task,dialogue)
   // 已离场或被打断的回复不能在下一次对话中变成既成事实。
   if(accepted!==false){
    const latest=JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id)?.data||'[]')
    db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?)').run(p.id,JSON.stringify([...latest,m.at(-1),{role:'assistant',content}]))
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
  if(!token||process.env.TOWN_BUDGET==='0'||w.speed>5)return false
  const now=Date.now()
  if(retryAt>now)return false
  if(commentInFlight>=postMax){if(wait)postWaitAt=w.t;return false}
  if(now-commentLast<450)return false
  postWaitAt=undefined;return true
 }
 async function askPosts(topic,viewers,posts,onDone,offer){
  if(!canComment()||!viewers.length)return false
  const current=generation,epoch=w.epoch,day=date()
  const payload={
   城市时间:w.t,
   选题:topic?{标题:topic.title,线索:topic.caption,目击者:topic.authorId,事件编号:topic.eventId,类型:topic.intent}:null,
   商单报价:offer,
   居民:viewers.map(p=>({id:p.id,姓名:p.name,年龄:p.age,职业:p.job,性格:p.trait,爱好:p.hobby,正在:p.action,近事:p.memory?.slice(-3).map(e=>e.msg)})),
   可阅读帖子:posts.map(v=>({id:v.id,作者:v.authorName,标签:v.tag,标题:v.title,内容:v.caption,已有评论:v.comments.slice(-2).map(c=>c.text),投流余量:v.boostLeft})),
   城市热点:w.videoPlatform?.hotTopicOverride
  }
  const sys='你负责虚拟城市拾光城的社区帖子。依据居民经历决定是否原创发帖，并依据内容相关性、新鲜度和实际兴趣推荐帖子。线索仅供参考，不照抄标题或捏造已经发生的事。分别依每位居民的身份判断是否看帖、点赞、收藏、评论或转发。普通点赞、收藏、转发、评论不会自动关注作者。如果写的是给定目击选题，可以在 post 中填该事件编号 eventId。只有居民明确想继续看作者、觉得内容对自己有用、想与作者交往或想发展恋爱关系时，才将 follow、useful、wantMore 或 romanceIntent 填 true。作者回不回关是独立决定。明确想线下见面可在 reactions 或 followBacks 填 meetIntent:true。只输出 JSON：{"post":{"authorId":整数,"title":"标题","caption":"正文","tag":"标签","intent":"life或business等"},"recommendations":["帖子ID"],"reactions":[{"personId":整数,"postId":"帖子ID","view":true,"like":false,"favorite":false,"share":false,"comment":"可省略","follow":false,"useful":false,"wantMore":false,"romanceIntent":false}],"followBacks":[{"authorId":整数,"viewerId":整数}]}。没有合适创意时省略post。每位居民最多一条互动。'
  const firstPost=posts.length===0?' 若可阅读帖子为空，必须从候选居民中选一位，结合其当前行动或近事写一条普通原创 post，包含 authorId、title、caption。不虚构交易、约会或其他已发生的事实。':''
  const m=[{role:'system',content:sys+firstPost+'可为普通帖子填写 boostBudget（模拟元，0～80）和 boostTarget（all、female、couple、single、business、youth）。若有商单报价，按候选居民兴趣和店铺是否相关决定是否接单。接单时额外输出 campaign:{shopId,authorId,title,caption,boostTarget}，只用报价中的商户和候选居民，正文注明合作，不声称做过未发生的体验。推荐时结合受众与投流余量。'},{role:'user',content:JSON.stringify(payload)}]
  commentInFlight++;commentLast=Date.now()
  const requestId=Symbol()
  active.set(requestId,{person:topic?.authorId??viewers[0].id,pool:'posts',reason:topic?'社区选题':'推荐与互动'})
  try{
   const r=await request('https://api.deepseek.com/chat/completions',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(16000),body:JSON.stringify({model:'deepseek-flash',messages:m,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:520})})
   if(!r.ok){
    if(current!==generation)return false
    if(r.status===402){error='DeepSeek 余额不足（HTTP 402），每 10 秒自动重试中…';retryAt=Date.now()+10000}
    else{error='DeepSeek 返回 HTTP '+r.status+'，10 秒后自动重试…';retryAt=Date.now()+10000}
    return false
   }
   const data=await r.json(),u=data.usage,hit=u.prompt_cache_hit_tokens||0,miss=u.prompt_tokens-hit,out=u.completion_tokens
   if(![hit,miss,out].every(n=>Number.isInteger(n)&&n>=0))throw Error()
   db.prepare('INSERT INTO usage VALUES(?,?,?,?,?,?)').run(day,viewers[0].id,hit,miss,out,cost(hit,miss,out))
   if(current!==generation||epoch!==w.epoch||w.speed>5||process.env.TOWN_BUDGET==='0')return false
   const obj=JSON.parse(data.choices[0].message.content)
   error='';retryAt=0
   onDone(obj)
   return true
  }catch{if(current===generation){failures++;error='帖子请求异常，10 秒后重试';retryAt=Date.now()+10000}return false}
  finally{active.delete(requestId);commentInFlight=Math.max(0,commentInFlight-1)}
 }
 // 旧请求仍须计费，但不应使新连接进入冷却或发出旧回复。
 function replaceKey(next){token=next;generation++;error='';retryAt=0;lastByPool.dialogue=lastByPool.background=lastByPool.needs=0;commentLast=0;postWaitAt=undefined}
 return {stats,ask,available,canAsk,reserveDialogue,releaseDialogue,canComment,askPosts,replaceKey,setBudget,setConcurrency,setDialogueConcurrency,setOracleConcurrency,setPostConcurrency,setBackgroundConcurrency,setNeedsConcurrency,isPaused}
}
