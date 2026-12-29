import {ECONOMY,monthlyIncomeTax,monthlySalesTax,medicalPrice} from './public/economy.mjs'
import {budgetEntry} from './observation.mjs'

export const economyMonth=t=>Math.floor(t/(30*1440))
const cents=n=>Math.round(n*100)/100

export function payWage(w,p,employer,gross,finance,label='日薪'){
 const source=w.shops[employer],treasury=w.shops[53]
 const paid=cents(Math.min(Math.max(0,gross),typeof employer==='string'?Infinity:source?.cash??0))
 if(!paid)return {gross:0,tax:0,net:0}
 const month=economyMonth(w.t)
 if(p.payroll?.month!==month)p.payroll={month,gross:0,tax:0}
 const ledger=p.payroll
 ledger.gross=cents(ledger.gross+paid)
 const tax=treasury?Math.min(paid,Math.max(0,cents(monthlyIncomeTax(ledger.gross)-ledger.tax))):0
 ledger.tax=cents(ledger.tax+tax)
 const net=cents(paid-tax)
 if(source)source.cash=cents(source.cash-paid)
 p.cash=cents((p.cash||0)+net)
 if(tax)treasury.cash=cents(treasury.cash+tax)
 const employee={name:p.name,placeId:p.site??p.inside??p.home??p.at}
 finance?.(employer,employee,paid,label)
 if(tax)finance?.(employee,53,tax,'工资代扣个税')
 budgetEntry(p,w.t,'income',paid)
 if(tax)budgetEntry(p,w.t,'incomeTax',tax)
 Object.assign(ledger,{lastGross:paid,lastTax:tax,lastNet:net,t:w.t})
 if(tax){
  w.tax??={collected:0,records:[]}
  w.tax.collected=cents((w.tax.collected||0)+tax)
 }
 return {gross:paid,tax,net}
}

export function noteSale(w,site,amount){
 const shop=w.shops[site]
 if(!shop||site===53||!Number.isFinite(amount)||amount<=0)return
 const month=economyMonth(w.t)
 shop.salesTax??={month,turnover:0,arrears:0}
 rollSalesMonth(shop.salesTax,month)
 shop.salesTax.turnover=cents(shop.salesTax.turnover+amount)
}

function rollSalesMonth(ledger,month){
 if(ledger.month===month)return
 ledger.arrears=cents(ledger.arrears+monthlySalesTax(ledger.turnover))
 ledger.month=month
 ledger.turnover=0
}

export function settleSalesTax(w,finance){
 let total=0
 for(const [id,shop] of w.shops.entries()){
  const ledger=shop?.salesTax
  if(!ledger||id===53)continue
  rollSalesMonth(ledger,economyMonth(w.t))
  const paid=cents(Math.min(ledger.arrears,Math.max(0,shop.cash||0)))
  if(!paid)continue
  shop.cash=cents(shop.cash-paid)
  ledger.arrears=cents(ledger.arrears-paid)
  total=cents(total+paid)
  finance?.(id,53,paid,'经营增值税')
 }
 w.shops[53].cash=cents(w.shops[53].cash+total)
 w.tax??={collected:0,records:[]}
 w.tax.collected=cents((w.tax.collected||0)+total)
 return total
}

export function billMedical(w,p,finance,{emergency=false,location=1}={}){
 const {exam,treatment}=medicalPrice(p.ill,{emergency})
 const fee=exam+treatment
 const month=economyMonth(w.t)
 if(p.medical?.month!==month)p.medical={month,covered:0}
 const insured=p.age>=18&&!p.prison&&w.insurancePool>0
 const covered=insured?Math.min(w.insurancePool,Math.floor(fee*ECONOMY.clinicReimbursement),Math.max(0,ECONOMY.medicalCap-p.medical.covered)):0
 const paid=Math.min(Math.max(0,p.cash||0),fee-covered)
 const unpaid=fee-covered-paid
 w.insurancePool=(w.insurancePool||0)-covered
 p.medical.covered+=covered
 p.cash=cents((p.cash||0)-paid)
 w.shops[1].cash=cents(w.shops[1].cash+paid+covered)
 if(covered)finance?.('镇医保基金',1,covered,'医保统筹报销')
 if(paid)finance?.({name:p.name,placeId:location},1,paid,emergency?'急救自付':'门诊自付')
 if(paid)budgetEntry(p,w.t,'medical',paid)
 return {exam,treatment,fee,covered,paid,unpaid}
}

export function seedEconomy(w){
 for(const [id,shop] of w.shops.entries())shop.cash=id===53?ECONOMY.treasury:id===8?ECONOMY.bank:
  [1,2,9,50,51,52,54].includes(id)?ECONOMY.publicReserve:ECONOMY.businessReserve
 for(const p of w.people)p.cash=p.age<18?0:ECONOMY.freshAdultCash+(p.id%8)*450
 w.insurancePool=ECONOMY.insurance
}
