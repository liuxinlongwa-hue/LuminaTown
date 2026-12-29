import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {brain,messages} from './brain.mjs'
import {create,engine} from './sim.mjs'

let seed=20261228
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

function scene(sizes,limit){
 const w=create(),calls=[],released=[],events=[]
 const ask=(p,task,target,d)=>{
  if(!d)return false
  calls.push({p,task,target,d})
  return true
 }
 ask.reserve=()=>true
 ask.release=d=>released.push(d)
 w.t=719
 w.shops[47].price=1000
 if(limit!=null)w.aiDialogueConcurrency=limit
 w.people.length=sizes.reduce((a,b)=>a+b,0)
 let offset=0
 for(const [i,n] of sizes.entries()){
  for(const p of w.people.slice(offset,offset+=n)){
   Object.assign(p,{action:'读书做笔记',age:30,inside:44+i,at:44+i,home:null,job:'自由职业',
    health:100,energy:90,food:90,hydration:100,cash:12,due:2000,hold:0,path:null,rel:{},
    bed:1380,wake:400,prison:null,journey:null,emergency:false,partner:null})
   delete p.ill
  }
 }
 const game=engine(w,e=>events.push(e),ask,true)
 game.step()
 return {w,game,calls,released,events}
}

for(const size of [3,4]){
 const {w,game,calls,released,events}=scene([size,2],1)
 const d=game.dialogue
 assert.ok(d)
 const initialRoom=d.place
 while(game.dialogue===d){
  if(d.done)break
  if(!d.waiting)game.step()
  else{
   const {p,target,task}=calls.at(-1)
   assert.ok(d.ids.includes(target))
   assert.equal(game.dialogues.length,1)
   const context=messages(p,w,[],task,target,d)
   if(d.ids.length>2){
    const state=JSON.parse(context.at(-1).content)
    assert.equal(state.同组.length,d.ids.length-1)
    assert.equal(state.刚才的发言.length,Math.min(3,d.turn))
    assert.ok(!context[0].content.includes('actionTool'))
   }
   const invited=!d.turn&&d.ids.length>2?d.ids.at(-1):undefined
   assert.ok(game.voice(p,{speech:'我刚记下第'+(d.turn+1)+'条笔记，页边有个问题。',finish:true,nextSpeaker:invited??p.id},d))
   if(invited!=null)assert.equal(d.speaker,invited,'组内点名应交给尚未发言的人')
   if(d.turn<d.ids.length)assert.equal(d.done,false,'每个人发言前不能结束')
  }
  assert.ok(w.t<790,'轮流发言应按时推进')
 }
 assert.equal(new Set(d.spoken).size,d.ids.length)
 assert.deepEqual(new Set(d.spoken),new Set(d.ids))
 assert.equal(events.filter(e=>e.kind==='AI对话').length,d.ids.length)
 assert.equal(calls.some(call=>call.d.place!==initialRoom),false)
 assert.equal(released.length,0)
 // 字幕还在时也占组名额。
 while(game.dialogue===d){
  game.step()
  assert.ok(w.t<820)
 }
 assert.equal(released[0],d)
 assert.ok(game.dialogue&&game.dialogue.place!==initialRoom)
 const sizesStarted=[d.ids.length,game.dialogue.ids.length].sort((a,b)=>a-b)
 assert.deepEqual(sizesStarted,[2,size])
 assert.ok(d.ids.every(id=>w.people[id].chatGroup==null))
}

{
 const {w,game}=scene([2,3,4])
 assert.equal(game.dialogues.length,2,'缺省允许两个组')
 assert.equal(new Set(game.dialogues.flatMap(d=>d.ids)).size,game.dialogues.reduce((n,d)=>n+d.ids.length,0))
 const d=game.dialogue,p=w.people[d.speaker]
 game.control({op:'go',id:d.ids.at(-1),v:11})
 assert.ok(!game.valid(d))
 assert.equal(game.voice(p,{speech:'这句回来晚了。'},d),false)
 assert.equal(game.dialogues.length,1)
}
{
 const {game}=scene([2,3,4,2],3)
 assert.equal(game.dialogues.length,3)
 assert.ok(game.dialogues.every(d=>d.ids.length>=2&&d.ids.length<=4))
}
{
 const db=new DatabaseSync(':memory:')
 const w=create()
 const model=brain(db,w,()=>true,'mock-only',async()=>{throw Error('unexpected request')})
 const first={},second={},third={}
 assert.ok(model.reserveDialogue(first)&&model.reserveDialogue(second))
 assert.equal(model.reserveDialogue(third),false)
 model.setDialogueConcurrency(1)
 assert.ok(model.available(false,second),'下调上限后已有组能继续接话')
 model.releaseDialogue(first)
 assert.equal(model.reserveDialogue(third),false)
 model.releaseDialogue(second)
 assert.ok(model.reserveDialogue(third))
 db.close()
}
{
 const w=create(),requests=[]
 w.people.length=2
 w.t=736
 for(const p of w.people)Object.assign(p,{age:32,health:100,energy:90,food:85,mood:70,
  job:'待业',action:'散步',at:11,inside:null,prison:{since:650,until:1300,crime:'游戏里的旧案',reform:12},
  path:null,due:9999,partner:null})
 const game=engine(w,()=>{},(p,task,target,d)=>{
  if(!d)return false
  requests.push({p,task,target,d})
  return true
 },true)
 game.step()
 const d=game.dialogue,{p,task,target}=requests.at(-1)
 assert.equal(d.custody,'拾光监狱放风区')
 const prompt=messages(p,w,[] ,task,target,d)
 const context=JSON.parse(prompt.at(-1).content)
 assert.equal(context.地点,'拾光监狱放风区','在押地点优先于入狱前留下的广场编号')
 assert.ok(context.现场.行动限制.includes('没有可自由使用的手机'))
 assert.ok(!prompt[0].content.includes('actionTool')&&!('全网热议' in context))
 assert.ok(game.voice(p,{speech:'我刚刷了短视频，外头真热闹。'},d))
 assert.equal(d.turn,0,'与在押现状矛盾的台词不给居民播放')
 assert.ok(game.voice(p,{speech:'今天放风这会儿，我头一回睡了个囫囵觉。',invite:{day:1,place:11,minute:650}},d))
 assert.equal(d.lines[0].id,p.id)
 assert.equal(d.offer,undefined)
 const q=w.people[target]
 const reply=JSON.parse(messages(q,w,[],'回复',p.id,d).at(-1).content)
 assert.equal(reply.刚才的发言[0].原话,p.bubble)
 q.prison.escort='to_hospital';q.inside=1
 assert.equal(game.valid(d),false,'押送离场后旧聊天不能继续')
 const ward=JSON.parse(messages(q,w,[],'当前处境',p.id,d).at(-1).content)
 assert.equal(ward.地点,'医院（在押就医）')
}
console.log('通过 · 2～4 人组、真实回合上下文、收尾后释放、默认 2 组、切换 1/3 组及离场、在押场景与错误台词重试')
