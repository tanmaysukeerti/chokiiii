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
  hotspotMaxAgeSec: 25,
  distractionCooldownSec: 6,
  distractionRadius: 240,
  distractionTtlSec: 3.5,
  stealRadius: 54,
  confuseDurationSec: 0.8,
  cryDurationSec: 4.0,
  cryAlertRadius: 200,
  cryAlertTtlSec: 3.0,
  comboWindowSec: 4.0,
  catchRadius: 26,
  zachSightRange: 230,
  zachMemorySec: 2.0,
  maxHotspots: 5,
  playerName: 'Mihi',
  chaserName: 'Zach',
  investigatorName: 'Meghana',
});

const CELL_SIZE = GAME_CONFIG.tileSize * GAME_CONFIG.scale; // 48px on screen

// 0 = floor, 1 = wall, 2 = table/furniture (solid), 3 = exit door (walkable)
const MAP_DATA = [
  [1, 1, 1, 1, 1, 1, 1, 3, 3, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 1],
  [1, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

const PHASE_LABELS = [
  'Calm Entry',
  'Early Thefts',
  `${GAME_CONFIG.chaserName} Investigates`,
  `${GAME_CONFIG.investigatorName} Searches`,
  'Active Patrol',
  'Party Lockdown',
];

function getPartyPhase(timeLeft) {
  const elapsed = GAME_CONFIG.durationSec - timeLeft;
  if (elapsed < 15) return 0;
  if (elapsed < 30) return 1;
  if (elapsed < 45) return 2;
  if (elapsed < 60) return 3;
  if (elapsed < 75) return 4;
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

  return (
    !isSolidTile(left, top) &&
    !isSolidTile(right, top) &&
    !isSolidTile(left, bottom) &&
    !isSolidTile(right, bottom)
  );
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
    playSteal() {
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
      tone(440, 440, 0.09, 'square', 0.06, 0);
      tone(554, 554, 0.09, 'square', 0.06, 0.09);
      tone(659, 659, 0.09, 'square', 0.06, 0.18);
      tone(880, 988, 0.22, 'triangle', 0.08, 0.27);
    },
    playCaught() {
      tone(420, 260, 0.14, 'sawtooth', 0.07, 0);
      tone(290, 140, 0.18, 'sawtooth', 0.07, 0.12);
      tone(150, 75, 0.28, 'square', 0.06, 0.26);
    },
    setMuted(value) {
      muted = Boolean(value);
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
  };
}

function getPlayerHalfExtents(player, state) {
  const extraVisualWidth = Math.min(state.stolenCount * 2, 28);
  const visualWidth = player.baseWidth + extraVisualWidth;
  const collisionWidth = Math.min(player.baseWidth + state.stolenCount, 34);

  return {
    visualWidth,
    halfW: collisionWidth / 2,
    halfH: player.height / 2,
  };
}

function getWeightSpeedMultiplier(stolenCount) {
  return Math.max(0.72, 1 - stolenCount * 0.025);
}

function updatePlayer(player, keys, dt, state, audio) {
  state.distractionCooldown = Math.max(0, state.distractionCooldown - dt);

  const spaceDown = keys.has(' ');
  if (spaceDown && !player.spaceWasDown && state.distractionCooldown === 0) {
    pushAlert(
      state,
      player.x,
      player.y,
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

  const sprinting = keys.has('shift');
  const currentSpeed =
    player.speed *
    getWeightSpeedMultiplier(state.stolenCount) *
    (sprinting ? player.sprintMultiplier : 1);

  const stepX = dx * currentSpeed * dt;
  const stepY = dy * currentSpeed * dt;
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
  const spawns = [
    [2.5, 1.5],
    [7.5, 1.5],
    [5.5, 6.5],
    [12.5, 8.5],
  ];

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
        child.x = nextX;
        child.y = nextY;
      } else {
        child.dirX *= -1;
        child.dirY *= -1;
      }
    }

    const dist = Math.hypot(player.x - child.x, player.y - child.y);
    if (child.hasChocolate && child.confuseTimer === 0 && dist <= nearestDist) {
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
      state.suspicion = Math.min(100, state.suspicion + 18);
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
      x: 13.5 * CELL_SIZE,
      y: 1.5 * CELL_SIZE,
      halfW: 14,
      halfH: 16,
      patrolSpeed: 76,
      chaseSpeed: 136,
      waypoints: sanitizeWaypoints(
        [[13.5, 1.5], [13.5, 6.5], [8.5, 6.5], [8.5, 1.5]],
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
      x: 1.5 * CELL_SIZE,
      y: 8.5 * CELL_SIZE,
      halfW: 14,
      halfH: 16,
      patrolSpeed: 68,
      investigateSpeed: 108,
      waypoints: sanitizeWaypoints(
        [[1.5, 8.5], [6.5, 8.5], [6.5, 4.5], [1.5, 4.5]],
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

  const steps = Math.ceil(dist / 12);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.floor((x1 + dx * t) / CELL_SIZE);
    const ty = Math.floor((y1 + dy * t) / CELL_SIZE);
    if (isSolidTile(tx, ty)) return false;
  }
  return true;
}

function moveToward(guard, targetX, targetY, speed, dt) {
  const angle = Math.atan2(targetY - guard.y, targetX - guard.x);
  const stepX = Math.cos(angle) * speed * dt;
  const stepY = Math.sin(angle) * speed * dt;
  if (canMoveTo(guard.x + stepX, guard.y, guard.halfW, guard.halfH)) guard.x += stepX;
  if (canMoveTo(guard.x, guard.y + stepY, guard.halfW, guard.halfH)) guard.y += stepY;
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

function updateGuards(guards, player, dt, state) {
  syncHotspotsFromAlerts(state);
  const phase = state.phase ?? 0;

  for (const guard of guards) {
    if (guard.role === 'chaser') {
      const sightRange = GAME_CONFIG.zachSightRange + phase * 22;
      const canSee =
        phase >= 2 && hasLineOfSight(guard.x, guard.y, player.x, player.y, sightRange);

      if (canSee) {
        guard.lastKnownPlayer = { x: player.x, y: player.y };
        guard.loseSightTimer = GAME_CONFIG.zachMemorySec;
      } else if (guard.loseSightTimer > 0) {
        guard.loseSightTimer = Math.max(0, guard.loseSightTimer - dt);
        if (guard.loseSightTimer === 0) guard.lastKnownPlayer = null;
      }

      const boost = 1 + Math.max(0, phase - 2) * 0.06;
      if (canSee) {
        moveToward(guard, player.x, player.y, guard.chaseSpeed * boost, dt);
      } else if (guard.lastKnownPlayer) {
        const d = Math.hypot(
          guard.lastKnownPlayer.x - guard.x,
          guard.lastKnownPlayer.y - guard.y
        );
        if (d <= 12) guard.lastKnownPlayer = null;
        else moveToward(guard, guard.lastKnownPlayer.x, guard.lastKnownPlayer.y, guard.chaseSpeed * 0.9, dt);
      } else {
        const alert = phase >= 2 ? findNearestAlert(state.alerts, guard) : null;
        if (alert) moveToward(guard, alert.x, alert.y, guard.chaseSpeed * 0.85, dt);
        else stepPatrol(guard, guard.patrolSpeed * boost, dt);
      }
    } else {
      const boost = 1 + Math.max(0, phase - 3) * 0.05;
      const cryAlert =
        phase >= 3
          ? findNearestAlert(state.alerts, guard, (a) => a.source === 'cry')
          : null;

      if (cryAlert) {
        moveToward(guard, cryAlert.x, cryAlert.y, guard.investigateSpeed * boost, dt);
      } else if (phase >= 3 && state.hotspots.length > 0) {
        const target = state.hotspots[guard.hotspotIndex % state.hotspots.length];
        if (Math.hypot(target.x - guard.x, target.y - guard.y) < 18) {
          guard.hotspotIndex = (guard.hotspotIndex + 1) % state.hotspots.length;
        } else {
          moveToward(guard, target.x, target.y, guard.investigateSpeed * boost, dt);
        }
      } else {
        stepPatrol(guard, guard.patrolSpeed * boost, dt);
      }
    }

    if (Math.hypot(player.x - guard.x, player.y - guard.y) <= GAME_CONFIG.catchRadius) {
      state.status = 'gameover';
      state.endReason = 'caught';
      state.caughtBy = guard.name;
      return;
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
  const count = state.stolenCount;
  const score = state.score;
  const who = state.caughtBy || 'Party Security';

  if (state.endReason === 'escaped') {
    return {
      headline:
        count >= 8
          ? 'CHOCOLATE KINGPIN VANISHES INTO THE NIGHT'
          : 'LOCAL FUGITIVE SLIPS OUT WITH THE LOOT',
      subhead: `${GAME_CONFIG.playerName} escaped with ${count} chocolate${count === 1 ? '' : 's'} and a ${score}-point haul.`,
      body: `Witnesses report a suspiciously wide silhouette waddling past the front gate. ${GAME_CONFIG.chaserName} and ${GAME_CONFIG.investigatorName} remain on high alert.`,
    };
  }
  if (state.endReason === 'timeout') {
    return {
      headline: `LOCKDOWN SIRENS TRAP ${GAME_CONFIG.playerName.toUpperCase()} AT THE CAKE TABLE`,
      subhead: `Clock expired with ${count} chocolate${count === 1 ? '' : 's'} stolen (${score} pts).`,
      body: `${state.hotspots.length} theft zones are now under forensic frosting review.`,
    };
  }
  return {
    headline: `${who.toUpperCase()} TACKLES ${GAME_CONFIG.playerName.toUpperCase()} IN FROSTING BUST`,
    subhead: `Apprehended with ${count} chocolate${count === 1 ? '' : 's'} and ${score} pts.`,
    body: `Children are still crying in the hallway while ${who} confiscates the evidence.`,
  };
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
        state.distractionCooldown.toFixed(1), state.caughtBy, state.hotspots.length,
        isMuted ? 1 : 0,
      ].join('|');
      if (key === lastKey) return;
      lastKey = key;

      if (els.time) els.time.textContent = `${Math.ceil(state.timeLeft)}s`;
      if (els.phase) els.phase.textContent = PHASE_LABELS[state.phase] ?? 'Chaos';
      if (els.stolen) els.stolen.textContent = String(state.stolenCount);
      if (els.score) els.score.textContent = String(state.score);
      if (els.combo) els.combo.textContent = state.combo > 1 ? `x${state.combo}` : 'x1';
      if (els.suspicion) els.suspicion.textContent = `${Math.round(state.suspicion)}%`;
      if (els.cooldown) {
        els.cooldown.textContent = state.distractionCooldown > 0
          ? `${state.distractionCooldown.toFixed(1)}s`
          : 'Ready [Space]';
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
        if (els.headline) els.headline.textContent = paper.headline;
        if (els.subhead) els.subhead.textContent = paper.subhead;
        if (els.body) els.body.textContent = paper.body;
        if (els.hotspots) els.hotspots.textContent = `Hotspots logged: ${state.hotspots.length}`;
      }
    },
  };
}

function findSafeSpawn(mapData) {
  for (let row = 0; row < mapData.length; row++) {
    for (let col = 0; col < mapData[row].length; col++) {
      if (mapData[row][col] === 0) {
        return { x: (col + 0.5) * CELL_SIZE, y: (row + 0.5) * CELL_SIZE };
      }
    }
  }
  return { x: CELL_SIZE * 1.5, y: CELL_SIZE * 1.5 };
}

function bootGame() {
  warnMissingIds(DOM_IDS);

  const canvas = document.getElementById(DOM_IDS.canvas);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  canvas.width = MAP_DATA[0].length * CELL_SIZE;
  canvas.height = MAP_DATA.length * CELL_SIZE;

  const audio = createAudio();
  let state = createInitialState();
  let spawn = findSafeSpawn(MAP_DATA);
  let player = createPlayer(spawn.x, spawn.y);
  let children = createChildren(4);
  let guards = createGuards();
  let prevStatus = state.status;
  const keys = new Set();
  let lastTime = performance.now();

  function resetWorld(nextStatus = 'playing') {
    state = createInitialState();
    spawn = findSafeSpawn(MAP_DATA);
    player = createPlayer(spawn.x, spawn.y);
    children = createChildren(4);
    guards = createGuards();
    prevStatus = 'menu';
    keys.clear();
    state.status = nextStatus;
    lastTime = performance.now();
    ui.resetCache();
    ui.render(state, audio.isMuted());
  }

  function onStart() {
    if (state.status === 'menu') {
      state.status = 'playing';
      lastTime = performance.now();
      ui.render(state, audio.isMuted());
    }
  }

  function onTogglePause() {
    if (state.status === 'playing') {
      state.status = 'paused';
      keys.clear();
      ui.render(state, audio.isMuted());
    } else if (state.status === 'paused') {
      state.status = 'playing';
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
        return;
      }
    }
    keys.add(key);
  });

  window.addEventListener('keyup', (e) => {
    if (!e.key) return;
    keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    if (state.status === 'playing') {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      if (state.timeLeft === 0) {
        state.status = 'gameover';
        state.endReason = 'timeout';
      }

      updateAlerts(state, dt);
      updatePlayer(player, keys, dt, state, audio);
      updateChildren(children, player, keys, dt, state, audio);
      if (state.status === 'playing') updateGuards(guards, player, dt, state);
      if (state.status === 'playing') {
        const { halfW, halfH } = getPlayerHalfExtents(player, state);
        if (state.stolenCount > 0 && isPlayerAtExit(player.x, player.y, halfW, halfH)) {
          state.status = 'gameover';
          state.endReason = 'escaped';
        }
      }
    }

    if (state.status === 'gameover' && prevStatus !== 'gameover') {
      if (state.endReason === 'escaped') audio.playEscape();
      else if (state.endReason === 'caught') audio.playCaught();
    }
    prevStatus = state.status;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap(ctx);
    drawChildren(ctx, children, player);
    drawGuards(ctx, guards);
    drawPlayer(ctx, player, state);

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