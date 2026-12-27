import {mainIsland} from './geography.mjs'
export const MAIN_ISLANDS=[mainIsland]
import * as THREE from './vendor/three/three.module.js';

// 地面 4K 贴图覆盖的世界范围（与 map.mjs 1:1 对齐）
const GX = -5800, GY = -3100, GW = 14200, GH = 7400;
const CX = GX + GW / 2;    // 700
const CY = -(GY + GH / 2); // -600 (Three.js 右手系 Y = -y)

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 轮廓按极角递增，翻转 Y 后顶面交换后两点，崖壁按上沿到下沿连接。
function terrain(def,mat){
 const group=new THREE.Group(),{x,y,poly,stream}=def,n=poly.length
 const ring=(r,z)=>poly.map(([u,v])=>[x+(u-x)*r,-y-(v-y)*r,z])
 function surface(name,verts,idx,material){
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts.flat(),3))
  if(name==='grass')g.setAttribute('uv',new THREE.Float32BufferAttribute(verts.flatMap(([u,v])=>[(u-GX)/GW,1+(v+GY)/GH]),2))
  g.setIndex(idx);g.computeVertexNormals()
  const mesh=new THREE.Mesh(g,material)
  mesh.name=name;group.add(mesh)
 }
 const faces=[],walls=[]
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  faces.push(0,j+1,i+1)
  walls.push(i,j,i+n,j,j+n,i+n)
 }
 let top=ring(1,0)
 surface('grass',[[x,-y,0],...top],faces,mat)
 for(const [r,z,color] of [[1.009,-10,0x83cf76],[1.012,-30,0x52ab73],[1,-61,0x417d68],[.978,-85,0xc1ae91],[.96,-185,0x94887e],[.87,-211,0xb3a496],[.85,-340,0x817987],[.69,-365,0xa6a0a1],[.65,-475,0x706b80],[.42,-535,0x605e78]]){
  const bottom=ring(r,z)
  surface('cliff',[...top,...bottom],walls,new THREE.MeshStandardMaterial({color}))
  top=bottom
 }
 surface('base',[[x,-y,-535],...top],faces.reverse(),new THREE.MeshStandardMaterial({color:0x595972}))
 const [u,v]=stream.at(-1)
 const [fnx,fny]=def.fallNormal||[0,1]
 const water=new THREE.MeshStandardMaterial({color:0x57cedb,roughness:.28})
 const sheet=new THREE.Mesh(new THREE.BoxGeometry(58,28,580),water)
 sheet.position.set(u+fnx*12,-(v+fny*12),-290)
 sheet.rotation.z=Math.atan2(-fny,fnx)+Math.PI/2
 group.add(sheet)
 const mist=new THREE.MeshBasicMaterial({color:0xe5fbff,transparent:true,opacity:.50,depthWrite:false})
 const puff=new THREE.IcosahedronGeometry(1,0)
 for(let k=0;k<22;k++){
  const m=new THREE.Mesh(puff,mist)
  m.userData.phase=k;group.add(m)
 }
 group.userData.flow=t=>{
  for(const m of group.children){
   const k=m.userData.phase
   if(k==null)continue
   const f=(t*(k<14?.62:.34)+k*.618)%1
   const tx=-fny,ty=fnx
   const spread=Math.sin(k*8)*(k<14?24:88*f)
   const out=22+f*46
   m.position.set(u+fnx*out+tx*spread,-(v+fny*out+ty*spread),k<14?2-580*f*f:-555+85*f)
   m.scale.setScalar(k<14?3:12+38*Math.sin(f*Math.PI))
   if(k<14)m.scale.z=10+f*25
  }
 }
 return group
}

const CLOUD_VS = `
varying vec3 vNormalW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const CLOUD_FS = `
precision highp float;
uniform vec3 uTopCol;
uniform vec3 uBotCol;
uniform vec3 uRimCol;
uniform float uOpacity;
uniform float uFlash;
varying vec3 vNormalW;
void main() {
  vec3 sunDir = normalize(vec3(-0.55, 0.45, 0.72));
  float ndl = dot(vNormalW, sunDir) * 0.5 + 0.5;
  float up = clamp(vNormalW.z * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uBotCol, uTopCol, smoothstep(0.18, 0.86, up * 0.65 + ndl * 0.35));
  float rim = pow(clamp(1.0 - abs(vNormalW.z), 0.0, 1.0), 2.2) * smoothstep(0.35, 0.9, ndl);
  col += uRimCol * rim * 0.32 + vec3(0.85, 0.92, 1.0) * uFlash;
  gl_FragColor = vec4(col, uOpacity);
}`;

function buildCloudSea() {
  const group = new THREE.Group();
  const clouds = [];
  const rand = mulberry32(9901);
  const cloudUniforms = { uTopCol: { value: new THREE.Color('#ffffff') }, uBotCol: { value: new THREE.Color('#c8daf2') }, uRimCol: { value: new THREE.Color('#ffe5b4') }, uOpacity: { value: 0.92 }, uFlash: { value: 0.0 } };
  const deepUniforms  = { uTopCol: { value: new THREE.Color('#ffeed8') }, uBotCol: { value: new THREE.Color('#c8d4ec') }, uRimCol: { value: new THREE.Color('#ffd294') }, uOpacity: { value: 0.76 }, uFlash: { value: 0.0 } };
  const cloudMat     = new THREE.ShaderMaterial({ vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, uniforms: cloudUniforms, transparent: true, depthWrite: false });
  const deepCloudMat = new THREE.ShaderMaterial({ vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, uniforms: deepUniforms,  transparent: true, depthWrite: false });
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);

  function makeCloudCluster(mat, baseSize, puffCount) {
    const cluster = new THREE.Group();
    const main = new THREE.Mesh(puffGeo, mat);
    main.scale.set(baseSize * 1.35, baseSize * 1.05, baseSize * 0.78);
    main.position.set(0, 0, baseSize * 0.16);
    cluster.add(main);
    for (let k = 0; k < puffCount; k++) {
      const m = new THREE.Mesh(puffGeo, mat);
      const a = (k / puffCount) * Math.PI * 2 + rand() * 0.45;
      const dist = baseSize * (0.62 + rand() * 0.42);
      const r = baseSize * (0.68 + rand() * 0.32);
      m.scale.set(r * 1.2, r * 0.98, r * 0.62);
      m.position.set(Math.cos(a) * dist * 1.25, Math.sin(a) * dist * 0.85, (rand() - 0.3) * baseSize * 0.22);
      cluster.add(m);
    }
    return cluster;
  }
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 3600 + rand() * 9200;
    const pz = -2100 - rand() * 1650;
    const cl = makeCloudCluster(deepCloudMat, 460 + rand() * 480, 3 + Math.floor(rand() * 2));
    cl.position.set(CX + Math.cos(angle) * dist * 1.18, CY + Math.sin(angle) * dist * 0.92, pz);
    cl.rotation.z = rand() * Math.PI * 2;
    cl.renderOrder = -2;
    group.add(cl);
    clouds.push({ mesh: cl, speedX: 10 + rand() * 14, speedY: -4 + rand() * 8, baseZ: pz, bobAmp: 12, phase: rand() * 6.28, span: 12500 });
  }
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const dist = 5400 + rand() * 2400;
    const pz = -420 - rand() * 880;
    const cl = makeCloudCluster(cloudMat, 190 + rand() * 180, 3 + Math.floor(rand() * 2));
    cl.position.set(CX + Math.cos(angle) * dist * 1.15, CY + Math.sin(angle) * dist * 0.85, pz);
    cl.rotation.z = rand() * Math.PI;
    cl.renderOrder = -1;
    group.add(cl);
    clouds.push({ mesh: cl, speedX: 18 + rand() * 18, speedY: -5 + rand() * 10, baseZ: pz, bobAmp: 18, phase: rand() * 6.28, span: 10500 });
  }
  return { group, clouds, cloudUniforms, deepUniforms };
}

// 全屏渐变天空背景
const SKY_BG_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
const SKY_BG_FS = `
precision highp float;
uniform vec3 uTop, uMid, uBot;
uniform float uNight, uDusk, uSunGlow, uTime;
varying vec2 vUv;
float hash21(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 col = y > 0.48 ? mix(uMid, uTop, smoothstep(0.48, 1.0, y)) : mix(uBot, uMid, smoothstep(0.0, 0.48, y));
  vec2 sunPos = vec2(0.84, 0.86);
  float dSun = length((vUv - sunPos) * vec2(1.4, 1.0));
  col += vec3(1.0, 0.90, 0.70) * exp(-dSun * 2.8) * 0.24 * uSunGlow;
  float ray = pow(0.5 + 0.5 * sin((vUv.x * 0.72 + vUv.y * 0.68) * 14.0 + uTime * 0.12), 4.0) * smoothstep(0.15, 0.95, vUv.y) * smoothstep(0.25, 0.95, vUv.x);
  col += vec3(1.0, 0.93, 0.78) * ray * 0.055 * uSunGlow;
  if (uNight > 0.05 && y > 0.30) {
    vec2 cell = floor(vUv * vec2(180.0, 110.0)), gv = fract(vUv * vec2(180.0, 110.0)) - 0.5;
    float h = hash21(cell);
    if (h > 0.986) {
      float star = smoothstep(0.22, 0.02, length(gv)) * (0.55 + 0.45 * sin(uTime * 2.2 + h * 90.0)) * uNight * smoothstep(0.30, 0.70, y);
      col += vec3(0.92, 0.95, 1.0) * star * 0.85;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSkyIsland(scene, groundMat) {
  const skyScene = new THREE.Scene();
  const skyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const skyUniforms = {
    uTop: { value: new THREE.Color('#3796e8') }, uMid: { value: new THREE.Color('#8cd3fb') }, uBot: { value: new THREE.Color('#ffeed8') },
    uNight: { value: 0.0 }, uDusk: { value: 0.0 }, uSunGlow: { value: 1.0 }, uTime: { value: 0.0 },
  };
  skyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: SKY_BG_VS, fragmentShader: SKY_BG_FS, uniforms: skyUniforms, depthTest: false, depthWrite: false })));

  const islandGroup = new THREE.Group();
  const land=[terrain(mainIsland,groundMat)]
  islandGroup.add(...land)
  const cloudSea = buildCloudSea();
  islandGroup.add(cloudSea.group);
  scene.add(islandGroup);

  const _cDayTop = new THREE.Color('#3796e8'), _cDayMid = new THREE.Color('#8cd3fb'), _cDayBot = new THREE.Color('#ffeed8');
  const _cDuskTop = new THREE.Color('#5362b0'), _cDuskMid = new THREE.Color('#ea9480'), _cDuskBot = new THREE.Color('#ffdcb0');
  const _cNightTop = new THREE.Color('#0c1732'), _cNightMid = new THREE.Color('#192c54'), _cNightBot = new THREE.Color('#2a4270');
  const _cStormTop = new THREE.Color('#3b4a5e'), _cStormMid = new THREE.Color('#64768a'), _cStormBot = new THREE.Color('#8a9aaa');

  const _cCloudDayTop = new THREE.Color('#ffffff'), _cCloudDayBot = new THREE.Color('#c8daf2'), _cCloudDayRim = new THREE.Color('#ffe5b4');
  const _cCloudDuskTop = new THREE.Color('#ffe6cc'), _cCloudDuskBot = new THREE.Color('#a890be'), _cCloudDuskRim = new THREE.Color('#ffb27a');
  const _cCloudNightTop = new THREE.Color('#4a6088'), _cCloudNightBot = new THREE.Color('#223252'), _cCloudNightRim = new THREE.Color('#7fa0d6');
  const _cCloudStormTop = new THREE.Color('#73808f'), _cCloudStormBot = new THREE.Color('#3e4a59'), _cCloudStormRim = new THREE.Color('#99abbd');

  let lastSec = performance.now() * 0.001;

  return {
    skyScene,
    skyCam,
    syncDynamicIslands(extra = []) {
      const count=extra.filter(x=>x?.type==='land-expansion').length;
      if(count===this.landExpansionCount)return;
      this.landExpansionCount=count;
      const old=land[0];
      islandGroup.remove(old);
      old.traverse(node=>{node.geometry?.dispose();if(node.material&&node.material!==groundMat)node.material.dispose()});
      land[0]=terrain(mainIsland,groundMat);
      islandGroup.add(land[0]);
    },
    update(nowSec, light, weather = 0) {
      const dt = Math.min(0.1, Math.max(0, nowSec - lastSec));
      lastSec = nowSec;
      const L = Math.max(0.25, Math.min(1.0, light ?? 1.0));
      const dayFactor = Math.max(0, Math.min(1, (L - 0.54) / 0.42));
      const nightFactor = 1 - dayFactor;
      const duskFactor = Math.sin(dayFactor * Math.PI);
      const isStorm = weather === 3;
      const isRain = weather === 2 || weather === 5 || weather === 7;
      const overcast = isStorm ? 0.85 : isRain ? 0.48 : 0.0;

      skyUniforms.uTime.value = nowSec;
      skyUniforms.uNight.value = nightFactor * (1 - overcast * 0.7);
      skyUniforms.uDusk.value = duskFactor;
      skyUniforms.uSunGlow.value = dayFactor * (1 - overcast * 0.85);
      skyUniforms.uTop.value.copy(_cNightTop).lerp(_cDayTop, dayFactor).lerp(_cDuskTop, duskFactor * 0.55).lerp(_cStormTop, overcast);
      skyUniforms.uMid.value.copy(_cNightMid).lerp(_cDayMid, dayFactor).lerp(_cDuskMid, duskFactor * 0.65).lerp(_cStormMid, overcast);
      skyUniforms.uBot.value.copy(_cNightBot).lerp(_cDayBot, dayFactor).lerp(_cDuskBot, duskFactor * 0.65).lerp(_cStormBot, overcast);

      const flash = isStorm && Math.sin(nowSec * 3.7) * Math.sin(nowSec * 11.3) > 0.94 ? 0.45 : 0.0;
      for (const u of [cloudSea.cloudUniforms, cloudSea.deepUniforms]) {
        u.uTopCol.value.copy(_cCloudNightTop).lerp(_cCloudDayTop, dayFactor).lerp(_cCloudDuskTop, duskFactor * 0.6).lerp(_cCloudStormTop, overcast);
        u.uBotCol.value.copy(_cCloudNightBot).lerp(_cCloudDayBot, dayFactor).lerp(_cCloudDuskBot, duskFactor * 0.55).lerp(_cCloudStormBot, overcast);
        u.uRimCol.value.copy(_cCloudNightRim).lerp(_cCloudDayRim, dayFactor).lerp(_cCloudDuskRim, duskFactor * 0.7).lerp(_cCloudStormRim, overcast);
        u.uFlash.value = flash;
      }

      const windMul = isStorm ? 2.4 : isRain ? 1.5 : 1.0;
      for (const cl of cloudSea.clouds) {
        cl.mesh.position.x += cl.speedX * windMul * dt;
        cl.mesh.position.y += cl.speedY * windMul * dt;
        cl.mesh.position.z = cl.baseZ + Math.sin(nowSec * 0.35 + cl.phase) * cl.bobAmp;
        if (cl.mesh.position.x > CX + cl.span) cl.mesh.position.x = CX - cl.span;
        if (cl.mesh.position.y > CY + cl.span) cl.mesh.position.y = CY - cl.span;
        if (cl.mesh.position.y < CY - cl.span) cl.mesh.position.y = CY + cl.span;
      }
      for(const g of land)if(g.parent)g.userData.flow(nowSec)
    }
  }
}
