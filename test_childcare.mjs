import assert from 'node:assert/strict'
import {create,engine} from './sim.mjs'

let seed=20261226
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function setup(){
 const w=create(),events=[],g=engine(w,e=>events.push(e))
 for(const p of w.people){p.due=99999;p.food=90}
 const kid=w.people.find(p=>p.age<14), parent=w.people.find(p=>p.age>=18&&p.id!==kid.id)
 Object.assign(kid,{age:4,food:40,energy:80,health:100,inside:12,at:12,home:12,x:0,y:0,path:null,bag:{},parents:[parent.id],starved:0})
 Object.assign(parent,{age:35,inside:12,at:12,home:12,x:0,y:0,path:null,bag:{面包:1},action:'在家休息',duty:null,emergency:false})
 w.t=14
 return {w,g,kid,parent,events}
}
{
 const {w,g,kid,parent,events}=setup()
 g.step()
 assert.equal(kid.food,100)
 assert.equal(parent.bag.面包,0)
 assert.equal(events.filter(e=>e.kind==='家庭'&&e.msg.includes('用面包照顾')).length,1)
 w.t=29;g.step()
 assert.equal(parent.bag.面包,0)
}
{
 const {g,kid,parent}=setup()
 parent.inside=13
 g.step()
 assert.equal(kid.food,39)
 assert.equal(parent.bag.面包,1)
}
{
 const {g,kid,parent}=setup()
 parent.bag={}
 g.step()
 assert.equal(kid.food,39)
}
{
 const {g,kid,parent}=setup()
 parent.bag={};kid.bag={水果:1}
 g.step()
 assert.equal(kid.food,100)
 assert.equal(kid.bag.水果,0)
}
{
 const {w,g,kid,parent}=setup()
 parent.inside=null;parent.at=11;parent.x=100;parent.y=100
 kid.inside=null;kid.at=11;kid.x=110;kid.y=100
 g.step()
 assert.equal(kid.food,100)
 assert.equal(parent.bag.面包,0)
}
{
 const {g,kid,parent}=setup()
 parent.action='睡觉'
 g.step()
 assert.equal(kid.food,39)
 assert.equal(parent.bag.面包,1)
}
{
 const {w,g,kid,parent:other}=setup()
 other.bag={}
 const parent=w.people.find(p=>p.id>kid.id&&p.age>=18)
 Object.assign(parent,{inside:12,at:12,home:12,path:null,bag:{面包:2,婴儿用品:1},
  action:'在家休息',duty:null,emergency:false,due:0,food:90,energy:90,health:100})
 kid.parents=[parent.id]
 g.step()
 assert.equal(kid.food,100)
 assert.equal(parent.bag.面包,1,'同一分钟不重复喂食')
 assert.equal(parent.bag.婴儿用品,1)
}
{
 const {w,g,kid,parent}=setup()
 kid.inside=13;kid.food=60
 Object.assign(parent,{bag:{面包:1,婴儿用品:1},due:0,bed:1300,wake:300,food:90,energy:90,health:100})
 w.t=600;g.step()
 assert.equal(kid.food,60)
 assert.equal(parent.bag.面包,1)
 assert.equal(parent.bag.婴儿用品,1)
}
console.log('通过 · 同地监护人用持有食物照料，远程、无粮和睡眠时不喂养')
