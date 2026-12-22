const DOM_IDS = Object.freeze({
  canvas: 'gameCanvas',
  hud: 'hud',
  menuOverlay: 'menuOverlay',
  pauseOverlay: 'pauseOverlay',
  gameOverOverlay: 'gameOverOverlay',

  startBtn: 'startBtn',
  pauseBtn: 'pauseBtn',
  resumeBtn: 'resumeBtn',
  muteBtn: 'muteBtn',
  restartSelector: '[data-action="restart"]',

  hudTime: 'hudTime',
  hudPhase: 'hudPhase',
  hudStolen: 'hudStolen',
  hudScore: 'hudScore',
  hudCombo: 'hudCombo',
  hudSuspicion: 'hudSuspicion',
  hudCooldown: 'hudCooldown',

  paperHeadline: 'paperHeadline',
  paperSubhead: 'paperSubhead',
  paperBody: 'paperBody',
  paperHotspots: 'paperHotspots',

  hiddenClass: 'is-hidden',
});

const GAME_CONFIG = Object.freeze({
  tileSize: 16,
  scale: 3, // renders 16x16 tiles as 48x48 crisp pixels
  durationSec: 90,
  targetChocolate: 6,
  hotspotMaxAgeSec: 25,
  distractionCooldownSec: 9,
  distractionRadius: 280,
  distractionTtlSec: 3.5,
  stealRadius: 54,
  confuseDurationSec: 0.8,
  cryDurationSec: 4.0,
  cryAlertRadius: 255,
  cryAlertTtlSec: 3.0,
  comboWindowSec: 4.0,
  catchRadius: 25,
  zachSightRange: 230,
  zachMemorySec: 5.0,
  maxHotspots: 5,
  playerName: 'Mihi',
  chaserName: 'Zach',
  investigatorName: 'Meghana',
});

const CELL_SIZE = GAME_CONFIG.tileSize * GAME_CONFIG.scale; // 48px on screen

// 0 = floor, 1 = wall, 2 = table/furniture (solid), 3 = exit door (walkable)
const MAP_DATA = [[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],[1,0,2,2,0,0,0,2,2,0,1,0,2,2,2,2,2,2,0,1],[1,0,2,2,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1],[1,0,2,2,0,0,0,0,0,0,1,0,0,0,0,2,2,0,0,1],[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1],[1,1,1,1,0,0,1,1,1,1,1,1,1,1,0,0,1,1,1,1],[1,0,0,0,0,0,0,0,2,2,2,2,0,0,0,0,0,0,0,1],[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],[1,0,2,2,2,0,0,0,0,0,0,0,0,0,0,2,2,2,0,1],[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],[1,0,2,2,2,0,0,0,0,0,0,0,0,0,0,2,2,2,0,1],[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],[1,1,1,1,1,1,1,1,1,3,3,1,1,1,1,1,1,1,1,1]];
const FURNITURE = [{"x":2,"y":1,"w":2,"h":3,"type":"bed"},{"x":7,"y":1,"w":2,"h":1,"type":"cabinet"},{"x":12,"y":1,"w":6,"h":1,"type":"counter"},{"x":15,"y":3,"w":2,"h":1,"type":"table"},{"x":8,"y":6,"w":4,"h":1,"type":"cake"},{"x":2,"y":8,"w":3,"h":1,"type":"table"},{"x":15,"y":8,"w":3,"h":1,"type":"table"},{"x":2,"y":11,"w":3,"h":1,"type":"table"},{"x":15,"y":11,"w":3,"h":1,"type":"table"}];

const PHASE_LABELS = [
  'Party is calm',
  'Stay unnoticed',
  'Zach is watching',
  'Meghana is watching',
  'Both guards are alert',
  'Party lockdown',
];

function getPartyPhase(timeLeft) {
  const elapsed = GAME_CONFIG.durationSec - timeLeft;
  if (elapsed < 5) return 0;
  if (elapsed < 15) return 1;
  if (elapsed < 30) return 2;
  if (elapsed < 48) return 3;
  if (elapsed < 68) return 4;
  return 5;
}

function createInitialState() {
  return {
    status: 'menu', // 'menu' | 'playing' | 'paused' | 'gameover'
    endReason: null, // null | 'escaped' | 'caught' | 'timeout'
    timeLeft: GAME_CONFIG.durationSec,
    phase: 0,
    score: 0,
    stolenCount: 0,
    combo: 0,
    comboTimer: 0,
    suspicion: 0,
    stamina: 1,
    sprintExhausted: false,
    sprinting: false,
    threat: "clear",
    teamIntel: null,
    distractionCooldown: 0,
    caughtBy: null,
    alerts: [],
    hotspots: [],
  };
}

function pushAlert(state, x, y, radius = 180, source = 'cry', ttl = 3.0) {
  state.alerts.push({ x, y, radius, source, ttl });
}

function updateAlerts(state, dt) {
  state.phase = getPartyPhase(state.timeLeft);
  if(state.teamIntel){state.teamIntel.ttl-=dt;if(state.teamIntel.ttl<=0)state.teamIntel=null;}

  for (let i = state.alerts.length - 1; i >= 0; i--) {
    state.alerts[i].ttl -= dt;
    if (state.alerts[i].ttl <= 0) state.alerts.splice(i, 1);
  }

  for (const spot of state.hotspots) {
    spot.age += dt;
  }
  state.hotspots = state.hotspots.filter(
    (spot) => spot.age < GAME_CONFIG.hotspotMaxAgeSec
  );
}

function getTileAt(tileX, tileY) {
  if (
    tileY < 0 ||
    tileY >= MAP_DATA.length ||
    tileX < 0 ||
    tileX >= MAP_DATA[0].length
  ) {
    return 1;
  }
  return MAP_DATA[tileY][tileX];
}

function isSolidTile(tileX, tileY) {
  const tile = getTileAt(tileX, tileY);
  return tile === 1 || tile === 2;
}

function canMoveTo(x, y, halfW, halfH) {
  const left = Math.floor((x - halfW) / CELL_SIZE);
  const right = Math.floor((x + halfW - 1) / CELL_SIZE);
  const top = Math.floor((y - halfH) / CELL_SIZE);
  const bottom = Math.floor((y + halfH - 1) / CELL_SIZE);

  for (let ty=top;ty<=bottom;ty++) for(let tx=left;tx<=right;tx++) {
    if(isSolidTile(tx,ty))return false;
  }
  return true;
}

function isPlayerAtExit(x, y, halfW, halfH) {
  const corners = [
    [x - halfW, y - halfH],
    [x + halfW - 1, y - halfH],
    [x - halfW, y + halfH - 1],
    [x + halfW - 1, y + halfH - 1],
  ];

  return corners.some(([px, py]) => {
    const tx = Math.floor(px / CELL_SIZE);
    const ty = Math.floor(py / CELL_SIZE);
    return getTileAt(tx, ty) === 3;
  });
}

function canEscape(player,state){
  const {halfW,halfH}=getPlayerHalfExtents(player,state);
  return state.stolenCount>=GAME_CONFIG.targetChocolate&&isPlayerAtExit(player.x,player.y,halfW,halfH);
}

function drawMap(ctx) {
  for (let row = 0; row < MAP_DATA.length; row++) {
    for (let col = 0; col < MAP_DATA[row].length; col++) {
      const tile = MAP_DATA[row][col];
      const px = col * CELL_SIZE;
      const py = row * CELL_SIZE;

      if (tile === 0) ctx.fillStyle = '#F5F5F7';
      else if (tile === 1) ctx.fillStyle = '#1D1D1F';
      else if (tile === 2) ctx.fillStyle = '#8E8E93';
      else if (tile === 3) ctx.fillStyle = '#0071E3';

      ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
    }
  }
}

function createAudio() {
  let ctx = null;
  let muted = false;
  let playing=false;
  let ambienceStep=0,ambienceClock=0;
  const clips={};
  const src={music:'Game Music 02 full preview(1).mp3',steal:'chocolate collection(1).wav',lose:'player lose.wav',win:'mixkit-game-level-completed-2059.wav'};
  if(typeof window.Audio==='function')for(const [key,name] of Object.entries(src)){
    const a=new window.Audio('assets/audio/'+encodeURIComponent(name));
    a.preload='auto';a.volume=key==='music'?.065:.58;a.loop=key==='music';clips[key]=a;
    if((key==='music'||key==='steal')&&typeof a.addEventListener==='function')a.addEventListener('error',()=>{if(a.dataset?.fallback)return;if(a.dataset)a.dataset.fallback='1';a.src='assets/audio/'+encodeURIComponent(name.replace('(1)',''));a.load();if(key==='music')syncMusic();},{once:true});
  }
  function playClip(key){
    const a=clips[key];if(muted||!a||a.error||a.readyState<2)return false;
    try{a.currentTime=0;a.play().catch(()=>{});return true;}catch{return false;}
  }
  function syncMusic(){
    const a=clips.music;if(!a)return;
    if(playing&&!muted&&!a.error)a.play().catch(()=>{});
    else a.pause();
  }
  function stopEffects(){for(const [k,a] of Object.entries(clips))if(k!=='music'){a.pause();try{a.currentTime=0;}catch{}}}


  function ensureContext() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type = 'square', gainPeak = 0.08, delay = 0) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration = 0.14, filterFreq = 1400, gainPeak = 0.09) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const sampleCount = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
    const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.4;

    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  return {
    tick(dt){
      if(!playing||muted)return;
      const a=clips.music;if(a&&!a.error&&a.readyState>=2&&!a.paused)return;
      ambienceClock-=dt;if(ambienceClock>0)return;ambienceClock=.42;
      const melody=[220,261.63,329.63,0,293.66,261.63,196,0,220,261.63,349.23,0,329.63,293.66,261.63,0];
      const f=melody[ambienceStep++%melody.length];if(f)tone(f,f,.32,"sine",.012);
    },
    startRun(restart=false){playing=true;if(restart){stopEffects();if(clips.music)try{clips.music.currentTime=0;}catch{}}ensureContext();syncMusic();},
    pauseRun(){playing=false;syncMusic();},
    playWarning(){tone(600,400,.10,"triangle",.055);},
    playSteal() {
      if(playClip("steal"))return;
      tone(520, 780, 0.07, 'square', 0.06, 0);
      tone(780, 1040, 0.08, 'triangle', 0.07, 0.05);
    },
    playCry() {
      tone(880, 610, 0.18, 'sawtooth', 0.05, 0);
      tone(760, 520, 0.22, 'sawtooth', 0.05, 0.17);
    },
    playDistraction() {
      noiseBurst(0.11, 2200, 0.09);
      tone(340, 920, 0.14, 'triangle', 0.06, 0.02);
    },
    playEscape() {
      playing=false;syncMusic();stopEffects();if(playClip("win"))return;
      tone(440, 440, 0.09, 'square', 0.06, 0);
      tone(554, 554, 0.09, 'square', 0.06, 0.09);
      tone(659, 659, 0.09, 'square', 0.06, 0.18);
      tone(880, 988, 0.22, 'triangle', 0.08, 0.27);
    },
    playCaught() {
      playing=false;syncMusic();stopEffects();if(playClip("lose"))return;
      tone(420, 260, 0.14, 'sawtooth', 0.07, 0);
      tone(290, 140, 0.18, 'sawtooth', 0.07, 0.12);
      tone(150, 75, 0.28, 'square', 0.06, 0.26);
    },
    setMuted(value) {
      muted = Boolean(value);
      if(muted){stopEffects();if(ctx)ctx.suspend().catch(()=>{});}else ensureContext();syncMusic();
    },
    isMuted() {
      return muted;
    },
  };
}

function createPlayer(x, y) {
  return {
    x,
    y,
    baseWidth: 24,
    height: 32,
    speed: 130,
    sprintMultiplier: 1.55,
    facing: 'down',
    spaceWasDown: false,
    noiseTimer: 0,
  };
}

function getPlayerHalfExtents(player, state) {
  const extraVisualWidth = Math.min(state.stolenCount * 2, 28);
  const visualWidth = player.baseWidth + extraVisualWidth;
  const collisionWidth = Math.min(19 + state.stolenCount * .65, 28);

  return {
    visualWidth,
    halfW: collisionWidth / 2,
    halfH: 10,
  };
}

function getWeightSpeedMultiplier(stolenCount) {
  return Math.max(0.72, 1 - stolenCount * 0.025);
}

function distractionPoint(player) {
  const angles={right:0,down:Math.PI/2,left:Math.PI,up:-Math.PI/2};
  const angle=angles[player.facing]??0;
  const d=Math.max(0,traceGrid(player.x,player.y,angle,145)-12);
  return [player.x+Math.cos(angle)*d,player.y+Math.sin(angle)*d];
}

function updatePlayer(player, keys, dt, state, audio) {
  player.noiseTimer=Math.max(0,player.noiseTimer-dt);
  state.distractionCooldown = Math.max(0, state.distractionCooldown - dt);

  const spaceDown = keys.has(' ');
  if (spaceDown && !player.spaceWasDown && state.distractionCooldown === 0) {
    pushAlert(
      state,
      ...distractionPoint(player),
      GAME_CONFIG.distractionRadius,
      'distraction',
      GAME_CONFIG.distractionTtlSec
    );
    state.distractionCooldown = GAME_CONFIG.distractionCooldownSec;
    audio?.playDistraction();
  }
  player.spaceWasDown = spaceDown;

  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  const wantsSprint=keys.has("shift")&&(dx!==0||dy!==0);
  if(state.stamina>=.30)state.sprintExhausted=false;
  const sprinting=wantsSprint&&!state.sprintExhausted&&state.stamina>0;
  state.sprinting=sprinting;
  state.stamina=Math.max(0,Math.min(1,state.stamina+(sprinting?-dt*.34:dt*.19)));
  if(state.stamina===0)state.sprintExhausted=true;
  const currentSpeed =
    player.speed *
    getWeightSpeedMultiplier(state.stolenCount) *
    (sprinting ? player.sprintMultiplier : 1);

  const stepX = dx * currentSpeed * dt;
  const stepY = dy * currentSpeed * dt;
  const oldX=player.x,oldY=player.y;
  const { halfW, halfH } = getPlayerHalfExtents(player, state);

  if (stepX !== 0 && canMoveTo(player.x + stepX, player.y, halfW, halfH)) {
    player.x += stepX;
  }
  if (stepY !== 0 && canMoveTo(player.x, player.y + stepY, halfW, halfH)) {
    player.y += stepY;
  }

  if (dx < 0) player.facing = 'left';
  else if (dx > 0) player.facing = 'right';
  else if (dy < 0) player.facing = 'up';
  else if (dy > 0) player.facing = 'down';
  const moved=Math.hypot(player.x-oldX,player.y-oldY);
  player.walkCycle=(player.walkCycle||0)+moved*.16;
  player.moving=moved>.01;
  if(sprinting&&player.moving&&player.noiseTimer===0){pushAlert(state,player.x,player.y,175,"footsteps",1.1);player.noiseTimer=.7;}
}

function drawPlayer(ctx, player, state) {
  const { visualWidth } = getPlayerHalfExtents(player, state);

  ctx.fillStyle = '#0071E3';
  ctx.fillRect(
    Math.round(player.x - visualWidth / 2),
    Math.round(player.y - player.height / 2),
    visualWidth,
    player.height
  );

  for (const alert of state.alerts) {
    if (alert.source === 'distraction') {
      const progress = 1 - alert.ttl / GAME_CONFIG.distractionTtlSec;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 113, 227, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(alert.x, alert.y, 14 + progress * 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function createChildren(count = 4) {
  const spawns = [[5.5,7.5],[7.5,8.5],[12.5,7.5],[14.5,10.5],[5.5,11.5],[8.5,10.5],[13.5,11.5],[17.5,12.5],[6.5,2.5],[8.5,4.5],[12.5,3.5],[17.5,4.5]];

  return Array.from({ length: count }, (_, i) => {
    const [tx, ty] = spawns[i % spawns.length];
    return {
      id: i + 1,
      x: tx * CELL_SIZE,
      y: ty * CELL_SIZE,
      halfW: 12,
      halfH: 14,
      speed: 48,
      dirX: i % 2 === 0 ? 1 : -1,
      dirY: 0,
      turnTimer: 1.5 + i * 0.4,
      hasChocolate: true,
      confuseTimer: 0,
      cryTimer: 0,
      pendingCryAlert: false,
      stealWasDown: false,
    };
  });
}

function updateChildren(children, player, keys, dt, state, audio) {
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 0;
  }

  const stealDown = keys.has('e');
  let nearestCandidate = null;
  let nearestDist = GAME_CONFIG.stealRadius;

  for (const child of children) {
    child.stealFx=Math.max(0,(child.stealFx||0)-dt);
    child.moving=false;
    if (child.cryTimer > 0) child.cryTimer = Math.max(0, child.cryTimer - dt);

    if (child.confuseTimer > 0) {
      child.confuseTimer = Math.max(0, child.confuseTimer - dt);
      if (child.confuseTimer === 0 && child.pendingCryAlert) {
        child.pendingCryAlert = false;
        child.cryTimer = GAME_CONFIG.cryDurationSec;
        pushAlert(
          state,
          child.x,
          child.y,
          GAME_CONFIG.cryAlertRadius,
          'cry',
          GAME_CONFIG.cryAlertTtlSec
        );
        audio?.playCry();
      }
    } else {
      child.turnTimer -= dt;
      if (child.turnTimer <= 0) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
        const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
        child.dirX = dx;
        child.dirY = dy;
        child.turnTimer = 1.2 + Math.random() * 1.8;
      }

      const nextX = child.x + child.dirX * child.speed * dt;
      const nextY = child.y + child.dirY * child.speed * dt;
      if (canMoveTo(nextX, nextY, child.halfW, child.halfH)) {
        const moved=Math.hypot(nextX-child.x,nextY-child.y);
        child.walkCycle=(child.walkCycle||0)+moved*.22;
        child.moving=moved>.01;
        child.x = nextX;
        child.y = nextY;
      } else {
        child.dirX *= -1;
        child.dirY *= -1;
      }
    }

    const dist = Math.hypot(player.x - child.x, player.y - child.y);
    if (child.hasChocolate && child.confuseTimer === 0 && dist <= nearestDist && hasLineOfSight(player.x,player.y,child.x,child.y)) {
      nearestDist = dist;
      nearestCandidate = child;
    }
  }

  for (const child of children) {
    if (child === nearestCandidate && stealDown && !child.stealWasDown) {
      child.hasChocolate = false;
      child.confuseTimer = GAME_CONFIG.confuseDurationSec;
      child.pendingCryAlert = true;

      state.stolenCount += 1;
      state.combo += 1;
      state.comboTimer = GAME_CONFIG.comboWindowSec;
      state.score += 100 * state.combo;
      state.suspicion = Math.min(100, state.suspicion + 12);
      child.stealFx = 0.65;
      audio?.playSteal();
    }
    child.stealWasDown = stealDown;
  }
}

function drawChildren(ctx, children, player) {
  let promptTarget = null;
  let bestDist = GAME_CONFIG.stealRadius;

  for (const child of children) {
    if (child.hasChocolate && child.confuseTimer === 0) {
      const d = Math.hypot(player.x - child.x, player.y - child.y);
      if (d <= bestDist) {
        bestDist = d;
        promptTarget = child;
      }
    }

    const isConfused = child.confuseTimer > 0;
    const isCrying = child.cryTimer > 0;
    ctx.fillStyle = isCrying ? '#FF3B30' : isConfused ? '#FFD60A' : '#FF9F0A';
    ctx.fillRect(
      Math.round(child.x - child.halfW),
      Math.round(child.y - child.halfH),
      child.halfW * 2,
      child.halfH * 2
    );

    if (child.hasChocolate) {
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(Math.round(child.x - 4), Math.round(child.y - child.halfH - 8), 8, 6);
    }

    ctx.textAlign = 'center';
    ctx.font = 'bold 12px monospace';
    if (isConfused) {
      ctx.fillStyle = '#1D1D1F';
      ctx.fillText('?', Math.round(child.x), Math.round(child.y - child.halfH - 12));
    } else if (isCrying) {
      ctx.fillStyle = '#FF3B30';
      ctx.fillText('!', Math.round(child.x), Math.round(child.y - child.halfH - 12));
    }
  }

  if (promptTarget) {
    const label = '[E] Steal';
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    const boxW = ctx.measureText(label).width + 12;
    const boxH = 18;
    const boxX = Math.round(promptTarget.x - boxW / 2);
    const boxY = Math.round(promptTarget.y - promptTarget.halfH - 30);

    ctx.fillStyle = '#1D1D1F';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#F5F5F7';
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, Math.round(promptTarget.x), boxY + 13);
    ctx.restore();
  }
}

function sanitizeWaypoints(waypoints, guardName) {
  const valid = waypoints.filter(([tx, ty]) => {
    const solid = isSolidTile(Math.floor(tx), Math.floor(ty));
    if (solid) console.warn(`[guards] Skipping solid waypoint (${tx}, ${ty}) for ${guardName}`);
    return !solid;
  });
  return valid.length > 0 ? valid : [[1.5, 1.5]];
}

function createGuards() {
  return [
    {
      name: GAME_CONFIG.chaserName,
      role: 'chaser',
      faceAngle: Math.PI,
      isSeeingPlayer: false,
      x: 17.5 * CELL_SIZE,
      y: 7.5 * CELL_SIZE,
      halfW: 14,
      halfH: 16,
      patrolSpeed: 91,
      chaseSpeed: 153,
      waypoints: sanitizeWaypoints(
        [[17.5,7.5],[14.5,9.5],[11.5,11.5],[12.5,7.5],[14.5,4.5],[17.5,2.5],[14.5,6.5]],
        GAME_CONFIG.chaserName
      ),
      wpIndex: 0,
      lastKnownPlayer: null,
      loseSightTimer: 0,
      color: '#1D1D1F',
    },
    {
      name: GAME_CONFIG.investigatorName,
      role: 'investigator',
      faceAngle: 0,
      isSeeingPlayer: false,
      x: 1.5 * CELL_SIZE,
      y: 6.5 * CELL_SIZE,
      halfW: 14,
      halfH: 16,
      patrolSpeed: 84,
      investigateSpeed: 138,
      waypoints: sanitizeWaypoints(
        [[1.5,6.5],[5.5,6.5],[5.5,3.5],[8.5,4.5],[5.5,9.5],[6.5,12.5],[2.5,10.5]],
        GAME_CONFIG.investigatorName
      ),
      wpIndex: 0,
      hotspotIndex: 0,
      color: '#3A3A3C',
    },
  ];
}

function hasLineOfSight(x1, y1, x2, y2, maxRange = Infinity) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRange) return false;

  if (dist<.01) return true;
  return traceGrid(x1,y1,Math.atan2(dy,dx),dist)>=dist-.01;
}

// Continuous grid raycast: rendering and detection share the exact same wall edges.
function traceGrid(x,y,angle,maxDistance) {
  const dx=Math.cos(angle),dy=Math.sin(angle), eps=1e-9;
  let tx=Math.floor(x/CELL_SIZE),ty=Math.floor(y/CELL_SIZE);
  const sx=dx>=0?1:-1,sy=dy>=0?1:-1;
  const ddx=Math.abs(dx)<eps?Infinity:CELL_SIZE/Math.abs(dx);
  const ddy=Math.abs(dy)<eps?Infinity:CELL_SIZE/Math.abs(dy);
  let nx=Math.abs(dx)<eps?Infinity:((sx>0?(tx+1)*CELL_SIZE:tx*CELL_SIZE)-x)/dx;
  let ny=Math.abs(dy)<eps?Infinity:((sy>0?(ty+1)*CELL_SIZE:ty*CELL_SIZE)-y)/dy;
  while(true){
    const d=Math.min(nx,ny);if(d>=maxDistance)return maxDistance;
    if(Math.abs(nx-ny)<eps){if(isSolidTile(tx+sx,ty)||isSolidTile(tx,ty+sy))return d;tx+=sx;ty+=sy;nx+=ddx;ny+=ddy;}
    else if(nx<ny){tx+=sx;nx+=ddx;}else{ty+=sy;ny+=ddy;}
    if(isSolidTile(tx,ty))return d;
  }
}

// Follow complete tile centres, avoiding clipping at furniture corners.
function moveToward(guard,targetX,targetY,speed,dt) {
 const sx=Math.floor(guard.x/CELL_SIZE),sy=Math.floor(guard.y/CELL_SIZE),tx=Math.floor(targetX/CELL_SIZE),ty=Math.floor(targetY/CELL_SIZE);
 let gx=targetX,gy=targetY;
 if(guard.pathStep && Math.hypot(guard.x-guard.pathStep[0],guard.y-guard.pathStep[1])<.5)guard.pathStep=null;
 if(!guard.pathStep && (sx!==tx||sy!==ty)){
  const cx=(sx+.5)*CELL_SIZE,cy=(sy+.5)*CELL_SIZE;
  if(Math.hypot(cx-guard.x,cy-guard.y)>1)guard.pathStep=[cx,cy];
  else {
   const key=(x,y)=>y*MAP_DATA[0].length+x,start=key(sx,sy),goal=key(tx,ty);
   let q=[[sx,sy]],head=0,prev=new Map([[start,null]]);
   while(head<q.length){let [x,y]=q[head++];if(key(x,y)===goal)break;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){let nx=x+dx,ny=y+dy,k=key(nx,ny);if(!isSolidTile(nx,ny)&&!prev.has(k)){prev.set(k,[x,y]);q.push([nx,ny]);}}}
   if(!prev.has(goal))return;
   let x=tx,y=ty;while(prev.get(key(x,y))&&key(...prev.get(key(x,y)))!==start){[x,y]=prev.get(key(x,y));}
   guard.pathStep=[(x+.5)*CELL_SIZE,(y+.5)*CELL_SIZE];
  }
 }
 if(guard.pathStep)[gx,gy]=guard.pathStep;
 const d=Math.hypot(gx-guard.x,gy-guard.y);if(d<.001)return;
 const desired=Math.atan2(gy-guard.y,gx-guard.x);
 const turn=Math.atan2(Math.sin(desired-guard.faceAngle),Math.cos(desired-guard.faceAngle));
 guard.faceAngle+=Math.sign(turn)*Math.min(Math.abs(turn),dt*12);
 const ox=guard.x,oy=guard.y;
 const step=Math.min(d,speed*dt), dx=(gx-guard.x)/d*step,dy=(gy-guard.y)/d*step;
 if(canMoveTo(guard.x+dx,guard.y,guard.halfW,guard.halfH))guard.x+=dx;
 if(canMoveTo(guard.x,guard.y+dy,guard.halfW,guard.halfH))guard.y+=dy;
 const moved=Math.hypot(guard.x-ox,guard.y-oy);guard.moving=moved>.01;guard.walkCycle=(guard.walkCycle||0)+moved*.16;
 if(moved<.001)guard.pathStep=null;
}

function syncHotspotsFromAlerts(state) {
  for (const alert of state.alerts) {
    if (alert.source !== 'cry') continue;
    const exists = state.hotspots.some(
      (h) => Math.hypot(h.x - alert.x, h.y - alert.y) < CELL_SIZE * 1.5
    );
    if (!exists) {
      state.hotspots.push({ x: alert.x, y: alert.y, age: 0 });
      if (state.hotspots.length > GAME_CONFIG.maxHotspots) state.hotspots.shift();
    }
  }
}

function stepPatrol(guard, speed, dt) {
  if (!guard.waypoints || guard.waypoints.length === 0) return;
  const [wx, wy] = guard.waypoints[guard.wpIndex % guard.waypoints.length];
  const tx = wx * CELL_SIZE;
  const ty = wy * CELL_SIZE;
  if (Math.hypot(tx - guard.x, ty - guard.y) < 12) {
    guard.wpIndex = (guard.wpIndex + 1) % guard.waypoints.length;
  } else {
    moveToward(guard, tx, ty, speed, dt);
  }
}

function findNearestAlert(alerts, guard, predicate = null) {
  let best = null;
  let bestDist = Infinity;
  for (const a of alerts) {
    if (predicate && !predicate(a)) continue;
    const d = Math.hypot(a.x - guard.x, a.y - guard.y);
    if (d <= a.radius && d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  return best;
}

const VISION_HALF_ANGLE = Math.PI * 55 / 180;

function guardVisionRange(guard, phase) {
  return (guard.role === 'chaser' ? 235 : 205) + phase * 11;
}

function guardVisionActive(guard, phase) {
  return phase >= (guard.role === 'chaser' ? 0 : 1);
}

function guardCanSee(guard, player, phase) {
  if (!guardVisionActive(guard, phase)) return false;
  // Sample the visible player footprint rather than just its centre.
  return [[0,0],[-9,0],[9,0],[0,-9],[0,9]].some(([ox,oy])=>{
    const x=player.x+ox,y=player.y+oy;
    const angle=Math.atan2(y-guard.y,x-guard.x)-guard.faceAngle;
    const delta=Math.atan2(Math.sin(angle),Math.cos(angle));
    return Math.abs(delta)<=VISION_HALF_ANGLE && hasLineOfSight(guard.x,guard.y,x,y,guardVisionRange(guard,phase));
  });
}

function visionRayLength(guard, angle, maxDistance) {
  return traceGrid(guard.x,guard.y,angle,maxDistance);
}

function drawVisionCones(ctx, guards, state) {
  for (const guard of guards) {
    const active = guardVisionActive(guard, state.phase);
    const alert = active && !!guard.confirmedDetection;
    const warning=active&&(guard.detection||0)>0;
    const amber=guard.role==='chaser';
    const range = guardVisionRange(guard, state.phase);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(guard.x, guard.y);
    for (let i = 0; i <= 100; i++) {
      const angle = guard.faceAngle - VISION_HALF_ANGLE + i / 100 * VISION_HALF_ANGLE * 2;
      const d = visionRayLength(guard, angle, range);
      ctx.lineTo(guard.x + Math.cos(angle) * d, guard.y + Math.sin(angle) * d);
    }
    ctx.closePath();
    ctx.fillStyle = alert ? 'rgba(228,67,78,0.29)' : warning ? 'rgba(255,175,94,0.24)' : active ? (amber?'rgba(249,213,130,0.23)':'rgba(230,166,197,0.22)') : 'rgba(249,213,130,0.055)';
    ctx.strokeStyle = alert ? 'rgba(255,118,117,0.85)' : active ? (amber?'rgba(255,226,166,0.8)':'rgba(255,188,220,0.8)') : 'rgba(255,226,166,0.18)';
    ctx.lineWidth = 1;
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
}

function updateGuards(guards, player, dt, state) {
  syncHotspotsFromAlerts(state);
  state.suspicion=Math.max(0,state.suspicion-dt*.85);
  const phase=state.phase??0;
  // Share only verified sightings, never the player's invisible live position.
  for(const guard of guards){
    guard.moving=false;
    const sees=guardCanSee(guard,player,phase);
    guard.inVision=sees;
    guard.detection=Math.max(0,Math.min(1,(guard.detection||0)+(sees?dt*(2.7+state.suspicion*.012):-dt*.9)));
    if(guard.detection>=1)guard.confirmedDetection=true;
    if(guard.detection<=0)guard.confirmedDetection=false;
    guard.isSeeingPlayer=sees&&!!guard.confirmedDetection;
    if(sees)state.suspicion=Math.min(100,state.suspicion+dt*8);
    if(guard.isSeeingPlayer){
      guard.lastKnownPlayer={x:player.x,y:player.y};
      guard.loseSightTimer=GAME_CONFIG.zachMemorySec;
      state.teamIntel={x:player.x,y:player.y,source:guard.name,ttl:4};
    }else{
      guard.loseSightTimer=Math.max(0,(guard.loseSightTimer||0)-dt);
      if(!guard.loseSightTimer)guard.lastKnownPlayer=null;
    }
  }
  state.threat=guards.some(g=>g.confirmedDetection||g.loseSightTimer>0)?'chase':guards.some(g=>g.detection>0)?'warning':'clear';
  for(const guard of guards){
    const active=guardVisionActive(guard,phase);
    const chaseSpeed=(guard.chaseSpeed||guard.investigateSpeed)*(1+phase*.035);
    const patrolSpeed=guard.patrolSpeed*(1+phase*.055);
    const alert=active?findNearestAlert(state.alerts,guard):null;
    const bait=active?findNearestAlert(state.alerts,guard,a=>a.source==='distraction'):null;
    let target=null,speed=patrolSpeed;
    if(guard.isSeeingPlayer){target=player;speed=chaseSpeed;guard.mode='chase';}
    else if(guard.inVision){const angle=Math.atan2(player.y-guard.y,player.x-guard.x);const delta=Math.atan2(Math.sin(angle-guard.faceAngle),Math.cos(angle-guard.faceAngle));guard.faceAngle+=Math.sign(delta)*Math.min(Math.abs(delta),dt*9);guard.mode='suspect';}
    else if(bait){target=bait;speed=chaseSpeed*.82;guard.mode='investigate';}
    else if(active&&guard.lastKnownPlayer){
      target=guard.lastKnownPlayer;speed=chaseSpeed*.90;guard.mode='search';
      if(Math.hypot(guard.x-target.x,guard.y-target.y)<15){guard.faceAngle+=dt*3;target=null;}
    }else if(active&&state.teamIntel&&state.teamIntel.source!==guard.name){
      target=state.teamIntel;speed=chaseSpeed*.92;guard.mode='assist';
      if(Math.hypot(guard.x-target.x,guard.y-target.y)<16){guard.faceAngle+=dt*2;target=null;}
    }else if(alert){target=alert;speed=chaseSpeed*.85;guard.mode='investigate';}
    else if(active&&phase>=4&&guard.role==='investigator'&&state.stolenCount>=GAME_CONFIG.targetChocolate){
      target={x:11.5*CELL_SIZE,y:12.5*CELL_SIZE};speed=patrolSpeed;guard.mode='block';
      if(Math.hypot(guard.x-target.x,guard.y-target.y)<12){guard.faceAngle=-Math.PI/2;target=null;}
    }else if(active&&guard.role==='investigator'&&state.hotspots.length&&phase>=2){
      target=state.hotspots[guard.hotspotIndex%state.hotspots.length];
      if(Math.hypot(guard.x-target.x,guard.y-target.y)<18){guard.hotspotIndex=(guard.hotspotIndex+1)%state.hotspots.length;target=null;}
      speed=chaseSpeed*.72;guard.mode='search';
    }else {guard.mode='patrol';stepPatrol(guard,patrolSpeed,dt);}
    if(target)moveToward(guard,target.x,target.y,speed,dt);
    if(active&&Math.hypot(player.x-guard.x,player.y-guard.y)<=GAME_CONFIG.catchRadius&&hasLineOfSight(guard.x,guard.y,player.x,player.y)){
      state.status='gameover';state.endReason='caught';state.caughtBy=guard.name;return;
    }
  }
}

function drawGuards(ctx, guards) {
  for (const guard of guards) {
    ctx.fillStyle = guard.color;
    ctx.fillRect(
      Math.round(guard.x - guard.halfW),
      Math.round(guard.y - guard.halfH),
      guard.halfW * 2,
      guard.halfH * 2
    );
  }
}

function buildNewspaperEdition(state) {
  return { headline: state.endReason === 'escaped' ? 'You escaped with ' + state.stolenCount + ' chocolate' + (state.stolenCount===1?'!':'s!') : state.endReason === 'timeout' ? "Time's up!" : (state.caughtBy || 'A guard') + ' caught you!', subhead:'', body:'' };
}

function warnMissingIds(ids) {
  const keys = [
    'canvas', 'hud', 'menuOverlay', 'pauseOverlay', 'gameOverOverlay',
    'startBtn', 'pauseBtn', 'resumeBtn', 'muteBtn',
    'hudTime', 'hudPhase', 'hudStolen', 'hudScore', 'hudCombo', 'hudSuspicion', 'hudCooldown',
    'paperHeadline', 'paperSubhead', 'paperBody', 'paperHotspots',
  ];
  const missing = keys.filter((k) => !document.getElementById(ids[k]));
  if (missing.length > 0) {
    console.warn('[MihiTown] Missing DOM IDs (check DOM_IDS):', missing.map((k) => `${k} -> #${ids[k]}`));
  }
}

function createUI({ onStart, onTogglePause, onRestart, onToggleMute }, ids = DOM_IDS) {
  const hud = document.getElementById(ids.hud);
  const menuOverlay = document.getElementById(ids.menuOverlay);
  const pauseOverlay = document.getElementById(ids.pauseOverlay);
  const gameOverOverlay = document.getElementById(ids.gameOverOverlay);
  const muteBtn = document.getElementById(ids.muteBtn);

  const els = {
    time: document.getElementById(ids.hudTime),
    phase: document.getElementById(ids.hudPhase),
    stolen: document.getElementById(ids.hudStolen),
    score: document.getElementById(ids.hudScore),
    combo: document.getElementById(ids.hudCombo),
    suspicion: document.getElementById(ids.hudSuspicion),
    cooldown: document.getElementById(ids.hudCooldown),
    headline: document.getElementById(ids.paperHeadline),
    subhead: document.getElementById(ids.paperSubhead),
    body: document.getElementById(ids.paperBody),
    hotspots: document.getElementById(ids.paperHotspots),
  };

  document.getElementById(ids.startBtn)?.addEventListener('click', () => onStart?.());
  document.getElementById(ids.pauseBtn)?.addEventListener('click', () => onTogglePause?.());
  document.getElementById(ids.resumeBtn)?.addEventListener('click', () => onTogglePause?.());
  muteBtn?.addEventListener('click', () => onToggleMute?.());
  document.querySelectorAll(ids.restartSelector).forEach((btn) =>
    btn.addEventListener('click', () => onRestart?.())
  );

  let lastKey = '';

  return {
    resetCache() {
      lastKey = '';
    },
    render(state, isMuted = false) {
      const key = [
        state.status, state.endReason, Math.ceil(state.timeLeft), state.phase,
        state.stolenCount, state.score, state.combo, Math.round(state.suspicion),
        state.distractionCooldown.toFixed(1), state.caughtBy, state.hotspots.length, state.threat, Math.round(state.stamina*100),
        isMuted ? 1 : 0,
      ].join('|');
      if (key === lastKey) return;
      lastKey = key;

      if (els.time) els.time.textContent = `${Math.ceil(state.timeLeft)}s`;
      if (els.phase) els.phase.textContent = state.threat==='chase'?'CHASE — break line of sight':state.threat==='warning'?'SPOTTED — get behind cover':state.stolenCount>=GAME_CONFIG.targetChocolate?'EXIT OPEN — escape!':(['Zach is patrolling','Both guards are watching','Search intensifies','High alert','Exit is watched','Lockdown'][state.phase]);
      if(els.phase)els.phase.setAttribute('data-threat',state.threat);
      document.getElementById('stage')?.setAttribute('data-threat',state.threat);
      document.getElementById('hudTime')?.setAttribute('data-urgent',String(state.timeLeft<=15));
      const staminaFill=document.getElementById('staminaFill');if(staminaFill)staminaFill.style.width=Math.round(state.stamina*100)+'%';
      const staminaText=document.getElementById('staminaText');if(staminaText)staminaText.textContent=state.sprintExhausted?'Recovering':Math.round(state.stamina*100)+'%';
      if (els.stolen) els.stolen.textContent = String(state.stolenCount);
      if (els.score) els.score.textContent = String(state.score);
      if (els.combo) els.combo.textContent = state.combo > 1 ? `x${state.combo}` : 'x1';
      if (els.suspicion) els.suspicion.textContent = `${Math.round(state.suspicion)}%`;
      const timeFill=document.getElementById('timeFill');
      const suspicionFill=document.getElementById('suspicionFill');
      if(timeFill)timeFill.style.width=`${Math.max(0,state.timeLeft/GAME_CONFIG.durationSec*100)}%`;
      if(suspicionFill)suspicionFill.style.width=`${state.suspicion}%`;
      if (els.cooldown) {
        els.cooldown.textContent = state.distractionCooldown > 0
          ? `Distract · ${state.distractionCooldown.toFixed(1)}s`
          : 'Distract [Space]';
      }
      if (muteBtn) {
        muteBtn.textContent = isMuted ? 'Unmute' : 'Mute';
        muteBtn.setAttribute('aria-pressed', String(isMuted));
      }

      hud?.classList.toggle(ids.hiddenClass, state.status === 'menu');
      menuOverlay?.classList.toggle(ids.hiddenClass, state.status !== 'menu');
      pauseOverlay?.classList.toggle(ids.hiddenClass, state.status !== 'paused');
      gameOverOverlay?.classList.toggle(ids.hiddenClass, state.status !== 'gameover');

      if (state.status === 'gameover') {
        const paper = buildNewspaperEdition(state);
        const pic=document.getElementById('resultSprite');if(pic)pic.src='assets/characters/'+(state.caughtBy==='Zach'?'zach':state.caughtBy==='Meghana'?'meghana':'mihi')+'.png';
        if (els.headline) els.headline.textContent = paper.headline;
        if (els.subhead) els.subhead.textContent = paper.subhead;
        if (els.body) els.body.textContent = paper.body;
        if (els.hotspots) els.hotspots.textContent = "";
      }
    },
  };
}

function findSafeSpawn() { return {x: 9.5 * CELL_SIZE, y: 12.5 * CELL_SIZE}; }

function bootGame() {
  warnMissingIds(DOM_IDS);

  const canvas = document.getElementById(DOM_IDS.canvas);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  canvas.width = MAP_DATA[0].length * CELL_SIZE;
  canvas.height = MAP_DATA.length * CELL_SIZE;
  ctx.imageSmoothingEnabled = false;

  const audio = createAudio();
  let state = createInitialState();
  let spawn = findSafeSpawn(MAP_DATA);
  let player = createPlayer(spawn.x, spawn.y);
  let children = createChildren(12);
  let guards = createGuards();
  let prevStatus = state.status;
  const keys = new Set();
  let lastTime = performance.now();

  function resetWorld(nextStatus = 'playing') {
    state = createInitialState();
    spawn = findSafeSpawn(MAP_DATA);
    player = createPlayer(spawn.x, spawn.y);
    children = createChildren(12);
    guards = createGuards();
    prevStatus = 'menu';
    keys.clear();
    state.status = nextStatus;
    lastTime = performance.now();
    audio.startRun(true);
    ui.resetCache();
    ui.render(state, audio.isMuted());
  }

  function onStart() {
    if (state.status === 'menu') {
      state.status = 'playing';
      lastTime = performance.now();
      audio.startRun();
      ui.render(state, audio.isMuted());
    }
  }

  function onTogglePause() {
    if (state.status === 'playing') {
      state.status = 'paused';
      audio.pauseRun();
      keys.clear();
      ui.render(state, audio.isMuted());
    } else if (state.status === 'paused') {
      state.status = 'playing';
      audio.startRun();
      lastTime = performance.now();
      ui.render(state, audio.isMuted());
    }
  }

  function onRestart() {
    resetWorld('playing');
  }

  function onToggleMute() {
    audio.setMuted(!audio.isMuted());
    ui.render(state, audio.isMuted());
  }

  const ui = createUI({ onStart, onTogglePause, onRestart, onToggleMute }, DOM_IDS);

  window.addEventListener('keydown', (e) => {
    if (!e.key) return;
    const isButtonFocus = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON';
    const key = e.key.toLowerCase();

    if (key === 'escape' && (state.status === 'playing' || state.status === 'paused')) {
      e.preventDefault();
      onTogglePause();
      return;
    }
    if(key==='r'&&!e.repeat&&(state.status==='gameover'||state.status==='paused')){e.preventDefault();onRestart();return;}
    if(key==='enter'&&!e.repeat&&state.status==='menu'){e.preventDefault();onStart();return;}
    if (key === 'm' && !e.repeat) {
      e.preventDefault();
      onToggleMute();
      return;
    }
    if (
      state.status === 'playing' &&
      (key === ' ' || key === 'arrowup' || key === 'arrowdown' || key === 'arrowleft' || key === 'arrowright')
    ) {
      e.preventDefault();
      if (key === ' ' && isButtonFocus) {
        e.target.blur();
      }
    }
    keys.add(key);
  });

  for(const btn of document.querySelectorAll('[data-key]')){
    const key=btn.dataset.key;
    btn.addEventListener('pointerdown',e=>{if(state.status!=='playing')return;e.preventDefault();btn.setPointerCapture(e.pointerId);keys.add(key);});
    const release=()=>keys.delete(key);
    btn.addEventListener('pointerup',release);btn.addEventListener('pointercancel',release);btn.addEventListener('lostpointercapture',release);
  }

  window.addEventListener('keyup', (e) => {
    if (!e.key) return;
    keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => {keys.clear();if(state.status==='playing')onTogglePause();});

  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    if (state.status === 'playing') {
      audio.tick(dt);
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      if (state.timeLeft === 0) {
        state.status = 'gameover';
        state.endReason = 'timeout';
      }

      if(state.status === "playing") {
      updateAlerts(state, dt);
      updatePlayer(player, keys, dt, state, audio);
      updateChildren(children, player, keys, dt, state, audio);
      const oldThreat=state.threat;
      if (state.status === 'playing') updateGuards(guards, player, dt, state);
      if(oldThreat==='clear'&&state.threat!=='clear')audio.playWarning();
      if (state.status === 'playing') {
        if (canEscape(player,state)) {
          state.status = 'gameover';
          state.endReason = 'escaped';
        }
      }
    }

    }

    if (state.status === 'gameover' && prevStatus !== 'gameover') {
      if (state.endReason === 'escaped') audio.playEscape();
      else audio.playCaught();
    }
    prevStatus = state.status;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap(ctx);
    drawVisionCones(ctx, guards, state);
    if(typeof drawScene==='function') drawScene(ctx,children,guards,player,state);
    else {drawChildren(ctx, children, player);drawGuards(ctx, guards);drawPlayer(ctx, player, state);}

    ui.render(state, audio.isMuted());
    requestAnimationFrame(gameLoop);
  }

  ui.render(state, audio.isMuted());
  requestAnimationFrame(gameLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootGame, { once: true });
} else {
  bootGame();
}


