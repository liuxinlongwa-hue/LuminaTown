import {seedEconomy} from './economy.mjs'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync,existsSync,rmSync} from 'node:fs'
import {create,engine,upgrade} from './sim.mjs'
import {remember} from './agenda.mjs'
import {restoreFavorHistory} from './life.mjs'
import {keychain} from './keychain.mjs'
import {brain,isNeedsTask} from './brain.mjs'
import {personality} from './observation.mjs'
import {publishVideo,addPostComment} from './videos.mjs'
import {getIndustry,inferIndustryKey} from './industries.mjs'
import {buildings,houseId,townMap} from './public/world.mjs'
import {updateVoiceSlots,voiceService} from './voice.mjs'
const demo=process.env.TOWN_DEMO==='1'
const file=demo?':memory:':process.env.TOWN_DB||'town.sqlite'
const offline=demo||process.env.TOWN_OFFLINE==='1',keys=keychain(file)
const speech=voiceService(offline||file===':memory:'?{read:()=>'',write(){},clear(){}}:keychain(file,'Volcengine'))
const BOOT_ID=Date.now().toString(36)
let active,pending,stored='',keyError=false,version=0
if(!offline){
 try{stored=keys.read()}catch{keyError=true}
}
function initialize(token,clearEconomy=false){
const live=!!token
const db=new DatabaseSync(file)
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS world(id INTEGER PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,t INTEGER,kind TEXT,msg TEXT,a INTEGER,b INTEGER,place INTEGER)')
db.exec('CREATE INDEX IF NOT EXISTS person_a ON events(a,id); CREATE INDEX IF NOT EXISTS person_b ON events(b,id); CREATE INDEX IF NOT EXISTS place_time ON events(place,id); CREATE INDEX IF NOT EXISTS events_kind ON events(kind,id)')
const prev=db.prepare('SELECT data FROM world WHERE id=1').get(),w=prev?JSON.parse(prev.data):create()
townMap(w.plots||[],w.skyIslands)
// 为旧存档补齐分池额度。每类模型请求只占自己的线程池。
w.aiDialogueConcurrency ??= 2
w.aiOracleConcurrency ??= 2
w.aiPostConcurrency ??= 2
w.aiBackgroundConcurrency ??= 2
w.aiNeedsConcurrency ??= 2
w.aiConcurrency ??= w.aiDialogueConcurrency
// 省 Token 默认档：旧档只迁移一次；之后可在面板切换均衡/沉浸/极省或单项开关。
if(!w.aiOptimizationVersion){
 w.aiOracleConcurrency=2;w.aiPostConcurrency=1;w.aiBackgroundConcurrency=1;w.aiNeedsConcurrency=1
 w.aiCategories={dialogue:true,oracle:true,posts:true,dreams:true,needs:true,background:true,creation:true}
 w.aiPreset='balanced';w.aiPostIntervalMinutes=72;w.aiSpotlightPerHour=6;w.aiOnePerPersonDay=true;w.aiOptimized=true;w.aiOptimizationVersion=1
}
if(!w.dialogueGroupsVersion){
 if(w.aiPreset==='balanced'&&w.aiDialogueConcurrency===1)w.aiDialogueConcurrency=w.aiConcurrency=2
 w.dialogueGroupsVersion=1
}
if(!prev&&!clearEconomy)seedEconomy(w)
w.treasurySeeded=true

const insert=db.prepare('INSERT INTO events(t,kind,msg,a,b,place) VALUES(?,?,?,?,?,?)')
const persist=db.prepare('INSERT OR REPLACE INTO world VALUES(1,?)')
const save=()=>persist.run(JSON.stringify(w))
if(w.layout!==3||!w.owners||!w.sidewalks){
 const death=db.prepare("SELECT t FROM events WHERE kind='生死' AND a=? ORDER BY id DESC LIMIT 1")
 upgrade(w,id=>death.get(id)?.t)
 save()
}
// 首次加载旧档，从有明确参与者的事件中恢复重要记忆。
if(prev&&!w.agenda){
 const past=db.prepare("SELECT t,kind,msg,a,b FROM events WHERE (a=? OR b=?) AND kind IN ('家庭','生死','交通','急救','约定','异常','求助','住房','招工','健康','神谕','教育') ORDER BY id DESC LIMIT 30")
 for(const p of w.people)for(const e of past.all(p.id,p.id).reverse())remember(p,e)
}
if(prev){
 const help=db.prepare(`SELECT t,kind FROM events WHERE a=? AND b=? AND t>=? AND
  ((kind='求助' AND instr(msg,' 给了 ')>0) OR (kind='心理' AND instr(msg,' 留下来陪伴了 ')>0))
  ORDER BY t DESC,id DESC LIMIT 1`)
 restoreFavorHistory(w,(a,b,since)=>help.get(a,b,since))
}
let activity=0,skipping=false
const askFn=(p,task,target,d,priority=false)=>{
 if(skipping||!live||w.speed>5)return false
 const isDivine=/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))
 const pri=priority||isDivine
 if(!ai.canAsk(task,d,p))return pri?'wait':false
 const epoch=w.epoch,revision=p.revision
 void ai.ask(p,task,target,d,pri).then(ok=>{
  if(isDivine&&!ok&&!p.dead)p.oraclePending={kind:task.startsWith('感受托梦')?'托梦':task.startsWith('梦醒回想')?'梦醒':'神谕',str:p.reaction?.raw||'',at:w.t}
  if(!ok&&task.startsWith('【邻里互助】')&&game.finishNeighbor(p,target))save()
  if(!ok&&task.startsWith('根据经历做一个短梦')&&w.epoch===epoch&&p.revision===revision&&game.recordDream(p))save()
  if(isNeedsTask(task)&&!task.startsWith('【邻里互助】')&&p.needDecision?.status==='思考中'){p.needDecision.status='已结束';p.needDecision.done=w.t;save()}
  if(d&&!ok&&game.dialogues.includes(d)){game.stopTalk(d);save()}
 })
 return true
}
askFn.canAsk=(p,task)=>!skipping&&live&&ai.canAsk(task,null,p)
askFn.reserve=d=>!skipping&&live&&ai.reserveDialogue(d)
askFn.release=d=>ai.releaseDialogue(d)
askFn.postsEnabled=()=>ai.categoryEnabled('posts')
if(live)askFn.posts=(topic,viewers,posts,onDone,offer)=>{
 if(skipping||ai.isPaused())return false
 if(!ai.canComment(true))return 'wait'
 void ai.askPosts(topic,viewers,posts,result=>{
  onDone(result)
  save()
 },offer).then(ok=>{if(!ok)onDone(null)},()=>onDone(null))
 return true
}
const game=engine(w,e=>insert.run(e.t,e.kind,e.msg,e.a??null,e.b??null,e.place??null),askFn,live)
const ai=brain(db,w,(p,o,target,task,d)=>{
 if(d&&!game.valid(d))return false
 if(task.startsWith('【邻里互助】')){const accepted=game.finishNeighbor(p,target,o);if(accepted)save();return accepted}
 if(isNeedsTask(task)){const accepted=game.needDecision(p,task,o);if(accepted)save();return accepted}
 if(/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||'')))delete p.oraclePending
 const turn=d?.turn
 if(d&&!game.voice(p,o,d)){
  if(!o.speech)game.think(p,o.thought,'DeepSeek')
  save();return false
 }
 if(d&&d.turn===turn)return true
 if(d&&(d.ids.length>2||d.custody)){save();return true}
 if(task.includes('短梦')){
  if(typeof o.dream!=='string'||!o.dream.trim()||!game.recordDream(p,o.dream))return false
 }else{

  const inPrison=!!(p.prison&&p.prison.until>w.t&&!p.prison.escaped)
  const prisonEscorting=!!(p.prison&&p.prison.escort==='to_hospital')
  game.think(p,o.thought,'DeepSeek')
  if(/^(回应神谕|感受托梦|梦醒回想)/.test(String(task||''))&&typeof o.thought==='string'&&o.thought.trim()){
   const aiTxt=o.thought.trim().slice(0,72)
   p.reaction={t:w.t,kind:p.reaction?.kind||'神谕',raw:p.reaction?.raw,effectSummary:p.reaction?.effectSummary,text:aiTxt}
   game.log('神谕',`🤖 ${p.name} 回应${p.reaction.kind}：「${aiTxt}」`,p,null,p.inside??p.at)
   game.aiAuto?.applyIntentFromThought(p,o.thought,o.actionTool)
  }
  if(!inPrison&&typeof o.strategy==='string'&&o.strategy.trim()){
   const st=o.strategy.trim().slice(0,26)
   if(st!==p.survivalPlan){
    p.survivalPlan=st
    p.memory?.push({t:w.t,kind:'规划',msg:'定下新求生策略：'+st})
    game.log('心声',`🧭 ${p.name} 思索后定下生存打算：「${st}」`,p,null,p.inside??p.at)
   }
  }
  if(!inPrison&&o.postVideo&&typeof o.postVideo==='object'&&typeof o.postVideo.title==='string'&&o.postVideo.title.trim()){
   const pv=o.postVideo
   const validIntents=['business','recruit','mystery','romance','comedy','curiosity','life','rescue','compete']
   const intent=validIntents.includes(pv.intent)?pv.intent:(/突然.*变|严重不符|天气预报|反常|异常|怪事|起死回生|虚拟|真人|上帝|模拟世界|世界真相/.test(pv.title)?'mystery':/招人|招聘|招募|合伙|求职|找搭档/.test(pv.title)?'recruit':/奇|异|预报|天气|避雷|吐槽/.test(pv.title)?'curiosity':/招|店|合作|优惠/.test(pv.title)?'business':/脱单|约会|恋爱|情感/.test(pv.title)?'romance':'life')
   const boostBudget=Number.isFinite(Number(pv.boostBudget))&&Number(pv.boostBudget)>0?Math.min(80,Math.round(Number(pv.boostBudget))):0
   const boostTarget=typeof pv.boostTarget==='string'?pv.boostTarget:'all'
   const ownedShopId=(w.shops||[]).findIndex(s=>s&&s.boss===p.id)
   const created=publishVideo(w,{
    authorId:p.id,authorName:p.name,authorJob:p.job,city:'拾光城',
    title:pv.title.trim().slice(0,36),
    caption:typeof pv.caption==='string'?pv.caption.trim().slice(0,180):'',
    tag:typeof pv.tag==='string'&&pv.tag.trim()?pv.tag.trim().slice(0,8):'AI原创',
    intent,
    placeId:p.inside??p.at,
    shopId:intent==='business'&&ownedShopId>=0?ownedShopId:null,
    boostBudget,
    boostTarget,
   },game.log)
   if(created){
    p.mediaSkill=Math.min(100,(p.mediaSkill??10)+5)
    game.log('短视频',`🤖 ${p.name}（AI 自主创作${created.boostBudget?` · 投流 ¥${created.boostBudget}`:''}）发布了短视频《${created.title}》！`,p,null,p.inside??p.at)
   }
  }
  if(!inPrison&&o.blueprint&&typeof target==='string'&&target.startsWith('wish-')){
   try{game.control({op:'creation_propose_ai',id:p.id,to:target,v:o.blueprint})}
   catch(err){game.log('创造',`${p.name} 的 AI 蓝图未通过安全校验，将由本地规则继续补全`,p)}
  }
  if(!inPrison&&o.videoComment){
   const target=w.videos.find(v=>v.id===o.videoComment.videoId)
   addPostComment(w,target,p,o.videoComment.text,game.log)
  }
  if((!inPrison||prisonEscorting)&&o.actionTool&&typeof o.actionTool==='object'&&typeof o.actionTool.tool==='string'){
   game.runTool(p,o.actionTool)
  }
  if(!inPrison&&(!p.resting&&p.energy>26||o.go===1)&&Number.isInteger(o.go)&&buildings[o.go]&&!(p.hold>w.t)&&p.age>=3&&(p.age>=18||![42,47].includes(o.go))&&(!houseId(o.go)||o.go===p.home)){
   p.forced=o.go
   if(typeof o.activity==='string'&&o.activity.trim())p.idea={custom:true,id:o.go,action:o.activity.slice(0,24),why:typeof o.reason==='string'?o.reason.slice(0,40):p.goal,cost:0}
  }
 }
 save();return true
},token)
if(prev)save()
if(!prev){
 if(demo){
  game.log('日常','拾光镇迎来了第一批居民。')
  w.demo=true
  for(const [id,v,x,y] of [[36,'swing',-46,-18],[37,'jump',-42,16],[38,'kick',-26,4],[41,'sit',-14,-24],[15,'fish',14,-12]]){
   Object.assign(w.people[id],{at:7,inside:null,x:buildings[7].x+x,y:buildings[7].y+y})
   game.control({op:'outing',id,v})
  }
  game.step()
 }else{
  w.speed=1
  for(const p of w.people){p.memory=[];p.memories=[]}
  if(clearEconomy){
   for(const p of w.people)p.cash=0
   for(const [id,shop] of w.shops.entries())shop.cash=id===53?3000:0
   w.insurancePool=0
  }
  db.exec('DELETE FROM events')
 }
 save()
}
let dirtyTicks=0
function transact(fn,forceSave=false){
 db.exec('BEGIN')
 const islandCount=w.skyIslands?.length
 try{fn();dirtyTicks++;if(forceSave||dirtyTicks>=5||islandCount!==w.skyIslands?.length){save();dirtyTicks=0}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
}
process.on('SIGINT',()=>{try{save()}catch{}process.exit(0)})
process.on('SIGTERM',()=>{try{save()}catch{}process.exit(0)})
let stepping=false
const tickTimer=setInterval(()=>{
 if(stepping||!w.speed||Date.now()-activity>=4000)return
 w._aiPaused=ai.isPaused()
 const total=w.speed
 if(total<=15){try{transact(()=>{for(let i=0;i<total;i++)game.step()})}catch(err){console.error('模拟步进失败：',err?.stack||err)}return}
 stepping=true
 let left=total
 const batch=()=>{
  try{
   const n=Math.min(10,left)
   transact(()=>{for(let i=0;i<n;i++)game.step()})
   left-=n
   if(left>0&&w.speed)setImmediate(batch)
   else stepping=false
  }catch{stepping=false}
 }
 batch()
},1000)
return {db,w,ai,game,save,token,destroy(){clearInterval(tickTimer);try{db.close()}catch{}},run(cmd){
  if(cmd.op==='budget'){transact(()=>ai.setBudget(cmd.v),true);return}
  if(cmd.op==='concurrency'||cmd.op==='dialogue_concurrency'){transact(()=>ai.setDialogueConcurrency(cmd.v),true);return}
  if(cmd.op==='oracle_concurrency'){transact(()=>ai.setOracleConcurrency(cmd.v),true);return}
  if(cmd.op==='post_concurrency'){transact(()=>ai.setPostConcurrency(cmd.v),true);return}
  if(cmd.op==='background_concurrency'){transact(()=>ai.setBackgroundConcurrency(cmd.v),true);return}
  if(cmd.op==='needs_concurrency'){transact(()=>ai.setNeedsConcurrency(cmd.v),true);return}
  if(cmd.op==='ai_category'){transact(()=>ai.setCategory(String(cmd.id),!!Number(cmd.v)),true);return}
  if(cmd.op==='ai_preset'){transact(()=>ai.setPreset(String(cmd.v)),true);return}
  skipping=cmd.op==='skip'||cmd.op==='birthday'
 try{transact(()=>game.control(cmd),true)}finally{skipping=false}
},touch(){activity=Date.now()}}
}
if(offline)active=initialize('')
const port=Number(process.env.PORT||(demo?18792:8787)),host='127.0.0.1:'+port
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-eval'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
 res.setHeader('Referrer-Policy','no-referrer')
 const json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
 try{
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)throw Error()
  let url=new URL(req.url,'http://'+host),path=url.pathname,params=url.searchParams
  if(path==='/setup/status'&&req.method==='GET')return json({boot:BOOT_ID,voiceApi:true,voiceConfig:speech.info(active?.w),active:!!active,offline,remembered:!!stored,keyError,saved:existsSync(file),env:!!process.env.DEEPSEEK_API_KEY,budget:Math.max(0,Number(process.env.TOWN_BUDGET||2)||0)})
  if(['/api','/setup/check','/setup/start','/voice/settings'].includes(path)&&req.method==='POST'){
   if(req.headers['content-type']!=='application/json')throw Error()
   let body='';req.setEncoding('utf8')
   for await(let s of req){body+=s;if(body.length>4096)throw Error()}
   let cmd=JSON.parse(body)
   if(path==='/voice/settings'){
    if(!active)throw Error()
    const game=active
    try{
     if(cmd.op==='design'||cmd.op==='bind'){
      await speech.design(Number.isInteger(cmd.id)?game.w.people[cmd.id]:null,game.w.people,cmd.speaker,{existing:cmd.op==='bind'})
      if(active!==game)return json({error:'世界已重开，请重新选择居民',voice:speech.info(active?.w)})
      if(game.w.voiceSlots)game.w.voiceSlots=game.w.voiceSlots.filter(slot=>slot!==cmd.speaker)
      game.save()
     }else if(cmd.op==='slots'){
      updateVoiceSlots(game.w,cmd.slots)
      game.save()
     }else if(cmd.op==='key')await speech.configure(cmd.key)
     else throw Error('语音设置无效')
     return json({ok:true,voice:speech.info(game.w)})
    }catch(err){
     return json({error:err.kind?err.message:'语音设置失败',voice:speech.info(game.w)})
    }
   }
   if(path==='/setup/check'){
    if(offline||!!active!==(cmd.replace===true))return json({error:'服务状态已变化，请刷新页面。'})
    const current=version
    const token=cmd.key||stored||process.env.DEEPSEEK_API_KEY
    if(typeof token!=='string'||!/^sk-[A-Za-z0-9_-]{12,200}$/.test(token))return json({error:'密钥格式不正确，请填写完整的 DeepSeek API Key。'})
    try{
     const reply=await fetch('https://api.deepseek.com/models',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(12000)})
     if(!reply.ok)return json({error:[401,403].includes(reply.status)?'验证未通过，请检查密钥是否有效。':'模型服务暂不可用，请稍后重试。'})
     const models=(await reply.json()).data
     if(!models?.some(m=>m.id==='deepseek-flash'))return json({error:'未找到 deepseek-flash 模型，请检查账户权限。'})
    }catch{return json({error:'无法连接 DeepSeek，检查网络后重试。'})}
    if(version!==current||!!active!==(cmd.replace===true))return json({error:'设置已变化，请刷新页面。'})
    if(cmd.key&&token!==stored){
     try{keys.write(token)}catch{return json({error:'无法写入登录钥匙串，请解锁钥匙串后重试。当前连接未更换。'})}
     stored=token;keyError=false
    }
    version++
    if(active){
     active.ai.replaceKey(token)
     return json({ok:true})
    }
    pending={token,ticket:crypto.randomUUID(),until:Date.now()+300000}
    return json({ticket:pending.ticket,remembered:!!stored})
   }
   if(path==='/setup/start'){
    if(active||!pending||pending.until<Date.now()||cmd.ticket!==pending.ticket)return json({error:'验证已过期，请刷新后重新验证。'})
    active=initialize(pending.token);pending=null
   }else if(cmd.op==='hard_reset'&&active){
    const keepToken=active.token
    active.destroy()
    if(file!==':memory:'){
     for(const f of [file,file+'-wal',file+'-shm'])try{rmSync(f,{force:true})}catch{}
    }
    active=initialize(keepToken,true)
   }else active.run(cmd)
   return json({ok:true})
  }
  if(req.method!=='GET')throw Error()
  if(path==='/'&&!active||path==='/setup'){
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return res.end(readFileSync(new URL('./public/setup.html',import.meta.url)))
  }
  if(!active&&path!=='/setup.mjs'&&path!=='/style.css'){res.writeHead(409);return res.end('Setup required')}
  const {db,w,ai,game}=active||{}
  if(path==='/voice/audio'){
   const id=params.get('id')
   if(!/^[0-9a-f-]{36}$/.test(id||'')||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')throw Error()
   const controller=new AbortController()
   const owner=active
   res.once('close',()=>controller.abort())
   await speech.play(w,id,controller.signal,chunk=>{
    if(!res.headersSent)res.setHeader('Content-Type','application/octet-stream')
    res.write(chunk)
   },()=>{if(active===owner)owner.save()})
   if(!res.headersSent)res.statusCode=204
   return res.end()
  }
  if(path==='/state'){
   active.touch()
   // 轮询地图时不传全镇的历史轨迹，只在打开个人详情时发送该人的记录。
   const person=params.get('person')
   const since=params.get('since')
   const latest=db.prepare("SELECT id FROM events WHERE kind NOT IN ('私密','心声') ORDER BY id DESC LIMIT 1").get()?.id??''
   if(since!=null&&since===String(w.t)&&params.get('ev')===String(latest)&&!person){
    return json({unchanged:true,boot:BOOT_ID,t:w.t,voiceConfig:speech.info(w),ai:{...ai.stats(),dialogue:game.dialogue?.ids,dialogues:game.dialogues?.map(d=>d.ids)||[]}})
   }
   const {legacyVideos,voiceSlots,observedEvents,...state}=w
   const plots=w.plots.map(l=>{
    if(l.kind<3)return l
    const i=getIndustry(l.industryKey||inferIndustryKey(l.name,l.kind))
    return {...l,industry:{label:i.label,mode:i.mode,product:i.product,inputs:i.inputs}}
   })
   return json({...state,plots,observation:game.dashboard(),boot:BOOT_ID,voiceConfig:speech.info(w),agenda:w.agenda.filter(a=>a.ids.some(i=>String(i)===person)),people:w.people.map(({memory,path,memories,traces,prompt,values,skills,observations,voiceProfile,...p})=>({...p,path:!!path,...(String(p.id)===person?{memories,traces,values,skills,observations,personality:personality(p),senses:p.dead?null:game.senses(w.people[p.id])}:{})})),ai:{...ai.stats(),dialogue:game.dialogue?.ids,dialogues:game.dialogues?.map(d=>d.ids)||[]},events:db.prepare("SELECT * FROM events WHERE kind NOT IN ('私密','心声') ORDER BY id DESC LIMIT 60").all()})
  }
  if(path==='/history'){
   let clauses=['id<?'],args=[Number(params.get('before')||Number.MAX_SAFE_INTEGER)]
   if(!params.get('person'))clauses.push("kind NOT IN ('私密','心声')")
   const placeVal=params.get('place'),kindVal=params.get('kind')
   if(placeVal&&!kindVal){
    if(String(placeVal)==='10')clauses.push("kind IN ('葬礼','生死','日常','对话','AI对话','异常','家庭')")
    else clauses.push("kind NOT IN ('短视频','交通','网络','神谕','天气','私密','心声')")
   }
   for(let key of ['person','other','place','kind','query'])if(params.get(key)){
    let val=params.get(key)
    if(key==='person'||key==='other'){clauses.push('(a=? OR b=?)');args.push(+val,+val)}
    else if(key==='kind'&&val==='对话')clauses.push("kind IN ('对话','AI对话')")
    else if(key==='query'){clauses.push('instr(msg,?)');args.push(val)}
    else{clauses.push(key+'=?');args.push(val)}
   }
   return json(db.prepare('SELECT * FROM events WHERE '+clauses.join(' AND ')+' ORDER BY id DESC LIMIT 80').all(...args))
  }
  if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
  const isVendor=/^\/vendor\/(three|n8ao|pixi|assets)\/[a-zA-Z0-9_./-]+\.(js|mjs|gltf|glb|bin|png|jpg)$/.test(path)&&!path.includes('..')
  if(!isVendor&&!['/','/setup.mjs','/map.mjs','/pixi_map.mjs','/three_town.mjs','/three_landscape.mjs','/three_actors.mjs','/furniture.mjs','/building_engine.mjs','/mesh.mjs','/gltf_kit.mjs','/sky_island.mjs','/geography.mjs','/audio.mjs','/actor.mjs','/village.mjs','/resident.mjs','/rooms.mjs','/blueprint.mjs','/world_maps.mjs','/street.mjs','/fishing.mjs','/app.mjs','/world.mjs','/economy.mjs','/replay_dashboard.mjs','/style.css'].includes(path)){res.writeHead(404);return res.end()}
  const mime=path==='/'?'text/html; charset=utf-8'
   :path.endsWith('.css')?'text/css; charset=utf-8'
   :path.endsWith('.png')?'image/png'
   :path.endsWith('.jpg')?'image/jpeg'
   :path.endsWith('.glb')?'model/gltf-binary'
   :path.endsWith('.gltf')?'model/gltf+json'
   :path.endsWith('.bin')?'application/octet-stream'
   :'text/javascript; charset=utf-8'
  res.setHeader('Content-Type',mime)
  if(isVendor)res.setHeader('Cache-Control','public, max-age=86400')
  res.end(readFileSync(new URL('./public'+(path==='/'?'/index.html':path),import.meta.url)))
 }catch(err){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'请求无效或操作未允许'}))}
})
server.listen(port,'127.0.0.1',()=>console.log('http://'+host))
