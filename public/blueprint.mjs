// 通用室内 JSON 蓝图引擎：2D（右侧详情图）与 3D（public/rooms.mjs）100% 同源驱动
// 任意 AI 或玩家新建店铺/建筑时，无需硬编码，统一产出 { theme, title, floor, wall, items[], slots[] }。
// 坐标约定：以房间中心为 (0, 0)，宽 x ∈ [-68, 68]，深 y ∈ [-44, 44]，单位与 rooms.mjs 一致。

const pick = (arr, seed = 0) => arr[Math.abs(seed) % arr.length];

export function generateBlueprint(b) {
  if (!b) return null;
  if (b.blueprint && Array.isArray(b.blueprint.items)) return b.blueprint;

  const nm = String(b.name || '');
  const id = b.id ?? 0;

  // 1) 松风酒店（4 间独立隔断客房 + 中央十字隔墙 + 居中前台登记台）
  if (id === 47 || /酒店|旅店|宾馆|民宿/.test(nm)) {
    const items = [
      { type: 'wall', x: -42, y: 0, w: 46, d: 2, h: 22, color: '#b8b0a2' },
      { type: 'wall', x: 42, y: 0, w: 46, d: 2, h: 22, color: '#b8b0a2' },
      { type: 'wall', x: 0, y: -24, w: 2, d: 38, h: 22, color: '#b8b0a2' },
      { type: 'wall', x: 0, y: 24, w: 2, d: 38, h: 22, color: '#b8b0a2' },
      { type: 'counter', x: 0, y: 38, w: 28, d: 10, h: 9, color: '#7a5236', label: '前台' },
    ];
    const rooms = [[-38, -24, '201'], [38, -24, '202'], [-38, 22, '203'], [38, 22, '204']];
    for (const [rx, ry, label] of rooms) {
      items.push({ type: 'bed', x: rx, y: ry, w: 28, d: 20, h: 6.5, color: '#d98c84', label });
      items.push({ type: 'desk', x: rx - 18, y: ry, w: 8, d: 11, h: 8, color: '#85563a' });
      items.push({ type: 'tv', x: rx + 18, y: ry + 5, w: 4, d: 14, h: 11, color: '#2d3338' });
    }
    return { theme: 'hotel', title: nm || '松风酒店', floor: '#e8dfd1', wall: '#d8cfc0', items };
  }

  // 2) 花店 / 植物馆 / 园艺店
  if (/花|植|园艺|盆栽/.test(nm)) {
    return {
      theme: 'florist', title: nm, floor: '#efe9dc', wall: '#d5e0cc',
      items: [
        { type: 'counter', x: 0, y: -30, w: 42, d: 12, h: 10, color: '#7b9c6e', label: '花艺台' },
        { type: 'shelf', x: -44, y: -10, w: 22, d: 36, h: 14, color: '#5fa36b', label: '鲜花架' },
        { type: 'shelf', x: 44, y: -10, w: 22, d: 36, h: 14, color: '#e88b9c', label: '盆栽区' },
        { type: 'table', x: 0, y: 18, w: 34, d: 18, h: 10, color: '#a87d56', label: '包装桌' },
      ],
    };
  }

  // 3) 茶馆 / 咖啡 / 甜品 / 奶茶 / 烘焙零售店
  if (/茶|咖啡|甜品|奶茶|书吧|猫咖/.test(nm)) {
    return {
      theme: 'cafe', title: nm, floor: '#e6d3b3', wall: '#d2b695',
      items: [
        { type: 'counter', x: 0, y: -30, w: 56, d: 12, h: 10, color: '#6e472c', label: '吧台' },
        { type: 'table', x: -38, y: 4, w: 24, d: 16, h: 9, color: '#b98255' },
        { type: 'table', x: 38, y: 4, w: 24, d: 16, h: 9, color: '#b98255' },
        { type: 'sofa', x: 0, y: 24, w: 42, d: 14, h: 9, color: '#668277', label: '休闲座' },
      ],
    };
  }

  // 4) 休闲娱乐 / 影院 / KTV / 游戏厅 / 夜市
  if (/娱乐|影院|游乐|夜市|KTV|商业街|商城/.test(nm)) {
    return {
      theme: 'arcade', title: nm + ' · 综合娱乐', floor: '#2e294e', wall: '#201c3a',
      items: [
        { type: 'arcade', x: -46, y: -26, w: 14, d: 12, h: 20, color: '#f25c78' },
        { type: 'arcade', x: -24, y: -26, w: 14, d: 12, h: 20, color: '#4ea8de' },
        { type: 'arcade', x: -2, y: -26, w: 14, d: 12, h: 20, color: '#f25c78' },
        { type: 'arcade', x: 20, y: -26, w: 14, d: 12, h: 20, color: '#4ea8de' },
        { type: 'billiard', x: -28, y: 16, w: 38, d: 22, h: 12, color: '#3c7a56', label: '台球区' },
        { type: 'sofa', x: 32, y: 16, w: 36, d: 18, h: 10, color: '#d97757', label: '卡座' },
      ],
    };
  }

  // 5) 书店 / 琴行 / 画廊 / 工作室
  if (/书店|画廊|琴行|乐器|文创|工作/.test(nm)) {
    return {
      theme: 'studio', title: nm, floor: '#efe4d0', wall: '#c7b89c',
      items: [
        { type: 'shelf', x: -44, y: -24, w: 34, d: 12, h: 22, color: '#6e472c', label: '展示架' },
        { type: 'shelf', x: 44, y: -24, w: 34, d: 12, h: 22, color: '#6e472c' },
        { type: 'table', x: -16, y: 12, w: 30, d: 18, h: 11, color: '#b98255', label: '体验台' },
        { type: 'counter', x: 38, y: 20, w: 28, d: 12, h: 10, color: '#536b78', label: '收银' },
      ],
    };
  }

  // 6) 写字楼 / 公司 / 科技 / 售楼 / 4S / 维修
  if (/大厦|公司|科技|电子|信息|中心|售楼|车行|4S|维修|汽修/.test(nm)) {
    return {
      theme: 'office', title: nm, floor: '#e8eff5', wall: '#c4d2de',
      items: [
        { type: 'counter', x: 0, y: -28, w: 48, d: 12, h: 10, color: '#2c567c', label: '前台' },
        { type: 'desk', x: -38, y: 10, w: 24, d: 14, h: 10, color: '#cbd5e1', label: '工位' },
        { type: 'desk', x: 0, y: 10, w: 24, d: 14, h: 10, color: '#cbd5e1' },
        { type: 'desk', x: 38, y: 10, w: 24, d: 14, h: 10, color: '#cbd5e1' },
      ],
    };
  }

  // 7) 通用AI新建店铺/工坊兜底：基于名称哈希生成多样配色与合理动线
  const accents = ['#4b8562', '#4c7ea8', '#b8764f', '#7c629c', '#9c6e46'];
  const col = pick(accents, id + nm.length);
  return {
    theme: 'shop', title: nm || '新开商铺', floor: '#ece3cf', wall: '#d6ccb8',
    items: [
      { type: 'counter', x: 0, y: -28, w: 46, d: 12, h: 10, color: col, label: '服务台' },
      { type: 'shelf', x: -42, y: 6, w: 22, d: 34, h: 15, color: '#9c7d5e', label: '货架' },
      { type: 'table', x: 26, y: 12, w: 32, d: 18, h: 10, color: '#c49b6c', label: '展示区' },
    ],
  };
}

// 2D Canvas 通用渲染器（右侧详情图调用）
export function drawBlueprint2D(c, bp, W = 280, H = 186) {
  if (!bp) return false;
  const tx = x => ((x + 68) / 136) * (W - 20) + 10;
  const ty = y => ((y + 44) / 88) * (H - 20) + 10;
  const tw = w => (w / 136) * (W - 20);
  const th = d => (d / 88) * (H - 20);
  c.fillStyle = bp.wall || '#d8cfc0';
  c.fillRect(0, 0, W, H);
  c.fillStyle = bp.floor || '#ece3cf';
  c.fillRect(8, 8, W - 16, H - 16);
  for (const it of bp.items || []) {
    const x = tx(it.x - it.w / 2), y = ty(it.y - it.d / 2), w = Math.max(4, tw(it.w)), h = Math.max(4, th(it.d));
    c.fillStyle = it.color || '#8c6d53';
    c.fillRect(x, y, w, h);
    if (it.type === 'bed') {
      c.fillStyle = '#f2ece1';
      c.fillRect(x + 2, y + h * 0.32, w - 4, h * 0.64);
    } else if (it.type === 'arcade') {
      c.fillStyle = '#a8f0ff';
      c.fillRect(x + 3, y + 3, w - 6, Math.max(4, h * 0.48));
    } else if (it.type === 'billiard') {
      c.fillStyle = '#52b788';
      c.fillRect(x + 4, y + 4, w - 8, h - 8);
    }
    if (it.label) {
      c.fillStyle = bp.theme === 'arcade' ? '#fff7d6' : '#3a3228';
      c.font = 'bold 10px system-ui';
      c.textAlign = 'center';
      c.fillText(it.label, x + w / 2, y + h / 2 + 4);
    }
  }
  c.fillStyle = bp.theme === 'arcade' ? '#ffd1e3' : '#3e4a40';
  c.font = 'bold 11px system-ui';
  c.textAlign = 'center';
  c.fillText(bp.title || '', W / 2, 19);
  return true;
}
