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

export function transitSystem(w, log, onCrimeAlert) {
  ensureTransit(w);
  const P = w.people;

  function requestTaxi(p, destName = '目的地') {
    if (!p || p.dead || p.cash < 10) return false;
    p.cash -= 10;
    w.transit.taxis.completed += 1;
    w.transit.taxis.active.push({ id: p.id, name: p.name, until: w.t + 14 });
    w.tokenSaved = (w.tokenSaved || 0) + 1;
    log('交通', `${p.name} 呼叫了出租车前往${destName}（车费 ¥10）。`, p);
    return true;
  }

  function stepFlight() {
    const f = w.transit.flight;
    const cycle = w.t % 240; // 每 4 游戏小时一班
    const prev = f.status;
    if (cycle < 18) { f.status = '进场降落'; f.progress = cycle / 18; }
    else if (cycle < 40) { f.status = '登机停靠'; f.progress = (cycle - 18) / 22; }
    else if (cycle < 58) { f.status = '滑行起飞'; f.progress = (cycle - 40) / 18; }
    else { f.status = '空中巡航'; f.progress = (cycle - 58) / 182; }
    if (f.status !== prev && f.status === '登机停靠') {
      const pax = P.filter(p => !p.dead && p.age >= 18 && !p.emergency && !p.duty).sort(() => Math.random() - 0.5).slice(0, 3);
      f.passengers = pax.map(x => x.name);
      log('交通', `航班 ${f.code} 已降落拾光机场，旅客 ${f.passengers.join('、') || '若干'} 正在航站楼办理登机与接机。`);
    } else if (f.status !== prev && f.status === '滑行起飞') {
      log('交通', `航班 ${f.code} 满载旅客从拾光机场跑道拉起升空。`);
    }
  }

  function stepHSR() {
    const h = w.transit.hsr;
    const cycle = w.t % 120; // 每 2 游戏小时一班高铁
    const prev = h.status;
    if (cycle < 14) { h.status = '进站停靠'; h.progress = cycle / 14; }
    else if (cycle < 30) { h.status = '上下客'; h.progress = 1; }
    else if (cycle < 46) { h.status = '驶离车站'; h.progress = 1 - (cycle - 30) / 16; }
    else { h.status = '区间运行'; h.progress = 0; }
    if (h.status !== prev && h.status === '进站停靠') {
      const pax = P.filter(p => !p.dead && p.age >= 12).sort(() => Math.random() - 0.5).slice(0, 2);
      h.passengers = pax.map(x => x.name);
      log('交通', `高铁 ${h.code} 抵达拾光高铁站，${h.passengers.join('、') || '旅客'} 正在上下车。`);
    }
  }

  function stepMetro() {
    const m = w.transit.metro;
    const stations = ['中央广场站', '桂花小区站', '医院站', '科技园站', '高铁枢纽站'];
    const slot = Math.floor(w.t / 30);
    const station = stations[slot % stations.length];
    const phase = w.t % 30;
    const status = phase < 6 ? '到站上下客' : '运行中';
    if (m.station !== station) {
      m.station = station;
      const riders = P.filter(p => !p.dead && p.age >= 12).length ? P.filter(p => !p.dead && p.age >= 12).slice(0, 2).map(x => x.name) : [];
      m.passengers = riders;
    }
    m.status = status;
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
    stepFlight();
    stepHSR();
    stepMetro();
    stepOnlineSocialAndCyber();
  }

  return { tick, requestTaxi };
}
