import {islands,islandAt,slots,mainIsland,vehiclePose} from './geography.mjs'
import {renderer} from './mesh.mjs'
import {usesGltfBuilding} from './gltf_kit.mjs'
import {village} from './village.mjs'
import {actor} from './actor.mjs'
import {outfit,lookFrame} from './resident.mjs'
import {canOpenRoom, roomScene, roomOccupants, drawRoomPreview} from './rooms.mjs'
import {car,workTruck,pet as drawPet,park,VEHICLE_PAINTS,vehicleLook} from './street.mjs'
import {buildings as B,roads,route,graves,gravePoint,outdoors,baseCount,lights,horizontalGreen,east,south,seasonOf} from './world.mjs'
import {getCityMap,CITY_OFFSETS} from './world_maps.mjs'
let c,seed=78
const random=n=>{seed=(seed*16807)%2147483647;return Math.floor(seed/2147483647*n)}
function r(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
function oval(x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fill()}
function steps(x,y,w,h,s,col){r(x+s,y,w-2*s,h,col);r(x,y+s,w,h-2*s,col)}
function text(s,x,y,size=11,col='#314032'){
 c.fillStyle=col;c.font='bold '+size+'px system-ui';c.textAlign='center';c.fillText(s,x,y)
}
function pill(x,y,w,h,col){c.fillStyle=col;c.beginPath();c.roundRect(x-w/2,y,w,h,6);c.fill()}
export function actionPose(action,p,world){
 const s=String(action||'')
 if(!s)return null
 if(s.includes('吃')||s.includes('聚餐'))return 'eat'
 if(s.includes('喝'))return 'drink'
 if(s==='做晚饭')return 'cook'
 if(s.includes('笔记')||s.includes('写日记'))return 'write'
 if(s.includes('写生'))return 'draw'
 if(s.includes('太极'))return 'tai'
 if(s.includes('唱歌'))return 'sing'
 if(s.includes('跳舞'))return 'dance'
 if(s.includes('拍手'))return 'clap'
 if(s.includes('观鸟'))return 'look'
 if(s.includes('下棋'))return 'think'
 if(s.includes('洗澡'))return 'wash'
 if(s.includes('休息片刻'))return 'yawn'
 if(s.includes('拉琴')||s.includes('听音乐'))return 'music'
 if(s.includes('后厨备餐'))return 'cook'
 if(s.includes('田间劳作'))return 'garden'
 if(s.includes('整理货架'))return 'lift'
 if(s.includes('打磨家具'))return 'hammer'
 if(s.includes('备课')||s.includes('值班记录')||s.includes('核对账目'))return 'write'
 if(s.includes('调酒'))return 'shake'
 if(s.includes('练瑜伽'))return 'yoga'
 if(s.includes('深蹲'))return 'squat'
 if(s.includes('吹口哨'))return 'whistle'
 if(s.includes('听鸟叫'))return 'listen'
 if(s.includes('拍照'))return 'photo'
 if(s.includes('讲笑话'))return 'laugh'
 if(s.includes('欢呼'))return 'cheer'
 if(s.includes('大扫除'))return 'sweep'
 if(s.includes('伐木')||s.includes('砍'))return 'chop'
 if(s.includes('采石')||s.includes('挖矿')||s.includes('凿'))return 'hammer'
 if(s.includes('拖地'))return 'mop'
 if(s.includes('织毛衣'))return 'knit'
 if(s.includes('缝补'))return 'sew'
 if(s.includes('工作')||s.includes('上课')||s.includes('讲授'))return 'work'
 if(s.includes('学习')||s.includes('自学')||s.includes('读书'))return 'read'
 if(s.includes('力量'))return 'stretch'
 if(p?.ill&&/受寒|发热|淋雨/.test(p.ill))return 'cough'
 if(world&&(world.temp<4||world.weather===4))return 'shiver'
 return null
}
const ink='#624630',cream='#fff3cc',leaf='#508849'
function tree(x,y,s=1){
 if(depth){
  c.save();c.translate(x,y);c.scale(s,s)
  oval(7,-2,20,9,'#25493345')
  c.transform(1,0,.575,1.25,0,0)
  r(-2,-17,5,18,'#765037')
  for(let [u,v,a] of [[0,-20,15],[-7,-19,10],[6,-25,11],[-4,-30,10]]){
   let g=c.createRadialGradient(u-4,v-5,1,u,v,a)
   g.addColorStop(0,'#b2c86b');g.addColorStop(.56,'#719d50');g.addColorStop(1,'#386949')
   oval(u,v,a,a,g)
  }
  c.restore();return
 }
 c.save();c.translate(x,y);c.scale(s,s)
 oval(2,0,15,5,'#639d55');r(-4,-17,8,18,ink);r(-2,-14,3,14,'#b47340')
 steps(-16,-30,32,23,5,'#366b49');steps(-13,-39,26,29,4,'#498a46')
 steps(-15,-32,28,17,4,'#66aa45');steps(-10,-39,20,15,4,'#8bc64e')
 r(-7,-39,11,3,'#badd65');r(-12,-30,6,4,'#a5d650');r(4,-22,6,3,'#3f8747')
 if(random(4)===0)for(let [a,b] of [[-8,-21],[5,-31],[9,-17]])r(a,b,4,4,'#f07743')
 c.restore()
}
function fence(x,y,n){
 r(x,y,n,4,'#a96e3e');r(x,y,n,2,'#ffe1a1')
 for(let i=0;i<n;i+=9){r(x+i,y-4,5,12,'#a3714b');r(x+i,y-5,4,11,'#f7cc87');r(x+i,y-5,4,2,cream)}
}
const roofs=[['#d65f41','#a64033','#f68951'],['#477f91','#375a71','#70afae'],['#b77343','#874b35','#eb9b58'],['#6c9252','#456749','#a7bd63'],['#ac6570','#85445b','#d98a7a']]
function pine(x,y,s=1){
 c.save();c.translate(x,y);c.scale(s,s)
 if(depth){
  oval(7,0,16,7,'#1d413644')
  c.transform(1,0,.575,1.25,0,0)
  r(-2,-16,4,16,'#72563c')
  for(let j=0;j<3;j++){
   let y=-7-j*9,w=15-j*3
   for(let k of [-1,1]){
    c.beginPath();c.moveTo(0,y-25);c.lineTo(k*w,y);c.lineTo(0,y+3)
    c.fillStyle=k===1?'#2d6148':['#478455','#568f52','#72a65e'][j];c.fill()
   }
  }
  c.restore();return
 }
 oval(0,0,12,4,'#486c48');r(-3,-18,6,19,ink)
 for(let j=0;j<3;j++)for(let i=0;i<5;i++){
  let w=4+i*3-j,y=-30-j*10+i*5
  r(-w,y,w*2,6,'#235c48');r(-w+1,y,w+1,4,j===2?'#6ba355':'#438a52')
 }
 c.restore()
}
function stone(x,y,name){
 oval(x+1,y,12,4,'#566b48')
 steps(x-8,y-21,16,21,3,'#4f5a58');steps(x-7,y-22,14,19,3,'#c6c8b8')
 r(x-5,y-18,10,12,'#98a295');r(x-10,y-4,20,4,'#747e75');r(x-10,y-5,20,2,'#e0d8ba')
 if(name){r(x-6,y-16,12,2,'#546359');r(x-4,y-12,8,1,'#546359')}
 r(x+5,y-3,3,4,'#739037');r(x+4,y-5,4,4,'#f4b0b4')
}
function windowBox(x,y,w,h){
 r(x-2,y-2,w+4,h+4,'#644f45');r(x,y,w,h,'#659ba1');r(x,y,w,4,'#477681')
 r(x+2,y+2,3,h-4,'#aaddda');r(x+Math.floor(w/2),y,2,h,cream);r(x-3,y+h,w+6,2,cream)
}
function animal(a,x,y,t){
 c.save();c.translate(Math.round(x),Math.round(y))
 let cat=a.type==='猫',fur=cat?'#db8546':'#9b6034'
 oval(0,1,10,3,'#465f4259')
 r(-8,-9,13,8,ink);r(-7,-9,11,6,fur);r(-6,-3,3,4,ink);r(1,-3,3,4,ink)
 r(-11,-11,5,3,fur);r(-12,-14+Math.round(Math.sin(t/120)),3,6,fur)
 steps(-1,-15,11,11,2,ink);steps(0,-15,9,9,1,fur)
 for(let k of [0,7])r(k,cat?-18:-14,3,cat?5:7,ink)
 r(3,-12,2,2,'#201d24');r(7,-12,2,2,'#201d24');r(4,-9,5,3,cream);r(6,-10,2,2,ink)
 if(a.owner!=null)r(-2,-6,8,2,'#cf4141')
 c.restore()
}
function vehicle(v,pos,t,ambulance){
 c.save();c.translate(Math.round(pos.x),Math.round(pos.y))
 c.rotate(pos.roadYaw)
 const look=v.look||vehicleLook(v.seed??v.id??v.color??0)
 let paint=ambulance?'#fffcf0':(look.color||VEHICLE_PAINTS[((v.color|0)%VEHICLE_PAINTS.length+VEHICLE_PAINTS.length)%VEHICLE_PAINTS.length])
 oval(0,2,18,10,'#4a402b50')
 for(let x of [-10,6])for(let y of [-9,5])r(x,y,6,5,'#393735')
 if(!ambulance&&look.kind==='dome'){
  oval(0,0,16,8,'#37423f');oval(0,0,15,7,paint)
  oval(-2,-1,10.5,6.4,paint)
  oval(4,0,3.1,4.8,'#264958');oval(4.5,0,1.7,3.5,'#96d8d9')
  oval(-8.5,0,2.3,4.7,'#264958')
 }else if(!ambulance&&look.kind==='ferrari'){
  steps(-17,-8,34,16,3,'#37423f');steps(-16,-7,32,14,2.5,paint)
  oval(-1,0,10,5.2,paint);oval(4,0,3.2,4.1,'#264958');oval(-9,0,2.1,4.4,'#264958')
  r(-16,-7,3,14,'#303840');r(14,-6,2,12,'#fff0bf')
 }else if(!ambulance&&['chery_suv','suv','pickup'].includes(look.kind)){
  steps(-16,-8,32,16,2.8,'#37423f');steps(-15,-7,30,14,2.6,paint)
  r(-9,-6,11,12,paint);r(-8,-5,9,10,'#264958');r(3,-5,2,10,'#96d8d9')
 }else if(!ambulance&&['benz','rolls'].includes(look.kind)){
  steps(-18,-8,36,16,2.6,'#37423f');steps(-17,-7,34,14,2.4,paint)
  oval(-3,0,12,6.2,paint);oval(1,0,5.2,4.8,'#264958');oval(-10,0,2.2,4.6,'#264958')
  r(15,-4,2,8,'#d7dce1')
 }else{
  steps(-16,-8,32,16,3,'#37423f');steps(-15,-7,30,14,3,paint)
  r(4,-6,5,12,'#264958');r(5,-5,2,8,'#96d8d9');r(13,-5,2,3,cream);r(13,3,2,3,cream)
 }
 if(ambulance){
  r(-9,-5,4,10,'#d83532');r(-12,-2,10,4,'#d83532')
  r(1,-6,3,12,t%450>220?'#62d2ff':'#df3434')
 }else{r(-10,-6,4,12,'#334757');r(-4,-6,7,2,'#ffffff77')}
 if(v.wait){r(-16,-5,2,4,'#ff381a');r(-16,2,2,4,'#ff381a')}
 c.restore()
}
function fogTexture(){
 let tile=document.createElement('canvas');tile.width=tile.height=384
 let ctx=tile.getContext('2d')
 for(let i=0;i<65;i++){
  let x=random(384),y=random(384),size=26+random(70)
  for(let u of [-384,0,384])for(let v of [-384,0,384]){
   let a=x+u,b=y+v,g=ctx.createRadialGradient(a,b,0,a,b,size)
   g.addColorStop(0,'#f5fafb50');g.addColorStop(1,'#eef5ee00')
   ctx.fillStyle=g;ctx.fillRect(a-size,b-size,2*size,2*size)
  }
 }
 return tile
}
function patrol(car,t){
 c.save();c.translate(Math.round(car.x),Math.round(car.y))
 c.rotate(car.roadYaw)
 oval(0,1,23,4,'#26333855');steps(-21,-14,42,14,3,'#25394c');steps(-19,-14,38,10,2,'#f5f1da')
 steps(-13,-21,26,11,3,'#edf6ed');r(-10,-19,9,6,'#497789');r(2,-19,9,6,'#497789')
 r(-19,-9,38,4,'#335684');r(-4,-11,9,9,'#345171');text('★',0,-4,8,'#ffdf64')
 for(let k of [-13,12]){oval(k,0,5,5,'#24313d');oval(k,0,2,2,'#aab8ae')}
 let lit=car.state!=='待命'&&Math.sin(t/95)>0
 r(-6,-24,6,4,lit?'#ff7154':'#bd3532');r(0,-24,6,4,lit?'#2868ac':'#60c7ff')
 if(lit){oval(-3,-23,9,7,'#ff3c3b44');oval(3,-23,9,7,'#53b8ff44')}
 c.restore()
}
function facade(id){
 let kind=B[id].kind
 if(id===49){
  r(-44,-31,88,58,ink);r(-42,-29,84,53,'#ffeaca')
  steps(-48,-38,96,23,4,'#39776b');text('爪 印 宠 物 店',0,-23,11,cream)
  windowBox(-37,-9,24,21);windowBox(13,-9,24,21);r(-9,-8,18,34,'#955732')
  for(let j=0;j<12;j++)steps(-48+j*8,-16,8,10,2,j%2?cream:'#ef9156')
  animal({type:'猫',owner:null},-24,15,0);animal({type:'狗',owner:null},26,15,0);return
 }
 if(id>=50&&id<=52){
  for(let side of [-1,1]){r(side*40-18,-20,36,45,'#bd7854');windowBox(side*40-13,-11,24,14)}
  r(-30,-42,60,68,'#8c4e35');r(-28,-39,56,61,'#edd3a1')
  for(let j=0;j<7;j++)r(-5-5*j,-60+3*j,10+10*j,4,id===52?'#456077':'#a44831')
  for(let i of [-18,18])for(let j of [-27,-1])windowBox(i-6,j,12,13)
  r(-9,2,18,24,'#765040');oval(0,-28,9,9,cream);r(-1,-34,2,7,ink);r(0,-29,5,2,ink)
  text(['初中','高中','大学'][id-50],0,-5,9);return
 }
 if(id===53||id===54){
  r(-1,-71,2,32,ink);r(1,-71,21,12,id===53?'#d64131':'#426993')
 }

 if(id===43){
  oval(0,-5,80,48,'#719e4f')
  for(let i=0;i<4;i++)for(let j=-3;j<=3;j++){
   if(i>1&&Math.abs(j)<1)continue
   let x=j*19+random(13)-6,y=-44+i*22+random(10)
   ;(random(4)?pine:tree)(x,y,.78+random(47)/100)
  }
  r(-15,7,5,20,ink);r(-19,6,35,11,'#8c5934');text('林 径',-2,15,8,cream);return
 }
 if(id===10){
  steps(-70,-49,140,83,8,'#57674b');steps(-68,-47,136,79,8,'#8fa261')
  for(let x of [-67,64]){pine(x,-13,1.1);pine(x,22,.8)}
  r(-6,-39,12,72,'#c1bb8a');r(-50,-6,100,6,'#c1bb8a')
  for(let x of [-60,15]){
   r(x,24,47,3,'#4c5449')
   for(let i=0;i<8;i++)r(x+i*6,18,2,14,'#424c46')
  }
  for(let x of [-18,12]){r(x,8,7,24,'#5d6660');r(x-1,7,9,5,'#d4d1b7')}
  r(-20,2,41,7,'#535950');text('静 园',0,8,7,cream);return
 }
 if(id===48){
  for(let x of [-49,-15,19]){
   r(x,-22,31,47,ink);r(x+3,-14,25,25,'#493f35');r(x-1,11,33,10,'#be783e')
   for(let i=0;i<5;i++){steps(x+i*7-2,-25,7,18,1,i%2?cream:x<0?'#e17e39':'#6f9652');r(x+i*6,6,6,6,['#e86244','#fbd74c','#70ae45'][i%3])}
  }return
 }
 if(id===0){
  r(-55,-42,110,68,ink);r(-53,-40,106,63,'#f4ddad')
  for(let x of [-48,17])windowBox(x,-7,30,22)
  windowBox(-12,-7,24,30)
  r(-58,-45,116,23,'#9a392e');r(-56,-44,112,18,'#e45535');r(-54,-42,108,2,'#ffb965')
  text('慢 慢 超 市',0,-28,12,cream)
  for(let i=0;i<16;i++)steps(-56+i*7,-22,7,15,1,i%2?cream:'#da5238')
  for(let j=0;j<2;j++)for(let i=0;i<4;i++)r(-46+i*7,2+j*7,5,6,['#fbe588','#abde7c','#ee8565'][i%3])
  for(let x of [21,31,41]){r(x,11,11,7,'#537576');r(x-2,9,3,5,ink);r(x,19,3,3,ink);r(x+7,19,3,3,ink)}
  return
 }
 if(id===8||id===44||id===53||id===54){
  r(-43,-23,86,48,'#8d7b63');r(-40,-20,80,40,'#887363')
  for(let x of [-37,-20,11,28]){r(x,-18,9,38,'#d4c396');r(x,-18,5,38,cream);r(x-2,-20,13,4,cream)}
  r(-43,19,86,5,'#ede3be');r(-47,24,94,4,'#b5ac91')
  for(let j=0;j<10;j++)r(-5-5*j,-49+j*3,10+10*j,3,j===9?'#847457':'#e5d19f')
  text(id===8?'¥':id===53?'政':id===54?'察':'書',0,-26,16,ink);return
 }
 if(kind===2||[1,2,9,46].includes(id)||B[id].district==='桂花小区'){
  let flat=kind===2||id>=12&&id<42,h=flat?80:64,w=flat?68:94,col=flat?'#dd9860':id===2?'#bd6340':id===1?'#f6f0ce':'#6793a4'
  r(-w/2,26-h,w,h,ink);r(-w/2+2,28-h,w-4,h-5,col)
  for(let j=0;j<(flat?3:2);j++){
   for(let i of [-1,0,1])if(i||j)windowBox(i*(flat?21:31)-6,4-j*21,13,13)
   if(j){r(-w/2+1,19-j*21,w-2,4,cream);r(-w/2+1,23-j*21,w-2,2,'#65492b77')}
  }
  r(-w/2-3,24-h,w+6,7,'#424c52');r(-w/2-3,22-h,w+6,4,flat?'#bb5133':'#719999')
  r(-8,4,16,21,ink);r(-6,6,12,18,'#48666c');r(-13,1,26,5,cream)
  if(flat){r(11,-61,14,7,'#865548');r(-34,-6,17,8,ink);text(id-11+'栋',-26,1,7,cream)}
  if(id===1){steps(-14,-53,28,28,3,'#fcf9db');r(-4,-50,8,22,'#dd4939');r(-11,-43,22,8,'#dd4939')}
  if(id===2){r(-13,-54,26,29,ink);oval(0,-42,10,10,cream);r(-1,-49,2,8,ink);r(0,-42,6,2,ink);r(29,-61,2,24,ink);r(31,-60,16,9,'#db4330')}
  if(id===9||id===46){r(-31,-40,62,12,'#293f5c');text(id===9?'★  POLICE':'◆  GYM',0,-31,9,cream)}
  return
 }
 if(id===6||kind>=3){
  r(-44,-24,88,50,['#b88145','#cc7044','#91653f','#729056'][kind-3]||'#9c6145');r(26,-57,12,34,'#86513a');r(23,-59,18,5,'#514849')
  for(let j=0;j<3;j++){for(let i=0;i<7;i++)r(-46+j*30+i*4,-26-i*2,6,6,'#485960');windowBox(-38+j*29,-13,17,10)}
  r(-18,4,36,21,ink);for(let i=0;i<5;i++)r(-16,5+4*i,32,3,'#839293')
  return
 }
 return false
}

function house(b,lot){
 if(lot?.kind===-1){r(-2,-3,5,31,ink);r(-17,-5,36,13,'#845329');text('路 口',0,5,9,cream);return}
 if(lot&&!lot.open){
  r(-49,-20,98,48,'#bb975c')
  for(let i of [-40,0,40])r(i,-33,5,56,ink)
  for(let y of [-31,-11,12])r(-43,y,90,4,'#e4b56e')
  fence(-52,23,103);steps(-25,-10,50,16,2,'#684733');text('施工中',0,2,10,cream);return
 }

 let id=b.id,s=id<12||id===42,W=b.kind===0?50:b.kind===1?86:s?86:62+random(3)*4,x=-W/2
 oval(3,22,W*.66,10,'#699d51')
 if(facade(id)!==false)return
 if([4,5].includes(id)){
  r(-52,-31,104,57,'#99613b')
  for(let j=0;j<5;j++){r(-50,-29+j*11,100,8,'#c78c4c');for(let i=0;i<10;i++){
   let u=-49+i*10,v=-30+j*11;steps(u,v,8,8,2,id===4?'#487c3f':'#b87129');r(u,v,6,5,id===4?'#aada4d':'#ffda59');r(u+2,v+3,3,4,id===4?'#ff7949':'#ffe788')
  }}fence(-54,24,38);fence(14,24,40);return
 }
 if(id===7){
  oval(0,1,49,30,'#679d4f');oval(0,0,44,28,'#80ba57')
  tree(-27,9,1.15);tree(27,-5,1)
  for(let i=0;i<12;i++){let a=i*.524,x=Math.cos(a)*21,y=Math.sin(a)*13;steps(x-4,y-4,8,8,2,'#387c48');r(x-2,y-2,4,4,i%2?'#ff967f':'#fffbbb')}
  fence(-44,26,29);fence(16,26,29);return
 }
 if(id===11){
  oval(0,2,49,31,'#d9b87b');oval(0,0,48,30,'#f2d99f')
  oval(0,3,30,19,'#7d8e85');oval(0,0,30,18,'#fff0ce');oval(0,0,26,14,'#54bfcc');oval(0,-3,18,8,'#92e6dc')
  r(-4,-20,8,21,'#9faaa2');oval(0,-17,14,6,'#758f83');oval(0,-20,14,6,cream);oval(0,-21,11,4,'#54bfcc');r(-2,-35,4,14,'#d0fff0')
  for(let i of [-1,1]){r(i*44-8,16,17,5,ink);r(i*44-8,12,17,5,'#c17b44')}
  return
 }
 let [a,d,l]=roofs[b.kind===0?2:b.kind===1?1:id===42?4:s?[0,1,2,3,0,0,2,0,1,1][id]:random(5)]
 r(x,-21,W,47,ink);r(x+2,-20,W-4,43,cream);r(x+3,18,W-6,5,'#cc9060')
 for(let i of [x+2,-x-6])r(i,-10,4,32,'#ac7448')
 for(let i of [x+9,-x-21]){r(i,-4,13,16,ink);r(i+2,-2,9,12,'#79c1c8');r(i+3,-2,2,6,'#d5f5e1');r(i,4,12,2,cream);r(i+6,-3,1,15,cream);r(i-2,12,17,3,'#ad6b3e')}
 r(-9,0,18,25,ink);r(-6,2,12,21,'#ad6c43');r(-4,4,8,6,'#7fc1ba');r(2,15,2,2,'#ffdf74');r(-12,24,24,4,'#bc895c')
 r(x+9,-44,10,19,ink);r(x+10,-42,8,15,'#af7150');r(x+7,-45,14,4,d)
 for(let i=0;i<6;i++){
  let u=x+8-i*3,y=-38+i*5
  r(u-2,y-2,-2*u+4,9,ink);r(u,y,-2*u,6,a);r(u,y,-2*u,2,l);r(u,y+5,-2*u,2,d)
  for(let j=u+5+i%2*4;j<-u-1;j+=10)r(j,y+2,1,3,d)
 }
 r(x-6,-6,W+12,3,'#794933')
 if(id===45||id===3){
  for(let i=0;i<11;i++){let col=i%2?cream:id===45?'#c77d3d':'#609c68';steps(x+i*8-1,-11,8,15,1,col)}
 }
 if(id===42){
  steps(-23,-35,46,20,3,'#44304f');text('☾ BAR',0,-21,12,'#ffe6a0')
  for(let i of [-35,30]){r(i,-4,6,15,'#68344a');r(i,0,6,9,'#ffbc4d')}
 }
 else if([45,47,3].includes(id)){
  steps(-20,-32,40,15,2,ink);text(id===45?'咖啡':id===47?'旅 店':'餐 厅',0,-21,10,cream)
  if(id!==47)for(let x of [-30,30]){oval(x,21,10,5,ink);oval(x,18,10,5,'#fff3ce');r(x-3,13,5,5,'#c17343')}
 }else{
  if(id%3!==1){r(-10,-30,20,15,d);r(-8,-29,16,12,cream);r(-5,-27,10,9,'#695345');r(-4,-26,8,7,'#8dccd0');r(-1,-27,2,9,cream)}
  if(id%4===0){r(26,-18,17,36,'#d09255');r(23,-21,23,6,d);windowBox(30,-8,8,12)}
  if(id%3===1){r(-30,10,19,4,'#995433');for(let i=0;i<4;i++)r(-29+4*i,7,4,4,i%2?'#ff8874':'#fff4ad')}
 }
}
export function sprite(ctx,p,x,y,z=1,walk=0){
 c=ctx;c.save();c.translate(Math.round(x),Math.round(y));c.scale(z,z)
 const L=lookFrame(p)
 const {age,size,width,skin,hair,top,pants,shoes,accessory}=L
 const {crown,fringe}=L
 const little=Math.max(0,Math.min(1,(12-age)/12)), mood=Math.max(0,Math.min(100,p.mood??50))
 const job=p.wear==='制服'?p.job:''
 c.scale(size,size)
 oval(0,0,8,3,'#34472e50')
 c.save();c.scale(width,1)
 // 腿脚、裤腰与上衣；不同身形沿用 3D 的 width。
 r(-5,-6,4,6-walk,pants);r(1,-6,4,6+walk,pants)
 r(-5,-1.4-walk,4,1.4,shoes);r(1,-1.4+walk,4,1.4,shoes)
 if(walk)c.translate(0,-Math.abs(walk))
 steps(-7,-13,14,10,2,pants)
 r(-5,-12,10,7,top)
 r(-7,-11,2,3,top);r(5,-11,2,3,top)
 r(-7,-8,2,3,skin);r(5,-8,2,3,skin)
 r(-2,-13,4,2,skin)
 if(p.sex==='女'&&accessory===5){steps(-7,-9,14,7,2,top);r(-6,-3,12,1,'#00000022')}
 if(accessory===4){r(-6,-15,12,3,'#e5d7bb');r(2,-12,2,4,'#e5d7bb')}
 if(accessory===9){r(-1,-13,2,2,'#e1a851');r(-3,-14,6,1,'#e1a851')}
 if(accessory===3||/邮|旅/.test(job)){for(let i=0;i<4;i++)r(-1+i*2,-12+i,1,2,'#946348');r(1,-9,4,4,'#946348');r(1,-8,4,1,'#c69b6d')}
 if(/厨|烘焙|屠|木匠/.test(job))r(-2,-10,4,5,'#ece0c9')
 if(p.wear==='钓鱼马甲'){r(-5,-12,10,6,'#686a38');r(-4,-9,3,2,'#aaa06c');r(1,-9,3,2,'#aaa06c')}
 c.restore()
 // 头发主体与五官
 if(crown===1){r(-8,-20,2,8,hair);r(6,-20,2,8,hair)}
 if(crown===3)for(const s of [-1,1])r(s<0?-9:6,-22,3,10-fringe*.4,hair)
 steps(-8,-25,16,14,3,hair)
 r(-6,-20,12,8,skin)
 r(-7,-18,1,2,skin);r(6,-18,1,2,skin)
 r(-4,-18,2,3,'#302529');r(2,-18,2,3,'#302529')
 r(-1,-16,2,1,'#c59373')
 if(mood>=65){r(-2,-15,4,1,'#874e48');r(-3,-16,1,1,'#874e48');r(2,-16,1,1,'#874e48')}
 else if(mood<35){r(-2,-15,4,1,'#874e48');r(-3,-14,1,1,'#874e48');r(2,-14,1,1,'#874e48')}
 else r(-1,-15,2,1,'#874e48')
 if(fringe===1){r(-6,-22,4,2,hair);r(-2,-22,4,3,hair);r(2,-22,4,4,hair)}
 else if(fringe===2){r(-6,-22,7,4,hair);r(1,-22,5,2,hair)}
 else if(fringe===3){r(-6,-22,4,4,hair);r(-2,-22,4,4,hair);r(2,-22,4,4,hair)}
 else if(fringe===4){r(-6,-22,4,3,hair);r(2,-22,4,3,hair);r(-2,-22,4,4,hair)}
 else if(fringe===5)for(let i=0;i<4;i++)r(-6+i*3,-22,2.4,2.5,hair)
 r(-4,-20,3,1,age>=63?hair:'#241b18');r(1,-20,3,1,age>=63?hair:'#241b18')
 if(crown===2)oval((fringe-2.5)*.8,-27,4,3.2,hair)
 if(accessory===2)r(3,-24,3,2,'#e1a851')
 if(accessory===8){r(-7,-18,2,2,'#e1a851');r(5,-18,2,2,'#e1a851')}
 if(accessory===1||accessory===7){r(-5,-19,4,1,'#3c2d26');r(-5,-16,4,1,'#3c2d26');r(-5,-18,1,3,'#3c2d26');r(-2,-18,1,3,'#3c2d26');r(1,-19,4,1,'#3c2d26');r(1,-16,4,1,'#3c2d26');r(1,-18,1,3,'#3c2d26');r(4,-18,1,3,'#3c2d26');r(-1,-18,2,1,'#3c2d26')}
 if(/警|农|渔|厨/.test(job)||accessory===6){r(-8,-25,16,2,/厨/.test(job)?'#f2e9db':'#685341');r(-5,-29,10,4,/厨/.test(job)?'#f2e9db':'#987650')}
 if(p.wear==='钓鱼马甲'){r(-8,-25,16,2,'#d3b573');r(-5,-29,10,4,'#c8a561')}
 c.restore()
}
let depth=true
function ground(plots,night,w=null){
 seed=78
 const GX=-5800,GY=-3100,GW=14200,GH=7400
 const land=[mainIsland]
 let canvas=document.createElement('canvas');canvas.width=3900;canvas.height=2775;c=canvas.getContext('2d')
 c.scale(3900/GW,.375);c.translate(-GX,-GY)
 if(!depth){
  r(GX,GY,GW,GH,'#bce2f2')
  c.save();c.beginPath()
  for(const i of land){
   c.moveTo(...i.poly[0]);for(const p of i.poly)c.lineTo(...p)
   c.closePath()
  }
  c.clip()
 }
 // 丰富的手绘微缩沙盘草地底图：彻底告别单调纯色塑料绿板
 r(GX,GY,GW,GH,depth?'#67be77':'#8fd996')
 if(depth){
  // 1. 大尺度自然草甸色块（暖阳嫩绿、翡翠草地、林荫深绿交错融合）
  for(let k=0;k<85;k++){
   const a=random(628)/100,dist=random(3100)
   const px=mainIsland.x+Math.cos(a)*dist,py=mainIsland.y+Math.sin(a)*dist*0.78
   const rad=220+random(460)
   const palette=['rgba(126,198,110,0.34)','rgba(72,154,88,0.30)','rgba(148,208,116,0.24)','rgba(54,128,74,0.24)']
   const g=c.createRadialGradient(px,py,rad*0.1,px,py,rad)
   g.addColorStop(0,palette[k%palette.length])
   g.addColorStop(1,'rgba(103,190,119,0)')
   c.fillStyle=g
   c.beginPath();c.arc(px,py,rad,0,Math.PI*2);c.fill()
  }
  // 2. 细腻草丝与野花微噪点（自然柔和，不显颗粒脏乱）
  for(let i=0;i<22000;i++){
   let x=GX+random(GW),y=GY+random(GH)
   r(x,y,5+random(10),3,i%3===0?'#529e5e':i%3===1?'#7acc82':'#8bd689')
   if(i%18===0){r(x,y-2,3,3,i%4===0?'#fff4a3':i%4===1?'#f7b2c8':'#ffffff')}
  }
  // 3. 建筑周边的暖色石板广场/庭院铺装 + 柔和接触阴影（Contact AO）
  c.save()
  for(const b of B){
   if(!b||b.id===7||b.id===10||b.id===11||b.id===43)continue
   const isHub=b.id===0||b.id===1||b.id===3||b.id===8||b.id===9||b.id===53||b.id===54||b.zone==='commercial'||b.zone==='cbd'||b.zone==='gov'
   const rw=isHub?74:58,rh=isHub?62:48
   // 圆角庭院/石板铺装基座
   c.fillStyle=isHub?'rgba(222,216,200,0.82)':'rgba(164,205,134,0.55)'
   c.beginPath();c.roundRect(b.x-rw,b.y-rh,rw*2,rh*2,16);c.fill()
   if(isHub){
    c.strokeStyle='rgba(182,174,158,0.65)';c.lineWidth=3
    c.stroke()
   }
   // 柔和接触阴影
   const g=c.createRadialGradient(b.x+5,b.y+5,10,b.x+5,b.y+5,Math.max(rw,rh)*1.18)
   g.addColorStop(0,'rgba(26,44,34,0.40)')
   g.addColorStop(0.58,'rgba(26,44,34,0.18)')
   g.addColorStop(1,'rgba(26,44,34,0)')
   c.fillStyle=g
   c.beginPath();c.ellipse(b.x+5,b.y+5,rw*1.12,rh*1.08,0,0,Math.PI*2);c.fill()
  }
  c.restore()
 }else{
  for(let i=0;i<18000;i++){
   let x=GX+random(GW),y=GY+random(GH)
   r(x,y,6+random(12),5,i%2?'#468336':'#5fa04a')
  }
 }
 // 单一宏大主岛的独一无二自然大湖与东南蜿蜒溪流（暖沙鹅卵石浅滩 + 翠蓝深水 + 白色波纹）
 {
  const {stream,lake}=mainIsland
  const [a,b,d,e,f]=stream
  for(const [width,color] of [[126,'#d8cfa8'],[100,'#9bd8c0'],[74,'#4ec4ce'],[46,'#279eb8']]){
   c.strokeStyle=c.fillStyle=color;c.lineWidth=width;c.lineCap='round'
   c.beginPath();c.moveTo(...a);c.bezierCurveTo(...b,...d,...e);c.lineTo(...f);c.stroke()
   c.beginPath();c.ellipse(lake.x,lake.y,lake.rx+width/2,lake.ry+width/2,lake.rot,0,Math.PI*2);c.fill()
  }
  c.strokeStyle='rgba(235,252,255,0.52)';c.lineWidth=6;c.setLineDash([28,40])
  c.beginPath();c.moveTo(...a);c.bezierCurveTo(...b,...d,...e);c.lineTo(...f);c.stroke()
  c.setLineDash([])
 }
 if(!depth)c.restore()
 const allRoads=roads
 // 3D 模式下道路与标线全部由纯 3D 矢量几何体渲染（零模糊贴图重影）；仅 2D 模式在底图 Canvas 上绘制道路
 if(!depth){
  c.lineJoin=c.lineCap='round'
  for(let [width,color] of [[78,'#b5ae9f'],[72,'#ddd6c5'],[46,'#f2eee4'],[42,'#606870']]){
   for(let road of allRoads){
    c.beginPath()
    for(let n of road)c.lineTo(n.x,n.y)
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
   }
  }
  for(let road of allRoads)for(let [i,a] of road.entries()){
   if(!i)continue
   let b=road[i-1]
   let len=Math.hypot(a.x-b.x,a.y-b.y)
   if(len<24)continue
   const ux=(a.x-b.x)/len,uy=(a.y-b.y)/len,nx=-uy,ny=ux
   for(const off of [-2.2,2.2]){
    c.strokeStyle='rgba(244,209,104,0.88)';c.lineWidth=1.5
    c.beginPath();c.moveTo(b.x+ux*18+nx*off,b.y+uy*18+ny*off);c.lineTo(a.x-ux*18+nx*off,a.y-uy*18+ny*off);c.stroke()
   }
   c.strokeStyle='rgba(252,250,245,0.72)';c.lineWidth=1.5;c.setLineDash([12,14])
   for(const laneOff of [-12,12]){
    c.beginPath();c.moveTo(b.x+ux*24+nx*laneOff,b.y+uy*24+ny*laneOff);c.lineTo(a.x-ux*24+nx*laneOff,a.y-uy*24+ny*laneOff);c.stroke()
   }
   c.setLineDash([])
  }
 }
 for(let b of B){
  c.save();c.translate(b.x,b.y)
  // 门前步道沿真实道路方向连接（不再死板朝正南垂直画下去穿过斜路/拐角）
  const rdx=b.road.x-b.x,rdy=b.road.y-b.y,rlen=Math.hypot(rdx,rdy)
  if(rlen>34&&rlen<220){
   c.save();c.rotate(Math.atan2(rdy,rdx)-Math.PI/2)
   r(-7,22,14,Math.max(0,rlen-46),'#ebc78d')
   c.restore()
  }
  c.rotate(b.yaw||0)
  if(b.district||b.id>=12&&b.id<42&&b.id%3){fence(-51,32,31);fence(19,32,30)}
  c.rotate(-(b.yaw||0))
  seed=78+b.id*359
  let lot=plots[b.id-baseCount]
  if(depth&&b.id===7)oval(0,0,79,46,'#89b864')
  else if(!depth||lot&&(!lot.open||lot.kind===-1))house(b,lot)
  if(depth){c.restore();continue}
  if(![10,43].includes(b.id))for(let i of [-1,1]){
   let x=i*(b.id<12?54:48),y=6+random(19)
   if(random(4)!==0)(random(5)?tree:pine)(x,y,.63+random(4)*.12)
   for(let j=0;j<5;j++){let f=i*(24+random(23));r(f,26,4,4,leaf);r(f,24,3,3,j%2?'#fff997':'#fc8063')}
  }
  c.restore()
 }
 return canvas
}
export function pickCinemaShot(w,lastId=null,recent=[]){
 if(!w?.people?.length)return null
 const alive=w.people.filter(p=>!p.dead)
 if(!alive.length)return null
 let best=null,bestScore=-1e9
 for(const p of alive){
  const act=p.activity,s=String(p.action||'')
  let score=0,reason=s||'日常',tier='B'
  // S 级（90–125）：重大市政、应急救援、酒店入住/成年人重要亲密互动、异常天气/冲突
  if(w.ai?.dialogues?.some(pair=>pair.includes(p.id))||w.ai?.dialogue?.includes(p.id)||
    p.chat>w.t&&w.people[p.chatWith]?.chatWith===p.id){score+=104;reason='重要 · 正在交谈';tier='S'}
  if(p.emergency){score+=96;reason='紧急救援';tier='S'}
  else if(p.duty&&w.car?.state&&w.car.state!=='待命'){score+=94;reason='出警执勤';tier='S'}
  else if(p.mourning){score+=90;reason='参加葬礼';tier='S'}
  if(/招标|竞标/.test(s)){score+=112;reason='重要 · 政府招标';tier='S'}
  else if(p.ill&&/急救|晕厥|工伤|负伤/.test(s)){score+=96;reason='重要 · '+s;tier='S'}
  else if(/探望/.test(s)){score+=90;reason='温暖 · '+s;tier='S'}
  else if(p.inside===47&&p.date!=null){score+=108;reason='重要 · 松风旅店入住';tier='S'}
  else if(/亲密互动|共度时光|拥抱|依偎|约会|奔现/.test(s)){score+=102;reason='重要 · 亲密关系';tier='S'}
  else if(/大V探店|探新店|慕名到店/.test(s)){score+=56;reason=s;if(tier==='B')tier='A'}
  else if(p.reaction&&w.t-p.reaction.t<10){score+=78;reason=p.reaction.kind+'反应';tier='A'}
  if(p.until>w.t){score+=68;reason='对话中';if(tier==='B')tier='A'}
  // A 级（50–85）：施工、招工、物流、钓鱼收竿、祭拜、预报天气
  if(/开工|施工|开垦|建房|建楼/.test(s)){score+=82;reason='建设动态';if(tier==='B')tier='A'}
  else if(/招工|雇佣/.test(s)){score+=74;reason='招工动态';if(tier==='B')tier='A'}
  else if(/预报|天气异常/.test(s)){score+=66;reason=s;if(tier==='B')tier='A'}
  else if(/拉货|货车|搬运|加班|夜宵/.test(s)){score+=58;reason=s;if(tier==='B')tier='A'}
  if(act?.type==='fish'){score+=act.phase==='reel'||act.phase==='catch'?72:58;reason=s||'湖边钓鱼';if(tier==='B')tier='A'}
  else if(act?.type==='visit'){score+=60;reason=s||'墓前祭拜';if(tier==='B')tier='A'}
  else if(act?.playmate!=null){score+=62;reason=s||'结伴玩耍';if(tier==='B')tier='A'}
  else if(act?.type==='swing'||act?.type==='kick'||act?.type==='jump'){score+=48;reason=s;if(tier==='B')tier='A'}
  else if(s==='做晚饭'||s.startsWith('吃')&&s.includes('晚饭')){score+=54;reason=s;if(tier==='B')tier='A'}
  // B 级（8–40）：日常休闲与通行
  else if(/看电视|聊天|喝茶|休息/.test(s)&&p.inside===47){score+=42;reason='客房 · '+s}
  else if(/拉琴|太极|写生|唱歌|跳舞|瑜伽|晨跑|拍照/.test(s)){score+=36;reason=s}
  else if(p.inside==null&&p.path){score+=16;reason=s||'街头漫步'}
  else if(p.inside==null){score+=12;reason=s||'户外驻足'}
  else if(!['睡觉','午睡'].includes(s)){score+=8;reason=s||'室内活动'}
  else score-=40
  if(p.id===lastId)score-=120
  else if(recent.includes(p.id))score-=80
  // 轻微确定性扰动避免同分永远锁定同一人
  score+=((p.id*37+Math.floor(w.t/5)*13)%11)*0.5
  if(score>bestScore){bestScore=score;best={id:p.id,reason,score,tier}}
 }
 return best
}
export function bindMapPointer(canvas,{pan,orbit,pick,hover,wheel}){
 let drag=null
 const point=e=>{
  const r=canvas.getBoundingClientRect()
  return {x:e.clientX-r.left,y:e.clientY-r.top}
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(drag||![0,1,2].includes(e.button))return
  if(e.button===1)e.preventDefault()
  const p=point(e)
  drag={id:e.pointerId,button:e.button,start:p,last:p,moved:false,selection:e.button===0&&!e.shiftKey}
  try{canvas.setPointerCapture(e.pointerId)}catch{}
 }
 canvas.onpointermove=e=>{
  const p=point(e)
  if(!drag){hover?.(p);return}
  if(drag.id!==e.pointerId)return
  if(!drag.moved&&Math.hypot(p.x-drag.start.x,p.y-drag.start.y)<4)return
  drag.moved=true
  const last=drag.last
  drag.last=p
  canvas.style.cursor='grabbing'
  if(drag.button===2||e.shiftKey){drag.selection=false;orbit(p.x-last.x,p.y-last.y)}
  else pan(p,last)
 }
 canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const select=drag.selection&&!drag.moved&&e.button===0&&!e.shiftKey
  drag=null
  canvas.style.cursor='grab'
  if(select)pick(point(e))
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  canvas.style.cursor='grab'
 }
 canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  const scale=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1
  const delta=(e.shiftKey&&Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*scale
  wheel(e,point(e),Math.max(-160,Math.min(160,delta)))
 },{passive:false})
}

export function paintRoomResident(c,p,seat,x,y,scale,world){
 c.save();c.translate(x,y)
 if(seat.pose==='sleep'&&seat.z>0){c.translate(-7,0);c.rotate(-Math.PI/2)}
 sprite(c,outfit(p,world.t,world.weather),0,0,scale*.53)
 c.restore()
 const mark={eat:'🍽',drink:'🥤',sleep:'💤',tv:'📺',phone:'📱',cook:'🍳'}[seat.pose]
 if(mark){c.font='11px system-ui';c.fillText(mark,x+5,y-9)}
}

export function map(canvas,get,select,_dialogueAudio,onBlank,force2D=false){
 const tracker=document.getElementById('tracker')
 const cinemaWrap=document.getElementById('cinema-wrap')
 const cinemaHoldBtn=document.getElementById('cinema-hold')
 const cinemaNextBtn=document.getElementById('cinema-next')
 const indoor=new Map(),layer=force2D?null:document.createElement('canvas')
 let gpu,angle=.09,pitch=.78,clock=0,cut=null
 if(layer){
  layer.id='scene';canvas.before(layer)
  try{gpu=renderer(layer,()=>{layout=''})}catch{layer.remove()}
 }
 depth=!!gpu
 const tilt=()=>depth?pitch:1
 const elevCos=()=>depth?Math.sqrt(Math.max(0.08,1-pitch*pitch)):0.694
 const cos=()=>depth?Math.cos(angle):1,sin=()=>depth?Math.sin(angle):0
 const project=a=>[ox+(cos()*a.x-sin()*a.y)*scale,oy+(sin()*a.x+cos()*a.y)*scale*tilt()]
 const dx=(x,y)=>(cos()*x+sin()*y/tilt())/scale
 const dy=(x,y)=>(cos()*y/tilt()-sin()*x)/scale
 let bg,layout,fog,vehicles=new Map()
 const ctx=canvas.getContext('2d'),pos=new Map()
 let cx=700,cy=550,z=.094,scale=1,ox,oy,labels=true,follow=null,hover=null,activeCity='shiguang'
 const layerOpts={gov:true,base:true,npcShop:true,home:true,inst:true,status:true,chat:true,trade:true,civic:true,divine:true}
 function groundCity(cm,night){
  const GX=-3200,GY=-2200,GW=7800,GH=5600
  let cv=document.createElement('canvas');cv.width=3900;cv.height=2800;let gc=cv.getContext('2d')
  gc.scale(0.5,0.5);gc.translate(-GX,-GY)
  gc.fillStyle=cm.terrain==='mountain'?'#8ca66b':cm.terrain==='canal'?'#96b874':'#a2be78'
  gc.fillRect(GX,GY,GW,GH)
  // 独特大地形：南湾滨海海岸线 / 东岭温泉湖 / 云溪双河水道
  if(cm.terrain==='coast'){
   gc.fillStyle='#ebd596';gc.fillRect(GX,1020,GW,140)
   gc.fillStyle='#4ab3cc';gc.fillRect(GX,1140,GW,2300)
   gc.fillStyle='#3b9bb5';gc.fillRect(GX,1420,GW,2000)
  }else if(cm.terrain==='canal'){
   for(const rx of [-540,620]){
    gc.fillStyle='#e2ca86';gc.fillRect(rx-58,GY,116,GH)
    gc.fillStyle='#4db8cc';gc.fillRect(rx-44,GY,88,GH)
   }
  }else if(cm.terrain==='mountain'){
   gc.fillStyle='#52b8c9';gc.beginPath();gc.ellipse(-1280,-860,360,220,0,0,Math.PI*2);gc.fill()
   gc.fillStyle='#52b8c9';gc.beginPath();gc.ellipse(1420,980,320,190,0,0,Math.PI*2);gc.fill()
  }
  gc.lineJoin=gc.lineCap='round'
  for(const [w0,col] of [[78,'#9ea3a1'],[72,'#cfd3ce'],[46,'#eef0ec'],[42,'#3f464d']]){
   for(const rd of cm.roads){
    gc.beginPath()
    for(const n of rd)gc.lineTo(n.x,n.y)
    gc.strokeStyle=col;gc.lineWidth=w0;gc.stroke()
   }
  }
  for(const rd of cm.roads)for(let i=1;i<rd.length;i++){
   const a=rd[i-1],b=rd[i],len=Math.hypot(b.x-a.x,b.y-a.y)||1,ux=(b.x-a.x)/len,uy=(b.y-a.y)/len,nx=-uy,ny=ux
   for(const off of [-2.2,2.2]){gc.strokeStyle='rgba(235,196,88,0.85)';gc.lineWidth=1.5;gc.beginPath();gc.moveTo(a.x+nx*off,a.y+ny*off);gc.lineTo(b.x+nx*off,b.y+ny*off);gc.stroke()}
  }
  return cv
 }
 function zoom(f,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
  const old=z
  z=Math.max(.06,Math.min(7,z*f))
  if(!cinemaOn&&follow==null){
   cx+=dx(x-canvas.clientWidth/2,y-canvas.clientHeight/2)*(1-old/z)
   cy+=dy(x-canvas.clientWidth/2,y-canvas.clientHeight/2)*(1-old/z)
   scale*=z/old
  }
 }
 function bounds(){
  const n=get()?.skyIslands?.length||0
  return [n?-5800:-2560,n?8400:3960,-2700,4000]
 }
 function home(){
  cut=null;angle=0;pitch=.78
  let [l,r,u,d]=bounds()
  cx=(l+r)/2;cy=(u+d)/2
  z=Math.min(canvas.clientWidth/(r-l),canvas.clientHeight/((d-u)*tilt()))/Math.max(.72,canvas.clientWidth/944,canvas.clientHeight/610);follow=null
 }
 function locate(id){follow=id;cut=null;z=depth?3.35:1.85}
 let plot=0,stones=[],lastFrame=-100,previousView,lastWorldT=null,lastWorldAt=0,tickMs=1050
 // 连续环境与天气过渡状态（避免昼夜骤暗骤亮、路灯咔嚓开关或雨雪瞬间切换）
 const env={light:1,sky:[0.64,0.83,0.96],lamp:0,rain:0,snow:0,hail:0,fog:0,storm:0}
 const smoothStep=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}
 const lerp=(a,b,k)=>a+(b-a)*k
 function targetDaylight(mDay){
  // 04:30-06:30 破晓渐变；06:30-17:00 白昼；17:00-19:30 黄昏渐变；19:30-04:30 夜晚
  if(mDay>=390&&mDay<=1020)return {light:1,sky:[0.64,0.83,0.96],lamp:0}
  if(mDay>270&&mDay<390){
   const u=smoothStep(270,390,mDay)
   const dawn=Math.sin(u*Math.PI)
   return {light:lerp(0.56,1,u),sky:[lerp(0.09,0.64,u)+dawn*0.24,lerp(0.12,0.83,u)+dawn*0.04,lerp(0.24,0.96,u)-dawn*0.14],lamp:1-smoothStep(300,385,mDay)}
  }
  if(mDay>1020&&mDay<1170){
   const u=smoothStep(1020,1170,mDay)
   const dusk=Math.sin(u*Math.PI)
   return {light:lerp(1,0.56,u),sky:[lerp(0.64,0.09,u)+dusk*0.28,lerp(0.83,0.12,u)-dusk*0.04,lerp(0.96,0.24,u)-dusk*0.18],lamp:smoothStep(1040,1140,mDay)}
  }
  return {light:0.56,sky:[0.09,0.12,0.24],lamp:1}
 }
 const indoorNav=new Map()
 let povOn=false,povReturn=null,povBlend=0
 const vignette=document.createElement('div');vignette.className='pov-vignette';canvas.parentElement?.append(vignette)
 function stopPOV(restore=false){
  if(!povOn)return
  povOn=false
  vignette.classList.remove('on','sleep')
  if(restore&&povReturn){cx=povReturn.cx;cy=povReturn.cy;z=povReturn.z;angle=povReturn.angle;follow=null;cut=null;povReturn=null}
 }
 function enterPOV(id){
  if(!get()?.people[id])return false
  stopCinema()
  if(!povOn)povReturn={cx,cy,z,angle}
  povOn=true;follow=id;cut=null
  vignette.classList.add('on')
  return true
 }
 let cinemaOn=false,cinemaHold=false,cinemaSince=0,cinemaReason='',cinemaTier='B',cinemaRecent=[],cinemaDur=12000,onCinemaChange=null
 function syncCinemaButtons(){
  if(cinemaHoldBtn){
   cinemaHoldBtn.hidden=!cinemaOn
   cinemaHoldBtn.classList.toggle('active',cinemaHold)
   cinemaHoldBtn.textContent=cinemaHold?'已锁定 · 点击恢复':'锁定当前'
  }
  if(cinemaNextBtn)cinemaNextBtn.hidden=!cinemaOn
 }
 function stopCinema(){
  if(!cinemaOn)return
  cinemaOn=false;cinemaHold=false;cinemaReason='';follow=null
  const b=document.querySelector('[data-act=cinema]');if(b)b.classList.remove('active')
  syncCinemaButtons()
  onCinemaChange?.(false)
 }
 function cutCinema(t,w){
  const shot=pickCinemaShot(w,follow,cinemaRecent)
  if(!shot)return false
  if(follow!=null){cinemaRecent.push(follow);if(cinemaRecent.length>3)cinemaRecent.shift()}
  follow=shot.id;cut=null;cinemaSince=t;cinemaReason=shot.reason;cinemaTier=shot.tier||'B'
  return true
 }
 function toggleCinemaHold(){
  if(!cinemaOn)return false
  cinemaHold=!cinemaHold
  if(!cinemaHold)cinemaSince=performance.now()
  syncCinemaButtons()
  return cinemaHold
 }
 function nextCinemaShot(){
  const w=get();if(!w)return false
  if(!cinemaOn)return setCinema(true)
  cutCinema(performance.now(),w)
  return true
 }
 function setCinema(on,t=performance.now()){
  const next=on==null?!cinemaOn:!!on
  if(!next){stopCinema();return false}
  const w=get();if(!w)return false
  cinemaOn=true;cinemaHold=false;cinemaRecent=[]
  cutCinema(t,w)
  const b=document.querySelector('[data-act=cinema]');if(b)b.classList.add('active')
  syncCinemaButtons()
  onCinemaChange?.(true)
  return true
 }
 function focus(id,sector=0){plot=sector;follow=null;cut=outdoors.includes(id)?null:id;cx=B[id].x;cy=B[id].y;z=depth?3:1.5}
 function hit(e){
  if(!get())return null
  let x=dx(e.offsetX-ox,e.offsetY-oy),y=dy(e.offsetX-ox,e.offsetY-oy)
  function over(pt,width,h){
   let [u,v]=project(pt)
   return Math.abs(u-e.offsetX)<width*scale&&e.offsetY>=v-h*scale&&e.offsetY<v+5*scale
  }
  // 纯正唯一拾光城底座：全城所有居民与建筑均共用同一套 w.people / B / w.plots 系统
  let a=[...pos,...indoor].reverse().find(([id,v])=>over(v,12,31)&&(!get().people[id].activity?.zone||get().people[id].activity.zone===plot))
  if(a)return ['person',a[0]]
  let grave=stones.find(v=>over(v,10,19))
  if(grave)return ['person',grave.p.id]
  for(const [key,id] of [['car','police'],['ambulance','amb1'],['ambulance2','amb2']]){
   const car=vehicles.get(key)
   if(car&&Math.hypot(car.x-x,car.y-y)<22)return ['vehicle',id]
  }
  for(let i=0;i<(get().cars?.length||0);i++){
   const car=vehicles.get('auto'+i)
   if(car&&Math.hypot(car.x-x,car.y-y)<22)return ['vehicle','car'+i]
  }
  for(const inst of get().institutions||[]){
   if(Math.hypot(inst.x-x,inst.y-y)<64)return ['inst',inst.id]
  }
  for(const ds of get().districts||[]){
   if(Math.abs(ds.x-x)<(ds.w||320)/2&&Math.abs(ds.y-y)<(ds.h||220)/2)return ['district',ds.id]
  }
  for(const rt of get().routes||[])for(const st of rt.stops||[]){
   const hitAir=rt.kind==='air'&&((Math.abs(st.x-x)<240&&Math.abs(st.y-y)<125)||over({x:st.x,y:st.y-72},106,64))
   const hitRail=rt.kind!=='air'&&Math.hypot(st.x-x,st.y-y)<42
   if(hitAir||hitRail)return ['stop',st.id]
  }
  for(let pet of get().animals){
   let pt=vehicles.get(pet.name)
   if(pt&&!pet.store&&get().people[pet.owner]?.inside==null&&Math.abs(pt.x+(pet.owner==null?0:13)-x)<11&&Math.abs(pt.y-y-6)<10)return pet.owner==null?['room',49]:['person',pet.owner]
  }
  let b=B.find(b=>Math.abs(b.x-x)<([43,10].includes(b.id)?71:52)&&y>b.y-(depth?36:65)&&y<b.y+33||depth&&over(b,54,84))
  return b?['room',b.id]:null
 }
 const orbit=(px,py)=>{
  if(!depth)return
  stopCinema()
  angle=(angle-px*.0068+Math.PI*2)%(Math.PI*2)
  pitch=Math.max(.22,Math.min(.88,pitch+py*.0032))
 }
 bindMapPointer(canvas,{
  orbit,
  pan(p,last){
   const [l,r,u,d]=bounds(),px=last.x-p.x,py=last.y-p.y
   stopCinema();stopPOV(false);follow=null;cut=null
   cx=Math.min(r,Math.max(l,cx+dx(px,py)));cy=Math.min(d,Math.max(u,cy+dy(px,py)))
  },
  hover(p){
   hover=hit({offsetX:p.x,offsetY:p.y})
   canvas.style.cursor=hover?'pointer':'grab'
  },
  pick({x,y}){
   if(x>=18&&x<=168&&y>=canvas.clientHeight-176&&y<=canvas.clientHeight-72){
    const mx=(x-18)/150,my=(y-(canvas.clientHeight-176))/104
    cx=-5800+mx*14200;cy=-3000+my*6800;stopCinema();stopPOV(false);follow=null;cut=null
    return
   }
   const h=hit({offsetX:x,offsetY:y})
   if(h)select(...h)
   else {cut=null;onBlank?.()}
  },
  wheel(e,p,delta){
   if(e.shiftKey)orbit(delta*.7,0)
   else zoom(Math.exp(-delta*(e.ctrlKey ? .006 : .0015)),p.x,p.y)
  }
 })
 function frame(t){
  requestAnimationFrame(frame)
  if(t-lastFrame<(depth?15:31))return
  let w=get();if(!w)return
  const dtFrame=lastFrame>-50?Math.min(80,t-lastFrame):16
  if(w.speed)clock+=dtFrame
  lastFrame=t
  if(cinemaOn){
   const cur=w.people[follow]
   const stale=!cur||cur.dead||['睡觉','午睡'].includes(cur.action)&&(t-cinemaSince>3000)
   if(!cinemaHold&&(stale||t-cinemaSince>=cinemaDur))cutCinema(t,w)
   if(depth&&w.speed)angle=(angle+dtFrame*0.000045)%(2*Math.PI)
  }
  const tracked=w.people[follow]
  povBlend+=((povOn?1:0)-povBlend)*Math.min(1,dtFrame/260)
  if(Math.abs(povBlend-(povOn?1:0))<.004)povBlend=povOn?1:0
  if(povOn&&!tracked)stopPOV(true)
  if(tracked?.activity?.type==='visit')plot=tracked.activity.zone
  const roomId=tracked?tracked.inside:cut
  const room=canOpenRoom(w,B[roomId])?roomId:null
  if(layer)layer.hidden=!depth
  canvas.classList.toggle('overlay',depth)
  let night=w.t%1440<345||w.t%1440>1140
  const season=seasonOf(w.t).index
  const signature=JSON.stringify([depth,night,season,w.layoutVersion,w.skyIslands,w.institutions?.map(b=>[b.x,b.y]),w.routes?.map(r=>r.stops.map(s=>[s.x,s.y])),w.plots.map(l=>[l.slot,l.kind,l.industryKey,l.name,l.open,l.closed]),w.districts?.map(d=>[d.developed,d.x,d.y])])
  if(layout!==signature+'|'+room){
   const changed=layout?.split('|')[0]!==signature
   layout=signature+'|'+room
   if(changed)bg=ground(w.plots,night,w)
   if(depth)gpu.bake(bg,pen=>{
    // 严格分层防 Z-fighting 的纯 3D 矢量道路系统（全部使用 decal 不投自阴影材质，标线精准退让路口绝不重叠！）
    const drawQuad=(a1,b1,a2,b2,hw,z,col,nx,ny)=>{
     const p1=[a1+nx*hw,b1+ny*hw,z],p2=[a1-nx*hw,b1-ny*hw,z],p3=[a2-nx*hw,b2-ny*hw,z],p4=[a2+nx*hw,b2+ny*hw,z]
     pen.tri(p1,p2,p3,col,'decal');pen.tri(p1,p3,p4,col,'decal')
    }
    const flatRoad=(x1,y1,x2,y2,rw=42,trimA=44,trimB=44)=>{
     const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy);if(len<1)return
     const ux=dx/len,uy=dy/len,nx=-uy,ny=ux
     const horiz=Math.abs(dx)>=Math.abs(dy)
     // 严格分级 Z 高度：路缘石(0.05) < 人行道(0.09) < 沥青(0.14/0.148) < 白边线(0.24) < 双黄/虚线(0.27)
     drawQuad(x1,y1,x2,y2,rw/2+15,0.05,'#aba392',nx,ny)
     drawQuad(x1,y1,x2,y2,rw/2+12,0.09,'#d4cdbc',nx,ny)
     drawQuad(x1,y1,x2,y2,rw/2,horiz?0.14:0.148,'#454c56',nx,ny)
     if(len>trimA+trimB+8){
      const sx=x1+ux*trimA,sy=y1+uy*trimA,ex=x2-ux*trimB,ey=y2-uy*trimB
      const usable=len-trimA-trimB
      // 道路两侧清晰白实边线（退让路口斑马线，绝不交叉）
      for(const edge of [-(rw/2-1.2),rw/2-1.2]){
       drawQuad(sx+nx*edge,sy+ny*edge,ex+nx*edge,ey+ny*edge,0.65,0.24,'#f0ede4',nx,ny)
      }
      // 精准对齐的双黄中心线（退让路口斑马线与停止线，零重叠）
      for(const off of [-1.7,1.7]){
       drawQuad(sx+nx*off,sy+ny*off,ex+nx*off,ey+ny*off,0.65,0.27,'#efc654',nx,ny)
      }
      // 居中对齐的白色虚线车道
      if(rw>=26&&usable>24){
       const step=28,dash=13
       const count=Math.max(1,Math.floor((usable-10)/step))
       const startOff=(usable-(count*step-step+dash))/2
       for(const laneOff of [-rw*0.26,rw*0.26]){
        const ox=nx*laneOff,oy=ny*laneOff
        for(let k=0;k<count;k++){
         const d1=startOff+k*step,d2=d1+dash
         drawQuad(sx+ux*d1+ox,sy+uy*d1+oy,sx+ux*d2+ox,sy+uy*d2+oy,0.58,0.27,'#f4f1e8',nx,ny)
        }
       }
      }
     }
    }
    const drawInst3D=(kind,ix,iy)=>{
     pen.box(ix,iy,0.16,126,86,0.24,'#c9c2b2')
     if(kind==='fire'){
      pen.box(ix,iy-6,18,74,42,36,'#f0ede8')
      pen.box(ix,iy-6,37,78,46,3.5,'#c9382e')
      pen.box(ix,iy+15.4,11,54,0.8,18,'#b52d24')
      pen.box(ix-46,iy-12,30,18,18,60,'#d44438')
      pen.box(ix-46,iy-12,61,20,20,2.5,'#f0ede8')
      pen.box(ix+18,iy+28,5.5,32,12,9,'#d9342b')
      pen.box(ix+12,iy+28,11.5,24,4,3,'#dfe5ea')
     }else if(kind==='police_sub'){
      pen.box(ix,iy-4,16,66,40,32,'#eef2f5')
      pen.box(ix,iy-4,33,70,44,3,'#244b7a')
      pen.box(ix,iy+16.5,22,42,1.2,6,'#1f426b')
      pen.ball(ix,iy+17.2,22,2.6,1,2.6,'#f2c85b')
      pen.box(ix+36,iy+22,6,10,10,12,'#2d5687')
     }else if(kind==='court'){
      pen.box(ix,iy-4,20,82,46,40,'#e9e2d2')
      pen.box(ix,iy+22,2,46,10,4,'#d8d0be')
      for(const u of [-26,-16,-6,6,16,26])pen.rod(ix+u,iy+20,3,ix+u,iy+20,38,1.5,'#f6f2e8')
      pen.tri([ix-34,iy+21,39],[ix,iy+21,54],[ix+34,iy+21,39],'#dfd6c3')
      pen.ball(ix,iy+22,44,4.2,1.2,4.2,'#d9382e')
      pen.ball(ix,iy+22.6,44,2.4,0.8,2.4,'#f2c85b')
     }else if(kind==='clinic_sub'){
      pen.box(ix,iy-4,15,64,38,30,'#f4f7f8')
      pen.box(ix,iy-4,31,68,42,3,'#2b7a78')
      pen.box(ix,iy+15.6,18,12,1.2,3.5,'#d9382e')
      pen.box(ix,iy+15.6,18,3.5,1.2,12,'#d9382e')
      pen.box(ix+18,iy+26,5,24,11,9,'#ffffff')
      pen.box(ix+18,iy+26,9.8,8,4,1.2,'#2a6fdb')
     }else if(kind==='prison'){
      // 扩建版拾光监狱大监区（196×136）：双监舍楼 + 独立监狱食堂 + 宽阔放风操场 + 四角高哨塔 + 灰石高墙与大铁门
      pen.box(ix,iy,0.16,204,144,0.24,'#9da3a8') // 监狱水泥大院地面
      pen.box(ix,iy+20,0.22,168,72,0.18,'#8c9690') // 南侧宽阔放风操场
      // 北侧双监舍主楼 + 东侧监狱食堂
      pen.box(ix-36,iy-36,16,74,34,32,'#6e7378')
      pen.box(ix-36,iy-36,33,78,38,2.5,'#4c5156')
      pen.box(ix+44,iy-36,14,62,32,28,'#767c82') // 监狱食堂与改造车间
      pen.box(ix+44,iy-36,29,66,36,2.5,'#4f555b')
      // 四周高墙围院 + 南侧大铁门
      pen.box(ix,iy+64,10,196,4.5,20,'#7c8186')
      pen.box(ix,iy-64,10,196,4.5,20,'#7c8186')
      pen.box(ix-96,iy,10,4.5,132,20,'#7c8186')
      pen.box(ix+96,iy,10,4.5,132,20,'#7c8186')
      pen.box(ix,iy+64,9,28,5.5,18,'#2f3337') // 铁门
      // 操场长椅与简易篮球架
      for(const bx of [-52,52])pen.box(ix+bx,iy+46,2.2,24,4.5,2.4,'#8f6a4a')
      pen.rod(ix+74,iy+18,0.2,ix+74,iy+18,20,0.8,'#4f575e')
      pen.box(ix+71,iy+18,19,1.2,10,7,'#eef2f5')
      // 四角高耸瞭望哨塔
      for(const [tx,ty] of [[-94,-62],[94,-62],[-94,62],[94,62]]){
       pen.box(ix+tx,iy+ty,22,12,12,44,'#5d6266')
       pen.box(ix+tx,iy+ty,45,15,15,3.2,'#3e4246')
      }
     }else if(kind==='army'){
      pen.box(ix,iy-12,18,78,38,36,'#52634a')
      pen.box(ix,iy-12,37,82,42,3,'#3c4a36')
      pen.box(ix,iy+22,0.28,92,30,0.25,'#768c5e')
      pen.box(ix-46,iy-16,14,12,12,28,'#4a5942')
      pen.rod(ix-46,iy-16,28,ix-46,iy-16,46,0.9,'#a5b0a0')
      pen.ball(ix-46,iy-16,47,6,3,6,'#cfd6cc')
      pen.box(ix+44,iy+24,6,11,11,12,'#3c4a36')
     }
    }
    // 唯一统一大城「拾光城」：全城主干道 + 机构/机场接驳支路全部以纯 3D 分层矢量渲染（节点度数判别真路口，精准对齐斑马线与双黄线！）
    const deg=new Map()
    const nKey=n=>Math.round(n.x)+','+Math.round(n.y)
    for(const rd of roads)for(let i=0;i<rd.length;i++){
     const k=nKey(rd[i])
     const add=(i>0?1:0)+(i<rd.length-1?1:0)
     deg.set(k,(deg.get(k)||0)+add)
    }
    // 先铺设所有圆滑路口底盘（严格分层：路缘石 0.055 < 人行道 0.095 < 沥青 0.155，全部使用 decal 不投自阴影）
    const drawnNode=new Set()
    for(const rd of roads)for(const n of rd){
     const k=nKey(n);if(drawnNode.has(k))continue;drawnNode.add(k)
     pen.ball(n.x,n.y,0.055,36,36,0.01,'#aba392','decal')
     pen.ball(n.x,n.y,0.095,33,33,0.01,'#d4cdbc','decal')
     pen.ball(n.x,n.y,0.155,21,21,0.01,'#454c56','decal')
    }
    for(const rd of roads){
     for(let i=1;i<rd.length;i++){
      const a=rd[i-1],b=rd[i]
      const isJuncA=(deg.get(nKey(a))||0)>=3,isJuncB=(deg.get(nKey(b))||0)>=3
      const trimA=isJuncA?44:22,trimB=isJuncB?44:22
      flatRoad(a.x,a.y,b.x,b.y,42,trimA,trimB)
      // 仅在真正三叉/十字路口绘制垂直对齐的唯一一套清晰斑马线 + 停止线（退让路口中心 33/40.5，绝不重叠！）
      const dxR=b.x-a.x,dyR=b.y-a.y,lenR=Math.hypot(dxR,dyR)
      const isBridgeSeg=rd.bridge
      if(isBridgeSeg){
       const yaw=Math.atan2(dyR,dxR),x=(a.x+b.x)/2,y=(a.y+b.y)/2
       pen.box(x,y,-9,lenR,70,18,'#8191a1',yaw)
       for(const sign of [-1,1]){
        const nx=-sign*dyR/lenR*34,ny=sign*dxR/lenR*34
        pen.box(x+nx,y+ny,4,lenR-82,3,8,'#dee8ed',yaw)
        pen.box(x+nx,y+ny,-15,lenR,5,13,'#59748b',yaw)
       }
      }
      if(lenR>104&&!isBridgeSeg){
       const ux=dxR/lenR,uy=dyR/lenR,nx=-uy,ny=ux
       if(isJuncA){
        const cxZ=a.x+ux*33,cyZ=a.y+uy*33
        for(let s=-15;s<=15;s+=5)drawQuad(cxZ-ux*4.5+nx*s,cyZ-uy*4.5+ny*s,cxZ+ux*4.5+nx*s,cyZ+uy*4.5+ny*s,1.3,0.28,'#f4f1e8',nx,ny)
        drawQuad(a.x+ux*40.5+nx*1.8,a.y+uy*40.5+ny*1.8,a.x+ux*40.5+nx*19.2,a.y+uy*40.5+ny*19.2,0.85,0.28,'#f4f1e8',-ux,-uy)
       }
       if(isJuncB){
        const cxZ=b.x-ux*33,cyZ=b.y-uy*33
        for(let s=-15;s<=15;s+=5)drawQuad(cxZ-ux*4.5+nx*s,cyZ-uy*4.5+ny*s,cxZ+ux*4.5+nx*s,cyZ+uy*4.5+ny*s,1.3,0.28,'#f4f1e8',nx,ny)
        drawQuad(b.x-ux*40.5-nx*1.8,b.y-uy*40.5-ny*1.8,b.x-ux*40.5-nx*19.2,b.y-uy*40.5-ny*19.2,0.85,0.28,'#f4f1e8',ux,uy)
       }
      }
     }
    }
    const useGltf=!!gpu.gltf?.isReady()
    if(useGltf){
     gpu.gltf.syncBuildings(B,w.plots,room)
     gpu.gltf.syncNature(4+(w.skyIslands?.length||0),B,roads,w.routes,w.institutions,season)
    }
    village(pen,B.filter(b=>b.id!==room&&(b.id<baseCount||w.plots[b.id-baseCount]?.open)&&(!useGltf||!usesGltfBuilding(b,room,w.plots))),night,season)
    park(pen,B[7].x,B[7].y)
    // 沿街与镇郊撒入更茂密的四季 3D 树木与 3D 小区牌楼（春季柔粉樱花 + 奶油抹茶绿）
    const leafPal=[['#629956','#87bf6b','#f5afc4'],['#528a49','#7bb562','#a2cf7e'],['#c87b40','#e3a04c','#f2cb68'],['#6e7f79','#a4b3ae','#eef3f5']][season]
    const pinePal=[['#3c7354','#5ca16b','#7bc282'],['#35694c','#4d8a5b','#6ba86e'],['#49694f','#6e8554','#9ea05a'],['#4b615d','#7d948f','#f0f5f7']][season]
    for(const r of w.routes||[])for(const st of r.stops){
     const end=st.y+(r.kind==='air'?40:30)
     pen.box(st.x,(st.gateY+end)/2,.08,16,st.gateY-end,.12,'#d9c9ad')
    }
    // 渲染四大公共安全、司法与国防应急机构（消防救援大队、南岸派出所、拾光人民法院、驻镇卫戍营）
    for(const inst of w.institutions||[]){
     drawInst3D(inst.kind,inst.x,inst.y)
    }
    // 路边 3D 垃圾桶（公园 7 号的垃圾桶放在西南入口草地边，避开池塘水面）
    for(const bid of w.sanitation?.bins||[]){
     const bb=B[bid];if(!bb)continue
     const bx=bid===7?bb.x-54:bb.x+32,by=bid===7?bb.y+34:bb.y+28
     pen.box(bx,by,5.6,7.4,7.4,11.2,'#4d7863')
     pen.box(bx,by,11.6,8.2,8.2,1.5,'#355445')
    }
    const {x:dx,y:dy}=slots[38]
    pen.box(dx,dy,0.3,72,46,0.6,'#b3afa5')
    pen.box(dx,dy-10,12,64,24,24,'#60876d')
    pen.box(dx,dy-10,25.2,68,28,2.4,'#3e5c48')
    for(const u of [-18,0,18])pen.box(dx+u,dy+10,4,13,12,8,u<0?'#568265':u>0?'#5f7f9e':'#b88848')
    // 快递驿站 3D 货柜亭（位于超市东侧草坪）
    if(B[0]){
     const ex=B[0].x+62,ey=B[0].y+10
     pen.box(ex,ey,7,20,14,14,'#f0ede4')
     pen.box(ex,ey,14.8,23,17,1.8,'#d4742c')
     for(const px of [-5,0,5])pen.box(ex+px,ey+7.4,5.5,4,0.8,8,'#e5a23e')
    }
    // 公园内草地步行小径与木质四角凉亭（连接入口、秋千、长椅与西侧钓鱼栈桥）
    if(B[7]){
     const pk=B[7]
     pen.box(pk.x-18,pk.y+36,0.16,12,56,0.32,'#c7b892')
     pen.box(pk.x-32,pk.y+6,0.16,38,10,0.32,'#c7b892')
     pen.box(pk.x-44,pk.y-12,0.16,12,32,0.32,'#c7b892')
     pen.box(pk.x-12,pk.y-12,0.16,44,10,0.32,'#c7b892')
     pen.box(pk.x+2,pk.y+12,0.16,10,22,0.32,'#c7b892')
     // 公园凉亭（红柱 + 灰瓦攒尖顶 + 底座）
     const gx=pk.x-38,gy=pk.y+14
     pen.box(gx,gy,0.8,22,22,1.6,'#cfc7b4')
     for(const sx of [-8.5,8.5])for(const sy of [-8.5,8.5])pen.rod(gx+sx,gy+sy,1.2,gx+sx,gy+sy,18,1.1,'#9e4234')
     pen.box(gx,gy,19,26,26,2.2,'#4f5b61')
     pen.box(gx,gy,22,18,18,3.2,'#445056')
     pen.ball(gx,gy,25.5,3.2,3.2,3.2,'#c99f42')
    }
    // 3D 多站点轨道交通与双进出站口（进站口 / 出站口 / 闸机 / 到站指示灯）
    for(const rt of w.routes||[]){
     const stops=rt.stops||[]
     if(rt.kind==='hsr'){
      for(let i=1;i<stops.length;i++){
       const a=stops[i-1],b=stops[i]
       // 抬升为高架高铁桥梁（z=16），避免与地面道路、红绿灯或低矮屋顶穿插！
       const dxR=b.x-a.x,dyR=b.y-a.y,lenR=Math.hypot(dxR,dyR)||1
       const nxR=-dyR/lenR,nyR=dxR/lenR,zh=16
       pen.rod(a.x,a.y,zh,b.x,b.y,zh,5.8,'#9ea6aa')
       pen.rod(a.x+nxR*5.5,a.y+nyR*5.5,zh+1.6,b.x+nxR*5.5,b.y+nyR*5.5,zh+1.6,0.85,'#cfd6da')
       pen.rod(a.x-nxR*5.5,a.y-nyR*5.5,zh+1.6,b.x-nxR*5.5,b.y-nyR*5.5,zh+1.6,0.85,'#cfd6da')
       pen.rod(a.x+nxR*2.8,a.y+nyR*2.8,zh+1.2,b.x+nxR*2.8,b.y+nyR*2.8,zh+1.2,0.55,'#d9e0e3')
       pen.rod(a.x-nxR*2.8,a.y-nyR*2.8,zh+1.2,b.x-nxR*2.8,b.y-nyR*2.8,zh+1.2,0.55,'#d9e0e3')
       const piers=Math.max(2,Math.floor(lenR/110))
       for(let k=1;k<piers;k++){
        const u=k/piers,px=a.x+dxR*u,py=a.y+dyR*u
        if(!islandAt(px,py,6)||roads.some(rd=>rd.bridge&&Math.abs(rd[0].x-px)<50))continue
        pen.box(px,py,zh/2,7.5,7.5,zh,'#7f878b')
        pen.box(px,py,zh-1.6,12,12,2.6,'#8d9599')
        // 接触网龙门架 + 两侧隔音屏障立柱，高铁高架观感更现代
        if(k%2===0){
         pen.rod(px+nxR*6.5,py+nyR*6.5,zh+1.5,px+nxR*6.5,py+nyR*6.5,zh+15,0.45,'#647078')
         pen.rod(px-nxR*6.5,py-nyR*6.5,zh+1.5,px-nxR*6.5,py-nyR*6.5,zh+15,0.45,'#647078')
         pen.rod(px+nxR*6.5,py+nyR*6.5,zh+14.5,px-nxR*6.5,py-nyR*6.5,zh+14.5,0.4,'#78868f')
        }
       }
      }
      for(let si=0;si<stops.length;si++){
       const st=stops[si],arrived=rt.stopIdx===si&&rt.dwell>0
       // 高架贯穿式现代高铁站：按前后轨道切线自动旋转对齐，轨道(z=16)从高架站台中央贯通穿过，彻底告别轨道捅穿蓝盒子！
       const prevS=stops[Math.max(0,si-1)],nextS=stops[Math.min(stops.length-1,si+1)]
       const stYaw=Math.atan2(nextS.y-prevS.y,nextS.x-prevS.x)
       const cs=Math.cos(stYaw),ss=Math.sin(stYaw)
       const stPt=(lx,ly)=>[st.x+lx*cs-ly*ss,st.y+lx*ss+ly*cs]
       // 桥下 1F 落客/检票大厅（z = 0..12，绝不挡住 z = 16 高架轨道！）
       pen.box(st.x,st.y,5.5,76,34,11,'#e2e8ed',stYaw)
       // 高架层两侧岛式站台板（z = 16.5，留出正中 16px 轨行区让列车穿行）
       for(const sy of [-15,15]){
        const [px,py]=stPt(0,sy)
        pen.box(px,py,16.5,74,10,2.2,'#d4dde3',stYaw)
        pen.box(px,py,17.8,72,1.4,0.4,'#f2c94c',stYaw) // 黄色安全线
        // 站台钢结构立柱撑起顶部大跨度高架雨棚（z = 34，远高于高铁车顶 z = 27.5！）
        for(const lx of [-28,0,28]){
         const [cx0,cy0]=stPt(lx,sy)
         pen.rod(cx0,cy0,17,cx0,cy0,34,0.8,'#4f6370')
        }
       }
       // 顶部通透高架风雨棚（悬空覆于轨道上方 z = 34.5）
       pen.box(st.x,st.y,34.5,80,44,2.4,'#2c679c',stYaw)
       pen.box(st.x,st.y,36.2,68,26,1.2,'#9ccbe8',stYaw) // 采光天窗
       // 拐角平滑圆墩承台，衔接两侧高架桥零尖角断口
       pen.ball(st.x,st.y,15.5,10,10,2.2,'#8d969c')
       // 到站指示灯（列车停靠时亮翠绿）
       const [lx0,ly0]=stPt(36,-18)
       pen.rod(lx0,ly0,35,lx0,ly0,43,0.7,'#3c474a')
       pen.ball(lx0,ly0,44,3.2,3.2,3.2,arrived?'#4aff80':'#ffbe4d')
       let nearN=null,bestD=1e9
       for(const rd of roads)for(const n of rd){const d=Math.hypot(n.x-st.x,n.y-st.y);if(d<bestD){bestD=d;nearN=n}}
       if(nearN&&bestD<420){
        const ax=st.x,ay=st.y,bx=nearN.x,by=nearN.y
        const hitMid=B.some(b=>{
         if(!b)return false
         const vx=bx-ax,vy=by-ay,l2=vx*vx+vy*vy||1
         const t=Math.max(0.05,Math.min(0.95,((b.x-ax)*vx+(b.y-ay)*vy)/l2))
         return Math.hypot(b.x-(ax+vx*t),b.y-(ay+vy*t))<72
        })
        if(!hitMid)pen.rod(ax,ay,0.16,bx,by,0.16,6.5,'#c7b892')
        else{
         pen.rod(ax,ay,0.16,ax,by,0.16,6.0,'#c7b892')
         pen.rod(ax,by,0.16,bx,by,0.16,6.0,'#c7b892')
        }
       }
      }
     }else if(rt.kind==='metro'){
      // 地铁为地下线路，不在地面画横穿房屋/道路的丑陋直连绿线！仅渲染各站立体进出站口与指示灯。
      for(let si=0;si<stops.length;si++){
       const st=stops[si],arrived=rt.stopIdx===si&&rt.dwell>0
       // 进站口（西侧，绿色雨棚 + 护栏）
       pen.box(st.x-15,st.y,5.5,14,12,11,'#d9ece5')
       pen.box(st.x-15,st.y,11.8,18,16,1.8,'#2e8b6a')
       pen.box(st.x-15,st.y+7,2.5,10,1.2,5,'#355c4c')
       // 出站口（东侧，蓝色雨棚 + 护栏）
       pen.box(st.x+15,st.y,5.5,14,12,11,'#dbe8f5')
       pen.box(st.x+15,st.y,11.8,18,16,1.8,'#2b6296')
       pen.box(st.x+15,st.y+7,2.5,10,1.2,5,'#2c4866')
       // 中央闸机通道与站点状态指示灯柱
       pen.box(st.x,st.y,1.6,16,8,3.2,'#9ba6a8')
       pen.rod(st.x,st.y-9,0.2,st.x,st.y-9,22,0.8,'#2e8b6a')
       pen.ball(st.x,st.y-9,23,3.2,3.2,3.2,arrived?'#4aff80':'#34c78e')
      }
     }else if(rt.kind==='air'){
      for(const st of stops){
       // 超大 3D 机场跑道、双滑行道边灯、宽阔航站楼、廊桥与高耸塔台
       pen.box(st.x,st.y,0.28,420,62,0.56,'#4a5258')
       pen.box(st.x,st.y,0.58,412,56,0.12,'#555f66')
       for(let i=-170;i<=170;i+=38)pen.box(st.x+i,st.y,0.66,22,2.8,0.15,'#f7f3df')
       for(let i=-190;i<=190;i+=60)for(const sy of [-29,29])pen.ball(st.x+i,st.y+sy,1.4,1.6,1.6,1.6,night?'#ffd966':'#e0d28b')
       pen.box(st.x,st.y-72,18,150,48,36,'#dce6ec')
       // 机场迎宾大道已直接融入 ground() 圆角主路网，此处仅绘制航站楼/廊桥/塔台，绝无生硬拼接切口！
       pen.box(st.x,st.y-72,37.5,158,54,3,'#3e6385')
       pen.box(st.x,st.y-46,11,14,18,22,'#c7d4dc') // 廊桥
       pen.box(st.x+92,st.y-72,38,24,24,76,'#cfdbe2')
       pen.box(st.x+92,st.y-72,78,30,30,11,'#6ba8c7')
       pen.box(st.x-42,st.y-46,7,22,12,14,'#d9f0e4')
       pen.box(st.x+42,st.y-46,7,22,12,14,'#dbe9f7')
      }
     }
    }
    // 未开垦新城规划地块（东岭新城 / 南湾新区：大片平整待开发空地 + 四角界桩 + 围挡桩 + 规划公示牌）
    for(const ds of w.districts||[]){
     if(ds.developed)continue
     const hw=(ds.w||340)/2,hh=(ds.h||240)/2
     // 淡土黄土地勘测底垫
     pen.box(ds.x,ds.y,0.16,hw*2-8,hh*2-8,0.32,'#c7be90')
     // 规划虚线感围挡细梁
     for(const sx of [-hw,hw])pen.box(ds.x+sx,ds.y,2.2,3,hh*2,4.4,'#d9a536')
     for(const sy of [-hh,hh])pen.box(ds.x,ds.y+sy,2.2,hw*2,3,4.4,'#d9a536')
     // 四角高界桩（黄黑警示帽）
     for(const sx of [-hw,hw])for(const sy of [-hh,hh]){
      pen.box(ds.x+sx,ds.y+sy,7,7,7,14,'#d9a536')
      pen.box(ds.x+sx,ds.y+sy,15.5,8,8,3.2,'#343a40')
     }
     // 沿边均匀立柱
     for(let px=-hw+48;px<=hw-48;px+=56)for(const sy of [-hh,hh])pen.box(ds.x+px,ds.y+sy,4.2,4.5,4.5,8.4,'#b8882b')
     for(let py=-hh+44;py<=hh-44;py+=52)for(const sx of [-hw,hw])pen.box(ds.x+sx,ds.y+py,4.2,4.5,4.5,8.4,'#b8882b')
     // 南侧规划公示牌
     pen.box(ds.x-10,ds.y+hh+2,6,2.2,2.2,12,'#5e4934')
     pen.box(ds.x+10,ds.y+hh+2,6,2.2,2.2,12,'#5e4934')
     pen.box(ds.x,ds.y+hh+2,11.5,32,2.2,12,'#e5d6a4')
    }
    // 精确检测道路线段距离与机场/站点/未开垦区占地，彻底禁止任何 3D 树木长在马路、跑道、站台或空地内。
    const nearRoad=(tx,ty)=>{
     for(const rd of roads)for(let i=1;i<rd.length;i++){
      const ax=rd[i-1].x,ay=rd[i-1].y,bx=rd[i].x,by=rd[i].y
      const vx=bx-ax,vy=by-ay,len2=vx*vx+vy*vy||1
      const tProj=Math.max(0,Math.min(1,((tx-ax)*vx+(ty-ay)*vy)/len2))
      if(Math.hypot(tx-(ax+vx*tProj),ty-(ay+vy*tProj))<48)return true
     }
     return false
    }
    const nearInfra=(tx,ty)=>{
     for(const rt of w.routes||[])for(const st of rt.stops||[]){
      if(rt.kind==='air'&&tx>st.x-255&&tx<st.x+255&&ty>st.y-135&&ty<st.y+62)return true
      if(rt.kind==='hsr'&&tx>st.x-38&&tx<st.x+86&&ty>st.y-68&&ty<st.y+68)return true
      if(rt.kind==='metro'&&Math.abs(tx-st.x)<48&&Math.abs(ty-st.y)<40)return true
     }
     for(const ds of w.districts||[])if(!ds.developed){
      const hw=(ds.w||340)/2+16,hh=(ds.h||240)/2+16
      if(Math.abs(tx-ds.x)<hw&&Math.abs(ty-ds.y)<hh)return true
     }
     return false
    }
    let ts=131
    const tr=n=>{ts=(ts*16807)%2147483647;return Math.floor(ts/2147483647*n)}
    // 1) 农场木栅栏与公共建筑门前石板花箱（打破孤立感，增强地方感与街道层次）
    for(const fid of [4,5]){
     const fb=B[fid];if(!fb)continue
     for(let u=-68;u<=68;u+=17)for(const v of [-48,48])pen.box(fb.x+u,fb.y+v,4,2.4,2.4,8,'#7b5838')
     for(const v of [-48,48])pen.box(fb.x,fb.y+v,5.5,138,1.4,1.6,'#9b7148')
     for(const u of [-68,68])pen.box(fb.x+u,fb.y,5.5,1.4,98,1.6,'#9b7148')
    }
    for(const sid of [0,1,2,3,8,9,42,44,45,46,47,53,54]){
     const sb=B[sid];if(!sb||sid===room)continue
     // 门前微广场铺装 + 两侧矮花箱与灌木（剖视查看室内时隐藏，绝不穿进地板！）
     pen.box(sb.x,sb.y+38,0.14,108,22,0.28,'#cfc7b4')
     for(const sx of [-42,42]){
      pen.box(sb.x+sx,sb.y+38,2.8,14,10,5.6,'#9b8f7e')
      pen.ball(sb.x+sx,sb.y+38,6.8,5.8,4.2,3.4,leafPal[1])
      if(sid%2===0)pen.ball(sb.x+sx+2.2,sb.y+37,8.8,1.7,1.7,1.5,'#e88b9c')
     }
    }
    // 2) 街区路边公交候车亭与长椅（沿主干道节奏布设）
    for(const rd of roads)for(let i=1;i<rd.length;i++){
     const ax=rd[i-1].x,ay=rd[i-1].y,bx=rd[i].x,by=rd[i].y
     const len=Math.hypot(bx-ax,by-ay)
     if(rd.bridge||len<240)continue
     const mx=(ax+bx)/2,my=(ay+by)/2,nx=-(by-ay)/len,ny=(bx-ax)/len
     const sx=mx+nx*34,sy=my+ny*34
     if(Math.abs(sx-740)<70||nearInfra(sx,sy)||B.some(b=>Math.abs(sx-b.x)<82&&sy>b.y-68&&sy<b.road.y+46))continue
     const yaw=Math.atan2(by-ay,bx-ax)
     if((i+Math.floor(len))%3===0){
      pen.box(sx,sy,1.5,24,8,3,'#9e7348',yaw)
      pen.box(sx,sy,14,28,10,1.6,'#3c6e5b',yaw)
      pen.rod(sx-Math.cos(yaw)*10,sy-Math.sin(yaw)*10,0.4,sx-Math.cos(yaw)*10,sy-Math.sin(yaw)*10,14,0.8,'#4f5a5c')
      pen.rod(sx+Math.cos(yaw)*10,sy+Math.sin(yaw)*10,0.4,sx+Math.cos(yaw)*10,sy+Math.sin(yaw)*10,14,0.8,'#4f5a5c')
     }else{
      // 绿化花坛灌木带
      pen.ball(sx,sy,3.2,8.5,5.5,4.0,leafPal[0])
      pen.ball(sx+Math.cos(yaw)*9,sy+Math.sin(yaw)*9,2.8,6.2,4.8,3.4,leafPal[1])
      if((i+Math.floor(sx))%2===0)pen.ball(sx-Math.cos(yaw)*6,sy-Math.sin(yaw)*6,4.2,2.1,2.1,1.7,'#f0b35e')
     }
    }
    // 3) 高级多层树冠林木簇（四层错落明暗层次 + 锥形树干 + 大疏大密，近看精致、远看如手绘森林群落）
    for(let x=-3400;x<4800;x+=340)for(let y=-2200;y<3400;y+=340){
     if(tr(10)<4)continue
     const cxG=x+tr(140)-70,cyG=y+tr(140)-70
     if(Math.abs(cxG-740)<95||nearRoad(cxG,cyG)||nearInfra(cxG,cyG)||B.some(b=>Math.abs(cxG-b.x)<110&&cyG>b.y-85&&cyG<b.road.y+55))continue
     const groveType=tr(4)
     const count=3+tr(4)
     for(let c=0;c<count;c++){
      const gx=cxG+tr(100)-50,gy=cyG+tr(88)-44
      const island=islandAt(gx,gy,4+(w.skyIslands?.length||0))
      if(!island||Math.abs(gy-island.y)>870||w.institutions.some(i=>Math.hypot(i.x-gx,i.y-gy)<120)||nearRoad(gx,gy)||nearInfra(gx,gy)||B.some(b=>Math.abs(gx-b.x)<86&&gy>b.y-70&&gy<b.road.y+45))continue
      const sc=1.55+tr(68)/100
      pen.ball(gx+2,gy+2,0.18,11*sc,9.5*sc,0.1,'#34592a') // 树下柔和接触影
      if(groveType===0){
       // 错落冷杉松树（三层塔冠 + 渐细树干）
       pen.rod(gx,gy,0.2,gx,gy,15*sc,1.6*sc,'#543928')
       pen.ball(gx,gy,18*sc,11.2*sc,11.2*sc,7.2*sc,pinePal[0])
       pen.ball(gx,gy,26*sc,8.8*sc,8.8*sc,6.5*sc,pinePal[1])
       pen.ball(gx,gy,33*sc,5.6*sc,5.6*sc,5.4*sc,pinePal[2])
      }else if(season===0&&groveType===1){
       // 多层错落吉卜力粉樱树（暗粉底冠 + 柔粉中冠 + 奶油粉顶冠）
       pen.rod(gx,gy,0.2,gx,gy,15*sc,1.55*sc,'#59382e')
       pen.ball(gx-4.5*sc,gy+2.8*sc,19*sc,9.2*sc,8.8*sc,7.4*sc,'#d86c90')
       pen.ball(gx+4.8*sc,gy-2.2*sc,21*sc,8.6*sc,8.4*sc,7.2*sc,'#ee8fae')
       pen.ball(gx,gy,25*sc,10.2*sc,9.8*sc,7.8*sc,'#f7aec6')
       pen.ball(gx+1.8*sc,gy-1.5*sc,29*sc,6.2*sc,6.0*sc,4.8*sc,'#ffd2e2')
      }else{
       // 四层浓郁翠绿阔叶树（深荫底层 + 翡翠中层 + 暖绿向阳顶冠）
       pen.rod(gx,gy,0.2,gx,gy,15*sc,1.6*sc,'#543928')
       pen.ball(gx-5.0*sc,gy+3.0*sc,19*sc,9.4*sc,9.0*sc,7.6*sc,'#366b2f')
       pen.ball(gx+5.2*sc,gy-2.0*sc,21*sc,8.8*sc,8.6*sc,7.4*sc,'#46823a')
       pen.ball(gx,gy,25*sc,10.4*sc,10.0*sc,8.2*sc,'#5a9944')
       pen.ball(gx+2.0*sc,gy-1.8*sc,29.5*sc,6.4*sc,6.2*sc,5.0*sc,'#78b556')
      }
     }
    }
   })
  }
  let W=canvas.clientWidth,H=canvas.clientHeight,d=Math.min(1.5,devicePixelRatio)
  const animatingPOV=Math.abs(povBlend-(povOn?1:0))>.004
  let view=[room,angle,pitch.toFixed(3),depth,plot,cx,cy,z,follow,cinemaOn,povOn,povBlend.toFixed(2),labels,hover,W,H,d,w.t,w.events[0]?.id,w.weather,w.speed].join()
  if(!w.speed&&!animatingPOV&&previousView===view)return
  previousView=view
  if(w.speed){
   if(lastWorldT!==null&&w.t>lastWorldT){
    const elapsed=t-lastWorldAt
    if(elapsed>200&&elapsed<3000)tickMs=tickMs*.7+elapsed*.3
    lastWorldAt=t
   }else if(lastWorldT===null)lastWorldAt=t
   lastWorldT=w.t
  }else lastWorldT=w.t
  const movePeriod=Math.max(1000,Math.min(1800,tickMs*1.12))
  if(canvas.width!==Math.round(W*d)||canvas.height!==Math.round(H*d)){canvas.width=W*d;canvas.height=H*d}
  if(depth&&(layer.width!==canvas.width||layer.height!==canvas.height)){layer.width=canvas.width;layer.height=canvas.height}
  c=ctx;c.setTransform(d,0,0,d,0,0);c.imageSmoothingEnabled=depth
  scale=Math.max(.72,Math.max(W/944,H/610))*z
  document.getElementById("percent").textContent=Math.round(z*100)+"%"
  let v=w.rescue,v2=w.rescue2
  const inAmb=p=>p.emergency&&(p.action==='乘救护车前往医院'||(v?.state==='送医中'&&v.job?.id===p.id)||(v2?.state==='送医中'&&v2.job?.id===p.id))

  for(let p of w.people){
   if(['ride','drive'].includes(p.journey?.phase)||p.dead||p.inside!=null||inAmb(p)||p.duty&&['出警中','返程'].includes(w.car.state)){pos.delete(p.id);continue}
   let a=pos.get(p.id)
   if(!a){
    a={x:p.x,y:p.y,sx:p.x,sy:p.y,tx:p.x,ty:p.y,start:t,dur:Math.max(900,tickMs),phase:p.phase*6.28,lastMoved:t-10000,yaw:0,step:0,moving:false}
    pos.set(p.id,a)
   }
   if(p.x!==a.tx||p.y!==a.ty){
    const jump=Math.hypot(p.x-a.tx,p.y-a.ty)
    if(jump>120){
     a.x=a.sx=a.tx=p.x;a.y=a.sy=a.ty=p.y;a.start=t;a.dur=Math.max(900,tickMs)
    }else{
     // 教科书级 1-tick 恒速插值缓冲：以当前位置为新起点，在完整 tick 周期内匀速滑向新目标，绝不冲刺或骤停。
     a.sx=a.x;a.sy=a.y;a.tx=p.x;a.ty=p.y
     a.dur=Math.max(850,Math.min(1800,tickMs))
     a.start=t
    }
    a.lastMoved=t
   }
   let x=a.x,y=a.y
   if(!w.speed){
    x=p.x;y=p.y;a.sx=a.tx=p.x;a.sy=a.ty=p.y
   }else{
    const raw=(t-a.start)/a.dur
    // 若下次轮询轻微晚到，允许沿同方向温和外推至 1.22，避免每秒末尾刹车停顿。
    const f=p.path&&!p.wait?Math.min(1.22,Math.max(0,raw)):Math.min(1,Math.max(0,raw))
    x=a.sx+(a.tx-a.sx)*f
    y=a.sy+(a.ty-a.sy)*f
   }
   let step=Math.hypot(x-a.x,y-a.y)
   if(step>.005){
    const tyaw=Math.atan2(a.x-x,y-a.y)
    let diff=((tyaw-(a.yaw??tyaw)+Math.PI*3)%(Math.PI*2))-Math.PI
    a.yaw=((a.yaw??tyaw)+diff*Math.min(1,dtFrame/140)+Math.PI*2)%(Math.PI*2)
   }
   a.moving=w.speed&&(step>.008||(p.path&&!p.wait&&t-a.lastMoved<a.dur*1.45))
   a.step=step;a.phase+=Math.min(.65,step*.48);a.x=x;a.y=y;pos.set(p.id,a)

  }
  function anchor(p){
   if(p.emergency&&v?.job?.id===p.id&&v.state==='送医中')return smooth('ambulance',v,movePeriod)
   if(p.emergency&&v2?.job?.id===p.id&&v2.state==='送医中')return smooth('ambulance2',v2,movePeriod)
   if(p.duty&&['出警中','返程'].includes(w.car.state))return smooth('car',w.car,movePeriod)
   return indoor.get(p.id)||B[p.inside]||pos.get(p.id)||p
  }
  const showTracker=!!tracked&&!povOn
  tracker.hidden=!showTracker
  if(cinemaWrap)cinemaWrap.hidden=!showTracker
  syncCinemaButtons()
  if(tracked){
   let a=B[tracked.inside]||anchor(tracked)
   const tx=a.x,ty=a.y-16
   if(povOn){
    // 从上帝视角平滑过渡到人物背后（过肩视角，面向 TA 前进的方向，看前方的路与建筑）。
    const k=Math.min(1,dtFrame/240)
    cx+=(tx-cx)*k;cy+=(ty-cy)*k
    const tz=depth?3.6:2.75
    z+=(tz-z)*Math.min(1,dtFrame/300)
    if(depth&&a.yaw!=null){
     // 屏幕正前方 -ry 对准人物前进朝向 a.yaw 的精确公式：angle = -a.yaw + PI。
     const targetAngle=((-a.yaw+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)
     let diff=((targetAngle-angle+Math.PI*3)%(Math.PI*2))-Math.PI
     if(Math.abs(diff)>0.08)angle=(angle+diff*Math.min(1,dtFrame/480)+Math.PI*2)%(Math.PI*2)
    }
    vignette.classList.toggle('sleep',['睡觉','午睡'].includes(tracked.action))
   }else if(cinemaOn){
    const k=Math.min(1,dtFrame/260)
    cx+=(tx-cx)*k;cy+=(ty-cy)*k
    const tz=depth?3.1:1.8
    z+=(tz-z)*Math.min(1,dtFrame/420)
    const left=Math.max(1,Math.ceil((cinemaDur-(t-cinemaSince))/1000))
    const stateTag=cinemaHold?'已锁定当前镜头':left+'秒后切镜'
    const title=`🎬 [${cinemaTier}] ${tracked.name} · ${tracked.dead?'已离世':B[tracked.inside]?.name||cinemaReason||tracked.action} · ${stateTag}　×`
    if(tracker.textContent!==title)tracker.textContent=title
   }else{
    cx=tx;cy=ty
    let title='◎ 跟随 '+tracked.name+' · '+(tracked.dead?'已离世':B[tracked.inside]?.name||tracked.action)+'　×'
    if(tracker.textContent!==title)tracker.textContent=title
   }
  }
  ox=W/2-(cos()*cx-sin()*cy)*scale;oy=H/2-(sin()*cx+cos()*cy)*scale*tilt()
  c.clearRect(0,0,W,H)
  stones=graves(w.people).slice(plot*8,plot*8+8).map((p,i)=>({p,...gravePoint(i)}))
  function smooth(key,obj,period){
   let point=vehicles.get(key)||{x:obj.x,y:obj.y}
   if(point.tx!==obj.x||point.ty!==obj.y){point.yaw=Math.atan2(obj.y-point.y,obj.x-point.x);point.sx=point.x;point.sy=point.y;point.tx=obj.x;point.ty=obj.y;point.time=t;vehicles.set(key,point)}
   let f=w.speed?Math.min(1,(t-point.time)/period):1
   point.x=point.sx+(obj.x-point.sx)*f;point.y=point.sy+(obj.y-point.sy)*f
   return point
  }
  function smoothRoad(key,v){
   const pose=vehiclePose(v,w.t)
   const pt=smooth(key,pose,movePeriod)
   pt.roadYaw=pose.yaw
   return pt
  }
  indoor.clear()
  const glowLampsRef=[]
  if(depth){
   const visible=a=>{if(povBlend>.15)return true;const [x,y]=project(a);return x>-45*scale&&y>-45*scale&&x<W+45*scale&&y<H+60*scale}
   const sec=clock/1000
   const mDay=w.t%1440
   const dl=targetDaylight(mDay)
   const wx=w.weather
   const wLight=wx===3||wx===7?0.74:wx===2||wx===8?0.84:wx===1||wx===5?0.9:wx===4?0.95:1
   const wSky=wx===3||wx===7?[0.48,0.55,0.64]:wx===2||wx===8?[0.60,0.68,0.75]:wx===5?[0.78,0.82,0.84]:wx===1?[0.74,0.80,0.86]:dl.sky
   const kEnv=Math.min(1,dtFrame/900)
   env.light=lerp(env.light,dl.light*wLight,kEnv)
   for(let i=0;i<3;i++)env.sky[i]=lerp(env.sky[i],(dl.sky[i]*0.55+wSky[i]*0.45),kEnv)
   env.lamp=lerp(env.lamp,Math.max(dl.lamp,wx===3||wx===7?0.55:wx===2||wx===5?0.22:0),Math.min(1,dtFrame/700))
   const isRainT=[2,3,7].includes(wx)?1:0,isStormT=wx===3||wx===7?1:0
   env.rain=lerp(env.rain,isRainT,Math.min(1,dtFrame/1400))
   env.storm=lerp(env.storm,isStormT,Math.min(1,dtFrame/1400))
   env.snow=lerp(env.snow,wx===4?1:0,Math.min(1,dtFrame/1600))
   env.hail=lerp(env.hail,wx===8?1:0,Math.min(1,dtFrame/1400))
   env.fog=lerp(env.fog,wx===5?1:0,Math.min(1,dtFrame/1600))
   const sky=env.sky.slice()
   gpu.draw({cx,cy,scale,width:W,height:H,angle,pitch,light:env.light,persp:povBlend,eyeZ:34,sky,weather:w.weather||0,skyIslands:w.skyIslands||[]},pen=>{
    // 四城共用同一套实时火情火焰浓烟 + 3D 消防车/警车/救护车出警渲染器
    const drawIncidents3D=(list)=>{
     for(const inc of list||[]){
      if(inc.stage==='resolved')continue
      const prog=inc.stage==='onsite'?1:Math.max(0,Math.min(1,(w.t-inc.startAt)/Math.max(1,inc.eta-inc.startAt)))
      const vx=inc.sx+(inc.tx-inc.sx)*prog,vy=inc.sy+(inc.ty-inc.sy)*prog
      const flash=Math.floor(sec*6)%2===0
      if(inc.kind==='fire'){
       const pulse=1+0.25*Math.sin(sec*10)
       pen.ball(inc.tx,inc.ty-14,22*pulse,9,9,14*pulse,'#ff5a1f')
       pen.ball(inc.tx+6,inc.ty-10,28*pulse,6,6,11*pulse,'#ffb830')
       pen.ball(inc.tx-4,inc.ty-12,42+(sec*16%22),11,11,9,'#6c7075')
       // 消防车停在门外路边灭火（绝不穿墙开进客厅里！）
       const fx=inc.sx+(inc.tx-inc.sx)*prog,fy=inc.sy+((inc.ty+52)-inc.sy)*prog
       if(room!==inc.placeId){
        pen.box(fx,fy,6,30,12,10,'#d9342b')
        pen.box(fx-2,fy,12,22,4,3,'#e2e8ed')
        pen.ball(fx+10,fy,12.5,2.4,2.4,2.2,flash?'#ff2e2e':'#ffd166')
       }
      }else if(inc.kind==='crime'){
       pen.box(vx,vy,5,24,11,8,'#eef2f6')
       pen.box(vx,vy,8.2,10,9,3,'#1e3f6e')
       pen.ball(vx-2,vy,10.5,2.2,2.2,1.8,flash?'#ff2e2e':'#2f7cf6')
       pen.ball(vx+2,vy,10.5,2.2,2.2,1.8,flash?'#2f7cf6':'#ff2e2e')
      }else if(inc.kind==='medical'){
       pen.box(vx,vy,5.5,25,11,9,'#ffffff')
       pen.box(vx,vy,10.2,6,3,1.2,'#d9382e')
       pen.ball(vx+8,vy,11.2,2.2,2.2,2,flash?'#2f7cf6':'#ffffff')
      }
     }
    }
    drawIncidents3D(w.incidents)
    if(room!=null){
     const ps=w.people.filter(p=>!p.dead&&p.inside===room)
     const present=new Set(ps.map(p=>p.id))
     for(const [nid,nav] of indoorNav)if(nav.room!==room||!present.has(nid))indoorNav.delete(nid)
     const seats=roomScene(pen,B[room],ps,w.homeDeco?.[room]?.items)
     ps.forEach((p,i)=>{
      const seat=seats[i]
      if(!seat)return
      let nav=indoorNav.get(p.id)
      if(!nav||nav.room!==room){
       // 点开房间查看时，已在屋内的居民直接出现在真实家具/床位位置（不再每次误播从门口走过去躺下的假动画！）
       nav={room,x:seat.x,y:seat.y,z:seat.z,yaw:seat.yaw,pose:seat.pose,prevPose:seat.pose,since:sec,shownT:0}
      }
      const dist=Math.hypot(seat.x-nav.x,seat.y-nav.y)
      let showPose=p.until>w.t?'talk':seat.pose,showYaw=seat.yaw,showZ=seat.z
      if(w.speed&&dist>1.2){
       const stepIn=Math.min(dist,dtFrame*0.044)
       const dxIn=seat.x-nav.x,dyIn=seat.y-nav.y
       nav.x+=dxIn/dist*stepIn;nav.y+=dyIn/dist*stepIn
       nav.z+=(0-nav.z)*Math.min(1,dtFrame/180)
       showYaw=Math.atan2(-dxIn,dyIn);showPose='walk';showZ=nav.z
      }else{
       nav.x=seat.x;nav.y=seat.y;nav.z+=(seat.z-nav.z)*Math.min(1,dtFrame/220)
       showZ=nav.z
      }
      if(nav.pose!==showPose){nav.prevPose=nav.pose;nav.prevT=nav.shownT??0;nav.pose=showPose;nav.since=sec}
      const time=sec-nav.since,blend=nav.prevPose?Math.min(1,time/.44):1
      nav.yaw=showYaw;nav.shownT=time
      indoorNav.set(p.id,nav)
      indoor.set(p.id,{x:nav.x,y:nav.y,yaw:showYaw,z:showZ,pose:showPose,furniture:seat.furniture})
      actor(pen,outfit(p,w.t,w.weather),nav.x,nav.y,showYaw,showPose,time,0,showZ,nav.prevPose??showPose,nav.prevT??time,blend)
     })
    }
    for(let {x,y,p} of stones){
     pen.box(x,y,8,13,4,16,'#abb2ad')
     pen.box(x,y,1,17,8,2,'#858c89')
     pen.box(x,y+2.2,9,7,.6,9,'#616b68')
     if(p.flowersUntil>w.t)for(let k=-1;k<=1;k++)pen.ball(x+3*k,y+5,2,2,2,2,k?'#fff5d1':'#f29773')
    }
    // 近景矢量高清道路标线（scale >= 1.0 时由 WebGL 直接渲染锐利双黄线与白色分道虚线，彻底告别纹理放大模糊！）
    if(scale>=1.0){
     for(const rd of roads)for(let i=1;i<rd.length;i++){
      const a=rd[i-1],b=rd[i],mx=(a.x+b.x)/2,my=(a.y+b.y)/2
      if(!visible({x:mx,y:my})&&!visible(a)&&!visible(b))continue
      const dxR=b.x-a.x,dyR=b.y-a.y,len=Math.hypot(dxR,dyR)
      if(len<44)continue
      const yawR=Math.atan2(dyR,dxR),nx=-dyR/len,ny=dxR/len
      const trimLen=len-34
      // 锐利矢量双黄实线
      for(const off of [-2.1,2.1])pen.box(mx+nx*off,my+ny*off,0.18,trimLen,1.2,0.12,'#ecc252',yawR)
      // 锐利矢量白色虚线
      const step=28
      for(let d0=26;d0<len-26;d0+=step){
       const px=a.x+(dxR/len)*d0,py=a.y+(dyR/len)*d0
       if(!visible({x:px,y:py}))continue
       for(const lo of [-12,12])pen.box(px+nx*lo,py+ny*lo,0.18,11,1.1,0.12,'#f2f5f7',yawR)
      }
     }
    }
    for(let l of lights){
     if(!visible(l))continue
     const hg=horizontalGreen(l,w.t)
     const ph=(w.t+l.offset)%18
     const hyellow=ph===8,vyellow=ph===17
     const hleft=ph>=6&&ph<8,vleft=ph>=15&&ph<17
     // （斑马线与停止线已统一由高精度 3D 矢量路网沿真实道路方向绘制，此处仅渲染红绿灯柱与信号灯）
     // 横向（东西向）信号灯杆：三色（红/黄/绿）+ 独立左转箭头灯
     const hx=l.x-22,hy=l.y+21
     pen.box(hx,hy,11,1.6,1.6,22,'#324343');pen.box(hx,hy,24,5.8,4.8,15.5,'#1e2b2d')
     for(const dy of [-2.3,2.3]){
      pen.ball(hx,hy+dy,29.0,1.7,0.9,1.7,hg?'#3f2422':'#ff4d3d')
      pen.ball(hx,hy+dy,24.2,1.7,0.9,1.7,hyellow?'#ffd24c':'#3b351e')
      pen.ball(hx,hy+dy,19.4,1.7,0.9,1.7,hg&&!hyellow?'#4aff80':'#1d3826')
      pen.box(hx-3.4,hy+dy,24.2,1.8,0.8,3.6,hleft?'#4aff80':'#263233')
     }
     // 纵向（南北向）信号灯杆：三色（红/黄/绿）+ 独立左转箭头灯
     const vx=l.x+22,vy=l.y-21
     pen.box(vx,vy,11,1.6,1.6,22,'#324343');pen.box(vx,vy,24,4.8,5.8,15.5,'#1e2b2d')
     for(const dx of [-2.3,2.3]){
      pen.ball(vx+dx,vy,29.0,0.9,1.7,1.7,hg?'#ff4d3d':'#3f2422')
      pen.ball(vx+dx,vy,24.2,0.9,1.7,1.7,vyellow?'#ffd24c':'#3b351e')
      pen.ball(vx+dx,vy,19.4,0.9,1.7,1.7,!hg&&!vyellow?'#4aff80':'#1d3826')
      pen.box(vx+dx,vy+3.4,24.2,0.8,1.8,3.6,vleft?'#4aff80':'#263233')
     }
    }
    const extraAmb=w.rescue2&&w.rescue2.state!=='待命'?[w.rescue2]:[]
    const gltfCars=[]
    const useGltfCars=!!gpu.gltf?.isReady()
    const carModelFor=(kind)=>({
      dome:'car_hatchback',dolphin:'car_hatchback',kia_hatch:'car_hatchback',
      ferrari:'car_sedan',benz:'car_sedan',rolls:'car_sedan',sedan:'car_sedan',
      chery_suv:'car_stationwagon',suv:'car_stationwagon',audi_wagon:'car_stationwagon',wagon:'car_stationwagon',pickup:'car_stationwagon',
    })[kind]||'car_sedan'
    for(let [i,obj] of [...w.cars,v,...extraAmb,w.car].entries()){
     let type=(obj===v||obj===w.rescue2)?'ambulance':obj===w.car?'police':'auto'
     const look=type==='auto'?vehicleLook('traffic:'+i):null
     const {x:lx,y:ly,roadYaw:yaw}=smoothRoad(obj===v?'ambulance':obj===w.rescue2?'ambulance2':obj===w.car?'car':'auto'+i,obj)
     if(visible({x:lx,y:ly})){
      const cYaw=Math.cos(yaw),sYaw=Math.sin(yaw)
      if(type==='auto'&&i===0)workTruck(pen,lx,ly,yaw,'stone',sec,night)
      else if(type==='auto'&&i===1)workTruck(pen,lx,ly,yaw,'wood',sec,night)
      else if(useGltfCars&&(type==='auto'||type==='police')){
       gltfCars.push({x:lx,y:ly,z:0.3,yaw,key:type==='police'?'car_police':carModelFor(look?.kind),scale:32})
      }
      else car(pen,lx,ly,yaw,type,look?.colorIndex??obj.color??0,sec,night,look?.kind)
      // 夜晚前大灯暖光 + 等灯刹车尾灯
      if(night)for(const s of [-4,4])pen.ball(lx+cYaw*16-sYaw*s,ly+sYaw*16+cYaw*s,4.2,2.2,2.2,1.6,'#fff4c2')
      if(obj.wait)for(const s of [-4,4])pen.ball(lx-cYaw*15-sYaw*s,ly-sYaw*15+cYaw*s,4.2,1.6,1.6,1.2,'#ff3b30')
     }
    }
    if(useGltfCars)gpu.gltf.syncVehicles(gltfCars)
    // 加密路灯（路口 + 道路沿线）与柔和灯头（地面柔和光晕改由 2D 叠加层 radialGradient 渲染）
    const outageZone=w.grid?.outage?.zone||null
    const zoneOfX=x=>x<east(650)?'west':x>east(1050)?'east':'core'
    const lampSeen=new Set()
    const drawLamp=(sx,sy,zoneX)=>{
     if(!visible({x:sx,y:sy}))return
     const lk=`${Math.round(sx/130)},${Math.round(sy/130)}`
     if(lampSeen.has(lk))return
     lampSeen.add(lk)
     const down=outageZone===zoneOfX(zoneX)
     // 现代市政弧形 LED 路灯：石材底座 + 锥形灯杆 + 前伸悬臂 + 流线型灯头
     pen.box(sx,sy,1.4,3.4,3.4,2.8,'#454e54')
     pen.rod(sx,sy,2.6,sx,sy,16,0.9,'#2e373d')
     pen.rod(sx,sy,16,sx,sy,28,0.62,'#3a444b')
     pen.rod(sx,sy,27.6,sx-5.2,sy-2.0,29.2,0.52,'#3a444b')
     pen.box(sx-6.2,sy-2.4,29.0,5.2,2.6,1.1,'#2d353a')
     pen.ball(sx-6.2,sy-2.4,28.4,2.2,1.6,0.9,env.lamp>0.12&&!down?'#fff6cc':'#98a2a6')
     if(env.lamp>0.04&&!down)glowLampsRef.push({x:sx-6.2,y:sy-2.4,z:28.4})
    }
    for(let l of lights)drawLamp(l.x+25,l.y+25,l.x)
    for(const rd of roads)for(let i=1;i<rd.length;i++){
     const ax=rd[i-1].x,ay=rd[i-1].y,bx=rd[i].x,by=rd[i].y
     const len=Math.hypot(bx-ax,by-ay)
     if(len<180)continue
     const steps=Math.max(1,Math.floor(len/190)),nx=-(by-ay)/len,ny=(bx-ax)/len
     for(let k=1;k<steps;k++){
      const f=k/steps,side=k%2?26:-26
      drawLamp(ax+(bx-ax)*f+nx*side,ay+(by-ay)*f+ny*side,ax+(bx-ax)*f)
     }
    }
    // 环卫垃圾车：改为严格沿真实道路节点过桥行驶，绝不再从河面上直飞过去！
    if(w.sanitation?.truckActive){
     const gp=route(B[11],B[43]).slice(0,-1)
     if(gp.length>=2){
      const segs=gp.length-1,raw=((sec*0.18)%(segs*2))
      const prog=raw<segs?raw:segs*2-raw,idx=Math.min(segs-1,Math.floor(prog)),u=prog-idx
      const a=gp[idx],b=gp[idx+1],dir=raw<segs?1:-1
      const yaw=Math.atan2(b[1]-a[1],b[0]-a[0])+(dir<0?Math.PI:0)
      const tx=a[0]+(b[0]-a[0])*u-Math.sin(yaw)*7.5,ty=a[1]+(b[1]-a[1])*u+Math.cos(yaw)*7.5
      if(visible({x:tx,y:ty})){
       car(pen,tx,ty,yaw,'auto',3,sec,night)
       pen.box(tx-Math.cos(yaw)*6,ty-Math.sin(yaw)*6,10,15,12,9,'#4b8562',yaw)
      }
     }
    }
    // 东崖采石场 ↔ 工坊专属 3D 工程采石自卸车（沿道路真实往返运石料）
    {
     const qPhase=(sec*0.075)%2,qT=qPhase<=1?qPhase:2-qPhase,qYaw=qPhase<=1?0:Math.PI
     const qx=980+qT*(2500-980),qy=604+(qPhase<=1?7.5:-7.5)
     if(visible({x:qx,y:qy}))workTruck(pen,qx,qy,qYaw,'stone',sec,night)
    }
    // 夜间动态窗灯：根据屋内真实居民是否清醒（加班/打游戏/吃饭=亮灯；全员睡觉=熄灯！）
    if(night){
     for(const b of B){
      if(outdoors.includes(b.id)||b.kind===-1||!visible(b))continue
      const insideFolks=w.people.filter(p=>!p.dead&&p.inside===b.id)
      const awake=insideFolks.some(p=>!['睡觉','午睡'].includes(p.action))
      const gaming=insideFolks.some(p=>/游戏|上网|夜宵|加班/.test(p.action||''))
      if(!awake)continue
      const glow=gaming?'#9ad8ff':'#ffe28a'
      for(const u of [-14,14])pen.box(b.x+u,b.y+25.4,13,7.2,0.5,6.8,glow)
     }
    }
    // 警车/救护车到达现场后，渲染下车执勤/施救人员
    if(w.car?.state==='现场调查'&&visible(w.car)){
     actor(pen,{age:30,sex:'男',mood:55,wear:'制服',job:'警察',look:{top:'#2b4d78',pants:'#1e324a',shoes:'#222',hair:'#2b221e',skin:'#ecc09d',style:1,accessory:6,shape:2}},w.car.x+16,w.car.y+8,Math.PI,'work',sec,w.weather)
    }
    if(w.rescue?.state==='现场救援'&&visible(w.rescue)){
     actor(pen,{age:29,sex:'女',mood:60,wear:'制服',job:'医生',look:{top:'#f2f6f4',pants:'#8fa8b0',shoes:'#333',hair:'#2b221e',skin:'#f0c9a8',style:4,accessory:0,shape:2}},w.rescue.x+16,w.rescue.y+8,Math.PI,'work',sec,w.weather)
    }
    // 街面垃圾 3D 表现
    for(const lt of w.sanitation?.litter||[]){
     if(!visible(lt))continue
     pen.box(lt.x,lt.y,1.0,3.2,2.6,1.6,lt.kind==='果皮'?'#d9b148':'#ded9cc')
    }
    // 在建工地 3D 脚手架、树桩、地基与旋转塔吊
    for(const plot of w.plots||[]){
     if(plot.open||plot.kind<0)continue
     const pb=B[plot.id];if(!pb||!visible(pb))continue
     const prog=plot.progress||0,h=10+Math.round(prog*.28)
     // 黄黑围挡
     for(const sy of [-22,22])pen.box(pb.x,pb.y+sy,2.5,58,1.5,5,'#d9a536')
     if(prog<20){
      // 开垦清场阶段：树桩与待清木材
      for(const [ox,oy] of [[-14,-6],[12,4],[-4,10]])pen.rod(pb.x+ox,pb.y+oy,0.2,pb.x+ox,pb.y+oy,4,2.2,'#6e4c32')
     }else if(prog<40){
      // 平整打地基阶段：混凝土基座
      pen.box(pb.x,pb.y,1.6,50,34,3.2,'#b8b5ab')
     }else{
      pen.box(pb.x,pb.y,h/2,48,32,h,'#c7b89c')
      for(const sx of [-26,26])for(const sy of [-18,18])pen.rod(pb.x+sx,pb.y+sy,0.2,pb.x+sx,pb.y+sy,h+10,0.9,'#b89b52')
      pen.rod(pb.x-26,pb.y+18,h+8,pb.x+26,pb.y+18,h+8,0.7,'#b89b52')
      // 旋转简易塔吊
      const cxT=pb.x+28,cyT=pb.y-18,angT=sec*0.45+plot.id
      pen.rod(cxT,cyT,0.2,cxT,cyT,h+28,1.4,'#e0a92b')
      pen.rod(cxT,cyT,h+26,cxT+Math.cos(angT)*34,cyT+Math.sin(angT)*34,h+26,0.9,'#e0a92b')
     }
     if(plot.state==='主体施工'){
      const sp=(sec*2)%1
      pen.ball(pb.x+Math.cos(sec*3)*14,pb.y+18,h+4+sp*6,1.6,1.6,1.6,'#ffda6b')
     }
    }
    for(const p of w.people)if(p.journey?.phase==='drive'){
     const look=p.journey.taxi?vehicleLook('taxi:'+p.id,'taxi'):vehicleLook('resident:'+p.id,p.vehicle?.kind||'')
     car(pen,p.x,p.y,p.journey.yaw,'auto',look.colorIndex,sec,night,look.kind)
    }
    // 3D 数据驱动线路实时车辆（60fps 连续平滑插值 + 飞机尾流 + 精细客机外形）
    for(const rt of w.routes||[]){
     const stops=rt.stops||[]
     if(stops.length<2)continue
     const idx=Math.max(0,Math.min(stops.length-2,Math.floor(rt.pos||0)))
     const f=(rt.pos||0)-idx,aS=stops[idx],bS=stops[idx+1]
     const rawX=aS.x+(bS.x-aS.x)*f,rawY=aS.y+(bS.y-aS.y)*f
     const rawZ=rt.kind==='air'?8+Math.sin(f*Math.PI)*165:6.5
     const cruiseYaw=Math.atan2(bS.y-aS.y,bS.x-aS.x)+(rt.dir<0?Math.PI:0)
     let rawYaw=cruiseYaw
     if(rt.kind==='air'){
      // 飞机起降阶段（f<0.16 或 f>0.84）顺跑道东西轴线滑行拉起/接地，绝不斜着砸向楼顶。
      const rwYaw=Math.cos(cruiseYaw)>=0?0:Math.PI
      const align=f<0.16?1-f/0.16:f>0.84?(f-0.84)/0.16:0
      let diff=rwYaw-cruiseYaw
      while(diff>Math.PI)diff-=Math.PI*2
      while(diff<-Math.PI)diff+=Math.PI*2
      rawYaw=cruiseYaw+diff*Math.max(0,Math.min(1,align))
     }
     const sm=smooth('rt_'+rt.id,{x:rawX,y:rawY},Math.max(950,tickMs*1.1))
     const tx=sm.x,ty=sm.y,tz=rawZ,yaw=rawYaw
     const cyA=Math.cos(yaw),syA=Math.sin(yaw)
     if(rt.kind==='air'){
      // 随巡航高度偏移的地面投影阴影：一眼看出客机在高空飞行而非贴地滑行！
      const shOff=tz*0.42
      pen.box(tx+shOff,ty+shOff*0.65,0.22,48,10,0.2,'#3f4d3b',yaw)
      pen.box(tx+shOff+cyA*3,ty+shOff*0.65+syA*3,0.22,13,52,0.2,'#3f4d3b',yaw)
      // 精细客机：机身、尖机头、后掠主翼、双发引擎、水平尾翼与垂直尾翼
      pen.box(tx,ty,tz,54,10,8.5,'#f4f7fa',yaw)
      pen.ball(tx+cyA*28,ty+syA*28,tz,6.5,5,4.2,'#dce4eb')
      pen.box(tx+cyA*4,ty+syA*4,tz+0.6,15,58,2.0,'#d4dfe8',yaw)
      pen.box(tx-cyA*22,ty-syA*22,tz+1.5,9,22,1.6,'#d4dfe8',yaw)
      pen.box(tx-cyA*23,ty-syA*23,tz+7.5,9,2.2,12,'#2c679c',yaw)
      for(const eSide of [-12,12]){
       const ex=tx+cyA*2-syA*eSide,ey=ty+syA*2+cyA*eSide
       pen.box(ex,ey,tz-2.2,12,4.5,4.5,'#7f8c94',yaw)
       // 引擎白色尾流（爬升与高空巡航时持续拉出双道凝结尾迹）
       if(tz>20)for(let k=1;k<=6;k++){
        const d=k*14+((sec*36)%14)
        pen.ball(ex-cyA*d,ey-syA*d,tz-2.2+k*0.4,2.8+k*1.1,2.2+k*0.8,1.8+k*0.6,'#eef6fa')
       }
      }
     }else if(rt.kind==='hsr'){
      // 高铁车厢稳稳行驶在高架桥面（zh=16）之上，不再吊在桥底跑！
      for(let k=-1;k<=1;k++){
       const ox=cyA*k*42,oy=syA*k*42
       pen.box(tx+ox,ty+oy,22.8,38,11,9.5,'#f4f7f9',yaw)
       pen.box(tx+ox,ty+oy,22.8,38,11.4,2.2,'#2c679c',yaw)
      }
     }
    }
    for(let pet of w.animals){
     let master=w.people[pet.owner]
     if(pet.store||master?.inside!=null)continue
     // 宠物独立尾迹跟随：位于主人斜后方，避免拐角瞬移进墙。
     const target=master?{x:master.x-Math.sin(master.yaw||0)*11,y:master.y+Math.cos(master.yaw||0)*11}:pet
     let a=smooth(pet.name,target,master?1400:4200)
     if(visible(a))drawPet(pen,a.x,a.y,a.yaw||0,pet.type==='猫',sec)
    }
    // 进店停放自行车专属实体：拥有自行车的居民进入室内时，把车停在门口路边，出门再骑走
    const parkedByShop=new Map()
    for(const p of w.people){
     if(p.dead||p.mobility!=='bike'||p.inside==null)continue
     const b=B[p.inside];if(!b||p.inside===room||!visible(b))continue
     const idx=parkedByShop.get(p.inside)||0
     if(idx>=4)continue
     parkedByShop.set(p.inside,idx+1)
     const px=b.x-34+idx*16,py=b.y+44
     const pw=Math.cos(b.yaw||0),ps=Math.sin(b.yaw||0)
     const pt=(lx,ly,lz)=>[px+lx*pw-ly*ps,py+lx*ps+ly*pw,lz]
     for(const end of [-7.2,7.2]){
      const [wx,wy,wz]=pt(end,0,3.8)
      pen.rod(wx+ps*0.6,wy-pw*0.6,wz,wx-ps*0.6,wy+pw*0.6,wz,3.8,'#22262b')
      pen.rod(wx+ps*0.75,wy-pw*0.75,wz,wx-ps*0.75,wy+pw*0.75,wz,2.0,'#cfd5db')
     }
     pen.rod(...pt(-7.2,0,3.8),...pt(4.6,0,9.8),0.55,'#3c7ea6')
     pen.rod(...pt(7.2,0,3.8),...pt(4.6,0,9.8),0.52,'#3c7ea6')
     pen.rod(...pt(4.8,-3.5,12.2),...pt(4.8,3.5,12.2),0.42,'#2b3036')
    }
    let swing=0
    for(let [id,a] of pos){
     const p=w.people[id],act=p.activity
     if(!visible(a)||act?.type==='visit'&&act.zone!==plot)continue
     let phase=act?.phase
     if(!phase&&p.mourning&&p.action==='参加葬礼')phase=['pray','bow','cry'][id%3]
      const actPose=actionPose(p.action,p,w)
      let pose=phase==='waiting'?'idle':phase||(p.until>w.t?'talk':a.moving?p.plan?.run?'run':'walk':actPose||(p.mood<20?'cry':'idle'))
      if(a.pose!==pose){a.prevPose=a.pose==='swing'?'sit':a.pose;a.prevT=a.shownT??0;a.pose=pose;a.since=sec}
     let time=sec-a.since,yaw=a.yaw??0,y=a.y
     if(act&&phase!=='walk')yaw=act.type==='fish'?-Math.PI/2:act.type==='visit'?Math.PI:0
     else if(p.until>w.t&&pos.has(p.listener)){
      const b=pos.get(p.listener);yaw=Math.atan2(a.x-b.x,b.y-a.y)
     }
     if(pose==='swing'){swing=6*Math.sin(time*2.6);y+=swing;pose='sit'}
     if(pose==='kneel')time=Math.min(time%3,3-time%3)
     if(pose==='bow'||pose==='kick')time%=2
     pen.ball(a.x+2,y,.26,5,3,.16,'#586a51')
     const dayNum=Math.floor(w.t/1440)
     const carriesUmbrella=p.hasUmbrella||((p.id*17+dayNum*31)%10)<6
     const rainWeather=[2,3,7].includes(w.weather)
     if(scale<.88&&!phase&&p.id!==follow){
      const size=p.age<12?.96:1.32,f=lookFrame(p)
      pen.ball(a.x,y,0.14,4.4*size,3.6*size,0.08,'#46543d')
      pen.box(a.x,y,6*size,4,3,11*size,f.pants);pen.box(a.x,y,14*size,7*size,5,9*size,f.top)
      pen.ball(a.x,y,21*size,3.4,3.4,3.7,f.skin);pen.ball(a.x,y,23*size,3.6,3.6,2.2,f.hair)
      // 缩小视角 LOD 下与高精视角完全一致的 10 色清新多彩雨伞
      if(rainWeather&&carriesUmbrella){
       const umbCol=['#f2c94c','#56ccf2','#6fcf97','#eb6f70','#f5efe6','#7fa6c9','#9bc57c','#d98a54','#a78bfa','#3d5a80'][(p.id|0)%10]
       pen.rod(a.x+2.2,y,14*size,a.x+1.5,y,30*size,0.45,'#3f4347')
       pen.ball(a.x+1.5,y,30*size,9.8,9.8,3.2,umbCol)
      }
     }else {
      // 刚换姿势的 0.44 秒内，从上一姿势的地面状态缓到新姿势，落座/起身/收竿不再瞬移。
      const blend=a.prevPose?Math.min(1,(sec-a.since)/.44):1
      // 拟真雨伞：复用 actor() 自带单把雨伞，不再叠加第二把蓝伞！仅约 60% 居民当日带伞（网购雨伞必带）。
      const actorWeather=rainWeather&&!carriesUmbrella?0:w.weather
      const isEmergencyDown=!!p.emergency
      const inJail=!!(p.prison&&p.prison.until>w.t&&!p.prison.escaped&&!p.prison.escort)
      const isWheelchair=!isEmergencyDown&&!inJail&&p.mobility==='wheelchair'
      const isRiding=!isEmergencyDown&&!inJail&&p.mobility==='bike'&&a.moving
      // 自行车与轮椅靠右非机动车道行驶（+13px 右侧偏移），绝不压在双黄线正中央！
      const byaw=yaw+Math.PI/2,cw=Math.cos(byaw),sw=Math.sin(byaw)
      const sideShift=(!isEmergencyDown&&(p.mobility==='bike'||isWheelchair)&&a.moving)?13:0
      const rx=a.x-sw*sideShift,ry=y+cw*sideShift
      const drawPose=isEmergencyDown?'faint':((isRiding||isWheelchair)?'sit':pose)
      const drawZ=isRiding?5.2:isWheelchair?2.6:0
      const drawPrev=isEmergencyDown?'faint':((isRiding||isWheelchair)?'sit':(a.prevPose??pose))
      const drawBlend=isEmergencyDown?1:blend
      actor(pen,outfit(p,w.t,w.weather),rx,ry,yaw,drawPose,time,actorWeather,drawZ,drawPrev,a.prevT??time,drawBlend,a.phase)
      // 精致 3D 轮椅（薄坐垫 + 靠背 + 银色扶手 + 脚踏板 + 两侧大后轮配手推圈 + 前万向小轮）与通勤自行车
      if(isWheelchair){
       const wpt=(lx,ly,lz)=>[rx+lx*cw-ly*sw,ry+lx*sw+ly*cw,lz]
       // 坐垫、靠背与脚踏板
       const seat=wpt(-0.4,0,6.2),back=wpt(-4.2,0,11.6),foot=wpt(4.8,0,2.2)
       pen.box(seat[0],seat[1],seat[2],7.6,7.8,1.1,'#2f4858',byaw)
       pen.box(back[0],back[1],back[2],1.1,7.8,9.8,'#2f4858',byaw)
       pen.box(foot[0],foot[1],foot[2],2.8,6.6,0.6,'#3d454d',byaw)
       for(const s of [-4.1,4.1]){
        // 银色金属车架与扶手
        pen.rod(...wpt(-4.2,s,6.2),...wpt(4.2,s,2.2),0.45,'#aeb8c2')
        pen.rod(...wpt(-4.2,s,10.2),...wpt(2.6,s,10.2),0.42,'#cfd7df')
        pen.rod(...wpt(2.6,s,10.2),...wpt(2.6,s,6.2),0.38,'#aeb8c2')
        // 两侧大后轮 + 银色手推圈
        const [wx,wy,wz]=wpt(-2.2,s*1.12,4.6)
        pen.rod(wx+sw*0.45,wy-cw*0.45,wz,wx-sw*0.45,wy+cw*0.45,wz,4.5,'#23272c')
        pen.rod(wx+sw*0.62,wy-cw*0.62,wz,wx-sw*0.62,wy+cw*0.62,wz,3.1,'#d5dde5')
        // 前方万向小轮
        const [fx,fy,fz]=wpt(4.0,s*0.85,1.8)
        pen.rod(fx+sw*0.35,fy-cw*0.35,fz,fx-sw*0.35,fy+cw*0.35,fz,1.6,'#23272c')
       }
      }else if(!isEmergencyDown&&p.mobility==='bike'){
       // 关键修复：actor() 的前向向量为 (-sin(yaw), cos(yaw))，故自行车必须旋转 yaw + PI/2 才与人物正方向完全一致！
       const pt=(lx,ly,lz)=>[rx+lx*cw-ly*sw,ry+lx*sw+ly*cw,lz]
       for(const end of [-8.2,8.2]){
        const [wx,wy,wz]=pt(end,0,4.2)
        pen.rod(wx+sw*0.7,wy-cw*0.7,wz,wx-sw*0.7,wy+cw*0.7,wz,4.2,'#22262b') // 轮胎
        pen.rod(wx+sw*0.85,wy-cw*0.85,wz,wx-sw*0.85,wy+cw*0.85,wz,2.4,'#cfd5db') // 轮毂
       }
       const rw=pt(-8.2,0,4.2),fw=pt(8.2,0,4.2),bb=pt(-1.0,0,4.2),st=pt(-3.2,0,10.6),ht=pt(5.2,0,10.8)
       const fc='#3c7ea6'
       pen.rod(...rw,...bb,0.55,fc)
       pen.rod(...rw,...st,0.55,fc)
       pen.rod(...bb,...st,0.65,fc)
       pen.rod(...bb,...ht,0.68,fc)
       pen.rod(...st,...ht,0.62,fc)
       pen.rod(...fw,...ht,0.58,fc)
       const sd=pt(-3.6,0,12.2)
       pen.box(sd[0],sd[1],sd[2],3.8,2.2,1.1,'#2c2b29',byaw)
       const hbL=pt(5.4,-4.2,13.6),hbR=pt(5.4,4.2,13.6),hbM=pt(5.4,0,13.6)
       pen.rod(...ht,...hbM,0.5,'#b9c2cc')
       pen.rod(...hbL,...hbR,0.48,'#2b3036')
      }
     }
     // 摆摊居民身旁实时生成 3D 流动小摊（遮阳伞 + 木桌 + 商品）
     if(p.action&&p.action.includes('摆摊')&&p.inside==null){
      pen.box(a.x+14,y+2,4.5,14,9,9,'#9f6a3c')
      pen.rod(a.x+14,y+2,0.5,a.x+14,y+2,22,0.7,'#6e492e')
      pen.ball(a.x+14,y+2,22,11,9,2.8,p.id%2?'#d95c41':'#4c8f6e')
      pen.box(a.x+12,y+2,9.8,4,3,1.6,'#f7d06b')
      pen.box(a.x+17,y+2,9.8,4,3,1.6,'#e36c4f')
     }
     // 环卫工手推清洁小车
     if(p.action&&p.action.includes('环卫小车')&&p.inside==null){
      pen.box(a.x+11,y+4,5,9,7,7,'#4a8560')
      pen.box(a.x+11,y+4,9,9.6,7.6,1.2,'#355c44')
     }
     a.shownT=time
    }
    const x=B[7].x-46,y=B[7].y-18
    for(let k of [-5,5])pen.rod(x+k,y,28,x+k,y+swing,4,.4,'#654f39')
    pen.box(x,y+swing,4,12,6,1,'#bf6d38')
    // 广场喷泉实时 3D 动态水柱与扩散水波
    const fx=B[11].x,fy=B[11].y
    if(visible({x:fx,y:fy})){
     const jetH=12+Math.sin(sec*4.2)*2.4
     pen.rod(fx,fy,15,fx,fy,15+jetH,1.6,'#b5f5ff')
     pen.ball(fx,fy,15+jetH,2.8,2.8,2.6,'#e8fcff')
     for(let j=0;j<6;j++){
      const ang=j*Math.PI/3+sec*.9
      const drop=(sec*1.5+j/6)%1
      const rx=Math.cos(ang)*(3+drop*16),ry=Math.sin(ang)*(2.4+drop*13)
      const rz=15+jetH*(1-drop*drop)*.85-drop*11
      if(rz>2.2)pen.ball(fx+rx,fy+ry,rz,1.25,1.25,1.25,'#c8f7ff')
     }
     const ring=(sec*.9)%1
     pen.ball(fx,fy,2.3,4+ring*18,3+ring*14,0.2,'#d4fbff')
    }
    // 公园池塘实时跃鱼（移除无透明混合下呈实心白多边形的假涟漪）
    if(visible(B[7])&&(w.lake?.health??85)>=40){
     const px=B[7].x+36,py=B[7].y+2,leap=(sec*.45)%1
     if(leap<.28){const u=leap/.28;pen.ball(px+Math.cos(sec*.5)*10,py+Math.sin(sec*.5)*7,0.5+Math.sin(u*Math.PI)*7,2.4,1.1,1.1,'#e8f4fa')}
    }
    // 政务大厅与监察厅动态飘扬旗帜
    for(const [bid,ox,h,col] of [[53,-28,41,'#d9382e'],[54,28,37,'#38598a']]){
     const b=B[bid];if(!b||!visible(b))continue
     for(let i=0;i<5;i++){
      const wave=Math.sin(sec*4.2-i*0.9)*1.3*(i/4)
      pen.box(b.x+ox+1.5+i*2.6,b.y+32+wave,h,2.7,0.45,6.8,i===0&&bid===53?'#f2d04e':col)
     }
    }
    // 警察局楼顶红蓝闪烁警灯
    if(B[9]&&visible(B[9])){
     const blink=Math.sin(sec*6.5)>0
     pen.box(B[9].x-3.5,B[9].y+16,32.5,5.2,2.2,2.0,blink?'#ff4438':'#5c1f1c')
     pen.box(B[9].x+3.5,B[9].y+16,32.5,5.2,2.2,2.0,blink?'#1f3a5c':'#4aa8ff')
    }
    // 烟囱实时冒烟（活跃工厂 + 做晚饭/冬季取暖住宅）
    const smokePuff=(sx,sy,sz,phase,scale=1)=>{
     for(let i=0;i<3;i++){
      const f=(sec*0.32+phase+i/3)%1
      pen.ball(sx+f*11,sy+Math.sin(sec+i)*2.5,sz+f*26,scale*(2.2+f*4.2),scale*(2.0+f*3.8),scale*(1.8+f*2.6),f>.6?'#dfe4e6':'#c5cdd1')
     }
    }
    // 真实动态万家灯火：仅当室内有人且未睡着（或医院/警局24h值守）时才点亮暖黄灯窗，出门/入睡/停业自动熄灯！
    if(env.lamp>0.12){
     const awakeMap=new Set()
     for(const p of w.people){
      if(!p.dead&&p.inside!=null&&!['睡觉','午睡'].includes(p.action))awakeMap.add(p.inside)
     }
     for(const b of B){
      if(!b||b.id===room||outdoors.includes(b.id)||b.kind===-1||!visible(b))continue
      const lot=b.id>=baseCount?w.plots[b.id-baseCount]:null
      if(lot&&(!lot.open||lot.closed))continue
      const alwaysOn=b.id===1||b.id===9||b.id===53||b.id===54
      if(!alwaysOn&&!awakeMap.has(b.id))continue
      const isFlat=b.kind===2||/桂花/.test(`${b.district??''} ${b.name??''}`)
      const isHome=(b.id>=12&&b.id<=41&&!isFlat)||b.kind===0||b.kind===1
      const half=isHome?27:b.kind>=3?36:33
      const floors=isFlat?3:1
      const cyB=Math.cos(b.yaw||0),syB=Math.sin(b.yaw||0)
      const putWin=(u,v,z,w0,d0,h0)=>{
       const wx=b.x+u*cyB-v*syB,wy=b.y+u*syB+v*cyB
       pen.box(wx,wy,z,w0,d0,h0,'#ffd88a',b.yaw||0,'emissive')
      }
      for(let fl=0;fl<floors;fl++){
       const z=12+fl*17,ww=isHome?9.6:16.4
       for(const u of [-half*0.61,half*0.61]){
        putWin(u,24.65,z,ww,0.45,10.6)
        putWin(u,-22.95,z,isHome?8.6:13.6,0.45,9.6)
       }
       putWin(-half-0.65,1,z,0.45,10.6,8.6)
       putWin(half+0.65,1,z,0.45,10.6,8.6)
       if(fl>0)putWin(0,24.65,z,9.6,0.45,10.6)
      }
     }
    }
    // 监狱管教巡监 3D 可视化 + 广场活跃地摊小摊位 3D 渲染
    if(w.society?.activeGuardVisit&&w.society.activeGuardVisit.until>w.t){
     const gv=w.society.activeGuardVisit
     const gWalk=Math.sin(sec*1.4)*22
     actor(pen,{age:34,sex:'男',mood:65,wear:'制服',job:'民警',look:{top:'#1f3f6b',pants:'#182a42',shoes:'#222',hair:'#241d19',skin:'#e9bc99',style:1,accessory:6,shape:2}},gv.x+gWalk,gv.y+12,gWalk>0?0:Math.PI,'work',sec,w.weather)
    }
    for(const st of w.society?.stalls||[]){
     if(st.until<=w.t)continue
     pen.box(st.x,st.y,3.2,13,7,6.4,'#a66d3f')
     pen.rod(st.x,st.y,6.4,st.x,st.y,15.5,0.5,'#5e432c')
     pen.ball(st.x,st.y,15.8,7.5,7.5,2.2,st.kind.includes('卖艺')?'#e68a4c':'#d95748')
    }
    for(const b of B){
     if(!visible(b))continue
     const isCommercial=/娱乐|影院|游乐|夜市|KTV|商业街|商城|大厦|公司|科技|电子|信息|中心|售楼|车行|4S/.test(b.name||'')
     if(!isCommercial&&(b.id===6||b.kind>=3&&(b.id<baseCount||w.plots[b.id-baseCount]?.open&&!w.plots[b.id-baseCount]?.closed))){
      smokePuff(b.x+15,b.y-11,50,b.id*0.17,1.15)
     }else if(b.id>=12&&b.id<=41){
      const active=w.temp<12||w.people.some(p=>!p.dead&&p.inside===b.id&&p.action==='做晚饭')
      if(active)smokePuff(b.x+17,b.y-8,41,b.id*0.23,0.72)
     }
    }
   })
  }else{
  c.save();c.translate(ox,oy);c.scale(scale,scale);c.drawImage(bg,-5800,-3100,14200,7400)
  if(ox>249*scale||oy>249*scale||W>ox+1349*scale||H>oy+949*scale){
   c.globalCompositeOperation='destination-over'
   r(-2200,-2200,4400,4400,'#95c463');c.globalCompositeOperation='source-over'
  }

  for(let l of lights){
   let x=l.x-20,y=l.y+21
   let [u,v]=project(l);if(u<0||u>W+50||v<0||v>H+28)continue
   for(let i=-13;i<14;i+=5){r(l.x+i,l.y-29,3,11,'#fff7d3');r(l.x+19,l.y+i,11,3,'#fff7d3')}
   c.save()
   r(x,y-11,2,15,'#474d42');steps(x-4,y-25,10,17,2,'#283c38')
   let green=horizontalGreen(l,w.t)
   r(x-2,y-23,6,5,green?'#653d35':'#ff5842');r(x-2,y-15,6,5,green?'#66f86c':'#416046')
   c.restore()
  }
  if(night||w.weather)r(-5800,-3100,14200,7400,night?'#17205799':w.weather===5?'#a9b9b858':w.weather===6?'#ff8a2426':'#344c752e')

  for(let {p,x,y} of stones){
   c.save();c.translate(x,y)
   stone(0,0,p.name);c.restore()
   if(hover?.[0]==='person'&&hover[1]===p.id||scale>2){pill(x,y-32,26,11,'#303b36');text(p.name,x,y-24,7,cream)}
  }
  if(night)for(let b of B){
   if(b.id>=12&&b.id<42)for(let s of [-1,1])r(b.x+s*19-4,b.y-2,9,12,'#ffe894')
  }
  for(let pet of w.animals){
   let master=w.people[pet.owner]
   if(pet.store||master?.inside!=null)continue
   let pt=smooth(pet.name,master||pet,master?950:4200)
   animal(pet,pt.x+(master?13:0),pt.y+2,w.speed?t:0)
  }
  for(let i=0;i<w.cars.length;i++){
   const car=w.cars[i]
   vehicle({...car,look:i<2?vehicleLook('truck:'+i,'truck'):vehicleLook('traffic:'+i)},smoothRoad('auto'+i,car),t,false)
  }
  for(const p of w.people){
   const s=p.parkingSpot
   if(!p.dead&&p.journey?.phase!=='drive'&&s&&Number.isFinite(s.x)&&Number.isFinite(s.y))vehicle({look:vehicleLook('resident:'+p.id,p.vehicle?.kind||'')}, {x:s.x,y:s.y,roadYaw:Math.PI/2-(s.yaw||0)},0,false)
  }

  vehicle(v,smoothRoad('ambulance',v),w.speed&&v.state!=='待命'?t:0,true)
  if(w.rescue2)vehicle(w.rescue2,smoothRoad('ambulance2',w.rescue2),w.speed&&w.rescue2.state!=='待命'?t:0,true)
  patrol({...w.car,...smoothRoad('car',w.car)},w.speed?t:0)
  const chatting=new Set((w.ai?.dialogues??[w.ai?.dialogue??[]]).flat())
  for(let [id,a] of [...pos].sort((a,b)=>a[1].y-b[1].y)){
   let p=w.people[id]
   let [sx,sy]=project(a)
   if(sx<-25||sx>W+25||sy<-20||sy>H+45)continue
   let bob=a.moving&&w.speed?Math.round(Math.sin(a.phase)*(p.plan?.run?2:1.4)):0
   sprite(c,p,a.x,a.y,1,bob)
   if(p.emergency){pill(a.x,a.y-40,34,14,'#b03d31');text('120',a.x,a.y-29,10,cream)}
   if(p.plan?.run){r(a.x-7,a.y-22,14,2,'#fffcdd');r(a.x-10,a.y-23,4,2,'#fffcdd')}

   if(chatting.has(p.id)){
    oval(a.x,a.y+4,10,2,'#fff4a5')
    if(!(p.until>w.t)){pill(a.x,a.y+6,50,16,'#215342');text(p.name,a.x,a.y+18,10,cream)}
   }
   if(!chatting.has(p.id)&&(hover?.[0]==='person'&&hover[1]===p.id)){pill(a.x,a.y+2,46,16,cream);text(p.name,a.x,a.y+14,10)}
  }
  c.restore()
  }
  if(glowLampsRef.length&&env.lamp>0.04){
   c.save()
   c.globalCompositeOperation='lighter'
   const la=Math.max(0,Math.min(1,env.lamp))
   for(const lm of glowLampsRef){
    const [gx,gy]=project({x:lm.x,y:lm.y})
    const ly=gy-lm.z*elevCos()*scale,r=Math.max(18,54*scale)
    if(gx<-r||gx>W+r||ly<-r||ly>H+r)continue
    const g=c.createRadialGradient(gx,ly,1,gx,ly,r)
    g.addColorStop(0,`rgba(255,244,196,${(0.60*la).toFixed(3)})`)
    g.addColorStop(0.32,`rgba(255,220,138,${(0.24*la).toFixed(3)})`)
    g.addColorStop(1,'rgba(255,205,105,0)')
    c.fillStyle=g;c.beginPath();c.arc(gx,ly,r,0,Math.PI*2);c.fill()
    // 地面柔和光池（随黄昏渐亮、黎明渐灭）
    const [px,py]=project({x:lm.x,y:lm.y}),pr=Math.max(14,40*scale)
    const pg=c.createRadialGradient(px,py,1,px,py,pr)
    pg.addColorStop(0,`rgba(255,226,148,${(0.20*la).toFixed(3)})`)
    pg.addColorStop(1,'rgba(255,215,120,0)')
    c.fillStyle=pg;c.beginPath();c.ellipse(px,py,pr,pr*0.68,0,0,Math.PI*2);c.fill()
   }
   // 夜间车辆柔和扇形前照灯光锥 + 淡红尾灯光晕（彻底替代生硬黄色长方形）
   if(povBlend<=.45){
    const drawHeadlight=(vx,vy,yaw)=>{
     const fx=vx+Math.cos(yaw)*14,fy=vy+Math.sin(yaw)*14
     const tx=vx+Math.cos(yaw)*56,ty=vy+Math.sin(yaw)*56
     const [sx,sy]=project({x:fx,y:fy}),[ex,ey]=project({x:tx,y:ty})
     if(Math.max(sx,ex)<-80||Math.min(sx,ex)>W+80||Math.max(sy,ey)<-80||Math.min(sy,ey)>H+80)return
     const dxL=ex-sx,dyL=ey-sy,lenL=Math.hypot(dxL,dyL)||1
     const nxL=-dyL/lenL,nyL=dxL/lenL
     const wNear=Math.max(4,6*scale),wFar=Math.max(14,22*scale)
     const cg=c.createLinearGradient(sx,sy,ex,ey)
     cg.addColorStop(0,`rgba(255,248,214,${(0.42*la).toFixed(3)})`)
     cg.addColorStop(0.55,`rgba(255,236,178,${(0.16*la).toFixed(3)})`)
     cg.addColorStop(1,'rgba(255,224,150,0)')
     c.fillStyle=cg
     c.beginPath()
     c.moveTo(sx+nxL*wNear,sy+nyL*wNear)
     c.lineTo(ex+nxL*wFar,ey+nyL*wFar)
     c.lineTo(ex-nxL*wFar,ey-nyL*wFar)
     c.lineTo(sx-nxL*wNear,sy-nyL*wNear)
     c.closePath();c.fill()
     const [rx,ry]=project({x:vx-Math.cos(yaw)*14,y:vy-Math.sin(yaw)*14})
     const rr=Math.max(7,12*scale)
     const rg=c.createRadialGradient(rx,ry,1,rx,ry,rr)
     rg.addColorStop(0,`rgba(255,68,58,${(0.32*la).toFixed(3)})`)
     rg.addColorStop(1,'rgba(255,48,48,0)')
     c.fillStyle=rg;c.beginPath();c.arc(rx,ry,rr,0,Math.PI*2);c.fill()
    }
    for(let i=0;i<(w.cars?.length||0);i++){
     const pt=vehicles.get('auto'+i);if(!pt)continue
     drawHeadlight(pt.x,pt.y,pt.roadYaw)
    }
    for(const k of ['car','ambulance','ambulance2']){
     const pt=vehicles.get(k);if(pt?.roadYaw==null)continue
     drawHeadlight(pt.x,pt.y,pt.roadYaw)
    }
   }
   c.restore()
  }
  // 地铁半透明地下虚线隧道预览（能看清地铁线路走向）
  if(labels&&povBlend<=.4){
   c.save()
   for(const rt of w.routes||[]){
    if(rt.kind!=='metro'||(rt.stops?.length||0)<2)continue
    c.strokeStyle='rgba(42,148,108,0.42)';c.lineWidth=Math.max(2,3*scale);c.setLineDash([8,8])
    c.beginPath()
    rt.stops.forEach((st,i)=>{const [px,py]=project(st);if(i)c.lineTo(px,py);else c.moveTo(px,py)})
    c.stroke()
   }
   c.setLineDash([]);c.restore()
  }
  // 晴天白昼柔和阳光晕
  if(w.weather===0&&env.light>0.85&&env.rain<0.05&&env.fog<0.05){
   c.save()
   const sg=c.createRadialGradient(W*0.12,H*0.08,10,W*0.12,H*0.08,Math.max(W,H)*0.55)
   sg.addColorStop(0,'rgba(255,244,205,0.16)')
   sg.addColorStop(0.5,'rgba(255,236,185,0.05)')
   sg.addColorStop(1,'rgba(255,236,185,0)')
   c.fillStyle=sg;c.fillRect(0,0,W,H)
   c.restore()
  }
  // 下雪天银白柔和冷氛围层
  if(env.snow>0.05){
   c.save()
   c.fillStyle=`rgba(232,242,252,${(0.06*env.snow).toFixed(3)})`
   c.fillRect(0,0,W,H)
   c.restore()
  }
  // 世界空间 3D 降水（雨 / 暴雨 / 雷阵雨 / 雪 / 冰雹）：按平滑 alpha 淡入淡出，含地面水花涟漪与真实分叉闪电
  const rainA=env.rain,snowA=env.snow,hailA=env.hail
  if(rainA>0.03||snowA>0.03||hailA>0.03){
   const isSnow=snowA>=rainA&&snowA>=hailA,isHail=!isSnow&&hailA>rainA,isStorm=env.storm>0.4
   const alpha=Math.max(rainA,snowA,hailA)
   const windAng=((w.windDir??2)*45)*Math.PI/180
   const windSpd=(w.windSpeed??(isStorm?9:isSnow?2:4))
   const count=Math.round((isStorm?220:isHail?160:140)*Math.max(0.25,alpha))
   const spanX=Math.max(680,W/Math.max(0.25,scale)*1.25),spanY=Math.max(520,H/Math.max(0.25,scale)*1.35)
   const fallT=(w.speed?clock:0)/1000
   c.save()
   if(isSnow){c.fillStyle=`rgba(255,255,255,${(0.90*alpha).toFixed(3)})`}
   else if(isHail){c.fillStyle=`rgba(218,240,255,${(0.92*alpha).toFixed(3)})`}
   else{c.strokeStyle=`rgba(210,232,255,${((isStorm?0.64:0.50)*alpha).toFixed(3)})`;c.lineWidth=isStorm?1.5:1.1}
   for(let i=0;i<count;i++){
    const seed=(i*7919+104729)%10000
    const life=(fallT*(isSnow?.22:isHail?1.15:isStorm?1.3:.95)+seed/10000)%1
    const wz=220*(1-life)
    const drift=(Math.cos(windAng)*windSpd*4.5+Math.sin(fallT*1.6+i)*(isSnow?10:0))*life
    const driftY=(Math.sin(windAng)*windSpd*3.2)*life
    const wx=cx+(((i*439+seed)%1000)/1000-.5)*spanX+drift
    const wy=cy+(((i*613+seed*3)%1000)/1000-.5)*spanY+driftY
    const [sx,sy]=project({x:wx,y:wy})
    const py=sy-wz*0.694*scale
    if(sx<-20||sx>W+20||py<-20||py>H+20)continue
    if(isSnow){
     const r=Math.max(1.2,2.8*scale*(0.65+((i%4)*0.22)))
     c.beginPath();c.arc(sx,py,r,0,Math.PI*2);c.fill()
    }else if(isHail){
     const r=Math.max(1.6,2.8*scale)
     c.beginPath();c.arc(sx,py,r,0,Math.PI*2);c.fill()
    }else{
     const [tx,ty]=project({x:wx-Math.cos(windAng)*windSpd*1.1,y:wy-Math.sin(windAng)*windSpd*0.8})
     const len=(isStorm?17:12)*Math.max(0.6,Math.min(1.8,scale))
     c.beginPath();c.moveTo(sx,py);c.lineTo(tx,ty-(wz+len)*0.694*scale);c.stroke()
     // 落地水花涟漪
     if(life>0.91&&i%3===0){
      const rp=(life-0.91)/0.09,rr=Math.max(2,7*scale*rp)
      c.strokeStyle=`rgba(218,236,255,${((1-rp)*0.45*alpha).toFixed(3)})`
      c.beginPath();c.ellipse(sx,sy,rr,rr*0.55,0,0,Math.PI*2);c.stroke()
      c.strokeStyle=`rgba(210,232,255,${((isStorm?0.64:0.50)*alpha).toFixed(3)})`
     }
    }
   }
   // 雷阵雨真实分叉锯齿闪电（仅 85ms 瞬时电光，绝不再持续全屏发白！）
   const rtMs=performance.now()%4200
   const boltOn=w.weather===7&&(rtMs<85||(rtMs>150&&rtMs<195))
   if(boltOn){
    c.fillStyle=`rgba(220,236,255,${(0.11*alpha).toFixed(3)})`;c.fillRect(0,0,W,H)
    let bx=W*(0.22+((Math.floor(performance.now()/4200)%5)*0.15)),by=0
    c.strokeStyle='rgba(255,255,255,0.92)';c.lineWidth=2.6;c.beginPath();c.moveTo(bx,by)
    for(let s=1;s<=7;s++){
     bx+=((s%2?1:-1)*(18+((s*13)%24)));by+=H*0.095
     c.lineTo(bx,by)
    }
    c.stroke()
   }
   c.restore()
  }
  // A+B 生育与亲密互动氛围粒子（拉帘熄灯后的温暖爱心/音符 + 医院新生庆祝光效）
  for(const p of w.people){
   if(!p.intimFx||w.t>=p.intimFx.until)continue
   const a=anchor(p)
   if(!a)continue
   const [sx,sy]=project(a),tt=(clock/1000)+p.id
   const syms=['💕','🎵','✨']
   c.save();c.font='16px system-ui';c.textAlign='center'
   for(let k=0;k<3;k++){
    const phase=(tt*0.7+k*0.33)%1
    c.globalAlpha=Math.sin(phase*Math.PI)
    c.fillText(syms[k],sx+Math.sin(tt*2+k*2)*14,sy-38-phase*34)
   }
   c.restore()
  }
  // 防止任何未来改动再次在 bake 内误用动态局部变量 sec，保持静态烘焙纯洁
  if(w.birthCard&&w.t-w.birthCard.t<18){
   const hb=B[1];if(hb){
    const [hx,hy]=project(hb),tt=clock/1000
    c.save();c.font='16px system-ui';c.textAlign='center'
    for(let k=0;k<5;k++){
     const ang=tt*1.2+k*1.25,r=22+Math.sin(tt*2+k)*10
     c.fillText(['👶','✨','🎉','💕','🌟'][k],hx+Math.cos(ang)*r,hy-56+Math.sin(ang)*14)
    }
    c.restore()
   }
  }
  // 季节限定氛围飘落粒子：春季樱花瓣、秋季金黄落叶（晴/多云微风时自然飘落）
  if((season===0||season===2)&&![2,3,4,7,8].includes(w.weather)){
   const sCount=36,sT=(w.speed?clock:0)/1000
   const spanX=Math.max(600,W/Math.max(0.25,scale)*1.15),spanY=Math.max(460,H/Math.max(0.25,scale)*1.25)
   c.save()
   for(let i=0;i<sCount;i++){
    const seed=(i*3571+17)%10000
    const life=(sT*0.14+seed/10000)%1
    const wz=150*(1-life)
    const wx=cx+(((i*521+seed)%1000)/1000-.5)*spanX+Math.sin(sT*1.3+i)*24
    const wy=cy+(((i*733+seed*3)%1000)/1000-.5)*spanY+life*32
    const [sx,sy]=project({x:wx,y:wy}),py=sy-wz*0.694*scale
    if(sx<-12||sx>W+12||py<-12||py>H+12)continue
    c.fillStyle=season===0?(i%2?'rgba(255,196,214,0.85)':'rgba(255,222,232,0.8)'):(i%2?'rgba(228,154,58,0.85)':'rgba(202,108,46,0.8)')
    c.beginPath();c.ellipse(sx,py,Math.max(1.8,3.2*scale),Math.max(1.1,1.9*scale),sT+i,0,Math.PI*2);c.fill()
   }
   c.restore()
  }
  if(env.fog>0.02){
   fog??=fogTexture()
   for(let i=0;i<2;i++){
    let size=i?790:530,offset=(w.speed?t/1000:w.t)*(i?11:22)
    c.globalAlpha=(i?.52:.64)*env.fog
    for(let x=(ox+offset)%size-size;x<W;x+=size)for(let y=(oy+offset*.3)%size-size;y<H;y+=size)c.drawImage(fog,x,y,size+1,size+1)
   }
   c.globalAlpha=1
  }
  let used=[]
  function card(a,offset,title,msg,color){
   let [x,y]=project(a)
   if(x<0||x>W||y<0||y>H)return false
   if(!msg&&y+offset<20)return false
   let lines=msg?.match(/.{1,18}/gu)||[]
   c.font='bold 12px system-ui'
   let width=Math.max(...[title,...lines].map(s=>c.measureText(s).width))+22,h=23+lines.length*18
   let mid=Math.max(width/2+5,Math.min(W-width/2-5,x))
   let top=y+offset-(offset<0?h:0)
   if(top<5)top=y+18
   for(let n=0;n<4;n++){
    if(top<4||top+h>H-4)return false
    let hit=used.find(b=>Math.abs(b.mid-mid)<(b.width+width)/2+6&&top<b.top+b.h+5&&top+h+5>b.top)
    if(!hit){
     used.push({mid,top,width,h})
     if(msg){
      c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(x,y+offset*.8);c.lineTo(mid,top<y?top+h:top);c.stroke()
     }
     pill(mid,top+2,width,h,'#182f3438');pill(mid,top,width,h,msg?'#fffdf5':color)
     text(title,mid,top+16,12,msg?color:'#fffdf5')
     lines.forEach((s,i)=>text(s,mid,top+34+18*i,12))
     return true
    }
    if(!msg)return false
    top=top<y?hit.top-h-6:hit.top+hit.h+6
   }
   return false
  }
  if(!depth&&room!=null){
   const b=B[room],[x,y]=project(b),width=Math.min(340,Math.max(132,170*scale)),height=width*.66
   c.save();c.translate(x-width/2,y-height*.57)
   drawRoomPreview(c,b,roomOccupants(w,room),w.homeDeco?.[room]?.items,
    (p,seat,x0,y0,k)=>paintRoomResident(c,p,seat,x0,y0,k,w),width,height)
   c.restore()
  }
  // 纯正唯一拾光城：全城所有建筑与居民共用同一套标签与交互体系
  if(tracked&&povBlend<=.4){
   let a=anchor(tracked),[x,y]=project(a);y-=(a.z||0)*.694*scale
   c.beginPath();c.ellipse(x,y,tracked.inside!=null&&!depth?55*scale:12*scale,tracked.inside!=null&&!depth?32*scale:5*scale,0,0,7)
   c.strokeStyle='#125342';c.lineWidth=6;c.stroke();c.strokeStyle='#ffeb80';c.lineWidth=3;c.stroke()
   card(a,12,tracked.name+' · '+(B[tracked.inside]?.name||tracked.action),'','#15594b')
  }
  // 限制同屏最多 4 条最相关对话/反应气泡（按离镜头中心距离+跟随优先级排序），彻底告别满屏叠压杂乱！
  let shownMsg=0
  const maxMsg=scale<0.45?5:10
  const speakers=[...w.people].filter(p=>!p.dead&&(p.until>w.t||p.reaction&&w.t-p.reaction.t<Math.max(12,w.speed*7)))
   .sort((a,b)=>{
    const pa=(a.id===follow||a.listener===follow)?-1e9:(a.voice==='AI对话'?-1e6:0)+Math.hypot((anchor(a)?.x||0)-cx,(anchor(a)?.y||0)-cy)
    const pb=(b.id===follow||b.listener===follow)?-1e9:(b.voice==='AI对话'?-1e6:0)+Math.hypot((anchor(b)?.x||0)-cx,(anchor(b)?.y||0)-cy)
    return pa-pb
   })
  for(let p of speakers){
   if(scale<0.24||shownMsg>=maxMsg)break
   let loc=B[p.inside],a=loc||anchor(p),offset=-(loc?68:28)*scale
   if(p.reaction&&w.t-p.reaction.t<Math.max(12,w.speed*7)){
    if(layerOpts.divine&&card(a,offset,p.name+' · '+p.reaction.kind,p.reaction.text,'#77438d'))shownMsg++
    continue
   }
   let q=w.people[p.listener]
   if(layerOpts.chat&&p.until>w.t&&p.bubble&&(!q||!q.dead&&q.inside===p.inside)){
    const tag=p.voice==='AI对话'?'AI · ':'对话 · '
    if(card(a,offset,tag+(loc?loc.name+' · ':'')+p.name+(q?' → '+q.name:''),p.bubble,p.voice==='AI对话'?'#155b7a':'#176052'))shownMsg++
   }
  }
  let shownEv=0
  for(let e of w.events){
   if(scale<0.24||shownEv>=2)break
   if(!['交易','钓鱼','招标','建设','招工','政务','私密'].includes(e.kind)||w.t-e.t>Math.max(6,(['招标','建设','招工','政务','私密'].includes(e.kind)?14:6)*w.speed))continue
   const isTrade=['交易','钓鱼'].includes(e.kind)
   const isCivic=['招标','建设','招工','政务'].includes(e.kind)
   if(isTrade&&!layerOpts.trade)continue
   if(isCivic&&!layerOpts.civic)continue
   if(e.kind==='私密'&&!layerOpts.chat)continue
   let a=B[e.place]||w.people[e.a]
   if(a&&card(a,-35*scale,(e.kind==='钓鱼'?'鱼获 · ':e.kind==='交易'?'¥  ':e.kind+' · ')+(a.name||'动态'),e.msg,e.kind==='招标'?'#a86416':e.kind==='建设'?'#2d6a87':e.kind==='政务'?'#2f5b87':e.kind==='私密'?'#9a3f68':e.kind==='招工'?'#2f7a53':'#9a5413'))shownEv++
  }
  const GOV_IDS=new Set([1,2,8,9,50,51,52,53,54])
  for(let b of B){
   if(povBlend>.55)continue
   const isHovered=hover?.[0]==='room'&&hover[1]===b.id
   const isGov=GOV_IDS.has(b.id)
   const isNpcShop=b.id>=baseCount&&b.kind>=3
   const isHome=(b.id>=12&&b.id<42)||(b.id>=baseCount&&b.kind>=0&&b.kind<3)
   const isBase=b.id<baseCount&&!isGov&&!isHome
   const showByLayer=(isGov&&layerOpts.gov)||(isBase&&layerOpts.base)||(isNpcShop&&layerOpts.npcShop)||(isHome&&layerOpts.home)
   if(!isHovered&&(scale<.34||!(labels&&showByLayer)))continue
   const labelText=b.id===10&&plot?'墓园 · '+(plot+1)+'区':(b.closed?b.name+' · 法拍招租':b.name)
   const col=b.closed?'#6b5552d9':isGov?'#24496ee6':isNpcShop?'#2c5a4ce6':isHome?'#5b6659cc':'#253e3bd9'
   card(b,-(depth?76:61)*scale,labelText,'',col)
  }
  // 人物头顶极简克制矢量状态胶囊（仅重病/通缉/全城前5达人/约会显示，绝不满屏刷屏！）
  if(labels&&layerOpts.status&&scale>=0.58&&povBlend<=.4){
   const wantedSet=new Set((w.wanted||[]).filter(x=>x.active).map(x=>x.id))
   const topVips=new Set((w.people||[]).filter(x=>!x.dead&&(x.followers?.length||0)>=25).sort((a,b)=>(b.followers?.length||0)-(a.followers?.length||0)).slice(0,5).map(x=>x.id))
   let badgeN=0
   for(const p of w.people){
    if(badgeN>=12||p.dead||p.inside!=null)continue
    let st=null
    if(wantedSet.has(p.id))st={type:'wanted',label:'通缉',bg:'#c9362e'}
    else if(p.emergency||(p.ill&&(p.health||100)<58))st={type:'ill',label:'就医',bg:'#2c877c'}
    else if(topVips.has(p.id))st={type:'vip',label:'达人',bg:'#c98a22'}
    else if(p.date&&p.date.until>w.t)st={type:'love',label:'约会',bg:'#d45276'}
    if(!st)continue
    const [bx,by]=project(anchor(p))
    if(bx<-24||bx>W+24||by<-24||by>H+24)continue
    const py=by-36*scale
    const pw=42,ph=17
    c.save()
    c.fillStyle='rgba(255,252,245,0.92)';c.strokeStyle=st.bg;c.lineWidth=1.3
    c.beginPath();c.roundRect(bx-pw/2,py-ph/2,pw,ph,8.5);c.fill();c.stroke()
    // 左侧精致几何矢量小图标
    const ix=bx-pw/2+9,iy=py
    c.fillStyle=st.bg;c.strokeStyle=st.bg
    if(st.type==='ill'){
     c.fillRect(ix-3.5,iy-1.2,7,2.4);c.fillRect(ix-1.2,iy-3.5,2.4,7)
    }else if(st.type==='vip'){
     c.beginPath();c.moveTo(ix-3.5,iy+2.5);c.lineTo(ix-3.5,iy-1.5);c.lineTo(ix-1.2,iy+0.5);c.lineTo(ix,iy-3);c.lineTo(ix+1.2,iy+0.5);c.lineTo(ix+3.5,iy-1.5);c.lineTo(ix+3.5,iy+2.5);c.closePath();c.fill()
    }else if(st.type==='love'){
     c.beginPath();c.arc(ix-1.7,iy-1,2,0,Math.PI*2);c.arc(ix+1.7,iy-1,2,0,Math.PI*2);c.moveTo(ix-3.5,iy-0.3);c.lineTo(ix,iy+3.4);c.lineTo(ix+3.5,iy-0.3);c.fill()
    }else{
     c.beginPath();c.arc(ix,iy,3.2,0,Math.PI*2);c.fill()
    }
    c.fillStyle='#24362b';c.font='600 9.5px system-ui';c.textAlign='left';c.textBaseline='middle'
    c.fillText(st.label,ix+6,py+0.5)
    c.restore()
    badgeN++
   }
  }
  if(labels&&scale<.34){
   for(const i of islands)card(i,-32*scale,i.name,'','#1a5246de')
  }
  if(labels&&scale>=.34&&povBlend<=.55){
   if(layerOpts.base){
    card(slots[38],-(depth?46:35)*scale,'垃圾站','','#3d664ae6')
    card({x:B[0].x+62,y:B[0].y+10},-(depth?40:30)*scale,'快递驿站'+(w.parcels?.filter(x=>x.status==='待取件').length?' · '+w.parcels.filter(x=>x.status==='待取件').length+'件待取':''),'','#d4742ce6')
   }
   if(layerOpts.inst){
    for(const rt of w.routes||[])for(const st of rt.stops||[]){
     const col=rt.kind==='air'?'#2d5c85e6':rt.kind==='hsr'?'#2c567ce6':'#236b52e6'
     const names=st.passengers?.length?' ('+st.passengers.slice(0,2).join('、')+')':''
     card(st,-(depth?46:34)*scale,st.name+(st.waiting?' · '+st.waiting+'人'+names:''),'',col)
     if(scale>1.25&&rt.kind!=='air'){
      card({x:st.x+(rt.kind==='hsr'?46:-15),y:st.y+(rt.kind==='hsr'?-18:0)},-(depth?28:22)*scale,'进站口','','#2e8b5fe6')
      card({x:st.x+(rt.kind==='hsr'?46:15),y:st.y+(rt.kind==='hsr'?18:0)},-(depth?28:22)*scale,'出站口','','#2b6296e6')
     }
    }
    for(const ds of w.districts||[])if(!ds.developed){
     card(ds,-(depth?34:24)*scale,ds.name+(ds.bidding?' · 招标开发中 '+(ds.progress||0)+'%':' · 未开垦'),'','#a87b23e6')
    }
    for(const inst of w.institutions||[]){
     const icol=inst.kind==='fire'?'#c9382ee6':inst.kind==='court'?'#8a4f2ce6':inst.kind==='prison'?'#4a4e54e6':inst.kind==='army'?'#3f593ae6':inst.kind==='clinic_sub'?'#2b7a78e6':'#244b7ae6'
     const cnt=inst.kind==='prison'?(w.people||[]).filter(p=>!p.dead&&p.prison?.until>w.t).length:(inst.staffIds||[]).length
     const guardTag=inst.kind==='prison'&&w.society?.activeGuardVisit?.until>w.t?' · 管教巡监中':''
     const suffix=inst.kind==='prison'?` · 在押${cnt}人${guardTag}`:(cnt?` · ${cnt}人`:'')
     card(inst,-(depth?54:38)*scale,inst.name+suffix,'',icol)
    }
   }
   if(layerOpts.civic){
    for(const inc of w.incidents||[]){
     if(inc.stage==='resolved')continue
     const ic=inc.kind==='fire'?'#d9342be6':inc.kind==='medical'?'#2b7a78e6':'#244b7ae6'
     const title=inc.kind==='fire'?(inc.stage==='onsite'?'现场灭火中':'消防出警'):inc.kind==='medical'?'急救赶赴现场':'警方出警处置'
     card({x:inc.tx,y:inc.ty},-(depth?68:48)*scale,title,`${inc.instName} · ${(inc.staffNames||[]).join('、')}`,ic,true)
    }
   }
  }
  // 拾光城全景小地图（自动覆盖向外扩展的全部道路、新区、高铁与机场，点击直飞）
  if(povBlend<=.35&&W>420&&H>360){
   const mx=18,my=H-176,mw=150,mh=104
   const toM=(wx,wy)=>[mx+((wx+5800)/14200)*mw,my+((wy+3000)/6800)*mh]
   c.save()
   c.fillStyle='rgba(24,42,38,0.84)';c.strokeStyle='rgba(245,235,205,0.55)';c.lineWidth=1.5
   c.beginPath();c.roundRect(mx,my,mw,mh,8);c.fill();c.stroke()
   for(const i of islands.slice(0,4+(w.skyIslands?.length||0))){
    c.fillStyle='#467d70';c.beginPath()
    for(const pt of i.poly)c.lineTo(...toM(...pt))
    c.fill()
   }
   c.strokeStyle='rgba(215,210,192,0.75)';c.lineWidth=1
   for(const rd of roads){
    c.beginPath()
    rd.forEach((n,i)=>{const [px,py]=toM(n.x,n.y);if(i)c.lineTo(px,py);else c.moveTo(px,py)})
    c.stroke()
   }
   for(const ds of w.districts||[])if(!ds.developed){
    const [px,py]=toM(ds.x,ds.y);c.fillStyle='#e5b244';c.fillRect(px-3,py-2,6,4)
   }
   for(const rt of w.routes||[])for(const st of rt.stops||[]){
    const [px,py]=toM(st.x,st.y)
    c.fillStyle=rt.kind==='air'?'#6ec6ff':rt.kind==='hsr'?'#ffd166':'#52d1a0'
    c.beginPath();c.arc(px,py,rt.kind==='air'?3:2,0,Math.PI*2);c.fill()
   }
   const [vx,vy]=toM(cx,cy)
   const vw=Math.max(8,Math.min(mw-4,(W/Math.max(0.12,scale)/9600)*mw))
   const vh=Math.max(6,Math.min(mh-4,(H/Math.max(0.12,scale)/6800)*mh))
   c.strokeStyle='#fff4a3';c.lineWidth=1.5;c.strokeRect(vx-vw/2,vy-vh/2,vw,vh)
   c.fillStyle='#f6f2df';c.font='bold 9px system-ui';c.textAlign='left'
   c.fillText('拾光城全景小地图 · 点击直飞',mx+6,my+11)
   c.restore()
  }

 }
 requestAnimationFrame(frame)
  // 键盘丝滑镜头操控：WASD/方向键平移 · Q/E 左右旋转 · R/F 上下调俯仰 · +/- 缩放
 window.addEventListener('keydown',e=>{
  if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
  const k=e.key.toLowerCase()
  const step=160/Math.max(0.14,scale)
  if(k==='w'||k==='arrowup'){stopCinema();stopPOV(false);follow=null;cx+=dx(0,-step);cy+=dy(0,-step)}
  else if(k==='s'||k==='arrowdown'){stopCinema();stopPOV(false);follow=null;cx+=dx(0,step);cy+=dy(0,step)}
  else if(k==='a'||k==='arrowleft'){stopCinema();stopPOV(false);follow=null;cx+=dx(-step,0);cy+=dy(-step,0)}
  else if(k==='d'||k==='arrowright'){stopCinema();stopPOV(false);follow=null;cx+=dx(step,0);cy+=dy(step,0)}
  else if(k==='q'&&depth){angle=(angle-0.14+Math.PI*2)%(Math.PI*2)}
  else if(k==='e'&&depth){angle=(angle+0.14)%(Math.PI*2)}
  else if(k==='r'&&depth){pitch=Math.max(0.22,pitch-0.06)}
  else if(k==='f'&&depth){pitch=Math.min(0.88,pitch+0.06)}
  else if(k==='='||k==='+'){zoom(1.18,canvas.clientWidth/2,canvas.clientHeight/2)}
  else if(k==='-'){zoom(1/1.18,canvas.clientWidth/2,canvas.clientHeight/2)}
 })
 return {rotate(){if(depth)angle=(angle+Math.PI/4)%(2*Math.PI)},cyclePitch(){if(!depth)return;pitch=pitch<0.32?0.42:pitch<0.58?0.74:0.24},setLayers(patch){Object.assign(layerOpts,patch)},getLayers(){return {...layerOpts}},mode(){depth=!!gpu&&!depth;return depth},home(){stopCinema();stopPOV(false);home()},setCity(id){stopCinema();stopPOV(false);follow=null;cut=null;activeCity=id||'shiguang';if(activeCity==='all'){cx=200;cy=120;z=.095}else if(activeCity==='shiguang'){home()}else{const off=CITY_OFFSETS[activeCity]||{x:0,y:0};cx=off.x;cy=off.y+160;z=.52}},flyTo(fx,fy,fz=1.15){stopCinema();stopPOV(false);follow=null;cut=null;cx=fx;cy=fy;z=fz},zoom,locate(id){stopCinema();stopPOV(false);locate(id)},focus(id,sector=0){stopCinema();stopPOV(false);focus(id,sector)},toggle(){labels=!labels},stop(){stopCinema();stopPOV(true);follow=null},cinema:setCinema,cinemaNext:nextCinemaShot,cinemaHold:toggleCinemaHold,cinemaState(){return {active:cinemaOn,hold:cinemaHold,target:follow,reason:cinemaReason,tier:cinemaTier,angle}},enterPOV,exitPOV(){stopPOV(true)},povState(){return {active:povOn,target:follow}},
   screenOf(id){const a=pos.get(id)||indoor.get(id);if(!a)return null;const [x,y]=project(a);return {x,y,scale,pose:a.pose||null}}}
}
