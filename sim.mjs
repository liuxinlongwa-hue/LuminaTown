import {outings} from './activities.mjs'
import {appearance,fabrics} from './public/resident.mjs'
import {decree,response} from './divine.mjs'
import {buildings as B,items,jobs,work,roles,weather,walkRoute,sidewalk,walkX,walkY,outdoors,baseCount,townMap,crossing,near as canTalk,affordable,reserve,distant,friends,seasonOf,seasonWeather,isWeekend} from './public/world.mjs'
import {reflect,support,ensureEmotions,feel,decayEmotions,topEmotion} from './life.mjs'
import {cityOS,ensureCityOS} from './cityos.mjs'
import {transitSystem,ensureTransit} from './transit.mjs'
import {worldEngine,ensureWorldEngine} from './world_engine.mjs'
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
const traits=['好奇','热心','孤僻','敏锐','乐观','内向','急躁','勤奋','浪漫','贪心','随和','胆小']
const goals=['攒钱开一家小店','找到知心朋友','照顾好家人','弄懂小镇里的怪事','成为出色的厨师','每天过得轻松自在','学一门新手艺']
const names='林夏 陈屿 周禾 沈星 顾小满 苏木 李青 江月 唐果 陆川 温言 宋雨 许舟 白露 叶知秋 程野 赵阳 夏安 梁晓 韩松 谢梨 齐云 孙明 方晴 王小虎 林晚 秦风 杨柳 何宁 徐帆 钟南 罗溪 刘洋 郑欣 萧远 石榴 熊柏 马可 蒋晨 池鱼 金豆 余乐 姜米 于小雨 薛琳 陈山 周兰 彭海 沈梦 吴冬'.split(' ')
function habits(age){
 return {pace:age>65?5+rand(4):7+rand(8),phase:Math.random(),shift:rand(86)-43,
  interests:Object.fromEntries(['运动','阅读','社交','自然','音乐','美食','经营'].map(k=>[k,rand(10)]))}
}
export function eligible(p,q,people){
 if(p===q||p.dead||q.dead||p.age<18||q.age<18)return false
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
function person(id,job,home,t,years){
 let trait=pick(traits),age=years??(job==='婴儿'?0:20+rand(36)),goal=age<6?'和家人一起玩':pick(goals)
 let name=names[id]||pick('林陈周李')+pick('乐星晴木安')+pick('宝月山天')+id
 let site=work[roles.findIndex(r=>job.includes(r))]??11
 if(site===4) site+=id%2
 return {...habits(age),id,name,job,site,home,trait,goal,age,born:t,sex:id%2?'男':'女',prompt:'你叫'+name+'，最初是'+age+'岁的'+job+'。你性格'+trait+'，想'+goal+'。你喜欢'+pick(['读书','散步','画画','做饭','听雨','唱歌'])+'，害怕'+pick(['孤独','失败','被误解','黑暗','贫穷'])+'。',cash:age?100+rand(400):0,bag:{},food:60+rand(40),energy:75+rand(25),mood:55+rand(45),health:100,rel:{},memory:[],parents:[],bed:1260+rand(150),wake:360+rand(110),inside:home,at:home,due:t,action:'在家休息',x:B[home].x,y:B[home].y+25}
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
  const targetPop=Math.min(200,Math.max(50,Number(process.env.TOWN_POP)||50))
  while(P.length<targetPop){
   const age=18+rand(38),home=P.length%30+12
   const extra=person(P.length,pick(['超市员工','农场工人','厨师','工匠','待业']),home,t,age)
   extra.born-=rand(365)*1440;appearance(extra,P);P.push(extra)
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
 delete p.activity
 let b=B[id],a=B[p.at]
 if(p.inside===id){p.due=t+2;return}
 delete p.chat;delete p.chatWith
 if(id!==47)delete p.date
 if(p.inside!=null){p.x=a.x;p.y=a.y+26}
 p.inside=null
 if(p.plan?.id!==id){delete p.plan;delete p.reason}
 p.velocity=p.plan?.run?19+rand(6):p.plan?.action==='在公园慢走'?4+rand(3):Math.max(4,p.pace+rand(5)-2-(p.energy<30?2:0))
 p.path=walkRoute(p,b)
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
  p.x=b.x+(p.inside==null?rand(41)-20:0);p.y=p.inside==null?b.road.y+walkY-2+rand(5):b.y+26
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
 const we=worldEngine(w,log)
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
 let dialogue=null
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
  const {cash,minutes}=kind==='神谕'?decree(str):{}
  if(cash)p.cash+=cash
  if(minutes)p.deathAt=w.t+minutes
  const [delta,action,text,followUp]=response(p,kind,str,cash,minutes,P)
  p.mood=clamp(p.mood+delta)
  if(cash)feel(p,'欣喜',45)
  else if(minutes)feel(p,'焦虑',80)
  else if(kind==='神谕'){
   if(/快(?:要)?死|要死|活不长|大限|时日无多/.test(str))feel(p,'焦虑',65)
   else if(/病|伤|骨折|倒下/.test(str))feel(p,'焦虑',30)
   else if(/别怕|放心|平安|加油|会好|祝福|好运/.test(str)){feel(p,'焦虑',-20);feel(p,'欣喜',20)}
  }
  p.reaction={t:w.t,kind,text}
  if(followUp)p.oracleBeat={at:w.t+(followUp.delay||2),kind,action:followUp.action,text:followUp.text,moodDelta:followUp.moodDelta||0,go:followUp.go}
  else delete p.oracleBeat
  log('神谕',p.name+' · '+kind+'「'+str+'」 · '+text,p)
  think(p,text,kind)
  // 保留路途、睡眠和正在执行的任务，空闲时才短暂停下来。
  if(!sleeping(p)&&!p.path&&!p.duty&&!p.emergency&&!p.mourning&&!(p.hold>w.t)&&!(p.chat>w.t)&&!(p.privateUntil>w.t)){
   p.action=action;p.due=w.t+Math.min(5,minutes||5)
  }
  ask(p,kind==='神谕'?'回应神谕':kind==='托梦'?'感受托梦':'梦醒回想')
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
  p.bubble=msg.trim().slice(0,60);p.listener=q.id;p.voice=kind;p.until=w.t+Math.max(4,Math.ceil(p.bubble.length/5))*Math.max(1,w.speed)
  log(kind,p.name+' 对 '+q.name+'说：“'+p.bubble+'”',p,q)
  return true
 }
 function stopTalk(){
  if(!dialogue)return
  for(let id of dialogue.ids){
   let p=P[id]
   delete p.chatWith;delete p.chat;p.until=0
   p.nextTalk=w.t+18+rand(35)
  }
  dialogue=null
 }
 function valid(d){
  if(d!==dialogue||!d||d.deadline<w.t||w.speed>5)return false
  let [p,q]=d.ids.map(i=>P[i])
  return near(p,q)&&p.chatWith===q.id&&q.chatWith===p.id&&p.inside===d.place
 }
 function voice(p,obj,d){
  if(!valid(d)||d.speaker!==p.id)return false
  let q=P[p.chatWith],line=typeof obj.speech==='string'?obj.speech.trim().slice(0,60):''
  let repeat=p.memory.slice(-12).some(e=>e.kind==='AI对话'&&e.msg.endsWith('“'+line+'”'))
  if(!line||repeat||/^(你好啊?|您好|嗨|哈喽|早安|早上好|最近过得怎么样|早饭吃了没)[，。！？!?.~～]*$/.test(line)){stopTalk();return false}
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
  d.done=d.turn>=d.limit||obj.finish===true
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
  if(dialogue||!near(p,q)||w.speed>5)return
  let d={reason,ids:[p.id,q.id],place:p.inside,speaker:p.id,turn:0,limit:2+rand(3),deadline:w.t+65*Math.max(1,w.speed)}
  dialogue=d
  for(let [x,y] of [[p,q],[q,p]]){x.chatWith=y.id;x.chat=d.deadline}
  if(turn(d)!==true){
   for(let x of [p,q]){delete x.chat;delete x.chatWith}
   dialogue=null
  }
 }
 function talkStep(){
  let d=dialogue
  if(!d)return
  if(!valid(d))return stopTalk()
  if(d.waiting||w.t<d.next)return
  if(d.done||turn(d)===false)stopTalk()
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
  return c
 }
 function die(p,cause='去世'){
  delete p.activity;delete p.order;delete p.forced;delete p.plan;delete p.idea;delete p.reply;delete p.date;delete p.oracleBeat;delete p.pregnancy;p.hold=0;p.dead=true;p.died=w.t;p.cause=cause;p.health=0;p.action='已离世 · '+cause;p.path=null;p.until=0
  delete p.deathAt;delete p.dream;delete p.dreamRecall
  delete p.emergency;delete p.mourning;road.funeral(p)
  schedule.cancel(p)
  inherit(p)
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
  if(!known&&!reason)return
  if(distant(p,q,w.t))return
  if(p.trait==='贪心'&&q.cash>p.cash+300&&chance(.25))feel(p,'羡慕',12)
  else if(p.values?.进取>65&&q.cash>p.cash+500&&chance(.15))feel(p,'羡慕',8)
  if(known&&(r?.trust<0||s?.trust<0)&&p.partner!==q.id&&chance(.8))return
  q.nextTalk=p.nextTalk=w.t+12+rand(23)
  let secret=p.partner!=null||q.partner!=null
  if(w.t%1440>=1080&&[42,45].includes(p.inside)&&p.partner!==q.id&&q.partner!==p.id&&eligible(p,q,P)&&[p,q].every(x=>x.cash>=15&&x.mood>35&&!(x.hold>w.t)&&!(x.privateUntil>w.t))&&known&&r?.like>8&&s?.like>8&&chance(secret?.085:.22)&&!P.some(x=>x.inside===47||x.path&&x.dest===47)){
   for(let x of [p,q]){
    x.date=x===p?q.id:p.id
    x.cash-=15;S[47].cash+=15;go(x,47,w.t);x.hold=w.t+1
   }
   save({t:w.t,kind:'私密',msg:p.name+' 和 '+q.name+' 各付15元，预订了松风酒店的双人房',a:p.id,b:q.id,place:47})
   return
  }
  if(known&&(p.inside===47||p.partner===q.id&&w.t%1440>1100))intimate(p,q)
  if(live){
   if(!(p.hold>w.t||q.hold>w.t)&&!p.mourning&&!q.mourning)converse(p,q,reason)
   return
  }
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
   if((shop.stock.果酒||0)>20||!transfer(S[0],shop,'水果'))return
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
   const emoThought=top&&({悲痛:'心里空落落的，总想起离开的人。',焦虑:'总觉得心里不踏实，睡也睡不稳。',孤独:'忙完一圈，身边好像连个说话的人都没有。',愧疚:'想起之前的事，心里还是有点过意不去。',羡慕:'看别人日子过得宽裕，自己也得加把劲。',欣喜:'今天真开心，连风都轻快了些。'})[top.key]
   const feeling=p.health<40?'再撑下去怕是要耽误事，得去医院看看。':p.food<25?(p.cash<4?'肚子好饿，开口求人真难。':'得先找点吃的。'):p.energy<28?'今天太累了，想早点休息。':emoThought||(p.mood<25?'心里堵得慌，想找个信得过的人聊聊。':p.reason)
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
  if(!willing(p,q)||!willing(q,p)||P.some(x=>x!==p&&x!==q&&!x.dead&&x.inside===p.inside))return
  if(p.decideAfter>w.t||q.decideAfter>w.t)return
  p.decideAfter=q.decideAfter=w.t+120
  let agrees=(a,b)=>chance(Math.min(.92,.25+a.rel[b.id].like/110+a.interests.社交/25))
  if(!agrees(p,q)||!agrees(q,p))return
  let kind=couple?'伴侣亲密':p.partner!=null||q.partner!=null?'婚恋关系外的秘密约会':'一夜情'
  for(let [a,b] of [[p,q],[q,p]]){
   if(!couple&&a.partner!=null){
    a.affair=b.id
    const partner=P[a.partner]
    if(!partner.dead&&chance(.18)){relation(partner,a).trust-=25;partner.mood=clamp(partner.mood-22);save({t:w.t,kind:'私密',msg:partner.name+' 发现 '+a.name+' 隐瞒了一段关系，双方发生争执。',a:partner.id,b:a.id,place:47})}
   }
   a.privateUntil=w.t+1440;delete a.date;a.due=w.t+35
   let r=relation(a,b);r.last=w.t;r.intimacy=(r.intimacy||0)+1;r.historyType=kind
   a.mood=clamp(a.mood+rand(12)-3)
  }
  save({t:w.t,kind:'私密',msg:p.name+' 与 '+q.name+' 在'+B[p.inside].name+'双方自愿发生了性关系（'+kind+'）。',a:p.id,b:q.id,place:p.inside})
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
  if(p.age>=18&&m>1050)offer(42,'在酒吧听音乐','想听现场演奏','音乐',3)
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
  if(!o||p.at!==o.id||o.cost&&!affordable(p,o.cost))return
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
  if(o.cost){p.cash-=o.cost;shop.cash+=o.cost;log('交易',p.name+' 在'+B[o.id].name+'消费'+o.cost+'元',p)}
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
  if(p.hold>t)return
  delete p.reason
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
   let id=p.forced;delete p.forced
   if(p.idea&&p.idea.id===id){p.plan=p.idea;p.reason=p.idea.why;delete p.idea}
   if(p.inside===id&&p.plan)return arrive(p)
   go(p,id,t);return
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
  if(p.action==='睡觉'){p.action='起床';ask(p,'醒来了，安排今天');p.bed=1260+rand(150);p.wake=360+rand(110)}
  if(p.order){let a=p.order;delete p.order;if(buy(p,a))return}
  if(p.energy<12&&p.age>2&&p.food>=15){
   if(!here(p,h))return go(p,h,t)
   p.action='午睡';p.energy+=20;if(p.dream)enterDream(p);return
  }
  if((p.ill||p.health<65)&&p.food>=46){
   if(p.inside!==1)return go(p,1,t,'去看病 · ')
   if(p.ill){log('健康',p.name+' 到医院治疗'+p.ill,p);delete p.ill}
   p.action='接受治疗';p.health=clamp(p.health+18);return
  }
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
  if(p.job==='待业'&&(p.cash<130||p.aim?.kind==='save')&&chance(.04+p.values.进取/1000)){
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
     let shop=S[p.site],pay=Math.min(shop.cash,p.job.includes('老板')||p.shop!=null?60:40+Math.floor((p.skills?.[p.major]||0)/15))
     p.paid=day;p.cash+=pay;shop.cash-=pay;log('交易',p.name+' 领取了 '+pay+' 元收入',p)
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
  city.tick();os.tick();transit.tick();we.tick();road.tick();talkStep()
  if(t%1440===0)for(const p of P)reflect(p,P,t,log)
  schedule.tick()
  if(t%1440===360&&!(w.manualWeatherUntil>t)){
   const next=seasonWeather(t),prevSeason=seasonOf(t-1440).name,nowSeason=seasonOf(t).name
   w.temp=next.temp;w.weather=next.weather
   if(nowSeason!==prevSeason)log('日常','季节更替，拾光镇进入了'+nowSeason+'季。')
   else log('日常','今日'+nowSeason+'季'+weather[w.weather]+'，气温 '+w.temp+'℃'+(isWeekend(t)?'（周末）':'')+'。')
  }
  if(t%1440===0){
   const kitchen=S[3].stock
   if(kitchen.鲜鱼){const n=Math.min(6,kitchen.鲜鱼);kitchen.鲜鱼-=n;add(kitchen,'便当',n);log('生产','餐厅用鲜鱼做了 '+n+' 份便当',null,null,3)}
   for(let id of [4,5,6,8]){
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
    p.starved=p.food===0?(p.starved||0)+15:0
    if(p.starved>=4320){die(p,'因长期断粮饿死');continue}
    if(p.inside==null&&(w.temp<0||w.temp>38)&&chance(.15))p.health-=4
    if(!p.ill&&p.inside==null&&chance(w.weather===3?.025:w.weather===4||w.temp<2?.015:w.temp>=35?.02:w.weather===2?.006:0)){
     p.ill=w.temp>=35?'高温不适':w.weather===3||w.weather===2?'淋雨后发热':'受寒不适'
     p.health=Math.max(1,p.health-25);log('健康',p.name+' 出现'+p.ill+'，打算去医院',p)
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
    // 绿灯也要避开还没驶离的车，允许已在车道上的人继续向外走。
    p.wait=!p.duty&&d>0&&(crossing(p.x,p.y,dx,dy,t)||w.cars.some(v=>{
     let a=v.x-p.x,b=v.y-p.y
     if(Math.abs(a)>60||Math.abs(b)>60)return false
     let next=(a-dx)**2+(b-dy)**2
     return next<17**2&&next<a*a+b*b
    }))
    if(p.wait)continue
    // 强化行人迎面避让与侧向靠右错开：提前在 24px 感知并绕行，杜绝两人迎面直接穿身而过。
    let sx=0,sy=0
    const flen=Math.hypot(dx,dy)||1,rnx=-dy/flen,rny=dx/flen
    for(const q of P){
     if(q===p||q.dead||q.inside!=null)continue
     const ox=p.x-q.x,oy=p.y-q.y,dist=Math.hypot(ox,oy)
     if(dist>0.1&&dist<24){
      const push=(24-dist)*0.48
      sx+=(ox/dist)*push+rnx*(dist<16?3.6:1.8)
      sy+=(oy/dist)*push+rny*(dist<16?3.6:1.8)
     }
    }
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
  else if(op==='weather'&&weather[v]&&Number.isInteger(v)){w.weather=v;w.manualWeatherUntil=w.t+1440;phenomenon('天空突然变成了'+weather[v]+'。')}
  else if(op==='temp'&&Number.isInteger(v)&&v>=-50&&v<=60){w.temp=v;w.manualWeatherUntil=w.t+1440;phenomenon('气温突然变成了'+v+'℃。')}
  else if(op==='skip'&&[60,360,1440].includes(v)){w.epoch=(w.epoch||0)+1;stopTalk();for(let i=0;i<v;i++)step()}
  else if(op==='newcomer'&&P.length<200&&typeof v==='string'&&/^[a-zA-Z0-9\p{Script=Han}·]{0,10}$/u.test(v)&&(!v||!P.some(x=>x.name===v))){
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
  else if(op==='dream'&&str){p.dream=str
   if(sleeping(p))enterDream(p)
   else{
    p.reaction={t:w.t,kind:'托梦',text:'已安排，将在下次入睡时梦见「'+str+'」。'}
    log('神谕','为'+p.name+'安排了下一场梦',p)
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
  if(dialogue&&!valid(dialogue))stopTalk()
  if(p)save({t:w.t,kind:'干预',msg:'上帝干预了 '+p.name+' 的生活',a:p.id,place:p.inside??p.at})
 }
  return {step,control,log,think,say,meet,city,os,transit,we,road,voice,stopTalk,valid,deliverBaby,get dialogue(){return dialogue}}
}
