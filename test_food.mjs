import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'

function fixture(){
 let seed=20261226
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const w=create(),g=engine(w,()=>{}),p=w.people.find(x=>x.age>=18&&!x.instId)
 for(const q of w.people)Object.assign(q,{due:99999,food:100})
 for(const s of w.shops)if(s?.stock)for(const food of ['便当','面包','鸡蛋','蔬菜','水果'])s.stock[food]=0
 Object.assign(p,{inside:12,at:12,x:0,y:0,path:null,food:0,cash:100,energy:90,health:100,due:99999,bag:{},hold:0,age:30})
 for(const key of ['duty','prison','emergency','activity','plan','journey','forced','order','mourning'])delete p[key]
 w.t=14
 return {w,g,p}
}
{
 const {w,g,p}=fixture()
 const total=p.cash
 g.step()
 assert.equal(p.cash,total)
 assert.equal(p.food,0)
 assert.equal(p.path,null)
}
{
 const {w,g,p}=fixture()
 Object.assign(p,{inside:3,at:3})
 w.shops[3].stock.便当=1
 const before=w.shops[3].cash
 g.step()
 assert.equal(p.food,65)
 assert.equal(w.shops[3].stock.便当,0)
 assert.equal(p.cash,90)
 assert.equal(w.shops[3].cash,before+10)
}
{
 const {w,g,p}=fixture()
 w.shops[3].stock.便当=1
 const before=w.shops[3].cash
 g.step()
 assert.equal(p.food,0)
 assert.equal(p.cash,100)
 assert.equal(w.shops[3].cash,before)
 assert.equal(w.shops[3].stock.便当,1)
 assert.ok(p.path?.length)
 assert.equal(p.dest,3)
 Object.assign(p,{inside:3,at:3,path:null,due:99999})
 w.t=29
 g.step()
 assert.equal(p.food,65)
 assert.equal(p.cash,90)
 assert.equal(w.shops[3].stock.便当,0)
}
{
 const {w,g,p}=fixture()
 w.shops[3].stock.便当=1
 g.step()
 w.shops[3].stock.便当=0
 Object.assign(p,{inside:3,at:3,path:null,due:99999})
 w.t=29
 g.step()
 assert.equal(p.food,0)
 assert.equal(p.cash,100)
}
{
 const {w,g,p}=fixture()
 for(const q of w.people)Object.assign(q,{moral:100,badSeed:false})
 Object.assign(p,{job:'待业',site:11})
 w.shops[3].stock.便当=1
 for(let i=0;i<500&&p.food<40;i++)g.step()
 assert.equal(p.inside,3,'居民应实际到餐厅')
 assert.ok(p.food>=40,'居民到店后吃到实际食物')
 assert.equal(w.shops[3].stock.便当,0)
}
{
 const {w,g,p}=fixture()
 Object.assign(p,{age:2,inside:3,at:3,bag:{面包:1},due:0})
 w.shops[3].stock.便当=1
 g.step()
 assert.equal(p.food,0)
 assert.equal(p.bag.面包,1)
 assert.equal(w.shops[3].stock.便当,1)
}
console.log('通过 · 缺粮不凭空买饭、到店购食守恒、婴幼儿不自主进食')
