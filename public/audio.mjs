// 拾光城（LuminaTown）昼夜自适应治愈系主题音乐引擎（零外网依赖 · 纯 Web Audio API 实时程序化合成）
// 特性：白天清新八音盒/木琴和弦 · 黄昏暖吉他分解 · 蓝调星夜柔光摇篮曲 · 雨天轻柔细雨环境音 · 首次交互自动淡入播放 · 设置可开关与调音量

const STORAGE_KEY = 'luminatown_bgm_v1';

// 治愈系五声/大七和弦进行（频率 Hz）
const DAY_CHORDS = [
  [261.63, 329.63, 392.00, 493.88], // Cmaj7
  [220.00, 261.63, 329.63, 392.00], // Am7
  [174.61, 220.00, 261.63, 329.63], // Fmaj7
  [196.00, 246.94, 293.66, 392.00], // G6
];
const DAY_MELODY = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50]; // C5 D5 E5 G5 A5 C6

const DUSK_CHORDS = [
  [174.61, 220.00, 261.63, 329.63], // Fmaj7
  [164.81, 196.00, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.00, 261.63], // Dm7
  [196.00, 246.94, 293.66, 329.63], // G6
];
const DUSK_MELODY = [440.00, 493.88, 523.25, 659.25, 587.33, 783.99];

const NIGHT_CHORDS = [
  [130.81, 196.00, 246.94, 293.66], // Cmaj9 low
  [110.00, 164.81, 196.00, 246.94], // Am9 low
  [146.83, 220.00, 261.63, 329.63], // Dm9 low
  [123.47, 196.00, 246.94, 293.66], // G/B soft
];
const NIGHT_MELODY = [392.00, 440.00, 523.25, 587.33, 659.25];

export function createThemeAudio() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch {}
  let enabled = saved.enabled !== false; // 默认开启，首次交互自动淡入播放
  let volume = typeof saved.volume === 'number' ? Math.max(0, Math.min(1, saved.volume)) : 0.42;

  let ctx = null;
  let master = null;
  let padFilter = null;
  let rainGain = null;
  let started = false;
  let timer = null;
  let stepIdx = 0;
  let mood = 'day'; // 'day' | 'dusk' | 'night'
  let rainLevel = 0;
  let dialogue = false;
  const listeners = new Set();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled, volume })); } catch {}
    for (const fn of listeners) fn(getState());
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 1800;
    padFilter.Q.value = 0.7;
    padFilter.connect(master);

    // 柔和雨天环境音（低通滤波白噪，仅在下雨/雷暴时极轻淡入）
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1100;
    rainFilter.Q.value = 0.55;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    noise.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    noise.start();

    return ctx;
  }

  function playNote(freq, startTime, duration, gainPeak, type = 'triangle') {
    if (!ctx || !padFilter) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainPeak, startTime + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(g);
    g.connect(padFilter);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  function tickMusic() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const chords = mood === 'night' ? NIGHT_CHORDS : mood === 'dusk' ? DUSK_CHORDS : DAY_CHORDS;
    const melody = mood === 'night' ? NIGHT_MELODY : mood === 'dusk' ? DUSK_MELODY : DAY_MELODY;
    const chordIdx = Math.floor(stepIdx / 4) % chords.length;
    const beatInBar = stepIdx % 4;
    const chord = chords[chordIdx];

    // 每小节第 1 拍轻柔铺垫温暖和弦 Pad
    if (beatInBar === 0) {
      const dur = mood === 'night' ? 4.4 : 3.4;
      for (const f of chord) playNote(f, now, dur, 0.042, 'sine');
      // 柔和低音根音
      playNote(chord[0] * 0.5, now, dur, 0.055, 'sine');
    }

    // 治愈系八音盒/木琴分解旋律（疏密有致，保留呼吸留白）
    const playMel = beatInBar === 0 || (beatInBar === 2 && Math.random() < 0.78) || (beatInBar === 3 && Math.random() < 0.45);
    if (playMel) {
      const noteIdx = (stepIdx * 3 + chordIdx * 2 + (Math.random() < 0.35 ? 1 : 0)) % melody.length;
      const f = melody[noteIdx];
      const dur = mood === 'night' ? 2.4 : 1.5;
      playNote(f, now + 0.02, dur, mood === 'night' ? 0.055 : 0.072, mood === 'day' ? 'triangle' : 'sine');
      // 偶尔点缀清脆八度泛音
      if (mood === 'day' && beatInBar === 0 && Math.random() < 0.45) {
        playNote(f * 2, now + 0.06, 0.9, 0.018, 'sine');
      }
    }

    stepIdx++;
  }

  function applyGain() {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const target = enabled ? Math.max(0.0001, volume * 0.75 * (dialogue ? .32 : 1)) : 0.0001;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, 0.25);
    if (rainGain) {
      rainGain.gain.cancelScheduledValues(now);
      rainGain.gain.setTargetAtTime(enabled ? Math.max(0.0001, rainLevel * 0.22 * (dialogue ? .55 : 1)) : 0.0001, now, 0.5);
    }
  }

  function start() {
    if (!enabled) return;
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (!started) {
      started = true;
      tickMusic();
      timer = setInterval(tickMusic, 820);
    }
    applyGain();
    for (const fn of listeners) fn(getState());
  }

  // 浏览器自动播放兼容：首次点击或按键即自动柔光淡入播放主题曲
  const unlock = () => {
    if (enabled) start();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  function setEnabled(next) {
    enabled = !!next;
    if (enabled) start();
    else applyGain();
    persist();
  }

  function setVolume(next) {
    volume = Math.max(0, Math.min(1, Number(next) || 0));
    applyGain();
    persist();
  }

  function update(minuteOfDay, weather = 0) {
    const m = ((minuteOfDay || 600) % 1440 + 1440) % 1440;
    const nextMood = (m >= 1200 || m < 340) ? 'night' : (m >= 1030 && m < 1200) ? 'dusk' : 'day';
    const nextRain = weather === 3 ? 1.0 : (weather === 2 || weather === 7) ? 0.6 : 0.0;
    if (nextMood !== mood) {
      mood = nextMood;
      if (padFilter && ctx) {
        padFilter.frequency.setTargetAtTime(mood === 'night' ? 950 : mood === 'dusk' ? 1450 : 2100, ctx.currentTime, 0.8);
      }
    }
    if (nextRain !== rainLevel) {
      rainLevel = nextRain;
      applyGain();
    }
  }

  function getState() {
    return { enabled, volume, playing: !!(enabled && ctx && ctx.state === 'running'), mood };
  }

  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function duck(active) {
    if(dialogue===active)return;
    dialogue=active;
    applyGain();
  }
  return { start, setEnabled, setVolume, toggle: () => setEnabled(!enabled), update, getState, onChange, context:ensureContext, duck };
}

// 对话只在近景播放，PCM 分片到达后直接排入 Web Audio。
const store='shiguang.dialogueVolume'
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t)}

export function dialogueGain(distance,offset){
 return (1-smooth(630,1360,distance))*(1-smooth(80,330,offset))
}

export function dialogueAudio(bgm){
 let volume=.16
 try{const value=localStorage.getItem(store);if(value!==null)volume=clamp(Number(value)||0)}catch{}
 let ctx,active,candidate,revision,unlocked=false
 const seen=new Set()
 const unlock=()=>{
  ctx??=bgm.context()
  if(!ctx)return
  ctx.resume().then(()=>{
   unlocked=ctx.state==='running'
   if(unlocked){
    window.removeEventListener('pointerdown',unlock,true)
    window.removeEventListener('keydown',unlock,true)
   }
  }).catch(()=>{})
 }
 window.addEventListener('pointerdown',unlock,true)
 window.addEventListener('keydown',unlock,true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(0)})

 function stop(fade=.15){
  candidate=undefined
  if(!active)return
  const clip=active;active=null
  clip.controller.abort()
  const now=ctx.currentTime
  if(clip.gain.gain.cancelAndHoldAtTime)clip.gain.gain.cancelAndHoldAtTime(now)
  else clip.gain.gain.cancelScheduledValues(now)
  clip.gain.gain.linearRampToValueAtTime(0,now+fade)
  for(const source of clip.sources)source.stop(now+fade+.01)
  setTimeout(()=>{clip.gain.disconnect();clip.filter.disconnect();clip.pan.disconnect()},(fade+.03)*1000)
  bgm.duck(false)
 }

 async function play(clip){
  try{
   const r=await fetch('/voice/audio?id='+encodeURIComponent(clip.id),{signal:clip.controller.signal})
   if(r.status!==200||!r.body)return
   const reader=r.body.getReader()
   let extra=-1
   let next=0
   while(true){
    const {done,value}=await reader.read()
    if(done||active!==clip)break
    const size=value.length+(extra>=0?1:0)
    if(!size)continue
    const bytes=new Uint8Array(size)
    if(extra>=0){bytes[0]=extra;bytes.set(value,1)}else bytes.set(value)
    extra=size%2?bytes.at(-1):-1
    if(size<2)continue
    const samples=size>>1
    const buffer=ctx.createBuffer(1,samples,24000)
    const channel=buffer.getChannelData(0),data=new DataView(bytes.buffer)
    for(let i=0;i<samples;i++)channel[i]=data.getInt16(2*i,true)/32768
    const now=ctx.currentTime
    // 先留一小段缓冲吸收分片抖动，后续分片连续排队。
    next=next?Math.max(next,now):now+.22
    const source=ctx.createBufferSource()
    source.buffer=buffer;source.connect(clip.gain);clip.sources.add(source)
    source.onended=()=>{clip.sources.delete(source);source.disconnect();finish(clip)}
    source.start(next);next+=buffer.duration
    bgm.duck(true)
   }
  }catch{}finally{clip.finished=true;finish(clip)}
 }

 function finish(clip){
  if(active===clip&&clip.finished&&!clip.sources.size)stop(.06)
 }

 function update(config,shot,now,measure){
  if(revision!==config?.revision){stop(.09);seen.clear();revision=config?.revision}
  if(!config?.available||!unlocked||ctx?.state!=='running'||document.hidden||!volume){stop(.07);return}
  if(active){
   const sample=measure(active.id)
   if(!sample||sample.gain<.035){stop(.11);return}
   const offsetSpeed=(sample.offset-active.offset)*1000/Math.max(16,now-active.time)
   active.time=now;active.offset=sample.offset
   const followTime=offsetSpeed>350?.04:.11
   active.gain.gain.setTargetAtTime(sample.gain*volume,ctx.currentTime,followTime)
   active.pan.pan.setTargetAtTime(sample.pan,ctx.currentTime,.085)
   active.filter.frequency.setTargetAtTime(2200+sample.gain*10400,ctx.currentTime,.12)
   return
  }
  if(!shot||shot.gain<.16||seen.has(shot.id)){candidate=undefined;return}
  if(candidate?.id!==shot.id){candidate={id:shot.id,at:now};return}
  if(now-candidate.at<220)return
  seen.add(shot.id)
  if(seen.size>96)seen.delete(seen.values().next().value)
  const gain=ctx.createGain(),pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter()
  gain.gain.value=shot.gain*volume;pan.pan.value=shot.pan
  filter.type='lowpass';filter.frequency.value=2200+shot.gain*10400
  gain.connect(filter);filter.connect(pan);pan.connect(ctx.destination)
  const clip={id:shot.id,time:now,offset:shot.offset,gain,pan,filter,controller:new AbortController(),sources:new Set(),finished:false}
  active=clip
  void play(clip)
 }

 return {update,stop,getVolume:()=>volume,setVolume(value){
  volume=clamp(Number(value)||0)
  if(!volume)stop(.08)
  try{localStorage.setItem(store,String(volume))}catch{}
 }}
}
