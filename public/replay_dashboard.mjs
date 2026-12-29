// public/replay_dashboard.mjs — 城镇数据看板 + 2D 案发回放动画小播放器
import { buildings as B, baseCount, stamp } from './world.mjs';
import { salaryFor } from './economy.mjs';
import { outfit } from './resident.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _dashLimit = { tenders: 1, jobs: 1, inmates: 1 };
const _dashFilter = { tenders: '全部', jobs: '全部', inmates: '全部' };
function crimeCategory(crime = '') {
  const s = String(crime);
  if (/伤|殴|重案/.test(s)) return '伤害';
  if (/盗|偷/.test(s)) return '盗窃';
  if (/抢/.test(s)) return '抢劫';
  if (/骗|诈/.test(s)) return '诈骗';
  return '其他';
}
function renderFilterBar(key, tabs, statuses) {
  const counts = { '全部': statuses.length };
  for (const t of tabs) if (t !== '全部') counts[t] = 0;
  for (const st of statuses) counts[st] = (counts[st] || 0) + 1;
  const cur = _dashFilter[key] || '全部';
  return `<div class="row" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">${tabs.map(st => `<button type="button" class="${cur === st ? 'primary' : ''}" data-dash-fkey="${key}" data-dash-fval="${esc(st)}">${esc(st)} (${counts[st] || 0})</button>`).join('')}</div>`;
}
function applyDashList(key) {
  const wrap = document.querySelector(`[data-dash-list="${key}"]`);
  if (!wrap) return;
  const all = [...wrap.querySelectorAll(':scope > .dash-page-item')];
  const cur = _dashFilter[key] || '全部';
  const matched = cur !== '全部' ? all.filter(el => el.dataset.status === cur) : all;
  const lim = _dashLimit[key] || 1;
  all.forEach(el => { el.style.display = 'none'; });
  matched.forEach((el, i) => { el.style.display = i < lim ? '' : 'none'; });
  const empty = wrap.querySelector(':scope > .dash-empty');
  if (empty) empty.style.display = matched.length ? 'none' : '';
  const left = Math.max(0, matched.length - lim);
  const foot = wrap.querySelector(':scope > .dash-more-row');
  if (foot) {
    foot.style.display = matched.length > 1 ? '' : 'none';
    foot.innerHTML = (left > 0 ? `<button type="button" data-dash-more="${key}">查看更多（剩余 ${left} 条）</button>` : '')
      + (lim > 1 && matched.length > 1 ? `<button type="button" data-dash-reset="${key}">收起</button>` : '');
  }
}
if (typeof document !== 'undefined' && !window.__dashMoreBound) {
  window.__dashMoreBound = true;
  document.addEventListener('click', e => {
    const fb = e.target.closest?.('[data-dash-fkey]');
    if (fb) {
      const key = fb.dataset.dashFkey;
      _dashFilter[key] = fb.dataset.dashFval;
      _dashLimit[key] = 1;
      document.querySelectorAll(`[data-dash-fkey="${key}"]`).forEach(b => b.classList.toggle('primary', b.dataset.dashFval === _dashFilter[key]));
      applyDashList(key);
      return;
    }
    const more = e.target.closest?.('[data-dash-more]');
    const reset = e.target.closest?.('[data-dash-reset]');
    if (!more && !reset) return;
    const key = (more || reset).dataset.dashMore || (more || reset).dataset.dashReset;
    if (reset) _dashLimit[key] = 1;
    else _dashLimit[key] = (_dashLimit[key] || 1) + 3;
    applyDashList(key);
  });
}
function renderPagedList(key, items, emptyHtml, statuses = []) {
  if (!items.length) return emptyHtml;
  const lim = _dashLimit[key] || 1;
  const filter = _dashFilter[key] || '全部';
  const matchedIdx = items.map((_, i) => i).filter(i => filter === '全部' || statuses[i] === filter);
  const visibleSet = new Set(matchedIdx.slice(0, lim));
  const body = items.map((h, i) => `<div class="dash-page-item"${statuses[i] ? ` data-status="${esc(statuses[i])}"` : ''} style="${visibleSet.has(i) ? '' : 'display:none'}">${h}</div>`).join('');
  const emptyNode = `<div class="dash-empty" style="${matchedIdx.length ? 'display:none' : ''}"><small class="muted">当前筛选下暂无记录。</small></div>`;
  const left = Math.max(0, matchedIdx.length - lim);
  const btns = (left > 0 ? `<button type="button" data-dash-more="${key}">查看更多（剩余 ${left} 条）</button>` : '')
    + (lim > 1 && matchedIdx.length > 1 ? `<button type="button" data-dash-reset="${key}">收起</button>` : '');
  const foot = `<div class="row dash-more-row" style="margin:6px 0 0;${matchedIdx.length > 1 ? '' : 'display:none'}">${btns}</div>`;
  return `<div data-dash-list="${key}">${body}${emptyNode}${foot}</div>`;
}

export function renderDashboardPanel(w, { face, icon }) {
  const curDay = Math.floor((w.t || 0) / 1440);
  const plots = (w.plots || []).filter(Boolean);
  const openPlots = plots.filter(l => l.open);
  const buildingNow = plots.filter(l => !l.open);
  const startCount = baseCount;
  const totalBuilt = startCount + openPlots.length;

  // 统计每日新增建筑（按竣工或开工日归桶，兼容旧存档无 openAt 字段）
  const dayMap = new Map();
  for (const pl of plots) {
    const ts = pl.open ? (pl.openAt ?? pl.ready ?? pl.createdAt ?? pl.startedAt ?? w.t) : (pl.startedAt ?? pl.createdAt ?? w.t);
    const d = Math.max(0, Math.floor((ts || 0) / 1440));
    dayMap.set(d, (dayMap.get(d) || 0) + 1);
  }
  let add1 = 0, add7 = 0, add30 = 0;
  for (const [d, n] of dayMap) {
    if (d === curDay) add1 += n;
    if (curDay - d >= 0 && curDay - d < 7) add7 += n;
    if (curDay - d >= 0 && curDay - d < 30) add30 += n;
  }
  const dayRows = [];
  for (let d = Math.max(0, curDay - 6); d <= curDay; d++) dayRows.push({ day: d + 1, count: dayMap.get(d) || 0 });
  const maxBar = Math.max(1, ...dayRows.map(r => r.count));

  // 工资最高排行
  const alive = (w.people || []).filter(p => !p.dead);
  const dead = (w.people || []).filter(p => p.dead);
  const inmates = alive.filter(p => p.prison?.until > w.t);
  const salaryTop = [...alive]
    .filter(p => p.age >= 18 && p.job && !['待业', '学生', '退休居民', '婴儿', '幼儿'].includes(p.job))
    .map(p => { const s = salaryFor(p); return { p, month: s.month || 0, delta: s.delta || 0, lastPay: p.career?.lastPay ?? null }; })
    .sort((a, b) => b.month - a.month || (b.lastPay || 0) - (a.lastPay || 0))
    .slice(0, 5);
  const richTop = [...alive].sort((a, b) => (b.cash || 0) - (a.cash || 0)).slice(0, 5);
  const carOwners = alive.filter(p => p.mobility === 'car').length;
  const avgMood = alive.length ? Math.round(alive.reduce((s, p) => s + (p.mood ?? 50), 0) / alive.length) : 0;
  const avgHealth = alive.length ? Math.round(alive.reduce((s, p) => s + (p.health ?? 80), 0) / alive.length) : 0;
  const treasury = Math.round(w.shops?.[53]?.cash || 0);
  const taxTotal = Math.round(w.tax?.collected || 0);
  const gov = w.governance || { approval: 72, mayorName: '镇政务厅', style: '稳健均衡' };
  const mayorP = gov.mayorId != null ? w.people?.[gov.mayorId] : (w.people || []).find(p => !p.dead && p.job === '市长');
  const loads = w.deptLoads || null;
  const led = w.treasuryLedger || { income: { tax: taxTotal, lottery: w.society?.lotteryStats?.totalGovFee || 0, fine: 0 }, expense: { subsidy: 0, disaster: 0 } };
  const newsList = Array.isArray(w.eveningNews) ? w.eveningNews : [];
  const latestNews = newsList[0] || null;
  const stocks = Array.isArray(w.stocks) ? w.stocks : [];
  const clubs = Array.isArray(w.clubs) ? w.clubs : [];

  const barChart = `<div class="dash-bars">${dayRows.map(r => {
    const h = Math.max(8, Math.round((r.count / maxBar) * 62));
    return `<div class="dash-bar-col" title="第${r.day}天 新增 ${r.count} 栋"><span>${r.count}</span><i style="height:${h}px"></i><small>D${r.day}</small></div>`;
  }).join('')}</div>`;

  const inmateItems = inmates.map(p => {
    const leftMin = Math.max(1, p.prison.until - w.t);
    const leftTxt = leftMin >= 1440 ? Math.ceil(leftMin / 1440) + ' 天' : Math.ceil(leftMin / 60) + ' 小时';
    return `<div class="box dash-inmate"><div class="line" style="justify-content:space-between">
      <button class="dash-link" data-page="person" data-id="${p.id}"><b>${esc(p.name)}</b></button>
      <span class="tag 异常">${esc(p.prison.crime)}</span>
    </div><small>剩余刑期 ${leftTxt} · 改造 ${Math.round(p.prison.reform || 0)}%</small>
    <div class="row" style="margin:6px 0 0"><button class="primary" data-act="case_replay" data-v="${p.id}">🎬 案发回放</button><button data-page="person" data-id="${p.id}">档案详情 ›</button></div></div>`;
  });
  const inmateCats = inmates.map(p => crimeCategory(p.prison?.crime));
  const inmateHtml = (inmates.length ? renderFilterBar('inmates', ['全部', '伤害', '盗窃', '抢劫', '诈骗', '其他'], inmateCats) : '')
    + renderPagedList('inmates', inmateItems, '<p class="muted">当前暂无在押服刑人员。</p>', inmateCats);

  const pendingTenders = (w.tenders || []).filter(t => t.status === '招标中');
  const recentTenders = [...(w.tenders || [])];
  const renderTenders = () => {
    const filterBar = renderFilterBar('tenders', ['全部', '招标中', '已中标', '已竣工', '流标'], recentTenders.map(td => td.status || '其他'));
    const headBtn = `<div class="row" style="margin-bottom:8px"><button class="primary" data-act="tender_new" data-v="1">📢 发布新招标（120 分钟公开竞标）</button></div>` + filterBar;
    if (!recentTenders.length) return headBtn + '<div class="box"><small>当前暂无招标项目，点击上方按钮或等待每日 09:00 / 13:00 自动发布。</small></div>';
    const tenderItems = recentTenders.map(td => {
      const left = td.deadline ? Math.max(0, Math.round(td.deadline - (w.t || 0))) : 0;
      const bids = td.bids || [];
      const badgeCls = td.status === '招标中' ? '异常' : td.status === '已中标' ? '交易' : '日常';
      const bidRows = bids.length ? bids.map((b, i) => `
        <div class="td-bid${td.winner === b.bidderId ? ' winner' : ''}">
          <div class="line" style="justify-content:space-between">
            <button class="dash-link" data-page="person" data-id="${b.bidderId}"><b>#${i + 1} ${esc(b.name)}</b> <small>· ${esc(b.job)}</small></button>
            <span class="tag ${b.score >= 82 ? '交易' : '日常'}">评分 ${b.score}${td.winner === b.bidderId ? ' · 已中标' : ''}</span>
          </div>
          <small>报价 ¥${b.quote.toLocaleString()} · 自费 <b>¥${b.selfPay.toLocaleString()}</b>${b.loanNeed > 0 ? `（含银行贷款 ¥${b.loanNeed.toLocaleString()}）` : ''}${b.subsidy > 0 ? ` · 申请政府补贴 ${Math.round(b.subsidyRate * 100)}%（¥${b.subsidy.toLocaleString()}）` : ' · 全额自费'}</small>
          <p style="margin:4px 0 0;font-size:12px;color:#3d4e42">${esc(b.plan)}</p>
        </div>`).join('') : `<small class="muted">暂无合格标书${td.rejectedCount ? `（已有 ${td.rejectedCount} 人因含最高 60% 补贴仍资金不足未获资格）` : ''}</small>`;
      return `<div class="box td-card">
        <div class="line" style="justify-content:space-between">
          <b>${esc(td.title)}</b>
          <span class="tag ${badgeCls}">${esc(td.status)}${td.status === '招标中' ? ` · 剩 ${left} 分钟` : ''}</span>
        </div>
        <small>预算 ¥${(td.budget || 0).toLocaleString()} · 已收标书 ${bids.length} 份${td.rejectedCount ? ` · 实力不足淘汰 ${td.rejectedCount} 人` : ''}${td.winnerName ? ` · 中标人：<b>${esc(td.winnerName)}</b>` : ''}${td.priceReason ? `<br>定价依据：${esc(td.priceReason)}` : ''}</small>
        ${td.status === '招标中' ? `<div class="row" style="margin:6px 0"><button class="primary" data-act="tender_award" data-v="${td.id}">⚖ 立即评标定标</button></div>` : ''}
        <div class="td-bids">${bidRows}</div>
      </div>`;
    });
    return headBtn + renderPagedList('tenders', tenderItems, '', recentTenders.map(td => td.status || '其他'));
  };

  return `
    <div class="dash-grid">
      <div>
        <h3>🏗 建筑增长总览</h3>
        <div class="ui-kpis">
          <button class="ui-kpi dash-kpi" data-page="homes"><b>${startCount}</b><small>初始建筑</small></button>
          <button class="ui-kpi dash-kpi" data-page="homes"><b>${totalBuilt}</b><small>当前建成</small></button>
          <button class="ui-kpi dash-kpi" data-page="homes"><b>${buildingNow.length}</b><small>在建工地</small></button>
          <button class="ui-kpi dash-kpi" data-page="homes"><b>+${add1}</b><small>今日新增</small></button>
          <button class="ui-kpi dash-kpi" data-page="homes"><b>+${add7}</b><small>近 7 日新增</small></button>
          <button class="ui-kpi dash-kpi" data-page="homes"><b>+${add30}</b><small>近 30 日新增</small></button>
        </div>
        <div class="box"><small>最近 7 天新增建筑趋势（点击任意卡片查看建筑一览）</small>${barChart}</div>

        <h3>📊 核心城镇指标（点击查看详情）</h3>
        <div class="ui-kpis">
          <button class="ui-kpi dash-kpi" data-page="people"><b>${alive.length}</b><small>存活居民</small></button>
          <button class="ui-kpi dash-kpi" data-page="past"><b>${dead.length}</b><small>累计离世</small></button>
          <button class="ui-kpi dash-kpi" data-page="city"><b>¥${treasury.toLocaleString()}</b><small>城市金库</small></button>
          <button class="ui-kpi dash-kpi" data-page="city"><b>¥${taxTotal.toLocaleString()}</b><small>累计税收</small></button>
          <button class="ui-kpi dash-kpi" data-page="people"><b>${carOwners}</b><small>私家车主</small></button>
          <button class="ui-kpi dash-kpi" data-page="observe"><b>${avgMood} / ${avgHealth}</b><small>均心情/健康</small></button>
        </div>

        <h3>🏛 市政民意、市长与部门负载</h3>
        <div class="box">
          <div class="line" style="justify-content:space-between">
            <span>${mayorP ? `<button class="dash-link" data-page="person" data-id="${mayorP.id}"><b>市长 · ${esc(mayorP.name)}</b></button>` : `<b>${esc(gov.mayorName || '镇政务厅')}</b>`} <span class="tag 交易">${esc(gov.style || '稳健均衡')}</span></span>
            <b>民意 ${gov.approval ?? 72}%</b>
          </div>
          <div class="ui-track" style="margin:6px 0"><div class="ui-fill" style="width:${gov.approval ?? 72}%;background:${(gov.approval ?? 72) >= 60 ? '#4a9b68' : '#d46a4c'}"></div></div>
          ${loads ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${Object.values(loads).map(d => `<span class="tag ${d.pct >= 75 ? '异常' : '日常'}">${esc(d.label)}：${esc(d.status)}（${esc(d.detail)}）</span>`).join('')}</div>` : '<small class="muted">部门负载将于每日 08:15 自动评估。</small>'}
        </div>

        <h3>💴 城市金库财政收支账本</h3>
        <div class="box">
          <small>收入：个税/增值税 <b>¥${(led.income?.tax ?? taxTotal).toLocaleString()}</b> · 彩票公益金 <b>¥${(led.income?.lottery ?? (w.society?.lotteryStats?.totalGovFee || 0)).toLocaleString()}</b><br>
          支出：基建招标补贴 <b>¥${(led.expense?.subsidy || 0).toLocaleString()}</b> · 应急救灾 <b>¥${(led.expense?.disaster || 0).toLocaleString()}</b></small>
        </div>

        <h3>📰 《拾光晚报》每日头版</h3>
        <div class="box">
          <div class="row" style="margin:0 0 6px"><button class="primary" data-act="publish_news" data-v="1">📰 立即编发最新一期晚报</button></div>
          ${latestNews ? `<div><b>第 ${latestNews.day} 期 · 头条：</b>${esc(latestNews.headline)}</div>
            <div style="margin-top:6px">${(latestNews.items || []).map(it => `<div style="padding:3px 0;border-bottom:1px dashed #e2d9c2;font-size:12px"><span class="tag 日常">${esc(it.tag)}</span> ${it.page === 'person' && it.id != null ? `<button class="dash-link" data-page="person" data-id="${it.id}">${esc(it.text)}</button>` : esc(it.text)}</div>`).join('')}</div>` : '<small class="muted">每日 21:30 自动编发今日全城头版，也可点击上方按钮立即生成。</small>'}
        </div>

        <h3>💰 工资最高 Top 5（参考月薪）</h3>
        ${salaryTop.map((x, idx) => {
          const dTag = x.delta > 0 ? `<span class="fb-badge up">↑ +¥${x.delta.toLocaleString()}</span>` : x.delta < 0 ? `<span class="fb-badge down">↓ -¥${Math.abs(x.delta).toLocaleString()}</span>` : '';
          return `<button class="resident" data-page="person" data-id="${x.p.id}">
          <span class="fb-rank">#${idx + 1}</span>${face(x.p, 36)}
          <div><b>${esc(x.p.name)}</b> <small>· ${esc(x.p.job)}</small> ${dTag}
          <small>参考月薪 <b>¥${x.month.toLocaleString()}</b>${x.lastPay != null ? ` · 最近实发 ¥${Math.round(x.lastPay)}` : ''}</small></div>›</button>`;
        }).join('') || '<p class="muted">暂无在职居民</p>'}

        <h3>🏆 存款最高 Top 5</h3>
        ${richTop.map((p, idx) => `<button class="resident" data-page="person" data-id="${p.id}">
          <span class="fb-rank">#${idx + 1}</span>${face(p, 36)}
          <div><b>${esc(p.name)}</b> <small>· ${esc(p.job)}</small>
          <small>现金存款 <b>¥${Math.round(p.cash || 0).toLocaleString()}</b></small></div>›</button>`).join('')}
      </div>
      <div>
        <h3>📢 招标竞标大厅${pendingTenders.length ? ` <span class="tag 异常">${pendingTenders.length} 项招标中</span>` : ''}</h3>
        ${renderTenders()}
        <h3>📋 部门职位招聘</h3>
        <div class="box">
          <div class="row" style="margin:0 0 6px"><button class="primary" data-act="recruit_check" data-v="1">📢 检查空缺并发布招聘</button></div>
          ${(() => {
            const jps = w.jobPostings || [];
            const jpStatuses = jps.map(jp => jp.status || '其他');
            const bar = jps.length ? renderFilterBar('jobs', ['全部', '招聘中', '已招满'], jpStatuses) : '';
            return bar + renderPagedList('jobs', jps.map(jp => `<div style="padding:5px 0;border-bottom:1px dashed #e2d9c2">
            <b>${esc(jp.siteName)} · ${esc(jp.role)}</b> <span class="tag ${jp.status === '招聘中' ? '异常' : '交易'}">${esc(jp.status)} ${jp.filled}/${jp.need}</span><br>
            <small>参考月薪 ¥${(jp.pay || 0).toLocaleString()}${jp.hired?.length ? ` · 已录用：${jp.hired.map(esc).join('、')}` : ''}</small>
          </div>`), '<small class="muted">暂无招聘公告，点击上方按钮自动检测空缺岗位。</small>', jpStatuses);
          })()}
        </div>
        <h3>🔒 在押犯人 & 案发回放（${inmates.length} 人）</h3>
        ${inmateHtml}

        <h3>📈 拾光本地股市行情</h3>
        <div class="box">
          ${stocks.length ? stocks.map(st => {
            const up = (st.changePct || 0) >= 0;
            const holders = Object.keys(st.holders || {}).length;
            return `<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px dashed #e2d9c2;font-size:12px">
              <span><b>${esc(st.name)}</b> <small class="muted">${esc(st.code)} · ${holders}股东</small></span>
              <span><b>¥${st.price}</b> <span class="fb-badge ${up ? 'up' : 'down'}">${up ? '+' : ''}${st.changePct}%</span></span>
            </div>`;
          }).join('') : '<small class="muted">每日 10:00 开盘更新本地企业股价与分红。</small>'}
        </div>

        <h3>🤝 民间社团与协会</h3>
        <div class="box">
          ${clubs.length ? clubs.map(c => `<div style="padding:4px 0;border-bottom:1px dashed #e2d9c2;font-size:12px">
            <b>${esc(c.icon)} ${esc(c.name)}</b> <span class="tag 日常">${(c.members || []).length} 人</span><br>
            <small>最新动态：${esc(c.lastEvent || c.desc)}</small>
          </div>`).join('') : '<small class="muted">社团将于每日 16:00 组织社区活动。</small>'}
        </div>
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// 2D 案发回放小播放器：清爽简洁，使用当事人真实肤色/发色/衣着配色
// ---------------------------------------------------------------------------
let _raf = 0;
export function openCaseReplay(replay, crimeLabel = '', world = null) {
  closeCaseReplay();
  const kind = replay?.kind || crimeLabel || '治安案件';
  const suspect = replay?.suspectName || '嫌疑人';
  const victim = replay?.victimName || '当事人';
  const witness = replay?.witnessName || null;
  const siteName = replay?.siteName || (replay?.site != null ? B[replay.site]?.name : '拾光镇街头') || '拾光镇街头';
  const amount = Number(replay?.amount) || 0;
  const timeTxt = replay?.t != null ? stamp(replay.t) : '案发当日';
  const indoor = replay?.inside || /入室|闯入/.test(kind);
  const violent = /伤人|殴|抢劫/.test(kind);
  const sneak = /失窃|偷/.test(kind);
  const escape = /越狱/.test(kind);
  const mins = replay?.t != null ? ((replay.t % 1440) + 1440) % 1440 : 1260;
  const isNight = mins < 360 || mins >= 1140;
  const isRain = [2, 3, 7].includes(replay?.weather);
  const resolveLook = (id, snap, fallbackTop) => {
    const p = world?.people?.[id];
    const eff = p && world ? outfit(p, replay?.t ?? world.t, replay?.weather ?? world.weather)?.look : null;
    return eff || snap || { skin: '#f1cca8', hair: '#2c2420', top: fallbackTop };
  };
  const sLook = resolveLook(replay?.suspectId, replay?.suspectLook, '#464f57');
  const vLook = resolveLook(replay?.victimId, replay?.victimLook, '#4d8a6e');
  const wLook = replay?.witnessLook || { skin: '#f1cca8', hair: '#2c2420', top: '#8b7355' };

  const modal = document.createElement('div');
  modal.id = 'replay-modal';
  modal.innerHTML = `
    <div class="rp-card" role="dialog" aria-label="案发回放播放器">
      <div class="rp-head">
        <div><b>🎬 案发回放 · ${esc(kind)}</b><br><small>${esc(timeTxt)} · ${esc(siteName)}${amount ? ` · 涉案 ¥${amount.toLocaleString()}` : ''}</small></div>
        <button id="rp-close" aria-label="关闭播放器">×</button>
      </div>
      <canvas id="rp-canvas" width="520" height="240"></canvas>
      <div id="rp-sub" class="rp-sub">准备播放…</div>
      <div class="rp-ctrl">
        <button id="rp-play" class="primary">暂停</button>
        <button id="rp-restart">重播</button>
        <input id="rp-seek" type="range" min="0" max="1000" value="0" aria-label="回放进度">
        <small id="rp-clock">0.0s / 10.0s</small>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const cv = modal.querySelector('#rp-canvas');
  const cx = cv.getContext('2d');
  const sub = modal.querySelector('#rp-sub');
  const playBtn = modal.querySelector('#rp-play');
  const restartBtn = modal.querySelector('#rp-restart');
  const seek = modal.querySelector('#rp-seek');
  const clock = modal.querySelector('#rp-clock');

  const DURATION = 10000;
  let playing = true, elapsed = 0, lastAt = performance.now();

  const drawPerson = (x, y, col, label, opts = {}) => {
    const look = opts.look || { skin: '#f1cca8', hair: '#2c2420', top: col };
    cx.save(); cx.translate(x, y);
    cx.fillStyle = 'rgba(0,0,0,0.22)';
    cx.beginPath(); cx.ellipse(0, 2, 13, 4.5, 0, 0, Math.PI * 2); cx.fill();
    const bob = opts.walk ? Math.abs(Math.sin(elapsed * 0.015)) * 3 : 0;
    const swing = opts.walk ? Math.sin(elapsed * 0.015) * 6 : 0;
    cx.strokeStyle = look.pants || '#2c3640'; cx.lineWidth = 4; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(-4, -14 - bob); cx.lineTo(-4 + swing, -1); cx.stroke();
    cx.beginPath(); cx.moveTo(4, -14 - bob); cx.lineTo(4 - swing, -1); cx.stroke();
    cx.fillStyle = look.top || col;
    cx.beginPath(); cx.roundRect(-9, -34 - bob, 18, 22, 5); cx.fill();
    cx.strokeStyle = look.top || col; cx.lineWidth = 4;
    if (opts.handsUp) {
      cx.beginPath(); cx.moveTo(-9, -30 - bob); cx.lineTo(-16, -46 - bob); cx.stroke();
      cx.beginPath(); cx.moveTo(9, -30 - bob); cx.lineTo(16, -46 - bob); cx.stroke();
    } else if (opts.lunge) {
      cx.beginPath(); cx.moveTo(7, -28 - bob); cx.lineTo(22, -26 - bob); cx.stroke();
      cx.beginPath(); cx.moveTo(-8, -28 - bob); cx.lineTo(-14, -18 - bob); cx.stroke();
    } else {
      cx.beginPath(); cx.moveTo(-9, -28 - bob); cx.lineTo(-13 - swing * 0.5, -16 - bob); cx.stroke();
      cx.beginPath(); cx.moveTo(9, -28 - bob); cx.lineTo(13 + swing * 0.5, -16 - bob); cx.stroke();
    }
    cx.fillStyle = look.skin || '#f1cca8';
    cx.beginPath(); cx.arc(0, -43 - bob, 9, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = look.hair || '#2c2420';
    cx.beginPath(); cx.arc(0, -46 - bob, 8.8, Math.PI, Math.PI * 2); cx.fill();
    if (opts.cap) { cx.fillStyle = '#1f3e66'; cx.fillRect(-9, -52 - bob, 18, 6); }
    if (opts.mask) { cx.fillStyle = 'rgba(38,43,48,0.85)'; cx.fillRect(-7, -43 - bob, 14, 5); }
    cx.font = 'bold 11px system-ui, "PingFang SC", sans-serif'; cx.textAlign = 'center';
    const tw = cx.measureText(label).width + 10;
    cx.fillStyle = 'rgba(255,252,244,0.92)';
    cx.beginPath(); cx.roundRect(-tw / 2, -70 - bob, tw, 16, 6); cx.fill();
    cx.fillStyle = '#26342a'; cx.fillText(label, 0, -58 - bob);
    if (opts.tag) { cx.fillStyle = opts.tagCol || '#c93a32'; cx.font = 'bold 13px system-ui'; cx.fillText(opts.tag, 0, -78 - bob); }
    cx.restore();
  };

  const drawScene = p => {
    const W = cv.width, H = cv.height; cx.clearRect(0, 0, W, H);
    if (indoor) {
      cx.fillStyle = '#e7dfd0'; cx.fillRect(0, 0, W, 145);
      cx.fillStyle = '#d4bd98'; cx.fillRect(0, 145, W, H - 145);
      cx.fillStyle = '#8e6240'; cx.fillRect(42, 62, 52, 83);
      cx.fillStyle = '#a8d8f0'; cx.fillRect(360, 44, 96, 56);
      cx.fillStyle = '#8baebd'; cx.fillRect(355, 138, 110, 44);
    } else if (escape) {
      cx.fillStyle = '#cfd7df'; cx.fillRect(0, 0, W, 145);
      cx.fillStyle = '#9aa3ad'; cx.fillRect(0, 145, W, H - 145);
      cx.fillStyle = '#5f6870'; cx.fillRect(0, 32, W, 24);
      cx.strokeStyle = '#383e45'; cx.lineWidth = 3;
      for (let x = 20; x < W; x += 28) { cx.beginPath(); cx.moveTo(x, 32); cx.lineTo(x, 145); cx.stroke(); }
    } else {
      const sky = cx.createLinearGradient(0, 0, 0, 128);
      if (isNight) { sky.addColorStop(0, '#14233b'); sky.addColorStop(1, '#314c70'); }
      else if (mins >= 1020) { sky.addColorStop(0, '#5a6e94'); sky.addColorStop(1, '#e8b080'); }
      else { sky.addColorStop(0, '#5ca8e0'); sky.addColorStop(1, '#cde7f7'); }
      cx.fillStyle = sky; cx.fillRect(0, 0, W, 128);
      cx.fillStyle = '#d9cfba'; cx.fillRect(0, 128, W, 42);
      cx.fillStyle = '#4e565e'; cx.fillRect(0, 170, W, 70);
      cx.fillStyle = '#f2e8bd';
      for (let x = 16; x < W; x += 64) cx.fillRect(x, 202, 34, 4);
      cx.fillStyle = '#efe5d0'; cx.fillRect(30, 46, 120, 82);
      cx.fillStyle = '#c86544'; cx.fillRect(24, 34, 132, 16);
      cx.fillStyle = '#e7eef2'; cx.fillRect(320, 56, 140, 72);
      cx.fillStyle = '#4b7b91'; cx.fillRect(314, 42, 152, 16);
      cx.fillStyle = 'rgba(255,252,244,0.88)'; cx.font = 'bold 11px system-ui'; cx.textAlign = 'center';
      cx.fillText(siteName, 90, 46);
      if (isRain) {
        cx.strokeStyle = 'rgba(210,235,255,0.45)'; cx.lineWidth = 1.2;
        for (let i = 0; i < 28; i++) {
          const rx = ((i * 53 + elapsed * 0.25) % W), ry = ((i * 41 + elapsed * 0.45) % H);
          cx.beginPath(); cx.moveTo(rx, ry); cx.lineTo(rx - 4, ry + 12); cx.stroke();
        }
      }
    }
    const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
    if (p < 0.25) {
      drawPerson(lerp(70, 215, p / 0.25), 178, '#464f57', suspect, { walk: true, mask: true, look: sLook });
      if (!escape) drawPerson(300, 178, '#4d8a6e', victim, { look: vLook });
      if (witness) drawPerson(415, 172, '#8b7355', witness + '(目击)', { look: wLook });
      sub.textContent = `第一幕 · ${suspect} 悄悄接近「${siteName}」现场${escape ? '准备翻越围墙' : ''}…`;
    } else if (p < 0.55) {
      const f = (p - 0.25) / 0.30, sx = lerp(215, violent ? 268 : 255, Math.min(1, f * 2));
      drawPerson(sx, 178, '#464f57', suspect, { mask: true, lunge: true, look: sLook, tag: sneak ? '偷窃中' : violent ? '实施侵害!' : '作案中!' });
      if (!escape) {
        drawPerson(305, 178, '#4d8a6e', victim, { handsUp: !sneak, look: vLook, tag: amount ? `-¥${amount}` : '!' });
        if (amount && f > 0.2) {
          const mx = lerp(300, sx, (f - 0.2) / 0.8);
          cx.fillStyle = '#f2c14e'; cx.beginPath(); cx.arc(mx, 140 - Math.sin(f * Math.PI) * 26, 9, 0, Math.PI * 2); cx.fill();
          cx.fillStyle = '#5c3c00'; cx.font = 'bold 11px system-ui'; cx.textAlign = 'center'; cx.fillText('¥', mx, 144 - Math.sin(f * Math.PI) * 26);
        }
      }
      if (witness) drawPerson(415, 172, '#8b7355', witness + '(目击)', { look: wLook, tag: '!' });
      sub.textContent = `第二幕 · ${suspect} 在「${siteName}」实施「${kind}」${amount ? `，造成损失 ¥${amount}` : ''}！`;
    } else if (p < 0.78) {
      const f = (p - 0.55) / 0.23, blink = Math.floor(elapsed / 140) % 2;
      drawPerson(225, 178, '#464f57', suspect, { mask: true, walk: true, look: sLook });
      if (!escape) drawPerson(305, 178, '#4d8a6e', victim, { handsUp: true, look: vLook, tag: '报警!', tagCol: '#d9534f' });
      drawPerson(lerp(490, 345, f), 182, '#2d5c8f', '民警', { walk: true, cap: true, tag: blink ? '🚨' : '🚔', tagCol: blink ? '#e03b31' : '#3b82f6' });
      sub.textContent = `第三幕 · ${witness || victim} 立即向拾光警局报警，警车鸣笛火速赶赴现场！`;
    } else {
      const moveX = lerp(285, 80, (p - 0.78) / 0.22);
      drawPerson(moveX, 178, '#464f57', suspect, { walk: true, look: sLook, tag: '已控制', tagCol: '#5b6770' });
      drawPerson(moveX + 34, 182, '#2d5c8f', '民警', { walk: true, cap: true });
      if (!escape) drawPerson(380, 178, '#4d8a6e', victim, { look: vLook, tag: amount ? '等待追赃' : '安全' });
      sub.textContent = `第四幕 · 警方当场控制 ${suspect} 并押送移交法院审理，案件进入服刑改造闭环。`;
    }
  };

  const tick = now => {
    const dt = now - lastAt; lastAt = now;
    if (playing) {
      elapsed += dt;
      if (elapsed >= DURATION) { elapsed = DURATION; playing = false; playBtn.textContent = '重播'; }
    }
    const prog = elapsed / DURATION;
    seek.value = Math.round(prog * 1000);
    clock.textContent = `${(elapsed / 1000).toFixed(1)}s / 10.0s`;
    drawScene(prog);
    _raf = requestAnimationFrame(tick);
  };

  playBtn.onclick = () => {
    if (elapsed >= DURATION) { elapsed = 0; playing = true; playBtn.textContent = '暂停'; }
    else { playing = !playing; playBtn.textContent = playing ? '暂停' : '继续'; }
  };
  restartBtn.onclick = () => { elapsed = 0; playing = true; playBtn.textContent = '暂停'; };
  seek.oninput = () => { elapsed = (Number(seek.value) / 1000) * DURATION; };
  modal.querySelector('#rp-close').onclick = closeCaseReplay;
  modal.onclick = e => { if (e.target === modal) closeCaseReplay(); };
  lastAt = performance.now();
  _raf = requestAnimationFrame(tick);
}

export function closeCaseReplay() {
  if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
  document.getElementById('replay-modal')?.remove();
}
