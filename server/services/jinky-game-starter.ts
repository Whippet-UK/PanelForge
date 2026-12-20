/** Deterministic, original offline game starters. No external libraries or network requests. */

export const GAME_STARTER_TEMPLATES = ['platformer', 'arena-dodger', 'brick-breaker'] as const;
export type GameStarterTemplate = (typeof GAME_STARTER_TEMPLATES)[number];

export const GAME_STARTER_PALETTES = ['sky', 'crimson', 'forest', 'sunset', 'midnight'] as const;
export type GameStarterPalette = (typeof GAME_STARTER_PALETTES)[number];

export const GAME_STARTER_DIFFICULTIES = ['chill', 'normal', 'hard'] as const;
export type GameStarterDifficulty = (typeof GAME_STARTER_DIFFICULTIES)[number];

export interface GameStarterConfig {
  template: GameStarterTemplate;
  title: string;
  palette: GameStarterPalette;
  difficulty: GameStarterDifficulty;
  speedScale: number;
  objectiveCount: number;
}

interface PaletteColors {
  pageBg: string;
  text: string;
  canvasBg: string;
  primary: string;
  secondary: string;
  accent: string;
  danger: string;
  hud: string;
}

const PALETTES: Record<GameStarterPalette, PaletteColors> = {
  sky: {
    pageBg: '#172032',
    text: '#f8fafc',
    canvasBg: '#a5d8ff',
    primary: '#3b795b',
    secondary: '#6948be',
    accent: '#e36b45',
    danger: '#dc2626',
    hud: '#172032',
  },
  crimson: {
    pageBg: '#0b0f15',
    text: '#f1f5f9',
    canvasBg: '#1c1f2b',
    primary: '#334155',
    secondary: '#ef4444',
    accent: '#f59e0b',
    danger: '#fb7185',
    hud: '#f8fafc',
  },
  forest: {
    pageBg: '#0f1f18',
    text: '#ecfdf5',
    canvasBg: '#d1fae5',
    primary: '#166534',
    secondary: '#0f766e',
    accent: '#ca8a04',
    danger: '#b91c1c',
    hud: '#064e3b',
  },
  sunset: {
    pageBg: '#1f1629',
    text: '#fff7ed',
    canvasBg: '#fed7aa',
    primary: '#7c2d12',
    secondary: '#9333ea',
    accent: '#ea580c',
    danger: '#be123c',
    hud: '#431407',
  },
  midnight: {
    pageBg: '#090d16',
    text: '#e2e8f0',
    canvasBg: '#0f172a',
    primary: '#38bdf8',
    secondary: '#818cf8',
    accent: '#facc15',
    danger: '#f43f5e',
    hud: '#f8fafc',
  },
};

export const DEFAULT_GAME_STARTER_CONFIG: GameStarterConfig = {
  template: 'platformer',
  title: 'Platform adventure',
  palette: 'sky',
  difficulty: 'normal',
  speedScale: 1,
  objectiveCount: 5,
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function defaultTitleForTemplate(template: GameStarterTemplate): string {
  if (template === 'arena-dodger') return 'Starlight dodger';
  if (template === 'brick-breaker') return 'Prism breaker';
  return 'Platform adventure';
}

export function sanitizeGameStarterConfig(raw: unknown): GameStarterConfig {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const template: GameStarterTemplate =
    typeof input.template === 'string' && (GAME_STARTER_TEMPLATES as readonly string[]).includes(input.template)
      ? (input.template as GameStarterTemplate)
      : 'platformer';
  const palette: GameStarterPalette =
    typeof input.palette === 'string' && (GAME_STARTER_PALETTES as readonly string[]).includes(input.palette)
      ? (input.palette as GameStarterPalette)
      : 'sky';
  const difficulty: GameStarterDifficulty =
    typeof input.difficulty === 'string' && (GAME_STARTER_DIFFICULTIES as readonly string[]).includes(input.difficulty)
      ? (input.difficulty as GameStarterDifficulty)
      : 'normal';
  const rawTitle = typeof input.title === 'string' ? input.title.trim().slice(0, 100) : '';
  const title = rawTitle || defaultTitleForTemplate(template);
  const rawSpeed = typeof input.speedScale === 'number' && Number.isFinite(input.speedScale) ? input.speedScale : 1;
  const speedScale = Math.round(Math.min(1.6, Math.max(0.6, rawSpeed)) * 100) / 100;
  const rawObjective =
    typeof input.objectiveCount === 'number' && Number.isFinite(input.objectiveCount)
      ? Math.round(input.objectiveCount)
      : 5;
  const objectiveCount = Math.min(20, Math.max(1, rawObjective));
  return { template, title, palette, difficulty, speedScale, objectiveCount };
}

function buildHtml(safeTitle: string, colors: PaletteColors, instructions: string, buttonsHtml: string, ariaLabel: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title>
<style>body{margin:0;background:${colors.pageBg};color:${colors.text};font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}main{width:min(960px,96vw);padding:12px 0}h1{margin:0 0 8px;font-size:clamp(1.2rem,2.4vw,1.7rem)}canvas{width:100%;height:auto;border-radius:12px;background:${colors.canvasBg};display:block;touch-action:none}button{padding:9px 16px;margin:4px 4px 0 0;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:${colors.text};font:inherit;font-size:14px;cursor:pointer;touch-action:none}button:hover{background:rgba(255,255,255,.18)}p{font-size:13px;opacity:.9;margin:8px 0 4px}</style></head>
<body><main><h1>${safeTitle}</h1><canvas id="game" width="960" height="480" tabindex="0" aria-label="${escapeHtml(ariaLabel)}"></canvas>
<p>${escapeHtml(instructions)}</p>
<div>${buttonsHtml}</div></main>
<script src="game.js"></script></body></html>`;
}

function buildPlatformerFiles(config: GameStarterConfig, colors: PaletteColors, safeTitle: string): Record<string, string> {
  const diffFactor = config.difficulty === 'chill' ? 0.82 : config.difficulty === 'hard' ? 1.22 : 1;
  const moveSpeed = Math.round(260 * config.speedScale);
  const gravity = Math.round(1350 * diffFactor);
  const jumpVelocity = Math.round(-575 * Math.sqrt(diffFactor));
  const coinCount = config.objectiveCount;
  const js = `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CFG = ${JSON.stringify({ moveSpeed, gravity, jumpVelocity, coinCount, colors })};
const keys = new Set();
const platforms = [
  {x:0,y:440,w:960,h:40},
  {x:160,y:360,w:150,h:18},
  {x:370,y:285,w:155,h:18},
  {x:585,y:340,w:145,h:18},
  {x:765,y:265,w:155,h:18}
];
let player, coins, collected, won, jumpRequested, last = 0;
function makeCoins(){
  const spots = [];
  for(let i=0;i<CFG.coinCount;i++){
    const p = platforms[i % platforms.length];
    const spread = p.w > 200 ? 780 : p.w - 40;
    const x = p.w > 200 ? 120 + ((i * 97) % spread) : p.x + 20 + ((i * 43) % Math.max(20, spread));
    spots.push({x, y: p.y - 26, r: 9, got: false});
  }
  return spots;
}
function reset(){
  player={x:35,y:390,w:28,h:38,vy:0,ground:false};
  coins=makeCoins();
  collected=0;
  won=false;
  jumpRequested=false;
}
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
  player.x=Math.max(0,Math.min(960-player.w,player.x+dir*CFG.moveSpeed*dt));
  if(jumpRequested && player.ground){player.vy=CFG.jumpVelocity;player.ground=false;}
  jumpRequested=false;
  const bottom=player.y+player.h;
  player.vy+=CFG.gravity*dt; player.y+=player.vy*dt; player.ground=false;
  for(const p of platforms){if(player.vy>=0 && bottom<=p.y && player.y+player.h>=p.y && player.x+player.w>p.x && player.x<p.x+p.w){player.y=p.y-player.h;player.vy=0;player.ground=true;}}
  for(const c of coins){
    if(!c.got && player.x<c.x+c.r && player.x+player.w>c.x-c.r && player.y<c.y+c.r && player.y+player.h>c.y-c.r){c.got=true;collected++;}
  }
  if(player.y>500)reset();
  if(collected>=CFG.coinCount && player.x+player.w>850 && player.y+player.h<=270)won=true;
}
function draw(){
  ctx.clearRect(0,0,960,480);
  ctx.fillStyle=CFG.colors.primary;for(const p of platforms)ctx.fillRect(p.x,p.y,p.w,p.h);
  ctx.fillStyle=CFG.colors.accent;
  for(const c of coins){if(!c.got){ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,Math.PI*2);ctx.fill();}}
  ctx.fillStyle=CFG.colors.hud;ctx.fillRect(865,195,5,70);
  ctx.fillStyle=collected>=CFG.coinCount?CFG.colors.accent:CFG.colors.primary;ctx.fillRect(870,195,42,25);
  ctx.fillStyle=CFG.colors.secondary;ctx.fillRect(player.x,player.y,player.w,player.h);
  ctx.fillStyle='#fff';ctx.fillRect(player.x+16,player.y+8,7,7);
  ctx.fillStyle=CFG.colors.hud;ctx.font='bold 16px system-ui';ctx.fillText('Tokens: '+collected+' / '+CFG.coinCount,16,28);
  if(won){ctx.font='bold 30px system-ui';ctx.fillText('Goal reached! Press R to restart.',180,100);}
  else if(collected>=CFG.coinCount){ctx.font='14px system-ui';ctx.fillText('Flag unlocked! Reach the top-right goal.',16,50);}
}
function frame(t){const dt=last?Math.min((t-last)/1000,0.03):0;last=t;step(dt);draw();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
`;
  const html = buildHtml(
    safeTitle,
    colors,
    `Move with A/D or arrow keys. Jump with W, Up or Space. Collect all ${coinCount} tokens and reach the flag. R restarts.`,
    '<button id="left">Left</button><button id="right">Right</button><button id="jump">Jump</button><button id="restart">Restart</button>',
    'Platform game',
  );
  const readme = `# ${config.title}\n\nTemplate: 2D Platformer (${config.palette} palette, ${config.difficulty} difficulty, ${config.speedScale}x speed, ${coinCount} tokens).\n\nOpen index.html in a browser. Use A/D or arrows to move, W/Up/Space to jump, and R to restart. All files run offline.\n`;
  return { 'index.html': html, 'game.js': js, 'README.md': readme };
}

function buildArenaDodgerFiles(config: GameStarterConfig, colors: PaletteColors, safeTitle: string): Record<string, string> {
  const hazardCount = config.difficulty === 'chill' ? 4 : config.difficulty === 'hard' ? 10 : 6;
  const maxLives = config.difficulty === 'chill' ? 4 : config.difficulty === 'hard' ? 2 : 3;
  const playerSpeed = Math.round(290 * config.speedScale);
  const hazardSpeed = Math.round((config.difficulty === 'chill' ? 120 : config.difficulty === 'hard' ? 220 : 165) * config.speedScale);
  const targetStars = config.objectiveCount;
  const js = `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CFG = ${JSON.stringify({ hazardCount, maxLives, playerSpeed, hazardSpeed, targetStars, colors })};
const keys = new Set();
let player, star, hazards, score, lives, state, invuln, pointerTarget = null, last = 0;
function spawnStar(){ return { x: 60 + Math.random()*840, y: 60 + Math.random()*360, r: 12 }; }
function spawnHazards(){
  const list = [];
  for(let i=0;i<CFG.hazardCount;i++){
    const angle = (Math.PI*2*i)/CFG.hazardCount + 0.4;
    const sp = CFG.hazardSpeed * (0.8 + (i%3)*0.18);
    list.push({ x: 480 + Math.cos(angle)*320, y: 240 + Math.sin(angle)*170, r: 14, vx: Math.cos(angle+1.3)*sp, vy: Math.sin(angle+1.3)*sp });
  }
  return list;
}
function reset(){
  player = { x: 480, y: 240, r: 16 };
  star = spawnStar();
  hazards = spawnHazards();
  score = 0;
  lives = CFG.maxLives;
  invuln = 1.0;
  state = 'playing';
  pointerTarget = null;
}
reset();
addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyR'].includes(e.code)){
    e.preventDefault();
    if(e.code==='KeyR') reset(); else keys.add(e.code);
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointerdown',e=>{ const r=canvas.getBoundingClientRect(); pointerTarget={x:(e.clientX-r.left)*(canvas.width/r.width),y:(e.clientY-r.top)*(canvas.height/r.height)}; });
canvas.addEventListener('pointermove',e=>{ if(e.buttons){ const r=canvas.getBoundingClientRect(); pointerTarget={x:(e.clientX-r.left)*(canvas.width/r.width),y:(e.clientY-r.top)*(canvas.height/r.height)}; } });
canvas.addEventListener('pointerup',()=>{ pointerTarget=null; });
document.getElementById('restart').onclick=reset;
function step(dt){
  if(state!=='playing') return;
  let dx = Number(keys.has('ArrowRight')||keys.has('KeyD')) - Number(keys.has('ArrowLeft')||keys.has('KeyA'));
  let dy = Number(keys.has('ArrowDown')||keys.has('KeyS')) - Number(keys.has('ArrowUp')||keys.has('KeyW'));
  if(dx===0 && dy===0 && pointerTarget){
    const tx = pointerTarget.x - player.x, ty = pointerTarget.y - player.y;
    const d = Math.hypot(tx, ty);
    if(d > 8){ dx = tx/d; dy = ty/d; }
  }
  const len = Math.hypot(dx, dy) || 1;
  player.x = Math.max(player.r, Math.min(960-player.r, player.x + (dx/len)*CFG.playerSpeed*dt));
  player.y = Math.max(player.r, Math.min(480-player.r, player.y + (dy/len)*CFG.playerSpeed*dt));
  if(invuln > 0) invuln = Math.max(0, invuln - dt);
  if(Math.hypot(player.x-star.x, player.y-star.y) < player.r+star.r){
    score++;
    if(score >= CFG.targetStars) state = 'won';
    else star = spawnStar();
  }
  for(const h of hazards){
    h.x += h.vx*dt; h.y += h.vy*dt;
    if(h.x < h.r || h.x > 960-h.r){ h.vx *= -1; h.x = Math.max(h.r, Math.min(960-h.r, h.x)); }
    if(h.y < h.r || h.y > 480-h.r){ h.vy *= -1; h.y = Math.max(h.r, Math.min(480-h.r, h.y)); }
    if(invuln===0 && Math.hypot(player.x-h.x, player.y-h.y) < player.r+h.r-2){
      lives--; invuln = 1.4;
      if(lives <= 0) state = 'lost';
    }
  }
}
function draw(){
  ctx.clearRect(0,0,960,480);
  ctx.fillStyle=CFG.colors.accent;
  ctx.beginPath(); ctx.arc(star.x, star.y, star.r, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle=CFG.colors.danger;
  for(const h of hazards){ ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI*2); ctx.fill(); }
  ctx.globalAlpha = invuln > 0 ? 0.5 : 1;
  ctx.fillStyle=CFG.colors.secondary;
  ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI*2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle=CFG.colors.hud; ctx.font='bold 16px system-ui';
  ctx.fillText('Stars: '+score+' / '+CFG.targetStars+'   Lives: '+lives, 16, 28);
  if(state==='won'){ ctx.font='bold 30px system-ui'; ctx.fillText('All stars collected! Press R to replay.', 180, 240); }
  if(state==='lost'){ ctx.font='bold 30px system-ui'; ctx.fillText('Out of lives! Press R to retry.', 245, 240); }
}
function frame(t){ const dt=last?Math.min((t-last)/1000,0.03):0; last=t; step(dt); draw(); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
`;
  const html = buildHtml(
    safeTitle,
    colors,
    `Move with WASD, arrows, or drag on the arena. Collect ${targetStars} stars while dodging hazards. R restarts.`,
    '<button id="restart">Restart</button>',
    'Arena dodger game',
  );
  const readme = `# ${config.title}\n\nTemplate: Arena Dodger (${config.palette} palette, ${config.difficulty} difficulty, ${config.speedScale}x speed, ${targetStars} stars).\n\nOpen index.html in a browser. Use WASD/arrows or drag inside the canvas to dodge hazards and collect stars. Press R to restart. All files run offline.\n`;
  return { 'index.html': html, 'game.js': js, 'README.md': readme };
}

function buildBrickBreakerFiles(config: GameStarterConfig, colors: PaletteColors, safeTitle: string): Record<string, string> {
  const rows = Math.max(1, Math.min(6, Math.ceil(config.objectiveCount / 2)));
  const cols = 8;
  const maxLives = config.difficulty === 'chill' ? 4 : config.difficulty === 'hard' ? 2 : 3;
  const baseBallSpeed = Math.round((config.difficulty === 'chill' ? 250 : config.difficulty === 'hard' ? 370 : 300) * config.speedScale);
  const paddleSpeed = Math.round(520 * config.speedScale);
  const js = `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const CFG = ${JSON.stringify({ rows, cols, maxLives, baseBallSpeed, paddleSpeed, colors })};
const keys = new Set();
let paddle, ball, bricks, score, lives, state, last = 0;
function resetBall(){ ball = { x: 480, y: 370, r: 9, vx: CFG.baseBallSpeed*0.72, vy: -CFG.baseBallSpeed*0.82 }; }
function reset(){
  paddle = { x: 410, y: 440, w: 140, h: 16 };
  bricks = [];
  const bw = 96, bh = 22, gap = 10, startX = (960 - (CFG.cols*bw + (CFG.cols-1)*gap))/2;
  for(let r=0;r<CFG.rows;r++){
    for(let c=0;c<CFG.cols;c++){
      bricks.push({ x: startX + c*(bw+gap), y: 56 + r*(bh+gap), w: bw, h: bh, alive: true });
    }
  }
  score = 0; lives = CFG.maxLives; state = 'playing'; resetBall();
}
reset();
addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','KeyA','KeyD','KeyR'].includes(e.code)){
    e.preventDefault();
    if(e.code==='KeyR') reset(); else keys.add(e.code);
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse' || e.buttons){
    const r = canvas.getBoundingClientRect();
    paddle.x = Math.max(0, Math.min(960-paddle.w, (e.clientX-r.left)*(canvas.width/r.width) - paddle.w/2));
  }
});
for(const [id,k] of [['left','ArrowLeft'],['right','ArrowRight']]){
  const b=document.getElementById(id);
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(k));
}
document.getElementById('restart').onclick=reset;
function step(dt){
  if(state!=='playing') return;
  const dir = Number(keys.has('ArrowRight')||keys.has('KeyD')) - Number(keys.has('ArrowLeft')||keys.has('KeyA'));
  paddle.x = Math.max(0, Math.min(960-paddle.w, paddle.x + dir*CFG.paddleSpeed*dt));
  ball.x += ball.vx*dt; ball.y += ball.vy*dt;
  if(ball.x < ball.r || ball.x > 960-ball.r){ ball.vx *= -1; ball.x = Math.max(ball.r, Math.min(960-ball.r, ball.x)); }
  if(ball.y < ball.r){ ball.vy *= -1; ball.y = ball.r; }
  if(ball.vy > 0 && ball.y+ball.r >= paddle.y && ball.y-ball.r <= paddle.y+paddle.h && ball.x >= paddle.x && ball.x <= paddle.x+paddle.w){
    const hit = (ball.x - (paddle.x + paddle.w/2)) / (paddle.w/2);
    ball.vy = -Math.abs(ball.vy);
    ball.vx = hit * CFG.baseBallSpeed * 0.95;
    ball.y = paddle.y - ball.r;
  }
  for(const b of bricks){
    if(b.alive && ball.x+ball.r>b.x && ball.x-ball.r<b.x+b.w && ball.y+ball.r>b.y && ball.y-ball.r<b.y+b.h){
      b.alive = false; ball.vy *= -1; score++;
      break;
    }
  }
  if(bricks.every(b=>!b.alive)) state = 'won';
  if(ball.y > 495){
    lives--;
    if(lives <= 0) state = 'lost'; else resetBall();
  }
}
function draw(){
  ctx.clearRect(0,0,960,480);
  for(const b of bricks){ if(b.alive){ ctx.fillStyle=CFG.colors.primary; ctx.fillRect(b.x,b.y,b.w,b.h); } }
  ctx.fillStyle=CFG.colors.secondary; ctx.fillRect(paddle.x,paddle.y,paddle.w,paddle.h);
  ctx.fillStyle=CFG.colors.accent; ctx.beginPath(); ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=CFG.colors.hud; ctx.font='bold 16px system-ui';
  ctx.fillText('Bricks: '+score+' / '+bricks.length+'   Lives: '+lives, 16, 28);
  if(state==='won'){ ctx.font='bold 30px system-ui'; ctx.fillText('Stage cleared! Press R to replay.', 230, 260); }
  if(state==='lost'){ ctx.font='bold 30px system-ui'; ctx.fillText('Game over! Press R to retry.', 260, 260); }
}
function frame(t){ const dt=last?Math.min((t-last)/1000,0.03):0; last=t; step(dt); draw(); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
`;
  const html = buildHtml(
    safeTitle,
    colors,
    `Move the paddle with A/D, arrows, or mouse/touch. Break all ${rows * cols} bricks. R restarts.`,
    '<button id="left">Left</button><button id="right">Right</button><button id="restart">Restart</button>',
    'Brick breaker game',
  );
  const readme = `# ${config.title}\n\nTemplate: Brick Breaker (${config.palette} palette, ${config.difficulty} difficulty, ${config.speedScale}x speed, ${rows}x${cols} bricks).\n\nOpen index.html in a browser. Use A/D, arrows, or pointer movement to control the paddle. Press R to restart. All files run offline.\n`;
  return { 'index.html': html, 'game.js': js, 'README.md': readme };
}

export function buildGameStarter(rawConfig: Partial<GameStarterConfig>): Record<string, string> {
  const config = sanitizeGameStarterConfig(rawConfig);
  const colors = PALETTES[config.palette];
  const safeTitle = escapeHtml(config.title);
  if (config.template === 'arena-dodger') return buildArenaDodgerFiles(config, colors, safeTitle);
  if (config.template === 'brick-breaker') return buildBrickBreakerFiles(config, colors, safeTitle);
  return buildPlatformerFiles(config, colors, safeTitle);
}

/** Backwards-compatible wrapper for the default 2D platformer starter. */
export function buildPlatformer(title: string): Record<string, string> {
  return buildGameStarter({ template: 'platformer', title });
}
