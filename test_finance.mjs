import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'
import {ECONOMY} from './public/economy.mjs'
import {buildings} from './public/world.mjs'

{
 const w=create(),events=[],game=engine(w,e=>events.push(e))
 w.people.length=2
 const [a,b]=w.people
 Object.assign(a,{age:35,cash:900,inside:0,partner:null,prison:null})
 Object.assign(b,{age:33,cash:150,inside:3,partner:null,prison:null})
 w.shops[8].cash=1500
 const total=()=>a.cash+b.cash+w.shops[8].cash
 const balance=total()
 const control=(op,v,to)=>game.control({op,id:a.id,v,to})
 const check=(from,to,amount,label)=>{
  const event=w.financeFx.at(-1)
  assert.deepEqual([event.from.name,event.to.name,event.amount,event.label],[from,to,amount,label])
  assert.equal(total(),balance,'任何居民间转账或贷款不得凭空产生或减少现金')
 }
 control('transfer_money',26,b.id)
 assert.deepEqual([a.cash,b.cash,w.debts.length],[874,176,0])
 check(a.name,b.name,26,'居民转账')

 control('lend_money',60,b.id)
 assert.deepEqual([a.cash,b.cash,w.debts[0].amount],[814,236,60])
 check(a.name,b.name,60,'私人借款')
 game.control({op:'repay_personal',id:b.id,v:15,to:a.id})
 assert.equal(w.debts[0].amount,45)
 check(b.name,a.name,15,'归还私人借款')
 game.control({op:'repay_personal',id:b.id,v:45,to:a.id})
 assert.equal(w.debts.length,0)
 check(b.name,a.name,45,'归还私人借款')

 control('bank_loan',500)
 assert.deepEqual([a.cash,w.shops[8].cash,a.loan.balance],[1374,1000,530])
 check(buildings[8].name,a.name,500,'银行贷款放款')
 control('bank_repay',32)
 assert.equal(a.loan.balance,498)
 check(a.name,buildings[8].name,32,'归还银行贷款')
 control('bank_repay',498)
 assert.equal(a.loan,undefined)
 check(a.name,buildings[8].name,498,'归还银行贷款')
 a.loan=16
 control('bank_loan',500)
 assert.equal(a.loan.balance,546,'老存档的数字型贷款仍应纳入余额')

 const unchanged=JSON.stringify([a.cash,b.cash,w.shops[8].cash,w.debts.length,w.financeFx.length])
 assert.throws(()=>control('transfer_money',99999,b.id))
 assert.throws(()=>control('transfer_money',3,a.id))
 assert.throws(()=>control('transfer_money',-2,b.id))
 assert.throws(()=>control('repay_personal',1,b.id))
 assert.throws(()=>control('bank_repay',547))
 w.blacklist.push(a.id)
 assert.throws(()=>control('bank_loan',500))
 assert.equal(JSON.stringify([a.cash,b.cash,w.shops[8].cash,w.debts.length,w.financeFx.length]),unchanged)

 control('lend_money',80,b.id)
 const due=w.debts[0].dueAt
 b.cash=7
 w.t=Math.ceil((due-50)/120)*120+49
 a.due=b.due=w.t+50
 game.step()
 assert.equal(w.debts[0].amount,73,'法院划扣余额之后须继续保留未还部分')
 assert.ok(w.blacklist.includes(b.id))
 assert.equal(w.financeFx.findLast(fx=>fx.label==='法院划扣私人欠款')?.amount,7)
 b.cash=100
 w.t=w.debts[0].dueAt-1
 game.step()
 assert.equal(w.debts.length,0)
 assert.equal(w.financeFx.findLast(fx=>fx.label==='到期归还私人借款')?.amount,73)
}
{
 const w=create(),g=engine(w,()=>{})
 const [p]=w.people
 w.people.length=1
 w.t=739
 Object.assign(p,{age:32,cash:25,bag:{},food:12,hydration:100,energy:100,health:100,job:'待业',
  rhythmJob:'待业',trait:'随和',action:'休息',inside:0,at:0,path:null,partner:null,prison:null,hold:0,due:740})
 w.shops[0].cash=150;w.shops[0].stock={便当:10,面包:10}
 g.step()
 const purchase=w.financeFx?.find(fx=>fx.label.includes('购买'))
 assert.ok(purchase,JSON.stringify({action:p.action,t:w.t,due:p.due,path:!!p.path,inside:p.inside,at:p.at,food:p.food,cash:p.cash,plan:p.plan,stay:p.stay,forced:p.forced,order:p.order,shop:w.shops[0]}))
 assert.equal(purchase.from.name,p.name)
 assert.equal(purchase.to.placeId,0)
 assert.equal(p.cash,25-purchase.amount)
 assert.equal(w.shops[0].cash,150+purchase.amount)
}
{
 const w=create(),game=engine(w,()=>{})
 w.people.length=2
 for(const p of w.people)Object.assign(p,{age:30,cash:1,food:40,hydration:100,energy:90,health:100,
  job:'待业',prison:null,partner:null,due:9000,reliefCount:0})
 w.shops[53].cash=ECONOMY.relief;w.t=59
 game.step()
 assert.equal(w.shops[53].cash,0)
 assert.deepEqual(w.people.map(p=>p.cash),[1+ECONOMY.relief,1],'国库只够一人时不能继续发放现金')
 const grants=w.financeFx.filter(fx=>fx.label==='政府现金扶持')
 assert.deepEqual(grants.map(fx=>[fx.from.placeId,fx.to.name,fx.amount]),[[53,w.people[0].name,ECONOMY.relief]])
}
console.log('通过 · 双方现金守恒、购买收支、私人借转还、银行贷款及还贷、旧债叠加、非法交易拒绝与到期追缴')
