const key=document.querySelector('#key'),button=document.querySelector('button'),notice=document.querySelector('#notice')
const summary=document.querySelector('#summary'),back=document.querySelector('#back')
let ticket='',status
function reset(){
 ticket='';notice.textContent=''
 button.textContent=status.active?'验证并保存新密钥':status.remembered&&!key.value.trim()?(status.saved?'继续游戏':'开始新世界'):'验证连接'
}
key.oninput=()=>{if(status)reset()}
try{
 status=await (await fetch('/setup/status')).json()
 if(status.offline)location.replace('/')
 else{
  back.hidden=!status.active
  summary.textContent=status.active?'验证通过后立即切换，失败时保留当前连接。':status.saved?'已有存档，连接后继续上次进度。':'第 1 天　08:30 · 100 位居民 · 30 栋住宅'
  document.querySelector('#budget').textContent='本机每日预算估算上限 ¥'+status.budget+'。'
  if(status.active){
   document.querySelector('h1').textContent='更换 DeepSeek 密钥'
   key.placeholder='请输入新密钥';key.required=true
  }else if(status.remembered)key.placeholder='已存入钥匙串，留空使用或输入新密钥'
  else if(status.env)key.placeholder='已配置环境变量，留空使用'
  button.disabled=false;reset()
  if(status.keyError)notice.textContent='未能读取登录钥匙串，请解锁后刷新。'
 }
}catch{notice.textContent='服务暂不可用，请刷新页面。'}
async function send(path,body){
 const r=await fetch('/setup/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok)throw Error()
 return r.json()
}
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 if(button.disabled)return
 button.disabled=true;key.disabled=true
 notice.textContent=ticket?'正在载入小镇…':'正在验证…'
 try{
  const value=key.value.trim()
  if(status.active&&!value){notice.textContent='请输入新密钥。';return}
  let reply=ticket?await send('start',{ticket}):await send('check',{key:value,replace:status.active})
  if(!value&&status.remembered&&reply.ticket)reply=await send('start',{ticket:reply.ticket})
  if(reply.error){reset();notice.textContent=reply.error;return}
  key.value=''
  if(reply.ok){location.replace('/');return}
  ticket=reply.ticket;status.remembered=reply.remembered
  key.placeholder='已验证，输入可更换密钥'
  notice.textContent=(reply.remembered?'已保存到本机钥匙串。':'模型可用。')+'请在 5 分钟内启动。'
  button.textContent=status.saved?'继续游戏':'开始新世界'
 }catch{reset();notice.textContent='连接异常，请刷新后重试。'}
 finally{key.disabled=false;button.disabled=false}
}
