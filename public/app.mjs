import {CITY_LIST,CITY_OFFSETS,getCityMap} from './world_maps.mjs'
import {generateBlueprint,drawBlueprint2D} from './blueprint.mjs'
import {outfit} from './resident.mjs'
import {circle,outlook,progress,reserve,stamp,weather,windDirs,buildings as B,graves,outdoors,projects,baseCount,townMap,levels,houseId,near as canTalk,seasonOf,weekdayOf,receptionCapacity,homeCapacity} from './world.mjs'
import {FURNITURE,FURNITURE_KEYS,furniturePrice,getDeco,homeRating} from './furniture.mjs'
import {map,sprite} from './three_town.mjs'
import {createThemeAudio,dialogueAudio} from './audio.mjs'
const bgm=createThemeAudio()
const speechAudio=dialogueAudio(bgm)
const SVG_BGM_ON=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
const SVG_BGM_OFF=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9b9486" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`
const syncBgmBtn=()=>{const b=$('bgm-btn');if(b){const s=bgm.getState();b.innerHTML=s.enabled?SVG_BGM_ON:SVG_BGM_OFF;b.title=s.enabled?'点击关闭主题音乐':'点击开启主题音乐'}}
bgm.onChange(syncBgmBtn)
document.addEventListener('input',e=>{if(e.target?.id==='bgm-vol'){bgm.setVolume(Number(e.target.value)/100);const lb=e.target.previousElementSibling;if(lb)lb.textContent='音量 '+e.target.value+'%'}})
function setMapLayers(changes){
 town.setLayers(changes)
 try{localStorage.setItem('shiguang.mapLayers',JSON.stringify(town.getLayers()))}catch{}
}
function toggleLayerFilter(open){
 $('layer-filter').hidden=!open
 $('map-layer-button').setAttribute('aria-expanded',String(open))
 if(open)renderLayerFilter()
}
function renderLayerFilter(){
 const el=$('layer-filter');if(!el||!town?.getLayers)return
 const L=town.getLayers()
 const mk=(k,lb)=>`<label><input type="checkbox" data-layer="${k}" ${L[k]?'checked':''}><span>${lb}</span></label>`
 el.innerHTML=`<h4><span>建筑名称显示</span></h4><div class="lf-grid">${mk('gov','政府')}${mk('base','公共地标')}${mk('npcShop','商铺')}${mk('home','居民住宅')}${mk('inst','交通枢纽')}${mk('status','人物头顶标')}</div>
 <h4><span>气泡消息类型</span></h4><div class="lf-grid">${mk('chat','说话气泡')}${mk('divine','神谕与异象')}</div>
 <div class="lf-actions"><button data-act="lf_all">全选</button><button data-act="lf_clean">仅看地标</button><button data-act="lf_none">全部隐藏</button></div>`
}
document.addEventListener('change',e=>{
 const k=e.target?.dataset?.layer
 if(k&&town?.setLayers)setMapLayers({[k]:e.target.checked})
})
const $=id=>document.getElementById(id)
const paths={
 live:'M3 4h18v13H9l-5 4v-4H3z M7 9h10M7 13h6',
 city:'M3 21h18M5 21V7l7-4 7 4v14M9 9h1m4 0h1m-6 4h1m4 0h1m-4 8v-4h2v4',
 people:'M9 4a4 4 0 1 0 .01 8A4 4 0 0 0 9 4 M2 21v-2a7 5 0 0 1 14 0v2M16 5a4 4 0 0 1 0 7M18 15q4 1 4 6',
 homes:'M2 11 12 3l10 8M5 10v11h14V10M10 21v-7h4v7',
 past:'M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v6l4 2',
 videos:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 9l5 3-5 3z',
 forbes:'M3 19h18M5 16 3 7l5 4 4-6 4 6 5-4-2 9z',
 settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
 god:'m12 2 2.5 7 6.5 3-6.5 2.5L12 22l-3-7.5L2 12l7-3zM19 2v5m-2-2h5',
 home:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6 M9 12h6m-3-3v6',
 labels:'M2 3h10l10 10-9 9L2 11zM7 7h1v1H7z',
 ai:'M5 5h14v14H5zM9 1v4m6-4v4M9 19v4m6-4v4M1 9h4m-4 6h4m14-6h4m-4 6h4M9 9h6v6H9z',
 sun:'M12 6a6 6 0 1 0 .01 12A6 6 0 0 0 12 6M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
 pause:'M8 5v14M16 5v14',play:'M6 4v16l14-8z',person:'M12 3a5 5 0 1 0 .1 10A5 5 0 0 0 12 3M3 21a9 6 0 0 1 18 0'
}
const icon=(key,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${key==='sun'?'#ffcb4c':'none'}" stroke="${key==='sun'?'#e79a23':'currentColor'}" stroke-width="${key==='pause'?4:2}" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[key]}"/></svg>`
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pages={live:'拾光城动态',city:'市政总览',videos:'拾光社区',people:'居民名册',homes:'建筑一览',past:'城市历史',forbes:'福布斯富豪榜',settings:'系统设置',person:'居民档案',room:'地点详情',inst:'公共机构',vehicle:'车辆详情',stop:'交通枢纽详情',district:'规划片区',cityroom:'地点详情',cityperson:'居民档案',god:'上帝模式',observe:'城市观察',ai:'模型用量'}
let plot=0,w,page='live',id=0,filter='全部',query='',other='',records=[],before='',prevSpeed=1,timer,tab='概况',last=0,replayPos=0,replayMode='全部',replayTimer=0,replayTruncated=false,serverBoot='',povId=null,drawerOpen=false,drawerPinned=false,activeCity='shiguang'
// ponytail: 返回记录只在当前标签页保留，最多保存 32 层。
const panelTrail=[]
const panel=$('information-panel')
const splitPanel=matchMedia('(max-width: 800px)')
function renderCityBar(){
 const bar=$('city-bar');if(bar){bar.innerHTML='';bar.hidden=true}
}
function setDrawer(open){
 drawerOpen=!!open
 document.body.classList.toggle('drawer-open',drawerOpen)
 const tg=$('drawer-toggle')
 const hidden=!drawerOpen&&!splitPanel.matches
 if(hidden&&panel.contains(document.activeElement))tg.focus({preventScroll:true})
 panel.inert=hidden
 tg.setAttribute('aria-expanded',String(!hidden))
 const label=drawerOpen?'收起侧边面板':'展开侧边面板'
 tg.setAttribute('aria-label',label)
 tg.title=label
}
$('drawer-toggle')?.addEventListener('click',()=>setDrawer(!drawerOpen))
$('drawer-pin')?.addEventListener('click',()=>{
 drawerPinned=!drawerPinned
 const pin=$('drawer-pin')
 pin.setAttribute('aria-pressed',String(drawerPinned))
 pin.textContent=drawerPinned?'已固定':'固定'
 if(drawerPinned)setDrawer(true)
})
splitPanel.addEventListener('change',()=>setDrawer(drawerOpen))
setDrawer(false)
window.addEventListener('error',e=>{if(e?.message)toast('页面出错：'+e.message.slice(0,40))})
window.addEventListener('unhandledrejection',()=>{toast('请求或运行异常，请刷新重试')})
const town=map($('town'),()=>w,open,speechAudio,()=>{
 if(drawerOpen&&!drawerPinned&&!splitPanel.matches)setDrawer(false)
})
window.__town=town;Object.defineProperty(window,'__townState',{get:()=>w})
$('tools').innerHTML=['live','videos','city','people','homes','past','forbes','settings'].map((k,i)=>`<button data-page="${k}">${icon(k,21)}${['动态','帖子','市政','居民','建筑','历史','福布斯','设置'][i]}</button>`).join('')
$('god').innerHTML=icon('god')+'上帝模式'
document.querySelector('[data-act=home]').innerHTML=icon('home',18)
try{
 const saved=JSON.parse(localStorage.getItem('shiguang.mapLayers')||'{}')
 const known=town.getLayers()
 town.setLayers(Object.fromEntries(Object.entries(saved).filter(([k,v])=>Object.hasOwn(known,k)&&typeof v==='boolean')))
}catch{}
document.addEventListener('pointerdown',e=>{
 if(!$('layer-filter').hidden&&!e.target.closest('#map-layer-control'))toggleLayerFilter(false)
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('layer-filter').hidden){toggleLayerFilter(false);$('map-layer-button').focus()}
})
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2300)}
function btn(s,act,v='',cls=''){return `<button class="${cls}" data-act="${act}" data-v="${v}">${s}</button>`}
function link(page,id,s){return `<button data-page="${page}" data-id="${id}">${s}</button>`}
function face(p,n=41){return `<canvas class="face" width="${n}" height="${n}" data-face="${p.id}"></canvas>`}
function row(p,info){return `<button class="resident" data-page="person" data-id="${p.id}">${face(p)}<div><b>${p.name}</b> · ${p.age} 岁<small>${esc(info||p.job+' · '+p.action)}</small></div>›</button>`}
const cleanMsg=s=>String(s??'').replace(/^DeepSeek\s*·\s*/,'')
const displayKind=k=>k==='AI对话'?'对话':k
function event(e){
 let p=w.people[e.a],k=displayKind(e.kind)
 return `<button class="event" data-page="${p?'person':e.place!=null?'room':'past'}" data-id="${p?.id??e.place??0}">${p?face(p):icon('god',36)}<div><div class="line"><span class="tag ${e.kind}">${k}</span><small>${stamp(e.t)}</small></div><p>${esc(cleanMsg(e.msg))}</p></div></button>`
}
const empty='<p class="muted">暂时没有相关记录</p>'
const FISH_TOTAL=10
function lakeInfo(w){
 const lake=w.lake||{}
 const stock=Number.isFinite(lake.stock)?lake.stock:20
 const maxStock=Number.isFinite(lake.maxStock)?lake.maxStock:30
 const health=Number.isFinite(lake.health)?lake.health:85
 const ratio=stock/maxStock
 const label=ratio>=0.7&&health>=70?'生态丰沛':ratio>=0.45?'生态良好':ratio>=0.25?'轻度捕捞':'资源紧张'
 return {stock,maxStock,health,label}
}
const list=a=>a.map(event).join('')||empty
const options=(a,sel)=>a.map(s=>`<option ${s===sel?'selected':''}>${s}</option>`).join('')
function bar(){
 const liveCount=page==='live'?'<span data-resident-count><i class="dot"></i> '+w.people.filter(p=>!p.dead).length+' 位居民</span>':''
 $('heading').innerHTML=icon(['room','cityroom','inst','district','stop'].includes(page)?'homes':page==='cityperson'?'person':page==='observe'?'god':page,22)+pages[page]+liveCount+(panelTrail.length?btn('返回','back'):'')
 let a=''
 if(page==='live'||page==='person')a=(page==='live'?['全部','对话','约定','成长','交易','钓鱼','教育','建设','治安','梦境']:['概况','感知','日程','关系','记忆','回放','控制']).map(k=>btn(k,'filter',k,(page==='live'?filter:tab)===k?'active':'')).join('')
 if(['people','homes','past'].includes(page))a='<input id="query" placeholder="搜索姓名、地点或关键词" value="'+esc(query)+'">'
 if(page==='past')a+='<select id="kind">'+options(['全部','对话','约定','成长','交易','钓鱼','生产','求助','心理','家庭','教育','政务','经营','住房','建设','招工','治安','报警','出警','交通','急救','葬礼','宠物','健康','异常','梦境','日记','神谕','干预','生死'],filter)+'</select>'
 $('bar').innerHTML=a
 const buttons=[...$('tools').children]
 const root=buttons.some(b=>b.dataset.page===page)?page:panelTrail.findLast(entry=>buttons.some(b=>b.dataset.page===entry.page))?.page
 for(const b of buttons)b.classList.toggle('active',b.dataset.page===root)
}
function open(k,n=0,restore=null){
 if(!w||!Object.hasOwn(pages,k))return
 if(!restore&&page===k&&id===n){setDrawer(true);return}
 if(!restore){
  const entry={page,id,plot,filter,tab,query,other,records,before,replayPos,replayMode,replayTruncated,scroll:$('content').scrollTop}
  if(page==='observe')Object.assign(entry,{observeTab,observeGroup,observeEvent,compareResident:[...compareResident]})
  panelTrail.push(entry)
  if(panelTrail.length>32)panelTrail.shift()
 }
 replayStop();last++
 page=k;id=n
 ;({plot=0,filter='全部',tab='概况',query='',other='',records=[],before='',replayPos=0,replayMode='全部',replayTruncated=false}=restore||{})
 if(k==='observe'){
  ;({observeTab='居民热点',observeGroup='饥饿',observeEvent='',compareResident=[0,1]}=restore||{})
 }
 setDrawer(true)
 if(k==='stop'){
  const st=w.routes.flatMap(r=>r.stops).find(s=>s.id===n)
  if(st)town.flyTo(st.x,st.y,1.1)
 }
 else if(k==='room')town.focus(n)
 else if(k==='inst'){const it=(w?.institutions||[]).find(x=>x.id===String(n));if(it)town.flyTo(it.x,it.y,1.1)}
 else if(k==='district'){const ds=(w?.districts||[]).find(x=>x.id===String(n));if(ds)town.flyTo(ds.x,ds.y,0.85)}
 else if(k==='cityroom'){
  const [cid,bidStr]=String(n||'').split('|'),off=CITY_OFFSETS[cid],cm=getCityMap(cid),c=w?.cities?.find(x=>x.id===cid)
  const b=[...(cm?.buildings||[]),...(c?.extraBuildings||[])].find(x=>x.id===Number(bidStr))
  if(off&&b)town.flyTo(off.x+b.x,off.y+b.y,1.05)
 }else if(k==='cityperson'){
  const [cid,pid]=String(n||'').split('|'),off=CITY_OFFSETS[cid],c=w?.cities?.find(x=>x.id===cid)
  const p=[...(c?.visitors||[]),...(c?.citizens||[])].find(x=>x.id===pid)
  if(off&&p)town.flyTo(off.x+p.x,off.y+p.y,1.2)
 }
 bar();render();$('content').scrollTop=restore?.scroll??0
 if(k==='person'){
  if(tab==='回放'&&!records.length)void history()
  void refresh(true)
 }else if(['past','room'].includes(k)&&(!restore||!records.length))void history()
}
function back(){
 const previous=panelTrail.pop()
 if(previous)open(previous.page,previous.id,previous)
}
async function history(){
 if(page==='person'&&tab==='回放')return replayHistory()
 let key=++last,params=new URLSearchParams({query,other,before,kind:filter==='全部'?'':filter})
 if(page==='person')params.set('person',id)
 if(page==='room')params.set('place',id)
 let arr=await (await fetch('/history?'+params)).json()
 if(key===last){const top=$('content').scrollTop;records=arr;render();$('content').scrollTop=top}
}
async function replayHistory(){
 let key=++last,all=[],beforeId=''
 for(let i=0;i<10;i++){
  let arr=await (await fetch('/history?'+new URLSearchParams({person:id,before:beforeId}))).json()
  if(key!==last)return
  all.push(...arr)
  if(arr.length<80)break
  beforeId=arr.at(-1).id
 }
 if(key===last){records=all;replayTruncated=all.length>=800;render()}
}
function controls(p){
 if(p.dead)return '<div class="row">'+btn('让他复活','revive')+'</div>'
 let near=w.people.filter(q=>canTalk(p,q,w)),dead=graves(w.people)
 const activities={jump:'蹦跳',kick:'踢球',swing:'荡秋千',sit:'坐长椅',stretch:'拉伸'}
 if(p.age>=12)activities.fish='钓鱼'
 if(p.bag.鲜鱼)activities.sell='去餐厅卖鱼'
 return `<h3>衣柜与卫生</h3><div class="row">${btn('换一套','dress')+btn('去超市买新衣','clothes')}</div><small>衣柜 ${p.wardrobe?.length||2} 套 · 卫生 ${p.hygiene??100} / 100</small>
 <h3>指定行动</h3><div class="row"><select id="dest">${B.map(b=>`<option value="${b.id}">${b.name}</option>`).join('')}</select><select id="travelMode" aria-label="交通方式"><option value="auto">自动选择</option><option value="walk">步行</option><option value="drive">驾车</option><option value="taxi">出租车</option><option value="air">飞机 · 拾光↔南汐</option><option value="hsr">高铁 · 青岚↔星港</option><option value="metro">地铁 · 四岛</option></select>${btn('出发','go')}</div>
 <div class="row">${btn('快进到下一个生日','birthday')}</div><small>完整模拟到下一个生日（最多 365 天），期间镇上的生活照常运转。</small>
 <div class="row">${btn('强制睡觉','sleep')+btn('恢复自主','free')}</div>
 ${p.age>=6?'<h3>户外活动</h3><div class="row">'+Object.entries(activities).map(([k,l])=>btn(l,'outing',k)).join('')+'</div>'+(p.age>=12?'<small>公园湖畔 · 鱼竿 30 元，鱼饵 5 元 / 5 次。暴雨暂停。</small>':'')+(dead.length?'<div class="row"><select id="graveId" aria-label="选择墓位">'+dead.map(q=>'<option value="'+q.id+'">'+esc(q.name)+'</option>').join('')+'</select>'+btn('前去祭拜','outing','visit')+'</div>':''):''}
 <h3>思想与对话</h3><small>神谕可直接改变现实。如“你获得了五百块”。“你的生命还剩2天”到期会离世，点恢复可解除。托梦只影响感受。</small><input style="width:100%" id="idea" maxlength="100" placeholder="输入一句话…">
 <div class="row">${btn('神谕','oracle')+btn('托梦','dream')+btn('设为目标','goal')}</div>
 ${near.length?'<div class="row"><select id="target">'+near.map(q=>'<option value="'+q.id+'">'+q.name+'</option>').join('')+'</select>'+btn('对 TA 说','say')+'</div>':'<small>靠近其他居民后可以指定对话。</small>'}
 ${p.age>=18?'<h3>自费扩建</h3><div class="row"><select id="project">'+projects.map((x,i)=>'<option value="'+i+'">'+x.title+' · ¥'+x.price+'</option>').join('')+'</select>'+btn('开工','build')+'</div><small>消耗本人存款，含开路、建设和工厂启动资金。</small>':''}
 <h3>身体与财富</h3><div class="row">${btn('生病','sick')+btn('恢复','heal')+btn('+100 元','money',100)+btn('−100 元','money',-100)+btn('死亡','kill','','warn')}</div>`
}
function archive(){return list(records)+(records.length===80?btn('更早记录','more'):'')+(before?btn('回到最新','latest'):'')}
function extra(p){
 const pets=w.animals.filter(a=>a.owner===p.id)
 const props=Object.keys(w.owners).filter(i=>w.owners[i]===p.id)
 const estAssets=p.cash+props.length*450+(w.shops||[]).filter(s=>s.boss===p.id).reduce((sum,s)=>sum+(s.cash||0),0)
 const skills=Object.entries(p.skills||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(' · ')
 return `<div class="box">${p.home==null?'暂无固定住所':(w.owners[p.home]===p.id?'自住':'同住 / 租住')+' · '+B[p.home].name}${p.arrears?' · 欠租 '+p.arrears+' 天':''}<br>资产估值 · ¥${estAssets}（含现金、房产与名下店铺）
 ${p.ill?'<br>健康状况 · '+esc(p.ill):''}
 ${p.chat>w.t&&w.people[p.chatWith]?.chatWith===p.id?'<br>正停步与 '+w.people[p.chatWith].name+' 交谈':''}
 ${pets.length?'<br>宠物 · '+pets.map(a=>a.type+'「'+a.name+'」').join('、'):''}
 ${props.length?'<div class="row">'+props.map(i=>link('room',i,'房产 · '+B[i].name)).join('')+'</div>':''}</div>
 <h3>${p.job==='学生'?levels[p.level]+' · 已上 '+p.lessons+' 节课':p.degree||'技能与经验'}</h3>
 <p>${p.job==='教师'?'教学专长':p.level<2?'兴趣方向':'专业方向'} · ${esc(p.major)}</p><small>${skills||'还没有掌握的技能'}</small>
 <div class="row">${w.plots.filter(x=>x.owner===p.id).map(x=>link('room',x.id,x.name)).join('')}</div>`
}
function details(id){
 let s=w.shops[id],lot=w.plots[id-baseCount],out=''
 if(houseId(id))out+='<div class="row">房主 '+link('person',w.owners[id]??lot?.owner,w.people[w.owners[id]??lot?.owner]?.name??'待继承')+'</div>'
 if(lot&&lot.kind>=0){
  const i=lot.industry
  out+='<div class="box">'+(lot.closed?'停业':lot.open?'营业中':lot.approval>w.t?'建设审批中':'施工中')+' · 总投资 ¥'+lot.cost+(!lot.open?'<br>预计落成 '+stamp(lot.ready):'')+
   (i?'<br>'+esc(i.label)+(i.mode==='factory'?'<br>生产 '+esc(i.product)+(i.inputs?.length?' · 原料 '+esc(i.inputs.join('、')):'')+'<br>供货去向 '+esc(lot.buyer||'等待下游订单'):'')+'<br>最近净现金流 ¥'+(lot.profit||0):'')+'</div>'

 }
 if(s.boss!=null&&!houseId(id))out+='<div class="row">经营者 '+link('person',s.boss,w.people[s.boss].name)+'</div>'
 if(lot?.kind>=3){
  const today=lot.salesDay===Math.floor(w.t/1440)
  const supplied=lot.supplyDay===Math.floor(w.t/1440)
  out+=lot.industry?.mode==='factory'
   ? '<p>今日供货 '+(supplied?lot.supplySold||0:0)+' 份 · 实收 ¥'+(supplied?lot.supplyRevenue||0:0)+'</p>'
   : '<p>今日居民到店消费 '+(today?lot.salesCount||0:0)+' 笔 · 实收 ¥'+(today?lot.revenueToday||0:0)+(lot.closed?' · 已停业':'')+'</p>'
 }
 if(lot?.kind>=3)out+='<h3>在职员工</h3><div class="row">'+(w.people.filter(p=>!p.dead&&p.site===id).map(p=>link('person',p.id,p.name)).join('')||'暂无雇员')+'</div>'
 if(id===1)out+='<div class="box">120 救护车 · '+w.rescue.state+'　等待 '+w.rescue.queue.length+' 人<br>'+(w.people[w.rescue.job?.id]?.name||'')+'</div>'
 if(id===9)out+='<div class="box">警车 · '+w.car.state+'　待处理 '+w.cases.length+' 件<br>'+(w.people[w.car.officer]?.name||'')+(w.cases[0]?' · '+B[w.cases[0].site].name+' '+w.cases[0].kind:'')+'</div>'
 if(id===47){
  const reg=(w.hotelRegistry||[]).slice(0,12)
  const stayNow=w.people.filter(p=>!p.dead&&p.inside===47)
  const hotelFee=s?.price||30
  const boss=s?.boss!=null?w.people[s.boss]:null
  out+='<div class="box">松风酒店 · 独立客房 6 间（201–204、301–302）<br>酒店老板：'+(boss?link('person',boss.id,boss.name):'待分配')+'<br>双人房定价：¥'+hotelFee+'/晚（老板 AI 按客流动态调整）<br>当前在住 '+stayNow.length+' 人'+(stayNow.length?'（'+stayNow.map(p=>esc(p.name)+(p.hotelRoom?'·'+p.hotelRoom:'')).join('、')+'）':'')+'</div>'
  out+='<h3>实名入住登记台账（虚拟身份证）</h3><div class="box">'+(reg.length?reg.map(r=>`<div style="margin-bottom:6px;border-bottom:1px dashed #e2d9c2;padding-bottom:4px"><b>${esc(r.roomNo)} 房</b> · ${r.names.map(esc).join(' & ')} · ¥${r.fee}<br><small>证件：${r.idCards.map(esc).join(' / ')}<br>${stamp(r.checkIn)} · ${esc(r.note)}</small></div>`).join(''):'<small>暂无入住登记记录</small>')+'</div>'
 }
 if(id===7){
  const ls=lakeInfo(w)
  out+='<div class="box">公园湖畔水域 · '+ls.label+'（'+ls.stock+' / '+ls.maxStock+' 条）<br>生态健康度 '+ls.health+' / 100 · 可栖息 '+FISH_TOTAL+' 种鱼类</div>'
 }
 if(id===49)out+='<h3>动物名册</h3>'+w.animals.map(a=>'<p>'+a.type+'「'+a.name+'」 · '+(a.store?'等待领养':a.owner==null?'出没在'+B[a.at].name:link('person',a.owner,w.people[a.owner].name))+'</p>').join('')
 if([2,50,51,52].includes(id)){
  out+='<h3>师生名册</h3><div class="row">'+w.people.filter(p=>!p.dead&&p.site===id).map(p=>link('person',p.id,p.name+' · '+(levels[p.level]||p.job))).join('')+'</div>'
 }
 if([53,54].includes(id)){
  out+='<div class="box">账面 ¥'+s.cash+' · '+w.people.filter(p=>!p.dead&&p.site===id).map(p=>p.job+' '+p.name).join('、')+'</div>'
  if(w.grid&&w.network&&w.sanitation&&w.research){
   const hls=Object.values(w.hotlines||{}).map(h=>h.name+' '+h.active.length+'/'+h.lines+' 线（排队 '+h.queue.length+'，占线 '+h.busyHits+' 次）').join('<br>')
   const mats=Object.entries(w.materials||{}).map(([k,v])=>k+' '+v).join(' · ')
   const td=(w.tenders||[]).slice(0,3).map(t=>'<div><small>'+esc(t.status)+'</small> '+esc(t.title)+(t.winnerName?' · 中标：'+esc(t.winnerName):'')+'</div>').join('')
   const netState=w.network.outage?'🔴 短暂断网':w.network.congested?'🟠 拥堵瓶颈（待扩容）':'🟢 畅通'
   const nextBwCost=100+Math.floor((w.network.bandwidth||20)/20)*50
   out+='<h3>市政与基础设施运行</h3><div class="box">⚡ 电网：'+(w.grid.outage?w.grid.outage.zone+'区停电（'+esc(w.grid.outage.reason)+'）':'全镇供电正常')+'<br>🌐 网络：'+netState+' · 带宽 <b>'+w.network.used+'/'+w.network.bandwidth+'M</b>（在线 '+w.network.onlineGamers+' 人 · 已升级 '+(w.network.upgrades||0)+' 次 · 下档 +20M 需 ¥'+nextBwCost+'）<br>🧹 环卫：街面垃圾 '+w.sanitation.litter.length+' · 小车 '+w.sanitation.cartLoad+' · 垃圾站 '+w.sanitation.stationStock+'<br>🔬 科研：当前「'+esc(w.research.focus)+'」 '+(w.research.progress[w.research.focus]||0)+'% · 已解锁 '+w.research.unlocked.length+' 项<br>🧱 建材：'+mats+'</div>'+(w.tax?'<h3>动态税收制度</h3><div class="box">起征点：¥'+w.tax.threshold+' · 个人税率：'+Math.round(w.tax.rate*100)+'% · 商户税率：'+Math.round(w.tax.bizRate*100)+'%<br>累计税收：¥'+(w.tax.collected||0)+(w.tax.records?.length?'<br><small>'+w.tax.records.slice(0,3).map(esc).join('<br>')+'</small>':'')+'</div>':'')+'<h3>部门热线与占线情况</h3><div class="box">'+hls+'</div>'+(td?'<h3>近期政府招标</h3><div class="box">'+td+'</div>':'')
  }
 }
 return out
}
function agenda(p){
 const upcoming=w.agenda.filter(a=>a.ids.includes(p.id)).sort((a,b)=>a.time-b.time)
 function card(a){
  const other=w.people[a.ids.find(i=>i!==p.id)]
  return `<section class="box itinerary"><b>${stamp(a.time)} · ${esc(B[a.place].name)}</b>
   <div>${other?'与 '+link('person',other.id,esc(other.name))+' 一起':'个人计划 · '}${esc(a.action)}</div>
   <ol>${a.steps.map(s=>`<li><small>${stamp(s.t)}</small>${esc(s.msg)}</li>`).join('')}</ol></section>`
 }
 return '<h3>接下来的安排</h3>'+(upcoming.map(card).join('')||empty)+'<h3>最近的经过与结果</h3>'+((p.traces||[]).map(card).join('')||empty)
}
function growth(p){
 const aim=p.aim
 if(!p.values||p.age<6)return ''
 const actual=progress(p,w.people,w.t)
 const unit=aim?{save:'元',friends:'人',help:'次',study:'点'}[aim.kind]:''
 return `<h3>近期目标</h3>${aim?`<div class="box aim"><b>${esc(aim.title)}</b>　${actual} / ${aim.target} ${unit}
 <progress value="${actual}" max="${aim.target}" aria-label="目标进度"></progress>
 <small>${esc(aim.why)} · ${stamp(aim.start)} 起</small></div>`:'暂时没有明确的打算'}
 <h3>价值取向</h3><div class="stat">${Object.entries(p.values).map(([k,v])=>`<b>${k}　${v}<meter min="0" max="100" value="${v}"></meter></b>`).join('')}</div>
 <p>希望留存 ¥${reserve(p)}　可用于娱乐 ¥${Math.max(0,p.cash-reserve(p))}</p>
 ${p.changes.length?'<h3>什么改变了我</h3>'+p.changes.slice(0,3).map(x=>`<p><small>${stamp(x.t)}</small><br>${esc(x.msg)}</p>`).join(''):''}`
}
function uiBar(label,val,max=100,color=null){
 const v=Math.max(0,Math.min(max,Math.round(Number(val)||0)))
 const pct=Math.round((v/Math.max(1,max))*100)
 const col=color||(pct>=70?'#3c9460':pct>=35?'#d99036':'#c84b42')
 return `<div class="ui-bar"><div class="ui-bar-top"><span>${esc(label)}</span><span>${v}${max===100?'%':'/'+max}</span></div><div class="ui-track"><div class="ui-fill" style="width:${pct}%;background:${col}"></div></div></div>`
}
function relationTag(p,q){
 if(!p||!q)return {role:'熟人',color:'#7b8e7e'}
 const r=p.rel?.[q.id]||{like:0,trust:0,love:0,talks:0}
 if(p.partner===q.id)return {role:p.sex==='男'?'妻子':'丈夫',color:'#d64b68'}
 if(p.parents?.includes(q.id))return {role:q.sex==='男'?'父亲':'母亲',color:'#c9852b'}
 if(q.parents?.includes(p.id))return {role:q.sex==='男'?'儿子':'女儿',color:'#c9852b'}
 if(p.parents?.length&&q.parents?.some(i=>p.parents.includes(i))){
  const older=q.age>=p.age
  return {role:q.sex==='男'?(older?'哥哥':'弟弟'):(older?'姐姐':'妹妹'),color:'#c9852b'}
 }
 if((p.partner!=null||q.partner!=null)&&p.partner!==q.id&&((r.love||0)>=18||(r.intimacy||0)>0)){
  return {role:q.partner==null&&p.partner!=null?'情人/小三':'婚外情人',color:'#b8325a'}
 }
 if((w.onlineRomances||[]).some(x=>(x.a===p.id&&x.b===q.id)||(x.b===p.id&&x.a===q.id)))return {role:'网恋对象',color:'#db5a94'}
 if((r.love||0)>=30||(r.intimacy||0)>0)return {role:'恋人',color:'#e05272'}
 if((r.love||0)>=14)return {role:'暧昧对象',color:'#e87da0'}
 if((r.trust||0)<=-18||(r.like||0)<=-15)return {role:'仇人',color:'#b83832'}
 if((r.trust||0)<0)return {role:'嫌隙',color:'#c96649'}
 if(p.roommate===q.id)return {role:'合租室友',color:'#4a86a8'}
 const debt=(w.debts||[]).find(d=>(d.from===p.id&&d.to===q.id)||(d.to===p.id&&d.from===q.id))
 if(debt)return {role:debt.from===p.id?'欠债人':'债主',color:'#8f6b3e'}
 if(p.job==='学生'&&q.job==='学生')return {role:'同学',color:'#4b83b8'}
 if(p.site!=null&&p.site===q.site&&p.site!==11&&p.site<55)return {role:'同事',color:'#3e8a7d'}
 if((r.like||0)>=25&&p.sex===q.sex)return {role:p.sex==='男'?'哥们':'闺蜜',color:'#328c5a'}
 if((r.like||0)>=30&&(r.trust||0)>=20)return {role:'挚友',color:'#2e8555'}
 if((p.following||[]).includes(q.id)||(p.followers||[]).includes(q.id))return {role:'网友',color:'#6b6bc2'}
 if((r.like||0)>=15)return {role:'朋友',color:'#4b9464'}
 return {role:'熟人',color:'#7b8e7e'}
}
function relationGraph(p){
 const nodes=[],seen=new Set([p.id])
 const push=(q)=>{if(!q||seen.has(q.id)||nodes.length>=10)return;seen.add(q.id);const t=relationTag(p,q);nodes.push({q,role:t.role,color:t.color})}
 if(p.partner!=null)push(w.people[p.partner])
 for(const q of w.people)if(p.parents.includes(q.id))push(q)
 for(const q of w.people)if(q.parents.includes(p.id))push(q)
 for(const q of w.people)if(p.parents.length&&q.parents.some(i=>p.parents.includes(i)))push(q)
 if(p.roommate!=null)push(w.people[p.roommate])
 for(const [i] of Object.entries(p.rel).sort((a,b)=>(Math.abs(b[1].like)+Math.abs(b[1].trust)+(b[1].love||0)*2)-(Math.abs(a[1].like)+Math.abs(a[1].trust)+(a[1].love||0)*2))){
  push(w.people[i])
 }
 if(!nodes.length)return ''
 const cx=160,cy=118,rad=82
 const lines=nodes.map((n,i)=>{const a=i/nodes.length*Math.PI*2-Math.PI/2,x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad;return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${n.color}" stroke-width="${/妻|夫|恋|情人/.test(n.role)?2.8:1.8}" opacity="0.82"/>`}).join('')
 const dots=nodes.map((n,i)=>{
  const a=i/nodes.length*Math.PI*2-Math.PI/2,x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad
  const bw=Math.max(26,n.role.length*10+8)
  return `<g style="cursor:pointer" data-node="${n.q.id}"><title>${esc(n.q.name)} · ${n.role}${n.q.dead?'（已故）':''}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15" fill="${n.q.dead?'#cfd4ce':'#fffaf0'}" stroke="${n.color}" stroke-width="2.4"/><text x="${x.toFixed(1)}" y="${(y+3.5).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#2b3f31">${esc(n.q.name.slice(0,2))}</text><rect x="${(x-bw/2).toFixed(1)}" y="${(y+12).toFixed(1)}" width="${bw}" height="13" rx="6.5" fill="${n.color}"/><text x="${x.toFixed(1)}" y="${(y+21.5).toFixed(1)}" text-anchor="middle" font-size="8" font-weight="700" fill="#ffffff">${esc(n.role.slice(0,4))}</text></g>`
 }).join('')
 return `<h3>🕸 人物关系图谱</h3><div class="box" style="padding:6px;text-align:center"><svg viewBox="0 0 320 245" width="100%" style="max-width:320px">${lines}${dots}<circle cx="${cx}" cy="${cy}" r="19" fill="#2f5e44"/><text x="${cx}" y="${cy+4}" text-anchor="middle" font-size="10" font-weight="700" fill="#fffaf0">${esc(p.name.slice(0,2))}</text></svg><small style="display:block;color:#6c6658">节点下方已直接标注关系身份（点击可跳转）</small></div>`
}
function friends(p){
 if(!p.values)return ''
 const close=circle(p,w.people,w.t)
 return '<h3>朋友圈 · '+close.length+' 人</h3>'+(close.map(q=>row(q,outlook(p,q,w.t))).join('')||'<small>还没有双方都认可的朋友</small>')
}
const replayQuiet=new Set(['日常','交易','对话','心声','AI对话','梦境'])
function replayEvents(){
 const list=records.slice().sort((a,b)=>(a.t-b.t)||(a.id-b.id))
 return replayMode==='高光'?list.filter(e=>!replayQuiet.has(e.kind)):list
}
function replayStop(){if(replayTimer){clearInterval(replayTimer);replayTimer=0}}
function replay(p){
 const ls=replayEvents()
 if(!ls.length)return '<h3>人生回放 · '+esc(p.name)+'</h3>'+empty
 replayPos=Math.max(0,Math.min(replayPos,ls.length-1))
 const e=ls[replayPos],big=records.filter(x=>!replayQuiet.has(x.kind)).length
 return `<h3>人生回放 · ${esc(p.name)}</h3>
 <small>按时间正序，重走一遍 ${esc(p.name)} 的人生。${replayMode==='高光'?'现在只看人生大事。':'现在看全部经历。'}已载入 ${records.length} 条记录，其中人生大事 ${big} 条。${replayTruncated?'（最多载入最近 800 条）':''}</small>
 <div class="box"><small>第 ${replayPos+1} / ${ls.length} 幕 · ${stamp(e.t)} · ${esc(e.kind)}</small><br>${esc(e.msg)}</div>
 <div class="row">${btn('上一幕','replay','prev')+btn(replayTimer?'暂停':'播放','replay','play')+btn('下一幕','replay','next')+btn('回到开头','replay','first')}</div>
 <div class="row">${btn('只看人生大事','replaymode','高光',replayMode==='高光'?'active':'')+btn('全部记录','replaymode','全部',replayMode==='全部'?'active':'')}</div>
 <small>回放只是翻阅记录，不会改变世界。附近场景可以点开查看。</small>
 <h3>这一刻前后</h3><div>${list(ls.slice(Math.max(0,replayPos-3),replayPos+4))}</div>`
}
function person(p){
 let a=`<div class="resident">${face(p,58)}<div><b>${p.name}</b> · ${p.age} 岁 · ${p.sex}<small id="occupation">${p.trait} · ${p.job} · ¥${p.cash}</small><small id="doing">${esc(p.action)}</small></div></div>`
 if(p.look)a+='<small>'+outfit(p,w.t,w.weather).wear+' · '+(p.age<3?'婴幼儿':p.age<6?'幼儿':p.age<13?'儿童':p.age<18?'少年':p.age<36?'青年':p.age<60?'中年':'老年')+'</small>'
 if(p.pregnancy)a+='<div class="box">孕期中 · '+(p.pregnancy.checked?'已完成产检':'待去医院产检')+' · 预产期 '+stamp(p.pregnancy.dueAt)+'</div>'
 if(p.angling){
  const sp=p.angling.species||{}
  const got=Object.keys(sp).filter(k=>sp[k]>0)
  a+='<div class="box">钓鱼技巧 '+p.angling.skill+'/10 · 累计 '+p.angling.count+' 条 · 图鉴 '+got.length+'/'+FISH_TOTAL+' 种<br>最重 '+p.angling.best+' kg · 最近 '+esc(p.angling.last||'暂无')+(got.length?'<br><small>'+got.map(k=>esc(k)+'×'+sp[k]).join('、')+'</small>':'')+'</div>'
 }
 if(p.reaction)a+='<div class="box" role="status"><b>'+p.reaction.kind+' · '+stamp(p.reaction.t)+'</b><br>'+esc(p.reaction.text)+'</div>'
 if(p.deathAt!=null)a+='<p class="warn">生命期限 '+stamp(p.deathAt)+' · 还剩 <b id="remaining">'+(p.deathAt-w.t)+'</b> 分钟</p>'
 if(tab==='感知')return a+perceptionPanel(p)
 if(tab==='日程')return a+agenda(p)
 if(tab==='回放')return a+replay(p)
 if(tab==='记忆'&&filter==='全部'&&other===''){
  a+='<h3>长久记得的事</h3>'+((p.memories||[]).slice().reverse().map(e=>`<div class="box"><small>${stamp(e.t)} · ${esc(e.kind)}</small><br>${esc(e.msg)}</div>`).join('')||empty)+'<h3>完整经历</h3>'
 }
 if(tab==='控制')return a+controls(p)
 if(tab==='关系'){
  const news=(w.rumors||[]).filter(u=>u.knownBy.includes(p.id)).slice(0,4)
  const family=w.people.filter(q=>q!==p&&(p.partner===q.id||p.parents.includes(q.id)||q.parents.includes(p.id)||p.parents.length&&q.parents.some(i=>p.parents.includes(i))))
  const relCards=Object.entries(p.rel).sort((a,b)=>(Math.abs(b[1].like)+Math.abs(b[1].trust)+(b[1].love||0)*2)-(Math.abs(a[1].like)+Math.abs(a[1].trust)+(a[1].love||0)*2)).map(([i,r])=>{
   const q=w.people[i];if(!q)return ''
   const rt=relationTag(p,q)
   const lk=Math.max(0,Math.min(100,Math.round(r.like||0))),tr=Math.max(0,Math.min(100,Math.round((r.trust||0)+50)))
   return `<button class="resident" data-act="pair" data-v="${i}">${face(q)}<div style="flex:1"><b>${esc(q.name)}</b><span class="rel-badge" style="background:${rt.color}">${esc(rt.role)}</span><small>${esc(outlook(p,q,w.t))} · 交谈 ${r.talks} 次${r.intimacy?' · 亲密 '+r.intimacy+' 次':''}</small><div class="rel-mini"><span>好感 ${r.like}<div class="ui-track"><div class="ui-fill" style="width:${lk}%;background:#4a9b68"></div></div></span><span>信任 ${r.trust}<div class="ui-track"><div class="ui-fill" style="width:${tr}%;background:${r.trust<0?'#c84b42':'#4a86b8'}"></div></div></span></div></div>›</button>`
  }).join('')||empty
  return a+relationGraph(p)+(family.length?'<h3>👨‍👩‍👧 亲属关系</h3>'+family.map(q=>{const rt=relationTag(p,q);return `<button class="resident" data-page="person" data-id="${q.id}">${face(q)}<div><b>${esc(q.name)}</b><span class="rel-badge" style="background:${rt.color}">${esc(rt.role)}</span><small>${q.age} 岁 · ${esc(q.job)} · ${esc(q.action)}</small></div>›</button>`}).join(''):'')+(news.length?'<h3>🗣 听说的镇上消息</h3><div class="box">'+news.map(u=>`<small>${stamp(u.t)} · ${esc(u.kind)}</small><br>${esc(u.msg)}`).join('<hr>')+'</div>':'')+friends(p)+(p.age>=18?'<div class="row">'+btn('私密记录','private')+'</div>':'')+'<h3>📋 全部社交关系（点选看共同记录）</h3>'+relCards
 }
 if(tab==='记忆')return a+(filter==='私密'?'<h3>私密记录 · 仅上帝可查看</h3>':'')+(other!==''?'<h3>与'+w.people[other].name+'的共同记录</h3>':'')+archive()
 return a+`<div class="row">${(p.dead?btn('查看墓碑','tomb'):btn('走进 TA','pov')+btn('跟随','follow'))+(p.inside!=null||p.home!=null?link('room',p.inside??p.home,p.inside!=null?'进入当前房间':'查看住所'):'')+btn('干预','filter','控制')}</div>
 <div class="ui-bars">${uiBar('健康',p.health??100)}${uiBar('体力',p.energy??100)}${uiBar('饱腹',p.food??100)}${uiBar('心情',p.mood??70)}${uiBar('卫生',p.hygiene??100)}${uiBar('道德',p.moral??70,100,'#5d76b8')}</div>
 ${p.emotions&&Object.values(p.emotions).some(v=>v>=10)?'<h3>情绪状态</h3><div class="ui-bars">'+Object.entries(p.emotions).filter(([,v])=>v>=10).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>uiBar(k,v,100,'#c97a4b')).join('')+'</div>':''}
 ${p.thought?`<h3>内心想法 · 仅上帝可见</h3><div class="box">${esc(cleanMsg(p.thought.text))}<br><small>${stamp(p.thought.t)}</small></div>`:''}${p.dead?'':growth(p)}${extra(p)}${p.starved?'<p>连续断粮 '+Math.floor(p.starved/60)+' 小时</p>':''}${p.distress>=24?'<p>持续低落，正在寻求支持</p>':''}<h3>🧭 人生轨迹与信用</h3><div class="box"><small>当前轨迹：<span class="tag ${p.lifePath==='危险暗面'?'生死':p.lifePath==='野心逐梦'?'神谕':'日常'}">${esc(p.lifePath||'安稳平凡')}</span>${(()=>{const lb=typeof p.loan==='object'&&p.loan?(p.loan.balance||0):(Number(p.loan)||0);const ms=typeof p.loan==='object'&&p.loan?(p.loan.missed||0):0;return lb>0?` · 银行贷款 <b>¥${lb}</b>${ms?`（逾期 ${ms} 次）`:''}`:''})()}${(w.blacklist||[]).includes(p.id)?' · <span class="tag 生死">⚖ 法院失信被执行人</span>':''}${p.criminalRecord?.length?` · <span class="tag 生死">🔒 案底 ${p.criminalRecord.length} 次</span>`:''}</small></div><h3>📱 自媒体主页</h3><div class="box"><small>人设：<b>${esc(p.creatorPersona||'普通市民')}</b> · 熟练度 ${p.mediaSkill??10}</small><div class="ui-kpis"><div class="ui-kpi"><b>${p.followers?.length||0}</b><small>粉丝</small></div><div class="ui-kpi"><b>${p.following?.length||0}</b><small>关注</small></div><div class="ui-kpi"><b>${p.creatorStats?.totalViews||0}</b><small>总播放</small></div></div><small>发片 ${p.creatorStats?.posts||0} 条${p.creatorStats?.adSpent?` · 投流 ¥${p.creatorStats.adSpent} / 回报 ¥${p.creatorStats.adReturn||0}`:''}${p.creatorStats?.scandals?` · ⚠️ 翻车 ${p.creatorStats.scandals} 次`:''}</small>${(()=>{const myV=(w.videos||[]).filter(v=>v.authorId===p.id).slice(0,3);return myV.length?'<div style="margin-top:4px;border-top:1px dashed #d9cfb8;padding-top:4px">'+myV.map(v=>`<div><small>• 《${esc(v.title)}》(${v.views}播/${v.likes}赞${v.throttled?' · ⚠限流':''})</small></div>`).join('')+'</div>':''})()}</div><h3>生活习惯</h3><p>${Object.entries(p.interests).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k])=>k).join(' · ')}　${p.pace<8?'慢步':p.pace>11?'快步':'常速'}</p>${p.reason?'<p>此刻 · '+esc(p.reason)+'</p>':''}<h3>人生目标</h3><p>${esc(p.goal)}</p><div class="box">${esc(p.prompt)}</div>
 <p>随身物品 · ${stock(p.bag)}</p>${p.oddList?.length||p.odd?'<h3>记得的异常</h3><div class="box">'+(p.oddList?.length?p.oddList.slice(-5).reverse().map(x=>'<div style="margin-bottom:4px">• '+esc(x)+'</div>').join(''):esc(p.odd))+'</div>':''}<h3>最近经历</h3>${list(records.slice(0,5))}`
}
const stock=o=>Object.entries(o).filter(([,n])=>n).map(([a,n])=>a+' × '+n).join('、')||'暂无'
function cemetery(){
 const dead=graves(w.people),pending=w.people.filter(x=>x.dead&&x.burial)
 if(plot*8>=dead.length&&plot){plot=0;town.focus(10)}
 const choose=dead.length<=8?'':'<div class="row">'+Array.from({length:Math.ceil(dead.length/8)},(_,i)=>btn((i===plot?'✓ ':'')+(i+1)+'区','sector',i)).join('')+'</div>'
 return pending.map(x=>row(x,'葬礼 · '+stamp(x.burial))).join('')+'<h3>静园 · '+dead.length+' 座墓碑</h3><p>石牌坊是墓园入口。打开居民档案的「干预」，选择墓位后点击「前去祭拜」。</p>'+choose+(dead.length?'<div class="stones">'+dead.slice(plot*8,plot*8+8).map(p=>`<button data-page="person" data-id="${p.id}"><b>${p.name} 之墓</b><small>${p.age} 岁 · ${esc(p.cause)}</small><small>${p.died!=null?stamp(p.died):'日期不详'}</small></button>`).join('')+'</div>':'<p class="muted">还没有居民安葬在这里。</p>')
}
function furniturePanel(hid){
 const d=getDeco(w,hid), owned=new Set(d.items), rating=homeRating(w,hid)
 const pend=(d.pending||[]).map(x=>`<div style="margin-top:3px">🚚 <b>${esc(FURNITURE[x.key]?.name||x.key)}</b>（${x.channel==='online'?'网购':'家具店'} · 约 ${Math.max(1,x.eta-w.t)} 分钟送达）</div>`).join('')
 const hist=(d.history||[]).slice(-10).reverse().map(h=>`<div style="padding:4px 0;border-top:1px dashed #e3d8c2"><small><b>${stamp(h.t)}</b> · ${esc(h.buyer||'住户')} 通过${h.channel==='store'?'家具店':'网购'}购入 <b>${FURNITURE[h.key]?.icon||''} ${esc(FURNITURE[h.key]?.name||h.key)}</b>（¥${h.cost||0}）${h.deliveredAt?` · <span style="color:#2f6e4f">已摆放入户</span>`:' · 配送中'}</small></div>`).join('')
 return `<h3>🛋 室内装修 · 住房评分 <span style="color:#2f6e4f">${rating}</span> 分</h3>
 <div class="box"><small>🏠 已有家具：${[...owned].map(k=>(FURNITURE[k]?.icon||'')+' '+esc(FURNITURE[k]?.name||k)).join('、')}</small>${pend?`<div style="margin-top:4px;color:#9c5a18"><small>${pend}</small></div>`:''}<br><small style="color:#6c6658">由住户 AI 根据收入与生活需求自主决定网购或去家具店置办，送达后自动摆进房间。</small></div>
 ${hist?`<div class="box" style="margin-top:6px"><small><b>📜 居民自主置办记录</b></small>${hist}</div>`:'<small style="color:#6c6658">住户暂未购置新家具，攒够存款后会自主选购装修。</small>'}`
}
function room(){
 let b=B[id],ps=w.people.filter(p=>!p.dead&&(p.inside===id||outdoors.includes(id)&&p.at===id&&!p.path))
 const rcap=houseId(id)?homeCapacity(b):receptionCapacity(b)
 const queued=w.people.filter(p=>!p.dead&&p.queueFor===id)
 return `<h3>${b.name} · ${ps.length} 人${rcap?' · 容纳 '+Math.min(rcap,ps.length)+'/'+rcap:''}</h3>${outdoors.includes(id)?'':'<canvas id="room" width="280" height="186"></canvas>'}
 ${queued.length?'<div class="box">🚶 门外排队 '+queued.length+' 人（满员自动叫号）：'+queued.map(p=>esc(p.name)).join('、')+'</div>':''}
 ${houseId(id)?furniturePanel(id):''}
 ${id===10?cemetery():details(id)}
 ${stallPanel(id)}
 ${ps.map(p=>row(p,p.until>w.t?'对'+w.people[p.listener].name+'说：'+p.bubble:p.action)).join('')}
 ${houseId(id)?'<h3>住户</h3><div class="row">'+w.people.filter(p=>p.home===id).map(p=>link('person',p.id,p.name)).join('')+'</div>':''}
 ${(() => {
  const lot=id>=baseCount?w.plots[id-baseCount]:null
  const st=w.shops[id]?.stock||{}
  const priceLine=w.shops[id]?.price!=null?` · 当前定价 ¥${w.shops[id].price}`:''
  if(lot&&lot.kind>=3){
   const rating=lot.rating??76
   const compHtml=(lot.complaints||[]).length?`<div style="margin-top:4px;color:#b2493b"><small>💬 顾客吐槽：${lot.complaints.slice(0,2).map(esc).join('；')}</small></div>`:''
   const stockLine=Object.keys(st).length?`<br><small>库存：${stock(st)}</small>`:''
   return `<div class="box">账面 <b>¥${w.shops[id]?.cash||0}</b>${priceLine} · 口碑 <b>${rating} 分</b><br><small>🏷 主营：${esc(lot.source||'多元服务')}<br>🎯 目标客群：${esc(lot.buyer||'全城居民')}</small>${stockLine}${compHtml}</div>`
  }
  const nm=String(B[id]?.name||''),isBiz=/娱乐|影院|游乐|夜市|KTV|商业街|商城|大厦|公司|科技|电子|信息|中心|售楼|车行|4S/.test(nm)
  return isBiz?'<div class="box">账面 ¥'+w.shops[id].cash+priceLine+'<br><small>业态结算：门票 / 服务 / 租金营收</small></div>':Object.keys(st).length?'<div class="box">账面 ¥'+w.shops[id].cash+priceLine+'<br>'+stock(st)+'</div>':''
 })()}
 <h3>这里发生过</h3>${archive()}`
}
function interior(){
 let cv=$('room'),c=cv.getContext('2d')
 function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 const lot=id>=baseCount?w.plots[id-baseCount]:null
 if(lot&&!lot.open){
  // 在建/审批中地块：显示与地图 3D 一致的围挡工地蓝图，而不是已装修好的成品房间！
  rect(0,0,280,186,'#9b8259');rect(8,8,264,170,'#b5996c')
  for(let x=12;x<268;x+=18){rect(x,8,6,6,'#e0a92b');rect(x,172,6,6,'#e0a92b')}
  rect(34,42,212,102,'#7a6343');rect(40,48,200,90,'#9e835c')
  c.fillStyle='#fff6dc';c.font='bold 14px system-ui';c.textAlign='center'
  c.fillText((lot.state||(lot.approval>w.t?'建设审批中':'施工中'))+' · '+(lot.progress||0)+'%',140,92)
  c.font='11px system-ui';c.fillText('建材未齐前暂不可入住/营业',140,114)
  return
 }
 if(houseId(id)){
  // 数据驱动的住宅室内：默认只有床，买来的家具按区域摆放，另显示在途家具的虚线框
  const deco=getDeco(w,id)
  rect(0,0,280,186,'#d9b98e')
  for(let i=0;i<14;i++)rect(0,8+i*13,280,1,'#c6a074')
  rect(4,4,272,16,'#f4ead0');rect(4,4,272,3,'#fff8e5')
  for(const x of [20,236])rect(x,20,22,34,'#7c5c42')
  rect(126,150,30,26,'#7c5c42');rect(129,153,24,20,'#e8d5ac')
  const zones={ '卧室':[20,36,100,64], '客厅':[130,36,122,64], '厨房':[20,106,100,58], '书房':[130,106,56,58], '餐厅':[194,106,56,58], '阳台':[18,168,244,14] }
  const used={}
  c.textAlign='center'
  for(const k of (deco.items||['bed'])){
   const f=FURNITURE[k]||FURNITURE.bed, z=zones[f.zone]||zones['客厅'], n=used[f.zone]=(used[f.zone]||0)
   used[f.zone]=n+1
   const ww=Math.max(34,z[2]/Math.max(1,Math.ceil((deco.items.filter(x=>(FURNITURE[x]?.zone||'客厅')===f.zone).length))))
   const x=z[0]+(n%Math.max(1,Math.ceil(z[2]/ww)))*ww, y=z[1]+Math.floor(n/Math.max(1,Math.ceil(z[2]/ww)))*((z[3]-18)/2)
   rect(x+1,y+1,ww-4,Math.max(15,z[3]>=40?24:16),'#8e6b4d')
   rect(x+3,y+3,ww-8,Math.max(12,z[3]>=36?20:12),k==='bed'?'#a9c5d7':k==='sofa'?'#b77661':k==='plant'?'#a7c17a':'#f3dfb8')
   c.font='9px system-ui';c.fillStyle='#463425';c.fillText((f.icon||'')+' '+f.name,x+ww/2-1,y+13)
  }
  for(const g of (deco.pending||[])){
   c.strokeStyle='#7e7c6f';c.setLineDash([4,3]);c.lineWidth=1.2;c.strokeRect(228,26,34,26);c.setLineDash([])
   c.fillStyle='#5c5b4e';c.font='8px system-ui';c.fillText('🚚 '+Math.max(1,g.eta-w.t)+'分',245,54)
  }
  c.fillStyle='#6e523d';c.font='bold 10px system-ui';c.fillText('住房评分 '+homeRating(w,id)+' 分',140,176)
  return
 }
 rect(0,0,280,186,'#795037');rect(5,5,270,176,'#deb074')
 for(let i=0;i<17;i++)rect(6,8+i*11,268,1,'#c69261')
 rect(5,5,270,29,'#fae9b9');rect(100,9,60,22,'#8ed3d4');rect(128,9,4,22,'white')
 rect(81,68,123,84,'#c16243');rect(85,72,115,76,'#efd394');rect(89,76,107,68,'#ca7753')
 for(let x of [14,206]){
  rect(x,19,57,54,'#85563a');rect(x+3,22,51,46,'#fff3cd')
  if(id<12||id===42||id===44||id===49||id>=50&&!houseId(id))for(let j=0;j<3;j++){for(let i=0;i<5;i++)rect(x+5+i*10,26+j*14,7,8,['#a7bf5b','#e07b45','#62939a'][i%3]);rect(x,34+j*14,56,3,'#8a6349')}
  else if(id===46){rect(x+6,28,44,5,'#333e48');for(let dx of [6,40])rect(x+dx,23,10,17,'#343c40');rect(x+6,46,45,15,'#628c97')}
  else if(id===45){rect(x+10,32,33,24,'#ae6935');rect(x+17,36,9,9,'#fffade');rect(x+19,38,5,5,'#713e27')}
  else{rect(x+6,25,40,10,'white');rect(x+3,39,51,27,x===14?'#75afaa':'#ce8c50')}
 }
 rect(115,91,52,28,'#824528');rect(115,86,52,28,'#e8ad61')
 if([2,50,51,52,53,54].includes(id)){
  rect(8,8,264,168,'#e9cca1');rect(76,12,128,34,'#68482e');rect(80,15,120,27,'#376456')
  c.fillStyle='#f9edca';c.font='bold 12px system-ui';c.textAlign='center'
  c.fillText(id===53?'政 务 服 务':id===54?'监 察 受 理':B[id].name,140,33)
  for(let j=0;j<3;j++)for(let i=0;i<4;i++){
   let x=23+i*64,y=59+j*38
   rect(x,y,40,19,'#855938');rect(x,y,40,15,'#c98b54');rect(x+7,y+3,13,9,'#fff7db');rect(x+24,y+3,11,9,'#5a826e')
  }
 }else if(id===1){
  rect(7,7,266,170,'#b5d8cb');rect(135,11,10,30,'#c34638');rect(125,21,30,10,'#c34638')
  for(let x of [17,187])for(let y of [24,82,139]){
   rect(x,y,75,30,'#699c9a');rect(x,y,71,27,'#eaf4ec');rect(x+6,y+4,15,20,'white');rect(x+26,y,42,27,'#86bcd2')
  }
 }else if(id===47){
  drawBlueprint2D(c,generateBlueprint(B[47]),280,186)
 }else if(id===49){
  for(let [i,a] of w.animals.filter(a=>a.store).entries()){
   let x=20+i*63;rect(x,116,47,32,'#9e704c');rect(x+3,119,41,24,'#fff0c3')
   c.fillStyle='#3f563d';c.font='bold 10px system-ui';c.textAlign='center';c.fillText(a.type+' '+a.name,x+23,135)
  }
 }else if(id>=baseCount&&!houseId(id)){
  const nm=String(B[id].name||'')
  if(B[id].blueprint||/娱乐|影院|游乐|夜市|KTV|商业街|商城|大厦|公司|科技|电子|信息|中心|售楼|车行|4S|花|茶|甜品|奶茶|书店|琴行|画廊|猫咖/.test(nm)){
   drawBlueprint2D(c,generateBlueprint(B[id]),280,186)
  }else{
   rect(6,28,268,150,'#b2ada3')
   for(let y of [55,113]){
    rect(14,y,250,26,'#434a4c')
    for(let x=18;x<260;x+=14)rect(x,y+3,8,20,'#9ba49a')
    for(let x of [32,139,213]){rect(x,y,23,20,'#965531');rect(x+2,y+2,19,15,'#d19550')}
   }
  }
 }
 let ps=w.people.filter(p=>p.inside===id&&!p.dead)
 ps.forEach((p,i)=>{let x=24+i%7*38,y=88+Math.floor(i/7)*39;sprite(c,outfit(p,w.t,w.weather),x,y);c.fillStyle='#333';c.textAlign='center';c.font='bold 10px system-ui';c.fillText(p.name,x,y+12)})
 cv.onclick=e=>{let p=ps[Math.round((e.offsetX*280/cv.clientWidth-24)/38)+7*Math.round((e.offsetY*186/cv.clientHeight-77)/39)];if(p)open('person',p.id)}
}
const meters=values=>Object.entries(values).map(([key,value])=>
 '<div class="ui-kpi"><b>'+esc(value??'—')+'</b><small>'+esc(key)+'</small></div>').join('')
function perceptionPanel(p){
 const s=p.senses
 if(!s)return p.dead?'<p class="muted">居民已离世，仍可查看个人回放。</p>':empty
 const decision=p.needDecision
 const career=p.career
 return '<h3>身体感知</h3><div class="ui-kpis">'+meters(s.body)+'</div><h3>周边环境</h3><div class="ui-kpis">'+meters(s.environment)+'</div>'+
  '<div class="box">听到 '+esc(s.sounds.join('、')||'安静')+'<br>附近车辆 '+esc(s.vehicles.join('、')||'无')+
  '<br>附近地点 '+s.places.map(o=>esc(B[o.id]?.name??'街区')+(o.stock.length?'（'+esc(o.stock.join('、'))+'）':'')).join('、')+'</div>'+
  (s.people.length?'<h3>身边的人</h3>'+s.people.map(o=>w.people[o.id]?row(w.people[o.id],o.action):'').join(''):'')+
  '<h3>近事与可信度</h3>'+((p.observations||[]).map(m=>'<div class="box"><small>'+stamp(m.t)+' · '+esc(m.source)+' · '+m.confidence+'%</small><br>'+esc(m.msg)+'</div>').join('')||empty)+
  '<h3>最近状态决策</h3>'+(decision?'<div class="box">'+esc(decision.reason)+' · '+esc(decision.status)+(decision.action?' · '+esc(decision.action):'')+'</div>':empty)+
  '<h3>人格倾向</h3><div class="ui-kpis">'+meters(p.personality??{})+'</div>'+
  (career?'<h3>职业记录</h3><div class="ui-kpis">'+meters({职级:career.grade,任职天数:career.days,效率:career.efficiency,满意度:career.satisfaction,最近工资:career.lastPay})+'</div>':'')+
  (p.budget?'<h3>当月收支</h3><div class="ui-kpis">'+meters({收入:p.budget.income,食品:p.budget.food,房租:p.budget.rent,医疗:p.budget.medical,教育:p.budget.education})+'</div>':'')
}
let observeTab='居民热点',observeGroup='饥饿',observeEvent='',compareResident=[0,1]
function observationPanel(){
 const info=w.observation
 const nav='<div class="row">'+['居民热点','模型状态','城市健康','事件回放','居民比较']
  .map(k=>btn(k,'observe-tab',k,k===observeTab?'active':'')).join('')+'</div>'
 if(!info)return nav+empty
 if(observeTab==='模型状态'){
  const a=w.ai
  const pools={dialogue:'对话',oracle:'神谕',posts:'短视频',needs:'状态思考',background:'其他自治'}
  const usage=Object.fromEntries(Object.entries(pools).map(([key,label])=>{
   const prefix=key==='posts'?'post':key
   return [label,(a[prefix+'InFlight']??0)+'/'+(a[prefix+'Concurrency']??2)]
  }))
  return nav+'<h3>线程占用</h3><div class="ui-kpis">'+meters(usage)+'</div>'+
   '<div class="box">今日请求 '+(a.calls??0)+' 次 · 估算 ¥'+(a.fee??0).toFixed(4)+' · 本次运行失败 '+(a.failures??0)+' 次'+
   '<br>等待中 · 对话 '+(a.waiting?.dialogue??0)+' · 神谕 '+(a.waiting?.oracle??0)+' · 短视频 '+(a.waiting?.posts??0)+
   (a.retryAt>Date.now()?'<br>下次重试 '+Math.ceil((a.retryAt-Date.now())/1000)+' 秒后':'')+
   (a.error?'<br>'+esc(a.error):a.enabled?'':'<br>当前使用本地模拟')+'</div>'+
   (a.activeRequests||[]).map(r=>'<div class="box"><b>'+esc(pools[r.pool])+' · '+esc(w.people[r.person]?.name??'社区')+'</b><br>'+esc(r.reason)+'</div>').join('')
 }
 if(observeTab==='城市健康'){
  const traffic=[...info.junctions.map(l=>({...l,label:l.count+' 辆等待'})),...info.accidents.map(l=>({...l,label:'交通事故'}))]
  return nav+'<div class="ui-kpis">'+meters(info.summary)+'</div><h3>拥堵路口与事故</h3>'+
   (traffic.map(l=>btn(l.label+' · '+Math.round(l.x)+', '+Math.round(l.y),'observe-focus',l.x+','+l.y)).join(' ')||empty)+
   '<h3>公共交通</h3>'+(info.transit.map(r=>'<div class="box">'+esc(r.name??r.mode??'线路')+' · '+esc(r.state??'按时刻表运营')+' · 等候 '+r.waiting+' 人</div>').join('')||empty)+
   '<h3>近 30 天记录</h3>'+(info.trends.slice().reverse().map(s=>'<div class="box">'+stamp(s.t)+' · '+s.人口+' 人 · 健康 '+s.平均健康+' · 失业率 '+s.失业率+'% · 国库 ¥'+s.国库+'</div>').join('')||empty)
 }
 if(observeTab==='事件回放'){
  const current=info.events.find(e=>e.id===observeEvent)||info.events[0]
  return nav+'<h3>近期事件</h3>'+info.events.map(e=>btn(e.kind+' · '+esc(e.msg),'observe-event',e.id,e===current?'active':'')).join(' ')+
   (current?'<h3>事件经过</h3><div class="box"><b>'+esc(current.msg)+'</b></div>'+
    current.steps.map(s=>'<div class="box"><small>'+stamp(s.t)+'</small> '+esc(w.people[s.person]?.name??'')+' '+esc(s.action)+
     (s.from==null?'':' · 来自 '+esc(w.people[s.from]?.name??'公开消息'))+'</div>').join(''):empty)
 }
 if(observeTab==='居民比较')return nav+compareResident.map((id,index)=>{
  const p=w.people[id]
  const select='<select data-compare="'+index+'" aria-label="第 '+(index+1)+' 位居民">'+w.people.map(q=>'<option value="'+q.id+'" '+(q===p?'selected':'')+'>'+esc(q.name)+'</option>').join('')+'</select>'
  return '<div class="box">'+select+(p?'<p>'+esc(p.lifePath??'安稳平凡')+' · '+p.age+' 岁 · '+esc(p.job)+' · 健康 '+Math.round(p.health??100)+' · 心情 '+Math.round(p.mood??60)+'</p>'+row(p):'')+'</div>'
 }).join('')
 const hotspots=info.sites[observeGroup]??[]
 const points=hotspots.filter(s=>B[s.place])
 const minX=Math.min(-1700,...points.map(s=>B[s.place].x)),maxX=Math.max(1700,...points.map(s=>B[s.place].x))
 const minY=Math.min(-650,...points.map(s=>B[s.place].y)),maxY=Math.max(1700,...points.map(s=>B[s.place].y))
 const markers=points.map(s=>{
  const x=8+84*(B[s.place].x-minX)/(maxX-minX),y=10+76*(B[s.place].y-minY)/(maxY-minY)
  return '<button data-page="room" data-id="'+s.place+'" title="'+esc(B[s.place].name)+' · '+s.count+' 人" style="position:absolute;left:'+x+'%;top:'+y+'%;transform:translate(-50%,-50%);border-radius:99px">'+s.count+'</button>'
 })
 return nav+'<div class="row">'+Object.keys(info.sites).map(k=>btn(k,'observe-group',k,k===observeGroup?'active':'')).join('')+'</div>'+
  '<div class="box" style="position:relative;height:160px" role="group" aria-label="居民状态热点位置">'+(markers.join('')||'<small>当前没有该类热点</small>')+'</div>'+
  hotspots.map(s=>'<h3>'+esc(B[s.place]?.name??'街上')+' · '+s.count+' 人</h3>'+s.people.map(id=>w.people[id]?row(w.people[id]):'').join('')).join('')
}
document.addEventListener('change',e=>{
 if(!e.target.matches('[data-compare]'))return
 compareResident[Number(e.target.dataset.compare)]=Number(e.target.value)
 render()
})
function god(){
 const a=w.ai||{}
 const fc=w.forecast
 const eta=fc?Math.max(1,Math.round(fc.eta-w.t)):0
 const dayMinute=w.t%1440, until=minute=>((minute-dayMinute+1440)%1440)||1440
 const nextPolicy=until(515), nextTender=until(dayMinute<540?540:780)
 const nextBwCost=100+Math.floor((w.network?.bandwidth||20)/20)*50
 const bwReady=(w.network?.bottleneckHits||0)>=3&&(w.shops?.[53]?.cash||0)>=nextBwCost+60
 return `<div class="row"><button data-page="observe">城市观察</button></div><h3>天气（${w.weatherAuto!==false?'系统自动过渡':'已手动固定'}）</h3>
 <div class="row">${btn((w.weatherAuto!==false?'✓ ':'')+'系统自动/随机','weather','auto',w.weatherAuto!==false?'active':'')}${weather.map((s,i)=>btn((w.weather===i&&w.weatherAuto===false?'✓ ':'')+s,'weather',i)).join('')}</div>
 <div class="box"><small>风向：${windDirs[w.windDir??0]}风 · 风速：${w.windSpeed??2} m/s<br>${fc?'气象预报：预计 '+eta+' 分钟后转「'+weather[fc.target]+'」（准确率约 '+fc.accuracy+'%）':'气象预报生成中…'}</small></div>
 <h3>温度（${w.tempAuto!==false?'系统昼夜温差':'已手动固定'}）</h3><div class="row"><input id="temp" min="-50" max="60" type="range" value="${w.temp}" aria-label="温度"><b id="degrees">${w.temp}℃</b>${btn('改变','temp')}${btn((w.tempAuto!==false?'✓ ':'')+'恢复默认自动','temp','auto',w.tempAuto!==false?'active':'')}</div>
 <h3>✨ 上帝神迹实验室</h3>
 <div class="row">${btn('🎉 全城狂欢节','miracle','festival')}${btn('💰 全民发红包','miracle','hongbao')}${btn('💘 丘比特牵线','miracle','cupid')}${btn('⚡ 突发大停电','miracle','blackout')}${btn('🌠 百年流星雨','miracle','meteor')}</div>
 <h3>📱 拾光短视频平台算法控制台（市政监管）</h3>
 <div class="box"><small>投流单价档位：<b>${{affordable:'亲民阶梯(¥15起)',standard:'标准竞价(¥30起)',premium:'昂贵稀缺(¥60起)'}[w.videoPlatform?.adTier||'affordable']}</b> · 限流系数：<b>${Math.round((w.videoPlatform?.dupPenalty??0.35)*100)}%</b>${w.videoPlatform?.hotTopicOverride?` · 当前热点：<b>#${esc(w.videoPlatform.hotTopicOverride)}</b>`:''}</small></div>
 <div class="row">${[['affordable','亲民 ¥15起'],['standard','标准 ¥30起'],['premium','昂贵 ¥60起']].map(([k,l])=>btn(l,'platform_ad_tier',k,(w.videoPlatform?.adTier||'affordable')===k?'active':'')).join('')}</div>
 <div class="row">${[[0.65,'限流宽松'],[0.35,'限流标准'],[0.2,'限流严苛']].map(([k,l])=>btn(l,'platform_dup_penalty',k,Math.abs((w.videoPlatform?.dupPenalty??0.35)-k)<0.05?'active':'')).join('')}</div>
 <div class="row"><input id="hotTopicInput" maxlength="12" placeholder="输入热点话题，如：全城探店" value="${esc(w.videoPlatform?.hotTopicOverride||'')}"><button data-act="platform_hot_topic" data-v="set">🔥 引爆热点</button><button data-act="platform_hot_topic" data-v="clear">恢复自然</button></div>
 <h3>时间流速</h3><div class="row">${[0,1,2,5,10,20,50,100].map(i=>btn(i?i+'×':'暂停','speed',i)).join('')}</div>
 <h3>快进</h3><div class="row">${[60,360,1440].map(i=>btn('+'+i/60+'小时','skip',i)).join('')}</div>
 <h3>🤖 AI 线程状态</h3><div class="box"><small>对话 ${a.dialogueInFlight||0}/${a.dialogueConcurrency||a.maxConcurrency||2} · 神谕 ${a.oracleInFlight||0}/${a.oracleConcurrency||2} · 短视频 ${a.postInFlight||0}/${a.postConcurrency||2} · 状态思考 ${a.needsInFlight||0}/${a.needsConcurrency||2} · 其他自治 ${a.backgroundInFlight||0}/${a.backgroundConcurrency||2}<br>今日请求 ${a.calls||0} 次 · 估算 ¥${(a.fee||0).toFixed(4)} · ${a.error?esc(a.error):a.paused?'当前暂停':'运行中'}<br>下一次政策评估：${nextPolicy} 游戏分钟 · 下一轮招标评标：${nextTender} 游戏分钟 · 网络扩容：${w.network?.bottleneckHits||0}/3 次拥堵，需国库 ¥${nextBwCost+60}（当前 ¥${Math.round(w.shops?.[53]?.cash||0)}）${bwReady?' · 已满足扩容条件':''}</small></div>
 <div class="box"><small>分别设置各类 AI 线程额度</small><br>${[['dialogue_concurrency','对话','dialogueConcurrency'],['oracle_concurrency','神谕','oracleConcurrency'],['post_concurrency','短视频','postConcurrency'],['needs_concurrency','状态思考','needsConcurrency'],['background_concurrency','其他自治','backgroundConcurrency']].map(([op,label,key])=>`<div class="row" style="margin:4px 0"><b style="width:72px">${label}</b>${[1,2,3,5].map(v=>btn(v+' 线程',op,v,(a[key]||2)===v?'active':'')).join('')}</div>`).join('')}</div>
 <h3>年龄加速</h3><div class="row">${[[1,'正常'],[4,'4×'],[12,'12×']].map(([i,l])=>btn(l,'agespeed',i,(w.ageSpeed||1)===i?'active':'')).join('')}</div>
 <small>只加快年龄：正常 365 天长一岁，4× 约 91 天，12× 约 30 天。升学、退休与寿数会同步提前，日常时间流速不变。</small>
 <small>每秒推进 1 个游戏分钟。快进与 5 倍以上仅做本地模拟。</small>
 <h3>干预居民</h3><div class="row"><select id="who">${w.people.map(p=>'<option value="'+p.id+'">'+p.name+' · '+p.job+'</option>').join('')}</select>${btn('接管','take')}</div>
 <h3>开路与建设</h3>
 <small>优先从所选位置往外延伸，空间不足时另选空地。上帝建设不扣居民存款。</small>
 <div class="row"><select id="origin" aria-label="起点">${B.map(b=>'<option value="'+b.id+'">'+b.name+'</option>').join('')}</select>${btn('开路','expand',-1)}</div>
 <div class="row"><select id="beneficiary" aria-label="业主">${w.people.filter(p=>p.age>=18&&!p.dead).map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join('')}</select>
 <select id="kindBuild" aria-label="建筑类型">${projects.map((s,i)=>'<option value="'+i+'">'+s.title+'</option>').join('')}</select>${btn('建造','expand','house')}</div>
 <h3>新居民</h3><div class="row"><input id="newname" maxlength="10" placeholder="姓名，留空则随机">${btn('加入小镇','newcomer')}${btn('批量引进 +20 人','batchpop',20)}</div>
 <hr><small>本机自动存档，关闭所有游戏页面约 4 秒后暂停。</small>`
}
function renderPOV(){
 const box=$('pov')
 if(!box)return
 const st=town.povState()
 if(!st.active||povId==null||!w?.people[povId]){box.hidden=true;return}
 const p=w.people[povId]
 const asleep=['睡觉','午睡'].includes(p.action)
 const loc=B[p.inside??p.at]?.name||'街上'
 const topEmo=p.emotions?Object.entries(p.emotions).filter(([,v])=>v>=20).sort((a,b)=>b[1]-a[1])[0]:null
 const said=p.until>w.t&&p.bubble?`对 ${w.people[p.listener]?.name||'身边人'} 说：“${esc(p.bubble)}”`:''
 const recent=(w.events||[]).filter(e=>e.a===p.id||e.b===p.id).slice(0,3)
 box.hidden=false
 box.classList.toggle('sleeping',asleep)
 box.innerHTML=`<div class="pov-head"><div><b>${esc(p.name)}</b> <small>· ${p.age}岁 · ${esc(p.job)} · ${esc(loc)}${topEmo?' · '+topEmo[0]:''}</small></div><button class="pov-exit" data-act="exitpov">退出第一人称 (Esc)</button></div>
 <div class="pov-line">${asleep?'🌙 正在熟睡中…（'+(p.dreamRecall?'刚才梦见了'+esc(p.dreamRecall):'安稳呼吸')+'）':'此刻：'+esc(p.action)}${p.reason?' · '+esc(p.reason):''}</div>
 ${said?`<div class="pov-line">💬 ${said}</div>`:''}
 ${p.thought?`<div class="pov-thought">“${esc(cleanMsg(p.thought.text))}”</div>`:''}
 <div class="pov-meters">${['健康','心情','饱腹','体力'].map((l,i)=>{const v=p[['health','mood','food','energy'][i]]??100;return `<span>${l} ${v}<meter value="${v}" max="100"></meter></span>`}).join('')}</div>
 ${recent.length?`<div class="pov-feed">${recent.map(e=>`<div><small>${stamp(e.t)} · ${displayKind(e.kind)}</small> ${esc(cleanMsg(e.msg))}</div>`).join('')}</div>`:''}`
}
function stallPanel(place=null){
 const stalls=(w.marketStalls||[]).filter(s=>s.ends>w.t&&(place==null||s.place===place))
 if(place!=null&&!stalls.length)return ''
 return '<h3>临时摊位</h3><div class="box">'+(stalls.map(s=>`<div><b>${esc(s.name)}</b> · ${esc(B[s.place]?.name||'')}${s.roadside?'路边':''} · ¥${s.fee} · 已成交 ${s.sales} 笔 ${s.item?' · 余 '+s.stock+' 份':''} ${btn('定位','locate-stall',s.id)}</div>`).join('')||'当前没有营业摊位')+'</div>'
}
function cityPanel(){
 if(!w.grid||!w.network||!w.sanitation||!w.research)return empty
 const zones=Object.entries(w.grid.zones||{}).map(([z,ok])=>`<span class="tag ${ok?'':'生死'}">${{core:'核心区',west:'西区',east:'东区'}[z]||z} ${ok?'正常':'停电'}</span>`).join(' ')
 const hls=Object.values(w.hotlines||{}).map(h=>`<div><b>${h.name}</b> · ${h.active.length}/${h.lines} 线 · 排队 ${h.queue.length} · 累计占线 ${h.busyHits} 次</div>`).join('')
 const mats=Object.entries(w.materials||{}).map(([k,v])=>`<b>${k}　${v}</b>`).join('')
 const builds=(w.plots||[]).filter(pl=>!pl.open&&pl.kind>=0).map(pl=>`<div class="box"><b>${esc(pl.name||'在建项目')}</b> · ${esc(pl.state||'开垦清场')} (${pl.progress||0}%) ${link('room',pl.id,'定位工地')}<progress value="${pl.progress||0}" max="100" style="width:100%"></progress><small>${pl.need?Object.entries(pl.need).map(([k,n])=>k+' '+(pl.delivered?.[k]||0)+'/'+n).join(' · '):''}</small></div>`).join('')||'<p class="muted">当前没有在建工地</p>'
 const td=(w.tenders||[]).slice(0,5).map(t=>`<div><span class="tag ${t.status==='已中标'?'':'交易'}">${esc(t.status)}</span> <b>${esc(t.title)}</b>${t.plotId!=null?' '+link('room',t.plotId,'定位工地'):''}<br><small>预算 ¥${t.budget} · 延伸：${esc(t.next)}${t.winnerName?' · 中标：'+esc(t.winnerName):''}</small></div>`).join('<hr>')||empty
 const tr=w.transit?`<h3>✈️ 综合交通枢纽（机场 / 高铁 / 地铁 / 打车）</h3><div class="box">✈ 航班 <b>${esc(w.transit.flight.code)}</b>：${esc(w.transit.flight.status)}${w.transit.flight.passengers?.length?' · 旅客：'+w.transit.flight.passengers.join('、'):''}<br>🚄 高铁 <b>${esc(w.transit.hsr.code)}</b>：${esc(w.transit.hsr.status)}${w.transit.hsr.passengers?.length?' · 乘客：'+w.transit.hsr.passengers.join('、'):''}<br>🚇 地铁 <b>${esc(w.transit.metro.line)}</b>：${esc(w.transit.metro.station)}（${esc(w.transit.metro.status)}）<br>🚕 打车：已完成 ${w.transit.taxis.completed} 单 · 在途 ${w.transit.taxis.active.length} 单</div>`:''
 const cy=w.cyber?`<h3>🛡 线上社交与网安监管</h3><div class="box">已巡检言论 ${w.cyber.scanned} 条 · 风险预警 ${w.cyber.alerts.length} 起 · 已移交警局 ${w.cyber.resolved} 起${(w.onlineChat||[]).slice(0,3).map(m=>`<div style="margin-top:4px"><small>${stamp(m.t)} · ${esc(m.name)}${m.flagged?' <span class="tag 生死">预警</span>':''}</small><br>${esc(m.text)}</div>`).join('')}</div>`:''
 const rts=(w.routes||[]).map(rt=>`<div class="box"><b>${esc(rt.name)}</b><div class="row">${rt.stops.map((st,i)=>link('stop',esc(st.id),(i===rt.stopIdx?'● ':'')+esc(st.name)+' ('+(st.waiting||0)+')')).join('')}</div></div>`).join('')
 const rail=w.railPlan,candidate=rail?.candidate
 const railCard=rail?`<h3>市政高铁规划</h3><div class="box"><b>${esc(rail.status)}</b>${candidate?` · ${esc(candidate.name)}<br><small>站址 (${candidate.x}, ${candidate.y}) · 步行新增覆盖 ${candidate.coveredHomes} 名居民的住址、${candidate.coveredJobs} 名居民的工作地 · 潜在通勤 ${candidate.commuters} 人 · 距道路 ${candidate.accessDistance} 米<br>建设预算 ¥${rail.cost} · 留存财政 ¥${rail.reserve}</small><div class="row">${btn('定位候选站','rail-site')}${rail.status==='待市政批准'?btn('批准高铁站','newstation','hsr-1'):''}</div>`:''}</div>`:''
 const dist=(w.districts||[]).map(d=>`<div><span class="tag ${d.developed?'':'交易'}">${d.developed?'已交付':d.bidding?'招标或施工中':'未开垦'}</span> ${link('district',esc(d.id),esc(d.name))}<br><small>${esc(d.desc)}</small></div>`).join('<hr>')
 const la=w.lastAnalysis?`<div class="box"><small>${stamp(w.lastAnalysis.t)} · ${esc(w.lastAnalysis.source)}</small><br>${esc(w.lastAnalysis.summary)}</div>`:''
 const rteCard=rts?`<h3>🗺 数据驱动线路引擎（群岛地铁 / 北线高铁 / 南线航班）</h3>${rts}<div class="row">${btn('招标开新地铁站','newstation','metro-1')}</div>${dist?'<h3>🏞 待开垦新城地块</h3><div class="box">'+dist+'</div>':''}${la}`:''
 return `<h3>⚡ 电网与分区供电</h3><div class="box">${zones}</div>
 <h3>🌐 网络与实时带宽</h3><div class="box">${w.network.outage?'<b style="color:#b2493b">短暂断网</b>':'畅通'} · ${w.network.used} / ${w.network.bandwidth}M · 在线打游戏/办公 ${w.network.onlineGamers} 人<meter value="${Math.min(w.network.bandwidth,w.network.used)}" max="${w.network.bandwidth}"></meter></div>
 <h3>🤖 AI 与政务时钟</h3><div class="box"><small>对话 ${w.ai?.dialogueInFlight||0}/${w.ai?.dialogueConcurrency||2} · 神谕 ${w.ai?.oracleInFlight||0}/${w.ai?.oracleConcurrency||2} · 短视频 ${w.ai?.postInFlight||0}/${w.ai?.postConcurrency||2} · 状态思考 ${w.ai?.needsInFlight||0}/${w.ai?.needsConcurrency||2} · 其他自治 ${w.ai?.backgroundInFlight||0}/${w.ai?.backgroundConcurrency||2}<br>下一次政策评估：${((515-w.t%1440+1440)%1440)||1440} 游戏分钟 · 下一轮招标评标：${(((w.t%1440)<540?540:780)-w.t%1440+1440)%1440||1440} 游戏分钟<br>网络拥堵 ${(w.network.bottleneckHits||0)}/3 次，扩容需国库 ¥${100+Math.floor(w.network.bandwidth/20)*50+60}，当前 ¥${Math.round(w.shops?.[53]?.cash||0)}</small></div>
 ${tr}${railCard}${rteCard}
 <h3>🧹 环卫清洁闭环</h3><div class="box">街面垃圾 ${w.sanitation.litter.length} · 清洁小车 ${w.sanitation.cartLoad} · 垃圾站库存 ${w.sanitation.stationStock} · 已回收 ${w.sanitation.recycled}</div>
 <h3>🔬 科研中心</h3><div class="box">研发中：<b>${esc(w.research.focus)}</b>（${w.research.progress[w.research.focus]||0}%）<meter value="${w.research.progress[w.research.focus]||0}" max="100"></meter><small>已解锁：${w.research.unlocked.join('、')||'暂无'}</small></div>
 <h3>🧱 建材库存与在建工地</h3><div class="stat">${mats}</div>${builds}
 <h3>☎ 部门热线与占线</h3><div class="box">${hls}</div>
 <h3>🏛 政府招标与产业链</h3><div class="box">${td}</div>
 ${stallPanel()}
 ${cy}
 ${w.districts?.length?'<h3>🏗 新区土地招标与开垦进度</h3><div class="box">'+w.districts.map(d=>`<div style="margin-bottom:6px"><b>${esc(d.name)}</b> · ${d.developed?'✅ 已竣工建成':d.bidding?'🚧 招标开发中 '+(d.progress||0)+'%':'⏳ 未开垦'}<meter value="${d.developed?100:(d.progress||0)}" max="100"></meter><small>${esc(d.desc||'')}</small></div>`).join('')+'</div>':''}
 ${w.institutions?.length?'<h3>🚒 公共安全、急救与司法编制（支持跨城入职）</h3><div class="box">'+w.institutions.map(inst=>{
  const staff=(inst.staffIds||[]).map(i=>w.people[i]).filter(Boolean)
  const activeInc=(w.incidents||[]).find(x=>x.instId===inst.id&&x.stage!=='resolved')
  const roster=staff.map(s=>`${esc(s.name)}${s.originCity&&s.originCity!=='拾光镇'?'('+esc(s.originCity)+')':''}`).join('、')||'待招录'
  return `<div style="margin-bottom:6px"><b>${esc(inst.name)}</b> <small>· ${esc(inst.zone||'全镇')} · ${activeInc?'🚨 出警中':'✅ 待命'}</small><br><small>在编${esc(inst.role||'人员')}（${staff.length}/${inst.quota||3}）：${roster}</small></div>`
 }).join('')+'</div>':''}
 ${w.wanted?.length?'<h3>🚨 全城悬赏通缉令</h3><div class="box">'+w.wanted.filter(x=>x.active).map(x=>`<div style="margin-bottom:5px"><b>${link('person',x.id,esc(x.name))}</b> <small>· ${esc(x.crime)} · 赏金 ¥${x.reward}</small></div>`).join('')+'</div>':''}
 <h3>🎮 城市活力与网络/兴趣</h3><div class="box"><small>网络状态：<b>${w.network?.outage?'⚠ 故障中断':'✅ 畅通'}</b> · 供电：<b>${w.grid?.outage?'⚠ 停电':'✅ 正常'}</b><br>🎮 爱打游戏：${w.people.filter(p=>!p.dead&&p.hobby==='电竞开黑').length} 人 · 🏃 爱运动：${w.people.filter(p=>!p.dead&&['健身运动','户外跑步'].includes(p.hobby)).length} 人 · 🎣 爱钓鱼：${w.people.filter(p=>!p.dead&&p.hobby==='钓鱼发呆').length} 人<br>正在开黑：${w.people.filter(p=>!p.dead&&String(p.action||'').includes('开黑')).map(p=>esc(p.name)).slice(0,6).join('、')||'暂无（晚间/周末活跃）'}</small></div>
 ${w.listings?.length?'<h3>🏠 售楼部二手房挂牌</h3><div class="box">'+w.listings.slice(0,5).map(l=>`<div style="margin-bottom:4px"><b>${esc(l.name)}</b> <small>· 业主 ${esc(l.ownerName)} · 挂牌价 ¥${l.price}</small></div>`).join('')+'</div>':''}
 ${w.policies?.length?'<h3>📜 政务大厅生效政策</h3><div class="box">'+w.policies.map(p=>`<div style="margin-bottom:5px"><b>《${esc(p.title)}》</b><br><small>${esc(p.desc)} · 颁布于 ${stamp(p.since)}</small></div>`).join('')+'</div>':''}
 <h3>🏛 民生反哺、法拍空铺与社会生态</h3><div class="box"><small>财政民生补贴累计：<b>¥${w.lifeStats?.subsidiesPaid||0}</b> · 法拍盘活空铺：<b>${w.lifeStats?.auctionsRevived||0}</b> 处 · 当前待拍空铺：${(w.plots||[]).filter(l=>l.closed&&l.open&&l.kind>=3).length} 处<br>⚖ 法院失信人数：<b>${(w.blacklist||[]).length}</b> 人 · 在途民间借条：${(w.debts||[]).length} 笔 · 警局待办案件：${(w.cases||[]).length} 起<br>🩺 意外/工伤：${(w.lifeStats?.accidents||0)+(w.lifeStats?.workInjuries||0)} 起 · 🏅 见义勇为：${w.lifeStats?.heroicActs||0} 起 · 📜 遗产继承：${w.lifeStats?.inheritances||0} 起 · 💔 离婚分产：${w.lifeStats?.divorces||0} 起</small></div>
 <p><small>已由本地闭环拦截零 Token 事件：<b>${w.tokenSaved||0}</b> 次</small></p>`
}
const openPostComments=new Set()
function videoPanel(){
 const vids=(w.videos||[]).slice()
 const vp=w.videoPlatform||{}
 const filtered=filter==='推广'?vids.filter(v=>(v.boostBudget||0)>0||v.intent==='sponsored'):vids
 const sorted=filter==='热门'?filtered.sort((a,b)=>(b.hotScore||0)-(a.hotScore||0)):filter==='最新'?filtered.sort((a,b)=>(b.t||0)-(a.t||0)):filtered.sort((a,b)=>(b.recScore||0)-(a.recScore||0))
 const hotCount=vids.filter(v=>v.isHot).length
 const trendHtml=(vp.trendingTopics||[]).length?`<div style="margin-top:4px"><small>🔥 <b>今日流量密码：</b>${vp.trendingTopics.filter(x=>!x.saturated).slice(0,4).map(x=>`<span class="tag 日常">#${esc(x.tag)}</span>`).join(' ')||'自然均衡'}</small></div>`:''
 const satHtml=(vp.saturatedTags||[]).length?`<div style="margin-top:4px"><small style="color:#b2493b">⚠️ <b>同质化限流赛道：</b>${vp.saturatedTags.map(t=>'#'+esc(t)).join('、')}</small></div>`:''
 const head=`<div class="box"><b>📱 拾光社区</b><br><small>帖子 ${vids.length} 条 · 🔥 爆款 ${hotCount} 条 · 政府投流收入 <b>¥${vp.adRevenue||0}</b> · 商单税 ¥${vp.taxRevenue||0} · 创作激励 ¥${vp.incentivePaid||0}${vp.finesCollected?' · 监管罚款 ¥'+vp.finesCollected:''}</small>${trendHtml}${satHtml}</div><div class="row" style="margin:8px 0">${[['推荐','AI 推荐'],['热门','🔥 全城热门'],['最新','🕒 最新发布'],['推广','📣 投流/商单']].map(([k,lb])=>btn(lb,'filter',k,(filter===k||(filter==='全部'&&k==='推荐'))?'active':'')).join('')}</div>`
 const cards=sorted.slice(0,24).map(v=>{
  const totalCmts=(v.comments||[]).length
  const showMax=v.isHot||v.intent==='mystery'?10:7
  const cmts=(v.comments||[]).slice(-showMax).map(c=>{
   const cUser=c.id!=null?link('person',c.id,esc(c.name)):`<b>${esc(c.name)}</b>`
   const rep=c.reply?`<div style="margin-top:2px;padding-left:10px;color:#2c5e4f"><small>↳ <b>${esc(c.reply.name)}（作者回复）</b>：${esc(c.reply.text)}</small></div>`:''
   return `<div style="margin-top:4px;padding-left:6px;border-left:2px solid #d9cfb8"><small>${cUser}${c.job?'('+esc(c.job)+')':''}：${esc(c.text)}</small>${rep}</div>`
  }).join('')
  const moreCmtNote=totalCmts>showMax?`<div style="margin-top:4px"><small style="color:#8a7f6b">💬 共 ${totalCmts} 条评论，显示最新 ${showMax} 条</small></div>`:''
  const outs=(v.outcomes||[]).slice(0,2).map(o=>`<div style="margin-top:4px;padding:3px 6px;border-radius:6px;background:#f4ebd4"><small>${esc(o)}</small></div>`).join('')
  const sharesLine=v.sharedTo?.length?`<div style="margin-top:3px"><small style="color:#6d6452">↗ 最近转发：${v.sharedTo.slice(0,3).map(esc).join('、')}</small></div>`:''
  const boostLine=v.boostBudget?`<div style="margin-top:3px"><small style="color:#2d6a87">📣 <b>政府平台投流 ¥${v.boostBudget}</b>（定向：${esc(v.boostTargetLabel||'全城')} · 剩余加权 ${v.boostLeft||0}${v.directRevenue?` · 已转化 ¥${v.directRevenue}`:''}）</small></div>`:''
  const throttleTag=v.throttled?` <span class="tag 生死">⚠ 同质化限流</span>`:''
  const expTag=v.exposureTone==='positive'?` <span class="tag 约定">📢 正向曝光${v.exposureLevel?' Lv.'+v.exposureLevel:''}</span>`:v.exposureTone==='negative'?` <span class="tag 生死">⚡ 负向曝光${v.exposureLevel?' Lv.'+v.exposureLevel:''}</span>`:''
  const sponsorLine=v.sponsorName?`<div><small>商业合作 · ${esc(v.sponsorName)} · 创作者报酬 ¥${v.sponsorFee}</small></div>`:''
  const metaExtra=(v.promoTag?`<div style="margin-top:3px"><small style="color:#b84a39">🏷 活动：<b>${esc(v.promoTag)}</b></small></div>`:'')+sponsorLine+(v.inspiredBy?`<div style="margin-top:2px"><small style="color:#2d6a87">💡 借鉴优化自：${esc(v.inspiredBy)}</small></div>`:'')+boostLine
  const authorBtn=v.authorId!=null?link('person',v.authorId,esc(v.authorName)):`<b>${esc(v.authorName)}</b>`
  return `<div class="box" style="margin-bottom:8px"><div class="line"><span class="tag ${v.isHot?'神谕':'日常'}">${v.isHot?'🔥 爆款':'#'+esc(v.tag)}</span>${throttleTag}${expTag} <small>AI 原创 · ${esc(v.intentLabel||'生活记录')} · ${stamp(v.t)}</small></div><div style="margin:4px 0"><b>${esc(v.title)}</b></div><p style="margin:3px 0;font-size:13px">${esc(v.caption)}</p>${metaExtra}<small>作者：${authorBtn}${v.authorPersona?' · '+esc(v.authorPersona):''}（${v.authorFollowers||0}粉）${v.authorJob?' · '+esc(v.authorJob):''}<br>${v.views} 阅读 · ❤ ${v.likes} · ⭐ ${v.favorites||0} · ↗ ${v.shares}</small> <button class="post-comments" type="button" data-act="postcomments" data-v="${esc(v.id)}" aria-expanded="${openPostComments.has(v.id)}" aria-label="评论 ${totalCmts} 条">💬 ${totalCmts}</button>${outs}${sharesLine}${openPostComments.has(v.id)?(moreCmtNote+cmts||'<p><small>暂无评论</small></p>'):''}</div>`
 }).join('')
 if(!cards){
  const status=vids.length?'暂无投流或商单帖子。'
   :w.speed===0?'小镇已暂停，继续播放后会安排发帖。'
   :w.speed>5?'当前速率超过 5×，切回 1×、2× 或 5× 可恢复 AI 发帖。'
   :w.network?.outage?'小镇网络中断，恢复后会继续安排发帖。'
   :!w.ai?.enabled?'DeepSeek 未连接，AI 发帖不可用。'
   :w.ai.error|| (w.ai.paused?'AI 请求已暂停。'
   :w.ai.postsPending?'AI 正在生成首批帖子…'
   :w.ai.postsWaiting?'发帖请求正在等空闲的 AI 名额…'
   :'等待居民发布第一条 AI 帖子。')
  return head+'<div class="box"><small>'+esc(status)+'</small></div>'
 }
 return head+cards
}
function vehiclePanel(){
 const key=String(id||'')
 let v=null,kind='私家轿车',badge='🚗'
 if(key.startsWith('driver')){const p=w.people[Number(key.slice(6))];if(p)v={driverId:p.id,dest:p.parkedAt??p.dest,origin:p.at,state:p.journey?.phase==='drive'?'行驶中':'已停靠',purpose:p.action}}
 else if(key==='police'){v=w.car;kind='拾光巡逻警车';badge='🚓'}
 else if(key==='amb1'){v=w.rescue;kind='120 一号救护车';badge='🚑'}
 else if(key==='amb2'){v=w.rescue2;kind='120 二号救护车';badge='🚑'}
 else if(key.startsWith('car')){const idx=Number(key.slice(3));v=w.cars?.[idx];kind=v?.kindLabel||(idx<2?'厢式货车':'私家轿车');badge=idx<2?'🚚':'🚗'}
 if(!v)return empty
 const drv=v.driverId!=null?w.people[v.driverId]:w.people.find(p=>!p.dead&&p.name===v.driver)
 const orig=v.origin!=null&&B[v.origin]?B[v.origin]:null
 const dst=v.dest!=null&&B[v.dest]?B[v.dest]:null
 const status=v.state||(v.stop>w.t?'事故处置停车':v.parkUntil>w.t?'抵达停靠办事中':v.wait?(v.waitReason||'礼让停车中'):v.path?.length?'道路正常行驶中':'原地待命')
 const pax=Array.isArray(v.passengers)?v.passengers:[]
 const patient=v.state==='送医中'&&v.job?.id!=null?w.people[v.job.id]:null
 return `<h3>${badge} ${esc(v.plate||key.toUpperCase())} · ${esc(kind)}</h3>
 <div class="box">
  <div><b>当前状态：</b><span class="tag 日常">${esc(status)}</span></div>
  <div style="margin-top:4px"><small><b>出行事由：</b>${esc(v.purpose||(key==='police'?'治安巡逻与警情处置':key.startsWith('amb')?'120 紧急医疗救援':'城市通行'))}</small></div>
  <div style="margin-top:4px"><small><b>路线：</b>${orig?link('room',orig.id,orig.name):'城区主干道'} → ${v.state==='赶往现场'||key==='police'&&v.dest==null&&v.purpose?'事发路段':dst?link('room',dst.id,dst.name):v.state==='待命'?'待命':'巡航中'}</small></div>
 </div>
 <h3>🧑‍✈️ 驾驶人</h3>
 ${drv?row(drv,(v.state==='现场调查'?'现场处置 · ':v.state==='返回警局取车'?'取车中 · ':v.state==='已停靠'?'已下车 · ':'当前正在驾驶 ')+esc(v.plate||kind)):`<div class="box"><small>${esc(v.driver||'值班驾驶员')}</small></div>`}
 <h3>👥 车上乘客</h3>
 ${patient?row(patient,'🚑 急救转运患者 · '+esc(patient.ill||'紧急救治')):pax.length?pax.map(x=>{const pp=w.people[x.id];return pp?row(pp,'乘车原因：'+esc(x.reason||'同行')):`<div class="box"><small>${esc(x.name)} · ${esc(x.reason||'')}</small></div>`}).join(''):'<div class="box"><small>车上暂无其他乘客（仅驾驶人独自出行）。</small></div>'}`
}
function instPanel(){
 const inst=(w.institutions||[]).find(x=>x.id===String(id))
 if(!inst)return empty
 const staff=(inst.staffIds||[]).map(i=>w.people[i]).filter(Boolean)
 const activeInc=(w.incidents||[]).find(x=>x.instId===inst.id&&x.stage!=='resolved')
 if(inst.kind==='prison'){
  const inmates=(w.people||[]).filter(p=>!p.dead&&p.prison?.until>w.t)
  const inmHtml=inmates.length?inmates.map(p=>{
   const leftMin=Math.max(1,p.prison.until-w.t)
   const totalMin=Math.max(60,(p.prison.until-(p.prison.since||w.t))||1440)
   const servedPct=Math.max(0,Math.min(100,Math.round(((totalMin-leftMin)/totalMin)*100)))
   const leftTxt=leftMin>=1440?Math.ceil(leftMin/1440)+' 天':Math.ceil(leftMin/60)+' 小时'
   const refPct=Math.max(0,Math.min(100,Math.round(p.prison.reform||0)))
   return `<button class="resident" data-page="person" data-id="${p.id}">${face(p)}<div style="flex:1"><b>${esc(p.name)}</b> <span class="rel-badge" style="background:#5a6570">${esc(p.prison.crime)}</span><small>剩余刑期 ${leftTxt}</small><div class="rel-mini"><span>改造 ${refPct}%<div class="ui-track"><div class="ui-fill" style="width:${refPct}%;background:#3c9460"></div></div></span><span>服刑进度 ${servedPct}%<div class="ui-track"><div class="ui-fill" style="width:${servedPct}%;background:#5b78b8"></div></div></span></div></div>›</button>`
  }).join(''):'<p class="muted">当前暂无在押服刑人员</p>'
  return `<div class="box"><b>${esc(inst.name)}</b> <small>· 在押 <b>${inmates.length}</b> 人</small><br><small>${esc(inst.desc||'')}</small></div>
  <h3>🔒 在押服刑人员与刑期</h3>${inmHtml}
  <h3>在编狱警（${staff.length}/${inst.quota||3}）</h3>${staff.map(p=>row(p,`${p.job} · ${p.action}`)).join('')||empty}
  <h3>✨ 上帝调度</h3><div class="row">${btn('👥 扩招狱警','instgod',`${inst.id}|recruit`)}</div>`
 }
 return `<div class="box"><b>${esc(inst.name)}</b> <small>· ${esc(inst.zone||'全镇')} · ${activeInc?'🚨 正在出勤':'✅ 在岗待命'}</small><br><small>${esc(inst.desc||'')}</small></div>
 <h3>在编${esc(inst.role||'人员')}（${staff.length}/${inst.quota||3}）</h3>${staff.map(p=>row(p,`${p.job}${p.originCity&&p.originCity!=='拾光镇'?' · 来自'+p.originCity:''} · ${p.action}`)).join('')||empty}
 <h3>✨ 上帝调度</h3><div class="row">${btn('🚨 立即演练/出勤','instgod',`${inst.id}|dispatch`)}${btn('👥 扩招/补齐编制','instgod',`${inst.id}|recruit`)}</div>`
}
function districtPanel(){
 const ds=(w.districts||[]).find(x=>x.id===String(id))
 if(!ds)return empty
 const realPlots=(ds.plotIds||[]).map(pid=>B[pid]).filter(Boolean)
 const plotsHtml=realPlots.length?`<h3>新区项目（${realPlots.length}处）</h3>`+realPlots.map(b=>link('room',b.id,esc(b.name)+(w.plots[b.id-baseCount]?.open?' · 已交付':' · 施工中'))).join(''):''
 return `<div class="box"><b>${esc(ds.name)}</b> · ${ds.developed?'✅ 已竣工建成':ds.bidding?'🚧 招标开发中 '+(ds.progress||0)+'%':'⏳ 未开垦'}<meter value="${ds.developed?100:(ds.progress||0)}" max="100"></meter><small>${esc(ds.desc||'')}</small></div>
 ${plotsHtml}
 ${ds.developed||realPlots.length?'':`<div class="row">${btn('启动新区招标','instgod',`ds:${ds.id}|bid`)}</div>`}`
}
function cityRoomPanel(){
 const [cid,bidStr]=String(id||'').split('|'),bid=Number(bidStr)
 const c=w.cities?.find(x=>x.id===cid),cm=getCityMap(cid)
 const b=[...(cm?.buildings||[]),...(c?.extraBuildings||[])].find(x=>x.id===bid)
 if(!b)return empty
 const mapRealId=cp=>cp.originId!=null&&w.people[cp.originId]?cp.originId:(Math.abs(String(cp.id).split('').reduce((a,ch)=>a*31+ch.charCodeAt(0),7))%Math.max(1,w.people.length))
 const nearby=[...(c?.visitors||[]),...(c?.citizens||[])].filter(p=>Math.hypot(p.x-b.x,p.y-b.y)<260||p.targetId===bid).slice(0,8)
 const realPeople=nearby.map(p=>w.people[mapRealId(p)]).filter(Boolean)
 const relEvents=(w.events||[]).filter(e=>String(e.msg||'').includes(b.name)||realPeople.some(rp=>e.a===rp.id||e.b===rp.id)).slice(0,12)
 return `<h3>${esc(b.name)} · ${realPeople.length} 人</h3>
 <canvas id="city-room" width="280" height="186" style="width:100%;border-radius:10px;border:1px solid #d9cfb8;display:block;margin-bottom:8px"></canvas>
 ${b.owner?`<div class="box"><small>经营者：<b>${esc(b.owner)}</b> · 拾光城统一市政管理</small></div>`:''}
 ${realPeople.length?'<h3>当前在场</h3>'+realPeople.map(p=>row(p)).join(''):''}
 <h3>这里发生过</h3>${relEvents.length?list(relEvents):empty}`
}
function drawCityRoom(){
 const cv=$('city-room');if(!cv)return
 const [cid,bidStr]=String(id||'').split('|'),bid=Number(bidStr)
 const c=w.cities?.find(x=>x.id===cid),cm=getCityMap(cid)
 const b=[...(cm?.buildings||[]),...(c?.extraBuildings||[])].find(x=>x.id===bid)
 if(!c||!b)return
 const ctx=cv.getContext('2d')
 drawBlueprint2D(ctx,generateBlueprint(b),280,186)
 const inside=[...(c.visitors||[]),...(c.citizens||[])].filter(p=>Math.hypot(p.x-b.x,p.y-b.y)<220||p.targetId===bid).slice(0,10)
 inside.forEach((p,i)=>{
  const x=28+(i%5)*54,y=86+Math.floor(i/5)*52
  const fakeLook={top:p.isVisitor?'#e05a4f':(p.top||'#4f7ea3'),pants:'#343d46',shoes:'#262626',hair:'#2c2420',skin:'#f0c9a8',style:1,accessory:0,shape:2}
  sprite(ctx,fakeLook,x,y)
  ctx.fillStyle='#2a241d';ctx.textAlign='center';ctx.font='bold 10px system-ui';ctx.fillText(p.name,x,y+12)
 })
 cv.onclick=e=>{
  const idx=Math.round((e.offsetX*280/cv.clientWidth-28)/54)+5*Math.round((e.offsetY*186/cv.clientHeight-74)/52)
  if(inside[idx])open('cityperson',`${cid}|${inside[idx].id}`)
 }
}
function cityPersonPanel(){
 const [cid,pid]=String(id||'').split('|')
 const c=w.cities?.find(x=>x.id===cid)
 const p=[...(c?.visitors||[]),...(c?.citizens||[])].find(x=>x.id===pid)
 if(!c||!p)return empty
 return `<div class="box" style="display:flex;gap:10px;align-items:center"><canvas id="city-face" width="52" height="52" style="flex:0 0 52px;border-radius:10px;background:#f4eedf"></canvas><div><b>${esc(p.name)}</b> <small>· ${p.age||26}岁 · ${esc(p.sex||'男')} · ${esc(p.job||'居民')}</small><br><small>所在城市：${esc(c.name)} · 籍贯：${esc(p.origin||(p.isVisitor?'拾光镇访客':'本地'))}<br>存款：<b>¥${p.cash??200}</b> · 房产：${p.houses||0} 套${p.partnerName?' · 恋人：'+esc(p.partnerName):''}</small></div></div>
 <div class="box"><small><b>当前行动：</b>${esc(p.action||'在城里散步')}${p.purpose?'（'+esc(p.purpose)+'）':''}${p.bubble?'<br><b>最近说话：</b>“'+esc(p.bubble)+'”':''}</small></div>
 <h3>状态概览</h3><div class="box"><small>健康 ${Math.round(p.health??90)}%</small><meter value="${Math.round(p.health??90)}" max="100"></meter><small>心情 ${Math.round(p.mood??78)}%</small><meter value="${Math.round(p.mood??78)}" max="100"></meter><small>精力 ${Math.round(p.energy??82)}%</small><meter value="${Math.round(p.energy??82)}" max="100"></meter><small>饱腹 ${Math.round(p.food??76)}%</small><meter value="${Math.round(p.food??76)}" max="100"></meter></div>
 <h3>✨ 上帝直接控制</h3><div class="row">${btn('💰 赐钱 +¥100','citygod',`${cid}|cash|${pid}`)}${btn('💚 治愈满状态','citygod',`${cid}|heal|${pid}`)}${btn('💕 安排偶遇约会','citygod',`${cid}|date|${pid}`)}${btn('🏪 资助创业开店','citygod',`${cid}|venture|${pid}`)}${btn('🚄 调往核心城区','citygod',`${cid}|visit_main|${pid}`)}</div>`
}
const forbesState={ranks:new Map(),nets:new Map(),rankDelta:new Map(),netDelta:new Map(),justChanged:new Map(),ticker:[],inited:false,lastSig:''}
function calcWealthList(){
 const alive=(w.people||[]).filter(p=>!p.dead)
 const houseMap=new Map(),shopMap=new Map()
 for(const [hid,oid] of Object.entries(w.owners||{})){
  if(oid==null)continue
  const b=B[+hid],val=b?.kind===2?520:b?.kind===1?400:260
  const cur=houseMap.get(oid)||{cnt:0,val:0}
  cur.cnt++;cur.val+=val;houseMap.set(oid,cur)
 }
 const plotIds=new Set()
 for(const l of (w.plots||[])){
  if(l.kind<3||l.closed)continue
  plotIds.add(l.id)
  const cur=shopMap.get(l.owner)||{cnt:0,val:0}
  cur.cnt++;cur.val+=320+Math.max(0,Math.round(w.shops?.[l.id]?.cash||0))
  shopMap.set(l.owner,cur)
 }
 for(let sid=0;sid<baseCount;sid++){
  const s=w.shops?.[sid]
  if(!s||s.boss==null||plotIds.has(sid)||[53,54,8,9,1,2,50,51,52].includes(sid))continue
  const cur=shopMap.get(s.boss)||{cnt:0,val:0}
  cur.cnt++;cur.val+=300+Math.max(0,Math.round(s.cash||0))
  shopMap.set(s.boss,cur)
 }
 const list=alive.map(p=>{
  const cash=Math.max(0,Math.round(p.cash||0))
  const hm=houseMap.get(p.id)||{cnt:0,val:0}
  const sm=shopMap.get(p.id)||{cnt:0,val:0}
  const loan=typeof p.loan==='object'&&p.loan?(p.loan.balance||0):(Number(p.loan)||0)
  const net=Math.round(cash+hm.val+sm.val-loan)
  return {p,cash,houses:hm.cnt,houseVal:hm.val,shops:sm.cnt,shopVal:sm.val,loan,net}
 }).sort((a,b)=>b.net-a.net||b.cash-a.cash||a.p.id-b.p.id)
 const now=performance.now()
 forbesState.justChanged.clear()
 list.forEach((item,idx)=>{
  const rank=idx+1,pid=item.p.id
  if(forbesState.inited){
   const oldRank=forbesState.ranks.get(pid)
   const oldNet=forbesState.nets.get(pid)
   if(oldRank==null){
    forbesState.rankDelta.set(pid,{diff:999,ts:now})
    forbesState.justChanged.set(pid,'up')
    forbesState.ticker.unshift({ts:now,kind:'up',msg:`🆕 新居民 ${item.p.name} 登上第 ${rank} 名（资产 ¥${item.net}）`})
   }else if(oldRank!==rank){
    const rDiff=oldRank-rank // >0 上升，<0 下降
    forbesState.rankDelta.set(pid,{diff:rDiff,ts:now})
    forbesState.justChanged.set(pid,rDiff>0?'up':'down')
    if(rank<=25||oldRank<=25){
     const nDiff=oldNet!=null?item.net-oldNet:0
     const nTxt=nDiff?`（${nDiff>0?'+':''}¥${nDiff}）`:''
     forbesState.ticker.unshift({ts:now,kind:rDiff>0?'up':'down',msg:`${rDiff>0?'📈':'📉'} ${item.p.name} ${rDiff>0?`跃升至第 ${rank} 名 ▲+${rDiff}`:`滑落至第 ${rank} 名 ▼${rDiff}`}${nTxt}`})
    }
   }
   if(oldNet!=null&&oldNet!==item.net){
    const d=item.net-oldNet
    forbesState.netDelta.set(pid,{diff:d,ts:now})
    forbesState.justChanged.set(pid,d>0?'up':'down')
    if(Math.abs(d)>=35&&rank<=30){
     forbesState.ticker.unshift({ts:now,kind:d>0?'up':'down',msg:`${d>0?'💰':'💸'} ${item.p.name} 实时资产 ${d>0?'+':'-'}¥${Math.abs(d)}（现 ¥${item.net}）`})
    }
   }
  }
  forbesState.ranks.set(pid,rank)
  forbesState.nets.set(pid,item.net)
 })
 forbesState.inited=true
 if(forbesState.ticker.length>8)forbesState.ticker.length=8
 return list
}
function forbesPanel(){
 const all=calcWealthList()
 const now=performance.now()
 const totalWealth=all.reduce((s,x)=>s+Math.max(0,x.net),0)
 const top1=all[0]
 const filtered=filter==='飙升'?all.filter(x=>{const nd=forbesState.netDelta.get(x.p.id);const rd=forbesState.rankDelta.get(x.p.id);return (nd&&now-nd.ts<20000)||(rd&&now-rd.ts<20000)}).sort((a,b)=>(forbesState.netDelta.get(b.p.id)?.diff||0)-(forbesState.netDelta.get(a.p.id)?.diff||0)):filter==='大亨'?all.filter(x=>x.shops>0):all
 const showList=(filtered.length?filtered:all).slice(0,40)
 const sig=filter+'|'+showList.map(x=>x.p.id+':'+x.net+':'+x.cash).join(',')
 if(forbesState.lastSig===sig&&$('content').querySelector('.fb-list'))return null
 forbesState.lastSig=sig
 const tickerHtml=forbesState.ticker.slice(0,4).map(t=>`<div class="fb-tick ${t.kind}"><small>${esc(t.msg)}</small></div>`).join('')||'<div class="fb-tick"><small>实时监测全城财富变动中，排名与资产变化将自动播放动效…</small></div>'
 const head=`<div class="box"><b>🏆 拾光城福布斯实时富豪榜</b><br><small>统计范围：全城 <b>${all.length}</b> 位在世居民（含新迁入居民）<br>全城私人总净资产：<b>¥${totalWealth.toLocaleString()}</b>${top1?` · 首富：<b>${esc(top1.p.name)}</b>（¥${top1.net.toLocaleString()}）`:''}<br>估值公式：现金 + 房产估值 + 在营店铺与账面 − 银行贷款</small></div>
 <div class="fb-ticker">${tickerHtml}</div>
 <div class="row" style="margin:8px 0">${[['总榜','🏆 全城总榜'],['飙升','⚡ 实时异动'],['大亨','🏢 实业大亨']].map(([k,lb])=>btn(lb,'filter',k,(filter===k||(filter==='全部'&&k==='总榜'))?'active':'')).join('')}</div>`
 const rows=showList.map(item=>{
  const rank=forbesState.ranks.get(item.p.id)||1
  const rd=forbesState.rankDelta.get(item.p.id)
  const nd=forbesState.netDelta.get(item.p.id)
  const flash=forbesState.justChanged.get(item.p.id) // 仅本轮真正发生数值/排名变动的那一项才闪动 1 次！
  const rActive=rd&&now-rd.ts<7500?rd.diff:0
  const nActive=nd&&now-nd.ts<7500?nd.diff:0
  const medal=rank===1?'🥇':rank===2?'🥈':rank===3?'🥉':`#${rank}`
  const cls=`fb-card${rank<=3?' top'+rank:''}${flash==='up'?' fb-up':flash==='down'?' fb-down':''}`
  const rBadge=rActive===999?'<span class="fb-badge new">NEW</span>':rActive>0?`<span class="fb-badge up">▲ +${rActive}</span>`:rActive<0?`<span class="fb-badge down">▼ ${rActive}</span>`:''
  const nBadge=nActive>0?`<span class="fb-delta up${flash?' fb-pop':''}">+¥${nActive}</span>`:nActive<0?`<span class="fb-delta down${flash?' fb-pop':''}">-¥${Math.abs(nActive)}</span>`:''
  const parts=[`现金 ¥${item.cash}`,item.houses?`${item.houses}房(¥${item.houseVal})`:'',item.shops?`${item.shops}店(¥${item.shopVal})`:'',item.loan?`贷 -¥${item.loan}`:''].filter(Boolean).join(' · ')
  return `<button class="${cls}" data-page="person" data-id="${item.p.id}" data-forbes-id="${item.p.id}"><span class="fb-rank">${medal}</span>${face(item.p,38)}<div class="fb-info"><div class="fb-row"><b>${esc(item.p.name)}</b> <small>${esc(item.p.job)}</small>${rBadge}</div><small class="fb-sub">${parts}</small></div><div class="fb-net"><b>¥${item.net.toLocaleString()}</b>${nBadge}</div></button>`
 }).join('')
 return head+`<div class="fb-list">${rows||empty}</div>`
}
function voiceStatus(vc){
 return vc?vc.status+' · 请求 '+vc.requests+' 次 · 完成 '+(vc.completed??0)+' 次 · 缓存 '+vc.hits+' 次':
  '当前服务尚未加载语音功能，请重启拾光城服务后刷新页面。'
}
function settingsPanel(){
 let a=w.ai
 const bs=bgm.getState()
 const vc=w.voiceConfig
 return `<h3>居民对话语音</h3>
 <div class="box">
 <p id="voice-status" role="status">${esc(voiceStatus(vc))}</p>
 <label for="voice-key">火山语音 API Key</label>
 <div class="row"><input id="voice-key" type="password" autocomplete="off" spellcheck="false" maxlength="200" placeholder="${vc?.configured?'输入新密钥以更换':'输入火山 API Key'}">${btn('验证并保存','voice-save')}${vc?.configured?btn('清除密钥','voice-clear'):''}</div>
 <label for="voice-volume">对话音量 <output id="voice-volume-value">${Math.round(speechAudio.getVolume()*100)}%</output></label>
 <input id="voice-volume" type="range" min="0" max="100" value="${Math.round(speechAudio.getVolume()*100)}">
 <small>点击地图后启用声音。靠近两位交谈居民，或在电影模式拍摄交谈时，可以听到对话。通用音色优先使用可用的豆包 3.0。</small>
 <div class="box"><small>固定使用图片中的 Seed TTS 3.0 音色池，AI 会按居民性别、年龄、性格和声音记忆自动选择并保持一致。</small><br><small>春日部姐姐 · 小何 · 开朗弟弟 · Tim · Stokie · Lisa · Grace · Dacey · Mpho · Naomi · 豫州小妮（河南话） · 安逸川妹（四川话）</small></div></div>
 <h3>🎵 主题背景音乐（昼夜自适应）</h3>
 <div class="box"><div class="row" style="align-items:center;margin-bottom:6px">${btn(bs.enabled?'🔊 音乐已开启（点击关闭）':'🔇 音乐已关闭（点击开启）','bgm_toggle','',bs.enabled?'active':'')}</div>
 <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#4a5d4e"><span>音量 ${Math.round(bs.volume*100)}%</span><input type="range" id="bgm-vol" min="0" max="100" value="${Math.round(bs.volume*100)}" style="flex:1;accent-color:#326147"></label>
 <small style="display:block;margin-top:4px;color:#6c6658">晴天八音盒 · 黄昏暖吉他 · 夜晚摇篮曲 · 雨天轻雨声（首次点击页面自动淡入）</small></div>
 <h3>🗑 彻底清零重开拾光城</h3>
 <div class="box"><p style="margin:0 0 8px"><small>完全清空整个世界：<b>全部现金资产归 ¥0、清空所有新建建筑与道路、清空所有记忆/关系/短视频/历史/案底</b>，回到第 1 天 08:30 全员白手起家重新开始（保留 DeepSeek 与火山语音 API Key）。</small></p><div class="row">${btn('🗑 全部清零并从零开始','hard_reset','1','warn')}</div></div>
 <h3>💬 AI 分线程额度</h3>
 <div class="box"><small>对话 ${a.dialogueInFlight||0}/${a.dialogueConcurrency||2} · 神谕 ${a.oracleInFlight||0}/${a.oracleConcurrency||2} · 短视频 ${a.postInFlight||0}/${a.postConcurrency||2} · 状态思考 ${a.needsInFlight||0}/${a.needsConcurrency||2} · 其他自治 ${a.backgroundInFlight||0}/${a.backgroundConcurrency||2}</small></div>
 ${[['dialogue_concurrency','对话','dialogueConcurrency'],['oracle_concurrency','神谕','oracleConcurrency'],['post_concurrency','短视频','postConcurrency'],['needs_concurrency','状态思考','needsConcurrency'],['background_concurrency','其他自治','backgroundConcurrency']].map(([op,label,key])=>`<div class="row" style="margin:4px 0"><b style="width:72px">${label}</b>${[1,2,3,5].map(v=>btn(v+' 线程',op,v,(a[key]||2)===v?'active':'')).join('')}</div>`).join('')}
 <p><small>✅ 已取消本地每日预算上限；如遇 DeepSeek HTTP 402 余额不足将每 10 秒自动重试，充值后自动恢复。</small></p>
 ${a.enabled?'<div style="margin-top:8px"><a class="keySettings" href="/setup">更换 DeepSeek API Key</a></div>':''}`
}
let lastBannerId=0,bannerQueue=[],bannerBusy=false
function playNextBanner(){
 if(bannerBusy||!bannerQueue.length)return
 const el=$('city-banner');if(!el)return
 bannerBusy=true
 const item=bannerQueue.shift()
 el.className=item.theme||'gov'
 el.querySelector('.cb-title').textContent=item.title||''
 el.querySelector('.cb-detail').textContent=item.detail||''
 el.hidden=false
 requestAnimationFrame(()=>el.classList.add('show'))
 setTimeout(()=>{
  el.classList.remove('show')
  setTimeout(()=>{el.hidden=true;bannerBusy=false;playNextBanner()},420)
 },4500)
}
function checkBanners(world){
 const list=world?.banners||[]
 if(!list.length)return
 if(!lastBannerId){lastBannerId=list[list.length-1].id;return}
 for(const b of list){
  if(b.id>lastBannerId){lastBannerId=b.id;bannerQueue.push(b)}
 }
 if(bannerQueue.length>4)bannerQueue=bannerQueue.slice(-4)
 playNextBanner()
}
function stopPanel(){
 let foundRt=null,foundSt=null
 for(const rt of w.routes||[])for(const st of rt.stops||[])if(st.id===id){foundRt=rt;foundSt=st;break}
 if(!foundSt)return '<div class="box">未找到该交通枢纽。</div>'
 const isAir=foundRt.kind==='air',isHsr=foundRt.kind==='hsr'
 const iconTxt=isAir?'✈️':isHsr?'🚄':'🚇'
 const tObj=isAir?w.transit?.flight:isHsr?w.transit?.hsr:w.transit?.metro
 const tt=(foundRt.timetable||[]).filter(t=>(!t.stopId||t.stopId===id)&&(t.t==null||t.t>w.t)).slice(0,8).map(t=>`<span class="badge">${esc(t.code)} ${esc(t.dep)}${t.destination?' 开往 '+esc(t.destination):''}${t.arr?'，到达 '+esc(t.arr):''}</span>`).join(' ')
 const paxNames=foundSt.passengers||[]
 const paxBtns=paxNames.map(nm=>{
  const p=w.people.find(x=>x.name===nm)
  return p?row(p):`<div class="box">${esc(nm)}</div>`
 }).join('')
 const econ=w.economy||{}
 return `<div class="box"><h3>${iconTxt} ${esc(foundSt.name)}</h3>
  <p>线路：<b>${esc(foundRt.name||foundRt.kind)}</b> · 本线累计乘坐 ${foundRt.boarded||0} 人次 · 类型：${isAir?'民航国际机场':isHsr?'高速铁路站':'城市地铁站'}</p>
  <p>实时运行：<b>${esc(tObj?.code||'—')}</b> · 状态：<b>${esc(tObj?.status||'正常运营')}</b></p>
  <p>当前候乘人数：<b>${foundSt.waiting||0}</b> 人</p>
  ${tt?`<p>班次时刻表：${tt}</p>`:''}
  <p><small>累计带动外贸创汇 ¥${econ.exportTotal||0} · 入境文旅消费 ¥${econ.tourismTotal||0}</small></p>
 </div>
 <h3>当前候乘/在站旅客（${paxNames.length}）</h3>
 ${paxBtns||'<div class="box"><small>当前暂无居民候乘，航班/列车按时刻表自动停靠接驳外地客流。</small></div>'}`
}
function render(){
 if(!w)return
 let a=w.ai
 let html=page==='live'?list(filter==='全部'?w.events:(records.length?records:w.events.filter(e=>e.kind===filter||filter==='对话'&&e.kind==='AI对话'))):page==='videos'?videoPanel():page==='forbes'?forbesPanel():page==='settings'?settingsPanel():page==='city'?cityPanel():page==='inst'?instPanel():page==='vehicle'?vehiclePanel():page==='stop'?stopPanel():page==='district'?districtPanel():page==='cityroom'?cityRoomPanel():page==='people'?w.people.filter(p=>(p.name+p.job+p.trait).includes(query)).map(p=>row(p)).join(''):page==='homes'?B.filter(b=>b.name.includes(query)).sort((a,b)=>(b.id>=baseCount?b.id:0)-(a.id>=baseCount?a.id:0)).map(b=>`<button class="resident" data-page="room" data-id="${b.id}">${icon('homes')}<div>${b.name}</div>›</button>`).join(''):page==='past'?archive():page==='person'?person(w.people[id]):page==='room'?room():page==='god'?god():page==='observe'?observationPanel():
 `<div class="box">DeepSeek Flash · ${a.enabled?'已配置':'未配置'}<br>${a.busy?'正在请求…':a.error||(w.speed>5?'高于 5 倍速，已暂停模型调用。':!a.enabled?'正在使用本地模拟。':'按事件调用')}</div>
 ${a.enabled?'<a class="keySettings" href="/setup">更换 DeepSeek API Key</a>':''}
 <h3>AI 分线程状态</h3><div class="box">对话 ${a.dialogueInFlight||0}/${a.dialogueConcurrency||2} · 神谕 ${a.oracleInFlight||0}/${a.oracleConcurrency||2} · 短视频 ${a.postInFlight||0}/${a.postConcurrency||2} · 状态思考 ${a.needsInFlight||0}/${a.needsConcurrency||2} · 其他自治 ${a.backgroundInFlight||0}/${a.backgroundConcurrency||2}</div>
 <p><small>✅ 已移除每日预算限额（不设本地上限）；若 DeepSeek 返回 HTTP 402，系统会每 10 秒自动重试，余额恢复后立即续聊。</small></p>
 <h3>今日用量</h3><p>请求　${a.calls} 次<br>缓存命中率　${a.hit+a.miss?(100*a.hit/(a.hit+a.miss)).toFixed(1)+'%':'—'}<br>命中输入　${a.hit}<br>未命中输入　${a.miss}<br>输出　${a.output}</p>
 <h3>今日费用估算</h3><p>¥${a.fee.toFixed(4)}（无本地上限）</p><small>按平台单价估算，实际以 DeepSeek 账单为准。</small><p><small>已由本地市政闭环拦截的低优先级日常事件：<b>${w.tokenSaved||0}</b> 次（零 Token 消耗）</small></p>`
 if(page==='forbes'&&html===null)return
 if(page==='live'&&filter==='全部'&&$('content').dataset.event===String(w.events[0]?.id)+filter)return
 $('content').dataset.event=page==='live'&&filter==='全部'?String(w.events[0]?.id)+filter:''
 const prevTops=new Map()
 if(page==='forbes'){
  for(const el of $('content').querySelectorAll('[data-forbes-id]'))prevTops.set(el.dataset.forbesId,el.getBoundingClientRect().top)
 }
 const nextHtml=html||empty
 if($('content').dataset.lastHtml===nextHtml){
  if($('room'))interior()
  if($('city-room'))drawCityRoom()
  renderPOV()
  return
 }
 $('content').dataset.lastHtml=nextHtml
 $('content').innerHTML=nextHtml
 if(page==='forbes'&&prevTops.size){
  for(const el of $('content').querySelectorAll('[data-forbes-id]')){
   const oldTop=prevTops.get(el.dataset.forbesId)
   if(oldTop==null)continue
   const dy=oldTop-el.getBoundingClientRect().top
   if(Math.abs(dy)>=2){
    el.style.transition='none'
    el.style.transform=`translateY(${dy}px)`
    requestAnimationFrame(()=>{
     el.style.transition='transform .55s cubic-bezier(.22,.8,.28,1)'
     el.style.transform='translateY(0)'
    })
   }
  }
 }
 for(let v of document.querySelectorAll('[data-face]'))sprite(v.getContext('2d'),outfit(w.people[v.dataset.face],w.t,w.weather),v.width/2,v.width*.93,v.width/32)
 if($('room'))interior()
 if($('city-room'))drawCityRoom()
 renderPOV()
}
let loading=false,refreshSequence=0
let voiceSettingsBusy=false
async function refresh(force=false){
 if(loading&&!force)return
 loading=true
 const request=++refreshSequence
 try{
  let first=!w,old=w?.events[0]?.id,prior=w?.people[id]?.reaction
  const qs=new URLSearchParams()
  if(page==='person')qs.set('person',id)
  else if(!force&&w&&w.speed>0&&page==='live'){qs.set('since',String(w.t));qs.set('ev',String(w.events[0]?.id??''))}
  const data=await (await fetch('/state'+(qs.toString()?'?'+qs:''))).json()
  if(request!==refreshSequence||qs.has('person')&&(page!=='person'||qs.get('person')!==String(id)))return
  if(data.boot&&serverBoot&&data.boot!==serverBoot)toast('检测到服务端已更新或重启，建议刷新页面')
  if(data.boot)serverBoot=data.boot
  if(data.unchanged){
   if(data.ai)w.ai=data.ai
   if(data.voiceConfig)w.voiceConfig=data.voiceConfig
   return
  }
  w=data
  townMap(w.plots,w.skyIslands)
  if(page==='person'&&tab==='控制'&&!force&&JSON.stringify(prior)!==JSON.stringify(w.people[id].reaction)){
   let draft=$('idea')?.value
   render()
   if(draft&&$('idea'))$('idea').value=draft
  }
  if(page==='person'&&$('doing')){
   const p=w.people[id]
   $('doing').textContent=p.action
   $('occupation').textContent=p.trait+' · '+p.job+' · ¥'+p.cash
  }
  if(page==='person'&&tab==='控制'&&$('remaining')){
   if(w.people[id].deathAt==null)render()
   else $('remaining').textContent=w.people[id].deathAt-w.t
  }
  ;[$('day').textContent,$('time').textContent]=stamp(w.t).split(' ')
  $('day').textContent+=' · '+seasonOf(w.t).name+' · '+weekdayOf(w.t).name
  $('climate').innerHTML=(w.weather===0?icon('sun',23):'')+weather[w.weather]+'　'+w.temp+'°C'
 renderCityBar()
 $('climate').title=`${windDirs[w.windDir??0]}风 ${w.windSpeed??2}m/s`+(w.forecast?` · 气象预报：预计 ${Math.max(1,Math.round(w.forecast.eta-w.t))} 分钟后转${weather[w.forecast.target]}（准确率约 ${w.forecast.accuracy}%）`:'')+(w.weatherAuto!==false?' · 系统自动过渡':' · 手动固定')
 if($('hud-strip')){
  const aliveN=(w.people||[]).filter(p=>!p.dead).length
  const treas=Math.round(w.shops?.[53]?.cash||0)
  const hotN=(w.videos||[]).filter(v=>v.isHot).length
  $('hud-strip').innerHTML=`<button data-page="people" title="查看全城居民">👥 ${aliveN}人</button><button data-page="city" title="查看市政财政与民生">💰 ¥${treas}</button><button data-page="videos" title="查看拾光短视频">🔥 ${hotN}爆款</button>`
 }
 if(w){bgm.update(w.t%1440,w.weather||0);syncBgmBtn()}
 checkBanners(w)
  $('ai').innerHTML='<i class="dot"></i>'+(w.ai.enabled?(w.speed>5?'加速 · 本地':w.ai.error?'AI 暂停':w.ai.busy?'AI 思考中':'Flash · ¥'+w.ai.fee.toFixed(3)):'本地模拟')
  $('player').innerHTML=btn(icon(w.speed?'pause':'play',18),'speed',w.speed?0:prevSpeed)+[1,2,5,10,20].map(n=>btn(n+'×','speed',n,w.speed===n?'active':'')).join('')+(w.speed>20?btn(w.speed+'×','speed',w.speed,'active'):'')
  $('player').firstChild.title=w.speed?'暂停':'继续'
  const pair=w.ai.dialogue?.map(i=>w.people[i])
  const watch=$('watch')
  watch.hidden=!pair
  if(pair){
   watch.textContent=pair[0].name+' ↔ '+pair[1].name+' · '+(w.ai.busy?'正在想怎么说':'查看交谈')
   watch.dataset.v=pair[0].id
  }
  if(first){
   if(w.demo){town.focus(7);document.querySelector('.brand').append(' · 试玩');$('ai').title='离线试玩，服务停止后不保存'}
   bar();render()
  }
  else if(page==='homes'&&B.length!==document.querySelectorAll('#content .resident').length&&!query)render()
  else if(page==='live'){const count=$('heading').querySelector('[data-resident-count]');if(count)count.innerHTML='<i class="dot"></i> '+w.people.filter(p=>!p.dead).length+' 位居民';if(force||$('content').scrollTop<15)render()}
  else if(!before&&(page==='room'||page==='past'||page==='person'&&tab!=='控制'&&tab!=='回放')&&(force||old!==w.events[0]?.id))await history()
  else if(page==='settings'){
   const vc=w.voiceConfig
   if($('voice-status')&&vc&&!voiceSettingsBusy){
    $('voice-status').textContent=voiceStatus(vc)
    $('voice-slots-left').textContent=vc.poolAvailable
   }
  }
  else if(force||page!=='god'&&!(page==='person'&&tab==='控制')&&page!=='homes'&&page!=='past'&&$('content').scrollTop<15)render()
  renderPOV()
 }catch(err){if(request===refreshSequence){console.error('刷新失败',err);toast('连接中断，正在重试…')}}finally{if(request===refreshSequence)loading=false}
}
document.addEventListener('input',e=>{
 if(e.target.id==='voice-volume'){
  speechAudio.setVolume(e.target.value/100)
  $('voice-volume-value').textContent=e.target.value+'%'
 }
 if(e.target.id==='temp')$('degrees').textContent=e.target.value+'℃'
 if(['query','kind'].includes(e.target.id)){
  query=$('query').value;filter=$('kind')?.value||'全部';before='';if(page==='past')history();else render()
 }
})
document.addEventListener('click',async e=>{
 const node=e.target.closest('[data-node]')
 if(node&&w)return open('person',Number(node.dataset.node))
 let b=e.target.closest('button');if(!b||!w)return
 let {page:k,id:n,act:op,v}=b.dataset
 if(k)return open(k,['stop','inst','district','cityroom','cityperson'].includes(k)?(n||''):Number(n||0))
 if(!op)return
 if(['voice-save','voice-clear','voice-design','voice-bind','voice-slots'].includes(op)){
  if(voiceSettingsBusy)return
  if(!w.voiceConfig)return toast('请重启拾光城服务后再配置语音')
  const slotAction=op==='voice-design'||op==='voice-bind', slots=op==='voice-slots'
  const field=$(slotAction?'voice-speaker':slots?'voice-slots':'voice-key')
  const value=field?.value.trim()||''
  if(op!=='voice-clear'&&!slots&&!value)return toast(slotAction?'请输入火山音色编号':'请输入火山语音 API Key')
  const cmd=slotAction?{op:op==='voice-bind'?'bind':'design',id:Number($('voice-person').value),speaker:value}:slots?
   {op:'slots',slots:value}:{op:'key',key:op==='voice-clear'?'':value}
  voiceSettingsBusy=true
  if(cmd.op==='key')field.value=''
  b.disabled=true
  $('voice-status').textContent=op==='voice-design'?'正在设计音色…':'正在更新语音设置…'
  try{
   const result=await fetch('/voice/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd)}).then(r=>r.json())
   if(result.voice&&w)w.voiceConfig=result.voice
   if(result.error)toast(result.error)
   else toast(slotAction?'专属音色已绑定':slots?'音色槽清单已保存':op==='voice-clear'?'语音密钥已清除':'语音密钥已保存并生效')
   if(result.ok){
    if(cmd.op==='key')speechAudio.stop(.08)
    await refresh(true)
    if(page==='settings')render()
   }
  }catch{toast('语音设置请求失败')}
  finally{
   voiceSettingsBusy=false;b.disabled=false
   const vc=w?.voiceConfig
   if($('voice-status')&&vc)$('voice-status').textContent=voiceStatus(vc)
  }
  return
 }
 if(op==='postcomments'){
  if(openPostComments.has(v))openPostComments.delete(v);else openPostComments.add(v)
  render();$('content').querySelector('[data-act=postcomments][data-v='+CSS.escape(v)+']')?.focus({preventScroll:true});return
 }
 if(op==='back')return back()
 if(op==='take'){open('person',+$('who').value);last++;tab='控制';bar();render();return}
 if(op==='more'||op==='latest'){before=op==='more'?records.at(-1).id:'';$('content').scrollTop=0;return history()}
 if(op==='private'){tab='记忆';filter='私密';other='';before='';bar();return history()}
 if(op==='pair'||op==='filter'){
  if(page==='person')filter='全部'
  other=op==='pair'?v:'';before=''
  if(page==='person'){tab=op==='pair'?'记忆':v;if(tab==='回放'){replayPos=0;replayMode='全部'}replayStop();if(tab==='控制')last++;else history();if(tab==='日程'||tab==='记忆'||tab==='感知')refresh(true)}else{filter=v;if(page==='live'){records=[];if(v!=='全部')fetch('/history?kind='+encodeURIComponent(v)).then(r=>r.json()).then(rows=>{if(page==='live'&&filter===v){records=rows;render()}})}}
  $('content').scrollTop=0;bar();return render()
 }
 if(op==='replaymode'){if(page!=='person'||tab!=='回放')return;replayStop();replayMode=v;replayPos=0;return render()}
 if(op==='replay'){
 if(page!=='person'||tab!=='回放')return
 const l=replayEvents();if(!l.length)return
 if(v==='first'){replayStop();replayPos=0}
 else if(v==='prev'){replayStop();replayPos=(replayPos-1+l.length)%l.length}
 else if(v==='next'){replayStop();replayPos=(replayPos+1)%l.length}
 else if(v==='play'){
  if(replayTimer)replayStop()
  else{
   if(replayPos>=l.length-1)replayPos=0
   replayTimer=setInterval(()=>{
    if(page!=='person'||tab!=='回放'){replayStop();return}
    const now=replayEvents()
    if(!now.length||replayPos>=now.length-1){replayStop();render();return}
    replayPos++;render()
   },1400)
  }
 }
 return render()
 }
 if(op==='sector'){plot=Number(v);town.focus(10,plot);return render()}
 if(op==='tomb'){let sector=Math.floor(graves(w.people).findIndex(p=>p.id===id)/8);open('room',10);plot=Math.max(0,sector);town.focus(10,plot);return render()}
 if(op==='watch'){
  let p=w.people[+v]
  if(!p)return
  if(p.inside!=null)open('room',p.inside)
  town.locate(p.id)
  return
 }
 if(op==='rail-site'||op==='locate-stall'){
  const pt=op==='rail-site'?w.railPlan?.candidate:(w.marketStalls||[]).find(s=>s.id===v&&s.ends>w.t)
  if(pt)town.flyTo(pt.x,pt.y,1.05)
  return
 }
 if(op==='newstation'){
  const nm=prompt('请输入新站点名称',v==='hsr-1'?w.railPlan?.candidate?.name||'拾光高铁站':'西山站')
  if(!nm||!nm.trim())return
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'newstation',v:nm.trim(),to:v})})
  if(!response.ok)return toast('没有可用的站址')
  toast('已新增站点：'+nm.trim());await refresh(true);return
 }
 if(op==='furnish'){
  const [channel,key]=String(v||'').split(':')
  try{
   const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'furnish',id,v:key,to:channel})})
   if(!r.ok)return toast('余额不足、已拥有或该建筑暂不能置办家具')
   toast(channel==='online'?'已网上下单，约 45 分钟送达':'已从家具店下单，约 15 分钟送达')
   await refresh(true);return
  }catch{return toast('操作失败，请检查连接')}
 }
 if(op==='stop'){povId=null;return town.stop()}
 if(op==='pov'){povId=id;town.enterPOV(id);renderPOV();return}
 if(op==='exitpov'){povId=null;town.exitPOV();renderPOV();return}
 if(op==='bgm_toggle'){bgm.toggle();syncBgmBtn();if(page==='settings')render();return}
 if(op==='labels'){toggleLayerFilter($('layer-filter').hidden);return}
 if(op==='lf_all'||op==='lf_none'||op==='lf_clean'){
  setMapLayers(Object.fromEntries(Object.keys(town.getLayers()).map(k=>[k,op==='lf_all'||op==='lf_clean'&&['gov','base','inst'].includes(k)])))
  renderLayerFilter();return
 }
 if(op==='rotate')return town.rotate()
 if(op==='pitch')return town.cyclePitch?.()
 if(op==='cinema'){town.cinema();return}
 if(op==='switchcity'){activeCity=v||'shiguang';town.setCity?.(activeCity);renderCityBar();if(['live','people','homes','cityroom','cityperson'].includes(page))render();toast(activeCity==='all'?'已拉远至四城无缝全景':'已飞往「'+(CITY_LIST.find(x=>x.id===activeCity)?.name||activeCity)+'」区域');return}
 if(op==='flycity'){const ct=w.cities?.find(c=>c.id===v);if(ct&&ct.x!=null){town.flyTo?.(ct.x,ct.y,1.15);toast('已飞往 '+ct.name)}return}
 if(op==='cinemanext'){town.cinemaNext?.();return}
 if(op==='cinemahold'){town.cinemaHold?.();return}
 if(op==='observe-tab'){observeTab=v;return render()}
 if(op==='observe-group'){observeGroup=v;return render()}
 if(op==='observe-event'){observeEvent=v;return render()}
 if(op==='observe-focus'){const [x,y]=v.split(',').map(Number);town.flyTo(x,y,1.35);return}
 if(op==='mode'){b.textContent=town.mode()?'3D':'2D';return}
 if(op==='follow')return town.locate(id)
 if(op==='home')return town.home()
 if(op==='plus'||op==='minus')return town.zoom(op==='plus'?1.2:1/1.2)
 if(op==='oracle'&&/生命|寿命|能再?活/.test($('idea').value)&&/分钟|小时|天/.test($('idea').value)&&!confirm('明确的生命期限会让居民到期离世，可在到期前点恢复解除。继续传达吗？'))return
 if(op==='outing'&&v==='fish'&&!w.people[id].bag.鱼竿&&!confirm('首次钓鱼会用居民的 35 元购买鱼竿和一包鱼饵。继续吗？'))return
 if(op==='kill'&&!confirm('确定让'+w.people[id].name+'离世吗？可以复活，但历史记录会保留。'))return
 if(op==='hard_reset'&&!confirm('确定全部清零重开吗？所有现金资产、新建建筑/道路、记忆、关系、短视频与历史将彻底清空，全员 ¥0 从第 1 天重新开始（仅保留 API Key）！'))return
 if(op==='speed'&&w.speed)prevSpeed=w.speed
 if(op==='birthday')toast('正在快进到下一个生日，可能要等一会儿…')
 let value=op==='outing'||op==='miracle'||op==='citygod'||op==='instgod'||op==='platform_ad_tier'?v:op==='platform_hot_topic'?(v==='clear'?'':($('hotTopicInput')?.value.trim()||'')):op==='newcomer'?$('newname').value.trim():op==='expand'?(v==='house'?+$('kindBuild').value:-1):op==='build'?+$('project').value:op==='weather'&&v==='auto'?'auto':op==='temp'?(v==='auto'?'auto':+$('temp').value):op==='go'?+$('dest').value:['dream','oracle','goal','say'].includes(op)?$('idea').value:Number(v)
 try{
  let result=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,id:op==='expand'?+$('beneficiary').value:page==='person'?id:undefined,v:value,to:op==='go'?$('travelMode').value:op==='outing'?Number($('graveId')?.value):op==='expand'?+$('origin').value:Number($('target')?.value)})})
  if(!result.ok)return toast(op==='newcomer'?'姓名重复、有特殊字符或人口已满':op==='build'||op==='expand'?'余额不足、工地未完工或暂无可用土地':'操作未生效，请检查输入或居民位置')
  if(op==='budget')toast('每日预算上限已调整为 ¥'+value)
  else if(['concurrency','dialogue_concurrency','oracle_concurrency','post_concurrency','needs_concurrency','background_concurrency'].includes(op))toast('AI 线程额度已调整为 '+value)
  else if(op==='hard_reset'){forbesState.ranks.clear();forbesState.nets.clear();forbesState.rankDelta.clear();forbesState.netDelta.clear();forbesState.ticker=[];forbesState.inited=false;toast('已全部清零！全员 ¥0 从第 1 天重新开始')}
  else if(op==='citygod'||op==='instgod'||page==='person'&&tab==='控制'||page==='god')toast('已生效')
  await refresh(true)
  if(page==='person'&&['oracle','dream','sleep','say','outing'].includes(op))town.locate(id)
  if(op==='build'||op==='expand')open('room',w.plots.at(-1).id)
  if(op==='newcomer'){open('person',w.people.at(-1).id);town.locate(id)}
  if(op==='budget'||op==='concurrency'||op==='dialogue_concurrency'||op==='oracle_concurrency'||op==='post_concurrency'||op==='needs_concurrency'||op==='background_concurrency'||op==='hard_reset'||op==='citygod'||op==='instgod'||page==='god'||page==='ai'||page==='settings'||page==='inst'||page==='stop'||page==='district'||page==='cityroom'||page==='cityperson'||page==='person'&&tab==='控制')render()
 }catch{toast('操作失败，请检查连接')}
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&povId!=null){povId=null;town.exitPOV();renderPOV()}
})
// 运行中以约 420ms 轮询避免与服务端 1000ms 步进产生拍频停顿，暂停时降回 1000ms。
async function pollLoop(){
 await refresh()
 setTimeout(pollLoop,w?.speed?420:1000)
}
pollLoop()
