import {outings} from './activities.mjs'
import {appearance,fabrics} from './public/resident.mjs'
import {decree,response} from './divine.mjs'
import {buildings as B,items,jobs,work,roles,weather,windDirs,diurnalTemp,walkRoute,sidewalk,doorPoint,walkX,walkY,outdoors,baseCount,townMap,crossing,near as canTalk,affordable,reserve,distant,friends,seasonOf,seasonWeather,isWeekend} from './public/world.mjs'
import {reflect,support,ensureEmotions,feel,decayEmotions,topEmotion} from './life.mjs'
import {cityOS,ensureCityOS} from './cityos.mjs'
import {transitSystem,ensureTransit} from './transit.mjs'
import {worldEngine,ensureWorldEngine} from './world_engine.mjs'
import {videoSystem,ensureVideos,publishVideo} from './videos.mjs'
import {lifeEvents,ensureLifeState,settleInheritance,executeAgentTool} from './life_events.mjs'
import {societySystem} from './society.mjs'
import {getIndustry,inferIndustryKey,scoreCustomerFit} from './industries.mjs'
import {calendar,remember,working} from './agenda.mjs'
import {educate} from './civic.mjs'
import {traffic} from './traffic.mjs'
import {town,populate} from './town.mjs'
const here=(p,id)=>p.inside===id||p.inside==null&&!p.path&&p.at===id&&outdoors.includes(id)
const pick=a=>a[Math.floor(Math.random()*a.length)],rand=n=>Math.floor(Math.random()*n),chance=n=>Math.random()<n
const clamp=x=>Math.max(0,Math.min(100,x))
const dinnerDishes=[
 {name:'鲜鱼蔬菜汤',use:{鲜鱼:1,蔬菜:1},food:50,mood:5},
 {name:'鸡蛋面饼',use:{面粉:1,鸡蛋:1},food:46,mood:5},
 {name:'蔬菜煎蛋',use:{蔬菜:1,鸡蛋:1},food:42,mood:5},
 {name:'香煎鲜鱼',use:{鲜鱼:1},food:40,mood:4},
 {name:'清炒蔬菜',use:{蔬菜:1},food:32,mood:4},
 {name:'面饼',use:{面粉:1},food:30,mood:3},
 {name:'煮鸡蛋',use:{鸡蛋:1},food:24,mood:3},
];
const workLabels=[['医生','坐诊'],['超市','整理货架'],['农场','田间劳作'],['厨师','后厨备餐'],['餐厅','后厨备餐'],['教师','备课'],['警察','值班记录'],['银行','核对账目'],['工坊','打磨家具'],['工匠','打磨家具'],['调酒','调酒'],['酒吧','调酒']];
const workLabel=job=>(workLabels.find(([key])=>String(job).includes(key))||[])[1]||'';
const traits=['好奇','热心','孤僻','敏锐','乐观','内向','急躁','勤奋','浪漫','贪心','随和','胆小','沉稳','风趣','执着','洒脱','细腻','倔强','豁达','爱琢磨','慢热','果断']
const surPool='林陈周沈顾苏李江唐陆温宋许白叶程赵夏梁韩谢齐孙方王秦杨何徐钟罗刘郑萧熊蒋余姜于薛彭吴严冯魏'.split('')
const maleSenior='国强 建华 志明 德海 守正 永康 文彬 忠良 长林 振东'.split(' ')
const femaleSenior='秀兰 桂芬 淑珍 玉兰 素琴 婉容 静云 惠敏 芳华 雅清'.split(' ')
const maleMid='志远 明轩 承泽 嘉诚 博远 启明 宏达 正言 敬之 思远'.split(' ')
const femaleMid='静宜 诗涵 婉清 书瑶 知微 宛如 清妍 语桐 思宁 曼青'.split(' ')
const maleYoung='叙白 星河 嘉树 望舒 景行 澈然 晏安 子墨 沐辰 砚之'.split(' ')
const femaleYoung='知夏 清晏 语汐 晚晴 鹿鸣 穗禾 昭昭 舒瑶 浅川 若棠'.split(' ')
const kidNick='团子 朵朵 乐乐 满满 芽芽 柚子 小满 果冻 豆芽 糖豆 糯宝 栗子'.split(' ')
const likesPool='旧书摊 听雨写诗 烘焙甜点 夜市摆摊 手冲咖啡 木工榫卯 养多肉 环湖夜跑 拍胶片 听爵士 下象棋 观察云朵 淘旧唱片 研究食谱 折纸 练书法'.split(' ')
const fearsPool='被遗忘 停电的夜晚 错过末班车 辜负期待 失去自由 说话没回应 孤零零过节 计划被打乱 突然的大雨 账本算不清 辜负家人'.split(' ')
const quirksPool=['总把零钱按面额理得整整齐齐','下雨天一定要吃热乎汤面','记事本上写满了天气和路人的趣话','每天路过河边都要数一数飞过的鸟','喝茶先闻三下香味','习惯在口袋里装两颗薄荷糖','晚上散步喜欢绕远路看窗灯','遇到猫狗总要蹲下来打个招呼']
function dynamicGoal(age,job,trait){
 if(age<6)return pick(['学会自己系鞋带和拍皮球','把玩具箱收拾得像城堡','陪妈妈去早市挑甜桃子','认识十种不同形状的叶子'])
 if(age<18)return pick(['考上松风大学并组建天文社','在学校运动会上破一次纪录','偷偷攒钱买一台旧相机','和好朋友骑车绕全镇一圈','把画满小镇街景的速写本画完'])
 if(age>=60)return pick(['把拾光镇几十年的老故事写成小册子','在公园湖畔钓到一条大锦鲤','每天陪老伴沿河看日落','把院子里那盆兰花养到开花','教会孙辈识别所有老街地标'])
 if(/教师|医生|警察|维修/.test(job))return pick(['帮镇上年轻人解开一个人生困惑','把社区公益活动办得热热闹闹','研究一套更省心的日常工作方法','存一笔旅行基金去看海','成为大家都信赖的老街坊主心骨'])
 if(/厨师|农场|工匠|老板/.test(job))return pick(['创出一道拾光镇独一无二的招牌菜','把自己的手艺做成一个老字号招牌','研发一款让居民每天都用得上的好东西','带动街坊一起把夜市做得更红火','攒够资金把店面升级成玻璃阳光房'])
 return pick(['找到一份真正热爱的事业','在河边举办一场属于自己的小型音乐会','把生活过得从容又不失惊喜','结交三位能深夜长谈的知己','买一辆好自行车环游郊外公路','把日记本写满一年的四季风景','存下第一笔安心底气去尝试创业'])
}
function smartName(id,sex,age,used){
 const s=surPool[(id*7+age)%surPool.length]
 const pool=age<6?kidNick:sex==='男'?(age>=58?maleSenior:age>=32?maleMid:maleYoung):(age>=58?femaleSenior:age>=32?femaleMid:femaleYoung)
 for(let k=0;k<24;k++){
  const cand=age<6?pool[(id+k)%pool.length]:s+pool[(id*3+k)%pool.length]
  if(!used.has(cand))return cand
 }
 return s+pool[id%pool.length]+id
}
function richPrompt(name,age,job,trait,goal,sex){
 const lk=pick(likesPool),fr=pick(fearsPool),qk=pick(quirksPool)
 const openers=[
  `${name}（${age}岁 · ${sex}）是拾光镇的${job}，性格${trait}，平时${qk}。`,
  `在街坊眼里，${age}岁的${job}${name}是个${trait}的人，${qk}。`,
  `${name}今年${age}岁，以${job}为生。${sex==='女'?'她':'他'}骨子里${trait}，总有自己的小节奏——${qk}。`
 ]
 return pick(openers)+`近期最大的心愿是「${goal}」。空闲时偏爱${lk}，内心最怕${fr}。`
}
const goals=['攒钱开一家小店','找到知心朋友','照顾好家人','弄懂小镇里的怪事','成为出色的厨师','每天过得轻松自在','学一门新手艺']
const names='林夏 陈屿 周禾 沈星 顾小满 苏木 李青 江月 唐果 陆川 温言 宋雨 许舟 白露 叶知秋 程野 赵阳 夏安 梁晓 韩松 谢梨 齐云 孙明 方晴 王小虎 林晚 秦风 杨柳 何宁 徐帆 钟南 罗溪 刘洋 郑欣 萧远 石榴 熊柏 马可 蒋晨 池鱼 金豆 余乐 姜米 于小雨 薛琳 陈山 周兰 彭海 沈梦 吴冬'.split(' ')
function habits(age){
 return {pace:age>65?5+rand(4):7+rand(8),phase:Math.random(),shift:rand(86)-43,
  interests:Object.fromEntries(['运动','阅读','社交','自然','音乐','美食','经营'].map(k=>[k,rand(10)]))}
}
export function eligible(p,q,people){
 if(p===q||p.dead||q.dead||p.age<18||q.age<18||p.sex===q.sex)return false
 const ancestors=x=>{
  let ids=new Set([x.id])
  for(let id of ids)for(let i of people[id]?.parents||[])ids.add(i)
  return ids
 }
 let family=ancestors(p)
 return ![...ancestors(q)].some(id=>family.has(id))
}
const givenChars='安宁乐晨晴星阳月禾木然溪朵舟晚羽嘉泽语澄川书言夏雨清遥知书'
function babyName(a,b,P){
 const sur=(chance(.5)?a.name:b.name).slice(0,1)
 for(let k=0;k<20;k++){
  const n=sur+pick([...givenChars])+(chance(.35)?pick([...givenChars]):'')
  if(!P.some(x=>x.name===n))return n
 }
 return sur+pick([...givenChars])+P.length
}
function linkFamily(c,mother,father,P,t){
 for(const par of [mother,father])if(par){
  Object.assign(relation(par,c),{like:60,trust:50,contact:t})
  Object.assign(relation(c,par),{like:60,trust:50,contact:t})
 }
 const pids=new Set([mother?.id,father?.id].filter(x=>x!=null))
 for(const sib of P){
  if(sib===c||sib.dead)continue
  if(sib.parents?.some(i=>pids.has(i))){
   Object.assign(relation(sib,c),{like:Math.max(relation(sib,c).like,20),trust:Math.max(relation(sib,c).trust,15),contact:t})
   Object.assign(relation(c,sib),{like:Math.max(relation(c,sib).like,20),trust:Math.max(relation(c,sib).trust,15),contact:t})
  }
 }
 for(const par of [mother,father])for(const gpId of par?.parents||[]){
  const gp=P[gpId];if(!gp||gp.dead)continue
  Object.assign(relation(gp,c),{like:Math.max(relation(gp,c).like,30),trust:Math.max(relation(gp,c).trust,20),contact:t})
  Object.assign(relation(c,gp),{like:Math.max(relation(c,gp).like,30),trust:Math.max(relation(c,gp).trust,20),contact:t})
 }
}
function person(id,job,home,t,years,usedNames=null){
 let trait=pick(traits),age=years??(job==='婴儿'?0:20+rand(36)),sex=id%2?'男':'女'
 let goal=dynamicGoal(age,job,trait)
 let name=names[id]||(usedNames?smartName(id,sex,age,usedNames):smartName(id,sex,age,new Set()))
 let site=work[roles.findIndex(r=>job.includes(r))]??11
 if(site===4) site+=id%2
 return {...habits(age),id,name,job,site,home,trait,goal,age,born:t,sex,prompt:richPrompt(name,age,job,trait,goal,sex),cash:0,bag:{},food:60+rand(40),energy:75+rand(25),mood:55+rand(45),health:100,rel:{},memory:[],parents:[],bed:1260+rand(150),wake:360+rand(110),inside:home,at:home,due:t,action:'在家休息',x:B[home].x,y:B[home].y+25}
}
export function create(){
 townMap([])
 const ages=[36,25,31,34,29,52,48,38,40,24,13,16,17,46,33,28,22,18,45,32,57,39,26,29,36,23,27,59,41,52,60,66,0,1,5,10,6,8,9,11,12,76,83,92,37,24,20,25,3,4]
 const guardians={10:[7,8],11:[13,18],12:[5,6],36:[14,15],37:[2],38:[3],39:[4],40:[21],48:[22],49:[24],32:[14,15],33:[7,8],34:[2],35:[28]}
 const spouses=new Set(Object.values(guardians).map(pair=>pair[1]))
 let next=12
 const P=jobs.map((job,i)=>{
  const age=ages[i]
  if(age<18)job=age<3?'婴儿':age<6?'幼儿':'学生'
  if(age>=60)job='退休居民'
  const adult=age>=18&&i!==46&&i!==47
  const home=adult&&!spouses.has(i)?next++:12
  const p=person(i,job,home,510,age)
  p.born-=rand(365)*1440
  if(age<6){p.cash=0;p.site=11}
  return p
 })
 for(const [id,parents] of Object.entries(guardians)){
  const child=P[id],a=P[parents[0]],b=P[parents[1]]
  child.parents=parents;child.home=a.home
  for(const parent of parents){
   relation(P[parent],child).like=45
   relation(child,P[parent]).like=45
  }
  if(b){b.home=a.home;a.partner=b.id;b.partner=a.id;a.since=b.since=510}
 }
 for(const id of [46,47])P[id].home=null
 for(const p of P)if(p.age>=18)appearance(p,P)
 for(const p of P)appearance(p,P)
  let t=510,w={t,layout:3,sidewalks:true,speed:1,ageSpeed:1,weather:0,temp:22,people:P,shops:B.map(()=>({cash:600,stock:{}})),born:0}
  const targetPop=Math.min(240,Math.max(50,Number(process.env.TOWN_POP)||180))
  const usedNames=new Set(P.map(p=>p.name))
  while(P.length<targetPop){
   const age=18+rand(48),home=P.length%30+12
   const extra=person(P.length,pick(['超市员工','农场工人','厨师','工匠','医生','教师','银行职员','维修工','待业']),home,t,age,usedNames)
   usedNames.add(extra.name)
   extra.born-=rand(365)*1440;appearance(extra,P);P.push(extra)
  }
  // 默认建立一部分成年夫妻/伴侣关系，让家庭日常与社区生态更丰富
  const singles=P.filter(p=>p.age>=22&&p.age<=55&&p.partner==null)
  for(let i=0;i+1<singles.length&&i<40;i+=2){
   const a=singles[i],b=singles[i+1]
   if(a.sex===b.sex||!eligible(a,b,P))continue
   a.partner=b.id;b.partner=a.id;a.since=b.since=t;b.home=a.home
   Object.assign(relation(a,b),{like:72,trust:68,love:70,contact:t})
   Object.assign(relation(b,a),{like:72,trust:68,love:70,contact:t})
  }
 for(let a of Object.keys(items))if(!['宠物粮','果干'].includes(a))w.shops[0].stock[a]=24
 for(let p of w.people){
  if(p.age<6){
   p.inside=p.at=p.home;p.x=B[p.home].x;p.y=B[p.home].y+26;p.action='在家玩耍';continue
  }
  let b=B[p.id<12?[11,7,0,1][p.id%4]:p.id<28?p.id%12:p.home??11]
  p.inside=null;p.at=b.id;p.x=b.x+(p.id<12?(Math.floor(p.id/4)-1)*22:rand(90)-45);p.y=b.road.y+walkY-2+rand(5);p.due=t+rand(39);p.action='在街上散步'
 }
 populate(w)
 return w
}
export function relation(p,q){
 return p.rel[q.id]??={like:0,trust:0,love:0,talks:0}
}
export function go(p,id,t,why='前往'){
 if(p.emergency||p.dead)return
 delete p.activity
 let b=B[id],a=B[p.at]
 if(p.inside===id){p.due=t+2;return}
 delete p.chat;delete p.chatWith
 if(id!==47)delete p.date
 const wasInside=p.inside!=null
 if(wasInside){const [dx,dy]=doorPoint(a,30);p.x=dx;p.y=dy}
 p.inside=null
 if(p.plan?.id!==id){delete p.plan;delete p.reason}
 p.velocity=p.plan?.run?19+rand(6):p.plan?.action==='在公园慢走'?4+rand(3):Math.max(4,p.pace+rand(5)-2-(p.energy<30?2:0))
 p.path=walkRoute(p,b)
 if(wasInside&&a&&!outdoors.includes(a.id)&&p.path?.length){
  const [ex,ey]=doorPoint(a,42)
  p.path.unshift([ex,ey])
 }
 p.dest=id;p.action=why+b.name;p.due=t+2
}
export function upgrade(w,deathTime){
 if(w.layout===3){
  populate(w)
  if(!w.sidewalks){
   // 原地转换旧存档里的行程，保留终点、日程和室内位置。
   for(let p of w.people)if(!p.dead&&!p.duty&&!p.emergency&&p.inside==null){
    if(p.path){
     if(p.path.length>1){p.x+=walkX;p.y+=walkY}
     p.path=sidewalk(p.path,B[p.dest])
    }else if(Math.abs(p.y-B[p.at].road.y)<12)p.y+=walkY
   }
   if(w.car.state==='待命')w.car.y=B[9].y+31
   w.sidewalks=true
  }
  return
 }
 const old=w.layout!==2
 while(w.shops.length<B.length)w.shops.push({cash:0,stock:{}})
 for(let p of w.people){
  if(old)Object.assign(p,habits(p.age))
  const b=B[p.at]
  const [dx,dy]=doorPoint(b,28)
 p.x=p.inside==null?b.x+rand(41)-20:dx;p.y=p.inside==null?b.road.y+walkY-2+rand(5):dy
  if(p.path){p.path=walkRoute(p,B[p.dest]);p.velocity=p.pace}
  if(p.dead&&p.died==null)p.died=deathTime(p.id)
 }
 w.layout=3;w.sidewalks=true;populate(w)
}
function add(stock,a,n){stock[a]=(stock[a]||0)+n}
function transfer(from,to,a,n=1,price=items[a]){
 if((from.stock[a]||0)<n||to.cash<price*n)return false
 from.cash+=price*n;to.cash-=price*n;add(from.stock,a,-n);add(to.stock,a,n);return true
}
export function engine(w,save,ask=()=>{},live=false){
 populate(w)
 const P=w.people,S=w.shops
  for(const p of P)appearance(p,P)
  for(const p of P)if(p.hygiene==null)p.hygiene=100
  for(const p of P)ensureEmotions(p)
  for(const p of P)if(!p.values)reflect(p,P,w.t,log)
  // 为每位居民生成唯一虚拟身份证号（仅用于游戏内实名登记模拟）
  const genIdCard=p=>{
   const y=Math.max(1930,2026-Math.floor(p.age||20))
   const m=String(((p.id*7)%12)+1).padStart(2,'0')
   const d=String(((p.id*13)%28)+1).padStart(2,'0')
   const seq=String(100+(p.id*3)%899)
   const chk='0123456789X'[(y+p.id*17)%11]
   return `410305${y}${m}${d}${seq}${chk}`
  }
  for(const p of P)if(!p.idCard)p.idCard=genIdCard(p)
  // 旧存档活体人设升级：消除千篇一律的“你叫XX，最初是XX岁”模板和重复普通目标（保留已有姓名与关系）
  for(const p of P){
   if(Array.isArray(p.memory))p.memory=p.memory.map(e=>typeof e==='string'?{t:w.t,kind:'异常',msg:e}:e).filter(e=>e&&typeof e.msg==='string')
   if(!p.prompt||p.prompt.includes('最初是')||goals.includes(p.goal)){
    p.goal=dynamicGoal(p.age,p.job,p.trait)
    p.prompt=richPrompt(p.name,p.age,p.job,p.trait,p.goal,p.sex)
   }
  }
  // 旧存档原地人才引进扩容至 150 位常住居民（保留所有历史进度、建筑与关系，不丢档！）
  const aliveNow=P.filter(p=>!p.dead).length
  if(!w.popExpanded&&aliveNow<145&&P.length<180){
   const usedNames=new Set(P.map(p=>p.name))
   const addNeed=Math.min(150-aliveNow,180-P.length)
   const newBatch=[]
   for(let k=0;k<addNeed;k++){
    const age=18+rand(46),home=12+(P.length%30)
    const np=person(P.length,pick(['超市员工','农场工人','厨师','工匠','医生','教师','银行职员','维修工','调酒师','待业']),home,w.t,age,usedNames)
    usedNames.add(np.name);np.born-=rand(365)*1440;np.idCard=genIdCard(np)
    np.inside=null;np.at=11;np.x=B[11].x+rand(80)-40;np.y=B[11].road.y+walkY;np.action='新迁入小镇'
    appearance(np,P);educate(np);ensureEmotions(np);P.push(np);reflect(np,P,w.t,log);newBatch.push(np)
   }
   for(let i=0;i+1<newBatch.length&&i<36;i+=2){
    const a=newBatch[i],b=newBatch[i+1]
    if(a.sex===b.sex)continue
    a.partner=b.id;b.partner=a.id;a.since=b.since=w.t;b.home=a.home
    Object.assign(relation(a,b),{like:70,trust:65,love:68,contact:w.t})
    Object.assign(relation(b,a),{like:70,trust:65,love:68,contact:w.t})
   }
   w.popExpanded=true
   if(addNeed>0)log('政务',`拾光镇人才引进计划落成：迎来 ${addNeed} 位新居民落户，全镇常住人口达到 ${P.filter(p=>!p.dead).length} 人！`,null,null,53)
  }
  w.hotelRegistry??=[]
  const HOTEL_ROOMS=['201','202','203','204','301','302']
 const recreation=outings(w,log,go)
 const schedule=calendar(w,log,go,relation)
 const city=town(w,log,say,go,transfer,relation),road=traffic(w,log,die,go)
 ensureCityOS(w)
 const os=cityOS(w,log,B,feel,relation,(winner,tender)=>{
  if(city.build(winner,tender.kind,true,11))return w.plots.at(-1)
  return null
 })
 ensureTransit(w)
 const transit=transitSystem(w,log,suspect=>{city.report('线上风险言论',suspect,suspect,9,0,true)})
 ensureWorldEngine(w)
 const we=worldEngine(w,log,{city})
 ensureVideos(w)
 const videos=videoSystem(w,log,{go,city,schedule,ask})
 ensureLifeState(w)
 const life=lifeEvents(w,log,{go,die,call120:road.call120,dispatch120:road.dispatch120})
 // 初始化道德值与坏人倾向（确保 150 人里有天生偏执/贪婪的少数派，也有受挫黑化的可能）
 w.wanted??=[];w.coldCases??=[];w.listings??=[];w.insurancePool??=800
 if(!P.some(x=>x.moral!=null)){
  const badCands=P.filter(x=>!x.dead&&x.age>=20&&!x.instId).sort((a,b)=>(a.cash||0)-(b.cash||0)).slice(0,6)
  for(const x of P){
   x.moral=badCands.includes(x)?(18+rand(20)):(68+rand(30))
   if(badCands.includes(x)){x.trait=pick(['贪心','急躁']);x.badSeed=true}
  }
 }
 // 初始化多元兴趣标签（电竞开黑 / 健身运动 / 户外跑步 / 钓鱼 / 读书写作 / 摄影探店 / 烹饪烘焙）
 const HOBBIES=['电竞开黑','电竞开黑','健身运动','户外跑步','钓鱼发呆','读书写作','摄影探店','烹饪烘焙']
 for(const p of P){
  if(!p.hobby){
   p.hobby=(p.age>=14&&p.age<=36&&chance(0.32))?'电竞开黑':HOBBIES[p.id%HOBBIES.length]
  }
 }
 // 若现有存活人口低于 180，自动补齐多元兴趣新居民（让电竞/运动/生活模块都热热闹闹）
 if(P.filter(x=>!x.dead).length<180){
  const usedNames=new Set(P.map(x=>x.name))
  const addJobs=['电竞选手','健身教练','网络运维','程序员','户外领队','摄影师','超市员工','医生','教师','调酒师','待业']
  while(P.filter(x=>!x.dead).length<180&&P.length<240){
   const age=16+rand(40),home=12+(P.length%30)
   const np=person(P.length,pick(addJobs),home,w.t,age,usedNames)
   usedNames.add(np.name);np.born-=rand(365)*1440;np.idCard=genIdCard(np)
   np.hobby=age<=34&&chance(0.42)?'电竞开黑':pick(HOBBIES)
   np.moral=chance(0.06)?(22+rand(18)):(68+rand(30))
   if(np.moral<40){np.trait=pick(['贪心','急躁']);np.badSeed=true}
   np.inside=null;np.at=11;np.x=B[11].x+rand(80)-40;np.y=B[11].road.y+walkY;np.action='新迁入拾光城'
   appearance(np,P);educate(np);ensureEmotions(np);P.push(np);reflect(np,P,w.t,log)
  }
 }
 const pushBanner=(theme,title,detail)=>{
  w.banners??=[]
  w.bannerSeq=(w.bannerSeq||0)+1
  w.banners.push({id:w.bannerSeq,theme,title,detail,t:w.t})
  if(w.banners.length>12)w.banners.shift()
 }
 const sentenceToPrison=(offender,crime,hours,fine=0)=>{
  const prisonInst=(w.institutions||[]).find(x=>x.kind==='prison')
  const courtInst=(w.institutions||[]).find(x=>x.kind==='court')
  const judge=courtInst?.staffIds?.length?P[courtInst.staffIds[0]]:null
  // 1) 入狱没收名下全部超额现金（仅留 ¥100 生活费），全部充公入国库！
  let confiscatedCash=0
  if((offender.cash||0)>100){
   confiscatedCash=Math.round(offender.cash-100)
   offender.cash=100
   if(S[53])S[53].cash+=confiscatedCash
  }
  // 2) 名下所有房产由拾光法院依法拍卖，所得款项全部充公！
  const ownedHouses=Object.entries(w.owners||{}).filter(([,oid])=>oid===offender.id).map(([hid])=>Number(hid))
  let auctionHouseIncome=0,soldHouseNames=[]
  for(const hid of ownedHouses){
   const hName=B[hid]?.name||`房产#${hid}`
   const buyer=P.find(x=>x.id!==offender.id&&!x.dead&&!x.prison&&x.age>=20&&(x.cash||0)>=220)
   if(buyer){
    const bid=200+rand(60)
    buyer.cash-=bid
    if(S[53])S[53].cash+=bid
    w.owners[hid]=buyer.id
    auctionHouseIncome+=bid
    soldHouseNames.push(`${hName}(被${buyer.name}拍得¥${bid})`)
   }else{
    const baseVal=160
    if(S[53])S[53].cash+=baseVal
    delete w.owners[hid]
    auctionHouseIncome+=baseVal
    soldHouseNames.push(`${hName}(法院收储拍卖¥${baseVal})`)
   }
   if(offender.home===hid)offender.home=null
  }
  // 3) 名下所有新建商铺查封法拍，店铺资金充公；若为核心民生店（超市/餐厅/农场/工坊等）老板则强制移交新任负责人，避免全城断货！
  let closedShops=0,shopCashConf=0
  for(const l of w.plots||[]){
   if(l&&l.owner===offender.id&&l.open&&!l.closed&&l.kind>=3){
    l.closed=true;l.owner=null;closedShops++
    if(S[l.id]&&S[l.id].cash>0){
     const sc=Math.round(S[l.id].cash)
     S[l.id].cash=0
     if(S[53])S[53].cash+=sc
     shopCashConf+=sc
    }
   }
  }
  for(let sid=0;sid<S.length;sid++){
   if(S[sid]&&S[sid].boss===offender.id){
    const repl=P.find(x=>x.id!==offender.id&&!x.dead&&x.age>=20&&!(x.prison?.until>w.t)&&x.site===sid)||P.find(x=>x.id!==offender.id&&!x.dead&&x.age>=20&&!(x.prison?.until>w.t)&&!x.instId&&!S.some(s=>s&&s.boss===x.id))
    S[sid].boss=repl?repl.id:null
    if(repl&&sid<55){repl.site=sid;log('经营',`🔄 因原负责人 ${offender.name} 入狱服刑，「${B[sid]?.name||'店铺'}」已由 ${repl.name} 依法接管继续营业。`,repl,offender,sid)}
   }
  }
  const totalPublic=confiscatedCash+auctionHouseIncome+shopCashConf
  // 4) 深刻写入个人永久记忆与 confiscation 档案，供在狱中与出狱后 AI 深度懊悔反思！
  if(totalPublic>0||ownedHouses.length>0||closedShops>0){
   const detailTxt=`因「${crime}」入狱，名下财产被法院依法没收充公（充公现金 ¥${confiscatedCash+shopCashConf}、拍卖房产 ${ownedHouses.length} 套、查封商铺 ${closedShops} 家，合计充公 ¥${totalPublic}），仅留 ¥100！为了这点事丢光了一切！`
   offender.confiscation={cash:confiscatedCash+shopCashConf,houses:ownedHouses.length,shops:closedShops,total:totalPublic,crime,t:w.t,text:detailTxt}
   offender.memory??=[]
   offender.memory.push({t:w.t,kind:'财产没收',msg:detailTxt})
   offender.key=detailTxt
  }
  // 越狱逃犯抓捕归案：原剩余刑期直接翻倍（×2）！
  const wasEscaped=!!offender.prison?.escaped
  const extraDoubleMin=wasEscaped?Math.max(240,(offender.prison.remainWhenEscaped||360)*2):0
  const totalMin=wasEscaped?extraDoubleMin:hours*60
  const totalHours=Math.round(totalMin/60)
  offender.prison={since:w.t,until:w.t+totalMin,crime:wasEscaped?`${crime}（越狱抓回刑期翻倍）`:crime,reform:0}
  offender.path=null;offender.inside=null;delete offender.duty;delete offender.hold;delete offender.stay
  if(prisonInst){offender.x=prisonInst.x;offender.y=prisonInst.y+12}
  offender.action=`🔒 在拾光监狱服刑（${offender.prison.crime}）`
  for(const wt of w.wanted||[])if(wt.id===offender.id&&wt.active)wt.active=false
  const assetMsg=totalPublic>0||ownedHouses.length||closedShops
   ?` · 没收充公 ¥${totalPublic}（留 ¥100）${ownedHouses.length?` · 法拍房产 ${ownedHouses.length} 套`:''}${closedShops?` · 查封商铺 ${closedShops} 家`:''}`
   :' · 名下无大额财产（保留现有余额）'
  log('法治',`⚖ 拾光人民法院${judge?'法官 '+judge.name+' ':''}公开宣判：${offender.name} 犯「${offender.prison.crime}」，判处拾光监狱服刑 ${totalHours} 小时${wasEscaped?'（越狱逃跑刑期翻倍！）':''}${assetMsg}！${soldHouseNames.length?' 拍卖明细：'+soldHouseNames.join('、'):''}`,offender,judge,53)
  pushBanner('law',`⚖ 法院宣判与财产充公 · ${offender.name} 入狱服刑 ${totalHours}h`,`罪名「${offender.prison.crime}」${assetMsg}`)
 }
 const soc=societySystem(w,log,{go,relation,sendToPrison:sentenceToPrison,pushBanner,ask})
 for(const p of P)if(p.remoteCity)delete p.remoteCity
 // 启动自愈：修复旧档遗留的在押犯人跑出狱/超额现金未充公、未成年童工、核心民生店老板坐牢断货、过期促销标签及赞>播数据
 {
  const prisonInst=(w.institutions||[]).find(x=>x.kind==='prison')
  for(const p of P){
   if(p.dead)continue
   if(p.age<14&&p.job&&!['婴儿','幼儿','学生'].includes(p.job)){
    p.job=p.age<6?'幼儿':'学生';p.site=p.age<6?(p.home??7):1
   }
   if(p.prison&&p.prison.until>w.t&&!p.prison.escaped&&!p.prison.escort){
    if((p.cash||0)>100){
     const conf=Math.round(p.cash-100);p.cash=100;if(S[53])S[53].cash+=conf
    }
    p.path=null;p.inside=null;delete p.ride;delete p.forced
    if(prisonInst&&(Math.hypot((p.x||0)-prisonInst.x,(p.y||0)-prisonInst.y)>90||/露宿|回家/.test(p.action||''))){
     p.x=prisonInst.x-30+rand(60);p.y=prisonInst.y-10+rand(36)
     p.action=`🔒 在拾光监狱服刑（${p.prison.crime} · ${Math.round(p.prison.reform||0)}%）`
    }
   }
  }
  for(let sid=0;sid<S.length;sid++){
   const s=S[sid];if(!s)continue
   if(s.promo&&s.promo.until<=w.t){if(s.promo.origPrice&&s.price<s.promo.origPrice)s.price=s.promo.origPrice;else if(s.price<14)s.price=16;delete s.promo}
   if(s.boss!=null&&(P[s.boss]?.dead||P[s.boss]?.prison?.until>w.t)){
    const repl=P.find(x=>!x.dead&&x.age>=20&&!(x.prison?.until>w.t)&&x.site===sid)||P.find(x=>!x.dead&&x.age>=20&&!(x.prison?.until>w.t)&&!x.instId&&!S.some(ss=>ss&&ss.boss===x.id))
    s.boss=repl?repl.id:null
    if(repl&&sid<55)repl.site=sid
   }
  }
  if(S[0]?.stock){if((S[0].stock['面包']||0)<6)S[0].stock['面包']=12;if((S[0].stock['便当']||0)<6)S[0].stock['便当']=12;if((S[0].stock['水果']||0)<4)S[0].stock['水果']=8}
  if(S[3]?.stock){if((S[3].stock['便当']||0)<6)S[3].stock['便当']=12;if((S[3].stock['面包']||0)<6)S[3].stock['面包']=10;if((S[3].stock['蔬菜']||0)<6)S[3].stock['蔬菜']=10}
  for(const v of w.videos||[])if((v.likes||0)>(v.views||0))v.views=v.likes+2
 }
  function addRumor(kind,msg,subject,deltaTrust=0){
   const list=w.rumors??=[]
   if(list.some(r=>r.msg===msg&&w.t-r.t<720))return
   list.unshift({t:w.t,kind,msg,subject:subject?.id??null,knownBy:subject?[subject.id]:[],deltaTrust})
   if(list.length>16)list.length=16
  }
  function log(kind,msg,p,q,place=p?.inside??p?.at,more=[]){
   let e={t:w.t,kind,msg,a:p?.id,b:q?.id,place}
   save(e)
   for(let x of new Set([p,q,...more]))if(x){
   remember(x,e)
   x.memory.push({t:w.t,msg,kind});if(x.memory.length>40)x.memory.shift()
   if(['家庭','异常','神谕','生死'].includes(kind))x.key=msg
  }
 }
 let dialogues=[]
 for(let p of P){delete p.chatWith;delete p.chat;delete p.reply;delete p.until}
 const near=(p,q)=>canTalk(p,q,w)
 function think(p,text,source='生活感受'){
  if(typeof text!=='string'||!text.trim()||p.dead)return
  if(source==='DeepSeek')delete p.oracleBeat
  text=text.trim().slice(0,90)
  if(text===p.thought?.text)return
  p.thought={text,source:source==='DeepSeek'?'内心想法':source,t:w.t}
  log('心声',text,p)
 }
 const sleeping=p=>p.action==='睡觉'||p.action==='午睡'
 function react(p,kind,str){
  const fx=(kind==='神谕'||kind==='托梦')?decree(str):{}
  const {cash,minutes}=fx
  let actualCash=cash||0
  if(fx.bankrupt){actualCash=-Math.round(p.cash||0);p.cash=0}
  else if(cash>0){p.cash=(p.cash||0)+cash}
  else if(cash<0){const cut=Math.min(p.cash||0,Math.abs(cash));p.cash=Math.max(0,(p.cash||0)-cut);actualCash=-cut}
  if(minutes)p.deathAt=w.t+minutes
  if(fx.faint){road.call120(p,'突发晕厥',32,false)}
  else if(fx.heal){delete p.ill;delete p.deathAt;delete p.emergency;delete p.awaitingHelp;p.health=p.food=p.energy=p.mood=100}
  else if(fx.ill){p.ill=fx.ill;p.health=Math.max(15,(p.health||80)-32)}
  if(fx.food!=null)p.food=clamp(fx.food)
  if(fx.energy!=null)p.energy=clamp(fx.energy)
  if(fx.moodDelta)p.mood=clamp((p.mood||60)+fx.moodDelta)
  if(fx.moral!=null){p.moral=clamp(fx.moral);p.lifePath=fx.moral<35?'危险暗面':'安稳平凡'}
  if(fx.jailHours){
   const prisonInst=(w.institutions||[]).find(x=>x.kind==='prison')
   p.prison={since:w.t,until:w.t+fx.jailHours*60,crime:'天意裁决收押',reform:0}
   p.path=null;p.inside=null;if(prisonInst){p.x=prisonInst.x;p.y=prisonInst.y+6}
  }
  if(fx.release&&p.prison){delete p.prison;p.action='获释重获自由'}
  const [delta,action,text,followUp]=response(p,kind,str,cash,minutes,P,fx)
  p.mood=clamp(p.mood+delta)
  if(actualCash>0)feel(p,'欣喜',45)
  else if(actualCash<0||fx.bankrupt)feel(p,'焦虑',75)
  else if(minutes)feel(p,'焦虑',80)
  else if(kind==='神谕'){
   if(/快(?:要)?死|要死|活不长|大限|时日无多/.test(str))feel(p,'焦虑',65)
   else if(/病|伤|骨折|倒下/.test(str))feel(p,'焦虑',30)
   else if(/别怕|放心|平安|加油|会好|祝福|好运/.test(str)){feel(p,'焦虑',-20);feel(p,'欣喜',20)}
  }
  const fxParts=[]
  if(fx.bankrupt)fxParts.push(`存款瞬间清零（损失 ¥${Math.abs(actualCash)}）`)
  else if(actualCash>0)fxParts.push(`口袋里凭空多出 ¥${actualCash}（当前总存款 ¥${Math.round(p.cash||0)}）`)
  else if(actualCash<0)fxParts.push(`口袋里凭空少了 ¥${Math.abs(actualCash)}（剩余存款 ¥${Math.round(p.cash||0)}）`)
  if(minutes)fxParts.push(`脑海里响起生命倒计时：仅剩 ${minutes>=1440?Math.round(minutes/1440)+'天':minutes>=60?Math.round(minutes/60)+'小时':minutes+'分钟'}`)
  if(fx.faint)fxParts.push('突然两眼一黑晕倒在地')
  else if(fx.heal)fxParts.push('浑身病痛瞬间痊愈、精力充沛')
  else if(fx.ill)fxParts.push('突然感到身体发冷不适')
  if(fx.jailHours)fxParts.push(`被天意直接收押进拾光监狱服刑 ${fx.jailHours} 小时`)
  else if(fx.release)fxParts.push('突然重获自由走出监狱')
  const effectSummary=fxParts.join('，')
  p.reaction={t:w.t,kind,raw:str,effectSummary,text:'（神谕入耳，正在深思…）',pending:true}
  p.memory??=[]
  p.memory.push({t:w.t,kind,msg:`收到${kind}「${str}」${effectSummary?'（'+effectSummary+'）':''}`})
  // 真实 AI 模式下不秒弹写死模板，优先交由 DeepSeek 结合神谕原文与实际变化深度分析并自主决策行动（创业/买房/还贷/改命/犯罪/去指定地点/发视频等）
  const sentAi=ask(p,kind==='神谕'?'回应神谕':kind==='托梦'?'感受托梦':'梦醒回想',undefined,undefined,true)
  if(sentAi===true){
   delete p.oracleBeat
   log('神谕',`✨ ${p.name} · ${kind}「${str}」${effectSummary?'（'+effectSummary+'）':''} · 正在深度消化与思考行动…`,p)
   if(!sleeping(p)&&!p.path&&!p.duty&&!p.emergency&&!p.mourning&&!(p.hold>w.t)&&!(p.chat>w.t)&&!(p.privateUntil>w.t)){
    p.action='停下脚步，若有所思';p.due=w.t+6
   }
  }else{
   p.reaction={t:w.t,kind,raw:str,effectSummary,text}
   if(followUp)p.oracleBeat={at:w.t+(followUp.delay||2),kind,action:followUp.action,text:followUp.text,moodDelta:followUp.moodDelta||0,go:followUp.go}
   else delete p.oracleBeat
   log('神谕',p.name+' · '+kind+'「'+str+'」 · '+text,p)
   think(p,text,kind)
   if(!sleeping(p)&&!p.path&&!p.duty&&!p.emergency&&!p.mourning&&!(p.hold>w.t)&&!(p.chat>w.t)&&!(p.privateUntil>w.t)){
    p.action=action;p.due=w.t+Math.min(5,minutes||5)
   }
  }
 }
 function enterDream(p){
  p.dreamRecall=p.dream;delete p.dream
  log('梦境',p.name+' 梦见了'+p.dreamRecall,p)
  react(p,'托梦',p.dreamRecall)
 }
 function wakeDream(p){
  const str=p.dreamRecall;delete p.dreamRecall
  react(p,'梦醒',str)
 }
 function heard(p,q){
  for(let [x,y] of [[p,q],[q,p]]){
   let r=relation(x,y)
   r.talks++;r.contact=r.lastChat=w.t;r.like=Math.min(100,r.like+rand(6));r.trust++
   feel(x,'孤独',-18);feel(x,'欣喜',5)
  }
  const gossip=w.rumors?.find(u=>u.knownBy.includes(p.id)&&!u.knownBy.includes(q.id)&&w.t-u.t<4320)
  if(gossip&&chance(.55)){
   gossip.knownBy.push(q.id)
   q.odd=gossip.msg
   if(gossip.subject!=null&&gossip.subject!==q.id&&gossip.deltaTrust){
    const s=P[gossip.subject]
    if(s&&!s.dead)relation(q,s).trust=clamp(relation(q,s).trust+gossip.deltaTrust)
   }
   q.memory.push({t:w.t,msg:'听 '+p.name+' 说：'+gossip.msg,kind:'日常'})
   if(q.memory.length>40)q.memory.shift()
  }
  const r=p.rel[q.id],s=q.rel[p.id]
  if(p.partner==null&&q.partner==null&&r.like>20&&s.like>20&&eligible(p,q,P)&&chance(.3)){
   r.love+=15;s.love+=15
   if(r.love>=30&&s.love>=30){
    p.partner=q.id;q.partner=p.id;p.home=q.home=p.home??q.home;p.since=q.since=w.t
    feel(p,'欣喜',75);feel(q,'欣喜',75)
    p.mood=clamp(p.mood+20);q.mood=clamp(q.mood+20)
    log('家庭',p.name+' 和 '+q.name+' 举办了温馨的小型婚礼，成为了伴侣并搬到一起。',p,q,11)
    addRumor('伴侣',p.name+' 和 '+q.name+' 举办婚礼成为伴侣了',p,2)
   }
  }

  if(p.age>=13&&q.age>=13&&p.age<18&&q.age<18&&Math.abs(p.age-q.age)<=2&&p.job==='学生'&&q.job==='学生'&&r.like>=10&&s.like>=10&&!p.parents.some(i=>q.parents.includes(i))&&chance(.18)){
   r.love+=4;s.love+=4
   if(r.love===4)log('家庭',p.name+' 和 '+q.name+' 互有好感，约好放学后一起散步。',p,q)
  }
 }
 function say(p,msg,q,kind='对话'){
  if(!near(p,q)||!msg?.trim())return false
  q.until=0
  p.bubble=msg.trim().slice(0,60);p.listener=q.id;p.voice=kind;p.until=w.t+Math.max(12,Math.ceil(p.bubble.length/3))*Math.max(1,w.speed)
  log(kind,p.name+' 对 '+q.name+'说：“'+p.bubble+'”',p,q)
  return true
 }
 function stopOne(d){
  if(!d)return
  for(let id of d.ids){
   let p=P[id]
   if(!p)continue
   delete p.chatWith;delete p.chat;p.until=0
   p.nextTalk=w.t+18+rand(35)
  }
  const idx=dialogues.indexOf(d)
  if(idx>=0)dialogues.splice(idx,1)
 }
 function stopTalk(target){
  if(target){stopOne(target);return}
  for(const d of dialogues.slice())stopOne(d)
 }
 function valid(d){
  if(!d||!dialogues.includes(d)||d.deadline<w.t||w.speed>5)return false
  let [p,q]=d.ids.map(i=>P[i])
  return near(p,q)&&p.chatWith===q.id&&q.chatWith===p.id&&p.inside===d.place
 }
 function voice(p,obj,d){
  if(!valid(d)||d.speaker!==p.id)return false
  let q=P[p.chatWith],line=typeof obj.speech==='string'?obj.speech.trim().slice(0,60):''
  let repeat=p.memory.slice(-12).some(e=>e.kind==='AI对话'&&e.msg.endsWith('“'+line+'”'))
  if(!line||repeat||/^(你好啊?|您好|嗨|哈喽|早安|早上好|最近过得怎么样|早饭吃了没)[，。！？!?.~～]*$/.test(line)){stopOne(d);return false}
  if(!say(p,line,q,'AI对话'))return false
  if(!d.turn){
   heard(p,q)
   p.nextTalk=q.nextTalk=w.t+100
  }
  if(d.offer){
   if(obj.accept===true)schedule.accept(p,q,d.offer,line)
   delete d.offer
  }else if(!d.reason&&d.turn<d.limit-1&&obj.finish!==true){
   const offer=schedule.proposal(p,q,obj.invite)
   if(offer)d.offer={...offer,line}
  }
  d.turn++;d.speaker=q.id;d.last=line
  const farewell=/先不说了|回头再说|你忙你的|先走了|先这样|改天再聊|不打扰了|聊完了/.test(line)
  d.done=d.turn>=d.limit||obj.finish===true||farewell
  if(d.done){
   p.nextTalk=q.nextTalk=w.t+120
   relation(p,q).lastChat=relation(q,p).lastChat=w.t
  }
  d.next=p.until;d.waiting=false
  return true
 }
 function turn(d){
  let p=P[d.speaker],q=P[p.chatWith]
  let task=d.turn?'回应对方刚才说的具体内容。':d.reason?'你不认识对方，直接说明来意：'+d.reason:'根据眼前情况、你正在做的事或亲身经历，找一个具体话题。'
  task+=d.turn===d.limit-1?'这是最后一句，自然收尾。':'如果聊完了可以结束。'
  if(d.offer)task+='对方提出了邀约。愿意才明确答应并填写 accept:true，不方便就婉拒。'
  d.waiting=true
  let result=ask(p,task,q.id,d)
  if(result!==true)d.waiting=false
  return result
 }
 function converse(p,q,reason){
  const maxConc=Math.max(1,Math.min(10,Number(w.aiConcurrency??6)||6))
  if(dialogues.length>=maxConc||!near(p,q)||w.speed>5)return
  if(dialogues.some(x=>x.ids.includes(p.id)||x.ids.includes(q.id)))return
  let d={reason,ids:[p.id,q.id],place:p.inside,speaker:p.id,turn:0,limit:2+rand(3),deadline:w.t+65*Math.max(1,w.speed)}
  dialogues.push(d)
  for(let [x,y] of [[p,q],[q,p]]){x.chatWith=y.id;x.chat=d.deadline}
  if(turn(d)!==true){
   stopOne(d)
  }
 }
 function talkStep(){
  for(const d of dialogues.slice()){
   if(!valid(d)){stopOne(d);continue}
   if(d.waiting||w.t<d.next)continue
   if(d.done||turn(d)===false)stopOne(d)
  }
  // 主动补满真 DeepSeek AI 并发对话池（严格遵守冷却 nextTalk、3小时不重聊、不打断生病就医/赶路，随机抽人且不再强塞爆款视频话题！）
  const maxConc=Math.max(1,Math.min(10,Number(w.aiConcurrency??6)||6))
  if(live&&!w._aiPaused&&w.speed<=5&&dialogues.length<maxConc){
   // 深夜 23:00-05:30 街头不再随手拦路人聊天，让准备归家的居民安心回家睡觉
  const mDayTalk=w.t%1440
  const lateNight=mDayTalk>=1380||mDayTalk<330
  const free=P.filter(x=>!x.dead&&x.age>=12&&!x.prison&&!x.ill&&!x.forced&&!x.path&&!x.duty&&!x.emergency&&!x.mourning&&!x.chatWith&&!(x.hold>w.t)&&!(x.nextTalk>w.t)&&!['睡觉','午睡'].includes(x.action)&&(!lateNight||x.inside===42||x.inside===47))
   // 随机打乱顺序，避免永远只抓数组最前面的同几个人反复聊！
   for(let i=free.length-1;i>0;i--){const j=rand(i+1);[free[i],free[j]]=[free[j],free[i]]}
   for(const a of free){
    if(dialogues.length>=maxConc)break
    const b=free.find(x=>x!==a&&!x.chatWith&&near(a,x)&&!(a.rel?.[x.id]?.lastChat>w.t-180))
    if(!b)continue
    const hotV=chance(0.15)?w.videos?.find(v=>v.isHot)?.title:null
    const reason=hotV?`顺口聊一句全城热议的《${hotV.slice(0,16)}》`:''
    converse(a,b,reason)
    break
   }
  }
 }
 function inherit(p){
  const partner=p.partner!=null&&P[p.partner]&&!P[p.partner].dead?P[p.partner]:null
  const kids=P.filter(x=>!x.dead&&x.parents?.includes(p.id))
  const pars=p.parents.map(i=>P[i]).filter(x=>x&&!x.dead)
  const heirs=partner?[partner,...kids]:kids.length?kids:pars
  if(!heirs.length)return
  const primary=heirs.find(x=>x.age>=18)||heirs[0]
  if(p.cash>0){
   const total=p.cash,share=Math.floor(total/heirs.length),rem=total-share*heirs.length
   heirs.forEach((h,i)=>{h.cash+=share+(i===0?rem:0)})
   p.cash=0
   log('家庭',p.name+' 留下的 '+total+' 元存款由 '+heirs.map(h=>h.name).join('、')+' 继承。',p,primary,p.at,heirs)
  }
  if(w.owners)for(const [hid,oid] of Object.entries(w.owners)){
   if(oid===p.id){
    const hNum=Number(hid)
    w.owners[hid]=primary.id
    if(primary.home==null)primary.home=hNum
    log('住房',B[hNum].name+' 由 '+primary.name+' 继承。',p,primary,hNum)
   }
  }
  for(let i=0;i<S.length;i++)if(S[i].boss===p.id){S[i].boss=primary.id}
 }
 function deliverBaby(mother){
  const pr=mother.pregnancy
  if(!pr||mother.dead)return false
  const father=P[pr.father]
  const h=mother.home??father?.home??12
  const c=person(P.length,'婴儿',h,w.t,0)
  c.name=babyName(mother,father||mother,P)
  c.prompt=c.prompt.replace(/^你叫[^，]+/,'你叫'+c.name)
  c.parents=father&&father!==mother?[mother.id,father.id]:[mother.id]
  c.inside=1;c.at=1;c.x=B[1].x;c.y=B[1].y+26;c.action='在医院刚出生';c.birthPlace=1;c.due=w.t+120
  appearance(c,P)
  if(mother.look&&father?.look){
   c.look.skin=chance(.5)?mother.look.skin:father.look.skin
   c.look.hair=chance(.5)?mother.look.hair:father.look.hair
  }
  educate(c);P.push(c);reflect(c,P,w.t,log)
  linkFamily(c,mother,father,P,w.t)
  delete mother.pregnancy
  mother.postpartumUntil=w.t+2*1440
  mother.mood=clamp(mother.mood+20);mother.energy=Math.max(mother.energy,60)
  feel(mother,'欣喜',80);feel(mother,'焦虑',-15)
  mother.action='照看刚出生的'+c.name;mother.due=w.t+30
  if(father&&!father.dead){father.mood=clamp(father.mood+20);feel(father,'欣喜',80);father.since=w.t}
  mother.since=w.t
  log('家庭',mother.name+' 在镇医院顺利生下了'+(c.sex==='女'?'女儿':'儿子')+'「'+c.name+'」'+(father?'（父亲：'+father.name+'）':'')+'。',mother,father,1,[c])
  addRumor('新生',mother.name+' 在镇医院生下了「'+c.name+'」',mother,2)
  w.birthCard={id:c.id,name:c.name,sex:c.sex,parents:[mother.name,father?.name].filter(Boolean),t:w.t,weather:w.weather}
  return c
 }
 function die(p,cause='去世'){
  delete p.activity;delete p.order;delete p.forced;delete p.plan;delete p.idea;delete p.reply;delete p.date;delete p.oracleBeat;delete p.pregnancy;p.hold=0;p.dead=true;p.died=w.t;p.cause=cause;p.health=0;p.action='已离世 · '+cause;p.path=null;p.until=0
  delete p.deathAt;delete p.dream;delete p.dreamRecall
  delete p.emergency;delete p.mourning;road.funeral(p)
  schedule.cancel(p)
  inherit(p)
  settleInheritance(w,p,log)
  log('生死',p.name+' '+cause+'。',p,P[p.partner])
  addRumor('生死',p.name+' '+cause,p,0)
  for(let x of P)if(x!==p&&!x.dead&&(x.rel[p.id]||x.id===p.partner||p.parents?.includes(x.id)||x.parents?.includes(p.id))){
   const isPartner=x.id===p.partner,isKin=p.parents?.includes(x.id)||x.parents?.includes(p.id)
   x.mood=clamp(x.mood-(isPartner?45:isKin?38:22))
   feel(x,'悲痛',isPartner?85:isKin?70:32)
  }
 }
 function phenomenon(msg,target){
  log('异常',msg)
  for(let p of P)if(!p.dead&&(target?p===target||p.inside===target.inside&&(p.inside!=null||Math.hypot(p.x-target.x,p.y-target.y)<80):p.inside==null)){
   remember(p,{kind:'异常',msg,t:w.t,a:p.id});p.odd=msg;p.key=msg;p.memory.push({t:w.t,msg,kind:'异常'});p.memory=p.memory.slice(-40)
   if(chance(.16))think(p,msg+' 刚才还好好的，怎么突然变了？')
  }
 }
 // 从真实可见的居民里抽选，不让名单顺序决定谁有机会交朋友。
 function encounter(p){
  const candidates=[]
  let sum=0
  for(const q of P){
   if(!near(p,q)||q.age<3||q.nextTalk>w.t||q.mourning||q.meeting!=null||q.wait||q.chat>w.t||distant(p,q,w.t))continue
   let r=p.rel[q.id]
   if(r?.lastChat>w.t-180)continue
   let weight=q.id===p.partner?5:r?.talks?Math.min(7,Math.max(.2,1+(r.like+r.trust)/6)):1
   if(!r?.talks&&p.aim?.kind==='friends')weight+=2
   if(r?.misses)weight*=.25
   candidates.push([q,sum+=weight])
  }
  const ticket=Math.random()*sum
  return candidates.find(([,end])=>ticket<end)?.[0]
 }
 function meet(p,q){
  if(p.meeting!=null||q.meeting!=null||!near(p,q)||p.chat>w.t||q.chat>w.t||p.wait||q.wait)return
  let r=p.rel[q.id],s=q.rel[p.id]
  let hurried=x=>x.path&&(x.plan?.run||x.order||x.food<25||x.action.includes('上班')||x.trait==='急躁')
  let passing=hurried(p)||hurried(q)
  if(p.food<15||q.food<15||passing||r?.lastChat>w.t-180||s?.lastChat>w.t-180)return
  if(p.age>=18&&q.age>=18&&p.job!=='警察'&&q.job!=='警察'&&q.cash>20&&!(p.offense>w.t)&&p.inside==null&&((p.cash<12&&p.food<36)||p.trait==='贪心')&&chance(.035)){
   city.report(chance(.33)?'抢劫':'失窃',p,q,q.at,10+rand(45));return
  }
  // 同处广场、路过、只有空关系条目，都不构成认识。
  const known=r?.contact!=null||r?.lastChat!=null||p.partner===q.id||p.parents.includes(q.id)||q.parents.includes(p.id)||
   p.home!=null&&p.home===q.home||p.site!=null&&p.site!==11&&p.site===q.site
  let reason=known?'':p.food<25?'附近哪里能买到吃的？':p.ill&&p.inside!==1?'请问医院怎么走？':p.action==='初来乍到'?'请问附近哪里可以租房？':''
  if(!known&&!reason&&chance(p.values.交往/100)){
   // 只有共同朋友也在场或两人确实在参加同一项活动时，才有陌生人破冰话题。
   const mutual=Object.keys(p.rel).map(i=>P[i]).find(x=>near(x,p)&&near(x,q)&&friends(p,x,w.t)&&friends(q,x,w.t))
   if(mutual)reason='你也认识'+mutual.name+'吗？你们怎么认识的？'
   else if(!p.path&&!q.path&&p.action===q.action&&['晨跑','在公园慢走','在森林观鸟','读书做笔记','做力量训练'].includes(p.action))reason='我也在'+p.action+'，你经常来这儿吗？'
  }
  if(!known&&!reason&&live&&!w._aiPaused&&chance(0.35)){
   const hotV=w.videos?.find(v=>v.isHot)?.title
   reason=hotV?`聊聊刚刷到的视频《${hotV.slice(0,18)}》`:`打个招呼，聊聊拾光城最近的新鲜事`
  }
  if(!known&&!reason)return
  if(distant(p,q,w.t))return
  if(p.trait==='贪心'&&q.cash>p.cash+300&&chance(.25))feel(p,'羡慕',12)
  else if(p.values?.进取>65&&q.cash>p.cash+500&&chance(.15))feel(p,'羡慕',8)
  if(known&&(r?.trust<0||s?.trust<0)&&p.partner!==q.id&&chance(.8))return
  q.nextTalk=p.nextTalk=w.t+12+rand(23)
  let secret=p.partner!=null||q.partner!=null
  // 松风酒店并发多房间入住（支持最多 6 间独立客房同时登记，不再全店互斥）
  const usedRooms=new Set(P.filter(x=>!x.dead&&(x.inside===47||x.path&&x.dest===47)&&x.hotelRoom).map(x=>x.hotelRoom))
  const freeRoom=HOTEL_ROOMS.find(r=>!usedRooms.has(r))
  if(freeRoom&&eligible(p,q,P)&&p.partner!==q.id&&q.partner!==p.id&&[p,q].every(x=>x.cash>=15&&x.mood>35&&!(x.hold>w.t)&&!(x.privateUntil>w.t))&&known&&r?.like>8&&s?.like>8&&chance(secret?.12:([42,45].includes(p.inside)||w.t%1440>=1020?.32:.12))){
   for(let x of [p,q]){
    x.date=x===p?q.id:p.id;x.hotelRoom=freeRoom
    x.cash-=15;S[47].cash+=15;go(x,47,w.t,'前往松风酒店 '+freeRoom+' 房 · ');x.hold=w.t+1
   }
   w.hotelRegistry.unshift({roomNo:freeRoom,names:[p.name,q.name],idCards:[p.idCard,q.idCard],ids:[p.id,q.id],checkIn:w.t,checkOut:w.t+90,fee:30,note:secret?'私密双人入住':'双人入住登记'})
   if(w.hotelRegistry.length>60)w.hotelRegistry.length=60
   save({t:w.t,kind:'私密',msg:p.name+'（'+p.idCard.slice(-6)+'）和 '+q.name+'（'+q.idCard.slice(-6)+'）登记入住松风酒店 '+freeRoom+' 房（共 30 元）',a:p.id,b:q.id,place:47})
   return
  }
  if(known&&(p.inside===47||p.partner===q.id&&w.t%1440>1100))intimate(p,q)
  if(live){
   if(!w._aiPaused&&!(p.hold>w.t||q.hold>w.t)&&!p.mourning&&!q.mourning)converse(p,q,reason)
   return
  }
  // 没有 AI 参与时不生成无意义的本地假闲聊
  return
  if(chance(.65))return
  r=relation(p,q);s=relation(q,p)
  const offer=known&&r.trust>=0&&chance(.12+p.values.交往/300)&&schedule.proposal(p,q,{day:1,minute:1150+rand(50),place:pick([7,11,44])})
  let line=reason||'我想'+p.goal+'。'
  if(offer){
   line='明天'+Math.floor(offer.time%1440/60)+'点'+String(offer.time%60).padStart(2,'0')+'分，在'+B[offer.place].name+'见面好吗？'
   offer.line=line
  }else if(!reason){
   if(p.reason&&chance(.3))line=pick(['我'+p.reason+'，你呢？','今天'+p.reason+'，一起吗？'])
   else if(p.food<25&&chance(.5))line='我快饿坏了，附近还有吃的吗？'
   else if(r.talks>2&&q.mood<35&&chance(.45))line='看你这两天没什么精神，想聊聊吗？'
   else if(p.odd&&chance(.6)){line='你听说了吗？'+p.odd;q.odd=p.odd}
   else if(p.trait==='急躁'&&chance(.4)){line='让开点，别挡着我！';s.like-=12;s.trust-=6;q.mood=clamp(q.mood-6)}
   else if(p.cash>50&&q.cash<50&&p.trait==='热心'){p.cash-=20;q.cash+=20;line='这20元先拿去应急吧。';s.trust+=12;support(q,p,s,w.t);p.helped=(p.helped||0)+1;log('交易',p.name+' 接济了 '+q.name+' 20元',p,q)}
  }
  for(let [x,y] of [[p,q],[q,p]]){x.chat=w.t+7;x.chatWith=y.id}
  if(say(p,line,q)){
   heard(p,q)
   let answer=reason?(p.food<25?'超市里有吃的。':p.ill?'去镇医院看看吧。':p.action==='初来乍到'?'可以先找个地方住下。':'你好，我叫'+q.name+'。'):line.startsWith('你听说')?pick(['我也注意到了，得记下来。','真有这回事？','去问问别人吧。']):line.startsWith('让开')?'你怎么能这样说话？':line.includes('20元')?'谢谢你，我会记得的。':pick(['好呀，回头见。','嗯，我也这么想。','今天有点忙，晚些再聊吧。'])
   const yes=offer&&s.trust>=0&&q.mood>25&&chance(.48+q.values.交往/200)
   q.reply={id:p.id,line:offer?(yes?'好，明天在那里见。':'明天我想自己待一会儿。'):answer,t:w.t+2,offer:yes?offer:null}
  }
 }
 function reply(p){
  const {id,line,offer}=p.reply,q=P[id]
  if(say(p,line,q)&&offer)schedule.accept(p,q,offer,line)
  delete p.reply
 }
 function buy(p,a){
  let id=[...([0,3,4,5,6].includes(p.inside)?[p.inside]:[]),0,3,4,5,6,...P.filter(x=>x.shop!=null).map(x=>x.shop)].find(i=>S[i].stock[a]>0)
  if(id==null||p.cash<items[a])return false
  if(!here(p,id)){go(p,id,w.t,'去购物 · ');p.order=a;return true}
  if(p.trait==='热心'&&p.cash>40&&!p.bag.鸡蛋&&a!=='鸡蛋'&&S[id].stock.鸡蛋){
   S[id].stock.鸡蛋--;S[id].cash+=4;p.cash-=4;add(p.bag,'鸡蛋',1)
   log('交易',p.name+' 花4元多买了一个鸡蛋备用',p)
  }
  let n=p.cash>items[a]*3&&S[id].stock[a]>2&&['面包','便当','鸡蛋','蔬菜'].includes(a)?2:1
  if(transfer(S[id],{get cash(){return p.cash},set cash(v){p.cash=v},stock:p.bag},a,n)){
   log('交易',p.name+' 在'+B[id].name+'花'+items[a]*n+'元买了'+n+'份'+a,p);p.action='购买'+a;p.due=w.t+6
   if(a==='衣物'){
    if(!Array.isArray(p.wardrobe)||!p.wardrobe.length)p.wardrobe=[...new Set([p.look.top,p.look.spare].filter(Boolean))]
    let c=fabrics[Math.floor(Math.random()*fabrics.length)]
    for(let k=0;k<8&&p.wardrobe.includes(c);k++)c=fabrics[Math.floor(Math.random()*fabrics.length)]
    p.wardrobe.push(c);p.wardrobeShift=p.wardrobe.length-1-Math.floor(w.t/1440);p.bag.衣物=Math.max(0,(p.bag.衣物||0)-1)
    log('日常',p.name+' 买了一件新衣，衣柜里现在有 '+p.wardrobe.length+' 套',p)
   }
   return true
  }
 }
 function produce(p){
  let shop=S[p.site],a
  if(p.site===42){
   if((shop.stock.果酒||0)>20)return
   if(!transfer(S[0],shop,'水果')){
    if(shop.cash>=6){shop.cash-=6;add(shop.stock,'水果',1)}else return
   }
   add(shop.stock,'水果',-1);add(shop.stock,'果酒',2)
   log('生产',p.name+' 用水果调制了两杯果酒',p);return
  }else if(p.site===4||p.site===5){
   if(w.weather===6||w.temp<0)return
   a=pick(['蔬菜','面粉','鸡蛋']);add(shop.stock,a,4)
  }else if(p.site===6){if((shop.stock.家具||0)>15)return;if(!shop.stock.木材&&!transfer(S[0],shop,'木材'))return;add(shop.stock,'木材',-1);a='家具';add(shop.stock,a,1)}
  else if(p.site===3||p.shop!=null){
   a=p.product||pick(['面包','便当'])
   let recipe=a==='面包'?['面粉','鸡蛋']:['蔬菜','鸡蛋']
   for(let x of recipe)if(!shop.stock[x])transfer(S[0],shop,x)
   if(recipe.some(x=>!shop.stock[x]))return
   for(let x of recipe)add(shop.stock,x,-1)
   add(shop.stock,a,2)
  }else return
  if((S[0].stock[a]||0)<30)transfer(shop,S[0],a,1,Math.floor(items[a]*.8))
  log('生产',p.name+' 在'+B[p.site].name+'产出'+a,p)
 }
 function beg(p){
  if(p.inside!=null||![7,11].includes(p.at))return go(p,pick([7,11]),w.t,'去求助 · ')
  p.action='沿街乞讨'
  let nearby=P.filter(x=>x!==p&&!x.dead&&x.age>=18&&x.inside==null&&Math.hypot(x.x-p.x,x.y-p.y)<65&&(x.cash>=4||x.bag.面包||x.bag.鸡蛋||x.bag.便当||x.bag.蔬菜)&&!(x.gave>w.t))
  if(!nearby.length)return
  let q=pick(nearby)
  if(!live)say(p,'有多余的食物吗？我很饿。',q)
  if(q.trait!=='热心'&&!chance(q.values.互助/220+(q.aim?.kind==='help'?.25:0))){
   log('求助',q.name+' 没有停下脚步，'+p.name+' 没能讨到食物。',p,q);return
  }
  let food=['面包','便当','鸡蛋','蔬菜'].find(a=>q.bag[a])
  let amount=Math.min(10,q.cash)
  if(food){q.bag[food]--;add(p.bag,food,1)}
  else{q.cash-=amount;p.cash+=amount}
  q.gave=w.t+300;p.mood=clamp(p.mood+12);relation(p,q).trust+=10
  support(p,q,relation(p,q),w.t);q.helped=(q.helped||0)+1
  log('求助',q.name+' 给了 '+p.name+' '+(food||amount+'元'),p,q)
 }
 function mind(p){
  decayEmotions(p,P,w.t)
  if(p.age>=18){
   if(p.ill||p.health<45)feel(p,'焦虑',4)
   if(p.arrears>0||p.cash<20)feel(p,'焦虑',3)
  }
  if(p.age>=6&&!['睡觉','午睡'].includes(p.action)&&!(p.thought?.t>w.t-240)&&chance(.21)){
   const top=topEmotion(p)
   const isBoss=S.some(s=>s?.boss===p.id)
   const mDay=w.t%1440,locNm=B[p.inside??p.at]?.name||'街上'
   const emoMap={
    悲痛:['心里空落落的，总想起离开的人。','走在老街上，不知怎么又想起以前的旧事。'],
    焦虑:['总觉得心里不太踏实，手头的事还得再核对一遍。','最近事赶事，得抽空理理思路才行。'],
    孤独:['忙完一圈，身边好像连个搭话的人都没有。','晚上路灯亮起来的时候，最想找人喝杯热茶。'],
    愧疚:['想起之前那件事，心里还是有点过意不去。','回头找机会当面道个歉吧。'],
    羡慕:['看别人把小日子打理得挺红火，自己也得加把劲。','人家都开上新店了，我也得琢磨点门道。'],
    欣喜:['今天心情真舒坦，连河风都轻快了些。','难得这么顺心，晚点买点好吃的犒劳自己！']
   }
   let feeling=''
   if(p.health<40)feeling=pick(['浑身不得劲，再硬撑怕是要耽误事，得去镇医院瞧瞧。','这身子骨亮红灯了，还是早点找医生开点药稳妥。'])
   else if(p.food<25)feeling=p.cash<4?pick(['兜里只剩几个钢镚，肚子又咕咕叫，真不好意思开口求人。','今天手头太紧了，先去广场转转看有没有热心街坊。']):pick(['肚子有点抗议了，待会儿去餐厅整一份热乎便当！','忙得连饭点都忘了，买点新鲜蔬菜回家下碗面吧。','闻着街边香味就馋了，先去超市挑点吃的垫垫肚子。','干完手头这点活，必须好好吃顿热饭。'])
   else if(p.energy<28)feeling=pick(['眼皮直打架，今天真消耗体力，想早点回去躺平。','腿都走酸了，今晚说什么也得早点睡觉。'])
   else if(isBoss&&chance(.35))feeling=pick(['琢磨着今晚复盘下店里客流，看看价格定得合不合适。','当老板不容易啊，既要顾着口碑又得算清账本。'])
   else if([2,3,7,8].includes(w.weather)&&chance(.35))feeling=pick(['这场'+weather[w.weather]+'下得真密，幸好出门前留了心眼。','外面湿漉漉的，待在'+locNm+'里听雨倒也惬意。'])
   else if(mDay>1080&&chance(.3))feeling=pick(['华灯初上了，拾光镇的夜景比白天还柔和。','一天又快过去了，希望明天顺顺利利的。'])
   else if(top&&emoMap[top.key])feeling=pick(emoMap[top.key])
   else if(p.mood<25)feeling=pick(['心里有点闷，想去河岸走走吹吹风。','找个信得过的老朋友聊聊天或许会好受些。'])
   else feeling=p.reason||pick([`在${locNm}待着还挺舒服，顺便看看街坊们都在忙啥。`,`回头攒够钱，真想离「${p.goal}」更近一步。`,`今天天气${weather[w.weather]}，${windDirs[w.windDir??0]}风吹得挺清爽。`])
   if(feeling)think(p,feeling)
  }
  if(p.age<18)return
  if(!p.food||p.health<35)p.mood=clamp(p.mood-3)
  else if(p.food>45&&p.health>60&&chance(.15))p.mood=clamp(p.mood+2)
  if(p.mood>15){
   if(p.distress>=24)log('心理',p.name+' 的状态逐渐好转。',p)
   p.distress=0;return
  }
  p.distress=(p.distress||0)+1
  if(p.distress===24){log('心理',p.name+' 陷入持续低落，想找人谈谈。',p)}
  if(p.distress<24||p.action==='睡觉')return
  const q=P.find(x=>x!==p&&!x.dead&&x.age>=18&&x.action!=='睡觉'&&p.inside===x.inside&&(p.inside!=null||Math.hypot(p.x-x.x,p.y-x.y)<60)&&(x.trait==='热心'||x.job==='医生'||x.id===p.partner||x.rel[p.id]?.trust>6))
  if(q&&chance(.28)){
   p.mood=clamp(p.mood+20);relation(p,q).trust+=8
   support(p,q,relation(p,q),w.t);q.helped=(q.helped||0)+1
   log('心理',q.name+' 留下来陪伴了 '+p.name,p,q)
  }else if(p.distress>=72&&p.distress%24===0&&chance(.03))die(p,'因自杀离世')
 }
 function intimate(p,q){
  if(!eligible(p,q,P)||p.inside==null||p.inside!==q.inside)return
  const couple=p.partner===q.id&&q.partner===p.id
  if(couple?p.inside!==p.home||q.home!==p.home:p.inside!==47||p.date!==q.id||q.date!==p.id||p.stay<=w.t||q.stay<=w.t)return
  let willing=(a,b)=>a.health>60&&a.energy>20&&a.food>20&&a.mood>35&&a.action!=='睡觉'&&!(a.hold>w.t)&&!(a.privateUntil>w.t)&&a.rel[b.id]?.like>8
  if(!willing(p,q)||!willing(q,p))return
  // 家庭场景禁止有其他同住家人在场；酒店场景按房号隔离，不同房间互不干扰
  if(couple&&P.some(x=>x!==p&&x!==q&&!x.dead&&x.inside===p.inside))return
  if(!couple&&P.some(x=>x!==p&&x!==q&&!x.dead&&x.inside===47&&x.hotelRoom===p.hotelRoom))return
  if(p.decideAfter>w.t||q.decideAfter>w.t)return
  p.decideAfter=q.decideAfter=w.t+120
  let agrees=(a,b)=>chance(Math.min(.92,.25+a.rel[b.id].like/110+a.interests.社交/25))
  if(!agrees(p,q)||!agrees(q,p))return
  let kind=couple?'伴侣共度时光':p.partner!=null||q.partner!=null?'婚恋关系外的秘密约会':'双人约会休息'
  const roomTag=p.inside===47&&p.hotelRoom?' '+p.hotelRoom+' 房':''
  const actLabel=couple?'拥抱依偎 · 共度时光':'拉帘休息 · 亲密互动'
  for(let [a,b] of [[p,q],[q,p]]){
   if(!couple&&a.partner!=null){
    a.affair=b.id
    const partner=P[a.partner]
    if(!partner.dead&&chance(.18)){relation(partner,a).trust-=25;partner.mood=clamp(partner.mood-22);save({t:w.t,kind:'私密',msg:partner.name+' 发现 '+a.name+' 隐瞒了一段关系，双方发生争执。',a:partner.id,b:a.id,place:47})}
   }
   a.privateUntil=w.t+720;delete a.date;a.due=w.t+35;a.action=actLabel
   a.intimFx={t:w.t,until:w.t+16,kind:couple?'warm':'comedy'}
   let r=relation(a,b);r.last=w.t;r.intimacy=(r.intimacy||0)+1;r.historyType=kind
   a.mood=clamp(a.mood+rand(12)-2)
  }
  const warmLines=['今晚早点休息吧，要是以后有个小家伙陪我们就好了。','拉上窗帘啦，终于能安静待一会儿了。','最近你辛苦了，快过来靠着歇会儿。']
  p.bubble=pick(warmLines);p.listener=q.id;p.until=w.t+10
  if(chance(.22)){
   const neighbor=P.find(x=>x!==p&&x!==q&&!x.dead&&x.age>=18&&x.home===p.home)
   if(neighbor)save({t:w.t,kind:'日常',msg:neighbor.name+' 差点敲门打扰到 '+p.name+' 和 '+q.name+'，尴尬地笑着溜走了！',a:neighbor.id,b:p.id,place:p.inside})
  }
  save({t:w.t,kind:'私密',msg:p.name+' 与 '+q.name+' 在'+B[p.inside].name+roomTag+'拉帘休息、聊天并'+kind+'（成年人双方自愿）。',a:p.id,b:q.id,place:p.inside})
 }
 const parkZones=[
 [-66,-30,22,16], // 西北草坪（远离池塘）
 [-58,-4,36,24],  // 中西大草坪
 [-62,22,34,12],  // 西南入口草坪
 [-28,-38,24,12], // 北侧秋千长椅后林荫道
 [-22,22,16,12],  // 西南岸边（严格在池塘椭圆 x=38,r=38 之外）
]
function pushOutOfPond(x,y){
 const px=B[7].x+38,py=B[7].y,rx=43,ry=43
 const nx=(x-px)/rx,ny=(y-py)/ry,d=Math.hypot(nx,ny)
 if(d<1){
  const ang=d>0.001?Math.atan2(ny,nx):Math.PI
  return [px+Math.cos(ang)*rx,py+Math.sin(ang)*ry]
 }
 return [x,y]
}
function outdoorSpot(dest,b,P,self){
 if(dest===7){
  for(let k=0;k<18;k++){
   const [x0,y0,w,h]=parkZones[rand(parkZones.length)]
   const x=b.x+x0+rand(w),y=b.y+y0+rand(h)
   const crowded=P.some(q=>q!==self&&!q.dead&&q.inside==null&&q.at===7&&Math.hypot(q.x-x,q.y-y)<13)
   if(!crowded)return [x,y]
  }
  const [x0,y0,w,h]=parkZones[rand(parkZones.length)]
  return [b.x+x0+rand(w),b.y+y0+rand(h)]
 }
 if(dest===11){
  // 广场喷泉半径约 30px，所有到访居民绕喷泉外圈站立，绝不踩水穿模。
  const ang=Math.random()*Math.PI*2,rad=36+rand(20)
  return [b.x+Math.cos(ang)*rad*1.15,b.y+Math.sin(ang)*rad*.85]
 }
 if(dest===43)return [b.x+rand(120)-60,b.y+rand(56)-24]
 return [b.x+rand(84)-42,b.y+rand(26)-6]
}
function leisure(p,m){
  if(!p.values)reflect(p,P,w.t,log)
  let options=[],rain=[2,3,4].includes(w.weather),tired=p.energy<35
  const parkCrowd=P.filter(q=>!q.dead&&q.inside==null&&q.at===7).length
  const parkMult=parkCrowd>=12?0.22:parkCrowd>=8?0.5:1
  function offer(id,action,why,interest,base,cost=0,run=false,friend){
   if(cost&&!affordable(p,cost)||base<=0)return
   let score=base*(1+(p.interests[interest]||0)*.35)*(p.recent===action?.18:1)
   if(id===7)score*=parkMult
   if(outdoors.includes(id)&&rain)score*=.12
   if(cost)score*=1.3-p.values.节俭/100
   if(interest==='社交')score*=.5+p.values.交往/100+(p.aim?.kind==='friends'?1:0)+((p.emotions?.孤独||0)>=30?.7:0)
   if(id===p.home&&((p.emotions?.悲痛||0)>=40||(p.emotions?.焦虑||0)>=45))score*=1.5
   if(interest==='阅读'&&p.aim?.kind==='study')score*=2
   if(interest==='经营')score*=.5+p.values.进取/70
   options.push({id,action,why,interest,score,cost,run,friend})
  }
  if(p.age>=18&&affordable(p,50)&&!w.animals.some(a=>a.owner===p.id)&&w.animals.some(a=>a.store))offer(49,'看看待领养的小动物','想找个陪伴','自然',1)
  if(p.age>=18&&!p.duty&&p.job!=='警察'&&!(p.offense>w.t)&&(p.trait==='贪心'||p.home==null)){
   let neighbor=pick(P.filter(q=>q.home!=null&&!q.dead&&q.home!==p.home))
   if(neighbor)offer(neighbor.home,'登门拜访','想找个落脚的地方','社交',.5)
  }
  if(p.home!=null)offer(p.home,'在家休息',tired?'想歇一会儿':'想回家坐坐','',tired||m>1190?22:2)
  if(!rain&&!tired&&m<1170){
   const play=p.age<18?pick(['jump','swing','kick']):pick(['sit','stretch'])
   options.push({id:7,type:play,score:(p.age<18?10:2.5)*parkMult})
   if(p.age>=12&&affordable(p,p.bag.鱼竿?5:35))options.push({id:7,type:'fish',score:p.interests.钓鱼*.85*parkMult})
  }
  if(p.bag.鲜鱼&&S[3].cash>=12)options.push({id:3,type:'sell',score:25})
  offer(7,'在公园慢走','想出门透透气','自然',2)
  if(p.age>=18&&m>=480&&m<1050&&(p.cash<140||p.aim?.kind==='save'))offer(43,'在森林伐木','想砍些木材卖柴火贴补家用','自然',2.2)
  if(p.age>=18&&m>=600&&m<1200&&p.bag.木材>0)offer(6,'送木材去工坊','把砍来的木材卖给工坊','经营',8)
  if(p.age>=18&&m>=1050&&m<1260&&(p.cash<120||p.values.进取>60))offer(11,'摆摊卖小吃','趁晚上市集赚点外快','经营',1.8)
  offer(43,'在森林观鸟','想去林子里听鸟鸣','自然',m<1040?2.5:0)
  offer(11,'在广场拉琴','想给过路的人演奏','音乐',2.5)
  if(p.age>=18&&m<660)offer(7,'在公园打太极','想舒活筋骨，静一静心','运动',1.4)
  if(p.age>=12)offer(7,'在公园写生','想把眼前的景色画下来','自然',m<1100?1.8:0)
  if(p.age>=15&&m>=600&&m<1000)offer(11,'在广场唱歌','想给路过的人唱两句','音乐',2)
  if(p.age>=15&&m>=1080)offer(11,'在广场跳舞','想跟着节奏跳一会儿','音乐',2)
  if(p.age>=12&&m<1150)offer(11,'在广场下棋','想找人摆一盘棋','社交',2)
  if(p.age<18&&!rain&&!tired&&m<1170)offer(11,'在广场拍手歌','想和伙伴玩拍手歌','音乐',1.5)
  if(p.age>=16&&!rain&&m<700)offer(7,'在公园练瑜伽','想拉伸身体，静一静心','运动',1.3)
  if(!rain)offer(11,'在广场做深蹲','想练一练腿脚','运动',1)
  if(!rain)offer(43,'在森林吹口哨','想哼一首随身的小调','音乐',1.2)
  if(p.age>=12)offer(43,'在森林听鸟叫','想闭眼听听林子里的声音','自然',2)
  if(m>=600&&m<1100)offer(11,'在广场拍照','想把今天的光景拍下来','社交',1.5)
  if(p.age>=12&&m>=600)offer(11,'在广场讲笑话','想说个笑话逗大家','社交',1.5)
  if(p.age<18)offer(11,'在广场欢呼','想给伙伴加油叫好','社交',1)
  if(p.home!=null){
   offer(p.home,'在家打游戏','想连网放松打两局游戏','运动',p.age<35?2.2:0.5)
   offer(p.home,'在家大扫除','想把家里收拾干净','自然',1)
   offer(p.home,'在家拖地','地上该拖一拖了','自然',.8)
   offer(p.home,'在家织毛衣','想给家人织点东西','自然',1)
   offer(p.home,'在家缝补衣服','有件衣服该补一补了','自然',.8)
  }
  offer(44,'读书做笔记',p.goal.includes('店')?'想学经营':'想找本新书','阅读',m<1210?3:0)
  offer(45,'喝咖啡','想换个环境坐坐','社交',3,8)
  offer(46,'做力量训练','想锻炼身体','运动',tired||p.health<65?0:3,6)
  offer(3,'在餐厅聚餐','想尝尝新菜','美食',S[3].stock.便当>0?2:0,14)
  if(m<670)offer(48,'逛早市','想买新鲜水果','美食',S[0].stock.水果?4:0,5)
  if(m<640&&(p.cash<100||p.aim?.kind==='save')&&p.age>=18)offer(48,'摆摊卖水果','手头紧，想赚点生活费','经营',S[0].stock.水果?12:0)
  if(m<635&&!rain&&!tired&&p.health>70)offer(7,'晨跑',p.mood<50?'想跑跑步散心':'趁早晨凉快锻炼','运动',4.5,0,true)
  if(p.age>=18&&m>=1020)offer(42,'在酒吧听音乐小酌','想放松听现场演奏','音乐',isWeekend(w.t)?10.5:8,14)
  if(p.age>=16&&m>=540&&m<=1260)offer(45,'在咖啡馆喝手冲','想找个安静角落喝杯咖啡','美食',6.5,12)
  if(p.age>=16&&!tired&&p.health>60)offer(46,'在健身房锻炼','想保持好身材和体能','运动',6,10)
  if(p.age>=12)offer(44,'在图书馆看书','想充充电看看新书','阅读',5.5,0)
  // 360行新开店铺动态权重系统（雨露均沾 + 冷启动扶持）：
  // 不再死板只取全局 Top 5（否则第 6~40 家新店永远零客流），而是按【客群匹配 × 口碑 × 新店72h加成 × 低客流扶持 × 促销/热度】加权随机抽取 6 家入池，让每家新店都有真实进店客流！
  if(p.age>=12&&m>=510&&m<=1350){
   const shopCands=[]
   for(const pl of w.plots||[]){
    if(!pl.open||pl.closed||pl.kind<3)continue
    const ik=pl.industryKey||inferIndustryKey(pl.name,pl.kind)
    const ind=getIndustry(ik)
    if(ind.mode==='factory'&&!['bakery','dried_fruit'].includes(ik))continue // 煤矿/钢铁/建材/木器/饲料厂不作为逛街消费场所
    const fit=scoreCustomerFit(p,ik,w)
    if(fit<0.25)continue
    const sh=S[pl.id]||{}
    const fee=Math.max(6,Math.round((sh.price||ind.defaultPrice)*0.85))
    if(p.cash<fee)continue
    const ratingMul=0.45+((pl.rating??76)/100)*0.85
    const isNewShop=(w.t-(pl.ready||0))>=0&&(w.t-(pl.ready||0))<4320
    const newBonus=isNewShop?2.1:1.0
    const coldBonus=(pl.visitorsToday||0)===0?2.4:(pl.visitorsToday||0)<3?1.5:1.0
    const promoBonus=sh.promo&&sh.promo.until>w.t?1.5:1.0
    const buzzBonus=1+Math.min(0.45,(pl.hotBuzz||0)*0.08)
    const priceRatio=(sh.price||ind.defaultPrice)/Math.max(1,ind.defaultPrice)
    const priceMul=priceRatio>1.25?0.7:priceRatio<0.88?1.25:1.0
    const score=fit*ratingMul*newBonus*coldBonus*promoBonus*buzzBonus*priceMul*(isWeekend(w.t)?1.2:1.0)
    shopCands.push({pl,ind,fee,isNewShop,score})
   }
   // 按权重不放回抽样 6 家店入池，确保冷门新店与热门店雨露均沾
   const pickedShops=[]
   const pool=shopCands.slice()
   while(pickedShops.length<6&&pool.length){
    const sum=pool.reduce((a,b)=>a+b.score,0)
    let r=Math.random()*sum,idx=0
    for(let i=0;i<pool.length;i++){r-=pool[i].score;if(r<=0){idx=i;break}}
    pickedShops.push(pool.splice(idx,1)[0])
   }
   for(const c of pickedShops){
    const wt=Math.min(11,Math.max(3.6,c.score*2.6))
    const why=c.isNewShop?`听说新开了「${c.pl.name}」，过去尝鲜看看`:`去「${c.pl.name}」体验${c.ind.services?.[0]||'特色服务'}`
    offer(c.pl.id,(c.isNewShop?'探新店 · ':'逛')+c.pl.name,why,'社交',wt,c.fee)
   }
  }
  for(let [i,r] of Object.entries(p.rel)){
   let q=P[i]
   if(!q)continue
   if(q.dead&&!q.burial&&(r.like>25||q.id===p.partner||p.parents.includes(q.id)))options.push({id:10,type:'visit',target:q.id,score:(p.emotions?.悲痛||0)>=30?9:3})
   else if(!q.dead&&!q.path&&r.like>=8&&r.trust>=3&&!distant(p,q,w.t)&&[7,11,44,45,46,48].includes(q.at)){
    offer(q.at,'找'+q.name+'聊天',r.note||'想和熟人聊聊','社交',r.misses?.4:3,0,false,q.id)
   }
  }
   if(p.age>=18&&p.cash>=items.衣物&&(p.wardrobe?.length||0)<10&&m<1150&&chance(.12))
    options.push({id:0,action:'去超市挑新衣',why:'想换身新衣服',interest:'社交',score:1.5,clothes:true})
   if(p.hygiene<60&&p.home!=null)
    options.push({id:p.home,action:'在家洗澡换衣',why:'身上有点脏了',interest:'',score:2+(60-p.hygiene)/15,wash:true})
   let ticket=Math.random()*options.reduce((s,o)=>s+o.score,0)
  const choice=options.find(o=>(ticket-=o.score)<=0)||options[0]
  if(choice.type&&recreation.start(p,choice.type,choice.target))return
  p.plan=choice;p.reason=choice.why
  if(p.inside===choice.id||p.at===choice.id&&outdoors.includes(p.at))return arrive(p)
  go(p,choice.id,w.t,choice.run?'晨跑 · ':choice.action==='在公园慢走'?'慢走 · ':'去往 · ')
 }
 function arrive(p){
  let o=p.plan;delete p.plan
  if(escortArrive(p))return
  const isNewPlotShop=o&&o.id>=baseCount
  if(!o||p.at!==o.id||(o.cost&&(isNewPlotShop?p.cash<o.cost:!affordable(p,o.cost))))return
  if(o.type)return recreation.arrive(p,o)
  if(o.wash){p.hygiene=100;p.mood=clamp(p.mood+2);log('日常',p.name+' 洗了澡，换上干净衣服',p)}
  if(o.clothes){
   if(p.cash>=items.衣物&&S[0].stock.衣物>0){buy(p,'衣物');p.due=w.t+15+rand(15);p.mood=clamp(p.mood+2)}
   else{p.action='没买成新衣';p.due=w.t+6}
   return
  }
  if(o.friend!=null){
   const q=P[o.friend]
   if(!near(p,q)||distant(p,q,w.t)){p.action='没碰到'+q.name+'，在附近歇脚';p.due=w.t+8;return}
   p.due=w.t+8;p.action='想找'+q.name+'聊聊'
   if(!(p.nextTalk>w.t||q.nextTalk>w.t))meet(p,q)
   return
  }
  if(o.custom){p.action=o.action;p.due=w.t+15+rand(36);log('日常',p.name+' · '+o.action+'（'+o.why+'）',p);return}
  if(o.id===49&&affordable(p,50)&&chance(.55)&&!w.animals.some(a=>a.owner===p.id)){
   let pet=pick(w.animals.filter(a=>a.store))
   if(pet){pet.store=false;pet.owner=p.id;pet.at=49;p.cash-=50;S[49].cash+=50;log('宠物',p.name+' 花50元领养了'+pet.type+'「'+pet.name+'」',p)}
  }
  let shop=S[o.id]
  if(o.action==='在森林伐木'){
   add(p.bag,'木材',1);p.energy=clamp(p.energy-10);p.action='在森林伐木';p.due=w.t+28+rand(12)
   log('生产',p.name+' 在森林砍伐并整理了 1 捆木材。',p,null,43);return
  }
  if(o.action==='送木材去工坊'&&p.bag.木材>0){
   const n=p.bag.木材,price=Math.min(S[6].cash,n*14)
   if(price>0){p.bag.木材=0;S[6].stock.木材=(S[6].stock.木材||0)+n;S[6].cash-=price;p.cash+=price;log('交易',p.name+' 向工坊出售 '+n+' 捆木材，收入 '+price+' 元。',p,null,6)}
   p.action='在工坊交货';p.due=w.t+10;return
  }
  if(o.action==='摆摊卖小吃'){
   const earned=p.cash>2?6+rand(12):10+rand(10)
   p.cash+=earned;p.mood=clamp(p.mood+4);p.action='摆摊卖小吃';p.due=w.t+45+rand(20)
   log('交易',p.name+' 在广场摆摊卖小吃，收入 '+earned+' 元。',p,null,11);return
  }
  if(o.id===3){
   if(!shop.stock.便当)return
   shop.stock.便当--;p.food=clamp(p.food+35)
  }
  if(o.id===48){
   if(!S[0].stock.水果)return
   if(!o.cost){
    if(p.cash<3||p.bag.水果)return
    p.cash-=3;S[0].cash+=3;S[0].stock.水果--;add(p.bag,'水果',1)
   }else{
    let seller=P.find(q=>q.inside==null&&q.at===48&&q!==p&&q.bag.水果&&q.action==='摆摊卖水果')
    if(seller){seller.bag.水果--;seller.cash+=5;p.cash-=5;log('交易',p.name+' 向 '+seller.name+' 花5元买了水果',p,seller);o.cost=0}
    else{S[0].stock.水果--;shop=S[0]}
    p.food=clamp(p.food+12)
   }
  }
  if(o.id===45&&affordable(p,o.cost+10)){
   const snack=['面包','果干'].find(a=>shop.stock[a]>0)
   if(snack){shop.stock[snack]--;o.cost+=10;p.food=clamp(p.food+20);o.action+='、吃'+snack}
  }
  if(o.cost){
   p.cash-=o.cost
   if(shop)shop.cash=(shop.cash||0)+o.cost
   if(o.id>=baseCount){
    const lot=w.plots?.[o.id-baseCount]
    if(lot){
     lot.visitorsToday=(lot.visitorsToday||0)+1
     lot.revenueToday=(lot.revenueToday||0)+o.cost
     lot.profit=(lot.profit||0)+o.cost
    }
   }
   log('交易',p.name+' 在'+B[o.id].name+'消费'+o.cost+'元',p,null,o.id)
  }
  if(o.action==='晨跑'||o.id===46)p.energy=clamp(p.energy-9)
  if(o.id===p.home)p.energy=clamp(p.energy+10)
  if(o.interest)p.interests[o.interest]=Math.max(0,Math.min(10,p.interests[o.interest]+rand(3)-1))
  p.action=o.action;p.recent=o.action;p.due=w.t+15+rand(46)
  p.mood=clamp(p.mood+rand(7)-2)
  log('日常',p.name+' · '+p.action+'（'+o.why+'）',p)
 }
  // 傍晚同住的人在家时，用家里的存粮做一顿饭；同住的人每天至多一顿。
  function dinnerPick(family,count){
   const portions=Math.max(1,Math.ceil(count/2));
   for(const dish of dinnerDishes)if(Object.entries(dish.use).every(([a,n])=>family.reduce((s,x)=>s+(x.bag[a]||0),0)>=n*portions))return {dish,portions}
  }
  function schoolParent(p,m,morning){
   if(p.job!=='学生'||p.age>=12)return null
   return p.parents.map(i=>P[i]).find(q=>q&&!q.dead&&q.age>=18&&q.home===p.home&&(!morning||q.inside===p.home)&&!q.path&&!q.activity&&!q.emergency&&!q.duty&&!q.mourning&&q.health>=60&&!(q.chat>w.t)&&q.meeting==null&&!(q.hold>w.t)&&!q.escortRole)
  }
  function escortArrive(p){
   if(p.escortRole==='drop'){
    const q=P[p.escortWith],child=p.age<18?p:q
    p.escortRole=null
    if(!q||!child||p.at!==child.site)return true
    p.action=p.age<18?'和'+q.name+'到校门口':'送'+q.name+'到校门口'
    p.due=w.t+2
    return true
   }
   if(p.escortRole==='pick'){
    const c=P[p.escortWith];p.escortRole=null
    if(c&&!c.dead&&c.inside===p.at&&c.escortRole==='waitPick'){
     c.escortRole=null;c.escortWith=null;c.action='和'+p.name+'一起回家';p.action='接'+c.name+'放学'
     p.due=c.due=w.t+6
     log('家庭',p.name+' 接 '+c.name+' 放学',p,c,p.at)
     const r=relation(p,c),r2=relation(c,p);r.trust=clamp(r.trust+1);r2.trust=clamp(r2.trust+1);p.mood=clamp(p.mood+1);c.mood=clamp(c.mood+1)
     go(c,p.home,w.t,'和'+p.name+'回家 · ');go(p,p.home,w.t,'接'+c.name+'放学回家 · ')
     return true
    }
    return true
   }
   return false
  }

 function plan(p){
  let t=w.t,m=t%1440,h=p.home??7,day=Math.floor(t/1440)
  p.due=t+15+rand(25)
  // 在押服刑人员严禁被日常作息/露宿/外出调度拉出监狱！
  if(p.prison&&p.prison.until>t&&!p.prison.escaped)return
  if(p.hold>t&&p.food>=22)return
  delete p.reason
  if(p.food<25){
   const ed=['便当','面包','蔬菜','鸡蛋','水果','果干','鲜鱼']
   const has=ed.find(x=>p.bag?.[x]>0)
   if(has){p.bag[has]--;p.food=clamp(p.food+65);p.starved=0;p.action='吃'+has;return}
   if(p.cash>=4&&['便当','面包','蔬菜','鸡蛋','水果','果干'].some(x=>buy(p,x))){delete p.stay;return}
  }
  if(p.inside===47){
   let guest=P.find(q=>q!==p&&!q.dead&&q.inside===47)
   if(guest)intimate(p,guest)
   if(p.stay>t){p.action='在旅店休息';return}
  }
  if(p.dreamRecall&&m>=p.wake&&m<p.bed&&p.age>=3){
   if(p.action==='睡觉'){p.bed=1260+rand(150);p.wake=360+rand(110)}
   p.action='起床';wakeDream(p);return
  }
  if(p.forced!=null){
   // 深夜 23:30-05:00 非急救/非值班不再被闲逛指令拖在街上，优先回家睡觉
   if((m>=1410||m<300)&&!p.duty&&!p.emergency&&p.forced!==1&&p.forced!==47&&p.forced!==h){
    delete p.forced;delete p.idea
   }else{
    let id=p.forced;delete p.forced
    if(p.idea&&p.idea.id===id){p.plan=p.idea;p.reason=p.idea.why;delete p.idea}
    if(p.inside===id&&p.plan)return arrive(p)
    go(p,id,t);return
   }
  }
  if(p.age<6&&m>=p.wake&&m<p.bed){
   if(!here(p,h))return go(p,h,t)
   if(p.dreamRecall)wakeDream(p)
   p.action=p.age<1?'在地垫上爬行':pick(['在家玩耍','翻看绘本','搭积木'])
   return
  }
  if(m>=p.bed||m<p.wake){
   if(!here(p,h))return go(p,h,t,p.home==null?'露宿 · ':'回家 · ')
   if(p.action!=='睡觉'){
    p.action='睡觉'
    if(p.dream)enterDream(p)
    else if(chance(p.mood<40?.65:.4)){
     let d=pick(p.memory)?.msg||p.goal
     log('梦境',p.name+' 梦见自己站在河边，脑海里反复浮现「'+d.slice(0,44)+'」',p)
     ask(p,'根据经历做一个短梦，梦境不代表事实')
    }
   }
   return
  }
  // 取消固定每日/每两日定时复盘，改为仅在身体不适、饥饿、贫困、心情低落等状态不好时按需触发 AI 分析
  if(p.action==='睡觉'){
   p.action='起床'
   p.bed=1260+rand(95);p.wake=360+rand(100)
  }
  // 白天患病且有就诊条件或健康偏低时优先去医院看病，避免发烧一直拖着掉体力
  if(p.ill&&p.age>=6&&p.inside!==2&&!p.emergency&&!p.duty&&(p.cash>=15||p.health<68)){
   return go(p,2,t,'🤒 前往医院看病 · ')
  }
  if(p.order){let a=p.order;delete p.order;if(buy(p,a))return}
  if(p.energy<24&&p.age>2&&p.food>=15){
   if(!here(p,h))return go(p,h,t,'疲惫回家休息 · ')
   p.action='午睡';p.energy=clamp((p.energy||0)+28);if(p.dream)enterDream(p);return
  }
  if(p.ill||p.health<65&&p.food>=46){
   if(p.inside!==1)return go(p,1,t,'去看病 · ')
   if(p.ill){
    const severe=/重伤|重症|肺炎|突发/.test(p.ill)
    if(severe&&chance(0.08)){
     log('生死',`🏥 ${p.name} 因「${p.ill}」在医院抢救无效，不幸离世。`,p,null,1)
     die(p,`因${p.ill}抢救无效离世`)
     return
    }
    log('健康',`${p.name} 到医院治疗${p.ill}${severe?'（病情危重，全力抢救后脱险）':''}，已康复出院`,p,null,1)
    delete p.ill
    p.energy=Math.max(58,p.energy||58)
   }
   p.action='康复休养';p.health=clamp(p.health+(p.health<40?22:26));return
  }
  // 防止已经康复出院但 action 仍残留“晕厥/急救/送医”文字
  if(!p.ill&&/晕厥|急救|送医/.test(String(p.action||''))){p.action='街头漫步'}
  if(p.age>=6&&h!=null&&m>=1020&&m<1130&&!working(p,m,t)){
   const family=P.filter(x=>!x.dead&&x.home===h)
   if(family.length>1&&!family.some(x=>x.familyMealDay===day)){
    const homeFolks=family.filter(x=>x.inside===h&&x.action!=='睡觉'&&!x.path)
    const dinner=dinnerPick(family,Math.max(2,homeFolks.length))
    if(dinner){
     if(p.inside!==h)return go(p,h,t,'回家吃晚饭 · ')
     if(p.age<18||homeFolks.length<2||!homeFolks.some(x=>x.age>=18)){p.action='等家人回家吃晚饭';p.due=t+5;return}
     for(const [a,n] of Object.entries(dinner.dish.use)){
      let need=n*dinner.portions
      for(const x of family){const take=Math.min(need,x.bag[a]||0);if(take){x.bag[a]-=take;need-=take}if(!need)break}
     }
     for(const x of homeFolks){
      x.food=clamp(x.food+dinner.dish.food);x.mood=clamp(x.mood+dinner.dish.mood);x.due=t+18+rand(14)
      feel(x,'孤独',-15);feel(x,'欣喜',16)
      x.action=x===p?'做晚饭':'吃'+dinner.dish.name
     }
     for(let i=0;i<homeFolks.length;i++)for(let j=i+1;j<homeFolks.length;j++){
      const a=relation(homeFolks[i],homeFolks[j]),b=relation(homeFolks[j],homeFolks[i])
      a.like=clamp(a.like+2);b.like=clamp(b.like+2);a.trust=clamp(a.trust+1);b.trust=clamp(b.trust+1)
     }
     for(const x of family)x.familyMealDay=day
     p.skills=p.skills||{};p.skills.烹饪=clamp((p.skills.烹饪||0)+1);p.recent='做晚饭'
     const used=Object.entries(dinner.dish.use).map(([a,n])=>a+'×'+(n*dinner.portions)).join('、')
     const who=homeFolks.filter(x=>x!==p).map(x=>x.name).join('、')
     log('家庭',p.name+' 用'+used+'做了'+dinner.dish.name+'，和'+who+'一起吃晚饭',p,homeFolks.find(x=>x!==p),h,homeFolks)
     return
    }else if(p.age>=18&&p.cash>=15&&m<1100&&!p.order&&buy(p,pick(['蔬菜','鸡蛋','面粉'])))return
   }
  }

  if(p.food<46&&p.job==='学生'&&p.inside===p.site&&w.shops[p.site].cash>=6&&S[0].stock.鸡蛋){
   S[p.site].cash-=6;S[0].cash+=6;S[0].stock.鸡蛋--;p.food=clamp(p.food+55);p.action='在食堂吃饭'
   log('交易',B[p.site].name+' 出资6元为'+p.name+'提供餐食',p);return
  }
  if(p.food<46){
   if(p.bag.鲜鱼&&p.home!=null){
    if(!here(p,p.home))return go(p,p.home,t)
    p.bag.鲜鱼--;p.food=clamp(p.food+65);p.action='在家煮鱼吃';log('日常',p.name+' 用鱼获做了一顿饭',p);return
   }
   let foods=['便当','面包','蔬菜','鸡蛋','水果','果干']
   if(p.cash<reserve(p)+30||p.values.节俭>65)foods.sort((a,b)=>items[a]-items[b])
   if(p.inside!=null)foods.sort((a,b)=>Number(!!S[p.inside].stock[b])-Number(!!S[p.inside].stock[a]))
   let a=foods.find(x=>p.bag[x])
   if(a){p.bag[a]--;p.food=clamp(p.food+65);p.action='吃'+a;return}
   if(p.age<18&&p.cash<4){
    let adult=p.parents.map(i=>P[i]).find(x=>!x.dead&&x.cash>=10)
    if(adult){adult.cash-=10;p.cash+=10;log('家庭',adult.name+' 给 '+p.name+' 10元餐费',adult,p)}
   }
   if(foods.some(x=>buy(p,x)))return
   if(p.paid===day||p.site===11||p.age<18||(p.site===42?m<1020||m>=1320:m<540||m>=1020))return beg(p)
  }
  if(p.pregnancy){
   const pr=p.pregnancy,father=P[pr.father]
   if(t>=pr.dueAt){
    if(p.inside!==1&&t<pr.dueAt+360){
     if(father&&!father.dead&&!father.path&&father.inside!==1&&!father.emergency)go(father,1,t,'陪'+p.name+'待产 · ')
     return go(p,1,t,'去医院待产 · ')
    }
    deliverBaby(p);return
   }
   if(!pr.checked&&t>=pr.start+4*1440){
    if(p.inside!==1)return go(p,1,t,'去医院产检 · ')
    pr.checked=true;p.action='在医院做产检';p.mood=clamp(p.mood+6);p.due=t+25
    log('健康',p.name+' 在镇医院完成了产检，宝宝状态平稳。',p,father,1)
    return
   }
  }
  if(p.partner!=null){
   let q=P[p.partner]
   if(!q.dead&&p.id<q.id&&m>1120)intimate(p,q)
   if(p.home!=null&&!q.dead&&p.inside===h&&q.inside===h&&t-p.since>4320&&p.id<q.id&&P.length<200&&p.cash+q.cash>250&&p.age>=20&&p.age<46&&q.age>=20&&q.age<46&&!p.pregnancy&&!q.pregnancy&&!(p.postpartumUntil>t)&&!(q.postpartumUntil>t)&&chance(.05)){
    const mother=p.sex==='女'?p:q.sex==='女'?q:p,father=mother===p?q:p
    mother.pregnancy={father:father.id,start:t,dueAt:t+9*1440,checked:false}
    mother.mood=clamp(mother.mood+12);father.mood=clamp(father.mood+12)
    feel(mother,'欣喜',55);feel(father,'欣喜',55)
    relation(mother,father).trust=clamp(relation(mother,father).trust+3)
    relation(father,mother).trust=clamp(relation(father,mother).trust+3)
    log('家庭',mother.name+' 发现自己怀孕了，和 '+father.name+' 期待新生命的到来。',mother,father,h)
    addRumor('怀孕',mother.name+' 怀孕了',mother,1)
   }
  }
  let child=P.find(c=>!c.dead&&c.parents.includes(p.id)&&c.age<6&&c.care!==day)
  if(child){
   if(!p.bag.婴儿用品){if(buy(p,'婴儿用品'))return}
   if(!p.bag.面包&&!p.bag.鸡蛋){if(buy(p,'面包')||buy(p,'鸡蛋'))return}
   if(!p.bag.婴儿用品||!p.bag.面包&&!p.bag.鸡蛋){p.due=t+20}
   else if(!here(p,h))return go(p,h,t)
   else{p.bag.婴儿用品--;p.bag[p.bag.面包?'面包':'鸡蛋']--;child.care=day;child.food=100;p.action='照看'+child.name;log('家庭',p.name+' 使用婴儿用品照看 '+child.name,p,child);return}
  }
  if(p.age>=18&&p.age<65&&p.site!==11&&p.site<50&&!['警察','教师'].includes(p.job)&&p.shop==null&&!p.job.includes('老板')&&p.cash<30&&chance(.08)){
   p.site=11;p.job='待业';log('日常',p.name+' 因收入太低辞职了。',p)
  }
  if(p.age>=18&&p.age<65&&p.job==='待业'&&(p.cash<130||p.aim?.kind==='save')&&chance(.04+p.values.进取/1000)){
   p.site=pick([0,3,4,5,6]);p.job=({0:'超市员工',3:'厨师',4:'农场工人',5:'农场工人',6:'工匠'})[p.site]
   log('日常',p.name+' 找到了新工作：'+p.job,p)
  }
  if(p.home!=null&&p.age>=18&&p.age<65&&p.site===11&&p.cash>=220&&affordable(p,150)&&p.shop==null&&chance(.01+p.values.进取/2400)&&!P.some(x=>x.shop===h)){
   p.shop=p.site=h;p.job='个体店主';p.product=pick(['面包','便当']);p.cash-=150;S[h].cash+=150
   log('交易',p.name+' 发现附近有早餐需求，投入150元开了'+p.product+'店。',p)
  }
  if(working(p,m,t)){
   if(!here(p,p.site)){
    if(p.job==='学生'&&p.age<12&&p.dropDay!==day&&!p.escortRole){
     const par=schoolParent(p,m,true)
     if(par){
      p.dropDay=day;p.escortRole='drop';p.escortWith=par.id
      par.escortRole='drop';par.escortWith=p.id
      p.mood=clamp(p.mood+2);par.mood=clamp(par.mood+2)
      const r=relation(p,par),r2=relation(par,p);r.trust=clamp(r.trust+1);r2.trust=clamp(r2.trust+1)
      log('家庭',par.name+' 送 '+p.name+' 去'+B[p.site].name+'上学',par,p,p.site)
      go(p,p.site,t,'和'+par.name+'一起去上学 · ');go(par,p.site,t,'送'+p.name+'上学 · ')
      return
     }
    }
    return go(p,p.site,t,p.job==='学生'?'上学 · ':'上班 · ')
   }
   const label=p.job==='学生'?'':workLabel(p.job)
   p.action=p.job==='学生'?'上课':'工作中 · '+p.job+(label?' · '+label:'')
   if(p.job==='医生'){
    const patient=P.find(x=>x.id!==p.id&&!x.dead&&x.ill&&x.inside===p.site)
    if(patient)p.action='工作中 · 医生 · 为'+patient.name+'诊病'
   }
   if(p.job!=='学生'&&p.site<baseCount){
    produce(p)
    if(p.paid!==day){
     const jb=String(p.job||'')
     const sk=Math.floor((p.skills?.[p.major]||0)/15)
     const baseWage=/董事长|大亨|老板|农场主|主理人/.test(jb)||p.shop!=null?50
      :/医生|银行职员|设备工程师|律师|会计|科技/.test(jb)?64+sk*3
      :/警察|民警|消防员|法官|审批员|监察员|教师/.test(jb)?46+sk*2
      :/厨师|工匠|维修工|调酒师|技工|专员/.test(jb)?34+sk*2
      :22+Math.min(8,sk)
     let shop=S[p.site],pay=Math.min(shop.cash,baseWage)
     p.paid=day;p.cash+=pay;shop.cash-=pay;log('交易',p.name+'（'+jb+'）领取了 ¥'+pay+' 日薪',p)
     if(p.skills&&p.major)p.skills[p.major]=Math.min(100,(p.skills[p.major]||0)+1)
    }
   }
   return
  }
  if(p.job==='学生'&&p.age<12&&p.escortRole==='waitPick'){
   const par=P[p.escortWith]
   if(!par||par.dead||m>1020+p.shift+150){p.escortRole=null;delete p.escortWith}
   else{p.action='等'+par.name+'来接放学';p.due=t+5;return}
  }
  if(p.job==='学生'&&p.age<12&&p.inside===p.site&&p.pickDay!==day&&!p.escortRole&&m>=1020+p.shift&&m<1020+p.shift+60){
   const par=schoolParent(p,m,false)
   if(par){
    p.pickDay=day;p.escortRole='waitPick';p.escortWith=par.id
    par.escortRole='pick';par.escortWith=p.id
    p.due=t+5;p.action='等'+par.name+'来接放学'
    go(par,p.site,t,'去接'+p.name+'放学 · ')
    return
   }
  }
  if(p.age>=6&&p.hygiene<30&&p.home!=null){
   if(!here(p,h))return go(p,h,t,'回家洗澡换衣 · ')
   p.hygiene=100;p.mood=clamp(p.mood+3);p.action='在家洗澡换衣';p.due=t+20
   log('日常',p.name+' 洗了澡，换上干净衣服',p);return
  }
  if(p.age>=18&&m>=1110&&m<1280&&p.site!=null&&p.site!==11&&p.job!=='待业'&&p.job!=='退休居民'&&p.energy>28&&(p.action==='加班赶进度'||chance(.08))){
   if(p.inside!==p.site)return go(p,p.site,t,'回去加班 · ')
   p.action=p.food<45?'加班 · 晚饭还没吃':'加班赶进度'
   p.cash+=8;p.energy=clamp(p.energy-4);p.due=t+35
   if(p.food<42&&chance(.55)){p.due=t+10;return go(p,S[3].stock.便当?3:0,t,'加班后去买夜宵 · ')}
   return
  }
  if(p.age>=18&&m>=1220&&m<1350&&p.food<52&&p.cash>=14&&p.home!=null){
   const foodSite=S[3].stock.便当?3:0
   if(p.inside!==foodSite)return go(p,foodSite,t,'深夜去买夜宵 · ')
   if(p.cash>=14){p.cash-=14;p.food=clamp(p.food+35);p.mood=clamp(p.mood+5);p.action='吃夜宵';p.due=t+20;log('日常',p.name+' 下班太晚还没吃饭，去买了份热腾腾的夜宵',p,null,foodSite);return}
  }
  if(p.age>=18&&m>=1050&&m<1300&&p.site!==42&&p.visit!==day&&p.cash>=30&&(p.inside===42||affordable(p,12)&&chance(.13))){
   if(p.inside!==42)return go(p,42,t)
   p.visit=day;p.action='在酒吧听音乐';p.due=t+60
   if(S[42].stock.果酒&&P.some(x=>x.site===42&&!x.dead&&x.inside===42)){
    S[42].stock.果酒--;S[42].cash+=12;p.cash-=12
    log('交易',p.name+' 在月光酒吧花12元买了一杯果酒',p)
   }
   return
  }
  if(m>p.bed-125){if(!here(p,h))return go(p,h,t);p.action='准备睡觉';return}
  leisure(p,m)
 }
 function step(){
  let t=++w.t
  // 使用世界绝对分钟，跳时和载入存档后仍在同一分钟到期。
  for(const p of P)if(!p.dead&&p.deathAt!=null&&t>=p.deathAt){
   p.reaction={t,kind:'生死',text:'神谕预告的生命期限已到。'}
   die(p,'神谕期限已到，离世')
  }
 function survivalCrisisCheck(){
  if(w.t%15!==0||w.speed>5)return
  let best=null,bestScore=0,bestTask=''
  const closedCount=(w.plots||[]).filter(l=>l&&l.open&&l.closed).length
  for(const p of P){
   if(!p||p.dead||p.age<18||p.emergency||p.duty||p.chat||p.chatWith!=null||p.action==='睡觉'||p.action==='午睡')continue
   if(p.prison&&p.prison.until>w.t)continue
   if(p.lastCrisisThink&&w.t-p.lastCrisisThink<360)continue
   let score=0,prompt=''
   const ownedShop=(w.shops||[]).find(s=>s&&s.boss===p.id)
   if(p.cash<8&&((p.reliefCount||0)>=3||p.food<36)){
    score=105+(36-Math.min(36,p.food))
    prompt=`【生存绝境】你现在只剩 ¥${Math.round(p.cash)}、饱腹度 ${Math.round(p.food)}，政府救急补贴已领 ${p.reliefCount||0}/3 次！请完全按你的性格与勤懒习惯决定怎么活下去：勤快的调用 actionTool（part_time 打零工、find_job 找工作、bank_loan 贷款），爱偷懒/脸皮厚的可以 beg_money 找人要钱蹭饭，如果既懒得干活又走投无路甚至觉得“犯事进监狱还能免费管三餐”，也可以 dark_act 铤而走险。输出 thought、strategy 并付诸行动。`
   }else if(p.food<36&&!['便当','面包','蔬菜','鸡蛋','水果','果干','鲜鱼'].some(k=>(p.bag?.[k]||0)>0)){
    score=92+(36-Math.min(36,p.food))
    prompt=`【饥饿求生分析】你现在肚子很饿（饱腹度 ${Math.round(p.food)}），身上没带食物，现金余额 ¥${Math.round(p.cash)}。按你的性格整体分析怎么填饱肚子：有钱可直接去 0慢慢超市 / 3餐厅 / 48早市（填 go）吃饭买粮；缺钱可选择 part_time 打零工赚钱、beg_money 找熟人或路人要钱蹭饭，或极度走投无路时觉得监狱管饭而 dark_act 犯事。请输出 thought 与 strategy。`
   }else if(p.ill||(p.health||100)<65){
    score=86+(100-(p.health||70))*0.2
    prompt=`【身体不适分析】你现在身体状况不好（${p.ill||'健康度 '+Math.round(p.health)}，体力 ${Math.round(p.energy)}，余额 ¥${Math.round(p.cash)}）。请结合处境自主决定：立刻用 actionTool.see_doctor 去医院看病、回家休养，还是缺医药费先打零工(part_time)/找人要钱(beg_money)？输出 thought 与 strategy。`
   }else if((p.mood||60)<32||(p.energy||70)<26){
    score=74
    prompt=`【状态低落分析】你现在状态很差（心情 ${Math.round(p.mood)}、体力 ${Math.round(p.energy)}、余额 ¥${Math.round(p.cash)}、职业：${p.job}）。结合自身性格与处境想一想：是该去赚钱改善生活（part_time / find_job / open_shop）、找朋友倾诉放松，还是偷懒摆烂？请输出 thought、strategy 并按需调用 actionTool。`
   }else if((p.job==='自由职业'||p.job==='无业'||p.home==null)&&p.cash<55){
    score=68
    prompt=`【立足困境】你目前${p.home==null?'没有固定住所':'租/住处不稳定'}且职业为「${p.job}」（余额 ¥${Math.round(p.cash)}），认真盘算如何在拾光城扎根活下去：打零工(part_time)、求职进店(find_job)、租房(rent_home)或发短视频找机会？请给出 thought、strategy 并按需调用 actionTool。`
   }else if(ownedShop&&ownedShop.cash<25){
    score=60
    prompt=`【经营告急】你经营的店铺资金只剩 ¥${Math.round(ownedShop.cash)}，面临亏空倒闭风险！盘算如何自救：银行贷款周转(bank_loan)、发短视频引流/投流(postVideo)还是兼职贴补(part_time)？`
   }else if(p.cash>=180&&closedCount>0&&!ownedShop&&chance(0.18)){
    score=52
    prompt=`【创业机遇】你手头攒了 ¥${Math.round(p.cash)}，城里正好有 ${closedCount} 家低价法拍空铺！结合你的性格，决定是继续稳健攒钱，还是调用 actionTool.open_shop 抄底开一家自己的店创业？`
   }
   if(score>bestScore){bestScore=score;best=p;bestTask=prompt}
  }
  if(best&&bestTask){
   best.lastCrisisThink=w.t
   ask(best,bestTask)
  }
 }
  city.tick();os.tick();transit.tick();we.tick();videos.tick();life.tick();soc.tick();road.tick();survivalCrisisCheck();talkStep()
  // 已彻底移除无意义的本地硬编码假闲聊：所有居民对话均由真实 DeepSeek AI 驱动，不被假台词干扰！
  if(t%1440===0)for(const p of P)reflect(p,P,t,log)
  schedule.tick()
  // 天气自动随机过渡、昼夜温差曲线、风向风速、雷电与气象预报
  if(w.weatherAuto==null)w.weatherAuto=true
  if(w.tempAuto==null)w.tempAuto=true
  if(w.windDir==null)w.windDir=rand(8)
  if(w.windSpeed==null)w.windSpeed=2+rand(5)
  if(w.baseTemp==null)w.baseTemp=w.temp
  if(!w.forecast||!Number.isFinite(w.forecast.eta)){
   const nxt=seasonWeather(t+180)
   const accurate=chance(.82)
   w.weatherNext=nxt.weather
   w.weatherChangeAt=t+90+rand(150)
   w.forecast={target:accurate?nxt.weather:rand(weather.length),actual:nxt.weather,eta:w.weatherChangeAt,accuracy:74+rand(20),text:'预计 '+Math.max(10,w.weatherChangeAt-t)+' 分钟后转'+weather[accurate?nxt.weather:rand(weather.length)]}
  }
  if(w.weatherAuto&&t>=w.weatherChangeAt){
   const prev=w.weather
   w.weather=w.weatherNext??seasonWeather(t).weather
   w.windDir=(w.windDir+rand(3)+7)%8
   w.windSpeed=[3,7,8].includes(w.weather)?6+rand(8):w.weather===2?3+rand(4):1+rand(4)
   const nxt=seasonWeather(t+180)
   const accurate=chance(.8)
   const shown=accurate?nxt.weather:rand(weather.length)
   w.weatherNext=nxt.weather
   w.weatherChangeAt=t+100+rand(160)
   w.forecast={target:shown,actual:nxt.weather,eta:w.weatherChangeAt,accuracy:72+rand(22),text:'预计 '+(w.weatherChangeAt-t)+' 分钟后转'+weather[shown]}
   if(prev!==w.weather)log('日常','天气由'+weather[prev]+'过渡为'+weather[w.weather]+'，'+windDirs[w.windDir]+'风 '+w.windSpeed+' m/s。')
   if(w.weather===7)w.lightningAt=t
  }
  if(w.tempAuto&&t%15===0){
   w.temp=diurnalTemp(w.baseTemp,t)
  }
  if(w.weather===7&&chance(.18))w.lightningAt=t
  // 部分居民会看天气预报，提前了解变化并决定带伞
  if(t%30===0){
   for(const p of P){
    if(p.dead||p.age<10||!chance(.06))continue
    const watchForecast=['敏锐','勤奋','孤僻','胆小'].includes(p.trait)||chance(.35)
    if(!watchForecast)continue
    p.forecastChecked=t
    if([2,3,7,8].includes(w.forecast.target))p.hasUmbrella=true
    // 不再弹出硬编码的“看了预报，预计XX分钟后转XX”复读气泡，避免遮挡真实 AI 对话
   }
  }
  // 每日 19:00 商业老板 AI 动态定价复盘：爆满薄利 → 提价，无人问津 → 降价促销
  if(t%1440===1140){
   for(const bizId of [42,45,46,47,49]){
    const shop=S[bizId],boss=shop?.boss!=null?P[shop.boss]:null
    if(!shop||!boss||boss.dead)continue
    if(shop.price==null)shop.price=bizId===47?30:bizId===42?28:bizId===45?16:bizId===46?22:18
    const guests=bizId===47?(w.hotelRegistry||[]).filter(r=>t-r.checkIn<1440).length:P.filter(x=>!x.dead&&x.inside===bizId).length
    const oldP=shop.price
    if(guests>=5&&shop.price<68){
     shop.price=Math.min(68,shop.price+5)
     log('经营',`${B[bizId].name}老板 ${boss.name} 复盘：近一日客流旺盛（${guests} 批），决定将价格由 ¥${oldP} 上调至 ¥${shop.price}。`,boss,null,bizId)
    }else if(guests===0&&shop.price>12){
     shop.price=Math.max(12,shop.price-4)
     log('经营',`${B[bizId].name}老板 ${boss.name} 复盘：近期无人问津，决定降价促销（¥${oldP} → ¥${shop.price}）吸引顾客。`,boss,null,bizId)
    }
   }
  }
  // 松风酒店日常真实客流：主动安排成年夫妻/伴侣或有闲暇的成年居民预订并登记入住空房
  if(t%35===0){
   const used=new Set(P.filter(x=>!x.dead&&(x.inside===47||x.path&&x.dest===47)&&x.hotelRoom).map(x=>x.hotelRoom))
   const free=HOTEL_ROOMS.find(r=>!used.has(r))
   const roomFee=Math.max(12,S[47]?.price||30),halfFee=Math.ceil(roomFee/2)
   if(free&&used.size<4){
    const okGuest=x=>x&&!x.dead&&x.age>=18&&!x.duty&&!x.emergency&&!x.mourning&&!x.prison&&!x.ill&&(x.emotions?.悲痛||0)<25&&!(x.hold>t)&&x.inside!==47&&x.dest!==47&&x.at!==10&&x.action!=='睡觉'
    const pairs=P.filter(p=>okGuest(p)&&p.partner!=null&&p.id<p.partner&&p.cash>=halfFee&&okGuest(P[p.partner])&&P[p.partner].cash>=halfFee)
    const pair=pairs.length?pick(pairs):null
    // 房价过高时客人会望而却步，价格适中或优惠时入住意愿明显提高
    const demand=roomFee<=24?.65:roomFee<=38?.42:roomFee<=52?.2:.08
    if(pair&&chance(demand)){
     const q=P[pair.partner]
     for(const x of [pair,q]){
      x.date=x===pair?q.id:pair.id;x.hotelRoom=free;x.cash-=halfFee;S[47].cash+=halfFee
      go(x,47,t,'前往松风酒店 '+free+' 房 · ');x.hold=t+1;x.stay=t+95
     }
     w.hotelRegistry.unshift({roomNo:free,names:[pair.name,q.name],idCards:[pair.idCard,q.idCard],ids:[pair.id,q.id],checkIn:t,checkOut:t+95,fee:roomFee,note:'伴侣度假入住'})
     if(w.hotelRegistry.length>60)w.hotelRegistry.length=60
     save({t,kind:'私密',msg:pair.name+'（'+pair.idCard.slice(-6)+'）和 '+q.name+'（'+q.idCard.slice(-6)+'）登记入住松风酒店 '+free+' 房（共 '+roomFee+' 元）',a:pair.id,b:q.id,place:47})
    }else if(chance(demand)){
     const singleFee=Math.max(10,Math.round(roomFee*.7))
     const singles=P.filter(x=>okGuest(x)&&x.cash>=singleFee)
     const guest=singles.length?pick(singles):null
     if(guest){
      guest.hotelRoom=free;guest.cash-=singleFee;S[47].cash+=singleFee
      go(guest,47,t,'入住松风酒店 '+free+' 房 · ');guest.hold=t+1;guest.stay=t+80
      w.hotelRegistry.unshift({roomNo:free,names:[guest.name],idCards:[guest.idCard],ids:[guest.id],checkIn:t,checkOut:t+80,fee:singleFee,note:'商务/休息单人入住'})
      if(w.hotelRegistry.length>60)w.hotelRegistry.length=60
      save({t,kind:'日常',msg:guest.name+'（'+guest.idCard.slice(-6)+'）实名登记入住松风酒店 '+free+' 房休息（'+singleFee+' 元）',a:guest.id,b:null,place:47})
     }
    }
   }
  }
  // 拾光监狱食堂：每日早(07:30)、午(12:00)、晚(18:00)定时免费管饭 + 在押饱腹保底，绝不让服刑人员在狱中饿死！
  const mPrison=t%1440
  for(const p of P){
   if(!p.dead&&p.prison&&p.prison.until>t){
    p.starved=0
    if(mPrison===450||mPrison===720||mPrison===1080){
     p.food=Math.max(p.food||0,86)
     p.energy=Math.max(p.energy||0,74)
     p.health=Math.max(p.health||0,Math.min(100,(p.health||70)+4))
    }else if((p.food||0)<45){
     p.food=48
    }
   }
  }
  // 宏观经济增长飞轮：外贸出口创汇 + 短视频/高铁/机场外地文旅消费（打破封闭零和货币池，让企业、居民与政府同步越赚越多！）
  w.economy??={gdp:0,exportTotal:0,tourismTotal:0,dayExport:0,dayTourism:0}
  const mNow=t%1440
  // 1) 每日 16:00 外贸出口与跨城商业订单：实业、农场、工矿、写字楼、科技企业向城外大市场赚取真实增量资金
  if(mNow===960){
   let expTotal=0,expTax=0,expBonus=0,expBiz=0,activeFirms=0
   const routeBonus=1+Math.min(1.5,(w.routes||[]).reduce((n,r)=>n+(r.stops?.length||0),0)*0.12)
   for(const [sid,shop] of S.entries()){
    if(!shop||sid===53||sid===54||sid===8||sid===1||sid===9)continue
    const b=B[sid];if(!b)continue
    const lot=sid>=baseCount?w.plots[sid-baseCount]:null
    if(lot&&(!lot.open||lot.closed))continue
    const isProd=[4,5,6].includes(sid)||b.kind>=3
    if(!isProd)continue
    const staff=P.filter(x=>!x.dead&&x.site===sid&&!(x.prison&&x.prison.until>t))
    const owner=shop.boss!=null?P[shop.boss]:null
    const headcount=Math.max(1,staff.length+(owner&&!owner.dead?1:0))
    const gross=Math.round((16+headcount*14+rand(12))*routeBonus)
    const tax=Math.max(2,Math.round(gross*0.14))
    const bonusPool=Math.round(gross*0.24)
    const firmNet=gross-tax-bonusPool
    shop.cash+=firmNet
    if(S[53])S[53].cash+=tax
    const earners=staff.length?staff:(owner&&!owner.dead?[owner]:[])
    if(earners.length){
     const each=Math.max(1,Math.floor(bonusPool/earners.length))
     for(const e of earners)e.cash+=each
     expBonus+=each*earners.length
    }else shop.cash+=bonusPool
    expTotal+=gross;expTax+=tax;expBiz+=firmNet;activeFirms++
   }
   if(expTotal>0){
    w.economy.exportTotal+=expTotal;w.economy.gdp+=expTotal;w.economy.dayExport=expTotal
    log('经济',`📦 外贸创汇：${activeFirms} 家实业/农场完成跨城订单，为拾光城净赚城外资金 ¥${expTotal}（企业留存 ¥${expBiz} · 员工绩效 ¥${expBonus} · 出口税收 ¥${expTax}，国库 ¥${S[53]?.cash||0}）！`,null,null,53)
   }
  }
  // 2) 每日 13:00 & 20:30 网红文旅与高铁/机场外地客流消费：爆款短视频 + 交通枢纽把城外游客消费资金源源不断引入服务业与国库
  if(mNow===780||mNow===1230){
   const hotViews=(w.videos||[]).reduce((s,v)=>s+(v.views||0),0)
   const viralBoost=1+Math.min(2.2,Math.sqrt(hotViews/1200))
   const transitBoost=1+Math.min(1.6,(w.routes||[]).reduce((n,r)=>n+(r.stops?.length||0),0)*0.15)
   const venues=[]
   for(const [sid,shop] of S.entries()){
    if(!shop||sid===53||sid===54||sid===8||sid===1||sid===9)continue
    const b=B[sid];if(!b)continue
    const lot=sid>=baseCount?w.plots[sid-baseCount]:null
    if(lot&&(!lot.open||lot.closed))continue
    if([0,3,42,45,46,47,48,49].includes(sid)||b.kind>=3)venues.push([sid,shop,b])
   }
   if(venues.length){
    const pickCount=Math.min(venues.length,4+rand(4))
    let tourTotal=0,tourTax=0,tourBiz=0
    for(let k=0;k<pickCount;k++){
     const [sid,shop]=venues[(Math.floor(t/60)+k*3)%venues.length]
     const spend=Math.round((14+rand(18))*viralBoost*transitBoost)
     const tax=Math.max(2,Math.round(spend*0.16))
     const net=spend-tax
     shop.cash+=net
     if(S[53])S[53].cash+=tax
     // 服务业店主与员工即时获客提成
     const staff=P.filter(x=>!x.dead&&x.site===sid&&!(x.prison&&x.prison.until>t))
     if(staff.length){
      const tip=Math.max(1,Math.floor(net*0.18/staff.length))
      for(const e of staff){e.cash+=tip;shop.cash=Math.max(0,shop.cash-tip)}
     }
     tourTotal+=spend;tourTax+=tax;tourBiz+=net
    }
    if(tourTotal>0){
     w.economy.tourismTotal+=tourTotal;w.economy.gdp+=tourTotal;w.economy.dayTourism=tourTotal
     log('经济',`🚄 文旅入境消费：受爆款短视频与高铁/航空客流带动，外地游客在拾光城消费 ¥${tourTotal}（商铺增收 ¥${tourBiz} · 文旅与站务税入国库 ¥${tourTax}，国库 ¥${S[53]?.cash||0}）！`,null,null,53)
    }
   }
  }
  // 政务大厅动态税收制度：每日 23:00 征税 + 偷漏税违法报案 + 国库充裕度动态调税率
  if(!w.tax)w.tax={threshold:80,rate:0.10,bizRate:0.10,collected:0,records:[]}
  if(w.tax.threshold>110&&S[53]?.cash<500)w.tax.threshold=80
  if(t%1440===1380){
   let dayTax=0
   for(const p of P){
    if(p.dead||p.age<18)continue
    if(p.cash>w.tax.threshold){
     const due=Math.max(1,Math.round((p.cash-w.tax.threshold)*w.tax.rate*0.12))
     if(p.cash>=due){p.cash-=due;S[53].cash+=due;dayTax+=due}
     else{
      w.cases.push({kind:'偷漏税',site:53,t,suspect:p.id,victim:53,amount:due,seen:true,caller:p.id})
      w.tax.records.unshift(`${p.name} 欠缴个人所得税 ¥${due}，已移交警局立案`)
      if(w.tax.records.length>10)w.tax.records.length=10
     }
    }
   }
   for(const [sid,shop] of S.entries()){
    if(!shop||sid===53||sid===54||sid===8||shop.cash<=60)continue
    const bizDue=Math.round((shop.cash-60)*w.tax.bizRate)
    if(bizDue>0){shop.cash-=bizDue;S[53].cash+=bizDue;dayTax+=bizDue}
   }
   w.tax.collected=(w.tax.collected||0)+dayTax
   if(dayTax>0)log('政务',`政务大厅今日征收个人与商户所得税共 ¥${dayTax}（起征点 ¥${w.tax.threshold}，税率 ${Math.round(w.tax.rate*100)}%），国库余额 ¥${S[53].cash}。`,null,null,53)
   // 动态调节税制：国库充足减税惠民，国库紧张适度上调
   if(S[53].cash>3500&&w.tax.rate>0.08){w.tax.rate=+(w.tax.rate-0.01).toFixed(2);w.tax.threshold+=10}
   else if(S[53].cash<900&&w.tax.rate<0.18){w.tax.rate=+(w.tax.rate+0.01).toFixed(2);w.tax.threshold=Math.max(70,w.tax.threshold-5)}
  }
  // 公共安全、司法、急救与国防应急真实出警闭环（起火立刻惊醒逃生 + 滞留呛伤掉血送医 + 消防车停门外扑救）
  w.incidents??=[]
  for(const inc of w.incidents){
   // 火灾现场真实逃生与呛伤机制：着火建筑内所有活人（含睡觉中的！）立刻惊醒逃向安全广场，滞留者真实呛伤掉血！
   if(inc.kind==='fire'&&inc.stage!=='resolved'){
    for(const v of P){
     if(v.dead||v.duty==='fire'||v.inside!==inc.placeId)continue
     delete v.hold;delete v.stay
     if(!v.path){
      v.action='🔥 火场紧急逃生'
      go(v,11,t,'🔥 逃离火场 · ')
      log('消防',`🏃 ${v.name} 被火警惊醒，紧急冲出着火的「${B[inc.placeId]?.name||'建筑'}」逃往安全地带！`,v,null,inc.placeId)
     }
     if(t%3===0){
      v.health=Math.max(0,(v.health??100)-10)
      if(!v.ill&&v.health<75){
       v.ill='火灾呛伤';log('医疗',`😷 ${v.name} 在火场吸入浓烟呛伤（健康 ${v.health}），需要急救！`,v,null,inc.placeId)
       if(w.insurancePool>=20){w.insurancePool-=20;v.cash=(v.cash||0)+20;log('交易',`🛡 拾光保险理赔：向火场呛伤居民 ${v.name} 赔付医疗慰问金 ¥20！`,v,null,8)}
      }
      if(v.health<=0){die(v,'在火灾中不幸遇难');continue}
     }
    }
   }
   if(inc.stage==='dispatched'&&t>=inc.eta){
    inc.stage='onsite'
    if(inc.kind==='fire')log('消防',`🚒 ${inc.instName}（${inc.staffNames.join('、')}）已抵达「${B[inc.placeId]?.name||'现场'}」架设水枪扑灭火情！`,P[inc.staffIds[0]]||null,null,inc.placeId)
    else if(inc.kind==='crime')log('治安',`🚓 ${inc.instName}（${inc.staffNames.join('、')}）已抵达「${B[inc.placeId]?.name||'现场'}」控制局势并调查取证。`,P[inc.staffIds[0]]||null,null,inc.placeId)
    else if(inc.kind==='medical')log('医疗',`🚑 ${inc.instName}（${inc.staffNames.join('、')}）已抵达「${B[inc.placeId]?.name||'现场'}」展开院前急救！`,P[inc.staffIds[0]]||null,null,inc.placeId)
   }else if(inc.stage==='onsite'&&t>=inc.resolveAt){
    inc.stage='resolved'
    for(const sid of inc.staffIds||[]){
     const sp=P[sid]
     if(sp&&!sp.dead){delete sp.duty;sp.action='归队待命'}
    }
    if(inc.kind==='fire'){
     log('消防',`✅ ${inc.instName}（${inc.staffNames.join('、')}）成功扑灭「${B[inc.placeId]?.name||'现场'}」火情，场所恢复正常营业！`,P[inc.staffIds[0]]||null,null,inc.placeId)
     // 若有真实火场呛伤或生病伤员，联动急救站派急救医生与救护车实地治愈！
     const injured=P.find(x=>!x.dead&&(x.ill==='火灾呛伤'||x.health<75))
     if(injured){
      const medInst=(w.institutions||[]).find(x=>x.kind==='clinic_sub')
      const medStaff=(medInst?.staffIds||[]).map(i=>P[i]).filter(x=>x&&!x.dead&&!x.duty).slice(0,1)
      if(medInst&&medStaff.length){
       for(const ms of medStaff){ms.duty='medical';go(ms,inc.placeId,t,'🚑 急救赶赴救治'+injured.name+' · ')}
       w.incidents.push({id:'med-'+t,kind:'medical',placeId:inc.placeId,patientId:injured.id,sx:medInst.x,sy:medInst.y,tx:B[inc.placeId].x+24,ty:B[inc.placeId].y+18,instId:medInst.id,instName:medInst.name,staffIds:medStaff.map(x=>x.id),staffNames:medStaff.map(x=>x.name),stage:'dispatched',startAt:t,eta:t+8,resolveAt:t+18})
      }
     }
    }else if(inc.kind==='crime'){
     const court=(w.institutions||[]).find(x=>x.kind==='court')
     const judge=court?.staffIds?.length?P[court.staffIds[0]]:null
     const offender=P.find(x=>!x.dead&&x.age>=18&&x.cash>=25&&!x.instId&&chance(.25))
     if(judge&&!judge.dead&&offender&&chance(.5)){
      const fine=Math.min(offender.cash,20+rand(35))
      offender.cash-=fine
      if(S[53])S[53].cash+=fine
      log('法治',`⚖ 案件移交「拾光人民法院」，法官 ${judge.name} 依法宣判并从当事人 ${offender.name} 账户扣缴罚金 ¥${fine} 入国库！`,judge,offender,53)
     }else{
      log('治安',`✅ ${inc.instName} 处置完毕，街区与酒店实名台账（${(w.hotelRegistry||[]).length} 条）核验正常。`,P[inc.staffIds[0]]||null,null,inc.placeId)
     }
    }else if(inc.kind==='medical'){
     const pt=inc.patientId!=null?P[inc.patientId]:null
     if(pt&&!pt.dead){
      pt.health=Math.max(85,clamp((pt.health||50)+40));pt.energy=Math.max(60,pt.energy||60);delete pt.ill;pt.action='已康复'
      const fee=pt.cash>=12?12:0;if(fee){pt.cash-=fee;if(S[1])S[1].cash+=fee}
      log('医疗',`✅ ${inc.instName} 成功治愈伤员 ${pt.name}（健康恢复至 ${pt.health}${fee?'，诊费 ¥12 入医院':''}），急救小组安全归队！`,pt,P[inc.staffIds[0]]||null,inc.placeId)
     }else{
      log('医疗',`✅ ${inc.instName} 完成现场急救与排查，急救小组安全归队。`,P[inc.staffIds[0]]||null,null,inc.placeId)
     }
    }
   }
  }
  w.incidents=w.incidents.filter(inc=>inc.stage!=='resolved'||t-inc.resolveAt<10)

  if(t%105===45&&w.institutions?.length&&w.incidents.filter(x=>x.stage!=='resolved').length<2){
   const r=Math.random()
   if(r<0.42){
    const site=pick([0,3,6,42,47,14,22,28])
    const tb=B[site]
    const fireStations=w.institutions.filter(x=>x.kind==='fire').sort((a,b)=>Math.hypot(a.x-tb.x,a.y-tb.y)-Math.hypot(b.x-tb.x,b.y-tb.y))
    const st=fireStations[0]
    if(st){
     const crew=(st.staffIds||[]).map(i=>P[i]).filter(x=>x&&!x.dead&&!x.duty).slice(0,2)
     for(const ff of crew){ff.duty='fire';go(ff,site,t,'🚒 紧急出警灭火 · ')}
     const names=crew.length?crew.map(x=>x.name):['值班消防组']
     w.incidents.push({id:'fire-'+t,kind:'fire',placeId:site,sx:st.x,sy:st.y,tx:tb.x,ty:tb.y+18,instId:st.id,instName:st.name,staffIds:crew.map(x=>x.id),staffNames:names,stage:'dispatched',startAt:t,eta:t+9,resolveAt:t+22})
     log('消防',`🔥 紧急火警！「${tb.name}」发生火情，最近的「${st.name}」立刻派出消防员 ${names.join('、')} 驾驶红色消防车赶赴现场，屋内居民开始紧急疏散！`,crew[0]||null,null,site)
    }
   }else if(r<0.82){
    const site=pick([0,42,47,48,11,53])
    const tb=B[site]
    const subs=w.institutions.filter(x=>x.kind==='police_sub').sort((a,b)=>Math.hypot(a.x-tb.x,a.y-tb.y)-Math.hypot(b.x-tb.x,b.y-tb.y))
    const st=subs[0]
    if(st){
     const crew=(st.staffIds||[]).map(i=>P[i]).filter(x=>x&&!x.dead&&!x.duty).slice(0,2)
     for(const cop of crew){cop.duty='police';go(cop,site,t,'🚓 接警巡防处置 · ')}
     const names=crew.length?crew.map(x=>x.name):['值班民警']
     w.incidents.push({id:'crime-'+t,kind:'crime',placeId:site,sx:st.x,sy:st.y,tx:tb.x-18,ty:tb.y+22,instId:st.id,instName:st.name,staffIds:crew.map(x=>x.id),staffNames:names,stage:'dispatched',startAt:t,eta:t+8,resolveAt:t+18})
     log('治安',`🚓 警情调度：「${st.name}」派出民警 ${names.join('、')} 驾警车前往「${tb.name}」处置治安纠纷并核验登记台账！`,crew[0]||null,null,site)
    }
   }else{
    const army=w.institutions.find(x=>x.kind==='army')
    const severe=[3,7,8].includes(w.weather)||!!w.grid?.outage
    const crew=(army?.staffIds||[]).map(i=>P[i]).filter(x=>x&&!x.dead).slice(0,2)
    log('政务',severe?`🪖 驻镇卫戍营（${crew.map(x=>x.name).join('、')||'应急分队'}）出动抢险，在恶劣天气下疏通排水并保障电力物资！`:`🪖 驻镇卫戍营（${crew.map(x=>x.name).join('、')||'巡防连'}）完成环镇国防拉练与应急演训。`,crew[0]||null,null,53)
   }
  }
  // 政务大厅自主政策引擎：根据全镇经济/人口/夜生活状况颁布并轮换生效政策
  w.policies??=[{id:'init-night',title:'夜间经济繁荣令',desc:'鼓励酒吧、酒店、娱乐城晚间营业，激活夜间消费',since:w.t,active:true}]
  if(t%1440===540){
   const pool=[
    {id:'tax-cut',title:'创业减税补贴令',desc:'新开商铺与小微企业首月减税，鼓励居民创新创业',effect:()=>{w.tax&&(w.tax.bizRate=Math.max(0.06,+(w.tax.bizRate-0.01).toFixed(2)))}},
    {id:'night-eco',title:'夜间经济繁荣令',desc:'扶持酒吧、夜市、娱乐城与酒店客流，延长晚间活力',effect:()=>{}},
    {id:'green-move',title:'绿色出行奖励计划',desc:'骑自行车与乘高铁/地铁通勤居民获 ¥5 环保补贴与心情提升',effect:()=>{for(const x of P)if(!x.dead&&x.mobility==='bike'){x.cash+=5;x.mood=clamp(x.mood+5)}}},
    {id:'food-aid',title:'菜篮子惠民稳价令',desc:'向超市拨付生鲜稳价补贴 ¥60，保障全镇居民饮食供应',effect:()=>{if(S[53].cash>120){S[53].cash-=60;S[0].cash+=60}}},
    {id:'talent-in',title:'城际人才落户安居令',desc:'欢迎南湾港城/东岭山城/云溪古镇人才跨城交流置业',effect:()=>{}}
   ]
   const nextPol=pick(pool)
   if(!w.policies.some(x=>x.id===nextPol.id&&t-x.since<2880)){
    nextPol.effect()
    w.policies.unshift({id:nextPol.id,title:nextPol.title,desc:nextPol.desc,since:t,active:true})
    if(w.policies.length>5)w.policies.length=5
    log('政务',`政务大厅正式颁布新政策《${nextPol.title}》：${nextPol.desc}`,null,null,53)
    pushBanner('gov',`🏛️ 市政府重磅新政 · 《${nextPol.title}》`,nextPol.desc)
   }
  }
  // 5) 线上组队开黑打游戏（关联城市网络/停电）+ 结伴健身运动真闭环
  if(t%90===35){
   const m=t%1440
   const isPlayTime=isWeekend(t)||(m>=1110&&m<=1410)||(m>=750&&m<=840)
   const gamers=P.filter(x=>!x.dead&&!x.prison&&!x.duty&&!x.emergency&&x.hobby==='电竞开黑'&&!['睡觉','午睡'].includes(x.action))
   if(isPlayTime&&gamers.length>=2){
    const a=pick(gamers),b=pick(gamers.filter(x=>x!==a))
    if(a&&b){
     if(w.network?.outage||w.grid?.outage){
      a.mood=clamp((a.mood||60)-8);b.mood=clamp((b.mood||60)-8)
      a.action='断网/停电无法开黑';b.action='断网/停电无法开黑'
      log('网络',`📶 开黑掉线！${a.name} 约 ${b.name} 上线开黑，却遇到网络/电力故障被迫下线，两人心情下降！`,a,b,a.at)
     }else{
      const win=chance(0.55)
      const gameName=pick(['王者峡谷','星际战术','霓虹赛车','像素生存','绝地突围'])
      const rA=relation(a,b),rB=relation(b,a)
      rA.contact=rB.contact=t;rA.talks++;rB.talks++
      if(win){
       a.mood=clamp((a.mood||60)+12);b.mood=clamp((b.mood||60)+12)
       rA.like=Math.min(100,rA.like+6);rB.like=Math.min(100,rB.like+6)
       rA.trust=Math.min(100,rA.trust+4);rB.trust=Math.min(100,rB.trust+4)
      }else{
       a.mood=clamp((a.mood||60)-4);b.mood=clamp((b.mood||60)-4)
       rA.like=Math.min(100,rA.like+3);rB.like=Math.min(100,rB.like+3)
      }
      a.action=`🎮 与${b.name}线上开黑「${gameName}」`
      b.action=`🎮 与${a.name}线上开黑「${gameName}」`
      a.memory?.push({t,kind:'网络',msg:`我约了 ${b.name} 线上开黑玩《${gameName}》，结果${win?'连胜大捷超开心':'虽然输了但配合挺默契'}`})
      b.memory?.push({t,kind:'网络',msg:`和 ${a.name} 组队上线玩《${gameName}》，${win?'带飞全场赢了':'下次再战'}`})
      log('日常',`🎮 线上开黑：${a.name} 约好友 ${b.name} 组队上线《${gameName}》，${win?'配合默契连胜上分，心情大好！':'惜败一局，相约明天再战！'}`,a,b,a.at)
      if(win&&chance(0.32)){
       publishVideo(w,{
        authorId:a.id,authorName:a.name,authorJob:a.job,city:'拾光城',
        title:`【高光操作】和${b.name}组队《${gameName}》逆风翻盘！`,
        caption:`今晚跟${b.name}上线开黑配合太丝滑了，一波团战直接拿下！城里喜欢打游戏的朋友评论区约车队！`,
        tag:'搞笑日常',intent:'comedy',placeId:a.inside??a.at,
       })
      }
     }
    }
   }
   // 运动健身结伴真闭环：爱运动的居民约上同伴去健身房(46)或公园(7)锻炼，真实提升健康与精力
   const athletes=P.filter(x=>!x.dead&&!x.prison&&!x.duty&&!x.emergency&&['健身运动','户外跑步'].includes(x.hobby)&&!['睡觉','午睡'].includes(x.action))
   if(athletes.length>=2&&chance(0.6)){
    const u=pick(athletes),v=pick(athletes.filter(x=>x!==u))
    if(u&&v){
     const spot=u.hobby==='健身运动'?46:7
     go(u,spot,t,'🏃 结伴锻炼 · ');go(v,spot,t,'🏃 结伴锻炼 · ')
     u.health=clamp((u.health||85)+4);v.health=clamp((v.health||85)+4)
     u.mood=clamp((u.mood||70)+6);v.mood=clamp((v.mood||70)+6)
     const rU=relation(u,v),rV=relation(v,u);rU.like=Math.min(100,rU.like+4);rV.like=Math.min(100,rV.like+4)
     log('日常',`🏃 运动社交：${u.name} 约 ${v.name} 结伴前往「${B[spot].name}」${spot===46?'挥汗健身':'户外慢跑'}，体能与心情双双提升！`,u,v,spot)
    }
   }
  }

  // 1) 监狱服刑改造与刑满释放闭环
  const prisonInst=(w.institutions||[]).find(x=>x.kind==='prison')
  for(const p of P){
   if(p.dead||!p.prison)continue
   if(p.prison.since>t||p.prison.until-t>72*60){
    const dur=Math.max(120,Math.min(72*60,(p.prison.until-p.prison.since)||1440))
    p.prison.since=t;p.prison.until=t+dur;p.prison.reform=0
   }
   if(p.prison.escaped){
    // 越狱潜逃中的通缉犯：由警方巡逻系统抓捕（抓回后 sentenceToPrison 自动将其剩余刑期翻倍！）
    const cops=P.filter(x=>!x.dead&&!x.prison&&/民警|警察/.test(x.job||''))
    if(cops.length&&chance(0.012)){
     const cop=pick(cops)
     log('治安',`🚓 抓捕归案！民警 ${cop.name} 在街头将越狱通缉犯 ${p.name} 当场抓获，押回拾光监狱加倍服刑！`,cop,p,9)
     sentenceToPrison(p,'越狱潜逃抓捕归案',12,0)
    }
    continue
   }
   // 监狱内生病押送就医闭环 + 离开高墙途中 AI 自主决定「老实就医 vs 伺机逃跑」
   if(!p.prison.escort&&(p.ill||(p.health||100)<58)){
    p.prison.escort='to_hospital'
    p.prison.escapeEvaluated=false
    go(p,1,t,'🚓 民警押送就医 · ')
    log('法治',`🚑 狱中押送就医：在押人员 ${p.name} 身体不适（${p.ill||'健康 '+Math.round(p.health)}），民警正将其从拾光监狱押往拾光医院治疗。`,p,null,1)
    continue
   }
   if(p.prison.escort==='to_hospital'){
    if(!p.prison.escapeEvaluated&&p.inside==null&&p.path&&p.path.length>=2){
     p.prison.escapeEvaluated=true
     const remHrs=Math.max(1,Math.round((p.prison.until-t)/60))
     const asked=ask(p,`【押送就医途中抉择】你正被民警押往拾光医院看病，暂时离开了监狱高墙，但刑期还剩 ${remHrs} 小时！请综合你的性格、道德与剩余刑期判断：老实配合看病回狱，还是趁机挣脱逃跑（逃跑后立刻被全城通缉，被抓回刑期直接翻倍！）？若决定冒险逃跑，请返回 actionTool:{tool:"escape_prison"}。`)
     if(!asked){
      const boldEscape=(p.badSeed||(p.moral??55)<36||p.trait==='急躁')&&remHrs>=5&&chance(0.32)
      if(boldEscape){executeAgentTool(w,p,{tool:'escape_prison'},{log,go,city,relation});continue}
     }
    }
    if(p.inside===1){
     delete p.ill;p.health=Math.max(85,p.health||85);p.energy=Math.max(65,p.energy||65)
     p.prison.escort=null
     if(prisonInst){p.inside=null;p.path=null;p.x=prisonInst.x;p.y=prisonInst.y+12}
     p.moral=Math.min(100,(p.moral??50)+3)
     log('法治',`🚓 就医押回：在押人员 ${p.name} 在拾光医院治疗康复后老实配合押解返回拾光监狱继续服刑。`,p,null,53)
    }
    continue
   }
   if(t>=p.prison.until){
    const oldCrime=p.prison.crime,oldSince=p.prison.since
    delete p.prison
    p.criminalRecord??=[];p.criminalRecord.push({crime:oldCrime,since:oldSince,releasedAt:t})
    if(/警察|民警|消防员|法官|审批员|监察员|教师/.test(p.job||'')){p.job='待业';p.site=11;delete p.instId}
    const reformed=!p.badSeed&&chance(0.65)
    if(reformed){
     p.moral=Math.min(100,(p.moral??40)+30)
     p.lifePath='逆境挣扎'
     p.action='刑满释放，决心重新做人'
     p.memory?.push({t,kind:'法治',msg:`因「${oldCrime}」服刑期满出狱，带着案底决心痛改前非踏实过日子`})
     log('法治',`🔓 ${p.name}（原犯${oldCrime}）刑满释放回归社会，留有案底但决心痛改前非重新做人！`,p,null,11)
    }else{
     p.moral=Math.max(8,(p.moral??35)-8)
     p.lifePath='危险暗面'
     p.action='刑满释放，心怀怨怼'
     p.memory?.push({t,kind:'法治',msg:`因「${oldCrime}」坐牢出来后背负案底、工作受阻，心里咽不下这口气`})
     log('法治',`🔓 ${p.name}（原犯${oldCrime}）刑满释放，但对入狱经历心怀怨恨、社会排斥感强烈！`,p,null,11)
    }
    go(p,p.home??11,t,'刑满释放离开监狱 · ')
   }else{
    p.path=null;p.inside=null
    if(prisonInst){
     // 按在押序号均匀分散在 150×52 宽阔放风操场上，加微幅放风踱步，绝不叠成一团！
     const col=p.id%6,row=Math.floor(p.id/6)%3
     const driftX=Math.round(Math.sin(t*0.08+p.id)*6),driftY=Math.round(Math.cos(t*0.06+p.id)*4)
     p.x=prisonInst.x-65+col*26+driftX
     p.y=prisonInst.y+4+row*18+driftY
    }
    p.prison.reform=Math.max(0,Math.min(100,Math.round(((t-p.prison.since)/Math.max(1,p.prison.until-p.prison.since))*100)))
    p.action=`🔒 在拾光监狱服刑（${p.prison.crime} · ${p.prison.reform}%）`
   }
  }
  // 狱友之间的真实狱中 AI 对话（聊懊悔、出狱打算、思念家人或心怀怨恨，严禁刷短视频或聊外面逛街）
  if(live&&!w._aiPaused&&w.speed<=5&&t%45===17){
   const inmates=P.filter(x=>!x.dead&&x.prison&&x.prison.until>t&&!x.chatWith&&!(x.nextTalk>t))
   if(inmates.length>=2){
    const a=pick(inmates),b=pick(inmates.filter(x=>x!==a))
    if(a&&b)converse(a,b,'你们正同在拾光监狱监舍服刑，聊聊各自为何入狱、是否后悔，以及出狱后的打算')
   }
  }

  // 2) 未破案入室失窃追踪破案与追赃闭环
  if(w.coldCases?.length){
   const rest=[]
   for(const cc of w.coldCases){
    if(t>=cc.solveAt){
     const thief=P[cc.thiefId],victim=P[cc.victimId]
     if(thief&&!thief.dead&&victim){
      const recovered=Math.min(thief.cash,cc.amt)
      thief.cash-=recovered;victim.cash+=recovered
      log('治安',`🔎 破案追赃！派出所通过街口排查破获「${B[cc.hid]?.name||'住宅'}」失窃案，抓获 ${thief.name} 并追回赃款 ¥${recovered} 返还 ${victim.name}！`,thief,victim,cc.hid)
      sentenceToPrison(thief,cc.crime,36,20)
     }
    }else rest.push(cc)
   }
   w.coldCases=rest
  }

  // 3) 好人受挫黑化 + 坏人作案（抢劫/故意伤害）+ 短视频全城悬赏通缉 + 缉捕判刑！
  if(t%240===130){
   // 好人受挫可能逐步变坏
   const stressed=P.find(x=>!x.dead&&x.age>=20&&!x.instId&&!x.prison&&(x.moral??80)>=50&&((x.cash<10&&x.mood<35)||x.loan?.missed>=2))
   if(stressed&&chance(0.28)){
    stressed.moral=Math.max(15,(stressed.moral??70)-32)
    log('治安',`⚠ 心理变故：长期拮据与挫败让 ${stressed.name} 心态失衡（道德降至 ${stressed.moral}），萌生了铤而走险的念头…`,stressed,null,stressed.at)
   }
   // 坏人作案：抢劫 / 故意伤害（严守内容边界，不含性侵害与毒品）
   const rogue=P.find(x=>!x.dead&&x.age>=18&&!x.instId&&!x.prison&&((x.moral??80)<42||x.badSeed)&&chance(0.5))
   const target=rogue?P.find(x=>!x.dead&&x!==rogue&&x.age>=18&&!x.prison&&x.cash>=25):null
   if(rogue&&target){
    const severe=chance(0.32)
    const crime=severe?'故意伤害重案':'街头抢劫'
    const loot=Math.min(target.cash,20+rand(45))
    target.cash-=loot;rogue.cash+=loot
    if(severe)target.health=Math.max(18,(target.health||90)-35)
    if(chance(0.45)){
     // 当场抓获直接送法院判刑入狱
     log('治安',`🚨 警民联动：${rogue.name} 实施「${crime}」伤害/抢走 ${target.name} ¥${loot}，被巡逻民警当场抓获！`,rogue,target,target.at)
     sentenceToPrison(rogue,crime,severe?72:36,30)
    }else{
     // 在逃 -> 发布全城悬赏通缉令 + 同步发短视频全城通缉！
     const reward=severe?120:60
     w.wanted??=[]
     if(!w.wanted.some(x=>x.id===rogue.id&&x.active)){
      w.wanted.unshift({id:rogue.id,name:rogue.name,crime,reward,since:t,captureAt:t+480+rand(480),active:true})
      publishVideo(w,{
       authorId:null,authorName:'拾光市公安局',authorJob:'公安官方',city:'拾光城',
       title:`🚨【全城通缉】悬赏 ¥${reward} 缉拿「${crime}」嫌疑人 ${rogue.name}！`,
       caption:`拾光市公安局通报：${rogue.name} 涉嫌「${crime}」（涉案 ¥${loot}）目前在逃，请广大居民提高警惕，发现线索立即报警，举报赏金 ¥${reward}！`,
       tag:'全城通缉',intent:'news',placeId:9,
      })
      log('治安',`🚨【悬赏通缉】${rogue.name} 涉嫌「${crime}」在逃！拾光市公安局已发布悬赏 ¥${reward} 通缉令并同步推送至全城短视频！`,rogue,target,9)
     }
    }
   }
  }
  // 缉捕归案闭环
  for(const wt of w.wanted||[]){
   if(!wt.active||t<wt.captureAt)continue
   wt.active=false
   const p=P[wt.id]
   if(p&&!p.dead&&!p.prison){
    const tipster=P.find(x=>!x.dead&&x.id!==p.id&&x.age>=18)
    if(tipster&&S[53]&&S[53].cash>=wt.reward){S[53].cash-=wt.reward;tipster.cash+=wt.reward;log('治安',`🎉 通缉犯落网！热心市民 ${tipster.name} 通过短视频线索举报 ${p.name}，获悬赏金 ¥${wt.reward}！`,tipster,p,9)}
    sentenceToPrison(p,wt.crime,wt.crime.includes('重案')?96:48,40)
   }
  }

  // 4) 银行按需差额贷款开店 + 二手房挂牌竞价过户 + 医保社保池缴费
  if(t%1440===720){
   // 社保/保险池每日微缴
   for(const p of P)if(!p.dead&&p.age>=18&&p.cash>=40){p.cash-=2;w.insurancePool=(w.insurancePool||0)+2}
   // 按需差额贷款开店
   const dreamer=P.find(x=>!x.dead&&x.age>=22&&!x.loan&&!x.prison&&x.cash>=210&&x.cash<300&&S[8]?.cash>=150)
   if(dreamer&&chance(0.45)){
    const need=310-dreamer.cash
    dreamer.cash+=need;S[8].cash-=need
    dreamer.loan={principal:need,balance:Math.round(need*1.08),missed:0,since:t}
    const ok=city.build(dreamer,pick([3,4,5]))
    log('交易',`🏦 按需贷款创业：${dreamer.name} 资金差 ¥${need}，向银行精准贷出并${ok?'成功破土开建新店！':'存入筹备账户！'}`,dreamer,null,8)
   }
   // 二手房售楼部挂牌与竞价过户
   const sellerId=Object.keys(w.owners||{}).map(Number).find(hid=>B[hid]&&P[w.owners[hid]]&&!P[w.owners[hid]].dead&&P[w.owners[hid]].cash<40)
   if(sellerId!=null&&!w.listings.some(l=>l.hid===sellerId)){
    const owner=P[w.owners[sellerId]]
    w.listings.unshift({hid:sellerId,name:B[sellerId].name,ownerId:owner.id,ownerName:owner.name,price:240+rand(120),since:t})
    log('住房',`🏠 售楼部挂牌：${owner.name} 因周转需要，将「${B[sellerId].name}」以 ¥${w.listings[0].price} 挂牌出售！`,owner,null,sellerId)
   }
   if(w.listings.length){
    const l=w.listings[0]
    const buyer=P.find(x=>!x.dead&&x.age>=20&&x.id!==l.ownerId&&x.cash>=l.price+60&&x.home==null)
    if(buyer&&P[l.ownerId]){
     buyer.cash-=l.price;P[l.ownerId].cash+=l.price
     w.owners[l.hid]=buyer.id;buyer.home=l.hid
     w.listings.shift()
     log('住房',`🏠 二手房成交！${buyer.name} 以 ¥${l.price} 购入 ${l.ownerName} 挂牌的「${l.name}」并顺利过户！`,buyer,P[l.ownerId],l.hid)
    }
   }
  }

  // 每日 10:00 银行真业务闭环：亲自去银行存钱领息 / 贷款创业 / 到期还本付息 / 逾期移交法院！
  if(t%1440===600){
   let subsidyCount=0,subsidyTotal=0,bankVisits=0
   for(const p of P){
    if(p.dead||p.age<18)continue
    // 1) 到期还贷与逾期起诉
    if(p.loan&&p.loan.balance>0){
     const duePay=Math.min(p.loan.balance,Math.max(15,Math.round(p.loan.balance*0.2)))
     if(p.cash>=duePay){
      p.cash-=duePay;p.loan.balance-=duePay;S[8].cash+=duePay
      if(p.loan.balance<=0){
       log('交易',`🏦 ${p.name} 在银行结清最后一笔贷款 ¥${duePay}，信用良好！`,p,null,8)
       delete p.loan
      }else{
       p.loan.missed=0
       log('交易',`🏦 ${p.name} 向银行偿还贷款本息 ¥${duePay}（剩余 ¥${p.loan.balance}）`,p,null,8)
      }
     }else{
      p.loan.missed=(p.loan.missed||0)+1
      if(p.loan.missed>=3){
       const court=(w.institutions||[]).find(x=>x.kind==='court')
       const judge=court?.staffIds?.length?P[court.staffIds[0]]:null
       const seized=Math.min(p.cash,p.loan.balance)
       p.cash-=seized;S[8].cash+=seized;p.loan.balance-=seized
       log('法治',`⚖ 拾光人民法院开庭强制执行：${p.name} 贷款逾期 ${p.loan.missed} 次，划扣 ¥${seized} 偿还银行！`,judge||p,p,53)
       if(p.loan.balance<=0)delete p.loan
      }
     }
    }
    // 2) 活钱充足者亲自去银行办理存款领息
    if(p.cash>=260){
     const interest=Math.min(20,Math.max(2,Math.floor(p.cash*0.008)))
     if(S[8].cash>interest){
      p.cash+=interest;S[8].cash-=interest
      if(bankVisits<3&&!p.duty&&!p.emergency&&!['睡觉','午睡'].includes(p.action)){
       go(p,8,t,'🏦 去银行存钱领息 · ');bankVisits++
      }
      log('交易',`🏦 ${p.name} 办理银行储蓄，获得利息 ¥${interest}`,p,null,8)
     }
    }else if(!p.loan&&p.cash<50&&p.job!=='待业'&&S[8].cash>=250&&chance(0.18)){
     // 3) 资金紧张但有工作的居民亲自去银行申请周转贷款
     const amt=120
     p.cash+=amt;S[8].cash-=amt
     p.loan={principal:amt,balance:Math.round(amt*1.08),missed:0,since:t}
     if(bankVisits<4&&!p.duty&&!p.emergency&&!['睡觉','午睡'].includes(p.action)){
      go(p,8,t,'🏦 去银行办理贷款 · ');bankVisits++
     }
     log('交易',`🏦 ${p.name} 前往拾光银行申请周转贷款 ¥${amt}（连本带息需还 ¥${p.loan.balance}）`,p,null,8)
    }else if(p.cash<25&&(p.age>=60||p.job==='待业')&&S[53].cash>30){
     p.cash+=20;S[53].cash-=20;subsidyCount++;subsidyTotal+=20
    }
   }
   if(subsidyCount>0)log('政务',`政务大厅向 ${subsidyCount} 位困难/退休居民发放了民生补贴共 ¥${subsidyTotal}。`,null,null,53)
  }
  // 真实入室偷窃闭环：缺钱或贪心居民真的走进他人住宅/店铺偷取现金，触发报警 → 民警出警 → 法院追赃！
  if(t%180===95){
   const thief=P.find(x=>!x.dead&&x.age>=18&&!x.instId&&!x.duty&&!x.emergency&&!['睡觉','午睡'].includes(x.action)&&((x.cash<20&&x.trait!=='热心')||x.trait==='贪心')&&chance(0.32))
   const homeIds=Object.keys(w.owners||{}).map(Number).filter(hid=>hid!==thief?.home&&B[hid]&&P[w.owners[hid]]&&!P[w.owners[hid]].dead)
   if(thief&&homeIds.length){
    const hid=pick(homeIds),victim=P[w.owners[hid]]
    const amt=Math.min(Math.max(0,victim.cash),15+rand(35))
    if(amt>=10){
     go(thief,hid,t,'🕵 潜入踩点 · ')
     victim.cash-=amt;thief.cash+=amt
     const caught=chance(0.55)
    if(caught){
     city.report('失窃',thief,victim,hid,amt)
     log('治安',`🚨 入室盗窃！${thief.name} 潜入「${B[hid].name}」偷走 ${victim.name} 现金 ¥${amt}，被街坊目击并报警！`,thief,victim,hid)
     sentenceToPrison(thief,'入室盗窃',24,Math.min(amt*2,40))
    }else{
     w.coldCases??=[]
     w.coldCases.push({thiefId:thief.id,victimId:victim.id,hid,amt,solveAt:t+1440+rand(720),crime:'入室盗窃'})
     thief.memory?.push({t,kind:'私密',msg:`我溜进${B[hid].name}偷了 ¥${amt}，没被人发现`})
     victim.memory?.push({t,kind:'治安',msg:`家里（${B[hid].name}）莫名丢了 ¥${amt}，怀疑遭贼了`})
     log('治安',`🕵 失窃报案：${victim.name} 发现「${B[hid].name}」室内丢了 ¥${amt} 现金，派出所已立案排查！`,victim,null,hid)
    }
    }
   }
  }
  if(t%1440===360){
   const next=seasonWeather(t),prevSeason=seasonOf(t-1440).name,nowSeason=seasonOf(t).name
   w.baseTemp=next.temp
   if(w.tempAuto&&!(w.manualTempUntil>t))w.temp=diurnalTemp(w.baseTemp,t)
   if(w.weatherAuto&&!(w.manualWeatherUntil>t))w.weather=next.weather
   if(nowSeason!==prevSeason)log('日常','季节更替，拾光镇进入了'+nowSeason+'季。')
   else log('日常','今日'+nowSeason+'季'+weather[w.weather]+'，气温 '+w.temp+'℃（'+windDirs[w.windDir]+'风 '+w.windSpeed+' m/s）'+(isWeekend(t)?'（周末）':'')+'。')
  }
  if(t%1440===0){
   const kitchen=S[3].stock
   if(kitchen.鲜鱼){const n=Math.min(6,kitchen.鲜鱼);kitchen.鲜鱼-=n;add(kitchen,'便当',n);log('生产','餐厅用鲜鱼做了 '+n+' 份便当',null,null,3)}
   for(let id of [3,4,5,6,8,49]){
    let shop=S[id],income=Math.max(0,500-shop.cash)
    if(income){shop.cash+=income;log('交易',B[id].name+' 收到外部订单与公共拨款 '+income+' 元',null,null,id)}
   }
   for(let a of Object.keys(items))if(!['宠物粮','果干'].includes(a)&&S[0].stock[a]<10){
    let wholesale=Math.ceil(items[a]*.65)
    let n=Math.min(35,Math.floor(S[0].cash/wholesale));add(S[0].stock,a,n);S[0].cash-=n*wholesale
   }
   log('日常','新的一天开始了，超市按库存补货。')
   // 简单自由劳动力市场：盈利店主招工，亏空店主裁员
   for(let sid=0;sid<S.length;sid++){
    const shop=S[sid],boss=shop?.boss!=null?P[shop.boss]:null
    if(!boss||boss.dead||sid===0||sid===1||sid===2||sid===9||sid===53||sid===54)continue
    const staff=P.filter(x=>!x.dead&&x.id!==boss.id&&x.site===sid)
    if(shop.cash<25&&staff.length>0){
     const victim=staff[0]
     victim.site=11;victim.job='待业';feel(victim,'焦虑',25)
     relation(victim,boss).trust=clamp(relation(victim,boss).trust-15)
     log('招工',boss.name+' 因经营资金紧张，解雇了 '+victim.name+'。',boss,victim,sid)
    }else if(shop.cash>420&&staff.length<2){
     const candidate=P.find(x=>!x.dead&&x.age>=18&&x.age<60&&x.job==='待业'&&x.id!==boss.id)
     if(candidate){
      candidate.site=sid;candidate.job='店员';feel(candidate,'欣喜',28)
      log('招工',boss.name+' 雇佣了 '+candidate.name+' 到'+B[sid].name+'工作。',boss,candidate,sid)
     }
    }
   }
   for(const p of P)if(!p.dead)p.hygiene=Math.max(0,(p.hygiene??100)-20)
  }
  for(let p of P){
   if(p.dead)continue
   if(p.oracleBeat&&t>=p.oracleBeat.at){
    const b=p.oracleBeat;delete p.oracleBeat
    if(!sleeping(p)&&!p.duty&&!p.emergency&&!p.mourning){
     if(b.moodDelta)p.mood=clamp(p.mood+b.moodDelta)
     p.reaction={t,kind:b.kind,text:b.text}
     log('神谕',p.name+' · '+b.kind+'后续 · '+b.text,p)
     think(p,b.text,b.kind+'后续')
     if(!p.path&&!(p.chat>t)&&!(p.privateUntil>t)){p.action=b.action;p.due=t+6}
     if(b.go!=null&&B[b.go]&&p.inside!==b.go&&!(p.hold>t)&&p.age>=3)p.forced=b.go
    }
   }
   if(p.dreamRecall&&!sleeping(p))wakeDream(p)
   if((t-p.born)%Math.round(525600/(w.ageSpeed||1))===0){
    p.age++;log('成长',p.name+' 今天满 '+p.age+' 岁了',p)
    if(p.age===3)p.job='幼儿'
    if(p.age===6){p.job='学生';p.site=2;p.level=0;p.lessons=0;p.goal='找到知心朋友';reflect(p,P,t,log)}
    if(p.age===65&&!p.duty&&p.shop==null&&S[p.site]?.boss!==p.id){
     p.job='退休居民';p.site=11;p.pace=Math.min(p.pace,8)
     log('成长',p.name+' 办理了退休，想多花点时间在爱好上。',p)
    }
    if(p.age>80&&chance(.12)){die(p);continue}
   }
   if(t%60===0){mind(p);if(p.dead)continue}
   if(t%15===0){
    let asleep=p.action==='睡觉'
    p.energy=clamp(p.energy+(asleep?4:-1));p.food=clamp(p.food-(p.age<6?1:asleep?0:2))
    // 婴幼儿/未成年人（<14岁）只要有在世父母或同住成年监护人，由家庭自动照料喂饭，绝不无故饿死
    if(p.age<14&&p.food<45){
     const hasGuardian=(p.parents||[]).some(pid=>P[pid]&&!P[pid].dead)||P.some(x=>!x.dead&&x.age>=18&&x.home!=null&&x.home===p.home)
     if(hasGuardian){p.food=82;p.starved=0;continue}
    }
    // 生存寻食闭环：兜里有粮立刻吃，有钱立刻购粮；身无分文且扶持不足3次由政府直接发 ¥100 现金扶持（不再发免费食物），满 3 次后彻底自力更生！
    if(p.food<=18){
     const ed=['便当','面包','蔬菜','鸡蛋','水果','果干','鲜鱼']
     const bagFood=ed.find(x=>p.bag?.[x]>0)
     if(bagFood){
      p.bag[bagFood]--;p.food=clamp(p.food+65);p.starved=0;p.action='紧急吃'+bagFood
     }else if(p.cash>=4){
      const avail=['便当','面包','鸡蛋','蔬菜','水果'].find(x=>S[0]?.stock?.[x]>0&&p.cash>=items[x])
      if(avail){
       S[0].stock[avail]--;S[0].cash+=items[avail];p.cash-=items[avail]
       p.food=clamp(p.food+65);p.starved=0;p.action='紧急买'+avail+'充饥'
       log('交易',`${p.name} 饿得受不了，花 ¥${items[avail]} 买了份${avail}立刻吃下`,p,null,0)
      }else if(p.cash>=6){
       // 若慢慢超市暂时断货，自动转向餐厅/早市/城内其他餐饮摊位买平价热饭，绝不让有钱人干饿死！
       const mealCost=6
       p.cash-=mealCost
       if(S[3])S[3].cash+=mealCost
       p.food=clamp(p.food+65);p.starved=0;p.action='在早市/餐馆应急买饭'
      }
     }else if(p.age>=18&&p.food<=10&&(p.reliefCount||0)<3&&!(p.prison&&p.prison.until>t)){
      p.reliefCount=(p.reliefCount||0)+1
      if(S[53].cash>=100)S[53].cash-=100
      p.cash=(p.cash||0)+100
      log('政务',`💰 政府现金扶持：${p.name} 身无分文且饥饿，市政府发放第 ${p.reliefCount}/3 次现金扶持 ¥100（满 3 次后不再扶持）`,p,null,53)
     }
    }
    p.starved=p.food===0?(p.starved||0)+15:0
    if(p.starved>=4320){die(p,'因长期断粮饿死');continue}
    if(p.inside==null&&(w.temp<0||w.temp>38)&&chance(.15))p.health-=4
    if(!p.ill&&p.inside==null&&chance(w.weather===3?.009:w.weather===4||w.temp<2?.008:w.temp>=35?.010:w.weather===2?.002:0)){
     p.ill=w.temp>=35?'高温不适':w.weather===3||w.weather===2?'淋雨后发热':'受寒不适'
     p.health=Math.max(1,p.health-18);log('健康',p.name+' 出现'+p.ill+'，打算去医院',p)
    }
    if(p.health<=0){die(p);continue}
   }
   if(recreation.tick(p))continue
   if(p.emergency||p.mourning&&road.mourn(p))continue
   if(p.duty&&(w.car.state!=='返回警局取车'||p.inside===9))continue
   if(p.until>t&&!near(p,P[p.listener]))p.until=0
   if(p.chat>t&&P[p.chatWith]?.chatWith===p.id&&near(p,P[p.chatWith])){
    if(p.reply&&p.reply.t<=t)reply(p)
    continue
   }
   if(p.path){
    let [x,y]=p.path[0],d=Math.hypot(x-p.x,y-p.y)
    let stride=1.6*(p.velocity||p.pace)*(w.weather===5?.68:w.weather===3?.78:1)
    let f=d>stride?stride/d:1,dx=(x-p.x)*f,dy=(y-p.y)*f
    // 绿灯也要避开还没驶离的车；但最多礼让 5 分钟即放行，彻底杜绝车等人/人等车路口死锁扎堆！
    p.wait=!p.duty&&d>0&&(crossing(p.x,p.y,dx,dy,t)||w.cars.some(v=>{
     let a=v.x-p.x,b=v.y-p.y
     if(Math.abs(a)>60||Math.abs(b)>60)return false
     let next=(a-dx)**2+(b-dy)**2
     return next<17**2&&next<a*a+b*b
    }))
    if(p.wait){
     p.waitTicks=(p.waitTicks||0)+1
     if(p.waitTicks<5)continue
     p.wait=false;p.waitTicks=0
    }else p.waitTicks=0
    // 强化行人迎面避让与侧向靠右错开（限幅 ±6px，防止拥挤时互相推搡死锁）
    let sx=0,sy=0
    const flen=Math.hypot(dx,dy)||1,rnx=-dy/flen,rny=dx/flen
    for(const q of P){
     if(q===p||q.dead||q.inside!=null)continue
     const ox=p.x-q.x,oy=p.y-q.y,dist=Math.hypot(ox,oy)
     if(dist>0.1&&dist<24){
      const push=(24-dist)*0.28
      sx+=(ox/dist)*push+rnx*(dist<16?2.2:1.1)
      sy+=(oy/dist)*push+rny*(dist<16?2.2:1.1)
     }
    }
    sx=Math.max(-6,Math.min(6,sx));sy=Math.max(-6,Math.min(6,sy))
    const fpx=p.x+dx+sx-B[11].x,fpy=p.y+dy+sy-B[11].y,fd=Math.hypot(fpx,fpy)
    if(fd<31&&fd>0.1){dx+=(fpx/fd)*(31-fd);dy+=(fpy/fd)*(31-fd)}
    // 硬钳制：真实椭圆排斥，彻底禁止任何居民走上或被推进公园池塘水面。
    const [nx,ny]=pushOutOfPond(p.x+dx+sx,p.y+dy+sy)
    p.x=nx;p.y=ny
    if(d<=stride)p.path.shift()
    if(!p.path.length){
     p.wait=false;p.path=null;p.at=p.dest
     if(outdoors.includes(p.dest)){
      const [sx,sy]=outdoorSpot(p.dest,B[p.dest],P,p)
      p.x=sx;p.y=sy
     }
     else if((p.at>=baseCount&&!w.plots[p.at-baseCount]?.open)||!city.entry(p)){
      delete p.plan;p.hold=0;p.due=t+4;p.action='在门外等候';continue
     }else p.inside=p.dest
     p.action='在'+B[p.at].name;p.due=t+rand(5)
     if(p.at===47)p.stay=t+75
     arrive(p)
    }
   }else if(t>=p.due)plan(p)
   if(p.reply&&p.reply.t<=t)reply(p)
   if(p.duty||p.mourning||p.age<6||p.nextTalk>t||p.action==='睡觉'||!chance(.05))continue
   let q=encounter(p)
   if(q)meet(p,q)
  }
 }
 function control({op,id,v,to}){
  let p=P[id],q=P[to],str=typeof v==='string'&&v.trim().slice(0,100)
  if(op==='speed'&&[0,1,2,5,10,20,50,100].includes(v))w.speed=v
  else if(op==='newstation'&&typeof v==='string'&&v.trim()){
   const rt=w.routes?.find(r=>r.id===(to||'metro-1'))||w.routes?.[0]
   if(!rt)throw Error()
   const last=rt.stops.at(-1)||{x:500,y:500}
   we.addStation(rt.id,v.trim().slice(0,12),last.x+160,last.y-40)
  }
  else if(op==='agespeed'&&[1,4,12].includes(v))w.ageSpeed=v
  else if(op==='weather'){
   if(v==='auto'){w.weatherAuto=true;delete w.manualWeatherUntil;log('日常','天气已恢复为系统自动随机过渡。')}
   else if(weather[v]&&Number.isInteger(v)){
    const old=w.weather;w.weather=v;w.weatherAuto=false;w.manualWeatherUntil=w.t+1440
    if(v===7)w.lightningAt=w.t
    phenomenon('天空突然由'+weather[old]+'变成了'+weather[v]+'，与天气预报严重不符！')
    // 发现天气异常：不再满屏刷同一句硬编码复读气泡！仅写入记忆，并交给最多 2 位敏锐居民由 DeepSeek AI 自主思考/推断/决定是否拍短视频
    const witnesses=P.filter(q=>!q.dead&&q.inside==null&&chance(.18)).slice(0,8)
    let aiAsked=0
    for(const q of witnesses){
     const note='第'+(1+Math.floor(w.t/1440))+'天 天气突然由'+weather[old]+'异变为'+weather[v]+'（与预报不符）'
     q.odd=note
     q.oddList??=[];q.oddList.push(note);if(q.oddList.length>8)q.oddList.shift()
     q.memory.push({t:w.t,kind:'异常',msg:note});if(q.memory.length>24)q.memory.shift()
     if(live&&!w._aiPaused&&aiAsked<2){
      aiAsked++
      ask(q,`刚刚亲眼看到天空突然从${weather[old]}变成了${weather[v]}，与气象预报严重不符！请结合你的职业和性格，给出你的真实想法 thought，如果觉得离谱也可以顺手用 postVideo 发一条短视频问问全城人。`)
     }
    }
   }else throw Error()
  }
  else if(op==='temp'){
   if(v==='auto'){w.tempAuto=true;delete w.manualTempUntil;w.temp=diurnalTemp(w.baseTemp??22,w.t);log('日常','温度已恢复为系统自动昼夜温差控制。')}
   else if(Number.isInteger(v)&&v>=-50&&v<=60){
    w.temp=v;w.baseTemp=v;w.tempAuto=false;w.manualTempUntil=w.t+1440
    phenomenon('气温突然变成了'+v+'℃。')
   }else throw Error()
  }
  else if(op==='instgod'&&typeof v==='string'){
   const [rawId,act]=v.split('|')
   if(rawId.startsWith('ds:')){
    const ds=(w.districts||[]).find(x=>x.id===rawId.slice(3))
    if(!ds)throw Error()
    if(act==='bid'){ds.bidding=true;ds.progress=Math.max(ds.progress||0,20);log('招标',`✨ 上帝启动「${ds.name}」土地招标开发！`,null,null,53)}
    else if(act==='finish'){ds.bidding=false;ds.developed=true;ds.progress=100;log('建设',`✨ 上帝加速「${ds.name}」全面竣工落成！`,null,null,53)}
   }else{
    const inst=(w.institutions||[]).find(x=>x.id===rawId)
    if(!inst)throw Error()
    if(act==='recruit'){
     inst.quota=Math.min(8,(inst.quota||3)+1)
     const cand=P.find(x=>!x.dead&&x.age>=20&&!x.instId&&!['学生','市长'].includes(x.job))
     if(cand){cand.job=inst.role||'公务员';cand.instId=inst.id;cand.originCity||=pick(['拾光镇','南湾港城','东岭山城','云溪古镇']);inst.staffIds.push(cand.id);log('政务',`✨ 上帝为「${inst.name}」扩招 ${cand.name}（${cand.originCity}）担任${inst.role}！`,cand,null,53)}
    }else if(act==='dispatch'){
     const site=pick([0,11,42,47,53]),tb=B[site]
     const crew=(inst.staffIds||[]).map(i=>P[i]).filter(x=>x&&!x.dead).slice(0,2)
     w.incidents??=[]
     if(inst.kind==='fire'||inst.kind==='police_sub'||inst.kind==='clinic_sub'){
      const ik=inst.kind==='fire'?'fire':inst.kind==='clinic_sub'?'medical':'crime'
      for(const sp of crew){sp.duty=ik;go(sp,site,w.t,'🚨 奉命紧急出勤 · ')}
      w.incidents.push({id:'god-'+w.t,kind:ik,placeId:site,sx:inst.x,sy:inst.y,tx:tb.x,ty:tb.y+18,instId:inst.id,instName:inst.name,staffIds:crew.map(x=>x.id),staffNames:crew.map(x=>x.name),stage:'dispatched',startAt:w.t,eta:w.t+7,resolveAt:w.t+18})
      log(ik==='fire'?'消防':ik==='medical'?'医疗':'治安',`🚨 上帝调度「${inst.name}」（${crew.map(x=>x.name).join('、')||'值班组'}）火速赶赴「${tb.name}」开展实战演练与处置！`,crew[0]||null,null,site)
     }else if(inst.kind==='court'){
      log('法治',`⚖ 上帝指令「拾光人民法院」（法官 ${crew.map(x=>x.name).join('、')||'合议庭'}）公开开庭审理全镇商事与税务示范案！`,crew[0]||null,null,53)
     }else{
      log('政务',`🪖 上帝指令「驻镇卫戍营」（${crew.map(x=>x.name).join('、')||'应急连'}）开展全镇应急拉动演训！`,crew[0]||null,null,53)
     }
    }
   }
  }
  else if(op==='platform_ad_tier'&&['affordable','standard','premium'].includes(v)){
   ensureVideos(w);w.videoPlatform.adTier=v
   const lb={affordable:'亲民阶梯（¥15起）',standard:'标准竞价（¥30起）',premium:'昂贵稀缺（¥60起）'}[v]
   log('政务',`📣 上帝/市政调整「拾光短视频平台」投流单价为：${lb}`,null,null,53)
  }
  else if(op==='platform_dup_penalty'){
   ensureVideos(w);w.videoPlatform.dupPenalty=Math.max(0.15,Math.min(0.85,Number(v)||0.35))
   log('政务',`⚖ 平台算法调整：同质化赛道限流系数已设为 ${Math.round(w.videoPlatform.dupPenalty*100)}%`,null,null,53)
  }
  else if(op==='platform_hot_topic'){
   ensureVideos(w)
   const topic=typeof v==='string'?v.trim().slice(0,12):''
   w.videoPlatform.hotTopicOverride=topic||null
   log('政务',topic?`🔥 上帝引爆全城短视频热点话题：「#${topic}」，创作者们将围绕该话题展开创作！`:'已恢复平台自然算法热点推荐。',null,null,53)
  }
  else if(op==='localchat'){w.localChatWhenPaused=!!v}
  else if(op==='citygod'&&typeof v==='string'){
   const [cid,act,target]=v.split('|')
   const c=(w.cities||[]).find(x=>x.id===cid)
   if(!c)throw Error()
   if(act==='fund'){c.treasury+=200;c.news?.unshift('✨ 上帝赐福，市政财政增加 ¥200！');log('神谕',`上帝为「${c.name}」注入 ¥200 发展资金。`)}
   else if(act==='pop'){c.pop+=3;c.news?.unshift('✨ 上帝引导 3 位新居民迁入落户！');log('神谕',`上帝为「${c.name}」迁入 3 位新居民。`)}
   else if(act==='build'){
    const usedS=new Set((c.extraBuildings||[]).map(b=>`${b.x},${b.y}`))
    let sIdx=c.nextSlot??(c.extraBuildings||[]).length,ringX=1350,ringY=-520
    while(sIdx<40){
     ringX=(sIdx%2?1:-1)*(1350+Math.floor(sIdx/4)*320);ringY=-520+(sIdx%4)*380
     if(!usedS.has(`${ringX},${ringY}`))break
     sIdx++
    }
    c.nextSlot=sIdx+1
    const sp=pick([{n:'美甲美睫沙龙',s:'cafe'},{n:'汤泉洗浴中心',s:'inn'},{n:'房产售楼部',s:'civic'},{n:'中医养生馆',s:'clinic'},{n:'精酿小酒馆',s:'cafe'}])
    c.extraBuildings.push({id:100+sIdx,name:`${c.name}${sp.n}`,x:ringX,y:ringY,style:sp.s,yaw:[0,1.57,-1.57,3.14][sIdx%4],owner:'上帝赐建'})
    c.shops+=1;c.news?.unshift(`✨ 上帝赐建「${c.name}${sp.n}」并自动修通道路！`);log('神谕',`上帝在「${c.name}」赐建「${c.name}${sp.n}」。`)
   }else if(act==='demolish'){
    c.extraBuildings=(c.extraBuildings||[]).filter(b=>String(b.id)!==String(target))
    log('神谕',`上帝拆除了「${c.name}」的一处扩建建筑。`)
   }else if(act==='dispatch'){
    c.incidents??=[]
    const tx=pick([-300,300,-900,900]),ty=pick([-400,160,720])
    const isFire=String(target)==='12'||chance(.5)
    c.incidents.push({id:'cgod-'+w.t,kind:isFire?'fire':'crime',placeName:c.name+'商街',sx:-900,sy:-400,tx,ty,instName:c.name+(isFire?'消防中队':'公安派出所'),staffNames:(c.citizens||[]).filter(x=>x.job===(isFire?'消防员':'民警')).slice(0,2).map(x=>x.name),stage:'dispatched',startAt:w.t,eta:w.t+7,resolveAt:w.t+18})
    c.news?.unshift(`🚨 上帝调度「${c.name}${isFire?'消防中队':'公安派出所'}」立刻出警演练！`)
    log(isFire?'消防':'治安',`🚨 上帝调度「${c.name}${isFire?'消防中队':'公安派出所'}」火速出警处置！`)
   }else if(act==='cash'){
    const cp=[...(c.citizens||[]),...(c.visitors||[])].find(x=>x.id===target)
    if(cp){cp.cash=(cp.cash||200)+100;cp.bubble='天降 ¥100 红包！';cp.until=w.t+10}
   }else if(act==='heal'){
    const cp=[...(c.citizens||[]),...(c.visitors||[])].find(x=>x.id===target)
    if(cp){cp.health=100;cp.mood=100;cp.energy=100;cp.food=100;cp.bubble='浑身充满干劲！';cp.until=w.t+10}
   }else if(act==='venture'){
    const cp=[...(c.citizens||[]),...(c.visitors||[])].find(x=>x.id===target)
    if(cp){
     const usedS=new Set((c.extraBuildings||[]).map(b=>`${b.x},${b.y}`))
     let sIdx=c.nextSlot??(c.extraBuildings||[]).length,ringX=1350,ringY=-520
     while(sIdx<40){ringX=(sIdx%2?1:-1)*(1350+Math.floor(sIdx/4)*320);ringY=-520+(sIdx%4)*380;if(!usedS.has(`${ringX},${ringY}`))break;sIdx++}
     c.nextSlot=sIdx+1
     const sp=pick([{n:'美甲美睫沙龙',s:'cafe'},{n:'汤泉洗浴中心',s:'inn'},{n:'房产售楼部',s:'civic'},{n:'宠物撸猫咖啡馆',s:'cafe'},{n:'中医养生馆',s:'clinic'}])
     const bName=`${cp.name}的${sp.n}`
     c.extraBuildings.push({id:100+sIdx,name:bName,x:ringX,y:ringY,style:sp.s,yaw:[0,1.57,-1.57,3.14][sIdx%4],owner:cp.name})
     c.shops+=1;cp.job=sp.n+'老板';cp.cash=(cp.cash||200)+120;cp.bubble=`我的「${sp.n}」开业啦！`;cp.until=w.t+12
     c.news?.unshift(`✨ 上帝资助 ${cp.name} 在本片区开出「${bName}」！`);log('经营',`✨ 上帝资助拾光城·${c.name}居民 ${cp.name} 开出「${bName}」！`)
    }
   }else if(act==='date'){
    const cp=[...(c.citizens||[]),...(c.visitors||[])].find(x=>x.id===target)
    const peer=(c.citizens||[]).find(x=>x.id!==target)
    if(cp&&peer){cp.meetPartnerId=peer.id;peer.meetPartnerId=cp.id;cp.targetId=peer.targetId=0;cp.bubble=`走，去见 ${peer.name} 聊聊天！`;cp.until=w.t+10}
   }else if(act==='visit_main'){
    const cp=[...(c.citizens||[]),...(c.visitors||[])].find(x=>x.id===target)
    if(cp){cp.bubble='这就坐高铁去拾光镇交流！';cp.until=w.t+10;log('跨城',`✨ 上帝安排 ${c.name}的 ${cp.name}（${cp.job}）乘高铁前往拾光镇交流考察！`,null,null,53)}
   }else throw Error()
  }
  else if(op==='skip'&&[60,360,1440].includes(v)){w.epoch=(w.epoch||0)+1;stopTalk();for(let i=0;i<v;i++)step()}
  else if(op==='miracle'&&typeof v==='string'){
   const aliveAdults=P.filter(x=>!x.dead&&x.age>=18)
   if(v==='festival'){
    for(const x of P)if(!x.dead){x.mood=clamp(x.mood+24);if(x.age>=10&&!x.duty&&!x.emergency&&x.inside!=null&&chance(.35))go(x,11,w.t,'参加全城狂欢节 · ')}
    log('神谕','🎉 上帝降下「全城烟花狂欢节」，居民们欢呼着涌向广场与街头庆祝！',null,null,11)
   }else if(v==='hongbao'){
    let sum=0
    for(const x of aliveAdults){const b=50+rand(110);x.cash+=b;x.mood=clamp(x.mood+15);sum+=b}
    log('神谕',`💰 天降横财！全镇 ${aliveAdults.length} 位居民共领到 ¥${sum} 红包，街头消费热情瞬间引爆！`,null,null,0)
   }else if(v==='cupid'){
    const singles=aliveAdults.filter(x=>x.partner==null).sort(()=>Math.random()-.5)
    let matched=0
    for(let i=0;i+1<singles.length&&matched<3;i+=2){
     const a=singles[i],b=singles[i+1]
     if(a.sex===b.sex||!eligible(a,b,P))continue
     Object.assign(relation(a,b),{like:82,trust:72,love:78,contact:w.t})
     Object.assign(relation(b,a),{like:82,trust:72,love:78,contact:w.t})
     a.reaction={t:w.t,kind:'心动',text:'突然觉得 '+b.name+' 越看越顺眼！'}
     b.reaction={t:w.t,kind:'心动',text:'好想立刻约 '+a.name+' 出去见个面！'}
     matched++
    }
    log('神谕',`💘 丘比特之箭命中了 ${matched} 对单身居民，空气里弥漫着心动的气息！`,null,null,47)
   }else if(v==='blackout'){
    const z=pick(['west','core','east'])
    w.grid&&(w.grid.outage={zone:z,since:w.t,reason:'突发大停电演习'})
    log('异常',`⚡ 上帝触发「${z}区大停电演习」，路灯骤灭，电力抢修队紧急出动！`,null,null,53)
   }else if(v==='meteor'){
    phenomenon('夜空划过绚丽的百年流星雨，全镇居民纷纷停步仰望许愿！')
    for(const x of P)if(!x.dead&&chance(.25)){
     const note='第'+(1+Math.floor(w.t/1440))+'天 亲眼目睹了百年流星雨奇观'
     x.mood=clamp(x.mood+18);x.odd=note;x.oddList??=[];x.oddList.push(note)
     x.reaction={t:w.t,kind:'奇观',text:'哇！流星雨！快许个愿！'}
    }
   }else throw Error()
  }
  else if(op==='batchpop'&&Number.isInteger(v)&&v>0&&v<=50&&P.length+v<=220){
   const usedNames=new Set(P.map(x=>x.name))
   for(let k=0;k<v;k++){
    const age=18+rand(45),home=12+(P.length%30)
    const n=person(P.length,pick(['超市员工','农场工人','厨师','工匠','医生','教师','银行职员','维修工','调酒师','待业']),home,w.t,age,usedNames)
    usedNames.add(n.name);n.born-=rand(365)*1440;n.idCard=genIdCard(n)
    n.inside=null;n.at=11;n.x=B[11].x+rand(80)-40;n.y=B[11].road.y+walkY;n.action='新迁入小镇'
    appearance(n,P);educate(n);ensureEmotions(n);P.push(n);reflect(n,P,w.t,log)
   }
   log('政务',`上帝引进了 ${v} 位新居民，全镇当前存活人口 ${P.filter(x=>!x.dead).length} 人。`,null,null,53)
  }
  else if(op==='newcomer'&&P.length<220&&typeof v==='string'&&/^[a-zA-Z0-9\p{Script=Han}·]{0,10}$/u.test(v)&&(!v||!P.some(x=>x.name===v))){
   let n=person(P.length,'待业',12,w.t)
   if(v){n.prompt=n.prompt.replace(n.name,v);n.name=v}
   n.home=null;n.inside=null;n.at=11;n.x=B[11].x;n.y=B[11].road.y+walkY;n.action='初来乍到';appearance(n,P);educate(n);P.push(n);reflect(n,P,w.t,log)
   log('日常',n.name+' 来到小镇，正在寻找住处和工作',n)
  }
  else if(!p||!Number.isInteger(id))throw Error()
  else if(op==='expand'&&Number.isInteger(v)&&Number.isInteger(to)&&B[to]){if(!city.build(p,v,true,to))throw Error()}
  else if(op==='revive'&&p.dead){p.dead=false;delete p.flowersUntil;delete p.burial;delete p.buried;delete p.died;delete p.cause;delete p.ill;p.food=60;p.mood=50;p.starved=p.distress=0;p.health=100;p.action='苏醒';p.due=w.t;log('生死',p.name+' 复活了！',p);phenomenon(p.name+' 明明去世了，却又出现了。',p)}
  else if(p.dead)throw Error()
  else if(op==='birthday'){
   const span=Math.round(525600/(w.ageSpeed||1))
   const until=p.born+Math.floor((w.t-p.born)/span+1)*span
   w.epoch=(w.epoch||0)+1;stopTalk()
   while(w.t<until&&!p.dead)step()
   p.revision=(p.revision||0)+1
  }
  else if(op==='outing'){
   if(typeof v!=='string'||v==='visit'&&!Number.isInteger(to)||!recreation.start(p,v,to))throw Error()
   p.revision=(p.revision||0)+1
  }
  else if(op==='dress'){
   if(!Array.isArray(p.wardrobe))p.wardrobe=[...new Set([p.look.top,p.look.spare].filter(Boolean))]
   p.wardrobeShift=(p.wardrobeShift||0)+1
   p.reaction={t:w.t,kind:'衣着',text:'换上了衣柜里的第'+(((Math.floor(w.t/1440)+Math.floor(p.wardrobeShift))%p.wardrobe.length+p.wardrobe.length)%p.wardrobe.length+1)+'套衣服'}
  }
  else if(op==='clothes'){if(p.wardrobe?.length>=10||!buy(p,'衣物'))throw Error()}
  else if(op==='kill')die(p)
  else if(op==='build'&&Number.isInteger(v)){if(!city.build(p,v))throw Error()}
  else if((p.duty||p.emergency)&&['go','free','sleep'].includes(op))throw Error()
  else if(op==='go'&&Number.isInteger(v)&&B[v]&&(p.age>=18||![42,47].includes(v))){delete p.order;delete p.forced;p.hold=w.t+90;go(p,v,w.t,'受命前往 · ')}
  else if(op==='say'&&str&&near(p,q))say(p,str,q)
  else if(op==='oracle'&&str&&v.trim().length<=100)react(p,'神谕',str)
  else if(op==='dream'&&str){
   p.dream=str
   if(sleeping(p))enterDream(p)
   else{
    // 清醒时下达托梦：既安排下次入睡完整做梦，也立即令其短暂恍惚如梦并执行梦境实质神谕！
    p.dreamRecall=str
    log('梦境',p.name+' 恍惚间脑海闪过一场逼真的白日梦：'+str,p)
    react(p,'托梦',str)
   }
  }
  else if(op==='goal'&&str){p.goal=str;delete p.aim;reflect(p,P,w.t,log)}
  else if(op==='money'&&[100,-100].includes(v))p.cash=Math.max(0,p.cash+v)
  else if(op==='sick')p.health=25
  else if(op==='heal'){
   if(p.deathAt!=null){
    delete p.deathAt
    delete p.oracleBeat
    p.reaction={t:w.t,kind:'治愈',text:'生命期限已解除。'}
    log('神谕',p.name+' 的生命期限已解除。',p)
    think(p,'终于可以松口气了，日子还长。','治愈')
   }
   delete p.ill;p.health=p.food=p.energy=p.mood=100
  }
  else if(op==='free'){p.path=null;delete p.plan;p.hold=0;p.due=w.t;delete p.forced}
  else if(op==='sleep'){p.path=null;delete p.chat;delete p.chatWith;delete p.plan;p.at=p.home??7;p.inside=p.home;p.x=B[p.at].x;p.y=B[p.at].y+26;p.action='睡觉';p.hold=w.t+120;p.due=p.hold}
  else throw Error()
  if(p&&['go','sleep','free','kill'].includes(op)){
   delete p.activity;delete p.order;delete p.forced;delete p.idea;delete p.meeting
   p.revision=(p.revision||0)+1
   if(op==='sleep'&&p.dream)enterDream(p)
  }
  if(p&&['oracle','dream','revive','money','weather','sick','heal'].includes(op)){
   w.anomalies??=[]
   w.anomalies.unshift({t:w.t,op,targetId:p?.id??null,desc:op==='weather'?'天空天气突然反常剧变':op==='revive'?`${p.name} 竟起死回生`:op==='money'?`${p.name} 兜里凭空出现巨额资金变动`:`城内出现难以解释的神秘异象(${op})`})
   if(w.anomalies.length>15)w.anomalies.length=15
  }
  if(op==='weather'){
   w.anomalies??=[]
   w.anomalies.unshift({t:w.t,op:'weather',targetId:null,desc:`天气在毫无征兆下瞬间剧变为${weather[w.weather]}，气温突变至 ${w.temp}°C`})
   if(w.anomalies.length>15)w.anomalies.length=15
  }
  for(const d of dialogues.slice())if(!valid(d))stopOne(d)
  if(p)save({t:w.t,kind:'干预',msg:'上帝干预了 '+p.name+' 的生活',a:p.id,place:p.inside??p.at})
 }
  function runTool(p,toolObj){return executeAgentTool(w,p,toolObj,{log,go,city,relation})}
 return {step,control,log,think,say,meet,city,os,transit,we,road,voice,stopTalk,valid,deliverBaby,runTool,get dialogue(){return dialogues[0]||null},get dialogues(){return dialogues}}
}
