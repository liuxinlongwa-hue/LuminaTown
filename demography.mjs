// AI 政府的人口治理：只基于公开统计自动决策，玩家无需也不会被要求操作。
export const POPULATION_POLICIES = Object.freeze([
 {key:'balanced',id:'pop-balanced',title:'人口与社会承载均衡令',desc:'生育由家庭自主决定，政府按住房、就业与财政季度评估人口趋势。',birthChance:.05,cashThreshold:120,birthGrant:0,childDailyAllowance:0,parentalLeaveDays:0,migrationQuota:0,relocationGrant:0,maxPopulation:220},
 {key:'family',id:'pop-family',title:'育儿友好激励令',desc:'向新生儿家庭发放一次性育儿礼包，降低备孕家庭现金压力并延长产假。',birthChance:.075,cashThreshold:40,birthGrant:120,childDailyAllowance:2,parentalLeaveDays:2,migrationQuota:0,relocationGrant:0,maxPopulation:220},
 {key:'care',id:'pop-care',title:'普惠托育与育儿津贴令',desc:'在育儿礼包基础上发放每日儿童营养津贴、延长产假，并引进一名紧缺青年人才。',birthChance:.08,cashThreshold:30,birthGrant:140,childDailyAllowance:3,parentalLeaveDays:3,migrationQuota:1,relocationGrant:50,maxPopulation:220},
 {key:'settlement',id:'pop-settlement',title:'青年安居与家庭发展令',desc:'保持育儿激励并实行有管理的人才迁入，每个30日周期最多引进六名有住房与就业对接的青年。',birthChance:.075,cashThreshold:40,birthGrant:120,childDailyAllowance:2,parentalLeaveDays:2,migrationQuota:6,relocationGrant:60,maxPopulation:220},
 {key:'restraint',id:'pop-restraint',title:'承载能力与住房优先令',desc:'财政、就业或住房压力上升时暂停迁入与现金奖励，优先保障现有居民生活，不强制限制家庭生育。',birthChance:.035,cashThreshold:160,birthGrant:0,childDailyAllowance:0,parentalLeaveDays:0,migrationQuota:0,relocationGrant:0,maxPopulation:220},
])

export function ensureDemography(w){
 w.demography??={startedAt:w.t,births:[],deaths:[],migrants:[],history:[],level:0,policy:POPULATION_POLICIES[0],lastReview:null,census:null}
 const d=w.demography;d.births??=[];d.deaths??=[];d.migrants??=[];d.history??=[];d.level??=0;d.policy??=POPULATION_POLICIES[0];d.lastReview??=null;d.census??=null
 return d
}

export function activePopulationPolicy(w){return ensureDemography(w).policy||POPULATION_POLICIES[0]}

export function recordDemographic(w,kind,t=w.t){
 const d=ensureDemography(w),list=kind==='birth'?d.births:kind==='death'?d.deaths:d.migrants
 list.push(t);if(list.length>500)list.splice(0,list.length-300);return list.length
}

export function populationCensus(w){
 const d=ensureDemography(w),P=(w.people||[]).filter(p=>p&&!p.dead),t=w.t,cut=t-30*1440,alive=P.length
 const births30=d.births.filter(x=>x>cut).length,deaths30=d.deaths.filter(x=>x>cut).length,migrants30=d.migrants.filter(x=>x>cut).length
 const eligibleCouples=P.filter(p=>p.age>=20&&p.age<46&&p.home!=null&&p.partner!=null&&p.id<p.partner&&P[p.partner]&&!P[p.partner].dead&&P[p.partner].home===p.home&&P[p.partner].age>=20&&P[p.partner].age<46).length
 const singleAdults=P.filter(p=>p.age>=20&&p.age<46&&p.home!=null&&(p.partner==null||!P[p.partner]||P[p.partner].dead)).length
 const readyThreshold=activePopulationPolicy(w).cashThreshold??120,financiallyReadyCouples=P.filter(p=>p.age>=20&&p.age<46&&p.home!=null&&p.partner!=null&&p.id<p.partner&&P[p.partner]&&!P[p.partner].dead&&P[p.partner].home===p.home&&P[p.partner].age>=20&&P[p.partner].age<46&&(p.cash||0)+(P[p.partner].cash||0)>=readyThreshold).length
 const workingAge=P.filter(p=>p.age>=18&&p.age<65),unemployed=workingAge.filter(p=>['待业','无业','失业'].includes(p.job)).length
 const children=P.filter(p=>p.age<15).length,elderly=P.filter(p=>p.age>=65).length,homeless=P.filter(p=>p.home==null).length
 const elapsedDays=Math.max(1/48,Math.min(30,(t-d.startedAt)/1440+1/48))
 const expectedBirths=eligibleCouples*.11*Math.min(1,elapsedDays/30)
 const treasury=w.shops?.[53]?.cash||0,unemploymentRate=workingAge.length?unemployed/workingAge.length:0
 const pressure=alive>=POPULATION_POLICIES[0].maxPopulation||unemploymentRate>.24||treasury<80||homeless>Math.max(6,alive*.08)
 const shortage=alive<95||deaths30>births30||births30<expectedBirths
 return {t,alive,births30,deaths30,migrants30,netNatural:births30-deaths30,eligibleCouples,singleAdults,financiallyReadyCouples,workingAge:workingAge.length,unemployed,unemploymentRate,children,elderly,homeless,expectedBirths,treasury,pressure,shortage,elapsedDays,familyEvents:w.familyLife?.events||0,familyMatches:w.familyLife?.matches||0}
}

export function reviewPopulationPolicy(w){
 const d=ensureDemography(w)
 if(d.lastReview!=null&&w.t-d.lastReview<7*1440)return null
 const census=populationCensus(w);d.census=census;d.lastReview=w.t
 let desired=d.level??0
 if(census.pressure)desired=4
 else if(census.shortage)desired=Math.min(3,Math.max(1,(d.level||0)+1))
 else if(census.netNatural>0&&census.alive>=95)desired=Math.max(0,(d.level||0)-1)
 const changed=desired!==d.level||d.policy?.key!==POPULATION_POLICIES[desired].key
 d.level=desired;d.policy={...POPULATION_POLICIES[desired]}
 if(!changed)return null
 d.history.push({t:w.t,level:desired,key:d.policy.key,reason:census.pressure?'承载压力':census.shortage?'出生不足':'人口恢复',census});if(d.history.length>60)d.history.shift()
 if(!Array.isArray(w.policies))w.policies=[]
 for(const p of w.policies)if(p.category==='population')p.active=false
 w.policies.unshift({id:d.policy.id,title:d.policy.title,desc:d.policy.desc,since:w.t,active:true,category:'population',level:desired});if(w.policies.length>8)w.policies.length=8
 return {policy:d.policy,census,reason:census.pressure?'承载压力':census.shortage?'出生不足':'人口恢复'}
}
