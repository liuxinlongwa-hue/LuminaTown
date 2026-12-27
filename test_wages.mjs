import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'

let seed=20261226
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const w=create(),events=[]
const game=engine(w,e=>events.push(e))
for(const p of w.people){p.dead=true;p.due=99999}
const [worked,absent,alreadyPaid,stillOnDuty,changedJob]=w.people
for(const p of [worked,absent,alreadyPaid,stillOnDuty,changedJob]){
 Object.assign(p,{dead:false,age:35,job:'医生',site:1,inside:1,at:1,health:100,food:100,
  energy:100,action:'休息',path:null,due:99999,cash:60,paid:-1})
 delete p.duty;delete p.publicDutyDay;delete p.prison;delete p.partner
}
w.agenda=[]
Object.assign(worked,{duty:'medical'})
Object.assign(alreadyPaid,{duty:'medical',paid:0})
Object.assign(stillOnDuty,{duty:'medical'})
Object.assign(changedJob,{duty:'medical'})
w.institutions=[]
for(const id of [1,2,9,50,51,52,54])w.shops[id].cash=80
w.shops[53].cash=200
w.tax={threshold:80,rate:.1,bizRate:.1,collected:0,records:[]}
w.t=1258
game.step()
delete worked.duty
delete changedJob.duty
changedJob.job='消防员'
game.step()
assert.equal(worked.cash,85)
assert.equal(worked.paid,0)
assert.equal(worked.budget.income,28)
assert.equal(absent.cash,60)
assert.equal(alreadyPaid.cash,60)
assert.equal(changedJob.cash,60)
assert.equal(stillOnDuty.cash,85)
assert.equal(stillOnDuty.paid,0)
assert.equal(w.shops[53].cash,150)
assert.equal(w.tax.collected,6)
w.t=1259
game.step()
assert.equal(worked.cash,85)
assert.equal(stillOnDuty.cash,85)
assert.equal(w.shops[53].cash,150)

const noMoney=create(),noMoneyGame=engine(noMoney,()=>{})
for(const p of noMoney.people){p.dead=true;p.due=99999}
const p=noMoney.people[0]
Object.assign(p,{dead:false,age:35,job:'消防员',site:9,inside:9,at:9,due:99999,
 cash:10,food:100,health:100,energy:100,duty:'fire',paid:-1})
delete p.prison
noMoney.institutions=[]
for(const id of [1,2,9,50,51,52,54])noMoney.shops[id].cash=80
noMoney.shops[53].cash=0
noMoney.t=1259
noMoneyGame.step()
assert.equal(p.cash,10)
assert.equal(p.paid,-1)
assert.equal(noMoney.shops[53].cash,0)
console.log('通过 · 在岗工资去重、已结束出勤记录、扣税记账与国库不足')
