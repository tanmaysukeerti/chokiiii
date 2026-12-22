// Original pixel-art renderer. Game coordinates stay in 48px tiles, art uses a 3px pixel grid.
var drawScene;
(() => {
  const S=3, T=CELL_SIZE/S;
  const images={};
  const sources={mihi:'characters/mihi.png',zach:'characters/zach.png',meghana:'characters/meghana.png',child1:'characters/child_1.png',child2:'characters/child_2.png',child3:'characters/child_3.png',cake:'props/cake.png',gift:'props/gift.png',balloons:'props/balloons.png',chocolate:'props/chocolate.png',window:'tiles/window.png',bed:'furniture/bed.png',cabinet:'furniture/cabinet.png',chair:'furniture/chair.png',counter:'furniture/counter.png',table:'furniture/table.png',sofa:'furniture/sofa.png',floor:'tiles/floor_wood.png'};
  for(const [key,src] of Object.entries(sources)){const im=new Image();im.onload=()=>{background=undefined;};im.src='assets/'+src;images[key]=im;}
  const P={outline:'#49343a',wood:'#bd8d61',woodLight:'#d9af7c',woodDark:'#9e704f',wall:'#e4cfaa',trim:'#7d5650',rug:'#934f65',gold:'#e3b875',shadow:'#4d323c',teal:'#719b87',cream:'#fff0d4'};
  const rect=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const palette=['#e5ad6c','#d98992','#82b3a7','#8fa2d1','#b99bc6'];
  const rnd=(x,y,k=0)=>((x*73+y*131+k*43)>>>0)%97/97;
  const at=(x,y)=>getTileAt(x,y);
  let background;
  function asset(c,key,x,y,w,h){const im=images[key];if(im?.complete&&im.naturalWidth){c.drawImage(im,x,y,w,h);return true;}return false;}
  function shadow(c,x,y,w=12){rect(c,x-w/2+1,y-1,w-2,3,'#61454a60');rect(c,x-w/2,y,w,1,'#61454a60');}
  function trim(c,x,y,w,h,base,light,shade){rect(c,x,y,w,h,P.outline);rect(c,x+1,y+1,w-2,h-2,base);rect(c,x+1,y+1,w-2,1,light);rect(c,x+1,y+h-2,w-2,1,shade);}
  function window(c,x,y){if(asset(c,'window',x-1,y-3,22,17))return;trim(c,x,y,20,10,'#91b9c1','#f4e1be','#748b95');rect(c,x+9,y+1,2,8,'#e8d5b3');rect(c,x+1,y+5,18,1,'#e8d5b3');rect(c,x+3,y+2,4,1,'#d9ece1');rect(c,x-1,y+10,22,2,P.trim);}
  function bunting(c,x,y){for(let j=0;j<8;j++){const yy=y+(j<4?j:7-j);rect(c,x+j*6,yy,6,1,P.trim);rect(c,x+j*6+1,yy+1,5,3,palette[j%5]);rect(c,x+j*6+2,yy+4,3,2,palette[j%5]);rect(c,x+j*6+3,yy+6,1,1,palette[j%5]);}}
  function balloons(c,x,y){if(asset(c,'balloons',x-1,y-6,17,17))return;for(let j=0;j<3;j++){const px=x+j*5,py=y-(j===1?3:0);rect(c,px+2,py+6,1,6,'#90735d');rect(c,px+1,py,4,1,palette[j]);rect(c,px,py+1,6,5,palette[j]);rect(c,px+1,py+6,4,1,palette[j]);rect(c,px+1,py+2,1,2,'#f8e3bf');}}
  function gift(c,x,y,col){if(asset(c,'gift',x,y-3,11,11))return;trim(c,x,y,10,8,col,'#f7d5ae','#844b5a');rect(c,x+4,y+1,2,6,P.gold);rect(c,x+1,y+3,8,1,P.gold);rect(c,x+2,y-1,3,2,P.gold);rect(c,x+6,y-1,2,2,P.gold);}
  function candy(c,x,y){if(asset(c,'chocolate',x,y-3,9,9))return;rect(c,x,y,9,2,'#f6d59a');rect(c,x+2,y-1,5,4,'#6b423c');rect(c,x+3,y,3,2,'#ae7852');}
  function floor(c,x,y,kitchen){const px=x*T,py=y*T;if(kitchen){let light=(x+y)%2===0;rect(c,px,py,T,T,light?'#d7d5bc':'#c3bfa8');rect(c,px,py,T,1,'#a9a68f');rect(c,px,py,1,T,'#b2ac95');rect(c,px+1,py+1,T-2,1,'#e9dfc4');return;}
    rect(c,px,py,T,T,P.wood);
    for(let j=0;j<4;j++){const yy=py+j*4;const v=rnd(x,y,j);rect(c,px,yy,T,4,v<.33?'#c99767':v<.66?'#b98a5f':'#c18f62');rect(c,px,yy,T,1,'#a77753');const offset=((y*4+j)%3)*5;if(offset>0)rect(c,px+offset,yy,1,4,'#a77753');if(v>.45)rect(c,px+3+Math.floor(v*6),yy+2,4,1,'#d4a575');}
  }
  function wall(c,x,y){const px=x*T,py=y*T;rect(c,px,py,T,T,'#5d4243');rect(c,px+1,py+1,T-2,3,'#f1ddb7');rect(c,px+1,py+4,T-2,7,P.wall);rect(c,px+1,py+11,T-2,1,'#c9a77f');rect(c,px+1,py+12,T-2,3,P.trim);rect(c,px+1,py+15,T-2,1,'#4e3839');
    if(at(x-1,y)!==1)rect(c,px,py,1,T,'#79534d');if(at(x+1,y)!==1)rect(c,px+T-1,py,1,T,'#79534d');
    if(at(x,y+1)!==1)rect(c,px,py+T,T,2,'#5f3a3b35');
  }
  function rug(c,x,y,w,h,col){rect(c,x-1,y+1,w+2,h,P.outline);rect(c,x,y,w,h,col);rect(c,x+2,y+2,w-4,1,P.gold);rect(c,x+2,y+h-3,w-4,1,P.gold);rect(c,x+2,y+2,1,h-4,P.gold);rect(c,x+w-3,y+2,1,h-4,P.gold);for(let i=7;i<w-6;i+=8){rect(c,x+i,y+4,2,2,'#c17c85');rect(c,x+i,y+h-6,2,2,'#c17c85');}const cx=x+w/2,cy=y+h/2;for(let j=-7;j<=7;j++){const width=8-Math.abs(j);rect(c,cx-width,cy+j,width*2,1,Math.abs(j)%2?'#ac697a':'#b77781');}}
  function furniture(c,f){const x=f.x*T+1,y=f.y*T+1,w=f.w*T-2,h=f.h*T-2;rect(c,x+2,y+2,w,h,'#52383c50');
    if(f.type==='bed'){if(asset(c,'bed',x-1,y+3,w+2,h-5))return;trim(c,x,y,w,h,'#936548','#d1a16c','#5d3d38');trim(c,x+2,y+3,w-4,h-6,'#eee0bb','#fff2d4','#c5ac8b');rect(c,x+4,y+5,w-8,10,'#fff3d6');rect(c,x+4,y+14,w-8,1,'#d1bea3');rect(c,x+2,y+17,w-4,h-20,P.teal);rect(c,x+2,y+17,w-4,3,'#a9bc9e');rect(c,x+3,y+h-6,w-6,2,'#567c71');rect(c,x+6,y+23,2,h-31,'#91ac93');return;}
    if(f.type==='cabinet'){if(asset(c,'cabinet',x,y-5,w/2,h+5)){asset(c,'cabinet',x+w/2,y-5,w/2,h+5);return;}trim(c,x,y,w,h,'#ae7850','#d5ae77','#674638');for(let i=0;i<2;i++){trim(c,x+2+i*(w-4)/2,y+4,(w-4)/2,8,'#bd8a56','#dfb27b','#87563a');rect(c,x+5+i*(w-4)/2,y+7,3,1,P.gold);}return;}
    if(f.type==='counter'){if(asset(c,'counter',x,y-3,w/4,h+3)){for(let i=1;i<4;i++)asset(c,'counter',x+i*w/4,y-3,w/4,h+3);return;}trim(c,x,y,w,h,'#b78057','#e8cd9e','#735045');rect(c,x+1,y+1,w-2,7,'#f0dfbc');rect(c,x+1,y+1,w-2,1,'#fff3d7');rect(c,x+1,y+8,w-2,1,'#8f6a4a');for(let i=4;i<w-8;i+=14){rect(c,x+i,y+10,10,3,'#9d6847');rect(c,x+i+3,y+11,4,1,'#e7ba7d');}trim(c,x+w-25,y+2,15,6,'#98abb0','#d9e0d4','#687e82');rect(c,x+w-19,y,2,3,'#667f83');return;}
    trim(c,x,y,w,h,'#ab734b','#e0b584','#6a4637');rect(c,x+1,y+1,w-2,h-5,'#d0a06a');rect(c,x+2,y+2,w-4,1,'#e8c28c');rect(c,x+2,y+h-5,w-4,2,'#9c603f');
    if(f.type==='cake'){rect(c,x+2,y+2,w-4,h-6,'#e5ceaa');const m=x+w/2;rect(c,m-8,y+2,16,8,'#9a615e');rect(c,m-8,y+2,16,3,'#e29d9f');rect(c,m-5,y,10,4,'#f5c0b9');for(let i=-3;i<=3;i+=3){rect(c,m+i,y-2,1,3,'#80a4a1');rect(c,m+i,y-3,1,1,'#f6d082');}gift(c,x+4,y+4,'#b9768a');gift(c,x+w-14,y+4,'#719c8e');asset(c,'cake',m-10,y-7,20,20);}
    else for(let i=5;i<w-5;i+=15){rect(c,x+i,y+3,6,6,'#eee1bd');rect(c,x+i+1,y+4,4,4,'#f8e9cb');candy(c,x+i-1,y+5);}
  }
  function build(c){const W=MAP_DATA[0].length*T,H=MAP_DATA.length*T;rect(c,0,0,W,H,'#49383b');
    for(let y=0;y<MAP_DATA.length;y++)for(let x=0;x<MAP_DATA[y].length;x++)if(at(x,y)!==1)floor(c,x,y,y<5&&x>10);
    rug(c,6*T+5,8*T+3,8*T-10,4*T-7,P.rug);
    rug(c,4*T+4,2*T,3*T-8,2*T-6,'#6e9380');
    for(let y=0;y<MAP_DATA.length;y++)for(let x=0;x<MAP_DATA[y].length;x++)if(at(x,y)===1)wall(c,x,y);
    window(c,4*T+3,4);window(c,14*T+3,4);bunting(c,7*T-3,5*T+3);bunting(c,1*T+2,5*T+3);
    for(const f of FURNITURE)furniture(c,f);
    balloons(c,1*T+1,5*T+8);balloons(c,18*T-5,5*T+8);balloons(c,1*T+1,12*T-4);balloons(c,18*T-5,12*T-4);
    // confetti clusters, fixed seed; leave walkable space uncluttered
    for(let i=0;i<29;i++){let x=16+Math.floor(rnd(i,19)*285),y=105+Math.floor(rnd(i,33)*93);if(at(Math.floor(x/T),Math.floor(y/T))===0){rect(c,x,y,1+(i%2),1,palette[i%5]);}}
    const ex=9*T,ey=13*T;rect(c,ex,ey,2*T,T,'#596f56');rect(c,ex+1,ey+1,2*T-2,2,'#a9c18e');rect(c,ex+2,ey+4,2*T-4,10,'#354d44');rect(c,ex+4,ey+5,2*T-8,1,'#78946d');
    c.fillStyle='#f8e8be';c.textAlign='center';c.font='bold 6px monospace';c.fillText('EXIT',ex+T,ey+10);
  }
  drawMap=function(ctx){if(!background){background=document.createElement('canvas');background.width=MAP_DATA[0].length*T;background.height=MAP_DATA.length*T;const c=background.getContext('2d');c.imageSmoothingEnabled=false;build(c);}ctx.imageSmoothingEnabled=false;ctx.drawImage(background,0,0,background.width*S,background.height*S);};
  function bob(e){return e.moving?Math.round(Math.sin(e.walkCycle||0)*1.5):0;}
  function sprite(c,key,e,player=false){const w=48,h=64,im=images[key],x=Math.round(e.x), y=Math.round(e.y),lift=bob(e)*2;
    c.fillStyle='#4b323b60';c.beginPath();c.ellipse(x,y+5,13,5,0,0,Math.PI*2);c.fill();
    if(im?.complete&&im.naturalWidth){c.save();c.translate(x,y+8-lift);if((player&&e.facing==='left')||(!player&&Math.cos(e.faceAngle)<-.25))c.scale(-1,1);const swing=e.moving?Math.round(Math.sin(e.walkCycle||0)*2):0;c.drawImage(im,0,0,24,26,-w/2,-h,w,52);c.drawImage(im,0,26,12,6,-w/2,-12+swing,24,12);c.drawImage(im,12,26,12,6,0,-12-swing,24,12);c.restore();}
    else {rect(c,x-12,y-28,24,35,key==='mihi'?'#333437':'#c0a887');}
  }
  function kid(c,e){const im=images['child'+(1+(e.id-1)%3)];if(im?.complete&&im.naturalWidth){const x=Math.round(e.x),y=Math.round(e.y);c.fillStyle='#50373d60';c.beginPath();c.ellipse(x,y+4,12,4,0,0,Math.PI*2);c.fill();c.save();c.translate(x,y+6-bob(e)*2);if(e.dirX<0)c.scale(-1,1);c.drawImage(im,-16,-40,32,40);if(e.hasChocolate)asset(c,'chocolate',6,-18,12,12);c.restore();if(e.cryTimer>0){rect(c,x-5,y-24,2,4,'#a8e0e9');rect(c,x+6,y-24,2,4,'#a8e0e9');}return;}const x=Math.round(e.x/2),y=Math.round((e.y+7)/2)-bob(e);const tone=['#e4b38e','#bb835e','#d7a171'][e.id%3],dark=['#6e4838','#392c30','#59483f'][e.id%3],shirt=palette[e.id%5];
    c.save();c.scale(2,2);rect(c,x-5,y-1,10,2,'#533a4260');rect(c,x-4,y-6,3,5,'#4c4e5e');rect(c,x+1,y-6,3,5,'#4c4e5e');rect(c,x-4,y-2,3,2,P.outline);rect(c,x+1,y-2,3,2,P.outline);
    rect(c,x-6,y-12,12,7,P.outline);rect(c,x-5,y-12,10,6,shirt);rect(c,x-6,y-10,2,4,tone);rect(c,x+4,y-10,2,4,tone);
    rect(c,x-5,y-20,10,9,dark);rect(c,x-4,y-17,8,6,tone);rect(c,x-4,y-20,8,2,dark);if(e.id%3===1){rect(c,x-6,y-17,2,7,dark);rect(c,x+4,y-17,2,7,dark);}else if(e.id%3===2){rect(c,x-5,y-21,10,3,shirt);rect(c,x-5,y-19,12,1,'#59606a');}
    rect(c,x-2,y-15,1,1,P.outline);rect(c,x+2,y-15,1,1,P.outline);rect(c,x-1,y-13,2,1,'#9c6559');
    if(e.cryTimer>0){rect(c,x-2,y-14,1,3,'#a8e0e9');rect(c,x+2,y-14,1,3,'#a8e0e9');}
    if(e.hasChocolate){rect(c,x+4,y-9,4,3,'#714741');rect(c,x+5,y-9,1,2,'#caa06e');}c.restore();
  }
  function label(c,x,y,text,fill='#30252d'){c.font='bold 11px monospace';c.textAlign='center';const w=Math.ceil(c.measureText(text).width)+10;rect(c,x-w/2,y-12,w,16,fill);c.fillStyle='#fff0d4';c.fillText(text,x,y);}
  drawScene=function(c,children,guards,player,state){
    const list=[...children.map(e=>({e,type:'child'})),...guards.map(e=>({e,type:'guard'})),{e:player,type:'player'}].sort((a,b)=>a.e.y-b.e.y);
    // Clear destination: the same exit tile changes colour when the objective is complete.
    const unlocked=state.stolenCount>=GAME_CONFIG.targetChocolate;
    c.save();c.globalAlpha=.88;c.fillStyle=unlocked?'#78ae83':'#78544d';c.fillRect(9*CELL_SIZE+4,13*CELL_SIZE+3,2*CELL_SIZE-8,4);c.restore();
    const nearExit=player.y>11.8*CELL_SIZE&&Math.abs(player.x-10*CELL_SIZE)<1.7*CELL_SIZE;
    if(nearExit&&state.status==='playing')label(c,10*CELL_SIZE,13*CELL_SIZE-8,unlocked?'ESCAPE':'Need '+(GAME_CONFIG.targetChocolate-state.stolenCount)+' more',unlocked?'#426f59':'#644642');
    // Small player marker lives on the floor, not over the character.
    c.strokeStyle=state.threat==='chase'?'#ff9b95':state.threat==='warning'?'#f7d28b':'#fff0cb';c.lineWidth=state.threat==='clear'?1.5:2.5;c.beginPath();c.ellipse(player.x,player.y+5,18,8,0,0,Math.PI*2);c.stroke();
    for(const {e,type} of list){if(type==='child')kid(c,e);else if(type==='guard')sprite(c,e.role==='chaser'?'zach':'meghana',e);else sprite(c,'mihi',e,true);}
    let target=null,best=GAME_CONFIG.stealRadius;
    for(const child of children){const d=Math.hypot(player.x-child.x,player.y-child.y);if(child.hasChocolate&&child.confuseTimer===0&&d<=best&&hasLineOfSight(player.x,player.y,child.x,child.y)){target=child;best=d;}
      if(child.stealFx>0){c.globalAlpha=Math.min(1,child.stealFx*3);label(c,child.x,child.y-39-(1-child.stealFx/.65)*15,'+1','#725044');c.globalAlpha=1;}
      else if(child.confuseTimer>0)label(c,child.x,child.y-42,'?','#765a43');
      else if(child.cryTimer>0)label(c,child.x,child.y-42,'!','#aa4c63');
    }
    for(const g of guards){if(g.detection>0){const w=30;rect(c,g.x-w/2,g.y-65,w,5,'#36282d');rect(c,g.x-w/2+1,g.y-64,(w-2)*g.detection,3,g.confirmedDetection?'#e56368':'#e8c36d');if(g.confirmedDetection)label(c,g.x,g.y-70,'!','#a84756');}}
    if(target&&state.status==='playing'){c.strokeStyle='#f5d391';c.lineWidth=2;c.beginPath();c.ellipse(target.x,target.y+4,15,7,0,0,Math.PI*2);c.stroke();label(c,target.x,target.y-48,'E  Steal');}
    for(const a of state.alerts){if(a.source==='footsteps'){c.save();c.strokeStyle='rgba(255,224,174,.35)';c.beginPath();c.arc(a.x,a.y,10+(1-a.ttl/1.1)*36,0,Math.PI*2);c.stroke();c.restore();}if(a.source==='distraction'){c.save();c.strokeStyle='rgba(255,211,125,.7)';c.lineWidth=2;c.beginPath();c.arc(a.x,a.y,15+(1-a.ttl/GAME_CONFIG.distractionTtlSec)*55,0,Math.PI*2);c.stroke();c.restore();}}
  };
})();
