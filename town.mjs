import {buildings as B,roads as R,walkY,projects,items,baseCount,route,townMap,houseId,reserve,distant,east,south} from './public/world.mjs'
import {educate,civic} from './civic.mjs'
import {boxHitsRoad,hitsWorldInfra,footprintOfBuilding} from './world_engine.mjs'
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
 w.animals=['豆包','阿福','糯米','芝麻','小黄','年糕','奶糖','橘子'].map((name,i)=>{
  const at=[11,0,7,43,49,49,49,49][i],b=B[at]
  return {name,type:i%2?'猫':'狗',at,x:b.x+i*3,y:b.road.y+walkY,store:i>=4,owner:null}
 })
 w.cases=[];w.car={x:B[9].x+28,y:B[9].y+31,state:'待命'}
}
export function town(w,log,say,go,trade,relation){
 const P=w.people,S=w.shops,car=w.car,gov=civic(w,log)
 function build(p,kind,divine=false,origin=null){
  let spec=divine&&kind===-1?{title:"新路口",price:0}:projects[kind]
  if(!spec||p.dead||p.age<18||!divine&&(p.cash<spec.price||w.plots.some(l=>l.owner===p.id&&!l.open)))return false
  let options=[]
  const minX=east(-640),maxX=east(1880),minY=south(-460),maxY=south(1420)
  const coreMinX=east(0),coreMaxX=east(1170),coreMinY=south(80),coreMaxY=south(960)
  for(let root of B){
   let x=root.x,y=root.road.y
   for(let [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    if(!divine&&(dx<0&&x>coreMinX||dx>0&&x<coreMaxX||dy<0&&y>coreMinY||dy>0&&y<coreMaxY))continue
    let u=x+dx*(210+rand(60))+rand(25)-12,v=y+dy*(210+rand(60))+rand(37)-18
    if(Math.abs(u-740)<130||(x-740)*(u-740)<0||u<minX||u>maxX||v<minY||v>maxY)continue
    if(B.some(b=>Math.abs(b.x-u)<168&&Math.abs(b.road.y-v)<160))continue
    const candBox=footprintOfBuilding({x:u,y:v-62,road:{y:v}},12)
    if(boxHitsRoad(candBox,R,26)||hitsWorldInfra(candBox,w,28))continue
    options.push({x:u,y:v,from:root.id})
   }
  }
  if(!options.length)return false
  let local=options.filter(x=>x.from===origin)
  let id=B.length,lot={...pick(local.length?local:options),id,owner:p.id,kind,name:p.name+'的'+spec.title,depth:47+rand(14),ready:w.t+360+rand(240),cost:spec.price}
  if(divine){
   lot.cost=0;lot.ready=lot.approval=w.t;lot.open=true
   if(kind===-1)lot.name='新路口 '+id
   else if(kind<3)w.owners[id]=p.id
   if(kind>=0&&kind<3&&p.home==null)p.home=id
   w.plots.push(lot);S.push({cash:spec.product?100:0,stock:{},boss:kind===-1?null:p.id});townMap(w.plots)
   log('建设','上帝沿'+B[lot.from].name+'外侧建成了'+lot.name,null,null,id)
   return true
  }
  p.cash-=spec.price
  lot.approval=w.t+gov.approve(p)
  lot.ready+=lot.approval-w.t
  let seed=spec.product?100:0,workers=P.filter(x=>!x.dead&&x.job==='维修工')
  let wages=workers.length?Math.floor((spec.price-seed)*.35/workers.length):0
  for(let x of workers)x.cash+=wages
  S[53].cash+=spec.price-seed-wages*workers.length
  w.plots.push(lot);S.push({cash:seed,stock:{},boss:p.id})
  townMap(w.plots)
  log('建设',p.name+' 支付 '+spec.price+' 元，沿'+B[lot.from].name+'外侧开路建设'+spec.title,p,null,id)
  return true
 }
 function develop(){
  let investors=P.filter(p=>!p.dead&&p.age>=18&&p.cash>=300&&!w.plots.some(x=>x.owner===p.id&&!x.closed))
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
  let s=S[l.id],spec=projects[l.kind],boss=P[l.owner]
  if(l.closed||!l.open||!spec?.product)return
  if(boss.dead){
   let heir=P.find(p=>!p.dead&&p.site===l.id)||P.find(p=>!p.dead&&p.age>=18)
   if(!heir)return
   s.boss=l.owner=heir.id;boss=heir
  }
  let staff=P.filter(p=>!p.dead&&p.site===l.id)
  if(staff.length<1&&s.cash>85&&(s.stock[spec.product]||0)<5){
   let skill=l.kind===3?'烹饪':l.kind===4?'农业':'机械'
   let recruit=P.filter(p=>!p.dead&&p.age>=18&&p.job==='待业'&&p!==boss).sort((a,b)=>(b.skills[skill]||0)-(a.skills[skill]||0))[0]
   if(recruit){
    recruit.job=spec.title+'工人';recruit.site=l.id;staff.push(recruit)
    log('招工',boss.name+' 雇用了 '+recruit.name+'，日薪 32 元',boss,recruit,l.id)
   }
  }
  let start=s.cash,product=spec.product
  let fees=Math.min(7,s.cash);s.cash-=fees;S[8].cash+=fees
  for(let x of staff){
   if(s.cash<32){x.site=11;x.job='待业';log('招工',x.name+' 因工厂无力发薪离职',x,boss,l.id);continue}
   s.cash-=32;x.cash+=32
  }
  let n=0
  for(let j=0;j<3+staff.length*6&&(s.stock[product]||0)<22;j++){
   for(let a of spec.inputs)if(!s.stock[a]){
    let src=[4,5,0].find(i=>S[i].stock[a]>0)
    if(src!=null&&trade(S[src],s,a,1,Math.ceil(items[a]*.7)))l.source=B[src].name
   }
   if(!spec.inputs.every(a=>s.stock[a]))break
   for(let a of spec.inputs)s.stock[a]--
   s.stock[product]=(s.stock[product]||0)+2;n+=2
  }
  let sold=0,buyers=[]
  let outlets=product==='宠物粮'?[49]:product==='家具'?[...w.plots.filter(x=>x.kind>=0&&x.kind<3&&x.open).map(x=>x.id),0]:[45,0]
  for(let to of outlets){
   let buyer=S[to],price=Math.floor(items[product]*.8)
   let count=Math.max(0,Math.min(s.stock[product]||0,(to>=baseCount?1:to===45?9:20)-(buyer.stock[product]||0),Math.floor(buyer.cash/price)))
   if(count&&trade(s,buyer,product,count,price)){sold+=count;buyers.push(B[to].name)}
  }
  l.profit=s.cash-start;l.total=(l.total||0)+l.profit;l.buyer=buyers.join('、')||'等待订单'
  log('经营',l.name+' 生产'+n+'份'+product+'，售出'+sold+'份，今日净现金流 '+l.profit+' 元',boss,null,l.id)
  if(s.cash>130){let amount=s.cash-110;boss.cash+=amount;s.cash-=amount}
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
  const homeX=B[9].x+28,homeY=B[9].road.y-12
  const job=w.cases[0]
  if(car.state==='待命'){
   // 防止旧存档或漂移导致警车停在水池/草地/建筑里，待命时始终归位警局门前路边。
   if(Math.hypot(car.x-homeX,car.y-homeY)>18){car.x=homeX;car.y=homeY;delete car.path}
   if(!job)return
   let officer=P.find(x=>!x.dead&&x.job==='警察'&&!x.duty&&!x.emergency&&!x.mourning&&x.action!=='睡觉'&&!(x.hold>w.t))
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
   car.path=route(car,B[job.site]);car.path.pop();car.state='出警中';officer.action='驾车出警';officer.inside=null
   log('出警',officer.name+' 驾驶警车前往'+B[job.site],officer,null,9)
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
    for(let l of w.plots)industry(l)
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
