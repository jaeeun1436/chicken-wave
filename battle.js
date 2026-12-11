'use strict';

/* ================= 전투 상태 ================= */
  const B = { w: 0, h: 0 };

  const battle = {
    running: false, paused: false, over: false, cleared: false,
    wave: 1, isBoss: false, timer: 0, limit: 0, time: 0,
    enemies: [], allies: [], bullets: [], particles: [], texts: [],
    boss: null, kills: 0, goldEarned: 0, shake: 0, saveT: 10,
    decor: [], hurtVignette: 0, awaitBox: false, spawnT: 0.6
  };

  const player = {
    x: 0, y: 0, r: 20, hp: 100, maxHp: 100,
    faceX: 1, faceY: 0, moveX: 0, moveY: 0, kx: 0, ky: 0,
    atkCd: 0, swingT: 0, swingDir: 0, inv: 0, hurtFlash: 0, target: null
  };

  const ENEMY_TYPES = [
    { id: 'red', name: '빨강 슬라임', color: '#ff5b5b', dark: '#a81f1f', hp: 16, dmg: 6, speed: 54, r: 20, xp: 1 },
    { id: 'yellow', name: '노랑 슬라임', color: '#ffd93b', dark: '#b78e00', hp: 11, dmg: 5, speed: 80, r: 17, xp: 1 },
    { id: 'blue', name: '파랑 슬라임', color: '#4aa8ff', dark: '#1d63a8', hp: 30, dmg: 9, speed: 46, r: 24, xp: 2 },
    { id: 'green', name: '초록 슬라임', color: '#57d97a', dark: '#248a45', hp: 22, dmg: 7, speed: 62, r: 21, xp: 2 }
  ];

  const BOSS_LIST = [
    { name: '여우', emoji: '🦊', hp: 420, r: 42 },
    { name: '매', emoji: '🦅', hp: 650, r: 46 },
    { name: '거대한 여우', emoji: '🦊', hp: 1000, r: 62 },
    { name: '거대 슬라임', emoji: '🟢', hp: 1400, r: 70 }
  ];

  let keys = new Set();
  let attackHeld = false;
  let pointerDown = false;
  let hudT = 0;

  /* ================= 캔버스 ================= */
  function prepCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function resizeBattle() {
    const c = $('waveCanvas');
    if (!c) return { w: B.w, h: B.h };
    const size = prepCanvas(c);
    B.w = size.w; B.h = size.h;
    if (B.w <= 0 || B.h <= 0) return size;
    player.x = clamp(player.x, 30, B.w - 30);
    player.y = clamp(player.y, 80, B.h - 50);
    if (battle.boss && !battle.boss.dead) {
      battle.boss.x = clamp(battle.boss.x, 50, B.w - 50);
      battle.boss.y = clamp(battle.boss.y, 90, B.h - 80);
    }
    battle.decor = makeDecor(B.w, B.h, battle.wave);
    return size;
  }

  function resizeVillage() {
    const c = $('villageCanvas');
    if (c) prepCanvas(c);
  }

  function makeDecor(w, h, seed) {
    const rnd = mulberry32((seed || 1) * 7919 + 13);
    const arr = [];
    for (let i = 0; i < 34; i++) {
      arr.push({
        x: rnd() * w,
        y: rnd() * h,
        t: rnd() < 0.28 ? 'flower' : 'grass',
        s: 0.6 + rnd() * 0.9,
        c: rnd() < 0.5 ? '#ffd6e7' : '#fff6b0'
      });
    }
    return arr;
  }

  /* ================= 웨이브 시작 ================= */
  function startWave() {
    if (!S) { renderFiles(); setScreen('fileScreen'); return; }
    closeModal();
    Sound.resume();

    battle.wave = S.wave;
    battle.isBoss = S.wave % 10 === 0;
    battle.limit = battle.isBoss ? 180 : (S.wave <= 9 ? 25 : S.wave <= 19 ? 40 : 55);
    battle.timer = battle.limit;
    battle.time = 0;
    battle.enemies = [];
    battle.bullets = [];
    battle.allies = [];
    battle.particles = [];
    battle.texts = [];
    battle.kills = 0;
    battle.goldEarned = 0;
    battle.shake = 0;
    battle.hurtVignette = 0;
    battle.over = false;
    battle.cleared = false;
    battle.awaitBox = false;
    battle.paused = false;
    battle.running = true;
    battle.saveT = 10;
    battle.spawnT = 0.6;

    setScreen('waveScreen');
    resizeBattle();

    player.maxHp = maxHp();
    player.hp = player.maxHp;
    player.x = B.w / 2;
    player.y = B.h * 0.72;
    player.kx = 0; player.ky = 0;
    player.atkCd = 0; player.swingT = 0;
    player.inv = 1.2; player.hurtFlash = 0;
    player.target = null;
    player.faceX = 1; player.faceY = 0;

    toggleAttackBtn(true);
    const hint = $('controlHint');
    hint.style.animation = 'none';
    void hint.offsetWidth;
    hint.style.animation = '';

    battle.boss = battle.isBoss ? makeBoss(S.wave) : null;
    updateBossBar();
    spawnAllies();
    hudT = 0;
    updateHud(0.2);

    if (battle.isBoss) {
      showBanner('BOSS ' + battle.boss.name, '3분 안에 잡으면 클리어!');
      Sound.sfx('boss');
      Sound.music('boss');
    } else {
      showBanner('웨이브 ' + S.wave, battle.limit + '초 동안 버티면 클리어');
      Sound.music('wave');
    }
  }

  function toggleAttackBtn(show) {
    $('attackBtn').style.display = show ? 'flex' : 'none';
  }

  function showBanner(text, sub) {
    const el = $('waveMsg');
    el.innerHTML = '<b>' + esc(text) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  function spawnAllies() {
    battle.allies = (S.companions || []).slice(0, 5).map((id, i) => {
      const c = COMPANIONS.find((x) => x.id === id) || COMPANIONS[0];
      return { c: c, x: player.x + Math.cos(i * 1.6) * 46, y: player.y + Math.sin(i * 1.6) * 46, cd: 0.7 + i * 0.22, idx: i };
    });
  }

  /* ================= 적 ================= */
  function pickEnemyType(wave) {
    const pool = [ENEMY_TYPES[0], ENEMY_TYPES[1]];
    if (wave >= 3) pool.push(ENEMY_TYPES[2]);
    if (wave >= 5) pool.push(ENEMY_TYPES[3]);
    if (wave >= 8) pool.push(ENEMY_TYPES[0], ENEMY_TYPES[2], ENEMY_TYPES[3]);
    return pickOne(pool);
  }

  function spawnEnemy(wave, atX, atY) {
    const t = pickEnemyType(wave);
    const d = DIFF[S.diff];
    const scale = 1 + (wave - 1) * 0.30;
    const hp = Math.round(t.hp * scale * d.hp);
    let x = atX, y = atY;
    if (x == null || y == null) {
      const side = randi(0, 3);
      const pad = 40;
      if (side === 0) { x = rand(pad, B.w - pad); y = -28; }
      else if (side === 1) { x = B.w + 28; y = rand(80, B.h - 60); }
      else if (side === 2) { x = rand(pad, B.w - pad); y = B.h + 28; }
      else { x = -28; y = rand(80, B.h - 60); }
    }
    battle.enemies.push({
      type: t.id, name: t.name, x: x, y: y, r: t.r,
      color: t.color, dark: t.dark,
      hp: hp, maxHp: hp,
      speed: t.speed * rand(0.94, 1.1) * (1 + wave * 0.008),
      dmg: Math.round(t.dmg * (0.6 + wave * 0.055) * d.dmg),
      xpVal: t.xp, atkCd: rand(0.4, 1.4), wind: 0, flash: 0,
      kx: 0, ky: 0, wob: rand(0, 6.28), dead: false, boss: false
    });
  }

  function spawnTick(dt) {
    if (battle.isBoss) return;
    battle.spawnT -= dt;
    const cap = Math.min(30, 8 + battle.wave * 2);
    if (battle.spawnT <= 0 && battle.enemies.length < cap) {
      const d = DIFF[S.diff];
      const baseGap = Math.max(0.42, 1.5 - battle.wave * 0.05);
      battle.spawnT = baseGap / d.spawn * rand(0.8, 1.2);
      spawnEnemy(battle.wave);
      if (battle.wave >= 4 && Math.random() < 0.35) spawnEnemy(battle.wave);
    }
  }

  /* ================= 보스 ================= */
  function makeBoss(wave) {
    const idx = Math.max(0, Math.round(wave / 10) - 1);
    const base = BOSS_LIST[idx % 4];
    const loop = Math.floor(idx / 4);
    const d = DIFF[S.diff];
    const hp = Math.round(base.hp * Math.pow(1.55, loop) * d.hp);
    return {
      boss: true, dead: false, name: base.name, emoji: base.emoji,
      x: B.w / 2, y: B.h * 0.26, r: base.r,
      hp: hp, maxHp: hp,
      speed: 44 + loop * 8,
      dmg: Math.round((7 + wave * 0.8) * d.dmg),
      flash: 0, t: 0, state: 'idle', stateT: 1.8, atkCd: 2.4,
      action: '', dir: 0, fireT: 0, volley: 0, touchCd: 0, kx: 0, ky: 0
    };
  }

  function startBossAction(b, dx, dy) {
    const low = b.hp / b.maxHp < 0.5;
    const roll = Math.random();
    if (roll < 0.36) {
      b.state = 'telegraph'; b.stateT = 0.75; b.action = 'charge';
      b.dir = Math.atan2(dy, dx);
    } else if (roll < 0.76) {
      b.state = 'volley'; b.volley = low ? 4 : 3; b.fireT = 0.05; b.stateT = 3.2; b.action = 'volley';
    } else if (low && battle.enemies.length < 6) {
      for (let i = 0; i < 3; i++) spawnEnemy(Math.max(1, battle.wave - 2), b.x + rand(-70, 70), b.y + rand(-40, 40));
      b.state = 'recover'; b.stateT = 0.7; b.action = 'summon';
      addText(b.x, b.y - b.r - 18, '소환!', '#ffb020', true);
      Sound.sfx('boss');
    } else {
      b.state = 'telegraph'; b.stateT = 0.95; b.action = 'slam';
    }
  }

  function executeBossAction(b) {
    if (b.action === 'charge') {
      b.state = 'charge'; b.stateT = 0.42;
      Sound.sfx('boss');
    } else if (b.action === 'slam') {
      b.state = 'recover'; b.stateT = 0.9;
      battle.shake = Math.max(battle.shake, 18);
      for (let i = 0; i < 14; i++) spawnParticle(b.x + rand(-30, 30), b.y + rand(-30, 30), '#ffe27a', 5);
      const d = hyp(player.x - b.x, player.y - b.y);
      if (d < 190) hurtPlayer(Math.round(b.dmg * 1.2), b.x, b.y);
      Sound.sfx('boss');
    } else {
      b.state = 'recover'; b.stateT = 0.5;
    }
  }

  function bossShoot(b, dx, dy) {
    const base = Math.atan2(dy, dx);
    const count = 5;
    for (let i = 0; i < count; i++) {
      const a = base + (i - (count - 1) / 2) * 0.27;
      battle.bullets.push({
        x: b.x, y: b.y, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235,
        r: 9, dmg: Math.round(b.dmg * 0.55), life: 4.5, color: '#ff6b6b'
      });
    }
    Sound.sfx('swing');
  }

  function updateBoss(dt) {
    const b = battle.boss;
    if (!b || b.dead) return;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt * 4);
    b.touchCd = Math.max(0, b.touchCd - dt);
    b.x += b.kx * dt; b.y += b.ky * dt;
    b.kx *= Math.exp(-6 * dt); b.ky *= Math.exp(-6 * dt);

    const dx = player.x - b.x, dy = player.y - b.y;
    const d = hyp(dx, dy) || 1;
    const contact = b.r + player.r;

    if (d < contact + 4 && b.touchCd <= 0) {
      b.touchCd = 1.3;
      hurtPlayer(Math.round(b.dmg * 0.55), b.x, b.y);
    }

    if (b.state === 'idle') {
      if (d > contact + 26) {
        b.x += (dx / d) * b.speed * dt;
        b.y += (dy / d) * b.speed * dt;
      }
      b.atkCd -= dt;
      if (b.atkCd <= 0) startBossAction(b, dx, dy);
    } else if (b.state === 'telegraph') {
      b.stateT -= dt;
      if (b.stateT <= 0) executeBossAction(b);
    } else if (b.state === 'charge') {
      b.stateT -= dt;
      const sp = 640;
      b.x += Math.cos(b.dir) * sp * dt;
      b.y += Math.sin(b.dir) * sp * dt;
      if (d < contact + 8) hurtPlayer(Math.round(b.dmg * 0.85), b.x, b.y);
      if (b.stateT <= 0 || b.x < 40 || b.x > B.w - 40 || b.y < 80 || b.y > B.h - 50) {
        b.kx = -Math.cos(b.dir) * 160;
        b.ky = -Math.sin(b.dir) * 160;
        b.state = 'recover'; b.stateT = 0.8;
        battle.shake = Math.max(battle.shake, 8);
      }
    } else if (b.state === 'recover') {
      b.stateT -= dt;
      if (b.stateT <= 0) { b.state = 'idle'; b.atkCd = 1.5 + Math.random() * 0.9; }
    } else if (b.state === 'volley') {
      b.stateT -= dt;
      b.fireT -= dt;
      if (b.fireT <= 0 && b.volley > 0) {
        b.fireT = 0.38; b.volley--;
        bossShoot(b, dx, dy);
      }
      if (b.volley <= 0) { b.state = 'recover'; b.stateT = 0.6; }
    }

    b.x = clamp(b.x, 40, B.w - 40);
    b.y = clamp(b.y, 80, B.h - 60);
  }
  /* ================= 플레이어 ================= */
  function performAttack() {
    const p = player;
    if (!battle.running || battle.paused || battle.over) return;
    if (p.atkCd > 0) return;
    p.atkCd = attackCooldown();

    const target = nearestEnemy(320) || (battle.boss && !battle.boss.dead ? battle.boss : null);
    if (target) {
      p.swingDir = Math.atan2(target.y - p.y, target.x - p.x);
      p.faceX = Math.cos(p.swingDir); p.faceY = Math.sin(p.swingDir);
    } else {
      p.swingDir = Math.atan2(p.faceY, p.faceX);
    }
    p.swingT = 0.2;
    Sound.sfx('swing');

    const reach = 88 + p.r;
    const half = Math.PI * 0.62;
    const targets = battle.enemies.concat(battle.boss && !battle.boss.dead ? [battle.boss] : []);
    let hits = 0;
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = hyp(dx, dy);
      if (d - e.r * 0.35 > reach) continue;
      const a = Math.atan2(dy, dx);
      if (Math.abs(normAngle(a - p.swingDir)) > half) continue;
      damageEnemy(e, playerDamage(), p.swingDir);
      hits++;
    }
    if (hits > 0) {
      battle.shake = Math.max(battle.shake, 5);
      Sound.sfx('hit');
    }
  }

  function nearestEnemy(maxDist) {
    let best = null, bd = maxDist || Infinity;
    for (let i = 0; i < battle.enemies.length; i++) {
      const e = battle.enemies[i];
      if (e.dead) continue;
      const d = hyp(e.x - player.x, e.y - player.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function damageEnemy(e, base, dir) {
    const crit = Math.random() < 0.12;
    const amount = Math.round(base * (crit ? 1.8 : 1) * rand(0.92, 1.08));
    e.hp -= amount;
    e.flash = 1;
    const kb = e.boss ? 0.15 : 1;
    e.kx = (e.kx || 0) + Math.cos(dir) * 190 * kb;
    e.ky = (e.ky || 0) + Math.sin(dir) * 190 * kb;
    addText(e.x + rand(-8, 8), e.y - e.r - 10, (crit ? '★' : '') + amount, crit ? '#ffd93b' : '#ffffff', crit);
    spawnParticle(e.x, e.y, '#fff3b0', 3);
    if (e.hp <= 0) {
      if (e.boss) killBoss();
      else killEnemy(e);
    }
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    battle.kills++;
    S.kills++;
    const reward = Math.round((4 + battle.wave) * DIFF[S.diff].gold);
    S.gold += reward;
    battle.goldEarned += reward;
    S.xpGreen += e.xpVal || 1;
    addText(e.x, e.y - 34, '+' + reward, '#ffd93b');
    for (let i = 0; i < 7; i++) spawnParticle(e.x, e.y - 6, e.color, 3);
    Sound.sfx('kill');
    if (Math.random() < 0.018) grantRelic(false);
  }

  function hurtPlayer(amount, fromX, fromY) {
    const p = player;
    if (battle.over || p.inv > 0) return;
    const dmg = Math.max(1, Math.round(amount));
    p.hp -= dmg;
    p.inv = 1;
    p.hurtFlash = 0.4;
    battle.shake = Math.max(battle.shake, 12);
    battle.hurtVignette = 0.75;
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    p.kx += Math.cos(a) * 250;
    p.ky += Math.sin(a) * 250;
    addText(p.x, p.y - 46, '-' + dmg, '#ff6b6b', true);
    Sound.sfx('hurt');
    if (p.hp <= 0) { p.hp = 0; gameOver(); }
  }

  function updatePlayer(dt) {
    const p = player;
    p.inv = Math.max(0, p.inv - dt);
    p.atkCd = Math.max(0, p.atkCd - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.swingT = Math.max(0, p.swingT - dt);

    let dx = 0, dy = 0;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;

    if (dx !== 0 || dy !== 0) {
      p.target = null;
      const len = hyp(dx, dy) || 1;
      dx /= len; dy /= len;
    } else if (p.target) {
      const tx = p.target.x - p.x, ty = p.target.y - p.y;
      const td = hyp(tx, ty);
      if (td > 8) { dx = tx / td; dy = ty / td; }
      else p.target = null;
    }

    p.moveX = dx; p.moveY = dy;
    const sp = playerSpeed();
    p.x += (dx * sp + p.kx) * dt;
    p.y += (dy * sp + p.ky) * dt;
    p.kx *= Math.exp(-8 * dt);
    p.ky *= Math.exp(-8 * dt);

    if (dx !== 0 || dy !== 0) { p.faceX = dx; p.faceY = dy; }
    else {
      const e = nearestEnemy(520);
      if (e) { p.faceX = e.x - p.x; p.faceY = e.y - p.y; }
    }
    const fl = hyp(p.faceX, p.faceY) || 1;
    p.faceX /= fl; p.faceY /= fl;

    p.x = clamp(p.x, 24, B.w - 24);
    p.y = clamp(p.y, 70, B.h - 36);

    if (attackHeld && p.atkCd <= 0) performAttack();
  }

  function updateEnemies(dt) {
    const arr = battle.enemies;
    const p = player;
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt * 4);
      e.wob += dt * 6;
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      e.kx *= Math.exp(-9 * dt);
      e.ky *= Math.exp(-9 * dt);

      const dx = p.x - e.x, dy = p.y - e.y;
      const d = hyp(dx, dy) || 1;
      const touch = e.r + p.r;

      if (d > touch - 4) {
        e.x += (dx / d) * e.speed * dt;
        e.y += (dy / d) * e.speed * dt;
      }

      if (d < touch + 14) {
        e.atkCd -= dt;
        if (e.atkCd <= 0) {
          e.wind += dt;
          if (e.wind >= 0.35) {
            e.wind = 0;
            e.atkCd = 1.5;
            hurtPlayer(e.dmg, e.x, e.y);
          }
        }
      } else {
        e.wind = Math.max(0, e.wind - dt * 2);
      }

      for (let j = i + 1; j < arr.length; j++) {
        const o = arr[j];
        if (o.dead) continue;
        const ox = e.x - o.x, oy = e.y - o.y;
        const od = hyp(ox, oy) || 1;
        const minD = e.r + o.r - 6;
        if (od < minD) {
          const push = (minD - od) / 2;
          e.x += (ox / od) * push;
          e.y += (oy / od) * push;
          o.x -= (ox / od) * push;
          o.y -= (oy / od) * push;
        }
      }

      e.x = clamp(e.x, -70, B.w + 70);
      e.y = clamp(e.y, -70, B.h + 70);
    }
    battle.enemies = arr.filter((e) => !e.dead);
  }

  function updateAllies(dt) {
    for (let i = 0; i < battle.allies.length; i++) {
      const a = battle.allies[i];
      const ang = battle.time * 0.8 + i * 1.35;
      const tx = player.x + Math.cos(ang) * 54;
      const ty = player.y + Math.sin(ang) * 54;
      a.x = lerp(a.x, tx, Math.min(1, dt * 5));
      a.y = lerp(a.y, ty, Math.min(1, dt * 5));
      a.cd -= dt;
      if (a.cd <= 0) {
        const target = nearestEnemy(430) || (battle.boss && !battle.boss.dead ? battle.boss : null);
        if (target) {
          a.cd = 1.15;
          const ang2 = Math.atan2(target.y - a.y, target.x - a.x);
          battle.bullets.push({
            x: a.x, y: a.y, vx: Math.cos(ang2) * 460, vy: Math.sin(ang2) * 460,
            r: 6, dmg: (5 + battle.wave * 0.7) * a.c.dmg, friendly: true, life: 1.3, color: a.c.color
          });
        }
      }
    }
  }

  function updateBullets(dt) {
    const arr = battle.bullets;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.friendly) {
        for (let j = 0; j < battle.enemies.length; j++) {
          const e = battle.enemies[j];
          if (e.dead) continue;
          if (hyp(b.x - e.x, b.y - e.y) < b.r + e.r) {
            damageEnemy(e, b.dmg, Math.atan2(b.vy, b.vx));
            b.life = 0;
            break;
          }
        }
        if (b.life > 0 && battle.boss && !battle.boss.dead &&
            hyp(b.x - battle.boss.x, b.y - battle.boss.y) < b.r + battle.boss.r) {
          damageEnemy(battle.boss, b.dmg, Math.atan2(b.vy, b.vx));
          b.life = 0;
        }
      } else {
        if (hyp(b.x - player.x, b.y - player.y) < b.r + player.r) {
          hurtPlayer(b.dmg, b.x, b.y);
          b.life = 0;
        }
      }

      if (b.x < -50 || b.x > B.w + 50 || b.y < -50 || b.y > B.h + 50) b.life = 0;
    }
    battle.bullets = arr.filter((b) => b.life > 0);
  }

  function spawnParticle(x, y, color, speed) {
    const a = rand(0, Math.PI * 2);
    const v = rand(20, 60) * (speed || 2) * 0.5;
    battle.particles.push({
      x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
      life: rand(0.25, 0.6), max: 0.6, color: color, size: rand(2, 4.5)
    });
  }

  function addText(x, y, text, color, big) {
    battle.texts.push({ x: x, y: y, vy: -46, life: 0.9, max: 0.9, text: String(text), color: color || '#fff', big: !!big });
  }

  function updateParts(dt) {
    for (let i = 0; i < battle.particles.length; i++) {
      const p = battle.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      p.life -= dt;
    }
    battle.particles = battle.particles.filter((p) => p.life > 0);

    for (let i = 0; i < battle.texts.length; i++) {
      const t = battle.texts[i];
      t.y += t.vy * dt;
      t.vy *= 0.96;
      t.life -= dt;
    }
    battle.texts = battle.texts.filter((t) => t.life > 0);
    battle.hurtVignette = Math.max(0, battle.hurtVignette - dt * 1.6);
  }

  function updateHud(dt) {
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.08;
    if (!S) return;
    const p = player;
    const ratio = clamp(p.hp / p.maxHp, 0, 1);
    $('hpFill').style.width = (ratio * 100) + '%';
    $('hpFill').classList.toggle('low', ratio < 0.3);
    $('hpText').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
    $('wavePill').textContent = '🌊 ' + battle.wave + (battle.isBoss ? ' 보스' : '');
    $('timePill').textContent = '⏱ ' + Math.max(0, Math.ceil(battle.timer));
    $('xpHud').textContent = '💚 ' + S.xpGreen + ' · 💙 ' + S.xpBlue + ' · 💰 ' + S.gold;
    $('relicHud').textContent = relicText();
  }

  function relicText() {
    if (!S) return '유물 없음';
    const parts = RELICS.filter((r) => S.relics[r.id] > 0).map((r) => r.emoji + ' ' + S.relics[r.id]);
    return parts.length ? '유물 ' + parts.join(' · ') : '유물 없음';
  }

  function updateBossBar() {
    const bar = $('bossBar');
    const b = battle.boss;
    if (b && !b.dead) {
      bar.hidden = false;
      $('bossNameLbl').textContent = b.name;
      $('bossFill').style.width = clamp((b.hp / b.maxHp) * 100, 0, 100) + '%';
    } else {
      bar.hidden = true;
    }
  }

  /* ================= 클리어 / 실패 ================= */
  function clearWave() {
    if (!battle.running) return;
    battle.running = false;
    battle.cleared = true;
    const wave = battle.wave;
    const gold = Math.round((40 + wave * 14) * DIFF[S.diff].gold);
    const greenXp = 4 + Math.floor(wave * 1.5);
    const blue = Math.random() < 0.4;
    S.gold += gold;
    S.xpGreen += greenXp;
    if (blue) S.xpBlue += 1;
    S.bestWave = Math.max(S.bestWave, wave);
    S.wave = wave + 1;
    saveCurrent();
    Sound.music(null);
    Sound.sfx('clear');
    updateHud(1);
    toggleAttackBtn(false);
    const nextLabel = S.mode === 'infinite' ? '다음 웨이브' : '마을로 돌아가기';
    openModal({
      title: '웨이브 ' + wave + ' 클리어!',
      dismissible: false,
      html: '<div class="reward-list"><div>💰 +' + gold + ' 골드</div><div>💚 +' + greenXp + ' XP</div>' +
        (blue ? '<div>💙 +1 XP</div>' : '') + '</div>' +
        '<p class="center">처치한 슬라임: ' + battle.kills + '마리</p>',
      actions: [{
        label: nextLabel, cls: 'btn-yellow',
        onClick: () => { if (S.mode === 'infinite') startWave(); else goVillage(); }
      }]
    });
  }

  function gameOver() {
    if (battle.over) return;
    battle.over = true;
    battle.running = false;
    battle.paused = false;
    S.bestWave = Math.max(S.bestWave, battle.wave);
    saveCurrent();
    Sound.music(null);
    Sound.sfx('lose');
    toggleAttackBtn(false);
    const wave = battle.wave;
    setTimeout(() => {
      if (currentScreen === 'waveScreen' && battle.over) showGameOver(wave);
    }, 900);
  }

  function showGameOver(wave) {
    $('overWave').textContent = '웨이브 ' + wave + '에서 쓰러졌다';
    $('overStats').innerHTML =
      '<div><span>도달 웨이브</span><b>🌊 ' + wave + '</b></div>' +
      '<div><span>처치한 적</span><b>' + battle.kills + ' 마리</b></div>' +
      '<div><span>모은 골드</span><b>💰 ' + battle.goldEarned + '</b></div>' +
      '<div><span>보유 골드</span><b>💰 ' + S.gold + '</b></div>' +
      '<div><span>동료</span><b>🐤 ' + S.companions.length + '명</b></div>';
    $('overVillage').style.display = S.mode === 'infinite' ? 'none' : 'block';
    setScreen('gameoverScreen');
  }

  function killBoss() {
    const b = battle.boss;
    if (!b || b.dead) return;
    b.dead = true;
    battle.boss = null;
    battle.running = false;
    battle.shake = 26;
    for (let i = 0; i < 26; i++) spawnParticle(b.x + rand(-70, 70), b.y + rand(-70, 70), pickOne(['#ffd93b', '#ff8f6b', '#ffffff']), 5);
    Sound.sfx('clear');
    const gold = Math.round((150 + battle.wave * 30) * DIFF[S.diff].gold);
    S.gold += gold;
    S.xpBlue += 2;
    S.xpGreen += 10;
    S.bossCleared = (S.bossCleared || 0) + 1;
    S.bestWave = Math.max(S.bestWave, battle.wave);
    S.wave = battle.wave + 1;
    grantRelic(true);
    saveCurrent();
    Sound.music(null);
    toggleAttackBtn(false);
    updateBossBar();
    battle.awaitBox = true;
    setTimeout(() => { if (battle.awaitBox) openBossBox(); }, 650);
  }

  function bossTimeout() {
    if (!battle.running) return;
    battle.running = false;
    Sound.music(null);
    toggleAttackBtn(false);
    saveCurrent();
    openModal({
      title: '시간 초과',
      dismissible: false,
      html: '<p class="center"><b>' + (battle.isBoss ? battle.boss.name : '보스') + '</b>을(를) 잡지 못했어요.<br>3분 안에 잡아야 클리어입니다.</p>',
      actions: [
        { label: '다시 도전', cls: 'btn-yellow', onClick: () => startWave() },
        S.mode === 'infinite'
          ? { label: '메인으로', cls: 'btn-dark', onClick: () => goMain() }
          : { label: '마을로', cls: 'btn-white', onClick: () => goVillage() }
      ]
    });
  }

  /* ================= 동료 뽑기 / 유물 ================= */
  function rollCompanion() {
    const pool = [];
    COMPANIONS.forEach((c) => {
      const owned = S.companions.indexOf(c.id) >= 0;
      pool.push({ c: c, w: owned ? 1 : (c.secret ? 1 : 4) });
    });
    const total = pool.reduce((a, p) => a + p.w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].w;
      if (r <= 0) return pool[i].c;
    }
    return COMPANIONS[0];
  }

  function openBossBox() {
    battle.awaitBox = false;
    const roll = rollCompanion();
    Sound.sfx('boss');
    const box = openModal({
      title: '보스 상자',
      dismissible: false,
      html: '<p class="center">상자를 여는 중...</p><div class="gacha-slot" id="gachaSlot">🎁</div>',
      actions: []
    });
    const slot = box.querySelector('#gachaSlot');
    let i = 0;
    const iv = setInterval(() => {
      const c = COMPANIONS[i % COMPANIONS.length];
      slot.textContent = c.emoji + ' ' + c.name;
      Sound.sfx('gacha');
      i++;
    }, 90);

    setTimeout(() => {
      clearInterval(iv);
      let message;
      if (S.companions.indexOf(roll.id) >= 0) {
        S.gold += 250;
        message = roll.name + '은(는) 이미 동료예요. 대신 💰 250 골드를 받았습니다.';
      } else {
        S.companions.push(roll.id);
        message = roll.name + '이(가) 동료가 되었습니다!';
      }
      saveCurrent();
      Sound.sfx('relic');
      openModal({
        title: '보스 상자 결과',
        dismissible: false,
        html: '<div class="gacha-result"><div>' + roll.emoji + '</div><b>' + esc(roll.name) + '</b><p>' + message + '</p></div>',
        actions: [{
          label: S.mode === 'infinite' ? '다음 웨이브' : '마을로 돌아가기', cls: 'btn-yellow',
          onClick: () => { if (S.mode === 'infinite') startWave(); else goVillage(); }
        }]
      });
    }, 1450);
  }

  function grantRelic(force) {
    if (!S) return;
    const relic = pickOne(RELICS);
    S.relics[relic.id] = (S.relics[relic.id] || 0) + 1;
    addText(player.x, player.y - 60, '유물!', '#ffe27a', true);
    for (let i = 0; i < 12; i++) spawnParticle(player.x, player.y, '#ffe27a', 4);
    toast('유물 획득: ' + relic.emoji + ' ' + relic.name + ' (' + relic.desc + ')', 'good');
    Sound.sfx('relic');
    if (relic.id === 'statue') {
      player.maxHp = maxHp();
      player.hp = Math.min(player.maxHp, player.hp + 15);
    }
    saveCurrent();
    updateHud(1);
    if (force) player.hp = Math.min(player.maxHp, player.hp + 20);
  }
