const fs=require('fs'),zlib=require('zlib');
function png(w,h,p){const crc=b=>{let v=0xffffffff;for(const x of b){v^=x;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)}return (v^0xffffffff)>>>0};const chunk=(s,b)=>{let x=Buffer.concat([Buffer.from(s),b]),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(b.length);tail.writeUInt32BE(crc(x));return Buffer.concat([head,x,tail])};let hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=6;let raw=Buffer.alloc(h*(w*4+1));for(let y=0;y<h;y++)p.copy(raw,y*(w*4+1)+1,y*w*4,(y+1)*w*4);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hd),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
function character(name){
 const w=24,h=32,p=Buffer.alloc(w*h*4);
 function px(x,y,c){if(x<0||y<0||x>=w||y>=h)return;let v=parseInt(c.slice(1),16),i=(y*w+x)*4;p[i]=v>>16;p[i+1]=(v>>8)&255;p[i+2]=v&255;p[i+3]=255}
 function rect(x,y,ww,hh,c){for(let yy=y;yy<y+hh;yy++)for(let xx=x;xx<x+ww;xx++)px(xx,yy,c)}
 function ellipse(cx,cy,rx,ry,c){for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++)if(((x-cx)/rx)**2+((y-cy)/ry)**2<=1)px(x,y,c)}
 const isM=name==='mihi',isG=name==='meghana';let skin=isM?'#b57858':isG?'#ad7454':'#e5b18e',lit=isM?'#d39770':isG?'#ca9269':'#f3c5a0', shade=isM?'#946047':isG?'#855641':'#c48b70', hair=isM?'#2b2729':isG?'#32282b':'#775139',hairlit=isM?'#55464b':isG?'#524049':'#a37249',shirt=isM?'#333437':isG?'#e6d5bb':'#efe6d5',shirtShade=isM?'#202126':isG?'#bca791':'#c5bdae',pants=isM?'#313647':isG?'#556270':'#4d6171';
 // shoes, legs and oversized shirt
 rect(7,26,4,4,pants);rect(13,26,4,4,pants);rect(6,29,5,2,'#25232b');rect(13,29,5,2,'#25232b');rect(6,29,4,1,'#6a6165');rect(13,29,4,1,'#6a6165');
 rect(5,18,14,9,'#29232a');rect(6,18,12,8,shirt);rect(6,24,12,2,shirtShade);rect(4,19,3,5,shirtShade);rect(17,19,3,5,shirtShade);rect(4,23,2,4,skin);rect(18,23,2,4,skin);rect(10,17,4,3,shade);
 if(isM){rect(14,20,3,1,'#b8bbc1');rect(14,22,2,1,'#b8bbc1')}if(isG){rect(14,20,2,3,'#e6aa46');px(16,21,'#e6aa46')}
 // silhouette and face
 if(isG){ellipse(12,10,10,10,hair);ellipse(4,13,3,6,hair);ellipse(20,13,3,6,hair)}
 ellipse(12,10,8,8,hair);ellipse(12,11,7,6,skin);rect(6,9,12,5,lit);ellipse(12,13,6,5,skin);rect(4,10,2,4,shade);rect(18,10,2,4,shade);rect(7,10,10,4,lit);
 if(isM){for(const [x,y,r] of [[5,5,3],[8,3,3],[12,3,3],[16,3,3],[19,5,3],[4,8,2],[20,8,2],[9,6,3],[14,6,3]]){ellipse(x,y,r,r,hair);px(x-1,y-1,hairlit);px(x,y-2,hairlit)}}
 else if(isG){rect(6,4,12,3,hair);ellipse(5,7,3,5,hair);ellipse(19,7,3,5,hair);rect(5,12,2,7,hair);rect(17,12,2,7,hair);for(const [x,y] of [[4,6],[5,8],[3,13],[5,15],[19,6],[20,10],[18,14],[20,16],[10,3],[15,4]])rect(x,y,1,2,hairlit)}
 else {rect(5,5,14,3,hair);rect(5,6,3,4,hair);rect(17,6,2,3,hair);rect(6,3,11,3,hair);rect(8,3,7,1,hairlit);rect(6,4,4,1,hairlit);rect(6,14,2,2,hair);rect(16,14,2,2,hair);rect(8,16,8,2,hair);rect(9,17,6,1,hairlit)}
 // glasses and expression
 let rim=isM?'#b6ac9e':isG?'#392f32':'#5a4a45';
 rect(6,9,5,1,rim);rect(13,9,5,1,rim);rect(6,12,5,1,rim);rect(13,12,5,1,rim);rect(5,10,1,2,rim);rect(11,10,2,1,rim);rect(18,10,1,2,rim);rect(10,10,1,2,rim);rect(13,10,1,2,rim);px(8,11,'#2b242a');px(15,11,'#2b242a');px(12,13,shade);
 if(isM){rect(9,15,6,1,'#594038');px(10,14,'#67473c');px(14,14,'#67473c');rect(10,16,4,1,shade)}else if(isG){rect(10,15,4,1,'#754732');px(9,14,shade);px(14,14,shade)}else{rect(9,13,6,1,'#8b5e47');rect(9,14,6,2,'#fff0dc');rect(10,16,4,1,hairlit)}
 fs.writeFileSync('assets/characters/'+name+'.png',png(w,h,p));
}
for(const n of ['mihi','meghana','zach'])character(n);
