// 万物创造内核（P1）：声明式蓝图、严格校验、保守试制与白名单能力结算。
// 这里不执行任何模型生成的 JavaScript，也不允许蓝图直接写金钱、坐标或世界状态。
export const CREATION_VERSION=1
export const CREATION_LIMITS={name:24,summary:80,materials:30,capabilities:4,prototypeMinutes:480}
export const MATERIALS=Object.freeze({
 '木材':{price:4},'布料':{price:3},'金属':{price:7},'食材':{price:2},'玻璃':{price:6},'纸':{price:2},'陶土':{price:3},
})
export const VISUAL_KITS=['box','rounded_box','cylinder','cone','prism','composite']
export const CAPABILITY_RULES=Object.freeze({
 meal:{food:[1,60],mood:[0,20],consume:true},
 wear:{mood:[0,15],warmth:[0,20],hygiene:[0,5]},
 seat:{comfort:[1,25],mood:[0,10]},
 storage:{capacity:[1,50]},
 tool:{efficiency:[1.05,2],duration:[10,240]},
 light:{radius:[1,20],brightness:[1,10]},
 decor:{mood:[0,15]},
 instrument:{mood:[0,20],social:[0,15]},
})
export const CRAFT_SKILLS=['烹饪','木工','缝纫','金工','手作','陶艺','音乐']

const clamp=n=>Math.max(0,Math.min(100,n))
const safeText=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,max):''

export function ensureCreation(w){
 w.creation??={version:CREATION_VERSION,effectsVersion:0,seq:{blueprint:0,wish:0,prototype:0,item:0,listing:0},blueprints:[],wishes:[],prototypes:[],items:[],listings:[],events:[]}
 const c=w.creation
 if(c.version===CREATION_VERSION&&c.effectsVersion!=null&&c.seq&&['blueprint','wish','prototype','item','listing'].every(k=>Number.isFinite(Number(c.seq[k])))&&Object.hasOwn(c,'nextPrototypeAt')&&['blueprints','wishes','prototypes','items','listings','events'].every(k=>Array.isArray(c[k])))return c
 c.version=CREATION_VERSION;c.effectsVersion??=0;c.seq??={blueprint:0,wish:0,prototype:0,item:0,listing:0}
 for(const key of ['blueprints','wishes','prototypes','items','listings','events'])if(!Array.isArray(c[key]))c[key]=[]
 for(const [key,list] of [['blueprint',c.blueprints],['wish',c.wishes],['prototype',c.prototypes],['item',c.items],['listing',c.listings]]){
  const max=Math.max(0,...list.map(x=>Number(String(x.id).split('-')[1])||0)),cur=Number(c.seq[key])
  c.seq[key]=Math.max(Number.isFinite(cur)?cur:0,max)
 }
 const next=Math.min(Infinity,...c.prototypes.filter(x=>x.status==='making').map(x=>Number(x.dueAt)||Infinity))
 c.nextPrototypeAt=Number.isFinite(next)?next:null
 return c
}

export function validateBlueprint(input,w=null){
 const errors=[],src=input&&typeof input==='object'?input:{}
 const name=safeText(src.name,CREATION_LIMITS.name+1),summary=safeText(src.summary,CREATION_LIMITS.summary+1)
 if(name.length<2||name.length>CREATION_LIMITS.name)errors.push('名称需为 2–24 个字符')
 if(!summary)errors.push('需要一句用途说明');else if(summary.length>CREATION_LIMITS.summary)errors.push('说明过长')
 const visual=src.visual&&typeof src.visual==='object'?src.visual:{}
 const kit=VISUAL_KITS.includes(visual.kit)?visual.kit:'box'
 if(!VISUAL_KITS.includes(visual.kit))errors.push('未知外观套件')
 const color=/^#[0-9a-fA-F]{6}$/.test(visual.color||'')?visual.color.toLowerCase():'#b8885a'
 if(visual.color&&!/^#[0-9a-fA-F]{6}$/.test(visual.color))errors.push('颜色格式应为 #RRGGBB')
 const scale=Array.isArray(visual.scale)?visual.scale:[1,1,1]
 if(scale.length!==3||scale.some(v=>!Number.isFinite(v)||v<.2||v>4))errors.push('外形尺寸应在 0.2–4 倍之间')
 const materials={};let materialUnits=0,invalidMaterial=''
 for(const [key,v] of Object.entries(src.materials&&typeof src.materials==='object'?src.materials:{})){
  const n=Number(v),validNumber=typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v)
  if(!Object.hasOwn(MATERIALS,key)||!validNumber||!Number.isInteger(n)||n<1){invalidMaterial=key;continue}materials[key]=n;materialUnits+=n
 }
 if(invalidMaterial)errors.push('材料无效：'+safeText(invalidMaterial,12));if(!materialUnits)errors.push('至少需要一种材料');if(materialUnits>CREATION_LIMITS.materials)errors.push('材料总量超过上限')
 const recipe=src.recipe&&typeof src.recipe==='object'?src.recipe:{}
 const minutes=Number(recipe.minutes),skill=CRAFT_SKILLS.includes(recipe.skill)?recipe.skill:'手作'
 if(!Number.isInteger(minutes)||minutes<10||minutes>CREATION_LIMITS.prototypeMinutes)errors.push('首次试制工时应为 10–480 分钟')
 if(!CRAFT_SKILLS.includes(recipe.skill))errors.push('未知制作技能')
 const caps=[],capTypes=new Set()
 for(const raw of Array.isArray(src.capabilities)?src.capabilities:[]){
  const type=typeof raw?.type==='string'?raw.type:'',rule=Object.hasOwn(CAPABILITY_RULES,type)?CAPABILITY_RULES[type]:null,cap={type}
  if(!rule){errors.push('未知能力：'+safeText(raw?.type,16));continue}if(capTypes.has(type)){errors.push('能力不能重复：'+type);continue}capTypes.add(type)
  for(const [param,range] of Object.entries(rule)){if(!Array.isArray(range))continue;const [lo,hi]=range,n=Number(raw?.[param]);if(!Number.isFinite(n)||n<lo||n>hi){errors.push(raw.type+'.'+param+' 超出允许范围');continue}cap[param]=n}
  caps.push(cap)
 }
 if(!caps.length)errors.push('至少需要一种白名单能力');if(caps.length>CREATION_LIMITS.capabilities)errors.push('能力数量超过上限')
 const blueprint={name,summary,visual:{kit,color,scale:[...scale]},materials,recipe:{minutes,skill},capabilities:caps,price:Math.max(1,Math.min(999,Math.round(Number(src.price)||materialUnits*4+minutes/10)))}
 return {ok:errors.length===0,errors,blueprint,w:null}
}

// 模型常见形状差异只做无损结构归一与数值夹取；未知材料/能力仍由严格校验拒绝。
export function normalizeModelBlueprint(input){
 if(!input||typeof input!=='object')return input
 const out={...input},materials={}
 if(Array.isArray(input.materials)){
  for(const part of input.materials)if(part&&typeof part==='object')for(const [k,v] of Object.entries(part)){
   if(typeof v==='number')materials[k]=(materials[k]||0)+v
   else if(v&&typeof v==='object'&&typeof v.count==='number')materials[k]=(materials[k]||0)+v.count
  }
 }else if(input.materials&&typeof input.materials==='object')Object.assign(materials,input.materials)
 out.materials=materials
 let caps=Array.isArray(input.capabilities)?input.capabilities:(input.capabilities&&typeof input.capabilities==='object'?[input.capabilities]:[])
 const defaults={meal:{food:30,mood:4},wear:{mood:6,warmth:8,hygiene:0},seat:{comfort:10,mood:2},storage:{capacity:10},tool:{efficiency:1.2,duration:60},light:{radius:6,brightness:5},decor:{mood:4},instrument:{mood:6,social:5}}
 out.capabilities=caps.map(raw=>{
  const cap=typeof raw==='string'?{type:raw}:raw&&typeof raw==='object'?{...raw}:{},rule=Object.hasOwn(CAPABILITY_RULES,cap.type)?CAPABILITY_RULES[cap.type]:null
  if(rule)for(const [param,range] of Object.entries(rule)){if(!Array.isArray(range))continue;const [lo,hi]=range,v=Number(cap[param]);cap[param]=Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):defaults[cap.type]?.[param]??lo}
  return cap
 })
 return out
}

function record(w,kind,msg,p=null,data=null){
 const c=ensureCreation(w),event={t:w.t,kind,msg,a:p?.id??null,data};c.events.push(event);if(c.events.length>300)c.events.splice(0,c.events.length-300);return event
}

// 耐用品效果由“当前实际拥有的物品”派生，重复点击和寄售转移都不会叠加或复制。
export function recomputeCreationEffects(w,p){
 if(!p)return
 const c=ensureCreation(w),owned=c.items.filter(x=>x.ownerId===p.id&&!x.consumedAt&&!x.listed)
 const ownedIds=new Set(owned.map(x=>x.id))
 p.storageCapacity=owned.reduce((sum,x)=>sum+x.capabilities.filter(cap=>cap.type==='storage').reduce((n,cap)=>n+cap.capacity,0),0)
 const worn=owned.find(x=>x.equipped&&x.capabilities.some(cap=>cap.type==='wear'))
 p.createdWarmthBonus=worn?worn.capabilities.filter(cap=>cap.type==='wear').reduce((n,cap)=>n+cap.warmth,0):0
 p.warmth=p.createdWarmthBonus
 for(const id of Object.keys(p.craftBuffs||{}))if(!ownedIds.has(id))delete p.craftBuffs[id]
 if(p.creationLightItem&&!ownedIds.has(p.creationLightItem)){delete p.creationLightItem;p.shelteredLightUntil=0}
}

export function migrateCreationEffects(w){
 const c=ensureCreation(w);if(c.effectsVersion>=1)return
 for(const p of w.people||[])if(p&&!p.dead)recomputeCreationEffects(w,p)
 c.effectsVersion=1
}

function compactCreation(c){
 if(c.listings.length>400){const listed=c.listings.filter(x=>x.status==='listed'),closed=c.listings.filter(x=>x.status!=='listed').slice(-300);c.listings.splice(0,c.listings.length,...listed,...closed)}
 if(c.prototypes.length>400){const active=c.prototypes.filter(x=>['queued','making'].includes(x.status)),closed=c.prototypes.filter(x=>!['queued','making'].includes(x.status)).slice(-300);c.prototypes.splice(0,c.prototypes.length,...active,...closed)}
 if(c.wishes.length>500){const open=c.wishes.filter(x=>x.status==='open'),closed=c.wishes.filter(x=>x.status!=='open').slice(-350);c.wishes.splice(0,c.wishes.length,...open,...closed)}
 if(c.blueprints.length>500){const used=new Set([...c.items.map(x=>x.blueprintId),...c.prototypes.filter(x=>['queued','making'].includes(x.status)).map(x=>x.blueprintId),...c.listings.filter(x=>x.status==='listed').map(x=>x.blueprintId),...c.wishes.filter(x=>x.status==='open').map(x=>x.blueprintId)]),keep=c.blueprints.filter((x,i)=>used.has(x.id)||i>=Math.max(0,c.blueprints.length-400));c.blueprints.splice(0,c.blueprints.length,...keep)}
}

export function createWish(w,p,text,template='小摆件'){
 const c=ensureCreation(w),summary=safeText(text,80);if(!summary)return {ok:false,errors:['愿望不能为空']}
 const aliases={decor:'小摆件',meal:'热汤',seat:'小木椅',storage:'收纳箱',tool:'工具',light:'夜灯',instrument:'小乐器',wear:'围巾'}
 const picked=Object.hasOwn(WISH_DRAFTS,template)?template:(aliases[template]||'小摆件')
 const wish={id:'wish-'+(++c.seq.wish),residentId:p.id,text:summary,template:picked,status:'open',createdAt:w.t,blueprintId:null,source:'manual'};c.wishes.push(wish);record(w,'wish',`${p.name} 许下创造愿望：${summary}`,p,wish.id);return {ok:true,wish}
}

const WISH_DRAFTS=Object.freeze({
 '小木椅':{text:'想亲手做一把坐着舒服的小木椅',draft:{name:'手工软垫小椅',summary:'木架配软垫，适合在家或店里休息',visual:{kit:'rounded_box',color:'#916443',scale:[1.25,.85,1]},materials:{'木材':2,'布料':1},recipe:{minutes:20,skill:'木工'},capabilities:[{type:'seat',comfort:12,mood:3}]}},
 '热汤':{text:'想研究一份暖胃的家常热汤',draft:{name:'拾光家常暖汤',summary:'用基础食材慢煮的热汤，暖胃又安心',visual:{kit:'cylinder',color:'#d58b4d',scale:[.85,.75,.85]},materials:{'食材':2},recipe:{minutes:15,skill:'烹饪'},capabilities:[{type:'meal',food:32,mood:5}]}},
 '工具':{text:'想改良一件顺手耐用的手工工具',draft:{name:'顺手小工具',summary:'适合家庭维修和轻手作的实用工具',visual:{kit:'prism',color:'#6d7b83',scale:[1.1,.45,.45]},materials:{'金属':2,'木材':1},recipe:{minutes:25,skill:'金工'},capabilities:[{type:'tool',efficiency:1.25,duration:120}]}},
 '夜灯':{text:'想做一盏夜里不刺眼的手作夜灯',draft:{name:'暖光手作夜灯',summary:'柔和小夜灯，适合床头和书桌',visual:{kit:'cone',color:'#f1c96c',scale:[.75,1.05,.75]},materials:{'玻璃':1,'金属':1},recipe:{minutes:20,skill:'手作'},capabilities:[{type:'light',radius:6,brightness:4}]}},
 '收纳箱':{text:'想做一个结实好用的家庭收纳箱',draft:{name:'原木收纳箱',summary:'可以收起零碎物件和家庭储备',visual:{kit:'box',color:'#a77b52',scale:[1.3,.8,.95]},materials:{'木材':2},recipe:{minutes:18,skill:'木工'},capabilities:[{type:'storage',capacity:10}]}},
 '小摆件':{text:'想做一个让家里更有生气的小摆件',draft:{name:'彩釉小摆件',summary:'手工塑形上色的小装饰',visual:{kit:'rounded_box',color:'#d67962',scale:[.7,.95,.7]},materials:{'陶土':1},recipe:{minutes:20,skill:'陶艺'},capabilities:[{type:'decor',mood:4}]}},
 '小乐器':{text:'想做一件能陪街坊一起唱歌的小乐器',draft:{name:'木制小琴',summary:'音色温润的便携小乐器',visual:{kit:'rounded_box',color:'#bd784a',scale:[1.45,.55,.55]},materials:{'木材':2,'布料':1},recipe:{minutes:30,skill:'音乐'},capabilities:[{type:'instrument',mood:8,social:6}]}},
 '围巾':{text:'想织一条柔软保暖的手工围巾',draft:{name:'手织暖围巾',summary:'用布料缝制的舒适围巾',visual:{kit:'cylinder',color:'#b65e7d',scale:[.75,.32,.55]},materials:{'布料':2},recipe:{minutes:20,skill:'缝纫'},capabilities:[{type:'wear',mood:6,warmth:8,hygiene:1}]}},
})

export function suggestCreationWish(p){
 const s=String(p?.job||''),hobby=String(p?.hobby||''),interests=p?.interests||{}
 if(/厨师|餐厅|烹饪/.test(s)||/烹饪/.test(hobby)||(interests.美食||0)>=7)return '热汤'
 if(/音乐|酒吧|调酒/.test(s)||/音乐/.test(hobby)||(interests.音乐||0)>=8)return '小乐器'
 if(/裁缝|服装|缝纫/.test(s)||(interests.社交||0)>=8)return '围巾'
 if(/工匠|维修|木工|工坊/.test(s))return (p.id%2?'小木椅':'工具')
 if(/医生|教师|银行|职员/.test(s))return (p.id%2?'收纳箱':'夜灯')
 if(/农场|花|自然/.test(s)||(interests.自然||0)>=8)return '小摆件'
 return ['小摆件','夜灯','收纳箱','热汤'][p.id%4]
}

export function generateLocalCreationWish(w,p){
 const c=ensureCreation(w);if(!p||p.dead||p.age<16||c.wishes.some(x=>x.residentId===p.id&&x.status==='open')||c.prototypes.some(x=>x.residentId===p.id&&['queued','making'].includes(x.status)))return null
 const template=suggestCreationWish(p),result=createWish(w,p,WISH_DRAFTS[template].text,template);result.wish.source='auto';result.wish.auto=true;return result.wish
}

export function localBlueprintForWish(w,p,wishId,source='local-auto'){
 const c=ensureCreation(w),wish=c.wishes.find(x=>x.id===wishId&&x.status==='open'&&x.residentId===p.id),spec=wish&&WISH_DRAFTS[wish.template]
 if(!spec)return {ok:false,errors:['没有可自动生成的愿望模板']}
 return proposeBlueprint(w,p,spec.draft,wish.id,source)
}

export function proposeBlueprint(w,p,input,wishId=null,source='resident'){
 const candidate=/deepseek|model|ai/i.test(String(source))?normalizeModelBlueprint(input):input
 const checked=validateBlueprint(candidate,w);if(!checked.ok)return checked
 const c=ensureCreation(w),wish=wishId==null?null:c.wishes.find(x=>x.id===wishId&&!x.dead)
 if(wishId!=null&&(!wish||wish.residentId!==p.id||wish.status!=='open'))return {ok:false,errors:['愿望不存在、不属于该居民或已被处理']}
 const blueprint={id:'bp-'+(++c.seq.blueprint),version:1,authorId:p.id,source,status:'proposed',createdAt:w.t,wishId:wish?.id??null,...checked.blueprint}
 c.blueprints.push(blueprint);if(wish){wish.status='proposed';wish.blueprintId=blueprint.id}
 record(w,'proposal',`${p.name} 为「${blueprint.name}」提交了 L0 蓝图`,p,blueprint.id);return {ok:true,blueprint,errors:[]}
}

export function startPrototype(w,p,blueprintId){
 const c=ensureCreation(w),bp=c.blueprints.find(x=>x.id===blueprintId)
 if(!bp||!['proposed','published'].includes(bp.status))return {ok:false,errors:['蓝图不存在或当前不可试制']}
 if(c.prototypes.some(x=>x.residentId===p.id&&['queued','making'].includes(x.status)))return {ok:false,errors:['该居民已有正在进行的试制']}
 const need=bp.materials,want=Object.entries(need).filter(([item,n])=>(p.bag?.[item]||0)<n)
 if(want.length)return {ok:false,errors:want.map(([item,n])=>'缺少'+(n-(p.bag?.[item]||0))+'份'+item)}
 for(const [item,n] of Object.entries(need))p.bag[item]-=n
 const skill=clamp(Number(p.skills?.[bp.recipe.skill])||0)
 const variety=Object.keys(need).length,quality=Math.round(Math.min(100,45+skill*.45+Math.max(0,variety-1)*6))
 const job={id:'proto-'+(++c.seq.prototype),blueprintId:bp.id,residentId:p.id,status:'making',startedAt:w.t,dueAt:w.t+bp.recipe.minutes,quality}
 c.prototypes.push(job);bp.status='prototyping';c.nextPrototypeAt=Math.min(c.nextPrototypeAt??Infinity,job.dueAt);record(w,'prototype',`${p.name} 开始试制「${bp.name}」`,p,job.id);return {ok:true,job}
}

export function resolvePrototype(w,job,log=()=>{}){
 const c=ensureCreation(w),bp=c.blueprints.find(x=>x.id===job.blueprintId),p=w.people[job.residentId]
 if(!p||p.dead||!bp){job.status='cancelled';job.finishedAt=w.t;if(bp&&bp.status==='prototyping'){bp.status='proposed';bp.retryAfter=w.t+60}record(w,'cancelled',`${p?.name||'试制者'}无法继续，原型已退回蓝图库`,p||null,job.id);return {ok:false,errors:['试制者或蓝图已失效']}}
 const success=job.quality>=50
 p.skills??={};p.skills[bp.recipe.skill]=clamp((p.skills[bp.recipe.skill]||0)+(success?3:1))
 if(!success){job.status='failed';job.finishedAt=w.t;bp.failedAttempts=(bp.failedAttempts||0)+1;if(bp.failedAttempts<2){bp.status='proposed';bp.retryAfter=w.t+180}else bp.status='failed';record(w,'failed',`${p.name} 的「${bp.name}」试制失败，但积累了制作经验`,p,job.id);log('创造',`🧪 ${p.name} 试制「${bp.name}」失败，材料报废但技能有所提升`,p,null,p.inside??p.at);return {ok:true,success:false}}
 const item={id:'item-'+(++c.seq.item),blueprintId:bp.id,name:bp.name,ownerId:p.id,quality:job.quality,createdAt:w.t,createdBy:p.id,capabilities:structuredClone(bp.capabilities)}
 c.items.push(item);p.createdItems??=[];p.createdItems.push(item.id);job.status='done';job.finishedAt=w.t;job.itemId=item.id;bp.status='published';bp.quality=Math.max(bp.quality||0,job.quality);bp.produced=(bp.produced||0)+1
 record(w,'made',`${p.name} 制成「${bp.name}」，品质 ${job.quality}`,p,item.id);log('创造',`✨ ${p.name} 成功制成新物「${bp.name}」（品质 ${job.quality}），蓝图已发布`,p,null,p.inside??p.at);return {ok:true,success:true,item}
}

export function tickCreation(w,log=()=>{}){
 const c=ensureCreation(w);if(!c.nextPrototypeAt||w.t<c.nextPrototypeAt)return[]
 const out=[];for(const job of c.prototypes)if(job.status==='making'&&w.t>=job.dueAt)out.push(resolvePrototype(w,job,log))
 const next=Math.min(Infinity,...c.prototypes.filter(x=>x.status==='making').map(x=>Number(x.dueAt)||Infinity));c.nextPrototypeAt=Number.isFinite(next)?next:null;return out
}

export function useCreatedItem(w,p,itemId,log=()=>{}){
 const c=ensureCreation(w),item=c.items.find(x=>x.id===itemId&&x.ownerId===p.id)
 if(!item)return {ok:false,errors:['物品不存在或不属于该居民']};if(item.listed)return {ok:false,errors:['物品正在手作集市寄售']};if(p.dead)return {ok:false,errors:['居民已无法行动']}
 const done=[]
 for(const cap of item.capabilities){
  if(cap.type==='meal'){p.food=clamp((p.food||0)+cap.food);p.mood=clamp((p.mood||50)+cap.mood);item.consumedAt=w.t;done.push('食用')}
  else if(cap.type==='wear'){if(item.equipped){item.equipped=false;done.push('脱下')}else{for(const other of c.items)if(other!==item&&other.ownerId===p.id&&other.equipped)other.equipped=false;item.equipped=true;p.mood=clamp((p.mood||50)+cap.mood);p.hygiene=clamp((p.hygiene??100)+cap.hygiene);done.push('穿戴')}}
  else if(cap.type==='seat'){p.mood=clamp((p.mood||50)+cap.mood);p.energy=clamp((p.energy||0)+cap.comfort);item.timesUsed=(item.timesUsed||0)+1;done.push('坐用')}
  else if(cap.type==='storage'){item.timesUsed=(item.timesUsed||0)+1;done.push('收纳')}
  else if(cap.type==='tool'){p.craftBuffs??={};p.craftBuffs[item.id]={efficiency:cap.efficiency,until:w.t+cap.duration};item.timesUsed=(item.timesUsed||0)+1;done.push('使用工具')}
  else if(cap.type==='light'){p.shelteredLightUntil=w.t+30;p.creationLightItem=item.id;item.timesUsed=(item.timesUsed||0)+1;done.push('照明')}
  else if(['decor','instrument'].includes(cap.type)){p.mood=clamp((p.mood||50)+cap.mood);p.socialBattery=clamp((p.socialBattery||50)+(cap.social||0));item.timesUsed=(item.timesUsed||0)+1;done.push(cap.type==='instrument'?'演奏':'欣赏')}
 }
 item.lastUsedBy=p.id
 if(item.consumedAt!=null){const i=c.items.indexOf(item);if(i>=0)c.items.splice(i,1);p.createdItems=(p.createdItems||[]).filter(id=>id!==item.id)}
 recomputeCreationEffects(w,p)
 record(w,'used',`${p.name} ${done.join('、')||'使用'}了「${item.name}」`,p,item.id);log('创造',`🎒 ${p.name} ${done.join('、')||'使用'}了自己创造/获得的「${item.name}」`,p,null,p.inside??p.at);return {ok:true,item,actions:done}
}

export function listCreatedItem(w,p,itemId,price=null,log=()=>{}){
 const c=ensureCreation(w),item=c.items.find(x=>x.id===itemId&&x.ownerId===p.id)
 if(!item)return {ok:false,errors:['物品不存在或不属于该居民']};if(item.listed)return {ok:false,errors:['物品已经寄售']}
 if(p.dead)return {ok:false,errors:['居民已无法寄售']};if(item.equipped)return {ok:false,errors:['请先脱下并取消装备效果后再寄售']}
 const bp=c.blueprints.find(x=>x.id===item.blueprintId),ask=Math.max(2,Math.min(999,Math.round(Number(price)||bp?.price||10)))
 const listing={id:'listing-'+(++c.seq.listing),itemId:item.id,blueprintId:item.blueprintId,sellerId:p.id,price:ask,channel:'手作集市',status:'listed',at:0,listedAt:w.t,buyerId:null,soldAt:null}
 c.listings.push(listing);item.listed=listing.id;recomputeCreationEffects(w,p);record(w,'listed',`${p.name} 将「${item.name}」以 ¥${ask} 寄售到手作集市`,p,listing.id);log('交易',`🏷️ ${p.name} 将自制「${item.name}」以 ¥${ask} 寄售到手作集市`,p,null,0);return {ok:true,listing}
}

export function buyCreatedItem(w,p,listingId,log=()=>{}){
 const c=ensureCreation(w),listing=c.listings.find(x=>x.id===listingId&&x.status==='listed'),item=listing&&c.items.find(x=>x.id===listing.itemId),seller=listing&&w.people[listing.sellerId]
 if(!listing||!item)return {ok:false,errors:['商品不存在或已售出']};if(p.dead||p.id===listing.sellerId)return {ok:false,errors:['不能购买自己的寄售物品']};if((p.cash||0)<listing.price)return {ok:false,errors:['现金不足']}
 if(!seller||seller.dead){listing.status='cancelled';delete item.listed;return {ok:false,errors:['卖家已无法完成交易，挂单已撤销']}}
 p.cash-=listing.price;if(seller)seller.cash=(seller.cash||0)+listing.price
 item.ownerId=p.id;delete item.listed;p.createdItems=p.createdItems||[];p.createdItems.push(item.id);if(seller)seller.createdItems=(seller.createdItems||[]).filter(id=>id!==item.id)
 listing.status='sold';listing.buyerId=p.id;listing.soldAt=w.t;item.acquiredAt=w.t;item.nextResaleAt=w.t+2880;const bp=c.blueprints.find(x=>x.id===listing.blueprintId);if(bp){bp.salesCount=(bp.salesCount||0)+1;bp.lastSoldAt=w.t}recomputeCreationEffects(w,seller);recomputeCreationEffects(w,p)
 record(w,'sold',`${p.name} 在${listing.channel}花 ¥${listing.price} 购买了${escName(seller)}制作的「${item.name}」`,p,listing.id);log('交易',`🛍️ ${p.name} 在${listing.channel}花 ¥${listing.price} 购买${escName(seller)}制作的「${item.name}」`,p,seller,0);return {ok:true,listing,item}
}

function escName(p){return p?.name||'居民'}

export function creationPrompt(wish){
 return `请为居民的创造愿望设计一个 L0 蓝图。愿望：${wish.text}。只返回 JSON 对象中的 blueprint 字段。格式必须严格如下：{"name":"2-24字","summary":"不超过80字","visual":{"kit":"${VISUAL_KITS.join('|')}之一","color":"#RRGGBB","scale":[0.2到4的三个数]},"materials":{"材料名":整数份数},"recipe":{"minutes":10到120,"skill":"${CRAFT_SKILLS.join('|')}之一"},"capabilities":[{"type":"能力名",数值参数}]}。注意 materials 必须是对象，不能是数组；capabilities 必须是数组，不能是单个对象。材料仅可用${Object.keys(MATERIALS).join('、')}，每项1-8份。能力 type 仅可用${Object.keys(CAPABILITY_RULES).join('|')}；参数必须完整且在规定范围：meal用food 1-60、mood 0-20；wear用mood 0-15、warmth 0-20、hygiene 0-5；seat用comfort 1-25、mood 0-10；storage用capacity 1-50；tool用efficiency 1.05-2、duration 10-240；light用radius 1-20、brightness 1-10；decor用mood 0-15；instrument用mood 0-20、social 0-15。不要添加未列参数，不要输出代码、HTML、脚本或解释。`
}

// 创造愿望的自动社会循环：少量自发愿望、实时模型提案、额度/离线降级、购买材料、试制与成品推进。
export function driveCreationSociety(w,P,{live=false,ask=null,log=()=>{},seedMarket=true}={}){
 const c=ensureCreation(w),t=w.t
 if(seedMarket&&!w.creationMarketSeeded){
  for(const [key,spec] of Object.entries(MATERIALS))w.shops[0].stock[key]=Math.max(w.shops[0].stock[key]||0,24)
  w.creationMarketSeeded=true
 }
 // 手作材料由超市向城际批发补货；库存和超市现金都来自真实账本。
 if(t%1440===600&&w.creationMarketSeeded){
  let units=0,cost=0
  for(const [key,spec] of Object.entries(MATERIALS)){
   const need=Math.max(0,24-(w.shops[0].stock[key]||0)),unit=Math.max(1,Math.ceil(spec.price*.65)),qty=need?Math.min(need,Math.floor((w.shops[0].cash||0)/(unit+ (units?1:0)))):0
   if(qty<=0)continue;w.shops[0].stock[key]=(w.shops[0].stock[key]||0)+qty;w.shops[0].cash-=qty*unit;units+=qty;cost+=qty*unit
  }
  if(units)log('交易',`🧵 超市向城际批发补充 ${units} 份手作材料，支付 ¥${cost}`,null,null,0)
 }
 // 每 8 小时最多自发一个愿望，同一居民至少间隔 3 个游戏日。
 if(t%480===0&&c.wishes.filter(x=>x.status==='open').length<3&&c.prototypes.filter(x=>['queued','making'].includes(x.status)).length<2){
  const slot=Math.floor(t/480),pool=P.filter(p=>!p.dead&&p.age>=18&&p.age<70&&!p.duty&&!p.emergency&&!(p.prison?.until>t)&&(p.lastAutoCreationWish??-1e9)<t-4320)
  if(pool.length){const p=pool[(slot*13+3)%pool.length];if(generateLocalCreationWish(w,p))p.lastAutoCreationWish=t}
 }
 // 每个开放愿望先尝试模型；模型不可用、额度不足或返回无效时，45 分钟后本地保守方案接管。
 for(const wish of c.wishes.filter(x=>x.status==='open').slice(0,4)){
  const p=w.people[wish.residentId];if(!p||p.dead){wish.status='cancelled';continue}
  if(live&&typeof ask==='function'&&wish.modelAskedAt==null&&t>=wish.createdAt+2){
   wish.modelAskedAt=t;let queued=false;try{queued=ask(p,creationPrompt(wish),wish.id,undefined,false)===true}catch{}
   wish.modelDueAt=t+(queued?60:25)
  }
  if(!live||t>=wish.modelDueAt){localBlueprintForWish(w,p,wish.id);if(wish.status==='open')wish.status='cancelled'}
 }
 // 对已提出的蓝图，作者用自有现金购买缺失材料（家庭共同储备不能垫付）；材料齐备即开始试制。
 for(const bp of c.blueprints.filter(x=>['proposed','published'].includes(x.status)&&(x.retryAfter??0)<=t).slice(-8)){
  let p=w.people[bp.authorId]
  if(!p||p.dead){p=P.filter(q=>!q.dead&&q.age>=18&&q.age<70&&!q.duty&&!q.emergency).sort((a,b)=>(Number(b.skills?.[bp.recipe.skill])||0)-(Number(a.skills?.[bp.recipe.skill])||0)||a.id-b.id)[0];if(!p)continue;bp.inheritedFrom=bp.authorId;bp.authorId=p.id;record(w,'inherited',`${p.name} 接手了「${bp.name}」的技术蓝图`,p,bp.id)}
  if(p.duty||p.emergency)continue
  const repeat=bp.status==='published',day=Math.floor(t/1440)
  const listedForBp=c.listings.filter(x=>x.status==='listed'&&x.blueprintId===bp.id).length
  if(repeat&&(p.creationBatchDay===day||(bp.quality??0)<50||!(bp.salesCount>0)||t-(bp.lastSoldAt??0)>2880||listedForBp>=3))continue
  if(c.prototypes.some(x=>x.residentId===p.id&&['queued','making'].includes(x.status)))continue
  const missing=Object.entries(bp.materials).filter(([item,n])=>(p.bag?.[item]||0)<n)
  if(missing.length){
   const cost=missing.reduce((sum,[item,n])=>sum+Math.max(0,n-(p.bag?.[item]||0))*(MATERIALS[item]?.price||8),0)
   const stockOK=missing.every(([item,n])=>(w.shops[0].stock[item]||0)>=n-(p.bag?.[item]||0))
   if(t%15!==0||!stockOK||(p.cash||0)<cost+25)continue
   for(const [item,n] of missing){const need=n-(p.bag?.[item]||0),price=MATERIALS[item]?.price||8;w.shops[0].stock[item]-=need;w.shops[0].cash+=need*price;p.cash-=need*price;p.bag[item]=(p.bag[item]||0)+need}
   p.action='网购置办手工材料';record(w,'materials',`${p.name} 购置「${bp.name}」所需材料，花费 ¥${cost}`,p,bp.id);log('创造',`📦 ${p.name} 为试制「${bp.name}」购买了 ¥${cost} 的手工材料`,p,null,0)
  }
  const check=Object.entries(bp.materials).every(([item,n])=>(p.bag?.[item]||0)>=n);if(check){const started=startPrototype(w,p,bp.id);if(started.ok)p.creationBatchDay=day}
 }
 // P2 第一步：成品先被作者使用；闲置一段时间的耐用品进入手作集市，其他居民用真实现金购买。
 for(const listing of c.listings.filter(x=>x.status==='listed'&&t-x.listedAt>4320)){
  const item=c.items.find(x=>x.id===listing.itemId);listing.status='expired';listing.expiredAt=t;if(item){delete item.listed;item.nextResaleAt=t+1440}record(w,'expired',`「${item?.name||'手作物品'}」在集市长期无人问津，已退回作者`,w.people[listing.sellerId]||null,listing.id)
 }
 for(const item of c.items.filter(x=>!x.listed&&!x.consumedAt&&(x.ownerId!==x.createdBy?x.lastUsedBy!==x.ownerId:(!x.nextResaleAt||t>=x.nextResaleAt))).slice(-12)){
  const owner=w.people[item.ownerId];if(!owner||owner.dead)continue
  if(item.lastUsedBy!==owner.id&&!item.equipped&&t>=(item.acquiredAt??item.createdAt)+2){useCreatedItem(w,owner,item.id,log);item.usedOnceAt=t}
  if(item.ownerId===item.createdBy&&t>=(item.acquiredAt??item.createdAt)+120&&item.lastUsedBy===owner.id&&c.listings.filter(x=>x.status==='listed'&&x.blueprintId===item.blueprintId).length<3&&['seat','storage','tool','light','decor','instrument'].some(k=>item.capabilities.some(x=>x.type===k)))listCreatedItem(w,owner,item.id,null,log)
 }
 if(t%60===0){
  for(const listing of c.listings.filter(x=>x.status==='listed'&&t-x.listedAt>=30).slice(0,4)){
   const item=c.items.find(x=>x.id===listing.itemId),bp=c.blueprints.find(x=>x.id===listing.blueprintId)
   const buyer=P.find(p=>p.id!==listing.sellerId&&!p.dead&&p.age>=16&&(p.cash||0)>=listing.price+25&&!c.prototypes.some(j=>j.residentId===p.id&&['queued','making'].includes(j.status))&&(p.id+Math.floor(t/60))%3!==0)
   if(!buyer)continue;const result=buyCreatedItem(w,buyer,listing.id,log);if(result.ok){buyer.lastCreationPurchaseAt=t;writerNote(buyer,item,bp)}
  }
 }
 compactCreation(c);return c
}

function writerNote(p,item,bp){if(!bp)return;p.lastCreationPurchaseAt=p.lastCreationPurchaseAt||0;p.lastCreationItem=item?.id||null}
