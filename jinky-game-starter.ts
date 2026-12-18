/** Deterministic, original offline starter. No external libraries or network requests. */
export function buildPlatformer(title: string): Record<string, string> {
  const safe = (title.trim().slice(0, 100) || 'Platform adventure').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  return {
    'index.html': `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title>
<style>body{margin:0;background:#172032;color:#fff;font:16px system-ui;display:grid;place-items:center;min-height:100vh}main{width:min(960px,96vw)}canvas{width:100%;border-radius:12px;background:#a5d8ff;display:block}button{padding:10px 18px;margin:4px;touch-action:none}p{font-size:14px}</style></head>
<body><main><h1>${safe}</h1><canvas id="game" width="960" height="480" tabindex="0" aria-label="Platform game"></canvas>
<p>Move with A/D or arrow keys. Jump with W, Up or Space. Reach the flag. R restarts.</p>
<div><button id="left">Left</button><button id="right">Right</button><button id="jump">Jump</button><button id="restart">Restart</button></div></main>
<script src="game.js"></script></body></html>`,
    'game.js': `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const keys = new Set();
const platforms = [{x:0,y:440,w:960,h:40},{x:170,y:360,w:150,h:18},{x:380,y:285,w:150,h:18},{x:590,y:340,w:140,h:18},{x:770,y:265,w:150,h:18}];
let player, won, jumpRequested, last = 0;
function reset(){ player={x:35,y:390,w:28,h:38,vy:0,ground:false}; won=false; jumpRequested=false; }
reset();
function press(k){ if(!keys.has(k) && ['Space','KeyW','ArrowUp'].includes(k)) jumpRequested=true; keys.add(k); }
addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','Space','KeyA','KeyD','KeyW','KeyR'].includes(e.code)){e.preventDefault();if(e.code==='KeyR')reset();else press(e.code);}});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();jumpRequested=false;});
for(const [id,k] of [['left','ArrowLeft'],['right','ArrowRight'],['jump','Space']]){
 const b=document.getElementById(id);
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);press(k);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(k));
}
document.getElementById('restart').onclick=reset;
function step(dt){
 if(won){jumpRequested=false;return;}
 const dir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
 player.x=Math.max(0,Math.min(960-player.w,player.x+dir*260*dt));
 if(jumpRequested && player.ground){player.vy=-570;player.ground=false;}
 jumpRequested=false;
 const bottom=player.y+player.h;
 player.vy+=1350*dt; player.y+=player.vy*dt; player.ground=false;
 for(const p of platforms){if(player.vy>=0 && bottom<=p.y && player.y+player.h>=p.y && player.x+player.w>p.x && player.x<p.x+p.w){player.y=p.y-player.h;player.vy=0;player.ground=true;}}
 if(player.y>500)reset();
 if(player.x+player.w>850 && player.y+player.h<=270)won=true;
}
function draw(){
 ctx.clearRect(0,0,960,480);
 ctx.fillStyle='#3b795b';for(const p of platforms)ctx.fillRect(p.x,p.y,p.w,p.h);
 ctx.fillStyle='#253651';ctx.fillRect(865,195,5,70);
 ctx.fillStyle='#e36b45';ctx.fillRect(870,195,42,25);
 ctx.fillStyle='#6948be';ctx.fillRect(player.x,player.y,player.w,player.h);
 ctx.fillStyle='#fff';ctx.fillRect(player.x+16,player.y+8,7,7);
 if(won){ctx.fillStyle='#172032';ctx.font='bold 32px system-ui';ctx.fillText('Goal reached! Press R to restart.',180,100);}
}
function frame(t){const dt=last?Math.min((t-last)/1000,0.03):0;last=t;step(dt);draw();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
`,
    'README.md': '# Platform adventure\n\nOpen index.html in a browser. Use A/D or arrows to move, W/Up/Space to jump, and R to restart. All files run offline.\n',
  };
}
