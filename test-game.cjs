const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map(), callbacks={};
const ctx=new Proxy({measureText:s=>({width:s.length*7})},{get(o,k){return k in o?o[k]:()=>{}},set(o,k,v){o[k]=v;return true}});
function node(id){if(!nodes.has(id))nodes.set(id,{style:{},textContent:'',classList:{toggle(){}},setAttribute(){},addEventListener(k,fn){this[k]=fn},getContext(){return ctx}});return nodes.get(id)}
let raf,now=0;
const audioClips=[];const sandbox={console,performance:{now:()=>now},document:{readyState:'loading',getElementById:node,querySelectorAll:()=>[],addEventListener(k,fn){callbacks[k]=fn},createElement:()=>node('offscreen')},window:{Audio:class{constructor(src){this.src=src;this.readyState=4;this.paused=true;this.currentTime=0;audioClips.push(this)}play(){this.paused=false;this.plays=(this.plays||0)+1;return Promise.resolve()}pause(){this.paused=true}},addEventListener(k,fn){callbacks[k]=fn}},Image:class{constructor(){this.complete=true;this.naturalWidth=32}},HTMLElement:class{},requestAnimationFrame(fn){raf=fn},assert};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('mihi.js','utf8')+'\n'+fs.readFileSync('art.js','utf8'),sandbox);
vm.runInContext(`
let testState=createInitialState(), p=createPlayer(9.5*48,12.5*48), kids=createChildren(12), guards=createGuards();
assert.equal(kids.length,12);
for(const e of [...kids,...guards,p])assert(canMoveTo(e.x,e.y,e.halfW||10,e.halfH||10),'spawn collision');
assert(!hasLineOfSight(9.5*48,4.5*48,11.5*48,4.5*48),'wall blocks vision');
assert(hasLineOfSight(7.5*48,7.5*48,6.5*48,7.5*48),'clear path visible');
let g=guards[0];g.x=12.5*48;g.y=9.5*48;g.faceAngle=Math.PI;assert(guardCanSee(g,{x:10.5*48,y:9.5*48},4));assert(!guardCanSee(g,{x:14.5*48,y:9.5*48},4));
assert(guardCanSee(g,{x:10.5*48,y:9.5*48},0));assert(!guardVisionActive(guards[1],0));assert(guardVisionActive(guards[1],1));
let runner=guards[1];for(let i=0;i<600;i++)moveToward(runner,15.5*48,4.5*48,115,1/60);assert(Math.hypot(runner.x-15.5*48,runner.y-4.5*48)<5,'guard must reach different room');
p.x=kids[0].x;p.y=kids[0].y;updateChildren(kids,p,new Set(['e']),1/60,testState);assert.equal(testState.stolenCount,1);updateChildren(kids,p,new Set(['e']),1/60,testState);assert.equal(testState.stolenCount,1);
updateChildren(kids,p,new Set(),1,testState);assert(testState.alerts.some(a=>a.source==='cry'));
let q=createPlayer(5.5*48,7.5*48);q.facing='right';let [ax,ay]=distractionPoint(q);assert(ax>q.x&&ay===q.y);
updatePlayer(q,new Set(['shift','d']),.04,testState);assert(testState.alerts.some(a=>a.source==='footsteps'));
assert.equal(GAME_CONFIG.targetChocolate,6);let exitPlayer=createPlayer(9.5*48,13.5*48);testState.stolenCount=5;assert(!canEscape(exitPlayer,testState));testState.stolenCount=6;assert(canEscape(exitPlayer,testState));assert(!canEscape(p,testState));
let hs=createInitialState();hs.phase=2;let hg=createGuards();hg[0].x=12.5*48;hg[0].y=9.5*48;hg[0].faceAngle=Math.PI;let hp={x:10.5*48,y:9.5*48};
for(let i=0;i<25;i++)updateGuards(hg,hp,1/60,hs);
assert(hs.teamIntel&&hs.threat==='chase','confirmed sight shares intel');
assert(hg[1].mode==='assist'||hg[1].mode==='chase','second guard coordinates');
let ss=createInitialState(),sp=createPlayer(5.5*48,7.5*48);
for(let i=0;i<200;i++)updatePlayer(sp,new Set(['shift','d']),1/60,ss);assert(ss.stamina<.1&&ss.sprintExhausted);
for(let i=0;i<140;i++)updatePlayer(sp,new Set(),1/60,ss);assert(ss.stamina>.30&&!ss.sprintExhausted);
console.log('PASS: hardcore early sight, coordinated pursuit, stamina depletion and recovery');
console.log('PASS: spawn collision, wall occlusion, FOV, cross-room navigation, steal edge, cry alerts, distraction, sprint noise, objective');
`,sandbox);
callbacks.DOMContentLoaded();node('startBtn').click();for(let i=0;i<130;i++){now+=1000/60;raf(now)};assert.equal(node('hudTime').textContent,'88s');console.log('PASS: actual game boot and 130 rendered frames');assert.equal(audioClips.length,4);assert.equal(audioClips[0].paused,false);node('pauseBtn').click();assert.equal(audioClips[0].paused,true);node('resumeBtn').click();assert.equal(audioClips[0].paused,false);node('muteBtn').click();assert.equal(audioClips[0].paused,true);console.log('PASS: audio start, pause, resume, mute');

