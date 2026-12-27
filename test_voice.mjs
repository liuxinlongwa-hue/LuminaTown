import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {assignAIVoice,spokenLine,speechTone,updateVoiceSlots,voiceProfile,volcStream,synthRequest,readVoiceFrame,voiceService} from './voice.mjs'
import {dialogueGain} from './public/audio.mjs'

const p={id:0,age:12,sex:'女',trait:'好奇',x:0,y:0,inside:null,until:60,chat:60,chatWith:1,
 speechId:randomUUID(),speechAt:Date.now(),speechTone:'担心',bubble:'风有点大，你慢点走。😊',listener:1}
const q={id:1,age:72,sex:'男',x:20,y:10,inside:null,chat:60,chatWith:0}
const w={t:35,weather:0,people:[p,q]}
assert.equal(assignAIVoice({...p},'不存在').source,'默认')
const firstVoice=assignAIVoice(p,'明亮','慢','舒缓')
assert.equal(firstVoice.source,'AI')
assert.equal(assignAIVoice(p,'沉稳','快','轻快'),firstVoice)
assert.equal(firstVoice.cadence,'舒缓')
assert.ok(firstVoice.rate<0)
assert.notEqual(p.voiceProfile.speaker,voiceProfile(q).speaker)
assert.match(p.voiceProfile.description,/女性，青少年/)
assert.equal(speechTone(q,'那就好。','开心'),'开心')
assert.equal(speechTone(q,'你要去吗？','任意声音指令'),'疑问')
const line=spokenLine(w,p.speechId)
assert.equal(line.text,'风有点大，你慢点走。')
assert.equal(spokenLine(w,p.speechId,p.speechAt+16001),null)
q.path=true
assert.equal(spokenLine(w,p.speechId).p,p)
q.path=false
delete p.chatWith
delete q.chatWith
assert.equal(spokenLine(w,p.speechId).p,p)
const request=synthRequest(p.voiceProfile,line.text,p.speechTone,line.section)
const payload=JSON.parse(request.frame.subarray(8))
assert.equal(request.frame.readUInt32BE(4),request.frame.length-8)
assert.equal(payload.req_params.audio_params.sample_rate,24000)
assert.match(JSON.parse(payload.req_params.additions).context_texts[0],/关切/)
const designed=synthRequest(p.voiceProfile,line.text,'开心',line.section,'S_test')
assert.equal(designed.resource,'seed-icl-2.0')
assert.equal(JSON.parse(JSON.parse(designed.frame.subarray(8)).req_params.additions).context_texts,undefined)

const int=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
const field=b=>Buffer.concat([int(b.length),b])
const audio=Buffer.from([1,2,3,4])
const packet=(type,event,content)=>Buffer.concat([Buffer.from([0x11,type,0,0]),int(event),field(Buffer.from('session')),field(content)])
const audioFrame=packet(0xb4,352,audio)
assert.deepEqual(readVoiceFrame(audioFrame).payload,audio)
assert.equal(readVoiceFrame(packet(0x94,152,Buffer.from('{}'))).done,true)
assert.throws(()=>readVoiceFrame(audioFrame.subarray(0,-1)))
const protoError=Buffer.concat([Buffer.from([0x11,0xf0,0x10,0]),int(45001001),field(Buffer.from('{}'))])
assert.equal(readVoiceFrame(protoError).code,45001001)

class MockSocket extends EventTarget{
 readyState=0
 send(frame){
  assert.deepEqual(frame,request.frame)
  queueMicrotask(()=>{
   this.dispatchEvent(new MessageEvent('message',{data:audioFrame}))
   this.dispatchEvent(new MessageEvent('message',{data:packet(0x94,152,Buffer.from('{}'))}))
  })
 }
 close(){this.readyState=3}
}
let received
await volcStream('fake',request,{
 connect(url,{headers}){
  assert.match(url,/unidirectional\/stream$/)
  assert.equal(headers['X-Api-Resource-Id'],'seed-tts-2.0')
  assert.equal(headers['X-Api-Key'],'fake')
  const ws=new MockSocket()
  queueMicrotask(()=>{ws.readyState=1;ws.dispatchEvent(new Event('open'))})
  return ws
 },onAudio(b){received=b}
})
assert.deepEqual(received,audio)
const request3=synthRequest(p.voiceProfile,'[angry]风有点大。','担心',line.section,p.voiceProfile.speaker3)
assert.equal(request3.text,'[angry]风有点大。')
assert.equal(synthRequest(p.voiceProfile,'我慢慢来。','安慰',line.section,p.voiceProfile.speaker3,'轻笑').text,'[reassuring] [chuckles] 我慢慢来。')
assert.match(request3.voiceSettings.instructions[0],/关切.*自然换气/)
assert.ok(request3.voiceSettings.speed>=1.1&&request3.voiceSettings.speed<=1.2)
const sent=[]
class MockSocket3 extends EventTarget{
 readyState=0
 send(data){
  const m=JSON.parse(data);sent.push(m)
  const emit=o=>this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(o)}))
  if(m.event==='init')queueMicrotask(()=>emit({event:'ready'}))
  if(m.event==='close')queueMicrotask(()=>{
   emit({event:'audio',audio:audio.toString('base64')})
   emit({event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED'})
  })
 }
 close(){this.readyState=3}
}
await volcStream('fake',request3,{
 connect(url,{headers}){
  assert.equal(url,'wss://voice.cn-beijing.volces.com/api/v3/text-to-speech/'+p.voiceProfile.speaker3+'/streaming-input')
  assert.equal(headers['X-Api-Key'],'fake')
  assert.ok(!('X-Api-Resource-Id' in headers))
  const ws=new MockSocket3()
  queueMicrotask(()=>{ws.readyState=1;ws.dispatchEvent(new Event('open'))})
  return ws
 },onAudio(b){received=b}
})
assert.deepEqual(received,audio)
assert.deepEqual(sent.map(m=>m.event),['init','text','close'])
assert.equal(sent[0].language_code,'zh')
assert.equal(sent[0].output_format.sample_rate,24000)
assert.equal(sent[0].enable_inline_tag,true)
assert.equal(sent[1].content,request3.text)
assert.equal(dialogueGain(600,50),1)
assert.ok(dialogueGain(1050,150)>0&&dialogueGain(1050,150)<.5)
assert.equal(dialogueGain(1400,20),0)
assert.equal(dialogueGain(600,340),0)

let calls=0,stored='',lastRequest,waitingForAbort
const app=voiceService({read:()=>stored,write:k=>stored=k,clear:()=>stored=''},{
 stream:async(key,params,{signal,onAudio}={})=>{
  if(key==='invalid-key-sample')throw Error('denied')
  if(!params.frame&&!params.text){
   const authorized={'standard-only-sample':'seed-tts-2.0','custom-only-sample':'seed-icl-2.0','v3-enabled-sample':'doubao-seed-tts-3.0'}
   if(authorized[key]!==params.resource)throw Error('no resource')
   return
  }
  calls++
  lastRequest=params
  if(waitingForAbort)await new Promise(resolve=>{
   signal.addEventListener('abort',resolve,{once:true})
   waitingForAbort()
  })
  else onAudio(audio)
 },
 request:async()=>assert.fail('固定音色模式不能发音色设计请求')
})
assert.equal(await app.play(w,p.speechId,null,()=>assert.fail()),false)
for(const key of ['invalid-key-sample','standard-only-sample','custom-only-sample']){
 await assert.rejects(app.configure(key),{kind:'auth',message:/3\.0 未通过验证/})
}
assert.equal(stored,'')
await app.configure('v3-enabled-sample')
assert.equal(stored,'v3-enabled-sample')
assert.deepEqual([app.info().v3,app.info().standard,app.info().custom,app.info().available],[true,false,false,true])
const get=()=>app.play(w,p.speechId,null,b=>assert.deepEqual(b,audio))
assert.equal(await get(),true)
assert.equal(await get(),true)
assert.deepEqual([calls,app.info().requests,app.info().hits,app.info().completed],[1,1,1,1])
assert.equal(lastRequest.resource,'doubao-seed-tts-3.0')
assert.equal(lastRequest.speaker,p.voiceProfile.speaker3)
await assert.rejects(app.configure('standard-only-sample'),{kind:'auth'})
assert.equal(stored,'v3-enabled-sample')
assert.equal(app.info().available,true)
const assignedProfile=p.voiceProfile
delete p.voiceProfile
p.speechId=randomUUID()
const originalBubble=p.bubble
p.bubble='我到广场等你。'
let savedFallback=0
assert.equal(await app.play(w,p.speechId,null,()=>{},()=>savedFallback++),true)
assert.equal(savedFallback,1)
assert.equal(p.voiceProfile.source,'默认')
p.voiceProfile=assignedProfile
p.bubble=originalBubble
assert.throws(()=>updateVoiceSlots(w,'bad-slot'),/编号有误/)
updateVoiceSlots(w,'S_test\nS_test')
assert.equal(app.info(w).poolAvailable,1)
p.volcSpeaker='S_legacy'
p.voiceProfile={...assignedProfile}
delete p.voiceProfile.speaker3
let saves=0
assert.equal(await app.play(w,p.speechId,null,b=>assert.deepEqual(b,audio),()=>saves++),true)
assert.equal(app.info(w).poolAvailable,1)
assert.equal(saves,1)
assert.equal(p.volcSpeaker,'S_legacy')
assert.equal(lastRequest.speaker,p.voiceProfile.speaker3)
assert.match(lastRequest.speaker,/^multi_female_.+_v3_uranus_bigtts$/)
await assert.rejects(app.design(q,w.people,'S_test'),{kind:'auth',message:/固定音色/})
await assert.rejects(app.design(q,w.people,'S_existing',{existing:true}),{kind:'auth',message:/固定音色/})
assert.equal(q.volcSpeaker,undefined)
p.age=28
assert.match(p.voiceProfile.description,/青少年/)
assert.equal(await get(),true)
const ctrl=new AbortController()
p.speechId=randomUUID()
p.bubble='另一句话'
const started=new Promise(resolve=>{waitingForAbort=resolve})
const pending=app.play(w,p.speechId,ctrl.signal,()=>assert.fail())
await started
ctrl.abort()
assert.equal(await pending,false)
await app.configure('')
assert.equal(app.info().available,false)
assert.equal(await get(),false)
console.log('通过 · 3.0 事件与分片、语速与语气、历史帧兼容、固定音色、远距静音、授权、缓存及取消')
