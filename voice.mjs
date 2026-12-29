// 豆包 WebSocket TTS，24 kHz 单声道 PCM。
import {randomUUID} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {near} from './public/world.mjs'

const host='openspeech.bytedance.com'
const standard='seed-tts-2.0', custom='seed-icl-2.0', third='doubao-seed-tts-3.0'
const thirdVoice='multi_female_chunribu_v3_uranus_bigtts'
const presets3={
 女:['multi_female_chunribu_v3_uranus_bigtts','multi_female_xiaohe_taiwan_v3_uranus_bigtts','multi_female_stokie_v3_uranus_bigtts','multi_female_lisa_v3_uranus_bigtts','multi_female_lisaamused_v3_uranus_bigtts','multi_female_dacey_v3_uranus_bigtts','multi_female_emosarah_v3_uranus_bigtts','multi_female_henandialectfemalevoicedb_1_v3_uranus_bigtts','multi_female_sichuandialectfemalevoicedb_3_v3_uranus_bigtts'],
 男:['multi_male_kailangdidi_v3_uranus_bigtts','multi_male_tim_v3_uranus_bigtts','multi_male_emompho_v3_uranus_bigtts']
}
const presets={
 女:[
  ['mengyatou','qiaopinv'],['qingchezizi','linjianvhai'],['qingxinnvsheng','shuangkuaisisi','tianmeitaozi'],
  ['wenroumama','kailangjiejie','zhixingnvsheng'],['popo']
 ],
 男:[
  ['naiqimengwa','tiancaitongsheng'],['shaonianzixin','kailangdidi'],['linjiananhai','yangguangqingnian','ruyaqingnian'],
  ['yuanboxiaoshu','gaolengchenwen','ruyayichen'],['shenyeboke','yuanboxiaoshu']
 ]
}
const delivery={
 开心:'带一点笑意，语调轻快，音量自然',
 担心:'轻声说，语气关切，重点词略有停顿',
 难过:'语调低缓、克制，留出自然停顿',
 生气:'语气有些不悦，重点词稍重，保持口语音量',
 惊讶:'语气略上扬，起句略快，随后恢复自然',
 安慰:'语气温和，稍慢一些，像在安慰眼前的人',
 犹豫:'语速略慢，短暂停顿，语气委婉',
 疑问:'像面对面聊天时自然地提问，句尾适度上扬',
 平静:'像面对面闲聊，口语自然，按标点停顿'
}
const voiceStyles={
 明亮:{description:'音色清亮，吐字清楚',rate:4,pitch:1,index:0},
 柔和:{description:'音色柔和，吐字圆润',rate:-2,pitch:0,index:1},
 沉稳:{description:'音色温厚，咬字扎实',rate:-6,pitch:-1,index:2}
}
const voicePaces={慢:-12,适中:0,快:12}
const voiceCadences={平稳:'语调平稳，句尾自然收住',轻快:'语调略上扬，重音轻巧',舒缓:'语调舒缓，断句从容'}
const slotPattern=/^S_[A-Za-z0-9_-]{4,80}$/
const inlineControlTags=new Set(['happy','excited','bored','sad','distressed','angry','nervous','fearful','panicked','surprised','disgusted','curious','puzzled','confident','commanding','pleading','indifferent','very low pitch','soft','reassuring','low pitch','shouting','high pitch','muttering','very high pitch','weak','tired','in pain','fast','slow','very slow','very quiet','stammering','quiet','sympathetic','loud','serious','hurried','sarcastic','laughing','crying','disappointed','hopeless','desperate','whispering','thoughtful','worried'])
const inlineSoundTags=new Set(['laughs','chuckles','giggles','whimpers','cries','sobs','wails','screams','scoffs','inhales','inhales deeply','gasps','exhales','exhales sharply','sighs','pants','wheezing','clears throat','coughs','grunts','groans','sniffs','sneezes','smacks lips','clicks tongue','yawns','laughing hysterically','swallows'])
const toneTags={开心:'happy',兴奋:'excited',难过:'sad',生气:'angry',紧张:'nervous',恐惧:'fearful',恐慌:'panicked',惊讶:'surprised',厌恶:'disgusted',好奇:'curious',疑惑:'puzzled',自信:'confident',命令:'commanding',恳求:'pleading',冷漠:'indifferent',耳语:'whispering',轻柔:'soft',安抚:'reassuring',大喊:'shouting',咕哝:'muttering',无力:'weak',疲惫:'tired',疼痛:'in pain',快速:'fast',慢速:'slow',极低音量:'very quiet',低音量:'quiet',同情:'sympathetic',高音量:'loud',严肃:'serious',急促:'hurried',讽刺:'sarcastic',边笑说:'laughing',边哭说:'crying',担心:'worried',失望:'disappointed',无望:'hopeless',急切:'desperate',犹豫:'thoughtful',平静:'soft',安慰:'reassuring'}
export const isInlineSoundTag=tag=>inlineSoundTags.has(String(tag||''))
export function sanitizeInlineText(text){
 const allowed=tag=>inlineControlTags.has(tag)||inlineSoundTags.has(tag)
 return String(text||'')
  .replace(/<\s*(\/?)\s*([^<>\n]{1,40}?)\s*>/g,(_,closing,raw)=>closing?'':allowed(raw.trim().toLowerCase().replace(/\s+/g,' '))?`[${raw.trim().toLowerCase().replace(/\s+/g,' ')}]`:'')
  .replace(/\[([^\]\n]{1,40})\]/g,(_,raw)=>{const tag=raw.trim().toLowerCase().replace(/\s+/g,' ');return allowed(tag)?`[${tag}]`:''})
  .replace(/<[^<>\n]{1,80}>/g,'')
}
export function plainSpeechText(text){
 return sanitizeInlineText(text).replace(/\[[^\]\n]{1,40}\]/g,'').replace(/<\/?[^<>\n]{0,40}>?/g,'').replace(/\s+/g,' ').trim()
}

export function voiceProfile(p,style,pace,cadence){
 const sex=p.sex==='女'?'女':'男', age=p.age
 const stage=age<11?0:age<18?1:age<37?2:age<65?3:4
 const pool=presets[sex][stage], brisk=/活泼|急躁|开朗|外向|好奇/.test(p.trait)
 const fromAI=typeof style==='string'&&Object.hasOwn(voiceStyles,style)
 const timbre=fromAI?style:brisk?'明亮':stage>=3?'沉稳':'柔和'
 const chosen=voiceStyles[timbre]
 const baseCadence=typeof cadence==='string'&&Object.hasOwn(voiceCadences,cadence)?cadence:brisk?'轻快':stage>=3?'舒缓':'平稳'
 const basePace=typeof pace==='string'&&Object.hasOwn(voicePaces,pace)?voicePaces[pace]:chosen.rate
 const n=(Math.imul(p.id+1,2654435761)>>>0)
 const index=fromAI?chosen.index:n+chosen.index
 const source=pool[index%pool.length],pool3=presets3[sex]
 const gender=sex==='女'?'female':'male'
 return {speaker:'zh_'+gender+'_'+source+'_uranus_bigtts',
  speaker3:pool3[index%pool3.length],
  pitch:(stage===4?-2:stage===0?1:0)+chosen.pitch+n%3-1,
  rate:(stage===4?-12:stage===0?-4:0)+basePace+n%7-3,
  timbre,cadence:baseCadence,
  source:fromAI?'AI':'默认',
  description:`${sex==='女'?'女性':'男性'}，${['儿童','青少年','青年','中年','老年'][stage]}，${chosen.description}。说普通话，像日常面对面交谈，有自然停顿。` }
}

export function assignAIVoice(p,style,pace,cadence){
 return p.voiceProfile??=voiceProfile(p,style,pace,cadence)
}

export function speechTone(p,line,tone){
 if(typeof tone==='string'&&inlineControlTags.has(tone))return tone
 if(typeof tone==='string'&&toneTags[tone])return tone
 if(/[？?]$/.test(line))return '疑问'
 const emotions=p.emotions||{}
 const top=Object.entries(emotions).sort((a,b)=>b[1]-a[1])[0]
 if(top?.[1]>=34)return ({欣喜:'开心',焦虑:'担心',悲痛:'难过',嫉妒:'生气',愧疚:'犹豫'})[top[0]]||'平静'
 return '平静'
}

export function synthRequest(profile,text,tone,section,speaker=profile.speaker,beat){
 const designed=speaker.startsWith('S_')
 const base=voiceCadences[profile.cadence]
 const style=[base,tone==='平静'?null:delivery[tone],'普通话日常口语，按语意自然换气，像面对面说话'].filter(Boolean).join('。')
 const rate=profile.rate+({开心:5,难过:-8,担心:-4,安慰:-6,犹豫:-6,惊讶:4}[tone]||0)
 const loudness=({难过:-10,担心:-5,安慰:-5,生气:6}[tone]||0)
 if(speaker.startsWith('multi_')){
  const clean=sanitizeInlineText(text),hasControl=[...inlineControlTags].some(tag=>clean.includes('['+tag+']'))
  const tag=inlineControlTags.has(tone)?tone:(toneTags[tone]||'soft')
  const sound=isInlineSoundTag(beat)?beat:({轻笑:'chuckles',叹气:'sighs',轻咳:'coughs'})[beat]
  const tags=[hasControl?null:tag,sound].filter(Boolean).map(value=>'['+value+']').join(' ')
  return {resource:third,speaker,text:(tags?tags+' ':'')+clean,
   // Seed TTS 3.0 官方 speed 范围为 0.5–2.0。城内对白保持 1.10–1.20，避免拖慢口语节奏。
   voiceSettings:{speed:Math.min(1.2,Math.max(1.1,1.14+rate/220)),volume:1+loudness/100,pitch:profile.pitch,instructions:[style]}}
 }
 const additions={
  explicit_language:'zh-cn',disable_emoji_filter:true,max_length_to_filter_parenthesis:40,section_id:section,
  post_process:{pitch:designed?0:profile.pitch}
 }
 if(!designed)additions.context_texts=[style]
 const payload={req_params:{text,speaker,audio_params:{format:'pcm',sample_rate:24000,speech_rate:Math.min(10,Math.max(0,rate)),
  loudness_rate:loudness},additions:JSON.stringify(additions)}}
 const body=Buffer.from(JSON.stringify(payload))
 const size=Buffer.alloc(4);size.writeUInt32BE(body.length)
 return {resource:designed?custom:standard,frame:Buffer.concat([Buffer.from([0x11,0x10,0x10,0]),size,body])}
}

export function readVoiceFrame(raw){
 const b=Buffer.from(raw)
 let offset=(b[0]&15)*4
 if(b[0]>>4!==1||offset<4||b.length<offset+4)throw Error('语音响应格式无效')
 const type=b[1]>>4,flag=b[1]&15
 const uint=()=>{const value=b.readUInt32BE(offset);offset+=4;return value}
 const bytes=()=>{const size=uint();if(size>b.length-offset)throw Error('语音响应不完整');const value=b.subarray(offset,offset+size);offset+=size;return value}
 let code,event
 if(type===15)code=uint()
 else if(flag===1||flag===3)uint()
 if(flag===4){event=uint();if(event>=50)bytes()}
 let payload=bytes()
 if(offset!==b.length)throw Error('语音响应含多余数据')
 if((b[2]&15)===1)payload=gunzipSync(payload,{maxOutputLength:960000})
 return {code,event,audio:type===11||event===352,payload,done:event===152||event===359||flag===2||flag===3}
}

function errorWith(message,kind='service'){
 return Object.assign(new Error(message),{kind})
}

export function volcStream(key,request,options={}){
 return request?.resource===third?volcStream3(key,request,options):volcStream2(key,request,options)
}

function volcStream3(key,request,{signal,onAudio=()=>{},connect=(url,options)=>new WebSocket(url,options)}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(errorWith('语音已取消','cancel'))
  const speaker=encodeURIComponent(request.speaker||thirdVoice)
  const socket=connect('wss://voice.cn-beijing.volces.com/api/v3/text-to-speech/'+speaker+'/streaming-input',{
   headers:{'X-Api-Key':key,'X-Request-Id':randomUUID()}
  })
  const timeout=setTimeout(()=>finish(errorWith('火山语音 3.0 响应超时')),15000)
  let settled=false,ready=false,received=false
  const send=message=>socket.send(JSON.stringify(message))
  function finish(err){
   if(settled)return
   settled=true;clearTimeout(timeout)
   signal?.removeEventListener('abort',abort)
   if(socket.readyState<2)socket.close()
   if(err)reject(err);else resolve()
  }
  function abort(){finish(errorWith('语音已取消','cancel'))}
  signal?.addEventListener('abort',abort,{once:true})
  socket.addEventListener('open',()=>{
   try{send({event:'init',model_id:third,language_code:'zh',enable_inline_tag:true,
    output_format:{format:'pcm',sample_rate:24000},voice_settings:request.voiceSettings})}
   catch{finish(errorWith('火山语音 3.0 初始化失败'))}
  })
  socket.addEventListener('message',({data})=>{
   if(settled)return
   try{
    const m=JSON.parse(data)
    if(m.event==='ready'&&!ready){
     ready=true
     if(!request.text)return finish()
     send({event:'text',content:request.text})
     send({event:'close'})
    }else if(m.event==='audio'&&m.audio){
     received=true;onAudio(Buffer.from(m.audio,'base64'))
    }else if(m.event==='final'&&m.reason==='TTS_STREAM_FINAL_REASON_CLOSED'){
     finish(received?undefined:errorWith('火山语音 3.0 未返回音频'))
    }else if(m.event==='error'){
     const detail=[m.error?.type,m.error?.code,m.error?.message].join(' ')
     const denied=/unauthori[sz]ed|forbidden|permission|auth|api.?key|quota|insufficient|余额|权限/i.test(detail)
     finish(errorWith('火山语音 3.0 拒绝请求',denied?'auth':'service'))
    }
   }catch{finish(errorWith('火山语音 3.0 响应格式无效'))}
  })
  socket.addEventListener('error',()=>finish(errorWith('火山语音 3.0 连接未通过')))
  socket.addEventListener('close',()=>finish(errorWith('火山语音 3.0 连接提前关闭')))
 })
}

function volcStream2(key,request,{signal,onAudio=()=>{},connect=(url,options)=>new WebSocket(url,options)}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(errorWith('语音已取消','cancel'))
  const socket=connect('wss://'+host+'/api/v3/tts/unidirectional/stream',{
   headers:{'X-Api-Key':key,'X-Api-Resource-Id':request?.resource||standard,'X-Api-Request-Id':randomUUID()}
  })
  socket.binaryType='arraybuffer'
  let settled=false,opened=false,received=false
  let timeout=setTimeout(()=>finish(errorWith('火山语音响应超时')),10000)
  function finish(err){
   if(settled)return
   settled=true;clearTimeout(timeout)
   signal?.removeEventListener('abort',abort)
   if(socket.readyState<2)socket.close()
   if(err)reject(err);else resolve()
  }
  function abort(){finish(errorWith('语音已取消','cancel'))}
  signal?.addEventListener('abort',abort,{once:true})
  socket.addEventListener('open',()=>{
   if(settled)return
   opened=true
   if(!request?.frame)return finish()
   try{socket.send(request.frame)}catch{finish(errorWith('火山语音发送失败'))}
  })
  socket.addEventListener('message',({data})=>{
   if(settled)return
   try{
    const m=readVoiceFrame(data)
    if(m.code||[51,151,153].includes(m.event)){
     const details=m.payload.toString()
     const denied=/unauthori[sz]ed|forbidden|permission|auth|api.?key|quota|insufficient|余额|权限/i.test(details)
     return finish(errorWith('火山语音拒绝请求',denied?'auth':'service'))
    }
    if(m.audio&&m.payload.length){
     if(!received){
      clearTimeout(timeout)
      timeout=setTimeout(()=>finish(errorWith('火山语音传输超时')),15000)
     }
     received=true;onAudio(m.payload)
    }
    if(m.done)finish(received?undefined:errorWith('火山语音未返回音频'))
   }catch{finish(errorWith('火山语音响应格式无效'))}
  })
  socket.addEventListener('error',e=>finish(errorWith(opened?'火山语音连接中断':'火山语音连接未通过',!opened&&/\b(401|403)\b/.test(e.message||'')?'auth':'service')))
  socket.addEventListener('close',()=>finish(errorWith('火山语音连接提前关闭')))
 })
}

export function spokenLine(w,id,now=Date.now()){
 const p=w.people.find(p=>p.speechId===id),q=w.people[p?.listener]
 if(!p||!q||p.until<=w.t||!Number.isFinite(p.speechAt)||now-p.speechAt>16000||p.speechAt>now+1000||!near(p,q,w))return null
 const text=sanitizeInlineText(p.speechMarkup||p.bubble).replace(/<[^>]*>|https?:\/\/\S+|[\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').trim()
 if(!text||!/[\p{L}\p{N}]/u.test(text))return null
 return {p,text,section:`town-${p.id}-${q.id}`}
}

export function updateVoiceSlots(w,input){
 if(typeof input!=='string')throw errorWith('请填写火山 S_ 音色编号')
 const slots=[...new Set(input.split(/[\s,，]+/).filter(Boolean))]
 if(slots.length>100||slots.some(slot=>!slotPattern.test(slot)))throw errorWith('音色槽编号有误，每次最多填写 100 个 S_ 编号')
 const assigned=new Set(w.people.map(p=>p.volcSpeaker).filter(Boolean))
 if(slots.some(slot=>assigned.has(slot)))throw errorWith('输入包含已绑定给居民的音色槽')
 w.voiceSlots=slots
}

export function voiceService(store,{stream=volcStream,request=fetch}={}){
 let key='',status='未配置',revision=0,blockedUntil=0,locked=false
 let resources={v3:false,standard:false,custom:false}
 const cache=new Map(),pending=new Map()
 let requests=0,hits=0,completed=0
 const info=w=>({configured:!!key,status,revision,v3:resources.v3,standard:false,custom:false,poolAvailable:w?.voiceSlots?.length||0,
  available:!!key&&resources.v3&&Date.now()>=blockedUntil,requests,hits,completed})
 async function capabilities(value){
  const [v3,a,b]=await Promise.allSettled([third,standard,custom].map(resource=>stream(value,{resource})))
  return {v3:v3.status==='fulfilled',standard:a.status==='fulfilled',custom:b.status==='fulfilled'}
 }
 function resourceStatus(){
  return resources.v3?'豆包语音合成 3.0 可用':'火山豆包 3.0 资源未通过验证'
 }
 try{
  key=store.read()
  if(key){
   const stored=key
   const initialRevision=revision
   status='正在验证语音资源'
   void capabilities(stored).then(result=>{
    if(revision!==initialRevision)return
    resources=result;status=resourceStatus()
   })
  }
 }catch{status='无法读取系统钥匙串'}
 function reset(value,next={v3:false,standard:false,custom:false}){
  for(const controller of pending.values())controller.abort()
  cache.clear();key=value;resources=next;revision++;blockedUntil=0;requests=hits=completed=0
 }
 async function configure(value){
  if(locked)throw errorWith('有一项语音设置正在处理')
  locked=true
  try{
   if(value===''){store.clear();reset('');status='未配置';return info()}
   if(typeof value!=='string'||!/^[A-Za-z0-9_-]{16,200}$/.test(value))throw errorWith('API Key 格式有误','auth')
   const next=await capabilities(value)
   if(!next.v3)throw errorWith('火山豆包语音 3.0 未通过验证，请检查密钥、服务授权和网络','auth')
   store.write(value);reset(value,next);status=resourceStatus()
   return info()
  }finally{locked=false}
 }
 async function design(p,people,speaker,{existing=false}={}){
  throw errorWith('当前仅使用截图中的 Seed TTS 3.0 固定音色','auth')
  if(!p||p.dead||typeof speaker!=='string'||!slotPattern.test(speaker))throw errorWith('请选择居民并填写有效的 S_ 音色编号')
  if(people.some(q=>q!==p&&q.volcSpeaker===speaker))throw errorWith('该音色编号已绑定另一位居民')
  if(p.volcSpeaker===speaker)return
  if(locked)throw errorWith('有一项语音设置正在处理')
  locked=true
  try{
   const profile=p.voiceProfile||voiceProfile(p)
   if(!existing){
    const response=await request('https://'+host+'/api/v3/tts/voice_design',{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
     headers:{'Content-Type':'application/json','X-Api-Key':key,'X-Api-Request-Id':randomUUID()},
     body:JSON.stringify({speaker_id:speaker,text:'今天风有点大，回去记得把窗关好。等天晴了，我们再出来走走。',language:0,prompt:{text_prompt:profile.description}})
    })
    const data=await response.json()
    if(!response.ok)throw errorWith(data.code===45001123?'该音色槽的设计次数已用完':'火山拒绝设计，请检查音色槽权限及编号')
    if(![2,4].includes(data.status)||data.speaker_id!==speaker)throw errorWith('音色尚未可用，可待火山控制台显示成功后绑定')
   }
   p.voiceProfile=profile;p.volcSpeaker=speaker
  }finally{locked=false}
 }

 async function play(w,id,signal,onAudio,save=()=>{}){
  const line=spokenLine(w,id)
  if(!line||!info().available||signal?.aborted)return false
  const {p,text,section}=line
  if(!resources.v3)return false
  const profile=p.voiceProfile||voiceProfile(p)
  if(!p.voiceProfile){p.voiceProfile=profile;save()}
  const useV3=true
  if(!profile.speaker3){
   profile.speaker3=voiceProfile(p).speaker3
   save()
  }
  const voice=profile.speaker3
  const cacheKey=JSON.stringify([voice,profile.rate,profile.pitch,profile.cadence,p.speechTone,p.speechBeat,text,section])
  if(cache.has(cacheKey)){
   const audio=cache.get(cacheKey);cache.delete(cacheKey);cache.set(cacheKey,audio)
   hits++;onAudio(audio);return true
  }
  if(pending.has(id)||pending.size>=2)return false
  const controller=new AbortController()
  pending.set(id,controller)
  const cancel=signal?AbortSignal.any([controller.signal,signal]):controller.signal
  const buffers=[]
  let length=0
  try{
   requests++
   await stream(key,synthRequest(profile,text,p.speechTone,section,voice,p.speechBeat),{signal:cancel,onAudio(buffer){
    length+=buffer.length
    if(length>960000)throw Error('语音片段过长')
    buffers.push(buffer);onAudio(buffer)
   }})
   if(cancel.aborted||!length)return false
   completed++
   cache.set(cacheKey,Buffer.concat(buffers,length))
   if(cache.size>32)cache.delete(cache.keys().next().value)
   if(Date.now()>=blockedUntil)status=resourceStatus()
   return true
  }catch(e){
   if(cancel.aborted||e.kind==='cancel')return false
   blockedUntil=Date.now()+(e.kind==='auth'?600000:20000)
   status=e.kind==='auth'?'火山鉴权或额度异常，请检查配置':'火山语音暂不可用'
   return false
  }finally{pending.delete(id)}
 }
 return {info,configure,design,play}
}
