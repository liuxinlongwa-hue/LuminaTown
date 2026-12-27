import {lookFrame} from './resident.mjs'

const TAU = 2 * Math.PI;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const mix = (a, b, n) => a + (b - a) * n;

export function actor(pen, p, x, y, yaw, pose, t, weather, base=0, prevPose=pose, prevTime=t, blend=1, walkPhase=null) {
  const {age,child,elder,size:body,width,skin,hair,top,pants,shoes,style,accessory}=lookFrame(p);
  const size=body*(p.inside==null?1.32:1)
  const little=clamp((12-age)/12,0,1), senior=clamp((age-60)/25,0,1), mood=clamp(p.mood??50,0,100);
  const sad=clamp(((p.emotions?.悲痛||0)>=30?.8:(30-mood)/30),0,1);
  const happy=clamp(((p.emotions?.欣喜||0)>=40?.7:(mood-70)/30),0,1);
  const pregnant=!!p.pregnancy;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const point = ([u, v, z]) => [x + size * (u * c - v * s), y + size * (u * s + v * c), base + z * size];
  const ball = (at, rx, ry, rz, color) => pen.ball(...point(at), rx * size, ry * size, rz * size, color);
  const rod = (a, b, r, color) => pen.rod(...point(a), ...point(b), r * size, color);
  const box = (at, w, d, h, color, turn = 0) => pen.box(...point(at), w * size, d * size, h * size, color, yaw + turn);

  const job = p.wear==='制服'?p.job: '';
  const fishing = ['cast', 'wait', 'reel', 'catch'].includes(pose);
  const umbrella = age >= 3 && [2, 3, 7].includes(weather) && !['sit', 'lie', 'sleep', 'eat', 'drink', 'cook', 'fish', 'ride'].includes(pose);

  // 👶 婴儿专属 3D 表现（0~2 岁）：外出/睡觉自动坐进 3D 婴儿车，居家清醒时趴地爬行，彻底告别“缩小版成年人”！
  if (age < 2) {
    const isGirl = p.sex === '女';
    const theme = isGirl ? '#f4a8c0' : '#7ec2e8';
    const themeDark = isGirl ? '#d8829d' : '#589ec6';
    const inStroller = pose === 'walk' || pose === 'run' || pose === 'sleep' || pose === 'lie' || p.inside == null;
    if (inStroller) {
      // 柔和贴地阴影
      pen.ball(x, y, base + 0.14, 5.2, 6.2, 0.08, '#46543d');
      const pt = ([u, v, z]) => [x + (u * c - v * s), y + (u * s + v * c), base + z];
      const rock = (pose === 'walk' || pose === 'run') ? Math.sin(t * 7) * 0.25 : 0;
      // 4 个小车轮 + 金属底架
      for (const sx of [-2.8, 2.8]) {
        for (const sy of [-3.4, 3.4]) {
          pen.ball(...pt([sx, sy, 1.35]), 1.15, 1.35, 1.35, '#2e3338');
          pen.ball(...pt([sx, sy, 1.35]), 0.48, 0.55, 0.55, '#d8dde2');
        }
        pen.rod(...pt([sx, -3.4, 1.5]), ...pt([sx, 3.4, 4.6 + rock]), 0.32, '#e8e4dc');
        pen.rod(...pt([sx, 3.4, 1.5]), ...pt([sx, -3.4, 4.6 + rock]), 0.32, '#e8e4dc');
      }
      // 车篮与软垫
      pen.box(...pt([0, 0, 5.4 + rock]), 6.2, 8.6, 3.1, theme, yaw);
      pen.box(...pt([0, 0.3, 6.6 + rock]), 5.2, 7.2, 1.1, '#fff6e6', yaw);
      // 半圆折叠遮阳篷（后侧）
      pen.ball(...pt([0, -2.2, 8.0 + rock]), 3.3, 2.8, 2.6, themeDark);
      // 推手把（后上方）
      for (const sx of [-2.6, 2.6]) pen.rod(...pt([sx, -3.8, 5.8 + rock]), ...pt([sx, -5.8, 9.8 + rock]), 0.32, '#dcd8d0');
      pen.rod(...pt([-2.7, -5.8, 9.8 + rock]), ...pt([2.7, -5.8, 9.8 + rock]), 0.42, '#4a4542');
      // 躺在小被子里的圆滚滚婴儿小脑袋
      pen.ball(...pt([0, 1.6, 7.5 + rock]), 1.95, 1.85, 1.85, skin);
      pen.ball(...pt([0, 1.3, 8.4 + rock]), 1.85, 1.75, 1.05, theme); // 小睡帽
      const sleeping = pose === 'sleep' || pose === 'lie' || /睡/.test(p.action || '');
      for (const sx of [-0.65, 0.65]) pen.ball(...pt([sx, 3.15, 7.7 + rock]), 0.18, 0.12, sleeping ? 0.05 : 0.18, '#302529');
      pen.ball(...pt([0, 3.32, 7.2 + rock]), 0.32, 0.24, 0.24, '#ff9fb8'); // 小奶嘴
      return;
    }
    // 室内清醒：趴在地垫上可爱爬行！
    pen.ball(x, y, base + 0.12, 3.6, 4.4, 0.06, '#46543d');
    const pt = ([u, v, z]) => [x + (u * c - v * s), y + (u * s + v * c), base + z];
    const crawl = Math.sin(t * 5.2);
    // 水平爬服小身子
    pen.ball(...pt([0, -0.4, 2.0]), 1.75, 2.85, 1.55, theme);
    pen.ball(...pt([0, -2.4, 1.9]), 1.45, 1.35, 1.35, '#fff6e8'); // 小纸尿裤屁股
    // 抬起张望的大圆脑袋 + 小奶嘴
    pen.ball(...pt([0, 2.5, 3.35 + Math.abs(crawl) * 0.2]), 1.95, 1.85, 1.9, skin);
    pen.ball(...pt([0, 2.2, 4.45 + Math.abs(crawl) * 0.2]), 1.75, 1.65, 0.9, hair);
    for (const sx of [-0.65, 0.65]) pen.ball(...pt([sx, 4.1, 3.55]), 0.2, 0.12, 0.2, '#302529');
    pen.ball(...pt([0, 4.25, 3.0]), 0.32, 0.25, 0.25, '#ff9fb8');
    // 交替爬动的四只小手小脚
    for (const [sx, ph] of [[-1.55, crawl], [1.55, -crawl]]) {
      pen.rod(...pt([sx, 1.1, 1.8]), ...pt([sx * 1.15, 1.8 + ph * 1.1, 0.55]), 0.55, skin);
      pen.rod(...pt([sx * 0.9, -2.0, 1.6]), ...pt([sx * 1.1, -2.6 - ph * 1.1, 0.55]), 0.58, themeDark);
    }
    return;
  }

  // 人物柔和接地阴影，消除 3D 街道行走时的漂浮感
  if (!['sleep', 'lie', 'faint'].includes(pose)) {
    pen.ball(x, y, base + 0.14, 4.4 * size, 3.6 * size, 0.08, '#46543d');
  }

  // 每种姿势先只算出姿态量，换姿势时再和上一姿势做短暂缓动，避免硬跳。
  function poseState(name, at) {
    const syncPhase = walkPhase != null && (name === 'walk' || name === 'run');
    const phase = syncPhase ? walkPhase : at * (name === 'run' ? 13 : 8) * (1 + child * .25 - elder * .28);
    const stride = Math.sin(phase);
    let hipZ = 11.2, pitch = elder * .14 + sad * .12 - (pregnant ? .05 : 0), lift = 0, hipY = 0;
    let feet = [[0, 0], [0, 0]], knees = null;
    let hands = [[-3.35, .05, 11.7], [3.35, .05, 11.7]];
    if (pregnant && (name === 'idle' || name === 'walk')) {
      hands[0] = [-1.9, 2.2, 11.2]; hands[1] = [1.9, 2.2, 11.2];
    }
    switch (name) {
      case 'walk': {
        const span = 2.7 * (1 - senior * .28 - (pregnant ? .22 : 0) + happy * .12 - sad * .15), kick = 1.3 + little * .8 + happy * .35;
        feet = [[stride * span, Math.max(0, stride) * kick], [-stride * span, Math.max(0, -stride) * kick]];
        if (!pregnant) {
          hands[0][1] = -stride * 2 * (1 - senior * .5 - sad * .35); hands[1][1] = stride * 2 * (1 - senior * .5 - sad * .35);
          hands[0][2] += little * 1.2; hands[1][2] += little * 1.2;
        }
        hipZ += (.25 + little * .32 + happy * .18) * Math.abs(stride);
        hipY += little * Math.sin(phase) * .35;
        break;
      }
      case 'run': pitch += .23; feet = [[stride * 4, Math.max(0, -Math.cos(phase)) * (3 + little * 1.4)], [-stride * 4, Math.max(0, Math.cos(phase)) * (3 + little * 1.4)]]; hands = [[-3.3 - little * .7, 1 - stride * 3, 15 + little * 1.5], [3.3 + little * .7, 1 + stride * 3, 15 + little * 1.5]]; lift = (.8 + little * .8) * Math.abs(stride); break;
      case 'jump': lift = (4.2 + child * 1.7) * Math.abs(Math.sin(at * 4)); feet = [[1, .4], [-1, 1.1]]; hands = [[-4.1, .6, 20 + lift * .5], [4.1, .6, 20 + lift * .5]]; break;
      case 'kick': { const kick = Math.sin(clamp(at / .72, 0, 1) * Math.PI); feet[1] = [kick * 7, kick * 4]; pitch -= kick * .18; hands = [[-4.5, 2, 14], [4.2, -2, 14]]; break; }
      case 'swing': { const sweep = Math.sin(at * 5); hands = [[sweep * 3 - .6, 4, 16], [sweep * 3 + .6, 4, 17]]; pitch += .13; break; }
      case 'sit': hipZ = 5.8; feet = [[5.5, 0], [5.5, 0]]; knees = [[4.3, 5.8], [4.3, 5.8]]; hands = [[-2.1, 3.5, 7.2], [2.1, 3.5, 7.2]]; break;
      case 'talk': hands[1] = [3.7, 2.7 + Math.sin(at * 5), 15 + Math.cos(at * 5)]; break;
      case 'wave': hands[1] = [4.3 + Math.sin(at * 9) * 1.15, .6, 23]; break;
      case 'pray': hands = [[-.45, 3, 17.4], [.45, 3, 17.4]]; pitch += .12; break;
      case 'bow': { const bow = Math.sin(clamp(at / 1.4, 0, 1) * Math.PI); pitch += bow * 1.22; hands = [[-1.4, 1.5 + bow * 3, 13 - bow * 3], [1.4, 1.5 + bow * 3, 13 - bow * 3]]; break; }
      case 'kneel': { const down = clamp((at - .25) / .9, 0, 1); hipZ = 5.4; pitch = mix(.18, 1.76, down * down * (3 - 2 * down)); feet = [[-3.2, 0], [-3.2, 0]]; knees = [[2.7, 1.25], [2.7, 1.25]]; hands = [[-2.9, mix(2.7, 8.3, down), mix(10, 1.4, down)], [2.9, mix(2.7, 8.3, down), mix(10, 1.4, down)]]; break; }
      case 'flower': pitch += .45; hands = [[-2.5, 3.6, 12], [.9, 5, 12.8]]; break;
      case 'cast': { const cast = clamp(at / .8, 0, 1); hands[1] = [2.9, mix(-1, 3.7, cast), mix(20, 15.5, cast)]; break; }
      case 'wait': hands[1] = [2.9, 3.2, 15]; break;
      case 'reel': hands = [[1, 3.3 + .55 * Math.cos(at * 10), 14.2 + .55 * Math.sin(at * 10)], [2.8, 3.4, 15.4]]; break;
      case 'catch': hands = [[.5, 3.2, 16], [2.8, 2.1, 19.8]]; break;
      case 'eat': hands[1] = [1.1, 2.8, 16 + 4 * Math.max(0, Math.sin(at * 3))]; break;
      case 'sleep': hipZ = 2.2; pitch = -Math.PI / 2; feet = [[8.5, 0], [8.9, 0]]; hands = [[-2.8, -6, 2], [2.8, -5, 2]]; break;
      case 'faint': hipZ = 1.8; pitch = -Math.PI / 2; feet = [[8.5, 0], [8.9, 0]]; hands = [[-4.2, -1.5, 4], [3.8, 1.2, 3.5]]; break;
      case 'read': pitch += .16; hands = [[-1.5, 3.8, 15.6], [1.5, 3.8, 15.6]]; break;
      case 'work': pitch += .33; hands = [[-1.9, 4.3, 12.7], [2, 4.3, 13 + 2.3 * Math.abs(Math.sin(at * 5))]]; break;
      case 'stretch': hands = [[-4.3, .5, 25], [4.3, .5, 25]]; break;
      case 'cry': pitch += .3; hands = [[-1.35, 5, 20.7], [1.35, 5, 20.7]]; break;
      case 'drink': pitch += .05; hands[1] = [1.15, 2.75, 15.5 + 2.6 * Math.max(0, Math.sin(at * 2.4))]; break;
      case 'cook': pitch += .28; hands = [[-1.9, 4.2, 12.4], [2, 4.2, 13 + 2 * Math.abs(Math.sin(at * 6))]]; break;
      case 'write': pitch += .22; hands = [[-1.6, 4, 15.5], [1.45, 4, 15.5 + .35 * Math.sin(at * 12)]]; break;
      case 'draw': pitch += .12; hands = [[-1.8, 4, 14.5], [2.2, 4.2, 15.4 + 1.2 * Math.sin(at * 3.4)]]; break;
      case 'tai': { const u = at * 1.7; hands = [[-2.9 + 1.5 * Math.sin(u), 3.1, 15.5 + 1.4 * Math.cos(u)], [2.9 + 1.5 * Math.sin(u), 3.1, 15.5 - 1.4 * Math.cos(u)]]; hipY += Math.sin(u * .5) * .7; hipZ += .3; pitch += .1; break; }
      case 'sing': hands = [[-1.9, 3.1, 15.6], [1.9, 3.1, 15.6]]; pitch -= .08; break;
      case 'dance': { const u = at * 4.2; hipY += Math.sin(u) * .8; hipZ += Math.abs(Math.sin(u)) * .8; hands = [[-4.2 + .8 * Math.sin(u), 1.4, 20 + Math.cos(u) * 1.6], [4.2 - .8 * Math.sin(u), 1.4, 20 - Math.cos(u) * 1.6]]; pitch += .04; break; }
      case 'clap': hands = [[-.55 + .45 * Math.sin(at * 13), 3.3, 15.5], [.55 - .45 * Math.sin(at * 13), 3.3, 15.5]]; break;
      case 'look': hands[1] = [1.15, 3.1, 19.1]; pitch -= .08; break;
      case 'think': hands[1] = [1.45, 2.8, 16.4]; pitch += .13; break;
      case 'wash': pitch += .1; hands = [[-1.25 + .8 * Math.sin(at * 5), 3.8, 14.5 + .35 * Math.cos(at * 5)], [1.25 + .8 * Math.sin(at * 5), 3.8, 14.5 - .35 * Math.cos(at * 5)]]; break;
      case 'yawn': pitch -= .1; hands = [[-3.8, 1.8, 20 + Math.sin(at * 2) * .6], [3.8, 1.8, 20 + Math.sin(at * 2) * .6]]; break;
      case 'music': pitch += .08; hands = [[-1.6, 3.1, 15.6], [2.6, 1.2 + Math.sin(at * 7) * .6, 15.2]]; break;
      case 'sweep': { const u = Math.sin(at * 4.5); pitch += .18; hands = [[-1.2 + u * 1.7, 3.4, 12.7], [1.8 + u * 1.7, 3.4, 12.7]]; break; }
      case 'mop': { const u = Math.sin(at * 3); pitch += .3; hipY += u * .6; hands = [[-1.8 + u * 2, 2.3, 12.1], [2 + u * 2, 2.3, 12.1]]; break; }
      case 'knit': hands = [[-1.4, .8 + Math.sin(at * 7) * .25, 14.8], [1.4, .8 - Math.sin(at * 7) * .25, 14.8]]; pitch += .08; break;
      case 'sew': pitch += .2; hands = [[-1.3, 3.6, 14.5], [1.6, 3.2 + Math.sin(at * 9) * .3, 13.5]]; break;
      case 'garden': pitch += .5; hands = [[-1.8, 2.6, 8.8 + Math.sin(at * 4) * .5], [1.8, 2.6, 8.8 - Math.sin(at * 4) * .5]]; break;
      case 'harvest': pitch += .65; hands = [[-1.8, 2.1, 7.9], [1.8, 2.1, 7.5 + Math.sin(at * 3) * .5]]; break;
      case 'chop': { const u = Math.max(0, Math.sin(at * 5)); hands = [[-3.4, .5, 13], [4.6, u * 1.8, 20 - 8 * u]]; break; }
      case 'saw': { const u = Math.sin(at * 7); hands = [[-1.2, 3.5 + u * .6, 13.5 + u], [1.4, 3.5 - u * .6, 13.5 + u]]; break; }
      case 'hammer': { const u = Math.max(0, Math.sin(at * 6)); hands[1] = [4, u * 2.5, 20 - 9 * u]; break; }
      case 'lift': { const u = Math.sin(at * 5); hands = [[-2.7, 2.4, 22 + u * 1.5], [2.7, 2.4, 22 + u * 1.5]]; hipZ += u * .6; break; }
      case 'squat': { const u = .5 + .5 * Math.sin(at * 4); hipZ -= 2 + u * .8; pitch += .22; feet = [[1.4, 0], [1.4, 0]]; knees = [[1.5, 6.5], [1.5, 6.5]]; hands = [[-2.5, 3.8, 13.5], [2.5, 3.8, 13.5]]; break; }
      case 'yoga': { const u = Math.sin(at * 1.3) * .5; hipZ += u; hands = [[-.5, 3.4, 20], [.5, 3.4, 20]]; feet = [[0, 3.4], [0, 0]]; knees = [[0, 7], [0, 5]]; pitch += .06; break; }
      case 'shrug': hands = [[-5.4, 2.2, 14.2], [5.4, 2.2, 14.2]]; pitch -= .03; break;
      case 'point': hands[1] = [2.2, 5, 16.4]; break;
      case 'cheer': { const u = Math.abs(Math.sin(at * 4)); lift = u * 1.2; hands = [[-4.4, .3, 23 + u * 2], [4.4, .3, 23 + u * 2]]; break; }
      case 'laugh': { const u = Math.abs(Math.sin(at * 7)); pitch += .16 + u * .05; hipZ += u * .5; hands = [[-1.9, 3.7, 12.4], [1.9, 3.7, 12.4]]; break; }
      case 'hug': hands = [[-4.4, 3.4, 15.5], [4.4, 3.4, 15.5]]; pitch += .08; break;
      case 'highfive': hands[1] = [4.6, .7, 24]; hands[0] = [-1.9, 1.8, 14]; break;
      case 'salute': hands[1] = [1.6, 3.2, 20.8]; break;
      case 'listen': hands[1] = [2.1, 3.4, 18]; pitch += .08; break;
      case 'whistle': hands[1] = [1.2, 2.8, 16.1]; break;
      case 'sneeze': { const u = Math.abs(Math.sin(at * 6)); pitch += .25 + u * .18; hipZ -= u * .6; hands = [[-1.2, 2.8, 16.1], [1.2, 2.8, 16.1]]; break; }
      case 'cough': { const u = Math.abs(Math.sin(at * 5)); pitch += .12 + u * .05; hands[1] = [1.1, 2.8, 15.8 + u * .3]; break; }
      case 'shiver': { const u = Math.sin(at * 30) * .15; pitch += .14; hands = [[-1.5 + u, 3.6, 13.7], [1.5 - u, 3.6, 13.7]]; hipY += u; break; }
      case 'photo': hands = [[-.75, 3.2, 18.3], [.75, 3.2, 18.3]]; pitch += .03; break;
      case 'shake': { const u = Math.sin(at * 16); hands = [[-1.25, 3.7 + u * .3, 15 - u * .5], [1.25, 3.7 - u * .3, 15 + u * .5]]; pitch += .05; break; }
    }
    if (name === 'idle' && little > .2) hipZ += .3 * little * Math.abs(Math.sin(at * 3.1));
    return {hipZ, pitch, lift, hipY, feet, knees, hands};
  }
  const next = poseState(pose, t);
  let hipZ = next.hipZ, pitch = next.pitch, lift = next.lift, hipY = next.hipY;
  let feet = next.feet, knees = next.knees, hands = next.hands;
  if (blend < 1 && prevPose !== pose) {
    const prev = poseState(prevPose, prevTime), u = clamp(blend, 0, 1), e = u * u * (3 - 2 * u);
    const fullKnees = (state, name) => state.knees ?? [0, 1].map(i => [
      mix(state.hipY, state.feet[i][0], .54) + (name === 'sleep' ? 0 : 1),
      mix(state.hipZ, state.feet[i][1] + .75, .52),
    ]);
    const pk = fullKnees(prev, prevPose), nk = fullKnees(next, pose);
    hipZ = mix(prev.hipZ, hipZ, e); pitch = mix(prev.pitch, pitch, e); lift = mix(prev.lift, lift, e); hipY = mix(prev.hipY, hipY, e);
    feet = feet.map((f, i) => [mix(prev.feet[i][0], f[0], e), mix(prev.feet[i][1], f[1], e)]);
    knees = nk.map((k, i) => [mix(pk[i][0], k[0], e), mix(pk[i][1], k[1], e)]);
    hands = hands.map((h, i) => h.map((v, j) => mix(prev.hands[i][j], v, e)));
  }

  if (umbrella) hands[fishing ? 0 : 1] = [fishing ? -3.15 : 3.15, 2.1, 17];
  // 幼儿比成人更爱蹦跶，老人步幅更短并拄拐；蹲、跪、钓鱼等离地姿势不拿拐杖。
  if (age >= 65 && !umbrella && !fishing && (pose === 'walk' || pose === 'idle')) {
    const grip = hands[1];
    rod(grip, [grip[0] + 1.05, grip[1] + .55, 0], .28, '#6c5032');
    ball([grip[0] - .05, grip[1] + .05, grip[2] + .25], .6, .6, .3, '#82603b');
  }
  const length = 8.8 - child * .6;
  const torso = (u, v, z) => [u, hipY + v * Math.cos(pitch) + z * Math.sin(pitch), hipZ + lift + z * Math.cos(pitch) - v * Math.sin(pitch)];
  const neck = torso(0, 0, length);
  const head = (u, v, z) => torso(u, v, length + 2.55 + z);
  const shoulder = 2.88 * width;
  rod(torso(0, 0, .5), torso(0, 0, length - 1.1), 2.45 * width, top);
  ball(torso(0, 0, 1.25), 2.55 * width, 1.75, 1.85, pants);
  if (p.sex === '女' && accessory === 5) ball(torso(0, 0, -.55), 3.05 * width, 2, 2.65, top);
  if (/厨|烘焙|屠|木匠/.test(job)) rod(torso(0, 1.65, 1), torso(0, 1.65, 5.6), 1.28, '#ece0c9');
  // 幼童可爱围兜 / 小学生可爱彩色小书包
  if (age >= 2 && age < 6) ball(torso(0, 2.05, length - 2.4), 1.55 * width, 0.65, 1.75, '#fff5dc');
  if (age >= 6 && age < 14) box(torso(0, -2.35, 4.4), 3.6, 1.9, 4.4, p.sex === '女' ? '#e87c9e' : '#4d8bc9');
  if (accessory === 3 || /邮|旅/.test(job)) ball(torso(0, -2.05, 4.5), 2.1, 1.15, 2.55, '#946348');
  if (accessory === 4) {
    ball(torso(0, 0, length - .15), 2.95 * width, 2.24, 1.15, '#e5d7bb');
    box(torso(1.65 * width, 2.2 * width, length - 3), 1.45, .5, 3.4, '#e5d7bb');
  }
  if (accessory === 9) {
    for (const side of [-1, 1]) rod(torso(side * 1.62 * width, 2.35 * width, length - .3), torso(0, 2.42 * width, length - 3.2), .095, '#e1a851');
    ball(torso(0, 2.42 * width, length - 3.2), .38, .18, .46, '#e1a851');
  }

  for (let i = 0; i < 2; i++) {
    const side = i * 2 - 1;
    const foot = [side * 1.28 * width, feet[i][0], .75 + feet[i][1] + lift];
    const knee = [foot[0], knees?.[i][0] ?? mix(hipY, foot[1], .54) + (pose === 'sleep' ? 0 : 1), (knees?.[i][1] ?? mix(hipZ, foot[2] - lift, .52)) + lift];
    rod([foot[0], hipY, hipZ + lift + .35], knee, 1.02 * width, pants);
    rod(knee, foot, .82 * width, pants);
    box([foot[0], foot[1] + .63, foot[2] - .13], 1.85 * width, 3, 1.23, shoes, side * -.08);
    const joint = torso(side * shoulder, 0, length - 1.45);
    const hand = [hands[i][0] + side * (width - 1), hands[i][1], hands[i][2] + lift];
    const elbow = [mix(joint[0], hand[0], .52) + side * .48, mix(joint[1], hand[1], .48) - .72, mix(joint[2], hand[2], .5) - .9];
    rod(joint, elbow, .89, top);
    rod(elbow, hand, .63, skin);
    ball(hand, .7, .64, .76, skin);
  }

  // 真实手持工具渲染：伐木挥斧（chop）带木柄钢刃斧，崖边采石（hammer）带矿工铁镐！
  if (pose === 'chop') {
    const h = hands[1];
    rod(h, [h[0] + 0.8, h[1] + 5.8, h[2] + 3.8], 0.42, '#7d5232');
    box([h[0] + 0.9, h[1] + 5.6, h[2] + 3.5], 0.7, 2.8, 2.2, '#cfd6de', 0.2);
  } else if (pose === 'hammer') {
    const h = hands[1];
    rod(h, [h[0] + 0.6, h[1] + 5.4, h[2] + 3.6], 0.40, '#6e492e');
    rod([h[0] - 2.2, h[1] + 5.4, h[2] + 3.6], [h[0] + 3.4, h[1] + 5.4, h[2] + 3.6], 0.55, '#59636e');
  }

  const headWidth = 2.55 + child * .5;
  rod(neck, head(0, 0, -.85), 1.05, skin);
  ball(head(0, 0, 0), headWidth, 2.24, 2.65 + child * .18, skin);
  ball(head(0, 2.19, -.37), .36, .39, .4, skin);
  for (const side of [-1, 1]) {
    const eye = head(side * .88, 2.06, .31);
    ball(head(side * headWidth, 0, -.4), .41, .55, .66, skin);
    ball(eye, .23, .15, pose === 'sleep' ? .055 : .22, '#302529');
    if (accessory === 1 || accessory === 7) box(head(side * .88, 2.18, .31), 1.19, .18, .09, '#483a33');
    box(head(side * .88, 2.16, .82), 1.04, .2, .16, age>=63?hair:'#241b18');
  }
  if (accessory === 1 || accessory === 7) rod(head(-.31, 2.23, .37), head(.31, 2.23, .37), .075, '#483a33');
  if (accessory === 8) for (const side of [-1, 1]) ball(head(side * (headWidth + .18), .2, -.95), .27, .27, .36, '#e1a851');
  const openMouth = pose === 'cry' || pose === 'talk' || pose === 'sing' || pose === 'yawn' || pose === 'laugh' || pose === 'cough' || pose === 'sneeze' || pose === 'whistle' || pose === 'cheer';
  ball(head(0, 2.02, -.97), .46, .12, openMouth ? .22 : .08 + .04 * (mood > 0), '#874e48');
  if (!openMouth && (mood >= 65 || mood < 35)) for (const side of [-1, 1]) ball(head(side * .42, 2.01, -.95 + (mood >= 65 ? .17 : -.17)), .16, .1, .18, '#874e48');
  const crown = Math.floor(style / 6), fringe = style % 6;
  ball(head(0, -.42, 1.37), headWidth + .08, 2.07, crown === 0 ? 1.35 : 1.65, hair);
  // 同一发长用不同刘海轮廓区分，整头只增加少量几何。
  for (let i = 0; i < (fringe === 0 ? 0 : fringe === 5 ? 4 : 3); i++) {
    const offset = i - 1;
    ball(head(offset * .82 + (fringe === 2 ? .37 : 0), 1.55, 1.54 + (fringe === 4 ? Math.abs(offset) * .45 : offset * (fringe === 1 ? -.22 : .17))), fringe === 3 ? .69 : .51, .67, fringe === 5 ? .48 : .77, hair);
  }
  if (crown === 1) ball(head(0, -1.45, -.48), headWidth, .99, 2.02, hair);
  if (crown === 2) ball(head((fringe - 2.5) * .3, -2, 1.65 + .24 * fringe), 1.15, .98, 1.13, hair);
  if (crown === 3) for (const side of [-1, 1]) ball(head(side * (headWidth - .35), -1.12, -.99 - .25 * fringe), .71, .94, 1.59 + .13 * fringe, hair);
  if (accessory === 2) ball(head(.9, 1.45, 2.33), .58, .25, .16, '#e1a851');
  if (/警|农|渔|厨/.test(job) || accessory === 6) {
    box(head(0, .17, 2.48), headWidth * 2.28, 4.7, .23, /厨/.test(job) ? '#f2e9db' : '#685341');
    ball(head(0, -.16, 2.88), headWidth * .8, 1.77, /厨/.test(job) ? 1.26 : .65, /厨/.test(job) ? '#f2e9db' : '#987650');
  }

  if(p.wear==='钓鱼马甲'){
    box(torso(0,2.1,4.9),5.3,.5,4.6,'#686a38')
    for(let k of [-1,1])box(torso(1.6*k,2.6,3.9),1.9,.7,1.8,'#aaa06c')
    ball(head(0,0,2),4.6,4.6,.38,'#d3b573')
    ball(head(0,0,2.6),2.6,2.6,1,'#c8a561')
  }
  if (umbrella) {
    const UMBRELLA_PALETTE = [
      '#f2c94c', '#56ccf2', '#6fcf97', '#eb6f70', '#f5efe6',
      '#7fa6c9', '#9bc57c', '#d98a54', '#a78bfa', '#3d5a80',
    ];
    const umbCol = UMBRELLA_PALETTE[(p.id | 0) % UMBRELLA_PALETTE.length];
    const i = fishing ? 0 : 1;
    const grip = [hands[i][0] + (i * 2 - 1) * (width - 1), hands[i][1], hands[i][2] + lift];
    rod(grip, [grip[0], 1.1, 31.2], .16, '#45434b');
    ball([grip[0], 1.1, 29.35], 6.85, 6.85, 2.05, umbCol);
    ball([grip[0], 1.1, 31.5], .42, .42, .65, '#d8dee4'); // 金属伞尖
    for (let k = 0; k < 6; k++) {
      const angle = k * TAU / 6;
      rod([grip[0], 1.1, 30.25], [grip[0] + Math.cos(angle) * 6.3, 1.1 + Math.sin(angle) * 6.3, 28.88], .075, '#4b5563');
    }
  }
  if (fishing) {
    const grip = [hands[1][0] + width - 1, hands[1][1], hands[1][2]];
    const tip = [grip[0] * .58, pose === 'cast' ? mix(-4, 17, clamp(t / .8, 0, 1)) : pose === 'catch' ? 10 : 16, pose === 'catch' ? 28 : 18 + Math.sin(t * 3) * .45];
    const end = [tip[0], pose === 'catch' ? 8 : pose === 'reel' ? mix(21, 10, clamp(t / 2, 0, 1)) : 21, pose === 'catch' ? 11 + Math.sin(t * 8) * .45 : .38 + .12 * Math.sin(t * 4)];
    const bend = [mix(grip[0], tip[0], .6), mix(grip[1], tip[1], .58), mix(grip[2], tip[2], .65) + 1.35];
    rod(grip, bend, .23, '#8f663d');
    rod(bend, tip, .20, '#b99262');
    rod(tip, end, .09, '#cbd5d5');
    ball(end, .34, .34, .48, '#e46b4d');
    if (pose === 'catch') {
      ball([end[0], end[1], end[2] - 1.15], .55, .43, 1.12, '#779da2');
      rod([end[0], end[1], end[2] - 1.8], [end[0] + Math.sin(t * 12) * .68, end[1], end[2] - 2.55], .25, '#56767f');
    } else if (pose !== 'cast' || t >= .8) {
      const radius = .6 + (t * 1.35 % 1) * 1.9;
      for (let i = 0; i < 6; i++) {
        const angle = i * TAU / 6;
        rod([end[0] + radius * Math.cos(angle), end[1] + radius * Math.sin(angle), .39], [end[0] + radius * Math.cos(angle + .62), end[1] + radius * Math.sin(angle + .62), .39], .12, '#d0f7ff');
      }
    }
  } else if (pose === 'flower' || pose === 'read' || pose === 'eat' || pose === 'kick') {
    if (pose === 'flower') { rod(hands[1], [.9, 5.15, 15.2], .11, '#517b54'); ball([.9, 5.15, 15.2], .7, .57, .45, '#dc7793'); }
    if (pose === 'read') for (const side of [-1, 1]) box([side * .88, 3.85, 15.78], 1.83, 1.8, .19, '#e4d6b6', side * .1);
    if (pose === 'eat') ball([hands[1][0] + width - 1, hands[1][1], hands[1][2] + .65], .56, .56, .58, '#af4c3e');
    if (pose === 'kick') { const roll = 4.8 + 9 * clamp((t - .32) / .65, 0, 1); ball([1.4, roll, 1.12], 1.1, 1.1, 1.1, '#f1dfb5'); ball([1.4, roll - .91, 1.45], .35, .2, .32, '#4e5868'); }
  }
}
