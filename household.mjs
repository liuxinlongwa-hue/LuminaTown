// 家庭内部转移支付：只搬运居民已有现金，不凭空创造或销毁货币。
export const HOUSEHOLD_RULES={adultFloor:90,childFloor:30,payerBuffer:160,retiredFloor:60}

export function settleHousehold(people,t=0){
 const members=(people||[]).filter(p=>p&&!p.dead&&p.home!=null)
 const transfers=[]
 for(const target of members.slice().sort((a,b)=>Number(b.age<18)-Number(a.age<18)||a.id-b.id)){
  const floor=target.age<18?HOUSEHOLD_RULES.childFloor:target.job==='退休居民'?HOUSEHOLD_RULES.retiredFloor:HOUSEHOLD_RULES.adultFloor
  let need=Math.max(0,floor-(target.cash||0))
  if(!need)continue
  const payers=members.filter(p=>p!==target&&p.age>=18&&(p.cash||0)>HOUSEHOLD_RULES.payerBuffer+(p.reserve||10)).sort((a,b)=>(b.cash||0)-(a.cash||0))
  for(const payer of payers){if(need<=0)break;const room=(payer.cash||0)-HOUSEHOLD_RULES.payerBuffer-(payer.reserve||10);const paid=Math.min(need,Math.max(0,Math.floor(room)));if(paid<=0)continue
   payer.cash-=paid;target.cash=(target.cash||0)+paid;need-=paid;transfers.push({from:payer.id,to:target.id,amount:paid,home:target.home,t})
  }
 }
 return transfers
}

export function takeSharedFood(target,people){
 if(!target||target.home==null)return null
 const foods=['便当','面包','鸡蛋','水果','蔬菜','果干','鲜鱼']
 for(const q of people||[]){
  if(q===target||q.dead||q.home!==target.home)continue
  const food=foods.find(item=>(q.bag?.[item]||0)>0)
  if(!food)continue
  q.bag[food]--;target.bag??={};target.bag[food]=(target.bag[food]||0)+1
  return {from:q.id,to:target.id,item:food,home:target.home}
 }
 return null
}

// 家庭按人数储备 1.5 餐份，优先便宜且耐放的基础食材；采购数量受家庭可支配现金与超市库存共同限制。
export function planHouseholdGroceries(members,stock={},prices={}){
 const alive=(members||[]).filter(p=>p&&!p.dead);if(alive.length<2)return {items:[],mealUnits:0,target:0,cost:0}
 const foods=['鸡蛋','蔬菜','面包','水果']
 const have=alive.reduce((sum,p)=>sum+foods.reduce((n,item)=>n+(p.bag?.[item]||0),0),0)
 const target=Math.max(2,Math.ceil(alive.length*1.5)),want=Math.max(0,Math.min(4,target-have));if(!want)return {items:[],mealUnits:have,target,cost:0}
 let budget=alive.filter(p=>p.age>=18).reduce((sum,p)=>sum+Math.max(0,(p.cash||0)-HOUSEHOLD_RULES.payerBuffer-10),0)
 const order=['鸡蛋','蔬菜','面包','水果'].sort((a,b)=>(prices[a]||99)-(prices[b]||99))
 const items=[];let cost=0,left=want
 for(const item of order){if(left<=0)break;const price=prices[item]||99;const count=Math.min(left,stock[item]||0,Math.floor(budget/price));if(count<=0)continue;items.push({item,count,price});budget-=count*price;cost+=count*price;left-=count}
 return {items,mealUnits:have,cost,target}
}
