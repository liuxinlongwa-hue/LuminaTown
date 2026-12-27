// 只认完整陈述。疑问、否定、假设、转述和混合指令都只传达原话，避免误执行数值变更。
function amount(s){
 if(/^[1-9]\d{0,7}$/.test(s))return Number(s)
 if(/[百千][一二三四五六七八九两]$|千[一二三四五六七八九两]十/.test(s))return 0
 const m=/^([一二三四五六七八九]千)?([一二三四五六七八九]百)?([一二三四五六七八九]?十)?([一二三四五六七八九])?$/.exec(s.replaceAll('两','二').replace(/(?<=[千百])[零〇](?=[一二三四五六七八九])/g,''))
 if(!m)return 0
 return m.slice(1).reduce((n,d)=>10*n+(d?Math.max(1,'零一二三四五六七八九'.indexOf(d[0])):0),0)
}
const isAmbiguous=s=>/[?？吗呢吧]|^(?:没有|不是|如果|假如|要是|假设|据说|听说|别|不要|可能|也许|大概|难道)|(?:没有|没|并未|不会|不能|不是)(?:获得|得到|收到|获赠|多|捡到|给|赐|送|死|活)/.test(s)
export function decree(text){
 const s=String(text||'').normalize('NFKC').replace(/[。!.！]+$/,'').trim()
 if(!s||isAmbiguous(s))return {}
 const out={}
 const NUM='([1-9]\\d{0,7}|[一二三四五六七八九两十百千万零〇]+)'
 // 1) 扣钱 / 少了 / 丢了 / 扣除 / 破产清零
 const lose=new RegExp('(?:少了|减少|丢了?|没了|扣(?:了|除)?|损失|被偷了?|罚了?)\\s*'+NUM+'\\s*(?:元|块钱?|块|元人民币)?').exec(s)
 if(lose&&amount(lose[1])>0)out.cash=-amount(lose[1])
 else if(/破产|身无分文|钱全没了|存款清零|口袋空了|一分钱都没/.test(s))out.bankrupt=true
 // 2) 加钱 / 获赠 / 多了 / 捡到
 if(out.cash==null&&!out.bankrupt){
  const gain=new RegExp('(?:获得|得到|收到|获赠|赐给|送给|奖励|赠予|给你|多了|多出|多出来|出现|塞进|塞了|捡到|捡了|发财|中奖|增加)\\s*了?\\s*'+NUM+'\\s*(?:元|块钱?|块|元人民币)?').exec(s)
  if(gain&&amount(gain[1])>0)out.cash=amount(gain[1])
 }
 const debt=/(?:负债|欠债|背上债务|贷款)\s*了?\s*([1-9]\d{0,7}|[一二三四五六七八九两十百千万零〇]+)\s*(?:元|块钱?|块)?/.exec(s)
 if(debt&&amount(debt[1])>0)out.loan=amount(debt[1])
 // 3) 寿命倒计时
 const deadline=/(?:(?:生命|寿命|生命时间)(?:只剩下?|还剩下?|仅剩|剩余|还有)|(?:只能|还能|只可)再?活)\s*(\S+?)\s*(?:个)?(分钟|小时|天)/.exec(s)
 if(deadline&&amount(deadline[1])>0)out.minutes=amount(deadline[1])*({分钟:1,小时:60,天:1440}[deadline[2]])
 // 4) 晕厥 / 生病 / 康复
 if(/晕厥|晕倒|昏倒|倒地/.test(s))out.faint=true
 else if(/康复|痊愈|满血|病好了|恢复健康/.test(s))out.heal=true
 else if(/生病|发烧|重病|受伤|骨折|生了病/.test(s))out.ill='突发不适'
 // 5) 饱腹 / 体力 / 情绪 / 道德 / 入狱与释放
 if(/很饿|饿了|肚子饿|饥饿/.test(s))out.food=12
 else if(/吃饱|饱了|不饿/.test(s))out.food=96
 if(/很累|累了|精疲力竭|没力气|困倦/.test(s))out.energy=10
 else if(/精力充沛|精神百倍|不累/.test(s))out.energy=96
 if(/开心|高兴|快乐|幸福|振奋/.test(s))out.moodDelta=30
 else if(/难过|伤心|沮丧|绝望|崩溃|痛苦/.test(s))out.moodDelta=-35
 if(/坐牢|入狱|抓进监狱|判刑/.test(s))out.jailHours=24
 else if(/释放|出狱|无罪/.test(s))out.release=true
 if(/变坏|黑化|堕落/.test(s))out.moral=15
 else if(/变好|善良|改过自新/.test(s))out.moral=90
 return out
}

function classify(str){
 const s=String(str||'').normalize('NFKC').trim()
 if(/[?？吗呢]/.test(s))return 'question'
 if(/快(?:要)?死了|要死了|活不长|大限|时日无多|马上(?:就)?(?:要)?死|死定了|活不过|寿命将尽|命不久/.test(s))return 'death_warn'
 if(/生病|发烧|大病|倒下|受伤|骨折|生了病|心脏|胃病/.test(s))return 'illness'
 if(/钱|块|元|发财|暴富|中奖|彩票|金币|财|穷|破产|丢了|被偷|钱包|口袋/.test(s))return 'money_talk'
 if(/喜欢你|爱你|遇到|缘分|结婚|伴侣|分手|背叛|心上人|表白/.test(s))return 'love'
 if(/雨|雪|风暴|暴雨|天气|冷|热|台风|晴天|地震|火灾|着火|灾/.test(s))return 'weather_danger'
 if(/别怕|放心|平安|加油|会好|祝福|好运|保护你|我在|照顾你/.test(s))return 'comfort'
 if(/我是神|上帝|造物主|天道|命运|神明|天意|看着你/.test(s))return 'identity'
 return 'generic'
}

function familyName(p,people){
 if(!people)return ''
 const partner=p.partner!=null?people[p.partner]:null
 if(partner&&!partner.dead)return partner.name
 const child=people.find(x=>!x.dead&&x.parents?.includes(p.id))
 if(child)return child.name
 const parent=p.parents?.map(i=>people[i]).find(x=>x&&!x.dead)
 return parent?.name||''
}

function pickTone(p){
 if(['胆小','内向','孤僻'].includes(p.trait))return 'wary'
 if(['好奇','敏锐','勤奋'].includes(p.trait))return 'curious'
 if(['乐观','浪漫','随和','热心'].includes(p.trait))return 'warm'
 if(p.trait==='急躁')return 'blunt'
 if(p.trait==='贪心')return 'greedy'
 return 'calm'
}

// 返回 [moodDelta, action, text, followUp]
// followUp 可选：{delay, action, text, moodDelta, go, thought}，用于在几分钟后产生更真实的第二段反应。
export function response(p,kind,str,cash,minutes,people,effects={}){
 const tone=pickTone(p),kid=p.age<12,elder=p.age>=65
 const dear=familyName(p,people)
 const dream=kind==='托梦',wake=kind==='梦醒'
 if(cash&&cash<0||effects.bankrupt){
  const lost=effects.bankrupt?'全部存款':Math.abs(cash)+' 元'
  const stage1=tone==='greedy'?`天呐！！我口袋怎么空了——竟然凭空少了 ${lost}？！`
   :tone==='wary'?`坏了……我摸了摸兜里，真的少了 ${lost}！刚刚到底发生了什么？！`
   :`啊？！我赶紧翻了翻口袋和账户，居然真的少了 ${lost}……这怎么可能！`
  const stage2=dear?`真的少了 ${lost}，我手都在抖……得赶紧回去跟${dear}商量怎么办。`
   :`反复核对了好几遍，确实少了 ${lost}，这下日子要紧巴了……`
  return [-24,'惊慌地翻找口袋',stage1,{delay:2,action:'反复清点剩余积蓄',text:stage2,moodDelta:-6}]
 }
 if(cash&&cash>0){
  const stage1=tone==='wary'?'口袋怎么突然沉甸甸的……谁往里塞了东西？'
   :tone==='greedy'?'咦？这分量不对——里面是钱？！'
   :kid?'哇，口袋里怎么突然鼓起来了？'
   :'诶，口袋里怎么多了这么多钱……刚才没摸到啊。'
  const stage2=tone==='wary'?`真的是 ${cash} 元……先揣紧别让人瞧见，可这钱来得太蹊跷了。`
   :tone==='greedy'?`实打实 ${cash} 元！管它谁给的，先数清楚收进贴身口袋。`
   :tone==='curious'?`整整 ${cash} 元，票子还挺新。刚才周围明明没人碰我，得留个心眼。`
   :dear?`真的是 ${cash} 元！回头得跟${dear}说说，这下「${p.goal}」也有指望了。`
   :`真的有 ${cash} 元……这下离「${p.goal}」又近了一步。`
  return [10,'摸了摸口袋',stage1,{delay:2,action:'清点刚收到的钱',text:stage2,moodDelta:5}]
 }
 if(minutes){
  const unit=minutes>=1440?Math.round(minutes/1440)+'天':minutes>=60?Math.round(minutes/60)+'小时':minutes+'分钟'
  const stage1=tone==='wary'?`……只剩 ${unit} 了？我的手一下就凉了，这是谁在跟我开玩笑……`
   :tone==='blunt'?`什么鬼，剩 ${unit}？！别装神弄鬼了，我胸口怎么真的有点闷……`
   :elder?`只剩 ${unit} 了啊……活到这把年纪，听到这声还是发愣。`
   :`……${unit}？我听错了吗，耳朵怎么一阵发嗡。`
  const stage2=dear?`要是真的只剩 ${unit}……我还想再好好看看${dear}，趁现在得回家一趟。`
   :tone==='curious'?`万一不是幻觉呢。我得把最想做的「${p.goal}」记下来，不能干坐着。`
   :`心还在狂跳。就算只有 ${unit}，我也不想一个人愣在这里。`
  const go=minutes<=1440?(p.home??1):undefined
  return [tone==='wary'?-28:-20,'僵在原地',stage1,{delay:2,action:'回过神来确认时间',text:stage2,moodDelta:-6,go}]
 }
 const topic=classify(str)
 if(dream){
  const map={
   death_warn:'梦里好像有人说我快不行了，胸口压得喘不过气……',
   illness:'梦里身子沉得像灌了铅，希望不是真的要病了。',
   money_talk:'梦里摸到厚厚一沓钱，醒来怕是又要落空吧。',
   love:'梦里有人站在窗外叫我的名字，说不清是开心还是发慌。',
   weather_danger:'梦里天一下暗了下来，风刮得门窗砰砰响。',
   comfort:'梦里好像有谁拍了拍我的肩，暖烘烘的。',
   identity:'梦里有一道声音从很高很远的地方落下来，听不真切。',
   question:'梦里有人一直在问我什么，可我怎么也张不开嘴。',
   generic:'梦里的画面乱糟糟的，像隔着一层雾。'
  }
  return [topic==='comfort'?6:topic==='death_warn'||topic==='weather_danger'?-8:0,'在睡梦中皱眉',map[topic]]
 }
 if(wake){
  const map={
   death_warn:'刚才那个梦太吓人了，心脏还在砰砰跳，得坐一会儿缓缓。',
   illness:'刚醒来浑身发软，是不是昨晚没睡好……活动一下看看。',
   money_talk:'刚梦见手里全是钱，下意识摸了摸口袋，果然还是空的。',
   love:'醒来脑海里还留着梦里的影子，不知道今天会不会碰上什么人。',
   weather_danger:'刚梦见坏天气，推开窗看看外头还安稳着没有。',
   comfort:'刚睡了个踏实梦，心里好像轻松了点。',
   generic:'刚才那个梦醒得太快，只记得隐隐约约的情绪。'
  }
  return [topic==='comfort'?5:topic==='death_warn'?-6:1,'醒来揉了揉眼',map[topic]||map.generic]
 }
 // 神谕（非数值执行，按语义和性格给出真实反应与后续动作）
 if(topic==='death_warn'){
  const stage1=tone==='wary'?'谁在说话……？我、我快死了？可我刚才还好好的啊……'
   :tone==='blunt'?'少吓唬人！什么叫我快要死了……可我怎么突然觉得胸口发紧？'
   :kid?'啊？什么叫快要死了……我要找大人！'
   :elder?'哎，这声音听着真吓人……我这把老骨头，真要到日子了吗？'
   :'……等等，谁在说话？我刚刚还喘着气，怎么会突然说我快要死了？'
  const stage2=dear?`摸了下脉搏跳得飞快……要是真有万一，${dear}该怎么办？得去医院查查，或者先回家看看。`
   :tone==='curious'?'我摸了摸额头和脉搏，没有发烧，可这声警告太清晰了，去医院瞧瞧才安心。'
   :'越想心里越发毛，不能硬撑着，去镇医院让人看看身子稳妥点。'
  const target=p.home!=null&&(elder||kid)?p.home:1
  return [tone==='wary'?-22:-15,'捂住胸口发愣',stage1,{delay:3,action:'摸脉搏并四下张望',text:stage2,moodDelta:-5,go:p.inside===target?undefined:target}]
 }
 if(topic==='money_talk'){
  const stage1=tone==='greedy'?'哎？口袋怎么没动静？我赶紧翻翻裤兜和包里……'
   :tone==='wary'?'谁在提钱的事？我下意识按住了口袋，可里面还是刚才那些。'
   :'嗯？我摸了摸口袋，好像还是老样子啊……是不是听岔了？'
  const stage2=tone==='greedy'?'翻了半天啥也没有，空欢喜一场，真扫兴。'
   :'大概是幻听吧，手头还是得省着点花，靠自己攒钱踏实。'
  return [tone==='greedy'?3:-2,'下意识摸了摸口袋',stage1,{delay:2,action:'翻找口袋确认',text:stage2,moodDelta:tone==='greedy'?-5:0}]
 }
 if(topic==='illness'){
  return [-10,'摸了摸额头','刚那句话听得我一阵发冷，赶紧摸摸额头，好像还好……不行的话得去医院看看。',{delay:3,action:'留意身体状况',text:'静下来感受了一会儿，有点担心身体出毛病，回头得少吹风。',moodDelta:-2,go:p.health<75?1:undefined}]
 }
 if(topic==='love'){
  return [6,'微微一怔','突然冒出这么一句话，脸都有点热了……最近难道真有什么事要发生？']
 }
 if(topic==='weather_danger'){
  return [-7,'抬头看天','耳边突然响起这话，我赶紧抬头看了看天色和四周，心里隐隐有点悬着。']
 }
 if(topic==='comfort'){
  return [10,'松了口气','不知道为什么，耳朵里像是被谁轻轻安抚了一下，压在心里的石头好像轻了些。']
 }
 if(topic==='identity'){
  return [tone==='wary'?-8:4,'四下张望','是谁在暗处盯着我说话？抬头看了一圈，街上却什么异常都没有。']
 }
 if(topic==='question'){
  return [1,'停下脚步琢磨','好像有人在问我什么，可张了张嘴，又不知道该对着哪里回答。']
 }
 // 彻底兜底：不原样复读用户输入，像真人在疑惑幻听
 const fallback=tone==='wary'?'刚才耳边好像有人低声说了句什么，回头一看却没人，后背一阵发凉。'
  :tone==='curious'?'奇了怪了，刚才明明听见一句清晰的声音，是从风里传来的吗？'
  :tone==='warm'?'刚才仿佛有谁在心头念叨了一句，虽然没全听明白，倒也没觉得可怕。'
  :'刚才好像有人在我耳边嘟囔了一句，摇摇头，可能是太累了听岔了吧。'
 return [tone==='wary'?-4:tone==='curious'?3:1,tone==='wary'?'警惕地环顾四周':'停下来愣神',fallback]
}
