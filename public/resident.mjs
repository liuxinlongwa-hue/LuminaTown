export const fabrics=['#bf5146','#417498','#e5ab48','#774d71','#398075','#d77d48','#594e85','#bbb296','#337990','#9a453b','#536e39','#e9d4ae','#cb7683','#457658','#49638a','#355060']
const hair=['#272129','#603c2a','#332623','#482f27','#201d1c','#773e2a']
const skin=['#efbb91','#e6a678','#f5cfae','#bc7954','#d59873','#f3c39d']
const widths=[1,.88,1.08,1.18,.95,1.26]

// 2D 头像和 3D 角色共用这一份外观/年龄取值，避免脸型、发色和身高各算一套。
export function swatch(value,fallback){return /^#[0-9a-f]{6}$/i.test(value??'')?value:fallback}

export function ageFrame(age=30){
 const a=Number.isFinite(Number(age))?Math.max(0,Math.min(100,Number(age))):30
 const child=Math.max(0,Math.min(1,(18-a)/18)),elder=Math.max(0,Math.min(1,(a-58)/35))
 const size=a<2?0.44:a<6?0.56:a<13?(0.66+(a-6)*0.025):(1-child*.36-elder*.08)
 return {age:a,child,elder,size}
}

export function lookFrame(p){
 const look=p?.look??{}, {age,child,elder,size}=ageFrame(p?.age??30)
 const style=Math.max(0,Math.min(23,Math.trunc(Number(look.style)||0)))
 const shape=Math.max(0,Math.min(5,Math.trunc(Number(look.shape)||0)))
 const accessory=Math.max(0,Math.min(9,Math.trunc(Number(look.accessory)||0)))
 const hairTone=age>=76?'#dddcd5':age>=63?'#96918e':swatch(look.hair,'#382921')
 return {age,child,elder,size,style,shape,accessory,crown:Math.floor(style/6),fringe:style%6,width:widths[shape]??1,
  hair:hairTone,skin:swatch(look.skin,'#d59a74'),top:swatch(look.top,'#4c7780'),pants:swatch(look.pants,'#434a59'),shoes:swatch(look.shoes,'#392f30')}
}

export function appearance(p,people){
 if(p.look){
  if(!Array.isArray(p.wardrobe)||!p.wardrobe.length)p.wardrobe=[...new Set([p.look.top,p.look.spare].filter(Boolean))]
  return
 }
 let n=(p.id+1)*104729+p.born
 const roll=k=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return (n>>>8)%k}
 const parent=()=>people[p.parents[roll(2)]]?.look
 p.look={style:roll(24),shape:parent()?.shape??roll(6),accessory:roll(10),
  hair:parent()?.hair??hair[roll(6)],skin:parent()?.skin??skin[roll(6)],
  top:fabrics[roll(16)],pants:['#27374b','#674d44','#435974','#474842','#845d55','#324348'][roll(6)],
  shoes:['#efe7d3','#623c32','#262832','#854e32'][roll(4)],spare:fabrics[roll(16)]}
 p.interests.钓鱼??=roll(10)
 p.wardrobe=[...new Set([p.look.top,p.look.spare].filter(Boolean))]
}
export function outfit(p,t,weather){
 const l=p.look,m=t%1440
 if(!l)return p
 const day=Math.floor(t/1440),wb=Array.isArray(p.wardrobe)&&p.wardrobe.length?p.wardrobe:null
 let top=wb?wb[((day+Math.floor(p.wardrobeShift||0))%wb.length+wb.length)%wb.length]:(day%2?l.spare:l.top),wear='便装'
 if(p.prison&&p.prison.until>t&&!p.prison.escaped&&!p.prison.escort){return {...p,wear:'囚服',look:{...l,top:'#5f6e7c',pants:'#48535e'}}}
 if(/睡觉|午睡/.test(p.action)){top='#b0c8d6';wear='睡衣'}
 else if(p.at===10&&!p.path){top='#384048';wear='素服'}
 else if(p.activity?.type==='fish'){top='#79804e';wear='钓鱼马甲'}
 else if(/工作中|出警|上课/.test(p.action)){
  top=({医生:'#fff9ec',警察:'#244266',厨师:'#eee6ce',学生:'#38558f',教师:'#976052'})[p.job]||'#546e79';wear='制服'
 }else if(p.inside==null&&weather===4){top=l.spare;wear='冬装'}
 else if(p.inside==null&&[2,3,7,8].includes(weather)){wear=p.sheltered?'躲雨':'雨天'}
 else if(m<420||m>1190){top=l.spare;wear='外套'}
 return {...p,wear,look:{...l,top}}
}
