// LuminaTown PixiJS 8 WebGL2 精致手绘绘本风等距 2.5D 渲染引擎
// 风格：吉卜力水彩钢笔插画（暖深棕墨线 + 柔和多层水彩晕染 + 精细瓦片/窗台花箱/串灯/条纹篷）
// 性能：全部精灵高分辨率离屏预烘焙为 GPU PIXI.Texture，每帧只做矩阵变换，稳跑 60~120 FPS！
import * as PIXI from './vendor/pixi/pixi.mjs';
import { mainIsland, islands, CURVED_ROADS, islandAt, isInWater, nearestRoadInfo } from './geography.mjs';
import { buildings as B, outdoors, baseCount, seasonOf, homeCapacity, buildingArch } from './world.mjs';

const INK = '#3b3129';      // 暖深棕钢笔墨线（柔和绘本感，不生硬死黑）
const INK_SOFT = 'rgba(59,49,41,0.38)';

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// 轻量 2D 手绘风格头像（供侧边栏/消息卡片复用）
export function sprite(person) {
  const cv = document.createElement('canvas');
  cv.width = 56; cv.height = 56;
  const ctx = cv.getContext('2d');
  if (!ctx || !person) return '';
  const look = person.look || {};
  const skin = look.skin || '#f4cfb0';
  const hair = look.hair || '#3e2e26';
  const top = look.top || '#5d8aa8';
  ctx.fillStyle = '#f5ecd9';
  ctx.beginPath(); ctx.arc(28, 28, 25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = top;
  ctx.beginPath(); ctx.ellipse(28, 48, 16, 13, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(28, 26, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 腮红
  ctx.fillStyle = 'rgba(235,130,120,0.35)';
  ctx.beginPath(); ctx.ellipse(20, 29, 3, 1.8, 0, 0, Math.PI * 2); ctx.ellipse(36, 29, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  // 头发
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(28, 22, 13.2, Math.PI * 0.96, Math.PI * 2.04); ctx.fill();
  ctx.beginPath(); ctx.roundRect(14.5, 20, 5, 10, 2); ctx.roundRect(36.5, 20, 5, 10, 2); ctx.fill();
  // 眼睛与微笑
  ctx.fillStyle = '#2d2420';
  ctx.beginPath(); ctx.arc(23.5, 27, 1.7, 0, Math.PI * 2); ctx.arc(32.5, 27, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(23, 26.3, 0.6, 0, Math.PI * 2); ctx.arc(32, 26.3, 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8b4c42'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(28, 30.5, 3.3, 0.2, Math.PI - 0.2); ctx.stroke();
  return cv.toDataURL();
}

// 统一世界坐标范围
const WORLD_X0 = -5200, WORLD_Y0 = -4300, WORLD_W = 13600, WORLD_H = 8800;
const TEX_SCALE = 0.4;

function drawRoadStroke(ctx, pts, width, color, dash = null) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

// 创建淡淡的暖色水彩纸纹理（叠加在整幅画上，瞬间拥有手绘插画质感）
function makePaperTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = hash01(i * 13) * 256, y = hash01(i * 29) * 256;
    ctx.fillStyle = i % 2 ? 'rgba(130,108,82,0.035)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y, 2 + hash01(i * 7) * 4, 1.5);
  }
  return PIXI.Texture.from(cv);
}

// 一次性烘焙手绘水彩风浮空主岛底图
function bakeIslandTexture(season = 0) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(WORLD_W * TEX_SCALE);
  cv.height = Math.round(WORLD_H * TEX_SCALE);
  const ctx = cv.getContext('2d');
  ctx.scale(TEX_SCALE, TEX_SCALE);
  ctx.translate(-WORLD_X0, -WORLD_Y0);

  const poly = mainIsland.poly;
  const tracePoly = (ox = 0, oy = 0, sx = 1, sy = 1) => {
    ctx.beginPath();
    ctx.moveTo(poly[0][0] * sx + ox, poly[0][1] * sy + oy);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0] * sx + ox, poly[i][1] * sy + oy);
    ctx.closePath();
  };

  // 1. 柔和云影
  ctx.save();
  ctx.fillStyle = 'rgba(54, 72, 92, 0.16)';
  tracePoly(36, 430, 0.96, 0.94);
  ctx.fill();
  ctx.restore();

  // 2. 手绘多层暖石岩壁 + 钢笔纵向岩石肌理 + 悬垂小藤蔓
  const layers = [
    { oy: 375, sx: 0.77, sy: 0.75, col: '#695f6b', edge: '#463e48' },
    { oy: 290, sx: 0.87, sy: 0.86, col: '#847471', edge: '#544745' },
    { oy: 205, sx: 0.935, sy: 0.93, col: '#a48d7a', edge: '#625246' },
    { oy: 122, sx: 0.978, sy: 0.978, col: '#c1a78b', edge: '#6e5c4a' },
    { oy: 56,  sx: 1.0, sy: 1.0, col: '#7ea263', edge: '#46613c' },
    { oy: 20,  sx: 1.005, sy: 1.005, col: '#589c5d', edge: '#345e3a' },
  ];
  for (const l of layers) {
    ctx.fillStyle = l.col;
    ctx.strokeStyle = l.edge;
    ctx.lineWidth = 4;
    tracePoly(0, l.oy, l.sx, l.sy);
    ctx.fill();
    ctx.stroke();
  }
  // 手绘崖壁竖向褶皱线条与悬垂藤蔓
  ctx.strokeStyle = 'rgba(59, 49, 41, 0.25)';
  ctx.lineWidth = 3;
  for (let i = 0; i < poly.length; i += 3) {
    const [px, py] = poly[i];
    if (py < -200) continue; // 只在前侧可见岩壁画裂纹
    ctx.beginPath();
    ctx.moveTo(px, py + 45);
    ctx.lineTo(px * 0.96, py + 150 + hash01(i * 19) * 85);
    ctx.stroke();
    if (i % 6 === 0) {
      ctx.fillStyle = '#4c8f52';
      ctx.beginPath(); ctx.ellipse(px, py + 28 + hash01(i) * 32, 16, 26, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 3. 岛顶水彩草甸底色
  const grassBase = ['#7cc476', '#72b86d', '#c7b874', '#a7c0b3'][season] || '#7cc476';
  const grassShades = season === 2
    ? ['rgba(232,188,108,0.36)', 'rgba(182,142,84,0.28)', 'rgba(130,164,92,0.26)']
    : season === 3
      ? ['rgba(234,244,242,0.42)', 'rgba(148,176,166,0.28)', 'rgba(180,204,196,0.30)']
      : ['rgba(154,218,128,0.38)', 'rgba(84,162,88,0.26)', 'rgba(190,228,140,0.30)', 'rgba(64,138,78,0.20)'];

  ctx.save();
  tracePoly();
  ctx.clip();
  ctx.fillStyle = grassBase;
  ctx.fillRect(WORLD_X0, WORLD_Y0, WORLD_W, WORLD_H);

  // 水彩大笔触晕染
  for (let i = 0; i < 120; i++) {
    const a = hash01(i * 17 + 1) * Math.PI * 2;
    const rad = Math.sqrt(hash01(i * 23 + 7)) * 3150;
    const px = Math.cos(a) * rad * 1.1;
    const py = Math.sin(a) * rad * 0.82;
    const rr = 190 + hash01(i * 31 + 3) * 480;
    const g = ctx.createRadialGradient(px, py, rr * 0.08, px, py, rr);
    g.addColorStop(0, grassShades[i % grassShades.length]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill();
  }

  // 手绘小草丛与蒲公英/小野花
  for (let i = 0; i < 4800; i++) {
    const px = WORLD_X0 + hash01(i * 41 + 5) * WORLD_W;
    const py = WORLD_Y0 + hash01(i * 53 + 9) * WORLD_H;
    ctx.strokeStyle = i % 2 ? 'rgba(54,108,58,0.28)' : 'rgba(182,232,148,0.38)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px, py); ctx.lineTo(px - 3, py - 8);
    ctx.moveTo(px + 4, py); ctx.lineTo(px + 7, py - 7);
    ctx.stroke();
    if (i % 13 === 0) {
      ctx.fillStyle = i % 26 === 0 ? '#fff5ad' : i % 39 === 0 ? '#ffc4d6' : '#ffffff';
      ctx.beginPath(); ctx.arc(px + 2, py - 6, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 4. 手绘水彩大湖与蜿蜒溪流（浅滩沙石 + 荷叶 + 水波墨线）
  const { lake, stream } = mainIsland;
  const waterPasses = [
    [146, '#6e5f4f'], // 极柔手绘岸边描边
    [138, '#e3d5af'], // 暖沙浅滩
    [108, '#9fdac4'], // 薄荷浅水
    [80,  '#5dc2cc'], // 水彩湖蓝
    [48,  '#3a9cb8'], // 深水倒影
  ];
  for (const [w, col] of waterPasses) {
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, lake.rx + w * 0.55, lake.ry + w * 0.55, lake.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawRoadStroke(ctx, stream, w, col);
  }
  // 湖边小鹅卵石与荷叶点缀
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.3;
    const rx = lake.rx + 46, ry = lake.ry + 46;
    const ex = lake.x + Math.cos(a) * rx * Math.cos(lake.rot) - Math.sin(a) * ry * Math.sin(lake.rot);
    const ey = lake.y + Math.cos(a) * rx * Math.sin(lake.rot) + Math.sin(a) * ry * Math.cos(lake.rot);
    ctx.fillStyle = i % 2 ? '#c4bca8' : '#a8a290';
    ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(ex, ey, 14, 9, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  for (const [lx, ly, r] of [[lake.x - 160, lake.y + 40, 22], [lake.x - 125, lake.y + 62, 16], [lake.x + 180, lake.y - 55, 20]]) {
    ctx.fillStyle = '#6db072'; ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(lx, ly, r, 0.25, Math.PI * 2 - 0.25); ctx.lineTo(lx, ly); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (r > 18) {
      ctx.fillStyle = '#ffb5ca'; ctx.beginPath(); ctx.arc(lx + 4, ly - 3, 6.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 手绘白色柔波
  ctx.strokeStyle = 'rgba(246,253,255,0.68)';
  ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const ox = (i - 3.5) * 95, oy = Math.sin(i * 2.1) * 70;
    ctx.beginPath();
    ctx.moveTo(lake.x + ox - 30, lake.y + oy);
    ctx.quadraticCurveTo(lake.x + ox, lake.y + oy - 10, lake.x + ox + 30, lake.y + oy);
    ctx.stroke();
  }
  drawRoadStroke(ctx, stream, 5, 'rgba(244,252,255,0.60)', [24, 38]);

  // 5. 手绘弯曲暖石板道路（深棕细墨边 + 暖米人行道 + 柔和温灰石子路面）
  const groundRoads = CURVED_ROADS.filter(r => r.kind !== 'bridge');
  for (const rd of groundRoads) drawRoadStroke(ctx, rd.pts, (rd.kind === 'avenue' ? 56 : 44) + 30, '#5a4e42');
  for (const rd of groundRoads) drawRoadStroke(ctx, rd.pts, (rd.kind === 'avenue' ? 56 : 44) + 22, '#e6dcc5');
  for (const rd of groundRoads) drawRoadStroke(ctx, rd.pts, (rd.kind === 'avenue' ? 56 : 44), '#6b7078');
  for (const rd of groundRoads) {
    drawRoadStroke(ctx, rd.pts, (rd.kind === 'avenue' ? 56 : 44) - 6, '#767b84', [18, 22]);
    drawRoadStroke(ctx, rd.pts, 3.2, '#f7dca0', [26, 22]);
  }

  // 6. 建筑与道路之间的暖色手绘庭院/石板小径
  for (const b of B) {
    if (!b || outdoors.includes(b.id)) continue;
    const nr = nearestRoadInfo(b.x, b.y);
    if (nr.dist < 280) {
      drawRoadStroke(ctx, [[b.x, b.y + 14], nr.pt], 22, '#b8ab92');
      drawRoadStroke(ctx, [[b.x, b.y + 14], nr.pt], 16, '#efe6d0');
    }
    const isHub = ['civic', 'hospital', 'cafe', 'hotel'].includes(b.arch || buildingArch(b));
    const rw = isHub ? 128 : 100, rh = isHub ? 98 : 78;
    ctx.save();
    ctx.fillStyle = isHub ? '#e9dfc8' : 'rgba(176,214,140,0.72)';
    ctx.strokeStyle = isHub ? 'rgba(90,78,66,0.36)' : 'rgba(72,110,60,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(b.x - rw / 2, b.y - rh / 2, rw, rh, 20); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // 结束岛顶裁剪

  // 7. 东南崖边动态感手绘瀑布
  const fp = mainIsland.stream.at(-1);
  const gradW = ctx.createLinearGradient(fp[0], fp[1], fp[0], fp[1] + 420);
  gradW.addColorStop(0, '#5ecad8');
  gradW.addColorStop(0.5, '#9eeaf4');
  gradW.addColorStop(1, 'rgba(240,252,255,0)');
  ctx.fillStyle = gradW;
  ctx.fillRect(fp[0] - 44, fp[1] - 6, 88, 425);
  ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const ox of [-26, -8, 12, 26]) {
    ctx.beginPath(); ctx.moveTo(fp[0] + ox, fp[1] + 4); ctx.lineTo(fp[0] + ox, fp[1] + 280 + Math.abs(ox) * 2); ctx.stroke();
  }

  // 8. 跨湖手绘石拱桥（暖米石砌桥栏 + 桥影 + 柔和桥面 + 桥头石柱）
  for (const rd of CURVED_ROADS) {
    if (rd.kind !== 'bridge') continue;
    ctx.save();
    ctx.translate(14, 26);
    drawRoadStroke(ctx, rd.pts, 66, 'rgba(30, 56, 72, 0.30)');
    ctx.restore();
    drawRoadStroke(ctx, rd.pts, 74, '#5a4e42');
    drawRoadStroke(ctx, rd.pts, 68, '#ebe2ce');
    drawRoadStroke(ctx, rd.pts, 52, '#737882');
    drawRoadStroke(ctx, rd.pts, 3.2, '#f7dca0', [22, 20]);
    for (let i = 3; i < rd.pts.length - 3; i += 4) {
      const [px, py] = rd.pts[i];
      ctx.fillStyle = '#f5eedb'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(px, py + 34, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py - 34, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  // 9. 岛屿顶部外边缘暖棕钢笔收边线
  ctx.strokeStyle = 'rgba(59,49,41,0.48)';
  ctx.lineWidth = 5;
  tracePoly();
  ctx.stroke();

  return PIXI.Texture.from(cv);
}

// 绘制超精细 2.5D 手绘水彩插画建筑（240×240，含熄灯与按人亮灯两版纹理）
function makeBuildingTextures(arch, seedIdx = 0) {
  const W = 240, H = 240;
  const make = (lit) => {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.translate(W / 2, H - 42);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 柔和接地水彩阴影
    const sg = ctx.createRadialGradient(5, 6, 8, 5, 6, 72);
    sg.addColorStop(0, 'rgba(32, 46, 36, 0.34)');
    sg.addColorStop(0.65, 'rgba(32, 46, 36, 0.14)');
    sg.addColorStop(1, 'rgba(32, 46, 36, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(5, 6, 74, 28, 0, 0, Math.PI * 2); ctx.fill();

    const drawHandWin = (x, y, w, h, flowerBox = false) => {
      // 外窗框
      ctx.fillStyle = '#fff9eb';
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 3); ctx.fill(); ctx.stroke();
      // 玻璃（亮灯为暖蜂蜜黄，熄灯为水彩蓝灰反光）
      ctx.fillStyle = lit ? '#ffdf78' : '#7393a6';
      ctx.fillRect(x, y, w, h);
      if (lit) {
        const lg = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, Math.max(w, h) * 1.15);
        lg.addColorStop(0, 'rgba(255,232,135,0.42)');
        lg.addColorStop(1, 'rgba(255,210,100,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.max(w, h) * 1.15, 0, Math.PI * 2); ctx.fill();
      } else {
        // 斜向玻璃反光笔触
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 2, y + h - 3); ctx.lineTo(x + w - 3, y + 2); ctx.stroke();
      }
      // 窗格十字与浅色小窗帘
      ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
      if (flowerBox) {
        ctx.fillStyle = '#9c6848'; ctx.fillRect(x - 2, y + h + 1, w + 4, 4.5);
        ctx.fillStyle = '#5da35a';
        ctx.beginPath(); ctx.arc(x + 3, y + h + 1, 3.2, 0, Math.PI * 2); ctx.arc(x + w - 3, y + h + 1, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = seedIdx % 2 ? '#f78fa7' : '#ffe066';
        ctx.beginPath(); ctx.arc(x + w / 2, y + h, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    };

    const drawTiledRoof = (x1, yBase, xMid, yTop, x2, baseCol, darkCol) => {
      ctx.fillStyle = baseCol;
      ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x1, yBase); ctx.lineTo(xMid, yTop); ctx.lineTo(x2, yBase); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 右侧阴影面
      ctx.fillStyle = darkCol;
      ctx.beginPath(); ctx.moveTo(xMid, yTop); ctx.lineTo(x2, yBase); ctx.lineTo(xMid, yBase); ctx.closePath();
      ctx.fill();
      // 手绘瓦片弧线排布
      ctx.strokeStyle = 'rgba(59,49,41,0.22)'; ctx.lineWidth = 1.3;
      const rows = 4;
      for (let r = 1; r < rows; r++) {
        const f = r / rows;
        const ry = yTop + (yBase - yTop) * f;
        const lx = xMid + (x1 - xMid) * f, rx = xMid + (x2 - xMid) * f;
        ctx.beginPath();
        for (let tx = lx + 6; tx < rx - 6; tx += 11) {
          ctx.arc(tx, ry, 5.5, 0.1, Math.PI - 0.1);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x1, yBase); ctx.lineTo(xMid, yTop); ctx.lineTo(x2, yBase); ctx.closePath(); ctx.stroke();
    };

    if (arch === 'house') {
      // 精致吉卜力风独栋小屋（限 1 人）
      const roofs = [['#d86f54', '#b4533c'], ['#5d8da3', '#426b7e'], ['#d6994c', '#b37a32'], ['#6fa067', '#4e7c49']];
      const walls = ['#fbf2e1', '#f7ede2', '#f4f1e6', '#faeedc'];
      const [rLight, rDark] = roofs[seedIdx % roofs.length];
      const wall = walls[seedIdx % walls.length];

      // 庭院木栅栏
      ctx.fillStyle = '#d4ba96'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      for (const fx of [-58, -49, -40, 40, 49, 58]) {
        ctx.beginPath(); ctx.roundRect(fx - 3, -12, 6, 18, 2); ctx.fill(); ctx.stroke();
      }
      // 屋身 + 侧面立体阴影
      ctx.fillStyle = wall; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-42, -56, 84, 58, 4); ctx.fill();
      ctx.fillStyle = 'rgba(110,92,72,0.10)'; ctx.fillRect(14, -56, 28, 58);
      ctx.strokeRect(-42, -56, 84, 58);
      // 砖石烟囱
      ctx.fillStyle = '#b47b69';
      ctx.fillRect(18, -94, 16, 30); ctx.strokeRect(18, -94, 16, 30);
      ctx.fillStyle = '#d8c9b8'; ctx.fillRect(15, -99, 22, 6); ctx.strokeRect(15, -99, 22, 6);
      // 瓦片尖顶
      drawTiledRoof(-52, -54, 0, -96, 52, rLight, rDark);
      // 爬墙藤蔓与小树丛
      ctx.fillStyle = '#5da35a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(-44, -6, 11, 0, Math.PI * 2); ctx.arc(-34, -2, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 小拱门 + 门前石阶
      ctx.fillStyle = '#c8beab'; ctx.fillRect(-14, 0, 28, 6); ctx.strokeRect(-14, 0, 28, 6);
      ctx.fillStyle = '#8b5c40';
      ctx.beginPath(); ctx.roundRect(-10, -28, 20, 28, [10, 10, 0, 0]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.arc(5, -13, 2, 0, Math.PI * 2); ctx.fill();
      // 带花箱的温馨小窗
      drawHandWin(-33, -38, 16, 16, true);
      drawHandWin(17, -38, 16, 16, true);
    } else if (arch === 'apartment') {
      // 精致法式手绘多层公寓（限 4 人）
      const palettes = [['#edd0b4', '#856756'], ['#dbe6df', '#587d71'], ['#ebd0c9', '#99665e'], ['#d6e2ed', '#56708d']];
      const [wall, trim] = palettes[seedIdx % palettes.length];
      ctx.fillStyle = wall; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-48, -124, 96, 126, 6); ctx.fill();
      ctx.fillStyle = 'rgba(80,66,54,0.10)'; ctx.fillRect(20, -124, 28, 126);
      ctx.stroke();
      // 屋檐与装饰线脚
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.roundRect(-54, -134, 108, 14, 4); ctx.fill(); ctx.stroke();
      // 屋顶水塔 + 小绿植
      ctx.fillStyle = '#8d9ba4'; ctx.fillRect(-30, -154, 22, 20); ctx.strokeRect(-30, -154, 22, 20);
      ctx.fillStyle = '#60707a';
      ctx.beginPath(); ctx.arc(-19, -154, 11, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
      // 3 层 × 3 扇窗 + 铁艺小阳台
      for (const fy of [-106, -70, -34]) {
        drawHandWin(-37, fy, 17, 19, fy === -70);
        drawHandWin(-9, fy, 17, 19, false);
        drawHandWin(19, fy, 17, 19, fy === -106);
        ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
        ctx.strokeRect(-40, fy + 19, 23, 5);
        ctx.strokeRect(16, fy + 19, 23, 5);
      }
      // 温暖门廊雨棚
      ctx.fillStyle = trim;
      ctx.beginPath(); ctx.roundRect(-16, -24, 32, 7, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5c4638'; ctx.fillRect(-10, -17, 20, 19); ctx.strokeRect(-10, -17, 20, 19);
    } else if (arch === 'hotel') {
      // 松风酒店（限 8 人）：宽体精致暖色度假酒店 + 8 扇带帘客房窗 + 金色牌匾
      ctx.fillStyle = '#f5ebd8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-64, -112, 128, 114, 7); ctx.fill();
      ctx.fillStyle = 'rgba(110,92,72,0.09)'; ctx.fillRect(32, -112, 32, 114);
      ctx.stroke();
      // 蓝灰斜檐屋顶
      ctx.fillStyle = '#3b6073';
      ctx.beginPath(); ctx.moveTo(-72, -108); ctx.lineTo(-56, -132); ctx.lineTo(56, -132); ctx.lineTo(72, -108); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 金色匾额
      ctx.fillStyle = '#d49a45';
      ctx.beginPath(); ctx.roundRect(-34, -126, 68, 20, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff9e6'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('松风酒店', 0, -112);
      // 2 层 × 4 间 = 8 扇客房灯窗
      for (const fy of [-94, -58]) {
        for (const fx of [-52, -25, 2, 29]) drawHandWin(fx, fy, 20, 20, fy === -94);
      }
      // 迎宾红雨棚与玻璃旋转门
      ctx.fillStyle = '#b84b3e';
      ctx.beginPath(); ctx.moveTo(-34, -26); ctx.lineTo(34, -26); ctx.lineTo(38, -14); ctx.lineTo(-38, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lit ? '#ffe699' : '#7ea2b8';
      ctx.fillRect(-14, -14, 28, 16); ctx.strokeRect(-14, -14, 28, 16);
    } else if (arch === 'bar') {
      // 月光酒吧：低矮复古手绘砖木小酒馆 + 霓虹灯牌 + 彩灯串 + 露天酒桌（绝非高楼！）
      ctx.fillStyle = '#634855'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-56, -54, 112, 56, 5); ctx.fill(); ctx.stroke();
      // 砖缝细节
      ctx.strokeStyle = 'rgba(40,26,34,0.28)'; ctx.lineWidth = 1.2;
      for (const by of [-42, -30, -18]) {
        ctx.beginPath(); ctx.moveTo(-54, by); ctx.lineTo(54, by); ctx.stroke();
      }
      // 低矮斜顶瓦棚
      ctx.fillStyle = '#382936'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-64, -52); ctx.lineTo(-52, -78); ctx.lineTo(52, -78); ctx.lineTo(64, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 暖紫/粉红手绘霓虹招牌
      ctx.fillStyle = lit ? '#ff6cb4' : '#965678';
      ctx.beginPath(); ctx.roundRect(-30, -73, 60, 20, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5fb'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BAR', 0, -59);
      // 暖黄串灯
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-56, -48); ctx.quadraticCurveTo(0, -38, 56, -48); ctx.stroke();
      for (let k = -44; k <= 44; k += 14) {
        ctx.fillStyle = lit ? (Math.abs(k) % 28 ? '#ffe066' : '#7ae8f0') : '#888';
        ctx.beginPath(); ctx.arc(k, -43 + (Math.abs(k) / 44) * -3, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      drawHandWin(-44, -34, 24, 18);
      drawHandWin(20, -34, 24, 18);
      ctx.fillStyle = '#8b5239'; ctx.fillRect(-10, -28, 20, 30); ctx.strokeRect(-10, -28, 20, 30);
      // 门口露天木桶圆桌 + 小遮阳伞
      for (const tx of [-38, 38]) {
        ctx.fillStyle = '#c49668'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(tx, 2, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e06e7c';
        ctx.beginPath(); ctx.moveTo(tx - 14, -14); ctx.lineTo(tx, -24); ctx.lineTo(tx + 14, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else if (arch === 'cafe') {
      // 街角咖啡馆/面包房/商铺：手绘条纹遮阳篷 + 温暖大橱窗 + 菜单黑板
      const stripes = [['#df5d52', '#fff8ee'], ['#459e77', '#fffaf0'], ['#e8903c', '#fffaf0'], ['#5084b8', '#fff8ee']];
      const [c1, c2] = stripes[seedIdx % stripes.length];
      ctx.fillStyle = '#faf3e4'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-50, -64, 100, 66, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#63564c'; ctx.fillRect(-54, -72, 108, 12); ctx.strokeRect(-54, -72, 108, 12);
      // 波浪条纹遮阳篷
      for (let i = 0; i < 6; i++) {
        const ax = -52 + i * (104 / 6), aw = 104 / 6;
        ctx.fillStyle = i % 2 ? c2 : c1;
        ctx.beginPath();
        ctx.moveTo(ax, -48); ctx.lineTo(ax + aw, -48);
        ctx.lineTo(ax + aw, -32); ctx.arc(ax + aw / 2, -32, aw / 2, 0, Math.PI);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      drawHandWin(-40, -24, 26, 18);
      drawHandWin(14, -24, 26, 18);
      ctx.fillStyle = '#8b6146'; ctx.fillRect(-8, -26, 16, 28); ctx.strokeRect(-8, -26, 16, 28);
      // 门口手绘小黑板菜单架
      ctx.fillStyle = '#384640'; ctx.fillRect(36, -12, 12, 16); ctx.strokeRect(36, -12, 12, 16);
    } else if (arch === 'hospital') {
      ctx.fillStyle = '#f4f9fb'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-60, -96, 120, 98, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b8c99'; ctx.fillRect(-66, -106, 132, 14); ctx.strokeRect(-66, -106, 132, 14);
      ctx.fillStyle = '#e0483e';
      ctx.fillRect(-7, -88, 14, 34); ctx.fillRect(-17, -78, 34, 14);
      for (const fx of [-46, -20, 6, 32]) drawHandWin(fx, -44, 15, 17);
      ctx.fillStyle = '#3b8c99'; ctx.fillRect(-15, -22, 30, 24); ctx.strokeRect(-15, -22, 30, 24);
    } else if (arch === 'civic') {
      ctx.fillStyle = '#f0e6d2'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-58, -82, 116, 84, 5); ctx.fill(); ctx.stroke();
      drawTiledRoof(-66, -80, 0, -114, 66, '#486a8c', '#334e6b');
      // 顶部圆钟
      ctx.fillStyle = '#fff9eb'; ctx.beginPath(); ctx.arc(0, -95, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, -95); ctx.lineTo(0, -100); ctx.moveTo(0, -95); ctx.lineTo(4, -95); ctx.stroke();
      // 罗马白柱廊
      for (const cx of [-42, -21, 0, 21, 42]) {
        ctx.fillStyle = '#faf5ea'; ctx.fillRect(cx - 4, -62, 8, 58); ctx.strokeRect(cx - 4, -62, 8, 58);
      }
      drawHandWin(-34, -48, 13, 16); drawHandWin(21, -48, 13, 16);
    } else if (arch === 'factory') {
      ctx.fillStyle = '#b4b8bd'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-58, -58, 116, 60, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6c7580';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(-58 + i * 38, -58); ctx.lineTo(-58 + i * 38, -82); ctx.lineTo(-20 + i * 38, -58); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#b86858'; ctx.fillRect(34, -108, 15, 52); ctx.strokeRect(34, -108, 15, 52);
      // 烟囱小圆云
      ctx.fillStyle = 'rgba(248,248,248,0.85)';
      ctx.beginPath(); ctx.arc(44, -118, 9, 0, Math.PI * 2); ctx.arc(54, -128, 11, 0, Math.PI * 2); ctx.fill();
      drawHandWin(-42, -40, 20, 16); drawHandWin(-10, -40, 20, 16);
    } else {
      return PIXI.Texture.EMPTY;
    }

    return PIXI.Texture.from(cv);
  };
  return { off: make(false), on: make(true) };
}

// 精细手绘水彩树木（带三层笔触叠色与钢笔轮廓）
function makeTreeTexture(variant, season = 0) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 148;
  const ctx = cv.getContext('2d');
  ctx.translate(64, 126);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  const sg = ctx.createRadialGradient(4, 3, 4, 4, 3, 34);
  sg.addColorStop(0, 'rgba(28, 46, 32, 0.30)');
  sg.addColorStop(1, 'rgba(28, 46, 32, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(4, 3, 34, 13, 0, 0, Math.PI * 2); ctx.fill();

  // 树干与分枝
  ctx.fillStyle = '#855f46'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-7, 2); ctx.lineTo(-4, -36); ctx.lineTo(4, -36); ctx.lineTo(7, 2); ctx.closePath(); ctx.fill(); ctx.stroke();

  const pals = season === 2
    ? [['#c96d38', '#e69348', '#f7be68'], ['#ba4e3a', '#dc7252', '#f2a07a'], ['#5b7e48', '#7ba35e', '#a3c47e']]
    : season === 3
      ? [['#64827b', '#a8c2bc', '#e6f2ef'], ['#54706c', '#98b4b0', '#eef7f5'], ['#728e88', '#b8d0cb', '#f2f9f7']]
      : [['#3f7f48', '#68b260', '#a4d982'], ['#346c4a', '#539964', '#86c486'], ['#d47494', '#f2a0b8', '#ffd6e2']];
  const [cDark, cMid, cLight] = pals[variant % pals.length];

  if (variant % 4 === 1) {
    for (let i = 0; i < 3; i++) {
      const y = -28 - i * 26, r = 36 - i * 7;
      ctx.fillStyle = i === 0 ? cDark : i === 1 ? cMid : cLight;
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-r, y); ctx.quadraticCurveTo(0, y - 38, r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.fillStyle = cDark;
    ctx.beginPath(); ctx.arc(0, -60, 34, 0, Math.PI * 2); ctx.arc(-22, -48, 22, 0, Math.PI * 2); ctx.arc(22, -48, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cMid;
    ctx.beginPath(); ctx.arc(-4, -64, 28, 0, Math.PI * 2); ctx.arc(14, -52, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cLight;
    ctx.beginPath(); ctx.arc(-12, -74, 18, 0, Math.PI * 2); ctx.arc(8, -64, 12, 0, Math.PI * 2); ctx.fill();
    // 柔美外轮廓描边
    ctx.beginPath(); ctx.arc(0, -60, 34, -2.5, 0.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(-22, -48, 22, 1.8, 3.8); ctx.stroke();
  }
  return PIXI.Texture.from(cv);
}

// 精细手绘圆润车辆精灵（轿车/警车/救护车，带玻璃高光、车轮、车灯）
function makeVehicleTexture(kind, col) {
  const cv = document.createElement('canvas');
  cv.width = 72; cv.height = 44;
  const ctx = cv.getContext('2d');
  ctx.translate(36, 22);
  // 阴影
  ctx.fillStyle = 'rgba(20,30,24,0.32)';
  ctx.beginPath(); ctx.roundRect(-22, -11, 46, 24, 9); ctx.fill();
  // 车轮
  ctx.fillStyle = '#2d3136';
  for (const [wx, wy] of [[-13, -12], [11, -12], [-13, 8], [11, 8]]) {
    ctx.beginPath(); ctx.roundRect(wx, wy, 9, 4, 2); ctx.fill();
  }
  // 车身
  ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-23, -10, 46, 20, 8); ctx.fill(); ctx.stroke();
  // 挡风玻璃
  ctx.fillStyle = '#8ecae0';
  ctx.beginPath(); ctx.roundRect(-10, -7.5, 22, 15, 4); ctx.fill(); ctx.stroke();
  // 车顶
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(-6, -6.5, 13, 13, 3); ctx.fill(); ctx.stroke();
  if (kind === 'ambulance') {
    ctx.fillStyle = '#e04238';
    ctx.fillRect(-1.5, -4, 3, 8); ctx.fillRect(-4, -1.5, 8, 3);
  } else if (kind === 'police') {
    ctx.fillStyle = '#244b7a'; ctx.fillRect(-20, -6, 6, 12);
  }
  // 暖黄大灯
  ctx.fillStyle = '#fff5be';
  ctx.beginPath(); ctx.arc(21, -5.5, 2.5, 0, Math.PI * 2); ctx.arc(21, 5.5, 2.5, 0, Math.PI * 2); ctx.fill();
  return PIXI.Texture.from(cv);
}

// 精细手绘 Q 版小人精灵（根据衣着配色缓存，带柔和阴影、腿部、衣领、头发、腮红）
function makePersonTexture(topCol, hairCol, skinCol) {
  const cv = document.createElement('canvas');
  cv.width = 40; cv.height = 56;
  const ctx = cv.getContext('2d');
  ctx.translate(20, 46);
  // 接地影
  ctx.fillStyle = 'rgba(20,34,26,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 2, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
  // 腿部
  ctx.fillStyle = '#3d454c'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(-5, -8, 4.2, 10, 2); ctx.roundRect(1, -8, 4.2, 10, 2); ctx.fill(); ctx.stroke();
  // 身体上衣
  ctx.fillStyle = topCol;
  ctx.beginPath(); ctx.roundRect(-8, -22, 16, 16, 5); ctx.fill(); ctx.stroke();
  // 小白领
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(0, -17); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
  // 头部
  ctx.fillStyle = skinCol;
  ctx.beginPath(); ctx.arc(0, -30, 8.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // 腮红
  ctx.fillStyle = 'rgba(235,130,120,0.40)';
  ctx.beginPath(); ctx.arc(-4.5, -28.5, 1.8, 0, Math.PI * 2); ctx.arc(4.5, -28.5, 1.8, 0, Math.PI * 2); ctx.fill();
  // 头发
  ctx.fillStyle = hairCol;
  ctx.beginPath(); ctx.arc(0, -32.5, 9.4, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
  // 眼睛
  ctx.fillStyle = '#2d2420';
  ctx.beginPath(); ctx.arc(-3, -30, 1.2, 0, Math.PI * 2); ctx.arc(3, -30, 1.2, 0, Math.PI * 2); ctx.fill();
  return PIXI.Texture.from(cv);
}

function makeGlowTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 226, 136, 0.72)');
  g.addColorStop(0.45, 'rgba(255, 204, 102, 0.28)');
  g.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return PIXI.Texture.from(cv);
}

function makeLampTexture() {
  const cv = document.createElement('canvas');
  cv.width = 40; cv.height = 76;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#3b3733'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.fillRect(18, 16, 4.5, 50);
  ctx.beginPath(); ctx.roundRect(12, 64, 16, 6, 2); ctx.fill(); ctx.stroke();
  // 欧式弯臂灯罩
  ctx.fillStyle = '#4a433d';
  ctx.beginPath(); ctx.moveTo(11, 14); ctx.lineTo(29, 14); ctx.lineTo(25, 8); ctx.lineTo(15, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.arc(20, 16, 5.2, 0, Math.PI * 2); ctx.fill();
  return PIXI.Texture.from(cv);
}

function makeCloudTexture() {
  const cv = document.createElement('canvas');
  cv.width = 380; cv.height = 190;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(255,252,244,0.88)';
  for (const [x, y, r] of [[105, 114, 58], [176, 86, 74], [258, 112, 62], [186, 122, 64]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(218,228,242,0.34)';
  ctx.beginPath(); ctx.ellipse(184, 138, 128, 22, 0, 0, Math.PI * 2); ctx.fill();
  return PIXI.Texture.from(cv);
}

// ---------------------------------------------------------------------------
// 对外主工厂函数：完整兼容 app.mjs 原有的 map(canvas, get, select) 接口！
// ---------------------------------------------------------------------------
export function map(canvas, get, select) {
  const tracker = document.getElementById('tracker');
  const cinemaWrap = document.getElementById('cinema-wrap');

  let cx = 0, cy = 120, scale = 0.24, angle = 0;
  let labels = true, follow = null;
  let layerOpts = { gov: true, base: true, npcShop: true, home: true, inst: true, status: true, chat: true, trade: true, civic: true, divine: true };
  let app = null, ready = false, disposed = false, lastLayoutKey = '';

  const world = new PIXI.Container();
  const cloudLayer = new PIXI.Container();
  const bgSprite = new PIXI.Sprite();
  const lampGlowLayer = new PIXI.Container();
  const entityLayer = new PIXI.Container();
  const weatherLayer = new PIXI.Graphics();
  const skyBg = new PIXI.Graphics();
  const uiTint = new PIXI.Graphics();
  const fogOverlay = new PIXI.Graphics();
  const paperOverlay = new PIXI.TilingSprite();

  // 轻量 2D 铭牌叠加层
  const labelCanvas = document.createElement('canvas');
  labelCanvas.id = 'scene-labels';
  labelCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
  canvas.after(labelCanvas);
  const lctx = labelCanvas.getContext('2d');

  const buildingSprites = new Map();
  const buildingTexPool = new Map();
  const treeTexPool = new Map();
  const personTexPool = new Map();
  const vehicleTexPool = new Map();
  const vehicleSprites = new Map();
  const personSprites = new Map();
  const treeSprites = [];
  const lampSprites = [];
  const lampGlows = [];
  const cloudSprites = [];
  let glowTex = null, lampTex = null;

  function getBuildingTexPair(arch, id) {
    const key = `${arch}_${id % 4}`;
    if (!buildingTexPool.has(key)) buildingTexPool.set(key, makeBuildingTextures(arch, id));
    return buildingTexPool.get(key);
  }

  function getPersonTex(p) {
    const top = p.look?.top || '#5d8aa8';
    const hair = p.look?.hair || '#3a2b24';
    const skin = p.look?.skin || '#f4cfb0';
    const k = `${top}_${hair}_${skin}`;
    if (!personTexPool.has(k)) personTexPool.set(k, makePersonTexture(top, hair, skin));
    return personTexPool.get(k);
  }

  function getVehicleTex(kind, idx) {
    const cols = ['#e66e5c', '#5d9bd5', '#f2c94c', '#72c79f', '#f5f2ea', '#9f82d8'];
    const col = kind === 'ambulance' ? '#fafafa' : kind === 'police' ? '#3a6a9c' : cols[idx % cols.length];
    const k = `${kind}_${col}`;
    if (!vehicleTexPool.has(k)) vehicleTexPool.set(k, makeVehicleTexture(kind, col));
    return vehicleTexPool.get(k);
  }

  function rebuildStaticScene(w, season) {
    const lk = JSON.stringify([season, B.length, w?.institutions?.length || 0, w?.plots?.length || 0, w?.skyIslands?.length || 0]);
    if (lk === lastLayoutKey) return;
    lastLayoutKey = lk;

    if (bgSprite.texture && bgSprite.texture !== PIXI.Texture.EMPTY) bgSprite.texture.destroy(true);
    bgSprite.texture = bakeIslandTexture(season);
    bgSprite.x = WORLD_X0; bgSprite.y = WORLD_Y0;
    bgSprite.width = WORLD_W; bgSprite.height = WORLD_H;

    for (const s of buildingSprites.values()) entityLayer.removeChild(s);
    buildingSprites.clear();
    for (const s of treeSprites) entityLayer.removeChild(s);
    treeSprites.length = 0;
    for (const s of lampSprites) entityLayer.removeChild(s);
    lampSprites.length = 0;
    for (const g of lampGlows) lampGlowLayer.removeChild(g);
    lampGlows.length = 0;

    for (const b of B) {
      if (!b) continue;
      const arch = b.arch || buildingArch(b);
      if (arch === 'outdoor') continue;
      const pair = getBuildingTexPair(arch, b.id || 0);
      const sp = new PIXI.Sprite(pair.off);
      sp.anchor.set(0.5, 198 / 240);
      sp.x = b.x; sp.y = b.y + 12;
      sp.scale.set(arch === 'hotel' || arch === 'hospital' ? 0.94 : arch === 'apartment' ? 0.88 : 0.84);
      sp.zIndex = b.y + 12;
      sp.userData = { id: b.id, arch, pair, lit: false };
      entityLayer.addChild(sp);
      buildingSprites.set(b.id, sp);
    }

    if (!glowTex) glowTex = makeGlowTexture();
    if (!lampTex) lampTex = makeLampTexture();
    const lampUsed = new Set();
    for (const rd of CURVED_ROADS) {
      if (rd.kind === 'bridge') continue;
      let acc = 120;
      for (let i = 1; i < rd.pts.length; i++) {
        const ax = rd.pts[i - 1][0], ay = rd.pts[i - 1][1];
        const bx = rd.pts[i][0], by = rd.pts[i][1];
        const seg = Math.hypot(bx - ax, by - ay);
        acc += seg;
        if (acc < 260) continue;
        acc = 0;
        const nx = -(by - ay) / (seg || 1), ny = (bx - ax) / (seg || 1);
        const side = i % 2 ? 1 : -1;
        const lx = Math.round(bx + nx * side * 38), ly = Math.round(by + ny * side * 38);
        const key = `${Math.round(lx / 140)},${Math.round(ly / 140)}`;
        if (lampUsed.has(key) || isInWater(lx, ly, 38) || !islandAt(lx, ly, 45)) continue;
        lampUsed.add(key);

        const lSp = new PIXI.Sprite(lampTex);
        lSp.anchor.set(0.5, 0.92);
        lSp.x = lx; lSp.y = ly; lSp.scale.set(0.76); lSp.zIndex = ly;
        entityLayer.addChild(lSp);
        lampSprites.push(lSp);

        const gSp = new PIXI.Sprite(glowTex);
        gSp.anchor.set(0.5, 0.5);
        gSp.x = lx; gSp.y = ly - 32; gSp.scale.set(1.8); gSp.alpha = 0;
        gSp.blendMode = 'add';
        lampGlowLayer.addChild(gSp);
        lampGlows.push(gSp);
      }
    }

    if (!treeTexPool.has(season)) {
      treeTexPool.set(season, [0, 1, 2, 3].map(v => makeTreeTexture(v, season)));
    }
    const tTex = treeTexPool.get(season);
    const clusters = [];
    for (let c = 0; c < 24; c++) {
      const a = hash01(c * 19 + 5) * Math.PI * 2;
      const r = 640 + hash01(c * 31 + 11) * 2380;
      clusters.push([Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.82]);
    }
    const placed = [];
    for (let k = 0; k < 620 && placed.length < 195; k++) {
      const cl = clusters[k % clusters.length];
      const ang = hash01(k * 29 + 3) * Math.PI * 2;
      const dist = (hash01(k * 37 + 7) ** 0.7) * 420;
      const tx = Math.round(cl[0] + Math.cos(ang) * dist);
      const ty = Math.round(cl[1] + Math.sin(ang) * dist);
      if (!islandAt(tx, ty, 90) || isInWater(tx, ty, 60)) continue;
      if (nearestRoadInfo(tx, ty).dist < 64) continue;
      if (B.some(b => b && Math.hypot(b.x - tx, b.y - ty) < 92)) continue;
      if (placed.some(p => Math.hypot(p[0] - tx, p[1] - ty) < 58)) continue;
      placed.push([tx, ty]);
      const sp = new PIXI.Sprite(tTex[k % tTex.length]);
      sp.anchor.set(0.5, 0.85);
      sp.x = tx; sp.y = ty;
      sp.scale.set(0.72 + hash01(k * 43) * 0.44);
      sp.zIndex = ty;
      entityLayer.addChild(sp);
      treeSprites.push(sp);
    }

    entityLayer.sortChildren();
  }

  // 初始化 PixiJS 8 WebGL2 应用
  (async () => {
    try {
      app = new PIXI.Application();
      await app.init({
        canvas,
        preference: 'webgl',
        antialias: true,
        resolution: Math.min(2, window.devicePixelRatio || 1),
        autoDensity: true,
        backgroundColor: 0x6cb8e8,
        resizeTo: canvas.parentElement || window,
      });
      if (disposed) return;

      paperOverlay.texture = makePaperTexture();
      paperOverlay.alpha = 0.08;
      paperOverlay.blendMode = 'multiply';

      entityLayer.sortableChildren = true;
      app.stage.addChild(skyBg, cloudLayer, world, weatherLayer, fogOverlay, uiTint, paperOverlay);
      world.addChild(bgSprite, lampGlowLayer, entityLayer);

      const cTex = makeCloudTexture();
      for (let i = 0; i < 18; i++) {
        const sp = new PIXI.Sprite(cTex);
        sp.anchor.set(0.5);
        sp.x = (hash01(i * 17) - 0.5) * 4800;
        sp.y = (hash01(i * 23) - 0.5) * 3200;
        sp.scale.set(1.4 + hash01(i * 31) * 2.1);
        sp.alpha = 0.65;
        cloudLayer.addChild(sp);
        cloudSprites.push({ sp, speed: 6 + hash01(i * 41) * 14 });
      }

      ready = true;
      app.ticker.add(renderFrame);
    } catch (err) {
      console.error('PixiJS 初始化失败:', err);
    }
  })();

  const drops = Array.from({ length: 160 }, (_, i) => ({
    x: hash01(i * 13 + 1), y: hash01(i * 17 + 3), sp: 0.7 + hash01(i * 29) * 0.6,
  }));

  function renderFrame() {
    if (!ready || !app) return;
    const w = get();
    const W = app.screen.width, H = app.screen.height;
    if (labelCanvas.width !== W || labelCanvas.height !== H) {
      labelCanvas.width = W; labelCanvas.height = H;
    }
    paperOverlay.width = W; paperOverlay.height = H;
    if (!w) return;

    const nowSec = performance.now() * 0.001;
    const season = seasonOf(w.t).index;
    rebuildStaticScene(w, season);

    const mins = ((w.t % 1440) + 1440) % 1440;
    const daySin = Math.sin(((mins - 330) / 840) * Math.PI);
    const dayFactor = mins < 330 || mins > 1170 ? 0 : Math.max(0, Math.min(1, daySin * 1.4));
    const isNight = dayFactor < 0.35;
    const wt = w.weather || 0;

    const skyTop = isNight ? 0x1a2846 : (wt === 3 || wt === 7) ? 0x5c6e80 : wt === 5 ? 0x9ab0bc : dayFactor < 0.65 ? 0xebaa82 : 0x74beef;
    skyBg.clear().rect(0, 0, W, H).fill(skyTop);

    uiTint.clear();
    if (dayFactor < 0.92) {
      uiTint.rect(0, 0, W, H).fill({ color: dayFactor < 0.4 ? 0x182540 : 0xe09662, alpha: (1 - dayFactor) * 0.38 });
    }

    for (const c of cloudSprites) {
      c.sp.x += c.speed * 0.03;
      if (c.sp.x > 2600) c.sp.x = -2600;
      c.sp.alpha = isNight ? 0.16 : wt === 5 ? 0.72 : 0.62;
    }
    cloudLayer.x = W / 2 - cx * 0.12 * scale;
    cloudLayer.y = H / 2 - cy * 0.12 * scale;

    if (follow != null && w.people[follow] && !w.people[follow].dead) {
      const fp = w.people[follow];
      const fb = fp.inside != null ? B[fp.inside] : fp;
      if (fb) { cx += (fb.x - cx) * 0.12; cy += (fb.y - cy) * 0.12; }
      if (tracker) { tracker.hidden = false; tracker.textContent = `◎ 跟随 ${fp.name} · ${fp.action || '漫步'}　×`; }
      if (cinemaWrap) cinemaWrap.hidden = false;
    } else {
      if (tracker) tracker.hidden = true;
      if (cinemaWrap) cinemaWrap.hidden = true;
    }

    world.x = W / 2 - cx * scale;
    world.y = H / 2 - cy * scale;
    world.scale.set(scale);

    // 严格按是否有人且天黑决定亮灯
    const occ = new Map();
    for (const p of w.people || []) if (!p.dead && p.inside != null) occ.set(p.inside, (occ.get(p.inside) || 0) + 1);
    for (const [bid, sp] of buildingSprites.entries()) {
      const shouldLit = isNight && (occ.get(bid) || 0) > 0;
      if (sp.userData.lit !== shouldLit) {
        sp.userData.lit = shouldLit;
        sp.texture = shouldLit ? sp.userData.pair.on : sp.userData.pair.off;
      }
    }

    const lampAlpha = isNight ? 0.76 : Math.max(0, (0.62 - dayFactor) * 1.1);
    for (const g of lampGlows) g.alpha = lampAlpha;

    // 精细手绘车辆精灵
    const activeCars = new Set();
    const allCars = [...(w.cars || []), w.car, w.rescue, w.rescue2].filter(Boolean);
    for (const [idx, cObj] of allCars.entries()) {
      const key = cObj === w.car ? 'police' : cObj === w.rescue ? 'amb1' : cObj === w.rescue2 ? 'amb2' : 'car' + idx;
      activeCars.add(key);
      let sp = vehicleSprites.get(key);
      if (!sp) {
        const kind = cObj === w.car ? 'police' : (cObj === w.rescue || cObj === w.rescue2) ? 'ambulance' : 'auto';
        sp = new PIXI.Sprite(getVehicleTex(kind, idx));
        sp.anchor.set(0.5);
        sp.scale.set(0.9);
        entityLayer.addChild(sp);
        vehicleSprites.set(key, sp);
      }
      const dx = cObj.x - (sp.userData?.px ?? cObj.x), dy = cObj.y - (sp.userData?.py ?? cObj.y);
      if (Math.hypot(dx, dy) > 0.2) sp.rotation = Math.atan2(dy, dx);
      sp.userData = { px: cObj.x, py: cObj.y };
      sp.x = cObj.x; sp.y = cObj.y; sp.zIndex = cObj.y + 6; sp.visible = true;
    }
    for (const [k, sp] of vehicleSprites.entries()) if (!activeCars.has(k)) sp.visible = false;

    // 精细手绘 Q 版居民精灵（带轻盈行走摇摆弹跳！）
    const aliveIds = new Set();
    for (const p of w.people || []) {
      if (p.dead || p.inside != null) continue;
      aliveIds.add(p.id);
      let sp = personSprites.get(p.id);
      if (!sp) {
        sp = new PIXI.Sprite(getPersonTex(p));
        sp.anchor.set(0.5, 48 / 56);
        sp.scale.set(0.86);
        entityLayer.addChild(sp);
        personSprites.set(p.id, sp);
      }
      const moving = !!p.path && !p.wait;
      sp.x = p.x;
      sp.y = p.y - (moving ? Math.abs(Math.sin(nowSec * 9 + p.id)) * 3.5 : 0);
      sp.rotation = moving ? Math.sin(nowSec * 9 + p.id) * 0.08 : 0;
      sp.zIndex = p.y + 5;
      sp.visible = true;
    }
    for (const [id, sp] of personSprites.entries()) if (!aliveIds.has(id)) sp.visible = false;

    // GPU 天气粒子
    weatherLayer.clear();
    fogOverlay.clear();
    if (wt === 2 || wt === 3 || wt === 7) {
      const n = wt === 2 ? 70 : 155;
      for (let i = 0; i < n; i++) {
        const d = drops[i];
        d.y = (d.y + 0.022 * d.sp * (wt === 2 ? 0.8 : 1.3)) % 1;
        d.x = (d.x - 0.005 * d.sp + 1) % 1;
        const px = d.x * W, py = d.y * H;
        weatherLayer.moveTo(px, py).lineTo(px - 5, py + 18).stroke({ color: 0xe6f4ff, width: 1.4, alpha: 0.45 });
      }
      if (wt === 7 && Math.sin(nowSec * 3.1) * Math.sin(nowSec * 9.7) > 0.96) {
        fogOverlay.rect(0, 0, W, H).fill({ color: 0xeaf4ff, alpha: 0.14 });
      }
    } else if (wt === 4) {
      for (const d of drops) {
        d.y = (d.y + 0.004 * d.sp) % 1;
        d.x = (d.x + Math.sin(nowSec + d.sp * 6) * 0.0008 + 1) % 1;
        weatherLayer.circle(d.x * W, d.y * H, 2.2 + d.sp * 1.4).fill({ color: 0xffffff, alpha: 0.80 });
      }
    } else if (wt === 8) {
      for (let i = 0; i < 90; i++) {
        const d = drops[i];
        d.y = (d.y + 0.028 * d.sp) % 1;
        weatherLayer.circle(d.x * W, d.y * H, 2.4).fill({ color: 0xeef8ff, alpha: 0.82 });
      }
    } else if (wt === 5) {
      fogOverlay.rect(0, 0, W, H).fill({ color: 0xe4ecee, alpha: 0.22 });
    }

    // 清晰暖米手绘铭牌叠加层
    lctx.clearRect(0, 0, W, H);
    if (labels) {
      lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
      if (scale < 0.26) {
        for (const isl of islands) {
          const sx = W / 2 + (isl.x - cx) * scale;
          const sy = H / 2 + (isl.y - cy) * scale - 24;
          if (sx < -60 || sx > W + 60 || sy < -30 || sy > H + 30) continue;
          lctx.font = '600 13px system-ui';
          const tw = lctx.measureText(isl.name).width + 20;
          lctx.fillStyle = 'rgba(255, 250, 238, 0.94)';
          lctx.strokeStyle = INK; lctx.lineWidth = 1.4;
          lctx.beginPath(); lctx.roundRect(sx - tw / 2, sy - 13, tw, 26, 13); lctx.fill(); lctx.stroke();
          lctx.fillStyle = '#364638'; lctx.fillText(isl.name, sx, sy);
        }
      } else {
        for (const b of B) {
          if (!b) continue;
          const arch = b.arch || buildingArch(b);
          const isGov = [1, 2, 8, 9, 50, 51, 52, 53, 54].includes(b.id);
          const isHome = arch === 'house' || arch === 'apartment';
          if (isGov && !layerOpts.gov) continue;
          if (isHome && !layerOpts.home) continue;
          if (!isGov && !isHome && b.id < baseCount && !layerOpts.base) continue;
          if (b.id >= baseCount && !layerOpts.npcShop) continue;

          const sx = W / 2 + (b.x - cx) * scale;
          const sy = H / 2 + (b.y - cy) * scale - (arch === 'apartment' ? 114 : arch === 'hotel' ? 108 : 74) * scale;
          if (sx < -80 || sx > W + 80 || sy < -30 || sy > H + 30) continue;

          const cap = homeCapacity(b);
          const capTag = cap > 0 && scale > 0.55 ? ` (${occ.get(b.id) || 0}/${cap})` : '';
          const txt = b.name + capTag;
          lctx.font = '600 11px system-ui';
          const tw = lctx.measureText(txt).width + 14;
          lctx.fillStyle = isGov ? '#e6eef7ee' : arch === 'bar' ? '#f7e4efee' : '#fffaf0ec';
          lctx.strokeStyle = isGov ? '#3b5978' : arch === 'bar' ? '#8c3d72' : INK_SOFT;
          lctx.lineWidth = 1.2;
          lctx.beginPath(); lctx.roundRect(sx - tw / 2, sy - 10, tw, 20, 8); lctx.fill(); lctx.stroke();
          lctx.fillStyle = '#363029'; lctx.fillText(txt, sx, sy);
        }
      }
      const pct = document.getElementById('percent');
      if (pct) pct.textContent = Math.round(scale * 100) + '%';
    }
  }

  // 鼠标拖拽平移 + 滚轮缩放 + 点击选中
  let dragging = false, moved = false, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', e => {
    dragging = true; moved = false; lx = e.clientX; ly = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    if (Math.hypot(dx, dy) > 3) moved = true;
    lx = e.clientX; ly = e.clientY;
    cx -= dx / scale; cy -= dy / scale;
    follow = null;
  });
  canvas.addEventListener('pointerup', e => {
    dragging = false;
    if (moved) return;
    const rect = canvas.getBoundingClientRect();
    const wx = cx + (e.clientX - rect.left - rect.width / 2) / scale;
    const wy = cy + (e.clientY - rect.top - rect.height / 2) / scale;
    const w = get();
    if (!w) return;
    const hitP = (w.people || []).find(p => !p.dead && p.inside == null && Math.hypot(p.x - wx, p.y - wy) < 28 / Math.max(0.4, scale));
    if (hitP) { select('person', hitP.id); return; }
    for (const rt of w.routes || []) {
      const st = (rt.stops || []).find(s => Math.hypot(s.x - wx, s.y - wy) < 60);
      if (st) { select('stop', st.id); return; }
    }
    const hitB = B.find(b => b && Math.hypot(b.x - wx, b.y - wy) < 76);
    if (hitB) select('room', hitB.id);
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    scale = Math.max(0.11, Math.min(2.2, scale * (e.deltaY < 0 ? 1.14 : 1 / 1.14)));
  }, { passive: false });

  return {
    draw() {},
    focus(id) { const b = B[id]; if (b) { cx = b.x; cy = b.y; scale = Math.max(scale, 0.72); follow = null; } },
    flyTo(x, y, z = 0.75) { cx = x; cy = y; scale = Math.max(0.12, Math.min(2.0, z)); follow = null; },
    locate(id) { follow = id; scale = Math.max(scale, 0.85); },
    stop() { follow = null; },
    home() { cx = 0; cy = 120; scale = 0.20; follow = null; },
    zoom(f) { scale = Math.max(0.11, Math.min(2.2, scale * f)); },
    toggle() { labels = !labels; return labels; },
    rotate() { angle = (angle + Math.PI / 4) % (Math.PI * 2); },
    cyclePitch() {},
    mode() { return true; },
    cinema() { const w = get(); const a = (w?.people || []).find(p => !p.dead); if (a) follow = a.id; },
    cinemaNext() {},
    cinemaHold() {},
    setCity() {},
    enterPOV() {},
    exitPOV() {},
    povState: () => null,
    getLayers: () => ({ ...layerOpts }),
    setLayers(patch) { Object.assign(layerOpts, patch); },
    destroy() { disposed = true; app?.destroy(true); },
  };
}
