import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {brain,messages,categoryFor} from './brain.mjs'
import {create} from './sim.mjs'

const makeDb=()=>{const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE events(id INTEGER,a INTEGER,b INTEGER,kind TEXT,msg TEXT)');return db}
const reply=()=>({ok:true,json:async()=>({usage:{prompt_tokens:100,prompt_cache_hit_tokens:20,completion_tokens:8},choices:[{message:{content:'{"thought":"先看看","speech":"我在听"}'}}]})})

{
 const old=new DatabaseSync(':memory:')
 old.exec('CREATE TABLE usage(day TEXT,person INTEGER,hit INTEGER,miss INTEGER,out INTEGER,fee REAL); CREATE TABLE events(id INTEGER,a INTEGER,b INTEGER,kind TEXT,msg TEXT)')
 const model=brain(old,create(),()=>true,'local-test',async()=>reply())
 const cols=new Set(old.prepare('PRAGMA table_info(usage)').all().map(x=>x.name))
 assert.ok(cols.has('pool')&&cols.has('reason'),'旧 usage 表应自动补分池与原因列')
 assert.equal(model.stats().calls,0)
 old.close()
}

{
 // 1) 任务切片必须保留关键约束，同时让梦境/状态思考明显短于闲聊。
 const w=create(),p=w.people[0],q=w.people[1]
 const chat=messages(p,w,[],'聊近况',q.id,{ids:[p.id,q.id]})
 const dream=messages(p,w,[],'根据经历做一个短梦，梦境不代表事实')
 const needs=messages(p,w,[],'【口渴】需要喝水。请写下 thought、strategy，并考虑附近饮水点。')
 assert.ok(chat[0].content.includes('speechTone')&&chat[0].content.includes('严禁<soft>'))
 assert.ok(!dream[0].content.includes('speechTone')&&!dream[0].content.includes('{title:'))
 assert.ok(Buffer.byteLength(dream[0].content)<Buffer.byteLength(chat[0].content)*.5,'梦境提示词应少于闲聊的一半')
 assert.ok(Buffer.byteLength(needs[0].content)<Buffer.byteLength(chat[0].content)*.5,'状态思考不应带语音和发帖长规则')
 assert.equal(categoryFor('根据经历做一个短梦',undefined),'dreams')
 assert.equal(categoryFor('【口渴】需要喝水',undefined),'needs')
 assert.equal(categoryFor('请为居民的创造愿望设计一个 L0 蓝图。愿望：小灯',undefined),'creation')
 console.log('通过 · AI 任务切片：对话保留语音/邀约约束，梦境与状态思考显著缩短')
}

{
 // 2) 会话分泳道、动态输出上限、usage 分池统计。
 const w=create(),db=makeDb(),p=w.people[0],q=w.people[1]
 const bodies=[]
 const model=brain(db,w,()=>true,'local-test',async(_url,opts)=>{const body=JSON.parse(opts.body);bodies.push(body);return reply()})
 const realNow=Date.now;let fake=1_000_000;Date.now=()=>{fake+=2000;return fake}
 try{
  assert.equal(await model.ask(p,'日常自主判断'),true)
  assert.equal(await model.ask(p,'根据经历做一个短梦，梦境不代表事实'),true)
  assert.equal(await model.ask(p,'【口渴】需要喝水。只写thought和strategy'),true)
  assert.equal(await model.ask(p,'请为居民的创造愿望设计一个 L0 蓝图。愿望：小夜灯'),true)
  assert.equal(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id),undefined,'后台/梦境/状态/创造不写对话会话')
  const d={ids:[p.id,q.id]};assert.ok(model.reserveDialogue(d));assert.equal(await model.ask(p,'聊天',q.id,d),true)
  assert.ok(db.prepare('SELECT data FROM sessions WHERE id=?').get(p.id),'连续对话保存最近消息')
  assert.equal(await model.ask(p,'继续聊',q.id,d),true);model.releaseDialogue(d)
  const sentHistory=bodies.at(-1).messages.slice(2,-1)
  assert.ok(sentHistory.some(m=>m.content.includes('我在听')),'压缩历史保留上一句台词')
  assert.ok(!sentHistory.some(m=>m.content.includes('生存与财务')),'历史不再重复整份长状态快照')
  assert.ok(Buffer.byteLength(JSON.stringify(sentHistory))<1200)
  const next={ids:[p.id,w.people[2].id]}
  assert.ok(model.reserveDialogue(next))
  assert.equal(await model.ask(p,'新一场',w.people[2].id,next),true)
  model.releaseDialogue(next)
  assert.deepEqual(bodies.at(-1).messages.slice(2,-1),[],'另一位居民不应收到上一场对白')
  assert.deepEqual(bodies.map(x=>x.max_tokens),[220,120,180,420,240,240,240])
  const st=model.stats()
  assert.equal(st.byPool.background.calls,1);assert.equal(st.byPool.dreams.calls,1);assert.equal(st.byPool.creation.calls,1)
  assert.equal(st.byPool.needs.calls,1);assert.equal(st.byPool.dialogue.calls,3)
  assert.equal(st.calls,7)
 }finally{Date.now=realNow}
 db.close()
 console.log('通过 · 会话分泳道、任务级 max_tokens 与 usage 分池统计')
}

{
 // 3) 聚光灯：每游戏小时总额、每位居民每日一次，以及分类开关与预设。
 const w=create(),db=makeDb()
 Object.assign(w,{aiOptimized:true,aiSpotlightPerHour:2,aiOnePerPersonDay:true,aiPreset:'balanced',aiCategories:{dialogue:true,oracle:true,posts:true,dreams:true,needs:true,background:true,creation:true}})
 const [p,q,r]=w.people
 const model=brain(db,w,()=>true,'local-test',async()=>reply())
 const realNow=Date.now;let fake=2_000_000;Date.now=()=>{fake+=2000;return fake}
 try{
  assert.equal(await model.ask(p,'根据经历做一个短梦'),true)
  assert.equal(await model.ask(q,'本小时不再给普通背景'),false,'最后一个名额应留给影响行动的决定')
  assert.equal(await model.ask(p,'【经营告急】本人的店快关门了'),true,'同一天做过梦仍可处置经营困境')
  assert.equal(await model.ask(q,'【生存绝境】已花完本小时总额'),false)
  w.t+=60
  assert.equal(await model.ask(p,'【经营告急】当天第二次'),false,'同一居民每日保留一次重要自治额度')
  assert.equal(await model.ask(q,'【生存绝境】新一小时'),true)
  assert.equal(model.setCategory('background',false),true)
  w.t+=60
  assert.equal(await model.ask(r,'关闭分类后不再请求'),false)
  assert.equal(model.stats().categories.background,false)
  model.setDialogueConcurrency(3)
  assert.equal(model.setPreset('ultra'),true)
  const st=model.stats()
  assert.equal(st.preset,'ultra');assert.equal(st.postsEnabled,false);assert.equal(st.postIntervalMinutes,144);assert.equal(st.dialogueConcurrency,3,'省流预设不覆盖用户的对话组设置')
  assert.equal(model.canComment(),false,'极省模式关闭自动发帖')
  assert.equal(model.setPreset('balanced'),true)
  assert.equal(model.stats().postsEnabled,true)
 }finally{Date.now=realNow}
 db.close()
 console.log('通过 · AI 聚光灯、每日一次自主反思、分类开关与省流预设')
}
