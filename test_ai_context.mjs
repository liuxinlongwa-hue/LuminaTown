import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {brain, cost, messages} from './brain.mjs'
import {create} from './sim.mjs'

const db = new DatabaseSync(':memory:')
db.exec('CREATE TABLE events(id INTEGER,a INTEGER,b INTEGER,kind TEXT,msg TEXT)')
const world = create()
let sent
const model = brain(db, world, () => true, 'local-test', async (_, options) => {
 sent = JSON.parse(options.body).messages
 return {ok:true, json:async()=>({
  usage:{prompt_tokens:100, prompt_cache_hit_tokens:20, completion_tokens:5},
  choices:[{message:{content:'{"thought":"今天感觉不错"}'}}]
 })}
})
const resident = world.people[0]
const other = world.people[1]
const old = Array.from({length:20}, (_, i) => ({
 role:i % 2 ? 'assistant' : 'user',
 content:'旧记录' + i + '内容'.repeat(500)
}))
db.prepare('INSERT INTO sessions VALUES(?,?)').run(resident.id, JSON.stringify(old))
db.prepare('INSERT INTO sessions VALUES(?,?)').run(other.id, JSON.stringify(old))
const previousBytes = Buffer.byteLength(JSON.stringify(messages(resident, world, old, '测试记忆')))
assert.equal(await model.ask(resident, '测试记忆'), true)
assert.deepEqual(sent.slice(2, -1), old.slice(-4))
assert.ok(Buffer.byteLength(JSON.stringify(sent)) < previousBytes - 20000)
const stored = JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(resident.id).data)
assert.deepEqual(stored.slice(0, -2), old)
assert.deepEqual(stored.slice(-2), [sent.at(-1), {role:'assistant',content:'{"thought":"今天感觉不错"}'}])
assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(other.id).data), old)
assert.equal(model.stats().calls, 1)
assert.equal(model.stats().fee, cost(20, 80, 5))
other.prompt = '超长身份信息'.repeat(6000)
assert.equal(await model.ask(other, '超限请求', undefined, undefined, true), true)
const otherStored = JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(other.id).data)
assert.deepEqual(otherStored.slice(0, -2), old)
assert.equal(JSON.parse(otherStored.at(-2).content).任务, '超限请求')
assert.ok(sent.some(message => message.content.startsWith('往事摘录')))
assert.ok(!otherStored.some(message => message.content.startsWith('往事摘录')))
const pending = []
const concurrent = brain(db, world, () => true, 'local-test', (_, options) =>
 new Promise(resolve => pending.push({resolve, task:JSON.parse(JSON.parse(options.body).messages.at(-1).content).任务})))
const first = concurrent.ask(resident, '并发第一条', undefined, undefined, true)
const second = concurrent.ask(resident, '并发第二条', undefined, undefined, true)
const result = text => ({ok:true, json:async()=>({
 usage:{prompt_tokens:10, completion_tokens:1},
 choices:[{message:{content:JSON.stringify({thought:text})}}]
})})
pending[1].resolve(result('第二条回应'))
assert.equal(await second, true)
pending[0].resolve(result('第一条回应'))
assert.equal(await first, true)
const completed = JSON.parse(db.prepare('SELECT data FROM sessions WHERE id=?').get(resident.id).data).slice(-4)
assert.equal(JSON.parse(completed[0].content).任务, '并发第二条')
assert.equal(JSON.parse(completed[1].content).thought, '第二条回应')
assert.equal(JSON.parse(completed[2].content).任务, '并发第一条')
assert.equal(JSON.parse(completed[3].content).thought, '第一条回应')
db.close()
console.log('通过 · 历史压缩、旧档保留、摘要隔离、并发乱序追加与独立计费')
