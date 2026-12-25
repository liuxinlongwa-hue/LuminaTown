import {renderer} from './mesh.mjs'
import {village} from './village.mjs'
import {actor} from './actor.mjs'
import {outfit,lookFrame} from './resident.mjs'
import {roomScene} from './rooms.mjs'
import {car,pet as drawPet,park} from './street.mjs'
import {buildings as B,roads,route,graves,gravePoint,outdoors,baseCount,lights,horizontalGreen,east,south,seasonOf} from './world.mjs'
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
 if(v.vertical)c.rotate(Math.PI/2)
 let paint=ambulance?'#fffcf0':['#bd4d32','#e4a937','#5577aa','#417d70'][v.color]
 oval(0,2,18,10,'#4a402b50')
 for(let x of [-10,6])for(let y of [-9,5])r(x,y,6,5,'#393735')
 steps(-16,-8,32,16,3,'#37423f');steps(-15,-7,30,14,3,paint)
 r(4,-6,5,12,'#264958');r(5,-5,2,8,'#96d8d9');r(13,-5,2,3,cream);r(13,3,2,3,cream)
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
function ground(plots,night){
 seed=78
 // 2× 超大规划地图：使用 4096×2940 纹理覆盖 (-3200,-2200) → (4600,3400) 世界范围（兼容所有 GPU）
 const GX=-3200,GY=-2200,GW=7800,GH=5600
 let canvas=document.createElement('canvas');canvas.width=3900;canvas.height=2800;c=canvas.getContext('2d')
 c.scale(0.5,0.5);c.translate(-GX,-GY)
 r(GX,GY,GW,GH,depth?'#a7be79':'#a1cd69')
 for(let i=0;i<18000;i++){
  let x=GX+random(GW),y=GY+random(GH)
  r(x,y,4+random(10),4,i%2?'#91bf5b':'#b5d976')
  if(i%8===0){r(x,y,4,5,'#6ca44d');r(x+5,y-3,4,6,'#7eae4b');r(x,y-3,5,5,i%3?'#fff2b5':'#fc9777')}
 }
 for(let y=GY;y<GY+GH;y+=10){
  let l=east(-680)+Math.round(74*Math.sin(y/200)),u=east(2060)+Math.round(70*Math.cos(y/190))
  for(let [inset,col] of [[0,'#eed48f'],[12,'#6bd3cd'],[24,'#4db9cc']]){
   r(GX,y,Math.max(0,l-GX-inset),10,col);r(u+inset,y,Math.max(0,GX+GW-u-inset),10,col)
  }
  let x=740+Math.round(11*Math.sin(y/90)+5*Math.sin(y/32))
  r(x-46,y,94,10,'#749e52');r(x-42,y,86,10,'#ecca82');r(x-38,y,78,10,'#66d5cc');r(x-33,y,68,10,'#4abace')
  r(x-28+random(45),y,random(12)+3,4,'#99e4dc')
 }
 for(let x=-810;x<2010;x+=22)for(let y=-750;y<1670;y+=23){
  let tx=x+random(21),ty=y+random(19)
  if(depth)continue // 3D 模式下不在地面烤 2D 贴图树，全部改用真实立体树
  if(Math.abs(tx-740)<54||B.some(b=>Math.abs(tx-b.x)<61&&ty>b.y-47&&ty<b.road.y+33))continue
  if(random(6)===0||random(10)<5&&(ty<south(0)||ty>south(890)||tx<east(5)||tx>east(1100)||tx>east(800)&&ty<south(210)))(random(3)?tree:pine)(tx,ty,.6+random(60)/100)
 }
 c.lineJoin=c.lineCap='round'
 for(let [width,color] of [[68,'#aa955e'],[65,'#ead6ad'],[40,'#fff1cc'],[36,depth?'#5a6268':'#7e7b74']]){
  for(let road of roads){
   c.beginPath()
   for(let n of road)c.lineTo(n.x,n.y)
   c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
 }
 for(let road of roads)for(let [i,a] of road.entries()){
  if(!i)continue
  let b=road[i-1]
  let len=Math.hypot(a.x-b.x,a.y-b.y)
  for(let j=18;j<len-14;j+=21){
   let f=j/len,h=Math.abs(a.x-b.x)>Math.abs(a.y-b.y)
   r(a.x*f+b.x*(1-f)-(h?5:1),a.y*f+b.y*(1-f)-(h?1:5),h?10:2,h?2:10,'#f0d798')
  }
 }
 for(let y of [354,613].map(south)){
  for(let j=east(682);j<east(802);j+=7){for(let k of [-31,16]){r(j,y+k,7,15,'#865034');r(j,y+k,6,15,'#d79454')}}
  fence(east(682),y-32,162);fence(east(682),y+32,162)
 }
 for(let b of B){
  c.save();c.translate(b.x,b.y)
  r(-7,20,14,b.road.y-b.y-37,'#ebc78d')
  if(b.district||b.id>=12&&b.id<42&&b.id%3){fence(-51,32,31);fence(19,32,30)}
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
 if(!depth)for(let [x,y,s] of [[110,244,'桂花小区'],[327,735,'南岸里']]){
  x=east(x);y=south(y)
  r(x-23,y-32,5,29,ink);r(x+17,y-32,5,29,ink);r(x-29,y-35,58,16,ink);r(x-31,y-37,62,4,'#538477');text(s,x,y-23,10,cream)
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
  let score=0,reason=s||'日常'
  if(w.ai?.dialogue?.includes(p.id)){score+=100;reason='正在交谈'}
  if(p.emergency){score+=90;reason='紧急救援'}
  else if(p.duty&&w.car?.state&&w.car.state!=='待命'){score+=88;reason='出警执勤'}
  else if(p.mourning){score+=85;reason='参加葬礼'}
  if(p.reaction&&w.t-p.reaction.t<10){score+=70;reason=p.reaction.kind+'反应'}
  if(p.until>w.t){score+=66;reason='对话中'}
  if(/招标|竞标/.test(s)){score+=95;reason='重要 · 招标动态'}
  else if(/开工|施工|开垦|建房|建楼/.test(s)){score+=82;reason='建设动态'}
  else if(/招工|雇佣/.test(s)){score+=74;reason='招工动态'}
  else if(/拉货|货车|搬运|加班|夜宵/.test(s)){score+=58;reason=s}
  if(act?.type==='fish'){score+=act.phase==='reel'||act.phase==='catch'?72:58;reason=s||'湖边钓鱼'}
  else if(act?.type==='visit'){score+=60;reason=s||'墓前祭拜'}
  else if(act?.playmate!=null){score+=62;reason=s||'结伴玩耍'}
  else if(act?.type==='swing'||act?.type==='kick'||act?.type==='jump'){score+=48;reason=s}
  else if(s==='做晚饭'||s.startsWith('吃')&&s.includes('晚饭')){score+=54;reason=s}
  else if(/拉琴|太极|写生|唱歌|跳舞|瑜伽|晨跑|拍照/.test(s)){score+=38;reason=s}
  else if(p.inside==null&&p.path){score+=16;reason=s||'街头漫步'}
  else if(p.inside==null){score+=12;reason=s||'户外驻足'}
  else if(!['睡觉','午睡'].includes(s)){score+=8;reason=s||'室内活动'}
  else score-=40
  if(p.id===lastId)score-=120
  else if(recent.includes(p.id))score-=80
  // 轻微确定性扰动避免同分永远锁定同一人
  score+=((p.id*37+Math.floor(w.t/5)*13)%11)*0.5
  if(score>bestScore){bestScore=score;best={id:p.id,reason,score}}
 }
 return best
}
export function map(canvas,get,select){
 const tracker=document.getElementById('tracker')
 const layer=document.createElement('canvas'),indoor=new Map()
 layer.id='scene';canvas.before(layer)
 let gpu,angle=.32,clock=0,cut=null
 try{gpu=renderer(layer)}catch{depth=false;document.querySelector('[data-act=mode]').textContent='2D'}
 const tilt=()=>depth?.72:1
 const cos=()=>depth?Math.cos(angle):1,sin=()=>depth?Math.sin(angle):0
 const project=a=>[ox+(cos()*a.x-sin()*a.y)*scale,oy+(sin()*a.x+cos()*a.y)*scale*tilt()]
 const dx=(x,y)=>(cos()*x+sin()*y/tilt())/scale
 const dy=(x,y)=>(cos()*y/tilt()-sin()*x)/scale
 let bg,layout,fog,vehicles=new Map()
 const ctx=canvas.getContext('2d'),pos=new Map()
 let cx=east(520),cy=south(333),z=.92,scale=1,ox,oy,start,labels=true,follow=null,hover=null,selectedVehicle=null
 function zoom(f,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
  let old=z;z=Math.max(.12,Math.min(7,z*f));cx+=dx(x-canvas.clientWidth/2,y-canvas.clientHeight/2)*(1-old/z);cy+=dy(x-canvas.clientWidth/2,y-canvas.clientHeight/2)*(1-old/z)
 }
 function bounds(){
  let x=B.map(b=>b.x),y=B.map(b=>b.y)
  return [Math.min(...x,-2200)-420,Math.max(...x,3200)+420,Math.min(...y,-1400)-420,Math.max(...y,2600)+420]
 }
 function home(){
  cut=null;angle=0
  let [l,r,u,d]=bounds()
  cx=(l+r)/2;cy=(u+d)/2
  z=Math.min(canvas.clientWidth/(r-l),canvas.clientHeight/((d-u)*tilt()))/Math.max(.72,canvas.clientWidth/944,canvas.clientHeight/610);follow=null
 }
 function locate(id){follow=id;cut=null;z=depth?3.35:1.85}
 let plot=0,stones=[],lastFrame=-100,previousView,lastWorldT=null,lastWorldAt=0,tickMs=1050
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
 let cinemaOn=false,cinemaSince=0,cinemaReason='',cinemaRecent=[],cinemaDur=12000,onCinemaChange=null
 function stopCinema(){
  if(!cinemaOn)return
  cinemaOn=false;cinemaReason='';follow=null
  const b=document.querySelector('[data-act=cinema]');if(b)b.classList.remove('active')
  onCinemaChange?.(false)
 }
 function cutCinema(t,w){
  const shot=pickCinemaShot(w,follow,cinemaRecent)
  if(!shot)return false
  if(follow!=null){cinemaRecent.push(follow);if(cinemaRecent.length>3)cinemaRecent.shift()}
  follow=shot.id;cut=null;cinemaSince=t;cinemaReason=shot.reason
  return true
 }
 function setCinema(on,t=performance.now()){
  const next=on==null?!cinemaOn:!!on
  if(!next){stopCinema();return false}
  const w=get();if(!w)return false
  cinemaOn=true;cinemaRecent=[]
  cutCinema(t,w)
  const b=document.querySelector('[data-act=cinema]');if(b)b.classList.add('active')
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
  let a=[...pos,...indoor].reverse().find(([id,v])=>over(v,9,23)&&(!get().people[id].activity?.zone||get().people[id].activity.zone===plot))
  if(a)return ['person',a[0]]
  let grave=stones.find(v=>over(v,10,19))
  if(grave)return ['person',grave.p.id]
  let van=vehicles.get('ambulance')
  if(van&&Math.hypot(van.x-x,van.y-y)<20){
   const aid=get().rescue?.job?.id
   if(aid!=null)return ['person',aid]
   cx=van.x;cy=van.y;return null
  }
  for(const rt of get().routes||[])for(const st of rt.stops||[]){
   if(Math.hypot(st.x-x,st.y-y)<(rt.kind==='air'?90:36)){
    const names=st.passengers?.length?st.passengers.join('、'):'暂无候车'
    const tt=(rt.timetable||[]).map(t=>`${t.code} ${t.dep}${t.arr?'→'+t.arr:''}`).join(' | ')
    selectedVehicle={key:'st-'+st.id,label:`${st.name}（${st.waiting||0}人）· 候车：${names}`+(tt?` · 时刻表：${tt}`:''),x:st.x,y:st.y,until:performance.now()+6500}
    cx=st.x;cy=st.y;return null
   }
  }
  let car=vehicles.get('car')
  if(car&&Math.abs(car.x-x)<24&&Math.abs(car.y-y-6)<16){
   const oid=get().car?.officer
   if(oid!=null)return ['person',oid]
   selectedVehicle={key:'car',label:'警车 · '+(get().car?.state||'待命'),x:car.x,y:car.y,until:performance.now()+4200}
   cx=car.x;cy=car.y;return null
  }
  for(let i=0;i<(get().cars?.length||0);i++){
   const ac=vehicles.get('auto'+i)
   if(ac&&Math.abs(ac.x-x)<22&&Math.abs(ac.y-y)<16){
    const obj=get().cars[i],dest=B[obj.dest]?.name||'镇内巡游'
    const kind=i<2?'物流小货车 · 运输建材/农产品':'居民私家车 · '+(obj.wait?'礼让/等灯中':'行驶中')
    selectedVehicle={key:'auto'+i,label:kind+' → '+dest,x:ac.x,y:ac.y,until:performance.now()+4200}
    cx=ac.x;cy=ac.y;return null
   }
  }
  for(let pet of get().animals){
   let pt=vehicles.get(pet.name)
   if(pt&&!pet.store&&get().people[pet.owner]?.inside==null&&Math.abs(pt.x+(pet.owner==null?0:13)-x)<11&&Math.abs(pt.y-y-6)<10)return pet.owner==null?['room',49]:['person',pet.owner]
  }
  let b=B.find(b=>Math.abs(b.x-x)<([43,10].includes(b.id)?71:52)&&y>b.y-(depth?36:65)&&y<b.y+33||depth&&over(b,39,59))
  return b?['room',b.id]:null
 }
 let rotStart=null
 canvas.oncontextmenu=e=>{if(depth)e.preventDefault()}
 canvas.onwheel=e=>{
  e.preventDefault()
  // Shift + 滚轮/双指滑动：平滑自由旋转视角；双指捏合(ctrlKey)或普通滚轮：丝滑比例缩放，不再一滑爆缩/爆放。
  if(e.shiftKey){
   if(depth){
    const d=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)
    angle=(angle-Math.max(-90,Math.min(90,d))*0.0042+Math.PI*2)%(Math.PI*2)
   }
   return
  }
  const dy=Math.max(-100,Math.min(100,e.deltaY))
  const sens=e.ctrlKey?0.0082:0.0019
  zoom(Math.exp(-dy*sens),e.offsetX,e.offsetY)
 }
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  if(e.shiftKey||e.button===2||e.button===1){
   rotStart=[e.clientX,e.clientY,angle]
   start=null
   return
  }
  start=[e.clientX,e.clientY,cx,cy]
 }
 canvas.onpointermove=e=>{
  if(rotStart){
   if(depth)angle=(rotStart[2]+(e.clientX-rotStart[0])*0.0068+Math.PI*2)%(Math.PI*2)
   return
  }
  if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>=6){let [l,r,u,d]=bounds();stopCinema();stopPOV(false);follow=null;cut=null;cx=Math.min(r,Math.max(l,start[2]+dx(start[0]-e.clientX,start[1]-e.clientY)));cy=Math.min(d,Math.max(u,start[3]+dy(start[0]-e.clientX,start[1]-e.clientY)))}
  else if(!start){hover=hit(e);canvas.style.cursor=hover?'pointer':'grab'}
 }
 canvas.onpointerup=e=>{
  if(rotStart){rotStart=null;return}
  if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<6){
   // 小地图点击直接跳转视野（已上移至底部缩放栏上方，无遮挡）
   if(e.offsetX>=18&&e.offsetX<=168&&e.offsetY>=canvas.clientHeight-176&&e.offsetY<=canvas.clientHeight-72){
    const mx=(e.offsetX-18)/150,my=(e.offsetY-(canvas.clientHeight-176))/104
    cx=-3200+mx*7800;cy=-2200+my*5600;stopCinema();stopPOV(false);follow=null;cut=null
   }else{
    let h=hit(e);if(h)select(...h)
   }
  }
  start=null
 }
 canvas.onpointercancel=()=>{start=null;rotStart=null}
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
   if(stale||t-cinemaSince>=cinemaDur)cutCinema(t,w)
   if(depth&&w.speed)angle=(angle+dtFrame*0.000045)%(2*Math.PI)
  }
  const tracked=w.people[follow]
  povBlend+=((povOn?1:0)-povBlend)*Math.min(1,dtFrame/260)
  if(Math.abs(povBlend-(povOn?1:0))<.004)povBlend=povOn?1:0
  if(povOn&&!tracked)stopPOV(true)
  if(tracked?.activity?.type==='visit')plot=tracked.activity.zone
  const room=depth?(tracked?tracked.inside:cut):null
  layer.hidden=!depth
  canvas.classList.toggle('overlay',depth)
  let night=w.t%1440<345||w.t%1440>1140
  const season=seasonOf(w.t).index
  const signature=depth+':'+night+':'+season+':'+w.plots.map(l=>l.id+':'+!!l.open).join()
  if(layout!==signature+'|'+room){
   const changed=layout?.split('|')[0]!==signature
   layout=signature+'|'+room
   if(changed)bg=ground(w.plots,night)
   if(depth)gpu.bake(bg,pen=>{
    village(pen,B.filter(b=>b.id!==room&&(b.id<baseCount||w.plots[b.id-baseCount]?.open)),night)
    park(pen,B[7].x,B[7].y)
    // 沿街与镇郊撒入更茂密的四季 3D 树木与 3D 小区牌楼。
    const leafPal=[['#588542','#88b863','#e8a7b8'],['#3e6d37','#6e9851','#8db264'],['#b56b32','#d98e3a','#e8be55'],['#5e6d68','#9aa8a4','#e8eef0']][season]
    const pinePal=[['#2d6146','#4d8e5c','#67ad72'],['#25573e','#387249','#4f8e57'],['#395740','#5e7344','#8d8848'],['#3d524e','#708782','#eef4f6']][season]
    for(const [ax,ay,col] of [[east(110),south(244),'#3f7363'],[east(327),south(735),'#8a5a3a']]){
     for(const s of [-1,1]){
      pen.box(ax+s*22,ay,15,4.2,4.2,30,'#6e4d35')
      pen.box(ax+s*22,ay,1.6,6.4,6.4,3.2,'#c7bca6')
     }
     pen.box(ax,ay,28.5,56,5.2,9.5,col)
     pen.box(ax,ay,34.4,62,8.5,2.6,season===3?'#e8eef0':'#324a42')
     pen.box(ax,ay+2.8,28.5,38,0.6,5.2,'#fff3d4')
    }
    // 棱角分明的立体多面山峰（替换原本像圆蛋的椭圆球体）。
    const hillPal=season===3?['#6a7b85','#9aaab5','#eef4f7']:season===2?['#6b6452','#9c7c4c','#d4cbbd']:['#4d6b47','#6d8f56','#cfd9d4']
    const peak=(hx,hy,rx,ry,h)=>{
     const a=[hx-rx,hy+ry*0.3,0],b=[hx+rx,hy+ry*0.2,0],c=[hx+rx*0.15,hy-ry,0],d=[hx-rx*0.2,hy+ry,0],top=[hx,hy,h]
     pen.tri(a,d,top,hillPal[0]);pen.tri(d,b,top,hillPal[1]);pen.tri(b,c,top,hillPal[1]);pen.tri(c,a,top,hillPal[0])
     const s=0.34,st=[hx,hy,h+0.4]
     const sa=[hx-rx*s,hy+ry*0.3*s,h*(1-s)],sb=[hx+rx*s,hy+ry*0.2*s,h*(1-s)],sc=[hx+rx*0.15*s,hy-ry*s,h*(1-s)],sd=[hx-rx*0.2*s,hy+ry*s,h*(1-s)]
     pen.tri(sa,sd,st,hillPal[2]);pen.tri(sd,sb,st,hillPal[2]);pen.tri(sb,sc,st,hillPal[2]);pen.tri(sc,sa,st,hillPal[2])
    }
    for(const [hx,hy,rx,ry,h] of [[-1850,-1520,280,200,190],[-950,-1620,320,220,240],[-120,-1680,340,210,215],[840,-1650,360,220,255],[1880,-1580,320,210,210],[2980,-1520,310,200,200],[3850,-420,260,290,175],[-2450,120,250,320,165]]){
     peak(hx,hy,rx,ry,h)
    }
    // 路边 3D 垃圾桶（公园 7 号的垃圾桶放在西南入口草地边，避开池塘水面）
    for(const bid of w.sanitation?.bins||[]){
     const bb=B[bid];if(!bb)continue
     const bx=bid===7?bb.x-54:bb.x+32,by=bid===7?bb.y+34:bb.y+28
     pen.box(bx,by,4.2,5.5,5.5,8.4,'#4d7863')
     pen.box(bx,by,8.7,6.2,6.2,1.1,'#355445')
    }
    const dx=east(1050),dy=south(120)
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
        pen.box(px,py,zh/2,7.5,7.5,zh,'#7f878b')
        pen.box(px,py,zh-1.6,12,12,2.6,'#8d9599')
       }
      }
      for(let si=0;si<stops.length;si++){
       const st=stops[si],arrived=rt.stopIdx===si&&rt.dwell>0
       // 主站房 + 站台黄色安全线
       pen.box(st.x+26,st.y,11,36,74,22,'#e5eaee')
       pen.box(st.x+26,st.y,23,42,80,2.8,'#2c679c')
       pen.box(st.x+10,st.y,0.8,2.2,72,0.5,'#f2c94c')
       // 独立「进站口」与「出站口」双雨棚 + 闸机门柱
       pen.box(st.x+46,st.y-18,7,14,18,14,'#d9f0e4')
       pen.box(st.x+46,st.y-18,14.8,18,22,2,'#2e8b5f')
       pen.box(st.x+46,st.y+18,7,14,18,14,'#dbe9f7')
       pen.box(st.x+46,st.y+18,14.8,18,22,2,'#2b649c')
       // 到站指示灯（列车停靠时亮翠绿）+ 连接至最近路口的接驳小路
       pen.rod(st.x+26,st.y-36,24,st.x+26,st.y-36,34,0.7,'#3c474a')
       pen.ball(st.x+26,st.y-36,35,3.2,3.2,3.2,arrived?'#4aff80':'#ffbe4d')
       let nearN=null,bestD=1e9
       for(const rd of roads)for(const n of rd){const d=Math.hypot(n.x-st.x,n.y-st.y);if(d<bestD){bestD=d;nearN=n}}
       if(nearN&&bestD<420)pen.rod(st.x+46,st.y,0.16,nearN.x,nearN.y,0.16,6.5,'#c7b892')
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
     const sb=B[sid];if(!sb)continue
     // 门前微广场铺装 + 两侧矮花箱与灌木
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
     if(len<240)continue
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
    // 3) 有疏密节奏的成片林丛（乔木+伴生灌木+石块），告别均匀撒点的稀疏荒原
    for(let x=-2200;x<3400;x+=135)for(let y=-1400;y<2600;y+=135){
     const tx=x+tr(64)-32,ty=y+tr(64)-32
     if(Math.abs(tx-740)<62||nearRoad(tx,ty)||nearInfra(tx,ty)||B.some(b=>Math.abs(tx-b.x)<74&&ty>b.y-60&&ty<b.road.y+42))continue
     const cluster=tr(5)
     if(cluster===0){
      // 偶发草坡石块 + 矮灌木
      pen.ball(tx,ty,2.6,6.5,5.2,3.4,'#8f928d')
      pen.ball(tx+7,ty+4,2.8,4.6,4.1,3.1,leafPal[0])
      continue
     }
     const s=0.88+tr(65)/100
     const count=cluster>=3?2:1
     for(let c=0;c<count;c++){
      const gx=tx+(c?tr(34)-17:0),gy=ty+(c?tr(34)-17:0)
      if(Math.abs(gx-740)<62||nearRoad(gx,gy)||nearInfra(gx,gy)||B.some(b=>Math.abs(gx-b.x)<74&&gy>b.y-60&&gy<b.road.y+42))continue
      const sc=c?s*0.72:s
      if(tr(3)===0){
       pen.rod(gx,gy,0.2,gx,gy,10*sc,1.35*sc,'#6b4c34')
       for(let j=0;j<3;j++)pen.ball(gx,gy,(10+j*7.5)*sc,(10.5-j*2.1)*sc,(10.5-j*2.1)*sc,4.4*sc,pinePal[j])
      }else{
       pen.rod(gx,gy,0.2,gx,gy,11*sc,1.25*sc,'#74533c')
       pen.ball(gx,gy,15*sc,7.8*sc,7.4*sc,7.5*sc,leafPal[0])
       pen.ball(gx-3.2*sc,gy+2.2*sc,19*sc,5.0*sc,4.6*sc,5.0*sc,leafPal[1])
       pen.ball(gx+3.2*sc,gy-2.2*sc,20*sc,4.4*sc,4.0*sc,4.4*sc,tr(4)===0?leafPal[2]:leafPal[1])
      }
      if(!c&&tr(2)===0)pen.ball(gx+7*sc,gy+5*sc,2.6*sc,4.5*sc,4.0*sc,2.8*sc,leafPal[0])
     }
    }
   })
  }
  let W=canvas.clientWidth,H=canvas.clientHeight,d=Math.min(2,devicePixelRatio)
  const animatingPOV=Math.abs(povBlend-(povOn?1:0))>.004
  let view=[room,angle,depth,plot,cx,cy,z,follow,cinemaOn,povOn,povBlend.toFixed(2),labels,hover,W,H,d,w.t,w.events[0]?.id,w.weather,w.speed].join()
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
  let v=w.rescue

  for(let p of w.people){
   if(p.dead||p.inside!=null||p.emergency&&v.state==='送医中'&&v.job?.id===p.id||p.duty&&['出警中','返程'].includes(w.car.state)){pos.delete(p.id);continue}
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
   if(p.emergency&&v.job?.id===p.id&&v.state==='送医中')return smooth('ambulance',v,movePeriod)
   if(p.duty&&['出警中','返程'].includes(w.car.state))return smooth('car',w.car,movePeriod)
   return indoor.get(p.id)||B[p.inside]||pos.get(p.id)||p
  }
  tracker.hidden=!tracked||povOn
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
    const title='🎬 正在拍摄 '+tracked.name+' · '+(tracked.dead?'已离世':B[tracked.inside]?.name||cinemaReason||tracked.action)+' · '+left+'秒后切镜　×'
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
  indoor.clear()
  if(depth){
   const visible=a=>{if(povBlend>.15)return true;const [x,y]=project(a);return x>-45*scale&&y>-45*scale&&x<W+45*scale&&y<H+60*scale}
   const sec=clock/1000
   const mDay=w.t%1440
   const sky=night?[.09,.12,.24]:mDay<460||mDay>1040?[.86,.64,.52]:w.weather===3||w.weather===2?[.58,.66,.74]:w.weather===5?[.78,.82,.84]:[.64,.83,.96]
   gpu.draw({cx,cy,scale,width:W,height:H,angle,light:night?.59:w.weather?.88:1,persp:povBlend,eyeZ:34,sky},pen=>{
    if(room!=null){
     const ps=w.people.filter(p=>!p.dead&&p.inside===room)
     const present=new Set(ps.map(p=>p.id))
     for(const [nid,nav] of indoorNav)if(nav.room!==room||!present.has(nid))indoorNav.delete(nid)
     const seats=roomScene(pen,B[room],ps)
     ps.forEach((p,i)=>{
      const seat=seats[i]
      if(!seat)return
      let nav=indoorNav.get(p.id)
      if(!nav||nav.room!==room){
       // 刚进屋从门口走进来，切换动作时从上一件家具平滑走到新家具。
       nav={room,x:B[room].x,y:B[room].y+38,z:0,yaw:Math.PI,pose:'walk',prevPose:'idle',since:sec,shownT:0}
       if(!w.speed){nav.x=seat.x;nav.y=seat.y;nav.z=seat.z;nav.yaw=seat.yaw;nav.pose=seat.pose;nav.prevPose=seat.pose}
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
    for(let l of lights){
     if(!visible(l))continue
     const hg=horizontalGreen(l,w.t)
     const ph=(w.t+l.offset)%18
     const hyellow=ph===8,vyellow=ph===17
     const hleft=ph>=6&&ph<8,vleft=ph>=15&&ph<17
     // 全向清晰 3D 斑马线、停车线与白色左转待转区方框
     for(let i=-10;i<=10;i+=5){
      pen.box(l.x+i,l.y-23,.18,2.6,8,.2,'#fff8e0')
      pen.box(l.x+i,l.y+23,.18,2.6,8,.2,'#fff8e0')
      pen.box(l.x-23,l.y+i,.18,8,2.6,.2,'#fff8e0')
      pen.box(l.x+23,l.y+i,.18,8,2.6,.2,'#fff8e0')
     }
     pen.box(l.x-29,l.y,.2,1.2,28,.2,'#f7e29a')
     pen.box(l.x+29,l.y,.2,1.2,28,.2,'#f7e29a')
     pen.box(l.x,l.y-29,.2,28,1.2,.2,'#f7e29a')
     pen.box(l.x,l.y+29,.2,28,1.2,.2,'#f7e29a')
     // 左转待转区（路口中央虚线引导框）
     for(const [bx,by] of [[-11,-5],[11,5],[-5,11],[5,-11]])pen.box(l.x+bx,l.y+by,.21,3.2,3.2,.18,'#eaf2f5')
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
    for(let [i,obj] of [...w.cars,v,w.car].entries()){
     let type=obj===v?'ambulance':obj===w.car?'police':'auto'
     let a=smooth(obj===v?'ambulance':obj===w.car?'car':'auto'+i,obj,movePeriod)
     // 靠右行驶：按行驶方向偏移到左右双向车道，避免对向车辆重叠穿插。
     const yaw=a.yaw??(obj.vertical?Math.PI/2:0),lane=7.5
     const lx=a.x-Math.sin(yaw)*lane,ly=a.y+Math.cos(yaw)*lane
     if(visible({x:lx,y:ly})){
      car(pen,lx,ly,yaw,type,obj.color??0,sec)
      // 第 0、1 辆日常车改为载货小货车外观，体现农场↔工坊↔超市的物流运输。
      const cYaw=Math.cos(yaw),sYaw=Math.sin(yaw)
      if(type==='auto'&&i<2)pen.box(lx-cYaw*7,ly-sYaw*7,8.5,12,11,6.5,'#b88b55',yaw)
      // 夜晚前大灯暖光 + 等灯刹车尾灯
      if(night)for(const s of [-4,4])pen.ball(lx+cYaw*16-sYaw*s,ly+sYaw*16+cYaw*s,4.2,2.2,2.2,1.6,'#fff4c2')
      if(obj.wait)for(const s of [-4,4])pen.ball(lx-cYaw*15-sYaw*s,ly-sYaw*15+cYaw*s,4.2,1.6,1.6,1.2,'#ff3b30')
     }
    }
    // 夜晚路口暖黄路灯（移除在无透明混合 WebGL 下会变成实心黄八边形的地面假光晕）
    const outageZone=w.grid?.outage?.zone||null
    const zoneOfX=x=>x<east(650)?'west':x>east(1050)?'east':'core'
    for(let l of lights){
     if(!visible(l))continue
     const sx=l.x+25,sy=l.y+25,down=outageZone===zoneOfX(l.x)
     pen.box(sx,sy,1.2,2.6,2.6,2.4,'#525d61')
     pen.rod(sx,sy,2.0,sx,sy,24,0.65,'#3c474a')
     pen.ball(sx,sy,24.6,2.2,2.2,2.2,night&&!down?'#ffe28a':'#788285')
     if(night&&!down)pen.ball(sx,sy,0.12,26,26,0.12,'#6b5d36')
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
       car(pen,tx,ty,yaw,'auto',3,sec)
       pen.box(tx-Math.cos(yaw)*6,ty-Math.sin(yaw)*6,10,15,12,9,'#4b8562',yaw)
      }
     }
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
      for(let k=-1;k<=1;k++){
       const ox=cyA*k*42,oy=syA*k*42
       pen.box(tx+ox,ty+oy,6.5,38,11,9.5,'#f4f7f9',yaw)
       pen.box(tx+ox,ty+oy,6.5,38,11.4,2.2,'#2c679c',yaw)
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
     if(scale<.88&&!phase&&p.id!==follow){
      const size=p.age<12?.72:1,f=lookFrame(p)
      pen.box(a.x,y,6*size,4,3,11*size,f.pants);pen.box(a.x,y,14*size,7*size,5,9*size,f.top)
      pen.ball(a.x,y,21*size,3.4,3.4,3.7,f.skin);pen.ball(a.x,y,23*size,3.6,3.6,2.2,f.hair)
     }else {
      // 刚换姿势的 0.44 秒内，从上一姿势的地面状态缓到新姿势，落座/起身/收竿不再瞬移。
      const blend=a.prevPose?Math.min(1,(sec-a.since)/.44):1
      // 拟真雨伞：复用 actor() 自带单把雨伞，不再叠加第二把蓝伞！仅约 60% 居民当日带伞（网购雨伞必带）。
      const dayNum=Math.floor(w.t/1440)
      const carriesUmbrella=p.hasUmbrella||((p.id*17+dayNum*31)%10)<6
      const actorWeather=(w.weather===2||w.weather===3)&&!carriesUmbrella?0:w.weather
      actor(pen,outfit(p,w.t,w.weather),a.x,y,yaw,pose,time,actorWeather,0,a.prevPose??pose,a.prevT??time,blend,a.phase)
      // 交通工具多样性：轮椅（网购自备/伤病老人）与通勤自行车
      if(p.mobility==='wheelchair'){
       const cw=Math.cos(yaw),sw=Math.sin(yaw)
       pen.box(a.x,y,4.8,10,9,5.5,'#4f5b66',yaw)
       for(const side of [-5.2,5.2])pen.rod(a.x-sw*side,y+cw*side-0.6,4.2,a.x-sw*side,y+cw*side+0.6,4.2,4.2,'#262b30')
      }else if(p.mobility==='bike'){
       const cw=Math.cos(yaw),sw=Math.sin(yaw)
       pen.rod(a.x-cw*7,y-sw*7,3.8,a.x+cw*7,y+sw*7,6.2,0.75,'#3c7ea6')
       for(const end of [-7.5,7.5])pen.ball(a.x+cw*end,y+sw*end,3.6,3.4,1.2,3.4,'#22262b')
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
   if([2,3,4].includes(w.weather))for(let i=0;i<165;i++)r(i*413%W,(clock*(w.weather===4?.04:.25)+i*87)%H,2,w.weather===4?3:10,'#ffffffbc')
  }else{
  c.save();c.translate(ox,oy);c.scale(scale,scale);c.drawImage(bg,-3200,-2200,7800,5600)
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
  if(night||w.weather)r(-3200,-2200,7800,5600,night?'#17205799':w.weather===5?'#a9b9b858':w.weather===6?'#ff8a2426':'#344c752e')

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
   let car=w.cars[i],pt=smooth('auto'+i,car,movePeriod)
   const yaw=pt.yaw??(car.vertical?Math.PI/2:0)
   vehicle(car,{x:pt.x-Math.sin(yaw)*7.5,y:pt.y+Math.cos(yaw)*7.5},t,false)
  }

  vehicle(v,smooth('ambulance',v,movePeriod),w.speed&&v.state!=='待命'?t:0,true)
  patrol({...w.car,...smooth('car',w.car,movePeriod)},w.speed?t:0)
  for(let [id,a] of [...pos].sort((a,b)=>a[1].y-b[1].y)){
   let p=w.people[id]
   let [sx,sy]=project(a)
   if(sx<-25||sx>W+25||sy<-20||sy>H+45)continue
   let bob=a.moving&&w.speed?Math.round(Math.sin(a.phase)*(p.plan?.run?2:1.4)):0
   sprite(c,p,a.x,a.y,1,bob)
   if(p.emergency){pill(a.x,a.y-40,34,14,'#b03d31');text('120',a.x,a.y-29,10,cream)}
   if(p.plan?.run){r(a.x-7,a.y-22,14,2,'#fffcdd');r(a.x-10,a.y-23,4,2,'#fffcdd')}

   if(w.ai.dialogue?.includes(p.id)){
    oval(a.x,a.y+4,10,2,'#fff4a5')
    if(!(p.until>w.t)){pill(a.x,a.y+6,50,16,'#215342');text(p.name,a.x,a.y+18,10,cream)}
   }
   if(!w.ai.dialogue?.includes(p.id)&&(hover?.[0]==='person'&&hover[1]===p.id)){pill(a.x,a.y+2,46,16,cream);text(p.name,a.x,a.y+14,10)}
  }
  if([2,3,4].includes(w.weather))for(let i=0;i<170;i++){
   let y=cy+(-H/2+((w.speed?t:0)*(w.weather===4?.04:.25)+i*87)%H)/scale/tilt(),x=cx+((i*413)%W-W/2)/scale
   r(x,y,2,w.weather===4?3:10,'#ffffffca')
  }
  c.restore()
  }
  if(w.weather===5){
   fog??=fogTexture()
   for(let i=0;i<2;i++){
    let size=i?790:530,offset=(w.speed?t/1000:w.t)*(i?11:22)
    c.globalAlpha=i?.52:.64
    for(let x=(ox+offset)%size-size;x<W;x+=size)for(let y=(oy+offset*.3)%size-size;y<H;y+=size)c.drawImage(fog,x,y,size+1,size+1)
   }
   c.globalAlpha=1
  }
  let used=[]
  function card(a,offset,title,msg,color){
   let [x,y]=project(a)
   if(x<0||x>W||y<0||y>H)return
   if(!msg&&y+offset<20)return
   let lines=msg?.match(/.{1,18}/gu)||[]
   c.font='bold 12px system-ui'
   let width=Math.max(...[title,...lines].map(s=>c.measureText(s).width))+22,h=23+lines.length*18
   let mid=Math.max(width/2+5,Math.min(W-width/2-5,x))
   let top=y+offset-(offset<0?h:0)
   if(top<5)top=y+18
   for(let n=0;n<4;n++){
    if(top<4||top+h>H-4)return
    let hit=used.find(b=>Math.abs(b.mid-mid)<(b.width+width)/2+5&&top<b.top+b.h+4&&top+h+4>b.top)
    if(!hit){
     used.push({mid,top,width,h})
     if(msg){
      c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(x,y+offset*.8);c.lineTo(mid,top<y?top+h:top);c.stroke()
     }
     pill(mid,top+2,width,h,'#182f3438');pill(mid,top,width,h,msg?'#fffdf5':color)
     text(title,mid,top+16,12,msg?color:'#fffdf5')
     lines.forEach((s,i)=>text(s,mid,top+34+18*i,12))
     return
    }
    if(!msg)return
    top=top<y?hit.top-h-5:hit.top+hit.h+5
   }
  }
  if(tracked&&povBlend<=.4){
   let a=anchor(tracked),[x,y]=project(a);y-=(a.z||0)*.694*scale
   c.beginPath();c.ellipse(x,y,tracked.inside!=null&&!depth?55*scale:12*scale,tracked.inside!=null&&!depth?32*scale:5*scale,0,0,7)
   c.strokeStyle='#125342';c.lineWidth=6;c.stroke();c.strokeStyle='#ffeb80';c.lineWidth=3;c.stroke()
   card(a,12,tracked.name+' · '+(B[tracked.inside]?.name||tracked.action),'','#15594b')
  }
  for(let p of [...w.people].sort((a,b)=>Number(b.id===follow||b.listener===follow)-Number(a.id===follow||a.listener===follow))){
   let a=anchor(p),loc=B[p.inside],offset=-(loc&&!indoor.has(p.id)?48:28)*scale
   if(p.reaction&&w.t-p.reaction.t<Math.max(12,w.speed*7))
    card(a,offset,p.name+' · '+p.reaction.kind,p.reaction.text,'#77438d')
   let q=w.people[p.listener]
   if(p.until>w.t&&q&&!q.dead&&!p.dead&&q.inside===p.inside)
    card(a,offset,(loc?loc.name+' · ':'')+p.name+' → '+q.name,p.bubble,'#176052')
  }
  for(let e of w.events){
   if(!['交易','钓鱼','招标','建设','招工'].includes(e.kind)||w.t-e.t>Math.max(5,(['招标','建设','招工'].includes(e.kind)?10:5)*w.speed))continue
   let a=B[e.place]||w.people[e.a]
   if(a)card(a,-35*scale,(e.kind==='钓鱼'?'鱼获 · ':e.kind==='交易'?'¥  ':e.kind+' · ')+(a.name||'动态'),e.msg,e.kind==='招标'?'#a86416':e.kind==='建设'?'#2d6a87':e.kind==='招工'?'#2f7a53':'#9a5413')
  }
  if(selectedVehicle&&performance.now()<selectedVehicle.until){
   const sv=vehicles.get(selectedVehicle.key)||selectedVehicle
   card(sv,-28*scale,selectedVehicle.label,'','#245c7d')
  }
  for(let b of B){
   if(povBlend>.55)continue
   if(!(labels&&(b.id<12||b.id>=42)||hover?.[0]==='room'&&hover[1]===b.id))continue
   card(b,-(depth?76:61)*scale,b.id===10&&plot?'墓园 · '+(plot+1)+'区':b.name,'','#253e3bd9')
  }
  if(labels&&povBlend<=.55){
   card({x:east(110),y:south(244)},-(depth?52:40)*scale,'桂花小区 · 居民楼','','#366457e6')
   card({x:east(327),y:south(735)},-(depth?52:40)*scale,'南岸里 · 老街区','','#704a32e6')
   card({x:east(1050),y:south(120)},-(depth?46:35)*scale,'垃圾站','','#3d664ae6')
   card({x:B[0].x+62,y:B[0].y+10},-(depth?40:30)*scale,'快递驿站'+(w.parcels?.filter(x=>x.status==='待取件').length?' · '+w.parcels.filter(x=>x.status==='待取件').length+'件待取':''),'','#d4742ce6')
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
    card(ds,-(depth?34:24)*scale,ds.name+' · 未开垦','','#a87b23e6')
   }
  }
  // 轻量可点击小地图（上移至底部缩放条上方，彻底避免被按钮遮挡）
  if(povBlend<=.35&&W>420&&H>360){
   const mx=18,my=H-176,mw=150,mh=104
   const toM=(wx,wy)=>[mx+((wx+3200)/7800)*mw,my+((wy+2200)/5600)*mh]
   c.save()
   c.fillStyle='rgba(24,42,38,0.82)';c.strokeStyle='rgba(245,235,205,0.55)';c.lineWidth=1.5
   c.beginPath();c.roundRect(mx,my,mw,mh,8);c.fill();c.stroke()
   // 河道
   const [rx]=toM(740,0)
   c.strokeStyle='#4ca8cc';c.lineWidth=3;c.beginPath();c.moveTo(rx,my+3);c.lineTo(rx,my+mh-3);c.stroke()
   // 道路网
   c.strokeStyle='rgba(215,210,192,0.75)';c.lineWidth=1
   for(const rd of roads){
    c.beginPath()
    rd.forEach((n,i)=>{const [px,py]=toM(n.x,n.y);if(i)c.lineTo(px,py);else c.moveTo(px,py)})
    c.stroke()
   }
   // 机场/高铁站/未开垦区
   for(const ds of w.districts||[])if(!ds.developed){
    const [px,py]=toM(ds.x,ds.y);c.fillStyle='#e5b244';c.fillRect(px-3,py-2,6,4)
   }
   for(const rt of w.routes||[])for(const st of rt.stops||[]){
    const [px,py]=toM(st.x,st.y)
    c.fillStyle=rt.kind==='air'?'#6ec6ff':rt.kind==='hsr'?'#ffd166':'#52d1a0'
    c.beginPath();c.arc(px,py,rt.kind==='air'?3:2,0,Math.PI*2);c.fill()
   }
   // 当前镜头框
   const [vx,vy]=toM(cx,cy)
   const vw=Math.max(8,Math.min(mw-4,(W/Math.max(0.2,scale)/7800)*mw))
   const vh=Math.max(6,Math.min(mh-4,(H/Math.max(0.2,scale)/5600)*mh))
   c.strokeStyle='#fff4a3';c.lineWidth=1.5;c.strokeRect(vx-vw/2,vy-vh/2,vw,vh)
   c.fillStyle='#f6f2df';c.font='bold 9px system-ui';c.textAlign='left'
   c.fillText('小地图 · 点击跳转',mx+6,my+11)
   c.restore()
  }

 }
 requestAnimationFrame(frame)
  return {rotate(){if(depth)angle=(angle+Math.PI/4)%(2*Math.PI)},mode(){depth=!!gpu&&!depth;return depth},home(){stopCinema();stopPOV(false);home()},zoom,locate(id){stopCinema();stopPOV(false);locate(id)},focus(id,sector=0){stopCinema();stopPOV(false);focus(id,sector)},toggle(){labels=!labels},stop(){stopCinema();stopPOV(true);follow=null},cinema:setCinema,cinemaState(){return {active:cinemaOn,target:follow,reason:cinemaReason,angle}},enterPOV,exitPOV(){stopPOV(true)},povState(){return {active:povOn,target:follow}},
   screenOf(id){const a=pos.get(id)||indoor.get(id);if(!a)return null;const [x,y]=project(a);return {x,y,scale,pose:a.pose||null}}}
}
