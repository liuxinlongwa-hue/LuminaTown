import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'
import {ECONOMY,VEHICLE_OFFERS,salaryFor,monthlyIncomeTax,monthlySalesTax} from './public/economy.mjs'
import {payWage,noteSale,settleSalesTax,billMedical,seedEconomy} from './economy.mjs'
import {buildings} from './public/world.mjs'
import {canOpenRoom,roomOccupants,roomScene} from './public/rooms.mjs'

const w=create()
seedEconomy(w)
const p=w.people.find(p=>p.age>=21&&p.age<60&&p.home!=null)
const costs=[salaryFor({job:'超市员工'}).month,salaryFor({job:'厨师'}).month,salaryFor({job:'医生'}).month]
assert.deepEqual(costs,[3200,5200,8500])
assert.ok(salaryFor({job:'医生',career:{grade:2}}).month>costs[2])
assert.deepEqual([5000,8000,8500,17000].map(monthlyIncomeTax),[0,90,140,990])
assert.equal(monthlySalesTax(100000),0)
assert.equal(monthlySalesTax(101000),1000)

const employer=w.shops[0],treasury=w.shops[53],funds=()=>p.cash+employer.cash+treasury.cash
const total=funds()
p.payroll={month:0,gross:7800,tax:84}
assert.deepEqual(payWage(w,p,0,300),{gross:300,tax:16,net:284})
assert.equal(funds(),total)
noteSale(w,0,101000)
assert.equal(settleSalesTax(w),0)
w.t=30*1440
assert.equal(settleSalesTax(w),1000)
assert.equal(settleSalesTax(w),0)
assert.equal(funds(),total)
noteSale(w,0,101000)
w.t+=30*1440
employer.cash=250
assert.equal(settleSalesTax(w),250)
assert.equal(employer.salesTax.arrears,750)
employer.cash=800
assert.equal(settleSalesTax(w),750)
assert.equal(employer.cash,50)

p.ill='普通感冒'
const hospital=w.shops[1],healthTotal=()=>hospital.cash+p.cash+w.insurancePool
const medicalBalance=healthTotal(),medicalEntries=[]
const bill=billMedical(w,p,(...args)=>medicalEntries.push(args))
assert.deepEqual([bill.fee,bill.paid,bill.covered,bill.unpaid],[53,27,26,0])
assert.deepEqual(medicalEntries.map(x=>x[2]),[26,27])
assert.equal(healthTotal(),medicalBalance)
p.cash=0
p.medical.covered=ECONOMY.medicalCap
const lowFunds=billMedical(w,p)
assert.deepEqual([lowFunds.paid,lowFunds.covered,lowFunds.unpaid],[0,0,53])

delete p.parkingSpot
p.mobility='walk';p.ownedVehicle=null;p.vehicle=null;p.aim=null
p.cash=60000
const savedBalance=p.cash
const sim=engine(w,()=>{})
assert.equal(p.cash,savedBalance)
const car=VEHICLE_OFFERS[0]
assert.throws(()=>sim.control({op:'buyvehicle',id:p.id,v:'executive'}))
assert.equal(p.cash,savedBalance)
sim.control({op:'buyvehicle',id:p.id,v:car.id})
assert.equal(p.cash,savedBalance-car.price)
assert.equal(p.vehicle.purchasePrice,car.price)
assert.equal(p.parkingSpot.at,p.home)
assert.throws(()=>sim.control({op:'buyvehicle',id:p.id,v:car.id}))

const home=buildings[12], box=[], pen={box(...args){box.push(args)},ball(){}}
assert.ok(canOpenRoom(w,home))
assert.ok(!canOpenRoom(w,buildings[7]))
const people=['睡觉','看电视','刷手机','喝水','吃饭'].map((action,id)=>({id,action,inside:12}))
assert.deepEqual(roomOccupants({people:[...people,{dead:true,inside:12},{inside:3}]},12),people)
roomScene(pen,home,people)
const emptyLength=box.length
const seats=roomScene(pen,home,people,['bed','sofa','tv','table'])
assert.ok(box.length>emptyLength*2)
assert.deepEqual(seats.map(seat=>seat.pose),['sleep','tv','phone','drink','eat'])
assert.deepEqual(seats.slice(0,2).map(seat=>seat.furniture),['sleep','tv'])
assert.equal(new Set(seats.map(seat=>seat.x+','+seat.y)).size,people.length)
console.log('通过 · 岗位薪酬、实际代扣、经营税和欠税、就医自付/统筹、购车资金/车位、室内布局和活动')
