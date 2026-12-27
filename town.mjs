import {personality} from './observation.mjs'
import {freeLots,buildings as B,roads as R,walkRoute,wallAt,walkable,doorPoint,walkY,projects,items,baseCount,sceneRoute,route,townMap,houseId,reserve,distant,east,south} from './public/world.mjs'
import {educate,civic} from './civic.mjs'
import {policyFactor,classifyZone,evaluateLocationScore,hitsWorldInfra,footprintOfBuilding} from './world_engine.mjs'
import {INDUSTRY_KEYS,getIndustry,inferIndustryKey,generateBrandName,pickScarceIndustry,scoreCustomerFit,industryOpen} from './industries.mjs'
const rand=n=>Math.floor(Math.random()*n),pick=a=>a[rand(a.length)],chance=n=>Math.random()<n
Object.assign(items,{牛肉:9,猪肉:7,五金工具:38})
export function populate(w,fresh=false){
 w.plots??=[]
 townMap(w.plots,w.skyIslands)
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
 w.cases=[];w.car={x:B[9].road.x,y:B[9].road.y,state:'待命'}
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
export function town(w,log,say,go,trade,relation,advanceVehicle,observe){
 const P=w.people,S=w.shops,car=w.car,gov=civic(w,log)
 function findRetailOffer(p,lot,minute=w.t%1440){
  const ind=getIndustry(lot.industryKey||inferIndustryKey(lot.name,lot.kind))
  if(!ind.retail)return null
  const shop=S[lot.id]
  if(!shop||!lot.open||lot.closed||!industryOpen(w,minute,ind)||!shop.stock[ind.product])return false
  if(ind.retail==='clothing'&&ind.styles.every(([,color])=>p.wardrobe?.includes(color)))return false
  if(ind.retail==='tool'&&p.bag?.五金工具)return false
  const fee=Math.max(1,Math.round(shop.price||ind.defaultPrice))
  if(ind.retail==='meal'?p.cash<fee:p.cash<fee+reserve(p))return false
  return {product:ind.product,fee}
 }
 function settleRetail(p,lot,offer){
  if(!offer||p.inside!==lot?.id||p.id===lot.owner||p.site===lot.id)return false
  const quote=findRetailOffer(p,lot)
  if(!quote||quote.product!==offer.product||quote.fee>offer.fee)return false
  const shop=S[lot.id],ind=getIndustry(lot.industryKey||inferIndustryKey(lot.name,lot.kind))
  p.cash-=quote.fee;shop.cash+=quote.fee;shop.stock[quote.product]--
  const day=Math.floor(w.t/1440)
  if(lot.salesDay!==day){lot.salesDay=day;lot.salesCount=0;lot.revenueToday=0}
  lot.salesCount=(lot.salesCount||0)+1;lot.revenueToday=(lot.revenueToday||0)+quote.fee
  lot.visitorsToday=(lot.visitorsToday||0)+1
  let action
  if(ind.retail==='meal'){
   p.food=Math.min(100,p.food+35)
   action='吃'+quote.product
  }else if(ind.retail==='clothing'){
   const [name,color]=ind.styles.find(([,v])=>!p.wardrobe?.includes(v))
   p.wardrobe??=[];p.wardrobe.push(color);p.wardrobeShift=p.wardrobe.length-1-day
   p.outfitStyle=name
   p.motion={kind:'carry',until:w.t+40}
   action='选购'+name
  }else{
   p.bag.五金工具=1
   p.motion={kind:'carry',until:w.t+40}
   action='购买五金工具'
  }
  log('交易',p.name+' 在'+lot.name+action+'，消费'+quote.fee+'元',p,null,lot.id)
  return action
 }
 function prepareRetail(l,shop,ind,boss){
  const minute=w.t%1440,day=Math.floor(w.t/1440)
  if(minute<ind.hours[0]-60||minute>=ind.hours[1])return
  const job=ind.job
  let worker=P.find(p=>p.site===l.id&&p.job===job&&!p.dead&&!(p.prison?.until>w.t))
  // ponytail: 每家微型门店至多招一人，销售足以负担工资时才招工。
  if(!worker&&shop.cash>=135&&l.salesCount>0){
   worker=P.filter(p=>p!==boss&&!p.dead&&p.age>=18&&p.age<66&&p.job==='待业'&&!(p.prison?.until>w.t))
    .sort((a,b)=>(b.skills?.[ind.skill]||0)-(a.skills?.[ind.skill]||0))[0]
   if(worker){worker.job=job;worker.site=l.id;log('招工',l.name+' 雇用 '+worker.name+' 担任'+job,worker,boss,l.id)}
  }
  if(worker?.inside===l.id&&worker.paid!==day&&shop.cash>=24){
   shop.cash-=24;worker.cash+=24;worker.paid=day
   worker.skills??={};worker.skills[ind.skill]=Math.min(100,(worker.skills[ind.skill]||0)+1)
   log('交易',worker.name+' 领取日薪 ¥24',worker,boss,l.id)
  }
  const limit=ind.retail==='tool'?5:ind.retail==='meal'?6:4
  const stock=shop.stock,count=Math.min(2,limit-(stock[ind.product]||0))
  if(count<=0)return
  // 缺料逐项向城内实物库存采购，库存和现金都走同一转账函数。
  for(const item of ind.inputs){
   const suppliers=[4,5,0,6,...w.plots.filter(p=>p.open&&!p.closed&&p.id!==l.id).map(p=>p.id)]
   const source=suppliers.find(id=>S[id]?.stock?.[item]>0)
   if(!stock[item]){
    const price=Math.max(1,Math.floor((items[item]||8)*.75))
    const units=Math.min(count,Math.floor(shop.cash/price))
    if(units<=0)continue
    if(source!=null){
     if(trade(S[source],shop,item,Math.min(units,S[source].stock[item]),price))l.source=B[source]?.name
    }else if(['牛肉','猪肉','衣物','钢材'].includes(item)){
     shop.cash-=units*price
     stock[item]=units
     w.retailImports=(w.retailImports||0)+units*price
     l.source='城际批发'
     log('交易',l.name+' 向城际批发采购 '+units+' 份'+item+'，支付 ¥'+units*price,boss,null,l.id)
    }
   }
  }
  const made=Math.min(count,...ind.inputs.map(item=>stock[item]||0))
  if(!made)return
  for(const item of ind.inputs)stock[item]-=made
  stock[ind.product]=(stock[ind.product]||0)+made
  log('生产',(worker?.inside===l.id?worker.name:boss.name)+' 准备了 '+made+' 份'+ind.product,worker?.inside===l.id?worker:boss,null,l.id)
 }
 // 先比较地块，再按行业竞争和实际税率估算净收益。资金不足的方案不参与排序。
 function chooseSite(p,kind=null,key=null,target=null,divine=false,district=null){
  const options=freeLots(w.plots,4+(w.skyIslands?.length||0))
  if(kind==null)options.push(...w.plots.filter(l=>l.closed&&l.open&&l.kind>=3))
  const keys=kind!=null&&kind<3?[null]:key?INDUSTRY_KEYS.filter(k=>k===key):INDUSTRY_KEYS
  let best
  for(const cell of options){
   if(target!=null&&cell.island!==target)continue
   if(!cell.closed&&hitsWorldInfra(footprintOfBuilding(cell),w,14,district?.id))continue
   const competitors=new Map()
   for(const l of w.plots)if(!l.closed&&l.kind>=3&&Math.hypot(l.x-cell.x,l.y-cell.y)<820)
    competitors.set(l.industryKey,(competitors.get(l.industryKey)||0)+1)
   const {flow,rent,tax}=evaluateLocationScore(cell.x,cell.y,'',w)
   for(const ik of keys){
    const ind=ik&&getIndustry(ik),k=kind??ind.baseKind
    if(!key&&ind&&ind.baseKind!==k)continue
    const cost=cell.closed?135:projects[k]?.price||0
    if(!divine&&p.cash<cost)continue
    const zone=ind?classifyZone(k,ik):'residential'
    const same=competitors.get(ik)||0
    const income=(24+flow*(ind?.mode==='factory'?.18:.65))*(cell.zone===zone?1.55:1)*(1-tax)/(1+same*.55)
    const policy=policyFactor(w,zone)
    const score=district?-Math.hypot(cell.x-district.x,cell.y-district.y):income*policy-rent-cost/40+(cell.closed?6:0)+(cell.island>=4?5:0)
    if(!best||best.score<score)best={cell,ik,k,score,flow,rent,tax,same,policy}
   }
  }
  return best
 }
 function build(p,kind,divine=false,origin=null,customIndustryKey=null,target=null,contract=null){
  let spec=divine&&kind===-1?{title:"新路口",price:0}:projects[kind]
  if(!spec||p.dead||p.age<18||(kind>=3&&IS_PUBLIC_ROLE(p.job))||!divine&&(p.cash<spec.price||w.plots.some(l=>l.owner===p.id&&!l.open)))return false
  const district=contract?.districtId?w.districts.find(d=>d.id===contract.districtId):null
  const decision=chooseSite(p,kind,customIndustryKey,target,divine,district)
  if(!decision)return false
  const {cell,ik:preIndustryKey,...assessment}=decision
  const chosen={...cell,assessment,from:B.find(b=>b.island===cell.island)?.id??origin??11}
  let id=B.length
  const usedNames=new Set((w.plots||[]).map(x=>x.name))
  const industryKey=preIndustryKey
  const ind=industryKey?getIndustry(industryKey):null
  const chosenName=kind===-1?'新路口 '+id:(kind<3?pickDiverseName(kind,usedNames):generateBrandName(industryKey,usedNames))
  let lot={...chosen,id,owner:p.id,kind,name:chosenName,industryKey,rating:kind>=3?76:undefined,complaints:kind>=3?[]:undefined,visitorsToday:0,depth:47+rand(14),ready:w.t+360+rand(240),cost:spec.price}
  if(contract){
   Object.assign(lot,{name:contract.title,cost:contract.budget,approval:w.t,open:false,state:'开垦清场',
    progress:0,need:{...contract.need},delivered:{}})
   w.plots.push(lot)
   S.push({cash:0,stock:{},boss:p.id,price:ind?.defaultPrice})
   townMap(w.plots,w.skyIslands)
   return true
  }
  if(divine){
   lot.cost=0;lot.ready=lot.approval=w.t;lot.open=true
   if(kind===-1)lot.name='新路口 '+id
   else if(kind<3)w.owners[id]=p.id
   if(kind>=0&&kind<3&&p.home==null)p.home=id
   w.plots.push(lot);S.push({cash:kind>=3?120:0,stock:{},boss:kind===-1?null:p.id,price:ind?.defaultPrice});townMap(w.plots,w.skyIslands)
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
  townMap(w.plots,w.skyIslands)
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
  if(ind.retail)prepareRetail(l,s,ind,boss)

  // === A) 垂直服务业 / 浪漫休闲 / 丽人 / 艺术 / 写字楼 ===
  if(ind.mode==='service'||ind.retail){
   // 严禁服务业误存任何工厂物料库存
   if(!ind.retail)for(const fk of ['面包','果干','宠物粮','原煤','钢材','建材','家具'])delete s.stock[fk]
   const actual=l.salesDay===Math.floor(w.t/1440)?l.salesCount||0:0
   const revenue=actual?l.revenueToday||0:0
   const crowded=P.filter(p=>!p.dead&&p.queueFor===l.id).length>=2
   if(crowded&&chance(.45)){
    l.rating=Math.max(25,l.rating-4)
    const msg='顾客在门外等待，当前服务人手不足'
    if(!l.complaints.includes(msg))l.complaints.unshift(msg)
   }else if(actual&&l.rating<92&&chance(.35))l.rating=Math.min(96,l.rating+2)
   if(l.complaints.length>4)l.complaints.length=4
   const upkeep=Math.min(s.cash,ind.upkeep)
   s.cash-=upkeep
   l.profit=revenue-upkeep
   l.total=(l.total||0)+l.profit
   l.source??=ind.label+' · '+ind.services[0]
   l.buyer=ind.audienceLabel
   l.hotBuzz=Math.max(0,(l.hotBuzz||0)-2)
   l.visitorsToday=0
   log('经营',l.name+'（'+ind.label+'）到店成交 '+actual+' 笔，实收 ¥'+revenue+'，支出 ¥'+upkeep,boss,null,l.id)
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
   let skill=ind.skill||(ind.key==='bakery'?'烹饪':ind.key==='dried_fruit'?'农业':'机械')
   let recruit=P.filter(p=>!p.dead&&p.age>=18&&p.job==='待业'&&p!==boss).sort((a,b)=>(b.skills[skill]||0)-(a.skills[skill]||0))[0]
   if(recruit){
    recruit.job=ind.job||ind.label+'技工';recruit.site=l.id;staff.push(recruit)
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
   if(count&&trade(s,buyer,product,count,price)){
    sold+=count
    const day=Math.floor(w.t/1440)
    if(l.supplyDay!==day){l.supplyDay=day;l.supplySold=0;l.supplyRevenue=0}
    l.supplySold+=count;l.supplyRevenue+=count*price
    buyers.push(B[to]?.name||'下游客户')}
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
  const event=observe?.start('治安',seen?p.name+'涉及'+kind:q.name+'发现失窃',site,seen?q:null,seen?[p,q]:[])
  if(!seen)observe?.evidence(q,event,'亲历')
  if(seen && witness){
   const r=relation(witness,p)
   r.fear=Math.min(100,(r.fear??0)+8)
   r.witnessed=(r.witnessed??0)+1
  }
  let caller=witness&&chance((personality(witness).规则意识??50)/100)?witness:q
  if(force||chance(seen?.85:.42)){
   w.cases.push({kind,site,t:w.t,suspect:p.id,victim:q.id,amount,seen,caller:caller.id,eventId:event?.id})
   observe?.record(event,caller,'向警局报案')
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
    const idx=w.cases.findIndex((c,i)=>i>0&&!c.plate)
    if(idx<0)break
    const extra=w.cases.splice(idx,1)[0]
    if(!extra)break
    observe?.record(observe.eventById.get(extra.eventId),cop,'派出所核查归档')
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
  const homeX=B[9].road.x,homeY=B[9].road.y
  const job=w.cases[0]
  if(car.state==='待命'){
   // 防止旧存档或漂移导致警车停在水池/草地/马路中央，待命时始终归位警局专用车位。
   if(Math.hypot(car.x-homeX,car.y-homeY)>0){car.x=homeX;car.y=homeY;delete car.path}
   if(!job&&w.t%360!==0)return
   let officer=P.filter(x=>!x.dead&&(x.job==='警察'||x.job==='民警')&&!x.duty&&!x.emergency&&!x.mourning&&!x.journey&&!x.escortRole&&!(x.prison?.until>w.t)&&x.action!=='睡觉'&&!(x.hold>w.t))
    .sort((a,b)=>Math.hypot(a.x-homeX,a.y-homeY)-Math.hypot(b.x-homeX,b.y-homeY))[0]
   if(!officer)return
   officer.duty=true;car.officer=officer.id;car.state='返回警局取车'
   go(officer,9,w.t,'取车 · ');officer.due=w.t+1
  }
  let officer=P[car.officer]
  car.driverId=car.officer;car.driver=officer?.name
  if(!officer||officer.dead||!officer.duty){
   if(officer)delete officer.duty
   car.x=homeX;car.y=homeY;car.state='待命';delete car.officer;delete car.driver;delete car.driverId;delete car.purpose;delete car.dest;delete car.origin;delete car.path;return
  }
  if(car.state==='返回警局取车'){
   if(officer.inside!==9){
    if(!officer.path?.length||officer.dest!==9){
     delete officer.journey;delete officer.commandTrip;delete officer.sheltered
     go(officer,9,w.t,'取车 · ')
    }
    return
   }
   if(!job){
    car.dest=pick([0,7,11,42]);car.origin=9;car.purpose='街面巡逻'
    car.path=route(car,B[car.dest]).slice(0,-1);car.state='巡逻中'
    officer.action='驾车巡逻';officer.inside=null;officer.x=car.x;officer.y=car.y
   }
  }
  if(car.state==='出警中'&&!car.path?.length&&job){
   const target=job.plate?sceneRoute(car,job.x,job.y).at(-1):[B[job.site].road.x,B[job.site].road.y]
   if(target&&Math.hypot(car.x-target[0],car.y-target[1])>2)car.state='巡逻中'
  }
  if(!job&&['出警中','现场调查'].includes(car.state)){
   car.state='返程';car.path=route(car,B[9]).slice(0,-1)
  }
  if(job&&(car.state==='返回警局取车'||car.state==='巡逻中'||car.state==='返程')){
   if(job.site===9&&!job.plate&&officer.inside===9){
    car.state='现场调查';car.until=w.t+10;officer.at=9;officer.action='警局内核查案件'
    log('出警',officer.name+' 在警局值班室直接核查 '+job.kind,officer,null,9)
    return
   }
   car.origin=officer.inside===9?9:null;car.dest=job.plate?null:job.site;car.purpose=job.kind
   car.path=job.plate?sceneRoute(car,job.x,job.y):route(car,B[job.site]).slice(0,-1)
   if(!car.path.length)return
   car.state='出警中';officer.action='驾车出警';officer.inside=null
   log('出警',officer.name+' 驾驶警车前往'+(job.plate?'事故路段':B[job.site]?.name||'事发地'),officer,null,9)
  }
  if(car.path?.length){
   advanceVehicle(car,31,true)
   officer.x=car.x;officer.y=car.y
   return
  }
  if(car.state==='巡逻中'){
   car.origin=car.dest;car.dest=9;car.path=route(car,B[9]).slice(0,-1)
   car.state='返程';officer.action='巡逻返程';return
  }
  if(car.state==='出警中'){
   // 精确停靠在目标建筑前的马路边（禁止驶入公园池塘或院落）
   officer.x=car.x;officer.y=car.y;officer.motion={kind:'exit',until:w.t+2}
   car.state='现场调查';car.until=w.t+22;officer.at=job.site;officer.action=job.plate?'疏导交通并勘查现场':'询问当事人'
   log('出警',officer.name+' 抵达现场调查'+job.kind,officer,null,job.site)
  }else if(car.state==='现场调查'&&w.t>=car.until){
   let p=P[job.suspect],q=P[job.victim],found=job.seen&&p&&q&&chance(.8)&&!p.dead
   if(job.plate){
    log('出警',officer.name+' 完成'+job.kind+'现场勘查、登记车牌 '+job.plate+' 并恢复通行',officer,q,job.site)
   }else if(found){
    let amount=Math.min(p.cash,job.amount)
    p.cash-=amount;q.cash+=amount
    log('出警',officer.name+' 核实了'+job.kind+'，警告 '+p.name+'，追回 '+amount+' 元',officer,p,job.site)
   }else log('出警','证据不足，'+job.kind+'案暂未查清',officer,null,job.site)
   car.origin=job.site;car.dest=9;car.path=route(car,B[9]).slice(0,-1);if(!car.path.length)return;car.state='返程';officer.action='返回警局';observe?.record(observe.eventById.get(job.eventId),officer,'调查完毕');w.cases.shift()
  }else if(car.state==='返程'){
   officer.at=officer.inside=9;officer.due=w.t;delete officer.duty;delete car.officer;delete car.driver;delete car.driverId;delete car.purpose;delete car.dest;delete car.origin
   officer.motion={kind:'exit',until:w.t+2}
   car.state='待命';car.x=homeX;car.y=homeY;delete car.path
  }
 }
 function animalLife(){
  for(let a of w.animals){
   if(a.store)continue
   let owner=P[a.owner]
   if(owner?.dead){a.owner=null;owner=null}
   const b=B[owner?.at??a.at]||B[7]
   if(!walkable(a.x,a.y)||wallAt(a.x,a.y)){
    ;[a.x,a.y]=doorPoint(b,56);delete a.path
   }
   if(owner){
    a.at=owner.at
    if(owner.inside!=null){[a.x,a.y]=doorPoint(b,56);continue}
    const d=Math.hypot(owner.x-a.x,owner.y-a.y)
    if(d<13)continue
    if(d<90&&walkable(owner.x,owner.y))a.path=[[owner.x,owner.y]]
    else if(!a.path?.length)a.path=walkRoute(a,b)
   }else if(!a.path?.length){
    const home=doorPoint(b,56)
    if(Math.hypot(a.x-home[0],a.y-home[1])>110)a.path=walkRoute(a,b)
    else{
     const target=[home[0]+rand(121)-60,home[1]+rand(121)-60]
     if(walkable(...target)&&!wallAt(...target))a.path=[target]
    }
   }
   if(a.path?.length){
    const [x,y]=a.path[0],dx=x-a.x,dy=y-a.y,d=Math.hypot(dx,dy),k=Math.min(1,(owner?17:6)/(d||1))
    const u=a.x+dx*k,v=a.y+dy*k
    if(walkable(u,v)&&!wallAt(u,v)){
     a.x=u;a.y=v
     if(k===1)a.path.shift()
    }else delete a.path
   }
   if(owner||w.t%10)continue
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
  animalLife()
  if(t%60===0){
   for(let l of w.plots)if(!l.open&&!l.need&&t>=l.ready){
    l.open=true
    if(l.kind<3){
     w.owners[l.id]=l.owner
     const owner=P[l.owner]
     if(!owner.dead&&owner.home==null)owner.home=l.id
     if(owner.cash>=36){owner.cash-=36;S[l.id].cash+=36;log('住房',owner.name+' 预留36元添置家具',owner,null,l.id)}
    }
    log('建设',l.name+' 已竣工',P[l.owner],null,l.id)
   }
   if(t%1440!==720){
    for(const lot of w.plots){
     const ind=lot.industryKey&&getIndustry(lot.industryKey)
     const boss=P[lot.owner]
     if(ind?.retail&&lot.open&&!lot.closed&&boss&&!boss.dead&&!(boss.prison?.until>t)&&S[lot.id]){
      prepareRetail(lot,S[lot.id],ind,boss)
     }
    }
   }
   if(t%1440===480)develop()
   if(t%1440===720){
    const usedAll=new Set(w.plots.map(x=>x.name))
    let pivoted=0,transferred=0
    for(let l of w.plots){
     if(l.open&&!l.closed&&l.kind>=3&&l.assessment){
      const rent=Math.min(S[l.id].cash,l.assessment.rent)
      S[l.id].cash-=rent;S[53].cash+=rent
     }
     industry(l)
     // 自主经营进化闭环：发现亏损或同类名扎堆时，老板主动改名跨行业转型（如木器厂→茶室/KTV/饭店/写字楼），或把店铺转让给其他居民！
     if(!l.open||l.kind<3||l.closed)continue
     const boss=P[l.owner]
     if(!boss||boss.dead)continue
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
       const nextIk=pickScarceIndustry(w,getIndustry(l.industryKey).mode)
       const nextInd=getIndustry(nextIk)
       const newName=generateBrandName(nextIk,usedAll)
       l.industryKey=nextIk;l.name=newName;l.rating=78;l.complaints=[];l.salesDay=null;l.supplyDay=null;l.source=null;l.buyer=null
       if(B[l.id])B[l.id].name=newName
       if(S[l.id]){S[l.id].price=nextInd.defaultPrice;S[l.id].stock={}}
       transferred++
       log('经营',`🔄 店铺转让与焕新：${boss.name} 将「${oldName}」转让给 ${buyer.name}（¥${price}），新老板已升级为「${newName}」（${nextInd.label}）！`,buyer,boss,l.id)
       continue
      }
     }
     if(pivoted<3&&losing&&t-(l.ready||0)>=4320&&chance(.22)){
      const oldName=l.name
      const nextIk=pickScarceIndustry(w,getIndustry(l.industryKey).mode)
      const nextInd=getIndustry(nextIk)
      const newName=generateBrandName(nextIk,usedAll)
      l.industryKey=nextIk;l.name=newName;l.rating=78;l.complaints=[];l.salesDay=null;l.supplyDay=null;l.source=null;l.buyer=null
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
    if(pivoted>0||transferred>0)townMap(w.plots,w.skyIslands)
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
 return {tick,report,entry,build,industry,housing,chooseSite,findRetailOffer,settleRetail}
}
