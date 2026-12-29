import {ECONOMY} from './public/economy.mjs'
import {buildings as B,levels,campuses} from './public/world.mjs'
const fields=['语文','数学','科学','农业','烹饪','机械','医学','金融','法律','建筑','计算机','教育']
const careers={农业:['农场工人',4],烹饪:['厨师',3],机械:['工匠',6],医学:['医生',1],金融:['银行职员',8],法律:['警察',9],建筑:['维修工',11],计算机:['设备工程师',6],教育:['教师',2]}
const pick=a=>a[Math.floor(Math.random()*a.length)]
export function educate(p){
 if(p.skills)return
 p.skills={}
 p.major=pick(fields.slice(3))
 if(p.job==='学生'){
  p.level=p.age<12?0:p.age<15?1:p.age<18?2:Math.random()<.5?3:4
  p.site=campuses[p.level]
  p.lessons=0
 }else if(p.age>=18){
  p.skills.语文=p.skills.数学=25
  let subject=Object.keys(careers).find(a=>careers[a][0]===p.job)
  if(subject)p.major=subject
  p.skills[p.major]=45+Math.floor(Math.random()*45)
 }
}
export function civic(w,log,financeFx){
 const P=w.people,S=w.shops
 function appoint(site,name){
  if(P.some(p=>!p.dead&&p.site===site))return
  let candidate=P.filter(p=>!p.dead&&p.age>=18&&p.job==='待业'&&!(p.banned>w.t)).sort((a,b)=>(b.skills.法律||0)-(a.skills.法律||0))[0]
  if(candidate){candidate.job=name;candidate.site=site;log('政务',candidate.name+' 就任'+name,candidate,null,site)}
 }
 function teach(){
  let classes=P.filter(x=>!x.dead&&x.job==='学生'&&x.inside===x.site&&x.action!=='睡觉')
  for(let student of classes){
   let teacher=P.find(x=>!x.dead&&x.job==='教师'&&x.inside===student.site&&x.action!=='睡觉')
   if(!teacher)continue
   let level=student.level
   let subject=level===0?pick(fields.slice(0,3)):level===1?pick(fields.slice(0,7)):level===2?pick(['数学','科学',student.major,teacher.major]):student.major
   let gain=teacher.skills[subject]>=50?4:student.energy<25?1:2
   student.skills[subject]=Math.min(100,(student.skills[subject]||0)+gain)
   student.lessons++
   student.action='学习'+subject;teacher.action='讲授'+subject
   log('教育',teacher.name+' 给 '+student.name+' 上了'+subject+'课，知识 +'+gain,teacher,student,student.site)
   if(student.lessons<[30,24,24,20,32,24,32][level]||student.age<[12,15,18,20,21,23,26][level])continue
   let score=student.skills[student.major]||0,next=level+1
   student.degree=levels[level]
   if(level===2)next=(student.skills.数学||0)+score>=24?4:3
   if(level>=3){
    let further=level<6&&score>=45&&student.interests.阅读+Math.random()*6>8
    if(!further){
     let [job,site]=careers[student.major]
     if((job==='医生'||job==='教师')&&level<4){job='待业';site=11}
     student.job=job;student.site=site;delete student.level
     log('教育',student.name+' 完成'+student.degree+'，毕业去向：'+job,student);continue
    }
   }
   student.level=next;student.site=campuses[next];student.lessons=0
   log('教育',student.name+' 从'+levels[level]+'升入'+levels[next],student)
  }
 }
 function tick(){
  let m=w.t%1440
  if(m===450||!w.council){
   w.council=true;appoint(53,'审批员');appoint(54,'监察员')
   let pupils=P.filter(p=>!p.dead&&p.job==='学生')
   let sites=[...new Set(pupils.map(p=>p.site))].sort(()=>Math.random()-.5)
   let teachers=P.filter(p=>!p.dead&&p.job==='教师')
   teachers.forEach((x,i)=>{x.site=sites[i%sites.length]??2})
  }
  if([660,810,930].includes(m))teach()
  if(m===1020){
   let officer=P.find(x=>!x.dead&&x.site===54)
   for(let x of P)if(x.bribe&&officer&&x!==officer&&Math.random()<.35){
    let recovered=Math.min(x.cash,x.bribe*2)
    x.cash-=recovered;S[53].cash+=recovered;x.bribe=0;x.job='待业';x.site=11;x.banned=w.t+14400
    log('政务',officer.name+' 查实 '+x.name+' 受贿，免职并追缴 '+recovered+' 元',officer,x,54)
   }
  }
  if(m===360){
   for(let id of [2,50,51,52,54,9,1]){
    const sum=Math.min(Math.max(0,S[53].cash-ECONOMY.publicReserve),Math.max(0,ECONOMY.publicReserve-S[id].cash))
    S[id].cash+=sum;S[53].cash-=sum
    if(sum){financeFx?.(53,id,sum,'机构运营拨款');log('政务','财政拨付 '+sum+' 元给'+B[id].name,null,null,53)}
   }
  }
 }
 function approve(p){
  let officer=P.find(x=>!x.dead&&x.site===53&&x!==p)
  if(!officer)return 0
  if(p.cash>=40&&Math.random()<(p.trait==='贪心'?.55:.18)){
   if(Math.random()<(officer.trait==='贪心'?.8:.25)){
    p.cash-=40;officer.cash+=40;officer.bribe=(officer.bribe||0)+40
    log('政务',officer.name+' 收取 '+p.name+' 的40元贿赂，违规加快审批',officer,p,53)
    return 0
   }
   log('政务',officer.name+' 拒绝了 '+p.name+' 的贿赂，按常规审查',officer,p,53)
  }
  log('政务',p.name+' 的建设申请进入常规审批，预计4小时',p,officer,53)
  return 240
 }
 return {tick,approve}
}
