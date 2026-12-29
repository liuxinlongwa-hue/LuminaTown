// 拾光镇使用人民币标尺，参考河南城市日常消费与薪酬。游戏月为 30 日。
export const ECONOMY = Object.freeze({
  treasury:250000, expansionReserve:120000, landExpansion:45000, bank:1000000, insurance:100000, businessReserve:12000, publicReserve:18000,
  freshAdultCash:3200, livingReserve:140, rent:[450,720,980], lateRentDays:3,
  socialContribution:12, relief:300, publicStipend:40, pension:65,
  bankLoanMin:500, bankLoanMax:20000, bankLoanDefault:2000, privateLoanMin:50, privateLoanMax:20000,
  privateLoanDefault:500, loanInterest:.06, incomeAllowance:5000, salesTaxThreshold:100000, salesTaxRate:.01,
  metro:3, hsr:48, air:480, taxiStart:9, taxiStep:2,
  lunch:18, cafe:18, bar:28, gym:30, communityMeal:12, fruitSnack:8, hotel:160, petAdoption:380, bicycle:690,
  clinic:15, emergencyExam:180, medicalCap:1800, clinicReimbursement:.5,
  minorFine:100, ordinaryFine:200, seriousFine:1000, litterFine:50,
  childMeals:40
})

export const GOODS_PRICES = Object.freeze({
  蔬菜:5,面粉:5,鸡蛋:2,面包:8,便当:ECONOMY.lunch,药品:28,婴儿用品:89,木材:50,家具:650,水果:8,衣物:129,
  果干:15,宠物粮:30,鲜鱼:28,鱼竿:89,鱼饵:12,果酒:26,五金工具:89,牛肉:38,猪肉:18
})

export const VEHICLE_OFFERS = Object.freeze([
  {id:'micro',name:'微型代步车',kind:'dome',price:44800},
  {id:'electric',name:'紧凑新能源两厢',kind:'dolphin',price:69800},
  {id:'sedan',name:'家用三厢车',kind:'sedan',price:109800},
  {id:'suv',name:'紧凑型 SUV',kind:'chery_suv',price:139800},
  {id:'executive',name:'行政轿车',kind:'benz',price:319800}
])

const JOB_MONTHLY_PAY = new Map(Object.entries({
 '超市员工':3200,'农场工人':3100,'餐厅服务员':3300,'厨师':5200,'小吃厨师':4500,
 '工匠':5000,'五金技工':4900,'维修工':5200,'矿工':6200,'调酒师':4300,
 '服装店员':3500,'超市老板':6200,'餐厅老板':7000,'农场主':6100,'个体店主':5500,
 '医生':8500,'护士':4800,'教师':5600,'警察':6500,'消防员':6000,'狱警':6100,
 '律师':7600,'会计':5300,'银行职员':6200,'网络运维':6500,'程序员':9500,
 '健身教练':5200,'宠物护理员':4200,'导游':4600,'审批员':5100,'监察员':6200,'法官':7800,'市长':9800
}))
const INDUSTRY_WAGE = {factory:4800,service:3600}

export function salaryFor(p,industryMode,workdays=22){
 const job=String(p.job??'')
 if(/^(?:婴儿|幼儿|学生|待业|无业|失业|退休居民|自由职业)$/.test(job)||!job)return {month:0,day:0,delta:0}
 const base=JOB_MONTHLY_PAY.get(job)??(
  /董事长|总经理/.test(job)?11500:/店长|主管|经理|老板|主理人/.test(job)?5900:
   /工程师|程序员|技术总监/.test(job)?8300:/技工|机械|制造|采选|工艺/.test(job)?4900:
    /护士|护理/.test(job)?4600:/医生|医师/.test(job)?7600:
     /辅导|讲师|教师/.test(job)?5400:/设计|摄影|媒体/.test(job)?5400:
      /助理|文员|专员/.test(job)?4000:(INDUSTRY_WAGE[industryMode]??3500)
 )
 const gradeBonus=Math.min(3,p.career?.grade||0)*380
 const skillBonus=60*Math.min(6,Math.floor((p.skills?.[p.major]||0)/15))
 let varDelta=0
 if(p.age!=null||p.id!=null||p.career?.efficiency!=null){
  // 工龄与资历 + 个人绩效浮动（有人涨薪、有人因效率/市场波动小幅降薪）
  const expBonus=p.age!=null?Math.min(10,Math.max(0,p.age-22))*85:0
  const seedMod=p.id!=null?((((p.id*37+job.length*13)%17)-7)*0.015):0
  const effMod=p.career?.efficiency!=null?((p.career.efficiency-80)*0.004):0
  const dynMod=p.career?.salaryDelta!=null?Number(p.career.salaryDelta):Math.round(base*(seedMod+effMod))
  varDelta=expBonus+dynMod
 }
 const month=Math.max(1800,Math.round(base+gradeBonus+skillBonus+varDelta))
 return {month,day:Math.round(month/workdays),base,delta:month-base}
}

const TAX_BRACKETS = [[3000,.03],[12000,.1],[25000,.2],[35000,.25],[55000,.3],[80000,.35],[Infinity,.45]]
export function monthlyIncomeTax(gross){
 let remaining=Math.max(0,gross-ECONOMY.incomeAllowance),tax=0,lower=0
 for(const [upper,rate] of TAX_BRACKETS){
  const amount=Math.min(remaining,upper-lower)
  tax+=amount*rate;remaining-=amount
  if(!remaining)break
  lower=upper
 }
 return Math.round(tax*100)/100
}

export function monthlySalesTax(sales){
 return sales>ECONOMY.salesTaxThreshold?Math.round(sales/(1+ECONOMY.salesTaxRate)*ECONOMY.salesTaxRate*100)/100:0
}

export function medicalPrice(ill,{emergency=false}={}){
 if(emergency)return {exam:ECONOMY.emergencyExam,treatment:/重伤|重症|肺炎|骨折|突发/.test(ill)?680:160}
 if(/重伤|重症|肺炎|骨折|突发/.test(ill))return {exam:60,treatment:/重伤|重症/.test(ill)?1200:520}
 return {exam:ECONOMY.clinic,treatment:/轻微|感冒/.test(ill)?38:65}
}
