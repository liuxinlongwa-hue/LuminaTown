import {buildings as B,roads as R,walkY,projects,items,baseCount,route,townMap,houseId,reserve,distant,east,south} from './public/world.mjs'
import {educate,civic} from './civic.mjs'
import {boxHitsRoad,hitsWorldInfra,footprintOfBuilding,insideIsland} from './world_engine.mjs'
import {getIndustry,inferIndustryKey,generateBrandName,pickScarceIndustry,scoreCustomerFit} from './industries.mjs'
const rand=n=>Math.floor(Math.random()*n),pick=a=>a[rand(a.length)],chance=n=>Math.random()<n
export function populate(w,fresh=false){
 w.plots??=[]
 townMap(w.plots)
 while(w.shops.length<B.length)w.shops.push({cash:0,stock:{}})
 for(let p of w.people)educate(p)
 if(w.owners)return
 const P=w.people
 w.owners={}
 for(let id=12;id<42;id++){
  const residents=P.filter(p=>p.home===id&&!p.dead)
  const owner=residents.find(p=>p.age>=18)||P.find(p=>!p.dead&&p.age>=18&&p.cash>200)
  w.owners[id]=owner?.id??null
 }
 if(fresh){
  let renters=P.filter(p=>p.age>=18&&w.owners[p.home]!==p.id&&p.job!=='警察').sort((a,b)=>a.cash-b.cash)
  for(let p of renters.slice(0,2))p.home=null
 }
 for(let p of P)if(!p.dead&&/老板|农场主/.test(p.job))w.shops[p.site].boss=p.id
 // 确保每家商业/服务场所（含松风酒店/酒吧/咖啡馆/健身房/宠物店）都有明确的老板
 for(const bizId of [0,3,4,5,6,42,45,46,47,49]){
  if(!w.shops[bizId])continue
  const cur=w.shops[bizId].boss!=null?P[w.shops[bizId].boss]:null
  if(!cur||cur.dead){
   const owner=P.find(x=>!x.dead&&x.age>=22&&x.site===bizId)||P.find(x=>!x.dead&&x.age>=24&&x.cash>120&&!Object.values(w.shops).some(s=>s.boss===x.id))
   if(owner){w.shops[bizId].boss=owner.id;if(!owner.job.includes('老板'))owner.job=B[bizId].name+'老板'}
  }
  if(w.shops[bizId].price==null)w.shops[bizId].price=bizId===47?30:bizId===42?28:bizId===45?16:bizId===46?22:18
 }
 w.animals=['豆包','阿福','糯米','芝麻','小黄','年糕','奶糖','橘子'].map((name,i)=>{
  const at=[11,0,7,43,49,49,49,49][i],b=B[at]
  return {name,type:i%2?'猫':'狗',at,x:b.x+i*3,y:b.road.y+walkY,store:i>=4,owner:null}
 })
 w.cases=[];w.car={x:B[9].x+42,y:B[9].y+24,state:'待命'}
}
// 360 行多元业态与创意品牌命名器（严格全城去重，告别「某某的烘焙厂 / 木器厂 / 林间木屋」土味同质化！）
const DIVERSE_BRANDS = {
  home: ['云栖院落', '梧桐里别院', '清溪雅舍', '松荫小筑', '青禾花园宅', '南风庭院', '拾月复式公寓', '澜湾精品洋房', '竹影居', '向阳里公馆', '晓雾里民居', '望川小院'],
  biz: [
    '拾光云端商务大厦', '天际线写字楼', '星河量贩KTV', '听雨轩茶室', '巷子深私房菜',
    '雾屿手冲咖啡', '青藤独立书吧', '星澜私人影院', '云端科技工作室', '松涛汤泉洗浴中心',
    '花屿美甲美睫沙龙', '墨韵当代画廊', '回声琴行与排练室', '启明法律咨询所', '衡信会计事务所',
    '猫爪治愈宠物乐园', '燃点电竞潮玩馆', '栖山精品民宿', '觅香花艺甜品屋', '知味火锅酒馆',
    '轻盈瑜伽普拉提馆', '拾光汽车精洗中心', '奇遇剧本杀体验馆', '锦绣买手集合店', '悦耳精酿小酒馆',
    '辰光数字传媒中心', '青岚中医推拿养生馆', '森语软装设计馆', '橙光少儿编程中心', '逸居房产售楼部',
  ],
}
const PREFIXES = ['拾光', '星河', '清风', '云溪', '南岸', '青禾', '北辰', '望山', '揽月', '沐阳', '松风', '远航', '锦程', '明澈', '素禾', '景澜']
const BIZ_SUFFIXES = ['茶室', 'KTV', '私房饭店', '商务中心', '写字楼', '科技大厦', '咖啡馆', '独立书店', '买手店', '汤泉洗浴', '美甲沙龙', '画廊', '电竞馆', '剧本杀', '健身会所', '宠物乐园', '中医养生馆', '花艺馆', '精酿酒馆', '设计工作室', '传媒公司', '法律事务所']
function pickDiverseName(kind, usedSet) {
  const pool = kind < 3 ? DIVERSE_BRANDS.home : DIVERSE_BRANDS.biz
  const fresh = pool.filter(n => !usedSet.has(n))
  if (fresh.length) { const n = pick(fresh); usedSet.add(n); return n }
  for (let k = 0; k < 20; k++) {
    const n = kind < 3
      ? `${pick(PREFIXES)}${pick(['雅苑', '公馆', '庭院', '美寓', '洋房', '小筑'])}${1 + rand(9)}号`
      : `${pick(PREFIXES)}·${pick(BIZ_SUFFIXES)}`
    if (!usedSet.has(n)) { usedSet.add(n); return n }
  }
  return `${pick(PREFIXES)}综合楼${usedSet.size + 1}`
}
const BIZ_REGEX = /娱乐|影院|游乐|夜市|KTV|商业街|商城|大厦|写字楼|商务|公司|科技|电子|信息|中心|售楼|车行|4S|茶室|饭店|私房|咖啡|书店|书吧|买手|汤泉|洗浴|美甲|沙龙|画廊|琴行|法律|会计|宠物|电竞|网咖|剧本|健身|瑜伽|养生|花艺|甜品|火锅|酒馆|设计|工作室|传媒|编程|民宿/

const IS_PUBLIC_ROLE=job=>/警察|民警|消防员|法官|审批员|监察员/.test(String(job||''))
function syncBossTitle(w,p){
 if(!p||p.dead||IS_PUBLIC_ROLE(p.job))return
 const plotsCnt=(w.plots||[]).filter(x=>x.owner===p.id&&!x.closed&&x.kind>=3).length
 const baseShops=(w.shops||[]).slice(0,baseCount).filter((s,i)=>s&&s.boss===p.id&&![1,2,8,9,50,51,52,53,54].includes(i))
 const total=plotsCnt+baseShops.length
 if(total>=2){p.job=total>=3?'实业董事长':'商业大亨'}
 else if(total===1){
  const firstPlot=(w.plots||[]).find(x=>x.owner===p.id&&!x.closed&&x.kind>=3)
  if(firstPlot)p.job=firstPlot.name.slice(0,6)+'老板'
  else{
   const bid=(w.shops||[]).findIndex((s,i)=>i<baseCount&&s&&s.boss===p.id&&![1,2,8,9,50,51,52,53,54].includes(i))
   if(bid===4||bid===5)p.job='农场主'
   else if(bid>=0&&B[bid])p.job=B[bid].name+'老板'
  }
 }
}
export function town(w,log,say,go,trade,relation){
 const P=w.people,S=w.shops,car=w.car,gov=civic(w,log)
 function build(p,kind,divine=false,origin=null,customIndustryKey=null){
  let spec=divine&&kind===-1?{title:"新路口",price:0}:projects[kind]
  if(!spec||p.dead||p.age<18||(kind>=3&&IS_PUBLIC_ROLE(p.job))||!divine&&(p.cash<spec.price||w.plots.some(l=>l.owner===p.id&&!l.open)))return false
  let options=[]
  // 严格遵守浮空岛安全红线（绝不越界悬空）+ 40px 规整街区网格对齐 + 零重叠零穿透！
  for(let root of B){
   if(!root?.road||!insideIsland(root.x,root.y,260))continue
   let x=root.x,y=root.road.y
   for(let [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    let u=Math.round((x+dx*(300+rand(60)))/40)*40
    let v=Math.round((y+dy*(300+rand(60)))/40)*40
    if(Math.abs(u-740)<190||(x-740)*(u-740)<0||!insideIsland(u,v,320))continue
    const candBox={x1:u-96,x2:u+96,y1:v-162,y2:v+52}
    // 使用真实旋转外接包络盒（±96px）与所有既有建筑（含扩大版墓园/森林）零重叠，道路净空 64px
    if(B.some(b=>{
     if(!b)return false
     const fb=footprintOfBuilding(b,20)
     return !(candBox.x2<=fb.x1||candBox.x1>=fb.x2||candBox.y2<=fb.y1||candBox.y1>=fb.y2)
    }))continue
    if(boxHitsRoad(candBox,R,64)||hitsWorldInfra(candBox,w,42))continue
    // 关键防护：同步校验从 root.road 拉到 (u, v) 的新修支路线段绝不斜穿任何既有建筑/森林/广场！
    const newSeg=[[{x,y},{x:u,y:v}]]
    if(B.some(b=>{
     if(!b||b.id===root.id)return false
     return boxHitsRoad(footprintOfBuilding(b,4),newSeg,18)
    }))continue
    options.push({x:u,y:v,from:root.id})
   }
  }
  if(!options.length)return false
  // 优先向城市边缘前沿外扩（兼顾红框内空地补点与红框外持续向外开路生长！）
  const local=options.filter(x=>x.from===origin)
  let chosen
  if(local.length)chosen=pick(local)
  else{
   const sorted=[...options].sort((a,b)=>Math.hypot(b.x-520,b.y-330)-Math.hypot(a.x-520,a.y-330))
   chosen=chance(.68)?pick(sorted.slice(0,Math.max(3,Math.ceil(sorted.length*0.35)))):pick(sorted)
  }
  let id=B.length
  const usedNames=new Set((w.plots||[]).map(x=>x.name))
  const industryKey=kind>=3?(customIndustryKey||pickScarceIndustry(w)):null
  const ind=industryKey?getIndustry(industryKey):null
  const chosenName=kind===-1?'新路口 '+id:(kind<3?pickDiverseName(kind,usedNames):generateBrandName(industryKey,usedNames))
  let lot={...chosen,id,owner:p.id,kind,name:chosenName,industryKey,rating:kind>=3?76:undefined,complaints:kind>=3?[]:undefined,visitorsToday:0,depth:47+rand(14),ready:w.t+360+rand(240),cost:spec.price}
  if(divine){
   lot.cost=0;lot.ready=lot.approval=w.t;lot.open=true
   if(kind===-1)lot.name='新路口 '+id
   else if(kind<3)w.owners[id]=p.id
   if(kind>=0&&kind<3&&p.home==null)p.home=id
   w.plots.push(lot);S.push({cash:kind>=3?120:0,stock:{},boss:kind===-1?null:p.id,price:ind?.defaultPrice});townMap(w.plots)
   log('建设','沿'+B[lot.from].name+'外侧建成了「'+lot.name+'」'+(ind?'（'+ind.label+'）':''),null,null,id)
   return true
  }
  p.cash-=spec.price
  lot.approval=w.t+gov.approve(p)
  lot.ready+=lot.approval-w.t
  let seed=kind>=3?100:0,workers=P.filter(x=>!x.dead&&x.job==='维修工')
  let wages=workers.length?Math.floor((spec.price-seed)*.35/workers.length):0
  for(let x of workers)x.cash+=wages
  S[53].cash+=spec.price-seed-wages*workers.length
  w.plots.push(lot);S.push({cash:seed,stock:{},boss:p.id,price:ind?.defaultPrice})
  townMap(w.plots)
  log('建设',p.name+' 支付 '+spec.price+' 元，沿'+B[lot.from].name+'外侧开路建设「'+lot.name+'」'+(ind?'（'+ind.label+'）':''),p,null,id)
  return true
 }
 function develop(){
  let investors=P.filter(p=>!p.dead&&p.age>=18&&!IS_PUBLIC_ROLE(p.job)&&p.cash>=300&&!w.plots.some(x=>x.owner===p.id&&!x.closed))
  if(!investors.length)return
  let vacancies=Object.keys(w.owners).filter(id=>!P.some(p=>!p.dead&&p.home===+id)).length
  let needs=P.filter(q=>!q.dead&&q.home==null).length
  const proposals=[]
  for(let p of investors){
   let spec=projects.map((s,i)=>{
    if(s.price+Math.max(35,reserve(p))>p.cash)return 0
    if(!s.inputs)return (p.home==null?10:1+Math.max(0,needs-vacancies)*2)/(1+vacancies)
    let outlets=i===6?[49]:i===5?[0]:[0,45]
    let demand=outlets.reduce((n,id)=>n+Math.max(0,12-(S[id].stock[s.product]||0)),0)
    let competitors=w.plots.filter(l=>l.kind===i&&!l.closed).length
    if(!s.inputs.every(a=>[0,4,5].some(id=>S[id].stock[a])))return 0
    return (1+p.interests.经营/4+p.values.进取/60)*(1+demand)/(1+competitors*6)
   })
   spec.forEach((v,kind)=>{if(v)proposals.push({p,kind,score:Math.random()*v})})
  }
  const plan=proposals.sort((a,b)=>b.score-a.score)[0]
  if(plan&&chance(.25+plan.p.interests.经营*.065))build(plan.p,plan.kind)
 }
 function housing(){
  for(let [key,owner] of Object.entries(w.owners)){
   let id=+key,o=P[owner]
   if(!o||o.dead){
    let heir=P.find(x=>!x.dead&&x.home===id)||P.find(x=>!x.dead&&x.age>=18)
    if(heir){w.owners[id]=heir.id;log('住房',heir.name+' 继承了'+B[id].name,heir,null,id)}
   }
  }
  for(let p of P){
   if(p.dead||p.age<18)continue
   let owner=P[w.owners[p.home]]
   if(p.home!=null&&owner&&owner!==p&&owner.id!==p.partner&&!p.parents.includes(owner.id)&&p.shop!==p.home){
    if(p.cash>=8){p.cash-=8;owner.cash+=8;p.arrears=0;log('住房',p.name+' 向 '+owner.name+' 支付租金 8 元',p,owner,p.home)}
    else if((p.arrears=(p.arrears||0)+1)>=3){
     log('住房',p.name+' 连续欠租，失去固定住所',p,owner,p.home)
     if(p.inside===p.home)go(p,11,w.t)
     p.home=null;p.arrears=0
    }
   }
   if(p.home==null&&p.cash>45&&chance(.5)){
    let choices=Object.keys(w.owners).map(Number).filter(id=>P.filter(x=>x.home===id&&!x.dead).length<(B[id].kind===2?5:2))
    if(choices.length){p.home=pick(choices);log('住房',p.name+' 搬进了'+B[p.home].name,p,P[w.owners[p.home]],p.home)}
   }
  }
 }
 function industry(l){
  let s=S[l.id],boss=P[l.owner]
  if(l.closed||!l.open||l.kind<3||!s)return
  if(!boss||boss.dead){
   let heir=P.find(p=>!p.dead&&p.site===l.id)||P.find(p=>!p.dead&&p.age>=18)
   if(!heir)return
   s.boss=l.owner=heir.id;boss=heir
  }
  // 100% 名副其实：按 industryKey 强绑定行业模式、原料、产出与客群
  if(!l.industryKey)l.industryKey=inferIndustryKey(l.name,l.kind)
  const ind=getIndustry(l.industryKey)
  if(s.price==null)s.price=ind.defaultPrice
  if(l.rating==null)l.rating=76
  l.complaints??=[]

  // === A) 垂直服务业 / 浪漫休闲 / 丽人 / 艺术 / 写字楼 ===
  if(ind.mode==='service'){
   const start=s.cash
   // 严禁服务业误存任何工厂物料库存
   for(const fk of ['面包','果干','宠物粮','原煤','钢材','建材','家具'])delete s.stock[fk]
   const insideCount=P.filter(p=>!p.dead&&p.inside===l.id).length
   // 按目标客群画像（如私人影院=情侣、美甲=女性、画廊=文艺、咖啡=商务）统计自然匹配客流
   const matchedPool=P.filter(p=>!p.dead&&p.age>=16&&scoreCustomerFit(p,ind.key,w)>=1.5)
   const buzzBonus=Math.min(8,l.hotBuzz||0)
   const priceRatio=(s.price||ind.defaultPrice)/Math.max(1,ind.defaultPrice)
   const ratingMul=0.55+(l.rating/100)*0.75
   const priceDemand=priceRatio>1.25?0.62:priceRatio<0.88?1.25:1.0
   const visitors=Math.max(1,Math.round((1+insideCount*1.4+Math.min(6,matchedPool.length/22)+buzzBonus*0.5)*ratingMul*priceDemand))
   l.visitorsToday=(l.visitorsToday||0)+visitors
   const crowded=l.visitorsToday>ind.capacity
   // 网红打卡排队过长或定价过高 -> 口碑下滑 + 记录顾客痛点吐槽
   if(crowded&&chance(.45)){
    l.rating=Math.max(25,l.rating-4)
    const msg=`排队太久（今日涌入 ${l.visitorsToday} 人超负荷），服务跟不上`
    if(!l.complaints.includes(msg))l.complaints.unshift(msg)
   }else if(priceRatio>1.22&&chance(.4)){
    l.rating=Math.max(25,l.rating-3)
    const msg=`定价 ¥${s.price} 偏贵，性价比不高`
    if(!l.complaints.includes(msg))l.complaints.unshift(msg)
   }else if(l.rating<92&&chance(.35)){
    l.rating=Math.min(96,l.rating+2)
   }
   if(l.complaints.length>4)l.complaints.length=4
   const unitPrice=Math.max(8,Math.round(s.price||ind.defaultPrice))
   const rev=Math.round(visitors*unitPrice*(ind.key==='office_tower'?1.35:0.78))
   const upkeep=ind.upkeep
   s.cash=Math.max(0,s.cash+rev-upkeep)
   l.profit=s.cash-start;l.total=(l.total||0)+l.profit
   l.source=`${ind.label} · ${ind.services[0]}`
   l.buyer=ind.audienceLabel
   l.hotBuzz=Math.max(0,(l.hotBuzz||0)-2)
   l.visitorsToday=0
   log('经营',`${l.name}（${ind.label}）接待 ${visitors} 位目标客流营收 ¥${rev}，口碑 ${l.rating} 分，净现金流 ¥${l.profit}`,boss,null,l.id)
   if(s.cash>180){const div=s.cash-130;boss.cash+=div;s.cash-=div}
   return
  }

  // === B) 真实工业供应链（煤矿→钢铁厂→建材厂/工坊/市政，木器厂→家具，烘焙→面包） ===
  const product=ind.product
  if(!product)return
  // 清理非本行业库存，杜绝串货
  for(const k of Object.keys(s.stock))if(k!==product&&!(ind.inputs||[]).includes(k))delete s.stock[k]
  let staff=P.filter(p=>!p.dead&&p.site===l.id)
  if(staff.length<1&&s.cash>85&&(s.stock[product]||0)<6){
   let skill=ind.key==='bakery'?'烹饪':ind.key==='dried_fruit'?'农业':'机械'
   let recruit=P.filter(p=>!p.dead&&p.age>=18&&p.job==='待业'&&p!==boss).sort((a,b)=>(b.skills[skill]||0)-(a.skills[skill]||0))[0]
   if(recruit){
    recruit.job=ind.label+'技工';recruit.site=l.id;staff.push(recruit)
    log('招工',boss.name+' 雇用了 '+recruit.name+' 进入「'+l.name+'」，日薪 32 元',boss,recruit,l.id)
   }
  }
  let start=s.cash
  let fees=Math.min(7,s.cash);s.cash-=fees;S[8].cash+=fees
  for(let x of staff){
   if(s.cash<32){x.site=11;x.job='待业';log('招工',x.name+' 因工厂无力发薪离职',x,boss,l.id);continue}
   s.cash-=32;x.cash+=32
  }
  let n=0
  for(let j=0;j<3+staff.length*6&&(s.stock[product]||0)<24;j++){
   for(let a of (ind.inputs||[]))if(!s.stock[a]){
    // 上游采购：优先从同城对应工厂采购（如钢铁厂从煤矿买原煤，建材厂从钢铁厂买钢材！）
    const upstreamPlots=w.plots.filter(x=>x.open&&!x.closed&&x.id!==l.id&&(S[x.id]?.stock?.[a]||0)>0).map(x=>x.id)
    let src=[...upstreamPlots,4,5,0].find(i=>S[i]&&(S[i].stock[a]||0)>0)
    if(src!=null&&trade(S[src],s,a,1,Math.ceil((items[a]||12)*.75)))l.source=B[src].name
   }
   if(!(ind.inputs||[]).every(a=>s.stock[a]))break
   for(let a of (ind.inputs||[]))s.stock[a]--
   s.stock[product]=(s.stock[product]||0)+2;n+=2
  }
  let sold=0,buyers=[]
  let outlets=[]
  if(product==='原煤'){
   outlets=[...w.plots.filter(x=>x.open&&!x.closed&&(x.industryKey==='steel_mill'||x.industryKey==='building_mat')).map(x=>x.id),6,53]
  }else if(product==='钢材'){
   outlets=[...w.plots.filter(x=>x.open&&!x.closed&&x.industryKey==='building_mat').map(x=>x.id),6,53]
  }else if(product==='建材'){
   outlets=[53,6,...w.plots.filter(x=>x.kind>=0&&x.kind<3&&x.open).slice(0,4).map(x=>x.id)]
  }else if(product==='宠物粮'){
   outlets=[49]
  }else if(product==='家具'){
   outlets=[...w.plots.filter(x=>x.kind>=0&&x.kind<3&&x.open).slice(0,6).map(x=>x.id),0]
  }else{
   outlets=[45,0]
  }
  for(let to of outlets){
   let buyer=S[to];if(!buyer)continue
   let price=Math.floor((items[product]||15)*.82)
   let cap=to===53?18:to>=baseCount?6:to===45?10:20
   let count=Math.max(0,Math.min(s.stock[product]||0,cap-(buyer.stock[product]||0),Math.floor((buyer.cash||0)/Math.max(1,price))))
   if(count&&trade(s,buyer,product,count,price)){sold+=count;buyers.push(B[to]?.name||'下游客户')}
  }
  l.profit=s.cash-start;l.total=(l.total||0)+l.profit;l.buyer=buyers.join('、')||'等待下游订单'
  log('经营',`${l.name}（${ind.label}）生产 ${n} 份${product}，售出 ${sold} 份，今日净现金流 ¥${l.profit}`,boss,null,l.id)
  if(s.cash>150){let amount=s.cash-120;boss.cash+=amount;s.cash-=amount}
  if(s.cash<15&&!sold){
   if(boss.cash>200&&chance(.4)){boss.cash-=80;s.cash+=80;log('经营',boss.name+' 追加投资 80 元',boss,null,l.id)}
   else{l.closed=true;for(let x of staff){x.job='待业';x.site=11}log('经营',l.name+' 因周转困难停业，工人离职',boss,null,l.id)}
  }
 }
 function report(kind,p,q,site,amount=0,force=false){
  if(q.dead||p.dead)return
  let witness=P.find(x=>x!==p&&x!==q&&!x.dead&&x.action!=='睡觉'&&x.inside===q.inside&&(q.inside!=null||Math.hypot(x.x-q.x,x.y-q.y)<55))
  amount=Math.min(amount,q.cash);q.cash-=amount;p.cash+=amount
  p.offense=w.t+1440;q.mood=Math.max(0,q.mood-14)
  const seen=kind!=='失窃'||!!witness
  // 只有当事人辨认出行为人时才改变观感，没人看见的失窃不自动锁定嫌疑人。
  if(seen){
   for(const observer of [q,witness].filter(Boolean)){
    const r=relation(observer,p)
    r.trust=Math.min(0,r.trust)-(observer===q?8:3)
    r.note=observer===q?'曾让我遭遇'+kind:'目睹了对方涉及的'+kind
    r.contact=w.t
   }
  }
  log('治安',p.name+' 对 '+q.name+' 造成'+kind+(amount?'损失 '+amount+' 元':''),p,q,site)
  let caller=witness&&chance(.45)?witness:q
  if(force||chance(seen?.85:.42)){
   w.cases.push({kind,site,t:w.t,suspect:p.id,victim:q.id,amount,seen,caller:caller.id})
   log('报警',caller.name+' 向警局报案 · '+B[site].name+'发生'+kind,caller,null,site)
  }
 }
 function entry(p){
  let id=p.at
  if(!houseId(id)||p.home===id||p.site===id||w.owners[id]===p.id||p.job==='警察'&&p.duty||S[id].stock[p.order]>0)return true
  let resident=P.find(q=>!q.dead&&q.home===id&&q.inside===id)||P[w.owners[id]]
  if(!resident||resident.dead)return false
  if(resident.id===p.partner||resident.parents.includes(p.id)||!distant(resident,p,w.t)&&resident.rel[p.id]?.trust>6&&chance(.7)){
   log('住房',resident.name+' 同意 '+p.name+' 进门做客',p,resident,id);return true
  }
  if(p.age<18||p.trait==='胆小'||chance(.35)){log('住房',p.name+' 在'+B[id].name+'门前被谢绝',p,resident,id);return false}
  report('闯入',p,resident,id)
  if(resident.inside===id){say(resident,'这里是我家，请你出去！',p);return false}
  p.due=w.t+10
  return true
 }
 function police(){
  // 多警力并发分流 + 超期积案自动归档，彻底消除单警车积案雪崩！
  if(w.t%30===0&&w.cases.length>15){
   w.cases=w.cases.filter((c,idx)=>idx===0||(w.t-(c.t||0))<2880)
  }
  if(w.t%15===0&&w.cases.length>1){
   const freeCops=P.filter(x=>!x.dead&&(x.job==='民警'||x.job==='警察')&&!x.duty&&!x.emergency&&x.id!==car.officer&&x.action!=='睡觉').slice(0,2)
   for(const cop of freeCops){
    if(w.cases.length<=1)break
    const extra=w.cases.splice(1,1)[0]
    if(!extra)break
    const p=P[extra.suspect],q=P[extra.victim]
    if(extra.seen&&p&&!p.dead&&q&&!q.dead&&chance(.75)){
     const amount=Math.min(p.cash||0,extra.amount||0)
     p.cash-=amount;q.cash+=amount
     log('出警',`🚓 派出所分流处警：${cop.name} 迅速核实「${extra.kind}」，依法警告 ${p.name}${amount?' 并追回 ¥'+amount:''}`,cop,p,extra.site)
    }else{
     log('出警',`🚓 派出所分流处警：${cop.name} 核查了「${extra.kind}」案并做好笔录归档`,cop,null,extra.site)
    }
   }
  }
  // 待命停在警局门口右侧专用停车位，严格位于行车道外侧（不再停在马路中央）
  const homeX=B[9].x+42,homeY=B[9].y+24
  const job=w.cases[0]
  if(car.state==='待命'){
   // 防止旧存档或漂移导致警车停在水池/草地/马路中央，待命时始终归位警局专用车位。
   if(Math.hypot(car.x-homeX,car.y-homeY)>8){car.x=homeX;car.y=homeY;delete car.path}
   if(!job)return
   let officer=P.find(x=>!x.dead&&(x.job==='警察'||x.job==='民警')&&!x.duty&&!x.emergency&&!x.mourning&&x.action!=='睡觉'&&!(x.hold>w.t))
   if(!officer)return
   officer.duty=true;car.officer=officer.id;car.state='返回警局取车'
   go(officer,9,w.t,'取车 · ');officer.due=w.t+1
  }
  let officer=P[car.officer]
  if(!officer||officer.dead||!officer.duty){
   if(officer)delete officer.duty
   car.x=homeX;car.y=homeY;car.state='待命';delete car.officer;delete car.path;return
  }
  if(car.state==='返回警局取车'){
   if(officer.inside!==9)return
   if(!job){delete officer.duty;delete car.officer;car.state='待命';car.x=homeX;car.y=homeY;return}
   if(job.site===9){
    car.state='现场调查';car.until=w.t+10;officer.at=9;officer.action='警局内核查案件'
    log('出警',officer.name+' 在警局值班室直接核查 '+job.kind,officer,null,9)
    return
   }
   car.path=route(car,B[job.site]);car.path.pop();car.state='出警中';officer.action='驾车出警';officer.inside=null
   log('出警',officer.name+' 驾驶警车前往'+(B[job.site]?.name||'事发地'),officer,null,9)
  }
  if(car.path?.length){
   let [x,y]=car.path[0],d=Math.hypot(car.x-x,car.y-y)
   if(d<=31){car.x=x;car.y=y;car.path.shift()}else{car.x+=31*(x-car.x)/d;car.y+=31*(y-car.y)/d}
   officer.x=car.x;officer.y=car.y
   return
  }
  if(car.state==='出警中'){
   // 精确停靠在目标建筑前的马路边（禁止驶入公园池塘或院落）
   const site=B[job.site]
   car.x=site.road.x;car.y=site.road.y+12
   officer.x=site.x;officer.y=site.y+26
   car.state='现场调查';car.until=w.t+22;officer.at=job.site;officer.action='询问当事人'
   log('出警',officer.name+' 抵达现场调查'+job.kind,officer,null,job.site)
  }else if(car.state==='现场调查'&&w.t>=car.until){
   let p=P[job.suspect],q=P[job.victim],found=job.seen&&chance(.8)&&!p.dead
   if(found){
    let amount=Math.min(p.cash,job.amount)
    p.cash-=amount;q.cash+=amount
    log('出警',officer.name+' 核实了'+job.kind+'，警告 '+p.name+'，追回 '+amount+' 元',officer,p,job.site)
   }else log('出警','证据不足，'+job.kind+'案暂未查清',officer,null,job.site)
   car.state='返程';car.path=route(car,B[9]);officer.action='返回警局';w.cases.shift()
  }else if(car.state==='返程'){
   officer.at=officer.inside=9;officer.due=w.t;delete officer.duty;delete car.officer
   car.state='待命';car.x=homeX;car.y=homeY;delete car.path
  }
 }
 function animalLife(){
  for(let a of w.animals){
   if(a.store)continue
   let owner=P[a.owner]
   if(owner?.dead){a.owner=null;owner=null}
   if(owner){a.x=owner.x+11;a.y=owner.y+2;a.at=owner.at;continue}
   let b=B[a.at]
   a.x=b.x+rand(73)-36;a.y=b.road.y+walkY+rand(9)-4
   let near=P.find(p=>!p.dead&&p.inside==null&&Math.hypot(p.x-a.x,p.y-a.y)<23)
   if(near&&chance(.007)&&!(near.bite>w.t)){
    near.bite=w.t+720;near.health=Math.max(1,near.health-42);near.ill='动物咬伤'
    log('健康',near.name+' 被'+a.type+'「'+a.name+'」咬伤',near)
   }
  }
 }
 function tick(){
  let t=w.t
  gov.tick()
  police()
  if(t%10===0)animalLife()
  if(t%60===0){
   for(let l of w.plots)if(!l.open&&t>=l.ready){
    l.open=true
    if(l.kind<3){
     w.owners[l.id]=l.owner
     const owner=P[l.owner]
     if(!owner.dead&&owner.home==null)owner.home=l.id
     if(owner.cash>=36){owner.cash-=36;S[l.id].cash+=36;log('住房',owner.name+' 预留36元添置家具',owner,null,l.id)}
    }
    log('建设',l.name+' 已竣工',P[l.owner],null,l.id)
   }
   if(t%1440===480)develop()
   if(t%1440===720){
    const usedAll=new Set(w.plots.map(x=>x.name))
    let pivoted=0,transferred=0
    for(let l of w.plots){
     industry(l)
     // 自主经营进化闭环：发现亏损或同类名扎堆时，老板主动改名跨行业转型（如木器厂→茶室/KTV/饭店/写字楼），或把店铺转让给其他居民！
     if(!l.open||l.kind<3||l.closed)continue
     const boss=P[l.owner]
     if(!boss||boss.dead)continue
     const isFactory=/厂$|烘焙厂|果干厂|木器厂|饲料厂|加工厂/.test(l.name)
     const losing=(l.profit??0)<0
     const ownerCount=w.plots.filter(x=>x.owner===boss.id).length
     if(transferred<2&&(ownerCount>=4||(losing&&chance(.15)))){
      const buyer=P.find(x=>!x.dead&&x.age>=20&&x.id!==boss.id&&!x.prison&&!IS_PUBLIC_ROLE(x.job)&&x.cash>=140&&w.plots.filter(pl=>pl.owner===x.id).length===0)
      if(buyer){
       const price=120
       buyer.cash-=price;boss.cash+=price
       const oldName=l.name
       l.owner=buyer.id;S[l.id].boss=buyer.id
       syncBossTitle(w,buyer);syncBossTitle(w,boss)
       const nextIk=pickScarceIndustry(w)
       const nextInd=getIndustry(nextIk)
       const newName=generateBrandName(nextIk,usedAll)
       l.industryKey=nextIk;l.name=newName;l.rating=78;l.complaints=[]
       if(B[l.id])B[l.id].name=newName
       if(S[l.id]){S[l.id].price=nextInd.defaultPrice;S[l.id].stock={}}
       transferred++
       log('经营',`🔄 店铺转让与焕新：${boss.name} 将「${oldName}」转让给 ${buyer.name}（¥${price}），新老板已升级为「${newName}」（${nextInd.label}）！`,buyer,boss,l.id)
       continue
      }
     }
     if(pivoted<3&&(losing||isFactory)&&chance(isFactory?.35:.22)){
      const oldName=l.name
      const nextIk=pickScarceIndustry(w)
      const nextInd=getIndustry(nextIk)
      const newName=generateBrandName(nextIk,usedAll)
      l.industryKey=nextIk;l.name=newName;l.rating=78;l.complaints=[]
      if(B[l.id])B[l.id].name=newName
      if(S[l.id]){S[l.id].price=nextInd.defaultPrice;S[l.id].stock={}}
      l.profit=0;pivoted++
      log('经营',`✨ 业态升级转型：${boss.name} 意识到「${oldName}」${losing?'持续亏损':'同质化严重'}，转型为「${newName}」（${nextInd.label}，客群：${nextInd.audienceLabel}）！`,boss,null,l.id)
     }
    }
    // 发现竞品痛点（低口碑/高价/排队）-> 有资金的居民主动在城里开出改良版竞品抢客！
    const painShop=w.plots.find(x=>x.open&&!x.closed&&x.kind>=3&&((x.rating??76)<58||(x.complaints?.length||0)>0))
    if(painShop&&chance(.35)){
     const challenger=P.find(x=>!x.dead&&x.age>=20&&!x.prison&&!IS_PUBLIC_ROLE(x.job)&&x.id!==painShop.owner&&(x.cash||0)>=420&&w.plots.filter(pl=>pl.owner===x.id).length<2)
     if(challenger){
      const ik=painShop.industryKey||inferIndustryKey(painShop.name,painShop.kind)
      const ind=getIndustry(ik)
      if(build(challenger,ind.baseKind,false,painShop.id,ik)){
       const nl=w.plots.at(-1)
       if(nl&&S[nl.id]){
        S[nl.id].price=Math.max(8,Math.round((S[painShop.id]?.price||ind.defaultPrice)*0.85))
        nl.rating=84
        log('经营',`⚔️ 发现痛点开店竞争：${challenger.name} 注意到「${painShop.name}」存在「${painShop.complaints?.[0]||'口碑偏低/价格偏贵'}」痛点，果断开出改良竞品「${nl.name}」（定价 ¥${S[nl.id].price}）！`,challenger,P[painShop.owner],nl.id)
       }
      }
     }
    }
    if(pivoted>0||transferred>0)townMap(w.plots)
    // 基础大店（超市/餐厅/农场/酒店/酒吧/咖啡馆/健身房/宠物店）超额公账自动向真正老板分红 + 缴企业所得税，并同步头衔
    for(const sid of [0,3,4,5,6,42,45,46,47,49]){
     const sh=S[sid];if(!sh||sh.boss==null)continue
     const boss=P[sh.boss];if(!boss||boss.dead||IS_PUBLIC_ROLE(boss.job))continue
     syncBossTitle(w,boss)
     if(sh.cash>420){
      const surplus=sh.cash-350
      const tax=Math.round(surplus*0.12)
      const div=Math.round(surplus*0.48)
      sh.cash-=tax+div
      if(S[53])S[53].cash+=tax
      boss.cash+=div
     }
    }
    if(S[49].stock.宠物粮==null)S[49].stock.宠物粮=0
    if(S[49].stock.宠物粮<4&&!w.plots.some(l=>l.kind===6&&l.open&&!l.closed)&&S[49].cash>=42){S[49].stock.宠物粮+=6;S[49].cash-=42}
    for(let a of w.animals){
     const owner=P[a.owner]
     if(owner&&!owner.dead&&owner.cash>=10&&S[49].stock.宠物粮>0){S[49].stock.宠物粮--;owner.cash-=10;S[49].cash+=10;owner.mood=Math.min(100,owner.mood+5);log('宠物',owner.name+' 买粮喂养了'+a.name,owner,null,49)}
    }
   }
   if(t%1440===0)housing()
  }
 }
 return {tick,report,entry,build,industry,housing}
}
