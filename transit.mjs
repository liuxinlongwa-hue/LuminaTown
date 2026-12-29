import {ECONOMY} from './public/economy.mjs'
import {buildings as B,route,walkRoute,affordable,privateTrafficBan} from './public/world.mjs'
import {routePoint,routeDepartures,stationGate} from './world_engine.mjs'
import {assignParking,releaseParking as releaseParkingForDrive} from './parking_state.mjs'

// 拾光镇综合交通（打车/机场/高铁/地铁）与线上社交/网安监管闭环（纯逻辑，零依赖）
const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = n => Math.floor(Math.random() * n);

const NORMAL_POSTS = [
  '今天天气不错，打算去广场转转。',
  '刚在超市买了新鲜蔬菜，晚点做顿热乎饭。',
  '听说镇里又要招标新项目了，不知道谁能中标。',
  '晚上在家打两局游戏，希望别突然断网。',
  '公园湖边今天的鱼好像挺活跃的。',
  '周末不用上班，终于可以睡个懒觉了。',
  '路灯修好了，晚上回家安心多了。',
];
const RISKY_POSTS = [
  '有人要私下交易来路不明的违禁品吗？',
  '今晚趁没灯去街角抢劫那个刚发工资的。',
  '低价出一点来历不明的假货，别声张。',
];

export function ensureTransit(w) {
  w.transit ??= {
    flight: { code: 'SG101', status: '待起飞', nextAt: 600, progress: 0, passengers: [] },
    hsr: { code: 'G202', status: '区间运行', nextAt: 540, progress: 0, passengers: [] },
    metro: { line: '1号线', status: '运行中', nextAt: 525, station: '中央广场站', passengers: [] },
    taxis: { completed: 0, active: [] },
  };
  w.onlineChat ??= [];
  w.cyber ??= { scanned: 0, alerts: [], resolved: 0 };
  return w;
}

export function transitSystem(w, log, onCrimeAlert, advanceVehicle, financeFx) {
  ensureTransit(w);
  const P = w.people;

  function taxiFare(p,b){
    return ECONOMY.taxiStart+Math.min(24,Math.ceil(Math.hypot((b?.x||p.x)-(p.x||0),(b?.y||p.y)-(p.y||0))/420)*ECONOMY.taxiStep)
  }
  function requestTaxi(p, destName = '目的地', b = null) {
    if (!p || p.dead) return false;
    if(!b)b=B[p?.dest]
    const fare=taxiFare(p,b)
    if (p.cash < fare) return false;
    const busy=(w.people||[]).filter(q=>q.journey?.phase==='taxiWait'||q.journey?.phase==='drive'&&q.journey.taxi).length
    if(busy>=2)return false;
    p.cash -= fare;
    w.shops[53].cash=(w.shops[53].cash||0)+fare;
    financeFx?.(p,53,fare,'出租车车费');
    const wait=6+((p.id||0)%4);
    w.transit.taxis.active.push({ id:p.id, name:p.name, dest:destName, fare, until:w.t+wait, since:w.t });
    w.tokenSaved = (w.tokenSaved || 0) + 1;
    log('交通', `${p.name} 呼叫了出租车前往${destName}（约 ${wait} 分钟后到，车费 ¥${fare}）。`, p);
    p.taxiBooking={fare,wait,until:w.t+wait,destName};
    return true;
  }

  // 每段行程仅存线路 ID 和站序，重启后继续跟随同一班车。
  function prepare(p,mode='auto'){
    const b=B[p.dest],auto=mode==='auto'
    if(!b)return false
    if(mode==='walk'||p.duty||p.escortRole||p.emergency||p.prison?.until>w.t)return auto||mode==='walk'
    const direct=Math.hypot(b.x-p.x,b.y-p.y)
    const owned=p.mobility==='car'&&p.parkedAt===p.at&&p.parkingSpot
    const startOwnDrive=()=>{
      const path=route(p,b,true,null,privateTrafficBan)
      if(!path.length)return false
      releaseParkingForDrive(p)
      p.path=path.slice(0,-1);p.journey={phase:'drive',yaw:0,personal:true};p.action='驾车去'+b.name
      return true
    }
    const day=Math.floor(w.t/1440),badWeather=[2,3,4,5,7,8].includes(w.weather)
    if(mode==='drive')return p.age>=18&&owned&&startOwnDrive()
    if(auto&&owned&&p.age>=18&&p.health>=45){
      const preferCar=direct>=520||direct>=240&&(badWeather||p.age>=68||p.energy<45||p.food<35)
      if(preferCar&&(direct>900||(p.id+day)%5!==0)&&p.cash>=2&&startOwnDrive())return true
    }
    const urgent=p.ill||p.health<65||p.age>=70||p.age<12
    const taxiWorthy=urgent&&direct>=180||direct>=520&&(badWeather||p.age>=68||p.energy<35)||direct>=650&&(p.cash||0)>=40&&(p.id+day)%4===0
    if((mode==='taxi'||auto)&&taxiWorthy&&p.age>=12&&p.cash>=taxiFare(p,b)&&requestTaxi(p,b.name,b)){
      p.path=[];p.journey={phase:'taxiWait',yaw:0,since:w.t,until:p.taxiBooking.until};p.action='等候出租车 · 去'+b.name
      return true
    }
    if(mode==='taxi')return false
    if(p.age<12||auto&&(direct<900||p.commandTrip||p.plan?.run))return auto
    const speed=(p.velocity||p.pace||10)*(p.ridingBike?2:1)
    const length=(start,path)=>{
      let x=start.x,y=start.y,total=0
      for(const [u,v] of path){total+=Math.hypot(u-x,v-y);x=u;y=v}
      return total
    }
    let best=auto?direct*1.25/speed:Infinity,trip
    for(const r of w.routes){
      if(r.closed||!auto&&mode!==r.kind)continue
      const fare={air:ECONOMY.air,hsr:ECONOMY.hsr,metro:ECONOMY.metro}[r.kind]
      if(!fare||p.cash<fare||auto&&!affordable(p,fare+(p.plan?.cost||0)))continue
      const loop=Boolean(r.loop),n=r.stops.length
      const lowerBound=r.stops.map(st=>Math.hypot(p.x-(st.gateX??st.x),p.y-(st.gateY??st.y))/speed)
      const gates=new Map(),departures=r.kind==='hsr'?routeDepartures(r,w.t,450):null
      const gate=i=>{
        if(!gates.has(i))gates.set(i,stationGate(r.stops[i]))
        return gates.get(i)
      }
      for(const [a,st] of r.stops.entries())for(const [z,end] of r.stops.entries()){
        const hops=loop?(z-a+n)%n:Math.abs(z-a)
        if(!hops||st.closed||end.closed)continue
        const finalWalk=Math.hypot(b.x-(end.gateX??end.x),b.y-(end.gateY??end.y))/speed
        const train=loop?hops*(Math.ceil(1/r.speed)+7):hops*(Math.ceil(1/r.speed)+8)-8
        let minutes=lowerBound[a]+finalWalk+hops*(1/r.speed+8)+Math.max(8,(r.stops.length-1)*18)+fare*.15
        if((departures?lowerBound[a]+finalWalk+train+fare*.15:minutes)>=best)continue
        const entry=gate(a)
        if(!entry.road)continue
        const path=walkRoute(p,entry)
        if(!path.length)continue
        if(departures){
          const exit=gate(z),onward=walkRoute({...p,x:exit.x,y:exit.y},b)
          if(!exit.road||!onward.length)continue
          const access=length(p,path)/speed,onwardTime=length(exit,onward)/speed
          const departure=departures.find(d=>d.stop===a&&(loop?d.dir===(r.dir<0?-1:1):d.dir===Math.sign(z-a))&&d.t>w.t+Math.ceil(access))
          if(!departure)continue
          minutes=departure.t-w.t+onwardTime+train+fare*.15
        }
        if(minutes<best){best=minutes;trip={r,a,z,fare,st,path}}
      }
    }
    if(trip){
      const {r,a,z,fare,st,path}=trip
      p.path=path;p.journey={phase:'access',route:r.id,a,z,fare}
      p.action='前往'+st.name
      return true
    }
    return mode==='auto'
  }

  function finish(p){
    delete p.journey
    p.path=walkRoute(p,B[p.dest])
    if(!p.path.length){p.path=null;p.action='道路不通';p.due=w.t+10;delete p.plan}
    else p.action='步行至'+B[p.dest].name
  }
  function advance(p){
    const j=p.journey
    if(!j)return false
    if(j.phase==='taxiWait'){
      if(w.t<j.until)return true
      const path=route(p,B[p.dest],true,null,privateTrafficBan).slice(0,-1)
      if(!path.length){delete p.taxiBooking;finish(p);return true}
      p.path=path;p.journey={phase:'drive',yaw:0,taxi:true};p.action='乘坐出租车前往'+B[p.dest].name
      log('交通',p.name+' 坐上了出租车，沿路前往'+B[p.dest].name,p)
      return true
    }
    if(j.phase==='drive'){
      if(advanceVehicle)advanceVehicle(p,46)
      else { [p.x,p.y]=p.path.shift() }
      if(Number.isFinite(p.dirX)&&Number.isFinite(p.dirY))p.journey.yaw=Math.atan2(p.dirY,p.dirX)
      if(!p.path.length){
        const taxi=!!j.taxi
        if(taxi)w.transit.taxis.completed+=1
        if(!taxi&&['car','ev','moto'].includes(p.mobility))assignParking(w,p,p.dest,{x:p.x,y:p.y,angle:Math.atan2(p.dirY||0,p.dirX||1)})
        delete p.taxiBooking
        p.motion={kind:'exit',until:w.t+2}
        log('交通',p.name+(taxi?' 乘坐出租车抵达':' 停车入位后下车')+'，步行前往'+B[p.dest].name,p,null,p.dest)
        finish(p)
      }
      return true
    }
    if(j.phase==='access')return false
    const r=w.routes.find(r=>r.id===j.route)
    if(!r){finish(p);return true}
    if(j.phase==='wait'){
      const waitLimit=r.kind==='hsr'?2*(r.stops.length-1)*(Math.ceil(1/r.speed)+8)+10:230
      if(r.closed||!r.stops[j.a]||!r.stops[j.z]||r.stops[j.a].closed||r.stops[j.z].closed||p.cash<j.fare||w.t-j.since>waitLimit){finish(p);return true}
      if(!r.dwell||r.stopIdx!==j.a||(!r.loop&&Math.sign(j.z-j.a)!==r.dir))return true
      if(P.filter(q=>q.journey?.route===r.id&&q.journey.phase==='ride').length>=24)return true
      p.cash-=j.fare;w.shops[53].cash+=j.fare;financeFx?.(p,53,j.fare,r.name+'车船票')
      j.phase='ride';p.ridingBike=false;p.usingPhone=false;p.action='乘坐'+r.name
      r.boarded=(r.boarded||0)+1
      log('交通',p.name+' 登乘'+r.name+'，支付 ¥'+j.fare,p)
    }
    const point=routePoint(r)
    p.x=point.x;p.y=point.y
    if(r.dwell&&(r.stopIdx===j.z||r.closed)){
      const st=r.stops[r.stopIdx]
      p.x=st.gateX??st.x
      p.y=st.gateY??st.y
      p.motion={kind:'exit',until:w.t+2}
      log('交通',p.name+' 乘'+r.name+' 抵达'+st.name+'，步行前往'+B[p.dest].name,p)
      finish(p)
    }
    return true
  }
  function manifest(){
    for(const p of P)if(p.dead||(!p.path&&p.journey?.phase!=='taxiWait')||p.emergency||p.inside!=null){delete p.journey;delete p.commandTrip}
    const hsrLines=[]
    for(const r of w.routes){
      const t=w.transit[r.kind==='air'?'flight':r.kind]
      const group=P.filter(p=>p.journey?.route===r.id)
      r.stops.forEach((s,i)=>{
        s.passengers=group.filter(p=>p.journey.phase==='wait'&&p.journey.a===i).map(p=>p.name)
        s.waiting=s.passengers.length
      })
      const status=r.closed?'停运':r.dwell?(r.kind==='air'?'登机停靠':'上下客'):'区间运行'
      if(r.kind==='hsr'){
       hsrLines.push({id:r.id,name:r.name,code:r.name.match(/\b[A-Z]+\d+\b/)?.[0]||r.id,status,station:r.stops[r.stopIdx]?.name||'',progress:r.pos,loop:!!r.loop,boarded:r.boarded||0,passengers:group.filter(p=>p.journey.phase==='ride').map(p=>p.name)})
       continue
      }
      t.passengers=group.filter(p=>p.journey.phase==='ride').map(p=>p.name)
      t.progress=r.pos;t.station=r.stops[r.stopIdx].name;t.status=status
    }
    if(hsrLines.length){
     const before=w.transit.hsr||{}
     w.transit.hsr={code:hsrLines.map(x=>x.code).join(' / '),status:`${hsrLines.filter(x=>x.status==='区间运行').length}/${hsrLines.length} 列车区间运行`,nextAt:before.nextAt??540,progress:hsrLines[0].progress,station:hsrLines.map(x=>x.station).join(' / '),passengers:hsrLines.flatMap(x=>x.passengers),boarded:hsrLines.reduce((s,x)=>s+x.boarded,0),lines:hsrLines}
    }
  }

  function stepOnlineSocialAndCyber() {
    if (w.network?.outage || w.t % 45 !== 0) return;
    const adults = P.filter(p => !p.dead && p.age >= 16);
    if (!adults.length) return;
    const p = pick(adults);
    const risky = Math.random() < 0.035;
    const text = risky ? pick(RISKY_POSTS) : pick(NORMAL_POSTS);
    w.onlineChat.unshift({ t: w.t, id: p.id, name: p.name, text, flagged: false });
    if (w.onlineChat.length > 20) w.onlineChat.length = 20;
    w.cyber.scanned += 1;
    w.tokenSaved = (w.tokenSaved || 0) + 1;

    // 虚构网安关键词监管闭环：命中风险词立即预警并联动警局
    if (/违禁品|抢劫|假货/.test(text)) {
      w.onlineChat[0].flagged = true;
      w.cyber.alerts.unshift({ t: w.t, user: p.name, id: p.id, reason: '线上高风险言论', text, status: '已移交警局' });
      if (w.cyber.alerts.length > 12) w.cyber.alerts.length = 12;
      w.cyber.resolved += 1;
      log('治安', `网安监管系统发现 ${p.name} 的异常线上信息，已移交警局核查。`, p, null, 9);
      if (typeof onCrimeAlert === 'function') onCrimeAlert(p);
    }
  }

  function tick() {
    w.transit.taxis.active = w.transit.taxis.active.filter(x => x.until > w.t);
    stepOnlineSocialAndCyber();
  }

  return { tick, requestTaxi, prepare, advance, manifest };
}
