import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'

// 用存档路径区分本机的不同小镇，临时测试世界不会覆盖正式密钥。
export function keychain(file,provider='DeepSeek'){
 const service='ShiguangTown.'+provider
 const account=createHash('sha256').update(resolve(file)).digest('hex')
 const call=(args,input)=>spawnSync('/usr/bin/security',args,{
  input,encoding:'utf8',timeout:12000,stdio:['pipe','pipe','ignore'],env:{HOME:process.env.HOME}
 })
 function read(){
  const r=call(['find-generic-password','-s',service,'-a',account,'-w'])
  if(r.status===44)return ''
  if(r.status!==0)throw Error('钥匙串不可用')
  return r.stdout.trim()
 }
 function write(token){
  // security 交互模式从标准输入读命令，不让密钥进入进程参数或命令历史。
  if(!(provider==='Volcengine'?/^[A-Za-z0-9_-]{16,200}$/:/^sk-[A-Za-z0-9_-]{12,200}$/).test(token))throw Error('密钥格式错误')
  const result=call(['-i'],'add-generic-password -U -s '+service+' -a '+account+' -w '+token+'\n')
  if(result.status!==0||read()!==token)throw Error('保存失败')
 }
 function clear(){
  const r=call(['delete-generic-password','-s',service,'-a',account])
  if(r.status!==0&&r.status!==44)throw Error('删除失败')
 }
 return {read,write,clear}
}
